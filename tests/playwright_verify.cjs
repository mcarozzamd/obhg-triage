/* Local + Live Playwright verification for OB OnCall Shift Hub & med-dictate. */
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Resolve playwright from /workspace/live/node_modules or global
let playwright;
try { playwright = require('/workspace/live/node_modules/playwright'); }
catch (_) { playwright = require('playwright'); }

const SITE = path.resolve(__dirname, '..');
const LIVE_URL = process.env.PREVIEW_URL || '';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json'
};

function startServer() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0].split('#')[0];
      let rel = cleanUrl === '/' ? '/index.html' : cleanUrl;
      const fp = path.join(SITE, rel);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const ext = path.extname(fp);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(res);
      } else {
        res.writeHead(404); res.end('Not found');
      }
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: 'http://127.0.0.1:' + srv.address().port }));
  });
}

async function runSuite(baseUrl, viewport, label) {
  const browser = await playwright.chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push('PAGEERROR: ' + err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      // Ignore external analytics (goatcounter) blocked in offline/headless
      if (/goatcounter|gc\.zgo\.at/i.test(txt)) return;
      errors.push('CONSOLE.ERROR: ' + txt);
    }
  });

  // 1) Landing page: Shift Hub hero button at top, Clinician below
  await page.goto(baseUrl + '/index.html', { waitUntil: 'networkidle' });
  const heroText = await page.locator('#start-board.start-hero').innerText();
  assert.match(heroText, /Shift Hub/i, label + ': Shift Hub hero button missing');
  const firstTileId = await page.locator('.start-grid > :first-child').getAttribute('id');
  assert.equal(firstTileId, 'start-board', label + ': Shift Hub should be first hero tile');
  const clinVisible = await page.locator('#start-clinician').isVisible();
  assert.equal(clinVisible, true, label + ': Clinician tile should be visible');

  // 2) Browse clinical search normalization ("p prom", "clay hauer")
  await page.click('#start-browse');
  await page.fill('#q', 'p prom');
  await page.waitForTimeout(100);
  const ppromMatches = await page.locator('#list button[data-open]').count();
  assert.ok(ppromMatches >= 1, label + ': "p prom" search should match PPROM guideline');
  await page.fill('#q', 'clay hauer');
  await page.waitForTimeout(100);
  const kbMatches = await page.locator('#list button[data-open]').count();
  assert.ok(kbMatches >= 1, label + ': "clay hauer" search should match Kleihauer-Betke guideline');

  // 3) Shift Log summary parsing + tap-to-undo chips + Audio Recap Beta modal
  await page.goto(baseUrl + '/index.html#log', { waitUntil: 'networkidle' });
  // Create local provider profile if prompted
  if (await page.locator('#pf-name').isVisible()) {
    await page.fill('#pf-name', 'Dr. Test');
    await page.click('#pf-save');
    await page.waitForTimeout(100);
  }
  await page.fill('#lg-hpi', 'AS twenty eight year old gee too pee one 39 and 2 pit o sin started');
  await page.waitForTimeout(750);
  assert.equal(await page.inputValue('#lg-initials'), 'AS', label + ': Shift Log keeps AS');
  assert.equal(await page.inputValue('#lg-age'), '28', label + ': Shift Log age 28');
  assert.equal(await page.inputValue('#lg-ga'), '39w2d', label + ': Shift Log GA 39w2d');
  const lgChipCount = await page.locator('#lg-md-chips .md-chip').count();
  assert.ok(lgChipCount >= 1, label + ': Shift Log should show correction chips');

  // 4) Shift Hub (board.html): title, dictation, tap-to-undo, Personal Dictionary, Audio Recap Beta, Off-Floor Consults, Guideline Cross-Link Chips
  await page.goto(baseUrl + '/board.html', { waitUntil: 'networkidle' });
  const titleText = await page.locator('#siteName').innerText();
  assert.match(titleText, /Shift Hub/i, label + ': board header should say Shift Hub');

  // Personal Dictionary modal
  await page.click('#dictDictBtn');
  await page.waitForSelector('#mdPersonalMask.open');
  await page.fill('#mdSpokenIn', 'test phrase');
  await page.fill('#mdReplaceIn', 'TestTerm');
  await page.click('#mdPersonalForm button[type="submit"]');
  const pdText = await page.locator('#mdPersonalList').innerText();
  assert.match(pdText, /TestTerm/);
  await page.click('#mdClearBtn');
  await page.click('#mdPersonalClose');

  // Audio Recap Beta modal
  await page.click('#audioRecapBtn');
  await page.waitForSelector('#mdAudioMask.open');
  const audioSub = await page.locator('#mdAudioMask .md-modal-sub').innerText();
  assert.match(audioSub, /100% on-device/i);
  await page.click('#mdAudioCancel');

  // Dictation + tap-to-undo + save to 2N 224
  await page.fill('#dictation', 'two north two twenty four KS G three P one zero zero one thirty eight and four method gene BP one sixty over one ten');
  await page.click('#parseBtn');
  await page.waitForSelector('#preview:not([hidden])');
  const prevText = await page.locator('#preview').innerText();
  assert.match(prevText, /224/);
  assert.match(prevText, /Methergine/);
  assert.match(prevText, /160\/110/);
  assert.ok(!/Scales|Genesis/i.test(prevText), label + ': method gene must never match Scales/Genesis');
  const undoChips = page.locator('#preview [data-undo-id]');
  const beforeUndo = await undoChips.count();
  assert.ok(beforeUndo >= 2, label + ': should have tap-to-undo chips');
  // Undo the BP chip, verify it reverses, then re-parse cleanly
  await page.locator('#preview [data-undo-id]', { hasText: '160/110' }).click();
  const afterUndoText = await page.locator('#preview').innerText();
  assert.ok(!/160\/110/.test(afterUndoText), label + ': tap-to-undo should reverse 160/110');
  await page.click('#parseBtn');
  await page.click('#parseConfirm');
  await page.waitForTimeout(150);
  if (await page.locator('#logPromptMask.show').isVisible()) {
    await page.click('#logPromptSkip');
    await page.waitForTimeout(100);
  }

  // Off-floor consults via dictation: ED 14 MS 26yo ectopic + ICU 412 AB 31w sepsis consult
  await page.fill('#dictation', 'ED 14 MS 26yo ectopic');
  await page.click('#parseBtn');
  await page.click('#parseConfirm');
  await page.waitForTimeout(150);
  if (await page.locator('#logPromptMask.show').isVisible()) {
    await page.click('#logPromptNo');
    await page.waitForTimeout(100);
  }

  await page.fill('#dictation', 'ICU 412 AB 31w sepsis consult');
  await page.click('#parseBtn');
  await page.click('#parseConfirm');
  await page.waitForTimeout(150);
  if (await page.locator('#logPromptMask.show').isVisible()) {
    await page.click('#logPromptNo');
    await page.waitForTimeout(100);
  }

  const consultCards = await page.locator('#consultsWrap .consult-card').count();
  assert.equal(consultCards, 2, label + ': should have 2 active off-floor consult cards');
  const consultText = await page.locator('#consultsWrap').innerText();
  assert.match(consultText, /ED 14/);
  assert.match(consultText, /ICU 412/);

  // One-tap + ED / Consult mini-sheet opens cleanly
  await page.click('#addConsultBtn');
  await page.waitForSelector('#mdConsultMask.open');
  await page.click('#mdConsultCancel');

  // Guideline Cross-Link Chip click -> opens exact card + shows "← Back to Shift Hub" return bar -> returns to board.html
  const glChip = page.locator('#consultsWrap .consult-card a.gl-chip').first();
  assert.ok(await glChip.isVisible(), label + ': guideline cross-link chip should be visible on consult card');
  const chipHref = await glChip.getAttribute('href');
  assert.match(chipHref, /index\.html\?from=board#card=/);
  await glChip.click();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('#boardReturnBar').isVisible(), true, label + ': Back to Shift Hub bar should be visible');
  const returnText = await page.locator('#boardReturnBtn').innerText();
  assert.match(returnText, /Back to Shift Hub/i);
  await page.click('#boardReturnBtn');
  await page.waitForLoadState('networkidle');
  assert.match(page.url(), /board\.html/);

  // Sign Off / Close removes off-floor consult card
  await page.locator('#consultsWrap [data-signoff-consult]').first().click();
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#consultsWrap .consult-card').count(), 1, label + ': Sign Off should remove 1 consult card');

  await browser.close();
  assert.equal(errors.length, 0, label + ' errors: ' + errors.join(' | '));
  console.log('PASS [' + label + ']: 0 console errors, 0 page errors, all checks green!');
}

(async () => {
  let srv = null;
  let url = LIVE_URL;
  if (!url) {
    const started = await startServer();
    srv = started.srv;
    url = started.url;
  }
  try {
    await runSuite(url, { width: 1280, height: 900 }, 'Desktop 1280x900');
    await runSuite(url, { width: 390, height: 844 }, 'Mobile 390x844');
  } finally {
    if (srv) srv.close();
  }
})().catch(err => {
  console.error('FAIL:', err);
  process.exit(1);
});
