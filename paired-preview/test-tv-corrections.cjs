'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createPictureCache}=require('./picture-cache.cjs'),{createService}=require('./server.cjs');
const logo='https://a.espncdn.com/i/teamlogos/ncaa/500/213.png',head='https://a.espncdn.com/i/headshots/college-football/players/full/12345.png';
function fixture(){return {schema:1,eventId:'1',sport:'CFB',phase:'live',observedAt:Date.now(),team:[{logo},{logo}],views:[{feature:{image:head},cards:[{image:head}]},{cards:[]}],lastPlay:null}}
test('picture cache accepts only registered permitted URLs and deduplicates simultaneous screens',async()=>{
 let count=0;const cache=createPictureCache({fetcher:async()=>{count++;await new Promise(r=>setTimeout(r,20));return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/png'}})}});
 cache.register(fixture());assert.equal((await cache.get('https://127.0.0.1/private.png')).status,404);assert.equal((await cache.get('https://a.espncdn.com/i/headshots/college-football/players/full/99999.png')).status,404);
 const a=await Promise.all([cache.get(head),cache.get(head),cache.get(head)]);assert.ok(a.every(x=>x.status===200));assert.equal(count,1);await cache.get(head);assert.equal(count,1);assert.equal(cache.stats().bytes,3)
});
test('picture cache rejects unexpected content and limits memory',async()=>{
 const cache=createPictureCache({maxBytes:3,maxImage:8,fetcher:async u=>new Response(u===logo?'abcde':'html',{'headers':{'Content-Type':u===logo?'image/png':'text/html'}})});cache.register(fixture());
 assert.equal((await cache.get(head)).status,404);assert.equal((await cache.get(logo)).status,200);assert.ok(cache.stats().bytes<=3);
});
test('local server supplies a single shared release timestamp, clock and read-only picture endpoint',async()=>{
 let now=1000,fetches=0;const service=createService({port:0,fixture:fixture(),now:()=>now,imageFetch:async()=>{fetches++;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/png'}})}});
 const addr=await service.listen(),b='http://127.0.0.1:'+addr.port;
 try{const s=await (await fetch(b+'/api/snapshot')).json();assert.equal(s.issuedAt,1000);assert.equal(s.releaseAt,3500);
 const [a,c]=await Promise.all([fetch(b+'/api/picture?url='+encodeURIComponent(head)),fetch(b+'/api/picture?url='+encodeURIComponent(head))]);assert.equal(a.status,200);assert.equal(c.status,200);assert.equal(fetches,1);
 assert.equal((await fetch(b+'/api/picture?url='+encodeURIComponent('https://a.espncdn.com/private.png'))).status,404);
 assert.equal((await fetch(b+'/api/clock')).status,200);assert.equal((await (await fetch(b+'/api/clock')).json()).serverNow,1000);
 assert.equal((await fetch(b+'/api/picture',{method:'POST'})).status,405);
 const report={session:'testsession1',role:'portrait',revision:'tv-corrections-v8',eventId:'1',seq:1,visible:true,viewport:[1280,720],stage:[10,10,1200,680],headshots:[10,10],paintedAt:3500,releaseAt:3500};assert.equal((await fetch(b+'/api/receipt?data='+encodeURIComponent(JSON.stringify(report)))).status,204);assert.equal((await (await fetch(b+'/api/health')).json()).reportedReceivers[0].headshots[0],10);assert.equal((await fetch(b+'/api/receipt?data=bad')).status,400);
 now=5000;const v=service.publish({...fixture(),eventId:'2'});assert.equal(v.releaseAt,7500);assert.equal((await (await fetch(b+'/api/snapshot')).json()).releaseAt,7500);
 }finally{await service.close()}
});

test('update preflight validates only the scoped files and refuses an unrestricted address',()=>{
 const {FILES,validHost,checkSource}=require('./update-tv-corrections.cjs');
 assert.equal(validHost('192.168.4.27'),true);assert.equal(validHost('0.0.0.0'),false);assert.equal(validHost('192.168.500.1'),false);
 assert.deepEqual(FILES,['server.cjs','producer.cjs','model.cjs','portrait-art.cjs','picture-cache.cjs','receiver.js','pair.css','index.html','portrait.html','portrait-router.html','portrait-router.js']);assert.doesNotThrow(()=>checkSource(__dirname));
});
