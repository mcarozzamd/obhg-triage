/* v92 (1 Jan 2027): OB/GYN clinical search for Browse guidelines.
 * Ranks Guideline Cards and Flow Diagrams together. Offline, no storage, no network.
 * Reads js/content.js items and js/display-names.js rows; never edits clinical content.
 * Flow diagrams carry only a title, so each diagram also inherits its companion card's
 * text and aliases (diagram.card), which lets a drug or synonym surface the flow too. */
(function (root) {
  'use strict';

  // ---------- normalization ----------
  const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4' };
  const ORD = { '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth' };
  const STOP = new Set(['for', 'in', 'of', 'with', 'the', 'a', 'an', 'and', 'to', 'on', 'at', 'or', 'by', 'from', 'is']);
  // Whole-query rewrites applied before tokenizing (compact spellings clinicians type).
  const REWRITE = [
    [/\bmgso4\b/g, 'magnesium sulfate'], [/\bmgso\b/g, 'magnesium sulfate'],
    [/\bmag\s*sulf(?:ate)?\b/g, 'magnesium sulfate'],
    [/\bpree?\s*-?\s*e\b/g, 'preeclampsia'], [/\bpre\s+e\b/g, 'preeclampsia'],
    [/\bpre\s*-?\s*eclampsia\b/g, 'preeclampsia'],
    [/\bc\s*\/\s*s\b/g, 'cesarean'],
    [/\ba-ok\b/g, 'aok']
  ];
  function base(s) {
    let t = String(s == null ? '' : s).toLowerCase()
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/[\u2018\u2019]/g, "'");
    for (const [re, rep] of REWRITE) t = t.replace(re, rep);
    return t;
  }
  function tokens(s) {
    const t = base(s).replace(/[^a-z0-9+]+/g, ' ').trim();
    if (!t) return [];
    return t.split(/\s+/).map(w => ORD[w] || w).map(w => ROMAN[w] && w.length <= 3 ? ROMAN[w] : w);
  }
  function normTokens(s) { return tokens(s); }
  const flat = s => tokens(s).join('');

  // ---------- synonym groups ----------
  // Each group: phrases that mean the same clinical thing, plus the content ids the group points to.
  // Every id below was checked against js/content.js. A group only boosts ids that exist at load time.
  const GROUPS = [
    // Hypertensive disorders
    { k: ['pec', 'pre-e', 'pree', 'preeclampsia', 'pre eclampsia', 'severe features', 'hellp', 'chtn', 'ghtn', 'gestational hypertension', 'chronic hypertension', 'hypertensive', 'hypertension', 'severe bp', 'severe range bp', 'acute severe hypertension', 'severe hypertension', 'bp'], ids: ['ANT-04', 'FD-ANT-04'], w: 1 },
    { k: ['eclampsia', 'eclamptic', 'eclamptic seizure', 'seizure'], ids: ['ANT-11', 'FD-ANT-11'], w: 1 },
    { k: ['mag', 'magnesium', 'magnesium sulfate', 'mgso4'], ids: ['ANT-11', 'FD-ANT-11', 'ANT-04', 'FORMULARY'], w: 0.8 },
    { k: ['labetalol', 'nifedipine', 'procardia', 'hydralazine'], ids: ['ANT-04', 'FD-ANT-04'], w: 0.9 },
    // Hemorrhage
    { k: ['pph', 'hemorrhage', 'postpartum hemorrhage', 'bleeding', 'postpartum bleeding', 'qbl', 'ebl', 'blood loss'], ids: ['PP-01', 'FD-PP-01'], w: 1 },
    { k: ['txa', 'tranexamic', 'tranexamic acid', 'hemabate', 'carboprost', 'methergine', 'methylergonovine', 'bakri', 'jada', 'mtp', 'massive transfusion', 'atony', 'uterine atony'], ids: ['PP-01', 'FD-PP-01'], w: 1 },
    { k: ['uterine inversion', 'inversion'], ids: ['PP-01', 'FD-PP-01'], w: 0.7 },
    { k: ['dic'], ids: ['SYS-05', 'FD-SYS-05', 'PP-01'], w: 0.6 },
    // Labor, induction and emergencies
    { k: ['sd', 'shoulder', 'shoulder dystocia', 'mcroberts', 'rubin', 'woods', 'zavanelli', 'turtle sign'], ids: ['LND-06', 'FD-LND-06'], w: 1 },
    { k: ['pit', 'pitocin', 'oxytocin'], ids: ['LND-02', 'LND-03', 'PP-01'], w: 0.6 },
    { k: ['tachysystole'], ids: ['LND-01', 'LND-03'], w: 0.8 },
    { k: ['cook', 'cook balloon', 'foley', 'foley balloon', 'ripening', 'cervical ripening', 'iol', 'induction', 'induction of labor', 'cytotec', 'misoprostol'], ids: ['LND-03'], w: 0.9 },
    { k: ['tolac', 'vbac', 'trial of labor', 'labor after cesarean'], ids: ['LND-08'], w: 1 },
    { k: ['cord prolapse', 'prolapse', 'prolapsed cord'], ids: ['LND-09', 'FD-LND-09'], w: 1 },
    { k: ['rupture', 'uterine rupture', 'uterine dehiscence'], ids: ['LND-10', 'FD-LND-10'], w: 1 },
    { k: ['afe', 'amniotic fluid embolism', 'a-ok', 'aok'], ids: ['SYS-05', 'FD-SYS-05'], w: 1 },
    { k: ['cat 2', 'cat ii', 'category 2', 'category ii', 'cat 3', 'cat iii', 'category 3', 'category iii', 'efm', 'fht', 'fhr', 'fetal heart rate', 'decel', 'deceleration', 'decelerations', 'tracing', 'amnioinfusion'], ids: ['LND-01', 'FD-LND-01'], w: 1 },
    { k: ['breech', 'ecv', 'external cephalic version'], ids: ['LND-11', 'FD-LND-11'], w: 0.6 },
    { k: ['forceps', 'vacuum', 'operative vaginal', 'ovd', 'assisted vaginal'], ids: ['LND-07'], w: 1 },
    { k: ['oas', 'oasi', 'oasis', 'laceration', '3rd degree', 'third degree', '4th degree', 'fourth degree', 'perineal'], ids: ['LND-07', 'LND-06'], w: 0.8 },
    { k: ['labor arrest', 'arrest of labor', 'labor progress', 'protracted'], ids: ['LND-02', 'FD-LND-02'], w: 0.9 },
    // ROM, infection and preterm
    { k: ['pprom', 'prom', 'srom', 'arom', 'rom', 'rom plus', 'amnisure', 'rupture of membranes', 'latency'], ids: ['ANT-01', 'FD-ANT-01'], w: 1 },
    { k: ['gbs', 'group b', 'group b strep', 'group b streptococcus'], ids: ['LND-05', 'FD-LND-05'], w: 1 },
    { k: ['pcn', 'penicillin', 'ampicillin', 'cefazolin', 'clinda', 'clindamycin', 'vancomycin', 'penicillin allergy', 'gbs prophylaxis'], ids: ['LND-05', 'FD-LND-05'], w: 0.7 },
    { k: ['chorio', 'chorioamnionitis', 'iai', 'intraamniotic infection', 'triple i'], ids: ['LND-04', 'FD-LND-04'], w: 1 },
    { k: ['sepsis', 'septic', 'maternal sepsis', 'sepsis fluids', 'qsofa'], ids: ['SYS-03', 'FD-SYS-03', 'SYS-01'], w: 1 },
    { k: ['endometritis'], ids: ['ANT-UTI', 'FD-ANT-UTI'], w: 0.6 },
    { k: ['ptl', 'preterm labor', 'tocolysis', 'tocolytic', 'indomethacin', 'terbutaline'], ids: ['ANT-02', 'FD-ANT-02'], w: 1 },
    { k: ['betamethasone', 'bmz', 'steroids', 'antenatal corticosteroids', 'corticosteroids'], ids: ['ANT-06'], w: 1 },
    { k: ['cerclage', 'short cervix', 'progesterone', 'cervical insufficiency'], ids: ['ANT-03'], w: 1 },
    { k: ['cesarean antibiotics', 'cesarean prophylaxis', 'c section antibiotics'], ids: ['ANT-CSABX'], w: 0.9 },
    // Maternal-fetal, antepartum, GYN / ED
    { k: ['fgr', 'iugr', 'growth restriction'], ids: ['ANT-10', 'ANT-09'], w: 0.9 },
    { k: ['gdm', 'diabetes', 'gestational diabetes', 'insulin', 'insulin drip'], ids: ['ANT-05', 'FD-ANT-05'], w: 1 },
    { k: ['cholestasis', 'icp', 'bile acids'], ids: ['ANT-10'], w: 1 },
    { k: ['vte', 'dvt', 'pe', 'pulmonary embolism', 'deep vein thrombosis', 'lovenox', 'enoxaparin', 'heparin', 'anticoagulation', 'blood clot'], ids: ['SYS-02', 'SYS-02-EXP', 'FD-SYS-02'], w: 1 },
    { k: ['ectopic', 'pul', 'pregnancy of unknown location', 'mtx', 'methotrexate'], ids: ['GYNB-01', 'FD-GYN-01', 'GYN-01'], w: 1 },
    { k: ['rhogam', 'rh', 'anti-d', 'anti d', 'kleihauer', 'kb', 'kleihauer betke', 'alloimmunization', 'rh negative'], ids: ['FORMULARY', 'ANT-TRAUMA'], w: 0.8 },
    { k: ['hyperemesis', 'hg', 'nausea', 'vomiting', 'nvp'], ids: ['ANT-08', 'FD-ANT-08'], w: 1 },
    { k: ['aub', 'abnormal uterine bleeding', 'vaginal bleeding'], ids: ['GYNB-02', 'FD-GYNB-02'], w: 1 },
    { k: ['adnexal', 'torsion', 'ovarian torsion', 'ovarian', 'adnexal mass'], ids: ['GYNB-04', 'FD-GYNB-04', 'GYNB-05'], w: 1 },
    { k: ['tubo-ovarian', 'tubo ovarian', 'toa', 'pid', 'pelvic inflammatory disease'], ids: ['GYNB-03'], w: 1 },
    { k: ['sti', 'stis', 'std'], ids: ['ANT-STI', 'FD-ANT-STI'], w: 1 },
    { k: ['syphilis', 'rpr'], ids: ['ANT-SYPH', 'ANT-STI'], w: 1 },
    { k: ['hiv'], ids: ['ANT-STI', 'FD-ANT-STI'], w: 0.7 },
    { k: ['hsv', 'herpes'], ids: ['ANT-STI', 'FD-ANT-STI'], w: 1 },
    { k: ['maternal arrest', 'cardiac arrest', 'maternal cardiac arrest', 'resuscitative hysterotomy', 'perimortem', 'perimortem cesarean', 'cpr', 'acls', 'bls', 'code blue', 'nrp', 'neonatal resuscitation'], ids: ['SYS-04', 'FD-SYS-04'], w: 1 },
    { k: ['anemia', 'iron', 'transfusion'], ids: ['PP-02'], w: 0.8 },
    { k: ['thrombocytopenia', 'itp', 'low platelets'], ids: ['GYNB-02', 'ANT-04'], w: 0.6 },
    { k: ['uti', 'pyelo', 'pyelonephritis', 'cystitis', 'flank pain'], ids: ['ANT-UTI', 'FD-ANT-UTI', 'GYNB-06'], w: 1 },
    { k: ['asthma'], ids: ['FORMULARY', 'ANT-11'], w: 0.5 },
    { k: ['thyroid', 'tsh'], ids: ['GYNB-10', 'ANT-08'], w: 0.5 },
    { k: ['trauma', 'mvc', 'mva', 'fall', 'motor vehicle'], ids: ['ANT-TRAUMA', 'FD-ANT-TRAUMA'], w: 1 },
    { k: ['iufd', 'stillbirth', 'fetal demise', 'demise', 'nonviable', 'non viable'], ids: ['LND-11', 'FD-LND-11'], w: 1 },
    { k: ['accreta', 'placenta accreta', 'pas'], ids: ['ANT-07', 'FD-ANT-07'], w: 1 },
    { k: ['vasa previa', 'vasa'], ids: ['ANT-VP'], w: 1 },
    { k: ['miscarriage', 'early pregnancy loss', 'sab'], ids: ['GYN-02'], w: 1 },
    { k: ['molar', 'gtd'], ids: ['GYNB-10'], w: 1 },
    { k: ['substance use', 'opioid', 'methamphetamine', 'moud'], ids: ['ANT-SUD', 'FD-ANT-SUD'], w: 0.9 },
    { k: ['iud', 'implant'], ids: ['GYNB-07'], w: 0.9 },
    { k: ['critical care', 'icu'], ids: ['SYS-01'], w: 0.8 }
  ];

  // ---------- fuzzy ----------
  function lev(a, b) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return 2;
    let prev = Array.from({ length: lb + 1 }, (_, j) => j);
    for (let i = 1; i <= la; i++) {
      const cur = [i];
      for (let j = 1; j <= lb; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[lb];
  }
  // Optimal string alignment distance (counts a transposition as one edit), capped at 2.
  function osa(a, b) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 2) return 3;
    const d = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
    for (let i = 0; i <= la; i++) d[i][0] = i;
    for (let j = 0; j <= lb; j++) d[0][j] = j;
    for (let i = 1; i <= la; i++) for (let j = 1; j <= lb; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[la][lb];
  }
  // Typo tolerance: 1 edit for words of 5+ letters; 2 edits only for long words (8+ letters),
  // same first letter, e.g. hemorage -> hemorrhage.
  function typoMatch(t, w) {
    if (t.length < 5 || w.length < 4) return false;
    if (lev(t, w) <= 1) return true;
    return t.length >= 8 && w.length >= 7 && t[0] === w[0] && osa(t, w) <= 2;
  }
  function singular(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(ses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  // ---------- index ----------
  function buildIndex(content, displayNames) {
    const items = (content && content.items) || [];
    const byId = {};
    for (const it of items) byId[it.id] = it;
    const dn = (displayNames && displayNames.byId) || {};
    const nameOf = it => (displayNames && typeof displayNames.title === 'function') ? displayNames.title(it) : it.title;
    const docs = items.map(it => {
      const row = dn[it.id] || {};
      const comp = it.kind === 'diagram' && it.card ? byId[it.card] : null;
      const compRow = comp ? (dn[comp.id] || {}) : {};
      const titles = [nameOf(it), it.title, row.name].filter(Boolean);
      const aliases = [].concat(row.aliases || [], row.codes || [], compRow.aliases || []);
      const bodyParts = [it.text || ''];
      if (comp) bodyParts.push(nameOf(comp), comp.title || '', comp.text || '');
      const titleStr = titles.join(' ');
      const aliasStr = aliases.join(' ');
      const bodyStr = bodyParts.join(' ');
      const titleTok = tokens(titleStr), aliasTok = tokens(aliasStr), bodyTok = tokens(bodyStr);
      return {
        item: it, id: it.id, kind: it.kind === 'diagram' ? 'diagram' : 'card',
        companion: comp ? comp.id : (it.kind === 'diagram' ? null : null),
        titles, titleTok, aliasTok, bodyTok,
        titleFlat: titleTok.join(' '), aliasFlat: aliasTok.join(' '), bodyFlat: bodyTok.join(' '),
        titleWords: new Set(titleTok), aliasWords: new Set(aliasTok), bodyWords: new Set(bodyTok),
        allWords: Array.from(new Set(titleTok.concat(aliasTok, bodyTok)))
      };
    });
    const ids = new Set(items.map(i => i.id));
    const groups = GROUPS.map(g => ({
      phrases: g.k.map(p => ({ raw: p, tok: tokens(p), flat: flat(p) })),
      ids: g.ids.filter(id => ids.has(id)),
      w: g.w == null ? 1 : g.w
    })).filter(g => g.ids.length);
    return { docs, groups, ids, byId };
  }

  // phrase containment on token arrays (whole tokens)
  function hasPhrase(hayFlatSpaced, phraseTok) {
    if (!phraseTok.length) return false;
    return (' ' + hayFlatSpaced + ' ').includes(' ' + phraseTok.join(' ') + ' ');
  }

  function queryGroups(idx, qTok, qFlat) {
    const hits = [];
    for (const g of idx.groups) {
      let matched = null;
      for (const p of g.phrases) {
        if (!p.tok.length) continue;
        if (p.tok.length === 1 && p.tok[0].length <= 3) {
          if (qTok.includes(p.tok[0])) { matched = p; break; }
        } else if (hasPhrase(qTok.join(' '), p.tok) || (qTok.length === 1 && qFlat === p.flat)) { matched = p; break; }
      }
      // fuzzy on a single-word query against single-word group keys (>=5 chars)
      if (!matched && qTok.length === 1 && qTok[0].length >= 5) {
        for (const p of g.phrases) {
          if (p.tok.length === 1 && typoMatch(qTok[0], p.tok[0])) { matched = p; break; }
        }
      }
      if (matched) hits.push({ g, phrase: matched.raw });
    }
    return hits;
  }

  function termIn(doc, t) {
    const ts = singular(t);
    const check = set => set.has(t) || set.has(ts);
    if (check(doc.titleWords)) return 'title';
    if (check(doc.aliasWords)) return 'alias';
    if (check(doc.bodyWords)) return 'body';
    if (t.length >= 4) {
      // prefix / substring within longer words (e.g. "hemorrh" ), and de-hyphenated joins
      for (const w of doc.titleWords) if (w.startsWith(t)) return 'title';
      for (const w of doc.aliasWords) if (w.startsWith(t)) return 'alias';
      if (doc.bodyFlat.replace(/ /g, '').includes(t) && t.length >= 5) return 'body';
      for (const w of doc.bodyWords) if (w.startsWith(t)) return 'body';
    }
    return null;
  }
  function fuzzyIn(doc, t) {
    if (t.length < 5) return null;
    const ts = singular(t);
    for (const w of doc.allWords) {
      if (w.length < 4) continue;
      if (typoMatch(t, w) || typoMatch(ts, singular(w))) return w;
    }
    return null;
  }

  function search(query, content, displayNames, opts) {
    const idx = (opts && opts.index) || buildIndex(content, displayNames);
    const raw = String(query == null ? '' : query).trim();
    if (!raw) return [];
    let qTok = tokens(raw);
    const qCompactId = raw.toUpperCase().replace(/\s+/g, '');
    const contentTerms = qTok.filter(t => !STOP.has(t));
    if (contentTerms.length) qTok = contentTerms;
    const qFlat = qTok.join('');
    const qSpaced = qTok.join(' ');
    const gh = queryGroups(idx, qTok, qFlat);
    const out = [];
    for (const doc of idx.docs) {
      let score = 0; const why = []; let via = null; let tier = 0;
      // 1. exact id
      if (doc.id.toUpperCase() === qCompactId || doc.id.toUpperCase().replace(/-/g, '') === qCompactId.replace(/-/g, '')) {
        score += 1000; tier = 5; why.push('id');
      }
      // 2. title phrase
      const titlePhrase = doc.titles.some(t => tokens(t).join(' ') === qSpaced);
      if (titlePhrase) { score += 600; tier = Math.max(tier, 4); why.push('title'); }
      else if (qTok.length >= 1 && qFlat.length >= 3 && hasPhrase(doc.titleFlat, qTok)) { score += 320; tier = Math.max(tier, 4); why.push('title phrase'); }
      else if (qTok.length === 1 && qFlat.length >= 4) {
        for (const t of doc.titles) { if (flat(t).includes(qFlat)) { score += 200; tier = Math.max(tier, 3); why.push('title'); break; } }
      }
      if (hasPhrase(doc.aliasFlat, qTok) && qFlat.length >= 2) { score += 260; tier = Math.max(tier, 3); why.push('alias'); }
      // 3. synonym groups
      let syn = 0;
      for (const h of gh) {
        const gi = h.g.ids.indexOf(doc.id);
        if (gi < 0) continue;
        const s = (220 - gi * 25) * h.g.w;
        if (s > syn) { syn = s; via = h.phrase; }
      }
      if (syn) { score += syn; tier = Math.max(tier, 3); why.push('synonym'); }
      // 4. term coverage
      let matched = 0, fuzzy = 0, titleHits = 0; const miss = [];
      for (const t of qTok) {
        const where = termIn(doc, t);
        if (where) { matched++; if (where !== 'body') titleHits++; continue; }
        const fz = fuzzyIn(doc, t);
        if (fz) { matched++; fuzzy++; if (!via) via = fz; continue; }
        miss.push(t);
      }
      if (qTok.length) {
        const cov = matched / qTok.length;
        if (matched === qTok.length) { score += 120 + titleHits * 40 - fuzzy * 30; tier = Math.max(tier, fuzzy ? 1 : 2); why.push(fuzzy ? 'fuzzy' : 'terms'); }
        else if (cov > 0 && qTok.length > 1) { score += cov * 40; }
        if (matched === 0 && !syn && !score) continue;
        if (qTok.length > 1 && cov < 0.5 && !syn && tier < 4) continue;
      }
      if (score <= 0) continue;
      // small preference: cards slightly ahead of their flow when otherwise equal is NOT wanted;
      // keep diagrams close to companion cards. Tiny boost for title hits already counted.
      out.push({ id: doc.id, kind: doc.kind, item: doc.item, score: Math.round(score * 10) / 10, tier, via: via && !titlePhrase ? via : null, why });
    }
    out.sort((a, b) => b.score - a.score || (a.kind === b.kind ? 0 : a.kind === 'card' ? -1 : 1) || a.id.localeCompare(b.id));
    return out;
  }

  const api = { buildIndex, search, tokens: normTokens, GROUPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClinicalSearch = api;
})(typeof self !== 'undefined' ? self : this);
