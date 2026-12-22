// Port of Model.js from lerd-omarchy-glance (MIT, George Dumitrescu).
// Reduces the lerd dashboard endpoints into what the panel shows. No gi
// imports, so `bun test` can load it.

export function serviceUp(status) {
  return status === "active" || status === "running";
}

export function serviceBroken(status) {
  return status === "failed";
}

export function siteState(site) {
  if (site.paused) return "paused";
  if (site.idle_suspended) return "suspended";
  return site.fpm_running ? "up" : "down";
}

// lerd decides what an unhealthy worker is; a site merely declaring a queue
// worker says nothing about whether it should be running right now.
const WORKER_STATES = {
  "failed": "failed",
  "expected-but-stopped": "stopped",
  "unreachable": "not responding",
  "orphaned": "orphaned"
};

export function unhealthyWorkers(health) {
  let list = (health && health.unhealthy) || [];
  let out = [];
  for (let i = 0; i < list.length; i++) {
    out.push({
      site: list[i].site,
      worker: list[i].worker,
      state: WORKER_STATES[list[i].state] || list[i].state
    });
  }
  return out;
}

export function formatBytes(bytes) {
  if (!bytes) return "0 MB";
  let mb = bytes / 1048576;
  if (mb < 1024) return Math.round(mb) + " MB";
  return (mb / 1024).toFixed(1) + " GB";
}

// Container names are all prefixed with the install, which is noise in a list
// that is already inside the lerd panel.
export function shortName(name) {
  return name.indexOf("lerd-") === 0 ? name.slice(5) : name;
}

export function resources(stats) {
  stats = stats || {};
  let containers = stats.containers || [];
  let rows = [];
  for (let i = 0; i < containers.length; i++) {
    let c = containers[i];
    rows.push({
      name: shortName(c.name),
      cpu: c.cpu_percent || 0,
      memBytes: c.mem_bytes || 0,
      memLabel: formatBytes(c.mem_bytes || 0)
    });
  }
  rows.sort(function(a, b) { return b.memBytes - a.memBytes; });

  let mem = stats.total_mem_bytes || 0;
  let host = stats.host_mem_bytes || 0;
  return {
    available: stats.available !== false,
    count: containers.length,
    cpu: stats.total_cpu_percent || 0,
    cpuBar: Math.min(100, stats.total_cpu_percent || 0),
    memBytes: mem,
    memLabel: formatBytes(mem),
    memPercent: host > 0 ? (mem / host) * 100 : 0,
    hostLabel: formatBytes(host),
    top: rows.slice(0, 4)
  };
}

// Worker kinds a site can declare, in the order the panel shows them. Framework
// workers are counted together under their own kind because a site can declare
// several and their names vary by framework.
const WORKER_KINDS = [
  ["queue", "has_queue_worker", "queue_running"],
  ["horizon", "has_horizon", "horizon_running"],
  ["schedule", "has_schedule_worker", "schedule_running"],
  ["reverb", "has_reverb", "reverb_running"],
  ["stripe", "stripe_secret_set", "stripe_running"]
];

// The workers a site declares, in the order the panel shows them, each with
// whether lerd reports it running. Framework workers (Vite and friends) keep
// their own label but count under the "framework" kind.
export function siteWorkers(site) {
  let out = [];
  for (let k = 0; k < WORKER_KINDS.length; k++) {
    let kind = WORKER_KINDS[k];
    if (site[kind[1]]) out.push({ kind: kind[0], label: kind[0], running: !!site[kind[2]] });
  }
  let extra = site.framework_workers || [];
  for (let f = 0; f < extra.length; f++) {
    out.push({ kind: "framework", label: extra[f].label || extra[f].name || "framework", running: !!extra[f].running });
  }
  return out;
}

// One row per site for the lists: the bits of /api/sites the panel shows.
// Paused sites are included (the counts leave them out) so the list says
// "paused" instead of silently hiding them.
export function siteRows(sites) {
  sites = sites || [];
  let out = [];
  for (let i = 0; i < sites.length; i++) {
    let site = sites[i];
    out.push({
      name: site.name || "",
      domain: site.domain || "",
      state: siteState(site),
      php: site.php_version || "",
      tls: !!site.tls,
      pinned: !!site.pinned,
      framework: site.framework_label || site.framework || "",
      workers: siteWorkers(site)
    });
  }
  return out;
}

// /api/services lists the per-site worker units next to the shared services,
// each tagged with the site it belongs to. The tag also names the kind.
const SERVICE_WORKER_TAGS = [
  ["queue_site", "queue"],
  ["horizon_site", "horizon"],
  ["schedule_worker_site", "schedule"],
  ["reverb_site", "reverb"],
  ["stripe_listener_site", "stripe"]
];

export function serviceGroup(svc) {
  for (let i = 0; i < SERVICE_WORKER_TAGS.length; i++) {
    let tag = SERVICE_WORKER_TAGS[i];
    if (svc[tag[0]]) return { group: "worker", site: svc[tag[0]], kind: tag[1], worker: tag[1] };
  }
  if (svc.worker_site) {
    let name = String(svc.worker_name || "");
    let known = { queue: 1, horizon: 1, schedule: 1, reverb: 1, stripe: 1 };
    return {
      group: "worker",
      site: svc.worker_site,
      kind: known[name] ? name : "framework",
      // The unit's own name, which is what the generic worker verb takes for
      // the framework workers whose name varies (vite, and whatever a site
      // declares next to it).
      worker: name,
      label: svc.worker_label || name,
      // A per-worktree unit is tagged with the PARENT's name, so without
      // these two the row is indistinguishable from the parent's worker.
      worktree: svc.worker_worktree || "",
      worktreeDomain: svc.worker_worktree_domain || ""
    };
  }
  return { group: "service", site: "", kind: "", worker: "" };
}

// The domain a site name answers on. Worker units are tagged with the site's
// name, but every verb they take is addressed by domain, and the two are not
// interchangeable: scopey-env-2 answers on scopey-dev.test.
export function domainFor(sites, name) {
  sites = sites || [];
  for (let i = 0; i < sites.length; i++) {
    if (sites[i].name === name) return sites[i].domain || "";
  }
  return "";
}

export function workerCounts(sites) {
  sites = sites || [];
  let tally = {}, order = [];

  function add(kind, running) {
    if (!tally[kind]) {
      tally[kind] = { kind: kind, running: 0, total: 0 };
      order.push(kind);
    }
    tally[kind].total++;
    if (running) tally[kind].running++;
  }

  for (let i = 0; i < sites.length; i++) {
    let site = sites[i];
    if (site.paused) continue;
    for (let k = 0; k < WORKER_KINDS.length; k++) {
      let kind = WORKER_KINDS[k];
      if (site[kind[1]]) add(kind[0], site[kind[2]]);
    }
    let extra = site.framework_workers || [];
    for (let f = 0; f < extra.length; f++) add("framework", extra[f].running);
  }

  let out = [];
  for (let o = 0; o < order.length; o++) out.push(tally[order[o]]);
  return out;
}

// lerd lists a worker unit in /api/services only once it has been started, so
// the workers a site declares but does not run are added from /api/sites.
// Without them there would be nothing to start. They are no problem to report:
// lerd's health verdict decides that. A paused site offers none.
export function idleWorkers(sites, serviceRows) {
  sites = sites || [];
  let known = new Set(WORKER_KINDS.map(k => k[0]));
  let seen = new Set();
  for (let row of serviceRows || []) {
    if (row.group === "worker" && !row.worktree) seen.add(row.site + " " + row.worker);
  }

  let out = [];
  for (let site of sites) {
    if (site.paused || !site.name) continue;
    let asleep = site.idle_suspended_workers || [];
    let declared = [];
    for (let kind of WORKER_KINDS) {
      if (site[kind[1]]) declared.push({ worker: kind[0], label: kind[0], running: site[kind[2]] });
    }
    for (let w of site.framework_workers || []) {
      if (w.name) declared.push({ worker: w.name, label: w.label || w.name, running: w.running });
    }
    for (let w of declared) {
      let id = site.name + " " + w.worker;
      if (w.running || seen.has(id)) continue;
      seen.add(id);
      out.push({
        // The name lerd gives the unit, so the row stays the same row once it runs.
        name: w.worker + "-" + site.name,
        status: asleep.includes(w.worker) ? "asleep" : "stopped",
        up: false,
        broken: false,
        group: "worker",
        site: site.name,
        domain: site.domain || "",
        kind: known.has(w.worker) ? w.worker : "framework",
        worker: w.worker,
        worktree: "",
        label: w.label
      });
    }
  }
  return out;
}

// Everything lerd's cleanup would reclaim, so the panel can offer the button
// only when there is actually something to remove.
export function cleanup(disk) {
  disk = disk || {};
  let bytes = disk.reclaimable_bytes || 0;
  return {
    available: disk.available !== false && bytes > 0,
    bytes: bytes,
    label: formatBytes(bytes),
    count: (disk.images || []).length
  };
}

export function summarize(payload) {
  payload = payload || {};
  let status = payload.status, services = payload.services, version = payload.version;
  let sitesUp = 0, sitesTotal = 0;
  let sites = payload.sites || [];
  for (let i = 0; i < sites.length; i++) {
    let state = siteState(sites[i]);
    if (state === "paused") continue;
    sitesTotal++;
    if (state === "up") sitesUp++;
  }
  let workers = unhealthyWorkers(payload.health);

  // lerd can list the same worker unit twice (once under its kind, once as a
  // framework worker), so rows are keyed by name and the first wins.
  let servicesUp = 0, servicesDown = [], serviceRows = [], seen = {};
  services = services || [];
  for (let j = 0; j < services.length; j++) {
    let svc = services[j];
    if (seen[svc.name]) continue;
    seen[svc.name] = true;
    let up = serviceUp(svc.status);
    if (up) servicesUp++;
    else servicesDown.push({ name: svc.name, status: svc.status, broken: serviceBroken(svc.status) });
    let grouping = serviceGroup(svc);
    serviceRows.push({
      name: svc.name,
      status: svc.status,
      up: up,
      broken: serviceBroken(svc.status),
      version: svc.version || "",
      port: svc.port || 0,
      sites: svc.site_count || 0,
      group: grouping.group,
      site: grouping.site,
      domain: domainFor(sites, grouping.site),
      kind: grouping.kind,
      worker: grouping.worker || "",
      worktree: grouping.worktree || "",
      label: grouping.label || grouping.kind
    });
  }

  status = status || {};
  let php = [];
  let fpms = status.php_fpms || [];
  for (let k = 0; k < fpms.length; k++) {
    php.push({ version: fpms[k].version, running: !!fpms[k].running });
  }

  let nginx = !!(status.nginx && status.nginx.running);
  let dns = !!(status.dns && status.dns.ok);

  version = version || {};

  return {
    reachable: true,
    sites: { up: sitesUp, total: sitesTotal },
    services: { up: servicesUp, total: serviceRows.length, down: servicesDown, list: serviceRows },
    sitesList: siteRows(sites),
    workers: { down: workers, kinds: workerCounts(sites), idle: idleWorkers(sites, serviceRows) },
    php: php,
    nginx: nginx,
    dns: dns,
    watcher: !!status.watcher_running,
    phpDefault: status.php_default || "",
    nodeDefault: status.node_default || "",
    tld: (status.dns && status.dns.tld) || "test",
    resources: resources(payload.stats),
    cleanup: cleanup(payload.disk),
    update: {
      current: version.current || "",
      latest: version.latest || "",
      available: !!version.has_update
    },
    level: level(nginx, dns, servicesDown, workers)
  };
}

export function level(nginx, dns, servicesDown, workers) {
  if (!nginx) return "down";
  if (!dns || workers.length > 0 || servicesDown.length > 0) return "warn";
  return "ok";
}

export function unreachable() {
  return {
    reachable: false,
    sites: { up: 0, total: 0 },
    sitesList: [],
    services: { up: 0, total: 0, down: [], list: [] },
    workers: { down: [], kinds: [], idle: [] },
    php: [],
    nginx: false,
    dns: false,
    watcher: false,
    phpDefault: "",
    nodeDefault: "",
    tld: "test",
    resources: resources(null),
    cleanup: cleanup(null),
    update: { current: "", latest: "", available: false },
    level: "down"
  };
}

// One line per problem, in the order the panel lists them.
export function issues(summary) {
  if (!summary.reachable) return ["lerd is not running"];
  let out = [];
  if (!summary.nginx) out.push("nginx is not running");
  if (!summary.dns) out.push("." + summary.tld + " resolution is down");
  for (let i = 0; i < summary.services.down.length; i++) {
    let svc = summary.services.down[i];
    out.push(svc.name + " " + (svc.broken ? "failed" : "stopped"));
  }
  for (let j = 0; j < summary.workers.down.length; j++) {
    let w = summary.workers.down[j];
    out.push(w.site + " " + w.worker + " " + w.state);
  }
  return out;
}

// The services list split the way the panel draws it: shared services first,
// then the worker units gathered under the site they belong to.
export function splitServices(list) {
  let shared = [], bySite = {}, order = [];
  list = list || [];
  for (let i = 0; i < list.length; i++) {
    let row = list[i];
    if (row.group !== "worker") { shared.push(row); continue; }
    let key = row.site || "other";
    if (!bySite[key]) { bySite[key] = []; order.push(key); }
    bySite[key].push(row);
  }
  let grouped = [];
  for (let j = 0; j < order.length; j++) grouped.push({ site: order[j], rows: bySite[order[j]] });
  return { shared: shared, bySite: grouped, workerCount: list.length - shared.length };
}
