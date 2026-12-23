// Start-screen Notes & Templates swap + add a scratch note to the Unit board / Patient log (23 Dec 2026). Test site only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

test('start screen: Notes & Templates is a primary tile; Nurse mode is a secondary link outside the grid', () => {
  const idx = rd('index.html');
  assert.match(idx, /<button type="button" class="start-tile start-notes" id="start-notes" data-notes-launch>/);
  assert.match(idx, /id="start-notes"[\s\S]{0,400}Notes &amp; Templates/);
  const grid = idx.slice(idx.indexOf('<div class="start-grid">'), idx.indexOf('</div>', idx.indexOf('id="start-coder"')));
  assert.ok(!grid.includes('id="start-nurse"'), 'Nurse is not a grid tile');
  assert.match(idx, /<p class="start-secondary"><a id="start-nurse" class="start-nurse-link" href="nurse.html" data-last="nurse">Nurse mode<\/a><\/p>/);
  assert.match(rd('js/app.js'), /\$\('start-nurse'\)\.addEventListener\('click', \(\) => remember\('nurse'\)\)/);
  assert.match(rd('nurse.html'), /nurse-main/);
});

test('notes-ui: add buttons are rendered only by the fill-in showTemplate, never by the sample view', () => {
  const s = rd('js/notes-ui.js');
  assert.equal((s.match(/h \+= addActionsHtml\(t\);/g) || []).length, 1);
  const st = s.indexOf('function showTemplate(');
  const at = s.indexOf('h += addActionsHtml(t);');
  assert.ok(at > st, 'inside showTemplate');
  for (const fn of ['function showSample(', 'function showSampleList(']) { const i = s.indexOf(fn); if (i >= 0) { const j = s.indexOf('\n  }\n', i); assert.ok(!s.slice(i, j).includes('addActionsHtml'), fn + ' has no add buttons'); } }
  assert.match(s, /\+ Unit Board/); assert.match(s, /\+ Patient Log/);
  assert.match(s, /On Unit Board/); assert.match(s, /Added to Unit Board/); assert.match(s, /Added to Patient Log/);
});

test('notes-ui: zero storage of its own; writes happen only inside the explicit add functions', () => {
  const s = rd('js/notes-ui.js');
  assert.doesNotMatch(s, /localStorage\.setItem|sessionStorage\.setItem/);
  const writes = [...s.matchAll(/indexedDB\.open|self\.ShiftLog/g)].map(m => m.index);
  const a = s.indexOf('function idbBoard('), b = s.indexOf('function addActionsHtml(');
  assert.ok(writes.length >= 2 && writes.every(i => i >= a && i < b), 'storage access only in the add helpers');
  for (const h of ["b.hasAttribute('data-notes-add-board')", "b.dataset.notesAddConfirm"]) assert.ok(s.includes(h), h);
});

test('notes-ui: duplicate guards check existing initials on the board and in the log', () => {
  const s = rd('js/notes-ui.js');
  assert.match(s, /st\.unassigned\.some\(u => String\(u\.initials \|\| ''\)\.toUpperCase\(\) === initials\)/);
  assert.match(s, /\(cur\.entries \|\| \[\]\)\.some\(e => !e\.voided && String\(e\.initials \|\| ''\)\.toUpperCase\(\) === initials\)/);
  assert.match(s, /addedTo\[kind\]\.add\(t\.id\)/);
  assert.match(s, /window\.LDBoardAPI\.addUnassigned/);
});

test('ld-board: LDBoardAPI.addUnassigned adds to state.unassigned, refuses duplicate initials, saves and re-renders', () => {
  const s = rd('js/ld-board.js');
  const i = s.indexOf('window.LDBoardAPI = {'); assert.ok(i > 0);
  const blk = s.slice(i, i + 900);
  assert.match(blk, /return \{ dup: true \}/);
  assert.match(blk, /state\.unassigned\.push\(/);
  assert.match(blk, /saveState\(\);/); assert.match(blk, /render\(\);/);
});
