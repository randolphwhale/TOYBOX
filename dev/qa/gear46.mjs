// In-world gear, stock and travel. Run under Node using the complete registry.
// A fixture gives starting positions and can force a contact or a shot. Ammo,
// transfer, thresholds, stock, events and drops all use production paths.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {getWeapon,allWeapons} from '../../src/systems/api.js';
import {snapshotCarry,restoreCarry} from '../../src/systems/hub.js';
import {weaponInfo} from '../../src/systems/weapons.js';

const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const gun='base_toy_blaster',second='gallery_pistol',pack='base_jetpack',shade='base_umbrella',water='base_water_pistol';
const label='gear_'+gun;
const part=(type,pos,props={},id=type)=>({type,pos,props,id,scale:[1,1,1],rot:0,yaw:0});
const fresh=async({settings={},props={},balance={},parts=[],stand=true}={})=>{
 const w=await makeWorld({version:1,name:'Equipment transfers',settings:{killY:-50,...settings},ext:{balance},
  parts:[part('start',[0,.1,0]),part('block',[0,-1,0],{},'floor'),...(stand?[part(label,[0,0,0],props,'stand')]:[]),...parts].map(p=>p.id==='floor'?{...p,scale:[24,1,24]}:p)});
 setInput(w,stubInput());return w;
};
const counts=(eq,id=gun)=>[eq.clip(id),eq.ammo(id)];
const ticks=(w,n)=>{while(n-->0){w.update(1/60);w.input.clearEdges()}};
const transfer=w=>JSON.parse(JSON.stringify(snapshotCarry(w.ctx)));
let fails=0,passes=0;
async function check(name,opts,fn){
 let w;
 try{
  w=await fresh(opts);const {ctx:c,player:p}=w,eq=c.equipment,stand=w.byId.get('stand');
  await fn(w,c,eq,stand,p);
  assert(!w._pErr&&!w.entities.some(e=>e._errd));
  console.log('PASS',name);passes++;
 }catch(e){console.error('FAIL',name,e.message,e.stack?.split('\n').filter(s=>s.includes('gear46')).at(0));fails++}
 finally{w?.dispose()}
}
const getDrop=(w,id=gun)=>w.entities.find(e=>e.part.type==='gear_'+id&&e.spawned&&e.alive!==false&&!e.collected);
const tune={tuneShots:true,shotDamage:2,shotCapacity:.5,shotClip:.5,shotReload:.8,shotRate:2};
await check('rejected family leaves no rounds or magazine',{settings:{families:['blades']}},(w,c,e)=>{
 assert.equal(e.give(gun),false);assert.deepEqual(counts(e),[0,Infinity]);assert(!e.has(gun));assert.equal(e.useAmmo(gun),false);
});
await check('refused physical pickup retains its two supplies and signal',{settings:{families:['blades']},props:{supplyCount:2,rewardSignal:'Met'}},(w,c,e,s)=>{
 ticks(w,20);assert(!s.collected);assert.equal(s.stock.left,2);assert(!w.signals.get('Met'));
 e.families=null;ticks(w,15);assert(s.collected);assert.equal(s.stock.left,1);assert(w.signals.get('Met'));
 assert.deepEqual(counts(e),[12,84]);
});
await check('locking blocks hand swaps and removal until unlocked',{stand:false},(w,c,e)=>{
 e.give(gun);e.give(second);e.select(0);e.lock(gun);e.select(1);assert.equal(e.active,gun);
 e.cycle();assert.equal(e.active,gun);assert.equal(e.dropActive(),null);assert.equal(e.give(second),false);assert.deepEqual(counts(e,second),[12,84]);
 e.lock(gun,false);e.cycle();assert.equal(e.active,second);
});
await check('locked back slot and finite hand slot refuse without mutation',{settings:{loadoutSlots:1},stand:false},(w,c,e)=>{
 e.give(gun);e.give(pack);e.lock(pack);e.lock(gun);const before=e.version;
 assert.equal(e.give(second),false);assert.deepEqual(counts(e,second),[0,Infinity]);assert.equal(e.give(shade),false);
 assert.equal(e.version,before);assert.equal(e.active,gun);assert.equal(e.back,pack);assert(!getDrop(w,pack));
});
await check('removing earlier hand preserves active ID',{stand:false},(w,c,e)=>{
 e.give(gun);e.give(second);e.give('gallery_smg');e.select(1);e.lock(second);e.remove(gun);assert.equal(e.active,second);
});
await check('one slot preserves level gear and refuses arrivals without spawning drops',{settings:{loadoutSlots:1},stand:false},(w,c,e)=>{
 e.give(gun);restoreCarry(c,{gear:{list:[second],active:0,ammo:{[second]:7}}});
 assert.deepEqual(e.list,[gun]);assert(!getDrop(w));assert(!e.has(second));
});
await check('stand adjustments are local and drop reclaims exact count',{balance:{reserve:.5,mag:.5,rate:1.5,shot:.75},props:tune},(w,c,e,s)=>{
 ticks(w,8);assert(s.collected);assert.deepEqual(counts(e),[3,21]);assert.equal(e.activeRec.fireRate,getWeapon(gun).fireRate*3);
 assert.equal(e.activeRec.shotScale,1.5);assert.equal(getWeapon(gun).clip,12);
 e.useAmmo(gun);e.useAmmo(gun);assert.equal(e.dropActive(),gun);const d=getDrop(w);assert(d);assert.equal(d.part.props.tuneShots,true);
 assert.deepEqual(counts(e),[0,Infinity]);d.noPickT=0;d.collect(c);assert.deepEqual(counts(e),[1,21]);assert.equal(e.activeRec.shotScale,1.5);
});
await check('same weapon retunes, keeps surplus, resets only on explicit request',{stand:false},(w,c,e)=>{
 e.give(gun);assert(e.give(gun,{tune}));assert.deepEqual(counts(e),[6,138]);
 assert(e.give(gun));assert.deepEqual(counts(e),[6,186]);assert.equal(e.activeRec.fireRate,getWeapon(gun).fireRate*2);
 e.give(gun,{tune:{tuneShots:true}});assert.deepEqual(counts(e),[6,282]);assert.equal(e.activeRec.clip,12);
 e.reload(gun);assert.deepEqual(counts(e),[12,276]);
});
await check('empty magazine, low total and zero stay exact on old and new links',{stand:false},(w,c,e)=>{
 for(const n of [0,1,7,63]){e.reset();restoreCarry(c,{gear:{list:[gun],active:0,ammo:{[gun]:n}}});assert.deepEqual(counts(e),[Math.min(n,12),Math.max(0,n-12)])}
 e.reset();e.give(gun);for(let i=0;i<12;i++)e.useAmmo(gun);
 const snap=transfer(w);e.reset();restoreCarry(c,snap);assert.deepEqual(counts(e),[0,84]);assert(e.canReload(gun));
});
await check('area scales rebuild from stock, never rescale saved rounds',{balance:{mag:2,rate:2},stand:false},async(w,c,e)=>{
 e.give(gun,{tune});e.useAmmo(gun);e.useAmmo(gun);
 const snap=transfer(w),to=await fresh({balance:{mag:.5,rate:.5},stand:false});
 try{
  const receiving=to.ctx.equipment;restoreCarry(to.ctx,snap);assert.deepEqual(counts(receiving),[3,43]);
  assert.equal(receiving.activeRec.fireRate,getWeapon(gun).fireRate);
  restoreCarry(to.ctx,snap);assert.deepEqual(counts(receiving),[3,43]);
  e.reset();restoreCarry(c,transfer(to));assert.deepEqual(counts(e),[3,43]);assert.equal(e.activeRec.clip,12);
 }finally{to.dispose()}
});
await check('auto replacement forgets old state and conserves dropped rounds',{settings:{loadoutSlots:1},stand:false},(w,c,e)=>{
 e.give(gun);e.useAmmo(gun);e.useAmmo(gun);e.give(second);
 assert.deepEqual(counts(e),[0,Infinity]);const drop=getDrop(w);assert(drop);drop.noPickT=0;drop.collect(c);
 assert.equal(e.active,gun);assert.deepEqual(counts(e),[10,84]);assert.deepEqual(counts(e,second),[0,Infinity]);assert(getDrop(w,second));
});
await check('unlimited reserve preserves spent magazine through JSON',{stand:false},(w,c,e)=>{
 e.give(water);e.useAmmo(water);const expected=counts(e,water),snap=transfer(w);e.reset();restoreCarry(c,snap);assert.deepEqual(counts(e,water),expected);
});
await check('no negative ammo or malformed imported totals',{stand:false},(w,c,e)=>{
 e.give(gun);e.addAmmo(gun,-999);e.addAmmo(gun,NaN);assert.deepEqual(counts(e),[12,0]);
 const bad={gear:{list:[gun],active:0,ammo:{[gun]:'NaN'}}};restoreCarry(c,bad);assert.deepEqual(counts(e),[12,0]);
});
await check('every registered item stays independent of the next world',{stand:false},(w,c,e)=>{
 const totals={};
 for(const base of allWeapons()){
  const id=base.id,original=[base.clip,base.ammo,base.fireRate],family=weaponInfo(base).family;
  e.reset();assert(e.give(id,{tune}),id);assert(e.has(id));const record=e.record(id);
  assert.deepEqual([base.clip,base.ammo,base.fireRate],original);
  assert.equal(e.clip(id)+e.ammo(id),record.ammo,id);
  const snap=transfer(w),rounds=counts(e,id);e.reset();restoreCarry(c,snap);assert(e.has(id),id);assert.deepEqual(counts(e,id),rounds,id);
  totals[family]=(totals[family]||0)+1;
 }
 console.log('inventory',allWeapons().length,totals);
});
console.log(passes,'passed,',fails,'failed');if(fails)process.exitCode=1;

