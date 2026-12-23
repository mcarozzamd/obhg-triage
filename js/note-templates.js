/* Note templates (test build, 23 Dec 2026). 28 blank documentation templates for on-screen fill-in and A&P merge.
 * Every variable starts blank. No pre-filled normal findings, counts, complications, dates, times or names.
 * Nothing typed here is saved or sent. PROVISIONAL wording, awaiting clinical review.
 * Line syntax: "Label: value" field lines; "## Heading"; plain lines are fixed text.
 * Tokens: [ ] blank; [a / b / c] pick-list; {{AP}} assessment & plan slot. */
(function (root) {
  'use strict';
  const FOOTER = 'Draft template. Edit to reflect the actual care given. Local policy and Epic templates take precedence. Documentation aid only; not a CHRISTUS or OBHG template and not the medical record.';
  const CATS = [
    ['hp', 'Admission H&P'],
    ['progress', 'Progress Notes'],
    ['delivery', 'Delivery Notes'],
    ['op', 'Operative & Procedure Notes']
  ];

  const hpCommon = [
    '## HISTORY',
    'Chief complaint: [ ]',
    'History of present illness: [ ]',
    'Contractions: [none / irregular / regular] [ ]',
    'Membrane status: [intact / ruptured] Time of rupture: [ ] Fluid: [clear / meconium / bloody]',
    'Vaginal bleeding: [none / ]',
    'Fetal movement: [present / decreased / absent]',
    'Prenatal care: [ ] Prenatal labs: blood type/Rh [ ], antibody screen [ ], rubella [ ], HBsAg [ ], HIV [ ], syphilis [ ], GBS [ ]',
    'Past obstetric history: [ ]',
    'Past medical / surgical history: [ ]',
    'Medications: [ ] Allergies: [ ]',
    'Social history: [ ]',
    '## EXAM',
    'Vitals: BP [ ] HR [ ] T [ ] RR [ ] SpO2 [ ]',
    'General: [ ]',
    'Abdomen / fundus: [ ]',
    'Fetal heart rate / monitoring: [ ]',
    'Cervical exam: dilation [ ] cm, effacement [ ] %, station [ ], presentation [ ]',
    '## ASSESSMENT AND PLAN',
    '{{AP}}',
  ];
  const hp = (title, reason) => ['ADMISSION H&P — ' + title.toUpperCase(), '', 'Date / time: [ ]', 'Patient: [age] yo [G/P] at [GA]', 'Reason for admission: ' + reason + (/\[/.test(reason) ? '' : ' [ ]')].concat(hpCommon);

  const ppCommon = (route) => { const cs = route.indexOf('Cesarean') >= 0; return [
    'POSTPARTUM PROGRESS NOTE — ' + route.toUpperCase(), '',
    'Date / time: [ ]',
    'Postpartum day: [ ] after ' + route.toLowerCase() + ' on [ ]',
    '## SUBJECTIVE',
    'Pain: [ ] Pain control: [ ]',
    'Bleeding / lochia: [ ]',
    'Voiding: [ ] Flatus / bowel function: [ ]',
    'Ambulation: [ ]',
    'Feeding: [breast / bottle / both] [ ]',
    'Headache, visual changes, RUQ/epigastric pain, dyspnea, leg pain/swelling: [ ]',
    'Mood: [ ]',
    '## OBJECTIVE',
    'Vitals: BP [ ] HR [ ] T [ ] RR [ ]',
    'Breasts: [ ]',
    'Fundus: [ ]',
    'Lochia: [ ]',
    route.indexOf('Cesarean') >= 0 ? 'Incision: [ ]' : 'Perineum / laceration repair: [ ]',
    'Lower extremities: [ ]',
    'Labs: Hgb [ ] Hct [ ] Other: [ ]',
    '## ASSESSMENT AND PLAN',
    '{{AP}}',
    cs ? 'VTE prophylaxis: [ ] (pharmacologic: start ≥12 h after neuraxial anesthesia or ≥4 h after epidural catheter removal, whichever is later; post-cesarean COVID-19: ≥10 days after discharge; post-cesarean symptomatic influenza: in hospital until discharge)' : 'VTE prophylaxis: [ ]',
    'Rh status / RhIG: [ ]',
    'Rubella immunity / MMR: [ ] Tdap: [ ]',
    'Depression screen result / follow-up: [ ]',
    'BP follow-up: [within 72 h of discharge / 7–10 days] Date: [ ]',
    'Warning signs reviewed: [yes / no] Signs: heavy bleeding, fever, severe headache, visual changes, RUQ/epigastric pain, dyspnea, chest pain, leg swelling/pain, wound concerns, mood changes',
    'Contraception plan: [ ]',
    'Anticipated discharge: [ ]'
  ]; }

  const vagDelivery = (title, extra) => ['VAGINAL DELIVERY NOTE — ' + title.toUpperCase(), '',
    'Date of delivery: [ ] Time of delivery: [ ]',
    'Pre-delivery diagnosis: [ ]',
    'Post-delivery diagnosis: [ ]',
    'Attending: [ ] Assistant(s): [ ]',
    'Anesthesia: [none / local / pudendal / epidural / spinal / general / other]',
    '## LABOR',
    'Onset: [spontaneous / induced / augmented] Indication: [ ]',
    'Rupture of membranes: [ ] Fluid: [clear / meconium / bloody]',
    'Oxytocin: [none / ]',
    'Complete dilation: [ ] Time pushing: [ ]',
    '## DELIVERY',
    'Infant: [liveborn / stillborn], [female / male / undetermined]',
    'Presentation / position: [cephalic OA / OP / OT / breech / other]',
    'Nuchal cord: [none / loose ×_ / tight ×_]',
    'Shoulder dystocia: [no / yes — see shoulder dystocia note]'].concat(extra || [], [
    '## PLACENTA',
    'Delivery: [spontaneous / manual extraction] Time: [ ]',
    'Appearance: [intact / fragmented] Cord: [3-vessel / 2-vessel]',
    '## PERINEUM',
    'Episiotomy: [none / midline / mediolateral]',
    'Lacerations: [none / 1st degree / 2nd degree / 3rd degree / 4th degree / periurethral / sulcus / vaginal / cervical]',
    'Repair: [ ]',
    '## BLOOD LOSS',
    'QBL: [ ] mL Uterotonics: [ ]',
    '## NEWBORN',
    'Weight: [ ] g Apgars: [ ] at 1 min, [ ] at 5 min',
    'Cord gases (if obtained): [ ]',
    'Pediatrics present: [yes / no] Disposition: [to mother / nursery / NICU]',
    '## COMPLETION',
    'Complications: [ ]',
    'Maternal condition: [ ] Disposition: [ ]',
    '## ASSESSMENT AND PLAN',
    '{{AP}}']);

  // Prep line by approach: cesarean keeps skin + vaginal prep; vaginal procedures vaginal prep; laparoscopy/laparotomy skin prep.
  const PREP = { csvag: 'Skin prep: [ ] Vaginal prep: [ ]', vag: 'Vaginal prep: [ ]', skin: 'Skin prep: [ ]' };
  const opCommon = (title, procLine, prep) => ['OPERATIVE NOTE — ' + title.toUpperCase(), '',
    'Date of surgery: [ ] Start time: [ ] End time: [ ]',
    'Preoperative diagnosis: [ ]',
    'Postoperative diagnosis: [ ]',
    'Procedure: ' + procLine,
    'Surgeon: [ ] Assistant(s): [ ]',
    'Anesthesia: [spinal / epidural / general / MAC / local / other] Anesthesia provider: [ ]',
    'Indication: [ ]',
    'Consent: [ ] Time-out: [ ]',
    PREP[prep || 'csvag'],
    'Antibiotics: [ ] VTE prophylaxis: [ ]'];

  const opClose = [
    'Estimated blood loss: [ ] mL Fluids: [ ] Blood products: [ ]',
    'Urine output: [ ] mL',
    'Specimens: [ ]',
    'Drains / packing: [ ]',
    'Counts: sponges [ ], needles [ ], instruments [ ]',
    'Complications: [ ]',
    'Condition: [ ] Disposition: [ ]',
    '## ASSESSMENT AND PLAN',
    '{{AP}}'];

  const T = [];
  const add = (id, cat, title, aliases, lines) => T.push({ id, cat, title, aliases, lines });

  // ----- Admission H&P (6)
  add('NT-HP-LABOR', 'hp', 'Admission H&P — Active Labor', 'labor admit spontaneous', hp('Active Labor', 'active labor'));
  add('NT-HP-IOL', 'hp', 'Admission H&P — Induction of Labor', 'iol induction admit', hp('Induction of Labor', 'induction of labor; indication: [ ]').concat([]));
  add('NT-HP-PEC', 'hp', 'Admission H&P — Preeclampsia', 'preeclampsia hypertension htn pec', hp('Preeclampsia', 'hypertensive disorder of pregnancy').map(l => l === '## EXAM' ? 'Severe features (headache, visual changes, RUQ/epigastric pain, dyspnea): [ ]\n## EXAM' : l === '## ASSESSMENT AND PLAN' ? 'Labs: CBC with platelets [ ], creatinine [ ], AST [ ] ALT [ ], urine protein/creatinine [ ]\n## ASSESSMENT AND PLAN' : l).flatMap(l => l.split('\n')));
  add('NT-HP-CS', 'hp', 'Admission H&P — Scheduled Cesarean', 'scheduled cesarean c/s elective repeat', hp('Scheduled Cesarean', 'scheduled cesarean; indication: [ ]').flatMap(l => l === '## ASSESSMENT AND PLAN' ? ['NPO since: [ ]', 'Prior cesarean(s): [ ]', l] : [l]));
  add('NT-HP-SROM', 'hp', 'Admission H&P — Term SROM', 'srom prom rupture term', hp('Term SROM', 'term prelabor rupture of membranes'));
  add('NT-HP-PTL', 'hp', 'Admission H&P — Preterm Labor / PPROM', 'ptl pprom preterm', hp('Preterm Labor / PPROM', 'preterm labor / PPROM'));

  // ----- Progress notes (3)
  add('NT-PN-LABOR', 'progress', 'Labor Progress Note', 'labor progress oxytocin', [
    'LABOR PROGRESS NOTE', '', 'Date / time: [ ]', 'Patient: [age] yo [G/P] at [GA]',
    '## SUBJECTIVE', 'Contractions: [ ] Pain control: [ ]', 'Membrane status: [intact / ruptured] Fluid: [ ]', 'Fetal movement: [ ]',
    '## OBJECTIVE', 'Vitals: BP [ ] HR [ ] T [ ]', 'Fetal heart rate: baseline [ ], variability [ ], accelerations [ ], decelerations [ ], category [ ]',
    'Contractions: [ ] in 10 min, [palpation / toco / IUPC] MVUs: [ ]', 'Oxytocin: [none / ] milliunits/min',
    'Cervical exam: [ ] cm / [ ] % / [ ] station, position [ ] at [time]', 'Prior exam: [ ] at [time]',
    '## ASSESSMENT AND PLAN', '{{AP}}']);
  add('NT-PN-PPVD', 'progress', 'Postpartum Progress Note — Vaginal Delivery', 'postpartum pp svd vaginal', ppCommon('Vaginal Delivery'));
  add('NT-PN-PPCS', 'progress', 'Postpartum Progress Note — Cesarean Delivery', 'postpartum pp cesarean c/s post-op', ppCommon('Cesarean Delivery'));

  // ----- Delivery notes (7)
  add('NT-DN-SVD', 'delivery', 'SVD Delivery Note', 'svd spontaneous vaginal delivery', vagDelivery('Spontaneous Vaginal Delivery', ['Vacuum or forceps: [none (spontaneous) / ]']));
  add('NT-DN-KIWI', 'delivery', 'Kiwi Vacuum Extraction Delivery Note', 'kiwi vacuum operative vaginal', vagDelivery('Kiwi Vacuum Extraction', [
    'Indication for vacuum: [prolonged second stage / maternal exhaustion / nonreassuring fetal status / other] [ ]',
    'Estimated fetal weight (EFW): [ ] g Maternal pelvis: [adequate / ]',
    'Prerequisites: fully dilated [ ], membranes ruptured [ ], head engaged [ ], position known [ ] ([ ]), station [ ], bladder emptied [ ], anesthesia [ ], consent [ ]',
    'Device: Kiwi vacuum Cup placement: [ ]',
    'Station: [low / mid] [ ] Traction: [with contractions / ]',
    'Number of pulls: [ ] Pop-offs: [ ] Total application time: [ ] min',
    'Descent with pulls: [ ]', 'Outcome: [successful / abandoned — proceeded to ]',
    'Neonatal team notified: [yes / no] Scalp: [ ]']));
  add('NT-DN-FORCEPS', 'delivery', 'Forceps-Assisted Vaginal Delivery Note', 'forceps operative vaginal', vagDelivery('Forceps-Assisted', [
    'Indication for forceps: [prolonged second stage / maternal exhaustion / nonreassuring fetal status / other] [ ]',
    'Estimated fetal weight (EFW): [ ] g Maternal pelvis: [adequate / ]',
    'Prerequisites: fully dilated [ ], membranes ruptured [ ], head engaged [ ], position known [ ] ([ ]), station [ ], bladder emptied [ ], anesthesia [ ], consent [ ]',
    'Forceps type: [ ] Application: [ ]',
    'Station: [low / mid] [ ] Traction: [with contractions / ]',
    'Number of pulls / tractions: [ ] Rotation: [none / ]',
    'Outcome: [successful / abandoned — proceeded to ]',
    'Neonatal team notified: [yes / no] Facial / scalp findings: [ ]']));
  add('NT-DN-VBAC', 'delivery', 'VBAC Delivery Note', 'vbac tolac vaginal birth after cesarean', vagDelivery('VBAC', [
    'Prior cesarean(s): [ ] Prior uterine incision: [low transverse / other / unknown]',
    'TOLAC counseling documented: [ ]', 'Continuous monitoring: [ ]',
    'Signs of rupture during labor: [none / ]']));
  add('NT-DN-SD', 'delivery', 'Shoulder Dystocia Delivery Note', 'shoulder dystocia', vagDelivery('Shoulder Dystocia', [
    '## SHOULDER DYSTOCIA',
    'Time of head delivery: [ ] Time of body delivery: [ ] Head-to-body interval: [ ]',
    'Anterior shoulder: [left / right]',
    'Help called: [ ] Pediatrics / neonatal team present: [ ]',
    'Maneuvers in order (with time of each): [ ]',
    'Anesthesia called: [ ]',
    'Fundal pressure: [not used / ]',
    'Episiotomy for delivery: [none / ]',
    'Newborn exam: arm movement [ ], clavicle [ ], other [ ]',
    'Cord gases: arterial pH [ ] base deficit [ ]; venous pH [ ]']));
  const oasis = (deg, cls) => vagDelivery('Spontaneous Vaginal Delivery with ' + deg + '-Degree Laceration', [
    '## ' + deg.toUpperCase() + '-DEGREE LACERATION REPAIR',
    'Classification: ' + cls,
    'Structures involved: [ ]',
    'Anesthesia for repair: [ ] Setting: [delivery room / OR]',
    'Lighting / exposure: [ ]',
    'Rectal exam before repair: [ ]',
    'Anal mucosa repair (if involved): [ ]',
    'Internal anal sphincter: [ ]',
    'External anal sphincter: [end-to-end / overlapping] Suture: [ ]',
    'Perineal muscles: [ ] Vaginal mucosa: [ ] Skin: [ ]',
    'Rectal exam after repair: [ ]',
    'Antibiotics: [ ] (single-dose cephalosporin, or clindamycin + gentamicin)',
    'Postpartum bowel regimen / counseling: [ ]',
    'Follow-up: [ ]']);
  add('NT-DN-3RD', 'delivery', 'SVD Delivery Note with 3rd-Degree Laceration', 'third degree oasis laceration', oasis('3rd', '[3a / 3b / 3c]'));
  add('NT-DN-4TH', 'delivery', 'SVD Delivery Note with 4th-Degree Laceration', 'fourth degree oasis laceration', oasis('4th', '4th degree (includes anal mucosa)'));

  // ----- Operative & procedure notes (12)
  add('NT-OP-CS', 'op', 'Primary / Repeat Cesarean Operative Note', 'cesarean c-section primary repeat', opCommon('Cesarean', '[primary / repeat] cesarean delivery').concat([
    '## CESAREAN DECISION (primary / NTSV)',
    'Dating criteria / EDD: [ ]',
    'Labor onset: [spontaneous / induced / none (scheduled)] Time: [ ]',
    'Rupture of membranes: [ ] Oxytocin started: [ ]',
    'Dilation at decision: [ ] cm Station: [ ]',
    'Arrest criteria met: [first-stage arrest: ≥6 cm, ruptured membranes, no change ≥4 h adequate contractions or ≥6 h inadequate with oxytocin / second-stage arrest / n/a] [ ]',
    'Second stage duration: [ ] h Operative vaginal delivery considered: [yes / no / n/a] [ ]',
    'Fetal heart rate / resuscitation: [ ]',
    'Decision criterion: [ ]',
    '## FINDINGS', 'Gestational age: [ ] Presentation: [ ] Other: [ ]',
    '## PROCEDURE', 'Skin incision: [Pfannenstiel / midline vertical / other]', 'Prior uterine scar: [n/a / low transverse / other / unknown]',
    'Uterine incision: [low transverse / low vertical / classical / T / J / other]', 'Bladder flap: [ ]', 'Extension: [ ]',
    'Delivery of infant: [ ] at [time]; [liveborn / stillborn], [female / male / undetermined]',
    'Placenta: [spontaneous / manual] Appearance: [intact / fragmented] Cord: [3-vessel / other]',
    'Uterine tone after delivery: [ ]',
    'Adnexa: [ ]', 'Tubal sterilization (if done, separate consent): [ ]',
    '## CLOSURE', 'Uterus: [1 layer / 2 layers] Suture: [ ]', 'Fascia: [ ] Subcutaneous: [ ] Skin: [suture / staples / other]',
    'Cord gases (if obtained): [ ] Newborn: weight [ ] g, Apgars [ ] / [ ]'], opClose.map(l => l.startsWith('Estimated blood loss:') ? l.replace('Estimated blood loss: [ ] mL', 'Estimated blood loss: [ ] mL QBL: [ ] mL') : l)));
  add('NT-OP-CSHYST', 'op', 'Cesarean Hysterectomy', 'cesarean hysterectomy peripartum', opCommon('Cesarean Hysterectomy', 'cesarean delivery with hysterectomy ([total / supracervical])').concat([
    'Delivery of infant: [ ] at [time]',
    'Cord gases (if obtained): [ ] Newborn: weight [ ] g, Apgars [ ] / [ ], disposition [ ]',
    'Indication for hysterectomy: [atony / placenta accreta spectrum / uterine rupture / other] [ ]',
    'Measures tried before hysterectomy: [ ]',
    'Placenta findings: [ ]',
    'Ovaries: [conserved / ]',
    'Ureters / bladder: [ ] Cystoscopy: [ ]',
    'Vaginal cuff: [ ]',
    'Transfusion / MTP: [ ]'], opClose.map(l => l.startsWith('Estimated blood loss:') ? l.replace('Estimated blood loss: [ ] mL', 'Estimated blood loss: [ ] mL QBL: [ ] mL') : l)));
  add('NT-OP-SDC', 'op', 'Suction Dilation & Curettage', 'suction d&c dnc missed abortion early pregnancy loss', opCommon('Suction Dilation & Curettage', 'suction dilation and curettage', 'vag').concat([
    'Ultrasound findings: [ ]',
    'Cervical preparation: [none / misoprostol / mechanical] Dilation: [ ]',
    'Cannula size: [ ] Suction: [ ] Sharp curettage: [ ]',
    'Products of conception identified: [ ]',
    'Uterotonics: [ ]', 'RhIG: [ ]'], opClose));
  add('NT-OP-PPDC', 'op', 'Postpartum Retained Products D&C', 'postpartum retained placenta products d&c', opCommon('Postpartum Retained Products D&C', 'suction curettage for retained products of conception', 'vag').concat([
    'Days postpartum: [ ] Delivery route: [vaginal / cesarean]',
    'Imaging: [ ]',
    'Preprocedure QBL (cumulative): [ ] mL',
    'Cannula size: [ ] Ultrasound guidance: [ ] Sharp curettage: [ ]',
    'Tissue removed: [ ] Uterotonics: [ ] Intrauterine device for bleeding: [ ]'], opClose));
  add('NT-OP-ECT', 'op', 'Laparoscopy for Ectopic Pregnancy', 'ectopic salpingectomy salpingostomy laparoscopy', opCommon('Laparoscopy for Ectopic Pregnancy', 'laparoscopy, [salpingectomy / salpingostomy] for ectopic pregnancy', 'skin').concat([
    'Entry: [ ] Port placement: [ ]',
    'Findings: ectopic location [ ] side [left / right] size [ ] ruptured [yes / no] hemoperitoneum [ ] mL',
    'Contralateral tube: [ ] Ovaries: [ ]',
    'Procedure performed: [ ] Conversion to laparotomy: [no / yes — reason ]',
    'RhIG: [ ]'], opClose));
  add('NT-OP-VH', 'op', 'Vaginal Hysterectomy', 'vaginal hysterectomy tvh', opCommon('Vaginal Hysterectomy', 'vaginal hysterectomy [with / without] [salpingectomy / salpingo-oophorectomy]', 'vag').concat([
    'Exam under anesthesia: [ ]',
    'Technique: [ ] Uterosacral / cardinal ligaments: [ ]',
    'Adnexa: [conserved / ]',
    'Cuff closure: [ ] Cystoscopy: [ ]',
    'Uterine weight: [ ] g'], opClose));
  add('NT-OP-TAH', 'op', 'Abdominal Hysterectomy', 'abdominal hysterectomy tah', opCommon('Abdominal Hysterectomy', 'abdominal hysterectomy [with / without] [salpingectomy / salpingo-oophorectomy]', 'skin').concat([
    'Incision: [Pfannenstiel / midline vertical / other]',
    'Findings: [ ]',
    'Technique: [ ]',
    'Adnexa: [conserved / ]',
    'Vaginal cuff / cervical stump: [ ]',
    'Ureters: [ ]'], opClose));
  const tors = approach => opCommon((approach === 'lap' ? 'Laparoscopy' : 'Laparotomy') + ' for Adnexal Torsion', (approach === 'lap' ? 'laparoscopy' : 'laparotomy') + ' for adnexal torsion', 'skin').concat([
    approach === 'lap' ? 'Entry: [ ] Port placement: [ ]' : 'Incision: [ ]',
    'Findings: side [left / right] Structure involved [ovary / tube / both] Number of twists [ ] Appearance before detorsion: [ ]',
    'Detorsion: [ ] Appearance after detorsion: [ ]',
    'Ovary preserved: [yes / no] Cystectomy / other: [ ]',
    approach === 'lap' ? 'Conversion to laparotomy: [no / yes — reason ]' : 'Reason for laparotomy: [ ]'], opClose);
  add('NT-OP-TORSLAP', 'op', 'Laparoscopy for Adnexal Torsion', 'torsion detorsion laparoscopy', tors('lap'));
  add('NT-OP-TORSOPEN', 'op', 'Laparotomy for Adnexal Torsion', 'torsion detorsion laparotomy open', tors('open'));
  add('NT-OP-OOPH', 'op', 'Laparoscopy for Oophorectomy', 'oophorectomy laparoscopy adnexectomy', opCommon('Laparoscopy for Oophorectomy', 'laparoscopic [oophorectomy / salpingo-oophorectomy], side [left / right / bilateral]', 'skin').concat([
    'Entry: [ ] Port placement: [ ]',
    'Findings: [ ]',
    'Procedure: [ ] Specimen retrieval: [ ]',
    'Conversion to laparotomy: [no / yes — reason ]'], opClose));
  add('NT-OP-BAKRI', 'op', 'Bakri Balloon Tamponade', 'bakri balloon tamponade pph', [
    'PROCEDURE NOTE — BAKRI BALLOON TAMPONADE', '', 'Date: [ ] Time placed: [ ]',
    'Indication: [postpartum hemorrhage due to ] QBL at placement: [ ] mL',
    'Uterotonics before placement (drug, dose, route, time): [ ]',
    'Tranexamic acid: [ ] Time given: [ ]',
    'Measures tried before placement: [ ]',
    'Route: [vaginal / at cesarean] Placement: [ ]',
    'Balloon fill volume: [ ] mL',
    'Vaginal packing: [ ] Traction: [ ]',
    'Response / bleeding after placement: [ ]',
    'Antibiotics: [ ] Plan for removal: [ ]',
    'Blood products / MTP: [ ]',
    'Labs: CBC [ ], fibrinogen [ ], coagulation studies [ ]',
    'Debrief: [ ]',
    'Complications: [ ]',
    '## ASSESSMENT AND PLAN', '{{AP}}']);
  add('NT-OP-JADA', 'op', 'JADA System', 'jada vacuum hemorrhage pph', [
    'PROCEDURE NOTE — JADA SYSTEM', '', 'Date: [ ] Time placed: [ ]',
    'Indication: [postpartum hemorrhage due to atony / ] QBL at placement: [ ] mL',
    'Uterotonics before placement (drug, dose, route, time): [ ]',
    'Tranexamic acid: [ ] Time given: [ ]',
    'Measures tried before placement: [ ]',
    'Placement: [vaginal / at cesarean] Cervical seal: [ ]',
    'Vacuum applied: [ ]',
    'Blood evacuated: [ ] mL Time to control: [ ]',
    'Uterotonics continued: [ ]',
    'Plan for removal: [ ]',
    'Blood products / MTP: [ ]',
    'Labs: CBC [ ], fibrinogen [ ], coagulation studies [ ]',
    'Debrief: [ ]',
    'Complications: [ ]',
    '## ASSESSMENT AND PLAN', '{{AP}}']);

  // Parse lines into structured items.
  function parseLine(line) {
    if (line === '{{AP}}') return { t: 'ap' };
    if (line.startsWith('## ')) return { t: 'h', text: line.slice(3) };
    const m = /^([^:\[\]]{1,80}):\s*(.*)$/.exec(line);
    if (!m) return { t: 'text', text: line };
    const segs = []; const re = /\[([^\[\]]*)\]/g; let last = 0, mm;
    while ((mm = re.exec(m[2]))) {
      if (mm.index > last) segs.push({ s: m[2].slice(last, mm.index) });
      const inner = mm[1];
      if (inner.includes(' / ')) segs.push({ pick: inner.split(' / ').map(x => x.trim()) });
      else segs.push({ blank: true, hint: inner.trim() });
      last = re.lastIndex;
    }
    if (last < m[2].length) segs.push({ s: m[2].slice(last) });
    return { t: 'f', label: m[1].trim(), segs };
  }
  for (const t of T) { t.items = t.lines.map(parseLine); t.heading = t.lines[0]; }

  const api = {
    FOOTER, categories: CATS, items: T,
    byId: id => T.find(t => t.id === id) || null,
    // Blank rendering (for previews / tests): keeps bracket tokens.
    blankText: t => t.lines.map(l => l === '{{AP}}' ? 'ASSESSMENT\n[ ]\n\nPLAN\n- [Plan: ___]' : l.replace(/^## /, '')).join('\n') + '\n\n' + FOOTER
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NoteTemplates = api;
})(typeof self !== 'undefined' ? self : this);
