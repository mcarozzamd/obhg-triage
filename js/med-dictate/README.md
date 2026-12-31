# med-dictate

Standalone, zero-dependency, 100% offline medical dictation normalizer with swappable specialty lexicons, hospital site packs, reversible tap-to-undo corrections, and an on-device personal dictionary.

## Architecture

- `core.js` — 4-stage normalization pipeline (`window.MedDictate` / CommonJS):
  1. **Spoken clinical patterns:** Blood pressures (`one sixty over one ten` → `160/110`), GTPAL (`G three P one zero zero one` → `G3P1001`), gestational age (`thirty eight and four` → `38w4d`), cervical exams (`three eighty minus one` → `3/80/-1`), spoken rooms (`two north two twenty four` → `2N 224`), and 24-hour clocks (`oh two forty three` → `02:43`).
  2. **Phrase & homophone lexicon:** Word-boundary-safe, longest-match-first specialty mishearing fixes with person-name cue guards (`Dr. Cook` is never rewritten).
  3. **Conservative phonetic/fuzzy matcher:** Metaphone + Levenshtein (≤1–2) guarded by length and common-English safelists.
  4. **Personal dictionary:** User-defined `spoken → replacement` overrides persisted locally in `localStorage` with highest priority.
- `lexicon-obgyn.js` — Curated OB/GYN specialty pack (200+ real phone dictation mishearings).
- `site-csm.js` — Swappable hospital site pack (local unit rooms, clinic guards).
- `personal-dict.js` — LocalStorage persistence + modal UI for user overrides (with JSON export/import).
- `audio-recap.js` — Optional lazy-loaded on-device audio transcription module (Transformers.js WASM/WebGPU, zero cloud upload).

## Quick Usage

```js
const res = MedDictate.normalize(
  'two north two twenty four KS G three P one zero zero one thirty eight and four method gene BP one sixty over one ten',
  { mode: 'board', packs: ['obgyn'], site: 'csm' }
);
// res.text => "2N 224 KS G3P1001 38w4d Methergine BP 160/110"
const undone = MedDictate.undo(res, res.visibleCorrections[0].id, { mode: 'board' });
```
