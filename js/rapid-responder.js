/* Rapid Responder — Live Emergency + Simulation Drills.
 * All clinical text, doses, timers, checklists and answer keys are rendered VERBATIM
 * from data/code-resus-clinical-spec.json and data/sim-drills-clinical-spec.json
 * (verified clinical specs). 100% offline, zero PHI: nothing leaves this device. */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- engine
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtMMSS(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return (m < 100 ? pad2(m) : String(m)) + ':' + pad2(s);
  }
  function fmtClock(d) { d = d || new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }

  // Minute of life in progress: 0:00–0:59 -> minute 1, 1:00–1:59 -> minute 2, ...
  function nrpMinuteOfLife(elapsedSec) { return Math.floor(Math.max(0, elapsedSec) / 60) + 1; }
  function spo2TargetForMinute(targets, minute) {
    const sorted = targets.slice().sort((a, b) => a.minute - b.minute);
    const exact = sorted.find(t => t.minute === minute) || null;
    let lower = null, upper = null;
    for (const t of sorted) { if (t.minute <= minute) lower = t; if (t.minute > minute && !upper) upper = t; }
    return { minute: minute, exact: exact, lower: lower, upper: upper, beyondTable: minute > sorted[sorted.length - 1].minute };
  }
  function nrpWeightRow(rows, kg) { return rows.find(r => Number(r.weightKg) === Number(kg)) || null; }

  function pphRatio(counts) {
    const prbc = counts.prbc | 0, ffp = counts.ffp | 0, plt = counts.plt | 0, cryo = counts.cryo | 0;
    const gap = prbc - ffp;
    let level = 'ok';
    if (gap >= 3) level = 'red'; else if (gap >= 2) level = 'amber';
    const ratio = ffp > 0 ? (Math.round((prbc / ffp) * 10) / 10) + ':1' : (prbc > 0 ? prbc + ':0' : '0:0');
    return { prbc: prbc, ffp: ffp, plt: plt, cryo: cryo, gap: gap, level: level, warn: gap >= 2, ratio: ratio, label: 'PRBC:FFP ' + prbc + ':' + ffp };
  }

  function pmcdState(elapsedSec, timers) {
    const inc = timers.pmcdIncisionTargetSec, del = timers.pmcdDeliveryTargetSec;
    let level = 'normal';
    if (elapsedSec >= inc) level = 'red'; else if (elapsedSec >= inc - 60) level = 'amber';
    return {
      incisionRemaining: Math.max(0, inc - elapsedSec),
      deliveryRemaining: Math.max(0, del - elapsedSec),
      incisionPassed: elapsedSec >= inc,
      deliveryPassed: elapsedSec >= del,
      level: level
    };
  }
  function cycleRemaining(elapsedSec, cycleStartSec, cycleSec) {
    const into = Math.max(0, elapsedSec - cycleStartSec) % cycleSec;
    return into === 0 && elapsedSec > cycleStartSec ? cycleSec : cycleSec - into;
  }

  // ---- drill grading (per spec gradingGuidance)
  function foldText(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/micrograms?|mcgs?\b/g, 'mcg')
      .replace(/milligrams?/g, 'mg')
      .replace(/\bgrams?\b/g, 'g')
      .replace(/milliliters?|millilitres?/g, 'ml')
      .replace(/\bplus\b/g, '+')
      .replace(/\bminutes\b/g, 'min').replace(/\bgases\b/g, 'gas')
      .replace(/(\d),(\d{3})\b/g, '$1$2')
      .replace(/[^a-z0-9+'/:%.]+/g, ' ')
      .replace(/(^|\s)\.+|\.+(\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function containsTerm(foldedAnswer, term) {
    const t = foldText(term);
    if (!t) return false;
    const hay = ' ' + foldedAnswer + ' ';
    return hay.indexOf(' ' + t + ' ') >= 0 || hay.indexOf(' ' + t) >= 0 && new RegExp(' ' + t.replace(/[.*+?^$()|[\]\\\/]/g, '\\$&') + '(?=[\\s.,;:!?)]|$)').test(hay);
  }
  function gradeText(step, answer) {
    const folded = foldText(answer);
    // The verified correct option text itself always grades correct (some keys phrase a concept differently from their synonym list).
    if (folded && step.options && step.options[step.correctIndex] != null && folded === foldText(step.options[step.correctIndex])) {
      const groups0 = step.acceptedKeywords || [];
      return { correct: true, matched: groups0.length, total: groups0.length, hits: groups0.map(() => '(correct option)'), folded: folded, exactOption: true };
    }
    const groups = step.acceptedKeywords || [];
    const hits = groups.map(g => g.find(term => containsTerm(folded, term)) || null);
    const matched = hits.filter(Boolean).length;
    const total = groups.length;
    let correct;
    if (!folded) correct = false;
    else if (total >= 3) correct = matched / total >= 0.7 - 1e-9;
    else correct = matched === total;
    return { correct: correct, matched: matched, total: total, hits: hits, folded: folded };
  }
  function normalizeVoice(text, medDictate) {
    const md = medDictate || root.MedDictate;
    if (!md || typeof md.normalize !== 'function') return { raw: text, text: text, corrections: [] };
    const r = md.normalize(String(text || ''), { mode: 'board', packs: ['obgyn'], site: 'csm' });
    return { raw: text, text: r.text, corrections: r.visibleCorrections || r.corrections || [] };
  }
  function gradeVoice(step, spoken, medDictate) {
    const n = normalizeVoice(spoken, medDictate);
    let g = gradeText(step, n.text);
    if (!g.correct && step.options && step.options[step.correctIndex] != null) {
      const optNorm = normalizeVoice(step.options[step.correctIndex], medDictate).text;
      if (foldText(n.text) && foldText(n.text) === foldText(optNorm)) {
        const groups0 = step.acceptedKeywords || [];
        g = { correct: true, matched: groups0.length, total: groups0.length, hits: groups0.map(() => "(correct option)"), folded: foldText(n.text), exactOption: true };
      }
    }
    g.normalized = n.text;
    g.corrections = n.corrections;
    return g;
  }
  function gradeChoice(step, index) { return { correct: Number(index) === Number(step.correctIndex), chosen: Number(index) }; }

  function buildDebrief(run) {
    const steps = run.steps || [];
    const score = steps.filter(s => s.correct).length;
    return {
      scenarioId: run.scenarioId, scenarioTitle: run.scenarioTitle,
      role: run.role, roleLabel: run.roleLabel,
      completedAt: run.completedAt, score: score, total: steps.length,
      durationSec: run.durationSec, untimed: !!run.untimed,
      steps: steps.map(s => ({ stepNumber: s.stepNumber, prompt: s.prompt, mode: s.mode, answer: s.answer, correct: s.correct, correctAnswer: s.correctAnswer, rationale: s.rationale, teachingPearl: s.teachingPearl, wrongChoiceConsequence: s.wrongChoiceConsequence, cardId: s.cardId, timedOut: !!s.timedOut }))
    };
  }
  function debriefText(d, disclaimers) {
    const lines = [];
    lines.push('Rapid Responder — Simulation Drill Debrief (Zero PHI)');
    lines.push('Scenario: ' + d.scenarioTitle);
    lines.push('Role: ' + d.roleLabel);
    lines.push('Completed: ' + d.completedAt);
    lines.push('Score: ' + d.score + '/' + d.total + (d.untimed ? ' (Practice / Untimed)' : ''));
    lines.push('Time taken: ' + fmtMMSS(d.durationSec));
    lines.push('');
    for (const s of d.steps) {
      lines.push('Step ' + s.stepNumber + ': ' + (s.correct ? 'Correct' : 'Missed') + (s.timedOut ? ' (time expired)' : '') + ' [' + s.mode + ']');
      lines.push('  ' + s.prompt);
      lines.push('  Your answer: ' + (s.answer || '(none)'));
      if (!s.correct) lines.push('  Correct answer: ' + s.correctAnswer);
      lines.push('  Rationale: ' + s.rationale);
      lines.push('  Pearl: ' + s.teachingPearl);
      lines.push('  Protocol card: ' + s.cardId);
    }
    lines.push('');
    for (const x of disclaimers || []) lines.push(x);
    return lines.join('\n');
  }
  function eventLogText(trackTitle, events) {
    const lines = ['Rapid Responder — ' + trackTitle + ' — Timestamped Event Log (Zero PHI)'];
    for (const e of events) lines.push(fmtMMSS(e.elapsed) + ' [' + e.clock + '] — ' + e.label);
    return lines.join('\n');
  }

  function mergeSimSpecs(baseSpec) {
    const out = Object.assign({}, baseSpec || {});
    const seen = new Set();
    const scenarios = [];
    for (let i = 0; i < arguments.length; i++) {
      const spec = arguments[i];
      if (!spec || !Array.isArray(spec.scenarios)) continue;
      for (const sc of spec.scenarios) {
        if (!sc || !sc.scenarioId || seen.has(sc.scenarioId)) continue;
        seen.add(sc.scenarioId);
        scenarios.push(sc);
      }
    }
    out.scenarios = scenarios;
    return out;
  }

  // ---- clinical metronome math & specs (AHA 2025 ACLS + AAP NRP 9th Ed)
  const METRONOME_MODES = {
    acls: {
      id: "acls",
      label: "ACLS Compressions",
      shortLabel: "ACLS Compressions",
      standard: "AHA 2025",
      defaultBpm: 110,
      minBpm: 100,
      maxBpm: 120,
      stepBpm: 5,
      breathIntervalMs: 6000,
      breathsPerMinAdvAirway: 10,
      ratioCompressions: 30,
      ratioBreaths: 2
    },
    nrp_3_1: {
      id: "nrp_3_1",
      label: "NRP 3:1 Compressions + Breaths",
      shortLabel: "NRP 3:1 CPR",
      standard: "AAP NRP 9th Ed",
      defaultBpm: 120,
      minBpm: 120,
      maxBpm: 120,
      stepBpm: 0,
      eventsPerMin: 120,
      compressionsPerMin: 90,
      breathsPerMin: 30,
      cycleMs: 2000,
      cue: "1 · 2 · 3 · BREATHE"
    },
    nrp_ppv: {
      id: "nrp_ppv",
      label: "NRP PPV-Only",
      shortLabel: "NRP PPV-Only",
      standard: "AAP NRP 9th Ed",
      defaultBpm: 50,
      minBpm: 30,
      maxBpm: 60,
      stepBpm: 5,
      cue: "BREATHE · two · three"
    }
  };

  function metronomeConfig(mode, bpm, airway) {
    const spec = METRONOME_MODES[mode] || METRONOME_MODES.acls;
    const raw = (bpm === undefined || bpm === null || bpm === "") ? spec.defaultBpm : Number(bpm);
    const num = Number.isFinite(raw) ? raw : spec.defaultBpm;
    const clampedBpm = Math.min(spec.maxBpm, Math.max(spec.minBpm, Math.round(num)));
    const intervalMs = Math.round((60000 / clampedBpm) * 10) / 10;
    const out = {
      mode: spec.id,
      label: spec.label,
      standard: spec.standard,
      bpm: clampedBpm,
      minBpm: spec.minBpm,
      maxBpm: spec.maxBpm,
      intervalMs: intervalMs
    };
    if (spec.id === "acls") {
      out.airway = airway === "adv" ? "adv" : "30_2";
      out.breathIntervalMs = spec.breathIntervalMs;
      out.breathsPerMin = out.airway === "adv" ? spec.breathsPerMinAdvAirway : null;
      out.ratio = out.airway === "30_2" ? "30:2" : "Continuous + Breath q6s";
    } else if (spec.id === "nrp_3_1") {
      out.eventsPerMin = spec.eventsPerMin;
      out.compressionsPerMin = spec.compressionsPerMin;
      out.breathsPerMin = spec.breathsPerMin;
      out.cycleMs = spec.cycleMs;
      out.cue = spec.cue;
    } else if (spec.id === "nrp_ppv") {
      out.breathsPerMin = clampedBpm;
      out.subBeatMs = Math.round((intervalMs / 3) * 10) / 10;
      out.cue = spec.cue;
    }
    return out;
  }

  function defaultMetronomeModeForTrack(trackId) {
    if (trackId === "nrp") return "nrp_3_1";
    if (trackId === "acls" || trackId === "adult_acls") return "acls";
    return null;
  }

  const Engine = {
    fmtMMSS, fmtClock, nrpMinuteOfLife, spo2TargetForMinute, nrpWeightRow, pphRatio, pmcdState, cycleRemaining,
    foldText, containsTerm, gradeText, gradeChoice, normalizeVoice, gradeVoice, buildDebrief, debriefText, eventLogText,
    mergeSimSpecs, METRONOME_MODES, metronomeConfig, defaultMetronomeModeForTrack
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Engine; return; }
  root.RapidResponder = Engine;

  // ---------------------------------------------------------------- UI
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LIVE_KEY = 'rapidResponder.live.v1';
  const HIST_KEY = 'rapidResponder.drillHistory.v1';
  let CODE = null, SIM = null;

  const params = new URLSearchParams(location.search);
  const from = (params.get('from') || '').toLowerCase();

  function cardLink(id, label) {
    return '<a class="rr-card-link" href="index.html?from=rapid-responder#card=' + encodeURIComponent(id) + '">' + esc(label || id) + ' <span aria-hidden="true">›</span></a>';
  }
  function cardLinks(ids) { return '<div class="rr-card-links">' + ids.map(id => cardLink(id, 'Open ' + id)).join('') + '</div>'; }
  function disclaimersHtml() {
    const d = (CODE && CODE.disclaimers) || [];
    return '<p class="rr-disclaimer"><b>Decision support only · enter no PHI.</b> ' + d.map(esc).join(' ') + '</p>';
  }

  // ---------- live state
  const TRACKS = [
    { id: 'acls', short: 'Maternal ACLS / BLS', sub: 'Pregnancy-Modified' },
    { id: 'adult_acls', short: 'Adult / GYN ACLS / BLS', sub: 'Non-Pregnant' },
    { id: 'nrp', short: 'NRP', sub: 'Neonatal · 9th Ed' },
    { id: 'pph', short: 'PPH / MTP', sub: 'PP-01' },
    { id: 'htn', short: 'Severe HTN / Eclampsia', sub: 'ANT-04 · ANT-11' },
    { id: 'sd', short: 'Shoulder Dystocia', sub: 'LND-06' }
  ];
  function freshLive() {
    return { track: null, running: false, accum: 0, startedAt: null, cycleStart: 0, events: [], seq: 1,
      blood: { prbc: 0, ffp: 0, plt: 0, cryo: 0 }, weight: 3, sopa: {}, docs: {}, causes: {},
      bp: { running: false, accum: 0, startedAt: null, limit: 1200 } };
  }
  let L = freshLive();
  function saveLive() { try { localStorage.setItem(LIVE_KEY, JSON.stringify(L)); } catch (e) {} }
  function loadLive() {
    try { const s = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); if (s && typeof s === 'object') L = Object.assign(freshLive(), s); } catch (e) {}
  }
  function elapsed() { return L.accum + (L.running && L.startedAt ? (Date.now() - L.startedAt) / 1000 : 0); }
  function bpElapsed() { return L.bp.accum + (L.bp.running && L.bp.startedAt ? (Date.now() - L.bp.startedAt) / 1000 : 0); }

  function logEvent(label) {
    L.events.push({ id: L.seq++, label: label, elapsed: Math.floor(elapsed()), clock: fmtClock(new Date()), track: L.track });
    saveLive(); renderLog();
  }

  function renderTrackPicker() {
    $('trackPicker').innerHTML = TRACKS.map(t => '<button type="button" class="rr-track" data-track="' + t.id + '" aria-pressed="' + (L.track === t.id) + '"><span class="rr-track-name">' + esc(t.short) + '</span><span class="rr-track-sub">' + esc(t.sub) + '</span></button>').join('');
  }

  function timerControls() {
    return '<div class="rr-timer-controls">' +
      '<button type="button" class="rr-btn rr-btn-go" id="timerToggle">' + (L.running ? 'Pause' : (elapsed() > 0 ? 'Resume' : 'Start')) + '</button>' +
      '</div>';
  }
  function bigTimer(label, id) {
    return '<div class="rr-big-timer"><div class="rr-timer-label">' + esc(label) + '</div><div class="rr-timer-value" id="' + id + '" role="timer" aria-live="off">' + fmtMMSS(elapsed()) + '</div>' + timerControls() + '</div>';
  }
  function actionGrid(items) {
    return '<div class="rr-actions">' + items.map(a => '<button type="button" class="rr-action' + (a.cls ? ' ' + a.cls : '') + '" data-log="' + esc(a.log) + '"><span class="rr-action-label">' + esc(a.label) + '</span>' + (a.sub ? '<span class="rr-action-sub">' + esc(a.sub) + '</span>' : '') + '</button>').join('') + '</div>';
  }
  function kv(label, value) { return '<div class="rr-kv"><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>'; }

  function renderAcls() {
    const m = CODE.maternalAcls, t = m.timers;
    const mods = m.pregnancyModifications;
    const actions = [
      { label: 'LUD Continuous', log: mods.find(x => x.id === 'lud').label },
      { label: 'Shock / Defib', log: 'Shock / Defibrillation', sub: m.aclsMedicationsAndDefibrillation.find(x => /Defib/.test(x.agent)).dose },
      { label: 'Epi 1 mg IV', log: 'Epinephrine ' + m.aclsMedicationsAndDefibrillation[0].dose, sub: t.epinephrineIntervalLabel },
      { label: 'Amio / Lido', log: 'Amiodarone / Lidocaine', sub: m.aclsMedicationsAndDefibrillation[1].dose },
      { label: 'Ca Gluconate (Mg Tox)', log: 'Calcium Gluconate (Mg toxicity) — ' + m.magnesiumToxicity.immediateAction, sub: m.magnesiumToxicity.cardiacArrestDose, cls: 'warn' },
      { label: '20% Lipid (LAST)', log: '20% lipid emulsion (LAST)', sub: m.specialCausesQuickReference[0].cause },
      { label: 'PMCD Incision', log: 'PMCD incision', cls: 'crit' },
      { label: 'Delivery', log: 'Delivery (PMCD)', cls: 'crit' },
      { label: 'ROSC', log: 'ROSC', cls: 'good' }
    ];
    const rc = m.reversibleCauses;
    const causeList = (arr, prefix) => '<ul class="rr-causes">' + arr.map((c, i) => '<li><label><input type="checkbox" data-cause="' + prefix + i + '"' + (L.causes[prefix + i] ? ' checked' : '') + '><span class="rr-letter">' + esc(c.letter) + '</span><span>' + esc(c.label) + '</span></label>' + cardLink(c.cardId) + '</li>').join('') + '</ul>';
    return '<div class="rr-panel" data-panel="acls">' +
      '<h2 class="rr-panel-title">' + esc(m.title) + '</h2>' +
      '<div class="rr-timer-row">' + bigTimer('Elapsed', 'elapsedTimer') +
        '<div class="rr-countdowns">' +
          '<div class="rr-count" id="pmcdBox"><div class="rr-count-label">PMCD Incision countdown (4:00)</div><div class="rr-count-value" id="pmcdIncision">04:00</div><div class="rr-count-note">' + esc(t.pmcdIncisionLabel) + '</div></div>' +
          '<div class="rr-count" id="deliveryBox"><div class="rr-count-label">Delivery countdown (5:00)</div><div class="rr-count-value" id="pmcdDelivery">05:00</div><div class="rr-count-note">' + esc(t.pmcdDeliveryLabel) + '</div></div>' +
          '<div class="rr-count" id="cycleBox"><div class="rr-count-label">CPR / Rhythm Check cycle</div><div class="rr-count-value" id="cycleTimer">02:00</div><div class="rr-count-note">' + esc(t.cprCycleLabel) + '</div><button type="button" class="rr-btn rr-btn-light" id="resetCycleBtn">Reset 2:00 Cycle</button></div>' +
        '</div>' +
      '</div>' +
      actionGrid(actions) +
      '<details class="rr-drawer" open><summary>Pregnancy modifications &amp; CPR quality</summary><ul class="rr-list">' + mods.map(x => '<li><b>' + esc(x.label) + ':</b> ' + esc(x.detail) + '</li>').join('') + '</ul>' +
        '<dl class="rr-kvs">' + kv('Compression rate', m.blsCpr.compressionRatePerMin + ' /min') + kv('Depth', m.blsCpr.compressionDepth) + kv('Hand placement', m.blsCpr.handPlacement) + kv('Recoil & pauses', m.blsCpr.recoilAndPauses) + kv('Ventilation', m.blsCpr.ventilationRatio) + kv('Fetal monitors', m.blsCpr.fetalMonitors) + '</dl></details>' +
      '<details class="rr-drawer"><summary>Reversible causes — BEAUCHOPS + AHA 2025 A–H</summary><h3>BEAUCHOPS</h3>' + causeList(rc.beauchops, 'b') + '<h3>AHA 2025 A–H</h3>' + causeList(rc.aha2025AtoH, 'a') + '</details>' +
      '<details class="rr-drawer"><summary>Key dose reference</summary>' +
        '<div class="rr-dose-grid">' + m.aclsMedicationsAndDefibrillation.map(x => '<div class="rr-dose"><b>' + esc(x.agent) + '</b><span>' + esc(x.dose) + '</span><small>' + esc(x.cadence) + '</small><small>' + esc(x.notes) + '</small></div>').join('') + '</div>' +
        '<div class="rr-callout"><b>Magnesium toxicity:</b> ' + esc(m.magnesiumToxicity.trigger) + '. ' + esc(m.magnesiumToxicity.immediateAction) + '<br>Arrest: ' + esc(m.magnesiumToxicity.cardiacArrestDose) + '<br>Non-arrest: ' + esc(m.magnesiumToxicity.nonArrestToxicityDose) + '</div>' +
        m.specialCausesQuickReference.map(x => '<div class="rr-callout"><b>' + esc(x.cause) + ':</b> ' + esc(x.action) + ' ' + cardLink(x.cardId) + '</div>').join('') +
        '<h3>Code team roles</h3><ul class="rr-list">' + m.codeTeamRoles.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
        '<p class="rr-muted">' + m.guidelines.map(esc).join(' · ') + '</p>' +
      '</details>' +
      cardLinks(m.liveCardIds) +
    '</div>';
  }

  function humanKey(k) { const s = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2'); return s.charAt(0).toUpperCase() + s.slice(1); }
  function renderAdult() {
    const a = CODE.adult_acls;
    const pathways = Object.keys(a.pathways).map(k => a.pathways[k]);
    const active = pathways.find(p => p.id === L.adultPathway) || pathways[0];
    const pathChecks = (L.adultPaths || {})[active.id] || {};
    const val = v => Array.isArray(v) ? v.join('; ') : v;
    const causes = (arr, prefix, letter) => '<ul class="rr-list rr-adult-causes">' + arr.map((c, i) => {
      const key = prefix + i;
      return '<li><label><input type="checkbox" data-cause="' + key + '"' + (L.causes[key] ? ' checked' : '') + '><span class="rr-letter">' + letter + '</span><span><b>' + esc(c.name) + '</b>: ' + esc(c.action) + '</span></label></li>';
    }).join('') + '</ul>';
    const meds = Object.keys(a.aclsMedicationsAndDefibrillation).map(k => {
      const m = a.aclsMedicationsAndDefibrillation[k];
      return '<div class="rr-dose"><b>' + esc(humanKey(k)) + '</b>' + Object.keys(m).map(f => '<small><b>' + esc(humanKey(f)) + ':</b> ' + esc(val(m[f])) + '</small>').join('') + '</div>';
    }).join('');
    const switchBtn = '<button type="button" class="rr-btn rr-btn-light" data-switch-track="acls">Switch to Maternal ACLS / BLS (≥20 wk)</button>';
    return '<div class="rr-panel" data-panel="adult_acls">' +
      '<h2 class="rr-panel-title">' + esc(a.title) + '</h2>' +
      '<div class="rr-timer-row">' + bigTimer('Elapsed', 'elapsedTimer') +
        '<div class="rr-countdowns"><div class="rr-count" id="cycleBox"><div class="rr-count-label">CPR / Rhythm Check cycle</div><div class="rr-count-value" id="cycleTimer">02:00</div><div class="rr-count-note">' + esc(a.timers.cprRhythmCheckLabel) + '</div><button type="button" class="rr-btn rr-btn-light" id="resetCycleBtn">Reset 2:00 Cycle</button></div>' +
        '<p class="rr-callout">' + esc(a.timers.epinephrineIntervalLabel) + '</p></div>' +
      '</div>' +
      '<div class="rr-callout rr-adult-scope"><b>Non-Pregnant</b> — ' + esc(a.scope) + '<p>' + esc(a.gynPerioperativePearls[2]) + '</p>' + switchBtn + '</div>' +
      '<div class="rr-actions">' + a.actionButtons.map(x => '<button type="button" class="rr-action' + (x.id === 'rosc' ? ' good' : '') + '" data-adult-action="' + esc(x.id) + '" data-log="' + esc(x.label + ' — ' + x.dose) + '"><span class="rr-action-label">' + esc(x.label) + '</span><span class="rr-action-sub">' + esc(x.dose) + '</span><span class="rr-action-sub">' + esc(x.cadence) + '</span><span class="rr-action-sub">' + esc(x.note) + '</span></button>').join('') + '</div>' +
      '<section class="rr-block" id="adultPathway"><h3>Rhythm pathway</h3><div class="rr-pathway-tabs" role="tablist" aria-label="Adult rhythm pathway">' + pathways.map(p => '<button type="button" role="tab" class="rr-pathway-tab" data-pathway="' + esc(p.id) + '" aria-selected="' + (p.id === active.id) + '" aria-controls="adultPathwayPanel">' + esc(p.label) + '</button>').join('') + '</div>' +
        '<div id="adultPathwayPanel" role="tabpanel"><ol class="rr-list rr-adult-causes">' + active.steps.map((s, i) => '<li><label><input type="checkbox" data-pathway-step="' + i + '"' + (pathChecks[i] ? ' checked' : '') + '><span><b>' + (i + 1) + '.</b> ' + esc(s) + '</span></label></li>').join('') + '</ol></div></section>' +
      '<details class="rr-drawer" id="adultHT"><summary>5 H&apos;s &amp; 5 T&apos;s — ' + esc(a.reversibleCauses.label) + '</summary><h3>5 H&apos;s</h3>' + causes(a.reversibleCauses.hs, 'adult-h', 'H') + '<h3>5 T&apos;s</h3>' + causes(a.reversibleCauses.ts, 'adult-t', 'T') + '</details>' +
      '<details class="rr-drawer" id="adultRosc"><summary>ROSC Post-Arrest Targets</summary><dl class="rr-kvs">' + Object.keys(a.roscPostArrestTargets).map(k => kv(humanKey(k), a.roscPostArrestTargets[k])).join('') + '</dl></details>' +
      '<details class="rr-drawer" id="adultGyn"><summary>GYN perioperative pearls</summary><ul class="rr-list">' + a.gynPerioperativePearls.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' + switchBtn + '</details>' +
      '<details class="rr-drawer"><summary>BLS / CPR, dose &amp; airway reference</summary><dl class="rr-kvs">' + Object.keys(a.blsCpr).map(k => kv(humanKey(k), a.blsCpr[k])).join('') + '</dl>' +
        '<div class="rr-dose-grid">' + meds + '</div><h3>Advanced airway</h3><dl class="rr-kvs">' + Object.keys(a.advancedAirway).map(k => kv(humanKey(k), val(a.advancedAirway[k]))).join('') + '</dl>' +
        '<h3>Code team roles</h3><ul class="rr-list">' + a.codeTeamRoles.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><p class="rr-muted">' + a.guidelines.map(esc).join(' · ') + '</p></details>' +
      cardLinks(a.liveCardIds) +
    '</div>';
  }

  function renderNrp() {
    const n = CODE.nrp;
    const targets = n.preductalSpo2Targets.targets;
    const actions = [
      { label: 'PPV Started', log: 'PPV started' },
      { label: 'MR. SOPA', log: 'MR. SOPA corrective steps' },
      { label: 'Intubated / LMA', log: 'Intubated / LMA placed' },
      { label: '3:1 CPR + 100% O2', log: '3:1 compressions + 100% O2', sub: n.chestCompressions.eventsPerMin },
      { label: 'Epi IV/IO', log: 'Epinephrine IV/IO' },
      { label: 'NS Bolus', log: 'Volume expander (NS / O Rh-neg PRBC)' },
      { label: 'HR >100', log: 'HR >100', cls: 'good' }
    ];
    return '<div class="rr-panel" data-panel="nrp">' +
      '<h2 class="rr-panel-title">' + esc(n.title) + '</h2>' +
      '<div class="rr-timer-row">' + bigTimer(n.goldenMinute.label, 'elapsedTimer') +
        '<div class="rr-spo2" id="spo2Banner" aria-live="polite"></div>' +
      '</div>' +
      '<div class="rr-spo2-strip" id="spo2Strip">' + targets.map(t => '<div class="rr-spo2-cell" data-minute="' + t.minute + '"><b>' + t.minute + ' min</b><span>' + esc(t.range) + '</span>' + (t.note ? '<small>' + esc(t.note) + '</small>' : '') + '</div>').join('') + '</div>' +
      '<p class="rr-muted">' + esc(n.preductalSpo2Targets.probePlacement) + '. ' + esc(n.preductalSpo2Targets.editionNote) + '</p>' +
      actionGrid(actions) +
      '<section class="rr-block"><h3>Golden Minute initial steps</h3><ul class="rr-list">' + n.goldenMinute.initialSteps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><p class="rr-callout">' + esc(n.goldenMinute.ppvTrigger) + '</p>' +
        '<dl class="rr-kvs">' + kv('PPV rate', n.ppvParameters.ventilationRatePerMin) + kv('Initial PIP', n.ppvParameters.initialPipCmH2O) + kv('PEEP', n.ppvParameters.peepCmH2O) + kv('Initial FiO2', n.ppvParameters.initialFio2) + kv('Reassess', n.ppvParameters.reassessmentRule) + '</dl></section>' +
      '<section class="rr-block"><h3>MR. SOPA — tap each step as done</h3><ol class="rr-sopa">' + n.mrSopa.map((s, i) => '<li><button type="button" class="rr-sopa-step' + (L.sopa[i] ? ' done' : '') + '" data-sopa="' + i + '" aria-pressed="' + !!L.sopa[i] + '"><span class="rr-sopa-letter">' + esc(s.letter) + '</span><span class="rr-sopa-txt"><b>' + esc(s.step) + '</b><small>' + esc(s.action) + '</small></span><span class="rr-sopa-check" aria-hidden="true">' + (L.sopa[i] ? '✓' : '') + '</span></button></li>').join('') + '</ol></section>' +
      '<section class="rr-block"><h3>Weight-based dosing</h3><div class="rr-weights" role="group" aria-label="Weight selector">' + n.weightBasedTable.rows.map(r => '<button type="button" class="rr-weight" data-weight="' + r.weightKg + '" aria-pressed="' + (Number(L.weight) === Number(r.weightKg)) + '">' + r.weightKg + ' kg</button>').join('') + '</div><div class="rr-weight-cards" id="weightCards"></div>' +
        '<p class="rr-muted">' + esc(n.weightBasedTable.depthLandmarkNote) + '</p><p class="rr-muted">' + esc(n.weightBasedTable.sizingNote) + '</p>' +
        '<details class="rr-drawer"><summary>Compressions &amp; medication details</summary><dl class="rr-kvs">' + kv('Compressions trigger', n.chestCompressions.trigger) + kv('FiO2', n.chestCompressions.fio2) + kv('Ratio', n.chestCompressions.cadenceRatio) + kv('Cadence', n.chestCompressions.eventsPerMin) + kv('Technique', n.chestCompressions.technique) + kv('Reassess', n.chestCompressions.reassessmentRule) + kv('Epinephrine', n.medicationsAndVolume.epinephrine.concentration) + kv('Epi trigger', n.medicationsAndVolume.epinephrine.trigger) + kv('Epi IV/IO', n.medicationsAndVolume.epinephrine.ivIoDose) + kv('Epi ETT', n.medicationsAndVolume.epinephrine.ettDose) + kv('Volume expander', n.medicationsAndVolume.volumeExpander.dose) + kv('Volume trigger', n.medicationsAndVolume.volumeExpander.trigger) + kv('Volume agents', n.medicationsAndVolume.volumeExpander.agents.join('; ')) + '</dl></details>' +
      '</section>' +
    '</div>';
  }

  function renderWeightCards() {
    const box = $('weightCards'); if (!box) return;
    const r = nrpWeightRow(CODE.nrp.weightBasedTable.rows, L.weight);
    if (!r) { box.innerHTML = ''; return; }
    const card = (label, big, sub) => '<div class="rr-wcard"><div class="rr-wcard-label">' + esc(label) + '</div><div class="rr-wcard-big">' + esc(big) + '</div>' + (sub ? '<div class="rr-wcard-sub">' + esc(sub) + '</div>' : '') + '</div>';
    box.innerHTML = '<div class="rr-wcard-head">' + r.weightKg + ' kg · ' + esc(r.approxGaWeeks) + '</div>' +
      card('ETT size (ID)', r.ettSizeMm + ' mm') +
      card('ETT depth — maxillary gum', r.ettDepthUpperGumCm + ' cm', 'Cross-check NTL + 1 cm') +
      card('Epi IV/IO ' + CODE.nrp.medicationsAndVolume.epinephrine.concentration, r.epiIvIoMl, r.epiIvIoMg + ' · then 3 mL NS flush') +
      card('Epi ETT', r.epiEttMl, r.epiEttMg) +
      card('Volume expander', r.volumeExpanderMl, CODE.nrp.medicationsAndVolume.volumeExpander.dose);
  }

  function renderSpo2() {
    const banner = $('spo2Banner'); if (!banner) return;
    const targets = CODE.nrp.preductalSpo2Targets.targets;
    const minute = nrpMinuteOfLife(elapsed());
    const info = spo2TargetForMinute(targets, minute);
    let html = '<div class="rr-spo2-label">Target Pre-Ductal SpO2</div>';
    if (info.exact) {
      html += '<div class="rr-spo2-minute">Minute ' + minute + '</div><div class="rr-spo2-value">' + esc(info.exact.range) + '</div>' + (info.exact.note ? '<div class="rr-spo2-note">' + esc(info.exact.note) + '</div>' : '');
    } else if (info.beyondTable) {
      html += '<div class="rr-spo2-minute">Minute ' + minute + '</div><div class="rr-spo2-value">' + esc(info.lower.range) + '</div><div class="rr-spo2-note">' + info.lower.minute + ' min target</div>';
    } else {
      html += '<div class="rr-spo2-minute">Minute ' + minute + '</div><div class="rr-spo2-value rr-spo2-between">' + esc(info.lower.range) + ' <span>→</span> ' + esc(info.upper.range) + '</div><div class="rr-spo2-note">Listed targets: ' + info.lower.minute + ' min ' + esc(info.lower.range) + ' · ' + info.upper.minute + ' min ' + esc(info.upper.range) + '</div>';
    }
    banner.innerHTML = html;
    const strip = $('spo2Strip');
    if (strip) for (const c of strip.querySelectorAll('.rr-spo2-cell')) {
      const m = Number(c.dataset.minute);
      c.classList.toggle('active', !!info.exact && m === minute);
      c.classList.toggle('near', !info.exact && (m === (info.lower && info.lower.minute) || m === (info.upper && info.upper.minute)));
    }
  }

  function renderPph() {
    const p = CODE.obBedsideCrises.pphMtp;
    const short = d => d.replace(/\s*\(.*$/, '');
    const actions = p.uterotonicsAndTxa.map(u => ({ label: short(u.drug), log: u.drug + ' — ' + u.dose, sub: u.dose, warn: u.contraindications }));
    actions.push({ label: 'JADA', log: 'JADA placed', sub: 'Preferred device' });
    actions.push({ label: 'Bakri', log: 'Bakri placed', sub: 'If JADA unavailable' });
    actions.push({ label: 'MTP Activated', log: 'MTP activated — ' + p.mtpAndLabs.ratio, cls: 'crit' });
    return '<div class="rr-panel" data-panel="pph">' +
      '<h2 class="rr-panel-title">' + esc(p.title) + '</h2>' +
      '<div class="rr-timer-row">' + bigTimer('Elapsed', 'elapsedTimer') + '<div class="rr-blood" id="bloodBox"></div></div>' +
      '<p class="rr-callout"><b>Pit + 2:</b> ' + esc(p.pitPlus2Rule) + '</p>' +
      '<div class="rr-actions">' + actions.map(a => '<button type="button" class="rr-action' + (a.cls ? ' ' + a.cls : '') + '" data-log="' + esc(a.log) + '"><span class="rr-action-label">' + esc(a.label) + '</span>' + (a.sub ? '<span class="rr-action-sub">' + esc(a.sub) + '</span>' : '') + (a.warn ? '<span class="rr-contra">' + esc(a.warn) + '</span>' : '') + '</button>').join('') + '</div>' +
      '<details class="rr-drawer" open><summary>Stages (CMQCC)</summary>' + p.stages.map(s => '<div class="rr-stage"><b>Stage ' + s.stage + '</b><span><b>Criteria:</b> ' + esc(s.criteria) + '</span><span><b>Actions:</b> ' + esc(s.actions) + '</span></div>').join('') + '<p><b>Four T\'s:</b> ' + p.fourTs.map(esc).join(' · ') + '</p></details>' +
      '<details class="rr-drawer"><summary>Devices, MTP &amp; labs</summary><div class="rr-callout">' + esc(p.deviceAndSurgicalEscalation.timing) + '</div><p><b>JADA:</b> ' + esc(p.deviceAndSurgicalEscalation.preferredDevice) + '</p><p><b>Bakri:</b> ' + esc(p.deviceAndSurgicalEscalation.alternativeDevice) + '</p><p><b>OR:</b> ' + esc(p.deviceAndSurgicalEscalation.orEscalation) + '</p><dl class="rr-kvs">' + kv('MTP ratio', p.mtpAndLabs.ratio) + kv('Fibrinogen', p.mtpAndLabs.fibrinogenThreshold) + kv('Other targets', p.mtpAndLabs.otherTargets) + '</dl></details>' +
      cardLinks(p.liveCardIds) +
    '</div>';
  }

  function renderBlood() {
    const box = $('bloodBox'); if (!box) return;
    const r = pphRatio(L.blood);
    const prods = [['prbc', 'PRBC'], ['ffp', 'FFP'], ['plt', 'Plt'], ['cryo', 'Cryo']];
    box.className = 'rr-blood level-' + r.level;
    box.innerHTML = '<div class="rr-blood-title">QBL &amp; Blood Product Counter</div>' +
      '<div class="rr-ratio" id="ratioBadge">' + esc(r.label) + ' <small>(' + esc(r.ratio) + ')</small></div>' +
      '<div class="rr-ratio-warn" id="ratioWarn">' + (r.warn ? 'PRBC − FFP = ' + r.gap + ' — FFP behind PRBC. MTP target ' + esc(CODE.obBedsideCrises.pphMtp.mtpAndLabs.ratio) + '.' : 'MTP target ' + esc(CODE.obBedsideCrises.pphMtp.mtpAndLabs.ratio)) + '</div>' +
      '<div class="rr-blood-grid">' + prods.map(([k, n]) => '<div class="rr-blood-prod"><button type="button" class="rr-blood-add" data-blood="' + k + '" data-delta="1">+1 ' + n + '</button><span class="rr-blood-n" id="blood-' + k + '">' + r[k] + '</span><button type="button" class="rr-blood-minus" data-blood="' + k + '" data-delta="-1" aria-label="Remove one ' + n + '">−</button></div>').join('') + '</div>';
  }

  function renderSd() {
    const s = CODE.obBedsideCrises.shoulderDystocia;
    const seq = s.helperrSequence;
    const find = re => seq.find(x => re.test(x.step));
    const actions = [
      { label: 'Call for Help', log: find(/Help/).step },
      { label: 'McRoberts', log: 'McRoberts maneuver', sub: find(/McRoberts/).step },
      { label: 'Suprapubic', log: 'Suprapubic pressure', sub: find(/Suprapubic/).step },
      { label: 'Posterior Arm', log: 'Posterior arm delivery' },
      { label: "Rubin / Wood's", log: "Rubin / Woods rotational maneuver" },
      { label: 'All-Fours', log: 'Gaskin all-fours', sub: find(/Gaskin/).step },
      { label: 'Anterior Shoulder Delivered', log: 'Anterior shoulder delivered', cls: 'good' },
      { label: 'Body Delivered', log: 'Body delivered', cls: 'good' }
    ];
    return '<div class="rr-panel" data-panel="sd">' +
      '<h2 class="rr-panel-title">' + esc(s.title) + '</h2>' +
      '<div class="rr-guard" role="alert">' + esc(s.criticalProhibitions[0].split(' (')[0].toUpperCase()) + '</div>' +
      '<ul class="rr-prohibit">' + s.criticalProhibitions.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<div class="rr-timer-row">' + bigTimer('Head-to-Body Elapsed', 'elapsedTimer') + '</div>' +
      actionGrid(actions) +
      '<details class="rr-drawer"><summary>HELPERR / PB 178 sequence</summary><ol class="rr-list">' + seq.map(x => '<li><b>' + esc(x.letter) + ' — ' + esc(x.step) + ':</b> ' + esc(x.detail) + '</li>').join('') + '</ol><h3>Last-resort maneuvers</h3><ul class="rr-list">' + s.lastResortManeuvers.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><p class="rr-muted">' + esc(s.definition) + '</p></details>' +
      '<section class="rr-block"><h3>Post-delivery documentation checklist</h3><ul class="rr-checks">' + s.documentationChecklist.map((x, i) => '<li><label><input type="checkbox" data-doc="' + i + '"' + (L.docs[i] ? ' checked' : '') + '><span>' + esc(x) + '</span></label></li>').join('') + '</ul><p class="rr-callout">' + esc(s.postDeliveryWatch) + '</p></section>' +
      cardLinks(s.liveCardIds) +
    '</div>';
  }

  function renderHtn() {
    const h = CODE.obBedsideCrises.hypertensiveCrisisEclampsia;
    const lad = h.antihypertensiveLadders;
    const mg = h.magnesiumSulfate;
    const actions = [
      { label: 'IV Labetalol', log: lad[0].agent + ' — ' + lad[0].steps[0], sub: lad[0].steps[0], warn: lad[0].contraindications },
      { label: 'IV Hydralazine', log: lad[1].agent + ' — ' + lad[1].steps[0], sub: lad[1].steps[0] },
      { label: 'PO Nifedipine', log: lad[2].agent + ' — ' + lad[2].steps[0], sub: lad[2].steps[0] },
      { label: 'MgSO4 Load', log: 'MgSO4 load — ' + mg.load, sub: mg.load },
      { label: 'MgSO4 Maint', log: 'MgSO4 maintenance — ' + mg.maintenance, sub: mg.maintenance },
      { label: 'Recurrent Seizure Bolus', log: 'Recurrent seizure — ' + h.eclampsiaProtocol.recurrentSeizureOnMg, sub: h.eclampsiaProtocol.recurrentSeizureOnMg },
      { label: 'Ca Gluconate', log: 'Calcium gluconate — ' + mg.toxicityAntidote, sub: 'Mg toxicity antidote', cls: 'warn' },
      { label: 'Severe BP Noted', log: 'Severe-range BP noted — start 20-min BP recheck', bp: true }
    ];
    return '<div class="rr-panel" data-panel="htn">' +
      '<h2 class="rr-panel-title">' + esc(h.title) + '</h2>' +
      '<div class="rr-timer-row">' + bigTimer('Elapsed', 'elapsedTimer') +
        '<div class="rr-count rr-bp" id="bpBox"><div class="rr-count-label">20-min BP Recheck countdown</div><div class="rr-count-value" id="bpTimer">20:00</div><button type="button" class="rr-btn rr-btn-light" id="bpRestartBtn">Start / Restart 20:00</button></div>' +
      '</div>' +
      '<div class="rr-callout rr-stim"><b>Acute Stimulant-Toxicity Exception (' + esc(h.stimulantToxicityException.cardId) + '):</b> ' + esc(h.stimulantToxicityException.rule) + ' ' + cardLink(h.stimulantToxicityException.cardId) + '</div>' +
      '<p class="rr-callout"><b>' + esc(h.severeBpThresholds.threshold) + '.</b> ' + esc(h.severeBpThresholds.rule) + '</p>' +
      '<div class="rr-actions">' + actions.map(a => '<button type="button" class="rr-action' + (a.cls ? ' ' + a.cls : '') + '" data-log="' + esc(a.log) + '"' + (a.bp ? ' data-bp="1"' : '') + '><span class="rr-action-label">' + esc(a.label) + '</span>' + (a.sub ? '<span class="rr-action-sub">' + esc(a.sub) + '</span>' : '') + (a.warn ? '<span class="rr-contra">' + esc(a.warn) + '</span>' : '') + '</button>').join('') + '</div>' +
      '<details class="rr-drawer" open><summary>CO 767 antihypertensive ladders</summary>' + lad.map(l => '<div class="rr-ladder"><b>' + esc(l.agent) + '</b><small>' + esc(l.defaultUse) + '</small><ol>' + l.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol><small><b>Max:</b> ' + esc(l.maxCumulative) + '</small><small><b>Cautions:</b> ' + esc(l.contraindications) + '</small></div>').join('') + '</details>' +
      '<details class="rr-drawer"><summary>Magnesium sulfate &amp; eclampsia</summary><dl class="rr-kvs">' + kv('Load', mg.load) + kv('Maintenance', mg.maintenance) + kv('IM fallback', mg.imFallback) + kv('Duration', mg.duration) + kv('Contraindications', mg.contraindications) + kv('Toxicity', mg.toxicityThresholds) + kv('Antidote', mg.toxicityAntidote) + kv('During seizure', h.eclampsiaProtocol.duringSeizure) + kv('Recurrent seizure on Mg', h.eclampsiaProtocol.recurrentSeizureOnMg) + kv('Refractory', h.eclampsiaProtocol.refractorySeizure) + kv('Delivery', h.eclampsiaProtocol.deliveryRule) + '</dl></details>' +
      cardLinks(h.liveCardIds) +
    '</div>';
  }

  function renderTrack() {
    const panel = $('trackPanel');
    renderTrackPicker();
    if (!L.track) { panel.hidden = true; panel.innerHTML = ''; $('eventLogSection').hidden = true; return; }
    const fn = { acls: renderAcls, adult_acls: renderAdult, nrp: renderNrp, pph: renderPph, sd: renderSd, htn: renderHtn }[L.track];
    panel.innerHTML = fn();
    panel.hidden = false;
    $('eventLogSection').hidden = false;
    if (L.track === 'nrp') { renderWeightCards(); renderSpo2(); }
    if (L.track === 'pph') renderBlood();
    renderLog();
    tick();
  }

  // ---------- offline Web Audio API clinical metronome
  const M = {
    mode: "acls",
    bpmByMode: { acls: 110, nrp_3_1: 120, nrp_ppv: 50 },
    airway: "30_2",
    running: false,
    muted: false,
    step: 0,
    audioCtx: null,
    timer: null,
    breathTimer: null,
    pulseTimer: null,
    breathFlashTimer: null,
    nextAt: 0,
    nextBreathAt: 0
  };

  function currentMetroCfg() {
    return metronomeConfig(M.mode, M.bpmByMode[M.mode], M.airway);
  }

  function unlockAudio() {
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      if (!M.audioCtx) M.audioCtx = new AC();
      if (M.audioCtx.state === "suspended" && typeof M.audioCtx.resume === "function") {
        M.audioCtx.resume().catch(() => {});
      }
      return M.audioCtx;
    } catch (e) {
      return null;
    }
  }

  function playMetroTone(kind) {
    if (M.muted) return;
    const ctx = unlockAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (kind === "breath") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(392, now + 0.18);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.26, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        osc.start(now);
        osc.stop(now + 0.22);
      } else {
        const hi = kind === "accent" ? 1046.5 : 880;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(hi, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.045);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(kind === "accent" ? 0.42 : 0.36, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } catch (e) {}
  }

  function flashMetroVisual(kind, label, activeIdx) {
    const lamp = $("metroLamp");
    const cue = $("metroLiveCue");
    if (lamp) {
      lamp.classList.remove("pulse-comp", "pulse-breath");
      void lamp.offsetWidth;
      lamp.classList.add(kind === "breath" ? "pulse-breath" : "pulse-comp");
      clearTimeout(M.pulseTimer);
      M.pulseTimer = setTimeout(() => { if (lamp) lamp.classList.remove("pulse-comp", "pulse-breath"); }, kind === "breath" ? 260 : 140);
    }
    if (cue && label) cue.textContent = label;
    const pills = document.querySelectorAll("#metronomeBar .rr-metro-step");
    pills.forEach((el, idx) => el.classList.toggle("active", idx === activeIdx));
  }

  function flashAdvBreath() {
    playMetroTone("breath");
    const badge = $("metroAdvBreath");
    if (badge) {
      badge.classList.add("active");
      clearTimeout(M.breathFlashTimer);
      M.breathFlashTimer = setTimeout(() => { if (badge) badge.classList.remove("active"); }, 700);
    }
  }

  function scheduleAdvBreath() {
    if (!M.running || M.mode !== "acls" || M.airway !== "adv") return;
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!M.nextBreathAt) M.nextBreathAt = now + 6000;
    const delay = Math.max(20, M.nextBreathAt - now);
    M.breathTimer = setTimeout(() => {
      if (!M.running || M.mode !== "acls" || M.airway !== "adv") return;
      flashAdvBreath();
      M.nextBreathAt += 6000;
      scheduleAdvBreath();
    }, delay);
  }

  function runMetroTick() {
    if (!M.running) return;
    const cfg = currentMetroCfg();
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    let delayMs = cfg.intervalMs;

    if (cfg.mode === "acls") {
      if (cfg.airway === "30_2") {
        const s = M.step % 32;
        if (s < 30) {
          playMetroTone(s === 0 ? "accent" : "click");
          flashMetroVisual("comp", "Compression " + (s + 1) + " / 30", -1);
          delayMs = cfg.intervalMs;
        } else {
          const bn = s - 29;
          playMetroTone("breath");
          flashMetroVisual("breath", "PAUSE · BREATH " + bn + " of 2", -1);
          delayMs = 1000;
        }
        M.step = (s + 1) % 32;
      } else {
        const beat = (M.step % 30) + 1;
        playMetroTone(beat === 1 ? "accent" : "click");
        flashMetroVisual("comp", "Continuous " + cfg.bpm + " BPM · Beat " + beat, -1);
        M.step = (M.step + 1) % 30;
        delayMs = cfg.intervalMs;
      }
    } else if (cfg.mode === "nrp_3_1") {
      const s = M.step % 4;
      const labels = ["1", "2", "3", "BREATHE"];
      if (s < 3) {
        playMetroTone(s === 0 ? "accent" : "click");
        flashMetroVisual("comp", "1 · 2 · 3 · BREATHE (" + labels[s] + ")", s);
      } else {
        playMetroTone("breath");
        flashMetroVisual("breath", "1 · 2 · 3 · BREATHE (BREATHE)", 3);
      }
      M.step = (s + 1) % 4;
      delayMs = cfg.intervalMs;
    } else if (cfg.mode === "nrp_ppv") {
      const s = M.step % 3;
      const labels = ["BREATHE", "two", "three"];
      if (s === 0) {
        playMetroTone("breath");
        flashMetroVisual("breath", "BREATHE · two · three", 0);
      } else {
        flashMetroVisual("comp", labels[s] + " (" + cfg.bpm + " breaths/min)", s);
      }
      M.step = (s + 1) % 3;
      delayMs = cfg.subBeatMs;
    }

    M.nextAt = (M.nextAt ? M.nextAt : now) + delayMs;
    const wait = Math.max(10, M.nextAt - ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now()));
    M.timer = setTimeout(runMetroTick, wait);
  }

  function stopMetronome() {
    clearTimeout(M.timer); M.timer = null;
    clearTimeout(M.breathTimer); M.breathTimer = null;
    clearTimeout(M.pulseTimer); M.pulseTimer = null;
    clearTimeout(M.breathFlashTimer); M.breathFlashTimer = null;
    M.running = false;
    M.step = 0;
    M.nextAt = 0;
    M.nextBreathAt = 0;
    renderMetronome();
  }

  function startMetronome() {
    unlockAudio();
    clearTimeout(M.timer); clearTimeout(M.breathTimer);
    M.running = true;
    M.step = 0;
    M.nextAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    M.nextBreathAt = 0;
    renderMetronome();
    runMetroTick();
    if (M.mode === "acls" && M.airway === "adv") scheduleAdvBreath();
  }

  function setMetronomeMode(mode) {
    if (!METRONOME_MODES[mode]) return;
    const wasRunning = M.running;
    if (wasRunning) {
      clearTimeout(M.timer); M.timer = null;
      clearTimeout(M.breathTimer); M.breathTimer = null;
    }
    M.mode = mode;
    M.step = 0;
    M.nextAt = 0;
    M.nextBreathAt = 0;
    if (wasRunning) startMetronome();
    else renderMetronome();
  }

  function renderMetronome() {
    const bar = $("metronomeBar");
    if (!bar) return;
    const cfg = currentMetroCfg();
    const modes = [
      { id: "acls", label: "ACLS 110", sub: "AHA 2025" },
      { id: "nrp_3_1", label: "NRP 3:1", sub: "120/min" },
      { id: "nrp_ppv", label: "NRP PPV", sub: "30–60/min" }
    ];
    let detailHtml = "";
    if (cfg.mode === "acls") {
      detailHtml =
        "<div class=\"rr-metro-ctrl-row\">" +
          "<div class=\"rr-metro-bpm\" role=\"group\" aria-label=\"Compression rate\">" +
            "<button type=\"button\" class=\"rr-metro-nudge\" data-metro-nudge=\"-5\"" + (cfg.bpm <= cfg.minBpm ? " disabled" : "") + ">−5</button>" +
            "<span class=\"rr-metro-rate\"><b>" + cfg.bpm + "</b><small>BPM · " + cfg.intervalMs + " ms</small></span>" +
            "<button type=\"button\" class=\"rr-metro-nudge\" data-metro-nudge=\"5\"" + (cfg.bpm >= cfg.maxBpm ? " disabled" : "") + ">+5</button>" +
          "</div>" +
          "<div class=\"rr-metro-airway\" role=\"group\" aria-label=\"Airway cadence\">" +
            "<button type=\"button\" class=\"rr-metro-pill\" data-metro-airway=\"30_2\" aria-pressed=\"" + (cfg.airway === "30_2") + "\">30:2 <small>No Adv. Airway</small></button>" +
            "<button type=\"button\" class=\"rr-metro-pill\" data-metro-airway=\"adv\" aria-pressed=\"" + (cfg.airway === "adv") + "\">Continuous + q6s <small>Adv. Airway</small></button>" +
          "</div>" +
        "</div>" +
        (cfg.airway === "adv" ? "<div class=\"rr-metro-adv-strip\"><span class=\"rr-metro-breath-badge\" id=\"metroAdvBreath\">BREATH q6s (10/min)</span><small>Continuous compressions at " + cfg.bpm + " BPM + 1 breath every 6 s</small></div>" : "");
    } else if (cfg.mode === "nrp_3_1") {
      detailHtml =
        "<div class=\"rr-metro-ctrl-row\">" +
          "<div class=\"rr-metro-fixed\"><b>120 events/min</b> <small>90 compressions + 30 breaths/min · 500 ms/beat · 2.0 s/cycle</small></div>" +
          "<div class=\"rr-metro-steps\" aria-label=\"NRP 3:1 cue\">" +
            "<span class=\"rr-metro-step\">1</span><span class=\"rr-metro-step\">2</span><span class=\"rr-metro-step\">3</span><span class=\"rr-metro-step breath\">BREATHE</span>" +
          "</div>" +
        "</div>";
    } else {
      detailHtml =
        "<div class=\"rr-metro-ctrl-row\">" +
          "<div class=\"rr-metro-bpm\" role=\"group\" aria-label=\"PPV ventilation rate\">" +
            "<button type=\"button\" class=\"rr-metro-nudge\" data-metro-nudge=\"-5\"" + (cfg.bpm <= cfg.minBpm ? " disabled" : "") + ">−5</button>" +
            "<span class=\"rr-metro-rate\"><b>" + cfg.bpm + "</b><small>breaths/min · " + cfg.intervalMs + " ms</small></span>" +
            "<button type=\"button\" class=\"rr-metro-nudge\" data-metro-nudge=\"5\"" + (cfg.bpm >= cfg.maxBpm ? " disabled" : "") + ">+5</button>" +
          "</div>" +
          "<div class=\"rr-metro-steps\" aria-label=\"NRP PPV cue\">" +
            "<span class=\"rr-metro-step breath\">BREATHE</span><span class=\"rr-metro-step\">two</span><span class=\"rr-metro-step\">three</span>" +
          "</div>" +
        "</div>";
    }
    const idleCue = cfg.mode === "acls"
      ? (cfg.airway === "30_2" ? "Ready · " + cfg.bpm + " BPM (30:2)" : "Ready · " + cfg.bpm + " BPM + Breath q6s")
      : (cfg.mode === "nrp_3_1" ? "Ready · 1 · 2 · 3 · BREATHE" : "Ready · BREATHE · two · three (" + cfg.bpm + "/min)");

    bar.className = "rr-metro" + (M.running ? " is-running" : "");
    bar.innerHTML =
      "<div class=\"rr-metro-head\">" +
        "<div class=\"rr-metro-title-wrap\">" +
          "<span class=\"rr-metro-lamp\" id=\"metroLamp\" aria-hidden=\"true\"></span>" +
          "<div><div class=\"rr-metro-title\">Clinical Metronome <span class=\"rr-metro-std\">" + esc(cfg.standard) + "</span></div>" +
          "<div class=\"rr-metro-cue\" id=\"metroLiveCue\" aria-live=\"off\">" + esc(M.running ? "Running…" : idleCue) + "</div></div>" +
        "</div>" +
        "<div class=\"rr-metro-actions\">" +
          "<button type=\"button\" class=\"rr-btn " + (M.running ? "rr-btn-danger" : "rr-btn-go") + " rr-metro-start\" id=\"metroToggleBtn\" aria-pressed=\"" + M.running + "\">" + (M.running ? "Stop" : "Start") + "</button>" +
          "<button type=\"button\" class=\"rr-btn rr-btn-light rr-metro-mute\" id=\"metroMuteBtn\" aria-pressed=\"" + M.muted + "\">" + (M.muted ? "Visual-Only" : "Sound On") + "</button>" +
        "</div>" +
      "</div>" +
      "<div class=\"rr-metro-modes\" role=\"group\" aria-label=\"Metronome cadence mode\">" +
        modes.map(m => "<button type=\"button\" class=\"rr-metro-mode\" data-metro-mode=\"" + m.id + "\" aria-pressed=\"" + (M.mode === m.id) + "\"><b>" + esc(m.label) + "</b><small>" + esc(m.sub) + "</small></button>").join("") +
      "</div>" +
      detailHtml;
  }

  function bindMetronome() {
    const bar = $("metronomeBar");
    if (!bar) return;
    bar.addEventListener("click", ev => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (b.id === "metroToggleBtn") {
        if (M.running) stopMetronome();
        else startMetronome();
        return;
      }
      if (b.id === "metroMuteBtn") {
        M.muted = !M.muted;
        if (!M.muted) unlockAudio();
        renderMetronome();
        return;
      }
      if (b.dataset.metroMode) {
        setMetronomeMode(b.dataset.metroMode);
        return;
      }
      if (b.dataset.metroNudge) {
        const delta = Number(b.dataset.metroNudge);
        const cfg = metronomeConfig(M.mode, (M.bpmByMode[M.mode] || 110) + delta, M.airway);
        M.bpmByMode[M.mode] = cfg.bpm;
        if (M.running) startMetronome();
        else renderMetronome();
        return;
      }
      if (b.dataset.metroAirway) {
        M.airway = b.dataset.metroAirway === "adv" ? "adv" : "30_2";
        if (M.running) startMetronome();
        else renderMetronome();
        return;
      }
    });
    root.addEventListener("pagehide", stopMetronome);
  }

  function selectTrack(id) {
    if (L.track !== id) {
      // Switching tracks starts that track's clock; the event log is kept until Reset / New Event.
      L.track = id;
      if (!L.running && elapsed() === 0) { L.running = true; L.startedAt = Date.now(); }
      L.cycleStart = 0;
      saveLive();
    }
    const defMetro = defaultMetronomeModeForTrack(id);
    if (defMetro && M.mode !== defMetro) setMetronomeMode(defMetro);
    renderTrack();
  }

  function renderLog() {
    const ol = $('eventLog'); if (!ol) return;
    const evs = L.events;
    $('eventLogEmpty').hidden = evs.length > 0;
    ol.innerHTML = evs.map(e => '<li data-id="' + e.id + '"><span class="rr-log-time">' + fmtMMSS(e.elapsed) + '</span><span class="rr-log-clock">[' + esc(e.clock) + ']</span><span class="rr-log-label">' + esc(e.label) + '</span><span class="rr-log-track">' + esc((TRACKS.find(t => t.id === e.track) || {}).short || '') + '</span><button type="button" class="rr-log-edit" data-edit="' + e.id + '" aria-label="Edit entry">Edit</button><button type="button" class="rr-log-del" data-del="' + e.id + '" aria-label="Remove entry">Remove</button></li>').join('');
  }

  function tick() {
    const e = elapsed();
    const et = $('elapsedTimer'); if (et) et.textContent = fmtMMSS(e);
    const tt = $('timerToggle'); if (tt) tt.textContent = L.running ? 'Pause' : (e > 0 ? 'Resume' : 'Start');
    if (L.track === 'acls' && CODE) {
      const st = pmcdState(e, CODE.maternalAcls.timers);
      const pi = $('pmcdIncision'), pd = $('pmcdDelivery');
      if (pi) pi.textContent = st.incisionPassed ? '00:00' : fmtMMSS(Math.ceil(st.incisionRemaining));
      if (pd) pd.textContent = st.deliveryPassed ? '00:00' : fmtMMSS(Math.ceil(st.deliveryRemaining));
      const box = $('pmcdBox');
      if (box) { box.classList.toggle('amber', st.level === 'amber'); box.classList.toggle('red', st.level === 'red'); }
      const db = $('deliveryBox'); if (db) db.classList.toggle('red', st.deliveryPassed);
      const c = $('cycleTimer');
      if (c) { const rem = cycleRemaining(e, L.cycleStart, CODE.maternalAcls.timers.cprCycleSec); c.textContent = fmtMMSS(Math.ceil(rem)); $('cycleBox').classList.toggle('amber', rem <= 15); }
    }
    if (L.track === 'adult_acls' && CODE) {
      const c = $('cycleTimer');
      if (c) { const rem = cycleRemaining(e, L.cycleStart, CODE.adult_acls.timers.cprRhythmCheckCycleSec); c.textContent = fmtMMSS(Math.ceil(rem)); $('cycleBox').classList.toggle('amber', rem <= 15); }
    }
    if (L.track === 'nrp' && CODE) {
      renderSpo2();
      const panel = document.querySelector('.rr-panel[data-panel="nrp"] .rr-big-timer');
      if (panel) panel.classList.toggle('golden-over', e > CODE.nrp.goldenMinute.windowSec.end);
    }
    if (L.track === 'htn') {
      const rem = 1200 - bpElapsed();
      const b = $('bpTimer');
      if (b) { b.textContent = rem <= 0 ? '00:00' : fmtMMSS(Math.ceil(rem)); $('bpBox').classList.toggle('amber', rem <= 300 && rem > 0); $('bpBox').classList.toggle('red', rem <= 0 && (L.bp.running || L.bp.accum > 0)); }
    }
  }

  function copyText(text, statusEl) {
    const done = ok => { if (statusEl) statusEl.textContent = ok ? 'Copied to clipboard.' : 'Copy failed — select and copy manually.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => fallback());
    else fallback();
    function fallback() {
      try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); done(ok); } catch (e) { done(false); }
    }
  }

  let confirmAction = null;
  function askConfirm(title, text, yes, fn) {
    $('confirmTitle').textContent = title; $('confirmText').textContent = text; $('confirmYes').textContent = yes;
    confirmAction = fn; $('confirmModal').hidden = false; $('confirmNo').focus();
  }

  function bindLive() {
    $('trackPicker').addEventListener('click', ev => { const b = ev.target.closest('[data-track]'); if (b) selectTrack(b.dataset.track); });
    $('trackPanel').addEventListener('click', ev => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.dataset.switchTrack) { selectTrack(t.dataset.switchTrack); window.scrollTo(0, 0); return; }
      if (t.dataset.pathway) {
        L.adultPathway = t.dataset.pathway; saveLive();
        const open = Array.from($('trackPanel').querySelectorAll('details')).map(d => d.open);
        renderTrack();
        $('trackPanel').querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; });
        return;
      }
      if (t.id === 'timerToggle') {
        if (L.running) { L.accum = elapsed(); L.running = false; L.startedAt = null; }
        else { L.running = true; L.startedAt = Date.now(); }
        saveLive(); tick(); return;
      }
      if (t.id === 'resetCycleBtn') { L.cycleStart = elapsed(); saveLive(); logEvent('2:00 CPR / rhythm cycle reset'); tick(); return; }
      if (t.id === 'bpRestartBtn') { L.bp = { running: true, accum: 0, startedAt: Date.now(), limit: 1200 }; saveLive(); logEvent('20-min BP recheck countdown started'); tick(); return; }
      if (t.dataset.log) {
        logEvent(t.dataset.log);
        if (t.dataset.bp) { L.bp = { running: true, accum: 0, startedAt: Date.now(), limit: 1200 }; saveLive(); }
        t.classList.add('tapped'); setTimeout(() => t.classList.remove('tapped'), 350);
        if (!L.running && elapsed() === 0) { L.running = true; L.startedAt = Date.now(); saveLive(); }
        return;
      }
      if (t.dataset.sopa != null) {
        const i = Number(t.dataset.sopa); const s = CODE.nrp.mrSopa[i];
        L.sopa[i] = !L.sopa[i]; saveLive();
        if (L.sopa[i]) logEvent('MR. SOPA — ' + s.letter + ': ' + s.step);
        renderTrack(); return;
      }
      if (t.dataset.weight) { L.weight = Number(t.dataset.weight); saveLive(); for (const w of document.querySelectorAll('.rr-weight')) w.setAttribute('aria-pressed', String(Number(w.dataset.weight) === L.weight)); renderWeightCards(); return; }
      if (t.dataset.blood) {
        const k = t.dataset.blood; L.blood[k] = Math.max(0, (L.blood[k] | 0) + Number(t.dataset.delta)); saveLive();
        const names = { prbc: 'PRBC', ffp: 'FFP', plt: 'Platelets', cryo: 'Cryoprecipitate' };
        const r = pphRatio(L.blood);
        logEvent((Number(t.dataset.delta) > 0 ? '+1 ' : '−1 ') + names[k] + ' (PRBC ' + r.prbc + ' · FFP ' + r.ffp + ' · Plt ' + r.plt + ' · Cryo ' + r.cryo + '; ' + r.label + ')');
        renderBlood(); return;
      }
    });
    $('trackPanel').addEventListener('change', ev => {
      const c = ev.target;
      if (c.dataset && c.dataset.doc != null) { L.docs[c.dataset.doc] = c.checked; saveLive(); if (c.checked) logEvent('Documented: ' + CODE.obBedsideCrises.shoulderDystocia.documentationChecklist[Number(c.dataset.doc)]); }
      if (c.dataset && c.dataset.cause) { L.causes[c.dataset.cause] = c.checked; saveLive(); }
      if (c.dataset && c.dataset.pathwayStep != null) {
        const a = CODE.adult_acls, pathways = Object.keys(a.pathways).map(k => a.pathways[k]);
        const p = pathways.find(x => x.id === L.adultPathway) || pathways[0];
        L.adultPaths = L.adultPaths || {}; L.adultPaths[p.id] = L.adultPaths[p.id] || {};
        L.adultPaths[p.id][c.dataset.pathwayStep] = c.checked; saveLive();
      }
    });
    $('eventLog').addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.del) { L.events = L.events.filter(e => String(e.id) !== b.dataset.del); saveLive(); renderLog(); }
      if (b.dataset.edit) {
        const e = L.events.find(x => String(x.id) === b.dataset.edit); if (!e) return;
        const li = b.closest('li');
        li.querySelector('.rr-log-label').innerHTML = '<input type="text" class="rr-log-input" maxlength="240" value="' + esc(e.label) + '" aria-label="Edit log entry"> <button type="button" class="rr-log-save" data-save="' + e.id + '">Save</button>';
        li.querySelector('input').focus();
      }
      if (b.dataset.save) {
        const e = L.events.find(x => String(x.id) === b.dataset.save); const inp = b.closest('li').querySelector('input');
        if (e && inp && inp.value.trim()) { e.label = inp.value.trim(); saveLive(); }
        renderLog();
      }
    });
    $('copyLogBtn').addEventListener('click', () => {
      const title = (TRACKS.find(t => t.id === L.track) || {}).short || 'Live Emergency';
      copyText(eventLogText(title, L.events), $('logStatus'));
    });
    $('resetEventBtn').addEventListener('click', () => askConfirm('Reset this event?', 'This clears the timers, counters and the timestamped event log. Copy the log for the Epic note first if you need it.', 'Reset / New Event', () => {
      stopMetronome();
      const track = L.track; L = freshLive(); L.track = track; saveLive(); renderTrack();
    }));
    $('confirmNo').addEventListener('click', () => { $('confirmModal').hidden = true; confirmAction = null; });
    $('confirmYes').addEventListener('click', () => { $('confirmModal').hidden = true; const fn = confirmAction; confirmAction = null; if (fn) fn(); });
  }

  // ---------------------------------------------------------------- drills
  const D = { scenario: null, role: 'nurse', mode: 'mc', untimed: false, idx: 0, answers: [], startedAt: null, stepStartedAt: null, stepDeadline: null, answered: false, order: [], finished: false, lastDebrief: null };
  let stepTickHandle = null;

  function scenario(id) { return SIM.scenarios.find(s => s.scenarioId === id); }
  function trackSteps() { const s = scenario(D.scenario); return s ? s.tracks[D.role].steps : []; }

  function history() { try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch (e) { return []; } }
  function saveHistory(d) { try { const h = history(); h.unshift(d); localStorage.setItem(HIST_KEY, JSON.stringify(h.slice(0, 30))); } catch (e) {} }

  function renderDrillHome() {
    D.finished = false;
    stopStepTimer();
    const v = $('drillView');
    const h = history();
    v.innerHTML = '<div class="rr-drill-home">' +
      '<h2 class="rr-panel-title">Simulation Drills</h2>' +
      '<p class="rr-muted">Timed, branching scenarios for L&amp;D nurses and physicians. Answer by multiple choice, typed text, or voice dictation. Zero PHI.</p>' +
      '<h3>Scenario</h3><div class="rr-scenarios" role="group" aria-label="Scenario">' + SIM.scenarios.map(s => '<button type="button" class="rr-scenario" data-scenario="' + s.scenarioId + '" aria-pressed="' + (D.scenario === s.scenarioId) + '"><b>' + esc(s.title) + '</b><small>' + esc(s.summary) + '</small></button>').join('') + '</div>' +
      '<h3>Role</h3><div class="rr-roles" role="group" aria-label="Role">' +
        '<button type="button" class="rr-role" data-role="nurse" aria-pressed="' + (D.role === 'nurse') + '">L&amp;D Nurse (RN)</button>' +
        '<button type="button" class="rr-role" data-role="physician" aria-pressed="' + (D.role === 'physician') + '">Physician (MD/DO)</button></div>' +
      '<label class="rr-toggle"><input type="checkbox" id="untimedToggle"' + (D.untimed ? ' checked' : '') + '> Practice / Untimed</label>' +
      '<button type="button" class="rr-btn rr-btn-go rr-start-drill" id="startDrillBtn"' + (D.scenario ? '' : ' disabled') + '>Start Drill</button>' +
      '<section class="rr-block rr-history"><h3>Completed drills on this device</h3>' + (h.length ? '<ul class="rr-hist-list">' + h.map(x => '<li><b>' + esc(x.scenarioTitle) + '</b> · ' + esc(x.roleLabel) + ' · <span class="rr-hist-score">' + x.score + '/' + x.total + '</span> · ' + esc(x.completedAt) + (x.untimed ? ' · Practice' : '') + '</li>').join('') + '</ul>' : '<p class="rr-empty">No completed drills yet.</p>') + '</section>' +
      '</div>';
  }

  function shuffled(n) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function startDrill() {
    if (!D.scenario) return;
    D.idx = 0; D.answers = []; D.startedAt = Date.now(); D.finished = false;
    renderStep();
  }

  function stopStepTimer() { if (stepTickHandle) { clearInterval(stepTickHandle); stepTickHandle = null; } }

  function renderStep() {
    stopStepTimer();
    const steps = trackSteps(); const st = steps[D.idx];
    const s = scenario(D.scenario);
    D.answered = false; D.order = shuffled(st.options.length); D.stepStartedAt = Date.now();
    D.stepDeadline = D.untimed ? null : Date.now() + st.timerLimitSec * 1000;
    const v = $('drillView');
    v.innerHTML = '<div class="rr-drill">' +
      '<div class="rr-drill-head"><button type="button" class="rr-btn rr-btn-light" id="quitDrillBtn">← Scenarios</button><div><b>' + esc(s.title) + '</b><small>' + esc(s.tracks[D.role].roleLabel) + ' · Step ' + (D.idx + 1) + ' of ' + steps.length + ' · Scenario time ' + esc(st.timeLabel) + '</small></div></div>' +
      '<div class="rr-stepbar" aria-hidden="true">' + steps.map((_, i) => '<span class="' + (i < D.idx ? 'done' : i === D.idx ? 'now' : '') + '"></span>').join('') + '</div>' +
      (D.untimed ? '<div class="rr-step-timer practice">Practice / Untimed</div>' : '<div class="rr-step-timer"><div class="rr-step-timer-fill" id="stepFill"></div><span id="stepTimerText">' + st.timerLimitSec + 's</span></div>') +
      '<div class="rr-vignette"><span class="rr-time-label">' + esc(st.timeLabel) + '</span><p>' + esc(st.vignette) + '</p></div>' +
      '<h3 class="rr-prompt">' + esc(st.prompt) + '</h3>' +
      '<div class="rr-answer-modes" role="tablist" aria-label="Answer method">' +
        '<button type="button" class="rr-amode" data-mode="mc" aria-selected="' + (D.mode === 'mc') + '">Multiple Choice</button>' +
        '<button type="button" class="rr-amode" data-mode="text" aria-selected="' + (D.mode === 'text') + '">Free Text</button>' +
        '<button type="button" class="rr-amode" data-mode="voice" aria-selected="' + (D.mode === 'voice') + '">Voice Dictation</button></div>' +
      '<div id="answerArea"></div>' +
      '<div id="feedbackArea"></div>' +
    '</div>';
    renderAnswerArea();
    if (!D.untimed) stepTickHandle = setInterval(stepTick, 200);
  }

  function stepTick() {
    if (D.answered || !D.stepDeadline) return;
    const st = trackSteps()[D.idx];
    const left = Math.max(0, (D.stepDeadline - Date.now()) / 1000);
    const fill = $('stepFill'), txt = $('stepTimerText');
    if (fill) fill.style.width = (100 * left / st.timerLimitSec) + '%';
    if (txt) txt.textContent = Math.ceil(left) + 's';
    const bar = document.querySelector('.rr-step-timer');
    if (bar) { bar.classList.toggle('amber', left <= st.timerLimitSec / 3 && left > 5); bar.classList.toggle('red', left <= 5); }
    if (left <= 0) { stopStepTimer(); D.timedOut = true; if (txt) txt.textContent = 'Time'; }
  }

  function renderAnswerArea() {
    const st = trackSteps()[D.idx];
    const a = $('answerArea');
    for (const b of document.querySelectorAll('.rr-amode')) b.setAttribute('aria-selected', String(b.dataset.mode === D.mode));
    if (D.mode === 'mc') {
      a.innerHTML = '<div class="rr-options">' + D.order.map((oi, k) => '<button type="button" class="rr-option" data-option="' + oi + '"><span class="rr-option-letter">' + 'ABCD'[k] + '</span><span>' + esc(st.options[oi]) + '</span></button>').join('') + '</div>';
    } else if (D.mode === 'text') {
      a.innerHTML = '<label class="rr-field"><span>Type your action</span><textarea id="textAnswer" rows="3" maxlength="600" autocomplete="off" placeholder="e.g., your next step"></textarea></label><button type="button" class="rr-btn rr-btn-go" id="submitTextBtn">Submit Answer</button>';
    } else {
      const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
      a.innerHTML = '<p class="rr-muted">Speak with the microphone' + (SR ? '' : ' (not available in this browser — use your keyboard microphone)') + ', or dictate into the box with your keyboard microphone. Your words are normalized offline by med-dictate before grading.</p>' +
        '<label class="rr-field"><span>Dictated answer</span><textarea id="voiceAnswer" rows="3" maxlength="600" autocomplete="off" placeholder="Tap the mic or dictate here"></textarea></label>' +
        '<div class="rr-voice-row">' + (SR ? '<button type="button" class="rr-btn rr-btn-light" id="micBtn">🎙 Start Dictation</button>' : '') + '<button type="button" class="rr-btn rr-btn-light" id="normalizeBtn">Normalize</button><button type="button" class="rr-btn rr-btn-go" id="submitVoiceBtn">Submit Answer</button></div>' +
        '<div class="rr-normalized" id="normalizedBox" hidden></div><p class="rr-status" id="voiceStatus" role="status"></p>';
    }
  }

  function showNormalized() {
    const ta = $('voiceAnswer'); const box = $('normalizedBox'); if (!ta || !box) return null;
    const n = Engine.normalizeVoice(ta.value);
    box.hidden = false;
    box.innerHTML = '<b>Normalized:</b> <span id="normalizedText">' + esc(n.text) + '</span>' + (n.corrections.length ? '<div class="rr-chips">' + n.corrections.map(c => '<span class="rr-chip">' + esc(c.from) + ' → ' + esc(c.to) + '</span>').join('') + '</div>' : '');
    return n;
  }

  let recognizer = null;
  function toggleMic() {
    const SR = root.SpeechRecognition || root.webkitSpeechRecognition; if (!SR) return;
    if (recognizer) { try { recognizer.stop(); } catch (e) {} return; }
    try {
      recognizer = new SR(); recognizer.lang = 'en-US'; recognizer.interimResults = true; recognizer.continuous = false;
      const btn = $('micBtn'); if (btn) btn.textContent = '■ Stop Dictation';
      recognizer.onresult = ev => { let t = ''; for (const r of ev.results) t += r[0].transcript; const ta = $('voiceAnswer'); if (ta) ta.value = t; };
      recognizer.onerror = ev => { const s = $('voiceStatus'); if (s) s.textContent = 'Microphone: ' + (ev.error || 'unavailable') + '. Use keyboard dictation instead.'; };
      recognizer.onend = () => { recognizer = null; const b = $('micBtn'); if (b) b.textContent = '🎙 Start Dictation'; showNormalized(); };
      recognizer.start();
    } catch (e) { recognizer = null; const s = $('voiceStatus'); if (s) s.textContent = 'Microphone unavailable. Use keyboard dictation instead.'; }
  }

  const MODE_LABEL = { mc: 'Multiple choice', text: 'Free text', voice: 'Voice dictation' };

  function submitAnswer(payload) {
    if (D.answered) return;
    const st = trackSteps()[D.idx];
    let result, answerText, normalized = null, corrections = [];
    if (D.mode === 'mc') {
      result = gradeChoice(st, payload); answerText = st.options[payload];
      for (const b of document.querySelectorAll('.rr-option')) {
        b.disabled = true;
        if (Number(b.dataset.option) === st.correctIndex) b.classList.add('is-correct');
        else if (Number(b.dataset.option) === Number(payload)) b.classList.add('is-wrong');
      }
    } else if (D.mode === 'text') {
      answerText = String(payload || '').trim(); result = gradeText(st, answerText);
    } else {
      const n = Engine.normalizeVoice(payload); normalized = n.text; corrections = n.corrections;
      answerText = String(payload || '').trim(); result = gradeText(st, normalized);
    }
    D.answered = true; stopStepTimer();
    const timedOut = !D.untimed && D.stepDeadline && Date.now() > D.stepDeadline;
    D.answers.push({ stepNumber: st.stepNumber, prompt: st.prompt, mode: MODE_LABEL[D.mode], answer: D.mode === 'voice' && normalized && normalized !== answerText ? answerText + ' → ' + normalized : answerText, correct: !!result.correct, correctAnswer: st.options[st.correctIndex], rationale: st.rationale, teachingPearl: st.teachingPearl, wrongChoiceConsequence: st.wrongChoiceConsequence, cardId: st.cardId, timedOut: !!timedOut, matched: result.matched, total: result.total });
    const fb = $('feedbackArea');
    fb.innerHTML = '<div class="rr-feedback ' + (result.correct ? 'ok' : 'miss') + '" role="status">' +
      '<div class="rr-feedback-title">' + (result.correct ? '✓ Correct' : '✗ Not quite') + (timedOut ? ' · answered after the step timer' : '') + '</div>' +
      (D.mode !== 'mc' && result.total ? '<div class="rr-feedback-match">Matched ' + result.matched + ' of ' + result.total + ' key concepts</div>' : '') +
      (normalized != null ? '<div class="rr-feedback-norm"><b>Normalized dictation:</b> ' + esc(normalized) + (corrections.length ? '<div class="rr-chips">' + corrections.map(c => '<span class="rr-chip">' + esc(c.from) + ' → ' + esc(c.to) + '</span>').join('') + '</div>' : '') + '</div>' : '') +
      (!result.correct ? '<p><b>Correct answer:</b> ' + esc(st.options[st.correctIndex]) + '</p>' : '') +
      '<p><b>Rationale:</b> ' + esc(st.rationale) + '</p>' +
      '<p class="rr-pearl"><b>Teaching pearl:</b> ' + esc(st.teachingPearl) + '</p>' +
      (!result.correct && st.wrongChoiceConsequence ? '<p class="rr-consequence"><b>If missed:</b> ' + esc(st.wrongChoiceConsequence) + '</p>' : '') +
      cardLink(st.cardId, 'Open Live Protocol Card ' + st.cardId) +
      '<button type="button" class="rr-btn rr-btn-go rr-next" id="nextStepBtn">' + (D.idx + 1 < trackSteps().length ? 'Next Step →' : 'Finish &amp; View Debrief') + '</button>' +
    '</div>';
    for (const b of document.querySelectorAll('#answerArea button, #answerArea textarea')) if (b.id !== 'micBtn') b.disabled = true;
    $('nextStepBtn').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function nextStep() {
    if (D.idx + 1 < trackSteps().length) { D.idx++; renderStep(); }
    else finishDrill();
  }

  function finishDrill() {
    const s = scenario(D.scenario);
    const run = { scenarioId: s.scenarioId, scenarioTitle: s.title, role: D.role, roleLabel: s.tracks[D.role].roleLabel, completedAt: new Date().toLocaleString('en-US', { hour12: false }), durationSec: Math.round((Date.now() - D.startedAt) / 1000), untimed: D.untimed, steps: D.answers };
    const d = buildDebrief(run);
    D.lastDebrief = d; D.finished = true;
    saveHistory(d);
    renderDebrief(d);
  }

  function renderDebrief(d) {
    const v = $('drillView');
    v.innerHTML = '<div class="rr-debrief" id="debrief">' +
      '<div class="rr-cert">' +
        '<div class="rr-cert-head"><span class="rr-brand-mark" aria-hidden="true">✚</span><div><div class="rr-cert-brand">Rapid Responder</div><div class="rr-cert-title">Simulation Drill Completion &amp; Debrief</div></div></div>' +
        '<dl class="rr-cert-meta">' + kv('Scenario', d.scenarioTitle) + kv('Role', d.roleLabel) + kv('Date / time', d.completedAt) + kv('Score', d.score + '/' + d.total) + kv('Time taken', fmtMMSS(d.durationSec) + (d.untimed ? ' (Practice / Untimed)' : '')) + '</dl>' +
        '<div class="rr-score-ring ' + (d.score === d.total ? 'perfect' : '') + '">' + d.score + '/' + d.total + '</div>' +
      '</div>' +
      '<ol class="rr-review">' + d.steps.map(s => '<li class="' + (s.correct ? 'ok' : 'miss') + '"><div class="rr-review-head"><b>Step ' + s.stepNumber + '</b> · ' + (s.correct ? 'Correct' : 'Missed') + ' · ' + esc(s.mode) + '</div><p>' + esc(s.prompt) + '</p><p><b>Your answer:</b> ' + esc(s.answer || '(none)') + '</p>' + (!s.correct ? '<p><b>Correct answer:</b> ' + esc(s.correctAnswer) + '</p>' : '') + '<p><b>Rationale:</b> ' + esc(s.rationale) + '</p><p class="rr-pearl"><b>Pearl:</b> ' + esc(s.teachingPearl) + '</p>' + cardLink(s.cardId, 'Open ' + s.cardId) + '</li>').join('') + '</ol>' +
      '<div class="rr-debrief-actions"><button type="button" class="rr-btn rr-btn-go" id="printDebriefBtn">Print / Save PDF Debrief</button><button type="button" class="rr-btn rr-btn-light" id="copyDebriefBtn">Copy Debrief Text</button><button type="button" class="rr-btn rr-btn-light" id="againDrillBtn">Back to Scenarios</button></div>' +
      '<p class="rr-status" id="debriefStatus" role="status"></p>' +
      disclaimersHtml() +
    '</div>';
    window.scrollTo(0, 0);
  }

  function bindDrills() {
    $('drillView').addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.scenario) { D.scenario = b.dataset.scenario; renderDrillHome(); return; }
      if (b.dataset.role) { D.role = b.dataset.role; renderDrillHome(); return; }
      if (b.id === 'startDrillBtn') { startDrill(); return; }
      if (b.id === 'quitDrillBtn' || b.id === 'againDrillBtn') { renderDrillHome(); return; }
      if (b.dataset.mode) { if (!D.answered) { D.mode = b.dataset.mode; renderAnswerArea(); } return; }
      if (b.dataset.option != null) { submitAnswer(Number(b.dataset.option)); return; }
      if (b.id === 'submitTextBtn') { submitAnswer($('textAnswer').value); return; }
      if (b.id === 'submitVoiceBtn') { submitAnswer($('voiceAnswer').value); return; }
      if (b.id === 'normalizeBtn') { showNormalized(); return; }
      if (b.id === 'micBtn') { toggleMic(); return; }
      if (b.id === 'nextStepBtn') { nextStep(); return; }
      if (b.id === 'printDebriefBtn') { window.print(); return; }
      if (b.id === 'copyDebriefBtn') { copyText(debriefText(D.lastDebrief, CODE.disclaimers), $('debriefStatus')); return; }
    });
    $('drillView').addEventListener('change', ev => { if (ev.target.id === 'untimedToggle') D.untimed = ev.target.checked; });
    $('drillView').addEventListener('input', ev => { if (ev.target.id === 'voiceAnswer') showNormalized(); });
  }

  // ---------------------------------------------------------------- shell
  function setMode(mode) {
    const live = mode !== 'drills';
    if (!live) stopMetronome();
    $('liveView').hidden = !live; $('drillView').hidden = live;
    $('modeLive').setAttribute('aria-selected', String(live));
    $('modeDrills').setAttribute('aria-selected', String(!live));
    if (!live && SIM && !D.finished) renderDrillHome();
  }

  function setupBack() {
    const b = $('rrBack');
    if (from === 'board') { b.href = 'board.html'; b.textContent = '← Back to Shift Hub'; }
    else { b.href = 'index.html'; b.textContent = '← Start'; }
  }

  async function boot() {
    setupBack();
    loadLive();
    try {
      const [a, b, c] = await Promise.all([
        fetch('data/code-resus-clinical-spec.json').then(r => r.json()),
        fetch('data/sim-drills-clinical-spec.json').then(r => r.json()),
        fetch('data/sim-drills-v2-additions.json').then(r => r.json())
      ]);
      CODE = a; SIM = mergeSimSpecs(b, c);
    } catch (e) {
      $('rrLoad').textContent = 'Clinical reference could not be loaded. Reconnect once so the offline copy can be saved, then reopen.';
      return;
    }
    $('rrLoad').hidden = true;
    $('rrFoot').innerHTML = disclaimersHtml();
    renderTrackPicker();
    if (L.track) {
      const defMetro = defaultMetronomeModeForTrack(L.track);
      if (defMetro) M.mode = defMetro;
    }
    renderMetronome();
    if (L.track) renderTrack();
    bindLive(); bindMetronome(); bindDrills();
    $('modeLive').addEventListener('click', () => setMode('live'));
    $('modeDrills').addEventListener('click', () => setMode('drills'));
    const wantDrills = /drills?/i.test(location.hash) || params.get('mode') === 'drills';
    setMode(wantDrills ? 'drills' : 'live');
    setInterval(tick, 250);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof self !== 'undefined' ? self : this);
