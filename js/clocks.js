/* OB OnCall Clinical Clocks (test build, 24 Dec 2026; Dean + Doc joint plan). App mechanics only.
 * Timed clinical reminders ("clocks") shared by Cards (index.html) and the Unit board (board.html).
 * Storage: localStorage "obhg_clocks_v1" only. No backend, no network, no PHI: initials (2-4 letters) + room only,
 * enforced with js/privacy-guard.js on every initials / room / action label before it is stored.
 * Display: "HH:MM · Initials (Room) · Action" + URGENT / ROUTINE tier. Dose presets carry
 * "Doses to be checked against CSM pharmacy build." */
(function () {
  'use strict';
  if (window.ClinicalClocks) return;
  const PG = self.PrivacyGuard || null;
  const KEY = 'obhg_clocks_v1';
  const DOSE_NOTE = 'Doses to be checked against CSM pharmacy build.';
  const PAGE = /board\.html$/i.test(location.pathname) ? 'board' : 'cards';
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const AMBER_MS = 15 * MIN;

  // ---------------- presets ----------------
  // step: { id, label, action, min | at:'HH:MM', urg, dose, next:[ids], repeat, loop, choice, curve, stop }
  const P = {};
  const add = (pack, s) => { s.pack = pack; P[s.id] = s; return s; };
  // HTN
  add('htn', { id: 'htn-confirm', label: 'Confirm severe BP (≥160/110)', action: 'Confirm severe BP recheck', min: 15, urg: 'urgent', next: ['lab1', 'hyd1', 'nif1'] });
  add('htn', { id: 'lab1', label: 'Labetalol 20 mg IV → BP check +10 min', action: 'BP check after labetalol 20 mg IV', min: 10, urg: 'urgent', dose: 1, next: ['lab2'], esc: 'BP still ≥160/110 → labetalol 40 mg IV' });
  add('htn', { id: 'lab2', label: 'Labetalol 40 mg IV → BP check +10 min', action: 'BP check after labetalol 40 mg IV', min: 10, urg: 'urgent', dose: 1, next: ['lab3'], esc: 'BP still ≥160/110 → labetalol 80 mg IV' });
  add('htn', { id: 'lab3', label: 'Labetalol 80 mg IV → BP check +10 min', action: 'BP check after labetalol 80 mg IV', min: 10, urg: 'urgent', dose: 1, next: ['hydsw'], esc: 'BP still ≥160/110 → switch to hydralazine 10 mg IV' });
  add('htn', { id: 'hydsw', label: 'Switch: hydralazine 10 mg IV → BP check +20 min', action: 'BP check after hydralazine 10 mg IV (switch)', min: 20, urg: 'urgent', dose: 1, next: [], esc: 'Still severe → emergency consult' });
  add('htn', { id: 'hyd1', label: 'Hydralazine 5–10 mg IV → BP check +20 min', action: 'BP check after hydralazine 5–10 mg IV', min: 20, urg: 'urgent', dose: 1, next: ['hyd2'], esc: 'BP still ≥160/110 → hydralazine 10 mg IV' });
  add('htn', { id: 'hyd2', label: 'Hydralazine 10 mg IV → BP check +20 min', action: 'BP check after hydralazine 10 mg IV', min: 20, urg: 'urgent', dose: 1, next: ['labsw'], esc: 'BP still ≥160/110 → switch to labetalol' });
  add('htn', { id: 'labsw', label: 'Switch: labetalol 20 mg IV → BP check +10 min', action: 'BP check after labetalol 20 mg IV (switch)', min: 10, urg: 'urgent', dose: 1, next: [], esc: 'Still severe → emergency consult' });
  add('htn', { id: 'nif1', label: 'Nifedipine IR 10 mg PO → BP check +20 min', action: 'BP check after nifedipine IR 10 mg PO', min: 20, urg: 'urgent', dose: 1, next: ['nif2'], esc: 'BP still ≥160/110 → nifedipine 20 mg PO' });
  add('htn', { id: 'nif2', label: 'Nifedipine IR 20 mg PO → BP check +20 min', action: 'BP check after nifedipine IR 20 mg PO (2nd dose)', min: 20, urg: 'urgent', dose: 1, next: ['nif3'], esc: 'BP still ≥160/110 → nifedipine 20 mg PO' });
  add('htn', { id: 'nif3', label: 'Nifedipine IR 20 mg PO (3rd) → BP check +20 min', action: 'BP check after nifedipine IR 20 mg PO (3rd dose)', min: 20, urg: 'urgent', dose: 1, next: ['labsw2'], esc: 'BP still ≥160/110 → switch to IV labetalol' });
  add('htn', { id: 'labsw2', label: 'Switch: IV labetalol 20 mg → BP check +10 min', action: 'BP check after IV labetalol 20 mg (switch)', min: 10, urg: 'urgent', dose: 1, next: [], esc: 'Still severe → emergency consult' });
  add('htn', { id: 'bp-curve', label: 'Post-control BP curve: q10 min × 1 h', action: 'BP curve q10 min', min: 10, urg: 'urgent', next: [], curve: [[10, 6], [15, 4], [30, 2], [60, 4]] });
  add('htn', { id: 'mag-load', label: 'MgSO4 post-load maintenance check (+25 min)', action: 'MgSO4 maintenance check post-load', min: 25, urg: 'urgent', dose: 1, next: ['mag-q1', 'mag-q2'] });
  add('htn', { id: 'mag-q1', label: 'MgSO4 neuro / DTR / RR / UOP check q1 h', action: 'MgSO4 neuro/DTR/RR/UOP check', min: 60, urg: 'routine', loop: 1, next: ['mag-q1', 'mag-q2'] });
  add('htn', { id: 'mag-q2', label: 'MgSO4 neuro / DTR / RR / UOP check q2 h', action: 'MgSO4 neuro/DTR/RR/UOP check', min: 120, urg: 'routine', loop: 1, next: ['mag-q1', 'mag-q2'] });
  add('htn', { id: 'mag-24', label: 'MgSO4 stop: 24 h postpartum', action: 'MgSO4 24 h postpartum stop', min: 1440, urg: 'routine', dose: 1, next: [] });
  add('htn', { id: 'pp-24bp', label: 'Postpartum: 24 h stable BP check pre-discharge', action: '24 h stable BP check pre-discharge', min: 1440, urg: 'routine', next: ['pp-72', 'pp-710'] });
  add('htn', { id: 'pp-72', label: 'Severe HDP: 72 h BP follow-up flag', action: '72 h BP follow-up flag (severe HDP)', min: 4320, urg: 'routine', next: [] });
  add('htn', { id: 'pp-710', label: 'Non-severe HDP: 7–10 day BP follow-up flag', action: '7–10 day BP follow-up flag', min: 10080, urg: 'routine', next: [] });
  // PPH
  add('pph', { id: 'txa', label: 'TXA 1 g IV → bleeding re-eval +30 min', action: 'TXA bleeding re-eval / optional dose 2', min: 30, urg: 'urgent', dose: 1, next: ['txa'], loop: 1 });
  add('pph', { id: 'carboprost', label: 'Carboprost 250 mcg IM → recheck +15 min (q15–90 min, max 8)', action: 'Carboprost recheck / redose', min: 15, urg: 'urgent', dose: 1, next: ['carboprost'], loop: 1 });
  add('pph', { id: 'methergine', label: 'Methergine 0.2 mg IM → redose +2 h (q2–4 h)', action: 'Methergine redose check', min: 120, urg: 'urgent', dose: 1, next: ['methergine'], loop: 1 });
  add('pph', { id: 'tamponade', label: 'JADA / Bakri tamponade → output/fundus check +30 min', action: 'Tamponade output/fundus check', min: 30, urg: 'urgent', next: ['jada6', 'bakri12'] });
  add('pph', { id: 'jada6', label: 'JADA removal — 6 h after placement', action: 'JADA removal check (6h post-placement)', min: 360, urg: 'routine', next: [] });
  add('pph', { id: 'bakri12', label: 'Bakri balloon → removal/recheck +12 h (12–24 h)', action: 'Bakri removal/recheck', min: 720, urg: 'routine', next: [] });
  add('pph', { id: 'labs-active', label: 'Repeat labs (CBC/fibrinogen/coags) +30 min (active PPH)', action: 'Repeat CBC/fibrinogen/coags', min: 30, urg: 'urgent', next: ['labs-post'] });
  add('pph', { id: 'labs-post', label: 'Post-stabilization Hgb +4 h (4–6 h)', action: 'Post-stabilization Hgb', min: 240, urg: 'routine', next: [] });
  // Labor
  add('labor', { id: 'miso25po', label: 'Misoprostol 25 mcg PO → recheck +2 h', action: 'Miso 25 mcg PO recheck', min: 120, urg: 'routine', dose: 1, next: ['miso25po', 'miso50po', 'miso25pv'], loop: 1 });
  add('labor', { id: 'miso50po', label: 'Misoprostol 50 mcg PO → recheck +4 h', action: 'Miso 50 mcg PO recheck', min: 240, urg: 'routine', dose: 1, next: ['miso50po', 'miso25po', 'miso25pv'], loop: 1 });
  add('labor', { id: 'miso25pv', label: 'Misoprostol 25 mcg PV → recheck +3 h (3–4 h)', action: 'Miso 25 mcg PV recheck', min: 180, urg: 'routine', dose: 1, next: ['miso25pv', 'miso25po', 'miso50po'], loop: 1 });
  add('labor', { id: 'balloon', label: 'Cook / Foley balloon → removal/recheck +12 h', action: 'Cook/Foley removal/recheck', min: 720, urg: 'routine', next: [] });
  add('labor', { id: 'arrest4', label: 'Active labor arrest (≥6 cm + ROM): +4 h (adequate ctx)', action: 'Arrest check +4 h (adequate ctx)', min: 240, urg: 'routine', next: [] });
  add('labor', { id: 'arrest6', label: 'Active labor arrest (≥6 cm + ROM): +6 h (inadequate ctx)', action: 'Arrest check +6 h (inadequate ctx)', min: 360, urg: 'routine', next: [] });
  add('labor', { id: 'ss-n3', label: 'Second stage nullip, no epidural: +3 h', action: 'Second stage check (nullip, no epidural)', min: 180, urg: 'routine', next: [] });
  add('labor', { id: 'ss-n4', label: 'Second stage nullip, epidural: +4 h', action: 'Second stage check (nullip, epidural)', min: 240, urg: 'routine', next: [] });
  add('labor', { id: 'ss-m2', label: 'Second stage multip, no epidural: +2 h', action: 'Second stage check (multip, no epidural)', min: 120, urg: 'routine', next: [] });
  add('labor', { id: 'ss-m3', label: 'Second stage multip, epidural: +3 h', action: 'Second stage check (multip, epidural)', min: 180, urg: 'routine', next: [] });
  add('labor', { id: 'rom18', label: 'ROM duration: +18 h (IAI risk / GBS-unknown abx)', action: 'ROM 18 h check', min: 1080, urg: 'routine', next: [] });
  add('labor', { id: 'cat2', label: 'Cat II FHR resuscitation → tracing re-eval +20 min (15–30)', action: 'Cat II FHR tracing re-eval', min: 20, urg: 'urgent', next: ['cat2'], loop: 1 });
  // VTE
  add('vte', { id: 'lmwh1', label: 'UFH drip stopped → LMWH dose 1 within +1 h', action: 'LMWH dose 1 (within 1 h of UFH stop)', min: 60, urg: 'urgent', next: ['lmwh2'] });
  add('vte', { id: 'lmwh2', label: 'LMWH dose 2: +12 h after dose 1', action: 'LMWH dose 2 (+12 h)', min: 720, urg: 'routine', next: [] });
  add('vte', { id: 'nx-place12', label: 'Post-neuraxial LMWH: +12 h after placement (prophylactic)', action: 'LMWH after neuraxial placement', min: 720, urg: 'routine', next: [] });
  add('vte', { id: 'nx-remove4', label: 'Post-neuraxial LMWH: +4 h after catheter removal (prophylactic)', action: 'LMWH after catheter removal', min: 240, urg: 'routine', next: [] });
  add('vte', { id: 'nx-tx24', label: 'Post-neuraxial LMWH: +24 h (therapeutic)', action: 'Therapeutic LMWH post-neuraxial', min: 1440, urg: 'routine', next: [] });
  add('vte', { id: 'aptt6', label: 'UFH drip aPTT: +6 h after start or rate change', action: 'UFH aPTT check', min: 360, urg: 'routine', next: [] });
  // Infection / antepartum
  add('inf', { id: 'sepsis1', label: 'Sepsis 1-h bundle: +1 h (cultures, abx, lactate, fluids)', action: 'Sepsis 1-h bundle check', min: 60, urg: 'urgent', next: ['lactate2'] });
  add('inf', { id: 'lactate2', label: 'Repeat lactate: +2 h (2–4 h)', action: 'Repeat lactate', min: 120, urg: 'urgent', next: [] });
  add('inf', { id: 'gbs4', label: 'GBS IV prophylaxis: +4 h redose / adequate-prophylaxis milestone', action: 'GBS abx redose / 4 h milestone', min: 240, urg: 'routine', next: ['gbs4'], loop: 1 });
  add('inf', { id: 'pprom-amp', label: 'PPROM latency: amp q6 h × 48 h', action: 'PPROM amp redose (q6 h)', min: 360, urg: 'routine', dose: 1, next: ['pprom-amp', 'pprom-amox'], repeat: 8 });
  add('inf', { id: 'pprom-amox', label: 'PPROM latency: amox q8 h × 5 d (7 d stop)', action: 'PPROM amox redose (q8 h)', min: 480, urg: 'routine', dose: 1, next: ['pprom-amox'], repeat: 15 });
  add('inf', { id: 'beta2', label: 'Betamethasone dose 2: +24 h', action: 'Betamethasone dose 2', min: 1440, urg: 'routine', dose: 1, next: [] });
  add('inf', { id: 'npo', label: 'Scheduled CS: midnight NPO', action: 'Midnight NPO', at: '00:00', urg: 'routine', next: [] });
  add('inf', { id: 'am-us', label: 'AM bedside presentation US (07:00)', action: 'AM bedside presentation US', at: '07:00', urg: 'routine', next: [] });

  add('obed', { id: 'obed-eval30', label: 'Evaluate new OBED pt — 30 min', action: 'Evaluate new OBED pt', min: 30, urg: 'routine', next: [] });
  add('obed', { id: 'obed-labs30', label: 'Check labs — 30 min', action: 'Check labs', min: 30, urg: 'routine', next: [] });
  add('obed', { id: 'obed-labs60', label: 'Check labs — 60 min', action: 'Check labs', min: 60, urg: 'routine', next: [] });
  add('obed', { id: 'obed-cvx1', label: 'Recheck Cvx — 1 hr', action: 'Recheck Cvx', min: 60, urg: 'routine', next: [] });
  add('obed', { id: 'obed-cvx2', label: 'Recheck Cvx — 2 hr', action: 'Recheck Cvx', min: 120, urg: 'routine', next: [] });

  // Quick clinical clocks (31 Dec 2026): high-value timer presets. Pure timer mechanics; no protocol text.
  add('quick', { id: 'q-bp20', label: 'Severe-BP Recheck — 20 min', action: 'Severe-BP recheck', min: 20, urg: 'urgent', next: [] });
  add('quick', { id: 'q-gbs4', label: 'GBS Abx Redose — 4 h (PCN / Amp)', action: 'GBS abx redose (4 h, PCN/Amp)', min: 240, urg: 'routine', next: ['q-gbs4'], loop: 1 });
  add('quick', { id: 'q-gbs8', label: 'GBS Abx Redose — 8 h (Ancef)', action: 'GBS abx redose (8 h, Ancef)', min: 480, urg: 'routine', next: ['q-gbs8'], loop: 1 });
  add('quick', { id: 'q-mag24', label: 'PP MgSO4 24 h Stop — 24 h from delivery', action: 'PP MgSO4 24 h stop', min: 1440, urg: 'routine', dose: 1, next: [] });
  add('quick', { id: 'q-exam2', label: 'Active-Labor / SROM Exam — 2 h', action: 'Active-labor / SROM exam check (2 h)', min: 120, urg: 'routine', next: ['q-exam2', 'q-exam4'], loop: 1 });
  add('quick', { id: 'q-exam4', label: 'Active-Labor / SROM Exam — 4 h', action: 'Active-labor / SROM exam check (4 h)', min: 240, urg: 'routine', next: ['q-exam4', 'q-exam2'], loop: 1 });
  add('quick', { id: 'q-pph15', label: 'PPH / Fundal / QBL Recheck — 15 min', action: 'PPH / fundal / QBL recheck (15 min)', min: 15, urg: 'urgent', next: ['q-pph15', 'q-pph30'], loop: 1 });
  add('quick', { id: 'q-pph30', label: 'PPH / Fundal / QBL Recheck — 30 min', action: 'PPH / fundal / QBL recheck (30 min)', min: 30, urg: 'urgent', next: ['q-pph30', 'q-pph15'], loop: 1 });
  add('quick', { id: 'q-oxyna6', label: 'Conc. Oxytocin Na+ Check — 6 h', action: 'Conc. oxytocin Na+ check (6 h)', min: 360, urg: 'routine', next: ['q-oxyna6'], loop: 1 });
  add('quick', { id: 'q-oxyrest12', label: 'Conc. Oxytocin Rest Pause — 12 h', action: 'Conc. oxytocin rest pause (12 h)', min: 720, urg: 'routine', next: [] });

  const PACKS = [
    { id: 'quick', title: 'Quick Clinical Clocks', cards: 'tap to start · tap a running clock to edit', urg: 'routine', ids: ['q-bp20', 'q-gbs4', 'q-gbs8', 'q-mag24', 'q-exam2', 'q-exam4', 'q-pph15', 'q-pph30', 'q-oxyna6', 'q-oxyrest12'] },
    { id: 'htn', title: 'Severe HTN / Preeclampsia', cards: 'ANT-04', urg: 'urgent', ids: ['htn-confirm', 'lab1', 'hyd1', 'nif1', 'bp-curve', 'mag-load', 'mag-q1', 'mag-q2', 'mag-24', 'pp-24bp', 'pp-72', 'pp-710'] },
    { id: 'pph', title: 'Postpartum Hemorrhage', cards: 'PP-01', urg: 'urgent', ids: ['txa', 'carboprost', 'methergine', 'tamponade', 'jada6', 'bakri12', 'labs-active', 'labs-post'] },
    { id: 'labor', title: 'Labor, Ripening & NTSV', cards: 'LND-02 / LND-03', urg: 'routine', ids: ['miso25po', 'miso50po', 'miso25pv', 'balloon', 'arrest4', 'arrest6', 'ss-n3', 'ss-n4', 'ss-m2', 'ss-m3', 'rom18', 'cat2'] },
    { id: 'vte', title: 'Anticoagulation / VTE', cards: 'SYS-02', urg: 'routine', ids: ['lmwh1', 'nx-place12', 'nx-remove4', 'nx-tx24', 'aptt6'] },
    { id: 'obed', title: 'OBED / Triage', cards: 'ED-to-OB pathway / OBED triage cards', urg: 'routine', ids: ['obed-eval30', 'obed-labs30', 'obed-labs60', 'obed-cvx1', 'obed-cvx2'] },
    { id: 'inf', title: 'Antibiotics, Sepsis & Antepartum', cards: 'SYS-01 / LND-04 / LND-05 / ANT-01 / ANT-06', urg: 'routine', ids: ['sepsis1', 'gbs4', 'pprom-amp', 'beta2', 'npo', 'am-us'] }
  ];
  const OBED_ALSO = { 'LND-02': 1, 'FD-LND-02': 1, 'ANT-02': 1, 'FD-ANT-02': 1, 'ANT-04': 1 };
  // Card id -> [pack, inline triggers: [regex on the list item / paragraph text, preset id]]
  const CARD_MAP = {
    'ANT-04': ['htn', [[/recheck within 15 min/i, 'htn-confirm'], [/labetalol/i, 'lab1'], [/hydralazine/i, 'hyd1'], [/nifedipine/i, 'nif1'], [/magnesium/i, 'mag-load'], [/72 hours/i, 'pp-72']]],
    'FD-ANT-04': ['htn', [[/15/, 'htn-confirm']]],
    'ANT-11': ['htn', [[/magnesium/i, 'mag-load']]],
    'PP-01': ['pph', [[/TXA/i, 'txa'], [/JADA|Bakri/i, 'tamponade'], [/Bakri balloon \(alternative\)|Leave typically 12/i, 'jada6'], [/labs/i, 'labs-active']]],
    'FD-PP-01': ['pph', []],
    'LND-02': ['labor', [[/Oxytocin running, and no cervical change/i, 'arrest4'], [/Second stage/i, 'ss-n3']]],
    'LND-03': ['labor', [[/^Misoprostol/i, 'miso25po'], [/Foley|balloon/i, 'balloon']]],
    'FD-LND-02': ['labor', []],
    'LND-01': ['labor', [[/Category II|Cat II/i, 'cat2']]],
    'FD-LND-01': ['labor', [[/./, 'cat2']]],
    'SYS-02': ['vte', [[/LMWH|enoxaparin/i, 'lmwh1'], [/UFH|heparin/i, 'aptt6']]],
    'SYS-02-EXP': ['vte', []],
    'FD-SYS-02': ['vte', []],
    'SYS-01': ['inf', [[/Sepsis/i, 'sepsis1']]],
    'SYS-03': ['inf', [[/./, 'sepsis1']]],
    'FD-SYS-03': ['inf', [[/./, 'sepsis1']]],
    'LND-04': ['inf', []],
    'LND-05': ['inf', [[/q4h|q4 h|every 4/i, 'gbs4'], [/./, 'gbs4']]],
    'ANT-01': ['inf', [[/latency|amp/i, 'pprom-amp'], [/./, 'pprom-amp']]],
    'ANT-06': ['inf', [[/betamethasone|24 ?h/i, 'beta2'], [/./, 'beta2']]],
    'FD-ED-OB': ['obed', []],
    'ANT-TRAUMA': ['obed', []], 'FD-ANT-TRAUMA': ['obed', []],
    'ANT-STI': ['obed', []], 'FD-ANT-STI': ['obed', []],
    'ANT-UTI': ['obed', []], 'FD-ANT-UTI': ['obed', []],
    'ANT-SUD': ['obed', []], 'FD-ANT-SUD': ['obed', []],
    'ANT-VP': ['obed', []],
    'FORMULARY': ['all', [[/Labetalol IV/i, 'lab1'], [/Methylergonovine/i, 'methergine'], [/Carboprost/i, 'carboprost'], [/TXA/i, 'txa'], [/Magnesium sulfate/i, 'mag-load'], [/GBS, no allergy/i, 'gbs4'], [/ACS:/i, 'beta2'], [/Latency/i, 'pprom-amp']]]
  };

  // ---------------- storage ----------------
  function blank() { return { v: 1, clocks: [], sound: false }; }
  function load() {
    try {
      const raw = localStorage.getItem(KEY); if (!raw) return blank();
      const d = JSON.parse(raw); if (!d || !Array.isArray(d.clocks)) return blank();
      return d;
    } catch (e) { return blank(); }
  }
  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage unavailable */ }
    emit();
    try { document.dispatchEvent(new CustomEvent('obhg-clocks-changed')); } catch (e) {}
  }
  const listeners = [];
  function emit() { listeners.forEach(f => { try { f(); } catch (e) {} }); }
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------------- privacy ----------------
  function cleanInitials(v) { return PG ? PG.cleanInitials(v) : String(v || '').replace(/[\s.]/g, '').toUpperCase(); }
  function initialsOk(v) { return PG ? PG.initialsOk(v) : /^[A-Z]{2,4}\d{0,2}$/.test(cleanInitials(v)); }
  /* Room: 1-8 chars, letters/digits/space/hyphen, must contain a digit, no scrub hits. */
  const dispRoom = r => ({ TR1: 'Tr 1', TR2: 'Tr 2' })[String(r || '').toUpperCase()] || r;
  /* L&D triage rooms: "Tr 1", "TR1", "triage 1" -> stored/shown as "Tr 1". */
  function triageRoom(v) { const m = /^\s*(?:tr|triage)\s*[-#]?\s*([12])\s*$/i.exec(String(v || '').replace(/^\s*(?:rm|room)\.?\s*/i, '')); return m ? 'Tr ' + m[1] : ''; }
  function cleanRoom(v) {
    const tr = triageRoom(v); if (tr) return { ok: true, value: tr };
    let s = String(v || '').replace(/^\s*(rm|room)\.?\s*/i, '').trim();
    if (!s) return { ok: false, msg: 'Enter a room (e.g. 238 or 330).' };
    if (PG) { const r = PG.scrub(s); if (r.changed) return { ok: false, msg: 'Room looks like an identifier. Use the room number only.' }; }
    if (!/^[A-Za-z0-9 \-]{1,8}$/.test(s) || !/\d/.test(s)) return { ok: false, msg: 'Room: room number only (e.g. 238, 2S 220).' };
    return { ok: true, value: s.toUpperCase() };
  }
  function cleanAction(v) {
    let s = String(v || '').trim().slice(0, 80);
    let removed = [];
    if (PG && s) { const r = PG.scrub(s); if (r.changed) { s = r.text; removed = r.removed; } }
    return { value: s, removed: removed };
  }
  function validatePatient(initials, room) {
    const ini = cleanInitials(initials);
    if (!initialsOk(ini)) return { ok: false, msg: 'Initials only (2–4 letters, e.g. JS). No names, MRNs, or DOBs.' };
    const rm = cleanRoom(room); if (!rm.ok) return rm;
    return { ok: true, initials: ini, room: rm.value };
  }

  // ---------------- time helpers ----------------
  const pad = n => String(n).padStart(2, '0');
  function hhmm(ms) { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function nextAt(hm, from) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hm || ''); if (!m) return null;
    const d = new Date(from); d.setSeconds(0, 0); d.setHours(+m[1], +m[2], 0, 0);
    if (d.getTime() <= from) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  /* "Done (custom time)": the most recent occurrence of HH:MM at or before now. */
  function pastAt(hm, now) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hm || ''); if (!m) return null;
    const d = new Date(now); d.setSeconds(0, 0); d.setHours(+m[1], +m[2], 0, 0);
    if (d.getTime() > now + MIN) d.setDate(d.getDate() - 1);
    return d.getTime();
  }
  function stateOf(c, now) { const left = c.dueAt - now; return left <= 0 ? 'over' : (left <= AMBER_MS ? 'soon' : 'ok'); }
  function countdown(c, now) {
    const diff = c.dueAt - now, a = Math.abs(diff), mins = Math.floor(a / MIN);
    const txt = mins >= 60 ? Math.floor(mins / 60) + 'h ' + pad(mins % 60) + 'm' : mins + 'm';
    return diff <= 0 ? (mins < 1 ? 'DUE now' : 'OVERDUE ' + txt) : 'in ' + (mins < 1 ? '<1m' : txt);
  }
  const who = c => c.initials + ' (' + c.room + ')';
  function line(c) { return hhmm(c.dueAt) + ' · ' + who(c) + ' · ' + c.action; }

  // ---------------- clock operations ----------------
  function active(d) { d = d || load(); return d.clocks.filter(c => c.status === 'active').sort((a, b) => a.dueAt - b.dueAt); }
  function find(d, id) { return d.clocks.find(c => c.id === id); }
  function makeClock(st, pt, base, opts) {
    opts = opts || {};
    const due = st.at ? nextAt(st.at, base) : base + st.min * MIN;
    return {
      id: uid(), preset: st.id, pack: st.pack, action: st.action, urg: st.urg, dose: !!st.dose,
      initials: pt.initials, room: pt.room, roomKey: pt.roomKey || '', offBoard: !pt.roomKey,
      baseAt: base, dueAt: due, createdAt: Date.now(), status: 'active',
      n: opts.n || 1, curve: opts.curve || null, chainOf: opts.chainOf || ''
    };
  }
  function startPreset(presetId, pt, opts) {
    opts = opts || {};
    const st = P[presetId]; if (!st) return null;
    const v = validatePatient(pt.initials, pt.room); if (!v.ok) return { error: v.msg };
    const d = load();
    const c = makeClock(st, Object.assign({}, pt, v), opts.base || Date.now(), { curve: st.curve ? { phase: 0, left: st.curve[0][1] } : null });
    if (opts.dueAt) c.dueAt = opts.dueAt;
    d.clocks.push(c); prune(d); save(d); return c;
  }
  function startCustom(pt, o) {
    const v = validatePatient(pt.initials, pt.room); if (!v.ok) return { error: v.msg };
    const a = cleanAction(o.action); if (!a.value) return { error: 'Enter a short action (e.g. BP recheck).' };
    if (a.removed.length) return { error: 'Removed ' + a.removed.join(', ') + ' from the action. Use initials + room only; no names, MRNs, DOBs or dates.' };
    const now = Date.now();
    let due;
    if (o.at) { due = nextAt(o.at, now); if (due == null) return { error: 'Enter a time as HH:MM.' }; }
    else due = now + Math.max(1, +o.min || 15) * MIN;
    const d = load();
    const c = { id: uid(), preset: 'custom', pack: 'custom', action: a.value, urg: o.urg === 'urgent' ? 'urgent' : 'routine', dose: /\d\s*(mg|mcg|g|units?|u)\b/i.test(a.value),
      initials: v.initials, room: v.room, roomKey: pt.roomKey || '', offBoard: !pt.roomKey, baseAt: now, dueAt: due, createdAt: now, status: 'active', n: 1, curve: null, chainOf: '' };
    d.clocks.push(c); prune(d); save(d);
    return { clock: c, removed: a.removed };
  }
  function prune(d) {
    const cut = Date.now() - 2 * DAY;
    d.clocks = d.clocks.filter(c => c.status === 'active' || (c.closedAt || c.createdAt) > cut);
  }
  function close(id, status, at) {
    const d = load(); const c = find(d, id); if (!c) return null;
    c.status = status; c.closedAt = Date.now(); c.doneAt = at || Date.now(); save(d); return c;
  }
  function snooze(id, min) {
    const d = load(); const c = find(d, id); if (!c) return;
    c.dueAt = Math.max(c.dueAt, Date.now()) + min * MIN; c.snoozed = (c.snoozed || 0) + 1; c.chimed = false; save(d);
  }
  // ---------------- edit running clocks (tap-to-edit) ----------------
  /* Occurrence of HH:MM on the day before, the same day, or the day after the anchor; the closest one wins.
   * Keeps midnight rollover right: anchor 00:10 with "23:40" -> 23:40 the previous day. */
  function nearestOccurrence(hm, anchor) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || '')); if (!m) return null;
    const h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) return null;
    let best = null;
    for (const off of [-1, 0, 1]) {
      const d = new Date(anchor); d.setSeconds(0, 0); d.setDate(d.getDate() + off); d.setHours(h, mi, 0, 0);
      const t = d.getTime();
      if (best == null || Math.abs(t - anchor) < Math.abs(best - anchor)) best = t;
    }
    return best;
  }
  /* Clock length: the stored start -> due span (keeps snoozes / earlier edits); preset length as fallback. */
  function durationOf(c) {
    const span = c.dueAt - c.baseAt;
    if (span > 0) return span;
    const st = P[c.preset];
    return st && st.min ? st.min * MIN : 0;
  }
  function editStart(id, hm) {
    const d = load(); const c = find(d, id); if (!c || c.status !== 'active') return null;
    const t = nearestOccurrence(hm, c.baseAt); if (t == null) return null;
    const dur = durationOf(c);
    c.baseAt = t; c.dueAt = t + dur; c.chimed = c.dueAt <= Date.now(); c.editedAt = Date.now();
    save(d); return c;
  }
  function editDue(id, hm) {
    const d = load(); const c = find(d, id); if (!c || c.status !== 'active') return null;
    const t = nearestOccurrence(hm, c.dueAt); if (t == null) return null;
    c.dueAt = t; c.chimed = c.dueAt <= Date.now(); c.editedAt = Date.now();
    save(d); return c;
  }
  /* Nudge moves start and due together, so the clock length is unchanged. */
  function nudgeClock(id, min) {
    const d = load(); const c = find(d, id); if (!c || c.status !== 'active') return null;
    const delta = (+min || 0) * MIN;
    c.baseAt += delta; c.dueAt += delta; c.chimed = c.dueAt <= Date.now(); c.editedAt = Date.now();
    save(d); return c;
  }
  function removeClock(id) { return close(id, 'cancelled'); }

  /* Next steps available after a clock is done. Returns [] when nothing chains. */
  function nextOptions(c) {
    const st = P[c.preset]; if (!st) return [];
    if (st.curve && c.curve) {
      const cv = st.curve; let phase = c.curve.phase, left = c.curve.left - 1;
      if (left <= 0) { phase++; if (phase >= cv.length) return []; left = cv[phase][1]; }
      return [{ curveNext: { phase: phase, left: left }, label: 'Next BP curve check: q' + cv[phase][0] + ' min', min: cv[phase][0] }];
    }
    if (st.repeat && c.n >= st.repeat) {
      const nx = (st.next || []).filter(x => x !== st.id).map(x => P[x]);
      return nx.map(s => ({ id: s.id, label: s.label }));
    }
    return (st.next || []).map(x => P[x]).filter(Boolean).map(s => ({ id: s.id, label: s.label }));
  }
  function chain(fromId, opt, doneAt) {
    const d = load(); const from = find(d, fromId); if (!from) return null;
    const pt = { initials: from.initials, room: from.room, roomKey: from.roomKey };
    let c;
    if (opt.curveNext) {
      const cv = P[from.preset].curve, m = cv[opt.curveNext.phase][0];
      c = makeClock(P[from.preset], pt, doneAt, { curve: opt.curveNext, chainOf: from.id });
      c.dueAt = doneAt + m * MIN; c.action = 'BP curve q' + m + ' min';
    } else {
      const st = P[opt.id]; if (!st) return null;
      const n = (st.id === from.preset) ? (from.n || 1) + 1 : 1;
      c = makeClock(st, pt, doneAt, { n: n, chainOf: from.id, curve: st.curve ? { phase: 0, left: st.curve[0][1] } : null });
      if (st.repeat) c.action = st.action + ' (' + n + '/' + st.repeat + ')';
    }
    d.clocks.push(c); save(d); return c;
  }

  // ---------------- board patients ----------------
  function boardUnit() {
    const q = new URLSearchParams(location.search); const u = String(q.get('unit') || q.get('site') || '').toLowerCase();
    if (/^(unit|demo|large)$/.test(u)) return u;
    try { const s = localStorage.getItem(self.OBSites ? self.OBSites.ns('obonc.board.unit.v1') : 'obonc.board.unit.v1'); if (/^[a-z]+$/.test(s || '')) return s; } catch (e) {}
    return 'unit';
  }
  function idbGet(key) {
    return new Promise(resolve => {
      try {
        const req = indexedDB.open('obhg-ld-board', 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('boards')) req.result.createObjectStore('boards'); };
        req.onerror = () => resolve(null);
        req.onsuccess = () => { const db = req.result; try { const tx = db.transaction('boards', 'readonly'); const r = tx.objectStore('boards').get(key); tx.oncomplete = () => { db.close(); resolve(r.result || null); }; tx.onerror = () => { db.close(); resolve(null); }; } catch (e) { db.close(); resolve(null); } };
      } catch (e) { resolve(null); }
    });
  }
  function layoutRooms() {
    // Map roomKey -> label, from the board layout if saved, else the rendered tiles.
    const map = {};
    document.querySelectorAll('article.card[data-room]').forEach(a => { const k = a.getAttribute('data-room'); const r = a.querySelector('.room'); map[k] = r ? r.textContent.trim() : k.split(':').pop(); });
    return map;
  }
  async function boardPatients() {
    const u = boardUnit();
    const key = self.OBSites ? self.OBSites.ns('ldb.v2.' + u) : 'ldb.v2.' + u;
    let st = await idbGet(key);
    if (!st) { try { st = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { st = null; } }
    const labels = layoutRooms();
    const out = [];
    if (st && !st.example || st) {
      for (const [k, p] of Object.entries((st && st.patients) || {})) {
        if (!p || !p.initials) continue;
        out.push({ roomKey: k, initials: cleanInitials(p.initials), room: labels[k] || dispRoom(k.split(':').pop()) });
      }
      ((st && st.unassigned) || []).forEach(p => { if (p && p.initials) out.push({ roomKey: '', initials: cleanInitials(p.initials), room: '', unassigned: true }); });
    }
    out.sort((a, b) => String(a.room).localeCompare(String(b.room), undefined, { numeric: true }));
    return out;
  }

  /* Consult key "consult:ED 14" -> room label "ED 14" (fits the room rule: <= 8 chars, has a digit). */
  function consultRoom(k) {
    const lab = String(k || '').replace(/^consult:/, '').trim();
    const r = cleanRoom(lab); return r.ok ? r.value : '';
  }
  /* If a typed room is an L&D triage room on the board, link the clock to that room tile. */
  function triageKeyFor(room) { const t = triageRooms([]); const hit = t.find(x => x.room === room); return hit ? hit.roomKey : ''; }
  /* L&D triage rooms (Tr 1 / Tr 2) on the board layout, occupied or empty, for the clock patient picker. */
  function triageRooms(pts) {
    const u = boardUnit();
    const lk = self.OBSites ? self.OBSites.ns('ldb.layout.v1.' + u) : 'ldb.layout.v1.' + u;
    let rooms = null;
    try { const l = JSON.parse(localStorage.getItem(lk) || 'null'); if (l && Array.isArray(l.units)) { const ld = l.units.find(x => x.id === 'ld') || l.units.find(x => x.kind === 'ld'); if (ld) rooms = (ld.rooms || []).map(String); } } catch (e) {}
    if (!rooms && u === 'unit') rooms = ['TR1', 'TR2'];
    if (!rooms) return [];
    return ['TR1', 'TR2'].filter(r => rooms.indexOf(r) >= 0).map(r => {
      const k = 'ld:' + r; const occ = (pts || []).find(p => p.roomKey === k);
      return { roomKey: k, room: dispRoom(r), initials: occ ? occ.initials : '', i: occ ? pts.indexOf(occ) : -1 };
    });
  }

  // ---------------- export ----------------
  function copyText() {
    const now = Date.now();
    return active().map(c => {
      const tier = ' (' + c.urg + ')';
      return (stateOf(c, now) === 'over' ? 'OVERDUE (' + hhmm(c.dueAt) + ')' : hhmm(c.dueAt)) + ' - ' + who(c) + ' - ' + c.action + tier;
    }).join('\n');
  }
  const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const icsDate = ms => { const d = new Date(ms); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z'; };
  function icsFor(c) {
    // Zero PHI: room + action only in the title; initials are left out of the calendar on purpose.
    const title = 'Rm ' + c.room + ' · ' + c.action;
    const desc = 'OB OnCall clinical clock (' + c.urg + '). Initials ' + c.initials + '. Not the medical record.' + (c.dose ? ' ' + DOSE_NOTE : '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OB OnCall//Clinical Clocks//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', 'UID:' + c.id + '@ob-oncall-clocks', 'DTSTAMP:' + icsDate(Date.now()), 'DTSTART:' + icsDate(c.dueAt), 'DTEND:' + icsDate(c.dueAt + 5 * MIN),
      'SUMMARY:' + icsEsc(title), 'DESCRIPTION:' + icsEsc(desc),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), 'TRIGGER:-PT5M', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }
  function downloadIcs(c) {
    const blob = new Blob([icsFor(c)], { type: 'text/calendar;charset=utf-8' });
    const file = new File([blob], 'ob-oncall-clock-rm' + c.room.replace(/\W/g, '') + '-' + hhmm(c.dueAt).replace(':', '') + '.ics', { type: 'text/calendar' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad/.test(navigator.userAgent)) {
        navigator.share({ files: [file] }).catch(() => {}); return;
      }
    } catch (e) {}
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  async function copyClocks(btn) {
    const t = copyText() || 'No active clocks.';
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {}
    if (!ok) { const ta = document.createElement('textarea'); ta.value = t; ta.className = 'clk-offscreen'; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); }
    toast(ok ? 'Clocks copied' : 'Copy failed');
  }

  // ---------------- sound ----------------
  let audioCtx = null;
  function unlockAudio() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {} }
  function chime() {
    try {
      unlockAudio(); if (!audioCtx) return;
      const t0 = audioCtx.currentTime;
      [[880, 0], [1174.7, 0.18]].forEach(([f, dt]) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.12, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.6);
        o.connect(g); g.connect(audioCtx.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.65);
      });
    } catch (e) {}
  }

  // ---------------- UI helpers ----------------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  let toastEl = null, toastT = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'clk-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }
  let mask = null;
  function sheet(html, cls) {
    closeSheet();
    mask = document.createElement('div'); mask.className = 'clk-mask'; mask.id = 'clkMask';
    mask.innerHTML = '<div class="clk-sheet ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    mask.addEventListener('click', e => { if (e.target === mask) closeSheet(); });
    document.body.appendChild(mask);
    document.body.classList.add('clk-open');
    return mask.querySelector('.clk-sheet');
  }
  function closeSheet() { if (mask) { mask.remove(); mask = null; document.body.classList.remove('clk-open'); } }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  const tier = c => '<span class="clk-tier clk-' + c.urg + '">' + (c.urg === 'urgent' ? 'URGENT' : 'ROUTINE') + '</span>';
  const closeBtn = '<button type="button" class="clk-x" data-clk="close" aria-label="Close">✕</button>';

  // ---------------- drawer (all clocks) ----------------
  function clockRow(c, now) {
    const s = stateOf(c, now);
    return '<button type="button" class="clk-row clk-s-' + s + '" data-clk="open" data-id="' + c.id + '">' +
      '<span class="clk-time">' + hhmm(c.dueAt) + '</span><span class="clk-main"><span class="clk-who">' + esc(who(c)) + (c.offBoard && !c.roomKey ? ' <span class="clk-off">off-board</span>' : '') + '</span><span class="clk-act">' + esc(c.action) + '</span></span>' +
      '<span class="clk-side">' + tier(c) + '<span class="clk-cd">' + esc(countdown(c, now)) + '</span></span></button>';
  }
  function openDrawer() {
    const now = Date.now(); const list = active(); const d = load();
    const s = sheet('<div class="clk-head"><h2>⏱ Clinical Clocks</h2>' + closeBtn + '</div>' +
      '<div class="clk-tools"><button type="button" class="clk-btn clk-primary" data-clk="new">+ Clock</button><button type="button" class="clk-btn" data-clk="copy">Copy Clocks</button>' +
      '<button type="button" class="clk-btn" data-clk="sound" aria-pressed="' + !!d.sound + '">' + (d.sound ? '🔔 Chime on' : '🔕 Chime off') + '</button></div>' +
      '<div class="clk-list" id="clkDrawerList">' + (list.length ? list.map(c => clockRow(c, now)).join('') : '<p class="clk-empty">No active clocks. Start one here, from a card’s ⏱ Start Clock pill, or from a Unit board room.</p>') + '</div>' +
      '<p class="clk-priv">Initials + room only. Stored on this device only; cleared clocks drop off after 48 h. Reminders show while the app is open; use “Add to iPhone Alert” for a lock-screen buzz.</p>', 'clk-drawer');
    void s;
  }

  // ---------------- new clock picker ----------------
  let draft = null; // { pt: {initials, room, roomKey}, pack, preset }
  async function openNew(opts) {
    opts = opts || {};
    draft = { pt: opts.pt || null, pack: opts.pack || '', preset: opts.preset || '' };
    const pts = await boardPatients();
    draft.pts = pts;
    renderNew();
  }
  function patientPickerHtml() {
    const pts = draft.pts || [];
    const sel = draft.pt;
    let h = '<div class="clk-sec"><div class="clk-lab">Patient</div><div class="clk-pts">';
    pts.forEach((p, i) => {
      const on = sel && sel.initials === p.initials && (sel.roomKey ? sel.roomKey === p.roomKey : (!p.roomKey && sel.room === p.room));
      h += '<button type="button" class="clk-pt" data-clk="pick" data-i="' + i + '" aria-pressed="' + !!on + '">' + esc(p.initials) + ' <small>' + (p.room ? '(' + esc(p.room) + ')' : '(no room)') + '</small></button>';
    });
    h += '</div>' + (pts.length ? '' : '<p class="clk-hint">No Unit board patients found. Enter an off-board patient below.</p>');
    const trs = triageRooms(pts);
    if (trs.length) {
      h += '<div class="clk-lab clk-tr-lab">L&amp;D triage rooms</div><div class="clk-pts clk-trs">' + trs.map(t => {
        const on = sel && sel.roomKey === t.roomKey;
        return '<button type="button" class="clk-pt clk-tr" data-clk="tr" data-key="' + t.roomKey + '" data-i="' + t.i + '" aria-pressed="' + !!on + '">' + esc(t.room) + (t.initials ? ' <small>(' + esc(t.initials) + ')</small>' : ' <small>(empty)</small>') + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="clk-off-row"><span class="clk-lab">Off-board</span>' +
      '<input id="clkIni" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Initials" aria-label="Off-board initials" value="' + (sel && !sel.roomKey && !pts.some(p => p.initials === sel.initials && p.room === sel.room) ? esc(sel.initials) : '') + '">' +
      '<input id="clkRoom" maxlength="8" autocomplete="off" placeholder="Room" aria-label="Off-board room" value="' + (sel && !sel.roomKey && !pts.some(p => p.initials === sel.initials && p.room === sel.room) ? esc(sel.room) : '') + '">' +
      '<button type="button" class="clk-btn" data-clk="offboard">Use</button></div>' +
      '<p class="clk-hint">Initials only. No names, MRNs, or DOBs.</p><p class="clk-err" id="clkErr" hidden></p>';
    if (sel) h += '<p class="clk-chosen">For <b>' + esc(sel.initials) + ' (' + esc(sel.room || '—') + ')</b>' + (sel.roomKey ? '' : ' · off-board') + '</p>';
    return h + '</div>';
  }
  function presetHtml() {
    let h = '<div class="clk-sec"><div class="clk-lab">Clock</div>';
    PACKS.forEach(pk => {
      const open = draft.pack === pk.id || draft.pack === 'all' || (pk.id === 'quick' && !draft.pack);
      h += '<details class="clk-pack"' + (open ? ' open' : '') + '><summary>' + esc(pk.title) + ' <small>' + esc(pk.cards) + '</small></summary><div class="clk-presets">';
      pk.ids.forEach(id => { const s = P[id]; h += '<button type="button" class="clk-preset" data-clk="preset" data-id="' + id + '"><span>' + esc(s.label) + '</span><span class="clk-tier clk-' + s.urg + '">' + s.urg.toUpperCase() + '</span></button>'; });
      h += '</div></details>';
    });
    h += '<details class="clk-pack"' + (draft.pack === 'custom' ? ' open' : '') + '><summary>Custom Quick Clock</summary><div class="clk-custom">' +
      '<input id="clkAction" maxlength="80" autocomplete="off" placeholder="Short label, e.g. Repeat labs" aria-label="Custom clock label">' +
      '<div class="clk-quick">' + [15, 30, 60, 120, 240, 360, 720, 1440].map(m => '<button type="button" class="clk-q" data-clk="quick" data-min="' + m + '" aria-pressed="false">' + (m < 60 ? m + 'm' : (m / 60) + 'h') + '</button>').join('') +
      '<label class="clk-at">at <input type="time" id="clkAt" aria-label="Exact time"></label></div>' +
      '<div class="clk-cust-len"><span class="clk-lab">or custom length</span>' +
      '<label><input type="number" id="clkCustH" min="0" max="72" step="1" inputmode="numeric" placeholder="0" aria-label="Custom hours"> h</label>' +
      '<label><input type="number" id="clkCustM" min="0" max="59" step="1" inputmode="numeric" placeholder="0" aria-label="Custom minutes"> min</label></div>' +
      '<div class="clk-urg"><label><input type="radio" name="clkUrg" value="routine" checked> Routine</label><label><input type="radio" name="clkUrg" value="urgent"> Urgent</label></div>' +
      '<button type="button" class="clk-btn clk-primary" data-clk="startcustom">Start custom clock</button></div></details>';
    h += '</div>';
    return h;
  }
  function renderNew() {
    const s = sheet('<div class="clk-head"><h2>Start a clock</h2>' + closeBtn + '</div>' + patientPickerHtml() + presetHtml() +
      '<p class="clk-dose">' + DOSE_NOTE + '</p>');
    if (draft.preset) {
      const b = s.querySelector('[data-clk="preset"][data-id="' + draft.preset + '"]'); if (b) { b.classList.add('clk-suggest'); b.scrollIntoView({ block: 'center' }); }
    }
  }
  function rerenderNew() {
    const open = [...document.querySelectorAll('.clk-pack')].map(d => d.open);
    const q = document.querySelector('.clk-q[aria-pressed="true"]'); const qm = q ? q.getAttribute('data-min') : '';
    const at = (document.getElementById('clkAt') || {}).value || '', act = (document.getElementById('clkAction') || {}).value || '';
    const urg = (document.querySelector('input[name="clkUrg"]:checked') || {}).value;
    const ch = (document.getElementById('clkCustH') || {}).value || '', cm = (document.getElementById('clkCustM') || {}).value || '';
    renderNew();
    document.querySelectorAll('.clk-pack').forEach((d, i) => { if (open[i] != null) d.open = open[i]; });
    if (qm) { const b = document.querySelector('.clk-q[data-min="' + qm + '"]'); if (b) b.setAttribute('aria-pressed', 'true'); }
    if (at && document.getElementById('clkAt')) document.getElementById('clkAt').value = at;
    if (act && document.getElementById('clkAction')) document.getElementById('clkAction').value = act;
    if (urg) { const r = document.querySelector('input[name="clkUrg"][value="' + urg + '"]'); if (r) r.checked = true; }
    if (ch && document.getElementById('clkCustH')) document.getElementById('clkCustH').value = ch;
    if (cm && document.getElementById('clkCustM')) document.getElementById('clkCustM').value = cm;
  }
  function customLenMin() {
    const h = parseFloat((document.getElementById('clkCustH') || {}).value || '0') || 0;
    const m = parseFloat((document.getElementById('clkCustM') || {}).value || '0') || 0;
    const tot = Math.round(h * 60 + m);
    return tot > 0 ? Math.min(tot, 7 * 24 * 60) : 0;
  }
  function readOffBoard() {
    const i = document.getElementById('clkIni'), r = document.getElementById('clkRoom');
    if (!i || (!i.value.trim() && !r.value.trim())) return null;
    return { initials: i.value, room: r.value, roomKey: '' };
  }
  function ensurePatient() {
    const off = readOffBoard();
    if (off) { const v = validatePatient(off.initials, off.room); if (!v.ok) return { error: v.msg }; draft.pt = { initials: v.initials, room: v.room, roomKey: '' }; const trk = triageKeyFor(v.room); if (trk) draft.pt.roomKey = trk; }
    if (!draft.pt) return { error: 'Pick a Unit board patient or enter off-board initials + room.' };
    const v = validatePatient(draft.pt.initials, draft.pt.room); if (!v.ok) return { error: v.msg };
    return { ok: true };
  }
  function showErr(msg) { const e = document.getElementById('clkErr'); if (e) { e.textContent = msg; e.hidden = false; } else toast(msg); }

  // ---------------- edit clock mini-sheet (tap a running clock) ----------------
  let resolveId = null;
  const NUDGES = [-30, -15, 15, 30, 60];
  const nudgeLab = m => (m < 0 ? '−' : '+') + (Math.abs(m) === 60 ? '1h' : Math.abs(m) + 'm');
  function dayTag(ms, ref) {
    const a = new Date(ms), b = new Date(ref);
    const da = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime(), db = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
    const diff = Math.round((da - db) / DAY);
    return diff === 0 ? '' : (diff === 1 ? ' (next day)' : (diff === -1 ? ' (prev day)' : ''));
  }
  function editPreviewHtml(c, now) {
    return '<div class="clk-edit-prev-line"><span>Started <b id="clkEditStartTxt">' + hhmm(c.baseAt) + '</b>' + dayTag(c.baseAt, now) + '</span>' +
      '<span>Due <b id="clkEditDueTxt">' + hhmm(c.dueAt) + '</b>' + dayTag(c.dueAt, now) + '</span></div>' +
      '<div class="clk-edit-prev-sub">' + tier(c) + ' <span class="clk-cd" id="clkEditCd">' + esc(countdown(c, now)) + '</span></div>';
  }
  function openEdit(id) {
    const d = load(); const c = find(d, id); if (!c || c.status !== 'active') return;
    resolveId = id;
    const now = Date.now(), s = stateOf(c, now), st = P[c.preset];
    const durMin = Math.round(durationOf(c) / MIN);
    const durTxt = durMin >= 60 ? (Math.floor(durMin / 60) + ' h' + (durMin % 60 ? ' ' + (durMin % 60) + ' min' : '')) : durMin + ' min';
    sheet('<div class="clk-head"><h2>Edit Clock</h2>' + closeBtn + '</div>' +
      '<div class="clk-focus clk-edit-focus clk-s-' + s + '"><div class="clk-edit-title">' + esc(c.action) + '</div>' +
      '<div class="clk-edit-who"><b>' + esc(who(c)) + '</b>' + (c.offBoard && !c.roomKey ? ' <span class="clk-off">off-board</span>' : '') + ' · length ' + esc(durTxt) + '</div>' +
      '<div class="clk-edit-prev" id="clkEditPrev" aria-live="polite">' + editPreviewHtml(c, now) + '</div>' +
      (c.dose ? '<div class="clk-dose">' + DOSE_NOTE + '</div>' : '') + '</div>' +
      '<div class="clk-edit-times">' +
      '<label class="clk-edit-field"><span>Start Time</span><input type="time" id="clkEditStart" value="' + hhmm(c.baseAt) + '" aria-label="Start time"></label>' +
      '<label class="clk-edit-field"><span>Due Time</span><input type="time" id="clkEditDue" value="' + hhmm(c.dueAt) + '" aria-label="Due time"></label></div>' +
      '<p class="clk-hint">Changing Start Time moves Due Time by the same clock length. Changing Due Time sets the due time directly.</p>' +
      '<div class="clk-nudges" role="group" aria-label="Nudge clock"><span class="clk-lab">Nudge</span>' +
      NUDGES.map(m => '<button type="button" class="clk-btn clk-nudge" data-clk="nudge" data-min="' + m + '">' + nudgeLab(m) + '</button>').join('') + '</div>' +
      '<div class="clk-edit-btns"><button type="button" class="clk-btn clk-primary clk-big" data-clk="editsave">Save / Done</button>' +
      '<button type="button" class="clk-btn clk-danger" data-clk="editclear">Clear / Remove Clock</button></div>' +
      (st && st.esc ? '<p class="clk-hint">' + esc(st.esc) + '. Tap Mark done, then pick the next step.</p>' : '') +
      '<details class="clk-more"><summary>Mark done, snooze, alert</summary><div class="clk-actions">' +
      '<button type="button" class="clk-btn clk-big" data-clk="done">✓ Mark done (now)</button>' +
      '<div class="clk-customdone"><label>Done at <input type="time" id="clkDoneAt" aria-label="Actual time done"></label><button type="button" class="clk-btn" data-clk="donecustom">Done (custom time)</button></div>' +
      '<div class="clk-snooze"><span>Snooze due</span><button type="button" class="clk-btn" data-clk="snooze" data-min="15">+15m</button><button type="button" class="clk-btn" data-clk="snooze" data-min="30">+30m</button><button type="button" class="clk-btn" data-clk="snooze" data-min="60">+1h</button></div>' +
      '<button type="button" class="clk-btn" data-clk="ics">📅 Add to iPhone Alert (.ics)</button>' +
      '</div></details>', 'clk-edit');
  }
  function openResolve(id) { return openEdit(id); }
  function refreshEdit(id) {
    const box = document.getElementById('clkEditPrev'); if (!box) return;
    const c = find(load(), id); if (!c || c.status !== 'active') { closeSheet(); return; }
    const now = Date.now();
    box.innerHTML = editPreviewHtml(c, now);
    const f = box.closest('.clk-focus'); if (f) { f.classList.remove('clk-s-ok', 'clk-s-soon', 'clk-s-over'); f.classList.add('clk-s-' + stateOf(c, now)); }
    const si = document.getElementById('clkEditStart'), di = document.getElementById('clkEditDue');
    if (si && document.activeElement !== si) si.value = hhmm(c.baseAt);
    if (di && document.activeElement !== di) di.value = hhmm(c.dueAt);
  }
  function renderEditLive() {
    const box = document.getElementById('clkEditPrev'); if (!box || !resolveId) return;
    const c = find(load(), resolveId); if (!c) return;
    const cd = document.getElementById('clkEditCd'); if (cd) cd.textContent = countdown(c, Date.now());
  }
  function commitEditInputs() {
    // Apply any typed time that has not fired its change event yet (e.g. desktop keyboard entry before Save).
    const si = document.getElementById('clkEditStart'), di = document.getElementById('clkEditDue');
    const c = find(load(), resolveId); if (!c) return;
    if (si && si.value && si.value !== hhmm(c.baseAt)) editStart(resolveId, si.value);
    const c2 = find(load(), resolveId);
    if (di && c2 && di.value && di.value !== hhmm(c2.dueAt)) editDue(resolveId, di.value);
  }

  function afterDone(c, doneAt) {
    const opts = nextOptions(c);
    if (!opts.length) { closeSheet(); toast('Done · ' + who(c)); return; }
    const st = P[c.preset] || {};
    sheet('<div class="clk-head"><h2>Next clock?</h2>' + closeBtn + '</div>' +
      '<p class="clk-done-line">✓ Done ' + hhmm(doneAt) + ' · <b>' + esc(who(c)) + '</b> · ' + esc(c.action) + '</p>' +
      (st.esc ? '<p class="clk-hint">' + esc(st.esc) + '</p>' : '') +
      '<div class="clk-actions">' + opts.map((o, i) => '<button type="button" class="clk-btn clk-primary clk-big" data-clk="chain" data-i="' + i + '">⏱ ' + esc(o.label) + '</button>').join('') +
      '<button type="button" class="clk-btn" data-clk="stopchain">' + (c.pack === 'htn' ? 'Control achieved / stop ladder' : 'No next clock / stop') + '</button></div>' +
      (c.dose || opts.some(o => o.id && P[o.id] && P[o.id].dose) ? '<p class="clk-dose">' + DOSE_NOTE + '</p>' : ''), 'clk-chain').dataset.from = c.id;
    chainCtx = { from: c, doneAt: doneAt, opts: opts };
  }
  let chainCtx = null;

  // ---------------- events ----------------
  document.addEventListener('click', async e => {
    const pill = e.target.closest('[data-clk-pill]');
    if (pill) {
      e.preventDefault(); e.stopPropagation();
      const pk = pill.getAttribute('data-pack'), pre = pill.getAttribute('data-preset') || '';
      openNew({ pack: pk, preset: pre }); return;
    }
    const hdr = e.target.closest('#clkHeaderPill, [data-clk-open-drawer]');
    if (hdr) { e.preventDefault(); openDrawer(); return; }
    const rb = e.target.closest('[data-clk-room-add]');
    if (rb) {
      e.preventDefault(); e.stopPropagation();
      const k = rb.getAttribute('data-clk-room-add'); const art = rb.closest('article.card');
      const ini = art && art.querySelector('.name') ? cleanInitials(art.querySelector('.name').textContent) : '';
      const rm = art && art.querySelector('.room') ? art.querySelector('.room').textContent.trim() : k.split(':').pop();
      openNew({ pt: ini && initialsOk(ini) ? { initials: ini, room: rm, roomKey: k } : null });
      return;
    }
    const cb = e.target.closest('[data-clk-consult-add]');
    if (cb) {
      e.preventDefault(); e.stopPropagation();
      const k = cb.getAttribute('data-clk-consult-add'); const art = cb.closest('article.consult-card');
      const iniEl = art && art.querySelector('.consult-init');
      const ini = iniEl ? cleanInitials(iniEl.textContent) : '';
      const rm = consultRoom(k);
      openNew({ pt: ini && initialsOk(ini) && rm ? { initials: ini, room: rm, roomKey: k } : null });
      return;
    }
    const badge = e.target.closest('[data-clk-room-badge]');
    if (badge) { e.preventDefault(); e.stopPropagation(); openResolve(badge.getAttribute('data-clk-room-badge')); return; }
    const bar = e.target.closest('[data-clk-bar-item]');
    if (bar) { openResolve(bar.getAttribute('data-clk-bar-item')); return; }
    const t = e.target.closest('[data-clk]'); if (!t) return;
    const a = t.getAttribute('data-clk');
    if (a === 'close') { closeSheet(); return; }
    if (a === 'new') { openNew({}); return; }
    if (a === 'copy') { copyClocks(t); return; }
    if (a === 'sound') { const d = load(); d.sound = !d.sound; save(d); if (d.sound) { unlockAudio(); chime(); } renderAll(); if (t.closest('.clk-drawer')) openDrawer(); return; }
    if (a === 'open') { openResolve(t.getAttribute('data-id')); return; }
    if (a === 'tr') {
      const i = +t.getAttribute('data-i'); const k = t.getAttribute('data-key');
      if (i >= 0) { const p = draft.pts[i]; draft.pt = { initials: p.initials, room: p.room, roomKey: p.roomKey }; rerenderNew(); return; }
      draft.pendingRoom = dispRoom(k.split(':').pop()); rerenderNew();
      const ri = document.getElementById('clkRoom'), ii = document.getElementById('clkIni');
      if (ri) ri.value = draft.pendingRoom; if (ii) ii.focus();
      showErr(draft.pendingRoom + ' is empty on the board. Enter the patient initials, then tap Use.'); return;
    }
    if (a === 'pick') { const p = draft.pts[+t.getAttribute('data-i')]; draft.pt = { initials: p.initials, room: p.room, roomKey: p.roomKey }; rerenderNew(); return; }
    if (a === 'offboard') { const off = readOffBoard(); if (!off) { showErr('Enter off-board initials and room.'); return; } const v = validatePatient(off.initials, off.room); if (!v.ok) { showErr(v.msg); return; } draft.pt = { initials: v.initials, room: v.room, roomKey: '' }; rerenderNew(); return; }
    if (a === 'preset') {
      const ok = ensurePatient(); if (!ok.ok) { showErr(ok.error); return; }
      const c = startPreset(t.getAttribute('data-id'), draft.pt);
      if (c && c.error) { showErr(c.error); return; }
      closeSheet(); toast('Clock set ' + hhmm(c.dueAt) + ' · ' + who(c)); return;
    }
    if (a === 'quick') { t.parentNode.querySelectorAll('.clk-q').forEach(b => b.setAttribute('aria-pressed', 'false')); t.setAttribute('aria-pressed', 'true'); const at = document.getElementById('clkAt'); if (at) at.value = ''; return; }
    if (a === 'startcustom') {
      const ok = ensurePatient(); if (!ok.ok) { showErr(ok.error); return; }
      const q = t.closest('.clk-custom').querySelector('.clk-q[aria-pressed="true"]');
      const at = (document.getElementById('clkAt') || {}).value || '';
      const custMin = customLenMin();
      if (!q && !at && !custMin) { showErr('Pick a quick timer, enter a custom length, or pick an exact time.'); return; }
      const urg = (t.closest('.clk-custom').querySelector('input[name="clkUrg"]:checked') || {}).value;
      const r = startCustom(draft.pt, { min: custMin || (q ? +q.getAttribute('data-min') : 0), at: custMin ? '' : at, action: (document.getElementById('clkAction') || {}).value, urg: urg });
      if (r.error) { showErr(r.error); return; }
      closeSheet(); toast((r.removed && r.removed.length ? 'Removed ' + r.removed.join(', ') + '. ' : '') + 'Clock set ' + hhmm(r.clock.dueAt) + ' · ' + who(r.clock)); return;
    }
    if (a === 'nudge') { const c = nudgeClock(resolveId, +t.getAttribute('data-min')); if (c) { refreshEdit(resolveId); renderAll(); } return; }
    if (a === 'editsave') { commitEditInputs(); const c = find(load(), resolveId); closeSheet(); renderAll(); if (c && c.status === 'active') toast('Saved · due ' + hhmm(c.dueAt) + ' · ' + who(c)); return; }
    if (a === 'editclear') { const c = find(load(), resolveId); removeClock(resolveId); closeSheet(); renderAll(); toast('Clock cleared' + (c ? ' · ' + who(c) : '')); return; }
    if (a === 'done' || a === 'donecustom') {
      let at = Date.now();
      if (a === 'donecustom') { const v = (document.getElementById('clkDoneAt') || {}).value; const p = pastAt(v, at); if (p == null) { toast('Enter the time done as HH:MM'); return; } at = p; }
      const c = close(resolveId, 'done', at); if (c) afterDone(c, at); return;
    }
    if (a === 'snooze') { snooze(resolveId, +t.getAttribute('data-min')); closeSheet(); toast('Snoozed +' + (t.getAttribute('data-min') === '60' ? '1h' : t.getAttribute('data-min') + 'm')); return; }
    if (a === 'ics') { const c = find(load(), resolveId); if (c) downloadIcs(c); return; }
    if (a === 'cancel') { close(resolveId, 'cancelled'); closeSheet(); toast('Clock cancelled'); return; }
    if (a === 'chain') { if (!chainCtx) return; const o = chainCtx.opts[+t.getAttribute('data-i')]; const n = chain(chainCtx.from.id, o, chainCtx.doneAt); closeSheet(); if (n) toast('Next clock ' + hhmm(n.dueAt) + ' · ' + who(n)); return; }
    if (a === 'stopchain') { closeSheet(); toast('Ladder stopped'); return; }
  }, true);
  document.addEventListener('input', e => {
    if (!e.target) return;
    if (e.target.id === 'clkAt' && e.target.value) document.querySelectorAll('.clk-q').forEach(b => b.setAttribute('aria-pressed', 'false'));
    if ((e.target.id === 'clkCustH' || e.target.id === 'clkCustM') && customLenMin()) {
      document.querySelectorAll('.clk-q').forEach(b => b.setAttribute('aria-pressed', 'false'));
      const at = document.getElementById('clkAt'); if (at) at.value = '';
    }
  });
  document.addEventListener('change', e => {
    if (!e.target || !resolveId) return;
    if (e.target.id === 'clkEditStart' && e.target.value) { if (editStart(resolveId, e.target.value)) { refreshEdit(resolveId); renderAll(); } }
    else if (e.target.id === 'clkEditDue' && e.target.value) { if (editDue(resolveId, e.target.value)) { refreshEdit(resolveId); renderAll(); } }
  });

  // ---------------- rendering: header pill, board bar, room badges ----------------
  function summary() {
    const now = Date.now(), list = active();
    if (!list.length) return { n: 0, s: 'none', text: '⏱ Clocks' };
    const first = list[0], s = stateOf(first, now);
    const over = list.filter(c => stateOf(c, now) === 'over').length;
    return { n: list.length, s: s, first: first, text: over ? '⏱ ' + over + ' OVERDUE' : '⏱ ' + list.length + ' · ' + countdown(first, now) };
  }
  function mountHeaderPill() {
    if (PAGE !== 'cards' || document.getElementById('clkHeaderPill')) return;
    const bar = document.getElementById('section-bar'); const hdr = document.querySelector('header.hdr');
    const b = document.createElement('button'); b.type = 'button'; b.id = 'clkHeaderPill'; b.className = 'clk-pill-hdr clk-s-none';
    b.setAttribute('aria-label', 'Clinical clocks');
    const pick = hdr && hdr.querySelector('.site-pick');
    if (pick) { hdr.appendChild(b); b.classList.add('clk-pill-inrow'); } // same row as the Site picker: header keeps its v76 height (compact start screen must not scroll)
    else if (hdr) hdr.appendChild(b); else if (bar) bar.appendChild(b); // header is visible on the start screen and every section
  }
  function mountBoardBar() {
    if (PAGE !== 'board' || document.getElementById('clkBar')) return;
    const anchor = document.querySelector('header.top'); if (!anchor) return;
    const bar = document.createElement('section'); bar.id = 'clkBar'; bar.className = 'clk-bar'; bar.setAttribute('aria-label', 'Clinical clocks: next up');
    anchor.insertAdjacentElement('afterend', bar); anchor.classList.add('clk-unpinned'); // sticky on its own; the tall board header scrolls away
  }
  function renderHeaderPill() {
    const sm = summary();
    ['clkHeaderPill', 'clkStartPill'].forEach(id => { const b = document.getElementById(id); if (!b) return; b.textContent = sm.text; b.classList.remove('clk-s-ok', 'clk-s-soon', 'clk-s-over', 'clk-s-none'); b.classList.add('clk-s-' + sm.s); });
  }
  function renderBoardBar() {
    const bar = document.getElementById('clkBar'); if (!bar) return;
    const now = Date.now(), list = active(), d = load();
    bar.innerHTML = '<div class="clk-bar-top"><span class="clk-bar-title">⏱ Next Up</span><span class="clk-bar-btns">' +
      '<button type="button" class="clk-btn" data-clk="new">+ Clock</button><button type="button" class="clk-btn" data-clk="copy">Copy Clocks</button>' +
      '<button type="button" class="clk-btn clk-snd" data-clk="sound" aria-pressed="' + !!d.sound + '" aria-label="Chime toggle">' + (d.sound ? '🔔' : '🔕') + '</button></span></div>' +
      '<div class="clk-bar-list">' + (list.length ? list.slice(0, 6).map(c => { const s = stateOf(c, now); return '<button type="button" class="clk-bar-item clk-s-' + s + '" data-clk-bar-item="' + c.id + '"><span class="clk-time">' + hhmm(c.dueAt) + '</span> · <b>' + esc(who(c)) + '</b> · <span class="clk-bar-act">' + esc(c.action) + '</span> ' + tier(c) + ' <span class="clk-cd">' + esc(countdown(c, now)) + '</span></button>'; }).join('') +
        (list.length > 6 ? '<button type="button" class="clk-bar-more" data-clk-open-drawer="1">+' + (list.length - 6) + ' more clocks</button>' : '')
        : '<span class="clk-bar-empty">No active clocks. Tap + Clock here or on a room.</span>') + '</div>';
  }
  function toolsFor(head) {
    let t = head.nextElementSibling;
    if (!t || !t.classList.contains('clk-room-tools')) { t = document.createElement('div'); t.className = 'clk-room-tools'; head.insertAdjacentElement('afterend', t); }
    return t;
  }
  function renderRoomBits() {
    if (PAGE !== 'board') return;
    const now = Date.now(), list = active();
    document.querySelectorAll('article.card[data-room]').forEach(art => {
      const k = art.getAttribute('data-room');
      const mine = list.filter(c => c.roomKey === k);
      const head = art.querySelector('.card-head'); if (!head) return;
      let add = art.querySelector('.clk-room-add');
      if (!add) { add = document.createElement('button'); add.type = 'button'; add.className = 'clk-room-add'; add.setAttribute('data-clk-room-add', k); add.textContent = '+ Clock'; add.setAttribute('aria-label', 'Add a clock for room ' + k.split(':').pop()); toolsFor(head).appendChild(add); }
      else if (add.parentNode !== toolsFor(head)) toolsFor(head).appendChild(add);
      let badge = art.querySelector('.clk-room-badge');
      if (mine.length) {
        const c = mine[0], s = stateOf(c, now);
        if (!badge) { badge = document.createElement('button'); badge.type = 'button'; }
        const tl = toolsFor(head); if (badge.parentNode !== tl) tl.insertBefore(badge, tl.firstChild);
        badge.className = 'clk-room-badge clk-s-' + s; badge.setAttribute('data-clk-room-badge', c.id);
        badge.innerHTML = '⏱ ' + esc(countdown(c, now)) + (mine.length > 1 ? ' +' + (mine.length - 1) : '');
        badge.setAttribute('aria-label', 'Edit clock ' + line(c)); badge.title = 'Tap to edit clock';
      } else if (badge) badge.remove();
    });
    // ED & Off-Floor Consults strip: same clock badge + "+ Clock" on each consult card.
    document.querySelectorAll('#consultsWrap article.consult-card[data-consult-key]').forEach(art => {
      const k = art.getAttribute('data-consult-key');
      const mine = list.filter(c => c.roomKey === k);
      let tools = art.querySelector('.clk-room-tools');
      if (!tools) { tools = document.createElement('div'); tools.className = 'clk-room-tools clk-consult-tools'; art.appendChild(tools); }
      let add = tools.querySelector('.clk-room-add');
      if (!add) {
        add = document.createElement('button'); add.type = 'button'; add.className = 'clk-room-add'; add.setAttribute('data-clk-consult-add', k);
        add.textContent = '+ Clock'; add.setAttribute('aria-label', 'Add a clock for ' + k.replace(/^consult:/, '')); tools.appendChild(add);
      }
      let badge = tools.querySelector('.clk-room-badge');
      if (mine.length) {
        const c = mine[0], s = stateOf(c, now);
        if (!badge) { badge = document.createElement('button'); badge.type = 'button'; tools.insertBefore(badge, tools.firstChild); }
        badge.className = 'clk-room-badge clk-s-' + s; badge.setAttribute('data-clk-room-badge', c.id);
        badge.innerHTML = '⏱ ' + esc(countdown(c, now)) + (mine.length > 1 ? ' +' + (mine.length - 1) : '');
        badge.setAttribute('aria-label', 'Edit clock ' + line(c));
        badge.title = 'Tap to edit clock';
      } else if (badge) badge.remove();
    });
    // Unassigned (no room) patients: match by initials.
    document.querySelectorAll('article.card[data-un-idx]').forEach(art => {
      const ini = art.querySelector('.name') ? cleanInitials(art.querySelector('.name').textContent) : '';
      const mine = list.filter(c => !c.roomKey && c.initials === ini);
      const host = art.querySelector('.badges'); if (!host) return;
      let badge = host.querySelector('.clk-room-badge');
      if (mine.length) { const c = mine[0]; if (!badge) { badge = document.createElement('button'); badge.type = 'button'; host.appendChild(badge); } badge.className = 'clk-room-badge clk-inline clk-s-' + stateOf(c, now); badge.setAttribute('data-clk-room-badge', c.id); badge.textContent = '⏱ ' + countdown(c, now); }
      else if (badge) badge.remove();
    });
  }
  function renderDrawerLive() {
    const l = document.getElementById('clkDrawerList'); if (!l) return;
    const now = Date.now(); l.querySelectorAll('.clk-row').forEach(r => { const c = find(load(), r.getAttribute('data-id')); if (!c) return; const cd = r.querySelector('.clk-cd'); if (cd) cd.textContent = countdown(c, now); r.className = 'clk-row clk-s-' + stateOf(c, now); });
  }

  // ---------------- card pills ----------------
  function titleIndex() {
    const C = self.CONTENT; const m = {};
    if (C && C.items) C.items.forEach(it => { m[it.title] = it.id; });
    return m;
  }
  let titles = null;
  function cardIdFor(container) {
    const scope = container.closest('details.companion') || container.parentNode;
    const t = scope.querySelector('.th .t') || (scope.parentNode && scope.parentNode.querySelector('.th .t'));
    if (!t) return '';
    titles = titles || titleIndex();
    const txt = t.textContent.trim();
    if (titles[txt]) return titles[txt];
    const C = self.CONTENT; const D = self.DisplayNames;
    if (C && D && D.title) { const it = C.items.find(i => D.title(i) === txt); if (it) return it.id; }
    return '';
  }
  function pillHtml(pack, preset, small) {
    return '<button type="button" class="clk-pill' + (small ? ' clk-pill-sm' : '') + '" data-clk-pill="1" data-pack="' + pack + '"' + (preset ? ' data-preset="' + preset + '"' : '') + '>⏱ Start Clock</button>';
  }
  function decorateCards() {
    if (PAGE !== 'cards') return;
    // Diagram-only items (e.g. FD-ED-OB) have no .cardtext: place the clock row right under the diagram.
    document.querySelectorAll('#top img.diag, #result img.diag').forEach(img => {
      if (img.getAttribute('data-clk-done') === '1') return;
      img.setAttribute('data-clk-done', '1');
      const scope = img.parentNode; if (scope.querySelector('.cardtext')) return;
      const t = scope.querySelector('.th .t'); if (!t) return;
      titles = titles || titleIndex();
      let id = titles[t.textContent.trim()] || '';
      if (!id && self.CONTENT && self.DisplayNames && self.DisplayNames.title) { const it = self.CONTENT.items.find(i => self.DisplayNames.title(i) === t.textContent.trim()); if (it) id = it.id; }
      const map = CARD_MAP[id]; if (!map || map[0] === 'all') return;
      const row = document.createElement('div'); row.className = 'clk-card-row';
      row.innerHTML = '<span class="clk-card-lab">Clinical Clocks</span>' + pillHtml(map[0]) + (OBED_ALSO[id] ? '<button type="button" class="clk-pill" data-clk-pill="1" data-pack="obed">\u23f1 OBED timers</button>' : '') + '<button type="button" class="clk-pill clk-pill-ghost" data-clk-pill="1" data-pack="custom">\u23f1 Custom</button>';
      img.insertAdjacentElement('afterend', row);
    });
    document.querySelectorAll('.cardtext').forEach(ct => {
      if (ct.getAttribute('data-clk-done') === '1') return;
      const id = cardIdFor(ct); const map = CARD_MAP[id];
      ct.setAttribute('data-clk-done', '1');
      if (!map) return;
      const pack = map[0];
      const row = document.createElement('div'); row.className = 'clk-card-row';
      row.innerHTML = '<span class="clk-card-lab">Clinical Clocks</span>' + (pack === 'all' ? PACKS.map(p => '<button type="button" class="clk-pill" data-clk-pill="1" data-pack="' + p.id + '">⏱ ' + esc(p.title) + '</button>').join('') : pillHtml(pack)) +
        (OBED_ALSO[id] ? '<button type="button" class="clk-pill" data-clk-pill="1" data-pack="obed">\u23f1 OBED timers</button>' : '') +
        '<button type="button" class="clk-pill clk-pill-ghost" data-clk-pill="1" data-pack="custom">⏱ Custom</button>';
      ct.insertBefore(row, ct.firstChild);
      const used = new Set();
      ct.querySelectorAll('li, p').forEach(el => {
        if (el.querySelector('li')) return;
        const txt = el.textContent;
        for (const [re, preset] of map[1]) {
          if (used.has(preset)) continue;
          if (re.test(txt)) { used.add(preset); el.insertAdjacentHTML('beforeend', ' ' + pillHtml(P[preset] ? P[preset].pack : pack, preset, true)); break; }
        }
      });
    });
  }

  // ---------------- ticking ----------------
  let lastTick = 0;
  function checkChime() {
    const d = load(); if (!d.sound) return;
    const now = Date.now(); let changed = false, ring = false;
    d.clocks.forEach(c => { if (c.status === 'active' && !c.chimed && c.dueAt <= now) { c.chimed = true; changed = true; ring = true; } });
    if (changed) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    if (ring) chime();
  }
  function renderAll() {
    mountHeaderPill(); mountBoardBar();
    renderHeaderPill(); renderBoardBar(); renderRoomBits(); renderDrawerLive(); renderEditLive(); decorateCards();
  }
  function tick() { checkChime(); renderAll(); lastTick = Date.now(); }
  listeners.push(() => setTimeout(renderAll, 0));
  window.addEventListener('storage', e => { if (!e.key || e.key === KEY) renderAll(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('pageshow', tick);
  window.addEventListener('focus', tick);
  setInterval(tick, 15000);

  function boot() {
    renderAll();
    if (PAGE === 'board') {
      const obs = new MutationObserver(() => { renderRoomBits(); });
      ['board', 'unassignedWrap', 'anteWrap', 'consultsWrap'].forEach(id => { const el = document.getElementById(id); if (el) obs.observe(el, { childList: true, subtree: false }); });
    } else {
      const top = document.getElementById('top');
      if (top) new MutationObserver(() => decorateCards()).observe(top, { childList: true });
      const list = document.getElementById('list'); void list;
      // Cards can also appear in companion details / other result boxes.
      const res = document.getElementById('result'); if (res) new MutationObserver(() => decorateCards()).observe(res, { childList: true, subtree: true });
    }
    setTimeout(renderAll, 800); setTimeout(renderAll, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.ClinicalClocks = {
    KEY: KEY, PRESETS: P, PACKS: PACKS, CARD_MAP: CARD_MAP, DOSE_NOTE: DOSE_NOTE,
    load: load, active: active, startPreset: startPreset, startCustom: startCustom, validatePatient: validatePatient,
    copyText: copyText, icsFor: icsFor, nextOptions: nextOptions, chain: chain, close: close, snooze: snooze,
    openNew: openNew, openDrawer: openDrawer, openResolve: openResolve, openEdit: openEdit, renderAll: renderAll, boardPatients: boardPatients,
    editStart: editStart, editDue: editDue, nudgeClock: nudgeClock, removeClock: removeClock, nearestOccurrence: nearestOccurrence, durationOf: durationOf, hhmm: hhmm
  };
})();
