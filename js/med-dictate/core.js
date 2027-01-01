/* med-dictate/core.js — Standalone, zero-dependency offline medical dictation normalizer.
 * UMD module: exposes window.MedDictate in browsers and module.exports in Node/CommonJS.
 * 100% on-device, zero network calls, zero PHI storage. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) { module.exports = factory(); }
  else { root.MedDictate = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = '1.0.0';
  const PACKS = Object.create(null);
  const SITES = Object.create(null);

  const STRICT_NUM = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
    fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
  };
  const TENS_WORDS = {
    twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90
  };
  const GP_DIGIT = {
    zero: 0, oh: 0, o: 0, one: 1, won: 1, two: 2, to: 2, too: 2,
    three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9,
    '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9
  };

  const NAME_CUE_RE = /^(?:dr\.?|doctor|nurse|rn|cnm|midwife|hospitalist|private|np|pa|attending|md|do)$/i;

  const SAFE_ENGLISH = new Set([
    'patient', 'patients', 'normal', 'stable', 'started', 'starting', 'stopped', 'stopping',
    'placed', 'removed', 'removal', 'eligible', 'allowed', 'pending', 'waiting', 'check',
    'recheck', 'checked', 'continue', 'continued', 'continuing', 'follow', 'following',
    'delivery', 'delivered', 'delivering', 'vaginal', 'bleeding', 'pressure', 'pressures',
    'protocol', 'support', 'consent', 'workup', 'routine', 'comfortable', 'moving', 'active',
    'scheduled', 'planned', 'morning', 'evening', 'tonight', 'today', 'tomorrow', 'yesterday',
    'history', 'allergies', 'allergy', 'without', 'severe', 'features', 'chronic', 'gestational',
    'repeat', 'primary', 'persistent', 'category', 'tracing', 'spontaneous', 'rupture', 'membranes',
    'intact', 'perineum', 'negative', 'positive', 'unknown', 'requested', 'refused', 'declined',
    'admitted', 'admit', 'discharge', 'discharged', 'home', 'transfer', 'transferred', 'triage',
    'clinic', 'office', 'consult', 'update', 'updated', 'notes', 'review', 'reviewed', 'results',
    'mother', 'maternal', 'infant', 'fetal', 'heartbeat', 'monitor', 'monitoring', 'infusion',
    'infusing', 'running', 'bolus', 'loading', 'maintenance', 'orders', 'ordered', 'pharmacy',
    'cleared', 'clear', 'fluid', 'leaking', 'contractions', 'painful', 'cramping', 'headache',
    'vision', 'blurry', 'swelling', 'edema', 'protein', 'platelets', 'enzymes', 'creatinine',
    'magnesium', 'oxytocin', 'pitocin', 'cytotec', 'misoprostol', 'labetalol', 'hydralazine',
    'nifedipine', 'methergine', 'hemabate', 'carboprost', 'terbutaline', 'betamethasone',
    'cefazolin', 'ampicillin', 'gentamicin', 'clindamycin', 'dinoprostone', 'cervidil',
    'epidural', 'nitrous', 'preeclampsia', 'eclampsia', 'chorioamnionitis', 'abruption',
    'accreta', 'cerclage', 'meconium', 'cephalic', 'breech', 'effacement', 'dilation', 'station',
    'hospital', 'nursing', 'charge', 'oncoming', 'handoff', 'signout', 'change', 'changes',
    'second', 'minute', 'minutes', 'hours', 'hourly', 'before', 'after', 'during', 'through',
    'between', 'around', 'about', 'almost', 'nearly', 'still', 'already', 'ready', 'needed',
    'please', 'thanks', 'doctor', 'midwife', 'private', 'resident', 'student', 'family',
    'method', 'methods', 'manner', 'matter', 'better', 'letter', 'butter', 'water', 'winter',
    'summer', 'spring', 'strong', 'serum', 'happy', 'maggie', 'pitted', 'taken', 'pause',
    'general', 'genesis', 'scales', 'shuman', 'wyatt', 'kelley', 'ledley', 'leonard', 'ofori',
    'olsen', 'sehgal', 'pagette', 'cunningham', 'bingham', 'english', 'gillean', 'godley',
    'mason', 'mccain', 'greathouse', 'wilson', 'jayaprabhu', 'castellanos', 'bolinjkar',
    'calaway', 'kenny', 'lopez', 'nieves', 'reynolds', 'seifer', 'sharrock', 'waters',
    'steroids', 'induction', 'augment', 'augmentation', 'postpartum', 'antepartum', 'intrapartum',
    'preterm', 'postterm', 'singleton', 'twins', 'multiples', 'primip', 'multip', 'multipara',
    'primigravida', 'nulliparous', 'multiparous', 'cesarean', 'section', 'vacuum', 'forceps',
    'laceration', 'repair', 'repaired', 'sutured', 'hemorrhage', 'transfusion', 'anemia',
    'diabetes', 'insulin', 'hypertension', 'tachycardia', 'bradycardia', 'febrile', 'afebrile',
    'infection', 'sepsis', 'antibiotics', 'prophylaxis', 'heparin', 'enoxaparin', 'aspirin',
    'porcine', 'angioedema', 'anaphylaxis', 'bereavement', 'stillbirth', 'demise', 'ectopic',
    'ruptured', 'unruptured', 'ovarian', 'torsion', 'fibroid', 'cervix', 'cervical', 'uterus',
    'uterine', 'placenta', 'placental', 'previa', 'vasa', 'cord', 'prolapse', 'dystocia',
    'shoulder', 'estimated', 'quantitative', 'weight', 'ultrasound', 'biophysical', 'profile'
  ]);

  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function metaphone(word) {
    let s = String(word || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!s) return '';
    s = s.replace(/^(?:KN|GN|PN|AE|WR)/, m => m[1]).replace(/^X/, 'S').replace(/^WH/, 'W');
    s = s.replace(/PH/g, 'F').replace(/TCH/g, 'X').replace(/SH|SIO|SIA|TIO|TIA|CH/g, 'X')
         .replace(/TH/g, '0').replace(/CK/g, 'K').replace(/C(?=[IEY])/g, 'S').replace(/C/g, 'K')
         .replace(/Q/g, 'K').replace(/Z/g, 'S').replace(/V/g, 'F').replace(/G(?=[IEY])/g, 'J')
         .replace(/GH(?![AEIOU])/g, '').replace(/DG(?=[IEY])/g, 'J').replace(/D/g, 'T')
         .replace(/B$/, '').replace(/([A-Z])\1+/g, '$1');
    return (s[0] + s.slice(1).replace(/[AEIOUYHW]/g, '')).slice(0, 8);
  }

  function levenshtein(a, b) {
    a = String(a || '').toLowerCase(); b = String(b || '').toLowerCase();
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = new Array(n + 1), curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i; const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (ca === b.charCodeAt(j - 1) ? 0 : 1));
      }
      const tmp = prev; prev = curr; curr = tmp;
    }
    return prev[n];
  }

  function registerPack(name, pack) { if (name && pack) PACKS[name] = pack; }
  function registerSite(name, sitePack) { if (name && sitePack) SITES[name] = sitePack; }
  function getPack(name) { return PACKS[name] || null; }
  function getSite(name) { return SITES[name] || null; }

  function parseSpokenBPVal(words) {
    if (!words || !words.length) return null;
    if (words.length === 1 && /^\d{2,3}$/.test(words[0])) return +words[0];
    if (words[0] === 'one' || words[0] === 'two') {
      const h = words[0] === 'one' ? 100 : 200;
      if (words.length === 2) {
        if (words[1] === 'hundred') return h;
        if (TENS_WORDS[words[1]] != null) return h + TENS_WORDS[words[1]];
        if (STRICT_NUM[words[1]] != null && STRICT_NUM[words[1]] >= 10) return h + STRICT_NUM[words[1]];
        if (/^\d{2}$/.test(words[1])) return h + (+words[1]);
      } else if (words.length === 3) {
        if (words[1] === 'hundred') {
          if (TENS_WORDS[words[2]] != null) return h + TENS_WORDS[words[2]];
          if (STRICT_NUM[words[2]] != null) return h + STRICT_NUM[words[2]];
          if (/^\d{1,2}$/.test(words[2])) return h + (+words[2]);
        }
        if ((words[1] === 'oh' || words[1] === 'o' || words[1] === 'zero') && STRICT_NUM[words[2]] != null && STRICT_NUM[words[2]] < 10) return h + STRICT_NUM[words[2]];
        if (TENS_WORDS[words[1]] != null && STRICT_NUM[words[2]] != null && STRICT_NUM[words[2]] > 0 && STRICT_NUM[words[2]] < 10) return h + TENS_WORDS[words[1]] + STRICT_NUM[words[2]];
      } else if (words.length === 4 && words[1] === 'hundred') {
        const rest = words[2] === 'and' ? words.slice(3) : words.slice(2);
        if (rest.length === 1 && TENS_WORDS[rest[0]] != null) return h + TENS_WORDS[rest[0]];
        if (rest.length === 1 && STRICT_NUM[rest[0]] != null) return h + STRICT_NUM[rest[0]];
        if (rest.length === 2 && TENS_WORDS[rest[0]] != null && STRICT_NUM[rest[1]] != null && STRICT_NUM[rest[1]] < 10) return h + TENS_WORDS[rest[0]] + STRICT_NUM[rest[1]];
      } else if (words.length === 5 && words[1] === 'hundred' && words[2] === 'and') {
        if (TENS_WORDS[words[3]] != null && STRICT_NUM[words[4]] != null && STRICT_NUM[words[4]] < 10) return h + TENS_WORDS[words[3]] + STRICT_NUM[words[4]];
      }
    }
    if (words.length === 1 && TENS_WORDS[words[0]] != null) return TENS_WORDS[words[0]];
    if (words.length === 2 && TENS_WORDS[words[0]] != null && STRICT_NUM[words[1]] != null && STRICT_NUM[words[1]] > 0 && STRICT_NUM[words[1]] < 10) return TENS_WORDS[words[0]] + STRICT_NUM[words[1]];
    return null;
  }

  function parseSpokenRoomNum(toks, idx) {
    const lw = i => String(toks[i] || '').toLowerCase();
    const w0 = lw(idx);
    if (/^\d{1,4}[a-z]?$/i.test(w0)) return { val: toks[idx].toUpperCase(), len: 1 };
    if (STRICT_NUM[w0] != null) {
      const d0 = STRICT_NUM[w0], w1 = lw(idx + 1), w2 = lw(idx + 2);
      if (d0 >= 1 && d0 <= 9 && TENS_WORDS[w1] != null) {
        if (STRICT_NUM[w2] != null && STRICT_NUM[w2] > 0 && STRICT_NUM[w2] < 10) return { val: String(d0 * 100 + TENS_WORDS[w1] + STRICT_NUM[w2]), len: 3 };
        return { val: String(d0 * 100 + TENS_WORDS[w1]), len: 2 };
      }
      if (d0 >= 1 && d0 <= 9 && STRICT_NUM[w1] != null && STRICT_NUM[w1] >= 10 && STRICT_NUM[w1] <= 19) return { val: String(d0 * 100 + STRICT_NUM[w1]), len: 2 };
      if (d0 >= 1 && d0 <= 9 && (w1 === 'oh' || w1 === 'o' || w1 === 'zero') && STRICT_NUM[w2] != null && STRICT_NUM[w2] < 10) return { val: String(d0 * 100 + STRICT_NUM[w2]), len: 3 };
      if (d0 >= 1 && d0 <= 9 && w1 === 'hundred') {
        const w3 = lw(idx + 3);
        if (TENS_WORDS[w2] != null && STRICT_NUM[w3] != null && STRICT_NUM[w3] > 0 && STRICT_NUM[w3] < 10) return { val: String(d0 * 100 + TENS_WORDS[w2] + STRICT_NUM[w3]), len: 4 };
        if (TENS_WORDS[w2] != null) return { val: String(d0 * 100 + TENS_WORDS[w2]), len: 3 };
        if (STRICT_NUM[w2] != null && STRICT_NUM[w2] < 20) return { val: String(d0 * 100 + STRICT_NUM[w2]), len: 3 };
        return { val: String(d0 * 100), len: 2 };
      }
      return { val: String(d0), len: 1 };
    }
    if (TENS_WORDS[w0] != null) {
      const w1 = lw(idx + 1);
      if (STRICT_NUM[w1] != null && STRICT_NUM[w1] > 0 && STRICT_NUM[w1] < 10) return { val: String(TENS_WORDS[w0] + STRICT_NUM[w1]), len: 2 };
      return { val: String(TENS_WORDS[w0]), len: 1 };
    }
    return null;
  }

  function parseSmallNum(toks, idx) {
    const lw = i => String(toks[i] || '').toLowerCase();
    const w0 = lw(idx);
    if (/^\d{1,3}$/.test(w0)) return { val: +w0, len: 1 };
    if (TENS_WORDS[w0] != null) {
      const w1 = lw(idx + 1);
      if (STRICT_NUM[w1] != null && STRICT_NUM[w1] > 0 && STRICT_NUM[w1] < 10) return { val: TENS_WORDS[w0] + STRICT_NUM[w1], len: 2 };
      return { val: TENS_WORDS[w0], len: 1 };
    }
    if (STRICT_NUM[w0] != null) return { val: STRICT_NUM[w0], len: 1 };
    return null;
  }

  function prevWordBefore(str, idx) {
    const before = str.slice(0, idx).trim();
    if (!before) return '';
    const parts = before.split(/\s+/);
    return parts[parts.length - 1].replace(/^[^A-Za-z.]+|[^A-Za-z.]+$/g, '');
  }


  /* v89: collapse runaway ASR repetition loops (trailing-silence hallucinations such as
     "She's a doctoral and she's a doctoral She's a doctoral ..."). A 2-12 word phrase repeated
     3+ times in a row (an "and"/"then" joiner between repeats is allowed) keeps its first copy only.
     Single-word repeats and non-consecutive repeats are never touched. */
  function collapseRepetitionLoops(text) {
    const src = String(text == null ? '' : text);
    if (!src.trim()) return src;
    const words = src.trim().split(/\s+/);
    const norm = w => String(w).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^[^a-z0-9%']+|[^a-z0-9%']+$/g, '');
    let nrm = words.map(norm);
    const JOIN = /^(?:and|then|&)$/;
    for (let guard = 0; guard < 50; guard++) {
      let hit = null;
      for (let i = 0; i < words.length && !hit; i++) {
        const maxN = Math.min(12, Math.floor((words.length - i) / 3));
        for (let n = maxN; n >= 2 && !hit; n--) {
          const phrase = nrm.slice(i, i + n);
          if (phrase.length < n || phrase.some(x => !x || !/[a-z]/i.test(x))) continue;
          let j = i + n, reps = 1;
          while (j < words.length) {
            let k = j;
            if (JOIN.test(nrm[k]) && k + 1 + n <= words.length) {
              let ok = true;
              for (let q = 0; q < n; q++) if (nrm[k + 1 + q] !== phrase[q]) { ok = false; break; }
              if (ok) k = k + 1;
            }
            if (k + n > words.length) break;
            let same = true;
            for (let q = 0; q < n; q++) if (nrm[k + q] !== phrase[q]) { same = false; break; }
            if (!same) break;
            reps++; j = k + n;
          }
          if (reps >= 3) hit = { from: i + n, to: j };
        }
      }
      if (!hit) break;
      words.splice(hit.from, hit.to - hit.from);
      nrm = words.map(norm);
    }
    return words.join(' ');
  }

  function normalize(input, opts) {
    opts = opts || {};
    const raw = String(input == null ? '' : input);
    const mode = opts.mode || 'general';
    const undone = opts.undoneIds instanceof Set ? opts.undoneIds : new Set(Array.isArray(opts.undoneIds) ? opts.undoneIds : []);
    const structured = { room: null, offFloor: null, bp: [], gtpal: null, ga: null, exam: null, age: null, clocks: [] };
    const corrections = [];
    let cidCounter = 0;

    function recordFix(from, to, rule, stage, quiet, start) {
      if (from === to) return to;
      if (isSuppressed(from, to)) return from;
      const id = (rule || 'fix') + ':' + (cidCounter++);
      if (undone.has(id)) return from;
      corrections.push({
        id: id, from: from, to: to, rule: rule || stage, stage: stage, quiet: !!quiet,
        start: typeof start === 'number' ? start : -1,
        end: typeof start === 'number' ? start + to.length : -1
      });
      return to;
    }

    if (!raw.trim()) {
      return { raw: raw, text: '', corrections: [], visibleCorrections: [], structured: structured, undoneIds: Array.from(undone) };
    }

    const packNames = Array.isArray(opts.packs) ? opts.packs : Object.keys(PACKS);
    const activePacks = packNames.map(n => typeof n === 'string' ? PACKS[n] : n).filter(Boolean);
    let sitePack = typeof opts.site === 'string' ? SITES[opts.site] : (opts.site || SITES.csm || null);
    // Custom Hospital / Site Pack (configured on this device) takes priority over the built-in site pack.
    let customSite = null;
    if (opts.sitePack && typeof opts.sitePack === 'object') customSite = opts.sitePack;
    else if (opts.sitePack !== false && typeof self !== 'undefined' && self.MedDictateSitePack && typeof self.MedDictateSitePack.activePack === 'function') {
      try { customSite = self.MedDictateSitePack.activePack(); } catch (_) { customSite = null; }
    }
    if (customSite && Array.isArray(customSite.phrases)) {
      sitePack = { id: 'custom', phrases: customSite.phrases.concat((sitePack && sitePack.phrases) || []), patterns: ((customSite.patterns || []).concat((sitePack && sitePack.patterns) || [])) };
    }

    // Suppressed rules (Undo-to-suppress / "Don't fix again") stored on this device.
    const suppressedKeys = new Set();
    let supList = [];
    if (Array.isArray(opts.suppressed)) supList = opts.suppressed;
    else if (opts.suppressed !== false && typeof self !== 'undefined' && self.MedDictateLearn && typeof self.MedDictateLearn.suppressed === 'function') {
      try { supList = self.MedDictateLearn.suppressed(); } catch (_) { supList = []; }
    }
    const supKey = (a, b) => String(a == null ? '' : a).trim().replace(/\s+/g, ' ').toLowerCase() + ' \u2192 ' + String(b == null ? '' : b).trim().replace(/\s+/g, ' ').toLowerCase();
    for (const x of supList) {
      if (!x) continue;
      if (typeof x === 'string') suppressedKeys.add(x.trim().toLowerCase());
      else if (x.from && x.to) suppressedKeys.add(supKey(x.from, x.to));
    }
    const isSuppressed = (from, to) => suppressedKeys.size > 0 && suppressedKeys.has(supKey(from, to));

    let personalEntries = [];
    if (Array.isArray(opts.personal)) personalEntries = opts.personal;
    else if (opts.personal !== false && typeof self !== 'undefined' && self.MedDictatePersonal && typeof self.MedDictatePersonal.list === 'function') {
      personalEntries = self.MedDictatePersonal.list();
    }

    let s = raw.trim().replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ');
    {
      const collapsed = collapseRepetitionLoops(s);
      if (collapsed !== s) { recordFix(s, collapsed, 'repeat-loop', 'pattern', true, 0); s = collapsed; }
    }

    const lockedSpans = [];
    if (personalEntries.length) {
      const sortedPersonal = personalEntries.filter(e => e && e.spoken && e.replacement).slice().sort((a, b) => b.spoken.length - a.spoken.length);
      for (const pe of sortedPersonal) {
        const re = new RegExp('(?<![A-Za-z0-9])' + escapeRegex(pe.spoken.trim()) + '(?![A-Za-z0-9])', 'gi');
        s = s.replace(re, (m, offset) => {
          const rep = recordFix(m, pe.replacement, 'personal', 'personal', false, offset);
          if (rep === m) return m;
          const token = '\uE000' + lockedSpans.length + '\uE001';
          lockedSpans.push(rep);
          return token;
        });
      }
    }

    // Stage 1A: Spoken unit + room numbers (including off-floor ED/ICU/Med-Surg/3N-6S)
    (function normalizeRoomPrefix() {
      const toks = s.split(' ');
      if (!toks.length) return;
      const lw = i => String(toks[i] || '').toLowerCase().replace(/[.,;:]+$/, '');
      let unitCode = null, uLen = 0, startIdx = 0, isOffFloor = false, offFloorTag = null;
      if (lw(0) === 'in' && (lw(1) === 'room' || lw(1) === 'rm')) startIdx = 2;
      else if (lw(0) === 'room' || lw(0) === 'rm') startIdx = 1;

      const w0 = lw(startIdx), w1 = lw(startIdx + 1), w2 = lw(startIdx + 2);
      const floorNumMap = { three: '3', '3': '3', four: '4', '4': '4', five: '5', '5': '5', six: '6', '6': '6' };
      if ((w0 === 'two' || w0 === '2' || w0 === 'to' || w0 === 'too') && (w1 === 'north' || w1 === 'n')) { unitCode = '2N'; uLen = 2; }
      else if ((w0 === 'two' || w0 === '2' || w0 === 'to' || w0 === 'too') && (w1 === 'south' || w1 === 's')) { unitCode = '2S'; uLen = 2; }
      else if (w0 === 'ed' || w0 === 'er' || (w0 === 'emergency' && (w1 === 'room' || w1 === 'department' || w1 === 'dept'))) {
        unitCode = 'ED'; uLen = w0 === 'emergency' ? 2 : 1; isOffFloor = true; offFloorTag = 'ED';
      } else if (w0 === 'icu' || w0 === 'pcu' || w0 === 'pacu' || w0 === 'or' || w0 === 'nicu' || w0 === 'ccu' || w0 === 'micu' || w0 === 'sicu') {
        unitCode = w0.toUpperCase(); uLen = 1; isOffFloor = true; offFloorTag = 'Consult';
      } else if (w0 === 'med-surg' || w0 === 'medsurg' || (w0 === 'med' && w1 === 'surg')) {
        unitCode = 'Med-Surg'; uLen = (w0 === 'med' && w1 === 'surg') ? 2 : 1; isOffFloor = true; offFloorTag = 'Consult';
      } else if (/^[3-6][ns]$/i.test(w0)) {
        unitCode = w0.toUpperCase(); uLen = 1; isOffFloor = true; offFloorTag = 'Consult';
      } else if (floorNumMap[w0] && (w1 === 'north' || w1 === 'south' || w1 === 'n' || w1 === 's')) {
        unitCode = floorNumMap[w0] + (w1[0] === 'n' ? 'N' : 'S'); uLen = 2; isOffFloor = true; offFloorTag = 'Consult';
      } else if (w0 === '2n' || w0 === 'n' || w0 === 'north') { unitCode = '2N'; uLen = 1; }
      else if (w0 === '2s' || w0 === 's' || w0 === 'south') { unitCode = '2S'; uLen = 1; }
      else if (w0 === 'triage' || w0 === 'tr') {
        const rn = parseSmallNum(toks, startIdx + 1);
        if (rn && (rn.val === 1 || rn.val === 2)) {
          const orig = toks.slice(0, startIdx + 1 + rn.len).join(' ');
          const rep = recordFix(orig, 'TR' + rn.val, 'room', 'pattern', /^tr\s*[12]$/i.test(orig), 0);
          if (rep !== orig) { toks.splice(0, startIdx + 1 + rn.len, rep); s = toks.join(' '); }
          structured.room = 'TR' + rn.val; return;
        }
      } else if ((w0 === 'labor' || w0 === 'labour') && (w1 === 'and' || w1 === '&' || w1 === 'n') && w2 === 'delivery') { unitCode = 'LD'; uLen = 3; }
      else if (w0 === 'l' && (w1 === 'and' || w1 === 'n') && w2 === 'd') { unitCode = 'LD'; uLen = 3; }
      else if (w0 === 'labor' || w0 === 'labour' || w0 === 'ld') { unitCode = 'LD'; uLen = 1; }
      else if (w0 === 'antepartum' || (w0 === 'ante' && w1 === 'partum') || w0 === 'ap') { unitCode = 'AP'; uLen = (w0 === 'ante' && w1 === 'partum') ? 2 : 1; }
      else if (w0 === 'postpartum' || (w0 === 'post' && w1 === 'partum') || w0 === 'pp') { unitCode = 'PP'; uLen = (w0 === 'post' && w1 === 'partum') ? 2 : 1; }

      // CSM no longer uses 4 North as an off-floor consult unit. Custom hospitals keep the generic floor parser.
      if (isOffFloor && unitCode && !customSite && sitePack && Array.isArray(sitePack.offFloorUnits) && !sitePack.offFloorUnits.includes(unitCode)) {
        return;
      }
      if (unitCode) {
        let numStart = startIdx + uLen;
        if (lw(numStart) === 'room' || lw(numStart) === 'rm') numStart++;
        if (!isOffFloor && (lw(numStart) === 'triage' || lw(numStart) === 'tr')) {
          const rn = parseSmallNum(toks, numStart + 1);
          if (rn && (rn.val === 1 || rn.val === 2)) {
            const orig = toks.slice(0, numStart + 1 + rn.len).join(' ');
            const rep = recordFix(orig, unitCode + ' TR' + rn.val, 'room', 'pattern', false, 0);
            if (rep !== orig) { toks.splice(0, numStart + 1 + rn.len, rep); s = toks.join(' '); }
            structured.room = unitCode + ' TR' + rn.val; return;
          }
        }
        const rn = parseSpokenRoomNum(toks, numStart);
        if (rn) {
          const orig = toks.slice(0, numStart + rn.len).join(' ');
          const target = unitCode + ' ' + rn.val;
          const isQuiet = /^(?:2N|2S|LD|AP|PP|ED|ICU|PCU|PACU|OR|Med-Surg|[3-6][NS])\s+\d+[A-Z]?$/i.test(orig);
          const rep = recordFix(orig, target, 'room', 'pattern', isQuiet, 0);
          if (rep !== orig) { toks.splice(0, numStart + rn.len, rep); s = toks.join(' '); }
          structured.room = target;
          if (isOffFloor) structured.offFloor = { loc: unitCode, room: rn.val, tag: offFloorTag };
        }
      }
    })();

    let protectedLeadPrefix = '';
    if (mode === 'shiftlog') {
      const lm = s.match(/^((?:pt\.?\s+)?[A-Z]{2,3})(?=[\s.,:;]|$)/);
      if (lm) {
        const cand = lm[1].trim().split(/\s+/).pop();
        if (!/^(?:BP|HR|OR|ED|ER|OB|LD|AP|PP|US|CT|IV|IM|PO|PR|GA|GP|CS|RN|MD|DO|NP|PA|NO|IF|IN|ON|AT|TO|OF|IS|IT|BY|WE|HE|ME|MY|UP|SO|GO|AN|AM|PM|OK|AS)$/i.test(cand) || (cand === 'AS' && /^AS\s+\S/.test(s))) {
          protectedLeadPrefix = lm[1];
          s = '\uE002LEAD\uE003' + s.slice(lm[1].length);
        }
      }
    }

    // Stage 1B: Spoken Blood Pressures
    (function normalizeBP() {
      const bpWord = '(?:one|two|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety|hundred|and|oh|o|zero|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|three|four|five|six|seven|eight|nine|\\d{2,3})';
      const bpRe = new RegExp('\\b(' + bpWord + '(?:\\s+' + bpWord + '){0,4})\\s+over\\s+(' + bpWord + '(?:\\s+' + bpWord + '){0,4})(?!\\s+over\\b)\\b', 'gi');
      s = s.replace(bpRe, (m, sysRaw, diaRaw, offset) => {
        const sys = parseSpokenBPVal(sysRaw.toLowerCase().trim().split(/\s+/));
        const dia = parseSpokenBPVal(diaRaw.toLowerCase().trim().split(/\s+/));
        if (sys == null || dia == null || sys < 60 || sys > 260 || dia < 30 || dia > 160 || sys <= dia) return m;
        const target = sys + '/' + dia;
        structured.bp.push({ sys: sys, dia: dia, text: target });
        return recordFix(m, target, 'bp', 'pattern', false, offset);
      });
    })();

    // Stage 1C: Spoken GTPAL / Parity
    (function normalizeGTPAL() {
      const dTok = '(?:zero|oh|o|one|won|two|to|too|three|four|for|five|six|seven|eight|ate|nine|\\d{1,2})';
      const singleD = '(?:zero|oh|o|one|won|two|to|too|three|four|for|five|six|seven|eight|ate|nine|\\d)';
      const tpalRe = new RegExp('\\b(?:g|gee|gravida)\\s*(' + dTok + ')\\s*,?\\s*(?:p|pee|para)\\s*(' + singleD + ')\\s+(' + singleD + ')\\s+(' + singleD + ')\\s+(' + singleD + ')\\b', 'gi');
      s = s.replace(tpalRe, (m, gRaw, t1, t2, t3, t4, offset) => {
        const g = GP_DIGIT[gRaw.toLowerCase()] != null ? GP_DIGIT[gRaw.toLowerCase()] : +gRaw;
        const d1 = GP_DIGIT[t1.toLowerCase()], d2 = GP_DIGIT[t2.toLowerCase()], d3 = GP_DIGIT[t3.toLowerCase()], d4 = GP_DIGIT[t4.toLowerCase()];
        if (isNaN(g) || d1 == null || d2 == null || d3 == null || d4 == null) return m;
        const tpal = '' + d1 + d2 + d3 + d4, target = 'G' + g + 'P' + tpal;
        structured.gtpal = { g: g, p: d1 + d2, tpal: tpal, text: target };
        return recordFix(m, target, 'gtpal', 'pattern', false, offset);
      });
      const gpRe = new RegExp('\\b(?:g|gee|gravida)\\s*(' + dTok + ')\\s*,?\\s*(?:p|pee|para)\\s*(' + dTok + ')(?!\\d)\\b', 'gi');
      s = s.replace(gpRe, (m, gRaw, pRaw, offset) => {
        const g = GP_DIGIT[gRaw.toLowerCase()] != null ? GP_DIGIT[gRaw.toLowerCase()] : +gRaw;
        const p = GP_DIGIT[pRaw.toLowerCase()] != null ? GP_DIGIT[pRaw.toLowerCase()] : +pRaw;
        if (isNaN(g) || isNaN(p) || g > 25 || p > 25) return m;
        const target = 'G' + g + 'P' + p, isQuiet = /^G\d{1,2}\s*P\d{1,2}$/i.test(m.trim());
        structured.gtpal = { g: g, p: p, tpal: null, text: target };
        return recordFix(m, target, 'gtpal', 'pattern', isQuiet, offset);
      });
    })();

    // Stage 1D: Spoken Clock Times
    (function normalizeClocks() {
      const ones = '(?:zero|oh|o|one|two|three|four|five|six|seven|eight|nine)';
      const tens = '(?:twenty|thirty|forty|fourty|fifty)';
      const teens = '(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)';
      const mins = '(?:' + tens + '(?:\\s+(?:one|two|three|four|five|six|seven|eight|nine))?|' + teens + '|(?:oh|o|zero)\\s+' + ones + ')';
      function parseMin(rawMin) {
        const parts = rawMin.toLowerCase().trim().split(/\s+/);
        if (parts.length === 1) return TENS_WORDS[parts[0]] != null ? TENS_WORDS[parts[0]] : (STRICT_NUM[parts[0]] != null ? STRICT_NUM[parts[0]] : null);
        if (parts.length === 2) {
          if ((parts[0] === 'oh' || parts[0] === 'o' || parts[0] === 'zero') && STRICT_NUM[parts[1]] != null && STRICT_NUM[parts[1]] < 10) return STRICT_NUM[parts[1]];
          if (TENS_WORDS[parts[0]] != null && STRICT_NUM[parts[1]] != null && STRICT_NUM[parts[1]] < 10) return TENS_WORDS[parts[0]] + STRICT_NUM[parts[1]];
        }
        return null;
      }
      const ohClockRe = new RegExp('\\b(?:oh|zero)\\s+(one|two|three|four|five|six|seven|eight|nine)\\s+(' + mins + ')\\b', 'gi');
      s = s.replace(ohClockRe, (m, hWord, mRaw, offset) => {
        const hh = STRICT_NUM[hWord.toLowerCase()], mm = parseMin(mRaw);
        if (hh == null || mm == null || mm > 59) return m;
        const target = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
        structured.clocks.push({ time: target });
        return recordFix(m, target, 'clock', 'pattern', false, offset);
      });
      const cueRe = '(?:at|by|until|through|from|due|placed|started|eligible|recheck|removal|stop|stopped|delivered|delivery|srom|arom|pprom|epidural|cook|cytotec|miso)';
      const spoken24Re = new RegExp('(\\b' + cueRe + '\\s+)(?:(twenty\\s+(?:one|two|three)|twenty|' + teens + '|one|two|three|four|five|six|seven|eight|nine)\\s+(' + mins + ')|(\\d{1,2})\\s+(\\d{2}))\\b', 'gi');
      s = s.replace(spoken24Re, (m, prefix, hRaw, mRaw, hDig, mDig, offset) => {
        let hh = null, mm = null;
        if (hDig != null) { hh = +hDig; mm = +mDig; }
        else {
          const hp = hRaw.toLowerCase().trim().split(/\s+/);
          hh = hp.length === 2 ? (TENS_WORDS[hp[0]] + STRICT_NUM[hp[1]]) : (TENS_WORDS[hp[0]] != null ? TENS_WORDS[hp[0]] : STRICT_NUM[hp[0]]);
          mm = parseMin(mRaw);
        }
        if (hh == null || mm == null || hh > 23 || mm > 59) return m;
        const target = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
        structured.clocks.push({ time: target });
        return prefix + recordFix(m.slice(prefix.length), target, 'clock', 'pattern', false, offset + prefix.length);
      });
    })();

    // Stage 1E: Spoken Age
    (function normalizeAge() {
      const tens = '(?:twenty|thirty|forty|fourty|fifty|sixty)', teens = '(?:thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)', units = '(?:one|two|three|four|five|six|seven|eight|nine)';
      const ageNum = '(?:' + tens + '(?:\\s+' + units + ')?|' + teens + ')';
      const ageRe = new RegExp('\\b(' + ageNum + ')\\s*(?:-?\\s*years?[\\s-]*old|yrs?\\s*old|y\\s*/\\s*o|y\\.o\\.?|yo)\\b', 'gi');
      s = s.replace(ageRe, (m, nRaw, offset) => {
        const p = nRaw.toLowerCase().trim().split(/\s+/);
        const n = p.length === 2 ? (TENS_WORDS[p[0]] + STRICT_NUM[p[1]]) : (TENS_WORDS[p[0]] != null ? TENS_WORDS[p[0]] : STRICT_NUM[p[0]]);
        if (!n || n < 13 || n > 65) return m;
        structured.age = n;
        return recordFix(m, n + 'yo', 'age', 'pattern', false, offset);
      });
      const ageLeadRe = new RegExp('\\b(age[sd]?\\s*:?\\s*)(' + ageNum + ')\\b', 'gi');
      s = s.replace(ageLeadRe, (m, pref, nRaw, offset) => {
        const p = nRaw.toLowerCase().trim().split(/\s+/);
        const n = p.length === 2 ? (TENS_WORDS[p[0]] + STRICT_NUM[p[1]]) : (TENS_WORDS[p[0]] != null ? TENS_WORDS[p[0]] : STRICT_NUM[p[0]]);
        if (!n || n < 13 || n > 65) return m;
        structured.age = n;
        return pref + recordFix(nRaw, String(n), 'age', 'pattern', false, offset + pref.length);
      });
    })();

    // Stage 1F: Spoken Gestational Age
    (function normalizeGA() {
      const wTens = '(?:twenty|thirty|forty|fourty)', wUnits = '(?:one|two|three|four|five|six|seven|eight|nine)';
      const wNum = '(?:' + wTens + '(?:\\s+' + wUnits + ')?|\\d{2})', dNum = '(?:zero|one|two|three|four|five|six|[0-6])';
      function toInt(v) {
        if (/^\d+$/.test(v)) return +v;
        const p = v.toLowerCase().trim().split(/\s+/);
        return p.length === 2 ? (TENS_WORDS[p[0]] + STRICT_NUM[p[1]]) : (TENS_WORDS[p[0]] != null ? TENS_WORDS[p[0]] : STRICT_NUM[p[0]]);
      }
      const gaFullRe = new RegExp('\\b(' + wNum + ')\\s*(?:(?:w|wk|wks|weeks?)\\s+(?:and\\s+)?|and\\s+)(' + dNum + ')(?:\\s*(?:d|days?))?(?![\\d/A-Za-z])', 'gi');
      s = s.replace(gaFullRe, (m, wRaw, dRaw, offset) => {
        const w = toInt(wRaw), d = toInt(dRaw);
        if (w == null || d == null || w < 14 || w > 44 || d < 0 || d > 6) return m;
        const target = w + 'w' + d + 'd'; structured.ga = target;
        return recordFix(m, target, 'ga', 'pattern', /^\d{2}w[0-6]d$/i.test(m.trim()), offset);
      });
      const gaWeeksRe = new RegExp('\\b(' + wNum + ')\\s+weeks?\\b(?!\\s*(?:and\\s+)?[0-6])', 'gi');
      s = s.replace(gaWeeksRe, (m, wRaw, offset) => {
        const w = toInt(wRaw);
        if (w == null || w < 14 || w > 44) return m;
        structured.ga = w + 'w0d';
        const target = mode === 'board' ? (w + 'w') : (w + 'w0d');
        return recordFix(m, target, 'ga', 'pattern', /^\d{2}\s+weeks?$/i.test(m.trim()), offset);
      });
    })();

    // Stage 1G: Spoken Cervical Exam
    (function normalizeExam() {
      const dilTok = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|10|[0-9])';
      const effTok = '(?:ten|twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety|one\\s+hundred|hundred|100|[1-9]0)';
      const stSign = '(?:minus|negative|neg|plus|positive|pos|[+-])', stTok = '(?:zero|one|two|three|four|five|[0-5])';
      const parseDil = v => { v = v.toLowerCase(); return /^\d+$/.test(v) ? +v : STRICT_NUM[v]; };
      const parseEff = v => { v = v.toLowerCase().replace(/\s+/g, ' ').trim(); if (/^\d+$/.test(v)) return +v; if (v === 'hundred' || v === 'one hundred') return 100; if (v === 'ten') return 10; return TENS_WORDS[v]; };
      const examRe = new RegExp('\\b(' + dilTok + ')(?:\\s*(?:cm|centimeters?))?(?:\\s+over)?\\s+(' + effTok + ')(?:\\s*(?:%|percent))?(?:\\s+over)?\\s+(' + stSign + ')\\s*(' + stTok + ')\\b', 'gi');
      s = s.replace(examRe, (m, dRaw, eRaw, signRaw, stRaw, offset) => {
        const d = parseDil(dRaw), e = parseEff(eRaw), st = parseDil(stRaw);
        if (d == null || e == null || st == null || d > 10 || e > 100 || st > 5) return m;
        const target = d + '/' + e + '/' + (st === 0 ? '0' : ((/plus|pos|\+/i.test(signRaw) ? '+' : '-') + st));
        structured.exam = target;
        return recordFix(m, target, 'exam', 'pattern', /^\d{1,2}\/\d{2,3}\/[+-]?\d$/.test(m.trim()), offset);
      });
      const cmRe = new RegExp('\\b(' + dilTok + ')\\s+centimeters?\\b', 'gi');
      s = s.replace(cmRe, (m, dRaw, offset) => {
        const d = parseDil(dRaw); if (d == null || d > 10) return m;
        const target = d + ' cm'; if (!structured.exam) structured.exam = target;
        return recordFix(m, target, 'exam', 'pattern', /^\d/.test(m), offset);
      });
    })();

    // Stage 1G2: "room two forty" / "in room two forty six" -> "room 240" (no unit word spoken)
    (function normalizeBareRoomWord() {
      const toks = s.split(' ');
      const lw = i => String(toks[i] || '').toLowerCase().replace(/[.,;:]+$/, '');
      for (let i = 0; i < toks.length - 1; i++) {
        if (lw(i) !== 'room' && lw(i) !== 'rm') continue;
        if (i > 0 && /^(?:emergency|operating|delivery|recovery)$/.test(lw(i - 1))) continue;
        const rn = parseSpokenRoomNum(toks, i + 1);
        if (!rn || rn.len < 2 || !/^\d{3,4}$/.test(rn.val)) continue;
        const orig = toks.slice(i, i + 1 + rn.len).join(' ');
        const target = toks[i] + ' ' + rn.val;
        const rep = recordFix(orig, target, 'room', 'pattern', false, 0);
        if (rep !== orig) { toks.splice(i, 1 + rn.len, rep); s = toks.join(' '); }
        if (!structured.room) structured.room = rn.val;
        break;
      }
    })();

    // Stage 1G3: Spoken cervical exam words: "complete plus two" -> "complete/+2", "fingertip thick high" stays descriptive
    (function normalizeWordExam() {
      const stSign = '(minus|negative|plus|positive)';
      const stTok = '(zero|one|two|three|four|five|[0-5])';
      const re = new RegExp('\\b(complete|fingertip|fingertips|closed)(?:\\s*\\/\\s*|\\s+)(?:(thick|thin|soft|firm)(?:\\s*\\/\\s*|\\s+))?(?:(high|mid|low)\\b|(' + stSign + ')\\s+' + stTok + ')', 'gi');
      s = s.replace(re, (m, dil, eff, stn, _signGrp, sign, st, offset) => {
        let tail;
        if (stn) tail = stn.toLowerCase();
        else {
          const n = /^\d$/.test(st) ? +st : STRICT_NUM[String(st).toLowerCase()];
          if (n == null) return m;
          tail = (/plus|positive/i.test(sign) ? '+' : '-') + n;
        }
        const target = dil.toLowerCase() + (eff ? '/' + eff.toLowerCase() : '') + '/' + tail;
        if (!structured.exam) structured.exam = target;
        return recordFix(m, target, 'exam', 'pattern', false, offset);
      });
    })();

    // Stage 1H: Remaining spoken numbers
    (function normalizeRemainingNumbers() {
      const toks = s.split(' '), lw = w => String(w || '').toLowerCase(), out = [];
      for (let i = 0; i < toks.length; i++) {
        const rawTok = toks[i];
        if (rawTok.indexOf('\uE000') >= 0 || rawTok.indexOf('\uE002') >= 0) { out.push(rawTok); continue; }
        const t = lw(rawTok); let val = null, j = i;
        if (TENS_WORDS[t] != null) { val = TENS_WORDS[t]; j = i + 1; const u = STRICT_NUM[lw(toks[j])]; if (u != null && u > 0 && u < 10) { val += u; j++; } }
        else if (STRICT_NUM[t] != null) {
          if (t === 'one' && /^(?:of|more|less|or|to|with|for|that|who|is|was)$/i.test(lw(toks[i + 1]))) { out.push(rawTok); continue; }
          val = STRICT_NUM[t]; j = i + 1;
        }
        if (val == null || NAME_CUE_RE.test(lw(toks[i - 1]))) { out.push(rawTok); continue; }
        if (lw(toks[j]) === 'hundred' && val > 0 && val < 100) {
          val *= 100; j++; let k = j + (lw(toks[j]) === 'and' ? 1 : 0), add = null;
          if (TENS_WORDS[lw(toks[k])] != null) { add = TENS_WORDS[lw(toks[k])]; k++; const u = STRICT_NUM[lw(toks[k])]; if (u != null && u > 0 && u < 10) { add += u; k++; } }
          else if (STRICT_NUM[lw(toks[k])] > 0) { add = STRICT_NUM[lw(toks[k])]; k++; }
          if (add != null) { val += add; j = k; }
        } else if (lw(toks[j]) === 'thousand' && val > 0 && val < 100) { val *= 1000; j++; }
        out.push(recordFix(toks.slice(i, j).join(' '), String(val), 'number', 'pattern', false));
        i = j - 1;
      }
      s = out.join(' ');
    })();

    // Stage 2: Phrase & Homophone Mishearing Dictionary
    const phraseRules = [], regexRules = [];
    function collectRules(pack) {
      if (!pack) return;
      if (Array.isArray(pack.phrases)) for (const r of pack.phrases) phraseRules.push(r);
      if (Array.isArray(pack.patterns)) for (const r of pack.patterns) regexRules.push(r);
    }
    collectRules(sitePack); for (const p of activePacks) collectRules(p);
    phraseRules.sort((a, b) => (b.from || '').length - (a.from || '').length);

    for (const r of phraseRules) {
      if (!r || !r.from || !r.to || (r.modes && r.modes.indexOf(mode) < 0)) continue;
      const re = new RegExp('(?<![A-Za-z0-9])' + escapeRegex(r.from) + '(?![A-Za-z0-9])', 'gi');
      s = s.replace(re, (m, offset, full) => {
        if (!r.ignoreNameCue && NAME_CUE_RE.test(prevWordBefore(full, offset))) return m;
        if (m === r.to) return m;
        const rep = recordFix(m, r.to, r.rule || 'lexicon', 'lexicon', r.quiet instanceof RegExp ? r.quiet.test(m) : !!r.quiet, offset);
        if (rep === m) return m;
        const tok = '\uE000' + lockedSpans.length + '\uE001'; lockedSpans.push(rep); return tok;
      });
    }
    for (const r of regexRules) {
      if (!r || !r.re || !r.to || (r.modes && r.modes.indexOf(mode) < 0)) continue;
      s = s.replace(r.re, (m, ...args) => {
        const offset = args[args.length - 2], full = args[args.length - 1];
        if (!r.ignoreNameCue && NAME_CUE_RE.test(prevWordBefore(full, offset))) return m;
        const target = typeof r.to === 'function' ? r.to(m, ...args) : r.to;
        if (!target || target === m) return m;
        const rep = recordFix(m, target, r.rule || 'lexicon', 'lexicon', r.quiet instanceof RegExp ? r.quiet.test(m) : !!r.quiet, offset);
        if (rep === m) return m;
        const tok = '\uE000' + lockedSpans.length + '\uE001'; lockedSpans.push(rep); return tok;
      });
    }

    // Stage 3: Conservative Phonetic / Fuzzy Matcher
    const fuzzyVocab = [];
    for (const p of activePacks) if (Array.isArray(p.fuzzyTerms)) for (const t of p.fuzzyTerms) fuzzyVocab.push(t);
    if (fuzzyVocab.length) {
      const vocabIndex = fuzzyVocab.map(term => ({ term: term, lower: term.toLowerCase(), meta: metaphone(term), len: term.length }));
      const vocabSet = new Set(vocabIndex.map(v => v.lower));
      s = s.replace(/\b([A-Za-z]{6,})\b/g, (word, _w, offset, full) => {
        const lw = word.toLowerCase();
        if (vocabSet.has(lw) || SAFE_ENGLISH.has(lw) || NAME_CUE_RE.test(prevWordBefore(full, offset))) return word;
        const wMeta = metaphone(word), maxDist = lw.length >= 9 ? 2 : 1;
        let best = null, bestDist = 99, ties = 0;
        for (const cand of vocabIndex) {
          if (Math.abs(cand.len - lw.length) > maxDist) continue;
          const dist = levenshtein(lw, cand.lower);
          if (dist > maxDist) continue;
          if (!(cand.meta === wMeta || (dist === 1 && cand.meta.slice(0, 3) === wMeta.slice(0, 3)))) continue;
          if (dist < bestDist) { best = cand; bestDist = dist; ties = 1; } else if (dist === bestDist) { ties++; }
        }
        return (best && ties === 1) ? recordFix(word, best.term, 'fuzzy', 'fuzzy', false, offset) : word;
      });
    }

    if (protectedLeadPrefix) s = s.replace('\uE002LEAD\uE003', protectedLeadPrefix);
    if (lockedSpans.length) s = s.replace(/\uE000(\d+)\uE001/g, (_, idx) => lockedSpans[+idx] || '');
    s = s.replace(/\s+/g, ' ').trim();

    let searchFrom = 0;
    for (const c of corrections) {
      const idx = s.indexOf(c.to, searchFrom);
      if (idx >= 0) { c.start = idx; c.end = idx + c.to.length; searchFrom = c.end; }
    }
    return { raw: raw, text: s, corrections: corrections, visibleCorrections: corrections.filter(c => !c.quiet), structured: structured, undoneIds: Array.from(undone) };
  }

  function undo(prevResult, correctionId, opts) {
    if (!prevResult) return null;
    const nextUndone = new Set(prevResult.undoneIds || []);
    if (correctionId) nextUndone.add(correctionId);
    return normalize(prevResult.raw, Object.assign({}, opts || {}, { undoneIds: nextUndone }));
  }

  return { version: VERSION, normalize: normalize, undo: undo, collapseRepetitionLoops: collapseRepetitionLoops, registerPack: registerPack, registerSite: registerSite, getPack: getPack, getSite: getSite, metaphone: metaphone, levenshtein: levenshtein };
}));
