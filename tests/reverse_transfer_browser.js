// Patient log -> Unit board reverse transfer (11 Dec 2026 staging). Made-up initials only.
// Run: BASE=http://127.0.0.1:8971/ SHOTS=/workspace/obhg-rt-live-2026-12-11/shots-staged node tests/reverse_transfer_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs'); const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8971/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-rt-live-2026-12-11/shots-staged';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext(IPHONE); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  const dialogs=[]; let dialogAnswer=true;
  p.on('dialog', async d=>{ dialogs.push(d.message()); if(dialogAnswer) await d.accept(); else await d.dismiss(); });
  const origin=new URL(BASE).origin; const ext=[]; p.on('request',r=>{ if(!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) ext.push(r.url()); });
  const fresh=async()=>{ await p.goto(BASE+'index.html'); await p.evaluate(async()=>{ localStorage.clear(); sessionStorage.clear(); const dbs=(await indexedDB.databases()).map(d=>d.name); await Promise.all(dbs.map(n=>new Promise(res=>{const q=indexedDB.deleteDatabase(n); q.onsuccess=q.onerror=q.onblocked=()=>res();}))); }); };
  const setup=async()=>{ await p.goto(BASE+'index.html#log');
    if(await p.locator('#profile-box:not([hidden]) #pf-name').count()){ await p.fill('#pf-name','Test Provider'); await p.click('#pf-save'); }
    await p.waitForSelector('#lg-initials',{state:'attached'}); };
  const fill=async(e)=>{ for (const [k,v] of Object.entries(e)) { const el=p.locator('#lg-'+k); const tag=await el.evaluate(x=>x.tagName); if(tag==='SELECT') await el.selectOption({label:v}); else await el.fill(v);} };
  const add=async(e)=>{ await fill(e); await p.click('#lg-add'); await p.waitForTimeout(200); };
  const board=()=>p.evaluate(()=>({patients:JSON.parse(JSON.stringify(state.patients)), unassigned:JSON.parse(JSON.stringify(state.unassigned||[]))}));
  const logRows=()=>p.evaluate(()=>{const st=ShiftLog.Store(), sh=st.current(); return (sh.entries||[]).map(e=>({n:e.n,initials:e.initials,clinic:e.clinic,voided:!!e.voided}));});
  const sheet=()=>p.evaluate(()=>{const m=document.getElementById('placeMask'); const ro=s=>[...document.querySelector(s).options].map(o=>({t:o.text,v:o.value,d:o.disabled})); return {shown:m.classList.contains('show'), summary:document.getElementById('placeSummary').textContent, initials:document.getElementById('placeInitials').value, unit:document.getElementById('placeUnit').selectedOptions[0]?.text, unitDisabled:document.getElementById('placeUnit').disabled, room:document.getElementById('placeRoom').selectedOptions[0]?.text, roomVal:document.getElementById('placeRoom').value, rooms:ro('#placeRoom'), mode:document.getElementById('placeMode').value, note:document.getElementById('placeNote').hidden?'':document.getElementById('placeNote').textContent};});
  const waitBoard=async()=>{ await p.waitForURL(/board\.html/); await p.waitForSelector('#board'); await p.waitForTimeout(400); };
  const seedBoard=async(pat, un)=>{ await p.goto(BASE+'board.html'); await p.waitForSelector('#board'); await p.evaluate(([pat,un])=>{ state.patients={}; for(const [k,v] of Object.entries(pat)) state.patients[k]=Object.assign({gp:'',ga:'',provider:'hospitalist',mode:'labor',indication:'',updated:new Date().toISOString(),fields:{}},v); state.unassigned=un||[]; state.example=false; saveState(); },[pat,un]); };

  // 1. Inline To board visible on phone without sideways scroll
  await seedBoard({}, []);
  await setup();
  await add({initials:'CD',age:'29',gp:'2/1',ga:'39w1d',diagnosis:'Labor',disposition:'Admitted L&D',clinic:'2N 240',plan:'hospitalist (Carozza). RN (Kim). EBL 300. Pitocin induction'});
  await add({initials:'EF',age:'34',gp:'1/0',ga:'37w4d',diagnosis:'PPROM',disposition:'Admitted antepartum',clinic:'2S 212',plan:'CNM (Lopez). Monitor for contractions'});
  const inline=p.locator('#log-table .toboard-inline[data-toboard="1"]');
  ok(await inline.count()===1 && await inline.isVisible(),'inline To board button present on entry #1');
  await p.locator('#log-table').scrollIntoViewIfNeeded();
  const box=await inline.boundingBox();
  ok(box && box.x>=0 && box.x+box.width<=390,'inline To board is inside the 390px phone width without scrolling: '+JSON.stringify(box));
  await p.screenshot({path:path.join(SHOTS,'01-log-inline-to-board.png')});
  await p.locator('#lg-add-board').scrollIntoViewIfNeeded();
  ok(await p.locator('#lg-add-board').isVisible(),'Add to log + Unit board button on the new-entry form');
  await p.screenshot({path:path.join(SHOTS,'02-form-add-log-and-board.png')});

  // 2. Inline To board carries fields, preselects logged room
  await inline.click(); await waitBoard();
  let s=await sheet();
  ok(s.shown,'placement sheet opens from inline To board');
  ok(/CD · 29y · 2\/1 · 39w1d · hospitalist \(Carozza\) · RN Kim · EBL 300/.test(s.summary),'summary shows carried fields: '+s.summary);
  ok(s.unit==='2 North (Labor & Delivery)' && s.roomVal==='ld:240' && s.mode==='labor','logged room 2N 240 and Labor preselected: '+s.unit+' / '+s.room+' / '+s.mode);
  ok(s.rooms.every(o=>/\(empty\)|\(occupied|No room yet/.test(o.t)),'every room labeled empty or occupied');
  await p.screenshot({path:path.join(SHOTS,'03-place-sheet-empty-labels.png')});
  await p.click('#placeGo'); await p.waitForTimeout(400);
  let bd=await board(); let c=bd.patients['ld:240'];
  ok(c && c.initials==='CD' && c.age==='29' && c.gp==='2/1' && c.ga==='39w1d' && c.provider==='hospitalist' && c.provider_name==='Carozza' && c.nurse==='Kim' && c.fields.ebl && c.fields.ebl.value==='300' && c.notes==='Pitocin induction' && c.mode==='labor','CD placed in 2N 240 with initials, age, G/P, GA, provider, nurse, EBL, notes: '+JSON.stringify(c));

  // 3. Same patient sent again -> updates, no second copy
  await setup(); await p.locator('#log-table .toboard-inline[data-toboard="1"]').click(); await waitBoard();
  s=await sheet();
  ok(/already on the board in room 2N 240/.test(s.note) && s.unitDisabled,'duplicate: notes CD already in 2N 240 and locks unit: '+s.note);
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board();
  ok(Object.values(bd.patients).filter(x=>x.initials==='CD').length===1 && !bd.unassigned.length,'still one CD on the board');

  // 4. EF logged in 2S 212 via end-column To board (kept)
  await setup(); await p.locator('#log-table button[data-toboard="2"]:not(.toboard-inline)').click({force:true}); await waitBoard();
  s=await sheet();
  ok(s.roomVal==='2s:212' && s.mode==='antepartum','EF: 2S 212 and Antepartum preselected: '+s.roomVal+' / '+s.mode);
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board(); c=bd.patients['2s:212'];
  ok(c && c.initials==='EF' && c.provider==='CNM' && /Lopez/.test(c.provider_name||'') && c.notes==='Monitor for contractions','EF placed in 2S 212 with CNM provider and notes: '+JSON.stringify(c));

  // 5. Logged room occupied by someone else
  await fresh();
  await seedBoard({'ld:240':{initials:'GH',age:'30'}}, []);
  await setup();
  await add({initials:'JK',age:'25',gp:'1/0',ga:'38w3d',diagnosis:'Induction',disposition:'Admitted L&D',clinic:'2N 240',plan:'private (Smith Clinic — Dr. Smith). RN (Ann). Trial of labor'});
  await p.locator('#log-table .toboard-inline[data-toboard="1"]').click(); await waitBoard();
  s=await sheet();
  const r240=s.rooms.find(o=>o.v==='ld:240');
  ok(r240 && r240.d && /occupied: GH/.test(r240.t),'occupied 2N 240 listed as occupied by GH and disabled: '+JSON.stringify(r240));
  ok(s.roomVal==='','occupied logged room is not selected (room = '+s.room+')');
  ok(/logged room 2N 240 is occupied by GH/.test(s.note),'note explains the logged room is occupied: '+s.note);
  await p.screenshot({path:path.join(SHOTS,'04-place-sheet-occupied-room.png')});
  // try to force-select the disabled occupied room via script, then Add: must refuse
  await p.evaluate(()=>{const r=document.getElementById('placeRoom'); const o=[...r.options].find(o=>o.value==='ld:240'); o.disabled=false; r.value='ld:240';});
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board(); s=await sheet();
  ok(bd.patients['ld:240'].initials==='GH' && s.shown && /now occupied by GH/.test(s.note),'forced pick of occupied room refused; GH untouched; sheet stays open: '+s.note);
  dialogAnswer=false; dialogs.length=0;
  await p.selectOption('#placeRoom','');
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board();
  ok(dialogs.length===1 && /occupied by GH/.test(dialogs[0]) && !bd.unassigned.length && (await sheet()).shown,'No room yet asks to confirm; declining changes nothing: '+JSON.stringify(dialogs));
  dialogAnswer=true;
  await p.selectOption('#placeRoom','ld:244');
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board(); c=bd.patients['ld:244'];
  ok(bd.patients['ld:240'].initials==='GH' && c && c.initials==='JK' && c.provider==='private' && c.provider_name==='Dr. Smith' && c.provider_clinic==='Smith Clinic' && c.nurse==='Ann','JK placed in empty 2N 244; GH still in 240; private provider carried: '+JSON.stringify(c));

  // 6. Same initials already unassigned
  await fresh();
  await seedBoard({}, [{initials:'LM',age:'22',gp:'',ga:'',provider:'hospitalist',mode:'postpartum',indication:'',updated:new Date().toISOString(),fields:{}}]);
  await setup();
  await add({initials:'LM',age:'22',gp:'3/2',ga:'',diagnosis:'Postpartum',disposition:'Admitted postpartum',clinic:'',plan:''});
  await p.locator('#log-table .toboard-inline[data-toboard="1"]').click(); await waitBoard();
  s=await sheet();
  ok(/already on the board as unassigned/.test(s.note),'unassigned duplicate noted: '+s.note);
  await p.selectOption('#placeUnit', await p.evaluate(()=>[...document.getElementById('placeUnit').options].find(o=>/South/.test(o.text)).value));
  await p.selectOption('#placeRoom','2s:216');
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board();
  ok(bd.patients['2s:216'] && bd.patients['2s:216'].initials==='LM' && bd.patients['2s:216'].gp==='3/2' && bd.unassigned.length===0,'LM moved from unassigned into 2S 216, one copy: '+JSON.stringify(bd.unassigned));

  // 7. Add to log + Unit board from the form
  await fresh();
  await seedBoard({}, []);
  await setup();
  await fill({initials:'NP',age:'31',gp:'2/0',ga:'36w0d',diagnosis:'Preterm contractions',disposition:'Admitted antepartum',clinic:'2S 220',plan:'hospitalist. Observe'});
  await p.click('#lg-add-board'); await waitBoard();
  s=await sheet();
  ok(s.shown && s.initials==='NP' && s.roomVal==='2s:220','form button saved entry and opened placement for NP in 2S 220: '+s.initials+' '+s.roomVal);
  await p.click('#placeGo'); await p.waitForTimeout(300);
  bd=await board();
  await setup(); let rows=await logRows();
  ok(bd.patients['2s:220'] && bd.patients['2s:220'].initials==='NP' && rows.filter(r=>r.initials==='NP').length===1,'NP on the board and exactly once in the Patient log: '+JSON.stringify(rows));
  // invalid entry: nothing saved, stays on log
  await fill({initials:'',age:'',gp:'',ga:'',diagnosis:'x',clinic:''});
  await p.click('#lg-add-board'); await p.waitForTimeout(400);
  rows=await logRows();
  ok(/index\.html/.test(p.url()) && rows.length===1 && await p.locator('#lg-err').isVisible(),'invalid entry via form button: error shown, nothing saved, stays on log');
  // amending hides the form button
  await p.locator('#log-table [data-amend="1"]').click({force:true});
  ok(await p.locator('#lg-add-board').isHidden(),'Add to log + Unit board hidden while amending');
  await p.click('#lg-cancel');
  ok(await p.locator('#lg-add-board').isVisible(),'button back after cancelling amendment');
  // voided entries have no To board
  await add({initials:'QR',age:'28',diagnosis:'Triage',disposition:'Discharged home',clinic:''});
  await p.locator('#log-table [data-void="2"]').click({force:true}); await p.waitForTimeout(300);
  ok(await p.locator('#log-table [data-toboard="2"]').count()===0,'voided entry has no To board button');

  // 8. reload persists
  await p.goto(BASE+'board.html'); await p.waitForSelector('#board');
  bd=await board();
  ok(bd.patients['2s:220'] && bd.patients['2s:220'].initials==='NP','board persists after reload');
  const extBad=ext.filter(u=>!/^https:\/\/(gc\.zgo\.at|obhgtriage\.goatcounter\.com)\//.test(u)); ok(!extBad.length,'no requests outside the app origin except the GoatCounter visit counter (restored v64): '+extBad.join(', '));
  ok(!errs.length,'no page errors: '+errs.join('|'));
  console.log((n-f)+'/'+n+' reverse transfer checks');
  await b.close(); process.exitCode=f?1:0;
})();
