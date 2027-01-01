/* OB OnCall UI (with Shift Patient Log; log stored on device only, keys prefixed 'shiftlog_'). No automatic transmission of clinical text; reviewed external lookups are opt-in. No storage of the HPI. */
(function () {
  'use strict';
  const C = self.CONTENT, T = self.CODE_TABLES, V = self.CODE_VALIDATION, E = self.TriageEngine, D = self.DisplayNames;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = id => C.items.find(i => i.id === id);
  // Plain-condition names (11 Nov 2026): codes stay internal for links/search only.
  const label = it => D.title(it);
  const kindLabel = it => it.kind === 'diagram' ? 'ALGORITHM' : 'CARD';

  const EXAMPLES = [
    '20 yo G2P1 at 37 weeks with blood pressure 150/100 and headache',
    '30 yo G2P2 2 hours postpartum after vaginal delivery, QBL 800 mL, boggy uterus',
    '29 yo G2P1 at 39 weeks in active labor 6 cm, temp 38.4 C, HR 112',
    '24 yo G1P0 at 40 weeks in labor, recurrent late decels, minimal variability, Cat II',
    '26 yo at 6 weeks, positive hCG, RLQ pelvic pain and spotting, no IUP on ultrasound',
    '28 yo G2P2 2 weeks postpartum with left calf swelling and pain',
    '22 yo G1P0 at 32 weeks with leaking fluid since this morning',
  ];

  // ---------- start page + sections (13 Nov 2026) ----------
  // A fresh open (no #hash) always shows the start page. #clinician, #browse and #log open one section;
  // the nurse section is nurse.html; the L&D board is board.html. Only the last-used section name is remembered (never clinical text).
  const SECTIONS = { clinician: { view: 'triage', title: 'Clinician triage' }, browse: { view: 'browse', title: 'Browse guidelines', back: 'Back to guideline list' }, log: { view: 'log', title: 'Patient log', back: 'Back to patient log' }, coder: { view: 'coder', title: 'Super Coder' } };
  const LAST_KEY = 'obhg_start_last';
  let section = 'start';
  // v70: #card=<ID> (Resident Mode card links) opens that guideline card in Browse guidelines.
  const hashCard = () => { const m = /^#card=([A-Za-z0-9_-]{1,32})$/.exec(location.hash); return m ? m[1] : ''; };
  const hashSection = () => { if (hashCard()) return 'browse'; const h = decodeURIComponent(location.hash.replace(/^#/, '')); return SECTIONS[h] ? h : 'start'; };
  function tab(which) {
    for (const v of ['triage', 'browse', 'log', 'coder']) $('view-' + v).hidden = v !== which;
    // Outside the clinician section the triage view only shows an opened card (no HPI form) with a way back.
    const sec = SECTIONS[section];
    $('hpi-form').hidden = section !== 'clinician';
    $('sec-back').hidden = !(which === 'triage' && sec && sec.back);
    if (sec && sec.back) $('sec-back').textContent = '← ' + sec.back;
    if (which === 'browse') renderList();
    if (which === 'coder' && !$('view-coder').dataset.mounted && self.SuperCoder && self.SUPER_CODER_DATA) { $('view-coder').dataset.mounted = '1'; self.SuperCoder.mount($('view-coder'), self.SUPER_CODER_DATA); }
    if (which === 'log') renderLog();
  }
  function markLast() {
    const bt = $('start-board'); if (bt) bt.setAttribute('href', boardUrl()); // v67: open the board this phone uses
  const rt = $('start-resident'); if (rt) { const bu = boardUrl(); rt.setAttribute('href', 'resident.html' + (bu.indexOf('?') >= 0 ? bu.slice(bu.indexOf('?')) : '')); } // v70: keep ?unit=

    let last = ''; try { last = localStorage.getItem(LAST_KEY) || ''; } catch (e) { /* storage unavailable */ }
    for (const t of document.querySelectorAll('.start-tile')) {
      const on = (t.dataset.go || t.dataset.last) === last; t.classList.toggle('last', on);
      const b = t.querySelector('.st-last'); if (on && !b) t.querySelector('.st-name').insertAdjacentHTML('afterend', '<span class="st-last">Last used</span>'); if (!on && b) b.remove();
    }
  }
  function remember(s) { try { localStorage.setItem(LAST_KEY, s); } catch (e) { /* storage unavailable */ } }
  function updateBoardReturnBar() {
    const bar = $('boardReturnBar');
    if (!bar) return;
    const fromBoard = /[?&]from=board(?:&|$)/i.test(location.search);
    bar.hidden = !fromBoard;
    const btn = $('boardReturnBtn');
    if (fromBoard && btn) btn.setAttribute('href', boardUrl());
  }
  function route() {
    updateBoardReturnBar();
    section = hashSection();
    const start = section === 'start';
    $('view-start').hidden = !start; $('section-bar').hidden = start;
    document.body.classList.toggle('on-start', start);
    if (start) { for (const v of ['triage', 'browse', 'log', 'coder']) $('view-' + v).hidden = true; $('viewer').hidden = true; markLast(); return; }
    $('section-title').textContent = SECTIONS[section].title;
    remember(section);
    tab(SECTIONS[section].view);
    const cid = hashCard();
    if (cid) { const it = byId(cid) || C.items.find(i => i.id.toUpperCase() === cid.toUpperCase()); if (it) openItem(it); }
  }
  function go(s) {
    if (s === 'start') { if (location.hash) history.pushState(null, '', location.pathname + location.search); }
    else if (location.hash !== '#' + s) location.hash = s;
    route();
  }
  const onHistory = () => { if (hashSection() !== section) route(); };
  window.addEventListener('hashchange', onHistory);
  window.addEventListener('popstate', onHistory);
  $('sec-back').onclick = () => { if (SECTIONS[section]) tab(SECTIONS[section].view); };
  $('start-nurse').addEventListener('click', () => remember('nurse'));
  const boardTile = $('start-board'); if (boardTile) boardTile.addEventListener('click', () => remember('board'));
  const residentTile = $('start-resident'); if (residentTile) residentTile.addEventListener('click', () => remember('resident'));
  self.OBHGStart = { go, section: () => section, SECTIONS };

  // ---------- rendering ----------
  function verifyBox(flags) {
    if (!flags || !flags.length) return '';
    return '<div class="verify"><b>⚑ Flagged for verification (from source):</b><ul>' + flags.map(f => '<li>' + esc(f) + '</li>').join('') + '</ul></div>';
  }
  function cardHTML(card, open) {
    return '<div class="cardtext">' + card.html + '</div>';
  }
  function reviewedHTML(item) {
    const d = item.lastReviewed || (self.REVIEW && self.REVIEW.DEFAULT);
    return d ? '<div class="reviewed">Last reviewed: ' + esc(d) + '</div>' : '';
  }
  function itemHTML(item, companionCard) {
    let h = '<div class="th"><div class="id">' + kindLabel(item) +
      (item.superseded ? '<span class="badge warn">SUPERSEDED</span>' : '') +
      '</div><div class="t">' + esc(label(item)) + '</div></div>';
    if (item.kind === 'diagram') {
      h += '<div class="hint">Tap the diagram to open full screen; pinch or +/− to zoom.</div>';
      h += '<img class="diag" src="' + esc(D.image(item)) + '" alt="' + esc(label(item)) + '" data-zoom="' + esc(item.id) + '">';
      h += verifyBox(item.flags);
      if (item.html) h += '<details class="companion" open><summary>Tree logic (text)</summary><div class="cardtext">' + item.html + '</div></details>';
      if (companionCard) h += '<details class="companion"' + (companionCard.flags.length ? '' : '') + '><summary>Companion card: ' + esc(label(companionCard)) + '</summary>' + verifyBox(companionCard.flags) + cardHTML(companionCard) + reviewedHTML(companionCard) + '</details>';
    } else {
      h += verifyBox(item.flags) + cardHTML(item);
    }
    h += '<div class="hint">Source: ' + esc(item.source.split('/').slice(-2).join('/')) + ' · original title: ' + esc(item.title) + '</div>';
    h += reviewedHTML(item);
    return h;
  }
  function factsHTML(f) {
    const rows = [];
    const add = (k, v) => { if (v !== undefined && v !== null && v !== '') rows.push('<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>'); };
    add('Age', f.age); add('G/P', f.G !== undefined ? 'G' + f.G + 'P' + f.P + (f.TPAL ? ' (' + f.TPAL + ')' : '') : undefined);
    add('Gestational age', f.ga !== undefined ? f.gaWeeks + 'w' + (f.gaDays || 0) + 'd' : undefined);
    add('Status', f.postpartum ? 'Postpartum' + (f.ppText ? ' (' + f.ppText + ')' : '') : f.postop ? 'Post-op' : f.labor ? 'Intrapartum' : f.antepartum ? 'Antepartum' : 'Not pregnant / unknown');
    add('Delivery route', f.route); add('Prior cesarean', f.priorCS ? 'yes' : undefined);
    add('BP', f.bpReadings ? f.bpReadings.join(', ') + (f.severeBP ? ' — SEVERE RANGE' : f.htn ? ' — ≥140/90' : '') : undefined);
    add('HR', f.hr); add('FHR baseline', f.fhr); add('Temp', f.tempC !== undefined ? f.tempC + ' °C / ' + f.tempF + ' °F' : undefined);
    add('RR', f.rr); add('SpO2', f.spo2 !== undefined ? f.spo2 + '%' : undefined); add('QBL/EBL', f.qbl !== undefined ? f.qbl + ' mL' : undefined);
    add('WBC', f.wbc); add('Lactate', f.lactate); add('hCG', f.hcg !== undefined ? f.hcg : f.hcgPositive ? 'positive' : f.kw.notPregnant ? 'negative / not pregnant' : undefined);
    add('Shock index', f.shockIndex); add('Sepsis screen', f.sirs.length ? f.sirs.length + ' criteria: ' + f.sirs.join(', ') : undefined);
    add('Keywords', Object.keys(f.kw).filter(k => !['pregnantWord', 'timingWords', 'labor'].includes(k)).join(', '));
    return '<dl class="facts">' + rows.join('') + '</dl>';
  }
  function codingHTML(cd, topId) {
    if (!cd) return '<p>No code table for ' + esc(topId) + '.</p>';
    const ctxName = { t1: 'first trimester', t2: 'second trimester', t3: 'third trimester', pp: 'puerperium', cb: 'childbirth (intrapartum)', u: 'unspecified' }[cd.ctx];
    let h = '<p class="alt-tag">Specificity context: <b>' + esc(ctxName) + '</b> · code table v' + esc(cd.tableVersion) + ' · ICD-10-CM checked against CMS FY2026 (and FY2027) code files</p>';
    h += '<div class="subh">ICD-10-CM</div><table class="ctab">';
    for (const c of cd.icd) {
      h += '<tr><td class="code">' + esc(c.code) + '</td><td>' + esc(c.label) + (c.alt ? ' <span class="alt-tag">· if documented / alternative</span>' : '') + (c.secondary ? ' <span class="alt-tag">· secondary</span>' : '') +
        '<br>' + (c.verified ? '<span class="ok">✓ CMS FY2026: ' + esc(c.cms) + '</span>' : '<span class="no">⚑ NOT VERIFIED in CMS FY2026 file</span>') + '</td></tr>';
    }
    h += '</table><div class="subh">CPT (plain-English labels, not AMA descriptors)</div><table class="ctab">';
    for (const c of cd.cpt) h += '<tr><td class="code">' + esc(c.code) + '</td><td>' + esc(c.label) + '</td></tr>';
    h += '</table><div class="subh">E/M ranges</div><table class="ctab">';
    for (const c of cd.em) h += '<tr><td class="code">' + esc(c.code) + '</td><td>' + esc(c.label) + '</td></tr>';
    h += '</table><p class="alt-tag">CPT® is a registered trademark of the AMA. Codes are suggestions for the matched card only; choose from documentation. Not billing advice.</p>';
    return h;
  }

  let current = null, lastRun = { text: '', title: '' };
  function run() {
    const rawHpi = $('hpi').value.trim();
    const mdHpi = (rawHpi && self.MedDictate && typeof self.MedDictate.normalize === 'function')
      ? self.MedDictate.normalize(rawHpi, { mode: 'shiftlog', packs: ['obgyn'], site: 'csm' }) : null;
    const text = (mdHpi && mdHpi.text) ? mdHpi.text : rawHpi;
    const hpiChips = $('hpi-md-chips');
    if (hpiChips) {
      const fx = (mdHpi && mdHpi.visibleCorrections) || [];
      hpiChips.hidden = !fx.length;
      hpiChips.innerHTML = fx.length ? '<span class="md-chips-label">Normalized:</span>' + fx.map(c => '<span class="md-chip">“' + esc(c.from) + '” → <strong>' + esc(c.to) + '</strong></span>').join('') : '';
    }
    const warns = E.privacyCheck(text);
    $('privacy-warn').hidden = !warns.length;
    $('privacy-warn').innerHTML = warns.length ? '<b>Check for identifiers:</b> ' + warns.map(esc).join(' ') + ' Remove them before continuing.' : '';
    if (!text) { $('result').hidden = true; hideNoMatchFallback(); renderClinAP(null, ''); return; }
    const r = E.triage(text, C, T, V); current = r;
    lastRun = { text: text, title: r.top ? label(r.top.diagram || r.top.card) : '' };
    $('result').hidden = false;
    if (!r.top) {
      $('flags').innerHTML = ''; $('top').innerHTML = '<div class="th"><div class="t">No confident match</div></div><div class="cardtext"><p>Try adding GA or postpartum status, vitals, or a key symptom. Or use Browse all.</p></div>';
      $('alts').innerHTML = ''; $('why').innerHTML = factsHTML(r.facts); $('coding').innerHTML = '';
      showNoMatchFallback(text); renderClinAP(r, text); return;
    }
    hideNoMatchFallback();
    setBox('coding-box', true);
    if (r.topicMatch) { showTopicMatch(r); return; }
    $('flags').innerHTML = r.flags.map(fl => '<span class="chip ' + (fl.level === 'amber' ? 'amber' : '') + '">' + esc(fl.text) + '</span>').join('');
    showTop(r.top);
    if (r.routeNote) $('top').insertAdjacentHTML('afterbegin', '<div class="topic-note" id="route-note">' + esc(r.routeNote) + '</div>');
    $('alts').innerHTML = r.alternates.map(a => {
      const it = a.diagram || a.card; if (!it) return '';
      return '<button type="button" data-open="' + esc(it.id) + '"><span><b>' + esc(label(it)) + '</b>' + (a.diagram ? ' <span class="badge">ALGORITHM</span>' : '') + '</span><span class="sc">' + (a.score ? 'score ' + a.score : 'related') + '</span></button>';
    }).join('') || '<p class="alt-tag">None.</p>';
    $('why').innerHTML = factsHTML(r.facts) + '<div class="subh">Rules fired for ' + esc(r.top.id) + ' (score ' + r.top.score + ')</div><ul class="rules">' + r.top.why.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>' +
      '<div class="subh">All candidates</div><ul class="rules">' + r.ranked.slice(0, 8).map(x => '<li>' + esc(x.id) + ' — ' + x.score + '</li>').join('') + '</ul>';
    $('coding').innerHTML = codingHTML(r.coding, r.top.id);
    renderClinAP(r, text);
    $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // ---------- v67 clinician search (17 Dec 2026): topic match label + scrubbed no-match fallback ----------
  function setBox(id, on) { const el = document.querySelector('#' + id); if (el) el.closest('section.box').hidden = !on; }
  function showTopicMatch(r) {
    $('flags').innerHTML = '<span class="chip topic" id="topic-match-label">Topic match</span>';
    const note = '<div class="topic-note" id="topic-match-note"><b>Topic match, not a triage score.</b> This looks up the card for the topic you typed. No gestational-age or triage scoring ran. For triage, enter a one-line HPI with GA or postpartum status, vitals, and symptoms.</div>' +
      (r.routeNote ? '<div class="topic-note" id="route-note">' + esc(r.routeNote) + '</div>' : '');
    showTop(r.top);
    $('top').insertAdjacentHTML('afterbegin', note);
    const altBtns = r.alternates.map(a => {
      const it = a.diagram || a.card; if (!it) return '';
      return '<button type="button" data-open="' + esc(it.id) + '"><span><b>' + esc(label(it)) + '</b>' + (a.diagram && a.card ? ' <span class="badge">ALGORITHM</span>' : '') + '</span><span class="sc">topic match</span></button>';
    }).join('');
    $('alts').innerHTML = altBtns || '<p class="alt-tag">None.</p>';
    $('why').innerHTML = '<div class="subh">Topic match</div><ul class="rules">' + (r.top.why || []).map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>';
    $('coding').innerHTML = '';
    setBox('coding-box', false);
    renderClinAP(r, ($('hpi').value || '').trim());
    $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function hideNoMatchFallback() { const el = $('nm-fallback'); if (el) el.hidden = true; }
  function showNoMatchFallback(text) {
    setBox('coding-box', true);
    const el = $('nm-fallback'); if (!el) return;
    el.hidden = false;
    const A = self.AskLinks;
    const ta = $('nm-topic');
    const sc = A && A.scrubForHandoff ? A.scrubForHandoff(text) : { text: text, removed: [] };
    ta.value = sc.text;
    $('nm-removed').textContent = sc.removed.length ? 'Removed before sharing: ' + sc.removed.join(', ') + '.' : '';
    $('nm-removed').hidden = !sc.removed.length;
    $('nm-status').textContent = ''; $('nm-status').hidden = true;
    syncNoMatchOnline();
    syncNoMatchSuggest();
  }
  function noMatchTopic() {
    const A = self.AskLinks;
    const raw = $('nm-topic').value;
    const sc = A && A.scrubForHandoff ? A.scrubForHandoff(raw) : { text: raw, removed: [] };
    if (sc.text !== raw.replace(/\s+/g, ' ').trim()) { $('nm-topic').value = sc.text; }
    if (sc.removed.length) { $('nm-removed').textContent = 'Removed before sharing: ' + sc.removed.join(', ') + '.'; $('nm-removed').hidden = false; }
    return sc.text;
  }
  function nmStatus(msg) { const s = $('nm-status'); if (!s) return; s.textContent = msg || ''; s.hidden = !msg; }
  function syncNoMatchOnline() {
    const el = $('nm-fallback'); if (!el) return;
    const on = navigator.onLine !== false;
    el.classList.toggle('nm-offline', !on);
    for (const id of ['nm-grok', 'nm-oe', 'nm-pubmed', 'nm-acog']) { const b = $(id); if (b) b.hidden = !on; }
    $('nm-offline').hidden = on;
  }
  function syncNoMatchSuggest() {
    const A = self.AskLinks; if (!A || !$('nm-suggest')) return;
    $('nm-suggest').href = A.suggestMailto('en', A.scrubForHandoff ? A.scrubForHandoff($('nm-topic').value).text : $('nm-topic').value);
  }
  function wireNoMatch() {
    if (!$('nm-fallback')) return;
    const A = new Proxy({}, { get: (_, k) => self.AskLinks[k] }); // ask.js loads after app.js
    $('nm-topic').addEventListener('input', () => { nmStatus(''); syncNoMatchSuggest(); });
    $('nm-topic').addEventListener('change', () => { noMatchTopic(); syncNoMatchSuggest(); });
    $('nm-grok').onclick = () => {
      if (navigator.onLine === false) return syncNoMatchOnline();
      const q = noMatchTopic();
      window.open(A.grokURL(q), '_blank', 'noopener,noreferrer');
      nmStatus(q ? 'Grok opens with the topic above filled in. Review it, then tap Send.' : '');
    };
    $('nm-oe').onclick = () => {
      if (navigator.onLine === false) return syncNoMatchOnline();
      const q = noMatchTopic();
      window.open(A.openEvidenceURL(), '_blank', 'noopener,noreferrer');
      if (!q) return;
      const copy = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(q).then(() => true, () => false) : Promise.resolve(false);
      copy.then(ok => nmStatus(ok ? 'Topic copied. Paste it into OpenEvidence.' : 'Copy the topic above, then paste it into OpenEvidence.'));
    };
    $('nm-pubmed').onclick = () => { if (navigator.onLine === false) return syncNoMatchOnline(); window.open(A.pubmedURL(noMatchTopic()), '_blank', 'noopener,noreferrer'); };
    $('nm-acog').onclick = () => { if (navigator.onLine === false) return syncNoMatchOnline(); window.open(A.acogURL(noMatchTopic()), '_blank', 'noopener,noreferrer'); };
    $('nm-suggest').addEventListener('click', () => { noMatchTopic(); syncNoMatchSuggest(); });
    window.addEventListener('online', syncNoMatchOnline); window.addEventListener('offline', syncNoMatchOnline);
    syncNoMatchOnline();
  }
  function mountCues() { if (self.FlowCues) self.FlowCues.mount($('top')); }
  function showTop(t) {
    const item = t.diagram || t.card;
    $('top').innerHTML = itemHTML(item, t.diagram ? t.card : null);
    mountCues();
  }

  // ---------- viewer ----------
  let zoom = 1;
  function openViewer(item) {
    if (item.kind !== 'diagram') { openItem(item); return; }
    $('viewer-title').textContent = label(item); $('viewer-img').src = D.image(item); $('viewer-img').alt = label(item);
    zoom = 1; $('viewer-img').style.width = '100%'; $('viewer').hidden = false;
  }
  $('viewer-close').onclick = () => { $('viewer').hidden = true; };
  $('zoom-in').onclick = () => { zoom = Math.min(zoom * 1.5, 6); $('viewer-img').style.width = (zoom * 100) + '%'; };
  $('zoom-out').onclick = () => { zoom = Math.max(zoom / 1.5, 1); $('viewer-img').style.width = (zoom * 100) + '%'; };

  function openItem(item) {
    tab('triage');
    $('result').hidden = false;
    hideNoMatchFallback();
    $('flags').innerHTML = '';
    const comp = item.kind === 'diagram' && item.card ? byId(item.card) : null;
    $('top').innerHTML = itemHTML(item, comp);
    mountCues();
    if (!current) { $('alts').innerHTML = ''; $('why').innerHTML = '<p class="alt-tag">Opened from Browse all.</p>'; $('coding').innerHTML = codingHTML(E.codes(item.card || item.id.replace(/^FD-/, ''), E.parse(''), T, V), item.id); }
    $('top').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    const z = e.target.closest('[data-zoom]'); if (z) { openViewer(byId(z.dataset.zoom)); return; }
    const o = e.target.closest('[data-open]'); if (o) { openItem(byId(o.dataset.open)); return; }
    const x = e.target.closest('[data-ex]'); if (x) { $('hpi').value = x.dataset.ex; run(); }
  });

  // ---------- browse ----------
  function renderList() {
    const rawQ = $('q').value.trim();
    const normQ = (rawQ && self.MedDictate && typeof self.MedDictate.normalize === 'function')
      ? self.MedDictate.normalize(rawQ, { mode: 'search', packs: ['obgyn'], site: 'csm' }).text
      : rawQ;
    const q = normQ.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    // v67: hyphen, plural and minor-typo tolerance; short shorthands (PE, CS, Rh) match whole words only.
    const match = it => !terms.length || (D.browseMatch ? D.browseMatch(it, q) : terms.every(t => D.searchText(it).includes(t)));
    const groups = [['Flow diagrams', i => i.kind === 'diagram'], ['OB cards', i => i.kind === 'card' && i.book === 'OB'], ['GYN companion cards', i => i.kind === 'card' && i.book === 'GYN']];
    let h = '';
    // v92: with a query, rank Guideline Cards and Flow Diagrams together by clinical relevance
    // (id, title, synonym/abbreviation/drug, all-terms, typo tolerance) via js/clinical-search.js.
    const CS = self.ClinicalSearch;
    if (terms.length && CS && typeof CS.search === 'function') {
      const ranked = CS.search(rawQ, C, D);
      if (!ranked.length) { $('list').innerHTML = '<p>No matches.</p>'; return; }
      const nCards = ranked.filter(r => r.kind !== 'diagram').length, nFlows = ranked.length - nCards;
      h += '<div class="grp" id="cs-summary">Best matches (' + ranked.length + ') · ' + nCards + ' card' + (nCards === 1 ? '' : 's') + ' · ' + nFlows + ' flow diagram' + (nFlows === 1 ? '' : 's') + '</div>';
      ranked.forEach((r, n) => {
        const it = r.item;
        const badge = it.kind === 'diagram' ? '<span class="badge cs-kind cs-flow">Flow Diagram</span>' : '<span class="badge cs-kind cs-card">Card</span>';
        const viaKey = v => CS.tokens(v).join('');
        const via = r.via && viaKey(r.via) !== viaKey(rawQ) ? '<span class="cs-via">Matched via “' + esc(r.via) + '”</span>' : '';
        let snip = '';
        const txt = String(it.text || '').replace(/\s+/g, ' ');
        const ix = it.kind === 'diagram' ? -1 : txt.toLowerCase().indexOf(terms[0]);
        if (ix >= 0) snip = esc(txt.slice(Math.max(0, ix - 40), ix + 80)).replace(new RegExp(terms[0].replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'gi'), m => '<mark>' + m + '</mark>');
        h += '<button type="button" class="cs-hit" data-open="' + esc(it.id) + '" data-rank="' + (n + 1) + '"><span class="lid">' + kindLabel(it) + '</span>' + esc(label(it)) + ' ' + badge +
          (it.superseded ? ' <span class="badge warn">SUPERSEDED</span>' : '') + (it.flags && it.flags.length ? ' <span class="badge">⚑ ' + it.flags.length + '</span>' : '') +
          via + (snip ? '<span class="snip">…' + snip + '…</span>' : '') + '</button>';
      });
      $('list').innerHTML = h;
      return;
    }
    for (const [g, fn] of groups) {
      const its = C.items.filter(fn).filter(match);
      if (!its.length) continue;
      h += '<div class="grp">' + g + ' (' + its.length + ')</div>';
      for (const it of its) {
        let snip = '';
        if (terms.length) {
          const txt = it.text.replace(/\s+/g, ' '); const ix = txt.toLowerCase().indexOf(terms[0]);
          if (ix >= 0) snip = esc(txt.slice(Math.max(0, ix - 40), ix + 80)).replace(new RegExp(terms[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => '<mark>' + m + '</mark>');
        }
        h += '<button type="button" data-open="' + esc(it.id) + '"><span class="lid">' + kindLabel(it) + '</span>' + esc(label(it)) +
          (it.superseded ? ' <span class="badge warn">SUPERSEDED</span>' : '') + (it.flags && it.flags.length ? ' <span class="badge">⚑ ' + it.flags.length + '</span>' : '') +
          (snip ? '<span class="snip">…' + snip + '…</span>' : '') + '</button>';
      }
    }
    $('list').innerHTML = h || '<p>No matches.</p>';
  }
  $('q').addEventListener('input', renderList);

  // ---------- input ----------
  $('examples').innerHTML = EXAMPLES.map(x => '<button type="button" data-ex="' + esc(x) + '">' + esc(x) + '</button>').join('');
  $('go').onclick = run;
  $('hpi-form').addEventListener('submit', e => e.preventDefault());
  $('hpi').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  $('hpi').addEventListener('input', () => { const w = E.privacyCheck($('hpi').value); $('privacy-warn').hidden = !w.length; $('privacy-warn').innerHTML = w.length ? '<b>Check for identifiers:</b> ' + w.map(esc).join(' ') : ''; });
  $('clear').onclick = () => { $('hpi').value = ''; current = null; $('result').hidden = true; renderClinAP(null, ''); if ($('clin-ap')) $('clin-ap').value = ''; hideNoMatchFallback(); $('privacy-warn').hidden = true; $('hpi').focus(); };
  // Do not let the browser restore the HPI from page cache.
  window.addEventListener('pagehide', () => { ['hpi', 'lg-hpi', 'lg-hpi2', 'lg-ap', 'lg-apentry', 'lg-ap-sel', 'clin-ap'].forEach(id => { $(id).value = ''; }); });
  window.addEventListener('pageshow', () => { $('hpi').value = ''; });


  // ---------- Shift Patient Log — device-only storage, reuses engine + code tables ----------
  const SL = self.ShiftLog, store = SL.Store();
  try { store.autoPurge(); } catch (_) {}
  $('lg-disposition').innerHTML = '<option value="">Select…</option>' + SL.DISPOSITIONS.map(d => '<option>' + esc(d) + '</option>').join('');
  const F = ['initials', 'age', 'ga', 'gp', 'diagnosis', 'icd', 'cpt', 'charges', 'disposition', 'clinic', 'plan'];
  let lgCard = '', viewing = null, closingId = null;
  const rowDrafts = new Map(); // ephemeral only; lookup questions are never persisted
  const rowKey = (id, n) => id + ':' + n;
  const amendTitle = r => (r.amendments || []).map(a => new Date(a.ts).toLocaleString() + ': ' + Object.keys(a.changes).map(k => k + ' "' + a.changes[k][0] + '" -> "' + a.changes[k][1] + '"').join(', ')).join(' | ');
  const retLabel = d => d ? d + ' days' : 'keep until I delete';
  const tableHTML = (sh, editable) => '<tr>' + SL.COLS.map(c => '<th>' + esc(c) + '</th>').join('') + (editable ? '<th></th>' : '') + '</tr>' +
    (sh.entries.length ? sh.entries.map(r => '<tr class="' + (r.voided ? 'void' : r.amendedTs ? 'amended' : '') + '">' + SL.entryCells(r).map((v, i) => '<td>' + esc(v) +
      (i === 0 ? '<span class="amtag">#' + r.n + '</span>' + (editable && !r.voided ? '<button type="button" class="small toboard-inline" data-toboard="' + r.n + '">To board</button>' : '') + (r.amendedTs ? '<span class="amtag" title="' + esc(amendTitle(r)) + '">amended ' + esc(new Date(r.amendedTs).toLocaleString()) + '</span>' : '') : '') +
      (i === 10 ? notesHTML(r) : '') +
      (i === 7 && (r.icd || r.cpt) ? '<span class="amtag">suggested; provider verifies before billing</span>' : '') + '</td>').join('') +
      (editable ? '<td>' + (r.voided ? '<span class="alt-tag">voided</span>' : '<button type="button" class="small" data-amend="' + r.n + '">Amend</button> <button type="button" class="small" data-void="' + r.n + '">Void</button> <button type="button" class="small" data-toboard="' + r.n + '">To board</button>') + '</td>' : '') + '</tr>').join('') : '<tr><td colspan="' + (SL.COLS.length + (editable ? 1 : 0)) + '" class="alt-tag">No entries.</td></tr>');
  function notesHTML(r) {
    return (r.carriedFrom ? '<span class="amtag">Carried over from prior shift #' + r.carriedFrom.n + '; verify status.</span>' : '') +
      ((r.updates || []).length ? '<div class="row-notes">' + r.updates.map(u => esc(SL.updateText(u))).join('\n') + '</div>' : '');
  }
  function renderRowTools(sh) {
    $('row-actions').innerHTML = sh.entries.filter(r => !r.voided).map(r => {
      const draft = rowDrafts.get(rowKey(sh.id, r.n)) || {};
      return '<section class="box row-tools" data-row="' + r.n + '" data-shift="' + esc(sh.id) + '">' +
        '<h3>ENTRY #' + r.n + ' · ' + esc(r.initials) + ' · ' + esc(r.diagnosis) + '</h3>' + notesHTML(r) +
        '<label for="update-' + r.n + '">Clinical update (typing or keyboard dictation)</label>' +
        '<textarea id="update-' + r.n + '" data-update-text maxlength="2000" rows="2" autocomplete="off" placeholder="Brief update; no names, MRNs or dates">' + esc(draft.update || '') + '</textarea>' +
        '<p class="alt-tag">Use your phone keyboard microphone to dictate. Notes are saved separately from the 240-character Plan and included in the PDF.</p>' +
        '<button type="button" data-update-save>Append timestamped update</button>' +
        '<details class="row-lookup"><summary>OpenEvidence / Grok · clinical lookup</summary>' +
        '<p class="privacy-line">External site: diagnosis + GA + clinical question ONLY. No initials, age, G/P, names, dates, times, MRNs, or identifying details. Review the exact query before opening. Automated checks cannot detect every name or identifier.</p>' +
        '<label for="question-' + r.n + '">Optional clinical question (not saved)</label><textarea id="question-' + r.n + '" data-lookup-question rows="2" maxlength="500" autocomplete="off" placeholder="e.g. Recommended monitoring and treatment?"></textarea>' +
        '<button type="button" data-lookup-review>Preview clinical query</button>' +
        '<div data-lookup-panel hidden><label>Exact text for external lookup<textarea class="lookup-preview" data-lookup-preview rows="4" readonly autocomplete="off"></textarea></label>' +
        '<label><input type="checkbox" data-lookup-confirm> I reviewed this query: clinical information only, no identifiers.</label>' +
        '<button type="button" data-lookup-copy>Copy plain query</button><button type="button" data-lookup-open="oe">Copy query + open OpenEvidence</button><button type="button" data-lookup-open="grok">Open Grok</button>' +
        '<p class="alt-tag">OpenEvidence opens its homepage; paste the copied query. If copying fails, select and copy the exact text above. External services may require sign-in. No automatic lookups.</p></div></details>' +
        '<p class="privacy-warn" data-row-status role="status" hidden></p></section>';
    }).join('');
    for (const card of $('row-actions').querySelectorAll('[data-row]')) {
      const draft = rowDrafts.get(rowKey(sh.id, +card.dataset.row));
      if (draft) card.querySelector('[data-lookup-question]').value = draft.question || '';
    }
  }
  const choiceHTML = (e, checked, value, extra) => '<label class="carry-choice"><input type="checkbox" value="' + esc(value) + '"' + (checked ? ' checked' : '') + '><span>#' + e.n + ' · ' + esc(e.initials) + ' · ' + esc(e.diagnosis) + ' · <b>' + esc(e.disposition || 'No disposition') + '</b>' + (extra ? '<br>' + esc(extra) : '') + '</span></label>';
  $('lg-closeout').onclick = () => {
    const sh = store.current(), summary = SL.closeoutSummary(sh); closingId = sh.id;
    $('closeout-summary').textContent = summary.active + ' active entries · ' + summary.open.length + ' open dispositions · ' + summary.inpatients.length + ' inpatients (preselected to carry over).';
    $('closeout-list').innerHTML = summary.open.map(e => choiceHTML(e, summary.inpatients.some(r => r.n === e.n), e.n)).join('') || '<p>No open dispositions.</p>';
    $('carry-panel').hidden = true; $('closeout-panel').hidden = false; $('closeout-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('closeout-cancel').onclick = () => { closingId = null; $('closeout-panel').hidden = true; };
  $('closeout-finalize').onclick = async () => {
    const id = closingId; if (!id) return;
    // Never finalize a different shift if 08:00 rollover occurred during review.
    if (store.current().id !== id) { $('closeout-panel').hidden = true; closingId = null; renderLog(); toast('Shift changed. Review closeout again.'); return; }
    const selected = [...$('closeout-list').querySelectorAll('input:checked')].map(el => +el.value);
    try {
      store.finalize(id, selected); closingId = null; $('closeout-panel').hidden = true; clearForm(); rowDrafts.clear(); renderLog();
      $('closeout-status').hidden = false;
      $('closeout-status').textContent = 'Shift finalized and saved under Past shifts. ' + selected.length + ' carry-over(s) ready to import. A new empty shift is open. Exporting PDF…';
      const result = await exportShift(id);
      $('closeout-status').textContent = 'Shift finalized and saved under Past shifts. ' + selected.length + ' carry-over(s) ready to import. ' + (result === 'cancelled' ? 'PDF share cancelled; use Past shifts → Export to try again.' : 'PDF handed to download/share; verify the file saved.');
    } catch (err) { $('closeout-status').hidden = false; $('closeout-status').textContent = 'Closeout/export: ' + err.message + '. Any finalized log remains under Past shifts; export there if needed.'; }
  };
  $('lg-carry').onclick = () => {
    const pending = store.pendingCarryovers();
    $('carry-list').innerHTML = pending.map(x => choiceHTML(x.entry, true, x.key, 'Source shift: ' + SL.shiftLabel(store.get(x.shiftId)))).join('') || '<p>No pending carry-overs. Select rows using Close shift log first.</p>';
    $('closeout-panel').hidden = true; closingId = null; $('carry-panel').hidden = false; $('carry-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('carry-cancel').onclick = () => { $('carry-panel').hidden = true; };
  $('carry-import').onclick = () => {
    try { const keys = [...$('carry-list').querySelectorAll('input:checked')].map(el => el.value);
      const n = store.importCarryovers(keys, store.current().id); $('carry-panel').hidden = true; renderLog(); toast('Imported ' + n + ' carry-over(s). Verify current status.');
    } catch (err) { toast(err.message); }
  };
  function copyPlainQuery(text, preview) {
    preview.focus(); preview.select(); preview.setSelectionRange(0, text.length);
    // Synchronous copy is the iPhone-compatible path; async clipboard is a fallback.
    let copied = false; try { copied = document.execCommand('copy'); } catch (_) {}
    if (copied) return Promise.resolve(true);
    if (navigator.clipboard && window.isSecureContext) {
      try { return navigator.clipboard.writeText(text).then(() => true, () => false); } catch (_) {}
    }
    return Promise.resolve(false);
  }
  const rowStatus = (card, message) => { const el = card.querySelector('[data-row-status]'); el.textContent = message; el.hidden = !message; };
  $('row-actions').addEventListener('input', ev => {
    const card = ev.target.closest('[data-row]'); if (!card) return;
    rowDrafts.set(rowKey(card.dataset.shift, +card.dataset.row), { update: card.querySelector('[data-update-text]').value, question: card.querySelector('[data-lookup-question]').value });
    if (ev.target.matches('[data-lookup-confirm]')) rowStatus(card, '');
    if (ev.target.matches('[data-lookup-question]')) { card.querySelector('[data-lookup-panel]').hidden = true; card.querySelector('[data-lookup-confirm]').checked = false; }
  });
  $('row-actions').addEventListener('click', ev => {
    const card = ev.target.closest('[data-row]'); if (!card) return;
    const id = card.dataset.shift, n = +card.dataset.row, sh = store.get(id), row = sh && sh.entries.find(r => r.n === n);
    if (!row || row.voided) return;
    if (ev.target.closest('[data-update-save]')) {
      try {
        if (store.current().id !== id) throw new Error('Shift changed. Refresh the log before updating.');
        const PGu = window.PrivacyGuard, box = card.querySelector('[data-update-text]');
        if (PGu) { const sc = PGu.scrub(box.value); if (sc.changed) { box.value = sc.text; throw new Error(PGu.notice(sc.removed) + ' Check the update, then tap again.'); } }
        const text = box.value.trim(), issues = E.privacyCheck(text);
        if (issues.length) throw new Error(issues.join(' '));
        store.appendUpdate(id, n, text); const draft = rowDrafts.get(rowKey(id, n)) || {}; draft.update = ''; rowDrafts.set(rowKey(id, n), draft); renderLog(); toast('Update appended (CT).');
      } catch (err) { rowStatus(card, err.message); } return;
    }
    if (ev.target.closest('[data-lookup-review]')) {
      try { const question = card.querySelector('[data-lookup-question]');
        const query = SL.lookupPayload(row, question.value).text;
        question.value = SL.readableLookupText(question.value);
        const draft = rowDrafts.get(rowKey(id, n)) || {}; draft.question = question.value; rowDrafts.set(rowKey(id, n), draft);
        card.querySelector('[data-lookup-preview]').value = query; card.querySelector('[data-lookup-confirm]').checked = false;
        card.querySelector('[data-lookup-panel]').hidden = false; rowStatus(card, '');
      } catch (err) { card.querySelector('[data-lookup-panel]').hidden = true; rowStatus(card, err.message); } return;
    }
    const link = ev.target.closest('[data-lookup-open], [data-lookup-copy]'); if (!link) return;
    try {
      // Recompute against the latest row; stale previews can never leak new text.
      const payload = SL.lookupPayload(row, card.querySelector('[data-lookup-question]').value), query = payload.text;
      if (!card.querySelector('[data-lookup-confirm]').checked || card.querySelector('[data-lookup-panel]').hidden || card.querySelector('[data-lookup-preview]').value !== query)
        throw new Error('Preview the query and confirm it has no identifiers first.');
      const site = link.dataset.lookupOpen;
      if (site === 'grok') { window.open(payload.grokURL, '_blank', 'noopener,noreferrer'); rowStatus(card, 'Opening Grok with the reviewed clinical query.'); return; }
      // Copy RAW text before opening a tab: Safari may lose clipboard activation/focus
      // after window.open. Never pass the URL-encoded Grok URL to a copy routine.
      const preview = card.querySelector('[data-lookup-preview]'); preview.value = payload.text;
      const copying = copyPlainQuery(payload.text, preview);
      if (site === 'oe') window.open(payload.openEvidenceURL, '_blank', 'noopener,noreferrer');
      copying.then(copied => rowStatus(card, copied ? 'Plain query copied. Paste it into OpenEvidence.' : 'Clipboard unavailable. Select and copy the exact query above, then paste into OpenEvidence.'));
    } catch (err) { rowStatus(card, err.message); }
  });
  window.addEventListener('pagehide', () => { rowDrafts.clear(); $('row-actions').innerHTML = ''; });
  window.addEventListener('pageshow', () => { if (!$('view-log').hidden) renderLog(); });
  function renderLog() {
    store.autoPurge();
    const pf = store.getProfile();
    $('profile-box').hidden = !!pf; $('log-main').hidden = !pf;
    if (!pf) return;
    const cur = store.current();
    $('log-head').innerHTML = '<b>' + esc(pf.name) + (pf.title ? ', ' + esc(pf.title) : '') + '</b> · ' + esc(pf.site) + '<br><span class="alt-tag">Current shift ' + esc(SL.shiftLabel(cur)) + '</span>';
    $('ret-label').textContent = retLabel(store.retention());
    $('log-table').innerHTML = tableHTML(cur, true);
    renderRowTools(cur);
    const pending = store.pendingCarryovers().length;
    $('lg-carry').textContent = 'Bring carry-overs into this shift (' + pending + ')';
    const past = store.list().filter(x => x.end);
    $('past').innerHTML = past.map(x => '<div class="pastrow"><span>' + esc(SL.shiftLabel(x)) + ' · ' + x.entries.length + ' entr' + (x.entries.length === 1 ? 'y' : 'ies') + '</span>' +
      '<button type="button" class="small" data-pv="' + esc(x.id) + '">Open</button><button type="button" class="small" data-pe="' + esc(x.id) + '">Export</button><button type="button" class="small danger" data-pd="' + esc(x.id) + '">Delete</button></div>').join('') || '<p class="alt-tag">No past shifts.</p>';
    if (viewing && !store.get(viewing)) viewing = null;
    $('past-view').hidden = !viewing;
    if (viewing) { const sh = store.get(viewing); $('pv-title').textContent = 'Shift ' + SL.shiftLabel(sh); $('pv-table').innerHTML = tableHTML(sh, false); }
  }
  async function exportShift(id) {
    const pf = store.getProfile(), sh = store.get(id); if (!sh) return;
    const str = SL.buildPDF(pf, sh);
    const bytes = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 255;
    const name = SL.shiftPdfName(sh); // v66b: shift START date + start time, e.g. Shift_Log_2026-12-15_0800.pdf
    const file = new File([bytes], name, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'SHIFT PATIENT LOG' }); return 'shared'; } catch (err) { if (err && err.name === 'AbortError') return 'cancelled'; }
    }
    const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000); return 'downloaded';
  }
  function purgeShift(id, verb) {
    const sh = store.get(id); if (!sh) return;
    if (confirm(verb + ' shift ' + SL.shiftLabel(sh) + ' (' + sh.entries.length + ' entries) from this device permanently?' + (verb === 'Purge' ? ' Export first.' : ''))) { store.purge(id); if (viewing === id) viewing = null; renderLog(); }
  }
  $('past').addEventListener('click', ev => {
    const v = ev.target.closest('[data-pv]'), x = ev.target.closest('[data-pe]'), d = ev.target.closest('[data-pd]');
    if (v) { viewing = v.dataset.pv; renderLog(); $('past-view').scrollIntoView({ behavior: 'smooth' }); }
    if (x) exportShift(x.dataset.pe);
    if (d) purgeShift(d.dataset.pd, 'Delete');
  });
  $('pv-export').onclick = () => viewing && exportShift(viewing);
  $('pv-purge').onclick = () => viewing && purgeShift(viewing, 'Purge');
  $('pv-close').onclick = () => { viewing = null; renderLog(); };
  $('lg-new').onclick = () => {
    const cur = store.current();
    if (confirm('Close the current shift log (' + cur.entries.length + ' entries, stays saved under Past shifts) and start a new shift log now?')) { store.startNew(); renderLog(); }
  };
  $('pf-save').onclick = () => {
    const name = $('pf-name').value.trim(); if (!name) { $('pf-name').focus(); return; }
    store.setProfile({ name, title: $('pf-title').value.trim(), site: $('pf-site').value.trim() || 'My unit', retention: +$('pf-ret').value }); renderLog();
  };
  $('pf-edit').onclick = () => { const pf = store.getProfile() || {}; $('pf-name').value = pf.name || ''; $('pf-title').value = pf.title || ''; $('pf-site').value = pf.site || 'My unit'; $('pf-ret').value = String(store.retention()); $('profile-box').hidden = false; $('log-main').hidden = true; };
  // Structured fields (initials/age/G/P/GA/HPI) drive the engine; summary auto-fills them first.
  let lastR = null, lastAP = null, amending = null; const auto = new Set();
  const fieldsNow = () => ({ initials: $('lg-initials').value.trim(), age: $('lg-age').value.trim(), gp: $('lg-gp').value.trim(), ga: $('lg-ga').value.trim(), hpi: $('lg-hpi2').value.trim(), disposition: $('lg-disposition').value });
  const setIf = (k, v, el) => { el = el || $('lg-' + k); if (v && (!el.value || auto.has(el.id))) { el.value = v; auto.add(el.id); } };
  ['lg-initials', 'lg-age', 'lg-gp', 'lg-ga', 'lg-hpi2', 'lg-diagnosis', 'lg-icd', 'lg-cpt', 'lg-disposition'].forEach(id => $(id).addEventListener('input', () => auto.delete(id)));
  const RC = self.ROUTINE_CODES; let CIDX = SL.codeIndex(T, V, RC); let cidxDos = SL.dosYMD();
  const svc = () => SL.serviceFor($('lg-svc').value, fieldsNow());
  const showSvc = () => { const b = svc(); $('lg-svc-now').textContent = 'Active service: ' + b; $('lg-routine').classList.toggle('dim', b !== 'OB'); $('lg-routine-gyn').classList.toggle('dim', b !== 'GYN'); };
  $('lg-svc').addEventListener('change', () => { showSvc(); schedule(true); });
  ['lg-ga', 'lg-gp'].forEach(id => $(id).addEventListener('input', showSvc));
  $('lg-routine-gyn').innerHTML = RC.sets.filter(x => x.book === 'GYN').map(x => '<button type="button" data-rt="' + esc(x.id) + '">' + esc(x.label) + '</button>').join('');
  $('lg-routine').innerHTML = RC.sets.filter(x => x.book !== 'GYN').map(x => '<button type="button" data-rt="' + esc(x.id) + '">' + esc(x.label) + '</button>').join('');
  let activeRt = null;
  // Date of service for the date-aware maternity CPT helper (1 Jan 2027 cutover): local date of the entry being amended
  // (its logged timestamp), otherwise today. An overnight shift crossing midnight uses each entry's own calendar date.
  const routineDos = () => { if (amending) { const sh = store.get(amending.shift); const r = sh && (sh.entries || []).find(x => x.n === amending.n); if (r && r.ts) return r.ts; } return new Date(); };
  const rtOpts = () => ({ dos: routineDos(), delivered: $('lg-deliv').value === 'yes', patient: $('lg-pt').value, obs: $('lg-obs').value, surgeon: $('lg-surg').value === 'yes' });
  function applyRoutine(id, force) { // force = user tapped (overwrites); auto = only empty/auto fields
    const rf = SL.routineFill(RC, id, fieldsNow(), rtOpts()); if (!rf) return null; activeRt = id;
    const put = (k, v) => { const el = $('lg-' + k); if (force) { el.value = v; auto.delete(el.id); } else setIf(k, v); };
    if (/OTHER$/.test(id)) { if (force) ['diagnosis', 'icd', 'cpt', 'disposition'].forEach(k => put(k, '')); }
    else { put('diagnosis', rf.diagnosis); put('icd', rf.icd); put('cpt', rf.cpt); put('disposition', rf.disposition); }
    lgCard = rf.card;
    document.querySelectorAll('[data-rt]').forEach(b => b.classList.toggle('on', b.dataset.rt === id));
    $('lg-routine-alts').innerHTML = (rf.needsGA ? '<p><b>Enter GA for Z3A.xx.</b></p>' : '') +
      (rf.notes.length ? '<ul class="rules">' + rf.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
      (rf.alts.length ? '<div>Also: ' + rf.alts.map(c => '<button type="button" class="small altcode" data-addcode="' + esc(c.code) + '" data-kind="' + c.kind + '" title="' + esc(c.rationale) + '">+ ' + esc(c.code) + ' ' + esc(c.label) + '</button>').join('') + '</div>' : '') +
      '<p class="alt-tag"><b>' + esc(RC.disclaimer) + '</b> Verify with your coding team.</p>';
    if (force) { flash(['lg-diagnosis', 'lg-icd', 'lg-cpt', 'lg-disposition']); toast(/OTHER$/.test(id) ? 'Cleared for manual entry' : 'Filled: ' + rf.set.label); }
    return rf;
  }
  ['lg-deliv', 'lg-pt', 'lg-obs', 'lg-surg'].forEach(id => $(id).addEventListener('change', () => { if (activeRt) applyRoutine(activeRt, true); }));
  $('lg-codeq').addEventListener('input', () => {
    if (SL.dosYMD(routineDos()) !== cidxDos) { cidxDos = SL.dosYMD(routineDos()); CIDX = SL.codeIndex(T, V, RC, cidxDos); }
    const hits = SL.codeSearch(CIDX, $('lg-codeq').value, 15);
    $('lg-coderes').innerHTML = hits.map(h => '<button type="button" data-addcode="' + esc(h.code) + '" data-kind="' + h.kind + '"><span class="k">' + h.kind + ' ' + esc(h.code) + '</span>' + esc(h.label) + ' <span class="alt-tag">' + esc(h.src) + '</span></button>').join('') || ($('lg-codeq').value.trim().length > 1 ? '<p class="alt-tag">No matches.</p>' : '');
  });
  showSvc();

  // ---------- clean clinical A&P + note templates (v76, 23 Dec 2026) ----------
  let lastClean = null, clinClean = null;
  function showRef(detId, sumId, bodyId, ap) {
    const det = $(detId); if (!det) return;
    if (ap && ap.reference && ap.reference.html) { det.hidden = false; det.open = false; $(sumId).textContent = 'Reference: ' + (ap.referenceTitle || 'guideline'); $(bodyId).innerHTML = ap.reference.html; }
    else { det.hidden = true; $(bodyId).innerHTML = ''; }
  }
  function refHtml(ap) { return ap && ap.reference && ap.reference.html ? ap.reference.html : ''; }
  function renderClinAP(r, text) {
    const box = $('clin-ap-box'); if (!box || !self.APClinical) return;
    if (!text) { box.hidden = true; clinClean = null; return; }
    clinClean = self.APClinical.build(r || {}, { hpi: text }, null, C);
    $('clin-ap').value = clinClean.text; box.hidden = false;
    showRef('clin-ap-ref', 'clin-ap-ref-sum', 'clin-ap-ref-body', clinClean);
    if (self.NotesUI) self.NotesUI.setDraft({ text: clinClean.text, referenceTitle: clinClean.referenceTitle, referenceHtml: refHtml(clinClean) });
  }
  function copyPlain(t, statusEl) {
    const done = ok => { if (statusEl) statusEl.textContent = ok ? 'Copied A&P' : 'Copy not available; press and hold the text to copy.'; };
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.className = 'copybuf';
    document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} ta.remove();
    if (ok) return done(true);
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(() => done(true), () => done(false)); else done(false);
  }
  // v76, 23 Dec 2026 (Mike): non-identifying clinical fields from the active Patient log entry / Clinician HPI, in memory, for note pre-fill. Never initials.
  function notesFacts(text) {
    try { const r = E.triage(text, C, CODE_TABLES, CODE_VALIDATION); return r && r.facts || {}; } catch (_) { return {}; }
  }
  function logNotesCtx() {
    const fl = fieldsNow();
    const summary = $('lg-hpi') ? $('lg-hpi').value.trim() : '';
    const hpi = fl.hpi || summary;
    const f = notesFacts([hpi, $('lg-diagnosis') ? $('lg-diagnosis').value : ''].filter(Boolean).join(' ; '));
    const dx = $('lg-diagnosis') ? $('lg-diagnosis').value.trim() : '';
    const plan = $('lg-plan') ? $('lg-plan').value.trim() : '';
    return { source: 'log', age: fl.age || '', gp: fl.gp || '', ga: fl.ga || '', hpi: hpi, diagnosis: dx, disposition: fl.disposition || '', plan: plan,
      mode: f.postpartum ? 'postpartum' : '', ppd: f.postpartum && f.ppText ? f.ppText : '', ebl: f.qbl != null ? String(f.qbl) : '' };
  }
  function clinNotesCtx() {
    const text = $('hpi') ? $('hpi').value.trim() : '';
    if (!text) return null;
    let ps = {}; try { ps = SL.parseSummary(text, E) || {}; } catch (_) { ps = {}; }
    const f = notesFacts(text);
    return { source: 'clinician', age: ps.age || (f.age != null ? String(f.age) : ''), gp: ps.gp || (f.G != null ? 'G' + f.G + 'P' + (f.P == null ? 0 : f.P) : ''), ga: ps.ga || (f.gaWeeks != null ? f.gaWeeks + 'w' + (f.gaDays || 0) + 'd' : ''),
      hpi: ps.hpi || text, mode: f.postpartum ? 'postpartum' : '', ppd: f.postpartum && f.ppText ? f.ppText : '', ebl: f.qbl != null ? String(f.qbl) : '' };
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.id === 'clin-ap-copy') { copyPlain($('clin-ap').value, $('clin-ap-status')); return; }
    if (b.id === 'clin-ap-note' && self.NotesUI) { self.NotesUI.setDraft({ text: $('clin-ap').value, referenceTitle: clinClean && clinClean.referenceTitle, referenceHtml: clinClean && refHtml(clinClean) }); self.NotesUI.openList(clinNotesCtx()); return; }
    if (b.id === 'lg-ap-note' && self.NotesUI) { self.NotesUI.setDraft({ text: $('lg-ap').value, referenceTitle: lastClean && lastClean.referenceTitle, referenceHtml: lastClean && refHtml(lastClean) }); self.NotesUI.openList(logNotesCtx()); return; }
  });
  document.addEventListener('input', ev => {
    if (ev.target && ev.target.id === 'lg-ap' && self.NotesUI) self.NotesUI.setDraft({ text: $('lg-ap').value, referenceTitle: lastClean && lastClean.referenceTitle, referenceHtml: lastClean && refHtml(lastClean) });
  });

  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 1800); }
  function flash(ids) { ids.forEach(id => { const el = $(id); if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }); }
  // Re-runs triage + DDx/codes from structured fields. carry=true parses the summary into fields first.
  let lgUndoneIds = new Set();
  let lgTeach = null;
  if (self.MedDictateUIKit && self.MedDictateUIKit.createEditWatcher && $('lg-hpi')) lgTeach = self.MedDictateUIKit.createEditWatcher($('lg-hpi'), $('lg-md-chips') || $('lg-hpi'));
  function renderLgChips(ps) {
    const box = $('lg-md-chips');
    if (!box) return;
    const fx = (ps && ps.corrections) || [];
    box.hidden = !fx.length;
    box.innerHTML = fx.length ? '<span class="md-chips-label">Auto-corrected (tap to undo):</span>' + fx.map(c =>
      '<button type="button" class="md-chip" data-lg-undo="' + esc(c.id) + '">“' + esc(c.from) + '” → <strong>' + esc(c.to) + '</strong> <span class="md-chip-x">×</span></button>'
    ).join('') : '';
    if (self.MedDictateUIKit) self.MedDictateUIKit.decorateUndoChips(box, 'data-lg-undo', id => {
      const c = fx.find(x => x.id === id);
      return c ? { from: c.from, to: c.to } : null;
    });
    box.querySelectorAll('[data-lg-undo]').forEach(btn => {
      btn.onclick = () => {
        const undoId = btn.getAttribute('data-lg-undo');
        const undoneFix = ((ps && ps.corrections) || []).find(c => c.id === undoId);
        if (undoneFix && self.MedDictateUIKit) self.MedDictateUIKit.noteUndo(undoneFix.from, undoneFix.to);
        lgUndoneIds.add(undoId);
        auto.add('lg-initials'); auto.add('lg-age'); auto.add('lg-gp'); auto.add('lg-ga'); auto.add('lg-hpi2'); auto.add('lg-disposition');
        runTriage(true);
      };
    });
  }
  function runTriage(carry) {
    const text = $('lg-hpi').value.trim(); const w = E.privacyCheck(text + ' ' + $('lg-hpi2').value);
    $('lg-warn').hidden = !w.length; $('lg-warn').innerHTML = w.length ? '<b>Check for identifiers:</b> ' + w.map(esc).join(' ') : '';
    if (w.length) return;
    if (carry && text) {
      const ps = SL.parseSummary(text, E, { undoneIds: lgUndoneIds });
      if (lgTeach && ps && ps._mdResult && !lgUndoneIds.size) lgTeach.snapshot($("lg-hpi").value);
      renderLgChips(ps);
      setIf('initials', ps.initials); setIf('age', ps.age); setIf('gp', ps.gp); setIf('ga', ps.ga); setIf('hpi2', ps.hpi); setIf('disposition', ps.disposition);
    } else if (!text) { lgUndoneIds.clear(); renderLgChips(null); }
    // The structured HPI is another supported entry point for leading initials.
    // Never overwrite a manually edited Initials value.
    const hpiParsed = SL.parseSummary($('lg-hpi2').value, E);
    setIf('initials', hpiParsed.initials);
    const fl = fieldsNow(); const q = SL.composeText(fl);
    if (!q) { $('lg-sugg').hidden = true; $('lg-triage').hidden = true; lastR = null; return; }
    const r = E.triage(q, C, T, V), sg = SL.suggest(r, routineDos()); lastR = r;
    for (const k of ['diagnosis', 'icd', 'cpt']) setIf(k, sg[k]); // only empty or still-auto-filled fields
    lgCard = sg.card || lgCard;
    $('lg-sugg').hidden = false;
    $('lg-sugg').innerHTML = !r.top ? '<p class="alt-tag">No confident match; enter fields manually.</p>' :
      '<details class="companion"><summary>DDx: ' + esc(label(r.top.card || r.top.diagram)) + ' + ' + r.alternates.length + ' alternates</summary><ul class="rules">' +
      [r.top].concat(r.alternates).map(a => { const it = a.diagram || a.card; return it ? '<li><b>' + esc(label(it)) + '</b></li>' : ''; }).join('') + '</ul></details>' +
      '<details class="companion"><summary>Suggested codes (verify)</summary>' + codingHTML(r.coding && SL.maternity2027(routineDos()) ? Object.assign({}, r.coding, { cpt: SL.mapEngineCptList2027(RC, r.coding.cpt) }) : r.coding, r.top.id) + '</details>';
    const rt = SL.routineMatch(RC, [fl.hpi, text].join(' '), svc()) || SL.routineMatch(RC, [fl.hpi, text].join(' ')); showSvc();
    if (!r.top && rt) { const rf = applyRoutine(rt, false); $('lg-sugg').innerHTML = '<p><b>No card match. Routine encounter suggested: ' + esc(rf.set.label) + '</b> (codes filled where empty; provider verifies before billing). Tap a routine button to change.</p>'; }
    else if (r.top && rt) $('lg-sugg').innerHTML += '<p class="alt-tag">Routine encounter? <button type="button" class="small" data-rt="' + esc(rt) + '">' + esc(RC.sets.find(x => x.id === rt).label) + '</button></p>';
    lastAP = SL.assessPlan(r, fl, rt && !r.top ? RC.sets.find(x => x.id === rt) : null, C, routineDos());
    // Clean clinical A&P (v76, 23 Dec 2026): paste-ready wording; the card source draft (lastAP) stays internal.
    const cleanAP = self.APClinical ? self.APClinical.build(r, Object.assign({}, fl, { summary: text }), rt && !r.top ? RC.sets.find(x => x.id === rt) : null, C) : { text: lastAP.text };
    lastClean = cleanAP;
    $('lg-triage').hidden = false; $('lg-ap').value = cleanAP.text; $('lg-flow-reference').hidden = true;
    showRef('lg-ap-ref', 'lg-ap-ref-sum', 'lg-ap-ref-body', cleanAP);
    $('lg-using').textContent = 'Using HPI: ' + (fl.hpi || '(none)') + ' · ' + [fl.age && fl.age + ' yo', fl.gp, fl.ga].filter(Boolean).join(' ');
    $('lg-tri-cards').innerHTML = !r.top ? '' : (r.flags.length ? '<div class="chips">' + r.flags.map(fl2 => '<span class="chip ' + (fl2.level === 'amber' ? 'amber' : '') + '">' + esc(fl2.text) + '</span>').join('') + '</div>' : '') +
      '<details class="companion"><summary>Top match: ' + esc(label(r.top.card || r.top.diagram)) + '</summary>' + itemHTML(r.top.diagram || r.top.card, r.top.diagram ? r.top.card : null) + '</details>' +
      r.alternates.map(a => { const it = a.diagram || a.card; return it ? '<details class="companion"><summary>Also consider: ' + esc(label(it)) + '</summary>' + itemHTML(it, a.diagram ? a.card : null) + '</details>' : ''; }).join('');
  }
  let deb = null; const schedule = carry => { clearTimeout(deb); deb = setTimeout(() => { try { runTriage(carry); } catch (err) { console.error(err); } }, 600); };
  $('lg-hpi').addEventListener('input', () => { lgUndoneIds.clear(); schedule(true); });
  const lgAudioBtn = $('lgAudioRecapBtn');
  if (lgAudioBtn) lgAudioBtn.onclick = () => {
    if (self.MedDictateAudio && self.MedDictateAudio.open) {
      self.MedDictateAudio.open({
        onTranscript: txt => {
          $('lg-hpi').value = txt;
          lgUndoneIds.clear();
          runTriage(true);
        }
      });
    }
  };
  const lgSiteBtn = $('lgSitePackBtn');
  if (lgSiteBtn) lgSiteBtn.onclick = () => { if (self.MedDictateSitePack) self.MedDictateSitePack.open(); };
  const lgDictBtn = $('lgDictDictBtn');
  if (lgDictBtn) lgDictBtn.onclick = () => {
    if (self.MedDictatePersonalUI && self.MedDictatePersonalUI.open) {
      self.MedDictatePersonalUI.open(() => { if ($('lg-hpi').value.trim()) runTriage(true); });
    }
  };
  ['lg-initials', 'lg-age', 'lg-gp', 'lg-ga', 'lg-hpi2'].forEach(id => $(id).addEventListener('input', () => schedule(false)));
  $('lg-suggest').onclick = () => { clearTimeout(deb); runTriage(true); $('lg-hpi').value = ''; toast('Triage refreshed'); };
  function insertAP() {
    if (lastR && !lastR.top && lgCard.startsWith('RT-')) { applyRoutine(lgCard.slice(3), true); $('lg-apentry').value = $('lg-ap').value; $('lg-plan').value = SL.summarizePlan($('lg-apentry').value); flash(['lg-apentry', 'lg-plan']); toast('Inserted'); return; }
    if (!lastR || !lastR.top) { toast('Nothing to insert yet'); return; } const sg = SL.suggest(lastR, routineDos());
    for (const k of ['diagnosis', 'icd', 'cpt']) if (sg[k]) { $('lg-' + k).value = sg[k]; auto.add('lg-' + k); }
    lgCard = sg.card; $('lg-apentry').value = $('lg-ap').value || SL.assessPlan(lastR, fieldsNow(), null, C, routineDos()).text;
    $('lg-plan').value = SL.summarizePlan($('lg-apentry').value);
    flash(['lg-diagnosis', 'lg-icd', 'lg-cpt', 'lg-apentry', 'lg-plan']); $('lg-diagnosis').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Inserted');
  }
  function copyText(t) {
    const fallback = () => { // iOS-safe: hidden textarea + execCommand inside the same user gesture
      const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.className = 'copybuf';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} ta.remove(); return ok;
    };
    const manual = () => { $('lg-ap-fallback').hidden = false; $('lg-ap-sel').value = t; $('lg-ap-sel').focus(); $('lg-ap-sel').select(); toast('Select and copy manually'); };
    if (fallback()) { toast('Copied'); return; }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(() => toast('Copied'), manual); else manual();
  }
  // Delegated so handlers survive any re-render of the triage box.
  document.addEventListener('click', ev => {
    const rb = ev.target.closest('[data-rt]'); if (rb) { applyRoutine(rb.dataset.rt, true); return; }
    const ab = ev.target.closest('[data-addcode]'); if (ab) { const f = ab.dataset.kind === 'CPT' ? 'lg-cpt' : 'lg-icd'; let v = SL.addCode($(f).value, ab.dataset.addcode), note = ''; if (f === 'lg-icd') { const ir = SL.icdRules(v.split(/\s*,\s*/)); v = ir.list.join(', '); note = ir.notes.join(' '); } $(f).value = v; auto.delete(f); flash([f]); toast('Added ' + ab.dataset.addcode + (note ? '. ' + note : '')); return; }
    const b = ev.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'ap-insert') insertAP();
    if (b.dataset.act === 'ap-copy') { const t = $('lg-ap').value; if (!t) { toast('Nothing to copy yet'); return; } copyText(t); }
  });
  const clearForm = () => { F.forEach(f => { $('lg-' + f).value = ''; }); ['lg-hpi', 'lg-hpi2', 'lg-ap', 'lg-apentry', 'lg-ap-sel'].forEach(id => { $(id).value = ''; }); $('lg-ap-fallback').hidden = true; clearTimeout(deb); $('lg-codeq').value = ''; $('lg-coderes').innerHTML = ''; $('lg-routine-alts').innerHTML = ''; $('lg-svc').value = 'AUTO'; document.querySelectorAll('[data-rt].on').forEach(b => b.classList.remove('on')); activeRt = null; auto.clear(); lgCard = ''; lastR = null; lastAP = null;
    $('lg-sugg').hidden = true; $('lg-triage').hidden = true; amending = null; $('lg-form-title').textContent = 'NEW ENTRY'; $('lg-add').textContent = 'Add to log'; $('lg-cancel').hidden = true; $('lg-amend-note').hidden = true; $('lg-add-board').hidden = false; };
  $('lg-cancel').onclick = clearForm;
  // v66: strips names, dates, MRN-like numbers, phone, email and ages over 89 from the log's free text, puts the cleaned
  // text back in the form and asks for one more tap so the provider sees exactly what will be saved.
  function privacyScrubForm(e) {
    const PG = window.PrivacyGuard; if (!PG) return false;
    const removed = [];
    for (const f of ['diagnosis', 'clinic', 'plan', 'charges']) {
      const r = PG.scrub(e[f] || '');
      if (r.changed) { e[f] = r.text; $('lg-' + f).value = r.text; r.removed.forEach(x => { if (removed.indexOf(x) < 0) removed.push(x); }); }
    }
    if (e.age) { const a = PG.safeAge(e.age); if (a !== e.age) { e.age = a; $('lg-age').value = a; if (removed.indexOf('age over 89') < 0) removed.push('age over 89'); } }
    if (!removed.length) return false;
    $('lg-err').hidden = false; $('lg-err').textContent = PG.notice(removed) + ' Check the entry, then tap again to save.';
    return true;
  }
  // Reverse transfer at save time: save the new entry to the Patient log, then open the Unit board to place it.
  $('lg-add-board').onclick = () => {
    if (amending) return;
    const e = {}; F.forEach(f => { e[f] = $('lg-' + f).value.trim(); }); e.card = lgCard;
    e.plan = SL.summarizePlan(e.plan || $('lg-apentry').value);
    if (privacyScrubForm(e)) return;
    const errs = SL.validateEntry(e).concat(E.privacyCheck([e.diagnosis, e.clinic, e.plan].join(' ')));
    $('lg-err').hidden = !errs.length; $('lg-err').innerHTML = errs.map(esc).join('<br>');
    if (errs.length) return;
    try { store.add(e); } catch (err) { $('lg-err').hidden = false; $('lg-err').textContent = err.message; return; }
    clearForm(); renderLog();
    handToBoard(SL.toBoardPatient(e), false, 'log');
  };
  $('lg-add').onclick = () => {
    const e = {}; F.forEach(f => { e[f] = $('lg-' + f).value.trim(); }); e.card = lgCard;
    e.plan = SL.summarizePlan(e.plan || $('lg-apentry').value);
    if (privacyScrubForm(e)) return;
    const errs = SL.validateEntry(e).concat(E.privacyCheck([e.diagnosis, e.clinic, e.plan].join(' ')));
    $('lg-err').hidden = !errs.length; $('lg-err').innerHTML = errs.map(esc).join('<br>');
    if (errs.length) return;
    try {
      if (amending) { const res = store.amend(amending.shift, amending.n, e); if (res === null) { $('lg-err').hidden = false; $('lg-err').textContent = 'No changes to amend.'; return; } }
      else store.add(e);
    } catch (err) { $('lg-err').hidden = false; $('lg-err').textContent = err.message; return; }
    clearForm(); renderLog(); // HPI + A&P are cleared, never persisted
  };
  // ---------- Add a patient to the Unit board and/or Patient log (clinician screen) and Patient log -> Unit board ----------
  // The board is another page, so the carried fields wait in this site's storage for 30 minutes and the board asks where to put them.
  /* v67: the board link keeps the unit board in use (?unit=large opens the Large unit, not the default board).
     The active ?unit= on this page wins; otherwise the board the phone last opened (stored by board.html: a preset name, no patient data). */
  function boardUrl() {
    let u = '';
    try { u = new URLSearchParams(location.search).get('unit') || ''; } catch (e) { u = ''; }
    if (!u) { try { u = localStorage.getItem(self.OBSites ? self.OBSites.ns('obonc.board.unit.v1') : 'obonc.board.unit.v1') || ''; } catch (e) { u = ''; } }
    u = String(u).toLowerCase().replace(/[^a-z0-9\-]/g, '');
    return 'board.html' + (u && u !== 'unit' ? '?unit=' + encodeURIComponent(u) : '');
  }
  self.OBBoardUrl = boardUrl;
  function handToBoard(info, alsoLog, from) {
    try { localStorage.setItem(self.OBSites ? self.OBSites.ns('obonc.handoff.v1') : 'obonc.handoff.v1', JSON.stringify({ from: from, alsoLog: !!alsoLog, info: info, ts: Date.now() })); } catch (err) { toast('Could not carry the patient over'); return; }
    location.href = boardUrl();
  }
  function clinicianPatient() {
    const text = $('hpi').value.trim(), ps = SL.parseSummary(text, E);
    return { text: text, ps: ps, info: SL.toBoardPatient({ initials: ps.initials, age: ps.age, gp: ps.gp, ga: ps.ga, diagnosis: lastRun.text === text ? lastRun.title : '', disposition: ps.disposition }) };
  }
  $('add-patient').onclick = () => {
    const c = clinicianPatient(), i = c.info;
    $('addpt-text').textContent = [i.initials, i.age && i.age + 'y', i.gp, i.ga, i.indication].filter(Boolean).join(' · ') || 'No details found in the HPI yet. You can fill them in on the next screen.';
    $('addpt-mask').hidden = false;
  };
  $('addpt-cancel').onclick = () => { $('addpt-mask').hidden = true; };
  $('addpt-board').onclick = () => { $('addpt-mask').hidden = true; handToBoard(clinicianPatient().info, false, 'clinician'); };
  $('addpt-both').onclick = () => { $('addpt-mask').hidden = true; handToBoard(clinicianPatient().info, true, 'clinician'); };
  $('addpt-log').onclick = () => {
    const c = clinicianPatient(); $('addpt-mask').hidden = true;
    go('log'); if (!store.getProfile()) return;
    clearForm(); $('lg-hpi').value = c.text; runTriage(true); $('lg-hpi').value = '';
    $('log-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  (function sitePicker() {
    const sel = $('programSite'); if (!sel || !self.OBSites) return;
    sel.innerHTML = self.OBSites.LIST.map(s => '<option value="' + esc(s.id) + '"' + (s.id === self.OBSites.currentId() ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
    sel.addEventListener('change', () => { self.OBSites.setCurrent(sel.value); location.reload(); });
  })();
  $('log-table').addEventListener('click', ev => {
    const am = ev.target.closest('[data-amend]');
    if (am) {
      const sh = store.current(); const r = sh.entries.find(x => x.n === +am.dataset.amend); if (!r || r.voided) return;
      clearForm(); F.forEach(f => { $('lg-' + f).value = r[f] || ''; }); lgCard = r.card || ''; amending = { shift: sh.id, n: r.n };
      $('lg-form-title').textContent = 'AMEND ENTRY #' + r.n; $('lg-add').textContent = 'Save amendment'; $('lg-cancel').hidden = false;
      $('lg-amend-note').hidden = false; $('lg-add-board').hidden = true; $('lg-amend-note').textContent = 'Amending entry #' + r.n + ' (logged ' + new Date(r.ts).toLocaleString() + '). Changes are saved in place with an amended timestamp and an audit trail of prior values.';
      $('log-form').scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    }
    const tb = ev.target.closest('[data-toboard]');
    if (tb) { const r = store.current().entries.find(x => x.n === +tb.dataset.toboard); if (r && !r.voided) handToBoard(SL.toBoardPatient(r), false, 'log'); return; }
    const b = ev.target.closest('[data-void]'); if (!b) return;
    if (confirm('Void entry #' + b.dataset.void + '? It will remain visible with a strikethrough.')) { store.void(store.current().id, +b.dataset.void); renderLog(); }
  });
  $('lg-export').onclick = () => exportShift(store.current().id);
  $('lg-purge').onclick = () => purgeShift(store.current().id, 'Purge');

  // ---------- Load shared log (file, #log= link, or combined board+log file / #bundle= link) ----------
  function loadStatus(msg) { const el = $('lg-load-status'); el.hidden = !msg; el.textContent = msg || ''; }
  function importLogData(data, source, askFirst) {
    const items = SL.logItemsFrom(data);
    if (!items) throw new Error('This file is not a shared patient log.');
    if (askFirst && !confirm('Load shared log from ' + source + '? ' + items.length + ' row' + (items.length === 1 ? '' : 's') + ' will be added to this shift. Rows already here are not changed.')) return null;
    const res = store.importEntries(items, null, source);
    const msg = 'Loaded ' + res.added + ' row' + (res.added === 1 ? '' : 's') + (res.skipped ? '; ' + res.skipped + ' already on this log (skipped)' : '') +
      (res.rejected.length ? '; not loaded: ' + res.rejected.join(' | ') : '') + '.';
    loadStatus(msg); return res;
  }
  $('lg-load').onclick = () => $('lg-load-file').click();
  $('lg-load-file').addEventListener('change', async ev => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      importLogData(data, 'file', false); renderLog();
      if (data && data.type === 'ob-oncall-bundle' && data.board && confirm('This file also has a unit board. Open the board to load it?')) location.href = 'board.html#board=' + SL.encodeHashJSON(data.board);
    } catch (err) { loadStatus('Could not load that file. ' + (err && err.message ? err.message : '')); }
  });
  $('lg-share-data').onclick = async () => {
    const sh = store.current(); const blob = new Blob([JSON.stringify(SL.logExportPayload(sh, store.getProfile()), null, 2)], { type: 'application/json' });
    const name = 'shift-log-' + (window.PrivacyGuard ? window.PrivacyGuard.tod(new Date()).replace(':', '') : 'export') + '.json'; // v66: no calendar date const file = new File([blob], name, { type: 'application/json' });
    const text = 'only use encrypted, hospital-approved email or Bluetooth functions like iPhone AirDrop\n\nData file for Load shared log in OB OnCall. For a readable copy, use Export PDF.';
    try { if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) { await navigator.share({ files: [file], title: 'SHIFT LOG DATA FILE', text }); return; } }
    catch (err) { if (err && err.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  function hashImport(live) {
    const m = location.hash.match(/^#(log|bundle)=(.+)$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search + '#log'); // data leaves the address bar before anything else runs
    if (live) route();
    let data;
    try { data = SL.decodeHashJSON(m[2]); } catch (err) { setTimeout(() => loadStatus('That link could not be read.'), 0); return; }
    setTimeout(() => {
      try {
        const res = importLogData(data, 'link', true); renderLog(); void res;
        if (data && data.type === 'ob-oncall-bundle' && data.board && confirm('This link also has a unit board. Open the board to load it?')) location.href = 'board.html#board=' + SL.encodeHashJSON(data.board);
      } catch (err) { loadStatus('Could not load that link. ' + (err && err.message ? err.message : '')); }
    }, 0);
  }
  hashImport(false);
  window.addEventListener('hashchange', () => hashImport(true));

  route(); // start page on a fresh open; a #section deep link opens that section

  // Service worker + 'new version' prompt (new SW skipWaiting + clients.claim -> controllerchange).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    const prompt = () => { $('sw-update').hidden = false; };
    $('sw-reload').onclick = () => location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) prompt(); });
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(reg => {
      reg.addEventListener('updatefound', () => { const nw = reg.installing; if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'activated' && hadController) prompt(); }); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      reg.update().catch(() => {});
    }).catch(() => {});
  }
  wireNoMatch();
})();
