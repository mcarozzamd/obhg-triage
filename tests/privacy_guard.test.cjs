// v66 privacy guard (15 Dec 2026). Fake identifiers only.
const test = require('node:test'); const assert = require('node:assert');
const PG = require('../js/privacy-guard.js');
test('scrub removes names, dates, MRN-like numbers, phone, email, SSN, address and ages over 89', () => {
  const cases = ['pt name is Jane Doe', 'Mrs. Smith at bedside', 'DOB 1/2/1990', 'seen 12/14/2026', 'Dec 15, 2026', '15 Dec 2026', 'MRN 1234567',
    'acct 7654321', 'call 903-555-0100', 'jane@example.com', '123-45-6789', 'lives at 12 Oak Street', '95 yo', 'age 92', 'EDD 12/20', '2026-12-15'];
  for (const c of cases) { const r = PG.scrub(c); assert.ok(r.changed, c); assert.doesNotMatch(r.text, /Jane|Smith|1990|2026|1234567|7654321|555|example|6789|Oak|95|92|12\/20/, c + ' -> ' + r.text); }
});
test('scrub keeps ordinary clinical text and times of day', () => {
  for (const c of ['pit at 14:00, BP 140/90, G2P1, EBL 450, per Dr. Scales', 'may need 2nd dose of miso; Cook out 4 cm', 'CPT 59400 suggested', 'nurse Kim, epidural 13:20, mag 2 g/h', '39w2d SROM clear 0305', 'age 32']) {
    const r = PG.scrub(c); assert.strictEqual(r.text, c); assert.strictEqual(r.changed, false);
  }
});
test('initials and age rules', () => {
  for (const ok of ['JS', 'ABC', 'ABCD', 'CS2', 'js']) assert.ok(PG.initialsOk(ok), ok);
  for (const bad of ['J', 'ABCDE', 'Jane Doe', '12', 'J1']) assert.ok(!PG.initialsOk(bad), bad);
  assert.strictEqual(PG.safeAge('32'), '32'); assert.strictEqual(PG.safeAge('95'), '90+'); assert.strictEqual(PG.safeAge(''), '');
});
test('dateFree keeps times of day only, replaces shift ids, and restoreDates rebuilds them', () => {
  const now = new Date('2026-12-15T20:10:30Z');
  const p = { type: 'obhg-ld-board', savedAt: '2026-12-15T19:55:00.000Z', patients: { 'ld:2': { initials: 'JS', notes: 'DOB 1/2/1990', updated: '2026-12-15T15:00:00.000Z', next_due: '2026-12-15T23:00:00.000Z',
    fields: { epidural_time: { value: '13:20', updated: '2026-12-15T19:20:00.000Z' } } } }, shift: { id: 's1797076800000' } };
  const df = PG.dateFree(p, now); const s = JSON.stringify(df);
  assert.doesNotMatch(s, /2026|1990|s1797/); assert.strictEqual(df.patients['ld:2'].fields.epidural_time.value, '13:20');
  const back = PG.restoreDates(df, new Date('2026-12-15T21:00:00Z'));
  assert.strictEqual(back.patients['ld:2'].updated, '2026-12-15T15:00:00.000Z');
  assert.strictEqual(back.patients['ld:2'].next_due, '2026-12-15T23:00:00.000Z');
  assert.strictEqual(back.savedAt, '2026-12-15T19:55:00.000Z');
  const ex = { type: 'obhg-ld-board', example: true, asOf: '2026-11-30T14:00:00.000Z' };
  assert.strictEqual(PG.dateFree(ex, now), ex);
});
