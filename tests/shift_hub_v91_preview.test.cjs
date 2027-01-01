'use strict';
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const MedDictate = require(path.join(ROOT, 'js/med-dictate/core.js'));
const LexObgyn = require(path.join(ROOT, 'js/med-dictate/lexicon-obgyn.js'));
const PersonalMod = require(path.join(ROOT, 'js/med-dictate/personal-dict.js'));
const Calibrator = require(path.join(ROOT, 'js/med-dictate/calibrator.js'));
const AudioRecap = require(path.join(ROOT, 'js/med-dictate/audio-recap.js'));
const SbarHandoff = require(path.join(ROOT, 'js/sbar-handoff.js'));
const PrivacyGuard = require(path.join(ROOT, 'js/privacy-guard.js'));

if (LexObgyn && typeof MedDictate.registerPack === 'function') {
  MedDictate.registerPack('obgyn', LexObgyn);
}


// Alignment-only instance preserves coverage of extraction before built-in corrections.
const AlignmentOnly = (() => {
 const ctx = { self: null };
 ctx.self = ctx;
 vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/med-dictate/calibrator.js'), 'utf8'), ctx);
 return ctx.MedDictateCalibrator;
})();

describe('v91 Feature 1: 60-Second Tune My Voice Calibration Engine', () => {
  beforeEach(() => {
    PersonalMod.store.clear();
  });

  it('extracts realistic Moonshine/Whisper mishearings and ignores clean anchors', () => {
    const garbled =
      'North 238 AB is a 26-year-old G2P1 at 38 weeks 6 days with chronic retention on the Batalaw 100 mg PO BID ' +
      'and preeclampsia with severe features on magnesium sulfate and IV hydralazine protocol. ' +
      'She presented with leakage of fluid, wrong plus positive, SROMGBS positive on penny silly, ' +
      'protein-creatinine ratio 0.8, vertex presentation, cervix 3 centimeters 100% of face and minus 2 station. ' +
      'She desires an Paturo, Pitocin augmentation, and admission to Labor and Delivery for TOLAC.';

    const res = AlignmentOnly.analyzeCalibration(garbled);
    assert.ok(res.score > 50 && res.score < 98, 'Expected partial match score, got ' + res.score);
    const pairs = res.suggestions.map(s => [s.spoken.toLowerCase(), s.replacement.toLowerCase()]);

    const hasPair = (spokenSub, repSub) =>
      pairs.some(([sp, rp]) => sp.includes(spokenSub) && rp.includes(repSub));

    assert.ok(hasPair('batalaw', 'labetalol'), 'Should catch Batalaw -> labetalol; got: ' + JSON.stringify(pairs));
    assert.ok(hasPair('paturo', 'epidural'), 'Should catch Paturo -> epidural; got: ' + JSON.stringify(pairs));
    assert.ok(hasPair('wrong plus', 'rom plus'), 'Should catch wrong plus -> ROM Plus; got: ' + JSON.stringify(pairs));
    assert.ok(hasPair('chronic retention', 'chronic hypertension'), 'Should catch chronic retention -> chronic hypertension; got: ' + JSON.stringify(pairs));
    assert.ok(hasPair('sromgbs', 'srom'), 'Should catch SROMGBS -> SROM GBS; got: ' + JSON.stringify(pairs));
    assert.ok(hasPair('face', 'effaced'), 'Should catch of face -> effaced; got: ' + JSON.stringify(pairs));
  });

  it('ignores trivial case, punctuation, and shorthand formatting differences', () => {
    const cleanShorthand =
      'N238 AB is a 26yo G2P1 at 38w6d with chronic hypertension on labetalol 100 mg p.o. b.i.d. ' +
      'and preeclampsia with severe features on magnesium sulfate and IV hydralazine protocol. ' +
      'She presents with leakage of fluid, ROM Plus positive, SROM, GBS positive on penicillin, ' +
      'protein creatinine ratio 0.8, vertex presentation, cervix 3 cm 100% effaced and -2 station. ' +
      'She desires an epidural, Pitocin augmentation, and admission to L&D for TOLAC.';

    const res = Calibrator.analyzeCalibration(cleanShorthand);
    assert.ok(res.score >= 90, 'Expected >=90% match on clean shorthand, got ' + res.score);
    assert.equal(res.suggestions.length, 0, 'Expected 0 spurious suggestions, got: ' + JSON.stringify(res.suggestions));
  });

  it('saves selected suggestions to Personal Dictionary so subsequent normalize() fixes them automatically', () => {
    const garbled =
      'North 238 AB is a 26-year-old G2P1 at 38 weeks 6 days with chronic retention on Batalaw 100 mg PO BID ' +
      'and preeclampsia with severe features on magnesium sulfate and IV hydralazine protocol. ' +
      'She presented with leakage of fluid, wrong plus positive, SROM, GBS positive on penny silly, ' +
      'protein-creatinine ratio 0.8, ver tax presentation, cervix 3 centimeters 100 percent effaced and minus 2 station. ' +
      'She desires an Paturo, Pitocin augmentation, and admission to Labor and Delivery for TOLAC.';

    const res = Calibrator.analyzeCalibration(garbled);
    const saved = Calibrator.saveSuggestions(res.suggestions, PersonalMod.store);
    assert.ok(saved >= 3, 'Expected at least 3 saved suggestions, got ' + saved);

    const personalList = PersonalMod.store.list();
    const norm = MedDictate.normalize(
      'Patient has chronic retention on Batalaw 100 mg PO BID, wrong plus positive, desires Paturo',
      { mode: 'board', packs: ['obgyn'], personal: personalList }
    );
    assert.match(norm.text, /chronic hypertension/i);
    assert.match(norm.text, /labetalol/i);
    assert.match(norm.text, /ROM Plus/i);
    assert.match(norm.text, /epidural/i);
  });
});

describe('v91 Feature 2: Audio Recap Fast / Accurate On-Device Model Toggle', () => {
  it('exposes fast (moonshine-tiny) and accurate (moonshine-base + whisper-base.en fallback) and persists preference', () => {
    assert.equal(AudioRecap.MODELS.fast.modelId, 'onnx-community/moonshine-tiny-ONNX');
    assert.equal(AudioRecap.MODELS.accurate.modelId, 'onnx-community/moonshine-base-ONNX');
    assert.equal(AudioRecap.MODELS.accurate.fallbackModelId, 'Xenova/whisper-base.en');
    assert.equal(AudioRecap.getModelPref(), 'fast');
    AudioRecap.setModelPref('accurate');
    assert.equal(AudioRecap.getModelPref(), 'accurate');
    assert.equal(AudioRecap.getActiveModelConfig('accurate').modelId, 'onnx-community/moonshine-base-ONNX');
    AudioRecap.setModelPref('fast');
    assert.equal(AudioRecap.getModelPref(), 'fast');
  });
});

describe('v91 Feature 3A: 1-Tap Room Fix on failed room parse', () => {
  it('assignRoomToParsed assigns a valid room, clears room errors, and enables Confirm and save', () => {
    const src = fs.readFileSync(path.join(ROOT, 'js/ld-board.js'), 'utf8');
    const m = src.match(/function assignRoomToParsed\([\s\S]*?\n\}/);
    assert.ok(m, 'assignRoomToParsed should exist in js/ld-board.js');
    const fn = vm.runInNewContext('(' + m[0] + ')');

    const failedParse = {
      ok: false,
      room: '',
      initials: 'AB',
      errors: ['Room 230 is not on this board\'s room list.'],
      tokens: ['Initials AB', 'Exam 3/100/-2', 'Epidural'],
      applied: { initials: 'AB', dilation: '3' }
    };

    const fixed = fn(failedParse, 'ld:238');
    assert.equal(fixed.room, 'ld:238');
    assert.equal(fixed.errors.length, 0);
    assert.equal(fixed.ok, true);

    const consultFixed = fn(failedParse, 'consult:ED 4', { loc: 'ED', rm: '4' });
    assert.equal(consultFixed.room, 'consult:ED 4');
    assert.equal(consultFixed.applied.offFloor, true);
    assert.equal(consultFixed.applied.offFloorTag, 'ED');
    assert.equal(consultFixed.ok, true);
  });
});

describe('v91 Feature 3B: Shift-End SBAR Handoff Export (Zero PHI)', () => {
  it('formats 2N, 2S, ED/Off-Floor consults, and active clocks while scrubbing PHI', () => {
    const now = Date.now();
    const out = SbarHandoff.buildSbarHandoff({
      title: 'CHRISTUS St. Michael',
      timeStr: '07:45',
      nowMs: now,
      privacyGuard: PrivacyGuard,
      has2N: true,
      has2S: true,
      unit2N: [
        {
          key: 'ld:238',
          roomLabel: '2N 238',
          p: {
            initials: 'AB',
            age: '26',
            gp: 'G2P1',
            ga: '38w6d',
            indication: 'TOLAC, CHTN',
            status: 'Active labor',
            handoffNote: 'Call Dr. Smith if Jane Doe MRN 12345678 has late decels',
            fields: {
              exam: { value: '3/100/-2' },
              gbs: { value: 'pos' },
              oxytocin: { value: '6 mU' },
              epidural: { value: 'in' }
            }
          }
        }
      ],
      unit2S: [
        {
          key: 'pp:260',
          roomLabel: '2S 260',
          p: {
            initials: 'MW',
            age: '31',
            gp: 'G1P1',
            indication: 'Preeclampsia with severe features',
            fields: { ppd: { value: 'PPD 1' }, magnesium: { value: '2 g/hr' } }
          }
        }
      ],
      consults: [
        {
          key: 'consult:ED 4',
          roomLabel: 'ED 4',
          p: {
            initials: 'KL',
            age: '24',
            ga: '29w2d',
            indication: 'Rule out preterm labor',
            next_step: 'Pending FFN and cervical length'
          }
        }
      ],
      clocks: [
        { dueAt: now + 30 * 60000, room: '2N 238', initials: 'AB', label: 'Repeat cervical exam' }
      ]
    });

    assert.match(out, /SHIFT-END SBAR HANDOFF/);
    assert.match(out, /2 North: 1 \| 2 South: 1 \| ED\/Consults: 1 \| Active Clocks: 1/);
    assert.match(out, /ACTIVE CLOCKS \(1\)/);
    assert.match(out, /Repeat cervical exam/);
    assert.match(out, /2 NORTH — L&D \/ TRIAGE \(1\)/);
    assert.match(out, /2N 238 \(AB\)/);
    assert.match(out, /Exam 3\/100\/-2/);
    assert.match(out, /TOLAC/);
    assert.match(out, /2 SOUTH — POSTPARTUM \/ ANTEPARTUM \(1\)/);
    assert.match(out, /2S 260 \(MW\)/);
    assert.match(out, /Magnesium/);
    assert.match(out, /ED & OFF-FLOOR CONSULTS \(1\)/);
    assert.match(out, /ED 4 \(KL\)/);
    // Zero PHI check: MRN must be scrubbed
    assert.doesNotMatch(out, /12345678/);
  });
});
