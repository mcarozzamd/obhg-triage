# Local staging: Fill empty rooms only import (6 Dec 2026), cache v59-2026-12-06-fillempty

Branch `fill-empty-2026-12-06`, built from live `github/main` 2224461 (v58). Local only. **Nothing pushed; deploy script not run.** Michael must say Push first.

What changed (app mechanics only, no clinical content):
- Import board (QR Scan board, pasted link or code, Import board file, one-tap link) now opens a preview with **Fill empty rooms only** (default), **Replace whole board** and **Cancel**.
- Fill empty rooms only never touches a room that already holds a patient (same initials in the same room included). It skips a patient who is already on this board in another room (flagged "moved"), a room held by a different patient (flagged "room mismatch"), and a patient discharged on this phone in the last 24 hours (flagged "discharged, not restored").
- On-device discharge list (`state.discharged`, 24 h, never shared, cleared when the same initials are put back on the board by hand).
- Site-mismatch warning kept. Patient log is not transferred. QR encoding, Share board and Scan board are unchanged.
- Planner (pure logic, unit tested): `js/fill-empty.js`. Wiring: `js/ld-board.js` (`planImport`, `fillEmptyPayload`, `askImportBoard`, `importDecoded`, `rememberDischarge`). Markup/CSS: `board.html`, `css/ld-board.css`.

Tests: `npm test` (now includes `tests/fill_empty.test.cjs`), `tests/fill_empty_browser.js` (new), and the older `*_browser.js` files
(`NODE_OPTIONS="--require ./tests/_standalone_preload.cjs"` for all except `dea29_browser.js` and `fill_empty_browser.js`).

Preview: `cd` here, `python3 -m http.server 8961`, open http://127.0.0.1:8961/board.html?unit=large (phone width, run as the installed app for imports). Screenshots: `review-shots/`.

Known, not from this change: `tests/nurse/nurse_cards_nb.js` has a syntax error and `tests/nurse/nurse_en_browser.js` cannot find `#nurse-main` (both fail identically on v58).
