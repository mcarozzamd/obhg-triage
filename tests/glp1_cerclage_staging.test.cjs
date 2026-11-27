// v46 (27 Nov 2026): GLP-1, cerclage additions, cesarean antibiotic prophylaxis, syphilis at delivery, and substance use screening at delivery.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
global.self = global;
const base = path.resolve(__dirname, '..');
const C = require('../js/content.js');
const E = require('../js/engine.js');
const D = require('../js/display-names.js');
const T = require('../codes/code_tables.js');
const V = require('../codes/validation.js');

function triage(hpi) { return E.triage(hpi, C, T, V); }
function offered(r, id) { return [r.top, ...(r.alternates || [])].some(x => x && x.id === id); }
function plain(h) { return h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' '); }

const glp = C.items.find(i => i.id === 'ANT-GLP1');
const cerclage = C.items.find(i => i.id === 'ANT-03');
const banned = /PROVISIONAL|DRAFT|v0\.1|Michael|Carozza|reviewed by|pending|UNVERIFIED|OBHG|Christus|Haycock|TEST site/i;

test('ANT-GLP1 card is present with a plain display name and no draft or personal-name text', () => {
  assert.ok(glp);
  assert.equal(glp.kind, 'card');
  assert.deepEqual(glp.flags, []);
  assert.equal(D.title('ANT-GLP1'), 'GLP-1 medicines in pregnancy and lactation');
  assert.doesNotMatch(D.title('ANT-GLP1'), /\b(?:FD|ANT|LND|SYS|GYN|GYNB|PP|ED|ALG)-[A-Z0-9]/);
  assert.doesNotMatch(glp.html + glp.text, banned);
  assert.doesNotMatch(glp.html, /\bANT-GLP1\b/);
  assert.match(plain(glp.html), /On a GLP-1 now or recently\?/);
  assert.match(plain(glp.html), /Consider stopping 1–2 months before trying to conceive/);
  assert.match(plain(glp.html), /Do not use GLP-1 receptor agonists at any point in pregnancy, except in a clinical trial/);
  assert.match(plain(glp.html), /do not use a GLP-1/i);
  assert.match(plain(glp.html), /preterm infant or a neonate/);
  assert.match(plain(glp.html), /shared decision-making may include use/);
  assert.match(plain(glp.html), /close infant weight checks/);
  assert.match(plain(glp.html), /exenatide has the shortest/);
  assert.match(plain(glp.html), /Avoid oral GLP-1s while feeding/);
  assert.match(plain(glp.html), /If not breastfeeding or chestfeeding/);
  assert.match(plain(glp.html), /2024 multisociety clinical practice guidance/);
  assert.match(plain(glp.html), /American Society of Anesthesiologists/);
  assert.match(plain(glp.html), /BOTTOM LINE/);
  // The October 2026 advisory does not say early exposure is a reason to terminate; do not invent that line.
  assert.doesNotMatch(plain(glp.html), /terminat/i);
});

test('GLP-1 named-agent HPIs top ANT-GLP1; diabetes-only HPIs do not', () => {
  const hits = [
    '28 yo G1P0 at 8 weeks, still on Ozempic',
    'postpartum day 10, asking to restart Wegovy while breastfeeding',
    'trying to conceive, on Mounjaro',
    'admitted in labor, last dulaglutide injection 3 days ago',
    'GDM, was taking semaglutide until a positive pregnancy test',
  ];
  for (const hpi of hits) {
    const r = triage(hpi);
    assert.equal(r.top && r.top.id, 'ANT-GLP1', hpi);
  }
  const diabetesOnly = triage('28 yo G1P0 at 32 weeks with A2GDM on insulin, FSBG 180');
  assert.ok(diabetesOnly.top && diabetesOnly.top.id !== 'ANT-GLP1', 'diabetes-only HPI should not top the GLP-1 card');
  assert.equal(diabetesOnly.top.id, 'ANT-05');
  assert.ok(!offered(diabetesOnly, 'ANT-GLP1'));
});

test('ANT-03 cerclage additions from ACOG Clinical Practice Guideline 12 are on the card', () => {
  assert.ok(cerclage);
  assert.equal(D.title('ANT-03'), 'Short cervix, cervical insufficiency and cerclage');
  assert.doesNotMatch(cerclage.html + cerclage.text, banned);
  assert.doesNotMatch(cerclage.html, /\bANT-03\b/);
  const h = plain(cerclage.html);
  assert.match(h, /Cervical pessary is strongly recommended against/);
  assert.match(h, /No routine serial cervical-length scans after cerclage/);
  assert.match(h, /Twin pregnancy alone is not a reason for a prophylactic stitch/);
  assert.match(h, /Adding azithromycin does not improve latency or perinatal outcomes/);
  assert.match(h, /one stitch is standard/i);
  assert.match(h, /C-STICH found no difference/);
  assert.match(h, /BOTTOM LINE/);
});

test('cerclage HPI still tops the short-cervix card', () => {
  const r = triage('30 yo G3P1 at 21 weeks with short cervix 15 mm and prior preterm birth, cerclage question');
  assert.equal(r.top && r.top.id, 'ANT-03');
});

const csabx = C.items.find(i => i.id === 'ANT-CSABX');
const syph = C.items.find(i => i.id === 'ANT-SYPH');
const sudsc = C.items.find(i => i.id === 'ANT-SUDSC');

test('ANT-CSABX card is present with a plain display name and no draft or personal-name text', () => {
  assert.ok(csabx);
  assert.equal(csabx.kind, 'card');
  assert.deepEqual(csabx.flags, []);
  assert.equal(D.title('ANT-CSABX'), 'Cesarean antibiotic prophylaxis');
  assert.doesNotMatch(D.title('ANT-CSABX'), /\b(?:FD|ANT|LND|SYS|GYN|GYNB|PP|ED|ALG)-[A-Z0-9]/);
  assert.doesNotMatch(csabx.html + csabx.text, banned);
  assert.doesNotMatch(csabx.html, /\bANT-CSABX\b/);
  const h = plain(csabx.html);
  assert.match(h, /Give antibiotic prophylaxis for every cesarean/);
  assert.match(h, /within 60 minutes before incision/);
  assert.match(h, /2 g is recommended at 80 kg or more/);
  assert.match(h, /4 hours for cefazolin/);
  assert.match(h, /greater than 1,500 mL/);
  assert.match(h, /clindamycin 900 mg plus an aminoglycoside/);
  assert.match(h, /azithromycin 500 mg IV, infused over 1 hour/);
  assert.match(h, /unscheduled \(nonelective\) cesarean/);
  assert.match(h, /Not routine for scheduled prelabor cesarean with intact membranes/);
  assert.doesNotMatch(h, /≥ ?4 h|4 hours of ruptured membranes|ROM ≥/);
  assert.match(h, /BOTTOM LINE/);
});

test('cesarean-prophylaxis HPIs top ANT-CSABX; a bare cesarean HPI does not', () => {
  const hits = [
    'G2P1 at 39 weeks, term cesarean, needs antibiotic prophylaxis, 90 kg',
    'unscheduled cesarean in labor, add azithromycin',
    'C/SOAP protocol, nonelective cesarean after ROM',
    'cesarean, cefazolin dosing, 85 kg',
  ];
  for (const hpi of hits) {
    const r = triage(hpi);
    assert.equal(r.top && r.top.id, 'ANT-CSABX', hpi + ' → ' + (r.top && r.top.id));
  }
  const bare = triage('39 yo G2P1 at 39 weeks, unscheduled cesarean for NRFHT, category II tracing');
  assert.ok(bare.top && bare.top.id !== 'ANT-CSABX', 'bare unscheduled cesarean should not top the antibiotic card, got ' + (bare.top && bare.top.id));
});

test('ANT-SYPH card is present with a plain display name and no draft or personal-name text', () => {
  assert.ok(syph);
  assert.equal(syph.kind, 'card');
  assert.deepEqual(syph.flags, []);
  assert.equal(D.title('ANT-SYPH'), 'Syphilis at delivery');
  assert.doesNotMatch(D.title('ANT-SYPH'), /\b(?:FD|ANT|LND|SYS|GYN|GYNB|PP|ED|ALG)-[A-Z0-9]/);
  assert.doesNotMatch(syph.html + syph.text, banned);
  assert.doesNotMatch(syph.html, /\bANT-SYPH\b|\bANT-STI\b/);
  const h = plain(syph.html);
  assert.match(h, /first prenatal visit/);
  assert.match(h, /Health and Safety Code §81\.090/);
  assert.match(h, /not earlier than 28 weeks/);
  assert.match(h, /Do not discharge the mother or the newborn without a documented maternal syphilis result/);
  assert.match(h, /Test after a stillbirth/);
  assert.match(h, /Benzathine penicillin G is the only effective treatment in pregnancy/);
  assert.match(h, /Never substitute Bicillin C-R/);
  assert.match(h, /Lentocilin is the current FDA-authorized imported alternative/);
  assert.match(h, /Notify pediatrics/);
  assert.match(h, /30 days or more before birth/);
  assert.match(h, /BOTTOM LINE/);
});

test('syphilis HPIs top ANT-SYPH with ANT-STI offered; HSV still tops ANT-STI', () => {
  const r = triage('28 yo G2P1 at 38 weeks, syphilis status unknown, no RPR on file');
  assert.equal(r.top && r.top.id, 'ANT-SYPH');
  assert.ok(offered(r, 'ANT-STI'));
  const rpr = triage('30 yo G1P0 at 39 weeks in labor, RPR pending');
  assert.equal(rpr.top && rpr.top.id, 'ANT-SYPH');
  const hsv = triage('25 yo G1P0 at 37 weeks with HSV, active genital lesions');
  assert.equal(hsv.top && hsv.top.id, 'ANT-STI');
  assert.notEqual(hsv.top.id, 'ANT-SYPH');
});

test('ANT-SUDSC card is present with a plain display name and no draft or personal-name text', () => {
  assert.ok(sudsc);
  assert.equal(sudsc.kind, 'card');
  assert.deepEqual(sudsc.flags, []);
  assert.equal(D.title('ANT-SUDSC'), 'Substance use screening at delivery');
  assert.doesNotMatch(D.title('ANT-SUDSC'), /\b(?:FD|ANT|LND|SYS|GYN|GYNB|PP|ED|ALG)-[A-Z0-9]/);
  assert.doesNotMatch(sudsc.html + sudsc.text, banned);
  assert.doesNotMatch(sudsc.html, /\bANT-SUDSC\b|\bANT-SUD\b/);
  const h = plain(sudsc.html);
  assert.match(h, /Screen every patient at the delivery admission with a validated verbal or written tool/);
  assert.match(h, /TAPS/);
  assert.match(h, /DAST-10/);
  assert.match(h, /universal biological testing is not recommended/);
  assert.match(h, /prespecified, written, objective criteria/);
  assert.match(h, /Lack of prenatal care alone is not, by itself, a sufficient reason/);
  assert.match(h, /informed consent first/);
  assert.match(h, /Confirm with GC\/MS or LC-MS\/MS/);
  assert.match(h, /follow CSM policy/);
  assert.match(h, /A parent’s positive drug test alone is not evidence of abuse or neglect/);
  assert.match(h, /substance use in pregnancy card/);
  assert.match(h, /BOTTOM LINE/);
});

test('screening or UDS HPIs top ANT-SUDSC; withdrawal and MOUD still top ANT-SUD', () => {
  const hits = [
    'G2 at 39 weeks admitted in labor, urine drug screen',
    'G2 at term, delivery admission, needs a substance use screening tool',
    'G2P1 at 39 weeks, delivery admission, order UDS?',
  ];
  for (const hpi of hits) {
    const r = triage(hpi);
    assert.equal(r.top && r.top.id, 'ANT-SUDSC', hpi + ' → ' + (r.top && r.top.id));
    assert.ok(offered(r, 'ANT-SUD'), 'ANT-SUD should be offered for ' + hpi);
  }
  const meth = triage('26 yo G1 at 32 weeks with methamphetamine withdrawal, sleeping all day');
  assert.equal(meth.top && meth.top.id, 'ANT-SUD');
  const moud = triage('28 yo G2P1 in labor at 39 weeks, on buprenorphine 16 mg, wants epidural');
  assert.equal(moud.top && moud.top.id, 'ANT-SUD');
});
