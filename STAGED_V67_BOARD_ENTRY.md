# STAGED v67 (17 Dec 2026): Unit board entry fixes (mechanics only, local staging, NOT pushed)

Base: c84d474 (v66b). Cache: v67-2026-12-17-board-entry. js/content.js untouched (Doc owns clinical content).

## Fixes
1. Patient log "To board" keeps the unit board in use: board.html stores the preset it opened (obonc.board.unit.v1, preset name only); app.js boardUrl() uses the page's active ?unit= first, then the stored preset, and opens board.html?unit=large (default board stays plain board.html). The start page Unit board tile uses the same link.
2. Dictation takes initials first, right after the room, so "LD 9 CS 4 cm", "PP 44 CS POD 1", "PP 44 CS SVD" save initials CS. CS/DC/PPH are read as initials only when the room is empty or already holds them (so "LD 3 CS" on AB's room is still a cesarean).
3. AP/PP add form: AP / PP chips (PP preselected); the form's choice is explicit, so typing a GA no longer flips Postpartum to Antepartum.
4. "+ Add patient" in the Occupied view: pick an empty room from a sheet; its add form opens in place (no switching to All).
5. "Don't ask again this shift" on the Add to patient log question (stores the shift id only; the next shift asks again; the patient is not added).
6. Smarter dictation parser + confirm preview: spoken numbers, spelled initials, spoken room words, mishear map, Indication / Magnesium / PPD-POD / Status fields, labeled preview with highlighted auto-corrections, privacy scrub on Notes and Indication, box no longer forces capitals. Text only: no audio, no network.

## Tests
- tests/board_entry_v67_browser.js (56 checks), tests/dictation_samples_v67_browser.js (41 sample phrases: 233/233 fields), tests/board_entry_v67.test.cjs (7 static checks, in npm test).
- Updated for the new behavior: dictation_age_ga_browser.js, ega_decimal_browser.js, privacy_guardrails_browser.js (IOL/PPROM/preeclampsia now land in Indication), unit_board_browser.js (AP/PP chips); cache pins in 13 test files.
- Pre-existing failures unchanged: board_share_fix_browser, share_links_browser, nurse_cards_nb, nurse_en_browser (and run_all via nurse_cards_nb), smoke.cjs, fixes-smoke.cjs (missing 'playwright' module at base too).
