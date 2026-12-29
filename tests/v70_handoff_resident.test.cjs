// v70: Shift-End Handoff Summary + Resident Mode (static checks). Run as part of npm test.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

test('v70: service worker cache is v83-2026-12-28-patient-education-es-full and precaches the new files', () => {
  const sw = rd('sw.js');
  assert.match(sw, /const CACHE = PREFIX \+ 'v83-2026-12-28-patient-education-es-full';/);
  for (const a of ['./resident.html', './css/resident.css', './js/resident.js', './js/handoff.js', './css/handoff.css']) assert.ok(sw.includes("'" + a + "'"), a + ' precached');
});
test('v70: sw.js caches resident.html under its own navigation key (like board.html and nurse.html)', () => {
  const sw = rd('sw.js');
  assert.match(sw, /path\.endsWith\('\/resident\.html'\) \? '\.\/resident\.html'/);
  assert.match(sw, /path\.endsWith\('\/board\.html'\) \? '\.\/board\.html'/);
  assert.match(sw, /path\.endsWith\('\/nurse\.html'\) \? '\.\/nurse\.html'/);
});
test('v71: js/content.js is the approved ANT-VP + FD-ANT-TRAUMA version (Doc owns clinical cards)', () => {
  const now = execFileSync('git', ['hash-object', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim();
  // v71 (19 Dec 2026): content changed by the approved ANT-VP card + FD-ANT-TRAUMA patch; pinned to the v71 blob.
  assert.equal(now, '9dde7142bf28cb988bdad999aff995f740454c09');
  assert.equal(crypto.createHash('md5').update(fs.readFileSync(path.join(root, 'js/content.js'))).digest('hex'), 'f2a235f61202915baf0853472fe5d357');
});
test('v70: start page has a Resident Mode tile (no UAMS branding) linking to resident.html', () => {
  const html = rd('index.html');
  const m = html.match(/<a class="start-tile" id="start-resident"[\s\S]*?<\/a>/);
  assert.ok(m, 'tile present');
  assert.match(m[0], /href="resident\.html"/);
  assert.match(m[0], /<span class="st-name">Resident Mode<\/span>/);
  assert.doesNotMatch(m[0], /UAMS/i);
  assert.match(rd('js/app.js'), /start-resident/);
});
test('v70: resident.html is titled Resident Mode, has GoatCounter, CSP, 5 tabs and no UAMS branding', () => {
  const html = rd('resident.html');
  assert.match(html, /<title>Resident Mode · OB OnCall<\/title>/);
  assert.match(html, /<h1>Resident Mode<\/h1>/);
  assert.doesNotMatch(html + rd('js/resident.js'), /UAMS/i);
  assert.match(html, /data-goatcounter="https:\/\/obhgtriage\.goatcounter\.com\/count"/);
  assert.match(html, /script-src 'self' https:\/\/gc\.zgo\.at/);
  for (const t of ['call', 'super', 'notes', 'cards', 'shift']) assert.ok(html.includes('id="tab-' + t + '"'), t);
  assert.ok(html.includes('id="res-start"') && html.includes('id="res-app"'));
  assert.ok(!/<\\\/script>/.test(html), 'script tags not escaped');
});
test('v70: every card ID used by Resident Mode exists in js/content.js', () => {
  const vm = require('node:vm'); const ctx = { self: {} }; vm.createContext(ctx); vm.runInContext(rd('js/content.js'), ctx); const C = ctx.self.CONTENT;
  const ids = new Set(C.items.map(i => i.id));
  const js = rd('js/resident.js');
  const used = new Set([...js.matchAll(/'((?:FD-)?[A-Z]+-[A-Z0-9-]+|FORMULARY)'/g)].map(m => m[1]));
  assert.ok(used.size >= 40, 'card ids found: ' + used.size);
  const missing = [...used].filter(id => !ids.has(id));
  assert.deepEqual(missing, []);
  for (const id of ['ANT-04', 'PP-01', 'SYS-02', 'FD-SYS-03', 'LND-01', 'LND-05', 'ANT-01', 'ANT-02', 'LND-09', 'LND-10', 'SYS-04', 'SYS-05']) assert.ok(used.has(id), id + ' linked');
});
test('v70: Resident Mode phone list uses only the verified CSM numbers', () => {
  const js = rd('js/resident.js');
  const block = js.slice(js.indexOf('const PHONES'), js.indexOf('function ladder'));
  const nums = [...block.matchAll(/\d{3}-\d{4}|\d{3}-\d{3}-\d{4}/g)].map(m => m[0]).sort();
  assert.deepEqual(nums, ['724-2635', '724-2688', '724-2845', '724-2922', '724-2977', '724-7120', '724-8726', '903-556-8043', '903-748-2675'].sort());
  assert.ok(!/\[confirm\]/.test(block));
});
test('v70: index.html#card=<ID> route exists in app.js', () => {
  assert.match(rd('js/app.js'), /#card=/);
});
test('v70: board has the Handoff button, view and js/handoff.js; handoff uses the privacy guard', () => {
  const b = rd('board.html');
  assert.ok(b.includes('id="handoffBtn"') && b.includes('id="handoffView"') && b.includes('js/handoff.js') && b.includes('css/handoff.css'));
  for (const id of ['handoffCopy', 'handoffPrint', 'handoffQr', 'handoffClose']) assert.ok(b.includes('id="' + id + '"'), id);
  const h = rd('js/handoff.js');
  assert.match(h, /PG\.scrub/);
  assert.match(h, /handoffNote/);
  assert.match(h, /B\.openQrShare\(\)/);
  assert.match(rd('js/ld-board.js'), /self\.OBBoard = \{/);
});

test('v70.1: Doc sign-off edits applied verbatim to js/resident.js', () => {
  const js = rd('js/resident.js');
  for (const str of [
    ": 'indirect: resident evaluates and gives the disposition after discussion with the laborist; no laborist bedside evaluation required. A PGY3 formally signed off by the supervising laborist or site director may manage low-risk triage under indirect supervision; the disposition is still discussed with the laborist before the patient leaves.'",
    "'Patients of private (non-OBHG) physicians: residents may help with their care only when that physician wants resident involvement and gives permission; the private physician then supervises that care.'",
    "'<b>Direct</b>: PGY2 SVD stays direct, including after sign-off; indirect supervision for normal SVD is only for a PGY3 formally signed off. Any SVD that is not low-risk stays direct.'",
    "Medicare also requires the teaching physician to be present for the key or critical portions of E/M services and procedures, with presence documented. The Primary Care Exception does not apply to inpatient L&D services. Supervision by a CNM does not support physician teaching-physician billing.",
    "Symptomatic influenza after cesarean counts under the major systemic-infection item: prophylaxis until discharge (in hospital only); the ≥10-day post-discharge extension is COVID-19 only."
  ]) assert.ok(js.includes(str), 'present: ' + str.slice(0, 60));
  assert.ok(!js.includes('direct supervision default until formally signed off'));
});
