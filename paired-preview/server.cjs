'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {makeProducer}=require('./producer.cjs');
const {snapshot}=require('./model.cjs');
const {createPictureCache}=require('./picture-cache.cjs');
const {portraitArt}=require('./portrait-art.cjs');
const REVISION='tv-corrections-v8';
const ROOT=path.resolve(__dirname,'..'),PUBLIC=path.join(ROOT,'landscape-preview-v1','assets');
function createService({host='127.0.0.1',port=8795,live=false,game=null,fixture=null,cacheFile=null,firebaseFile=null,fetchJson,imageFetch,now=Date.now,idleMs=90000,heartbeatMs=15000,releaseLeadMs=2500}={}){
 const pictures=createPictureCache({fetcher:imageFetch||globalThis.fetch,now});
 const receipts=new Map();
 const clients=new Map(),epoch=crypto.randomUUID();let seq=0,current=null,note='Waiting for verified game',producer,producerRunning=false,lastPoll=-Infinity;
 function activate(){lastPoll=now();if(producer&&!producerRunning){producerRunning=true;producer.start()}}
 function pauseIfIdle(){if(producerRunning&&!clients.size&&now()-lastPoll>idleMs){producer.stop();producerRunning=false}}
 function asset(s){if(s.neutralSite)return '';const code=s.team?.[1]?.short;if(!/^[A-Z0-9&-]{1,12}$/i.test(code||''))return '';const relative='venues/'+s.sport+'/'+code+'.webp';return fs.existsSync(path.join(PUBLIC,relative))?'/assets/'+relative:''}
 function send(res,client,line){if(res.destroyed||res.writableEnded){clients.delete(res);return;}if(client.blocked){client.pending=line;return;}client.blocked=!res.write(line);}
 function publish(s){const issuedAt=now();const msg={...s,revision:REVISION,epoch,seq:++seq,issuedAt,releaseAt:issuedAt+releaseLeadMs,venueArt:asset(s),portraitArt:portraitArt(s,PUBLIC)};current=msg;pictures.register(msg);note='';
  if(cacheFile){try{fs.mkdirSync(path.dirname(cacheFile),{recursive:true});fs.writeFileSync(cacheFile+'.tmp',JSON.stringify(msg),{mode:0o600});fs.renameSync(cacheFile+'.tmp',cacheFile)}catch{}}
  const line='event: snapshot\ndata: '+JSON.stringify(msg)+'\n\n';for(const [res,client] of clients)send(res,client,line);return msg;
 }
 function recordReceipt(raw){
  if(!raw||raw.length>1800)return false;let r;try{r=JSON.parse(raw)}catch{return false}
  const array=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=20000);
  if(!/^[a-z0-9]{8,40}$/i.test(r.session||'')||!['portrait','landscape'].includes(r.role)||r.revision!==REVISION||!/^\d{1,20}$/.test(r.eventId||'')||!Number.isSafeInteger(r.seq)||r.seq<1||typeof r.visible!=='boolean'||!array(r.viewport,2)||!array(r.stage,4)||!array(r.headshots,2))return false;
  receipts.delete(r.session);receipts.set(r.session,{role:r.role,revision:r.revision,eventId:r.eventId,seq:r.seq,visible:r.visible,viewport:r.viewport,stage:r.stage,headshots:r.headshots,imageStates:Array.isArray(r.imageStates)&&r.imageStates.length===3&&r.imageStates.every(x=>Number.isInteger(x)&&x>=0)?r.imageStates:null,paintedAt:Number.isFinite(r.paintedAt)?r.paintedAt:null,releaseAt:Number.isFinite(r.releaseAt)?r.releaseAt:null,seenAt:now()});while(receipts.size>12)receipts.delete(receipts.keys().next().value);return true
 }
 function health(){for(const [key,r] of receipts)if(now()-r.seenAt>90000)receipts.delete(key);return {revision:REVISION,ready:!!current,epoch,seq,ageMs:current?Math.max(0,now()-current.observedAt):null,note,producerRequests:producer?.counts||{},producerRunning,receivers:clients.size,receiverRoles:[...clients.values()].map(c=>c.role),receiverVersions:[...clients.values()].map(c=>({role:c.role,revision:c.revision})),reportedReceivers:[...receipts.values()],eventId:current?.eventId||null,sport:current?.sport||null,phase:current?.phase||null,releaseAt:current?.releaseAt||null,pictureCache:pictures.stats()}}
 if(cacheFile){try{const s=JSON.parse(fs.readFileSync(cacheFile));if(s.schema===1&&s.eventId&&s.team?.length===2){current={...s,revision:REVISION,epoch,seq:++seq,portraitArt:portraitArt(s,PUBLIC)};pictures.register(current);note='Cached snapshot · waiting for feed'}}catch{}}
 function json(res,obj,status=200){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(obj))}
 const safeStatic=new Set(['index.html','portrait.html','receiver.js','pair.css','portrait-router.html','portrait-router.js','portrait-controller.mjs']);
 const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml'};
 const server=http.createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
  let pathname;
  try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400);res.end();return}
  if(pathname==='/api/snapshot'){activate();return json(res,current||{waiting:true,note,epoch,seq},current?200:503)}
  if(pathname==='/api/health')return json(res,health());
  if(pathname==='/api/clock')return json(res,{serverNow:now()});
  if(pathname==='/api/receipt'){const raw=new URL(req.url,'http://localhost').searchParams.get('data');res.writeHead(recordReceipt(raw)?204:400,{'Cache-Control':'no-store'});res.end();return}
  if(pathname==='/api/picture'){const url=new URL(req.url,'http://localhost').searchParams.get('url');pictures.get(url).then(item=>{if(item.status!==200){res.writeHead(item.status,{'Cache-Control':'no-store'});res.end();return}res.writeHead(200,{'Content-Type':item.type,'Content-Length':item.data.length,'Cache-Control':'private,max-age=3600','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:item.data)}).catch(()=>{if(!res.headersSent)res.writeHead(502);res.end()});return}
  if(pathname==='/api/stream'){
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();res.write('retry: 2500\n\n');
   const role=new URL(req.url,'http://localhost').searchParams.get('role');const rev=new URL(req.url,'http://localhost').searchParams.get('rev');const client={role:['portrait','landscape'].includes(role)?role:'unknown',revision:/^tv-corrections-v\d+$/.test(rev||'')?rev:'legacy',blocked:false,pending:null};clients.set(res,client);res.on('drain',()=>{client.blocked=false;const pending=client.pending;client.pending=null;if(pending)send(res,client,pending)});res.on('close',()=>clients.delete(res));activate();if(current)send(res,client,'event: snapshot\ndata: '+JSON.stringify(current)+'\n\n');return;
  }
  let file;if(pathname==='/'||pathname==='/landscape'||pathname==='/rotation-preview/'||pathname==='/rotation-preview/index.html')file=path.join(__dirname,'index.html');else if(pathname==='/tv32-portrait-map.html'||pathname==='/staging/tv3.html')file=path.join(__dirname,'portrait-router.html');else if(pathname==='/existing-firebase.js'&&firebaseFile)file=path.resolve(firebaseFile);else if(pathname==='/portrait')file=path.join(__dirname,'portrait.html');else if(safeStatic.has(pathname.slice(1)))file=path.join(__dirname,pathname.slice(1));else if(pathname.startsWith('/assets/')){
   const rel=pathname.slice(8);if(!/^(venues|branding|network_logos|league-logos|player-central-art)\/[A-Za-z0-9_&.\/-]+$/.test(rel)||rel.split('/').includes('..')){res.writeHead(404);res.end();return}file=path.resolve(PUBLIC,rel);if(!file.startsWith(PUBLIC+path.sep)){res.writeHead(404);res.end();return;}
  }
  if(!file||!fs.existsSync(file)||!fs.statSync(file).isFile()||!mime[path.extname(file)]){res.writeHead(404);res.end('Not found');return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':pathname.startsWith('/assets/')?'public,max-age=86400':'no-store','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
 });
 const heart=setInterval(()=>{for(const [res,client] of clients){if(!client.blocked)send(res,client,': keepalive\n\n')}pauseIfIdle()},heartbeatMs);heart.unref();
 if(fixture){const obj=typeof fixture==='string'?JSON.parse(fs.readFileSync(fixture)):fixture;publish(obj.schema===1?obj:snapshot(obj));}
 if(live){producer=makeProducer({fetchJson,now,game,initialSnapshot:current,onSnapshot:publish,onStatus:s=>note=s});}
 async function listen(){await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,resolve)});return server.address()}
 async function close(){producer?.stop();clearInterval(heart);for(const r of clients.keys())r.end();clients.clear();return new Promise(r=>server.close(r))}
 return {server,listen,close,publish,health,get current(){return current}};
}
if(require.main===module){const args=process.argv.slice(2),value=k=>args[args.indexOf(k)+1];const has=k=>args.includes(k);if(!has('--live')&&!has('--fixture')){console.error('Use --fixture <file> or explicitly --live. No network by default.');process.exit(2)}const host=has('--host')?value('--host'):'127.0.0.1';if(host!=='127.0.0.1'&&host!=='localhost'&&!/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host))throw Error('Only loopback or explicitly selected private LAN host');
 const service=createService({host,port:has('--port')?Number(value('--port')):8795,live:has('--live'),game:has('--game')?value('--game'):null,fixture:has('--fixture')?value('--fixture'):null,cacheFile:has('--cache')?value('--cache'):null,firebaseFile:has('--firebase-module')?value('--firebase-module'):null});service.listen().then(a=>console.log('Review-only paired receiver at http://'+a.address+':'+a.port)).catch(e=>{console.error(e.message);process.exit(1)});for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>service.close().then(()=>process.exit(0)));}
module.exports={createService};
