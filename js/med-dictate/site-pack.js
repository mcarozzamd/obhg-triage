/* med-dictate/site-pack.js — 60-second Hospital / Site Pack setup + offline QR share.
 * CHRISTUS St. Michael (site-csm.js) stays the out-of-the-box default. A custom pack saved on this
 * device takes priority over it inside MedDictate.normalize(). Sharing uses board.html#sitepack=<payload>
 * and an inline SVG QR from qr-svg.js. 100% local: zero network, zero PHI. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MedDictateSitePack = api;
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const KEY = 'medDictate.sitePack';
  let mem = null;

  function read() {
    try {
      if (typeof localStorage === 'undefined') return mem;
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return mem; }
  }
  function write(pack) {
    mem = pack;
    try {
      if (typeof localStorage !== 'undefined') {
        if (pack) localStorage.setItem(KEY, JSON.stringify(pack));
        else localStorage.removeItem(KEY);
      }
    } catch (_) {}
    return pack;
  }

  function cleanText(s, max) { return String(s == null ? '' : s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max || 60); }

  function expandRooms(spec) {
    const out = [];
    const parts = String(spec || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/^(?:(.*?)\s+)?(\d{1,4})\s*[-\u2013]\s*(\d{1,4})$/);
      if (m) {
        const prefix = (m[1] || '').trim();
        let a = +m[2], b = +m[3];
        if (a > b) { const t = a; a = b; b = t; }
        if (b - a > 200) continue;
        for (let n = a; n <= b; n++) out.push((prefix ? prefix + ' ' : '') + n);
      } else out.push(part.replace(/\s+/g, ' '));
    }
    return Array.from(new Set(out)).slice(0, 300);
  }

  function parseProviders(text) {
    const lines = Array.isArray(text) ? text : String(text || '').split(/[\n,;]+/);
    const out = [];
    for (let line of lines) {
      if (line && typeof line === 'object') {
        const name = cleanText(line.name, 60);
        if (name) out.push({ name: name, aliases: (line.aliases || []).map(a => cleanText(a, 40)).filter(Boolean) });
        continue;
      }
      line = String(line || '').trim();
      if (!line) continue;
      const bits = line.split('|').map(x => cleanText(x, 60)).filter(Boolean);
      if (!bits.length) continue;
      out.push({ name: bits[0], aliases: bits.slice(1) });
    }
    return out.slice(0, 80);
  }

  function normalizePack(input) {
    input = input || {};
    const name = cleanText(input.name, 60);
    const roomSpec = cleanText(input.roomSpec != null ? input.roomSpec : (input.rooms || []).join(', '), 600);
    const rooms = Array.isArray(input.rooms) && input.roomSpec == null ? input.rooms.map(r => cleanText(r, 20)).filter(Boolean) : expandRooms(roomSpec);
    const providers = parseProviders(input.providers || []);
    return { v: 1, name: name, roomSpec: roomSpec, rooms: rooms, providers: providers, customized: true };
  }

  /* Build phrase rules: spoken aliases -> provider name. Room lists are stored for sharing/reference. */
  function toCorePack(pack) {
    if (!pack) return null;
    const phrases = [];
    for (const p of pack.providers || []) {
      for (const a of p.aliases || []) {
        if (a && a.toLowerCase() !== p.name.toLowerCase()) phrases.push({ from: a.toLowerCase(), to: p.name, rule: 'site-provider', ignoreNameCue: true });
      }
    }
    return { id: 'custom', name: pack.name, phrases: phrases, patterns: [], rooms: pack.rooms || [], providers: pack.providers || [] };
  }

  function b64urlEncode(str) {
    const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str) : null;
    let bin = '';
    if (bytes) for (const b of bytes) bin += String.fromCharCode(b);
    else bin = unescape(encodeURIComponent(str));
    const b64 = (typeof btoa === 'function') ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(s) {
    let b64 = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = (typeof atob === 'function') ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(bytes) : decodeURIComponent(escape(bin));
  }

  function encodePack(pack) {
    const p = normalizePack(pack);
    const compact = { v: 1, n: p.name, r: p.roomSpec || p.rooms.join(', '), p: p.providers.map(x => [x.name].concat(x.aliases).join('|')) };
    return b64urlEncode(JSON.stringify(compact));
  }
  function decodePack(token) {
    const obj = JSON.parse(b64urlDecode(token));
    if (!obj || typeof obj !== 'object' || obj.v !== 1) throw new Error('Not a Site Pack link.');
    return normalizePack({ name: obj.n, roomSpec: obj.r || '', providers: obj.p || [] });
  }
  function shareUrl(pack, base) {
    let b = base;
    if (!b && typeof location !== 'undefined') b = location.origin + location.pathname.replace(/[^/]*$/, '') + 'board.html';
    return (b || 'board.html') + '#sitepack=' + encodePack(pack);
  }
  function parseHash(hash) {
    const m = String(hash || '').match(/[#&]sitepack=([A-Za-z0-9_\-]+)/);
    if (!m) return null;
    try { return decodePack(m[1]); } catch (_) { return null; }
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  const api = {
    KEY: KEY,
    get: function () { const p = read(); return p && p.customized ? p : null; },
    save: function (input) { return write(normalizePack(input)); },
    reset: function () { write(null); return null; },
    activePack: function () { const p = api.get(); return p ? toCorePack(p) : null; },
    providerNames: function () {
      const p = api.get();
      const out = [];
      if (p) for (const x of p.providers) { out.push(x.name); for (const a of x.aliases) out.push(a); for (const w of x.name.split(/\s+/)) out.push(w); }
      return out;
    },
    expandRooms: expandRooms,
    encode: encodePack,
    decode: decodePack,
    shareUrl: shareUrl,
    parseHash: parseHash,
    normalizePack: normalizePack,

    /* Confirmation prompt for board.html#sitepack=... Never applies without a tap. */
    offerFromHash: function (hash) {
      if (typeof document === 'undefined') return false;
      const h = hash != null ? hash : (typeof location !== 'undefined' ? location.hash : '');
      const pack = parseHash(h);
      if (!pack) return false;
      let bar = document.getElementById('mdSitePackPrompt');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'mdSitePackPrompt';
        bar.className = 'md-sitepack-prompt';
        bar.setAttribute('role', 'dialog');
        bar.setAttribute('aria-label', 'Load Site Pack');
        document.body.appendChild(bar);
      }
      const n = pack.providers.length;
      bar.innerHTML = '<div class="md-sitepack-prompt-card"><p><strong>Load Site Pack: ' + esc(pack.name || 'Unnamed unit') + '</strong> (' + n + ' provider' + (n === 1 ? '' : 's') + ')?</p>' +
        '<p class="md-sitepack-detail">' + esc(pack.rooms.length ? pack.rooms.length + ' rooms' : 'No room list') + ' · saved on this device only</p>' +
        '<div class="md-modal-foot"><button type="button" class="md-btn-primary" id="mdSitePackApply">Apply</button><button type="button" class="md-btn-sec" id="mdSitePackCancel">Cancel</button></div></div>';
      bar.classList.add('show');
      const clearHash = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {} };
      bar.querySelector('#mdSitePackApply').onclick = () => { write(pack); bar.classList.remove('show'); clearHash(); if (root.MedDictateUIKit) root.MedDictateUIKit.toast('Site Pack loaded: ' + (pack.name || 'custom')); };
      bar.querySelector('#mdSitePackCancel').onclick = () => { bar.classList.remove('show'); clearHash(); };
      return true;
    },

    open: function () {
      if (typeof document === 'undefined') return;
      let mask = document.getElementById('mdSitePackMask');
      if (!mask) {
        mask = document.createElement('div');
        mask.id = 'mdSitePackMask';
        mask.className = 'md-modal-mask';
        mask.setAttribute('role', 'dialog');
        mask.setAttribute('aria-modal', 'true');
        mask.setAttribute('aria-label', 'Hospital / Site Pack');
        mask.innerHTML =
          '<div class="md-modal-card">' +
            '<div class="md-modal-head"><h3>Hospital / Site Pack</h3><button type="button" class="md-close" id="mdSitePackClose" aria-label="Close">×</button></div>' +
            '<p class="md-modal-sub">Set up your unit in under a minute. Saved on this device only. Default: CHRISTUS St. Michael.</p>' +
            '<p class="md-sitepack-status" id="mdSitePackStatus"></p>' +
            '<label class="md-field">Hospital / Unit Name<input id="mdSiteName" type="text" placeholder="e.g. CSM L&amp;D or UAMS L&amp;D" autocomplete="off"></label>' +
            '<label class="md-field">Unit Room Prefix / Room List<input id="mdSiteRooms" type="text" placeholder="e.g. 2N 224-245, or 4K 401, 4K 402" autocomplete="off"></label>' +
            '<label class="md-field">Local Attending / Provider Names <span class="md-opt">(optional, one per line; add spoken aliases after |)</span><textarea id="mdSiteProviders" rows="4" placeholder="Example Provider | alias one"></textarea></label>' +
            '<div class="md-modal-foot">' +
              '<button type="button" class="md-btn-primary" id="mdSiteSave">Save Site Pack</button>' +
              '<button type="button" class="md-btn-sec" id="mdSiteShare">Show QR Share</button>' +
              '<button type="button" class="md-btn-danger" id="mdSiteReset">Reset to CSM Default</button>' +
            '</div>' +
            '<div id="mdSiteShareBox" class="md-site-share" hidden></div>' +
            '<div id="mdSiteMsg" class="md-modal-msg" role="status"></div>' +
          '</div>';
        document.body.appendChild(mask);
        mask.addEventListener('click', ev => { if (ev.target === mask) mask.classList.remove('open'); });
      }
      const $ = id => mask.querySelector('#' + id);
      const cur = api.get();
      $('mdSiteName').value = cur ? cur.name : '';
      $('mdSiteRooms').value = cur ? (cur.roomSpec || cur.rooms.join(', ')) : '';
      $('mdSiteProviders').value = cur ? cur.providers.map(p => [p.name].concat(p.aliases).join(' | ')).join('\n') : '';
      $('mdSitePackStatus').textContent = cur ? 'Active: ' + (cur.name || 'custom') + ' (' + cur.providers.length + ' providers, ' + cur.rooms.length + ' rooms)' : 'Active: CHRISTUS St. Michael (default)';
      $('mdSiteShareBox').hidden = true;
      $('mdSiteMsg').textContent = '';
      const draft = () => normalizePack({ name: $('mdSiteName').value, roomSpec: $('mdSiteRooms').value, providers: $('mdSiteProviders').value });
      $('mdSitePackClose').onclick = () => mask.classList.remove('open');
      $('mdSiteSave').onclick = () => {
        const d = draft();
        if (!d.name) { $('mdSiteMsg').textContent = 'Enter a hospital / unit name first.'; return; }
        api.save(d);
        $('mdSitePackStatus').textContent = 'Active: ' + d.name + ' (' + d.providers.length + ' providers, ' + d.rooms.length + ' rooms)';
        $('mdSiteMsg').textContent = 'Saved. This Site Pack now takes priority over the CSM default on this device.';
      };
      $('mdSiteReset').onclick = () => {
        api.reset();
        $('mdSiteName').value = ''; $('mdSiteRooms').value = ''; $('mdSiteProviders').value = '';
        $('mdSiteShareBox').hidden = true;
        $('mdSitePackStatus').textContent = 'Active: CHRISTUS St. Michael (default)';
        $('mdSiteMsg').textContent = 'Reset to the CHRISTUS St. Michael default.';
      };
      $('mdSiteShare').onclick = () => {
        const d = api.get() || draft();
        const box = $('mdSiteShareBox');
        if (!d.name) { $('mdSiteMsg').textContent = 'Enter a hospital / unit name first.'; return; }
        const url = shareUrl(d);
        let svg = '';
        try {
          const qr = root.MedDictateQR;
          svg = qr ? qr.toSvg(url, { px: 220, label: 'Site Pack QR code' }) : '';
        } catch (e) { svg = '<p class="md-modal-sub">' + esc(e.message) + '</p>'; }
        box.hidden = false;
        box.innerHTML = '<p class="md-subhead">Scan or share this link</p><div class="md-qr" id="mdSiteQr">' + svg + '</div>' +
          '<textarea class="md-share-link" id="mdSiteLink" rows="3" readonly></textarea>' +
          '<p class="md-modal-sub">Opening the link asks before loading — nothing is overwritten without a tap.</p>';
        box.querySelector('#mdSiteLink').value = url;
      };
      mask.classList.add('open');
    }
  };

  if (typeof document !== 'undefined' && typeof location !== 'undefined') {
    const boot = () => { if (/sitepack=/.test(location.hash || '')) api.offerFromHash(location.hash); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
    if (typeof root.addEventListener === 'function') root.addEventListener('hashchange', () => { if (/sitepack=/.test(location.hash || '')) api.offerFromHash(location.hash); });
  }
  return api;
}));
