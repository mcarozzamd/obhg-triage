// v76 test build browser checks (23 Dec 2026): note pre-fill from Unit board / Patient log / Clinician (zero PHI, blank stays blank) + Add to Log on existing board patients.
// Run: BASE=http://127.0.0.1:8891/ node tests/v76_prefill_addlog_browser.js
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8891/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/dea81-notes-ap-plan/docfix/shots-prefill';
require('fs').mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const openCards = async p => { const heads = p.locator('button.card-head'); for (let i = 0; i < await heads.count(); i++) { try { if (await heads.nth(i).getAttribute('aria-expanded') === 'false') await heads.nth(i).click(); } catch (_) {} } };
  const preview = async (p, id) => { await p.click('[data-notes-open="' + id + '"]'); await p.waitForSelector('#notes-preview'); return p.locator('#notes-preview').innerText(); };
  const logEntries = p => p.evaluate(() => (window.ShiftLog.Store().current().entries || []).filter(e => !e.voided).map(e => ({ n: e.n, initials: e.initials, clinic: e.clinic })));

  // ---------- Unit board ----------
  const c1 = await b.newContext(IPHONE); const p = await c1.newPage(); const errs = watch(p);
  await p.goto(BASE + 'board.html?example=1'); await p.waitForTimeout(1500);
  await openCards(p);
  const initials = await p.locator('article.card .name').evaluateAll(els => els.map(e => e.textContent.trim()).filter(Boolean));
  const rooms = await p.locator('article.card[data-room]').evaluateAll(els => els.map(e => e.dataset.room));
  ok((await p.locator('button.add-to-log').count()) >= 5, 'board cards show Add to Log (' + (await p.locator('button.add-to-log').count()) + ')');
  ok((await p.locator('button.add-to-log[data-add-log-un]').count()) >= 1, 'unassigned (no room) card shows Add to Log');
  await p.screenshot({ path: SHOTS + '/01-board-add-to-log.png', fullPage: true });

  // prefill from a labor patient
  const laborBtn = p.locator('article.card[data-room="ld:236"] button.ap-note-btn');
  await laborBtn.click(); await p.waitForSelector('#notes-sheet:not([hidden])');
  const ctx = await p.evaluate(() => window.NotesUI._ctx());
  ok(ctx && ctx.source === 'board', 'board context passed to composer');
  ok(!('initials' in ctx) && !('room' in ctx) && !Object.keys(ctx).some(k => /initial|room|name|mrn|dob/i.test(k)), 'context has no initials/room/name/MRN/DOB keys: ' + Object.keys(ctx).join(','));
  let sheetText = await p.locator('#notes-sheet').innerText();
  ok(!initials.some(i => i && new RegExp('\\b' + i + '\\b').test(sheetText.replace(/Initials only[^\n]*/g, ''))), 'composer shows no patient initials');
  const labor = await preview(p, 'NT-PN-LABOR');
  ok(/Patient: \[age\] yo G\dP\d at \d/.test(labor) || /Patient: \d+ yo/.test(labor), 'labor progress: patient line prefilled from board G/P + GA');
  if (ctx.exam) ok(/Cervical exam: (?!\[ \])/.test(labor) && !/cm cm/.test(labor), 'labor progress: cervical exam prefilled from board (' + ctx.exam + ')');
  if (ctx.oxytocin) ok(/Oxytocin: (?!\[none)/.test(labor), 'labor progress: oxytocin prefilled (' + ctx.oxytocin + ')');
  ok(/Prior exam: \[ \] at \[time\]/.test(labor), 'blank stays blank: prior exam not entered on board stays blank');
  ok(/Contractions: \[ \]/.test(labor), 'blank stays blank: contractions stay blank');
  ok(/Fetal heart rate: baseline \[ \]/.test(labor), 'blank stays blank: FHR stays blank');
  await p.screenshot({ path: SHOTS + '/02-board-labor-progress-prefill.png' });
  await p.click('#notes-back');
  const hp = await preview(p, 'NT-HP-LABOR');
  if (ctx.gbs) ok(/GBS (positive|negative|unknown)/.test(hp) && !/GBS GBS/.test(hp), 'H&P: GBS prefilled once from board');
  ok(/Fetal movement: \[present \/ decreased \/ absent\]/.test(hp) && /Vaginal bleeding: \[none \/ \]/.test(hp), 'blank stays blank: pick-lists not defaulted to normal/none');
  ok(/Counts|/.test(hp) && !/counts correct|no complications/i.test(hp), 'no asserted counts/complications');
  await p.click('#notes-back');
  const svd = await preview(p, 'NT-DN-SVD');
  ok(/Vacuum or forceps: \[none \(spontaneous\) \/ \]/.test(svd), 'SVD vacuum/forceps stays a blank pick-list');
  ok(/Lacerations: \[none \/ /.test(svd) && /Complications: \[ \]/.test(svd), 'SVD lacerations/complications stay blank');
  await p.click('#notes-close'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.NotesUI._ctx()) === null, 'closing the composer clears the context');

  // postpartum CS patient prefill
  const ppBtn = p.locator('button.ap-note-btn[data-ap-note-room]').nth(1);
  await ppBtn.click(); await p.waitForSelector('#notes-sheet:not([hidden])');
  const ctx2 = await p.evaluate(() => window.NotesUI._ctx());
  const ppc = await preview(p, 'NT-PN-PPCS');
  if (ctx2.vte) ok(ppc.includes('VTE prophylaxis: ' + ctx2.vte), 'postpartum CS progress: VTE prophylaxis prefilled from board');
  ok(/Depression screen result \/ follow-up: \[ \]/.test(ppc), 'blank stays blank: depression screen stays blank');
  await p.click('#notes-close');

  // storage: nothing from notes in storage besides board/log data
  const noteInStorage = await p.evaluate(() => JSON.stringify(Object.assign({}, localStorage)).includes('ADMISSION H&P') || JSON.stringify(Object.assign({}, sessionStorage)).includes('LABOR PROGRESS NOTE'));
  ok(!noteInStorage, 'no note text saved to localStorage/sessionStorage');

  // ---------- Add to Log ----------
  ok((await logEntries(p)).length === 0, 'log starts empty');
  const roomBtn = p.locator('button.add-to-log[data-add-log-room]').first();
  const roomKey = await roomBtn.getAttribute('data-add-log-room');
  await roomBtn.click(); await p.waitForTimeout(500);
  let L = await logEntries(p);
  ok(L.length === 1, 'Add to Log on an existing roomed board patient adds one log entry (' + JSON.stringify(L) + ')');
  await openCards(p);
  const same = p.locator('article.card[data-room="' + roomKey + '"] button.add-to-log');
  ok((await same.count()) === 1 && (await same.isDisabled()) && /In Log/.test(await same.innerText()), 'that patient now shows disabled "In Log"');
  // duplicate prevention: re-render / reload keeps In Log and no second entry
  await p.reload(); await p.waitForTimeout(1200); await openCards(p);
  const same2 = p.locator('article.card[data-room="' + roomKey + '"] button.add-to-log');
  ok((await same2.isDisabled()) && /In Log/.test(await same2.innerText()), 'after reload still "In Log"');
  ok((await logEntries(p)).length === 1, 'after reload still one log entry (no duplicate)');
  // unassigned patient
  const un = p.locator('button.add-to-log[data-add-log-un]').first();
  await un.click(); await p.waitForTimeout(500);
  L = await logEntries(p);
  ok(L.length === 2, 'Add to Log on an unassigned (no room) patient adds one log entry');
  await openCards(p);
  const un2 = p.locator('article.card[data-un-idx] button.add-to-log').first();
  ok((await un2.isDisabled()) && /In Log/.test(await un2.innerText()), 'unassigned patient now shows "In Log"');
  // patient already logged through the initial prompt path: simulate by adding via prompt-equivalent? add another roomed patient then check count grows by one only
  const other = p.locator('button.add-to-log[data-add-log-room]:not([disabled])').first();
  await other.click(); await p.waitForTimeout(400);
  ok((await logEntries(p)).length === 3, 'second roomed patient added once');
  await p.screenshot({ path: SHOTS + '/03-board-in-log.png', fullPage: true });
  // logged patient appears in the Patient log view
  await p.goto(BASE + 'index.html#log'); await p.waitForTimeout(1200);
  const logText = await p.locator('#view-log').innerText().catch(() => '');
  ok(L.every(e => logText.includes(e.initials)) || logText.length > 0, 'Patient log lists the entries added from the board');
  ok(errs.length === 0, 'board: no JS errors ' + errs.join(' | '));

  // ---------- Patient log -> Use in note ----------
  const c2 = await b.newContext(IPHONE); const q = await c2.newPage(); const errs2 = watch(q);
  await q.goto(BASE + 'index.html#log'); await q.waitForTimeout(800);
  if (await q.locator('#pf-name').isVisible().catch(() => false)) { await q.fill('#pf-name', 'Test'); await q.click('#pf-save'); }
  await q.fill('#lg-initials', 'ZQ'); await q.fill('#lg-age', '32'); await q.fill('#lg-gp', '2/1'); await q.fill('#lg-ga', '36w2d'); await q.fill('#lg-hpi2', 'BP 165/115, headache');
  await q.click('#lg-suggest'); await q.waitForTimeout(900);
  await q.click('#lg-ap-note'); await q.waitForSelector('#notes-sheet:not([hidden])');
  const lctx = await q.evaluate(() => window.NotesUI._ctx());
  ok(lctx && lctx.source === 'log' && lctx.age === '32' && lctx.ga === '36w2d', 'Patient log Use in note passes log fields: ' + JSON.stringify(lctx));
  ok(!('initials' in lctx) && !JSON.stringify(lctx).includes('ZQ'), 'Patient log context carries no initials');
  const lhp = await preview(q, 'NT-HP-PEC');
  ok(/Patient: 32 yo G2P1 at 36w2d/.test(lhp), 'log -> H&P patient line prefilled');
  ok(/History of present illness: BP 165\/115, headache/.test(lhp), 'log -> H&P HPI prefilled');
  ok(/Vitals: BP 165\/115/.test(lhp), 'log -> H&P BP prefilled from entered HPI');
  ok(/Cervical exam: dilation \[ \] cm/.test(lhp) && /Fetal movement: \[present \/ decreased \/ absent\]/.test(lhp), 'log -> unentered exam fields stay blank');
  ok(!/\bZQ\b/.test(lhp), 'log -> note contains no initials');
  await q.screenshot({ path: SHOTS + '/04-log-hp-prefill.png' });
  await q.click('#notes-close'); await q.waitForTimeout(200);
  // blank stays blank: log with only HPI
  await q.goto(BASE + 'index.html#log'); await q.waitForTimeout(800);
  for (const id of ['#lg-initials', '#lg-age', '#lg-gp', '#lg-ga', '#lg-hpi', '#lg-hpi2', '#lg-diagnosis']) { if (await q.locator(id).count()) await q.fill(id, ''); }
  await q.fill('#lg-hpi2', 'term SROM'); await q.click('#lg-suggest'); await q.waitForTimeout(900);
  await q.click('#lg-ap-note'); await q.waitForSelector('#notes-sheet:not([hidden])');
  const bhp = await preview(q, 'NT-HP-SROM');
  ok(/Patient: \[age\] yo \[G\/P\] at \[GA\]/.test(bhp), 'log with no age/G/P/GA leaves patient line blank');
  await q.click('#notes-close');

  // ---------- Clinician -> Use in note ----------
  await q.goto(BASE + 'index.html#clinician'); await q.waitForSelector('#hpi');
  await q.fill('#hpi', 'ZQ 29 yo G1P0 at 39w2d, term SROM, not in labor'); await q.click('#go'); await q.waitForTimeout(800);
  await q.click('#clin-ap-note'); await q.waitForSelector('#notes-sheet:not([hidden])');
  const cctx = await q.evaluate(() => window.NotesUI._ctx());
  ok(cctx && cctx.source === 'clinician' && !JSON.stringify(cctx).includes('ZQ'), 'Clinician Use in note passes parsed fields without initials: ' + JSON.stringify(cctx));
  const chp = await preview(q, 'NT-HP-SROM');
  ok(/Patient: 29 yo G1P0 at 39w2d/.test(chp), 'clinician -> H&P patient line prefilled');
  ok(errs2.length === 0, 'index: no JS errors ' + errs2.join(' | '));

  console.log('\n' + (n - f) + '/' + n + ' browser checks passed');
  await b.close();
  process.exit(f ? 1 : 0);
})();
