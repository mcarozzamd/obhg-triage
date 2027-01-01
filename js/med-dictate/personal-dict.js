/* med-dictate/personal-dict.js — On-device Personal Dictation Dictionary (localStorage, zero cloud).
 * Exposes window.MedDictatePersonal and window.MedDictatePersonalUI (plus CommonJS export for Node). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MedDictatePersonal = api.store;
    root.MedDictatePersonalUI = api.ui;
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const STORAGE_KEY = 'med_dictate_personal_v1';
  let memoryFallback = [];

  function readAll() {
    try {
      if (typeof localStorage === 'undefined') return memoryFallback.slice();
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(x => x && x.spoken && x.replacement) : [];
    } catch (_) {
      return memoryFallback.slice();
    }
  }

  function writeAll(arr) {
    const clean = (Array.isArray(arr) ? arr : [])
      .filter(x => x && String(x.spoken || '').trim() && String(x.replacement || '').trim())
      .map(x => ({ spoken: String(x.spoken).trim(), replacement: String(x.replacement).trim() }));
    memoryFallback = clean.slice();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      }
    } catch (_) {}
    return clean;
  }

  const store = {
    list: function () { return readAll(); },
    set: function (spoken, replacement) {
      const s = String(spoken || '').trim();
      const r = String(replacement || '').trim();
      if (!s || !r) return readAll();
      const items = readAll().filter(x => x.spoken.toLowerCase() !== s.toLowerCase());
      items.push({ spoken: s, replacement: r });
      return writeAll(items);
    },
    remove: function (spoken) {
      const s = String(spoken || '').trim().toLowerCase();
      return writeAll(readAll().filter(x => x.spoken.toLowerCase() !== s));
    },
    clear: function () { return writeAll([]); },
    exportJSON: function () { return JSON.stringify(readAll(), null, 2); },
    importJSON: function (json) {
      const parsed = typeof json === 'string' ? JSON.parse(json) : json;
      if (!Array.isArray(parsed)) throw new Error('Expected JSON array of { spoken, replacement } pairs.');
      const cur = readAll();
      const map = new Map(cur.map(x => [x.spoken.toLowerCase(), x]));
      for (const item of parsed) {
        if (item && item.spoken && item.replacement) {
          map.set(String(item.spoken).trim().toLowerCase(), {
            spoken: String(item.spoken).trim(),
            replacement: String(item.replacement).trim()
          });
        }
      }
      return writeAll(Array.from(map.values()));
    }
  };


  /* ---------- On-device self-learning: undo counts + suppression (localStorage only) ---------- */
  const UNDO_KEY = 'medDictate.undoCounts';
  const SUP_KEY = 'medDictate.suppressed';
  const memKV = {};

  function kvGet(key, fallback) {
    try {
      if (typeof localStorage === 'undefined') return key in memKV ? JSON.parse(memKV[key]) : fallback;
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }
  function kvSet(key, val) {
    try {
      if (typeof localStorage === 'undefined') { memKV[key] = JSON.stringify(val); return; }
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) { memKV[key] = JSON.stringify(val); }
  }
  function normTerm(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }
  function ruleKey(from, to) { return normTerm(from) + ' \u2192 ' + normTerm(to); }

  const learn = {
    ruleKey: ruleKey,
    undoCounts: function () { const o = kvGet(UNDO_KEY, {}); return (o && typeof o === 'object') ? o : {}; },
    suppressed: function () {
      const a = kvGet(SUP_KEY, []);
      return Array.isArray(a) ? a.filter(x => x && x.from && x.to) : [];
    },
    isSuppressed: function (from, to) {
      const k = ruleKey(from, to);
      return learn.suppressed().some(x => ruleKey(x.from, x.to) === k);
    },
    suppress: function (from, to) {
      const f = String(from || '').trim(), t = String(to || '').trim();
      if (!f || !t) return learn.suppressed();
      const list = learn.suppressed();
      if (!list.some(x => ruleKey(x.from, x.to) === ruleKey(f, t))) list.push({ from: f, to: t });
      kvSet(SUP_KEY, list);
      return list;
    },
    unsuppress: function (from, to) {
      const k = ruleKey(from, to);
      kvSet(SUP_KEY, learn.suppressed().filter(x => ruleKey(x.from, x.to) !== k));
      const counts = learn.undoCounts();
      delete counts[k];
      kvSet(UNDO_KEY, counts);
      return learn.suppressed();
    },
    /* Called when a user taps a correction chip to undo from -> to. Suppresses on the 2nd undo. */
    recordUndo: function (from, to) {
      const f = String(from || '').trim(), t = String(to || '').trim();
      if (!f || !t) return { count: 0, suppressed: false, justSuppressed: false };
      const k = ruleKey(f, t);
      const counts = learn.undoCounts();
      const count = (Number(counts[k]) || 0) + 1;
      counts[k] = count;
      kvSet(UNDO_KEY, counts);
      const already = learn.isSuppressed(f, t);
      let justSuppressed = false;
      if (count >= 2 && !already) { learn.suppress(f, t); justSuppressed = true; }
      return { count: count, suppressed: already || justSuppressed, justSuppressed: justSuppressed, from: f, to: t };
    },
    clearLearning: function () { kvSet(UNDO_KEY, {}); kvSet(SUP_KEY, []); }
  };

  /* ---------- Manual-edit detection: 1-tap "Always fix X -> Y?" ---------- */
  const CLINICAL_ABBR = new Set(['bp', 'ga', 'or', 'ed', 'er', 'iv', 'im', 'po', 'pr', 'cs', 'ns', 'pp', 'ld', 'ap', 'hr', 'rr', 'txa', 'gbs', 'pph', 'rom', 'efw', 'nst', 'bpp', 'afi', 'fse', 'gdm', 'mtp', 'ebl', 'qbl', 'svd', 'iol', 'ppd', 'pod', 'vbac', 'bmi', 'rh', 'ab', 'us', 'ct', 'mr']);
  function words(s) { return String(s == null ? '' : s).trim().split(/\s+/).filter(Boolean); }
  function bare(w) { return String(w || '').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9:/.\-]+$/g, ''); }
  function looksUnsafeToken(w) {
    const b = bare(w);
    if (!b) return true;
    if (/\d/.test(b)) return true;                                   // numbers, times, rooms, dates, doses
    if (/^[A-Z]{2,3}$/.test(b) && !CLINICAL_ABBR.has(b.toLowerCase())) return true; // initials
    if (/^(?:[2-6][ns]|ed|er|icu|pcu|pacu|or|tr[12])$/i.test(b)) return true;       // unit / room prefixes
    if (/[:\/]/.test(b)) return true;
    return false;
  }
  function looksRoomy(span) {
    return /\b(?:room|rm)\b/i.test(span) || /\b[2-6][NS]\s+\d/i.test(span) || /\b(?:ED|ER|ICU|PCU|PACU|OR)\s+\d/i.test(span);
  }
  /* Returns { from, to } when exactly one contiguous 1-3 word span changed between two texts, else null. */
  function detectManualEdit(before, after) {
    const a = words(before), b = words(after);
    if (!a.length || !b.length) return null;
    if (a.join(' ') === b.join(' ')) return null;
    let p = 0;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    let s = 0;
    while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    const oldMid = a.slice(p, a.length - s), newMid = b.slice(p, b.length - s);
    if (!oldMid.length || !newMid.length) return null;          // pure insertion / deletion
    if (oldMid.length > 3 || newMid.length > 3) return null;    // long prose edits
    const from = oldMid.map(bare).join(' ').trim(), to = newMid.map(bare).join(' ').trim();
    if (!from || !to) return null;
    if (from === to) return null;
    if (looksRoomy(oldMid.join(' ') + ' ' + newMid.join(' '))) return null;
    if (oldMid.some(looksUnsafeToken) || newMid.some(looksUnsafeToken)) return null;
    if (!/[A-Za-z]/.test(from) || !/[A-Za-z]/.test(to)) return null;
    if (from.length < 3 && to.length < 3) return null;
    return { from: from, to: to };
  }

  /* ---------- Zero-PHI "Share Missing Terms" sanitizer ---------- */
  const BUILTIN_PROVIDER_NAMES = ['shuman', 'wyatt', 'kelley', 'ledley', 'leonard', 'ofori', 'olsen', 'sehgal', 'pagette', 'cunningham', 'bingham', 'gillean', 'godley', 'mason', 'mccain', 'greathouse', 'wilson', 'jayaprabhu', 'castellanos', 'bolinjkar', 'calaway', 'kenny', 'lopez', 'nieves', 'reynolds', 'seifer', 'sharrock', 'waters', 'maggie', 'collom', 'carney'];
  function providerNameSet() {
    const set = new Set(BUILTIN_PROVIDER_NAMES);
    try {
      const sp = root.MedDictateSitePack;
      if (sp && typeof sp.providerNames === 'function') for (const n of sp.providerNames()) set.add(String(n).toLowerCase());
    } catch (_) {}
    return set;
  }
  function phiReason(text, names) {
    const t = String(text || '').trim();
    if (!t) return 'empty';
    const digits = t.replace(/\D/g, '');
    if (digits.length >= 3) return 'number/date/MRN/phone';
    if (/\b\d{1,2}[:\/]\d{1,2}\b/.test(t)) return 'date/time';
    if (/\b(?:[2-6][ns]|tr\s?[12])\b/i.test(t)) return 'room';
    if (/\b(?:ed|er|icu|pcu|pacu|or|nicu|room|rm)\s*#?\s*\d/i.test(t)) return 'room';
    if (/^\d{2,4}[a-z]?$/i.test(t)) return 'room';
    for (const w of t.split(/\s+/)) {
      const b = bare(w);
      if (/^[A-Z]{2,3}$/.test(b) && !CLINICAL_ABBR.has(b.toLowerCase())) return 'initials';
      if (names.has(b.toLowerCase())) return 'provider name';
    }
    if (/\b(?:dr|doctor|nurse|mr|mrs|ms)\.?\s+[a-z]/i.test(t)) return 'person name';
    if (t.length > 40 || t.split(/\s+/).length > 4) return 'too long';
    return null;
  }
  function exportShareableTerms(opts) {
    opts = opts || {};
    const names = providerNameSet();
    const kept = [], dropped = [];
    const seen = new Set();
    const consider = (from, to, kind) => {
      const f = String(from || '').trim(), t = String(to || '').trim();
      if (!f || !t) return;
      const k = kind + '|' + ruleKey(f, t);
      if (seen.has(k)) return;
      seen.add(k);
      const why = phiReason(f, names) || phiReason(t, names);
      if (why) dropped.push({ kind: kind, reason: why });
      else kept.push(kind === 'suppressed' ? { heard: f, term: t, suppressed: true } : { heard: f, term: t });
    };
    for (const e of store.list()) consider(e.spoken, e.replacement, 'personal');
    if (opts.includeSuppressed !== false) for (const e of learn.suppressed()) consider(e.from, e.to, 'suppressed');
    return {
      format: 'med-dictate-shared-terms',
      version: 1,
      note: 'Generic heard -> clinical term pairs only. Rooms, initials, numbers, dates, and provider names are removed automatically.',
      terms: kept,
      droppedCount: dropped.length
    };
  }
  function shareableText(payload) {
    const p = payload || exportShareableTerms();
    const lines = ['Dictation terms (zero PHI) - ' + p.terms.length + ' pair' + (p.terms.length === 1 ? '' : 's') + (p.droppedCount ? ', ' + p.droppedCount + ' private-looking entr' + (p.droppedCount === 1 ? 'y' : 'ies') + ' removed' : '')];
    for (const t of p.terms) lines.push(t.heard + ' -> ' + t.term + (t.suppressed ? '   (do not auto-fix)' : ''));
    return lines.join('\n');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const ui = {
    open: function (onChange) {
      if (typeof document === 'undefined') return;
      let mask = document.getElementById('mdPersonalMask');
      if (!mask) {
        mask = document.createElement('div');
        mask.id = 'mdPersonalMask';
        mask.className = 'md-modal-mask';
        mask.setAttribute('role', 'dialog');
        mask.setAttribute('aria-modal', 'true');
        mask.setAttribute('aria-label', 'Personal Dictation Dictionary');
        mask.innerHTML =
          '<div class="md-modal-card">' +
            '<div class="md-modal-head">' +
              '<h3>Personal Dictation Dictionary</h3>' +
              '<button type="button" class="md-close" id="mdPersonalClose" aria-label="Close">×</button>' +
            '</div>' +
            '<p class="md-modal-sub">100% on-device (saved in this browser only). Add custom spoken-to-medical fixes for your accent or local names — these always take top priority.</p>' +
            '<form id="mdPersonalForm" class="md-personal-form">' +
              '<input id="mdSpokenIn" type="text" placeholder="Heard (e.g. method gene)" autocomplete="off" required>' +
              '<span class="md-arrow" aria-hidden="true">→</span>' +
              '<input id="mdReplaceIn" type="text" placeholder="Replace with (e.g. Methergine)" autocomplete="off" required>' +
              '<button type="submit" class="md-btn-primary">Add</button>' +
            '</form>' +
            '<div id="mdPersonalList" class="md-personal-list"></div>' +
            '<div id="mdSuppressedWrap" class="md-suppressed"></div>' +
            '<div class="md-modal-foot">' +
              '<button type="button" id="mdExportBtn" class="md-btn-sec">Export JSON</button>' +
              '<button type="button" id="mdShareTermsBtn" class="md-btn-sec" data-share-terms>Share Missing Terms (Zero PHI)</button>' +
              '<button type="button" id="mdImportBtn" class="md-btn-sec">Import JSON</button>' +
              '<input type="file" id="mdImportFile" accept="application/json,.json" hidden>' +
              '<button type="button" id="mdClearBtn" class="md-btn-danger">Clear all</button>' +
            '</div>' +
            '<div id="mdSharePreview" class="md-share-preview" hidden></div>' +
            '<div id="mdPersonalMsg" class="md-modal-msg" role="status"></div>' +
          '</div>';
        document.body.appendChild(mask);
        mask.addEventListener('click', ev => { if (ev.target === mask) mask.classList.remove('open'); });
      }

      const listEl = mask.querySelector('#mdPersonalList');
      const msgEl = mask.querySelector('#mdPersonalMsg');
      const form = mask.querySelector('#mdPersonalForm');
      const spokenIn = mask.querySelector('#mdSpokenIn');
      const replaceIn = mask.querySelector('#mdReplaceIn');

      function renderSuppressed() {
        const wrap = mask.querySelector('#mdSuppressedWrap');
        if (!wrap) return;
        const items = learn.suppressed();
        if (!items.length) { wrap.innerHTML = ''; return; }
        wrap.innerHTML = '<p class="md-subhead">Suppressed on this device (never auto-fixed)</p><ul>' + items.map((it, i) =>
          '<li><span><strong>“' + esc(it.from) + '”</strong> → <code>' + esc(it.to) + '</code></span>' +
          '<button type="button" class="md-btn-sec md-unsuppress" data-unsup="' + i + '">Un-suppress</button></li>'
        ).join('') + '</ul>';
        wrap.querySelectorAll('[data-unsup]').forEach(btn => {
          btn.onclick = () => {
            const it = learn.suppressed()[+btn.getAttribute('data-unsup')];
            if (!it) return;
            learn.unsuppress(it.from, it.to);
            msgEl.textContent = 'Restored “' + it.from + '” → ' + it.to + '.';
            renderSuppressed();
            if (onChange) onChange();
          };
        });
      }

      function renderList() {
        renderSuppressed();
        const items = store.list();
        if (!items.length) {
          listEl.innerHTML = '<p class="md-empty">No personal entries yet. Built-in OB/GYN (200+ fixes) and site rules are already active.</p>';
          return;
        }
        listEl.innerHTML = '<ul>' + items.map(it =>
          '<li><span><strong>“' + esc(it.spoken) + '”</strong> → <code>' + esc(it.replacement) + '</code></span>' +
          '<button type="button" class="md-del" data-del="' + esc(it.spoken) + '" aria-label="Delete">Remove</button></li>'
        ).join('') + '</ul>';
        listEl.querySelectorAll('[data-del]').forEach(btn => {
          btn.onclick = () => {
            store.remove(btn.getAttribute('data-del'));
            renderList();
            if (onChange) onChange();
          };
        });
      }

      mask.querySelector('#mdPersonalClose').onclick = () => mask.classList.remove('open');
      form.onsubmit = ev => {
        ev.preventDefault();
        const sp = spokenIn.value.trim(), rp = replaceIn.value.trim();
        if (!sp || !rp) return;
        store.set(sp, rp);
        spokenIn.value = '';
        replaceIn.value = '';
        msgEl.textContent = 'Saved “' + sp + '” → ' + rp;
        renderList();
        if (onChange) onChange();
      };
      mask.querySelector('#mdExportBtn').onclick = () => {
        const blob = new Blob([store.exportJSON()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'med-dictate-personal.json';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        msgEl.textContent = 'Exported personal dictionary JSON.';
      };
      const fileIn = mask.querySelector('#mdImportFile');
      mask.querySelector('#mdImportBtn').onclick = () => fileIn.click();
      fileIn.onchange = () => {
        const f = fileIn.files && fileIn.files[0];
        if (!f) return;
        const fr = new FileReader();
        fr.onload = () => {
          try {
            const items = store.importJSON(String(fr.result || '[]'));
            msgEl.textContent = 'Imported ' + items.length + ' entries.';
            renderList();
            if (onChange) onChange();
          } catch (err) {
            msgEl.textContent = 'Import failed: ' + (err && err.message || 'invalid JSON');
          }
          fileIn.value = '';
        };
        fr.readAsText(f);
      };
      mask.querySelector('#mdClearBtn').onclick = () => {
        if (!store.list().length) return;
        store.clear();
        msgEl.textContent = 'Cleared personal dictionary.';
        renderList();
        if (onChange) onChange();
      };

      const shareBtn = mask.querySelector('#mdShareTermsBtn');
      const shareBox = mask.querySelector('#mdSharePreview');
      if (shareBtn && shareBox) shareBtn.onclick = () => {
        const payload = exportShareableTerms();
        const text = shareableText(payload);
        shareBox.hidden = false;
        shareBox.innerHTML =
          '<p class="md-subhead">Preview — exactly what will be shared</p>' +
          '<p class="md-share-note">' + esc(payload.note) + '</p>' +
          '<pre class="md-share-text" id="mdShareText"></pre>' +
          '<details><summary>JSON</summary><pre class="md-share-text" id="mdShareJson"></pre></details>' +
          '<div class="md-modal-foot">' +
            '<button type="button" class="md-btn-primary" id="mdShareCopyBtn">Copy</button>' +
            '<button type="button" class="md-btn-sec" id="mdShareCloseBtn">Hide preview</button>' +
          '</div>';
        shareBox.querySelector('#mdShareText').textContent = text;
        shareBox.querySelector('#mdShareJson').textContent = JSON.stringify(payload, null, 2);
        shareBox.querySelector('#mdShareCloseBtn').onclick = () => { shareBox.hidden = true; };
        shareBox.querySelector('#mdShareCopyBtn').onclick = () => {
          const done = () => { msgEl.textContent = 'Copied ' + payload.terms.length + ' zero-PHI term pair(s).'; };
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { msgEl.textContent = 'Copy unavailable — select the preview text instead.'; });
            else msgEl.textContent = 'Select the preview text to copy it.';
          } catch (_) { msgEl.textContent = 'Select the preview text to copy it.'; }
        };
      };

      msgEl.textContent = '';
      renderList();
      mask.classList.add('open');
      spokenIn.focus();
    }
  };

  /* ---------- UI helpers: toast, undo hook, "Always fix" chip ---------- */
  function toast(msg) {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('mdLearnToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mdLearnToast';
      el.className = 'md-learn-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 4200);
  }

  /* Call from a correction-chip undo handler with the undone correction's from/to. */
  function noteUndo(from, to) {
    const res = learn.recordUndo(from, to);
    if (res.justSuppressed) toast('Suppressed "' + res.from + ' → ' + res.to + '" on this device — manage in Personal Dictionary');
    return res;
  }
  function suppressNow(from, to) {
    learn.suppress(from, to);
    toast('Suppressed "' + String(from).trim() + ' → ' + String(to).trim() + '" on this device — manage in Personal Dictionary');
  }

  /* Adds a small "Don't fix again" button next to each undo chip inside container. lookup(id) -> {from,to}. */
  function decorateUndoChips(container, idAttr, lookup, onSuppressed) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    container.querySelectorAll('[' + idAttr + ']').forEach(chip => {
      if (chip.nextSibling && chip.nextSibling.classList && chip.nextSibling.classList.contains('md-never')) return;
      const info = lookup(chip.getAttribute(idAttr));
      if (!info || !info.from || !info.to) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'md-never';
      b.textContent = "Don't fix again";
      b.title = 'Stop auto-correcting "' + info.from + '" → ' + info.to + ' on this device';
      b.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        suppressNow(info.from, info.to);
        chip.click();
        if (onSuppressed) onSuppressed(info);
      };
      chip.insertAdjacentElement('afterend', b);
    });
  }

  /* Teach-my-phone watcher. snapshot(text) after normalization; later edits compared against it. */
  function createEditWatcher(input, anchor, onSaved) {
    let snap = null;
    const dismissed = new Set();
    let chip = null;
    function hide() { if (chip) { chip.remove(); chip = null; } }
    function show(edit) {
      hide();
      if (typeof document === 'undefined') return;
      chip = document.createElement('div');
      chip.className = 'md-teach-chip';
      chip.setAttribute('role', 'note');
      chip.innerHTML = '<span>Always fix “' + esc(edit.from) + '” → “' + esc(edit.to) + '”?</span>' +
        '<button type="button" class="md-teach-save">Save</button>' +
        '<button type="button" class="md-teach-x" aria-label="Dismiss">×</button>';
      chip.querySelector('.md-teach-save').onclick = () => {
        store.set(edit.from, edit.to);
        hide();
        toast('Saved “' + edit.from + '” → “' + edit.to + '” to your Personal Dictionary.');
        snap = input.value;
        if (onSaved) onSaved(edit);
      };
      chip.querySelector('.md-teach-x').onclick = () => { dismissed.add(edit.from.toLowerCase() + '|' + edit.to.toLowerCase()); hide(); };
      const host = anchor || input;
      host.insertAdjacentElement('afterend', chip);
    }
    function check() {
      if (snap == null) return;
      const edit = detectManualEdit(snap, input.value);
      if (!edit) { hide(); return; }
      if (dismissed.has(edit.from.toLowerCase() + '|' + edit.to.toLowerCase())) return;
      if (store.list().some(e => e.spoken.toLowerCase() === edit.from.toLowerCase() && e.replacement.toLowerCase() === edit.to.toLowerCase())) return;
      show(edit);
    }
    if (input && input.addEventListener) {
      input.addEventListener('input', check);
      input.addEventListener('change', check);
    }
    return {
      snapshot: function (text) { snap = text == null ? (input ? input.value : null) : String(text); hide(); },
      check: check,
      reset: function () { snap = null; hide(); }
    };
  }

  const api = { store: store, ui: ui, learn: learn, detectManualEdit: detectManualEdit, exportShareableTerms: exportShareableTerms, shareableText: shareableText, noteUndo: noteUndo, suppressNow: suppressNow, decorateUndoChips: decorateUndoChips, createEditWatcher: createEditWatcher, toast: toast };
  if (typeof module === 'undefined' || !module.exports) {
    if (root.MedDictate) {
      root.MedDictate.exportShareableTerms = exportShareableTerms;
      root.MedDictate.detectManualEdit = detectManualEdit;
    }
    root.MedDictateLearn = learn;
    root.MedDictateUIKit = api;
  }
  return api;
}));
