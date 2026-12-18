/* v70 (18 Dec 2026): Resident Mode (resident.html). Static pocket reference for residents on the L&D rotation.
 * Wording is taken from the resident L&D rotation manual (draft v2.2, 18 Dec 2026), sections 2-9 and Appendix C.
 * No patient data is read, stored or sent. Card links open index.html#card=<ID>; every ID is checked against js/content.js. */
(function () {
  'use strict';
  const C = self.CONTENT || { items: [] };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = id => C.items.find(i => i.id === id) || null;
  const TABS = ['call', 'super', 'notes', 'cards', 'shift'];
  const unitQ = (() => { try { const u = new URLSearchParams(location.search).get('unit') || ''; return /^[a-z0-9-]{1,24}$/i.test(u) && u.toLowerCase() !== 'unit' ? '?unit=' + encodeURIComponent(u.toLowerCase()) : ''; } catch (e) { return ''; } })();
  const cardHref = id => 'index.html' + unitQ + '#card=' + encodeURIComponent(id);
  const boardHandoffHref = 'board.html' + unitQ + '#handoff';

  // ---------- small renderers ----------
  const ul = (items, cls) => '<ul' + (cls ? ' class="' + cls + '"' : '') + '>' + items.map(i => '<li>' + i + '</li>').join('') + '</ul>';
  const ol = items => '<ol>' + items.map(i => '<li>' + i + '</li>').join('') + '</ol>';
  const checks = items => '<ul class="res-checks">' + items.map(i => '<li>' + i + '</li>').join('') + '</ul>';
  function cardChip(id) {
    const it = byId(id);
    if (!it) return '';
    return '<a class="res-card" href="' + esc(cardHref(id)) + '" data-card="' + esc(id) + '"><span class="res-card-id">' + esc(id) + '</span> ' + esc(it.title || '') + '</a>';
  }
  const cardChips = ids => '<div class="res-cards">' + ids.map(cardChip).join('') + '</div>';
  function table(head, rows, cls) {
    return '<div class="res-tw"><table class="res-table' + (cls ? ' ' + cls + '' : '') + '"><thead><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + r.map((c, i) => i === 0 ? '<th scope="row">' + c + '</th>' : '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }
  const box = (title, body, cls, src) => '<section class="res-box' + (cls ? ' ' + cls + '' : '') + '" data-search><h2>' + title + '</h2>' + body + (src ? '<p class="res-src">Manual ' + src + '</p>' : '') + '</section>';
  const fold = (title, body, src, open) => '<details class="res-fold" data-search' + (open ? ' open' : '') + '><summary>' + title + '</summary><div class="res-fold-body">' + body + (src ? '<p class="res-src">Manual ' + src + '</p>' : '') + '</div></details>';

  // ---------- Tab 1: Who to Call ----------
  const CALL_NOW = [
    ['Category III tracing; Category II not responding to resuscitation; prolonged deceleration or bradycardia', ['LND-01']],
    ['Severe-range BP: SBP ≥160 or DBP ≥110', ['ANT-04', 'FD-ANT-04']],
    ['Eclamptic seizure, new severe headache, visual change, RUQ or epigastric pain with hypertension', ['ANT-11', 'ANT-04']],
    ['PPH: QBL ≥500 mL vaginal or ≥1000 mL cesarean, or abnormal vital signs', ['PP-01']],
    ['Cord prolapse, or sudden bradycardia after ROM', ['LND-09']],
    ['Abruption signs: bleeding, painful firm uterus, tachysystole, new FHR change', ['ANT-TRAUMA', 'LND-01']],
    ['Uterine rupture signs in TOLAC or scarred uterus', ['LND-10', 'LND-08']],
    ['Shoulder dystocia', ['LND-06']],
    ['Maternal instability, cardiac arrest, suspected amniotic fluid embolism', ['SYS-01', 'SYS-04', 'SYS-05']],
    ['Positive sepsis screen; fever with maternal or fetal tachycardia', ['FD-SYS-03', 'LND-04']],
    ['Imminent delivery; preterm labor or PPROM under 34 weeks; malpresentation in labor', ['ANT-01', 'ANT-02']],
    ['Magnesium toxicity', ['ANT-11']],
    ['Critical laboratory value', []],
    ['A nurse, patient, or family member asks for the physician; resident is worried', []]
  ];
  const LADDER_DAY = [
    ['1', '<b>Charge RN</b>', 'Unit flow, room assignment, triage order, staffing, equipment, and any immediate safety concern', 'In person or unit phone (phone list below)'],
    ['2', '<b>CNM on shift</b>', 'CNM may supervise CNM-eligible tasks (Supervision tab), usually for CNM-managed patients; low-risk labor questions; second set of hands. The CNM does not replace laborist notification of any immediate-call trigger; the CNM and resident call the laborist together.', 'In person or CNM phone'],
    ['3', '<b>OBHG laborist</b> (supervising physician; in house 24 hours on rotation days; always the resident\'s call)', 'Every physician-only task, discussion of every disposition, admission, order for magnesium, antihypertensives, or oxytocin, every delivery, every immediate-call trigger, and any uncertainty', 'Laborist phone; in person for emergencies'],
    ['4', '<b>Anesthesia</b> (in house 24 hours)', 'Labor analgesia requests, urgent or emergent cesarean, airway concern, post-neuraxial complications, magnesium patients with airway risk', 'Through the charge RN or anesthesia phone, with laborist awareness'],
    ['5', '<b>NICU</b>', 'Preterm delivery, meconium with depressed newborn risk, Category III tracing, operative vaginal delivery, shoulder dystocia, maternal infection, anticipated neonatal resuscitation', 'Charge RN calls per unit process; resident confirms NICU is aware'],
    ['6', '<b>MFM</b>', 'Laborist-directed consultation (periviable, complex maternal disease, abnormal Dopplers, transfer questions); MFM via the posted MFM call schedule', 'Laborist initiates or directs'],
    ['7', '<b>Rapid response / OB hemorrhage / code</b>', 'Maternal instability, hemorrhage protocol, arrest', 'Emergency activation number; laborist called at the same time'],
    ['—', '<b>Concern about a plan that is not resolved</b>', 'Safety concern after discussion with the laborist', 'Charge RN, then nursing director, then the site director; program director for resident-specific concerns']
  ];
  const LADDER_NIGHT = [
    ['1', '<b>Night charge RN</b>', 'Triage sequencing, room and staffing, equipment, immediate safety concern; the charge RN is the resident\'s partner for flow at night', 'In person or unit phone'],
    ['2', '<b>Night CNM</b>', 'CNM may supervise CNM-eligible tasks (Supervision tab), usually for CNM-managed patients. Does not replace laborist notification of any immediate-call item.', 'CNM phone'],
    ['3', '<b>OBHG laborist</b> (in house 24 hours on rotation days; always on call and the resident\'s call all night)', 'Every physician-only task; every "always call immediately" night item immediately; every "discuss before disposition" item before disposition; all surgical issues at any time', 'Laborist phone; in person for emergencies; wake the laborist without hesitation'],
    ['4', '<b>Anesthesia</b> (in house 24 hours)', 'As for day', 'Anesthesia phone, through the charge RN, with laborist awareness'],
    ['5', '<b>NICU</b>', 'As for day; confirm the night NICU contact at the start of the shift', 'Per unit process'],
    ['6', '<b>MFM</b>', 'Laborist-directed only; posted MFM call schedule', 'Laborist initiates'],
    ['7', '<b>Rapid response / OB hemorrhage / code</b>', 'As for day', 'Emergency activation number; laborist at the same time'],
    ['—', '<b>Nursing supervisor or chief medical officer</b>', 'Previable or periviable situations and septic abortion per house cards; administrative issues', 'Laborist directs; charge RN contacts']
  ];
  const NIGHT_A = [
    'Category III tracing, or Category II not responding to intrauterine resuscitation; prolonged deceleration or bradycardia.',
    'Severe-range BP (SBP ≥160 or DBP ≥110), confirmed or not yet confirmed.',
    'Any PPH (QBL ≥500 mL vaginal or ≥1000 mL cesarean, or abnormal vital signs), or heavy antepartum bleeding.',
    'Suspected cord prolapse, abruption, uterine rupture, eclampsia, shoulder dystocia, amniotic fluid embolism.',
    'Maternal instability: hypotension, sustained HR ≥110, SpO2 &lt;95%, altered mental status, chest pain, dyspnea, seizure.',
    'Sepsis screen positive or fever with maternal or fetal tachycardia.',
    'Imminent delivery (patient complete, pushing, or crowning), any preterm delivery, any malpresentation in labor.',
    'TOLAC patient with new pain, bleeding, or FHR change.',
    'Magnesium toxicity signs (loss of reflexes, respiratory depression, oliguria).',
    'Any critical laboratory value.',
    'Any patient, family member, or nurse who asks for the physician, and any time the resident is worried.'
  ];
  const NIGHT_B = [
    'Every OBED patient, including apparently straightforward labor checks, rule-out ROM, and decreased fetal movement with a reactive NST.',
    'Every admission and every proposed admission order set.',
    'Every ED or inpatient consult recommendation (the resident gives the recommendation after the discussion).',
    'Any new medication order outside a standing order set; any order for magnesium, antihypertensives, or oxytocin.',
    'Any transfer in or out.'
  ];
  const NIGHT_C = [
    'Normal routine morning labs on stable postpartum patients.',
    'Requests for lactation, social work, or case management referrals.',
    'Non-urgent medication reconciliation questions (for example, resuming a home medication with no safety implication).',
    'Diet and activity advancement questions on stable patients, within order-set limits.',
    'Paperwork preparation for anticipated daytime discharges (the discharge itself still requires discussion with the laborist).',
    'Teaching questions.'
  ];
  // Appendix C: only numbers verified on the CSM unit list. Unconfirmed roles are deliberately not listed.
  const PHONES = [
    ['L&D charge RN', [['903-748-2675', '9037482675']], ''],
    ['Anesthesia', [['Lounge 724-2977', ''], ['24-hour on-call 903-556-8043', '9035568043']], 'In house 24 hours'],
    ['NICU', [['724-2688', '']], ''],
    ['Pediatrics', [['724-2635', '']], ''],
    ['Rapid response', [['724-7120', '']], ''],
    ['Blood bank', [['724-2845', '']], 'Confirm whether also massive-transfusion activation'],
    ['Pharmacy', [['724-2922', '']], ''],
    ['Transfer Center', [['724-8726', '' ]], '']
  ];
  function ladder(rows) {
    return '<ol class="res-ladder">' + rows.map(r => '<li><span class="res-step">' + r[0] + '</span><div><div class="res-role">' + r[1] + '</div><div class="res-when">' + r[2] + '</div><div class="res-how">' + r[3] + '</div></div></li>').join('') + '</ol>';
  }
  function phoneList() {
    return '<ul class="res-phones">' + PHONES.map(p => '<li><span class="res-ph-role">' + esc(p[0]) + '</span><span class="res-ph-nums">' +
      p[1].map(n => n[1] ? '<a class="res-tel" href="tel:' + n[1] + '">' + esc(n[0]) + '</a>' : '<span class="res-ext">' + esc(n[0]) + '</span>').join('') +
      '</span>' + (p[2] ? '<span class="res-ph-note">' + esc(p[2]) + '</span>' : '') + '</li>').join('') + '</ul>';
  }
  function panelCall() {
    let h = '<section class="res-box res-red" data-search><h2>Call Laborist Immediately (Day or Night)</h2>' +
      '<ul class="res-triggers">' + CALL_NOW.map(r => '<li><span>' + r[0] + '</span>' + (r[1].length ? '<span class="res-trig-cards">' + r[1].filter(byId).map(id => '<a href="' + esc(cardHref(id)) + '" data-card="' + esc(id) + '">' + esc(id) + '</a>').join(' ') + '</span>' : '') + '</li>').join('') + '</ul>' +
      '<p class="res-emerg"><b>Emergencies:</b> activate the team first (rapid response, OB hemorrhage, code, or the unit\'s emergency call) and call the laborist at the same time. Do not delay activation to reach the laborist.</p>' +
      '<p class="res-src">Manual 5.1</p></section>';
    h += box('Day Escalation Ladder', ladder(LADDER_DAY), '', '5.2');
    h += box('Night Escalation Ladder', ladder(LADDER_NIGHT) + '<p class="res-never"><b>On both shifts, the resident never sits on a concern because of the hour.</b></p>', '', '5.3');
    h += box('When to Wake or Call the Laborist at Night',
      '<h3>A. Always call immediately (any hour, do not wait)</h3>' + ul(NIGHT_A) +
      '<h3>B. Discuss before disposition</h3><p class="res-small">Call when the evaluation is complete, before any patient leaves OBED or changes level of care.</p>' + ul(NIGHT_B) +
      '<h3>C. May be batched for the morning</h3><p class="res-small">Written on the handoff list or presented at the end of the night. These may be batched only if the patient is stable. <b>Nothing involving instability, abnormal FHR, severe-range BP, bleeding, or any discharge may be batched.</b></p>' + ul(NIGHT_C) +
      '<p class="res-small">If unsure whether an item belongs in column C, it belongs in column A or B.</p>', '', '4.3');
    h += box('Unit Phone List', phoneList() + '<p class="res-small">Hospital unit numbers; confirm them at orientation. 7-digit numbers are internal extensions (dial from a hospital phone). Other role phones (laborist, CNM, OBED/triage RN, OB hemorrhage, code) are confirmed at orientation.</p>', '', 'Appendix C');
    return h;
  }

  // ---------- Tab 2: Supervision Matrix ----------
  const SUP_ROWS = [
    ['History, vital sign review, focused examination in OBED', 'Independent (findings presented before disposition)', 'Laborist or CNM'],
    ['Triage evaluation and disposition', 'Indirect: resident evaluates and gives the disposition after discussion with laborist; no laborist bedside evaluation required.', 'Resident, after discussion with laborist'],
    ['NST interpretation', 'Indirect: resident interprets; supervisor confirms', 'Laborist or CNM'],
    ['Intrapartum FHR interpretation (Category I)', 'Indirect', 'Laborist or CNM'],
    ['FHR Category II with interventions, or Category III', 'Direct: call the laborist immediately', 'Physician only'],
    ['Sterile vaginal (cervical) examination', 'Independent after competence sign-off (and after supervisor confirms no contraindication when bleeding or preterm ROM is possible); direct until signed off as competent', 'Laborist or CNM'],
    ['Sterile speculum examination for ROM', 'Indirect after competence sign-off; direct until signed off as competent', 'Laborist or CNM'],
    ['Bedside ultrasound for presentation, AFI, BPP', 'Indirect after competence sign-off (supervisor confirms findings); direct until signed off as competent', 'Laborist; CNM only if within the CNM\'s ultrasound privileges'],
    ['AROM', 'Indirect after competence sign-off: head well applied, supervisor approves. Direct until signed off; always direct if head high or unengaged, polyhydramnios, or any cord risk', 'Laborist or CNM (head well applied); physician only if head high, polyhydramnios, or cord risk'],
    ['IUPC or FSE placement', 'Indirect after competence sign-off: supervisor approves; observe FSE contraindications. Direct until signed off as competent', 'Laborist or CNM'],
    ['SVD', 'PGY', 'Laborist or CNM (low-risk birth); physician only for preterm birth, malpresentation, TOLAC, or anticipated complication'],
    ['Perineal repair, first or second degree', 'Indirect after competence sign-off; supervisor inspects before the patient leaves the delivery bed. Direct until signed off as competent', 'Laborist or CNM'],
    ['Perineal repair, third or fourth degree (OASIS)', 'Direct: laborist performs or directly supervises', 'Physician only'],
    ['Operative vaginal delivery (vacuum or forceps)', 'Direct: resident observes or assists; resident is not the primary operator without direct supervision and program authorization', 'Physician only'],
    ['Shoulder dystocia maneuvers', 'Direct: call for help immediately', 'Physician only (escalation); CNM may manage until the laborist arrives'],
    ['Manual placenta removal, PPH management', 'Direct', 'Physician only'],
    ['Cesarean assist', 'Direct: the attending is always present for resident-assisted cesareans', 'Physician only'],
    ['Antepartum and postpartum rounding notes', 'Independent: note written. Indirect: plan reviewed with supervisor', 'Laborist; CNM for CNM-managed patients'],
    ['Discharge from OBED or floor', 'Indirect: resident gives the discharge after discussion with laborist; never without that discussion', 'Resident, after discussion with laborist'],
    ['Admission H&P and orders', 'Indirect: laborist reviews before orders are signed', 'Physician only (orders); CNM may review the H&P for CNM-managed patients'],
    ['ED and inpatient OB consults', 'Indirect: resident gives the recommendation after discussion with laborist', 'Resident, after discussion with laborist'],
    ['Orders for magnesium sulfate, IV or oral antihypertensives for severe-range BP, oxytocin (start or change)', 'Indirect: laborist approves each order. Direct (bedside) for eclampsia or hypertensive emergency', 'Physician only'],
    ['Any immediate call trigger (Who to Call tab)', 'Direct', 'Physician only'],
    ['Disclosure of an adverse event; difficult conversations (fetal death, transfer, serious diagnosis)', 'Direct: laborist leads or is present', 'Physician only'],
    ['Informed consent for procedures', 'Indirect: resident may obtain informed consent for procedures in the plan discussed with the laborist', 'Resident; laborist available for questions (CNM for CNM-eligible procedures)']
  ];
  let pgy = 'pgy2', signedOff = false;
  function svdText() {
    if (pgy === 'pgy3' && signedOff) return '<b>Indirect</b> for <b>normal SVD</b> (PGY3, formally signed off): supervising clinician immediately available and able to provide direct supervision; laborist notified of every delivery.<br><b>Direct</b> for any SVD that is not low-risk.';
    if (pgy === 'pgy3') return '<b>Direct</b> until formally signed off (until sign-off, the PGY3 is supervised as a PGY2 for SVD). After sign-off: indirect for normal SVD only.';
    return '<b>Direct</b>: PGY2 SVD stays direct, including after sign-off; indirect supervision for normal SVD is only for a PGY3 formally signed off. Any SVD that is not low-risk stays direct.';
  }
  function triageText() {
    if (pgy === 'pgy3' && signedOff) return '<b>PGY3 formally signed off:</b> may manage <b>low-risk triage</b> under <b>indirect supervision</b> (supervising clinician immediately available). The disposition is still discussed with the laborist before the patient leaves.';
    if (pgy === 'pgy3') return 'Until formal sign-off, the PGY3 is supervised as a PGY2 for low-risk triage. After sign-off: low-risk triage under indirect supervision; disposition still discussed with the laborist before the patient leaves.';
    return 'Resident evaluates and gives the disposition after discussion with the laborist; no laborist bedside evaluation required.';
  }
  function supRows() {
    return SUP_ROWS.map(r => {
      let lvl = r[1];
      if (r[0] === 'SVD') lvl = svdText();
      if (r[0] === 'Triage evaluation and disposition') lvl = 'Indirect. ' + triageText();
      const cls = (/^Direct/.test(lvl) || lvl.indexOf(String.fromCharCode(60) + "b" + String.fromCharCode(62) + "Direct") === 0) ? "lv-direct" : (/Indirect/.test(lvl) ? "lv-indirect" : "lv-ind");
      return '<tr data-search><th scope="row">' + r[0] + '</th><td><span class="res-lv ' + cls + '">' + lvl + '</span></td><td>' + r[2] + '</td></tr>';
    }).join('');
  }
  function panelSuper() {
    return '<section class="res-box" data-search><h2>Supervision level</h2>' +
      '<div class="res-seg" role="group" aria-label="Training level"><button type="button" data-pgy="pgy2" aria-pressed="true">PGY2</button><button type="button" data-pgy="pgy3" aria-pressed="false">PGY3</button></div>' +
      '<label class="res-signoff" id="signoffWrap" hidden><input type="checkbox" id="signoffChk"> Formally signed off by the supervising laborist or site director for low-risk triage and normal SVD</label>' +
      '<div id="supSummary" class="res-sum" aria-live="polite"></div></section>' +
      '<section class="res-box" ><h2>Supervision matrix</h2><div class="res-tw"><table class="res-table res-sup"><thead><tr><th>Task</th><th>Supervision</th><th>Who may supervise</th></tr></thead><tbody id="supBody">' + supRows() + '</tbody></table></div>' +
      '<p class="res-src">Manual 6</p></section>' +
      box('Levels and rules', ul([
        '<b>Direct supervision:</b> the supervising clinician is physically present with the resident during the key portions of the patient interaction.',
        '<b>Indirect supervision:</b> the supervising clinician is not physically or concurrently supervising but is immediately available for guidance and able to provide direct supervision. On this rotation, the resident discusses the patient with the laborist <b>before</b> disposition, order signature, or the next clinical step.',
        '<b>Independent:</b> resident may perform; supervising clinician informed at the next presentation. Used sparingly on this rotation.',
        '<b>Low-risk triage</b> means an OBED evaluation with no immediate call trigger, no abnormal FHR, no bleeding, and no severe-range BP or other maternal instability. Every OBED disposition is still discussed with the laborist before the patient leaves, and no OBED discharge is given without that discussion.',
        '<b>Normal SVD</b> means a term, singleton, vertex, spontaneous vaginal delivery without preterm birth, malpresentation, TOLAC, or anticipated complication.',
        '<b>Return to direct supervision:</b> if the patient becomes higher risk, an immediate call trigger occurs, or the resident or supervisor is concerned, supervision returns to direct and the laborist is called immediately.',
        'Every procedure, including IUPC and FSE placement, is directly supervised until the resident is signed off as competent for that procedure. The only exception for SVD is a PGY3 formally signed off for normal SVD.',
        'CNM-supervised tasks still require laborist notification for every immediate call trigger and laborist discussion before every disposition and discharge. At least half of resident tasks are expected to be supervised by a physician (laborist).',
        '<b>Teaching-physician documentation</b> of the laborist\'s presence and participation follows CMS teaching physician rules and hospital compliance policy. Educational supervision levels do not change Medicare teaching-physician billing requirements: the teaching physician must be present for the delivery to bill. Medicare also requires the teaching physician to be present for the key or critical portions of E/M services and procedures, with presence documented. The Primary Care Exception does not apply to inpatient L&D services. Supervision by a CNM does not support physician teaching-physician billing.',
        'Final scope is set by hospital privileging and graduate medical education policy, program policy, and the affiliation agreement.'
      ]), '', '6');
  }
  function updateSuper() {
    const panel = $('panel-super');
    panel.querySelectorAll('[data-pgy]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pgy === pgy ? 'true' : 'false'));
    $('signoffWrap').hidden = pgy !== 'pgy3';
    let s = '<p class="res-sum-h">' + (pgy === 'pgy3' ? 'PGY3' : 'PGY2') + (pgy === 'pgy3' ? (signedOff ? ' · signed off' : ' · not yet signed off') : '') + '</p><ul>' +
      '<li><b>Low-risk OB triage:</b> ' + (pgy === 'pgy3' && signedOff ? 'indirect supervision allowed (direct supervision immediately available); disposition still discussed with the laborist before the patient leaves.' : 'indirect: resident evaluates and gives the disposition after discussion with the laborist; no laborist bedside evaluation required. A PGY3 formally signed off by the supervising laborist or site director may manage low-risk triage under indirect supervision; the disposition is still discussed with the laborist before the patient leaves.') + '</li>' +
      '<li><b>Normal SVD:</b> ' + (pgy === 'pgy3' && signedOff ? 'indirect supervision allowed (direct supervision immediately available); laborist notified of every delivery.' : 'direct supervision until formally signed off.') + '</li>' +
      '<li><b>All other procedures:</b> direct supervision until signed off for that procedure.</li>' +
      '<li><b>Cesarean:</b> attending physician always present for resident-assisted cesareans.</li></ul>';
    $('supSummary').innerHTML = s;
    $('supBody').innerHTML = supRows();
  }

  // ---------- Tab 3: Presentations & NTSV ----------
  function panelNotes() {
    let h = fold('Triage Presentation (to the laborist)', ol([
      '<b>One-liner:</b> age, G/P (term-preterm-abortions-living if used locally), gestational age by best obstetric estimate, chief complaint.',
      '<b>HPI:</b> onset, contractions, leaking fluid, bleeding, fetal movement, headache, visual change, RUQ or epigastric pain, fever, trauma.',
      '<b>OB history:</b> prior deliveries and route, prior cesarean (incision type if known), complications.',
      '<b>Dating:</b> LMP and earliest ultrasound; how gestational age was determined.',
      '<b>Prenatal labs:</b> blood type and Rh, antibody screen, GBS, HIV, syphilis, hepatitis B, rubella, glucose testing, recent CBC.',
      '<b>Vitals:</b> BP (with recheck time if elevated), HR, temperature, SpO2.',
      '<b>FHR:</b> baseline, variability, accelerations, decelerations, <b>category</b>; contraction frequency.',
      '<b>Cervix:</b> dilation, effacement, station, position, membranes (or reason examination deferred).',
      '<b>Ultrasound:</b> presentation, AFI or DVP, BPP if done.',
      '<b>Assessment and plan:</b> working diagnosis, proposed disposition, and the specific question for the laborist.'
    ]), '7.1', true);
    h += fold('Admission H&P', checks([
      'Reason for admission and indication (labor, induction indication, HDP, PPROM, other).',
      'Best obstetric estimate of gestational age and how it was determined.',
      'G/P and obstetric history; prior uterine surgery with incision type.',
      'Medical, surgical, medication, and allergy history (allergy type: low- vs high-risk penicillin reaction).',
      'Prenatal labs; GBS status and plan; Rh status.',
      'Universal verbal substance use screen with a validated tool ' + cardChip('ANT-SUDSC') + '; syphilis result documented at delivery admission ' + cardChip('ANT-SYPH') + '.',
      'Examination: vitals, fundal height or EFW, Leopold or ultrasound presentation, cervical examination.',
      'FHR category at admission.',
      'Plan: labor plan, GBS prophylaxis, analgesia plan, VTE risk assessment, postpartum contraception intent, feeding plan.',
      'NTSV checklist started if nulliparous, term, singleton, vertex (see below).',
      'Laborist reviewed and agrees.'
    ]), '7.2');
    h += fold('Antepartum and Postpartum SOAP rounding note', table(['', 'Antepartum', 'Postpartum'], [
      ['S', 'Contractions, fluid, bleeding, fetal movement, headache, vision, RUQ pain', 'Pain, bleeding, voiding, flatus, ambulation, feeding, mood, headache, vision, dyspnea, leg pain'],
      ['O', 'Vitals and BP trend; FHR or NST; fundal height; labs', 'Vitals and BP trend; fundus; lochia; incision or perineum; legs; QBL total; CBC'],
      ['A', 'Diagnosis with gestational age and status', 'Postpartum day, delivery route, complications'],
      ['P', 'Surveillance, steroids, magnesium, delivery timing ' + cardChip('ANT-10'), 'Rh immune globulin, rubella and Tdap status, VTE plan ' + cardChip('SYS-02') + ', BP follow-up, contraception, feeding support, depression screen, discharge criteria']
    ]), '7.4');
    h += fold('Delivery Note checklist', checks([
      'Date and time of birth; gestational age; G/P before and after delivery.',
      'Labor summary: onset (spontaneous or induced, indication), ROM time and fluid, oxytocin start time, analgesia.',
      'Complete dilation time; time pushing.',
      'Delivery: route, presentation and position, nuchal cord, shoulder delivery (any dystocia: see LND-06 documentation).',
      'Newborn: sex, weight, Apgar scores, NICU involvement, cord gases if obtained.',
      'Cord clamping timing; cord blood.',
      'Placenta: spontaneous or manual, time, intact, vessels.',
      'Laceration degree and repair (suture, technique); rectal examination after repair for second degree or higher.',
      'QBL.', 'Uterotonics given.', 'Counts correct.', 'Mother and newborn condition.',
      'Laborist presence and participation documented.'
    ]), '7.5');
    h += fold('Operative Vaginal Delivery documentation', '<p class="res-small">Resident role is observer or assistant unless program policy and direct supervision allow otherwise. ' + cardChip('LND-07') + '</p>' + checks([
      'Indication (prolonged second stage, maternal exhaustion or contraindication to pushing, suspected fetal compromise).',
      'Prerequisites: fully dilated, membranes ruptured, head engaged, <b>position known and documented</b>, station, estimated fetal weight, adequate analgesia, bladder emptied, consent, backup plan for cesarean.',
      'Instrument type; number of pulls; number of pop-offs (vacuum); total application time.',
      'Descent with each pull; outcome (successful, abandoned).',
      'Episiotomy (yes/no) and laceration degree.',
      'Neonatal team notified that an instrument was used; newborn examination.',
      'Antibiotics if third- or fourth-degree laceration or episiotomy (per card).',
      'Who performed and who supervised.'
    ]), '7.6');
    h += fold('NTSV Documentation Checklist', '<p class="res-small">Applies to every nulliparous, term (≥37 weeks), singleton, vertex patient. Start at admission; update through delivery. Documentation must show that labor standards were met.</p>' +
      '<h3>&lt;6 cm (latent phase)</h3>' + checks([
        '<b>Vertex confirmed</b> (method: examination or ultrasound; time).',
        '<b>Dating:</b> best obstetric estimate and how determined.',
        '<b>IOL indication</b> documented (or spontaneous labor).',
        '<b>ROM time</b> and <b>oxytocin start time</b> recorded.',
        'Active labor begins at <b>6 cm</b>; arrest is not diagnosed in the latent phase.'
      ]) +
      '<h3>≥6 cm (active labor)</h3>' + checks([
        '<b>Active labor at 6 cm</b>: time she reached 6 cm.',
        '<b>Arrest criteria</b> (if cesarean for arrest of dilation): ≥6 cm, ROM, oxytocin, ≥4 hours adequate (MVU) or ≥6 hours inadequate contractions without change.',
        '<b>Second stage ≥3 hours</b> (nullipara) before arrest of descent, unless an exception is documented, <b>with operative vaginal delivery considered</b> and the reason documented if not attempted.',
        '<b>FHR resuscitation</b> documented before cesarean for a tracing indication (maneuvers and times).',
        '<b>Criterion at the cesarean decision</b>: the specific indication and the criterion met, at the decision time.'
      ]), '9.1, 8.2');
    h += fold('Epic + Abridge AI note-template reminder', '<p class="res-small">The hospital uses <b>Epic</b>, with <b>Abridge AI</b> ambient documentation available. Ambient drafts are a starting point only: the resident reviews, corrects, and completes every note before it is signed, and the laborist\'s involvement is documented. Exact institutional SmartPhrase dot-names: <b>[confirm at Epic orientation]</b>. Use only house templates; never paste patient identifiers into personal notes, messages, or the procedure log.</p>' +
      table(['Note', 'Must include'], [
        ['OBED triage note', 'Triage presentation elements; FHR category; disposition and the laborist discussion (time and name)'],
        ['L&D admission H&P', 'Admission H&P checklist, including substance use screen, syphilis result, VTE risk assessment, and NTSV checklist start when applicable'],
        ['Labor progress note (including oxytocin)', 'Clock times for examinations, ROM, and oxytocin start and rate changes; FHR category and trend; NTSV checklist items as they occur'],
        ['Delivery note', 'Delivery note checklist; G/P after delivery; QBL; laborist presence and participation'],
        ['Operative note (cesarean assist or operative vaginal delivery)', 'Operative vaginal delivery checklist where applicable; indication and criterion at the cesarean decision; attending present'],
        ['Postpartum progress note and discharge summary', 'Postpartum SOAP elements; discharge checklist, including Rh/RhIG, syphilis result, VTE plan per SYS-02, BP follow-up, and laborist discussion of discharge'],
        ['Attending attestation', 'Laborist attestation of presence and participation per CMS teaching physician rules and hospital compliance policy']
      ]) + ul([
        'If Abridge AI is used, check the draft against the checklists above; automated text does not replace timed entries (ROM, oxytocin, BP treatments, cesarean decision).',
        'Do not select billing codes; coding is completed by the laborist and hospital processes.'
      ]), '9.2A');
    h += fold('General documentation rules', ul([
      'Write notes in real time; delivery notes immediately.',
      'Record clock times for ROM, oxytocin start and changes, examinations, BP values and treatments, uterotonics, and the cesarean decision.',
      'Document the laborist\'s involvement in every disposition, admission, delivery, and procedure.',
      'Never copy forward an examination that was not repeated.',
      'Do not select billing codes; coding is completed by the laborist and hospital processes.'
    ]), '9.2');
    h += fold('VigiLanz safety event reporting', ul([
      'Enter safety events and near misses in VigiLanz the same shift.',
      'Examples: unexpected transfusion or return to the OR, shoulder dystocia, third- or fourth-degree laceration, eclampsia, maternal ICU transfer, delayed treatment of severe-range BP, medication error, communication failure.',
      'Tell the laborist that a report was filed. Event reports are factual and non-blaming; do not document "event report filed" in the medical record.',
      '<b>Disclosure</b> of an adverse event to a patient is led by the laborist with the resident present.',
      'Debrief after emergencies when the team can.'
    ]), '9.4');
    return h;
  }

  // ---------- Tab 4: High-Yield Cards ----------
  const CARD_GROUPS = [
    ['Triage presentations (OBED)', ['FD-ED-OB', 'LND-02', 'ANT-01', 'ANT-TRAUMA', 'FD-ANT-TRAUMA', 'ANT-UTI', 'ANT-04', 'FD-ANT-04', 'ANT-07', 'GYN-01', 'GYN-02'], 'Resident gives the disposition after discussion with the laborist. No digital examination for bleeding until placenta previa is excluded by ultrasound.'],
    ['Labor management', ['LND-02', 'FD-LND-02', 'LND-03', 'LND-08'], 'Active labor begins at 6 cm; arrest is not diagnosed in the latent phase. No misoprostol or other prostaglandins after cesarean or major uterine surgery.'],
    ['FHR interpretation and categories; NST', ['LND-01', 'FD-LND-01', 'ANT-09'], 'Category III, or Category II not responding: call the laborist immediately and resuscitate while moving toward delivery.'],
    ['Hypertensive disorders and severe-range BP', ['ANT-04', 'FD-ANT-04', 'ANT-11', 'FD-ANT-11'], 'Severe-range BP is SBP ≥160 or DBP ≥110. Call the laborist when the first severe-range value is obtained, and recheck within 15 minutes. The laborist orders medications.'],
    ['Postpartum hemorrhage', ['PP-01', 'FD-PP-01'], 'PPH is QBL ≥500 mL after vaginal birth or ≥1000 mL after cesarean, or abnormal vital signs. Call the laborist immediately for every PPH.'],
    ['Group B Streptococcus (GBS)', ['LND-05', 'FD-LND-05'], 'Do not delay oxytocin, amniotomy, or cesarean solely to complete 4 hours of prophylaxis.'],
    ['PROM and PPROM', ['ANT-01', 'FD-ANT-01'], 'Confirm with a sterile speculum examination; avoid digital examination unless delivering.'],
    ['Preterm labor', ['ANT-02', 'ANT-06', 'FD-ANT-02'], 'The laborist orders corticosteroids, tocolysis, magnesium for neuroprotection, and GBS prophylaxis.'],
    ['Intraamniotic infection and maternal sepsis', ['LND-04', 'FD-LND-04', 'FD-SYS-03', 'SYS-01'], 'Fever is not required for intraamniotic infection or for a positive sepsis screen.'],
    ['Decreased fetal movement', ['FD-ED-OB', 'ANT-09', 'LND-01'], 'Confirm the FHR promptly. Follow the hospital OB ED protocol for decreased fetal movement.'],
    ['Obstetric emergencies', ['LND-09', 'FD-LND-09', 'LND-06', 'FD-LND-06', 'LND-10', 'FD-LND-10', 'ANT-11', 'FD-ANT-11', 'SYS-04', 'FD-SYS-04', 'SYS-05', 'FD-SYS-05', 'SYS-01'], 'Call for help and call the laborist immediately for every emergency. First actions are on the card.'],
    ['Postpartum care', ['SYS-02', 'FD-SYS-02', 'PP-02', 'ANT-04', 'FORMULARY', 'ANT-SYPH'], 'VTE: assess every postpartum patient with the house tree on SYS-02; prophylaxis only when the tree calls for it. On the cesarean branch, a COVID-19-positive patient after cesarean continues prophylaxis for at least 10 days after discharge (cesarean only, not after vaginal birth). Symptomatic influenza after cesarean counts under the major systemic-infection item: prophylaxis until discharge (in hospital only); the ≥10-day post-discharge extension is COVID-19 only. Discharge is discussed with the laborist.'],
    ['Other cards residents should know', ['ANT-10', 'LND-07', 'ANT-CSABX', 'ANT-05', 'FD-ANT-05', 'ANT-SUDSC', 'ANT-SUD', 'ANT-STI', 'ANT-SYPH', 'ANT-UTI', 'ANT-TRAUMA', 'ANT-07', 'ANT-08', 'GYN-01', 'GYN-02', 'SYS-01'], '']
  ];
  function panelCards() {
    let h = '<p class="res-small res-intro">Tap a card to open it in OB OnCall. Use ← back or Resident Mode links to return. House cards, hospital policies and order sets govern; medications are ordered by the laborist.</p>';
    for (const [title, ids, note] of CARD_GROUPS) h += '<section class="res-box" data-search><h2>' + esc(title) + '</h2>' + (note ? '<p class="res-small">' + esc(note) + '</p>' : '') + cardChips(ids) + '</section>';
    h += '<p class="res-src">Manual 8</p>';
    return h;
  }

  // ---------- Tab 5: Shift & Handoff ----------
  const DAY = [['07:45', 'Arrive. Log in. Pull up the board and the OB OnCall app.'], ['08:00', 'NIGHT → DAY handoff in the physician workroom, aligned with the 08:00 laborist sign-out.'], ['08:30', 'Board walk with the charge RN; confirm the triage queue, active labors, and the CNM on shift.'], ['08:45', 'Postpartum rounds first (discharge candidates), then antepartum.'], ['10:30', 'Discuss discharge candidates with the laborist; resident gives discharges after that discussion.'], ['11:00–13:00', 'Triage evaluations and admissions as they arrive; labor checks.'], ['16:00', 'Afternoon check of timed items (magnesium checks, BP rechecks, pending labs, steroid dose 2 timing).'], ['18:30', 'Close out notes; update the board; list pending labs and timed items.'], ['19:30', 'Confirm the laborist is aware of every high-acuity patient before handoff.'], ['20:00', 'DAY → NIGHT handoff in the physician workroom, or handoff to the laborist if there is no night resident.']];
  const NIGHT = [['19:45', 'Arrive. Log in. Pull up the board and the OB OnCall app.'], ['20:00', 'DAY → NIGHT handoff in the physician workroom, or handoff from the laborist if there was no day resident.'], ['20:20', 'Board walk with the night charge RN; meet the night CNM; confirm anesthesia and NICU contacts.'], ['20:40', 'Check in with the in-house laborist; review every high-acuity patient and the overnight plan.'], ['00:00', 'Midnight review: timed items, pending labs, magnesium checks, BP recheck times.'], ['05:30', 'Review morning labs as they result; report abnormal values to the laborist.'], ['06:30', 'Pre-round on postpartum patients likely to go home; prepare discharge paperwork (no discharge orders without discussion with the laborist).'], ['07:15', 'Present batched items to the laborist; confirm the laborist knows every high-acuity patient.'], ['07:30', 'Finish notes; complete the written handoff list.'], ['08:00', 'NIGHT → DAY handoff in the physician workroom at the 08:00 laborist sign-out, or handoff to the laborists if there is no day resident.']];
  function panelShift() {
    let h = '<a class="res-big-btn" id="openBoardHandoff" href="' + esc(boardHandoffHref) + '">Open Unit Board Handoff</a>';
    h += box('Shift basics', ul([
      'Shifts are 12 hours: <b>DAY 08:00–20:00</b>, <b>NIGHT 20:00–08:00</b>. One resident per shift.',
      'L&D time stays within <b>24 hours per week</b> (two 12-hour shifts).',
      'A day shift is <b>never followed by a night shift</b>; back-to-back day and night shifts are not scheduled.',
      'An OBHG laborist is in house 24 hours on every rotation day, day and night.',
      'Patients of private (non-OBHG) physicians: residents may help with their care only when that physician wants resident involvement and gives permission; the private physician then supervises that care.'
    ]), '', '2.1');
    h += box('Day timeline (08:00–20:00)', table(['Time', 'Activity'], DAY, 'res-time'), '', '2.4');
    h += box('Night timeline (20:00–08:00)', table(['Time', 'Activity'], NIGHT, 'res-time'), '', '4.6');
    h += box('Physician workroom handoff', ul([
      'Handoffs take place in the <b>physician workroom</b>, face to face, in a format chosen by the team. Whatever format is used, it must cover the handoff content below.',
      '<b>20:00 DAY → NIGHT</b> and <b>08:00 NIGHT → DAY</b> (aligned with the laborist-to-laborist sign-out).',
      'When no resident is on the oncoming shift, the outgoing resident hands off directly to the in-house laborist and does not leave until the laborist has acknowledged the handoff.',
      '<b>Board walk-through order:</b> active labors, triage pending, admissions in progress, consults, antepartum concerns, postpartum concerns.',
      '<b>Pending labs and timed items</b> are stated with clock times (magnesium checks and stop time, BP rechecks, steroid dose 2, PPH labs, cultures and other pending labs, ripening redoses).',
      'State in the handoff: "The laborist is aware of ___."'
    ]) + table(['Element', 'Content'], [
      ['Illness severity', 'Stable, watcher, or unstable. "Watcher" for Category II with interventions, HDP, magnesium, TOLAC, PPROM, PPH risk.'],
      ['Patient summary', 'One-liner (age, G/P, gestational age, indication), labor status (cervix and time, ROM time, oxytocin start and rate), FHR category and trend, GBS and antibiotic timing, analgesia, key labs, events so far.'],
      ['Action list', 'Timed items with clock times: next cervical check, BP recheck, magnesium checks and stop time, steroid dose 2, PPH labs, ripening redose, oxytocin earliest start.'],
      ['Contingencies', 'If-Then items, for example: "If BP ≥160/110 again, call laborist and start ladder." State that the laborist is aware.'],
      ['Read-back', 'Receiver reads back illness severity, plan, and timed items.']
    ]), '', '3, 7.3');
    h += box('Rules for both handoffs', ul([
      '<b>One resident per shift; one handoff per shift change.</b> The outgoing resident hands off everything; nothing is split.',
      '<b>Read-back:</b> the receiving resident summarizes the plan for each high-acuity patient.',
      '<b>No handoff in the middle of an emergency.</b> If a delivery, PPH, or other emergency is under way at shift change, the outgoing resident stays until the immediate event is controlled or the laborist releases them, then hands off.',
      '<b>Open questions</b> go to the laborist, not to the next shift.'
    ]), '', '3.3');
    return h;
  }

  // ---------- tabs, search, nav ----------
  let current = 'call';
  function showTab(t, push) {
    if (TABS.indexOf(t) < 0) t = 'call';
    current = t;
    for (const k of TABS) {
      $('panel-' + k).hidden = k !== t;
      $('tab-' + k).setAttribute('aria-selected', k === t ? 'true' : 'false');
    }
    if (push && location.hash !== '#' + t) { try { history.replaceState(null, '', location.pathname + location.search + '#' + t); } catch (e) {} }
    applySearch();
  }
  function applySearch() {
    const q = $('resSearch').value.trim().toLowerCase();
    $('resSearchClear').hidden = !q;
    const terms = q.split(/\s+/).filter(Boolean);
    let total = 0; const per = {};
    for (const k of TABS) {
      let n = 0;
      $('panel-' + k).querySelectorAll('[data-search]').forEach(el => {
        const txt = el.textContent.toLowerCase();
        const hit = !terms.length || terms.every(w => txt.indexOf(w) >= 0);
        el.classList.toggle('res-nomatch', !hit);
        if (hit && terms.length) n++;
      });
      per[k] = n; total += n;
      const tab = $('tab-' + k);
      let b = tab.querySelector('.res-tab-n');
      if (terms.length && n) { if (!b) { b = document.createElement('span'); b.className = 'res-tab-n'; tab.appendChild(b); } b.textContent = n; }
      else if (b) b.remove();
      tab.classList.toggle('res-tab-hit', !!(terms.length && n));
    }
    const st = $('resSearchStatus');
    if (!terms.length) { st.hidden = true; st.textContent = ''; return; }
    st.hidden = false;
    st.textContent = total ? total + ' match' + (total === 1 ? '' : 'es') + ' across tabs' + (per[current] ? '' : ' (none in this tab; check the tabs with a count)') : 'No matches. Try another word.';
    // While searching, open matching folds so the hit is visible.
    if (terms.length) $('panel-' + current).querySelectorAll('details.res-fold').forEach(d => { d.open = !d.classList.contains('res-nomatch'); });
  }
  function init() {
    $('panel-call').innerHTML = panelCall();
    $('panel-super').innerHTML = panelSuper();
    $('panel-notes').innerHTML = panelNotes();
    $('panel-cards').innerHTML = panelCards();
    $('panel-shift').innerHTML = panelShift();
    $('res-board').setAttribute('href', 'board.html' + unitQ);
    $('res-start').setAttribute('href', 'index.html' + unitQ);
    $('res-app').setAttribute('href', 'index.html' + unitQ + '#clinician');
    $('resTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab, true); });
    $('panel-super').addEventListener('click', e => { const b = e.target.closest('[data-pgy]'); if (b) { pgy = b.dataset.pgy; updateSuper(); applySearch(); } });
    $('signoffChk').addEventListener('change', e => { signedOff = e.target.checked; updateSuper(); applySearch(); });
    updateSuper();
    $('resSearch').addEventListener('input', applySearch);
    $('resSearchClear').addEventListener('click', () => { $('resSearch').value = ''; applySearch(); $('resSearch').focus(); });
    window.addEventListener('hashchange', () => showTab(location.hash.replace(/^#/, ''), false));
    showTab(location.hash.replace(/^#/, '') || 'call', false);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  self.OBResident = { CARD_GROUPS, PHONES, cardIds: () => [...new Set([].concat(...CARD_GROUPS.map(g => g[1]), ...CALL_NOW.map(r => r[1])))] };
})();
