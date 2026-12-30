'use strict';
// Real Chromium, local receiver routes; substitute Firebase and legacy receiver
// with deterministic fixtures. Never writes a real assignment or contacts ESPN.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createService}=require('./server.cjs'),{snapshot}=require('./model.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'paired-routing-'));
const fixture=path.join(dir,'firebase.js');
fs.writeFileSync(fixture,`export const db={},auth={},ref=(x,path)=>{if(path!=='screens/third')throw Error('wrong path');return path;};export const signInAnonymously=async()=>{};export function onAuthStateChanged(auth,next){queueMicrotask(()=>next({isAnonymous:true}));}export function onValue(path,cb,err){window.routeFixture={set:v=>cb({val:()=>v}),disconnect:()=>err(Error('offline'))};cb({val:()=>({type:'board',board:'player-central'})});return ()=>{};}`);
const d=process.env.PAIR_FIXTURES||path.join(__dirname,'../test-fixtures');
const source=(name)=>snapshot({sport:'CBB',summary:JSON.parse(fs.readFileSync(path.join(d,name+'.json'))),observedAt:Date.now()});
(async()=>{
 let browser,service;
 try{
 let launch={executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']};if(process.env.CHROMIUM_MODULE_DIR){const c=(await import(require.resolve('@sparticuz/chromium',{paths:[process.env.CHROMIUM_MODULE_DIR]}))).default;launch={executablePath:await c.executablePath(),args:c.args}}browser=await chromium.launch(launch);
 service=createService({port:0,fixture:source('pre'),firebaseFile:fixture,imageFetch:async()=>new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jq3sAAAAASUVORK5CYII=','base64'),{headers:{'Content-Type':'image/png'}})});const address=await service.listen(),base='http://127.0.0.1:'+address.port;
 const ctx1=await browser.newContext({viewport:{width:1600,height:900}}),ctx2=await browser.newContext({viewport:{width:1600,height:900}});
 let legacyLoads=0;const errors=[];
 for(const c of [ctx1,ctx2])await c.route('https://**/*',async r=>{
 if(r.request().url().startsWith('https://man-cave-28-page.broncos5523.workers.dev/staging/tv3.html')){legacyLoads++;return r.fulfill({contentType:'text/html',body:'<html><body id="legacy">Existing receiver fixture</body></html>'});}
 if(r.request().resourceType()==='image')return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"></svg>'});
 return r.abort();
 });
 const land=await ctx1.newPage(),portrait=await ctx2.newPage();for(const p of [land,portrait])p.on('pageerror',e=>errors.push(e.message));
 await Promise.all([land.goto(base+'/rotation-preview/index.html'),portrait.goto(base+'/tv32-portrait-map.html?rotate=ccw')]);
 const pair=()=>portrait.frameLocator('iframe');
 const sync=async(s)=>{await land.locator('#stage[data-event-id="'+s.eventId+'"][data-seq="'+s.seq+'"]').waitFor();await pair().locator('#stage[data-event-id="'+s.eventId+'"][data-seq="'+s.seq+'"]').waitFor();};
 await sync(service.current);assert.equal(await pair().locator('#stage').evaluate(el=>el.style.getPropertyValue('--rotate')),'-90deg');
 // Scene selection unmounts the paired iframe. All non-paired commands go to
 // the exact production legacy URL, not a simulated reimplementation.
 await portrait.evaluate(()=>routeFixture.set({type:'gta-map',map:'leonida'}));await pair().locator('#legacy').waitFor();
 assert.equal(legacyLoads,1);assert.equal(await portrait.locator('iframe').getAttribute('src'),'https://man-cave-28-page.broncos5523.workers.dev/staging/tv3.html?rotate=ccw');
 await portrait.evaluate(()=>routeFixture.set({type:'rotation'}));assert.equal(legacyLoads,1);
 await portrait.evaluate(()=>routeFixture.disconnect());await portrait.locator('#notice').waitFor({state:'visible'});assert.equal(legacyLoads,1);
 const live=service.publish(source('live'));await portrait.evaluate(()=>routeFixture.set({type:'board',board:'player-central'}));await sync(live);
 assert.equal(await pair().locator('.tile').count(),10);
 const final=service.publish(source('post'));await sync(final);await portrait.reload();await sync(final);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: original-path local aliases, 90-degree portrait, scene handoff, deep-dive retention, disconnected hold, resync after scene and reload');
 }finally{await browser?.close();await service?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
