# Staged: service worker navigation cache (v60)

**Not pushed.** Waiting for a go.

## What
The service worker's network-first handler for HTML navigations stored every non-nurse page under `./index.html`. After a visit to `board.html`, the cached start page was replaced with the Unit board document. Online use is network-first, so this mainly broke **offline fallback** to the start page (and any cache match for `index.html`).

`nurse.html` was already special-cased (v25). `board.html` is now cached under its own key the same way.

## What did not change
- Clinical card content
- QR encoding, fill-empty import, or board UI
- Precache asset list (board.html was already in `ASSETS`)

## Cache
`obhg-triage-v60-2026-12-06-swnav`

## Test
`BASE=http://127.0.0.1:<port>/ node tests/sw_navigate_browser.js`
