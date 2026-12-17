// Unit board: add-form GA field + weeks.days EGA dictation (1 Dec 2026). Fake initials only.
// Run: BASE=http://127.0.0.1:8931/ SHOTS=/path node tests/ega_decimal_browser.js
const {chromium}=require('playwright-core');
const fs=require('fs');
const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-board-ega-2026-12-01';
fs.mkdirSync(SHOTS,{recursive:true});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};

(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const ctx=await b.newContext(IPHONE); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board');
  const dismissLog=async()=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
  const parse=t=>p.evaluate(t=>{const r=parseDictation(t);return {room:r.room,initials:r.initials,age:r.applied.age||'',ga:r.applied.ga||'',notes:r.applied.notes||'',ind:r.applied.indication||'',exam:r.applied.exam||'',oxy:r.applied.oxytocin||'',ok:r.ok};},t);

  const cases=[
    ['LD 5 MW EGA40.1 IOL',{room:'ld:5',initials:'MW',ga:'40w1d',notes:'',ind:'IOL'}], // v67: IOL/PPROM fill Indication
    ['LD 5 MW EGA 40.3 IOL',{ga:'40w3d',notes:'',ind:'IOL'}],
    ['LD 6 AB ega 36.2 PPROM',{initials:'AB',ga:'36w2d',notes:'',ind:'PPROM'}],
    ['LD 7 CS 39.6 labor',{ga:'39w6d',notes:'labor'}],
    ['LD 8 QQ 24.0',{ga:'24w0d',notes:''}],
    ['LD 8 QQ 41.0',{ga:'41w0d',notes:''}],
    ['LD 8 QQ 42.6',{ga:'42w6d',notes:''}],
    ['LD 8 QQ 4.0',{ga:'4w0d',notes:''}],
    ['LD 8 QQ 44.6',{ga:'44w6d',notes:''}],
    ['LD 8 QQ EGA: 28.4',{ga:'28w4d',notes:''}],
    ['LD 8 QQ 40w4d',{ga:'40w4d',notes:''}],
    ['LD 8 QQ 32yo EGA 40.1 4 cm pit 6 IOL',{age:'32',ga:'40w1d',exam:'4 cm',oxy:'6',notes:'',ind:'IOL'}]
  ];
  for(const d of [0,1,2,3,4,5,6]) cases.push(['LD 8 QQ 39.'+d,{ga:'39w'+d+'d',notes:''}]);
  for(const [t,exp] of cases){
    const r=await parse(t);
    const bad=Object.keys(exp).filter(k=>r[k]!==exp[k]);
    ok(!bad.length,JSON.stringify(t)+' -> '+JSON.stringify({ga:r.ga,notes:r.notes,age:r.age})+(bad.length?' MISMATCH '+bad.join(',')+' got '+JSON.stringify(r):''));
  }

  const rejected=['LD 8 QQ EGA 40.7 watch','LD 8 QQ 40.8 watch','LD 8 QQ 40.9 watch','LD 8 QQ ega38.7 watch','LD 8 QQ 3.2 watch','LD 8 QQ 45.0 watch'];
  for(const t of rejected){
    const r=await parse(t);
    ok(!r.ga,t+' does not set GA (got '+(r.ga||'')+')');
    ok(/watch/i.test(r.notes)||/\d+\.\d/.test(r.notes),t+' leaves the unparsed EGA in Notes ('+r.notes+')');
  }

  // Add-form GA field on an empty room (Occupied hides empty cards; switch to All)
  await p.click('#viewAll');
  const card=p.locator('article.card[data-room="ld:15"]');
  await card.scrollIntoViewIfNeeded();
  await card.locator('.card-head').click();
  ok(await card.locator('form.add-patient input[name="ga"]').count()===1,'empty-room add form has a GA field');
  await card.locator('input[name="initials"]').fill('AA');
  await card.locator('input[name="ga"]').fill('36.2');
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.locator('article.card[data-room="ld:15"] form.add-patient input[name="ga"]').scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(SHOTS,'01-add-form-ga-field.png')});
  await card.locator('form.add-patient button[type="submit"]').click();
  await dismissLog();
  await p.waitForSelector('article.card[data-room="ld:15"]:not(.empty)');
  ok(await p.locator('article[data-room="ld:15"] input[data-core="ga"]').inputValue()==='36w2d','add form 36.2 is saved as 36w2d');
  ok(await p.locator('article[data-room="ld:15"] .ident .sub').first().innerText().then(t=>/36w2d/.test(t)),'card header shows 36w2d');

  // Invalid .7 on the add form is rejected (not stored as GA)
  const empty=p.locator('article.card[data-room="ld:16"]');
  await empty.locator('.card-head').click();
  await empty.locator('input[name="initials"]').fill('BB');
  await empty.locator('input[name="ga"]').fill('40.7');
  await empty.locator('form.add-patient button[type="submit"]').click();
  await dismissLog();
  await p.waitForSelector('article.card[data-room="ld:16"]:not(.empty)');
  const ga16=await p.locator('article[data-room="ld:16"] input[data-core="ga"]').inputValue();
  ok(ga16==='','add form 40.7 is rejected (got '+ga16+')');

  // Confirm dictation EGA 40.1 lands on the card
  await p.fill('#dictation','LD 17 CC EGA40.1 labor'); await p.click('#parseBtn');
  const prev=await p.locator('#preview').innerText();
  ok(/GA 40w1d/.test(prev),'preview lists GA 40w1d from EGA40.1');
  await p.click('#parseConfirm'); await dismissLog();
  await p.waitForSelector('article.card[data-room="ld:17"]:not(.empty)');
  ok(await p.locator('article[data-room="ld:17"] input[data-core="ga"]').inputValue()==='40w1d','confirmed EGA40.1 fills the GA field as 40w1d');
  await p.locator('article[data-room="ld:17"]').scrollIntoViewIfNeeded();
  await p.evaluate(()=>window.scrollBy(0,-160));
  await p.screenshot({path:path.join(SHOTS,'02-dictation-ega-40-1.png')});

  ok(!errs.length,'no page errors: '+errs.join('|'));
  console.log((n-f)+'/'+n+' ega decimal checks');
  await b.close(); process.exitCode=f?1:0;
})();
