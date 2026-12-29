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
  var state = { q: "", cat: "all", langs: Object.create(null) };
  var lastFocus = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function live() { return DATA.handouts.filter(function (h) { return h.status === "live" && h.driveUrl; }); }
  function rack() { return live().filter(function (h) { return h.rack !== "offrack"; }); }
  function pending() { return DATA.handouts.filter(function (h) { return h.status === "pending"; }); }
  function byId(id) { return DATA.handouts.filter(function (h) { return h.id === id; })[0]; }

  function hasSpanish(h) { return !!(h.es && h.es.url); }
  function isSpanish(h) { return hasSpanish(h) && state.langs[h.id] === "es"; }
  function selected(h) {
    if (isSpanish(h)) return { title: h.es.title, url: h.es.url, lang: "es" };
    return { title: h.title, url: h.driveUrl, lang: "en" };
  }
  function normalize(s) {
    var t = String(s == null ? "" : s).toLowerCase();
    return t.normalize ? t.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : t;
  }

  function matches(h) {
    if (state.cat === "clinician") { if (h.rack !== "counseling") return false; }
    else if (state.cat === "spanish") { if (!hasSpanish(h)) return false; }
    else if (state.cat !== "all" && h.category !== state.cat) return false;
    var q = state.q.trim().toLowerCase();
    if (!q) return true;
    var es = hasSpanish(h) ? [h.es.id, h.es.title, "español", "espanol", "spanish"].concat(h.es.keywords || []) : [];
    var hay = normalize([h.title, h.desc, CAT_LABEL[h.category], h.card, h.rack === "counseling" ? "clinician present counseling only" : ""].concat(h.keywords || [], es).join(" "));
    return normalize(q).split(/\s+/).every(function (t) { return hay.indexOf(t) >= 0; });
  }

  function actionsHTML(h) {
    return '<div class="pe-actions">' +
      '<button type="button" class="pe-btn pe-btn-qr" data-pe="qr" data-id="' + esc(h.id) + '">QR Scan</button>' +
      '<a class="pe-btn pe-btn-open" href="' + esc(selected(h).url) + '" target="_blank" rel="noopener noreferrer">Open / Print</a>' +
      '<button type="button" class="pe-btn" data-pe="copy" data-id="' + esc(h.id) + '">Share / Copy</button>' +
      '<button type="button" class="pe-btn pe-btn-share" data-pe="share" data-id="' + esc(h.id) + '">Share / Email</button>' +
      '</div>';
  }

  function languageHTML(h) {
    if (!hasSpanish(h)) return "";
    var es = isSpanish(h);
    return '<div class="pe-lang" role="group" aria-label="Handout language: ' + esc(h.title) + '">' +
      '<button type="button" class="pe-lang-btn' + (!es ? " on" : "") + '" data-pe="lang" data-lang="en" data-id="' + esc(h.id) + '" aria-pressed="' + (!es) + '" aria-label="English">EN</button>' +
      '<button type="button" class="pe-lang-btn' + (es ? " on" : "") + '" data-pe="lang" data-lang="es" data-id="' + esc(h.id) + '" aria-pressed="' + es + '" lang="es">Español</button>' +
      '</div>';
  }

  function cardHTML(h) {
    var counseling = h.rack === "counseling";
    var sel = selected(h);
    return '<article class="pe-card' + (counseling ? " pe-card-counsel" : "") + '" data-pe-card="' + esc(h.id) + '" data-pe-lang="' + sel.lang + '">' +
      languageHTML(h) +
      '<div class="pe-card-top"><h3 class="pe-title" lang="' + sel.lang + '">' + esc(sel.title) + '</h3>' +
      '<span class="pe-tags">' + (h.isNew ? '<span class="pe-tag pe-tag-new">New</span>' : "") + '<span class="pe-tag">' + esc(CAT_LABEL[h.category] || "") + '</span></span></div>' +
      (counseling ? '<span class="pe-badge-counsel">Clinician-Present / Counseling Only</span>' : "") +
      (isSpanish(h) ? '<p class="pe-original">English: ' + esc(h.title) + '</p>' : "") +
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
      '<input id="pe-search" class="pe-search" type="search" placeholder="Search in English or Español" autocomplete="off" autocorrect="off" spellcheck="false">' +
      '<div class="pe-pills" role="group" aria-label="Filter handouts">' +
        DATA.categories.concat([{ id: "spanish", label: "Español (" + rack().filter(hasSpanish).length + ")" }]).map(function (c) { return '<button type="button" class="pe-pill' + (c.id === "all" ? " on" : "") + '" data-pe="cat" data-cat="' + esc(c.id) + '" aria-pressed="' + (c.id === "all") + '">' + esc(c.label) + '</button>'; }).join("") +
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
          '<p class="pe-modal-kicker" id="pe-qr-kicker">Patient Education</p>' +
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
    var offMatch = off.filter(function (h) { return state.cat !== "spanish" || hasSpanish(h); }).filter(function (h) { return !q || normalize(h.title + " " + (h.keywords || []).join(" ") + (hasSpanish(h) ? " " + h.es.title + " " + (h.es.keywords || []).join(" ") : "")).indexOf(normalize(q)) >= 0; });
    doc.getElementById("pe-offrack").hidden = state.cat !== "all" && state.cat !== "clinician" && state.cat !== "spanish" ? true : !offMatch.length;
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
    var sel = selected(h);
    doc.getElementById("pe-qr-title").textContent = sel.title;
    doc.getElementById("pe-qr-title").setAttribute("lang", sel.lang);
    doc.getElementById("pe-qr-kicker").textContent = hasSpanish(h) ? "Patient Education · " + (sel.lang === "es" ? "Español" : "English") : "Patient Education";
    doc.getElementById("pe-qr-badge").hidden = h.rack === "standard";
    if (h.rack === "offrack") doc.getElementById("pe-qr-badge").textContent = "Clinician packet / Counseling Only";
    else doc.getElementById("pe-qr-badge").textContent = "Clinician-Present / Counseling Only";
    doc.getElementById("pe-qr-open").href = sel.url;
    var mask = doc.getElementById("pe-qr-mask");
    mask.hidden = false;
    doc.body.classList.add("pe-modal-open");
    try { drawQR(doc.getElementById("pe-qr-canvas"), sel.url); } catch (e) { toast("Could not make the QR code. Use Open / Print instead."); }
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
  function localized(h) {
    var sel = selected(h);
    return { title: sel.title, driveUrl: sel.url };
  }
  function copyLink(id) {
    var h = byId(id); if (!h || !h.driveUrl) return;
    h = localized(h);
    var done = function () { toast("Link copied \u00b7 " + h.title); };
    var fail = function () { toast(fallbackCopy(h.driveUrl) ? "Link copied \u00b7 " + h.title : "Could not copy. Use Open / Print instead."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(h.driveUrl).then(done, fail);
    else fail();
  }
  function shareLink(id) {
    var h = byId(id); if (!h || !h.driveUrl) return;
    h = localized(h);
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
      if (act === "cat") {
        state.cat = el.getAttribute("data-cat");
        if (state.cat === "spanish") { live().forEach(function (h) { if (hasSpanish(h)) state.langs[h.id] = "es"; }); }
        renderList();
      }
      else if (act === "lang") {
        var h = byId(id); if (!h || !hasSpanish(h)) return;
        var lang = el.getAttribute("data-lang") === "es" ? "es" : "en";
        state.langs[id] = lang;
        var card = el.closest(".pe-card");
        card.insertAdjacentHTML("afterend", cardHTML(h));
        var next = card.nextElementSibling;
        card.parentNode.removeChild(card);
        var buttons = next.querySelectorAll('[data-pe="lang"]');
        Array.prototype.forEach.call(buttons, function (b) { if (b.getAttribute("data-lang") === lang) b.focus({ preventScroll: true }); });
      }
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
