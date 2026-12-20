// Pickup, drop, loan, carry and live batting use the same sparse adjustment.
import assert from 'node:assert/strict';
import {test,finish,part,bat,racket,registry} from './core.mjs';
import {allWeapons,getWeapon} from '../../../src/systems/api.js';
import {weaponInfo} from '../../../src/systems/weapons.js';
import {gearSettings} from '../../../src/systems/gearTuning.js';
import {snapshotCarry,restoreCarry} from '../../../src/systems/hub.js';

const tuned={tuneReturns:true,batDirection:'crosshair',batWindow:.1,batSpeed:1.5,batGuide:false,batSignal:'Crack'};
const level=(id,props,first=false)=>({version:1,name:'Batting cage',settings:{},
 ext:{view:{preset:first?'first':'free'}},parts:[
 part('start',[0,.1,0]),part('block',[0,-2,0],[45,2,45]),part('gear_'+id,[0,.1,0],[1,1,1],props)]});
const eligible=allWeapons().filter(rec=>weaponInfo(rec).family==='bats'&&rec.kind==='melee');
await test('actual inspector fields across the registry',bat,()=>{
 assert.equal(eligible.length,19);
 for(const rec of allWeapons()){
  const def=registry.getDef('gear_'+rec.id);
  assert(def,rec.id);
  const fields=def.props,want=eligible.includes(rec);
  assert.equal(!!fields.tuneReturns,want,rec.id);
  if(!want){assert.equal(gearSettings(rec,tuned),undefined,rec.id);continue;}
  assert.equal(fields.tuneReturns.default,false);assert(!fields.tuneShots);
  for(const name of Object.keys(tuned).slice(1)){
   assert(fields[name],rec.id+' '+name);
   assert(!fields[name].showIf({props:{}}));
   assert(fields[name].showIf({props:tuned}));
  }
 }
});
await test('malformed and default settings',bat,()=>{
 const rec=getWeapon(bat);
 assert.equal(gearSettings(rec,{...tuned,tuneReturns:1}),undefined);
 assert.deepEqual(gearSettings(rec,{...tuned,batSignal:{},batDirection:'backwards',batWindow:Infinity,batSpeed:'5',batGuide:'0'}),{tuneReturns:true});
 assert.deepEqual(gearSettings(rec,{...tuned,batSignal:'  Crack ',batWindow:7,batSpeed:-1}),{...tuned,batWindow:.18,batSpeed:.5});
 assert.deepEqual(gearSettings(rec,{...tuned,batSignal:'',batWindow:-7,batSpeed:8,batDirection:'normal',batGuide:true}),{tuneReturns:true,batSpeed:2});
});
for(const {id} of eligible){
 await test('stand, play, drop and travel '+id,id,({c,p,w,eq,fire,tap,tick,dummy,events})=>{
  const base=getWeapon(id);assert.equal(base.batWindow,undefined);
  assert.deepEqual(eq.tune(id),tuned);assert.equal(eq.activeRec.batSpeed,tuned.batSpeed);
  assert.equal(eq.activeRec.combo[0].damage,base.combo[0].damage);
  const s=fire(dummy(),{t:0,z:1.14});tap();tick(14);
  assert(s.owner===p,'missed early shot');assert.equal(c.signals.count('Crack'),2);
  assert.equal(events.find(e=>e.name==='batted')?.weapon,id);
  assert.equal(eq.dropActive(),id);
  const drop=w.entities.find(e=>e.part.type==='gear_'+id&&e.spawned&&!e.collected);
  assert(drop);assert.deepEqual(gearSettings(base,drop.part.props),tuned);
  drop.noPickT=0;drop.collect(c);assert.deepEqual(eq.tune(id),tuned);
  const saved=JSON.parse(JSON.stringify(snapshotCarry(c)));eq.reset();restoreCarry(c,saved);
  assert.deepEqual(eq.tune(id),tuned);assert.equal(eq.activeRec.batWindow,.1);
  const owner={};assert(eq.recovery.takeBy(owner));assert.equal(owner.stolen,id);
  assert.equal(eq.recovery.release(owner),'hand');assert.deepEqual(eq.tune(id),tuned);
  assert(eq.give(id));assert.deepEqual(eq.tune(id),tuned);
  assert(eq.give(id,{tune:{tuneReturns:true}}));
  assert.deepEqual(eq.tune(id),{tuneReturns:true});assert.equal(eq.activeRec.batSpeed,undefined);
  assert.equal(base.batWindow,undefined);
 },{level:level(id,tuned)});
}
for(const id of [bat,racket])for(const direction of ['normal','thrower','crosshair']){
 await test('aim '+direction+' '+id,id,({p,f,tick,down,tap,dummy,fire})=>{
  f.pitch=f.yaw=0;tick(2);
  const source=dummy(3,7),other=dummy(0,7);
  if(direction==='thrower')down(16,'aim');
  const s=fire(source,{t:.13});tap();tick(44);
  assert(s.owner===p);assert.equal(!!source.tape.length,direction!=='crosshair','sender');
  assert.equal(!!other.tape.length,direction==='crosshair','centre');
 },{first:true,level:level(id,{...tuned,batDirection:direction},true)});
}
for(const enabled of [true,false]){
 const cfg={...tuned,tuneReturns:enabled};
 for(const [name,t,z] of [['early',0,.84],['late',.30,undefined]]){
  await test(name+' '+(enabled?'widened':'stock'),bat,({p,tick,tap,dummy,fire,c})=>{
   const s=fire(dummy(),{t,z});tap();tick(32);
   assert.equal(s.owner===p,enabled);assert.equal(c.signals.count('Crack'),enabled?2:0);
  },{level:level(bat,cfg)});
 }
}
for(const scale of [.5,1,2]){
 await test('speed multiplier '+scale,bat,({p,c,fire,dummy,tap,events})=>{
  const source=dummy(),shots=[-.1,.1].map(x=>fire(source,{t:0,x,z:1.5,speed:10}));
  tap();
  assert.equal(events.find(e=>e.name==='batted')?.n,2);
  assert.equal(c.signals.count('Crack'),2,'one pulse per volley');
  for(const s of shots){
   assert(s.owner===p);assert(Math.abs(s.body.vel.length()-12*scale)<.02,s.body.vel.length());
  }
 },{level:level(bat,{...tuned,batSpeed:scale})});
}
for(const [id,z] of [['fold_paper_fan',3],['gulch_prospector_pan',.7]]){
 for(const rear of [false,true]){
  await test('near guard '+id+' '+(rear?'behind':'front'),id,({p,c,fire,dummy,tap,tick})=>{
   const e=dummy(),s=fire(e,{t:0,z:rear?-z:z,v:[0,0,rear?1:-1],speed:10});
   tap();tick(18);
   assert.equal(s.owner===p,!rear);assert.equal(c.signals.count('Crack'),rear?0:2);
   if(!rear)assert(Math.abs(s.body.vel.length()-18)<.02,s.body.vel.length());
  },{level:level(id,{...tuned,batWindow:0})});
 }
}
finish();
