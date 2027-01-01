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

test('Mike 31 Dec: North 228AB splits into room 228 + initials AB, and says 228 is not on 2 North', () => {
  const r = parse(MIKE);
  assert.equal(r.initials, 'AB');
  assert.equal(r.room, '');
  assert.ok(r.errors.some(e => /Room 228 is not on the NORTH room list/.test(e)), JSON.stringify(r.errors));
  assert.ok(!r.errors.some(e => /Start with a room number/.test(e)), JSON.stringify(r.errors));
  assert.match(r.applied.notes || '', /AROM GBS/);
  assert.doesNotMatch(r.applied.notes || '', /North 228/);
  assert.equal(r.ok, false);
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
