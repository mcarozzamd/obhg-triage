const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../js/shiftlog.js');
const now=new Date('2026-12-01T14:00:00-06:00');

const board = {
  room: '248', unitCode: '2N', initials: 'mw', age: '32', gp: '2/1', ga: '39w2d',
  mode: 'labor', status: 'Watch closely', provider: 'hospitalist', notes: 'Pitocin running; epidural in'
};

test('fromBoardPatient maps room, initials, age, G/P, GA, status, provider, notes and labor disposition', () => {
  const e = S.fromBoardPatient(board);
  assert.equal(e.initials, 'MW');
  assert.equal(e.clinic, '2N 248');
  assert.equal(e.age, '32');
  assert.equal(e.gp, '2/1');
  assert.equal(e.ga, '39w2d');
  assert.equal(e.diagnosis, 'Watch closely');
  assert.equal(e.disposition, 'Admitted L&D');
  assert.equal(e.plan, 'hospitalist. Pitocin running; epidural in');
  assert.equal(S.validateEntry(e).join(' '), '');
});

test('fromBoardPatient uses mode labels when status and indication are empty', () => {
  const labor = S.fromBoardPatient({ room: '248', unitCode: '2N', initials: 'AA', mode: 'labor' });
  assert.equal(labor.diagnosis, 'Labor');
  assert.equal(labor.disposition, 'Admitted L&D');
  const ap = S.fromBoardPatient({ room: '220', unitCode: '2S', initials: 'BB', mode: 'antepartum', indication: 'PPROM' });
  assert.equal(ap.diagnosis, 'PPROM');
  assert.equal(ap.disposition, 'Admitted antepartum');
  const pp = S.fromBoardPatient({ room: '270', unitCode: '2S', initials: 'CC', mode: 'postpartum' });
  assert.equal(pp.diagnosis, 'Postpartum');
  assert.equal(pp.disposition, 'Admitted postpartum');
  assert.equal(S.validateEntry(labor).join(' '), '');
  assert.equal(S.validateEntry(ap).join(' '), '');
  assert.equal(S.validateEntry(pp).join(' '), '');
});

test('fromBoardPatient drops an unusable GA rather than failing validation', () => {
  const e = S.fromBoardPatient({ room: '248', unitCode: '2N', initials: 'DD', mode: 'labor', ga: 'term plus' });
  assert.equal(e.ga, '');
  assert.equal(S.validateEntry(e).join(' '), '');
});

test('findBoardLogMatch finds the same room+initials in today\'s shift and skips voided rows', () => {
  const st = S.Store(S.mem());
  st.add(S.fromBoardPatient(board), now);
  const sh = st.current(now);
  const hit = S.findBoardLogMatch(sh.entries, '248', 'MW', '2N');
  assert.ok(hit);
  assert.equal(hit.n, 1);
  assert.equal(S.findBoardLogMatch(sh.entries, '248', 'ZZ', '2N'), null);
  assert.equal(S.findBoardLogMatch(sh.entries, '250', 'MW', '2N'), null);
  st.void(sh.id, 1, now);
  assert.equal(S.findBoardLogMatch(st.get(sh.id).entries, '248', 'MW', '2N'), null);
});

test('adding from the board, then merging an update, amends instead of duplicating', () => {
  const st = S.Store(S.mem());
  const first = S.fromBoardPatient(board);
  st.add(first, now);
  const sh = st.current(now);
  assert.equal(sh.entries.length, 1);
  const incoming = S.fromBoardPatient({ ...board, age: '33', notes: 'Cook balloon out', ga: '39w3d' });
  const match = S.findBoardLogMatch(sh.entries, '248', 'mw', '2N');
  assert.ok(match);
  const merged = S.mergeBoardLogEntry(match, incoming);
  st.amend(sh.id, match.n, merged, now);
  const rows = st.get(sh.id).entries;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].age, '33');
  assert.equal(rows[0].ga, '39w3d');
  assert.equal(rows[0].plan, 'hospitalist. Cook balloon out');
  assert.equal(rows[0].clinic, '2N 248');
});

test('mergeBoardLogEntry keeps a custom diagnosis, ICD and CPT', () => {
  const existing = { initials: 'MW', clinic: '2N 248', diagnosis: 'PPROM latency', icd: 'O42.913', cpt: '59025', charges: 'review', card: 'RT-1', disposition: 'Admitted L&D', plan: 'old', age: '32', ga: '34w1d', gp: '2/1' };
  const incoming = S.fromBoardPatient({ room: '248', unitCode: '2N', initials: 'MW', mode: 'labor', age: '32', provider: 'hospitalist', notes: 'new note' });
  const m = S.mergeBoardLogEntry(existing, incoming);
  assert.equal(m.diagnosis, 'PPROM latency');
  assert.equal(m.icd, 'O42.913');
  assert.equal(m.cpt, '59025');
  assert.equal(m.charges, 'review');
  assert.equal(m.card, 'RT-1');
  assert.equal(m.plan, 'hospitalist. new note');
  assert.equal(m.disposition, 'Admitted L&D');
});
