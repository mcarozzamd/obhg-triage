// v76 TEST BUILD browser checks (23 Dec 2026): clean A&P in Patient log + Clinician, Unit board A&P / Note, 28-template composer.
// Run: BASE=http://127.0.0.1:8891/ SHOTS=/path node tests/v76_notes_ap_browser.js
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = (process.env.BASE || 'http://127.0.0.1:8891/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/dea81-notes-ap-plan/shots';
fs.mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const BAD = /\b(ANT|LND|PP|SYS|GYN|GYNB|FD)-[A-Z0-9]+\b|from card|from flow|Most consistent with|Also consider|Write the diagnosis|Bottom line|pearl|☐|\bCODES\b|Generated on-device/i;

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const ctx = await b.newContext(IPHONE); const p = await ctx.newPage(); const errs = watch(p);

  // ---- Clinician
  await p.goto(BASE + 'index.html#clinician'); await p.waitForSelector('#hpi');
  await p.fill('#hpi', '32 yo G2P1 at 36w2d, BP 165/115, headache'); await p.click('#go');
  await p.waitForSelector('#clin-ap-box:not([hidden])');
  let t = await p.inputValue('#clin-ap');
  ok(!BAD.test(t), 'Clinician A&P has no card IDs or clutter: ' + (BAD.exec(t) || [''])[0]);
  ok(/Preeclampsia with severe features/.test(t), 'Clinician A&P states preeclampsia with severe features');
  ok((await p.locator('#clin-ap-ref-sum').innerText()) === 'Reference: Hypertensive disorders of pregnancy', 'Clinician shows collapsed reference by plain name');
  ok(!(await p.locator('#clin-ap-ref').evaluate(e => e.open)), 'reference starts collapsed');
  await p.screenshot({ path: SHOTS + '/01-clinician-ap.png', fullPage: false });
  await p.locator('#clin-ap-box').scrollIntoViewIfNeeded();
  await p.screenshot({ path: SHOTS + '/02-clinician-ap-box.png' });
  await p.click('#clin-ap-note');
  await p.waitForSelector('#notes-sheet:not([hidden])');
  ok((await p.locator('#notes-sheet .notes-item').count()) === 28, 'Use in note opens the template list with 28 templates');
  ok(await p.locator('[data-notes-draft-state]').first().isVisible(), 'drafted A&P flagged in template list');
  await p.screenshot({ path: SHOTS + '/03-template-list.png' });
  await p.click('[data-notes-cat="hp"]');
  ok((await p.locator('#notes-sheet .notes-item').count()) === 6, 'category filter: Admission H&P shows 6');
  await p.click('[data-notes-cat=""]'); await p.fill('#notes-q', 'postpartum');
  ok((await p.locator('#notes-sheet .notes-item').count()) === 3, 'search "postpartum" finds 2 postpartum progress notes + postpartum D&C');
  await p.fill('#notes-q', ''); await p.click('[data-notes-cat=""]');
  await p.click('[data-notes-open="NT-HP-PEC"]');
  await p.waitForSelector('#notes-preview');
  let prev = await p.locator('#notes-preview').innerText();
  ok(/ADMISSION H&P — PREECLAMPSIA/.test(prev) && /Fetal movement: \[present \/ decreased \/ absent\]/.test(prev) && /Cervical exam: dilation \[ \] cm/.test(prev), 'preeclampsia H&P opens with unentered fields blank (Clinician context pre-fills only entered fields)');
  const sels = await p.$$eval('#notes-sheet select', els => els.map(e => e.value));
  ok(sels.length > 0 && sels.every(v => v === ''), 'all pick-lists start unselected');
  await p.screenshot({ path: SHOTS + '/04-hp-preeclampsia-blank.png' });
  await p.click('[data-notes-merge]');
  prev = await p.locator('#notes-preview').innerText();
  ok(/Preeclampsia with severe features/.test(prev) && !BAD.test(prev), 'A&P merged into H&P, clean');
  ok((prev.match(/ASSESSMENT AND PLAN/g) || []).length === 1, 'merged note has the A&P heading once');
  // fill a field and a pick-list
  const firstInput = p.locator('#notes-sheet input[data-notes-k]').nth(2);
  await firstInput.fill('contractions and headache');
  const sel = p.locator('#notes-sheet select[data-notes-k]').first(); await sel.selectOption({ index: 1 });
  prev = await p.locator('#notes-preview').innerText();
  ok(/contractions and headache/.test(prev), 'typed fill-in appears in preview');
  await p.locator('#notes-preview').scrollIntoViewIfNeeded();
  await p.screenshot({ path: SHOTS + '/05-hp-preeclampsia-merged.png' });
  await p.click('[data-notes-copy]');
  ok(/Copied|Select and copy/.test(await p.locator('#notes-status').innerText()), 'Copy full note reports status');
  // privacy scrub on typed text
  await firstInput.fill('seen by Dr. Smith on 12/18/2026');
  const scrubbed = await firstInput.inputValue();
  ok(!/Smith/.test(scrubbed) && !/12\/18\/2026/.test(scrubbed), 'privacy scrub removes names and dates from typed text: ' + scrubbed);
  // nothing stored
  const stored = await p.evaluate(() => JSON.stringify(Object.entries(localStorage)) + JSON.stringify(Object.entries(sessionStorage)) + document.cookie + location.href);
  ok(!/contractions and headache|Preeclampsia with severe|165\/115/.test(stored), 'no note or A&P text in localStorage/sessionStorage/cookies/URL');
  await p.click('#notes-close');
  ok(await p.locator('#notes-sheet').isHidden(), 'closing clears and hides composer');
  await p.click('[data-go="browse"]').catch(() => {});

  // ---- Browse Guidelines link
  await p.goto(BASE + 'index.html#browse'); await p.waitForSelector('#view-browse:not([hidden])');
  ok(await p.locator('#view-browse [data-notes-launch]').isVisible(), 'Browse Guidelines has Note templates link');
  await p.click('#view-browse [data-notes-launch]');
  await p.waitForSelector('#notes-sheet:not([hidden])');
  ok((await p.locator('#notes-sheet .notes-item').count()) === 28, 'Browse link opens 28 templates');
  const ids = await p.$$eval('#notes-sheet [data-notes-open]', els => els.map(e => e.dataset.notesOpen));
  let allOk = true;
  for (const id of ids) {
    await p.click(`[data-notes-open="${id}"]`); await p.waitForSelector('#notes-preview');
    const pv = await p.locator('#notes-preview').innerText();
    const vals = await p.$$eval('#notes-sheet input[data-notes-k]', els => els.map(e => e.value));
    const sv = await p.$$eval('#notes-sheet select[data-notes-k]', els => els.map(e => e.value));
    if (/counts correct|no complications/i.test(pv) || vals.some(v => v) || sv.some(v => v) || !/Local policy and Epic templates take precedence/.test(pv) || (pv.match(/ASSESSMENT AND PLAN/g) || []).length !== 1) { allOk = false; console.log('  template issue ' + id); }
    await p.click('#notes-back');
  }
  ok(ids.length === 28 && allOk, 'every template renders blank, one A&P slot, footer present');
  await p.click('[data-notes-open="NT-PN-PPCS"]'); await p.waitForSelector('#notes-preview');
  await p.screenshot({ path: SHOTS + '/06-postpartum-cs-progress.png' });
  await p.click('#notes-close');

  // ---- Patient log
  await p.goto(BASE + 'index.html#log'); await p.waitForSelector('#view-log:not([hidden])');
  if (await p.locator('#pf-name').isVisible().catch(() => false)) { await p.fill('#pf-name', 'Test'); await p.click('#pf-save'); }
  await p.waitForSelector('#lg-hpi2');
  await p.fill('#lg-age', '32'); await p.fill('#lg-gp', '2/1'); await p.fill('#lg-ga', '36w2d'); await p.fill('#lg-hpi2', 'BP 165/115, headache');
  await p.click('#lg-suggest'); await p.waitForTimeout(900);
  t = await p.inputValue('#lg-ap');
  ok(!BAD.test(t) && /ASSESSMENT AND PLAN/.test(t), 'Patient log A&P is clean');
  ok((t.match(/32 yo/g) || []).length === 1, 'Patient log A&P has no duplicated demographics');
  await p.locator('#lg-ap').scrollIntoViewIfNeeded();
  await p.screenshot({ path: SHOTS + '/07-log-ap.png' });
  await p.click('#lg-ap-insert');
  const plan = await p.inputValue('#lg-plan');
  ok(plan.length > 0 && !BAD.test(plan), 'Insert saves a clean Plan excerpt: ' + plan);
  ok((await p.inputValue('#lg-apentry')) === t, 'Insert places the clean A&P in the entry box');
  ok(errs.length === 0, 'index: no JS errors ' + errs.join(' | '));

  // ---- Unit board
  const ctx2 = await b.newContext(IPHONE); const p2 = await ctx2.newPage(); const errs2 = watch(p2);
  await p2.goto(BASE + 'board.html'); await p2.waitForSelector('#board');
  ok(await p2.locator('.board-notes-btn').isVisible(), 'Unit board toolbar has Note templates');
  await p2.evaluate(() => { const ex = document.querySelector('#loadExample'); if (ex) ex.click(); });
  await p2.waitForTimeout(600);
  { const un = p2.locator('article.card[data-un-idx]'); ok(!!(await un.count()) && !!(await un.first().locator('button.ap-note-btn').count()), 'unassigned (no room) card has A&P / Note button'); }
  const cards = p2.locator('article.card:not(.empty)');
  if (!(await cards.count())) {
    // add a synthetic patient
    await p2.click('#addPatientBtn').catch(() => {});
  }
  const card = p2.locator('article.card:not(.empty)', { has: p2.locator('button.ap-note-btn') }).first();
  if (await card.count()) {
    if (!(await card.evaluate(e => e.classList.contains('open')))) { await card.locator('.card-head').click(); await p2.waitForTimeout(300); }
    const btn = card.locator('button.ap-note-btn');
    ok(await btn.isVisible(), 'patient card has A&P / Note button');
    const initials = (await card.locator('.ident').innerText().catch(() => '')).trim();
    await btn.click(); await p2.waitForSelector('#notes-sheet:not([hidden])');
    const sheetText = await p2.locator('#notes-sheet').innerText();
    const ini = (initials.match(/\b[A-Z]{2,4}\d{0,2}\b/) || [''])[0];
    ok(!ini || !new RegExp('\\b' + ini + '\\b').test(sheetText.replace(/Initials only[^\n]*/g, '')), 'composer from board shows no initials (' + ini + ')');
    ok(/From the Unit board/.test(sheetText), 'composer shows board context line');
    const ctxAp = await p2.locator('.notes-ctx-ap pre').textContent().catch(() => '');
    ok(ctxAp && !BAD.test(ctxAp), 'A&P drafted from board patient is clean');
    await p2.screenshot({ path: SHOTS + '/08-board-ap-note.png' });
    await p2.click('[data-notes-open="NT-PN-LABOR"]'); await p2.waitForSelector('#notes-preview');
    await p2.click('[data-notes-merge]');
    const pv = await p2.locator('#notes-preview').innerText();
    ok(/PLAN/.test(pv) && !BAD.test(pv), 'board: A&P merged into labor progress note');
    const st = await p2.evaluate(() => JSON.stringify(Object.entries(sessionStorage)) + location.href);
    ok(!/PLAN/.test(st), 'board: nothing passed through sessionStorage or URL');
    await p2.screenshot({ path: SHOTS + '/09-board-labor-progress-merged.png' });
  } else ok(false, 'no occupied board card to test');
  ok(errs2.length === 0, 'board: no JS errors ' + errs2.join(' | '));
  await b.close();
  console.log(`\n${n - f}/${n} browser checks passed`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
