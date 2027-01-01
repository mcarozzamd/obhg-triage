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
    'She presented with leakage of fluid, ROM Plus positive, AROM, GBS positive on penicillin, protein-creatinine ratio 0.8, vertex presentation, cervix 3 centimeters 100 percent effaced and minus 2 station. ' +
    'She desires an epidural, Pitocin augmentation, and admission to Labor and Delivery for TOLAC.';

  const HIGHLIGHT_PHRASES = [
    'North 238 AB', 'G2P1', '38 weeks 6 days', 'chronic hypertension', 'labetalol 100 mg PO BID',
    'preeclampsia with severe features', 'magnesium sulfate', 'IV hydralazine',
    'ROM Plus positive', 'AROM', 'GBS positive', 'penicillin', 'protein-creatinine ratio 0.8',
    'vertex presentation', 'cervix 3 centimeters 100 percent effaced', 'minus 2 station',
    'epidural', 'Pitocin augmentation', 'Labor and Delivery', 'TOLAC'
  ];

  const NUMBER_WORDS = {
    'zero': '0', 'oh': '0', 'one': '1', 'two': '2', 'to': '2', 'too': '2', 'three': '3',
    'four': '4', 'for': '4', 'five': '5', 'six': '6', 'seven': '7', 'eight': '8',
    'nine': '9', 'ten': '10', 'twenty': '20', 'thirty': '30', 'thirty-eight': '38',
    'twenty-six': '26', 'hundred': '100', 'minus': '-', 'negative': '-'
  };

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'is', 'was', 'are', 'at', 'on', 'in', 'to', 'of', 'for', 'with', 'and', 'she', 'her', 'his', 'be'
  ]);

  function canonicalizeForCompare(str) {
    let s = String(str || '').toLowerCase();
    s = s.replace(/[’']/g, "'");
    s = s.replace(/\b(\d{2})\s*w(?:eeks?)?\s*(\d)\s*d(?:ays?)?\b/g, '$1 weeks $2 days');
    s = s.replace(/\b(\d{2})\.(\d)\s*(?:weeks?|wks?)?\b/g, '$1 weeks $2 days');
    s = s.replace(/\b(\d{2})\s+and\s+(\d)\b/g, '$1 weeks $2 days');
    s = s.replace(/\bn\s*(\d{3})\b/g, 'north $1');
    s = s.replace(/\b(\d+)\s*-\s*year\s*-\s*old\b/g, '$1 year old');
    s = s.replace(/\b(\d+)\s*(?:yo|y\/o|y\.o\.)\b/g, '$1 year old');
    s = s.replace(/\bl\s*&\s*d\b/g, 'labor and delivery');
    s = s.replace(/\bmilligrams?\b/g, 'mg');
    s = s.replace(/\bcentimeters?\b/g, 'cm');
    s = s.replace(/%/g, ' percent');
    s = s.replace(/\b(\d+)\s*cm\b/g, '$1 cm');
    s = s.replace(/\b(\d+)\s*mg\b/g, '$1 mg');
    s = s.replace(/\b(\d+)\s*percent\b/g, '$1 percent');
    s = s.replace(/\bp\.?o\.?\s*b\.?i\.?d\.?\b/g, 'po bid');
    s = s.replace(/\bi\.?v\.?\b/g, 'iv');
    s = s.replace(/\bminus\s+(\d)\b/g, '-$1');
    s = s.replace(/\bnegative\s+(\d)\b/g, '-$1');
    s = s.replace(/\bzero\s+point\s+eight\b/g, '0.8');
    s = s.replace(/\bpoint\s+eight\b/g, '0.8');
    s = s.replace(/\bone\s+hundred\b/g, '100');
    s = s.replace(/\btwenty[\s-]+six\b/g, '26');
    s = s.replace(/\bthirty[\s-]+eight\b/g, '38');
    s = s.replace(/\bthree\b/g, '3');
    s = s.replace(/\bsix\b/g, '6');
    s = s.replace(/\btwo\b/g, '2');
    s = s.replace(/\bg\s*2\s*p\s*1\b/g, 'g2p1');
    s = s.replace(/\bpresents\b/g, 'presented');
    s = s.replace(/[-–—]/g, ' ');
    s = s.replace(/[.,;:!?()"']/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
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

  function analyzeCalibration(rawTranscript, opts) {
    opts = opts || {};
    const targetText = String(opts.targetText || CALIBRATION_TEXT).trim();
    const cleanedRaw = collapseLoops(String(rawTranscript || '')).trim();
    const T = tokenizeDisplay(targetText);
    const H = tokenizeDisplay(cleanedRaw);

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

  function renderHighlightedScript() {
    let html = esc(CALIBRATION_TEXT);
    for (const phrase of HIGHLIGHT_PHRASES) {
      const ep = esc(phrase);
      html = html.replace(ep, '<mark class="md-calib-hl">' + ep + '</mark>');
    }
    return html;
  }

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

    function renderResults(res) {
      currentResult = res;
      resultsEl.hidden = false;
      const n = res.suggestions.length;
      const scoreClass = res.score >= 85 ? 'good' : (res.score >= 65 ? 'mid' : 'low');
      if (!n) {
        resultsEl.innerHTML =
          '<div class="md-calib-score ' + scoreClass + '"><strong>' + res.score + '% match</strong> · No voice fixes needed!</div>' +
          '<p class="md-modal-sub">Your speech engine matched every clinical phrase cleanly.</p>' +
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
          '<div class="md-calib-score ' + scoreClass + '"><strong>' + res.score + '% match</strong> · ' + n + ' personal voice fix' + (n === 1 ? '' : 'es') + ' ready</div>' +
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
          const saved = saveSuggestions(currentResult.suggestions);
          msgEl.textContent = saved
            ? 'Saved ' + saved + ' voice fix' + (saved === 1 ? '' : 'es') + ' to My Dictionary! Every future Audio Recap and dictation will apply them automatically.'
            : 'No fixes selected to save.';
          if (typeof opts.onSaved === 'function') opts.onSaved(saved);
        };
      }
      const rerunBtn = resultsEl.querySelector('#mdCalibRerun');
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
      const res = analyzeCalibration(txt);
      setStatus('Analyzed on-device (' + res.score + '% match). Review fixes below and tap Save.');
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
    msgEl.textContent = '';
    setProg(null);
    mask.classList.add('open');
  }

  return {
    CALIBRATION_TEXT: CALIBRATION_TEXT,
    HIGHLIGHT_PHRASES: HIGHLIGHT_PHRASES,
    analyzeCalibration: analyzeCalibration,
    saveSuggestions: saveSuggestions,
    canonicalizeForCompare: canonicalizeForCompare,
    open: openModal
  };
}));
