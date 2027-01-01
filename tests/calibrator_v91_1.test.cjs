'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const MD=require(path.join(ROOT,'js/med-dictate/core.js'));
require(path.join(ROOT,'js/med-dictate/lexicon-obgyn.js'));
require(path.join(ROOT,'js/med-dictate/site-csm.js'));
const P=require(path.join(ROOT,'js/med-dictate/personal-dict.js')).store;
const C=require(path.join(ROOT,'js/med-dictate/calibrator.js'));
test.beforeEach(()=>P.clear());

test('Script 1 uses SROM for spontaneous rupture',()=>{
 assert.equal(C.CALIBRATION_SCRIPTS.length,2);
 const a=C.CALIBRATION_SCRIPTS[0];
 assert.match(a.text,/\bSROM\b/);
 assert.doesNotMatch(a.text,/\bAROM\b/);
 assert.ok(a.highlights.includes('SROM'));
 assert.ok(!a.highlights.includes('AROM'));
 assert.equal(C.CALIBRATION_TEXT,a.text);
});

test('Script 1 and Script 2 accept clinical shorthand',()=>{
 for(let i=0;i<2;i++){
   const r=C.analyzeCalibration(C.CALIBRATION_SCRIPTS[i].text,{script:i});
   assert.equal(r.rawScore,100);
   assert.equal(r.tunedScore,100);
   assert.deepEqual(r.suggestions,[]);
 }
 const short='2S 266 CD is PPD1 after an uncomplicated SVD with EBL 500 mL, on nifedipine ER 30 mg and methergine avoided for gestational hypertension. '+
 'N244 EF is a G1P0 at 39w0d undergoing induction with Cytotec 50 mcg PO and Cook balloon, now with meconium, Category 2 tracing, and chorioamnionitis started on ampicillin and gentamicin. '+
 'ED consult 34 yo after prior LTCS receiving betamethasone, Hemabate, and TXA prophylaxis.';
 for(const t of [short,short.replace('EBL','estimated blood loss').replace('500 mL','500ml')]){
   const r=C.analyzeCalibration(t,{script:1});
   assert.equal(r.rawScore,100,JSON.stringify(r));
   assert.equal(r.tunedScore,100);
   assert.deepEqual(r.suggestions,[]);
 }
 for(const [a,b] of [['PPD1','postpartum day 1'],['milliliters','mL'],['micrograms','mcg'],['Category 2','Category II'],['39w0d','39 weeks 0 days'],['South 266','2S 266'],['EBL','estimated blood loss']])
   assert.equal(C.canonicalizeForCompare(a),C.canonicalizeForCompare(b));
});

test('Script 2 extracts and learns its misheard clinical terms',()=>{
 const script=C.CALIBRATION_SCRIPTS[1];
 const g=script.text.replace('Cytotec','side a tech').replace('Hemabate','heme abate').replace('chorioamnionitis','choreo amnion itis');
 const first=C.analyzeCalibration(g,{script:1});
 const pairs=first.suggestions.map(x=>[x.spoken.toLowerCase(),x.replacement]);
 assert.ok(pairs.some(([a,b])=>a.includes('side a tech')&&b.includes('Cytotec')),JSON.stringify(pairs));
 assert.ok(pairs.some(([a,b])=>a.includes('heme abate')&&b.includes('Hemabate')),JSON.stringify(pairs));
 assert.ok(pairs.some(([a,b])=>a.includes('choreo')&&b.includes('chorioamnionitis')),JSON.stringify(pairs));
 C.saveSuggestions(first.suggestions,P);
 const second=C.analyzeCalibration(g,{script:1});
 assert.ok(second.tunedScore>second.rawScore);
 assert.deepEqual(second.suggestions,[]);
});

test('progressive calibration improves after saving and does not repeat saved fixes',()=>{
 const g=C.CALIBRATION_TEXT
   .replace('chronic hypertension','chronic retention')
   .replace('labetalol','Batalaw')
   .replace('preeclampsia','pre clean sia')
   .replace('epidural','Paturo')
   .replace('penicillin','penny silly')
   .replace('vertex','ver tax')
   .replace('Pitocin','pie toe sin')
   .replace('TOLAC','toe lack')
   .replace('hydralazine','high dral a zeen')
   .replace('leakage','lee cage')
   .replace('severe features','se veer flaws')
   .replace('ROM Plus','wrong plus');
 const before=C.analyzeCalibration(g);
 assert.ok(before.rawScore<90,JSON.stringify(before));
 assert.ok(before.suggestions.length>=6,JSON.stringify(before));
 assert.ok(!before.suggestions.some(x=>/wrong plus/i.test(x.spoken)),'built-in correction should not be suggested again');

 // Save only part first: remaining fixes must still be offered.
 const half=before.suggestions.slice(0,2);
 C.saveSuggestions(half,P);
 const partial=C.analyzeCalibration(g);
 for(const h of half) assert.ok(!partial.suggestions.some(x=>x.spoken.toLowerCase()===h.spoken.toLowerCase()));
 assert.ok(partial.suggestions.length>0);

 const remaining=C.analyzeCalibration(g).suggestions;
 C.saveSuggestions(remaining,P);
 const after=C.analyzeCalibration(g);
 console.log('Progressive scores: raw '+before.rawScore+'%, tuned before '+before.tunedScore+'%, partial '+partial.tunedScore+'%, after '+after.tunedScore+'%; suggestions '+before.suggestions.length+' -> '+after.suggestions.length);
 assert.equal(after.rawScore,before.rawScore);
 assert.ok(after.tunedScore>=before.tunedScore+10,JSON.stringify(after));
 assert.equal(after.score,after.tunedScore);
 assert.deepEqual(after.suggestions,[]);
 assert.equal(after.dictionaryCount,P.list().length);
});

test('an existing dictionary entry is not suggested again even if normalization cannot apply it',()=>{
 P.set('chronic retention','chronic hypertension');
 const g=C.CALIBRATION_TEXT.replace('chronic hypertension','chronic retention');
 const r=C.analyzeCalibration(g,{personal:[{spoken:'chronic retention',replacement:'chronic hypertension'}]});
 assert.deepEqual(r.suggestions,[]);
 const fs=require('fs'),vm=require('vm');
 const ctx={MedDictate:{normalize:t=>({text:t})},MedDictatePersonal:{list:()=>[{spoken:'Chronic Retention',replacement:'chronic hypertension'}]}};
 ctx.self=ctx;
 vm.runInNewContext(fs.readFileSync(path.join(ROOT,'js/med-dictate/calibrator.js'),'utf8'),ctx);
 const dup=ctx.MedDictateCalibrator.analyzeCalibration(g);
 assert.equal(dup.suggestions.length,0);
});
