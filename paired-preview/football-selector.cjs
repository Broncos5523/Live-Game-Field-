'use strict';
// Exact approved NFL six-slot selection core, isolated by event/team.
// Source copied byte-for-byte from left-right-, then only its function
// declarations are evaluated. Network/DOM update entry point is not invoked.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'football-personnel-nfl-engine.js'),'utf8');
const end=source.indexOf('  const unsubscribe=realtimeFeed?.subscribe');
if(end<0)throw Error('Football wing source changed: inspect before updating adapter');
const pure=source.slice(0,end)+'\n  globalThis.__select={candidatePool,selectSlots};\n})();';
const compiled=new vm.Script(pure,{filename:'approved-football-wing-selection.js'});
const cache=new Map();
function nflContext(eventId,teamId){const key=eventId+':'+teamId;if(cache.has(key))return cache.get(key);const ctx=vm.createContext({sport:'nfl',team:teamId,p:{get:()=>eventId},app:{querySelectorAll:()=>[],querySelector:()=>({})},window:{},localStorage:{getItem:()=>null,setItem:()=>{}},fetch:()=>{throw Error('Network forbidden in pure selector')},setInterval:()=>{throw Error('Unexpected timer')},setTimeout:()=>{throw Error('Unexpected timer')},console});compiled.runInContext(ctx,{timeout:500});const api=ctx.__select;if(!api)throw Error('NFL selector not available');cache.set(key,api);while(cache.size>64)cache.delete(cache.keys().next().value);return api;}
const college={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'football-personnel.js'),'utf8'),college,{timeout:500});
function selectFootball({sport,summary,teamId,pool,mode,roster}){
 const side=(summary.boxscore?.players||[]).find(t=>String(t.team?.id)===teamId);if(!side||!['offense','defense'].includes(mode))return {players:[],label:'PERSONNEL UNAVAILABLE',mode,verified:false};
 const byId=new Map(pool.map(p=>[p.id,p]));let ids;
 if(sport==='NFL'){
  const api=nflContext(String(summary.header.id),teamId);
  const candidates=api.candidatePool(null,roster,null,side,teamId,true,summary.header.competitions?.[0]?.date);
  // Do not turn roster-only fallback into a claimed game contributor.
  const qualified=candidates.filter(c=>byId.has(c.id));
  ids=api.selectSlots(qualified,summary,teamId,'in')[mode];
 }else{
  const fn=mode==='offense'?college.window.ManCaveFootballPersonnel.selectOffense:college.window.ManCaveFootballPersonnel.selectDefense;
  ids=fn(side,roster).filter(x=>x.verified).map(x=>x.id).slice(0,6);
 }
 const players=[...new Set(ids.filter(Boolean))].map(id=>byId.get(String(id))).filter(Boolean);
 return {players,mode,label:mode.toUpperCase()+' · GAME CONTRIBUTORS',verified:false,slots:6};
}
module.exports={selectFootball};
