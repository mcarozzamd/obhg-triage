// 4 Dec 2026: six card updates (post-cesarean nausea, trauma monitoring, chronic HTN discharge, cerclage hard stop, severe BP + magnesium, unplaceable Cook balloon).
// Content assertions only; synthetic, no case files.
const {test} = require('node:test');
global.self = global;
const assert = require('node:assert/strict');
const C = require('../js/content.js');
const get = id => C.items.find(i => i.id === id);
const banned = /\b(Dean|Doc|Deacon|Dinero|Mel|Mike|Michael|reviewed by|DRAFT|Haycock|OBHG|CSM)\b/;
const both = c => c.html + '\n' + c.text;

test('item and card counts (78 items, 51 cards since ANT-VP, v71)', () => {
  assert.equal(C.items.length, 78);
  assert.equal(C.items.filter(i => i.kind === 'card').length, 51);
});

test('post-cesarean nausea: anesthesia orders neuraxial-morphine rescue; one Still-vomiting line', () => {
  const f = get('FORMULARY');
  assert.match(f.html, /<strong>Still vomiting:<\/strong> call anesthesia; <strong>anesthesia orders<\/strong> neuraxial-morphine rescue \(options include low-dose haloperidol or droperidol, which need an ECG for QT; the hospitalist does not order these\)/);
  assert.doesNotMatch(f.html, /Rescue for nausea from neuraxial morphine: call anesthesia \(anesthesia orders rescue\)/);
  assert.equal((f.html.match(/Post-cesarean nausea \/ vomiting: rescue ladder/g) || []).length, 1);
  assert.match(f.text, /anesthesia orders neuraxial-morphine rescue/);
});

test('trauma: viable gestation starts at 22 0/7 (local policy); 4 h from injury; ROM check; fibrinogen', () => {
  const t = get('ANT-TRAUMA');
  assert.match(t.html, /Viable gestation \(≥22 0\/7 wk, local policy\): continuous EFM \+ toco for <strong>at least 4 h from the time of injury<\/strong>/);
  assert.match(t.html, /ROM check on every viable-gestation trauma before discharge/);
  assert.match(t.html, /fibrinogen &lt;200 mg\/dL/);
  assert.match(t.text, /≥22 0\/7 wk, local policy/);
  assert.doesNotMatch(both(t), /\bat least 4–6 h\b/);
  assert.match(t.html, /Previable \(&lt;22 0\/7 wk, local policy\)/);
  const fd = get('FD-ANT-TRAUMA');
  assert.equal((fd.html.match(/Viability cutoff: 22 0\/7 wk \(local policy\)\./g) || []).length, 2);
  assert.doesNotMatch(both(t) + both(fd), /22–24 wk/);
});

test('chronic HTN discharge checklist: at least 4 h observation, home BP numbers, delivery plan; old 1-hour observation line gone, 1 h recheck after a med change kept', () => {
  const h = get('ANT-04');
  assert.match(h.html, /No severe-range BP during observation on the oral regimen: <strong>at least 4 h; longer per clinical judgment\.<\/strong>/);
  assert.match(h.html, /≥160\/110 or any severe symptom → come to OBED now\. ≥140\/90 on 2 readings 4 h apart → call the office for titration\./);
  assert.match(h.html, /chronic HTN on medication 37\+0–39\+6 \(local policy\); unmedicated, controlled 38\+0–39\+6 \(ACOG CO 831\)/);
  assert.match(h.html, /give her a cuff and two numbers, and see her within a week/);
  assert.doesNotMatch(h.html, /at least 1 hour before discharge|observation of at least 1 hour/);
  assert.match(h.html, /<li>☐ <strong>Observation:<\/strong> at least 1 hour after any medication change\.<\/li>/);
  assert.match(h.text, /☐ Observation: at least 1 hour after any medication change\./);
  assert.match(get('ANT-10').html, /cHTN controlled, no meds<\/td><td>38\+0–39\+6/);
  assert.match(get('ANT-10').html, /cHTN on meds<\/td><td>37\+0–39\+6/);
});

test('cerclage: hard stop for ultrasound-indicated cerclage at or after 24 0/7', () => {
  const c = get('ANT-03');
  assert.match(c.html, /CL &lt;25 mm at 16 0\/7–23 6\/7 wk; no ultrasound-indicated cerclage at or after 24 0\/7\./);
  assert.match(c.html, /watch cervical length 16 0\/7 up to 23 6\/7 and stitch/);
  assert.doesNotMatch(c.html, /16 0\/7 up to and including 24 0\/7|16 0\/7–24 0\/7|before 24 0\/7/);
  assert.match(c.html, /CL &lt;25 mm at 16 0\/7–23 6\/7 wk \(none at or after 24 0\/7\) → stitch/);
  assert.match(c.text, /at or after 24 0\/7/);
  assert.match(c.html, /Exam-indicated: generally up to 23 6\/7 wk; hard stop, none at or after 24 0\/7\./);
  assert.match(c.text, /Exam-indicated: generally up to 23 6\/7 wk; hard stop, none at or after 24 0\/7\./);
  for (const b of [c.html, c.text]) {
    assert.match(b, /Singleton with prior spontaneous preterm birth and CL &lt;25 mm at 16 0\/7–23 6\/7 wk: recommend cerclage; vaginal progesterone may be continued per local policy\. No prior preterm birth with CL ≤20 mm: vaginal progesterone; cerclage not routinely recommended\./);
    assert.match(b, /CPG 12 shows no benefit at or beyond 24 w/);
    assert.doesNotMatch(b, /Offer cerclage or vaginal progesterone|up to and including 24 0\/7/);
  }
});

test('severe BP: magnesium goes in with the first antihypertensive; bottom line carries it', () => {
  const h = get('ANT-04');
  assert.match(h.html, /<strong>Do not delay magnesium\.<\/strong> Once severe-range BP is confirmed \(≥160 systolic or ≥110 diastolic on recheck within 15 min\)/);
  assert.match(h.html, /does <strong>not<\/strong> cancel the magnesium decision/);
  assert.match(h.html, /nifedipine IR: 10 → 20 → 20 mg q20 min, then labetalol 20 mg IV \+ emergency consult/);
  assert.match(h.html, /Start magnesium sulfate with the first antihypertensive once severe-range BP is confirmed in preeclampsia; BP improvement does not cancel it\./);
  assert.doesNotMatch(both(h), /Magnesium for seizure prophylaxis when severe features are present/);
  assert.match(h.html, /Severe BP \+ preeclampsia: antihypertensive and magnesium go in together, not in sequence\./);
  // formulary ladder the new line points to is unchanged
  assert.match(get('FORMULARY').html, /Nifedipine IR PO<\/strong> \(Box 1\): 10 mg → recheck 20 min → 20 mg → 20 min → 20 mg/);
  assert.match(get('FORMULARY').html, /4–6 g IV load over 20–30 min, then 1–2 g\/h/);
});

test('unplaceable or failed Cook balloon: next ripening step, 4 h after last misoprostol, no fixed cap', () => {
  const r = get('LND-03');
  assert.match(r.html, /Balloon can't be placed or falls out early, cervix still unfavorable:<\/strong> don't force repeat attempts/);
  assert.match(r.html, /no fixed cap per local order set, reassess before each dose/);
  assert.match(r.html, /start oxytocin no sooner than 4 h after the last misoprostol dose/);
  assert.match(r.html, /Balloon expelled = progress/);
  assert.match(r.html, /Failed ripening is not by itself an indication for cesarean while mother and fetus are stable/);
  assert.match(r.html, /Balloon won't go\? Ripen another way: misoprostol, or oxytocin 4 h after the last dose\./);
});

test('LND-03 misoprostol: oral and vaginal regimens, buccal as local practice, sublingual not recommended, scar contraindication, 4 h to oxytocin any route (CPG 9, 5 Dec 2026)', () => {
  const r = get('LND-03');
  assert.match(r.html, /Misoprostol: oral or vaginal route is recommended\. Contraindicated after cesarean or major uterine surgery\./);
  assert.match(r.html, /<strong>Vaginal:<\/strong> 25 mcg every 3–6 hours\./);
  assert.match(r.html, /<strong>Oral:<\/strong> 20–25 mcg every 2 hours, or 50–100 mcg every 4 hours; give a fixed dose, do not titrate\. Higher oral doses were associated with more tachysystole\./);
  assert.match(r.html, /<strong>Buccal \(local practice, not ACOG Clinical Practice Guideline No\. 9\):<\/strong> 25 mcg every 3–6 hours\./);
  assert.match(r.html, /<strong>Sublingual is not recommended<\/strong> \(tachysystole\)\. Do not start with 50 mcg on a grand-multiparous uterus\./);
  assert.match(r.html, /Start oxytocin no sooner than 4 hours after the last misoprostol dose, any route \(house practice, carried over from ACOG Practice Bulletin No\. 107\)\./);
  assert.doesNotMatch(r.html, /Misoprostol typical vaginal dose|scarred or grand-multiparous/);
  assert.match(r.text, /Buccal \(local practice, not ACOG Clinical Practice Guideline No\. 9\): 25 mcg every 3–6 hours/);
  // item 12 failed-balloon lines are merged, not overwritten
  assert.match(r.html, /Balloon can't be placed or falls out early/);
  assert.ok(r.html.indexOf('Start oxytocin no sooner than 4 hours') < r.html.indexOf("Balloon can't be placed"));
});

test('no names, branding, draft stamps or site codes on the edited cards', () => {
  for (const id of ['ANT-03', 'ANT-04', 'ANT-TRAUMA', 'LND-03', 'ANT-10']) assert.doesNotMatch(both(get(id)), banned, id);
  assert.doesNotMatch(both(get('FORMULARY')), /\b(Dean|Doc|Mike|Michael|reviewed by|DRAFT|OBHG)\b/);
});
