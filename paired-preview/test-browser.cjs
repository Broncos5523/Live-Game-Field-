'use strict';
// Run with CASE_DIR and PAIR_IMAGE_CACHE for actual-source browser test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createService}=require('./server.cjs'),{snapshot}=require('./model.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fixtures=process.env.PAIR_FIXTURES||path.join(__dirname,'../test-fixtures');
const map=JSON.parse(fs.readFileSync(process.env.PAIR_IMAGE_CACHE||'/tmp/pair-imgcache/map.json'));
const src=p=>snapshot({sport:'CBB',summary:JSON.parse(fs.readFileSync(path.join(fixtures,p+'.json'))),observedAt:Date.now()});
(async()=>{
 const c=(await import(require.resolve('@sparticuz/chromium',{paths:[process.env.CHROMIUM_MODULE_DIR||__dirname]}))).default;
 const browser=await chromium.launch({executablePath:await c.executablePath(),args:c.args});
 const service=createService({port:0,fixture:src('pre'),imageFetch:async url=>{if(!map[url])throw Error('Missing cached asset');return new Response(fs.readFileSync(map[url]),{headers:{'Content-Type':'image/png'}})}});const addr=await service.listen(),base='http://127.0.0.1:'+addr.port;
 try{
  const contexts=await Promise.all([browser.newContext({viewport:{width:1600,height:900}}),browser.newContext({viewport:{width:900,height:1600}})]);
  let unexpected=0;const pages=[];
  for(const [i,ctx]of contexts.entries()){
    await ctx.route('https://**/*',async route=>{const url=route.request().url();if(map[url])return route.fulfill({path:map[url],contentType:'image/png'});unexpected++;return route.abort()});
    const p=await ctx.newPage();pages.push(p);
  }
  const errors=[];pages.forEach(p=>p.on('pageerror',e=>errors.push(e.message)));
  await Promise.all(pages.map((p,i)=>p.goto(base+(i?'/portrait':'/landscape'),{waitUntil:'domcontentloaded'})));
  async function check(phase,eventId,seq){
   for(const p of pages){await p.waitForFunction(({phase,eventId,seq})=>{const d=document.querySelector('#stage').dataset;return d.phase===phase&&d.eventId===eventId&&d.seq===String(seq)},{phase,eventId,seq});await p.evaluate(()=>Promise.all([...document.images].map(x=>x.decode().catch(()=>null))))}
   assert.deepEqual(pages.map(p=>p.url()),[base+'/landscape',base+'/portrait']);
   const check=await Promise.all(pages.map(p=>p.evaluate(()=>({role:document.body.dataset.role,images:[...document.images].length,loaded:[...document.images].filter(i=>i.naturalWidth>0).length,overflow:[...document.querySelectorAll('.tile,.chart')].filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2).map(e=>({class:e.className,w:e.clientWidth,sw:e.scrollWidth,h:e.clientHeight,sh:e.scrollHeight,text:e.textContent.slice(0,80)}))}))));
   console.log(phase,eventId,seq,JSON.stringify(check));assert.ok(check.every(x=>x.overflow.length===0),JSON.stringify(check));
   assert.ok(check.every(x=>x.loaded===x.images),JSON.stringify(check));
  }
  await check('pregame','401921891',service.current.seq);
  const live=service.publish(src('live'));await check('live','401918097',live.seq);
  assert.equal(await pages[1].locator('.tile').count(),10);const node=await pages[1].locator('.tile .portrait-picture').first().elementHandle();
  const next=service.publish(src('live'));await check('live','401918097',next.seq);assert.equal(await node.evaluate(el=>el.isConnected),true);
  await pages[1].reload({waitUntil:'domcontentloaded'});await check('live','401918097',next.seq);
  const final=service.publish(src('post'));await check('postgame','401925736',final.seq);
  assert.equal(errors.length,0,errors.join('\n'));assert.equal(unexpected,0,'unexpected off-origin requests '+unexpected);assert.equal(service.health().receivers,2);
  if(process.env.PAIR_SCREENSHOT){await pages[0].screenshot({path:process.env.PAIR_SCREENSHOT+'-landscape.png'});await pages[1].screenshot({path:process.env.PAIR_SCREENSHOT+'-portrait.png'})}
  console.log('PASS: two independent browser contexts, three verified game states, stable headshot, portrait reload, zero off-origin data calls');
 }finally{await browser.close();await service.close()}
})().catch(e=>{console.error(e);process.exit(1)});
