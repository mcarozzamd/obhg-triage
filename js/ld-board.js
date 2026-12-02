/* Unit board (L&D, antepartum, postpartum): patient data in local IndexedDB only; room layout in localStorage; share is user-initiated. */

const SITES = self.LD_BOARD_SITES;
const EXAMPLES = self.LD_BOARD_EXAMPLES;
const CHECKOUT_TIMES = ["21:00", "02:00"];
const STALE_H = 8; // 30 Nov 2026: stale after 8 hours (was 3)
const PURGE_H = 24;
const PROVIDERS = ["hospitalist", "CNM", "private"];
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
const STORAGE_KEY = "ldb.v2." + siteId;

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
const LAYOUT_KEY = "ldb.layout.v1." + siteId;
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
function loadLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) {
      const l = JSON.parse(raw);
      if (l && Array.isArray(l.units) && l.units.length) {
        layoutTags = Array.isArray(l.tags) ? l.tags.map(String) : [];
        const units = normLayout(l.units);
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
function roomLabel(k, withUnit) {
  const s = splitKey(k);
  const u = unitById(s.unit);
  return (withUnit && u && layout.length > 1) ? (u.code + " " + s.room) : s.room;
}
function unitKeys(u) { return u.rooms.map(r => keyOf(u.id, r)); }


let state = emptyState();
let view = params.get("view") || "occupied";
let expandAll = params.get("expand") === "1";
let pendingParse = null;
let searchQ = "";
let activeUnit = (function () {
  const t = params.get("tab");
  if (t) return t.toLowerCase();
  try { return sessionStorage.getItem("ldb.tab." + siteId) || "all"; } catch (e) { return "all"; }
})();

function emptyState() {
  return { site: siteId, schema: 2, savedAt: null, example: false, asOf: null, patients: {}, unassigned: [] };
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
    if (keys.has(k)) continue;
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
  if (exam) bits.push(exam);
  if (oxy) bits.push(oxy === "on" ? "oxytocin" : ("oxytocin " + oxy));
  if (cook) bits.push("Cook " + cook);
  if (epi) bits.push("epi " + epi);
  if (route) bits.push([route, time, who].filter(Boolean).join(" · "));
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

function parseDictation(text) {
  const raw = (text || "").trim();
  const result = { ok: false, errors: [], tokens: [], raw, room: "", initials: "", applied: {} };
  if (!raw) { result.errors.push("Type or dictate an update first."); return result; }
  let s = raw.replace(/\s+/g, " ");
  // Optional unit code first (LD, AP, PP, AP/PP, 2N/2S, or short N248 / North 248), then the room.
  // Codes may start with a digit and may be glued or spaced: "2S 206", "N248", "N 248", "North 248".
  let roomM = takeUnitAndRoom(s);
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
  const take = (re, fn) => {
    const m = s.match(re);
    if (!m) return false;
    if (fn(m) === false) return false; // a handler can refuse a match (e.g. out-of-range age), leaving the text for Notes
    s = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
    return true;
  };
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
  });
  take(/\b(\d{1,2})\s*\/\s*(\d{1,3})\s*\/\s*([+\-]?\d)\b/i, m => {
    result.applied.exam = m[1] + "/" + m[2] + "/" + m[3];
    result.tokens.push("Exam " + result.applied.exam);
  });
  take(/\b(\d{1,2})\s*cm\b/i, m => {
    if (!result.applied.exam) result.applied.exam = m[1] + " cm";
    result.tokens.push("Exam " + result.applied.exam);
  });
  take(/\b(?:pit|pitocin|oxytocin)\s*(\d+(?:\.\d+)?)?/i, m => {
    result.applied.oxytocin = m[1] || "on";
    result.tokens.push(m[1] ? ("Oxytocin " + m[1]) : "Oxytocin on");
  });
  take(/\bmiso(?:prostol)?\s*#?\s*(\d+)\b/i, m => {
    result.applied.misoprostol = m[1];
    result.tokens.push("Miso #" + m[1]);
  });
  take(/\bcook\s*(in|out)\b/i, m => {
    result.applied.cook = m[1].toLowerCase();
    result.tokens.push("Cook " + result.applied.cook);
  });
  take(/\bepi(?:dural)?\s*(in|yes|out|off|no|req(?:uested)?)?\b/i, m => {
    let v = (m[1] || "yes").toLowerCase();
    if (v === "in" || v === "yes") v = "yes";
    else if (v === "out" || v === "off" || v === "no") v = "no";
    else v = "requested";
    result.applied.epidural = v;
    result.tokens.push("Epidural " + v);
  });
  take(/\bgbs\s*(\+|plus|pos(?:itive)?|\-|neg(?:ative)?|unk(?:nown)?)\b/i, m => {
    const x = m[1].toLowerCase();
    const v = (x === "+" || x === "plus" || x.indexOf("pos") === 0) ? "pos"
      : (x === "-" || x.indexOf("neg") === 0) ? "neg" : "unknown";
    result.applied.gbs = v;
    result.tokens.push({ pos: "GBS+", neg: "GBS−", unknown: "GBS unknown" }[v]);
  });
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
  });
  take(/\bebl\s*(\d+)\b/i, m => {
    result.applied.ebl = m[1] + " mL";
    result.tokens.push("EBL " + m[1] + " mL");
  });
  take(/\b(hospitalist|obhg|cnm|private)\b/i, m => {
    const tok = m[1].toLowerCase();
    result.applied.provider = (tok === "cnm") ? "CNM" : (tok === "private" ? "private" : "hospitalist");
    result.tokens.push("Provider " + result.applied.provider);
  });
  take(/\b(g(\d+)p(\d+)|(\d+)\s*\/\s*(\d+))\b/i, m => {
    result.applied.gp = m[2] != null ? (m[2] + "/" + m[3]) : (m[4] + "/" + m[5]);
    result.tokens.push("G/P " + result.applied.gp);
  });
  // Gestational age: 39w2d, 39 wks 2 days, 39 weeks, 39+2, GA 39, and weeks.days (EGA 40.1, 36.2). Days must be 0-6.
  const gaSet = (w, d) => {
    if (+w < 4 || +w > 44) return false;
    result.applied.ga = w + "w" + (d != null && d !== "" ? d + "d" : "");
    result.tokens.push("GA " + result.applied.ga);
  };
  take(/\b(?:E?GA\s*:?\s*)?(\d{1,2})\.([0-6])(?!\d)/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:GA\s*:?\s*)?(\d{1,2})\s*(?:w|wk|wks|week|weeks)\b(?:\s*(\d)\s*(?:d|day|days)\b)?/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:GA\s*:?\s*)?(\d{1,2})w(\d)d?\b/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:GA\s*:?\s*)?(\d{1,2})\s*\+\s*([0-6])(?!\d)/i, m => gaSet(m[1], m[2]))
    || take(/\b(?:E?GA)\s*:?\s*(\d{1,2})(?!\.\d)\b/i, m => gaSet(m[1], ""));
  take(/\bnitrous\s*(on|off|yes|no)?\b/i, m => {
    const v = !m[1] || /on|yes/i.test(m[1]) ? "yes" : "no";
    result.applied.nitrous = v;
    result.tokens.push("Nitrous " + v);
  });
  // Initials: the first word left after the room, if it is 1-3 letters with an optional 1-2 digit suffix (e.g. CS2).
  const initM = s.match(/^([A-Za-z]{1,3}\d{0,2})(?=\s|$)/);
  if (initM) {
    result.initials = initM[1].toUpperCase();
    s = (s.slice(0, initM.index) + " " + s.slice(initM.index + initM[0].length)).replace(/\s+/g, " ").trim();
    result.tokens.unshift("Initials " + result.initials);
  }
  // Everything not parsed goes to Notes (shown in the preview; saved only on confirm).
  const rest = s.replace(/^[\s,;:.\-]+|[\s,;:\-]+$/g, "").trim();
  if (rest) { result.applied.notes = rest; result.tokens.push("Notes: “" + rest + "”"); }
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
    if ((c === "LD" || c === "LND") && u.kind === "ld") ok = true;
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
  if (a.provider) p.provider = a.provider;
  if (a.mode) p.mode = a.mode;
  if (a.modeExplicit) p.modeSet = true;
  ["exam", "oxytocin", "misoprostol", "cook", "epidural", "gbs", "delivery_route", "ebl", "nitrous"].forEach(id => {
    if (a[id] != null && a[id] !== "") p.fields[id] = { value: a[id], updated: ts };
  });
  if (a.delivery_route) {
    p.mode = "postpartum";
    p.modeSet = true;
    if (!fget(p, "delivery_time").value) p.fields.delivery_time = { value: fmtTime(ts), updated: ts };
  }
  inferAntepartum(p, room);
  p.updated = ts;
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
  p[field] = value;
  if (field === "mode") p.modeSet = true;
  else if (field === "ga" || field === "notes" || field === "next_step" || field === "indication") inferAntepartum(p, room);
  p.updated = iso(clock());
  if (field === "mode" && value === "postpartum") p.fields = p.fields || {};
  saveState();
  render();
}
function setField(room, id, value) {
  const p = patientAt(room);
  if (!p) return;
  const ts = iso(clock());
  p.fields = p.fields || {};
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
          <label>Initials <input name="initials" maxlength="5" required autocomplete="off" autocapitalize="characters" aria-label="Initials for room ${esc(label)}"></label>
          <label>GA <input name="ga" maxlength="12" autocomplete="off" placeholder="e.g. 39w2d or 39.2" aria-label="Gestational age for room ${esc(label)}"></label>
          <label>${u && u.kind === "ld" ? "Mode" : "AP or PP"} <select name="mode" aria-label="Mode for room ${esc(label)}">${opts}</select></label>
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
  const sub = [p.age ? p.age + "y" : "", p.gp, p.ga, p.provider, p.clinic].filter(Boolean).join(" · ");
  let body = "";
  body += `<div class="field"><div class="flab">Provider</div>${chipGroup(room, "__provider", PROVIDERS, p.provider)}</div>`;
  body += `<div class="field core-row"><div><div class="flab">Age</div><input type="text" inputmode="numeric" placeholder="e.g. 32" aria-label="Age" data-core="age" data-room="${esc(room)}" value="${esc(p.age || "")}"></div>
    <div><div class="flab">GA</div><input type="text" placeholder="e.g. 39w2d or 39.2" aria-label="GA" data-core="ga" data-room="${esc(room)}" value="${esc(p.ga || "")}"></div></div>`;
  if (modes.length > 1) body += `<div class="field"><div class="flab">${isLD ? "Mode" : "AP or PP"}</div>${chipGroup(room, "__mode", modes, mode)}</div>`;
  if (!isLD) body += apppExtras(room, p, mode, now);
  body += `<div class="field"><div class="flab">${isLD ? "Indication / risk (free text)" : "Diagnosis / reason for admission (free text)"}</div>
    <textarea data-core="indication" data-room="${esc(room)}">${esc(p.indication || "")}</textarea></div>`;
  if (open) for (const item of enabledItems(mode)) body += renderItem(room, p, item, now);
  else body += `<div class="lazy-fields" data-room="${esc(room)}"></div>`;
  body += `<div class="field"><div class="flab">${isLD ? "Next step / due (free text)" : "Plan (free text)"}</div>
    <textarea data-core="next_step" data-room="${esc(room)}">${esc(p.next_step || "")}</textarea></div>`;
  body += `<div class="field notes"><div class="flab">Notes (free text; dictation adds anything it does not recognize here)</div>
    <textarea data-core="notes" data-room="${esc(room)}">${esc(p.notes || "")}</textarea></div>`;
  if (p.status) body += `<div class="field"><div class="flab">Status</div><div>${esc(p.status)}</div></div>`;
  if (gaps.length) body += `<div class="gaps"><strong>Checkout gaps</strong><br>${gaps.map(g => esc(g.text)).join("<br>")}</div>`;
  body += `<div class="card-actions"><button type="button" class="discharge" data-discharge-room="${esc(room)}" aria-label="Discharge ${esc(p.initials || "")} from room ${esc(label)}">Discharge</button></div>`;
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

function renderCheckout(now) {
  const items = allPatients().filter(p => activeUnit === "all" || !p.room || splitKey(p.room).unit === activeUnit).map(p => ({ p, gaps: gapsFor(p, now) })).filter(x => x.gaps.length);
  document.getElementById("gapCount").textContent = items.length;
  if (!items.length) return `<div class="checkout-empty">No stale fields, due items, or checklist gaps right now.</div>`;
  return `<p class="section-label">Checkout gaps only</p><div class="list">` + items.map(({ p, gaps }) => {
    const loc = p.room ? ("Rm " + roomLabel(p.room, true)) : "No room";
    return `<article class="checkout-item">
      <h3>${esc(loc)} · ${esc(p.initials || "—")} · ${esc(p.mode || "")}</h3>
      <div class="sub" style="color:var(--muted);font-size:13px;margin-bottom:6px">${esc([p.gp, p.ga, p.provider, p.indication].filter(Boolean).join(" · "))}</div>
      <ul>${gaps.map(g => `<li><span class="tag ${esc(g.kind)}">${esc(g.kind)}</span> — ${esc(g.text)}</li>`).join("")}</ul>
    </article>`;
  }).join("") + `</div>`;
}

function boardTitle() {
  return (SITE.shortName || SITE.siteName || siteId.toUpperCase()) + " · Unit board";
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
      shown += occK.length + empK.length;
      if (!cards && !empK.length && searchQ) continue;
      html += `<section class="unit-sec unit-${esc(u.kind)}" data-unit="${esc(u.id)}"><p class="section-label">${esc(label)}</p>`;
      html += `<div class="list">${cards || (empK.length || view === "all" ? "" : "<div class='checkout-empty quiet'>No occupied rooms.</div>")}</div>`;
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
                <div class="sub">${esc([p.gp, p.ga, p.provider, p.clinic, p.indication].filter(Boolean).join(" · "))}</div>
                <div class="sub">${esc(fieldSummary(p))}</div></span>
              <span class="badges"><span class="badge mode-postpartum">${esc(p.mode || "")}</span><span class="badge gap">No room</span></span>
            </div>
            <div class="card-body">${p.next_step ? `<div class="field">${esc(p.next_step)}</div>` : ""}
              ${gaps.length ? `<div class="gaps"><strong>Checkout gaps</strong><br>${gaps.map(g => esc(g.text)).join("<br>")}</div>` : ""}
              <div class="card-actions"><button type="button" class="discharge" data-discharge-un="${i}" aria-label="Discharge ${esc(p.initials || "")} (no room)">Discharge</button></div></div>
          </article>`;
        }).join("") + `</div>`;
    } else unW.innerHTML = "";

    // Do not list antepartum patients a second time when they already have a room card on this view.
    anteW.innerHTML = "";
  }

  const saved = state.savedAt ? ("Last saved on this device " + fmtDateTime(state.savedAt) + ". Auto-purge 24 h after that.") : "Not yet saved on this device.";
  document.getElementById("savedLine").textContent = saved;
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
  wrap.innerHTML = enabledItems(p.mode || defaultMode(unitOfKey(key))).map(it => renderItem(key, p, it, now)).join("");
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
      if (f === "__provider") setCore(btn.dataset.room, "provider", btn.dataset.value);
      else if (f === "__mode") setCore(btn.dataset.room, "mode", btn.dataset.value);
      else setField(btn.dataset.room, f, btn.dataset.value);
    });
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
      addPatientToRoom(form.dataset.room, form.initials.value, form.mode.value, form.ga && form.ga.value);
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
function addPatientToRoom(room, initials, mode, ga) {
  const init = String(initials || "").trim().toUpperCase();
  if (!room || !init) return;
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
  p.mode = unitModes.indexOf(mode) >= 0 ? mode : defaultMode(unitOfKey(room));
  if (p.mode !== defaultMode(unitOfKey(room))) p.modeSet = true;
  inferAntepartum(p, String(room));
  p.updated = ts;
  p.fields = p.fields || {};
  state.patients[String(room)] = p;
  state.unassigned = (state.unassigned || []).filter(u => (u.initials || "").toUpperCase() !== init);
  state.example = false;
  saveState();
  render();
  const card = document.querySelector('article.card[data-room="'+CSS.escape(String(room))+'"]');
  if (card) { openCard(card); card.scrollIntoView({ block: "nearest" }); }
  offerLogPrompt(String(room));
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
    siteName: SITE.siteName || siteId,
    units: layout,
    savedAt: state.savedAt,
    example: !!state.example,
    asOf: state.asOf || null,
    patients: state.patients || {},
    unassigned: state.unassigned || []
  };
}
function boardFileName() {
  return "unit-board-" + siteId + "-" + (new Date().toISOString().slice(0,10)) + ".json";
}
function importPayload(data) {
  if (data && data.type === "ob-oncall-bundle") data = data.board;
  if (!data || (data.type !== "obhg-ld-board" && data.type !== "ob-oncall-board")) throw new Error("This file is not a shared unit board.");
  // A shared file from a newer board carries its room layout; older files (bare room numbers) go into L&D.
  if (Array.isArray(data.units) && data.units.length) { layout = normLayout(data.units); saveLayout(); }
  state = Object.assign(emptyState(), {
    site: siteId,
    savedAt: data.savedAt || iso(realNow()),
    example: !!data.example,
    asOf: data.asOf || null,
    patients: migratePatients(data.patients || {}),
    unassigned: data.unassigned || []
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


function showPreview(parsed) {
  const box = document.getElementById("preview");
  pendingParse = parsed;
  box.hidden = false;
  box.className = "preview";
  if (!parsed || (!parsed.ok && !parsed.tokens.length)) {
    box.innerHTML = `<h3>Parsed preview</h3><p class="err">${esc((parsed && parsed.errors || []).join(" "))}</p>`;
    return;
  }
  const existing = parsed.room ? patientAt(parsed.room) : null;
  const warn = existing && parsed.initials && existing.initials && existing.initials.toUpperCase() !== parsed.initials
    ? `<p class="err">Room ${esc(roomLabel(parsed.room, true))} already has ${esc(existing.initials)}. Confirm only if you mean to replace them.</p>` : "";
  const items = [];
  if (parsed.room) items.push("Room " + roomLabel(parsed.room, true) + (existing ? (" (now " + (existing.initials || "empty") + ")") : " (empty)"));
  items.push(...parsed.tokens);
  box.innerHTML = `<h3>Parsed preview — confirm to save</h3>
    ${parsed.errors.length ? `<p class="err">${parsed.errors.map(esc).join(" ")}</p>` : ""}
    ${warn}
    <ul>${items.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
    <div class="actions">
      <button type="button" class="cancel" id="parseCancel">Cancel</button>
      <button type="button" class="ok" id="parseConfirm" ${parsed.ok ? "" : "disabled"}>Confirm and save</button>
    </div>`;
  document.getElementById("parseCancel").onclick = () => { pendingParse = null; box.hidden = true; };
  const c = document.getElementById("parseConfirm");
  if (c) c.onclick = () => {
    if (!pendingParse || !pendingParse.ok) return;
    const room = pendingParse.room;
    applyParsed(pendingParse);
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
  downloadBlob(new Blob([JSON.stringify(exportPayload(), null, 2)], { type: "application/json" }), boardFileName());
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
  return boardPageUrl() + "#board=" + await encodeBoardHash(exportPayload());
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
  const status = document.getElementById("loadSharedStatus");
  const say = t => { if (status) { status.hidden = false; status.textContent = t; } };
  try {
    const data = JSON.parse(await file.text());
    const board = data && data.type === "ob-oncall-bundle" ? data.board : data;
    if (!(await askImportBoard(importBoardMessage(board)))) { say("File not loaded. Nothing changed."); return; }
    await importPayload(data);
    view = "occupied";
    render();
    say("Imported the board file onto this device.");
  } catch (e) {
    say("Could not load that file. " + (e && e.message ? e.message : ""));
  }
}

/* ---------- Readable output: PDF, plain-text email body, and print view (30 Nov 2026) ----------
   Share used to send only the JSON data file (for "Load shared board"); mail apps show that as raw code.
   Now the readable PDF is the default share, the email body carries a plain-text summary, and Print uses
   a clean table. The JSON data file is still available for loading the board on another device. */
const SUMMARY_IDS = { exam: 1, oxytocin: 1, cook: 1, epidural: 1, delivery_route: 1, delivery_time: 1, who_delivered: 1, unit_status: 1, ppd: 1, issues: 1, labs: 1 };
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
  const details = [p.indication, fieldSummary(p), extra.join("; "), p.status, p.notes ? "Notes: " + p.notes : ""].filter(Boolean).join(" | ");
  const gaps = gapsFor(Object.assign({ room: key || "", unassigned: !key }, p), now).map(g => g.text);
  return {
    room: key ? roomLabel(key, false) : "-",
    initials: p.initials || "-",
    type: type,
    gpga: [p.age ? p.age + "y" : "", p.gp, p.ga].filter(Boolean).join(", "),
    provider: p.provider || "",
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
function pdfFileName() { return "unit-board-" + siteId + "-" + (new Date().toISOString().slice(0, 10)) + ".pdf"; }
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
function printBoard() { renderPrintView(); window.print(); }
window.addEventListener("beforeprint", renderPrintView);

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
function importBoardMessage(board) {
  const n = board && board.patients ? Object.keys(board.patients).filter(k => board.patients[k]).length : 0;
  const un = board && Array.isArray(board.unassigned) ? board.unassigned.length : 0;
  return n + " patient" + (n === 1 ? "" : "s") + (un ? " and " + un + " unassigned" : "") +
    " will replace the board on this device" + (Array.isArray(board.units) && board.units.length ? ", with the link's room layout" : "") +
    ". Data stays on this device; nothing is sent to a server.";
}
function askImportBoard(message) {
  return new Promise(resolve => {
    const mask = document.getElementById("importBoardMask");
    const text = document.getElementById("importBoardText");
    if (!mask) { resolve(confirm(message)); return; }
    if (text) text.textContent = message;
    const q = document.getElementById("importBoardQ");
    if (q) q.textContent = "Import this board?";
    const done = v => {
      mask.classList.remove("show");
      resolve(v);
    };
    document.getElementById("importBoardYes").onclick = () => done(true);
    document.getElementById("importBoardNo").onclick = () => done(false);
    mask.classList.add("show");
  });
}
async function hashImport() {
  const m = location.hash.match(/^#(board|bundle)=(.+)$/);
  if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search);
  const status = document.getElementById("loadSharedStatus");
  const say = t => { if (status) { status.hidden = false; status.textContent = t; } };
  let data;
  try { data = await decodeBoardHash(m[2]); } catch (e) { say("That board link could not be read."); return true; }
  const board = data && data.type === "ob-oncall-bundle" ? data.board : data;
  if (board) {
    if (await askImportBoard(importBoardMessage(board))) {
      try { await importPayload(board); view = "occupied"; render(); say("Imported the board from the link onto this device."); }
      catch (e) { say("Could not load that link. " + (e && e.message ? e.message : "")); }
    } else say("Link not loaded. Nothing changed.");
  }
  if (data && data.type === "ob-oncall-bundle" && data.log && confirm("This link also has a patient log. Open the patient log to load it?")) {
    location.href = "index.html#log=" + encodeHashJSON(data.log);
  }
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
    notes: p.notes || ""
  };
}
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

function updateBanner() {
  const b = document.getElementById("exampleBanner");
  if (!b) return;
  b.hidden = !state.example;
}

const _render = render;
render = function() {
  updateBanner();
  _render();
};

async function init() {
  document.getElementById("shareDisclaimer").textContent = SHARE_DISCLAIMER;
  document.getElementById("shareDlgText").textContent = SHARE_DISCLAIMER;
  fillSiteSelect();
  const status = await loadState();
  if (params.get("example") === "1") await seedExample();
  void status;
  if (!["all", "occupied", "checkout"].includes(view)) view = "occupied";
  document.getElementById("viewAll").onclick = () => { view = "all"; render(); };
  document.getElementById("viewOcc").onclick = () => { view = "occupied"; render(); };
  document.getElementById("viewCheck").onclick = () => { view = "checkout"; render(); };
  document.getElementById("parseBtn").onclick = () => showPreview(parseDictation(document.getElementById("dictation").value));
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
  if (params.get("dialog") === "share") openShareDialog();
  if (params.get("dialog") === "rooms") openRooms();
  await hashImport();
  window.addEventListener("hashchange", () => { hashImport(); });
}
init();
