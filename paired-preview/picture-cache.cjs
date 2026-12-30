'use strict';
// Only exact image URLs observed in recent verified snapshots may be served.
// Memory-only bounded cache; no arbitrary URL proxy, no account tokens, no disk use.
const ALLOWED=new Set(['a.espncdn.com','assets.nhle.com','img.mlbstatic.com']);
function approvedImage(value){try{const u=new URL(value);return u.protocol==='https:'&&ALLOWED.has(u.hostname)&&!u.username&&!u.password&&!u.port&&(/\.(png|jpe?g|webp)$/i.test(u.pathname)||u.hostname==='img.mlbstatic.com')?u.href:null}catch{return null}}
function createPictureCache({fetcher=globalThis.fetch,maxBytes=16*1024*1024,maxImage=2*1024*1024,now=Date.now}={}){
 const allowed=new Map(),cache=new Map(),pending=new Map();let bytes=0;
 function register(s){
  const add=v=>{const url=approvedImage(v);if(url){allowed.delete(url);allowed.set(url,now());}};
  for(const t of s.team||[])add(t.logo);for(const side of s.views||[]){add(side.feature?.image);for(const p of side.cards||[])add(p?.image);for(const p of side.penalties||[])add(p?.image)}add(s.lastPlay?.actor?.image);
  for(const t of s.ticker||[]){add(t.awayLogo);add(t.homeLogo)}
  while(allowed.size>512)allowed.delete(allowed.keys().next().value)
 }
 async function get(input){
  const url=approvedImage(input);if(!url||!allowed.has(url))return {status:404};
  let hit=cache.get(url);if(hit&&now()-hit.at<(hit.status===200?21600000:30000)){cache.delete(url);cache.set(url,hit);return hit}
  if(hit){bytes-=hit.data?.length||0;cache.delete(url)}
  if(pending.has(url))return pending.get(url);
  if(pending.size>=12)return {status:503};
  const request=(async()=>{let item;try{
   const response=await fetcher(url,{signal:AbortSignal.timeout(8000),redirect:'error'});const type=(response.headers.get('content-type')||'').split(';')[0];const size=Number(response.headers.get('content-length'));
   if(!response.ok||!/^image\/(png|jpeg|webp)$/.test(type)||size>maxImage||!response.body)throw Error('Image unavailable');
   const parts=[];let length=0;const reader=response.body.getReader();try{for(;;){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>maxImage){await reader.cancel();throw Error('Image too large')}parts.push(Buffer.from(r.value))}}finally{reader.releaseLock()}
   if(!length)throw Error('Empty image');item={status:200,type,data:Buffer.concat(parts),at:now()};
  }catch{item={status:404,at:now()}}
  cache.set(url,item);bytes+=item.data?.length||0;while(bytes>maxBytes||cache.size>160){const key=cache.keys().next().value;bytes-=cache.get(key).data?.length||0;cache.delete(key)}return item;
  })().finally(()=>pending.delete(url));pending.set(url,request);return request;
 }
 return {register,get,stats:()=>({bytes,entries:cache.size,pending:pending.size})};
}
module.exports={createPictureCache,approvedImage};
