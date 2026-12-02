# v48 live: Unit board, readable share/print, board/log links, Charges (30 Nov 2026)

Worktree `/workspace/obhg-triage-unit-board-2026-11-30`, branch `unit-board-2026-11-30`, from live main `522f1d5`. Released to main on the owner's go (30 Nov 2026). Cache `obhg-triage-v52-2026-11-30-ga-ap`.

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
- AP/PP "Plan / notes" is renamed "Plan" because Notes has its own field. Cache is v52-2026-11-30-ga-ap.
- Doc's converter: optional patient keys `age` and `notes` (plain strings).

## Default board: L&D + 2 South (30 Nov 2026, live)
- The default board ("My unit", no ?unit=) keeps its L&D unit exactly as it was (unit id `ld`, the same 16 rooms 212-250, data untouched). It adds "2 South (Antepartum/Postpartum)", which has 17 even-numbered rooms: 206-226 and 268-278 (228-266 skipped).
- The tabs read: All units | L&D | 2 South. A unit can now carry an optional `tab` label.
- Dictation accepts "LD 214", "2S 214", "2 South 214" and "2South 214". Compass words (North/South/East/West) shorten to N/S/E/W for every unit code.
- Rooms 212-226 are on both units. On the All tab a bare number there goes to L&D, and the preview says so (e.g. "Say 2S 214 for 2 South"). On the 2 South tab it goes to 2 South. Bare 206-210 and 268-278 go to 2 South.
- Saved layouts:
  - A device still on the old default (one L&D unit that still has every original room) gains 2 South once and is tagged `2s-2026-11-30`. Its patients stay where they were.
  - A layout with rooms removed, a renamed unit or extra units is left alone.
  - Removing 2 South later does not bring it back.
- The ?unit=large and ?unit=demo boards are unchanged. Cache is v52-2026-11-30-ga-ap.

## Default board: 2 North (L&D) + 2 South (30 Nov 2026, live)
- These are separate wings. The L&D unit is now "2 North (Labor & Delivery)": code 2N, tab "2 North". Its unit id stays `ld`, so patient keys and rooms don't change.
- Dictation for 2 North accepts 2N, 2 North, 2North and LD. 2 South accepts 2S, 2 South, 2South, AP and PP.
- Rooms 212-226 exist on both wings. On the All units tab a bare number there is refused with "Room 214 is on 2 North and 2 South. Start with the unit: say 2N 214 or 2S 214...", and nothing is saved. On a wing's tab, a bare number goes to that wing. Numbers on only one wing still resolve on their own.
- Saved layouts are upgraded once (tag `2n-2026-11-30`): rooms and patients stay put, and customized layouts are left alone.
  - The old one-unit L&D default is renamed to 2 North and gains 2 South.
  - A layout from the first 2 South release is renamed only.
  - If 2 South was removed after that release, the layout is renamed only and 2 South is not added back.
- The "previews as L&D" note from the first 2 South release is gone. The ?unit=large and ?unit=demo boards are unchanged. Cache is v52-2026-11-30-ga-ap.

## GA means antepartum on combined AP/PP units (30 Nov 2026, live)
- On a combined AP/PP unit (2 South on the default board, AP/PP on ?unit=large), a patient switches to Antepartum when a gestational age shows up in any of these places:
  - dictation
  - the GA field
  - text typed in Notes, Plan or Indication (39w2d, 34 weeks, 31 wks, 39+2, GA 30; weeks 4-44 only)
- An explicit choice always wins: AP or PP in the dictation, the AP-or-PP chips, or a delivery entry (SVD/CS/VBAC/vac). It is saved as `modeSet`, so a later GA edit never flips that patient.
- Patients with no GA still start as Postpartum. L&D units and the demo board are unchanged. Cache is v52-2026-11-30-ga-ap.


## Unit board UX (1 Dec 2026, staging only — not live until go)
- Search: typing a room number (e.g. 248) shows that room even if it is empty, on Occupied as well as All, so a new patient can be started from the card. Initials search is unchanged.
- Dictation: accepts N248, N 248, North 248, S220, South 220, and lowercase, in addition to 2N 248 / 2S 220 and the existing unit codes. N maps to 2 North (L&D), S to 2 South (AP/PP). A bare room number that is unique across units is unchanged. The hint and placeholder use the short form (N248 MW 6 cm Pit Cook out epi).
- Sticky header: a Back to rooms button sits on the Patient log / Rooms & units row and fits a 390 px iPhone width. It closes any open room detail and smooth-scrolls to the top of the board (search and room list).
- After a manual add or a confirmed dictation, the board asks “Add to patient log?” (Yes / Not now). Yes writes a Patient log row on this device from the board fields (room/unit in Clinic, initials, age, G/P, GA, status or type as diagnosis, provider and notes in Plan, disposition from Labor / AP / PP). If the same room + initials is already in today's open shift, the prompt offers to update that row instead of adding a second one. Not now changes nothing. No new network sending.
- Cache: `obhg-triage-v53-2026-12-01-board-ux`. Branch `board-fixes-2026-12-01`. Nothing pushed.


## Share with another device (1 Dec 2026, staging only — not live until go)
- Root cause: “Share data file (for another device)” AirDropped a `.json` board file (`type: obhg-ld-board`) that includes the room/unit layout and the patient entries. iOS Quick Look/Files opens that file as raw code and will not hand a `.json` to the web app.
- Default for getting the board onto another phone is now a tappable link (`board.html#board=z....`). The hash is compressed (deflate-raw) when that is shorter, never sent to a server, and is cleared from the address bar before the confirm. The other phone is asked “Import this board?” (Yes / Not now) before anything is saved. The share preview is the same readable summary as the PDF share, not JSON.
- “Import board file” (was Load shared board) still imports a received `.json` from Files, and now asks “Import this board?” first. “Save data file” remains in the share panel for that path only.
- Uncompressed `#board=` links from the prior release still work. Cache: `obhg-triage-v54-2026-12-01-share-link`. Branch `board-share-fix-2026-12-01`.


## Add-form GA and decimal EGA dictation (1 Dec 2026, staging only — not live until go)
- The empty-room “Add to room” form (tap a room number) now has a Gestational age field next to Initials. Values such as 39w2d, 39.2, or EGA 40.1 are saved on the card in the same `NwNd` form as dictated GA. Invalid days (.7–.9) are left as typed and are not treated as a gestational age.
- Dictation parses weeks.days EGA generally (not only 40.1/40.3): EGA40.1, EGA 40.3, ega 36.2, 39.6, 24.0, 41.0, 42.6, and any weeks 4–44 with days 0–6. Existing forms (40w4d, 39 weeks 2 days, 39+5, GA 38) are unchanged. Bare or EGA-prefixed values with days .7–.9 are rejected and stay in Notes.
- Cache: `obhg-triage-v55-2026-12-01-ega-decimal`. Branch `board-ega-2026-12-01`. Nothing pushed.


## Discharge button (1 Dec 2026, staging only — not live until go)
- Each occupied (or unassigned) patient card has a Discharge button at the bottom of the open card, styled as a modest danger outline, separate from other fields. The label is exactly “Discharge”.
- Tap asks “Discharge TT from room 2N 248?” (or “Discharge TT (no room)?” for unassigned) plus “This removes her from the board on this device.” Yes deletes only that patient from this device’s board and toasts “Discharged TT”. No leaves the board unchanged. Other patients, the 24-hour auto-purge, share/export, and the Patient log are untouched.
- Cache: `obhg-triage-v56-2026-12-01-discharge`. Branch `board-discharge-2026-12-01`. Nothing pushed.
