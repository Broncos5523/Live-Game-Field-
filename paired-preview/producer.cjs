'use strict';
const {CONFIG,snapshot}=require('./model.cjs');
const {selectFootball}=require('./football-selector.cjs');
const policy=require('../rotation/approved-policy.js');
const {Store,Scheduler,valid,selectRankPoll}=require('../rotation/engine.js');
const ESPN='https://site.api.espn.com/apis/site/v2/sports/';
const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(t).filter(x=>x.type!=='literal').map(x=>x.value).join('');
function etDay(t){const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(t);return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('')}
const cfg=sport=>CONFIG[sport]?.join('/');
const meta=(sport,ranks)=>({ranks:ranks[sport]||{},division:sport==='CFB'?'FBS':sport==='CBB'?'D1':undefined});
const key=g=>g.sport+':'+g.id;
const defaultFetch=async url=>{let r=await fetch(url,{signal:AbortSignal.timeout(12000),cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r.json();};
function makeProducer({fetchJson=defaultFetch,now=Date.now,onSnapshot=()=>{},onStatus=()=>{},game=null,intervalMs=10000,discoveryMs=30000,pregameWindowMs=3600000,initialRecords={},initialSnapshot=null}) {
 const store=new Store(initialRecords),scheduler=new Scheduler(),ranks={},rosters=new Map(),seenDates=new Map(),historical=new Map();
 let active=null,lastSnapshot=initialSnapshot,busy=false,lastDiscovery=-Infinity,lastRank=-Infinity,lastSummary=-Infinity,lastFinalLookup=-Infinity,historyBusy=false,timer=null,closed=false,counts={scoreboard:0,summary:0,rankings:0,roster:0},manual=game;
 async function read(type,url){counts[type]++;return fetchJson(url)}
 function getCurrent(sport,id){return store.records[sport+':'+id]}
 async function discover(t){
  await Promise.allSettled(policy.SPORTS.map(async sport=>{
    const date=etDay(t),group=sport==='CFB'?'&groups=80':sport==='CBB'?'&groups=50':'',base=ESPN+cfg(sport)+'/scoreboard?limit=1000'+group+'&dates=';
    const yesterday=etDay(t-86400000),dates=[date];if(!seenDates.has(sport)||seenDates.get(sport)!==date)dates.push(yesterday);
    try{const results=await Promise.all(dates.map(d=>read('scoreboard',base+d)));if(results.some(d=>!Array.isArray(d.events)))throw Error('Missing events');seenDates.set(sport,date);
     const all=Array.from(new Map(results.flatMap(d=>d.events).map(e=>[String(e.id),e])).values());
     for(const e of all)if(valid(e))store.ingest(sport,e,null,t,meta(sport,ranks));
     // Previous-day games are not marked missing merely because only today's feed was refreshed.
     const ids=new Set(all.map(x=>String(x.id)));for(const g of store.games())if(g.sport===sport&&etDay(Date.parse(g.startedAt))!==date)ids.add(g.id);
     store.missing(sport,ids,t);
    }catch{onStatus('Discovery delayed: '+sport)}
  }))
 }
 async function updateRanks(t){if(t-lastRank<3600000)return;lastRank=t;await Promise.allSettled(['CFB','CBB'].map(async sp=>{const d=await read('rankings',ESPN+cfg(sp)+'/rankings'),p=selectRankPoll(d,sp);if(p?.ranks)ranks[sp]=Object.fromEntries(p.ranks.filter(x=>x.team?.id&&x.current>=1&&x.current<=25).map(x=>[String(x.team.id),x.current]));}));}
 async function newestFinals(t){if(t-lastFinalLookup<3600000)return;lastFinalLookup=t;for(const sp of policy.SPORTS){if(store.games().some(g=>g.sport===sp&&g.status==='final'))continue;if(t-(historical.get(sp)||0)<3600000)continue;historical.set(sp,t);const group=sp==='CFB'?'&groups=80':sp==='CBB'?'&groups=50':'';for(let offset=0;offset<365;offset+=30){try{const d=await read('scoreboard',ESPN+cfg(sp)+'/scoreboard?limit=1000'+group+'&dates='+etDay(t-(offset+30)*86400000)+'-'+etDay(t-offset*86400000));const finals=(d.events||[]).filter(e=>valid(e)&&e.status?.type?.completed&&e.status.type.state==='post').sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));if(finals.length){const newest=etDay(Date.parse(finals[0].date));for(const e of finals.filter(e=>etDay(Date.parse(e.date))===newest))store.ingest(sp,e,null,t,meta(sp,ranks));break}}catch{break}}}}
 async function fetchRoster(sport,id,t){const k=sport+':'+id,old=rosters.get(k);if(old&&t-old.at<3600000)return old.data;try{const r=await read('roster',ESPN+cfg(sport)+'/teams/'+encodeURIComponent(id)+'/roster');rosters.set(k,{data:r,at:t});return r}catch{return old?.data||null}}
 function pick(t){
  if(manual){const [sp,id]=manual.split(':');if(!CONFIG[sp]||!/^\d+$/.test(id||''))throw Error('Invalid game override');return getCurrent(sp,id)||{sport:sp,id,manual:true}}
  // Preserve existing live/final ordering and durations verbatim. Pregame
  // preview fits only into otherwise non-live time, within 60 min of start.
  const games=store.games(),live=policy.liveRotation(games,t);
  if(!live.length){const pre=games.filter(g=>g.status==='scheduled'&&policy.divisionEligible(g)&&Date.parse(g.startedAt)>=t-10*60000&&Date.parse(g.startedAt)<=t+pregameWindowMs).sort((a,b)=>Date.parse(a.startedAt)-Date.parse(b.startedAt));
   if(pre.length){if(active&&active.mode==='pregame'&&t<active.deadline&&pre.some(g=>key(g)===key(active)))return pre.find(g=>key(g)===key(active));const current=pre.findIndex(g=>active&&key(g)===key(active));const g=pre[(current+1)%pre.length];return {...g,mode:'pregame',deadline:t+30000};}
  }
  if(active?.mode==='pregame'&&live.length)scheduler.deadline=0;
  const choice=scheduler.next(games,t);
  if(choice&&!choice.empty)return {...choice.game,mode:choice.mode,deadline:t+choice.durationMs};
  return scheduler.current?{...getCurrent(scheduler.current.sport,scheduler.current.id),mode:scheduler.mode,deadline:scheduler.deadline}:null;
 }
 async function selected(g,t){
  const sp=g.sport,evId=String(g.id),same=active&&key(active)===key(g),minInterval=g.status==='final'?60000:g.status==='scheduled'?30000:intervalMs;
  if(same&&t-lastSummary<minInterval&&lastSnapshot)return;
  const summary=await read('summary',ESPN+cfg(sp)+'/summary?event='+encodeURIComponent(evId));if(String(summary.header?.id)!==evId)throw Error('Mismatched summary');
  const c=summary.header?.competitions?.[0];if(!c||!Array.isArray(c.competitors))throw Error('Incomplete summary');
  const event={...g.event,id:evId,date:g.event?.date||c.date,competitions:[c],status:c.status};
  // Pregame summaries may omit scores (the scoreboard contains explicit 0).
  // Store treats scores as numeric; never write an invented live value.
  const oldComp=g.event?.competitions?.[0];
  if(c.status?.type?.state==='pre'&&oldComp)event.competitions=[{...c,competitors:c.competitors.map(t=>({...t,score:t.score??oldComp.competitors?.find(o=>String(o.team?.id)===String(t.team?.id))?.score}))}];
  if(valid(event)&&!store.ingest(sp,event,summary,t,meta(sp,ranks)))throw Error('Summary rejected by existing score monotonicity guard');
  let rs={};if(['NFL','CFB'].includes(sp)&&c.status?.type?.state==='in'){for(const team of c.competitors){const tid=String(team.team.id);rs[tid]=await fetchRoster(sp,tid,t)}}
  const snap=snapshot({sport:sp,summary,event:g.event||event,observedAt:t,rosters:rs,footballSelector:selectFootball,previousPossession:same?lastSnapshot?.possession:null});
  const ticker=policy.liveRotation(store.games(),t).length?policy.liveRotation(store.games(),t):policy.finalRotation(store.games(),t);
  snap.ticker=ticker.slice(0,24).map(g=>{const a=g.event.competitions[0].competitors.find(c=>c.homeAway==='away')?.team||{},h=g.event.competitions[0].competitors.find(c=>c.homeAway==='home')?.team||{};return {sport:g.sport,away:a.abbreviation,awayLogo:a.logo||a.logos?.[0]?.href||null,home:h.abbreviation,homeLogo:h.logo||h.logos?.[0]?.href||null,awayScore:g.awayScore,homeScore:g.homeScore,status:g.event.status?.type?.shortDetail||g.status}});
  active={...g,mode:g.mode||snap.phase,deadline:g.deadline||t+30000};lastSummary=t;lastSnapshot=snap;onSnapshot(snap);
 }
 async function tick(){if(busy||closed)return;busy=true;try{const t=now();if(!manual&&t-lastDiscovery>=discoveryMs){lastDiscovery=t;await updateRanks(t);await discover(t)}
  const g=pick(now());if(g)await selected(g,now());else onStatus('Waiting for verified games');
  // Backfill is not performed in manual mode and never runs before the
  // first display; one historical pass per sport/hour only.
  if(!manual&&!historyBusy&&now()-lastFinalLookup>=3600000&&lastSnapshot){historyBusy=true;newestFinals(now()).catch(()=>{}).finally(()=>{historyBusy=false});}
 }catch(e){onStatus('Holding last verified snapshot: '+e.message)}finally{busy=false}}
 function start(){if(timer)return;closed=false;tick();timer=setInterval(tick,Math.max(1000,Math.min(intervalMs,5000)));}
 function stop(){closed=true;if(timer)clearInterval(timer);timer=null}
 return {start,stop,tick,counts,store,get current(){return lastSnapshot},get selectedGame(){return active&&key(active)}};
}
module.exports={makeProducer,etDay};
