import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Animation from 'resource:///org/gnome/shell/ui/animation.js';

const VERTICAL = Clutter.Orientation.VERTICAL;
const SPINNER_SIZE = 14;

// Icons shipped in icons/; everything else is a stock Adwaita name.
const OWN_ICONS = new Set([
    'lerd-mark', 'lerd-queue', 'lerd-horizon', 'lerd-schedule', 'lerd-reverb',
    'lerd-stripe', 'lerd-framework', 'lerd-heal', 'lerd-broom',
    'lerd-external-link', 'lerd-columns',
]);

export function makeIcons(extensionPath) {
    const cache = new Map();
    return name => {
        let icon = cache.get(name);
        if (!icon) {
            icon = OWN_ICONS.has(name)
                ? Gio.icon_new_for_string(`${extensionPath}/icons/${name}-symbolic.svg`)
                : new Gio.ThemedIcon({name: `${name}-symbolic`});
            cache.set(name, icon);
        }
        return icon;
    };
}

export function vbox(styleClass, params = {}) {
    return new St.BoxLayout({orientation: VERTICAL, style_class: styleClass ?? '', ...params});
}

export function hbox(styleClass, params = {}) {
    return new St.BoxLayout({style_class: styleClass ?? '', ...params});
}

export function label(text, styleClass, params = {}) {
    const actor = new St.Label({
        text,
        style_class: styleClass ?? '',
        y_align: Clutter.ActorAlign.CENTER,
        ...params,
    });
    actor.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return actor;
}

export function wrappingLabel(text, styleClass, params = {}) {
    const actor = label(text, styleClass, params);
    actor.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
    actor.clutter_text.line_wrap = true;
    actor.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
    return actor;
}

// Swaps the `lerd-tone-*` class that carries an actor's state colour.
export function setTone(actor, tone) {
    if (actor._tone === tone)
        return;
    if (actor._tone)
        actor.remove_style_class_name(`lerd-tone-${actor._tone}`);
    actor._tone = tone;
    if (tone)
        actor.add_style_class_name(`lerd-tone-${tone}`);
}

export function dot(tone) {
    const actor = new St.Widget({style_class: 'lerd-dot', y_align: Clutter.ActorAlign.CENTER});
    setTone(actor, tone);
    return actor;
}

export function icon(ctx, name, styleClass) {
    return new St.Icon({
        gicon: ctx.icon(name),
        style_class: styleClass ?? 'lerd-icon',
        y_align: Clutter.ActorAlign.CENTER,
    });
}

// Makes `container` hold one actor per item, in order, keeping the actors of
// keys it already has. That is what lets a poll redraw without losing hover,
// keyboard focus or scroll position.
export function reconcile(container, items, keyOf, create, update) {
    container._cache ??= new Map();
    const cache = container._cache;
    const keys = [];
    const wanted = new Set();
    for (const [index, item] of items.entries()) {
        let key = String(keyOf(item, index));
        while (wanted.has(key))
            key += '+';
        wanted.add(key);
        keys.push(key);
    }

    const focus = global.stage.key_focus;
    const hadFocus = !!focus && container.contains(focus);
    let lostIndex = -1;
    if (hadFocus) {
        lostIndex = container.get_children().findIndex(
            child => child === focus || child.contains(focus));
    }

    for (const [key, actor] of cache) {
        if (!wanted.has(key)) {
            cache.delete(key);
            container.remove_child(actor);
            actor.destroy();
        }
    }

    items.forEach((item, i) => {
        let actor = cache.get(keys[i]);
        if (!actor) {
            actor = create(item);
            cache.set(keys[i], actor);
            container.insert_child_at_index(actor, i);
        } else if (container.get_child_at_index(i) !== actor) {
            container.set_child_at_index(actor, i);
        }
        update(actor, item, i);
    });

    if (hadFocus && global.stage.key_focus !== focus) {
        if ([...cache.values()].some(a => a === focus || a.contains?.(focus))) {
            focus.grab_key_focus();
        } else {
            const n = container.get_n_children();
            const next = n > 0 ? container.get_child_at_index(Math.max(0, Math.min(lostIndex, n - 1))) : null;
            (next?.focusTarget ?? next)?.grab_key_focus();
        }
    }
}

const MeterTrack = GObject.registerClass(
class LerdMeterTrack extends St.Widget {
    _init() {
        super._init({style_class: 'lerd-track', x_expand: true});
        this._fraction = 0;
        this.fill = new St.Widget({style_class: 'lerd-fill'});
        this.add_child(this.fill);
    }

    setFraction(fraction) {
        this._fraction = Math.max(0, Math.min(1, fraction || 0));
        this.queue_relayout();
    }

    vfunc_allocate(box) {
        this.set_allocation(box);
        const width = box.x2 - box.x1;
        const height = box.y2 - box.y1;
        const child = new Clutter.ActorBox();
        // A sliver stays visible for any load above zero.
        const filled = this._fraction > 0 ? Math.max(height, width * this._fraction) : 0;
        const rtl = this.get_text_direction() === Clutter.TextDirection.RTL;
        child.x1 = rtl ? width - filled : 0;
        child.x2 = child.x1 + filled;
        child.y1 = 0;
        child.y2 = height;
        this.fill.allocate(child);
    }
});

export class Meter {
    constructor(title) {
        this.actor = vbox('lerd-card lerd-meter', {x_expand: true});
        const head = hbox();
        head.add_child(label(title, 'lerd-dim', {x_expand: true}));
        this._value = label('', 'lerd-strong lerd-numeric');
        head.add_child(this._value);
        this._track = new MeterTrack();
        this._caption = label('', 'lerd-caption lerd-numeric');
        this.actor.add_child(head);
        this.actor.add_child(this._track);
        this.actor.add_child(this._caption);
    }

    set(value, percent, tone, caption) {
        this._value.text = value;
        this._caption.text = caption;
        this._track.setFraction(percent / 100);
        setTone(this._track.fill, tone);
    }
}

// One icon-only verb. Idle, busy (spinner) or failed (red, with lerd's refusal
// as the tooltip).
const ActionButton = GObject.registerClass(
class LerdActionButton extends St.Button {
    _init(ctx, rowId) {
        super._init({
            style_class: 'lerd-action',
            can_focus: true,
            reactive: true,
            track_hover: true,
        });
        this._ctx = ctx;
        this._rowId = rowId;
        this._request = null;
        this._icon = new St.Icon({style_class: 'lerd-icon'});
        this._spinner = new Animation.Spinner(SPINNER_SIZE, {hideOnStop: true});
        const stack = new St.Widget({layout_manager: new Clutter.BinLayout()});
        this._icon.x_expand = this._spinner.x_expand = true;
        this._icon.x_align = this._spinner.x_align = Clutter.ActorAlign.CENTER;
        this._icon.y_align = this._spinner.y_align = Clutter.ActorAlign.CENTER;
        stack.add_child(this._icon);
        stack.add_child(this._spinner);
        this.set_child(stack);
        this.tip = '';
        this.connect('clicked', () => ctx.run(this._rowId, this._request));
        ctx.tooltip.attach(this, () => this.tip);
    }

    update(request, state) {
        this._request = request;
        const busy = state === 'busy';
        const failed = !!state && !busy;
        this._icon.gicon = this._ctx.icon(request.icon === 'heart-pulse' ? 'lerd-heal' : ICONS[request.icon]);
        this._icon.visible = !busy;
        if (busy)
            this._spinner.play();
        else
            this._spinner.stop();
        this.tip = failed ? state : request.label;
        this.accessible_name = failed ? `${request.label}: ${state}` : request.label;
        if (failed)
            this.add_style_class_name('lerd-failed');
        else
            this.remove_style_class_name('lerd-failed');
    }
});

const ICONS = {
    play: 'media-playback-start',
    pause: 'media-playback-pause',
    stop: 'media-playback-stop',
    restart: 'view-refresh',
};

// A row with a main area and verbs that appear over its trailing detail on
// hover or keyboard focus. Both live in the same stack, so nothing changes
// size when they swap.
export const Row = GObject.registerClass(
class LerdRow extends St.Widget {
    _init(ctx, {id, onActivate = null, alwaysShow = false, styleClass = ''}) {
        super._init({
            style_class: `lerd-row ${styleClass}`,
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            track_hover: true,
            x_expand: true,
        });
        this.rowId = id;
        this._ctx = ctx;
        this._alwaysShow = alwaysShow;
        this._forced = false;

        this.line = hbox('lerd-row-content', {x_expand: true});
        this.main = new St.Button({
            style_class: 'lerd-row-main',
            child: this.line,
            x_expand: true,
            can_focus: true,
        });
        this.line.x_expand = true;
        this.add_child(this.main);

        this.detail = hbox('lerd-detail', {x_align: Clutter.ActorAlign.END});

        this.verbs = hbox('lerd-actions', {
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this.verbs);

        if (onActivate) {
            this.add_style_class_name('lerd-link');
            this.main.connect('clicked', () => onActivate());
        }
        this.connect('notify::hover', () => this.syncReveal());
        ctx.rows.add(this);
        this.connect('destroy', () => ctx.rows.delete(this));
    }

    get focusTarget() {
        return this.main;
    }

    // `requests` are the verbs the row offers now. A verb that is still busy or
    // has just failed stays, even if the row no longer offers it.
    setActions(requests) {
        const wanted = [...requests];
        this._forced = false;
        for (const [key, entry] of this._ctx.actionState) {
            if (entry.rowId !== this.rowId)
                continue;
            this._forced = true;
            if (!wanted.some(r => r.key === key))
                wanted.push(entry.request);
        }
        const hadFocus = !!global.stage.key_focus && this.contains(global.stage.key_focus);
        reconcile(this.verbs, wanted, r => r.key,
            () => new ActionButton(this._ctx, this.rowId),
            (button, request) => button.update(request, this._ctx.actionState.get(request.key)?.state));
        // A verb that went away must not take the keyboard focus with it.
        const focus = global.stage.key_focus;
        if (hadFocus && !(focus && this.contains(focus)))
            this.main.grab_key_focus();
        this.syncReveal();
    }

    syncReveal() {
        const focus = global.stage.key_focus;
        const buttons = this.verbs.get_children();
        const revealed = buttons.length > 0 && (this._alwaysShow || this._forced ||
            this.hover || (!!focus && this.contains(focus)));
        this.verbs.opacity = revealed ? 255 : 0;
        for (const button of buttons)
            button.reactive = revealed;
        this.detail.opacity = revealed ? 0 : 255;
    }
});
