// Start-screen Notes & Templates button + Nurse mode link; scratch note -> + Unit Board / + Patient Log (23 Dec 2026). Test site only.
// Run: BASE=http://127.0.0.1:8891/ node tests/v76_start_add_browser.js
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8891/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/dea81-notes-ap-plan/startadd/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const readBoard = p => p.evaluate(() => new Promise(res => { const q = indexedDB.open('obhg-ld-board'); q.onsuccess = () => { const db = q.result; if (!db.objectStoreNames.contains('boards')) return res({}); const tx = db.transaction('boards').objectStore('boards'); const out = {}; const c = tx.openCursor(); c.onsuccess = e => { const cur = e.target.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else res(out); }; }; q.onerror = () => res({}); }));
const boardPatients = async p => { const b = await readBoard(p); return Object.values(b).flatMap(s => Object.values(s.patients || {}).concat(s.unassigned || [])).filter(Boolean); };
const logEntries = p => p.evaluate(() => (window.ShiftLog && window.ShiftLog.Store ? window.ShiftLog.Store().current().entries.filter(e => !e.voided) : []));

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const openCards = async p => { const heads = p.locator('button.card-head'); for (let i = 0; i < await heads.count(); i++) { try { if (await heads.nth(i).getAttribute('aria-expanded') === 'false') await heads.nth(i).click(); } catch (_) {} } };
  const set = async (p, k, v) => { const el = p.locator('#notes-sheet [data-notes-k="' + k + '"]'); if ((await el.evaluate(e => e.tagName)) === 'SELECT') await el.selectOption(v); else { await el.fill(v); await el.dispatchEvent('input'); } };
  const add = async (p, kind, init) => { await p.click('[data-notes-add-' + kind + ']'); await p.fill('#notes-add-init', init); await p.click('[data-notes-add-confirm="' + kind + '"]'); await p.waitForTimeout(600); };

  // ---------- Start screen ----------
  const c1 = await b.newContext(IPHONE); const p = await c1.newPage(); const errs = watch(p);
  await p.goto(BASE + 'index.html'); await p.waitForTimeout(1200);
  ok(await p.locator('#start-notes').isVisible() && /Notes & Templates/.test(await p.locator('#start-notes').innerText()), 'Start screen shows the primary Notes & Templates tile');
  ok((await p.locator('#view-start .start-grid #start-nurse').count()) === 0, 'Nurse is no longer a Start-screen tile');
  const nb = await p.locator('#start-notes').boundingBox();
  ok(nb && nb.height >= 48, 'Notes & Templates tile is a large tap target (' + (nb && Math.round(nb.height)) + 'px)');
  ok(await p.locator('#view-start .start-secondary #start-nurse').isVisible() && (await p.locator('#start-nurse').innerText()).trim() === 'Nurse mode', 'subtle Nurse mode secondary link is visible');
  await p.screenshot({ path: SHOTS + '/01-start.png' });
  await p.click('#start-notes'); await p.waitForSelector('#notes-sheet:not([hidden])');
  ok(await p.locator('#notes-sheet').isVisible(), 'Notes & Templates opens the Note Templates drawer');
  ok(await p.locator('.notes-modes [data-notes-mode="fill"]').isVisible() && await p.locator('.notes-modes [data-notes-mode="sample"]').isVisible(), 'drawer offers Fill-in templates and Sample templates');
  await p.click('[data-notes-mode="sample"]'); await p.waitForTimeout(200);
  ok((await p.locator('[data-notes-sample]').count()) === 28, 'Sample templates reachable from the Start screen');
  await p.click('[data-notes-mode="fill"]'); await p.waitForTimeout(200);
  ok((await p.locator('[data-notes-open]').count()) === 28, 'Fill-in templates reachable from the Start screen');
  await p.screenshot({ path: SHOTS + '/02-drawer.png' });

  // ---------- scratch note -> + Patient Log ----------
  await p.click('[data-notes-open="NT-HP-LABOR"]'); await p.waitForSelector('#notes-preview');
  ok((await p.locator('[data-notes-add-board]').count()) === 1 && (await p.locator('[data-notes-add-log]').count()) === 1, 'fill-in template shows + Unit Board and + Patient Log');
  await set(p, '3:0', '29'); await set(p, '3:1', 'G2P1'); await set(p, '3:2', '39w1d'); await set(p, '4:0', 'Room 12 SROM');
  await set(p, '12:1', 'O+'); await set(p, '12:3', 'immune'); await set(p, '12:7', 'positive'); await set(p, '18:0', '128/82'); await set(p, '22:0', '4'); await set(p, '22:1', '80');
  await p.screenshot({ path: SHOTS + '/03-scratch-note.png', fullPage: true });
  await p.click('[data-notes-add-log]');
  ok(await p.locator('#notes-add-init').isVisible(), '+ Patient Log asks for initials (the log needs them; notes never carry initials)');
  await p.fill('#notes-add-init', 'Jane Doe'); await p.click('[data-notes-add-confirm="log"]'); await p.waitForTimeout(300);
  ok((await logEntries(p)).length === 0 && /initials only/i.test(await p.locator('#notes-status').innerText()), 'a full name is refused; nothing added');
  await p.fill('#notes-add-init', 'ab'); await p.click('[data-notes-add-confirm="log"]'); await p.waitForTimeout(500);
  let logs = await logEntries(p);
  ok(logs.length === 1 && logs[0].initials === 'AB', '+ Patient Log creates one log entry (' + logs.length + ')');
  ok(logs[0] && logs[0].age === '29' && logs[0].gp === '2/1' && logs[0].ga === '39w1d', 'log entry carries age, G/P and GA from the Patient line: ' + JSON.stringify(logs[0] && [logs[0].age, logs[0].gp, logs[0].ga]));
  ok(logs[0] && /active labor/.test(logs[0].diagnosis) && /SROM/.test(logs[0].diagnosis) && !/Room|12/.test(logs[0].diagnosis), 'log diagnosis from the indication, room number stripped: ' + (logs[0] && logs[0].diagnosis));
  ok(logs[0] && /GBS positive/.test(logs[0].plan) && /BP 128\/82/.test(logs[0].plan) && /Cervix 4 cm/.test(logs[0].plan) && /Rh O\+/.test(logs[0].plan), 'log plan carries cervix, BP, GBS, Rh: ' + (logs[0] && logs[0].plan));
  ok((await p.locator('[data-notes-add]').innerText()).includes('✓ Added to Patient Log') && (await p.locator('[data-notes-add-log]').count()) === 0, 'shows "✓ Added to Patient Log"');
  ok(/✓ Added to Patient Log/.test(await p.locator('#notes-status').innerText()), 'status confirms the log add');
  // repeat: go back to list, reopen, try again with the same initials
  await p.click('#notes-back'); await p.waitForTimeout(200); await p.click('[data-notes-open="NT-HP-LABOR"]'); await p.waitForSelector('#notes-preview');
  ok((await p.locator('[data-notes-add-log]').count()) === 0, 'reopening the template still shows "✓ Added to Patient Log" (no repeat add)');
  await p.click('#notes-back'); await p.waitForTimeout(200); await p.click('[data-notes-open="NT-PN-LABOR"]'); await p.waitForSelector('#notes-preview');
  await add(p, 'log', 'AB');
  logs = await logEntries(p);
  ok(logs.length === 1 && /already on the Patient log/.test(await p.locator('#notes-status').innerText()), 'same initials from another template are not added twice (' + logs.length + ')');

  // ---------- scratch note -> + Unit Board ----------
  await p.click('#notes-back'); await p.waitForTimeout(200); await p.click('[data-notes-open="NT-HP-LABOR"]'); await p.waitForSelector('#notes-preview');
  await add(p, 'board', 'AB');
  let bp = await boardPatients(p);
  ok(bp.length === 1 && bp[0].initials === 'AB', '+ Unit Board creates one board patient (' + bp.length + ')');
  const boards = await readBoard(p);
  ok(Object.values(boards).every(s => (s.unassigned || []).some(u => u.initials === 'AB') && !Object.keys(s.patients || {}).length), 'the board patient is unassigned (no room)');
  ok(bp[0] && bp[0].gp === '2/1' && /active labor/.test(bp[0].indication), 'board patient carries G/P and indication');
  ok((await p.locator('[data-notes-add]').innerText()).includes('✓ Added to Unit Board'), 'shows "✓ Added to Unit Board"');
  await p.screenshot({ path: SHOTS + '/04-added.png', fullPage: true });
  await p.click('#notes-back'); await p.waitForTimeout(200); await p.click('[data-notes-open="NT-HP-IOL"]'); await p.waitForSelector('#notes-preview');
  await add(p, 'board', 'ab');
  bp = await boardPatients(p);
  ok(bp.length === 1 && /already on the Unit board/.test(await p.locator('#notes-status').innerText()), 'same initials are not added to the board twice (' + bp.length + ')');
  await p.click('#notes-close');
  await p.goto(BASE + 'board.html'); await p.waitForTimeout(1800);
  const body = await p.locator('body').innerText();
  ok(body.includes('AB') && /unassigned/i.test(body), 'added patient is visible on board.html as unassigned');
  await p.screenshot({ path: SHOTS + '/05-board.png', fullPage: true });

  // ---------- board.html: Note templates -> scratch note -> + Unit Board (open board updates live) ----------
  await p.click('[data-notes-launch]'); await p.waitForSelector('#notes-sheet:not([hidden])');
  await p.click('[data-notes-open="NT-PN-PPVD"]'); await p.waitForSelector('#notes-preview');
  await add(p, 'board', 'CD');
  ok((await p.locator('article.card[data-un-idx]').allInnerTexts()).some(t => /\bCD\b/.test(t)), 'from board.html, + Unit Board shows the new unassigned patient right away');
  bp = await boardPatients(p);
  ok(bp.filter(x => x.initials === 'CD').length === 1 && bp.find(x => x.initials === 'CD').mode === 'postpartum', 'CD stored once, as postpartum');
  await add(p, 'log', 'CD');
  ok((await logEntries(p)).some(e => e.initials === 'CD' && e.disposition === 'Admitted postpartum'), 'from board.html, + Patient Log adds CD with postpartum disposition');
  await p.click('#notes-close');

  // ---------- note opened from a board patient card: On Unit Board ----------
  const c3 = await b.newContext(IPHONE); const r3 = await c3.newPage(); const e3 = watch(r3);
  await r3.goto(BASE + 'board.html?example=1'); await r3.waitForTimeout(1800); await openCards(r3);
  const card = r3.locator('article.card button.ap-note-btn[data-ap-note-room]').first();
  if (await card.count()) {
    await card.click(); await r3.waitForSelector('#notes-sheet:not([hidden])');
    const fill = r3.locator('[data-notes-open]').first(); await fill.click(); await r3.waitForSelector('#notes-preview');
    const txt = await r3.locator('[data-notes-add]').innerText();
    ok(/On Unit Board/.test(txt) && (await r3.locator('[data-notes-add-board]').count()) === 0 && await r3.locator('[data-notes-add] button').first().isDisabled(), 'note opened from a board card shows disabled "On Unit Board": ' + txt.replace(/\n/g, ' | '));
    ok((await r3.locator('[data-notes-add-log]').count()) + (await r3.locator('[data-notes-add] .notes-added').count()) >= 1, 'Patient Log action still offered for a board patient');
    await r3.click('#notes-close');
  } else ok(false, 'no board card found to open a note from');

  ok(e3.length === 0, 'no page errors on the example board' + (e3.length ? ': ' + e3.join(' | ') : ''));
  await c3.close();

  // ---------- Sample templates never show the add buttons ----------
  await p.click('[data-notes-launch]'); await p.waitForSelector('#notes-sheet:not([hidden])');
  await p.click('[data-notes-mode="sample"]'); await p.waitForTimeout(200);
  const sids = await p.locator('[data-notes-sample]').evaluateAll(els => els.map(e => e.dataset.notesSample));
  let sb = 0;
  for (const id of sids) { await p.click('[data-notes-sample="' + id + '"]'); await p.waitForTimeout(150); sb += await p.locator('#notes-sheet [data-notes-add], #notes-sheet [data-notes-add-board], #notes-sheet [data-notes-add-log]').count(); await p.click('#notes-back'); await p.waitForTimeout(100); }
  ok(sids.length === 28 && sb === 0, 'none of the 28 Sample templates shows + Unit Board or + Patient Log (' + sb + ')');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await c1.close();

  // ---------- Nurse mode secondary link ----------
  const c2 = await b.newContext(IPHONE); const q = await c2.newPage(); const e2 = watch(q);
  await q.goto(BASE + 'index.html'); await q.waitForTimeout(1000);
  await q.click('#start-nurse'); await q.waitForLoadState('load'); await q.waitForTimeout(500);
  ok(/nurse\.html/.test(q.url()) && await q.locator('#nurse-main').isVisible(), 'Nurse mode link opens nurse.html cleanly');
  await q.click('#nurse-home'); await q.waitForLoadState('load'); await q.waitForTimeout(500);
  ok(await q.locator('#start-notes').isVisible(), 'back from Nurse mode shows the Start screen with Notes & Templates');
  ok(e2.length === 0, 'no page errors in Nurse mode' + (e2.length ? ': ' + e2.join(' | ') : ''));
  await c2.close();
  await b.close();
  console.log((n - f) + '/' + n + ' start/add browser checks passed');
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
