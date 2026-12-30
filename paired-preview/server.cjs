'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {makeProducer}=require('./producer.cjs');
const {snapshot}=require('./model.cjs');
const ROOT=path.resolve(__dirname,'..'),PUBLIC=path.join(ROOT,'landscape-preview-v1','assets');
function createService({host='127.0.0.1',port=8795,live=false,game=null,fixture=null,cacheFile=null,firebaseFile=null,fetchJson,now=Date.now,idleMs=90000,heartbeatMs=15000}={}){
 const clients=new Set(),epoch=crypto.randomUUID();let seq=0,current=null,note='Waiting for verified game',producer,producerRunning=false,lastPoll=-Infinity;
 function activate(){lastPoll=now();if(producer&&!producerRunning){producerRunning=true;producer.start()}}
 function pauseIfIdle(){if(producerRunning&&!clients.size&&now()-lastPoll>idleMs){producer.stop();producerRunning=false}}
 function asset(s){if(s.neutralSite)return '';const code=s.team?.[1]?.short;if(!/^[A-Z0-9&-]{1,12}$/i.test(code||''))return '';const relative='venues/'+s.sport+'/'+code+'.webp';return fs.existsSync(path.join(PUBLIC,relative))?'/assets/'+relative:''}
 function publish(s){const msg={...s,epoch,seq:++seq,venueArt:asset(s)};current=msg;note='';
  if(cacheFile){try{fs.mkdirSync(path.dirname(cacheFile),{recursive:true});fs.writeFileSync(cacheFile+'.tmp',JSON.stringify(msg),{mode:0o600});fs.renameSync(cacheFile+'.tmp',cacheFile)}catch{}}
  const line='event: snapshot\ndata: '+JSON.stringify(msg)+'\n\n';for(const res of clients)if(!res.write(line)){clients.delete(res);res.end()}return msg;
 }
 function health(){return {ready:!!current,epoch,seq,ageMs:current?Math.max(0,now()-current.observedAt):null,note,producerRequests:producer?.counts||{},producerRunning,receivers:clients.size}}
 if(cacheFile){try{const s=JSON.parse(fs.readFileSync(cacheFile));if(s.schema===1&&s.eventId&&s.team?.length===2){current={...s,epoch,seq:++seq};note='Cached snapshot · waiting for feed'}}catch{}}
 function json(res,obj,status=200){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(obj))}
 const safeStatic=new Set(['index.html','portrait.html','receiver.js','pair.css','portrait-router.html','portrait-router.js','portrait-controller.mjs']);
 const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml'};
 const server=http.createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
  let pathname;
  try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400);res.end();return}
  if(pathname==='/api/snapshot'){activate();return json(res,current||{waiting:true,note,epoch,seq},current?200:503)}
  if(pathname==='/api/health')return json(res,health());
  if(pathname==='/api/stream'){
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();res.write('retry: 2500\n\n');
   clients.add(res);activate();if(current)res.write('event: snapshot\ndata: '+JSON.stringify(current)+'\n\n');req.on('close',()=>clients.delete(res));return;
  }
  let file;if(pathname==='/'||pathname==='/landscape'||pathname==='/rotation-preview/'||pathname==='/rotation-preview/index.html')file=path.join(__dirname,'index.html');else if(pathname==='/tv32-portrait-map.html'||pathname==='/staging/tv3.html')file=path.join(__dirname,'portrait-router.html');else if(pathname==='/existing-firebase.js'&&firebaseFile)file=path.resolve(firebaseFile);else if(pathname==='/portrait')file=path.join(__dirname,'portrait.html');else if(safeStatic.has(pathname.slice(1)))file=path.join(__dirname,pathname.slice(1));else if(pathname.startsWith('/assets/')){
   const rel=pathname.slice(8);if(!/^(venues|branding|network_logos|league-logos)\/[A-Za-z0-9_&.\/-]+$/.test(rel)||rel.split('/').includes('..')){res.writeHead(404);res.end();return}file=path.resolve(PUBLIC,rel);if(!file.startsWith(PUBLIC+path.sep)){res.writeHead(404);res.end();return;}
  }
  if(!file||!fs.existsSync(file)||!fs.statSync(file).isFile()||!mime[path.extname(file)]){res.writeHead(404);res.end('Not found');return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':pathname.startsWith('/assets/')?'public,max-age=86400':'no-cache','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
 });
 const heart=setInterval(()=>{for(const c of clients){if(!c.write(': keepalive\n\n')){clients.delete(c);c.end()}}pauseIfIdle()},heartbeatMs);heart.unref();
 if(fixture){const obj=typeof fixture==='string'?JSON.parse(fs.readFileSync(fixture)):fixture;publish(obj.schema===1?obj:snapshot(obj));}
 if(live){producer=makeProducer({fetchJson,now,game,initialSnapshot:current,onSnapshot:publish,onStatus:s=>note=s});}
 async function listen(){await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,resolve)});return server.address()}
 async function close(){producer?.stop();clearInterval(heart);for(const r of clients)r.end();clients.clear();return new Promise(r=>server.close(r))}
 return {server,listen,close,publish,health,get current(){return current}};
}
if(require.main===module){const args=process.argv.slice(2),value=k=>args[args.indexOf(k)+1];const has=k=>args.includes(k);if(!has('--live')&&!has('--fixture')){console.error('Use --fixture <file> or explicitly --live. No network by default.');process.exit(2)}const host=has('--host')?value('--host'):'127.0.0.1';if(host!=='127.0.0.1'&&host!=='localhost'&&!/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host))throw Error('Only loopback or explicitly selected private LAN host');
 const service=createService({host,port:has('--port')?Number(value('--port')):8795,live:has('--live'),game:has('--game')?value('--game'):null,fixture:has('--fixture')?value('--fixture'):null,cacheFile:has('--cache')?value('--cache'):null,firebaseFile:has('--firebase-module')?value('--firebase-module'):null});service.listen().then(a=>console.log('Review-only paired receiver at http://'+a.address+':'+a.port)).catch(e=>{console.error(e.message);process.exit(1)});for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>service.close().then(()=>process.exit(0)));}
module.exports={createService};
