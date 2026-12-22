import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {siteActions, serviceActions, workerActions, kindActions, heal} from './actions.js';
import {issues, splitServices} from './model.js';
import * as Theme from './theme.js';
import {Row, dot, hbox, icon, label, reconcile, setTone, vbox, wrappingLabel} from './widgets.js';

// A rounded group with a title, an optional count pill and a body.
class Card {
    constructor(title, {styleClass = ''} = {}) {
        this.actor = vbox(`lerd-card ${styleClass}`, {x_expand: true});
        this.head = hbox('lerd-card-head');
        this.head.add_child(label(title, 'lerd-card-title', {x_expand: true}));
        this.note = label('', 'lerd-caption lerd-numeric', {visible: false});
        this.pill = label('', 'lerd-pill lerd-numeric', {visible: false});
        this.head.add_child(this.note);
        this.head.add_child(this.pill);
        this.body = vbox('lerd-card-body');
        this.actor.add_child(this.head);
        this.actor.add_child(this.body);
    }

    setCount(text, tone = null) {
        this.pill.text = text;
        this.pill.visible = text !== '';
        setTone(this.pill, tone);
    }
}

function workerIcon(ctx, kind, running) {
    const actor = icon(ctx, `lerd-${Theme.WORKER_KIND_NAMES.includes(kind) ? kind : 'framework'}`);
    setTone(actor, Theme.workerTone(kind, running));
    return actor;
}

// The full text of a label that did not fit, or '' when it did.
function truncated(actor) {
    return actor.clutter_text.get_layout().is_ellipsized() ? actor.text : '';
}

function statusLabel(row) {
    return row.broken ? 'failed' : row.status;
}

export class SitesSection {
    constructor(ctx, {twoLine = false} = {}) {
        this._ctx = ctx;
        this._twoLine = twoLine;
        this._card = new Card('Sites');
        this.actor = this._card.actor;
    }

    update(summary) {
        const sites = summary.sitesList;
        this.actor.visible = sites.length > 0;
        const {up, total} = summary.sites;
        this._card.setCount(`${up}/${total}`);
        reconcile(this._card.body, sites, s => `${s.name} ${s.domain}`,
            s => this._createRow(s), (row, s) => this._updateRow(row, s));
    }

    _createRow(site) {
        const row = new Row(this._ctx, {
            id: `site:${site.name} ${site.domain}`,
            styleClass: this._twoLine ? 'lerd-row-tall' : '',
            onActivate: () => this._ctx.openSite(row.data),
        });
        row.dot = dot();
        row.title = label('', 'lerd-name', {x_expand: true});
        row.php = label('', 'lerd-caption lerd-numeric');
        row.state = label('', 'lerd-state');
        row.workers = hbox('lerd-workers', {y_align: Clutter.ActorAlign.CENTER});
        row.line.add_child(row.dot);
        if (this._twoLine) {
            const text = vbox('lerd-two-line', {x_expand: true, y_align: Clutter.ActorAlign.CENTER});
            // Only the name's line makes room for the verbs, which sit on it.
            const head = hbox('lerd-two-line-head');
            head.add_child(row.title);
            row.detail.add_style_class_name('lerd-reserve');
            head.add_child(row.detail);
            text.add_child(head);
            const sub = hbox('lerd-sub');
            sub.add_child(row.php);
            sub.add_child(row.workers);
            text.add_child(sub);
            row.line.add_child(text);
            row.verbs.y_align = Clutter.ActorAlign.START;
        } else {
            row.line.add_child(row.title);
            row.line.add_child(row.state);
            row.line.add_child(row.php);
            row.php.add_style_class_name('lerd-col-php');
            row.workers.x_expand = true;
            row.workers.x_align = Clutter.ActorAlign.END;
            const workerColumn = hbox('lerd-col-workers');
            workerColumn.add_child(row.workers);
            row.detail.add_child(workerColumn);
            row.line.add_child(row.detail);
        }
        this._ctx.tooltip.attach(row.main, () => truncated(row.title));
        return row;
    }

    _updateRow(row, site) {
        row.data = site;
        const tone = Theme.siteTone(site.state);
        setTone(row.dot, tone);
        row.title.text = site.name;
        const up = site.state === 'up';
        if (this._twoLine) {
            const parts = [];
            if (site.php)
                parts.push(`PHP ${site.php}`);
            if (!up)
                parts.push(site.state);
            row.php.text = parts.join(' · ');
        } else {
            row.php.text = site.php;
            row.state.text = site.state;
            row.state.visible = !up;
            setTone(row.state, tone);
        }
        row.main.accessible_name = `${site.name}, ${site.state}, open ${site.domain}`;
        reconcile(row.workers, site.workers, w => `${w.kind} ${w.label}`,
            w => workerIcon(this._ctx, w.kind, w.running),
            (actor, w) => setTone(actor, Theme.workerTone(w.kind, w.running)));
        row.setActions(siteActions(site));
    }
}

export class ServicesSection {
    constructor(ctx) {
        this._ctx = ctx;
        this._card = new Card('Services');
        this.actor = this._card.actor;
        this._shared = vbox('lerd-list');
        this._workersHead = label('', 'lerd-subhead');
        this._groups = vbox('lerd-list');
        this._card.body.add_child(this._shared);
        this._card.body.add_child(this._workersHead);
        this._card.body.add_child(this._groups);
    }

    update(summary) {
        const split = splitServices([...summary.services.list, ...summary.workers.idle]);
        this.actor.visible = split.shared.length > 0 || split.workerCount > 0;
        const {up, total} = summary.services;
        this._card.setCount(total > 0 ? `${up}/${total}` : '');
        this._shared.visible = split.shared.length > 0;
        this._workersHead.visible = split.workerCount > 0;
        this._workersHead.text = `Site workers · ${split.workerCount}`;
        this._groups.visible = split.workerCount > 0;

        reconcile(this._shared, split.shared, s => s.name,
            s => this._createService(s), (row, s) => this._updateService(row, s));
        reconcile(this._groups, split.bySite, g => g.site, () => {
            const group = vbox('lerd-group');
            group.title = label('', 'lerd-group-title');
            group.rows = vbox('lerd-list');
            group.add_child(group.title);
            group.add_child(group.rows);
            return group;
        }, (group, g) => {
            group.title.text = g.site;
            reconcile(group.rows, g.rows, r => r.name,
                r => this._createWorker(r), (row, r) => this._updateWorker(row, r));
        });
    }

    _createService(service) {
        const row = new Row(this._ctx, {id: `service:${service.name}`});
        row.dot = dot();
        row.title = label('', 'lerd-name', {x_expand: true});
        row.state = label('', 'lerd-state');
        row.version = label('', 'lerd-caption lerd-numeric lerd-col-version');
        row.port = label('', 'lerd-caption lerd-numeric lerd-col-port');
        row.version.clutter_text.x_align = Clutter.ActorAlign.END;
        row.port.clutter_text.x_align = Clutter.ActorAlign.END;
        row.detail.add_child(row.version);
        row.detail.add_child(row.port);
        row.detail.add_style_class_name('lerd-reserve');
        for (const actor of [row.dot, row.title, row.state, row.detail])
            row.line.add_child(actor);
        this._ctx.tooltip.attach(row.main, () => truncated(row.title));
        return row;
    }

    _updateService(row, service) {
        const tone = Theme.serviceTone(service);
        setTone(row.dot, tone);
        row.title.text = service.name;
        row.state.visible = !service.up;
        row.state.text = statusLabel(service);
        setTone(row.state, tone);
        row.version.text = service.version;
        row.port.text = service.port > 0 ? `:${service.port}` : '';
        row.main.accessible_name = `${service.name}, ${service.status}`;
        row.setActions(serviceActions(service));
    }

    _createWorker(worker) {
        const row = new Row(this._ctx, {id: `worker:${worker.name}`, styleClass: 'lerd-row-worker'});
        row.kind = workerIcon(this._ctx, worker.kind, worker.up);
        row.title = label('', 'lerd-name', {x_expand: true});
        row.state = label('', 'lerd-state');
        row.dot = dot();
        row.detail.add_child(row.state);
        row.detail.add_child(row.dot);
        row.detail.add_style_class_name('lerd-reserve');
        for (const actor of [row.kind, row.title, row.detail])
            row.line.add_child(actor);
        this._ctx.tooltip.attach(row.main, () => truncated(row.title));
        return row;
    }

    _updateWorker(row, worker) {
        const tone = Theme.serviceTone(worker);
        setTone(row.kind, Theme.workerTone(worker.kind, worker.up));
        row.title.text = worker.name;
        setTone(row.title, worker.up ? null : 'muted');
        row.state.visible = !worker.up;
        row.state.text = statusLabel(worker);
        setTone(row.state, tone);
        setTone(row.dot, tone);
        row.main.accessible_name = `${worker.name}, ${worker.status}`;
        row.setActions(workerActions(worker));
    }
}

export class WorkersSection {
    constructor(ctx) {
        this._ctx = ctx;
        this._card = new Card('Workers');
        this.actor = this._card.actor;
        this._kinds = vbox('lerd-list');
        this._card.body.add_child(this._kinds);

        this._heal = new Row(ctx, {id: 'heal', alwaysShow: true, styleClass: 'lerd-heal'});
        this._healText = label('', 'lerd-name', {x_expand: true});
        const warn = icon(ctx, 'dialog-warning');
        setTone(warn, 'warn');
        this._heal.line.add_child(warn);
        this._heal.line.add_child(this._healText);
        this._heal.line.add_child(this._heal.detail);
        this._heal.main.connect('clicked', () => ctx.run('heal', heal()));
        this._card.body.add_child(this._heal);
    }

    update(summary) {
        const kinds = summary.workers.kinds;
        const down = summary.workers.down.length;
        const pending = [...this._ctx.actionState.values()].some(e => e.rowId === 'heal');
        this.actor.visible = kinds.length > 0 || down > 0 || pending;
        const running = kinds.reduce((n, k) => n + k.running, 0);
        const total = kinds.reduce((n, k) => n + k.total, 0);
        this._card.setCount(total > 0 ? `${running}/${total}` : '');

        const units = [...summary.services.list, ...summary.workers.idle]
            .filter(r => r.group === 'worker');
        reconcile(this._kinds, kinds, k => k.kind, k => {
            const row = new Row(this._ctx, {id: `kind:${k.kind}`, styleClass: 'lerd-row-worker'});
            row.kind = workerIcon(this._ctx, k.kind, k.running > 0);
            row.title = label('', 'lerd-name', {x_expand: true});
            row.count = label('', 'lerd-strong lerd-numeric');
            row.detail.add_child(row.count);
            for (const actor of [row.kind, row.title, row.detail])
                row.line.add_child(actor);
            return row;
        }, (row, k) => {
            setTone(row.kind, Theme.workerTone(k.kind, k.running > 0));
            // "Vite" says more than "Framework" when it is the only one.
            const names = new Set(units.filter(u => u.kind === k.kind).map(u => u.label));
            row.title.text = k.kind === 'framework' && names.size === 1
                ? [...names][0] : Theme.workerLabel(k.kind);
            row.count.text = `${k.running}/${k.total}`;
            setTone(row.count, k.running < k.total ? 'warn' : 'ok');
            row.main.accessible_name = `${row.title.text}, ${k.running} of ${k.total} running`;
            row.setActions(kindActions(k.kind, units));
        });

        this._heal.visible = down > 0 || pending;
        this._healText.text = down > 0
            ? `Heal ${down} unhealthy`
            : 'Heal workers';
        this._heal.main.accessible_name = this._healText.text;
        this._heal.setActions([heal()]);
    }
}

export class EnvironmentSection {
    constructor(ctx, {stacked = false} = {}) {
        this._ctx = ctx;
        this._stacked = stacked;
        this._card = new Card('Environment');
        this.actor = this._card.actor;

        if (stacked) {
            this._levelDot = dot();
            this._card.head.add_child(this._levelDot);
        }

        const flags = stacked ? vbox('lerd-list') : hbox('lerd-chips');
        this._flags = ['nginx', 'dns', 'watcher'].map(id => {
            const box = hbox(stacked ? 'lerd-line' : 'lerd-chip');
            const text = label('', 'lerd-name', {x_expand: stacked});
            const mark = dot();
            if (stacked) {
                box.add_child(text);
                box.add_child(mark);
            } else {
                box.add_child(mark);
                box.add_child(text);
            }
            flags.add_child(box);
            return {id, box, text, mark};
        });
        this._card.body.add_child(flags);

        const php = hbox('lerd-line');
        php.add_child(label('PHP', 'lerd-dim', {x_expand: stacked}));
        this._php = vbox('lerd-php-lines', {y_align: Clutter.ActorAlign.CENTER});
        php.add_child(this._php);
        this._card.body.add_child(php);
        this._phpLine = php;

        this._nodeLine = hbox('lerd-line');
        this._nodeLine.add_child(label('Node', 'lerd-dim', {x_expand: stacked}));
        this._node = label('', 'lerd-strong lerd-numeric');
        this._nodeLine.add_child(this._node);
        this._card.body.add_child(this._nodeLine);
    }

    update(summary) {
        const names = {
            nginx: 'nginx',
            dns: this._stacked ? `.${summary.tld} resolution` : `.${summary.tld} DNS`,
            watcher: 'watcher',
        };
        for (const {id, box, text, mark} of this._flags) {
            const on = summary[id];
            text.text = names[id];
            setTone(mark, Theme.flagTone(on));
            setTone(box, this._stacked || on ? null : 'bad');
            box.accessible_name = `${names[id]} ${on ? 'running' : 'down'}`;
        }
        if (this._levelDot)
            setTone(this._levelDot, Theme.levelTone(summary.level));

        this._phpLine.visible = summary.php.length > 0;
        const perLine = this._stacked ? 3 : 6;
        const lines = [];
        for (let i = 0; i < summary.php.length; i += perLine)
            lines.push(summary.php.slice(i, i + perLine));
        reconcile(this._php, lines, (_, i) => i, () => hbox('lerd-php', {x_align: Clutter.ActorAlign.END}),
            (line, versions) => reconcile(line, versions, p => p.version, () => {
                const box = hbox('lerd-php-version');
                box.mark = dot();
                box.text = label('', 'lerd-numeric');
                box.add_child(box.mark);
                box.add_child(box.text);
                return box;
            }, (box, p) => {
                setTone(box.mark, Theme.flagTone(p.running));
                box.text.text = p.version;
                const isDefault = p.version === summary.phpDefault;
                if (isDefault)
                    box.text.add_style_class_name('lerd-default');
                else
                    box.text.remove_style_class_name('lerd-default');
                box.accessible_name = `PHP ${p.version}${isDefault ? ', default' : ''}`;
            }));

        this._nodeLine.visible = summary.nodeDefault !== '';
        this._node.text = summary.nodeDefault;
    }
}

export class AttentionSection {
    constructor(ctx, {columns = 1} = {}) {
        this._columns = columns;
        this._card = new Card('Needs attention', {styleClass: 'lerd-attention'});
        this.actor = this._card.actor;
        this._grid = [];
        const row = hbox('lerd-grid');
        row.layout_manager.homogeneous = columns > 1;
        for (let i = 0; i < columns; i++) {
            const column = vbox('lerd-list', {x_expand: true});
            row.add_child(column);
            this._grid.push(column);
        }
        this._card.body.add_child(row);
    }

    update(summary) {
        const list = issues(summary);
        this.actor.visible = list.length > 0;
        this._card.setCount(String(list.length), Theme.levelTone(summary.level));
        this._grid.forEach((column, c) => {
            const mine = list.filter((_, i) => i % this._columns === c);
            reconcile(column, mine, text => text, () => {
                const line = hbox('lerd-line lerd-issue');
                line.mark = dot();
                line.text = wrappingLabel('', 'lerd-name', {x_expand: true});
                line.add_child(line.mark);
                line.add_child(line.text);
                return line;
            }, (line, text) => {
                line.text.text = text;
                setTone(line.mark, Theme.issueTone(text));
            });
        });
    }
}

// What the popup says when there is nothing to list, or nobody to ask.
export class Placeholder {
    constructor(ctx, {styleClass = ''} = {}) {
        this.actor = vbox(`lerd-card lerd-placeholder ${styleClass}`, {x_expand: true});
        const mark = new St.Icon({
            gicon: ctx.icon('lerd-mark'),
            style_class: 'lerd-placeholder-icon',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._title = label('', 'lerd-placeholder-title', {x_align: Clutter.ActorAlign.CENTER});
        this._body = label('', 'lerd-dim', {x_align: Clutter.ActorAlign.CENTER});
        this._command = label('', 'lerd-command', {x_align: Clutter.ActorAlign.CENTER});
        for (const actor of [mark, this._title, this._body, this._command])
            this.actor.add_child(actor);
    }

    set(title, body, command = '') {
        this._title.text = title;
        this._body.text = body;
        this._body.visible = body !== '';
        this._command.text = command;
        this._command.visible = command !== '';
    }
}
