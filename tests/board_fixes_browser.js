// Unit board UX (1 Dec 2026): empty-room search, N248/S220 dictation, Back to rooms, Add to patient log.
// Fake initials only. Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/board_fixes_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs');
const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-board-fixes-2026-12-01';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};

(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext(IPHONE); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error') errs.push(m.text());});
  await p.goto(BASE+'board.html'); await p.waitForSelector('#board');

  // Header: Back to rooms fits the 390 px sticky banner
  ok(await p.locator('#backToRooms').isVisible(),'Back to rooms is visible in the sticky header');
  const header=await p.locator('header.top').boundingBox();
  const btn=await p.locator('#backToRooms').boundingBox();
  ok(header && header.width<=390,'sticky header width is at most 390 px ('+(header&&header.width)+')');
  ok(btn && btn.x>=0 && btn.x+btn.width<=390,'Back to rooms stays inside a 390 px width');
  ok(await p.locator('#board-log').isVisible() && await p.locator('#roomsBtn').isVisible(),'Patient log and Rooms & units remain');
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.screenshot({path:path.join(SHOTS,'03-header-back-to-rooms.png')});

  // Dictation short forms (N248, N 248, North 248, S220, 2N 248, lowercase)
  const parse=t=>p.evaluate(t=>{const r=parseDictation(t);return {room:r.room,initials:r.initials,err:r.errors.join(' '),ok:r.ok,exam:r.applied.exam||''};},t);
  const cases=[
    ['N248 MW 6 cm Pit','ld:248','MW'],
    ['N 248 MW 6 cm Pit','ld:248','MW'],
    ['North 248 MW 6 cm Pit','ld:248','MW'],
    ['n248 mw 6 cm pit','ld:248','MW'],
    ['n 248 mw 6 cm','ld:248','MW'],
    ['north 248 MW 6 cm','ld:248','MW'],
    ['2N 248 MW 6 cm Pit','ld:248','MW'],
    ['2n 248 mw 6 cm','ld:248','MW'],
    ['S220 AB','2s:220','AB'],
    ['s220 ab','2s:220','AB'],
    ['South 220 AB','2s:220','AB'],
    ['south 220 ab','2s:220','AB'],
    ['2S 220 AB','2s:220','AB'],
    ['2s 220 ab','2s:220','AB']
  ];
  for(const [text,room,init] of cases){
    const r=await parse(text);
    ok(r.room===room && r.initials===init, text+' -> '+room+' '+init+' (got '+(r.room||r.err)+' '+(r.initials||'')+')');
  }
  const ph=await p.locator('#dictation').getAttribute('placeholder');
  ok(/N248 MW 6 cm Pit Cook out epi/.test(ph||''),'placeholder shows the short form N248: '+(ph||''));
  ok(await p.locator('.dictate .hint').innerText().then(t=>/N248 or 2N 248/.test(t)),'hint text shows N248 / 2N 248');

  // Preview of N248
  await p.fill('#dictation','N248 MW 6 cm Pit Cook out epi');
  await p.click('#parseBtn');
  await p.waitForSelector('#preview:not([hidden])');
  const prev=await p.locator('#preview').innerText();
  ok(/2N 248/.test(prev) && /MW/.test(prev) && /Confirm/.test(prev),'N248 preview names 2N 248 and MW');
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.locator('#dictation').scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(SHOTS,'02-n248-parsed.png')});
  await p.click('#parseCancel');

  // Empty-room search on the Occupied tab
  await p.click('#viewOcc');
  await p.fill('#boardSearch','248');
  const emptyCards=p.locator('#board article.card.empty[data-room="ld:248"]');
  ok(await emptyCards.count()===1,'Occupied tab + search 248 shows the empty 2 North 248 card');
  ok(await p.locator('#board article.card').count()===1,'search 248 shows only that room');
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.locator('#searchWrap').scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(SHOTS,'01-search-empty-room-248.png')});
  await p.fill('#boardSearch','');

  // Confirm dictation, then Add to patient log
  await p.fill('#dictation','N248 MW 32yo 2/1 39w2d 6 cm Pit Cook out epi');
  await p.click('#parseBtn');
  await p.click('#parseConfirm');
  await p.waitForSelector('article.card[data-room="ld:248"]:not(.empty)');
  await p.waitForSelector('#logPromptMask.show');
  ok(await p.locator('#logPromptQ').innerText().then(t=>t==='Add to patient log?'),'prompt title is Add to patient log?');
  ok(await p.locator('#logPromptYes').isVisible() && await p.locator('#logPromptNo').isVisible(),'Yes and Not now are shown');
  await p.screenshot({path:path.join(SHOTS,'04a-log-prompt.png')});
  await p.click('#logPromptYes');
  await p.waitForFunction(()=>!document.querySelector('#logPromptMask').classList.contains('show'));
  const logged=await p.evaluate(()=>{
    const raw=localStorage.getItem('shiftlog_logs'); const o=raw?JSON.parse(raw):{};
    const sh=Object.values(o).find(x=>!x.end) || Object.values(o)[0];
    const e=(sh&&sh.entries||[])[0];
    return e?{initials:e.initials,clinic:e.clinic,age:e.age,gp:e.gp,ga:e.ga,diagnosis:e.diagnosis,disposition:e.disposition,plan:e.plan,n:e.n}:null;
  });
  ok(logged && logged.initials==='MW' && logged.clinic==='2N 248','log entry has MW in 2N 248');
  ok(logged && logged.age==='32' && logged.ga==='39w2d','log entry has age and GA from the board');
  ok(logged && logged.disposition==='Admitted L&D','log entry disposition is Admitted L&D');

  // Same room+initials again offers an update, not a duplicate
  await p.fill('#dictation','N248 MW 33yo 6 cm');
  await p.click('#parseBtn');
  await p.click('#parseConfirm');
  await p.waitForSelector('#logPromptMask.show');
  ok(await p.locator('#logPromptQ').innerText().then(t=>/Update/.test(t)),'second save offers to update today\'s log');
  ok(await p.locator('#logPromptText').innerText().then(t=>/already in today's patient log/.test(t)),'prompt says the row is already in today\'s log');
  await p.click('#logPromptYes');
  const after=await p.evaluate(()=>{
    const o=JSON.parse(localStorage.getItem('shiftlog_logs')||'{}');
    const sh=Object.values(o).find(x=>!x.end) || Object.values(o)[0];
    return {count:(sh&&sh.entries||[]).length, age:sh&&sh.entries&&sh.entries[0]&&sh.entries[0].age};
  });
  ok(after.count===1 && after.age==='33','update amends the existing row (age 33) instead of duplicating');

  // Not now leaves the log unchanged
  await p.evaluate(()=>{ /* add a second empty-room patient via the form later */ });
  await p.click('#viewAll');
  await p.click('article.card.empty[data-room="ld:250"] .card-head');
  await p.fill('article[data-room="ld:250"] form.add-patient input[name="initials"]','ZZ');
  await p.click('article[data-room="ld:250"] form.add-patient button[type="submit"]');
  await p.waitForSelector('#logPromptMask.show');
  await p.click('#logPromptNo');
  const skip=await p.evaluate(()=>{
    const o=JSON.parse(localStorage.getItem('shiftlog_logs')||'{}');
    const sh=Object.values(o).find(x=>!x.end) || Object.values(o)[0];
    return (sh.entries||[]).map(e=>e.initials);
  });
  ok(skip.join(',')==='MW','Not now does not add ZZ to the log');

  // Back to rooms closes the open card and returns to the top
  await p.evaluate(()=>window.scrollTo(0,2000));
  await p.click('#backToRooms');
  await p.waitForFunction(()=>!document.querySelector('article.card.open') && window.scrollY<80);
  ok(await p.locator('article.card.open').count()===0,'Back to rooms closes open room details');
  ok(await p.evaluate(()=>window.scrollY)<80,'Back to rooms scrolls to the top of the board');

  // Resulting log entry on the patient log page (a local profile is required to show the table)
  await p.evaluate(()=>localStorage.setItem('shiftlog_profile',JSON.stringify({name:'Test Provider',title:'MD',site:'My unit',retention:30})));
  await p.goto(BASE+'index.html#log');
  await p.waitForSelector('#view-log:not([hidden]) #log-main:not([hidden]) #log-table');
  const logText=await p.locator('#log-table').innerText();
  ok(/MW/.test(logText) && /2N 248/.test(logText),'patient log table shows MW and 2N 248');
  await p.locator('#log-table').scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(SHOTS,'04b-log-entry.png')});

  ok(!errs.length,'no page errors: '+errs.join(' | '));
  await ctx.close(); await b.close();
  console.log((n-f)+'/'+n+' board UX checks');
  process.exitCode=f?1:0;
})();
