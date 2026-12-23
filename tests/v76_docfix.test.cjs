// Doc clinical pass fixes (23 Dec 2026): 5 Must-Fix blockers + Should-Fix items for the clean A&P and note templates. Test site only.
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
const tpl = id => NT.blankText(NT.byId(id));
const BAD = /\b(ANT|LND|PP|SYS|GYN|GYNB|FD)-[A-Z0-9]+\b|Most consistent with|Also consider|Write the diagnosis/i;

// ---------- Must-Fix ----------
test('M1: severe features stated in text are not downgraded when engine flags are unset', () => {
  for (const q of ['31 yo G2P1 at 30w0d preeclampsia with severe features', 'severe preeclampsia at 32w', '34w preeclampsia platelets 80,000',
    '36w preeclampsia creatinine 1.4', '32w preeclampsia platelets 80k', '33w preeclampsia AST 150', '30w preeclampsia with pulmonary edema',
    '31w preeclampsia with RUQ pain', 'postpartum preeclampsia day 1 severe features']) {
    const t = ap(q);
    assert.match(t, /with severe features|HELLP/i, q + '\n' + t);
    assert.doesNotMatch(t, /without severe features\)|deliver at 37w0d if no severe features develop|outpatient BP monitoring/i, q + '\n' + t);
    assert.match(t, /magnesium/i, q);
  }
});

test('M1: negated severity does not trigger severe', () => {
  for (const q of ['preeclampsia without severe features at 35w', '32w no severe features preeclampsia', 'preeclampsia 36w, no visual changes, BP 145/92',
    'not HELLP, preeclampsia at 35w', 'preeclampsia at 35w platelets 180,000', 'preeclampsia at 35w creatinine 0.8']) {
    const t = ap(q);
    assert.doesNotMatch(t, /^Preeclampsia with severe features\.$|^HELLP syndrome/m, q + '\n' + t);
    assert.doesNotMatch(t, /magnesium sulfate for seizure prophylaxis/i, q);
  }
  assert.equal(AP.severeFromText('preeclampsia without severe features'), false);
  assert.equal(AP.severeFromText('severe features denied'), false);
  assert.equal(AP.severeFromText('preeclampsia with severe features'), true);
  assert.equal(AP.severeFromText('platelets 80,000'), true);
  assert.equal(AP.severeFromText('platelets 150,000'), false);
  assert.equal(AP.severeFromText('creatinine 1.4'), true);
});

test('M2: postpartum severe features without severe-range BP are labeled "with severe features", not "severe-range BP"', () => {
  const t = ap('postpartum day 1 HELLP platelets 70k');
  assert.match(t, /with severe features\./);
  assert.doesNotMatch(t, /with severe-range BP\./);
  assert.match(ap('32 yo G2P1 at 36w2d, BP 165/115, headache'), /Preeclampsia with severe features\./);
  const pp = ap('30 yo postpartum day 1 BP 170/112');
  if (/Postpartum (hypertension|preeclampsia)/.test(pp) && /severe/.test(pp)) assert.match(pp, /with severe-range BP\./);
});

test('M3: non-severe chronic hypertension gets chronic HTN delivery timing, not gestational HTN 37w0d timing', () => {
  const a = ap('chronic htn at 38w0d BP 150/96');
  assert.match(a, /plan delivery at 37w0d–39w6d if on antihypertensive medication, or 38w0d–39w6d if controlled without medication/); // med status unstated: do not assert 'controlled without medication' (Doc pass 2)
  assert.doesNotMatch(a, /Plan delivery at 37w0d or now/);
  assert.match(a, /earlier if superimposed preeclampsia/);
  assert.match(a, /If on antihypertensive medication, continue or titrate/); // med status unstated (Doc pass 2)
  const b = ap('chronic hypertension on labetalol at 38w');
  assert.match(b, /on antihypertensive medication: plan delivery at 37w0d–39w6d/);
  const c = ap('chronic htn with superimposed preeclampsia at 36w');
  assert.match(c, /Superimposed preeclampsia without severe features: plan delivery at 37w0d/);
});

test('M4: PPROM / PROM without gestational age never defaults to term induction', () => {
  for (const q of ['28 yo G1P0 PPROM', 'PPROM', 'PROM at term', '28 yo G1P0 PPROM, now in labor']) {
    const t = ap(q);
    assert.match(t, /Confirm gestational age before choosing latency antibiotics, corticosteroids, or induction\./, q + '\n' + t);
    assert.doesNotMatch(t, /Recommend induction of labor/, q);
  }
  const term = ap('28 yo G3P2 at 38w4d, term SROM, not in labor');
  assert.match(term, /Recommend induction of labor/);
  assert.match(ap('26 yo G1P0 at 31w, PPROM'), /Latency antibiotics/);
});

test('M5: SVD note does not pre-fill "none (spontaneous)" for vacuum or forceps', () => {
  const t = tpl('NT-DN-SVD');
  assert.match(t, /Vacuum or forceps: \[none \(spontaneous\) \/ \]/);
  assert.doesNotMatch(t, /Vacuum or forceps: none/);
});

// ---------- Should-Fix: A&P ----------
test('SF: "gestational" after a GA is not mangled to "al"; leading initials stripped', () => {
  assert.match(ap('36w0d gestational hypertension'), /with gestational hypertension\./);
  assert.doesNotMatch(ap('36w0d gestational hypertension'), /\bal hypertension/);
  const g = ap('AA 30 yo at 36w gestational diabetes');
  assert.match(g, /with gestational diabetes\./); assert.doesNotMatch(g, /\bAA\b|\bal diabetes/);
  assert.equal(AP.stripDemo('36w gestation preeclampsia'), 'preeclampsia');
  assert.doesNotMatch(ap('BB postpartum day 1 BP 150/100'), /\bBB\b/);
  assert.match(ap('BP 150/95 at 36w preeclampsia'), /BP 150\/95/);
  assert.match(ap('IV fluids'), /IV fluids/);
  const fl = AP.build(E.triage('AA 30 yo G2P1 36w0d gestational hypertension', C), { initials: 'AA', age: '30', gp: 'G2P1', ga: '36w0d', hpi: 'AA 30 yo G2P1 36w0d gestational hypertension' }, null, C).text;
  assert.doesNotMatch(fl, /\bAA\b|\bal hypertension/);
});

test('SF: postpartum day is not duplicated', () => {
  const t = ap('30 yo G2P1 postpartum day 1 BP 150/100');
  assert.match(t, /postpartum \(day 1\) with BP 150\/100\./);
  assert.equal((t.match(/day 1/g) || []).length, 1);
  assert.match(ap('31 yo 1 day postpartum, day 1 headache'), /postpartum \(1 day\) with headache\./);
});

test('SF ANT-04: postpartum magnesium wording, no 15-min recheck line without severe BP, BP follow-up wording, steroids from 23w, HELLP delivery', () => {
  const pp = ap('postpartum day 1 HELLP platelets 70k');
  assert.match(pp, /Magnesium sulfate for seizure prophylaxis for postpartum preeclampsia with severe features or eclampsia; do not delay\./);
  assert.doesNotMatch(pp, /Confirm severe-range BP on a recheck within 15 min/);
  assert.match(pp, /BP follow-up within 72 hours of discharge if severe hypertension or severe features; otherwise 7–10 days\./);
  assert.match(ap('30 yo G2P1 postpartum day 1 BP 150/100'), /within 72 hours of discharge if severe hypertension or severe features; otherwise 7–10 days/);
  assert.match(ap('30 yo postpartum day 1 BP 170/112'), /Confirm severe-range BP on a recheck within 15 min/);
  assert.match(ap('preeclampsia at 23w severe features'), /antenatal corticosteroids/);
  const h = ap('hellp at 30w');
  assert.match(h, /HELLP: deliver after maternal stabilization/);
  assert.match(h, /only if specifically chosen with MFM/);
  assert.doesNotMatch(h, /expectant management to 34w0d/);
});

test('SF ANT-11: postpartum eclampsia omits fetal monitoring and delivery plan; adds 24 h magnesium and neuroimaging', () => {
  for (const q of ['eclampsia postpartum day 2', 'postpartum eclampsia']) {
    const t = ap(q);
    assert.doesNotMatch(t, /fetal monitoring|Plan delivery/i, q);
    assert.match(t, /24 h after delivery or after the last seizure/);
    assert.match(t, /Neuroimaging if onset >48–72 h postpartum, focal neurologic deficits, or seizures while on magnesium/);
  }
  const a = ap('eclampsia at 36w');
  assert.match(a, /Continuous fetal monitoring/); assert.match(a, /Plan delivery/);
});

test('SF ANT-01: house latency regimen, delivery at 34w0d, periviable 22w branch, late-preterm steroid caveat', () => {
  const p = ap('26w PPROM');
  assert.match(p, /ampicillin 2 g IV q6h × 48 h, then amoxicillin × 5 d, plus azithromycin 1 g PO × 1; no amoxicillin-clavulanate; stop at 7 days/);
  assert.match(p, /or at 34w0d/);
  const v = ap('22w PPROM');
  assert.match(v, /Periviable PPROM: MFM and neonatology counseling/);
  assert.match(v, /from 23w0d .*neonatal resuscitation plan/);
  assert.doesNotMatch(v, /Antenatal corticosteroids\./);
  assert.match(ap('23w PPROM'), /Latency antibiotics \(house regimen\)/);
  for (const q of ['34w PPROM', '35w PPROM']) assert.match(ap(q), /if no prior course and birth is expected within 24 h to 7 days/, q);
});

test('SF ANT-02: neuroprotection includes 32w0d; tocolysis contraindications listed', () => {
  assert.match(ap('32w0d preterm labor'), /Magnesium sulfate for fetal neuroprotection/);
  assert.match(ap('30w preterm labor'), /Tocolysis for up to 48 h to allow corticosteroids, unless contraindicated \(intraamniotic infection, abruption, severe preeclampsia, or nonreassuring fetal tracing\)/);
});

test('SF ANT-05: DKA branch (even when the engine has no match)', () => {
  for (const q of ['DKA at 30w diabetes', 'diabetic ketoacidosis', 'DKA at 32w']) {
    const t = ap(q);
    assert.match(t, /Diabetic ketoacidosis \(DKA\) in pregnancy\./, q + '\n' + t);
    for (const re of [/IV fluids/, /insulin infusion/, /potassium/, /ketones/, /precipitant/, /fetal monitoring/i]) assert.match(t, re, q);
  }
  assert.doesNotMatch(ap('AA 30 yo at 36w gestational diabetes'), /DKA/);
});

test('SF PP-01: TXA dose/timing, intrauterine tamponade naming, Pit+2 trigger, fibrinogen; negated PPH gives blank assessment not Anemia', () => {
  const t = ap('PPH QBL 1500');
  assert.match(t, /Tranexamic acid 1 g IV when first-line uterotonics fail, ideally within 3 h of birth/);
  assert.match(t, /Intrauterine tamponade: JADA first; Bakri if unavailable\/inappropriate \(place early from 1000 mL\)/);
  assert.doesNotMatch(t, /Intrauterine device/);
  assert.match(t, /Pit\+2/);
  assert.match(t, /fibrinogen/);
  for (const q of ['no PPH, fundus firm', 'postpartum no PPH fundus firm']) {
    const n = ap(q);
    assert.match(n, /\[Assessment: ___\]|Routine postpartum care/, q + '\n' + n); // postpartum without complication: routine postpartum A&P acceptable (room 250 fix)
    assert.doesNotMatch(n, /Anemia|^Postpartum hemorrhage\.$/m, q);
  }
  assert.match(ap('G1P1 postpartum PPH EBL 1500'), /^Postpartum hemorrhage\.$/m);
});

test('SF SYS-02: CSM local VTE prophylaxis rules', () => {
  const t = ap('VTE prophylaxis post cesarean');
  assert.match(t, /enoxaparin no sooner than 12 h after neuraxial anesthesia, or 4 h after epidural catheter removal, whichever is later/);
  assert.match(t, /COVID-19, pharmacologic prophylaxis \(LMWH\/UFH\) for at least 10 days after discharge/);
  assert.match(t, /symptomatic influenza, in-hospital prophylaxis only, until discharge/);
  assert.match(t, /Neither COVID-19 nor influenza extended prophylaxis applies after vaginal delivery/); assert.doesNotMatch(t, /CSM:/);
});

test('SF LND-03/04/05, ANT-CSABX, SYS-01 wording', () => {
  assert.match(ap('failed induction'), /cervical ripening \(if needed\), rupture of membranes, and about 24 h of oxytocin/);
  assert.match(ap('chorioamnionitis at 39w'), /antipyretic \(acetaminophen\) together with antibiotics/);
  assert.match(ap('GBS positive in labor, penicillin allergy anaphylaxis'), /clindamycin if the isolate is susceptible; vancomycin if resistant or susceptibility unknown/);
  assert.match(ap('cesarean prophylaxis'), /Redose cefazolin if surgery lasts >4 h from the preoperative dose or blood loss exceeds 1,500 mL/);
  const s = ap('sepsis postpartum');
  assert.doesNotMatch(s, /Fetal monitoring/); assert.match(s, /Postpartum sepsis/);
  assert.match(ap('sepsis at 32w'), /Fetal monitoring if viable/);
});

test('SF: patched outputs stay clean of card IDs and ranking wording', () => {
  for (const q of ['31 yo G2P1 at 30w0d preeclampsia with severe features', 'postpartum day 1 HELLP platelets 70k', 'chronic htn at 38w0d BP 150/96', '28 yo G1P0 PPROM',
    '22w PPROM', 'DKA at 30w diabetes', 'no PPH, fundus firm', 'VTE prophylaxis post cesarean', 'eclampsia postpartum day 2', 'sepsis postpartum']) assert.doesNotMatch(ap(q), BAD, q);
});

// ---------- Should-Fix: templates ----------
test('SF templates: cesarean decision block, prep, uterine tone, QBL; scheduled CS H&P NPO/prior CS above A&P', () => {
  const cs = tpl('NT-OP-CS');
  for (const re of [/CESAREAN DECISION/, /Dating criteria/, /Labor onset/, /Rupture of membranes: \[ \] Oxytocin started/, /Dilation at decision/, /Arrest criteria met/, /Second stage duration: \[ \] h Operative vaginal delivery considered/, /Fetal heart rate \/ resuscitation/, /Decision criterion/, /Skin prep: \[ \] Vaginal prep: \[ \]/, /Uterine tone after delivery: \[ \]/, /Estimated blood loss: \[ \] mL QBL: \[ \] mL/]) assert.match(cs, re);
  const hp = tpl('NT-HP-CS');
  assert.ok(hp.indexOf('NPO since') < hp.indexOf('ASSESSMENT AND PLAN'));
  assert.ok(hp.indexOf('Prior cesarean(s)') < hp.indexOf('ASSESSMENT AND PLAN'));
});

test('SF templates: OVD, shoulder dystocia, OASIS additions', () => {
  for (const id of ['NT-DN-KIWI', 'NT-DN-FORCEPS']) {
    const t = tpl(id);
    for (const re of [/Estimated fetal weight \(EFW\)/, /Maternal pelvis/, /Station: \[low \/ mid\]/, /Traction: \[with contractions \/ \]/]) assert.match(t, re, id);
  }
  const sd = tpl('NT-DN-SD');
  for (const re of [/Maneuvers in order \(with time of each\)/, /Anesthesia called: \[ \]/, /Cord gases: arterial pH/]) assert.match(sd, re);
  for (const id of ['NT-DN-3RD', 'NT-DN-4TH']) {
    const t = tpl(id);
    for (const re of [/Lighting \/ exposure: \[ \]/, /Follow-up: \[ \]/, /single-dose cephalosporin, or clindamycin \+ gentamicin/]) assert.match(t, re, id);
  }
});

test('SF templates: postpartum progress notes, Bakri/JADA, cesarean hysterectomy, preeclampsia H&P', () => {
  for (const id of ['NT-PN-PPVD', 'NT-PN-PPCS']) {
    const t = tpl(id);
    for (const re of [/Rubella immunity \/ MMR: \[ \] Tdap/, /Depression screen/, /BP follow-up: \[within 72 h of discharge \/ 7–10 days\]/, /Warning signs reviewed/]) assert.match(t, re, id);
  }
  assert.match(tpl('NT-PN-PPCS'), /≥12 h after neuraxial anesthesia/);
  assert.match(tpl('NT-PN-PPCS'), /COVID-19.*influenza/);
  assert.doesNotMatch(tpl('NT-PN-PPVD'), /neuraxial/);
  for (const id of ['NT-OP-BAKRI', 'NT-OP-JADA']) {
    const t = tpl(id);
    for (const re of [/Uterotonics before placement \(drug, dose, route, time\)/, /Tranexamic acid: \[ \] Time given/, /Blood products \/ MTP/, /Labs: CBC \[ \], fibrinogen/, /Debrief: \[ \]/]) assert.match(t, re, id);
  }
  const h = tpl('NT-OP-CSHYST');
  assert.match(h, /Estimated blood loss: \[ \] mL QBL: \[ \] mL/); assert.match(h, /Cord gases \(if obtained\): \[ \] Newborn/);
  const p = tpl('NT-HP-PEC');
  assert.match(p, /RUQ\/epigastric pain, dyspnea\)/); assert.match(p, /Labs: CBC with platelets/);
});

test('SF templates: still 28, all blanks/pick-lists, no asserted normal findings', () => {
  assert.equal(NT.items.length, 28);
  const all = NT.items.map(t => t.lines.join('\n')).join('\n');
  assert.doesNotMatch(all, /counts correct|no complications|within normal limits|\bnormal\b/i);
  for (const t of NT.items) for (const it of t.items) {
    if (it.t !== 'f') continue;
    if (['Classification', 'Procedure', 'Device: Kiwi vacuum Cup placement'].includes(it.label) && !(it.label === 'Classification' && t.id !== 'NT-DN-4TH')) continue;
    assert.ok(it.segs.some(s => s.blank || s.pick), t.id + ' / ' + it.label);
  }
});
