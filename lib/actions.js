// Port of Actions.js from lerd-omarchy-glance (MIT, George Dumitrescu).
// Which request a row turns into. No gi imports, so `bun test` can load it.
//
// Every mutation lerd exposes is a POST that carries the X-Lerd-CSRF header;
// the value is ignored, its presence is what clears lerd's cross-origin gate.
// The reply is HTTP 200 even for a refusal, so the verdict has to be read out
// of the body: see verdict() at the bottom.

export function request(path, label, icon) {
  return { method: "POST", path: path, key: "POST " + path, label: label, icon: icon };
}

// Sites are addressed by domain: lerd looks them up with FindSiteByDomain, and
// a site's name is not always its domain — scopey-env-2 answers on
// scopey-dev.test.
export function forSite(site, action) {
  if (!site || !site.domain) return null;
  let paused = site.state === "paused";
  if (action === "pause") {
    if (paused) return null;
    return request("/api/sites/" + site.domain + "/pause", "Pause site", "pause");
  }
  if (action === "unpause") {
    if (!paused) return null;
    return request("/api/sites/" + site.domain + "/unpause", "Resume site", "play");
  }
  if (action === "restart") {
    if (paused) return null;
    return request("/api/sites/" + site.domain + "/restart", "Restart site", "restart");
  }
  return null;
}

// Clicking a site row opens the site itself. lerd serves a TLS site over
// https and the rest over http, and the domain is checked because the URL is
// handed to a shell command.
export function siteUrl(site) {
  if (!site || !site.domain) return "";
  if (!/^[A-Za-z0-9.-]+$/.test(site.domain)) return "";
  return (site.tls ? "https://" : "http://") + site.domain;
}

// The verbs a site row offers, in the order they are drawn. A paused site can
// only be resumed; restarting one would start a site the user just stopped.
export function siteActions(site) {
  let out = [];
  let candidates = site && site.state === "paused" ? ["unpause"] : ["restart", "pause"];
  for (let i = 0; i < candidates.length; i++) {
    let req = forSite(site, candidates[i]);
    if (req) out.push(req);
  }
  return out;
}

// A worker unit is listed by /api/services, but the services endpoint only
// accepts "stop" for one — starting it is a site verb. Both go through the
// site, which owns the whole set, so the row has one addressing rule and not
// two. Framework workers (Vite and friends) have their own generic verb
// because their unit name varies by framework.
export function forWorker(row, start) {
  if (!row || !row.domain || !row.kind) return null;
  let verb = start ? "start" : "stop";
  let action;
  if (row.kind === "framework") {
    if (!row.worker) return null;
    action = "worker:" + row.worker + ":" + verb;
  } else {
    action = row.kind + ":" + verb;
  }
  // A worktree unit is lerd-<worker>-<site>-<wt>; the site endpoint reaches it
  // with ?branch=, and without one it resolves to the parent's unit instead.
  let query = row.worktree ? "?branch=" + encodeURIComponent(row.worktree) : "";
  return request("/api/sites/" + row.domain + "/" + action + query,
    start ? "Start worker" : "Stop worker",
    start ? "play" : "stop");
}

export function workerActions(row) {
  let req = forWorker(row, !(row && row.up));
  return req ? [req] : [];
}

// The verb for one kind of worker across all sites. It is offered only when
// there is no doubt which worker it means: the only one there is, or the only
// one that is stopped. The label names it.
export function kindActions(kind, rows) {
  let all = (rows || []).filter(r => r.kind === kind && !r.worktree);
  let stopped = all.filter(r => !r.up);
  let target = all.length === 1 ? all[0] : stopped.length === 1 ? stopped[0] : null;
  let req = target && forWorker(target, !target.up);
  if (!req) return [];
  return [{ ...req, label: (target.up ? "Stop " : "Start ") + target.label + " on " + target.site }];
}

// Shared services take their verbs on their own endpoint, by name.
export function forService(row, action) {
  if (!row || !row.name || row.group === "worker") return null;
  if (action === "start" && row.up) return null;
  if (action === "stop" && !row.up) return null;
  if (["start", "stop", "restart"].indexOf(action) < 0) return null;
  let labels = { start: "Start service", stop: "Stop service", restart: "Restart service" };
  let icons = { start: "play", stop: "stop", restart: "restart" };
  return request("/api/services/" + row.name + "/" + action, labels[action], icons[action]);
}

// Restart is offered either way: it is the usual answer to a service that
// failed, not only to one that is running.
export function serviceActions(row) {
  let out = [];
  let candidates = row && row.up ? ["restart", "stop"] : ["start", "restart"];
  for (let i = 0; i < candidates.length; i++) {
    let req = forService(row, candidates[i]);
    if (req) out.push(req);
  }
  return out;
}

export function heal() {
  return request("/api/workers/heal", "Heal workers", "heart-pulse");
}

export function cleanup() {
  return request("/api/disk", "Clean up", "broom");
}

// lerd answers 200 even when it refused, so the body is the verdict. Most
// endpoints reply with one JSON object; heal streams NDJSON, and there the
// last line is the one that says how it ended.
export function verdict(text) {
  let body = parseObject(text);
  if (!body) return { ok: true };
  if (body.ok === false) return { ok: false, error: body.error || "failed" };
  if (body.error) return { ok: false, error: body.error };
  return { ok: true };
}

export function parseObject(text) {
  text = String(text === undefined || text === null ? "" : text).replace(/^\s+|\s+$/g, "");
  if (text === "") return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    // Not a single object: fall through and read the stream's last line.
  }
  let lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    let line = lines[i].replace(/^\s+|\s+$/g, "");
    if (line === "") continue;
    try {
      return JSON.parse(line);
    } catch (e2) {
      return null;
    }
  }
  return null;
}
