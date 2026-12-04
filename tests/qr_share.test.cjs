// QR share: token -> numbered parts -> real QR images -> scanned back -> same board. Fake initials only, no PHI.
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const QR = require('../js/qr-share.js');
const qrcode = require('../js/vendor/qrcode-generator.min.js');
const jsQR = require('../js/vendor/jsqr.min.js');

const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenOf = obj => 'z.' + b64url(zlib.deflateRawSync(Buffer.from(JSON.stringify(obj))));
const decodeToken = tok => JSON.parse(zlib.inflateRawSync(Buffer.from(tok.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64')).toString('utf8'));
// Deterministic pseudo-random text so the board does not compress away.
function board(n) {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const word = () => Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(rnd() * 26)]).join('');
  const patients = {};
  for (let i = 0; i < n; i++) patients['ld:' + (200 + i)] = { initials: 'AB' + (i % 10), gp: '2/1', ga: '39w2d', provider: 'private', private_md: 'Dr ' + word(),
    notes: [word(), word(), word(), word(), word()].join(' '), updated: '2026-12-04T20:00:00.000Z', fields: { exam: { value: Math.floor(rnd() * 10) + ' cm ' + word(), updated: '2026-12-04T20:00:00.000Z' } } };
  return { type: 'obhg-ld-board', version: 2, schema: 2, patients, unassigned: [] };
}
function qrImage(text) {
  const q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
  const count = q.getModuleCount(), scale = 6, quiet = 4, size = (count + quiet * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (q.isDark(r, c))
    for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
      const o = (((r + quiet) * scale + y) * size + (c + quiet) * scale + x) * 4; data[o] = data[o + 1] = data[o + 2] = 0;
    }
  return { data, size };
}
const scan = text => { const im = qrImage(text); const r = jsQR(im.data, im.size, im.size); return r && r.data; };

test('small board is one part and round-trips', () => {
  const b = board(1), tok = tokenOf(b), parts = QR.splitToken(tok, { id: 'abcd' });
  assert.equal(parts.length, 1);
  assert.match(parts[0], /^OBQR1:abcd:1\/1:z\./);
  const a = QR.createAssembler(); const st = a.add(parts[0]);
  assert.ok(st.complete); assert.deepEqual(decodeToken(st.token), b);
});

test('large board splits into numbered parts, assembles in any order, ignores repeats', () => {
  const b = board(40), tok = tokenOf(b), parts = QR.splitToken(tok, { id: 'wxyz' });
  assert.ok(parts.length >= 3, 'expected several parts, got ' + parts.length);
  parts.forEach((p, i) => assert.ok(p.startsWith('OBQR1:wxyz:' + (i + 1) + '/' + parts.length + ':')));
  assert.ok(parts.every(p => p.length < QR.MAX_PART + 30));
  const a = QR.createAssembler(); let st;
  for (const p of parts.slice().reverse()) { st = a.add(p); a.add(p); }
  assert.ok(st.complete && st.count === parts.length);
  assert.equal(st.token, tok); assert.deepEqual(decodeToken(st.token), b);
});

test('incomplete set is not complete; a different share restarts the set', () => {
  const tok = tokenOf(board(40)), parts = QR.splitToken(tok, { id: 'aaaa' }), other = QR.splitToken(tokenOf(board(30)), { id: 'bbbb' });
  const a = QR.createAssembler();
  a.add(parts[0]); const mid = a.add(parts[1]);
  assert.equal(mid.complete, false); assert.deepEqual(mid.have, [1, 2]);
  const sw = a.add(other[0]); assert.equal(sw.id, 'bbbb'); assert.deepEqual(sw.have, [1]);
  assert.equal(a.add('hello').ok, false);
});

test('every part survives a real QR image round trip (what the camera sees)', () => {
  const b = board(25), tok = tokenOf(b), parts = QR.splitToken(tok);
  const a = QR.createAssembler(); let st;
  for (const p of parts) { const got = scan(p); assert.equal(got, p, 'QR image decoded to the same text'); st = a.add(got); }
  assert.ok(st.complete); assert.deepEqual(decodeToken(st.token), b);
});

test('extractToken reads links, codes and single-part QR text', () => {
  const tok = tokenOf(board(2));
  assert.deepEqual(QR.extractToken('https://example.test/app/board.html#board=' + tok), { kind: 'token', token: tok });
  assert.deepEqual(QR.extractToken('  board=' + tok + '\n'), { kind: 'token', token: tok });
  assert.deepEqual(QR.extractToken(tok), { kind: 'token', token: tok });
  assert.deepEqual(QR.extractToken(QR.splitToken(tok, { id: 'q1q1' })[0]), { kind: 'token', token: tok });
  assert.equal(QR.extractToken('not a board'), null);
  assert.equal(QR.extractToken(''), null);
  const multi = QR.splitToken(tokenOf(board(40)), { id: 'mm22' });
  assert.equal(QR.extractToken(multi[0]).kind, 'part');
});

test('a board too large for QR codes is refused with a clear message', () => {
  assert.throws(() => QR.splitToken('a'.repeat(QR.MAX_PART * QR.MAX_PARTS + 1)), /too large/);
});
