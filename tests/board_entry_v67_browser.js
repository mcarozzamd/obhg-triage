// v67 board entry (17 Dec 2026, staging): Patient log "To board" keeps ?unit=, initials "CS", Postpartum + GA on the AP/PP
// add form, AP/PP chips, "+ Add patient" from Occupied, "Don't ask again this shift", dictation confirm preview with
// highlighted corrections, privacy scrub, and no network calls. Made-up initials and fake identifiers only.
// Run: BASE=http://127.0.0.1:8961/ SHOTS=/tmp/v67-shots node tests/board_entry_v67_browser.js
const {chromium}=require('playwright-core');const fs=require('fs');const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8961/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/board-entry-v67-staging/shots';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0,f=0;
 const ok=(c,m)=>{n++;if(!c){f++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
 const origin=new URL(BASE).origin;const ext=[];p.on('request',r=>{const u=r.url();if(!u.startsWith(origin)&&!u.startsWith('data:')&&!u.startsWith('blob:'))ext.push(u);});
 const fresh=async()=>{await p.goto(BASE+'index.html?skipgc=1');await p.evaluate(async()=>{localStorage.clear();sessionStorage.clear();const dbs=(await indexedDB.databases()).map(d=>d.name);await Promise.all(dbs.map(n=>new Promise(res=>{const q=indexedDB.deleteDatabase(n);q.onsuccess=q.onerror=q.onblocked=()=>res();})));});};
 const setupLog=async(q)=>{await p.goto(BASE+'index.html'+(q||'')+'#log');if(await p.locator('#profile-box:not([hidden]) #pf-name').count()){await p.fill('#pf-name','Test Provider');await p.click('#pf-save');}await p.waitForSelector('#lg-initials',{state:'attached'});};
 const addLog=async(e)=>{for(const [k,v] of Object.entries(e)){const el=p.locator('#lg-'+k);const tag=await el.evaluate(x=>x.tagName);if(tag==='SELECT')await el.selectOption({label:v});else await el.fill(v);}await p.click('#lg-add');await p.waitForTimeout(200);};
 const toBoard=async()=>{await p.locator('#log-table .toboard-inline[data-toboard="1"]').click();await p.waitForURL(/board\.html/);await p.waitForSelector('#board');await p.waitForTimeout(300);};
 const openBoard=async q=>{await p.goto(BASE+'board.html?skipgc=1'+(q?'&'+q:''));await p.waitForSelector('#board');await p.waitForTimeout(200);};
 const dismissLog=async()=>{const no=p.locator('#logPromptMask.show #logPromptNo');if(await no.count()){await no.click();await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
 const dict=async t=>{await p.fill('#dictation',t);await p.click('#parseBtn');await p.click('#parseConfirm');await p.waitForTimeout(150);};
 const pat=k=>p.evaluate(k=>{const x=patientAt(k);if(!x)return null;const fv=id=>(x.fields&&x.fields[id]&&x.fields[id].value)||'';return {initials:x.initials,mode:x.mode,modeSet:!!x.modeSet,ga:x.ga||'',gp:x.gp||'',age:x.age||'',indication:x.indication||'',notes:x.notes||'',exam:fv('exam'),oxytocin:fv('oxytocin'),epidural:fv('epidural'),gbs:fv('gbs'),delivery:fv('delivery_route'),ppd:fv('ppd'),status:fv('unit_status'),magnesium:fv('magnesium')};},k);

 // ---- 1. Patient log "To board" keeps the unit board in use ----
 await fresh();await openBoard('unit=large');
 await setupLog();await addLog({initials:'QA',age:'29',gp:'2/1',ga:'39w1d',diagnosis:'Labor',disposition:'Admitted L&D',clinic:'',plan:''});
 ok(await p.evaluate(()=>self.OBBoardUrl())==='board.html?unit=large','board link from the log remembers the Large unit');
 await toBoard();
 ok(/board\.html\?unit=large$/.test(p.url()),'To board opens board.html?unit=large ('+p.url().replace(BASE,'')+')');
 ok(await p.evaluate(()=>siteId)==='large','Large unit board loaded (siteId large)');
 ok(await p.evaluate(()=>document.getElementById('placeMask').classList.contains('show')),'placement sheet opens on the Large board');
 ok(await p.evaluate(()=>[...document.getElementById('placeUnit').options].some(o=>/AP\/PP|Antepartum/i.test(o.text))),'placement sheet lists the Large unit AP/PP rooms');
 await p.click('#placeCancel');
 await p.goto(BASE+'index.html?skipgc=1');await p.waitForSelector('#start-board');
 ok(await p.getAttribute('#start-board','href')==='board.html?unit=large','start page Unit board tile opens the Large unit too');
 // active ?unit= on the page wins
 await setupLog('?unit=demo');
 ok(await p.evaluate(()=>self.OBBoardUrl())==='board.html?unit=demo','active ?unit=demo on the log page wins over the stored board');
 // default board
 await fresh();await setupLog();await addLog({initials:'QB',age:'30',gp:'1/0',ga:'38w',diagnosis:'Labor',disposition:'Admitted L&D',clinic:'',plan:''});
 ok(await p.evaluate(()=>self.OBBoardUrl())==='board.html','no board used yet: plain board.html (default board)');
 await toBoard();
 ok(/board\.html$/.test(p.url())&&await p.evaluate(()=>siteId)==='unit','To board with no stored unit opens the default board');
 await p.click('#placeCancel');
 await openBoard('');await setupLog();
 ok(await p.evaluate(()=>self.OBBoardUrl())==='board.html','after opening the default board, To board stays on the default board (no ?unit=)');

 // ---- 2. Initials "CS" ----
 await fresh();await openBoard('unit=large');
 await dict('LD 9 CS 4 cm');await dismissLog();
 let x=await pat('ld:9');ok(x&&x.initials==='CS'&&x.exam==='4 cm'&&x.mode==='labor'&&!x.delivery,'"LD 9 CS 4 cm" saves initials CS, exam 4 cm, still Labor ('+JSON.stringify(x)+')');
 await dict('PP 44 CS POD 1');await dismissLog();
 x=await pat('appp:44');ok(x&&x.initials==='CS'&&x.ppd==='POD 1'&&x.mode==='postpartum','"PP 44 CS POD 1" saves initials CS (not POD), POD 1 in PPD/POD ('+JSON.stringify(x)+')');
 await p.evaluate(()=>{delete state.patients['appp:44'];saveState();render();});
 await dict('PP 44 CS SVD');await dismissLog();
 x=await pat('appp:44');ok(x&&x.initials==='CS'&&x.delivery==='SVD'&&x.mode==='postpartum','"PP 44 CS SVD" saves initials CS (not SVD), delivery SVD ('+JSON.stringify(x)+')');
 await dict('LD 3 AB 5 cm');await dismissLog();
 const amb=await p.evaluate(()=>{const r=parseDictation('LD 3 CS');return {i:r.initials,d:r.applied.delivery_route};});
 ok(amb.i==='AB'||(!amb.i&&amb.d==='CS'),'"LD 3 CS" on a room that holds AB reads CS as cesarean, not new initials ('+JSON.stringify(amb)+')');
 const same=await p.evaluate(()=>{const r=parseDictation('LD 9 CS 6 cm');return {i:r.initials,e:r.applied.exam,d:r.applied.delivery_route||''};});
 ok(same.i==='CS'&&same.e==='6 cm'&&!same.d,'"LD 9 CS 6 cm" on the room CS is in updates CS ('+JSON.stringify(same)+')');
 const cs2=await p.evaluate(()=>parseDictation('LD 1 CS2 epi').initials);ok(cs2==='CS2','duplicate-suffix initials CS2 kept');

 // ---- 3. AP/PP add form: chips, Postpartum + GA stays Postpartum ----
 await p.click('#viewAll');await p.click('#unitTabs button[data-unit="appp"]');await p.waitForTimeout(150);
 let card=p.locator('article.card[data-room="appp:40"]');await card.locator('.card-head').click();
 ok(await card.locator('.mode-chips input[type=radio][name=mode]').count()===2,'AP/PP add form has two mode chips');
 ok(await card.locator('.mode-chips .mchip span').allInnerTexts().then(a=>a.join('|'))==='AP|PP','chips read AP | PP');
 ok(await card.locator('.mode-chips input[value=postpartum]').isChecked(),'PP chip is selected by default');
 ok(await card.locator('.ebl-field').isVisible(),'EBL shows with PP selected');
 await p.screenshot({path:path.join(SHOTS,'v67-appp-add-form-chips.png')});
 await card.locator('input[name=initials]').fill('TR');await card.locator('input[name=ga]').fill('39w1');await card.locator('button[type=submit]').click();await p.waitForTimeout(200);await dismissLog();
 x=await pat('appp:40');ok(x&&x.mode==='postpartum'&&x.ga==='39w1d','Postpartum (default chip) + GA 39w1 stays Postpartum ('+JSON.stringify(x)+')');
 card=p.locator('article.card[data-room="appp:41"]');await card.locator('.card-head').click();
 await card.locator('.mode-chips .mchip:has(input[value=antepartum])').click();
 ok(!(await card.locator('.ebl-field').isVisible()),'EBL hides when AP is tapped');
 await card.locator('input[name=initials]').fill('UV');await card.locator('input[name=ga]').fill('31w2');await card.locator('button[type=submit]').click();await p.waitForTimeout(200);await dismissLog();
 x=await pat('appp:41');ok(x&&x.mode==='antepartum','AP chip + GA saves Antepartum');
 await p.click('#unitTabs button[data-unit="ld"]');await p.waitForTimeout(150);
 card=p.locator('article.card[data-room="ld:15"]');await card.locator('.card-head').click();
 ok(await card.locator('select[name=mode]').count()===1&&await card.locator('.mode-chips').count()===0,'L&D add form keeps its Mode list');
 await card.locator('.card-head').click();
 await p.click('#unitTabs button[data-unit="all"]').catch(()=>{});

 // ---- 4. + Add patient from the Occupied view ----
 await p.click('#viewOcc');await p.waitForTimeout(150);
 ok(await p.locator('#addPatientBtn').isVisible(),'"+ Add patient" button visible in the Occupied view');
 ok(await p.locator('article.card.empty').count()===0,'Occupied view still hides empty rooms');
 await p.click('#addPatientBtn');
 ok(await p.evaluate(()=>document.getElementById('addPtMask').classList.contains('show')),'Add patient sheet opens');
 ok(await p.locator('#addPtRooms button[data-add-room="ld:12"]').count()===1&&await p.locator('#addPtRooms button[data-add-room="ld:9"]').count()===0,'sheet lists empty rooms only (LD 12 yes, occupied LD 9 no)');
 await p.screenshot({path:path.join(SHOTS,'v67-add-patient-sheet.png')});
 await p.click('#addPtRooms button[data-add-room="ld:12"]');await p.waitForTimeout(200);
 ok(!(await p.evaluate(()=>document.getElementById('addPtMask').classList.contains('show'))),'sheet closes after picking a room');
 ok(await p.getAttribute('#viewOcc','aria-pressed')==='true','still in the Occupied view');
 card=p.locator('article.card[data-room="ld:12"]');
 ok(await card.count()===1&&await card.evaluate(e=>e.classList.contains('open')),'picked room LD 12 shows open with its add form');
 ok(await p.evaluate(()=>document.activeElement&&document.activeElement.name==='initials'),'Initials box has focus');
 await p.screenshot({path:path.join(SHOTS,'v67-add-patient-occupied.png')});
 await card.locator('input[name=initials]').fill('WX');await card.locator('button[type=submit]').click();await p.waitForTimeout(200);await dismissLog();
 x=await pat('ld:12');ok(x&&x.initials==='WX','patient added to LD 12 from the Occupied view');
 ok(await p.evaluate(()=>addRoomKey==='')&&await p.locator('article.card.empty').count()===0,'no leftover empty card after adding');
 await p.click('#viewCheck');ok(!(await p.locator('#addPatientBtn').isVisible()),'"+ Add patient" hidden in Checkout');await p.click('#viewOcc');

 // ---- 5. "Don't ask again this shift" ----
 await dict('LD 13 YZ 3 cm');
 ok(await p.evaluate(()=>document.getElementById('logPromptMask').classList.contains('show')),'log question appears after an add');
 ok(await p.locator('#logPromptSkip').isVisible()&&(await p.locator('#logPromptSkip').innerText()).trim()==="Don't ask again this shift",'log question offers "Don\'t ask again this shift"');
 await p.screenshot({path:path.join(SHOTS,'v67-log-prompt-skip.png')});
 await p.click('#logPromptSkip');await p.waitForTimeout(150);
 ok(!(await p.evaluate(()=>document.getElementById('logPromptMask').classList.contains('show'))),'skip closes the question');
 const stored=await p.evaluate(()=>localStorage.getItem(LOGPROMPT_OFF_KEY()));const sid=await p.evaluate(()=>ShiftLog.Store().current().id);
 ok(stored===sid,'only the shift id is stored ('+stored+')');
 ok(!(await p.evaluate(()=>ShiftLog.Store().current().entries.some(e=>e.initials==='YZ'))),'skip does not add the patient to the log');
 await dict('LD 14 ZA 2 cm');
 ok(!(await p.evaluate(()=>document.getElementById('logPromptMask').classList.contains('show'))),'no log question for the next patient this shift');
 const c1=await p.locator('article.card[data-room="ld:14"] .card-head').count();
 if(c1){const c=p.locator('article.card[data-room="ld:14"]');if(!(await c.evaluate(e=>e.classList.contains('open'))))await c.locator('.card-head').click();}
 await p.evaluate(()=>localStorage.setItem(LOGPROMPT_OFF_KEY(),'s0'));
 await dict('LD 16 ZB 1 cm');
 ok(await p.evaluate(()=>document.getElementById('logPromptMask').classList.contains('show')),'a different (new) shift asks again');
 await dismissLog();

 // ---- 6. Dictation: confirm preview, corrections highlighted, fields filled, privacy ----
 const reqBefore=ext.length; let anyReq=0; const onReq=()=>anyReq++; p.on('request',onReq);
 ok(await p.getAttribute('#dictation','autocapitalize')==='off','dictation box no longer forces capitals');
 await p.fill('#dictation','LD 7 JD G to P one 39 and 2 S rom six ninety minus one happy pit GBS pause');await p.click('#parseBtn');
 const prev=await p.locator('#preview').innerText();
 ok(await p.locator('#preview .dict-fixes mark').count()>=3,'preview highlights the auto-corrections');
 ok(/heard “happy” → epidural/.test(prev)&&/heard “S rom” → SROM/.test(prev)&&/heard “GBS pause” → GBS positive/.test(prev)&&/heard “G to P 1” → G2 P1/.test(prev),'preview lists happy→epidural, S rom→SROM, GBS pause→GBS positive, G to P→G2 P1');
 ok(/spoken numbers: .*“six” → 6/.test(prev),'preview lists spoken numbers read as digits');
 ok(await p.locator('#preview .dict-fields li .k').count()>=8,'each parsed field shows with its label');
 await p.screenshot({path:path.join(SHOTS,'v67-dictation-preview.png')});
 await p.click('#parseConfirm');await p.waitForTimeout(150);await dismissLog();
 x=await pat('ld:7');ok(x&&x.initials==='JD'&&x.gp==='2/1'&&x.ga==='39w2d'&&x.exam==='6/90/-1'&&x.epidural==='yes'&&x.oxytocin==='on'&&x.gbs==='pos'&&x.indication==='SROM'&&!x.notes,'confirmed: G/P, GA, exam, epidural, pit, GBS+, Indication SROM saved, Notes empty ('+JSON.stringify(x)+')');
 await dict('AP 30 ZZ 29 G1P0 32w pre-e on mag');await dismissLog();
 x=await pat('appp:30');ok(x&&x.age==='29'&&x.indication==='preeclampsia'&&x.magnesium==='yes'&&x.mode==='antepartum'&&!x.notes,'Indication and Magnesium filled (not Notes) ('+JSON.stringify(x)+')');
 await dict('PP 25 XY SVD PPD 2 stable');await dismissLog();
 x=await pat('appp:25');ok(x&&x.ppd==='PPD 2'&&x.status==='stable'&&x.delivery==='SVD'&&!x.notes,'PPD/POD and Status filled (not Notes)');
 await dict('LD 8 MN 6 cm called Mrs. Smith at 501-555-0142 MRN 87654321 DOB 3/4/1991');await dismissLog();
 x=await pat('ld:8');ok(x&&x.exam==='6 cm'&&!/Smith|555|0142|87654321|1991/.test(x.notes),'privacy scrub still runs on dictated Notes ('+x.notes+')');
 const pv=await p.evaluate(()=>{const r=parseDictation('AP 31 KK 30w previa Dr. Jones aware call 501-555-0199');return {ind:r.applied.indication,notes:r.applied.notes||''};});
 ok(pv.ind==='previa'&&!/555|0199/.test(pv.notes),'Indication from dictation plus scrubbed Notes ('+JSON.stringify(pv)+')');
 const cook=await p.evaluate(()=>{const r=parseDictation('LD 11 TR Dr. Cook aware cook balloon in');return r.applied.cook;});ok(cook==='in','"Dr. Cook" left alone, "cook balloon in" read as Cook in');
 p.off('request',onReq); ok(anyReq===0&&ext.length===reqBefore,'dictation parse, preview and save made no network requests at all ('+anyReq+')');
 // The v65 GoatCounter page-visit counter (count.js, no patient data) is pre-existing; everything else must stay on this origin.
 const extOther=ext.filter(u=>!/^https:\/\/gc\.zgo\.at\/count\.js/.test(u));
 ok(extOther.length===0,'no network requests off this origin besides the pre-existing visit counter ('+extOther.join(', ')+')');
 ok(!errs.length,'no page errors '+errs.join(' | '));
 console.log(n-f+'/'+n+' passed');await b.close();process.exit(f?1:0);})();
