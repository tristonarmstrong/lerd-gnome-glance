// The dense view: meters, then one scrolling stack of groups.

import {AttentionSection, EnvironmentSection, Placeholder, ServicesSection, SitesSection, WorkersSection} from '../sections.js';
import {vbox} from '../widgets.js';
import {Meters, scroll} from './common.js';

export class TableView {
    constructor(ctx) {
        this.actor = vbox('lerd-view');
        this._meters = new Meters();
        const list = vbox('lerd-stack');
        this._placeholder = new Placeholder(ctx);
        this._placeholder.set('No sites or services yet',
            'Run this in a project folder to add a site.', 'lerd link');
        const attention = new AttentionSection(ctx);
        const sites = new SitesSection(ctx);
        const workers = new WorkersSection(ctx);
        const environment = new EnvironmentSection(ctx);
        const services = new ServicesSection(ctx);
        this._sections = [this._meters, attention, sites, workers, environment, services];
        for (const actor of [attention.actor, this._placeholder.actor, sites.actor,
            workers.actor, environment.actor, services.actor])
            list.add_child(actor);
        this.actor.add_child(this._meters.actor);
        this.actor.add_child(scroll(list, 'lerd-table-scroll'));
    }

    update(summary) {
        for (const section of this._sections)
            section.update(summary);
        this._placeholder.actor.visible =
            summary.sitesList.length === 0 && summary.services.list.length === 0;
    }
}
