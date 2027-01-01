// v71 (19 Dec 2026): new ANT-VP vasa previa card (Doc, approved as written by Michael; no flow diagram for v1)
// + FD-ANT-TRAUMA diagram gap patch (Doc). Synthetic queries only.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..');
global.self = global;
require('../js/content.js');
const C = global.CONTENT, E = require('../js/engine.js'), D = require('../js/display-names.js');
const item = id => C.items.find(i => i.id === id);

test('v71: 80 items (52 cards, 28 diagrams) since LND-11, v84; ANT-VP sits right after ANT-GLP1 and before FD-ANT-SUD', () => {
  assert.equal(C.items.length, 80);
  assert.equal(C.items.filter(i => i.kind === 'card').length, 52);
  assert.equal(C.items.filter(i => i.kind === 'diagram').length, 28);
  const i = C.items.findIndex(x => x.id === 'ANT-VP');
  assert.equal(C.items[i - 1].id, 'ANT-GLP1');
  assert.equal(C.items[i + 1].id, 'FD-ANT-SUD');
  assert.equal(C.items.filter(x => x.id === 'ANT-VP').length, 1);
  assert.ok(!C.items.some(x => x.id === 'FD-ANT-VP'), 'no vasa previa flow diagram for v1');
});

test('v71: ANT-VP card carries Doc\'s approved wording verbatim', () => {
  const vp = item('ANT-VP');
  assert.equal(vp.kind, 'card');
  assert.equal(vp.title, 'Vasa previa (SMFM CS #37 + ACOG CO 831)');
  const docItem = JSON.parse(fs.readFileSync('/workspace/doc-ant-vp-2026-12-19/ANT-VP_item_2026-12-19.json', 'utf8'));
  assert.equal(vp.html, docItem.html);
  assert.equal(vp.text, docItem.text);
  for (const s of ['97.6%', '43.6%', '34+0–37+0', 'emergency cesarean', 'Apt', 'Kleihauer-Betke', 'O-negative blood', 'immediate cord clamping', 'PP-01', 'LND-01', 'ANT-10']) assert.ok(vp.text.includes(s), s);
  assert.doesNotMatch(vp.source, /_DRAFT_/);
});

test('v71: ANT-VP has a display-name row and Browse "vasa previa" finds ANT-VP', () => {
  assert.ok(D.byId['ANT-VP']);
  assert.equal(D.byId['ANT-VP'].name, 'Vasa previa');
  assert.ok(!(D.byId['ANT-10'].aliases || []).includes('vasa previa'));
  const hits = C.items.filter(i => D.browseMatch(i, 'vasa previa')).map(i => i.id);
  assert.ok(hits.includes('ANT-VP'), hits.join(','));
});

test('v71: planned and acute vasa previa queries route to ANT-VP, companions listed', () => {
  const r1 = E.triage('vasa previa', C); assert.equal(r1.top.id, 'ANT-VP'); assert.equal(r1.routeNote, undefined);
  const r2 = E.triage('vasa previa bleeding at ROM', C); assert.equal(r2.top.id, 'ANT-VP'); assert.ok(r2.alternates.some(a => a.id === 'PP-01'));
  const r3 = E.triage('vasa previa fetal bradycardia', C); assert.equal(r3.top.id, 'ANT-VP'); assert.ok(r3.alternates.some(a => a.id === 'LND-01'));
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8'), /no dedicated vasa previa card/);
});

test('v71: FD-ANT-TRAUMA text and html carry the patched trauma details', () => {
  const fd = item('FD-ANT-TRAUMA');
  for (const s of ['significant abdominal pain', 'fibrinogen &lt;200 mg/dL', 'ROM check', 'obstetric ultrasound']) assert.ok(fd.html.includes(s), 'html ' + s);
  for (const s of ['significant abdominal pain', 'fibrinogen <200 mg/dL', 'ROM check', 'obstetric ultrasound']) assert.ok(fd.text.includes(s), 'text ' + s);
  assert.match(fd.html, /ROM check on every viable-gestation trauma before discharge\. If monitored &gt;4 h, obstetric ultrasound before discharge\./);
});

test('v71: FD-ANT-TRAUMA images are Doc\'s patched files and the manifest matches', () => {
  const sha = p => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
  assert.equal(sha('assets/diagrams/ANT-TRAUMA_FLOW_2026-11-13.png'), '9fabaac373f1a2daeeacfd7b3bb15ad0b13286acbf6574b21f71c6d755e3e7d3');
  const m = JSON.parse(fs.readFileSync(path.join(root, 'assets/display-diagrams/manifest.json'), 'utf8')).find(r => r.id === 'FD-ANT-TRAUMA');
  assert.equal(m.titleBandHeight, 129);
  assert.equal(m.originalSha256, '9fabaac373f1a2daeeacfd7b3bb15ad0b13286acbf6574b21f71c6d755e3e7d3');
  assert.equal(m.bodySha256, '928a83f22be2a8cba9f8c0577a7d1ba8ddb6262fe6f9ddf845d4cae9a5df1696');
  assert.equal(crypto.createHash('md5').update(fs.readFileSync(path.join(root, 'assets/display-diagrams/FD-ANT-TRAUMA.png'))).digest('hex'), 'f50fb1b0e721c5462d03be45bdd0beb5');
});

test('v71: service worker cache is v87-2026-12-31-dictate-sitepack', () => {
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /const CACHE = PREFIX \+ 'v87-2026-12-31-dictate-sitepack';/);
});
