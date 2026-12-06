// One-tap links (#board=, #log=, #bundle=), Load shared log, and the Charges field (30 Nov 2026). Fake data only.
// Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/share_links_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs'), path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/medical/meddir/site-director/unit-board/app-preview';
const b64=o=>Buffer.from(JSON.stringify(o),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const docBoard=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/doc_fake_board.json'),'utf8'));
const docLog=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/doc_fake_log_store.json'),'utf8'));
const PROFILE=JSON.stringify({name:'Test User',title:'MD',site:'My unit',retention:30});
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error') errs.push(m.text());});
  const dialogs=[]; let answer=true; p.on('dialog',d=>{dialogs.push(d.message()); answer?d.accept():d.dismiss();});
  const importPrompt=async()=>{await p.waitForSelector('#importBoardMask.show'); return (await p.locator('#importBoardText').innerText())+' '+(await p.locator('#importBoardPreview').innerText())+' '+(await p.locator('#importBoardQ').innerText());};
  const finishImport=async yes=>{const t=await importPrompt(); if(yes) await p.click('#importBoardFill'); else await p.click('#importBoardNo'); await p.waitForFunction(()=>!document.querySelector('#importBoardMask.show')); return t;};

  // Board link (Doc's converter output, single-unit format)
  await p.goto(BASE+'board.html#board='+b64(docBoard));
  const m1=await finishImport(true);
  await p.waitForSelector('article.card[data-room="ld:236"]');
  ok(/Import this board\?/.test(m1) && /3 patients/.test(m1),'board link asks first: '+m1);
  ok(await p.evaluate(()=>location.hash==='' && !location.href.includes('board=')),'hash cleared from the address bar after import');
  ok(await p.locator('#board article.card:not(.empty)').count()===3,'Doc board: 3 cards loaded');
  // Declined link changes nothing
  const before=await p.locator('#board article.card:not(.empty)').count();
  await p.goto(BASE+'board.html?site=unit#board='+b64({...docBoard,patients:{}})); await p.waitForSelector('#board');
  const m2=await finishImport(false);
  ok(await p.locator('#board article.card:not(.empty)').count()===before && await p.locator('#loadSharedStatus').innerText().then(t=>/Nothing changed/.test(t)),'declined link leaves the board as it was');
  // Multi-unit link (new Unit board format with units)
  const multi={type:'obhg-ld-board',version:2,schema:2,savedAt:new Date().toISOString(),units:[{id:'ld',name:'Labor & Delivery',code:'LD',kind:'ld',rooms:'1-20'},{id:'appp',name:'Antepartum / Postpartum',code:'AP/PP',kind:'appp',rooms:'1-93'}],
    patients:{'ld:3':{initials:'XA',mode:'labor',updated:new Date().toISOString(),fields:{exam:{value:'4 cm',updated:new Date().toISOString()}}},'appp:61':{initials:'XB',mode:'postpartum',updated:new Date().toISOString(),fields:{ppd:{value:'PPD 1',updated:new Date().toISOString()}}}},unassigned:[]};
  await p.goto(BASE+'board.html?unit=large#board='+b64(multi));
  const m3=await finishImport(true);
  await p.waitForSelector('article.card[data-room="appp:61"]');
  ok(/2 empty rooms will be filled/.test(m3)&&/XA/.test(m3)&&/XB/.test(m3)&&/room layout/.test(m3),'multi-unit link previews the two rooms it fills, and Replace mentions the room layout: '+m3.replace(/\n/g,' | '));
  ok(await p.locator('#unitTabs button').count()===3 && await p.locator('article.card[data-room="ld:3"]').count()===1,'multi-unit link loads LD 3 and AP/PP 61 with tabs');
  await p.screenshot({path:path.join(SHOTS,'iphone-board-link-loaded.png')});

  // Patient log: Charges field, Load shared log (adds, never overwrites, keeps history), re-load skips duplicates
  await p.goto(BASE+'index.html'); await p.evaluate(pf=>{localStorage.clear(); localStorage.setItem('shiftlog_profile',pf);},PROFILE);
  await p.goto(BASE+'index.html#log'); await p.waitForSelector('#lg-charges');
  await p.fill('#lg-initials','QR'); await p.fill('#lg-diagnosis','Synthetic encounter'); await p.selectOption('#lg-disposition','Observation');
  await p.fill('#lg-cpt','99222'); await p.fill('#lg-charges','Admit H&P entered'); await p.click('#lg-add');
  await p.waitForSelector('#log-table tr:nth-child(2)');
  const heads=await p.locator('#log-table th').allInnerTexts();
  ok(heads[7]==='CPT' && heads[11]==='Charges','log table: CPT and a separate Charges column');
  ok(await p.locator('#log-table tr:nth-child(2) td:nth-child(12)').innerText().then(t=>t.includes('Admit H&P entered')),'Charges value saved and shown');
  // amend Charges -> audit trail
  await p.click('#log-table [data-amend="1"]'); await p.fill('#lg-charges','Admit H&P entered; discharge charge'); await p.click('#lg-add');
  ok(await p.evaluate(()=>{const o=JSON.parse(localStorage.getItem('shiftlog_logs'));const e=Object.values(o).find(s=>!s.end).entries[0];return !!(e.amendments&&e.amendments[0].changes.charges);}),'amending Charges keeps the edit history');
  // Doc store dump with an amended row
  const dump=JSON.parse(JSON.stringify(docLog)); const sh=Object.values(dump.shiftlog_logs)[0];
  sh.entries[0].amendedTs='2026-11-30T15:00:00.000Z'; sh.entries[0].amendments=[{ts:'2026-11-30T15:00:00.000Z',changes:{plan:['old plan',sh.entries[0].plan]}}];
  sh.entries[1].charges='99223 admit';
  const tmp=path.join(require('os').tmpdir(),'doc_log_dump.json'); fs.writeFileSync(tmp,JSON.stringify(dump));
  await p.setInputFiles('#lg-load-file',tmp); await p.waitForSelector('#lg-load-status:not([hidden])');
  ok(await p.locator('#lg-load-status').innerText().then(t=>/Loaded 3 rows/.test(t)),'Load shared log adds Doc\'s 3 rows: '+await p.locator('#lg-load-status').innerText());
  const rows=await p.evaluate(()=>{const o=JSON.parse(localStorage.getItem('shiftlog_logs'));return Object.values(o).find(s=>!s.end).entries;});
  ok(rows.length===4 && rows[0].initials==='QR' && rows[0].charges==='Admit H&P entered; discharge charge','existing row untouched (no overwrite)');
  ok(rows[1].amendments && rows[1].amendments.length===1 && rows[1].importedFrom,'imported row keeps its amendment history and notes where it came from');
  ok(rows[2].charges==='99223 admit','imported Charges carried');
  await p.setInputFiles('#lg-load-file',tmp); await p.waitForTimeout(200);
  ok(await p.locator('#lg-load-status').innerText().then(t=>/Loaded 0 rows; 3 already on this log/.test(t)),'loading the same file again skips duplicates');
  // initials rule unchanged: CS2 is rejected with a reason
  const sfx={type:'ob-oncall-log',version:1,entries:[{initials:'CS2',diagnosis:'Synthetic',disposition:'Observation',ts:'2026-11-30T16:00:00Z'},{initials:'cs12',diagnosis:'Synthetic',disposition:'Observation',ts:'2026-11-30T16:01:00Z'},{initials:'CS123',diagnosis:'Synthetic',disposition:'Observation',ts:'2026-11-30T16:02:00Z'},{initials:'C2',diagnosis:'Synthetic',disposition:'Observation',ts:'2026-11-30T16:03:00Z'}]};
  fs.writeFileSync(tmp,JSON.stringify(sfx)); await p.setInputFiles('#lg-load-file',tmp); await p.waitForTimeout(200);
  const st=await p.locator('#lg-load-status').innerText();
  ok(/Loaded 2 rows/.test(st) && /CS123: Initials must be 2-3 letters, with an optional 1-2 digit suffix/.test(st) && /C2: Initials/.test(st),'initials suffix: CS2 and CS12 load; CS123 and C2 are refused with the reason ('+st+')');
  ok(await p.locator('#log-table').innerText().then(t=>/\bCS2\b/.test(t) && /\bCS12\b/.test(t)),'CS2 and CS12 show in the log');
  await p.fill('#lg-initials','CS3'); await p.fill('#lg-diagnosis','Synthetic encounter'); await p.selectOption('#lg-disposition','Observation'); await p.click('#lg-add');
  await p.waitForTimeout(150);
  ok(await p.locator('#log-table').innerText().then(t=>/\bCS3\b/.test(t)),'CS3 typed into the log form saves');
  await p.locator('#log-table').scrollIntoViewIfNeeded(); await p.screenshot({path:path.join(SHOTS,'iphone-log-loaded-charges.png')});
  // #log= link and combined bundle link
  const one={type:'ob-oncall-log',version:1,entries:[{n:1,initials:'XZ',diagnosis:'Synthetic link row',disposition:'Discharged home',charges:'ED level 3',ts:'2026-11-30T16:30:00Z'}]};
  await p.goto(BASE+'index.html#log='+b64(one)); await p.waitForSelector('#lg-load-status:not([hidden])');
  ok(/Load shared log from link\? 1 row/.test(dialogs[dialogs.length-1]) && await p.evaluate(()=>location.hash==='#log'),'#log= link asks first and is cleared to #log');
  ok(await p.locator('#log-table').innerText().then(t=>t.includes('XZ') && t.includes('ED level 3')),'#log= row loaded with Charges');
  const bundle={type:'ob-oncall-bundle',version:1,board:docBoard,log:{type:'ob-oncall-log',version:1,entries:[{initials:'XY',diagnosis:'Synthetic bundle row',disposition:'Observation',ts:'2026-11-30T16:40:00Z'}]}};
  await p.goto(BASE+'board.html?site=unit#bundle='+b64(bundle));
  await finishImport(true);
  await p.waitForURL(/index\.html#log/); await p.waitForSelector('#lg-load-status:not([hidden])');
  ok(await p.locator('#log-table').innerText().then(t=>t.includes('XY')),'combined board+log link loads the board, then the log');
  ok(await p.evaluate(()=>location.hash==='#log'),'combined link data cleared from the address bar');
  ok(!errs.length,'no console errors: '+errs.join(' | '));
  console.log((n-f)+'/'+n+' share-link / shared-log checks');
  await b.close(); process.exitCode=f?1:0;
})();
