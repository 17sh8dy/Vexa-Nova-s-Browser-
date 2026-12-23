#!/usr/bin/env node
'use strict';
// Targeted top-up crawl: the popular topics in VexaBot/topics.txt, the site homepages in
// indexer/directory.js and the normal seeds, and nothing else (links are not followed).
// Everything already waiting in the frontier is parked for the run and put back afterwards.
// Resumable: run it again until it says there is nothing left. Same robots.txt and
// politeness rules as every VexaBot crawl.
//
//   node tools/crawl-topics.js [--db path] [--minutes 8]

const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');
const { openDb } = require('../store/db');
const { Crawler } = require('../crawler/crawler');
const { normalizeUrl } = require('../crawler/url');
const { DIRECTORY } = require('../indexer/directory');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const db = openDb(path.resolve(opt('db', config.dbPath)));

const topics = fs.readFileSync(path.join(__dirname, '..', 'VexaBot', 'topics.txt'), 'utf8')
  .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  .map((t) => ({ url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(t.replace(/ /g, '_')).replace(/%3A/g, ':').replace(/%2C/g, ',').replace(/%26/g, '&'), priority: 20, category: 'reference' }));
const homes = DIRECTORY.map((s) => ({ url: s.url, priority: 20, category: s.category || null }));
const seeds = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'VexaBot', 'seeds.json'), 'utf8')).seeds;

(async () => {
  db.exec("UPDATE urls SET state = 'parked' WHERE state = 'queued'");
  const crawler = new Crawler(db, { maxDepth: 0, maxPerSite: Infinity, concurrency: 10 });
  crawler.enqueueRoot = () => {}; // only the listed pages
  crawler.enqueueSitemap = async () => {};
  const wanted = [...topics, ...homes, ...seeds];
  crawler.addSeeds(wanted);
  // Listed pages that were parked above go back in the queue.
  const unpark = db.prepare("UPDATE urls SET state = 'queued', depth = 0, priority = 20 WHERE url = ? AND state = 'parked'");
  for (const s of wanted) { const u = normalizeUrl(s.url); if (u) unpark.run(u); }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), Number(opt('minutes', 8)) * 60000);
  process.once('SIGINT', () => ac.abort());
  const stats = await crawler.run({ maxPages: 1e6, signal: ac.signal });
  clearTimeout(timer);
  const left = db.prepare("SELECT COUNT(*) AS n FROM urls WHERE state = 'queued'").get().n;
  db.exec("UPDATE urls SET state = 'queued' WHERE state = 'parked'");
  console.log(stats, `${left} left`);
  db.close();
})();
