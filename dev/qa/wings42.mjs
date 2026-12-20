import assert from 'node:assert/strict';
import {writeFileSync,readFileSync} from 'node:fs';
import {engine,makeWorld,opt} from './lib.mjs';
import {borrowTour} from '../../src/parts/galleryTour.js';
import {exportLevel,readShare,exportFile} from '../../src/core/share/index.js';
const {registry}=await engine();await registry.ensureAll();
const {env}=await exportLevel(borrowTour());
const text=(await exportFile(env,{compact:false})).text;
const source=opt('import','');
const level=(await readShare(source?readFileSync(source,'utf8'):text)).level;
const bank=level.parts.find(p=>p.type==='grass_block'&&p.pos[2]>15);
const coins=level.parts.filter(p=>p.type==='coin');
assert.equal(coins.length,8);
for(const c of coins)if(c.pos[2]+.4>=bank.pos[2]-bank.scale[2])
 assert(c.pos[1]>=bank.pos[1]+bank.scale[1],'coin embedded in bank');
if(opt('write',''))writeFileSync(opt('write'),text);
async function run(begin,thrust,release){
 const w=await makeWorld(structuredClone(level));
 const p=w.player,i=w.input,S=w.game;
 i.bindings.reset('auto');i.testPointerLock=true;
 const press=k=>i.simulateKey(k,true),off=k=>i.simulateKey(k,false),tap=k=>{press(k);off(k)};
 try{
  for(let t=0;t<420&&!S.finished;t++){
   if(t===8){press('ShiftLeft');tap('KeyE');off('ShiftLeft')}
   if(t===9)press('KeyW');
   if(thrust===14){if(t===begin)press("Space");if(t===begin+90)off("Space")}
   else if(t>=begin&&t<170){
    const cycle=(t-begin)%14;
    if(cycle===0)press('Space');if(cycle===thrust)off('Space');
   }
   if(thrust!==14){if(t===170)press('Space');if(t===194)off('Space')}
   if(t===release)tap('KeyE');
   w.update(1/60);assert(!w._pErr&&!w.entities.some(e=>e._errd));
   if(t===9)assert(w.borrow?.host);
   if(t===release)assert(!w.borrow?.host);
   if(opt('trace','')&&t%45===10)console.log(t,p.pos.toArray().map(x=>+x.toFixed(1)),p.state,!!w.borrow?.host,S.coins,S.hearts);
  }
  console.log(begin,thrust,release,'win',S.finished,S.coins,S.deaths,!!w.borrow?.host,S.hearts);
  return {coins:S.coins,win:S.finished,dead:S.deaths,host:!!w.borrow?.host,hearts:S.hearts};
 }finally{w.dispose()}
}
const full=async(begin,thrust)=>{
 const r=await run(begin,thrust,219);
 assert(r.win&&!r.dead&&!r.host);
 if(begin===65||thrust<14)assert.equal(r.coins,8);
 if(begin===65||thrust===9)assert.equal(r.hearts,3);
};
for(const b of [30,42,48,56,60,65])await full(b,14);
for(const b of [36,40,44,48,52])for(const n of [7,8,9])await full(b,n);
const miss=await run(30,6,164);assert(!miss.win);
console.log('PASS Borrowed Wings, 21 timings and one early landing');
