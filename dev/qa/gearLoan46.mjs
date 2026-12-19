// Directed theft, damage and recovery tests with the real owners and inventory.
// Trigger a specific touch or commit without waiting for an AI approach.
// Random trickster choices are pinned to the theft branch.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {snapshotCarry,restoreCarry} from '../../src/systems/hub.js';
const {registry}=await engine();await registry.ensureAll();
const gun='base_toy_blaster',spider='volt_hack_spider',trick='cb_foe',moth='gloom_lamp_moth',candle='gloom_candle_staff';
const part=(type,pos,props={})=>({type,id:type,pos,props,scale:type==='block'?[20,1,20]:[1,1,1],rot:0,yaw:0});
const fresh=async(owner,settings={})=>{
 const parts=[part('start',[0,.15,0]),part('block',[0,-1,0])];
 if(owner)parts.push(part(owner,[0,.05,1.2],{role:'trickster',hp:4}));
 const w=await makeWorld({version:1,name:'Hands off',settings:{hero:'pip',...settings},parts});
 setInput(w,stubInput());return w;
};
const tick=(w,n=1)=>{while(n-->0){w.update(1/60);w.input.clearEdges()}};
const snap=w=>JSON.parse(JSON.stringify(snapshotCarry(w.ctx)));
const drops=(w,id=gun)=>w.entities.filter(e=>e.part.type==='gear_'+id&&e.spawned&&!e.collected&&e.alive!==false);
const detail=(e,id=gun)=>[e.has(id),e.clip(id),e.ammo(id),e.record?.(id)?.fireRate];
const steal=(w,foe)=>{
 const p=w.player,c=w.ctx;
 if(foe.part.type===trick){
  foe.rng=()=>0;foe.tele=spec=>spec.onCommit();foe.attack(p,1,c);
 }else foe.onTouch(p,c);
};
let pass=0,fail=0;
async function trial(name,owner,run,settings={}){
 const w=await fresh(owner,settings);
 try{
  const f=w.byId.get(owner),eq=w.ctx.equipment,id=owner===moth?candle:gun;
  assert(eq.give(id,{tune:{tuneShots:true,shotRate:2,shotClip:.5}}));
  eq.useAmmo(id);eq.useAmmo(id);
  const before=detail(eq,id);
  await run(w,f,eq,before,id);
  assert(!w._pErr&&!w.entities.some(e=>e._errd));
  console.log('PASS',owner,name);pass++;
 }catch(e){console.error('FAIL',owner,name,e.message,e.stack?.split('\n').filter(s=>s.includes('gearLoan')).at(0));fail++}
 finally{w.dispose()}
}
for(const owner of [trick,spider,moth]){
 await trial('locked gear stays put',owner,(w,f,e,original,id)=>{
  e.lock(id);steal(w,f);assert.deepEqual(detail(e,id),original);assert(!f.stolen&&!f.hasLamp);
 });
 await trial('no duplicate on removal',owner,(w,f,e,original,id)=>{
  steal(w,f);assert(!e.has(id));assert.equal(drops(w,id).length,0);
  w.despawn(f);tick(w);assert.deepEqual(detail(e,id),original);assert.equal(drops(w,id).length,0);
 });
 await trial('deactivation releases the owner',owner,(w,f,e,original,id)=>{
  steal(w,f);assert(!e.has(id));w.setEntityActive(f,false,{fx:false});tick(w,3);
  assert.deepEqual(detail(e,id),original);assert(!f.stolen&&!f.hasLamp);w.setEntityActive(f,true,{fx:false});
  w.despawn(f);assert.deepEqual(detail(e,id),original);
 });
 await trial('travel during a theft retains exactly one item',owner,async(w,f,e,original,id)=>{
  steal(w,f);assert(!e.has(id));const state=snap(w),to=await fresh();
  try{
   restoreCarry(to.ctx,state);assert.deepEqual(detail(to.ctx.equipment,id),original);
   restoreCarry(to.ctx,state);assert.deepEqual(detail(to.ctx.equipment,id),original);
  }finally{to.dispose()}
 });
}
await trial('one successful hit before defeat returns the weapon once',trick,(w,f,e,original)=>{
 steal(w,f);assert(!e.has(gun));assert.equal(drops(w).length,0);
 f.onHit({kind:'shot',damage:1,from:w.player},w.ctx);assert(f.hp>0);assert.deepEqual(detail(e),original);
 f.onDeath();assert.deepEqual(detail(e),original);assert.equal(drops(w).length,0);
});
await trial('seizes only one hand at a time',trick,(w,f,e,original)=>{
 e.give('gallery_smg');e.select(0);steal(w,f);assert(e.has('gallery_smg'));steal(w,f);assert(e.has('gallery_smg'));
 f.onDeath();assert.deepEqual(detail(e),original);
});
await trial('three-second timeout, no new rounds',spider,(w,f,e,original)=>{
 steal(w,f);assert(!e.has(gun));f.pos.z=8;f.speed=0;tick(w,165);assert(!e.has(gun));tick(w,24);
 assert.deepEqual(detail(e),original);f.giveBack();assert.deepEqual(detail(e),original);
});
await trial('new hand stays equipped when full, original is collectible',spider,(w,f,e,original)=>{
 steal(w,f);e.give('gallery_pistol');f.giveBack();assert.equal(e.active,'gallery_pistol');
 const list=drops(w);assert.equal(list.length,1);list[0].noPickT=0;list[0].collect(w.ctx);assert.deepEqual(detail(e),original);
},{loadoutSlots:1});
await trial('recover the physical lamp once',moth,(w,f,e,original,id)=>{
 steal(w,f);assert(!e.has(id));f.onDeath();const list=drops(w,id);assert.equal(list.length,1);list[0].collect(w.ctx);
 assert.deepEqual(detail(e,id),original);w.despawn(f);assert.deepEqual(detail(e,id),original);
});
await trial('restricted middle room keeps the spare for a later compatible destination',null,async(w,f,e,original)=>{
 const middle=await fresh(null,{families:['blades']}),to=await fresh();
 try{
  restoreCarry(middle.ctx,snap(w));assert(!middle.ctx.equipment.has(gun));assert(!drops(middle).length);
  const relay=snap(middle);restoreCarry(to.ctx,relay);assert.deepEqual(detail(to.ctx.equipment),original);
 }finally{middle.dispose();to.dispose()}
});
await trial('newly acquired rounds and the held payload merge only once',spider,async(w,f,e,original)=>{
 steal(w,f);e.give(gun);assert.equal(e.clip(gun)+e.ammo(gun),96);
 const to=await fresh(),total=original[1]+original[2]+96;
 try{
  const state=snap(w);assert.equal(state.gear.ammo[gun],total);
  restoreCarry(to.ctx,state);assert.equal(to.ctx.equipment.clip(gun)+to.ctx.equipment.ammo(gun),total);
  f.giveBack();f.giveBack();assert.equal(e.clip(gun)+e.ammo(gun),total);
  assert.equal(e.record(gun).fireRate,original[3]);
  assert.deepEqual(detail(to.ctx.equipment),detail(e));
 }finally{to.dispose()}
});
await trial('a blocked item stays stowed through repeated link and JSON cycles',null,async(w,f,e,original)=>{
 const to=await fresh(null,{loadoutSlots:1}),next=await fresh();
 try{
  const hand=to.ctx.equipment;hand.give('gallery_smg');
  for(let k=0;k<5;k++)restoreCarry(to.ctx,k?snap(to):snap(w));
  assert.equal(hand.active,'gallery_smg');assert.equal(snap(to).gear.stowed.length,1);
  restoreCarry(next.ctx,snap(to));assert.deepEqual(detail(next.ctx.equipment),original);
  assert.equal(next.ctx.equipment.active,'gallery_smg');assert.equal(next.ctx.equipment.recovery.pending().length,0);
 }finally{to.dispose();next.dispose()}
});
console.log(pass,'passed,',fail,'failed');if(fail)process.exitCode=1;

