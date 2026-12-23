// Room 250 postpartum A&P fix + Doc final sample fixes (23 Dec 2026). Test site only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
global.self = global;
for (const f of ['js/content.js', 'js/display-names.js', 'js/review.js', 'codes/code_tables.js', 'codes/validation.js', 'js/privacy-guard.js', 'js/routine_codes.js']) require(path.join(root, f));
const E = require(path.join(root, 'js/engine.js'));
const AP = require(path.join(root, 'js/ap-clinical.js'));
const NS = require(path.join(root, 'js/note-samples.js'));
const C = global.CONTENT;
const ap = (q, fl) => AP.build(E.triage(q, C, CODE_TABLES, CODE_VALIDATION), fl || { hpi: q }, null, C).text;
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const dxOf = t => { const L = t.split('\n'); const i = L.indexOf('ASSESSMENT'); return L[i + 2]; };

test('room 250: postpartum G3P2 with stale "Active labor; GBS+" gets a routine postpartum A&P', () => {
  const t = ap('G3/2, postpartum, SVD, Active labor; GBS+, SVD, uncomplicated', { gp: '3/2', hpi: 'postpartum, SVD, Active labor; GBS+, SVD, uncomplicated', mode: 'postpartum' });
  assert.match(t, /G3P2, postpartum following uncomplicated spontaneous vaginal delivery\./);
  assert.match(t, /Routine postpartum care after spontaneous vaginal delivery\./);
  assert.doesNotMatch(t, /intrapartum GBS|Do not delay delivery|postpartum with Active labor|Active labor|GBS/i);
  assert.match(t, /vital signs, fundal tone, and lochia/);
  assert.doesNotMatch(t, /incision/);
});
test('uncomplicated postpartum SVD / cesarean, with PPD when known', () => {
  assert.match(ap('postpartum day 1, SVD, uncomplicated'), /Postpartum day 1 following uncomplicated spontaneous vaginal delivery\./);
  const cs = ap('postpartum, cesarean, uncomplicated');
  assert.match(cs, /Postpartum following uncomplicated cesarean delivery\./);
  assert.match(cs, /lochia, and incision/);
  assert.doesNotMatch(cs, /TOLAC|Trial of labor/);
  assert.match(ap('PPD 2, cesarean, routine'), /Postpartum day 2 following cesarean delivery\./);
  assert.match(ap('postpartum, GBS+, SVD'), /Routine postpartum care after spontaneous vaginal delivery/);
});
test('postpartum patients with real complications keep the complication A&P', () => {
  assert.match(dxOf(ap('postpartum day 1 BP 165/112')), /Postpartum hypertension with severe-range BP/);
  assert.match(dxOf(ap('postpartum PPH')), /Postpartum hemorrhage/);
  assert.match(dxOf(ap('postpartum fever endometritis')), /Postpartum endometritis/);
  assert.match(dxOf(ap('postpartum endometritis')), /Postpartum endometritis/);
  assert.match(dxOf(ap('postpartum preeclampsia')), /Postpartum preeclampsia/);
  assert.match(dxOf(ap('postpartum eclampsia')), /Postpartum eclampsia/);
  assert.match(dxOf(ap('postpartum day 3 DVT')), /venous thromboembolism/i);
  assert.doesNotMatch(ap('postpartum day 2 fever 38.6'), /Routine postpartum care/);
  for (const q of ['postpartum retained products', 'postpartum wound infection', 'postpartum mastitis']) assert.doesNotMatch(ap(q), /Routine postpartum care/, q);
  // intrapartum GBS still works for a patient in labor
  assert.match(ap('39w2d active labor, GBS+'), /Group B Streptococcus prophylaxis/);
});
test('notes-ui: A&P auto-populated on open, headings cleaned, room regex catches Room: 2S-14 and L&D 240', () => {
  const s = rd('js/notes-ui.js');
  assert.match(s, /if \(d && vals\.ap == null && !noPrefill\.has\(id\)\) vals\.ap = noteAP\(d\.text\)/);
  assert.match(s, /function noteAP/);
  assert.match(s, /const ap = noteAP\(vals\.ap \|\| ''\)/);
  const re = new Function(s.match(/function stripRooms\(v\) \{[\s\S]*?\n  \}/)[0] + '; return stripRooms;')();
  for (const [inp, want] of [['preeclampsia, Room: 2S-14', 'preeclampsia,'], ['L&D 240 induction', 'induction'], ['room 240 labor', 'labor'], ['rm 12 labor', 'labor'], ['LDR 4 induction', 'induction'], ['cervix 4 cm', 'cervix 4 cm']]) {
    assert.equal(re(inp).replace(/\s+/g, ' ').trim(), want, inp);
  }
});
test('Doc final pass: sample wording fixes', () => {
  const g = id => NS.byId(id).text;
  assert.doesNotMatch(g('NT-DN-KIWI'), /post-term/);
  assert.match(g('NT-DN-KIWI'), /Indication: elective induction at 40w1d/);
  assert.match(g('NT-HP-SROM'), /GBS positive: start penicillin G and induce now with oxytocin; expectant management not offered\./);
  assert.doesNotMatch(g('NT-HP-SROM'), /discuss expectant management/);
  assert.match(g('NT-HP-PEC'), /Consider late-preterm betamethasone only if delivery is not immediate and no prior course; do not delay delivery\./);
  assert.match(g('NT-PN-PPCS'), /VTE prophylaxis: SCDs until ambulating; no pharmacologic prophylaxis indicated \(low risk\); if given, start ≥12 h after neuraxial\./);
  assert.doesNotMatch(g('NT-PN-PPCS'), /COVID-19: ≥10 days/);
  assert.match(g('NT-HP-PTL'), /Reason for admission: PPROM\n/);
  assert.doesNotMatch(g('NT-HP-PTL'), /PPROM, PPROM/);
  for (const x of NS.items) assert.doesNotMatch(x.text, /\[|\]/, x.id);
});
