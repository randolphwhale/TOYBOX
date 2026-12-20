// Loss recovery with real solid, one-way and hazard collision checks,
// including an old coordinate-only save. No browser or game registry.
import assert from 'node:assert/strict';
import {Quaternion,Vector3 as V} from 'three';
import {CollisionWorld} from '../../src/collision/CollisionWorld.js';
import {box,hazardVolume,oneWay} from '../../src/collision/shapes.js';
import {springRecord,restPoint,lossLanding,returnFromLoss} from '../../src/kits/battle/world/recovery.js';
import {createBattleWorld} from '../../src/kits/battle/world/service.js';

const pass=name=>console.log('PASS',name);
const flat=new CollisionWorld();
const floor=flat.add(box(32,1,32,[0,-1,0]));
const waterhole={part:{type:'bt_healer',id:'pond', $pid:'brook'},pos:new V(0,0,0),yaw:0};
const player={pos:new V(8,0,0),height:1.6,radius:.4,ext:new V(1,2,3)};
const host={spawnPoint:{pos:new V(10,.05,-8),yaw:0}};
const ctx={gameInfo:{game:{id:'haven'},levelId:'jetty'},level:{name:'Pier',ext:{atlas:{current:'south'}}},player,world:flat};
const resolve=(at,springs=[waterhole])=>lossLanding(ctx,host,at,springs);
const remember=()=>springRecord(ctx,waterhole);
const spring=remember(),older={pos:[0,0,2.6],yaw:Math.PI};
assert.deepEqual(spring,{...older,scope:['haven','jetty','south'],spring:'brook'});
for(const at of [spring,older,{...older,pos:[0,.003,2.602]}]){
  const hit=resolve(at);
  assert.equal(hit.source,'spring');assert.deepEqual(hit.record,spring);
  assert.ok(hit.pos.distanceTo(new V(0,.04,2.6))<1e-6);
}
const original=structuredClone(older);
waterhole.pos.x=6;
assert.equal(resolve(older).source,'start');
assert.equal(resolve(spring).pos.x,6);
assert.deepEqual(older,original);waterhole.pos.x=0;
pass('Build 39 matching point, rounded legacy import and scoped reference after moving the same spring');

for(const other of [['new','jetty','south'],['haven','shore','south'],['haven','jetty','north']]){
  const previous=structuredClone(spring);previous.scope=other;
  assert.equal(resolve(previous).source,'start');
}
for(const invalid of [null,{},[],{...older,pos:[0,Infinity,0]},{...older,pos:[0,0,2.6,0]},{...older,yaw:0},
  {...older,pos:[3,0,2.6]},{...older,scope:null},{...spring,scope:[]},{...spring,spring:'other'},{...spring,scope:'not-an-array'}]){
  assert.equal(resolve(invalid).source,'start');
}
for(const key of ['inactive','alive']){
  waterhole[key]=key==='inactive';
  for(const at of [spring,older])assert.equal(resolve(at).source,'start');
  delete waterhole[key];
}
assert.equal(resolve(spring,[]).source,'start');
const manual=restPoint(ctx,{pos:[3,0,4],yaw:.25});
assert.equal(resolve(manual,[]).source,'spring');
ctx.gameInfo.levelId='tower';assert.equal(resolve(manual,[]).source,'start');
ctx.gameInfo.levelId='jetty';
pass('different games, levels and areas, disabled and missing owners, malformed records and manual rest points');

for(let n=0;n<360;n++){
  waterhole.yaw=n*Math.PI/180;
  const claim=remember(),copy=resolve(claim);
  assert.equal(copy.source,'spring');assert.ok(Math.cos(copy.yaw-claim.yaw)>.999999);
  assert.equal(resolve({pos:claim.pos,yaw:claim.yaw}).source,'spring');
}
waterhole.yaw=0;
pass('360 yaw angles through legacy matching and live facing');

const checkAlternative=desc=>{
  const obstacle=flat.add(desc);
  const hit=resolve(spring);
  assert.equal(hit.source,'spring');
  assert.ok(hit.pos.distanceTo(new V(0,.04,2.6))>.5,'blocked point was reused');
  flat.remove(obstacle);
};
checkAlternative(box(1,4,1,[0,0,2.6]));
checkAlternative(box(1,.25,1,[0,1.25,2.6]));
checkAlternative(hazardVolume(1,.15,1,'kill',[0,0,2.6]));
checkAlternative(box(1,.4,1,[0,0,2.6],{hazard:'spike'}));
player.height=3.2;player.radius=.8;
checkAlternative(box(1,.4,1,[0,2.5,2.6]));
player.height=1.6;player.radius=.4;
player.loadout={carry:{item:{body:{radius:.45,height:.9}}}};
checkAlternative(box(1,.3,1,[0,2.5,2.6]));
player.loadout.carry.item.rec={carry:'hand'};
checkAlternative(box(.35,.6,.3,[0,0,1.83]));
delete player.loadout;
pass('solid rail, overhead ceiling, damage sensor and floor, tall hero and carried parcels in both sockets');

const rails=flat.add(box(7,4,7,[-.1,0,0]));
ctx.game={respawnPoint:()=>({pos:new V(8,.12,1),yaw:.33})};
assert.equal(resolve(spring).source,'checkpoint');
const trap=flat.add(hazardVolume(1,1,1,'kill',[8,0,1]));
assert.equal(resolve(spring).source,'start');
floor.enabled=false;
assert.equal(resolve(spring),null);
const moving=flat.add(oneWay(3,.25,3,[10,-.25,-8]));
assert.equal(resolve(spring).source,'start');
moving.enabled=false;assert.equal(resolve(spring),null);
floor.enabled=true;flat.remove(trap);flat.remove(rails);flat.remove(moving);
delete ctx.game;
pass('fully blocked spring, current checkpoint, hazard at checkpoint, missing floor, live and disabled one-way support');

for(const axis of [new V(0,1,0),new V(0,-1,0),new V(0,0,-1),new V(0,0,1),new V(-1,0,0),new V(1,0,0)]){
  // The transformed collision queries call CollisionWorld in a local frame.
  // The live game and its real field selectors run in pets47.mjs.
  const q=new Quaternion().setFromUnitVectors(new V(0,1,0),axis),inv=q.clone().invert();
  let arrived;
  ctx.worldRef={gravity:{
    sample:()=>({q}),
    groundAt(frame,at,drop,opts){const p=at.clone().applyQuaternion(inv);return flat.groundAt(p.x,p.z,p.y,drop,opts)},
    standBlocker(frame,at,r,h,opts){return flat.standBlocker(at.clone().applyQuaternion(inv),r,h,opts)},
    arrive(p,frame){arrived=frame}
  }};
  player.mounted={};player.dismount=()=>{player.mounted=null};
  player.ext.set(1,2,3);
  const hit=resolve(spring);
  assert.equal(hit.source,'spring');returnFromLoss(ctx,hit);
  const p=player.pos.clone().applyQuaternion(inv);
  assert.ok(p.distanceTo(new V(0,.04,2.6))<1e-6);
  assert.equal(arrived.q,q);assert.ok(!player.mounted);assert.equal(player.ext.lengthSq(),0);
}
delete ctx.worldRef;
pass('six cardinal orientations on transformed collision probes, dismount and cleared impulses');

for(const path of ['legacy','moved','gone','room','level','none']){
  const fixture={...ctx,gameInfo:structuredClone(ctx.gameInfo),level:structuredClone(ctx.level),
    save:{active:true,data:{},commit(){}},game:{coins:15,addCoins(x){this.coins+=x}}};
  const p={pos:new V(7,0,8),height:1.6,radius:.4};
  delete fixture.player;
  // Skip only stage rendering. The real service, engine, XP and loss path
  // remain active with the player available from the first command.
  const b=createBattleWorld(fixture,host);
  b.givePet('tumblet',3);
  b.register('healer',waterhole);
  if(path==='legacy')b.store.heal=structuredClone(older);
  else if(path!=='none')b.healParty({spring:waterhole});
  if(path==='moved')waterhole.pos.x=4;
  if(path==='gone')waterhole.inactive=true;
  if(path==='level')fixture.gameInfo.levelId='cave';
  if(path==='room')fixture.level.ext.atlas.current='north';
  b.autoPick=(s,legal)=>{fixture.player=p;return legal.find(a=>a.type==='move')};
  const result=await b.start({party:[{species:'heximp',level:45}],name:'Coach',ai:3});
  assert.equal(result.outcome,'lose');
  assert.equal(fixture.game.coins,5);assert.ok(b.store.party.every(p=>p.hp>0));
  if(path==='legacy'||path==='moved'){
    assert.ok(p.pos.distanceTo(new V(waterhole.pos.x,.04,2.6))<1e-6);
    assert.deepEqual(fixture.save.data.battle.heal,remember());
  }else assert.ok(p.pos.distanceTo(new V(10,.04,-8))<1e-6);
  b.dispose();waterhole.pos.x=0;delete waterhole.inactive;
}
pass('six actual trainer losses recover pets and subtract coins once with a local spring or a safe fallback');
