import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {ensureActorVisibleInScrollView} from 'resource:///org/gnome/shell/misc/animationUtils.js';
import * as Animation from 'resource:///org/gnome/shell/ui/animation.js';

import * as Actions from './actions.js';
import * as Model from './model.js';
import {LerdClient} from './client.js';
import {confirmCleanup} from './confirm.js';
import {Placeholder} from './sections.js';
import {levelTone} from './theme.js';
import {Tooltip} from './tooltip.js';
import {ColumnsView} from './views/columns.js';
import {TableView} from './views/table.js';
import {dot, hbox, label, makeIcons, setTone, vbox} from './widgets.js';

const ERROR_SECONDS = 6;
// Some verbs return before the unit is up, so one refresh is not enough.
const BURST_MS = [1500, 3000];

export const LerdIndicator = GObject.registerClass(
class LerdIndicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.5, 'Lerd Glance', false);
        this._settings = extension.getSettings();
        this._client = new LerdClient();
        this._tooltip = new Tooltip();
        this._summary = null;
        this._view = null;
        this._viewName = '';
        this._dialog = null;
        this._light = false;
        this._seq = 0;
        this._applied = 0;
        this._pollId = 0;
        this._burstIds = new Set();
        this._errorIds = new Map();

        this._ctx = {
            icon: makeIcons(extension.path),
            tooltip: this._tooltip,
            rows: new Set(),
            actionState: new Map(),
            run: (rowId, request) => this._run(rowId, request),
            openSite: site => this._openUrl(Actions.siteUrl(site)),
        };

        this._buildPanelButton();
        this._buildMenu();

        this.menu.connectObject('open-state-changed', (_, open) => this._onOpenChanged(open), this);
        this._tooltip.attach(this, () => this.menu.isOpen ? '' : this._tooltipText());
        this._settings.connectObject(
            'changed::view', () => this._render(),
            'changed::endpoint', () => this._onEndpointChanged(),
            'changed::poll-interval-closed', () => this._schedule(),
            'changed::poll-interval-open', () => this._schedule(),
            this);
        St.Settings.get().connectObject('notify::color-scheme', () => this._syncStyle(), this);
        global.stage.connectObject('notify::key-focus', () => this._onKeyFocus(), this);

        this._syncStyle();
        this._render();
        this._refresh();
        this._schedule();
    }

    _buildPanelButton() {
        // Only as tall as the mark, so the badge sits on its corner.
        const box = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            y_align: Clutter.ActorAlign.CENTER,
        });
        box.add_child(new St.Icon({
            gicon: this._ctx.icon('lerd-mark'),
            style_class: 'system-status-icon',
        }));
        this._badge = new St.Widget({
            style_class: 'lerd-badge',
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.START,
            visible: false,
        });
        box.add_child(this._badge);
        this.add_child(box);
    }

    _buildMenu() {
        this._root = vbox('lerd-root');

        const header = hbox('lerd-header');
        header.add_child(label('lerd', 'lerd-title'));
        this._version = label('', 'lerd-caption lerd-numeric lerd-version', {x_expand: true});
        header.add_child(this._version);
        this._update = hbox('lerd-update');
        this._update.add_child(dot('warn'));
        this._updateText = label('', 'lerd-caption lerd-numeric');
        this._update.add_child(this._updateText);
        header.add_child(this._update);
        this._toggleIcon = new St.Icon({style_class: 'lerd-icon'});
        this._toggle = new St.Button({
            style_class: 'lerd-toggle',
            child: this._toggleIcon,
            can_focus: true,
            reactive: true,
            track_hover: true,
        });
        this._toggle.connect('clicked', () => this._toggleView());
        this._tooltip.attach(this._toggle, () => this._viewName === 'columns'
            ? 'Dense table (v)' : 'Three columns (v)');
        header.add_child(this._toggle);

        this._message = new Placeholder(this._ctx);
        this._content = vbox('lerd-content');
        this._content.add_child(this._message.actor);

        const footer = hbox('lerd-footer');
        footer.layout_manager.homogeneous = true;
        this._dashboard = this._footerButton('lerd-external-link', 'Open dashboard',
            () => this._openUrl(this._settings.get_string('dashboard-url')));
        this._cleanup = this._footerButton('lerd-broom', 'Clean up', () => this._askCleanup());
        this._tooltip.attach(this._cleanup.button, () => this._cleanup.tip);
        footer.add_child(this._dashboard.button);
        footer.add_child(this._cleanup.button);

        this._root.add_child(header);
        this._root.add_child(this._content);
        this._root.add_child(footer);
        this.menu.box.add_child(this._root);

        this.menu.actor.connectObject('key-press-event', (_, event) => {
            const symbol = event.get_key_symbol();
            const modifiers = event.get_state() & (Clutter.ModifierType.CONTROL_MASK |
                Clutter.ModifierType.MOD1_MASK | Clutter.ModifierType.SUPER_MASK);
            if (!modifiers && (symbol === Clutter.KEY_v || symbol === Clutter.KEY_V)) {
                this._toggleView();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        }, this);
    }

    _footerButton(iconName, text, action) {
        const image = new St.Icon({gicon: this._ctx.icon(iconName), style_class: 'lerd-icon'});
        const spinner = new Animation.Spinner(14, {hideOnStop: true});
        const caption = label(text, '');
        const box = hbox('lerd-button-box', {x_align: Clutter.ActorAlign.CENTER});
        for (const actor of [image, spinner, caption])
            box.add_child(actor);
        const button = new St.Button({
            style_class: 'button lerd-button',
            accessible_name: text,
            child: box,
            can_focus: true,
            x_expand: true,
        });
        button.connect('clicked', action);
        return {button, image, spinner, caption, tip: ''};
    }

    _syncStyle() {
        this._light = Main.getStyleVariant?.() === 'light';
        for (const actor of [this._root, this._badge]) {
            if (this._light)
                actor.add_style_class_name('lerd-light');
            else
                actor.remove_style_class_name('lerd-light');
        }
    }

    // ── Drawing ─────────────────────────────────────────────────────────────

    _render() {
        const summary = this._summary;
        const viewName = this._settings.get_string('view') === 'columns' ? 'columns' : 'table';
        const reachable = !!summary?.reachable;

        if (viewName !== this._viewName) {
            this._viewName = viewName;
            this._root.remove_style_class_name('lerd-table');
            this._root.remove_style_class_name('lerd-wide');
            this._root.add_style_class_name(viewName === 'columns' ? 'lerd-wide' : 'lerd-table');
            this._toggleIcon.gicon = this._ctx.icon(viewName === 'columns' ? 'view-list' : 'lerd-columns');
            this._toggle.accessible_name = viewName === 'columns'
                ? 'Switch to dense table' : 'Switch to three columns';
            this._destroyView();
        }

        if (reachable && !this._view) {
            this._view = viewName === 'columns'
                ? new ColumnsView(this._ctx) : new TableView(this._ctx);
            this._content.add_child(this._view.actor);
        } else if (!reachable) {
            this._destroyView();
        }

        this._message.actor.visible = !reachable;
        if (!summary)
            this._message.set('Connecting to lerd…', '');
        else if (!summary.reachable)
            this._message.set('lerd is not running', 'Start the dashboard with this command.', 'lerd start');
        this._view?.update(summary);

        const version = summary?.update.current ?? '';
        this._version.text = version ? `v${version.replace(/^v/, '')}` : '';
        this._update.visible = !!summary?.update.available;
        this._updateText.text = `${summary?.update.latest ?? ''} available`;

        const level = summary?.level ?? 'ok';
        this._badge.visible = level !== 'ok';
        setTone(this._badge, levelTone(level));
        this.accessible_name = summary && level !== 'ok'
            ? `Lerd Glance: ${Model.issues(summary).join(', ')}` : 'Lerd Glance';

        this._renderCleanup();
        this._tooltip.refresh();
    }

    _renderCleanup() {
        const info = this._summary?.cleanup;
        const state = this._ctx.actionState.get(Actions.cleanup().key)?.state;
        const busy = state === 'busy';
        const failed = !!state && !busy;
        const {button, image, spinner, caption} = this._cleanup;
        button.visible = !!info?.available || !!state;
        caption.text = info?.available ? `Clean up · ${info.label}` : 'Clean up';
        image.visible = !busy;
        if (busy)
            spinner.play();
        else
            spinner.stop();
        this._cleanup.tip = failed ? state : '';
        button.accessible_name = failed ? `${caption.text}: ${state}` : caption.text;
        if (failed)
            button.add_style_class_name('lerd-failed');
        else
            button.remove_style_class_name('lerd-failed');
    }

    _destroyView() {
        if (!this._view)
            return;
        const focus = global.stage.key_focus;
        if (focus && this._view.actor.contains(focus))
            this.menu.actor.grab_key_focus();
        // Taking it out first keeps the shell from laying out a half-destroyed
        // view when the pointer is over it.
        this._content.remove_child(this._view.actor);
        this._view.actor.destroy();
        this._view = null;
    }

    _tooltipText() {
        const summary = this._summary;
        if (!summary)
            return '';
        if (!summary.reachable)
            return 'lerd is not running';
        const lines = [
            `Sites ${summary.sites.up}/${summary.sites.total}   Services ${summary.services.up}/${summary.services.total}`,
            `CPU ${summary.resources.cpu.toFixed(1)}%   Memory ${summary.resources.memLabel}`,
        ];
        return lines.concat(Model.issues(summary)).join('\n');
    }

    _toggleView() {
        this._tooltip.hide();
        this._settings.set_string('view', this._viewName === 'columns' ? 'table' : 'columns');
    }

    _onKeyFocus() {
        if (!this.menu.isOpen)
            return;
        const focus = global.stage.key_focus;
        for (const row of this._ctx.rows)
            row.syncReveal();
        if (!focus || !this._content.contains(focus))
            return;
        for (let actor = focus.get_parent(); actor; actor = actor.get_parent()) {
            if (actor instanceof St.ScrollView) {
                ensureActorVisibleInScrollView(actor, focus);
                break;
            }
        }
    }

    _onOpenChanged(open) {
        this._tooltip.hide();
        this._refresh();
        this._schedule();
        if (open)
            this.menu.actor.grab_key_focus();
    }

    // ── Polling ─────────────────────────────────────────────────────────────

    _endpoint() {
        return this._settings.get_string('endpoint').replace(/\/+$/, '');
    }

    async _refresh() {
        const client = this._client;
        const seq = ++this._seq;
        try {
            const payload = await client.fetchAll(this._endpoint());
            // A slow older reply must not overwrite a newer one.
            if (client.destroyed || seq <= this._applied)
                return;
            this._applied = seq;
            this._summary = this._summarize(payload);
            this._render();
        } catch (e) {
            console.error(e, 'lerd-glance: refresh failed');
        }
    }

    _summarize(payload) {
        if (!payload)
            return Model.unreachable();
        try {
            return Model.summarize(payload);
        } catch (e) {
            console.warn(`lerd-glance: unreadable reply from lerd: ${e.message}`);
            return Model.unreachable();
        }
    }

    _onEndpointChanged() {
        this._applied = this._seq;
        this._summary = null;
        this._render();
        this._refresh();
    }

    _schedule() {
        if (this._pollId)
            GLib.source_remove(this._pollId);
        const key = this.menu.isOpen ? 'poll-interval-open' : 'poll-interval-closed';
        this._pollId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,
            Math.max(1, this._settings.get_uint(key)), () => {
                this._refresh();
                return GLib.SOURCE_CONTINUE;
            });
    }

    _burst() {
        this._refresh();
        for (const id of this._burstIds)
            GLib.source_remove(id);
        this._burstIds.clear();
        for (const delay of BURST_MS) {
            const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
                this._burstIds.delete(id);
                this._refresh();
                return GLib.SOURCE_REMOVE;
            });
            this._burstIds.add(id);
        }
    }

    // ── Actions ─────────────────────────────────────────────────────────────

    async _run(rowId, request) {
        const state = this._ctx.actionState;
        if (!request || state.get(request.key)?.state === 'busy')
            return;
        this._setActionState(rowId, request, 'busy');
        const client = this._client;
        const result = await client.run(this._endpoint(), request);
        if (client.destroyed)
            return;
        this._setActionState(rowId, request, result.ok ? null : String(result.error));
        this._burst();
    }

    _setActionState(rowId, request, value) {
        const {key} = request;
        if (this._errorIds.has(key)) {
            GLib.source_remove(this._errorIds.get(key));
            this._errorIds.delete(key);
        }
        if (value === null)
            this._ctx.actionState.delete(key);
        else
            this._ctx.actionState.set(key, {rowId, request, state: value});

        // Errors are worth reading, not worth keeping.
        if (value !== null && value !== 'busy') {
            this._errorIds.set(key, GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, ERROR_SECONDS, () => {
                this._errorIds.delete(key);
                this._ctx.actionState.delete(key);
                this._render();
                return GLib.SOURCE_REMOVE;
            }));
        }
        this._render();
    }

    _askCleanup() {
        const request = Actions.cleanup();
        const info = this._summary?.cleanup;
        if (!info?.available || this._dialog ||
            this._ctx.actionState.get(request.key)?.state === 'busy')
            return;
        this.menu.close();
        this._dialog = confirmCleanup(info, {
            light: this._light,
            onConfirm: () => this._run('cleanup', request),
            onClosed: () => {
                this._dialog = null;
                this.menu.open();
            },
        });
    }

    _openUrl(url) {
        if (!/^https?:\/\//i.test(url ?? ''))
            return;
        try {
            Gio.AppInfo.launch_default_for_uri(url, global.create_app_launch_context(0, -1));
        } catch (e) {
            console.warn(`lerd-glance: could not open ${url}: ${e.message}`);
        }
        this.menu.close();
    }

    // Everything goes before the parent class destroys the menu, so closing it
    // on the way down cannot start a new refresh or timer.
    destroy() {
        this.menu.disconnectObject(this);
        this._client.destroy();
        for (const id of [this._pollId, ...this._burstIds, ...this._errorIds.values()]) {
            if (id)
                GLib.source_remove(id);
        }
        this._pollId = 0;
        this._burstIds.clear();
        this._errorIds.clear();
        global.stage.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
        this._settings.disconnectObject(this);
        this._dialog?.destroy();
        this._dialog = null;
        this._tooltip.destroy();
        this._ctx.rows.clear();
        this._ctx.actionState.clear();
        this._view = null;
        this._settings = null;
        super.destroy();
    }
});
