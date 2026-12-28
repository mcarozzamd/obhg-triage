/* Patient Education library data — OB OnCall Nurses section (production).
 * Source: /workspace/pamphlets/dex-ob-patient/v2/DRIVE_FILE_LINKS.json (Google Drive share URLs).
 * Wall policy (Michael): rack = "standard" (open rack) | "counseling" (Clinician-Present / Counseling Only)
 *   | "offrack" (clinician packet only — never on the open rack).
 * To add a handout (e.g. Doc's 4 incoming postpartum handouts once uploaded to Drive):
 *   fill in its driveUrl below and set status: "live" (or append a new object with the same fields).
 * Fields: id, title, desc (1-line patient-friendly), category (postpartum | labor | antepartum),
 *   rack, card (OB card ID), keywords[], driveUrl, status ("live" | "pending").
 */
(function (root) {
  var D = "https://drive.google.com/file/d/";
  var DATA = {
    version: "trial-2026-12-28",
    folderUrl: "https://drive.google.com/drive/folders/1VTjECXNtcO-i-z_aoSYRFxy-P4ie1z1w?usp=sharing",
    categories: [
      { id: "all", label: "All" },
      { id: "postpartum", label: "Postpartum" },
      { id: "labor", label: "Labor & Birth" },
      { id: "antepartum", label: "Antepartum" },
      { id: "clinician", label: "Clinician-Present" }
    ],
    handouts: [
      { id: "anemia", title: "Anemia", desc: "Low blood count after birth: what it means, iron, and when to call.", category: "postpartum", rack: "standard", card: "PP-02", keywords: ["iron", "low blood count", "hemoglobin", "fatigue"], driveUrl: D + "15-RyfcUjk8uY8oLnhCx0V0JqaMWJs9Hr/view", status: "live" },
      { id: "antenatal-steroids", title: "Antenatal Steroids", desc: "Steroid shots that help your baby's lungs when birth may come early.", category: "antepartum", rack: "standard", card: "ANT-06", keywords: ["betamethasone", "steroid", "lungs", "preterm"], driveUrl: D + "1EDgNIIH8zlQXAtW8GiEmXGeBGgEQCTM6/view", status: "live" },
      { id: "antenatal-testing", title: "Antenatal Testing", desc: "What nonstress tests and other baby check-ups involve before birth.", category: "antepartum", rack: "standard", card: "ANT-09", keywords: ["nst", "nonstress", "bpp", "biophysical", "monitoring"], driveUrl: D + "1qXLBJ_j9ipfQpr841zLKUq721lAOcQ5v/view", status: "live" },
      { id: "assisted-vaginal-birth", title: "Assisted Vaginal Birth", desc: "What to expect if vacuum or forceps are used to help your baby be born.", category: "labor", rack: "standard", card: "LND-07", keywords: ["vacuum", "forceps", "operative vaginal"], driveUrl: D + "1_5e5P_cWcnrFjSmB06FywJdxiYax5vwi/view", status: "live" },
      { id: "blood-clots", title: "Blood Clots", desc: "Blood clot warning signs in pregnancy and after birth, and how to lower your risk.", category: "postpartum", rack: "standard", card: "SYS-02", keywords: ["vte", "dvt", "clot", "embolism", "leg swelling"], driveUrl: D + "1-EEeTC7npRceD0NlIJvc4DRtcpQ_qZam/view", status: "live" },
      { id: "chorioamnionitis", title: "Chorioamnionitis", desc: "Infection of the bag of waters during labor: what it is and how it is treated.", category: "labor", rack: "standard", card: "LND-04", keywords: ["infection", "iai", "fever", "antibiotics"], driveUrl: D + "1WOE_G8pkwEYmJn1vzDB70f9qEMpDuPkF/view", status: "live" },
      { id: "diabetes", title: "Diabetes", desc: "Managing blood sugar in pregnancy and what it means for you and your baby.", category: "antepartum", rack: "standard", card: "ANT-05", keywords: ["gestational diabetes", "blood sugar", "glucose", "insulin"], driveUrl: D + "1JmnNxB1YVc-m4_1LS2bxni3fHJw5p43y/view", status: "live" },
      { id: "early-pregnancy-loss", title: "Early Pregnancy Loss", desc: "Understanding miscarriage, your care options, and support afterward.", category: "antepartum", rack: "standard", card: "GYN-02", keywords: ["miscarriage", "bleeding", "first trimester"], driveUrl: D + "18xotUTi66aWUnhzj1fWeaM4btv7kVLkI/view", status: "live" },
      { id: "gbs", title: "GBS", desc: "Group B strep: the screening swab and antibiotics in labor to protect your baby.", category: "labor", rack: "standard", card: "LND-05", keywords: ["group b strep", "strep", "swab", "antibiotics"], driveUrl: D + "18IqHSjhS36IMpV8lUZlmts12CFo-5pWy/view", status: "live" },
      { id: "hyperemesis", title: "Hyperemesis", desc: "Severe nausea and vomiting in pregnancy: staying hydrated and when to call.", category: "antepartum", rack: "standard", card: "ANT-08", keywords: ["nausea", "vomiting", "morning sickness", "hg"], driveUrl: D + "15Z4i9AaWQDaZerqIoHqzo95OSk4pPobh/view", status: "live" },
      { id: "labor-progress", title: "Labor Progress", desc: "How labor moves along, what is normal, and how your team supports you.", category: "labor", rack: "standard", card: "LND-02", keywords: ["slow labor", "dilation", "contractions"], driveUrl: D + "1VawNpWHR7Oh6AVxsm6GkQXeoKGhj4TNa/view", status: "live" },
      { id: "prom", title: "PROM", desc: "When your water breaks before labor: what happens next and warning signs.", category: "antepartum", rack: "standard", card: "ANT-01", keywords: ["water broke", "rupture of membranes", "pprom", "leaking fluid"], driveUrl: D + "1fBPCInVeqvLTy961q16RAaIpbo6KfR2o/view", status: "live" },
      { id: "postpartum-hemorrhage", title: "Postpartum Hemorrhage", desc: "Heavy bleeding after birth: how it is treated and warning signs at home.", category: "postpartum", rack: "standard", card: "PP-01", keywords: ["pph", "bleeding", "hemorrhage"], driveUrl: D + "1vNtlLSfiU6btEmckE-QmHC7OKRP00Gxh/view", status: "live" },
      { id: "preterm-labor", title: "Preterm Labor", desc: "Signs of labor before 37 weeks and what your care team may do.", category: "antepartum", rack: "standard", card: "ANT-02", keywords: ["preterm", "early labor", "contractions"], driveUrl: D + "1rbwQsI8irfMogVYGYFN9Jg54Zuply3Ev/view", status: "live" },
      { id: "pp-discharge-warning-signs", title: "Postpartum Discharge Warning Signs", desc: "Warning signs after you go home and when to call or come in.", category: "postpartum", rack: "standard", card: "PP-03", keywords: ["warning signs", "when to call", "discharge", "postpartum"], driveUrl: D + "13BnSsES-pUVAp2BL5xzDQTgitACgpwmS/view", status: "live" },
      { id: "cesarean-birth", title: "Cesarean Birth", desc: "What to expect with a cesarean birth and recovery afterward.", category: "labor", rack: "standard", card: "LND-09", keywords: ["c-section", "c/s", "cesarean", "incision"], driveUrl: D + "1AbHRnHyQCvEioyN0AWhRG3ZNir51Evzv/view", status: "live" },
      { id: "labor-pain-relief", title: "Labor Pain Relief", desc: "Epidural and other ways to ease labor pain, and questions to ask.", category: "labor", rack: "standard", card: "LND-10", keywords: ["epidural", "pain", "analgesia"], driveUrl: D + "1ZlsrFjnq1osxosKtQ9_Zk6zYnKjCmf4F/view", status: "live" },
      { id: "decreased-fetal-movement", title: "Decreased Fetal Movement", desc: "If your baby is moving less than usual, call L&D or come in today.", category: "antepartum", rack: "standard", card: "ANT-09", keywords: ["kick counts", "movement", "baby moving less", "dfm"], driveUrl: D + "1QKYj2rPvoSrpEB-aH3FjIEKz8gLFf1m4/view", status: "live" },
      { id: "breastfeeding-first-days", title: "Breastfeeding First Days", desc: "Getting started with feeding your newborn in the first days.", category: "postpartum", rack: "standard", card: "PP-04", keywords: ["breastfeeding", "lactation", "feeding", "latch"], driveUrl: D + "1x5PaGB6aZolBNe78sjcfXHR3Hw-eNwvB/view", status: "live" },
      { id: "rh-negative-rhogam", title: "Rh-Negative / RhoGAM", desc: "What being Rh-negative means and why the RhoGAM shot may be offered.", category: "antepartum", rack: "standard", card: "LAB-01", keywords: ["rh", "rhogam", "rhogam shot", "blood type"], driveUrl: D + "1ZLs6AMtgQN2y9jlv3j7cOOSElZZOJcBH/view", status: "live" },

      { id: "ectopic", title: "Ectopic Pregnancy", desc: "A pregnancy outside the uterus: warning signs, treatment options, and follow-up.", category: "antepartum", rack: "counseling", card: "GYN-01", keywords: ["ectopic", "tubal"], driveUrl: D + "1HGTvj58dOYBB-_ZzjuKShRoClnlG6Lp3/view", status: "live" },
      { id: "placenta-previa-accreta", title: "Placenta Previa / Accreta (PAS)", desc: "When the placenta covers the cervix or attaches too deeply: what it means for birth.", category: "antepartum", rack: "counseling", card: "ANT-07", keywords: ["previa", "accreta", "pas", "placenta"], driveUrl: D + "1idSOml42IH1U1OblQBJQJnj_1kUcW6M2/view", status: "live" },
      { id: "cerclage", title: "Cerclage", desc: "A stitch to support the cervix: why it may be offered and when to call.", category: "antepartum", rack: "counseling", card: "ANT-03", keywords: ["cerclage", "cervix", "stitch"], driveUrl: D + "1BJ73GZCRie8NMKJc3A4gJjpwghxyn1_-/view", status: "live" },
      { id: "hiv-and-birth", title: "HIV and Birth", desc: "Planning birth and protecting your baby when you are living with HIV.", category: "antepartum", rack: "counseling", card: "ANT-10", keywords: ["hiv"], driveUrl: D + "1fRTS8Tke4OEjQkrJxL6q7vCmv8h0e4Oj/view", status: "live" },
      { id: "hypertension", title: "Hypertension", desc: "High blood pressure in pregnancy: warning signs and follow-up after birth.", category: "antepartum", rack: "counseling", card: "ANT-04", keywords: ["preeclampsia", "blood pressure", "high blood pressure", "htn"], driveUrl: D + "1LRH8_bndb_miv2ziedEJue737EyLx00Q/view", status: "live" },
      { id: "cervical-ripening-iol", title: "Cervical Ripening / Induction of Labor", desc: "Ways your team may help start labor, and what to expect.", category: "labor", rack: "counseling", card: "LND-03", keywords: ["induction", "iol", "ripening", "balloon", "misoprostol"], driveUrl: D + "18Fafkp77bP4pWPRcBUakaA1BgRZQxE1q/view", status: "live" },
      { id: "fetal-heart-monitoring", title: "Fetal Heart Monitoring", desc: "How your baby's heart rate is watched during labor, and questions to ask.", category: "labor", rack: "counseling", card: "LND-01", keywords: ["fhr", "monitoring", "tracing", "heart rate"], driveUrl: D + "1_WZaUVpyFwXZr4qSbSzcmicqgHNbo3tO/view", status: "live" },
      { id: "tolac-vbac", title: "TOLAC / VBAC", desc: "Trying for a vaginal birth after a cesarean: benefits, risks, and planning.", category: "labor", rack: "counseling", card: "LND-08", keywords: ["vbac", "tolac", "trial of labor", "prior cesarean"], driveUrl: D + "1LwubCw71mtrqYXVBAHXeHIGU6Z6WpY7B/view", status: "live" },
      { id: "delivery-timing", title: "Delivery Timing", desc: "Why your team may recommend a certain time for birth.", category: "antepartum", rack: "counseling", card: "ANT-10", keywords: ["timing", "scheduled delivery", "39 weeks"], driveUrl: D + "1HEBA9zW0qCzGOiBaw_TJ52YKrEGIP6jo/view", status: "live" },
      { id: "twins-multiples", title: "Twins / Multiples", desc: "Carrying twins or more: extra check-ups, warning signs, and planning birth.", category: "antepartum", rack: "counseling", card: "ANT-10", keywords: ["twins", "multiples", "mono di", "triplets"], driveUrl: D + "1vE-euDS1taHqiB-Z18fx0dQaJWP0nkW2/view", status: "live" },

      /* Off the patient rack: post-event clinician packet only. Shown only inside the collapsed clinician note. */
      { id: "shoulder-dystocia", title: "Shoulder Dystocia", desc: "Post-event explanation for families, given by a clinician only.", category: "labor", rack: "offrack", card: "LND-06", keywords: ["shoulder"], driveUrl: D + "1BhNBh3izYnRiunmiixnBpcheR8e2yaUL/view", status: "live" },

      /* New postpartum handouts added 28 Dec 2026. */
      { id: "pp-vaginal-delivery", title: "Postpartum Vaginal Delivery", desc: "Going home after a routine vaginal birth: care, recovery, and warning signs.", category: "postpartum", rack: "standard", card: "PP-05", keywords: ["postpartum", "vaginal", "discharge"], driveUrl: "https://drive.google.com/file/d/1hNKXmVqSlPbpK5bm0NMp0N1WDkjeDbN5/view?usp=sharing", status: "live", isNew: true },
      { id: "pp-cesarean-recovery", title: "Postpartum Cesarean Recovery", desc: "Recovering after a routine scheduled cesarean: incision care and warning signs.", category: "postpartum", rack: "standard", card: "PP-06", keywords: ["postpartum", "cesarean", "c/s", "scheduled"], driveUrl: "https://drive.google.com/file/d/1vCZ5-mTnEr4jhXRuZ16cMdCRbD9hFrnN/view?usp=sharing", status: "live", isNew: true },
      { id: "pp-contraception", title: "Postpartum Contraception", desc: "Birth control options after pregnancy.", category: "postpartum", rack: "standard", card: "PP-07", keywords: ["postpartum", "contraception", "birth control"], driveUrl: "https://drive.google.com/file/d/1heM_Yfz5gAnHZRuKQPf91YTztpg2gIv_/view?usp=sharing", status: "live", isNew: true },
      { id: "pp-mood-disorders", title: "Postpartum Mood Disorders", desc: "Baby blues, postpartum depression and anxiety: signs and where to get help.", category: "postpartum", rack: "standard", card: "PP-08", keywords: ["postpartum", "mood", "depression", "anxiety"], driveUrl: "https://drive.google.com/file/d/1PuYJrQdjgLoVRA3sV7VKtVybMqLRVXh-/view?usp=sharing", status: "live", isNew: true }
    ]
  };
  root.PATIENT_EDUCATION = DATA;
  if (typeof module !== "undefined" && module.exports) module.exports = DATA;
})(typeof self !== "undefined" ? self : this);
