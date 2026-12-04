# Local staging: DEA-29 (4 Dec 2026), cache v57-2026-12-04-sites-qr

Branch `dec4-transfer-provider-gp-import`, local only. **Nothing pushed; deploy script not run.**

Preview: `cd` here, `python3 -m http.server 8957`, open http://127.0.0.1:8957/board.html (phone width). Run as the installed app for links to import
(`navigator.standalone`); in a plain browser tab the board shows the "Copy this link, then open your OB OnCall app and tap Import" banner instead.

Roster lists (edit one file): `js/sites-config.js`. Sites, data namespacing: `js/site.js`. QR split/assemble: `js/qr-share.js` (vendored qrcode-generator and jsQR in `js/vendor/`).

Cards (content only, in `js/content.js`): 03 post-cesarean nausea (FORMULARY), 04 trauma monitoring (ANT-TRAUMA), 05 chronic HTN discharge (ANT-04, ANT-10 row),
10 cerclage hard stop (ANT-03), 11 severe BP + magnesium (ANT-04), 12 Cook balloon (LND-03). Tests: `tests/cards_dec4_2026.test.cjs`.

Tests: `npm test` (node), `tests/dea29_browser.js` (new), and the older `*_browser.js` files run with
`NODE_OPTIONS="--require ./tests/_standalone_preload.cjs"` (they run as the installed app).

## Follow-ups (not done in this build)
- Trauma flow PDF/PNG (`build/build_ANT_TRAUMA_FLOW_2026-11-13.py`, `build/ANT-TRAUMA_FLOW_*`): on its next rebuild, apply the same 22 0/7 change
  (viability cutoff "22 0/7 wk (local policy)"; viable ≥22 0/7, previable <22 0/7). Not rebuilt now.
- Waiting on Michael: cerclage wording at exactly 24 0/7 (ANT-03), and removal of the 1-hour observation line (ANT-04 checklist).
