// Doc second clinical pass browser checks (23 Dec 2026): N1, N2, polish 5 & 6 in a real browser. Test site only.
// Run: BASE=http://127.0.0.1:8891/ node tests/v76_doc2_browser.js
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8891/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/dea81-notes-ap-plan/doc2/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const openCards = async p => { const heads = p.locator('button.card-head'); for (let i = 0; i < await heads.count(); i++) { try { if (await heads.nth(i).getAttribute('aria-expanded') === 'false') await heads.nth(i).click(); } catch (_) {} } };
  const preview = async (p, id) => { await p.click('[data-notes-open="' + id + '"]'); await p.waitForSelector('#notes-preview'); return p.locator('#notes-preview').innerText(); };

  // ---------- N1 via Clinician ----------
  const c1 = await b.newContext(IPHONE); const q = await c1.newPage(); const e1 = watch(q);
  await q.goto(BASE + 'index.html#clinician'); await q.waitForSelector('#hpi');
  const clin = async hpi => { await q.fill('#hpi', hpi); await q.click('#go'); await q.waitForTimeout(800); return q.locator('#clin-ap').inputValue().catch(async () => q.locator('#clin-ap').innerText()); };
  for (const h of ['35w0d preeclampsia, severe features ruled out', '35w0d preeclampsia, HELLP ruled out, platelets 180', '35w0d preeclampsia, pulmonary edema ruled out', '35w0d preeclampsia, severe features excluded']) {
    const t = await clin(h);
    ok(t.length > 20 && !/with severe features\.|HELLP syndrome|Plan delivery now/.test(t), 'N1 clinician: "' + h + '" not treated as severe');
  }
  const sev = await clin('35w0d preeclampsia with severe features');
  ok(/Preeclampsia with severe features\./.test(sev), 'N1 clinician: stated severe features still flagged');
  const pec = await clin('PEC with severe features at 35w');
  ok(/PEC with severe features/.test(pec), 'polish 1 clinician: "PEC" kept in assessment');

  // ---------- N2: stale draft must not cross patients ----------
  await q.fill('#hpi', '32 yo G2P1 at 36w2d, BP 165/115, headache'); await q.click('#go'); await q.waitForTimeout(800);
  await q.click('#clin-ap-note'); await q.waitForSelector('#notes-sheet:not([hidden])');
  ok(!!(await q.evaluate(() => window.NotesUI.getDraft())), 'N2: clinician Use in note sets a drafted A&P');
  await q.click('#notes-close'); await q.waitForTimeout(200);
  ok((await q.evaluate(() => window.NotesUI.getDraft())) === null, 'N2: closing the composer clears the drafted A&P');
  // re-draft, then open generic Note templates without closing path (simulate leftover draft)
  await q.click('#clin-ap-note'); await q.waitForSelector('#notes-sheet:not([hidden])');
  await q.evaluate(() => { document.querySelector('#notes-sheet').hidden = true; });
  await q.click('#view-clinician [data-notes-launch], #clin-ap-note ~ [data-notes-launch]'); await q.waitForTimeout(300);
  ok((await q.evaluate(() => window.NotesUI.getDraft())) === null, 'N2: generic "Note templates" launch clears a leftover drafted A&P');
  const g = await preview(q, 'NT-HP-LABOR');
  await q.click('[data-notes-merge]'); await q.waitForTimeout(300);
  const apv = await q.locator('[data-notes-ap]').inputValue();
  ok(!/severe|preeclampsia/i.test(apv), 'N2: Add / merge A&P after generic launch inserts no earlier patient A&P (' + JSON.stringify(apv.slice(0, 40)) + ')');
  ok(/Patient: \[age\]/.test(g), 'N2: generic template opens without patient pre-fill');

  // polish 5 in browser: warning signs editable
  await q.click('#notes-back');
  await preview(q, 'NT-PN-PPVD');
  const wsel = q.locator('#notes-sheet label.notes-lab').filter({ hasText: 'Warning signs reviewed' });
  ok((await wsel.locator('select, input').count()) >= 1, 'polish 5: postpartum warning signs has an editable control');
  ok((await q.locator('#notes-preview').innerText()).split('Depression screen').length - 1 <= 1, 'polish 5: depression screen appears once');
  await preview.call;
  await q.click('#notes-back'); await preview(q, 'NT-OP-ECT');
  const ect = await q.locator('#notes-preview').innerText();
  ok(/Skin prep: \[ \]/.test(ect) && !/Vaginal prep/.test(ect), 'polish 5: laparoscopy op note has skin prep only');
  await q.click('#notes-back'); await preview(q, 'NT-OP-SDC');
  const sdc = await q.locator('#notes-preview').innerText();
  ok(/Vaginal prep: \[ \]/.test(sdc) && !/Skin prep/.test(sdc), 'polish 5: D&C op note has vaginal prep only');
  await q.click('#notes-close');
  ok(e1.length === 0, 'index: no JS errors ' + e1.join(' | '));

  // ---------- Polish 6 + N2 on the Unit board ----------
  const c2 = await b.newContext(IPHONE); const p = await c2.newPage(); const e2 = watch(p);
  await p.goto(BASE + 'board.html?example=1'); await p.waitForTimeout(1500); await openCards(p);
  const laborBtn = p.locator('article.card[data-room="ld:236"] button.ap-note-btn');
  await laborBtn.click(); await p.waitForSelector('#notes-sheet:not([hidden])');
  const before = await preview(p, 'NT-PN-LABOR');
  const filled = /Patient: \[age\] yo G2P0 at 39w0d/.test(before);
  ok(filled, 'board labor progress is pre-filled before clearing');
  await p.click('[data-notes-reset]'); await p.waitForTimeout(300);
  const after = await p.locator('#notes-preview').innerText();
  const vals = await p.locator('#notes-sheet .notes-fields input, #notes-sheet .notes-fields select').evaluateAll(els => els.map(e => e.value).filter(Boolean));
  ok(/Patient: \[age\] yo \[G\/P\]/.test(after) && vals.length === 0, 'polish 6: Clear this template leaves every field blank (filled left: ' + JSON.stringify(vals) + ')');
  ok((await p.locator('#notes-hpi').inputValue()) === '', 'polish 6: inline A&P HPI box blank after clear');
  await p.screenshot({ path: SHOTS + '/01-clear-template-blank.png' });
  await p.click('#notes-back'); await preview(p, 'NT-HP-LABOR');
  ok(/Patient: \[age\] yo G2P0 at 39w0d/.test(await p.locator('#notes-preview').innerText()), 'polish 6: clearing one template does not clear pre-fill of another');
  await p.click('#notes-close'); await p.waitForTimeout(200);
  // room numbers typed into board free text are not passed
  const rc = await p.evaluate(() => { window.NotesUI.openList({ source: 'board', age: '31', gp: 'G2P1', ga: '35w0d', indication: 'preeclampsia, room 240', notes: 'moved from rm 12, LDR 4 later', status: 'stable' }); return window.NotesUI._ctx(); });
  ok(!/room|\brm\b|ldr|240|\b12\b/i.test(JSON.stringify(rc)) && /preeclampsia/.test(rc.indication), 'polish 6: typed room numbers stripped from board free text: ' + JSON.stringify(rc));
  await p.click('#notes-close'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => window.NotesUI.getDraft())) === null, 'N2: board composer close clears drafted A&P');
  await openCards(p);
  await laborBtn.click(); await p.waitForSelector('#notes-sheet:not([hidden])');
  ok((await p.evaluate(() => window.NotesUI._ctx())) != null, 'board context still passed after reopen');
  await p.evaluate(() => { document.querySelector('#notes-sheet').hidden = true; });
  await p.click('button.board-notes-btn[data-notes-launch]'); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.NotesUI.getDraft())) === null && (await p.evaluate(() => window.NotesUI._ctx())) === null, 'N2: board generic Note templates clears draft and context');
  ok(e2.length === 0, 'board: no JS errors ' + e2.join(' | '));

  console.log('\n' + (n - f) + '/' + n + ' browser checks passed');
  await b.close();
  process.exit(f ? 1 : 0);
})();
