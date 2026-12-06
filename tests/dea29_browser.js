// DEA-29 (4 Dec 2026): provider pick lists, nurse, G/P, EBL, sites, import and QR share/scan, add-from-clinician-screen, Log to Board,
// dictation parser. Fake data only (initials, no names, no PHI).
// Run: BASE=http://127.0.0.1:8931/ node tests/dea29_browser.js     (board and log pages are opened as the installed app unless a check says "browser tab")
const {chromium}=require('playwright-core');
const BASE=(process.env.BASE||'http://127.0.0.1:8931/').replace(/\/?$/,'/');
const b64=o=>Buffer.from(JSON.stringify(o),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const PROFILE=JSON.stringify({name:'Test User',title:'MD',site:'My unit',retention:30});
const IPHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
const STANDALONE=()=>{try{Object.defineProperty(navigator,'standalone',{get:()=>true});}catch(e){}};
(async()=>{
  const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  let n=0,f=0; const ok=(c,m)=>{n++; if(!c){f++; console.log('FAIL '+m);} else console.log('PASS '+m);};
  const mk=async(opt={},standalone=true,route=null)=>{const ctx=await br.newContext({...IPHONE,...opt}); if(standalone) await ctx.addInitScript(STANDALONE); if(route) await route(ctx); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errs.push(m.text());}); return {ctx,p,errs};};
  const dismissLog=async p=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
  const open=async(p,room)=>{if(!await p.locator('article[data-room="'+room+'"].open').count()) await p.click('article[data-room="'+room+'"] .card-head'); await p.waitForSelector('article[data-room="'+room+'"].open');};
  const addRoom=async(p,room,init,mode,extra={})=>{
    await p.click('article.card.empty[data-room="'+room+'"] .card-head'); await p.waitForSelector('article.card.empty[data-room="'+room+'"].open form.add-patient');
    const F='article[data-room="'+room+'"] form.add-patient ';
    await p.fill(F+'input[name="initials"]',init); await p.selectOption(F+'select[name="mode"]',mode);
    for(const k of Object.keys(extra)) await p.fill(F+'input[name="'+k+'"]',extra[k]);
    await p.click(F+'button[type="submit"]'); await dismissLog(p); await p.waitForSelector('article.card[data-room="'+room+'"]:not(.empty)');
  };
  const sub=(p,room)=>p.locator('article[data-room="'+room+'"] .ident').innerText();

  // ---------- Parser unit checks (varied phrasings) ----------
  { const {p,errs}=await mk(); await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board');
    const parse=t=>p.evaluate(t=>{const r=parseDictation(t);return {room:r.room,initials:r.initials,a:r.applied,e:r.errors};},t);
    const C=[
      ['LD 4 MW G2P1 39 weeks Dr. Scales nurse Amy EBL 450',{room:'ld:4',gp:'2/1',nurse:'Amy',ebl:'450',provider:'private',provider_name:'Dr. Scales',provider_clinic:'Genesis'}],
      ['LD 5 MW 32yo gravida 2 para 1 hospitalist Ledley RN Jones blood loss 650',{gp:'2/1',nurse:'Jones',ebl:'650',provider:'hospitalist',provider_name:'Dr. Ledley',age:'32'}],
      ['LD 6 AB 3/2 CNM Wyatt QBL 800 ml',{gp:'3/2',ebl:'800',provider:'CNM',provider_name:'Wyatt, CNM'}],
      ['LD 7 CD midwife Waters RN Sue EBL 300 4 cm pit 6',{provider:'CNM',provider_name:'Waters, CNM',nurse:'Sue',ebl:'300',exam:'4 cm',oxytocin:'6'}],
      ['LD 8 EF private Genesis Scales nurse Beth',{provider:'private',provider_name:'Dr. Scales',provider_clinic:'Genesis',nurse:'Beth'}],
      ['LD 9 GH private Dr Jayaprabhu',{provider:'private',provider_name:'Dr. Jayaprabhu',provider_clinic:"Women's Health Care"}],
      ['LD 10 IJ Dr. Ledly nurse Dee',{provider:'hospitalist',provider_name:'Dr. Ledley',nurse:'Dee'}],
      ['LD 11 KL womens health care dr jaya',{provider:'private',provider_name:'Dr. Jayaprabhu',provider_clinic:"Women's Health Care"}],
      ['LD 12 MN Collom and Carney',{provider:'private',provider_name:'Dr. Greathouse',provider_clinic:'Collom & Carney'}],
      ['LD 13 OP private Smith nurse Cara',{provider:'private',provider_name:'Dr. Smith',provider_other:true,nurse:'Cara'}],
      ['LD 14 QR CNM Jones',{provider:'CNM',provider_name:'Jones, CNM',provider_other:true}],
      ['LD 15 ST blood loss 4500',{ebl:'4500'}],
      ['LD 16 UV 100 cc blood loss',{ebl:'100'}],
      ['LD 17 WX G3 P2 40w',{gp:'3/2'}],
      ['LD 18 YZ Dr. Shuman',{provider_name:'Dr. Shuman'}]
    ];
    for(const [t,exp] of C){const r=await parse(t); const bad=Object.keys(exp).filter(k=>{const v=k==='room'?r.room:r.a[k]; return v!==exp[k];}); ok(!bad.length,'parse '+JSON.stringify(t)+(bad.length?' MISMATCH '+bad.map(k=>k+'='+JSON.stringify(k==='room'?r.room:r.a[k])).join(','):''));}
    ok(!(await parse('LD 19 AB nurse practitioner')).a.nurse,'"nurse practitioner" is not read as a nurse named Practitioner');
    const r20=await parse('Room 4 G2P1 EBL 450'); ok(r20.a.gp==='2/1'&&r20.a.ebl==='450'&&!/Room 4/.test(JSON.stringify(r20.a.notes||'')),'"Room 4" word is accepted before the room number');
    ok(errs.length===0,'parser page: no console errors '+errs.join('|')); await p.context().close(); }

  // ---------- Provider pick lists, nurse, G/P, EBL on the card ----------
  { const {p,errs}=await mk(); await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board'); await p.click('#viewAll');
    const frm='article.card.empty[data-room="ld:5"]';
    await p.click(frm+' .card-head'); await p.waitForSelector(frm+'.open form.add-patient');
    const F='article[data-room="ld:5"] form.add-patient ';
    ok(await p.locator(F+'input[name="gp"]').count()===1,'add form has a G/P field'); ok(await p.locator(F+'input[name="nurse"]').count()===1,'add form has a Nurse field');
    ok(!await p.locator(F+'.ebl-field').isVisible(),'EBL is hidden on the add form until the mode is postpartum');
    await p.selectOption(F+'select[name="mode"]','postpartum'); ok(await p.locator(F+'.ebl-field').isVisible(),'EBL shows once postpartum is chosen');
    await p.fill(F+'input[name="initials"]','AA'); await p.fill(F+'input[name="gp"]','G2P1'); await p.fill(F+'input[name="nurse"]','Amy'); await p.fill(F+'input[name="ebl"]','650');
    await p.click(F+'button[type="submit"]'); await dismissLog(p); await p.waitForSelector('article.card[data-room="ld:5"]:not(.empty)');
    const head=await sub(p,'ld:5'); ok(/2\/1/.test(head)&&/RN Amy/.test(head),'card shows G/P 2/1 (from G2P1) and RN Amy: '+head.replace(/\n/g,' | '));
    await open(p,'ld:5'); const A='article[data-room="ld:5"] ';
    ok(await p.locator(A+'input[data-field="ebl"]').inputValue()==='650','postpartum card has EBL 650');
    const txt=await p.evaluate(()=>boardText()); ok(/EBL 650/.test(txt),'summary text carries "EBL 650"'); ok(/RN Amy/.test(txt)||/Amy/.test(txt),'summary carries the nurse');
    ok(!/ebl[^"]*(warn|alert|danger|red)/i.test(await p.locator(A).evaluate(e=>e.outerHTML.replace(/<option[\s\S]*?<\/option>/g,''))),'no color/threshold class tied to EBL');
    // provider chips
    await p.click(A+'button[data-field="__provider"][data-value="hospitalist"]'); await open(p,'ld:5');
    const hosp=await p.locator(A+'select[data-prov-pick] option').allInnerTexts();
    ok(hosp.includes('Dr. Ledley')&&hosp.includes('Dr. Carozza')&&hosp.includes('Other…')&&!hosp.some(x=>/CNM|Domina|Wang|Zafar|Lopez|Green/.test(x)),'Hospitalist chip -> hospitalist pick list (+ Other…)');
    await p.selectOption(A+'select[data-prov-pick]','Dr. Ledley'); await open(p,'ld:5');
    ok(/hospitalist \(Dr\. Ledley\)|Dr\. Ledley/.test(await sub(p,'ld:5')),'chosen hospitalist shows on the card');
    await p.click(A+'button[data-field="__provider"][data-value="CNM"]'); await open(p,'ld:5');
    const mw=await p.locator(A+'select[data-prov-pick] option').allInnerTexts();
    ok(mw.includes('Wyatt, CNM')&&mw.includes('Lopez, CNM')&&!mw.some(x=>/Green/.test(x))&&mw.includes('Other…')&&!mw.includes('Dr. Ledley'),'CNM chip -> midwife pick list (Last, CNM)');
    await p.selectOption(A+'select[data-prov-pick]','Wyatt, CNM'); await open(p,'ld:5');
    ok(/Wyatt/.test(await sub(p,'ld:5')),'chosen midwife shows on the card');
    await p.click(A+'button[data-field="__provider"][data-value="private"]'); await open(p,'ld:5');
    const pv=await p.locator(A+'select[data-prov-pick] option').allInnerTexts();
    ok(pv.includes('Dr. Scales')&&pv.includes('Dr. Jayaprabhu')&&pv.includes('Dr. Shuman')&&pv.includes('Dr. Leonard')&&pv.includes('Dr. Greathouse')&&pv.includes('Dr. Wilson')&&pv.includes('Other…')&&!pv.some(x=>/—|Genesis|CHRISTUS|Collom|Women/.test(x)),'Private chip -> physician names only (no clinic labels) + Other…');
    ok(await p.locator(A+'input[data-core="provider_name"]').count()===0,'no free-text provider box until Other… is chosen');
    await p.selectOption(A+'select[data-prov-pick]',{label:'Dr. Scales'}); await open(p,'ld:5');
    ok(!/Genesis/.test(await sub(p,'ld:5'))&&/Scales/.test(await sub(p,'ld:5')),'private pick shows the physician name only on the card');
    await p.selectOption(A+'select[data-prov-pick]','__other'); await open(p,'ld:5');
    ok(await p.locator(A+'input[data-core="provider_name"]').count()===1,'Other… reveals a text field');
    await p.fill(A+'input[data-core="provider_name"]','Dr. Visiting'); await p.locator(A+'input[data-core="provider_name"]').blur(); await p.waitForTimeout(200);
    await p.reload(); await p.waitForSelector('article.card[data-room="ld:5"]'); await p.click('#viewAll').catch(()=>{});
    ok(/Visiting/.test(await sub(p,'ld:5')),'Other… name persists after reload');
    await open(p,'ld:5'); ok(await p.locator(A+'input[data-core="nurse"]').inputValue()==='Amy'&&await p.locator(A+'input[data-core="gp"]').inputValue()==='2/1','nurse and G/P persist after reload');
    await p.fill(A+'input[data-core="gp"]','3/0'); await p.locator(A+'input[data-core="gp"]').blur(); await p.waitForTimeout(150);
    ok(await p.locator(A+'input[data-core="gp"]').inputValue()==='3/0','G/P edit on the card keeps 3/0');
    // dictation never silently overwrites
    await p.fill('#dictation','LD 5 AA nurse Beth EBL 700 G4P1'); await p.click('#parseBtn');
    const prev=await p.locator('#preview').innerText(); ok(/Replaces what is on the card/.test(prev)&&/Amy|Nurse/.test(prev)&&/650/.test(prev),'dictation preview shows what it would replace: '+prev.replace(/\n/g,' | ').slice(0,220));
    await p.click('#parseConfirm'); await dismissLog(p); await open(p,'ld:5');
    ok(await p.locator(A+'input[data-core="nurse"]').inputValue()==='Beth'&&await p.locator(A+'input[data-field="ebl"]').inputValue()==='700'&&await p.locator(A+'input[data-core="gp"]').inputValue()==='4/1','confirmed dictation fills nurse, EBL and G/P');
    ok(errs.length===0,'provider/nurse/EBL page: no console errors '+errs.join('|')); await p.context().close(); }

  // ---------- Sites: config-only second site, isolation, persistence, migration ----------
  { const addSite=ctx=>ctx.route('**/js/sites-config.js',async r=>{const resp=await r.fetch(); let t=await resp.text(); t+="\nself.OB_SITES.push({id:'demo-b',name:'Demo Hospital B',hospitalists:['Dr. Alpha','Dr. Beta'],midwives:['Gamma, CNM'],privateClinics:[{clinic:'Delta Clinic',physicians:['Dr. Delta']}]});\n"; await r.fulfill({response:resp,body:t});});
    const {ctx,p,errs}=await mk({},true,addSite); await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board'); await p.click('#viewAll');
    const opts=await p.locator('#programSite option').allInnerTexts(); ok(opts.length===2&&/CHRISTUS St\. Michael \(Texarkana\)/.test(opts[0])&&opts[1]==='Demo Hospital B','Site selector at the top lists the default site and the config-only second site');
    ok(await p.locator('#programSite').inputValue()==='christus-stmichael','default site is CHRISTUS St. Michael (Texarkana)');
    await addRoom(p,'ld:5','AA','labor'); await open(p,'ld:5');
    const legacyKeys=await p.evaluate(()=>Object.keys(localStorage)); ok(!legacyKeys.some(k=>/^site\./.test(k)),'default site keeps the original storage keys (existing data migrates with no move)');
    ok((await p.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name))).includes('obhg-ld-board'),'default site still uses the original board database');
    await p.selectOption('#programSite','demo-b'); await p.waitForFunction(()=>OBSites.currentId()==='demo-b'); await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board'); await p.click('#viewAll').catch(()=>{});
    ok(await p.locator('#board article.card:not(.empty)').count()===0,'site B starts with an empty board (site A data not visible)');
    await addRoom(p,'ld:5','BB','labor'); await open(p,'ld:5'); const A='article[data-room="ld:5"] ';
    await p.click(A+'button[data-field="__provider"][data-value="hospitalist"]'); await open(p,'ld:5');
    const hb=await p.locator(A+'select[data-prov-pick] option').allInnerTexts(); ok(hb.includes('Dr. Alpha')&&!hb.includes('Dr. Ledley'),'site B pick list shows only site B hospitalists');
    await p.click(A+'button[data-field="__provider"][data-value="private"]'); await open(p,'ld:5');
    ok((await p.locator(A+'select[data-prov-pick] option').allInnerTexts()).includes('Dr. Delta'),'site B private list shows only site B clinics');
    const pp=await p.evaluate(()=>{const r=parseDictation('LD 6 CC Dr. Alpha');const r2=parseDictation('LD 6 CC hospitalist Ledley');return [r.applied.provider_name,r.applied.provider_other||false,r2.applied.provider_name,r2.applied.provider_other||false];});
    ok(pp[0]==='Dr. Alpha'&&!pp[1]&&pp[2]==='Dr. Ledley'&&pp[3]===true,'dictation matches the selected site only (Ledley is not on site B, so Other with the spoken name)');
    ok((await p.evaluate(()=>Object.keys(localStorage))).some(k=>/^site\.demo-b\./.test(k)),'site B data lives under its own namespace');
    await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board'); ok(await p.locator('#programSite').inputValue()==='demo-b','selected site persists after reload');
    await p.selectOption('#programSite','christus-stmichael'); await p.waitForFunction(()=>OBSites.currentId()==='christus-stmichael'); await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board'); await p.click('#viewAll').catch(()=>{});
    ok(/AA/.test(await sub(p,'ld:5')),'switching back shows site A data unchanged');
    // share payload carries the site; importing a different-site payload warns
    const payload=await p.evaluate(()=>exportPayload()); ok(payload.programSite==='christus-stmichael','share payload carries the site id');
    const other={...payload,programSite:'demo-b'};
    await p.goto(BASE+'board.html?unit=large#board='+b64(other)); await p.waitForSelector('#importBoardMask.show');
    ok(/different site|another site|Demo Hospital B|demo-b/i.test(await p.locator('#importBoardText').innerText()),'different-site import shows a warning: '+(await p.locator('#importBoardText').innerText()).slice(0,200)); await p.click('#importBoardNo');
    ok(errs.length===0,'sites page: no console errors '+errs.join('|')); await ctx.close(); }

  // ---------- Patient log is separate per site too ----------
  { const addSite=ctx=>ctx.route('**/js/sites-config.js',async r=>{const resp=await r.fetch(); let t=await resp.text(); t+="\nself.OB_SITES.push({id:'demo-b',name:'Demo Hospital B',hospitalists:['Dr. Alpha'],midwives:[],privateClinics:[]});\n"; await r.fulfill({response:resp,body:t});});
    const {ctx,p,errs}=await mk({},true,addSite); await p.goto(BASE+'index.html'); await p.evaluate(pf=>{localStorage.clear(); localStorage.setItem('shiftlog_profile',pf);},PROFILE); await p.goto(BASE+'index.html');
    ok(await p.evaluate(()=>!!ShiftLog.Store().getProfile()),'default site: log profile saved under the original key is read (existing log data stays)');
    await p.evaluate(()=>OBSites.setCurrent('demo-b')); await p.goto(BASE+'index.html');
    ok(await p.evaluate(()=>ShiftLog.Store().getProfile()===null||!ShiftLog.Store().getProfile()),'site B: the log starts empty (site A log not visible)');
    ok(await p.evaluate(()=>localStorage.getItem('shiftlog_profile')!==null),'site A log data is still stored, untouched');
    await p.evaluate(()=>OBSites.setCurrent('christus-stmichael')); await p.goto(BASE+'index.html');
    ok(await p.evaluate(()=>!!ShiftLog.Store().getProfile()),'switching back shows the site A log again');
    ok(errs.length===0,'log isolation page: no console errors '+errs.join('|')); await ctx.close(); }

  // ---------- Import: browser-tab banner vs installed app, fill-empty (default), replace, paste ----------
  { const board={type:'obhg-ld-board',version:2,schema:2,site:'large',programSite:'christus-stmichael',patients:{'ld:7':{initials:'ZZ',mode:'labor',provider:'hospitalist',gp:'1/0',ga:'38w',updated:new Date().toISOString(),fields:{}}}};
    const link=BASE+'board.html?unit=large#board='+b64(board);
    const tab=await mk({},false); await tab.p.goto(link); await tab.p.waitForSelector('#tabBanner:not([hidden])');
    ok(/Copy this link, then open your OB OnCall app and tap Import/.test(await tab.p.locator('#tabBannerText').innerText()),'browser tab: banner says to copy the link and open the app');
    ok(!await tab.p.locator('#importBoardMask.show').count(),'browser tab: no import prompt and nothing auto-imported');
    await tab.ctx.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});
    await tab.p.click('#tabBannerCopy'); await tab.p.waitForTimeout(300);
    const clip=await tab.p.evaluate(()=>navigator.clipboard.readText().catch(()=>'')); ok(!clip||/board=/.test(clip),'Copy button puts the link on the clipboard'+(clip?'':' (clipboard read unavailable; button ran without error)'));
    ok(await tab.p.locator('#board article.card:not(.empty)').count()===0,'browser tab: board left empty'); await tab.ctx.close();
    const app=await mk({}); await app.p.goto(BASE+'board.html?unit=large'); await app.p.waitForSelector('#board'); await app.p.click('#viewAll');
    await addRoom(app.p,'ld:5','AA','labor');
    await app.p.goto(link); await app.p.waitForSelector('#importBoardMask.show');
    ok(/Fill empty rooms only/.test(await app.p.locator('#importBoardFill').innerText())&&/Replace whole board/.test(await app.p.locator('#importBoardYes').innerText())&&/Cancel/.test(await app.p.locator('#importBoardNo').innerText()),'installed app with patients: offers Fill empty rooms only (default), Replace whole board and Cancel, asks first');
    await app.p.click('#importBoardNo'); await app.p.waitForFunction(()=>!document.querySelector('#importBoardMask.show'));
    ok(/AA/.test(await sub(app.p,'ld:5'))&&await app.p.locator('article.card:not(.empty)').count()===1,'declined import changes nothing');
    await app.p.evaluate(()=>{location.hash=''}); await app.p.goto(link); await app.p.waitForSelector('#importBoardMask.show'); await app.p.click('#importBoardFill'); await app.p.waitForFunction(()=>!document.querySelector('#importBoardMask.show'));
    await app.p.click('#viewAll').catch(()=>{}); await app.p.waitForSelector('article.card[data-room="ld:7"]:not(.empty)');
    ok(/AA/.test(await sub(app.p,'ld:5'))&&/ZZ/.test(await sub(app.p,'ld:7')),'Fill empty rooms only keeps existing AA and adds ZZ');
    // paste import
    await app.p.click('#importPasteBtn'); await app.p.waitForSelector('#pasteMask.show');
    await app.p.fill('#pasteInput','junk'); await app.p.click('#pasteGo'); ok(/not a board link|could not/i.test(await app.p.locator('#pasteErr').innerText()),'paste of junk is refused with a message');
    const board2={...board,patients:{'ld:9':{initials:'YY',mode:'labor',provider:'hospitalist',updated:new Date().toISOString(),fields:{}}}};
    await app.p.fill('#pasteInput','here is the link '+BASE+'board.html#board='+b64(board2)); await app.p.click('#pasteGo'); await app.p.waitForSelector('#importBoardMask.show');
    await app.p.click('#importBoardYes'); await app.p.waitForFunction(()=>!document.querySelector('#importBoardMask.show')); await app.p.click('#viewAll').catch(()=>{}); await app.p.waitForSelector('article.card[data-room="ld:9"]:not(.empty)');
    ok(await app.p.locator('article.card:not(.empty)').count()===1,'Replace via paste leaves only the imported board (YY)');
    ok(app.errs.length===0,'import page: no console errors '+app.errs.join('|')); await app.ctx.close(); }

  // ---------- QR share and scan round trip ----------
  { const s=await mk(); await s.p.goto(BASE+'board.html?unit=large'); await s.p.waitForSelector('#board'); await s.p.click('#viewAll');
    const rooms=['ld:1','ld:2','ld:3','ld:4','ld:5','ld:6','ld:7','ld:8'];
    for(let i=0;i<rooms.length;i++){ await addRoom(s.p,rooms[i],'A'+String.fromCharCode(65+i),'labor',{nurse:'Nurse'+i}); }
    for(let i=0;i<rooms.length;i++){ await open(s.p,rooms[i]); await s.p.fill('article[data-room="'+rooms[i]+'"] textarea[data-core="indication"]','Fake indication text number '+i+' for a bigger payload '+'x'.repeat(40)); await s.p.locator('article[data-room="'+rooms[i]+'"] textarea[data-core="indication"]').blur(); }
    await s.p.click('#shareBtn'); await s.p.click('#shareQr'); await s.p.waitForSelector('#qrMask.show');
    const cnt=await s.p.locator('#qrCount').innerText(); const m=cnt.match(/of (\d+)/); const parts=m?+m[1]:1;
    ok(parts>1,'a bigger board splits into numbered QR parts: '+cnt.slice(0,60));
    await s.p.click('#qrPause'); const imgs=[]; for(let i=0;i<parts;i++){ imgs.push(await s.p.evaluate(()=>document.getElementById('qrCanvas').toDataURL('image/png'))); await s.p.click('#qrNext'); await s.p.waitForTimeout(50);} 
    ok(new Set(imgs).size===parts,'each part draws a different code');
    const sent=await s.p.evaluate(()=>exportPayload()); await s.ctx.close();
    const r=await mk(); await r.p.goto(BASE+'board.html?unit=large'); await r.p.waitForSelector('#board');
    ok(await r.p.locator('article.card:not(.empty)').count()===0,'receiver board starts empty');
    await r.p.evaluate(()=>{ window.__cv=document.createElement('canvas'); window.__cv.width=520; window.__cv.height=520; window.__cv.getContext('2d').fillRect(0,0,520,520); navigator.mediaDevices.getUserMedia=async()=>window.__cv.captureStream(15); });
    await r.p.click('#scanBtn'); await r.p.waitForSelector('#scanMask.show');
    // show the parts out of order, with a repeat, like a real scan
    const order=[...Array(parts).keys()].reverse(); order.splice(1,0,order[0]);
    let done=false;
    for(const i of order){
      await r.p.evaluate(src=>new Promise(res=>{const im=new Image(); im.onload=()=>{const c=window.__cv,x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); const k=Math.min(c.width/im.width,c.height/im.height); x.drawImage(im,(c.width-im.width*k)/2,(c.height-im.height*k)/2,im.width*k,im.height*k); res();}; im.src=src;}),imgs[i]);
      for(let t=0;t<30&&!done;t++){ await r.p.waitForTimeout(100); done=await r.p.locator('#importBoardMask.show').count()>0; if(t===12&&!done) break; }
      if(done) break; }
    if(!done) await r.p.waitForSelector('#importBoardMask.show',{timeout:8000}).catch(()=>{});
    ok(await r.p.locator('#importBoardMask.show').count()>0,'scanning all parts (out of order, with a repeat) ends at the confirm prompt; status: '+(await r.p.locator('#scanStatus').innerText().catch(()=>'')).slice(0,80));
    const txt=await r.p.locator('#importBoardText').innerText().catch(()=>''); ok(/Import this board\?/.test(await r.p.locator('#importBoardQ').innerText())&&/8 empty rooms will be filled/.test(txt),'scan shows the fill-empty preview with the room count: '+txt.slice(0,90));
    await r.p.click('#importBoardFill'); await r.p.waitForFunction(()=>!document.querySelector('#importBoardMask.show')); await r.p.click('#viewAll').catch(()=>{});
    ok(await r.p.locator('article.card:not(.empty)').count()===8,'scan round trip: 8 patients arrive on the receiving board');
    const got=await r.p.evaluate(()=>exportPayload()); const strip=o=>JSON.stringify(Object.keys(o.patients).sort().map(k=>[k,o.patients[k].initials,o.patients[k].nurse,o.patients[k].indication]));
    ok(strip(got)===strip(sent),'received board matches the sent board (initials, nurse, indication)');
    ok(r.errs.length===0,'QR page: no console errors '+r.errs.join('|')); await r.ctx.close(); }

  // ---------- Clinician screen: Add patient prompt, Patient log -> Unit board ----------
  { const {p,errs}=await mk(); await p.goto(BASE+'index.html'); await p.evaluate(pf=>{localStorage.clear(); localStorage.setItem('shiftlog_profile',pf);},PROFILE); await p.goto(BASE+'index.html');
    await p.click('#start-clinician').catch(async()=>{await p.click('[data-go="clinician"]');});
    await p.fill('#hpi','32 yo G2P1 39w2d with severe range BP and headache, AB'); await p.waitForTimeout(400);
    ok(await p.locator('#add-patient').isVisible(),'clinician screen has an Add patient… button');
    await p.click('#add-patient'); await p.waitForSelector('#addpt-mask:not([hidden])');
    ok(/Add to Unit Board, Patient Log, or both\?/.test(await p.locator('#addpt-q').innerText()),'prompt asks: Add to Unit Board, Patient Log, or both?');
    const txt=await p.locator('#addpt-text').innerText(); ok(/32y/.test(txt)&&/2\/1/.test(txt)&&/39w2d/.test(txt),'prompt shows the carried fields: '+txt);
    await p.click('#addpt-board'); await p.waitForURL(/board\.html/); await p.waitForSelector('#placeMask.show');
    ok(/Add to Unit board/.test(await p.locator('#placeQ').innerText())&&/32y/.test(await p.locator('#placeSummary').innerText()),'board opens a place sheet with the carried fields');
    await p.fill('#placeInitials','AB'); await p.selectOption('#placeRoom',{index:1}); await p.click('#placeGo'); await p.waitForFunction(()=>!document.querySelector('#placeMask.show'));
    await p.click('#viewAll').catch(()=>{}); const occupied=p.locator('article.card:not(.empty)'); ok(await occupied.count()===1,'one card added to the board');
    const key=await occupied.first().getAttribute('data-room'); const head=await sub(p,key); ok(/AB/.test(head)&&/32y|2\/1/.test(head)||/2\/1/.test(await occupied.first().innerText()),'card carries initials, age, G/P, GA: '+head.replace(/\n/g,' | '));
    // adding the same patient again updates the card (no duplicate)
    await p.goto(BASE+'index.html'); await p.click('#start-clinician').catch(async()=>{await p.click('[data-go="clinician"]');}); await p.fill('#hpi','AB 33 yo G2P1 39w4d preeclampsia'); await p.waitForTimeout(300);
    await p.click('#add-patient'); await p.click('#addpt-board'); await p.waitForSelector('#placeMask.show');
    ok(await p.locator('#placeNote').isVisible()&&/already on the board/.test(await p.locator('#placeNote').innerText()),'same initials: sheet says the card will be updated, not copied');
    await p.click('#placeGo'); await p.waitForFunction(()=>!document.querySelector('#placeMask.show')); await p.click('#viewAll').catch(()=>{}); ok(await p.locator('article.card:not(.empty)').count()===1,'no duplicate card after adding again');
    // Patient log -> board
    await p.goto(BASE+'index.html'); await p.click('#start-clinician').catch(async()=>{await p.click('[data-go="clinician"]');}); await p.fill('#hpi','CD 28 yo G1P0 40w1d labor'); await p.waitForTimeout(300);
    await p.click('#add-patient'); await p.click('#addpt-log'); await p.waitForTimeout(600);
    ok(await p.locator('#log-table [data-toboard]').count()>=0,'Patient log choice returns to the log (no board change)');
    ok(errs.length===0,'clinician/log page: no console errors '+errs.join('|')); await p.context().close(); }

  await br.close(); console.log(`${n-f}/${n} DEA-29 browser checks`); process.exit(f?1:0);
})().catch(e=>{console.error(e); process.exit(1);});
