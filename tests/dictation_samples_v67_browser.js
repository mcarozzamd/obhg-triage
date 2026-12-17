// v67 dictation parser vs the 41 board-entry sample phrases (made-up initials only), run against the live board.html parser.
// Run: BASE=http://127.0.0.1:8961/ node tests/dictation_samples_v67_browser.js
const {chromium}=require('playwright-core');const fs=require('fs');const path=require('path');
const BASE=(process.env.BASE||'http://127.0.0.1:8961/').replace(/\/?$/,'/');
const SAMPLES=process.env.SAMPLES_DIR||path.join(__dirname,'fixtures');
const FIELDS=['initials','age','gp','ga','exam','oxytocin','epidural','gbs','delivery_route','ebl','magnesium','indication','ppd','unit_status','cook','notes'];
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(BASE+'board.html?unit=large&skipgc=1');await p.waitForSelector('#board');
 let total=0,okF=0,exact=0,n=0,fail=0;const out={};
 for(const file of ['board_entry_samples.json','board_entry_samples_holdout.json']){
  const S=JSON.parse(fs.readFileSync(path.join(SAMPLES,file),'utf8'));let ft=0,fo=0,ex=0;
  for(const smp of S){
   await p.evaluate(h=>{const t=document.querySelector('#unitTabs button[data-unit="'+(h||'all')+'"]');if(t)t.click();},smp.unitHint||'');
   const r=await p.evaluate(t=>{const r=parseDictation(t);return {room:r.room,initials:r.initials,ok:r.ok,applied:r.applied,corrections:r.corrections,errors:r.errors};},smp.text);
   const got=Object.assign({room:r.room,initials:r.initials},r.applied);
   const bad=[];const e=smp.expect;
   const keys=['room'].concat(FIELDS).concat(e.mode?['mode']:[]);
   for(const k of keys){let ev=e[k]==null?'':String(e[k]),gv=got[k]==null?'':String(got[k]);
     if(k==='notes'&&e.repeat)gv=gv.replace(/^repeat CS(; )?/,'');
     if(ev!==gv)bad.push(k+": got '"+gv+"' want '"+ev+"'");}
   const checked=keys.filter(k=>e[k]!=null).length+bad.filter(x=>{const k=x.split(':')[0];return e[k]==null;}).length;
   ft+=checked;fo+=checked-bad.length;if(!bad.length)ex++;
   console.log((bad.length?'MISS ':'OK   ')+JSON.stringify(smp.text)+(bad.length?'\n      '+bad.join('; '):'')+(r.corrections.length?'\n      fixes: '+r.corrections.filter(c=>c.kind!=='number').map(c=>c.heard+'->'+c.as).join(', '):''));
  }
  out[file]={samples:S.length,exact:ex,fields:ft,correct:fo,pct:+(100*fo/ft).toFixed(1)};total+=ft;okF+=fo;exact+=ex;n+=S.length;
 }
 console.log('SUMMARY '+JSON.stringify(out));
 const minPct=+(process.env.MIN_PCT||95);const pct=100*okF/total;
 const ok=(c,m)=>{if(!c){fail++;console.log('FAIL '+m);}else console.log('PASS '+m);};
 ok(pct>=minPct,'field accuracy '+pct.toFixed(1)+'% >= '+minPct+'% over '+n+' phrases');
 ok(!errs.length,'no page errors '+errs.join(' | '));
 await b.close();process.exit(fail?1:0);})();
