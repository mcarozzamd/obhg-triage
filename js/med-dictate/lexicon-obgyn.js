/* med-dictate/lexicon-obgyn.js — Curated OB/GYN specialty dictation lexicon (200+ real mishearings).
 * Registers the "obgyn" pack with window.MedDictate (or exports for Node/CommonJS). */
(function (root, factory) {
  const pack = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pack;
    try {
      const core = require('./core.js');
      if (core && core.registerPack) core.registerPack('obgyn', pack);
    } catch (_) {}
  } else {
    root.MedDictateObgyn = pack;
    if (root.MedDictate && root.MedDictate.registerPack) {
      root.MedDictate.registerPack('obgyn', pack);
    }
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const phrases = [
    // --- Uterotonics & Induction Agents ---
    { from: 'cite o tech', to: 'Cytotec', rule: 'drug' },
    { from: 'site o tech', to: 'Cytotec', rule: 'drug' },
    { from: 'side of tech', to: 'Cytotec', rule: 'drug' },
    { from: 'side o tech', to: 'Cytotec', rule: 'drug' },
    { from: 'sigh to tech', to: 'Cytotec', rule: 'drug' },
    { from: 'sight of tech', to: 'Cytotec', rule: 'drug' },
    { from: 'cytotek', to: 'Cytotec', rule: 'drug' },
    { from: 'cyto tech', to: 'Cytotec', rule: 'drug' },
    { from: 'cytotech', to: 'Cytotec', rule: 'drug' },
    { from: 'me so prostol', to: 'misoprostol', rule: 'drug' },
    { from: 'miso prostol', to: 'misoprostol', rule: 'drug' },
    { from: 'me so', to: 'miso', rule: 'drug' },

    { from: 'pit o sin', to: 'pitocin', rule: 'drug' },
    { from: 'pit to sin', to: 'pitocin', rule: 'drug' },
    { from: 'pit oh sin', to: 'pitocin', rule: 'drug' },
    { from: 'petocin', to: 'pitocin', rule: 'drug' },
    { from: 'pitosen', to: 'pitocin', rule: 'drug' },
    { from: 'pitocin taken', to: 'pitocin', rule: 'drug' },
    { from: 'pit taken', to: 'pitocin', rule: 'drug' },
    { from: 'pitted', to: 'pitocin', rule: 'drug' },
    { from: 'oxy tosin', to: 'oxytocin', rule: 'drug' },
    { from: 'oxytosin', to: 'oxytocin', rule: 'drug' },

    { from: 'method gene', to: 'Methergine', rule: 'drug' },
    { from: 'method jean', to: 'Methergine', rule: 'drug' },
    { from: 'meth er gene', to: 'Methergine', rule: 'drug' },
    { from: 'meth a gene', to: 'Methergine', rule: 'drug' },
    { from: 'mother gene', to: 'Methergine', rule: 'drug' },
    { from: 'methergin', to: 'Methergine', rule: 'drug' },
    { from: 'methyl ergonovine', to: 'methylergonovine', rule: 'drug' },

    { from: 'him a bait', to: 'Hemabate', rule: 'drug' },
    { from: 'hem a bait', to: 'Hemabate', rule: 'drug' },
    { from: 'hem abate', to: 'Hemabate', rule: 'drug' },
    { from: 'hema bait', to: 'Hemabate', rule: 'drug' },
    { from: 'hemo bait', to: 'Hemabate', rule: 'drug' },
    { from: 'him abate', to: 'Hemabate', rule: 'drug' },
    { from: 'carbo prost', to: 'carboprost', rule: 'drug' },

    { from: 'tranexamic acid', to: 'TXA', rule: 'drug', quiet: true },
    { from: 'trans examic', to: 'tranexamic', rule: 'drug' },
    { from: 'tran examic', to: 'tranexamic', rule: 'drug' },
    { from: 't x a', to: 'TXA', rule: 'drug' },

    { from: 'dino prostone', to: 'dinoprostone', rule: 'drug' },
    { from: 'serve a dill', to: 'Cervidil', rule: 'drug' },
    { from: 'cerva dill', to: 'Cervidil', rule: 'drug' },
    { from: 'cervidyl', to: 'Cervidil', rule: 'drug' },

    // --- Antihypertensives, Magnesium, Tocolytics, Steroids ---
    { from: 'mag so 4', to: 'MgSO4', rule: 'drug' },
    { from: 'mag s o 4', to: 'MgSO4', rule: 'drug' },
    { from: 'mag sulfate', to: 'magnesium', rule: 'drug', quiet: true },
    { from: 'magnesium sulfate', to: 'magnesium', rule: 'drug', quiet: true },
    { from: 'maggie', to: 'magnesium', rule: 'drug' },

    { from: 'lab et al', to: 'labetalol', rule: 'drug' },
    { from: 'la beta lol', to: 'labetalol', rule: 'drug' },
    { from: 'labetolol', to: 'labetalol', rule: 'drug' },
    { from: 'la bet a lol', to: 'labetalol', rule: 'drug' },

    { from: 'high dral a zine', to: 'hydralazine', rule: 'drug' },
    { from: 'hydro la zine', to: 'hydralazine', rule: 'drug' },
    { from: 'hydralizine', to: 'hydralazine', rule: 'drug' },
    { from: 'high dra la zine', to: 'hydralazine', rule: 'drug' },

    { from: 'nigh fed a peen', to: 'nifedipine', rule: 'drug' },
    { from: 'knife ed a peen', to: 'nifedipine', rule: 'drug' },
    { from: 'nifedapine', to: 'nifedipine', rule: 'drug' },
    { from: 'pro cardia', to: 'Procardia', rule: 'drug' },

    { from: 'tur but a lean', to: 'terbutaline', rule: 'drug' },
    { from: 'ter but a lean', to: 'terbutaline', rule: 'drug' },
    { from: 'terbutiline', to: 'terbutaline', rule: 'drug' },

    { from: 'beta meth a zone', to: 'betamethasone', rule: 'drug' },
    { from: 'beta methasone', to: 'betamethasone', rule: 'drug' },
    { from: 'betamethazone', to: 'betamethasone', rule: 'drug' },
    { from: 'cell a stone', to: 'Celestone', rule: 'drug' },

    // --- Antibiotics & Immunoglobulins ---
    { from: 'an sef', to: 'Ancef', rule: 'drug' },
    { from: 'ant sef', to: 'Ancef', rule: 'drug' },
    { from: 'sef a zolin', to: 'cefazolin', rule: 'drug' },
    { from: 'amp a sillin', to: 'ampicillin', rule: 'drug' },
    { from: 'amp i cillin', to: 'ampicillin', rule: 'drug' },
    { from: 'gent a mycin', to: 'gentamicin', rule: 'drug' },
    { from: 'genta mycin', to: 'gentamicin', rule: 'drug' },
    { from: 'clinda mycin', to: 'clindamycin', rule: 'drug' },
    { from: 'azithro mycin', to: 'azithromycin', rule: 'drug' },
    { from: 'pen g', to: 'Pen G', rule: 'drug' },
    { from: 'penicillin g', to: 'Pen G', rule: 'drug', quiet: true },
    { from: 'row gam', to: 'RhoGAM', rule: 'drug' },
    { from: 'ro gam', to: 'RhoGAM', rule: 'drug' },
    { from: 'rogam', to: 'RhoGAM', rule: 'drug' },
    { from: 'rogham', to: 'RhoGAM', rule: 'drug' },
    { from: 'row gram', to: 'RhoGAM', rule: 'drug' },
    { from: 'lovenox', to: 'enoxaparin', rule: 'drug', quiet: true },
    { from: 'love a nox', to: 'Lovenox', rule: 'drug' },

    // --- OB/GYN Clinical Acronyms & Monitoring ---
    { from: 'cat one', to: 'Cat I', rule: 'fhr' },
    { from: 'cat 1', to: 'Cat I', rule: 'fhr' },
    { from: 'category one', to: 'Cat I', rule: 'fhr' },
    { from: 'category 1', to: 'Cat I', rule: 'fhr' },
    { from: 'cat two', to: 'Cat II', rule: 'fhr' },
    { from: 'cat to', to: 'Cat II', rule: 'fhr' },
    { from: 'cat 2', to: 'Cat II', rule: 'fhr' },
    { from: 'category two', to: 'Cat II', rule: 'fhr' },
    { from: 'category to', to: 'Cat II', rule: 'fhr' },
    { from: 'category 2', to: 'Cat II', rule: 'fhr' },
    { from: 'cat three', to: 'Cat III', rule: 'fhr' },
    { from: 'cat 3', to: 'Cat III', rule: 'fhr' },
    { from: 'category three', to: 'Cat III', rule: 'fhr' },
    { from: 'category 3', to: 'Cat III', rule: 'fhr' },

    { from: 'pee prom', to: 'PPROM', rule: 'rom' },
    { from: 'p prom', to: 'PPROM', rule: 'rom' },
    { from: 'p p r o m', to: 'PPROM', rule: 'rom' },
    { from: 'pea prom', to: 'PPROM', rule: 'rom' },
    { from: 'ess rom', to: 'SROM', rule: 'rom' },
    { from: 's rom', to: 'SROM', rule: 'rom' },
    { from: 's r o m', to: 'SROM', rule: 'rom' },
    { from: 'shrom', to: 'SROM', rule: 'rom' },
    { from: 'a rom', to: 'AROM', rule: 'rom' },
    { from: 'a r o m', to: 'AROM', rule: 'rom' },
    { from: 'ay rom', to: 'AROM', rule: 'rom' },
    { from: 'p r o m', to: 'PROM', rule: 'rom' },

    { from: 'n t s v', to: 'NTSV', rule: 'ob' },
    { from: 'nt sv', to: 'NTSV', rule: 'ob' },
    { from: 'i u f d', to: 'IUFD', rule: 'ob' },
    { from: 'i u g r', to: 'IUGR', rule: 'ob' },
    { from: 'f g r', to: 'FGR', rule: 'ob' },
    { from: 'toe lack', to: 'TOLAC', rule: 'ob' },
    { from: 'to lack', to: 'TOLAC', rule: 'ob' },
    { from: 'tolac', to: 'TOLAC', rule: 'ob', quiet: true },
    { from: 'v back', to: 'VBAC', rule: 'ob' },
    { from: 'vee back', to: 'VBAC', rule: 'ob' },
    { from: 'v bac', to: 'VBAC', rule: 'ob', quiet: true },
    { from: 'l t c s', to: 'LTCS', rule: 'ob' },
    { from: 's v d', to: 'SVD', rule: 'ob' },
    { from: 'o b e d', to: 'OBED', rule: 'ob' },
    { from: 'ob ed', to: 'OBED', rule: 'ob' },
    { from: 'i o l', to: 'IOL', rule: 'ob' },
    { from: 'p p h', to: 'PPH', rule: 'ob' },
    { from: 'm t p', to: 'MTP', rule: 'ob' },
    { from: 'e b l', to: 'EBL', rule: 'ob' },
    { from: 'q b l', to: 'QBL', rule: 'ob' },
    { from: 'e f w', to: 'EFW', rule: 'ob' },
    { from: 'n s t', to: 'NST', rule: 'ob' },
    { from: 'b p p', to: 'BPP', rule: 'ob' },
    { from: 'a f i', to: 'AFI', rule: 'ob' },
    { from: 'd v p', to: 'DVP', rule: 'ob' },
    { from: 'i u p c', to: 'IUPC', rule: 'ob' },
    { from: 'f s e', to: 'FSE', rule: 'ob' },
    { from: 'g d m', to: 'GDM', rule: 'ob' },
    { from: 'c h t n', to: 'cHTN', rule: 'ob' },
    { from: 'g h t n', to: 'GHTN', rule: 'ob' },
    { from: 'p a s', to: 'PAS', rule: 'ob' },
    { from: 'p p d', to: 'PPD', rule: 'ob' },
    { from: 'p o d', to: 'POD', rule: 'ob' },

    // --- Labs, Conditions, Procedures ---
    { from: 'clay hauer betke', to: 'Kleihauer-Betke', rule: 'lab' },
    { from: 'clay hauer', to: 'Kleihauer-Betke', rule: 'lab' },
    { from: 'clay howard betke', to: 'Kleihauer-Betke', rule: 'lab' },
    { from: 'kleihauer betke', to: 'Kleihauer-Betke', rule: 'lab' },
    { from: 'kleihauer', to: 'Kleihauer-Betke', rule: 'lab' },
    { from: 'u p c r', to: 'uPCR', rule: 'lab' },
    { from: 'upcr', to: 'uPCR', rule: 'lab', quiet: true },

    { from: 'pre eclampsia', to: 'preeclampsia', rule: 'dx', quiet: true },
    { from: 'pre e', to: 'preeclampsia', rule: 'dx', quiet: true },
    { from: 'pre-e', to: 'preeclampsia', rule: 'dx', quiet: true },
    { from: 'pre ee', to: 'preeclampsia', rule: 'dx' },
    { from: 'pree', to: 'preeclampsia', rule: 'dx' },
    { from: 'preeclamsia', to: 'preeclampsia', rule: 'dx' },
    { from: 'pec with severe features', to: 'PEC w/ SF', rule: 'dx', quiet: true },
    { from: 'pec without severe features', to: 'PEC w/o SF', rule: 'dx', quiet: true },
    { from: 'help syndrome', to: 'HELLP syndrome', rule: 'dx' },
    { from: 'corey o', to: 'chorio', rule: 'dx' },
    { from: 'corio', to: 'chorio', rule: 'dx' },
    { from: 'chorio amnionitis', to: 'chorioamnionitis', rule: 'dx' },
    { from: 'abruptio', to: 'abruption', rule: 'dx' },
    { from: 'a creta', to: 'accreta', rule: 'dx' },
    { from: 'sir clage', to: 'cerclage', rule: 'proc' },
    { from: 'sir collage', to: 'cerclage', rule: 'proc' },
    { from: 'serclage', to: 'cerclage', rule: 'proc' },
    { from: 'maconium', to: 'meconium', rule: 'ob' },
    { from: 'meconium stained', to: 'meconium-stained', rule: 'ob', quiet: true },
    { from: 'breach', to: 'breech', rule: 'ob' },
    { from: 'sef alic', to: 'cephalic', rule: 'ob' },
    { from: 'a face ment', to: 'effacement', rule: 'ob' },
    { from: 'cooke balloon', to: 'Cook balloon', rule: 'proc' },
    { from: 'cooke catheter', to: 'Cook catheter', rule: 'proc' },
    { from: 'foley bulb', to: 'Foley bulb', rule: 'proc', quiet: true },
    { from: 'ja da', to: 'JADA', rule: 'proc' },
    { from: 'jada system', to: 'JADA', rule: 'proc', quiet: true },
    { from: 'back ree', to: 'Bakri', rule: 'proc' },
    { from: 'bakery balloon', to: 'Bakri balloon', rule: 'proc' },
    { from: 'b lynch', to: 'B-Lynch', rule: 'proc' },
    { from: 'bee lynch', to: 'B-Lynch', rule: 'proc' },

    // --- Epidural / GBS / Delivery mishearings ---
    { from: 'happy', to: 'epidural', rule: 'analgesia' },
    { from: 'eppy', to: 'epidural', rule: 'analgesia' },
    { from: 'eppie', to: 'epidural', rule: 'analgesia' },
    { from: 'e p i', to: 'epidural', rule: 'analgesia' },
    { from: 'jee bee ess', to: 'GBS', rule: 'lab' },
    { from: 'g b s', to: 'GBS', rule: 'lab' },
    { from: 'gbs pause', to: 'GBS positive', rule: 'lab' },
    { from: 'gbs paws', to: 'GBS positive', rule: 'lab' },
    { from: 'gbs neck', to: 'GBS negative', rule: 'lab' },
    { from: 'see section', to: 'cesarean', rule: 'delivery' },
    { from: 'sea section', to: 'cesarean', rule: 'delivery' },
    { from: 'see sections', to: 'cesarean', rule: 'delivery' },
    { from: 'ap gar', to: 'Apgar', rule: 'ob' },
    { from: 'app gar', to: 'Apgar', rule: 'ob' },
    { from: 'shoulder dis tocia', to: 'shoulder dystocia', rule: 'ob' },
    { from: 'cord pro lapse', to: 'cord prolapse', rule: 'ob' },
    { from: 'uterine rup ture', to: 'uterine rupture', rule: 'ob' },
    { from: 'massive transfusion', to: 'MTP', rule: 'ob', quiet: true },
    { from: 'group b strep', to: 'GBS', rule: 'lab', quiet: true },
    { from: 'situs tech', to: 'Cytotec', rule: 'drug' },
    { from: 'cyto tec', to: 'Cytotec', rule: 'drug' },
    { from: 'sight o tech', to: 'Cytotec', rule: 'drug' },
    { from: 'pit oh sin', to: 'pitocin', rule: 'drug' },
    { from: 'pito sin', to: 'pitocin', rule: 'drug' },
    { from: 'pitocin drip', to: 'pitocin', rule: 'drug', quiet: true },
    { from: 'sir vidil', to: 'Cervidil', rule: 'drug' },
    { from: 'servidil', to: 'Cervidil', rule: 'drug' },
    { from: 'cervadil', to: 'Cervidil', rule: 'drug' },
    { from: 'method gene', to: 'Methergine', rule: 'drug' },
    { from: 'methergine', to: 'Methergine', rule: 'drug', quiet: true },
    { from: 'hema bate', to: 'Hemabate', rule: 'drug' },
    { from: 'hemabait', to: 'Hemabate', rule: 'drug' },
    { from: 'txa', to: 'TXA', rule: 'drug', quiet: true },
    { from: 'tran examic acid', to: 'TXA', rule: 'drug' },
    { from: 'labetalol', to: 'labetalol', rule: 'drug', quiet: true },
    { from: 'la beta lol', to: 'labetalol', rule: 'drug' },
    { from: 'hydra lazine', to: 'hydralazine', rule: 'drug' },
    { from: 'hydralazine', to: 'hydralazine', rule: 'drug', quiet: true },
    { from: 'nifedi pine', to: 'nifedipine', rule: 'drug' },
    { from: 'procardia', to: 'Procardia', rule: 'drug', quiet: true },
    { from: 'mag sulfate', to: 'magnesium', rule: 'drug' },
    { from: 'magnesium sulf', to: 'magnesium', rule: 'drug' },
    { from: 'beta methazone', to: 'betamethasone', rule: 'drug' },
    { from: 'bay ta meth a sone', to: 'betamethasone', rule: 'drug' },
    { from: 'penicillin', to: 'penicillin', rule: 'drug', quiet: true },
    { from: 'pen a cillin', to: 'penicillin', rule: 'drug' },
    { from: 'ampi cillin', to: 'ampicillin', rule: 'drug' },
    { from: 'ancef', to: 'Ancef', rule: 'drug', quiet: true },
    { from: 'ann sef', to: 'Ancef', rule: 'drug' },
    { from: 'genta micin', to: 'gentamicin', rule: 'drug' },
    { from: 'clindamycin', to: 'clindamycin', rule: 'drug', quiet: true },
    { from: 'rho gam', to: 'RhoGAM', rule: 'drug' },
    { from: 'misoprostol', to: 'misoprostol', rule: 'drug', quiet: true },
    { from: 'dino prost', to: 'dinoprostone', rule: 'drug' },
    { from: 'terbutaline', to: 'terbutaline', rule: 'drug', quiet: true },
    { from: 'new bain', to: 'Nubain', rule: 'drug' },
    { from: 'nu bain', to: 'Nubain', rule: 'drug' },
    { from: 'nubane', to: 'Nubain', rule: 'drug' },
    { from: 'nubain', to: 'Nubain', rule: 'drug', quiet: true },
    { from: 'stay dol', to: 'Stadol', rule: 'drug' },
    { from: 'sta dol', to: 'Stadol', rule: 'drug' },
    { from: 'stadol', to: 'Stadol', rule: 'drug', quiet: true },
    { from: 'fentanyl', to: 'fentanyl', rule: 'drug', quiet: true },
    { from: 'fen tanyl', to: 'fentanyl', rule: 'drug' },
    { from: 'fentanol', to: 'fentanyl', rule: 'drug' }
  ];

  const patterns = [
    { re: /\b(?:strong|serum)\b(?=\s+(?:at\s+)?\d)/gi, to: 'SROM', rule: 'rom' },
    { re: /\bGBS\s*(?:pause|paws)\b/gi, to: 'GBS positive', rule: 'lab' },
    // v90: dictation can glue ROM to GBS ("AROMGBS").
    { re: /\b(AROM|SROM|PROM|PPROM)\s*GBS\b/gi, to: (m, k) => k.toUpperCase() + ' GBS', rule: 'rom' },
    { re: /\bGBS\s*(?:neck)\b/gi, to: 'GBS negative', rule: 'lab' },
    // --- v89 (31 Dec 2026): real-world iPhone Audio Recap mishearings (Moonshine/Whisper) ---
    { re: /\bspace\s+in\s+is\b/gi, to: 'patient is', rule: 'ob' },
    // Labetalol
    { re: /\b(?:the\s+)?(?:batalaw|battalaw|batala|batalaw's|baytalol|labetalaw|lebetalol|labetolol|labetalon)\b/gi, to: 'labetalol', rule: 'drug' },
    { re: /\b(?:la|le|luh)\s+bet\s+a\s+(?:lol|law|lol's)\b/gi, to: 'labetalol', rule: 'drug' },
    { re: /\b(?:the\s+)?beta\s+(?:law|lol)\b(?=\s+\d|\s+(?:mg|milligrams?)\b)/gi, to: 'labetalol', rule: 'drug' },
    { re: /\b(?:the\s+)?beta\s+(?:law|lol)\b/gi, to: (m, ...a) => {
        const full = a[a.length - 1], off = a[a.length - 2];
        const ctx = full.slice(Math.max(0, off - 60), off) + ' ' + full.slice(off, off + m.length + 60);
        return /\b(?:chtn|htn|hypertension|mg|milligrams?|po|bid|tid|pobid|labetalol|bp|pressures?)\b/i.test(ctx) ? 'labetalol' : m;
      }, rule: 'drug' },
    // Dose units
    { re: /\b(\d+(?:\.\d+)?)\s+milligrams?\b/gi, to: (m, n) => n + ' mg', rule: 'dose', quiet: true },
    { re: /\b(\d+(?:\.\d+)?)\s+micrograms?\b/gi, to: (m, n) => n + ' mcg', rule: 'dose', quiet: true },
    // Route + frequency run-togethers (IVPB and IVP are left alone)
    { re: /\bPO(BID|TID|QID|PRN)\b/gi, to: (m, f) => 'PO ' + f.toUpperCase(), rule: 'dose' },
    { re: /\bPOQ(\d{1,2})H\b/gi, to: (m, h) => 'PO q' + h + 'h', rule: 'dose' },
    { re: /\bIVQ(\d{1,2})H\b/gi, to: (m, h) => 'IV q' + h + 'h', rule: 'dose' },
    { re: /\b(PO|IV)\s+(bid|tid|qid|prn)\b/gi, to: (m, r, f) => r.toUpperCase() + ' ' + f.toUpperCase(), rule: 'dose', quiet: true },
    { re: /\b(PO|IV)\s+q\s*(\d{1,2})\s*h(?:rs?|ours?)?\b/gi, to: (m, r, h) => r.toUpperCase() + ' q' + h + 'h', rule: 'dose', quiet: true },
    { re: /\b(PO|IV)\s+(?:b\s*i\s*d|bee\s+eye\s+dee)\b/gi, to: (m, r) => r.toUpperCase() + ' BID', rule: 'dose' },
    // ROM Plus / AmniSure
    { re: /\b(?:wrong|rom|ram|rome|rohm|rhom|rom's)\s+plus\b/gi, to: 'ROM Plus', rule: 'rom' },
    { re: /\bamni\s*sure\b|\bamnee\s+sure\b|\bamni\s+shore\b/gi, to: 'AmniSure', rule: 'rom' },
    // Effacement
    { re: /\b(\d{1,3})\s*%\s*(?:of\s+face|a\s+face|faced|of\s+faced|efface)\b/gi, to: (m, n) => n + '% effaced', rule: 'exam' },
    { re: /\b(\d{1,3})\s*(?:percent|per\s+cent)\s+(?:of\s+face|a\s+face|faced|effaced|efface)\b/gi, to: (m, n) => n + '% effaced', rule: 'exam' },
    { re: /\b(\d{1,3})\s*%\s+effaced\b/gi, to: (m, n) => n + '% effaced', rule: 'exam', quiet: true },
    // Epidural
    { re: /\b(?:at\s+|a\s+|the\s+)?(?:paturo|paturo's|paddural|epiduro|epi\s+dural|eppy\s+dural)\b/gi, to: (m) => (/^(?:at|a|the)\s/i.test(m) && !/^a\s+paturo/i.test(m) ? (/^a\s/i.test(m) ? 'a epidural' : 'epidural') : 'epidural'), rule: 'analgesia' },
    { re: /\b(desires|wants|requesting|requested|requests|placed|getting|has|with|for|an|the)\s+(?:an\s+|the\s+)?epidermal\b/gi, to: (m, v) => v + ' epidural', rule: 'analgesia' },
    { re: /\b(desires|wants|requesting|requested|requests|for)\s+(?:an\s+|the\s+)?(?:a\s+)?doctoral\b/gi, to: (m, v) => v + ' epidural', rule: 'analgesia' },
    // Cervix
    { re: /\b(?:her|the)\s+ex\s+of\b(?=\s+(?:\d|zero|one|two|three|four|five|six|seven|eight|nine|ten|and\b|closed|complete))/gi, to: 'cervix of', rule: 'exam' },
    { re: /\bcervics\b|\bservice\s+of\b(?=\s+\d{1,2}\s*(?:cm|centimet|%|percent))/gi, to: (m) => /^service/i.test(m) ? 'cervix of' : 'cervix', rule: 'exam' },
    // Station
    { re: /\b(?:minus|negative|neg)\s+(zero|one|two|three|four|five|[0-5])\s+station\b/gi, to: (m, n) => '-' + ({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5 }[String(n).toLowerCase()] ?? n) + ' station', rule: 'exam' },
    { re: /(?:^|\s)-\s+([0-5])\s+station\b/gi, to: (m, n) => (m.startsWith(' ') ? ' ' : '') + '-' + n + ' station', rule: 'exam', quiet: true },
  ];

  const fuzzyTerms = [
    'Methergine', 'Hemabate', 'Cytotec', 'misoprostol', 'pitocin', 'oxytocin',
    'magnesium', 'labetalol', 'hydralazine', 'nifedipine', 'terbutaline', 'betamethasone',
    'cefazolin', 'ampicillin', 'gentamicin', 'clindamycin', 'azithromycin', 'dinoprostone',
    'Cervidil', 'carboprost', 'methylergonovine', 'tranexamic', 'enoxaparin', 'RhoGAM',
    'preeclampsia', 'eclampsia', 'chorioamnionitis', 'abruption', 'accreta', 'cerclage',
    'meconium', 'cephalic', 'effacement', 'epidural', 'cesarean', 'dystocia', 'prolapse',
    'Kleihauer-Betke', 'postpartum', 'antepartum', 'gestational', 'hypertension'
  ];

  return { name: 'obgyn', version: '1.0.0', phrases: phrases, patterns: patterns, fuzzyTerms: fuzzyTerms };
}));
