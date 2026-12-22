import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Soup from 'gi://Soup?version=3.0';

import {verdict} from './actions.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

const GET_TIMEOUT_SECONDS = 10;
// Cleanup and heal answer only when lerd is done, which can take minutes.
const POST_TIMEOUT_SECONDS = 600;

const ENDPOINTS = [
    ['status', '/api/status', true],
    ['sites', '/api/sites', true],
    ['services', '/api/services', true],
    ['health', '/api/workers/health', false],
    ['stats', '/api/stats', false],
    ['version', '/api/version', false],
    ['disk', '/api/disk', false],
];

export class LerdClient {
    constructor() {
        this._session = new Soup.Session({user_agent: 'lerd-glance-gnome'});
        this._pending = new Map(); // cancellable -> timeout source id
        this._destroyed = false;
    }

    get destroyed() {
        return this._destroyed;
    }

    // Resolves to {status, text}. status 0 means no answer at all.
    async _send(method, url, timeoutSeconds) {
        const message = Soup.Message.new(method, url);
        if (!message || this._destroyed)
            return {status: 0, text: ''};
        if (method === 'POST')
            message.get_request_headers().append('X-Lerd-CSRF', '1');

        const cancellable = new Gio.Cancellable();
        const timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, timeoutSeconds, () => {
            this._pending.set(cancellable, 0);
            cancellable.cancel();
            return GLib.SOURCE_REMOVE;
        });
        this._pending.set(cancellable, timeoutId);

        try {
            const bytes = await this._session.send_and_read_async(
                message, GLib.PRIORITY_DEFAULT, cancellable);
            return {
                status: message.get_status(),
                text: new TextDecoder().decode(bytes.get_data() ?? new Uint8Array()),
            };
        } catch {
            return {status: 0, text: ''};
        } finally {
            const id = this._pending.get(cancellable);
            if (id)
                GLib.source_remove(id);
            this._pending.delete(cancellable);
        }
    }

    // The endpoints are independent, so they are fetched together. Resolves to
    // the payload for Model.summarize(), or null when lerd is unreachable.
    // Only the first three decide that; the rest are extras.
    async fetchAll(base) {
        const payload = {};
        let failed = false;
        await Promise.all(ENDPOINTS.map(async ([key, path, required]) => {
            const {status, text} = await this._send('GET', base + path, GET_TIMEOUT_SECONDS);
            let value;
            if (status === 200) {
                try {
                    value = JSON.parse(text);
                } catch {
                    value = undefined;
                }
            }
            if (value === undefined)
                failed ||= required;
            else
                payload[key] = value;
        }));
        return failed ? null : payload;
    }

    // Resolves to {ok, error?}. lerd answers 200 even when it refuses, so the
    // body decides.
    async run(base, request) {
        const {status, text} = await this._send(
            request.method, base + request.path, POST_TIMEOUT_SECONDS);
        if (status === 200)
            return verdict(text);
        return {
            ok: false,
            error: status === 0 ? 'lerd is not answering' : `lerd answered ${status}`,
        };
    }

    destroy() {
        this._destroyed = true;
        for (const [cancellable, timeoutId] of this._pending) {
            if (timeoutId)
                GLib.source_remove(timeoutId);
            this._pending.set(cancellable, 0);
            cancellable.cancel();
        }
        this._session.abort();
        this._session = null;
    }
}
