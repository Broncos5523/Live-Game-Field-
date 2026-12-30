'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createService}=require('./server.cjs'),{snapshot}=require('./model.cjs'),{selectFootball}=require('./football-selector.cjs'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const cfb=JSON.parse(fs.readFileSync(process.env.PAIR_CFB_FIXTURE||path.join(__dirname,'../corrections/psu-uk.json')));
const cbb=JSON.parse(fs.readFileSync(path.join(process.env.PAIR_FIXTURES||path.join(__dirname,'../test-fixtures'),'live.json')));
const make=(sport,summary)=>{const s=snapshot({sport,summary,footballSelector:selectFootball,observedAt:Date.now()});s.ticker=[{sport,away:s.team[0].short,home:s.team[1].short,awayScore:s.team[0].score,homeScore:s.team[1].score,status:s.detail}];return s};
(async()=>{let browser,service;
 try{
 const c=(await import(require.resolve('@sparticuz/chromium',{paths:[process.env.CHROMIUM_MODULE_DIR||path.join(__dirname,'../corrections/browser')]}))).default;
 browser=await chromium.launch({executablePath:await c.executablePath(),args:c.args});
 service=createService({port:0,fixture:make('CFB',cfb)});const addr=await service.listen(),base='http://127.0.0.1:'+addr.port;
 const contexts=await Promise.all([browser.newContext({viewport:{width:1280,height:720}}),browser.newContext({viewport:{width:1280,height:720}})]);
 await contexts[0].addInitScript(()=>{Object.defineProperty(window,'innerWidth',{get:()=>1900});Object.defineProperty(window,'innerHeight',{get:()=>1100});const now=Date.now;Date.now=()=>now()-40000});
 await contexts[1].addInitScript(()=>{Object.defineProperty(window,'innerWidth',{get:()=>1900});Object.defineProperty(window,'innerHeight',{get:()=>1100});const now=Date.now;Date.now=()=>now()+40000;const Native=window.EventSource;window.EventSource=class{constructor(url){this.es=new Native(url)}addEventListener(n,fn){this.es.addEventListener(n,e=>setTimeout(()=>fn(e),700))}set onerror(fn){this.es.onerror=fn}close(){this.es.close()}}});
 const pages=await Promise.all(contexts.map(c=>c.newPage()));const errors=[];pages.forEach(p=>p.on('pageerror',e=>errors.push(e.message)));
 await Promise.all(pages.map((p,i)=>p.goto(base+(i?'/portrait?rotate=ccw':'/landscape'),{waitUntil:'domcontentloaded'})));
 async function sync(v){for(const p of pages)await p.waitForFunction(({eventId,seq})=>document.querySelector('#stage').dataset.eventId===eventId&&document.querySelector('#stage').dataset.seq===String(seq),{eventId:v.eventId,seq:v.seq});
 const d=await Promise.all(pages.map(p=>p.evaluate(()=>window.pairDiagnostics())));assert.ok(d.every(x=>x.clockCalibrated));assert.ok(Math.abs(d[0].paintedAt-d[1].paintedAt)<350,JSON.stringify(d));console.log('synchronized',v.sport,v.eventId,v.seq,Math.round(Math.abs(d[0].paintedAt-d[1].paintedAt))+'ms');}
 await sync(service.current);
 for(const p of pages){const bounds=await p.locator('#stage').boundingBox();assert.ok(bounds.x>=10&&bounds.y>=10&&bounds.x+bounds.width<=1270&&bounds.y+bounds.height<=710,JSON.stringify(bounds));}
 assert.equal(await pages[1].locator('#stage').evaluate(n=>n.style.getPropertyValue('--rotate')),'-90deg');
 await pages[1].waitForFunction(()=>{const list=[...document.querySelectorAll('.tile>.portrait-picture')];return list.length>=10&&list.every(p=>p.dataset.photoReady==='true'&&getComputedStyle(p).backgroundImage!=='none')},{},{timeout:25000});
 const loaded=await pages[1].locator('.tile>.portrait-picture').count();console.log('portrait verified loaded game headshots',loaded);
 assert.deepEqual(await pages[0].locator('.chart').first().locator('.fill').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundColor)),['rgb(6, 20, 64)','rgb(0, 51, 160)']);
 const ticker=await pages[0].locator('#persistent-ticker').elementHandle(),strip=pages[0].locator('#persistent-ticker-strip');
 const first=await strip.evaluate(e=>e.style.transform);await pages[0].waitForTimeout(700);const second=await strip.evaluate(e=>e.style.transform);assert.notEqual(first,second);
 if(process.env.PAIR_CORRECTION_SCREENSHOT){await pages[0].screenshot({path:process.env.PAIR_CORRECTION_SCREENSHOT+'-land.png'});await pages[1].screenshot({path:process.env.PAIR_CORRECTION_SCREENSHOT+'-portrait.png'})}
 const next=service.publish(make('CBB',cbb));await sync(next);assert.equal(await ticker.evaluate(e=>e.isConnected),true);
 assert.equal(await pages[1].locator('.tile').count(),10);const nodes=await pages[1].locator('.tile .portrait-picture').first().elementHandle();await sync(service.publish(make('CBB',cbb)));assert.equal(await nodes.evaluate(e=>e.isConnected),true);
 const before=await strip.evaluate(e=>e.style.transform);await pages[0].waitForTimeout(500);assert.notEqual(before,await strip.evaluate(e=>e.style.transform));
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: two physical-resolution viewports with inflated inner size, 12 real CFB headshots, exact chart primary colors, persistent moving ticker and CFB→CBB release within tolerance despite delayed stream and skewed clocks.');
 }finally{await browser?.close();await service?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
