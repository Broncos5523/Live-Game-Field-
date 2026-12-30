'use strict';
// Updates only the already-installed paired board service. Never touches
// Harmony, upper gateway, Firebase, device mappings, or the existing board URLs.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const FILES=['server.cjs','producer.cjs','model.cjs','portrait-art.cjs','picture-cache.cjs','receiver.js','pair.css','index.html','portrait.html','portrait-router.html','portrait-router.js'];
const REV='tv-corrections-v8';
const getArg=(args,k)=>{const i=args.indexOf(k);return i>=0?args[i+1]:null};
function validHost(h){return /^192\.168\.(?:\d{1,3})\.(?:\d{1,3})$/.test(h||'')&&require('node:net').isIP(h)===4}
function checkSource(source){for(const f of FILES){const p=path.join(source,f);if(!fs.statSync(p).isFile())throw Error('Missing update file: '+f);if(/\.(cjs|js)$/.test(f)){const r=spawnSync(process.execPath,['--check',p],{stdio:'inherit'});if(r.status!==0)throw Error('Syntax check failed: '+f)}}if(!fs.readFileSync(path.join(source,'server.cjs'),'utf8').includes(REV))throw Error('Wrong update revision')}
function run(sv,args){const r=spawnSync(sv,args,{stdio:'inherit',timeout:30000});if(r.error||r.status!==0)throw Error('Paired service '+args[0]+' failed');}
async function health(host,revision){
 for(let i=0;i<20;i++){try{const r=await fetch('http://'+host+':8795/api/health',{signal:AbortSignal.timeout(2000)});const j=await r.json();if(r.ok&&j.epoch&&(!revision||j.revision===revision))return j}catch{}await new Promise(r=>setTimeout(r,1000))}
 throw Error('Paired service health verification failed')
}
async function main(args){
 const source=path.resolve(getArg(args,'--source')||__dirname),host=getArg(args,'--host');
 if(!validHost(host))throw Error('Require the existing private LAN host');
 checkSource(source);
 if(args.includes('--check')){console.log('Update files validated; no service changes');return}
 if(!process.env.HOME||!process.env.PREFIX)throw Error('Termux environment missing');
 const root=path.join(process.env.HOME,'.man-cave/player-central'),svc=path.join(root,'service'),dest=path.join(root,'paired-preview'),link=path.join(process.env.PREFIX,'var/service/man-cave-player-central'),sv=path.join(process.env.PREFIX,'bin/sv');
 if(fs.realpathSync(link)!==fs.realpathSync(svc)||!fs.readFileSync(path.join(svc,'run'),'utf8').includes(path.join(dest,'server.cjs'))||!fs.existsSync(path.join(dest,'producer.cjs')))throw Error('Existing paired service identity not confirmed; no changes');
 await health(host);
 const backup=path.join(root,'backup-tv-corrections-'+Date.now());fs.mkdirSync(backup,{mode:0o700});const existed=new Set();
 for(const f of FILES){const p=path.join(dest,f);if(fs.existsSync(p)){fs.copyFileSync(p,path.join(backup,f));existed.add(f)}}
 let stopped=false;
 try{
  stopped=true;run(sv,['down',link]);
  for(const f of FILES)fs.copyFileSync(path.join(source,f),path.join(dest,f));
  // A normal start retains the existing runit supervisor and cache.
  run(sv,['up',link]);await health(host,REV);
  console.log('PAIRED TV CORRECTIONS INSTALLED · '+REV+' · both existing receiver addresses unchanged');
 }catch(e){
  if(stopped){
   try{run(sv,['down',link])}catch{}
   for(const f of FILES){const p=path.join(dest,f);if(existed.has(f))fs.copyFileSync(path.join(backup,f),p);else if(fs.existsSync(p))fs.unlinkSync(p)}
   try{run(sv,['up',link]);await health(host);console.error('Previous paired service restored.')}catch(err){console.error('Paired service rollback needs attention: '+err.message)}
  }
  throw e
 }
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={FILES,validHost,checkSource};
