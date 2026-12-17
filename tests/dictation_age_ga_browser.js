// Dictation: age and GA go to their own fields; everything unparsed goes to Notes (30 Nov 2026).
// Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/dictation_age_ga_browser.js
const {chromium}=require('playwright-core');const path=require('path');const fs=require('fs');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/medical/meddir/site-director/unit-board/app-preview'; fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0,f=0;const ok=(c,m)=>{n++;if(!c){f++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board');
 const dismissLog=async p=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
 const parse=t=>p.evaluate(t=>{const r=parseDictation(t);return {room:r.room,initials:r.initials,age:r.applied.age||'',ga:r.applied.ga||'',notes:r.applied.notes||'',ind:r.applied.indication||'',exam:r.applied.exam||'',oxy:r.applied.oxytocin||'',gp:r.applied.gp||'',ok:r.ok};},t);
 const cases=[
  ['LD 5 MW 32yo G2P1 39w2d 4 cm pit 6 IOL for preeclampsia, BP stable',{room:'ld:5',initials:'MW',age:'32',ga:'39w2d',gp:'2/1',exam:'4 cm',oxy:'6',notes:'BP stable',ind:'IOL, preeclampsia'}], // v67: reasons for admission fill Indication
  ['LD 6 AB 28 y/o 40 weeks 3 days spontaneous labor',{initials:'AB',age:'28',ga:'40w3d',notes:'spontaneous labor'}],
  ['LD 7 CS2 age 41 39+5 elective repeat',{initials:'CS2',age:'41',ga:'39w5d',notes:'elective repeat'}],
  ['AP 12 KL 19 year old 31 wks PPROM on latency abx',{room:'appp:12',initials:'KL',age:'19',ga:'31w',notes:'latency abx',ind:'PPROM'}],
  ['LD 8 TR 36 yrs GA 38 2 cm',{initials:'TR',age:'36',ga:'38w',exam:'2 cm',notes:''}],
  ['LD 9 JJ 39w 6 cm',{ga:'39w',exam:'6 cm',notes:''}],
  ['LD 10 QQ 99 yo feeling pressure',{age:'',notes:'90+ y feeling pressure'}], // v66: ages over 89 aggregate to 90+ in Notes
  ['LD 11 ZZ 6 cm pit 4',{age:'',ga:'',exam:'6 cm',oxy:'4',notes:''}],
  ['LD 12 KK EGA40.1 IOL',{initials:'KK',ga:'40w1d',notes:'',ind:'IOL'}],
  ['LD 13 NN 39.6 labor',{initials:'NN',ga:'39w6d',notes:'labor'}],
  ['LD 14 PP 40.7 watch',{initials:'PP',ga:'',notes:'40.7 watch'}]
 ];
 for(const [t,exp] of cases){const r=await parse(t);const bad=Object.keys(exp).filter(k=>r[k]!==exp[k]);ok(!bad.length,JSON.stringify(t)+' -> '+JSON.stringify(r)+(bad.length?' MISMATCH '+bad.join(','):''));}
 // end to end: confirm saves Age, GA, Notes on the card; second dictation appends notes
 await p.fill('#dictation','LD 5 MW 32yo G2P1 39w2d 4 cm pit 6 IOL for preeclampsia, BP stable'); await p.click('#parseBtn');
 const prev=await p.locator('#preview').innerText(); ok(/Age 32/.test(prev)&&/GA 39w2d/.test(prev)&&/Indication IOL, preeclampsia/.test(prev)&&/Notes: “BP stable”/.test(prev),'preview lists Age, GA, Indication and Notes');
 await p.click('#parseConfirm'); await dismissLog(p); await p.waitForSelector('article.card[data-room="ld:5"]:not(.empty)');
 ok(await p.locator('article[data-room="ld:5"] .ident .sub').first().innerText().then(t=>/32y/.test(t)&&/39w2d/.test(t)),'card header shows 32y and 39w2d');
 await p.click('article[data-room="ld:5"] .card-head');
 ok(await p.locator('article[data-room="ld:5"] input[data-core="age"]').inputValue()==='32' && await p.locator('article[data-room="ld:5"] input[data-core="ga"]').inputValue()==='39w2d','Age and GA fields filled');
 ok(await p.locator('article[data-room="ld:5"] textarea[data-core="notes"]').inputValue()==='BP stable','Notes filled with the unparsed words');
 await p.fill('#dictation','LD 5 MW 5 cm comfortable with epidural'); await p.click('#parseBtn'); await p.click('#parseConfirm'); await dismissLog(p); await p.waitForTimeout(150);
 if(!await p.locator('article[data-room="ld:5"].open').count()) await p.click('article[data-room="ld:5"] .card-head');
 ok(await p.locator('article[data-room="ld:5"] textarea[data-core="notes"]').inputValue()==='BP stable; comfortable','second dictation appends to Notes');
 await p.reload(); await p.waitForSelector('article.card[data-room="ld:5"]'); await p.click('article[data-room="ld:5"] .card-head');
 ok(await p.locator('article[data-room="ld:5"] input[data-core="age"]').inputValue()==='32','Age persists after reload');
 await p.locator('article[data-room="ld:5"] .card-head').scrollIntoViewIfNeeded(); await p.evaluate(()=>window.scrollBy(0,-160));
 await p.screenshot({path:path.join(SHOTS,'iphone-dictation-age-ga-notes.png')});
 const txt=await p.evaluate(()=>boardText()); ok(/32y, 2\/1, 39w2d/.test(txt)&&/IOL, preeclampsia/.test(txt)&&/Notes: BP stable/.test(txt),'share text and PDF rows carry Age, Indication and Notes');
 ok(!errs.length,'no page errors: '+errs.join('|'));
 console.log((n-f)+'/'+n+' dictation age/GA/notes checks');await b.close();process.exitCode=f?1:0;})();
