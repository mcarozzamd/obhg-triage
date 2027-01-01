'use strict';
/* v89 (31 Dec 2026): Shift Hub Audio Recap real-world iPhone regression tests. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.resolve(__dirname, '..');
const MedDictate = require(path.join(SITE, 'js/med-dictate/core.js'));
require(path.join(SITE, 'js/med-dictate/lexicon-obgyn.js'));
require(path.join(SITE, 'js/med-dictate/site-csm.js'));
const Audio = require(path.join(SITE, 'js/med-dictate/audio-recap.js'));

function createBoardSandbox() {
  const ctx = {
    console, setTimeout, clearTimeout, URLSearchParams, URL, Date, Intl, Math, JSON, Object, Array, Set, Map, RegExp, String, Number, Boolean, Error,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    location: { search: '', hash: '', href: 'http://localhost/board.html', pathname: '/board.html', protocol: 'http:' },
    history: { replaceState() {}, pushState() {} },
    navigator: { userAgent: 'node' },
    document: {
      getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {},
      indexedDB: undefined,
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
const norm = t => MedDictate.normalize(t, { mode: 'board', packs: ['obgyn'], site: 'csm' }).text;

// Mike's iPhone Audio Recap output, 31 Dec 2026 (reconstructed from the screenshot: fields the parser
// pulled out — 26 yo, G2P1, 38.6, three centimeters — put back where the leftover notes show they were).
const MIKE = "space in is NP She is a 26 yo G2P1 Skills She's in room north 248 at 38.6 with chronic hypertension on the Batalaw 100 milligrams POBID who presents with leakage of fluid and confirmed rupture membranes with wrong plus positive She's and vertex presentation with her ex of three centimeters and 100% of face She desires at Paturo and she would be admitted " +
  "She's a doctoral and she's a doctoral She's a doctoral and she's a doctoral She's a doctoral and she's a doctoral She's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral and she's a doctoral";

test('Mike 31 Dec: garbled Audio Recap transcript parses room N248 with no room error', () => {
  const r = board.parseDictation(MIKE);
  assert.equal(r.room, 'ld:248');
  assert.ok(!r.errors.some(e => /Start with a room number/.test(e)), JSON.stringify(r.errors));
  assert.equal(r.applied.age, '26');
  assert.equal(r.applied.gp, '2/1');
  assert.equal(r.applied.ga, '38w6d');
  assert.equal(r.applied.exam, '3/100');
  assert.equal(r.applied.epidural, 'yes');
});

test('Mike 31 Dec: repetition loop eliminated and OB mishearings normalized', () => {
  const t = norm(MIKE);
  assert.equal((t.match(/doctoral/gi) || []).length, 1, t);
  assert.match(t, /labetalol 100 mg PO BID/);
  assert.match(t, /ROM Plus positive/);
  assert.match(t, /100% effaced/);
  assert.match(t, /desires epidural/);
  assert.match(t, /cervix of 3 cm/);
  assert.match(t, /^patient is NP/);
  assert.doesNotMatch(t, /Batalaw|POBID|wrong plus|of face|Paturo|her ex of|space in is/i);
  const notes = board.parseDictation(MIKE).applied.notes || '';
  assert.equal((notes.match(/doctoral/gi) || []).length, 1, notes);
  assert.doesNotMatch(notes, /room north 248/);
});

test('clean dictation of the same recap captures room, exam with station, epidural', () => {
  const clean = "She's in room north 248. She is a 26 yo G2P1 at 38.6 wks with CHTN on labetalol 100 mg po bid who presents to L&D with leakage of fluid and confirmed rupture of membranes with ROM plus positive and cervix of 3cm 100% effaced, and -2 station. She desires epidural and she will be admitted.";
  const r = board.parseDictation(clean);
  assert.equal(r.room, 'ld:248');
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  assert.equal(r.applied.exam, '3/100/-2');
  assert.equal(r.applied.epidural, 'yes');
  assert.match(r.applied.notes || '', /ROM Plus positive/);
});

test('loop collapse: 2-, 3-, 4- and 6-word loops, with and without joiners', () => {
  const c = MedDictate.collapseRepetitionLoops;
  assert.equal(c('stable now thank you thank you thank you thank you'), 'stable now thank you');
  assert.equal(c("admitted She's a doctoral and she's a doctoral She's a doctoral and she's a doctoral"), "admitted She's a doctoral");
  assert.equal(c('plan is to induce we will see tomorrow we will see tomorrow we will see tomorrow'), 'plan is to induce we will see tomorrow');
  assert.equal(c('ok the patient is resting comfortably now the patient is resting comfortably now the patient is resting comfortably now done'), 'ok the patient is resting comfortably now done');
  assert.equal(c('a b c d e f a b c d e f a b c d e f'), 'a b c d e f');
});

test('loop collapse leaves legitimate clinical text untouched', () => {
  const c = MedDictate.collapseRepetitionLoops;
  for (const t of [
    'labetalol 100 mg PO BID and cervix 100% effaced',
    'BP 150 over 90 then 150 over 90',
    'no no no',
    'pitocin 2 then pitocin 4 then pitocin 6',
    'check again in 2 hours and check again in 4 hours',
    'G2P1 at 38.6 wks'
  ]) assert.equal(c(t), t);
  assert.equal(norm('labetalol 100 mg PO BID'), 'labetalol 100 mg PO BID');
});

test('mid-sentence room parsing', () => {
  const room = t => board.parseDictation(t).room;
  assert.equal(room("She's in room north 248. 26 yo"), 'ld:248');
  assert.equal(room('She is in north 248'), 'ld:248');
  assert.equal(room('north 248 G2P1'), 'ld:248');
  assert.equal(room('Patient in room 2 north 240 KS'), 'ld:240');
  assert.equal(room('Patient is in room 248'), 'ld:248');
  assert.equal(room('Patient in 3S 310 with headache'), 'consult:3S 310');
  assert.equal(room('in 3S 312 consult'), 'consult:3S 312');
  // Start-of-string rooms still win.
  assert.equal(room('N248 MW 6 cm Pit'), 'ld:248');
  assert.equal(room('2N 224 KS given method gene for bleeding'), 'ld:224');
  assert.equal(room('ED 14 MS 26yo ectopic'), 'consult:ED 14');
});

test('mid-sentence numbers that are not rooms stay out of the room field', () => {
  for (const t of ['She is a 26 yo G2P1 at 38.6 wks on labetalol 100 mg', 'cervix of 3 cm 100% effaced', 'Patient is 26 yo at 38.6 weeks']) {
    const r = board.parseDictation(t);
    assert.equal(r.room, '', t + ' -> ' + r.room);
  }
});

test('OB phonetic normalizer upgrades', () => {
  assert.equal(norm('on the Batalaw 100 milligrams POBID'), 'on labetalol 100 mg PO BID');
  assert.equal(norm('labetolol and lebetalol'), 'labetalol and labetalol');
  assert.equal(norm('la bet a lol 200 mg'), 'labetalol 200 mg');
  assert.equal(norm('chronic hypertension on beta law 100 mg'), 'chronic hypertension on labetalol 100 mg');
  assert.equal(norm('beta law school'), 'beta law school');
  assert.equal(norm('POTID POQID POPRN POQ6H POQ8H POQ12H IVQ4H IVQ6H'), 'PO TID PO QID PO PRN PO q6h PO q8h PO q12h IV q4h IV q6h');
  assert.equal(norm('IVPB and IVP'), 'IVPB and IVP');
  assert.equal(norm('rom plus positive, ram plus negative, wrong plus positive'), 'ROM Plus positive, ROM Plus negative, ROM Plus positive');
  assert.equal(norm('amni sure positive and amnisure'), 'AmniSure positive and AmniSure');
  assert.equal(norm('80% of face, 90 % a face, 70% faced, 60 percent of face'), '80% effaced, 90% effaced, 70% effaced, 60% effaced');
  assert.equal(norm('desires at paturo'), 'desires epidural');
  assert.equal(norm('wants epi dural'), 'wants epidural');
  assert.equal(norm('she wants epidermal'), 'she wants epidural');
  assert.equal(norm('epidermal layer'), 'epidermal layer');
  assert.equal(norm('requesting a doctoral'), 'requesting epidural');
  assert.equal(norm("she's a doctoral"), "she's a doctoral");
  assert.equal(norm('cervics 4 cm'), 'cervix 4 cm');
  assert.equal(norm('service of 3 cm'), 'cervix of 3 cm');
  assert.equal(norm('minus two station and negative 3 station'), '-2 station and -3 station');
});

test('Audio Recap trims leading and trailing silence with padding', () => {
  const sr = 16000;
  const mk = parts => {
    const total = parts.reduce((a, p) => a + p[0], 0) * sr / 1000 | 0;
    const out = new Float32Array(total); let k = 0;
    for (const [ms, amp] of parts) { const m = ms * sr / 1000 | 0; for (let i = 0; i < m; i++, k++) out[k] = amp ? amp * Math.sin(2 * Math.PI * 220 * k / sr) : (Math.random() - 0.5) * 0.001; }
    return out;
  };
  const pcm = mk([[1500, 0], [4000, 0.2], [3000, 0]]);
  const t = Audio.trimSilence(pcm, sr);
  const secs = t.length / sr;
  assert.ok(secs > 4.3 && secs < 4.7, 'trimmed length ' + secs);
  const silent = mk([[2000, 0]]);
  assert.equal(Audio.trimSilence(silent, sr).length, silent.length);
  assert.equal(Audio.modelId, 'onnx-community/moonshine-tiny-ONNX');
  assert.deepEqual(Audio.decodingOptions('Xenova/whisper-tiny.en'), { repetition_penalty: 1.15, no_repeat_ngram_size: 4 });
  assert.deepEqual(Audio.decodingOptions(Audio.modelId), {});
});

test('v89 cache bump and content.js untouched', () => {
  const sw = fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8');
  assert.ok(sw.includes("const CACHE = PREFIX + 'v91.1-2027-01-01-calibrator';"));
  for (const f of ['board.html', 'index.html']) {
    const h = fs.readFileSync(path.join(SITE, f), 'utf8');
    assert.match(h, /js\/med-dictate\/audio-recap\.js\?v=91/);
    assert.match(h, /js\/med-dictate\/core\.js\?v=91/);
  }
  assert.match(fs.readFileSync(path.join(SITE, 'board.html'), 'utf8'), /js\/ld-board\.js\?v=91/);
});
