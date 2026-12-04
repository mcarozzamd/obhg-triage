// Unit board browser checks (30 Nov 2026): legacy migration, large preset, unit tabs, AP/PP fields,
// dictation with unit codes, search, rooms editor, no branding; screenshots.
// Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/unit_board_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs');
const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/medical/meddir/site-director/unit-board/app-preview';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3};

(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const watch=p=>{const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error') errs.push(m.text());}); return errs;};
  const dismissLog=async p=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};

  // 1) Old saved labor-board data (bare room keys, in IndexedDB and in older localStorage) migrates into the L&D unit.
  {
    const ctx=await b.newContext(IPHONE); const p=await ctx.newPage(); const errs=watch(p);
    await p.goto(BASE+'board.html'); await p.waitForSelector('#board');
    await p.evaluate(async()=>{
      const now=new Date().toISOString();
      const rec={site:'unit',savedAt:now,example:false,asOf:null,unassigned:[],patients:{'236':{initials:'QZ',mode:'labor',provider:'hospitalist',updated:now,fields:{exam:{value:'7 cm',updated:now}}},'999':{initials:'XR',mode:'postpartum',updated:now,fields:{}}}};
      await new Promise((res,rej)=>{const r=indexedDB.open('obhg-ld-board',1);r.onupgradeneeded=()=>r.result.createObjectStore('boards');r.onsuccess=()=>{const tx=r.result.transaction('boards','readwrite');tx.objectStore('boards').put(rec,'ldb.v2.unit');tx.oncomplete=()=>{r.result.close();res();};tx.onerror=()=>rej(tx.error);};});
      localStorage.removeItem('ldb.layout.v1.unit');
      localStorage.setItem('ldb.v2.demo', JSON.stringify({site:'demo',savedAt:now,patients:{'104':{initials:'LS',mode:'labor',updated:now,fields:{}}},unassigned:[]}));
    });
    await p.reload(); await p.waitForSelector('#board');
    ok(await p.locator('article.card[data-room="ld:236"] .ident .name').innerText().then(t=>t.includes('QZ')).catch(()=>false),'legacy IndexedDB room 236 shows in the L&D unit');
    ok(await p.locator('article.card[data-room="ld:999"]').count()===1,'legacy room not on the room list is kept (added to L&D), not dropped');
    const rec=await p.evaluate(()=>new Promise(res=>{const r=indexedDB.open('obhg-ld-board',1);r.onsuccess=()=>{const g=r.result.transaction('boards').objectStore('boards').get('ldb.v2.unit');g.onsuccess=()=>{res(g.result);r.result.close();};};}));
    void rec;
    await p.goto(BASE+'board.html?site=demo'); await p.waitForSelector('#board');
    ok(await p.locator('article.card[data-room="ld:104"]').count()===1,'older localStorage demo board migrates into L&D 104');
    ok(await p.evaluate(()=>localStorage.getItem('ldb.v2.demo'))===null,'old localStorage copy removed after the move to IndexedDB');
    ok(!(await p.locator('#unitTabs').isVisible()),'single-unit board hides unit tabs (default and demo look as before)');
    ok(!errs.length,'no console errors (migration): '+errs.join(' | '));
    await ctx.close();
  }

  // 2) Large preset: 113 rooms, unit tabs, AP/PP fields, dictation, search, rooms editor.
  {
    const ctx=await b.newContext(IPHONE); const p=await ctx.newPage(); const errs=watch(p);
    await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board');
    ok(await p.locator('#siteName').innerText().then(t=>t==='Large unit · Unit board'),'?unit=large opens the large preset');
    const tabs=await p.locator('#unitTabs button').allInnerTexts();
    ok(tabs.length===3 && /All units\s*0\/113/.test(tabs[0]) && /LD\s*0\/20/.test(tabs[1]) && /AP\/PP\s*0\/93/.test(tabs[2]),'tabs: All units 0/113, LD 0/20, AP/PP 0/93 ('+tabs.join(' | ')+')');
    const t0=Date.now(); await p.click('#viewAll'); await p.waitForSelector('.room-grid article.card.mini'); const ms=Date.now()-t0;
    ok(await p.locator('article.card.empty').count()===113,'All view lists all 113 empty rooms as compact tiles');
    ok(ms<1500,'All view with 113 rooms renders quickly ('+ms+' ms)');
    // add an AP/PP patient from a tile
    await p.click('#unitTabs button[data-unit="appp"]');
    await p.click('article.card.empty[data-room="appp:57"] .card-head');
    await p.fill('article[data-room="appp:57"] form.add-patient input[name="initials"]','PQ');
    const opts=await p.locator('article[data-room="appp:57"] select[name="mode"] option').allInnerTexts();
    ok(opts.join('|')==='Antepartum|Postpartum','AP/PP room offers Antepartum or Postpartum only');
    await p.selectOption('article[data-room="appp:57"] select[name="mode"]','postpartum');
    await p.click('article[data-room="appp:57"] form.add-patient button[type="submit"]'); await dismissLog(p);
    await p.waitForSelector('article.card[data-room="appp:57"]:not(.empty).open');
    ok(await p.locator('article[data-room="appp:57"] input[data-field="ppd"]').count()===1,'PP room shows PPD / POD');
    ok(await p.locator('article[data-room="appp:57"] input[data-field="labs"]').count()===1,'AP/PP room shows Pending labs');
    ok(await p.locator('article[data-room="appp:57"] input[data-field="exam"]').count()===0,'AP/PP room does not show the labor cervical exam');
    await p.fill('article[data-room="appp:57"] input[data-field="ppd"]','POD 1'); await p.locator('article[data-room="appp:57"] input[data-field="ppd"]').blur();
    await p.click('article[data-room="appp:57"] .chips button[data-field="unit_status"][data-value="watch"]');
    await p.waitForTimeout(150);
    ok(await p.locator('article[data-room="appp:57"] .badge.st-watch').count()===1,'status Watch closely shows as a badge');
    // dictation: same room number in two units
    await p.click('#unitTabs button[data-unit="all"]');
    await p.fill('#dictation','12 AB 6 cm'); await p.click('#parseBtn');
    ok(await p.locator('#preview .err').innerText().then(t=>/Labor & Delivery and Antepartum/.test(t)),'room 12 on both units asks for the unit code');
    await p.click('#parseCancel');
    await p.fill('#dictation','LD 12 AB 6 cm pit 4'); await p.click('#parseBtn'); await p.click('#parseConfirm'); await dismissLog(p);
    ok(await p.locator('article.card[data-room="ld:12"] .ident .name').innerText().then(t=>t.includes('AB')),'LD 12 dictation lands in L&D 12');
    await p.fill('#dictation','AP 12 CD 31w2d'); await p.click('#parseBtn'); await p.click('#parseConfirm'); await dismissLog(p);
    ok(await p.locator('article.card[data-room="appp:12"].antepartum').count()===1,'AP 12 dictation lands in AP/PP 12 tagged antepartum');
    // initials with a number suffix (CS2) via dictation and the add form
    await p.fill('#dictation','LD 7 CS2 5 cm'); await p.click('#parseBtn'); await p.click('#parseConfirm'); await dismissLog(p);
    ok(await p.locator('article.card[data-room="ld:7"] .ident .name').innerText().then(t=>t.trim()==='CS2'),'dictation keeps the CS2 suffix');
    await p.click('#viewAll'); await p.click('article.card.empty[data-room="ld:8"] .card-head');
    await p.fill('article[data-room="ld:8"] form.add-patient input[name="initials"]','cs12'); await p.click('article[data-room="ld:8"] form.add-patient button[type="submit"]'); await dismissLog(p);
    ok(await p.locator('article.card[data-room="ld:8"] .ident .name').innerText().then(t=>t.trim()==='CS12'),'add form accepts CS12');
    await p.click('#viewOcc');
    // stale flag at 8 hours
    const stale=await p.evaluate(()=>{const now=new Date();const h=x=>new Date(now-x*3600000).toISOString();return [isStale(h(5),now),isStale(h(7.9),now),isStale(h(8.1),now)];});
    ok(stale[0]===false && stale[1]===false && stale[2]===true,'stale flag turns on after 8 h, not at 5 h ('+stale+')');
    // search
    await p.click('#viewAll');
    await p.fill('#boardSearch','57');
    ok(await p.locator('#board article.card').count()===1,'search 57 shows only room 57');
    await p.fill('#boardSearch','cd');
    ok(await p.locator('#board article.card:not(.empty)').count()===1,'search by initials finds CD');
    await p.fill('#boardSearch','');
    // persist
    await p.reload(); await p.waitForSelector('#board');
    ok(await p.locator('article.card[data-room="appp:57"]').count()===1,'AP/PP patient persists after reload');
    // rooms editor
    await p.click('#roomsBtn'); await p.waitForSelector('#roomsMask.show fieldset.unit-edit');
    ok(await p.locator('fieldset.unit-edit').count()===2,'rooms editor shows two units');
    ok(await p.locator('fieldset.unit-edit[data-i="1"] input[data-k="rooms"]').inputValue().then(v=>v==='1-93'),'AP/PP range shows as 1-93');
    await p.fill('fieldset.unit-edit[data-i="1"] input[data-k="rooms"]','1-50'); await p.locator('fieldset.unit-edit[data-i="1"] input[data-k="rooms"]').blur();
    await p.waitForSelector('fieldset.unit-edit[data-i="1"] .ue-count:has-text("50 rooms")');
    await p.fill('fieldset.unit-edit[data-i="0"] input[data-k="one"]','21'); await p.click('fieldset.unit-edit[data-i="0"] button[data-act="add"]');
    ok(await p.locator('fieldset.unit-edit[data-i="0"] .ue-count').innerText().then(t=>t==='21 rooms'),'single room 21 added to L&D');
    await p.click('#addUnit');
    await p.fill('fieldset.unit-edit[data-i="2"] input[data-k="rooms"]','201-212'); await p.locator('fieldset.unit-edit[data-i="2"] input[data-k="rooms"]').blur();
    await p.waitForTimeout(100);
    await p.click('#roomsSave');
    ok(await p.locator('#roomsMsg').innerText().then(t=>/1 patient is in a room you removed/.test(t)),'removing room 57 warns that its patient moves to Unassigned');
    await p.screenshot({path:path.join(SHOTS,'iphone-rooms-editor-warning.png')});
    await p.click('#roomsSave');
    await p.waitForFunction(()=>!document.querySelector('#roomsMask').classList.contains('show'));
    const tabs2=await p.locator('#unitTabs button').allInnerTexts();
    ok(tabs2.length===4 && /LD\s*\d\/21/.test(tabs2[1]) && /AP\/PP\s*\d\/50/.test(tabs2[2]) && /PP\s*0\/12/.test(tabs2[3]),'saved layout: LD 21, AP/PP 50, new PP 12 ('+tabs2.join(' | ')+')');
    await p.click('#unitTabs button[data-unit="all"]');
    ok(await p.locator('#unassignedWrap').innerText().then(t=>t.includes('PQ') && t.includes('Was in AP/PP 57')),'patient from removed room 57 kept as Unassigned');
    // preset back
    await p.click('#roomsBtn'); await p.selectOption('#presetSel','large'); await p.click('#presetApply'); await p.click('#roomsSave');
    await p.waitForFunction(()=>!document.querySelector('#roomsMask').classList.contains('show'));
    ok(/AP\/PP\s*\d\/93/.test((await p.locator('#unitTabs button').allInnerTexts())[2]),'preset restores AP/PP 1-93');
    const txt=await p.evaluate(()=>{const s=document.querySelector('#programSite'); /* the Site picker names the site on purpose */ return document.body.innerText.replace(s?[...s.options].map(o=>o.text).join('\n'):'','')+' '+document.title;});
    ok(!/st\.?\s*david|obhg|christus|austin|reviewed by|draft/i.test(txt),'no hospital or group branding, reviewed-by or draft text on the board');
    ok(!errs.length,'no console errors (large preset): '+errs.join(' | '));
    await ctx.close();
  }

  // 3) Screenshots with the fictional large-unit example.
  {
    const ctx=await b.newContext(IPHONE); const p=await ctx.newPage(); const errs=watch(p);
    await p.goto(BASE+'board.html?unit=large&example=1&tab=ld'); await p.waitForSelector('#board article.card');
    await p.click('article.card[data-room="ld:4"] .card-head'); await p.waitForTimeout(150);
    await p.screenshot({path:path.join(SHOTS,'iphone-ld-view.png')});
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.click('#unitTabs button[data-unit="appp"]'); await p.waitForTimeout(100);
    await p.click('article.card[data-room="appp:12"] .card-head'); await p.waitForTimeout(150);
    await p.locator('#unitTabs').scrollIntoViewIfNeeded();
    await p.evaluate(()=>{const e=document.querySelector('#board');window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-170);});
    await p.screenshot({path:path.join(SHOTS,'iphone-appp-view.png')});
    await p.click('#viewAll'); await p.waitForTimeout(100);
    await p.evaluate(()=>{const e=document.querySelector('.room-grid');window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-200);});
    await p.screenshot({path:path.join(SHOTS,'iphone-appp-all-rooms.png')});
    await p.goto(BASE+'board.html?unit=large&dialog=rooms'); await p.waitForSelector('#roomsMask.show fieldset.unit-edit');
    await p.screenshot({path:path.join(SHOTS,'iphone-rooms-editor.png')});
    ok(!errs.length,'no console errors (screens): '+errs.join(' | '));
    await ctx.close();
    const d=await b.newContext({viewport:{width:1280,height:800}}); const q=await d.newPage();
    await q.goto(BASE+'board.html?unit=large&example=1&tab=all'); await q.waitForSelector('#board article.card');
    await q.screenshot({path:path.join(SHOTS,'desktop-1280x800.png')});
    await q.goto(BASE+'board.html?unit=large&dialog=rooms'); await q.waitForSelector('#roomsMask.show');
    await q.screenshot({path:path.join(SHOTS,'desktop-rooms-editor.png')});
    await d.close();
  }
  // 4) Readable share and print: PDF (default share), plain-text body, print view; Save data file still in the link-share panel.
  {
    const {execFileSync}=require('child_process');
    const ctx=await b.newContext({...IPHONE, acceptDownloads:true}); const p=await ctx.newPage(); const errs=watch(p);
    await p.goto(BASE+'board.html?unit=large&example=1'); await p.waitForSelector('#board article.card');
    const [dl]=await Promise.all([p.waitForEvent('download'),(async()=>{await p.click('#shareBtn'); await p.click('#shareConfirm');})()]);
    const pdfPath=path.join(SHOTS,'after-share-example.pdf'); await dl.saveAs(pdfPath);
    ok(dl.suggestedFilename().endsWith('.pdf'),'Share board sends a PDF ('+dl.suggestedFilename()+')');
    const txt=execFileSync('pdftotext',['-layout',pdfPath,'-']).toString();
    ok(/LARGE UNIT - UNIT BOARD/.test(txt) && /LABOR & DELIVERY/.test(txt) && /ANTEPARTUM \/ POSTPARTUM/.test(txt),'PDF has the title and both unit sections');
    ok(/\bAL\b/.test(txt) && /Mag 2 g\/h/.test(txt) && /POD 1/.test(txt) && /5\/60\/-1/.test(txt),'PDF shows L&D and AP/PP details in plain words');
    ok(!/[{}"]\s*:|"patients"/.test(txt),'PDF has no raw JSON');
    execFileSync('pdftoppm',['-png','-r','110','-f','1','-l','1',pdfPath,path.join(SHOTS,'after-share-pdf-page')]);
    const body=await p.evaluate(()=>boardText());
    fs.writeFileSync(path.join(SHOTS,'after-share-body.txt'),body);
    ok(body.startsWith('only use encrypted') && /AP\/PP 12 - AL - AP/.test(body) && !/[^\x09\x0a\x20-\x7e]/.test(body),'message body is a plain-text summary (ASCII, no code)');
    await p.click('#shareBtn'); await p.click('#shareData');
    await p.waitForSelector('#shareLinkMask.show #shareLinkPreview');
    const prev=await p.locator('#shareLinkPreview').innerText();
    const url=await p.locator('#shareLinkUrlBox').innerText();
    ok(prev.startsWith('only use encrypted') && /Open the link/.test(prev) && !/"type"\s*:\s*"obhg-ld-board"/.test(prev),'Share with another device preview is readable, not raw JSON');
    ok(/#board=/.test(url),'share panel includes a board import link');
    ok(await p.evaluate(()=>document.getElementById('shareLinkMask')._share.url).then(u=>/#board=/.test(u)),'share pack holds the full import link');
    const [dl2]=await Promise.all([p.waitForEvent('download'),p.click('#shareLinkFile')]);
    ok(dl2.suggestedFilename().endsWith('.json'),'Save data file is still available in the share panel');
    await p.click('#shareLinkDone',{force:true});
    await p.emulateMedia({media:'print'});
    await p.evaluate(()=>renderPrintView());
    ok(await p.locator('#printView table').count()===2 && await p.locator('#board').isHidden(),'print view: one clean table per unit, app chrome hidden');
    await p.pdf({path:path.join(SHOTS,'after-print.pdf'),format:'Letter',landscape:true,printBackground:true}).catch(()=>{});
    ok(!errs.length,'no console errors (share/print): '+errs.join(' | '));
    await ctx.close();
  }

  console.log((n-f)+'/'+n+' unit board browser checks; screenshots in '+SHOTS);
  await b.close();
  process.exitCode=f?1:0;
})();
