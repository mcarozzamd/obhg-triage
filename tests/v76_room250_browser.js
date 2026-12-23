// Room 250 postpartum A&P browser checks (23 Dec 2026). Run: BASE=http://127.0.0.1:8891/ node tests/v76_room250_browser.js
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8891/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/dea81-notes-ap-plan/pp/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const openCards = async p => { const heads = p.locator('button.card-head'); for (let i = 0; i < await heads.count(); i++) { try { if (await heads.nth(i).getAttribute('aria-expanded') === 'false') await heads.nth(i).click(); } catch (_) {} } };
  const c = await b.newContext(IPHONE); const p = await c.newPage(); const errs = watch(p);
  await p.goto(BASE + 'board.html?example=1'); await p.waitForTimeout(1500); await openCards(p);
  const openRoom = async () => { await openCards(p); await p.locator('article.card[data-room="ld:250"] button.ap-note-btn').click(); await p.waitForSelector('#notes-sheet:not([hidden])'); };
  await openRoom();
  const ctx = await p.evaluate(() => window.NotesUI._ctx());
  ok(ctx && ctx.mode === 'postpartum' && /Active labor; GBS\+/.test(ctx.indication || ''), 'room 250 context is postpartum with stale "Active labor; GBS+": ' + JSON.stringify(ctx));
  await p.click('[data-notes-open="NT-PN-PPVD"]'); await p.waitForSelector('#notes-preview');
  const box = await p.locator('[data-notes-ap]').inputValue();
  const prev = await p.locator('#notes-preview').innerText();
  ok(box.trim().length > 0, 'room 250 -> postpartum progress note: A&P box auto-populated on open');
  ok(/G3P2, postpartum following uncomplicated spontaneous vaginal delivery\./.test(box), 'auto A&P is the routine postpartum assessment: ' + JSON.stringify(box.split('\n')[0]));
  ok(!/intrapartum GBS|Do not delay delivery|postpartum with Active labor/i.test(prev + box), 'no intrapartum GBS / "Do not delay delivery" / "postpartum with Active labor"');
  ok(/ASSESSMENT AND PLAN\nG3P2, postpartum/.test(prev) && !/ASSESSMENT AND PLAN\s*\n\s*ASSESSMENT\n/.test(prev) && !/^ASSESSMENT$/m.test(prev), 'preview has no double ASSESSMENT AND PLAN / ASSESSMENT heading');
  ok((prev.match(/^PLAN$/gm) || []).length === 1, 'single PLAN heading');
  ok(/Rh status \/ RhIG: Rh positive/.test(prev) || /Rh/.test(prev), 'board pre-fill still applies to other fields');
  await p.screenshot({ path: SHOTS + '/01-room250-pp-note.png', fullPage: true });
  // merge keeps it clean
  await p.click('[data-notes-merge]'); await p.waitForTimeout(200);
  const prev2 = await p.locator('#notes-preview').innerText();
  ok(!/ASSESSMENT AND PLAN\s*\n\s*ASSESSMENT\n/.test(prev2) && /G3P2, postpartum following/.test(prev2), 'Add / merge A&P keeps single heading');
  // Clear A&P stays blank
  await p.click('[data-notes-apclear]'); await p.waitForTimeout(150);
  ok((await p.locator('[data-notes-ap]').inputValue()) === '', 'Clear A&P empties the box');
  await p.click('#notes-back'); await p.click('[data-notes-open="NT-PN-PPVD"]'); await p.waitForTimeout(200);
  ok((await p.locator('[data-notes-ap]').inputValue()) === '', 'cleared A&P stays blank when reopening the same template');
  // Clear this template
  await p.click('[data-notes-merge]'); await p.waitForTimeout(150);
  await p.click('[data-notes-reset]'); await p.waitForTimeout(200);
  ok((await p.locator('[data-notes-ap]').inputValue()) === '', 'Clear this template leaves the A&P box blank');
  await p.click('#notes-close'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => window.NotesUI.getDraft())) === null, 'N2: closing clears drafted A&P');
  // reopen room 250 -> auto again
  await openRoom();
  await p.click('[data-notes-open="NT-PN-PPCS"]'); await p.waitForSelector('#notes-preview');
  ok(/postpartum following/.test(await p.locator('[data-notes-ap]').inputValue()), 'room 250 -> postpartum CS progress note also auto-populated');
  await p.click('#notes-close'); await p.waitForTimeout(200);
  // generic templates: no auto A&P
  await p.click('button.board-notes-btn[data-notes-launch]'); await p.waitForSelector('#notes-sheet:not([hidden])');
  await p.click('[data-notes-open="NT-PN-PPVD"]'); await p.waitForSelector('#notes-preview');
  ok((await p.locator('[data-notes-ap]').inputValue()) === '', 'generic Note templates: A&P box stays empty (no stale draft)');
  await p.click('#notes-close');
  // sample templates unaffected
  await openRoom();
  await p.click('[data-notes-mode="sample"]'); await p.click('[data-notes-sample="NT-PN-PPVD"]'); await p.waitForSelector('#notes-sample-text');
  ok(/GENERIC SAMPLE/.test(await p.locator('.notes-sample-banner').innerText()) && !/G3P2/.test(await p.locator('#notes-sample-text').inputValue()), 'Sample templates still generic, no room 250 data');
  await p.click('#notes-close');
  // room numbers
  const rc = await p.evaluate(() => { window.NotesUI.openList({ source: 'board', age: '30', indication: 'preeclampsia, Room: 2S-14', notes: 'from L&D 240' }); return window.NotesUI._ctx(); });
  ok(!/2S-14|240|room|L&D/i.test(JSON.stringify(rc)), 'room numbers "Room: 2S-14" and "L&D 240" stripped: ' + JSON.stringify(rc));
  await p.click('#notes-close');
  ok(errs.length === 0, 'board: no JS errors ' + errs.join(' | '));

  // complication from clinician
  const c2 = await b.newContext(IPHONE); const q = await c2.newPage(); const e2 = watch(q);
  await q.goto(BASE + 'index.html#clinician'); await q.waitForSelector('#hpi');
  for (const [h, re] of [['postpartum day 1 BP 165/112', /Postpartum hypertension/], ['postpartum PPH', /Postpartum hemorrhage/], ['postpartum fever endometritis', /endometritis/i]]) {
    await q.fill('#hpi', h); await q.click('#go'); await q.waitForTimeout(800);
    const t = await q.locator('#clin-ap').inputValue().catch(() => '');
    ok(re.test(t) && !/Routine postpartum care/.test(t), 'complication kept: ' + h);
  }
  ok(e2.length === 0, 'index: no JS errors ' + e2.join(' | '));
  console.log('\n' + (n - f) + '/' + n + ' browser checks passed');
  await b.close(); process.exit(f ? 1 : 0);
})();
