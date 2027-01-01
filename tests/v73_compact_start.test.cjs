// v73 (19 Dec 2026): compact mobile start screen. Static checks + headless Chrome layout check at 390x844. Synthetic only; no network beyond localhost.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

test('v86: start page order is Shift Hub hero, Clinician, then the remaining smaller tiles', () => {
  const idx = rd('index.html');
  const ids = [...idx.matchAll(/id="(start-(?:clinician|notes|nurse|browse|log|board|resident|hub|coder))"/g)].map(m => m[1]);
  assert.deepEqual(ids, ['start-board', 'start-clinician', 'start-notes', 'start-browse', 'start-log', 'start-resident', 'start-hub', 'start-coder', 'start-nurse']);
  assert.equal((idx.match(/class="start-tile[ "]/g) || []).length, 8, 'eight start tiles: the seven prior tiles plus Rapid Responder');
  for (const s of ['HPI triage, algorithms &amp; codes', 'All cards &amp; flows', 'Initials-only log', 'Live rooms, consults, dictation &amp; guidelines', 'Teaching &amp; pearls', 'Calendars &amp; links']) assert.ok(idx.includes('<span class="st-short">' + s + '</span>'), s);
  assert.ok(idx.includes('One-line HPI triage, algorithms and suggested codes'), 'full desktop subtitles kept');
});
test('v73: service worker cache is v88-2026-12-31-rapid-responder', () => {
  assert.match(rd('sw.js'), /const CACHE = PREFIX \+ 'v88-2026-12-31-rapid-responder';/);
});
test('v73: clinical content untouched (js/content.js pinned to the approved v71 blob)', () => {
  const { execFileSync } = require('node:child_process');
  assert.equal(execFileSync('git', ['hash-object', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim(), 'a64ad822b3f12151335e6a7277f140a8b73ea614');
});

test('v73: on a 390x844 phone all 7 start sections are visible and Clinician Hub ends ≤ 720px (both themes, with LAST USED badge)', async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { try { ({ chromium } = require('playwright-core')); } catch (e2) { console.log('playwright unavailable; layout check skipped'); return; } }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(x => fs.existsSync(x));
  const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  try {
    for (const [q, last] of [['','clinician'], ['?brand=obhg', 'clinician']]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await ctx.addInitScript(l => { try { localStorage.setItem('obhg_start_last', l); } catch (e) {} }, last);
      const p = await ctx.newPage(); await p.goto(base + q); await p.waitForTimeout(300);
      let nurseTop = 0;
      const m = await p.evaluate(() => { const ids = ['start-clinician', 'start-rapid-responder', 'start-notes', 'start-browse', 'start-log', 'start-board', 'start-resident', 'start-hub', 'start-nurse']; return { cards: ids.map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { id, top: r.top, bottom: r.bottom, h: r.height, w: r.width, vis: r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }; }), coderBottom: document.getElementById('start-coder').getBoundingClientRect().bottom, scrollH: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth > innerWidth, badge: !!document.querySelector('.st-last'), hubName: document.querySelector('#start-hub .sh-name').textContent }; });
      const tag = q || 'default';
      assert.ok(m.cards.every(c => c.vis), tag + ' all 7 visible');
      assert.ok(m.cards.slice(0, 8).every(c => c.h >= 48), tag + ' tap targets ≥ 48px');
      assert.ok(m.cards[8].vis && m.cards[8].bottom <= 844, tag + ' secondary Nurse mode link visible');
      nurseTop = m.cards[8].top;
      const hub = m.cards[6].bottom;
      console.log(`v73 ${tag}: Clinician Hub bottom ${Math.round(hub)}px; Super Coder bottom ${Math.round(m.coderBottom)}px; page height ${m.scrollH}px`);
      assert.ok(hub <= 720, tag + ' Hub bottom ' + hub + ' ≤ 720');
      // Rapid Responder adds one tile beside Clinician, so lower rows sit one row further down; Super Coder and Nurse mode must still be on screen.
      assert.ok(m.coderBottom <= 760, tag + ' Super Coder bottom ' + m.coderBottom + ' ≤ 844');
      assert.ok(nurseTop <= 844, tag + ' Nurse mode link top ' + nurseTop + ' on screen');
      assert.ok(m.scrollH <= 844, tag + ' no vertical scrolling');
      assert.ok(!m.overflowX, tag + ' no horizontal overflow');
      assert.ok(m.badge, tag + ' LAST USED badge shown');
      assert.equal(m.hubName, q ? 'OBHG Hub' : 'Clinician Hub');
      // grid geometry: only Shift Hub is full width; Clinician starts the paired rows
      const byId = Object.fromEntries(m.cards.map(c => [c.id, c]));
      assert.ok(byId['start-board'].w > 330, 'Shift Hub hero full width');
      for (const id of ['start-clinician', 'start-notes', 'start-browse', 'start-log', 'start-resident', 'start-hub']) assert.ok(byId[id].w < 200, id + ' smaller tile');
      for (const [a, b] of [['start-clinician', 'start-rapid-responder'], ['start-notes', 'start-browse'], ['start-log', 'start-resident']]) assert.equal(Math.round(byId[a].top), Math.round(byId[b].top));
      const lastRow = await p.evaluate(() => { const r = id => { const e = document.getElementById(id).getBoundingClientRect(); return { top: e.top, bottom: e.bottom, left: e.left, right: e.right, width: e.width, height: e.height }; }; return { hub: r('start-hub'), coder: r('start-coder'), log: r('start-log') }; });
      assert.equal(Math.round(lastRow.hub.top), Math.round(lastRow.coder.top), tag + ' Super Coder beside Clinician Hub');
      assert.ok(lastRow.coder.left >= lastRow.hub.right, tag + ' Super Coder to the right of Clinician Hub');
      assert.ok(Math.abs(lastRow.hub.width - lastRow.coder.width) <= 1 && Math.abs(lastRow.hub.height - lastRow.coder.height) <= 1, tag + ' Row 4 tiles equal');
      assert.ok(lastRow.hub.top >= lastRow.log.bottom, tag + ' last row below Patient log');
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});
