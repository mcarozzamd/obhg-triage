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
            '<div class="md-modal-foot">' +
              '<button type="button" id="mdExportBtn" class="md-btn-sec">Export JSON</button>' +
              '<button type="button" id="mdImportBtn" class="md-btn-sec">Import JSON</button>' +
              '<input type="file" id="mdImportFile" accept="application/json,.json" hidden>' +
              '<button type="button" id="mdClearBtn" class="md-btn-danger">Clear all</button>' +
            '</div>' +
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

      function renderList() {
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

      msgEl.textContent = '';
      renderList();
      mask.classList.add('open');
      spokenIn.focus();
    }
  };

  return { store: store, ui: ui };
}));
