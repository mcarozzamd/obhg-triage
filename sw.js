// v84 (29 Dec 2026): LND-11 Non-viable labor / IUFD card and FD-LND-11 one-page algorithm (signed off 29 Dec 2026), with IUFD / stillbirth / non-viable routing.
// v76 (23 Dec 2026): clean clinical A&P (js/ap-clinical.js) in Patient log + Clinician; 28 note templates with on-screen fill-in and A&P merge (js/note-templates.js, js/notes-ui.js, css/notes.css); Unit board A&P / Note button. PROVISIONAL clinical wording awaiting clinical review.
// v75 prototype (21 Dec 2026, staged locally, not pushed): Scan / Import Board on the Unit board (js/board-import.js + css/board-import.css): paste board text (iPhone Live Text) or a photo, on-device only; names -> initials and identifiers stripped before a mandatory Review & Confirm step; Merge or Replace. SW cache v75-2026-12-21-board-scan. No clinical content changed; js/content.js untouched.
// v74 (19 Dec 2026): Handoff Print / PDF fix for iPhone Safari, Home Screen PWA and in-app WebViews (pure-JS portrait PDF + native iOS Share Sheet / download fallback; @media print overflow & beforeprint guard fixes). No clinical content changed; js/content.js untouched.
// v67 (17 Dec 2026): Unit board entry fixes (mechanics only). Patient log "To board" (and the start page Unit board tile) keep the board in use (?unit=large opens the Large unit). Dictation: initials are taken first (initials "CS" are no longer read as cesarean); spoken numbers, spelled initials, spoken room words (LD seven, labor 7, Antepartum 12, Postpartum 22), trailing GBS+/GBS-, pitocin, bare age, C-section, cook balloon and common OB mishears are read; Indication, Magnesium, PPD/POD and Status are filled instead of Notes; the confirm preview shows each field and highlights every auto-correction; the privacy scrub still runs on all free text; the box no longer forces capitals. AP/PP add form: AP/PP chips, and the chosen mode is kept when a GA is entered (Postpartum no longer flips to Antepartum). "+ Add patient" from the Occupied view. "Don't ask again this shift" on the Add to patient log question. Text only: no audio, no new network calls. No clinical content changed.
// v73 (19 Dec 2026): compact mobile start screen (Clinician hero + 2x3 grid: Nurse, Browse Guidelines, Patient log, Unit board, Resident Mode, Clinician/OBHG Hub; Super Coder kept as a slim row). Layout only; no clinical content changed.
// v66 (15 Dec 2026): privacy guardrails (initials only, no other identifiers). New js/privacy-guard.js: Board and Patient log free text is scrubbed of names, calendar dates, MRN-like numbers, phone, email, SSN, street addresses and ages over 89 (times of day kept); dictation's Notes fallback goes through the same filter; shared board/log links, QR codes and data files carry times of day only (shift ids replaced); PDFs and file names have no month/day (year only on the log PDF); initials 2-4 letters with the optional duplicate suffix; Patient log 'keep until I delete' removed (old setting becomes 90 days). No clinical content changed.
// v62 (11 Dec 2026): ANT-04 - severe-HDP BP follow-up within 72 hours of discharge (was 3-5 days) in the chronic HTN follow-up row and the severe-range BP pearl, plus 'Other HDP: BP check by 7-10 days'; weekly antenatal testing from 32+0 'may be considered' if on medication (ACOG CO 828).
// v61 (8 Dec 2026, staging, local only): Unit board Move room action (patient record and its room-move history move together; occupied rooms cannot be picked) and an Age field on the empty-room quick-add form, saved to the same Age field as the full card. No clinical content changed.
// v60 (6 Dec 2026, staging, local only): Service worker navigation cache keys board.html separately, the same way nurse.html already was, so opening the Unit board no longer overwrites the cached start page. Offline fallback to index.html stays the start page. No clinical content changed.
// v59 (6 Dec 2026, staging, local only): Import board gains "Fill empty rooms only" (default) with a preview of fills, kept rooms and conflicts; Replace whole board and Cancel kept; a 24-hour on-device discharge list so a discharged patient is not restored by an import. Applies to QR scan, pasted link or code, board file and one-tap link. QR encoding unchanged; no clinical content changed.
// v58 (5 Dec 2026): LND-03 cervical ripening misoprostol update per ACOG Clinical Practice Guideline No. 9 (oral and vaginal regimens, buccal as local practice, sublingual not recommended, scar contraindication, 4 h to oxytocin any route).
// v70 (18 Dec 2026): Shift-End Handoff Summary on the Unit board (Handoff button: on-screen view, Copy text, Print / PDF, QR handoff; per-room Sign-out / If-Then notes saved as handoffNote) and Resident Mode (resident.html + start-page tile: Who to Call, Supervision, Presentations & NTSV, High-Yield Cards, Shift & Handoff). resident.html is cached under its own navigation key like board.html and nurse.html. index.html#card=<ID> opens a card. No clinical content changed; js/content.js untouched.
// OB OnCall service worker. v57 (4 Dec 2026): add patients to the Unit board and/or Patient log from the clinician screen; Patient log to Unit board; sites with per-site rosters and separate data; provider pick lists; nurse, G/P and EBL fields; fuller dictation; QR share and scan, Import board, and a browser-tab banner. Previous: v56 (1 Dec 2026): Discharge button on each unit-board patient card (confirm, then remove that patient only). Previous: v55 (1 Dec 2026): unit-board add form gains a GA field; dictation parses weeks.days EGA (EGA 40.1, 36.2; days 0-6). Previous: v54 (1 Dec 2026): share a board as a tappable import link (not a raw JSON file). Previous: v53 (1 Dec 2026): unit board UX — empty-room search, N248/S220 dictation, Back to rooms, Add to patient log prompt. Previous: v48 (30 Nov 2026): live — the L&D board becomes a Unit board: L&D, antepartum and postpartum units with unit tabs, room search, compact empty rooms, a Rooms & units editor (ranges or single rooms, saved on this device), presets (Demo 101-110; Large unit L&D 1-20 plus AP/PP 1-93) and ?unit=<preset> links; old board data migrates into the L&D unit; readable PDF share and print; #board= / #log= / #bundle= links; Load shared log; Charges column; stale flag 8 h; initials may carry a 1-2 digit suffix (CS2). Previous: v47 (27 Nov 2026): live — five guideline-card updates: discordant syphilis serology and confirmatory treponemal testing; arrest-of-dilation checklist (guideline names in place of card codes); delivery timing and surveillance for maternal age 35 and up; late-preterm antenatal corticosteroids (pregestational diabetes is shared decision only); UTI consensus wording and sources. Previous: v46 (27 Nov 2026): live — GLP-1 medicines in pregnancy and lactation (ACOG Practice Advisory, October 2026); cerclage additions from ACOG Clinical Practice Guideline 12; cesarean antibiotic prophylaxis (ACOG Practice Bulletin 199, C/SOAP, and Freret JAMA 2026); syphilis at delivery (ACOG Practice Advisory 2024, reaffirmed October 2025); substance use screening at delivery (SMFM Special Statement 2026). Previous: v45 (20 Nov 2026): live — postpartum VTE prophylaxis tree (BMI ≥35, postpartum prophylactic UFH 5,000 units SC q12h) plus the queued L&D board and OB OnCall rebrand. Previous: v43 (19 Nov 2026): de-branded (institution names removed). Previous: v42 (19 Nov 2026): adds the on-device L&D labor board (board.html; site-configured rooms and checklist; IndexedDB; Share and Load shared board). Previous: v41 (19 Nov 2026): local staging of guideline queue (late-preterm ACS limits, arrest-of-dilation box, cerclage additions, chronic HTN discharge checklist, post-cesarean antiemetic ladder, syphilis discordant serology, UTI CC4 re-verify, trauma ≥4 h monitoring). (originally staged only.) Previous: v40 (16 Nov 2026): substance use in pregnancy card and algorithm: stimulant toxicity now lorazepam first-line, nifedipine or hydralazine for severe-range BP, no beta-blockers including labetalol. Previous: v39 (15 Nov 2026): section jump boxes on the substance use and UTI cards (instant jump, ↑ Sections back link); UTI and substance use algorithm titles shortened.
// v38 (15 Nov 2026): ANT-SUD substance use in pregnancy card and FD-ANT-SUD algorithm; Ask a question link-out and Suggest a card released.
// v37 (15 Nov 2026): Ask a question link-out (OpenEvidence/Grok, online only) and Suggest a card in Clinician and Nurse.
// v36 (14 Nov 2026): house answers applied to trauma, STI and UTI (RhIG, delayed-presentation monitoring, case management, TP-PA, test-of-cure timing, postpartum suppression).
// v35 (14 Nov 2026): source-metadata labels cleaned (no clinical change).
// v34 (14 Nov 2026): release cleanup: internal review flags and personal approval attributions removed app-wide (no clinical change).
// v33 (13 Nov 2026): ANT-TRAUMA, ANT-STI and ANT-UTI cards and algorithms released.
// v32 (13 Nov 2026): ANT-TRAUMA, ANT-STI and ANT-UTI cards and algorithms with OBED triage (live).
// v31 (13 Nov 2026): adds ANT-UTI and FD-ANT-UTI (test build).
// v30 (13 Nov 2026): Doc review fixes — GYNB-06 pregnancy gate, stiLD flank/CVA, SMFM #69 HBIG dose line (test build).
// v29 (13 Nov 2026): adds OBED triage branches and local decisions to the trauma and STI algorithms (test build).
// v28 (13 Nov 2026): adds FD-ANT-TRAUMA and FD-ANT-STI algorithms (test build).
// v27 (13 Nov 2026): adds ANT-TRAUMA (trauma in pregnancy) clinician card.
// v26 (13 Nov 2026): start page with four sections (Clinician, Nurse, Browse Guidelines, Patient log).
// v25 (12 Nov 2026): adds the English-only nurse section (nurse.html) and keeps its navigation cache separate from index.html.
// v24 (11 Nov 2026): precaches the plain-name diagram images the app shows; original diagram files are cached on first use.
// Only deletes caches with its own prefix. Cache-first assets, network-first navigation. No network calls carry user input.
const PREFIX = 'obhg-triage-';
// v65 (15 Dec 2026): GoatCounter visit counter also added to board.html and nurse.html (same snippet and CSP allowances as index.html; count.js is cross-origin, never precached, and honors the #toggle-goatcounter opt-out). Each page reports its own path.
// v64 (14 Dec 2026): restore the GoatCounter privacy-friendly visit counter in index.html and its CSP allowances (dropped by the v43 rebrand). count.js is cross-origin and never precached; the service worker ignores cross-origin requests.
// v63 (11 Dec 2026): Super Coder section (women's health CPT + ICD-10-CM quick reference with the Jan 2027 maternity CPT changes; static offline data, no storage, no network).
// v62 (11 Dec 2026): Patient log -> Unit board reverse transfer made easy to reach: a To board button under each current-shift entry number, plus Add to log + Unit board on the new-entry form. The placement sheet lists every room as empty or occupied (occupied rooms cannot be picked), warns when the logged room is taken, asks before adding with no room, and notes when the same initials are already unassigned. No clinical content changed.
// v72 (19 Dec 2026): Clinician Hub (hub.html) with Corporate & Division calendars, curated Ob Exchange Quick Links and Who to Call, driven by js/org-config.js; one-line brand switch (activeBrand) and ?brand=obhg preview for the OBHG rebrand. hub.html is cached under its own navigation key. No clinical content changed; js/content.js untouched.
// v77 (24 Dec 2026): Clinical Clocks (js/clocks.js, css/clocks.css) on Cards and Unit board: preset timer packs with chaining, card Start Clock pills, header pill, Unit board Next Up bar and room badges; JADA 6 h removal timer; OBED / Triage timers; L&D triage rooms Tr 1 / Tr 2. Local storage only, initials + room.
// v78 (24 Dec 2026): on-device Epic OCR for Scan / Import Board (printed Epic sheet + Epic Haiku screenshot; self-hosted Tesseract.js in assets/ocr, loaded only when a photo is scanned; no uploads). 2 South room 266 added.
// v79 (28 Dec 2026): Nurses Patient Education library with 35 Drive-hosted handouts. No clinical content changed.
// v85 (31 Dec 2026): Shift Hub hero, offline med-dictate, Audio Recap Beta, ED / Off-Floor Consults, guideline chips, tap-to-edit running clocks (Edit Clock mini-sheet: Start / Due time pickers, nudge chips, Save / Done, Clear), Quick Clinical Clocks presets, Custom Quick Clock, clock badges on ED / Off-Floor Consult cards, active clocks in the handoff. No clinical content changed; js/content.js untouched.
// v86 (31 Dec 2026): sole Shift Hub hero and responsive iPad/desktop layout.
// v87 (31 Dec 2026): dictation self-learning, term sharing, Hospital / Site Pack QR share; off-floor consult units add 3S, 5S, 6S and remove 4N.
// v88 (31 Dec 2026): Rapid Responder — Live Emergency (6 tracks) + 36-step Interactive Simulation Drills + balanced 2x4 starter grid.
// v88.1 (31 Dec 2026): feature showcase page + walkthrough video; Super Coder grid cache-buster for stale v86 CSS.
// v90 (31 Dec 2026): Shift Hub Confirm and save — room glued to initials (North 228AB) is split, and a parse that cannot be saved no longer leaves a green button that ignores the tap; the reason is shown beside the button. AROMGBS -> AROM GBS. No clinical content changed; js/content.js untouched.
// v89 (31 Dec 2026): Shift Hub Audio Recap — silence trim before on-device transcription, repetition-loop collapse, mid-sentence room parsing, OB phonetic fixes (labetalol, PO BID, ROM Plus, effaced, epidural, cervix, station). No clinical content changed; js/content.js untouched.
// v92 (1 Jan 2027): Browse guidelines clinical search (synonyms, abbreviations, drug names, typo tolerance, ranked Cards + Flow Diagrams) + Shift Hub Card | Flow chip choice; guideline chips redraw once all scripts load so they show right after ← Back to Shift Hub or a reload. js/content.js untouched.
// v93 (1 Jan 2027): Q1 2027 clinical audit fixes (P0 FORMULARY LMWH neuraxial hold, P0 ANT-07 PAS wording, High LND-11 proposed concentrated oxytocin banner, P1 ANT-11 US IV benzos, new SYS-03 Maternal Sepsis card, P1 GYN-02 Dec 2024 RhIg update, P1 GYNB-FORMULARY AUB VTE contraindications, P2 typos/IDs, all 81 items stamped lastReviewed Jan 2027).
// v93.1 (1 Jan 2027): Group 1 clinical parity/safety fixes (stimulant/labetalol cross-warning, MgSO4 neuroprotection vs seizure dosing, promethazine IV tissue-injury warning, uterotonic gates, sepsis vs pyelo dose parity + SYS-03/FD-SYS-03 wound sync, gentamicin ABW/renal + SYS-02 enoxaparin CrCl <30, ANT-GLP1 T2DM insulin transition + tirzepatide OC backup).
const CACHE = PREFIX + 'v93.1-2027-01-01-parity-fixes';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/content.js',
  './js/display-names.js',
  './js/clinical-search.js',
  './js/review.js',
  './js/engine.js',
  './js/routine_codes.js',
  './js/flowplans.js',
  './js/sites-config.js',
  './js/site.js',
  './js/privacy-guard.js',
  './js/ap-clinical.js',
  './js/shiftlog.js',
  './js/app.js',
  './js/flow-cues.js',
  './js/ask.js',
  './css/super-coder.css',
  './super-coder.js',
  './super-coder-data.js',
  './board.html',
  './rapid-responder.html',
  './css/rapid-responder.css',
  './css/rapid-responder-entry.css',
  './js/rapid-responder.js',
  './data/code-resus-clinical-spec.json',
  './data/sim-drills-clinical-spec.json',
  './data/sim-drills-v2-additions.json',
  './css/ld-board.css',
  './js/vendor/qrcode-generator.min.js',
  './js/vendor/jsqr.min.js',
  './js/qr-share.js',
  './js/fill-empty.js',
  './js/ld-board-sites.js',
  './css/med-dictate.css',
  './css/responsive-v86.css',
  './js/med-dictate/core.js',
  './js/med-dictate/lexicon-obgyn.js',
  './js/med-dictate/site-csm.js',
  './js/med-dictate/personal-dict.js',
  './js/med-dictate/qr-svg.js',
  './js/med-dictate/site-pack.js',
  './js/med-dictate/audio-recap.js',
  './js/med-dictate/calibrator.js',
  './js/sbar-handoff.js',
  './js/ld-board.js',
  './js/handoff.js',
  './css/handoff.css',
  './js/epic-ocr.js',
  './js/board-import.js',
  './js/note-templates.js',
  './js/note-samples.js',
  './js/notes-ui.js',
  './css/notes.css',
  './js/clocks.js',
  './css/clocks.css',
  './css/board-import.css',
  './nurse.html',
  './resident.html',
  './css/resident.css',
  './hub.html',
  './css/hub.css',
  './js/org-config.js',
  './js/hub.js',
  './js/resident.js',
  './css/nurse.css',
  './js/nurse-safety-vocabulary.js',
  './js/nurse-red-flags.js',
  './js/nurse-engine.js',
  './js/nurse-flow.js',
  './js/nurse-cards.js',
  './js/nurse-protocols.js',
  './js/nurse-ui.js',
  './css/patient-education.css',
  './js/patient-education-data.js',
  './js/patient-education.js',
  './codes/code_tables.js',
  './codes/validation.js',
  './assets/display-diagrams/FD-ANT-01.png',
  './assets/display-diagrams/FD-ANT-02.png',
  './assets/display-diagrams/FD-ANT-04.png',
  './assets/display-diagrams/FD-ANT-05.png',
  './assets/display-diagrams/FD-ANT-07.png',
  './assets/display-diagrams/FD-ANT-08.png',
  './assets/display-diagrams/FD-ANT-11.png',
  './assets/display-diagrams/FD-ANT-STI.png',
  './assets/display-diagrams/FD-ANT-TRAUMA.png',
  './assets/display-diagrams/FD-ANT-UTI.png',
  './assets/display-diagrams/FD-ANT-SUD.png',
  './assets/display-diagrams/FD-ED-OB.png',
  './assets/display-diagrams/FD-GYN-01.png',
  './assets/display-diagrams/FD-GYNB-02.png',
  './assets/display-diagrams/FD-GYNB-04.png',
  './assets/display-diagrams/FD-LND-01.png',
  './assets/display-diagrams/FD-LND-02.png',
  './assets/display-diagrams/FD-LND-04.png',
  './assets/display-diagrams/FD-LND-05.png',
  './assets/display-diagrams/FD-LND-06.png',
  './assets/display-diagrams/FD-LND-09.png',
  './assets/display-diagrams/FD-LND-10.png',
  './assets/display-diagrams/FD-LND-11.png',
  './assets/display-diagrams/FD-PP-01.png',
  './assets/display-diagrams/FD-SYS-02.png',
  './assets/display-diagrams/FD-SYS-03.png',
  './assets/display-diagrams/FD-SYS-04.png',
  './assets/display-diagrams/FD-SYS-05.png',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // HTML navigations: network-first so a new deploy is seen; falls back to cache offline.
  if (e.request.mode === 'navigate') {
    // Each HTML page is cached under its own key so a visit to the Unit board or Nurse
    // section never overwrites the cached start page (used for offline fallback).
    const path = new URL(e.request.url).pathname;
    const page = path.endsWith('/nurse.html') ? './nurse.html'
      : path.endsWith('/board.html') ? './board.html'
      : path.endsWith('/rapid-responder.html') ? './rapid-responder.html'
      : path.endsWith('/resident.html') ? './resident.html'
      : path.endsWith('/hub.html') ? './hub.html'
      : path.endsWith('/showcase.html') ? './showcase.html'
      : './index.html';
    e.respondWith(fetch(e.request).then(resp => { const copy = resp.clone(); caches.open(CACHE).then(c => c.put(page, copy)); return resp; })
      .catch(() => caches.open(CACHE).then(c => c.match(page))));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request).then(resp => {
    const copy = resp.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return resp; })));
});
