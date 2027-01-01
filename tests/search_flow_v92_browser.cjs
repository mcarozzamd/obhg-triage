'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const playwright = require('/workspace/obhg-triage-test-deploy/site/node_modules/playwright');
const SITE = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => {
  const rel = (req.url || '/').split('?')[0].split('#')[0];
  const fp = path.join(SITE, rel === '/' ? '/index.html' : rel);
  if (fs.existsSync(fp) && fs.statSync(fp).isFile()) { res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); }
  else { res.writeHead(404); res.end('nf'); }
});
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await playwright.chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: 'block', hasTouch: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/goatcounter|gc\.zgo\.at/i.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  const shots = '/workspace/v92-search-flow/shots'; fs.mkdirSync(shots, { recursive: true });

  // Browse search
  await page.goto(base + '/index.html?skipgc=1#browse', { waitUntil: 'networkidle' });
  await page.waitForSelector('#q');
  const want = { pph: ['PP-01', 'FD-PP-01'], labetolol: ['ANT-04', 'FD-ANT-04'], mag: ['ANT-11', 'FD-ANT-11'], mcroberts: ['LND-06', 'FD-LND-06'] };
  for (const [q, ids] of Object.entries(want)) {
    await page.fill('#q', q);
    await page.waitForTimeout(150);
    const top3 = await page.$$eval('#list button[data-open]', bs => bs.slice(0, 3).map(b => b.dataset.open));
    const badges = await page.$$eval('#list button[data-open]', bs => bs.slice(0, 3).map(b => (b.querySelector('.cs-kind') || {}).textContent));
    console.log('search', JSON.stringify(q), top3.join(','), '|', badges.join(','));
    for (const id of ids) assert.ok(top3.includes(id), q + ' top3 ' + top3);
    assert.ok(badges.includes('Flow Diagram') && badges.includes('Card'), q + ' badges');
    await page.screenshot({ path: path.join(shots, 'browse-' + q + '.png') });
  }
  await page.fill('#q', 'labetolol');
  await page.waitForTimeout(100);
  console.log('jada via:', await page.locator('#list .cs-via').first().innerText());
  // open flow from results keeps working
  await page.fill('#q', 'pph');
  await page.click('#list button[data-open="FD-PP-01"]');
  await page.waitForTimeout(200);
  assert.ok(await page.locator('img.diag').first().isVisible(), 'flow diagram image visible');

  // Shift Hub
  await page.goto(base + '/board.html?skipgc=1&expand=1', { waitUntil: 'networkidle' });
  async function dictate(t) {
    await page.fill('#dictation', t);
    await page.click('#parseBtn');
    await page.waitForSelector('#preview:not([hidden])');
    await page.click('#parseConfirm');
    await page.waitForTimeout(200);
    if (await page.locator('#logPromptMask.show').isVisible()) { await page.click('#logPromptSkip').catch(() => page.click('#logPromptNo')); await page.waitForTimeout(100); }
  }
  await dictate('2 north 224 KS G3P1 38 and 4 postpartum hemorrhage QBL 1500');
  await dictate('2 north 226 LM G1P0 36 and 2 preeclampsia severe features BP 168 over 112 on magnesium');
  await dictate('ICU 412 AB 31w sepsis consult');
  for (const h of await page.$$('.card:not(.open) > .card-head[aria-expanded="false"]')) { await h.click().catch(() => {}); await page.waitForTimeout(80); }
  const chips = await page.$$eval('.gl-chips', els => els.map(e => e.innerText.replace(/\s+/g, ' ')));
  console.log('chips:', JSON.stringify(chips));
  const splits = await page.$$eval('.gl-split', els => els.map(e => ({ text: e.innerText.replace(/\s+/g, ' '), card: e.querySelector('[data-gl-kind=card]').getAttribute('href'), flow: e.querySelector('[data-gl-kind=flow]').getAttribute('href') })));
  console.log('splits:', JSON.stringify(splits, null, 1));
  assert.ok(splits.length >= 1, 'at least one Card | Flow split chip');
  for (const s of splits) { assert.match(s.card, /^index\.html\?from=board#card=/); assert.match(s.flow, /^index\.html\?from=board#card=FD-/); }
  await page.screenshot({ path: path.join(shots, 'board-chips.png'), fullPage: true });
  const pph = splits.find(s => s.flow.includes('FD-PP-01')) || splits[0];
  const flowLink = page.locator('.gl-split a[data-gl-kind=flow][href="' + pph.flow + '"]').first();
  await flowLink.scrollIntoViewIfNeeded();
  await flowLink.click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  console.log('flow url:', page.url(), 'barHidden', await page.locator('#boardReturnBar').getAttribute('hidden'), 'barBox', JSON.stringify(await page.locator('#boardReturnBar').boundingBox()));
  assert.match(page.url(), /from=board#card=FD-/);
  assert.ok(await page.locator('img.diag').first().isVisible(), 'flow diagram rendered');
  assert.ok(await page.locator('#boardReturnBar').isVisible(), 'Back to Shift Hub visible from flow');
  assert.match(await page.locator('#boardReturnBtn').innerText(), /Back to Shift Hub/);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(shots, 'flow-from-board.png') });
  await page.click('#boardReturnBtn');
  await page.waitForLoadState('networkidle');
  assert.match(page.url(), /board\.html/);
  for (const h of await page.$$('.card:not(.open) > .card-head[aria-expanded="false"]')) { await h.click().catch(() => {}); await page.waitForTimeout(80); }
  await page.screenshot({ path: path.join(shots, 'board-after-return.png'), fullPage: true });
  await page.waitForTimeout(300);
  const backChips = await page.locator('.gl-chip').count();
  console.log('chips immediately after Back to Shift Hub (no filter tap):', backChips, 'splits', await page.locator('.gl-split').count());
  assert.ok(backChips >= 4 && (await page.locator('.gl-split').count()) >= 2, 'guideline chips visible right after return');
  const cardLink = page.locator('.gl-split a[data-gl-kind=card][href="' + pph.card + '"]').first();
  await cardLink.click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  console.log('card url:', page.url());
  assert.ok(await page.locator('#boardReturnBar').isVisible(), 'Back to Shift Hub visible from card');
  await page.click('#boardReturnBtn');
  await page.waitForLoadState('networkidle');
  assert.match(page.url(), /board\.html/);
  await page.waitForTimeout(300);
  const backChips2 = await page.locator('.gl-chip').count();
  console.log('chips immediately after Back from Card (no filter tap):', backChips2, 'splits', await page.locator('.gl-split').count());
  assert.ok(backChips2 >= 4 && (await page.locator('.gl-split').count()) >= 2, 'guideline chips visible right after return from card');
  // plain reload also keeps chips
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(300);
  const reloadChips = await page.locator('.gl-chip').count();
  console.log('chips after plain reload:', reloadChips);
  assert.ok(reloadChips >= 4, 'chips visible after reload');
  // horizontal overflow check
  const ow = await page.evaluate(() => document.documentElement.scrollWidth);
  console.log('board scrollWidth', ow);
  console.log('errors:', errors.length, errors.join(' | '));
  assert.equal(errors.length, 0);
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
