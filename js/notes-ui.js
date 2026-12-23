/* Note templates + A&P composer UI (test build, 23 Dec 2026).
 * On-screen fill-in and A&P merge. Everything stays in memory on this page: nothing is saved to localStorage,
 * sessionStorage, IndexedDB, cookies or the URL, nothing is sent, and all typed text is cleared on close or pagehide.
 * Typed text passes through the privacy guard (names, dates, MRNs, phone numbers removed). */
(function () {
  'use strict';
  const NT = self.NoteTemplates, AP = self.APClinical, PG = self.PrivacyGuard, NS = self.NoteSamples;
  if (!NT) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = new Map(); // template id -> { key: value } (memory only)
  let drafted = null;      // last clean A&P drafted on this page: { text, referenceTitle, referenceHtml }
  let draftedPP = null;    // postpartum-specific draft for a postpartum board/log patient (used by postpartum progress notes)
  const noPrefill = new Set(); // template ids cleared with "Clear this template": board/log pre-fill is not re-applied to them
  let ctx = null;          // non-identifying clinical context (Unit board), memory only
  let sheet = null, current = null, filter = '', cat = '';
  let mode = 'fill';           // 'fill' = Fill-in templates, 'sample' = Sample templates (generic, never uses ctx or drafted)
  let sampleId = null;         // open sample
  const sampleEdits = new Map(); // sample id -> edited text (memory only)

  // Non-identifying clinical context keys accepted from the Unit board, Patient log and Clinician (in memory only).
  const CTX_KEYS = ['source', 'age', 'gp', 'ga', 'indication', 'status', 'notes', 'mode', 'ppd', 'next_step', 'hpi', 'diagnosis', 'disposition', 'plan',
    'exam', 'oxytocin', 'misoprostol', 'cook', 'epidural', 'epidural_time', 'nitrous', 'gbs', 'abx', 'delivery_route', 'delivery_time',
    'ebl', 'pph', 'rh', 'rhig', 'rubella', 'bp_plan', 'vte', 'infant', 'discharge_plan', 'magnesium', 'steroids', 'surveillance', 'issues', 'labs', 'unit_status'];
  function cleanCtx(c) {
    if (!c || typeof c !== 'object') return null;
    const out = {};
    for (const k of CTX_KEYS) { const v = c[k]; if (v == null) continue; let t = scrub(String(v)); if (FREE_TEXT.indexOf(k) >= 0) t = stripRooms(t); t = t.replace(/\s+/g, ' ').trim(); if (t) out[k] = t; }
    return Object.keys(out).some(k => k !== 'source') ? out : null;
  }

  // Privacy guard plus titled names ("Dr. Smith"), which the shared guard does not target.
  function scrub(v) {
    v = String(v == null ? '' : v); if (PG && v) { try { v = PG.scrub(v).text; } catch (_) {} }
    return v.replace(/\b(?:Dr|Doctor)\.?\s+[A-Z][A-Za-z'\-]+(?:\s+[A-Z][A-Za-z'\-]+)?/g, '[removed]');
  }
  // Typed room numbers in board/log free text ("room 240", "rm 12", "LDR 4", "Rm #3B") are dropped from the note context.
  const FREE_TEXT = ['indication', 'status', 'notes', 'next_step', 'hpi', 'diagnosis', 'issues', 'plan', 'disposition', 'unit_status'];
  function stripRooms(v) {
    return String(v).replace(/\b(?:room|rm|ldr|ldrp|l\s*&\s*d|l\s+and\s+d)\b\.?\s*[:#]?\s*(?:(?:\d[A-Z]|[A-Z]{1,3})\s*-\s*)?[A-Z]?\d{1,4}[A-Z]?\b/gi, '').replace(/\s+([,;.])/g, '$1').replace(/(^|[\s,;])[,;](?=[\s,;]|$)/g, '$1');
  }

  // ---------- drafted A&P hand-off (in memory only) ----------
  function setDraft(d) { draftedPP = null; drafted = d && d.text ? { text: d.text, referenceTitle: d.referenceTitle || '', referenceHtml: d.referenceHtml || '' } : null; updateDraftButtons(); }
  function updateDraftButtons() {
    document.querySelectorAll('[data-notes-draft-state]').forEach(el => { el.textContent = drafted ? 'A&P drafted: will be merged when you tap "Add / merge A&P".' : ''; el.hidden = !drafted; });
  }

  function ensureSheet() {
    if (sheet) return sheet;
    sheet = document.createElement('div');
    sheet.id = 'notes-sheet'; sheet.className = 'notes-sheet'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'notes-title');
    sheet.innerHTML = '<div class="notes-panel"><div class="notes-head"><button type="button" class="notes-back" id="notes-back" hidden>← Templates</button><h2 id="notes-title">Note templates</h2><button type="button" class="notes-close" id="notes-close" aria-label="Close note templates">✕</button></div><div class="notes-body" id="notes-body"></div></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', ev => { if (ev.target === sheet) close(); });
    sheet.querySelector('#notes-close').onclick = close;
    sheet.querySelector('#notes-back').onclick = () => { if (sampleId) mode = 'sample'; showList(); };
    sheet.addEventListener('input', onInput);
    sheet.addEventListener('change', onInput);
    sheet.addEventListener('click', onClick);
    return sheet;
  }
  function open() { ensureSheet(); sheet.hidden = false; document.body.classList.add('notes-open'); }
  function close() { if (!sheet) return; clearAll(); sheet.hidden = true; document.body.classList.remove('notes-open'); }
  function clearAll() {
    store.clear(); ctx = null; current = null; drafted = null; draftedPP = null; noPrefill.clear(); sampleEdits.clear(); sampleId = null; mode = 'fill';
    if (sheet) sheet.querySelectorAll('input, textarea, select').forEach(el => { if (el.tagName === 'SELECT') el.selectedIndex = 0; else el.value = ''; });
    if (sheet) sheet.querySelector('#notes-body').innerHTML = '';
  }

  // ---------- template list ----------
  function ctxLine() {
    if (!ctx) return '';
    const bits = [ctx.age && ctx.age + ' yo', ctx.gp, ctx.ga && 'GA ' + ctx.ga, ctx.ppd && 'PPD/POD ' + ctx.ppd, ctx.indication, ctx.status].filter(Boolean);
    const src = ctx.source === 'log' ? 'Patient log' : ctx.source === 'clinician' ? 'Clinician' : 'Unit board';
    const extra = ctxFieldsSummary();
    return bits.length || extra.length ? '<p class="notes-ctx">From the ' + src + ' (not saved): ' + esc(bits.concat(extra).join(' · ')) + '</p>' : '';
  }
  // Build a clean A&P from the Unit board context (non-identifying fields only), in memory.
  function ctxQuery(pp) {
    const route = pp && ctx.delivery_route ? ctx.delivery_route : '';
    return [ctx.age && ctx.age + ' yo', ctx.gp, ctx.ga && !pp ? 'at ' + ctx.ga : '', pp ? 'postpartum' + (ctx.ppd ? ' ' + ctx.ppd : '') : '', route, ctx.indication, ctx.diagnosis && ctx.diagnosis !== ctx.indication ? ctx.diagnosis : '', ctx.hpi, ctx.status, ctx.issues, ctx.notes].filter(Boolean).join(', ');
  }
  function buildCtxAP(pp) {
    const q = ctxQuery(pp);
    if (!q.trim()) return null;
    let r; try { r = self.TriageEngine.triage(scrub(q), self.CONTENT, self.CODE_TABLES, self.CODE_VALIDATION); } catch (_) { r = {}; }
    const hpi = [pp ? 'postpartum' + (ctx.ppd ? ' ' + ctx.ppd : '') : '', pp && ctx.delivery_route ? ctx.delivery_route : '', ctx.indication, ctx.diagnosis && ctx.diagnosis !== ctx.indication ? ctx.diagnosis : '', ctx.hpi, ctx.status, ctx.issues, ctx.notes].filter(Boolean).join(', ');
    const ap = AP.build(r, { age: ctx.age, gp: ctx.gp, ga: pp ? '' : ctx.ga, hpi, mode: pp ? 'postpartum' : (ctx.mode || '') }, null, self.CONTENT);
    return { text: ap.text, referenceTitle: ap.referenceTitle, referenceHtml: ap.reference && ap.reference.html ? ap.reference.html : '' };
  }
  // Build a clean A&P from the Unit board / Patient log / Clinician context (non-identifying fields only), in memory.
  function draftFromCtx() {
    draftedPP = null;
    if (!ctx || !AP || !self.TriageEngine || !self.CONTENT) return;
    const pp = /postpartum/i.test(ctx.mode || '') || !!ctx.ppd;
    const d = buildCtxAP(pp);
    if (d) drafted = d;
    if (pp) draftedPP = drafted;
  }
  function showList() {
    open(); current = null;
    sheet.querySelector('#notes-back').hidden = true;
    sheet.querySelector('#notes-title').textContent = 'Note templates';
    const q = filter.trim().toLowerCase();
    let h = modeToggle();
    if (mode === 'sample' && NS) { showSampleList(h); return; }
    h += '<p class="notes-banner">TEST BUILD · Provisional templates for review. Fill in on screen, merge an A&amp;P, then copy. Nothing is saved.</p>';
    h += ctxLine();
    h += '<p class="notes-draft" data-notes-draft-state hidden></p>';
    if (ctx && drafted) h += '<details class="notes-ctx-ap"><summary>A&amp;P drafted from this patient (merged with "Add / merge A&amp;P")</summary><pre class="notes-preview">' + esc(drafted.text) + '</pre></details>';
    h += '<input type="search" id="notes-q" class="notes-q" placeholder="Search templates (e.g. vacuum, postpartum, torsion)" value="' + esc(filter) + '" autocomplete="off" spellcheck="false" aria-label="Search note templates">';
    h += '<div class="notes-cats"><button type="button" data-notes-cat="" class="' + (!cat ? 'on' : '') + '">All</button>' + NT.categories.map(([id, name]) => '<button type="button" data-notes-cat="' + id + '" class="' + (cat === id ? 'on' : '') + '">' + esc(name) + '</button>').join('') + '</div>';
    let n = 0;
    for (const [cid, cname] of NT.categories) {
      if (cat && cat !== cid) continue;
      const its = NT.items.filter(t => t.cat === cid).filter(t => !q || (t.title + ' ' + t.aliases).toLowerCase().includes(q));
      if (!its.length) continue;
      h += '<div class="notes-grp">' + esc(cname) + ' (' + its.length + ')</div>';
      for (const t of its) { n++; h += '<button type="button" class="notes-item" data-notes-open="' + t.id + '">' + esc(t.title) + '</button>'; }
    }
    if (!n) h += '<p>No templates match.</p>';
    sheet.querySelector('#notes-body').innerHTML = h;
    updateDraftButtons();
  }

  // ---------- sample templates (generic filled examples; never read ctx, drafted, board, log or clinician data) ----------
  const SAMPLE_BANNER = () => '<p class="notes-banner notes-sample-banner" role="note"><b>' + esc(NS && NS.BANNER ? NS.BANNER : 'GENERIC SAMPLE — No patient data loaded. Verify and edit every clinical detail before signing in the chart.') + '</b></p>';
  function modeToggle() {
    if (!NS) return '';
    return '<div class="notes-modes" role="tablist" aria-label="Template type"><button type="button" role="tab" data-notes-mode="fill" aria-selected="' + (mode !== 'sample') + '" class="' + (mode !== 'sample' ? 'on' : '') + '">Fill-in templates</button>' +
      '<button type="button" role="tab" data-notes-mode="sample" aria-selected="' + (mode === 'sample') + '" class="' + (mode === 'sample' ? 'on' : '') + '">Sample templates</button></div>';
  }
  function showSampleList(h) {
    current = null; sampleId = null;
    sheet.querySelector('#notes-back').hidden = true;
    sheet.querySelector('#notes-title').textContent = 'Sample templates';
    const q = filter.trim().toLowerCase();
    h += SAMPLE_BANNER();
    h += '<p class="notes-sample-sub">Completely filled, generic examples of all ' + NS.items.length + ' templates, ready to copy and adjust. Nothing is saved.</p>';
    h += '<input type="search" id="notes-q" class="notes-q" placeholder="Search sample templates (e.g. vacuum, postpartum, torsion)" value="' + esc(filter) + '" autocomplete="off" spellcheck="false" aria-label="Search sample templates">';
    h += '<div class="notes-cats"><button type="button" data-notes-cat="" class="' + (!cat ? 'on' : '') + '">All</button>' + NT.categories.map(([id, name]) => '<button type="button" data-notes-cat="' + id + '" class="' + (cat === id ? 'on' : '') + '">' + esc(name) + '</button>').join('') + '</div>';
    let n = 0;
    for (const [cid, cname] of NT.categories) {
      if (cat && cat !== cid) continue;
      const its = NT.items.filter(t => t.cat === cid && NS.byId(t.id)).filter(t => !q || (t.title + ' ' + t.aliases).toLowerCase().includes(q));
      if (!its.length) continue;
      h += '<div class="notes-grp">' + esc(cname) + ' (' + its.length + ')</div>';
      for (const t of its) { n++; h += '<button type="button" class="notes-item notes-sample-item" data-notes-sample="' + t.id + '">' + esc(t.title) + '</button>'; }
    }
    if (!n) h += '<p>No sample templates match.</p>';
    sheet.querySelector('#notes-body').innerHTML = h;
  }
  function sampleText(id) { const s = NS && NS.byId(id); return sampleEdits.has(id) ? sampleEdits.get(id) : (s ? s.text : ''); }
  function showSample(id) {
    const t = NT.byId(id); if (!NS || !NS.byId(id) || !t) return;
    open(); current = null; sampleId = id; mode = 'sample';
    sheet.querySelector('#notes-back').hidden = false;
    sheet.querySelector('#notes-title').textContent = 'Sample: ' + t.title;
    let h = SAMPLE_BANNER();
    h += '<label class="notes-lab"><span>Sample note (edit here before copying)</span><textarea id="notes-sample-text" class="notes-sample-text" rows="22" spellcheck="false" autocomplete="off" aria-label="Sample note text">' + esc(sampleText(id)) + '</textarea></label>';
    h += '<div class="notes-actions"><button type="button" class="primary" data-notes-sample-copy>Copy sample</button><button type="button" data-notes-sample-reset>Reset sample</button></div>';
    h += '<div id="notes-fallback" hidden><p class="notes-warn">Copy not available here. Press and hold the text below, then Select All and Copy.</p><textarea id="notes-sel" rows="8" readonly></textarea></div>';
    h += '<p class="notes-status" id="notes-status" role="status"></p>';
    const body = sheet.querySelector('#notes-body'); body.innerHTML = h;
    sheet.querySelector('.notes-panel').scrollTop = 0;
  }

  // ---------- template editor ----------
  function key(ti, si) { return ti + ':' + si; }
  // Summary of extra populated context fields (for the context line).
  const CTX_LABELS = { exam: 'exam', oxytocin: 'oxytocin', epidural: 'epidural', gbs: 'GBS', delivery_route: 'delivery', ebl: 'EBL', rh: 'Rh', rubella: 'rubella', vte: 'VTE', issues: 'issues/meds', labs: 'labs', hpi: 'HPI', bp_plan: 'BP plan' };
  function ctxFieldsSummary() {
    if (!ctx) return [];
    return Object.keys(CTX_LABELS).filter(k => ctx[k]).map(k => CTX_LABELS[k] + ' ' + ctx[k]);
  }
  function gpText(v) { v = blank(v); const m = v.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/); return m ? 'G' + m[1] + 'P' + m[2] : v; }
  const blank = v => (v == null ? '' : String(v).trim());
  function gbsText(v) { v = blank(v).replace(/^GBS\s*/i, ''); if (!v) return ''; if (/^(pos|\+|positive)$/i.test(v)) return 'positive'; if (/^(neg|−|-|negative)$/i.test(v)) return 'negative'; if (/^unknown$/i.test(v)) return 'unknown'; return v; }
  function rhText(v) { v = blank(v); if (!v) return ''; if (/^(pos|\+|positive|rh\+|rh positive)$/i.test(v)) return 'Rh positive'; if (/^(neg|−|-|negative|rh−|rh-|rh negative)$/i.test(v)) return 'Rh negative'; return v; }
  function ynText(v) { v = blank(v); return /^yes$/i.test(v) ? 'yes' : /^no$/i.test(v) ? 'no' : v; }
  function routeText(v) { v = blank(v); if (/^(svd|nsvd|vaginal|spontaneous vaginal)/i.test(v)) return 'vaginal delivery'; if (/^(cs|c\/s|cesarean|c-section|ltcs|rcs|pcs)/i.test(v)) return 'cesarean delivery'; if (/^(vbac)/i.test(v)) return 'VBAC'; if (/^(vacuum|kiwi|forceps|ovd|oper)/i.test(v)) return 'operative vaginal delivery'; return v; }
  // Parse a board cervical exam "5/60/-1" or "5/60/-1, LOT" into [dilation, effacement, station, position].
  function examParts(v) {
    v = blank(v); if (!v) return ['', '', '', ''];
    const m = v.match(/^\s*(\d{1,2}(?:\.\d)?)\s*(?:cm)?\s*\/\s*(\d{1,3}%?|[a-z]+)?\s*\/?\s*([+-]?\d)?\s*(.*)$/i);
    if (!m) { const d = v.match(/^\s*(\d{1,2}(?:\.\d)?)\s*(?:cm)?\s*$/i); return d ? [d[1], '', '', ''] : [v, '', '', '']; }
    return [m[1] || '', (m[2] || '').replace('%', ''), m[3] || '', (m[4] || '').replace(/^[,\s]+/, '')];
  }
  function bpFrom(text) { const m = String(text || '').match(/\b(?:BP\s*)?(\d{2,3}\/\d{2,3})\b/i); return m ? m[1] : ''; }
  // Map populated context to one template blank: returns '' when nothing was entered (blank stays blank).
  // label: field label; si: 0-based index among the fill-in segments of that line; seg: {pick|blank}; t: template.
  function prefillSeg(label, si, seg, t) {
    if (!ctx) return '';
    const c = ctx, cat = t.cat, pp = /postpartum/i.test(c.mode || '') || !!c.ppd;
    const complaint = blank(c.indication) || blank(c.diagnosis) || blank(c.hpi);
    const hpiText = [c.hpi, c.indication && c.indication !== c.hpi ? c.indication : '', c.status, c.issues, c.notes].map(blank).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join('; ');
    const pickHas = o => seg.pick && seg.pick.some(x => x.toLowerCase() === o.toLowerCase());
    let v = '';
    if (label === 'Patient') v = si === 0 ? (c.age ? c.age.replace(/\s*(yo|y\/o)\s*$/i, '') : '') : si === 1 ? gpText(c.gp) : si === 2 ? blank(c.ga) : '';
    else if (label === 'Reason for admission') v = si === 0 ? complaint : '';
    else if (label === 'Chief complaint') v = complaint;
    else if (label === 'History of present illness') v = hpiText;
    else if (label === 'Indication') v = seg.pick ? '' : blank(c.indication);
    else if (label === 'Cervical exam') { const e = examParts(c.exam); v = cat === 'hp' ? (e[si] || '') : si === 0 ? e[0] : si === 1 ? e[1] : si === 2 ? e[2] : si === 3 ? e[3] : ''; }
    else if (label === 'Oxytocin') { const o = blank(c.oxytocin); v = seg.pick ? (/^(none|no|off|0)$/i.test(o) && pickHas('none') ? 'none' : o) : ''; }
    else if (label === 'Prenatal care') { if (si === 7) v = gbsText(c.gbs); else if (si === 1 && c.rh) v = rhText(c.rh); else if (si === 3 && c.rubella) v = blank(c.rubella); }
    else if (label === 'Vitals') { if (si === 0) v = bpFrom([c.hpi, c.notes, c.issues, c.status, c.indication].filter(Boolean).join(' ; ')); }
    else if (label === 'Anesthesia') { if (seg.pick && /^yes$/i.test(blank(c.epidural)) && pickHas('epidural')) v = 'epidural'; }
    else if (label === 'Postpartum day') { if (si === 0) v = blank(c.ppd); else if (si === 1 && c.delivery_route) v = ''; }
    else if (label === 'Days postpartum') { if (si === 0) v = blank(c.ppd); else if (si === 1 && seg.pick && c.delivery_route) { const r = routeText(c.delivery_route); v = r === 'vaginal delivery' ? 'vaginal' : r === 'cesarean delivery' ? 'cesarean' : ''; } }
    else if (label === 'VTE prophylaxis') v = blank(c.vte);
    else if (label === 'Rh status / RhIG') v = [c.rh ? rhText(c.rh) : '', c.rhig ? 'RhIG ' + ynText(c.rhig) : ''].filter(Boolean).join('; ');
    else if (label === 'RhIG') v = c.rhig ? ynText(c.rhig) : '';
    else if (label === 'Rubella immunity / MMR') { if (si === 0) v = blank(c.rubella); }
    else if (label === 'Anticipated discharge') v = blank(c.discharge_plan);
    else if (label === 'Labs') { if (si === 0 && c.labs && cat === 'progress') v = ''; }
    else if (label === 'Gestational age') { if (si === 0) v = blank(c.ga); }
    else if (label === 'QBL' || label === 'Estimated blood loss' || label === 'Preprocedure QBL (cumulative)' || label === 'QBL at placement') { if (si === 0 && c.ebl) v = String(c.ebl).replace(/\s*mL\s*$/i, ''); }
    else if (label === 'Pre-delivery diagnosis' || label === 'Preoperative diagnosis') v = blank(c.indication) || blank(c.diagnosis);
    else if (label === 'Fetal heart rate / monitoring' || label === 'Fetal heart rate / resuscitation') v = blank(c.surveillance) && si === 0 ? blank(c.surveillance) : '';
    else if (label === 'Prior cesarean(s)') { if (si === 0 && /\b(\d)\s*(?:prior\s*)?(?:c\/s|cs|cesareans?)\b/i.test(blank(c.indication) + ' ' + blank(c.notes))) v = ''; }
    if (v && seg.pick && !pickHas(v) && !(label === 'Oxytocin' && seg.pick.some(o => o === ''))) v = '';
    return v;
  }
  function inlineSeed() {
    if (!ctx || drafted || (current && noPrefill.has(current.id))) return '';
    const pp = /postpartum/i.test(ctx.mode || '') || !!ctx.ppd;
    return [ctx.age && ctx.age + ' yo', ctx.gp, ctx.ga && !pp ? 'at ' + ctx.ga : '', pp ? 'postpartum' + (ctx.ppd ? ' ' + ctx.ppd : '') : '', ctx.indication, ctx.diagnosis && ctx.diagnosis !== ctx.indication ? ctx.diagnosis : '', ctx.hpi, ctx.status, ctx.issues, ctx.notes].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
  }
  // Text placed into a note's A&P box: the template already prints "ASSESSMENT AND PLAN", so drop the draft's headings.
  function noteAP(text) {
    return String(text || '').replace(/^\s*ASSESSMENT AND PLAN\s*\n+/i, '').replace(/^\s*ASSESSMENT\s*:?\s*\n+/i, '').trim();
  }
  const isPPTemplate = t => !!t && /^NT-PN-PP/.test(t.id);
  const ctxPP = () => !!ctx && (/postpartum/i.test(ctx.mode || '') || !!ctx.ppd);
  // Drafted A&P appropriate for this template: a postpartum patient in a postpartum progress note gets a postpartum draft.
  function draftFor(t) {
    if (!drafted) return null;
    if (ctxPP() && isPPTemplate(t) && draftedPP) return draftedPP;
    return drafted;
  }
  function showTemplate(id) {
    const t = NT.byId(id); if (!t) return;
    open(); current = t;
    const vals = store.get(id) || {}; store.set(id, vals);
    // Auto-populate the A&P box from the drafted A&P unless the user cleared it (Clear A&P / Clear this template).
    { const d = draftFor(t); if (d && vals.ap == null && !noPrefill.has(id)) vals.ap = noteAP(d.text); }
    sheet.querySelector('#notes-back').hidden = false;
    sheet.querySelector('#notes-title').textContent = t.title;
    let h = '<p class="notes-banner">TEST BUILD · Provisional. Blanks stay blank until you fill them. Nothing is saved.</p>' + ctxLine();
    h += '<div class="notes-fields">';
    t.items.forEach((it, ti) => {
      if (it.t === 'h') { h += '<h3 class="notes-h">' + esc(it.text) + '</h3>'; return; }
      if (it.t === 'text') { if (ti === 0) h += '<p class="notes-doctitle">' + esc(it.text) + '</p>'; else if (it.text) h += '<p>' + esc(it.text) + '</p>'; return; }
      if (it.t === 'ap') {
        h += '<div class="notes-ap"><div class="notes-ap-btns"><button type="button" class="primary" data-notes-merge>Add / merge A&amp;P</button><button type="button" data-notes-apclear>Clear A&amp;P</button></div>' +
          '<p class="notes-draft" data-notes-draft-state hidden></p>' +
          '<details class="notes-inline" id="notes-inline"><summary>Or draft an A&amp;P here</summary><textarea id="notes-hpi" rows="2" placeholder="Short HPI, no identifiers (e.g. 32 yo G2P1 at 36w2d, BP 165/115, headache)" autocomplete="off" spellcheck="false">' + esc(inlineSeed()) + '</textarea><div class="notes-chips">' +
          TOPIC_CHIPS.map(c => '<button type="button" data-notes-chip="' + esc(c[1]) + '">' + esc(c[0]) + '</button>').join('') + '</div><button type="button" data-notes-build>Draft A&amp;P</button></details>' +
          '<label class="notes-lab">Assessment &amp; plan for this note<textarea data-notes-ap rows="8" spellcheck="false" autocomplete="off" placeholder="Tap Add / merge A&amp;P, draft one here, or type.">' + esc(vals.ap || '') + '</textarea></label>' +
          (draftFor(t) && draftFor(t).referenceHtml ? '<details class="notes-ref"><summary>Reference: ' + esc(draftFor(t).referenceTitle) + '</summary><div class="notes-ref-body">' + draftFor(t).referenceHtml + '</div></details>' : '') + '</div>';
        return;
      }
      let si = 0; const parts = [];
      it.segs.forEach(sg => {
        if (sg.s != null) { if (sg.s.trim()) parts.push('<span class="notes-fixed">' + esc(sg.s.trim()) + '</span>'); return; }
        const k = key(ti, si);
        let v = vals[k];
        if (v == null) v = noPrefill.has(t.id) ? '' : prefillSeg(it.label, si, sg, t);
        si++;
        if (sg.pick) parts.push('<select data-notes-k="' + k + '" aria-label="' + esc(it.label) + '"><option value="">—</option>' + sg.pick.map(o => '<option' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + (v && !sg.pick.includes(v) ? '<option selected>' + esc(v) + '</option>' : '') + '</select>');
        else parts.push('<input type="text" data-notes-k="' + k + '" value="' + esc(v || '') + '" placeholder="' + esc(sg.hint || '') + '" autocomplete="off" spellcheck="false" aria-label="' + esc(it.label) + '">');
      });
      const multi = it.segs.some(sg => sg.blank) && it.label.length > 40;
      h += '<label class="notes-lab' + (multi ? ' wide' : '') + '"><span>' + esc(it.label) + '</span><span class="notes-parts">' + parts.join(' ') + '</span></label>';
    });
    h += '</div>';
    h += '<h3 class="notes-h">PREVIEW</h3><pre class="notes-preview" id="notes-preview" tabindex="0"></pre>';
    h += addActionsHtml(t);
    h += '<div class="notes-actions"><button type="button" class="primary" data-notes-copy>Copy full note</button><button type="button" data-notes-reset>Clear this template</button></div>';
    h += '<div id="notes-fallback" hidden><p class="notes-warn">Copy not available here. Press and hold the text below, then Select All and Copy.</p><textarea id="notes-sel" rows="8" readonly></textarea></div>';
    h += '<p class="notes-status" id="notes-status" role="status"></p>';
    h += '<p class="notes-foot">' + esc(NT.FOOTER) + '</p>';
    const body = sheet.querySelector('#notes-body'); body.innerHTML = h;
    updateDraftButtons(); renderPreview();
    sheet.querySelector('.notes-panel').scrollTop = 0;
  }
  const TOPIC_CHIPS = [['Preeclampsia', 'preeclampsia BP 165/115 headache'], ['Term SROM', 'term SROM not in labor'], ['Induction', 'for induction of labor'], ['Active labor', 'active labor'], ['PPROM', 'PPROM'], ['Preterm labor', 'preterm labor contractions'], ['PPH', 'postpartum hemorrhage'], ['Postpartum vaginal', 'postpartum day 1 after vaginal delivery'], ['Postpartum cesarean', 'postpartum day 1 after cesarean']];

  function compose(t) {
    const vals = store.get(t.id) || {}; const out = [];
    t.items.forEach((it, ti) => {
      if (it.t === 'h') { if (out.length && out[out.length - 1] !== '') out.push(''); out.push(it.text); return; }
      if (it.t === 'text') { out.push(it.text); return; }
      // Every template already prints "## ASSESSMENT AND PLAN" above the slot, so drop the draft's own heading.
      if (it.t === 'ap') { const ap = noteAP(vals.ap || ''); out.push(ap || 'ASSESSMENT\n[ ]\n\nPLAN\n- [Plan: ___]'); return; }
      let si = 0; let s = it.label + ':';
      if (it.segs.length && !(it.segs[0].s != null && /^\s/.test(it.segs[0].s))) s += ' ';
      it.segs.forEach(sg => {
        if (sg.s != null) { s += sg.s; return; }
        const k = key(ti, si);
        let v = vals[k]; if (v == null) v = noPrefill.has(t.id) ? '' : prefillSeg(it.label, si, sg, t);
        si++;
        s += v ? v : (sg.pick ? '[' + sg.pick.join(' / ') + ']' : '[' + (sg.hint || ' ') + ']');
      });
      out.push(s);
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n\n' + NT.FOOTER;
  }
  function renderPreview() { if (!current) return; const p = sheet.querySelector('#notes-preview'); if (p) p.textContent = compose(current); }

  function onInput(ev) {
    const el = ev.target;
    if (el.id === 'notes-sample-text') { if (sampleId) sampleEdits.set(sampleId, el.value); return; }
    if (el.id === 'notes-q') { filter = el.value; const pos = el.selectionStart; showList(); const q = sheet.querySelector('#notes-q'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (_) {} } return; }
    if (!current) return;
    const vals = store.get(current.id) || {}; store.set(current.id, vals);
    if (el.dataset && el.dataset.notesK) {
      let v = el.value;
      if (el.tagName !== 'SELECT') { const s = scrub(v); if (s !== v) { el.value = s; status('Removed possible identifiers (names, dates, MRNs, phone numbers).'); } v = s; }
      vals[el.dataset.notesK] = v;
    } else if (el.hasAttribute && el.hasAttribute('data-notes-ap')) {
      const s = scrub(el.value); if (s !== el.value) el.value = s; vals.ap = s;
    } else if (el.id === 'notes-hpi') { const s = scrub(el.value); if (s !== el.value) el.value = s; return; }
    renderPreview();
  }
  function status(msg) { const s = sheet && sheet.querySelector('#notes-status'); if (s) s.textContent = msg || ''; }

  function copyText(t, doneMsg) {
    const done = doneMsg || 'Copied full note';
    const fallback = () => { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.className = 'copybuf'; document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} ta.remove(); return ok; };
    const manual = () => { const f = sheet.querySelector('#notes-fallback'); if (f) { f.hidden = false; const s = sheet.querySelector('#notes-sel'); s.value = t; s.focus(); s.select(); } status('Select and copy manually'); };
    if (fallback()) { status(done); return; }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(() => status(done), manual); else manual();
  }

  function mergeDraft() {
    const vals = store.get(current.id) || {}; store.set(current.id, vals);
    if (!draftFor(current)) { const d = sheet.querySelector('#notes-inline'); if (d) d.open = true; status('No A&P drafted yet. Draft one here or in Clinician, the Patient log, or the Unit board.'); return; }
    vals.ap = noteAP(draftFor(current).text); const ta = sheet.querySelector('[data-notes-ap]'); if (ta) ta.value = vals.ap;
    renderPreview(); status('A&P merged');
  }
  function buildInline(q) {
    q = scrub(q); if (!q) { status('Enter a short HPI first'); return; }
    const E = self.TriageEngine, C = self.CONTENT;
    if (!AP || !E || !C) { status('A&P builder not available'); return; }
    let r; try { r = E.triage(q, C, self.CODE_TABLES, self.CODE_VALIDATION); } catch (e) { r = {}; }
    const ap = AP.build(r, { hpi: q }, null, C);
    const ref = ap.reference;
    setDraft({ text: ap.text, referenceTitle: ap.referenceTitle, referenceHtml: ref && ref.html ? ref.html : '' });
    const vals = store.get(current.id) || {}; store.set(current.id, vals);
    vals.ap = ap.text; const ta = sheet.querySelector('[data-notes-ap]'); if (ta) ta.value = ap.text;
    renderPreview(); status('A&P drafted and merged');
  }


  // ---------- add a note built in the composer to the Unit board (unassigned) or the Patient log ----------
  // Only on an explicit tap. notes-ui itself stores nothing; the write goes to the existing board (IndexedDB) or log store.
  const addedTo = { board: new Set(), log: new Set() }; // template ids added during this page session (memory only)
  function fieldValues(t) {
    const vals = store.get(t.id) || {}; const out = [];
    t.items.forEach((it, ti) => {
      if (it.t !== 'f') return;
      let si = 0; const parts = [], segs = []; let any = false;
      it.segs.forEach(sg => {
        if (sg.s != null) { parts.push(sg.s); segs.push({ fixed: true, v: sg.s }); return; }
        const k = key(ti, si); let v = vals[k];
        if (v == null) v = noPrefill.has(t.id) ? '' : prefillSeg(it.label, si, sg, t);
        si++; v = v ? String(v).trim() : ''; if (v) any = true;
        parts.push(v); segs.push({ fixed: false, v });
      });
      out.push({ label: it.label, text: parts.join(' ').replace(/\s+/g, ' ').trim(), parts, segs, any });
    });
    return out;
  }
  function filledAfter(F, re) { // value typed right after a fixed label such as "blood type/Rh" or "GBS"
    for (const y of F) for (let i = 0; i < y.segs.length - 1; i++) if (y.segs[i].fixed && re.test(y.segs[i].v.replace(/^[\s,:;]+|[\s,:;]+$/g, '')) && !y.segs[i + 1].fixed && y.segs[i + 1].v) return y.segs[i + 1].v;
    return '';
  }
  function noteFacts(t) {
    const F = fieldValues(t); const f = {};
    const get = re => { const x = F.find(y => re.test(y.label) && y.text); return x ? x.text : ''; };
    const entered = re => { const x = F.find(y => re.test(y.label) && y.any); return x ? x.text : ''; };
    const pat = F.find(y => y.label === 'Patient');
    if (pat) {
      const pv = pat.segs.filter(x => !x.fixed).map(x => x.v);
      if (pv[0] && /^\d{1,2}$/.test(pv[0])) f.age = pv[0];
      const g = (pv[1] || '').match(/^\s*(?:G\s*)?(\d{1,2})\s*(?:\/|P|,)\s*(?:P\s*)?(\d{1,2})/i) || (pv[1] || '').match(/^\s*G\s*(\d{1,2})/i);
      if (g) f.gp = g[1] + '/' + (g[2] != null ? g[2] : '0');
      const ga = (pv[2] || '').match(/(\d{1,2})\s*(?:w|wk|wks|weeks?)\s*\+?\s*(\d)?/i) || (pv[2] || '').match(/^\s*(\d{1,2})\s*\+\s*(\d)/);
      if (ga && +ga[1] >= 4 && +ga[1] <= 44) f.ga = ga[1] + 'w' + (ga[2] || '0') + 'd';
      else if (pv[2] && /^\s*(\d{1,2})\s*$/.test(pv[2]) && +pv[2] >= 4) f.ga = pv[2].trim() + 'w0d';
    }
    if (ctx) { for (const k of ['age', 'gp', 'ga']) if (!f[k] && ctx[k]) f[k] = String(ctx[k]); if (ctx.ppd) f.ppd = String(ctx.ppd); }
    const ppd = F.find(y => /^(Postpartum day|Days postpartum)$/.test(y.label));
    if (ppd) { const v = ppd.segs.filter(x => !x.fixed)[0]; if (v && v.v) f.ppd = v.v; }
    if (/^NT-(PN-PP|OP-PPDC|DN-)/.test(t.id)) f.mode = 'postpartum';
    if (ctx && ctx.mode && /postpartum/i.test(ctx.mode)) f.mode = 'postpartum';
    let ind = get(/^(Reason for admission|Indication|Pre-delivery diagnosis|Preoperative diagnosis|Chief complaint)$/).replace(/[;:,]\s*(indication:)?\s*$/i, '').trim();
    if (/^induction of labor; indication:$/i.test(ind) || /^scheduled cesarean; indication:$/i.test(ind)) ind = ind.replace(/; indication:$/i, '');
    if (!ind) ind = entered(/^History of present illness$/);
    if (!ind && ctx && ctx.indication) ind = String(ctx.indication);
    if (ind) f.indication = ind;
    const hpi = entered(/^History of present illness$/); if (hpi) f.hpi = hpi;
    const cxParts = [];
    for (const y of F) if (/^Cervical exam$/.test(y.label) && y.any) {
      // rebuild from filled values only, keeping the label that follows each value (cm, %, station)
      const pieces = [];
      y.segs.forEach((x, i) => {
        if (x.fixed || !x.v) return;
        const nx = y.segs[i + 1];
        let lab = nx && nx.fixed ? nx.v.replace(/^[\s,/]+/, '').replace(/[\s,/]+$/, '').split(/\s{2,}|,/)[0].trim() : '';
        if (/^(at|position)$/i.test(lab)) lab = '';
        pieces.push(x.v + (lab && !x.v.toLowerCase().endsWith(lab.toLowerCase()) ? ' ' + lab : ''));
      });
      if (pieces.length) cxParts.push(pieces.join(', '));
    }
    const st = [];
    if (f.mode === 'postpartum') {
      const route = /^NT-PN-PPCS$/.test(t.id) ? 'cesarean' : /^NT-PN-PPVD$/.test(t.id) ? 'vaginal delivery' : '';
      if (ctx && ctx.status) st.push(String(ctx.status)); else if (route) st.push('Postpartum after ' + route);
      if (f.ppd) st.push('PPD ' + f.ppd);
    }
    if (cxParts.length) st.push('Cervix ' + cxParts[0]);
    const bp = filledAfter(F, /^BP$/i); if (bp) st.push('BP ' + bp);
    const gbs = filledAfter(F, /^GBS$/i); if (gbs) { st.push('GBS ' + gbs); if (/pos|\+/i.test(gbs) && !/neg/i.test(gbs)) f.gbs = 'pos'; else if (/neg|\u2212|-/i.test(gbs)) f.gbs = 'neg'; }
    const rh = filledAfter(F, /blood type\s*\/\s*Rh$/i) || entered(/^Rh status \/ RhIG$/); if (rh) st.push('Rh ' + rh);
    const rub = filledAfter(F, /^rubella$/i) || entered(/^Rubella immunity \/ MMR$/); if (rub) st.push('Rubella ' + rub.replace(/\s*Tdap:.*$/i, ''));
    if (st.length) f.status = st.join('; ');
    const ap = noteAP((store.get(t.id) || {}).ap || '');
    if (ap) { const L = ap.split('\n').map(x => x.trim()).filter(x => x && !/^(ASSESSMENT|PLAN)\b:?$/i.test(x)); f.apSummary = L.slice(0, 3).join(' ').slice(0, 200); }
    for (const k of Object.keys(f)) if (typeof f[k] === 'string') f[k] = stripRooms(scrub(f[k])).replace(/\s+/g, ' ').trim();
    return f;
  }
  function boardSiteKey() {
    let u = ''; try { u = localStorage.getItem(self.OBSites && self.OBSites.ns ? self.OBSites.ns('obonc.board.unit.v1') : 'obonc.board.unit.v1') || ''; } catch (_) {}
    if (!/^[a-z]+$/.test(u)) u = 'unit';
    return (self.OBSites && self.OBSites.ns ? self.OBSites.ns('ldb.v2.' + u) : 'ldb.v2.' + u);
  }
  function idbBoard(mode, fn) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('obhg-ld-board', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('boards')) req.result.createObjectStore('boards'); };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => { const db = req.result; const tx = db.transaction('boards', mode); const st = tx.objectStore('boards'); const r = fn(st); tx.oncomplete = () => { db.close(); resolve(r && r.result); }; tx.onerror = () => { db.close(); reject(tx.error); }; };
    });
  }
  async function addNoteToBoard(t, initials) {
    const f = noteFacts(t);
    const p = { initials, gp: f.gp || '', ga: f.mode === 'postpartum' ? '' : (f.ga || ''), provider: 'hospitalist', clinic: '', indication: f.indication || f.hpi || '', mode: f.mode || 'labor', next_step: '', next_due: null, status: f.status || '', updated: new Date().toISOString(), fields: {} };
    if (f.age) p.age = f.age;
    if (f.ppd) p.fields.ppd = { value: f.ppd, updated: p.updated };
    if (f.gbs) p.fields.gbs = { value: f.gbs, updated: p.updated };
    if (window.LDBoardAPI && window.LDBoardAPI.addUnassigned) return window.LDBoardAPI.addUnassigned(p);
    const k = boardSiteKey();
    const st = (await idbBoard('readonly', s => s.get(k))) || { site: 'unit', schema: 2, savedAt: null, example: false, asOf: null, patients: {}, unassigned: [], discharged: [] };
    st.unassigned = st.unassigned || [];
    const dup = st.unassigned.some(u => String(u.initials || '').toUpperCase() === initials) || Object.values(st.patients || {}).some(u => u && String(u.initials || '').toUpperCase() === initials);
    if (dup) return { dup: true };
    st.unassigned.push(p); st.savedAt = p.updated;
    await idbBoard('readwrite', s => s.put(st, k));
    return { ok: true };
  }
  function addNoteToLog(t, initials) {
    const SL = self.ShiftLog; if (!SL || !SL.Store) throw new Error('Patient log not available');
    const f = noteFacts(t); const st = SL.Store();
    const cur = st.current();
    if ((cur.entries || []).some(e => !e.voided && String(e.initials || '').toUpperCase() === initials)) return { dup: true };
    const dx = (f.indication || f.hpi || f.apSummary || t.title).slice(0, 120);
    const disp = f.mode === 'postpartum' ? 'Admitted postpartum' : 'Admitted L&D';
    st.add({ initials, age: f.age || '', ga: f.ga || '', gp: f.gp || '', clinic: '', diagnosis: dx, disposition: disp, plan: [f.status, f.apSummary].filter(Boolean).join(' | ').slice(0, 200), icd: '', cpt: '', charges: '', card: '' });
    return { ok: true };
  }
  function addActionsHtml(t) {
    const fromBoard = !!ctx && ctx.source === 'board';
    let h = '<div class="notes-add" data-notes-add><span class="notes-add-lab">Add this patient to:</span>';
    if (fromBoard) h += '<button type="button" disabled class="notes-added">On Unit Board</button>';
    else h += addedTo.board.has(t.id) ? '<button type="button" disabled class="notes-added">\u2713 Added to Unit Board</button>' : '<button type="button" data-notes-add-board>+ Unit Board</button>';
    h += addedTo.log.has(t.id) ? '<button type="button" disabled class="notes-added">\u2713 Added to Patient Log</button>' : '<button type="button" data-notes-add-log>+ Patient Log</button>';
    h += '<span class="notes-add-form" id="notes-add-form" hidden></span></div>';
    return h;
  }
  function askInitials(kind) {
    const box = sheet.querySelector('#notes-add-form'); if (!box) return;
    box.hidden = false;
    box.innerHTML = '<label>Initials for the ' + (kind === 'board' ? 'Unit board' : 'Patient log') + ' <input type="text" id="notes-add-init" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. JS"></label> <button type="button" class="primary" data-notes-add-confirm="' + kind + '">Add</button> <button type="button" data-notes-add-cancel>Cancel</button>';
    const i = box.querySelector('#notes-add-init'); if (i) i.focus();
  }
  async function confirmAdd(kind) {
    const t = current; if (!t) return;
    const i = sheet.querySelector('#notes-add-init'); const init = String(i ? i.value : '').trim().toUpperCase();
    if (!/^[A-Z]{2,4}\d{0,2}$/.test(init)) { status('Enter initials only: 2-4 letters (optional 1-2 digit suffix).'); return; }
    try {
      const r = kind === 'board' ? await addNoteToBoard(t, init) : addNoteToLog(t, init);
      if (r && r.dup) { status(init + ' is already on the ' + (kind === 'board' ? 'Unit board' : 'Patient log') + '; not added again.'); return; }
      addedTo[kind].add(t.id);
      showTemplate(t.id);
      status(kind === 'board' ? '\u2713 Added to Unit Board (unassigned). Open the Unit board to assign a room.' : '\u2713 Added to Patient Log');
    } catch (e) { status('Could not add: ' + (e && e.message ? e.message : e)); }
  }

  function onClick(ev) {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.notesMode) { mode = b.dataset.notesMode === 'sample' && NS ? 'sample' : 'fill'; filter = ''; cat = ''; showList(); return; }
    if (b.dataset.notesSample) { showSample(b.dataset.notesSample); return; }
    if (b.hasAttribute('data-notes-sample-copy')) { const ta = sheet.querySelector('#notes-sample-text'); copyText(ta ? ta.value : sampleText(sampleId), 'Copied sample'); return; }
    if (b.hasAttribute('data-notes-sample-reset')) { sampleEdits.delete(sampleId); showSample(sampleId); status('Sample reset'); return; }
    if (b.hasAttribute('data-notes-add-board')) { askInitials('board'); return; }
    if (b.hasAttribute('data-notes-add-log')) { askInitials('log'); return; }
    if (b.dataset.notesAddConfirm) { confirmAdd(b.dataset.notesAddConfirm); return; }
    if (b.hasAttribute('data-notes-add-cancel')) { const x = sheet.querySelector('#notes-add-form'); if (x) { x.hidden = true; x.innerHTML = ''; } return; }
    if (b.dataset.notesOpen) { showTemplate(b.dataset.notesOpen); return; }
    if (b.dataset.notesCat != null) { cat = b.dataset.notesCat; showList(); return; }
    if (!current) return;
    if (b.hasAttribute('data-notes-merge')) { mergeDraft(); return; }
    if (b.hasAttribute('data-notes-apclear')) { const vals = store.get(current.id) || {}; vals.ap = ''; const ta = sheet.querySelector('[data-notes-ap]'); if (ta) ta.value = ''; renderPreview(); return; }
    if (b.dataset.notesChip) { const ta = sheet.querySelector('#notes-hpi'); const base = ctx ? [ctx.age && ctx.age + ' yo', ctx.gp, ctx.ga && 'at ' + ctx.ga].filter(Boolean).join(' ') + ' ' : ''; if (ta && !ta.value.trim()) ta.value = (base + b.dataset.notesChip).trim(); buildInline(ta ? ta.value : b.dataset.notesChip); return; }
    if (b.hasAttribute('data-notes-build')) { const ta = sheet.querySelector('#notes-hpi'); buildInline(ta ? ta.value : ''); return; }
    if (b.hasAttribute('data-notes-copy')) { copyText(compose(current)); return; }
    if (b.hasAttribute('data-notes-reset')) { store.delete(current.id); noPrefill.add(current.id); showTemplate(current.id); status('Template cleared'); return; }
  }

  // Buttons anywhere on the page: data-notes-launch opens the list; data-notes-use opens the list keeping the drafted A&P.
  document.addEventListener('click', ev => {
    const l = ev.target.closest('[data-notes-launch]'); if (l) { ev.preventDefault(); if (l.dataset.notesKeepCtx !== '1') { ctx = null; drafted = null; draftedPP = null; noPrefill.clear(); } mode = 'fill'; sampleId = null; showList(); return; }
  });
  window.addEventListener('pagehide', () => { drafted = null; draftedPP = null; close(); });

  self.NotesUI = {
    openList: (context) => { mode = 'fill'; sampleId = null; ctx = cleanCtx(context); noPrefill.clear(); if (!ctx) drafted = null; filter = ''; if (ctx) draftFromCtx(); showList(); },
    openTemplate: (id, context) => { mode = 'fill'; sampleId = null; ctx = cleanCtx(context); noPrefill.clear(); if (!ctx) drafted = null; showTemplate(id); },
    _ctx: () => ctx,
    setDraft, getDraft: () => drafted, close,
    _compose: id => compose(NT.byId(id)), _store: store
  };
})();
