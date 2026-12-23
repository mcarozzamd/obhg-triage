// Doc second clinical pass (23 Dec 2026): 2 blockers (N1, N2) + 6 polish fixes. Test site only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
global.self = global;
for (const f of ['js/content.js', 'js/display-names.js', 'js/review.js', 'codes/code_tables.js', 'codes/validation.js', 'js/privacy-guard.js', 'js/routine_codes.js']) require(path.join(root, f));
const E = require(path.join(root, 'js/engine.js'));
const AP = require(path.join(root, 'js/ap-clinical.js'));
const NT = require(path.join(root, 'js/note-templates.js'));
const C = global.CONTENT;
const ap = (q, fl) => AP.build(E.triage(q, C, CODE_TABLES, CODE_VALIDATION), fl || { hpi: q }, null, C).text;
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const SEVERE = /with severe features|HELLP syndrome|Plan delivery now/;

// ---------- N1 ----------
test('N1: negation after the phrase does not trigger severe features or HELLP', () => {
  for (const q of ['35w0d preeclampsia, severe features ruled out', '35w0d preeclampsia, HELLP ruled out, platelets 180',
    '35w0d preeclampsia, pulmonary edema ruled out', '35w0d preeclampsia, severe features excluded', '35w0d preeclampsia, severe features unlikely',
    '35w0d preeclampsia, severe features not present', '35w0d preeclampsia, severe features were ruled out', '35w0d preeclampsia, HELLP negative',
    '35w0d preeclampsia, severe features cleared', '35w0d preeclampsia, visual changes ruled out']) {
    const t = ap(q);
    assert.doesNotMatch(t, SEVERE, q + '\n' + t);
    assert.doesNotMatch(t, /Start magnesium sulfate/, q);
  }
});
test('N1: stated (non-negated) severe features and HELLP still flagged; earlier negations still respected', () => {
  assert.match(ap('35w0d preeclampsia with severe features'), /Preeclampsia with severe features\./);
  assert.match(ap('35w0d preeclampsia, HELLP'), /HELLP syndrome/);
  assert.match(ap('31 yo G2P1 at 30w0d preeclampsia with severe features'), /Preeclampsia with severe features\./);
  assert.doesNotMatch(ap('35w0d preeclampsia, no severe features'), SEVERE);
  assert.doesNotMatch(ap('35w0d preeclampsia, severe features denied'), SEVERE);
  assert.match(ap('34w preeclampsia platelets 80,000'), /severe features/);
});

// ---------- Polish 1 ----------
test('Polish 1: leading-initials stripper keeps clinical abbreviations and strips AB initials before age', () => {
  const a = ap('PEC with severe features at 35w');
  assert.match(a, /with PEC with severe features\./);
  const b = ap('FHT present, 30w preeclampsia');
  assert.match(b, /with FHT present, preeclampsia\./);
  const c = ap('SVE 3 cm, 39w labor');
  assert.doesNotMatch(c, /with 3 cm/);
  const d = ap('AB 30 yo G2P1 at 34w preeclampsia');
  assert.match(d, /30 yo G2P1 at 34w0d with preeclampsia\./);
  assert.doesNotMatch(d, /AB 30/);
  assert.match(ap('AA 30 yo G2P1 at 34w preeclampsia'), /30 yo G2P1 at 34w0d with preeclampsia\./);
  assert.match(ap('BB postpartum day 1 headache'), /postpartum/);
  assert.doesNotMatch(ap('BB postpartum day 1 headache'), /\bBB\b/);
});

// ---------- Polish 2 ----------
test('Polish 2: PP-01 TXA only when first-line uterotonics fail; Pit+2 when a second non-prophylactic treatment is started', () => {
  const t = ap('postpartum hemorrhage 1200 mL');
  assert.match(t, /Tranexamic acid 1 g IV when first-line uterotonics fail, ideally within 3 h of birth/);
  assert.match(t, /\(Pit\+2 response\) when a second non-prophylactic treatment is started/);
  assert.doesNotMatch(t, /Pit\+2 response\) when cumulative blood loss/);
});

// ---------- Polish 3 ----------
test('Polish 3: SYS-02 postpartum VTE lines have no "CSM:" prefix and appear only on prophylaxis assessments', () => {
  const p = ap('VTE prophylaxis post cesarean');
  assert.match(p, /^- Start enoxaparin no sooner than 12 h after neuraxial anesthesia/m);
  assert.match(p, /Neither COVID-19 nor influenza extended prophylaxis applies after vaginal delivery/);
  assert.doesNotMatch(p, /CSM:/);
  for (const q of ['suspected PE postpartum', 'postpartum DVT left leg swelling', 'suspected pulmonary embolus after cesarean']) {
    const t = ap(q);
    assert.doesNotMatch(t, /CSM:|enoxaparin no sooner than 12 h|extended prophylaxis applies after vaginal delivery/, q + '\n' + t);
  }
});

// ---------- Polish 4 ----------
test('Polish 4: chronic HTN does not assume medication status; no "continue" when not on medications; cefazolin redose from preoperative dose', () => {
  const u = ap('30w chronic hypertension');
  assert.doesNotMatch(u, /controlled without medication: plan/);
  assert.match(u, /plan delivery at 37w0d–39w6d if on antihypertensive medication, or 38w0d–39w6d if controlled without medication/);
  const n = ap('30w chronic hypertension, not on medications');
  assert.match(n, /controlled without medication: plan delivery at 38w0d–39w6d/);
  assert.doesNotMatch(n, /Continue or titrate antihypertensive/);
  const m = ap('30w chronic hypertension on labetalol');
  assert.match(m, /on antihypertensive medication: plan delivery at 37w0d–39w6d/);
  assert.match(m, /Continue or titrate antihypertensive medication/);
  assert.match(ap('cesarean, cefazolin'), /Redose cefazolin if surgery lasts >4 h from the preoperative dose or blood loss exceeds 1,500 mL/);
});

// ---------- Polish 5 ----------
test('Polish 5: postpartum warning-signs line is an editable field, one depression screen, prep lines split by approach', () => {
  for (const id of ['NT-PN-PPVD', 'NT-PN-PPCS']) {
    const t = NT.byId(id);
    const w = t.items.find(it => /^Warning signs reviewed/.test(it.label || ''));
    assert.ok(w && w.t === 'f' && w.segs.some(s => s.blank || s.pick), id + ' warning signs editable');
    assert.equal(t.lines.filter(l => /Depression screen/i.test(l)).length, 1, id + ' single depression screen');
    assert.ok(!t.items.some(it => it.t === 'text' && /\[/.test(it.text)), id + ' no bracket left as fixed text');
  }
  for (const t of NT.items) assert.ok(!t.items.some(it => it.t === 'text' && /\[[^\]]*\]/.test(it.text) && !/^(\(|)/.test('') ), t.id);
  const prep = id => NT.byId(id).lines.filter(l => /prep: \[/i.test(l));
  assert.deepEqual(prep('NT-OP-CS'), ['Skin prep: [ ] Vaginal prep: [ ]']);
  assert.deepEqual(prep('NT-OP-CSHYST'), ['Skin prep: [ ] Vaginal prep: [ ]']);
  for (const id of ['NT-OP-SDC', 'NT-OP-PPDC', 'NT-OP-VH']) assert.deepEqual(prep(id), ['Vaginal prep: [ ]'], id);
  for (const id of ['NT-OP-ECT', 'NT-OP-TAH', 'NT-OP-TORSLAP', 'NT-OP-TORSOPEN', 'NT-OP-OOPH']) assert.deepEqual(prep(id), ['Skin prep: [ ]'], id);
});

// ---------- N2 + Polish 6 (source wiring) ----------
test('N2: drafted A&P cleared on close/clearAll and on generic Note templates launches', () => {
  const s = rd('js/notes-ui.js');
  assert.match(s, /function clearAll\(\) \{\s*store\.clear\(\); ctx = null; current = null; drafted = null;/);
  assert.match(s, /if \(l\.dataset\.notesKeepCtx !== '1'\) \{ ctx = null; drafted = null;/);
  assert.match(s, /if \(!ctx\) drafted = null;/);
});
test('Polish 6: room numbers stripped from free-text context; Clear this template does not re-apply pre-fill', () => {
  const s = rd('js/notes-ui.js');
  assert.match(s, /function stripRooms/);
  assert.match(s, /if \(FREE_TEXT\.indexOf\(k\) >= 0\) t = stripRooms\(t\)/);
  assert.match(s, /noPrefill\.add\(current\.id\)/);
  assert.match(s, /noPrefill\.has\(t\.id\) \? '' : prefillSeg/);
  const re = new Function(s.match(/function stripRooms\(v\) \{[\s\S]*?\n  \}/)[0] + '; return stripRooms;')();
  assert.equal(re('preeclampsia, room 240').trim(), 'preeclampsia,');
  assert.equal(re('rm 12 labor').trim(), 'labor');
  assert.equal(re('LDR 4 induction').trim(), 'induction');
  assert.equal(re('Rm #3B PPROM').trim(), 'PPROM');
  assert.equal(re('PPROM on latency antibiotics').trim(), 'PPROM on latency antibiotics');
  assert.equal(re('cervix 4 cm').trim(), 'cervix 4 cm');
});
