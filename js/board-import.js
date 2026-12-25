/* v75 prototype (21 Dec 2026): Scan / Import Board on the Unit board. App mechanics only; no clinical content.
 * Parser + PHI scrubber + merge/replace planner (pure functions; the modal UI is further down in this file).
 * Every row is scrubbed BEFORE it reaches the review screen: full names become initials, MRNs / FINs / account numbers,
 * DOBs, full dates, phone numbers and SSNs are removed, and js/privacy-guard.js scrubs the remaining free text.
 * Nothing is written to the board until the clinician taps "Apply to Board" on the Review & Confirm step. */
(function (root) {
  'use strict';
  const PG = root.PrivacyGuard || (typeof require === 'function' ? (function () { try { return require('./privacy-guard.js'); } catch (e) { return null; } })() : null);

  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  function bump(c, k) { c[k] = (c[k] || 0) + 1; }
  const MARK = '\u0001';

  /* Words that look like names but are clinical / board vocabulary. Lower-case. */
  const NOT_NAME = new Set((
    'room bed patient pt name dob mrn fin csn acct account age sex gbs gp gravida para ga ega gest gestn weeks wk wks days day ' +
    'labor labour active latent early induction iol aug augmentation pit pitocin oxytocin miso misoprostol cervidil cook balloon ' +
    'foley epi epidural spinal rom srom prom pprom arom membranes membrane intact ruptured rupture svd nsvd c s cs ltcs rcs ' +
    'cesarean caesarean section delivery delivered vbac tolac trial postpartum pp antepartum ap recovery triage obed ' +
    'north south east west unit board status plan dx diagnosis note notes md dr doctor rn nurse cnm midwife hospitalist private ' +
    'attending resident provider admission admit admitted discharge dc disch transfer observation obs fetal heart tones fht ' +
    'nst bpp tracing category cat reactive nonreactive decels variables late prolonged brady tachy mag magnesium ' +
    'preeclampsia pre eclampsia htn ghtn chtn severe features hellp diabetes gdm gdma insulin diet controlled ' +
    'previa placenta abruption bleeding iugr fgr breech twins twin transverse preterm term postterm postdates oligo poly ' +
    'anhydramnios chorio fever iufd demise cerclage short cervix contractions ctx ptl rh neg pos positive ' +
    'negative unknown immune nonimmune rubella antibody screen beta strep covid flu influenza vte ppx prophylaxis ' +
    'scds heparin lovenox enoxaparin labetalol nifedipine hydralazine procardia steroids betamethasone dexamethasone ' +
    'penicillin ampicillin ancef cefazolin clinda gent vanc antibiotics abx latency pod ppd ' +
    'stable watch closely pending today tomorrow am pm hr hrs hour hours min mins prn q iv po ' +
    'oligohydramnios polyhydramnios meconium mec thick thin bloody show water broken leaking leak fluid afi mvp ' +
    'vaginal exam cm dilated effaced station vertex cephalic presentation multip multipara primip primipara grand ' +
    'repeat primary scheduled elective urgent emergent stat or ok yes no on off in out up down left right ' +
    'mother baby infant nicu newborn boy girl male female f m yo yrs yr old years fundus firm voided void ' +
    'pain control pca ambulate ambulating regular clears advance counseling consult peds anesthesia ' +
    'social work sw lactation breast bottle feeding feed feeds glucoses sugars fasting ac checks shift ' +
    'hemoglobin hgb hct cbc cmp ast alt ldh plt platelets ua culture urine blood type o a b ab rhogam rhig mmr tdap ' +
    'vaccine vaccines hep hepatitis rpr syphilis chlamydia gc gonorrhea pap smear labs lab drawn results ' +
    'complete done due next recheck check sve dilation effacement bishop score ripe ripening bulb ' +
    'january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec ' +
    'monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun ' +
    'the and of for to with without at by from is are was were has have had a an or not none ' +
    'l d lnd appp ob obgyn gyn clinic rooms census list total all empty occupied isolation fall risk ' +
    'q1h q2h q4h q6h q8h qshift iufd s iugr'
  ).split(/\s+/).filter(Boolean));

  const UNIT_WORDS = /^(?:2\s*N|2\s*S|N|S|LD|L&D|LND|L\/D|AP\/PP|APPP|AP|PP|NORTH|SOUTH|2\s*NORTH|2\s*SOUTH)$/i;

  // ---------------------------------------------------------------- PHI scrubbing
  const MON = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|May)';
  const DATE_CORE = '(?:\\d{1,2}[\\/\\-.]\\d{1,2}(?:[\\/\\-.](?:\\d{4}|\\d{2}))?|(?:19|20)\\d{2}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{1,2}|' + MON + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+(?:19|20)\\d{2})?|\\d{1,2}\\s+' + MON + '\\.?(?:,?\\s+(?:19|20)\\d{2})?)';

  /* Removes identifier tokens from one line. */
  function stripIdentifiers(line, counts) {
    counts = counts || {};
    let t = String(line == null ? '' : line);
    const cut = (re, cat) => { t = t.replace(re, function () { bump(counts, cat); return ' '; }); };
    cut(new RegExp('\\b(?:DOB|D\\.O\\.B\\.?|date of birth|birth ?date|born(?: on)?)\\s*[:#=\\-]?\\s*(?:' + DATE_CORE + ')?', 'gi'), 'dob');
    cut(/\b(?:MRN|MR\s*#|MR\s*no\.?|med(?:ical)?\s*rec(?:ord)?(?:\s*(?:number|no\.?|#))?|acct(?:\s*(?:no\.?|#))?|account(?:\s*(?:number|no\.?|#))?|FIN|CSN|HAR|encounter(?:\s*(?:number|no\.?|#))?|visit\s*#)(?![A-Za-z])\s*[:#=\-]?\s*[A-Za-z]{0,3}[-\s]?\d[\d\-]{2,}/gi, 'mrn');
    cut(/\b(?:MRN|FIN|CSN)\b\s*[:#]?/gi, 'mrn');
    cut(/\bSSN\s*[:#]?\s*(?:\d{3}-?\d{2}-?\d{4}|\d{4,9})?/gi, 'ssn');
    cut(/\b\d{3}-\d{2}-\d{4}\b/g, 'ssn');
    t = t.replace(/\b(?:phone|cell|tel(?:ephone)?|mobile|home)\s*(?:#|no\.?)?\s*[:\-]?\s*(?=(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s*|\d{3}[\s.-]?)\d{3}[\s.-]\d{4}\b)/gi, ' ');
    cut(/(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s*|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b/g, 'phone');
    cut(/\b\d{10}\b/g, 'phone');
    cut(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, 'email');
    cut(new RegExp('\\b(?:EDD|EDC|LMP|due(?: date)?|admitted|admit date|delivered on)\\s*[:\\-]?\\s*' + DATE_CORE, 'gi'), 'date');
    cut(/\b(?:19|20)\d{2}[\/\-.]\d{1,2}[\/\-.]\d{1,2}\b/g, 'date');
    cut(/\b\d{1,2}[\/\-]\d{1,2}[\/\-](?:\d{4}|\d{2})\b/g, 'date');
    cut(new RegExp('\\b' + MON + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+(?:19|20)\\d{2})?\\b', 'gi'), 'date');
    cut(new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + '\\b\\.?(?:,?\\s+(?:19|20)\\d{2})?', 'gi'), 'date');
    cut(/\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])\b(?!\s*(?:cm|%))(?!\/)/g, 'date');
    cut(/\b[A-Za-z]{0,3}\d{5,}\b/g, 'mrn');
    cut(/\b\d{1,5}\s+(?:[A-Za-z]+\s+){1,3}(?:Street|St\.|Avenue|Ave|Road|Rd|Lane|Ln|Boulevard|Blvd|Highway|Hwy|Drive|Circle|Parkway|Pkwy)\b\.?/gi, 'address');
    return t;
  }

  const isNameWord = w => /^[A-Za-z][A-Za-z'\u2019\-]{1,}$/.test(w) && !NOT_NAME.has(w.toLowerCase().replace(/['\u2019\-]/g, ''));
  const cap = w => /^[A-Z]/.test(w);
  const initialOf = w => String(w || '').replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase();

  /* Converts full names in a line to initials (first + last). */
  function namesToInitials(line, counts, ctx) {
    counts = counts || {}; ctx = ctx || {};
    let t = ' ' + String(line || '') + ' ';
    const done = ini => { bump(counts, 'names'); return ' ' + MARK + ini + MARK + ' '; };
    // Staff names ("Dr Smith", "RN Jones", "nurse Kim"): removed, never kept.
    t = t.replace(/\b(Dr\.?|Doctor|RN|Nurse|CNM|Midwife|MD|DO|NP|PA)\s+([A-Z][a-z'\u2019\-]{1,})(?:\s+[A-Z][a-z'\u2019\-]{1,})?\b/g, (m, cue, w) => {
      if (!isNameWord(w)) return m;
      bump(counts, 'staff'); return ' ';
    });
    // "Last, First [M]"
    t = t.replace(/\b([A-Za-z][A-Za-z'\u2019\-]+)\s*,\s*([A-Za-z][A-Za-z'\u2019\-]+)(?:\s+([A-Z])\.?(?![A-Za-z0-9]))?/g, (m, last, first) => {
      if (!isNameWord(last) || !isNameWord(first)) return m;
      if (!(cap(last) && cap(first)) && !ctx.loose) return m;
      return done(initialOf(first) + initialOf(last));
    });
    // Titles: "Mrs Smith", "Ms. Jane Smith"
    t = t.replace(/\b(?:Mrs|Ms|Miss|Mr)\.?\s+([A-Za-z][A-Za-z'\u2019\-]+)(?:\s+([A-Z][A-Za-z'\u2019\-]+))?\b/g, (m, a, b) => {
      if (!isNameWord(a)) return m;
      return done(b && isNameWord(b) ? initialOf(a) + initialOf(b) : initialOf(a));
    });
    // "J. Smith"
    t = t.replace(/\b([A-Z])\.\s*([A-Za-z][A-Za-z'\u2019\-]{2,})\b/g, (m, fi, last) => {
      if (!isNameWord(last)) return m;
      return done(fi + initialOf(last));
    });
    // "First Middle Last" (three capitalized words, none clinical)
    t = t.replace(/(^|[\s|;(])([A-Z][A-Za-z'\u2019\-]+)\s+([A-Z][A-Za-z'\u2019\-]+)\s+([A-Z][A-Za-z'\u2019\-]+)(?=$|[\s|,;:)|])/g, (m, pre, a, b, c) => {
      if (!isNameWord(a) || !isNameWord(b) || !isNameWord(c)) return m;
      return pre + done(initialOf(a) + initialOf(c));
    });
    // "First [M.] Last"
    t = t.replace(/(^|[\s|;(])([A-Za-z][A-Za-z'\u2019\-]+)(\s+[A-Z]\.)?\s+([A-Za-z][A-Za-z'\u2019\-]+)(?=$|[\s|,;:)|])/g, (m, pre, a, mid, b) => {
      if (!isNameWord(a) || !isNameWord(b)) return m;
      if (!(cap(a) && cap(b)) && !ctx.loose) return m;
      return pre + done(initialOf(a) + initialOf(b));
    });
    // Drop a middle initial left after a converted name
    t = t.replace(new RegExp(MARK + '([A-Z]{1,4})' + MARK + '\\s+[A-Z]\\.?(?![A-Za-z0-9])', 'g'), (m, ini) => MARK + ini + MARK);
    return t.replace(/\s+/g, ' ').trim();
  }

  // ---------------------------------------------------------------- rooms
  function unitsOf(ctx) { return (ctx && ctx.units) || []; }
  function unitByCode(ctx, code) {
    const compass = x => x.replace(/NORTH$/, 'N').replace(/SOUTH$/, 'S').replace(/EAST$/, 'E').replace(/WEST$/, 'W');
    const c = compass(String(code || '').toUpperCase().replace(/[&\/\s.\-]/g, ''));
    if (!c) return [];
    const hits = [];
    for (const u of unitsOf(ctx)) {
      const own = compass(String(u.code || '').toUpperCase().replace(/[&\/\s]/g, ''));
      const tabC = compass(String(u.tab || '').toUpperCase().replace(/[&\/\s]/g, ''));
      let ok = c === own || (!!tabC && c === tabC);
      if ((c === 'LD' || c === 'LND' || c === 'L') && u.kind === 'ld') ok = true;
      if (c === 'AP' && (u.kind === 'ap' || u.kind === 'appp')) ok = true;
      if (c === 'PP' && (u.kind === 'pp' || u.kind === 'appp')) ok = true;
      if (c === 'APPP' && u.kind === 'appp') ok = true;
      if (/^[NSEW]$/.test(c) && (own === '2' + c || tabC === '2' + c || own === c || tabC === c)) ok = true;
      if (ok) hits.push(u);
    }
    return hits;
  }
  const keyOf = (u, r) => u.id + ':' + r;
  const roomsOf = u => (u.rooms || []).map(String);

  /* Finds a room at the start of a line (after optional "Rm"/"Room"/"Bed"). */
  function takeRoom(line, ctx, sectionUnit) {
    const s = String(line || '').replace(/^\s*(?:rm|room|bed)\.?\s*#?\s*/i, '');
    let m = s.match(/^((?:\d\s?(?:north|south|east|west))|(?:north|south)|(?:\d?[A-Za-z](?:[A-Za-z&\/]{0,5})))[\s\-.#]*0*(\d{1,4}[A-Za-z]?)(?:\/\d{1,2})?\b/i);
    if (m && (UNIT_WORDS.test(m[1].replace(/\s+/g, ' ').trim()) || unitByCode(ctx, m[1]).length)) {
      const code = m[1], room = m[2].toUpperCase();
      const us = unitByCode(ctx, code).filter(u => roomsOf(u).indexOf(room) >= 0);
      if (us.length) return { key: keyOf(us[0], room), rest: s.slice(m[0].length), raw: m[0], unit: us[0] };
      return { key: '', rest: s.slice(m[0].length), raw: m[0], unknown: clean(code) + ' ' + room };
    }
    m = s.match(/^0*(\d{1,4}[A-Za-z]?)(?:\/\d{1,2})?\b(?!\s*(?:y\/o|yo|y\.o|yrs?\b|years?|w\d|wks?\b|weeks?|cm|%))/i);
    if (m) {
      const room = m[1].toUpperCase();
      let cands = unitsOf(ctx).filter(u => roomsOf(u).indexOf(room) >= 0);
      if (sectionUnit && cands.some(u => u.id === sectionUnit.id)) cands = cands.filter(u => u.id === sectionUnit.id);
      const rest = s.slice(m[0].length);
      if (cands.length === 1) return { key: keyOf(cands[0], room), rest: rest, raw: m[0], unit: cands[0] };
      if (cands.length > 1) {
        const act = cands.find(u => u.id === ctx.activeUnit);
        if (act) return { key: keyOf(act, room), rest: rest, raw: m[0], unit: act };
        const ld = cands.find(u => u.kind === 'ld') || cands[0];
        return { key: keyOf(ld, room), rest: rest, raw: m[0], unit: ld, assumed: cands.map(u => u.tab || u.name), unknown: room };
      }
      if (/^\d{3,4}[A-Z]?$/.test(room)) return { key: '', rest: rest, raw: m[0], unknown: room };
    }
    return null;
  }

  function sectionHeader(line, ctx) {
    const s = clean(line).replace(/[:\-\u2013]+$/, '').trim();
    if (!s || s.length > 48) return null;
    if (/\d{3}/.test(s)) return null;
    const t = s.toLowerCase();
    let code = null, mode = null;
    if (/^(?:2\s*north|2n|north)(?:\s*\(.*\)|\s+(?:labor|l&d|l & d|labour).*|\s*[-\u2013]\s*.*)?$/.test(t)) code = '2N';
    else if (/^(?:2\s*south|2s|south)(?:\s*\(.*\)|\s+(?:antepartum|postpartum|ap|pp).*|\s*[-\u2013]\s*.*)?$/.test(t)) code = '2S';
    else if (/^(?:l\s*&\s*d|l\/d|ld|lnd|labor(?:\s*(?:&|and)\s*delivery)?|labour(?:\s*(?:&|and)\s*delivery)?)(?:\s*\(.*\)|\s+unit|\s+rooms?)?$/.test(t)) code = 'LD';
    else if (/^(?:antepartum|ap)(?:\s*\(.*\)|\s+unit)?$/.test(t)) { code = 'AP'; mode = 'antepartum'; }
    else if (/^(?:postpartum|pp|mother[- ]baby|mom[- ]baby)(?:\s*\(.*\)|\s+unit)?$/.test(t)) { code = 'PP'; mode = 'postpartum'; }
    else if (/^(?:ap\s*\/\s*pp|appp|antepartum\s*\/\s*postpartum)(?:\s*\(.*\)|\s+unit)?$/.test(t)) code = 'AP/PP';
    else if (/^triage(?:\s*\(.*\))?$|^ob\s*ed$|^obed$/.test(t)) code = 'TRIAGE';
    if (!code) return null;
    const us = unitByCode(ctx, code);
    return { unit: us[0] || null, mode: mode, triage: code === 'TRIAGE', text: s };
  }

  /* A line inside a multi-line block (Live Text / OCR often puts one field per line) that only looks like a room:
     "39+2" (EGA), "31" (age) ... */
  function isContinuation(line, room, lines, i) {
    const s = clean(line);
    if (/^\d{1,2}\s*\+\s*[0-6]\b/.test(s)) return true;
    if (/^\d{1,2}\s*(?:w|wk|wks|weeks?)\b/i.test(s)) return true;
    if (/^\d{1,2}\.\d\b/.test(s)) return true;
    if (/^\d{1,2}\s*(?:y\/?o|yo|yrs?|years?)/i.test(s)) return true;
    if (/^\d{1,2}\s*[,/]?\s*(?:F|M|female|male)\b/.test(s)) return true;
    if (/^\d{1,2}\/\d{1,2}\b/.test(s)) return true;
    if (/^\d{1,2}$/.test(s) && !/[A-Za-z]/.test(room.raw)) {
      let next = '';
      for (let j = i + 1; j < lines.length; j++) { if (clean(lines[j])) { next = clean(lines[j]); break; } }
      if (/^(?:G\s*\d|gravida|\d{1,2}\s*(?:\+\s*\d|w\d?|wk|weeks?)|GBS\b|E?GA\b)/i.test(next)) return true;
    }
    return false;
  }

  const HEADER_ROW = /\b(?:room|rm|bed)\b.*\b(?:patient|name|pt|dob|mrn|age|dx|diagnosis|gbs|provider|md)\b/i;

  // ---------------------------------------------------------------- field extraction
  function extractAge(t, counts) {
    let age = '';
    const pats = [
      /\b(\d{1,3})\s*(?:y\/o|yo|y\.o\.?|yrs?|years?)(?:[\s-]*old)?\b(?:\s*[,/]?\s*(?:F|M|female|male)\b)?/i,
      /\b(?:age|aged)\s*[:\-]?\s*(\d{1,3})\b/i,
      /\b(\d{1,3})\s*[,/]?\s*(?:F|M|female|male)\b/
    ];
    for (const re of pats) {
      const m = t.match(re);
      if (m && +m[1] >= 10 && +m[1] <= 110) { age = m[1]; t = t.replace(m[0], ' '); break; }
    }
    if (age && PG) { const s = PG.safeAge(age); if (s !== age) bump(counts, 'age89'); age = s; }
    return { t: t, age: age };
  }
  function gpLabel(gp) { const m = /^(\d+)\/(\d+)$/.exec(String(gp || '')); return m ? 'G' + m[1] + 'P' + m[2] : String(gp || ''); }
  function extractGP(t) {
    let gp = '';
    let m = t.match(/\bG\s*(\d{1,2})\s*[,]?\s*P\s*(\d{1,2})(?:\d{3})?\b/i);
    if (m) { gp = (+m[1]) + '/' + (+m[2]); t = t.replace(m[0], ' '); }
    if (!gp) { m = t.match(/\bgravida\s*(\d{1,2})\s*[,.]?\s*(?:para\s*(\d{1,2}))?/i); if (m) { gp = (+m[1]) + '/' + (+(m[2] || 0)); t = t.replace(m[0], ' '); } }
    if (!gp) { m = t.match(/\bG\s*(\d{1,2})\b(?!\s*(?:DM|HTN))/); if (m) { gp = (+m[1]) + '/0'; t = t.replace(m[0], ' '); } }
    if (!gp) { m = t.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/); if (m && +m[1] <= 20 && +m[2] <= 20) { gp = (+m[1]) + '/' + (+m[2]); t = t.replace(m[0], ' '); } }
    return { t: t, gp: gp };
  }
  function extractEGA(t) {
    let ga = '';
    const ok = (w, d) => +w >= 4 && +w <= 44 && (d == null || d === '' || +d <= 6);
    const pats = [
      /\b(?:E?GA\s*[:\-]?\s*)?(\d{1,2})\s*(?:w|wk|wks|weeks?)\s*[,+]?\s*(?:(\d)\s*(?:d|days?)?)?\b/i,
      /\b(\d{1,2})\s*\+\s*([0-6])\b/,
      /\b(?:E?GA\s*[:\-]?\s*)(\d{1,2})(?:\.(\d))?\b/i,
      /\b(\d{1,2})\.(\d)\b/
    ];
    for (const re of pats) {
      const m = t.match(re);
      if (m && ok(m[1], m[2])) { ga = (+m[1]) + 'w' + (m[2] != null && m[2] !== '' ? m[2] + 'd' : ''); t = t.replace(m[0], ' '); break; }
    }
    return { t: t, ga: ga };
  }
  function extractGBS(t) {
    let gbs = '';
    const m = t.match(/\bGBS\s*[:\-]?\s*(pos(?:itive)?|\+|neg(?:ative)?|\-|\u2212|unk(?:nown)?|pending|not done)(?![a-z])/i) ||
      t.match(/\b(pos(?:itive)?|neg(?:ative)?)\s+GBS\b/i);
    if (m) {
      const v = m[1].toLowerCase();
      gbs = /^(?:pos|\+)/.test(v) ? 'pos' : (/^(?:neg|\-|\u2212)/.test(v) ? 'neg' : 'unknown');
      t = t.replace(m[0], ' ');
    }
    return { t: t, gbs: gbs };
  }
  const PP_WORDS = /\b(?:PPD?\s*#?\s*\d|PPD|POD\s*#?\s*\d|POD|postpartum|post[- ]partum|s\/p\s*(?:svd|nsvd|c\/s|cs|ltcs|rcs|vbac|delivery|primary|repeat)|status post|delivered|vaginal delivery|repeat cesarean|primary cesarean|c-section|post[- ]?op)\b/i;
  const AP_WORDS = /\b(?:antepartum|PPROM|preterm labor|PTL|latency|expectant|preeclampsia|observation|rule out labor|r\/o labor)\b/i;

  function inferMode(text, unit, sectionMode) {
    const t = String(text || '');
    const planned = /\b(?:scheduled|planned|for|s\/p)\s+(?:repeat\s+|primary\s+)?(?:cesarean|c-section|c\/s)\b/i.test(t) && !/\bs\/p\b/i.test(t);
    if (PP_WORDS.test(t) && !planned) return 'postpartum';
    if (unit && unit.kind === 'ap') return 'antepartum';
    if (unit && unit.kind === 'pp') return 'postpartum';
    if (sectionMode) return sectionMode;
    if (unit && unit.kind === 'appp') return AP_WORDS.test(t) ? 'antepartum' : 'postpartum';
    if (!unit && sectionMode) return sectionMode;
    return 'labor';
  }

  const CLIN_ABBR = new Set('GBS SVD ROM IOL EBL PPH TOL NST BPP VBAC PTL CS PP AP LD RN BP HR FH CT AM PM OR OB US HIV HCV MRSA NICU PROM SROM AROM DM GDM FGR IUGR DVT PE VTE SCD PIT EPI POD PPD IV PO PRN FHT CTX AFI MVP LTCS RCS NSVD OK QBL TOLAC HELLP'.split(/\s+/));

  function findInitials(t) {
    const mk = String(t || '').match(new RegExp(MARK + '([A-Z]{1,4})' + MARK));
    if (mk) return { initials: mk[1], tok: mk[0] };
    const toks = String(t || '').split(/[\s|,;:()]+/).filter(Boolean);
    for (const tok of toks) {
      const m = tok.match(/^([A-Z]{2,4})(\d{0,2})$/);
      if (m && !CLIN_ABBR.has(m[1])) return { initials: m[1] + m[2], tok: tok };
    }
    const m2 = String(t || '').match(/(?:^|\s)([A-Z])\s+([A-Z])(?=\s|$)/);
    if (m2 && !CLIN_ABBR.has(m2[1] + m2[2])) return { initials: m2[1] + m2[2], tok: m2[0].trim() };
    return null;
  }

  function tidySummary(t) {
    let s = String(t || '').split(MARK).join(' ').replace(/[|\t]+/g, ' ');
    if (PG) s = PG.scrub(s).text;
    s = s.replace(/\[removed\]/g, ' ').replace(/\s+/g, ' ').replace(/(?:^|;\s*)[;,\s]+/g, '; ').replace(/^[\s,;:\-]+|[\s,;:\-]+$/g, '').trim();
    return s.slice(0, 200);
  }

  // ---------------------------------------------------------------- main parser
  // Reorder Epic Haiku card copy/paste blocks where Name / Age lines precede "2S268/01 - AMH MOTHER/BABY"
  function normalizeHaikuPaste(rawText) {
    const ls = String(rawText || '').replace(/\r/g, '').split('\n');
    const isHaikuRoom = l => /^\s*(?:[123]?[NS]|LD|PP|AP)\d{3}(?:\/\d{1,2})?\s*(?:-|\u2013)?\s*AMH\b/i.test(l);
    if (!ls.some(isHaikuRoom)) return ls;
    const out = [];
    let pending = [];
    const flushPendingToLast = () => { while (pending.length) out.push(pending.shift()); };
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i].trim();
      if (!l) continue;
      if (isHaikuRoom(l)) {
        // Attach up to 2 preceding name/age lines AFTER this room line so room starts the patient group
        const pre = pending.slice(-2);
        const earlier = pending.slice(0, Math.max(0, pending.length - 2));
        for (const e of earlier) out.push(e);
        pending = [];
        const unitLabel = /mother\s*\/\s*baby/i.test(l) ? 'Postpartum' : (/l\s*&\s*d/i.test(l) ? 'Labor' : '');
        const roomOnly = l.replace(/\s*(?:-|\u2013)\s*AMH.*$/i, '').trim();
        // Normalize "Last, First [Middle]" -> "Last, First" and "30 y.o. F" -> "30 yo" so middle names & stray ". F" never leak
        const cleanPre = pre.map(x => x
          .replace(/^([A-Za-z][A-Za-z'\-]+\s*,\s*[A-Za-z][A-Za-z'\-]+)(?:\s+[A-Za-z][A-Za-z'\-.]*){1,2}$/, '$1')
          .replace(/\b(\d{2})\s*y\.o\.\s*F\b/gi, '$1 yo')
        );
        out.push(roomOnly + (unitLabel ? ' ' + unitLabel : '') + (cleanPre.length ? ' ' + cleanPre.join(' ') : ''));
      } else if (/^([A-Za-z][A-Za-z'\-]+)\s*,\s*[A-Za-z][A-Za-z\s.\-]+,?\s*(?:MD|DO|CNM|NP|PA)\b/i.test(l)) {
        const m = l.match(/^([A-Za-z][A-Za-z'\-]+)\s*,/);
        if (m) out.push('Attending: ' + m[1]);
      } else {
        pending.push(l);
      }
    }
    flushPendingToLast();
    return out;
  }

  function parseBoardText(text, ctx) {
    ctx = ctx || { units: [] };
    const counts = {};
    const rawLines = normalizeHaikuPaste(text);
    const groups = [];
    let cur = null, section = null;
    const linesIn = rawLines.map(x => x.replace(/\u00a0/g, ' '));
    for (let li = 0; li < linesIn.length; li++) {
      const raw = linesIn[li];
      const line = raw.replace(/\u00a0/g, ' ').replace(/\t/g, '  ').replace(/\s+$/, '');
      if (!clean(line)) continue;
      if (HEADER_ROW.test(line) && !/^\s*\d/.test(line)) continue;
      const sh = sectionHeader(line, ctx);
      if (sh) { section = sh; cur = null; continue; }
      let room = takeRoom(line, ctx, section && section.unit);
      if (room && cur && isContinuation(line, room, linesIn, li)) room = null;
      if (room) { cur = { room: room, lines: [room.rest], section: section }; groups.push(cur); }
      else if (cur) cur.lines.push(line);
      else { cur = { room: null, lines: [line], section: section }; groups.push(cur); }
    }
    const rows = [];
    for (const g of groups) { const row = parseGroup(g, ctx, counts); if (row) rows.push(row); }
    const seen = {};
    rows.forEach((r, i) => { if (!r.key) return; if (seen[r.key] != null) { r.dup = true; rows[seen[r.key]].dup = true; } else seen[r.key] = i; });
    markOccupied(rows, ctx);
    return { rows: rows, counts: counts, banner: bannerText(counts, rows.length) };
  }

  function parseGroup(g, ctx, counts) {
    let lines = g.lines.map(l => stripIdentifiers(l, counts));
    const roomKnown = !!g.room;
    lines = lines.map((l, i) => {
      const only = clean(l).split(' ').length <= 3;
      return namesToInitials(l, counts, { loose: (i === 0 && roomKnown) || only });
    });
    let roomInfo = g.room;
    if (!roomInfo) {
      for (let i = 0; i < lines.length; i++) {
        const rr = takeRoom(lines[i], ctx, g.section && g.section.unit);
        if (rr && (rr.key || rr.unknown)) { roomInfo = rr; lines[i] = rr.rest; break; }
      }
    }
    let t = lines.join(' ; ');
    const fullText = t;
    let a = extractAge(t, counts); t = a.t;
    if (!a.age && lines.length > 1) {
      const k = lines.findIndex(l => /^\s*\d{2}\s*$/.test(l) && +l.trim() >= 12 && +l.trim() <= 60);
      if (k >= 0) { let v = lines[k].trim(); if (PG) { const sv = PG.safeAge(v); if (sv !== v) bump(counts, 'age89'); v = sv; } a.age = v; lines[k] = ' '; t = lines.join(' ; '); }
    }    const gp = extractGP(t); t = gp.t;
    const ga = extractEGA(t); t = ga.t;
    const gb = extractGBS(t); t = gb.t;
    const ini = findInitials(t);
    const initials = ini ? ini.initials : '';
    if (ini) {
      const idx = t.indexOf(ini.tok);
      const after = t.slice(idx + ini.tok.length);
      if (!a.age) {
        const m = after.match(/^\s+(\d{2})\b(?!\s*(?:w|wk|weeks|cm|%|\/))/);
        if (m && +m[1] >= 10) {
          let v = m[1]; if (PG) { const s = PG.safeAge(v); if (s !== v) bump(counts, 'age89'); v = s; }
          a.age = v;
          t = t.slice(0, idx + ini.tok.length) + after.replace(m[0], ' ');
        }
      }
      t = t.slice(0, idx) + ' ' + t.slice(idx + ini.tok.length);
    }
    const key = roomInfo && roomInfo.key ? roomInfo.key : '';
    const unit = key ? unitsOf(ctx).find(u => u.id === key.split(':')[0]) : ((g.section && g.section.unit) || null);
    const mode = inferMode(fullText + ' ' + ((roomInfo && roomInfo.raw) || ''), unit, g.section && g.section.mode);
    let summary = tidySummary(t.replace(/\s*;\s*/g, '; '));
    if (g.section && g.section.triage) summary = clean('Triage; ' + summary).replace(/;\s*$/, '');
    if (!initials && !key && !(roomInfo && roomInfo.unknown) && !summary) return null;
    if (!initials && !gp.gp && !ga.ga && !a.age && !summary) return null;
    const notes = [];
    if (roomInfo && roomInfo.assumed) notes.push('Room ' + roomInfo.unknown + ' is on ' + roomInfo.assumed.join(' and ') + '; assumed ' + roomInfo.assumed[0] + '. Change the room if needed.');
    else if (roomInfo && roomInfo.unknown) notes.push('Room ' + roomInfo.unknown + ' is not on this board; set to Unassigned.');
    else if (!roomInfo) notes.push('No room found; set to Unassigned.');
    if (!initials) notes.push('No initials found; add them or skip this row.');
    return {
      key: key, roomRaw: roomInfo ? roomInfo.raw : '', assumed: roomInfo && roomInfo.assumed ? roomInfo.assumed : null,
      initials: initials, age: a.age || '', gp: gp.gp || '', ga: ga.ga || '', gbs: gb.gbs || '', mode: mode,
      summary: summary, include: !!initials, notes: notes, occupiedBy: '', dup: false
    };
  }

  function markOccupied(rows, ctx) {
    const occ = (ctx && ctx.occupied) || {};
    for (const r of rows) {
      const o = r.key ? occ[r.key] : '';
      r.occupiedBy = o ? String(o).toUpperCase() : '';
      r.sameInitials = !!(r.occupiedBy && r.initials && r.occupiedBy === r.initials);
    }
    return rows;
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function bannerText(c, nRows) {
    const ids = (c.mrn || 0) + (c.dob || 0) + (c.date || 0) + (c.ssn || 0) + (c.address || 0);
    const parts = [];
    if (c.names) parts.push('converted ' + plural(c.names, 'full name', 'full names') + ' to initials');
    if (ids) parts.push('stripped ' + plural(ids, 'MRN/DOB/date/ID number', 'MRNs/DOBs/dates/ID numbers'));
    if (c.phone) parts.push('stripped ' + plural(c.phone, 'phone number', 'phone numbers'));
    if (c.email) parts.push('stripped ' + plural(c.email, 'email', 'emails'));
    if (c.staff) parts.push('removed ' + plural(c.staff, 'staff name', 'staff names'));
    if (c.age89) parts.push('changed ' + plural(c.age89, 'age over 89', 'ages over 89') + ' to 90+');
    return 'Privacy guard: ' + (parts.length ? parts.join(', ') : 'no names or identifiers found') + '. ' +
      plural(nRows, 'row', 'rows') + ' found. Check every row before applying; initials only.';
  }

  // ---------------------------------------------------------------- merge / replace (pure)
  function applyRows(state, rows, mode, ctx, now) {
    const ts = (now || new Date()).toISOString();
    const src = state || {};
    const out = JSON.parse(JSON.stringify({ patients: src.patients || {}, unassigned: src.unassigned || [] }));
    if (mode === 'replace') { out.patients = {}; out.unassigned = []; }
    let applied = 0, skipped = 0;
    const usedKeys = {};
    for (const r of rows || []) {
      const init = PG ? PG.cleanInitials(r.initials) : clean(r.initials).toUpperCase();
      if (!r.include || !init || (PG && !PG.initialsOk(init))) { skipped++; continue; }
      const key = r.key && (!ctx || !ctx.validKeys || ctx.validKeys.indexOf(r.key) >= 0) ? r.key : '';
      if (key && usedKeys[key]) { skipped++; continue; }
      const unit = key && ctx ? unitsOf(ctx).find(u => u.id === key.split(':')[0]) : null;
      const existing = key ? out.patients[key] : null;
      const same = existing && String(existing.initials || '').toUpperCase() === init;
      const p = same ? JSON.parse(JSON.stringify(existing)) : {
        initials: '', gp: '', ga: '', provider: 'hospitalist', clinic: '', indication: '',
        mode: 'labor', next_step: '', next_due: null, status: '', updated: ts, fields: {}
      };
      p.fields = p.fields || {};
      p.initials = init;
      if (r.age) p.age = PG ? PG.safeAge(r.age) : String(r.age);
      if (r.gp) p.gp = r.gp;
      if (r.ga) p.ga = r.ga;
      if (r.gbs) p.fields.gbs = { value: r.gbs, updated: ts };
      const modes = unit ? (unit.kind === 'ld' ? ['labor', 'postpartum', 'antepartum'] : unit.kind === 'ap' ? ['antepartum'] : unit.kind === 'pp' ? ['postpartum'] : ['antepartum', 'postpartum']) : ['labor', 'antepartum', 'postpartum'];
      let m2 = r.mode;
      if (modes.indexOf(m2) < 0) m2 = (m2 === 'labor' && modes.indexOf('antepartum') >= 0) ? 'antepartum' : modes[0];
      p.mode = m2;
      if (unit) { const def = unit.kind === 'ld' ? 'labor' : unit.kind === 'ap' ? 'antepartum' : 'postpartum'; if (p.mode !== def) p.modeSet = true; }
      const sum = tidySummary(r.summary);
      if (sum) p.indication = sum;
      p.updated = ts;
      if (key) {
        usedKeys[key] = true;
        out.patients[key] = p;
        out.unassigned = out.unassigned.filter(u => String(u.initials || '').toUpperCase() !== init);
      } else {
        out.unassigned = out.unassigned.filter(u => String(u.initials || '').toUpperCase() !== init).concat([p]);
      }
      applied++;
    }
    return { state: out, applied: applied, skipped: skipped };
  }

  const api = {
    parseBoardText, stripIdentifiers, namesToInitials, applyRows, markOccupied, bannerText, gpLabel,
    takeRoom, sectionHeader, inferMode, tidySummary
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OBBoardImport = api;
})(typeof self !== 'undefined' ? self : this);

/* ---------------- v75 modal UI: Scan / Import Board ---------------- */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const B = self.OBBoard;
  const P = self.OBBoardImport;
  if (!B || !P) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let modal = null, step = 1, tab = 'paste', parsed = null, rows = [], applyMode = 'merge', photoUrl = null, lastFocus = null;

  function context() {
    const st = B.state();
    const units = (B.layout() || []).map(u => ({ id: u.id, code: u.code, name: u.name, tab: u.tab, kind: u.kind, rooms: (u.rooms || []).map(String) }));
    const occupied = {};
    for (const k of Object.keys(st.patients || {})) { const p = st.patients[k]; if (p) occupied[k] = String(p.initials || '').toUpperCase(); }
    let active = 'all';
    try { const t = document.querySelector('#unitTabs [aria-selected="true"]'); if (t) active = t.dataset.unit || 'all'; } catch (e) {}
    const validKeys = [];
    for (const u of units) for (const r of u.rooms) validKeys.push(u.id + ':' + r);
    return { units: units, activeUnit: active, occupied: occupied, validKeys: validKeys, unassigned: (st.unassigned || []).map(u => String(u.initials || '').toUpperCase()) };
  }
  function roomOptions(ctx, selected) {
    let h = '<option value=""' + (!selected ? ' selected' : '') + '>Unassigned (no room)</option>';
    for (const u of ctx.units) {
      const multi = ctx.units.length > 1;
      if (multi) h += '<optgroup label="' + esc(u.name) + '">';
      for (const r of u.rooms) {
        const k = u.id + ':' + r;
        const occ = ctx.occupied[k];
        h += '<option value="' + esc(k) + '"' + (k === selected ? ' selected' : '') + '>' + esc((multi ? u.code + ' ' : '') + r) + (occ ? ' (occupied: ' + esc(occ) + ')' : '') + '</option>';
      }
      if (multi) h += '</optgroup>';
    }
    return h;
  }

  function build() {
    if (modal) return;
    modal = document.createElement('div');
    modal.id = 'boardImportView';
    modal.className = 'bi-view';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'biTitle');
    modal.innerHTML =
      '<div class="bi-bar"><button type="button" class="bi-close" id="biClose" aria-label="Close Scan / Import">\u2190 Board</button>' +
      '<h2 id="biTitle">Scan / Import Board</h2><span class="bi-step" id="biStep">Step 1 of 2</span></div>' +
      '<div class="bi-body">' +
      '<section id="biStep1">' +
      '<p class="bi-privacy">Processed 100% on this device. Nothing is uploaded, and full names, MRNs, DOBs and dates are removed before the review screen.</p>' +
      '<div class="bi-tabs" role="tablist" aria-label="Import source">' +
      '<button type="button" role="tab" id="biTabPaste" data-tab="paste" aria-selected="true">Paste board text</button>' +
      '<button type="button" role="tab" id="biTabPhoto" data-tab="photo" aria-selected="false">Scan photo</button></div>' +
      '<div id="biPanePaste" role="tabpanel">' +
      '<p class="bi-tip"><strong>iPhone tip:</strong> snap a photo of the board in Camera or Photos, tap the Live Text icon, then Copy \u2192 Paste here.<br>Works for printed boards and neat handwriting. Recommended.</p>' +
      '<label class="bi-lab" for="biText">Board text</label>' +
      '<textarea id="biText" rows="9" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Paste the board here, e.g.\n212  Smith, Jane  32 yo  G2P1  39w2d  GBS neg  IOL pit"></textarea>' +
      '<div class="bi-actions"><button type="button" class="bi-primary" id="biParse">Parse &amp; Scrub PHI</button>' +
      '<button type="button" class="bi-secondary" id="biClearText">Clear text</button></div>' +
      '<p class="bi-msg" id="biPasteMsg" role="status" hidden></p></div>' +
      '<div id="biPanePhoto" role="tabpanel" hidden>' +
      '<p class="bi-badge">Processed 100% on this device \u2014 photo never leaves your phone, Patient Name column skipped.</p>' +
      '<p class="bi-tip"><strong>Supports both:</strong> printed Epic OB Hospitalist sheets (full page or zoomed 4+ rows, even tilted/shadowed) <em>and</em> Epic Haiku iPhone screenshots. Names are masked or converted to 2-letter initials on-device.</p>' +
      '<div class="bi-photo-btns">' +
      '<label class="bi-file bi-file-cam" for="biPhoto">Take Photo<input id="biPhoto" type="file" accept="image/*" capture="environment"></label>' +
      '<label class="bi-file bi-file-lib" for="biPhotoChoose">Choose Photo<input id="biPhotoChoose" type="file" accept="image/*"></label>' +
      '</div>' +
      '<div id="biOcrProg" class="bi-prog" hidden><div class="bi-prog-bar"><div id="biOcrBar" class="bi-prog-fill"></div></div><p id="biOcrProgTxt" class="bi-prog-txt" role="status"></p></div>' +
      '<div id="biPhotoPrev" class="bi-photo" hidden><img id="biPhotoImg" alt="Masked board preview (Patient Name column redacted, stays on device)"></div>' +
      '<p class="bi-msg" id="biPhotoMsg" role="status"></p>' +
      '<div class="bi-actions"><button type="button" class="bi-secondary" id="biUseLive">Use Paste / Live Text instead</button></div>' +
      '</div></section>' +
      '<section id="biStep2" hidden>' +
      '<p class="bi-banner" id="biBanner" role="status"></p>' +
      '<p class="bi-diag" id="biDiag" hidden></p>' +
      '<fieldset class="bi-mode"><legend>How to apply</legend>' +
      '<label><input type="radio" name="biApplyMode" value="merge" checked> <span><strong>Merge with current board</strong> (updates matched rooms, keeps other rooms)</span></label>' +
      '<label><input type="radio" name="biApplyMode" value="replace"> <span><strong>Replace entire board</strong> (removes everyone now on the board)</span></label></fieldset>' +
      '<div id="biRows" class="bi-rows"></div>' +
      '<p class="bi-msg" id="biApplyMsg" role="status" hidden></p>' +
      '</div>' +
      '<div class="bi-foot" id="biFoot" hidden><button type="button" class="bi-secondary" id="biBack">\u2190 Back</button>' +
      '<button type="button" class="bi-primary" id="biApply">Apply to Board</button></div>';
    // keep the footer outside the scrolling body
    const foot = modal.querySelector('#biFoot');
    document.body.appendChild(modal);
    modal.appendChild(foot);

    $('biClose').onclick = close;
    $('biTabPaste').onclick = () => setTab('paste');
    $('biTabPhoto').onclick = () => setTab('photo');
    $('biClearText').onclick = () => { $('biText').value = ''; $('biText').focus(); };
    $('biParse').onclick = () => parseFrom($('biText').value, 'biPasteMsg');
    $('biUseLive').onclick = () => { setTab('paste'); $('biText').focus(); };
    $('biPhoto').onchange = onPhoto;
    $('biPhotoChoose').onchange = onPhoto;
    $('biBack').onclick = () => showStep(1);
    $('biApply').onclick = apply;
    modal.addEventListener('change', onEdit);
    modal.addEventListener('input', onEdit);
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !modal.hidden) close(); });
  }

  function setTab(t) {
    tab = t;
    $('biTabPaste').setAttribute('aria-selected', String(t === 'paste'));
    $('biTabPhoto').setAttribute('aria-selected', String(t === 'photo'));
    $('biPanePaste').hidden = t !== 'paste';
    $('biPanePhoto').hidden = t !== 'photo';
    if (t === 'photo') checkOcr();
  }

  function ocrSupported() { return !!(self.OBEpicOCR && typeof self.OBEpicOCR.scanEpicPhoto === 'function'); }
  function checkOcr() {
    const msg = $('biPhotoMsg');
    if (!ocrSupported()) {
      msg.textContent = 'On-device Epic OCR engine did not load. Reload or use Paste board text.';
      msg.className = 'bi-msg warn';
    } else if (!msg.textContent) {
      msg.textContent = 'Take a photo of the Epic OB Hospitalist printout or choose one from your Photos. First scan loads the local offline OCR model (~6 MB, cached on device).';
      msg.className = 'bi-msg';
    }
  }
  async function onPhoto(ev) {
    const input = ev.target;
    const f = input.files && input.files[0];
    if (!f) return;
    const msg = $('biPhotoMsg');
    const prog = $('biOcrProg');
    const bar = $('biOcrBar');
    const progTxt = $('biOcrProgTxt');
    if (!ocrSupported()) { checkOcr(); return; }
    $('biPhotoPrev').hidden = true;
    $('biPhotoImg').removeAttribute('src');
    msg.textContent = '';
    msg.className = 'bi-msg';
    prog.hidden = false;
    bar.style.width = '4%';
    progTxt.textContent = 'Preparing photo on device...';
    try {
      const ctx = context();
      const res = await self.OBEpicOCR.scanEpicPhoto(f, ctx, (pct, status) => {
        bar.style.width = Math.max(4, Math.min(100, Math.round(pct * 100))) + '%';
        progTxt.textContent = status;
      });
      if (res.maskedPreviewUrl) {
        $('biPhotoImg').src = res.maskedPreviewUrl;
        $('biPhotoPrev').hidden = false;
      }
      prog.hidden = true;
      if (!res.rows || !res.rows.length) {
        msg.textContent = 'No patient rows were detected in the table. Try a flatter, well-lit photo of the full printed sheet.';
        msg.className = 'bi-msg warn';
        return;
      }
      parsed = { rows: res.rows, banner: res.banner, diag: res.diag || '', epicOcr: true };
      rows = res.rows;
      applyMode = 'merge';
      renderReview(ctx);
      showStep(2);
    } catch (e) {
      prog.hidden = true;
      msg.textContent = (e && e.message) ? e.message : 'Could not read the Epic sheet photo on this device. Try a flatter, sharper photo.';
      msg.className = 'bi-msg warn';
    } finally {
      try { input.value = ''; } catch (e) {}
    }
  }

  function parseFrom(text, msgId) {
    const msg = $(msgId);
    if (!String(text || '').trim()) { msg.hidden = false; msg.textContent = 'Paste or type the board text first.'; msg.className = 'bi-msg warn'; return; }
    const ctx = context();
    parsed = P.parseBoardText(text, ctx);
    rows = parsed.rows;
    if (!rows.length) { msg.hidden = false; msg.textContent = 'No patient rows were found. Start each row with the room (e.g. 212, 2N 212, LD 7).'; msg.className = 'bi-msg warn'; return; }
    msg.hidden = true;
    applyMode = 'merge';
    renderReview(ctx);
    showStep(2);
  }

  function showStep(n) {
    step = n;
    $('biStep1').hidden = n !== 1;
    $('biStep2').hidden = n !== 2;
    $('biFoot').hidden = n !== 2;
    $('biStep').textContent = 'Step ' + n + ' of 2';
    modal.scrollTop = 0;
  }

  const MODES = [['labor', 'Labor'], ['antepartum', 'Antepartum'], ['postpartum', 'Postpartum']];
  function renderReview(ctx) {
    ctx = ctx || context();
    P.markOccupied(rows, ctx);
    $('biBanner').textContent = parsed.banner;
    const diagEl = $('biDiag');
    if (diagEl) {
      if (parsed.diag) { diagEl.textContent = parsed.diag; diagEl.hidden = false; }
      else { diagEl.textContent = ''; diagEl.hidden = true; }
    }
    modal.querySelectorAll('input[name="biApplyMode"]').forEach(r => { r.checked = r.value === applyMode; });
    let h = '';
    rows.forEach((r, i) => {
      const flags = [];
      if (r.occupiedBy && applyMode === 'merge') flags.push(r.sameInitials ? 'Room already has ' + r.occupiedBy + ' (same initials: will update)' : 'Room occupied by ' + r.occupiedBy + ' \u2014 merge will replace that patient');
      if (r.dup) flags.push('Room appears more than once in this import');
      for (const n of r.notes || []) flags.push(n);
      if (!P_initialsOk(r.initials)) flags.push('Initials must be 2\u20134 letters');
      h += '<article class="bi-row' + (r.include ? '' : ' skipped') + (r.occupiedBy && applyMode === 'merge' ? ' occupied' : '') + '" data-i="' + i + '">' +
        '<div class="bi-row-top"><label class="bi-inc"><input type="checkbox" data-f="include"' + (r.include ? ' checked' : '') + '> Include</label>' +
        '<span class="bi-row-n">Row ' + (i + 1) + (r.roomRaw ? ' \u00b7 ' + esc(r.roomRaw) : '') + '</span></div>' +
        (r.epic ? (function (e) {
          const chips = [];
          if (e.attending) chips.push('Attg ' + e.attending);
          if (e.bloodType) chips.push(e.bloodType);
          if (e.bp) chips.push('BP ' + e.bp);
          if (e.wbc) chips.push('WBC ' + e.wbc);
          if (e.hgb) chips.push('Hgb ' + e.hgb);
          if (e.bmi) chips.push('BMI ' + e.bmi);
          if (e.delType) chips.push(e.delType);
          return chips.length ? '<div class="bi-chips">' + chips.map(c => '<span class="bi-chip">' + esc(c) + '</span>').join('') + '</div>' : '';
        })(r.epic) : '') +
        '<div class="bi-grid">' +
        '<label class="bi-f bi-room"><span>Room</span><select data-f="key">' + roomOptions(ctx, r.key) + '</select></label>' +
        '<label class="bi-f"><span>Initials</span><input data-f="initials" type="text" maxlength="6" autocapitalize="characters" autocomplete="off" value="' + esc(r.initials) + '"></label>' +
        '<label class="bi-f"><span>Age</span><input data-f="age" type="text" inputmode="numeric" maxlength="3" value="' + esc(r.age) + '"></label>' +
        '<label class="bi-f"><span>G/P</span><input data-f="gp" type="text" autocomplete="off" value="' + esc(P.gpLabel(r.gp)) + '"></label>' +
        '<label class="bi-f"><span>EGA</span><input data-f="ga" type="text" autocomplete="off" value="' + esc(r.ga) + '"></label>' +
        '<label class="bi-f"><span>GBS</span><select data-f="gbs"><option value="">\u2014</option><option value="pos"' + (r.gbs === 'pos' ? ' selected' : '') + '>GBS+</option><option value="neg"' + (r.gbs === 'neg' ? ' selected' : '') + '>GBS\u2212</option><option value="unknown"' + (r.gbs === 'unknown' ? ' selected' : '') + '>Unknown</option></select></label>' +
        '<div class="bi-f bi-modes"><span>Mode</span><div class="bi-seg" role="group" aria-label="Mode">' +
        MODES.map(m => '<button type="button" data-mode="' + m[0] + '" aria-pressed="' + (r.mode === m[0]) + '">' + m[1] + '</button>').join('') + '</div></div>' +
        '</div>' +
        '<label class="bi-f bi-sum"><span>Plan / status (scrubbed)</span><input data-f="summary" type="text" maxlength="200" autocomplete="off" value="' + esc(r.summary) + '"></label>' +
        (flags.length ? '<ul class="bi-flags">' + flags.map(f => '<li>' + esc(f) + '</li>').join('') + '</ul>' : '') +
        '</article>';
    });
    $('biRows').innerHTML = h;
    const n = rows.filter(r => r.include).length;
    $('biApply').textContent = 'Apply to Board (' + n + ')';
  }
  function P_initialsOk(v) { const s = String(v || '').replace(/[\s.]/g, '').toUpperCase(); return !s || /^[A-Z]{2,4}\d{0,2}$/.test(s); }

  function normGpIn(v) {
    const t = String(v || '').trim();
    let m = t.match(/^G\s*(\d{1,2})\s*P\s*(\d{1,2})$/i) || t.match(/^(\d{1,2})\s*[\/\-]\s*(\d{1,2})$/);
    if (m) return (+m[1]) + '/' + (+m[2]);
    m = t.match(/^G\s*(\d{1,2})$/i); if (m) return (+m[1]) + '/0';
    return t;
  }
  function onEdit(ev) {
    const t = ev.target;
    if (t.name === 'biApplyMode') { applyMode = t.value; renderReview(); return; }
    if (t.dataset && t.dataset.mode) {
      const card = t.closest('.bi-row'); const r = rows[+card.dataset.i];
      r.mode = t.dataset.mode;
      card.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === r.mode)));
      return;
    }
    const f = t.dataset && t.dataset.f;
    if (!f) return;
    const card = t.closest('.bi-row'); if (!card) return;
    const r = rows[+card.dataset.i];
    if (f === 'include') { r.include = t.checked; card.classList.toggle('skipped', !r.include); $('biApply').textContent = 'Apply to Board (' + rows.filter(x => x.include).length + ')'; return; }
    if (f === 'key') { r.key = t.value; r.notes = (r.notes || []).filter(n => !/^Room |^No room/.test(n)); r.assumed = null; if (ev.type === 'change') renderReview(); return; }
    if (f === 'gp') { if (ev.type === 'change') r.gp = normGpIn(t.value); else r._gpRaw = t.value; return; }
    if (f === 'initials') { r.initials = String(t.value || '').replace(/[\s.]/g, '').toUpperCase(); if (r.initials && !r.include && ev.type === 'change') { r.include = true; } if (ev.type === 'change') renderReview(); return; }
    r[f] = t.value;
  }

  function apply() {
    // commit any in-progress G/P edits
    modal.querySelectorAll('.bi-row').forEach(card => {
      const r = rows[+card.dataset.i];
      const gp = card.querySelector('[data-f="gp"]'); if (gp) r.gp = normGpIn(gp.value);
      const ini = card.querySelector('[data-f="initials"]'); if (ini) r.initials = String(ini.value || '').replace(/[\s.]/g, '').toUpperCase();
      const sm = card.querySelector('[data-f="summary"]'); if (sm) r.summary = P.tidySummary(sm.value);
    });
    const chosen = rows.filter(r => r.include);
    const bad = chosen.filter(r => !/^[A-Z]{2,4}\d{0,2}$/.test(r.initials));
    const msg = $('biApplyMsg');
    if (!chosen.length) { msg.hidden = false; msg.textContent = 'No rows are included.'; msg.className = 'bi-msg warn'; return; }
    if (bad.length) { msg.hidden = false; msg.textContent = 'Every included row needs initials of 2\u20134 letters (e.g. JS). Fix or uncheck those rows.'; msg.className = 'bi-msg warn'; return; }
    if (applyMode === 'replace' && !confirm('Replace the entire board with the ' + chosen.length + ' included row' + (chosen.length === 1 ? '' : 's') + '? Everyone now on the board will be removed.')) return;
    const res = B.importRows(rows, applyMode, context().validKeys);
    close();
    B.showToast((applyMode === 'replace' ? 'Board replaced: ' : 'Merged: ') + res.applied + ' patient' + (res.applied === 1 ? '' : 's') + ' from the imported board.' + (res.skipped ? ' ' + res.skipped + ' skipped.' : ''));
  }

  function open() {
    build();
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('bi-open');
    showStep(1);
    setTab(tab);
    $('biClose').focus({ preventScroll: true });
  }
  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('bi-open');
    if (photoUrl) { try { URL.revokeObjectURL(photoUrl); } catch (e) {} photoUrl = null; }
    const img = $('biPhotoImg'); if (img) img.removeAttribute('src');
    // Do not keep pasted board text or photo text around after closing.
    ['biText', 'biOcrText'].forEach(id => { const el = $(id); if (el) el.value = ''; });
    const ph = $('biPhoto'); if (ph) ph.value = '';
    const ph2 = $('biPhotoChoose'); if (ph2) ph2.value = '';
    if ($('biOcrProg')) $('biOcrProg').hidden = true;
    parsed = null; rows = [];
    if ($('biRows')) $('biRows').innerHTML = '';
    B.render();
    const b = $('boardImportBtn'); if (b) b.focus({ preventScroll: true });
    void lastFocus;
  }
  function bind() {
    const btn = $('boardImportBtn');
    if (btn) btn.onclick = open;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
  self.OBBoardImportUI = { open: open, close: close, context: context };
})();
