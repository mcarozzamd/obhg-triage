// Sample templates (23 Dec 2026): 28 generic filled samples in js/note-samples.js; note-templates.js unchanged. Test site only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const NT = require(path.join(root, 'js/note-templates.js'));
const NS = require(path.join(root, 'js/note-samples.js'));
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

test('all 28 templates have a sample, matching ids', () => {
  assert.equal(NT.items.length, 28);
  assert.equal(NS.items.length, 28);
  assert.deepEqual(NS.items.map(s => s.id).sort(), NT.items.map(t => t.id).sort());
});
test('samples are completely filled: no [ ] blanks, pick-lists, or {{AP}} slots', () => {
  for (const s of NS.items) {
    assert.doesNotMatch(s.text, /\[|\]|\{\{/, s.id);
    assert.doesNotMatch(s.text, /___|×_/, s.id);
    assert.ok(s.text.length > 600, s.id + ' too short');
  }
});
test('samples carry no card IDs, study prose, Paxlovid/remdesivir, or PHI (dates, MRN, room numbers, initials)', () => {
  for (const s of NS.items) {
    assert.doesNotMatch(s.text, /\b(ANT|LND|PP|SYS|GYN|GYNB|FD)-[A-Z0-9]+\b|Most consistent with|Also consider/, s.id);
    assert.doesNotMatch(s.text, /paxlovid|nirmatrelvir|remdesivir/i, s.id);
    assert.doesNotMatch(s.text, /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\bMRN\b|\broom\s*#?\s*\d|\bLDR\s*\d/i, s.id);
    assert.doesNotMatch(s.text, /\b(?:Dr|Doctor)\.?\s+[A-Z]/, s.id);
    assert.doesNotMatch(s.text, /^(?:Patient:\s*)?[A-Z]{2,3}\s+\d{1,2}\s*yo/m, s.id + ' leading initials');
  }
});
test('samples include every labeled line of their blank template', () => {
  for (const t of NT.items) {
    const s = NS.byId(t.id);
    const miss = t.items.filter(it => it.t === 'f' && it.label).map(it => it.label).filter(l => !s.text.includes(l.split(' (')[0]));
    assert.deepEqual(miss, [], t.id);
  }
});
test('samples follow Doc-verified clinical content', () => {
  const g = id => NS.byId(id).text;
  const cs = g('NT-OP-CS');
  for (const re of [/CESAREAN DECISION/, /Dating criteria/, /Labor onset/, /Rupture of membranes: .* Oxytocin started/, /Dilation at decision/, /Arrest criteria met/, /Second stage duration/, /Operative vaginal delivery considered/, /Fetal heart rate \/ resuscitation/, /Decision criterion/, /Estimated blood loss: \d+ mL\s+QBL: \d+ mL/]) assert.match(cs, re);
  const sd = g('NT-DN-SD');
  for (const re of [/Time of head delivery/, /Head-to-body interval/, /Maneuvers in order \(with time of each\): .*\d\d:\d\d/, /Anesthesia called: yes/, /Cord gases: arterial pH/]) assert.match(sd, re);
  for (const id of ['NT-DN-3RD', 'NT-DN-4TH']) for (const re of [/Lighting \/ exposure: adequate/, /Antibiotics: .*single-dose cephalosporin, or clindamycin \+ gentamicin/, /Follow-up: /]) assert.match(g(id), re, id);
  for (const id of ['NT-OP-BAKRI', 'NT-OP-JADA']) for (const re of [/Uterotonics before placement/, /Tranexamic acid: 1 g IV\s+Time given/, /Blood products \/ MTP/, /fibrinogen/, /Debrief/, /Pit\+2/]) assert.match(g(id), re, id);
  for (const id of ['NT-PN-PPVD', 'NT-PN-PPCS']) for (const re of [/Rubella immunity \/ MMR/, /Tdap/, /Depression screen result/, /BP follow-up: (within 72 h of discharge|7–10 days)/, /Warning signs reviewed: yes/]) assert.match(g(id), re, id);
  assert.match(g('NT-PN-PPCS'), /≥12 h after neuraxial/);
  const pp = g('NT-HP-PTL');
  assert.match(pp, /ampicillin 2 g IV every 6 h for 48 h, then amoxicillin PO for 5 days, plus azithromycin 1 g PO once/);
  assert.match(pp, /at 34w0d/);
  assert.doesNotMatch(pp, /amoxicillin-clavulanate \d|augmentin/i);
  assert.match(g('NT-DN-SVD'), /Vacuum or forceps: none \(spontaneous\)/);
  for (const id of ['NT-DN-KIWI', 'NT-DN-FORCEPS']) assert.match(g(id), /Estimated fetal weight \(EFW\)/, id);
});
test('note-templates.js unchanged by samples; samples file loaded and cached', () => {
  assert.doesNotMatch(rd('js/note-templates.js'), /NoteSamples|sample/i);
  for (const f of ['index.html', 'board.html']) assert.match(rd(f), /<script src="js\/note-samples\.js"><\/script>/, f);
  assert.match(rd('sw.js'), /'\.\/js\/note-samples\.js'/);
  const ui = rd('js/notes-ui.js');
  assert.match(ui, /data-notes-mode="sample"/);
  assert.match(ui, /GENERIC SAMPLE|NS\.BANNER/);
  const body = ui.slice(ui.indexOf('function showSampleList'), ui.indexOf('// ---------- template editor ----------'));
  assert.doesNotMatch(body, /\bctx\b|drafted|prefillSeg/, 'sample views never read ctx or drafted');
  assert.doesNotMatch(rd('js/note-samples.js'), /localStorage|sessionStorage|indexedDB|document\.cookie/);
});
