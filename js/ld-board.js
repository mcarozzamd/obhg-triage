/* Unit board (L&D, antepartum, postpartum): patient data in local IndexedDB only; room layout in localStorage; share is user-initiated. */

const SITES = self.LD_BOARD_SITES;
const PG = self.PrivacyGuard; // js/privacy-guard.js (v66): initials only, no other identifiers
const FE = self.FillEmpty; // js/fill-empty.js: Fill empty rooms only planner and the 24-hour discharge list
const EXAMPLES = self.LD_BOARD_EXAMPLES;
const CHECKOUT_TIMES = ["21:00", "02:00"];
const STALE_H = 8; // 30 Nov 2026: stale after 8 hours (was 3)
const PURGE_H = 24;
const PROVIDERS = ["hospitalist", "CNM", "private"];
/* Site (program): which roster and which stored data this device uses (sites.js, sites-config.js). */
const PROG = self.OBSites ? self.OBSites.current() : { id: "default", name: "", hospitalists: [], midwives: [], privateClinics: [] };
const NS = k => (self.OBSites ? self.OBSites.ns(k) : k);
/* Provider as shown on cards, the board PDF and the log: "hospitalist (Dr. Ledley)", "CNM (Wyatt)", "private (Dr. Scales)" (clinic kept in the data, not shown). */
function provLabel(p) {
  return self.OBSites ? self.OBSites.providerLabel(p) : (p && p.provider) || "";
}
/* G/P as the card shows it: 2/1. Accepts 2/1, 2-1, 2 1, G2P1 and G2. */
function normalizeGp(raw) {
  const t = String(raw == null ? "" : raw).trim();
  if (!t) return "";
  let m = t.match(/^(\d{1,2})\s*[\/\-\s]\s*(\d{1,2})$/);
  if (m) return (+m[1]) + "/" + (+m[2]);
  const SLg = self.ShiftLog;
  return SLg && SLg.normalizeGP ? SLg.normalizeGP(t) : "";
}
const TZ = "America/Chicago";
const SHARE_DISCLAIMER = "only use encrypted, hospital-approved email or Bluetooth functions like iPhone AirDrop";
const DB_NAME = "obhg-ld-board";
const DB_STORE = "boards";

const params = new URLSearchParams(location.search);
// ?unit=<preset> (or the older ?site=<id>) opens that board; unknown names fall back to the default board.
const PRESET_ALIASES = { "large": "large", "large-unit": "large", "demo": "demo", "unit": "unit" };
const reqSite = String(params.get("unit") || params.get("site") || "unit").toLowerCase();
const siteId = SITES[PRESET_ALIASES[reqSite] || reqSite] ? (PRESET_ALIASES[reqSite] || reqSite) : "unit";
const SITE = SITES[siteId];
const EXAMPLE = EXAMPLES[siteId] || EXAMPLES.unit || {};
const STORAGE_KEY = NS("ldb.v2." + siteId);
/* v67: remember which unit board this phone uses (a preset name only, no patient data) so the Patient log's
   "To board" and the start page open the same board (?unit=large stays on the Large unit). */
try { localStorage.setItem(NS("obonc.board.unit.v1"), siteId); } catch (e) { /* storage unavailable */ }

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function idbOp(mode, fn) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, mode);
    const store = tx.objectStore(DB_STORE);
    let req;
    try { req = fn(store); } catch (e) { db.close(); reject(e); return; }
    tx.oncomplete = () => { const val = req ? req.result : undefined; db.close(); resolve(val); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  }));
}
function idbGet(key) { return idbOp("readonly", store => store.get(key)); }
function idbSet(key, value) { return idbOp("readwrite", store => store.put(value, key)); }
function idbDel(key) { return idbOp("readwrite", store => store.delete(key)); }

/* ---------- Units and rooms (layout saved per device in localStorage; no patient data in it) ---------- */
const LAYOUT_KEY = NS("ldb.layout.v1." + siteId);
const KIND_LABEL = { ld: "Labor & Delivery", ap: "Antepartum", pp: "Postpartum", appp: "Antepartum / Postpartum (combined)" };
const KIND_CODE = { ld: "LD", ap: "AP", pp: "PP", appp: "AP/PP" };
const KIND_MODES = { ld: ["labor", "postpartum", "antepartum"], ap: ["antepartum"], pp: ["postpartum"], appp: ["antepartum", "postpartum"] };
const MAX_ROOMS_PER_UNIT = 300;
function parseRooms(spec) {
  const list = Array.isArray(spec) ? spec.map(String) : String(spec == null ? "" : spec).split(/[,\s;]+/);
  const out = [];
  const push = r => { r = String(r).trim(); if (r && out.indexOf(r) < 0 && out.length < MAX_ROOMS_PER_UNIT) out.push(r); };
  for (const raw of list) {
    const tok = String(raw).trim();
    if (!tok) continue;
    const m = tok.match(/^(\d{1,4})\s*[-–]\s*(\d{1,4})$/);
    if (m) {
      let a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      if (a > b) { const x = a; a = b; b = x; }
      for (let i = a; i <= b && out.length < MAX_ROOMS_PER_UNIT; i++) push(String(i));
    } else if (/^[A-Za-z0-9]{1,6}$/.test(tok)) push(tok.toUpperCase());
  }
  return out;
}
function roomsToSpec(rooms) {
  const parts = [];
  let i = 0;
  const arr = (rooms || []).map(String);
  while (i < arr.length) {
    const a = arr[i];
    if (/^\d+$/.test(a)) {
      let j = i;
      while (j + 1 < arr.length && /^\d+$/.test(arr[j + 1]) && parseInt(arr[j + 1], 10) === parseInt(arr[j], 10) + 1) j++;
      parts.push(j > i ? (a + "-" + arr[j]) : a);
      i = j + 1;
    } else { parts.push(a); i++; }
  }
  return parts.join(", ");
}
function normUnit(u, i) {
  const kind = KIND_MODES[u && u.kind] ? u.kind : "ld";
  return {
    id: String((u && u.id) || ("u" + (i + 1))).replace(/[^a-z0-9_-]/gi, "").toLowerCase() || ("u" + (i + 1)),
    name: String((u && u.name) || KIND_LABEL[kind]).slice(0, 40),
    code: String((u && u.code) || KIND_CODE[kind]).slice(0, 8).toUpperCase(),
    kind: kind,
    tab: String((u && u.tab) || "").slice(0, 16),
    rooms: parseRooms(u && u.rooms)
  };
}
function normLayout(units) {
  const seen = {};
  return (units || []).map(normUnit).map(u => {
    let id = u.id, n = 2;
    while (seen[id]) id = u.id + "-" + (n++);
    seen[id] = 1;
    u.id = id;
    return u;
  });
}
function defaultLayoutFor(site) {
  if (site && site.units && site.units.length) return normLayout(site.units);
  const rooms = ((site && site.rooms) || []).map(String);
  for (const r of ((site && site.antepartumRooms) || []).map(String)) if (rooms.indexOf(r) < 0) rooms.push(r);
  return normLayout([{ id: "ld", name: "Labor & Delivery", code: "LD", kind: "ld", rooms: rooms }]);
}
let layoutTags = [];
/* One-time upgrade of a saved layout that is still the old default (one L&D unit with every original room).
   Adds the new unit(s) and never removes rooms, so patients stay where they are. Customized layouts are left alone. */
function upgradeLayout(units, tags) {
  const up = SITE && SITE.layoutUpgrade;
  if (!up || tags.indexOf(up.tag) >= 0) return null;
  const ld = units[0];
  const pristineLd = ld && ld.id === "ld" && ld.kind === "ld" && ld.name === "Labor & Delivery" && ld.code === "LD" &&
    (!ld.tab || ld.tab === "L&D") && up.ldRooms.every(r => ld.rooms.indexOf(String(r)) >= 0);
  if (!pristineLd) return null;
  let out;
  if (units.length === 1) out = tags.indexOf("2s-2026-11-30") >= 0 ? units.slice()   // 2 South removed on purpose: rename only
    : units.concat(JSON.parse(JSON.stringify(up.south)));                                   // old one-unit default
  else if (units.length === 2 && units[1].id === up.south.id && units[1].code === up.south.code &&
    units[1].name === up.south.name && units[1].kind === up.south.kind) out = units.slice(); // first 2 South release
  else return null;
  out[0] = Object.assign({}, ld, up.ld);
  return normLayout(out);
}
/* Rooms added to a preset after people saved its layout (e.g. 2S 280). Added once per tag, in number order; nothing is removed. */
function addLaterRooms(units, tags) {
  const adds = (SITE && SITE.roomAdds) || [];
  let changed = false;
  const out = units.map(u => Object.assign({}, u, { rooms: u.rooms.slice() }));
  for (const a of adds) {
    if (tags.indexOf(a.tag) >= 0) continue;
    const u = out.find(x => x.id === a.unit && x.code === a.code);
    if (!u) continue;
    for (const r of a.rooms) {
      if (u.rooms.indexOf(r) >= 0) continue;
      let i = u.rooms.findIndex(x => /^\d+$/.test(x) && +x > +r);
      if (i < 0) i = u.rooms.length;
      u.rooms.splice(i, 0, r); changed = true;
    }
    tags.push(a.tag); changed = true;
  }
  return changed ? out : null;
}
function loadLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) {
      const l = JSON.parse(raw);
      if (l && Array.isArray(l.units) && l.units.length) {
        layoutTags = Array.isArray(l.tags) ? l.tags.map(String) : [];
        let units = normLayout(l.units);
        const added = addLaterRooms(units, layoutTags);
        if (added) { units = added; try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, site: siteId, units: units, tags: layoutTags })); } catch (e) {} }
        const up = upgradeLayout(units, layoutTags);
        if (up) {
          layoutTags.push(SITE.layoutUpgrade.tag);
          try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, site: siteId, units: up, tags: layoutTags })); } catch (e) {}
          return up;
        }
        return units;
      }
    }
  } catch (e) { /* storage unavailable or bad JSON: use the default */ }
  if (SITE && SITE.layoutUpgrade) layoutTags = [SITE.layoutUpgrade.tag];
  if (SITE && SITE.roomAdds) SITE.roomAdds.forEach(a => layoutTags.push(a.tag));
  return defaultLayoutFor(SITE);
}
function saveLayout() {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, site: siteId, units: layout, tags: layoutTags })); } catch (e) {}
}
let layout = loadLayout();
function unitById(id) { return layout.find(u => u.id === id) || null; }
function ldUnit() { return layout.find(u => u.kind === "ld") || layout[0]; }
function keyOf(unitId, room) { return unitId + ":" + room; }
function splitKey(k) {
  k = String(k || "");
  const i = k.indexOf(":");
  return i < 0 ? { unit: "", room: k } : { unit: k.slice(0, i), room: k.slice(i + 1) };
}
function unitOfKey(k) { return unitById(splitKey(k).unit); }
/* Triage rooms added 24 Dec 2026 (Mike): stored as TR1 / TR2 (room keys unchanged style), shown as "Tr 1" / "Tr 2". */
const ROOM_DISPLAY = { TR1: "Tr 1", TR2: "Tr 2" };
function dispRoom(r) { r = String(r == null ? "" : r); return ROOM_DISPLAY[r.toUpperCase()] || r; }
function isConsultKey(k) { return String(k || "").indexOf("consult:") === 0; }
function consultLabel(k) { return String(k || "").replace(/^consult:/, ""); }
function roomLabel(k, withUnit) {
  if (isConsultKey(k)) return consultLabel(k);
  const s = splitKey(k);
  const u = unitById(s.unit);
  return (withUnit && u && layout.length > 1) ? (u.code + " " + dispRoom(s.room)) : dispRoom(s.room);
}
function unitKeys(u) { return u.rooms.map(r => keyOf(u.id, r)); }


let state = emptyState();
let view = params.get("view") || "occupied";
let addRoomKey = ""; /* v67: empty room picked with "+ Add patient" (shown open in the Occupied view until filled) */
let expandAll = params.get("expand") === "1";
let boardTeach = null;
let pendingParse = null;
let searchQ = "";
let activeUnit = (function () {
  const t = params.get("tab");
  if (t) return t.toLowerCase();
  try { return sessionStorage.getItem("ldb.tab." + siteId) || "all"; } catch (e) { return "all"; }
})();

function emptyState() {
  return { site: siteId, schema: 2, savedAt: null, example: false, asOf: null, patients: {}, unassigned: [], discharged: [] };
}
function realNow() { return new Date(); }
function clock() { return (state.example && state.asOf) ? new Date(state.asOf) : realNow(); }
function iso(d) { return d.toISOString(); }
function parseISO(s) { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; }
function hoursAgo(ts, now) {
  const d = parseISO(ts);
  return d ? (now.getTime() - d.getTime()) / 3600000 : null;
}
function isStale(ts, now) { const h = hoursAgo(ts, now); return h != null && h > STALE_H; }
function isDueAt(ts, now) { const d = parseISO(ts); return d && d.getTime() <= now.getTime(); }
function isImminent(ts, now, hours) {
  const d = parseISO(ts);
  if (!d) return false;
  const h = (d.getTime() - now.getTime()) / 3600000;
  return h > 0 && h <= hours;
}
function fmtTime(ts) {
  const d = parseISO(ts);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: false }).format(d);
  } catch (e) { return d.toTimeString().slice(0, 5); }
}
function fmtDateTime(ts) {
  const d = parseISO(ts);
  if (!d) return "";
  // v66: real boards show the time of day only (no calendar date on anything patient-linked); example boards keep the demo date.
  if (!(typeof state !== "undefined" && state && state.example)) { const t = fmtTime(ts); return t ? t + " CT" : ""; }
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric",
      year: "numeric", hour: "numeric", minute: "2-digit", hour12: false }).format(d) + " CT";
  } catch (e) { return d.toString(); }
}
function roomList() {
  const out = [];
  for (const u of layout) for (const k of unitKeys(u)) out.push(k);
  return out;
}
/* Old boards keyed patients by bare room number ("212"); those move into the L&D unit ("ld:212"). */
function migratePatients(patients, noAdd) {
  const out = {};
  const ld = ldUnit();
  let changed = false;
  for (const k of Object.keys(patients || {})) {
    const p = patients[k];
    if (!p) continue;
    if (k.indexOf(":") >= 0) { out[k] = p; continue; }
    const room = String(k);
    if (ld.rooms.indexOf(room) < 0 && !noAdd) { ld.rooms.push(room); changed = true; }
    out[keyOf(ld.id, room)] = p;
  }
  if (changed) saveLayout();
  return out;
}
/* Patients whose room is no longer on the layout are kept, as unassigned, never dropped. */
function sweepOrphans() {
  const keys = new Set(roomList());
  let moved = 0;
  for (const k of Object.keys(state.patients || {})) {
    if (keys.has(k) || isConsultKey(k)) continue;
    const p = state.patients[k];
    delete state.patients[k];
    if (!p) continue;
    const s = splitKey(k);
    const u = unitById(s.unit);
    p.next_step = [p.next_step, "Was in " + ((u ? u.code : s.unit.toUpperCase()) + " " + s.room).trim() + " (room removed from layout)"].filter(Boolean).join("; ");
    state.unassigned = state.unassigned || [];
    state.unassigned.push(p);
    moved++;
  }
  return moved;
}
function patientAt(room) { return state.patients[String(room)] || null; }
function allPatients() {
  const out = [];
  for (const r of roomList()) {
    const p = patientAt(r);
    if (p) out.push(Object.assign({ room: String(r) }, p));
  }
  for (const k of Object.keys(state.patients || {})) {
    if (isConsultKey(k) && state.patients[k]) out.push(Object.assign({ room: k }, state.patients[k]));
  }
  for (const p of state.unassigned || []) out.push(Object.assign({ room: "", unassigned: true }, p));
  return out;
}
function enabledItems(mode) {
  const list = ((SITE.checklist || {})[mode] || []);
  return list.filter(i => i && i.id && i.enabled !== false);
}
function fget(p, id) {
  const f = (p && p.fields) ? p.fields[id] : null;
  if (!f) return { value: "", updated: null };
  if (typeof f === "string") return { value: f, updated: p.updated || null };
  return { value: f.value || "", updated: f.updated || null };
}
function optionLabel(id, opt) {
  const map = { pos: "GBS+", neg: "GBS−", unknown: "Unknown", yes: "Yes", no: "No",
    in: "In", out: "Out", requested: "Requested", immune: "Immune", nonimmune: "Nonimmune" };
  if (id === "cook") return "Cook " + opt;
  if (id === "rh") return opt === "pos" ? "Rh+" : (opt === "neg" ? "Rh−" : opt);
  if (id === "unit_status") return ({ stable: "Stable", watch: "Watch closely", "dc-today": "Discharge today", "dc-pending": "Discharge pending" })[opt] || opt;
  if (id === "__mode") return ({ labor: "Labor", antepartum: "Antepartum", postpartum: "Postpartum" })[opt] || opt;
  return map[opt] || opt;
}
function fieldSummary(p) {
  const bits = [];
  const exam = fget(p, "exam").value;
  const oxy = fget(p, "oxytocin").value;
  const cook = fget(p, "cook").value;
  const epi = fget(p, "epidural").value;
  const route = fget(p, "delivery_route").value;
  const time = fget(p, "delivery_time").value;
  const who = fget(p, "who_delivered").value;
  const eblN = String(fget(p, "ebl").value || "").replace(/\D/g, "");
  if (exam) bits.push(exam);
  if (oxy) bits.push(oxy === "on" ? "oxytocin" : ("oxytocin " + oxy));
  if (cook) bits.push("Cook " + cook);
  if (epi) bits.push("epi " + epi);
  if (route) bits.push([route, time, who].filter(Boolean).join(" · "));
  if (eblN) bits.push("EBL " + eblN);
  const st = fget(p, "unit_status").value;
  const ppd = fget(p, "ppd").value;
  const issues = fget(p, "issues").value;
  const labs = fget(p, "labs").value;
  if (ppd) bits.push(ppd);
  if (st) bits.push(optionLabel("unit_status", st));
  if (issues) bits.push(issues);
  if (labs) bits.push("labs: " + labs);
  if (p.next_due) bits.push("due " + fmtTime(p.next_due));
  return bits.join(" · ");
}

function applyLoaded(s) {
  const saved = parseISO(s && s.savedAt);
  if (saved && (realNow() - saved) / 3600000 > PURGE_H) {
    state = emptyState();
    return "purged";
  }
  state = Object.assign(emptyState(), s || {});
  state.patients = migratePatients(state.patients || {});
  state.schema = 2;
  state.unassigned = state.unassigned || [];
  state.discharged = FE ? FE.pruneDischarged(state.discharged, iso(realNow())) : [];
  sweepOrphans();
  return "loaded";
}
async function loadState() {
  try {
    const rec = await idbGet(STORAGE_KEY);
    if (rec) {
      const status = applyLoaded(rec);
      if (status === "purged") { try { await idbDel(STORAGE_KEY); } catch (e) {} }
      return status;
    }
  } catch (e) { /* fall through to localStorage migration */ }
  let raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
  if (raw) {
    try {
      const s = JSON.parse(raw);
      const status = applyLoaded(s);
      if (status === "purged") {
        try { localStorage.removeItem(STORAGE_KEY); } catch (e2) {}
        try { await idbDel(STORAGE_KEY); } catch (e3) {}
        return "purged";
      }
      await saveState();
      try { localStorage.removeItem(STORAGE_KEY); } catch (e2) {}
      return "loaded";
    } catch (e) { state = emptyState(); }
  }
  return "empty";
}
async function saveState() {
  state.savedAt = iso(realNow());
  state.site = siteId;
  try { await idbSet(STORAGE_KEY, JSON.parse(JSON.stringify(state))); }
  catch (e) { /* quota or private mode */ }
}
function seedExample() {
  const ex = JSON.parse(JSON.stringify(EXAMPLE));
  state = {
    site: siteId,
    schema: 2,
    savedAt: iso(realNow()),
    example: true,
    asOf: ex.as_of,
    patients: migratePatients(ex.patients || {}, true),
    unassigned: ex.unassigned || []
  };
  sweepOrphans();
  for (const k of Object.keys(state.patients)) {
    if (!state.patients[k]) delete state.patients[k];
  }
  saveState();
}

function gapsFor(p, now) {
  const gaps = [];
  if (!p) return gaps;
  if (p.unassigned || !p.room) gaps.push({ kind: "gap", text: "Missing room number" });
  if (isStale(p.updated, now)) {
    const h = hoursAgo(p.updated, now);
    gaps.push({ kind: "stale", text: "Stale: last update " + fmtTime(p.updated) + " (" + h.toFixed(1) + " h ago)" });
  }
  const dues = Array.from(p.due_items || []);
  if (p.next_due && !dues.some(x => x.due === p.next_due)) {
    dues.push({ label: p.next_step ? String(p.next_step).split(";")[0] : "Due item", due: p.next_due });
  }
  const seen = new Set();
  for (const d of dues) {
    if (!d || !d.due || seen.has(d.due + d.label)) continue;
    seen.add(d.due + d.label);
    if (isDueAt(d.due, now)) gaps.push({ kind: "due", text: "Due " + fmtTime(d.due) + ": " + d.label });
    else if (isImminent(d.due, now, 12)) gaps.push({ kind: "due", text: "Upcoming " + fmtTime(d.due) + ": " + d.label });
  }
  const mode = p.mode || "labor";
  const items = enabledItems(mode);
  const byId = {};
  items.forEach(i => { byId[i.id] = i; });
  if (byId.gbs && !fget(p, "gbs").value) gaps.push({ kind: "gap", text: "Missing GBS" });
  if (byId.abx) {
    const g = fget(p, "gbs").value;
    if ((g === "pos" || g === "unknown") && !fget(p, "abx").value) gaps.push({ kind: "gap", text: "Missing antibiotics" });
  }
  if (byId.rh && !fget(p, "rh").value) gaps.push({ kind: "gap", text: "Missing Rh / RhIG" });
  if (byId.rhig && fget(p, "rh").value === "neg" && !fget(p, "rhig").value) {
    gaps.push({ kind: "gap", text: "Missing RhIG" });
  }
  if (byId.rubella && !fget(p, "rubella").value) gaps.push({ kind: "gap", text: "Missing rubella" });
  if (byId.vte && !fget(p, "vte").value) gaps.push({ kind: "gap", text: "No VTE plan" });
  const delivered = mode === "postpartum" || !!fget(p, "delivery_route").value;
  if (byId.who_delivered && delivered && !fget(p, "who_delivered").value) {
    gaps.push({ kind: "gap", text: "Missing who delivered" });
  }
  const skip = { gbs: 1, abx: 1, rh: 1, rhig: 1, rubella: 1, vte: 1, who_delivered: 1 };
  for (const it of items) {
    if (it.gapIfEmpty && !skip[it.id] && !fget(p, it.id).value) {
      gaps.push({ kind: "gap", text: "Missing " + (it.label || it.id) });
    }
  }
  return gaps;
}

const DICT_STOP = /^(?:is|the|a|an|on|in|out|at|and|with|has|will|called|named|epi|pit|cook|miso|gbs|svd|ebl|qbl|here|to|of|was|dr|doctor|rn|nurse|private|hospitalist|cnm|midwife|vac|cs|nitrous|practitioner|np|pa)$/i;
/* Provider words in a dictation: "hospitalist Ledley", "CNM Wyatt", "midwife Wyatt", "private Scales", "Genesis Scales", "Dr. Greathouse".
   Names are matched (allowing small slips) against the selected site's roster; a name that is not on it is kept as Other with the spoken name. */
function parseProvider(result) {
  const OB = self.OBSites;
  const words = String(result._s || "").split(" ").filter(Boolean);
  if (!words.length) return;
  const clean = w => String(w).replace(/[^A-Za-z]/g, "").toLowerCase();
  let typeIdx = -1, type = "";
  for (let i = 0; i < words.length && typeIdx < 0; i++) {
    const t = clean(words[i]);
    if (/^(hospitalist|obhg|doc|cnm|midwife|midwives|private|pvt|community)$/.test(t)) {
      typeIdx = i;
      type = (t === "cnm" || t.indexOf("midwi") === 0) ? "CNM" : ((t === "private" || t === "pvt" || t === "community") ? "private" : "hospitalist");
    }
  }
  const used = new Set();
  let hit = OB ? OB.matchWords(words.map((w, i) => (i === typeIdx ? "" : w)), PROG, type || undefined) : null;
  if (hit && type && !hit.clinicOnly && hit.type !== type && !OB.matchWords([words[hit.words[0]]], PROG, type)) type = hit.type;
  let name = "", clinic = "", other = false, ptype = type;
  if (hit) {
    ptype = type && (hit.clinicOnly || hit.type === type) ? type : hit.type;
    name = hit.name; clinic = hit.clinic || "";
    hit.words.forEach(i => { used.add(i); if (i > 0 && /^(dr|dr\.|doctor)$/i.test(words[i - 1])) used.add(i - 1); });
    if (hit.clinic && !hit.clinicOnly) {
      // The clinic's own name spoken beside the physician ("Genesis Scales", "Women's Health Care Dr. Jaya") is used up too.
      const cw = hit.clinic.split(/[\s,]+/).map(OB.norm).filter(Boolean);
      let k = Math.min.apply(null, hit.words) - 1;
      if (k >= 0 && /^(dr|dr\.|doctor)$/i.test(words[k])) k--;
      for (; k >= 0 && (cw.indexOf(OB.norm(words[k])) >= 0 || OB.norm(words[k]) === "and"); k--) used.add(k);
      k = Math.max.apply(null, hit.words) + 1;
      for (; k < words.length && cw.indexOf(OB.norm(words[k])) >= 0; k++) used.add(k);
    }
  } else if (typeIdx >= 0) {
    let j = typeIdx + 1, sawDr = false;
    while (j < words.length && /^(dr|dr\.|doctor|is|named)$/i.test(words[j])) { if (/^(dr|dr\.|doctor)$/i.test(words[j])) sawDr = true; used.add(j); j++; }
    const w = words[j] || "";
    if (/^[A-Za-z][A-Za-z'\-]{2,24}$/.test(w) && !DICT_STOP.test(w) && (sawDr || /^[A-Z]/.test(w))) {
      const nm = w.charAt(0).toUpperCase() + w.slice(1);
      name = type === "CNM" ? nm + ", CNM" : "Dr. " + nm;
      other = true; used.add(j);
    } else for (let k = typeIdx + 1; k < j; k++) used.delete(k);
  }
  if (typeIdx < 0 && !hit) return;
  if (typeIdx >= 0) used.add(typeIdx);
  result._s = words.filter((_, i) => !used.has(i)).join(" ");
  result.applied.provider = ptype || "hospitalist";
  if (name) result.applied.provider_name = name;
  if (clinic) result.applied.provider_clinic = clinic;
  if (other) result.applied.provider_other = true;
  const who = [clinic, name].filter(Boolean).join(" \u2014 ");
  result.tokens.push("Provider " + result.applied.provider + (who ? " \u00b7 " + who : "") + (other ? " (Other)" : ""));
}

/* ---------- v67 dictation post-correction (17 Dec 2026) ----------
   Text only. The phone keyboard (typing, or its own mic) puts text in the box; these rules clean up how OB shorthand is
   spoken or misheard before it is parsed. No audio is handled here and nothing leaves the phone. Every correction that
   changes what was heard is listed on the confirm preview ("heard 'happy' -> epidural") so mistakes are caught before saving.
   The vocabulary and mishear map are board mechanics; Doc may review the wording. */
const DICT_NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const DICT_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const DICT_GP_WORD = { to: 2, too: 2, two: 2, won: 1, one: 1, for: 4, four: 4, ate: 8, oh: 0, zero: 0 };
/* A word right after one of these is a person's name (Dr. Cook, nurse Maggie), never a clinical word. */
const DICT_NAME_CUE = /^(?:dr\.?|doctor|nurse|rn|cnm|midwife|hospitalist|private|np|pa)$/i;
/* Spoken numbers: "thirty nine and two" -> "39 and 2", "six ninety minus one" -> "6 90 minus 1", "eight hundred" -> "800". */
function dictSpokenNumbers(s, fixes) {
  const toks = s.split(" ");
  const lw = w => String(w == null ? "" : w).toLowerCase();
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const t = lw(toks[i]);
    let val = null, j = i;
    if (DICT_TENS[t] != null) { val = DICT_TENS[t]; j = i + 1; const u = DICT_NUM[lw(toks[j])]; if (u != null && u > 0 && u < 10) { val += u; j++; } }
    else if (DICT_NUM[t] != null) { val = DICT_NUM[t]; j = i + 1; }
    if (val == null || DICT_NAME_CUE.test(lw(toks[i - 1]))) { out.push(toks[i]); continue; }
    if (lw(toks[j]) === "hundred" && val > 0 && val < 100) {
      val *= 100; j++;
      let k = j + (lw(toks[j]) === "and" ? 1 : 0), add = null;
      if (DICT_TENS[lw(toks[k])] != null) { add = DICT_TENS[lw(toks[k])]; k++; const u = DICT_NUM[lw(toks[k])]; if (u != null && u > 0 && u < 10) { add += u; k++; } }
      else if (DICT_NUM[lw(toks[k])] > 0) { add = DICT_NUM[lw(toks[k])]; k++; }
      if (add != null) { val += add; j = k; }
    } else if (lw(toks[j]) === "thousand" && val > 0 && val < 100) { val *= 1000; j++; }
    fixes.push({ heard: toks.slice(i, j).join(" "), as: String(val), kind: "number" });
    out.push(String(val));
    i = j - 1;
  }
  return out.join(" ");
}
/* Spoken unit words before the room number: "labor 7" / "L and D 7" -> LD 7, "Antepartum 12" -> AP 12, "Postpartum 22" -> PP 22. */
const DICT_UNIT_WORDS = [
  [/^(?:labou?r\s+(?:and|&|n)\s+delivery|labou?r|l\s+(?:and|n)\s+d)\s+(?=\d)/i, "LD "],
  [/^ante[\s\-]?partum\s+(?=\d)/i, "AP "],
  [/^post[\s\-]?partum\s+(?=\d)/i, "PP "]
];
/* OB vocabulary and mishear map. Applied after the room and initials are taken, case-insensitive, in this order.
   to: the word the parser reads. quiet: standard shorthand for the same thing (not flagged on the preview). */
const DICT_FIXES = [
  { re: /\b(?:strong|serum)\b(?=\s+(?:at\s+)?\d)/gi, to: "SROM" },
  { re: /\b(?:ess\s+rom|shrom|s[\s.\-]*r[\s.\-]*o[\s.\-]*m)\b/gi, to: "SROM" },
  { re: /\b(?:pee\s+prom|p[\s.\-]*p[\s.\-]*r[\s.\-]*o[\s.\-]*m)\b/gi, to: "PPROM" },
  { re: /\bp[\s.\-]*r[\s.\-]*o[\s.\-]*m\b/gi, to: "PROM" },
  { re: /\bpre[\s\-]*(?:e|ee|eclampsia|eclamsia|eclamcia)\b|\bpree\b/gi, to: "preeclampsia", quiet: /^pre[\s\-]*(?:e|eclampsia)$/i },
  { re: /\bmag(?:nesium)?(?:\s+sul(?:f|ph)ate)?\b|\bmaggie\b/gi, to: "magnesium", quiet: /^mag(?:nesium)?(?:\s+sul(?:f|ph)ate)?$/i },
  { re: /\bhappy\b|\bepp(?:y|ie)\b|\be\s?p\s?i\b|\bepidural\b/gi, to: "epidural", quiet: /^(?:epi|epidural)$/i },
  { re: /\bpit(?:ocin)?\s+taken\b|\bpit\s+to\s+sin\b|\bpitted\b|\bpitocin\b|\boxytocin\b|\bpitt?s?\b/gi, to: "pitocin", quiet: /^(?:pit|pitocin|oxytocin)$/i },
  { re: /\bg[\s.\-]?b[\s.\-]?s\b|\bjee\s+bee\s+ess\b/gi, to: "GBS" },
  { re: /\bGBS\s*(?:pause|paws|poss?|positive|plus|\+)(?![A-Za-z0-9])/gi, to: "GBS positive", quiet: /^gbs\s*(?:pos|positive|plus|\+)$/i },
  { re: /\bGBS\s*(?:neg|negative|neck|minus|-)(?![A-Za-z0-9])/gi, to: "GBS negative", quiet: /^gbs\s*(?:neg|negative|minus|-)$/i },
  { re: /\b(?:positive|pos)\s+GBS\b/gi, to: "GBS positive", quiet: /./ },
  { re: /\b(?:negative|neg)\s+GBS\b/gi, to: "GBS negative", quiet: /./ },
  { re: /\bcooke?\s+(?:balloon|catheter)\b|\bcooke\b/gi, to: "cook", quiet: /^cook\s+(?:balloon|catheter)$/i },
  { re: /\b(?:c|see|sea)[\s\-]*sections?\b|\bc[\s\-]?sec\b|\bc(?:a)?esarean(?:\s+section)?\b/gi, to: "cesarean", quiet: /^(?:c[\s\-]*sections?|c[\s\-]?sec|c(?:a)?esarean(?:\s+section)?)$/i },
  { re: /\bs\s+v\s+d\b|\bspontaneous\s+vaginal(?:\s+delivery)?\b/gi, to: "SVD", quiet: /^spontaneous/i },
  { re: /\bv(?:ee)?[\s\-]?ba(?:c|ck)\b/gi, to: "VBAC", quiet: /^v[\s\-]?bac$/i },
  { re: /\bp\s+p\s+d\b|\bpost[\s\-]*partum\s+day\b/gi, to: "PPD", quiet: /^post/i },
  { re: /\bp\s+o\s+d\b|\bpost[\s\-]*op(?:erative)?\s+day\b/gi, to: "POD", quiet: /^post/i },
  { re: /\bcentimet(?:er|re)s?\b/gi, to: "cm", quiet: /./ },
  { re: /\bpercent\b/gi, to: "%", quiet: /./ },
  { re: /(\d)\s*\b(?:over|slash)\b\s*(?=[\d+\-]|minus|plus)/gi, to: (m, d) => d + "/", quiet: /./, glue: true },
  { re: /\bminus\s*(?=\d)/gi, to: "-", quiet: /./, glue: true },
  { re: /\bplus\s*(?=\d)/gi, to: "+", quiet: /./, glue: true },
  // G/P said aloud: "G to P one", "gee too pee one", "gee won pee oh", "G two P one" -> G2 P1
  { re: /\b(?:g|gee|jee|gravida)\s*(to|too|two|won|one|for|four|ate|oh|zero|\d{1,2})\b\s*,?\s*(?:p|pee|para)\s*(to|too|two|won|one|for|four|ate|oh|zero|\d{1,2})(?![A-Za-z0-9])/gi,
    to: (m, a, b) => "G" + (DICT_GP_WORD[a.toLowerCase()] != null ? DICT_GP_WORD[a.toLowerCase()] : +a) + " P" + (DICT_GP_WORD[b.toLowerCase()] != null ? DICT_GP_WORD[b.toLowerCase()] : +b),
    quiet: /^(?:g|gravida)\s*\d{1,2}\s*,?\s*(?:p|para)\s*\d{1,2}$/i }
];
function dictPrevWord(str, off) { const w = str.slice(0, off).trim().split(" "); return w[w.length - 1] || ""; }
function dictApplyFixes(s, fixes) {
  for (const rule of DICT_FIXES) {
    s = s.replace(rule.re, function () {
      const args = Array.prototype.slice.call(arguments);
      const m = args[0], str = args[args.length - 1], off = args[args.length - 2];
      if (DICT_NAME_CUE.test(dictPrevWord(str, off))) return m;
      const to = typeof rule.to === "function" ? rule.to.apply(null, args) : rule.to;
      const heard = m.trim().replace(/\s+/g, " ");
      if (heard.toLowerCase() !== String(to).toLowerCase() && !(rule.quiet && rule.quiet.test(heard))) fixes.push({ heard: heard, as: to, kind: "word" });
      return rule.glue ? to : " " + to + " ";
    });
  }
  return s.replace(/\s+/g, " ").trim();
}
/* Spelled-out initials at the start: "J D" or "J. D." -> JD (stops before G2/P1 written as letter + number). */
function dictJoinSpelled(s) {
  const toks = s.split(" ");
  let n = 0;
  while (n < toks.length && n < 4 && /^[A-Za-z]\.?$/.test(toks[n]) &&
    !(/^[gp]\.?$/i.test(toks[n]) && /^\d/.test(toks[n + 1] || "")) && !(n >= 2 && toks[n] === "a")) n++;
  if (n < 2) return { s: s, joined: "" };
  return { s: toks.slice(0, n).map(t => t.replace(".", "")).join("").toUpperCase() + (toks.length > n ? " " + toks.slice(n).join(" ") : ""), joined: toks.slice(0, n).join(" ") };
}
/* Words that are never taken as initials right after the room (clinical words and fillers). */
const DICT_INIT_NOT = /^(?:ld|lnd|ap|pp|gbs|svd|mag|pod|ppd|ebl|qbl|epi|pit|rom|srom|arom|prom|pprom|iol|ptl|cm|yo|vac|vbac|nst|bp|cook|miso|pre|pree|gee|jee|pee|see|sea|on|in|is|at|the|and|with|for|has|was|her|she|pt|room|rm|age|ga|ega|stat|now|epp|eppy)$/i;
/* Words that are initials only when the room is empty or already holds those initials (CS = C-section, DC = discharge, PPH). */
const DICT_INIT_AMBIG = /^(?:cs|dc|pph)$/i;
const DICT_FILLER = /^(?:on|cervix|cervical|exam|sve|is|at|with|and|for|here|the|patient|pt|dilated|of|in|a|now|currently|she|her|has|was|also|um|uh|so|then)$/i;
const DICT_DX = [
  [/\bpreeclampsia\b(?:\s+with(?:out)?\s+severe\s+features)?/i, null],
  [/\bg\s?htn\b|\bgestational\s+hypertension\b/i, "gestational hypertension"],
  [/\binduction(?:\s+of\s+labou?r)?\b|\biol\b/i, "IOL"],
  [/\bpreterm\s+labou?r\b|\bptl\b/i, "preterm labor"],
  [/\bcholestasis\b/i, "cholestasis"],
  [/\b(?:placenta\s+)?previa\b/i, "previa"]
];
const DICT_STATUS = { "stable": "stable", "watch": "watch", "watch closely": "watch", "dc today": "dc-today", "discharge today": "dc-today",
  "home today": "dc-today", "dc pending": "dc-pending", "discharge pending": "dc-pending" };

function parseDictation(text, undoneIds) {
  const raw = (text || "").trim();
  const result = { ok: false, errors: [], tokens: [], raw, room: "", initials: "", applied: {}, corrections: [], undoneIds: Array.from(undoneIds || []) };
  if (!raw) { result.errors.push("Type or dictate an update first."); return result; }
  const fixes = result.corrections;
  let pre = raw;
  const MD = typeof self !== "undefined" ? self.MedDictate : null;
  if (MD && typeof MD.normalize === "function") {
    const mdRes = MD.normalize(raw, { mode: "board", packs: ["obgyn"], site: "csm", undoneIds: undoneIds });
    pre = mdRes.text || raw;
    result._mdResult = mdRes;
    for (const c of mdRes.visibleCorrections || []) {
      fixes.push({ id: c.id, heard: c.from, as: c.to, kind: c.rule === "number" ? "number" : (c.rule || "word") });
    }
  }
  let s = pre.replace(/[,;!?]+/g, " ").replace(/\b([A-Za-z]{2,})\.(?=\s|$)/g, (m, w) => (/^(?:dr|mr|mrs|ms|st)$/i.test(w) ? m : w)).replace(/\s+/g, " ").trim();
  s = s.replace(/^(?:in\s+)?(?:room|rm)\.?\s*(?=\S)/i, "");
  s = dictSpokenNumbers(s, fixes);
  for (const [re, to] of DICT_UNIT_WORDS) s = s.replace(re, to);
  s = s.replace(/^(?:in\s+)?(?:room|rm)\.?\s*(?=\S)/i, "");
  // Off-floor floors spoken as "3 south", "three south", "3S", etc.
  s = s.replace(/^(?:(three|four|five|six)\s+([ns]|north|south)|([3-6])\s*(north|south|n|s))\s+(?:(?:room|rm)\s+)?(?=\d)/i, (m, word, wd, digit, dd) => {
    const n = digit || { three: "3", four: "4", five: "5", six: "6" }[word.toLowerCase()];
    return n + (dd || wd)[0].toUpperCase() + " ";
  });
  // v90: dictation can glue a room number to the initials ("North 228AB", "N238AB", "2N 238AB", "room 238AB").
  // Split "238AB" into "238 AB" when the letters are 2-3 initials and the number sits in a room position.
  // A single trailing letter stays part of the room (off-floor "3S 310A"), and off-floor consult rooms are left alone.
  s = splitGluedRoomInitials(s);
  // v89: room spoken mid-sentence, only when the dictation does not already start with a room.
  if (!startsWithRoomCue(s)) {
    const mid = findMidSentenceRoom(s);
    if (mid) {
      const pre = s.slice(0, mid.index).replace(/\b(?:in|into)\s+(?:the\s+)?$/i, "");
      // v90: initials spoken right after a mid-sentence room ("room north 238 AB G1") stay right after the room.
      let tail = s.slice(mid.index + mid.length);
      let init = "";
      const initM = tail.match(/^\s+([A-Za-z]{2,3})(?=\s|$)/);
      if (initM && !DICT_INIT_NOT.test(initM[1]) && !/^(?:is|in|at|on|to|of|and|the|she|her|was|has|had|for|with|yo|mg|cm|po|iv|gbs|rom)$/i.test(initM[1])) {
        init = " " + initM[1];
        tail = tail.slice(initM[0].length);
      }
      s = (mid.text + init + " " + (pre + " " + tail)).replace(/\s+/g, " ").trim();
      s = s.replace(/^(?:in\s+)?(?:room|rm)\.?\s*(?=\S)/i, "");
    }
  }
  const offM = s.match(/^(ED|ER|ICU|PCU|PACU|OR|NICU|CCU|MICU|SICU|Med-Surg|MedSurg|[3-6][NS])\s*[-#]?\s*([0-9]{1,4}[A-Za-z]?)\b/i);
  let roomM = null;
  let customConsultSite = false;
  try { customConsultSite = !!(typeof self !== "undefined" && self.MedDictateSitePack && self.MedDictateSitePack.activePack()); } catch (_) {}
  const csmConsultSite = typeof self !== "undefined" && self.MedDictateSiteCSM;
  let removedConsultUnit = false;
  if (offM && !customConsultSite && /^[3-6][NS]$/i.test(offM[1])) {
    const allowed = csmConsultSite && Array.isArray(csmConsultSite.offFloorUnits) ? csmConsultSite.offFloorUnits : null;
    if (allowed ? !allowed.includes(offM[1].toUpperCase()) : offM[1].toUpperCase() === "4N") {
      result.errors.push(offM[1].toUpperCase() + " is not an off-floor consult unit. Choose a unit with + ED / Consult.");
      s = s.slice(offM[0].length).trim();
      removedConsultUnit = true;
    }
  }
  if (removedConsultUnit) {
    // Do not create an off-floor consult for a removed unit.
  } else if (offM) {
    const rawLoc = offM[1];
    const loc = /^er$/i.test(rawLoc) ? "ED" : (/^med-?surg$/i.test(rawLoc) ? "Med-Surg" : rawLoc.toUpperCase());
    const rm = offM[2].toUpperCase();
    s = s.slice(offM[0].length).trim();
    result.room = "consult:" + loc + " " + rm;
    result.applied.offFloor = true;
    result.applied.offFloorLoc = loc;
    result.applied.offFloorRoom = rm;
    result.applied.offFloorTag = loc === "ED" ? "ED" : "Consult";
    result.tokens.push((loc === "ED" ? "ED Consult " : "Off-Floor Consult ") + loc + " " + rm);
  } else {
    const trM = s.match(/^(?:(?:2N|LD|L&D|LND)\s+)?(?:tr|triage)\s*[-#]?\s*([12])\b/i);
    if (trM) {
      const trRoom = "TR" + trM[1];
      const ldu = layout.find(u => u.id === "ld" && u.rooms.indexOf(trRoom) >= 0) || layout.find(u => u.rooms.indexOf(trRoom) >= 0);
      s = s.slice(trM[0].length).trim();
      if (ldu) result.room = keyOf(ldu.id, trRoom); else result.errors.push("Room " + dispRoom(trRoom) + " is not on this board's room list.");
      roomM = null;
    } else roomM = takeUnitAndRoom(s);
  }
  if (roomM) {
    const room = roomM[2].toUpperCase();
    s = s.slice(roomM[0].length).trim();
    const hit = resolveRoom(roomM[1] || "", room);
    if (hit.key) {
      result.room = hit.key;
      if (hit.mode) { result.applied.mode = hit.mode; result.applied.modeExplicit = true; }
      if (hit.note) result.tokens.push(hit.note);
    } else result.errors.push(hit.error);
  }
  // Initials come right after the room and are taken BEFORE any keyword rule, so "CS" stays initials (not cesarean).
  const sp = dictJoinSpelled(s);
  if (sp.joined) { s = sp.s; fixes.push({ heard: sp.joined, as: s.split(" ")[0], kind: "initials" }); }
  const firstM = s.match(/^([A-Za-z]{2,4}\d{0,2})(?=\s|$)/);
  if (firstM && !DICT_INIT_NOT.test(firstM[1])) {
    const occ = result.room ? patientAt(result.room) : null;
    const cand = firstM[1].toUpperCase();
    if (!DICT_INIT_AMBIG.test(firstM[1]) || !occ || !occ.initials || String(occ.initials).toUpperCase() === cand) {
      result.initials = cand;
      s = s.slice(firstM[0].length).trim();
    }
  }
  if (!result.room && result.initials) {
    const hit = allPatients().find(p => (p.initials || "").toUpperCase() === result.initials);
    if (hit) result.room = hit.room || "";
  }
  const kind = () => { const u = result.room ? unitOfKey(result.room) : null; return u ? u.kind : ""; };
  s = dictApplyFixes(s, fixes);
  const take = (re, fn) => {
    const m = s.match(re);
    if (!m) return false;
    if (fn(m) === false) return false; // a handler can refuse a match (e.g. out-of-range age), leaving the text for Notes
    s = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
    return true;
  };
  const nameBefore = m => DICT_NAME_CUE.test(dictPrevWord(m.input, m.index));
  // Age (e.g. 32 yo, 32yo, 32 y/o, 32 year old, age 32). Taken first so it is not read as anything else.
  const ageOk = n => n >= 10 && n <= 65;
  take(/\b(\d{1,2})\s*(?:-?\s*years?[\s-]*old|yrs?\s*old|y\s*\/\s*o|y\.o\.?|yo|yrs?|years?)(?![A-Za-z])/i, m => {
    if (!ageOk(+m[1])) return false;
    result.applied.age = m[1];
    result.tokens.push("Age " + m[1]);
  }) || take(/\bage[sd]?\s*:?\s*(\d{1,2})\b/i, m => {
    if (!ageOk(+m[1])) return false;
    result.applied.age = m[1];
    result.tokens.push("Age " + m[1]);
  }) || take(/^(\d{2})(?=\s+(?:G\s*\d|gravida|\d{1,2}\s*(?:w|wk|wks|weeks?)\b|\d{1,2}w\d|\d{1,2}\.[0-6](?!\d)|\d{1,2}\s*\+\s*[0-6](?!\d)|\d{1,2}\s+and\s+[0-6](?!\d)))/i, m => {
    // A bare age right after the initials, when a G/P or GA follows it ("JD 28 G2P1 39w2").
    if (+m[1] < 13 || +m[1] > 60) return false;
    result.applied.age = m[1];
    result.tokens.push("Age " + m[1]);
  });
  // G/P: G2P1, G2 P1, gravida 2 para 1, G2P1011 (TPAL). ("2/1" is read later, after the exam.)
  take(/\bg(?:ravida)?\s*(\d{1,2})\s*,?\s*p(?:ara)?\s*(?:(\d)(\d)\d\d(?!\d)|(\d{1,2})(?!\d))(?:\s*a(?:b)?\s*\d{1,2}(?!\d))?/i, m => {
    const para = m[4] != null ? m[4] : String(+m[2] + +m[3]);
    result.applied.gp = (+m[1]) + "/" + (+para);
    result.tokens.push("G/P " + result.applied.gp);
  });
  // Cervical exam: 6/90/-1, 6 cm / 90% / -1, 6 cm 90% -1 (spoken "6 centimeters 90 percent minus 1"), "six ninety minus one", 6 cm.
  const examSet = v => { result.applied.exam = v; result.tokens.push("Exam " + v); };
  take(/\b(\d{1,2})\s*(?:cm)?\s*\/\s*(\d{1,3})\s*%?\s*\/\s*([+\-]?\d)(?!\d)/i, m => examSet(m[1] + "/" + m[2] + "/" + m[3]))
    || take(/\b(\d{1,2})\s*cm\s+(?:and\s+)?(\d{1,3})\s*%\s*(?:effaced\s*)?(?:(?:and|at)\s+)?(?:station\s+)?([+\-]\s?\d)?(?:\s*station\b)?(?![\d\/])/i, m => examSet(m[1] + "/" + m[2] + (m[3] ? "/" + m[3].replace(/\s+/g, "") : "")))
    || take(/\b(\d{1,2})\s*cm\s+(?:effaced\s+)?(?:(?:and|at)\s+)?([+\-]\s?[0-5])\s*station\b/i, m => examSet(m[1] + " cm / " + m[2].replace(/\s+/g, "")))
    || take(/\b(\d{1,2})\s+(\d{2,3})\s*%?\s+([+\-]\d)(?![\d\/])/i, m => { if (+m[2] > 100) return false; examSet(m[1] + "/" + m[2] + "/" + m[3]); })
    || take(/\b(\d{1,2})\s*cm\b/i, m => examSet(m[1] + " cm"));
  take(/\b(?:pitocin|oxytocin|pit)\b(?!\s+(?:eligible|allowed|due|hold|held|off|stop(?:ped)?|pause(?:d)?)\b)(?:\s*(?:at|@))?\s*(\d+(?:\.\d+)?)?(?!\s*(?:am|pm|cm|w|wks?|weeks?|:)\b)/i, m => {
    result.applied.oxytocin = m[1] || "on";
    result.tokens.push(m[1] ? ("Oxytocin " + m[1]) : "Oxytocin on");
  });
  take(/\bmiso(?:prostol)?\s*#?\s*(\d+)\b/i, m => {
    result.applied.misoprostol = m[1];
    result.tokens.push("Miso #" + m[1]);
  });
  take(/\bcook\b\s*(in|out|placed|removed|fell\s+out)(?![A-Za-z])/i, m => {
    if (nameBefore(m)) return false;
    result.applied.cook = /out|removed/i.test(m[1]) ? "out" : "in";
    result.tokens.push("Cook " + result.applied.cook);
  });
  take(/\bepi(?:dural)?\b(?!\s+please\b)\s*(in|yes|placed|out|off|no|req(?:uested)?)?(?![A-Za-z])/i, m => {
    let v = (m[1] || "yes").toLowerCase();
    if (v === "in" || v === "yes" || v === "placed") v = "yes";
    else if (v === "out" || v === "off" || v === "no") v = "no";
    else v = "requested";
    result.applied.epidural = v;
    result.tokens.push("Epidural " + v);
  });
  take(/\bgbs\s*(\+|plus|pos(?:itive)?|\-|neg(?:ative)?|unk(?:nown)?)(?![A-Za-z0-9])/i, m => {
    const x = m[1].toLowerCase();
    const v = (x === "+" || x === "plus" || x.indexOf("pos") === 0) ? "pos"
      : (x === "-" || x.indexOf("neg") === 0) ? "neg" : "unknown";
    result.applied.gbs = v;
    result.tokens.push({ pos: "GBS+", neg: "GBS−", unknown: "GBS unknown" }[v]);
  });
  const extraNotes = [];
  take(/\b(repeat\s+c\/?s|repeat\s+cesarean|vbac|svd|vac(?:uum)?|forceps|c\/?s|cesarean)\b/i, m => {
    const x = m[1].toLowerCase().replace(/\s+/g, "");
    let route = "CS";
    if (x === "svd") route = "SVD";
    else if (x === "vbac") route = "VBAC";
    else if (x.indexOf("vac") === 0 || x === "forceps") route = "vac";
    result.applied.delivery_route = route;
    result.applied.mode = "postpartum";
    result.applied.modeExplicit = true;
    result.tokens.push("Delivery " + route);
    if (x.indexOf("repeat") === 0) extraNotes.push("repeat CS");
  });
  // Nurse: "nurse Kim", "RN Kim", "RN is Kim".
  take(/\b(?:nurse|rn)\s+(?:is\s+|named\s+)?([A-Za-z][A-Za-z'\-]{1,24})\b/i, m => {
    if (DICT_STOP.test(m[1])) return false;
    const nm = m[1].charAt(0).toUpperCase() + m[1].slice(1);
    result.applied.nurse = nm;
    result.tokens.push("Nurse " + nm);
  });
  // EBL / QBL / blood loss, in mL: "EBL 450", "EBL of 450 cc", "QBL 450", "blood loss 450", "450 mL EBL". Stored as a number.
  const eblSet = n => {
    if (+n < 1 || +n > 20000) return false;
    result.applied.ebl = String(+n);
    result.tokens.push("EBL " + (+n) + " mL");
  };
  take(/\b(?:ebl|qbl|(?:estimated\s+|quantitative\s+)?blood\s+loss)\s*(?:is|of|was|at|:|=)?\s*(\d{1,5})\s*(?:ml|mls|cc|ccs|milliliters?)?(?![\d.])/i, m => eblSet(m[1]))
    || take(/\b(\d{2,5})\s*(?:ml|mls|cc|ccs)?\s*(?:ebl|qbl|blood\s+loss)\b/i, m => eblSet(m[1]));
  // Gestational age: 39w2d, 39 wks 2 days, 39 weeks and 2 days, 39 weeks, 39+2, "39 and 2", GA 39, and weeks.days (EGA 40.1). Days 0-6.
  const gaSet = (w, d, lo) => {
    if (+w < (lo || 4) || +w > 44) return false;
    result.applied.ga = w + "w" + (d != null && d !== "" ? d + "d" : "");
    result.tokens.push("GA " + result.applied.ga);
  };
  take(/\b(?:E?GA\s*:?\s*)?(\d{1,2})\.([0-6])(?!\d)/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:GA\s*:?\s*)?(\d{1,2})\s*(?:w|wk|wks|week|weeks)\b(?:\s*(?:and\s+)?([0-6])\s*(?:d|day|days)\b)?/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:GA\s*:?\s*)?(\d{1,2})w([0-6])d?\b/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:GA\s*:?\s*)?(\d{1,2})\s*\+\s*([0-6])(?!\d)/i, m => gaSet(m[1], m[2]))
    || take(/\b(\d{1,2})\s+and\s+([0-6])(?![\d\/])/i, m => gaSet(m[1], m[2], 14))
    || take(/\b(?:E?GA)\s*:?\s*(\d{1,2})(?!\.\d)\b/i, m => gaSet(m[1], ""));
  // Rupture of membranes with an optional time -> Indication ("SROM 03:00", "SROM 3 AM", "PPROM").
  const dx = [];
  take(/\b(SROM|PPROM|PROM)\b(?:\s*(?:at|@)\s*(\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?|\d{3,4})|\s+(\d{3,4}|\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|\d{1,2}:\d{2}))?(?![A-Za-z\d])/i, m => {
    let t = String(m[2] || m[3] || "").trim();
    if (/^\d{3,4}$/.test(t)) t = t.padStart(4, "0").replace(/^(\d\d)(\d\d)$/, "$1:$2");
    else t = t.replace(/\s*([ap])\.?m\.?$/i, (x, a) => " " + a.toUpperCase() + "M");
    dx.push(m[1].toUpperCase() + (t ? " " + t : ""));
  });
  take(/\bnitrous\s*(on|off|yes|no)?\b/i, m => {
    const v = !m[1] || /on|yes/i.test(m[1]) ? "yes" : "no";
    result.applied.nitrous = v;
    result.tokens.push("Nitrous " + v);
  });
  // Magnesium: "on mag", "mag", "magnesium sulfate" -> yes; "mag off", "off mag", "mag stopped" -> no.
  take(/\b(?:off|stop(?:ped)?|d\/?c(?:'?d)?)\s+magnesium\b|\bmagnesium\s+(?:off|stopped|d\/?c(?:'?d)?)(?![A-Za-z])/i, () => {
    result.applied.magnesium = "no"; result.tokens.push("Magnesium off");
  }) || take(/\b(?:on\s+)?magnesium\b(?:\s+(?:on|gtt|drip|running|started|infusing)\b)?/i, () => {
    result.applied.magnesium = "yes"; result.tokens.push("Magnesium on");
  });
  // Antepartum / postpartum rooms: PPD / POD and Status go to their own fields (on L&D rooms they stay in Notes).
  if (kind() && kind() !== "ld") {
    take(/\b(PPD|POD)\s*#?\s*(\d{1,2})\b/i, m => {
      result.applied.ppd = m[1].toUpperCase() + " " + (+m[2]);
      result.tokens.push("PPD/POD " + result.applied.ppd);
      if (!result.applied.mode && modesFor(unitOfKey(result.room)).indexOf("postpartum") >= 0) { result.applied.mode = "postpartum"; result.applied.modeExplicit = true; }
    });
    take(/\b(watch\s+closely|watch|stable|dc\s+today|discharge\s+today|home\s+today|dc\s+pending|discharge\s+pending)\b/i, m => {
      // "BP stable", "vitals stable" describe one thing, not the patient's board status: leave those in Notes.
      if (/^(?:bp|bps|pressures?|vitals|vss|hgb|h\/h|labs|fhr|fht|tracing|baby)$/i.test(dictPrevWord(m.input, m.index))) return false;
      const v = DICT_STATUS[m[1].toLowerCase().replace(/\s+/g, " ")];
      if (!v) return false;
      result.applied.unit_status = v;
      result.tokens.push("Status " + optionLabel("unit_status", v));
    });
  }
  // Diagnoses / reason for admission -> Indication.
  const dxHits = DICT_DX.map(([re, label]) => { const m = s.match(re); return m ? { i: m.index, re: re, label: label || m[0].trim().toLowerCase() } : null; })
    .filter(Boolean).sort((a, b) => a.i - b.i); // in the order they were said
  for (const h of dxHits) take(h.re, () => { dx.push(h.label); });
  if (dx.length) {
    const ind = dx.join(", ");
    const sc = PG ? PG.scrub(ind) : { text: ind, changed: false, removed: [] };
    if (sc.text) { result.applied.indication = sc.text; result.tokens.push("Indication " + sc.text); }
  }
  // G/P written as 2/1 (after the exam has been taken).
  if (!result.applied.gp) take(/\b(\d{1,2})\s*\/\s*(\d{1,2})\b(?!\s*\/)/, m => {
    if (+m[1] > 20 || +m[2] > 20) return false;
    result.applied.gp = (+m[1]) + "/" + (+m[2]);
    result.tokens.push("G/P " + result.applied.gp);
  });
  // Provider: a type word (hospitalist, CNM or midwife, private) and/or a name matched to the selected site's roster.
  result._s = s;
  parseProvider(result);
  s = result._s;
  delete result._s;
  // Initials not right after the room: the first word left, if it is 1-3 letters with an optional 1-2 digit suffix (e.g. CS2).
  if (!result.initials) {
    const initM = s.match(/^([A-Za-z]{1,3}\d{0,2})(?=\s|$)/);
    if (initM && !DICT_FILLER.test(initM[1])) {
      result.initials = initM[1].toUpperCase();
      s = (s.slice(0, initM.index) + " " + s.slice(initM.index + initM[0].length)).replace(/\s+/g, " ").trim();
    }
  }
  if (result.initials) result.tokens.unshift("Initials " + result.initials);
  // Everything not parsed goes to Notes (shown in the preview; saved only on confirm). Filler words alone are dropped.
  let restW = s.replace(/^[\s,;:.\-]+|[\s,;:\-]+$/g, "").split(" ").filter(Boolean);
  while (restW.length && DICT_FILLER.test(restW[0])) restW.shift();
  while (restW.length && DICT_FILLER.test(restW[restW.length - 1])) restW.pop();
  const rest = extraNotes.concat(restW.length ? [restW.join(" ")] : []).join("; ");
  if (rest) {
    const sc = PG ? PG.scrub(rest) : { text: rest, changed: false, removed: [] };
    if (sc.text) { result.applied.notes = sc.text; result.tokens.push("Notes: “" + sc.text + "”"); }
    if (sc.changed) { result.privacy = PG.notice(sc.removed, "Notes"); result.tokens.push(result.privacy); }
  }
  if (PG && result.initials && !PG.initialsOk(result.initials)) result.errors.push("Initials must be 2-4 letters (e.g. JS). " + PG.INITIALS_HINT);
  if (!result.room) {
    if (result.initials) {
      const hit = allPatients().find(p => (p.initials || "").toUpperCase() === result.initials);
      if (hit) result.room = hit.room || "";
    }
    if (!result.room && !result.errors.length) result.errors.push("Start with a room number (for example " + dictationExample() + ").");
  }
  if (!result.tokens.length && !result.initials) result.errors.push("No recognized tokens.");
  result.ok = result.errors.length === 0;
  return result;
}

/* v89: a room spoken mid-sentence ("She's in room north 248 ...", "Patient in 3S 310 ...", "In room 4 ...").
   Only explicitly cued rooms count: "room/rm/bed <unit?> <number>", "in <unit> <number>", or a compass/floor unit
   ("north 248", "2 north 240", "3 south 312"). Bare numbers (age 26, 100 mg, 3 cm, 38.6) are never rooms.
   Returns { index, length, text } with text rewritten to the leading-room form the start parser reads, or null. */
function findMidSentenceRoom(s) {
  const UNIT = "(?:(?:2|two)\\s*(?:north|south)|(?:3|4|5|6|three|four|five|six)\\s*[-\\s]?\\s*(?:north|south)|[3-6]\\s*[ns]|2\\s*[ns]|north|south|n|s|ed|er|icu|pcu|pacu|nicu|ccu|micu|sicu|or|med-surg|medsurg|triage|tr|ld|l&d)";
  const NUM = "(\\d{1,4}[a-z]?)";
  const NOT_CLIN = "(?!\\s*(?:mg|milligrams?|mcg|micrograms?|grams?|g|cm|centimet(?:er|re)s?|mm|%|percent|yo|yrs?|years?|y\\/o|wks?|weeks?|days?|units?|ml|cc|milliunits?|mu|hours?|hrs?|minutes?|mins?|am|pm|over)\b)(?![./]\\d)(?!\\.\\d)";
  const cands = [];
  const cued = new RegExp("\\b(?:room|rm|bed)\\.?\\s+(?:(?:number|no)\\.?\\s+|#\\s*)?(?:(" + UNIT + ")\\s+)?(?:(?:room|rm)\\s+)?" + NUM + "\\b" + NOT_CLIN, "gi");
  const inUnit = new RegExp("\\bin\\s+(?:the\\s+)?(" + UNIT + ")\\s+(?:(?:room|rm)\\s+)?" + NUM + "\\b" + NOT_CLIN, "gi");
  const unitOnly = new RegExp("(?:^|\\s)((?:(?:2|two)\\s*(?:north|south)|(?:3|4|5|6|three|four|five|six)\\s*[-\\s]?\\s*(?:north|south)|[3-6]\\s*[ns]|north|south))\\s+" + NUM + "\\b" + NOT_CLIN, "gi");
  let m;
  while ((m = cued.exec(s))) cands.push({ index: m.index, length: m[0].length, unit: m[1] || "", num: m[2], cue: true });
  while ((m = inUnit.exec(s))) cands.push({ index: m.index, length: m[0].length, unit: m[1], num: m[2], cue: true });
  while ((m = unitOnly.exec(s))) {
    const lead = m[0].length - m[0].replace(/^\s+/, "").length;
    cands.push({ index: m.index + lead, length: m[0].length - lead, unit: m[1], num: m[2], cue: false });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.index - b.index || b.length - a.length);
  const c = cands[0];
  const unit = canonRoomUnit(c.unit);
  return { index: c.index, length: c.length, text: (unit ? unit + " " : "") + c.num.toUpperCase() };
}
function canonRoomUnit(u) {
  let x = String(u || "").toLowerCase().replace(/[-\s]+/g, " ").trim();
  if (!x) return "";
  const fw = { two: "2", three: "3", four: "4", five: "5", six: "6" };
  x = x.replace(/^(two|three|four|five|six)\b/, w => fw[w]);
  if (x === "north" || x === "n") return "north";
  if (x === "south" || x === "s") return "south";
  if (/^2\s*n(?:orth)?$/.test(x)) return "2 north";
  if (/^2\s*s(?:outh)?$/.test(x)) return "2 south";
  const f = x.match(/^([3-6])\s*([ns])(?:orth|outh)?$/);
  if (f) return f[1] + f[2].toUpperCase();
  if (x === "er") return "ED";
  if (x === "medsurg" || x === "med-surg") return "Med-Surg";
  if (/^(?:ed|icu|pcu|pacu|nicu|ccu|micu|sicu|or)$/.test(x)) return x.toUpperCase();
  if (x === "triage" || x === "tr") return "triage";
  if (x === "ld" || x === "l&d") return "LD";
  return "";
}

/* v90: "North 228AB" / "N238AB" / "2N 238AB" / "room 238AB" / "238AB" -> room number + initials.
   Only 2-3 trailing letters are treated as initials. One trailing letter is a bed/wing letter and is kept.
   Off-floor consult prefixes (ED, 3S, 5S, 6S, ICU...) keep their room text unchanged. */
function splitGluedRoomInitials(s) {
  const offBefore = /(?:^|\s)(?:ED|ER|ICU|PCU|PACU|OR|NICU|CCU|MICU|SICU|Med-Surg|MedSurg|[3-6]\s*[NS])\s*[-#]?\s*$/i;
  const roomBefore = /(?:^|[^A-Za-z0-9])(?:(?:in|into)\s+(?:the\s+)?)?(?:(?:room|rm|bed)\.?\s+)?(?:(?:\d\s*)?(?:north|south|east|west)|[2-6]\s*[ns]|[ns]|ld|l&d|lnd|2n)?\s*[-#]?\s*$/i;
  return String(s || "").replace(/(?<![0-9])(\d{1,4})([A-Za-z]{2,3})\b/g, (m, num, letters, idx, full) => {
    const before = full.slice(0, idx);
    if (offBefore.test(before)) return m;
    const known = layout.some(u => u.rooms.some(r => String(r).toUpperCase() === num.toUpperCase()));
    const atRoom = before.trim() === "" || roomBefore.test(before);
    if (!known && !atRoom) return m;
    // A known board room glued to initials is always split. An unknown number is split only in a room position,
    // so the preview can say that room is not on the list instead of "Start with a room number".
    if (!known && !atRoom) return m;
    if (!atRoom && !known) return m;
    return num + " " + letters;
  });
}

function startsWithRoomCue(s) {
  const t = s.replace(/^(?:in\s+)?(?:room|rm)\.?\s*(?=\S)/i, "");
  if (/^(?:ED|ER|ICU|PCU|PACU|OR|NICU|CCU|MICU|SICU|Med-Surg|MedSurg|[3-6][NS])\s*[-#]?\s*[0-9]/i.test(t)) return true;
  if (/^(?:(?:2N|LD|L&D|LND)\s+)?(?:tr|triage)\s*[-#]?\s*[12]\b/i.test(t)) return true;
  if (/^(?:\d\s?(?:north|south|east|west)|north|south|east|west)\s*\d/i.test(t)) return true;
  if (/^\d/.test(t)) return true;
  const m = t.match(/^([A-Za-z][A-Za-z&\/]{0,7})\\s*\\d/);
  if (m && resolveUnitCode(m[1])) return true;
  const m2 = t.match(/^(\d[A-Za-z][A-Za-z0-9&\/]{0,6})\\s*\\d/);
  if (m2 && resolveUnitCode(m2[1])) return true;
  return false;
}

function takeUnitAndRoom(s) {
  const patterns = [
    /^(\d\s?(?:north|south|east|west))\s*(\d{1,4}[A-Za-z]?)\b/i,
    /^(north|south|east|west)\s*(\d{1,4}[A-Za-z]?)\b/i,
    /^(\d[A-Za-z][A-Za-z0-9&\/]{0,6})\s*(\d{1,4}[A-Za-z]?)\b/i,
    /^([A-Za-z][A-Za-z&\/]{0,7})\s*(\d{1,4}[A-Za-z]?)\b/i
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = s.match(patterns[i]);
    if (m && resolveUnitCode(m[1])) return m;
  }
  const plain = s.match(/^(\d{1,4}[A-Za-z]?)\b/);
  return plain ? [plain[0], "", plain[1]] : null;
}
function resolveUnitCode(code) {
  const compass = x => x.replace(/NORTH$/, "N").replace(/SOUTH$/, "S").replace(/EAST$/, "E").replace(/WEST$/, "W");
  const c = compass(String(code || "").toUpperCase().replace(/[&\/\s]/g, ""));
  if (!c) return null;
  const hits = [];
  for (const u of layout) {
    const own = compass(u.code.toUpperCase().replace(/[&\/\s]/g, ""));
    const tabC = compass(String(u.tab || "").toUpperCase().replace(/[&\/\s]/g, ""));
    let mode = null, ok = false;
    if (c === own || (tabC && c === tabC)) ok = true;
    if ((c === "LD" || c === "LND" || c === "L") && u.kind === "ld") ok = true;
    if (c === "AP" && (u.kind === "ap" || u.kind === "appp")) { ok = true; mode = "antepartum"; }
    if (c === "PP" && (u.kind === "pp" || u.kind === "appp")) { ok = true; mode = "postpartum"; }
    if (c === "APPP" && u.kind === "appp") ok = true;
    // Compass shorthand: N/North → 2 North (L&D), S/South → 2 South (AP/PP).
    if (/^[NSEW]$/.test(c) && (own === "2" + c || tabC === "2" + c || own === c || tabC === c)) ok = true;
    if (ok) hits.push({ unit: u, mode: mode });
  }
  return hits.length ? hits : null;
}
function resolveRoom(code, room) {
  let cands;
  if (code) {
    cands = (resolveUnitCode(code) || []).filter(h => h.unit.rooms.indexOf(room) >= 0);
    if (!cands.length) return { error: "Room " + room + " is not on the " + code.toUpperCase() + " room list." };
  } else {
    cands = layout.filter(u => u.rooms.indexOf(room) >= 0).map(u => ({ unit: u, mode: null }));
    if (!cands.length) return { error: "Room " + room + " is not on this board's room list." };
    if (cands.length > 1) {
      const act = cands.find(h => h.unit.id === activeUnit);
      if (act) cands = [act];
      else return { error: "Room " + room + " is on " + cands.map(h => h.unit.tab || h.unit.name).join(" and ") + ". Start with the unit: say " +
        cands.map(h => h.unit.code + " " + room).join(" or ") + ", or pick that unit's tab. Nothing is saved until then." };
    }
  }
  return { key: keyOf(cands[0].unit.id, room), mode: cands[0].mode };
}
function dictationShortPrefix(u) {
  if (!u) return "";
  const compass = x => x.replace(/NORTH$/, "N").replace(/SOUTH$/, "S").replace(/EAST$/, "E").replace(/WEST$/, "W");
  const c = compass(String(u.code || "").toUpperCase().replace(/[&\/\s]/g, ""));
  if (/^2[NSEW]$/.test(c)) return c.slice(1);
  return layout.length > 1 ? String(u.code || "") + " " : "";
}
function dictationExample() {
  const u = (activeUnit !== "all" && unitById(activeUnit)) || layout[0];
  const rooms = (u && u.rooms) || [];
  const prefer = rooms.indexOf("248") >= 0 ? "248" : (rooms.indexOf("220") >= 0 ? "220" : (rooms[Math.min(5, rooms.length - 1)] || "1"));
  return dictationShortPrefix(u) + prefer + " MW 6 cm Pit";
}

function applyParsed(parsed) {
  const ts = iso(clock());
  const room = parsed.room;
  if (!room) return;
  let p = patientAt(room) ? JSON.parse(JSON.stringify(patientAt(room))) : {
    initials: "", gp: "", ga: "", provider: "hospitalist", clinic: "", indication: "",
    mode: defaultMode(unitOfKey(room)), next_step: "", next_due: null, status: "", updated: ts, fields: {}
  };
  p.fields = p.fields || {};
  if (parsed.initials) p.initials = parsed.initials;
  const a = parsed.applied;
  if (a.gp) p.gp = a.gp;
  if (a.ga) p.ga = a.ga;
  if (a.age) p.age = a.age;
  if (a.notes) {
    const cur = String(p.notes || "").trim();
    if (cur.split("; ").indexOf(a.notes) < 0) p.notes = cur ? cur + "; " + a.notes : a.notes;
  }
  if (a.provider) {
    if (p.provider !== a.provider) { p.provider = a.provider; p.provider_name = ""; p.provider_clinic = ""; p.provider_other = false; }
    if (a.provider_name) { p.provider_name = a.provider_name; p.provider_clinic = a.provider_clinic || ""; p.provider_other = !!a.provider_other; }
    else if (a.provider_clinic) { p.provider_clinic = a.provider_clinic; p.provider_name = ""; p.provider_other = false; }
  }
  if (a.nurse) p.nurse = a.nurse;
  if (a.offFloor) { p.offFloor = true; p.offFloorLoc = a.offFloorLoc; p.offFloorRoom = a.offFloorRoom; p.offFloorTag = a.offFloorTag; }
  if (a.mode) p.mode = a.mode;
  if (a.modeExplicit) p.modeSet = true;
  if (a.indication) {
    // v67: dictated reason for admission (SROM 03:00, PPROM, preeclampsia, IOL...) fills Indication; an existing one is kept and added to.
    const cur = String(p.indication || "").trim();
    const generic = { "": 1, labor: 1, antepartum: 1, postpartum: 1, "unit board": 1 };
    if (generic[cur.toLowerCase()]) p.indication = a.indication;
    else if (cur.toLowerCase().indexOf(String(a.indication).toLowerCase()) < 0) p.indication = cur + "; " + a.indication;
  }
  ["exam", "oxytocin", "misoprostol", "cook", "epidural", "gbs", "delivery_route", "ebl", "nitrous", "magnesium", "ppd", "unit_status"].forEach(id => {
    if (a[id] != null && a[id] !== "") p.fields[id] = { value: a[id], updated: ts };
  });
  if (a.delivery_route) {
    p.mode = "postpartum";
    p.modeSet = true;
    if (!fget(p, "delivery_time").value) p.fields.delivery_time = { value: fmtTime(ts), updated: ts };
  }
  inferAntepartum(p, room);
  p.updated = ts;
  forgetDischarge(p.initials);
  state.patients[room] = p;
  if (p.initials) {
    state.unassigned = (state.unassigned || []).filter(u => (u.initials || "").toUpperCase() !== p.initials.toUpperCase());
  }
  saveState();
}

/* Combined AP/PP units: a gestational age (GA field, or a GA written in Notes, Plan or Indication) means the patient
   is antepartum, unless AP/PP was chosen explicitly (AP/PP in dictation, the AP-or-PP chips, or a delivery entry). */
const GA_TEXT_RE = /\b(?:E?GA\s*:?\s*)?(\d{1,2})\.([0-6])(?!\d)|\b(?:GA\s*:?\s*)?(\d{1,2})\s*(?:w|wk|wks|week|weeks)\b|\b(\d{1,2})w\d|\b(\d{1,2})\s*\+\s*[0-6](?!\d)|\b(?:E?GA)\s*:?\s*(\d{1,2})(?!\.\d)\b/gi;
function textHasGA(t) {
  const str = String(t || "");
  GA_TEXT_RE.lastIndex = 0;
  let m;
  while ((m = GA_TEXT_RE.exec(str))) {
    const w = +(m[1] || m[3] || m[4] || m[5] || m[6]);
    if (w >= 4 && w <= 44) return true;
  }
  return false;
}
function patientHasGA(p) {
  return !!String(p.ga || "").trim() || textHasGA(p.notes) || textHasGA(p.next_step) || textHasGA(p.indication);
}
function inferAntepartum(p, room) {
  const u = unitOfKey(room);
  if (!u || u.kind !== "appp" || p.modeSet) return false;
  if (fget(p, "delivery_route").value) return false;
  if (p.mode !== "antepartum" && patientHasGA(p)) { p.mode = "antepartum"; return true; }
  return false;
}
function setCore(room, field, value) {
  const p = patientAt(room);
  if (!p) return;
  if (field === "ga") value = normalizeGa(value);
  else if (field === "age") value = PG ? PG.safeAge(value) : value;
  else if (PG && (field === "notes" || field === "next_step" || field === "indication" || field === "status")) value = scrubbed(room, field, value);
  else if (field === "gp") value = normalizeGp(value) || String(value || "").trim().slice(0, 12);
  else if (field === "nurse" || field === "provider_name" || field === "provider_clinic") value = String(value || "").replace(/\s+/g, " ").trim().slice(0, 60);
  p[field] = value;
  if (field === "mode") p.modeSet = true;
  else if (field === "ga" || field === "notes" || field === "next_step" || field === "indication") inferAntepartum(p, room);
  p.updated = iso(clock());
  if (field === "mode" && value === "postpartum") p.fields = p.fields || {};
  saveState();
  render();
}
/* v66: free text is scrubbed of names, dates, MRN-like numbers, phone, email and ages over 89; a short notice shows on the card. */
let privacyFlash = null;
function scrubbed(room, field, value) {
  if (!PG) return value;
  const r = PG.scrub(value);
  if (r.changed) {
    privacyFlash = { room: room, msg: PG.notice(r.removed) };
    try { showToast(PG.notice(r.removed)); } catch (e) {}
  }
  return r.text;
}
function setField(room, id, value) {
  const p = patientAt(room);
  if (!p) return;
  const ts = iso(clock());
  p.fields = p.fields || {};
  if (id === "ebl") value = String(value == null ? "" : value).replace(/\D/g, "").slice(0, 5);
  else if (PG && typeof value === "string" && !/^\d{1,2}:\d{2}$/.test(value.trim())) value = scrubbed(room, id, value);
  p.fields[id] = { value: value, updated: ts };
  if (id === "delivery_route" && value) { p.mode = "postpartum"; p.modeSet = true; }
  p.updated = ts;
  saveState();
  render();
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]));
}

function chipGroup(room, id, options, current) {
  return `<div class="chips">${options.map(opt => {
    const on = String(current || "") === String(opt);
    return `<button type="button" aria-pressed="${on}" data-room="${esc(room)}" data-field="${esc(id)}" data-value="${esc(opt)}">${esc(optionLabel(id, opt))}</button>`;
  }).join("")}</div>`;
}

function renderItem(room, p, item, now) {
  const got = fget(p, item.id);
  const stale = isStale(got.updated, now);
  const custom = item.custom ? `<span class="custom-tag">Custom</span>` : "";
  let inner = "";
  if (item.type === "chip") {
    inner = chipGroup(room, item.id, item.options || [], got.value);
  } else if (item.type === "yn") {
    inner = chipGroup(room, item.id, ["yes", "no"], got.value);
  } else if (item.type === "time") {
    inner = `<input type="text" inputmode="numeric" placeholder="HH:MM" aria-label="${esc(item.label)}" data-field="${esc(item.id)}" data-room="${esc(room)}" value="${esc(got.value)}">`;
  } else {
    inner = `<input type="text" placeholder="${esc(item.label)}" aria-label="${esc(item.label)}" data-field="${esc(item.id)}" data-room="${esc(room)}" value="${esc(got.value)}">`;
  }
  const when = got.updated ? `<div class="when">${stale ? "Stale · " : ""}updated ${esc(fmtTime(got.updated))}</div>` : "";
  return `<div class="field${stale ? " stale-field" : ""}"><div class="flab">${esc(item.label)}${custom}</div>${inner}${when}</div>`;
}

function modesFor(u) { return KIND_MODES[(u && u.kind) || "ld"] || KIND_MODES.ld; }
function defaultMode(u) {
  const k = (u && u.kind) || "ld";
  return k === "ld" ? "labor" : (k === "ap" ? "antepartum" : "postpartum");
}
/* Extra fields for antepartum / postpartum rooms (not shown on L&D rooms, which keep the labor board fields). */
const UNIT_STATUS = ["stable", "watch", "dc-pending", "dc-today"];
function apppExtras(room, p, mode, now) {
  let h = "";
  h += renderItem(room, p, { id: "unit_status", label: "Status", type: "chip", options: UNIT_STATUS }, now);
  if (mode !== "antepartum") h += renderItem(room, p, { id: "ppd", label: "PPD / POD", type: "text" }, now);
  h += renderItem(room, p, { id: "issues", label: "Key issues / meds (Mag, BP meds, insulin)", type: "text" }, now);
  h += renderItem(room, p, { id: "labs", label: "Pending labs", type: "text" }, now);
  return h;
}

/* Provider pick lists (the selected site's roster). Hospitalist and CNM show one list; private shows clinics with their physicians.
   Every list ends with Other\u2026, which shows text boxes for a name that is not on the list. */
function rosterHas(p) {
  const nm = p.provider_name || "";
  if (p.provider === "private") return PROG.privateClinics.some(c => (!p.provider_clinic || c.clinic === p.provider_clinic) && c.physicians.indexOf(nm) >= 0);
  return ((p.provider === "CNM" ? PROG.midwives : PROG.hospitalists) || []).indexOf(nm) >= 0;
}
function providerPicker(room, p) {
  const type = p.provider || "hospitalist";
  const nm = p.provider_name || "";
  const other = !!p.provider_other || (!!nm && !rosterHas(p));
  const word = type === "CNM" ? "midwife" : (type === "private" ? "private physician" : "hospitalist");
  const privClinic = type === "private" && nm ? (p.provider_clinic || ((PROG.privateClinics.find(c => c.physicians.indexOf(nm) >= 0) || {}).clinic || "")) : "";
  const cur = other ? "__other" : (type === "private" ? (nm ? privClinic + "||" + nm : "") : nm);
  let opts = `<option value="">Choose ${esc(word)}\u2026</option>`;
  if (type === "private") {
    const seen = new Set();  /* names only; the value keeps the clinic for grouping and dictation */
    for (const c of PROG.privateClinics) for (const d of c.physicians) {
      if (seen.has(d)) continue; seen.add(d);
      const v = c.clinic + "||" + d;
      opts += `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(d)}</option>`;
    }
  } else {
    for (const n of (type === "CNM" ? PROG.midwives : PROG.hospitalists)) opts += `<option value="${esc(n)}"${n === cur ? " selected" : ""}>${esc(n)}</option>`;
  }
  opts += `<option value="__other"${cur === "__other" ? " selected" : ""}>Other\u2026</option>`;
  let h = `<div class="field provider-pick"><div class="flab">${type === "CNM" ? "Midwife" : (type === "private" ? "Private clinic and physician" : "Hospitalist")}</div>
    <select data-prov-pick data-room="${esc(room)}" aria-label="${esc(word)}">${opts}</select>`;
  if (other) {
    if (type === "private") h += `<input type="text" maxlength="60" autocomplete="off" placeholder="Clinic" aria-label="Private clinic" data-core="provider_clinic" data-room="${esc(room)}" value="${esc(p.provider_clinic || "")}">`;
    h += `<input type="text" maxlength="60" autocomplete="off" placeholder="${type === "private" ? "Physician name" : "Name"}" aria-label="Provider name" data-core="provider_name" data-room="${esc(room)}" value="${esc(nm)}">`;
  }
  return h + `</div>`;
}
function setProviderType(room, value) {
  const p = patientAt(room);
  if (!p) return;
  if (p.provider !== value) { p.provider = value; p.provider_name = ""; p.provider_clinic = ""; p.provider_other = false; }
  p.updated = iso(clock());
  saveState();
  render();
}
function pickProvider(room, v) {
  const p = patientAt(room);
  if (!p) return;
  if (v === "__other") { p.provider_other = true; if (rosterHas(p)) { p.provider_name = ""; p.provider_clinic = ""; } }
  else if (!v) { p.provider_name = ""; p.provider_clinic = ""; p.provider_other = false; }
  else if (p.provider === "private") { const i = v.indexOf("||"); p.provider_clinic = v.slice(0, i); p.provider_name = v.slice(i + 2); p.provider_other = false; }
  else { p.provider_name = v; p.provider_clinic = ""; p.provider_other = false; }
  p.updated = iso(clock());
  saveState();
  render();
}

function renderCard(room, p, now, forceOpen) {
  const u = unitOfKey(room);
  const modes = modesFor(u);
  const label = roomLabel(room, false);
  if (!p) {
    const opts = modes.map(m => `<option value="${m}"${m === defaultMode(u) ? " selected" : ""}>${esc(optionLabel("__mode", m))}</option>`).join("");
    const open = forceOpen ? " open" : "";
    return `<article class="card empty mini${open}" data-room="${esc(room)}">
      <button type="button" class="card-head" aria-expanded="${!!forceOpen}" aria-label="${esc((u ? u.name : "") + " room " + label + ", empty")}">
        <span class="room">${esc(label)}</span>
        <span class="ident"><span class="sub">Empty</span></span>
        <span class="chev">${forceOpen ? "▾" : "+"}</span>
      </button>
      <div class="card-body"><div class="empty-body">
        <p>Add a patient to ${esc(u ? u.code : "")} ${esc(label)}, or dictate starting with ${esc((layout.length > 1 && u ? u.code + " " : "") + label)}.</p>
        <form class="add-patient" data-room="${esc(room)}">
          <label>Initials <input name="initials" maxlength="6" pattern="[A-Za-z]{2,4}[0-9]{0,2}" title="2-4 letters, e.g. JS or CS2" required autocomplete="off" autocapitalize="characters" aria-label="Initials for room ${esc(label)}"></label>
          <p class="privacy-hint initials-hint">Initials only. No names, MRNs, or DOBs.</p>
          <label>Age <input name="age" maxlength="3" inputmode="numeric" autocomplete="off" placeholder="e.g. 32" aria-label="Age for room ${esc(label)}"></label>
          <label>G/P <input name="gp" maxlength="8" inputmode="text" autocomplete="off" placeholder="e.g. 2/1" aria-label="Gravida and para for room ${esc(label)}"></label>
          <label>GA <input name="ga" maxlength="12" autocomplete="off" placeholder="e.g. 39w2d or 39.2" aria-label="Gestational age for room ${esc(label)}"></label>
          ${u && u.kind !== "ld" && modes.length > 1
            ? `<fieldset class="mode-chips"><legend>AP or PP</legend>${modes.map(m => `<label class="mchip"><input type="radio" name="mode" value="${m}"${m === defaultMode(u) ? " checked" : ""} aria-label="${m === "antepartum" ? "Antepartum" : "Postpartum"} for room ${esc(label)}"><span>${m === "antepartum" ? "AP" : "PP"}</span></label>`).join("")}</fieldset>`
            : `<label>${u && u.kind === "ld" ? "Mode" : "AP or PP"} <select name="mode" aria-label="Mode for room ${esc(label)}">${opts}</select></label>`}
          <label>Nurse <input name="nurse" maxlength="40" autocomplete="off" placeholder="Nurse name" aria-label="Nurse for room ${esc(label)}"></label>
          <label class="ebl-field"${defaultMode(u) === "postpartum" ? "" : " hidden"}>EBL (mL) <input name="ebl" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="e.g. 450" aria-label="EBL in mL for room ${esc(label)}"></label>
          <button type="submit">Add to room</button>
        </form>
      </div></div>
    </article>`;
  }
  const gaps = gapsFor(Object.assign({ room }, p), now);
  const due = gaps.some(g => g.kind === "due");
  const stale = gaps.some(g => g.kind === "stale") || isStale(p.updated, now);
  const mode = p.mode || defaultMode(u);
  const isLD = !u || u.kind === "ld";
  const open = forceOpen || expandAll;
  const gapN = gaps.filter(g => g.kind === "gap").length;
  const modeTag = isLD ? mode : (mode === "antepartum" ? "AP" : (mode === "postpartum" ? "PP" : mode));
  const st = fget(p, "unit_status").value;
  const badges = [
    `<span class="badge mode-${esc(mode)}">${esc(modeTag)}</span>`,
    st && st !== "stable" ? `<span class="badge st-${esc(st)}">${esc(optionLabel("unit_status", st))}</span>` : "",
    due ? `<span class="badge due">Due</span>` : "",
    stale ? `<span class="badge stale">Stale</span>` : "",
    gapN ? `<span class="badge gap">${gapN} gap${gapN > 1 ? "s" : ""}</span>` : ""
  ].join("");
  const sub = [p.age ? p.age + "y" : "", p.gp, p.ga, provLabel(p), p.nurse ? "RN " + p.nurse : "", p.clinic].filter(Boolean).join(" · ");
  let body = "";
  body += `<div class="field"><div class="flab">Provider</div>${chipGroup(room, "__provider", PROVIDERS, p.provider)}</div>`;
  body += providerPicker(room, p);
  body += `<div class="field"><div class="flab">Nurse</div><input type="text" maxlength="40" autocomplete="off" placeholder="Nurse name" aria-label="Nurse" data-core="nurse" data-room="${esc(room)}" value="${esc(p.nurse || "")}"></div>`;
  body += `<div class="field core-row"><div><div class="flab">Age</div><input type="text" inputmode="numeric" placeholder="e.g. 32" aria-label="Age" data-core="age" data-room="${esc(room)}" value="${esc(p.age || "")}"></div>
    <div><div class="flab">G/P</div><input type="text" placeholder="e.g. 2/1" aria-label="Gravida and para" data-core="gp" data-room="${esc(room)}" value="${esc(p.gp || "")}"></div>
    <div><div class="flab">GA</div><input type="text" placeholder="e.g. 39w2d or 39.2" aria-label="GA" data-core="ga" data-room="${esc(room)}" value="${esc(p.ga || "")}"></div></div>`;
  if (modes.length > 1) body += `<div class="field"><div class="flab">${isLD ? "Mode" : "AP or PP"}</div>${chipGroup(room, "__mode", modes, mode)}</div>`;
  if (mode === "postpartum" || fget(p, "ebl").value) body += `<div class="field"><div class="flab">EBL (mL)</div><input type="text" inputmode="numeric" maxlength="5" placeholder="e.g. 450" aria-label="EBL in mL" data-field="ebl" data-room="${esc(room)}" value="${esc(String(fget(p, "ebl").value || "").replace(/\D/g, ""))}"></div>`;
  if (!isLD) body += apppExtras(room, p, mode, now);
  body += `<div class="field"><div class="flab">${isLD ? "Indication / risk (free text)" : "Diagnosis / reason for admission (free text)"}</div>
    <textarea data-core="indication" data-room="${esc(room)}">${esc(p.indication || "")}</textarea></div>`;
  if (open) { for (const item of enabledItems(mode)) if (item.id !== "ebl") body += renderItem(room, p, item, now); }
  else body += `<div class="lazy-fields" data-room="${esc(room)}"></div>`;
  body += `<div class="field"><div class="flab">${isLD ? "Next step / due (free text)" : "Plan (free text)"}</div>
    <textarea data-core="next_step" data-room="${esc(room)}">${esc(p.next_step || "")}</textarea></div>`;
  body += `<div class="field notes"><div class="flab">Notes (free text; dictation adds anything it does not recognize here)</div>
    <textarea data-core="notes" data-room="${esc(room)}">${esc(p.notes || "")}</textarea>
    <div class="privacy-hint">${esc(PG ? PG.INITIALS_HINT : "")} No dates.</div></div>`;
  if (privacyFlash && privacyFlash.room === room) { body += `<div class="privacy-note" role="status">${esc(privacyFlash.msg)}</div>`; privacyFlash = null; }
  if (p.status) body += `<div class="field"><div class="flab">Status</div><div>${esc(p.status)}</div></div>`;
  if (gaps.length) body += `<div class="gaps"><strong>Checkout gaps</strong><br>${gaps.map(g => esc(g.text)).join("<br>")}</div>`;
  body += guidelineChipsHtml(p);
  body += roomMovesHtml(p);
  body += `<div class="card-actions"><button type="button" class="move-room" data-move-room="${esc(room)}" aria-label="Move ${esc(p.initials || "")} from room ${esc(label)} to another room">Move room</button><button type="button" class="ap-note-btn" data-ap-note-room="${esc(room)}">A&amp;P / Note</button>${addToLogBtnHtml(room, p)}<button type="button" class="discharge" data-discharge-room="${esc(room)}" aria-label="Discharge ${esc(p.initials || "")} from room ${esc(label)}">Discharge</button></div>`;
  const cls = ["card", mode, due ? "due" : "", stale && !due ? "stale" : "", open ? "open" : ""].filter(Boolean).join(" ");
  return `<article class="${cls}" data-room="${esc(room)}">
    <div class="card-bar"></div>
    <button type="button" class="card-head" aria-expanded="${open}">
      <span class="room">${esc(label)}</span>
      <span class="ident"><span class="name">${esc(p.initials || "—")}</span><div class="sub">${esc(sub)}</div>
        <div class="sub">${esc(fieldSummary(p))}</div></span>
      <span class="badges">${badges}</span>
      <span class="chev">${open ? "▾" : "▸"}</span>
    </button>
    <div class="card-body">${body}</div>
  </article>`;
}

/* ---------- Patient-to-Guideline Cross-Link Chips (offline via js/engine.js, zero clinical copy edits) ---------- */
const GL_URGENT_IDS = new Set(["SYS-03", "LND-10", "LND-05", "LND-06", "PP-01", "ANT-04", "GYN-02", "OBED-04", "LND-11"]);
function patientSummaryForEngine(p) {
  if (!p) return "";
  const parts = [];
  if (p.age) parts.push(p.age + " yo");
  if (p.gp) parts.push("G" + String(p.gp).replace("/", "P"));
  if (p.ga) parts.push("at " + p.ga);
  if (p.indication) parts.push(p.indication);
  if (p.notes) parts.push(p.notes);
  if (p.status) parts.push(p.status);
  if (p.next_step) parts.push(p.next_step);
  if (p.mode === "postpartum") parts.push("postpartum");
  const f = p.fields || {};
  if (f.magnesium && f.magnesium.value === "yes") parts.push("magnesium preeclampsia");
  if (f.pph && f.pph.value === "yes") parts.push("postpartum hemorrhage PPH");
  if (f.ebl && Number(f.ebl.value) >= 1000) parts.push("QBL " + f.ebl.value + " mL postpartum hemorrhage");
  if (f.gbs && f.gbs.value === "pos") parts.push("GBS positive");
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
function guidelineChipsFor(p) {
  try {
    const E = self.TriageEngine, C = self.CONTENT, D = self.DisplayNames;
    if (!E || !C || !Array.isArray(C.items)) return [];
    const txt = patientSummaryForEngine(p);
    if (!txt || txt.length < 3) return [];
    const res = E.triage(txt, C, self.CODE_TABLES, self.CODE_VALIDATION);
    if (!res || !res.top) return [];
    const cands = [res.top].concat((res.alternates || []).filter(a => a && a.score >= 18));
    const seen = new Set();
    const out = [];
    for (const c of cands) {
      const item = c.card || c.diagram || C.items.find(i => i.id === c.id);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      const fullTitle = (D && typeof D.title === "function") ? D.title(item) : (item.title || item.id);
      const shortTitle = fullTitle.length > 26 ? fullTitle.slice(0, 24).replace(/\s+\S*$/, "") + "…" : fullTitle;
      out.push({ id: item.id, title: shortTitle, fullTitle: fullTitle, urgent: GL_URGENT_IDS.has(item.id) });
      if (out.length >= 3) break;
    }
    return out;
  } catch (_) { return []; }
}
/* v92: pair each guideline chip with its matching Flow Diagram (or companion card) when one exists in js/content.js. */
const GL_EXTRA_FLOW = { "GYN-01": "FD-GYN-01" }; // OB tubal ectopic card shares the ectopic / PUL flow diagram
function guidelinePairFor(id) {
  const C = self.CONTENT;
  const items = (C && Array.isArray(C.items)) ? C.items : [];
  const find = x => items.find(i => i.id === x) || null;
  const it = find(id);
  if (!it) return { cardId: null, flowId: null };
  if (it.kind === "diagram") {
    const comp = it.card && find(it.card) && find(it.card).kind !== "diagram" ? it.card : null;
    return { cardId: comp, flowId: it.id };
  }
  let flow = items.find(i => i.kind === "diagram" && i.card === it.id);
  if (!flow && GL_EXTRA_FLOW[it.id] && find(GL_EXTRA_FLOW[it.id])) flow = find(GL_EXTRA_FLOW[it.id]);
  return { cardId: it.id, flowId: flow ? flow.id : null };
}
function glHref(id) { return "index.html?from=board#card=" + encodeURIComponent(id); }
function guidelineChipsHtml(p) {
  const chips = guidelineChipsFor(p);
  if (!chips.length) return "";
  return `<div class="gl-chips" aria-label="Related guidelines">` +
    chips.map(c => {
      const pair = guidelinePairFor(c.id);
      const urg = c.urgent ? " is-urgent" : "";
      if (pair.cardId && pair.flowId) {
        return `<span class="gl-chip gl-split${urg}" title="${esc(c.id + " · " + c.fullTitle)}"><span class="gl-split-label">${esc(c.id)} · ${esc(c.title)}</span>` +
          `<a class="gl-chip gl-choice" data-gl-kind="card" href="${glHref(pair.cardId)}" aria-label="${esc("Open card: " + c.fullTitle)}">Card</a>` +
          `<a class="gl-chip gl-choice gl-choice-flow" data-gl-kind="flow" href="${glHref(pair.flowId)}" aria-label="${esc("Open flow diagram: " + c.fullTitle)}">Flow</a></span>`;
      }
      const target = pair.flowId || pair.cardId || c.id;
      const kind = pair.flowId && !pair.cardId ? " · Flow" : "";
      return `<a class="gl-chip${urg}" href="${glHref(target)}" title="${esc(c.id + " · " + c.fullTitle)}">${esc(c.id)} · ${esc(c.title)}${kind}</a>`;
    }).join("") +
    `</div>`;
}

/* ---------- Dynamic ED & Off-Floor Consults Strip (zero empty room buttons) ---------- */
function consultEntries() {
  return Object.keys(state.patients || {})
    .filter(k => isConsultKey(k) && state.patients[k])
    .map(k => ({ key: k, p: state.patients[k] }))
    .sort((a, b) => {
      const aEd = (a.p.offFloorTag === "ED" || a.key.indexOf("consult:ED ") === 0) ? 0 : 1;
      const bEd = (b.p.offFloorTag === "ED" || b.key.indexOf("consult:ED ") === 0) ? 0 : 1;
      return aEd - bEd || a.key.localeCompare(b.key);
    });
}
function renderConsults() {
  const wrap = document.getElementById("consultsWrap");
  if (!wrap) return;
  const list = consultEntries();
  const q = searchQ.trim().toLowerCase();
  const shown = q ? list.filter(e => (consultLabel(e.key) + " " + (e.p.initials || "") + " " + (e.p.indication || "") + " " + (e.p.notes || "")).toLowerCase().includes(q)) : list;
  let h = `<div class="consults-head">
    <h2 class="consults-title">ED &amp; Off-Floor Consults <span class="consults-count">${list.length}</span></h2>
    <button type="button" class="md-btn-primary" id="addConsultBtn">+ ED / Consult</button>
  </div>`;
  if (!shown.length) {
    h += `<p class="consults-empty">${list.length ? "No off-floor consults match your search." : "No active ED or off-floor consults. Dictate “ED 14 MS 26yo ectopic” or tap + ED / Consult."}</p>`;
  } else {
    h += `<div class="consults-grid">` + shown.map(({ key, p }) => {
      const loc = consultLabel(key);
      const isED = p.offFloorTag === "ED" || /^ED\b/i.test(loc);
      const demo = [p.age ? p.age + "yo" : "", p.gp ? "G/P " + p.gp : "", p.ga || ""].filter(Boolean).join(" · ");
      const reason = [p.indication, p.notes].filter(Boolean).join(" — ");
      return `<article class="consult-card ${isED ? "is-ed" : "is-consult"}" data-consult-key="${esc(key)}">
        <div class="consult-card-top">
          <span class="consult-loc"><span class="consult-badge ${isED ? "ed" : "consult"}">${isED ? "ED" : "Consult"}</span> ${esc(loc)}</span>
          <span class="consult-init">${esc(p.initials || "—")}</span>
        </div>
        ${demo ? `<div class="consult-meta">${esc(demo)}</div>` : ""}
        ${reason ? `<div class="consult-meta">${esc(reason)}</div>` : ""}
        ${guidelineChipsHtml(p)}
        <div class="consult-actions">
          <span class="consult-meta">${p.updated ? "Updated " + esc(fmtTime(p.updated)) : ""}</span>
          <button type="button" class="consult-signoff" data-signoff-consult="${esc(key)}">Sign Off / Close</button>
        </div>
      </article>`;
    }).join("") + `</div>`;
  }
  wrap.innerHTML = h;
  const addBtn = wrap.querySelector("#addConsultBtn");
  if (addBtn) addBtn.onclick = openConsultSheet;
  wrap.querySelectorAll("[data-signoff-consult]").forEach(btn => {
    btn.onclick = () => {
      const k = btn.getAttribute("data-signoff-consult");
      if (k && state.patients[k]) {
        delete state.patients[k];
        saveState();
        render();
      }
    };
  });
}
function openConsultSheet() {
  let mask = document.getElementById("mdConsultMask");
  if (!mask) {
    mask = document.createElement("div");
    mask.id = "mdConsultMask";
    mask.className = "md-modal-mask";
    mask.setAttribute("role", "dialog");
    mask.setAttribute("aria-modal", "true");
    mask.setAttribute("aria-label", "Add ED or Off-Floor Consult");
    const locs = ["ED", "ICU", "Med-Surg", "3N", "3S", "PACU", "5S", "6S", "Other"];
    mask.innerHTML = `<div class="md-modal-card">
      <div class="md-modal-head">
        <h3>+ ED / Off-Floor Consult</h3>
        <button type="button" class="md-close" id="mdConsultClose" aria-label="Close">×</button>
      </div>
      <p class="md-modal-sub">Initials only — no names, MRNs, or DOBs. Card stays in the ED &amp; Off-Floor Consults strip until you tap Sign Off / Close.</p>
      <div class="consult-loc-chips" id="mdConsultLocs">` +
        locs.map((l, i) => `<button type="button" class="consult-loc-chip${i === 0 ? " sel" : ""}" data-loc="${l}">${l}</button>`).join("") +
      `</div>
      <form id="mdConsultForm">
        <div class="consult-form-row">
          <label id="mdConsultOtherWrap" hidden>Custom unit<input id="mdConsultOther" type="text" maxlength="14" placeholder="e.g. PCU or 5N"></label>
          <label>Room #<input id="mdConsultRoom" type="text" maxlength="10" placeholder="e.g. 14 or 412" required></label>
          <label>Initials<input id="mdConsultInit" type="text" maxlength="6" placeholder="e.g. MS" autocomplete="off" autocapitalize="characters" required></label>
        </div>
        <div class="consult-form-full">
          <label>Consult reason / clinical summary<input id="mdConsultReason" type="text" maxlength="180" placeholder="e.g. 26yo ectopic, or 31w sepsis consult"></label>
        </div>
        <div class="md-modal-foot">
          <button type="submit" class="md-btn-primary">Add Consult</button>
          <button type="button" class="md-btn-sec" id="mdConsultCancel">Cancel</button>
        </div>
      </form>
    </div>`;
    document.body.appendChild(mask);
    mask.addEventListener("click", ev => { if (ev.target === mask) mask.classList.remove("open"); });
  }
  let pickedLoc = "ED";
  const otherWrap = mask.querySelector("#mdConsultOtherWrap");
  const otherIn = mask.querySelector("#mdConsultOther");
  const roomIn = mask.querySelector("#mdConsultRoom");
  const initIn = mask.querySelector("#mdConsultInit");
  const reasonIn = mask.querySelector("#mdConsultReason");
  mask.querySelectorAll(".consult-loc-chip").forEach(ch => {
    ch.classList.toggle("sel", ch.dataset.loc === "ED");
    ch.onclick = () => {
      pickedLoc = ch.dataset.loc;
      mask.querySelectorAll(".consult-loc-chip").forEach(x => x.classList.toggle("sel", x === ch));
      otherWrap.hidden = pickedLoc !== "Other";
      if (pickedLoc === "Other") otherIn.focus(); else roomIn.focus();
    };
  });
  otherWrap.hidden = true;
  otherIn.value = ""; roomIn.value = ""; initIn.value = ""; reasonIn.value = "";
  mask.querySelector("#mdConsultClose").onclick = () => mask.classList.remove("open");
  mask.querySelector("#mdConsultCancel").onclick = () => mask.classList.remove("open");
  mask.querySelector("#mdConsultForm").onsubmit = ev => {
    ev.preventDefault();
    const loc = (pickedLoc === "Other" ? (otherIn.value.trim() || "Consult") : pickedLoc).replace(/:/g, "");
    const rm = roomIn.value.trim().toUpperCase();
    const init = initIn.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    if (!rm || !init) return;
    let reason = reasonIn.value.trim();
    if (PG && reason) reason = PG.scrub(reason).text;
    const key = "consult:" + loc + " " + rm;
    const ts = iso(clock());
    state.patients[key] = {
      initials: init, gp: "", ga: "", provider: "hospitalist", clinic: "", indication: reason,
      mode: "antepartum", next_step: "", next_due: null, status: "", updated: ts, fields: {},
      offFloor: true, offFloorLoc: loc, offFloorRoom: rm, offFloorTag: loc === "ED" ? "ED" : "Consult"
    };
    saveState();
    mask.classList.remove("open");
    render();
  };
  mask.classList.add("open");
  roomIn.focus();
}

function renderCheckout(now) {
  const items = allPatients().filter(p => activeUnit === "all" || !p.room || splitKey(p.room).unit === activeUnit).map(p => ({ p, gaps: gapsFor(p, now) })).filter(x => x.gaps.length);
  document.getElementById("gapCount").textContent = items.length;
  if (!items.length) return `<div class="checkout-empty">No stale fields, due items, or checklist gaps right now.</div>`;
  return `<p class="section-label">Checkout gaps only</p><div class="list">` + items.map(({ p, gaps }) => {
    const loc = p.room ? ("Rm " + roomLabel(p.room, true)) : "No room";
    return `<article class="checkout-item">
      <h3>${esc(loc)} · ${esc(p.initials || "—")} · ${esc(p.mode || "")}</h3>
      <div class="sub">${esc([p.gp, p.ga, provLabel(p), p.indication].filter(Boolean).join(" · "))}</div>
      <ul>${gaps.map(g => `<li><span class="tag ${esc(g.kind)}">${esc(g.kind)}</span> — ${esc(g.text)}</li>`).join("")}</ul>
    </article>`;
  }).join("") + `</div>`;
}

function boardTitle() {
  return (SITE.shortName || SITE.siteName || siteId.toUpperCase()) + " · Shift Hub";
}
function matchesSearch(key, p) {
  const q = searchQ.trim().toUpperCase();
  if (!q) return true;
  const sk = splitKey(key);
  const room = sk.room.toUpperCase();
  if (room === q || room.indexOf(q) === 0) return true;
  const u = unitById(sk.unit);
  const compact = String((u && u.code) || "").toUpperCase().replace(/[&\/\s]/g, "")
    .replace(/NORTH$/, "N").replace(/SOUTH$/, "S").replace(/EAST$/, "E").replace(/WEST$/, "W");
  const short = /^2[NSEW]$/.test(compact) ? compact.slice(1) : compact;
  const qCompact = q.replace(/[\s\/&]/g, "").replace(/NORTH/g, "N").replace(/SOUTH/g, "S").replace(/EAST/g, "E").replace(/WEST/g, "W");
  if (qCompact === room || (short && qCompact === short + room) || (compact && qCompact === compact + room)) return true;
  if (p && (p.initials || "").toUpperCase().indexOf(q) >= 0) return true;
  return false;
}
function renderUnitTabs() {
  const nav = document.getElementById("unitTabs");
  if (!nav) return;
  if (layout.length < 2) { nav.hidden = true; nav.innerHTML = ""; if (activeUnit !== "all" && !unitById(activeUnit)) activeUnit = "all"; return; }
  nav.hidden = false;
  const tab = (id, label, occ, total) => `<button type="button" role="tab" data-unit="${esc(id)}" aria-selected="${activeUnit === id}">${esc(label)} <span class="count">${occ}/${total}</span></button>`;
  const all = roomList();
  let h = tab("all", "All units", all.filter(k => patientAt(k)).length, all.length);
  for (const u of layout) {
    const ks = unitKeys(u);
    h += tab(u.id, u.tab || u.code, ks.filter(k => patientAt(k)).length, ks.length);
  }
  nav.innerHTML = h;
  nav.querySelectorAll("button[data-unit]").forEach(b => b.onclick = () => {
    activeUnit = b.dataset.unit;
    try { sessionStorage.setItem("ldb.tab." + siteId, activeUnit); } catch (e) {}
    render();
  });
}

function render() {
  const keepOpen = new Set([...document.querySelectorAll("article.card.open")].map(c => String(c.getAttribute("data-room") || "")));
  const now = clock();
  if (activeUnit !== "all" && !unitById(activeUnit)) activeUnit = "all";
  const units = activeUnit === "all" ? layout : [unitById(activeUnit)];
  const rooms = roomList();
  const occ = rooms.filter(r => patientAt(r)).length;
  const un = (state.unassigned || []).length;
  document.getElementById("siteName").textContent = boardTitle();
  document.title = boardTitle();
  document.getElementById("clockLine").innerHTML = state.example
    ? "<strong>EXAMPLE DATA</strong> · demo " + fmtDateTime(state.asOf)
    : fmtDateTime(iso(now));
  document.getElementById("occLine").textContent = occ + " of " + rooms.length + " rooms occupied" + (un ? (" · " + un + " unassigned") : "");
  const scopeKeys = [].concat(...units.map(unitKeys));
  document.getElementById("occCount").textContent = scopeKeys.filter(k => patientAt(k)).length + (activeUnit === "all" ? un : 0);
  document.getElementById("gapCount").textContent = allPatients().filter(p => (activeUnit === "all" || !p.room || splitKey(p.room).unit === activeUnit) && gapsFor(p, now).length).length;
  document.querySelector("header.top .meta span:last-child").textContent = "Checkout " + CHECKOUT_TIMES.join(" / ");
  const dict = document.getElementById("dictation");
  if (dict) dict.placeholder = dictationExample() + " Cook out epi";
  renderUnitTabs();

  document.getElementById("viewAll").setAttribute("aria-pressed", view === "all" ? "true" : "false");
  document.getElementById("viewOcc").setAttribute("aria-pressed", view === "occupied" ? "true" : "false");
  document.getElementById("viewCheck").setAttribute("aria-pressed", view === "checkout" ? "true" : "false");
  const sw = document.getElementById("searchWrap");
  if (sw) sw.hidden = view === "checkout";
  const apr = document.getElementById("addPtRow");
  if (apr) apr.hidden = view === "checkout";

  const board = document.getElementById("board");
  const unW = document.getElementById("unassignedWrap");
  const anteW = document.getElementById("anteWrap");

  if (view === "checkout") {
    unW.innerHTML = "";
    anteW.innerHTML = "";
    board.innerHTML = renderCheckout(now);
  } else {
    const qOn = !!searchQ.trim();
    const showEmpty = view === "all" || qOn;
    let html = "";
    let shown = 0;
    for (const u of units) {
      const ks = unitKeys(u);
      const occK = ks.filter(k => patientAt(k) && matchesSearch(k, patientAt(k)));
      const empK = showEmpty ? ks.filter(k => !patientAt(k) && matchesSearch(k, null)) : [];
      const label = (layout.length > 1 ? u.name : (view === "all" ? "All rooms" : "Occupied rooms")) +
        " · " + ks.filter(k => patientAt(k)).length + " of " + ks.length + " occupied";
      let cards = occK.map(k => renderCard(k, patientAt(k), now, keepOpen.has(k))).join("");
      // v67: "+ Add patient" from the Occupied view shows just the picked empty room's add form (no need to open All).
      const addK = addRoomKey && ks.indexOf(addRoomKey) >= 0 && !patientAt(addRoomKey) && empK.indexOf(addRoomKey) < 0 ? addRoomKey : "";
      shown += occK.length + empK.length;
      if (!cards && !empK.length && !addK && searchQ) continue;
      html += `<section class="unit-sec unit-${esc(u.kind)}" data-unit="${esc(u.id)}"><p class="section-label">${esc(label)}</p>`;
      if (addK) html += `<p class="section-label sub-label">Add patient · room ${esc(roomLabel(addK, false))}</p><div class="room-grid add-target">${renderCard(addK, null, now, true)}</div>`;
      html += `<div class="list">${cards || (empK.length || addK || view === "all" ? "" : "<div class='checkout-empty quiet'>No occupied rooms.</div>")}</div>`;
      if (empK.length) {
        html += `<p class="section-label sub-label">Empty rooms (${empK.length}) · tap to add</p><div class="room-grid">` +
          empK.map(k => renderCard(k, null, now, keepOpen.has(k))).join("") + `</div>`;
      }
      html += `</section>`;
    }
    if (!html) html = `<div class='checkout-empty quiet'>${searchQ ? "No room or initials match “" + esc(searchQ) + "”." : "No rooms on this board. Open Rooms &amp; units to add some."}</div>`;
    board.innerHTML = html;
    void shown;

    if (un && activeUnit === "all") {
      unW.innerHTML = `<p class="section-label">Unassigned (no room)</p><div class="list">` +
        state.unassigned.map((p, i) => {
          const gaps = gapsFor(Object.assign({ unassigned: true }, p), now);
          return `<article class="card postpartum ${isStale(p.updated, now) ? "stale" : ""} open" data-un-idx="${i}">
            <div class="card-bar"></div>
            <div class="card-head">
              <span class="room">—</span>
              <span class="ident"><span class="name">${esc(p.initials || "—")}</span>
                <div class="sub">${esc([p.age ? p.age + "y" : "", p.gp, p.ga, provLabel(p), p.nurse ? "RN " + p.nurse : "", p.clinic, p.indication].filter(Boolean).join(" · "))}</div>
                <div class="sub">${esc(fieldSummary(p))}</div></span>
              <span class="badges"><span class="badge mode-postpartum">${esc(p.mode || "")}</span><span class="badge gap">No room</span></span>
            </div>
            <div class="card-body">${p.next_step ? `<div class="field">${esc(p.next_step)}</div>` : ""}
              ${gaps.length ? `<div class="gaps"><strong>Checkout gaps</strong><br>${gaps.map(g => esc(g.text)).join("<br>")}</div>` : ""}
              <div class="card-actions"><button type="button" class="ap-note-btn" data-ap-note-un="${i}">A&amp;P / Note</button>${addToLogBtnHtml("", p, i)}<button type="button" class="discharge" data-discharge-un="${i}" aria-label="Discharge ${esc(p.initials || "")} (no room)">Discharge</button></div></div>
          </article>`;
        }).join("") + `</div>`;
    } else unW.innerHTML = "";

    // Do not list antepartum patients a second time when they already have a room card on this view.
    anteW.innerHTML = "";
  }

  const saved = state.savedAt ? ("Last saved on this device " + fmtDateTime(state.savedAt) + ". Auto-purge 24 h after that.") : "Not yet saved on this device.";
  document.getElementById("savedLine").textContent = saved;
  renderConsults();
  bindDynamic();
}

function fillLazy(card) {
  const lazy = card.querySelector(".lazy-fields");
  if (!lazy) return;
  const key = lazy.dataset.room;
  const p = patientAt(key);
  if (!p) { lazy.remove(); return; }
  const now = clock();
  const wrap = document.createElement("div");
  wrap.className = "lazy-done";
  wrap.innerHTML = enabledItems(p.mode || defaultMode(unitOfKey(key))).filter(it => it.id !== "ebl").map(it => renderItem(key, p, it, now)).join("");
  lazy.replaceWith(wrap);
  bindDynamic(wrap);
}
function openCard(card) {
  card.classList.add("open");
  fillLazy(card);
  const btn = card.querySelector(".card-head");
  if (btn) btn.setAttribute("aria-expanded", "true");
  const chev = card.querySelector(".chev");
  if (chev) chev.textContent = "▾";
}

function bindDynamic(root) {
  const scoped = !!root;
  root = root || document;
  if (!scoped) root.querySelectorAll(".card-head").forEach(btn => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".card");
      if (!card.classList.contains("open")) { openCard(card); const inp = card.querySelector("form.add-patient input[name=initials]"); if (inp) inp.focus(); return; }
      card.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      const chev = btn.querySelector(".chev");
      if (chev) chev.textContent = card.classList.contains("empty") ? "+" : "▸";
    });
  });
  root.querySelectorAll(".chips button[data-field]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      const f = btn.dataset.field;
      if (f === "__provider") setProviderType(btn.dataset.room, btn.dataset.value);
      else if (f === "__mode") setCore(btn.dataset.room, "mode", btn.dataset.value);
      else setField(btn.dataset.room, f, btn.dataset.value);
    });
  });
  root.querySelectorAll("select[data-prov-pick]").forEach(el => {
    el.addEventListener("click", ev => ev.stopPropagation());
    el.addEventListener("change", () => pickProvider(el.dataset.room, el.value));
  });
  root.querySelectorAll("textarea[data-core], input[data-core]").forEach(el => {
    el.addEventListener("change", () => setCore(el.dataset.room, el.dataset.core, el.value));
    el.addEventListener("click", ev => ev.stopPropagation());
  });
  root.querySelectorAll("input[data-field]").forEach(el => {
    el.addEventListener("change", () => setField(el.dataset.room, el.dataset.field, el.value));
    el.addEventListener("click", ev => ev.stopPropagation());
  });
  root.querySelectorAll("form.add-patient").forEach(form => {
    form.addEventListener("click", ev => ev.stopPropagation());
    form.addEventListener("submit", ev => {
      ev.preventDefault(); ev.stopPropagation();
      addPatientToRoom(form.dataset.room, form.initials.value, form.mode.value, form.ga && form.ga.value, form.gp && form.gp.value,
        { nurse: form.nurse && form.nurse.value, ebl: form.ebl && form.ebl.value, age: form.age && form.age.value, modeExplicit: true });
    });
    // v67: the form's AP/PP (or Mode) is an explicit choice, so a GA typed on the form never flips Postpartum to Antepartum.
    const eblWrap = form.querySelector(".ebl-field");
    if (eblWrap) form.querySelectorAll("[name=mode]").forEach(el => el.addEventListener("change", () => { eblWrap.hidden = form.mode.value !== "postpartum"; }));
  });
  root.querySelectorAll("button.move-room").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      openMoveSheet(btn.dataset.moveRoom);
    });
  });
  root.querySelectorAll("button.ap-note-btn").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      // v76, 23 Dec 2026: pass only non-identifying clinical fields, in memory, to the A&P / note composer. Never initials or room.
      const p = btn.hasAttribute("data-ap-note-un") ? (state.unassigned || [])[Number(btn.dataset.apNoteUn)] : patientAt(btn.dataset.apNoteRoom); if (!p || !window.NotesUI) return;
      window.NotesUI.openList(notesContextFor(p));
    });
  });
  root.querySelectorAll("button.discharge").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (btn.dataset.dischargeRoom) requestDischarge(btn.dataset.dischargeRoom);
      else requestDischarge("", btn.dataset.dischargeUn);
    });
  });
}

function normalizeGa(raw) {
  const t = String(raw || "").trim();
  if (!t) return "";
  let m = t.match(/^(?:E?GA\s*:?\s*)?(\d{1,2})\.(\d)$/i);
  if (m) return (+m[1] >= 4 && +m[1] <= 44 && +m[2] <= 6) ? (m[1] + "w" + m[2] + "d") : "";
  if (/^(?:E?GA\s*:?\s*)?\d{1,2}\.\d+/.test(t)) return "";
  m = t.match(/^(?:E?GA\s*:?\s*)?(\d{1,2})\s*(?:w|wk|wks|week|weeks)\s*(\d)?\s*(?:d|day|days)?$/i);
  if (m && +m[1] >= 4 && +m[1] <= 44) return m[1] + "w" + (m[2] != null && m[2] !== "" ? m[2] + "d" : "");
  m = t.match(/^(?:E?GA\s*:?\s*)?(\d{1,2})w(?:(\d)d?)?$/i);
  if (m && +m[1] >= 4 && +m[1] <= 44) return m[1] + "w" + (m[2] != null && m[2] !== "" ? m[2] + "d" : "");
  m = t.match(/^(?:E?GA\s*:?\s*)?(\d{1,2})\s*\+\s*([0-6])$/i);
  if (m && +m[1] >= 4 && +m[1] <= 44) return m[1] + "w" + m[2] + "d";
  m = t.match(/^(?:E?GA\s*:?\s*)(\d{1,2})$/i);
  if (m && +m[1] >= 4 && +m[1] <= 44) return m[1] + "w";
  return t;
}
function addPatientToRoom(room, initials, mode, ga, gp, extra) {
  const init = PG ? PG.cleanInitials(initials) : String(initials || "").trim().toUpperCase();
  if (!room || !init) return;
  if (PG && !PG.initialsOk(init)) { showToast("Initials must be 2-4 letters (e.g. JS, or CS2 for a second JS). " + PG.INITIALS_HINT); return; }
  if (roomList().indexOf(String(room)) < 0) return;
  const unitModes = modesFor(unitOfKey(room));
  const ts = iso(clock());
  const existing = patientAt(room);
  const p = existing ? JSON.parse(JSON.stringify(existing)) : {
    initials: "", gp: "", ga: "", provider: "hospitalist", clinic: "", indication: "",
    mode: unitModes[0], next_step: "", next_due: null, status: "", updated: ts, fields: {}
  };
  p.initials = init;
  const gaN = normalizeGa(ga);
  if (gaN) p.ga = gaN;
  const gpN = normalizeGp(gp);
  if (gpN) p.gp = gpN;
  extra = extra || {};
  const nurseN = String(extra.nurse || "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (nurseN) p.nurse = nurseN;
  const ageN = PG ? PG.safeAge(extra.age) : String(extra.age == null ? "" : extra.age).replace(/\D/g, "").slice(0, 3);
  if (ageN) p.age = ageN;
  p.mode = unitModes.indexOf(mode) >= 0 ? mode : defaultMode(unitOfKey(room));
  if (p.mode !== defaultMode(unitOfKey(room)) || extra.modeExplicit) p.modeSet = true;
  inferAntepartum(p, String(room));
  p.updated = ts;
  p.fields = p.fields || {};
  const eblN = String(extra.ebl || "").replace(/\D/g, "").slice(0, 5);
  if (eblN && p.mode === "postpartum") p.fields.ebl = { value: eblN, updated: ts };
  forgetDischarge(init);
  state.patients[String(room)] = p;
  if (addRoomKey === String(room)) addRoomKey = "";
  state.unassigned = (state.unassigned || []).filter(u => (u.initials || "").toUpperCase() !== init);
  state.example = false;
  saveState();
  render();
  const card = document.querySelector('article.card[data-room="'+CSS.escape(String(room))+'"]');
  if (card) { openCard(card); card.scrollIntoView({ block: "nearest" }); }
  offerLogPrompt(String(room));
}

/* ---------- Move a patient to another room (8 Dec 2026). Board mechanics only: the whole patient record moves with her. ---------- */
let moveCtx = null;
function roomLabelFull(k) {
  const s = splitKey(k);
  const u = unitById(s.unit);
  return ((u ? u.code : s.unit.toUpperCase()) + " " + dispRoom(s.room)).trim();
}
function roomMovesHtml(p) {
  const list = (p && Array.isArray(p.roomMoves)) ? p.roomMoves : [];
  if (!list.length) return "";
  return '<div class="room-moves"><div class="flab">Room moves</div>' + list.map(m =>
    '<div>' + esc((m.fromLabel || "") + " \u2192 " + (m.toLabel || "") + (m.at && fmtTime(m.at) ? " \u00b7 " + fmtTime(m.at) : "") + (m.toPostpartum ? " \u00b7 switched to Postpartum" : "")) + '</div>').join("") + '</div>';
}
/* Units in the move sheet: other units first (2 South first for a 2 North patient), the patient's own unit last. */
function moveUnitOrder(fromKey) {
  const fromU = splitKey(fromKey).unit;
  const others = layout.filter(u => u.id !== fromU);
  const own = layout.filter(u => u.id === fromU);
  const src = unitById(fromU);
  if (src && src.kind === "ld") others.sort((a, b) => ((b.id === "2s" || b.kind === "appp") ? 1 : 0) - ((a.id === "2s" || a.kind === "appp") ? 1 : 0));
  return others.concat(own);
}
/* Switch to Postpartum option (Labor-mode patients only): default ON for 2 North -> 2 South, off otherwise, until the user changes it. */
function movePatientMode(key) {
  const p = patientAt(key);
  return p ? (p.mode || defaultMode(unitOfKey(key))) : "";
}
function moveDefaultPostpartum(fromKey, toKey) {
  if (!toKey) return false;
  const a = unitOfKey(fromKey), b = unitOfKey(toKey);
  return !!(a && b && a.kind === "ld" && b.kind === "appp");
}
function updateMovePpToggle() {
  const wrap = document.getElementById("movePpWrap");
  const box = document.getElementById("movePp");
  if (!wrap || !box || !moveCtx) return;
  wrap.hidden = !moveCtx.labor;
  if (!moveCtx.labor) { box.checked = false; return; }
  if (!moveCtx.ppTouched) moveCtx.pp = moveDefaultPostpartum(moveCtx.from, moveCtx.to);
  box.checked = !!moveCtx.pp;
  box.onchange = () => { moveCtx.ppTouched = true; moveCtx.pp = box.checked; };
}
/* Patient log: update the room (Clinic column) on today's matching entry, using the board's own board-to-log match.
   No match, no log, or any error: do nothing. */
function updateLogRoomOnMove(fromKey, toKey, initials) {
  try {
    const SL = typeof ShiftLog !== "undefined" ? ShiftLog : (self.ShiftLog || null);
    if (!SL || !SL.Store || !SL.findBoardLogMatch) return false;
    const store = SL.Store();
    const sh = store.current();
    if (!sh || sh.end) return false;
    const sk = splitKey(fromKey), u = unitOfKey(fromKey);
    const match = SL.findBoardLogMatch(sh.entries, sk.room, initials, u && u.code);
    if (!match) return false;
    store.amend(sh.id, match.n, { clinic: roomLabelFull(toKey) });
    return true;
  } catch (e) { return false; }
}
function renderMoveBody() {
  const body = document.getElementById("moveBody");
  const note = document.getElementById("moveNote");
  const go = document.getElementById("moveGo");
  if (!moveCtx || !body) return;
  let h = "";
  for (const u of moveUnitOrder(moveCtx.from)) {
    const rooms = u.rooms.map(r => keyOf(u.id, r)).filter(k => k !== moveCtx.from);
    const empty = rooms.filter(k => !patientAt(k)).length;
    h += '<section class="move-unit" data-unit="' + esc(u.id) + '"><p class="move-unit-name">' + esc(u.name) + ' <span class="move-empty-n">' + empty + ' empty</span></p><div class="move-rooms">';
    for (const k of rooms) {
      const occ = patientAt(k);
      const lab = dispRoom(splitKey(k).room);
      if (occ) {
        h += '<button type="button" class="move-pick occupied" disabled aria-label="' + esc(roomLabelFull(k) + ", occupied by " + (occ.initials || "another patient")) + '"><span>' + esc(lab) + '</span><small>' + esc(occ.initials || "taken") + '</small></button>';
      } else {
        const sel = moveCtx.to === k;
        h += '<button type="button" class="move-pick' + (sel ? " sel" : "") + '" data-move-to="' + esc(k) + '" aria-pressed="' + sel + '" aria-label="' + esc(roomLabelFull(k) + ", empty") + '"><span>' + esc(lab) + '</span><small>empty</small></button>';
      }
    }
    h += '</div></section>';
  }
  body.innerHTML = h;
  body.querySelectorAll("button.move-pick[data-move-to]").forEach(btn => {
    btn.onclick = () => { moveCtx.to = btn.dataset.moveTo; renderMoveBody(); };
  });
  go.disabled = !moveCtx.to;
  go.textContent = moveCtx.to ? ("Move to " + roomLabelFull(moveCtx.to)) : "Move";
  note.hidden = false;
  note.textContent = moveCtx.to
    ? (roomLabelFull(moveCtx.from) + " will be empty. All of her details stay with her.")
    : "Tap an empty room. Occupied rooms (grey) cannot be picked.";  updateMovePpToggle();
}
function openMoveSheet(fromKey) {
  const p = patientAt(fromKey);
  const mask = document.getElementById("moveMask");
  if (!p || !mask) return;
  moveCtx = { from: String(fromKey), to: "", labor: movePatientMode(fromKey) === "labor", pp: false, ppTouched: false };
  const init = String(p.initials || "").trim().toUpperCase() || "This patient";
  document.getElementById("moveFrom").textContent = "Move " + init + " from " + roomLabelFull(fromKey) + " to:";
  renderMoveBody();
  document.getElementById("moveCancel").onclick = () => { mask.classList.remove("show"); moveCtx = null; };
  document.getElementById("moveGo").onclick = () => commitMove();
  hideToast();
  mask.classList.add("show");
}
function commitMove() {
  if (!moveCtx || !moveCtx.to) return;
  const from = moveCtx.from, to = String(moveCtx.to);
  const mask = document.getElementById("moveMask");
  const note = document.getElementById("moveNote");
  const p = patientAt(from);
  if (!p) { mask.classList.remove("show"); moveCtx = null; render(); return; }
  if (to === from || roomList().indexOf(to) < 0) return;
  const occ = patientAt(to);
  if (occ) {
    moveCtx.to = "";
    renderMoveBody();
    note.hidden = false;
    note.textContent = roomLabelFull(to) + " is now occupied by " + (occ.initials || "another patient") + ". Pick an empty room.";
    return;
  }
  const moved = JSON.parse(JSON.stringify(p));
  const ts = iso(clock());
  moved.roomMoves = Array.isArray(moved.roomMoves) ? moved.roomMoves : [];
  const switchPP = !!(moveCtx.labor && moveCtx.pp) && modesFor(unitOfKey(to)).indexOf("postpartum") >= 0;
  const moveRec = { from: from, to: to, fromLabel: roomLabelFull(from), toLabel: roomLabelFull(to), at: ts };
  if (switchPP) { moved.mode = "postpartum"; moved.modeSet = true; moveRec.toPostpartum = true; }
  moved.roomMoves.push(moveRec);
  delete state.patients[from];
  state.patients[to] = moved;
  state.example = false;
  saveState();
  const logUpdated = updateLogRoomOnMove(from, to, moved.initials);
  mask.classList.remove("show");
  moveCtx = null;
  const destU = splitKey(to).unit;
  if (activeUnit !== "all" && activeUnit !== destU) {
    activeUnit = destU;
    try { sessionStorage.setItem("ldb.tab." + siteId, activeUnit); } catch (e) {}
  }
  render();
  const card = document.querySelector('article.card[data-room="' + CSS.escape(to) + '"]');
  if (card) { openCard(card); card.scrollIntoView({ block: "nearest" }); }
  const ini = String(moved.initials || "").toUpperCase();
  showToast("Moved " + (ini ? ini + " " : "") + "from " + roomLabelFull(from) + " to " + roomLabelFull(to) + (switchPP ? " (Postpartum)" : "") + (logUpdated ? " · Patient log updated" : ""));
}


function dischargeCopy(initials, room) {
  const init = String(initials || "").trim().toUpperCase() || "this patient";
  const q = room
    ? ("Discharge " + init + " from room " + roomLabel(room, true) + "?")
    : ("Discharge " + init + " (no room)?");
  return { q: q, text: "This removes her from the board on this device." };
}
function askDischarge(initials, room) {
  return new Promise(resolve => {
    const mask = document.getElementById("dischargeMask");
    const msg = dischargeCopy(initials, room);
    if (!mask) { resolve(confirm(msg.q + " " + msg.text)); return; }
    const q = document.getElementById("dischargeQ");
    const text = document.getElementById("dischargeText");
    if (q) q.textContent = msg.q;
    if (text) text.textContent = msg.text;
    const done = v => { mask.classList.remove("show"); resolve(v); };
    document.getElementById("dischargeYes").onclick = () => done(true);
    document.getElementById("dischargeNo").onclick = () => done(false);
    hideToast();
    mask.classList.add("show");
  });
}
function hideToast() {
  const el = document.getElementById("boardToast");
  if (!el) return;
  el.classList.remove("show");
  el.hidden = true;
  clearTimeout(showToast._t);
}
function showToast(msg) {
  const el = document.getElementById("boardToast");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(hideToast, 2500);
}
/* 24-hour on-device discharge list (never shared): a later "Fill empty rooms only" import does not bring a discharged patient back. */
function rememberDischarge(key, initials) {
  if (!FE) return;
  state.discharged = FE.recordDischarge(state.discharged, key, initials, iso(realNow()));
}
function forgetDischarge(initials) {
  if (FE && state.discharged && state.discharged.length) state.discharged = FE.clearDischargedFor(state.discharged, initials);
}
async function requestDischarge(room, unIdx) {
  let initials = "";
  if (room) {
    const p = patientAt(room);
    if (!p) return;
    initials = p.initials || "";
  } else {
    const p = (state.unassigned || [])[+unIdx];
    if (!p) return;
    initials = p.initials || "";
  }
  if (!(await askDischarge(initials, room || ""))) return;
  rememberDischarge(room || "", initials);
  if (room) {
    if (!patientAt(room)) return;
    delete state.patients[String(room)];
  } else {
    const list = state.unassigned || [];
    if (!list[+unIdx]) return;
    state.unassigned = list.filter((_, i) => i !== +unIdx);
  }
  state.example = false;
  saveState();
  render();
  const init = String(initials || "").trim().toUpperCase();
  showToast(init ? ("Discharged " + init) : "Discharged");
}

function exportPayload() {
  return {
    type: "obhg-ld-board",
    version: 2,
    schema: 2,
    site: siteId,
    programSite: PROG.id,
    siteName: SITE.siteName || siteId,
    units: layout,
    savedAt: state.savedAt,
    example: !!state.example,
    asOf: state.asOf || null,
    patients: state.patients || {},
    unassigned: state.unassigned || []
  };
}
/* v66: what leaves the phone (link, QR, data file) carries times of day only and scrubbed free text. */
function sharePayload() { return PG ? PG.dateFree(exportPayload()) : exportPayload(); }
function boardFileName() {
  return "unit-board-" + siteId + "-" + stampHHMM() + ".json"; // v66: no calendar date in file names
}
/* Replace whole board: the discharge list stays, except for patients the incoming board puts back on purpose. */
function keptDischarged(list, board) {
  if (!FE) return [];
  const back = new Set();
  Object.keys((board && board.patients) || {}).forEach(k => { const i = FE.initOf(board.patients[k]); if (i) back.add(i); });
  ((board && board.unassigned) || []).forEach(u => { const i = FE.initOf(u); if (i) back.add(i); });
  return FE.pruneDischarged(list, iso(realNow())).filter(d => !back.has(d.initials));
}
function importPayload(data) {
  if (data && data.type === "ob-oncall-bundle") data = data.board;
  if (!data || (data.type !== "obhg-ld-board" && data.type !== "ob-oncall-board")) throw new Error("This file is not a shared unit board.");
  // A shared file from a newer board carries its room layout; older files (bare room numbers) go into L&D.
  if (Array.isArray(data.units) && data.units.length) { layout = normLayout(data.units); saveLayout(); }
  const prevDischarged = state.discharged || [];
  state = Object.assign(emptyState(), {
    site: siteId,
    savedAt: data.savedAt || iso(realNow()),
    example: !!data.example,
    asOf: data.asOf || null,
    patients: migratePatients(data.patients || {}),
    unassigned: data.unassigned || [],
    discharged: keptDischarged(prevDischarged, data)
  });
  // A keyed room ("ld:236") whose unit exists here but whose room is not on this layout is added, not dropped.
  let added = false;
  for (const k of Object.keys(state.patients)) {
    const sk = splitKey(k), u = unitById(sk.unit);
    if (u && sk.room && u.rooms.indexOf(sk.room) < 0) { u.rooms.push(sk.room); added = true; }
  }
  if (added) saveLayout();
  sweepOrphans();
  return saveState();
}


/* Fields the dictation would change on a patient who already has a value there, so nothing is overwritten unseen. */
function overwriteNotes(parsed, ex) {
  if (!ex || !parsed) return [];
  const a = parsed.applied || {}, out = [];
  const chk = (label, cur, nxt) => { if (nxt && cur && String(cur) !== String(nxt)) out.push(label + " changes from " + cur + " to " + nxt); };
  chk("G/P", ex.gp, a.gp); chk("GA", ex.ga, a.ga); chk("Age", ex.age, a.age); chk("Nurse", ex.nurse, a.nurse);
  chk("EBL", fget(ex, "ebl").value && String(fget(ex, "ebl").value).replace(/\D/g, ""), a.ebl);
  if (a.provider_name && ex.provider_name) chk("Provider", provLabel(ex), provLabel({ provider: a.provider, provider_name: a.provider_name, provider_clinic: a.provider_clinic }));
  return out;
}

/* v90: a parse that cannot be saved must never look like a live Confirm and save that does nothing.
   The button stays tappable; tapping it puts the reason right beside the button and highlights it. */
function showConfirmBlocked(box, parsed, extra) {
  const why = document.getElementById("parseConfirmWhy");
  const errs = (parsed && parsed.errors || []).slice();
  if (parsed && !parsed.room && !errs.some(e => /room/i.test(e))) errs.push("No room was found, so nothing was saved.");
  let msg = extra || errs.join(" ") || "This update cannot be saved yet.";
  if (why) {
    why.hidden = false;
    why.textContent = "Not saved: " + msg;
    why.classList.add("flash");
    try { why.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  }
  const top = box && box.querySelector(".err");
  if (top && top !== why) {
    top.classList.add("flash");
    try { top.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  }
}


/* v91: 1-Tap Room Fix inside the Parsed Preview Card.
   Whenever a dictation parse fails to resolve a valid room (or hits a skipped room like 230),
   show compact 1-tap room pills so tapping a room immediately assigns it and enables Confirm and save. */
function assignRoomToParsed(parsed, roomKey, consultMeta) {
  if (!parsed || !roomKey) return parsed;
  const next = Object.assign({}, parsed, {
    room: roomKey,
    errors: (parsed.errors || []).filter(e => !/room|not on|not an off-floor|no room/i.test(String(e))),
    applied: Object.assign({}, parsed.applied || {})
  });
  if (consultMeta) {
    next.applied.offFloor = true;
    next.applied.offFloorLoc = consultMeta.loc;
    next.applied.offFloorRoom = consultMeta.rm;
    next.applied.offFloorTag = consultMeta.loc === "ED" ? "ED" : "Consult";
  } else {
    delete next.applied.offFloor;
    delete next.applied.offFloorLoc;
    delete next.applied.offFloorRoom;
    delete next.applied.offFloorTag;
  }
  const hasPayload = !!(next.initials || (next.tokens && next.tokens.length) || Object.keys(next.applied || {}).length);
  next.ok = !!(next.room && next.errors.length === 0 && hasPayload);
  return next;
}

function buildRoomFixHtml(activeTabId) {
  const tabs = layout.map(u => ({ id: u.id, label: u.tab || u.code || u.name, u: u }));
  tabs.push({ id: "__consult", label: "ED / Off-Floor", u: null });
  const tabId = activeTabId || (tabs[0] && tabs[0].id) || "__consult";
  const tabBtns = tabs.map(t =>
    `<button type="button" class="rf-tab${t.id === tabId ? " is-active" : ""}" data-rf-tab="${esc(t.id)}">${esc(t.label)}</button>`
  ).join("");
  let bodyHtml = "";
  if (tabId === "__consult") {
    bodyHtml = `<div class="rf-consult-row">
      <select id="rfConsultLoc" aria-label="Consult unit">
        <option value="ED">ED</option><option value="3S">3S</option><option value="5S">5S</option>
        <option value="6S">6S</option><option value="ICU">ICU</option><option value="Med-Surg">Med-Surg</option>
      </select>
      <input id="rfConsultRm" type="text" placeholder="Room #" aria-label="Consult room number" maxlength="8">
      <button type="button" class="rf-pill rf-assign-btn" id="rfConsultAssign">Assign</button>
    </div>`;
  } else {
    const u = layout.find(x => x.id === tabId) || layout[0];
    const keys = u ? unitKeys(u) : [];
    bodyHtml = `<div class="rf-pills">` + keys.map(k => {
      const occ = patientAt(k);
      const lbl = roomLabel(k, false);
      const tag = occ && occ.initials ? ` <span class="rf-occ">(${esc(occ.initials)})</span>` : "";
      return `<button type="button" class="rf-pill${occ ? " is-occ" : ""}" data-rf-room="${esc(k)}">${esc(lbl)}${tag}</button>`;
    }).join("") + `</div>`;
  }
  return `<div class="room-fix-wrap" id="roomFixWrap" role="region" aria-label="Quick room fix">
    <div class="rf-head"><span class="rf-title">⚡ Quick room fix — tap to assign:</span><div class="rf-tabs">${tabBtns}</div></div>
    <div class="rf-body">${bodyHtml}</div>
  </div>`;
}

function wireRoomFix(box, parsed, activeTabId) {
  const wrap = box.querySelector("#roomFixWrap");
  if (!wrap) return;
  wrap.querySelectorAll("[data-rf-tab]").forEach(btn => {
    btn.onclick = () => {
      const nextTab = btn.getAttribute("data-rf-tab");
      wrap.outerHTML = buildRoomFixHtml(nextTab);
      wireRoomFix(box, parsed, nextTab);
    };
  });
  wrap.querySelectorAll("[data-rf-room]").forEach(btn => {
    btn.onclick = () => {
      const rk = btn.getAttribute("data-rf-room");
      const updated = assignRoomToParsed(parsed, rk);
      showPreview(updated);
    };
  });
  const assignBtn = wrap.querySelector("#rfConsultAssign");
  if (assignBtn) {
    assignBtn.onclick = () => {
      const loc = (wrap.querySelector("#rfConsultLoc") || {}).value || "ED";
      const rm = String((wrap.querySelector("#rfConsultRm") || {}).value || "").trim().toUpperCase();
      if (!rm) return;
      const updated = assignRoomToParsed(parsed, "consult:" + loc + " " + rm, { loc: loc, rm: rm });
      showPreview(updated);
    };
  }
}

function showPreview(parsed) {
  try {
    if (boardTeach && parsed && parsed._mdResult && !(parsed.undoneIds || []).length) {
      const inp = document.getElementById("dictation");
      if (inp && inp.value.trim() === String(parsed.raw || "").trim()) boardTeach.snapshot(inp.value);
    }
  } catch (e) {}
  const box = document.getElementById("preview");
  pendingParse = parsed;
  box.hidden = false;
  box.className = "preview";
  if (!parsed || (!parsed.ok && !parsed.tokens.length && !parsed.initials)) {
    const canFixRoom = !!(parsed && parsed.raw && !parsed.room);
    box.innerHTML = `<h3>Parsed preview</h3><p class="err">${esc((parsed && parsed.errors || []).join(" "))}</p>` +
      (canFixRoom ? buildRoomFixHtml() : "");
    if (canFixRoom) wireRoomFix(box, parsed);
    return;
  }
  const existing = parsed.room ? patientAt(parsed.room) : null;
  const warn = existing && parsed.initials && existing.initials && existing.initials.toUpperCase() !== parsed.initials
    ? `<p class="err">Room ${esc(roomLabel(parsed.room, true))} already has ${esc(existing.initials)}. Confirm only if you mean to replace them.</p>` : "";
  const items = [];
  if (parsed.room) items.push("Room " + roomLabel(parsed.room, true) + (existing ? (" (now " + (existing.initials || "empty") + ")") : " (empty)"));
  items.push(...parsed.tokens);
  /* v67: each parsed field on its own line with its label in bold; anything the parser corrected is highlighted so a
     mishear ("heard 'happy' -> epidural") is caught before Confirm and save. */
  const KEYS = /^(Room|Initials|Age|G\/P|GA|Exam|Oxytocin|Miso|Cook|Epidural|Delivery|Nurse|EBL|Nitrous|Indication|Magnesium|PPD\/POD|Status|Provider|Notes:)(?=\s)/;
  const li = t => { const m = String(t).match(KEYS); return m ? `<li><span class="k">${esc(m[1])}</span>${esc(String(t).slice(m[1].length))}</li>` : `<li>${esc(t)}</li>`; };
  const fx = parsed.corrections || [];
  const fxWords = fx.filter(f => f.kind !== "number"), fxNums = fx.filter(f => f.kind === "number");
  const fixHtml = fx.length ? `<div class="dict-fixes" role="note"><p class="fix-h">Auto-corrected (tap any chip to undo):</p><div class="md-chips">` +
    fx.map(f => f.id
      ? `<button type="button" class="md-chip" data-undo-id="${esc(f.id)}" title="Tap to undo this correction">heard “${esc(f.heard)}” → <strong>${esc(f.as)}</strong> <span class="md-chip-x">×</span></button>`
      : `<span class="md-chip">heard “${esc(f.heard)}” → <strong>${esc(f.as)}</strong></span>`
    ).join("") + `</div></div>` : "";
  box.innerHTML = `<h3>Parsed preview — confirm to save</h3>
    ${parsed.errors.length ? `<p class="err">${parsed.errors.map(esc).join(" ")}</p>` : ""}
    ${!parsed.room ? buildRoomFixHtml() : ""}
    ${warn}
    <ul class="dict-fields">${items.map(li).join("")}</ul>
    ${fixHtml}
    ${overwriteNotes(parsed, existing).length ? `<p class="err">Replaces what is on the card: ${overwriteNotes(parsed, existing).map(esc).join("; ")}.</p>` : ""}
    <div class="actions">
      <button type="button" class="cancel" id="parseCancel">Cancel</button>
      <button type="button" class="ok" id="parseConfirm" ${parsed.ok ? "" : 'aria-disabled="true"'}>Confirm and save</button>
    </div>
    <p class="err" id="parseConfirmWhy" hidden></p>`;
  if (!parsed.room) wireRoomFix(box, parsed);
  box.querySelectorAll("[data-undo-id]").forEach(btn => {
    btn.onclick = () => {
      const uid = btn.getAttribute("data-undo-id");
      const nextUndone = new Set(parsed.undoneIds || []);
      if (uid) nextUndone.add(uid);
      const undoneFix = (parsed.corrections || []).find(f => f.id === uid);
      if (undoneFix && self.MedDictateUIKit) self.MedDictateUIKit.noteUndo(undoneFix.heard, undoneFix.as);
      showPreview(parseDictation(parsed.raw, nextUndone));
    };
  });
  if (self.MedDictateUIKit) self.MedDictateUIKit.decorateUndoChips(box, "data-undo-id", id => {
    const f = (parsed.corrections || []).find(x => x.id === id);
    return f ? { from: f.heard, to: f.as } : null;
  });
  document.getElementById("parseCancel").onclick = () => { pendingParse = null; box.hidden = true; };
  const c = document.getElementById("parseConfirm");
  if (c) c.onclick = () => {
    if (!pendingParse || !pendingParse.ok || !pendingParse.room) {
      showConfirmBlocked(box, pendingParse);
      return;
    }
    const room = pendingParse.room;
    try {
      applyParsed(pendingParse);
    } catch (e) {
      showConfirmBlocked(box, pendingParse, "Could not save this update. " + ((e && e.message) || ""));
      return;
    }
    pendingParse = null;
    box.hidden = true;
    document.getElementById("dictation").value = "";
    render();
    if (room) offerLogPrompt(room);
  };
}

function openShareDialog() {
  document.getElementById("shareDlgText").textContent = SHARE_DISCLAIMER;
  document.getElementById("shareMask").classList.add("show");
}
function closeShareDialog() {
  document.getElementById("shareMask").classList.remove("show");
}
function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function downloadBoardFile() {
  downloadBlob(new Blob([JSON.stringify(sharePayload(), null, 2)], { type: "application/json" }), boardFileName());
}
async function shareFile(file, title, text, fallback) {
  try {
    if (navigator.share) {
      const canFiles = !navigator.canShare || navigator.canShare({ files: [file] });
      if (canFiles) { await navigator.share({ title: title, text: text, files: [file] }); return; }
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  fallback();
}
/* Readable share (default): PDF attachment plus a plain-text summary in the message body. */
async function doShare() {
  closeShareDialog();
  const pdf = new Blob([boardPDF()], { type: "application/pdf" });
  const file = new File([pdf], pdfFileName(), { type: "application/pdf" });
  await shareFile(file, boardTitle(), boardText(), () => downloadBlob(pdf, pdfFileName()));
}
/* Share with another device: a tappable link (board.html#board=...) plus a readable summary.
   A .json data file opened from AirDrop/Files shows as raw code on iPhone, so the link is the default.
   Save data file remains for Import board file. The hash never reaches a server. */
async function doShareData() {
  closeShareDialog();
  await openShareLinkPanel();
}

function boardPageUrl() {
  let path = location.pathname || "/board.html";
  if (/\/index\.html$/i.test(path)) path = path.replace(/\/index\.html$/i, "/board.html");
  else if (!/board\.html$/i.test(path)) path = path.replace(/\/?$/, "/") + "board.html";
  return location.origin + path;
}
function bytesToB64url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlToBytes(s) {
  s = String(s || "").trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  try { s = decodeURIComponent(s); } catch (e) {}
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function encodeBoardHash(obj) {
  const json = new TextEncoder().encode(JSON.stringify(obj));
  let token = bytesToB64url(json);
  if (typeof CompressionStream === "function") {
    try {
      const zTok = "z." + bytesToB64url(await deflateRaw(json));
      if (zTok.length < token.length) token = zTok;
    } catch (e) {}
  }
  return token;
}
async function decodeBoardHash(s) {
  s = String(s || "").trim();
  if (/^z\./i.test(s)) {
    const bytes = await inflateRaw(b64urlToBytes(s.slice(2)));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  return decodeHashJSON(s);
}
async function boardShareUrl() {
  return boardPageUrl() + "#board=" + await encodeBoardHash(sharePayload());
}
function deviceShareText() {
  const body = boardText().split("\n");
  if (body[0] === SHARE_DISCLAIMER) body.shift();
  while (body[0] === "") body.shift();
  return SHARE_DISCLAIMER + "\n\nOpen the link on a phone that has OB OnCall to import this board. The app will ask first. The link stays on the phones; it is not sent to a server.\n\n" + body.join("\n");
}
function setShareLinkStatus(msg) {
  const el = document.getElementById("shareLinkStatus");
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || "";
}
async function copyShareText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch (e) {}
  const ta = document.createElement("textarea");
  ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.left = "-9999px";
  document.body.appendChild(ta); ta.focus(); ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) {}
  ta.remove();
  return ok;
}
async function openShareLinkPanel() {
  const mask = document.getElementById("shareLinkMask");
  const preview = document.getElementById("shareLinkPreview");
  const box = document.getElementById("shareLinkUrlBox");
  const disc = document.getElementById("shareLinkDisclaimer");
  if (disc) disc.textContent = SHARE_DISCLAIMER;
  const text = deviceShareText();
  const url = await boardShareUrl();
  if (preview) preview.textContent = text;
  if (box) {
    const short = url.replace(/#board=.*/, "#board=…");
    box.textContent = short + " (" + url.length + " characters, ready to share)";
  }
  mask._share = { text: text, url: url, title: boardTitle() };
  setShareLinkStatus("");
  mask.classList.add("show");
}
function closeShareLinkPanel() {
  const mask = document.getElementById("shareLinkMask");
  if (mask) mask.classList.remove("show");
}
async function sendBoardLink() {
  const mask = document.getElementById("shareLinkMask");
  const pack = (mask && mask._share) || {};
  const url = pack.url || await boardShareUrl();
  const text = pack.text || deviceShareText();
  const title = pack.title || boardTitle();
  try {
    if (navigator.share) {
      await navigator.share({ title: title, text: text, url: url });
      setShareLinkStatus("Link handed to the share sheet. On the other phone, open it and confirm Import this board?");
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  const ok = await copyShareText(url);
  setShareLinkStatus(ok ? "Sharing is not available here, so the link was copied. Paste it on the other phone." : "Copy the link below and send it. Do not send the raw data file if you can send the link.");
}

async function onLoadSharedFile(file) {
  try {
    const data = JSON.parse(await file.text());
    await importDecoded(data, importStatusSay, "file");
  } catch (e) {
    importStatusSay("Could not load that file. " + (e && e.message ? e.message : ""));
  }
}

/* ---------- Readable output: PDF, plain-text email body, and print view (30 Nov 2026) ----------
   Share used to send only the JSON data file (for "Load shared board"); mail apps show that as raw code.
   Now the readable PDF is the default share, the email body carries a plain-text summary, and Print uses
   a clean table. The JSON data file is still available for loading the board on another device. */
const SUMMARY_IDS = { ebl: 1, exam: 1, oxytocin: 1, cook: 1, epidural: 1, delivery_route: 1, delivery_time: 1, who_delivered: 1, unit_status: 1, ppd: 1, issues: 1, labs: 1 };
function plain(s) {
  return String(s == null ? "" : s)
    .replace(/[\u2212\u2013\u2014]/g, "-").replace(/\u00b7/g, ";").replace(/\u2265/g, ">=").replace(/\u2264/g, "<=")
    .replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/\u2026/g, "...").replace(/\u00b0/g, " deg")
    .replace(/\u2192/g, "->").replace(/\u00d7/g, "x")
    .normalize("NFKD").replace(/[^\x20-\x7E]/g, "");
}
function rowFor(key, p, now) {
  const u = key ? unitOfKey(key) : null;
  const isLD = !u || u.kind === "ld";
  const mode = p.mode || defaultMode(u);
  const type = isLD ? (optionLabel("__mode", mode)) : (mode === "antepartum" ? "AP" : (mode === "postpartum" ? "PP" : mode));
  const extra = [];
  for (const it of enabledItems(mode)) {
    if (SUMMARY_IDS[it.id]) continue;
    const v = fget(p, it.id).value;
    if (!v) continue;
    const shown = (it.type === "chip" || it.type === "yn") ? optionLabel(it.id, v) : v;
    const lab = it.label || it.id;
    extra.push(String(shown).toUpperCase().indexOf(lab.toUpperCase()) === 0 ? shown : (lab + ": " + shown));
  }
  const details = [p.nurse ? "RN: " + p.nurse : "", p.indication, fieldSummary(p), extra.join("; "), p.status, p.notes ? "Notes: " + p.notes : ""].filter(Boolean).join(" | ");
  const gaps = gapsFor(Object.assign({ room: key || "", unassigned: !key }, p), now).map(g => g.text);
  return {
    room: key ? roomLabel(key, false) : "-",
    initials: p.initials || "-",
    type: type,
    gpga: [p.age ? p.age + "y" : "", p.gp, p.ga].filter(Boolean).join(", "),
    provider: provLabel(p),
    details: details,
    plan: p.next_step || "",
    gaps: gaps.join("; ")
  };
}
function boardGroups() {
  const now = clock();
  const groups = layout.map(u => {
    const ks = unitKeys(u);
    const occ = ks.filter(k => patientAt(k));
    return { title: u.name, code: u.code, total: ks.length, occupied: occ.length, rows: occ.map(k => rowFor(k, patientAt(k), now)) };
  });
  const un = state.unassigned || [];
  if (un.length) groups.push({ title: "Unassigned (no room)", code: "", total: 0, occupied: un.length, rows: un.map(p => rowFor("", p, now)) });
  return groups;
}
function boardHeading() {
  return {
    title: plain(boardTitle().replace(" \u00b7 ", " - ")).toUpperCase(),
    when: (state.example ? "EXAMPLE DATA - " : "") + plain(fmtDateTime(iso(clock()))),
    occ: roomList().filter(k => patientAt(k)).length + " of " + roomList().length + " rooms occupied"
  };
}
const PRINT_NOTE = "Initials only. Not the medical record. Destroy after checkout.";
function boardText() {
  const h = boardHeading();
  const out = [SHARE_DISCLAIMER, "", h.title, h.when + " - " + h.occ, ""];
  for (const g of boardGroups()) {
    out.push(plain(g.title).toUpperCase() + (g.total ? " (" + g.occupied + " of " + g.total + " occupied)" : ""));
    if (!g.rows.length) out.push("  No patients.");
    for (const r of g.rows) {
      out.push("  " + plain([(g.code ? g.code + " " : "") + r.room, r.initials, r.type, r.gpga, r.provider].filter(Boolean).join(" - ")));
      if (r.details) out.push("    " + plain(r.details));
      if (r.plan) out.push("    Plan: " + plain(r.plan));
      if (r.gaps) out.push("    Gaps: " + plain(r.gaps));
    }
    out.push("");
  }
  out.push(PRINT_NOTE);
  return out.join("\n");
}
function boardPDF() {
  const W = 792, H = 612, M = 36;
  const cols = [["Room", 40], ["Pt", 34], ["Type", 50], ["Age, G/P, GA", 62], ["Provider", 52], ["Status and key fields", 218], ["Plan / next", 170], ["Checkout gaps", 94]];
  const esc2 = s => "(" + plain(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)") + ")";
  const charW = 0.5;
  const wrap = (text, width, size) => {
    const max = Math.max(1, Math.floor(width / (size * charW))); const out = []; let line = "";
    for (const w0 of plain(text).split(/\s+/).filter(Boolean)) {
      let w = w0;
      while (w.length > max) { if (line) { out.push(line); line = ""; } out.push(w.slice(0, max)); w = w.slice(max); }
      if (!line) line = w; else if ((line + " " + w).length <= max) line += " " + w; else { out.push(line); line = w; }
    }
    if (line) out.push(line);
    return out.length ? out : [""];
  };
  const pages = []; let ops = [], y = 0;
  const T = (x, yy, s, size, bold) => ops.push("BT /" + (bold ? "F2" : "F1") + " " + size + " Tf " + x.toFixed(1) + " " + yy.toFixed(1) + " Td " + esc2(s) + " Tj ET");
  const L = (x1, y1, x2, y2, w) => ops.push((w || 0.5) + " w " + x1.toFixed(1) + " " + y1.toFixed(1) + " m " + x2.toFixed(1) + " " + y2.toFixed(1) + " l S");
  const hd = boardHeading();
  const footer = n => { L(M, 40, W - M, 40, 0.5); T(M, 28, PRINT_NOTE, 8, true); T(W - M - 60, 28, "Page " + n, 8, false); };
  const colHead = () => {
    let x = M;
    for (const [c, w] of cols) { T(x + 2, y, c, 7.5, true); x += w; }
    y -= 5; L(M, y, W - M, y, 0.8); y -= 10;
  };
  const newPage = () => {
    if (ops.length) { footer(pages.length + 1); pages.push(ops); }
    ops = []; y = H - M - 6;
    T(M, y, hd.title, 15, true); y -= 15;
    T(M, y, hd.when + "    " + hd.occ, 9, false); y -= 18;
  };
  newPage();
  for (const g of boardGroups()) {
    if (y < 110) newPage();
    T(M, y, plain(g.title).toUpperCase() + (g.total ? "  (" + g.occupied + " of " + g.total + " occupied)" : ""), 10.5, true); y -= 14;
    if (!g.rows.length) { T(M + 2, y, "No patients.", 8.5, false); y -= 18; continue; }
    colHead();
    for (const r of g.rows) {
      const vals = [(g.code && layout.length > 1 ? g.code + " " : "") + r.room, r.initials, r.type, r.gpga, r.provider, r.details, r.plan, r.gaps];
      const cells = vals.map((v, i) => wrap(v, cols[i][1] - 5, 8));
      const lines = Math.max(...cells.map(c => c.length));
      const h = lines * 10 + 4;
      if (y - h < 52) { newPage(); T(M, y, plain(g.title).toUpperCase() + " (continued)", 10.5, true); y -= 14; colHead(); }
      let x = M;
      cells.forEach((c, i) => { c.forEach((ln, j) => T(x + 2, y - j * 10, ln, 8, i < 2)); x += cols[i][1]; });
      y -= h; L(M, y + 7, W - M, y + 7, 0.2);
    }
    y -= 10;
  }
  footer(pages.length + 1); pages.push(ops);
  const objs = []; const add = s => { objs.push(s); return objs.length; };
  add("<< /Type /Catalog /Pages 2 0 R >>"); add("PAGES");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const kids = [];
  for (const pg of pages) {
    const stream = pg.join("\n");
    const c = add("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
    kids.push(add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + c + " 0 R >>"));
  }
  objs[1] = "<< /Type /Pages /Kids [" + kids.map(k => k + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
  const xref = out.length;
  out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R /Info << /Title (" + hd.title + ") >> >>\nstartxref\n" + xref + "\n%%EOF\n";
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
function pdfFileName() { return "unit-board-" + siteId + "-" + stampHHMM() + ".pdf"; } // v66: no calendar date in file names
function stampHHMM() { return (PG ? PG.tod(new Date()) : fmtTime(iso(new Date()))).replace(":", ""); }
function renderPrintView() {
  const el = document.getElementById("printView");
  if (!el) return;
  const hd = boardHeading();
  let h = `<h1>${esc(hd.title)}</h1><p class="pv-meta">${esc(hd.when)} · ${esc(hd.occ)}</p>`;
  for (const g of boardGroups()) {
    h += `<h2>${esc(g.title)}${g.total ? ` <span>(${g.occupied} of ${g.total} occupied)</span>` : ""}</h2>`;
    if (!g.rows.length) { h += `<p class="pv-none">No patients.</p>`; continue; }
    h += `<table><thead><tr><th>Room</th><th>Pt</th><th>Type</th><th>Age, G/P, GA</th><th>Provider</th><th>Status and key fields</th><th>Plan / next</th><th>Checkout gaps</th></tr></thead><tbody>` +
      g.rows.map(r => `<tr><td><b>${esc(r.room)}</b></td><td><b>${esc(r.initials)}</b></td><td>${esc(r.type)}</td><td>${esc(r.gpga)}</td><td>${esc(r.provider)}</td><td>${esc(r.details)}</td><td>${esc(r.plan)}</td><td>${esc(r.gaps)}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  h += `<p class="pv-note">${esc(PRINT_NOTE)}</p>`;
  el.innerHTML = h;
}
function printBoard() {
  const iosStandalone = (/iPad|iPhone|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) &&
    !!(navigator.standalone || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches));
  if (iosStandalone) { doShare(); return; }
  renderPrintView();
  window.print();
}
window.addEventListener("beforeprint", () => { if (!document.body.classList.contains("print-handoff")) renderPrintView(); });

/* ---------- One-tap board link: #board=<base64 JSON> or #board=z.<deflate-raw> (or #bundle=).
   The hash never reaches the web server; it is cleared from the address bar before the confirm. ---------- */
function decodeHashJSON(b64) {
  let s = String(b64 || "").trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  try { s = decodeURIComponent(s); } catch (e) {}
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder("utf-8").decode(bytes));
}
function encodeHashJSON(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/* Import prompt (QR scan, pasted link or code, board file, one-tap link). Default: Fill empty rooms only. */
function importBoardMessage(board, plan) {
  const sitePart = importSiteNote(board);
  return plan.summary + "." + sitePart + " Data stays on this device; nothing is sent to a server.";
}
function importPreviewRows(title, items, cls) {
  const wrap = document.createElement("div");
  wrap.className = "imp-sec " + cls;
  const h = document.createElement("h3");
  h.textContent = title + " (" + items.length + ")";
  wrap.appendChild(h);
  const ul = document.createElement("ul");
  items.forEach(t => { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
  wrap.appendChild(ul);
  return wrap;
}
function askImportBoard(board, plan) {
  return new Promise(resolve => {
    const mask = document.getElementById("importBoardMask");
    const text = document.getElementById("importBoardText");
    const box = document.getElementById("importBoardPreview");
    const nIn = board && board.patients ? Object.keys(board.patients).filter(k => board.patients[k]).length : 0;
    const unIn = board && Array.isArray(board.unassigned) ? board.unassigned.length : 0;
    const has = boardHasPatients();
    const nothing = plan.fill.length === 0 && plan.unassignedAdded.length === 0;
    if (!mask || !box) { resolve(confirm(plan.summary + ". Replace the whole board instead? Cancel keeps this board as it is.") ? "replace" : false); return; }
    if (text) text.textContent = importBoardMessage(board, plan);
    box.textContent = "";
    if (plan.fill.length) box.appendChild(importPreviewRows("Will fill", plan.fill.map(f => f.room + " \u00b7 " + (f.initials || "patient")), "fills"));
    if (plan.keep.length) box.appendChild(importPreviewRows("Kept as they are", plan.keep.map(k => k.room + " \u00b7 " + (k.initials || "patient")), "keeps"));
    if (plan.conflicts.length) box.appendChild(importPreviewRows("Conflicts (not copied; fix by hand if needed)", plan.conflicts.map(c => c.text), "conflicts"));
    if (plan.unassignedAdded.length) {
      const n = plan.unassignedAdded.length;
      const p = document.createElement("p"); p.className = "imp-note";
      p.textContent = n + " patient" + (n === 1 ? "" : "s") + " without a room will also be added.";
      box.appendChild(p);
    }
    if (nothing) {
      const p = document.createElement("p"); p.className = "imp-note";
      p.textContent = "Nothing new to fill: every incoming room is already filled here, or is a conflict.";
      box.appendChild(p);
    }
    const rn = document.createElement("p"); rn.className = "imp-note";
    rn.textContent = "Replace whole board loads all " + nIn + " patient" + (nIn === 1 ? "" : "s") + (unIn ? " and " + unIn + " unassigned" : "") +
      " from the incoming board with its room layout" + (has ? " and removes the " + boardPatientCount() + " on this device" : "") + ".";
    box.appendChild(rn);
    const q = document.getElementById("importBoardQ");
    if (q) q.textContent = "Import this board?";
    const fill = document.getElementById("importBoardFill"), rep = document.getElementById("importBoardYes");
    fill.textContent = "Fill empty rooms only";
    rep.textContent = "Replace whole board";
    const done = v => { mask.classList.remove("show"); resolve(v); };
    fill.onclick = () => done("fill");
    rep.onclick = () => done("replace");
    document.getElementById("importBoardNo").onclick = () => done(false);
    mask.classList.add("show");
  });
}
async function hashImport() {
  const m = location.hash.match(/^#(board|bundle)=(.+)$/);
  if (!m) return false;
  // In a browser tab (not the installed app) the board would land in that tab's own storage. Offer to copy the link instead.
  if (!isStandalone()) { showTabBanner(location.href); return true; }
  history.replaceState(null, "", location.pathname + location.search);
  let data;
  try { data = await decodeBoardHash(m[2]); } catch (e) { importStatusSay("That board link could not be read."); return true; }
  await importDecoded(data, importStatusSay, "link");
  return true;
}

/* ---------- Rooms & units editor (layout only; saved on this device) ---------- */
let roomsDraft = null;
let roomsConfirmOrphans = false;
function presetLinks() {
  const base = location.origin + location.pathname;
  return (self.LD_BOARD_PRESETS || []).map(pr => ({ id: pr.id, label: pr.label, url: base + "?unit=" + encodeURIComponent(pr.id) }));
}
function openRooms() {
  roomsDraft = JSON.parse(JSON.stringify(layout));
  roomsConfirmOrphans = false;
  renderRooms("");
  document.getElementById("roomsMask").classList.add("show");
}
function closeRooms() {
  roomsDraft = null;
  document.getElementById("roomsMask").classList.remove("show");
}
function renderRooms(msg) {
  const box = document.getElementById("roomsBody");
  const kindOpts = sel => Object.keys(KIND_LABEL).map(k => `<option value="${k}"${k === sel ? " selected" : ""}>${esc(KIND_LABEL[k])}</option>`).join("");
  const presets = (self.LD_BOARD_PRESETS || []).map(pr => `<option value="${esc(pr.id)}">${esc(pr.label)}</option>`).join("");
  const total = roomsDraft.reduce((n, u) => n + u.rooms.length, 0);
  box.innerHTML = `
    <p class="hint">Room list for this board, saved on this device only. No patient data is kept here. ${total} rooms in ${roomsDraft.length} unit${roomsDraft.length === 1 ? "" : "s"}.</p>
    <div class="preset-row">
      <label for="presetSel">Start from a preset</label>
      <div class="row"><select id="presetSel">${presets}</select><button type="button" id="presetApply">Use preset</button></div>
    </div>
    ${roomsDraft.map((u, i) => `<fieldset class="unit-edit" data-i="${i}">
      <legend>${esc(u.name || "Unit " + (i + 1))}</legend>
      <div class="ue-row">
        <label>Unit name <input type="text" data-k="name" value="${esc(u.name)}" maxlength="40"></label>
        <label class="short">Code <input type="text" data-k="code" value="${esc(u.code)}" maxlength="8" autocapitalize="characters"></label>
      </div>
      <label>Type <select data-k="kind">${kindOpts(u.kind)}</select></label>
      <label>Rooms (ranges and single rooms, e.g. 1-20, 25, 30-32) <input type="text" data-k="rooms" value="${esc(roomsToSpec(u.rooms))}" autocomplete="off"></label>
      <div class="ue-row ue-one">
        <input type="text" data-k="one" placeholder="Room" aria-label="Single room for ${esc(u.name)}" maxlength="6" autocapitalize="characters">
        <button type="button" data-act="add">Add room</button>
        <button type="button" data-act="remove">Remove room</button>
      </div>
      <div class="ue-foot"><span class="ue-count">${u.rooms.length} room${u.rooms.length === 1 ? "" : "s"}</span>
        <button type="button" class="ue-del" data-act="del-unit"${roomsDraft.length < 2 ? " disabled" : ""}>Remove unit</button></div>
    </fieldset>`).join("")}
    <button type="button" class="add-unit" id="addUnit">+ Add unit</button>
    <div class="preset-links">
      <h3>Open a preset directly</h3>
      <p class="hint">Each link opens its own board on that device, with its own saved rooms and patients.</p>
      ${presetLinks().map(l => `<div class="pl-row"><span>${esc(l.label)}</span><code>${esc(l.url)}</code><button type="button" data-copy="${esc(l.url)}">Copy link</button></div>`).join("")}
    </div>
    <p id="roomsMsg" class="rooms-msg" role="status"${msg ? "" : " hidden"}>${esc(msg || "")}</p>`;
  box.querySelectorAll("fieldset.unit-edit").forEach(fs => {
    const i = parseInt(fs.dataset.i, 10);
    const u = roomsDraft[i];
    fs.querySelector('[data-k="name"]').addEventListener("input", ev => { u.name = ev.target.value; u.tab = ""; fs.querySelector("legend").textContent = u.name || ("Unit " + (i + 1)); });
    fs.querySelector('[data-k="code"]').addEventListener("input", ev => { u.code = ev.target.value.toUpperCase(); });
    fs.querySelector('[data-k="kind"]').addEventListener("change", ev => {
      const old = u.kind;
      u.kind = ev.target.value;
      if (!u.name || u.name === KIND_LABEL[old] || u.name === KIND_LABEL[old].replace(" (combined)", "")) u.name = KIND_LABEL[u.kind].replace(" (combined)", "");
      if (!u.code || u.code === KIND_CODE[old]) u.code = KIND_CODE[u.kind];
      renderRooms("");
    });
    fs.querySelector('[data-k="rooms"]').addEventListener("change", ev => { u.rooms = parseRooms(ev.target.value); renderRooms(""); });
    const one = fs.querySelector('[data-k="one"]');
    fs.querySelector('[data-act="add"]').onclick = () => {
      const r = parseRooms(one.value);
      if (!r.length) return renderRooms("Type a room number first.");
      r.forEach(x => { if (u.rooms.indexOf(x) < 0) u.rooms.push(x); });
      renderRooms("Added " + r.join(", ") + " to " + u.name + ". Not saved yet.");
    };
    fs.querySelector('[data-act="remove"]').onclick = () => {
      const r = parseRooms(one.value);
      if (!r.length) return renderRooms("Type a room number first.");
      u.rooms = u.rooms.filter(x => r.indexOf(x) < 0);
      renderRooms("Removed " + r.join(", ") + " from " + u.name + ". Not saved yet.");
    };
    fs.querySelector('[data-act="del-unit"]').onclick = () => {
      if (roomsDraft.length < 2) return;
      roomsDraft.splice(i, 1);
      renderRooms("Removed " + (u.name || "unit") + ". Not saved yet.");
    };
  });
  document.getElementById("addUnit").onclick = () => {
    roomsDraft.push({ id: "u" + Date.now().toString(36), name: "Postpartum", code: "PP", kind: "pp", rooms: [] });
    renderRooms("Added a unit. Set its rooms, then Save.");
  };
  document.getElementById("presetApply").onclick = () => {
    const id = document.getElementById("presetSel").value;
    if (!SITES[id]) return;
    roomsDraft = defaultLayoutFor(SITES[id]);
    roomsConfirmOrphans = false;
    renderRooms("Preset loaded into the editor. Tap Save rooms to use it on this board.");
  };
  box.querySelectorAll("button[data-copy]").forEach(b => b.onclick = () => copyText(b.dataset.copy, b));
}
function copyText(text, btn) {
  const done = ok => { if (btn) { btn.textContent = ok ? "Copied" : "Select and copy"; setTimeout(() => { btn.textContent = "Copy link"; }, 1600); } };
  try {
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); return; }
  } catch (e) {}
  const ta = document.createElement("textarea");
  ta.value = text; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
  ta.remove(); done(ok);
}
async function saveRooms() {
  const next = normLayout(roomsDraft);
  const empty = next.filter(u => !u.rooms.length);
  if (!next.length) return renderRooms("Add at least one unit.");
  if (empty.length) return renderRooms(empty.map(u => u.name).join(", ") + " has no rooms. Add rooms or remove the unit.");
  const codes = next.map(u => u.code);
  if (new Set(codes).size !== codes.length) return renderRooms("Each unit needs its own short code (for dictation, e.g. LD 5 or AP 12).");
  const keys = new Set([].concat(...next.map(u => u.rooms.map(r => keyOf(u.id, r)))));
  const orphans = Object.keys(state.patients || {}).filter(k => !keys.has(k));
  if (orphans.length && !roomsConfirmOrphans) {
    roomsConfirmOrphans = true;
    return renderRooms(orphans.length + " patient" + (orphans.length > 1 ? "s are" : " is") + " in a room you removed. They will move to Unassigned (nothing is deleted). Tap Save rooms again to confirm.");
  }
  layout = next;
  saveLayout();
  if (sweepOrphans()) await saveState();
  closeRooms();
  render();
}

function fillSiteSelect() {
  const sel = document.getElementById("siteSelect");
  if (!sel) return;
  sel.innerHTML = Object.keys(SITES).map(id => {
    const name = SITES[id].siteName || id;
    return `<option value="${id}"${id === siteId ? " selected" : ""}>${name}</option>`;
  }).join("");
  sel.onchange = () => {
    const next = sel.value;
    if (!SITES[next] || next === siteId) return;
    const url = new URL(location.href);
    url.searchParams.set("site", next);
    location.search = url.searchParams.toString();
  };
}


function closeOpenCards() {
  document.querySelectorAll("article.card.open").forEach(card => {
    card.classList.remove("open");
    const btn = card.querySelector(".card-head");
    if (btn) btn.setAttribute("aria-expanded", "false");
    const chev = card.querySelector(".chev");
    if (chev) chev.textContent = card.classList.contains("empty") ? "+" : "▸";
  });
}
function backToRooms() {
  closeOpenCards();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function boardLogInfo(key, p) {
  const sk = splitKey(key);
  const u = unitOfKey(key);
  const mode = p.mode || defaultMode(u);
  const st = fget(p, "unit_status").value;
  return {
    room: sk.room,
    unitCode: u ? u.code : "",
    unitName: u ? (u.name || "") : "",
    initials: p.initials || "",
    age: p.age || "",
    gp: p.gp || "",
    ga: p.ga || "",
    mode: mode,
    status: st ? optionLabel("unit_status", st) : "",
    indication: p.indication || "",
    provider: p.provider || "",
    providerName: p.provider_name || "",
    providerClinic: p.provider === "private" ? (p.provider_clinic || "") : "",
    nurse: p.nurse || "",
    ebl: fget(p, "ebl").value,
    notes: p.notes || ""
  };
}
/* v67: "Don't ask again this shift" on the log question. Only the shift's id is stored on this device (no patient data);
   a new shift asks again. */
const LOGPROMPT_OFF_KEY = () => NS("ldb.logPromptOff.v1");
function logPromptOffFor(shiftId) { try { return !!shiftId && localStorage.getItem(LOGPROMPT_OFF_KEY()) === String(shiftId); } catch (e) { return false; } }
function offerLogPrompt(room) {
  const SL = typeof ShiftLog !== "undefined" ? ShiftLog : (self.ShiftLog || null);
  const mask = document.getElementById("logPromptMask");
  if (!SL || !mask || !room) return;
  const p = patientAt(room);
  if (!p || !String(p.initials || "").trim()) return;
  const incoming = SL.fromBoardPatient(boardLogInfo(room, p));
  const errs = SL.validateEntry(incoming);
  if (errs.length) return;
  const store = SL.Store();
  const sh = store.current();
  if (logPromptOffFor(sh.id)) return;
  const sk = splitKey(room);
  const u = unitOfKey(room);
  const match = SL.findBoardLogMatch(sh.entries, sk.room, p.initials, u && u.code);
  const q = document.getElementById("logPromptQ");
  const text = document.getElementById("logPromptText");
  const errEl = document.getElementById("logPromptErr");
  const yes = document.getElementById("logPromptYes");
  const no = document.getElementById("logPromptNo");
  if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
  if (match) {
    if (q) q.textContent = "Update today's log?";
    if (text) text.textContent = "Room " + roomLabel(room, true) + " · " + String(p.initials).toUpperCase() +
      " is already in today's patient log. Update it with the current board information? Nothing is sent off this device.";
    if (yes) yes.textContent = "Yes";
  } else {
    if (q) q.textContent = "Add to patient log?";
    if (text) text.textContent = "Add " + String(p.initials).toUpperCase() + " in " + roomLabel(room, true) +
      " to today's patient log? Initials, room, age, G/P, GA, status, provider and notes will be copied. Nothing is sent off this device.";
    if (yes) yes.textContent = "Yes";
  }
  if (no) { no.textContent = "Not now"; no.onclick = () => mask.classList.remove("show"); }
  const skip = document.getElementById("logPromptSkip");
  if (skip) skip.onclick = () => {
    try { localStorage.setItem(LOGPROMPT_OFF_KEY(), String(sh.id)); } catch (e) {}
    mask.classList.remove("show");
    showToast("The patient log question is off until the next shift. You can still add patients from the Patient log.");
  };
  if (yes) yes.onclick = () => {
    try {
      const latest = patientAt(room);
      if (!latest) throw new Error("That room is no longer on the board.");
      const next = SL.fromBoardPatient(boardLogInfo(room, latest));
      const v = SL.validateEntry(next);
      if (v.length) throw new Error(v.join(" "));
      if (match) store.amend(sh.id, match.n, SL.mergeBoardLogEntry(match, next));
      else store.add(next);
      mask.classList.remove("show");
    } catch (e) {
      if (errEl) { errEl.hidden = false; errEl.textContent = (e && e.message) ? e.message : "Could not update the log."; }
    }
  };
  mask.classList.add("show");
}

/* ---------- Site, import (replace or merge), QR share and scan, hand-offs from the clinician screen and patient log ---------- */
function isStandalone() {
  try {
    if (navigator.standalone === true) return true;
    return !!(window.matchMedia && (matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || matchMedia("(display-mode: minimal-ui)").matches));
  } catch (e) { return false; }
}
function boardPatientCount() {
  return Object.keys(state.patients || {}).filter(k => state.patients[k]).length + (state.unassigned || []).length;
}
function boardHasPatients() { return !state.example && boardPatientCount() > 0; }
function importSiteNote(board) {
  const sid = board && board.programSite;
  if (!sid || sid === PROG.id) return "";
  const other = self.OBSites && self.OBSites.byId(sid);
  return " Different site: this board is from " + (other ? other.name : "another site (" + sid + ")") + ", but this device is set to " + PROG.name +
    ". It would go into " + PROG.name + "'s board. If that is wrong, tap Cancel and change the Site at the top first.";
}
/* Fill empty rooms only: the plan comes from js/fill-empty.js. A room that already holds a patient is never touched
   (same initials or not); a patient already on this board in another room, or discharged here in the last 24 hours, is not copied. */
function importRoomLabel(board, key) {
  const sk = splitKey(key), u = unitById(sk.unit);
  if (u) return roomLabel(key, true);
  const iu = (Array.isArray(board && board.units) ? normLayout(board.units) : []).find(x => x.id === sk.unit);
  return (iu && iu.code ? iu.code + " " : (sk.unit ? sk.unit.toUpperCase() + " " : "")) + sk.room;
}
function planImport(board) {
  const sample = !!state.example; // demo patients are not real placements
  const incoming = { patients: migratePatients((board && board.patients) || {}, true), unassigned: (board && board.unassigned) || [] };
  const incUnits = Array.isArray(board && board.units) ? normLayout(board.units) : [];
  const local = { patients: sample ? {} : state.patients, unassigned: sample ? [] : (state.unassigned || []),
    discharged: FE.pruneDischarged(state.discharged, iso(realNow())) };
  return FE.planFillEmpty(local, incoming, {
    label: k => importRoomLabel(board, k),
    canPlace: k => { const id = splitKey(k).unit; return !!unitById(id) || incUnits.some(x => x.id === id); }
  });
}
async function fillEmptyPayload(board, plan) {
  const incUnits = Array.isArray(board && board.units) ? normLayout(board.units) : [];
  let layoutChanged = false;
  if (state.example) { state.patients = {}; state.unassigned = []; }
  for (const f of plan.fill) {
    const sk = splitKey(f.key);
    let u = unitById(sk.unit);
    if (!u) { const iu = incUnits.find(x => x.id === sk.unit); if (!iu) continue; layout.push(iu); u = iu; layoutChanged = true; }
    if (sk.room && u.rooms.indexOf(sk.room) < 0) { u.rooms.push(sk.room); layoutChanged = true; }
    forgetDischarge(f.initials);
  }
  plan.unassignedAdded.forEach(u => forgetDischarge(FE.initOf(u)));
  const next = FE.applyFillEmpty(state, plan);
  state.patients = next.patients;
  state.unassigned = next.unassigned;
  state.discharged = FE.pruneDischarged(state.discharged, iso(realNow()));
  state.example = false;
  if (layoutChanged) saveLayout();
  await saveState();
  return { filled: plan.fill.length + plan.unassignedAdded.length };
}
/* Shared by links, pasted codes, board files and QR scans. Asks first; never changes the board without a yes. */
async function importDecoded(data, say, label) {
  let board = data && data.type === "ob-oncall-bundle" ? data.board : data;
  if (PG && board && typeof board === "object") board = PG.scrubPayload(PG.restoreDates(board));
  if (!board) { say("That " + label + " has no board in it."); return false; }
  if (board.type !== "obhg-ld-board" && board.type !== "ob-oncall-board") { say("Could not load that " + label + ". This " + label + " is not a shared unit board."); return false; }
  const plan = planImport(board);
  const choice = await askImportBoard(board, plan);
  if (!choice) { say(label.charAt(0).toUpperCase() + label.slice(1) + " not loaded. Nothing changed."); return false; }
  try {
    if (choice === "fill" && plan.fill.length === 0 && plan.unassignedAdded.length === 0) {
      say("Nothing new to fill from the " + label + ". Nothing changed." + (plan.conflicts.length ? " " + plan.conflicts.length + " conflict" + (plan.conflicts.length === 1 ? "" : "s") + " not copied." : ""));
    } else if (choice === "fill") {
      const r = await fillEmptyPayload(board, plan);
      view = "occupied"; render();
      const cx = plan.conflicts.length;
      say("Filled " + r.filled + " empty room" + (r.filled === 1 ? "" : "s") + " from the " + label + "; kept " + plan.keep.length + " filled room" + (plan.keep.length === 1 ? "" : "s") + " as they were" +
        (cx ? "; " + cx + " conflict" + (cx === 1 ? "" : "s") + " not copied (" + plan.conflicts.slice(0, 4).map(c => c.room).join(", ") + (cx > 4 ? ", \u2026" : "") + ")." : "."));
    } else {
      await importPayload(board); view = "occupied"; render();
      say("Replaced the whole board with the board from the " + label + ".");
    }
  } catch (e) { say("Could not load that " + label + ". " + (e && e.message ? e.message : "")); return false; }
  if (data && data.type === "ob-oncall-bundle" && data.log && confirm("This " + label + " also has a patient log. Open the patient log to load it?")) {
    location.href = "index.html#log=" + encodeHashJSON(data.log);
  }
  return true;
}
function importStatusSay(t) { const status = document.getElementById("loadSharedStatus"); if (status) { status.hidden = false; status.textContent = t; } }
async function importFromText(text, say) {
  const QS = self.QRShare;
  const ex = QS && QS.extractToken(text);
  if (!ex) { say("That is not a board link or code."); return false; }
  if (ex.kind === "part") { say("That is one part of a QR set. Use Scan board and point the camera at the other phone."); return false; }
  let data;
  try { data = await decodeBoardHash(ex.token); } catch (e) { say("That board link could not be read."); return false; }
  return importDecoded(data, say, "link");
}

/* Browser-tab banner: a share link opened in Safari or a browser tab lands in that tab's own storage, not in the installed app. */
let tabLink = "";
function showTabBanner(link) {
  tabLink = link;
  const b = document.getElementById("tabBanner");
  if (b) b.hidden = false;
}
function bindTabBanner() {
  const copy = document.getElementById("tabBannerCopy"), here = document.getElementById("tabBannerHere"), st = document.getElementById("tabBannerStatus");
  const say = t => { if (st) { st.hidden = !t; st.textContent = t || ""; } };
  if (copy) copy.onclick = async () => say((await copyShareText(tabLink || location.href)) ? "Link copied. Open your OB OnCall app, tap Import board, and paste it." : "Could not copy. Press and hold the address bar to copy the link.");
  if (here) here.onclick = async () => {
    const link = tabLink || location.href;
    const b = document.getElementById("tabBanner");
    if (await importFromText(link, importStatusSay)) { if (b) b.hidden = true; history.replaceState(null, "", location.pathname + location.search); }
  };
}

/* Import board (paste a link or code) */
function openPaste() {
  const m = document.getElementById("pasteMask"), i = document.getElementById("pasteInput"), e = document.getElementById("pasteErr");
  if (i) i.value = "";
  if (e) { e.hidden = true; e.textContent = ""; }
  m.classList.add("show");
  if (i) i.focus();
}
function bindPaste() {
  const m = document.getElementById("pasteMask");
  document.getElementById("importPasteBtn").onclick = openPaste;
  document.getElementById("pasteCancel").onclick = () => m.classList.remove("show");
  document.getElementById("pasteGo").onclick = async () => {
    const txt = document.getElementById("pasteInput").value, err = document.getElementById("pasteErr");
    const ex = self.QRShare && self.QRShare.extractToken(txt);
    if (!ex || ex.kind === "part") {
      err.hidden = false;
      err.textContent = ex ? "That is one part of a QR set. Use Scan board instead." : "That is not a board link or code. Paste the whole link.";
      return;
    }
    m.classList.remove("show");
    await importFromText(txt, importStatusSay);
  };
}

/* QR share: the same compressed token as the share link, cut into numbered codes that the scanner puts back together. */
let qrTimer = null, qrParts = [], qrIdx = 0, qrPaused = false;
function drawQR(canvas, text) {
  const q = self.qrcode(0, "M");
  q.addData(text, "Byte");
  q.make();
  const n = q.getModuleCount(), quiet = 4, dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const cssMax = Math.max(220, Math.min(420, window.innerWidth - 56));
  const scale = Math.max(3, Math.floor(cssMax * dpr / (n + quiet * 2)));
  const size = (n + quiet * 2) * scale;
  canvas.width = size; canvas.height = size;
  canvas.style.width = Math.round(size / dpr) + "px"; canvas.style.height = Math.round(size / dpr) + "px";
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#000";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
}
function showQrPart(i) {
  qrIdx = (i + qrParts.length) % qrParts.length;
  drawQR(document.getElementById("qrCanvas"), qrParts[qrIdx]);
  document.getElementById("qrCount").textContent = qrParts.length > 1
    ? "Code " + (qrIdx + 1) + " of " + qrParts.length + (qrPaused ? " (paused)" : "") + ". Keep this screen up until the other phone says it has all " + qrParts.length + "."
    : "One code. Hold it steady in front of the other phone's camera.";
}
function stopQr() { clearInterval(qrTimer); qrTimer = null; }
async function openQrShare() {
  closeShareDialog();
  const mask = document.getElementById("qrMask"), how = document.getElementById("qrHow");
  document.getElementById("qrDisclaimer").textContent = SHARE_DISCLAIMER;
  try {
    const token = await encodeBoardHash(sharePayload());
    qrParts = self.QRShare.splitToken(token);
  } catch (e) {
    qrParts = [];
    document.getElementById("qrCount").textContent = (e && e.message) || "Could not make a QR code.";
    mask.classList.add("show");
    return;
  }
  qrPaused = false; stopQr();
  const multi = qrParts.length > 1;
  ["qrPrev", "qrPause", "qrNext"].forEach(id => { document.getElementById(id).hidden = !multi; });
  document.getElementById("qrPause").textContent = "Pause";
  if (how) how.textContent = "On the other phone open OB OnCall, go to Unit board, tap Scan board and point the camera at this screen. " +
    (multi ? "This board needs " + qrParts.length + " codes; they change by themselves. " : "") + "Nothing is sent to a server.";
  showQrPart(0);
  mask.classList.add("show");
  if (multi) qrTimer = setInterval(() => { if (!qrPaused) showQrPart(qrIdx + 1); }, 2200);
}
function bindQrShare() {
  const mask = document.getElementById("qrMask");
  document.getElementById("shareQr").onclick = openQrShare;
  document.getElementById("qrDone").onclick = () => { stopQr(); mask.classList.remove("show"); };
  document.getElementById("qrPrev").onclick = () => { qrPaused = true; document.getElementById("qrPause").textContent = "Resume"; showQrPart(qrIdx - 1); };
  document.getElementById("qrNext").onclick = () => { qrPaused = true; document.getElementById("qrPause").textContent = "Resume"; showQrPart(qrIdx + 1); };
  document.getElementById("qrPause").onclick = () => { qrPaused = !qrPaused; document.getElementById("qrPause").textContent = qrPaused ? "Resume" : "Pause"; showQrPart(qrIdx); };
}

/* QR scan: camera inside the app. BarcodeDetector where the browser has it, jsQR (bundled, works offline) everywhere else. */
let scanStream = null, scanTimer = null;
function stopScan() {
  clearInterval(scanTimer); scanTimer = null;
  if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
  const v = document.getElementById("scanVideo");
  if (v) { try { v.pause(); } catch (e) {} v.srcObject = null; }
}
async function openScan() {
  const mask = document.getElementById("scanMask"), status = document.getElementById("scanStatus"), video = document.getElementById("scanVideo");
  const work = document.getElementById("scanWork");
  const say = t => { status.textContent = t; };
  mask.classList.add("show");
  say("Starting the camera\u2026");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say("The camera is not available here. Use Import board to paste a link or code instead."); return; }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    video.srcObject = scanStream;
    await video.play();
  } catch (e) { stopScan(); say("Could not open the camera. Allow camera access for OB OnCall in Settings, or use Import board to paste a link or code."); return; }
  let detector = null;
  try { if ("BarcodeDetector" in self) detector = new self.BarcodeDetector({ formats: ["qr_code"] }); } catch (e) { detector = null; }
  const asm = self.QRShare.createAssembler();
  let busy = false, done = false;
  say("Point the camera at the QR code on the other phone.");
  const onText = async text => {
    if (done) return;
    let st = asm.add(text), token = "";
    if (!st.ok) {
      const ex = self.QRShare.extractToken(text);
      if (ex && ex.kind === "token") token = ex.token; else { say(st.error); return; }
    } else if (!st.complete) { say("Got " + st.count + " of " + st.total + " codes. Keep pointing at the other phone."); return; }
    else token = st.token;
    done = true; stopScan(); mask.classList.remove("show");
    let data;
    try { data = await decodeBoardHash(token); } catch (e) { importStatusSay("That QR code could not be read."); return; }
    await importDecoded(data, importStatusSay, "QR code");
  };
  scanTimer = setInterval(async () => {
    if (busy || done || video.readyState < 2 || !video.videoWidth) return;
    busy = true;
    try {
      let text = "";
      if (detector) { const r = await detector.detect(video); if (r && r[0]) text = r[0].rawValue; }
      else {
        const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
        work.width = Math.round(video.videoWidth * scale); work.height = Math.round(video.videoHeight * scale);
        const ctx = work.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, work.width, work.height);
        const img = ctx.getImageData(0, 0, work.width, work.height);
        const code = self.jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (code) text = code.data;
      }
      if (text) await onText(text);
    } catch (e) { /* keep scanning */ }
    busy = false;
  }, 160);
}
function bindScan() {
  document.getElementById("scanBtn").onclick = openScan;
  document.getElementById("scanCancel").onclick = () => { stopScan(); document.getElementById("scanMask").classList.remove("show"); };
}

/* ---------- Site picker ---------- */
function bindSitePicker() {
  const sel = document.getElementById("programSite");
  if (!sel || !self.OBSites) return;
  sel.innerHTML = self.OBSites.LIST.map(s => `<option value="${esc(s.id)}"${s.id === PROG.id ? " selected" : ""}>${esc(s.name)}</option>`).join("");
  sel.addEventListener("change", () => { self.OBSites.setCurrent(sel.value); location.href = location.pathname; });
}

/* ---------- Add a patient from the clinician screen or the patient log (hand-off), then place on the board ---------- */
const HANDOFF_KEY = () => NS("obonc.handoff.v1");
let placeCtx = null;
function readHandoff() {
  let raw = null;
  try { raw = localStorage.getItem(HANDOFF_KEY()); localStorage.removeItem(HANDOFF_KEY()); } catch (e) { return null; }
  if (!raw) return null;
  try {
    const h = JSON.parse(raw);
    if (!h || !h.info || Date.now() - (h.ts || 0) > 30 * 60 * 1000) return null;
    return h;
  } catch (e) { return null; }
}
function findOnBoard(initials) {
  const init = String(initials || "").trim().toUpperCase();
  if (!init) return null;
  for (const k of Object.keys(state.patients || {})) { const p = state.patients[k]; if (p && String(p.initials || "").toUpperCase() === init) return k; }
  return null;
}
/* Same initials already waiting as unassigned (no room yet) on the board. */
function findUnassigned(initials) {
  const init = String(initials || "").trim().toUpperCase();
  if (!init) return -1;
  return (state.unassigned || []).findIndex(u => u && String(u.initials || "").toUpperCase() === init);
}
function resolveClinic(clinic) {
  const want = String(clinic || "").trim().toUpperCase();
  if (!want) return null;
  for (const u of layout) for (const r of u.rooms) {
    if (want === (u.code + " " + r).toUpperCase() || want === (u.code + r).toUpperCase()) return keyOf(u.id, r);
  }
  return null;
}
function placeRoomOptions(unitId, keepKey) {
  const u = unitById(unitId);
  if (!u) return `<option value="">No room yet</option>`;
  /* Every room is listed: empty rooms can be picked; occupied rooms are shown with who is there and cannot be picked
     (unless it is keepKey, the room this same patient is already in). */
  const opts = u.rooms.map(r => {
    const k = keyOf(u.id, r), occ = patientAt(k);
    if (occ && k !== keepKey) return `<option value="${esc(k)}" disabled>${esc(dispRoom(r))} (occupied: ${esc(String(occ.initials || "?").toUpperCase())})</option>`;
    return `<option value="${esc(k)}"${k === keepKey ? " selected" : ""}>${esc(dispRoom(r))}${k === keepKey ? " (this patient)" : " (empty)"}</option>`;
  });
  return (keepKey ? "" : `<option value="">No room yet (unassigned)</option>`) + opts.join("");
}
/* v67: "+ Add patient" sheet. Lists the empty rooms of the units on screen; picking one opens that room's add form
   right in the Occupied view, so nobody has to switch to All and scroll every room. */
function openAddPatientSheet() {
  const mask = document.getElementById("addPtMask"), box = document.getElementById("addPtRooms");
  if (!mask || !box) return;
  const units = activeUnit !== "all" && unitById(activeUnit) ? [unitById(activeUnit)] : layout;
  let h = "";
  for (const u of units) {
    const empty = u.rooms.filter(r => !patientAt(keyOf(u.id, r)));
    h += `<section class="addpt-unit"><p class="move-unit-name">${esc(u.name)} <span class="move-empty-n">${empty.length} empty</span></p><div class="move-rooms">` +
      (empty.length ? empty.map(r => `<button type="button" class="addpt-room" data-add-room="${esc(keyOf(u.id, r))}" aria-label="Add patient to ${esc(u.code)} ${esc(dispRoom(r))}">${esc(dispRoom(r))}</button>`).join("") : `<span class="quiet">No empty rooms.</span>`) +
      `</div></section>`;
  }
  box.innerHTML = h || `<p class="quiet">No rooms on this board. Open Rooms &amp; units to add some.</p>`;
  box.querySelectorAll("button[data-add-room]").forEach(b => b.addEventListener("click", () => {
    addRoomKey = b.dataset.addRoom;
    mask.classList.remove("show");
    if (view === "checkout") view = "occupied";
    render();
    const card = document.querySelector('article.card[data-room="' + CSS.escape(addRoomKey) + '"]');
    if (card) { openCard(card); card.scrollIntoView({ block: "center" }); const inp = card.querySelector("input[name=initials]"); if (inp) inp.focus(); }
  }));
  mask.classList.add("show");
}
function openPlaceSheet(h) {
  const info = h.info || {};
  const existingKey = findOnBoard(info.initials);
  const unassignedIdx = existingKey ? -1 : findUnassigned(info.initials);
  const hint = existingKey || resolveClinic(info.clinic);
  const hintOcc = hint && !existingKey ? patientAt(hint) : null;
  placeCtx = { handoff: h, existingKey: existingKey };
  const mask = document.getElementById("placeMask");
  const bits = [info.initials, info.age ? info.age + "y" : "", info.gp, info.ga,
    provLabel({ provider: info.provider, provider_name: info.providerName, provider_clinic: info.providerClinic }),
    info.nurse ? "RN " + info.nurse : "", String(info.ebl || "").replace(/\D/g, "") ? "EBL " + String(info.ebl).replace(/\D/g, "") : "", info.indication].filter(Boolean);
  document.getElementById("placeQ").textContent = h.alsoLog ? "Add to Unit board and Patient log" : "Add to Unit board";
  document.getElementById("placeSummary").textContent = bits.join(" \u00b7 ") || "No details carried over.";
  document.getElementById("placeInitials").value = String(info.initials || "").toUpperCase();
  const uSel = document.getElementById("placeUnit"), rSel = document.getElementById("placeRoom"), mSel = document.getElementById("placeMode");
  uSel.innerHTML = layout.map(u => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join("");
  const hintUnit = hint ? splitKey(hint).unit : (activeUnit !== "all" && unitById(activeUnit) ? activeUnit : (layout[0] || {}).id);
  uSel.value = hintUnit;
  const refill = () => {
    const keep = existingKey && splitKey(existingKey).unit === uSel.value ? existingKey : "";
    rSel.innerHTML = placeRoomOptions(uSel.value, keep);
    if (!keep && hint && !existingKey && splitKey(hint).unit === uSel.value && !patientAt(hint)) rSel.value = hint;
    const u = unitById(uSel.value), modes = modesFor(u);
    mSel.innerHTML = modes.map(m => `<option value="${m}">${esc(optionLabel("__mode", m))}</option>`).join("");
    mSel.value = modes.indexOf(info.mode) >= 0 ? info.mode : defaultMode(u);
  };
  uSel.onchange = refill;
  if (existingKey) uSel.disabled = true; else uSel.disabled = false;
  refill();
  const note = document.getElementById("placeNote");
  const initTxt = String(info.initials || "").toUpperCase();
  let noteText = "";
  if (existingKey) noteText = initTxt + " is already on the board in room " + roomLabel(existingKey, true) + ". Adding updates that card, so there is no second copy.";
  else if (unassignedIdx >= 0) noteText = initTxt + " is already on the board as unassigned (no room yet). Pick a room to give " + initTxt + " that room, or leave \"No room yet\" to update the unassigned card. There is no second copy.";
  if (hintOcc) noteText = (noteText ? noteText + " " : "") + "The logged room " + roomLabel(hint, true) + " is occupied by " + String(hintOcc.initials || "another patient").toUpperCase() + ", so it is not selected. Pick an empty room or \"No room yet\".";
  note.hidden = !noteText;
  note.textContent = noteText;
  document.getElementById("placeCancel").onclick = () => { mask.classList.remove("show"); placeCtx = null; };
  document.getElementById("placeGo").onclick = () => {
    const init = document.getElementById("placeInitials").value.trim().toUpperCase();
    if (!/^[A-Z]{2,4}\d{0,2}$/.test(init)) { note.hidden = false; note.textContent = "Enter the patient's initials (2-4 letters, with an optional number like CS2). No names."; return; }
    const key = rSel.value;
    // Re-check at the moment of adding (another tab may have filled the room): never replace a different patient.
    const sitting = key ? patientAt(key) : null;
    if (sitting && key !== existingKey && String(sitting.initials || "").toUpperCase() !== init) {
      const keep = key; refill();
      note.hidden = false; note.textContent = roomLabel(keep, true) + " is now occupied by " + String(sitting.initials || "another patient").toUpperCase() + ". Nothing was changed. Pick an empty room or \"No room yet\".";
      return;
    }
    if (!key && !existingKey && findUnassigned(init) < 0) {
      const logged = resolveClinic(info.clinic), loggedOcc = logged ? patientAt(logged) : null;
      const why = loggedOcc ? "The logged room " + roomLabel(logged, true) + " is occupied by " + String(loggedOcc.initials || "another patient").toUpperCase() + ". " : "";
      if (!confirm(why + "Add " + init + " to the Unit board without a room (unassigned)?")) return;
    }
    const res = placeIncoming(Object.assign({}, info, { initials: init }), key, mSel.value);
    mask.classList.remove("show");
    let msg = "Added " + init + " to the Unit board";
    if (h.alsoLog && key) {
      const r = commitBoardToLog(key);
      msg += r.ok ? " and the Patient log" : ". The log was not updated: " + r.err;
    }
    placeCtx = null;
    render();
    if (key) { const card = document.querySelector('article.card[data-room="' + CSS.escape(String(key)) + '"]'); if (card) { openCard(card); card.scrollIntoView({ block: "nearest" }); } }
    showToast(msg);
    void res;
  };
  mask.classList.add("show");
}
/* Put carried-over fields on the board. Existing cards are updated in place (blank fields stay as they were). */
function placeIncoming(info, key, mode) {
  const ts = iso(clock()), init = String(info.initials || "").toUpperCase();
  const fresh = () => ({ initials: init, gp: "", ga: "", provider: "hospitalist", clinic: "", indication: "", mode: mode, next_step: "", next_due: null, status: "", updated: ts, fields: {} });
  const existing = key ? patientAt(key) : null;
  const p = existing ? JSON.parse(JSON.stringify(existing)) : fresh();
  p.fields = p.fields || {};
  p.initials = init;
  if (info.age) p.age = String(info.age).replace(/\D/g, "").slice(0, 3);
  const gpN = normalizeGp(info.gp); if (gpN) p.gp = gpN;
  const gaN = normalizeGa(info.ga); if (gaN) p.ga = gaN;
  if (info.provider) {
    if (p.provider !== info.provider) { p.provider = info.provider; p.provider_name = ""; p.provider_clinic = ""; p.provider_other = false; }
    if (info.providerName) { p.provider_name = info.providerName; p.provider_clinic = info.providerClinic || ""; p.provider_other = !rosterHas(p); }
    else if (info.providerClinic) p.provider_clinic = info.providerClinic;
  }
  if (info.nurse) p.nurse = String(info.nurse).slice(0, 40);
  const generic = { labor: 1, antepartum: 1, postpartum: 1, "unit board": 1 };
  if (info.indication && (!p.indication || generic[String(p.indication).toLowerCase()])) p.indication = info.indication;
  if (info.notes) { const cur = String(p.notes || "").trim(); if (cur.split("; ").indexOf(info.notes) < 0) p.notes = cur ? cur + "; " + info.notes : info.notes; }
  const eblN = String(info.ebl == null ? "" : info.ebl).replace(/\D/g, "").slice(0, 5);
  if (eblN) p.fields.ebl = { value: eblN, updated: ts };
  if (key) {
    p.mode = mode || p.mode;
    if (p.mode !== defaultMode(unitOfKey(key))) p.modeSet = true;
    inferAntepartum(p, key);
  } else p.mode = mode || p.mode || "postpartum";
  p.updated = ts;
  forgetDischarge(init);
  if (key) {
    state.patients[key] = p;
    state.unassigned = (state.unassigned || []).filter(u => String(u.initials || "").toUpperCase() !== init);
  } else {
    state.unassigned = (state.unassigned || []).filter(u => String(u.initials || "").toUpperCase() !== init).concat([p]);
  }
  state.example = false;
  saveState();
  return p;
}
/* Board -> log without asking again (used when the person already chose "both"). Updates today's matching row instead of adding a second. */
function commitBoardToLog(room) {
  const SL = self.ShiftLog;
  try {
    const p = patientAt(room);
    if (!SL || !p) return { ok: false, err: "That room is no longer on the board." };
    const next = SL.fromBoardPatient(boardLogInfo(room, p));
    const v = SL.validateEntry(next);
    if (v.length) return { ok: false, err: v.join(" ") };
    const store = SL.Store(), sh = store.current(), sk = splitKey(room), u = unitOfKey(room);
    const match = SL.findBoardLogMatch(sh.entries, sk.room, p.initials, u && u.code);
    if (match) store.amend(sh.id, match.n, SL.mergeBoardLogEntry(match, next)); else store.add(next);
    return { ok: true, updated: !!match };
  } catch (e) { return { ok: false, err: (e && e.message) || "Could not update the log." }; }
}


/* v76, 23 Dec 2026 (Mike): full in-memory note pre-fill from the board. Non-identifying clinical fields only; never initials, room, names, MRN or DOB. */
function notesContextFor(p) {
  const fv = k => { try { const x = fget(p, k); return x && x.value ? String(x.value).trim() : ""; } catch (_) { return ""; } };
  const ctx = { source: "board" };
  const put = (k, v) => { v = String(v == null ? "" : v).trim(); if (v) ctx[k] = v; };
  put("age", p.age); put("gp", p.gp); put("ga", p.ga); put("indication", p.indication); put("status", p.status);
  put("notes", p.notes); put("mode", p.mode); put("next_step", p.next_step);
  put("ppd", fv("ppd_pod") || fv("ppd"));
  for (const k of ["exam", "oxytocin", "misoprostol", "epidural_time", "abx", "delivery_time", "ebl", "bp_plan", "vte", "infant", "discharge_plan", "steroids", "surveillance", "issues", "labs"]) put(k, fv(k));
  for (const k of ["epidural", "nitrous", "pph", "rhig", "magnesium", "cook"]) { const v = fv(k); if (v) put(k, optionLabel(k, v)); }
  if (fv("gbs")) put("gbs", optionLabel("gbs", fv("gbs")));
  if (fv("rh")) put("rh", optionLabel("rh", fv("rh")));
  if (fv("rubella")) put("rubella", optionLabel("rubella", fv("rubella")));
  if (fv("delivery_route")) put("delivery_route", fv("delivery_route"));
  if (fv("unit_status")) put("unit_status", optionLabel("unit_status", fv("unit_status")));
  return ctx;
}

/* v76, 23 Dec 2026 (Mike): add an existing board patient to the Patient log later (e.g. care taken over after initially declining). */
function logMatchForBoard(room, p) {
  try {
    const SL = self.ShiftLog; if (!SL || !SL.Store) return null;
    const sh = SL.Store().current(); if (!sh) return null;
    const init = String(p.initials || "").trim().toUpperCase(); if (!init) return null;
    if (room) { const sk = splitKey(room), u = unitOfKey(room); return SL.findBoardLogMatch(sh.entries, sk.room, p.initials, u && u.code); }
    return (sh.entries || []).find(e => !e.voided && String(e.initials || "").toUpperCase() === init && !String(e.clinic || "").trim()) || null;
  } catch (e) { return null; }
}
function addToLogBtnHtml(room, p, unIdx) {
  if (!self.ShiftLog || !String(p.initials || "").trim()) return "";
  const logged = !!logMatchForBoard(room, p);
  const who = esc(p.initials || "");
  if (logged) return '<button type="button" class="add-to-log in-log" disabled aria-label="' + who + ' is already in today\'s patient log">✓ In Log</button>';
  return room ? '<button type="button" class="add-to-log" data-add-log-room="' + esc(room) + '" aria-label="Add ' + who + ' to the patient log">Add to Log</button>'
    : '<button type="button" class="add-to-log" data-add-log-un="' + Number(unIdx) + '" aria-label="Add ' + who + ' to the patient log">Add to Log</button>';
}
function addBoardPatientToLog(room, unIdx) {
  const SL = self.ShiftLog;
  try {
    const p = room ? patientAt(room) : (state.unassigned || [])[Number(unIdx)];
    if (!SL || !p) { showToast("That patient is no longer on the board."); return; }
    if (logMatchForBoard(room, p)) { showToast(String(p.initials || "").toUpperCase() + " is already in today's patient log."); render(); return; }
    const info = room ? boardLogInfo(room, p) : Object.assign(boardLogInfo("", p), { room: "", unitCode: "" });
    const next = SL.fromBoardPatient(info);
    const v = SL.validateEntry(next);
    if (v.length) { showToast("Not added to the log: " + v.join(" ")); return; }
    SL.Store().add(next);
    render();
    showToast("Added " + String(p.initials || "").toUpperCase() + " to today's patient log.");
  } catch (e) { showToast((e && e.message) || "Could not add to the log."); }
}
function wireAddToLogButtons() {
  document.querySelectorAll("button.add-to-log[data-add-log-room], button.add-to-log[data-add-log-un]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      addBoardPatientToLog(btn.dataset.addLogRoom || "", btn.dataset.addLogUn);
    });
  });
}
function updateBanner() {
  const b = document.getElementById("exampleBanner");
  if (!b) return;
  b.hidden = !state.example;
}

const _render = render;
render = function() {
  updateBanner();
  _render();
  wireAddToLogButtons();
};

/* v76, 23 Dec 2026: add a patient from a note built in the Note generator as unassigned (explicit tap only). */
window.LDBoardAPI = {
  addUnassigned(p) {
    const init = String(p && p.initials || "").trim().toUpperCase();
    if (!init) return { error: "initials" };
    const all = Object.values(state.patients || {}).concat(state.unassigned || []);
    if (all.some(u => u && String(u.initials || "").toUpperCase() === init)) return { dup: true };
    state.unassigned = state.unassigned || [];
    state.unassigned.push(Object.assign({}, p, { initials: init }));
    state.example = false;
    saveState();
    render();
    return { ok: true };
  }
};

async function init() {
  document.getElementById("shareDisclaimer").textContent = SHARE_DISCLAIMER;
  document.getElementById("shareDlgText").textContent = SHARE_DISCLAIMER;
  fillSiteSelect();
  const status = await loadState();
  if (params.get("example") === "1") await seedExample();
  void status;
  if (!["all", "occupied", "checkout"].includes(view)) view = "occupied";
  document.getElementById("viewAll").onclick = () => { view = "all"; addRoomKey = ""; render(); };
  document.getElementById("viewOcc").onclick = () => { view = "occupied"; addRoomKey = ""; render(); };
  document.getElementById("viewCheck").onclick = () => { view = "checkout"; addRoomKey = ""; render(); };
  const addPtBtn = document.getElementById("addPatientBtn");
  if (addPtBtn) addPtBtn.onclick = openAddPatientSheet;
  const addPtCancel = document.getElementById("addPtCancel");
  if (addPtCancel) addPtCancel.onclick = () => document.getElementById("addPtMask").classList.remove("show");
  document.getElementById("parseBtn").onclick = () => showPreview(parseDictation(document.getElementById("dictation").value));
  const sitePackBtn = document.getElementById("sitePackBtn");
  if (sitePackBtn) sitePackBtn.onclick = () => { if (self.MedDictateSitePack) self.MedDictateSitePack.open(); };
  if (self.MedDictateUIKit && self.MedDictateUIKit.createEditWatcher) {
    boardTeach = self.MedDictateUIKit.createEditWatcher(document.getElementById("dictation"), document.querySelector(".dictate .md-tools-row") || document.getElementById("dictation"));
  }
  const audioBtn = document.getElementById("audioRecapBtn");
  if (audioBtn) audioBtn.onclick = () => {
    if (self.MedDictateAudio && self.MedDictateAudio.open) {
      self.MedDictateAudio.open({
        onTranscript: txt => {
          const inp = document.getElementById("dictation");
          if (inp) inp.value = txt;
          showPreview(parseDictation(txt));
        }
      });
    }
  };
  const tuneBtn = document.getElementById("tuneVoiceBtn");
  if (tuneBtn) tuneBtn.onclick = () => {
    if (self.MedDictateCalibrator && self.MedDictateCalibrator.open) {
      self.MedDictateCalibrator.open({
        onSaved: () => {
          if (pendingParse && pendingParse.raw) showPreview(parseDictation(pendingParse.raw, new Set(pendingParse.undoneIds || [])));
        }
      });
    }
  };
  const openSbar = () => { if (self.OBBoardSbar && self.OBBoardSbar.open) self.OBBoardSbar.open(); };
  const sbarTopBtn = document.getElementById("sbarTopBtn");
  if (sbarTopBtn) sbarTopBtn.onclick = openSbar;
  const copySbarBtn = document.getElementById("copySbarBtn");
  if (copySbarBtn) copySbarBtn.onclick = openSbar;
    const dictBtn = document.getElementById("dictDictBtn");
  if (dictBtn) dictBtn.onclick = () => {
    if (self.MedDictatePersonalUI && self.MedDictatePersonalUI.open) {
      self.MedDictatePersonalUI.open(() => {
        if (pendingParse && pendingParse.raw) showPreview(parseDictation(pendingParse.raw, new Set(pendingParse.undoneIds || [])));
      });
    }
  };
  document.getElementById("dictation").addEventListener("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); showPreview(parseDictation(ev.target.value)); }
  });
  document.getElementById("loadExample").onclick = () => { seedExample(); view = "occupied"; render(); };
  const mask = document.getElementById("clearMask");
  document.getElementById("clearBtn").onclick = () => mask.classList.add("show");
  document.getElementById("clearNo").onclick = () => mask.classList.remove("show");
  document.getElementById("clearYes").onclick = async () => {
    state = emptyState();
    try { await idbDel(STORAGE_KEY); } catch (e) {}
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    mask.classList.remove("show");
    render();
  };
  document.getElementById("roomsBtn").onclick = openRooms;
  document.getElementById("roomsCancel").onclick = closeRooms;
  document.getElementById("roomsSave").onclick = saveRooms;
  const search = document.getElementById("boardSearch");
  if (search) search.addEventListener("input", () => { searchQ = search.value; render(); });
  const back = document.getElementById("backToRooms");
  if (back) back.onclick = backToRooms;
  const logNo = document.getElementById("logPromptNo");
  if (logNo) logNo.onclick = () => document.getElementById("logPromptMask").classList.remove("show");
  document.getElementById("shareBtn").onclick = openShareDialog;
  document.getElementById("shareCancel").onclick = closeShareDialog;
  document.getElementById("shareConfirm").onclick = doShare;
  document.getElementById("shareData").onclick = doShareData;
  const shareLinkSend = document.getElementById("shareLinkSend");
  if (shareLinkSend) shareLinkSend.onclick = sendBoardLink;
  const shareLinkCopy = document.getElementById("shareLinkCopy");
  if (shareLinkCopy) shareLinkCopy.onclick = async () => {
    const pack = (document.getElementById("shareLinkMask") || {})._share || {};
    const url = pack.url || await boardShareUrl();
    setShareLinkStatus((await copyShareText(url)) ? "Link copied. Paste it on the other phone and open it in the app." : "Could not copy. Select the link below and copy it.");
  };
  const shareLinkFile = document.getElementById("shareLinkFile");
  if (shareLinkFile) shareLinkFile.onclick = () => { downloadBoardFile(); setShareLinkStatus("Data file saved. On the other phone use Import board file and pick it from Files. The file is raw data, not meant to be read as a document."); };
  const shareLinkDone = document.getElementById("shareLinkDone");
  if (shareLinkDone) shareLinkDone.onclick = closeShareLinkPanel;
  document.getElementById("printBtn").onclick = printBoard;
  bindSitePicker(); bindTabBanner(); bindPaste(); bindQrShare(); bindScan();
  const loadBtn = document.getElementById("loadSharedBtn");
  const loadInput = document.getElementById("loadShared");
  if (loadBtn && loadInput) {
    loadBtn.onclick = () => loadInput.click();
    loadInput.addEventListener("change", ev => {
      const f = ev.target.files && ev.target.files[0];
      if (f) onLoadSharedFile(f);
      ev.target.value = "";
    });
  }
  render();
  self.OBBoardReady = true; try { document.dispatchEvent(new CustomEvent("obboard-ready")); } catch (e) {} // v70: handoff deep link waits for the saved board
  if (params.get("dialog") === "share") openShareDialog();
  if (params.get("dialog") === "rooms") openRooms();
  await hashImport();
  window.addEventListener("hashchange", () => { hashImport(); });
  const handoff = readHandoff();
  if (handoff) openPlaceSheet(handoff);
}
/* v70: read/save bridge for the Shift-End Handoff Summary (js/handoff.js). No behavior change to the board itself. */
self.OBBoard = {
  state: () => state,
  layout: () => layout,
  patientAt, unitKeys, roomLabel, fget, fieldSummary, optionLabel, defaultMode, boardTitle, plain, fmtTime, render, saveState, showToast, openQrShare,
  safeAge: a => (PG ? PG.safeAge(a) : a),
  sharePayload, decodeBoardHash, encodeBoardHash, parseDictation, showPreview, assignRoomToParsed,
  /* v75 prototype: Scan / Import Board (js/board-import.js). Writes only when the clinician taps Apply to Board. */
  importRows: (rows, mode, validKeys) => {
    const BI = self.OBBoardImport;
    if (!BI) return { applied: 0, skipped: 0 };
    const units = layout.map(u => ({ id: u.id, code: u.code, name: u.name, tab: u.tab, kind: u.kind, rooms: u.rooms }));
    const base = { patients: state.patients || {}, unassigned: state.unassigned || [] };
    const res = BI.applyRows(base, rows, mode === "replace" ? "replace" : "merge", { units: units, validKeys: validKeys || roomList() });
    state.patients = res.state.patients;
    state.unassigned = res.state.unassigned;
    state.example = false;
    saveState();
    render();
    return { applied: res.applied, skipped: res.skipped };
  }
};

init();

/* v92.1 (1 Jan 2027): guideline chips on reload / return from a guideline.
   ld-board.js is parsed before js/content.js and js/engine.js. init() renders once IndexedDB
   returns the saved board; on a reload or on ← Back to Shift Hub that read can finish before
   those later scripts run, so guidelineChipsFor() saw no TriageEngine and drew no chips until
   the next redraw (e.g. a view filter tap). Redraw once every script has loaded. */
function redrawGuidelineChipsWhenReady() {
  if (!self.TriageEngine || !self.CONTENT) return;
  try { render(); } catch (_) { /* board not ready */ }
}
window.addEventListener("load", redrawGuidelineChipsWhenReady);
window.addEventListener("pageshow", ev => { if (ev.persisted) redrawGuidelineChipsWhenReady(); });
