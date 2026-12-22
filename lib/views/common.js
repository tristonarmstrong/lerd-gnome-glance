import St from 'gi://St';

import {meterTone} from '../theme.js';
import {Meter, hbox} from '../widgets.js';

export class Meters {
    constructor() {
        this.actor = hbox('lerd-meters');
        this.actor.layout_manager.homogeneous = true;
        this._cpu = new Meter('CPU');
        this._memory = new Meter('Memory');
        this.actor.add_child(this._cpu.actor);
        this.actor.add_child(this._memory.actor);
    }

    update(summary) {
        const r = summary.resources;
        this.actor.visible = r.available;
        this._cpu.set(`${r.cpu.toFixed(2)}%`, r.cpuBar, meterTone(r.cpu, 'ok'),
            `${r.count} container${r.count === 1 ? '' : 's'}`);
        this._memory.set(r.memLabel, r.memPercent, meterTone(r.memPercent, 'idle'),
            `${r.memPercent.toFixed(1)}% of ${r.hostLabel}`);
    }
}

export function scroll(child, styleClass) {
    return new St.ScrollView({
        style_class: `lerd-scroll ${styleClass}`,
        hscrollbar_policy: St.PolicyType.NEVER,
        vscrollbar_policy: St.PolicyType.AUTOMATIC,
        overlay_scrollbars: true,
        x_expand: true,
        child,
    });
}
