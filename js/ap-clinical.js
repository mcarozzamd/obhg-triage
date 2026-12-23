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
  function stripDemo(text, initials) {
    let h = clean(text);
    for (let i = 0; i < 4; i++) {
      const before = h;
      if (initials && new RegExp('^' + initials.replace(/[^A-Za-z0-9]/g, '') + '\\b[\\s,.:;-]*', 'i').test(h)) h = h.replace(new RegExp('^' + initials.replace(/[^A-Za-z0-9]/g, '') + '\\b[\\s,.:;-]*', 'i'), '');
      h = h.replace(/^\d{1,3}\s*(?:yo|y\/o|y\.o\.|yrs?|years?[- ]old|yof)\b[\s,]*/i, '')
        .replace(/^(?:G|gravida)\s*\d{1,2}(?:\s*P\s*\d{1,2}(?:\d{2,4})?)?\b[\s,]*/i, '')
        .replace(/^\d{1,2}\s*\/\s*\d{1,2}\b[\s,]*/, '')
        .replace(/^(?:at\s+)?\d{1,2}\s*(?:w|wk|wks|weeks?)(?:\s*[+.]?\s*\d\s*(?:d|days?)?)?\b(?:\s*(?:gestation|GA|IUP))?[\s,]*/i, '')
        .replace(/^(?:with|w\/|c\/o|who is|presents? with|presenting with)\s+/i, '');
      if (h === before) break;
    }
    return h.replace(/^[\s,;:-]+/, '').trim();
  }
  function stripPP(h, f) {
    if (!f.postpartum) return h;
    return h.replace(/^(?:\d+\s*(?:h|hr|hrs|hours?|d|days?|w|wk|weeks?)\s+)?(?:postpartum|post[- ]partum|s\/p|status post)\b[\s,]*/i, '').replace(/^(?:with|w\/)\s+/i, '').trim();
  }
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

  // ---------- curated phrase sets ----------
  // Each entry: dx (assessment statement or fn), plan (array or fn), when (optional fn to pick a variant).
  const P = {};
  const set = (ids, entry) => { for (const id of ids) P[id] = entry; };

  set(['ANT-04', 'FD-ANT-04'], {
    dx: c => {
      const chronic = /\b(chronic|chtn)\b/i.test(c.text);
      const severe = !!(c.f.severeBP || c.f.severeFeatures);
      if (c.f.postpartum) return severe || c.f.htn ? 'Postpartum hypertension' + (severe ? ' with severe-range BP.' : '.') : 'Postpartum blood pressure evaluation.';
      if (chronic) return severe ? 'Chronic hypertension with superimposed preeclampsia with severe features.' : 'Chronic hypertension in pregnancy; evaluate for superimposed preeclampsia.';
      if (severe) return 'Preeclampsia with severe features.';
      if (c.w != null && c.w < 20) return 'Hypertension in pregnancy before 20 weeks; evaluate for chronic hypertension.';
      return 'Hypertensive disorder of pregnancy (gestational hypertension vs preeclampsia without severe features).';
    },
    plan: c => {
      const severe = !!(c.f.severeBP || c.f.severeFeatures);
      const L = [];
      if (c.f.bpReadings) L.push('BP ' + c.f.bpReadings.join(', ') + (severe && c.f.severeBP ? ' (severe range).' : '.'));
      if (c.f.postpartum) {
        if (severe) L.push('Confirm severe-range BP on a recheck within 15 min; treat within 30–60 min of confirmation (labetalol, hydralazine, or IR nifedipine).', 'Magnesium sulfate for seizure prophylaxis if severe features persist or neurologic symptoms are present.');
        else L.push('Repeat BP; start or titrate oral antihypertensive if BP remains ≥140/90.');
        L.push('Assess for headache, visual changes, RUQ/epigastric pain, and edema.', 'CBC with platelets, creatinine, AST/ALT.', 'BP check within 72 hours of discharge if severe-range BP; otherwise within 7–10 days.');
        return L;
      }
      if (severe) {
        L.push('Confirm severe-range BP on a recheck within 15 min; treat within 30–60 min of confirmation (IV labetalol, IV hydralazine, or oral IR nifedipine).');
        L.push('Start magnesium sulfate for seizure prophylaxis with the first antihypertensive.');
      } else L.push('Repeat BP; trend BP during observation.');
      L.push('Severe-feature labs: CBC with platelets, creatinine, AST/ALT; urine protein/creatinine.');
      L.push('Assess for headache, visual changes, RUQ/epigastric pain, and dyspnea.');
      L.push(c.w != null && c.w >= 23 ? 'Fetal monitoring (NST/continuous monitoring as appropriate); growth assessment if not recent.' : 'Fetal assessment as appropriate for gestational age.');
      if (severe) {
        if (c.w != null && c.w >= 34) L.push('Plan delivery now that mother is stabilized.');
        else if (c.w != null) L.push('If stable, expectant management to 34w0d with maternal and fetal surveillance' + (c.w < 34 && c.w >= 24 ? '; antenatal corticosteroids if delivery is anticipated within 7 days' : '') + (c.w < 32 ? '; magnesium for fetal neuroprotection if delivery is anticipated' : '') + '. Deliver sooner for eclampsia, pulmonary edema, DIC, nonreassuring tracing, abruption, uncontrolled BP, or worsening HELLP.');
        else L.push('Delivery timing by gestational age and maternal/fetal stability: 34w0d if stable with severe features; sooner for deterioration.');
      } else {
        if (c.w != null && c.w >= 37) L.push('Plan delivery at 37w0d or now if already ≥37w.');
        else L.push('Expectant management with outpatient BP monitoring, labs, and antenatal surveillance; deliver at 37w0d if no severe features develop.');
      }
      return L;
    }
  });

  set(['ANT-11', 'FD-ANT-11'], {
    dx: 'Eclampsia.',
    plan: ['Airway, breathing, left lateral positioning, oxygen; protect from injury.', 'Magnesium sulfate load and maintenance per protocol; treat recurrent seizure with additional magnesium.', 'Treat severe-range BP within 30–60 min of confirmation.', 'Continuous fetal monitoring; stabilize the mother before delivery.', 'Plan delivery once the mother is stabilized; mode by obstetric factors.', 'Monitor for magnesium toxicity; calcium gluconate available.']
  });

  set(['ANT-01', 'FD-ANT-01'], {
    dx: c => {
      if (c.w != null && c.w < 37) return 'Preterm prelabor rupture of membranes (PPROM).';
      if (c.w != null) return 'Term prelabor rupture of membranes.';
      return 'Prelabor rupture of membranes.';
    },
    plan: c => {
      const L = ['Confirm rupture with sterile speculum exam (pooling, ferning, nitrazine); avoid digital exams unless in labor or delivery is planned.', 'Assess for intraamniotic infection, abruption, and cord prolapse; fetal monitoring.'];
      if (c.w != null && c.w < 34) {
        L.push('Admit for expectant management if stable.');
        L.push('Latency antibiotics (7-day course).');
        L.push('Antenatal corticosteroids.');
        if (c.w < 32) L.push('Magnesium sulfate for fetal neuroprotection if delivery is anticipated.');
        L.push('GBS prophylaxis in labor if indicated.');
        L.push('Deliver for intraamniotic infection, nonreassuring fetal status, abruption, or labor.');
      } else if (c.w != null && c.w < 37) {
        L.push('Late preterm: discuss expectant management vs delivery with the patient (shared decision).');
        L.push('Antenatal corticosteroids if eligible and delivery is anticipated within 7 days.');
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
        L.push('Tocolysis for up to 48 h to allow corticosteroids if no contraindication.');
        if (c.w < 32) L.push('Magnesium sulfate for fetal neuroprotection if delivery is anticipated.');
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
    plan: ['Confirm indication and gestational age; review Bishop score and fetal status.', 'Cervical ripening if unfavorable: cervical balloon or misoprostol (no misoprostol with a prior uterine scar), or oxytocin if favorable.', 'Start oxytocin no sooner than 4 h after the last misoprostol dose.', 'Continuous fetal monitoring during ripening and induction.', 'Do not diagnose failed induction until adequate time has passed after rupture of membranes with oxytocin, unless maternal or fetal status requires delivery.']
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
    plan: ['Start intrapartum antibiotics (ampicillin plus gentamicin); add anaerobic coverage if cesarean.', 'Antipyretics as needed.', 'Proceed toward delivery; vaginal delivery if progressing.', 'Notify the neonatal team.']
  });

  set(['LND-05', 'FD-LND-05'], {
    dx: 'Group B Streptococcus prophylaxis.',
    plan: ['Give intrapartum GBS prophylaxis when indicated (GBS positive, prior infant with GBS disease, GBS bacteriuria this pregnancy, or unknown status with risk factors).', 'Penicillin G first line; cefazolin for low-risk penicillin allergy; clindamycin or vancomycin only per susceptibility for high-risk allergy.', 'Do not delay delivery to complete antibiotic dosing.']
  });

  set(['ANT-CSABX'], {
    dx: 'Cesarean antibiotic prophylaxis.',
    plan: ['Cefazolin within 60 min before incision (2 g if ≥80 kg).', 'Add azithromycin for unscheduled cesarean (labor or ruptured membranes).', 'Redose for long surgery or blood loss >1,500 mL.', 'Penicillin/cephalosporin allergy with high risk: clindamycin plus aminoglycoside.']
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

  set(['ANT-05', 'FD-ANT-05'], {
    dx: c => c.f.labor ? 'Diabetes in labor.' : 'Diabetes in pregnancy.',
    plan: c => c.f.labor ? ['Hourly glucose checks on insulin infusion; follow insulin protocol.', 'Keep glucose in target; treat glucose <70.', 'Continue basal insulin in type 1 diabetes.', 'Fetal monitoring.'] : ['Review glycemic control and medications.', 'Fetal surveillance per indication.', 'Delivery timing by diabetes type and control.', 'Glucose management plan for labor.']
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
    plan: ['Quantify blood loss; assess tone, trauma, tissue, thrombin.', 'Uterine massage and uterotonics (oxytocin; methylergonovine if no hypertension; carboprost if no asthma; misoprostol).', 'Tranexamic acid if first-line measures fail.', 'Intrauterine device (JADA, or Bakri) early if atony persists.', 'Labs, blood products / massive transfusion as needed; escalate to OR if bleeding continues.']
  });

  set(['PP-02'], {
    dx: 'Anemia in pregnancy / postpartum.',
    plan: ['CBC; iron studies as indicated.', 'Oral iron once daily or every other day.', 'IV iron if oral fails or severe deficiency late in pregnancy.', 'Transfuse for instability or severe symptomatic anemia.']
  });

  set(['SYS-01', 'FD-SYS-03'], {
    dx: c => /sepsis|septic/i.test(c.text) ? 'Sepsis in pregnancy / postpartum.' : 'Critical illness in pregnancy.',
    plan: ['Early recognition; cultures and lactate.', 'Broad-spectrum antibiotics early; source control.', 'IV fluids and vasopressors as needed; escalate level of care.', 'Fetal monitoring if viable; do not withhold necessary maternal treatment for the fetus.']
  });

  set(['SYS-02', 'FD-SYS-02', 'SYS-02-EXP'], {
    dx: c => /prophyla/i.test(c.text) && !/dvt|pe\b|embolus|clot/i.test(c.text) ? 'Venous thromboembolism prophylaxis assessment.' : 'Suspected venous thromboembolism.',
    plan: c => /prophyla/i.test(c.text) && !/dvt|pe\b|embolus|clot/i.test(c.text) ? ['Assess VTE risk factors and bleeding risk.', 'Mechanical prophylaxis; pharmacologic prophylaxis per risk level.', 'Cesarean: SCDs; postpartum prophylaxis per risk.'] : ['Leg symptoms: compression ultrasound. Chest symptoms: chest imaging, then V/Q or CTA.', 'Therapeutic anticoagulation for confirmed acute VTE unless contraindicated.', 'Plan peripartum anticoagulation holds.']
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
  function build(r, fl, routine, content) {
    r = r || {}; fl = fl || {}; const f = r.facts || {};
    let top = r.top;
    // A negated postpartum hemorrhage ("no PPH", "denies PPH", "no postpartum hemorrhage") must not become a PPH assessment.
    const NEG_PPH = /\b(?:no|not|denies|denied|without|negative for)\s+(?:any\s+|evidence of\s+|signs of\s+)?(?:pph|postpartum h(?:a)?emorrhage|postpartum bleeding)\b|\bpph\s*[:\-]?\s*(?:no|none|negative|neg)\b/i;
    const hpiAll = [fl.hpi, fl.summary, fl.diagnosis].filter(Boolean).join(' ; ');
    if (top && /^(?:FD-)?PP-01$/.test(phraseId(top)) && NEG_PPH.test(hpiAll) && !/\b(?:pph|postpartum h(?:a)?emorrhage)\b/i.test(hpiAll.replace(new RegExp(NEG_PPH.source, 'gi'), ' '))) {
      const next = (r.alternates || []).find(m => m && !/^(?:FD-)?PP-01$/.test(phraseId(m)) && P[phraseId(m)]);
      top = next || null;
    }
    const ref = refItem(top, content);
    if (!top && routine) return { text: routineText(fl, f, routine), reference: null, referenceTitle: '', mapped: false };
    const hpiRaw = clean(fl.hpi) || clean(fl.summary) || '';
    let hpi = stripPP(stripDemo(hpiRaw, fl.initials), f);
    // Drop a gestational age repeated inside the HPI when the demographics already show it.
    if (gaText(fl, f)) hpi = hpi.replace(/\s*\b(?:at\s+)?\d{1,2}\s*(?:w|wk|wks|weeks?)(?:\s*[+.]?\s*\d\s*(?:d|days?)?)?\b/gi, '').replace(/\s+,/g, ',').replace(/,\s*$/, '').replace(/\s{2,}/g, ' ').trim();
    // Drop a postpartum mention repeated inside the HPI.
    if (f.postpartum) hpi = hpi.replace(/\s*\bpostpartum\b\s*$/i, '').replace(/\s*\bpostpartum\b(?=\s*,)/i, '').replace(/,\s*$/, '').trim();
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
    if (!top) {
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

  const api = { build, planOnly, stripDemo, phraseIds: () => Object.keys(P).filter(k => P[k]) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.APClinical = api;
})(typeof self !== 'undefined' ? self : this);
