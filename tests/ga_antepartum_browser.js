// Combined AP/PP units: a gestational age (dictated, GA field, or typed in Notes/Plan) sets Antepartum unless AP/PP was explicit (30 Nov 2026).
// Fake initials only. Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/ga_antepartum_browser.js
const {chromium}=require('playwright-core');const path=require('path');const fs=require('fs');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/medical/meddir/site-director/unit-board/app-preview';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0,f=0;const ok=(c,m)=>{n++;if(!c){f++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 const dismissLog=async p=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
 const dict=async t=>{await p.fill('#dictation',t);await p.click('#parseBtn');await p.click('#parseConfirm');await dismissLog(p);await p.waitForTimeout(120);};
 const mode=k=>p.evaluate(k=>{const x=patientAt(k);return x?x.mode:null;},k);
 const open=async k=>{const a=p.locator('article.card[data-room="'+k+'"]');if(!(await a.evaluate(e=>e.classList.contains('open'))))await a.locator('.card-head').click();return a;};
 const typeCore=async(k,core,val)=>{const a=await open(k);const el=a.locator('[data-core="'+core+'"]');await el.fill(val);await el.dispatchEvent('change');await p.waitForTimeout(120);};
 await p.goto(BASE+'board.html');await p.waitForSelector('#board');
 // text detector
 const det=await p.evaluate(()=>[['now 32w3d',1],['GA 30',1],['39+2',1],['34 weeks',1],['31 wks PPROM',1],['GBS+',0],['2+ edema',0],['BP 150/95',0],['POD 2',0],['100w',0],['',0]].map(([t,e])=>[t,textHasGA(t)===!!e]));
 ok(det.every(x=>x[1]),'GA-in-text detector '+(det.filter(x=>!x[1]).map(x=>x[0]).join(',')||'(11 cases ok)'));
 await dict('2S 206 KL 24yo 34w1d PPROM latency abx');ok(await mode('2s:206')==='antepartum','dictated GA on 2 South (no AP/PP) -> Antepartum');
 await dict('PP 208 AB 31yo 39w2d s/p delivery');ok(await mode('2s:208')==='postpartum','explicit PP with GA stays Postpartum');
 await dict('AP 210 AC 29yo');ok(await mode('2s:210')==='antepartum','explicit AP -> Antepartum');
 await dict('2S 270 CD 28yo');ok(await mode('2s:270')==='postpartum','no GA, no AP/PP -> Postpartum default');
 await typeCore('2s:270','notes','now 32w3d, admitted for preterm contractions');ok(await mode('2s:270')==='antepartum','GA typed in Notes -> Antepartum');
 await dict('2S 272 EF');await typeCore('2s:272','ga','30w');ok(await mode('2s:272')==='antepartum','GA typed in GA field -> Antepartum');
 await dict('PP 274 GH');await typeCore('2s:274','notes','delivered at 38w, doing well');ok(await mode('2s:274')==='postpartum','explicit PP not flipped by later GA in Notes');
 await dict('2S 276 JK');{const a=await open('2s:276');await a.locator('button[data-field="__mode"][data-value="postpartum"]').click();await p.waitForTimeout(120);}
 await typeCore('2s:276','ga','33w');ok(await mode('2s:276')==='postpartum','PP chosen on the AP-or-PP chips not flipped by GA field');
 await dict('2S 278 LM 39w SVD');ok(await mode('2s:278')==='postpartum','delivery entry keeps Postpartum even with GA');
 await dict('2S 268 NP 35w2d');await dict('2S 268 NP 2 cm');ok(await mode('2s:268')==='antepartum','follow-up dictation keeps Antepartum');
 await dict('2N 236 MW 31yo 39w2d 6 cm');ok(await mode('ld:236')==='labor','2 North (L&D) unaffected: Labor');
 await p.locator('article.card[data-room="2s:206"]').scrollIntoViewIfNeeded();
 await p.click('#unitTabs button[data-unit="2s"]');await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(150);
 await p.screenshot({path:path.join(SHOTS,'iphone-2south-ga-antepartum.png'),fullPage:false});
 const badges=await p.$$eval('article.card[data-room^="2s:"]:not(.empty)',as=>as.map(a=>a.dataset.room+'='+(a.querySelector('.badge,.mode,.tag')||{}).textContent));
 console.log('badges',badges.join(' '));
 // large preset AP/PP
 await p.goto(BASE+'board.html?unit=large');await p.waitForSelector('#board');
 await dict('AP/PP 12 QR 31w2d');ok(await mode('appp:12')==='antepartum','?unit=large AP/PP with GA -> Antepartum');
 await dict('PP 13 ST 40w');ok(await mode('appp:13')==='postpartum','?unit=large explicit PP stays Postpartum');
 await dict('AP/PP 14 UV');ok(await mode('appp:14')==='postpartum','?unit=large no GA -> Postpartum default');
 await dict('LD 5 WX 39w');ok(await mode('ld:5')==='labor','?unit=large L&D unaffected');
 await p.goto(BASE+'board.html?unit=demo');await p.waitForSelector('#board');
 await dict('104 YZ 39w 5 cm');ok(await mode('104')==='labor'||await mode('ld:104')==='labor','?unit=demo unaffected (Labor)');
 ok(!errs.length,'no page errors '+errs.join('|'));
 console.log((n-f)+'/'+n+' GA -> antepartum checks');await b.close();process.exitCode=f?1:0;})();
