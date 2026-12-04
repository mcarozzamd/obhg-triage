/* Sites: which program's roster and which stored data this device is using. Pure helpers plus one small piece of device state.
 * The selected site is kept in localStorage ('obonc.site'). Board and patient-log data are stored under a per-site key prefix, so
 * switching sites never mixes patients. The first site (legacy: true) uses the original, unprefixed keys, so everything saved before
 * sites existed is already in it with nothing to move or lose. Roster data lives in sites-config.js. */
(function (root) {
  'use strict';
  const KEY = 'obonc.site';
  const LIST = (root.OB_SITES && root.OB_SITES.length) ? root.OB_SITES : [{ id: 'default', name: 'My site', legacy: true, hospitalists: [], midwives: [], privateClinics: [] }];
  const store = () => { try { return root.localStorage || null; } catch (e) { return null; } };
  const byId = id => LIST.find(s => s.id === id) || null;
  const defaultSite = () => LIST.find(s => s.legacy) || LIST[0];
  function currentId() {
    const ls = store(); let id = '';
    try { id = ls ? ls.getItem(KEY) || '' : ''; } catch (e) {}
    return byId(id) ? id : defaultSite().id;
  }
  const current = () => byId(currentId());
  function setCurrent(id) { const ls = store(); if (ls && byId(id)) { try { ls.setItem(KEY, id); } catch (e) {} } return current(); }
  // Storage key for the current site (or a given one). The legacy site keeps the original key.
  function ns(key, id) { const s = byId(id || currentId()) || defaultSite(); return s.legacy ? key : 'site.' + s.id + '.' + key; }

  const norm = t => String(t == null ? '' : t).toLowerCase().replace(/^dr\.?\s+/, '').replace(/,?\s*(cnm|md|do)$/i, '').replace(/[^a-z0-9]/g, '');
  function lev(a, b) {
    if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 3;
    const d = []; for (let i = 0; i <= a.length; i++) { d[i] = [i]; } for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // A spoken word matches a roster last name when equal, or close (one slip for names of 5+ letters, two for 8+).
  function nameClose(word, last) {
    const w = norm(word), l = norm(last);
    if (!w || !l || w.length < 4) return w === l && w.length >= 3;
    if (l.length >= 6 && l.indexOf(w) === 0) return true; // a clipped name: "jaya" for Jayaprabhu
    const allow = l.length >= 8 ? 2 : (l.length >= 5 ? 1 : 0);
    return lev(w, l) <= allow;
  }
  function entries(site) {
    site = site || current(); const out = [];
    (site.hospitalists || []).forEach(n => out.push({ type: 'hospitalist', name: n, clinic: '' }));
    (site.midwives || []).forEach(n => out.push({ type: 'CNM', name: n, clinic: '' }));
    (site.privateClinics || []).forEach(c => (c.physicians || []).forEach(n => out.push({ type: 'private', name: n, clinic: c.clinic })));
    return out;
  }
  // Find a roster person (or private clinic) in a list of spoken words. preferType breaks ties (an explicit "CNM" or "private").
  // Returns { type, name, clinic, words: [indexes used] } or null.
  function matchWords(words, site, preferType) {
    site = site || current(); const all = entries(site); let best = null;
    for (let i = 0; i < words.length; i++) {
      const w = words[i].replace(/[^A-Za-z'\-]/g, ''); if (w.length < 3) continue;
      const hits = all.filter(e => nameClose(w, e.name));
      if (!hits.length) continue;
      const pick = hits.find(h => h.type === preferType) || hits[0];
      if (!best || (preferType && pick.type === preferType && best.type !== preferType)) best = Object.assign({}, pick, { words: [i] });
    }
    if (best) return best;
    // Clinic name only (Genesis, Collom, Carney, CHRISTUS, Women's Health Care, Wilson). Every spoken word of the clinic name is used up,
    // and a physician of that clinic named right after it (Genesis Scales, Women's Health Care Jaya) is picked up too.
    const lw = words.map(w => norm(w));
    for (const c of site.privateClinics || []) {
      const clinicWords = c.clinic.split(/[\s,]+/).map(norm).filter(Boolean);
      const toks = c.clinic.replace(/,.*$/, '').split(/[\s&']+/).filter(t => t.length >= 4 && !/^(health|care|women)$/i.test(t));
      for (let i = 0; i < words.length; i++) {
        if (toks.some(t => nameClose(words[i], t)) || (/^women/i.test(words[i]) && /^women/i.test(c.clinic))) {
          const used = [i];
          for (let k = i - 1; k >= 0 && (clinicWords.indexOf(lw[k]) >= 0 || lw[k] === 'and'); k--) used.unshift(k);
          for (let k = i + 1; k < words.length && (clinicWords.indexOf(lw[k]) >= 0 || lw[k] === 'and'); k++) used.push(k);
          const clipped = used.filter(k => clinicWords.indexOf(lw[k]) < 0 && lw[k] !== 'and'); // e.g. an "and" with no clinic word beside it
          if (clipped.length) used.splice(0, used.length, ...used.filter(k => clipped.indexOf(k) < 0));
          let doc = null;
          for (let k = 0; k < words.length && !doc; k++) {
            if (used.indexOf(k) >= 0) continue;
            doc = c.physicians.find(n => nameClose(words[k].replace(/[^A-Za-z'\-]/g, ''), n.replace(/^Dr\.\s*/, ''))) ? { k: k, n: c.physicians.find(n => nameClose(words[k].replace(/[^A-Za-z'\-]/g, ''), n.replace(/^Dr\.\s*/, ''))) } : null;
          }
          if (doc) used.push(doc.k);
          return { type: 'private', name: doc ? doc.n : (c.physicians.length === 1 ? c.physicians[0] : ''), clinic: c.clinic, words: used, clinicOnly: !doc };
        }
      }
    }
    return null;
  }
  function providerLabel(p) {
    if (!p || !p.provider) return '';
    const nm = String(p.provider_name || '').replace(/\s+/g, ' ').trim();
    if (!nm && !(p.provider === 'private' && p.provider_clinic)) return p.provider;
    if (p.provider === 'private') {
      const clinic = String(p.provider_clinic || '').trim();
      return 'private (' + (nm || clinic) + ')';  // name only; the clinic stays in the data
    }
    return p.provider + ' (' + nm.replace(/,\s*CNM$/i, '') + ')';
  }
  const api = { LIST, KEY, byId, defaultSite, currentId, current, setCurrent, ns, entries, matchWords, nameClose, providerLabel, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OBSites = api;
})(typeof self !== 'undefined' ? self : this);
