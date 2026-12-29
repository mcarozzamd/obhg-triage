// v72 (19 Dec 2026): Clinician Hub + brand/org config. Synthetic only; no network.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const cfg = require('../js/org-config.js');
const O = cfg.orgConfig;

test('brand presets: neutral is the default active brand and keeps current OB OnCall branding', () => {
  assert.equal(cfg.activeBrand, 'neutral');
  assert.equal(cfg.brandPresets.neutral.appName, 'OB OnCall');
  assert.equal(cfg.brandPresets.neutral.colors, null);
  assert.match(rd('js/org-config.js'), /const activeBrand = 'neutral';/);
});

test('brand presets: obhg preset carries the OBHG palette, name and subtitle', () => {
  const b = cfg.brandPresets.obhg, c = b.colors;
  assert.equal(b.appName, 'OBHG OnCall');
  assert.equal(b.subtitle, 'Clinician Bedside & Hub');
  assert.equal(c.navy, '#0B2A4A'); assert.equal(c.navy2, '#123A6B');
  assert.equal(c.accent, '#38BDF8'); assert.equal(c.accent2, '#5BC0EB');
  assert.equal(c.bg, '#FBF3E6');
  assert.ok('logo' in b && 'feedbackEmail' in b && 'supportNote' in b);
});

test('brand switching: ?brand= query wins, then session preview, then activeBrand; unknown values ignored', () => {
  const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } }; };
  assert.equal(cfg.resolveBrand('', null), 'neutral');
  assert.equal(cfg.resolveBrand('?brand=obhg', null), 'obhg');
  assert.equal(cfg.resolveBrand('?unit=large&brand=OBHG', null), 'obhg');
  assert.equal(cfg.resolveBrand('?brand=evil', null), 'neutral');
  assert.equal(cfg.resolveBrand('?brand=constructor', null), 'neutral');
  const s = mem();
  assert.equal(cfg.resolveBrand('?brand=obhg', s), 'obhg');
  assert.equal(cfg.resolveBrand('', s), 'obhg', 'preview carries to the next page in the same tab');
  assert.equal(cfg.resolveBrand('?brand=neutral', s), 'neutral');
  assert.equal(cfg.resolveBrand('', s), 'neutral');
});

test('Hub has the three required sections: calendars, Quick Links, Who to Call', () => {
  assert.deepEqual(O.hub.sections, ['calendars', 'quickLinks', 'whoToCall']);
  const html = rd('hub.html');
  for (const id of ['hub-calendars', 'hub-links', 'hub-call']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.equal(O.calendars.corporate.url, 'https://obhospitalistgroup.sharepoint.com/sites/OBX-Home/_layouts/15/Events.aspx');
  assert.ok(O.calendars.corporate.highlights.some(h => /2027 Maternity CPT Coding Changes/.test(h.title) && /Jan 4, 7, 11, 14/.test(h.when)));
  assert.ok(O.calendars.corporate.highlights.some(h => /Q1 Training/.test(h.title)));
  assert.match(O.calendars.division.configurableNote, /Configurable per division\/site/);
  assert.ok(O.calendars.division.items.length >= 3 && O.calendars.division.items.every(i => i.example === true));
  assert.deepEqual(O.quickLinks.map(g => g.group), ['Shift & Schedule', 'Clinical & AI', 'Pay, Travel & Support']);
  const labels = O.quickLinks.flatMap(g => g.links.map(l => l.label)).join('|');
  for (const l of ['Ob Exchange Home', 'QGenda / Shift Admin', 'Clinical Resource Center', 'Claude at OBHG', 'Clinician Quality Portal', 'My Training (Relias)', 'UKG', 'Navan (Travel & CME)', 'CARE Peer Support', 'New to OBHG – Clinician', 'Site Director Hub']) assert.ok(labels.includes(l), l);
  const claude = O.quickLinks[1].links.find(l => l.label === 'Claude at OBHG');
  assert.equal(claude.url, 'https://claude.ai'); assert.match(claude.note, /@obhg\.com/);
  assert.equal(claude.guide.url, 'https://obhospitalistgroup.sharepoint.com/sites/OBX-Home/SitePages/Claude%20at%20OBHG.aspx');
});

test('Who to Call: tap-to-call numbers, Need Help page, CAC and Claude mailboxes, admin reminders', () => {
  const by = l => O.whoToCall.find(w => w.label === l);
  assert.equal(by('24/7 Clinician IT Support').phone, '844-217-9077');
  assert.equal(by('OBHG Service Desk').phone, '888-858-9096');
  assert.equal(by('Risk Management & SAFE Hotline').phone, '864-252-9001');
  assert.equal(by('Ob Exchange Need Help / Tickets').url, 'https://obhospitalistgroup.sharepoint.com/sites/OBX-Home/SitePages/Need-Help.aspx');
  assert.equal(by('Clinical Content Suggestions (CAC)').email, 'cac@obhg.com');
  assert.equal(by('Claude Questions').email, 'claude@obhg.com');
  const rem = O.adminReminders.map(r => r.label + ': ' + r.text).join('\n');
  assert.match(rem, /payroll@obhg\.com/); assert.match(rem, /scheduling@obhg\.com/); assert.match(rem, /CAQH/); assert.match(rem, /7 days: FHM/);
  assert.match(rd('js/hub.js'), /'tel:\+1'/);
});

test('Commure Pro is intentionally excluded from the Hub config and page', () => {
  assert.doesNotMatch(JSON.stringify(O), /commure/i);
  assert.doesNotMatch(rd('hub.html') + rd('js/hub.js'), /commure/i);
});

test('every Hub URL is https on an approved host; phones are 10-digit US numbers; emails are @obhg.com', () => {
  const urls = [], phones = [], emails = [];
  (function walk(x, k) {
    if (Array.isArray(x)) return x.forEach(v => walk(v, k));
    if (x && typeof x === 'object') return Object.entries(x).forEach(([kk, v]) => walk(v, kk));
    if (typeof x !== 'string') return;
    if (k === 'url') urls.push(x); else if (k === 'phone') phones.push(x); else if (k === 'email') emails.push(x);
  })(O, '');
  assert.ok(urls.length >= 8);
  for (const u of urls) { if (u === '') continue; const p = new URL(u); assert.equal(p.protocol, 'https:', u); assert.ok(['obhospitalistgroup.sharepoint.com', 'claude.ai'].includes(p.hostname), u); }
  assert.equal(phones.length, 3);
  for (const p of phones) assert.match(p, /^\d{3}-\d{3}-\d{4}$/);
  for (const e of emails) assert.match(e, /^[a-z]+@obhg\.com$/);
});

test('zero PHI / no personal data in the new Hub files', () => {
  for (const f of ['js/org-config.js', 'js/hub.js', 'hub.html', 'css/hub.css']) {
    const s = rd(f);
    assert.doesNotMatch(s, /\bMRN\b\s*[:#]?\s*\d/i, f);
    assert.doesNotMatch(s, /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/, f + ' calendar date');
    assert.doesNotMatch(s, /Michael|Carozza/, f);
    assert.doesNotMatch(s, /\b\d{3}-\d{2}-\d{4}\b/, f + ' SSN-like');
  }
});

test('start page keeps its seven tiles and adds a slim Clinician Hub link; every page loads the brand config', () => {
  const idx = rd('index.html');
  assert.equal((idx.match(/class="start-tile[ "]/g) || []).length, 7);
  assert.match(idx, /id="start-hub" href="hub.html"/);
  assert.ok(idx.indexOf('id="start-clinician"') < idx.indexOf('id="start-hub"'), 'Clinician tile stays first');
  for (const p of ['index.html', 'hub.html', 'nurse.html', 'board.html', 'resident.html']) {
    assert.match(rd(p), /<script src="js\/org-config\.js"><\/script>/, p);
    assert.match(rd(p), /href="css\/hub\.css"/, p);
  }
});

test('service worker v72 precaches the Hub files and caches hub.html under its own navigation key', () => {
  const sw = rd('sw.js');
  assert.match(sw, /const CACHE = PREFIX \+ 'v83-2026-12-28-patient-education-es-full';/);
  for (const a of ['./hub.html', './css/hub.css', './js/org-config.js', './js/hub.js']) assert.ok(sw.includes("'" + a + "'"), a);
  assert.match(sw, /path\.endsWith\('\/hub\.html'\) \? '\.\/hub\.html'/);
});

test('clinical content untouched by v72 (js/content.js pinned to the approved v71 blob)', () => {
  const now = execFileSync('git', ['hash-object', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim();
  const v71 = execFileSync('git', ['rev-parse', 'bc1cbad:js/content.js'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(now, v71);
  const res = execFileSync('git', ['diff', '--name-only', 'bc1cbad', '--', 'js/resident.js', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(res, '');
});

// ---------- rendered Hub (jsdom over local HTTP) ----------
let server, origin;
test.before(async () => {
  const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  server = http.createServer((req, res) => { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\//, '') || 'index.html'; const f = path.join(root, p); if (!f.startsWith(root + '/')) { res.writeHead(403).end(); return; } try { res.setHeader('Content-Type', mime[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)); } catch { res.writeHead(404).end(); } });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); origin = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => server.close());

async function open(page) {
  const { JSDOM, requestInterceptor, VirtualConsole } = require('jsdom');
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e.message));
  const dom = await JSDOM.fromURL(origin + '/' + page, { runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true,
    resources: { interceptors: [requestInterceptor(req => req.url.startsWith(origin + '/') ? undefined : new Response('', { headers: { 'Content-Type': 'application/javascript' } }))] },
    beforeParse(w) { w.HTMLElement.prototype.scrollIntoView = function () {}; } });
  if (dom.window.document.readyState !== 'complete') await new Promise(r => dom.window.addEventListener('load', r, { once: true }));
  return { w: dom.window, d: dom.window.document, errors };
}

test('hub.html renders calendars, Quick Links and Who to Call with tel:/mailto: actions, neutral by default', async () => {
  const t = await open('hub.html');
  assert.deepEqual(t.errors, []);
  assert.equal(t.d.documentElement.getAttribute('data-brand'), 'neutral');
  assert.equal(t.d.querySelector('header h1').textContent, 'Clinician Hub');
  assert.equal(t.d.querySelectorAll('#hub-calendars .hub-cal').length, 2);
  assert.ok(t.d.querySelector('#hub-links .hub-link-a'));
  const tels = [...t.d.querySelectorAll('#hub-call a[href^="tel:"]')].map(a => a.getAttribute('href'));
  assert.deepEqual(tels, ['tel:+18442179077', 'tel:+18888589096', 'tel:+18642529001']);
  assert.ok(t.d.querySelector('#hub-call a[href="mailto:cac@obhg.com"]'));
  assert.doesNotMatch(t.d.body.textContent, /commure/i);
  for (const a of t.d.querySelectorAll('a[target="_blank"]')) assert.match(a.getAttribute('rel'), /noopener/);
  t.w.close();
});

test('?brand=obhg applies OBHG branding on the Hub and the start page; default stays OB OnCall', async () => {
  let t = await open('hub.html?brand=obhg');
  assert.equal(t.d.documentElement.getAttribute('data-brand'), 'obhg');
  assert.equal(t.d.documentElement.style.getPropertyValue('--navy'), '#0B2A4A');
  assert.equal(t.d.documentElement.style.getPropertyValue('--bg'), '#FBF3E6');
  assert.equal(t.d.querySelector('header h1').textContent, 'OBHG Hub');
  assert.match(t.d.querySelector('header .hdr-org').textContent, /OBHG/);
  assert.equal(t.d.getElementById('hub-start').getAttribute('href'), 'index.html?brand=obhg');
  assert.equal(t.d.querySelector('[data-brand-footer]').hidden, false);
  t.w.close();
  t = await open('index.html?brand=obhg');
  assert.equal(t.d.querySelector('header h1').textContent, 'OBHG OnCall');
  assert.equal(t.d.getElementById('start-hub').getAttribute('href'), 'hub.html?brand=obhg');
  assert.equal(t.d.title, 'OBHG OnCall');
  t.w.close();
  t = await open('index.html');
  assert.equal(t.d.documentElement.getAttribute('data-brand'), 'neutral');
  assert.equal(t.d.querySelector('header h1').textContent, 'OB OnCall');
  assert.equal(t.d.documentElement.style.getPropertyValue('--navy'), '');
  assert.equal(t.d.querySelector('[data-brand-footer]').hidden, true);
  assert.deepEqual(t.errors, []);
  t.w.close();
});
