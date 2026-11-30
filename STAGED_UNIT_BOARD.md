# v48 live: Unit board, readable share/print, board/log links, Charges (30 Nov 2026)

Worktree `/workspace/obhg-triage-unit-board-2026-11-30`, branch `unit-board-2026-11-30`, from live main `522f1d5`. Released to main on the owner's go (30 Nov 2026). Cache `obhg-triage-v49-2026-11-30-dictation`.

- Unit board (board.html): units with tabs (All / LD / AP/PP ...), room search, compact empty-room tiles, AP/PP fields (status, GA or PPD/POD, key issues/meds, pending labs, plan/notes), Rooms & units editor (ranges or single rooms, add/remove units, presets), saved per device in localStorage (`ldb.layout.v1.<board>`). Patient data stays in IndexedDB.
- Presets: `?unit=demo` (101-110), `?unit=large` (L&D 1-20 + AP/PP 1-93), default (no param) unchanged. Old saved boards (bare room keys) migrate into the L&D unit.
- Share: readable PDF + plain-text message body (was: JSON data file only, which mail shows as code). Data file kept as a separate button. Print board uses a clean table.
- `#board=<base64 JSON>` / `#bundle=` on board.html and `#log=` / `#bundle=` on index.html: confirm first, hash cleared with history.replaceState, same import as the Load buttons.
- Patient log: Load shared log (adds rows, never overwrites, keeps amendment history, skips duplicates), Share log data file, Charges column (separate from CPT, last column, amend-tracked).
- Decisions 30 Nov 2026: default board stays on rooms 212-250; stale flag 8 h (was 3 h); 24 h board auto-clear unchanged; initials 2-3 letters plus an optional 1-2 digit suffix (CS2).

Tests: `npm test` (1039 + 33 pass); browser: tests/unit_board_browser.js 39/39, tests/ld_board_browser.js 18/18, tests/share_links_browser.js 20/20, tests/start/start_browser.js 92/92, nurse_en_browser 170/170.

## Dictation: age, GA and Notes (30 Nov 2026, live)
- Dictation reads age (32yo, 32 y/o, 32 year old, 32 yrs, age 32; 10-65 only) and GA (39w2d, 39 wks 2 days, 39 weeks, 39+2, GA 39; 4-44 weeks).
- Age and GA fields are on every card (L&D, AP, PP). The card header shows e.g. "32y · 2/1 · 39w2d".
- Words the parser does not recognize go into a new Notes field on the card. Later dictations add to Notes after "; " and never repeat a note.
- Initials are now only the first word after the room, so a short word later in the line is not taken as initials.
- The share text, the PDF and the print view show "Age, G/P, GA", and the details include "Notes: ...".
- AP/PP "Plan / notes" is renamed "Plan" because Notes has its own field. Cache is v49-2026-11-30-dictation.
- Doc's converter: optional patient keys `age` and `notes` (plain strings).
