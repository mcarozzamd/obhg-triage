// Rapid Responder: clinical spec integrity, NRP lookups, PPH ratio, drill grading. Synthetic only.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const RR = require('../js/rapid-responder.js');
const MedDictate = require('../js/med-dictate/core.js');
require('../js/med-dictate/lexicon-obgyn.js');
const CODE = JSON.parse(rd('data/code-resus-clinical-spec.json'));
const SIM = JSON.parse(rd('data/sim-drills-clinical-spec.json'));

function collectIds(o, out) {
  if (Array.isArray(o)) o.forEach(x => collectIds(x, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'cardId') out.add(v); if (k === 'liveCardIds') v.forEach(x => out.add(x)); collectIds(v, out); }
  return out;
}

test('clinical spec JSONs are bundled byte-identical to the verified specs and load cleanly', () => {
  const src = '/workspace/grok-obgyn/drills-resus-spec/';
  if (fs.existsSync(src)) {
    assert.ok(fs.readFileSync(src + 'code-resus-clinical-spec.json').equals(fs.readFileSync(path.join(root, 'data/code-resus-clinical-spec.json'))));
    assert.ok(fs.readFileSync(src + 'sim-drills-clinical-spec.json').equals(fs.readFileSync(path.join(root, 'data/sim-drills-clinical-spec.json'))));
  }
  assert.equal(CODE.disclaimers.length, 3);
  assert.ok(CODE.maternalAcls && CODE.nrp && CODE.obBedsideCrises.pphMtp && CODE.obBedsideCrises.shoulderDystocia && CODE.obBedsideCrises.hypertensiveCrisisEclampsia);
  assert.equal(SIM.scenarios.length, 3);
});

test('all 17 referenced cardIds exist in js/content.js', () => {
  const ids = collectIds(SIM, collectIds(CODE, new Set()));
  assert.equal(ids.size, 17);
  const c = rd('js/content.js');
  for (const id of ids) assert.ok(c.includes("'" + id + "'") || c.includes('"' + id + '"'), id);
});

test('NRP minute-by-minute SpO2 target lookup (1–10 min) uses only listed spec targets', () => {
  const targets = CODE.nrp.preductalSpo2Targets.targets;
  const expect = { 1: '60–65%', 2: '65–70%', 3: '70–75%', 4: '75–80%', 5: '80–85%', 10: '85–95%' };
  for (let m = 1; m <= 10; m++) {
    const elapsed = (m - 1) * 60 + 5; // 5 s into that minute of life
    assert.equal(RR.nrpMinuteOfLife(elapsed), m);
    const r = RR.spo2TargetForMinute(targets, m);
    if (expect[m]) { assert.ok(r.exact, 'minute ' + m); assert.equal(r.exact.range, expect[m]); }
    else { assert.equal(r.exact, null); assert.equal(r.lower.minute, 5); assert.equal(r.upper.minute, 10); }
  }
  assert.equal(RR.nrpMinuteOfLife(0), 1);
  assert.equal(RR.nrpMinuteOfLife(60), 2);
  const late = RR.spo2TargetForMinute(targets, 12);
  assert.equal(late.lower.range, '85–95%');
});

test('NRP 1/2/3/4 kg dosing lookup matches the spec table', () => {
  const rows = CODE.nrp.weightBasedTable.rows;
  const exp = {
    1: ['2.5', '6.5', '0.2 mL', '1.0 mL', '10 mL'],
    2: ['3.0', '8.0', '0.4 mL', '2.0 mL', '20 mL'],
    3: ['3.5', '8.5', '0.6 mL', '3.0 mL', '30 mL'],
    4: ['3.5', '9.0', '0.8 mL', '4.0 mL', '40 mL']
  };
  for (const kg of [1, 2, 3, 4]) {
    const r = RR.nrpWeightRow(rows, kg);
    assert.deepEqual([r.ettSizeMm, r.ettDepthUpperGumCm, r.epiIvIoMl, r.epiEttMl, r.volumeExpanderMl], exp[kg], kg + ' kg');
  }
  assert.equal(RR.nrpWeightRow(rows, 5), null);
});

test('Maternal ACLS PMCD countdown levels and 2:00 cycle', () => {
  const t = CODE.maternalAcls.timers;
  assert.equal(RR.pmcdState(0, t).level, 'normal');
  assert.equal(RR.pmcdState(179, t).level, 'normal');
  assert.equal(RR.pmcdState(180, t).level, 'amber');
  assert.equal(RR.pmcdState(240, t).level, 'red');
  assert.equal(RR.pmcdState(60, t).incisionRemaining, 180);
  assert.equal(RR.pmcdState(60, t).deliveryRemaining, 240);
  assert.equal(RR.cycleRemaining(30, 0, 120), 90);
  assert.equal(RR.cycleRemaining(120, 0, 120), 120);
  assert.equal(RR.cycleRemaining(150, 140, 120), 110);
  assert.equal(RR.fmtMMSS(252), '04:12');
});

test('PPH blood-product ratio calculation and imbalance warning (PRBC − FFP ≥ 2)', () => {
  let r = RR.pphRatio({ prbc: 0, ffp: 0, plt: 0, cryo: 0 });
  assert.equal(r.warn, false); assert.equal(r.label, 'PRBC:FFP 0:0');
  r = RR.pphRatio({ prbc: 2, ffp: 1 });
  assert.equal(r.warn, false); assert.equal(r.level, 'ok');
  r = RR.pphRatio({ prbc: 3, ffp: 1 });
  assert.equal(r.warn, true); assert.equal(r.level, 'amber'); assert.equal(r.gap, 2);
  r = RR.pphRatio({ prbc: 4, ffp: 1 });
  assert.equal(r.level, 'red');
  r = RR.pphRatio({ prbc: 2, ffp: 0 });
  assert.equal(r.warn, true); assert.equal(r.ratio, '2:0');
  r = RR.pphRatio({ prbc: 4, ffp: 4, plt: 1, cryo: 1 });
  assert.equal(r.warn, false); assert.equal(r.ratio, '1:1');
});

function allSteps() {
  const out = [];
  for (const s of SIM.scenarios) for (const role of ['nurse', 'physician']) for (const st of s.tracks[role].steps) out.push({ scenario: s, role, st });
  return out;
}

test('drill structure: 3 scenarios × 2 tracks × 6 steps = 36 steps', () => {
  assert.equal(allSteps().length, 36);
});

test('multiple choice: exact correctIndex match, every other option wrong, all 36 steps', () => {
  for (const { st } of allSteps()) {
    assert.equal(st.options.length, 4, st.stepId);
    for (let i = 0; i < 4; i++) assert.equal(RR.gradeChoice(st, i).correct, i === st.correctIndex, st.stepId + ' option ' + i);
  }
});

test('free text: the correct option text grades correct on all 36 steps; empty answer is wrong', () => {
  for (const { st } of allSteps()) {
    const g = RR.gradeText(st, st.options[st.correctIndex]);
    assert.equal(g.correct, true, st.stepId + ' matched ' + g.matched + '/' + g.total + ' ' + JSON.stringify(g.hits));
    assert.equal(RR.gradeText(st, '').correct, false, st.stepId);
  }
});

test('free text: synonym match and wrong-answer feedback', () => {
  const steps = Object.fromEntries(allSteps().map(x => [x.st.stepId, x.st]));
  assert.equal(RR.gradeText(steps.pph_rn_2, 'Cytotec 600 mcg, open the checklist and assign roles').correct, true);
  assert.equal(RR.gradeText(steps.sd_rn_2, 'McRoberts and suprapubic pressure, never fundal').correct, true);
  const wrong = RR.gradeText(steps.pph_rn_2, 'give methergine');
  assert.equal(wrong.correct, false);
  assert.ok(steps.pph_rn_2.wrongChoiceConsequence.length > 10);
  // ≥70% of 3 groups: 2 of 3 is not enough
  const partial = RR.gradeText(steps.sd_rn_2, 'McRoberts and suprapubic pressure');
  assert.equal(partial.matched, 2);
  assert.equal(partial.correct, false);
});

test('voice: med-dictate normalizes spoken answers before grading', () => {
  const steps = Object.fromEntries(allSteps().map(x => [x.st.stepId, x.st]));
  const m = RR.normalizeVoice('give method gene', MedDictate);
  assert.equal(m.text, 'give Methergine');
  assert.ok(m.corrections.length >= 1);
  // Normalized Methergine is still graded against the step key (Methergine is contraindicated here).
  assert.equal(RR.gradeVoice(steps.pph_rn_2, 'give method gene', MedDictate).correct, false);
  const spoken = RR.gradeVoice(steps.pph_rn_2, 'misoprostol six hundred to one thousand micrograms, open checklist and assign roles', MedDictate);
  assert.match(spoken.normalized, /600/);
  assert.equal(spoken.correct, true, JSON.stringify(spoken));
  const sd = RR.gradeVoice(steps.sd_rn_2, 'McRoberts and suprapubic pressure, never fundal pressure', MedDictate);
  assert.equal(sd.correct, true);
  const txa = RR.gradeVoice(steps.pph_rn_3, 'tranexamic one gram IV over ten minutes within three hours', MedDictate);
  assert.equal(txa.correct, true, JSON.stringify(txa));
});

test('score and debrief generation across all 6 tracks', () => {
  for (const s of SIM.scenarios) for (const role of ['nurse', 'physician']) {
    const steps = s.tracks[role].steps;
    const answers = steps.map((st, i) => ({ stepNumber: st.stepNumber, prompt: st.prompt, mode: 'Multiple choice', answer: st.options[i === 0 ? (st.correctIndex + 1) % 4 : st.correctIndex], correct: i !== 0, correctAnswer: st.options[st.correctIndex], rationale: st.rationale, teachingPearl: st.teachingPearl, wrongChoiceConsequence: st.wrongChoiceConsequence, cardId: st.cardId }));
    const d = RR.buildDebrief({ scenarioId: s.scenarioId, scenarioTitle: s.title, role, roleLabel: s.tracks[role].roleLabel, completedAt: '12/31/2026, 20:00:00', durationSec: 300, steps: answers });
    assert.equal(d.score, 5); assert.equal(d.total, 6);
    const txt = RR.debriefText(d, SIM.disclaimers);
    assert.match(txt, /Rapid Responder — Simulation Drill Debrief/);
    assert.match(txt, /Score: 5\/6/);
    assert.ok(txt.includes(SIM.disclaimers[0]));
    assert.doesNotMatch(txt, /Code Perfect/);
  }
});

test('event log text is chronological plain text with elapsed and clock time', () => {
  const txt = RR.eventLogText('Shoulder Dystocia', [{ elapsed: 42, clock: '19:45:12', label: 'McRoberts maneuver' }]);
  assert.equal(txt.split('\n')[1], '00:42 [19:45:12] — McRoberts maneuver');
});

test('page wiring: Rapid Responder entries, precache, offline navigation, content.js untouched, no old brand', () => {
  const idx = rd('index.html'), board = rd('board.html'), sw = rd('sw.js'), page = rd('rapid-responder.html');
  assert.match(idx, /id="start-rapid-responder" href="rapid-responder\.html"/);
  assert.ok(idx.indexOf('id="start-clinician"') < idx.indexOf('id="start-rapid-responder"'));
  assert.match(board, /id="board-rapid-responder" href="rapid-responder\.html\?from=board">Rapid Responder</);
  assert.match(page, /<title>Rapid Responder<\/title>/);
  assert.match(page, /← Back to Shift Hub|id="rrBack"/);
  assert.match(rd('js/rapid-responder.js'), /← Back to Shift Hub/);
  assert.match(sw, /const CACHE = PREFIX \+ 'v88-2026-12-31-rapid-responder';/);
  for (const a of ['./rapid-responder.html', './css/rapid-responder.css', './js/rapid-responder.js', './data/code-resus-clinical-spec.json', './data/sim-drills-clinical-spec.json']) assert.ok(sw.includes("'" + a + "'"), a);
  assert.ok(sw.includes("'./rapid-responder.html' ? './rapid-responder.html'") || sw.includes("path.endsWith('/rapid-responder.html') ? './rapid-responder.html'"));
  for (const f of ['rapid-responder.html', 'js/rapid-responder.js', 'css/rapid-responder.css', 'index.html', 'board.html']) assert.doesNotMatch(rd(f), /Code Perfect/, f);
  for (const f of ['rapid-responder.html', 'js/rapid-responder.js']) assert.doesNotMatch(rd(f), /https?:\/\/(?!www\.w3\.org)/, f + ' external URL');
  const { execFileSync } = require('node:child_process');
  assert.equal(execFileSync('git', ['hash-object', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim(), 'a64ad822b3f12151335e6a7277f140a8b73ea614');
});

async function openRapidPage() {
  const { JSDOM } = require('jsdom');
  const html = rd('rapid-responder.html').replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'https://example.test/rapid-responder.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, intervals = [];
  w.setInterval = () => { intervals.push(1); return intervals.length; };
  w.scrollTo = () => {};
  w.fetch = async f => ({ json: async () => JSON.parse(rd(f)) });
  w.eval(rd('js/rapid-responder.js'));
  for (let i = 0; i < 50 && !w.document.querySelector('[data-track]'); i++) await new Promise(r => setTimeout(r, 10));
  return dom;
}

test('Live Emergency launcher: six buttons in the exact 2-column, 3-row order', async () => {
  const dom = await openRapidPage();
  try {
    const buttons = [...dom.window.document.querySelectorAll('#trackPicker [data-track]')];
    assert.deepEqual(buttons.map(b => [b.dataset.track, b.querySelector('.rr-track-name').textContent]), [
      ['acls', 'Maternal ACLS / BLS'], ['adult_acls', 'Adult / GYN ACLS / BLS'],
      ['nrp', 'NRP'], ['pph', 'PPH / MTP'],
      ['htn', 'Severe HTN / Eclampsia'], ['sd', 'Shoulder Dystocia']
    ]);
    const css = rd('css/rapid-responder.css');
    const grids = [...css.matchAll(/\.rr-tracks\s*\{([^}]*)\}/g)].map(m => m[1]).filter(x => x.includes('grid-template-columns'));
    assert.ok(grids.length >= 1);
    for (const g of grids) assert.match(g, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.doesNotMatch(css, /\.rr-track:last-child/);
  } finally { dom.window.close(); }
});

test('adult_acls: non-pregnant timers, shockable and non-shockable pathways, and switch to Maternal ACLS', async () => {
  const a = CODE.adult_acls;
  assert.equal(a.id, 'adult_acls');
  assert.equal(a.timers.cprRhythmCheckCycleSec, 120);
  const dom = await openRapidPage();
  try {
    const d = dom.window.document;
    d.querySelector('[data-track="adult_acls"]').click();
    const panel = d.querySelector('[data-panel="adult_acls"]');
    assert.ok(panel);
    assert.equal(panel.querySelector('h2').textContent, a.title);
    assert.ok(d.getElementById('elapsedTimer') && d.getElementById('cycleTimer') && d.getElementById('resetCycleBtn'));
    assert.equal(d.getElementById('pmcdBox'), null);
    assert.equal(d.getElementById('pmcdIncision'), null);
    assert.equal(panel.querySelector('.rr-adult-scope').textContent.includes(a.gynPerioperativePearls[2]), true);
    for (const k of ['shockable_vf_pvt', 'non_shockable_pea_asystole']) {
      const p = a.pathways[k];
      d.querySelector('[data-pathway="' + p.id + '"]').click();
      assert.equal(d.querySelector('[data-pathway="' + p.id + '"]').getAttribute('aria-selected'), 'true');
      assert.equal(d.querySelector('[data-pathway="' + p.id + '"]').textContent, p.label);
      const steps = [...d.querySelectorAll('#adultPathwayPanel li')].map(li => li.textContent);
      assert.deepEqual(steps, p.steps.map((s, i) => (i + 1) + '. ' + s));
      d.querySelector('#adultPathwayPanel input').click();
    }
    d.querySelector('[data-pathway="shockable_vf_pvt"]').click();
    assert.equal(d.querySelector('#adultPathwayPanel input').checked, true);
    d.querySelector('[data-switch-track="acls"]').click();
    assert.ok(d.querySelector('[data-panel="acls"]'));
  } finally { dom.window.close(); }
});

test("adult_acls: six action buttons log to the shared event log; 5 H's & 5 T's, ROSC targets, pearls and live cards", async () => {
  const a = CODE.adult_acls;
  assert.deepEqual(a.actionButtons.map(x => x.id), ['shock_defib', 'epinephrine', 'amiodarone', 'lidocaine', 'advanced_airway', 'rosc']);
  assert.deepEqual(a.liveCardIds, ['FORMULARY', 'SYS-01', 'SYS-04']);
  const dom = await openRapidPage();
  try {
    const d = dom.window.document, w = dom.window;
    d.querySelector('[data-track="adult_acls"]').click();
    const buttons = [...d.querySelectorAll('[data-adult-action]')];
    assert.deepEqual(buttons.map(b => b.querySelector('.rr-action-label').textContent), a.actionButtons.map(x => x.label));
    buttons.forEach(b => b.click());
    let events = JSON.parse(w.localStorage.getItem('rapidResponder.live.v1')).events;
    assert.deepEqual(events.map(e => e.label), a.actionButtons.map(x => x.label + ' — ' + x.dose));
    assert.ok(events.every(e => e.track === 'adult_acls' && /^\d{2}:\d{2}:\d{2}$/.test(e.clock)));
    assert.equal(d.querySelectorAll('#eventLog li').length, 6);
    d.getElementById('resetCycleBtn').click();
    assert.equal(d.querySelectorAll('#eventLog li').length, 7);
    const ht = d.getElementById('adultHT');
    assert.equal(ht.tagName, 'DETAILS');
    assert.equal(ht.querySelectorAll('[data-cause^="adult-h"]').length, 5);
    assert.equal(ht.querySelectorAll('[data-cause^="adult-t"]').length, 5);
    for (const c of [...a.reversibleCauses.hs, ...a.reversibleCauses.ts]) {
      assert.ok(ht.textContent.includes(c.name), c.name);
      assert.ok(ht.textContent.includes(c.action), c.name);
    }
    const first = ht.querySelector('input'); first.click();
    assert.equal(JSON.parse(w.localStorage.getItem('rapidResponder.live.v1')).causes['adult-h0'], true);
    assert.deepEqual([...d.querySelectorAll('#adultRosc dd')].map(x => x.textContent), Object.values(a.roscPostArrestTargets));
    assert.deepEqual([...d.querySelectorAll('#adultGyn li')].map(x => x.textContent), a.gynPerioperativePearls);
    const links = [...d.querySelectorAll('[data-panel="adult_acls"] .rr-card-link')].map(x => x.getAttribute('href'));
    assert.deepEqual(links, a.liveCardIds.map(id => 'index.html?from=rapid-responder#card=' + id));
    d.querySelector('[data-track="acls"]').click();
    assert.equal(d.querySelectorAll('#eventLog li').length, 7, 'shared log kept when switching tracks');
  } finally { dom.window.close(); }
});
