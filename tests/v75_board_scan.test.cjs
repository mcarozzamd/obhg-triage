// v75 prototype (21 Dec 2026): Scan / Import Board on the Unit board. Parser + PHI scrubber unit tests and
// Playwright browser checks (toolbar button, Paste / Scan photo tabs, Review & Confirm, Merge vs Replace, nothing saved before Apply).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const BI = require('../js/board-import.js');

// Unit layouts straight from the shipped site config.
const sandbox = { self: {} };
vm.createContext(sandbox);
vm.runInContext(rd('js/privacy-guard.js'), sandbox);
vm.runInContext(rd('js/ld-board-sites.js'), sandbox);
const SITES = sandbox.self.LD_BOARD_SITES;
function expand(spec) {
  if (Array.isArray(spec)) return spec.map(String);
  const m = String(spec).match(/^(\d+)-(\d+)$/); const o = [];
  for (let i = +m[1]; i <= +m[2]; i++) o.push(String(i));
  return o;
}
function unitsFor(site) {
  const s = SITES[site];
  const us = s.units || [{ id: 'ld', code: 'LD', kind: 'ld', rooms: s.rooms }];
  return us.map(u => ({ id: u.id, code: u.code, name: u.name, tab: u.tab, kind: u.kind, rooms: expand(u.rooms) }));
}
const CSM = { units: unitsFor('unit'), activeUnit: 'all', occupied: {} };
const LARGE = { units: unitsFor('large'), activeUnit: 'all', occupied: {} };
const row = (res, key) => res.rows.find(r => r.key === key);

test('v75: files, button, CSP unchanged (no external scripts), SW lists the new files', () => {
  const html = rd('board.html');
  assert.match(html, /id="boardImportBtn"[^>]*>Scan \/ Import</);
  assert.match(html, /<script src="js\/board-import\.js"><\/script>/);
  assert.match(html, /css\/board-import\.css/);
  assert.match(html, /script-src 'self' https:\/\/gc\.zgo\.at/);
  const js = rd('js/board-import.js');
  assert.doesNotMatch(js, /https?:\/\/(?!127)/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/);
  assert.match(rd('sw.js'), /'\.\/js\/board-import\.js'/);
  assert.match(rd('sw.js'), /'\.\/css\/board-import\.css'/);
  assert.match(rd('js/ld-board.js'), /importRows:/);
});

test('v75: typed tabular census (CSM 2 North + 2 South) parses rooms, initials, age, G/P, EGA, GBS, mode', () => {
  const txt = [
    'Room\tPatient\tDOB\tMRN\tAge\tGP\tEGA\tGBS\tPlan',
    '2 North (Labor & Delivery)',
    '212\tSmith, Jane\t03/14/1994\tMRN 1234567\t32 yo\tG2P1\t39w2d\tGBS neg\tIOL pit 6',
    'N214 Martinez, Ana L\tDOB 7/2/1990\t12345678\t28\tG1P0\t40+1\tGBS +\tSROM, pit',
    '216 J. Brown\t\t\t35 F\tG3P2\t38.4\tneg\tactive labor',
    '2 South',
    '2S 220\tEmily Davis\t\tFIN 998877\t30 yo\tG2P2\t39w0d\t\tPPD 1 s/p SVD',
    '268\tWILLIAMS, SARAH M\t(870) 555-1234\t\t26\tG1P1\t\t\tPOD 1 s/p C/S',
    '999\tTaylor, Morgan\t\t\t\t\t\t\tunknown room'
  ].join('\n');
  const res = BI.parseBoardText(txt, CSM);
  assert.equal(res.rows.length, 6);
  const a = row(res, 'ld:212');
  assert.deepEqual([a.initials, a.age, a.gp, a.ga, a.gbs, a.mode, a.summary], ['JS', '32', '2/1', '39w2d', 'neg', 'labor', 'IOL pit 6']);
  const b = row(res, 'ld:214');
  assert.deepEqual([b.initials, b.age, b.gp, b.ga, b.gbs], ['AM', '28', '1/0', '40w1d', 'pos']);
  const c = row(res, 'ld:216');
  assert.deepEqual([c.initials, c.age, c.gp, c.ga], ['JB', '35', '3/2', '38w4d']);
  const d = row(res, '2s:220');
  assert.deepEqual([d.initials, d.mode], ['ED', 'postpartum']);
  const e = row(res, '2s:268');
  assert.deepEqual([e.initials, e.age, e.mode], ['SW', '26', 'postpartum']);
  const f = res.rows.find(r => !r.key);
  assert.equal(f.initials, 'MT');
  assert.match(f.notes.join(' '), /not on this board; set to Unassigned/);
  assert.match(res.banner, /converted 6 full names to initials/);
  assert.match(res.banner, /stripped 5 MRNs\/DOBs/);
  assert.match(res.banner, /stripped 1 phone number/);
  const all = JSON.stringify(res.rows);
  for (const leak of ['Smith', 'Jane', 'Martinez', 'Ana', 'Brown', 'Emily', 'Davis', 'WILLIAMS', 'SARAH', 'Taylor', 'Morgan', '1234567', '12345678', '998877', '1994', '1990', '555'])
    assert.ok(!all.includes(leak), 'leak: ' + leak);
});

test('v75: name formats -> initials only (Last, First / LAST, FIRST M / First Last / J. Smith / lowercase / three names)', () => {
  const c = {};
  const n = (s, loose) => BI.namesToInitials(s, c, { loose: !!loose }).replace(/\u0001/g, '');
  assert.equal(n('Smith, Jane'), 'JS');
  assert.equal(n('SMITH, JANE M'), 'JS');
  assert.equal(n('Martinez, Ana L'), 'AM');
  assert.equal(n('Jane Smith'), 'JS');
  assert.equal(n('J. Smith'), 'JS');
  assert.equal(n('jane smith', true), 'JS');
  assert.equal(n('Mary Jane Watson G3P2'), 'MW G3P2');
  assert.equal(n('Mrs Smith'), 'S');
  // clinical phrases are not treated as names
  assert.equal(n('Repeat Cesarean POD 1'), 'Repeat Cesarean POD 1');
  assert.equal(n('PPROM latency antibiotics'), 'PPROM latency antibiotics');
  assert.equal(n('Severe Features mag'), 'Severe Features mag');
});

test('v75: MRN / FIN / DOB / dates / phone / SSN / email are stripped and counted', () => {
  const c = {};
  const out = BI.stripIdentifiers('Smith MRN: 0012345 FIN 778899 DOB 04/05/1992 1992-04-05 April 5, 1992 phone 870-555-0100 SSN 123-45-6789 a.b@example.com EDD 12/30', c);
  for (const leak of ['0012345', '778899', '1992', '04/05', '555', '123-45', 'example.com', '12/30', 'April']) assert.ok(!out.includes(leak), 'leak ' + leak + ' in ' + out);
  assert.ok((c.mrn || 0) >= 2);
  assert.ok((c.dob || 0) >= 1);
  assert.equal(c.phone, 1);
  assert.equal(c.ssn, 1);
  assert.equal(c.email, 1);
  // clinical numbers are kept
  const c2 = {};
  assert.match(BI.stripIdentifiers('5/60/-1 pit 6 EBL 350', c2), /5\/60\/-1 pit 6 EBL 350/);
});

test('v75: messy multi-line Live Text / OCR capture (?unit=large) groups one patient per room', () => {
  const txt = [
    'L&D', 'LD 4', 'Garcia, Maria', 'MRN: 4455667', 'DOB: 05/12/1991', '29 yo', 'G2P1', '39+2', 'IOL for gHTN', 'GBS neg',
    'LD-07', 'Jessica Miller', '31', 'G1P0', '40w3d', 'GBS positive', 'epidural placed',
    '15', 'Nguyen, Linh T', 'DOB 11/3/1996', 'postpartum s/p SVD',
    'Antepartum / Postpartum', 'AP/PP 12', 'Brown, Olivia', 'PPROM 31w2d', 'mag',
    '27', 'KW', '28w5d', 'PPROM latency',
    '41', 'MH', 'repeat cesarean', 'POD 1',
    '58 JC PPD 2 vaginal delivery GBS neg'
  ].join('\n');
  const res = BI.parseBoardText(txt, LARGE);
  assert.deepEqual(res.rows.map(r => r.key), ['ld:4', 'ld:7', 'ld:15', 'appp:12', 'appp:27', 'appp:41', 'appp:58']);
  assert.deepEqual(res.rows.map(r => r.initials), ['MG', 'JM', 'LN', 'OB', 'KW', 'MH', 'JC']);
  const r4 = row(res, 'ld:4');
  assert.deepEqual([r4.age, r4.gp, r4.ga, r4.gbs, r4.mode, r4.summary], ['29', '2/1', '39w2d', 'neg', 'labor', 'IOL for gHTN']);
  const r7 = row(res, 'ld:7');
  assert.deepEqual([r7.age, r7.gp, r7.ga, r7.gbs], ['31', '1/0', '40w3d', 'pos']);
  assert.equal(row(res, 'ld:15').mode, 'postpartum');
  assert.equal(row(res, 'appp:12').mode, 'antepartum');
  assert.equal(row(res, 'appp:27').mode, 'antepartum');
  assert.equal(row(res, 'appp:41').mode, 'postpartum');
  assert.equal(row(res, 'appp:58').mode, 'postpartum');
  const all = JSON.stringify(res.rows);
  for (const leak of ['Garcia', 'Maria', 'Jessica', 'Miller', 'Nguyen', 'Linh', 'Brown', 'Olivia', '4455667', '1991', '1996']) assert.ok(!all.includes(leak), 'leak ' + leak);
});

test('v75: CSM room matching - wing prefixes, sections, and bare duplicate room numbers assume 2 North with a note', () => {
  let res = BI.parseBoardText('2N 214 AA G1P0\n2S 214 BB PPD 1\nS220 CC\nN 248 DD\n2 South 226 EE', CSM);
  assert.deepEqual(res.rows.map(r => r.key), ['ld:214', '2s:214', '2s:220', 'ld:248', '2s:226']);
  res = BI.parseBoardText('2 South\n214 FF\n2 North\n214 GG', CSM);
  assert.deepEqual(res.rows.map(r => r.key), ['2s:214', 'ld:214']);
  res = BI.parseBoardText('214 HH G2P1', CSM);
  assert.equal(res.rows[0].key, 'ld:214');
  assert.match(res.rows[0].notes.join(' '), /assumed 2 North/);
  res = BI.parseBoardText('214 HH G2P1', Object.assign({}, CSM, { activeUnit: '2s' }));
  assert.equal(res.rows[0].key, '2s:214');
  // Large unit: LD 1-20 vs AP/PP 1-93
  res = BI.parseBoardText('LD 7 AA\nPP 7 BB\nAP 30 CC\n12 DD', LARGE);
  assert.deepEqual(res.rows.map(r => r.key), ['ld:7', 'appp:7', 'appp:30', 'ld:12']);
  res = BI.parseBoardText('12 DD', Object.assign({}, LARGE, { activeUnit: 'appp' }));
  assert.equal(res.rows[0].key, 'appp:12');
});

test('v75: occupied rooms on the current board are flagged; duplicate rooms in the import are flagged', () => {
  const ctx = Object.assign({}, CSM, { occupied: { 'ld:212': 'XY' } });
  const res = BI.parseBoardText('212 Smith, Jane\n212 Jones, Amy\n214 Lee, Ann', ctx);
  assert.equal(res.rows[0].occupiedBy, 'XY');
  assert.equal(res.rows[0].dup, true);
  assert.equal(res.rows[1].dup, true);
  assert.equal(res.rows[2].occupiedBy, '');
});

test('v75: Merge updates matched rooms and keeps others; Replace swaps the whole board; unassigned fallback', () => {
  const current = {
    patients: {
      'ld:212': { initials: 'XY', gp: '1/0', ga: '38w0d', indication: 'old', mode: 'labor', fields: { exam: { value: '4/50/-2', updated: 'x' } } },
      'ld:248': { initials: 'KEEP', gp: '2/1', mode: 'labor', fields: {} },
      '2s:270': { initials: 'ZZ', mode: 'postpartum', fields: {} }
    },
    unassigned: [{ initials: 'UU', mode: 'labor' }]
  };
  const res = BI.parseBoardText('212 Smith, Jane G2P1 39w2d\n214 Doe, Mary G1P0\n999 Roe, Ann G3P2', CSM);
  const ctx = { units: CSM.units, validKeys: CSM.units.flatMap(u => u.rooms.map(r => u.id + ':' + r)) };
  const merged = BI.applyRows(current, res.rows, 'merge', ctx);
  assert.equal(merged.applied, 3);
  assert.equal(merged.state.patients['ld:212'].initials, 'JS');
  assert.equal(merged.state.patients['ld:212'].gp, '2/1');
  assert.equal(merged.state.patients['ld:212'].fields.exam, undefined, 'different patient in the room: old record not carried over');
  assert.equal(merged.state.patients['ld:248'].initials, 'KEEP');
  assert.equal(merged.state.patients['2s:270'].initials, 'ZZ');
  assert.equal(merged.state.patients['ld:214'].initials, 'MD');
  assert.deepEqual(merged.state.unassigned.map(u => u.initials), ['UU', 'AR']);
  assert.equal(current.patients['ld:212'].initials, 'XY', 'input state not mutated');

  // Merge with the same initials keeps existing checklist fields
  const same = BI.parseBoardText('212 XY G1P0 6 cm pit', CSM);
  const m2 = BI.applyRows(current, same.rows, 'merge', ctx);
  assert.equal(m2.state.patients['ld:212'].fields.exam.value, '4/50/-2');

  const replaced = BI.applyRows(current, res.rows, 'replace', ctx);
  assert.deepEqual(Object.keys(replaced.state.patients).sort(), ['ld:212', 'ld:214']);
  assert.deepEqual(replaced.state.unassigned.map(u => u.initials), ['AR']);

  // Unchecked rows and rows without valid initials are skipped
  const rows2 = BI.parseBoardText('212 Smith, Jane\n214 Doe, Mary', CSM).rows;
  rows2[1].include = false;
  const m3 = BI.applyRows({ patients: {}, unassigned: [] }, rows2, 'merge', ctx);
  assert.equal(m3.applied, 1);
  assert.equal(m3.skipped, 1);
});

test('v75: browser - toolbar button, tabs, review screen, nothing saved before Apply, Merge and Replace', async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('playwright unavailable; browser check skipped'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(x => fs.existsSync(x));
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const readBoard = p => p.evaluate(() => new Promise(res => {
    const r = indexedDB.open('obhg-ld-board', 1);
    r.onsuccess = () => {
      const db = r.result; const tx = db.transaction('boards', 'readonly'); const st = tx.objectStore('boards');
      const all = st.getAll(); const keys = st.getAllKeys();
      tx.oncomplete = () => { db.close(); res(keys.result.map((k, i) => [k, all.result[i]])); };
    };
    r.onerror = () => res([]);
  }));
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    const errs = [], external = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('request', r => { if (!r.url().startsWith(base) && !/goatcounter|gc\.zgo\.at/.test(r.url())) external.push(r.url()); });
    p.on('dialog', d => d.accept());
    await p.goto(base + 'board.html', { waitUntil: 'networkidle' });
    await p.waitForSelector('#boardImportBtn');
    // seed current board: 2N 212 XY and 2N 248 KEEP via dictation is complex; use example snapshot then edit? Use the example snapshot.
    await p.click('#loadExample');
    await p.waitForTimeout(300);
    const before = JSON.stringify(await readBoard(p));
    const beforeCards = await p.evaluate(() => Object.keys(OBBoard.state().patients).sort());
    assert.ok(beforeCards.length > 0, 'example board has patients');

    await p.click('#boardImportBtn');
    await p.waitForSelector('#boardImportView:not([hidden])');
    assert.equal(await p.getAttribute('#biTabPaste', 'aria-selected'), 'true');
    await p.click('#biTabPhoto');
    assert.equal(await p.isVisible('#biPanePhoto'), true);
    assert.match(await p.textContent('#biPanePhoto .bi-badge'), /Processed 100% on this device/);
    assert.equal(await p.getAttribute('#biPhoto', 'capture'), 'environment');
    await p.click('#biUseLive');
    assert.equal(await p.getAttribute('#biTabPaste', 'aria-selected'), 'true');

    const target = beforeCards.find(k => k.startsWith('ld:')) || beforeCards[0];
    const room = target.split(':')[1];
    const txt = '2 North\n' + room + ' Smith, Jane MRN 1234567 DOB 1/2/1990 32 yo G2P1 39w2d GBS neg IOL\n' +
      '2 South\n2S 280 Doe, Mary 28 yo G1P1 PPD 1 s/p SVD\n999 Roe, Ann';
    await p.fill('#biText', txt);
    await p.click('#biParse');
    await p.waitForSelector('#biStep2:not([hidden])');
    const banner = await p.textContent('#biBanner');
    assert.match(banner, /converted 3 full names to initials/);
    assert.match(banner, /stripped 2 MRNs\/DOBs/);
    const reviewText = await p.textContent('#biRows');
    for (const leak of ['Smith', 'Jane', 'Mary', 'Doe', 'Roe', 'Ann', '1234567', '1990']) assert.ok(!reviewText.includes(leak), 'review leak ' + leak);
    assert.equal(await p.inputValue('.bi-row[data-i="0"] [data-f="initials"]'), 'JS');
    assert.equal(await p.inputValue('.bi-row[data-i="0"] [data-f="gp"]'), 'G2P1');
    assert.match(reviewText, /Room occupied by/);
    assert.equal(await p.isChecked('input[name="biApplyMode"][value="merge"]'), true);
    // Nothing written before Apply
    assert.equal(JSON.stringify(await readBoard(p)), before, 'board storage unchanged before Apply');

    // Merge
    await p.click('#biApply');
    await p.waitForSelector('#boardImportView', { state: 'hidden' });
    let st = await p.evaluate(() => OBBoard.state());
    assert.equal(st.patients[target].initials, 'JS');
    assert.equal(st.patients['2s:280'].initials, 'MD');
    assert.equal(st.patients['2s:280'].mode, 'postpartum');
    for (const k of beforeCards) if (k !== target) assert.ok(st.patients[k], 'merge keeps ' + k);
    assert.ok(st.unassigned.some(u => u.initials === 'AR'), 'unknown room goes to unassigned');
    const mergedCount = Object.keys(st.patients).length;
    assert.equal(mergedCount, beforeCards.length + (beforeCards.includes('2s:280') ? 0 : 1));

    // Replace
    await p.click('#boardImportBtn');
    await p.fill('#biText', '2 North\n248 Lee, Ann G1P0');
    await p.click('#biParse');
    await p.waitForSelector('#biStep2:not([hidden])');
    await p.check('input[name="biApplyMode"][value="replace"]');
    await p.click('#biApply');
    await p.waitForSelector('#boardImportView', { state: 'hidden' });
    st = await p.evaluate(() => OBBoard.state());
    assert.deepEqual(Object.keys(st.patients), ['ld:248']);
    assert.equal(st.patients['ld:248'].initials, 'AL');
    assert.equal(st.unassigned.length, 0);
    const stored = JSON.stringify(await readBoard(p));
    for (const leak of ['Smith', 'Jane', 'Lee', 'Ann', '1234567']) assert.ok(!stored.includes(leak), 'stored leak ' + leak);

    // Closing clears pasted text
    await p.click('#boardImportBtn');
    await p.fill('#biText', '212 XY');
    await p.click('#biClose');
    await p.click('#boardImportBtn');
    assert.equal(await p.inputValue('#biText'), '');

    // ?unit=large
    await p.goto(base + 'board.html?unit=large', { waitUntil: 'networkidle' });
    await p.click('#boardImportBtn');
    await p.fill('#biText', 'LD 7 Garcia, Maria G2P1 39+2\nAP/PP 41 Brown, Olivia POD 1');
    await p.click('#biParse');
    await p.waitForSelector('#biStep2:not([hidden])');
    assert.equal(await p.inputValue('.bi-row[data-i="0"] [data-f="key"]'), 'ld:7');
    assert.equal(await p.inputValue('.bi-row[data-i="1"] [data-f="key"]'), 'appp:41');
    assert.equal(await p.getAttribute('.bi-row[data-i="1"] [data-mode="postpartum"]', 'aria-pressed'), 'true');

    assert.deepEqual(external, [], 'no external requests');
    assert.deepEqual(errs, [], 'no page errors');
  } finally {
    await browser.close();
    srv.close();
  }
});
