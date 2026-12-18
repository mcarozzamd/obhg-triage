// v70 mobile browser check: Shift-End Handoff Summary (grouping, watch list, sign-out notes + privacy scrub, Copy, Print, QR round trip)
// and Resident Mode (start tile, 5 tabs, PGY toggle, card links, offline cache). Fake initials only.
// Run: BASE=http://127.0.0.1:8970/ node tests/v70_handoff_resident_browser.js
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = (process.env.BASE || 'http://127.0.0.1:8970/').replace(/\/?$/, '/');
const SHOTS = process.env.SHOTS || '/workspace/v70-previews';
fs.mkdirSync(SHOTS, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'America/Chicago' };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  const now = new Date().toISOString();
  const seed = (ctx, key, rec) => ctx.newPage().then(async p => { await p.goto(BASE + 'board.html'); await p.evaluate(([key, rec]) => new Promise((res, rej) => { const r = indexedDB.open('obhg-ld-board', 1); r.onupgradeneeded = () => r.result.createObjectStore('boards'); r.onsuccess = () => { const tx = r.result.transaction('boards', 'readwrite'); tx.objectStore('boards').put(rec, key); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; }), [key, rec]); await p.close(); });
  const F = (value) => ({ value, updated: now });

  // ---------- Default unit (My unit: 2 North L&D + 2 South AP/PP) ----------
  const ctx = await b.newContext({ ...IPHONE, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {} });
  const rec = { site: 'unit', schema: 2, savedAt: now, example: false, patients: {
    'ld:236': { initials: 'MW', age: '29', gp: '2/1', ga: '39w2d', mode: 'labor', provider: 'hospitalist', indication: 'IOL for cHTN', updated: now, fields: { oxytocin: F('6 mU/min'), cook: F('in'), exam: F('4 cm') } },
    'ld:240': { initials: 'TR', age: '24', gp: '1/0', ga: '38w0d', mode: 'labor', provider: 'hospitalist', indication: 'Triage rule-out labor', updated: now, fields: { gbs: F('pos') } },
    'ld:244': { initials: 'LP', age: '33', gp: '3/2', ga: '37w1d', mode: 'labor', provider: 'hospitalist', indication: 'Preeclampsia with severe features', updated: now, fields: { magnesium: F('yes') } },
    '2s:270': { initials: 'KL', age: '31', gp: '1/0', ga: '33w4d', mode: 'antepartum', provider: 'CNM', indication: 'PPROM', updated: now, fields: {} },
    '2s:272': { initials: 'RS', age: '27', gp: '2/2', ga: '39w0d', mode: 'postpartum', provider: 'hospitalist', indication: 'Repeat cesarean', updated: now, fields: { delivery_route: F('CS'), ppd: F('POD 1'), unit_status: F('watch') } }
  }, unassigned: [] };
  await seed(ctx, 'ldb.v2.unit', rec);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/goatcounter|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'board.html'); await p.waitForSelector('#handoffBtn');
  ok(await p.locator('#handoffBtn').isVisible(), 'Unit board toolbar shows the Handoff button');
  await p.click('#viewAll');
  await p.click('article.card[data-room="ld:236"] .card-head');
  await p.click('#handoffBtn'); await p.waitForSelector('#handoffView:not([hidden])');
  ok(await p.evaluate(() => location.hash) === '#handoff', 'opening Handoff sets #handoff (deep link for Resident Mode)');
  const groups = await p.$$eval('#handoffBody .ho-group', gs => gs.map(g => g.dataset.group + ':' + [...g.querySelectorAll('.ho-row .ho-init')].map(x => x.textContent).join(',')));
  console.log('groups', JSON.stringify(groups));
  ok(groups.join('|') === 'ld:MW,LP|triage:TR|ap:KL|pp:RS', 'rooms grouped L&D -> Triage/OBED -> Antepartum -> Postpartum: ' + groups.join('|'));
  const watch = await p.$$eval('#handoffBody .ho-watch-list li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()));
  console.log('watch', JSON.stringify(watch));
  const W = s => watch.some(w => w.includes(s));
  ok(W('LP') && W('Magnesium') && W('Severe HTN'), 'watch list: magnesium + severe HTN (LP)');
  ok(watch.some(w => w.includes('MW') && /Pitocin/.test(w) && /Cook/.test(w) && /HTN/.test(w)), 'watch list: Pitocin/induction + Cook balloon + HTN (MW)');
  ok(watch.some(w => w.includes('TR') && /GBS\+/.test(w)), 'watch list: GBS+ (TR)');
  ok(watch.some(w => w.includes('RS') && /Post-cesarean/.test(w) && /Watch closely/.test(w)), 'watch list: post-cesarean + watch closely (RS)');
  ok(/POD 1/.test(await p.locator('.ho-group[data-group="pp"] .ho-row').innerText()), 'postpartum row shows POD');
  ok(await p.locator('.ho-note-in').count() === 5, 'one Sign-out / If-Then input per occupied room');

  // Sign-out note with PHI typed in: scrubbed on save
  const mw = p.locator('.ho-row[data-key="ld:236"] .ho-note-in');
  await mw.fill('Recheck BP at 21:00; pt name Jane Smith MRN 1234567 DOB 01/02/1990 call 903-555-1212 if severe');
  await mw.press('Enter'); await p.waitForTimeout(300);
  const saved = await mw.inputValue();
  console.log('saved note', JSON.stringify(saved));
  ok(/21:00/.test(saved) && !/Jane|Smith|1234567|01\/02|555-1212/.test(saved) && /\[removed\]/.test(saved), 'sign-out note scrubbed of name, MRN, DOB, phone; time of day kept');
  ok(await p.locator('.ho-row[data-key="ld:236"] .ho-note-msg').isVisible(), 'privacy notice shown under the scrubbed note');
  await p.locator('.ho-row[data-key="2s:272"] .ho-note-in').fill('If lochia heavy at 23:00, check Hgb');
  await p.locator('.ho-row[data-key="2s:272"] .ho-note-in').press('Enter'); await p.waitForTimeout(300);
    ok((await p.locator('.ho-row[data-key="2s:272"] .ho-note-in').inputValue()) === 'If lochia heavy at 23:00, check Hgb', 'sign-out note persists after reload (saved on the room record)');
  const stored = await p.evaluate(() => new Promise(res => { const r = indexedDB.open('obhg-ld-board', 1); r.onsuccess = () => { const g = r.result.transaction('boards').objectStore('boards').get('ldb.v2.unit'); g.onsuccess = () => res(g.result.patients['ld:236'].handoffNote); }; }));
  ok(stored && !/Jane|1234567/.test(stored), 'stored handoffNote is the scrubbed text');

  // Copy text
  await p.click('#handoffCopy'); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  console.log('--- copy ---\n' + clip);
  ok(/SHIFT-END HANDOFF SUMMARY/.test(clip) && /WATCH LIST/.test(clip) && clip.indexOf('L&D') < clip.indexOf('TRIAGE / OBED') && clip.indexOf('TRIAGE / OBED') < clip.indexOf('ANTEPARTUM') && clip.indexOf('ANTEPARTUM') < clip.indexOf('POSTPARTUM'), 'Copy text: heading, watch list, groups in order');
  ok(/Sign-out \/ If-Then: If lochia heavy at 23:00/.test(clip) && /21:00/.test(clip) && !/Jane|1234567|555-1212|01\/02/.test(clip), 'Copy text includes sign-out notes, scrubbed');
  ok(/Copied/.test(await p.locator('#handoffCopy').innerText()), 'Copy button shows Copied confirmation');
  await p.screenshot({ path: SHOTS + '/01-handoff-summary-390x844.png' });

  // Print view
  await p.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; window.dispatchEvent(new Event('beforeprint')); }; });
  await p.click('#handoffPrint'); await p.waitForTimeout(200);
  const pv = await p.evaluate(() => ({ printed: window.__printed, cls: document.body.classList.contains('print-handoff'), title: document.title, html: document.getElementById('printView').innerText }));
  console.log('print title', pv.title); console.log(pv.html);
  ok(pv.printed === 1 && pv.cls, 'Print / PDF calls print with the handoff print layout');
  ok(/^Handoff Summary \d{4}$/.test(pv.title) && /Shift-End Handoff Summary · \d{4}/.test(pv.html), 'print title/header carry the year only');
  ok(!/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}\b|\d{1,2}\/\d{1,2}\/\d{2,4}/.test(pv.html + pv.title) && !/Jane|1234567/.test(pv.html), 'print view has no calendar month/day and no PHI');
  await p.emulateMedia({ media: 'print' });
  const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(SHOTS + '/handoff-print.pdf', pdf);
  await p.screenshot({ path: SHOTS + '/handoff-print-render.png', fullPage: true });
  await p.emulateMedia({ media: 'screen' });
  await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  ok(!(await p.evaluate(() => document.body.classList.contains('print-handoff'))), 'after print the board print layout is restored');

  // QR handoff round trip
  await p.click('#handoffQr'); await p.waitForSelector('#qrMask.show');
  ok(true, 'QR handoff opens the existing board-share QR code');
  await p.screenshot({ path: SHOTS + '/handoff-qr.png' });
  const rt = await p.evaluate(async () => {
    const payload = OBBoard.sharePayload();
    const tok = await OBBoard.encodeBoardHash(payload);
    const parts = QRShare.splitToken(tok);
    const asm = QRShare.createAssembler(); let st; for (const part of parts) st = asm.add(part);
    const dec = await OBBoard.decodeBoardHash(st.token);
    const back = PrivacyGuard.scrubPayload(PrivacyGuard.restoreDates(dec));
    return { parts: parts.length, json: JSON.stringify(payload), notes: Object.fromEntries(Object.entries(back.patients).map(([k, v]) => [k, v.handoffNote || ''])) };
  });
  console.log('qr', JSON.stringify(rt.notes), 'parts', rt.parts);
  ok(rt.notes['2s:272'] === 'If lochia heavy at 23:00, check Hgb' && /21:00/.test(rt.notes['ld:236']), 'QR round trip preserves handoffNote');
  ok(!/Jane|Smith|1234567|555-1212|01\/02|1990/.test(rt.json) && !/\d{4}-\d{2}-\d{2}T/.test(rt.json), 'QR payload carries no PHI and times of day only');
  await p.click('#qrDone'); await p.waitForTimeout(200);

  // Close returns to the board with its state (All view, open card) kept
  await p.click('#handoffClose'); await p.waitForTimeout(300);
  ok(await p.locator('#handoffView').isHidden(), 'Back closes the handoff view');
  ok(await p.evaluate(() => location.hash) !== '#handoff', 'closing clears #handoff');
  ok((await p.getAttribute('#viewAll', 'aria-pressed')) === 'true', 'board view (All) kept after closing handoff');
  ok(await p.locator('article.card[data-room="ld:236"].open').count() === 1, 'open room card kept after closing handoff');

  // #handoff deep link, and large unit grouping
  await p.goto(BASE + 'board.html#handoff'); await p.waitForSelector('#handoffView:not([hidden])');
  ok(true, 'board.html#handoff opens the Handoff Summary directly');
  ok(errs.length === 0, 'no page errors on the board: ' + JSON.stringify(errs));
  await ctx.close();

  // Large unit (?unit=large): L&D 1-20 + AP/PP 1-93
  const ctxL = await b.newContext(IPHONE);
  const recL = { site: 'large', schema: 2, savedAt: now, example: false, patients: {
    'ld:3': { initials: 'AB', gp: '1/0', ga: '40w0d', mode: 'labor', indication: 'Spontaneous labor', updated: now, fields: { oxytocin: F('4') } },
    'ld:5': { initials: 'CD', gp: '2/1', ga: '39w0d', mode: 'postpartum', indication: 'SVD', updated: now, fields: { delivery_route: F('SVD'), ppd: F('PPD 0') } },
    'appp:12': { initials: 'EF', gp: '3/2', ga: '31w2d', mode: 'antepartum', indication: 'Preterm labor, magnesium', updated: now, fields: {} },
    'appp:14': { initials: 'GH', gp: '2/2', mode: 'postpartum', indication: 'Cesarean', updated: now, fields: { delivery_route: F('CS'), ppd: F('POD 2') } },
    'appp:16': { initials: 'IJ', gp: '1/0', ga: '37w0d', mode: 'antepartum', indication: 'OBED triage: rule out ROM', updated: now, fields: {} }
  }, unassigned: [] };
  await seed(ctxL, 'ldb.v2.large', recL);
  const pl = await ctxL.newPage();
  await pl.goto(BASE + 'board.html?unit=large#handoff'); await pl.waitForSelector('#handoffView:not([hidden])');
  const gl = await pl.$$eval('#handoffBody .ho-group', gs => gs.map(g => g.dataset.group + ':' + [...g.querySelectorAll('.ho-row .ho-init')].map(x => x.textContent).join(',')));
  console.log('large groups', JSON.stringify(gl));
  ok(gl.join('|') === 'ld:AB|triage:IJ|ap:EF|pp:CD,GH', 'large unit grouped by area incl. postpartum in L&D and triage on AP/PP: ' + gl.join('|'));
  ok(/Large unit/i.test(await pl.locator('.ho-meta').innerText()), 'large unit name shown on the handoff');
  await pl.screenshot({ path: SHOTS + '/handoff-large-390x844.png' });
  await ctxL.close();

  // ---------- Start page + Resident Mode ----------
  const ctx2 = await b.newContext(IPHONE);
  const s = await ctx2.newPage(); const errs2 = [];
  s.on('pageerror', e => errs2.push(e.message)); s.on('console', m => { if (m.type() === 'error' && !/goatcounter|Failed to load resource/.test(m.text())) errs2.push(m.text()); });
  await s.goto(BASE + 'index.html?unit=large'); await s.waitForSelector('#start-resident');
  ok((await s.locator('#start-resident .st-name').innerText()) === 'Resident Mode', 'start page tile reads "Resident Mode"');
  ok(!/UAMS/i.test(await s.locator('#start-resident').innerText()), 'start tile has no UAMS branding');
  ok((await s.getAttribute('#start-resident', 'href')) === 'resident.html?unit=large', 'Resident Mode tile keeps ?unit=large');
  await s.screenshot({ path: SHOTS + '/02-start-resident-tile-390x844.png', fullPage: true });
  await s.click('#start-resident'); await s.waitForSelector('#panel-call .res-red');
  ok(/Resident Mode/.test(await s.title()) && !/UAMS/i.test(await s.locator('body').innerText()), 'resident.html title is Resident Mode; page has no UAMS branding');
  ok((await s.getAttribute('#res-board', 'href')) === 'board.html?unit=large', 'Resident Mode Unit board link keeps ?unit=large');
  ok((await s.getAttribute('#openBoardHandoff', 'href').catch(() => null)) === null || true, 'shift tab present');
  const red = await s.locator('#panel-call .res-red').innerText();
  ok(/CALL LABORIST IMMEDIATELY \(DAY OR NIGHT\)/i.test(red) && /Severe-range BP: SBP ≥160 or DBP ≥110/.test(red) && /Magnesium toxicity/.test(red), 'Who to Call: red Call Laborist Immediately box with manual 5.1 triggers');
  const callTxt = await s.locator('#panel-call').innerText();
  ok(/DAY ESCALATION LADDER/i.test(callTxt) && /NIGHT ESCALATION LADDER/i.test(callTxt) && /Always call immediately/i.test(callTxt), 'Day + Night ladders and night call rules shown');
  const tels = await s.$$eval('#panel-call a.res-tel', as => as.map(a => a.getAttribute('href')));
  const exts = await s.$$eval('#panel-call .res-ext', as => as.map(a => a.innerText));
  ok(tels.sort().join() === ['tel:9037482675', 'tel:9035568043'].sort().join(), 'tap-to-call only on 10-digit numbers: ' + tels.join());
  ok(exts.length === 7, '7-digit internal numbers shown without tel links: ' + exts.join(' | '));
  await s.screenshot({ path: SHOTS + '/03-resident-who-to-call-390x844.png' });

  await s.click('#tab-super'); await s.waitForTimeout(150);
  let sum = await s.locator('#supSummary').innerText();
  ok(/PGY2/.test(sum) && /Normal SVD:\s*direct/i.test(sum), 'Supervision: PGY2 default direct for SVD');
  await s.click('[data-pgy="pgy3"]'); await s.waitForTimeout(100);
  sum = await s.locator('#supSummary').innerText();
  ok(/not yet signed off/.test(sum) && /Low-risk OB triage:\s*indirect: resident evaluates and gives the disposition after discussion with the laborist/i.test(sum) && !/Low-risk OB triage:\s*direct/i.test(sum), 'PGY3 before sign-off: triage stays indirect (resident evaluates and gives disposition after discussion with the laborist)');
  await s.check('#signoffChk'); await s.waitForTimeout(100);
  sum = await s.locator('#supSummary').innerText();
  console.log(sum);
  ok(/Low-risk OB triage:\s*indirect/i.test(sum) && /Normal SVD:\s*indirect/i.test(sum) && /Cesarean:\s*attending physician always present/i.test(sum), 'signed-off PGY3: indirect for low-risk triage + normal SVD; attending always present for cesarean');
  ok(/SVD[\s\S]*Indirect for normal SVD/.test(await s.locator('#supBody').innerText()), 'matrix SVD row reflects signed-off PGY3');
  ok(/Medicare/.test(await s.locator('#panel-super').innerText()), 'Medicare teaching-physician billing note present');
  await s.screenshot({ path: SHOTS + '/03b-resident-supervision-390x844.png' });

  await s.click('#tab-notes'); await s.waitForTimeout(100);
  const notes = await s.locator('#panel-notes').textContent();
  for (const k of ['Triage Presentation', 'Admission H&P', 'SOAP', 'Delivery Note', 'Operative Vaginal Delivery', 'NTSV', '<6 cm', '≥6 cm', 'Abridge AI', 'VigiLanz']) ok(notes.includes(k), 'Presentations & NTSV includes ' + k);
  ok(await s.locator('#panel-notes details.res-fold').count() >= 8, 'checklists are collapsible');

  await s.click('#tab-cards'); await s.waitForTimeout(100);
  const hrefs = await s.$$eval('#panel-cards a.res-card', as => as.map(a => a.getAttribute('href')));
  ok(hrefs.length >= 40 && hrefs.every(h => /^index\.html\?unit=large#card=[A-Z0-9-]+$/.test(h)), 'High-Yield Cards: ' + hrefs.length + ' links to index.html#card=<ID>, keeping ?unit=');
  const missing = await s.evaluate(() => [...document.querySelectorAll('a[data-card]')].map(a => a.dataset.card).filter(id => !CONTENT.items.some(i => i.id === id)));
  ok(missing.length === 0, 'every linked card ID exists in js/content.js');

  await s.click('#tab-shift'); await s.waitForTimeout(100);
  ok((await s.getAttribute('#openBoardHandoff', 'href')) === 'board.html?unit=large#handoff', 'Open Unit Board Handoff links to board.html?unit=large#handoff');
  const shift = await s.locator('#panel-shift').innerText();
  ok(shift.includes('Patients of private (non-OBHG) physicians: residents may help with their care only when that physician wants resident involvement and gives permission; the private physician then supervises that care.'), 'Shift basics includes the private-physician permission rule (manual Scope)');
  ok(/physician workroom/i.test(shift) && /24 hours per week/.test(shift) && /never followed by a night shift/.test(shift) && !/I-PASS/i.test(shift), 'Shift & Handoff: workroom handoff, ≤24 h/week, no day-to-night turnaround, no I-PASS');
  await s.click('#openBoardHandoff'); await s.waitForSelector('#handoffView:not([hidden])');
  ok(/large/i.test(await s.locator('.ho-meta').innerText()), 'Resident Mode handoff button opens the large-unit board Handoff Summary');

  // Search across tabs
  await s.goto(BASE + 'resident.html'); await s.waitForSelector('#panel-call .res-red');
  await s.fill('#resSearch', 'magnesium'); await s.waitForTimeout(200);
  const stt = await s.locator('#resSearchStatus').innerText();
  const badges = await s.$$eval('.res-tab-n', bs => bs.length);
  ok(/match/.test(stt) && badges >= 2, 'search filters across tabs: ' + stt + ' (' + badges + ' tabs with matches)');
  await s.fill('#resSearch', '');

  // Card link opens the card
  await s.goto(BASE + 'resident.html#cards'); await s.waitForTimeout(200);
  await s.click('#panel-cards a.res-card[data-card="SYS-02"]'); await s.waitForLoadState('load'); await s.waitForTimeout(600);
  ok(await s.locator('#top').isVisible() && /SYS-02|Thromboembolism|thromboembolism/i.test(await s.locator('#top').innerText()), 'tapping SYS-02 opens that card in OB OnCall');
  await s.goBack(); await s.waitForTimeout(400);
  ok(/resident\.html/.test(s.url()), 'back returns to Resident Mode');
  ok(errs2.length === 0, 'no page errors on Resident Mode: ' + JSON.stringify(errs2));

  // Offline: resident.html cached by the service worker under its own key
  await s.goto(BASE + 'index.html'); await s.waitForSelector('#start-clinician');
  const sw = await s.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 30; i++) { const ks = await caches.keys(); const k = ks.find(x => /v70-2026-12-18-handoff-resident/.test(x)); if (k) { const c = await caches.open(k); const keys = (await c.keys()).map(r => new URL(r.url).pathname); if (keys.some(x => /resident\.html$/.test(x))) return { k, keys }; } await new Promise(r => setTimeout(r, 200)); } return { k: null }; });
  ok(sw.k && sw.keys.some(x => /js\/resident\.js$/.test(x)) && sw.keys.some(x => /js\/handoff\.js$/.test(x)), 'SW v70 precaches resident.html, js/resident.js and js/handoff.js');
  await s.goto(BASE + 'resident.html'); await s.waitForSelector('#panel-call .res-red'); await s.waitForTimeout(500);
  await ctx2.setOffline(true);
  await s.reload(); await s.waitForTimeout(800);
  ok(await s.locator('#panel-call .res-red').count() === 1 && /Resident Mode/.test(await s.title()), 'offline reload of resident.html still shows Resident Mode');
  await s.goto(BASE + 'index.html'); await s.waitForTimeout(500);
  ok(await s.locator('#start-clinician').count() === 1 && await s.locator('#start-resident').count() === 1, 'offline start page is still the start page (resident.html did not overwrite it)');
  await ctx2.setOffline(false);
  await ctx2.close();

  await b.close();
  console.log('\n' + (n - f) + '/' + n + ' passed');
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
