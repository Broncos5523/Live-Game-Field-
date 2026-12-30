'use strict';
// One-time installer for the *new* dedicated Termux runit service.
// No existing service, controller, Firebase rule, or TV assignment is changed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {spawnSync}=require('node:child_process');
const SERVICE='man-cave-player-central';
const REQUIRED=['paired-preview/server.cjs','paired-preview/picture-cache.cjs','paired-preview/producer.cjs','paired-preview/model.cjs','paired-preview/football-selector.cjs','paired-preview/football-personnel-nfl-engine.js','paired-preview/football-personnel.js','paired-preview/index.html','paired-preview/portrait.html','paired-preview/receiver.js','paired-preview/pair.css','paired-preview/portrait-router.html','paired-preview/portrait-router.js','paired-preview/portrait-controller.mjs','rotation/approved-policy.js','rotation/engine.js'];
const quote=v=>"'"+String(v).replace(/'/g,"'\\''")+"'";
function privateHost(value){return /^192\.168\.\d{1,3}\.\d{1,3}$/.test(value||'')&&net.isIP(value)===4}
function runScript({root,host,node=process.execPath,port=8795}){
 if(!privateHost(host))throw Error('Explicit local 192.168.x.x address required');
 return '#!/bin/sh\nexec '+quote(node)+' '+quote(path.join(root,'paired-preview/server.cjs'))+' --live --host '+quote(host)+' --port '+String(port)+' --cache '+quote(path.join(root,'state/snapshot.json'))+' --firebase-module '+quote(path.join(root,'existing-firebase.js'))+'\n';
}
function validateSource(source,firebase){
 for(const name of REQUIRED){const p=path.join(source,name);if(!fs.existsSync(p)||!fs.statSync(p).isFile())throw Error('Missing release file: '+name)}
 const v=fs.readFileSync(firebase,'utf8');
 if(!v.includes('man-cave-left-right-default-rtdb.firebaseio.com')||!v.includes('signInAnonymously')||!v.includes('onValue'))throw Error('Firebase module does not match the established controller');
}
function exec(cmd,args){const r=spawnSync(cmd,args,{stdio:'inherit',timeout:30000});if(r.error||r.status!==0)throw Error(cmd+' '+args[0]+' failed');}
function directory(p){if(!fs.existsSync(p)||!fs.statSync(p).isDirectory())throw Error('Missing existing directory: '+p)}
async function freePort(host,port){
 const server=net.createServer();await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,resolve)});await new Promise(r=>server.close(r))
}
async function waitHealth(host,port){
 for(let i=0;i<30;i++){try{const r=await fetch('http://'+host+':'+port+'/api/health',{signal:AbortSignal.timeout(2000)});const h=await r.json();if(r.ok&&h.epoch&&h.producerRunning===false)return h}catch{}await new Promise(r=>setTimeout(r,1000))}
 throw Error('New paired service did not pass idle health check')
}
async function main(args){
 const get=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:null};
 const source=path.resolve(get('--source')||path.join(__dirname,'..')),firebase=get('--firebase-module'),host=get('--host');
 if(!firebase||!privateHost(host))throw Error('Required: --firebase-module <existing public client file> --host <private IPv4>');
 validateSource(source,firebase);
 const tests=['test.cjs','test-routing.cjs','test-install.cjs'].map(n=>path.join(source,'paired-preview',n));
 exec(process.execPath,['--test',...tests]);
 if(args.includes('--check')){console.log('Source and portable checks passed; no installation or TV changes.');return}
 if(!process.env.PREFIX||!process.env.HOME)throw Error('Existing Termux environment required');
 const sv=path.join(process.env.PREFIX,'bin','sv'),svdir=path.join(process.env.PREFIX,'var','service');
 directory(svdir);fs.accessSync(sv,fs.constants.X_OK);
 const parent=path.join(process.env.HOME,'.man-cave'),root=path.join(parent,'player-central'),link=path.join(svdir,SERVICE),svc=path.join(root,'service');
 if(fs.existsSync(root)||fs.existsSync(link)||(()=>{try{fs.lstatSync(link);return true}catch{return false}})())throw Error('Dedicated paired service already exists; installer refuses to overwrite it');
 await freePort(host,8795);
 fs.mkdirSync(parent,{recursive:true,mode:0o700});
 fs.mkdirSync(root,{mode:0o700});
 let linked=false;
 try{
  for(const name of REQUIRED){const dest=path.join(root,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(source,name),dest)}
  const assets=path.join(source,'landscape-preview-v1/assets');for(const name of ['venues','branding','network_logos','league-logos']){const from=path.join(assets,name),dest=path.join(root,'landscape-preview-v1/assets',name);if(fs.existsSync(from)){fs.mkdirSync(path.dirname(dest),{recursive:true});fs.cpSync(from,dest,{recursive:true,verbatimSymlinks:false})}}
  fs.copyFileSync(firebase,path.join(root,'existing-firebase.js'));fs.mkdirSync(path.join(root,'state'),{mode:0o700});
  fs.mkdirSync(svc,{mode:0o700});fs.writeFileSync(path.join(svc,'run'),runScript({root,host}),{mode:0o700});fs.writeFileSync(path.join(svc,'down'),'');
  fs.symlinkSync(svc,link,'dir');linked=true;
  // Existing runsvdir discovers the new service. No other service is restarted.
  for(let n=0;n<15&&!fs.existsSync(path.join(svc,'supervise','ok'));n++)await new Promise(r=>setTimeout(r,1000));
  exec(sv,['up',link]);await waitHealth(host,8795);fs.unlinkSync(path.join(svc,'down'));
  console.log('PLAYER CENTRAL SERVICE INSTALLED (idle; no TV/controller changes)\nLandscape: http://'+host+':8795/rotation-preview/index.html\nPortrait: http://'+host+':8795/tv32-portrait-map.html?rotate=ccw');
 }catch(e){
  if(linked){try{spawnSync(sv,['down',link],{timeout:15000,stdio:'inherit'})}catch{}try{fs.unlinkSync(link)}catch{}}
  // Keep the isolated failed installation for diagnosis without altering any
  // existing gateway, services, or TV mappings.
  console.error('Paired service installation stopped; previous services untouched. '+e.message);process.exitCode=1;
 }
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={runScript,privateHost,validateSource,REQUIRED};
