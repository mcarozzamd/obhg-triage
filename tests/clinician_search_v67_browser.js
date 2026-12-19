// v67 clinician search (17 Dec 2026, staging): single-word topic lookup ("chorio"), Topic match label, Browse All shorthand and
// typo tolerance, Doc-approved dedicated routes, and the scrubbed outside lookup on no match (editable "Clinical topic only" preview,
// Grok / OpenEvidence / PubMed / ACOG / Suggest a card, web buttons hidden offline). Made-up initials and fake identifiers only.
// Outside sites are intercepted, so nothing leaves the box. Run: BASE=http://127.0.0.1:8971/ SHOTS=/tmp/cs67-shots node tests/clinician_search_v67_browser.js
const {chromium}=require('playwright-core');const fs=require('fs');const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8971/').replace(/\/?$/,'/');
const SHOTS=process.env.SHOTS||'/workspace/clinician-search-v67/shots';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0,f=0;
 const ok=(c,m)=>{n++;if(!c){f++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,permissions:['clipboard-read','clipboard-write']});
 const opened=[];
 await ctx.route(u=>!u.href.startsWith(new URL(BASE).origin), r=>{ opened.push(r.request().url()); r.fulfill({status:200,contentType:'text/html',body:'<p>stub</p>'}); });
 const p=await ctx.newPage(); const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
 const origin=new URL(BASE).origin;const ext=[];p.on('request',r=>{const u=r.url();if(!u.startsWith(origin)&&!u.startsWith('data:')&&!u.startsWith('blob:'))ext.push(u);});
 await p.goto(BASE+'index.html?skipgc=1#clinician'); await p.waitForSelector('#hpi',{state:'attached'});
 const run=async q=>{await p.fill('#hpi',q);await p.click('#go');await p.waitForTimeout(150);};
 const topText=async()=>p.locator('#top').innerText();
 const topId=async()=>p.evaluate(()=>window.OBHGCurrentTop||null);

 // 1) single-word chorio -> topic match on the intraamniotic infection card
 await run('chorio');
 let t=await topText();
 ok(await p.locator('#topic-match-label').isVisible() && (await p.locator('#topic-match-label').innerText()).trim()==='Topic match','single-word "chorio" shows the Topic match label');
 ok(/not a triage score/i.test(t) && /No gestational-age or triage scoring ran/i.test(t),'topic match explains that no triage scoring ran');
 ok(/intraamniotic|chorio/i.test(t),'topic match opens the intraamniotic infection card ('+t.slice(0,80).replace(/\s+/g,' ')+')');
 ok(await p.locator('#coding-box').isHidden(),'no suggested codes on a topic match');
 ok(await p.locator('#nm-fallback').isHidden(),'no outside-lookup panel when a topic matched');
 await p.screenshot({path:path.join(SHOTS,'01-chorio-topic-match.png'),fullPage:true});
 for (const [q,re] of [['pre-e',/hypertens|preeclamp/i],['pprom',/membrane/i],['ptl',/preterm labor/i],['gdm',/diabetes/i],['sepsis',/sepsis/i],['dvt',/thrombo|clot/i],['iugr',/delivery/i],['nst',/surveillance/i],['miso',/./],['pitocin',/labor progress/i],['rh',/medicine/i]]) {
   await run(q); ok(await p.locator('#topic-match-label').count()>0 && re.test(await topText()), '"'+q+'" is a Topic match ('+(await topText()).slice(0,60).replace(/\s+/g,' ')+')');
 }

 // 2) Doc routes
 const routes=[['cord prolapse',/cord prolapse/i],['prolapsed cord',/cord prolapse/i],['funic presentation',/cord prolapse/i],['uterine rupture',/uterine rupture/i],['ruptured uterus',/uterine rupture/i],['uterine dehiscence',/uterine rupture/i],
   ['amniotic fluid embolism',/amniotic fluid embolism/i],['AFE',/amniotic fluid embolism/i],['anaphylactoid syndrome of pregnancy',/amniotic fluid embolism/i],
   ['cardiac arrest',/cardiac arrest/i],['code blue',/cardiac arrest/i],['CPR',/cardiac arrest/i],['perimortem cesarean',/cardiac arrest/i],['resuscitative hysterotomy',/cardiac arrest/i],
   ['eclampsia',/eclamp/i],['seizure pregnant',/eclamp/i],['postpartum seizure',/eclamp/i],['TOLAC',/labor after cesarean|TOLAC/i],['arrest of dilation',/labor progress|arrest/i],['arrest of descent',/labor progress|arrest/i],
   ['preeclampsia',/hypertens/i],['pre-eclampsia',/hypertens/i],["PE",/thrombo|VTE/i]];
 for (const [q,re] of routes){await run(q); const tt=await p.locator('#top .t').first().innerText().catch(()=>topText()); ok(re.test(tt), 'route "'+q+'" -> '+tt);}
 await run('nuchal cord'); ok(!/cord prolapse/i.test(await p.locator('#top .t').first().innerText().catch(()=>'')),'"nuchal cord" does not open the cord prolapse card');
 await run('vasa previa');
 ok(/vasa previa/i.test(await p.locator('#top .t').first().innerText()),'"vasa previa" opens the dedicated vasa previa card (ANT-VP): '+await p.locator('#top .t').first().innerText());
 ok(!(await p.locator('#route-note').isVisible().catch(()=>false)),'vasa previa no longer shows the "no dedicated vasa previa card" note');
 await p.screenshot({path:path.join(SHOTS,'02-vasa-previa-note.png'),fullPage:true});
 await run('vasa previa fetal bradycardia'); ok(/vasa previa/i.test(await p.locator('#top .t').first().innerText()),'vasa previa with fetal bradycardia -> dedicated vasa previa card (ANT-VP): '+await p.locator('#top .t').first().innerText());
 ok(/fetal heart/i.test(await p.locator('#alts').innerText().catch(()=>'')),'vasa previa with fetal bradycardia lists fetal heart rate monitoring (LND-01) alongside');
 await run('vasa previa bleeding at ROM'); ok(/vasa previa/i.test(await p.locator('#top .t').first().innerText()),'vasa previa bleeding at ROM -> dedicated vasa previa card (ANT-VP) ('+await p.locator('#top .t').first().innerText()+')');

 // 3) Browse All
 await p.goto(BASE+'index.html?skipgc=1#browse'); await p.waitForSelector('#q');
 const browse=async q=>{await p.fill('#q',q);await p.waitForTimeout(150);return p.locator('#list').innerText();};
 for (const [q,re] of [['chorio',/intraamniotic/i],['pre-e',/hypertensive/i],['mag',/eclampsia/i],['miso',/hemorrhage|ripening/i],['pitocin',/labor progress/i],['cs',/cesarean/i],['c-section',/cesarean/i],['labetalol',/hypertensive/i],['nifedipine',/hypertensive/i],['epidural',/labor progress/i],['rh',/medicines/i],
   ['chorioamniontis',/intraamniotic/i],['preeclampia',/hypertensive/i],['seizures',/eclampsia/i],['pre eclampsia',/hypertensive/i]]) { const lt=await browse(q); ok(re.test(lt),'Browse "'+q+'" finds the card'); }
 await browse('chorio'); await p.screenshot({path:path.join(SHOTS,'03-browse-chorio.png'),fullPage:true});

 // 4) no match -> scrubbed outside lookup
 await p.goto(BASE+'index.html?skipgc=1#clinician'); await p.waitForSelector('#hpi',{state:'attached'});
 await run('JS 28 yo G2P1 34w2d BP 118/72 zzqq flurb');
 ok(/No confident match/.test(await topText()),'unknown query shows No confident match');
 ok(await p.locator('#nm-fallback').isVisible(),'outside lookup panel appears on no match');
 const prev=await p.inputValue('#nm-topic');
 ok(/zzqq flurb/.test(prev) && !/JS|28|G2P1|34w2d|168/.test(prev),'preview carries the query with initials, age, G/P, GA and BP removed ('+prev+')');
 ok(/Clinical topic only — no patient details/.test(await p.locator('label[for="nm-topic"]').textContent()),'preview labeled "Clinical topic only — no patient details"');
 ok(await p.locator('#nm-topic').isEditable(),'preview is editable');
 for (const id of ['nm-grok','nm-oe','nm-pubmed','nm-acog','nm-suggest']) ok(await p.locator('#'+id).isVisible(), id+' shown when online');
 await p.screenshot({path:path.join(SHOTS,'04-nomatch-preview.png'),fullPage:true});
 await p.fill('#nm-topic','zzqq edited topic');
 let pop=ctx.waitForEvent('page',{timeout:5000}).catch(()=>null); await p.click('#nm-grok'); let np=await pop;
 ok(opened.some(u=>u==='https://grok.com/?q=zzqq%20edited%20topic'),'Ask Grok opens grok.com with the edited topic ('+opened.join(' ')+')'); if(np) await np.close();
 pop=ctx.waitForEvent('page',{timeout:5000}).catch(()=>null); await p.click('#nm-pubmed'); np=await pop;
 ok(opened.some(u=>/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/\?term=zzqq%20edited%20topic%20guideline$/.test(u)),'PubMed guidelines opens ?term= with the topic'); if(np) await np.close();
 pop=ctx.waitForEvent('page',{timeout:5000}).catch(()=>null); await p.click('#nm-acog'); np=await pop;
 ok(opened.some(u=>u==='https://www.acog.org/search/?q=zzqq%20edited%20topic'),'ACOG search opens ?q= with the topic'); if(np) await np.close();
 pop=ctx.waitForEvent('page',{timeout:5000}).catch(()=>null); await p.click('#nm-oe'); np=await pop; await p.waitForTimeout(300);
 ok(opened.some(u=>/^https:\/\/www\.openevidence\.com\/?$/.test(u)),'Ask OpenEvidence opens OpenEvidence'); if(np) await np.close();
 const clip=await p.evaluate(()=>navigator.clipboard.readText().catch(()=>''));
 ok(clip==='zzqq edited topic' || /Copy the topic/.test(await p.locator('#nm-status').innerText()),'OpenEvidence copies the scrubbed topic ('+clip+')');
 // user types identifiers into the preview: re-scrubbed before handoff
 await p.fill('#nm-topic','KL 31 yo zzqq edited'); await p.locator('#nm-topic').dispatchEvent('change');
 const href=await p.locator('#nm-suggest').getAttribute('href');
 opened.length=0; pop=ctx.waitForEvent('page',{timeout:5000}).catch(()=>null); await p.click('#nm-grok'); np=await pop; if(np) await np.close();
 ok(opened.length===1 && !/KL|31/.test(decodeURIComponent(opened[0])) && /zzqq/.test(decodeURIComponent(opened[0])),'identifiers typed into the preview are removed before opening ('+opened[0]+')');
 const href2=await p.locator('#nm-suggest').getAttribute('href');
 ok(/^mailto:mcarozzamd@gmail\.com/.test(href2) && /zzqq/.test(decodeURIComponent(href2)) && !/KL/.test(decodeURIComponent(href2)),'Suggest a card mailto carries the scrubbed topic ('+decodeURIComponent(href2)+')');
 await run('pt name is Jane Doe MRN 12345678 zzqq');
 const prev2=await p.inputValue('#nm-topic'); ok(!/Jane|Doe|12345678/.test(prev2),'name and MRN removed from preview ('+prev2+')');

 // 5) offline hides external web buttons
 await ctx.setOffline(true); await p.evaluate(()=>window.dispatchEvent(new Event('offline'))); await p.waitForTimeout(150);
 let allHidden=true; for (const id of ['nm-grok','nm-oe','nm-pubmed','nm-acog']) if (await p.locator('#'+id).isVisible()) allHidden=false;
 ok(allHidden,'offline: Grok, OpenEvidence, PubMed and ACOG buttons hidden');
 ok(await p.locator('#nm-offline').isVisible(),'offline: needs-internet note shown');
 await p.screenshot({path:path.join(SHOTS,'05-nomatch-offline.png'),fullPage:true});
 await ctx.setOffline(false); await p.evaluate(()=>window.dispatchEvent(new Event('online'))); await p.waitForTimeout(150);
 ok(await p.locator('#nm-grok').isVisible(),'back online: web buttons return');
 await run('chorio'); ok(await p.locator('#nm-fallback').isHidden(),'outside lookup panel hides again after a match');

 const extOther=ext.filter(u=>!/^https:\/\/gc\.zgo\.at\/count\.js/.test(u));
 ok(extOther.every(u=>/^https:\/\/(grok\.com|www\.openevidence\.com|pubmed\.ncbi\.nlm\.nih\.gov|www\.acog\.org)\//.test(u)),'outside requests only from explicit button taps ('+[...new Set(extOther)].join(', ')+')');
 const realErrs=errs.filter(e=>e!=="Unexpected token '<'");
 ok(!realErrs.length,'no page errors '+realErrs.join(' | '));
 if (errs.length !== realErrs.length) console.log('NOTE ignored "Unexpected token <" from the test stub that answers the GoatCounter count.js request (test interception only)');
 console.log((n-f)+'/'+n+' passed');await b.close();process.exit(f?1:0);})();
