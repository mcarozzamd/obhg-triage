/* v72 (19 Dec 2026): Clinician Hub (hub.html). Renders calendars, curated Quick Links and Who to Call from js/org-config.js.
 * Deep links only: nothing is fetched, stored or sent by this page. No clinical content. */
(function () {
  'use strict';
  const cfg = self.OBOrgConfig;
  if (!cfg) return;
  const O = cfg.orgConfig;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '';
  const tel = p => 'tel:+1' + String(p).replace(/\D/g, '');
  const ext = (u, label, cls) => { const s = safeUrl(u); return s ? '<a class="' + cls + '" href="' + esc(s) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>' : ''; };

  function calCard(c, kind) {
    const items = kind === 'corporate' ? (c.highlights || []) : (c.items || []);
    let h = '<section class="hub-card hub-cal" id="hub-cal-' + kind + '"><h3>' + esc(c.title) + '</h3>';
    if (c.url) h += ext(c.url, c.linkLabel || 'Open calendar', 'hub-btn hub-btn-primary');
    if (c.configurableNote) h += '<p class="hub-note hub-config">' + esc(c.configurableNote) + '</p>';
    if (items.length) {
      h += '<ul class="hub-events">' + items.map(it => '<li' + (it.example ? ' class="hub-example"' : '') + '><span class="hub-when">' + esc(it.when || '') + '</span><span class="hub-ev"><b>' + esc(it.title) + '</b>' +
        (it.example ? ' <span class="hub-tag">Example</span>' : '') + (it.note ? '<span class="hub-sub">' + esc(it.note) + '</span>' : '') + '</span></li>').join('') + '</ul>';
    }
    return h + '</section>';
  }

  function linkRow(l) {
    let h = '<li class="hub-link"><div class="hub-link-main">' + (ext(l.url, l.label, 'hub-link-a') || '<b>' + esc(l.label) + '</b>') +
      (l.note ? '<span class="hub-sub">' + esc(l.note) + '</span>' : '') + '</div>';
    if (l.guide) h += ext(l.guide.url, l.guide.label, 'hub-guide');
    return h + '</li>';
  }

  function callRow(w) {
    let action = '';
    if (w.phone) action = '<a class="hub-btn hub-call" href="' + esc(tel(w.phone)) + '">Call ' + esc(w.phone) + '</a>';
    else if (w.email) action = '<a class="hub-btn" href="mailto:' + esc(w.email) + '">' + esc(w.email) + '</a>';
    else if (w.url) action = ext(w.url, 'Open', 'hub-btn');
    return '<li class="hub-call-row"><div class="hub-link-main"><b>' + esc(w.label) + '</b>' + (w.detail ? '<span class="hub-sub">' + esc(w.detail) + '</span>' : '') + '</div>' + action + '</li>';
  }

  function reminderRow(r) {
    const m = r.email ? '<a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : '';
    let text = esc(r.text);
    if (m) text = text.replace(esc(r.email), m);
    return '<li><b>' + esc(r.label) + ':</b> ' + text + '</li>';
  }

  $('hub-intro').textContent = O.hub.intro;
  $('hub-calendars-body').innerHTML = calCard(O.calendars.corporate, 'corporate') + calCard(O.calendars.division, 'division');
  $('hub-links-body').innerHTML = O.quickLinks.map(g => '<section class="hub-card"><h3>' + esc(g.group) + '</h3><ul class="hub-links">' + g.links.map(linkRow).join('') + '</ul></section>').join('');
  $('hub-call-body').innerHTML = '<ul class="hub-calls">' + O.whoToCall.map(callRow).join('') + '</ul>' +
    '<section class="hub-card hub-reminders"><h3>Quick Admin Reminders</h3><ul>' + O.adminReminders.map(reminderRow).join('') + '</ul></section>';

  // Keep the brand preview (?brand=) on the way back to Start.
  document.querySelectorAll('a[data-keep-brand]').forEach(a => {
    const b = cfg.brand; if (!b || b === cfg.activeBrand) return;
    const href = a.getAttribute('href'); if (/[?&]brand=/.test(href)) return;
    const i = href.indexOf('#'), path = i >= 0 ? href.slice(0, i) : href, hash = i >= 0 ? href.slice(i) : '';
    a.setAttribute('href', path + (path.indexOf('?') >= 0 ? '&' : '?') + 'brand=' + b + hash);
  });

  // Jump chips scroll to a section.
  document.querySelectorAll('[data-jump]').forEach(btn => btn.addEventListener('click', () => {
    const t = $(btn.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
})();
