/* v70 (18 Dec 2026): Shift-End Handoff Summary on the Unit board. App mechanics only; no clinical content.
 * Loaded after js/ld-board.js. Reads the board through window.OBBoard (a small read/save bridge added there).
 * On-screen checkout view, Copy text, 1-page Print / Save as PDF, and QR handoff (the existing board-share QR flow).
 * Every free-text value shown, copied, printed or shared is scrubbed with js/privacy-guard.js (initials only, no other identifiers).
 * Per-room "Sign-out / If-Then" notes are saved on the room's patient record as handoffNote, so they travel with the board in QR, links and files. */
(function () {
  'use strict';
  const B = self.OBBoard;
  if (!B) return;
  const PG = self.PrivacyGuard || null;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOTE_MAX = 240;
  const GROUPS = [
    ['ld', 'L&D'],
    ['triage', 'Triage / OBED'],
    ['ap', 'Antepartum'],
    ['pp', 'Postpartum'],
    ['un', 'Unassigned (no room)']
  ];
  let lastFocus = null;

  // Scrub free text on every read, so even text saved before the guard existed cannot reach the handoff.
  function clean(v) {
    let s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    if (PG && s) s = PG.scrub(s).text;
    return s;
  }
  const fv = (p, id) => B.fget(p, id).value || '';
  function blob(p) {
    return [p.indication, p.status, p.notes, p.next_step, fv(p, 'issues'), fv(p, 'labs')].map(x => String(x || '')).join(' | ');
  }
  function isTriage(e) {
    const u = e.unit;
    if (u && /triage|obed/i.test([u.name, u.code, u.tab, u.id].join(' '))) return true;
    return /^\s*(?:triage|obed)\b/i.test(String(e.p.indication || '')) || /\b(?:in|to|from)\s+(?:triage|obed)\b/i.test(blob(e.p));
  }
  function groupOf(e) {
    if (!e.key) return 'un';
    if (isTriage(e)) return 'triage';
    const u = e.unit;
    const mode = e.p.mode || B.defaultMode(u);
    if (mode === 'postpartum') return 'pp';
    if (mode === 'antepartum') return 'ap';
    if (u && u.kind === 'pp') return 'pp';
    if (u && u.kind === 'ap') return 'ap';
    return 'ld';
  }
  function offWord(v) { return /^(?:no|off|out|none|stopped|d\/?c(?:'?d)?)$/i.test(String(v || '').trim()); }

  /* Watch items from the board fields (flag only; the laborist and the house cards decide care). */
  function watchItems(p) {
    const t = blob(p);
    const out = [];
    const mag = fv(p, 'magnesium');
    if ((mag && !offWord(mag)) || (/\bmag(?:nesium)?\b/i.test(t) && !/\b(?:off|stop(?:ped)?)\s+mag|\bmag(?:nesium)?\s+(?:off|stopped|d\/?c)/i.test(t))) out.push({ k: 'mag', label: 'Magnesium', pri: 1 });
    if (/\bsevere[- ]range\b|\bsevere\s+(?:htn|hypertension|bp|preeclampsia|pre-?e)|severe\s+features|preeclampsia\s+with\s+severe\b|\b1[6-9]\d\s*\/\s*\d{2,3}|\b\d{2,3}\s*\/\s*1[1-9]\d/i.test(t)) out.push({ k: 'shtn', label: 'Severe HTN', pri: 1 });
    else if (/\bhtn\b|\bhypertension\b|\bpre-?e(?:clampsia)?\b|\bghtn\b|\bchtn\b|\bhdp\b|\bhellp\b/i.test(t)) out.push({ k: 'htn', label: 'HTN', pri: 2 });
    const pph = fv(p, 'pph');
    const pphText = /\bpph\b|\bhemorrhag/i.test(t) && !/\b(?:no|without|not)\s+(?:\w+\s+)?(?:pph|hemorrhag\w*)/i.test(t);
    if ((pph && !offWord(pph)) || pphText) out.push({ k: 'pph', label: 'PPH', pri: 1 });
    const oxy = fv(p, 'oxytocin');
    if ((oxy && !offWord(oxy)) || /\bpit(?:ocin)?\b|\boxytocin\b|\binduction\b|\biol\b|\binduced\b/i.test(t)) out.push({ k: 'pit', label: /\binduction\b|\biol\b|\binduced\b/i.test(t) && !(oxy && !offWord(oxy)) ? 'Induction' : 'Pitocin / induction', pri: 3 });
    const cook = fv(p, 'cook');
    if (cook === 'in' || (/\bcook\b/i.test(t) && !/\bcook\s+out\b/i.test(t))) out.push({ k: 'cook', label: 'Cook balloon', pri: 3 });
    if (fv(p, 'gbs') === 'pos' || /\bgbs\s*(?:\+|pos)/i.test(t)) out.push({ k: 'gbs', label: 'GBS+', pri: 4 });
    const route = fv(p, 'delivery_route');
    const ppd = fv(p, 'ppd');
    // Delivered by cesarean (route CS), or post-op / POD wording. A history of a prior cesarean (TOLAC, VBAC, "prior C/S x1") is not post-op.
    const csText = /\bpost-?op\b|\bPOD\s*#?\s*\d|\bpost-?(?:cesarean|c-?section)\b|\bs\/p\s*(?:primary\s+|repeat\s+)?(?:cesarean|c-?section|c\/s|cs)\b|\b(?:repeat|primary)\s+(?:cesarean|c-?section|c\/s)\b|\bcesarean\s+(?:done|delivered|delivery)\b/i.test(t + ' ' + ppd);
    if (/^cs$/i.test(route) || csText) out.push({ k: 'cs', label: 'Post-cesarean / post-op', pri: 4 });
    const st = fv(p, 'unit_status');
    if (st === 'watch' || /\bunstable\b|\bwatch(?:er| closely)?\b|\burgent\b/i.test(String(p.status || ''))) out.push({ k: 'watch', label: 'Watch closely', pri: 2 });
    if (/\btolac\b/i.test(t)) out.push({ k: 'tolac', label: 'TOLAC', pri: 2 });
    return out;
  }

  function entries() {
    const out = [];
    for (const u of B.layout()) for (const k of B.unitKeys(u)) {
      const p = B.patientAt(k);
      if (p) out.push({ key: k, p: p, unit: u });
    }
    (B.state().unassigned || []).forEach((p, i) => { if (p) out.push({ key: '', p: p, unit: null, unIdx: i }); });
    return out.map(e => Object.assign(e, { group: groupOf(e), watch: watchItems(e.p) }));
  }
  function roomText(e) {
    if (!e.key) return 'No room';
    return B.roomLabel(e.key, B.layout().length > 1);
  }
  function stageText(e) {
    const p = e.p;
    const ppd = fv(p, 'ppd');
    const mode = p.mode || B.defaultMode(e.unit);
    if (mode === 'postpartum' && ppd) return clean(ppd);
    return clean(p.ga || ppd || '');
  }
  function detailBits(e) {
    const p = e.p;
    const gbs = fv(p, 'gbs');
    const bits = [];
    const who = [p.age ? B.safeAge(p.age) + 'y' : '', p.gp ? 'G/P ' + clean(p.gp) : '', stageText(e)].filter(Boolean).join(' · ');
    if (who) bits.push(who);
    if (gbs) bits.push(gbs === 'pos' ? 'GBS+' : gbs === 'neg' ? 'GBS−' : 'GBS unknown');
    const st = fv(p, 'unit_status');
    if (st) bits.push(B.optionLabel('unit_status', st));
    const route = fv(p, 'delivery_route');
    if (route) bits.push(route);
    return bits;
  }
  // Compact: indication, the card's field summary (exam, oxytocin, delivery...), and the plan. The board's separate
  // status sentence usually repeats the indication, so it is shown only when nothing else is recorded.
  function statusBits(e) {
    const p = e.p;
    const sum = clean(B.fieldSummary(p));
    const ind = clean(p.indication);
    const main = [ind, sum].filter(Boolean);
    if (!main.length && p.status) main.push(clean(p.status));
    if (p.next_step) main.push('Plan: ' + clean(p.next_step));
    return main;
  }
  function noteOf(e) { return clean(e.p.handoffNote || ''); }
  function heading() {
    const st = B.state();
    const t = B.fmtTime(new Date().toISOString());
    return {
      title: 'Shift-End Handoff Summary',
      board: B.boardTitle().replace(/\s*·\s*Unit board$/, ''),
      when: (st.example ? 'EXAMPLE DATA · ' : '') + (t ? t + ' CT' : ''),
      year: String(new Date().getFullYear())
    };
  }
  function watchList(list) {
    return list.filter(e => e.watch.length).sort((a, b) => Math.min(...a.watch.map(w => w.pri)) - Math.min(...b.watch.map(w => w.pri)));
  }

  // ---------- on-screen view ----------
  function rowHtml(e) {
    const idAttr = e.key ? 'data-key="' + esc(e.key) + '"' : 'data-un="' + e.unIdx + '"';
    const chips = e.watch.map(w => '<span class="ho-chip pri' + w.pri + '">' + esc(w.label) + '</span>').join('');
    const det = detailBits(e), sb = statusBits(e);
    return '<article class="ho-row' + (e.watch.some(w => w.pri === 1) ? ' ho-urgent' : '') + '" ' + idAttr + '>' +
      '<div class="ho-line1"><span class="ho-room">' + esc(roomText(e)) + '</span><span class="ho-init">' + esc(e.p.initials || '—') + '</span>' +
      (det.length ? '<span class="ho-det">' + esc(det.join(' · ')) + '</span>' : '') + '</div>' +
      (sb.length ? '<div class="ho-line2">' + esc(sb.join(' · ')) + '</div>' : '') +
      (chips ? '<div class="ho-chips">' + chips + '</div>' : '') +
      '<label class="ho-note"><span>Sign-out / If-Then</span>' +
      '<input type="text" class="ho-note-in" maxlength="' + NOTE_MAX + '" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" ' +
      'placeholder="e.g. Recheck BP 21:00; if severe, call" aria-label="Sign-out or If-Then note for ' + esc(roomText(e) + ' ' + (e.p.initials || '')) + '" value="' + esc(noteOf(e)) + '"></label>' +
      '<p class="ho-note-msg" role="status" hidden></p></article>';
  }
  function renderView() {
    const body = $('handoffBody');
    if (!body) return;
    const list = entries();
    const h = heading();
    let html = '<p class="ho-meta">' + esc(h.board) + ' · ' + esc(h.when) + ' · ' + list.length + ' patient' + (list.length === 1 ? '' : 's') + '</p>';
    const wl = watchList(list);
    html += '<section class="ho-watch" aria-labelledby="hoWatchH"><h3 id="hoWatchH">Watch list <span class="count">' + wl.length + '</span></h3>';
    if (!wl.length) html += '<p class="ho-none">No active watch items on the board.</p>';
    else html += '<ul class="ho-watch-list">' + wl.map(e => '<li><span class="ho-w-who"><b>' + esc(roomText(e)) + '</b> ' + esc(e.p.initials || '—') + '</span><span class="ho-chips">' +
      e.watch.map(w => '<span class="ho-chip pri' + w.pri + '">' + esc(w.label) + '</span>').join('') + '</span></li>').join('') + '</ul>';
    html += '</section>';
    if (!list.length) html += '<p class="ho-none ho-empty">No patients on the board.</p>';
    for (const [g, label] of GROUPS) {
      const rows = list.filter(e => e.group === g);
      if (!rows.length) continue;
      html += '<section class="ho-group" data-group="' + g + '"><h3>' + label + ' <span class="count">' + rows.length + '</span></h3>' + rows.map(rowHtml).join('') + '</section>';
    }
    html += '<p class="ho-foot">Initials only. No names, MRNs, DOBs or dates. Not the medical record.</p>';
    body.innerHTML = html;
    body.querySelectorAll('.ho-note-in').forEach(inp => {
      inp.addEventListener('change', () => saveNote(inp));
      inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });
    });
  }
  function targetOf(inp) {
    const row = inp.closest('.ho-row');
    if (!row) return null;
    if (row.hasAttribute('data-key')) return B.patientAt(row.getAttribute('data-key')) || null;
    const i = +row.getAttribute('data-un');
    return (B.state().unassigned || [])[i] || null;
  }
  function saveNote(inp) {
    const p = targetOf(inp);
    if (!p) return;
    const raw = String(inp.value || '').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
    let text = raw, msg = '';
    if (PG && raw) { const r = PG.scrub(raw); text = r.text; if (r.changed) msg = PG.notice(r.removed, 'the sign-out note'); }
    if ((p.handoffNote || '') !== text) { p.handoffNote = text; B.saveState(); }
    inp.value = text;
    const m = inp.closest('.ho-row').querySelector('.ho-note-msg');
    if (m) { m.textContent = msg; m.hidden = !msg; }
    refreshWatchOnly();
  }
  // Re-draw the watch list after a note changes (a note can mention e.g. magnesium) without disturbing the inputs.
  function refreshWatchOnly() {
    const sec = document.querySelector('#handoffBody .ho-watch');
    if (!sec) return;
    const list = entries(), wl = watchList(list);
    sec.innerHTML = '<h3 id="hoWatchH">Watch list <span class="count">' + wl.length + '</span></h3>' + (!wl.length ? '<p class="ho-none">No active watch items on the board.</p>' :
      '<ul class="ho-watch-list">' + wl.map(e => '<li><span class="ho-w-who"><b>' + esc(roomText(e)) + '</b> ' + esc(e.p.initials || '—') + '</span><span class="ho-chips">' +
        e.watch.map(w => '<span class="ho-chip pri' + w.pri + '">' + esc(w.label) + '</span>').join('') + '</span></li>').join('') + '</ul>');
  }

  // ---------- plain text (Copy) ----------
  function handoffText() {
    const list = entries(), h = heading();
    const out = ['SHIFT-END HANDOFF SUMMARY - ' + B.plain(h.board).toUpperCase(), B.plain(h.when) + ' - ' + list.length + ' patient' + (list.length === 1 ? '' : 's'), ''];
    const wl = watchList(list);
    out.push('WATCH LIST (' + wl.length + ')');
    if (!wl.length) out.push('  None.');
    for (const e of wl) out.push('  ' + B.plain(roomText(e) + ' ' + (e.p.initials || '-')) + ': ' + e.watch.map(w => w.label).join(', '));
    out.push('');
    for (const [g, label] of GROUPS) {
      const rows = list.filter(e => e.group === g);
      if (!rows.length) continue;
      out.push(B.plain(label.replace(/&amp;/g, '&')).toUpperCase() + ' (' + rows.length + ')');
      for (const e of rows) {
        out.push('  ' + B.plain([roomText(e), e.p.initials || '-', detailBits(e).join(', ')].filter(Boolean).join(' - ')));
        const sb = statusBits(e);
        if (sb.length) out.push('    ' + B.plain(sb.join(' | ')));
        if (e.watch.length) out.push('    Watch: ' + e.watch.map(w => w.label).join(', '));
        const n = noteOf(e);
        if (n) out.push('    Sign-out / If-Then: ' + B.plain(n));
      }
      out.push('');
    }
    out.push('Initials only. Not the medical record. Destroy after checkout.');
    let text = out.join('\n');
    if (PG) text = PG.scrub(text).text;
    return text;
  }
  async function copyHandoff() {
    // Save any note still being typed.
    const act = document.activeElement;
    if (act && act.classList && act.classList.contains('ho-note-in')) saveNote(act);
    const text = handoffText();
    const btn = $('handoffCopy');
    let ok = false;
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    if (btn) { btn.textContent = ok ? 'Copied ✓' : 'Copy failed'; btn.classList.toggle('done', ok); setTimeout(() => { btn.textContent = 'Copy text'; btn.classList.remove('done'); }, 1800); }
    B.showToast(ok ? 'Handoff text copied (initials only).' : 'Could not copy. Use Print / PDF instead.');
    return ok;
  }

  // ---------- print / 1-page PDF ----------
  function renderPrint() {
    const el = $('printView');
    if (!el) return;
    const list = entries(), h = heading();
    const wl = watchList(list);
    let html = '<div class="ho-print"><h1>' + esc(h.title) + ' · ' + esc(h.year) + '</h1>' +
      '<p class="pv-meta">' + esc(h.board) + ' · ' + esc(h.when) + ' · ' + list.length + ' patient' + (list.length === 1 ? '' : 's') + '</p>';
    html += '<h2>Watch list (' + wl.length + ')</h2>';
    html += wl.length ? '<p class="ho-p-watch">' + wl.map(e => '<b>' + esc(roomText(e)) + ' ' + esc(e.p.initials || '—') + '</b>: ' + esc(e.watch.map(w => w.label).join(', '))).join(' &nbsp;|&nbsp; ') + '</p>' : '<p class="pv-none">None.</p>';
    for (const [g, label] of GROUPS) {
      const rows = list.filter(e => e.group === g);
      if (!rows.length) continue;
      html += '<h2>' + label + ' (' + rows.length + ')</h2><table><thead><tr><th>Room</th><th>Pt</th><th>Age, G/P, GA / PPD</th><th>Status and key fields</th><th>Watch</th><th>Sign-out / If-Then</th></tr></thead><tbody>' +
        rows.map(e => '<tr><td><b>' + esc(roomText(e)) + '</b></td><td><b>' + esc(e.p.initials || '—') + '</b></td><td>' + esc(detailBits(e).join(' · ')) + '</td><td>' + esc(statusBits(e).join(' · ')) + '</td><td>' + esc(e.watch.map(w => w.label).join(', ')) + '</td><td>' + esc(noteOf(e)) + '</td></tr>').join('') +
        '</tbody></table>';
    }
    html += '<p class="pv-note">Initials only. Not the medical record. Destroy after checkout.</p></div>';
    el.innerHTML = html;
  }
  let savedTitle = '';
  function printHandoff() {
    const act = document.activeElement;
    if (act && act.classList && act.classList.contains('ho-note-in')) saveNote(act);
    renderPrint();
    document.body.classList.add('print-handoff');
    savedTitle = document.title;
    document.title = 'Handoff Summary ' + new Date().getFullYear(); // year only in the Save-as-PDF file name
    window.print();
  }
  window.addEventListener('afterprint', () => {
    if (!document.body.classList.contains('print-handoff')) return;
    document.body.classList.remove('print-handoff');
    if (savedTitle) document.title = savedTitle;
  });
  window.addEventListener('beforeprint', () => {
    if (isOpen()) { renderPrint(); document.body.classList.add('print-handoff'); }
  });

  // ---------- open / close ----------
  function isOpen() { const v = $('handoffView'); return !!v && !v.hidden; }
  function openHandoff(push) {
    const v = $('handoffView');
    if (!v) return;
    lastFocus = document.activeElement;
    renderView();
    v.hidden = false;
    document.body.classList.add('handoff-open');
    if (push !== false && location.hash !== '#handoff') { try { history.pushState({ handoff: 1 }, '', location.pathname + location.search + '#handoff'); } catch (e) {} }
    v.scrollTop = 0;
    const c = $('handoffClose'); if (c) c.focus({ preventScroll: true });
  }
  function closeHandoff(fromHistory) {
    const v = $('handoffView');
    if (!v || v.hidden) return;
    const act = document.activeElement;
    if (act && act.classList && act.classList.contains('ho-note-in')) saveNote(act);
    v.hidden = true;
    document.body.classList.remove('handoff-open');
    if (!fromHistory && location.hash === '#handoff') {
      if (history.state && history.state.handoff) history.back();
      else { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    }
    B.render();
    const b = $('handoffBtn'); if (b) b.focus({ preventScroll: true });
    void lastFocus;
  }
  function bind() {
    const btn = $('handoffBtn');
    if (btn) btn.onclick = () => openHandoff(true);
    const close = $('handoffClose'); if (close) close.onclick = () => closeHandoff(false);
    const cp = $('handoffCopy'); if (cp) cp.onclick = () => { copyHandoff(); };
    const pr = $('handoffPrint'); if (pr) pr.onclick = printHandoff;
    const qr = $('handoffQr'); if (qr) qr.onclick = () => {
      const act = document.activeElement;
      if (act && act.classList && act.classList.contains('ho-note-in')) saveNote(act);
      B.openQrShare();
    };
    window.addEventListener('popstate', () => {
      if (location.hash === '#handoff') { if (!isOpen()) openHandoff(false); }
      else if (isOpen()) closeHandoff(true);
    });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && isOpen() && !$('qrMask').classList.contains('show')) closeHandoff(false); });
    if (location.hash === '#handoff') {
      // The saved board may finish loading before or after this script runs; handle both orders.
      if (self.OBBoardReady) openHandoff(false);
      else document.addEventListener('obboard-ready', () => openHandoff(false), { once: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
  self.OBHandoff = { entries, groupOf, watchItems, handoffText, renderView, renderPrint, open: openHandoff, close: closeHandoff };
})();
