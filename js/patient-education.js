/* Patient Education library — OB OnCall Nurses section (production).
 * Bedside delivery: local QR (vendored qrcode-generator), Open / Print (Drive PDF), Share / Copy.
 * Zero PHI: only public handout links are shown, copied, or shared. No clinical logic here. */
(function () {
  "use strict";
  var doc = document;
  var DATA = self.PATIENT_EDUCATION;
  var root = doc.getElementById("pe-root");
  if (!DATA || !root) return;

  var GUARD = "Zero PHI \u00b7 Prefer bedside QR scan or unit Print; avoid texting patients from personal cell numbers.";
  var CAT_LABEL = { postpartum: "Postpartum", labor: "Labor & Birth", antepartum: "Antepartum" };
  var state = { q: "", cat: "all" };
  var lastFocus = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function live() { return DATA.handouts.filter(function (h) { return h.status === "live" && h.driveUrl; }); }
  function rack() { return live().filter(function (h) { return h.rack !== "offrack"; }); }
  function pending() { return DATA.handouts.filter(function (h) { return h.status === "pending"; }); }
  function byId(id) { return DATA.handouts.filter(function (h) { return h.id === id; })[0]; }

  function matches(h) {
    if (state.cat === "clinician") { if (h.rack !== "counseling") return false; }
    else if (state.cat !== "all" && h.category !== state.cat) return false;
    var q = state.q.trim().toLowerCase();
    if (!q) return true;
    var hay = [h.title, h.desc, CAT_LABEL[h.category], h.card, h.rack === "counseling" ? "clinician present counseling only" : ""].concat(h.keywords || []).join(" ").toLowerCase();
    return q.split(/\s+/).every(function (t) { return hay.indexOf(t) >= 0; });
  }

  function actionsHTML(h) {
    return '<div class="pe-actions">' +
      '<button type="button" class="pe-btn pe-btn-qr" data-pe="qr" data-id="' + esc(h.id) + '">QR Scan</button>' +
      '<a class="pe-btn pe-btn-open" href="' + esc(h.driveUrl) + '" target="_blank" rel="noopener noreferrer">Open / Print</a>' +
      '<button type="button" class="pe-btn" data-pe="copy" data-id="' + esc(h.id) + '">Share / Copy</button>' +
      '<button type="button" class="pe-btn pe-btn-share" data-pe="share" data-id="' + esc(h.id) + '">Share / Email</button>' +
      '</div>';
  }

  function cardHTML(h) {
    var counseling = h.rack === "counseling";
    return '<article class="pe-card' + (counseling ? " pe-card-counsel" : "") + '" data-pe-card="' + esc(h.id) + '">' +
      '<div class="pe-card-top"><h3 class="pe-title">' + esc(h.title) + '</h3>' +
      '<span class="pe-tags">' + (h.isNew ? '<span class="pe-tag pe-tag-new">New</span>' : "") + '<span class="pe-tag">' + esc(CAT_LABEL[h.category] || "") + '</span></span></div>' +
      (counseling ? '<span class="pe-badge-counsel">Clinician-Present / Counseling Only</span>' : "") +
      '<p class="pe-desc">' + esc(h.desc) + '</p>' +
      actionsHTML(h) +
      '</article>';
  }

  function shellHTML() {
    var pend = pending();
    return '<div class="pe-head">' +
        '<h2 class="pe-h2">Patient Education</h2>' +
        '<p class="pe-sub">CSM OBHG patient handouts \u00b7 show the QR at the bedside, print, or share the link.</p>' +
      '</div>' +
      (pend.length ? '<div class="pe-banner" role="note"><b>Coming in trial:</b> ' + pend.length + ' new postpartum handouts (' +
        esc(pend.map(function (h) { return h.title.replace(/^Postpartum /, ""); }).join(", ").replace("Cesarean Recovery", "Scheduled C/S").replace("Mood Disorders", "Mood Disorders")) + '). Ready to wire once uploaded to Drive.</div>' : "") +
      '<label class="pe-search-lbl" for="pe-search">Search handouts</label>' +
      '<input id="pe-search" class="pe-search" type="search" placeholder="Search by title, topic, or keyword" autocomplete="off" autocorrect="off" spellcheck="false">' +
      '<div class="pe-pills" role="group" aria-label="Filter handouts">' +
        DATA.categories.map(function (c) { return '<button type="button" class="pe-pill' + (c.id === "all" ? " on" : "") + '" data-pe="cat" data-cat="' + esc(c.id) + '" aria-pressed="' + (c.id === "all") + '">' + esc(c.label) + '</button>'; }).join("") +
      '</div>' +
      '<p class="pe-guard">' + esc(GUARD) + '</p>' +
      '<p id="pe-count" class="pe-count" aria-live="polite"></p>' +
      '<div id="pe-grid" class="pe-grid"></div>' +
      '<details class="pe-offrack" id="pe-offrack"><summary>Clinician packet (not on the patient rack)</summary><div id="pe-offrack-body"></div></details>' +
      '<p class="pe-foot">Patient education \u00b7 not CSM policy \u00b7 not medical advice. <a href="' + esc(DATA.folderUrl) + '" target="_blank" rel="noopener noreferrer">Open the full Drive folder</a></p>' +
      '<div id="pe-toast" class="pe-toast" role="status" aria-live="polite" hidden></div>' +
      '<div id="pe-qr-mask" class="pe-mask" hidden>' +
        '<div class="pe-modal" role="dialog" aria-modal="true" aria-labelledby="pe-qr-title">' +
          '<button type="button" class="pe-modal-close" data-pe="close" aria-label="Close">\u00d7</button>' +
          '<p class="pe-modal-kicker">Patient Education</p>' +
          '<h3 id="pe-qr-title" class="pe-modal-title"></h3>' +
          '<p id="pe-qr-badge" class="pe-badge-counsel" hidden>Clinician-Present / Counseling Only</p>' +
          '<div class="pe-qr-box"><canvas id="pe-qr-canvas" aria-label="QR code"></canvas></div>' +
          '<p class="pe-qr-caption">Scan with patient\u2019s phone camera \u00b7 Zero PHI</p>' +
          '<div class="pe-actions pe-modal-actions">' +
            '<a id="pe-qr-open" class="pe-btn pe-btn-open" href="#" target="_blank" rel="noopener noreferrer">Open / Print</a>' +
            '<button type="button" id="pe-qr-copy" class="pe-btn" data-pe="copy">Share / Copy</button>' +
            '<button type="button" class="pe-btn pe-btn-done" data-pe="close">Done</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function renderList() {
    var list = rack().filter(matches);
    var grid = doc.getElementById("pe-grid");
    grid.innerHTML = list.length ? list.map(cardHTML).join("") : '<p class="pe-empty">No handouts match. Try another word or tap All.</p>';
    var nCounsel = list.filter(function (h) { return h.rack === "counseling"; }).length;
    doc.getElementById("pe-count").textContent = list.length + " handout" + (list.length === 1 ? "" : "s") + (nCounsel ? " \u00b7 " + nCounsel + " clinician-present" : "");
    Array.prototype.forEach.call(root.querySelectorAll(".pe-pill"), function (b) {
      var on = b.getAttribute("data-cat") === state.cat;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
    var off = live().filter(function (h) { return h.rack === "offrack"; });
    var q = state.q.trim().toLowerCase();
    var offMatch = off.filter(function (h) { return !q || (h.title + " " + (h.keywords || []).join(" ")).toLowerCase().indexOf(q) >= 0; });
    doc.getElementById("pe-offrack").hidden = state.cat !== "all" && state.cat !== "clinician" ? true : !offMatch.length;
    doc.getElementById("pe-offrack-body").innerHTML = offMatch.map(function (h) {
      return '<p class="pe-offrack-note">Shoulder dystocia is a post-event clinician packet. Review with the patient together; do not place on the open rack.</p>' + cardHTML(h);
    }).join("");
  }

  /* QR: drawn locally with the vendored qrcode-generator (no external QR API). */
  function drawQR(canvas, text) {
    var q = self.qrcode(0, "M");
    q.addData(text, "Byte");
    q.make();
    var n = q.getModuleCount(), quiet = 4, dpr = Math.max(1, Math.min(3, self.devicePixelRatio || 1));
    var cssMax = Math.max(240, Math.min(360, (self.innerWidth || 360) - 80));
    var scale = Math.max(4, Math.floor(cssMax * dpr / (n + quiet * 2)));
    var size = (n + quiet * 2) * scale;
    canvas.width = size; canvas.height = size;
    canvas.style.width = Math.round(size / dpr) + "px"; canvas.style.height = Math.round(size / dpr) + "px";
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#000";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
  }

  var modalId = null;
  function openQR(id, trigger) {
    var h = byId(id); if (!h || !h.driveUrl) return;
    modalId = id; lastFocus = trigger || doc.activeElement;
    doc.getElementById("pe-qr-title").textContent = h.title;
    doc.getElementById("pe-qr-badge").hidden = h.rack === "standard";
    if (h.rack === "offrack") doc.getElementById("pe-qr-badge").textContent = "Clinician packet / Counseling Only";
    else doc.getElementById("pe-qr-badge").textContent = "Clinician-Present / Counseling Only";
    doc.getElementById("pe-qr-open").href = h.driveUrl;
    var mask = doc.getElementById("pe-qr-mask");
    mask.hidden = false;
    doc.body.classList.add("pe-modal-open");
    try { drawQR(doc.getElementById("pe-qr-canvas"), h.driveUrl); } catch (e) { toast("Could not make the QR code. Use Open / Print instead."); }
    var done = mask.querySelector(".pe-btn-done"); if (done && done.focus) done.focus();
  }
  function closeQR() {
    var mask = doc.getElementById("pe-qr-mask");
    if (mask.hidden) return;
    mask.hidden = true; modalId = null;
    doc.body.classList.remove("pe-modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  var toastTimer = null;
  function toast(msg) {
    var t = doc.getElementById("pe-toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function fallbackCopy(text) {
    var ta = doc.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.className = "pe-clip";
    doc.body.appendChild(ta); ta.select();
    var ok = false; try { ok = doc.execCommand("copy"); } catch (e) {}
    doc.body.removeChild(ta); return ok;
  }
  function copyLink(id) {
    var h = byId(id); if (!h || !h.driveUrl) return;
    var done = function () { toast("Link copied \u00b7 " + h.title); };
    var fail = function () { toast(fallbackCopy(h.driveUrl) ? "Link copied \u00b7 " + h.title : "Could not copy. Use Open / Print instead."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(h.driveUrl).then(done, fail);
    else fail();
  }
  function shareLink(id) {
    var h = byId(id); if (!h || !h.driveUrl) return;
    if (navigator.share) {
      navigator.share({ title: h.title + " \u2014 Patient Education", url: h.driveUrl }).catch(function () {});
      return;
    }
    self.location.href = "mailto:?subject=" + encodeURIComponent(h.title + " - Patient Education") + "&body=" + encodeURIComponent(h.title + "\n" + h.driveUrl + "\n\nPatient education - not medical advice.");
  }

  /* Section tabs: Triage (existing nurse flow, untouched) | Patient Education */
  function showTab(which, push) {
    var edu = which === "education";
    doc.getElementById("nurse-main").hidden = edu;
    root.hidden = !edu;
    Array.prototype.forEach.call(doc.querySelectorAll(".pe-tab"), function (b) {
      var on = (b.getAttribute("data-pe-tab") === "education") === edu;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    });
    if (!edu) closeQR();
    if (push && self.history && history.replaceState) history.replaceState(null, "", edu ? "#patient-education" : location.pathname + location.search);
    if (edu) self.scrollTo(0, 0);
  }

  function init() {
    root.innerHTML = shellHTML();
    renderList();
    doc.getElementById("pe-search").addEventListener("input", function (e) { state.q = e.target.value || ""; renderList(); });
    doc.addEventListener("click", function (e) {
      var tab = e.target.closest && e.target.closest("[data-pe-tab]");
      if (tab) { showTab(tab.getAttribute("data-pe-tab"), true); return; }
      var el = e.target.closest && e.target.closest("[data-pe]");
      if (!el) {
        if (e.target.id === "pe-qr-mask") closeQR();
        return;
      }
      var act = el.getAttribute("data-pe"), id = el.getAttribute("data-id") || modalId;
      if (act === "cat") { state.cat = el.getAttribute("data-cat"); renderList(); }
      else if (act === "qr") openQR(id, el);
      else if (act === "copy") copyLink(id);
      else if (act === "share") shareLink(id);
      else if (act === "close") closeQR();
    });
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape") closeQR(); });
    self.addEventListener("hashchange", function () { showTab(location.hash === "#patient-education" ? "education" : "triage", false); });
    showTab(location.hash === "#patient-education" ? "education" : "triage", false);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
})();
