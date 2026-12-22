// Which tone a piece of state is drawn in. The colours themselves live in
// stylesheet.css, as `lerd-tone-<tone>` for the dark shell and as
// `.lerd-light .lerd-tone-<tone>` for the light one. No gi imports.

export function levelTone(level) {
    if (level === 'down') return 'bad';
    if (level === 'warn') return 'warn';
    return 'ok';
}

export function serviceTone(row) {
    if (row.up) return 'ok';
    return row.broken ? 'bad' : 'muted';
}

export function flagTone(on) {
    return on ? 'ok' : 'bad';
}

// Sites: emerald up, red down, sky suspended (idle), grey paused.
export function siteTone(state) {
    if (state === 'up') return 'ok';
    if (state === 'down') return 'bad';
    if (state === 'suspended') return 'idle';
    return 'muted';
}

export const WORKER_KIND_NAMES = ['queue', 'horizon', 'schedule', 'reverb', 'stripe', 'framework'];

const WORKER_LABELS = {
    queue: 'Queue',
    horizon: 'Horizon',
    schedule: 'Schedule',
    reverb: 'Reverb',
    stripe: 'Stripe',
    framework: 'Framework',
};

export function workerLabel(kind) {
    return WORKER_LABELS[kind] || kind;
}

export function workerTone(kind, running) {
    if (running === false) return 'muted';
    return WORKER_KIND_NAMES.includes(kind) ? `worker-${kind}` : 'ok';
}

// The dense view colours a meter by how full it is.
export function meterTone(percent, base) {
    if (percent >= 85) return 'bad';
    if (percent >= 60) return 'warn';
    return base;
}

export function issueTone(text) {
    return /failed|down|not running/.test(text) ? 'bad' : 'warn';
}
