(() => {
'use strict';
const stage=document.querySelector('#stage'),viewport=document.querySelector('#viewport'),notice=document.querySelector('#notice'),role=document.body.dataset.role,REVISION='tv-corrections-v8',sessionId=Math.random().toString(36).slice(2)+Date.now().toString(36);
const sportName={NFL:'NFL FOOTBALL',NBA:'NBA BASKETBALL',NHL:'NHL HOCKEY',MLB:'MLB BASEBALL',WNBA:'WNBA BASKETBALL',CFB:'NCAA FOOTBALL',CBB:'NCAA MEN’S BASKETBALL'};
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=v=>esc(v===null||v===undefined||v===''?'—':v);
const safeColor=(v,fallback)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:fallback;
const remoteImage=v=>/^https:\/\/(a\.espncdn\.com|assets\.nhle\.com|img\.mlbstatic\.com)\//i.test(v||'');
const pictureUrl=v=>remoteImage(v)?'/api/picture?url='+encodeURIComponent(v):v;
const pic=(v,cls='',key='')=>v?(role==='portrait'?'<div '+(key?'data-key="'+esc(key)+'" ':'')+'class="portrait-picture '+cls+'" data-original="'+esc(v)+'" aria-hidden="true"></div>':'<img '+(key?'data-key="'+esc(key)+'" ':'')+'class="'+cls+'" src="'+esc(pictureUrl(v))+'" data-original="'+esc(v)+'" alt="" decoding="async">'):'<div class="placeholder">—</div>';
// Render player/brand images onto a single unrotated physical-viewport canvas.
// HTML text and card geometry remain exactly as before. Image rotation is
// baked into the Canvas 2D drawing commands, not an Android composited CSS
// rotation layer. No asynchronous image element is mounted inside #stage.
const bgState=new WeakMap();let pictureCanvas=null,pictureCtx=null,pictureFrame=0;
function requestPicturePaint(){if(role!=='portrait'||pictureFrame)return;pictureFrame=requestAnimationFrame(()=>{pictureFrame=0;drawPortraitPictures()})}
function drawPortraitPictures(){
 if(role!=='portrait')return;
 if(!pictureCanvas){pictureCanvas=document.createElement('canvas');pictureCanvas.id='portrait-picture-layer';pictureCanvas.setAttribute('aria-hidden','true');viewport.append(pictureCanvas);pictureCtx=pictureCanvas.getContext('2d',{alpha:true,willReadFrequently:true})}
 if(!pictureCtx)return;
 const vp=viewport.getBoundingClientRect(),w=Math.round(vp.width),h=Math.round(vp.height);if(w<1||h<1)return;
 if(pictureCanvas.width!==w||pictureCanvas.height!==h){pictureCanvas.width=w;pictureCanvas.height=h}
 const ctx=pictureCtx;ctx.clearRect(0,0,w,h);const deg=parseInt(stage.style.getPropertyValue('--rotate'),10)||0,angle=deg*Math.PI/180;
 for(const el of stage.querySelectorAll('.portrait-picture')){
   const rec=bgState.get(el);if(rec)rec.painted=false;if(rec?.state!=='loaded'||!rec.image?.naturalWidth)continue;
   const card=el.closest('.tile,.hplayer'),area=el.closest('.tile,.hplayer,.matchside,.pside,.theader');
   const ab=area?.getBoundingClientRect()||el.getBoundingClientRect();
   const rotated=Math.abs(deg)===90;
   let b=el.getBoundingClientRect();
   // Older TV WebViews report collapsed bounds for a child inside a
   // zero-basis flex card after rotation. Derive its reserved photo slot
   // from the actual card and its visible text column, not the child.
   if(card){
     const content=card.querySelector('.tc,.hc')?.getBoundingClientRect();
     const scale=parseFloat(stage.style.getPropertyValue('--scale'))||1;
     const pad=2*scale,slot=card.classList.contains('hplayer')?(rotated?ab.height:ab.width)*.43:173*scale;
     let l=ab.left+pad,t=ab.top+pad,r=ab.right-pad,bt=ab.bottom-pad;
     if(deg<0){t=Math.max(t,bt-slot);if(content&&content.bottom<bt-pad)t=Math.max(t,content.bottom);}
     else if(deg>0){bt=Math.min(bt,t+slot);if(content&&content.top>t+pad)bt=Math.min(bt,content.top);}
     else{r=Math.min(r,l+slot);if(content&&content.left>l+pad)r=Math.min(r,content.left);}
     b={left:l,top:t,width:r-l,height:bt-t};
   }
   if(b.width<1||b.height<1){rec.slotMissing=true;continue;}rec.slotMissing=false;
   const x=b.left-vp.left,y=b.top-vp.top,nw=rotated?b.height:b.width,nh=rotated?b.width:b.height;
   let left=Math.max(0,ab.left-vp.left),top=Math.max(0,ab.top-vp.top),right=Math.min(w,ab.right-vp.left),bottom=Math.min(h,ab.bottom-vp.top);
   if(card){left=Math.max(left,x);top=Math.max(top,y);right=Math.min(right,x+b.width);bottom=Math.min(bottom,y+b.height);}
   if(el.classList.contains('photo')||el.classList.contains('water')){const info=area?.querySelector('.mtext')?.getBoundingClientRect();if(info){if(deg<0)right=Math.min(right,info.left-vp.left);else if(deg>0)left=Math.max(left,info.right-vp.left);else bottom=Math.min(bottom,info.top-vp.top)}}
   if(right<=left||bottom<=top)continue;
   const img=rec.image,factor=Math.min(nw/img.naturalWidth,nh/img.naturalHeight),dw=img.naturalWidth*factor,dh=img.naturalHeight*factor;
   const bottomAligned=!!el.closest('.tile,.hplayer'),dy=bottomAligned?nh/2-dh:-dh/2;
   try{ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();ctx.translate(x+b.width/2,y+b.height/2);ctx.rotate(angle);ctx.globalAlpha=el.classList.contains('water') ? .15 : 1;ctx.drawImage(img,-dw/2,dy,dw,dh);rec.painted=true;ctx.restore();}catch{try{ctx.restore()}catch{}}
 }
}
function paintPortraitPictures(){
 if(role!=='portrait')return;
 for(const el of stage.querySelectorAll('.portrait-picture')){
  const origin=el.dataset.original;if(!origin)continue;
  const old=bgState.get(el);if(old?.origin===origin)continue;
  const record={origin,state:'loading',image:null};bgState.set(el,record);el.removeAttribute('data-photo-ready');el.style.backgroundImage='none';
  function load(url,fallback,tryAgain){
   const loader=new Image();
   loader.onload=()=>{if(!el.isConnected||bgState.get(el)!==record)return;record.state='loaded';record.image=loader;el.dataset.photoReady='true';requestPicturePaint();queueReceipt()};
   loader.onerror=()=>{if(!el.isConnected||bgState.get(el)!==record)return;if(!fallback&&remoteImage(origin)){load(origin,true,tryAgain);return}record.state='missing';el.dataset.photoReady='false';requestPicturePaint();queueReceipt();if(tryAgain)setTimeout(()=>{if(el.isConnected&&bgState.get(el)===record&&record.state==='missing'){record.state='loading';load(pictureUrl(origin),false,false)}},30000)};
   loader.src=url;
  }
  load(pictureUrl(origin),false,true)
 }
 requestPicturePaint();
}
const errors=new WeakMap();
document.addEventListener('load',e=>{if(e.target.tagName==='IMG'){e.target.style.visibility='';errors.delete(e.target);queueReceipt()}},true);
document.addEventListener('error',e=>{const img=e.target;if(img.tagName!=='IMG')return;const origin=img.dataset.original;if(!origin)return;const count=errors.get(img)||0;errors.set(img,count+1);if(remoteImage(origin)&&count===0){img.src=origin;return;}img.style.visibility='hidden';if(remoteImage(origin)&&count===1)setTimeout(()=>{if(img.isConnected&&img.dataset.original===origin&&errors.get(img)===2){errors.set(img,0);img.style.visibility='';img.src=pictureUrl(origin)+'&retry='+Date.now()}},30000)},true);

const sty=t=>'--neon:'+safeColor(t.accent,'#c5dbf1')+';--dark:'+safeColor(t.color,'#15253d')+';--accent:'+safeColor(t.accent,'#c5dbf1')+';--t:'+safeColor(t.color,'#15253d');
const logo=(t,cls='')=>pic(t.logo,cls,'logo-'+t.id+'-'+cls);
const state=s=>s.phase==='pregame'?'PREGAME':s.phase==='postgame'?'FINAL':s.breakState?'BREAK':s.period?(['CBB'].includes(s.sport)?(s.period===1?'1ST HALF':s.period===2?'2ND HALF':'OT'):s.sport==='NHL'?s.period>3?'OT':s.period===1?'1ST PERIOD':s.period===2?'2ND PERIOD':'3RD PERIOD':s.sport==='MLB'?text(s.detail):s.period>4?'OT':['','1ST QTR','2ND QTR','3RD QTR','4TH QTR'][s.period]):'LIVE';
const startTime=s=>{try{return new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'}).format(new Date(s.startAt))}catch{return 'TIME TBD'}};
function scoreSide(t,i,s,portrait){const n=s.phase==='pregame'?t.record:t.score;const val=portrait?'<div><small>'+esc(t.short)+'</small><b>'+text(n)+'</b></div>':'<div><div class="name">'+esc(t.name.toUpperCase())+'</div><div class="val">'+text(n)+'</div></div>';return '<div class="'+(portrait?'pside':'side')+'" style="'+sty(t)+'">'+(i===0?logo(t)+val:val+logo(t))+'</div>'}
function scores(s,portrait){const middle=portrait?'<div class="ptime">'+(s.phase==='pregame'?esc(startTime(s)):s.phase==='postgame'?'FINAL':text(s.clock))+'<small>'+esc(state(s))+'</small></div>':'<div class="mid">'+pic('/assets/branding/man-cave-sports-book-transparent.png','brand')+'<b>'+text(s.clock||state(s))+'</b><small>'+esc(state(s))+' • '+text(s.venue.name.toUpperCase())+'</small></div>';return '<div class="'+(portrait?'pscore':'score')+'">'+scoreSide(s.team[0],0,s,portrait)+middle+scoreSide(s.team[1],1,s,portrait)+'</div>'}
function network(s){if(!s.network?.length)return '<div class="network"><div><b>BROADCAST TBD</b><small>NOT REPORTED</small></div></div>';const n=s.network[0],code=String(n).toUpperCase().replace(/[^A-Z0-9]/g,'').replace('ESPNPLUS','ESPNPLUS');return '<div class="network">'+(/^[A-Z0-9]{1,20}$/.test(code)?pic('/assets/network_logos/'+code+'.png','net'):'')+'<div><b>'+esc(s.network.join(' / '))+'</b><small>BROADCAST</small></div></div>'}
function stadium(s){const pre=s.phase==='pregame',winner=!pre&&+s.team[0].score!==+s.team[1].score?(+s.team[0].score>+s.team[1].score?0:1):-1;const blocks=s.team.map((t,i)=>'<div class="previewteam '+(i?'home':'away')+'" style="'+sty(t)+'"><div class="flank"></div><div class="rolelabel">'+(i?'HOME':'AWAY')+(winner===i?' · WINNER':'')+'</div>'+logo(t)+'<div class="teamlabel">'+esc(t.name.toUpperCase())+'<b>'+esc((t.nickname||'').toUpperCase())+'</b></div><div class="record">'+text(pre?t.record:t.score)+'</div><div class="recordtag">'+(pre?'SEASON RECORD':'RECORD '+text(t.record))+'</div></div>');return '<section class="stadiumPreview"><div class="previewtop"><span><b>MAN CAVE SPORTS BOOK</b><small>LIVE GAME CENTER • '+(pre?'STADIUM EXPERIENCE':'GAME RECAP')+'</small></span><span><b>'+esc(sportName[s.sport])+'</b><small>'+esc(s.startAt?new Date(s.startAt).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'long',day:'numeric',year:'numeric'}).toUpperCase():'')+'</small></span></div><div class="previewteams">'+blocks[0]+'<div class="venuecenter"><h1>'+text(s.venue.name.toUpperCase())+'</h1><p>'+text(s.venue.city.toUpperCase())+'</p>'+(pre?network(s)+'<div class="starttag">PREGAME • SCHEDULED START</div><div class="gametime">'+esc(startTime(s))+'</div>':'<div class="starttag">GAME COMPLETE</div><div class="gametime">FINAL</div><div class="winner" style="'+(winner>=0?sty(s.team[winner]):'')+'">'+(winner>=0?esc(s.team[winner].name.toUpperCase())+' WINS BY '+Math.abs(+s.team[0].score-+s.team[1].score):'TIED FINAL')+'</div>')+'</div>'+blocks[1]+'</div></section>'}
function leader(s,i){const t=s.team[i],f=s.views[i]?.feature;const m=f?.main?.[0];return '<div class="lead" style="'+sty(t)+'"><h3>'+esc(t.short)+' '+(s.sport==='NFL'||s.sport==='CFB'?'PASSING LEADER':s.sport==='NHL'?'SCORING LEADER':s.sport==='MLB'?'BATTING LEADER':'SCORING LEADER')+'</h3>'+pic(f?.image,'',f?.id)+'<div class="f"></div><div class="info"><strong>'+text(f?.name)+'</strong><b>'+text(m?.value)+'</b> <small>'+text(m?.label)+'</small></div></div>'}
function event(s){const p=s.lastPlay,playText=p?.text||'Awaiting a verified play',size=playText.length>180?26:playText.length>105?30:playText.length>70?34:40;return '<div class="event"><div class="eventhead">EVENT RESULT <b>'+text(p?.type||'GAME UPDATE')+'</b></div><div class="evbody">'+pic(p?.actor?.image||'/assets/league-logos/'+s.sport+'.png','actor',p?.actor?.id)+'<div><small>LAST REPORTED PLAY '+text(p?.clock)+'</small><h1 style="font-size:'+size+'px">'+text(playText)+'</h1></div></div><div class="evfoot">'+esc(sportName[s.sport])+'</div></div>'}
function numeric(v){if(v===null||v===undefined||v==='—')return null;let x=String(v).match(/^(-?\d+(?:\.\d+)?)%?$/);if(x)return Number(x[1]);const split=String(v).match(/^(\d+)[-\/](\d+)$/);if(split&&+split[2]>0)return 100*+split[1]/+split[2];return null}
function bars(s,m,extra=false){const max=Math.max(1,...m.values.map(numeric).filter(v=>v!==null));return s.team.map((t,i)=>{const val=m.values[i],n=numeric(val);return '<div class="barline '+(extra?'comp':'')+'" style="'+sty(t)+'"><small>'+text(t.short)+'</small><div class="track"><div class="fill" style="width:'+(n===null?0:Math.max(0,n)/max*100)+'%"></div></div><b>'+text(val)+'</b></div>'}).join('')}
function graph(s){const p=s.progress||[];if(p.length<2)return '<div class="mini">SCORING TIMELINE NOT REPORTED</div>';const maxT=Math.max(1,p.at(-1).t),maxY=Math.max(1,...p.flatMap(x=>[x.away,x.home]))*1.08;const lines=s.team.map((t,i)=>{let last=0,out=[];for(const x of p){const X=26+x.t/maxT*304,val=i?x.home:x.away;out.push(X+','+(127-last/maxY*110),X+','+(127-val/maxY*110));last=val}return '<polyline points="'+out.join(' ')+'" fill="none" stroke="#ffffffa0" stroke-width="7"/><polyline points="'+out.join(' ')+'" fill="none" stroke="'+safeColor(t.color,'#ccc')+'" stroke-width="5"/>'}).join('');return '<svg class="graph" viewBox="0 0 350 145"><path d="M26 10V127H334 M26 80H334 M26 40H334" fill="none" stroke="#61778a" stroke-width="1"/>'+lines+'<text x="28" y="144" fill="#d1dee8" font-size="12">START</text><text x="288" y="144" fill="#d1dee8" font-size="12">'+(s.phase==='postgame'?'FINAL':'NOW')+'</text></svg><div class="legend">'+s.team.map(t=>'<span style="'+sty(t)+';color:#fff">'+text(t.short)+' '+text(t.score)+'</span>').join('')+'</div>'}
function charts(s){const m=s.metrics||[],a=m[0]||{label:'COMPARISON',values:[null,null]},b=m[1]||{label:'COMPARISON',values:[null,null]},c=m[2]||{label:'COMPARISON',values:[null,null]},d=m[3]||{label:'COMPARISON',values:[null,null]};const visualize=m=>m.label.includes('%')||m.label.includes('3RD')?'<div class="rings">'+s.team.map((t,i)=>{const n=numeric(m.values[i]);return '<div class="ring" style="'+sty(t)+'"><div class="dial" style="--percent:'+Math.max(0,Math.min(100,n??0))+'%"><b>'+text(m.values[i])+'</b></div><small>'+text(t.short)+'</small></div>'}).join('')+'</div>':bars(s,m);let first=visualize(a)+(s.secondaryMetrics?.threePoint?.some(v=>v!==null)?'<div class="mini">3PT '+s.secondaryMetrics.threePoint.map(text).join(' / ')+'</div>':'');return '<div class="chart-title">'+(s.phase==='pregame'?'SEASON TEAM COMPARISON':s.phase==='postgame'?'FINAL TEAM PERFORMANCE':'TEAM PERFORMANCE')+'</div><div class="charts"><div class="chart"><h3>'+text(a.label)+'</h3>'+first+'</div><div class="chart"><h3>'+text(b.label)+'</h3>'+visualize(b)+(s.secondaryMetrics?.offensiveRebounds?.some(v=>v!==null)?'<div class="mini">OFFENSIVE REB '+s.secondaryMetrics.offensiveRebounds.map(text).join(' / ')+'</div>':'')+'</div><div class="chart"><h3>'+text(c.label)+'</h3>'+bars(s,c,s.phase!=='pregame')+(s.phase==='pregame'?'':'<div class="sectionname">'+text(d.label)+'</div>'+bars(s,d,true))+'</div><div class="chart"><h3>'+(s.phase==='pregame'?text(d.label):'SCORING PROGRESSION')+'</h3>'+(s.phase==='pregame'?bars(s,d):graph(s))+'</div></div>'}
function ticker(){return '<div class="ticker" id="persistent-ticker" data-key="persistent-ticker">'+pic('/assets/network_logos/ESPN.png','ticker-brand')+'<div class="ticker-window"><div class="ticker-strip" id="persistent-ticker-strip"></div></div></div>'}
let tickerSignature='',tickerRoot=null,tickerStrip=null,tickerCycle=0,tickerStartedAt=performance.now(),tickerLastPaint=0;
const TICKER_SPEED=42,TICKER_FRAME=1000/30;
function updateTicker(s){
 const root=document.getElementById('persistent-ticker'),strip=document.getElementById('persistent-ticker-strip');
 if(!root||!strip)return;
 const entries=(s.ticker||[]).slice(0,24),raw=entries.length?entries:[{away:s.team[0].short,awayLogo:s.team[0].logo,home:s.team[1].short,homeLogo:s.team[1].logo,awayScore:s.team[0].score,homeScore:s.team[1].score,status:state(s),sport:s.sport}];
 const sig=JSON.stringify(raw);if(sig===tickerSignature&&root===tickerRoot)return;
 const oldDistance=tickerCycle>40?((performance.now()-tickerStartedAt)*TICKER_SPEED/1000)%tickerCycle:0;
 tickerSignature=sig;tickerRoot=root;tickerStrip=strip;
 const fragment=document.createDocumentFragment(),repeat=Math.max(1,Math.ceil(5/raw.length));
 for(let pass=0;pass<2;pass++){const group=document.createElement('div');group.className='ticker-group';
  for(let r=0;r<repeat;r++)for(const item of raw){const el=document.createElement('span');el.className='ticker-match';const league=document.createElement('small');league.className='ticker-league';league.textContent=item.sport||'';el.append(league);
   for(const side of ['away','home']){const team=document.createElement('span');team.className='ticker-team';const image=item[side+'Logo'];if(remoteImage(image)){const img=document.createElement('img');img.dataset.original=image;img.src=pictureUrl(image);img.alt='';img.decoding='async';team.append(img)}const value=document.createElement('b');value.textContent=(item[side]||'—')+' '+(item[side+'Score']??'—');team.append(value);el.append(team)}
   const status=document.createElement('small');status.textContent=item.status||'';el.append(status);group.append(el)}
  fragment.append(group);
 }
 strip.replaceChildren(fragment);
 requestAnimationFrame(()=>{if(strip!==tickerStrip)return;tickerCycle=strip.children[1]?.offsetLeft-strip.children[0]?.offsetLeft||strip.scrollWidth/2;if(tickerCycle>40)tickerStartedAt=performance.now()-(oldDistance%tickerCycle)*1000/TICKER_SPEED;});
}
function animateTicker(now){if(tickerStrip?.isConnected&&tickerCycle>40&&now-tickerLastPaint>=TICKER_FRAME){tickerStrip.style.transform='translate3d('+(-((now-tickerStartedAt)*TICKER_SPEED/1000)%tickerCycle)+'px,0,0)';tickerLastPaint=now;}requestAnimationFrame(animateTicker)}
if(role==='landscape')requestAnimationFrame(animateTicker);
function landscape(s){return '<div class="frame land" data-key="land"><div class="landview '+(s.phase==='pregame'?'pre':s.phase==='postgame'?'post':'')+'" style="--arena:'+(/^\/assets\/venues\/[A-Z]+\/[A-Za-z0-9&-]+\.webp$/.test(s.venueArt||'')?'url('+s.venueArt+')':'linear-gradient(#0b1d31,#000)')+'">'+(s.phase==='live'?scores(s,false)+'<div class="centerrow">'+leader(s,0)+event(s)+leader(s,1)+'</div>':stadium(s))+charts(s)+ticker(s)+'</div></div>'}
function metrics(p,k='main'){return (p?.[k]||[]).slice(0,k==='main'?3:4).map(m=>'<div><b>'+text(m.value)+'</b><small>'+text(m.label)+'</small></div>').join('')}
function extras(p){const x=(p?.extra||[]).slice(0,4);return [x.slice(0,2),x.slice(2,4)].filter(a=>a.length).map(a=>'<div class="tsplit">'+a.map(m=>'<span><b>'+text(m.value)+'</b> '+text(m.label)+'</span>').join('')+'</div>').join('')}
function tile(p,i,idx){return '<div class="tile" data-key="'+(p?'player-'+p.id:'blank-'+i+'-'+idx)+'"><div class="number">'+text(p?.jersey)+'</div>'+pic(p?.image,'',p?.id)+'<div class="tc"><h3>'+text(p?.name||'Awaiting player data')+'</h3><div class="pos">'+(p?'#'+text(p.jersey)+' • '+text(p.position):'UNVERIFIED')+'</div><div class="tstats">'+metrics(p)+'</div>'+extras(p)+'</div></div>'}
function column(s,i,max,label){const t=s.team[i],v=s.views[i],cards=v.cards||[];const items=Array.from({length:max},(_,k)=>tile(cards[k],i,k));return '<div class="col" style="'+sty(t)+'"><div class="theader">'+logo(t)+text(t.name.toUpperCase())+'</div>'+(label?'<div class="rinknote">'+text(v.label)+'</div>':'')+items.join('')+'</div>'}
function featured(s,i){const t=s.team[i],p=s.views[i].feature;return '<div class="matchside" style="'+sty(t)+'">'+logo(t,'water')+'<div class="mnum">'+text(p?.jersey)+'</div>'+pic(p?.image,'photo',p?.id)+'<div class="fade"></div><div class="mtext"><h2>'+text(p?.name||'Leader unavailable')+'</h2><div class="rolemini">'+(s.phase==='pregame'?'SEASON LEADER':'GAME STANDOUT')+'</div><div class="pstats">'+metrics(p)+'</div><div class="splitline">'+(p?.extra||[]).slice(0,2).map(m=>text(m.value)+' '+text(m.label)).join(' • ')+'</div></div></div>'}
function hockeyPlayer(p,i,idx){return '<div class="hplayer" data-key="'+(p?'player-'+p.id:'rink-blank-'+i+'-'+idx)+'">'+pic(p?.image,'',p?.id)+'<div class="hc"><h3>'+text(p?.name||'Unverified')+'</h3><small>'+text(p?.position)+' #'+text(p?.jersey)+'</small><div class="hs">'+(p?.main||[]).slice(0,3).map(m=>'<b>'+text(m.value)+'</b>'+text(m.label)+' ').join('')+'</div></div></div>'}
function hockeyTeam(s,i){const t=s.team[i],v=s.views[i],p=v.cards||[],goalies=p.filter(x=>/^G$|goalie/i.test(x.position)),ds=p.filter(x=>/^D$|defen/i.test(x.position)),fs=p.filter(x=>!goalies.includes(x)&&!ds.includes(x));const render=(arr,row)=>'<div class="rinkrow '+row+'">'+arr.map((a,k)=>hockeyPlayer(a,i,row+k)).join('')+'</div>';const pen=v.penalties||[];const rows=v.gameLeaders?render(p.slice(0,3),'leaders')+render(p.slice(3,6),'leaders'):render(fs.slice(0,3),'forward')+render(ds.slice(0,2),'defense')+render([...goalies,...fs.slice(3),...ds.slice(2)],'goalie');return '<div class="hteam" style="'+sty(t)+'"><div class="theader">'+logo(t)+text(t.name.toUpperCase())+'</div><div class="rinknote">'+text(v.label)+'</div><div class="rink">'+(p.length?rows:'<div class="rinknote">Awaiting verified player stats</div>')+'<div class="penbox">'+(v.emptyNet?'EMPTY NET • VERIFIED EXTRA SKATER &nbsp; ':'')+(pen.length?pen.map(x=>'<span>'+text(x.name)+(x.remaining?' · '+text(x.remaining):'')+'</span>').join(''):'<span>Penalty box: no verified player reported</span>')+'</div></div></div>'}
function portraitBackground(s){const a=s.portraitArt||{},safe=u=>typeof u==='string'&&(/^\/assets\/player-central-art\/[A-Z0-9-]+\.webp$/i.test(u)||/^https:\/\/broncos5523\.github\.io\/left-right-\/assets\/(?:nfl-wing-stadiums|nba-wing-arenas|cbb-wings)\/[a-z0-9]+\.jpg$/.test(u));return '--home-art:'+ (safe(a.primary)?'url('+a.primary+')':'none')+';--fallback-art:'+(safe(a.fallback)?'url('+a.fallback+')':'none')+';'}
function portrait(s){const hockey=s.sport==='NHL'&&s.phase==='live',football=['NFL','CFB'].includes(s.sport)&&s.phase==='live',baseball=s.sport==='MLB'&&s.phase==='live',recap=s.phase!=='live';const n=recap?Math.max(2,Math.min(3,Math.max(...s.views.map(v=>v.cards.length)))):football?6:baseball?Math.max(1,...s.views.map(v=>v.cards.length)):5;const views=s.phase==='postgame'?s.views.map(v=>({...v,cards:(v.cards||[]).filter(x=>x.id!==v.feature?.id)})):s.views;const display={...s,views};return '<div class="frame portrait" data-key="portrait"><div class="pview" style="'+portraitBackground(s)+'--awayDark:'+safeColor(s.team[0].color,'#16314c')+';--homeDark:'+safeColor(s.team[1].color,'#16314c')+'"><div class="pbrand">PLAYER CENTRAL <small>LIVE GAME CENTER</small></div>'+scores(s,true)+'<div class="psubtitle">'+(recap?esc(sportName[s.sport])+' • '+esc(state(s)):football?'OFFENSE / DEFENSE':hockey?(s.breakState?'INTERMISSION • GAME-TO-DATE PLAYER STATS':'ON-ICE / GAME PLAYER STATS'):baseball?'BATTER / PITCHER':'ON-COURT PLAYER STATS')+'</div>'+(recap?'<div class="match"><div class="matchtag">'+(s.phase==='pregame'?'FEATURED MATCHUP':'FEATURED PERFORMERS')+'</div>'+featured(s,0)+featured(s,1)+'</div><div class="psubtitle">'+(s.phase==='pregame'?'SEASON LEADERS':'FINAL PLAYER LEADERS')+'</div>':'')+(hockey?'<div class="hockey">'+hockeyTeam(s,0)+hockeyTeam(s,1)+'</div>':'<div class="lineups '+(recap?'recaps':football?'football':'')+'">'+column(display,0,n,!recap&&(!s.views[0].verified||football))+column(display,1,n,!recap&&(!s.views[1].verified||football))+'</div>')+'<div class="foot"><span>SHARED GAME SNAPSHOT • '+esc(state(s))+'</span><span id="snapshot-id">'+esc(s.eventId)+' / '+s.seq+'</span></div></div></div>'}
// Stable patch: preserve nodes/images with unchanged player IDs and attributes.
// Moving a keyed card across slots keeps its mounted headshot; stats update text.
function patch(old,next){if(old?.id==='persistent-ticker'&&next?.id==='persistent-ticker')return;if(!old||old.nodeType!==next.nodeType||old.nodeName!==next.nodeName){if(old)old.replaceWith(next.cloneNode(true));return;}if(old.nodeType===3){if(old.nodeValue!==next.nodeValue)old.nodeValue=next.nodeValue;return;}
 const oldPic=old.tagName==='IMG'||old.classList?.contains('portrait-picture'),sameImage=oldPic&&old.dataset.original===next.dataset.original; if(oldPic&&!sameImage){errors.delete(old);bgState.delete(old);old.style.visibility='';old.style.backgroundImage='none';old.removeAttribute('data-photo-ready');}
 for(const a of [...old.attributes])if(!next.hasAttribute(a.name)&&!(sameImage&&['style','data-photo-ready'].includes(a.name)))old.removeAttribute(a.name);for(const a of [...next.attributes])if(!(sameImage&&a.name==='src')&&old.getAttribute(a.name)!==a.value)old.setAttribute(a.name,a.value);
 const desired=[...next.childNodes];for(let i=0;i<desired.length;i++){const n=desired[i],k=n.nodeType===1?n.getAttribute('data-key'):null;let node=old.childNodes[i];if(k){const match=[...old.childNodes].find(x=>x.nodeType===1&&x.getAttribute('data-key')===k&&x.nodeName===n.nodeName);if(match&&match!==node){old.insertBefore(match,node||null);node=match;}else if(!match&&node?.nodeType===1&&node.getAttribute('data-key')!==k){old.insertBefore(n.cloneNode(true),node);continue;}}
 if(!node){old.appendChild(n.cloneNode(true));continue;}patch(node,n);}
 while(old.childNodes.length>desired.length)old.lastChild.remove();
}
let latest=null,lastReceived=0,stream=null,streamHealthy=false,pendingSnapshot=null,releaseTimer=null,serverOffset=null,clockBusy=false,pollBusy=false,paintedAt=null;
function receive(s){if(!s||s.schema!==1||!s.eventId||!Array.isArray(s.team)||s.team.length!==2||!s.views)return;if(latest&&latest.epoch===s.epoch&&s.seq<=latest.seq)return;latest=s;lastReceived=Date.now();const template=document.createElement('template');template.innerHTML=role==='portrait'?portrait(s):landscape(s);const next=template.content.firstElementChild;if(!stage.firstElementChild||stage.firstElementChild.getAttribute('data-key')!==next.getAttribute('data-key'))stage.replaceChildren(next);else patch(stage.firstElementChild,next);paintedAt=serverOffset===null?Date.now():performance.now()+serverOffset;stage.dataset.eventId=s.eventId;stage.dataset.seq=s.seq;stage.dataset.phase=s.phase;document.documentElement.dataset.sport=s.sport;if(role==='landscape')updateTicker(s);else{paintPortraitPictures();requestAnimationFrame(sizeTiles);}showStatus();queueReceipt()}
function showStatus(){if(!latest)return;const max=latest.phase==='live'?40000:120000;const serverNow=serverOffset===null?Date.now():performance.now()+serverOffset;const stale=serverNow-latest.observedAt>max||Date.now()-lastReceived>max;if(stale){notice.hidden=false;notice.textContent='FEED DELAYED · HOLDING LAST VERIFIED SNAPSHOT'}else notice.hidden=true}
function schedule(){
 if(!pendingSnapshot)return;
 clearTimeout(releaseTimer);const s=pendingSnapshot;
 const estimated=serverOffset===null?null:performance.now()+serverOffset;
 const delay=Number.isFinite(s.releaseAt)?estimated===null?2500:Math.max(0,Math.min(2500,s.releaseAt-estimated)):0;
 if(estimated===null&&!clockBusy)calibrate();
 releaseTimer=setTimeout(()=>{if(pendingSnapshot!==s)return;pendingSnapshot=null;receive(s)},delay);
}
async function calibrate(){
 if(clockBusy)return;clockBusy=true;
 try{const started=performance.now(),r=await fetch('/api/clock',{cache:'no-store'});if(!r.ok)return;const data=await r.json(),end=performance.now();if(Number.isFinite(data.serverNow)&&end-started<2000){serverOffset=data.serverNow+(end-started)/2-end;if(pendingSnapshot)schedule()}}catch{}finally{clockBusy=false}
}
const prefetches=new Map();
function prefetch(s){const urls=new Set();const add=p=>{if(remoteImage(p?.image))urls.add(p.image)};for(const t of s.team||[])if(remoteImage(t.logo))urls.add(t.logo);for(const v of s.views||[]){add(v.feature);for(const p of v.cards||[])add(p);for(const p of v.penalties||[])add(p)}add(s.lastPlay?.actor);for(const v of urls){if(prefetches.has(v))continue;prefetches.set(v,Date.now());const img=new Image();img.src=pictureUrl(v);img.onerror=()=>prefetches.delete(v)}while(prefetches.size>80)prefetches.delete(prefetches.keys().next().value)}
function offer(s){
 if(s?.revision&&s.revision!==REVISION&&/^tv-corrections-v\d+$/.test(s.revision)){const target=new URL(location.href);if(target.searchParams.get('rev')!==s.revision){target.searchParams.set('rev',s.revision);location.replace(target.href);return;}}
 if(!s||s.schema!==1||!s.eventId||!Array.isArray(s.team)||s.team.length!==2||!s.views)return;
 const newest=pendingSnapshot||latest;if(newest&&newest.epoch===s.epoch&&newest.seq>=s.seq)return;
 pendingSnapshot=s;prefetch(s);schedule();
}
async function poll(){if(pollBusy||document.hidden)return;pollBusy=true;try{const res=await fetch('/api/snapshot',{cache:'no-store'});if(res.ok)offer(await res.json())}catch{}finally{pollBusy=false;}showStatus()}
function connectStream(){
 if(stream||document.hidden)return;
 if('EventSource'in window){stream=new EventSource('/api/stream?role='+encodeURIComponent(role)+'&rev='+encodeURIComponent(REVISION)+'&session='+encodeURIComponent(sessionId));
   stream.addEventListener('snapshot',ev=>{streamHealthy=true;try{offer(JSON.parse(ev.data))}catch{}});
   stream.onerror=()=>{streamHealthy=false;poll();if(latest){notice.hidden=false;notice.textContent='RECONNECTING · LAST VERIFIED SNAPSHOT'}};
 }else poll();
}
function disconnect(){stream?.close();stream=null;streamHealthy=false;}
function connect(){calibrate();connectStream();setInterval(()=>{if(!document.hidden)calibrate()},60000);setInterval(()=>{if(!document.hidden)poll()},2500);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){disconnect();reportReceipt()}else{calibrate();connectStream();poll();fit();reportReceipt()}});
 setInterval(reportReceipt,15000);
}
let reportTimer=null;function queueReceipt(){clearTimeout(reportTimer);reportTimer=setTimeout(reportReceipt,700)}
function reportReceipt(){
 if(!latest)return;const b=stage.getBoundingClientRect(),images=[...stage.querySelectorAll(role==='portrait'?'.tile>.portrait-picture,.hplayer>.portrait-picture,.matchside>.portrait-picture.photo':'.lead>img,.evbody>img')];const round=n=>Math.round(n||0);
 const receipt={session:sessionId,role,revision:REVISION,eventId:latest.eventId,seq:latest.seq,visible:!document.hidden,paintedAt:round(paintedAt),releaseAt:round(latest.releaseAt),viewport:[round(viewport.clientWidth),round(viewport.clientHeight)],stage:[round(b.x),round(b.y),round(b.width),round(b.height)],imageStates:role==='portrait'?[images.filter(i=>bgState.get(i)?.state==='loaded').length,images.filter(i=>bgState.get(i)?.state==='missing').length,images.filter(i=>bgState.get(i)?.slotMissing).length]:null,headshots:[images.filter(i=>role==='portrait'?bgState.get(i)?.painted===true:i.complete&&i.naturalWidth>0&&getComputedStyle(i).visibility!=='hidden').length,images.length]};
 fetch('/api/receipt?data='+encodeURIComponent(JSON.stringify(receipt)),{cache:'no-store',keepalive:true}).catch(()=>{});
}
// Older Android WebViews can resolve percentage height against the explicit
// zero-height flex basis rather than the final tile height. Use native pixel
// heights measured from the laid-out card, never the scaled/rotated rectangle.
function sizeTiles(){if(role!=='portrait')return;for(const tile of stage.querySelectorAll('.tile,.hplayer')){const img=[...tile.children].find(x=>x.classList.contains('portrait-picture'));if(!img)continue;if(img.style.height)img.style.removeProperty('height');}requestPicturePaint()}
function fit(){
 const root=document.documentElement,visual=window.visualViewport,dimension=(...values)=>Math.min(...values.filter(n=>Number.isFinite(n)&&n>0));
 const w=dimension(root.clientWidth,visual?.width,innerWidth),h=dimension(root.clientHeight,visual?.height,innerHeight);if(!Number.isFinite(w)||!Number.isFinite(h))return;
 const p=role==='portrait',rot=new URLSearchParams(location.search).get('rotate'),rotate=p&&['cw','ccw'].includes(rot)&&w>h?(rot==='cw'?90:-90):0;
 const nativeW=p?900:1600,nativeH=p?1600:900;
 // Visible viewport, not Android's potentially inflated innerWidth; modest
 // safe-area margin prevents physical TV overscan from clipping the headers.
 const ratio=p ? .99 : .98,scale=Math.min(w/(rotate?nativeH:nativeW),h/(rotate?nativeW:nativeH))*ratio;
 viewport.style.position='absolute';viewport.style.inset='auto';viewport.style.left=(visual?.offsetLeft||0)+'px';viewport.style.top=(visual?.offsetTop||0)+'px';viewport.style.width=w+'px';viewport.style.height=h+'px';
 stage.style.left=w/2+'px';stage.style.top=h/2+'px';stage.style.setProperty('--scale',scale);stage.style.setProperty('--rotate',rotate+'deg');if(role==='portrait')requestAnimationFrame(sizeTiles);
}
window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',fit);window.addEventListener('pageshow',fit);window.addEventListener('pagehide',disconnect);fit();connect();setInterval(showStatus,3000);
window.pairDiagnostics=()=>({eventId:latest?.eventId,seq:latest?.seq,phase:latest?.phase,sport:latest?.sport,role,revision:REVISION,imageLayer:role==='portrait'?'canvas':'html',releaseAt:latest?.releaseAt,paintedAt,clockCalibrated:serverOffset!==null});
})();
