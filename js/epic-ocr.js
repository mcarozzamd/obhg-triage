/* On-device Epic Sheet & Haiku Screenshot OCR Engine (v78-v2)
 * 100% local in-browser processing using self-hosted Tesseract.js v5 in assets/ocr/.
 * Zero remote OCR calls, zero image uploads, zero image persistence.
 *
 * Modes (auto-detected):
 *  1. Printed Epic OB Hospitalist Sheet (full page, zoomed 4-row crop with or without header,
 *     tilted +/-6 deg, shadowed lighting, or portrait 90-deg photo):
 *     - Local adaptive illumination normalization + auto-deskew + gridline removal
 *     - Pre-OCR & post-OCR Patient Name column masking (zero PHI)
 *     - Room-anchored row clustering + semantic (x, y) field extraction (no brittle 16-col index)
 *  2. Epic Haiku iPhone Screenshot (portrait digital card list, light or dark mode):
 *     - Extracts Room/Bed, Unit/Mode, Age, Attending, and converts Last, First -> 2-letter initials
 *       on-device (discarding full names immediately; zero PHI stored or displayed).
 */
(function (root) {
  'use strict';

  let workerPromise = null;
  let tesseractScriptPromise = null;

  function resolveAssetUrl(rel) {
    try {
      return new URL(rel, (typeof location !== 'undefined' && location.href) ? location.href : 'http://localhost/').href;
    } catch (e) {
      return rel;
    }
  }

  function loadTesseractScript() {
    if (typeof self !== 'undefined' && self.Tesseract) return Promise.resolve(self.Tesseract);
    if (tesseractScriptPromise) return tesseractScriptPromise;
    tesseractScriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = resolveAssetUrl('assets/ocr/tesseract.min.js');
      s.async = true;
      s.onload = () => {
        if (self.Tesseract) resolve(self.Tesseract);
        else reject(new Error('Tesseract failed to initialize'));
      };
      s.onerror = () => {
        tesseractScriptPromise = null;
        reject(new Error('Could not load local OCR engine (assets/ocr/tesseract.min.js)'));
      };
      document.head.appendChild(s);
    });
    return tesseractScriptPromise;
  }

  async function getWorker(onProgress) {
    if (workerPromise) return workerPromise;
    workerPromise = (async () => {
      if (onProgress) onProgress(0.06, 'Loading on-device OCR engine...');
      const Tesseract = await loadTesseractScript();
      const worker = await Tesseract.createWorker('eng', 1, {
        workerPath: resolveAssetUrl('assets/ocr/worker.min.js'),
        corePath: resolveAssetUrl('assets/ocr/'),
        langPath: resolveAssetUrl('assets/ocr/lang'),
        workerBlobURL: false,
        logger: m => {
          if (!onProgress || !m) return;
          if (m.status === 'loading tesseract core') onProgress(0.12, 'Loading on-device OCR core...');
          else if (m.status === 'loading language traineddata') onProgress(0.18, 'Loading offline English model...');
          else if (m.status === 'initializing api') onProgress(0.24, 'Starting on-device OCR...');
        }
      });
      await worker.setParameters({ preserve_interword_spaces: '1' });
      return worker;
    })().catch(err => {
      workerPromise = null;
      throw err;
    });
    return workerPromise;
  }

  // ---- iOS-Safe Image Loading & Canvas Helpers ----

  function disposeCanvas(c) {
    if (!c) return;
    try {
      const ctx = c.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
      c.width = 1;
      c.height = 1;
    } catch (e) {}
  }

  async function loadImageSafe(file, maxLongEdge) {
    maxLongEdge = maxLongEdge || 2200;
    let bmp = null;
    let objUrl = null;
    try {
      if (typeof self.createImageBitmap === 'function') {
        bmp = await self.createImageBitmap(file);
      } else {
        objUrl = URL.createObjectURL(file);
        bmp = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => reject(new Error('Could not decode photo'));
          im.src = objUrl;
        });
      }
      const natW = bmp.width || bmp.naturalWidth;
      const natH = bmp.height || bmp.naturalHeight;
      const longEdge = Math.max(natW, natH);
      let scale = 1;
      if (longEdge > maxLongEdge) scale = maxLongEdge / longEdge;
      else if (longEdge < 1200) scale = Math.min(2.0, 1600 / longEdge);
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0, w, h);
      return c;
    } finally {
      if (bmp && typeof bmp.close === 'function') { try { bmp.close(); } catch (e) {} }
      if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (e) {} }
    }
  }

  function rotateCanvas90(src, deg) {
    const c = document.createElement('canvas');
    const cw = (deg === 90 || deg === 270) ? src.height : src.width;
    const ch = (deg === 90 || deg === 270) ? src.width : src.height;
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  function rotateCanvasSmall(src, angleDeg) {
    if (Math.abs(angleDeg) < 0.25) return src;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  function toGray(imageData) {
    const d = imageData.data;
    const n = imageData.width * imageData.height;
    const g = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      g[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }
    return g;
  }

  function boxMean(gray, w, h, r) {
    const stride = w + 1;
    const integ = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      const srcOff = y * w;
      const dstOff = (y + 1) * stride;
      const prevOff = y * stride;
      for (let x = 0; x < w; x++) {
        rowSum += gray[srcOff + x];
        integ[dstOff + x + 1] = integ[prevOff + x + 1] + rowSum;
      }
    }
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(h, y + r + 1);
      const r0 = y0 * stride;
      const r1 = y1 * stride;
      const dy = y1 - y0;
      const dstOff = y * w;
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(w, x + r + 1);
        const sum = integ[r1 + x1] - integ[r0 + x1] - integ[r1 + x0] + integ[r0 + x0];
        out[dstOff + x] = sum / (dy * (x1 - x0));
      }
    }
    return out;
  }

  // Classify image: digital Haiku portrait screenshot vs printed paper photo (possibly rotated 90 deg)
  function inspectImageProfile(canvas) {
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgD = ctx.getImageData(0, 0, w, h);
    const d = imgD.data;
    // Sample every 4th pixel for speed
    let pureWhite = 0, pureDark = 0, sum = 0, cnt = 0;
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const p = (y * w + x) * 4;
        const v = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        sum += v; cnt++;
        if (v >= 248) pureWhite++;
        if (v <= 30) pureDark++;
      }
    }
    const mean = sum / Math.max(1, cnt);
    const whiteFrac = pureWhite / Math.max(1, cnt);
    const darkFrac = pureDark / Math.max(1, cnt);
    const isDarkMode = mean < 85 && darkFrac > 0.55;
    const isDigitalScreenshot = (whiteFrac > 0.58 || isDarkMode);

    // Check text/line orientation variance on a small 320px sample
    const sw = Math.min(360, w), sh = Math.max(1, Math.round(h * (sw / w)));
    const small = document.createElement('canvas');
    small.width = sw; small.height = sh;
    small.getContext('2d').drawImage(canvas, 0, 0, sw, sh);
    const sg = toGray(small.getContext('2d').getImageData(0, 0, sw, sh));
    const sbg = boxMean(sg, sw, sh, 6);
    disposeCanvas(small);

    const hCnt = new Float32Array(sh);
    const vCnt = new Float32Array(sw);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const diff = isDarkMode ? (sg[y * sw + x] - sbg[y * sw + x]) : (sbg[y * sw + x] - sg[y * sw + x]);
        if (diff > 14) { hCnt[y]++; vCnt[x]++; }
      }
    }
    const varOf = arr => {
      let m = 0; for (let i = 0; i < arr.length; i++) m += arr[i]; m /= Math.max(1, arr.length);
      let v = 0; for (let i = 0; i < arr.length; i++) { const t = arr[i] - m; v += t * t; }
      return v / Math.max(1, arr.length);
    };
    const hVar = varOf(hCnt) / (sw * sw);
    const vVar = varOf(vCnt) / (sh * sh);

    return {
      w, h, mean, whiteFrac, darkFrac, isDarkMode, isDigitalScreenshot,
      isPortrait: h > w * 1.08,
      verticalTextDominant: vVar > hVar * 1.15
    };
  }

  // Estimate fine skew angle (-6..+6 deg) on a fast 500px downsampled normalized dark map
  function estimateSkewAngle(gray, bg, w, h) {
    const sw = Math.min(520, w);
    const scale = sw / w;
    const sh = Math.max(1, Math.round(h * scale));
    const dark = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y++) {
      const sy = Math.min(h - 1, Math.round(y / scale));
      const soff = sy * w;
      const doff = y * sw;
      for (let x = 0; x < sw; x++) {
        const sx = Math.min(w - 1, Math.round(x / scale));
        if ((bg[soff + sx] - gray[soff + sx]) > 14) dark[doff + x] = 1;
      }
    }
    let bestAngle = 0, bestScore = -1;
    const cx = sw / 2, cy = sh / 2;
    const x0 = Math.floor(sw * 0.08), x1 = Math.floor(sw * 0.92);
    const y0 = Math.floor(sh * 0.08), y1 = Math.floor(sh * 0.92);
    const bins = new Int32Array(sh + 40);
    for (let a = -6.0; a <= 6.01; a += 0.5) {
      const rad = (a * Math.PI) / 180;
      const sinA = Math.sin(rad), cosA = Math.cos(rad);
      bins.fill(0);
      for (let y = y0; y < y1; y++) {
        const dy = y - cy;
        const off = y * sw;
        for (let x = x0; x < x1; x++) {
          if (!dark[off + x]) continue;
          const ry = Math.round((x - cx) * sinA + dy * cosA + cy) + 20;
          if (ry >= 0 && ry < bins.length) bins[ry]++;
        }
      }
      let score = 0;
      for (let i = 0; i < bins.length; i++) score += bins[i] * bins[i];
      if (score > bestScore) { bestScore = score; bestAngle = a; }
    }
    return bestAngle;
  }

  // Build local-illumination-normalized grayscale canvas (eliminates shadows & uneven room light!)
  function buildNormalizedCanvas(srcCanvas) {
    const w = srcCanvas.width, h = srcCanvas.height;
    const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const imgD = ctx.getImageData(0, 0, w, h);
    const gray = toGray(imgD);
    const bg = boxMean(gray, w, h, 18);

    // Compute fine skew angle BEFORE finalizing OCR canvas
    const skewDeg = estimateSkewAngle(gray, bg, w, h);

    const normC = document.createElement('canvas');
    normC.width = w; normC.height = h;
    const nCtx = normC.getContext('2d', { willReadFrequently: true });
    const outD = nCtx.createImageData(w, h);
    const out = outD.data;
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      const diff = bg[i] - gray[i];
      let v;
      if (diff <= 4) v = 255;
      else v = Math.max(0, Math.round(255 - (diff - 4) * 4.4));
      out[p] = out[p + 1] = out[p + 2] = v;
      out[p + 3] = 255;
    }
    nCtx.putImageData(outD, 0, 0);

    // Deskew if needed (note: +angle in our projection formula means rotate by +skewDeg to level)
    let deskewed = normC;
    if (Math.abs(skewDeg) >= 0.4) {
      deskewed = rotateCanvasSmall(normC, skewDeg);
      disposeCanvas(normC);
    }
    return { canvas: deskewed, skewDeg: skewDeg };
  }

  // Detect thin table gridlines on the deskewed normalized canvas and gently erase them so Tesseract
  // doesn't confuse "|" or "_" with letters; also returns horizontal & vertical line coordinates.
  function detectAndCleanLines(normCanvas) {
    const w = normCanvas.width, h = normCanvas.height;
    const ctx = normCanvas.getContext('2d', { willReadFrequently: true });
    const imgD = ctx.getImageData(0, 0, w, h);
    const d = imgD.data;

    // Dark pixel mask on normalized white-background canvas
    const dark = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < dark.length; i++, p += 4) {
      dark[i] = d[p] < 228 ? 1 : 0;
    }

    // Horizontal lines: rows with >32% dark across central 80%
    const xA = Math.floor(w * 0.10), xB = Math.floor(w * 0.90), spanX = Math.max(1, xB - xA);
    const hProj = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      let s = 0;
      const y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1);
      for (let x = xA; x < xB; x++) {
        if (dark[y * w + x] || dark[y0 * w + x] || dark[y1 * w + x]) s++;
      }
      hProj[y] = s / spanX;
    }
    const hGroups = [];
    for (let y = 0; y < h; y++) {
      if (hProj[y] > 0.32) {
        if (!hGroups.length || y - hGroups[hGroups.length - 1].end > 6) hGroups.push({ start: y, end: y, best: y, score: hProj[y] });
        else { const g = hGroups[hGroups.length - 1]; g.end = y; if (hProj[y] > g.score) { g.score = hProj[y]; g.best = y; } }
      }
    }
    const hLines = hGroups.filter(g => (g.end - g.start) <= 20).map(g => g.best);

    // Vertical lines: cols with >32% dark across [yTop..yBot] (or central 80%)
    const yA = hLines.length >= 2 ? hLines[0] : Math.floor(h * 0.10);
    const yB = hLines.length >= 2 ? hLines[hLines.length - 1] : Math.floor(h * 0.90);
    const spanY = Math.max(1, yB - yA);
    const vProj = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      let s = 0;
      const x0 = Math.max(0, x - 3), x1 = Math.min(w - 1, x + 3);
      for (let y = yA; y < yB; y++) {
        const off = y * w;
        let any = 0;
        for (let k = x0; k <= x1; k++) { if (dark[off + k]) { any = 1; break; } }
        s += any;
      }
      vProj[x] = s / spanY;
    }
    const vGroups = [];
    for (let x = 0; x < w; x++) {
      if (vProj[x] > 0.32) {
        if (!vGroups.length || x - vGroups[vGroups.length - 1].end > 6) vGroups.push({ start: x, end: x, best: x, score: vProj[x] });
        else { const g = vGroups[vGroups.length - 1]; g.end = x; if (vProj[x] > g.score) { g.score = vProj[x]; g.best = x; } }
      }
    }
    const qH = Math.max(30, Math.floor(spanY * 0.25));
    const yQ1 = yA + Math.floor(qH / 2), yQ2 = yB - Math.floor(qH / 2);
    const vLineObjs = vGroups.filter(g => (g.end - g.start) <= 36).map(g => {
      const xc = g.best;
      const refine = (ya, yb) => {
        let bestX = xc, bestS = -1;
        const lo = Math.max(0, xc - 14), hi = Math.min(w - 1, xc + 14);
        for (let x = lo; x <= hi; x++) {
          let sc = 0;
          for (let y = ya; y <= yb; y++) {
            const off = y * w;
            if (dark[off + x]) sc += 2;
            if (x > 0 && dark[off + x - 1]) sc += 1;
            if (x + 1 < w && dark[off + x + 1]) sc += 1;
          }
          if (sc > bestS) { bestS = sc; bestX = x; }
        }
        return bestX;
      };
      const xQ1 = refine(yA, Math.min(yB, yA + qH));
      const xQ2 = refine(Math.max(yA, yB - qH), yB);
      const rawSlope = (xQ2 - xQ1) / Math.max(1, yQ2 - yQ1);
      const slope = Math.max(-0.03, Math.min(0.03, rawSlope));
      return { x: xc, xTop: xQ1 - slope * (yQ1 - yA), xBot: xQ2 + slope * (yB - yQ2) };
    });
    const vLines = vLineObjs.map(v => v.x);

    // Only erase thin horizontal divider lines (never straight vertical bars, which clip text on slightly keystoned phone photos!)
    ctx.fillStyle = '#ffffff';
    for (const g of hGroups) {
      if ((g.end - g.start) <= 6) ctx.fillRect(0, Math.max(0, g.start - 1), w, (g.end - g.start) + 2);
    }

    return { hLines, vLines, vLineObjs, yTop: yA, yBot: yB };
  }

  // ---- Shared Clinical Cleaners & Initials Converter ----

  function cleanOneLine(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function cleanRoomToken(s) {
    let t = cleanOneLine(s).toUpperCase().replace(/[^A-Z0-9\/\-]/g, '');
    t = t.replace(/^25(\d{3})/, '2S$1').replace(/^2\$(\d{3})/, '2S$1')
      .replace(/^([123]?[NS])O(\d{2})/, '$10$2')
      .replace(/([\/\-])O(\d)/g, '$10$2')
      .replace(/([\/\-])(\d)O/g, '$1$20')
      .replace(/^([123]?[NS]\d{3})101$/, '$1/01');
    const m = t.match(/^([123]?[NS]|LD|PP|AP|TR)?(\d{3})(?:[\/\-](\d{1,2}))?$/);
    if (!m) return '';
    const prefix = m[1] || '';
    const num = m[2];
    if (!prefix && (+num < 100 || +num > 999)) return '';
    const bed = m[3] ? '/' + m[3].padStart(2, '0') : '';
    return prefix + num + bed;
  }

  function isLikelyRoomWord(raw) {
    const t = cleanOneLine(raw).toUpperCase().replace(/[^A-Z0-9\/\-]/g, '')
      .replace(/([\/\-])O(\d)/g, '$10$2').replace(/^([123]?[NS]\d{3})101$/, '$1/01');
    if (!t || /^(?:19|20)\d{2}$/.test(t)) return false;
    if (/^(?:[123]?[NS]|25|2\$|LD|PP|AP)\d{3}(?:[\/\-]\d{1,2})?$/.test(t)) return true;
    return false;
  }

  function mapRoomToKey(roomRaw, ctx) {
    const BI = root.OBBoardImport;
    if (BI && typeof BI.takeRoom === 'function' && ctx && roomRaw) {
      const norm = roomRaw.replace(/\/\d+$/, '').replace(/^([123]?[NS])(\d{3})$/, '$1 $2');
      const rr = BI.takeRoom(norm, ctx, null);
      if (rr && rr.key) return rr.key;
    }
    return '';
  }

  // Convert "Last, First [Middle]" -> 2-letter initials "FI+LI" on-device and discard full name!
  function nameLineToInitials(line) {
    const t = cleanOneLine(line).replace(/^[^A-Za-z]+/, '');
    if (!t) return '';
    // Match "Last, First" (standard Epic Haiku format)
    const m = t.match(/^([A-Za-z][A-Za-z'\-]{1,24})\s*,\s*([A-Za-z][A-Za-z'\-]{1,24})/);
    if (m) {
      const last = m[1], first = m[2];
      // Reject clinical/attending words
      if (/\b(?:MD|DO|CNM|NP|PA|AMH|MOTHER|BABY|L&D|ROOM|PATIENT)\b/i.test(t)) return '';
      return (first[0] + last[0]).toUpperCase();
    }
    return '';
  }

  function cleanAttendingName(s) {
    const t = cleanOneLine(s).replace(/^[^A-Za-z]+/, '');
    const m = t.match(/\b([A-Z][a-zA-Z'\-]{2,22})\s*,\s*[A-Z][A-Za-z\s.\-]{1,24},?\s*(?:MD|DO|CNM|NP|PA)\b/);
    if (m) return m[1];
    const m2 = t.match(/^([A-Za-z][A-Za-z'\-]{2,22})\s*,/);
    if (m2) return m2[1];
    return '';
  }

  function scrubText(s) {
    let t = cleanOneLine(s)
      .replace(/\blUGR\b/g, 'IUGR')
      .replace(/\bJUGR\b/g, 'IUGR');
    const PG = root.OBPrivacyGuard;
    if (PG && typeof PG.scrubFreeText === 'function') t = PG.scrubFreeText(t);
    else if (root.OBBoardImport && typeof root.OBBoardImport.stripIdentifiers === 'function') t = root.OBBoardImport.stripIdentifiers(t, {});
    return t.replace(/\s{2,}/g, ' ').trim();
  }

  function extractGBS(s) {
    const t = String(s || '');
    if (/\bgbs\s*(?:\+|pos(?:itive)?)\b/i.test(t)) return 'pos';
    if (/\bgbs\s*(?:\-|neg(?:ative)?)\b/i.test(t)) return 'neg';
    if (/\bgbs\s*(?:unk(?:nown)?|pend(?:ing)?)\b/i.test(t)) return 'unknown';
    return '';
  }

  function median(arr) {
    if (!arr.length) return null;
    const s = arr.slice().sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  // Group words into visual lines (sorted top-to-bottom, then left-to-right)
  function wordsToLines(words) {
    if (!words.length) return [];
    const sorted = words.slice().sort((a, b) => (a.yc - b.yc) || (a.x0 - b.x0));
    const lines = [];
    for (const w of sorted) {
      let placed = false;
      for (let i = lines.length - 1; i >= Math.max(0, lines.length - 4); i--) {
        const ln = lines[i];
        const tol = Math.max(10, Math.min(ln.h, w.h) * 0.65);
        if (Math.abs(w.yc - ln.yc) <= tol) {
          ln.words.push(w);
          ln.yc = (ln.yc * (ln.words.length - 1) + w.yc) / ln.words.length;
          ln.y0 = Math.min(ln.y0, w.y0);
          ln.y1 = Math.max(ln.y1, w.y1);
          placed = true;
          break;
        }
      }
      if (!placed) lines.push({ yc: w.yc, y0: w.y0, y1: w.y1, h: w.h, words: [w] });
    }
    lines.sort((a, b) => a.y0 - b.y0);
    for (const ln of lines) {
      ln.words.sort((a, b) => a.x0 - b.x0);
      ln.text = ln.words.map(w => w.text).join(' ').replace(/\s+/g, ' ').trim();
    }
    return lines;
  }

  function extractWords(ocrData) {
    const raw = (ocrData && ocrData.words) ? ocrData.words : [];
    const out = [];
    for (const w of raw) {
      const txt = cleanOneLine(w.text);
      if (!txt || !w.bbox) continue;
      const b = w.bbox;
      out.push({
        text: txt,
        x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1,
        xc: (b.x0 + b.x1) / 2,
        yc: (b.y0 + b.y1) / 2,
        w: Math.max(1, b.x1 - b.x0),
        h: Math.max(1, b.y1 - b.y0),
        conf: w.confidence || 0
      });
    }
    return out;
  }

  function buildMaskedPreview(srcCanvas, maskRects) {
    const maxW = 860;
    const scale = Math.min(1, maxW / srcCanvas.width);
    const pw = Math.round(srcCanvas.width * scale);
    const ph = Math.round(srcCanvas.height * scale);
    const prev = document.createElement('canvas');
    prev.width = pw; prev.height = ph;
    const pCtx = prev.getContext('2d');
    pCtx.drawImage(srcCanvas, 0, 0, pw, ph);

    for (const r of (maskRects || [])) {
      const x = r.x * scale, y = r.y * scale, rw = r.w * scale, rh = r.h * scale;
      pCtx.fillStyle = '#0f172a';
      pCtx.fillRect(x, y, Math.max(10, rw), Math.max(10, rh));
      pCtx.save();
      pCtx.fillStyle = '#f8fafc';
      pCtx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif';
      pCtx.textAlign = 'center';
      pCtx.textBaseline = 'middle';
      if (rh > rw * 2) {
        pCtx.translate(x + rw / 2, y + rh / 2);
        pCtx.rotate(-Math.PI / 2);
        pCtx.fillText('PATIENT NAME MASKED', 0, 0);
      } else {
        pCtx.fillText('NAME MASKED', x + rw / 2, y + rh / 2);
      }
      pCtx.restore();
    }
    const url = prev.toDataURL('image/jpeg', 0.72);
    disposeCanvas(prev);
    return url;
  }

  // ---- MODE 2: Epic Haiku iPhone Screenshot Parser ----

  async function scanHaikuScreenshot(srcCanvas, isDarkMode, boardCtx, worker, onProgress) {
    if (onProgress) onProgress(0.32, 'Detected Epic Haiku screenshot — reading patient cards...');
    let procC = srcCanvas;
    let ownsProc = false;
    if (isDarkMode) {
      procC = document.createElement('canvas');
      procC.width = srcCanvas.width; procC.height = srcCanvas.height;
      const pCtx = procC.getContext('2d');
      pCtx.filter = 'invert(100%) grayscale(100%)';
      pCtx.drawImage(srcCanvas, 0, 0);
      ownsProc = true;
    }

    try {
      await worker.setParameters({ tessedit_pageseg_mode: '11' });
      const res = await worker.recognize(procC);
      const words = extractWords(res.data);
      const W = procC.width, H = procC.height;

      // Find all Room/Bed anchors (e.g. "2S222/01", "N226/01") in the left half of the screenshot
      const anchors = [];
      for (const w of words) {
        if (w.x0 > W * 0.45) continue;
        if (isLikelyRoomWord(w.text)) {
          const room = cleanRoomToken(w.text);
          if (room) anchors.push({ room, x0: w.x0, y0: w.y0, y1: w.y1, yc: w.yc });
        }
      }
      // Deduplicate anchors within 25px vertically
      anchors.sort((a, b) => a.yc - b.yc);
      const uniq = [];
      for (const a of anchors) {
        if (!uniq.length || a.yc - uniq[uniq.length - 1].yc > 28) uniq.push(a);
      }

      if (!uniq.length) return null; // Fall back if not Haiku

      // Estimate card height from median spacing between consecutive room anchors
      const gaps = [];
      for (let i = 1; i < uniq.length; i++) gaps.push(uniq[i].yc - uniq[i - 1].yc);
      const cardH = gaps.length ? median(gaps) : Math.round(H / Math.max(2, uniq.length));

      const rows = [];
      const maskRects = [];
      const PG = root.OBPrivacyGuard;

      for (let i = 0; i < uniq.length; i++) {
        const a = uniq[i];
        const yTop = i === 0 ? Math.max(0, a.yc - cardH * 0.48) : (uniq[i - 1].yc + a.yc) / 2;
        const yBot = i === uniq.length - 1 ? Math.min(H, a.yc + cardH * 0.58) : (a.yc + uniq[i + 1].yc) / 2;

        // Mask the top-left patient name area on preview
        maskRects.push({ x: 8, y: Math.max(0, yTop + 4), w: Math.round(W * 0.58), h: Math.max(24, Math.round(a.y0 - yTop - 6)) });

        const cardWords = words.filter(w => w.yc >= yTop && w.yc <= yBot);
        const topWords = cardWords.filter(w => w.yc < a.y0 + 2);
        const midWords = cardWords.filter(w => Math.abs(w.yc - a.yc) <= Math.max(18, (a.y1 - a.y0) * 1.2));
        const botWords = cardWords.filter(w => w.yc > a.y1 + 4);

        const topLeftText = wordsToLines(topWords.filter(w => w.xc < W * 0.68)).map(l => l.text).join(' ');
        const topRightText = wordsToLines(topWords.filter(w => w.xc >= W * 0.60)).map(l => l.text).join(' ');
        const midText = wordsToLines(midWords).map(l => l.text).join(' ');
        const botText = wordsToLines(botWords).map(l => l.text).join(' ');

        // Convert top-left patient name to 2-letter initials ONLY and discard full name immediately!
        const initials = nameLineToInitials(topLeftText) || 'PT';

        // Extract Age from top-right ("22 y.o. F")
        let age = '';
        const cardTopAll = wordsToLines(topWords).map(l => l.text).join(' ');
        const ageM = cardTopAll.match(/(?:^|[^\d])(\d{2})\s*(?:[yv]\.?\s*[o0]\.?|yo|yr)/i) || topRightText.match(/(?:^|[^\d])(\d{2})(?=[^\d]|$)/);
        if (ageM && +ageM[1] >= 10 && +ageM[1] <= 99) {
          age = PG ? PG.safeAge(ageM[1]) : ageM[1];
        }

        // Extract Attending from bottom-right ("Scales, James A, MD")
        const attending = cleanAttendingName(botText);

        // Unit & Mode from middle line ("2S222/01 - AMH MOTHER/BABY" or "N226/01 - AMH L&D")
        const key = mapRoomToKey(a.room, boardCtx);
        let unitTag = '';
        let mode = key && key.startsWith('2s:') ? 'postpartum' : 'labor';
        if (/mother\s*\/\s*baby|postpartum|pp\b/i.test(midText)) { mode = 'postpartum'; unitTag = 'Mother/Baby'; }
        else if (/l\s*&\s*d|labor/i.test(midText)) { mode = 'labor'; unitTag = 'L&D'; }
        else if (/antepartum|ap\b/i.test(midText)) { mode = 'antepartum'; unitTag = 'Antepartum'; }

        const summaryParts = [];
        if (attending) summaryParts.push('Attending: ' + attending);
        if (unitTag) summaryParts.push(unitTag);
        const summary = summaryParts.join(' — ');

        const notes = [];
        if (initials === 'PT') notes.push('Patient name redacted/not read — replace PT with initials if desired');
        else notes.push('Patient name converted on-device to initials (' + initials + ') & discarded');
        if (!key) notes.push('Room ' + a.room + ' is not on this board; set to Unassigned.');

        rows.push({
          key: key,
          roomRaw: a.room,
          initials: initials,
          age: age,
          gp: '',
          ga: '',
          gbs: '',
          mode: mode,
          summary: summary,
          include: true,
          notes: notes,
          occupiedBy: '',
          dup: false,
          epic: {
            room: a.room,
            attending: attending,
            age: age,
            hx: '', ga: '', problem: '', delDate: '', bloodType: '', delType: '', bp: '', wbc: '', hgb: '', bmi: '', gbs: '',
            summary: unitTag
          }
        });
      }

      const maskedPreviewUrl = buildMaskedPreview(procC, maskRects);
      return {
        mode: 'haiku',
        rows: rows,
        maskedPreviewUrl: maskedPreviewUrl,
        diag: 'Epic Haiku card mode · ' + rows.length + ' card' + (rows.length === 1 ? '' : 's') + ' detected · Names converted to initials / masked'
      };
    } finally {
      if (ownsProc) disposeCanvas(procC);
    }
  }

  // ---- MODE 1: Printed Epic OB Hospitalist Sheet (Room-Anchored Semantic Parser) ----

  function findRoomAnchors(words, W) {
    // Allow rooms in the left 32% of the image; also merge split tokens like "2S" + "268/01" or "N" + "226/01"
    const leftWords = words.filter(w => w.x0 < W * 0.32).sort((a, b) => (a.yc - b.yc) || (a.x0 - b.x0));
    const candidates = [];

    for (let i = 0; i < leftWords.length; i++) {
      const w = leftWords[i];
      if (isLikelyRoomWord(w.text)) {
        const room = cleanRoomToken(w.text);
        if (room) candidates.push({ room, x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, yc: w.yc });
        continue;
      }
      // Check if prefix ("2S", "2N", "N", "S") + adjacent room number ("268/01", "226/01") on same line
      if (/^(?:[123]?[NS]|25|LD|PP|AP)$/i.test(w.text) && i + 1 < leftWords.length) {
        const nxt = leftWords[i + 1];
        if (Math.abs(nxt.yc - w.yc) <= 14 && (nxt.x0 - w.x1) <= 22 && /^\d{3}(?:[\/\-]\d{1,2})?$/.test(nxt.text)) {
          const room = cleanRoomToken(w.text + nxt.text);
          if (room) {
            candidates.push({ room, x0: w.x0, x1: nxt.x1, y0: Math.min(w.y0, nxt.y0), y1: Math.max(w.y1, nxt.y1), yc: (w.yc + nxt.yc) / 2 });
            i++;
          }
        }
      }
    }

    if (!candidates.length) return [];

    // Cluster by x0 (true Room/Bed column shares almost identical x0)
    const medX0 = median(candidates.map(c => c.x0));
    const aligned = candidates.filter(c => Math.abs(c.x0 - medX0) <= Math.max(90, W * 0.08));
    aligned.sort((a, b) => a.yc - b.yc);

    // Deduplicate within 22px vertically
    const uniq = [];
    for (const a of aligned) {
      if (!uniq.length || a.yc - uniq[uniq.length - 1].yc > 22) uniq.push(a);
    }
    return uniq;
  }

  function parsePrintedWords(words, W, H, linesInfo, boardCtx) {
    const anchors = findRoomAnchors(words, W);
    if (!anchors.length) return null;

    // Locate header row (if present) and footer ("Patients:", "Page", "Printed by")
    const headerWords = words.filter(w => w.yc < anchors[0].y0 - 4 && /^(?:room|bed|patient|name|attending|age|hx|ga|problem|blood|bp|wbc|hgb|bmi|summary)/i.test(w.text));
    const headerY1 = headerWords.length ? Math.max(...headerWords.map(w => w.y1)) : 0;

    const footerWords = words.filter(w => w.y0 > anchors[anchors.length - 1].y1 + 10 && /^(?:patients:?|page|printed)$/i.test(w.text));
    const footerY0 = footerWords.length ? Math.min(...footerWords.map(w => w.y0)) - 6 : H;

    // Determine Patient Name x-band [nameX0, nameX1] to drop completely (Zero-PHI defense-in-depth)
    const roomRightX = Math.max(...anchors.map(a => a.x1));
    let nameX0 = roomRightX + 4;
    let nameX1 = roomRightX + Math.round(W * 0.075);

    const hAtt = headerWords.find(w => /^attending$/i.test(w.text));
    const hName = headerWords.find(w => /^(?:patient|name)$/i.test(w.text));
    if (hAtt && hAtt.x0 > nameX0 + 15) {
      nameX1 = hAtt.x0 - 4;
    } else if (hName && hName.x1 > nameX0 + 15) {
      nameX1 = Math.max(nameX1, hName.x1 + 12);
    } else if (linesInfo && linesInfo.vLines && linesInfo.vLines.length >= 3) {
      // Find vertical line immediately right of roomRightX and the one after it
      const vAfter = linesInfo.vLines.filter(vx => vx >= roomRightX - 8);
      if (vAfter.length >= 2 && (vAfter[1] - vAfter[0]) >= W * 0.025 && (vAfter[1] - vAfter[0]) <= W * 0.14) {
        nameX0 = vAfter[0];
        nameX1 = vAfter[1];
      }
    }

    // Filter out header, footer, and ALL words inside the Patient Name x-band
    const bodyWords = words.filter(w =>
      w.yc >= Math.max(headerY1 + 2, anchors[0].y0 - 22) &&
      w.yc <= footerY0 &&
      !(w.xc >= nameX0 && w.xc <= nameX1)
    );

    // Dynamically learn column x-zones from semantic tokens across the sheet!
    const xAge = median(bodyWords.filter(w => /^(?:y\.?o\.?|yo)$/i.test(w.text)).map(w => w.x0));
    const xHx = median(bodyWords.filter(w => /^G\d{1,2}P\d{1,4}$/i.test(w.text.replace(/O/gi, '0'))).map(w => w.xc));
    const xGA = median(bodyWords.filter(w => /^[234]\d[wW][0-6][dD]?$/.test(w.text)).map(w => w.xc));
    const xBlood = median(bodyWords.filter(w => /^(?:POS|NEG)$/i.test(w.text)).map(w => w.xc));
    const xBP = median(bodyWords.filter(w => /^(?:8\d|9\d|1\d{2}|2\d{2})\/(?:[4-9]\d|1[0-3]\d)$/.test(w.text)).map(w => w.xc));
    const xHgb = median(bodyWords.filter(w => /^g\/d[lL]$/i.test(w.text)).map(w => w.xc));

    // Estimate BMI & Summary boundaries dynamically
    const hBmi = headerWords.find(w => /^bmi$/i.test(w.text));
    const hSum = headerWords.find(w => /^summary$/i.test(w.text));
    const hProb = headerWords.find(w => /^problem$/i.test(w.text));

    let xBmiCenter = hBmi ? hBmi.xc : (xHgb ? xHgb + W * 0.036 : (xBP ? xBP + W * 0.115 : W * 0.67));
    let xSummaryStart = hSum ? (hSum.x0 - 8) : (xBmiCenter + W * 0.025);
    let xProbStart = hProb ? (hProb.x0 - 6) : (xGA ? xGA + W * 0.022 : (xHx ? xHx + W * 0.065 : W * 0.36));
    let xProbEnd = xBlood ? (xBlood - W * 0.048) : (xBP ? xBP - W * 0.11 : W * 0.46);
    if (xProbEnd <= xProbStart + 40) xProbEnd = xProbStart + Math.round(W * 0.10);

    // Refine xBmiCenter from actual decimal numbers between xHgb/xBP and xSummaryStart
    const bmiCands = bodyWords.filter(w => w.xc > (xBP || W * 0.50) + W * 0.06 && w.xc < xSummaryStart + W * 0.04 && /^([1-7]\d\.\d{1,2})$/.test(w.text));
    if (bmiCands.length >= 2) {
      xBmiCenter = median(bmiCands.map(w => w.xc));
      if (!hSum) xSummaryStart = Math.max(xSummaryStart, Math.max(...bmiCands.map(w => w.x1)) + 8);
    }

    // Compute row vertical boundaries [rowTop[i] .. rowBot[i]]
    const hLines = (linesInfo && linesInfo.hLines) ? linesInfo.hLines : [];
    const rowTops = anchors.map((a, i) => {
      const above = hLines.filter(y => y <= a.y0 + 3 && y >= a.y0 - 24);
      if (above.length) return above[above.length - 1];
      return Math.max(headerY1 + 1, a.y0 - 12);
    });
    const rowBots = anchors.map((a, i) => {
      if (i + 1 < anchors.length) return rowTops[i + 1];
      const below = hLines.filter(y => y > a.y1 + 8 && y <= footerY0 + 10);
      return below.length ? below[below.length - 1] : footerY0;
    });

    const PG = root.OBPrivacyGuard;
    const rows = [];

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const y0 = rowTops[i], y1 = rowBots[i];
      const rw = bodyWords.filter(w => w.yc >= y0 && w.yc < y1);
      const rwTop = rw.filter(w => w.yc <= y0 + Math.min(85, Math.max(40, (y1 - y0) * 0.85)));

      // Extract structured fields semantically!
      const leftZone = rwTop.filter(w => w.xc > nameX1 && w.xc < xSummaryStart);
      const leftText = wordsToLines(leftZone).map(l => l.text).join(' ');

      // 1. Age
      let age = '';
      const ageZone = xAge ? rwTop.filter(w => Math.abs(w.xc - xAge) < W * 0.06) : leftZone;
      const ageTxt = wordsToLines(ageZone).map(l => l.text).join(' ');
      const mAge = ageTxt.match(/(?:^|[^\d])(\d{2})\s*(?:[yv]\.?\s*[o0]\.?|yo|yr|\/?\s*F\b)/i) || leftText.match(/(?:^|[^\d])(\d{2})\s*(?:[yv]\.?\s*[o0]\.?|yo)/i);
      if (mAge && +mAge[1] >= 10 && +mAge[1] <= 99) age = PG ? PG.safeAge(mAge[1]) : mAge[1];

      // 2. G/P (Hx)
      let gp = '';
      const mGP = leftText.replace(/G\s*(\d+)\s*P\s*O/gi, 'G$1P0').match(/\bG\s*(\d{1,2})\s*P\s*(\d{1,4})\b/i);
      if (mGP) {
        let pNum = mGP[2];
        if (pNum === '00') pNum = '0';
        gp = mGP[1] + '/' + pNum;
      }

      // 3. EGA (GA)
      let ga = '';
      const gaZone = xGA ? rwTop.filter(w => Math.abs(w.xc - xGA) < W * 0.045) : leftZone;
      const gaTxt = wordsToLines(gaZone).map(l => l.text).join(' ').replace(/([234]\d)wa([d]?)/gi, '$1w4$2');
      const mGA = gaTxt.match(/\b([1-4]\d)\s*[wW]\s*([0-6])\s*[dD]?\b/) || leftText.match(/\b([1-4]\d)\s*[wW]\s*([0-6])\s*[dD]?\b/);
      if (mGA) ga = mGA[1] + 'w' + mGA[2] + 'd';

      // 4. Blood Type
      let bloodType = '';
      const btZone = xBlood ? rwTop.filter(w => Math.abs(w.xc - xBlood) < W * 0.05) : leftZone;
      const btTxt = wordsToLines(btZone).map(l => l.text).join(' ').toUpperCase().replace(/\b0\s*(POS|NEG)/g, 'O $1').replace(/P0S/g, 'POS');
      const mBT = btTxt.match(/\b(AB|A|B|O)\s*(POS|NEG)\b/) || leftText.toUpperCase().match(/\b(AB|A|B|O)\s*(POS|NEG)\b/);
      if (mBT) bloodType = mBT[1] + ' ' + mBT[2];

      // 5. BP
      let bp = '';
      const bpZone = xBP ? rw.filter(w => Math.abs(w.xc - xBP) < W * 0.055) : rw;
      const bpTxt = wordsToLines(bpZone).map(l => l.text).join(' ');
      const mBP = bpTxt.match(/\b(8\d|9\d|1\d{2}|2\d{2})\s*\/\s*([4-9]\d|1[0-3]\d)\b/) || leftText.match(/\b(8\d|9\d|1\d{2}|2\d{2})\s*\/\s*([4-9]\d|1[0-3]\d)\b/);
      if (mBP) bp = mBP[1] + '/' + mBP[2] + (/NOTIF/i.test(bpTxt) ? ' (RN notified)' : '');

      // 6. WBC
      let wbc = '';
      const wbcZone = xBP ? rwTop.filter(w => w.xc > xBP + W * 0.015 && w.xc < (xHgb || xBmiCenter) - W * 0.01) : leftZone;
      const wbcTxt = wordsToLines(wbcZone).map(l => l.text).join(' ').replace(/10\s*[*^°x×]\s*3\s*\/?\s*u?L/gi, '').replace(/^[!|iIl1]\s+(?=\d)/, '');
      const mWBC = wbcTxt.match(/(\d{1,2}\.\d)/) || wbcTxt.match(/\b(\d{1,2})\b/);
      if (mWBC) {
        let v = parseFloat(mWBC[1]);
        if (v > 45 && mWBC[1].length >= 3) { const fix = mWBC[1].slice(1); if (parseFloat(fix) >= 2 && parseFloat(fix) <= 40) wbc = fix; }
        else if (v >= 1 && v <= 45) wbc = mWBC[1];
      }

      // 7. Hgb
      let hgb = '';
      const hgbZone = xHgb ? rwTop.filter(w => Math.abs(w.xc - xHgb) < W * 0.04) : leftZone;
      const hgbTxt = wordsToLines(hgbZone).map(l => l.text).join(' ');
      const mHgb = hgbTxt.match(/(\d{1,2}\.\d)\s*(?:g\/?d?L)?/i) || leftText.match(/(\d{1,2}\.\d)\s*g\/?dL/i);
      if (mHgb && parseFloat(mHgb[1]) >= 4 && parseFloat(mHgb[1]) <= 20) hgb = mHgb[1];
      else {
        const mHgb2 = hgbTxt.match(/\b(\d{2,3})\s*g\/?d?L/i);
        if (mHgb2) { const v = parseInt(mHgb2[1], 10) / 10; if (v >= 5 && v <= 19.5) hgb = v.toFixed(1); }
      }

      // 8. BMI
      let bmi = '';
      const bmiZone = rwTop.filter(w => Math.abs(w.xc - xBmiCenter) < W * 0.035 && (!xHgb || w.xc > xHgb + W * 0.015));
      const bmiTxt = wordsToLines(bmiZone).map(l => l.text).join(' ');
      const mBmi = bmiTxt.match(/\b([1-7]\d\.\d{1,2})\b/);
      if (mBmi) bmi = mBmi[1];
      else {
        const mBmi4 = bmiTxt.match(/\b([1-7]\d)(\d{2})\b/);
        if (mBmi4) bmi = mBmi4[1] + '.' + mBmi4[2];
        else {
          const mBmi3 = bmiTxt.match(/\b([1-7]\d)(\d)\b/);
          if (mBmi3) bmi = mBmi3[1] + '.' + mBmi3[2];
        }
      }

      // 9. Del Type & Del Date
      let delType = '';
      if (/c[\-\s]?section|transver|ltcs/i.test(leftText)) delType = 'C-Section';
      else if (/vaginal|spontan/i.test(leftText)) delType = 'Vaginal';

      let delDate = '';
      const mDate = leftText.match(/\b(0?\d|1[0-2])\/(0?\d|[12]\d|3[01])(?:\/\d{2,4})?\b/);
      if (mDate) delDate = mDate[0];

      // 10. Attending
      const attEnd = xAge ? (xAge - 14) : (nameX1 + W * 0.085);
      const attZone = rwTop.filter(w => w.xc > nameX1 && w.xc < attEnd);
      const attending = cleanAttendingName(wordsToLines(attZone).map(l => l.text).join(' '));

      // 11. Problem & Summary
      const probWords = rw.filter(w => w.xc >= xProbStart && w.xc <= xProbEnd);
      const problem = scrubText(wordsToLines(probWords).map(l => l.text).join(' ').replace(/\(HC\s*Category\)/gi, ''));

      const sumWords = rw.filter(w => w.x0 >= xSummaryStart);
      const summaryRaw = scrubText(wordsToLines(sumWords).map(l => l.text).join('; '));

      // Fallback GP / GA from Summary if missed in structured columns
      if (!gp) {
        const m = summaryRaw.match(/\bG\s*(\d{1,2})\s*,?\s*P\s*(\d(?:-\d-\d-\d|\d{0,3}))/i);
        if (m) gp = m[1] + '/' + m[2].replace(/-/g, '');
      }
      if (!ga) {
        const m = summaryRaw.match(/\b([1-4]\d)\s*(?:[-\/w]|\.\s*)([0-6])(?:\/7|d|\s*weeks?)?\b/i);
        if (m) ga = m[1] + 'w' + m[2] + 'd';
      }
      const gbs = extractGBS(summaryRaw);

      const key = mapRoomToKey(a.room, boardCtx);
      let mode = 'labor';
      const blob = [delDate, delType, problem, summaryRaw].join(' ');
      if (/postpartum|ppd\s*#?\d|\bnsvd\s+at\b/i.test(blob) || delDate || (key && key.startsWith('2s:'))) mode = 'postpartum';
      else if (/antepartum|observation|primary\s+ltcs|tid\s+nst|oligo/i.test(blob)) mode = 'antepartum';
      else if (/induction|iol\b|cook'?s?\s*balloon|srom|pitocin|labor/i.test(blob)) mode = 'labor';

      const vitals = [];
      if (attending) vitals.push('Attg: ' + attending);
      if (bloodType) vitals.push(bloodType);
      if (bp) vitals.push('BP ' + bp);
      if (hgb) vitals.push('Hgb ' + hgb);
      if (wbc) vitals.push('WBC ' + wbc);
      if (bmi) vitals.push('BMI ' + bmi);
      if (delType) vitals.push(delType);

      const parts = [];
      if (problem) parts.push(problem);
      if (vitals.length) parts.push(vitals.join(' | '));
      if (summaryRaw) parts.push(summaryRaw);

      const notes = ['Patient Name column masked (zero PHI) — replace PT with initials if desired'];
      if (!key) notes.push('Room ' + a.room + ' not matched on this board; set to Unassigned.');

      rows.push({
        key: key,
        roomRaw: a.room,
        initials: 'PT',
        age: age,
        gp: gp,
        ga: ga,
        gbs: gbs,
        mode: mode,
        summary: parts.join(' — '),
        include: true,
        notes: notes,
        occupiedBy: '',
        dup: false,
        epic: {
          room: a.room, attending: attending, age: age,
          hx: gp ? ('G' + gp.replace('/', 'P')) : '',
          ga: ga, problem: problem, delDate: delDate,
          bloodType: bloodType, delType: delType, bp: bp, wbc: wbc, hgb: hgb, bmi: bmi, gbs: gbs,
          summary: summaryRaw
        }
      });
    }

    return {
      rows: rows,
      maskRect: { x: nameX0, y: Math.max(0, rowTops[0]), w: Math.max(20, nameX1 - nameX0), h: Math.max(40, rowBots[rowBots.length - 1] - rowTops[0]) }
    };
  }

  // ---- Main Unified Entry Point ----

  async function scanEpicPhoto(file, boardCtx, onProgress) {
    const t0 = performance.now();
    let baseCanvas = null;
    let workCanvas = null;
    let normCanvas = null;

    try {
      if (onProgress) onProgress(0.04, 'Preparing photo on device...');
      baseCanvas = await loadImageSafe(file, 2200);
      const profile = inspectImageProfile(baseCanvas);
      const worker = await getWorker(onProgress);

      // Fast path: Portrait digital screenshot (Epic Haiku card list!)
      if (profile.isDigitalScreenshot && !profile.verticalTextDominant) {
        const haiku = await scanHaikuScreenshot(baseCanvas, profile.isDarkMode, boardCtx, worker, onProgress);
        if (haiku && haiku.rows && haiku.rows.length) {
          const elapsedMs = Math.round(performance.now() - t0);
          if (onProgress) onProgress(1.0, 'Done! Read ' + haiku.rows.length + ' Haiku cards on device.');
          return {
            rows: haiku.rows,
            mode: 'haiku',
            nameColMasked: true,
            maskedPreviewUrl: haiku.maskedPreviewUrl,
            elapsedMs: elapsedMs,
            diag: haiku.diag,
            banner: 'On-device Epic Haiku OCR (' + haiku.rows.length + ' card' + (haiku.rows.length === 1 ? '' : 's') + ' in ' + (elapsedMs / 1000).toFixed(1) + 's): names converted to initials / masked. Review below before applying.'
          };
        }
      }

      // If portrait photo of a rotated landscape printed sheet, auto-rotate 90 deg CW first
      let rotatedDeg = 0;
      workCanvas = baseCanvas;
      if (profile.isPortrait && profile.verticalTextDominant) {
        if (onProgress) onProgress(0.28, 'Portrait sheet detected — auto-rotating to landscape...');
        workCanvas = rotateCanvas90(baseCanvas, 90);
        rotatedDeg = 90;
      }

      const runPrintedPass = async (canvasToScan) => {
        if (onProgress) onProgress(0.32, 'Normalizing lighting & straightening tilt...');
        const norm = buildNormalizedCanvas(canvasToScan);
        normCanvas = norm.canvas;
        const linesInfo = detectAndCleanLines(normCanvas);
        const W = normCanvas.width, H = normCanvas.height;

        // Build clean row bands from detected horizontal gridlines (ignoring thin outer paper-edge bands)
        let hLines = (linesInfo.hLines || []).slice();
        // Drop lines within 18px of top/bottom image edge or lines that are paper borders (bright->dark desk)
        const cleanH = [];
        for (const y of hLines) {
          if (y < 10 || y > H - 10) continue;
          if (!cleanH.length || y - cleanH[cleanH.length - 1] >= 22) cleanH.push(y);
        }
        // If zoomed crop has rows touching top/bottom edge without outer border line, add implicit top/bottom bands
        if (cleanH.length >= 2) {
          if (cleanH[0] > 50) cleanH.unshift(4);
          if (H - cleanH[cleanH.length - 1] > 50) cleanH.push(H - 4);
        }

        // Use perspective-tracked vertical lines to locate Room/Bed (col 0) & Patient Name (col 1) cleanly on BOTH full sheets and zoomed 4-row crops!
        const vObjs = (linesInfo.vLineObjs || []).filter(v => v.x > 2 && v.x < W - 2);
        const vXAtY = (vo, y) => {
          const t = Math.max(0, Math.min(1, (y - linesInfo.yTop) / Math.max(1, linesInfo.yBot - linesInfo.yTop)));
          return Math.round(vo.xTop + (vo.xBot - vo.xTop) * t);
        };
        const tableSpanW = vObjs.length >= 2 ? (vObjs[vObjs.length - 1].x - vObjs[0].x) : W;
        let vRoomL = { x: 0, xTop: 0, xBot: 0 };
        let vRoomR = { x: Math.round(W * 0.13), xTop: Math.round(W * 0.13), xBot: Math.round(W * 0.13) };
        let vNameR = { x: Math.round(W * 0.20), xTop: Math.round(W * 0.20), xBot: Math.round(W * 0.20) };

        for (let i = 0; i + 2 < vObjs.length; i++) {
          const w0 = vObjs[i + 1].x - vObjs[i].x;
          const w1 = vObjs[i + 2].x - vObjs[i + 1].x;
          // On Epic sheets (full OR zoomed), Room/Bed is ~5-13% of table width and Patient Name is ~3-11%
          if (vObjs[i].x < W * 0.26 && w0 >= tableSpanW * 0.045 && w0 <= tableSpanW * 0.15 && w1 >= tableSpanW * 0.028 && w1 <= tableSpanW * 0.13) {
            vRoomL = vObjs[i];
            vRoomR = vObjs[i + 1];
            vNameR = vObjs[i + 2];
            break;
          }
        }

        const rawBands = [];
        for (let i = 0; i + 1 < cleanH.length; i++) {
          const y0 = cleanH[i], y1 = cleanH[i + 1];
          if (y1 - y0 >= 22 && y1 - y0 <= H * 0.65) rawBands.push({ y0, y1 });
        }
        if (!rawBands.length) return { parsed: null, skewDeg: norm.skewDeg, W, H };

        // Step 1: Read ONLY the perspective-tracked Room/Bed cell of each band (upscaled 3.0x, PSM 6, trimming right 25% to avoid marker bleed)
        if (onProgress) onProgress(0.42, 'Locating rooms & masking Patient Name column...');
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const patientBands = [];
        let headerBand = null;

        for (let b = 0; b < rawBands.length; b++) {
          const band = rawBands[b];
          const yRef = band.y0 + 12;
          const xL = vXAtY(vRoomL, yRef);
          const xR = vXAtY(vRoomR, yRef);
          const rx0 = Math.max(0, xL + 3);
          const rx1 = Math.min(W, Math.max(rx0 + 36, xR - Math.round((xR - xL) * 0.30)));
          const ry0 = band.y0 + 2;
          const ry1 = Math.min(band.y1 - 2, ry0 + 42);
          const rw = rx1 - rx0, rh = ry1 - ry0;
          if (rw < 15 || rh < 10) continue;

          const scale = 3.0, pad = 22;
          const rc = document.createElement('canvas');
          rc.width = Math.round(rw * scale) + pad * 2;
          rc.height = Math.round(rh * scale) + pad * 2;
          const rCtx = rc.getContext('2d');
          rCtx.fillStyle = '#ffffff';
          rCtx.fillRect(0, 0, rc.width, rc.height);
          rCtx.imageSmoothingEnabled = true;
          rCtx.imageSmoothingQuality = 'high';
          rCtx.drawImage(normCanvas, rx0, ry0, rw, rh, pad, pad, Math.round(rw * scale), Math.round(rh * scale));
          let rRes = await worker.recognize(rc);
          let txt = cleanOneLine(rRes && rRes.data && rRes.data.text);
          if (!txt || (!/room|bed/i.test(txt) && !/\d{3}/.test(txt))) {
            await worker.setParameters({ tessedit_pageseg_mode: '7' });
            rRes = await worker.recognize(rc);
            txt = cleanOneLine(rRes && rRes.data && rRes.data.text);
            await worker.setParameters({ tessedit_pageseg_mode: '6' });
          }
          disposeCanvas(rc);

          if (/\b(?:room|bed)\b/i.test(txt) && (band.y1 - band.y0) < 95) {
            headerBand = band;
            continue;
          }
          let room = '';
          for (const tok of txt.split(/[\s|]+/).filter(Boolean)) {
            if (isLikelyRoomWord(tok)) { room = cleanRoomToken(tok); break; }
          }
          if (!room) {
            const m = txt.toUpperCase().replace(/[^A-Z0-9\/]/g, '').replace(/^25(\d{3})/, '2S$1').match(/([123]?[NS])?(\d{3})(?:\/(\d{1,2}))?/);
            if (m && (m[1] || m[3]) && !/^(?:19|20)\d{2}$/.test(m[2])) {
              room = (m[1] || '') + m[2] + (m[3] ? '/' + m[3].padStart(2, '0') : '');
            }
          }
          if (room) {
            patientBands.push({ y0: band.y0, y1: band.y1, room: room, rx0: rx0, rx1: rx1 });
          }
        }

        if (!patientBands.length) return { parsed: null, skewDeg: norm.skewDeg, W, H };

        // Step 2: IMMEDIATELY MASK THE PATIENT NAME COLUMN WHITE ON normCanvas BEFORE READING ANY ROW BODY!
        const firstY = patientBands[0].y0;
        const lastY = patientBands[patientBands.length - 1].y1;
        const maskX0 = Math.max(0, Math.min(vRoomR.xTop, vRoomR.xBot) - 2);
        const maskX1 = Math.min(W, Math.max(vNameR.xTop, vNameR.xBot) + 2);
        const nCtx = normCanvas.getContext('2d');
        nCtx.fillStyle = '#ffffff';
        nCtx.fillRect(maskX0, firstY, Math.max(20, maskX1 - maskX0), Math.max(20, lastY - firstY));

                // Step 3: Read header strip (if found) + each patient band's body ([maskX1 .. W]) upscaled 2.2x with PSM 11!
        const allWords = [];
        // Seed room anchors directly into allWords at exact (rx0, y0+8) so parsePrintedWords locks every row 100%!
        for (const pb of patientBands) {
          allWords.push({
            text: pb.room, x0: pb.rx0, y0: pb.y0 + 6, x1: pb.rx1, y1: pb.y0 + 22,
            xc: (pb.rx0 + pb.rx1) / 2, yc: pb.y0 + 14, w: pb.rx1 - pb.rx0, h: 16, conf: 99
          });
        }

        const bodyX0 = Math.max(0, maskX1 - 2);
        const bodyW = Math.max(30, W - bodyX0);
        const rowScale = 2.2;
        await worker.setParameters({ tessedit_pageseg_mode: '11' });

        if (headerBand) {
          const hy0 = headerBand.y0 + 1, hy1 = headerBand.y1 - 1;
          const hc = document.createElement('canvas');
          hc.width = Math.round(bodyW * rowScale);
          hc.height = Math.round((hy1 - hy0) * rowScale);
          const hCtx = hc.getContext('2d');
          hCtx.fillStyle = '#ffffff';
          hCtx.fillRect(0, 0, hc.width, hc.height);
          hCtx.drawImage(normCanvas, bodyX0, hy0, bodyW, hy1 - hy0, 0, 0, hc.width, hc.height);
          const hRes = await worker.recognize(hc);
          disposeCanvas(hc);
          for (const w of extractWords(hRes.data)) {
            allWords.push({
              text: w.text,
              x0: bodyX0 + w.x0 / rowScale, y0: hy0 + w.y0 / rowScale,
              x1: bodyX0 + w.x1 / rowScale, y1: hy0 + w.y1 / rowScale,
              xc: bodyX0 + w.xc / rowScale, yc: hy0 + w.yc / rowScale,
              w: w.w / rowScale, h: w.h / rowScale, conf: w.conf
            });
          }
        }

        for (let r = 0; r < patientBands.length; r++) {
          if (onProgress) onProgress(0.50 + 0.45 * (r / Math.max(1, patientBands.length)), 'Reading row ' + (r + 1) + ' of ' + patientBands.length + ' (Patient Name skipped)...');
          const pb = patientBands[r];
          const ry0 = pb.y0 + 1, ry1 = pb.y1 - 1, rh = ry1 - ry0;
          if (rh < 14) continue;
          const pad = 16;
          const rc = document.createElement('canvas');
          rc.width = Math.round(bodyW * rowScale) + pad * 2;
          rc.height = Math.round(rh * rowScale) + pad * 2;
          const rCtx = rc.getContext('2d');
          rCtx.fillStyle = '#ffffff';
          rCtx.fillRect(0, 0, rc.width, rc.height);
          rCtx.imageSmoothingEnabled = true;
          rCtx.imageSmoothingQuality = 'high';
          rCtx.drawImage(normCanvas, bodyX0, ry0, bodyW, rh, pad, pad, Math.round(bodyW * rowScale), Math.round(rh * rowScale));
          const rRes = await worker.recognize(rc);
          disposeCanvas(rc);
          for (const w of extractWords(rRes.data)) {
            allWords.push({
              text: w.text,
              x0: bodyX0 + (w.x0 - pad) / rowScale, y0: ry0 + (w.y0 - pad) / rowScale,
              x1: bodyX0 + (w.x1 - pad) / rowScale, y1: ry0 + (w.y1 - pad) / rowScale,
              xc: bodyX0 + (w.xc - pad) / rowScale, yc: ry0 + (w.yc - pad) / rowScale,
              w: w.w / rowScale, h: w.h / rowScale, conf: w.conf
            });
          }
        }

        const parsed = parsePrintedWords(allWords, W, H, linesInfo, boardCtx);
        if (parsed) {
          parsed.maskRect = { x: maskX0, y: firstY, w: Math.max(20, maskX1 - maskX0), h: Math.max(40, lastY - firstY) };
        }
        return { parsed, skewDeg: norm.skewDeg, W, H };
      };

            let attempt = await runPrintedPass(workCanvas);

      // If rotated 90 deg CW found 0 rooms, try 270 deg (phone rotated the opposite way!)
      if ((!attempt.parsed || !attempt.parsed.rows.length) && rotatedDeg === 90) {
        disposeCanvas(normCanvas); normCanvas = null;
        disposeCanvas(workCanvas);
        workCanvas = rotateCanvas90(baseCanvas, 270);
        rotatedDeg = 270;
        attempt = await runPrintedPass(workCanvas);
      }

      // If printed sheet pass still found nothing on a portrait image, try Haiku card mode as fallback!
      if ((!attempt.parsed || !attempt.parsed.rows.length) && profile.isPortrait) {
        const haiku = await scanHaikuScreenshot(baseCanvas, profile.isDarkMode, boardCtx, worker, onProgress);
        if (haiku && haiku.rows && haiku.rows.length) {
          const elapsedMs = Math.round(performance.now() - t0);
          if (onProgress) onProgress(1.0, 'Done! Read ' + haiku.rows.length + ' Haiku cards on device.');
          return {
            rows: haiku.rows,
            mode: 'haiku',
            nameColMasked: true,
            maskedPreviewUrl: haiku.maskedPreviewUrl,
            elapsedMs: elapsedMs,
            diag: haiku.diag,
            banner: 'On-device Epic Haiku OCR (' + haiku.rows.length + ' card' + (haiku.rows.length === 1 ? '' : 's') + ' in ' + (elapsedMs / 1000).toFixed(1) + 's): names converted to initials / masked. Review below before applying.'
          };
        }
      }

      if (!attempt.parsed || !attempt.parsed.rows.length) {
        throw new Error('No Epic room rows were detected. Make sure the Room/Bed column (e.g. 2S268/01, N226/01) is visible and in focus.');
      }

      const maskedPreviewUrl = buildMaskedPreview(normCanvas, [attempt.parsed.maskRect]);
      const elapsedMs = Math.round(performance.now() - t0);
      const tiltStr = Math.abs(attempt.skewDeg) >= 0.4 ? (' · deskew ' + (attempt.skewDeg > 0 ? '+' : '') + attempt.skewDeg.toFixed(1) + '\u00b0') : '';
      const rotStr = rotatedDeg ? (' · auto-rotated ' + rotatedDeg + '\u00b0') : '';
      const diag = 'Detected ' + attempt.parsed.rows.length + ' rows' + rotStr + tiltStr + ' · Patient Name masked';

      if (onProgress) onProgress(1.0, 'Done! Parsed ' + attempt.parsed.rows.length + ' rows on device.');
      return {
        rows: attempt.parsed.rows,
        mode: 'printed',
        nameColMasked: true,
        maskedPreviewUrl: maskedPreviewUrl,
        elapsedMs: elapsedMs,
        diag: diag,
        banner: 'On-device Epic OCR (' + attempt.parsed.rows.length + ' row' + (attempt.parsed.rows.length === 1 ? '' : 's') + ' in ' + (elapsedMs / 1000).toFixed(1) + 's): Patient Name column masked & never read. Review below before applying.'
      };
    } finally {
      disposeCanvas(normCanvas);
      if (workCanvas && workCanvas !== baseCanvas) disposeCanvas(workCanvas);
      disposeCanvas(baseCanvas);
    }
  }

  const api = {
    scanEpicPhoto: scanEpicPhoto,
    cleanRoomToken: cleanRoomToken,
    nameLineToInitials: nameLineToInitials,
    cleanAttendingName: cleanAttendingName
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OBEpicOCR = api;
})(typeof self !== 'undefined' ? self : this);
