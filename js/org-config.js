/* OB OnCall organization and brand config (v72, 19 Dec 2026). EDIT THIS FILE ONLY to rebrand the app or change Clinician Hub items.
 *
 * BRAND SWITCH (one line): change activeBrand below from 'neutral' to 'obhg' for full OBHG branding on every page.
 *   activeBrand: 'neutral'  -> current OB OnCall look (default; live behavior unchanged)
 *   activeBrand: 'obhg'     -> OBHG look (deep navy, light-blue accent, warm cream surface, "OBHG OnCall")
 * Preview without editing: add ?brand=obhg (or ?brand=neutral) to any page address. The preview is kept while
 * moving between pages in the same tab and is never saved on the device.
 *
 * HUB CONTENT: calendars, Quick Links and Who to Call below are deep links to OBHG tools (sign-in happens in
 * the browser through OBHG Microsoft sign-in). No internal documents or data are stored in the app.
 * Division/Site calendar entries and links are templates: Site Directors or OBHG IT fill them in per division.
 * Commure Pro (charge entry) is intentionally left out until its AI version is known.
 * Logo: set logo to a file path (e.g. 'assets/icons/obhg-logo.png') to show it in the header.
 */
(function (root) {
  'use strict';

  const activeBrand = 'neutral'; // <-- OBHG IT: change to 'obhg' to rebrand the whole app

  const brandPresets = {
    neutral: {
      id: 'neutral',
      appName: 'OB OnCall',
      headerOrg: 'CLINICAL DECISION SUPPORT',
      subtitle: '',
      hubName: 'Clinician Hub',
      themeColor: '#0B3D5C',
      logo: '',
      footerNote: '',
      feedbackEmail: '',
      supportNote: '',
      colors: null // keep the built-in stylesheet colors exactly as they are
    },
    obhg: {
      id: 'obhg',
      appName: 'OBHG OnCall',
      headerOrg: 'OBHG · CLINICIAN BEDSIDE & HUB',
      subtitle: 'Clinician Bedside & Hub',
      hubName: 'OBHG Hub',
      themeColor: '#0B2A4A',
      logo: '', // IT: e.g. 'assets/icons/obhg-logo.png' (add the file to the sw.js precache list too)
      footerNote: 'OBHG clinician tool · decision support only',
      feedbackEmail: 'cac@obhg.com',
      supportNote: 'App or access problems: OBHG Service Desk 888-858-9096',
      colors: {
        navy: '#0B2A4A',
        navy2: '#123A6B',
        teal: '#0E6E6B',
        accent: '#38BDF8',
        accent2: '#5BC0EB',
        gold: '#5BC0EB',
        bg: '#FBF3E6',
        surface: '#FFFFFF',
        line: '#D9CFBE'
      }
    }
  };

  const OBX = 'https://obhospitalistgroup.sharepoint.com/sites/OBX-Home';
  const orgConfig = {
    hub: {
      intro: 'Calendars, Ob Exchange links and Who to Call for clinicians on shift. Links open OBHG tools and sign in with your OBHG account.',
      sections: ['calendars', 'quickLinks', 'whoToCall']
    },
    calendars: {
      corporate: {
        title: 'Corporate Calendar',
        linkLabel: 'Open Ob Exchange Calendar',
        url: OBX + '/_layouts/15/Events.aspx',
        highlights: [
          { title: '2027 Maternity CPT Coding Changes – Open Office Hours', when: 'Jan 4, 7, 11, 14', note: 'See the Ob Exchange Calendar for times and join links.' },
          { title: 'Q1 Training & Education', when: 'Q1', note: 'Listed on the Ob Exchange Calendar.' }
        ]
      },
      division: {
        title: 'Division & Site Calendar',
        linkLabel: '',
        url: '', // optional: division SharePoint calendar link
        configurableNote: 'Configurable per division/site: Site Directors or OBHG IT add Division/Site Director meetings, monthly team calls, EBR dates and local hospital drills here in js/org-config.js.',
        items: [
          { title: 'Division / Site Director meeting', when: 'Add date', example: true },
          { title: 'Monthly team call', when: 'Add date', example: true },
          { title: 'EBR dates', when: 'Add dates', example: true },
          { title: 'Local hospital drills', when: 'Add dates', example: true }
        ]
      }
    },
    quickLinks: [
      { group: 'Shift & Schedule', links: [
        { label: 'Ob Exchange Home', url: OBX, note: 'Intranet home and Quick Links' },
        { label: 'QGenda / Shift Admin', url: OBX, note: 'Open from Ob Exchange Quick Links', viaQuickLinks: true }
      ] },
      { group: 'Clinical & AI', links: [
        { label: 'Clinical Resource Center', url: 'https://obhospitalistgroup.sharepoint.com/sites/OBX-ClinicalResourceCenter', note: 'Grand Rounds, Clinical Pearls, Plug-and-Plays, Jada videos' },
        { label: 'Claude at OBHG', url: 'https://claude.ai', note: 'Sign in with your @obhg.com work email. Follow OBHG Claude guidance; enter no PHI unless OBHG policy allows it.',
          guide: { label: 'OBHG Claude guidance', url: OBX + '/SitePages/Claude%20at%20OBHG.aspx' } },
        { label: 'Clinician Quality Portal', url: OBX, note: 'Open from Ob Exchange Quick Links', viaQuickLinks: true },
        { label: 'My Training (Relias)', url: OBX, note: 'Open from Ob Exchange Quick Links', viaQuickLinks: true }
      ] },
      { group: 'Pay, Travel & Support', links: [
        { label: 'UKG', url: OBX, note: 'Pay and time off · open from Ob Exchange Quick Links', viaQuickLinks: true },
        { label: 'Navan (Travel & CME)', url: OBX, note: 'Open from Ob Exchange Quick Links', viaQuickLinks: true },
        { label: 'CARE Peer Support', url: OBX, note: 'Open from Ob Exchange Quick Links', viaQuickLinks: true },
        { label: 'New to OBHG – Clinician', url: 'https://obhospitalistgroup.sharepoint.com/sites/OBX-LearningResourceCenter/SitePages/New-to-OBHG---Clinician(1).aspx', note: 'Onboarding checklist and first-90-day milestones' },
        { label: 'Site Director Hub', url: 'https://obhospitalistgroup.sharepoint.com/sites/OBX-LearningResourceCenter/SitePages/Site-Director-Home-Page.aspx', note: 'Site Director resources' }
      ] }
    ],
    whoToCall: [
      { label: '24/7 Clinician IT Support', detail: 'Log-on and password resets', phone: '844-217-9077' },
      { label: 'OBHG Service Desk', detail: 'Claude and enterprise access', phone: '888-858-9096' },
      { label: 'Risk Management & SAFE Hotline', detail: 'Safety events and risk concerns', phone: '864-252-9001' },
      { label: 'Ob Exchange Need Help / Tickets', detail: 'IT, HR, Payroll, Benefits', url: OBX + '/SitePages/Need-Help.aspx' },
      { label: 'Clinical Content Suggestions (CAC)', detail: 'Clinical Advisory Committee', email: 'cac@obhg.com' },
      { label: 'Claude Questions', detail: 'Claude at OBHG', email: 'claude@obhg.com' }
    ],
    adminReminders: [
      { label: 'Payroll / tax', text: 'payroll@obhg.com or UKG', email: 'payroll@obhg.com' },
      { label: 'Schedule changes', text: 'scheduling@obhg.com and your Site Director', email: 'scheduling@obhg.com' },
      { label: 'CAQH updates', text: 'All-Payor Enrollment / OSC' },
      { label: 'New-hire training milestones', text: '7 days: FHM · 30 days: Corporate Compliance · 90 days: Clinical Compliance' }
    ]
  };

  // ---------- brand resolution ----------
  const PREVIEW_KEY = 'ob_brand_preview';
  const isPreset = k => Object.prototype.hasOwnProperty.call(brandPresets, k);
  function resolveBrand(search, store) {
    let q = '';
    try { q = (new URLSearchParams(search || '').get('brand') || '').toLowerCase(); } catch (e) { q = ''; }
    if (q && isPreset(q)) { try { if (store) store.setItem(PREVIEW_KEY, q); } catch (e) { /* no storage */ } return q; }
    try { const s = store && store.getItem(PREVIEW_KEY); if (s && isPreset(s)) return s; } catch (e) { /* no storage */ }
    return isPreset(activeBrand) ? activeBrand : 'neutral';
  }

  function applyBrand(doc, id) {
    const b = brandPresets[id] || brandPresets.neutral;
    const html = doc.documentElement;
    html.setAttribute('data-brand', b.id);
    if (b.id === 'neutral') return b; // default look untouched
    const c = b.colors || {};
    const set = (k, v) => { if (v) html.style.setProperty(k, v); };
    set('--navy', c.navy); set('--navy2', c.navy2); set('--teal', c.teal); set('--gold', c.gold);
    set('--bg', c.bg); set('--line', c.line); set('--brand-accent', c.accent); set('--brand-accent2', c.accent2);
    const meta = doc.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', b.themeColor);
    const swap = () => {
      const org = doc.querySelector('header .hdr-org'); if (org) org.textContent = b.headerOrg;
      const h1 = doc.querySelector('header.hdr h1');
      if (h1 && h1.textContent.trim() === 'OB OnCall') h1.textContent = b.appName;
      if (b.logo && h1 && !doc.querySelector('.brand-logo')) {
        const img = doc.createElement('img'); img.className = 'brand-logo'; img.src = b.logo; img.alt = b.appName;
        h1.parentNode.insertBefore(img, h1);
      }
      doc.querySelectorAll('[data-hub-name]').forEach(e => { e.textContent = b.hubName; });
      doc.querySelectorAll('a[data-keep-brand]').forEach(a => {
        const href = a.getAttribute('href'); if (!href || /[?&]brand=/.test(href)) return;
        const i = href.indexOf('#'), path = i >= 0 ? href.slice(0, i) : href, hash = i >= 0 ? href.slice(i) : '';
        a.setAttribute('href', path + (path.indexOf('?') >= 0 ? '&' : '?') + 'brand=' + b.id + hash);
      });
      const foot = doc.querySelector('[data-brand-footer]');
      if (foot && b.footerNote) {
        foot.textContent = b.footerNote + (b.feedbackEmail ? ' · Feedback: ' + b.feedbackEmail : '') + (b.supportNote ? ' · ' + b.supportNote : '');
        foot.hidden = false;
      }
      if (doc.title.indexOf('OB OnCall') >= 0) doc.title = doc.title.replace('OB OnCall', b.appName);
      const apple = doc.querySelector('meta[name="apple-mobile-web-app-title"]'); if (apple) apple.setAttribute('content', b.appName);
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', swap); else swap();
    return b;
  }

  const api = { activeBrand, brandPresets, orgConfig, resolveBrand, applyBrand, PREVIEW_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OBOrgConfig = api;
  if (root.document) {
    let store = null; try { store = root.sessionStorage; } catch (e) { store = null; }
    api.brand = resolveBrand(root.location ? root.location.search : '', store);
    applyBrand(root.document, api.brand);
  }
})(typeof self !== 'undefined' ? self : this);
