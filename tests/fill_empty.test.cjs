'use strict';
// Fill empty rooms only: planner + 24-hour discharge list (js/fill-empty.js). Dummy initials only.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const FE = require('../js/fill-empty.js');
const { planFillEmpty, applyFillEmpty, pruneDischarged, recordDischarge, clearDischargedFor, initOf } = FE;

const p = (initials, updated, extra) => Object.assign({ initials, mode: 'labor', updated: updated || '2026-12-06T12:00:00.000Z', fields: {} }, extra || {});
const T0 = '2026-12-06T12:00:00.000Z';
const hoursLater = h => new Date(Date.parse(T0) + h * 3600000).toISOString();
const keysOf = b => Object.keys(b.patients).filter(k => b.patients[k]).sort();
function converge(a, b) {
  const a2 = applyFillEmpty(a, planFillEmpty(a, b)), b2 = applyFillEmpty(b, planFillEmpty(b, a));
  return [a2, b2];
}
const phoneA = { patients: { 'ld:236': p('CS'), 'ld:248': p('MW') }, unassigned: [] };
const phoneB = { patients: { '2s:270': p('KL'), 'ld:212': p('AA') }, unassigned: [] };

test('fills only empty rooms and leaves this phone\u2019s patients alone', () => {
  const plan = planFillEmpty(phoneA, phoneB);
  assert.deepEqual(plan.fill.map(f => f.key + ':' + f.initials).sort(), ['2s:270:KL', 'ld:212:AA']);
  assert.equal(plan.keep.length, 0); assert.equal(plan.conflicts.length, 0);
  assert.equal(plan.summary, '2 empty rooms will be filled, 0 filled rooms kept, 0 conflicts');
  const out = applyFillEmpty(phoneA, plan);
  assert.deepEqual(keysOf(out), ['2s:270', 'ld:212', 'ld:236', 'ld:248']);
  assert.equal(initOf(out.patients['ld:236']), 'CS');
});

test('does not mutate the inputs', () => {
  const a = JSON.parse(JSON.stringify(phoneA)), b = JSON.parse(JSON.stringify(phoneB));
  applyFillEmpty(a, planFillEmpty(a, b));
  assert.deepEqual(a, phoneA); assert.deepEqual(b, phoneB);
});

test('same initials in the same room: kept, even when the incoming copy is newer', () => {
  const local = { patients: { 'ld:236': p('CS', '2026-12-06T10:00:00.000Z') }, unassigned: [] };
  const incoming = { patients: { 'ld:236': p('CS', '2026-12-06T14:00:00.000Z', { notes: 'newer exam' }) }, unassigned: [] };
  const plan = planFillEmpty(local, incoming);
  assert.equal(plan.fill.length, 0); assert.equal(plan.keep.length, 1); assert.equal(plan.conflicts.length, 0);
  assert.equal(applyFillEmpty(local, plan).patients['ld:236'].notes, undefined);
});

test('a room filled with a different patient here: kept, flagged room-mismatch', () => {
  const local = { patients: { 'ld:240': p('AA') }, unassigned: [] };
  const plan = planFillEmpty(local, { patients: { 'ld:240': p('BB') }, unassigned: [] });
  assert.equal(plan.conflicts.length, 1); assert.equal(plan.conflicts[0].kind, 'room-mismatch');
  assert.equal(plan.keep.length, 0);
  assert.equal(applyFillEmpty(local, plan).patients['ld:240'].initials, 'AA');
});

test('moved patient (same initials, different room): not duplicated, flagged moved', () => {
  const local = { patients: { 'ld:236': p('CS') }, unassigned: [] };
  const plan = planFillEmpty(local, { patients: { 'ld:240': p('CS') }, unassigned: [] }, { label: k => k.split(':')[1] });
  assert.equal(plan.fill.length, 0); assert.equal(plan.conflicts[0].kind, 'moved');
  assert.match(plan.conflicts[0].text, /CS is in 236 here and 240 on the other phone/);
  const out = applyFillEmpty(local, plan);
  assert.equal(out.patients['ld:240'], undefined); assert.equal(initOf(out.patients['ld:236']), 'CS');
});

test('initials with a suffix are different patients (CS vs CS2)', () => {
  const local = { patients: { 'ld:236': p('CS') }, unassigned: [] };
  const plan = planFillEmpty(local, { patients: { 'ld:240': p('CS2') }, unassigned: [] });
  assert.equal(plan.fill.length, 1); assert.equal(plan.conflicts.length, 0);
});

test('discharged here in the last 24 h: not restored, flagged discharged (same room or another)', () => {
  const local = { patients: {}, unassigned: [], discharged: [{ key: 'ld:236', initials: 'CS', at: T0 }] };
  let plan = planFillEmpty(local, { patients: { 'ld:236': p('CS') }, unassigned: [] });
  assert.equal(plan.fill.length, 0); assert.equal(plan.conflicts[0].kind, 'discharged');
  assert.equal(applyFillEmpty(local, plan).patients['ld:236'], undefined);
  plan = planFillEmpty(local, { patients: { 'ld:240': p('CS') }, unassigned: [] });
  assert.equal(plan.conflicts[0].kind, 'discharged');
  plan = planFillEmpty(local, { patients: {}, unassigned: [p('CS')] });
  assert.equal(plan.unassignedAdded.length, 0); assert.equal(plan.conflicts[0].kind, 'discharged');
});

test('a discharge entry never blocks a different patient', () => {
  const local = { patients: {}, unassigned: [], discharged: [{ key: 'ld:236', initials: 'CS', at: T0 }] };
  const plan = planFillEmpty(local, { patients: { 'ld:236': p('ZZ') }, unassigned: [] });
  assert.equal(plan.fill.length, 1); assert.equal(plan.conflicts.length, 0);
});

test('discharge list: 24 h expiry, record, clear when re-added, bad dates dropped', () => {
  let list = recordDischarge([], 'ld:236', 'cs', T0);
  assert.deepEqual(list, [{ key: 'ld:236', initials: 'CS', at: T0 }]);
  assert.equal(pruneDischarged(list, hoursLater(23.9)).length, 1);
  assert.equal(pruneDischarged(list, hoursLater(24.1)).length, 0);
  assert.equal(recordDischarge(list, 'ld:236', 'CS', hoursLater(1)).length, 1, 'same room and initials is one entry');
  assert.equal(recordDischarge(list, '', '', T0).length, 1, 'no initials, nothing recorded');
  assert.equal(recordDischarge(list, 'ld:240', 'XY', hoursLater(30)).length, 1, 'old entry pruned when a new one is recorded');
  assert.deepEqual(clearDischargedFor(list, 'cs'), []);
  assert.equal(pruneDischarged([{ key: 'a', initials: 'AB', at: 'not a date' }], T0).length, 0);
  // an expired entry no longer blocks an import
  const plan = planFillEmpty({ patients: {}, unassigned: [], discharged: pruneDischarged(list, hoursLater(25)) }, { patients: { 'ld:236': p('CS') }, unassigned: [] });
  assert.equal(plan.fill.length, 1);
});

test('unassigned: added only when not already on the board; a room is not required', () => {
  const local = { patients: { 'ld:236': p('CS') }, unassigned: [p('QQ')] };
  const plan = planFillEmpty(local, { patients: {}, unassigned: [p('CS'), p('QQ'), p('YY')] });
  assert.equal(plan.unassignedAdded.length, 1); assert.equal(initOf(plan.unassignedAdded[0]), 'YY');
  assert.equal(plan.unassignedSkipped, 2); assert.equal(plan.conflicts.length, 0);
  const out = applyFillEmpty(local, plan);
  assert.equal(out.unassigned.length, 2);
});

test('a room whose unit is not on this phone is flagged no-room, not copied', () => {
  const plan = planFillEmpty({ patients: {}, unassigned: [] }, { patients: { 'zz:1': p('AB'), 'ld:2': p('CD') }, unassigned: [] }, { canPlace: k => k.startsWith('ld:') });
  assert.deepEqual(plan.fill.map(f => f.key), ['ld:2']); assert.equal(plan.conflicts[0].kind, 'no-room');
});

test('the same initials twice in the incoming board: only the first is placed', () => {
  const plan = planFillEmpty({ patients: {}, unassigned: [] }, { patients: { 'ld:1': p('AB'), 'ld:2': p('AB') }, unassigned: [] });
  assert.equal(plan.fill.length, 1); assert.equal(plan.conflicts[0].kind, 'moved');
});

test('two-way exchange of complementary boards gives both phones the same combined board', () => {
  const [a2, b2] = converge(phoneA, phoneB);
  assert.deepEqual(keysOf(a2), keysOf(b2));
  assert.deepEqual(keysOf(a2).map(k => k + initOf(a2.patients[k])), keysOf(b2).map(k => k + initOf(b2.patients[k])));
});

test('two-way with a conflicting room: each keeps its own, uncontested rooms still travel', () => {
  const a = { patients: { 'ld:240': p('AA'), 'ld:236': p('CS') }, unassigned: [] };
  const b = { patients: { 'ld:240': p('BB'), '2s:270': p('KL') }, unassigned: [] };
  const [a2, b2] = converge(a, b);
  assert.equal(initOf(a2.patients['ld:240']), 'AA'); assert.equal(initOf(b2.patients['ld:240']), 'BB');
  assert.equal(initOf(a2.patients['2s:270']), 'KL'); assert.equal(initOf(b2.patients['ld:236']), 'CS');
});

test('two-way with a moved patient: each phone keeps the room it already had', () => {
  const a = { patients: { 'ld:236': p('CS') }, unassigned: [] }, b = { patients: { 'ld:240': p('CS') }, unassigned: [] };
  const [a2, b2] = converge(a, b);
  assert.deepEqual(keysOf(a2), ['ld:236']); assert.deepEqual(keysOf(b2), ['ld:240']);
});

test('preview counts for a mixed board', () => {
  const local = { patients: { 'ld:248': p('MW'), 'ld:240': p('AA') }, unassigned: [], discharged: [{ key: 'ld:212', initials: 'CS', at: T0 }] };
  const incoming = { patients: { '2s:270': p('KL'), 'ld:236': p('ZZ'), 'ld:248': p('MW'), 'ld:240': p('BB'), 'ld:212': p('CS') }, unassigned: [] };
  const plan = planFillEmpty(local, incoming, { label: k => k.replace(':', ' ') });
  assert.equal(plan.summary, '2 empty rooms will be filled, 1 filled room kept, 2 conflicts');
  assert.deepEqual(plan.conflicts.map(c => c.kind).sort(), ['discharged', 'room-mismatch']);
  assert.equal(planFillEmpty({ patients: {}, unassigned: [] }, { patients: { 'ld:1': p('AB') }, unassigned: [] }).summary, '1 empty room will be filled, 0 filled rooms kept, 0 conflicts');
});
