/* tests/clocks.test.cjs — Tap-to-edit running clocks + Quick Clinical Clocks + Custom Quick Clock (v85 production). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.resolve(__dirname, '..');
const MIN = 60000, HOUR = 3600000;

function loadClocks() {
  const store = {};
  const noop = () => {};
  const el = () => ({ setAttribute: noop, getAttribute() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, appendChild: noop, insertAdjacentElement: noop, classList: { add: noop, remove: noop, toggle: noop }, style: {}, addEventListener: noop });
  const ctx = {
    console, setTimeout, clearTimeout, setInterval() { return 0; }, URLSearchParams, Date, Math, JSON, Object, Array, Set, Map, RegExp, String, Number, Boolean, Error, Promise,
    localStorage: { getItem(k) { return k in store ? store[k] : null; }, setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; } },
    location: { search: '', hash: '', pathname: '/board.html', href: 'http://localhost/board.html' },
    navigator: { userAgent: 'node' },
    MutationObserver: class { observe() {} },
    CustomEvent: class { constructor(t) { this.type = t; } },
    document: {
      readyState: 'complete', getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
      addEventListener: noop, dispatchEvent: noop, createElement: el,
      body: { appendChild: noop, classList: { add: noop, remove: noop } }
    },
    addEventListener: noop
  };
  ctx.self = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(SITE, 'js/clocks.js'), 'utf8'), ctx);
  return { C: ctx.ClinicalClocks, store };
}
const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
const hm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const PT = { initials: 'AB', room: '238', roomKey: 'ld:238' };

test('Quick Clinical Clocks: all new presets exist with the right durations; existing presets kept', () => {
  const { C } = loadClocks();
  const want = { 'q-bp20': 20, 'q-gbs4': 240, 'q-gbs8': 480, 'q-mag24': 1440, 'q-exam2': 120, 'q-exam4': 240, 'q-pph15': 15, 'q-pph30': 30, 'q-oxyna6': 360, 'q-oxyrest12': 720 };
  for (const [id, min] of Object.entries(want)) { assert.ok(C.PRESETS[id], id + ' missing'); assert.equal(C.PRESETS[id].min, min, id); }
  assert.match(C.PRESETS['q-gbs4'].label, /PCN \/ Amp/);
  assert.match(C.PRESETS['q-gbs8'].label, /Ancef/);
  const quick = C.PACKS.find(p => p.id === 'quick');
  assert.ok(quick, 'quick pack missing');
  assert.equal(C.PACKS[0].id, 'quick', 'quick pack should be first in the picker');
  assert.deepEqual(Array.from(quick.ids), Object.keys(want));
  for (const id of ['htn-confirm', 'lab1', 'hyd1', 'nif1', 'mag-24', 'txa', 'balloon', 'gbs4', 'beta2', 'obed-eval30', 'cat2']) assert.ok(C.PRESETS[id], 'existing preset ' + id + ' lost');
  for (const pk of ['htn', 'pph', 'labor', 'vte', 'obed', 'inf']) assert.ok(C.PACKS.some(p => p.id === pk), 'existing pack ' + pk + ' lost');
});

test('Starting a new clinical clock sets due = start + preset length', () => {
  const { C } = loadClocks();
  const base = at(2026, 12, 31, 10, 0);
  const c = C.startPreset('q-bp20', PT, { base });
  assert.equal(c.baseAt, base);
  assert.equal(c.dueAt, base + 20 * MIN);
  const m = C.startPreset('q-mag24', PT, { base });
  assert.equal(m.dueAt, base + 24 * HOUR);
  assert.equal(C.active().length, 2);
});

test('Custom Quick Clock: short label + custom length', () => {
  const { C } = loadClocks();
  const r = C.startCustom(PT, { min: 150, action: 'Repeat labs' });
  assert.ok(r.clock, r.error);
  assert.equal(r.clock.action, 'Repeat labs');
  assert.equal(r.clock.preset, 'custom');
  assert.equal(r.clock.dueAt - r.clock.baseAt, 150 * MIN);
  const bad = C.startCustom(PT, { min: 30, action: '' });
  assert.ok(bad.error);
});

test('Edit Start Time recalculates Due Time from the clock length (Cook logged 25 min late)', () => {
  const { C } = loadClocks();
  const logged = at(2026, 12, 31, 14, 25);
  const c = C.startPreset('balloon', PT, { base: logged }); // 12 h
  const e = C.editStart(c.id, '14:00');
  assert.equal(e.baseAt, at(2026, 12, 31, 14, 0));
  assert.equal(e.dueAt, at(2026, 12, 31, 14, 0) + 12 * HOUR);
  const saved = JSON.parse(C.load && JSON.stringify(C.active()[0]));
  assert.equal(saved.baseAt, at(2026, 12, 31, 14, 0), 'persisted to localStorage');
});

test('Edit Due Time updates the due timestamp directly and keeps start', () => {
  const { C } = loadClocks();
  const base = at(2026, 12, 31, 9, 0);
  const c = C.startPreset('q-exam4', PT, { base });
  const e = C.editDue(c.id, '13:30');
  assert.equal(e.baseAt, base);
  assert.equal(e.dueAt, at(2026, 12, 31, 13, 30));
});

test('Midnight rollover: start 23:40 with a 2 h clock is due 01:40 next day', () => {
  const { C } = loadClocks();
  const c = C.startPreset('q-exam2', PT, { base: at(2026, 12, 31, 23, 10) });
  const e = C.editStart(c.id, '23:40');
  assert.equal(e.baseAt, at(2026, 12, 31, 23, 40));
  assert.equal(e.dueAt, at(2027, 1, 1, 1, 40));
  assert.equal(hm(e.dueAt), '01:40');
});

test('Midnight rollover: due time moved across midnight lands on the next day', () => {
  const { C } = loadClocks();
  const c = C.startPreset('q-exam2', PT, { base: at(2026, 12, 31, 21, 30) }); // due 23:30
  const e = C.editDue(c.id, '00:30');
  assert.equal(e.dueAt, at(2027, 1, 1, 0, 30));
});

test('Nudges -30m / -15m / +15m / +30m / +1h shift start and due together', () => {
  for (const n of [-30, -15, 15, 30, 60]) {
    const { C } = loadClocks();
    const base = at(2026, 12, 31, 10, 0);
    const c = C.startPreset('q-gbs4', PT, { base });
    const e = C.nudgeClock(c.id, n);
    assert.equal(e.baseAt, base + n * MIN, 'start nudge ' + n);
    assert.equal(e.dueAt, base + 4 * HOUR + n * MIN, 'due nudge ' + n);
  }
});

test('Nudge backward across midnight: 00:10 - 30m -> 23:40 previous day', () => {
  const { C } = loadClocks();
  const c = C.startPreset('q-bp20', PT, { base: at(2027, 1, 1, 0, 10) });
  const e = C.nudgeClock(c.id, -30);
  assert.equal(e.baseAt, at(2026, 12, 31, 23, 40));
  assert.equal(hm(e.baseAt), '23:40');
  assert.equal(e.dueAt, at(2026, 12, 31, 23, 40) + 20 * MIN);
});

test('Picker across midnight: setting start 23:40 when start was 00:10 picks the previous day', () => {
  const { C } = loadClocks();
  const c = C.startPreset('q-exam2', PT, { base: at(2027, 1, 1, 0, 10) });
  const e = C.editStart(c.id, '23:40');
  assert.equal(e.baseAt, at(2026, 12, 31, 23, 40));
  assert.equal(e.dueAt, at(2027, 1, 1, 1, 40));
});

test('Clear / Remove Clock drops it from active clocks and persists', () => {
  const { C, store } = loadClocks();
  const a = C.startPreset('q-pph15', PT, { base: Date.now() });
  const b = C.startPreset('q-oxyna6', PT, { base: Date.now() });
  C.removeClock(a.id);
  const act = C.active();
  assert.equal(act.length, 1);
  assert.equal(act[0].id, b.id);
  const persisted = JSON.parse(store.obhg_clocks_v1);
  assert.equal(persisted.clocks.find(c => c.id === a.id).status, 'cancelled');
});

test('Copy text (clock export) reflects edited due times', () => {
  const { C } = loadClocks();
  const c = C.startPreset('q-oxyrest12', PT, { base: at(2026, 12, 31, 6, 0) });
  C.editDue(c.id, '19:15');
  assert.match(C.copyText(), /19:15/);
});

test('UI wiring: edit sheet has Start/Due time inputs, nudge chips, Save / Done and Clear; content.js untouched marker', () => {
  const src = fs.readFileSync(path.join(SITE, 'js/clocks.js'), 'utf8');
  assert.match(src, /id="clkEditStart"/);
  assert.match(src, /id="clkEditDue"/);
  assert.match(src, /const NUDGES = \[-30, -15, 15, 30, 60\]/);
  assert.match(src, /Save \/ Done/);
  assert.match(src, /Clear \/ Remove Clock/);
  assert.match(src, /Custom Quick Clock/);
  assert.match(src, /id="clkCustH"/);
  const sw = fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8');
  assert.match(sw, /v87-2026-12-31-dictate-sitepack/);
});
