/* Read-only routing for the existing 32-inch portrait. No Firebase writes.
   Old modes are delegated unchanged to the existing, approved receiver. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PairPortraitRouter=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const LEGACY='https://man-cave-28-page.broncos5523.workers.dev/staging/tv3.html';
 const rotation=value=>['cw','ccw','none'].includes(value)?value:'ccw';
 function route(value,rotate='ccw'){
   rotate=rotation(rotate);
   // Only the explicitly selected new board (or no existing assignment) uses
   // the paired feed. Preserve "rotation" as the original 28-board deep dive.
   const paired=value==null||(value.type==='board'&&value.board==='player-central');
   return {mode:paired?'player-central':'legacy',src:(paired?'/portrait':LEGACY)+'?rotate='+encodeURIComponent(rotate)+(paired?'&v=tv-corrections-v7':'')};
 }
 function mount(doc,location){
   const rot=rotation(new URLSearchParams(location.search).get('rotate'));
   const status=doc.getElementById('status'),notice=doc.getElementById('notice');
   let current=null,frame=null;
   const win=doc.defaultView;
   function fitFrame(){if(!win||!frame)return;const visual=win.visualViewport,root=doc.documentElement,dimension=(...values)=>Math.min(...values.filter(n=>Number.isFinite(n)&&n>0));const width=dimension(root.clientWidth,visual?.width,win.innerWidth),height=dimension(root.clientHeight,visual?.height,win.innerHeight);if(!Number.isFinite(width)||!Number.isFinite(height))return;frame.style.left=(visual?.offsetLeft||0)+'px';frame.style.top=(visual?.offsetTop||0)+'px';frame.style.width=width+'px';frame.style.height=height+'px';}
   win?.addEventListener('resize',fitFrame);win?.visualViewport?.addEventListener('resize',fitFrame);win?.visualViewport?.addEventListener('scroll',fitFrame);
   const receive=value=>{
     const next=route(value,rot);
     // A new scene within legacy mode is handled by the established receiver's
     // own Firebase subscription: do not reload it for every assignment.
     if(!current||current.src!==next.src){
       const replacement=doc.createElement('iframe');
       replacement.title=next.mode==='player-central'?'Player Central':'Existing portrait board receiver';
       replacement.setAttribute('allowfullscreen','');replacement.src=next.src;
       if(frame)frame.replaceWith(replacement);else doc.body.appendChild(replacement);
       frame=replacement;current=next;fitFrame();
     }
     status.hidden=true;notice.hidden=true;return next;
   };
   const disconnected=()=>{
     if(current){notice.textContent='Controller reconnecting · holding current display';notice.hidden=false;}
     else {status.textContent='Controller reconnecting · waiting for assignment';status.hidden=false;}
   };
   return {receive,disconnected,get current(){return current}};
 }
 return {LEGACY,route,mount,rotation};
});
