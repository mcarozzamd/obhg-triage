/* OB OnCall - Super Coder tab (women's health ICD-10-CM + CPT quick reference).
 * Decision support only. No PHI. Nothing typed here is stored, sent, or logged. Works offline (static data in super-coder-data.js).
 * Pure search/filter logic is exported for tests (Node) and used by the UI (browser). CPT is a registered trademark of the AMA;
 * labels here are short plain-English paraphrases, not AMA descriptors. */
(function (root) {
  'use strict';
  var CATS = [
    { id: 'all', label: 'All' },
    { id: 'obed', label: 'OB-ED / Triage' },
    { id: 'inpt', label: 'Inpatient & Consults' },
    { id: 'deliv', label: 'Deliveries & L&D' },
    { id: 'gyn', label: 'GYN & Procedures' },
    { id: 'icd', label: 'High-Yield ICD-10' },
    { id: 'mod', label: 'Modifiers & Bundling' }
  ];
  var CHANGES = [
    { id: 'none', label: 'Any' },
    { id: 'jan27', label: '\u2605 Jan 2027 changes' },
    { id: 'new', label: 'New' },
    { id: 'revised', label: 'Revised' },
    { id: 'deleted', label: 'Deleted' },
    { id: 'fy27', label: 'FY27 ICD (10/1/26)' }
  ];
  var TYPE_ORDER = { scenario: 0, rule: 1, cpt: 2, icd: 3, mod: 4 };
  var TYPE_LABEL = { cpt: 'CPT', icd: 'ICD-10-CM', mod: 'MODIFIER', rule: 'RULE', scenario: 'SCENARIO' };

  // ---------- text normalisation ----------
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase();
    s = s.replace(/\bc[\s\-\/]?(?:section|sections|s)\b/g, ' cesarean ').replace(/\bcsection\b/g, ' cesarean ');
    s = s.replace(/\b1st\b/g, 'first').replace(/\b2nd\b/g, 'second').replace(/\b3rd\b/g, 'third').replace(/\b4th\b/g, 'fourth');
    s = s.replace(/[^a-z0-9.\s]/g, ' ').replace(/\s+/g, ' ');
    return s.trim();
  }
  function codeKey(c) { return String(c).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  // Query-token synonyms: each alternative list is OR'ed for that token.
  var SYN = {
    obed: ['obed', 'ob ed', 'emergency', 'triage'], triage: ['triage', 'obed', 'emergency'],
    pph: ['pph', 'postpartum hemorrhage', 'hemorrhage'], hemorrhage: ['hemorrhage', 'bleeding', 'pph'], bleeding: ['bleeding', 'hemorrhage'],
    htn: ['hypertension', 'htn', 'preeclampsia'], preeclampsia: ['preeclampsia', 'pre eclampsia', 'pre-eclampsia'],
    eclampsia: ['eclampsia', 'seizure'], gdm: ['gestational diabetes', 'gdm'], pprom: ['pprom', 'preterm premature rupture'],
    prom: ['prom', 'premature rupture'], vbac: ['vbac', 'after previous cesarean', 'after cesarean', 'tolac'], tolac: ['tolac', 'vbac', 'trial of labor'],
    svd: ['svd', 'vaginal delivery'], nsvd: ['vaginal delivery'], rlctcs: ['repeat cesarean', 'rlctcs'],
    cesarean: ['cesarean', 'c-section'], cs: ['cesarean'], dc: ['d&c', 'dilation and curettage', 'curettage'],
    tlh: ['total laparoscopic hysterectomy', 'tlh'], ppbtl: ['postpartum tubal', 'ppbtl'], iud: ['iud', 'intrauterine'],
    mod: ['modifier'], modifier: ['modifier'], third: ['third', '3rd'], fourth: ['fourth', '4th'],
    laborist: ['laborist', 'hospitalist', 'labor management'], hospitalist: ['hospitalist', 'laborist', 'labor management'],
    deleted: ['deleted'], ga: ['gestation', 'weeks']
  };
  function tokens(q) { return norm(q).split(' ').filter(function (t) { return t.length > 1 || /\d/.test(t); }); }
  function tokenAlts(t) { var a = SYN[t]; return a ? a.map(norm) : [t]; }

  // ---------- GA -> Z3A ----------
  function z3aCodeFor(weeks) {
    var w = Math.floor(weeks);
    if (isNaN(w) || w < 0) return null;
    if (w < 8) return 'Z3A.01';
    if (w > 42) return 'Z3A.49';
    return 'Z3A.' + (w < 10 ? '0' + w : String(w));
  }
  function parseGA(q) {
    var m = String(q).toLowerCase().match(/\b(\d{1,2})\s*(?:w|wk|wks|week|weeks)\b(?:\s*(\d)\s*(?:d|days?)?)?/);
    if (!m) { m = String(q).toLowerCase().match(/\b(\d{1,2})w(\d)d?\b/); }
    if (!m) return null;
    var weeks = parseInt(m[1], 10); if (weeks > 45) return null;
    return { weeks: weeks, days: m[2] ? parseInt(m[2], 10) : 0 };
  }

  // ---------- data prep ----------
  function prep(data) {
    var items = data.items.map(function (it, idx) {
      var x = Object.assign({}, it);
      x._idx = idx;
      x._code = codeKey(it.code || '');
      x._label = norm(it.label || it.title || '');
      x._kw = norm(it.kw || '');
      x._note = norm((it.note || '') + ' ' + (it.text || '') + ' ' + (it.dx || ''));
      x._all = (x._code + ' ' + x._label + ' ' + x._kw + ' ' + x._note);
      return x;
    });
    return { items: items, byCode: items.reduce(function (m, i) { if (i.type === 'cpt' || i.type === 'icd') { (m[i._code] = m[i._code] || []).push(i); } return m; }, {}) };
  }

  // ---------- validity for date of service ----------
  // pre = DOS on/before 2026-12-31 ; post = DOS on/after 2027-01-01
  function validFor(item, dos) {
    if (item.type === 'cpt') {
      if (item.status === 'new') return dos === 'post';
      if (item.status === 'deleted') return dos === 'pre';
      return true;
    }
    if (item.type === 'icd' && item.status === 'deleted') return false; // Z68.1: invalid after 10/01/2026
    if (item.type === 'scenario' || item.type === 'rule') return item.status === 'revised' ? true : true;
    return true;
  }
  function matchesChange(item, ch) {
    switch (ch) {
      case 'none': return true;
      case 'jan27': return item.eff === '2027-01-01';
      case 'new': return item.status === 'new';
      case 'revised': return item.status === 'revised' && item.type !== 'mod' && item.type !== 'rule' && item.type !== 'scenario';
      case 'deleted': return item.status === 'deleted';
      case 'fy27': return item.type === 'icd' && !!item.fy27;
      default: return true;
    }
  }
  function matchesCat(item, cat) { return cat === 'all' || (item.cats && item.cats.indexOf(cat) >= 0); }

  // ---------- search ----------
  function wordStart(text, t) { return (' ' + text).indexOf(' ' + t) >= 0; }
  function search(P, query, opts) {
    opts = opts || {};
    var cat = opts.cat || 'all', ch = opts.change || 'none', dos = opts.dos || 'post';
    var q = String(query || '').trim();
    var pool = P.items.filter(function (i) { return matchesCat(i, cat) && matchesChange(i, ch); });
    var toks = tokens(q);
    var out = [], partial = false, extras = [];
    var ga = parseGA(q);
    if (ga) {
      var z = z3aCodeFor(ga.weeks);
      var hit = z && (P.byCode[codeKey(z)] || [])[0];
      if (hit) extras.push({ item: hit, score: 1000, note: 'Gestational age ' + ga.weeks + 'w' + ga.days + 'd = ' + ga.weeks + ' completed weeks' });
    }
    if (!toks.length) {
      pool.forEach(function (i) { out.push({ item: i, score: 0 }); });
    } else {
      var qkey = codeKey(q);
      function scoreItem(i, mode) {
        var total = 0, matched = 0;
        for (var k = 0; k < toks.length; k++) {
          var alts = tokenAlts(toks[k]), best = 0;
          for (var a = 0; a < alts.length; a++) {
            var t = alts[a]; if (!t) continue; var tk = codeKey(t), s = 0;
            if (tk && i._code === tk) s = 60;
            else if (tk && i._code.indexOf(tk) === 0 && /\d/.test(tk)) s = 24;
            else if (wordStart(i._label, t)) s = 8;
            else if (wordStart(i._kw, t)) s = 5;
            else if (t.length >= 5 && i._label.indexOf(t) >= 0) s = 4;
            else if (wordStart(i._note, t)) s = 1;
            if (s > best) best = s;
          }
          if (best > 0) { matched++; total += best; }
          else if (mode === 'and') return null;
        }
        if (matched === 0) return null;
        if (qkey && i._code === qkey) total += 100;
        else if (qkey && i._code.indexOf(qkey) === 0 && qkey.length >= 3 && /\d/.test(qkey)) total += 20;
        if (mode === 'or') total = total * matched / toks.length;
        return total;
      }
      pool.forEach(function (i) { var s = scoreItem(i, 'and'); if (s !== null) out.push({ item: i, score: s }); });
      if (!out.length && toks.length > 1) { partial = true; pool.forEach(function (i) { var s = scoreItem(i, 'or'); if (s !== null) out.push({ item: i, score: s }); }); }
    }
    // exact code queries should surface deleted codes even when validity would hide them; we only de-prioritise, never drop.
    out.sort(function (a, b) {
      var va = validFor(a.item, dos) ? 1 : 0, vb = validFor(b.item, dos) ? 1 : 0;
      if (!toks.length) {
        if (va !== vb) return vb - va;
        var ta = TYPE_ORDER[a.item.type], tb = TYPE_ORDER[b.item.type]; if (ta !== tb) return ta - tb;
        return String(a.item.code || a.item.title || '').localeCompare(String(b.item.code || b.item.title || ''), 'en', { numeric: true });
      }
      if (b.score !== a.score && Math.abs(b.score - a.score) >= 20) return b.score - a.score;
      if (va !== vb) return vb - va;
      if (b.score !== a.score) return b.score - a.score;
      return TYPE_ORDER[a.item.type] - TYPE_ORDER[b.item.type];
    });
    var seen = {}; extras.forEach(function (e) { seen[e.item.id] = 1; });
    var merged = extras.concat(out.filter(function (r) { return !seen[r.item.id]; }));
    return { results: merged, partial: partial, ga: ga };
  }

  function copyText(item, withDesc) {
    var code = item.code;
    if (item.type === 'icd' && item.family) code = (item.variants[0] && item.variants[0].code) || code;
    return withDesc ? code + ' - ' + (item.label || item.title) : code;
  }

  var api = { norm: norm, tokens: tokens, prep: prep, search: search, validFor: validFor, matchesChange: matchesChange, matchesCat: matchesCat, z3aCodeFor: z3aCodeFor, parseGA: parseGA, CATS: CATS, CHANGES: CHANGES, copyText: copyText, TYPE_LABEL: TYPE_LABEL };

  // ---------- UI (browser only) ----------
  if (typeof document !== 'undefined') {
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var PAGE = 40;
    api.mount = function (el, data) {
      data = data || root.SUPER_CODER_DATA;
      var P = prep(data);
      var today = new Date();
      var autoDos = (today.getTime() >= new Date(2027, 0, 1).getTime()) ? 'post' : 'pre';
      var st = { q: '', cat: 'all', change: 'none', dos: autoDos, limit: PAGE, basket: [] };
      var toastTimer = null;
      var counts = (function () {
        var c = { deleted: 0, new: 0, revised: 0 };
        P.items.forEach(function (i) { if (i.type === 'cpt' && i.eff === '2027-01-01') c[i.status]++; });
        return c;
      })();

      el.innerHTML =
        '<div class="sc-wrap">' +
        '<div class="sc-top">' +
        '<div class="sc-dos" role="group" aria-label="Date of service">' +
        '<span class="sc-dos-l">Date of service</span>' +
        '<button type="button" class="sc-seg" data-dos="pre">on or before 12/31/2026</button>' +
        '<button type="button" class="sc-seg" data-dos="post">on or after 1/1/2027</button></div>' +
        '<input id="sc-q" type="search" inputmode="search" placeholder="Search code, word or scenario: OBED, repeat c-section, preeclampsia, 3rd degree, 34w2d" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Search codes">' +
        '<p class="sc-privacy">Codes only. Do not type names, MRNs, DOBs or other identifiers.</p>' +
        '<div class="sc-ex" id="sc-ex"></div>' +
        '<div class="sc-chips" id="sc-cats" role="group" aria-label="Category"></div>' +
        '<div class="sc-chips sc-chg" id="sc-chg" role="group" aria-label="Changes"></div>' +
        '</div>' +
        '<div id="sc-banner"></div>' +
        '<div id="sc-list"></div>' +
        '<div id="sc-basket" class="sc-basket" hidden></div>' +
        '<div class="sc-foot"><b>Decision support only. Not billing advice. Final code selection depends on the documentation, the payer, and your coding team.</b> ' +
        'CPT\u00AE is a registered trademark of the AMA; descriptions here are short plain-English paraphrases, not AMA descriptors. ' +
        'Data: AMA CPT 2027 maternity changes (9 Dec 2026), CMS CY2027 Physician Fee Schedule final rule addenda (8 Dec 2026), CDC/NCHS ICD-10-CM FY2027. ' +
        '<span id="sc-ver"></span></div>' +
        '<details class="sc-src"><summary>Sources</summary><div id="sc-srcs"></div></details>' +
        '<div id="sc-toast" class="sc-toast" role="status" aria-live="polite" hidden></div>' +
        '</div>';
      var $ = function (s) { return el.querySelector(s); };
      $('#sc-ver').textContent = 'Code data v' + data.version + ' \u00B7 generated ' + data.generated + ' \u00B7 ' + data.counts.cpt + ' CPT, ' + data.counts.icd + ' ICD-10-CM, ' + data.counts.mod + ' modifiers.';
      $('#sc-srcs').innerHTML = Object.keys(data.sources).map(function (k) {
        var s = data.sources[k];
        return '<div class="sc-srcrow"><div>' + esc(s.name) + '<div class="sc-url">' + esc(s.url) + '</div></div><button type="button" class="sc-mini" data-copy="' + esc(s.url) + '" data-what="link">Copy link</button></div>';
      }).join('');
      var EX = ['OBED', 'repeat c-section', 'preeclampsia', '3rd degree', 'ectopic', 'PPH', 'vacuum', '34w2d', 'labor management', '59409'];
      $('#sc-ex').innerHTML = EX.map(function (e) { return '<button type="button" class="sc-ex-b" data-ex="' + esc(e) + '">' + esc(e) + '</button>'; }).join('');
      $('#sc-cats').innerHTML = CATS.map(function (c) { return '<button type="button" class="sc-chip" data-cat="' + c.id + '">' + esc(c.label) + '</button>'; }).join('');
      $('#sc-chg').innerHTML = CHANGES.map(function (c) { return '<button type="button" class="sc-chip' + (c.id === 'jan27' ? ' sc-star' : '') + '" data-chg="' + c.id + '">' + esc(c.label) + '</button>'; }).join('');

      function copy(text, what) {
        function done() { toast('Copied ' + (what || 'text') + ': ' + (text.length > 60 ? text.slice(0, 57) + '...' : text.replace(/\n/g, ' | '))); }
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function () { fallback(); }); return; }
        } catch (e) { /* fall through */ }
        fallback();
        function fallback() {
          var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copy failed - select and copy manually'); } document.body.removeChild(ta);
        }
      }
      function toast(m) {
        var t = $('#sc-toast'); t.textContent = m; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
      }
      function badge(it) {
        var h = '';
        if (it.status === 'new') h += '<span class="sc-b sc-new">NEW ' + (it.eff === '2026-10-01' ? 'FY27 \u00B7 10/1/26' : '1/1/27') + '</span>';
        if (it.status === 'revised' && it.type === 'cpt') h += '<span class="sc-b sc-rev">REVISED 1/1/27</span>';
        if (it.status === 'revised' && (it.type === 'rule' || it.type === 'scenario' || it.type === 'mod')) h += '<span class="sc-b sc-rev">2027 CHANGE</span>';
        if (it.status === 'deleted') h += '<span class="sc-b sc-del">DELETED ' + (it.eff === '2026-10-01' ? '10/1/26' : '1/1/27') + '</span>';
        if (!validFor(it, st.dos)) h += '<span class="sc-b sc-na">' + (it.status === 'new' ? 'NOT VALID BEFORE 1/1/27' : 'NOT VALID FOR THIS DOS') + '</span>';
        return h;
      }
      function rvuLine(it) {
        if (!it.rvu) return '';
        var r = it.rvu, p = [];
        if (r.medicareStatus === 'C') return '<div class="sc-rvu">Medicare: contractor-priced</div>';
        if (r.work != null) p.push('work RVU ' + r.work.toFixed(2));
        var tot = r.facTotal != null ? r.facTotal : r.nonFacTotal; if (tot != null) p.push('total ' + tot.toFixed(2) + (r.facTotal != null ? ' (facility)' : ' (non-fac)'));
        if (r.global) p.push('global ' + r.global);
        if (r.medicareStatus && r.medicareStatus !== 'A') p.push('Medicare status ' + r.medicareStatus);
        return '<div class="sc-rvu">CMS CY2027 final: ' + esc(p.join(' \u00B7 ')) + '. RVUs are not payment.</div>';
      }
      function notesHTML(arr) { return arr && arr.length ? '<ul class="sc-notes">' + arr.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : ''; }
      function srcHTML(it) {
        if (!it.src || !it.src.length) return '';
        return '<div class="sc-srcline">Source: ' + it.src.map(function (k) { return esc(data.sources[k] ? data.sources[k].name.split(':')[0] + (data.sources[k].name.indexOf(':') > 0 ? ':' + data.sources[k].name.split(':').slice(1).join(':').slice(0, 40) : '') : k); }).join(' \u00B7 ') + '</div>';
      }
      function cardHTML(r) {
        var it = r.item, dim = validFor(it, st.dos) ? '' : ' sc-dim';
        var h = '<article class="sc-card sc-t-' + it.type + dim + '" data-id="' + esc(it.id) + '">';
        if (r.note) h += '<div class="sc-ganote">' + esc(r.note) + '</div>';
        if (it.type === 'scenario') {
          h += '<div class="sc-hd"><span class="sc-type">' + TYPE_LABEL.scenario + '</span> ' + badge(it) + '</div><div class="sc-title">' + esc(it.title) + '</div>';
          if (it.status === 'revised' && st.dos === 'pre') h += '<div class="sc-warn">These are 2027 codes. For dates of service on or before 12/31/2026 use the 2026 codes (search the deleted code, e.g. 59409, to see its replacement).</div>';
          h += '<ul class="sc-recipe">' + it.codes.map(function (c) {
            var m = (P.byCode[codeKey(c.code)] || [])[0];
            return '<li><button type="button" class="sc-code" data-copy="' + esc(c.code) + '" data-what="code">' + esc(c.code) + '</button> <span>' + esc(m ? m.label : '') + '</span><span class="sc-role">' + esc(c.role) + '</span></li>';
          }).join('') + '</ul>';
          if (it.dx) h += '<div class="sc-dx"><b>Diagnosis:</b> ' + esc(it.dx) + '</div>';
          h += notesHTML(it.notes);
          h += '<div class="sc-act"><button type="button" class="sc-mini" data-copyall="' + esc(it.id) + '">Copy all codes</button> <button type="button" class="sc-mini" data-addall="' + esc(it.id) + '">+ Basket</button></div>';
        } else if (it.type === 'rule') {
          h += '<div class="sc-hd"><span class="sc-type">' + TYPE_LABEL.rule + '</span> ' + badge(it) + '</div><div class="sc-title">' + esc(it.title) + '</div><div class="sc-text">' + esc(it.text) + '</div>' + srcHTML(it);
        } else if (it.type === 'mod') {
          h += '<div class="sc-hd"><span class="sc-type">' + TYPE_LABEL.mod + '</span> ' + badge(it) + '</div>' +
            '<div class="sc-row"><button type="button" class="sc-code" data-copy="' + esc(it.code) + '" data-what="modifier">-' + esc(it.code) + '</button><span class="sc-label">' + esc(it.label) + '</span></div><div class="sc-text">' + esc(it.note) + '</div>' + srcHTML(it);
        } else {
          h += '<div class="sc-hd"><span class="sc-type">' + TYPE_LABEL[it.type] + '</span> ' + badge(it) + '</div>';
          h += '<div class="sc-row"><button type="button" class="sc-code" data-copy="' + esc(copyText(it, false)) + '" data-what="code" aria-label="Copy code ' + esc(it.code) + '">' + esc(it.code) + '</button><span class="sc-label">' + esc(it.label) + '</span></div>';
          if (it.family) {
            h += '<div class="sc-vars">' + it.variants.map(function (v) { return '<button type="button" class="sc-var" data-copy="' + esc(v.code) + '" data-what="code" title="' + esc(v.label) + '">' + esc(v.code) + '</button>'; }).join('') + '</div>';
            h += '<div class="sc-varhint">Tap a code to copy. ' + esc(it.variants.length) + ' codes; descriptions are in the official FY2027 tabular list.</div>';
          }
          h += rvuLine(it);
          if (it.note) h += '<div class="sc-note">' + esc(it.note) + '</div>';
          h += '<div class="sc-act"><button type="button" class="sc-mini" data-copyd="' + esc(it.id) + '">Copy code + description</button> <button type="button" class="sc-mini" data-add="' + esc(it.id) + '">+ Basket</button></div>';
        }
        return h + '</article>';
      }
      function glance() {
        return '<section class="sc-glance"><h3>1 January 2027: maternity care CPT restructure</h3>' +
          '<p>The global OB codes are gone. Care is reported by phase: <b>antepartum</b> (E/M visits), <b>labor management</b> (59080-59083), <b>delivery</b> (59431-59434, 59502-59504) and <b>postpartum</b> (E/M; same-day care is included in delivery).</p>' +
          '<div class="sc-glance-b"><button type="button" class="sc-mini" data-chg="deleted">' + counts.deleted + ' deleted</button> <button type="button" class="sc-mini" data-chg="new">' + counts.new + ' new</button> <button type="button" class="sc-mini" data-chg="revised">' + counts.revised + ' revised</button> <button type="button" class="sc-mini" data-chg="fy27">FY27 ICD changes</button></div>' +
          '<p class="sc-small">Hospitalist quick map: <b>59409</b> \u2192 59431 (+ labor management 59080-59083) \u00B7 <b>59514</b> \u2192 59502 primary / 59503 repeat \u00B7 <b>59612</b> \u2192 59432 \u00B7 <b>59620</b> \u2192 59503. Search any old code to see its replacement.</p></section>';
      }
      function render() {
        el.querySelectorAll('[data-dos]').forEach(function (b) { b.classList.toggle('on', b.dataset.dos === st.dos); b.setAttribute('aria-pressed', b.dataset.dos === st.dos); });
        el.querySelectorAll('[data-cat]').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === st.cat); b.setAttribute('aria-pressed', b.dataset.cat === st.cat); });
        el.querySelectorAll('#sc-chg [data-chg]').forEach(function (b) { b.classList.toggle('on', b.dataset.chg === st.change); b.setAttribute('aria-pressed', b.dataset.chg === st.change); });
        var res = search(P, st.q, { cat: st.cat, change: st.change, dos: st.dos });
        var list = res.results, shown = list.slice(0, st.limit), h = '';
        var plain = !st.q.trim() && st.cat === 'all' && st.change === 'none';
        $('#sc-banner').innerHTML = st.dos === 'pre'
          ? '<div class="sc-bn sc-bn-pre">Showing codes for dates of service <b>on or before 12/31/2026</b>. New 2027 codes are shown but marked NOT VALID BEFORE 1/1/27.</div>'
          : '<div class="sc-bn sc-bn-post">Showing codes for dates of service <b>on or after 1/1/2027</b>. Deleted 2026 maternity codes are marked and sorted last.</div>';
        if (plain) h += glance();
        if (res.partial) h += '<div class="sc-bn">No exact match for all words; showing partial matches.</div>';
        h += '<div class="sc-count">' + list.length + ' result' + (list.length === 1 ? '' : 's') + '</div>';
        if (!list.length) h += '<div class="sc-empty">No match. Try a code (59431), a plain word (hemorrhage), a scenario (repeat c-section) or gestational age (34w2d).</div>';
        h += shown.map(cardHTML).join('');
        if (list.length > shown.length) h += '<button type="button" class="sc-more" data-more="1">Show ' + Math.min(PAGE, list.length - shown.length) + ' more (' + (list.length - shown.length) + ' left)</button>';
        $('#sc-list').innerHTML = h;
        renderBasket();
      }
      function itemById(id) { return P.items.filter(function (i) { return i.id === id; })[0]; }
      function lineFor(c) { var m = (P.byCode[codeKey(c)] || [])[0]; return m ? c + ' - ' + m.label : c; }
      function renderBasket() {
        var b = $('#sc-basket');
        if (!st.basket.length) { b.hidden = true; b.innerHTML = ''; return; }
        b.hidden = false;
        b.innerHTML = '<div><b>Basket (' + st.basket.length + ')</b> <span class="sc-small">on this screen only; not saved</span></div><div class="sc-bk">' +
          st.basket.map(function (c, i) { return '<button type="button" class="sc-var" data-rm="' + i + '" title="Remove">' + esc(c) + ' \u2715</button>'; }).join('') + '</div>' +
          '<div class="sc-act"><button type="button" class="sc-mini sc-pri" data-bk="codes">Copy codes</button> <button type="button" class="sc-mini" data-bk="desc">Copy with descriptions</button> <button type="button" class="sc-mini" data-bk="clear">Clear</button></div>';
      }
      function addBasket(code) { if (st.basket.indexOf(code) < 0) st.basket.push(code); }

      var qEl = $('#sc-q'), qT = null;
      qEl.addEventListener('input', function () { clearTimeout(qT); qT = setTimeout(function () { st.q = qEl.value; st.limit = PAGE; render(); }, 90); });
      el.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t || !el.contains(t)) return;
        if (t.dataset.copy) { copy(t.dataset.copy, t.dataset.what); return; }
        if (t.dataset.dos) { st.dos = t.dataset.dos; render(); return; }
        if (t.dataset.cat) { st.cat = t.dataset.cat; st.limit = PAGE; render(); return; }
        if (t.dataset.chg) { st.change = (st.change === t.dataset.chg && t.dataset.chg !== 'none') ? 'none' : t.dataset.chg; st.limit = PAGE; render(); return; }
        if (t.dataset.ex) { qEl.value = t.dataset.ex; st.q = t.dataset.ex; st.limit = PAGE; render(); return; }
        if (t.dataset.more) { st.limit += PAGE; render(); return; }
        if (t.dataset.copyd) { var it = itemById(t.dataset.copyd); copy(copyText(it, true), 'code + description'); return; }
        if (t.dataset.add) { var it2 = itemById(t.dataset.add); addBasket(copyText(it2, false)); renderBasket(); toast('Added ' + copyText(it2, false) + ' to basket'); return; }
        if (t.dataset.copyall) { var sc = itemById(t.dataset.copyall); copy(sc.codes.map(function (c) { return c.code; }).join(', '), 'codes'); return; }
        if (t.dataset.addall) { var sc2 = itemById(t.dataset.addall); sc2.codes.forEach(function (c) { addBasket(c.code); }); renderBasket(); toast('Added ' + sc2.codes.length + ' codes to basket'); return; }
        if (t.dataset.rm) { st.basket.splice(parseInt(t.dataset.rm, 10), 1); renderBasket(); return; }
        if (t.dataset.bk) {
          if (t.dataset.bk === 'clear') { st.basket = []; renderBasket(); return; }
          copy(t.dataset.bk === 'codes' ? st.basket.join(', ') : st.basket.map(lineFor).join('\n'), 'basket'); return;
        }
      });
      render();
      return { state: st, render: render, search: function (q, o) { return search(P, q, o); } };
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SuperCoder = api;
})(typeof self !== 'undefined' ? self : this);
