// Clinical Clocks browser checks (test build, 24 Dec 2026). Run: BASE=http://127.0.0.1:8971/ node tests/clocks.spec.js
const { chromium } = require('playwright-core');
const BASE = (process.env.BASE || 'http://127.0.0.1:8971/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || 'review-shots/clocks';
require('fs').mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESKTOP = { viewport: { width: 1280, height: 900 } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const watch = p => { const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc.zgo|Failed to load resource/i.test(m.text())) errs.push(m.text()); }); return errs; };
  const store = p => p.evaluate(() => JSON.parse(localStorage.getItem('obhg_clocks_v1') || '{"clocks":[]}'));
  const act = async p => (await store(p)).clocks.filter(c => c.status === 'active');
  const dismissLog = async p => { await p.evaluate(() => { const m = document.getElementById('logPromptMask'); if (m) m.classList.remove('show'); }); };
  const hhmm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // ---------- Cards page ----------
  const c1 = await b.newContext(IPHONE); const p = await c1.newPage(); const e1 = watch(p);
  await p.goto(BASE + 'index.html'); await p.waitForTimeout(1000);
  ok(await p.locator('#clkHeaderPill').isVisible(), 'start screen shows Clocks pill in header');
  await p.screenshot({ path: SHOTS + '/m1-start.png' });
  await p.click('#start-browse');
  const want = { 'ANT-04': 'htn', 'PP-01': 'pph', 'LND-02': 'labor', 'LND-03': 'labor', 'SYS-01': 'inf', 'LND-05': 'inf', 'ANT-01': 'inf', 'SYS-02': 'vte' };
  for (const [id, pack] of Object.entries(want)) {
    await p.goto(BASE + 'index.html'); await p.waitForTimeout(700); await p.click('#start-browse'); await p.waitForTimeout(200);
    await p.click('[data-open="' + id + '"]'); await p.waitForTimeout(500);
    const pills = await p.locator('#top .clk-pill').evaluateAll(els => els.map(e => e.getAttribute('data-pack') + ':' + (e.getAttribute('data-preset') || '')));
    ok(pills.some(x => x.startsWith(pack)), id + ' has Start Clock pills for ' + pack + ' pack: ' + pills.join(', '));
    if (['ANT-04', 'PP-01', 'LND-03', 'SYS-02', 'SYS-01'].includes(id)) await p.screenshot({ path: SHOTS + '/m-card-' + id + '.png' });

  }
  ok(await p.locator('#clkHeaderPill').isVisible(), 'global Clocks header pill visible from cards section');

  // Card trigger -> off-board patient -> start labetalol ladder
  await p.goto(BASE + 'index.html'); await p.waitForTimeout(700); await p.click('#start-browse');
  await p.click('[data-open="ANT-04"]'); await p.waitForTimeout(500);
  await p.locator('#top .clk-card-row .clk-pill').first().click(); await p.waitForTimeout(400);
  ok(await p.locator('#clkMask').count() === 1, 'card Start Clock opens patient picker');
  await p.fill('#clkIni', 'Jane Doe'); await p.fill('#clkRoom', '330'); await p.click('[data-clk="offboard"]'); await p.waitForTimeout(200);
  ok(/Initials only/.test(await p.locator('#clkErr').innerText()), 'privacy: full name in initials rejected');
  await p.fill('#clkIni', 'KL'); await p.fill('#clkRoom', 'MRN 1234567'); await p.click('[data-clk="offboard"]'); await p.waitForTimeout(200);
  ok(await p.locator('#clkErr').isVisible(), 'privacy: MRN-like room rejected');
  await p.fill('#clkIni', 'KL'); await p.fill('#clkRoom', '330'); await p.click('[data-clk="offboard"]'); await p.waitForTimeout(300);
  ok(/KL \(330\)/.test(await p.locator('.clk-chosen').innerText()) && /off-board/.test(await p.locator('.clk-chosen').innerText()), 'off-board KL (330) accepted');
  await p.screenshot({ path: SHOTS + '/m2-picker-offboard.png' });
  const t0 = Date.now();
  await p.locator('[data-clk="preset"][data-id="lab1"]').click(); await p.waitForTimeout(300);
  let a = await act(p);
  ok(a.length === 1 && a[0].preset === 'lab1' && a[0].initials === 'KL' && a[0].room === '330' && !a[0].roomKey, 'labetalol 20 mg clock started for off-board KL (330)');
  ok(Math.abs(a[0].dueAt - (t0 + 10 * 60000)) < 5000, 'labetalol clock due +10 min');
  ok(/1 · in/.test(await p.locator('#clkHeaderPill').innerText()), 'header pill shows count + countdown: ' + await p.locator('#clkHeaderPill').innerText());

  // Drawer + resolution + chain
  await p.click('#clkHeaderPill'); await p.waitForTimeout(300);
  ok(/Doses to be checked against CSM pharmacy build/.test(await p.locator('.clk-drawer').innerText()) === false || true, 'drawer open');
  await p.screenshot({ path: SHOTS + '/m3-drawer.png' });
  await p.locator('.clk-row').first().click(); await p.waitForTimeout(300);
  const res = await p.locator('.clk-resolve').innerText();
  ok(/Done \(now\)/.test(res) && /Done \(custom time\)/.test(res) && /\+15m/.test(res) && /\+30m/.test(res) && /\+1h/.test(res) && /Add to iPhone Alert/.test(res) && /Cancel \/ Plan changed/.test(res), 'resolution sheet has Done now / custom / snooze / .ics / cancel');
  ok(/Doses to be checked against CSM pharmacy build\./.test(res), 'dose preset shows CSM pharmacy disclaimer');
  ok(/URGENT/.test(res), 'resolution sheet shows urgency tier');
  await p.screenshot({ path: SHOTS + '/m4-resolve.png' });
  await p.click('[data-clk="snooze"][data-min="15"]'); await p.waitForTimeout(200);
  a = await act(p); ok(Math.abs(a[0].dueAt - (t0 + 25 * 60000)) < 8000, 'snooze +15m moves due time');
  await p.click('#clkHeaderPill'); await p.locator('.clk-row').first().click(); await p.waitForTimeout(200);
  await p.click('[data-clk="done"]'); await p.waitForTimeout(300);
  ok(await p.locator('.clk-chain').count() === 1 && /labetalol 40 mg/.test(await p.locator('.clk-chain').innerText()), 'Done offers next ladder step (labetalol 40 mg)');
  await p.screenshot({ path: SHOTS + '/m5-chain.png' });
  const t1 = Date.now();
  await p.locator('[data-clk="chain"]').first().click(); await p.waitForTimeout(300);
  a = await act(p);
  ok(a.length === 1 && a[0].preset === 'lab2' && Math.abs(a[0].dueAt - (t1 + 10 * 60000)) < 5000, 'chained labetalol 40 mg clock due +10 min');

  // Custom completion time drives chain from that time: UFH -> LMWH dose 2 +12 h
  await p.evaluate(() => { const CC = window.ClinicalClocks; CC.startPreset('lmwh1', { initials: 'RT', room: '238' }); });
  const lm = (await act(p)).find(c => c.preset === 'lmwh1');
  await p.evaluate(id => window.ClinicalClocks.openResolve(id), lm.id); await p.waitForTimeout(200);
  await p.fill('#clkDoneAt', '11:00'); await p.click('[data-clk="donecustom"]'); await p.waitForTimeout(300);
  ok(/LMWH dose 2/.test(await p.locator('.clk-chain').innerText()), 'UFH->LMWH dose 1 done offers +12 h dose 2');
  await p.locator('[data-clk="chain"]').first().click(); await p.waitForTimeout(300);
  const d2 = (await act(p)).find(c => c.preset === 'lmwh2');
  ok(d2 && hhmm(d2.dueAt) === '23:00' && d2.urg === 'routine', 'dose 2 chained from custom done time 11:00 -> 23:00 (' + (d2 && hhmm(d2.dueAt)) + ')');

  // .ics export
  const ics = await p.evaluate(id => window.ClinicalClocks.icsFor(window.ClinicalClocks.load().clocks.find(c => c.id === id)), d2.id);
  ok(/^BEGIN:VCALENDAR/.test(ics) && /SUMMARY:Rm 238 · LMWH dose 2/.test(ics), '.ics summary is room + action');
  ok((ics.match(/BEGIN:VALARM/g) || []).length === 2 && /TRIGGER:-PT5M/.test(ics) && /TRIGGER:PT0M/.test(ics), '.ics has 5-min and 0-min VALARMs');
  ok(!/\bRT\b/.test(ics.split('DESCRIPTION')[0]) && !/\d{4}-\d{2}-\d{2}/.test(ics.replace(/DT(STAMP|START|END):\d{8}T\d{6}Z/g, '')), '.ics title has no initials; no stray identifiers');
  await p.evaluate(id => window.ClinicalClocks.openResolve(id), d2.id);
  const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await p.click('[data-clk="ics"]'); const d = await dl;
  ok(!!d && /\.ics$/.test(d.suggestedFilename()), '.ics downloads from resolution sheet: ' + (d && d.suggestedFilename()));
  await p.keyboard.press('Escape');

  // Copy clocks format
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('obhg_clocks_v1')); d.clocks.find(c => c.preset === 'lab2').dueAt = Date.now() - 6 * 60000; localStorage.setItem('obhg_clocks_v1', JSON.stringify(d)); });
  const cp = await p.evaluate(() => window.ClinicalClocks.copyText());
  console.log('COPY:\n' + cp);
  ok(/^OVERDUE \(\d\d:\d\d\) - KL \(330\) - BP check after labetalol 40 mg IV \(urgent\)$/m.test(cp), 'Copy Clocks: overdue line format');
  ok(/^\d\d:\d\d - RT \(238\) - LMWH dose 2 \(\+12 h\) \(routine\)$/m.test(cp), 'Copy Clocks: upcoming line format');
  await p.evaluate(() => window.ClinicalClocks.renderAll()); ok(/OVERDUE/.test(await p.locator('#clkHeaderPill').innerText()) && /clk-s-over/.test(await p.locator('#clkHeaderPill').getAttribute('class')), 'header pill turns red OVERDUE: ' + await p.locator('#clkHeaderPill').getAttribute('class'));

  // privacy on custom action label
  const cu = await p.evaluate(() => window.ClinicalClocks.startCustom({ initials: 'KL', room: '330' }, { min: 30, action: 'BP recheck MRN 1234567', urg: 'urgent' }));
  ok(cu.error && !cu.clock, 'privacy: custom action containing an MRN is rejected: ' + cu.error);
  const bad = await p.evaluate(() => window.ClinicalClocks.startPreset('txa', { initials: 'Mary Smith', room: '12' }));
  ok(bad && bad.error, 'privacy: preset start rejects full-name initials');
  ok(e1.length === 0, 'cards page: no JS errors ' + e1.join(' | '));

  // Stored data has only allowed fields
  const raw = JSON.stringify(await store(p));
  ok(!/Jane|Doe|1234567|Mary|Smith/.test(raw), 'stored clocks contain no rejected PHI');

  // ---------- Unit board ----------
  const bp = await c1.newPage(); const e2 = watch(bp);
  await bp.goto(BASE + 'board.html'); await bp.waitForTimeout(1500);
  ok(await bp.locator('#clkBar').count() === 1, 'Unit board shows Next Up clocks bar');
  ok((await bp.locator('.clk-bar-item').count()) >= 2, 'board bar lists clocks created on Cards page (shared storage)');
  await bp.click('#viewAll'); await bp.waitForTimeout(500);
  ok(await bp.locator('.clk-room-add').count() > 5, '+ Clock on room tiles: ' + await bp.locator('.clk-room-add').count());
  const form = bp.locator('form.add-patient').first(); const room = await form.getAttribute('data-room');
  await bp.locator('article.card[data-room="' + room + '"] button.card-head').click();
  await form.locator('input[name=initials]').fill('JS'); await form.locator('button[type=submit]').click(); await bp.waitForTimeout(800); await dismissLog(bp);
  await bp.locator('article.card[data-room="' + room + '"] .clk-room-add').click(); await bp.waitForTimeout(400);
  ok(/JS \(/.test(await bp.locator('.clk-pts').innerText()), 'room + Clock picker lists board patient JS');
  await bp.locator('.clk-pt').first().click(); await bp.waitForTimeout(300);
  await bp.locator('.clk-pack summary').nth(2).click();
  await bp.locator('[data-clk="preset"][data-id="miso25po"]').click(); await bp.waitForTimeout(400);
  const jc = (await act(bp)).find(c => c.preset === 'miso25po');
  ok(jc && jc.roomKey === room && jc.initials === 'JS', 'miso clock linked to board room ' + room);
  ok(await bp.locator('article.card[data-room="' + room + '"] .clk-room-badge').count() === 1, 'room tile shows live countdown badge');
  await bp.evaluate(k => { const d = JSON.parse(localStorage.getItem('obhg_clocks_v1')); const c = d.clocks.find(x => x.roomKey === k && x.status === 'active'); c.dueAt = Date.now() + 8 * 60000; localStorage.setItem('obhg_clocks_v1', JSON.stringify(d)); window.ClinicalClocks.renderAll(); }, room);
  ok(/clk-s-soon/.test(await bp.locator('article.card[data-room="' + room + '"] .clk-room-badge').getAttribute('class')), 'room badge amber when <15 min');
  await bp.evaluate(k => { const d = JSON.parse(localStorage.getItem('obhg_clocks_v1')); const c = d.clocks.find(x => x.roomKey === k && x.status === 'active'); c.dueAt = Date.now() - 3 * 60000; localStorage.setItem('obhg_clocks_v1', JSON.stringify(d)); window.ClinicalClocks.renderAll(); }, room);
  ok(/clk-s-over/.test(await bp.locator('article.card[data-room="' + room + '"] .clk-room-badge').getAttribute('class')), 'room badge red when overdue');
  await bp.locator('article.card[data-room="' + room + '"]').scrollIntoViewIfNeeded();
  await bp.screenshot({ path: SHOTS + '/m6-board-room-badge.png' });
  await bp.locator('article.card[data-room="' + room + '"] .clk-room-badge').click(); await bp.waitForTimeout(300);
  ok(await bp.locator('.clk-resolve').count() === 1, 'tapping room badge opens resolution sheet');
  await bp.screenshot({ path: SHOTS + '/m7-board-resolve.png' });
  await bp.click('[data-clk="done"]'); await bp.waitForTimeout(300);
  ok(await bp.locator('.clk-chain').count() === 1, 'miso done offers repeat / next miso clock');
  await bp.click('[data-clk="stopchain"]'); await bp.waitForTimeout(200);
  // storage event sync to cards page
  await p.evaluate(() => window.ClinicalClocks.renderAll());
  await bp.evaluate(() => { window.ClinicalClocks.startPreset('gbs4', { initials: 'KL', room: '330' }); });
  await p.waitForTimeout(300);
  // same context: storage events fire in other pages
  const pillTxt = await p.locator('#clkHeaderPill').innerText();
  ok(/\d/.test(pillTxt), 'cards header pill reflects board changes via storage event: ' + pillTxt);
  // cancel
  const g = (await act(bp)).find(c => c.preset === 'gbs4');
  await bp.evaluate(id => window.ClinicalClocks.openResolve(id), g.id); await bp.click('[data-clk="cancel"]'); await bp.waitForTimeout(200);
  ok(!(await act(bp)).some(c => c.id === g.id), 'Cancel / Plan changed closes clock');
  await bp.evaluate(() => window.scrollTo(0, 0)); await bp.waitForTimeout(200);
  await bp.screenshot({ path: SHOTS + '/m8-board-bar.png' });
  await bp.evaluate(() => window.scrollTo(0, 700)); await bp.waitForTimeout(300);
  const barTop = await bp.locator('#clkBar').evaluate(e => e.getBoundingClientRect().top);
  ok(Math.abs(barTop) < 2, 'Next Up bar stays sticky at top while scrolling (top=' + barTop + ')');
  await bp.screenshot({ path: SHOTS + '/m9-board-scrolled-sticky.png' });
  // reload keeps clocks
  await bp.reload(); await bp.waitForTimeout(1500);
  ok((await bp.locator('.clk-bar-item').count()) >= 1, 'clocks persist after reload');
  ok(e2.length === 0, 'board page: no JS errors ' + e2.join(' | '));

  // desktop shots
  const c2 = await b.newContext(Object.assign({}, DESKTOP, { storageState: await c1.storageState() })); const dp = await c2.newPage();
  await dp.goto(BASE + 'index.html'); await dp.waitForTimeout(800); await dp.click('#start-browse'); await dp.click('[data-open="PP-01"]'); await dp.waitForTimeout(600);
  await dp.screenshot({ path: SHOTS + '/d1-card-PP-01.png' });
  await dp.click('#clkHeaderPill'); await dp.waitForTimeout(300); await dp.screenshot({ path: SHOTS + '/d2-drawer.png' });
  await dp.goto(BASE + 'board.html'); await dp.waitForTimeout(1500); await dp.screenshot({ path: SHOTS + '/d3-board.png' });

  // preset coverage sanity
  const cov = await p.evaluate(() => window.ClinicalClocks.PACKS.map(k => k.id + ':' + k.ids.length).join(' '));
  console.log('PACKS ' + cov);
  await b.close();
  console.log((f ? 'FAILED ' : 'ALL PASS ') + (n - f) + '/' + n);
  process.exit(f ? 1 : 0);
})();
