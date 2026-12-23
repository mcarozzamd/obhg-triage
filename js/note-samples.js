/* Generic filled sample notes for all 28 note templates (test build, 23 Dec 2026).
 * Standalone examples for teaching: no patient data is used or stored. The blank fill-in templates
 * stay in js/note-templates.js unchanged. */
(function (root) {
  'use strict';
  const S = [];
  const add = (id, text) => S.push({ id, text: String(text).replace(/\s+$/, '') + '\n' });
  // ---------- Admission H&P ----------
  add('NT-HP-LABOR', `ADMISSION H&P — ACTIVE LABOR

Date / time: Day of admission, 03:10
Patient: 28 yo G2P1 at 39w3d
Reason for admission: active labor, spontaneous onset

HISTORY
Chief complaint: Regular painful contractions
History of present illness: Contractions began at 23:30 last night and became regular and stronger over the past 2 hours. Reports spontaneous rupture of membranes at 01:45 with clear fluid. Good fetal movement.
Contractions: regular, every 3–4 min
Membrane status: ruptured  Time of rupture: 01:45  Fluid: clear
Vaginal bleeding: none; scant bloody show
Fetal movement: present
Prenatal care: began at 9 weeks, 12 visits, uncomplicated  Prenatal labs: blood type/Rh O positive, antibody screen negative, rubella immune, HBsAg negative, HIV negative, syphilis nonreactive, GBS negative
Past obstetric history: 1 prior spontaneous vaginal delivery at term
Past medical / surgical history: none
Medications: prenatal vitamin  Allergies: no known drug allergies
Social history: lives with partner; no tobacco, alcohol, or drug use

EXAM
Vitals: BP 118/72  HR 88  T 36.8 °C  RR 16  SpO2 99%
General: comfortable between contractions, in pain with contractions
Abdomen / fundus: gravid, cephalic presentation by Leopold maneuvers, estimated fetal weight 3400 g
Fetal heart rate / monitoring: category I tracing, baseline 140, moderate variability, accelerations present, no decelerations
Cervical exam: dilation 5 cm, effacement 90 %, station -1, presentation cephalic

ASSESSMENT AND PLAN
28 yo G2P1 at 39w3d in active labor after spontaneous rupture of membranes.
- Admit to labor and delivery; continuous fetal monitoring.
- Expectant management of labor; encourage position changes and ambulation as tolerated.
- Offer neuraxial analgesia when requested.
- GBS negative: no intrapartum antibiotic prophylaxis indicated.
- Anticipate spontaneous vaginal delivery.`);

  add('NT-HP-IOL', `ADMISSION H&P — INDUCTION OF LABOR

Date / time: Day of admission, 06:30
Patient: 31 yo G1P0 at 39w0d
Reason for admission: induction of labor; indication: chronic hypertension on labetalol

HISTORY
Chief complaint: Scheduled induction of labor
History of present illness: Scheduled for induction at 39w0d for chronic hypertension controlled on labetalol. No contractions, membranes intact, good fetal movement. Home blood pressures 130s/80s.
Contractions: none
Membrane status: intact  Time of rupture: n/a  Fluid: n/a
Vaginal bleeding: none
Fetal movement: present
Prenatal care: began at 8 weeks, 13 visits  Prenatal labs: blood type/Rh A positive, antibody screen negative, rubella immune, HBsAg negative, HIV negative, syphilis nonreactive, GBS negative
Past obstetric history: none; nulliparous
Past medical / surgical history: chronic hypertension diagnosed before pregnancy
Medications: labetalol 200 mg PO twice daily, prenatal vitamin  Allergies: no known drug allergies
Social history: married; no tobacco, alcohol, or drug use

EXAM
Vitals: BP 134/84  HR 80  T 36.7 °C  RR 16  SpO2 99%
General: well appearing, no headache or visual changes
Abdomen / fundus: gravid, cephalic presentation, estimated fetal weight 3300 g
Fetal heart rate / monitoring: category I tracing, baseline 135, moderate variability
Cervical exam: dilation 1 cm, effacement 50 %, station -3, presentation cephalic

ASSESSMENT AND PLAN
31 yo G1P0 at 39w0d admitted for induction of labor for chronic hypertension.
- Cervical ripening with misoprostol followed by oxytocin, then artificial rupture of membranes when appropriate.
- Continuous fetal monitoring.
- Continue labetalol; check BP every 4 hours and more often if elevated.
- Preeclampsia labs on admission: CBC with platelets, creatinine, AST/ALT, urine protein/creatinine.
- Counsel on induction process, pain options, and indications for cesarean.`);

  add('NT-HP-PEC', `ADMISSION H&P — PREECLAMPSIA

Date / time: Day of admission, 14:20
Patient: 34 yo G1P0 at 35w4d
Reason for admission: hypertensive disorder of pregnancy, preeclampsia with severe features

HISTORY
Chief complaint: Elevated blood pressure and headache
History of present illness: Sent from clinic with BP 168/112, repeated 164/110. Reports a frontal headache for 6 hours not relieved by acetaminophen. No visual changes, no RUQ or epigastric pain, no dyspnea. Good fetal movement.
Contractions: irregular, mild
Membrane status: intact  Time of rupture: n/a  Fluid: n/a
Vaginal bleeding: none
Fetal movement: present
Prenatal care: began at 10 weeks, 11 visits  Prenatal labs: blood type/Rh B positive, antibody screen negative, rubella immune, HBsAg negative, HIV negative, syphilis nonreactive, GBS negative
Past obstetric history: none; nulliparous
Past medical / surgical history: none
Medications: prenatal vitamin  Allergies: no known drug allergies
Social history: lives with partner; no tobacco, alcohol, or drug use
Severe features (headache, visual changes, RUQ/epigastric pain, dyspnea): persistent headache present; no visual changes, RUQ/epigastric pain, or dyspnea

EXAM
Vitals: BP 166/110  HR 92  T 36.9 °C  RR 18  SpO2 98%
General: alert, uncomfortable with headache, no respiratory distress
Abdomen / fundus: gravid, cephalic, no RUQ or epigastric tenderness
Fetal heart rate / monitoring: category I tracing, baseline 145, moderate variability
Cervical exam: dilation 1 cm, effacement 30 %, station -3, presentation cephalic
Labs: CBC with platelets 188,000, creatinine 0.8, AST 24  ALT 20, urine protein/creatinine 0.6

ASSESSMENT AND PLAN
34 yo G1P0 at 35w4d with preeclampsia with severe features (persistent headache, severe-range BP).
- Confirm severe-range BP within 15 min; treat BP ≥160/110 within 30–60 min of confirmation.
- Start magnesium sulfate for seizure prophylaxis; do not delay.
- Give antenatal corticosteroids since delivery is planned before 37w.
- Continuous fetal monitoring; strict intake and output.
- Plan delivery now that mother is stabilized; route by obstetric indication.
- Repeat severe-feature labs every 6–12 hours while on magnesium.`);

  add('NT-HP-CS', `ADMISSION H&P — SCHEDULED CESAREAN

Date / time: Day of admission, 06:00
Patient: 33 yo G3P2 at 39w1d
Reason for admission: scheduled cesarean; indication: 2 prior cesareans, declines trial of labor

HISTORY
Chief complaint: Scheduled repeat cesarean
History of present illness: Presents for scheduled repeat cesarean at 39w1d. No contractions, membranes intact, good fetal movement.
Contractions: none
Membrane status: intact  Time of rupture: n/a  Fluid: n/a
Vaginal bleeding: none
Fetal movement: present
Prenatal care: began at 9 weeks, 12 visits  Prenatal labs: blood type/Rh O negative, antibody screen negative, rubella immune, HBsAg negative, HIV negative, syphilis nonreactive, GBS negative
Past obstetric history: 2 prior low transverse cesareans
Past medical / surgical history: 2 prior cesareans
Medications: prenatal vitamin  Allergies: no known drug allergies
Social history: married; no tobacco, alcohol, or drug use

EXAM
Vitals: BP 116/70  HR 78  T 36.6 °C  RR 16  SpO2 99%
General: well appearing, no distress
Abdomen / fundus: gravid, cephalic presentation, well-healed Pfannenstiel scar
Fetal heart rate / monitoring: category I tracing, baseline 140
Cervical exam: not performed
NPO since: midnight
Prior cesarean(s): 2, both low transverse

ASSESSMENT AND PLAN
33 yo G3P2 at 39w1d for scheduled repeat cesarean.
- Proceed with repeat cesarean; consent signed, time-out before incision.
- Cefazolin within 60 min before incision.
- Spinal anesthesia planned.
- Rh negative: cord blood type and antibody screen; RhIG if newborn Rh positive.
- Postoperative VTE prophylaxis per risk assessment.`);

  add('NT-HP-SROM', `ADMISSION H&P — TERM SROM

Date / time: Day of admission, 09:15
Patient: 26 yo G1P0 at 39w5d
Reason for admission: term prelabor rupture of membranes

HISTORY
Chief complaint: Fluid leakage
History of present illness: Reports a gush of clear fluid at 06:30 this morning, followed by continued leaking. No contractions. Good fetal movement.
Contractions: none
Membrane status: ruptured  Time of rupture: 06:30  Fluid: clear
Vaginal bleeding: none
Fetal movement: present
Prenatal care: began at 11 weeks, 10 visits  Prenatal labs: blood type/Rh A negative, antibody screen negative, rubella immune, HBsAg negative, HIV negative, syphilis nonreactive, GBS positive
Past obstetric history: none; nulliparous
Past medical / surgical history: none
Medications: prenatal vitamin  Allergies: no known drug allergies
Social history: single; no tobacco, alcohol, or drug use

EXAM
Vitals: BP 112/68  HR 84  T 36.8 °C  RR 16  SpO2 99%
General: well appearing
Abdomen / fundus: gravid, cephalic, estimated fetal weight 3300 g
Fetal heart rate / monitoring: category I tracing, baseline 140, moderate variability
Cervical exam: pooling of clear fluid, positive nitrazine and ferning; digital exam deferred

ASSESSMENT AND PLAN
26 yo G1P0 at 39w5d with term prelabor rupture of membranes.
- Admit; fetal monitoring.
- GBS positive: start penicillin G intrapartum prophylaxis.
- Offer induction of labor with oxytocin; discuss expectant management and time since rupture.
- Limit vaginal exams; monitor for fever.`);

  add('NT-HP-PTL', `ADMISSION H&P — PRETERM LABOR / PPROM

Date / time: Day of admission, 22:40
Patient: 29 yo G2P1 at 31w2d
Reason for admission: preterm labor / PPROM, PPROM

HISTORY
Chief complaint: Fluid leakage
History of present illness: Reports leaking clear fluid since 18:00 today. Mild irregular cramping. Good fetal movement. No bleeding, no fever.
Contractions: irregular, mild
Membrane status: ruptured  Time of rupture: 18:00  Fluid: clear
Vaginal bleeding: none
Fetal movement: present
Prenatal care: began at 10 weeks, 9 visits  Prenatal labs: blood type/Rh O positive, antibody screen negative, rubella immune, HBsAg negative, HIV negative, syphilis nonreactive, GBS negative
Past obstetric history: 1 prior spontaneous vaginal delivery at term
Past medical / surgical history: none
Medications: prenatal vitamin  Allergies: no known drug allergies
Social history: married; no tobacco, alcohol, or drug use

EXAM
Vitals: BP 110/66  HR 90  T 36.9 °C  RR 16  SpO2 99%
General: well appearing, afebrile
Abdomen / fundus: gravid, cephalic, soft, nontender
Fetal heart rate / monitoring: category I tracing, baseline 150, moderate variability
Cervical exam: sterile speculum exam with pooling of clear fluid, positive nitrazine and ferning; cervix appears closed

ASSESSMENT AND PLAN
29 yo G2P1 at 31w2d with PPROM.
- Admit for inpatient expectant management (latency).
- Latency antibiotics: ampicillin 2 g IV every 6 h for 48 h, then amoxicillin PO for 5 days, plus azithromycin 1 g PO once (no amoxicillin-clavulanate; stop at 7 days).
- Antenatal corticosteroids: betamethasone 12 mg IM, 2 doses 24 h apart.
- Magnesium sulfate for fetal neuroprotection if delivery becomes imminent at or before 32w0d.
- GBS culture; monitor for infection (fever, uterine tenderness, fetal tachycardia).
- Deliver for labor, infection, nonreassuring fetal status, or at 34w0d.`);

  // ---------- Progress notes ----------
  add('NT-PN-LABOR', `LABOR PROGRESS NOTE

Date / time: Hospital day 1, 12:00
Patient: 28 yo G2P1 at 39w3d

SUBJECTIVE
Contractions: regular, every 2–3 min  Pain control: epidural, comfortable
Membrane status: ruptured  Fluid: clear
Fetal movement: present

OBJECTIVE
Vitals: BP 120/74  HR 86  T 36.9 °C
Fetal heart rate: baseline 140, variability moderate, accelerations present, decelerations none, category I
Contractions: 4 in 10 min, toco  MVUs: n/a
Oxytocin: 8 milliunits/min
Cervical exam: 7 cm / 100 % / 0 station, position OA at 12:00
Prior exam: 5 cm / 90 % / -1 station at 08:30

ASSESSMENT AND PLAN
28 yo G2P1 at 39w3d in active labor, progressing.
- Continue oxytocin titration for adequate contractions.
- Continue continuous fetal monitoring.
- Reassess cervix in 2–4 hours or sooner if urge to push.`);

  add('NT-PN-PPVD', `POSTPARTUM PROGRESS NOTE — VAGINAL DELIVERY

Date / time: Postpartum day 1, 08:00
Postpartum day: 1 after vaginal delivery on the previous day

SUBJECTIVE
Pain: mild perineal discomfort  Pain control: ibuprofen and acetaminophen, adequate
Bleeding / lochia: moderate, less than a pad per hour
Voiding: voiding without difficulty  Flatus / bowel function: passing flatus
Ambulation: walking in halls
Feeding: breast, latch improving with lactation support
Headache, visual changes, RUQ/epigastric pain, dyspnea, leg pain/swelling: none
Mood: good, bonding well with newborn

OBJECTIVE
Vitals: BP 116/72  HR 76  T 36.8 °C  RR 16
Breasts: soft, nipples intact
Fundus: firm, at umbilicus
Lochia: moderate rubra
Perineum / laceration repair: 2nd-degree repair intact, no swelling or hematoma
Lower extremities: no edema, no calf tenderness
Labs: Hgb 11.2  Hct 33.8  Other: none

ASSESSMENT AND PLAN
Postpartum day 1 after uncomplicated spontaneous vaginal delivery, recovering well.
- Continue routine postpartum care and lactation support.
VTE prophylaxis: early ambulation; no pharmacologic prophylaxis indicated
Rh status / RhIG: Rh positive, RhIG not indicated
Rubella immunity / MMR: immune  Tdap: received this pregnancy
Depression screen result / follow-up: EPDS 4, negative; routine follow-up
BP follow-up: 7–10 days  Date: at postpartum visit
Warning signs reviewed: yes  Signs: heavy bleeding, fever, severe headache, visual changes, RUQ/epigastric pain, dyspnea, chest pain, leg swelling/pain, wound concerns, mood changes
Contraception plan: progestin-only pill, discussed
Anticipated discharge: today if newborn cleared`);

  add('NT-PN-PPCS', `POSTPARTUM PROGRESS NOTE — CESAREAN DELIVERY

Date / time: Postpartum day 1, 08:15
Postpartum day: 1 after cesarean delivery on the previous day

SUBJECTIVE
Pain: incisional pain, controlled  Pain control: scheduled ibuprofen and acetaminophen, occasional oxycodone
Bleeding / lochia: moderate
Voiding: Foley removed this morning, voiding adequately  Flatus / bowel function: passing flatus
Ambulation: up in chair and walking with assistance
Feeding: both, breastfeeding with supplementation
Headache, visual changes, RUQ/epigastric pain, dyspnea, leg pain/swelling: none
Mood: good

OBJECTIVE
Vitals: BP 122/76  HR 80  T 36.9 °C  RR 16
Breasts: soft
Fundus: firm, at umbilicus
Lochia: moderate rubra
Incision: Pfannenstiel, dressing clean, dry, intact
Lower extremities: SCDs on while in bed, no calf tenderness
Labs: Hgb 10.4  Hct 31.5  Other: none

ASSESSMENT AND PLAN
Postpartum day 1 after repeat cesarean, recovering as expected.
- Advance diet, encourage ambulation, multimodal pain control.
VTE prophylaxis: SCDs until ambulating well (pharmacologic: start ≥12 h after neuraxial anesthesia or ≥4 h after epidural catheter removal, whichever is later; post-cesarean COVID-19: ≥10 days after discharge; post-cesarean symptomatic influenza: in hospital until discharge)
Rh status / RhIG: Rh negative, newborn Rh positive, RhIG given
Rubella immunity / MMR: nonimmune; MMR given postpartum  Tdap: given postpartum
Depression screen result / follow-up: PHQ-9 3, negative; routine follow-up
BP follow-up: 7–10 days  Date: at postpartum visit
Warning signs reviewed: yes  Signs: heavy bleeding, fever, severe headache, visual changes, RUQ/epigastric pain, dyspnea, chest pain, leg swelling/pain, wound concerns, mood changes
Contraception plan: desires bilateral tubal sterilization; deferred to interval, contraception discussed
Anticipated discharge: postpartum day 2`);

  // ---------- Delivery notes ----------
  add('NT-DN-SVD', `VAGINAL DELIVERY NOTE — SPONTANEOUS VAGINAL DELIVERY

Date of delivery: Day of delivery  Time of delivery: 15:42
Pre-delivery diagnosis: 39w3d, G2P1, active labor
Post-delivery diagnosis: 39w3d, G2P2, spontaneous vaginal delivery of liveborn female, 2nd-degree laceration
Attending: attending obstetrician  Assistant(s): labor nurse
Anesthesia: epidural

LABOR
Onset: spontaneous  Indication: n/a
Rupture of membranes: spontaneous at 01:45  Fluid: clear
Oxytocin: none
Complete dilation: 13:30  Time pushing: 2 h 12 min

DELIVERY
Infant: liveborn, female
Presentation / position: cephalic OA
Nuchal cord: loose ×1, reduced
Shoulder dystocia: no
Vacuum or forceps: none (spontaneous)

PLACENTA
Delivery: spontaneous  Time: 15:47
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 2nd degree
Repair: 3-0 Vicryl in layers, hemostasis achieved

BLOOD LOSS
QBL: 320 mL  Uterotonics: oxytocin 20 units in IV fluids after delivery

NEWBORN
Weight: 3380 g  Apgars: 8 at 1 min, 9 at 5 min
Cord gases (if obtained): not obtained
Pediatrics present: no  Disposition: to mother

COMPLETION
Complications: none
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
Uncomplicated spontaneous vaginal delivery.
- Routine postpartum care; monitor bleeding and fundus.
- Perineal care; ice packs, NSAIDs as needed.`);

  add('NT-DN-KIWI', `VAGINAL DELIVERY NOTE — KIWI VACUUM EXTRACTION

Date of delivery: Day of delivery  Time of delivery: 18:20
Pre-delivery diagnosis: 40w1d, G1P0, second stage of labor, prolonged second stage
Post-delivery diagnosis: 40w1d, G1P1, vacuum-assisted vaginal delivery of liveborn male
Attending: attending obstetrician  Assistant(s): labor nurse
Anesthesia: epidural

LABOR
Onset: induced  Indication: post-term
Rupture of membranes: artificial  Fluid: clear
Oxytocin: yes, augmentation
Complete dilation: 14:50  Time pushing: 3 h 30 min

DELIVERY
Infant: liveborn, male
Presentation / position: cephalic OA
Nuchal cord: none
Shoulder dystocia: no
Indication for vacuum: prolonged second stage, maternal exhaustion
Estimated fetal weight (EFW): 3500 g  Maternal pelvis: adequate
Prerequisites: fully dilated yes, membranes ruptured yes, head engaged yes, position known yes (OA), station +2, bladder emptied yes, anesthesia yes, consent yes (verbal)
Device: Kiwi vacuum  Cup placement: over flexion point
Station: low  Traction: with contractions
Number of pulls: 2  Pop-offs: 0  Total application time: 4 min
Descent with pulls: progressive descent with each pull
Outcome: successful
Neonatal team notified: yes  Scalp: chignon, no laceration

PLACENTA
Delivery: spontaneous  Time: 18:26
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 2nd degree
Repair: 3-0 Vicryl in layers

BLOOD LOSS
QBL: 380 mL  Uterotonics: oxytocin

NEWBORN
Weight: 3520 g  Apgars: 8 at 1 min, 9 at 5 min
Cord gases (if obtained): arterial pH 7.24, base deficit 4
Pediatrics present: yes  Disposition: to mother

COMPLETION
Complications: none
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
Successful low vacuum-assisted vaginal delivery for prolonged second stage.
- Routine postpartum care; monitor for bleeding.
- Newborn observation for scalp findings and jaundice.`);

  add('NT-DN-FORCEPS', `VAGINAL DELIVERY NOTE — FORCEPS-ASSISTED

Date of delivery: Day of delivery  Time of delivery: 02:35
Pre-delivery diagnosis: 39w6d, G1P0, second stage of labor, nonreassuring fetal status
Post-delivery diagnosis: 39w6d, G1P1, forceps-assisted vaginal delivery of liveborn female
Attending: attending obstetrician  Assistant(s): labor nurse
Anesthesia: epidural

LABOR
Onset: spontaneous  Indication: n/a
Rupture of membranes: spontaneous  Fluid: clear
Oxytocin: none
Complete dilation: 23:50  Time pushing: 2 h 45 min

DELIVERY
Infant: liveborn, female
Presentation / position: cephalic OA
Nuchal cord: none
Shoulder dystocia: no
Indication for forceps: nonreassuring fetal status, recurrent late decelerations
Estimated fetal weight (EFW): 3300 g  Maternal pelvis: adequate
Prerequisites: fully dilated yes, membranes ruptured yes, head engaged yes, position known yes (OA), station +3, bladder emptied yes, anesthesia yes, consent yes (verbal)
Forceps type: Simpson  Application: cephalic, bimalar-biparietal
Station: low  Traction: with contractions
Number of pulls / tractions: 2  Rotation: none
Outcome: successful
Neonatal team notified: yes  Facial / scalp findings: mild forceps marks on cheeks, resolved

PLACENTA
Delivery: spontaneous  Time: 02:40
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 2nd degree
Repair: 3-0 Vicryl in layers

BLOOD LOSS
QBL: 400 mL  Uterotonics: oxytocin

NEWBORN
Weight: 3290 g  Apgars: 7 at 1 min, 9 at 5 min
Cord gases (if obtained): arterial pH 7.21, base deficit 5
Pediatrics present: yes  Disposition: to mother

COMPLETION
Complications: none
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
Successful low forceps-assisted vaginal delivery for nonreassuring fetal status.
- Routine postpartum care.
- Newborn observation.`);

  add('NT-DN-VBAC', `VAGINAL DELIVERY NOTE — VBAC

Date of delivery: Day of delivery  Time of delivery: 11:05
Pre-delivery diagnosis: 39w2d, G2P1, 1 prior cesarean, trial of labor after cesarean
Post-delivery diagnosis: 39w2d, G2P2, vaginal birth after cesarean, liveborn male
Attending: attending obstetrician  Assistant(s): labor nurse
Anesthesia: epidural

LABOR
Onset: spontaneous  Indication: n/a
Rupture of membranes: spontaneous  Fluid: clear
Oxytocin: none
Complete dilation: 10:10  Time pushing: 55 min

DELIVERY
Infant: liveborn, male
Presentation / position: cephalic OA
Nuchal cord: none
Shoulder dystocia: no
Prior cesarean(s): 1  Prior uterine incision: low transverse
TOLAC counseling documented: yes, risks and benefits discussed, consent signed
Continuous monitoring: yes, throughout labor
Signs of rupture during labor: none

PLACENTA
Delivery: spontaneous  Time: 11:10
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 1st degree
Repair: 3-0 Vicryl

BLOOD LOSS
QBL: 300 mL  Uterotonics: oxytocin

NEWBORN
Weight: 3450 g  Apgars: 9 at 1 min, 9 at 5 min
Cord gases (if obtained): not obtained
Pediatrics present: no  Disposition: to mother

COMPLETION
Complications: none
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
Successful VBAC.
- Routine postpartum care; monitor for bleeding and abdominal pain.`);

  add('NT-DN-SD', `VAGINAL DELIVERY NOTE — SHOULDER DYSTOCIA

Date of delivery: Day of delivery  Time of delivery: 07:14
Pre-delivery diagnosis: 40w0d, G3P2, second stage of labor, suspected LGA
Post-delivery diagnosis: 40w0d, G3P3, spontaneous vaginal delivery complicated by shoulder dystocia, liveborn male
Attending: attending obstetrician  Assistant(s): labor nurses, charge nurse
Anesthesia: epidural

LABOR
Onset: spontaneous  Indication: n/a
Rupture of membranes: spontaneous  Fluid: clear
Oxytocin: none
Complete dilation: 06:20  Time pushing: 54 min

DELIVERY
Infant: liveborn, male
Presentation / position: cephalic OA
Nuchal cord: none
Shoulder dystocia: yes — see shoulder dystocia note

SHOULDER DYSTOCIA
Time of head delivery: 07:12  Time of body delivery: 07:14  Head-to-body interval: 2 min
Anterior shoulder: right
Help called: 07:12, additional nurses and neonatal team  Pediatrics / neonatal team present: yes, at delivery
Maneuvers in order (with time of each): McRoberts 07:12; suprapubic pressure 07:13; delivery of posterior arm 07:14
Anesthesia called: yes
Fundal pressure: not used
Episiotomy for delivery: none
Newborn exam: arm movement symmetric, clavicle intact, other no bruising
Cord gases: arterial pH 7.19  base deficit 6; venous pH 7.28

PLACENTA
Delivery: spontaneous  Time: 07:19
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 2nd degree
Repair: 3-0 Vicryl in layers

BLOOD LOSS
QBL: 450 mL  Uterotonics: oxytocin

NEWBORN
Weight: 4210 g  Apgars: 6 at 1 min, 9 at 5 min
Cord gases (if obtained): arterial pH 7.19, venous pH 7.28
Pediatrics present: yes  Disposition: to mother

COMPLETION
Complications: shoulder dystocia, resolved with maneuvers
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
Shoulder dystocia resolved with McRoberts, suprapubic pressure, and delivery of the posterior arm.
- Newborn exam for brachial plexus injury and clavicle fracture; monitor glucose.
- Maternal monitoring for hemorrhage and lacerations.
- Debrief with patient and team; document times.`);

  add('NT-DN-3RD', `VAGINAL DELIVERY NOTE — SPONTANEOUS VAGINAL DELIVERY WITH 3RD-DEGREE LACERATION

Date of delivery: Day of delivery  Time of delivery: 20:10
Pre-delivery diagnosis: 39w4d, G1P0, second stage of labor
Post-delivery diagnosis: 39w4d, G1P1, spontaneous vaginal delivery, 3rd-degree laceration (3b)
Attending: attending obstetrician  Assistant(s): labor nurse
Anesthesia: epidural

LABOR
Onset: spontaneous  Indication: n/a
Rupture of membranes: spontaneous  Fluid: clear
Oxytocin: none
Complete dilation: 18:30  Time pushing: 1 h 40 min

DELIVERY
Infant: liveborn, female
Presentation / position: cephalic OA
Nuchal cord: none
Shoulder dystocia: no

3RD-DEGREE LACERATION REPAIR
Classification: 3b
Structures involved: perineal skin, vaginal mucosa, perineal muscles, more than 50% of external anal sphincter; internal sphincter and anal mucosa intact
Anesthesia for repair: epidural reinforced  Setting: delivery room
Lighting / exposure: adequate lighting, good exposure with assistant retraction
Rectal exam before repair: sphincter defect confirmed, anal mucosa intact
Anal mucosa repair (if involved): n/a, intact
Internal anal sphincter: intact
External anal sphincter: end-to-end  Suture: 3-0 Vicryl
Perineal muscles: reapproximated with 3-0 Vicryl  Vaginal mucosa: 3-0 Vicryl running  Skin: 3-0 Vicryl subcuticular
Rectal exam after repair: repair intact, no suture through rectal mucosa
Antibiotics: cefazolin 2 g IV single dose  (single-dose cephalosporin, or clindamycin + gentamicin)
Postpartum bowel regimen / counseling: docusate twice daily, hydration, high-fiber diet; counsel on pelvic floor symptoms
Follow-up: postpartum visit at 2–6 weeks; pelvic floor physical therapy if symptoms

PLACENTA
Delivery: spontaneous  Time: 20:15
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 3rd degree
Repair: as above

BLOOD LOSS
QBL: 420 mL  Uterotonics: oxytocin

NEWBORN
Weight: 3410 g  Apgars: 8 at 1 min, 9 at 5 min
Cord gases (if obtained): not obtained
Pediatrics present: no  Disposition: to mother

COMPLETION
Complications: 3rd-degree laceration, repaired
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
3b perineal laceration repaired.
- Bowel regimen, perineal care, follow-up as above.`);

  add('NT-DN-4TH', `VAGINAL DELIVERY NOTE — SPONTANEOUS VAGINAL DELIVERY WITH 4TH-DEGREE LACERATION

Date of delivery: Day of delivery  Time of delivery: 04:25
Pre-delivery diagnosis: 40w2d, G1P0, second stage of labor
Post-delivery diagnosis: 40w2d, G1P1, spontaneous vaginal delivery, 4th-degree laceration
Attending: attending obstetrician  Assistant(s): labor nurse, assistant surgeon
Anesthesia: epidural

LABOR
Onset: induced  Indication: elective
Rupture of membranes: artificial  Fluid: clear
Oxytocin: yes
Complete dilation: 02:40  Time pushing: 1 h 45 min

DELIVERY
Infant: liveborn, male
Presentation / position: cephalic OA
Nuchal cord: none
Shoulder dystocia: no

4TH-DEGREE LACERATION REPAIR
Classification: 4th degree (includes anal mucosa)
Structures involved: anal mucosa, internal and external anal sphincter, perineal muscles, vaginal mucosa, perineal skin
Anesthesia for repair: epidural reinforced  Setting: OR
Lighting / exposure: adequate lighting in OR, exposure with retractors and assistant
Rectal exam before repair: defect through anal sphincter and anal mucosa confirmed
Anal mucosa repair (if involved): 4-0 Vicryl running, repaired
Internal anal sphincter: identified and reapproximated with 3-0 Vicryl
External anal sphincter: overlapping  Suture: 3-0 PDS
Perineal muscles: reapproximated with 3-0 Vicryl  Vaginal mucosa: 3-0 Vicryl running  Skin: 3-0 Vicryl subcuticular
Rectal exam after repair: repair intact, no suture through rectal mucosa
Antibiotics: cefazolin 2 g IV single dose  (single-dose cephalosporin, or clindamycin + gentamicin)
Postpartum bowel regimen / counseling: docusate twice daily, hydration, high-fiber diet; counsel on flatal and fecal incontinence symptoms
Follow-up: postpartum visit at 2 weeks, pelvic floor physical therapy referral

PLACENTA
Delivery: spontaneous  Time: 04:30
Appearance: intact  Cord: 3-vessel

PERINEUM
Episiotomy: none
Lacerations: 4th degree
Repair: as above

BLOOD LOSS
QBL: 480 mL  Uterotonics: oxytocin

NEWBORN
Weight: 3700 g  Apgars: 8 at 1 min, 9 at 5 min
Cord gases (if obtained): not obtained
Pediatrics present: no  Disposition: to mother

COMPLETION
Complications: 4th-degree laceration, repaired
Maternal condition: stable  Disposition: postpartum unit

ASSESSMENT AND PLAN
4th-degree perineal laceration repaired in OR.
- Bowel regimen, perineal care, follow-up as above.`);

  // ---------- Operative & procedure notes ----------
  add('NT-OP-CS', `OPERATIVE NOTE — CESAREAN

Date of surgery: Day of surgery  Start time: 16:05  End time: 16:52
Preoperative diagnosis: 40w3d, G1P0, first-stage arrest
Postoperative diagnosis: 40w3d, G1P1, primary cesarean for first-stage arrest, liveborn female
Procedure: primary cesarean delivery
Surgeon: attending obstetrician  Assistant(s): assistant surgeon
Anesthesia: epidural  Anesthesia provider: obstetric anesthesia team
Indication: first-stage arrest
Consent: signed  Time-out: completed
Skin prep: chlorhexidine  Vaginal prep: povidone-iodine
Antibiotics: cefazolin 2 g IV before incision, plus azithromycin 500 mg IV  VTE prophylaxis: SCDs

CESAREAN DECISION (primary / NTSV)
Dating criteria / EDD: LMP consistent with first-trimester ultrasound
Labor onset: induced  Time: previous day, 07:00
Rupture of membranes: artificial, previous day 22:10  Oxytocin started: previous day 11:30
Dilation at decision: 6 cm  Station: -2
Arrest criteria met: first-stage arrest: ≥6 cm, ruptured membranes, no change ≥4 h adequate contractions or ≥6 h inadequate with oxytocin; no cervical change for 4 h with adequate contractions (MVUs >200)
Second stage duration: n/a  Operative vaginal delivery considered: n/a, not fully dilated
Fetal heart rate / resuscitation: category II, responsive to position change and fluids
Decision criterion: first-stage arrest at 6 cm

FINDINGS
Gestational age: 40w3d  Presentation: cephalic  Other: none

PROCEDURE
Skin incision: Pfannenstiel
Prior uterine scar: n/a
Uterine incision: low transverse
Bladder flap: created
Extension: none
Delivery of infant: atraumatic  at 16:20; liveborn, female
Placenta: spontaneous  Appearance: intact  Cord: 3-vessel
Uterine tone after delivery: firm after oxytocin
Adnexa: normal bilaterally
Tubal sterilization (if done, separate consent): not performed

CLOSURE
Uterus: 2 layers  Suture: 0 Vicryl
Fascia: 0 Vicryl  Subcutaneous: not closed  Skin: suture, 4-0 Monocryl subcuticular
Cord gases (if obtained): arterial pH 7.26  Newborn: weight 3620 g, Apgars 8 / 9
Estimated blood loss: 700 mL  QBL: 680 mL  Fluids: 1800 mL  Blood products: none
Urine output: 250 mL
Specimens: placenta to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, then postpartum unit

ASSESSMENT AND PLAN
Primary cesarean for first-stage arrest.
- Routine post-cesarean care; multimodal pain control.
- VTE prophylaxis with SCDs; pharmacologic prophylaxis per risk.`);

  add('NT-OP-CSHYST', `OPERATIVE NOTE — CESAREAN HYSTERECTOMY

Date of surgery: Day of surgery  Start time: 09:30  End time: 12:05
Preoperative diagnosis: 36w2d, G4P3, 3 prior cesareans, suspected placenta accreta spectrum
Postoperative diagnosis: 36w2d, G4P4, placenta accreta, cesarean hysterectomy, liveborn male
Procedure: cesarean delivery with hysterectomy (total)
Surgeon: attending obstetrician  Assistant(s): gynecologic oncologist, assistant surgeon
Anesthesia: general  Anesthesia provider: obstetric anesthesia team
Indication: placenta accreta spectrum
Consent: signed  Time-out: completed
Skin prep: chlorhexidine  Vaginal prep: povidone-iodine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Delivery of infant: through fundal classical incision  at 09:48
Cord gases (if obtained): arterial pH 7.27  Newborn: weight 2780 g, Apgars 7 / 9, disposition NICU for prematurity
Indication for hysterectomy: placenta accreta spectrum
Measures tried before hysterectomy: placenta left in situ, cord ligated, hysterotomy closed
Placenta findings: anterior previa with invasion into myometrium, no serosal involvement
Ovaries: conserved
Ureters / bladder: bladder dissected off lower segment; ureters identified and preserved  Cystoscopy: efflux from both ureteral orifices
Vaginal cuff: closed with 0 Vicryl
Transfusion / MTP: 4 units PRBC, 2 units FFP
Estimated blood loss: 2200 mL  QBL: 2150 mL  Fluids: 4000 mL  Blood products: 4 units PRBC, 2 units FFP
Urine output: 400 mL
Specimens: uterus, cervix, and placenta to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: ICU for monitoring

ASSESSMENT AND PLAN
Cesarean hysterectomy for placenta accreta spectrum.
- ICU monitoring, serial labs, VTE prophylaxis when hemostasis secure.`);

  add('NT-OP-SDC', `OPERATIVE NOTE — SUCTION DILATION & CURETTAGE

Date of surgery: Day of surgery  Start time: 10:15  End time: 10:32
Preoperative diagnosis: early pregnancy loss at 9w0d, missed abortion
Postoperative diagnosis: early pregnancy loss, suction dilation and curettage completed
Procedure: suction dilation and curettage
Surgeon: attending obstetrician  Assistant(s): circulating nurse
Anesthesia: MAC  Anesthesia provider: anesthesia team
Indication: missed abortion, patient chose surgical management
Consent: signed  Time-out: completed
Vaginal prep: povidone-iodine
Antibiotics: doxycycline 200 mg PO preprocedure  VTE prophylaxis: SCDs
Ultrasound findings: intrauterine gestational sac, no fetal cardiac activity
Cervical preparation: misoprostol  Dilation: to 9 mm
Cannula size: 9 mm  Suction: electric suction  Sharp curettage: gentle check curettage
Products of conception identified: yes, villi seen
Uterotonics: oxytocin 20 units in IV fluids
RhIG: not indicated, Rh positive
Estimated blood loss: 50 mL  Fluids: 500 mL  Blood products: none
Urine output: not catheterized
Specimens: products of conception to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, discharge home same day

ASSESSMENT AND PLAN
Uncomplicated suction D&C for early pregnancy loss.
- Discharge instructions, warning signs, contraception counseling, follow-up in 2 weeks.`);

  add('NT-OP-PPDC', `OPERATIVE NOTE — POSTPARTUM RETAINED PRODUCTS D&C

Date of surgery: Day of surgery  Start time: 13:40  End time: 14:00
Preoperative diagnosis: postpartum day 8, delayed postpartum hemorrhage, suspected retained products of conception
Postoperative diagnosis: retained products of conception, removed by suction curettage
Procedure: suction curettage for retained products of conception
Surgeon: attending obstetrician  Assistant(s): assistant surgeon
Anesthesia: MAC  Anesthesia provider: anesthesia team
Indication: delayed postpartum hemorrhage with retained products on ultrasound
Consent: signed  Time-out: completed
Vaginal prep: povidone-iodine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Days postpartum: 8  Delivery route: vaginal
Imaging: ultrasound with echogenic intrauterine material 3.2 cm with vascularity
Preprocedure QBL (cumulative): 600 mL
Cannula size: 12 mm  Ultrasound guidance: yes  Sharp curettage: none
Tissue removed: placental tissue  Uterotonics: oxytocin, methylergonovine  Intrauterine device for bleeding: not needed
Estimated blood loss: 250 mL  Fluids: 1000 mL  Blood products: none
Urine output: 200 mL
Specimens: products of conception to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, then postpartum unit

ASSESSMENT AND PLAN
Suction curettage for retained products with delayed postpartum hemorrhage.
- Monitor bleeding, CBC, uterotonics as needed.`);

  add('NT-OP-ECT', `OPERATIVE NOTE — LAPAROSCOPY FOR ECTOPIC PREGNANCY

Date of surgery: Day of surgery  Start time: 21:10  End time: 22:00
Preoperative diagnosis: right tubal ectopic pregnancy, 7w1d by LMP
Postoperative diagnosis: right tubal ectopic pregnancy, unruptured, right salpingectomy
Procedure: laparoscopy, salpingectomy for ectopic pregnancy
Surgeon: attending obstetrician  Assistant(s): assistant surgeon
Anesthesia: general  Anesthesia provider: anesthesia team
Indication: ectopic pregnancy, patient chose surgical management
Consent: signed  Time-out: completed
Skin prep: chlorhexidine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Entry: Veress needle at umbilicus  Port placement: 5 mm umbilical, two 5 mm lower quadrant ports
Findings: ectopic location ampulla  side right  size 3 cm  ruptured no  hemoperitoneum 50 mL
Contralateral tube: normal  Ovaries: normal bilaterally
Procedure performed: right salpingectomy with bipolar cautery and scissors  Conversion to laparotomy: no
RhIG: given, Rh negative
Estimated blood loss: 75 mL  Fluids: 1200 mL  Blood products: none
Urine output: 150 mL
Specimens: right fallopian tube to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, discharge home same day or next morning

ASSESSMENT AND PLAN
Laparoscopic right salpingectomy for unruptured ectopic pregnancy.
- Follow hCG if indicated; contraception counseling; follow-up in 2 weeks.`);

  add('NT-OP-VH', `OPERATIVE NOTE — VAGINAL HYSTERECTOMY

Date of surgery: Day of surgery  Start time: 08:00  End time: 09:25
Preoperative diagnosis: symptomatic uterine prolapse, stage III
Postoperative diagnosis: symptomatic uterine prolapse, stage III
Procedure: vaginal hysterectomy without salpingectomy
Surgeon: attending gynecologist  Assistant(s): assistant surgeon
Anesthesia: general  Anesthesia provider: anesthesia team
Indication: symptomatic pelvic organ prolapse
Consent: signed  Time-out: completed
Vaginal prep: povidone-iodine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Exam under anesthesia: stage III uterine prolapse, anterior and posterior wall descent
Technique: circumferential cervical incision, anterior and posterior cul-de-sac entered, uterosacral and cardinal ligaments clamped, cut, and ligated  Uterosacral / cardinal ligaments: pedicles ligated; uterosacral ligament suspension of the vaginal cuff
Adnexa: conserved
Cuff closure: 0 Vicryl  Cystoscopy: efflux from both ureteral orifices
Uterine weight: 95 g
Estimated blood loss: 150 mL  Fluids: 1200 mL  Blood products: none
Urine output: 200 mL
Specimens: uterus to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, then inpatient unit

ASSESSMENT AND PLAN
Uncomplicated vaginal hysterectomy with vault suspension.
- Early ambulation, voiding trial, VTE prophylaxis.`);

  add('NT-OP-TAH', `OPERATIVE NOTE — ABDOMINAL HYSTERECTOMY

Date of surgery: Day of surgery  Start time: 07:45  End time: 09:30
Preoperative diagnosis: symptomatic fibroid uterus, enlarged to 18-week size
Postoperative diagnosis: symptomatic fibroid uterus
Procedure: abdominal hysterectomy with salpingectomy
Surgeon: attending gynecologist  Assistant(s): assistant surgeon
Anesthesia: general  Anesthesia provider: anesthesia team
Indication: symptomatic fibroids with heavy bleeding, failed medical management
Consent: signed  Time-out: completed
Skin prep: chlorhexidine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Incision: Pfannenstiel
Findings: enlarged fibroid uterus, normal ovaries bilaterally
Technique: round ligaments divided, retroperitoneal spaces developed, uterine vessels ligated, cardinal and uterosacral ligaments divided, cervix removed
Adnexa: conserved; bilateral salpingectomy performed
Vaginal cuff / cervical stump: cuff closed with 0 Vicryl
Ureters: identified and preserved bilaterally
Estimated blood loss: 300 mL  Fluids: 1500 mL  Blood products: none
Urine output: 250 mL
Specimens: uterus, cervix, and bilateral fallopian tubes to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, then inpatient unit

ASSESSMENT AND PLAN
Uncomplicated abdominal hysterectomy.
- Multimodal pain control, early ambulation, VTE prophylaxis.`);

  add('NT-OP-TORSLAP', `OPERATIVE NOTE — LAPAROSCOPY FOR ADNEXAL TORSION

Date of surgery: Day of surgery  Start time: 19:20  End time: 20:05
Preoperative diagnosis: suspected right adnexal torsion
Postoperative diagnosis: right ovarian torsion with dermoid cyst
Procedure: laparoscopy for adnexal torsion
Surgeon: attending gynecologist  Assistant(s): assistant surgeon
Anesthesia: general  Anesthesia provider: anesthesia team
Indication: acute pelvic pain, ultrasound concerning for torsion
Consent: signed  Time-out: completed
Skin prep: chlorhexidine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Entry: Veress needle at umbilicus  Port placement: umbilical 10 mm, two 5 mm lower quadrant ports
Findings: side right  Structure involved ovary  Number of twists 2  Appearance before detorsion: enlarged, dusky, congested
Detorsion: ovary untwisted with atraumatic graspers  Appearance after detorsion: reperfusion with improved color over 10 min
Ovary preserved: yes  Cystectomy / other: right ovarian cystectomy of dermoid cyst
Conversion to laparotomy: no
Estimated blood loss: 50 mL  Fluids: 1000 mL  Blood products: none
Urine output: 150 mL
Specimens: right ovarian cyst to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, discharge home next day

ASSESSMENT AND PLAN
Right ovarian torsion detorsed, ovary preserved, cystectomy performed.
- Pain control, follow-up in 2 weeks.`);

  add('NT-OP-TORSOPEN', `OPERATIVE NOTE — LAPAROTOMY FOR ADNEXAL TORSION

Date of surgery: Day of surgery  Start time: 23:05  End time: 00:10
Preoperative diagnosis: suspected left adnexal torsion, large adnexal mass
Postoperative diagnosis: left adnexal torsion, large benign ovarian cyst
Procedure: laparotomy for adnexal torsion
Surgeon: attending gynecologist  Assistant(s): assistant surgeon
Anesthesia: general  Anesthesia provider: anesthesia team
Indication: acute pelvic pain with large adnexal mass
Consent: signed  Time-out: completed
Skin prep: chlorhexidine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Incision: Pfannenstiel
Findings: side left  Structure involved both  Number of twists 3  Appearance before detorsion: enlarged, dark, edematous
Detorsion: adnexa untwisted  Appearance after detorsion: partial reperfusion, ovary viable
Ovary preserved: yes  Cystectomy / other: left ovarian cystectomy
Reason for laparotomy: large adnexal mass not suitable for laparoscopic removal
Estimated blood loss: 150 mL  Fluids: 1400 mL  Blood products: none
Urine output: 200 mL
Specimens: left ovarian cyst to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, then inpatient unit

ASSESSMENT AND PLAN
Left adnexal torsion detorsed by laparotomy, ovary preserved.
- Pain control, early ambulation, VTE prophylaxis.`);

  add('NT-OP-OOPH', `OPERATIVE NOTE — LAPAROSCOPY FOR OOPHORECTOMY

Date of surgery: Day of surgery  Start time: 11:30  End time: 12:20
Preoperative diagnosis: persistent left ovarian cyst, 7 cm
Postoperative diagnosis: benign-appearing left ovarian cyst
Procedure: laparoscopic salpingo-oophorectomy, side left
Surgeon: attending gynecologist  Assistant(s): assistant surgeon
Anesthesia: general  Anesthesia provider: anesthesia team
Indication: persistent ovarian cyst in a postmenopausal patient
Consent: signed  Time-out: completed
Skin prep: chlorhexidine
Antibiotics: cefazolin 2 g IV  VTE prophylaxis: SCDs
Entry: Veress needle at umbilicus  Port placement: umbilical 10 mm, two 5 mm ports
Findings: left ovary with 7 cm simple cyst, right adnexa normal, uterus normal
Procedure: left salpingo-oophorectomy with vessel-sealing device  Specimen retrieval: in endoscopic bag through umbilical port
Conversion to laparotomy: no
Estimated blood loss: 40 mL  Fluids: 900 mL  Blood products: none
Urine output: 150 mL
Specimens: left ovary and tube to pathology
Drains / packing: none
Counts: sponges correct, needles correct, instruments correct
Complications: none
Condition: stable  Disposition: recovery, discharge home same day

ASSESSMENT AND PLAN
Uncomplicated laparoscopic left salpingo-oophorectomy.
- Discharge instructions, follow-up for pathology results.`);

  add('NT-OP-BAKRI', `PROCEDURE NOTE — BAKRI BALLOON TAMPONADE

Date: Day of procedure  Time placed: 17:35
Indication: postpartum hemorrhage due to uterine atony  QBL at placement: 1450 mL
Uterotonics before placement (drug, dose, route, time): oxytocin 30 units IV infusion 17:05; methylergonovine 0.2 mg IM 17:10; carboprost 250 mcg IM 17:16; misoprostol 800 mcg PR 17:22
Tranexamic acid: 1 g IV  Time given: 17:18
Measures tried before placement: uterine massage, bimanual compression, uterotonics, exam for lacerations and retained tissue
Route: vaginal  Placement: balloon placed through the cervix into the uterus under ultrasound guidance
Balloon fill volume: 400 mL
Vaginal packing: vaginal packing placed to hold balloon  Traction: none
Response / bleeding after placement: bleeding controlled within minutes
Antibiotics: cefazolin 2 g IV  Plan for removal: remove after 12–24 h if bleeding remains controlled; deflate gradually
Blood products / MTP: 2 units PRBC
Labs: CBC Hgb 8.6, fibrinogen 310 mg/dL, coagulation studies PT/INR and PTT normal
Debrief: team debrief completed after stabilization
Complications: none

ASSESSMENT AND PLAN
Postpartum hemorrhage from atony controlled with Bakri balloon tamponade.
- Pit+2 response completed; monitor bleeding, vitals, urine output; repeat labs.`);

  add('NT-OP-JADA', `PROCEDURE NOTE — JADA SYSTEM

Date: Day of procedure  Time placed: 05:50
Indication: postpartum hemorrhage due to atony  QBL at placement: 1300 mL
Uterotonics before placement (drug, dose, route, time): oxytocin 30 units IV infusion 05:20; methylergonovine 0.2 mg IM 05:26; carboprost 250 mcg IM 05:32
Tranexamic acid: 1 g IV  Time given: 05:34
Measures tried before placement: uterine massage, bimanual compression, uterotonics, laceration and retained tissue excluded
Placement: vaginal  Cervical seal: created
Vacuum applied: low-level intrauterine vacuum connected
Blood evacuated: 250 mL  Time to control: 3 min
Uterotonics continued: oxytocin infusion continued
Plan for removal: leave in place at least 1 h after bleeding control, then discontinue vacuum and remove
Blood products / MTP: none
Labs: CBC Hgb 9.1, fibrinogen 340 mg/dL, coagulation studies normal
Debrief: team debrief completed
Complications: none

ASSESSMENT AND PLAN
Postpartum hemorrhage from atony controlled with JADA vacuum-induced uterine tamponade.
- Pit+2 response completed; monitor bleeding, vitals, urine output; repeat labs.`);
  const api = { items: S, byId: id => S.find(s => s.id === id) || null,
    BANNER: 'GENERIC SAMPLE — No patient data loaded. Verify and edit every clinical detail before signing in the chart.' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NoteSamples = api;
})(typeof self !== 'undefined' ? self : this);
