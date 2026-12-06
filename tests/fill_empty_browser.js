// Fill empty rooms only (6 Dec 2026): the Import board prompt on QR scan and pasted link, conflicts, the 24-hour discharge list,
// and a two-way QR exchange between two phones. Fake data only (dummy initials).
// Run: BASE=http://127.0.0.1:8931/ node tests/fill_empty_browser.js
const {chromium}=require('playwright-core');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const b64=o=>Buffer.from(JSON.stringify(o),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
const STANDALONE=()=>{try{Object.defineProperty(navigator,'standalone',{get:()=>true});}catch(e){}};
(async()=>{
  const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const mk=async()=>{const ctx=await br.newContext(IPHONE); await ctx.addInitScript(STANDALONE); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error') errs.push(m.text());}); p.on('dialog',d=>d.dismiss()); return {ctx,p,errs};};
  const now=()=>new Date().toISOString();
  const pt=(initials,extra)=>Object.assign({initials,mode:'labor',provider:'hospitalist',gp:'',ga:'',indication:'',next_step:'',next_due:null,status:'',updated:now(),fields:{}},extra||{});
  const seed=(p,map)=>p.evaluate(m=>{Object.keys(m).forEach(k=>{state.patients[k]=m[k];}); state.example=false; saveState(); render();},map);
  const open=async p=>{await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board'); await p.click('#viewAll').catch(()=>{});};
  const cards=p=>p.evaluate(()=>Object.keys(state.patients).filter(k=>state.patients[k]).sort().map(k=>k+'='+state.patients[k].initials));
  const closed=p=>p.waitForFunction(()=>!document.querySelector('#importBoardMask.show'));

  // ---------- Pasted link: preview, Cancel, Fill, conflicts ----------
  { const {ctx,p,errs}=await mk(); await open(p);
    await seed(p,{'ld:5':pt('CS',{indication:'local note'}),'ld:7':pt('MW'),'ld:9':pt('AA'),'ld:11':pt('DD')});
    // discharge DD through the real button
    await p.click('article[data-room="ld:11"] .card-head'); await p.click('article[data-room="ld:11"] button.discharge'); await p.click('#dischargeYes');
    await p.waitForFunction(()=>!state.patients['ld:11']);
    ok(await p.evaluate(()=>state.discharged.length===1&&state.discharged[0].initials==='DD'&&state.discharged[0].key==='ld:11'),'discharge writes an entry to the on-device discharge list');
    ok(await p.evaluate(()=>!('discharged' in exportPayload())),'the discharge list is never part of a shared board');
    const board={type:'obhg-ld-board',version:2,schema:2,site:'large',patients:{
      'ld:5':pt('CS',{indication:'newer remote note',updated:new Date(Date.now()+3600000).toISOString()}), // same patient, same room: kept
      'ld:7':pt('ZZ'),            // different patient in a filled room
      'ld:6':pt('AA'),            // AA is already in ld:9 here (moved)
      'ld:11':pt('DD'),           // discharged here
      'ld:12':pt('KL'),'ld:13':pt('QQ')},unassigned:[]};
    await p.click('#importPasteBtn'); await p.fill('#pasteInput',BASE+'board.html#board='+b64(board)); await p.click('#pasteGo'); await p.waitForSelector('#importBoardMask.show');
    const text=await p.locator('#importBoardText').innerText(), prev=await p.locator('#importBoardPreview').innerText();
    ok(/2 empty rooms will be filled, 1 filled room kept, 3 conflicts/.test(text),'preview counts: '+text.slice(0,80));
    ok(/Will fill \(2\)/.test(prev)&&/12 · KL/.test(prev)&&/13 · QQ/.test(prev),'preview lists the rooms that will be filled');
    ok(/Kept as they are \(1\)/.test(prev)&&/5 · CS/.test(prev),'preview lists the kept room');
    ok(/Conflicts[^\n]*\(3\)/.test(prev)&&/7: this phone has MW, the other phone has ZZ/.test(prev)&&/AA is in (LD )?9 here and (LD )?6 on the other phone/.test(prev)&&/DD \((LD )?11\) was discharged on this phone/.test(prev),'preview flags room mismatch, moved patient and discharged-not-restored');
    ok(await p.locator('#importBoardFill').innerText()==='Fill empty rooms only'&&await p.locator('#importBoardYes').innerText()==='Replace whole board'&&await p.locator('#importBoardNo').innerText()==='Cancel','buttons: Fill empty rooms only, Replace whole board, Cancel');
    const box=await p.locator('#importBoardFill').boundingBox(), box2=await p.locator('#importBoardYes').boundingBox();
    ok(box&&box2&&box.y<box2.y,'Fill empty rooms only is the first (default) choice');
    await p.screenshot({path:'/tmp/fill-empty-preview.png'});
    const before=await cards(p);
    await p.click('#importBoardNo'); await closed(p);
    ok(JSON.stringify(await cards(p))===JSON.stringify(before)&&/Nothing changed/.test(await p.locator('#loadSharedStatus').innerText()),'Cancel changes nothing');
    await p.click('#importPasteBtn'); await p.fill('#pasteInput',BASE+'board.html#board='+b64(board)); await p.click('#pasteGo'); await p.waitForSelector('#importBoardMask.show');
    await p.click('#importBoardFill'); await closed(p);
    const after=await cards(p);
    ok(JSON.stringify(after)===JSON.stringify(['ld:12=KL','ld:13=QQ','ld:5=CS','ld:7=MW','ld:9=AA']),'only the two empty rooms filled; CS, MW, AA untouched, DD not restored, AA not duplicated: '+after.join(' '));
    ok(await p.evaluate(()=>state.patients['ld:5'].indication)==='local note','same initials in the same room: the local card is not overwritten, even by a newer copy');
    await p.waitForFunction(()=>/Filled/.test(document.getElementById('loadSharedStatus').textContent));
    ok(/Filled 2 empty rooms[^.]*kept 1 filled room[^;]*; 3 conflicts not copied/.test(await p.locator('#loadSharedStatus').innerText()),'status line: '+(await p.locator('#loadSharedStatus').innerText()).slice(0,140));
    // discharge list survives a reload, and expires after 24 hours
    await p.reload(); await p.waitForSelector('#board');
    ok(await p.evaluate(()=>state.discharged.length===1),'discharge list survives a reload');
    await p.evaluate(()=>{state.discharged[0].at=new Date(Date.now()-25*3600000).toISOString(); return saveState();}); await p.reload(); await p.waitForSelector('#board');
    ok(await p.evaluate(()=>state.discharged.length===0),'a discharge older than 24 hours is dropped');
    // Replace whole board is still there and still replaces
    await p.click('#importPasteBtn'); await p.fill('#pasteInput',BASE+'board.html#board='+b64(board)); await p.click('#pasteGo'); await p.waitForSelector('#importBoardMask.show');
    ok(/removes the 5 on this device/.test(await p.locator('#importBoardPreview').innerText()),'Replace note says how many patients it would remove');
    await p.click('#importBoardYes'); await closed(p);
    ok((await cards(p)).length===6,'Replace whole board loads the incoming board as before (6 patients)');
    ok(errs.length===0,'paste page: no console errors '+errs.join('|')); await ctx.close(); }

  // ---------- Re-admitted patient is no longer blocked ----------
  { const {ctx,p,errs}=await mk(); await open(p);
    await seed(p,{'ld:11':pt('DD')}); await p.click('article[data-room="ld:11"] .card-head'); await p.click('article[data-room="ld:11"] button.discharge'); await p.click('#dischargeYes'); await p.waitForFunction(()=>!state.patients['ld:11']);
    await p.evaluate(()=>{addPatientToRoom('ld:14','DD','labor','','',{});}); await p.waitForTimeout(200);
    ok(await p.evaluate(()=>state.discharged.length===0),'adding the same initials back to a room clears the discharge entry');
    ok(errs.length===0,'readmit: no console errors '+errs.join('|')); await ctx.close(); }

  // ---------- Two phones, multi-code QR, both ways ----------
  const long='Fake indication text for a bigger payload '+'x'.repeat(90);
  const A={},B={}; const L=['AA','AB','AC','AD','AE','AF','AG','AH','AJ','AK'], M=['BA','BB','BC','BD','BE','BF','BG','BH','BJ','BK'];
  L.forEach((i,k)=>{A['ld:'+(1+k)]=pt(i,{indication:long});}); M.forEach((i,k)=>{B['ld:'+(11+k)]=pt(i,{indication:long});});
  A['ld:20']=pt('AX',{indication:long}); B['ld:20']=pt('BX',{indication:long});
  const showParts=async p=>{ await p.click('#shareBtn'); await p.click('#shareQr'); await p.waitForSelector('#qrMask.show');
    const m=(await p.locator('#qrCount').innerText()).match(/of (\d+)/); const parts=m?+m[1]:1;
    await p.click('#qrPause'); const imgs=[]; for(let i=0;i<parts;i++){ imgs.push(await p.evaluate(()=>document.getElementById('qrCanvas').toDataURL('image/png'))); await p.click('#qrNext'); await p.waitForTimeout(50);} 
    await p.click('#qrDone'); return imgs; };
  const scanIn=async(p,imgs)=>{ await p.evaluate(()=>{ window.__cv=document.createElement('canvas'); window.__cv.width=520; window.__cv.height=520; window.__cv.getContext('2d').fillRect(0,0,520,520); navigator.mediaDevices.getUserMedia=async()=>window.__cv.captureStream(15); });
    await p.click('#scanBtn'); await p.waitForSelector('#scanMask.show'); let done=false;
    for(const i of [...imgs.keys()].reverse()){
      await p.evaluate(src=>new Promise(res=>{const im=new Image(); im.onload=()=>{const c=window.__cv,x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); const k=Math.min(c.width/im.width,c.height/im.height); x.drawImage(im,(c.width-im.width*k)/2,(c.height-im.height*k)/2,im.width*k,im.height*k); res();}; im.src=src;}),imgs[i]);
      for(let t=0;t<30&&!done;t++){ await p.waitForTimeout(100); done=await p.locator('#importBoardMask.show').count()>0; if(t===12&&!done) break; }
      if(done) break; }
    if(!done) await p.waitForSelector('#importBoardMask.show',{timeout:8000}).catch(()=>{}); };
  { const a=await mk(), b=await mk(); await open(a.p); await open(b.p); await seed(a.p,A); await seed(b.p,B);
    const imgsA=await showParts(a.p), imgsB=await showParts(b.p);
    ok(imgsA.length>1&&imgsB.length>1,'both boards need several QR codes ('+imgsA.length+' and '+imgsB.length+')');
    await scanIn(b.p,imgsA);
    ok(/10 empty rooms will be filled, 0 filled rooms kept, 1 conflict/.test(await b.p.locator('#importBoardText').innerText()),'B scans A: '+(await b.p.locator('#importBoardText').innerText()).slice(0,90));
    ok(/20: this phone has BX, the other phone has AX/.test(await b.p.locator('#importBoardPreview').innerText()),'B sees the room-20 conflict');
    await b.p.click('#importBoardFill'); await closed(b.p);
    await scanIn(a.p,imgsB);
    ok(/9 empty rooms will be filled, 0 filled rooms kept, 1 conflict/.test(await a.p.locator('#importBoardText').innerText()),'A scans B: '+(await a.p.locator('#importBoardText').innerText()).slice(0,90));
    await a.p.click('#importBoardFill'); await closed(a.p);
    const ca=await cards(a.p), cb=await cards(b.p);
    const sameExcept20=JSON.stringify(ca.filter(x=>!x.startsWith('ld:20=')))===JSON.stringify(cb.filter(x=>!x.startsWith('ld:20=')));
    ok(ca.length===20&&cb.length===20&&sameExcept20,'after scanning each other both phones hold the same 19 shared patients plus their own room 20 (20 cards each)');
    ok(ca.includes('ld:20=AX')&&cb.includes('ld:20=BX'),'the conflicting room 20 keeps each phone\'s own patient');
    // scanning again changes nothing
    await scanIn(b.p,imgsA); ok(/0 empty rooms will be filled, 1 filled room kept|0 empty rooms will be filled, 10 filled rooms kept/.test(await b.p.locator('#importBoardText').innerText()),'scanning the same board again fills nothing: '+(await b.p.locator('#importBoardText').innerText()).slice(0,100));
    await b.p.click('#importBoardFill'); await closed(b.p);
    ok(/Nothing new to fill/.test(await b.p.locator('#loadSharedStatus').innerText()),'status says nothing new to fill');
    ok(a.errs.length+b.errs.length===0,'QR phones: no console errors '+a.errs.concat(b.errs).join('|'));
    await a.ctx.close(); await b.ctx.close(); }

  console.log((n-f)+'/'+n+' fill-empty-rooms checks'); await br.close(); process.exitCode=f?1:0;
})();
