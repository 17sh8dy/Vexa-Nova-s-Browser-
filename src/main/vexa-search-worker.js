'use strict';
// Runs Vexa Search's engine on its own thread, so a broad search never holds up the browser's
// windows and tabs. Started by vexa-search.js; one message in = one page out.

const path = require('path');
const { parentPort, workerData } = require('worker_threads');

const { openIndexReadOnly } = require(path.join(workerData.engineDir, 'store', 'db'));
const { createHandler } = require(path.join(workerData.engineDir, 'server', 'server'));
const handler = createHandler(openIndexReadOnly(workerData.index), { watchIndex: false });

parentPort.on('message', ({ id, url }) => {
  // The handler turns its own errors into a 500 page.
  parentPort.postMessage({ id, response: handler(new URL(url), { origin: 'vexa://search' }) });
});
parentPort.postMessage({ ready: true });
