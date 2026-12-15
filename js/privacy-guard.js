/* OB OnCall privacy guard (v66, 15 Dec 2026). App mechanics only; no clinical content.
 * CHRISTUS and OBHG allow patients on the Unit board and Patient log by INITIALS ONLY, with no other identifiers.
 * scrub(): strips names (cue words), calendar dates, MRN-like numbers, phone, email, SSN, street addresses and ages over 89
 *   from free text. Times of day (14:05) are kept on purpose: they are operational and are not a Safe Harbor date element.
 * dateFree()/restoreDates(): shared links, QR codes and data files carry times of day ("@14:05") instead of full timestamps.
 *   The receiving phone rebuilds them as the most recent matching time, which is right for anything shared within 24 hours
 *   (boards auto-wipe at 24 h anyway). Shift ids (which encode a date) are replaced with random ones. */
(function (root) {
  'use strict';
  const TZ = 'America/Chicago';
  const R = '[removed]';
  const MON = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const YR = '(?:19|20)\\d{2}';
  // Order matters: specific patterns before the generic long-number rule.
  const RULES = [
    ['email', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
    ['date of birth', new RegExp('\\b(?:DOB|D\\.O\\.B\\.?|date of birth|birth ?date|born(?: on)?)\\s*[:#\\-]?\\s*(?:\\d{1,4}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{2,4}|' + MON + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+' + YR + ')?|\\d{1,2}\\s+' + MON + '\\w*\\.?(?:,?\\s+' + YR + ')?|' + YR + ')?', 'gi')],
    ['date', /\b(?:on|since|from|until|dated?|EDD|EDC|LMP|due date|due)\s*[:\-]?\s*\d{1,2}\/\d{1,2}\b(?!\/)/gi],
    ['MRN or account number', /\b(?:MRN|MR#|MR no\.?|med(?:ical)? rec(?:ord)?(?: number| no\.?| #)?|acct(?: no\.?| #)?|account(?: number| no\.?| #)?|FIN|CSN|SSN)\s*[:#]?\s*[A-Za-z]{0,3}[-\d]{3,}/gi],
    ['SSN', /\b\d{3}-\d{2}-\d{4}\b/g],
    ['phone number', /(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s*|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b/g],
    ['date', new RegExp('\\b' + YR + '[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{1,2}\\b', 'g')],
    ['date', /\b\d{1,2}[\/\-]\d{1,2}[\/\-](?:\d{4}|\d{2})\b/g],
    ['date', new RegExp('\\b' + MON + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+' + YR + ')?\\b', 'gi')],
    ['date', new RegExp('\\bMay\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+' + YR + ')?\\b', 'g')],
    ['date', new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + '\\b\\.?(?:,?\\s+' + YR + ')?', 'gi')],
    ['date', new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?May\\b(?:,?\\s+' + YR + ')?', 'g')],
    ['date', new RegExp('\\b(?:' + MON + '|May)\\.?,?\\s+' + YR + '\\b', 'gi')],
    ['name', /\b(?:(?:patient|pt|baby|infant|mother|mom|father|dad|husband|partner|FOB)'?s?\s+name\s*(?:is|:|-)?|name\s*(?:is|:)|named|goes by|(?:Mrs|Ms|Miss|Mr)\.?)\s+[A-Za-z][A-Za-z'\-]+(?:\s+[A-Z][A-Za-z'\-]+)?/g],
    ['name', /\b(?:Patient|Pt|Name)\s*:\s*[A-Z][A-Za-z'\-]+(?:\s+[A-Z][A-Za-z'\-]+)?/g],
    ['address', /\b(?:address|lives at|home at)\s*[:\-]?\s*[^;\n]{0,60}/gi],
    ['address', /\b\d{1,5}\s+(?:[A-Za-z]+\s+){1,3}(?:Street|St\.|Avenue|Ave|Road|Rd|Lane|Ln|Boulevard|Blvd|Highway|Hwy|Circle|Parkway|Pkwy)\b\.?/g],
    ['MRN-like number', /\b[A-Za-z]{0,3}\d{6,}\b/g]
  ];
  const AGE_RULES = [
    /\b(9\d|1[0-1]\d)\s*(?:yo|y\/o|y\.o\.?|yrs?|years?)(?:[\s-]*old)?\b/gi,
    /\b(?:age[d]?\s*:?\s*)(9\d|1[0-1]\d)\b(?!\+)/gi
  ];
  function scrub(text) {
    let t = String(text == null ? '' : text);
    const removed = [];
    if (!t.trim()) return { text: t, removed: removed, changed: false };
    for (const [label, re] of RULES) {
      re.lastIndex = 0;
      t = t.replace(re, m => { if (removed.indexOf(label) < 0) removed.push(label); return R; });
    }
    for (const re of AGE_RULES) {
      re.lastIndex = 0;
      t = t.replace(re, m => { if (removed.indexOf('age over 89') < 0) removed.push('age over 89'); return /^age/i.test(m) ? 'age 90+' : '90+ y'; });
    }
    if (removed.length) t = t.replace(/(?:\[removed\][\s,;:\-]*){2,}/g, R + ' ').replace(/[ \t]{2,}/g, ' ').trim();
    return { text: t, removed: removed, changed: removed.length > 0 };
  }
  function notice(removed, where) {
    if (!removed || !removed.length) return '';
    return 'Removed ' + removed.join(', ') + (where ? ' from ' + where : '') + '. Initials only: no names, MRNs, DOBs or dates.';
  }
  /* Age: keep 1-89; anything 90 or older is stored as "90+" (Safe Harbor aggregates ages over 89). */
  function safeAge(a) {
    const s = String(a == null ? '' : a).trim();
    if (!s) return '';
    if (/^90\+$/.test(s)) return '90+';
    const n = parseInt(s.replace(/\D/g, ''), 10);
    if (!Number.isFinite(n)) return '';
    return n >= 90 ? '90+' : String(n);
  }
  /* Initials: 2-4 letters, plus an optional 1-2 digit suffix when two patients share initials (e.g. CS2). */
  const INITIALS_RE = /^[A-Z]{2,4}\d{0,2}$/;
  const INITIALS_HINT = 'Initials only. No names, MRNs, or DOBs.';
  function cleanInitials(v) { return String(v == null ? '' : v).replace(/[\s.]/g, '').toUpperCase(); }
  function initialsOk(v) { return INITIALS_RE.test(cleanInitials(v)); }

  // ---------- time-of-day helpers (America/Chicago) ----------
  const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+\-]\d{2}:?\d{2})?$/;
  function tod(d) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
      const h = parts.find(p => p.type === 'hour').value, m = parts.find(p => p.type === 'minute').value;
      return (h === '24' ? '00' : h) + ':' + m;
    } catch (e) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  }
  const mins = hhmm => { const m = /^(\d{2}):(\d{2})$/.exec(hhmm || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const SKIP_SCRUB = new Set(['type', 'version', 'schema', 'site', 'programSite', 'siteName', 'initials', 'gp', 'ga', 'age', 'icd', 'cpt',
    'mode', 'provider', 'unit', 'units', 'id', 'code', 'tab', 'kind', 'rooms', 'name', 'room', 'fromLabel', 'toLabel', 'disposition', 'card', 'source', 'sharedAt']);
  function walk(v, key, fn) {
    if (Array.isArray(v)) return v.map(x => walk(x, key, fn));
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k], k, fn); return o; }
    return fn(v, key);
  }
  /* Copy of a shared payload with every full timestamp replaced by its time of day and free text scrubbed. */
  function dateFree(payload, now) {
    if (!payload || typeof payload !== 'object' || payload.example) return payload;
    const ids = {};
    const rid = () => 'sh-' + Math.random().toString(36).slice(2, 8);
    const out = walk(payload, '', (v, key) => {
      if (typeof v !== 'string') return v;
      if (ISO_RE.test(v)) { const d = new Date(v); return isNaN(d) ? '' : '@' + tod(d); }
      if (/^s\d{10,}b*$/.test(v)) return ids[v] || (ids[v] = rid());
      if (SKIP_SCRUB.has(key) || /^@\d{2}:\d{2}$/.test(v)) return v;
      return scrub(v).text;
    });
    delete out.exportedAt;
    out.dateFree = 1;
    out.sharedAt = tod(new Date(now || Date.now()));
    return out;
  }
  /* Rebuilds "@HH:MM" values as full timestamps on the receiving phone (assumes it was shared within the last 24 h).
   * next_due may be up to 12 h after the share; everything else is taken as up to 24 h before it. */
  function restoreDates(payload, now) {
    if (!payload || typeof payload !== 'object' || !payload.dateFree) return payload;
    const n = new Date(now || Date.now()); n.setSeconds(0, 0);
    const nowM = mins(tod(n)), shM = mins(payload.sharedAt);
    const sinceShare = shM == null ? 0 : ((nowM - shM) % 1440 + 1440) % 1440;
    const shareMs = n.getTime() - sinceShare * 60000;
    const out = walk(payload, '', (v, key) => {
      if (typeof v !== 'string') return v;
      const m = /^@(\d{2}:\d{2})$/.exec(v);
      if (!m) return SKIP_SCRUB.has(key) ? v : scrub(v).text;
      const tm = mins(m[1]); if (tm == null || shM == null) return new Date(shareMs).toISOString();
      let delta = ((tm - shM) % 1440 + 1440) % 1440; // minutes after the share time, 0..1439
      if (key === 'next_due') { if (delta > 720) delta -= 1440; } else if (delta > 0) delta -= 1440;
      return new Date(shareMs + delta * 60000).toISOString();
    });
    delete out.dateFree;
    return out;
  }
  /* Scrubs free text in an incoming payload (from older app versions) without touching timestamps. */
  function scrubPayload(payload) {
    if (!payload || typeof payload !== 'object' || payload.example) return payload;
    return walk(payload, '', (v, key) => (typeof v === 'string' && !SKIP_SCRUB.has(key) && !ISO_RE.test(v) && !/^@\d{2}:\d{2}$/.test(v) && !/^s\d{10,}b*$/.test(v)) ? scrub(v).text : v);
  }
  const api = Object.freeze({ scrub, notice, safeAge, cleanInitials, initialsOk, INITIALS_RE, INITIALS_HINT, tod, dateFree, restoreDates, scrubPayload });
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PrivacyGuard = api;
})(typeof self !== 'undefined' ? self : this);
