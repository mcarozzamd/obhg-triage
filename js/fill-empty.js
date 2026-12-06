/* Fill empty rooms only: the planner behind Import board (QR scan, pasted link or code, board file, one-tap link).
 * Pure logic, no network, no storage. Given this phone's board and an incoming board it says which empty rooms would be filled,
 * which filled rooms are kept, and which entries conflict. Applying it never changes a room that already holds a patient.
 * Patients are matched by initials (a 1-2 digit suffix such as CS2 keeps two patients with the same initials apart).
 * Also holds the small helpers for the on-device 24-hour discharge list: { key, initials, at }.
 * 6 Dec 2026. Tests: tests/fill_empty.test.cjs. */
(function (root) {
  'use strict';
  const DISCHARGE_HOURS = 24;

  function initOf(p) { return String((p && p.initials) || '').trim().toUpperCase(); }
  function ms(s) { const t = Date.parse(s); return isNaN(t) ? null : t; }

  /* ---- discharge list ---- */
  function pruneDischarged(list, nowIso, hours) {
    const now = ms(nowIso) == null ? Date.now() : ms(nowIso), keep = (hours || DISCHARGE_HOURS) * 3600000;
    return (list || []).filter(d => {
      const t = d && ms(d.at);
      return t != null && now - t <= keep && now - t >= -300000;
    });
  }
  function recordDischarge(list, key, initials, nowIso) {
    const init = String(initials || '').trim().toUpperCase();
    if (!init) return (list || []).slice();
    return pruneDischarged(list, nowIso).filter(d => !(d.initials === init && d.key === String(key || '')))
      .concat([{ key: String(key || ''), initials: init, at: nowIso }]);
  }
  // A patient put back on the board by hand (readmitted, or placed again from the clinician screen) is no longer "discharged".
  function clearDischargedFor(list, initials) {
    const init = String(initials || '').trim().toUpperCase();
    return (list || []).filter(d => d && d.initials !== init);
  }
  function dischargedHit(list, key, init) {
    if (!init) return null;
    const l = list || [];
    return l.find(d => d && d.initials === init && d.key === key) || l.find(d => d && d.initials === init) || null;
  }

  /* ---- planner ----
   * local:    { patients, unassigned, discharged }   incoming: { patients, unassigned }
   * opts:     { label(key) -> text for a room, canPlace(key) -> false when the room's unit is unknown here }
   * Returns:  { fill[], keep[], conflicts[], unassignedAdded[], unassignedSkipped, summary }
   * Rules:
   *   empty room here, patient not already on this board, not discharged here -> FILL
   *   filled room here, same initials                                       -> KEEP (even when the incoming copy is newer)
   *   filled room here, different initials                                  -> CONFLICT room-mismatch, keep mine
   *   same initials already on this board in another room                   -> CONFLICT moved, not copied
   *   discharged here in the last 24 h                                      -> CONFLICT discharged, not restored
   *   room's unit is not on this phone                                      -> CONFLICT no-room, not copied  */
  function planFillEmpty(local, incoming, opts) {
    opts = opts || {};
    const label = opts.label || (k => k);
    const canPlace = opts.canPlace || (() => true);
    const mine = (local && local.patients) || {};
    const theirs = (incoming && incoming.patients) || {};
    const discharged = (local && local.discharged) || [];
    const where = new Map(); // initials -> [room labels or 'no room']
    const note = (init, place) => { if (!init) return; if (!where.has(init)) where.set(init, []); where.get(init).push(place); };
    Object.keys(mine).forEach(k => { if (mine[k]) note(initOf(mine[k]), label(k)); });
    ((local && local.unassigned) || []).forEach(u => note(initOf(u), 'no room'));

    const fill = [], keep = [], conflicts = [], unassignedAdded = [];
    let unassignedSkipped = 0;

    Object.keys(theirs).filter(k => theirs[k]).forEach(k => {
      const inc = theirs[k], init = initOf(inc), cur = mine[k] || null, room = label(k);
      if (cur) {
        const ci = initOf(cur);
        if (ci && init && ci !== init) {
          conflicts.push({ kind: 'room-mismatch', key: k, room: room, localInitials: ci, incomingInitials: init,
            text: room + ': this phone has ' + ci + ', the other phone has ' + init + '. Kept ' + ci + '.' });
        } else keep.push({ key: k, room: room, initials: ci || init });
        return;
      }
      if (!canPlace(k)) {
        conflicts.push({ kind: 'no-room', key: k, room: room, initials: init,
          text: room + ' ' + init + ': that unit is not on this phone, not copied.' });
        return;
      }
      if (dischargedHit(discharged, k, init)) {
        conflicts.push({ kind: 'discharged', key: k, room: room, initials: init,
          text: init + ' (' + room + ') was discharged on this phone; the other phone still shows her. Not restored.' });
        return;
      }
      if (init && where.has(init)) {
        conflicts.push({ kind: 'moved', key: k, room: room, initials: init, localPlaces: where.get(init).slice(),
          text: init + ' is in ' + where.get(init).join(', ') + ' here and ' + room + ' on the other phone. Kept this phone\u2019s placement, not copied.' });
        return;
      }
      fill.push({ key: k, room: room, initials: init, patient: inc });
      note(init, room);
    });

    ((incoming && incoming.unassigned) || []).forEach(up => {
      const i = initOf(up);
      if (i && dischargedHit(discharged, '', i)) {
        conflicts.push({ kind: 'discharged', key: '', room: 'no room', initials: i,
          text: i + ' (no room) was discharged on this phone. Not restored.' });
      } else if (i && where.has(i)) unassignedSkipped++;
      else { unassignedAdded.push(up); note(i, 'no room'); }
    });

    const n = (c, one, many) => c + ' ' + (c === 1 ? one : many);
    const summary = n(fill.length, 'empty room will be filled', 'empty rooms will be filled') + ', ' +
      n(keep.length, 'filled room kept', 'filled rooms kept') + ', ' + n(conflicts.length, 'conflict', 'conflicts');
    return { fill: fill, keep: keep, conflicts: conflicts, unassignedAdded: unassignedAdded, unassignedSkipped: unassignedSkipped, summary: summary };
  }

  // Returns the board after the plan. Only the empty rooms in plan.fill (and new unassigned) are added; nothing else is touched.
  function applyFillEmpty(local, plan) {
    const patients = Object.assign({}, (local && local.patients) || {});
    const unassigned = ((local && local.unassigned) || []).slice();
    plan.fill.forEach(f => { if (!patients[f.key]) patients[f.key] = f.patient; });
    plan.unassignedAdded.forEach(u => unassigned.push(u));
    return { patients: patients, unassigned: unassigned };
  }

  const api = { DISCHARGE_HOURS, initOf, pruneDischarged, recordDischarge, clearDischargedFor, dischargedHit, planFillEmpty, applyFillEmpty };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FillEmpty = api;
})(typeof self !== 'undefined' ? self : this);
