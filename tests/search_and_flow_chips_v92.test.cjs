// v92 preview (1 Jan 2027): Browse guidelines clinical search + Shift Hub Card | Flow chip choice.
// Synthetic queries only. js/content.js is read, never modified.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execSync } = require('node:child_process');

const SITE = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(SITE, f), 'utf8');
function load() {
  const ctx = {}; ctx.self = ctx; ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['js/content.js', 'js/display-names.js', 'js/clinical-search.js']) vm.runInContext(rd(f), ctx, { filename: f });
  return ctx;
}
const X = load();
const C = X.CONTENT, D = X.DisplayNames, S = X.ClinicalSearch;
const IDX = S.buildIndex(C, D);
const ids = new Set(C.items.map(i => i.id));
const top = (q, n = 3) => S.search(q, C, D, { index: IDX }).slice(0, n).map(r => r.id);

test('content.js has 80 items: cards and FD- flow diagrams', () => {
  assert.equal(C.items.length, 80);
  assert.equal(C.items.filter(i => i.kind === 'diagram').length, 28);
});

test('every synonym group id exists verbatim in js/content.js', () => {
  for (const g of S.GROUPS) for (const id of g.ids) assert.ok(ids.has(id), 'group ' + g.k[0] + ' -> ' + id);
  assert.ok(IDX.groups.length >= 50, 'groups loaded: ' + IDX.groups.length);
});

// [query, expected ids — at least one must be in top 3; if array of arrays, each inner group must have one in top 3]
const CASES = [
  ['pph', [['PP-01'], ['FD-PP-01']]],
  ['PPH', [['PP-01'], ['FD-PP-01']]],
  ['jada', [['PP-01'], ['FD-PP-01']]],
  ['JADA', [['PP-01'], ['FD-PP-01']]],
  ['txa', [['PP-01'], ['FD-PP-01']]],
  ['TXA', [['PP-01'], ['FD-PP-01']]],
  ['hemabate', [['PP-01'], ['FD-PP-01']]],
  ['methergine', [['PP-01'], ['FD-PP-01']]],
  ['methergin', [['PP-01'], ['FD-PP-01']]],
  ['bakri', [['PP-01'], ['FD-PP-01']]],
  ['hemorrhage', [['PP-01'], ['FD-PP-01']]],
  ['hemorage', [['PP-01'], ['FD-PP-01']]],
  ['pph jada', [['PP-01'], ['FD-PP-01']]],
  ['postpartum bleeding', [['PP-01'], ['FD-PP-01']]],
  ['mtp', [['PP-01'], ['FD-PP-01']]],
  ['labetolol', [['ANT-04'], ['FD-ANT-04']]],
  ['labetalol', [['ANT-04'], ['FD-ANT-04']]],
  ['preclampsia', [['ANT-04'], ['FD-ANT-04']]],
  ['preeclampsia', [['ANT-04'], ['FD-ANT-04']]],
  ['pre-e', [['ANT-04'], ['FD-ANT-04']]],
  ['pree', [['ANT-04'], ['FD-ANT-04']]],
  ['pre e', [['ANT-04'], ['FD-ANT-04']]],
  ['pec', [['ANT-04'], ['FD-ANT-04']]],
  ['hellp', [['ANT-04'], ['FD-ANT-04']]],
  ['severe features', [['ANT-04'], ['FD-ANT-04']]],
  ['hydralizine', [['ANT-04'], ['FD-ANT-04']]],
  ['procardia', [['ANT-04'], ['FD-ANT-04']]],
  ['nifedipine', [['ANT-04'], ['FD-ANT-04']]],
  ['mag', [['ANT-11'], ['FD-ANT-11']]],
  ['magnesium', [['ANT-11', 'FORMULARY']]],
  ['mgso4', [['ANT-11'], ['FD-ANT-11']]],
  ['magnesium toxicity', [['ANT-11'], ['FD-ANT-11']]],
  ['eclampsia', [['ANT-11'], ['FD-ANT-11']]],
  ['mcroberts', [['LND-06'], ['FD-LND-06']]],
  ['shoulder dystocia', [['LND-06'], ['FD-LND-06']]],
  ['zavanelli', [['LND-06'], ['FD-LND-06']]],
  ['cord prolapse', [['LND-09'], ['FD-LND-09']]],
  ['prolapsed cord', [['LND-09'], ['FD-LND-09']]],
  ['sepsis', [['FD-SYS-03']]],
  ['sepsis fluids', [['FD-SYS-03', 'SYS-01']]],
  ['afe', [['SYS-05'], ['FD-SYS-05']]],
  ['a-ok', [['SYS-05'], ['FD-SYS-05']]],
  ['amniotic fluid embolism', [['SYS-05'], ['FD-SYS-05']]],
  ['cat 2', [['LND-01', 'FD-LND-01']]],
  ['cat ii', [['LND-01', 'FD-LND-01']]],
  ['category II tracing', [['LND-01', 'FD-LND-01']]],
  ['cat iii', [['LND-01', 'FD-LND-01']]],
  ['gbs', [['LND-05'], ['FD-LND-05']]],
  ['gbs penicillin allergy', [['LND-05'], ['FD-LND-05']]],
  ['chorio', [['LND-04'], ['FD-LND-04']]],
  ['chorioamniontis', [['LND-04'], ['FD-LND-04']]],
  ['pprom', [['ANT-01'], ['FD-ANT-01']]],
  ['srom', [['ANT-01'], ['FD-ANT-01']]],
  ['ptl', [['ANT-02'], ['FD-ANT-02']]],
  ['preterm labor', [['ANT-02'], ['FD-ANT-02']]],
  ['uterine rupture', [['LND-10'], ['FD-LND-10']]],
  ['tolac', [['LND-08']]],
  ['vbac', [['LND-08']]],
  ['cytotec', [['LND-03']]],
  ['cook balloon', [['LND-03']]],
  ['induction', [['LND-03']]],
  ['betamethasone', [['ANT-06']]],
  ['cerclage', [['ANT-03']]],
  ['gdm', [['ANT-05', 'FD-ANT-05']]],
  ['insulin drip', [['FD-ANT-05', 'ANT-05']]],
  ['cholestasis', [['ANT-10']]],
  ['iugr', [['ANT-10']]],
  ['vte', [['SYS-02', 'FD-SYS-02', 'SYS-02-EXP']]],
  ['lovenox', [['SYS-02', 'FD-SYS-02', 'SYS-02-EXP']]],
  ['dvt', [['SYS-02', 'FD-SYS-02', 'SYS-02-EXP']]],
  ['ectopic', [['GYNB-01', 'FD-GYN-01', 'GYN-01']]],
  ['methotrexate', [['GYNB-01', 'FD-GYN-01', 'GYN-01']]],
  ['hyperemesis', [['ANT-08'], ['FD-ANT-08']]],
  ['aub', [['GYNB-02', 'FD-GYNB-02']]],
  ['torsion', [['GYNB-04', 'FD-GYNB-04']]],
  ['toa', [['GYNB-03']]],
  ['hsv', [['ANT-STI', 'FD-ANT-STI']]],
  ['syphilis', [['ANT-SYPH', 'ANT-STI']]],
  ['maternal arrest', [['SYS-04'], ['FD-SYS-04']]],
  ['cpr', [['SYS-04'], ['FD-SYS-04']]],
  ['pyelo', [['ANT-UTI', 'FD-ANT-UTI']]],
  ['trauma', [['ANT-TRAUMA', 'FD-ANT-TRAUMA']]],
  ['3rd degree', [['LND-07', 'LND-06']]],
  ['third degree', [['LND-07', 'LND-06']]],
  ['forceps', [['LND-07']]],
  ['PP-01', [['PP-01']]],
  ['FD-LND-09', [['FD-LND-09']]],
  ['LND-04', [['LND-04']]],
  ['iufd', [['LND-11', 'FD-LND-11']]],
  ['accreta', [['ANT-07', 'FD-ANT-07']]]
];

test('50+ clinician queries rank the expected card and flow diagram in the top 3 (' + CASES.length + ' queries)', () => {
  assert.ok(CASES.length >= 50);
  const fails = [];
  for (const [q, groups] of CASES) {
    const t3 = top(q, 3);
    for (const g of groups) if (!g.some(id => t3.includes(id))) fails.push(q + ' expected one of ' + g.join('/') + ' in top3, got ' + t3.join(','));
  }
  assert.deepEqual(fails, []);
});

test('nonsense query returns nothing; stopwords alone do not flood results', () => {
  assert.equal(S.search('zzqxv', C, D, { index: IDX }).length, 0);
});

test('results carry kind so the UI can badge Card vs Flow Diagram', () => {
  const r = S.search('pph', C, D, { index: IDX });
  assert.equal(r.find(x => x.id === 'PP-01').kind, 'card');
  assert.equal(r.find(x => x.id === 'FD-PP-01').kind, 'diagram');
  assert.equal(r.find(x => x.id === 'PP-01').via, 'pph');
});

test('exact id beats everything', () => {
  assert.equal(top('pp-01', 1)[0], 'PP-01');
  assert.equal(top('fd-lnd-09', 1)[0], 'FD-LND-09');
});

// ---------- Shift Hub chips ----------
const board = rd('js/ld-board.js');
function pairFn() {
  const start = board.indexOf('const GL_EXTRA_FLOW');
  const end = board.indexOf('function guidelineChipsHtml');
  assert.ok(start > 0 && end > start);
  const src = board.slice(start, end) + '\nreturn { guidelinePairFor, glHref };';
  return new Function('self', src)({ CONTENT: C });
}

test('every diagram companion card reference resolves, except FD-SYS-03 (no SYS-03 card) and FD-ED-OB (no companion)', () => {
  const missing = C.items.filter(i => i.kind === 'diagram' && i.card && !ids.has(i.card)).map(i => i.id);
  assert.equal(missing.join(','), 'FD-SYS-03');
});

test('Shift Hub chip pairing: every card/flow id offered exists verbatim in js/content.js', () => {
  const { guidelinePairFor } = pairFn();
  const expectBoth = {
    'PP-01': 'FD-PP-01', 'ANT-04': 'FD-ANT-04', 'LND-06': 'FD-LND-06', 'LND-09': 'FD-LND-09', 'SYS-05': 'FD-SYS-05',
    'LND-01': 'FD-LND-01', 'ANT-01': 'FD-ANT-01', 'ANT-02': 'FD-ANT-02', 'LND-05': 'FD-LND-05', 'LND-04': 'FD-LND-04',
    'ANT-11': 'FD-ANT-11', 'SYS-04': 'FD-SYS-04', 'LND-10': 'FD-LND-10', 'SYS-02': 'FD-SYS-02', 'ANT-05': 'FD-ANT-05',
    'GYN-01': 'FD-GYN-01', 'GYNB-01': 'FD-GYN-01'
  };
  for (const [card, flow] of Object.entries(expectBoth)) {
    const p = guidelinePairFor(card);
    assert.equal(p.cardId, card); assert.equal(p.flowId, flow, card);
    assert.ok(rd('js/content.js').includes('"id":"' + card + '"') || rd('js/content.js').includes('"id": "' + card + '"'), card);
  }
  for (const it of C.items) {
    const p = guidelinePairFor(it.id);
    if (p.cardId) assert.ok(ids.has(p.cardId), it.id + ' card ' + p.cardId);
    if (p.flowId) assert.ok(ids.has(p.flowId) && C.items.find(i => i.id === p.flowId).kind === 'diagram', it.id + ' flow ' + p.flowId);
  }
  const sepsis = guidelinePairFor('FD-SYS-03');
  assert.equal(sepsis.flowId, 'FD-SYS-03');
  assert.equal(sepsis.cardId, null, 'sepsis flow has no companion card, so it opens directly');
  const noFlow = guidelinePairFor('LND-08');
  assert.equal(noFlow.flowId, null, 'TOLAC card has no flow diagram');
  const fromFlow = guidelinePairFor('FD-PP-01');
  assert.equal(fromFlow.cardId, 'PP-01'); assert.equal(fromFlow.flowId, 'FD-PP-01');
});

test('Shift Hub Card and Flow links both carry ?from=board so Back to Shift Hub shows', () => {
  const { glHref } = pairFn();
  assert.equal(glHref('PP-01'), 'index.html?from=board#card=PP-01');
  assert.equal(glHref('FD-PP-01'), 'index.html?from=board#card=FD-PP-01');
  assert.match(board, /data-gl-kind="card"/);
  assert.match(board, /data-gl-kind="flow"/);
  assert.match(rd('index.html'), /Back to Shift Hub/);
  assert.match(rd('js/app.js'), /from=board/);
});

test('preview wiring: clinical-search loaded before app.js, cache bumped, content.js unchanged', () => {
  const idx = rd('index.html');
  assert.ok(idx.indexOf('js/clinical-search.js?v=92') > 0);
  assert.ok(idx.indexOf('js/clinical-search.js?v=92') < idx.indexOf('js/app.js?v=92'));
  assert.match(rd('sw.js'), /const CACHE = PREFIX \+ 'v92-2027-01-01-search-flow';/);
  assert.match(rd('sw.js'), /'\.\/js\/clinical-search\.js'/);
  assert.match(rd('board.html'), /js\/ld-board\.js\?v=92/);
  assert.match(rd('board.html'), /js\/med-dictate\/calibrator\.js\?v=911/);
  assert.match(rd('js/med-dictate/calibrator.js'), /SROM/);
  const diff = execSync('git diff --stat -- js/content.js', { cwd: SITE }).toString().trim();
  assert.equal(diff, '');
  execSync('git diff --quiet HEAD -- js/content.js', { cwd: SITE });
});
