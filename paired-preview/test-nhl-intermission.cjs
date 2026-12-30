'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{snapshot}=require('./model.cjs');
const fixture=()=>JSON.parse(JSON.stringify(require('./fixtures/nhl-intermission.json')));
test('actual Washington-Islanders intermission with missing Washington on-ice data still shows both teams',()=>{
 const j=fixture(),w=j.header.competitions[0].competitors.find(c=>c.team.abbreviation==='WSH').team.id;
 j.onIce=j.onIce.filter(t=>String(t.teamId)!==String(w));
 const s=snapshot({sport:'NHL',summary:j});
 assert.equal(s.breakState,true);
 for(const [i,v] of s.views.entries()){
  assert.equal(v.cards.length,6);assert.equal(v.gameLeaders,true);assert.equal(v.verified,false);assert.equal(v.emptyNet,false);assert.equal(v.label,'GAME LEADERS · INTERMISSION');
  const ids=new Set(j.boxscore.players.find(t=>String(t.team.id)===s.team[i].id).statistics.flatMap(g=>g.athletes.map(p=>String(p.athlete.id))));
  assert.ok(v.cards.every(p=>ids.has(p.id)));assert.equal(new Set(v.cards.map(p=>p.id)).size,6);assert.ok(v.cards.some(p=>p.position==='G'));
 }
});
test('live return uses verified lineup, missing side explicitly uses game leaders',()=>{
 const j=fixture(),c=j.header.competitions[0];c.status={period:2,displayClock:'19:55',type:{name:'STATUS_IN_PROGRESS',state:'in',completed:false}};
 const s=snapshot({sport:'NHL',summary:j});assert.ok(s.views.every(v=>v.verified&&!v.gameLeaders));
 j.onIce=[];const fallback=snapshot({sport:'NHL',summary:j});assert.ok(fallback.views.every(v=>!v.verified&&v.gameLeaders&&v.cards.length===6&&v.label.includes('UNAVAILABLE')));
});
