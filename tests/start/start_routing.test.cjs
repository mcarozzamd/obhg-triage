// Start page + section routing (13 Nov 2026). Synthetic only; no holdout/blind files.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), {execFileSync} = require('node:child_process');
const {JSDOM, requestInterceptor, VirtualConsole} = require('jsdom');
const base = path.resolve(__dirname, '../..');
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
let server, origin;
test.before(async () => {
  server = http.createServer((req, res) => { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\//, '') || 'index.html'; const f = path.join(base, p); if (!f.startsWith(base + '/')) { res.writeHead(403).end(); return; } try { res.setHeader('Content-Type', mime[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)); } catch { res.writeHead(404).end(); } });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); origin = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => server.close());
async function open(hash = '', pre = {}) {
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e.message)); vc.on('error', e => errors.push(String(e)));
  const dom = await JSDOM.fromURL(origin + '/' + hash, {runScripts: 'dangerously', virtualConsole: vc, resources: {interceptors: [requestInterceptor(req => req.url.startsWith(origin + '/') ? undefined : new Response('', {headers: {'Content-Type': 'application/javascript'}}))]},
    beforeParse(w) { w.HTMLElement.prototype.scrollIntoView = function () {}; w.confirm = () => true; for (const [k, v] of Object.entries(pre)) w.localStorage.setItem(k, v); }});
  if (dom.window.document.readyState !== 'complete') await new Promise(r => dom.window.addEventListener('load', r, {once: true}));
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  const vis = id => { let e = $(id); while (e) { if (e.hidden) return false; e = e.parentElement; } return true; };
  return {w, d, $, vis, errors, click: id => $(id).click(), close: () => w.close()};
}
const VIEWS = ['view-start', 'view-triage', 'view-browse', 'view-log', 'view-coder'];
const only = (t, id) => { for (const v of VIEWS) assert.equal(t.vis(v), v === id, v + (v === id ? ' should be visible' : ' should be hidden')); };

test('fresh open shows only the start page with seven large choices, disclaimer and no section bar', async () => {
  const t = await open(); only(t, 'view-start'); assert.equal(t.vis('section-bar'), false);
  const tiles = [...t.d.querySelectorAll('#view-start .start-tile')];
  assert.deepEqual(tiles.map(x => x.querySelector('.st-name').textContent), ['Clinician', 'Notes & Templates', 'Browse Guidelines', 'Patient log', 'Unit board', 'Resident Mode', 'Super Coder']);
  assert.deepEqual(tiles.map(x => x.id), ['start-clinician', 'start-notes', 'start-browse', 'start-log', 'start-board', 'start-resident', 'start-coder']);
  assert.equal(t.$('start-nurse').tagName, 'A'); assert.equal(t.$('start-nurse').closest('.start-grid'), null, 'Nurse mode is a secondary link, not a tile'); assert.equal(t.$('start-notes').getAttribute('data-notes-launch'), ''); assert.equal(t.$('start-nurse').getAttribute('href'), 'nurse.html');
  assert.equal(t.$('start-board').tagName, 'A'); assert.equal(t.$('start-board').getAttribute('href'), 'board.html');
  assert.match(t.$('view-start').textContent, /Decision support only · not unit policy · not the medical record · enter no PHI\./);
  assert.equal(t.d.querySelector('.tabs, [role=tablist], .nurse-link'), null, 'old tab bar and small nurse link removed');
  assert.deepEqual(t.errors, []); t.close();
});
test('Clinician opens only the clinician triage view; HPI triage still works; Start returns', async () => {
  const t = await open(); t.click('start-clinician');
  only(t, 'view-triage'); assert.ok(t.vis('hpi-form')); assert.ok(t.vis('section-bar')); assert.equal(t.$('section-title').textContent, 'Clinician triage');
  assert.equal(t.w.location.hash, '#clinician'); assert.equal(t.vis('sec-back'), false);
  t.$('hpi').value = '22 yo G1P0 at 32 weeks with leaking fluid since this morning'; t.click('go');
  assert.ok(t.vis('result')); assert.ok(t.$('top').textContent.length > 50); assert.ok(t.$('coding').textContent.length > 0);
  t.click('go-start'); only(t, 'view-start'); assert.equal(t.w.location.hash, ''); assert.equal(t.vis('section-bar'), false);
  assert.ok(t.$('start-clinician').classList.contains('last')); assert.match(t.$('start-clinician').textContent, /Last used/);
  assert.deepEqual(t.errors, []); t.close();
});
test('Browse Guidelines: list and search; an opened card shows without the HPI form and returns to the list', async () => {
  const t = await open(); t.click('start-browse'); only(t, 'view-browse'); assert.equal(t.$('section-title').textContent, 'Browse guidelines');
  assert.match(t.$('list').textContent, /Flow diagrams/); assert.match(t.$('list').textContent, /OB cards/);
  t.$('q').value = 'magnesium'; t.$('q').dispatchEvent(new t.w.Event('input')); const btn = t.d.querySelector('#list [data-open]'); assert.ok(btn, 'search hit');
  btn.click(); only(t, 'view-triage'); assert.equal(t.vis('hpi-form'), false); assert.ok(t.vis('result')); assert.ok(t.$('top').textContent.length > 50);
  assert.ok(t.vis('sec-back')); assert.equal(t.$('sec-back').textContent, '← Back to guideline list'); assert.equal(t.w.OBHGStart.section(), 'browse');
  t.click('sec-back'); only(t, 'view-browse'); assert.equal(t.vis('sec-back'), false); assert.equal(t.$('q').value, 'magnesium', 'search kept');
  t.click('go-start'); only(t, 'view-start'); assert.deepEqual(t.errors, []); t.close();
});
test('Patient log opens the existing shift patient log (profile prompt first, then log)', async () => {
  const t = await open(); t.click('start-log'); only(t, 'view-log'); assert.equal(t.$('section-title').textContent, 'Patient log');
  assert.ok(t.vis('profile-box'), 'first use asks for the on-device provider profile'); t.close();
  const u = await open('', {shiftlog_profile: JSON.stringify({name: 'Synthetic Provider', site: 'Synthetic Site', title: 'MD', retention: 0})});
  u.click('start-log'); only(u, 'view-log'); assert.ok(u.vis('log-main')); assert.ok(u.vis('lg-add')); assert.ok(u.vis('lg-closeout'));
  assert.equal(u.$('section-title').textContent, 'Patient log'); assert.deepEqual(u.errors, []); u.close();
});
for (const [hash, view, title] of [['#clinician', 'view-triage', 'Clinician triage'], ['#browse', 'view-browse', 'Browse guidelines'], ['#log', 'view-log', 'Patient log'], ['#coder', 'view-coder', 'Super Coder']])
  test('deep link ' + hash + ' opens that section directly with a way back to Start', async () => {
    const t = await open(hash); only(t, view); assert.equal(t.$('section-title').textContent, title); assert.ok(t.vis('go-start')); assert.equal(t.$('go-start').textContent, '← Start');
    t.click('go-start'); only(t, 'view-start'); t.close();
  });
test('unknown hash falls back to the start page', async () => { const t = await open('#nope'); only(t, 'view-start'); t.close(); });
test('remembered last choice is only a badge: a fresh open still shows the start page', async () => {
  for (const last of ['log', 'nurse', 'browse', 'clinician', 'board']) {
    const t = await open('', {obhg_start_last: last}); only(t, 'view-start');
    const marked = [...t.d.querySelectorAll('.start-tile.last')].map(x => x.id); assert.deepEqual(marked, last === 'nurse' ? [] : ['start-' + last]); t.close(); // Nurse is now the secondary link, never a tile
  }
});
test('Nurse tile remembers "nurse" and nurse.html has a Start link back to index.html', async () => {
  const t = await open(); const a = t.$('start-nurse'); a.addEventListener('click', e => e.preventDefault()); a.click();
  assert.equal(t.w.localStorage.getItem('obhg_start_last'), 'nurse'); t.close();
  const html = fs.readFileSync(path.join(base, 'nurse.html'), 'utf8'); assert.match(html, /<a id="nurse-home" class="hdr-home" href="index\.html">← Start<\/a>/);
  assert.doesNotMatch(html, /data-act="lang"/, 'nurse section stays English-only');
});
test('L&D board tile remembers "board" and board.html has a Start link back to index.html', async () => {
  const t = await open(); const a = t.$('start-board'); a.addEventListener('click', e => e.preventDefault()); a.click();
  assert.equal(t.w.localStorage.getItem('obhg_start_last'), 'board'); t.close();
  const html = fs.readFileSync(path.join(base, 'board.html'), 'utf8');
  assert.match(html, /<a class="board-home" id="board-home" href="index\.html">← Start<\/a>/);
  assert.match(html, /only use encrypted, hospital-approved email or Bluetooth functions like iPhone AirDrop/);
  assert.doesNotMatch(html, /reviewed by|Michael|DRAFT/);
});
test('browser history: Back from a section returns to the start page', async () => {
  const t = await open(); t.click('start-browse'); assert.equal(t.w.location.hash, '#browse');
  t.w.history.back(); await new Promise(r => setTimeout(r, 50)); only(t, 'view-start'); t.close();
});
test('app-path diffs from live 3ae4907 stay on the known start/nurse/board/debrand allowlist', () => {
  const allowed = ['css/clocks.css', 'js/clocks.js', 'css/notes.css', 'js/ap-clinical.js', 'js/note-templates.js', 'js/note-samples.js', 'js/notes-ui.js', 'css/board-import.css', 'js/board-import.js', 'js/epic-ocr.js', 'assets/ocr/tesseract.min.js', 'assets/ocr/worker.min.js', 'assets/ocr/tesseract-core-lstm.wasm.js', 'assets/ocr/tesseract-core-simd-lstm.wasm.js', 'assets/ocr/lang/eng.traineddata.gz', 'css/hub.css', 'js/hub.js', 'js/org-config.js', 'css/handoff.css', 'css/resident.css', 'js/handoff.js', 'js/resident.js', 'css/super-coder.css', 'js/site.js', 'js/sites-config.js', 'js/qr-share.js', 'js/privacy-guard.js', 'js/fill-empty.js', 'js/vendor/LICENSES.txt', 'js/vendor/jsQR-LICENSE.txt', 'js/vendor/jsqr.min.js', 'js/vendor/qrcode-generator.min.js', 'assets/diagrams/ANT-01_PROM_PPROM_FLOW_2026-10-25.png', 'assets/diagrams/ANT-02_PRETERM_LABOR_FLOW_2026-10-25.png', 'assets/diagrams/ANT-04_SEVERE_BP_FLOW_2026-10-25.png', 'assets/diagrams/ANT-07_ACCRETA_FLOW_2026-10-25.png', 'assets/diagrams/ANT-08_NVP_HYPEREMESIS_FLOW_2026-10-25.png', 'assets/diagrams/ANT-11_ECLAMPSIA_FLOW_2026-10-31.png', 'assets/diagrams/ANT-STI_FLOW_2026-11-13.png', 'assets/diagrams/ANT-SUD_FLOW_2026-11-15.png', 'assets/diagrams/ANT-TRAUMA_FLOW_2026-11-13.png', 'assets/diagrams/ANT-UTI_FLOW_2026-11-13.png', 'assets/diagrams/DM_INTRAPARTUM_FLOW_2026-11-11.png', 'assets/diagrams/ED_TO_OB_PATHWAY_DECISION_TREE_2026-10-25.png', 'assets/diagrams/GYN-01_ECTOPIC_PUL_FLOW_2026-10-26.png', 'assets/diagrams/GYN-02_ACUTE_AUB_FLOW_2026-10-25.png', 'assets/diagrams/GYN-04_ADNEXAL_TORSION_MASS_FLOW_2026-10-25.png', 'assets/diagrams/LND-01_CAT_II_FHR_FLOW_2026-10-25.png', 'assets/diagrams/LND-02_LABOR_ARREST_FLOW_2026-10-25.png', 'assets/diagrams/LND-04_IAI_FLOW_2026-10-25.png', 'assets/diagrams/LND-05_GBS_IAP_FLOW_2026-10-25.png', 'assets/diagrams/LND-06_SHOULDER_DYSTOCIA_FLOW_2026-10-25.png', 'assets/diagrams/LND-09_CORD_PROLAPSE_FLOW_2026-10-31.png', 'assets/diagrams/LND-10_UTERINE_RUPTURE_FLOW_2026-10-31.png', 'assets/diagrams/LND-11_NONVIABLE_LABOR_IUFD_FLOW_2026-12-29.png', 'assets/diagrams/PP-01_PPH_FLOW_2026-10-25.png', 'assets/diagrams/SYS-02_VTE_POSTPARTUM_DECISION_TREE_FINAL_2026-10-01.png', 'assets/diagrams/SYS-02_VTE_POSTPARTUM_DECISION_TREE_2026-11-20.png', 'assets/diagrams/SYS-03_MATERNAL_SEPSIS_FLOW_2026-10-25.png', 'assets/diagrams/SYS-04_MATERNAL_ARREST_FLOW_2026-10-31.png', 'assets/diagrams/SYS-05_AFE_FLOW_2026-10-31.png', 'assets/display-diagrams/FD-ANT-01.png', 'assets/display-diagrams/FD-ANT-02.png', 'assets/display-diagrams/FD-ANT-04.png', 'assets/display-diagrams/FD-ANT-05.png', 'assets/display-diagrams/FD-ANT-07.png', 'assets/display-diagrams/FD-ANT-08.png', 'assets/display-diagrams/FD-ANT-11.png', 'assets/display-diagrams/FD-ANT-STI.png', 'assets/display-diagrams/FD-ANT-SUD.png', 'assets/display-diagrams/FD-ANT-TRAUMA.png', 'assets/display-diagrams/FD-ANT-UTI.png', 'assets/display-diagrams/FD-ED-OB.png', 'assets/display-diagrams/FD-GYN-01.png', 'assets/display-diagrams/FD-GYNB-02.png', 'assets/display-diagrams/FD-GYNB-04.png', 'assets/display-diagrams/FD-LND-01.png', 'assets/display-diagrams/FD-LND-02.png', 'assets/display-diagrams/FD-LND-04.png', 'assets/display-diagrams/FD-LND-05.png', 'assets/display-diagrams/FD-LND-06.png', 'assets/display-diagrams/FD-LND-09.png', 'assets/display-diagrams/FD-LND-10.png', 'assets/display-diagrams/FD-LND-11.png', 'assets/display-diagrams/FD-PP-01.png', 'assets/display-diagrams/FD-SYS-02.png', 'assets/display-diagrams/FD-SYS-03.png', 'assets/display-diagrams/FD-SYS-04.png', 'assets/display-diagrams/FD-SYS-05.png', 'assets/display-diagrams/manifest.json', 'assets/icons/icon-180.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'board.html', 'css/app.css', 'css/ld-board.css', 'css/nurse.css', 'index.html', 'js/app.js', 'js/ask.js', 'js/content.js', 'js/display-names.js', 'js/dm-intrapartum.js', 'js/engine.js', 'js/engine.js.bak-batch2-2026-10-18', 'js/flow-cues.js', 'js/flowplans.js', 'js/ld-board-sites.js', 'js/ld-board.js', 'js/nurse-cards.js', 'js/nurse-engine.js', 'js/nurse-flow.js', 'js/nurse-protocols.js', 'js/nurse-red-flags.js', 'js/nurse-safety-vocabulary.js', 'js/nurse-ui.js', 'js/review.js', 'js/routine_codes.js', 'js/shiftlog.js', 'manifest.webmanifest', 'nurse.html', 'sw.js'];
  const changed = execFileSync('git', ['diff', '--name-only', '3ae4907', '--', 'js', 'css', 'codes', 'assets', 'index.html', 'nurse.html', 'board.html', 'sw.js', 'manifest.webmanifest'], {cwd: base, encoding: 'utf8'}).split('\n').filter(Boolean)
    .concat(execFileSync('git', ['ls-files', '--others', '--exclude-standard', 'js', 'css', 'codes', 'assets', 'board.html'], {cwd: base, encoding: 'utf8'}).split('\n').filter(Boolean));
  assert.deepEqual(changed.sort(), allowed.slice().sort());
  const sw = fs.readFileSync(path.join(base, 'sw.js'), 'utf8'); assert.match(sw, /const CACHE = PREFIX \+ 'v87-2026-12-31-dictate-sitepack';/);
  const nurseDiff = execFileSync('git', ['diff', '3ae4907', '--', 'nurse.html'], {cwd: base, encoding: 'utf8'}); const nurseLines = (nurseDiff.match(/^[+-](?![+-]).*$/gm) || []); assert.equal(nurseLines.length, 9, 'nurse.html: the header line gains the Start link; plus the suggest-a-card line and the ask.js script (15 Nov 2026); plus the GoatCounter script tag and its CSP allowances (v65, 15 Dec 2026); plus the hub.css link and org-config.js brand script (v72, 19 Dec 2026)'); assert.ok(nurseLines.some(l => /nurse-suggest/.test(l)) && nurseLines.some(l => /js\/ask\.js/.test(l)));
});
test('every clinical view element from 3ae4907 is still in index.html (only the tab bar and small nurse link were replaced)', () => {
  const ids = h => new Set([...h.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const old = ids(execFileSync('git', ['show', '3ae4907:index.html'], {cwd: base, encoding: 'utf8'})), now = ids(fs.readFileSync(path.join(base, 'index.html'), 'utf8'));
  const missing = [...old].filter(i => !now.has(i)); assert.deepEqual(missing, ['tab-triage', 'tab-browse', 'tab-log']);
});
