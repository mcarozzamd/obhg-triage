// Date-aware Shift Log code helper for the 1 Jan 2027 AMA CPT maternity restructure (staged 11 Dec 2026).
// Run: TZ=America/Chicago node --test tests/shiftlog_2027_codes.test.cjs
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const { execFileSync } = require('child_process');
// Baseline = the pre-change helper as committed on main at 23e1fac (Doc's ANT-04 commit), read from git history so no stale copy is published.
const BASE_REF = process.env.SHIFTLOG_BASE_REF || '23e1fac';
const gitShow = f => execFileSync('git', ['show', BASE_REF + ':' + f], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
function ctx(dir) { const c = {}; c.self = c; c.window = c; vm.createContext(c); for (const f of ['js/content.js', 'codes/code_tables.js', 'codes/validation.js', 'js/engine.js', 'js/routine_codes.js', 'js/shiftlog.js']) vm.runInContext(dir ? fs.readFileSync(path.join(dir, f), 'utf8') : gitShow(f), c); return c; }
const NOW = ctx(root); const BASE = ctx(null);
const SL = NOW.ShiftLog, R = NOW.ROUTINE_CODES, BSL = BASE.ShiftLog, BR = BASE.ROUTINE_CODES;
const DELETED = ['59050', '59400', '59409', '59410', '59425', '59426', '59430', '59510', '59514', '59515', '59525', '59610', '59612', '59614', '59618', '59620', '59622'];
const VERIFIED_2027 = ['59080', '59081', '59082', '59083', '59431', '59432', '59433', '59434', '59502', '59503', '59504', '59623'];
const plain = x => JSON.parse(JSON.stringify(x));
const delIn = s => DELETED.filter(d => new RegExp('(^|[^0-9])' + d + '([^0-9]|$)').test(String(s)));

// Every routine set x every option combination.
const combos = [];
for (const set of R.sets) for (const delivered of [false, true]) for (const obs of ['', 'same', 'multi']) for (const patient of ['NEW', 'EST']) for (const surgeon of [false, true]) combos.push({ id: set.id, delivered, obs, patient, surgeon });
const fill = (sl, r, c, dos, fl) => plain(sl.routineFill(r, c.id, fl || { ga: '39w1d', hpi: '' }, Object.assign({ delivered: c.delivered, patient: c.patient, obs: c.obs, surgeon: c.surgeon }, dos === undefined ? {} : { dos })));

test('timezone is America/Chicago for boundary checks', () => { assert.equal(new Date(2027, 0, 1).getTimezoneOffset(), 360); });

test('DOS on/before 2026-12-31: every routine suggestion is identical to the pre-change helper (360 combinations)', () => {
  assert.equal(combos.length, 360);
  for (const dos of [undefined, '2026-12-31', '2026-12-31T23:59:59', new Date(2026, 11, 31, 23, 59, 59, 999), '2026-06-15', '2025-01-01'])
    for (const c of combos) for (const fl of [{ ga: '39w1d', hpi: '' }, { ga: '30w2d', hpi: 'leaking fluid' }, { ga: '', hpi: '' }])
      assert.deepEqual(fill(SL, R, c, dos, fl), fill(BSL, BR, c, undefined, fl), JSON.stringify({ c, dos: String(dos), fl }));
});

test('DOS on/after 2027-01-01: no deleted maternity CPT code appears in CPT field, alternates, or notes', () => {
  for (const dos of ['2027-01-01', '2027-01-01T00:00:00', new Date(2027, 0, 1, 0, 0, 0), '2027-03-10', '2028-01-01'])
    for (const c of combos) {
      const rf = fill(SL, R, c, dos);
      assert.deepEqual(delIn(rf.cpt), [], 'cpt ' + JSON.stringify({ c, rf: rf.cpt }));
      for (const a of rf.alts) if (a.kind === 'CPT') assert.deepEqual(delIn(a.code), [], 'alt ' + a.code);
      for (const n of rf.notes) assert.deepEqual(delIn(n), [], 'note ' + n);
      assert.equal(rf.maternity2027, true);
    }
});

test('midnight boundary: 2026-12-31 23:59:59 local = 2026 codes; 2027-01-01 00:00:00 local = 2027 codes', () => {
  const c = { id: 'LABOR', delivered: true, obs: '', patient: 'NEW', surgeon: false };
  assert.equal(fill(SL, R, c, new Date(2026, 11, 31, 23, 59, 59, 999)).cpt, '59409, 99222 (tracking, not billed)');
  assert.equal(fill(SL, R, c, new Date(2027, 0, 1, 0, 0, 0, 0)).cpt, '59431');
  // UTC timestamps are converted to the local (CT) calendar date
  assert.equal(SL.dosYMD('2027-01-01T05:59:59.000Z'), '2026-12-31');
  assert.equal(SL.dosYMD('2027-01-01T06:00:00.000Z'), '2027-01-01');
  assert.equal(fill(SL, R, c, '2027-01-01T05:59:59.000Z').cpt, '59409, 99222 (tracking, not billed)');
  assert.equal(fill(SL, R, c, '2027-01-01T06:00:00.000Z').cpt, '59431');
  assert.equal(SL.maternity2027('2026-12-31'), false); assert.equal(SL.maternity2027('2027-01-01'), true);
});

test('overnight shift crossing midnight uses each entry\'s own calendar date, not the 08:00 shift start', () => {
  const afterMidnight = new Date(2027, 0, 1, 2, 30);
  assert.equal(SL.shiftKey(afterMidnight), '2026-12-31'); // shift started Dec 31
  assert.equal(SL.maternity2027(afterMidnight), true);    // but the entry is dated Jan 1
});

test('2027 mapping per Shift Log scenario', () => {
  const f = (id, delivered, dos) => SL.routineFill(R, id, { ga: '39w1d' }, { delivered, dos, patient: 'NEW', obs: '', surgeon: false });
  for (const id of ['IOL', 'LABOR']) {
    assert.equal(f(id, true, '2026-12-31').cpt, '59409, 99222 (tracking, not billed)');
    const a = f(id, true, '2027-01-01'); assert.equal(a.cpt, '59431');
    const alts = a.alts.filter(x => x.kind === 'CPT').map(x => x.code);
    for (const code of ['59080', '59081', '59082', '59083', '59432']) assert.ok(alts.includes(code), id + ' alt ' + code);
    assert.ok(a.notes.some(n => /Labor management 59080-59083/.test(n) && /confirm with coder/i.test(n)));
    assert.equal(f(id, false, '2027-01-01').cpt, '99222');
  }
  assert.equal(f('CS', true, '2026-12-31').cpt, '59514, 99222 (tracking, not billed)');
  const cs = f('CS', true, '2027-01-01'); assert.equal(cs.cpt, '59502 or 59503');
  assert.ok(cs.notes.some(n => /confirm with coder/i.test(n)));
  const pp26 = f('PP', false, '2026-12-31'), pp27 = f('PP', false, '2027-01-01');
  assert.ok(pp26.alts.some(a => a.code === '59430')); assert.ok(!pp27.alts.some(a => a.code === '59430'));
  assert.equal(pp27.cpt, pp26.cpt);
  assert.ok(pp27.notes.some(n => /modifier TH recommended/.test(n)));
  // unchanged scenarios keep identical CPT in 2027
  for (const id of ['RULEOUT', 'NST', 'OTHER', 'AUB', 'TORSION', 'CYST', 'EPB', 'PID', 'POSTOP', 'BART', 'GOTHER'])
    for (const delivered of [false, true]) assert.equal(f(id, delivered, '2027-01-01').cpt, f(id, delivered, '2026-12-31').cpt, id);
});

test('2027 data: deleted list matches the 17 AMA-deleted codes and every 2027 code offered is verified', () => {
  assert.deepEqual(plain(R.maternity_2027.deleted).sort(), DELETED.slice().sort());
  const allowed = new Set(VERIFIED_2027.concat(['99231', '99232', '99233']));
  for (const c of combos) { const rf = fill(SL, R, c, '2027-01-01'); const before = fill(BSL, BR, c);
    const beforeCodes = new Set((before.cpt + ' ' + before.alts.map(a => a.code).join(' ')).match(/\d{5}/g) || []);
    for (const code of (rf.cpt + ' ' + rf.alts.filter(a => a.kind === 'CPT').map(a => a.code).join(' ')).match(/\d{5}/g) || [])
      assert.ok(beforeCodes.has(code) || allowed.has(code), 'unexpected code ' + code + ' in ' + c.id);
  }
});

test('engine-based Shift Log suggestions (triage card codes) are date-aware', () => {
  const E = NOW.TriageEngine;
  const cases = [['shoulder dystocia', '59409, 59410', '59431'], ['vbac in labor', '59610-59614, 59618-59622', '59432, 59503']];
  for (const [q, pre, post] of cases) {
    const r = E.triage(q, NOW.CONTENT, NOW.CODE_TABLES, NOW.CODE_VALIDATION);
    assert.equal(SL.suggest(r, '2026-12-31').cpt, pre, q); assert.equal(SL.suggest(r).cpt === pre || SL.suggest(r, '2026-12-31').cpt === pre, true);
    assert.equal(SL.suggest(r, '2027-01-01').cpt, post, q);
    assert.deepEqual(delIn(SL.suggest(r, '2027-01-01').cpt), []);
    const ap = SL.assessPlan(r, {}, null, NOW.CONTENT, '2027-01-01').text;
    const line = (ap.split('\n').find(l => l.startsWith('CODES')) || '');
    assert.deepEqual(delIn(line.split('| CPT ')[1] || ''), [], 'AP ' + line);
  }
  // every card code table entry maps without leaving a deleted code
  for (const card of Object.values(NOW.CODE_TABLES.cards)) for (const x of card.cpt || [])
    for (const m of SL.mapEngineCpt2027(R, x.code, x.label)) assert.deepEqual(delIn(m.code), [], x.code);
});

test('Shift Log code search hides deleted maternity codes and offers 2027 codes only for 2027 dates', () => {
  const idx26 = SL.codeIndex(NOW.CODE_TABLES, NOW.CODE_VALIDATION, R, '2026-12-31');
  const idx27 = SL.codeIndex(NOW.CODE_TABLES, NOW.CODE_VALIDATION, R, '2027-01-01');
  assert.deepEqual(plain(idx26), plain(SL.codeIndex(NOW.CODE_TABLES, NOW.CODE_VALIDATION, R)));
  assert.ok(SL.codeSearch(idx26, '59409').some(x => x.code === '59409'));
  for (const d of DELETED) assert.ok(!idx27.some(x => x.kind === 'CPT' && delIn(x.code).length), 'index still has ' + d);
  assert.ok(idx27.some(x => x.code === '59431'));
});

test('app.js passes the entry/shift date to the helper; clinical content untouched', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  assert.match(app, /SL\.routineFill\(RC, id, fieldsNow\(\), rtOpts\(\)\)/);
  assert.match(app, /dos: routineDos\(\)/);
  assert.match(app, /SL\.suggest\(r, routineDos\(\)\)/);
  // Clinical content must be exactly Doc's ANT-04 commit 23e1fac (not the older pre-ANT-04 copy the staged test compared against).
  for (const f of ['js/content.js', 'codes/code_tables.js']) assert.equal(fs.readFileSync(path.join(root, f), 'utf8'), gitShow(f), f);
});
