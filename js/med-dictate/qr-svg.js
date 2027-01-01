/* med-dictate/qr-svg.js — Tiny pure-JS QR Code encoder (byte mode, ECC level M, versions 1-10)
 * that renders an inline SVG. 100% local: zero network calls, zero external CDN, zero dependencies.
 * UMD: window.MedDictateQR in browsers, module.exports in Node/CommonJS. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) { module.exports = factory(); }
  else { root.MedDictateQR = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Level M block structure: [ec codewords per block, g1 blocks, g1 data cw, g2 blocks, g2 data cw]
  const EC_M = {
    1: [10, 1, 16, 0, 0], 2: [16, 1, 28, 0, 0], 3: [26, 1, 44, 0, 0], 4: [18, 2, 32, 0, 0],
    5: [24, 2, 43, 0, 0], 6: [16, 4, 27, 0, 0], 7: [18, 4, 31, 0, 0], 8: [22, 2, 38, 2, 39],
    9: [22, 3, 36, 2, 37], 10: [26, 4, 43, 1, 44]
  };
  const ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  // GF(256) tables, primitive polynomial 0x11D
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    let x = 1;
    for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  function gmul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gmul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }
  function rsEncode(data, degree) {
    const gen = rsGenerator(degree);
    const res = new Array(degree).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.shift(); res.push(0);
      if (factor !== 0) for (let j = 0; j < degree; j++) res[j] ^= gmul(gen[j + 1], factor);
    }
    return res;
  }

  function utf8Bytes(str) {
    const s = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(s));
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xD800 && c < 0xDC00 && i + 1 < s.length) {
        const c2 = s.charCodeAt(++i);
        c = 0x10000 + ((c & 0x3FF) << 10) + (c2 & 0x3FF);
        out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      } else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function dataCapacity(v) { const e = EC_M[v]; return e[1] * e[2] + e[3] * e[4]; }

  function buildCodewords(bytes, version) {
    const totalData = dataCapacity(version);
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    push(4, 4); // byte mode
    push(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) push(b, 8);
    const capBits = totalData * 8;
    for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    for (let p = 0xEC; data.length < totalData; p ^= 0xEC ^ 0x11) data.push(p);

    const [ecLen, g1, d1, g2, d2] = EC_M[version];
    const blocks = [], ecBlocks = [];
    let off = 0;
    for (let i = 0; i < g1; i++) { const blk = data.slice(off, off + d1); off += d1; blocks.push(blk); ecBlocks.push(rsEncode(blk, ecLen)); }
    for (let i = 0; i < g2; i++) { const blk = data.slice(off, off + d2); off += d2; blocks.push(blk); ecBlocks.push(rsEncode(blk, ecLen)); }
    const out = [];
    const maxD = Math.max(d1, d2 || 0);
    for (let i = 0; i < maxD; i++) for (const blk of blocks) if (i < blk.length) out.push(blk[i]);
    for (let i = 0; i < ecLen; i++) for (const blk of ecBlocks) out.push(blk[i]);
    return out;
  }

  function bchFormat(data5) {
    let d = data5 << 10;
    for (let i = 4; i >= 0; i--) if ((d >> (i + 10)) & 1) d ^= 0x537 << i;
    return ((data5 << 10) | d) ^ 0x5412;
  }
  function bchVersion(v) {
    let d = v << 12;
    for (let i = 5; i >= 0; i--) if ((d >> (i + 12)) & 1) d ^= 0x1F25 << i;
    return (v << 12) | d;
  }

  function maskFn(m, r, c) {
    switch (m) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function penalty(mod, n) {
    let score = 0;
    const line = (get) => {
      let run = 1;
      for (let i = 1; i < n; i++) {
        if (get(i) === get(i - 1)) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
        else run = 1;
      }
    };
    for (let r = 0; r < n; r++) line(i => mod[r][i]);
    for (let c = 0; c < n; c++) line(i => mod[i][c]);
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const v = mod[r][c];
      if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) score += 3;
    }
    const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    const check = (get) => {
      for (let i = 0; i + 11 <= n; i++) {
        let a = true, b = true;
        for (let k = 0; k < 11; k++) { const v = get(i + k); if (v !== pat1[k]) a = false; if (v !== pat2[k]) b = false; }
        if (a) score += 40; if (b) score += 40;
      }
    };
    for (let r = 0; r < n; r++) check(i => mod[r][i]);
    for (let c = 0; c < n; c++) check(i => mod[i][c]);
    let dark = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) dark += mod[r][c];
    const pct = dark * 100 / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text, opts) {
    opts = opts || {};
    const bytes = utf8Bytes(text);
    let version = 0;
    for (let v = 1; v <= 10; v++) {
      const countBits = v < 10 ? 8 : 16;
      if (4 + countBits + bytes.length * 8 <= dataCapacity(v) * 8) { version = v; break; }
    }
    if (!version) throw new Error('Site Pack is too large for a single QR code.');
    const n = version * 4 + 17;
    const mod = [], fn = [];
    for (let r = 0; r < n; r++) { mod.push(new Array(n).fill(0)); fn.push(new Array(n).fill(false)); }
    const setF = (r, c, dark) => { if (r < 0 || c < 0 || r >= n || c >= n) return; mod[r][c] = dark ? 1 : 0; fn[r][c] = true; };

    // Finder patterns + separators
    const finder = (cr, cc) => {
      for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setF(cr + dr, cc + dc, dist !== 2 && dist !== 4);
      }
    };
    finder(3, 3); finder(3, n - 4); finder(n - 4, 3);
    // Timing
    for (let i = 8; i < n - 8; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    // Alignment
    const ap = ALIGN[version];
    for (const r of ap) for (const c of ap) {
      if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) setF(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
    // Reserve format areas
    for (let i = 0; i <= 8; i++) { if (i !== 6) { fn[8][i] = true; fn[i][8] = true; } }
    fn[8][6] = true; fn[6][8] = true;
    for (let i = 0; i < 8; i++) { fn[8][n - 1 - i] = true; fn[n - 1 - i][8] = true; }
    setF(n - 8, 8, true); // dark module
    if (version >= 7) {
      const vb = bchVersion(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((vb >> i) & 1) === 1;
        const a = n - 11 + (i % 3), b = Math.floor(i / 3);
        setF(b, a, bit); setF(a, b, bit);
      }
    }

    // Place data
    const cw = buildCodewords(bytes, version);
    const bits = [];
    for (const b of cw) for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
    let bi = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? n - 1 - vert : vert;
          if (!fn[r][c]) { mod[r][c] = bi < bits.length ? bits[bi] : 0; bi++; }
        }
      }
    }

    const drawFormat = (target, mask) => {
      const f = bchFormat((0 << 3) | mask); // ECC M = 0b00
      const bit = i => (f >> i) & 1;
      for (let i = 0; i <= 5; i++) target[i][8] = bit(i);
      target[7][8] = bit(6); target[8][8] = bit(7); target[8][7] = bit(8);
      for (let i = 9; i < 15; i++) target[8][14 - i] = bit(i);
      for (let i = 0; i < 8; i++) target[8][n - 1 - i] = bit(i);
      for (let i = 8; i < 15; i++) target[n - 15 + i][8] = bit(i);
      target[n - 8][8] = 1;
    };

    let best = null, bestScore = Infinity;
    const masks = typeof opts.mask === 'number' ? [opts.mask] : [0, 1, 2, 3, 4, 5, 6, 7];
    for (const m of masks) {
      const t = mod.map(row => row.slice());
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fn[r][c] && maskFn(m, r, c)) t[r][c] ^= 1;
      drawFormat(t, m);
      const sc = penalty(t, n);
      if (sc < bestScore) { bestScore = sc; best = t; }
    }
    return { version: version, size: n, modules: best, text: String(text) };
  }

  function toSvg(text, opts) {
    opts = opts || {};
    const q = (text && text.modules) ? text : encode(text, opts);
    const quiet = opts.quiet == null ? 4 : opts.quiet;
    const dim = q.size + quiet * 2;
    let d = '';
    for (let r = 0; r < q.size; r++) for (let c = 0; c < q.size; c++) if (q.modules[r][c]) d += 'M' + (c + quiet) + ' ' + (r + quiet) + 'h1v1h-1z';
    const px = opts.px || 240;
    const label = String(opts.label || 'QR code').replace(/[<>&"]/g, '');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + ' ' + dim + '" width="' + px + '" height="' + px + '" role="img" aria-label="' + label + '" shape-rendering="crispEdges" data-qr-version="' + q.version + '"><rect width="' + dim + '" height="' + dim + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  function toMatrix(text, opts) { return encode(text, opts); }

  return { encode: encode, toSvg: toSvg, toMatrix: toMatrix, version: '1.0.0' };
}));
