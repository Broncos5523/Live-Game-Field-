'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {createService}=require('./server.cjs'),{snapshot}=require('./model.cjs'),{selectFootball}=require('./football-selector.cjs'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const d=process.env.PAIR_CORRECTIONS_FIXTURES||path.join(__dirname,'../corrections');
const read=n=>JSON.parse(fs.readFileSync(path.join(d,n+'.json')));
const firstSport=process.env.PAIR_FIRST_SPORT||'CBB',first=read(process.env.PAIR_CBB_FIXTURE||'laf-navy'),cfb=read('psu-uk'),scoreboard=read('cbb-scoreboard');
function make(sport,summary){const s=snapshot({sport,summary,footballSelector:selectFootball,observedAt:Date.now()});s.ticker=scoreboard.events.filter(e=>['401921248','401924926'].includes(e.id)).map(e=>{const a=e.competitions[0].competitors.find(x=>x.homeAway==='away'),h=e.competitions[0].competitors.find(x=>x.homeAway==='home');return {sport:'CBB',away:a.team.abbreviation,awayLogo:a.team.logo,awayScore:a.score,home:h.team.abbreviation,homeLogo:h.team.logo,homeScore:h.score,status:e.status?.type?.detail}});return s}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'paired-tv-receipt-'));const firebase=path.join(temp,'fixture.js');
fs.writeFileSync(firebase,`export const db={},auth={},ref=(x,path)=>path;export function onAuthStateChanged(a,cb){queueMicrotask(()=>cb({isAnonymous:true}))};export function onValue(path,cb){cb({val:()=>({type:'board',board:'player-central'})});return ()=>{}};export const signInAnonymously=async()=>{};`);
(async()=>{let browser,service;try{
 const c=(await import(require.resolve('@sparticuz/chromium',{paths:[process.env.CHROMIUM_MODULE_DIR||path.join(__dirname,'../corrections/browser')]}))).default;
 browser=await chromium.launch({executablePath:await c.executablePath(),args:c.args});
 service=createService({port:0,fixture:make(firstSport,first),firebaseFile:firebase});const a=await service.listen(),base='http://127.0.0.1:'+a.port;
 const [lc,pc]=await Promise.all([browser.newContext({viewport:{width:1280,height:720}}),browser.newContext({viewport:{width:1280,height:720}})]);
 await lc.addInitScript(()=>{Object.defineProperty(window,'innerWidth',{get:()=>1800});const now=Date.now;Date.now=()=>now()-40000});
 await pc.addInitScript(()=>{Object.defineProperty(window,'innerWidth',{get:()=>1800});const now=Date.now;Date.now=()=>now()+40000;if(window.top===window)Object.defineProperty(window,'visualViewport',{value:{width:1120,height:630,offsetLeft:30,offsetTop:20,addEventListener(){}}});else{const Real=window.EventSource;window.EventSource=class{constructor(u){this.x=new Real(u)}addEventListener(n,f){this.x.addEventListener(n,e=>setTimeout(()=>f(e),700))}set onerror(f){this.x.onerror=f}close(){this.x.close()}}}});
 const [land,portrait]=await Promise.all([lc.newPage(),pc.newPage()]);const errors=[];for(const p of [land,portrait])p.on('pageerror',e=>errors.push(e.message));
 await Promise.all([land.goto(base+'/rotation-preview/index.html'),portrait.goto(base+'/tv32-portrait-map.html?rotate=ccw')]);const pf=portrait.frameLocator('iframe');
 const frameBounds=await portrait.locator('iframe').boundingBox();assert.deepEqual(frameBounds,{x:30,y:20,width:1120,height:630});
 async function waitBoth(s){for(const [locator,label] of [[land.locator('#stage'),'landscape'],[pf.locator('#stage'),'portrait']]){await locator.waitFor();await (label==='landscape'?land:portrait).waitForTimeout(50);await locator.evaluate((el,v)=>new Promise((resolve,reject)=>{const started=performance.now();const tick=()=>{if(el.dataset.eventId===v.eventId&&el.dataset.seq===String(v.seq))resolve();else if(performance.now()-started>20000)reject(Error('wrong snapshot'));else setTimeout(tick,50)};tick()}),{eventId:s.eventId,seq:s.seq})}
 let reports=[];for(let tries=0;tries<200;tries++){reports=service.health().reportedReceivers.filter(x=>x.seq===s.seq&&x.eventId===s.eventId&&x.visible);if(reports.some(x=>x.role==='portrait')&&reports.some(x=>x.role==='landscape'))break;await new Promise(r=>setTimeout(r,100))}
 assert.equal(reports.length,2,JSON.stringify(service.health()));assert.ok(Math.abs(reports[0].paintedAt-reports[1].paintedAt)<350,JSON.stringify(reports));console.log('RECEIPTS',JSON.stringify(reports));}
 await waitBoth(service.current);await portrait.waitForFunction(()=>{const f=document.querySelector('iframe')?.contentDocument;if(!f)return false;const images=[...f.querySelectorAll('.tile>.portrait-picture,.hplayer>.portrait-picture')];return images.length>=10&&images.every(i=>i.dataset.photoReady==='true')},{},{timeout:30000});
 await land.waitForFunction(()=>{const logos=[...document.querySelectorAll('.ticker-team img')];return logos.length>=4&&logos.every(i=>i.complete&&i.naturalWidth>0)},{},{timeout:30000});
 const canvasVisible=await pf.locator('#portrait-picture-layer').evaluate(canvas=>{const d=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n});assert.ok(canvasVisible>10000,'Canvas actually painted player images');
 assert.equal(await pf.locator('#portrait-picture-layer').evaluate(c=>getComputedStyle(c).transform),'none');
 const logos=await land.locator('.ticker-team img').count();console.log('ticker logos loaded:',logos,'real headshots:',await pf.locator('.tile>.portrait-picture,.hplayer>.portrait-picture').count());
 const frame=await pf.locator('#stage').boundingBox();assert.ok(frame.x>=30&&frame.y>=20&&frame.x+frame.width<=1150&&frame.y+frame.height<=650,JSON.stringify(frame));
 const strip=land.locator('#persistent-ticker-strip'),before=await strip.evaluate(e=>e.style.transform);await land.waitForTimeout(600);assert.notEqual(before,await strip.evaluate(e=>e.style.transform));
 if(process.env.PAIR_RECEIPT_SCREENSHOT){await land.screenshot({path:process.env.PAIR_RECEIPT_SCREENSHOT+'-land.png'});await portrait.screenshot({path:process.env.PAIR_RECEIPT_SCREENSHOT+'-portrait.png'})}
 await waitBoth(service.publish(make('CFB',cfb)));assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: real selected game images, verified scoreboard ticker logos, outer portrait iframe visible-viewport fit, same sequenced receipts across actual games and skewed/delayed clients.');
 }finally{await browser?.close();await service?.close();fs.rmSync(temp,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
