// Rapid Responder v2 preview: 6 simulation scenarios (72 steps) + 3-mode Web Audio API clinical metronome.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const RR = require('../js/rapid-responder.js');
const MedDictate = require('../js/med-dictate/core.js');
require('../js/med-dictate/lexicon-obgyn.js');

const SIM_V1 = JSON.parse(rd('data/sim-drills-clinical-spec.json'));
const SIM_V2 = JSON.parse(rd('data/sim-drills-v2-additions.json'));
const SIM_ALL = RR.mergeSimSpecs(SIM_V1, SIM_V2);

function collectCardIds(obj, out = new Set()) {
  if (Array.isArray(obj)) obj.forEach(x => collectCardIds(x, out));
  else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'cardId' && typeof v === 'string') out.add(v);
      if (k === 'liveCardIds' && Array.isArray(v)) v.forEach(x => out.add(x));
      collectCardIds(v, out);
    }
  }
  return out;
}

test('v2 additions JSON is byte-identical to @Doc verified spec and merges into 6 scenarios / 72 steps', () => {
  const src = '/workspace/grok-obgyn/drills-resus-spec/sim-drills-v2-additions.json';
  if (fs.existsSync(src)) {
    assert.ok(fs.readFileSync(src).equals(fs.readFileSync(path.join(root, 'data/sim-drills-v2-additions.json'))));
  }
  assert.equal(SIM_V2.zeroPhiVerified, true);
  assert.equal(SIM_V2.scenarios.length, 3);
  assert.equal(SIM_ALL.scenarios.length, 6);
  const ids = SIM_ALL.scenarios.map(s => s.scenarioId);
  assert.ok(ids.includes('cord_prolapse'));
  assert.ok(ids.includes('maternal_sepsis'));
  assert.ok(ids.includes('amniotic_fluid_embolism'));

  let stepCount = 0;
  for (const s of SIM_ALL.scenarios) {
    for (const role of ['nurse', 'physician']) {
      assert.equal(s.tracks[role].steps.length, 6, s.scenarioId + ' ' + role);
      stepCount += s.tracks[role].steps.length;
    }
  }
  assert.equal(stepCount, 72);
});

test('all card IDs across all 6 scenarios exist in js/content.js and zero PHI is present', () => {
  const content = rd('js/content.js');
  const ids = collectCardIds(SIM_ALL);
  assert.ok(ids.size >= 13);
  for (const id of ids) {
    assert.ok(content.includes("'" + id + "'") || content.includes('"' + id + '"'), 'Missing cardId: ' + id);
  }
  const rawV2 = rd('data/sim-drills-v2-additions.json');
  assert.doesNotMatch(rawV2, /\b\d{3}-\d{2}-\d{4}\b/);
  assert.doesNotMatch(rawV2, /\bMRN\s*[:#]?\s*\d{4,}/i);
  assert.doesNotMatch(rawV2, /\bDOB\s*[:#]?\s*\d{1,2}\/\d{1,2}\/\d{2,4}/i);
});

test('all 72 steps pass MC, Free Text, Voice Dictation, and Compliance Debrief generation', () => {
  for (const s of SIM_ALL.scenarios) {
    for (const role of ['nurse', 'physician']) {
      const steps = s.tracks[role].steps;
      const answers = [];
      for (const st of steps) {
        assert.equal(st.options.length, 4, st.stepId);
        for (let i = 0; i < 4; i++) {
          assert.equal(RR.gradeChoice(st, i).correct, i === st.correctIndex, st.stepId + ' opt ' + i);
        }
        const gText = RR.gradeText(st, st.options[st.correctIndex]);
        assert.equal(gText.correct, true, st.stepId + ' free text');
        assert.equal(RR.gradeText(st, '').correct, false, st.stepId + ' empty text');
        const gVoice = RR.gradeVoice(st, st.options[st.correctIndex], MedDictate);
        assert.equal(gVoice.correct, true, st.stepId + ' voice');
        answers.push({
          stepNumber: st.stepNumber,
          prompt: st.prompt,
          mode: 'Multiple choice',
          answer: st.options[st.correctIndex],
          correct: true,
          correctAnswer: st.options[st.correctIndex],
          rationale: st.rationale,
          teachingPearl: st.teachingPearl,
          wrongChoiceConsequence: st.wrongChoiceConsequence,
          cardId: st.cardId
        });
      }
      const d = RR.buildDebrief({
        scenarioId: s.scenarioId,
        scenarioTitle: s.title,
        role,
        roleLabel: s.tracks[role].roleLabel,
        completedAt: '01/01/2027, 07:30:00',
        durationSec: 240,
        steps: answers
      });
      assert.equal(d.score, 6);
      assert.equal(d.total, 6);
      const txt = RR.debriefText(d, SIM_ALL.disclaimers);
      assert.match(txt, /Score: 6\/6/);
      assert.ok(txt.includes(s.title));
    }
  }
});

test('metronome math/timing helper matches AHA 2025 ACLS and AAP NRP 9th Ed specs', () => {
  // ACLS Compressions: default 110 BPM (545.5 ms), clamped 100-120 BPM, 30:2 vs Continuous + q6s
  const aclsDefault = RR.metronomeConfig('acls');
  assert.equal(aclsDefault.bpm, 110);
  assert.equal(aclsDefault.intervalMs, 545.5);
  assert.equal(aclsDefault.minBpm, 100);
  assert.equal(aclsDefault.maxBpm, 120);
  assert.equal(aclsDefault.airway, '30_2');
  assert.equal(aclsDefault.breathIntervalMs, 6000);

  const aclsAdv = RR.metronomeConfig('acls', 115, 'adv');
  assert.equal(aclsAdv.bpm, 115);
  assert.equal(aclsAdv.airway, 'adv');
  assert.equal(aclsAdv.breathsPerMin, 10);
  assert.equal(aclsAdv.breathIntervalMs, 6000);

  assert.equal(RR.metronomeConfig('acls', 80).bpm, 100);
  assert.equal(RR.metronomeConfig('acls', 150).bpm, 120);

  // NRP 3:1 Compressions + Breaths: 120 events/min (500 ms/event, 90 comp + 30 breaths/min, 2.0 s/cycle)
  const nrp31 = RR.metronomeConfig('nrp_3_1');
  assert.equal(nrp31.bpm, 120);
  assert.equal(nrp31.intervalMs, 500);
  assert.equal(nrp31.eventsPerMin, 120);
  assert.equal(nrp31.compressionsPerMin, 90);
  assert.equal(nrp31.breathsPerMin, 30);
  assert.equal(nrp31.cycleMs, 2000);
  assert.equal(nrp31.cue, '1 · 2 · 3 · BREATHE');

  // NRP PPV-Only: default 50 BPM (1,200 ms), adjustable 30-60/min
  const nrpPpv = RR.metronomeConfig('nrp_ppv');
  assert.equal(nrpPpv.bpm, 50);
  assert.equal(nrpPpv.intervalMs, 1200);
  assert.equal(nrpPpv.minBpm, 30);
  assert.equal(nrpPpv.maxBpm, 60);
  assert.equal(nrpPpv.subBeatMs, 400);
  assert.equal(nrpPpv.cue, 'BREATHE · two · three');
  assert.equal(RR.metronomeConfig('nrp_ppv', 20).bpm, 30);
  assert.equal(RR.metronomeConfig('nrp_ppv', 75).bpm, 60);

  // Track auto-preselection
  assert.equal(RR.defaultMetronomeModeForTrack('acls'), 'acls');
  assert.equal(RR.defaultMetronomeModeForTrack('adult_acls'), 'acls');
  assert.equal(RR.defaultMetronomeModeForTrack('nrp'), 'nrp_3_1');
  assert.equal(RR.defaultMetronomeModeForTrack('pph'), null);
});

test('sw.js precaches v2 drills JSON and js/content.js is completely untouched', () => {
  const sw = rd('sw.js');
  for (const a of ['./data/sim-drills-v2-additions.json', './js/med-dictate/calibrator.js', './js/sbar-handoff.js']) assert.ok(sw.includes("'" + a + "'"), a);
  assert.ok(sw.includes("const CACHE = PREFIX + 'v91.1-2027-01-01-calibrator';"));
  assert.ok(sw.includes("path.endsWith('/showcase.html')"));
  const diff = execFileSync('git', ['diff', 'js/content.js'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(diff, '');
});
