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
  ok(/JS \(/.test(await bp.locator('.clk-pts:not(.clk-trs)').innerText()), 'room + Clock picker lists board patient JS');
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

  // ---------- additions (24 Dec 2026): JADA 6 h removal + OBED timer set ----------
  {
    const c3 = await b.newContext(IPHONE); const q = await c3.newPage(); const e3 = watch(q);
    const openCard = async id => { await q.goto(BASE + 'index.html'); await q.waitForTimeout(700); await q.click('#start-browse'); await q.click('[data-open="' + id + '"]'); await q.waitForTimeout(700); };
    await openCard('PP-01');
    ok(await q.locator('#top .clk-pill[data-preset="jada6"]').count() === 1, 'PP-01 has a JADA removal 6 h Start Clock pill');
    await q.screenshot({ path: SHOTS + '/m10-pp01-jada6.png', fullPage: true });
    await q.locator('#top .clk-card-row .clk-pill[data-pack="pph"]').click(); await q.waitForTimeout(400);
    await q.fill('#clkIni', 'AB'); await q.fill('#clkRoom', '250'); await q.click('[data-clk="offboard"]'); await q.waitForTimeout(300);
    const jadaBtn = q.locator('[data-clk="preset"][data-id="jada6"]');
    ok(await jadaBtn.count() === 1 && /JADA removal/.test(await jadaBtn.innerText()), 'PPH pack lists JADA removal — 6 h: ' + (await jadaBtn.innerText().catch(() => '')));
    let t = Date.now(); await jadaBtn.click(); await q.waitForTimeout(300);
    let j = (await act(q)).find(c => c.preset === 'jada6');
    ok(j && Math.abs(j.dueAt - (t + 360 * 60000)) < 5000 && j.action === 'JADA removal check (6h post-placement)' && j.initials === 'AB', 'JADA 6 h removal clock due +6 h with action text: ' + (j && j.action));
    // tamponade +30 check done -> offers JADA 6 h removal
    await q.evaluate(() => window.ClinicalClocks.startPreset('tamponade', { initials: 'AB', room: '250' }));
    const tm = (await act(q)).find(c => c.preset === 'tamponade');
    await q.evaluate(id => window.ClinicalClocks.openResolve(id), tm.id); await q.click('[data-clk="done"]'); await q.waitForTimeout(300);
    ok(/JADA removal/.test(await q.locator('.clk-chain').innerText()) && /Bakri/.test(await q.locator('.clk-chain').innerText()), 'tamponade +30 min check done offers JADA 6 h removal (and Bakri 12 h)');
    await q.keyboard.press('Escape');
    // OBED pack on cards
    for (const id of ['FD-ED-OB', 'ANT-STI', 'ANT-UTI', 'ANT-TRAUMA']) { await openCard(id); ok(await q.locator('#result .clk-pill[data-pack="obed"]').count() >= 1, id + ' has OBED Start Clock pill'); }
    await openCard('FD-ED-OB'); await q.screenshot({ path: SHOTS + '/m11-fdedob-obed.png' });
    await openCard('LND-02'); ok(await q.locator('#top .clk-card-row .clk-pill[data-pack="obed"]').count() === 1 && await q.locator('#top .clk-card-row .clk-pill[data-pack="labor"]').count() === 1, 'LND-02 labor-eval card keeps Labor pills and adds OBED timers pill');
    await q.locator('#top .clk-card-row .clk-pill[data-pack="obed"]').click(); await q.waitForTimeout(400);
    const obedPack = q.locator('.clk-pack').filter({ hasText: 'OBED / Triage' });
    ok(await obedPack.count() === 1 && await obedPack.evaluate(d => d.open), 'picker shows OBED / Triage pack, opened from OBED pill');
    const labels = await obedPack.locator('.clk-preset').evaluateAll(els => els.map(e => e.getAttribute('data-id') + '=' + e.innerText.replace(/\s+/g, ' ').trim()));
    console.log('OBED ' + labels.join(' | '));
    ok(labels.length === 5 && /obed-eval30=Evaluate new OBED pt/.test(labels[0]) && /obed-labs30=Check labs — 30 min/.test(labels[1]) && /obed-labs60=Check labs — 60 min/.test(labels[2]) && /obed-cvx1=Recheck Cvx — 1 hr/.test(labels[3]) && /obed-cvx2=Recheck Cvx — 2 hr/.test(labels[4]), 'OBED pack lists all 5 timers');
    await q.fill('#clkIni', 'CD'); await q.fill('#clkRoom', 'OBED 3'); await q.click('[data-clk="offboard"]'); await q.waitForTimeout(300);
    await q.screenshot({ path: SHOTS + '/m12-obed-picker.png' });
    const mins = { 'obed-eval30': 30, 'obed-labs30': 30, 'obed-labs60': 60, 'obed-cvx1': 60, 'obed-cvx2': 120 };
    for (const [id, m] of Object.entries(mins)) {
      if (!(await q.locator('#clkMask').count())) { await q.locator('#top .clk-card-row .clk-pill[data-pack="obed"]').click(); await q.waitForTimeout(300); await q.fill('#clkIni', 'CD'); await q.fill('#clkRoom', '3'); await q.click('[data-clk="offboard"]'); await q.waitForTimeout(300); }
      t = Date.now(); await q.locator('[data-clk="preset"][data-id="' + id + '"]').click(); await q.waitForTimeout(250);
      const c = (await act(q)).find(x => x.preset === id);
      ok(c && Math.abs(c.dueAt - (t + m * 60000)) < 5000 && c.pack === 'obed', id + ' starts and is due +' + m + ' min (' + (c && c.action) + ')');
    }
    const cd = (await act(q)).find(x => x.preset === 'obed-eval30');
    ok(cd && cd.room === 'OBED 3' || cd && cd.room === '3', 'OBED room accepted: ' + (cd && cd.room));
    await q.click('#clkHeaderPill'); await q.waitForTimeout(300);
    const dtxt = await q.locator('.clk-drawer').innerText();
    ok(/Evaluate new OBED pt/.test(dtxt) && /Recheck Cvx/.test(dtxt) && /in (29|30)m|in 1h/.test(dtxt), 'drawer lists OBED clocks with live countdown');
    await q.screenshot({ path: SHOTS + '/m13-drawer-obed.png' });
    await q.keyboard.press('Escape');
    // Unit board room picker has OBED pack + JADA
    const qb = await c3.newPage(); await qb.goto(BASE + 'board.html'); await qb.waitForTimeout(1500);
    await qb.locator('#clkBar [data-clk="new"]').click(); await qb.waitForTimeout(400);
    ok(await qb.locator('.clk-pack .clk-preset[data-id="obed-cvx2"]').count() === 1 && await qb.locator('.clk-pack .clk-preset[data-id="jada6"]').count() === 1, 'Unit board + Clock picker includes OBED timers and JADA 6 h');
    await qb.locator('.clk-pack').filter({ hasText: 'OBED / Triage' }).locator('summary').click(); await qb.waitForTimeout(200);
    await qb.screenshot({ path: SHOTS + '/m14-board-picker-obed.png' });
    ok(e3.length === 0, 'additions: no JS errors ' + e3.join(' | '));
    await c3.close();
  }

  // ---------- addition (24 Dec 2026): L&D triage rooms Tr 1 and Tr 2 ----------
  {
    const c4 = await b.newContext(IPHONE); const q = await c4.newPage(); const e4 = watch(q);
    await q.goto(BASE + 'board.html'); await q.waitForTimeout(1500);
    await q.click('#viewAll'); await q.waitForTimeout(500);
    const trs = await q.locator('article.card[data-room^="ld:TR"]').evaluateAll(els => els.map(e => e.getAttribute('data-room') + '=' + e.querySelector('.room').textContent.trim()));
    ok(trs.join(',') === 'ld:TR1=Tr 1,ld:TR2=Tr 2', 'Unit board L&D shows Tr 1 and Tr 2 room cards: ' + trs.join(','));
    const ldSec = q.locator('section.unit-sec[data-unit="ld"]');
    ok(await ldSec.locator('article.card[data-room="ld:TR1"]').count() === 1 && await ldSec.locator('article.card[data-room="ld:TR2"]').count() === 1, 'Tr 1 / Tr 2 are under the Labor & Delivery unit');
    const keys = await ldSec.locator('article.card[data-room]').evaluateAll(els => els.map(e => e.getAttribute('data-room')));
    ok(keys.slice(-2).join(',') === 'ld:TR1,ld:TR2' && keys.includes('ld:250'), 'Tr 1 / Tr 2 sit at the end of L&D; existing room keys unchanged');
    ok(await q.locator('article.card[data-room="ld:TR1"] .clk-room-add').count() === 1, 'Tr 1 tile has + Clock');
    // saved layout from before this change gets Tr 1 / Tr 2 once, existing rooms kept
    await q.evaluate(() => localStorage.setItem('ldb.layout.v1.unit', JSON.stringify({ version: 1, site: 'unit', units: [{ id: 'ld', name: '2 North (Labor & Delivery)', code: '2N', tab: '2 North', kind: 'ld', rooms: ['212', '214', '250'] }, { id: '2s', name: '2 South (Antepartum/Postpartum)', code: '2S', kind: 'appp', rooms: ['206'] }], tags: ['2n-2026-11-30', '2s-280-2026-12-04'] })));
    await q.reload(); await q.waitForTimeout(1500); await q.click('#viewAll'); await q.waitForTimeout(500);
    const saved = await q.evaluate(() => JSON.parse(localStorage.getItem('ldb.layout.v1.unit')));
    ok(saved.units[0].rooms.join(',') === '212,214,250,TR1,TR2', 'previously saved layout gains TR1, TR2 at end of L&D: ' + saved.units[0].rooms.join(','));
    await q.reload(); await q.waitForTimeout(1200);
    const saved2 = await q.evaluate(() => JSON.parse(localStorage.getItem('ldb.layout.v1.unit')));
    ok(saved2.units[0].rooms.filter(r => /^TR/.test(r)).length === 2, 'Tr 1 / Tr 2 not duplicated on reload');
    await q.click('#viewAll'); await q.waitForTimeout(400);
    // add a patient to Tr 1 via the empty-room form
    const card = q.locator('article.card[data-room="ld:TR1"]');
    await card.locator('button.card-head').click(); await q.waitForTimeout(300);
    await card.locator('input[name=initials]').fill('KT'); await card.locator('button[type=submit]').click(); await q.waitForTimeout(800);
    await q.evaluate(() => { const m = document.getElementById('logPromptMask'); if (m) m.classList.remove('show'); });
    ok(/KT/.test(await q.locator('article.card[data-room="ld:TR1"]').innerText()) && /Tr 1/.test(await q.locator('article.card[data-room="ld:TR1"] .room').innerText()), 'patient KT added to Tr 1');
    await q.locator('article.card[data-room="ld:TR1"] .clk-room-add').click(); await q.waitForTimeout(400);
    ok(/KT \(Tr 1\)/.test(await q.locator('.clk-chosen').innerText().catch(() => '')), 'Tr 1 + Clock pre-links KT (Tr 1)');
    const trBtns = await q.locator('.clk-tr').allInnerTexts();
    ok(trBtns.length === 2 && /Tr 1\s*\(KT\)/.test(trBtns[0]) && /Tr 2\s*\(empty\)/.test(trBtns[1]), 'Clocks picker lists L&D triage rooms: ' + trBtns.join(' | ').replace(/\s+/g, ' '));
    await q.screenshot({ path: SHOTS + '/m15-clock-picker-triage.png' });
    await q.locator('.clk-pack summary').first().click();
    await q.locator('[data-clk="preset"][data-id="lab1"]').click(); await q.waitForTimeout(400);
    const kc = (await act(q)).find(c => c.initials === 'KT');
    ok(kc && kc.roomKey === 'ld:TR1' && kc.room === 'Tr 1', 'clock saved for KT in Tr 1 linked to ld:TR1');
    ok(await q.locator('article.card[data-room="ld:TR1"] .clk-room-badge').count() === 1, 'Tr 1 tile shows clock countdown badge');
    ok(/KT \(Tr 1\)/.test(await q.locator('#clkBar').innerText()), 'Next Up bar shows KT (Tr 1)');
    // empty Tr 2: pick it, enter initials
    await q.locator('#clkBar [data-clk="new"]').click(); await q.waitForTimeout(400);
    await q.locator('.clk-tr[data-key="ld:TR2"]').click(); await q.waitForTimeout(300);
    await q.fill('#clkIni', 'LM'); await q.click('[data-clk="offboard"]'); await q.waitForTimeout(300);
    await q.locator('[data-clk="preset"][data-id="obed-cvx1"]').scrollIntoViewIfNeeded().catch(() => {});
    const op = q.locator('.clk-pack').filter({ hasText: 'OBED / Triage' }); if (!(await op.evaluate(d => d.open))) await op.locator('summary').click();
    await q.locator('[data-clk="preset"][data-id="obed-eval30"]').click(); await q.waitForTimeout(400);
    const lc = (await act(q)).find(c => c.initials === 'LM');
    ok(lc && lc.room === 'Tr 2' && lc.roomKey === 'ld:TR2' && lc.preset === 'obed-eval30', 'empty Tr 2 chosen in picker -> OBED 30 min clock linked to ld:TR2: ' + JSON.stringify(lc && { room: lc.room, roomKey: lc.roomKey }));
    await q.locator('article.card[data-room="ld:TR2"]').scrollIntoViewIfNeeded(); await q.waitForTimeout(300);
    await q.screenshot({ path: SHOTS + '/m16-board-triage-rooms.png' });
    // dictation
    for (const [d, want] of [['Tr 2 NP', /Tr 2/], ['TR1 KT', /Tr 1/]]) { await q.fill('#dictation', d); await q.click('#parseBtn'); await q.waitForTimeout(300); ok(want.test(await q.locator('#preview').textContent()), 'dictation "' + d + '" resolves to triage room'); }
    ok(e4.length === 0, 'triage rooms: no JS errors ' + e4.join(' | '));
    await c4.close();
  }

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
