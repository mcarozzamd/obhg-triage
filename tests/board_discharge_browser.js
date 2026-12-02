// Unit board: per-patient Discharge button (1 Dec 2026). Fake initials only (TT, QQ, ZZ).
// Run: BASE=http://127.0.0.1:8936/ SHOTS=/path node tests/board_discharge_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs');
const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8936/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-board-discharge-2026-12-01';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};

(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext(IPHONE); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'board.html'); await p.waitForSelector('#board');
  const dismissLog=async()=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
  const acceptLog=async()=>{const yes=p.locator('#logPromptMask.show #logPromptYes'); if(await yes.count()){await yes.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};

  const addTo=async(room, initials, accept)=>{
    await p.click('#viewAll');
    const card=p.locator('article.card[data-room="'+room+'"]');
    await card.scrollIntoViewIfNeeded();
    if(await card.evaluate(el=>!el.classList.contains('open'))) await card.locator('.card-head').click();
    await card.locator('input[name="initials"]').fill(initials);
    await card.locator('form.add-patient button[type="submit"]').click();
    if(accept) await acceptLog(); else await dismissLog();
    await p.waitForSelector('article.card[data-room="'+room+'"]:not(.empty)');
  };

  await addTo('ld:248','TT',true);
  await addTo('ld:250','QQ',false);

  // Open TT; Discharge is in the open card, not a header control
  const tt=p.locator('article.card[data-room="ld:248"]');
  if(!await tt.evaluate(el=>el.classList.contains('open'))) await tt.locator('.card-head').click();
  await tt.locator('button.discharge').scrollIntoViewIfNeeded();
  ok(await tt.locator('button.discharge').innerText().then(t=>t.trim()==='Discharge'),'opened card has a button labeled exactly Discharge');
  ok(await p.locator('article.card[data-room="ld:248"] button.discharge').count()===1,'one Discharge button on the TT card');
  const btnBox=await tt.locator('button.discharge').boundingBox();
  const cardBox=await tt.boundingBox();
  ok(btnBox && cardBox && btnBox.y+8>cardBox.y+40,'Discharge sits in the card body, not the header');
  await p.evaluate(()=>window.scrollBy(0,40));
  await p.screenshot({path:path.join(SHOTS,'01-open-card-discharge-button.png')});

  // Cancel leaves TT in place
  await tt.locator('button.discharge').click();
  await p.waitForSelector('#dischargeMask.show');
  const q=await p.locator('#dischargeQ').innerText();
  const tx=await p.locator('#dischargeText').innerText();
  ok(/Discharge TT from room 2N 248\?/.test(q),'confirm title is Discharge TT from room 2N 248? (got '+JSON.stringify(q)+')');
  ok(/This removes her from the board on this device\./.test(tx),'confirm body explains the removal is on this device');
  ok(await p.locator('#dischargeYes').innerText().then(t=>t.trim()==='Yes') && await p.locator('#dischargeNo').innerText().then(t=>t.trim()==='No'),'confirm actions are Yes and No');
  await p.screenshot({path:path.join(SHOTS,'02-discharge-confirm.png')});
  await p.click('#dischargeNo');
  await p.waitForFunction(()=>!document.querySelector('#dischargeMask.show'));
  ok(await p.locator('article.card[data-room="ld:248"]:not(.empty) .ident .name').innerText().then(t=>t.trim()==='TT'),'No leaves TT in room 248');
  ok(await p.locator('article.card[data-room="ld:250"]:not(.empty) .ident .name').innerText().then(t=>t.trim()==='QQ'),'QQ is still in room 250 after cancel');

  // Yes discharges only TT
  if(!await tt.evaluate(el=>el.classList.contains('open'))) await tt.locator('.card-head').click();
  await tt.locator('button.discharge').click();
  await p.waitForSelector('#dischargeMask.show');
  await p.click('#dischargeYes');
  await p.waitForFunction(()=>!document.querySelector('#dischargeMask.show'));
  await p.waitForSelector('article.card[data-room="ld:248"].empty');
  ok(await p.locator('article.card[data-room="ld:248"].empty').count()===1,'room 248 shows Empty after Discharge');
  ok(await p.locator('article.card[data-room="ld:250"]:not(.empty) .ident .name').innerText().then(t=>t.trim()==='QQ'),'QQ remains after TT is discharged');
  const toast=await p.locator('#boardToast.show').innerText().catch(()=> '');
  ok(/Discharged TT/.test(toast),'toast says Discharged TT (got '+JSON.stringify(toast)+')');
  await p.screenshot({path:path.join(SHOTS,'03-board-after-discharge.png')});

  // Export/share payload no longer has TT; QQ remains; purge window unchanged
  const pack=await p.evaluate(()=>{
    const pay=exportPayload();
    return {
      hasTT:!!(pay.patients['ld:248']),
      qq:(pay.patients['ld:250']&&pay.patients['ld:250'].initials)||'',
      un:(pay.unassigned||[]).length,
      purgeH:typeof PURGE_H==='number'?PURGE_H:null
    };
  });
  ok(!pack.hasTT && pack.qq==='QQ','export/share payload dropped TT and kept QQ');
  ok(pack.purgeH===24,'24-hour auto-purge window is unchanged');

  // Patient log still has the TT row written before discharge
  const log=await p.evaluate(()=>{
    const o=JSON.parse(localStorage.getItem('shiftlog_logs')||'{}');
    const sh=Object.values(o).find(x=>!x.end) || Object.values(o)[0];
    return (sh&&sh.entries||[]).filter(e=>!e.voided).map(e=>({initials:e.initials,clinic:e.clinic}));
  });
  ok(log.some(e=>e.initials==='TT'),'discharging TT does not remove her from the patient log ('+JSON.stringify(log)+')');

  // Unassigned discharge
  await p.evaluate(()=>{
    state.unassigned=state.unassigned||[];
    state.unassigned.push({initials:'ZZ',mode:'postpartum',provider:'hospitalist',fields:{},updated:iso(clock())});
    saveState(); render();
  });
  // Unassigned list shows on the All units tab
  const unTab=p.locator('#unitTabs button, .unit-tabs button, button[data-unit="all"]').first();
  if(await p.locator('#unassignedWrap article.card').count()===0){
    const allUnit=p.locator('button:has-text("All units")');
    if(await allUnit.count()) await allUnit.click();
  }
  await p.waitForSelector('#unassignedWrap article.card button.discharge');
  const unCard=p.locator('#unassignedWrap article.card').filter({hasText:'ZZ'});
  ok(await unCard.count()===1,'unassigned ZZ is on the board');
  await unCard.locator('button.discharge').scrollIntoViewIfNeeded();
  await unCard.locator('button.discharge').click();
  await p.waitForSelector('#dischargeMask.show');
  const uq=await p.locator('#dischargeQ').innerText();
  ok(/Discharge ZZ \(no room\)\?/.test(uq),'unassigned confirm is Discharge ZZ (no room)? (got '+JSON.stringify(uq)+')');
  await p.screenshot({path:path.join(SHOTS,'04-unassigned-discharge-confirm.png')});
  await p.click('#dischargeYes');
  await p.waitForFunction(()=>!document.querySelector('#dischargeMask.show'));
  ok(await p.locator('#unassignedWrap article.card').count()===0,'unassigned ZZ is gone after Discharge');
  ok(await p.locator('article.card[data-room="ld:250"]:not(.empty) .ident .name').innerText().then(t=>t.trim()==='QQ'),'QQ still intact after unassigned discharge');
  const toast2=await p.locator('#boardToast.show').innerText().catch(()=> '');
  ok(/Discharged ZZ/.test(toast2),'toast says Discharged ZZ (got '+JSON.stringify(toast2)+')');
  const afterUn=await p.evaluate(()=>((exportPayload().unassigned)||[]).map(x=>x.initials));
  ok(!afterUn.includes('ZZ'),'export payload has no unassigned ZZ');

  ok(!errs.length,'no page errors: '+errs.join(' | '));
  console.log((n-f)+'/'+n+' discharge checks');
  await b.close(); process.exitCode=f?1:0;
})();
