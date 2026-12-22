// The wide view: meters on top, then sites, services, and environment with
// workers side by side, each scrolling on its own, and problems underneath.

import Clutter from 'gi://Clutter';

import {AttentionSection, EnvironmentSection, Placeholder, ServicesSection, SitesSection, WorkersSection} from '../sections.js';
import {hbox, vbox} from '../widgets.js';
import {Meters, scroll} from './common.js';

// Logical pixels; the inner width of the view and the gap between columns.
const WIDTH = 704;
const GAP = 10;
// A card's own horizontal padding, which a CSS width does not include.
const CARD_PADDING = 20;

export class ColumnsView {
    constructor(ctx) {
        this.actor = vbox('lerd-view');
        this._meters = new Meters();
        const sites = new SitesSection(ctx, {twoLine: true});
        const services = new ServicesSection(ctx);
        const environment = new EnvironmentSection(ctx, {stacked: true});
        const workers = new WorkersSection(ctx);
        this._attention = new AttentionSection(ctx, {columns: 2});
        this._placeholder = new Placeholder(ctx);
        this._placeholder.set('No sites or services yet',
            'Run this in a project folder to add a site.', 'lerd link');
        this._sections = [this._meters, sites, services, environment, workers, this._attention];

        const side = vbox('lerd-stack');
        side.add_child(environment.actor);
        side.add_child(workers.actor);
        const column = child => {
            const holder = vbox('lerd-stack');
            holder.add_child(child);
            const view = scroll(holder, 'lerd-column-scroll');
            view.x_expand = false;
            view.y_align = Clutter.ActorAlign.START;
            return view;
        };
        this._sites = column(sites.actor);
        this._services = column(services.actor);
        this._side = column(side);
        this._placeholder.actor.x_expand = false;
        this._placeholder.actor.y_expand = true;

        const columns = hbox('lerd-columns');
        for (const actor of [this._placeholder.actor, this._sites, this._services, this._side])
            columns.add_child(actor);

        const attention = vbox('lerd-stack');
        attention.add_child(this._attention.actor);
        this._attentionScroll = scroll(attention, 'lerd-attention-scroll');

        this.actor.add_child(this._meters.actor);
        this.actor.add_child(columns);
        this.actor.add_child(this._attentionScroll);
    }

    update(summary) {
        for (const section of this._sections)
            section.update(summary);
        const hasSites = summary.sitesList.length > 0;
        const hasServices = summary.services.list.length + summary.workers.idle.length > 0;
        const empty = !hasSites && !hasServices;

        this._placeholder.actor.visible = empty;
        this._sites.visible = hasSites;
        this._services.visible = hasServices;
        this._attentionScroll.visible = this._attention.actor.visible;

        // Services carry the most per row, so their column is the widest.
        const shown = [[this._sites, hasSites, 1], [this._services, hasServices, 1.25],
            [this._side, true, 0.96]].filter(([, visible]) => visible);
        const inner = WIDTH - GAP * (empty ? 2 : shown.length - 1);
        const units = empty ? 3 : shown.reduce((n, [, , share]) => n + share, 0);
        for (const [view, , share] of shown)
            view.style = `width: ${Math.floor(inner * (empty ? 1 : share) / units)}px;`;
        this._placeholder.actor.style =
            `width: ${Math.floor(inner / 3) * 2 + GAP - CARD_PADDING}px;`;
    }
}
