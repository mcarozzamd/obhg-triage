/* Ask a question (Clinician) + Suggest a card (Clinician and Nurse). 15 Nov 2026.
 * The app runs no AI. Buttons only open an outside site in a new tab, and only when the device is online.
 * Grok accepts a prefilled question by URL (https://grok.com/?q=..., Grok then asks the user to confirm Send).
 * OpenEvidence has no working prefill URL, so its button copies the question and opens the homepage.
 * Nothing typed here is stored. Suggestions go by the user's own mail app (mailto), sent only if they choose. */
(function (root) {
  'use strict';
  const SUGGEST_TO = 'mcarozzamd@gmail.com'; // v66b (15 Dec 2026): suggestion inbox chosen by the app owner
  const SUGGEST_SUBJECT = 'Triage app card suggestion';
  const OFFLINE = 'Needs internet. Use the cards or call the on-call provider.';
  const DISCLAIMER = 'Outside resource, not unit policy.';
  const OE_URL = 'https://www.openevidence.com/';
  const SUGGEST_TEXT = {
    en: { link: "Can't find it? Suggest a card", body: 'Suggested card topic (no patient identifiers): ' },
    es: { link: '¿No lo encuentra? Sugiera una tarjeta', body: 'Tema sugerido para una tarjeta (sin datos que identifiquen a la paciente): ' }
  };
  const clean = q => String(q == null ? '' : q).replace(/\s+/g, ' ').trim().slice(0, 500);
  const grokURL = q => 'https://grok.com/' + (clean(q) ? '?q=' + encodeURIComponent(clean(q)) : '');
  const openEvidenceURL = () => OE_URL;
  function suggestMailto(lang, topic) {
    const t = SUGGEST_TEXT[lang] || SUGGEST_TEXT.en;
    return 'mailto:' + SUGGEST_TO + '?subject=' + encodeURIComponent(SUGGEST_SUBJECT) + '&body=' + encodeURIComponent(t.body + clean(topic));
  }
  // v67 clinician search (17 Dec 2026): no-match outside lookups. PubMed gets the topic plus "guideline"; ACOG uses its site search.
  const pubmedURL = q => 'https://pubmed.ncbi.nlm.nih.gov/' + (clean(q) ? '?term=' + encodeURIComponent(clean(q) + (/guideline/i.test(q) ? '' : ' guideline')) : '');
  const acogURL = q => 'https://www.acog.org/search/' + (clean(q) ? '?q=' + encodeURIComponent(clean(q)) : '');
  /* Clinical topic only: PrivacyGuard.scrub (names, dates, MRN, phone, email, SSN, address), then initials, ages,
     gravidity/parity, gestational age, postpartum day, vitals, labs with units, room/bed, and clock times are removed.
     Clinical abbreviations (GBS, PTL, BP as a word, AFE...) are kept. Returns { text, removed }.
     privacyCheck is run by the caller on the result; anything it still flags is dropped to an empty topic. */
  const KEEP_CAPS = new Set(['GBS','PTL','GDM','DVT','PE','VTE','NST','BPP','IUGR','FGR','HSV','STI','UTI','PPROM','PROM','ROM','PPH','HELLP','PEC','BP','HR','GA','CS','TOLAC','VBAC','AFE','CPR','IV','IM','PO','OB','ED','PP','AP','IOL','ACS','BMI','HIV','FHR','EFM','IUP','SAB','AUB','PID','IUD','Rh','RH','OGTT','NST','CST','BPP','MTP','TXA','DIC','ICU','SOAP','VB','CTG','CTG','CTG']);
  const STRIP = [
    ['initials', /\b(?:initials?|pt\.|pt(?=\s*[:#])|patient)\s*[:#-]?\s*(?!(?:with|has|had|is|was|in|at|on|reports?|complains?|name)\b)[A-Za-z]{1,4}\b(?:\s*[-\/]\s*[A-Za-z]{1,4}\b)?/gi],
    ['age', /\b\d{1,3}\s*(?:yo|y\/o|y\.o\.?|yrs?[- ]?old|years?[- ]old|yo\b|yof|yom)\b|\b(?:age[d]?)\s*[:\-]?\s*\d{1,3}\b/gi],
    ['G/P', /\bG\s?\d{1,2}\s*P\s?\d{1,2}(?:[\s-]?\d{4})?\b|\bG\s?\d{1,2}\s*P\s?\d(?:\d{3})\b|\b(?:gravida|para)\s*\d{1,2}\b/gi],
    ['gestational age', /\b\d{1,2}\s*(?:\+\s*\d\s*(?:\/7)?|w(?:ee)?ks?\s*(?:\d\s*(?:d(?:ays?)?|\/7))?|\d\/7)?\s*(?:weeks?|wks?|wk|w)\b|\b\d{1,2}w\d(?:\/7|d)?\b(?:\s*(?:gestation|pregnant|EGA|GA))?|\b\d{1,2}\+\d\b|\b(?:GA|EGA)\s*[:\-]?\s*\d{1,2}(?:\s*[+w]\s*\d)?\b|\b\d{1,2}\s*(?:wks?|weeks?)\s*(?:and\s*)?\d\s*d(?:ays?)?\b/gi],
    ['postpartum day', /\b(?:PPD|POD|postpartum day|post-?op day)\s*#?\s*\d{1,2}\b|\b\d{1,2}\s*(?:hours?|hrs?|days?|weeks?)\s*(?:postpartum|post-partum|pp)\b/gi],
    ['vitals', /\b(?:BP|blood pressure)?\s*\d{2,3}\s*\/\s*\d{2,3}\b|\b(?:HR|heart rate|pulse|P|FHR|RR|resp(?:iratory)? rate|temp(?:erature)?|T|Tmax|SpO2|O2 sat\w*|sats?)\s*[:=]?\s*(?:of|is)?\s*\d{2,3}(?:\.\d)?\s*(?:%|°?\s*[FC])?|\b\d{2,3}(?:\.\d)?\s*°\s*[FC]?\b|\b\d{2,3}(?:\.\d)?\s*[FC]\b(?=\s|$|[,;.])/gi],
    ['room or bed', /\b(?:room|rm|bed|LD|LDR)\s*#?\s*\d{1,4}\b/gi],
    ['time', /\b\d{1,2}:\d{2}\b/g],
    ['numbers', /\b\d{3,}\b/g]
  ];
  function scrubForHandoff(q, deps) {
    deps = deps || {};
    const PG = deps.PrivacyGuard || root.PrivacyGuard;
    const E = deps.TriageEngine || root.TriageEngine;
    let t = clean(q);
    const removed = [];
    // trailing date fragment left after a numeric date was partly removed (e.g. "1/2/" from 1/2/1990)
    t = t.replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]?(?=\s|$)/g, () => { if (!removed.includes('date')) removed.push('date'); return ' '; });
    const nameCue = /\b(?:patient|pt\.?)'?s?\s+name\b|\bnamed\b/i.test(t);
    if (nameCue) {
      if (!removed.includes('name')) removed.push('name');
      // drop the cue and the capitalized name words right after it
      t = t.replace(/(?:\b(?:patient|pt\.?)'?s?\s+name\b|\bnamed\b)(?:\s+(?:is|:|-))?\s*(?:[A-Z][A-Za-z'\-]+(?:\s+[A-Z][A-Za-z'\-]+){0,2})?/g, ' ');
    }
    if (PG && PG.scrub) { /* names already handled by PrivacyGuard when present */ }
    if (PG && PG.scrub) { const r = PG.scrub(t); if (r.changed) removed.push.apply(removed, r.removed); t = r.text; }
    for (const [label, re] of STRIP) {
      re.lastIndex = 0;
      t = t.replace(re, () => { if (!removed.includes(label)) removed.push(label); return ' '; });
    }
    // bare initials: a 2-4 letter ALL-CAPS token that is not a known clinical abbreviation, next to other words
    const toks = t.split(/\s+/).filter(Boolean);
    if (toks.length > 1) {
      const kept = toks.filter(w => {
        const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
        if (/^[A-Z]{2,4}$/.test(core) && !KEEP_CAPS.has(core)) { if (!removed.includes('initials')) removed.push('initials'); return false; }
        return true;
      });
      if (kept.length) t = kept.join(' '); else t = '';
    }
    t = t.replace(/\[removed\]/g, ' ').replace(/\s+([,;.])/g, '$1').replace(/^[,;.\s]+|[,;.\s]+$/g, '').replace(/\s{2,}/g, ' ').trim();
    if (E && E.privacyCheck && E.privacyCheck(t).length) { removed.push('possible identifier'); t = ''; }
    return { text: clean(t), removed };
  }
  const api = Object.freeze({ SUGGEST_TO, SUGGEST_SUBJECT, OFFLINE, DISCLAIMER, SUGGEST_TEXT, grokURL, openEvidenceURL, suggestMailto, clean, pubmedURL, acogURL, scrubForHandoff });
  if (typeof module !== "undefined" && module.exports) module.exports = api; root.AskLinks = api;

  // ---------- clinician controller (browser only) ----------
  const doc = root.document; if (!doc || !doc.getElementById || !doc.getElementById('ask-box') || typeof root.addEventListener !== 'function' || !root.navigator) return;
  const $ = id => doc.getElementById(id);
  const E = root.TriageEngine;
  const OE_LABEL = 'Ask OpenEvidence (copies question)', GROK_LABEL = 'Ask Grok';
  function status(msg) { $('ask-status').textContent = msg || ''; $('ask-status').hidden = !msg; }
  function online() { return root.navigator.onLine !== false; }
  function syncOnline() {
    const on = online();
    $('ask-oe').disabled = !on; $('ask-grok').disabled = !on;
    $('ask-oe').textContent = on ? OE_LABEL : OFFLINE; $('ask-grok').hidden = !on;
    $('ask-box').classList.toggle('ask-offline', !on); if (!on) status('');
  }
  function check() {
    const q = clean($('ask-q').value);
    const w = E && E.privacyCheck ? E.privacyCheck(q) : [];
    if (w.length) { status('Check for identifiers: ' + w.join(' ') + ' Remove them before asking.'); return null; }
    return q;
  }
  function syncSuggest() { $('ask-suggest').href = suggestMailto('en', $('ask-q').value); }
  $('ask-q').addEventListener('input', () => { status(''); syncSuggest(); });
  $('ask-oe').addEventListener('click', () => {
    if (!online()) return syncOnline();
    const q = check(); if (q === null) return;
    const w = root.open(openEvidenceURL(), '_blank', 'noopener,noreferrer');
    if (!q) { status(w === null ? 'Pop-up blocked. Open openevidence.com in a new tab.' : ''); return; }
    const copy = root.navigator.clipboard && root.navigator.clipboard.writeText ? root.navigator.clipboard.writeText(q).then(() => true, () => false) : Promise.resolve(false);
    copy.then(ok => status(ok ? 'Question copied. Paste it into OpenEvidence.' : 'Copy the question above, then paste it into OpenEvidence.'));
  });
  $('ask-grok').addEventListener('click', () => {
    if (!online()) return syncOnline();
    const q = check(); if (q === null) return;
    root.open(grokURL(q), '_blank', 'noopener,noreferrer');
    status(q ? 'Grok opens with your question filled in. Review it, then tap Send.' : '');
  });
  root.addEventListener('online', syncOnline); root.addEventListener('offline', syncOnline);
  syncOnline(); syncSuggest();
})(typeof self !== 'undefined' ? self : this);
