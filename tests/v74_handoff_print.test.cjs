// v74 (19 Dec 2026): Handoff Print / PDF fix for iPhone Safari, Home Screen PWA and in-app WebViews.
// Static checks + Playwright browser checks with sample data (desktop print, iOS share sheet PDF, iOS WebView download fallback).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

test('v74: service worker cache is v83-2026-12-28-patient-education-es-full and js/content.js is untouched', () => {
  assert.match(rd('sw.js'), /const CACHE = PREFIX \+ 'v83-2026-12-28-patient-education-es-full';/);
  assert.equal(execFileSync('git', ['hash-object', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim(), '9dde7142bf28cb988bdad999aff995f740454c09');
});

test('v74: handoff CSS resets body overflow under @media print and ld-board guards beforeprint', () => {
  const css = rd('css/handoff.css');
  assert.match(css, /body\.handoff-open\s*\{\s*overflow:\s*visible\s*!important;/);
  const ld = rd('js/ld-board.js');
  assert.match(ld, /beforeprint.*print-handoff/);
  const ho = rd('js/handoff.js');
  assert.match(ho, /function handoffPDF\(/);
  assert.match(ho, /function handoffPdfName\(/);
  assert.match(ho, /navigator\.share/);
  assert.match(ho, /downloadBlob/);
});

test('v74: Handoff Print / PDF works with sample data on desktop, iOS Share Sheet, and iOS WebView fallback', async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('playwright unavailable; browser check skipped'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(x => fs.existsSync(x));
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });

  try {
    // 1. Desktop flow with sample data
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.goto(base + 'board.html', { waitUntil: 'networkidle' });
      await p.click('#loadExample');
      await p.waitForTimeout(250);
      await p.click('#handoffBtn');
      await p.waitForSelector('#handoffView:not([hidden])');
      await p.evaluate(() => {
        window.__printed = 0;
        window.print = () => { window.__printed++; window.dispatchEvent(new Event('beforeprint')); };
      });
      await p.click('#handoffPrint');
      await p.waitForTimeout(200);
      await p.emulateMedia({ media: 'print' });
      const desk = await p.evaluate(() => ({
        printed: window.__printed,
        hasCls: document.body.classList.contains('print-handoff'),
        title: document.title,
        bodyOverflow: getComputedStyle(document.body).overflow,
        pvText: document.getElementById('printView').innerText,
        hvDisplay: getComputedStyle(document.getElementById('handoffView')).display,
      }));
      assert.equal(desk.printed, 1, 'desktop calls window.print()');
      assert.equal(desk.hasCls, true, 'print-handoff class active');
      assert.match(desk.title, /^Handoff Summary \d{4}$/, 'year-only print title');
      assert.equal(desk.bodyOverflow, 'visible', 'body overflow is visible under @media print');
      assert.equal(desk.hvDisplay, 'none', 'handoffView hidden under @media print');
      assert.match(desk.pvText, /Shift-End Handoff Summary/, 'handoff header in printView');
      assert.match(desk.pvText, /EXAMPLE DATA/, 'sample data banner in printView');
      assert.match(desk.pvText, /Watch list \(\d+\)/i, 'watch list present');
      assert.match(desk.pvText, /MW/, 'sample patient MW present');
      await p.emulateMedia({ media: 'screen' });
      await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      assert.equal(await p.evaluate(() => document.body.classList.contains('print-handoff')), false, 'afterprint cleans up class');
      assert.equal(errs.length, 0, 'no page errors on desktop: ' + errs.join('; '));
      await ctx.close();
    }

    // 2. iPhone Safari / iOS PWA flow (navigator.share with PDF file)
    {
      const iPhoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: iPhoneUA, isMobile: true, hasTouch: true });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => {
        window.__shared = null;
        navigator.canShare = (d) => !!(d && d.files && d.files.length);
        navigator.share = async (d) => {
          const f = d.files && d.files[0];
          const buf = f ? await f.arrayBuffer() : new ArrayBuffer(0);
          const txt = new TextDecoder('latin1').decode(buf);
          window.__shared = { title: d.title, name: f ? f.name : '', type: f ? f.type : '', size: buf.byteLength, head: txt.slice(0, 12), tail: txt.slice(-16), text: txt };
        };
      });
      await p.goto(base + 'board.html', { waitUntil: 'networkidle' });
      await p.click('#loadExample');
      await p.waitForTimeout(250);
      await p.click('#handoffBtn');
      await p.waitForSelector('#handoffView:not([hidden])');
      await p.click('#handoffPrint');
      await p.waitForTimeout(300);
      const ios = await p.evaluate(() => ({
        shared: window.__shared,
        cls: document.body.classList.contains('print-handoff'),
        title: document.title,
      }));
      assert.ok(ios.shared, 'iOS Share Sheet called with PDF');
      assert.equal(ios.shared.type, 'application/pdf', 'PDF mime type');
      assert.match(ios.shared.name, /^handoff-summary-\d{4}-\d{4}\.pdf$/, 'year+HHMM filename only (no month/day)');
      assert.ok(ios.shared.size > 1000, 'non-empty PDF bytes: ' + ios.shared.size);
      assert.ok(ios.shared.head.startsWith('%PDF-1.4'), 'valid PDF 1.4 header');
      assert.ok(ios.shared.tail.includes('%%EOF'), 'valid PDF EOF trailer');
      assert.match(ios.shared.text, /Shift-End Handoff Summary/, 'PDF contains handoff heading');
      assert.match(ios.shared.text, /EXAMPLE DATA/, 'PDF contains sample data label');
      assert.match(ios.shared.text, /WATCH LIST/, 'PDF contains watch list');
      assert.match(ios.shared.text, /\(MW\)/, 'PDF contains sample patient initials MW');
      assert.match(ios.shared.text, /Initials only\. Not the medical record\./, 'PDF contains disclaimer footer');
      assert.equal(ios.cls, false, 'print-handoff cleaned up after iOS share');
      assert.equal(errs.length, 0, 'no page errors on iOS share: ' + errs.join('; '));
      await ctx.close();
    }

    // 3. iPhone restricted WebView fallback (no navigator.share -> PDF blob download + toast)
    {
      const iPhoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: iPhoneUA, isMobile: true, hasTouch: true });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
        window.__downloads = [];
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download && this.href && this.href.startsWith('blob:')) {
            window.__downloads.push({ download: this.download, href: this.href });
            return;
          }
          return origClick.apply(this, arguments);
        };
      });
      await p.goto(base + 'board.html', { waitUntil: 'networkidle' });
      await p.click('#loadExample');
      await p.waitForTimeout(250);
      await p.click('#handoffBtn');
      await p.waitForSelector('#handoffView:not([hidden])');
      await p.click('#handoffPrint');
      await p.waitForTimeout(300);
      const fb = await p.evaluate(() => ({
        downloads: window.__downloads,
        toast: document.getElementById('boardToast').textContent,
        toastHidden: document.getElementById('boardToast').hidden,
      }));
      assert.equal(fb.downloads.length, 1, 'fallback triggered 1 PDF blob download');
      assert.match(fb.downloads[0].download, /^handoff-summary-\d{4}-\d{4}\.pdf$/, 'fallback PDF filename valid');
      assert.equal(fb.toastHidden, false, 'fallback shows toast confirmation');
      assert.match(fb.toast, /Handoff PDF saved/, 'toast tells user PDF was saved');
      assert.equal(errs.length, 0, 'no page errors on iOS fallback: ' + errs.join('; '));
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
});
