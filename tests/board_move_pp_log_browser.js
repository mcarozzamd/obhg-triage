// Unit board: Move room -> Switch to Postpartum option + Patient log room update (8 Dec 2026). Made-up initials only (AB, GH, JK, LM).
// Run: BASE=http://127.0.0.1:8973/ SHOTS=/workspace/obhg-board-move-age-2026-12-08 node tests/board_move_pp_log_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs'); const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8973/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-board-move-age-2026-12-08';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext(IPHONE); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  const card=r=>p.locator('article.card[data-room="'+r+'"]');
  const openCard=async r=>{const c=card(r); await c.scrollIntoViewIfNeeded(); if(await c.evaluate(el=>!el.classList.contains('open'))) await c.locator('.card-head').click();};
  const nameAt=async r=>{const c=card(r); if(!await c.count()) return '(no card)'; if(await c.evaluate(el=>el.classList.contains('empty'))) return '(empty)'; return (await c.locator('.ident .name').innerText()).trim();};
  const addTo=async(r,init,acceptLog)=>{
    await p.click('#viewAll'); const allTab=p.locator('#unitTabs button[data-unit="all"]'); if(await allTab.count()) await allTab.click(); await openCard(r);
    await card(r).locator('input[name="initials"]').fill(init);
    await card(r).locator('form.add-patient button[type="submit"]').click();
    const sel=acceptLog?'#logPromptMask.show #logPromptYes':'#logPromptMask.show #logPromptNo';
    if(await p.locator(sel).count()){ await p.click(sel); }
    await p.waitForSelector('article.card[data-room="'+r+'"]:not(.empty)');
    await p.evaluate(()=>{ document.querySelectorAll('.confirm-mask.show').forEach(m=>m.classList.remove('show')); });
  };
  const openMove=async r=>{ await openCard(r); await card(r).locator('button.move-room').click(); await p.waitForSelector('#moveMask.show'); };
  const pick=async k=>{ await p.locator('#moveBody button.move-pick[data-move-to="'+k+'"]').click(); };
  const ppState=()=>p.evaluate(()=>{const w=document.getElementById('movePpWrap');return {shown:!w.hidden, checked:document.getElementById('movePp').checked};});
  const logRows=()=>p.evaluate(()=>{const SL=ShiftLog, st=SL.Store(), sh=st.current(); return (sh.entries||[]).filter(e=>!e.voided).map(e=>({n:e.n,initials:e.initials,clinic:e.clinic,diagnosis:e.diagnosis,disposition:e.disposition}));});
  const modeOf=k=>p.evaluate(k=>{const q=state.patients[k]; return q?q.mode:null;},k);

  await p.goto(BASE+'board.html'); await p.waitForSelector('#board');
  await p.click('#viewAll');

  // AB in 2N 240 (Labor), added to the Patient log as well
  await addTo('ld:240','AB',true);
  ok(await modeOf('ld:240')==='labor','AB in 2N 240 is Labor');
  let rows=await logRows();
  ok(rows.some(r=>r.initials==='AB'&&r.clinic==='2N 240'),'AB is in today\'s Patient log as 2N 240: '+JSON.stringify(rows));
  // labor checklist data to confirm it is kept
  await openCard('ld:240');
  await p.evaluate(()=>{ const q=state.patients['ld:240']; q.fields=q.fields||{}; q.fields.exam={value:'6 cm',updated:new Date().toISOString()}; q.fields.oxytocin={value:'6',updated:new Date().toISOString()}; q.notes='Test labor note'; });
  const fieldsBefore=await p.evaluate(()=>JSON.stringify(state.patients['ld:240'].fields||{}));

  // toggle shown for Labor patient; no destination yet -> off
  await openMove('ld:240');
  let st=await ppState();
  ok(st.shown && !st.checked,'Labor patient: Switch to Postpartum shown, off before a room is picked '+JSON.stringify(st));
  await pick('ld:246');
  st=await ppState();
  ok(st.shown && !st.checked,'2N -> 2N room: toggle stays off '+JSON.stringify(st));
  await pick('2s:212');
  st=await ppState();
  ok(st.shown && st.checked,'2N -> 2S room: toggle defaults ON '+JSON.stringify(st));
  await p.locator('#movePpWrap').scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(SHOTS,'04-move-picker-switch-to-postpartum.png')});
  // user can turn it off, and changing rooms does not override the user's choice
  await p.locator('#movePp').uncheck();
  await pick('2s:214');
  st=await ppState();
  ok(!st.checked,'user choice (off) kept after picking another 2S room');
  await pick('2s:212');
  await p.locator('#movePp').check();
  await p.click('#moveGo');
  await p.waitForFunction(()=>!document.querySelector('#moveMask.show'));
  await p.waitForTimeout(200);
  ok(await nameAt('ld:240')==='(empty)' && await nameAt('2s:212')==='AB','AB moved 2N 240 -> 2S 212; old room freed');
  ok(await modeOf('2s:212')==='postpartum','AB card switched to Postpartum');
  const fieldsAfter=await p.evaluate(()=>JSON.stringify(state.patients['2s:212'].fields||{}));
  ok(fieldsAfter===fieldsBefore,'labor checklist data kept: '+fieldsAfter);
  const mv=await p.evaluate(()=>JSON.stringify(state.patients['2s:212'].roomMoves));
  ok(/"toPostpartum":true/.test(mv),'move history notes the switch: '+mv);
  await openCard('2s:212');
  const badge=await card('2s:212').locator('.badges').innerText();
  ok(/\bPP\b|Postpartum/.test(badge),'card badge shows postpartum: '+JSON.stringify(badge));
  ok(/switched to Postpartum/.test(await card('2s:212').locator('.room-moves').innerText()),'Room moves line shows switched to Postpartum');
  await p.evaluate(()=>{ const h=document.getElementById('boardToast'); if(h){h.classList.remove('show'); h.hidden=true;} });
  await card('2s:212').locator('.card-head').scrollIntoViewIfNeeded();
  await p.evaluate(()=>window.scrollBy(0,-80));
  await p.screenshot({path:path.join(SHOTS,'05-card-after-switch-to-postpartum.png')});

  rows=await logRows();
  const ab=rows.filter(r=>r.initials==='AB');
  ok(ab.length===1 && ab[0].clinic==='2S 212','Patient log entry for AB now shows 2S 212 (one row): '+JSON.stringify(rows));

  // Labor patient moved to 2S with toggle turned OFF -> stays Labor
  await addTo('ld:234','GH',false);
  await openMove('ld:234');
  await pick('2s:216');
  st=await ppState();
  ok(st.checked,'GH: default ON for 2N -> 2S');
  await p.locator('#movePp').uncheck();
  await p.click('#moveGo');
  await p.waitForFunction(()=>!document.querySelector('#moveMask.show'));
  ok(await modeOf('2s:216')==='labor','GH moved with toggle off: still Labor');
  rows=await logRows();
  ok(!rows.some(r=>r.initials==='GH'),'GH had no log entry; none created, no error');

  // Labor patient moved within 2N: toggle shown, default off
  await addTo('ld:248','JK',false);
  await openMove('ld:248');
  await pick('ld:250');
  st=await ppState();
  ok(st.shown && !st.checked,'JK 2N -> 2N: toggle shown, default off');
  await p.click('#moveCancel');

  // Non-labor patient (Postpartum in 2S): no toggle
  await addTo('2s:220','LM',false);
  await p.evaluate(()=>{ state.patients['2s:220'].mode='postpartum'; state.patients['2s:220'].modeSet=true; });
  await openMove('2s:220');
  st=await ppState();
  ok(!st.shown,'Postpartum patient: no Switch to Postpartum toggle');
  await p.click('#moveCancel');

  // Antepartum patient: no toggle
  await p.evaluate(()=>{ state.patients['2s:220'].mode='antepartum'; });
  await openMove('2s:220');
  st=await ppState();
  ok(!st.shown,'Antepartum patient: no Switch to Postpartum toggle');
  await p.click('#moveCancel');

  // persist
  await p.reload(); await p.waitForSelector('#board'); await p.click('#viewAll');
  ok(await modeOf('2s:212')==='postpartum' && await nameAt('2s:212')==='AB','Postpartum mode persists after reload');

  // Log screen shows new room
  await p.goto(BASE+'index.html#log');
  if(await p.locator('#profile-box:not([hidden]) #pf-name').count()){ await p.fill('#pf-name','Test Provider'); await p.click('#pf-save'); }
  await p.waitForSelector('#log-table',{state:'attached'});
  await p.waitForTimeout(400);
  const tbl=await p.locator('#log-table').innerText();
  ok(/AB/.test(tbl) && /2S 212/.test(tbl) && !/2N 240/.test(tbl),'log table shows AB in 2S 212: '+JSON.stringify(tbl.replace(/\s+/g,' ').slice(0,300)));
  await p.locator('#log-table').scrollIntoViewIfNeeded();
  await p.evaluate(()=>{ document.querySelectorAll('.logwrap').forEach(w=>{ w.style.overflow='visible'; }); });
  await p.screenshot({path:path.join(SHOTS,'06-patient-log-new-room.png')});

  ok(!errs.length,'no page errors: '+errs.join('|'));
  console.log((n-f)+'/'+n+' move postpartum/log checks');
  await b.close(); process.exitCode=f?1:0;
})();
