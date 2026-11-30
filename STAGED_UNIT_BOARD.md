# Local staging: Unit board, readable share/print, board/log links, Charges (30 Nov 2026)

Worktree `/workspace/obhg-triage-unit-board-2026-11-30`, branch `unit-board-2026-11-30`, from live main `522f1d5`. **Nothing pushed.** Michael's go is required before any push. Cache `obhg-triage-v48-2026-11-30-unitboard`.

- Unit board (board.html): units with tabs (All / LD / AP/PP ...), room search, compact empty-room tiles, AP/PP fields (status, GA or PPD/POD, key issues/meds, pending labs, plan/notes), Rooms & units editor (ranges or single rooms, add/remove units, presets), saved per device in localStorage (`ldb.layout.v1.<board>`). Patient data stays in IndexedDB.
- Presets: `?unit=demo` (101-110), `?unit=large` (L&D 1-20 + AP/PP 1-93), default (no param) unchanged. Old saved boards (bare room keys) migrate into the L&D unit.
- Share: readable PDF + plain-text message body (was: JSON data file only, which mail shows as code). Data file kept as a separate button. Print board uses a clean table.
- `#board=<base64 JSON>` / `#bundle=` on board.html and `#log=` / `#bundle=` on index.html: confirm first, hash cleared with history.replaceState, same import as the Load buttons.
- Patient log: Load shared log (adds rows, never overwrites, keeps amendment history, skips duplicates), Share log data file, Charges column (separate from CPT, last column, amend-tracked).
- Unchanged by design: 3 h stale flag, 24 h board auto-clear, 2-3 letter initials rule.

Tests: `npm test` (1039 + 33 pass); browser: tests/unit_board_browser.js 39/39, tests/ld_board_browser.js 18/18, tests/share_links_browser.js 20/20, tests/start/start_browser.js 92/92, nurse_en_browser 170/170.
