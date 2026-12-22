// Fixture replies for tools/mock-server.js. `down` has no entry on purpose:
// every request then fails.

const GB = 1073741824;

const site = (name, extra = {}) => ({
    name,
    domain: `${name}.test`,
    fpm_running: true,
    paused: false,
    idle_suspended: false,
    php_version: '8.4',
    tls: false,
    framework_label: 'Laravel 12',
    ...extra,
});

const status = (extra = {}) => ({
    nginx: {running: true},
    dns: {ok: true, tld: 'test'},
    php_fpms: [{version: '8.3', running: true}, {version: '8.4', running: true}, {version: '8.5', running: true}],
    php_default: '8.4',
    node_default: '22',
    watcher_running: true,
    ...extra,
});

const stats = (cpu, gigabytes, count) => ({
    available: true,
    total_cpu_percent: cpu,
    total_mem_bytes: gigabytes * GB,
    host_mem_bytes: 16 * GB,
    containers: Array.from({length: count}, (_, i) => ({name: `lerd-c${i}`, cpu_percent: 0.1, mem_bytes: 1048576})),
});

const service = (name, version, port, status_ = 'active') => ({name, status: status_, version, port, site_count: 2});
const unit = (name, extra, status_ = 'active') => ({name, status: status_, ...extra});

const quietDisk = {available: true, reclaimable_bytes: 0, images: []};
const current = {current: '2.0.2', latest: '', has_update: false};

const richSites = [
    site('storefront', {tls: true, has_queue_worker: true, queue_running: true, has_schedule_worker: true, schedule_running: true, stripe_secret_set: true, stripe_running: true, framework_workers: [{name: 'vite', label: 'Vite', running: true}]}),
    site('billing', {tls: true, php_version: '8.3', has_horizon: true, horizon_running: true, has_reverb: true, reverb_running: true}),
    site('docs', {php_version: '8.5'}),
    site('legacy-crm', {php_version: '8.3', paused: true, fpm_running: false}),
    site('sandbox', {idle_suspended: true, fpm_running: false}),
    site('playground', {fpm_running: false}),
    site('the-extraordinarily-long-customer-portal-staging-environment', {has_queue_worker: true, queue_running: false}),
];

const richServices = [
    service('mysql', 'v8.4.11', 3306),
    service('postgres', 'v17.2', 5432),
    service('redis', 'v7.4', 6379),
    service('meilisearch', 'v1.13', 7700),
    service('mailpit', 'latest', 1025),
    unit('queue-storefront', {queue_site: 'storefront'}),
    unit('schedule-storefront', {schedule_worker_site: 'storefront'}),
    unit('vite-storefront', {worker_site: 'storefront', worker_name: 'vite', worker_label: 'Vite'}),
    unit('vite-storefront-feat-checkout', {worker_site: 'storefront', worker_name: 'vite', worker_label: 'Vite', worker_worktree: 'feat-checkout', worker_worktree_domain: 'feat-checkout.storefront.test'}),
    unit('horizon-billing', {horizon_site: 'billing'}),
    // lerd can list one unit twice.
    unit('horizon-billing', {worker_site: 'billing', worker_name: 'horizon'}),
    unit('reverb-billing', {reverb_site: 'billing'}),
];

export const scenarios = {
    'healthy-rich': {
        status: status(),
        sites: richSites,
        services: richServices,
        'workers/health': {unhealthy: []},
        stats: stats(4.37, 2.4, 14),
        version: current,
        disk: quietDisk,
    },
    problems: {
        status: status({dns: {ok: false, tld: 'test'}, php_fpms: [{version: '8.3', running: false}, {version: '8.4', running: true}]}),
        sites: [
            site('storefront', {tls: true, has_queue_worker: true, queue_running: false, has_schedule_worker: true, schedule_running: true}),
            site('billing', {has_horizon: true, horizon_running: false}),
            site('docs', {fpm_running: false}),
        ],
        services: [
            service('mysql', 'v8.4.11', 3306),
            service('meilisearch', 'v1.13', 7700, 'failed'),
            service('mailpit', 'latest', 1025, 'inactive'),
            service('redis', 'v7.4', 6379),
            unit('queue-storefront', {queue_site: 'storefront'}, 'failed'),
            unit('horizon-billing', {horizon_site: 'billing'}, 'inactive'),
        ],
        'workers/health': {unhealthy: [
            {site: 'storefront', worker: 'queue', state: 'failed'},
            {site: 'billing', worker: 'horizon', state: 'expected-but-stopped'},
        ]},
        stats: stats(91.2, 11.1, 9),
        version: {current: '2.0.2', latest: '2.1.0', has_update: true},
        disk: {available: true, reclaimable_bytes: 1698428113, images: [{}, {}, {}]},
    },
    // Two workers up, two that were never started, so lerd lists no unit for them.
    'stopped-workers': {
        status: status(),
        sites: [site('corecrm', {has_horizon: true, horizon_running: true, has_reverb: true, reverb_running: true, has_schedule_worker: true, framework_workers: [{name: 'vite', label: 'Vite'}]})],
        services: [
            service('redis', 'v7', 6379),
            unit('reverb-corecrm', {reverb_site: 'corecrm'}),
            unit('horizon-corecrm', {horizon_site: 'corecrm'}),
        ],
        'workers/health': {unhealthy: []},
        stats: stats(1.2, 0.9, 7),
        version: current,
        disk: quietDisk,
    },
    empty: {
        status: status({php_fpms: [{version: '8.5', running: true}], php_default: '8.5'}),
        sites: [],
        services: [],
        'workers/health': {unhealthy: []},
        stats: stats(0.19, 0.18, 5),
        version: current,
        disk: quietDisk,
    },
};
