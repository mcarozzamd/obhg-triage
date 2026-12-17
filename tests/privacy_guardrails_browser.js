// v66 privacy guardrails (15 Dec 2026): initials only, no other identifiers. Made-up initials and fake identifiers only.
// Run: BASE=http://127.0.0.1:8968/ SHOTS=/path node tests/privacy_guardrails_browser.js
const {chromium}=require('playwright-core');const path=require('path');const fs=require('fs');
const BASE=(process.env.BASE||'http://127.0.0.1:8968/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/obhg-privacy-v66/shots'; fs.mkdirSync(SHOTS,{recursive:true});
const DATE_RES=[/\b(?:19|20)\d{2}-\d{2}-\d{2}/,/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/,/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}\b/];
const hasDate=t=>DATE_RES.some(r=>r.test(t));
const FAKE='pt name is Jane Doe DOB 1/2/1990 MRN 12345678 call 903-555-0100 epidural 13:20';
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0,f=0;const ok=(c,m)=>{n++;if(!c){f++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(BASE+'board.html?unit=large'); await p.waitForSelector('#board');
 const dismissLog=async()=>{const no=p.locator('#logPromptMask.show #logPromptNo'); if(await no.count()){await no.click(); await p.waitForFunction(()=>!document.querySelector('#logPromptMask.show'));}};
 const card=r=>p.locator('article.card[data-room="'+r+'"]');
 const openCard=async r=>{const c=card(r); await c.scrollIntoViewIfNeeded(); if(await c.evaluate(el=>!el.classList.contains('open'))) await c.locator('.card-head').click();};
 await p.click('#viewAll');
 // 1) Initials: hint shown, letters only, 2-4 (+ optional duplicate suffix)
 await openCard('ld:3');
 ok(/Initials only\. No names, MRNs, or DOBs\./.test(await card('ld:3').locator('form.add-patient').innerText()),'add form shows the persistent initials hint');
 await card('ld:3').locator('input[name="initials"]').fill('J'); await card('ld:3').locator('form.add-patient').evaluate(f=>f.requestSubmit?f.dispatchEvent(new Event('submit',{cancelable:true})):0);
 await p.waitForTimeout(200);
 ok(await card('ld:3').evaluate(el=>el.classList.contains('empty')),'one-letter initials are not saved');
 ok(await p.evaluate(()=>{addPatientToRoom('ld:3','Jane Doe','labor','','',{});return !state.patients['ld:3'];}),'a typed name is rejected as initials');
 await card('ld:3').locator('input[name="initials"]').fill('JS'); await card('ld:3').locator('form.add-patient button[type="submit"]').click(); await dismissLog();
 await p.waitForSelector('article.card[data-room="ld:3"]:not(.empty)');
 ok(await p.evaluate(()=>state.patients['ld:3'].initials)==='JS','2-letter initials save');
 // 2) Notes filter strips name, DOB, MRN, phone; keeps time of day; shows an inline notice
 await openCard('ld:3');
 const notes=card('ld:3').locator('textarea[data-core="notes"]'); await notes.fill(FAKE); await notes.dispatchEvent('change'); await p.waitForTimeout(200);
 const saved=await p.evaluate(()=>state.patients['ld:3'].notes);
 ok(!/Jane|Doe|1990|12345678|555/.test(saved),'Notes saved without the fake name, DOB, MRN or phone ('+saved+')');
 ok(/13:20/.test(saved),'time of day (epidural 13:20) is kept');
 await openCard('ld:3');
 const note=await card('ld:3').locator('.privacy-note').count()? await card('ld:3').locator('.privacy-note').innerText():'';
 ok(/Removed .*Initials only/.test(note),'inline notice explains what was removed ('+note+')');
 ok(/No dates/.test(await card('ld:3').locator('.privacy-hint').first().innerText()),'Notes has the persistent no-identifiers hint');
 await p.screenshot({path:path.join(SHOTS,'v66-notes-scrubbed.png')});
 // 3) Dictation fallback to Notes goes through the same filter
 const d=await p.evaluate(()=>{const r=parseDictation('LD 4 AB Mrs. Smith DOB 3/4/1991 acct 7654321 here for IOL');return {ok:r.ok,initials:r.initials,notes:r.applied.notes||'',ind:r.applied.indication||'',privacy:r.privacy||''};});
 ok(d.ok && d.initials==='AB' && !/Smith|1991|7654321/.test(d.notes) && d.ind==='IOL','dictation Notes fallback is scrubbed ('+d.notes+')');
 ok(/Removed/.test(d.privacy),'dictation preview says what was removed');
 await p.fill('#dictation','LD 4 AB Mrs. Smith DOB 3/4/1991 here for IOL'); await p.click('#parseBtn');
 ok(/Removed/.test(await p.locator('#preview').innerText()),'dictation preview shows the removal notice');
 await p.click('#parseConfirm'); await dismissLog(); await p.waitForSelector('article.card[data-room="ld:4"]:not(.empty)');
 ok(!/Smith|1991/.test(await p.evaluate(()=>state.patients['ld:4'].notes||'')),'confirmed dictation saved scrubbed Notes');
 // time fields stay
 await p.evaluate(()=>setField('ld:3','epidural_time','13:20'));
 ok(await p.evaluate(()=>fget(state.patients['ld:3'],'epidural_time').value)==='13:20','clinical time field (HH:MM) is kept');
 // 4) Share link, QR token, data file, text and PDF carry no calendar date
 const sh=await p.evaluate(async()=>{const url=await boardShareUrl(); const tok=url.split('#board=')[1]; const dec=await decodeBoardHash(tok); const payload=JSON.stringify(sharePayload());
   const pdf=boardPDF(); let s=''; for(const x of pdf) s+=String.fromCharCode(x);
   return {url, dec:JSON.stringify(dec), payload, text:boardText(), pdf:s, file:boardFileName(), pdfName:pdfFileName(), heading:document.title+' '+(document.getElementById('boardMeta')?document.getElementById('boardMeta').innerText:''), restored:JSON.stringify(PrivacyGuard.restoreDates(dec)), orig:JSON.stringify(state.patients['ld:3'])};});
 ok(!hasDate(sh.dec) && /"dateFree":1/.test(sh.dec),'share link payload has no calendar date (times of day only)');
 ok(!hasDate(sh.payload),'QR / data file payload has no calendar date');
 ok(!/Jane|12345678/.test(sh.dec),'share link has no fake identifiers');
 ok(!hasDate(sh.text),'plain-text share summary has no calendar date');
 ok(!hasDate(sh.pdf.replace(/\/Length \d+/g,'')),'board PDF has no calendar date');
 ok(!/\d{4}-\d{2}-\d{2}/.test(sh.file+sh.pdfName),'file names have no date ('+sh.file+', '+sh.pdfName+')');
 const o=JSON.parse(sh.orig), rs=JSON.parse(sh.restored).patients['ld:3'];
 ok(rs && Math.abs(new Date(rs.updated)-new Date(o.updated))<120000,'receiving phone rebuilds the card time from the time of day');
 ok(!hasDate(await p.locator('body').innerText()),'board screen shows no calendar date (times only)');
 // one-tap link opened on a second phone: import works and card times are rebuilt
 const ctx2=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}); const p2=await ctx2.newPage(); p2.on('pageerror',e=>errs.push('p2: '+e.message));
 await p2.goto(BASE+'board.html?unit=large'); await p2.waitForSelector('#board'); await p2.click('#importPasteBtn'); await p2.fill('#pasteInput',BASE+'board.html?unit=large#board='+sh.url.split('#board=')[1]); await p2.click('#pasteGo'); await p2.waitForSelector('#importBoardMask.show'); await p2.click('#importBoardYes'); await p2.waitForTimeout(400);
 const got=await p2.evaluate(()=>state.patients['ld:3']||null);
 ok(got && got.initials==='JS' && Math.abs(new Date(got.updated)-new Date(o.updated))<120000 && !/Jane/.test(got.notes||''),'second phone imported the shared link with the right card time (paste-link path)');
 await ctx2.close();
 // 5) Patient log: retention option gone, old setting migrates to 90, free text scrubbed, PDF/export without a date
 await p.goto(BASE+'index.html'); await p.evaluate(()=>{localStorage.clear(); localStorage.setItem('shiftlog_profile',JSON.stringify({name:'Test User',title:'MD',site:'My unit',retention:0}));});
 await p.goto(BASE+'index.html#log'); await p.waitForSelector('#pf-ret',{state:'attached'});
 const opts=await p.$$eval('#pf-ret option',os=>os.map(o=>o.value+':'+o.textContent));
 ok(opts.length===3 && !opts.some(x=>/^0:|keep until/i.test(x)),'retention choices are 7/30/90 only ('+opts.join(', ')+')');
 ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('shiftlog_profile')).retention)===90,'an old "keep until I delete" setting became 90 days');
 ok(/90 days/.test(await p.locator('#ret-label').innerText()),'log shows the 90-day retention');
 ok(/Initials only\. No names, MRNs, or DOBs\./.test(await p.locator('#lg-initials-hint').innerText()),'log form shows the initials hint');
 await p.fill('#lg-initials','QR'); await p.fill('#lg-diagnosis','Labor check'); await p.selectOption('#lg-disposition',{index:1});
 await p.fill('#lg-plan','Home. Name: Jane Doe f/u 12/20/2026 call 903-555-0100');
 await p.click('#lg-add'); await p.waitForTimeout(150);
 ok(/Removed/.test(await p.locator('#lg-err').innerText()),'log form shows what it removed and asks for one more tap');
 const planNow=await p.inputValue('#lg-plan'); ok(!/Jane|2026|555/.test(planNow),'log Plan field cleaned in place ('+planNow+')');
 await p.click('#lg-add'); await p.waitForTimeout(200);
 const ent=await p.evaluate(()=>{const o=JSON.parse(localStorage.getItem('shiftlog_logs'));return Object.values(o).find(s=>!s.end).entries[0];});
 ok(ent && ent.initials==='QR' && !/Jane|2026|555/.test(ent.plan),'saved log entry has the scrubbed Plan');
 const lg=await p.evaluate(()=>{const SL=window.ShiftLog; const st=SL.Store(); const sh=st.current(); const s=new Date(sh.start); return {pdf:SL.buildPDF(st.getProfile(),sh), exp:JSON.stringify(SL.logExportPayload(sh,st.getProfile())), name:SL.shiftPdfName(sh), ymd:s.getFullYear()+'-'+String(s.getMonth()+1).padStart(2,'0')+'-'+String(s.getDate()).padStart(2,'0'), mdy:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][s.getMonth()]+' '+s.getDate()+', '+s.getFullYear()};});
 // v66b: the log PDF carries the shift START date only (header + file name); entries and the Generated line stay time-only
 ok(lg.pdf.includes('Shift starting '+lg.mdy+', 08:00 to 08:00'),'log PDF header shows the shift start date (Shift starting '+lg.mdy+', 08:00 to 08:00)');
 const pdfDates=(lg.pdf.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{4}|\b(?:19|20)\d{2}-\d{2}-\d{2}|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g)||[]);
 ok(pdfDates.length===1,'the shift start date is the only calendar date in the log PDF ('+pdfDates.join(' | ')+')');
 ok(lg.name==='Shift_Log_'+lg.ymd+'_0800.pdf','log PDF file name carries the shift start date ('+lg.name+')');
 ok(!hasDate(lg.exp) && !/"s\d{10,}/.test(lg.exp),'log data file / link has no calendar date or date-based shift id');
 ok(await p.evaluate(()=>window.ShiftLog.validateEntry({initials:'J1',diagnosis:'x',disposition:'Observation'}).some(e=>/2-4 letters/.test(e))),'log rejects non-letter initials');
 await p.screenshot({path:path.join(SHOTS,'v66-log-scrubbed.png')});
 // v66b: Suggest a card opens a mailto to Michael's Gmail
 await p.goto(BASE+'index.html'); await p.waitForSelector('#ask-suggest',{state:'attached'});
 await p.evaluate(()=>{const q=document.getElementById('ask-q'); if(q){q.value='postpartum headache'; q.dispatchEvent(new Event('input',{bubbles:true}));}});
 const sug=await p.getAttribute('#ask-suggest','href');
 ok(/^mailto:mcarozzamd@gmail\.com\?subject=Triage%20app%20card%20suggestion/.test(sug),'Suggest a card opens a mailto to mcarozzamd@gmail.com ('+sug.slice(0,90)+')');
 ok(!errs.length,'no page errors'+(errs.length?': '+errs.join(' | '):''));
 console.log(n-f+'/'+n+' passed'); await b.close(); process.exit(f?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
