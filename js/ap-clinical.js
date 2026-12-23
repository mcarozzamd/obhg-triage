/* Clean clinical Assessment & Plan (test build, 23 Dec 2026). On-device, rule-based, no AI, nothing stored.
 * Builds paste-ready A&P text from curated per-condition phrase sets chosen by the triage engine's facts.
 * The copied text never contains card codes, triage-ranking wording, card section labels, teaching text, codes or footers.
 * The matched guideline card stays available on screen as a collapsed reference only.
 * PROVISIONAL clinical wording: awaiting clinical review. Decision support only; the clinician verifies every line. */
(function (root) {
  'use strict';
  const PG = root.PrivacyGuard || null;

  // ---------- helpers ----------
  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  function scrub(s) { s = clean(s); if (PG && s) { try { s = PG.scrub(s).text; } catch (_) {} } return s; }
  function gpText(fl, f) {
    const raw = clean(fl.gp);
    let m = raw.match(/^(\d{1,2})\s*\/\s*(\d{1,2})/); if (m) return 'G' + m[1] + 'P' + m[2];
    m = raw.match(/G\s*(\d{1,2})\s*P\s*(\d{1,2})/i); if (m) return 'G' + m[1] + 'P' + m[2];
    if (raw) return raw;
    if (f.G != null) return 'G' + f.G + 'P' + (f.P == null ? 0 : f.P);
    return '';
  }
  function gaWeeks(fl, f) {
    if (f && f.gaWeeks != null) return f.gaWeeks;
    const m = clean(fl.ga).match(/^(\d{1,2})/); return m ? +m[1] : null;
  }
  function gaText(fl, f) {
    const g = clean(fl.ga).replace(/\s/g, '');
    if (g) { const m = g.match(/^(\d{1,2})(?:[wW]?(?:\+|\.|w)?(\d))?/); if (m) return m[1] + 'w' + (m[2] != null && m[2] !== '' ? m[2] : (f && f.gaDays) || 0) + 'd'; return g; }
    if (f && f.gaWeeks != null) return f.gaWeeks + 'w' + (f.gaDays || 0) + 'd';
    return '';
  }
  // Remove leading initials/demographics from free text so they are not repeated after the demographics line.
  // Leading 2-3 letter uppercase initials ("AA 30 yo ...", "BB postpartum day 1 ...") when the initials field was not passed.
  const LEAD_INITIALS = /^([A-Z]{2,3})[\s,.:;-]+(?=\d{1,3}\s*(?:yo|y\/o|y\.o\.|yrs?|years?[- ]old|yof)\b|G\s*\d|\d{1,2}\s*\/\s*\d{1,2}\b|(?:postpartum|post[- ]partum|PPD|s\/p)\b)/;
  const NOT_INITIALS = /^(?:PEC|FHT|SVE|BP|HR|PP|PPD|POD|GA|DM|IUFD|IUGR|PROM|SROM|PPROM|PTL|SVD|GBS|UTI|PIH|GHTN|CHTN|IOL|CS|PPH|IUP|EDD|EGA|NST|BPP|FHR|DKA|VTE|DVT|PE|VBAC|TOLAC|EBL|QBL|ROM|AFI|EFW|BMI|HIV|HSV|Rh|IV|IM|PO|SQ|SC|OB|OR|US|CT|FH|FM|PT|OT|UA|UC|CXR|EKG|ECG|MRI|CBC|AST|ALT|LDH|BPP|AFI|MVP|IUFD|IUGR|SAB|TAB|EPL|PUL|GTD|PID|TOA|AUB|IUD|BTL|D&C|DC|HX|PMH|ROS|NKDA|GDM|T1DM|T2DM|A1|A2|HELLP|SOB|CP|HA|N|V|FHR|CTX|AROM|VBAC|LGA|SGA|EFW|BTL|TL|POC|RPOC|MVA|MVC|IPV|SUD|OUD|MOUD|MAT|STI|STD|BV|TVUS|TAUS|MMR|TDAP|RHIG|RhoGAM|COVID|FLU)$/;
  function stripDemo(text, initials) {
    let h = clean(text);
    for (let i = 0; i < 4; i++) {
      const before = h;
      const li = LEAD_INITIALS.exec(h); if (li && !NOT_INITIALS.test(li[1])) h = h.slice(li[0].length);
      if (initials && new RegExp('^' + initials.replace(/[^A-Za-z0-9]/g, '') + '\\b[\\s,.:;-]*', 'i').test(h)) h = h.replace(new RegExp('^' + initials.replace(/[^A-Za-z0-9]/g, '') + '\\b[\\s,.:;-]*', 'i'), '');
      h = h.replace(/^\d{1,3}\s*(?:yo|y\/o|y\.o\.|yrs?|years?[- ]old|yof)\b[\s,]*/i, '')
        .replace(/^(?:G|gravida)\s*\d{1,2}(?:\s*P\s*\d{1,2}(?:\d{2,4})?)?\b[\s,]*/i, '')
        .replace(/^\d{1,2}\s*\/\s*\d{1,2}\b[\s,]*/, '')
        .replace(/^(?:at\s+)?\d{1,2}\s*(?:w|wk|wks|weeks?)(?:\s*[+.]?\s*\d\s*(?:d|days?)?)?\b(?:\s*(?:gestation|GA|IUP)\b(?!al))?[\s,]*/i, '')
        .replace(/^(?:with|w\/|c\/o|who is|presents? with|presenting with)\s+/i, '');
      if (h === before) break;
    }
    return h.replace(/^[\s,;:-]+/, '').trim();
  }
  function stripPP(h, f) {
    if (!f.postpartum) return h;
    return h.replace(/^(?:\d+\s*(?:h|hr|hrs|hours?|d|days?|w|wk|weeks?)\s+)?(?:postpartum|post[- ]partum|s\/p|status post)\b[\s,]*/i, '')
      .replace(/^(?:PPD|PP day|postpartum day|post-partum day)\s*#?\s*\d{1,2}\b[\s,]*/i, '').replace(/^(?:with|w\/)\s+/i, '').trim();
  }
  // "postpartum (day 1) with day 1 BP ..." -> drop the day repeated in the HPI when the demographics already show it.
  function dedupePPDay(h, f) {
    if (!f.postpartum || !f.ppText) return h;
    const m = clean(f.ppText).match(/^(?:day\s*)?(\d{1,2})\s*([a-z]*)$/i); if (!m) return h;
    const n = m[1], u = (m[2] || 'day').toLowerCase();
    const unit = u[0] === 'h' ? '(?:h|hrs?|hours?)' : u[0] === 'w' ? '(?:w|wks?|weeks?)' : '(?:d|days?)';
    const sp = '\\s*';
    const dayWord = u[0] === 'd' ? '(?:(?:PPD|POD|PP day|postpartum day)' + sp + '#?' + sp + n + '|day' + sp + n + '|' + n + sp + unit + ')' : '(?:' + n + sp + unit + '|day' + sp + n + ')';
    return h.replace(new RegExp('^(?:' + dayWord + ')\\b[\\s,]*', 'i'), '').replace(/^(?:with|w\/)\s+/i, '').trim();
  }

  // ---------- severity / text helpers (Doc clinical pass, 23 Dec 2026) ----------
  const NEG_BEFORE = /\b(?:no|not|without|denies|denied|deny|negative for|ruled out|r\/o|absent|resolved|neg)\b(?:\s+(?:any|evidence|of|signs?|for|longer|prior|current|the|a|an|new))*\s*$/i;
  // Negation placed after the phrase: "severe features ruled out", "HELLP excluded", "was unlikely", "not present", "cleared".
  const POST_NEG = /^\s*[:\-]?\s*(?:(?:is|are|was|were|been|being|has been|have been|had been)\s+)?(?:no|none|negative|neg|absent|resolved|denied|denies|ruled out|excluded|unlikely|not present|not seen|cleared)\b/i;
  // True if re matches somewhere in text and that match is not preceded by a negation in the same clause.
  function stated(text, re) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); let m;
    while ((m = g.exec(text))) {
      const pre = text.slice(Math.max(0, m.index - 45), m.index).replace(/^.*[.;,]\s*/, '');
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 25);
      if (!NEG_BEFORE.test(pre) && !POST_NEG.test(after)) return true;
      if (m[0].length === 0) g.lastIndex++;
    }
    return false;
  }
  function labSevere(text) {
    let m;
    const plt = /\b(?:platelets?|plt|plts)\b\s*(?:count\s*)?(?:of\s+|[:=]\s*)?(\d[\d,.]*)\s*(k|thousand)?/gi;
    while ((m = plt.exec(text))) { let v = parseFloat(m[1].replace(/,/g, '')); if (m[2] || v < 1000) v = v * 1000; if (v > 0 && v < 100000) return true; }
    const cr = /\b(?:creatinine|creat|cr)\b\s*(?:of\s+|[:=]\s*)?(\d+(?:\.\d+)?)/gi;
    while ((m = cr.exec(text))) { const v = parseFloat(m[1]); if (v > 1.1 && v < 20) return true; }
    const lft = /\b(ast|alt|sgot|sgpt)\b\s*(?:\/\s*(?:ast|alt)\s*)?(?:of\s+|[:=]\s*)?(\d{2,4})\b/gi;
    while ((m = lft.exec(text))) { if (parseFloat(m[2]) >= 80) return true; } // ≥2× ULN (~40 U/L)
    if (stated(text, /\b(?:ast|alt|transaminases|liver enzymes|lfts)\b[^.;]{0,30}\b(?:2|two|twice)\s*(?:x|times|fold)\b/i)) return true;
    return false;
  }
  // Severe features stated in the text even when the engine flags (severeBP / severeFeatures) are not set.
  function severeFromText(text) {
    text = String(text || '');
    if (stated(text, /\bsevere[- ]features?\b|\bsevere[- ]pre-?eclampsia\b|\bsevere[- ]range\b|\bhellp\b|\beclampsia\b|\bvisual (?:changes|disturbances?|symptoms)\b|\bscotomata\b|\b(?:ruq|right upper quadrant|epigastric)\s+(?:pain|tenderness)\b|\bpulmonary edema\b/i)) return true;
    return labSevere(text);
  }
  // The engine sets severeFeatures from keyword hits that ignore negation ("no visual changes", "not HELLP").
  // Trust the engine flag only if at least one severe-feature mention in the text is not negated.
  const SF_MENTION = /\bhellp\b|\bvisual(?: (?:changes|disturbances?|symptoms))?\b|\bheadaches?\b|\b(?:ruq|right upper quadrant|epigastric)\b|\bseizures?\b|\beclampsia\b|\bpulmonary edema\b|\bsevere[- ]features?\b|\bsevere[- ]pre-?eclampsia\b/gi;
  function engineSevere(c) {
    if (c.f.severeBP) return true;
    if (!c.f.severeFeatures) return false;
    const text = String(c.text || ''); let m, mentions = 0, positive = 0;
    SF_MENTION.lastIndex = 0;
    while ((m = SF_MENTION.exec(text))) {
      if (/eclampsia/i.test(m[0]) && /pre-?$/i.test(text.slice(Math.max(0, m.index - 4), m.index))) continue;
      mentions++;
      const pre = text.slice(Math.max(0, m.index - 45), m.index).replace(/^.*[.;,]\s*/, '');
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 25);
      if (!NEG_BEFORE.test(pre) && !POST_NEG.test(after)) positive++;
    }
    return mentions === 0 || positive > 0;
  }
  const isSevere = c => !!(c.f.severeBP || engineSevere(c)) || severeFromText(c.text);
  const isHELLP = c => stated(c.text, /\bhellp\b/i);
  const isChronic = c => /\b(chronic|chtn)\b/i.test(c.text);
  const isSuperimposed = c => stated(c.text, /\bsuperimposed\b/i);
  const noMeds = c => /\b(?:not on|no|without|off)\s+(?:bp\s+|blood pressure\s+|anti-?hypertensive\s+)?(?:meds|medications?|antihypertensives?)\b|\bunmedicated\b/i.test(c.text);
  const onMeds = c => stated(c.text, /\b(?:labetalol|nifedipine|hydralazine|amlodipine|methyldopa|aldomet|procardia|norvasc|antihypertensives?|medicated|on (?:bp |blood pressure )?med(?:ication)?s?)\b/i);

  function demoLine(ctx) {
    const { fl, f } = ctx; const parts = [];
    const age = clean(fl.age) || (f.age != null ? String(f.age) : '');
    if (age) parts.push(age + ' yo');
    const gp = gpText(fl, f); if (gp) parts.push(gp);
    const ga = gaText(fl, f);
    if (f.postpartum && !parts.length) parts.push('Postpartum');
    else if (f.postpartum) parts.push('postpartum' + (f.ppText ? ' (' + clean(f.ppText) + ')' : ''));
    else if (ga) parts.push('at ' + ga);
    return parts.join(' ');
  }

  // CSM local postpartum VTE rules (Doc clinical pass).
  const POSTPARTUM_VTE = [
    'Start enoxaparin no sooner than 12 h after neuraxial anesthesia, or 4 h after epidural catheter removal, whichever is later.',
    'After cesarean with COVID-19, pharmacologic prophylaxis (LMWH/UFH) for at least 10 days after discharge; after cesarean with symptomatic influenza, in-hospital prophylaxis only, until discharge.',
    'Neither COVID-19 nor influenza extended prophylaxis applies after vaginal delivery.'
  ];

  // ---------- curated phrase sets ----------
  // Each entry: dx (assessment statement or fn), plan (array or fn), when (optional fn to pick a variant).
  const P = {};
  const set = (ids, entry) => { for (const id of ids) P[id] = entry; };

  set(['ANT-04', 'FD-ANT-04'], {
    dx: c => {
      const chronic = isChronic(c);
      const severe = isSevere(c);
      if (c.f.postpartum) {
        if (severe || c.f.htn || /\bpre-?eclampsia\b|\bhellp\b/i.test(c.text)) return (isHELLP(c) ? 'Postpartum HELLP syndrome' : /\bpre-?eclampsia\b/i.test(c.text) ? 'Postpartum preeclampsia' : 'Postpartum hypertension') + (severe ? (c.f.severeBP ? ' with severe-range BP.' : ' with severe features.') : '.');
        return 'Postpartum blood pressure evaluation.';
      }
      if (chronic) return severe ? 'Chronic hypertension with superimposed preeclampsia with severe features.' : isSuperimposed(c) ? 'Chronic hypertension with superimposed preeclampsia without severe features.' : 'Chronic hypertension in pregnancy; evaluate for superimposed preeclampsia.';
      if (severe) return isHELLP(c) ? 'HELLP syndrome (preeclampsia with severe features).' : 'Preeclampsia with severe features.';
      if (c.w != null && c.w < 20) return 'Hypertension in pregnancy before 20 weeks; evaluate for chronic hypertension.';
      return 'Hypertensive disorder of pregnancy (gestational hypertension vs preeclampsia without severe features).';
    },
    plan: c => {
      const severe = isSevere(c);
      const hellp = isHELLP(c);
      const chronic = isChronic(c);
      const L = [];
      if (c.f.bpReadings) L.push('BP ' + c.f.bpReadings.join(', ') + (severe && c.f.severeBP ? ' (severe range).' : '.'));
      if (c.f.postpartum) {
        if (severe) {
          if (c.f.severeBP) L.push('Confirm severe-range BP on a recheck within 15 min; treat within 30–60 min of confirmation (labetalol, hydralazine, or IR nifedipine).');
          else L.push('Treat any severe-range BP (≥160/110) within 30–60 min of confirmation (labetalol, hydralazine, or IR nifedipine); recheck BP and trend labs.');
          L.push('Magnesium sulfate for seizure prophylaxis for postpartum preeclampsia with severe features or eclampsia; do not delay.');
        }
        else L.push('Repeat BP; start or titrate oral antihypertensive if BP remains ≥140/90.');
        L.push('Assess for headache, visual changes, RUQ/epigastric pain, and edema.', 'CBC with platelets, creatinine, AST/ALT.', 'BP follow-up within 72 hours of discharge if severe hypertension or severe features; otherwise 7–10 days.');
        return L;
      }
      if (severe) {
        if (c.f.severeBP) L.push('Confirm severe-range BP on a recheck within 15 min; treat within 30–60 min of confirmation (IV labetalol, IV hydralazine, or oral IR nifedipine).');
        else L.push('Treat any severe-range BP (≥160/110) within 30–60 min of confirmation (IV labetalol, IV hydralazine, or oral IR nifedipine).');
        L.push('Start magnesium sulfate for seizure prophylaxis' + (c.f.severeBP ? ' with the first antihypertensive.' : '; do not delay.'));
      } else L.push('Repeat BP; trend BP during observation.');
      L.push('Severe-feature labs: CBC with platelets, creatinine, AST/ALT; urine protein/creatinine.');
      L.push('Assess for headache, visual changes, RUQ/epigastric pain, and dyspnea.');
      L.push(c.w != null && c.w >= 23 ? 'Fetal monitoring (NST/continuous monitoring as appropriate); growth assessment if not recent.' : 'Fetal assessment as appropriate for gestational age.');
      if (hellp && c.w != null && c.w < 34) {
        L.push('HELLP: deliver after maternal stabilization (BP control, magnesium, correct coagulopathy); expectant management only if specifically chosen with MFM consultation' + (c.w >= 23 ? '; antenatal corticosteroids if delivery is anticipated within 7 days' : '') + (c.w <= 32 ? '; magnesium for fetal neuroprotection if delivery is anticipated' : '') + '.');
      } else if (severe) {
        if (c.w != null && c.w >= 34) L.push('Plan delivery now that mother is stabilized.');
        else if (c.w != null) L.push('If stable, expectant management to 34w0d with maternal and fetal surveillance' + (c.w < 34 && c.w >= 23 ? '; antenatal corticosteroids if delivery is anticipated within 7 days' : '') + (c.w <= 32 ? '; magnesium for fetal neuroprotection if delivery is anticipated' : '') + '. Deliver sooner for eclampsia, pulmonary edema, DIC, nonreassuring tracing, abruption, uncontrolled BP, or worsening HELLP.');
        else L.push('Delivery timing by gestational age and maternal/fetal stability: 34w0d if stable with severe features; sooner for deterioration.');
      } else if (chronic && !isSuperimposed(c)) {
        L.push(onMeds(c) ? 'Chronic hypertension on antihypertensive medication: plan delivery at 37w0d–39w6d.'
          : noMeds(c) ? 'Chronic hypertension, controlled without medication: plan delivery at 38w0d–39w6d.'
          : 'Chronic hypertension: plan delivery at 37w0d–39w6d if on antihypertensive medication, or 38w0d–39w6d if controlled without medication.');
        L.push('Deliver earlier if superimposed preeclampsia with severe features or another maternal/fetal indication develops.');
        if (!noMeds(c)) L.push(onMeds(c) ? 'Continue or titrate antihypertensive medication to keep BP <140/90.' : 'If on antihypertensive medication, continue or titrate to keep BP <140/90.');
      } else if (chronic && isSuperimposed(c)) {
        L.push('Superimposed preeclampsia without severe features: plan delivery at 37w0d or now if already ≥37w.');
        L.push('Continue or titrate antihypertensive medication to keep BP <140/90.');
      } else {
        if (c.w != null && c.w >= 37) L.push('Plan delivery at 37w0d or now if already ≥37w.');
        else L.push('Expectant management with outpatient BP monitoring, labs, and antenatal surveillance; deliver at 37w0d if no severe features develop.');
      }
      return L;
    }
  });

  set(['ANT-11', 'FD-ANT-11'], {
    dx: c => c.f.postpartum ? 'Postpartum eclampsia.' : 'Eclampsia.',
    plan: c => {
      const L = ['Airway, breathing, left lateral positioning, oxygen; protect from injury.', 'Magnesium sulfate load and maintenance per protocol; treat recurrent seizure with additional magnesium.', 'Treat severe-range BP within 30–60 min of confirmation.'];
      if (c.f.postpartum) {
        L.push('Continue magnesium sulfate for 24 h after delivery or after the last seizure, whichever is later.');
        L.push('Neuroimaging if onset >48–72 h postpartum, focal neurologic deficits, or seizures while on magnesium.');
      } else {
        L.push('Continuous fetal monitoring; stabilize the mother before delivery.', 'Plan delivery once the mother is stabilized; mode by obstetric factors.');
        L.push('Continue magnesium sulfate for 24 h after delivery or after the last seizure, whichever is later.');
      }
      L.push('Monitor for magnesium toxicity; calcium gluconate available.');
      return L;
    }
  });

  set(['ANT-01', 'FD-ANT-01'], {
    dx: c => {
      if (c.w != null && c.w < 37) return 'Preterm prelabor rupture of membranes (PPROM).';
      if (c.w != null) return 'Term prelabor rupture of membranes.';
      return /\bpprom\b|preterm (?:prelabor |premature )?rupture/i.test(c.text) ? 'Preterm prelabor rupture of membranes (PPROM); gestational age not stated.' : 'Prelabor rupture of membranes; gestational age not stated.';
    },
    plan: c => {
      const L = ['Confirm rupture with sterile speculum exam (pooling, ferning, nitrazine); avoid digital exams unless in labor or delivery is planned.', 'Assess for intraamniotic infection, abruption, and cord prolapse; fetal monitoring.'];
      const LATENCY = 'Latency antibiotics (house regimen): ampicillin 2 g IV q6h × 48 h, then amoxicillin × 5 d, plus azithromycin 1 g PO × 1; no amoxicillin-clavulanate; stop at 7 days.';
      if (c.w == null) {
        // M4: never default to term induction when gestational age is unknown.
        L.push('Confirm gestational age before choosing latency antibiotics, corticosteroids, or induction.');
        L.push('GBS prophylaxis as indicated.');
      } else if (c.w < 23) {
        L.push('Periviable PPROM: MFM and neonatology counseling on prognosis and options (expectant management vs delivery).');
        L.push('Interventions from 23w0d (corticosteroids, latency antibiotics, magnesium, monitoring, cesarean for fetal indication) are tied to the agreed neonatal resuscitation plan.');
        L.push('Watch for intraamniotic infection, abruption, and labor.');
      } else if (c.w < 34) {
        L.push('Admit for expectant management if stable.');
        L.push(LATENCY);
        L.push('Antenatal corticosteroids.');
        if (c.w <= 32) L.push('Magnesium sulfate for fetal neuroprotection if delivery is anticipated.');
        L.push('GBS prophylaxis in labor if indicated.');
        L.push('Deliver for intraamniotic infection, nonreassuring fetal status, abruption, or labor, or at 34w0d.');
      } else if (c.w < 37) {
        L.push('Late preterm: discuss expectant management vs delivery with the patient (shared decision).');
        L.push('Antenatal corticosteroids if no prior course and birth is expected within 24 h to 7 days.');
        L.push('GBS prophylaxis as indicated.');
      } else {
        L.push('Recommend induction of labor; brief expectant management (12–24 h) may be offered if she prefers and there is no contraindication.');
        L.push('GBS prophylaxis as indicated; if GBS positive, start antibiotics and induce now.');
      }
      return L;
    }
  });

  set(['ANT-02', 'FD-ANT-02'], {
    dx: 'Preterm labor.',
    plan: c => {
      const L = ['Confirm preterm labor: contractions with cervical change; cervical exam or transvaginal cervical length; fetal fibronectin if appropriate.', 'Assess for rupture of membranes, infection, and abruption; fetal monitoring.'];
      if (c.w != null && c.w < 34) {
        L.push('Antenatal corticosteroids if delivery is anticipated within 7 days.');
        L.push('Tocolysis for up to 48 h to allow corticosteroids, unless contraindicated (intraamniotic infection, abruption, severe preeclampsia, or nonreassuring fetal tracing).');
        if (c.w <= 32) L.push('Magnesium sulfate for fetal neuroprotection if delivery is anticipated.');
        L.push('GBS prophylaxis if delivery is likely.');
      } else if (c.w != null && c.w < 37) L.push('Late preterm: antenatal corticosteroids if eligible; GBS prophylaxis as indicated; generally no tocolysis.');
      else L.push('Manage labor expectantly by gestational age.');
      return L;
    }
  });

  set(['ANT-03'], {
    dx: 'Cervical insufficiency / short cervix evaluation.',
    plan: ['Review history of prior spontaneous preterm birth or cervical insufficiency and current cervical length.', 'Offer cerclage or vaginal progesterone when criteria are met; exam-indicated cerclage if dilated without infection.', 'Counsel on risks, benefits, and alternatives.']
  });

  set(['LND-03'], {
    dx: c => 'Term pregnancy' + (c.w != null ? ' at ' + gaText(c.fl, c.f) : '') + ' for induction of labor.',
    plan: ['Confirm indication and gestational age; review Bishop score and fetal status.', 'Cervical ripening if unfavorable: cervical balloon or misoprostol (no misoprostol with a prior uterine scar), or oxytocin if favorable.', 'Start oxytocin no sooner than 4 h after the last misoprostol dose.', 'Continuous fetal monitoring during ripening and induction.', 'Failed induction: diagnose only after cervical ripening (if needed), rupture of membranes, and about 24 h of oxytocin with the cervix unchanged and <6 cm (still in latent phase), unless maternal or fetal status requires delivery.']
  });

  set(['LND-02', 'FD-LND-02'], {
    dx: 'Labor management / labor arrest evaluation.',
    plan: ['Assess cervical change, contraction adequacy, fetal position and station, and fetal status.', 'Active phase arrest: ≥6 cm with ruptured membranes and no change after ≥4 h of adequate contractions (or ≥6 h of inadequate contractions with oxytocin).', 'Augment with oxytocin and amniotomy when appropriate.', 'Cesarean for arrest after adequate trial.']
  });

  set(['LND-01', 'FD-LND-01'], {
    dx: 'Fetal heart rate abnormality in labor.',
    plan: ['Intrauterine resuscitation: reposition, IV fluid bolus, stop oxytocin, oxygen if hypoxic, treat hypotension or tachysystole.', 'Assess for cord prolapse, abruption, and uterine rupture.', 'Category III: prepare for prompt delivery if not quickly corrected.', 'Category II: continue resuscitation with a clock and reassess.']
  });

  set(['LND-04', 'FD-LND-04'], {
    dx: 'Intraamniotic infection (chorioamnionitis).',
    plan: ['Start intrapartum antibiotics (ampicillin plus gentamicin); add anaerobic coverage if cesarean.', 'Give an antipyretic (acetaminophen) together with antibiotics for fever.', 'Proceed toward delivery; vaginal delivery if progressing.', 'Notify the neonatal team.']
  });

  set(['LND-05', 'FD-LND-05'], {
    dx: 'Group B Streptococcus prophylaxis.',
    plan: ['Give intrapartum GBS prophylaxis when indicated (GBS positive, prior infant with GBS disease, GBS bacteriuria this pregnancy, or unknown status with risk factors).', 'Penicillin G first line; cefazolin for low-risk penicillin allergy. High-risk penicillin allergy (anaphylaxis, angioedema, respiratory distress, urticaria): clindamycin if the isolate is susceptible; vancomycin if resistant or susceptibility unknown.', 'Do not delay delivery to complete antibiotic dosing.']
  });

  set(['ANT-CSABX'], {
    dx: 'Cesarean antibiotic prophylaxis.',
    plan: ['Cefazolin within 60 min before incision (2 g if ≥80 kg).', 'Add azithromycin for unscheduled cesarean (labor or ruptured membranes).', 'Redose cefazolin if surgery lasts >4 h from the preoperative dose or blood loss exceeds 1,500 mL.', 'Penicillin/cephalosporin allergy with high risk: clindamycin plus aminoglycoside.']
  });

  set(['LND-06', 'FD-LND-06'], {
    dx: 'Shoulder dystocia.',
    plan: ['Call for help; note time of head delivery.', 'McRoberts maneuver and suprapubic pressure first; then posterior arm or rotational maneuvers; no fundal pressure.', 'Neonatal team present; assess newborn.', 'Document maneuvers in order, head-to-body interval, and neonatal status.']
  });

  set(['LND-07'], {
    dx: 'Operative vaginal delivery.',
    plan: ['Confirm prerequisites: full dilation, ruptured membranes, engaged head, known position, empty bladder, adequate anesthesia.', 'Neonatal team notified.', 'Document instrument, pulls, pop-offs, application time, and outcome.', 'Inspect for lacerations; single-dose antibiotics if 3rd- or 4th-degree laceration.']
  });

  set(['LND-08'], {
    dx: 'Trial of labor after cesarean (TOLAC).',
    plan: ['Review prior uterine incision and counseling.', 'Continuous fetal monitoring; no misoprostol.', 'Team and OR ready for emergency cesarean.', 'Watch for signs of uterine rupture.']
  });

  set(['LND-09', 'FD-LND-09'], {
    dx: 'Umbilical cord prolapse.',
    plan: ['Keep the presenting part elevated off the cord; do not replace the cord.', 'Stop oxytocin; reposition (knee-chest or Trendelenburg).', 'Emergency cesarean unless vaginal delivery is imminent.', 'Neonatal team present; cord gases.']
  });

  set(['LND-10', 'FD-LND-10'], {
    dx: 'Uterine rupture.',
    plan: ['Emergency cesarean.', 'Maternal resuscitation; activate massive transfusion if needed.', 'Repair or hysterectomy depending on stability and extent.', 'Neonatal resuscitation team present.']
  });

  const isDKA = c => stated(c.text, /\bdka\b|\b(?:diabetic )?ketoacidosis\b/i);
  set(['ANT-05', 'FD-ANT-05'], {
    dx: c => isDKA(c) ? 'Diabetic ketoacidosis (DKA) in pregnancy.' : c.f.labor ? 'Diabetes in labor.' : 'Diabetes in pregnancy.',
    plan: c => isDKA(c) ? ['IV fluids: isotonic saline; add dextrose when glucose falls to about 200 mg/dL.', 'IV insulin infusion per DKA protocol; continue until anion gap closes.', 'Check and replete potassium; hold insulin if K+ is low until repleted.', 'Frequent labs: glucose, electrolytes, anion gap, and ketones (blood beta-hydroxybutyrate).', 'Identify and treat the precipitant (infection, steroids, beta-agonist tocolysis, missed insulin, hyperemesis).', c.w != null && c.w < 23 ? 'Fetal assessment as appropriate for gestational age.' : 'Continuous fetal monitoring if viable; treat DKA first, since the tracing usually improves as the mother is corrected.', 'ICU or higher level of care as needed; MFM involvement.'] : c.f.labor ? ['Hourly glucose checks on insulin infusion; follow insulin protocol.', 'Keep glucose in target; treat glucose <70.', 'Continue basal insulin in type 1 diabetes.', 'Fetal monitoring.'] : ['Review glycemic control and medications.', 'Fetal surveillance per indication.', 'Delivery timing by diabetes type and control.', 'Glucose management plan for labor.']
  });

  set(['ANT-06'], {
    dx: 'Antenatal corticosteroid candidacy.',
    plan: ['Give antenatal corticosteroids if 24w0d–33w6d and delivery is anticipated within 7 days.', 'Late preterm (34w0d–36w6d): singleton, no prior course, delivery anticipated within 7 days, after counseling.', 'Do not delay indicated delivery for steroids.']
  });

  set(['ANT-07', 'FD-ANT-07'], {
    dx: 'Placenta accreta spectrum.',
    plan: ['Placenta previa with prior cesarean: suspect accreta spectrum; review imaging.', 'Planned delivery at a center with accreta expertise, typically 34w0d–35w6d.', 'Multidisciplinary team, blood products available.', 'Do not forcibly remove the placenta if accreta is found unexpectedly.']
  });

  set(['ANT-08', 'FD-ANT-08'], {
    dx: 'Nausea and vomiting of pregnancy / hyperemesis gravidarum.',
    plan: ['Assess hydration, weight change, and ketones; check electrolytes, TSH if indicated.', 'IV fluids with thiamine before dextrose if prolonged vomiting.', 'Antiemetics stepwise: pyridoxine ± doxylamine first, then escalate.', 'Advance diet as tolerated.']
  });

  set(['ANT-09'], {
    dx: 'Antepartum fetal surveillance.',
    plan: ['Match surveillance to indication and gestational age.', 'Twice-weekly testing is typical when indicated.', 'Reassess for new symptoms regardless of a recent reactive test.']
  });

  set(['ANT-10'], {
    dx: 'Pregnancy requiring delivery timing for a maternal or fetal indication.',
    plan: ['Confirm indication and gestational age.', 'Delivery timing per indication; do not delay an indicated delivery for lung-maturity testing.', 'Antenatal corticosteroids if eligible and delivery anticipated within 7 days, without delaying indicated delivery.', 'Fetal surveillance until delivery.']
  });

  set(['ANT-TRAUMA', 'FD-ANT-TRAUMA'], {
    dx: 'Trauma in pregnancy.',
    plan: ['Primary survey: maternal stabilization first; left uterine displacement.', 'Fetal monitoring for at least 4 h if ≥ viability; longer if contractions, bleeding, or abnormal tracing.', 'Kleihauer-Betke or equivalent if Rh negative; Rh immune globulin as indicated.', 'Assess for abruption and rupture of membranes.']
  });

  set(['ANT-STI', 'FD-ANT-STI'], {
    dx: 'Sexually transmitted infection in pregnancy.',
    plan: ['Confirm testing and results.', 'Treat per infection and pregnancy-safe regimen; treat partners as indicated.', 'Notify pediatrics at delivery when relevant (syphilis, HSV, HIV).']
  });

  set(['ANT-SYPH'], {
    dx: 'Syphilis screening / infection at delivery.',
    plan: ['Review syphilis serology on this admission.', 'Treat untreated or inadequately treated infection with benzathine penicillin; desensitize if allergic.', 'No discharge before maternal result is reviewed; notify pediatrics.']
  });

  set(['ANT-UTI', 'FD-ANT-UTI'], {
    dx: c => /pyelo/i.test(c.text) ? 'Pyelonephritis in pregnancy.' : 'Urinary tract infection in pregnancy.',
    plan: c => /pyelo/i.test(c.text) ? ['Admit; IV antibiotics and fluids.', 'Urine culture; adjust antibiotics to sensitivities.', 'Monitor for sepsis and preterm labor; fetal monitoring if viable.', 'Suppressive antibiotics after pyelonephritis for the rest of pregnancy.'] : ['Urine culture.', 'Pregnancy-safe antibiotics, adjusted to sensitivities.', 'Test of cure as indicated.']
  });

  set(['ANT-SUD', 'FD-ANT-SUD'], {
    dx: 'Substance use in pregnancy.',
    plan: ['Screen with validated tool; nonjudgmental counseling.', 'Stimulant toxicity: benzodiazepines first line; avoid beta-blockers.', 'Opioid use disorder: continue MOUD; do not withdraw acutely.', 'Link to treatment and support services; notify pediatrics/social work as appropriate.']
  });

  set(['ANT-SUDSC'], {
    dx: 'Substance use screening at delivery admission.',
    plan: ['Screen with a validated questionnaire.', 'Biologic testing only with consent and per written criteria.', 'Confirm positive screens; link to care.']
  });

  set(['ANT-GLP1'], {
    dx: 'GLP-1 receptor agonist exposure.',
    plan: ['Ask about current or recent GLP-1 use.', 'Stop during pregnancy; counsel on limited data if exposure occurred.', 'Lactation: avoid while feeding a preterm or newborn infant.']
  });

  set(['ANT-VP'], {
    dx: 'Vasa previa.',
    plan: ['Confirm diagnosis with ultrasound.', 'Antenatal corticosteroids if eligible.', 'Planned cesarean at 34w0d–37w0d.', 'Immediate delivery for bleeding or nonreassuring tracing.']
  });

  set(['GYN-01', 'GYNB-01', 'FD-GYN-01'], {
    dx: c => /pul|unknown location/i.test(c.text) ? 'Pregnancy of unknown location.' : 'Suspected ectopic pregnancy.',
    plan: ['Assess stability; quantitative hCG and transvaginal ultrasound.', 'Unstable or ruptured: resuscitate and proceed to surgery.', 'Pregnancy of unknown location: serial hCG and repeat ultrasound; do not treat on a single value.', 'Methotrexate only if stable, eligible, and day 4/7 follow-up is assured.', 'Rh immune globulin if Rh negative.']
  });

  set(['GYN-02'], {
    dx: 'Early pregnancy loss.',
    plan: ['Confirm intrauterine pregnancy and nonviability before treatment.', 'Offer expectant, medical, or procedural management if stable.', 'Unstable or infected: procedural management.', 'Rh immune globulin if Rh negative.']
  });

  set(['PP-01', 'FD-PP-01'], {
    dx: 'Postpartum hemorrhage.',
    plan: ['Quantify blood loss; assess tone, trauma, tissue, thrombin.', 'Activate the hemorrhage checklist and assign team roles (Pit+2 response) when a second non-prophylactic treatment is started, or sooner if unstable.', 'Uterine massage and uterotonics (oxytocin; methylergonovine if no hypertension; carboprost if no asthma; misoprostol).', 'Tranexamic acid 1 g IV when first-line uterotonics fail, ideally within 3 h of birth; repeat 1 g if bleeding continues after 30 min or restarts within 24 h.', 'Intrauterine tamponade: JADA first; Bakri if unavailable/inappropriate (place early from 1000 mL).', 'Labs (CBC, fibrinogen, coagulation studies); give cryoprecipitate or fibrinogen concentrate for low fibrinogen; blood products / massive transfusion as needed; escalate to OR if bleeding continues.']
  });

  set(['PP-02'], {
    dx: 'Anemia in pregnancy / postpartum.',
    plan: ['CBC; iron studies as indicated.', 'Oral iron once daily or every other day.', 'IV iron if oral fails or severe deficiency late in pregnancy.', 'Transfuse for instability or severe symptomatic anemia.']
  });

  set(['SYS-01', 'FD-SYS-03'], {
    dx: c => /sepsis|septic/i.test(c.text) ? (c.f.postpartum ? 'Postpartum sepsis.' : 'Sepsis in pregnancy.') : 'Critical illness in pregnancy.',
    plan: c => ['Early recognition; cultures and lactate.', 'Broad-spectrum antibiotics early; source control.', 'IV fluids and vasopressors as needed; escalate level of care.', c.f.postpartum ? 'Do not delay necessary maternal treatment; reassess source (endometritis, wound, urinary, mastitis).' : 'Fetal monitoring if viable; do not withhold necessary maternal treatment for the fetus.']
  });

  set(['SYS-02', 'FD-SYS-02', 'SYS-02-EXP'], {
    dx: c => /prophyla/i.test(c.text) && !/dvt|pe\b|embolus|clot/i.test(c.text) ? 'Venous thromboembolism prophylaxis assessment.' : 'Suspected venous thromboembolism.',
    plan: c => {
      const proph = /prophyla/i.test(c.text) && !/dvt|pe\b|embolus|clot/i.test(c.text);
      const L = proph ? ['Assess VTE risk factors and bleeding risk.', 'Mechanical prophylaxis; pharmacologic prophylaxis per risk level.', 'Cesarean: SCDs; postpartum prophylaxis per risk.'] : ['Leg symptoms: compression ultrasound. Chest symptoms: chest imaging, then V/Q or CTA.', 'Therapeutic anticoagulation for confirmed acute VTE unless contraindicated.', 'Plan peripartum anticoagulation holds.'];
      if (proph) L.push(...POSTPARTUM_VTE);
      return L;
    }
  });

  set(['SYS-04', 'FD-SYS-04'], {
    dx: 'Maternal cardiac arrest.',
    plan: ['Start CPR with left uterine displacement; airway; IV access above the diaphragm.', 'Identify and treat reversible causes; stop magnesium and give calcium if magnesium toxicity.', 'If ≥20 weeks and no return of circulation, resuscitative hysterotomy at the bedside by 4–5 min.', 'Neonatal team present.']
  });

  set(['SYS-05', 'FD-SYS-05'], {
    dx: 'Suspected amniotic fluid embolism.',
    plan: ['Call for help; support airway, breathing, and circulation.', 'If arrest: CPR and resuscitative hysterotomy per maternal arrest protocol.', 'Support the right ventricle; avoid fluid overload.', 'Treat DIC: massive transfusion, cryoprecipitate/fibrinogen, early tranexamic acid; uterotonics for atony.']
  });

  set(['GYNB-02', 'FD-GYNB-02'], {
    dx: 'Acute abnormal uterine bleeding.',
    plan: ['Pregnancy test; assess hemodynamic stability.', 'CBC, type and screen, coagulation studies as indicated.', 'Medical management: tranexamic acid, IV estrogen, or progestin as appropriate.', 'Procedural management if unstable or medical therapy fails.', 'Endometrial sampling if ≥45 or risk factors.']
  });

  set(['GYNB-03'], {
    dx: 'Pelvic inflammatory disease / tubo-ovarian abscess.',
    plan: ['Pregnancy test; STI testing.', 'Antibiotics (ceftriaxone, doxycycline, metronidazole).', 'Leave IUD in place unless no improvement.', 'Drain abscess if ≥6 cm or no improvement in 48–72 h.']
  });

  set(['GYNB-04', 'FD-GYNB-04'], {
    dx: 'Suspected adnexal torsion.',
    plan: ['Pregnancy test; pelvic ultrasound with Doppler (normal Doppler does not exclude torsion).', 'Prompt laparoscopy if torsion suspected; detorse and preserve ovary when possible.', 'Pain control and antiemetics.']
  });

  set(['GYNB-05'], {
    dx: 'Adnexal mass.',
    plan: ['Pregnancy test; pelvic ultrasound.', 'Simple cysts ≤10 cm: observation with follow-up imaging.', 'Suspicious features or postmenopausal with elevated markers: gynecologic oncology referral.', 'Surgery if torsion, rupture with instability, or concerning features.']
  });

  set(['GYNB-06'], {
    dx: 'Pyelonephritis / complicated UTI.',
    plan: ['Urine culture before antibiotics.', 'IV antibiotics and fluids if systemic.', 'Imaging if obstruction suspected; drain infected obstruction.']
  });

  set(['GYNB-07'], {
    dx: 'IUD / implant problem.',
    plan: ['Pregnancy test.', 'Missing strings: speculum exam, ultrasound, then imaging as needed.', 'PID with IUD: treat and usually leave IUD in place.']
  });

  set(['GYNB-08'], {
    dx: 'Chronic pelvic pain.',
    plan: ['History and exam; evaluate pelvic floor.', 'Pelvic floor physical therapy; non-opioid multimodal pain plan.', 'Avoid repeat laparoscopy or adhesiolysis for pain alone without indication.']
  });

  set(['GYNB-09'], {
    dx: 'Post-hysterectomy complication.',
    plan: ['Assess for cuff cellulitis, dehiscence, bleeding, VTE, and urinary tract injury.', 'Cuff cellulitis: antibiotics.', 'Cuff dehiscence: return to OR.', 'Flank pain with watery discharge: evaluate for ureteral injury.']
  });

  set(['GYNB-10'], {
    dx: 'Molar pregnancy / gestational trophoblastic disease.',
    plan: ['Ultrasound, quantitative hCG, chest imaging as indicated.', 'Suction evacuation in hospital.', 'Serial weekly hCG until normal, then monthly surveillance.', 'Contraception during surveillance; gynecologic oncology referral if hCG plateaus or rises.']
  });

  set(['FORMULARY', 'GYNB-FORMULARY', 'FD-ED-OB'], null); // no phrase set: clean fallback

  // Map a triage top result to a phrase-set id.
  function phraseId(top) {
    if (!top) return '';
    const ids = [top.id, top.card && top.card.id, top.diagram && top.diagram.id, top.diagram && top.diagram.card].filter(Boolean);
    for (const id of ids) if (P[id]) return id;
    return ids[0] || '';
  }
  function refItem(top, content) {
    if (!top) return null;
    const items = ((content || root.CONTENT || {}).items) || [];
    const cardId = (top.card && top.card.id) || (top.diagram && top.diagram.card) || top.id;
    return top.card || items.find(i => i.id === cardId) || top.diagram || null;
  }
  function refTitle(item) {
    if (!item) return '';
    const D = root.DisplayNames || (typeof module !== 'undefined' && module.exports ? (function () { try { return require('./display-names.js'); } catch (_) { return null; } })() : null); let t = '';
    try { t = D && D.title ? D.title(item) : ''; } catch (_) {}
    return clean(t || item.title || '').replace(/\s*\((?:ACOG|SMFM|RCOG|CDC|PB|CO|CPG)[^)]*\)\s*$/i, '');
  }

  function routineText(fl, f, routine) {
    const demo = demoLine({ fl, f });
    const hpi = stripDemo(fl.hpi || fl.summary || '', fl.initials);
    const join = h => !h ? '' : (/^(?:in|for|after|status post|s\/p|post|following|during)\b/i.test(h) ? ' ' : ' with ') + h;
    const L = ['ASSESSMENT AND PLAN', '', 'ASSESSMENT', (demo ? demo + join(hpi) : (hpi ? hpi.charAt(0).toUpperCase() + hpi.slice(1) : 'Patient')) + '.', clean(routine.diagnosis || routine.label) + '.'];
    L.push('', 'PLAN', '- Routine care for ' + clean(routine.label) + '; confirm no complicating condition.', '- Disposition: ' + clean(routine.disposition || fl.disposition || '[select]') + '.');
    return L.join('\n');
  }

  // r: engine triage result; fl: fields {age, gp, ga, hpi, summary, diagnosis, disposition, initials}

  // ---------- postpartum routing (Mike's room 250 report, 23 Dec 2026) ----------
  // Intrapartum / antepartum-only phrase sets must not drive a postpartum A&P from stale labor text ("Active labor", "GBS+").
  const INTRAPARTUM_ONLY = /^(?:FD-)?(?:LND-\d\d|ANT-01|ANT-02|ANT-03|ANT-CSABX)$/;
  const PP_COMPLICATION = /\b(?:pre-?eclampsia|hellp|eclampsia|seizures?|hypertens\w*|htn|hemorrhage|pph|bleeding|endometritis|sepsis|septic|fever|febrile|infection|infected|wound|cellulitis|mastitis|vte|dvt|deep vein|thrombo\w*|pulmonary embol\w*|pe|retained|rpoc|products of conception|abscess|dehiscence|hematoma|cardiomyopathy|dyspnea|chest pain|syncope|readmi\w*|uti|pyelo\w*|cystitis|anemia|transfus\w*|spinal headache|post-?dural|depression|anxiety|psychosis|suic\w*|dka)\b|\b(?:bp|blood pressure)\s*\d{2,3}\s*\/\s*\d{2,3}/i;
  const ppComplication = text => {
    const t = String(text || '').replace(/\b(?:no|not|without|denies|denied|negative for)\s+(?:any\s+)?(?:postpartum\s+)?(?:hemorrhage|pph|bleeding|fever|infection|complications?)\b/gi, ' ');
    return PP_COMPLICATION.test(t);
  };
  const ENDOMETRITIS = /\bendometritis\b|\b(?:postpartum|puerperal)\s+(?:fever|infection)\b|\bfever\b[^.;]{0,40}\bpostpartum\b|\bpostpartum\b[^.;]{0,40}\bfever\b/i;
  function ppMode(text) {
    const t = String(text || '');
    if (/\b(?:cesarean|c-?section|c\/s|ltcs|cs)\b/i.test(t) && !/\b(?:svd|nsvd|vaginal delivery|spontaneous vaginal)\b/i.test(t)) return 'cesarean delivery';
    if (/\b(?:svd|nsvd|spontaneous vaginal|vbac)\b/i.test(t)) return 'spontaneous vaginal delivery';
    if (/\bvaginal(?: delivery)?\b/i.test(t)) return 'vaginal delivery';
    return '';
  }
  function routinePP(c) {
    const day = c.f.ppText ? (/^\d/.test(clean(c.f.ppText)) ? 'day ' : '') + clean(c.f.ppText) : '';
    const ppd = c.fl && c.fl.ppd ? clean(c.fl.ppd) : '';
    const dayTxt = day ? ' ' + day : (ppd ? ' day ' + ppd.replace(/^(?:ppd|pod|day)\s*/i, '') : '');
    const mode = ppMode(c.text);
    const unc = /\buncomplicated\b/i.test(c.text) ? 'uncomplicated ' : '';
    const gp = gpText(c.fl, c.f);
    const age = clean(c.fl.age) || (c.f.age != null ? String(c.f.age) : '');
    const who = [age && age + ' yo', gp].filter(Boolean).join(' ');
    const assess = (who ? who + ', ' : '') + 'postpartum' + dayTxt + ' following ' + unc + (mode || 'delivery') + '.';
    const cs = mode === 'cesarean delivery';
    const plan = [
      'Routine postpartum monitoring of vital signs, fundal tone, and lochia' + (cs ? ', and incision' : '') + '.',
      'Multimodal pain control; encourage ambulation and monitor voiding.',
      'Lactation support and contraception counseling.',
      'Assess discharge readiness; review postpartum warning signs; arrange postpartum follow-up.'
    ];
    return { assess: assess.charAt(0).toUpperCase() + assess.slice(1), dx: 'Routine postpartum care' + (mode ? ' after ' + mode : '') + '.', plan };
  }

  function build(r, fl, routine, content) {
    r = r || {}; fl = fl || {}; const f = r.facts || {};
    let top = r.top;
    // A negated postpartum hemorrhage ("no PPH", "denies PPH", "no postpartum hemorrhage") must not become a PPH assessment.
    const NEG_PPH = /\b(?:no|not|denies|denied|without|negative for)\s+(?:any\s+|evidence of\s+|signs of\s+)?(?:pph|postpartum h(?:a)?emorrhage|postpartum bleeding)\b|\bpph\s*[:\-]?\s*(?:no|none|negative|neg)\b/i;
    const hpiAll = [fl.hpi, fl.summary, fl.diagnosis].filter(Boolean).join(' ; ');
    if (top && /^(?:FD-)?PP-01$/.test(phraseId(top)) && NEG_PPH.test(hpiAll) && !/\b(?:pph|postpartum h(?:a)?emorrhage)\b/i.test(hpiAll.replace(new RegExp(NEG_PPH.source, 'gi'), ' '))) {
      const next = (r.alternates || []).find(m => m && !/^(?:FD-)?PP-01$/.test(phraseId(m)) && P[phraseId(m)]);
      top = null; // blank assessment (do not fall through to the Anemia alternate)
    }
    // DKA written in the text routes to the diabetes phrase set (DKA branch) unless a more specific match exists.
    {
      const dkaTxt = [fl.hpi, fl.summary, fl.diagnosis].filter(Boolean).join(' ');
      if (stated(dkaTxt, /\bdka\b|\b(?:diabetic )?ketoacidosis\b/i) && (!top || !/^(?:FD-)?ANT-05$/.test(phraseId(top)))) top = { id: 'ANT-05', card: ((content || root.CONTENT || {}).items || []).find(i => i.id === 'ANT-05') || null };
    }
    // Postpartum: stale intrapartum text must not route to intrapartum-only cards; uncomplicated postpartum -> routine postpartum A&P.
    let routinePostpartum = false, endometritis = false;
    {
      const ppAll = [fl.hpi, fl.summary, fl.diagnosis, fl.mode].filter(Boolean).join(' ; ');
      const isPP = !!f.postpartum || /postpartum/i.test(String(fl.mode || '')) || !!fl.ppd;
      if (isPP) {
        f.postpartum = true;
        const comp = ppComplication(ppAll);
        if (/\bendometritis\b/i.test(ppAll)) { endometritis = true; }
        else if (!comp && (!top || INTRAPARTUM_ONLY.test(phraseId(top)))) routinePostpartum = true;
        else if (comp && top && INTRAPARTUM_ONLY.test(phraseId(top))) {
          const alt = (r.alternates || []).find(m => m && !INTRAPARTUM_ONLY.test(phraseId(m)));
          top = alt || null;
        }
      }
    }
    const ref = refItem(top, content);
    if (!top && routine) return { text: routineText(fl, f, routine), reference: null, referenceTitle: '', mapped: false };
    const hpiRaw = clean(fl.hpi) || clean(fl.summary) || '';
    let hpi = stripPP(stripDemo(hpiRaw, fl.initials), f);
    // Drop a gestational age repeated inside the HPI when the demographics already show it.
    if (gaText(fl, f)) hpi = hpi.replace(/\s*\b(?:at\s+)?\d{1,2}\s*(?:w|wk|wks|weeks?)(?:\s*[+.]?\s*\d\s*(?:d|days?)?)?\b/gi, '').replace(/\s+,/g, ',').replace(/,\s*$/, '').replace(/\s{2,}/g, ' ').trim();
    // Drop a postpartum mention repeated inside the HPI.
    if (routinePostpartum) hpi = '';
    if (f.postpartum) hpi = hpi.replace(/\s*postpartum\s*$/i, '').replace(/\s*\bpostpartum\b(?=\s*,)/i, '').replace(/,\s*$/, '').trim();
    {
      const demo0 = demoLine({ fl, f });
      if (f.postpartum && /postpartum \(/.test(demo0)) hpi = dedupePPDay(hpi, f);
    }
    const demo = demoLine({ fl, f });
    const text = scrub([hpiRaw, fl.summary, fl.diagnosis].filter(Boolean).join(' '));
    const ctx = { fl, f, w: gaWeeks(fl, f), text, hpi };
    const L = ['ASSESSMENT AND PLAN', '', 'ASSESSMENT'];
    const join = h => !h ? '' : (/^(?:in|for|after|status post|s\/p|post|following|during)\b/i.test(h) ? ' ' : ' with ') + h;
    let first = (demo ? demo + join(hpi) : (hpi || 'Patient')).replace(/[.\s]+$/, '');
    first = first.charAt(0).toUpperCase() + first.slice(1);
    L.push(first + '.');
    const vit = [];
    if (f.bpReadings && f.bpReadings.length) vit.push('BP ' + f.bpReadings.join(', ') + (f.severeBP ? ' (severe range)' : ''));
    if (f.hr != null) vit.push('HR ' + f.hr);
    if (f.tempC != null && /\b(fever|febrile|temp|t\s*\d)/i.test(text)) vit.push('T ' + f.tempC + '°C');
    if (f.qbl != null && !/qbl|ebl/i.test(hpi)) vit.push('QBL ' + f.qbl + ' mL');
    if (vit.length && !/^ANT-04$/.test(phraseId(top))) L.push(vit.join(', ') + '.');
    let plan = [], mapped = false;
    if (routinePostpartum) {
      const rp = routinePP({ fl, f, text });
      L[L.length - 1] = rp.assess;
      L.push(rp.dx);
      plan = rp.plan; mapped = true;
    } else if (endometritis) {
      mapped = true;
      L.push('Postpartum endometritis / postpartum uterine infection.');
      plan = ['Broad-spectrum IV antibiotics (e.g., clindamycin plus gentamicin) until afebrile for 24-48 h.', 'Assess for retained products, wound infection, UTI, mastitis, and VTE.', 'Blood cultures if septic or not improving.', 'Monitor vital signs; escalate for sepsis.'];
    } else if (!top) {
      L.push('[Assessment: ___]');
      plan = ['[Plan: ___]'];
    } else {
      const id = phraseId(top); const entry = P[id];
      if (entry) {
        mapped = true;
        const dx = typeof entry.dx === 'function' ? entry.dx(ctx) : entry.dx;
        L.push(dx);
        plan = typeof entry.plan === 'function' ? entry.plan(ctx) : entry.plan.slice();
      } else {
        const t = refTitle(ref);
        L.push(t ? t + '.' : '[Assessment: ___]');
        plan = ['[Plan: ___]'];
      }
    }
    L.push('', 'PLAN');
    for (const p of plan) L.push('- ' + clean(p));
    L.push('- Disposition: ' + clean(fl.disposition || '[select]') + '.');
    return { text: L.join('\n'), reference: ref, referenceTitle: refTitle(ref), mapped };
  }

  // Clean plan lines from a clean A&P text (for merging into note templates).
  function planOnly(text) {
    const lines = String(text || '').split(/\r?\n/); const i = lines.findIndex(l => /^PLAN\s*:?\s*$/i.test(l.trim()));
    return i < 0 ? '' : lines.slice(i).join('\n').trim();
  }

  const api = { build, planOnly, stripDemo, severeFromText, phraseIds: () => Object.keys(P).filter(k => P[k]) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.APClinical = api;
})(typeof self !== 'undefined' ? self : this);
