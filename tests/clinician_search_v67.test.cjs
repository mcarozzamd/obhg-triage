// v67 clinician search (17 Dec 2026): topic lookup fallback, OB shorthand + Browse tolerance, Doc-approved dedicated routes,
// and the privacy-scrubbed outside lookup on no match. Synthetic queries only. js/content.js is read, never changed.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
global.self = global;
require('../js/content.js');
const C = global.CONTENT, E = require('../js/engine.js'), D = require('../js/display-names.js');
const PG = require('../js/privacy-guard.js'), A = require('../js/ask.js');
const top = q => { const r = E.triage(q, C); return r.top ? r.top.id : null; };
const res = q => E.triage(q, C);

test('Doc card ids exist in js/content.js (verified at c84d474)', () => {
  const want = { 'LND-09': /cord prolapse/i, 'LND-10': /uterine rupture/i, 'SYS-05': /amniotic fluid embolism/i, 'SYS-04': /cardiac arrest/i, 'ANT-11': /eclamp/i, 'ANT-10': /delivery/i, 'LND-08': /TOLAC/i, 'SYS-02': /thrombo/i, 'ANT-04': /preeclampsia/i };
  for (const [id, re] of Object.entries(want)) { const it = C.items.find(i => i.kind === 'card' && i.id === id); assert.ok(it, id); assert.match(it.title, re, id + ' ' + it.title); }
  // Approved SYS-02 COVID VTE edit (7d31d05) is the only js/content.js change since c84d474.
  const approved = '9dde7142bf28cb988bdad999aff995f740454c09';
  const head = execFileSync('git', ['hash-object', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(head, approved, 'js/content.js matches approved SYS-02 COVID VTE version');
});

test('topic lookup: single-word and short queries surface the topic card, flagged as topic match', () => {
  const want = { chorio: 'LND-04', chorioamnionitis: 'LND-04', 'pre-e': 'ANT-04', pprom: 'ANT-01', ptl: 'ANT-02', gdm: 'ANT-05', sepsis: 'SYS-03', dvt: 'SYS-02', pe: 'SYS-02', iugr: 'ANT-10', cholestasis: 'ANT-10', syphilis: 'ANT-SYPH', hsv: 'ANT-STI', trauma: 'ANT-TRAUMA', dfm: 'ANT-09', nst: 'ANT-09' };
  for (const [q, id] of Object.entries(want)) {
    const r = res(q);
    assert.equal(r.top && r.top.id, id, q + ' -> ' + (r.top && r.top.id));
    assert.equal(r.topicMatch, true, q + ' is a topic match');
    assert.ok(r.top.diagram || r.top.card, q + ' resolves to content');
    assert.match(r.top.why.join(' '), /No gestational-age or triage scoring ran/);
  }
});

test('topic lookup: OB shorthand keywords', () => {
  const want = { mag: 'ANT-11', magnesium: 'ANT-11', miso: 'PP-01', pit: 'LND-02', pitocin: 'LND-02', oxytocin: 'LND-02', labetalol: 'ANT-04', nifedipine: 'ANT-04', epidural: 'LND-02', rh: 'FORMULARY', preeclampsia: 'ANT-04', 'pre-eclampsia': 'ANT-04', PEC: 'ANT-04', 'severe features': 'ANT-04', HELLP: 'ANT-04' };
  for (const [q, id] of Object.entries(want)) { const r = res(q); assert.equal(r.top && r.top.id, id, q + ' -> ' + (r.top && r.top.id)); assert.equal(r.topicMatch, true, q); }
  for (const q of ['cs', 'c-section']) { const r = res(q); const ids = [r.top.id].concat(r.alternates.map(a => a.id)); assert.ok(ids.includes('ANT-CSABX') && ids.includes('LND-08'), q + ' -> ' + ids); }
  for (const k of ['pre-e', 'mag', 'miso', 'pit', 'cs', 'antiHTN', 'epidural', 'rh', 'chorio']) assert.ok(E.SHORTHAND[k], 'shorthand ' + k);
});

test('topic lookup does not run when a triage rule fires, and unknown text stays no match', () => {
  const r = res('pre-eclampsia 34 weeks');
  assert.equal(r.top.id, 'ANT-04'); assert.ok(!r.topicMatch);
  assert.equal(top('xyzzy'), null);
  assert.equal(top('nuchal cord'), null);
  assert.equal(top('cord gas'), null);
  assert.equal(top('embolism'), null);
  // long unmatched HPI (> 6 words) is not turned into a topic match
  assert.equal(top('qq zz something odd words here and sepsis maybe unknown'), null);
});

test('Doc route 1: cord prolapse -> LND-09; bare cord does not', () => {
  for (const q of ['cord prolapse', 'prolapsed cord', 'funic presentation', 'G1 at 39 weeks cord prolapse after ROM', 'prolapsed umbilical cord']) assert.equal(top(q), 'LND-09', q);
  for (const q of ['nuchal cord', 'cord gas', 'cord']) assert.notEqual(top(q), 'LND-09', q);
});

test('Doc route 2: uterine rupture -> LND-10; TOLAC / VBAC / trial of labor stay on LND-08', () => {
  for (const q of ['uterine rupture', 'ruptured uterus', 'uterine dehiscence', 'G3P2 at 39 weeks TOLAC with uterine rupture']) assert.equal(top(q), 'LND-10', q);
  for (const q of ['TOLAC', 'VBAC', '30 yo G2P1 at 38 weeks with prior cesarean in labor wants TOLAC']) assert.equal(top(q), 'LND-08', q);
  assert.equal(top('trial of labor'), 'LND-08');
});

test('Doc route 3: AFE -> SYS-05; bare embolism / PE do not', () => {
  for (const q of ['amniotic fluid embolism', 'AFE', 'anaphylactoid syndrome of pregnancy', 'G2P1 at 39 weeks suspected AFE']) assert.equal(top(q), 'SYS-05', q);
  assert.notEqual(top('embolism'), 'SYS-05');
  assert.equal(top('PE'), 'SYS-02');
  assert.equal(top('28 yo G2P2 2 weeks postpartum with left calf swelling and pain'), 'SYS-02');
  assert.notEqual(top('pulmonary embolism postpartum'), 'SYS-05');
});

test('Doc route 4: maternal cardiac arrest -> SYS-04; bare arrest / arrest of labor do not', () => {
  for (const q of ['cardiac arrest', 'code blue', 'CPR', 'perimortem cesarean', 'resuscitative hysterotomy', '31 yo G2P1 at 32 weeks, cardiac arrest on L&D']) assert.equal(top(q), 'SYS-04', q);
  for (const q of ['arrest of dilation', 'arrest of descent', '27 yo G1P0 at 39 weeks pushing 4 hours with epidural, arrest of descent']) { assert.equal(top(q), 'LND-02', q); }
  assert.notEqual(top('arrest'), 'SYS-04');
});

test('Doc route 5: eclampsia -> ANT-11; preeclampsia family stays on ANT-04', () => {
  for (const q of ['eclampsia', 'eclamptic', 'eclamptic seizure', 'seizure pregnant', 'postpartum seizure', '19 yo G1P0 at 39 weeks had a tonic-clonic seizure at home', 'postpartum day 1 seizing']) assert.equal(top(q), 'ANT-11', q);
  for (const q of ['preeclampsia', 'pre-eclampsia', 'PEC', 'severe features', 'HELLP', 'severe-range BP', 'pre-eclampsia 34 weeks', '28 yo G1P0 at 34w2d BP 168/112 asymptomatic', '32 yo G3P2 at 36 weeks BP 146/94 with blurry vision and RUQ pain']) assert.equal(top(q), 'ANT-04', q);
});

test('Doc route 6 (v71): vasa previa -> dedicated ANT-VP card for planned and acute queries; companions listed alongside', () => {
  for (const q of ['vasa previa', 'vasa previa delivery timing', 'vasa previa scheduled cesarean 35 weeks', 'vasa previa planned cesarean', 'vasa praevia']) {
    const r = res(q); assert.equal(r.top.id, 'ANT-VP', q); assert.equal(r.routeNote, undefined, q + ' has no "no dedicated card" note');
    assert.ok(r.alternates.some(a => a.id === 'ANT-10'), q + ' lists delivery timing ANT-10 alongside');
  }
  for (const q of ['vasa previa fetal bradycardia', 'G2 at 37 weeks vasa previa, bleeding after ROM, fetal bradycardia']) {
    const r = res(q); assert.equal(r.top.id, 'ANT-VP', q);
    assert.ok(r.alternates.some(a => a.id === 'LND-01'), q + ' lists tracing card LND-01 alongside');
    assert.ok(r.alternates.some(a => a.id === 'PP-01'), q + ' lists hemorrhage card PP-01 alongside');
  }
  for (const q of ['vasa previa bleeding at ROM', 'vasa previa with vaginal bleeding', 'vasa previa bleeding after delivery']) {
    const r = res(q); assert.equal(r.top.id, 'ANT-VP', q); assert.ok(r.alternates.some(a => a.id === 'PP-01'), q + ' lists PP-01 alongside');
  }
  assert.equal(top('29 yo G3P2 at 33 weeks with complete placenta previa and vaginal bleeding'), 'ANT-07');
});


test('Browse All: chorio and OB shorthand find their cards; hyphen, plural and minor typos tolerated', () => {
  const hits = q => C.items.filter(it => D.browseMatch(it, q)).map(it => it.id);
  const want = { chorio: 'LND-04', 'pre-e': 'ANT-04', pree: 'ANT-04', mag: 'ANT-11', magnesium: 'ANT-11', miso: 'PP-01', pit: 'LND-02', pitocin: 'LND-02', oxytocin: 'LND-02', cs: 'LND-08', 'c-section': 'LND-08', csection: 'ANT-CSABX', labetalol: 'ANT-04', nifedipine: 'ANT-04', epidural: 'LND-02', rh: 'FORMULARY', sepsis: 'FD-SYS-03', iugr: 'ANT-10', dfm: 'ANT-09', ptl: 'ANT-02' };
  for (const [q, id] of Object.entries(want)) assert.ok(hits(q).includes(id), 'Browse "' + q + '" finds ' + id + ' (got ' + hits(q) + ')');
  assert.ok(hits('chorios').includes('LND-04'), 'plural');
  assert.ok(hits('seizures').includes('ANT-11'), 'plural seizures');
  assert.ok(hits('chorioamniontis').includes('LND-04'), 'typo');
  assert.ok(hits('preeclampia').includes('ANT-04'), 'typo');
  assert.ok(hits('pre eclampsia').includes('ANT-04'), 'hyphen/space');
  assert.ok(hits('cord prolapse').includes('LND-09'));
  // short shorthands match whole words: "pe" no longer returns every card containing "preterm"/"speculum"
  assert.ok(hits('pe').length < 12, 'pe hits ' + hits('pe').length);
  assert.ok(hits('pe').includes('SYS-02'));
  assert.equal(hits('zzqxv').length, 0);
  // every existing name, code and alias still finds its row
  for (const r of D.rows) for (const q of [...r.codes, r.name, ...(r.aliases || [])]) assert.ok(hits(q).includes(r.id), 'alias "' + q + '" finds ' + r.id);
});

test('scrubbed outside lookup: initials, ages, G/P, GA, vitals, names, MRNs, dates removed', () => {
  const cases = [
    ['JS 28 yo G2P1 34w2d BP 168/112 zzqq', 'zzqq'],
    ['pt name is Jane Doe DOB 1/2/1990 MRN 12345678 zzqq', 'zzqq'],
    ['AB zzqq topic', 'zzqq topic'],
    ['room 12 ZK zzqq', 'zzqq'],
    ['PPD 2 KL zzqq', 'zzqq'],
    ['zzqq HR 120 temp 38.9', 'zzqq'],
    ['call 903-555-0100 zzqq', 'call zzqq'],
  ];
  for (const [q, want] of cases) { const s = A.scrubForHandoff(q, { PrivacyGuard: PG, TriageEngine: E }); assert.equal(s.text, want, q + ' -> ' + s.text); assert.ok(s.removed.length, q + ' reports removals'); }
  assert.equal(A.scrubForHandoff('zzqq', { PrivacyGuard: PG }).text, 'zzqq');
  // clinical abbreviations survive
  for (const q of ['GBS zzqq', 'AFE zzqq', 'PTL zzqq']) assert.equal(A.scrubForHandoff(q, { PrivacyGuard: PG }).text, q);
});

test('outside lookup URLs: Grok ?q=, PubMed ?term= guideline, ACOG ?q=, OpenEvidence homepage, Suggest mailto', () => {
  assert.equal(A.grokURL('zzqq topic'), 'https://grok.com/?q=zzqq%20topic');
  assert.equal(A.pubmedURL('zzqq topic'), 'https://pubmed.ncbi.nlm.nih.gov/?term=zzqq%20topic%20guideline');
  assert.equal(A.acogURL('zzqq topic'), 'https://www.acog.org/search/?q=zzqq%20topic');
  assert.equal(A.openEvidenceURL(), 'https://www.openevidence.com/');
  assert.match(A.suggestMailto('en', 'zzqq'), /^mailto:mcarozzamd@gmail\.com\?subject=Triage%20app%20card%20suggestion\&body=/); assert.match(decodeURIComponent(A.suggestMailto('en', 'zzqq')), /zzqq$/);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="nm-fallback"/);
  assert.match(html, /Clinical topic only — no patient details/);
  for (const id of ['nm-topic', 'nm-grok', 'nm-oe', 'nm-pubmed', 'nm-acog', 'nm-suggest']) assert.match(html, new RegExp('id="' + id + '"'));
});

test('service worker cache name stays v83-2026-12-28-patient-education-es-full (same unpushed v67 release)', () => {
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /v83-2026-12-28-patient-education-es-full/);
});
