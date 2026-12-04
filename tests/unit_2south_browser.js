// Default board (My unit): L&D keeps its rooms; 2 South (AP/PP) added; old saved layouts upgraded once (30 Nov 2026).
// Fake initials only. Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/unit_2south_browser.js
const {chromium}=require('playwright-core');const path=require('path');const fs=require('fs');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/medical/meddir/site-director/unit-board/app-preview';fs.mkdirSync(SHOTS,{recursive:true});
const OLD=['212','214','216','218','220','222','224','226','234','236','238','240','244','246','248','250'];
const SOUTH=['206','208','210','212','214','216','218','220','222','224','226','268','270','272','274','276','278','280'];
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0,f=0;const ok=(c,m)=>{n++;if(!c){f++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));return {c,p,errs};};
 const tabs=p=>p.$$eval('#unitTabs button',bs=>bs.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
 const dismissLog=async p=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
 const lay=p=>p.evaluate(()=>layout.map(u=>({id:u.id,code:u.code,tab:u.tab,kind:u.kind,rooms:u.rooms})));
 // 1. fresh device
 {const {c,p,errs}=await mk();await p.goto(BASE+'board.html');await p.waitForSelector('#board');
  const L=await lay(p);ok(L.length===2&&L[0].id==='ld'&&L[0].code==='2N'&&L[0].tab==='2 North'&&JSON.stringify(L[0].rooms)===JSON.stringify(OLD),'fresh: 2 North (L&D) keeps its 16 rooms 212-250');
  ok(L[1].code==='2S'&&L[1].kind==='appp'&&JSON.stringify(L[1].rooms)===JSON.stringify(SOUTH),'fresh: 2 South AP/PP with 18 even rooms 206-226, 268-280 (280 added 4 Dec 2026)');
  const T=await tabs(p);ok(T.join('|')==='All units 0/34|2 North 0/16|2 South 0/18','fresh: tabs '+T.join(' | '));
  const parse=t=>p.evaluate(t=>{const r=parseDictation(t);return {room:r.room,initials:r.initials,mode:r.applied.mode||'',err:r.errors.join(' '),tok:r.tokens.join(' | ')};},t);
  let r=await parse('LD 214 MW 6 cm');ok(r.room==='ld:214'&&r.initials==='MW','LD 214 -> ld:214');
  r=await parse('2S 214 AB 31w2d');ok(r.room==='2s:214'&&r.initials==='AB','2S 214 -> 2s:214');
  r=await parse('2 South 206 CD');ok(r.room==='2s:206'&&r.initials==='CD','2 South 206 -> 2s:206');
  r=await parse('2South 278 EF');ok(r.room==='2s:278'&&r.initials==='EF','2South 278 -> 2s:278');
  r=await parse('2s 270 GH');ok(r.room==='2s:270','lowercase 2s 270 -> 2s:270');
  r=await parse('206 JK');ok(r.room==='2s:206'&&r.initials==='JK','plain 206 -> 2 South');
  r=await parse('272 JK');ok(r.room==='2s:272','plain 272 -> 2 South');
  r=await parse('240 LM 5 cm');ok(r.room==='ld:240','plain 240 -> L&D');
  r=await parse('214 NP 4 cm');ok(!r.room&&/Room 214 is on 2 North and 2 South/.test(r.err)&&/2N 214 or 2S 214/.test(r.err),'plain 214 on All tab needs the wing: '+r.err);
  for(const t of ['2N 214 AA','2 North 214 AA','2North 214 AA','2n 214 AA']){r=await parse(t);ok(r.room==='ld:214'&&r.initials==='AA',t+' -> 2 North');}
  for(const t of ['N248 MW','N 248 MW','North 248 MW','n248 MW','n 248 mw']){r=await parse(t);ok(r.room==='ld:248'&&r.initials==='MW',t+' -> 2 North');}
  for(const t of ['S220 AB','s220 AB','South 220 AB','2S 220 AB']){r=await parse(t);ok(r.room==='2s:220'&&r.initials==='AB',t+' -> 2 South');}
  r=await parse('2N 248 MW');ok(r.room==='ld:248'&&r.initials==='MW','2N 248 still works');
  await p.fill('#dictation','214 NP 4 cm');await p.click('#parseBtn');
  const pv=await p.locator('#preview').innerText();const cb=p.locator('#parseConfirm');
  ok(/2N 214 or 2S 214/.test(pv)&&(!(await cb.count())||await cb.isDisabled()||!(await cb.isVisible())),'preview asks for the wing and offers no save');
  ok(await p.locator('article.card[data-room="ld:214"]:not(.empty), article.card[data-room="2s:214"]:not(.empty)').count()===0,'nothing saved for ambiguous 214');
  await p.click('#unitTabs button[data-unit="ld"]');r=await parse('214 WX');ok(r.room==='ld:214','214 on the 2 North tab -> 2 North');
  await p.click('#unitTabs button[data-unit="all"]');
  r=await parse('PP 210 QR');ok(r.room==='2s:210'&&r.mode==='postpartum','PP 210 -> 2 South postpartum');
  r=await parse('2S 240 ST');ok(!r.room&&/not on the 2S/i.test(r.err),'2S 240 rejected (not a 2 South room)');
  r=await parse('LD 206 ST');ok(!r.room&&/not on the LD/i.test(r.err),'LD 206 rejected (not an L&D room)');
  await p.click('#unitTabs button[data-unit="2s"]');r=await parse('214 UV');ok(r.room==='2s:214','214 on the 2 South tab -> 2 South');
  await p.click('#unitTabs button[data-unit="all"]');
  await p.fill('#dictation','2 South 206 KL 24yo 34w1d PPROM latency abx');await p.click('#parseBtn');await p.click('#parseConfirm'); await dismissLog(p);
  await p.waitForSelector('article.card[data-room="2s:206"]:not(.empty)');
  await p.fill('#dictation','LD 236 MW 31yo 39w2d 6 cm pit 4');await p.click('#parseBtn');await p.click('#parseConfirm'); await dismissLog(p);
  await p.waitForSelector('article.card[data-room="ld:236"]:not(.empty)');
  ok((await tabs(p)).join('|')==='All units 2/34|2 North 1/16|2 South 1/18','dictated patients land in the right units');
  await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(SHOTS,'iphone-default-2north-2south.png')});
  ok(!errs.length,'fresh: no page errors '+errs.join('|'));await c.close();}
 // 2. device on the old default with fake patients (legacy bare key + new key) -> upgraded once, patients kept
 {const {c,p,errs}=await mk();await p.goto(BASE+'board.html?view=all');
  const now=new Date().toISOString();
  await p.evaluate(async({OLD,now})=>{localStorage.setItem('ldb.layout.v1.unit',JSON.stringify({version:1,site:'unit',units:[{id:'ld',name:'Labor & Delivery',code:'LD',kind:'ld',rooms:OLD}]}));
   const rec={site:'unit',schema:2,savedAt:now,patients:{'ld:212':{initials:'ZA',mode:'labor',updated:now,fields:{}},'240':{initials:'ZB',mode:'postpartum',updated:now,fields:{}}},unassigned:[]};
   await new Promise((res,rej)=>{const r=indexedDB.open('obhg-ld-board',1);r.onupgradeneeded=()=>r.result.createObjectStore('boards');r.onsuccess=()=>{const tx=r.result.transaction('boards','readwrite');tx.objectStore('boards').put(rec,'ldb.v2.unit');tx.oncomplete=()=>{r.result.close();res();};tx.onerror=()=>rej(tx.error);};});},{OLD,now});
  await p.reload();await p.waitForSelector('article.card[data-room="ld:212"]:not(.empty)');
  const L=await lay(p);ok(L.length===2&&L[1].id==='2s'&&L[1].rooms.length===18&&JSON.stringify(L[0].rooms)===JSON.stringify(OLD),'old default layout upgraded: L&D same, 2 South added');
  ok(await p.locator('article.card[data-room="ld:240"]:not(.empty)').count()===1,'legacy patient 240 kept in L&D');
  ok((await tabs(p)).join('|')==='All units 2/34|2 North 2/16|2 South 0/18','upgrade: patients stay in L&D');
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('ldb.layout.v1.unit')));ok(saved.units.length===2&&saved.tags.indexOf('2n-2026-11-30')>=0,'upgrade saved once with tag');
  // removing 2 South afterwards sticks (no re-add)
  await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ldb.layout.v1.unit'));s.units=s.units.slice(0,1);localStorage.setItem('ldb.layout.v1.unit',JSON.stringify(s));});
  await p.reload();await p.waitForSelector('#board');ok((await lay(p)).length===1,'a user who removes 2 South later does not get it back (tag 2n)');
  ok(!errs.length,'upgrade: no page errors '+errs.join('|'));
  // layout saved by the first 2 South release (L&D tab + 2 South) -> renamed only, patients stay
  await p.evaluate(({OLD})=>localStorage.setItem('ldb.layout.v1.unit',JSON.stringify({version:1,site:'unit',tags:['2s-2026-11-30'],units:[{id:'ld',name:'Labor & Delivery',code:'LD',tab:'L&D',kind:'ld',rooms:OLD},{id:'2s',name:'2 South (Antepartum/Postpartum)',code:'2S',tab:'2 South',kind:'appp',rooms:['206','208','210','212','214','216','218','220','222','224','226','268','270','272','274','276','278']}]})),{OLD});
  await p.reload();await p.waitForSelector('article.card[data-room="ld:212"]:not(.empty)');
  const L2=await lay(p);ok(L2.length===2&&L2[0].code==='2N'&&L2[0].tab==='2 North'&&L2[1].id==='2s'&&JSON.stringify(L2[0].rooms)===JSON.stringify(OLD),'first-release layout renamed to 2 North, rooms kept');
  ok(JSON.stringify(L2[1].rooms.slice(-3))==='["276","278","280"]'&&L2[1].rooms.length===18,'saved 2 South without 280 gets 2S 280 once, after 278');
  ok((await tabs(p)).join('|')==='All units 2/34|2 North 2/16|2 South 0/18','rename keeps patients in 2 North');
  // someone who removed 2 South after the first release: rename only, no re-add
  await p.evaluate(({OLD})=>localStorage.setItem('ldb.layout.v1.unit',JSON.stringify({version:1,site:'unit',tags:['2s-2026-11-30'],units:[{id:'ld',name:'Labor & Delivery',code:'LD',tab:'L&D',kind:'ld',rooms:OLD}]})),{OLD});
  await p.reload();await p.waitForSelector('#board');const L3=await lay(p);ok(L3.length===1&&L3[0].code==='2N','2 South removed earlier: renamed only, not re-added');
  await c.close();}
 // 3. customized layout left alone
 {const {c,p,errs}=await mk();await p.goto(BASE+'board.html');
  await p.evaluate(()=>localStorage.setItem('ldb.layout.v1.unit',JSON.stringify({version:1,site:'unit',units:[{id:'ld',name:'Labor & Delivery',code:'LD',kind:'ld',rooms:['212','214','216']}]})));
  await p.reload();await p.waitForSelector('#board');const L=await lay(p);ok(L.length===1&&L[0].rooms.length===3,'customized layout (rooms removed) left alone');
  await p.evaluate(()=>localStorage.setItem('ldb.layout.v1.unit',JSON.stringify({version:1,site:'unit',units:[{id:'ld',name:'Labor & Delivery',code:'LD',kind:'ld',rooms:['212']},{id:'pp',name:'Postpartum',code:'PP',kind:'pp',rooms:['300-310']}]})));
  await p.reload();await p.waitForSelector('#board');ok((await lay(p)).map(u=>u.id).join(',')==='ld,pp','customized two-unit layout left alone');
  await c.close();}
 // 4. other presets unaffected
 {const {c,p,errs}=await mk();await p.goto(BASE+'board.html?unit=large');await p.waitForSelector('#board');
  ok((await tabs(p)).join('|')==='All units 0/113|LD 0/20|AP/PP 0/93','?unit=large unchanged');
  const r=await p.evaluate(()=>parseDictation('5 MW').errors.join(' '));ok(/Start with the unit/.test(r),'?unit=large still asks for a unit on overlapping rooms');
  await p.goto(BASE+'board.html?unit=demo');await p.waitForSelector('#board');const L=await lay(p);
  ok(L.length===1&&L[0].rooms.join(',')==='101,102,103,104,105,106,107,108,109,110'&&await p.locator('#unitTabs').isHidden(),'?unit=demo unchanged (101-110, no tabs)');
  ok(!errs.length,'presets: no page errors');await c.close();}
 console.log((n-f)+'/'+n+' default board L&D + 2 South checks');await b.close();process.exitCode=f?1:0;})();
