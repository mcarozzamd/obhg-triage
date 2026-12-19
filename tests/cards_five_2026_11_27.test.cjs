// v47 (27 Nov 2026): five guideline-card updates. Content assertions only; synthetic, no case files.
const {test} = require('node:test');
global.self = global;
const assert = require('node:assert/strict');
const C = require('../js/content.js');
const get = id => C.items.find(i => i.id === id);
const banned = /\b(Dean|Doc|Deacon|Dinero|Mel|Mike|Michael|reviewed by|DRAFT|Haycock|OBHG)\b/;
const bothFields = c => c.html + '\n' + c.text;

test('v47 item and card counts (78 items, 51 cards since ANT-VP, v71)', () => {
  assert.equal(C.items.length, 78);
  assert.equal(C.items.filter(i => i.kind === 'card').length, 51);
});

test('syphilis: discordant serology additions on STIs on Labor and Delivery, no CSM branding or card codes added', () => {
  const c = get('ANT-STI');
  assert.match(c.html, /41 of 77 isolated CIA-reactive pregnancies retested/);
  assert.match(c.html, /91–100% correlation with TP-PA positivity/);
  assert.match(c.html, /Order the confirmatory treponemal test \(e\.g\., TP-PA\) by calling the lab/);
  assert.match(c.html, /re-checked 27 Nov 2026/);
  assert.equal((c.html.match(/Order the confirmatory treponemal test/g) || []).length, 1);
  assert.doesNotMatch(c.html, /At CSM/);
  assert.match(c.text, /41 of 77 isolated CIA-reactive/);
  assert.doesNotMatch(bothFields(c), banned);
});

test('arrest of dilation box: >200 MVU, no card codes, guideline names', () => {
  const c = get('LND-02');
  assert.match(c.html, /&gt;200 MVU on IUPC/);
  assert.doesNotMatch(c.html + c.text, /\bLND-0\d\b|≥200 MVU/);
  assert.match(c.html, /Clinical Practice Guideline No\. 8/);
  assert.match(c.html, /see Operative vaginal birth/);
  assert.doesNotMatch(bothFields(c), banned);
});

test('delivery timing age 35+: house row, unmedicated chronic HTN 38+0–39+6 (CO 831, decided 4 Dec 2026), surveillance on the surveillance page', () => {
  const d = get('ANT-10');
  assert.match(d.html, /ACOG\/SMFM Obstetric Care Consensus No\. 11 recommends 39\+0–39\+6 at ≥40/);
  assert.match(d.html, /cHTN controlled, no meds<\/td><td>38\+0–39\+6/);
  assert.doesNotMatch(d.html, /ANT-07/);
  assert.match(d.html, /see Placenta accreta spectrum/);
  assert.doesNotMatch(d.html, /Clinical pearl — infection/);
  const s = get('ANT-09');
  assert.match(s.html, /Maternal age ≥40: offer antenatal fetal surveillance/);
  assert.match(s.html, /reasonable to start between 32 and 36 weeks; the consensus does not specify frequency/);
  assert.match(s.html, /Age 35–39: no routine testing for age alone/);
  assert.doesNotMatch(s.html + s.text, /weekly antenatal testing from 36/i);
  assert.doesNotMatch(bothFields(d) + bothFields(s), banned);
});

test('late-preterm steroids: pregestational diabetes is shared decision on steroids, diabetes and delivery cards; no SMFM do-not-give line', () => {
  const a = get('ANT-06'), dm = get('ANT-05'), d = get('ANT-10');
  assert.match(a.html, /relative contraindication — not routine; shared decision only/);
  assert.match(a.html, /not studied, and whether they benefit is unknown/);
  assert.match(a.html, /about 1 in 36 in ALPS: 14\.4% vs 11\.6%/);
  assert.doesNotMatch(a.html + a.text, /may not be appropriate in pregestational|SMFM advises against|about 1 in 35/);
  assert.match(dm.html, /Steroids &lt;34w0d: give when indicated/);
  assert.match(dm.html, /GDM is not an exclusion/);
  assert.doesNotMatch(dm.html + dm.text, /SMFM advises against|may not be appropriate in pregestational/);
  assert.match(d.html, /Not routine with pregestational diabetes \(see Antenatal corticosteroids\)/);
  assert.doesNotMatch(dm.html, /CSM/);
  assert.doesNotMatch(bothFields(a) + bothFields(dm), banned);
});

test('UTI: consensus wording, nitrofurantoin/fosfomycin uncertainty, amoxicillin culture-directed, sources updated', () => {
  const u = get('ANT-UTI');
  assert.match(u.html, /not when cystitis vs pyelonephritis is uncertain/);
  assert.match(u.html, /Local policy makes that option routine/);
  assert.match(u.html, /Culture-directed only \(ACOG Clinical Consensus No\. 4: avoid amoxicillin\/ampicillin/);
  assert.match(u.html, /re-confirmed from journal excerpts 27 Nov 2026/);
  assert.match(u.html, /Doses to be checked against the pharmacy build/);
  assert.doesNotMatch(u.html, /HOUSE RULE|bot challenge|CSM pharmacy/);
  assert.doesNotMatch(bothFields(u), banned);
});
