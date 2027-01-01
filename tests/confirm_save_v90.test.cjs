'use strict';
/* v90 (31 Dec 2026): Confirm and save did nothing on Mike's "North 228AB" dictation. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.resolve(__dirname, '..');
const MedDictate = require(path.join(SITE, 'js/med-dictate/core.js'));
require(path.join(SITE, 'js/med-dictate/lexicon-obgyn.js'));

function createBoardSandbox() {
  const ctx = {
    console, setTimeout, clearTimeout, URLSearchParams, URL, Date, Intl, Math, JSON, Object, Array, Set, Map, RegExp, String, Number, Boolean, Error,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    location: { search: '', hash: '', href: 'http://localhost/board.html', pathname: '/board.html', protocol: 'http:' },
    history: { replaceState() {}, pushState() {} },
    navigator: { userAgent: 'node' },
    document: {
      getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {},
      createElement() { return { setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, toggle() {} }, style: {} }; },
      body: { appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } }
    },
    addEventListener() {}
  };
  ctx.self = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  for (const rel of ['js/sites-config.js', 'js/site.js', 'js/privacy-guard.js', 'js/med-dictate/core.js', 'js/med-dictate/lexicon-obgyn.js', 'js/med-dictate/site-csm.js', 'js/med-dictate/personal-dict.js', 'js/ld-board-sites.js', 'js/ld-board.js']) {
    let src = fs.readFileSync(path.join(SITE, rel), 'utf8');
    if (rel === 'js/ld-board.js') src = src.replace(/\ninit\(\);\s*$/, '\n');
    vm.runInContext(src, ctx, { filename: rel });
  }
  vm.runInContext("layout = SITES.unit.units.map(u => Object.assign({}, u, { rooms: u.rooms.map(String) })); activeUnit = 'all'; state = emptyState();", ctx);
  return ctx;
}
const board = createBoardSandbox();
const parse = t => board.parseDictation(t);

const MIKE = 'North 228AB G1 38 weeks three days admitted for chronic retention and active labor patient cervix now 80% of faced AROMGBS is positive and she is on penicillin She just had triggering blood pressure and is now on hydralazine protocol and protein Creatinine ratio is over eight magnesium on';

test('Mike 1 Jan: North 228AB parses cleanly to ld:228 + initials AB and saves', () => {
  const b = createBoardSandbox();
  const r = b.parseDictation(MIKE);
  assert.equal(r.room, 'ld:228');
  assert.equal(r.initials, 'AB');
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  assert.equal(r.ok, true);
  assert.match(r.applied.notes || '', /AROM GBS/);
  assert.doesNotMatch(r.applied.notes || '', /North 228/);
  b.applyParsed(r);
  assert.equal(vm.runInContext("state.patients['ld:228'].initials", b), 'AB');
});

test('skipped 2 North rooms glued to initials are still rejected', () => {
  for (const room of ['230', '242']) {
    const r = parse(MIKE.replace('North 228AB', 'North ' + room + 'AB'));
    assert.equal(r.initials, 'AB');
    assert.equal(r.room, '');
    assert.ok(r.errors.some(e => e.includes('Room ' + room + ' is not on the NORTH room list')), JSON.stringify(r.errors));
    assert.ok(!r.errors.some(e => /Start with a room number/.test(e)), JSON.stringify(r.errors));
    assert.match(r.applied.notes || '', /AROM GBS/);
    assert.equal(r.ok, false);
  }
});

test('default 2 North includes 228, and saved layouts gain it once while keeping customizations', () => {
  const b = createBoardSandbox();
  const plain = x => Array.from(x, String);
  const def = plain(vm.runInContext("SITES.unit.units[0].rooms", b));
  assert.equal(def[def.indexOf('226') + 1], '228');
  assert.equal(def[def.indexOf('228') + 1], '234');
  assert.deepEqual(plain(require(path.join(SITE, 'js/med-dictate/site-csm.js')).units['2N']), def);

  const custom = [
    { id: 'ld', name: 'My custom L&D', code: '2N', tab: '2 North', kind: 'ld', rooms: ['212', '226', '234', '238', '250', 'TR1'] },
    { id: '2s', name: '2 South (Antepartum/Postpartum)', code: '2S', tab: '2 South', kind: 'appp', rooms: ['206', '266', '280'] }
  ];
  const out = JSON.parse(vm.runInContext('JSON.stringify((() => {' +
    'const units = ' + JSON.stringify(custom) + ';' +
    'localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, site: siteId, units: units, tags: ["2n-2026-11-30", "2s-280-2026-12-04", "ld-tr-2026-12-24", "2s-266-2026-12-24"] }));' +
    'const first = loadLayout();' +
    'const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY));' +
    'const reloaded = loadLayout();' +
    'saved.units[0].rooms = saved.units[0].rooms.filter(r => String(r) !== "228");' +
    'localStorage.setItem(LAYOUT_KEY, JSON.stringify(saved));' +
    'const afterRemoval = loadLayout();' +
    'return { first, saved, reloaded, afterRemoval };' +
    '})())', b));
  assert.deepEqual(out.first[0].rooms, ['212', '226', '228', '234', '238', '250', 'TR1']);
  assert.equal(out.first[0].name, 'My custom L&D');
  assert.deepEqual(out.first[1].rooms, ['206', '266', '280']);
  assert.deepEqual(out.reloaded, out.first);
  assert.ok(out.saved.tags.includes('ld-228-2027-01-01'));
  assert.ok(!out.afterRemoval[0].rooms.includes('228'), 'a later intentional removal must stay removed');
});

test('glued room + initials on a real 2 North room saves as that room', () => {
  for (const t of ['North 238AB', 'N238AB', '2N 238AB', 'room 238AB', '238AB', 'North 238AB G1']) {
    const r = parse(t);
    assert.equal(r.room, 'ld:238', t + ' -> ' + r.room + ' ' + JSON.stringify(r.errors));
    assert.equal(r.initials, 'AB', t);
    assert.equal(r.ok, true, t + ' ' + JSON.stringify(r.errors));
  }
  const mid = parse('She is in room north 238AB G1');
  assert.equal(mid.room, 'ld:238');
  assert.equal(mid.initials, 'AB');
});

test('single trailing bed letter on off-floor consults is kept', () => {
  assert.equal(parse('3S 310A headache').room, 'consult:3S 310A');
  assert.equal(parse('5S 412B headache').room, 'consult:5S 412B');
  assert.equal(parse('Patient in 3S 310 with headache').room, 'consult:3S 310');
});

test('AROMGBS / SROMGBS / PROMGBS are split', () => {
  const n = t => MedDictate.normalize(t, { mode: 'board', packs: ['obgyn'], site: 'csm' }).text;
  assert.match(n('cervix now AROMGBS is positive'), /AROM GBS/);
  assert.match(n('SROMGBS positive'), /SROM GBS/);
  assert.match(n('PROMGBS positive'), /PROM GBS/);
});

test('Confirm and save is not a disabled button that looks live', () => {
  const src = fs.readFileSync(path.join(SITE, 'js/ld-board.js'), 'utf8');
  assert.match(src, /id="parseConfirm" \$\{parsed\.ok \? "" : 'aria-disabled="true"'\}/);
  assert.doesNotMatch(src, /id="parseConfirm" \$\{parsed\.ok \? "" : "disabled"\}/);
  assert.match(src, /parseConfirmWhy/);
  const css = fs.readFileSync(path.join(SITE, 'css/ld-board.css'), 'utf8');
  assert.match(css, /aria-disabled="true"/);
});
