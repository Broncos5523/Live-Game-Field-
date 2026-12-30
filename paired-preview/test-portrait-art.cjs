'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {portraitArt}=require('./portrait-art.cjs'),{unpack,install}=require('./import-portrait-art.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pa-'));
const home=(sport,short,id,neutralSite=false)=>({sport,neutralSite,team:[{short:'BOS',side:'away'},{short,id,side:'home'}]});
test('select exact approved NFL, NBA and CBB wing art by home identity and aliases',()=>{
 assert.match(portraitArt(home('NFL','WSH','28'),dir).primary,/nfl-wing-stadiums\/was.jpg$/);
 assert.match(portraitArt(home('NBA','GS','9'),dir).primary,/nba-wing-arenas\/gsw.jpg$/);
 assert.match(portraitArt(home('CBB','ARIZ','12'),dir).primary,/cbb-wings\/12.jpg$/);
 assert.equal(portraitArt(home('CBB','ARIZ','999999'),dir).primary,'');
 assert.equal(portraitArt(home('NFL','WSH','28',true),dir).primary,'');
});
test('private NHL art used only for correct home team; generic stays distinct',()=>{
 const p=path.join(dir,'player-central-art');fs.mkdirSync(p);for(const n of ['NHL-NJ.webp','NHL-generic.webp','CFB-generic.webp'])fs.writeFileSync(path.join(p,n),'test');
 const s=portraitArt(home('NHL','NJD','1'),dir);assert.equal(s.primary,'/assets/player-central-art/NHL-NJ.webp');assert.equal(s.fallback,'/assets/player-central-art/NHL-generic.webp');
 assert.deepEqual(portraitArt(home('NHL','NYI','2'),dir),{primary:'',fallback:'/assets/player-central-art/NHL-generic.webp'});
 assert.deepEqual(portraitArt(home('CFB','ARIZ','12'),dir),{primary:'',fallback:'/assets/player-central-art/CFB-generic.webp'});
 assert.equal(portraitArt(home('NHL','NJD','1',true),dir).primary,'');
});
test('reject incomplete upload and validate actual pack before private installation',()=>{
 assert.throws(()=>unpack(Buffer.from('bad')),/Incomplete/);if(!process.env.PORTRAIT_ART_PACK)return;
 const files=unpack(fs.readFileSync(process.env.PORTRAIT_ART_PACK));assert.equal(files.size,39);const root=path.join(dir,'install');fs.mkdirSync(path.join(root,'paired-preview'),{recursive:true});fs.writeFileSync(path.join(root,'paired-preview','server.cjs'),'test');fs.mkdirSync(path.join(root,'landscape-preview-v1','assets'),{recursive:true});install(root,files);assert.equal(fs.readdirSync(path.join(root,'landscape-preview-v1','assets','player-central-art')).length,39);
});
test.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
