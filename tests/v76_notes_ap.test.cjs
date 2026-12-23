// v76 TEST BUILD (23 Dec 2026): clean clinical A&P + 28 note templates. Test site only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
global.self = global;
for (const f of ['js/content.js', 'js/display-names.js', 'js/review.js', 'codes/code_tables.js', 'codes/validation.js', 'js/privacy-guard.js', 'js/routine_codes.js']) require(path.join(root, f));
const E = require(path.join(root, 'js/engine.js'));
const SL = require(path.join(root, 'js/shiftlog.js'));
const AP = require(path.join(root, 'js/ap-clinical.js'));
const NT = require(path.join(root, 'js/note-templates.js'));
const C = global.CONTENT;

// 23 Dec 2026: + Unit Board / + Patient Log may touch the existing board (IndexedDB) and log stores, only on an explicit tap.
function notesUiOutsideAddHelpers(s) {
  const a = s.indexOf('  // ---------- add a note built in the composer');
  const b = s.indexOf('  function onClick(ev) {', a);
  return a < 0 || b < 0 ? s : s.slice(0, a) + s.slice(b);
}
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

const BAD = /\b(ANT|LND|PP|SYS|GYN|GYNB|FD)-[A-Z0-9]+\b|\bRT-[A-Z0-9]|\bNT-[A-Z]|from card|from flow|Most consistent with|Also consider|Write the diagnosis|Bottom line|pearl|☐|\bCODES\b|Generated on-device/i;
const CASES = [
  '32 yo G2P1 at 36w2d, BP 165/115, headache', '30 yo G1P0 at 38w, BP 150/95', 'chronic htn at 34w BP 150/96',
  '28 yo G3P2 at 38w4d, term SROM, not in labor', '26 yo G1P0 at 31w, PPROM', '25 yo G2P1 at 41w for induction',
  'PPH after SVD, QBL 1200', '30 yo G2P2 2 hours postpartum after vaginal delivery, QBL 800 mL, boggy uterus',
  '24 yo G1P0 at 33w with contractions, cervix 3 cm', '28 yo G2P2 2 weeks postpartum with left calf swelling and pain',
  '26 yo at 6 weeks, positive hCG, RLQ pelvic pain and spotting, no IUP on ultrasound',
  '29 yo G2P1 at 39 weeks in active labor 6 cm, temp 38.4 C, HR 112', '24 yo G1P0 at 40 weeks in labor, recurrent late decels, minimal variability, Cat II',
  'shoulder dystocia', '34 yo G3P2 at 39w TOLAC', 'eclampsia seizure at 36w', 'shortness of breath and chest pain postpartum',
  'adnexal torsion RLQ pain', 'heavy vaginal bleeding GYN', 'vaginal discharge', 'molar pregnancy', 'hyperemesis', 'trauma MVC at 30w',
  'GBS positive in labor', 'placenta accreta', 'cord prolapse', 'pyelonephritis at 24w', 'syphilis at delivery', 'uterine rupture',
  'maternal cardiac arrest', 'AFE', 'anemia postpartum', 'diabetes in labor', 'cerclage', 'vasa previa', 'methamphetamine use in pregnancy',
  'PID', 'IUD missing strings', 'post hysterectomy fever', '29 yo G1P0 at 39w0d in active labor', '22 yo G1P0 at 32 weeks with leaking fluid since this morning'
];

test('clean A&P: no card IDs, ranking wording, card labels, teaching text, codes or footer across cases', () => {
  for (const q of CASES) {
    const r = E.triage(q, C, CODE_TABLES, CODE_VALIDATION);
    const ap = AP.build(r, { hpi: q }, null, C);
    const m = BAD.exec(ap.text);
    assert.equal(m, null, q + ' -> ' + (m && m[0]));
    assert.match(ap.text, /^ASSESSMENT AND PLAN\n\nASSESSMENT\n/);
    assert.match(ap.text, /\nPLAN\n- /);
  }
});

test('clean A&P: every content card yields clean text when it is the top match', () => {
  for (const it of C.items) {
    const top = { id: it.id, card: it.kind === 'card' ? it : C.items.find(x => x.id === it.card), diagram: it.kind === 'diagram' ? it : undefined };
    const ap = AP.build({ top, facts: { gaWeeks: 36, gaDays: 0 }, alternates: [] }, { age: '30', gp: '2/1', ga: '36w0d', hpi: 'test complaint' }, null, C);
    assert.equal(BAD.exec(ap.text), null, it.id);
    assert.ok(/- \[Plan: ___\]/.test(ap.text) || ap.mapped, it.id + ' fallback or mapped');
  }
});

test('clean A&P: screenshot case reads as a clinical A&P with severe-feature plan', () => {
  const q = '32 yo G2P1 at 36w2d, BP 165/115, headache';
  const r = E.triage(q, C, CODE_TABLES, CODE_VALIDATION);
  const t = AP.build(r, { hpi: q }, null, C).text;
  assert.match(t, /32 yo G2P1 at 36w2d with BP 165\/115, headache\./);
  assert.match(t, /Preeclampsia with severe features\./);
  assert.match(t, /magnesium sulfate for seizure prophylaxis/);
  assert.equal((t.match(/36w2d/g) || []).length, 1, 'GA not duplicated');
});

test('clean A&P: gestational-age variants for PROM (term vs preterm) and no-severe-feature hypertension', () => {
  const a = q => AP.build(E.triage(q, C, CODE_TABLES, CODE_VALIDATION), { hpi: q }, null, C).text;
  assert.match(a('26 yo G1P0 at 31w, PPROM'), /Latency antibiotics/);
  assert.doesNotMatch(a('28 yo G3P2 at 38w4d, term SROM, not in labor'), /Latency antibiotics/);
  assert.match(a('28 yo G3P2 at 38w4d, term SROM, not in labor'), /induction of labor/i);
  assert.doesNotMatch(a('30 yo G1P0 at 38w, BP 150/95'), /magnesium/i);
});

test('clean A&P: no duplicated demographics when HPI repeats them; structured log fields used', () => {
  const r = E.triage('32 yo G2P1 at 36w2d, BP 165/115, headache', C, CODE_TABLES, CODE_VALIDATION);
  const t = AP.build(r, { age: '32', gp: '2/1', ga: '36w2d', hpi: '32 yo G2P1 at 36w2d, BP 165/115, headache' }, null, C).text;
  assert.equal((t.match(/32 yo/g) || []).length, 1);
  assert.equal((t.match(/G2P1/g) || []).length, 1);
});

test('clean A&P: unmapped / no match gives clean fallback with [Plan: ___]', () => {
  const q = '29 yo G1P0 at 39w0d in active labor';
  const t = AP.build(E.triage(q, C, CODE_TABLES, CODE_VALIDATION), { hpi: q }, null, C).text;
  assert.match(t, /- \[Plan: ___\]/);
});

test('saved Plan excerpt comes from the clean plan', () => {
  const q = '32 yo G2P1 at 36w2d, BP 165/115, headache';
  const t = AP.build(E.triage(q, C, CODE_TABLES, CODE_VALIDATION), { hpi: q }, null, C).text;
  const p = SL.summarizePlan(t);
  assert.ok(p.length > 0 && p.length <= 240);
  assert.equal(BAD.exec(p), null);
  assert.match(rd('js/app.js'), /lg-apentry'\)\.value = \$\('lg-ap'\)\.value/);
});

const EXPECTED = {
  hp: ['Admission H&P — Active Labor', 'Admission H&P — Induction of Labor', 'Admission H&P — Preeclampsia', 'Admission H&P — Scheduled Cesarean', 'Admission H&P — Term SROM', 'Admission H&P — Preterm Labor / PPROM'],
  progress: ['Labor Progress Note', 'Postpartum Progress Note — Vaginal Delivery', 'Postpartum Progress Note — Cesarean Delivery'],
  delivery: ['SVD Delivery Note', 'Kiwi Vacuum Extraction Delivery Note', 'SVD Delivery Note with 3rd-Degree Laceration', 'SVD Delivery Note with 4th-Degree Laceration', 'VBAC Delivery Note', 'Shoulder Dystocia Delivery Note', 'Forceps-Assisted Vaginal Delivery Note'],
  op: ['Primary / Repeat Cesarean Operative Note', 'Cesarean Hysterectomy', 'Suction Dilation & Curettage', 'Postpartum Retained Products D&C', 'Laparoscopy for Ectopic Pregnancy', 'Vaginal Hysterectomy', 'Abdominal Hysterectomy', 'Laparoscopy for Adnexal Torsion', 'Laparotomy for Adnexal Torsion', 'Laparoscopy for Oophorectomy', 'Bakri Balloon Tamponade', 'JADA System']
};

test('templates: all 28 present in the four categories (6 / 3 / 7 / 12)', () => {
  assert.equal(NT.items.length, 28);
  for (const [cat, titles] of Object.entries(EXPECTED)) assert.deepEqual(NT.items.filter(t => t.cat === cat).map(t => t.title).sort(), titles.slice().sort(), cat);
  assert.equal(new Set(NT.items.map(t => t.id)).size, 28);
});

test('templates: each has one A&P slot, parses cleanly, and has no card IDs', () => {
  for (const t of NT.items) {
    assert.equal(t.items.filter(i => i.t === 'ap').length, 1, t.id);
    assert.ok(t.items.filter(i => i.t === 'f').length >= 5, t.id + ' has fields');
    const blank = NT.blankText(t);
    assert.ok(blank.startsWith(t.heading), t.id);
    assert.ok(blank.endsWith(NT.FOOTER), t.id + ' footer');
    assert.equal(/\b(ANT|LND|PP|SYS|GYN|GYNB|FD)-\d+/.test(blank), false, t.id);
    assert.equal((blank.match(/ASSESSMENT AND PLAN/g) || []).length, 1, t.id + ' single A&P heading');
  }
});

test('templates: nothing pre-filled — every variable is a blank or pick-list; pick-lists start unselected; no asserted counts, complications or normal findings', () => {
  for (const t of NT.items) for (const it of t.items) {
    if (it.t !== 'f') continue;
    if (it.label === 'Classification' && t.id === 'NT-DN-4TH') continue; // 4th-degree is defined by anal mucosa involvement
    if (it.label === 'Procedure' || it.label === 'Device: Kiwi vacuum Cup placement') continue; // procedure name is fixed by the template
    if (it.label === 'Vacuum or forceps') { assert.equal(t.id, 'NT-DN-SVD'); assert.ok(it.segs.some(s => s.blank || s.pick), 'M5: SVD vacuum/forceps line is a fill-in'); }
    assert.ok(it.segs.some(s => s.blank || s.pick), t.id + ' / ' + it.label + ' has a fill-in');
    for (const sg of it.segs) if (sg.pick) assert.ok(sg.pick.length >= 2, t.id + ' pick-list has choices');
  }
  const ui = rd('js/notes-ui.js');
  assert.match(ui, /<option value="">—<\/option>/, 'pick-lists start on an empty choice');
  const all = NT.items.map(t => t.lines.join('\n')).join('\n');
  assert.doesNotMatch(all, /counts correct|no complications|within normal limits|\bnormal\b/i);
  assert.doesNotMatch(all, /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/);
  assert.match(NT.FOOTER, /Edit to reflect the actual care given\. Local policy and Epic templates take precedence\./);
});

test('wiring: scripts and styles loaded on index and board; SW precaches them; board button passes no initials or room', () => {
  const ix = rd('index.html'), bd = rd('board.html'), sw = rd('sw.js');
  for (const f of ['js/ap-clinical.js', 'js/note-templates.js', 'js/notes-ui.js', 'css/notes.css']) { assert.ok(ix.includes(f), 'index ' + f); assert.ok(sw.includes('./' + f), 'sw ' + f); }
  for (const f of ['js/content.js', 'js/engine.js', 'js/ap-clinical.js', 'js/note-templates.js', 'js/notes-ui.js', 'css/notes.css']) assert.ok(bd.includes(f), 'board ' + f);
  assert.match(ix, /id="clin-ap-box"/); assert.match(ix, /id="clin-ap-note"/); assert.match(ix, /id="lg-ap-note"/);
  assert.match(ix, /data-notes-launch>Note templates/);
  const lb = rd('js/ld-board.js');
  const call = /window\.NotesUI\.openList\((\{[^}]*\}|notesContextFor\(p\))\)/.exec(lb);
  assert.ok(call, 'board opens composer'); assert.doesNotMatch(call[1], /initials|room/i);
  assert.match(bd, /data-notes-launch>Note templates/);
});

test('privacy: composer and A&P modules never write storage, cookies, or URL; cleared on pagehide', () => {
  for (const f of ['js/notes-ui.js', 'js/note-templates.js', 'js/ap-clinical.js']) {
    const s = f === 'js/notes-ui.js' ? notesUiOutsideAddHelpers(rd(f)) : rd(f);
    assert.doesNotMatch(s, /localStorage\s*\.|sessionStorage\s*\.|indexedDB\s*\.|document\.cookie\s*=|history\.(push|replace)State|location\.(hash|search)\s*=|fetch\(|XMLHttpRequest/, f);
  }
  assert.match(rd('js/notes-ui.js'), /pagehide/);
  assert.match(rd('js/notes-ui.js'), /PrivacyGuard/);
});

test('negated PPH ("no PPH") is not written as a postpartum hemorrhage assessment; real PPH still is', () => {
  const ap = q => { const r = E.triage(q, C); return AP.build(r, { hpi: q }, null, C).text; };
  for (const q of ['G4P4 postpartum, VBAC; 2nd-degree lac repaired; EBL 500, no PPH', 'G2P1 postpartum, no postpartum hemorrhage', 'G2P2 postpartum, PPH: no']) {
    const t = ap(q); assert.doesNotMatch(t, /^Postpartum hemorrhage\.$/m, q); assert.doesNotMatch(t, BAD, q);
  }
  for (const q of ['G1P1 postpartum PPH EBL 1500', 'G1P1 postpartum, no PPH, then PPH EBL 1200']) assert.match(ap(q), /^Postpartum hemorrhage\.$/m, q);
});

test('composer privacy: titled clinician names ("Dr. Smith") are scrubbed; unassigned board cards get A&P / Note', () => {
  assert.match(rd('js/notes-ui.js'), /Dr\|Doctor/);
  assert.match(rd('js/ld-board.js'), /data-ap-note-un=/);
});
