// Unit board: Move room + Age on quick add (8 Dec 2026). Made-up initials only (AB, CD, EF).
// Run: BASE=http://127.0.0.1:8961/ SHOTS=/workspace/obhg-board-move-age-2026-12-08 node tests/board_move_age_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs'); const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8961/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-board-move-age-2026-12-08';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext(IPHONE); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'board.html'); await p.waitForSelector('#board');
  const dismissLog=async()=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
  const card=r=>p.locator('article.card[data-room="'+r+'"]');
  const openCard=async r=>{const c=card(r); await c.scrollIntoViewIfNeeded(); if(await c.evaluate(el=>!el.classList.contains('open'))) await c.locator('.card-head').click();};
  const nameAt=async r=>{const c=card(r); if(!await c.count()) return '(no card)'; if(await c.evaluate(el=>el.classList.contains('empty'))) return '(empty)'; return (await c.locator('.ident .name').innerText()).trim();};
  await p.click('#viewAll');

  // ---- Age on quick add ----
  await openCard('ld:240');
  const labels=await card('ld:240').locator('form.add-patient label').evaluateAll(ls=>ls.filter(l=>!l.hidden).map(l=>l.childNodes[0].textContent.trim()));
  ok(labels.includes('Age'),'quick-add form has an Age field (labels: '+labels.join(', ')+')');
  ok(labels.indexOf('Age')===labels.indexOf('Initials')+1,'Age sits right after Initials');
  await p.screenshot({path:path.join(SHOTS,'01-quick-add-age-field.png')});
  const qf=card('ld:240').locator('form.add-patient');
  await qf.locator('input[name="initials"]').fill('AB');
  await qf.locator('input[name="age"]').fill('31');
  await qf.locator('input[name="gp"]').fill('2/1');
  await qf.locator('input[name="ga"]').fill('39w1d');
  await qf.locator('button[type="submit"]').click();
  await dismissLog();
  await p.waitForSelector('article.card[data-room="ld:240"]:not(.empty)');
  await openCard('ld:240');
  ok(await card('ld:240').locator('input[data-core="age"]').inputValue()==='31','full card Age field shows 31 from quick add');
  ok(/31y/.test(await card('ld:240').locator('.card-head .sub').first().innerText()),'card header summary shows 31y');

  // other occupied rooms: 2N 244 = CD (occupied target), 2S 208 = EF
  const addPlain=async(r,init)=>{await p.click('#viewAll'); await openCard(r); await card(r).locator('input[name="initials"]').fill(init); await card(r).locator('form.add-patient button[type="submit"]').click(); await dismissLog(); await p.waitForSelector('article.card[data-room="'+r+'"]:not(.empty)');};
  await addPlain('ld:244','CD');
  await addPlain('2s:208','EF');

  // fill more AB details on the full card: notes, next step, nurse, a checklist chip
  await openCard('ld:240');
  const fillCore=async(k,v)=>{const el=card('ld:240').locator('[data-core="'+k+'"]').first(); await el.fill(v); await el.dispatchEvent('change'); await p.waitForTimeout(150); await openCard('ld:240');};
  await fillCore('notes','Test note one');
  await fillCore('next_step','Recheck later');
  await fillCore('nurse','RN Test');
  const chip=card('ld:240').locator('.chips button[data-field="exam"]').first();
  let chipVal='';
  if(await chip.count()){chipVal=await chip.getAttribute('data-value'); await chip.click(); await p.waitForTimeout(150); await openCard('ld:240');}
  const before=await p.evaluate(()=>JSON.stringify(state.patients['ld:240']));
  ok(/Test note one/.test(before) && /Recheck later/.test(before),'AB has notes and next step before move');

  // ---- Move room ----
  ok(await card('ld:240').locator('button.move-room').innerText().then(t=>t.trim()==='Move room'),'AB card has a Move room button');
  ok(await card('ld:240').locator('button.discharge').count()===1,'Discharge button still on the card');
  await card('ld:240').locator('button.move-room').click();
  await p.waitForSelector('#moveMask.show');
  const fromTxt=await p.locator('#moveFrom').innerText();
  ok(/Move AB from 2N 240 to:/.test(fromTxt),'move sheet title: '+JSON.stringify(fromTxt));
  const unitOrder=await p.locator('#moveBody .move-unit').evaluateAll(s=>s.map(x=>x.dataset.unit));
  ok(unitOrder[0]==='2s','2 South rooms are listed first for a 2 North patient (order: '+unitOrder.join(', ')+')');
  const occBtn=p.locator('#moveBody button.move-pick[aria-label^="2N 244"]');
  ok(await occBtn.isDisabled(),'occupied 2N 244 (CD) is disabled in the picker');
  ok(await p.locator('#moveBody button.move-pick[aria-label^="2S 208"]').isDisabled(),'occupied 2S 208 (EF) is disabled in the picker');
  ok(await p.locator('#moveBody button.move-pick[data-move-to="ld:240"]').count()===0,'current room is not offered');
  ok(await p.locator('#moveGo').isDisabled(),'Move button disabled until a room is picked');
  await p.screenshot({path:path.join(SHOTS,'02-move-room-picker.png')});
  await p.locator('#moveBody button.move-pick[data-move-to="2s:212"]').click();
  ok(await p.locator('#moveGo').innerText().then(t=>t.trim()==='Move to 2S 212'),'Move button reads Move to 2S 212');
  await p.click('#moveGo');
  await p.waitForFunction(()=>!document.querySelector('#moveMask.show'));
  await p.waitForTimeout(200);

  ok(await nameAt('ld:240')==='(empty)','old room 2N 240 is empty (freed)');
  ok(await nameAt('2s:212')==='AB','AB is now in 2S 212');
  ok(await nameAt('ld:244')==='CD' && await nameAt('2s:208')==='EF','other patients unchanged');
  const after=await p.evaluate(()=>JSON.stringify(state.patients['2s:212']));
  const a=JSON.parse(after), bf=JSON.parse(before);
  const strip=o=>{const c=JSON.parse(JSON.stringify(o)); delete c.roomMoves; delete c.mode; delete c.modeSet; return c;};
  ok(JSON.stringify(strip(a))===JSON.stringify(strip(bf)),'patient record identical after move except room-move history and the mode switch');
  ok(a.mode==='postpartum' && a.modeSet===true,'2N -> 2S default switched AB (Labor) to Postpartum (before: '+bf.mode+')');
  ok(a.age==='31','age preserved (31)');
  ok(Array.isArray(a.roomMoves)&&a.roomMoves.length===1&&a.roomMoves[0].fromLabel==='2N 240'&&a.roomMoves[0].toLabel==='2S 212','room-move history recorded: '+JSON.stringify(a.roomMoves));
  await openCard('2s:212');
  const mv=await card('2s:212').locator('.room-moves').innerText().catch(()=> '');
  ok(/2N 240 \u2192 2S 212/.test(mv),'card shows Room moves: '+JSON.stringify(mv.replace(/\n/g,' | ')));
  ok(await card('2s:212').locator('input[data-core="age"]').inputValue()==='31','full card Age still 31 after move');
  await card('2s:212').locator('.room-moves').scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(SHOTS,'03-moved-to-2s-card.png')});

  // persist across reload
  await p.reload(); await p.waitForSelector('#board'); await p.click('#viewAll');
  ok(await nameAt('2s:212')==='AB' && await nameAt('ld:240')==='(empty)','move persists after reload');

  // occupied target race: call commitMove with an occupied target directly
  const race=await p.evaluate(()=>{ moveCtx={from:'2s:212',to:'2s:208'}; document.getElementById('moveMask').classList.add('show'); commitMove(); const note=document.getElementById('moveNote').textContent; document.getElementById('moveMask').classList.remove('show'); moveCtx=null; return note; });
  ok(/occupied by EF/.test(race),'commit refuses an occupied target: '+JSON.stringify(race));
  ok(await nameAt('2s:208')==='EF' && await nameAt('2s:212')==='AB','no overwrite of occupied room');

  // Discharge still works on the moved patient
  await openCard('2s:212');
  await card('2s:212').locator('button.discharge').click();
  await p.waitForSelector('#dischargeMask.show');
  ok(/Discharge AB from room 2S 212\?/.test(await p.locator('#dischargeQ').innerText()),'discharge confirm names the new room 2S 212');
  await p.click('#dischargeNo');

  // no horizontal overflow on phone
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  ok(ov<=0,'no horizontal overflow at 390 px ('+ov+')');
  ok(!errs.length,'no page errors: '+errs.join('|'));
  console.log((n-f)+'/'+n+' move-room / quick-add age checks');
  await b.close(); process.exitCode=f?1:0;
})();
