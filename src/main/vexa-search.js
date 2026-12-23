'use strict';
// Vexa Search (beta) inside the browser: Nova's own search engine, served at
// vexa://search/. The engine code comes from "Vexa Search/" and the index is a
// read-only database shipped with the app, so searching works offline and
// nothing the user searches for leaves their computer.
//
// The results page shows text from the open web, so it is NOT a privileged
// internal page: the preload and the vexa:api IPC both refuse vexa://search.

const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const { app } = require('electron');

const ENGINE_DIR = path.join(__dirname, '..', '..', 'Vexa Search');
const INDEX_NAME = 'vexa-search-index.db';

function indexPath() {
  const candidates = [
    // Packaged app: shipped as an extra resource (SQLite needs a real file, not asar).
    path.join(process.resourcesPath || '', 'vexa-search', INDEX_NAME),
    // Development: the exported index next to the engine.
    path.join(ENGINE_DIR, 'dist', INDEX_NAME)
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

let handler = null; // in-process engine: address-bar completions, and searches if the worker can't run
let failure = null;

function load() {
  if (handler || failure) return;
  try {
    const file = indexPath();
    if (!file) throw new Error('The Vexa Search index is missing from this install.');
    const { openIndexReadOnly } = require(path.join(ENGINE_DIR, 'store', 'db'));
    const { createHandler } = require(path.join(ENGINE_DIR, 'server', 'server'));
    handler = createHandler(openIndexReadOnly(file), { watchIndex: false });
  } catch (e) {
    failure = e;
    console.error('[vexa-search]', e);
  }
}

// ------------------------------------------------------------------ search thread
let worker = null;
let workerBroken = false;
let nextId = 0;
const waiting = new Map(); // request id -> { url, resolve }

function stopWorker(err) {
  if (err) console.error('[vexa-search] worker:', err);
  worker = null;
  workerBroken = true; // from now on (and for whatever was waiting) search in-process
  for (const { url, resolve } of waiting.values()) resolve(inProcess(url));
  waiting.clear();
}

function inProcess(url) {
  load();
  return handler ? handler(new URL(url), { origin: 'vexa://search' }) : null;
}

/** @returns {Promise<{ status, headers, body } | null>} null = the engine isn't available */
function run(url) {
  const file = workerBroken ? null : indexPath();
  if (!file) return Promise.resolve(inProcess(url));
  if (!worker) {
    try {
      const w = new Worker(path.join(__dirname, 'vexa-search-worker.js'), { workerData: { engineDir: ENGINE_DIR, index: file } });
      w.on('message', ({ id, response }) => {
        waiting.get(id)?.resolve(response);
        waiting.delete(id);
      });
      w.on('error', stopWorker);
      w.on('exit', (code) => { if (worker === w) stopWorker(code ? new Error(`exit code ${code}`) : null); });
      w.unref();
      worker = w;
    } catch (e) {
      stopWorker(e);
      return Promise.resolve(inProcess(url));
    }
  }
  return new Promise((resolve) => {
    const id = ++nextId;
    waiting.set(id, { url, resolve });
    worker.postMessage({ id, url });
  });
}

function errorPage(message) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!doctype html><meta charset="utf-8"><title>Vexa Search</title><body style="font-family:system-ui;padding:40px;max-width:640px">
<h1 style="font-size:22px">Vexa Search isn't available</h1><p>${esc(message)}</p>
<p>You can switch to another search engine in <b>Settings &rsaquo; Search</b>.</p>`;
}

/** Handle a vexa://search/... request. Returns a fetch Response. */
async function handleRequest(requestUrl) {
  const url = new URL(requestUrl);
  const r = await run(new URL(url.pathname + url.search, 'http://vexa-search').href);
  if (!r) {
    return new Response(errorPage(failure ? failure.message : 'Unknown error.'), {
      status: 503,
      headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" }
    });
  }
  const headers = { ...r.headers };
  if (headers.location) headers.location = 'vexa://search' + headers.location;
  return new Response(r.status === 302 || r.status === 204 ? null : r.body, { status: r.status, headers });
}

/** Word completions from the offline index (for the address bar). Never touches the network. */
function suggest(text) {
  const q = String(text || '').slice(0, 100);
  if (q.trim().length < 2) return [];
  load();
  if (!handler) return [];
  try {
    const r = handler(new URL('/api/suggest?q=' + encodeURIComponent(q), 'http://vexa-search'), { origin: 'vexa://search' });
    const j = JSON.parse(String(r.body));
    return Array.isArray(j.suggestions) ? j.suggestions.filter((s) => typeof s === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

app.on('will-quit', () => {
  handler = null;
  const w = worker;
  worker = null;
  if (w) w.terminate();
});

module.exports = { handleRequest, indexPath, suggest };
