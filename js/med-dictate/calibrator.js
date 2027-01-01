/* med-dictate/calibrator.js — 60-Second "Tune My Voice" Calibration Trainer.
 * 100% on-device: aligns raw on-device speech transcript against the OB clinical calibration paragraph,
 * extracts real voice-specific mishearings (ignoring trivial case/punctuation/number-format differences),
 * and saves selected fixes directly to MedDictatePersonal (localStorage). Zero PHI, zero network. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(root);
  } else {
    root.MedDictateCalibrator = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const CALIBRATION_TEXT =
    'North 238 AB is a 26-year-old G2P1 at 38 weeks 6 days with chronic hypertension on labetalol 100 mg PO BID and preeclampsia with severe features on magnesium sulfate and IV hydralazine protocol. ' +
    'She presented with leakage of fluid, ROM Plus positive, SROM, GBS positive on penicillin, protein-creatinine ratio 0.8, vertex presentation, cervix 3 centimeters 100 percent effaced and minus 2 station. ' +
    'She desires an epidural, Pitocin augmentation, and admission to Labor and Delivery for TOLAC.';

  const HIGHLIGHT_PHRASES = [
    'North 238 AB', 'G2P1', '38 weeks 6 days', 'chronic hypertension', 'labetalol 100 mg PO BID',
    'preeclampsia with severe features', 'magnesium sulfate', 'IV hydralazine',
    'ROM Plus positive', 'SROM', 'GBS positive', 'penicillin', 'protein-creatinine ratio 0.8',
    'vertex presentation', 'cervix 3 centimeters 100 percent effaced', 'minus 2 station',
    'epidural', 'Pitocin augmentation', 'Labor and Delivery', 'TOLAC'
  ];

  const CALIBRATION_SCRIPTS = [
    { id: 'script1', title: 'Labor & Preeclampsia (2N)', text: CALIBRATION_TEXT, highlights: HIGHLIGHT_PHRASES },
    {
      id: 'script2',
      title: 'Postpartum, Induction & Consults (2S / ED)',
      text: 'South 266 CD is postpartum day 1 after an uncomplicated SVD with EBL 500 milliliters, on nifedipine ER 30 mg and methergine avoided for gestational hypertension. ' +
        'North 244 EF is a G1P0 at 39 weeks 0 days undergoing induction with Cytotec 50 micrograms PO and Cook balloon, now with meconium, Category II tracing, and chorioamnionitis started on ampicillin and gentamicin. ' +
        'ED consult 34-year-old after prior LTCS receiving betamethasone, Hemabate, and TXA prophylaxis.',
      highlights: ['South 266 CD', 'postpartum day 1', 'SVD', 'EBL 500 milliliters', 'nifedipine ER 30 mg', 'methergine', 'gestational hypertension',
        'North 244 EF', 'G1P0', '39 weeks 0 days', 'Cytotec 50 micrograms PO', 'Cook balloon', 'meconium', 'Category II tracing',
        'chorioamnionitis', 'ampicillin', 'gentamicin', 'ED consult', 'LTCS', 'betamethasone', 'Hemabate', 'TXA prophylaxis']
    }
  ];
  const scriptIndex = key => (key === 1 || key === '1' || key === 'script2') ? 1 : 0;

  const NUMBER_WORDS = {
    'zero': '0', 'oh': '0', 'one': '1', 'two': '2', 'to': '2', 'too': '2', 'three': '3',
    'four': '4', 'for': '4', 'five': '5', 'six': '6', 'seven': '7', 'eight': '8',
    'nine': '9', 'ten': '10', 'twenty': '20', 'thirty': '30', 'thirty-eight': '38',
    'twenty-six': '26', 'hundred': '100', 'minus': '-', 'negative': '-'
  };

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'is', 'was', 'are', 'at', 'on', 'in', 'to', 'of', 'for', 'with', 'and', 'she', 'her', 'his', 'be'
  ]);

  // Equivalent clinical shorthand, expanded before alignment for both raw and tuned scoring.
  const unitName = u => {
    u = u.trim().toLowerCase();
    if (/^(?:millilit|ml)/.test(u)) return 'ml';
    if (/^(?:micro|mcg|µ|μ)/.test(u)) return 'mcg';
    if (/^(?:milli|mg)/.test(u)) return 'mg';
    if (/^(?:centi|cm)/.test(u)) return 'cm';
    return 'percent';
  };
  const MEASURE = '(?:millilit(?:er|re)s?|mls?|micrograms?|mcg|µg|μg|milligrams?|mg|centimet(?:er|re)s?|cm|percent|%)';
  const EQUIVALENTS = [
    [/(\d{2})\s*(?:w|wks?|weeks?)\s*(?:and\s*)?(\d)\s*(?:d|days?)\b/i, m => m[1] + ' weeks ' + m[2] + ' days'],
    [/\b(\d{2})\.(\d)\s*(?:wks?|weeks?)\b/i, m => m[1] + ' weeks ' + m[2] + ' days'],
    [/\b(?:2\s*n(?:orth)?|n)\s*-?\s*(\d{3})\b/i, m => 'north ' + m[1]],
    [/\b(?:2\s*s(?:outh)?|s)\s*-?\s*(\d{3})\b/i, m => 'south ' + m[1]],
    [/\b(?:post[\s-]*partum\s+day|pp\s*day|ppd)\s*#?\s*(\d+|zero|one|two|three|four|five)\b/i, m => 'postpartum day ' + ({zero:'0',one:'1',two:'2',three:'3',four:'4',five:'5'}[m[1].toLowerCase()] || m[1])],
    [/\bcat(?:egory)?\.?\s+(iii|ii|i|3|2|1|three|two|one)\b/i, m => 'category ' + ({i:'1',one:'1',ii:'2',two:'2',iii:'3',three:'3'}[m[1].toLowerCase()] || m[1])],
    [/\bestimated\s+blood\s+loss\b|\be\.b\.l\.?/i, m => 'ebl'],
    [/\b(\d+)\s*(?:-\s*)?(?:years?[\s-]*old|y\/o|y\.o\.?|yo)\b/i, m => m[1] + ' year old'],
    [/\bl\s*&\s*d\b/i, m => 'labor and delivery'],
    [new RegExp(MEASURE + '(?![a-z])', 'i'), m => unitName(m[0])],
    [/\bp\.?o\.?\s*b\.?i\.?d\.?(?![a-z])/i, m => 'po bid'],
    [/\b(?:minus|negative)\s+(\d+)\b|(?<![A-Za-z0-9])-(\d+)(?=\s+station\b)/i, m => '- ' + (m[1] || m[2])],
    [/\bzero\s+point\s+eight\b|\bpoint\s+eight\b/i, m => '0.8'],
    [/\bone\s+hundred\b/i, m => '100'],
    [/\bfive\s+hundred\b/i, m => '500'],
    [/\b(?:twenty|thirty|forty)[\s-]+(?:one|two|three|four|five|six|seven|eight|nine)\b/i, m => {
      const p = m[0].toLowerCase().split(/[\s-]+/);
      return String({twenty:20,thirty:30,forty:40}[p[0]] + ['zero','one','two','three','four','five','six','seven','eight','nine'].indexOf(p[1]));
    }],
    [/\bfifty\b/i, m => '50'],
    [/\bg\s*(\d)\s*p\s*(\d)\b/i, m => 'g' + m[1] + 'p' + m[2]],
    [/\bpresents\b/i, m => 'presented'],
    // The board normalizer shortens magnesium sulfate to magnesium.
    [/\bmagnesium\s+sulfate\b/i, m => 'magnesium']
  ];

  // Keep a mapping back to original characters so suggested dictionary fixes use the actual heard words.
  function canonicalWithMap(text) {
    text = String(text || '').trim();
    const found = [];
    EQUIVALENTS.forEach((entry, priority) => {
      const re = new RegExp(entry[0].source, 'gi');
      let m;
      while ((m = re.exec(text)) !== null) {
        if (!m[0].length) { re.lastIndex++; continue; }
        const a = m.index, b = a + m[0].length;
        // Don't rewrite a unit or number inside another word.
        if (a > 0 && /[A-Za-z]/.test(text[a - 1]) && /[A-Za-z0-9]/.test(text[a])) continue;
        found.push({a:a, b:b, value:entry[1](m), priority:priority});
      }
    });
    found.sort((a,b) => a.a - b.a || a.priority - b.priority);
    let out = '';
    const starts = [], ends = [];
    function append(v, a, b, same) {
      out += v;
      for (let i=0;i<v.length;i++) { starts.push(same ? a+i : a); ends.push(same ? a+i+1 : b); }
    }
    let pos = 0;
    for (const f of found) {
      if (f.a < pos) continue;
      append(text.slice(pos,f.a),pos,f.a,true);
      append(' ' + f.value + ' ',f.a,f.b,false);
      pos=f.b;
    }
    append(text.slice(pos),pos,text.length,true);
    return {out:out,starts:starts,ends:ends};
  }

  function tokenizeCanonical(text) {
    const raw=String(text||'').trim();
    const c=canonicalWithMap(raw);
    return tokenizeDisplay(c.out).map(t => {
      const lead=c.out.length-c.out.trimStart().length;
      const a=c.starts[t.start+lead], b=c.ends[t.end-1+lead];
      return {surface:raw.slice(a,b),norm:t.norm,start:a,end:b};
    });
  }

  function canonicalizeForCompare(str) {
    return canonicalWithMap(str).out.toLowerCase()
      .replace(/[-–—,.;:!?()"']/g,' ')
      .split(/\s+/).filter(Boolean).map(normalizeToken).join(' ');
  }

  function tokenizeDisplay(str) {
    const raw = String(str || '').trim();
    if (!raw) return [];
    const out = [];
    const re = /([A-Za-z0-9]+(?:\.[0-9]+)?%?|[+-]\d+)/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const surface = m[1];
      const norm = normalizeToken(surface);
      out.push({ surface: surface, norm: norm, start: m.index, end: m.index + surface.length });
    }
    return out;
  }

  function normalizeToken(tok) {
    let t = String(tok || '').toLowerCase().replace(/[^a-z0-9.%+-]/g, '');
    if (t === 'centimeters' || t === 'centimeter') return 'cm';
    if (t === 'milligrams' || t === 'milligram') return 'mg';
    if (t === 'percent' || t === '%') return 'percent';
    if (t === 'presents') return 'presented';
    if (t === 'yo') return 'year';
    if (t === 'minus' || t === 'negative') return '-';
    if (NUMBER_WORDS[t] && t !== 'to' && t !== 'for' && t !== 'too') return NUMBER_WORDS[t];
    return t;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      const tmp = prev; prev = curr; curr = tmp;
    }
    return prev[n];
  }

  function tokensEquivalent(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.replace(/%$/, '') === b.replace(/%$/, '') && (a.endsWith('%') || b.endsWith('%'))) return true;
    if (a === 'cm' && b === 'centimeters') return true;
    return false;
  }

  function tokenSim(a, b) {
    if (tokensEquivalent(a, b)) return 1;
    const maxLen = Math.max(a.length, b.length);
    if (!maxLen) return 0;
    const d = levenshtein(a, b);
    return Math.max(0, 1 - d / maxLen);
  }

  function collapseLoops(text) {
    try {
      const md = root && root.MedDictate;
      if (md && typeof md.collapseRepetitionLoops === 'function') return md.collapseRepetitionLoops(text);
    } catch (_) {}
    return String(text || '');
  }

  function alignTokens(T, H) {
    const m = T.length, n = H.length;
    const dp = new Array(m + 1);
    const bt = new Array(m + 1);
    for (let i = 0; i <= m; i++) {
      dp[i] = new Float32Array(n + 1);
      bt[i] = new Uint8Array(n + 1);
    }
    const GAP = -1.2;
    for (let i = 1; i <= m; i++) { dp[i][0] = i * GAP; bt[i][0] = 1; }
    for (let j = 1; j <= n; j++) { dp[0][j] = j * GAP; bt[0][j] = 2; }

    for (let i = 1; i <= m; i++) {
      const tn = T[i - 1].norm;
      for (let j = 1; j <= n; j++) {
        const hn = H[j - 1].norm;
        let sub;
        if (tokensEquivalent(tn, hn)) {
          sub = 3.0;
        } else {
          const sim = tokenSim(tn, hn);
          sub = sim >= 0.55 ? (sim * 1.4 - 0.3) : -1.0;
        }
        const sDiag = dp[i - 1][j - 1] + sub;
        const sUp = dp[i - 1][j] + GAP;
        const sLeft = dp[i][j - 1] + GAP;
        if (sDiag >= sUp && sDiag >= sLeft) {
          dp[i][j] = sDiag; bt[i][j] = 0;
        } else if (sUp >= sLeft) {
          dp[i][j] = sUp; bt[i][j] = 1;
        } else {
          dp[i][j] = sLeft; bt[i][j] = 2;
        }
      }
    }

    const ops = [];
    let i = m, j = n;
    while (i > 0 || j > 0) {
      const move = bt[i][j];
      if (i > 0 && j > 0 && move === 0) {
        const eq = tokensEquivalent(T[i - 1].norm, H[j - 1].norm);
        ops.push({ type: eq ? 'match' : 'sub', t: T[i - 1], h: H[j - 1] });
        i--; j--;
      } else if (i > 0 && (j === 0 || move === 1)) {
        ops.push({ type: 'del', t: T[i - 1], h: null });
        i--;
      } else {
        ops.push({ type: 'ins', t: null, h: H[j - 1] });
        j--;
      }
    }
    ops.reverse();
    return ops;
  }

  function trimBoundaryStopwords(heardArr, targetArr) {
    let h = heardArr.slice();
    let t = targetArr.slice();
    while (h.length > 1 && STOPWORDS.has(h[0].norm) && (!t.length || !STOPWORDS.has(t[0].norm))) {
      h.shift();
    }
    while (h.length > 1 && STOPWORDS.has(h[h.length - 1].norm) && (!t.length || !STOPWORDS.has(t[t.length - 1].norm))) {
      h.pop();
    }
    while (t.length > 1 && STOPWORDS.has(t[0].norm) && (!h.length || !STOPWORDS.has(h[0].norm))) {
      t.shift();
    }
    while (t.length > 1 && STOPWORDS.has(t[t.length - 1].norm) && (!h.length || !STOPWORDS.has(h[h.length - 1].norm))) {
      t.pop();
    }
    return { h: h, t: t };
  }

  function surfaceJoin(arr, fullStr) {
    if (!arr.length) return '';
    if (fullStr && arr[0].start != null && arr[arr.length - 1].end != null) {
      return fullStr.slice(arr[0].start, arr[arr.length - 1].end).replace(/\s+/g, ' ').trim();
    }
    return arr.map(x => x.surface).join(' ');
  }

  const AMBIGUOUS_COMMON_WORDS = new Set([
    'retention', 'wrong', 'face', 'of', 'plus', 'line', 'track', 'pit', 'cook', 'station', 'ratio', 'severe', 'mild', 'fluid', 'room', 'north', 'south', 'old', 'days', 'weeks'
  ]);

  function alignCalibration(rawTranscript, opts) {
    opts = opts || {};
    const targetText = String(opts.targetText || CALIBRATION_TEXT).trim();
    const cleanedRaw = collapseLoops(String(rawTranscript || '')).trim();
    const T = tokenizeCanonical(targetText);
    const H = tokenizeCanonical(cleanedRaw);

    if (!H.length) {
      return {
        score: 0,
        matchedTokens: 0,
        totalTokens: T.length,
        suggestions: [],
        rawTranscript: cleanedRaw
      };
    }

    const ops = alignTokens(T, H);

    const blocks = [];
    let cur = null;
    for (let k = 0; k < ops.length; k++) {
      const op = ops[k];
      if (op.type === 'match') {
        if (cur) { cur.nextMatch = op; blocks.push(cur); cur = null; }
        blocks.push({ kind: 'match', op: op });
      } else {
        if (!cur) {
          const prev = blocks.length && blocks[blocks.length - 1].kind === 'match' ? blocks[blocks.length - 1].op : null;
          cur = { kind: 'diff', t: [], h: [], prevMatch: prev, nextMatch: null };
        }
        if (op.t) cur.t.push(op.t);
        if (op.h) cur.h.push(op.h);
      }
    }
    if (cur) blocks.push(cur);

    let matchedCount = 0;
    const suggestions = [];
    const seen = new Set();

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const blk = blocks[bIdx];
      if (blk.kind === 'match') {
        matchedCount++;
        continue;
      }
      if (!blk.t.length || !blk.h.length) continue;

      const rawTargetSpan = surfaceJoin(blk.t, targetText);
      const rawHeardSpan = surfaceJoin(blk.h, cleanedRaw);

      const cTarget = canonicalizeForCompare(rawTargetSpan);
      const cHeard = canonicalizeForCompare(rawHeardSpan);
      if (cTarget === cHeard) {
        matchedCount += blk.t.length;
        continue;
      }

      const trimmed = trimBoundaryStopwords(blk.h, blk.t);
      let hArr = trimmed.h;
      let tArr = trimmed.t;
      if (!hArr.length || !tArr.length) continue;

      let heardPhrase = surfaceJoin(hArr, cleanedRaw);
      let targetPhrase = surfaceJoin(tArr, targetText);

      if (canonicalizeForCompare(heardPhrase) === canonicalizeForCompare(targetPhrase)) {
        matchedCount += blk.t.length;
        continue;
      }

      if (hArr.length > 5 || tArr.length > 5) continue;

      if (hArr.length === 1 && AMBIGUOUS_COMMON_WORDS.has(hArr[0].norm)) {
        const hasPunctBetween = (str, a, b) => a && b && /[,.;:!?]/.test(str.slice(a.end, b.start));
        const canPrev = blk.prevMatch && !STOPWORDS.has(blk.prevMatch.t.norm) && !hasPunctBetween(cleanedRaw, blk.prevMatch.h, hArr[0]);
        const canNext = blk.nextMatch && !STOPWORDS.has(blk.nextMatch.t.norm) && !hasPunctBetween(cleanedRaw, hArr[hArr.length - 1], blk.nextMatch.h);
        if (canPrev) {
          hArr = [blk.prevMatch.h].concat(hArr);
          tArr = [blk.prevMatch.t].concat(tArr);
        } else if (canNext) {
          hArr = hArr.concat([blk.nextMatch.h]);
          tArr = tArr.concat([blk.nextMatch.t]);
        }
        heardPhrase = surfaceJoin(hArr, cleanedRaw);
        targetPhrase = surfaceJoin(tArr, targetText);
      }

      if (hArr.length === 2 && hArr[0].norm === 'of' && AMBIGUOUS_COMMON_WORDS.has(hArr[1].norm) && blk.prevMatch) {
        hArr = [blk.prevMatch.h].concat(hArr);
        tArr = [blk.prevMatch.t].concat(tArr);
        heardPhrase = surfaceJoin(hArr, cleanedRaw);
        targetPhrase = surfaceJoin(tArr, targetText);
      }

      if (/^\d+$/.test(heardPhrase) && /^\d+$/.test(targetPhrase)) continue;
      if (heardPhrase.length < 2) continue;

      const key = heardPhrase.toLowerCase();
      if (key === targetPhrase.toLowerCase() || seen.has(key)) continue;
      seen.add(key);

      const cleanTarget = !/,/.test(heardPhrase) ? targetPhrase.replace(/,\s*/g, ' ').replace(/\s+/g, ' ').trim() : targetPhrase;
      suggestions.push({
        spoken: heardPhrase,
        replacement: cleanTarget,
        selected: true
      });
    }

    const score = T.length ? Math.min(100, Math.max(0, Math.round((matchedCount / T.length) * 100))) : 0;

    return {
      score: score,
      matchedTokens: matchedCount,
      totalTokens: T.length,
      suggestions: suggestions,
      rawTranscript: cleanedRaw
    };
  }

  function dependencies(opts) {
    let md=(root && root.MedDictate) || null;
    let store=(opts && opts.personalStore) || (root && root.MedDictatePersonal) || null;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { if (!md) md=require('./core.js'); } catch (_) {}
      try { if (!store) store=require('./personal-dict.js').store; } catch (_) {}
    }
    let entries=[];
    try {
      if (opts && Array.isArray(opts.personal)) entries=opts.personal;
      else if (store && typeof store.list==='function') entries=store.list() || [];
    } catch (_) {}
    return {md:md,entries:entries};
  }
  const phraseKey=v=>String(v==null?'':v).trim().replace(/\s+/g,' ').toLowerCase();
  const samePhrase=(a,b)=>phraseKey(a)===phraseKey(b);

  function analyzeCalibration(rawTranscript,opts) {
    opts=opts||{};
    const script=CALIBRATION_SCRIPTS[scriptIndex(opts.script)];
    const targetText=String(opts.targetText||script.text).trim();
    const cleanedRaw=collapseLoops(String(rawTranscript||'')).trim();
    const dep=dependencies(opts);
    const raw=alignCalibration(cleanedRaw,{targetText:targetText});
    if (!tokenizeDisplay(cleanedRaw).length) {
      return Object.assign({},raw,{rawScore:0,tunedScore:0,tunedTranscript:cleanedRaw,dictionaryCount:dep.entries.length,targetText:targetText});
    }
    let tunedTranscript=cleanedRaw;
    try {
      if (dep.md && typeof dep.md.normalize==='function') {
        const n=dep.md.normalize(cleanedRaw,{mode:'board',packs:['obgyn'],site:'csm',personal:dep.entries});
        if(n && typeof n.text==='string') tunedTranscript=n.text.trim();
      }
    } catch (_) { tunedTranscript=cleanedRaw; }
    const tuned=tunedTranscript===cleanedRaw ? raw : alignCalibration(tunedTranscript,{targetText:targetText});
    const suggestions=[],seen=new Set();
    for(const candidate of tuned.suggestions) {
      let item=Object.assign({},candidate);
      // Preserve original wording if the normalizer changed the misheard phrase into something else.
      if(!cleanedRaw.toLowerCase().includes(item.spoken.toLowerCase())) {
        const original=raw.suggestions.find(r=>samePhrase(r.replacement,item.replacement));
        if(original)item=Object.assign({},original);
      }
      const alreadySaved=dep.entries.some(e=>e &&
        ((samePhrase(e.spoken,item.spoken)&&samePhrase(e.replacement,item.replacement)) ||
         (samePhrase(e.spoken,candidate.spoken)&&samePhrase(e.replacement,candidate.replacement))));
      const key=phraseKey(item.spoken);
      if(alreadySaved||seen.has(key))continue;
      seen.add(key);
      suggestions.push(item);
    }
    return {
      score:tuned.score,rawScore:raw.score,tunedScore:tuned.score,
      matchedTokens:tuned.matchedTokens,totalTokens:tuned.totalTokens,
      suggestions:suggestions,rawTranscript:cleanedRaw,tunedTranscript:tunedTranscript,
      dictionaryCount:dep.entries.length,targetText:targetText
    };
  }

  function saveSuggestions(suggestions, personalStore) {
    const store = personalStore || (root && root.MedDictatePersonal);
    if (!store || typeof store.set !== 'function') return 0;
    let count = 0;
    for (const item of (suggestions || [])) {
      if (!item || item.selected === false) continue;
      const s = String(item.spoken || '').trim();
      const r = String(item.replacement || '').trim();
      if (!s || !r || s.toLowerCase() === r.toLowerCase()) continue;
      store.set(s, r);
      count++;
    }
    return count;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderHighlightedScript(index) {
    const script=CALIBRATION_SCRIPTS[scriptIndex(index)];
    const escaped=script.highlights.slice().sort((a,b)=>b.length-a.length).map(p=>p.split('').map(c=>'.*+?^$()[]{}|\\'.includes(c)?'\\'+c:c).join(''));
    const re=new RegExp(escaped.join('|'),'g');
    let html='',pos=0,m;
    while((m=re.exec(script.text))!==null){
      html+=esc(script.text.slice(pos,m.index))+'<mark class="md-calib-hl">'+esc(m[0])+'</mark>';
      pos=m.index+m[0].length;
    }
    return html+esc(script.text.slice(pos));
  }

  let selectedScriptMemory = 0;

  function openModal(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return;
    let mask = document.getElementById('mdCalibMask');
    if (!mask) {
      mask = document.createElement('div');
      mask.id = 'mdCalibMask';
      mask.className = 'md-modal-mask';
      mask.setAttribute('role', 'dialog');
      mask.setAttribute('aria-modal', 'true');
      mask.setAttribute('aria-label', 'Tune My Voice — 60-Second Calibration');
      mask.innerHTML =
        '<div class="md-modal-card md-calib-card">' +
          '<div class="md-modal-head">' +
            '<h3>🎙️ Tune My Voice <span class="md-beta-tag">60-Sec Calibration</span></h3>' +
            '<button type="button" class="md-close" id="mdCalibClose" aria-label="Close">×</button>' +
          '</div>' +
          '<p class="md-modal-sub">Read this 3-sentence OB script aloud once. On-device alignment catches every term your voice &amp; speech engine miss and saves fixes straight to your Personal Dictionary. <strong>100% on-device, zero PHI.</strong></p>' +
          '<div class="md-calib-picker" role="group" aria-label="Calibration script">' +
            '<button type="button" data-calib-script="0" aria-pressed="true" class="is-active">Script 1</button>' +
            '<button type="button" data-calib-script="1" aria-pressed="false">Script 2</button>' +
          '</div>' +
          '<div class="md-calib-script-title" id="mdCalibScriptTitle"></div>' +
          '<div class="md-model-toggle" id="mdCalibModelToggle" role="group" aria-label="Speech model accuracy"></div>' +
          '<div class="md-calib-script" id="mdCalibScript">' + renderHighlightedScript() + '</div>' +
          '<div class="md-audio-status" id="mdCalibStatus" role="status">Tap Record Calibration and read the script above at your normal pace.</div>' +
          '<div class="md-progress-wrap" id="mdCalibProgWrap" hidden><div class="md-progress-bar" id="mdCalibProgBar"></div></div>' +
          '<div class="md-audio-actions">' +
            '<button type="button" class="md-btn-primary" id="mdCalibRecord">🎙️ Record Calibration</button>' +
            '<button type="button" class="md-btn-stop" id="mdCalibStop" hidden>Stop &amp; Analyze</button>' +
            '<span class="md-calib-timer" id="mdCalibTimer" hidden>00:00</span>' +
          '</div>' +
          '<details class="md-calib-manual" id="mdCalibManual">' +
            '<summary>Or dictate with iOS keyboard mic / paste transcript</summary>' +
            '<textarea id="mdCalibInput" rows="3" placeholder="Tap here and use your iPhone keyboard mic to read the script above, or paste a raw transcript to calibrate…"></textarea>' +
            '<div class="md-calib-manual-row">' +
              '<button type="button" class="md-btn-sec" id="mdCalibAnalyzeBtn">Analyze Transcript</button>' +
            '</div>' +
          '</details>' +
          '<div id="mdCalibResults" class="md-calib-results" hidden></div>' +
          '<div class="md-modal-msg" id="mdCalibMsg" role="status"></div>' +
        '</div>';
      document.body.appendChild(mask);
      mask.addEventListener('click', ev => { if (ev.target === mask) closeModal(); });
    }

    const closeBtn = mask.querySelector('#mdCalibClose');
    const modelToggle = mask.querySelector('#mdCalibModelToggle');
    const statusEl = mask.querySelector('#mdCalibStatus');
    const progWrap = mask.querySelector('#mdCalibProgWrap');
    const progBar = mask.querySelector('#mdCalibProgBar');
    const recordBtn = mask.querySelector('#mdCalibRecord');
    const stopBtn = mask.querySelector('#mdCalibStop');
    const timerEl = mask.querySelector('#mdCalibTimer');
    const inputEl = mask.querySelector('#mdCalibInput');
    const analyzeBtn = mask.querySelector('#mdCalibAnalyzeBtn');
    const resultsEl = mask.querySelector('#mdCalibResults');
    const msgEl = mask.querySelector('#mdCalibMsg');

    let activeStream = null;
    let activeRecorder = null;
    let timerHandle = null;
    let currentResult = null;
    let selectedScript = scriptIndex(opts.script != null ? opts.script : selectedScriptMemory);

    function stopRecording() {
      if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        try { activeRecorder.stop(); } catch (_) {}
      }
      activeRecorder = null;
      if (activeStream) {
        activeStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        activeStream = null;
      }
    }

    function setStatus(msg, isErr) {
      statusEl.textContent = msg;
      statusEl.className = 'md-audio-status' + (isErr ? ' is-err' : '');
    }
    function setProg(pct) {
      if (pct == null) { progWrap.hidden = true; return; }
      progWrap.hidden = false;
      progBar.style.width = Math.max(2, Math.min(100, pct)) + '%';
    }
    function renderModelToggle() {
      const A = root && root.MedDictateAudio;
      if (!A || typeof A.renderModelToggle !== 'function') { modelToggle.hidden = true; return; }
      modelToggle.hidden = false;
      A.renderModelToggle(modelToggle);
    }

    const busy = () => !!activeRecorder || !!activeStream || recordBtn.disabled || recordBtn.hidden;
    function renderScript() {
      const script=CALIBRATION_SCRIPTS[selectedScript];
      selectedScriptMemory=selectedScript;
      mask.querySelector('#mdCalibScript').innerHTML=renderHighlightedScript(selectedScript);
      mask.querySelector('#mdCalibScriptTitle').textContent='Script '+(selectedScript+1)+' — '+script.title;
      mask.querySelectorAll('[data-calib-script]').forEach(btn=>{
        const on=Number(btn.getAttribute('data-calib-script'))===selectedScript;
        btn.classList.toggle('is-active',on);
        btn.setAttribute('aria-pressed',on?'true':'false');
      });
    }
    function clearResults() {
      currentResult=null;
      inputEl.value='';
      resultsEl.hidden=true;
      resultsEl.innerHTML='';
      msgEl.textContent='';
      setProg(null);
    }
    function selectScript(index) {
      if(index===selectedScript)return;
      if(busy()){setStatus('Finish the current recording and transcription before switching scripts.');return;}
      selectedScript=scriptIndex(index);
      mask._calibScript=selectedScript;
      clearResults();
      renderScript();
      setStatus('Ready for Script '+(selectedScript+1)+'. Tap Record Calibration and read the script above.');
      try{mask.querySelector('.md-modal-card').scrollTop=0;}catch(_){}
    }
    mask.querySelectorAll('[data-calib-script]').forEach(btn=>{
      btn.onclick=()=>selectScript(Number(btn.getAttribute('data-calib-script')));
    });

    function scoreHeader(res) {
      const delta=res.tunedScore-res.rawScore;
      const count=dependencies({}).entries.length;
      const n=res.suggestions.length;
      const label=delta===0&&n===0
        ? 'Tuned '+res.tunedScore+'% · Your dictionary caught everything!'
        : 'Raw '+res.rawScore+'% → Tuned '+res.tunedScore+'% ('+(delta>=0?'+':'')+delta+'%)';
      const cls=res.score>=85?'good':(res.score>=65?'mid':'low');
      return '<div class="md-calib-score '+cls+'"><strong>'+esc(label)+'</strong></div>'+
        (n?'<p class="md-calib-new">'+n+' new personal voice fix'+(n===1?'':'es')+' ready</p>':'')+
        '<p class="md-calib-dict">Personal Dictionary: '+count+' custom fix'+(count===1?'':'es')+' active</p>';
    }

    function renderResults(res, afterSave) {
      currentResult = res;
      resultsEl.hidden = false;
      const n = res.suggestions.length;

      if (!n) {
        resultsEl.innerHTML =
          scoreHeader(res) +
          '<p class="md-modal-sub">No new voice fixes to save.</p>' +
          '<div class="md-audio-actions"><button type="button" class="md-btn-sec" id="mdCalibRerun">Re-run Calibration</button></div>';
      } else {
        const chipsHtml = res.suggestions.map((s, idx) =>
          '<label class="md-calib-chip' + (s.selected ? ' is-on' : '') + '">' +
            '<input type="checkbox" data-calib-idx="' + idx + '"' + (s.selected ? ' checked' : '') + '>' +
            '<span class="md-calib-heard">heard</span> ' +
            '<input type="text" class="md-calib-edit-spoken" data-calib-spoken="' + idx + '" value="' + esc(s.spoken) + '" aria-label="Heard phrase">' +
            '<span class="md-arrow">→</span>' +
            '<input type="text" class="md-calib-edit-rep" data-calib-rep="' + idx + '" value="' + esc(s.replacement) + '" aria-label="Replacement phrase">' +
          '</label>'
        ).join('');
        const selCount = res.suggestions.filter(s => s.selected).length;
        resultsEl.innerHTML =
          scoreHeader(res) +
          '<div class="md-calib-chips">' + chipsHtml + '</div>' +
          '<div class="md-audio-actions">' +
            '<button type="button" class="md-btn-primary" id="mdCalibSave">Save Selected to My Dictionary (' + selCount + ')</button>' +
            '<button type="button" class="md-btn-sec" id="mdCalibRerun">Re-run</button>' +
          '</div>';
      }

      const saveBtn = resultsEl.querySelector('#mdCalibSave');
      const updateSaveCount = () => {
        if (!saveBtn || !currentResult) return;
        const c = currentResult.suggestions.filter(s => s.selected).length;
        saveBtn.textContent = 'Save Selected to My Dictionary (' + c + ')';
        saveBtn.disabled = c === 0;
      };
      resultsEl.querySelectorAll('[data-calib-idx]').forEach(cb => {
        cb.onchange = () => {
          const i = Number(cb.getAttribute('data-calib-idx'));
          if (currentResult && currentResult.suggestions[i]) {
            currentResult.suggestions[i].selected = cb.checked;
            cb.closest('.md-calib-chip').classList.toggle('is-on', cb.checked);
            updateSaveCount();
          }
        };
      });
      resultsEl.querySelectorAll('[data-calib-spoken]').forEach(inp => {
        inp.oninput = () => {
          const i = Number(inp.getAttribute('data-calib-spoken'));
          if (currentResult && currentResult.suggestions[i]) currentResult.suggestions[i].spoken = inp.value;
        };
      });
      resultsEl.querySelectorAll('[data-calib-rep]').forEach(inp => {
        inp.oninput = () => {
          const i = Number(inp.getAttribute('data-calib-rep'));
          if (currentResult && currentResult.suggestions[i]) currentResult.suggestions[i].replacement = inp.value;
        };
      });
      if (saveBtn) {
        saveBtn.onclick = () => {
          const original = currentResult.rawTranscript;
          const saved = saveSuggestions(currentResult.suggestions);
          msgEl.textContent = saved
            ? 'Saved ' + saved + ' voice fix' + (saved === 1 ? '' : 'es') + ' to My Dictionary! Every future Audio Recap and dictation will apply them automatically.'
            : 'No fixes selected to save.';
          if (saved > 0) {
            const updated = analyzeCalibration(original, { script: selectedScript });
            renderResults(updated, true);
            setStatus('Analyzed on-device with your updated dictionary (' + updated.tunedScore + '% match).');
          }
          if (typeof opts.onSaved === 'function') opts.onSaved(saved);
        };
      }
      const rerunBtn = resultsEl.querySelector('#mdCalibRerun');
      if (rerunBtn && afterSave) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.id = 'mdCalibSwitch';
        sw.className = 'md-btn-primary';
        const other = selectedScript === 0 ? 1 : 0;
        sw.textContent = 'Switch to Script ' + (other + 1);
        sw.onclick = () => selectScript(other);
        rerunBtn.insertAdjacentElement('afterend', sw);
      }
      if (rerunBtn) {
        rerunBtn.onclick = () => {
          resultsEl.hidden = true;
          msgEl.textContent = '';
          setStatus('Ready to re-record. Tap Record Calibration when ready.');
        };
      }
    }

    function runAnalysis(rawText) {
      const txt = String(rawText || '').trim();
      if (!txt) {
        setStatus('No transcript detected yet — record or dictate the script first.', true);
        return;
      }
      const res = analyzeCalibration(txt, { script: selectedScript });
      setStatus('Analyzed on-device. ' + (res.suggestions.length ? 'Review new fixes below and tap Save.' : 'No new fixes to save.'));
      setProg(null);
      renderResults(res);
    }

    function closeModal() {
      stopRecording();
      mask.classList.remove('open');
      recordBtn.hidden = false;
      stopBtn.hidden = true;
      timerEl.hidden = true;
      setProg(null);
    }

    closeBtn.onclick = closeModal;
    analyzeBtn.onclick = () => runAnalysis(inputEl.value);

    recordBtn.onclick = async () => {
      msgEl.textContent = '';
      resultsEl.hidden = true;
      const A = root && root.MedDictateAudio;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('Microphone API unavailable here. Open the iOS keyboard mic box below to calibrate with keyboard dictation.', true);
        const det = mask.querySelector('#mdCalibManual');
        if (det) det.open = true;
        return;
      }
      if (!A || typeof A.transcribeBlob !== 'function') {
        setStatus('On-device audio engine not loaded.', true);
        return;
      }
      try {
        setStatus('Requesting microphone permission…');
        activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported)
          ? (['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '')
          : '';
        activeRecorder = mime ? new MediaRecorder(activeStream, { mimeType: mime }) : new MediaRecorder(activeStream);
        const chunks = [];
        activeRecorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        activeRecorder.onstop = async () => {
          const blob = new Blob(chunks, { type: (activeRecorder && activeRecorder.mimeType) || 'audio/webm' });
          stopRecording();
          recordBtn.hidden = false;
          stopBtn.hidden = true;
          timerEl.hidden = true;
          if (!blob.size) return;
          try {
            recordBtn.disabled = true;
            const raw = await A.transcribeBlob(blob, info => {
              if (info && info.text) setStatus(info.text);
              if (info && typeof info.pct === 'number') setProg(info.pct);
            });
            recordBtn.disabled = false;
            if (inputEl) inputEl.value = raw;
            runAnalysis(raw);
          } catch (err) {
            recordBtn.disabled = false;
            setProg(null);
            setStatus('On-device transcription error: ' + ((err && err.message) || err) + '. You can still use the iOS keyboard mic box below.', true);
          }
        };
        activeRecorder.start();
        recordBtn.hidden = true;
        stopBtn.hidden = false;
        timerEl.hidden = false;
        let elapsed = 0;
        timerEl.textContent = '00:00';
        setStatus('Recording on-device… read the highlighted script above, then tap Stop & Analyze.');
        timerHandle = setInterval(() => {
          elapsed++;
          const m = Math.floor(elapsed / 60), s = elapsed % 60;
          timerEl.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
          if (elapsed >= 60 && activeRecorder && activeRecorder.state === 'recording') activeRecorder.stop();
        }, 1000);
      } catch (err) {
        stopRecording();
        setStatus('Microphone unavailable (' + ((err && err.message) || (err && err.name) || 'denied') + '). Use the iOS keyboard mic box below.', true);
        const det = mask.querySelector('#mdCalibManual');
        if (det) det.open = true;
      }
    };

    stopBtn.onclick = () => {
      if (activeRecorder && activeRecorder.state === 'recording') activeRecorder.stop();
    };

    renderModelToggle();
    if (mask._calibScript != null && mask._calibScript !== selectedScript) clearResults();
    else if (currentResult) renderResults(analyzeCalibration(currentResult.rawTranscript, {script:selectedScript}));
    renderScript();
    mask._calibScript = selectedScript;
    msgEl.textContent = '';
    setProg(null);
    mask.classList.add('open');
  }

  return {
    CALIBRATION_TEXT: CALIBRATION_TEXT,
    HIGHLIGHT_PHRASES: HIGHLIGHT_PHRASES,
    CALIBRATION_SCRIPTS: CALIBRATION_SCRIPTS,
    analyzeCalibration: analyzeCalibration,
    saveSuggestions: saveSuggestions,
    canonicalizeForCompare: canonicalizeForCompare,
    open: openModal
  };
}));
