'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {route,LEGACY,mount}=require('./portrait-router.js'),{createService}=require('./server.cjs');
test('new board and empty assignment use local shared feed, current rotation and all scenes remain legacy',()=>{
 assert.deepEqual(route({type:'board',board:'player-central'},'ccw'),{mode:'player-central',src:'/portrait?rotate=ccw&v=tv-corrections-v8'});
 assert.equal(route(null,'none').src,'/portrait?rotate=none&v=tv-corrections-v8');
 for(const value of [{type:'rotation'},{type:'board',board:'rotation'},{type:'board',board:'page2_nhl'},{type:'gta-map',map:'leonida'},{type:'wrestling'},{type:'upcoming'},{type:'live'},{type:'broncos-legends',view:'custom',legends:['example']},{type:'future-unknown'}]){
 assert.equal(route(value,'cw').src,LEGACY+'?rotate=cw');
 }
 assert.equal(route({type:'board',board:'player-central'},'https://bad').src,'/portrait?rotate=ccw&v=tv-corrections-v8');
});
test('legacy assignment changes keep the legacy receiver mounted; reconnect holds last mode; paired returns to one iframe',()=>{
 const status={hidden:false},notice={hidden:true},nodes=[];
 const doc={getElementById:k=>k==='status'?status:notice,body:{appendChild:n=>nodes.push(n)},createElement:()=>({setAttribute(){},replaceWith(n){nodes[nodes.indexOf(this)]=n}})};
 const router=mount(doc,{search:'?rotate=ccw'});
 router.disconnected();assert.equal(status.hidden,false);
 router.receive({type:'board',board:'player-central'});assert.equal(nodes.length,1);const p=nodes[0];
 router.receive({type:'board',board:'player-central',updatedAt:123});assert.equal(nodes[0],p);
 router.disconnected();assert.equal(nodes[0],p);assert.equal(notice.hidden,false);
 router.receive({type:'gta-map',map:'leonida'});assert.equal(nodes.length,1);const old=nodes[0];assert.equal(old.src,LEGACY+'?rotate=ccw');
 router.receive({type:'board',board:'rotation'});assert.equal(nodes[0],old);
 router.receive({type:'board',board:'player-central'});assert.equal(nodes.length,1);assert.notEqual(nodes[0],old);assert.equal(nodes[0].src,'/portrait?rotate=ccw&v=tv-corrections-v8');
});
test('same-origin route aliases, read-only transport and SDK file allowlist',async()=>{
 const service=createService({port:0});const addr=await service.listen(),base='http://127.0.0.1:'+addr.port;
 try{
 for(const [url,expected] of [['/rotation-preview/index.html','Live Game Center'],['/tv32-portrait-map.html','Portrait Receiver'],['/staging/tv3.html','Portrait Receiver'],['/portrait','Player Central'],['/portrait-controller.mjs','screens/third']]){
 const r=await fetch(base+url);assert.equal(r.status,200,url);assert.match(await r.text(),new RegExp(expected));
 }
 assert.equal((await fetch(base+'/existing-firebase.js')).status,404);assert.equal((await fetch(base+'/api/snapshot',{method:'POST'})).status,405);
 assert.equal((await fetch(base+'/../test-fixtures/NFL.json')).status,404);
 }finally{await service.close()}
});
test('unused service makes no upstream requests; receiver demand starts producer and idle pauses it',async()=>{
 const real={header:{id:'90000004',competitions:[{competitors:[{homeAway:'away',score:'1',team:{id:'11',name:'Away',abbreviation:'AWA'}},{homeAway:'home',score:'2',team:{id:'12',name:'Home',abbreviation:'HOM'}}],status:{displayClock:'2:00',period:1,type:{state:'in',name:'STATUS_IN_PROGRESS'}},date:'2026-12-30T20:00:00Z'}]},boxscore:{teams:[],players:[]},plays:[]};
 let now=100000,requests=0;
 const service=createService({port:0,live:true,game:'CBB:'+real.header.id,now:()=>now,fetchJson:async()=>{++requests;return real},idleMs:25,heartbeatMs:10});
 const addr=await service.listen(),base='http://127.0.0.1:'+addr.port;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
 assert.equal(requests,0);assert.equal(service.health().producerRunning,false);
 await fetch(base+'/api/snapshot');await wait(20);assert.equal(requests,1);assert.equal(service.health().producerRunning,true);
 now+=100;await wait(30);assert.equal(service.health().producerRunning,false);
 await fetch(base+'/api/snapshot');assert.equal(service.health().producerRunning,true);
 }finally{await service.close()}
});
