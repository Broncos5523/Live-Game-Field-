'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runScript,privateHost,validateSource,REQUIRED}=require('./install-local.cjs');
test('installer binds only private LAN and dedicated port, with safely quoted paths',()=>{
 assert.equal(privateHost('192.168.4.27'),true);for(const h of ['0.0.0.0','127.0.0.1','192.168.999.1','192.168.4.27;echo'])assert.equal(privateHost(h),false);
 assert.throws(()=>runScript({root:'/tmp/test',host:'0.0.0.0'}),/private|local/i);
 const s=runScript({root:"/tmp/Jason's space",host:'192.168.4.27',node:'/usr/bin/node'});assert.match(s,/--port 8795/);assert.match(s,/--firebase-module/);assert.ok(s.includes("'\\''"));assert.ok(!s.includes('8787')&&!s.includes('8794')&&!s.includes('harmony'));
});
test('installer validates complete source and original client module before any changes',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pair-install-'));
 try{const f=path.join(dir,'firebase.js');fs.writeFileSync(f,'bad');assert.throws(()=>validateSource(dir,f),/Missing release file/);for(const name of REQUIRED){const p=path.join(dir,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'stub')};assert.throws(()=>validateSource(dir,f),/does not match/);fs.writeFileSync(f,'man-cave-left-right-default-rtdb.firebaseio.com signInAnonymously onValue');assert.doesNotThrow(()=>validateSource(dir,f));}finally{fs.rmSync(dir,{recursive:true,force:true})}
});
