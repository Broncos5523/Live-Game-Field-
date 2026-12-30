'use strict';
const path=require('node:path'),fs=require('node:fs');
const origin='https://broncos5523.github.io/left-right-/assets/';
const NFL=new Set('ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LV LAC LAR MIA MIN NE NO NYG NYJ PHI PIT SF SEA TB TEN WAS'.split(' '));
const NBA=new Set('ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' '));
const NHL=new Set('BOS BUF DET FLA MTL OTT TB TOR CAR CBJ NJ NYI NYR PHI PIT WSH CHI COL DAL MIN NSH STL UTA WPG ANA CGY EDM LA SJ SEA VAN VGK'.split(' '));
const CBB=new Set('2 8 9 12 21 24 25 26 30 36 38 41 46 52 57 59 61 66 68 77 84 87 96 97 99 103 120 127 130 135 139 142 145 150 152 153 154 156 158 164 167 183 194 197 201 204 213 221 222 228 235 238 239 245 248 251 252 254 258 259 264 265 269 275 277 278 305 326 328 333 344 356 2086 2116 2132 2168 2250 2294 2305 2306 2390 2439 2440 2483 2507 2509 2550 2567 2579 2599 2628 2633 2641 2670 2724 2752'.split(' '));
const sportSet=new Set(['NFL','NBA','NHL','MLB','WNBA','CFB','CBB']);
const aliases={NFL:{WSH:'WAS',JAC:'JAX',LA:'LAR',OAK:'LV',SD:'LAC',STL:'LAR'},NBA:{GS:'GSW',SA:'SAS',NY:'NYK',NO:'NOP',BRK:'BKN',PHO:'PHX',UTAH:'UTA',WSH:'WAS'},NHL:{TBL:'TB',NJD:'NJ',LAK:'LA',SJS:'SJ',UTAH:'UTA',UT:'UTA',WAS:'WSH',VEG:'VGK'}};
function portraitArt(s,root){
 const sp=s.sport;if(!sportSet.has(sp))return {primary:'',fallback:''};
 const local=name=>fs.existsSync(path.join(root,'player-central-art',name))?'/assets/player-central-art/'+name:'';
 const fallback=local(sp+'-generic.webp'),home=s.team?.find(t=>t.side==='home');
 if(!home||s.neutralSite===true)return {primary:'',fallback};
 const raw=String(home.short||'').toUpperCase(),code=aliases[sp]?.[raw]||raw;
 let primary='';
 if(sp==='NFL'&&NFL.has(code))primary=origin+'nfl-wing-stadiums/'+code.toLowerCase()+'.jpg';
 if(sp==='NBA'&&NBA.has(code))primary=origin+'nba-wing-arenas/'+code.toLowerCase()+'.jpg';
 if(sp==='CBB'&&CBB.has(String(home.id)))primary=origin+'cbb-wings/'+home.id+'.jpg';
 if(sp==='NHL'&&NHL.has(code))primary=local('NHL-'+code+'.webp');
 return {primary,fallback};
}
module.exports={portraitArt,NHL,sportSet};
