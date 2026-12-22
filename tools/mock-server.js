#!/usr/bin/env bun
// A stand-in for the lerd dashboard API, so every state and every action can be
// tried without touching a real lerd.
//
//   bun tools/mock-server.js [--port 7099] [--scenario healthy-rich]
//
// Control (not part of lerd's API):
//   POST /__control  {"scenario": "...", "post": "ok"|"slow"|"refuse"|"slowRefuse", "getDelay": ms}
//   GET  /__control  the current settings and every POST received

import {scenarios} from './fixtures.js';

const args = process.argv.slice(2);
const option = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
};

const port = Number(option('port', 7099));
if (port === 7073) {
    console.error('Port 7073 belongs to the real lerd. Use another port.');
    process.exit(1);
}

const state = {scenario: option('scenario', 'healthy-rich'), post: 'ok', getDelay: 0};
const posts = [];
const REFUSAL = 'port 5433 is already in use';

Bun.serve({
    port,
    hostname: '127.0.0.1',
    idleTimeout: 60,
    async fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === '/__control') {
            if (request.method === 'POST') {
                Object.assign(state, await request.json());
                return Response.json(state);
            }
            return Response.json({...state, posts});
        }

        const scenario = scenarios[state.scenario];
        if (!scenario)
            return new Response('down', {status: 503});

        if (request.method === 'POST') {
            const csrf = request.headers.get('x-lerd-csrf');
            posts.push({path: url.pathname + url.search, csrf});
            console.log(`POST ${url.pathname}${url.search} csrf=${csrf}`);
            if (!csrf)
                return new Response('forbidden', {status: 403});
            if (state.post.startsWith('slow'))
                await Bun.sleep(4000);
            const refuse = state.post === 'refuse' || state.post === 'slowRefuse';
            if (url.pathname === '/api/workers/heal') {
                const lines = [{phase: 'start'}, {phase: 'restart', worker: 'queue'},
                    refuse ? {phase: 'failed', error: REFUSAL} : {phase: 'done'}];
                return new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n',
                    {headers: {'Content-Type': 'application/x-ndjson'}});
            }
            return Response.json(refuse ? {ok: false, error: REFUSAL} : {ok: true});
        }

        if (state.getDelay)
            await Bun.sleep(state.getDelay);
        const body = scenario[url.pathname.replace(/^\/api\//, '')];
        return body === undefined
            ? new Response('not found', {status: 404})
            : Response.json(body);
    },
});

console.log(`mock lerd on http://127.0.0.1:${port} (${state.scenario})`);
