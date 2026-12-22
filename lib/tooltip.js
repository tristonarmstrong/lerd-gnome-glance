import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const DELAY_MS = 350;
const GAP = 6;

// GNOME Shell has no tooltip for panel buttons, so this is a small one. One
// instance serves every actor that attaches to it.
export class Tooltip {
    constructor() {
        this._label = new St.Label({style_class: 'lerd-tooltip', visible: false});
        this._label.clutter_text.line_wrap = true;
        this._label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        this._label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        Main.layoutManager.uiGroup.add_child(this._label);
        this._target = null;
        this._delayId = 0;
        this._attached = new Set();
    }

    // `text` returns the string to show, or '' for none.
    attach(actor, text) {
        this._attached.add(actor);
        actor.connectObject(
            'notify::hover', () => this._toggle(actor, text, actor.hover),
            'key-focus-in', () => this._toggle(actor, text, true),
            'key-focus-out', () => this._toggle(actor, text, false),
            'destroy', () => {
                this._attached.delete(actor);
                this._toggle(actor, text, false);
            },
            this);
    }

    _toggle(actor, text, show) {
        if (!show) {
            if (this._target === actor)
                this.hide();
            return;
        }
        this.hide();
        this._target = actor;
        this._text = text;
        this._delayId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, DELAY_MS, () => {
            this._delayId = 0;
            this._show();
            return GLib.SOURCE_REMOVE;
        });
    }

    // Called after a redraw so an open tooltip does not go stale.
    refresh() {
        if (this._target && this._label.visible)
            this._show();
    }

    _show() {
        const actor = this._target;
        const text = actor?.mapped ? this._text() : '';
        if (!text) {
            this._label.hide();
            return;
        }
        this._label.text = text;
        this._label.show();
        Main.layoutManager.uiGroup.set_child_above_sibling(this._label, null);

        const [x, y] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        const [, , natWidth, natHeight] = this._label.get_preferred_size();
        const monitor = Main.layoutManager.findMonitorForActor(actor) ??
            Main.layoutManager.primaryMonitor;

        const left = Math.max(monitor.x + GAP, Math.min(
            Math.round(x + width / 2 - natWidth / 2),
            monitor.x + monitor.width - natWidth - GAP));
        let top = Math.round(y + height + GAP);
        if (top + natHeight > monitor.y + monitor.height)
            top = Math.round(y - natHeight - GAP);
        this._label.set_position(left, top);
    }

    hide() {
        if (this._delayId)
            GLib.source_remove(this._delayId);
        this._delayId = 0;
        this._target = null;
        this._label.hide();
    }

    destroy() {
        this.hide();
        for (const actor of this._attached)
            actor.disconnectObject(this);
        this._attached.clear();
        this._label.destroy();
        this._label = null;
    }
}

