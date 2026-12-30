'use strict';
// Temporary LAN-only, one-use transfer. No router or other service changes.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {NHL,sportSet}=require('./portrait-art.cjs');
const expected=new Set([...NHL].map(c=>'NHL-'+c+'.webp').concat([...sportSet].map(s=>s+'-generic.webp')));
function unpack(buf){
 if(buf.length>8*1024*1024)throw Error('Pack too large');let i=0;const files=new Map();
 while(i+30<=buf.length&&buf.readUInt32LE(i)===0x04034b50){
  const flags=buf.readUInt16LE(i+6),method=buf.readUInt16LE(i+8),n=buf.readUInt32LE(i+18),z=buf.readUInt32LE(i+22),nameLen=buf.readUInt16LE(i+26),extra=buf.readUInt16LE(i+28),start=i+30+nameLen+extra;
  if(flags&9||method!==0||n!==z||n>2*1024*1024||start+n>buf.length)throw Error('Invalid pack entry');
  const name=buf.subarray(i+30,i+30+nameLen).toString('utf8'),data=buf.subarray(start,start+n);
  if(name!=='manifest.json'){
   if(!expected.has(name)||files.has(name)||data.length<20||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP'||data.readUInt32LE(4)!==data.length-8)throw Error('Unexpected artwork entry');
   files.set(name,data);
  }
  i=start+n;
 }
 if(files.size!==expected.size||i+4>buf.length||buf.readUInt32LE(i)!==0x02014b50)throw Error('Incomplete artwork pack');return files;
}
function install(root,files){const assets=path.join(root,'landscape-preview-v1','assets');if(!fs.existsSync(path.join(root,'paired-preview','server.cjs'))||!fs.statSync(assets).isDirectory())throw Error('Existing Player Central installation not found');const dest=path.join(assets,'player-central-art'),stage=fs.mkdtempSync(path.join(assets,'.import-portrait-')),bak=dest+'.backup-'+Date.now();let moved=false;try{for(const [name,data]of files)fs.writeFileSync(path.join(stage,name),data,{mode:0o600});if(fs.existsSync(dest)){fs.renameSync(dest,bak);moved=true}fs.renameSync(stage,dest)}catch(e){if(moved&&!fs.existsSync(dest))fs.renameSync(bak,dest);fs.rmSync(stage,{recursive:true,force:true});throw e}}
function start(host,root,{port=0,token=crypto.randomBytes(18).toString('hex')}={}){
 if(!/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)||require('node:net').isIP(host)!==4)throw Error('Private LAN host required');
 if(!/^[a-f0-9]{36}$/.test(token)||!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid local transfer parameters');const route='/upload/'+token;let busy=false,done=false;
 const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Player Central artwork import</title><style>body{background:#111;color:#fff;font:18px system-ui;padding:24px}button,input{font-size:18px;margin:18px 0}button{padding:12px}</style><h1>Player Central</h1><p>Choose the private home venue artwork ZIP. All other boards stay unchanged.</p><input type="file" id="f" accept=".zip,application/zip"><button id="b">Install artwork</button><p id="msg"></p><script>b.onclick=async()=>{if(!f.files[0])return;b.disabled=true;msg.textContent="Installing…";try{let r=await fetch(location.pathname,{method:"POST",body:f.files[0]});msg.textContent=await r.text();if(!r.ok)b.disabled=false}catch(e){msg.textContent="Transfer failed. Try again.";b.disabled=false}}</script>';
 const server=http.createServer((req,res)=>{if(req.url!==route||done){res.writeHead(404);return res.end()}if(req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'});return res.end(html)}if(req.method!=='POST'||busy){res.writeHead(405);return res.end()}busy=true;let parts=[],size=0;req.on('data',c=>{size+=c.length;if(size>8*1024*1024){res.writeHead(413);res.end('Pack too large');req.destroy();busy=false}else parts.push(c)});req.on('error',()=>{busy=false});req.on('end',()=>{try{const files=unpack(Buffer.concat(parts));install(root,files);done=true;res.writeHead(200,{'Content-Type':'text/plain'});res.end('Installed '+files.size+' private backgrounds. Both existing screens stay connected.');console.log('INSTALLED '+files.size+' PRIVATE ARTWORK FILES');setTimeout(()=>server.close(),1000).unref()}catch(e){busy=false;res.writeHead(400,{'Content-Type':'text/plain'});res.end(e.message)}})});
 server.listen(port,host,()=>console.log('Open this address on your iPhone: http://'+host+':'+server.address().port+route));const timer=setTimeout(()=>server.close(),20*60*1000);timer.unref();return server;
}
if(require.main===module)start(process.argv[2],path.join(process.env.HOME,'.man-cave','player-central'),{port:Number(process.argv[3]||0),token:process.argv[4]||crypto.randomBytes(18).toString('hex')});
module.exports={unpack,install};
