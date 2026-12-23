// v76 test build (23 Dec 2026): Unit board / Patient log note pre-fill wiring + "Add to Log" on existing board patients. Test site only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

// 23 Dec 2026: + Unit Board / + Patient Log may touch the existing board (IndexedDB) and log stores, only on an explicit tap.
function notesUiOutsideAddHelpers(s) {
  const a = s.indexOf('  // ---------- add a note built in the composer');
  const b = s.indexOf('  function onClick(ev) {', a);
  return a < 0 || b < 0 ? s : s.slice(0, a) + s.slice(b);
}
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

test('board A&P / Note passes the full non-identifying context (notesContextFor), never initials, room, provider or nurse', () => {
  const b = rd('js/ld-board.js');
  assert.match(b, /window\.NotesUI\.openList\(notesContextFor\(p\)\)/);
  const fn = /function notesContextFor\(p\) \{[\s\S]*?\n\}/.exec(b)[0];
  assert.doesNotMatch(fn, /initials|room|provider|nurse|clinic/i);
  for (const k of ['age', 'gp', 'ga', 'indication', 'status', 'notes', 'mode', 'ppd', 'exam', 'oxytocin', 'epidural', 'gbs', 'delivery_route', 'ebl', 'rh', 'rubella', 'vte', 'issues', 'labs']) assert.ok(fn.includes('"' + k + '"'), 'passes ' + k);
});

test('Patient log and Clinician "Use in note" pass context instead of null; never initials', () => {
  const a = rd('js/app.js');
  assert.match(a, /b\.id === 'lg-ap-note'[\s\S]*?self\.NotesUI\.openList\(logNotesCtx\(\)\)/);
  assert.match(a, /b\.id === 'clin-ap-note'[\s\S]*?self\.NotesUI\.openList\(clinNotesCtx\(\)\)/);
  assert.doesNotMatch(a, /NotesUI\.openList\(null\)/);
  for (const name of ['logNotesCtx', 'clinNotesCtx']) {
    const fn = new RegExp('function ' + name + '\\(\\) \\{[\\s\\S]*?\\n  \\}').exec(a)[0];
    assert.doesNotMatch(fn, /initials/i, name + ' does not pass initials');
  }
});

test('notes-ui whitelists context keys (no initials/room/name/MRN/DOB) and keeps prefill in memory only', () => {
  const u = rd('js/notes-ui.js');
  const keys = /const CTX_KEYS = \[([^\]]*)\]/.exec(u)[1];
  assert.doesNotMatch(keys, /initials|room|name|mrn|dob/i);
  assert.match(u, /ctx = cleanCtx\(context\)/);
  assert.doesNotMatch(notesUiOutsideAddHelpers(u), /localStorage\s*\.|sessionStorage\s*\.|indexedDB\s*\.|document\.cookie\s*=/);
  assert.match(u, /pagehide/);
});

test('Add to Log: buttons on roomed and unassigned cards, wired after render, duplicate check before add', () => {
  const b = rd('js/ld-board.js');
  assert.match(b, /data-ap-note-room="\$\{esc\(room\)\}">A&amp;P \/ Note<\/button>\$\{addToLogBtnHtml\(room, p\)\}/);
  assert.match(b, /data-ap-note-un="\$\{i\}">A&amp;P \/ Note<\/button>\$\{addToLogBtnHtml\("", p, i\)\}/);
  assert.match(b, /_render\(\);\n  wireAddToLogButtons\(\);/);
  const add = /function addBoardPatientToLog\(room, unIdx\) \{[\s\S]*?\n\}/.exec(b)[0];
  assert.match(add, /if \(logMatchForBoard\(room, p\)\)/);
  assert.ok(add.indexOf('logMatchForBoard(room, p)') < add.indexOf('SL.Store().add(next)'), 'duplicate check before add');
  assert.match(b, /class="add-to-log in-log" disabled/);
});
