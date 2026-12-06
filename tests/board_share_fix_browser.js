// Share with another device: tappable #board= link + readable preview; import prompt on a second device (1 Dec 2026).
// Fake initials only. Run: BASE=http://127.0.0.1:8942/ SHOTS=/path node tests/board_share_fix_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs');
const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8942/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-board-share-fix-2026-12-01';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};

(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const now=new Date().toISOString();

  // Phone A: occupied board with fake patients, open the share-link panel
  const a=await b.newContext({...IPHONE, acceptDownloads:true});
  const p=await a.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error') errs.push(m.text());});
  await p.goto(BASE+'board.html'); await p.waitForSelector('#board');
  await p.evaluate(now=>{
    const rec={site:'unit',schema:2,savedAt:now,example:false,patients:{
      'ld:248':{initials:'MW',age:'32',gp:'2/1',ga:'39w2d',mode:'labor',provider:'hospitalist',notes:'Pitocin running',updated:now,fields:{exam:{value:'6 cm',updated:now}}},
      '2s:270':{initials:'KL',age:'24',gp:'1/0',ga:'34w1d',mode:'antepartum',provider:'CNM',indication:'PPROM',updated:now,fields:{}}
    },unassigned:[]};
    return new Promise((res,rej)=>{const r=indexedDB.open('obhg-ld-board',1);r.onupgradeneeded=()=>r.result.createObjectStore('boards');r.onsuccess=()=>{const tx=r.result.transaction('boards','readwrite');tx.objectStore('boards').put(rec,'ldb.v2.unit');tx.oncomplete=()=>{r.result.close();res();};tx.onerror=()=>rej(tx.error);};});
  },now);
  await p.reload(); await p.waitForSelector('article.card[data-room="ld:248"]:not(.empty)');
  ok(await p.locator('#loadSharedBtn').innerText().then(t=>/Import board file/.test(t)),'Import board file button is labeled for Files');

  await p.click('#shareBtn');
  await p.waitForSelector('#shareMask.show');
  ok(await p.locator('#shareData').innerText().then(t=>/Share with another device/.test(t)),'share dialog offers Share with another device, not a data-file-first label');
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.screenshot({path:path.join(SHOTS,'01-share-dialog.png')});

  await p.click('#shareData');
  await p.waitForSelector('#shareLinkMask.show #shareLinkPreview');
  const preview=await p.locator('#shareLinkPreview').innerText();
  const url=await p.locator('#shareLinkUrlBox').innerText();
  ok(preview.startsWith('only use encrypted'),'preview starts with the share disclaimer');
  ok(/Open the link on a phone that has OB OnCall/.test(preview),'preview tells the other phone to open the link');
  ok(/2N 248 - MW/.test(preview) && /KL/.test(preview),'preview lists the patients in plain text');
  ok(!/"type"\s*:\s*"obhg-ld-board"/.test(preview) && !/"patients"\s*:/.test(preview),'preview is not raw JSON');
  ok(/#board=z?\./.test(url) || /#board=/.test(url),'panel has a #board= import link');
  const packed=await p.evaluate(async()=>{
    const url=await boardShareUrl();
    const token=url.split('#board=')[1];
    const data=await decodeBoardHash(token);
    return {url, token, compressed:/^z\./.test(token), n:Object.keys(data.patients||{}).length, has248:!!(data.patients&&data.patients['ld:248']), type:data.type, units:(data.units||[]).map(u=>u.code).join(','), len:url.length};
  });
  ok(packed.type==='obhg-ld-board' && packed.has248 && packed.n===2,'link payload includes both patients and the full board type');
  ok(packed.units.indexOf('2N')>=0 && packed.units.indexOf('2S')>=0,'link payload includes the room/unit layout, not only patients');
  ok(packed.compressed,'link uses compressed z. hash when it is shorter');
  ok(packed.len<20000,'compressed link stays a reasonable length ('+packed.len+' chars)');
  await p.screenshot({path:path.join(SHOTS,'02-share-link-preview.png')});

  // Legacy uncompressed #board= still imports
  const plainTok=await p.evaluate(()=>encodeHashJSON(exportPayload()));
  ok(!/^z\./.test(plainTok),'legacy encoder is uncompressed');

  // Phone B: fresh profile opens the link
  const bctx=await b.newContext(IPHONE);
  const q=await bctx.newPage();
  const errsB=[]; q.on('pageerror',e=>errsB.push(e.message));
  await q.goto(packed.url);
  await q.waitForSelector('#importBoardMask.show');
  const prompt=(await q.locator('#importBoardQ').innerText())+' '+(await q.locator('#importBoardText').innerText())+' '+(await q.locator('#importBoardPreview').innerText());
  ok(/Import this board\?/.test(prompt) && /2 patients/.test(prompt),'second device is asked Import this board? ('+prompt+')');
  ok(/2 empty rooms will be filled/.test(prompt) && /Replace whole board/.test(await q.locator('#importBoardYes').innerText()) && /nothing is sent to a server/.test(prompt),'prompt offers Fill empty rooms only (default) and Replace whole board, and stays on-device');
  await q.screenshot({path:path.join(SHOTS,'03-import-prompt.png')});
  await q.click('#importBoardFill');
  await q.waitForSelector('article.card[data-room="ld:248"]:not(.empty)');
  ok(await q.locator('article.card[data-room="ld:248"] .ident .name').innerText().then(t=>t.includes('MW')),'second device imported MW in 248');
  ok(await q.locator('article.card[data-room="2s:270"] .ident .name').innerText().then(t=>t.includes('KL')),'second device imported KL in 2 South 270');
  ok(await q.evaluate(()=>location.hash===''),'hash cleared after import on the second device');
  await q.evaluate(()=>window.scrollTo(0,0));
  await q.screenshot({path:path.join(SHOTS,'04-import-result.png')});

  // Uncompressed legacy link still works on a third fresh profile
  const cctx=await b.newContext(IPHONE);
  const r=await cctx.newPage();
  await r.goto(BASE+'board.html#board='+plainTok);
  await r.waitForSelector('#importBoardMask.show');
  await r.click('#importBoardFill');
  await r.waitForSelector('article.card[data-room="ld:248"]:not(.empty)');
  ok(await r.locator('article.card[data-room="ld:248"] .ident .name').innerText().then(t=>t.includes('MW')),'uncompressed #board= link still imports');
  await cctx.close();

  // Declining changes nothing on a fresh device
  const dctx=await b.newContext(IPHONE);
  const s=await dctx.newPage();
  await s.goto(packed.url);
  await s.waitForSelector('#importBoardMask.show');
  await s.click('#importBoardNo');
  await s.waitForFunction(()=>!document.querySelector('#importBoardMask.show'));
  ok(await s.locator('#loadSharedStatus').innerText().then(t=>/Nothing changed/.test(t)),'Not now leaves a fresh device unchanged');
  ok(await s.locator('article.card[data-room="ld:248"]:not(.empty)').count()===0,'declined link did not add MW');
  await dctx.close();

  // Import board file path (the AirDropped .json fallback)
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#shareLinkFile')]);
  const dest=path.join(SHOTS,'unit-board-unit-export.json');
  await dl.saveAs(dest);
  const raw=JSON.parse(fs.readFileSync(dest,'utf8'));
  ok(raw.type==='obhg-ld-board' && raw.patients['ld:248'].initials==='MW','saved data file contains the unit layout and patient entries');
  const ectx=await b.newContext({...IPHONE, acceptDownloads:true});
  const e=await ectx.newPage();
  await e.goto(BASE+'board.html'); await e.waitForSelector('#board');
  await e.setInputFiles('#loadShared', dest);
  await e.waitForSelector('#importBoardMask.show');
  await e.screenshot({path:path.join(SHOTS,'05-import-file-prompt.png')});
  await e.click('#importBoardFill');
  await e.waitForSelector('article.card[data-room="2s:270"]:not(.empty)');
  ok(await e.locator('article.card[data-room="2s:270"] .ident .name').innerText().then(t=>t.includes('KL')),'Import board file loads the AirDropped JSON onto a second device');
  await e.screenshot({path:path.join(SHOTS,'06-import-file-result.png')});
  await ectx.close();

  ok(!errs.length,'phone A has no page errors: '+errs.join(' | '));
  ok(!errsB.length,'phone B has no page errors: '+errsB.join(' | '));
  await a.close(); await bctx.close(); await b.close();
  console.log((n-f)+'/'+n+' board share-fix checks');
  process.exitCode=f?1:0;
})();
