/* js/sbar-handoff.js — Zero-PHI Shift-End SBAR Handoff Export.
 * Formats currently occupied 2N rooms, 2S rooms, ED/Off-Floor consults, and active clocks
 * into a crisp, zero-PHI clinical SBAR sign-out block (initials + room only, never names/MRN/DOB). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(root);
  } else {
    root.OBBoardSbar = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  function clean(v, pg) {
    let s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    const guard = pg || (root && root.PrivacyGuard);
    if (guard && typeof guard.scrub === 'function' && s) {
      s = guard.scrub(s).text;
    }
    return s;
  }

  function safeAge(age, pg) {
    const guard = pg || (root && root.PrivacyGuard);
    if (guard && typeof guard.safeAge === 'function') return guard.safeAge(age);
    const n = parseInt(String(age || ''), 10);
    if (!isFinite(n) || n <= 0) return '';
    return n > 89 ? '90+' : String(n);
  }

  function offWord(v) {
    return /^(?:no|off|out|none|stopped|d\/?c(?:'?d)?)$/i.test(String(v || '').trim());
  }

  function getField(p, id) {
    if (!p) return '';
    if (p.fields && p.fields[id] != null) {
      const f = p.fields[id];
      return typeof f === 'object' ? String(f.value || '') : String(f || '');
    }
    if (p[id] != null) return String(p[id] || '');
    return '';
  }

  function extractFlags(p) {
    const t = [p.indication, p.status, p.notes, p.next_step, getField(p, 'issues'), getField(p, 'labs')]
      .map(x => String(x || '')).join(' | ');
    const flags = [];
    const mag = getField(p, 'magnesium');
    if ((mag && !offWord(mag)) || (/\bmag(?:nesium)?\b/i.test(t) && !/\b(?:off|stop(?:ped)?)\s+mag|\bmag(?:nesium)?\s+(?:off|stopped|d\/?c)/i.test(t))) flags.push('Magnesium');
    if (/\bsevere[- ]range\b|\bsevere\s+(?:htn|hypertension|bp|preeclampsia|pre-?e)|severe\s+features|preeclampsia\s+with\s+severe\b/i.test(t)) flags.push('Severe HTN');
    else if (/\bhtn\b|\bhypertension\b|\bpre-?e(?:clampsia)?\b|\bghtn\b|\bchtn\b|\bhellp\b/i.test(t)) flags.push('HTN');
    const pph = getField(p, 'pph');
    if ((pph && !offWord(pph)) || (/\bpph\b|\bhemorrhag/i.test(t) && !/\b(?:no|without|not)\s+(?:\w+\s+)?(?:pph|hemorrhag\w*)/i.test(t))) flags.push('PPH');
    const oxy = getField(p, 'oxytocin');
    if (oxy && !offWord(oxy)) flags.push('Pitocin (' + oxy + ')');
    else if (/\bpit(?:ocin)?\b|\boxytocin\b/i.test(t)) flags.push('Pitocin');
    const cook = getField(p, 'cook');
    if (cook === 'in' || (/\bcook\b/i.test(t) && !/\bcook\s+out\b/i.test(t))) flags.push('Cook in');
    const epi = getField(p, 'epidural');
    if (epi && !offWord(epi)) flags.push('Epidural');
    if (getField(p, 'gbs') === 'pos' || /\bgbs\s*(?:\+|pos)/i.test(t)) flags.push('GBS+');
    else if (getField(p, 'gbs') === 'neg') flags.push('GBS-');
    if (/\btolac\b/i.test(t)) flags.push('TOLAC');
    const st = getField(p, 'unit_status');
    if (st === 'watch' || /\bwatch(?:er| closely)?\b|\burgent\b|\bunstable\b/i.test(String(p.status || ''))) flags.push('WATCH');
    return flags;
  }

  function formatExam(p, pg) {
    const exam = getField(p, 'exam') || p.exam || '';
    if (exam) return clean(exam, pg);
    const dil = getField(p, 'dilation');
    const eff = getField(p, 'effacement');
    const sta = getField(p, 'station');
    if (dil || eff || sta) return clean([dil || '-', eff || '-', sta || '-'].join('/'), pg);
    return '';
  }

  function formatPatientSbar(entry, pg) {
    const p = entry.p || {};
    const room = entry.roomLabel || entry.key || 'No room';
    const init = clean(p.initials || '??', pg).toUpperCase().slice(0, 5) || '??';
    const demoBits = [];
    if (p.age) { const a = safeAge(p.age, pg); if (a) demoBits.push(a + 'y'); }
    if (p.gp) demoBits.push(clean(p.gp, pg));
    const ppd = getField(p, 'ppd');
    if (p.ga) demoBits.push(clean(p.ga, pg));
    else if (ppd) demoBits.push(clean(ppd, pg));

    const header = '• ' + room + ' (' + init + ')' + (demoBits.length ? ' — ' + demoBits.join(' · ') : '');
    const lines = [header];

    // S: Situation (indication, status, exam)
    const sBits = [];
    if (p.indication) sBits.push(clean(p.indication, pg));
    if (p.status) sBits.push(clean(p.status, pg));
    const ex = formatExam(p, pg);
    if (ex) sBits.push('Exam ' + ex);
    const rom = getField(p, 'rom');
    if (rom) sBits.push('ROM: ' + clean(rom, pg));
    if (sBits.length) lines.push('  S: ' + sBits.join(' | '));

    // B: Background / Watch flags
    const flags = extractFlags(p);
    const issues = clean(getField(p, 'issues'), pg);
    const bBits = [];
    if (flags.length) bBits.push(flags.join(', '));
    if (issues) bBits.push(issues);
    if (bBits.length) lines.push('  B: ' + bBits.join(' — '));

    // A/R: Assessment & Recommendation / Next step / Sign-out note
    const arBits = [];
    if (p.handoffNote) arBits.push('If-Then: ' + clean(p.handoffNote, pg));
    if (p.next_step) arBits.push('Next: ' + clean(p.next_step, pg));
    if (p.notes) arBits.push(clean(p.notes, pg));
    if (arBits.length) lines.push('  A/R: ' + arBits.join(' | '));

    return lines.join('\n');
  }

  function formatClockLine(c, nowMs, pg) {
    const due = c.dueText || (c.dueAt ? new Date(c.dueAt).toTimeString().slice(0, 5) : '--:--');
    const who = clean([c.room, c.initials].filter(Boolean).join(' '), pg) || 'Board';
    const action = clean(c.label || c.action || 'Clock', pg);
    let cd = '';
    if (c.countdown) {
      cd = c.countdown;
    } else if (c.dueAt) {
      const diffMin = Math.round((c.dueAt - (nowMs || Date.now())) / 60000);
      cd = diffMin < 0 ? ('OVERDUE ' + Math.abs(diffMin) + 'm') : ('in ' + diffMin + 'm');
    }
    return '• ' + due + ' — ' + who + ' — ' + action + (cd ? ' (' + cd + ')' : '');
  }

  /* Pure formatter accepting either a snapshot object (for tests) or reading live from window.OBBoard. */
  function buildSbarHandoff(snapshot) {
    const snap = snapshot || collectFromBoard();
    const pg = snap.privacyGuard || (root && root.PrivacyGuard);
    const title = clean(snap.title || 'Shift Hub', pg);
    const timeStr = snap.timeStr || new Date().toTimeString().slice(0, 5);
    const nowMs = snap.nowMs || Date.now();

    const unit2N = snap.unit2N || [];
    const unit2S = snap.unit2S || [];
    const otherUnits = snap.otherUnits || [];
    const consults = snap.consults || [];
    const unassigned = snap.unassigned || [];
    const clocks = snap.clocks || [];

    const totalPts = unit2N.length + unit2S.length + otherUnits.reduce((a, u) => a + u.entries.length, 0) + consults.length + unassigned.length;

    const out = [];
    out.push('SHIFT-END SBAR HANDOFF — ' + title + ' (' + timeStr + ')');
    out.push('Zero PHI · Room + Initials Only');
    out.push('----------------------------------------');
    out.push('S — SITUATION (Census: ' + totalPts + ')');
    const censusParts = [];
    if (unit2N.length || snap.has2N) censusParts.push('2 North: ' + unit2N.length);
    if (unit2S.length || snap.has2S) censusParts.push('2 South: ' + unit2S.length);
    otherUnits.forEach(u => censusParts.push(u.name + ': ' + u.entries.length));
    censusParts.push('ED/Consults: ' + consults.length);
    censusParts.push('Active Clocks: ' + clocks.length);
    out.push('  ' + censusParts.join(' | '));

    if (clocks.length) {
      out.push('');
      out.push('ACTIVE CLOCKS (' + clocks.length + ')');
      clocks.forEach(c => out.push(formatClockLine(c, nowMs, pg)));
    }

    if (unit2N.length) {
      out.push('');
      out.push('2 NORTH — L&D / TRIAGE (' + unit2N.length + ')');
      unit2N.forEach(e => out.push(formatPatientSbar(e, pg)));
    }

    if (unit2S.length) {
      out.push('');
      out.push('2 SOUTH — POSTPARTUM / ANTEPARTUM (' + unit2S.length + ')');
      unit2S.forEach(e => out.push(formatPatientSbar(e, pg)));
    }

    otherUnits.forEach(u => {
      if (!u.entries.length) return;
      out.push('');
      out.push(String(u.name || 'UNIT').toUpperCase() + ' (' + u.entries.length + ')');
      u.entries.forEach(e => out.push(formatPatientSbar(e, pg)));
    });

    if (consults.length) {
      out.push('');
      out.push('ED & OFF-FLOOR CONSULTS (' + consults.length + ')');
      consults.forEach(e => out.push(formatPatientSbar(e, pg)));
    }

    if (unassigned.length) {
      out.push('');
      out.push('UNASSIGNED (' + unassigned.length + ')');
      unassigned.forEach(e => out.push(formatPatientSbar(e, pg)));
    }

    if (!totalPts && !clocks.length) {
      out.push('');
      out.push('No occupied rooms, consults, or active clocks on the board.');
    }

    return out.join('\n');
  }

  function collectFromBoard() {
    const B = root && root.OBBoard;
    const snap = {
      title: 'Shift Hub',
      timeStr: new Date().toTimeString().slice(0, 5),
      has2N: false,
      has2S: false,
      unit2N: [],
      unit2S: [],
      otherUnits: [],
      consults: [],
      unassigned: [],
      clocks: []
    };
    if (!B) return snap;

    snap.title = typeof B.boardTitle === 'function' ? B.boardTitle() : 'Shift Hub';
    const layout = typeof B.layout === 'function' ? B.layout() : [];
    const multi = layout.length > 1;
    const state = typeof B.state === 'function' ? B.state() : {};

    for (const u of layout) {
      const code = String(u.code || u.id || '').toUpperCase();
      const name = String(u.name || u.tab || u.id || '');
      const is2N = /^(?:2N|N|LD)$/i.test(code) || /2\s*north/i.test(name);
      const is2S = /^(?:2S|S|PP)$/i.test(code) || /2\s*south/i.test(name);
      if (is2N) snap.has2N = true;
      if (is2S) snap.has2S = true;
      const bucket = [];
      for (const k of B.unitKeys(u)) {
        const p = B.patientAt(k);
        if (p) bucket.push({ key: k, roomLabel: B.roomLabel(k, multi), p: p, unit: u });
      }
      if (is2N) snap.unit2N.push(...bucket);
      else if (is2S) snap.unit2S.push(...bucket);
      else snap.otherUnits.push({ name: name, entries: bucket });
    }

    const pts = (state && state.patients) || {};
    Object.keys(pts).forEach(k => {
      if (k.indexOf('consult:') === 0 && pts[k]) {
        snap.consults.push({ key: k, roomLabel: k.replace(/^consult:/, ''), p: pts[k] });
      }
    });
    // Sort ED consults first
    snap.consults.sort((a, b) => {
      const aEd = a.key.indexOf('consult:ED ') === 0 ? 0 : 1;
      const bEd = b.key.indexOf('consult:ED ') === 0 ? 0 : 1;
      return aEd !== bEd ? aEd - bEd : a.roomLabel.localeCompare(b.roomLabel);
    });

    ((state && state.unassigned) || []).forEach(p => {
      if (p) snap.unassigned.push({ key: '', roomLabel: 'No room', p: p });
    });

    // Active clocks from OBClocks if loaded
    try {
      const C = root && root.OBClocks;
      if (C && typeof C.active === 'function') {
        const list = C.active() || [];
        snap.clocks = list.map(c => ({
          dueAt: c.dueAt,
          room: c.room || '',
          initials: c.initials || '',
          label: c.label || c.title || c.id || 'Clock'
        }));
      }
    } catch (_) {}

    return snap;
  }

  async function copyText(txt) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        return true;
      }
    } catch (_) {}
    try {
      if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return !!ok;
      }
    } catch (_) {}
    return false;
  }

  function openPreviewModal(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return '';
    const txt = buildSbarHandoff();
    let mask = document.getElementById('mdSbarMask');
    if (!mask) {
      mask = document.createElement('div');
      mask.id = 'mdSbarMask';
      mask.className = 'md-modal-mask';
      mask.setAttribute('role', 'dialog');
      mask.setAttribute('aria-modal', 'true');
      mask.setAttribute('aria-label', 'Shift-End SBAR Handoff');
      mask.innerHTML =
        '<div class="md-modal-card md-sbar-card">' +
          '<div class="md-modal-head">' +
            '<h3>📋 Shift-End SBAR Handoff <span class="md-beta-tag">Zero PHI</span></h3>' +
            '<button type="button" class="md-close" id="mdSbarClose" aria-label="Close">×</button>' +
          '</div>' +
          '<p class="md-modal-sub">Room + initials only, scrubbed for PHI. Review below or tap Copy SBAR to paste into your secure sign-out.</p>' +
          '<textarea id="mdSbarText" class="md-sbar-text" rows="14" readonly aria-label="SBAR handoff text"></textarea>' +
          '<div class="md-audio-actions">' +
            '<button type="button" class="md-btn-primary" id="mdSbarCopyBtn">Copy SBAR to Clipboard</button>' +
            '<button type="button" class="md-btn-sec" id="mdSbarDoneBtn">Close</button>' +
          '</div>' +
          '<div class="md-modal-msg" id="mdSbarMsg" role="status"></div>' +
        '</div>';
      document.body.appendChild(mask);
      mask.addEventListener('click', ev => { if (ev.target === mask) mask.classList.remove('open'); });
    }
    const ta = mask.querySelector('#mdSbarText');
    const copyBtn = mask.querySelector('#mdSbarCopyBtn');
    const closeBtn = mask.querySelector('#mdSbarClose');
    const doneBtn = mask.querySelector('#mdSbarDoneBtn');
    const msgEl = mask.querySelector('#mdSbarMsg');

    ta.value = txt;
    msgEl.textContent = '';

    const doCopy = async () => {
      const ok = await copyText(ta.value);
      msgEl.textContent = ok ? 'Copied SBAR Handoff to clipboard (zero PHI).' : 'Select the text above to copy.';
      if (ok && root.OBBoard && typeof root.OBBoard.showToast === 'function') {
        root.OBBoard.showToast('SBAR Handoff copied (zero PHI)');
      }
    };

    copyBtn.onclick = doCopy;
    closeBtn.onclick = () => mask.classList.remove('open');
    doneBtn.onclick = () => mask.classList.remove('open');
    mask.classList.add('open');

    if (opts.autoCopy !== false) {
      doCopy();
    }
    return txt;
  }

  return {
    buildSbarHandoff: buildSbarHandoff,
    collectFromBoard: collectFromBoard,
    open: openPreviewModal,
    copyText: copyText
  };
}));
