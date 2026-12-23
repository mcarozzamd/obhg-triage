// Sample templates browser checks (23 Dec 2026). Run: BASE=http://127.0.0.1:8891/ node tests/v76_samples_browser.js
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8891/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/dea81-notes-ap-plan/samples/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const BANNER = 'GENERIC SAMPLE — No patient data loaded. Verify and edit every clinical detail before signing in the chart.';

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const openCards = async p => { const heads = p.locator('button.card-head'); for (let i = 0; i < await heads.count(); i++) { try { if (await heads.nth(i).getAttribute('aria-expanded') === 'false') await heads.nth(i).click(); } catch (_) {} } };

  // ---------- Unit board patient -> Sample templates ----------
  const c1 = await b.newContext(Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, IPHONE)); const p = await c1.newPage(); const errs = watch(p);
  await p.goto(BASE + 'board.html?example=1'); await p.waitForTimeout(1500); await openCards(p);
  const initials = await p.locator('article.card .name').evaluateAll(els => els.map(e => e.textContent.trim()).filter(Boolean));
  await p.locator('article.card[data-room="ld:236"] button.ap-note-btn').click(); await p.waitForSelector('#notes-sheet:not([hidden])');
  const ctx = await p.evaluate(() => window.NotesUI._ctx());
  ok(ctx && ctx.gp, 'board patient context loaded (gp ' + (ctx && ctx.gp) + ')');
  ok(await p.locator('.notes-modes [data-notes-mode="fill"]').isVisible() && await p.locator('.notes-modes [data-notes-mode="sample"]').isVisible(), 'drawer shows Fill-in templates | Sample templates toggle');
  ok(/on/.test(await p.locator('.notes-modes [data-notes-mode="fill"]').getAttribute('class')), 'opens on Fill-in templates');
  await p.click('[data-notes-mode="sample"]'); await p.waitForTimeout(200);
  ok((await p.locator('.notes-sample-banner').innerText()).includes(BANNER), 'sample list shows the GENERIC SAMPLE banner');
  const count = await p.locator('[data-notes-sample]').count();
  ok(count === 28, 'sample list shows all 28 samples (' + count + ')');
  ok((await p.locator('.notes-ctx').count()) === 0 && (await p.locator('.notes-ctx-ap').count()) === 0 && (await p.locator('[data-notes-draft-state]:not([hidden])').count()) === 0, 'sample list shows no board context line or drafted A&P');
  await p.screenshot({ path: SHOTS + '/01-sample-list.png' });
  // category filter + search
  await p.click('.notes-cats [data-notes-cat="delivery"]'); await p.waitForTimeout(150);
  ok((await p.locator('[data-notes-sample]').count()) === 7, 'sample category filter: Delivery Notes shows 7 (' + (await p.locator('[data-notes-sample]').count()) + ')');
  await p.click('.notes-cats [data-notes-cat=""]'); await p.fill('#notes-q', 'postpartum'); await p.waitForTimeout(200);
  ok((await p.locator('[data-notes-sample]').count()) === 3, 'sample search "postpartum" finds 3 (' + (await p.locator('[data-notes-sample]').count()) + ')');
  await p.fill('#notes-q', ''); await p.waitForTimeout(200);
  // every sample: filled, no brackets, banner, no patient data
  const ids = await p.locator('[data-notes-sample]').evaluateAll(els => els.map(e => e.dataset.notesSample));
  let bad = [];
  const ctxBits = [ctx.indication, ctx.status, ctx.gp && 'G' + ctx.gp.replace('/', 'P')].filter(Boolean);
  for (const id of ids) {
    await p.click('[data-notes-sample="' + id + '"]'); await p.waitForSelector('#notes-sample-text');
    const txt = await p.locator('#notes-sample-text').inputValue();
    const banner = await p.locator('.notes-sample-banner').innerText();
    if (/\[|\]/.test(txt)) bad.push(id + ' brackets');
    if (!banner.includes(BANNER)) bad.push(id + ' banner');
    if (ctxBits.some(x => x && txt.includes(x))) bad.push(id + ' ctx leak: ' + ctxBits.filter(x => txt.includes(x)).join('/'));
    if (initials.some(i => i.length >= 2 && new RegExp('\\b' + i + '\\b').test(txt))) bad.push(id + ' initials');
    if ((await p.locator('[data-notes-merge]').count()) || (await p.locator('[data-notes-ap]').count())) bad.push(id + ' A&P merge shown');
    await p.click('#notes-back'); await p.waitForTimeout(100);
  }
  ok(bad.length === 0, 'all 28 samples open filled, with banner, no board ctx / initials / A&P merge (' + bad.join('; ') + ')');
  ok(await p.locator('[data-notes-sample]').count() === 28, 'back from a sample returns to the sample list');

  // edit, copy, reset
  await p.click('[data-notes-sample="NT-DN-SVD"]'); await p.waitForSelector('#notes-sample-text');
  const orig = await p.locator('#notes-sample-text').inputValue();
  await p.fill('#notes-sample-text', orig + '\nEdited line for test.');
  await p.click('#notes-back'); await p.click('[data-notes-sample="NT-DN-SVD"]'); await p.waitForSelector('#notes-sample-text');
  ok(/Edited line for test\./.test(await p.locator('#notes-sample-text').inputValue()), 'sample edits kept in memory while the drawer stays open');
  await p.click('[data-notes-sample-copy]'); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(/Edited line for test/.test(clip) && !/GENERIC SAMPLE/.test(clip), 'Copy sample copies the edited sample text without the banner (' + JSON.stringify(clip.slice(0, 30)) + ')');
  await p.screenshot({ path: SHOTS + '/02-sample-svd.png' });
  await p.click('[data-notes-sample-reset]'); await p.waitForTimeout(200);
  ok((await p.locator('#notes-sample-text').inputValue()) === orig, 'Reset sample restores the original sample');
  const stored = await p.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
  ok(!/SPONTANEOUS VAGINAL DELIVERY|Edited line/.test(stored), 'no sample text saved to localStorage/sessionStorage');
  await p.click('#notes-close'); await p.waitForTimeout(200);

  // fill-in keeps blank-stays-blank and board prefill after visiting samples
  await p.locator('article.card[data-room="ld:236"] button.ap-note-btn').click(); await p.waitForSelector('#notes-sheet:not([hidden])');
  ok(/on/.test(await p.locator('.notes-modes [data-notes-mode="fill"]').getAttribute('class')), 'reopening from a board patient starts on Fill-in templates');
  await p.click('[data-notes-open="NT-HP-LABOR"]'); await p.waitForSelector('#notes-preview');
  const hp = await p.locator('#notes-preview').innerText();
  ok(/Fetal movement: \[present \/ decreased \/ absent\]/.test(hp) && /Vaginal bleeding: \[none \/ \]/.test(hp), 'fill-in: unentered pick-lists stay blank (blank-stays-blank)');
  ok(/Patient: \[age\] yo G2P0 at 39w0d/.test(hp), 'fill-in: board pre-fill still works');
  await p.click('#notes-close'); await p.waitForTimeout(200);
  // generic launch resets to fill-in
  await p.click('button.board-notes-btn[data-notes-launch]'); await p.waitForTimeout(200);
  ok(/on/.test(await p.locator('.notes-modes [data-notes-mode="fill"]').getAttribute('class')), 'generic Note templates opens on Fill-in templates');
  await p.click('#notes-close');
  ok(errs.length === 0, 'board: no JS errors ' + errs.join(' | '));

  // ---------- Patient log -> Use in note -> samples ----------
  const c2 = await b.newContext(IPHONE); const q = await c2.newPage(); const errs2 = watch(q);
  await q.goto(BASE + 'index.html#log'); await q.waitForTimeout(800);
  if (await q.locator('#pf-name').isVisible().catch(() => false)) { await q.fill('#pf-name', 'Test'); await q.click('#pf-save'); }
  await q.fill('#lg-initials', 'ZQ'); await q.fill('#lg-age', '32'); await q.fill('#lg-gp', '2/1'); await q.fill('#lg-ga', '36w2d'); await q.fill('#lg-hpi2', 'BP 165/115, headache');
  await q.click('#lg-suggest'); await q.waitForTimeout(900);
  await q.click('#lg-ap-note'); await q.waitForSelector('#notes-sheet:not([hidden])');
  const draftedBefore = await q.evaluate(() => window.NotesUI.getDraft());
  await q.click('[data-notes-mode="sample"]'); await p.waitForTimeout(100);
  ok((await q.locator('[data-notes-sample]').count()) === 28, 'log: sample list shows 28');
  await q.click('[data-notes-sample="NT-HP-PEC"]'); await q.waitForSelector('#notes-sample-text');
  const pec = await q.locator('#notes-sample-text').inputValue();
  ok(!/165\/115|36w2d|\bZQ\b|32 yo/.test(pec) && !/\[/.test(pec), 'log: preeclampsia H&P sample has no log patient data and no blanks');
  if (draftedBefore) ok(!pec.includes(draftedBefore.text.slice(0, 40)), 'log: drafted A&P not merged into sample');
  await q.click('#notes-back'); await q.click('[data-notes-mode="fill"]'); await q.waitForTimeout(200);
  await q.click('[data-notes-open="NT-HP-PEC"]'); await q.waitForSelector('#notes-preview');
  ok(/Patient: 32 yo G2P1 at 36w2d/.test(await q.locator('#notes-preview').innerText()), 'log: switching back to Fill-in keeps log pre-fill');
  await q.screenshot({ path: SHOTS + '/03-log-fillin.png' });
  ok(errs2.length === 0, 'index: no JS errors ' + errs2.join(' | '));

  console.log('\n' + (n - f) + '/' + n + ' browser checks passed');
  await b.close();
  process.exit(f ? 1 : 0);
})();
