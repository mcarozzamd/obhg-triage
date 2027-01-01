/* tests/med_dictate_stress.test.cjs — 150+ diverse clinician dictation stress tests plus
 * self-learning, manual-edit detection, zero-PHI share export, Site Pack round-trip and QR SVG checks. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SITE = path.resolve(__dirname, '..');
const MedDictate = require(path.join(SITE, 'js/med-dictate/core.js'));
require(path.join(SITE, 'js/med-dictate/lexicon-obgyn.js'));
require(path.join(SITE, 'js/med-dictate/site-csm.js'));
const PD = require(path.join(SITE, 'js/med-dictate/personal-dict.js'));
const SitePack = require(path.join(SITE, 'js/med-dictate/site-pack.js'));
const QR = require(path.join(SITE, 'js/med-dictate/qr-svg.js'));

const OPTS = { mode: 'board', packs: ['obgyn'], site: 'csm', personal: [] , suppressed: [] };
function norm(text, extra) {
  return MedDictate.normalize(text, Object.assign({}, OPTS, extra || {})).text;
}
function has(text, expected, extra) {
  const out = norm(text, extra);
  assert.ok(out.toLowerCase().includes(String(expected).toLowerCase()), JSON.stringify(text) + ' => ' + JSON.stringify(out) + ' (expected to include ' + JSON.stringify(expected) + ')');
}
function lacks(text, bad, extra) {
  const out = norm(text, extra);
  assert.ok(!out.toLowerCase().includes(String(bad).toLowerCase()), JSON.stringify(text) + ' => ' + JSON.stringify(out) + ' (should not include ' + JSON.stringify(bad) + ')');
}

/* ---------- Diverse clinician styles & phonetic variants ---------- */
const DRUGS = [
  // Pitocin / oxytocin
  ['pit o sin started', 'pitocin'], ['pit to sin on', 'pitocin'], ['pit oh sin at 2', 'pitocin'], ['petocin running', 'pitocin'],
  ['pitosen up', 'pitocin'], ['pito sin off', 'pitocin'], ['oxy tosin started', 'oxytocin'], ['oxytosin bolus', 'oxytocin'],
  // Cytotec / misoprostol
  ['cite o tech 25', 'Cytotec'], ['site o tech buccal', 'Cytotec'], ['side of tech given', 'Cytotec'], ['sigh to tech', 'Cytotec'],
  ['sight of tech', 'Cytotec'], ['situs tech', 'Cytotec'], ['cyto tech', 'Cytotec'], ['cytotek', 'Cytotec'], ['cyto tec', 'Cytotec'],
  ['me so prostol', 'misoprostol'], ['miso prostol 25', 'misoprostol'],
  // Cervidil / dinoprostone
  ['serve a dill placed', 'Cervidil'], ['cerva dill', 'Cervidil'], ['cervidyl', 'Cervidil'], ['sir vidil', 'Cervidil'], ['servidil in', 'Cervidil'],
  ['dino prostone', 'dinoprostone'], ['dino prost', 'dinoprostone'],
  // Methergine / Hemabate / TXA
  ['method gene IM', 'Methergine'], ['method jean', 'Methergine'], ['meth er gene', 'Methergine'], ['mother gene given', 'Methergine'], ['meth a gene', 'Methergine'],
  ['him a bait', 'Hemabate'], ['hem a bait IM', 'Hemabate'], ['hema bait', 'Hemabate'], ['hemo bait', 'Hemabate'], ['hema bate', 'Hemabate'],
  ['tranexamic acid 1 g', 'TXA'], ['t x a given', 'TXA'], ['tran examic acid', 'TXA'],
  // BP meds
  ['lab et al 20', 'labetalol'], ['la beta lol', 'labetalol'], ['labetolol IV', 'labetalol'],
  ['high dral a zine 10', 'hydralazine'], ['hydro la zine', 'hydralazine'], ['hydralizine', 'hydralazine'], ['hydra lazine', 'hydralazine'],
  ['nigh fed a peen', 'nifedipine'], ['knife ed a peen 10', 'nifedipine'], ['nifedapine', 'nifedipine'], ['nifedi pine', 'nifedipine'], ['pro cardia', 'Procardia'],
  // Mg / steroids / tocolysis
  ['mag so 4 bolus', 'MgSO4'], ['mag s o 4', 'MgSO4'], ['mag sulfate running', 'magnesium'], ['magnesium sulfate', 'magnesium'],
  ['beta meth a zone', 'betamethasone'], ['beta methasone 12', 'betamethasone'], ['betamethazone', 'betamethasone'], ['cell a stone', 'Celestone'],
  ['tur but a lean', 'terbutaline'], ['ter but a lean 0.25', 'terbutaline'], ['terbutiline', 'terbutaline'],
  // Antibiotics
  ['pen g every 4 hours', 'Pen G'], ['penicillin g', 'Pen G'], ['pen a cillin', 'penicillin'],
  ['amp a sillin 2 g', 'ampicillin'], ['amp i cillin', 'ampicillin'], ['ampi cillin', 'ampicillin'],
  ['an sef 2 g', 'Ancef'], ['ant sef', 'Ancef'], ['ann sef', 'Ancef'], ['sef a zolin', 'cefazolin'],
  ['gent a mycin', 'gentamicin'], ['genta mycin', 'gentamicin'], ['genta micin', 'gentamicin'],
  ['clinda mycin 900', 'clindamycin'],
  // RhoGAM, analgesia
  ['row gam given', 'RhoGAM'], ['ro gam', 'RhoGAM'], ['rogham', 'RhoGAM'], ['rho gam', 'RhoGAM'], ['row gram', 'RhoGAM'],
  ['new bain', 'Nubain'], ['nu bain 10', 'Nubain'], ['nubane', 'Nubain'],
  ['stay dol', 'Stadol'], ['sta dol 1 mg', 'Stadol'],
  ['fen tanyl', 'fentanyl'], ['fentanol epidural', 'fentanyl']
];
for (const [input, expected] of DRUGS) {
  test('stress drug: ' + JSON.stringify(input) + ' -> ' + expected, () => has(input, expected));
}

const STYLES = [
  ['southern drawl run-on', 'well shes a cite o tech candidate so lets give site o tech and start pit o sin later', ['Cytotec', 'pitocin']],
  ['fast RN shorthand', 'method gene IM given hem a bait next if needed', ['Methergine', 'Hemabate']],
  ['terse signout', 'row gam given rh neg mom', ['RhoGAM']],
  ['charge nurse handoff', 'mag so 4 for seizure ppx lab et al for bp', ['MgSO4', 'labetalol']],
  ['night shift whisper', 'an sef and genta mycin for chorio', ['Ancef', 'gentamicin']],
  ['resident presentation', 'serve a dill placed last night now on pit o sin', ['Cervidil', 'pitocin']],
  ['accent variant vowels', 'nigh fed a peen for bp high dral a zine if needed', ['nifedipine', 'hydralazine']],
  ['postpartum hemorrhage', 'him a bait then t x a and method gene', ['Hemabate', 'TXA', 'Methergine']],
  ['triage note', 'pee prom at thirty two weeks beta meth a zone given', ['PPROM', 'betamethasone']],
  ['phone callback', 'amp a sillin for gbs pause', ['ampicillin', 'GBS positive']]
];
for (const [label, input, expected] of STYLES) {
  test('stress style: ' + label, () => { for (const e of expected) has(input, e); });
}

/* ---------- Spoken numbers, rooms, exams ---------- */
const SPOKEN = [
  ['bp one sixty over one ten', '160/110'],
  ['blood pressure one forty over ninety', '140/90'],
  ['bp one fifty over one hundred', '150/100'],
  ['G three P one zero zero one', 'G3P1001'],
  ['g two p one', 'G2P1'],
  ['gee one pee zero', 'G1P0'],
  ['thirty eight and four', '38w4d'],
  ['thirty nine and two', '39w2d'],
  ['thirty six weeks', '36w'],
  ['three eighty minus one', '3/80/-1'],
  ['four ninety minus two', '4/90/-2'],
  ['five one hundred plus one', '5/100/+1'],
  ['complete plus two', 'complete/+2'],
  ['complete minus one', 'complete/-1'],
  ['fingertip thick high', 'fingertip/thick/high'],
  ['room two forty', 'room 240'],
  ['in room two twenty four', 'room 224'],
  ['patient in room two forty six', 'room 246'],
  ['two north two forty', '2N 240'],
  ['two south two twenty', '2S 220'],
  ['ED 12', 'ED 12'],
  ['ICU 408', 'ICU 408'],
  ['3S 315', '3S 315'],
  ['three south 315', '3S 315'],
  ['5 south 515', '5S 515'],
  ['five south 515', '5S 515'],
  ['6 south 615', '6S 615'],
  ['six south 615', '6S 615'],
  ['pit eligible at oh two forty three', '02:43']
];
for (const [input, expected] of SPOKEN) {
  test('stress spoken: ' + JSON.stringify(input) + ' -> ' + expected, () => has(input, expected));
}

test('stress: "pit eligible at oh two forty three" keeps the clock and does not say infusing', () => {
  const out = norm('pit eligible at oh two forty three');
  assert.match(out, /02:43/);
  assert.doesNotMatch(out, /infusing/i);
});
test('stress: "mag" stays magnesium shorthand and is not rewritten to a name', () => {
  const out = norm('mag running at 2 g');
  assert.match(out, /\bmag\b/i);
  assert.doesNotMatch(out, /maggie/i);
});
test('stress: "magnesium" stays magnesium', () => has('magnesium running', 'magnesium'));
test('stress: foley bulb stays Foley bulb', () => has('foley bulb placed', 'Foley bulb'));
test('stress: cook balloon stays Cook balloon', () => has('cooke balloon placed', 'Cook balloon'));
test('stress: pit stays pit when it means eligible timing, not rewritten blindly', () => {
  const out = norm('pit eligible');
  assert.match(out, /pit/i);
});

/* ---------- Name-cue safety ---------- */
const NAMES = [
  ['Dr. Cook called', 'cook balloon'],
  ['nurse Maggie', 'magnesium'],
  ['Dr. Stone at bedside', 'Stadol'],
  ['Dr. Foley placed foley', 'Foley bulb'],
  ['Dr. Cook', 'Cook balloon']
];
for (const [input, bad] of NAMES) {
  test('stress name guard: ' + JSON.stringify(input) + ' not turned into ' + bad, () => {
    const out = norm(input);
    assert.ok(out.toLowerCase().includes(input.split(' ').slice(-1)[0].toLowerCase().replace(/[^a-z]/g, '')) || out.toLowerCase().includes(input.toLowerCase().split(' ')[1].replace('.', '')), JSON.stringify(out));
    lacks(input, bad);
  });
}
test('stress name guard: Dr. Cook keeps Cook', () => has('Dr. Cook called', 'Cook'));
test('stress name guard: nurse Maggie keeps Maggie', () => has('nurse Maggie', 'Maggie'));
test('stress name guard: Dr. Foley keeps Foley', () => has('Dr. Foley placed foley', 'Dr. Foley'));

/* ---------- Undo-to-suppress ---------- */
test('stress learning: first undo does not suppress, second undo suppresses', () => {
  PD.learn.clearLearning();
  const first = PD.learn.recordUndo('method gene', 'Methergine');
  assert.equal(first.count, 1);
  assert.equal(first.justSuppressed, false);
  assert.equal(PD.learn.isSuppressed('method gene', 'Methergine'), false);
  const second = PD.learn.recordUndo('Method Gene', 'methergine');
  assert.equal(second.count, 2);
  assert.equal(second.justSuppressed, true);
  assert.equal(PD.learn.isSuppressed('method gene', 'Methergine'), true);
});
test('stress learning: suppressed rule is skipped by normalize()', () => {
  PD.learn.clearLearning();
  PD.learn.suppress('method gene', 'Methergine');
  const out = MedDictate.normalize('method gene given', { mode: 'board', packs: ['obgyn'], site: 'csm', personal: [], suppressed: PD.learn.suppressed() }).text;
  assert.equal(out, 'method gene given');
});
test('stress learning: un-suppress restores the correction', () => {
  PD.learn.clearLearning();
  PD.learn.suppress('method gene', 'Methergine');
  PD.learn.unsuppress('method gene', 'Methergine');
  assert.equal(PD.learn.isSuppressed('method gene', 'Methergine'), false);
  const out = MedDictate.normalize('method gene given', { mode: 'board', packs: ['obgyn'], site: 'csm', personal: [], suppressed: PD.learn.suppressed() }).text;
  assert.equal(out, 'Methergine given');
});
test('stress learning: explicit suppress works without two undos', () => {
  PD.learn.clearLearning();
  PD.learn.suppress('happy', 'epidural');
  assert.equal(PD.learn.suppressed().length, 1);
  const out = MedDictate.normalize('happy placed', { mode: 'board', packs: ['obgyn'], site: 'csm', personal: [], suppressed: PD.learn.suppressed() }).text;
  assert.doesNotMatch(out, /epidural/i);
});
test('stress learning: suppressing one rule leaves other rules active', () => {
  PD.learn.clearLearning();
  PD.learn.suppress('method gene', 'Methergine');
  const out = MedDictate.normalize('method gene and cite o tech', { mode: 'board', packs: ['obgyn'], site: 'csm', personal: [], suppressed: PD.learn.suppressed() }).text;
  assert.match(out, /method gene/);
  assert.match(out, /Cytotec/);
});

/* ---------- Manual-edit detection ---------- */
const EDITS_YES = [
  ['situs tech 25', 'Cytotec 25', 'situs tech', 'Cytotec'],
  ['pit o sin started', 'Pitocin started', 'pit o sin', 'Pitocin'],
  ['give cite oh tek now', 'give Cytotec now', 'cite oh tek', 'Cytotec'],
  ['start the mag drip', 'start the magnesium drip', 'mag', 'magnesium']
];
for (const [before, after, from, to] of EDITS_YES) {
  test('stress edit detect: ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after), () => {
    const e = PD.detectManualEdit(before, after);
    assert.ok(e, 'expected a suggestion');
    assert.equal(e.from.toLowerCase(), from.toLowerCase());
    assert.equal(e.to.toLowerCase(), to.toLowerCase());
  });
}
const EDITS_NO = [
  ['2N 240 stable', '2N 242 stable', 'room number'],
  ['room 224 ok', 'room 226 ok', 'room digits'],
  ['KS in triage', 'MW in triage', 'initials'],
  ['seen at 02:43', 'seen at 03:15', 'time'],
  ['dose 1000 mcg', 'dose 800 mcg', 'numbers'],
  ['patient stable on pitocin and comfortable tonight', 'patient resting on pitocin and comfortable tonight after a long discussion with family about delivery plans', 'long prose'],
  ['stable', 'stable', 'no change'],
  ['ED 14 waiting', 'ED 15 waiting', 'ED room']
];
for (const [before, after, why] of EDITS_NO) {
  test('stress edit refuse (' + why + '): ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after), () => {
    assert.equal(PD.detectManualEdit(before, after), null);
  });
}

/* ---------- Zero-PHI share export ---------- */
test('stress share: clinical pairs pass and private-looking entries are stripped', () => {
  PD.store.clear();
  PD.learn.clearLearning();
  PD.store.set('situs tech', 'Cytotec');
  PD.store.set('pit o sin', 'Pitocin');
  PD.store.set('2N 224', 'room');
  PD.store.set('KS', 'patient');
  PD.store.set('mrn 123456', 'x');
  PD.store.set('call 9036142606', 'charge');
  PD.store.set('seen 12/31', 'today');
  PD.store.set('shuman', 'attending');
  PD.store.set('ED 14', 'consult');
  const payload = PD.exportShareableTerms();
  const heard = payload.terms.map(t => t.heard.toLowerCase());
  assert.ok(heard.includes('situs tech'));
  assert.ok(heard.includes('pit o sin'));
  for (const bad of ['2n 224', 'ks', 'mrn 123456', 'call 9036142606', 'seen 12/31', 'shuman', 'ed 14']) {
    assert.ok(!heard.includes(bad), 'should drop ' + bad);
  }
  assert.ok(payload.droppedCount >= 5);
  const text = PD.shareableText(payload);
  assert.match(text, /zero PHI/i);
  assert.doesNotMatch(text, /123456|9036142606|2N 224/);
});
test('stress share: suppressed false-positive pairs can be included when clinical', () => {
  PD.store.clear();
  PD.learn.clearLearning();
  PD.learn.suppress('happy', 'epidural');
  const payload = PD.exportShareableTerms();
  assert.ok(payload.terms.some(t => t.heard === 'happy' && t.term === 'epidural' && t.suppressed));
});
test('stress share: exportShareableTerms is attached for browser API shape', () => {
  assert.equal(typeof PD.exportShareableTerms, 'function');
});

/* ---------- Site Pack ---------- */
test('stress site pack: encode/decode round trip', () => {
  const pack = SitePack.normalizePack({ name: 'UAMS L&D', roomSpec: '4K 401-404', providers: 'Example Provider | ex provider\nSecond Provider' });
  const token = SitePack.encode(pack);
  assert.match(token, /^[A-Za-z0-9_\-]+$/);
  const back = SitePack.decode(token);
  assert.equal(back.name, 'UAMS L&D');
  assert.equal(back.providers.length, 2);
  assert.equal(back.providers[0].name, 'Example Provider');
  assert.deepEqual(back.providers[0].aliases, ['ex provider']);
  assert.ok(back.rooms.includes('4K 401'));
  assert.ok(back.rooms.includes('4K 404'));
});
test('stress site pack: room ranges expand', () => {
  assert.deepEqual(SitePack.expandRooms('2N 224-226'), ['2N 224', '2N 225', '2N 226']);
});
test('stress site pack: share URL uses #sitepack=', () => {
  const url = SitePack.shareUrl({ name: 'CSM L&D', roomSpec: '2N 224-245', providers: [] }, 'https://example.test/board.html');
  assert.match(url, /^https:\/\/example\.test\/board\.html#sitepack=/);
  const parsed = SitePack.parseHash(url.slice(url.indexOf('#')));
  assert.equal(parsed.name, 'CSM L&D');
});
test('stress site pack: custom alias takes priority in normalize', () => {
  const out = MedDictate.normalize('ex provider called', {
    mode: 'board', packs: ['obgyn'], site: 'csm', personal: [], suppressed: [],
    sitePack: { phrases: [{ from: 'ex provider', to: 'Example Provider', rule: 'site-provider', ignoreNameCue: true }] }
  }).text;
  assert.match(out, /Example Provider/);
});
test('stress site pack: CSM default still fixes method gene when no custom pack', () => {
  assert.equal(norm('method gene'), 'Methergine');
});
test('stress site pack: reset clears custom pack in memory API', () => {
  SitePack.save({ name: 'Demo Unit', roomSpec: '2N 224-225', providers: '' });
  assert.ok(SitePack.get());
  SitePack.reset();
  assert.equal(SitePack.get(), null);
});

/* ---------- QR ---------- */
test('stress QR: SVG is inline, has modules, and declares a version', () => {
  const url = SitePack.shareUrl({ name: 'UAMS L&D', roomSpec: '4K 401-403', providers: 'Example Provider' }, 'https://mcarozzamd.github.io/obhg-triage/board.html');
  const svg = QR.toSvg(url, { px: 220, label: 'Site Pack QR code' });
  assert.match(svg, /^<svg /);
  assert.match(svg, /<path d="M/);
  assert.match(svg, /data-qr-version="\d+"/);
  assert.doesNotMatch(svg, /https?:\/\/(?!www\.w3\.org)/);
});
test('stress QR: encoded matrix decodes back with the vendored jsQR reader', () => {
  const jsQR = require(path.join(SITE, 'js/vendor/jsqr.min.js')).default;
  const text = 'https://mcarozzamd.github.io/obhg-triage/board.html#sitepack=' + SitePack.encode({ name: 'UAMS L&D', roomSpec: '4K 401-404', providers: 'Example Provider | ex' });
  const q = QR.encode(text);
  const quiet = 4, scale = 4, dim = (q.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(dim * dim * 4).fill(255);
  for (let r = 0; r < q.size; r++) for (let c = 0; c < q.size; c++) if (q.modules[r][c]) {
    for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
      const px = ((r + quiet) * scale + y) * dim + (c + quiet) * scale + x;
      data[px * 4] = data[px * 4 + 1] = data[px * 4 + 2] = 0;
    }
  }
  const res = jsQR(data, dim, dim);
  assert.ok(res, 'QR decoded');
  assert.equal(res.data, text);
});

/* ---------- Guardrails ---------- */
test('stress guardrail: new served files have no external CDN and content.js matches live', () => {
  const files = ['js/med-dictate/qr-svg.js', 'js/med-dictate/site-pack.js', 'js/med-dictate/personal-dict.js', 'js/med-dictate/core.js'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(SITE, f), 'utf8');
    assert.doesNotMatch(src, /https?:\/\/(?!www\.w3\.org)/, f + ' has an external URL');
    assert.doesNotMatch(src, /cdn\./i, f);
  }
  const a = fs.readFileSync('/workspace/live/js/content.js');
  const b = fs.readFileSync(path.join(SITE, 'js/content.js'));
  assert.ok(a.equals(b), 'js/content.js must match live');
});
test('stress guardrail: production service worker cache name and new precache entries', () => {
  const sw = fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8');
  assert.match(sw, /obhg-triage-|const PREFIX = 'obhg-triage-'/);
  assert.match(sw, /v87-2026-12-31-dictate-sitepack/);
  assert.match(sw, /js\/med-dictate\/qr-svg\.js/);
  assert.match(sw, /js\/med-dictate\/site-pack\.js/);
});
