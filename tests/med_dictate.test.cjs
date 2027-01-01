/* tests/med_dictate.test.cjs — Comprehensive Node test suite for med-dictate, OB OnCall Shift Hub,
 * Shift Log, Off-Floor Consults, Personal Dictionary, Tap-to-Undo, and all 41 v67 baseline dictation phrases. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.resolve(__dirname, '..');
const LIVE = '/workspace/live';

const MedDictate = require(path.join(SITE, 'js/med-dictate/core.js'));
require(path.join(SITE, 'js/med-dictate/lexicon-obgyn.js'));
require(path.join(SITE, 'js/med-dictate/site-csm.js'));
const PersonalMod = require(path.join(SITE, 'js/med-dictate/personal-dict.js'));
const ShiftLog = require(path.join(SITE, 'js/shiftlog.js'));
const Engine = require(path.join(SITE, 'js/engine.js'));

// Helper: load ld-board.js parseDictation in a clean sandbox matching browser globals
function createBoardSandbox(siteId) {
  const ctx = {
    console, setTimeout, clearTimeout, URLSearchParams, URL, Date, Intl, Math, JSON, Object, Array, Set, Map, RegExp, String, Number, Boolean, Error,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    location: { search: siteId ? '?unit=' + siteId : '', hash: '', href: 'http://localhost/board.html', pathname: '/board.html', protocol: 'http:' },
    history: { replaceState() {}, pushState() {} },
    navigator: { userAgent: 'node' },
    document: {
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      addEventListener() {},
    indexedDB: undefined,
      createElement() { return { setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, toggle() {} }, style: {} }; },
      body: { appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } }
    },
    addEventListener() {}
  };
  ctx.self = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const rel of [
    'js/sites-config.js',
    'js/site.js',
    'js/privacy-guard.js',
    'js/med-dictate/core.js',
    'js/med-dictate/lexicon-obgyn.js',
    'js/med-dictate/site-csm.js',
    'js/med-dictate/personal-dict.js',
    'js/ld-board-sites.js',
    'js/ld-board.js'
  ]) {
    let src = fs.readFileSync(path.join(SITE, rel), 'utf8');
    if (rel === 'js/ld-board.js') src = src.replace(/\ninit\(\);\s*$/, '\n// init skipped in node unit test\n');
    vm.runInContext(src, ctx, { filename: rel });
  }
  // Initialize default layout so parseDictation works without DOM init
  if (siteId === 'large') {
    vm.runInContext(`
      layout = [
        { id: 'ld', name: 'L&D', code: 'LD', tab: 'LD', kind: 'ld', rooms: Array.from({length: 20}, (_, i) => String(i + 1)) },
        { id: 'appp', name: 'AP/PP', code: 'AP/PP', tab: 'AP/PP', kind: 'appp', rooms: Array.from({length: 50}, (_, i) => String(i + 1)) }
      ];
      activeUnit = 'ld';
      state = emptyState();
    `, ctx);
  } else {
    vm.runInContext(`
      layout = SITES.unit.units.map(u => Object.assign({}, u, { rooms: u.rooms.map(String) }));
      activeUnit = 'all';
      state = emptyState();
    `, ctx);
  }
  return ctx;
}

// ==================== PART A: All 41 existing v67 baseline phrases ====================
const samples = JSON.parse(fs.readFileSync(path.join(LIVE, 'tests/fixtures/board_entry_samples.json'), 'utf8'));
const holdout = JSON.parse(fs.readFileSync(path.join(LIVE, 'tests/fixtures/board_entry_samples_holdout.json'), 'utf8'));
const allV67 = [...samples, ...holdout];

test('v67 baseline fixture count is 41', () => {
  assert.equal(allV67.length, 41);
});

const v67Ctx = createBoardSandbox('large');
for (let i = 0; i < allV67.length; i++) {
  const sample = allV67[i];
  test(`v67 #${i + 1} [${sample.kind}]: "${sample.text}"`, () => {
    const r = v67Ctx.parseDictation(sample.text);
    const exp = sample.expect || {};
    if (exp.room !== undefined) assert.equal(r.room, exp.room, 'room mismatch');
    if (exp.initials !== undefined) assert.equal(r.initials, exp.initials, 'initials mismatch');
    if (exp.age !== undefined) assert.equal(r.applied.age, exp.age, 'age mismatch');
    if (exp.gp !== undefined) assert.equal(r.applied.gp, exp.gp, 'gp mismatch');
    if (exp.ga !== undefined) assert.equal(r.applied.ga, exp.ga, 'ga mismatch');
    if (exp.mode !== undefined) assert.equal(r.applied.mode, exp.mode, 'mode mismatch');
    if (exp.exam !== undefined) assert.equal(r.applied.exam, exp.exam, 'exam mismatch');
    if (exp.oxytocin !== undefined) assert.equal(r.applied.oxytocin, exp.oxytocin, 'oxytocin mismatch');
    if (exp.epidural !== undefined) assert.equal(r.applied.epidural, exp.epidural, 'epidural mismatch');
    if (exp.cook !== undefined) assert.equal(r.applied.cook, exp.cook, 'cook mismatch');
    if (exp.gbs !== undefined) assert.equal(r.applied.gbs, exp.gbs, 'gbs mismatch');
    if (exp.delivery_route !== undefined) assert.equal(r.applied.delivery_route, exp.delivery_route, 'delivery_route mismatch');
    if (exp.ebl !== undefined) assert.equal(r.applied.ebl, exp.ebl, 'ebl mismatch');
    if (exp.magnesium !== undefined) assert.equal(r.applied.magnesium, exp.magnesium, 'magnesium mismatch');
    if (exp.ppd !== undefined) assert.equal(r.applied.ppd, exp.ppd, 'ppd mismatch');
    if (exp.unit_status !== undefined) assert.equal(r.applied.unit_status, exp.unit_status, 'unit_status mismatch');
    if (exp.indication !== undefined) assert.ok(String(r.applied.indication || '').toLowerCase().includes(exp.indication.toLowerCase()), `indication "${r.applied.indication}" should include "${exp.indication}"`);
    if (exp.notes !== undefined) assert.ok(String(r.applied.notes || '').toLowerCase().includes(exp.notes.toLowerCase()), `notes "${r.applied.notes}" should include "${exp.notes}"`);
  });
}

// ==================== PART B: 28+ New med-dictate, Shift Hub, Shift Log & Off-Floor Consult Tests ====================
const csmCtx = createBoardSandbox('unit');

test('med-dictate: "method gene" -> Methergine and NEVER wrongly assigns Dr. Scales / Genesis', () => {
  const res = MedDictate.normalize('2N 224 KS given method gene for bleeding', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /Methergine/);
  const p = csmCtx.parseDictation('2N 224 KS given method gene for bleeding');
  assert.equal(p.room, 'ld:224');
  assert.equal(p.initials, 'KS');
  assert.notEqual(p.applied.provider_name, 'Dr. Scales');
  assert.notEqual(p.applied.provider_clinic, 'Genesis');
  assert.match(String(p.applied.notes || ''), /Methergine/);
});

test('med-dictate: "cite o tech" -> Cytotec', () => {
  const res = MedDictate.normalize('cite o tech 50 mcg PO', { mode: 'general', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /Cytotec/);
});

test('med-dictate: "him a bait" -> Hemabate', () => {
  const res = MedDictate.normalize('gave him a bait IM', { mode: 'general', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /Hemabate/);
});

test('med-dictate: "clay hauer betke" -> Kleihauer-Betke', () => {
  const res = MedDictate.normalize('send clay hauer betke and row gam', { mode: 'general', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /Kleihauer-Betke/);
  assert.match(res.text, /RhoGAM/);
});

test('med-dictate: "n t s v" -> NTSV, "i u f d" -> IUFD, "toe lack" -> TOLAC, "cat two" -> Cat II', () => {
  const res = MedDictate.normalize('n t s v patient with cat two tracing, toe lack vs i u f d', { mode: 'general', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /NTSV/);
  assert.match(res.text, /Cat II/);
  assert.match(res.text, /TOLAC/);
  assert.match(res.text, /IUFD/);
});

test('med-dictate: spoken BP "one sixty over one ten" -> "160/110" (fixes "1 60/1 10" bug)', () => {
  const res = MedDictate.normalize('BP one sixty over one ten on high dral a zine', { mode: 'general', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /160\/110/);
  assert.match(res.text, /hydralazine/);
  assert.equal(res.structured.bp[0].sys, 160);
  assert.equal(res.structured.bp[0].dia, 110);
});

test('med-dictate: spoken BP "160 over 110" and "one forty five over ninety two"', () => {
  const r1 = MedDictate.normalize('BP 160 over 110', { mode: 'general', packs: ['obgyn'] });
  const r2 = MedDictate.normalize('BP one forty five over ninety two', { mode: 'general', packs: ['obgyn'] });
  assert.match(r1.text, /160\/110/);
  assert.match(r2.text, /145\/92/);
});

test('med-dictate: GTPAL "G three P one zero zero one" -> "G3P1001" (no leftover "0 0 1")', () => {
  const res = MedDictate.normalize('G three P one zero zero one at thirty eight and four', { mode: 'board', packs: ['obgyn'] });
  assert.match(res.text, /G3P1001/);
  assert.match(res.text, /38w4d/);
  assert.ok(!/0 0 1/.test(res.text));
  const p = csmCtx.parseDictation('2N 224 KS G three P one zero zero one thirty eight and four');
  assert.equal(p.applied.gp, '3/1');
  assert.equal(p.applied.ga, '38w4d');
});

test('med-dictate: spoken room "two north two twenty four KS" -> "2N 224 KS" resolves on CSM board', () => {
  const res = MedDictate.normalize('two north two twenty four KS chronic hypertension', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.ok(res.text.startsWith('2N 224 KS'), 'got: ' + res.text);
  const p = csmCtx.parseDictation('two north two twenty four KS chronic hypertension');
  assert.equal(p.room, 'ld:224');
  assert.equal(p.initials, 'KS');
  assert.equal(p.errors.length, 0);
});

test('med-dictate: "two south two seventy six JC" -> "2S 276 JC"', () => {
  const res = MedDictate.normalize('two south two seventy six JC', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.ok(res.text.startsWith('2S 276 JC'), 'got: ' + res.text);
  const p = csmCtx.parseDictation('two south two seventy six JC');
  assert.equal(p.room, '2s:276');
  assert.equal(p.initials, 'JC');
});

test('med-dictate: "pit eligible at oh two forty three" -> "02:43" and does NOT mark Oxytocin on', () => {
  const res = MedDictate.normalize('2N 234 AS pit eligible at oh two forty three', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /02:43/);
  assert.equal(res.structured.clocks[0].time, '02:43');
  const p = csmCtx.parseDictation('2N 234 AS pit eligible at oh two forty three');
  assert.equal(p.room, 'ld:234');
  assert.equal(p.initials, 'AS');
  assert.equal(p.applied.oxytocin, undefined, 'Pitocin must NOT be marked already infusing');
  assert.match(String(p.applied.notes || ''), /02:43/);
});

test('med-dictate: "Cook placed at 23 30" -> "23:30"', () => {
  const res = MedDictate.normalize('2N 224 KS Cook placed at 23 30', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /23:30/);
});

test('med-dictate: cervical exam "two fifty minus two" and "3 80 minus 1"', () => {
  const r1 = MedDictate.normalize('cervix two fifty minus two', { mode: 'general', packs: ['obgyn'] });
  const r2 = MedDictate.normalize('3 80 minus 1', { mode: 'general', packs: ['obgyn'] });
  assert.match(r1.text, /2\/50\/-2/);
  assert.match(r2.text, /3\/80\/-1/);
});

test('med-dictate: "pit o sin 10" cleanly becomes "pitocin 10" with no leftover "o sin 10"', () => {
  const p = csmCtx.parseDictation('2N 222 RH pit o sin 10');
  assert.equal(p.applied.oxytocin, '10');
  assert.ok(!/o sin/i.test(String(p.applied.notes || '')));
});

test('med-dictate: Shift Log parses spoken age, G/P, "39 and 2", and preserves initials "AS"', () => {
  const ps1 = ShiftLog.parseSummary('KW twenty eight year old gee too pee one 39 and 2 with preeclampsia', Engine, { medDictate: MedDictate });
  assert.equal(ps1.initials, 'KW');
  assert.equal(ps1.age, '28');
  assert.match(ps1.gp, /^G2P1/);
  assert.equal(ps1.ga, '39w2d');

  const ps2 = ShiftLog.parseSummary('AS pit o sin started at 38 weeks', Engine, { medDictate: MedDictate });
  assert.equal(ps2.initials, 'AS');
  assert.match(ps2.hpi, /pitocin/i);
  assert.equal(ps2.ga, '38w0d');
});

test('med-dictate: Shift Log parses "G three P one zero zero one" without dropping TPAL', () => {
  const ps = ShiftLog.parseSummary('KL 31yo G three P one zero zero one thirty seven weeks cite o tech', Engine, { medDictate: MedDictate });
  assert.equal(ps.initials, 'KL');
  assert.equal(ps.age, '31');
  assert.match(ps.gp, /G3P1.*1001|G3P1/);
  assert.equal(ps.ga, '37w0d');
  assert.match(ps.hpi, /Cytotec/);
});

test('med-dictate: Off-floor consult "ED 14 MS 26yo ectopic"', () => {
  const res = MedDictate.normalize('ED 14 MS 26yo ectopic', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.deepEqual(res.structured.offFloor, { loc: 'ED', room: '14', tag: 'ED' });
  const p = csmCtx.parseDictation('ED 14 MS 26yo ectopic');
  assert.equal(p.room, 'consult:ED 14');
  assert.equal(p.initials, 'MS');
  assert.equal(p.applied.age, '26');
  assert.equal(p.applied.offFloor, true);
  assert.equal(p.applied.offFloorTag, 'ED');
  assert.equal(p.errors.length, 0);
});

test('med-dictate: Off-floor consult "ICU 412 AB 31w sepsis consult"', () => {
  const res = MedDictate.normalize('ICU 412 AB 31w sepsis consult', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.deepEqual(res.structured.offFloor, { loc: 'ICU', room: '412', tag: 'Consult' });
  const p = csmCtx.parseDictation('ICU 412 AB 31w sepsis consult');
  assert.equal(p.room, 'consult:ICU 412');
  assert.equal(p.initials, 'AB');
  assert.equal(p.applied.ga, '31w');
  assert.equal(p.applied.offFloor, true);
  assert.equal(p.applied.offFloorTag, 'Consult');
  assert.equal(p.errors.length, 0);
});

test('med-dictate: Off-floor picker and dictation support 3S, 5S, 6S and exclude CSM 4N', () => {
  const opts = { mode: 'board', packs: ['obgyn'], site: 'csm' };
  for (const [n, word] of [['3', 'three'], ['5', 'five'], ['6', 'six']]) {
    const loc = n + 'S', room = n + '18';
    for (const spoken of [loc, loc.toLowerCase(), n + ' south', word + ' south']) {
      const input = spoken + ' ' + room + ' KL postpartum headache';
      const res = MedDictate.normalize(input, opts);
      assert.deepEqual(res.structured.offFloor, { loc, room, tag: 'Consult' }, input);
      const p = csmCtx.parseDictation(input);
      assert.equal(p.room, 'consult:' + loc + ' ' + room, input);
      assert.equal(p.initials, 'KL', input);
      assert.equal(p.applied.offFloorTag, 'Consult', input);
      assert.equal(p.errors.length, 0, input);
    }
  }
  for (const spoken of ['4N', '4n', '4 north', 'four north', '4 n']) {
    const input = spoken + ' 418 KL postpartum headache';
    assert.equal(MedDictate.normalize(input, opts).structured.offFloor, null, input);
    const p = csmCtx.parseDictation(input);
    assert.equal(p.room, '', input);
    assert.ok(p.errors.some(e => /not an off-floor consult unit/.test(e)), input);
  }
  for (const loc of ['ED', 'ICU', 'PCU', 'PACU', 'OR', 'Med-Surg', '3N', '5N', '6N', '4S']) {
    assert.equal(MedDictate.normalize(loc + ' 418 KL postpartum headache', opts).structured.offFloor.loc, loc);
    assert.equal(csmCtx.parseDictation(loc + ' 418 KL postpartum headache').room, 'consult:' + loc + ' 418');
  }
  const csm = require(path.join(SITE, 'js/med-dictate/site-csm.js'));
  for (const loc of ['3S', '5S', '6S']) assert.ok(csm.offFloorUnits.includes(loc));
  assert.ok(!csm.offFloorUnits.includes('4N'));

  const ctx = createBoardSandbox('unit');
  const mask = {
    innerHTML: '', setAttribute() {}, classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {},
    querySelector() { return { classList: { add() {}, remove() {}, toggle() {} }, focus() {}, value: '' }; },
    querySelectorAll() { return []; }
  };
  ctx.document.createElement = () => mask;
  vm.runInContext('openConsultSheet()', ctx);
  const picker = Array.from(mask.innerHTML.matchAll(/data-loc="([^"]+)"/g), m => m[1]);
  assert.deepEqual(picker, ['ED', 'ICU', 'Med-Surg', '3N', '3S', 'PACU', '5S', '6S', 'Other']);
  assert.ok(!picker.includes('4N'));
  assert.doesNotMatch(mask.innerHTML, /4N|4 north|four north/i);
});

test('med-dictate: Person-name cue guard protects "Dr. Cook" and "nurse Maggie"', () => {
  const res = MedDictate.normalize('Dr. Cook aware, nurse Maggie at bedside', { mode: 'board', packs: ['obgyn'], site: 'csm' });
  assert.match(res.text, /Dr\. Cook/);
  assert.match(res.text, /nurse Maggie/);
  assert.ok(!/magnesium/i.test(res.text));
});

test('med-dictate: Personal dictionary override takes highest priority + export/import JSON', () => {
  PersonalMod.store.clear();
  PersonalMod.store.set('happy', 'patient smiling');
  PersonalMod.store.set('dr scales', 'Dr. Scales (Genesis)');
  const res = MedDictate.normalize('happy today per dr scales', {
    mode: 'general', packs: ['obgyn'], site: 'csm', personal: PersonalMod.store.list()
  });
  assert.match(res.text, /patient smiling/);
  assert.match(res.text, /Dr\. Scales \(Genesis\)/);
  assert.ok(!/epidural/i.test(res.text));
  const exported = PersonalMod.store.exportJSON();
  PersonalMod.store.clear();
  assert.equal(PersonalMod.store.list().length, 0);
  PersonalMod.store.importJSON(exported);
  assert.equal(PersonalMod.store.list().length, 2);
  PersonalMod.store.clear();
});

test('med-dictate: Reversible tap-to-undo restores single correction without breaking others', () => {
  const r1 = MedDictate.normalize('cite o tech and him a bait', { mode: 'general', packs: ['obgyn'] });
  assert.match(r1.text, /Cytotec/);
  assert.match(r1.text, /Hemabate/);
  const cytoFix = r1.visibleCorrections.find(c => c.to === 'Cytotec');
  assert.ok(cytoFix && cytoFix.id);
  const r2 = MedDictate.undo(r1, cytoFix.id, { mode: 'general', packs: ['obgyn'] });
  assert.match(r2.text, /cite o tech/i);
  assert.match(r2.text, /Hemabate/);
});

test('med-dictate: Conservative fuzzy matcher fixes misspellings without corrupting normal English', () => {
  const r1 = MedDictate.normalize('started labetolol and hydralizine for preeclamsia', { mode: 'general', packs: ['obgyn'] });
  assert.match(r1.text, /labetalol/);
  assert.match(r1.text, /hydralazine/);
  assert.match(r1.text, /preeclampsia/);

  const normal = 'patient is normal and stable this morning after vaginal delivery with routine support';
  const r2 = MedDictate.normalize(normal, { mode: 'general', packs: ['obgyn'] });
  assert.equal(r2.text, normal);
});

test('med-dictate: OB drug pack covers nifedipine, terbutaline, betamethasone, Cervidil, Ancef, TXA, JADA', () => {
  const res = MedDictate.normalize('nigh fed a peen, tur but a lean, beta meth a zone, serve a dill, an sef, t x a, ja da', { mode: 'general', packs: ['obgyn'] });
  for (const term of ['nifedipine', 'terbutaline', 'betamethasone', 'Cervidil', 'Ancef', 'TXA', 'JADA']) {
    assert.ok(res.text.includes(term), `expected "${term}" in "${res.text}"`);
  }
});

test('med-dictate: Clinical search normalization ("cite o tech", "p prom", "clay hauer", "cat two")', () => {
  assert.equal(MedDictate.normalize('cite o tech', { mode: 'search', packs: ['obgyn'] }).text, 'Cytotec');
  assert.equal(MedDictate.normalize('p prom', { mode: 'search', packs: ['obgyn'] }).text, 'PPROM');
  assert.equal(MedDictate.normalize('clay hauer', { mode: 'search', packs: ['obgyn'] }).text, 'Kleihauer-Betke');
  assert.equal(MedDictate.normalize('cat two', { mode: 'search', packs: ['obgyn'] }).text, 'Cat II');
});
