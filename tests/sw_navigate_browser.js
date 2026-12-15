// Service worker navigation cache: visiting board.html must not overwrite the cached start page.
// Run: BASE=http://127.0.0.1:8932/ node tests/sw_navigate_browser.js
'use strict';
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8932/').replace(/\/?$/, '/');

function looksLike(text) {
  if (/id="start-clinician"/.test(text)) return 'index';
  if (/id="shareBtn"|id="scanBtn"/.test(text)) return 'board';
  if (/id="nurse-main"/.test(text)) return 'nurse';
  return 'other';
}

(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  let n = 0, f = 0;
  const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL  ' + m); } else console.log('PASS  ' + m); };
  const ctx = await br.newContext({ viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.18 Mobile Safari/537.36' });
  const p = await ctx.newPage();

  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForSelector('#start-clinician');
  const ready = await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    // Precache may still be filling
    for (let i = 0; i < 20; i++) {
      const keys = await caches.keys();
      if (keys.some(k => /v65-2026-12-15-goatcounter-board-nurse|v59-2026-12-06-fillempty/.test(k))) {
        const k = keys.find(x => /obhg-triage-/.test(x));
        const c = await caches.open(k);
        const reqs = await c.keys();
        if (reqs.some(r => /index\.html/.test(r.url))) return { keys, cache: k };
      }
      await new Promise(r => setTimeout(r, 200));
    }
    return { keys: await caches.keys(), cache: null };
  });
  ok(ready.cache && /v65-2026-12-15-goatcounter-board-nurse/.test(ready.cache), 'SW installed cache v65-2026-12-15-goatcounter-board-nurse: ' + JSON.stringify(ready.keys));

  await p.goto(BASE + 'board.html', { waitUntil: 'networkidle' });
  await p.waitForSelector('#board, #shareBtn');
  await p.waitForTimeout(600);

  const after = await p.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys()) {
      const c = await caches.open(k);
      for (const r of await c.keys()) {
        const u = r.url;
        if (/index\.html|board\.html|nurse\.html|\/$/.test(new URL(u).pathname) || /\/obhg-triage\/?$/.test(u)) {
          const resp = await c.match(r);
          const text = resp ? await resp.clone().text() : '';
          out.push({ cache: k, url: u, len: text.length, start: /id="start-clinician"/.test(text), board: /id="shareBtn"/.test(text), nurse: /id="nurse-main"/.test(text) });
        }
      }
    }
    return out;
  });
  const indexEntries = after.filter(e => /index\.html$/.test(e.url) || /\/$/.test(new URL(e.url).pathname));
  const boardEntries = after.filter(e => /board\.html/.test(e.url));
  ok(boardEntries.length > 0 && boardEntries.every(e => e.board && !e.start), 'cached board.html is the Unit board: ' + JSON.stringify(boardEntries));
  ok(indexEntries.length > 0 && indexEntries.every(e => e.start && !e.board),
    'after visiting board.html, cached start/index is still the start page (not the board): ' + JSON.stringify(indexEntries.map(e => ({ url: e.url, start: e.start, board: e.board, len: e.len }))));

  // Offline: index.html must still be the start page
  await ctx.setOffline(true);
  const offline = await p.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded' }).catch(e => ({ error: String(e) }));
  ok(offline && !offline.error && offline.ok(), 'offline navigation to index.html succeeds');
  const offlineIsStart = await p.evaluate(() => !!document.getElementById('start-clinician') && !document.getElementById('shareBtn'));
  ok(offlineIsStart, 'offline index.html is the start page, not the Unit board');
  await p.goto(BASE + 'board.html', { waitUntil: 'domcontentloaded' });
  const offlineBoard = await p.evaluate(() => !!document.getElementById('shareBtn') && !document.getElementById('start-clinician'));
  ok(offlineBoard, 'offline board.html is still the Unit board');

  console.log((n - f) + '/' + n + ' sw-navigate checks');
  await br.close();
  process.exitCode = f ? 1 : 0;
})().catch(err => { console.error('FATAL', err); process.exit(1); });
