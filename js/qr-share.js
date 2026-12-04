/* QR share for the unit board: split a board token into numbered QR parts and put them back together.
 * Pure logic, no network. The token is the same deflate + base64url string the share link carries (board.html#board=<token>).
 * Part text: OBQR1:<id>:<i>/<n>:<payload>   (id ties parts of one share together; i and n are 1-based). */
(function (root) {
  'use strict';
  const MAGIC = 'OBQR1';
  const MAX_PART = 400; // payload characters per QR; about QR version 15 at level M, easy to scan from a phone screen
  const MAX_PARTS = 40;
  function newId() {
    let s = ''; const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    for (let i = 0; i < 4; i++) s += abc[Math.floor(Math.random() * abc.length)];
    return s;
  }
  function splitToken(token, opts) {
    opts = opts || {};
    const t = String(token || '').trim();
    if (!t) throw new Error('Nothing to share.');
    const max = opts.max || MAX_PART;
    const n = Math.ceil(t.length / max);
    if (n > MAX_PARTS) throw new Error('This board is too large for QR codes. Use Share with another device instead.');
    const size = Math.ceil(t.length / n), id = opts.id || newId(), out = [];
    for (let i = 0; i < n; i++) out.push(MAGIC + ':' + id + ':' + (i + 1) + '/' + n + ':' + t.slice(i * size, (i + 1) * size));
    return out;
  }
  function parsePart(text) {
    const m = String(text || '').trim().match(/^OBQR1:([a-z0-9]{1,8}):(\d{1,2})\/(\d{1,2}):([A-Za-z0-9_.\-]+)$/);
    if (!m) return null;
    const i = +m[2], n = +m[3];
    if (!i || !n || i > n || n > MAX_PARTS) return null;
    return { id: m[1], i: i, n: n, payload: m[4] };
  }
  // Collects scanned parts in any order, ignores repeats, and restarts when parts of a different share arrive.
  function createAssembler() {
    let id = null, total = 0, parts = {};
    const have = () => Object.keys(parts).map(Number).sort((a, b) => a - b);
    function state(extra) {
      const h = have(); const complete = total > 0 && h.length === total;
      return Object.assign({ ok: true, id: id, total: total, have: h, count: h.length, complete: complete, token: complete ? h.map(k => parts[k]).join('') : '' }, extra || {});
    }
    return {
      add(text) {
        const p = parsePart(text);
        if (!p) return { ok: false, error: 'That is not an OB OnCall board code.' };
        if (id !== p.id || total !== p.n) { id = p.id; total = p.n; parts = {}; }
        const dup = !!parts[p.i];
        parts[p.i] = p.payload;
        return state({ duplicate: dup });
      },
      reset() { id = null; total = 0; parts = {}; },
      state: state
    };
  }
  // Accepts what a person might paste into Import: a full share link, "#board=...", a bare token, or a single-part QR text.
  function extractToken(input) {
    const t = String(input == null ? '' : input).trim();
    if (!t) return null;
    const part = parsePart(t);
    if (part) return part.n === 1 ? { kind: 'token', token: part.payload } : { kind: 'part', part: part };
    const m = t.match(/[#?&]board=([A-Za-z0-9_.\-%]+)/) || t.match(/^board=([A-Za-z0-9_.\-%]+)$/);
    if (m) return { kind: 'token', token: m[1] };
    const b = t.match(/[#?&]bundle=([A-Za-z0-9_.\-%]+)/);
    if (b) return { kind: 'token', token: b[1] };
    const bare = t.replace(/\s+/g, '');
    if (/^(?:z\.)?[A-Za-z0-9_\-]{20,}={0,2}$/.test(bare)) return { kind: 'token', token: bare };
    return null;
  }
  const api = { MAGIC, MAX_PART, MAX_PARTS, splitToken, parsePart, createAssembler, extractToken };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QRShare = api;
})(typeof self !== 'undefined' ? self : this);
