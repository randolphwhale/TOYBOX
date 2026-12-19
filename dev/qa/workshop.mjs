import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry:r,kit,THREE}=await engine();
const {SPECIES_LIST}=await import('../../src/kits/battle/data/species.js');
const part=(type,props={},scale=[1,1,1])=>({id:type,type,pos:[0,0,0],scale,props,rot:0,yaw:0});
const world=(p)=>makeWorld({version:1,name:'custom',settings:{},parts:[{...part('start'),pos:[0,4,-18]},p]},{noBatch:true});
import {pattern} from '../../src/editor/Pattern.js';
import {terrainOptions,setMakerClock} from '../../src/parts/makerOptions.js';
const tile=part('grass_block'),spec={count:4,shape:'Ring',heading:0,spacing:2,rise:1,turn:30,swing:2,orient:true,columns:2};
for(const shape of ['Ring','Grid','Arc','Line','Zigzag','Wave']){
 const points=pattern([tile,{...tile,pos:[2,0,0]}],{...spec,shape});
 assert.equal(points.length,8);
 for(let i=0;i<8;i+=2){
   const [x,y,z]=points[i].pos,[a,,b]=points[i+1].pos;
   assert.equal(y,i/2);assert.ok(Math.abs(Math.hypot(x-a,z-b)-2)<.002);
 }
}
assert.deepEqual(pattern([tile],spec).map(p=>p.rot),[0,1,2,3]);
const base=r.getDef(tile.type).colliders(tile),orig=structuredClone(base);
for(const [footing,key,expected]of [['ice','ice',true],['spring','bouncy',13],['moving belt','conveyor',[0,-4]]]){
 const p=part(tile.type,{footing,launchSpeed:13,beltSpeed:-4,kartGrip:'mud',passage:'one way'});
 const [c]=terrainOptions(p,base);
 assert.deepEqual(c.flags[key],expected);assert.ok(c.flags.oneWay);assert.equal(c.flags.kartGrip,'mud');
 const w=await world(p);assert.ok(w.byId.get(tile.id));w.dispose();
}
assert.equal(terrainOptions(part(tile.type,{passage:'scenery'}),base).length,0);
assert.deepEqual(base,orig);
const def=r.allDefs().find(d=>d.props?.contactRule&&d.props.playRate),actor={isActor:true,contactDamage:2};
setMakerClock(actor,def,{contactRule:'harmless',startDelay:3,wakeRange:5,playRate:.5});
assert.deepEqual(actor.makerClock,{rate:.5,delay:3,range2:25});assert.equal(actor.contactDamage,0);
console.log('PASS repeat geometry, terrain variants, actor options');
for(const contactRule of ['armoured','springboard','stompable']){
 const p=part('enemy_spiky',{contactRule,stompLift:17,armourDamage:3});
 const w=await world(p),hero=w.player,a=w.byId.get(p.id);
 hero.pos.copy(a.pos);hero.pos.y+=a.body.height-.05;hero.vel.y=-1;
 let lifted=0,damage=0;hero.bounce=v=>lifted=v;hero.hurt=v=>damage=v;
 w._actorContacts(hero);
 assert.equal(lifted,contactRule==='armoured'?0:17);assert.equal(damage,contactRule==='armoured'?3:0);
 if(contactRule==='stompable')assert.ok(a.dead||a.dying||!a.alive);
 w.dispose();
}
console.log('PASS Prickle overrides for armour, springboard and stomp');
for(const how of ['touch','in air','on ground','spin','display only']){
 const p=part('gem',{takeWhen:how,worth:37,rewardSignal:'A'});
 const w=await world(p),a=w.byId.get(p.id),hero=w.player;
 const start=w.game.coins;
 hero.grounded=how==='in air';a.collect(w.ctx);
 assert.equal(a.collected,how==='touch');
 if(how!=='display only'){
  hero.grounded=how==='on ground';if(how==='spin')hero.state='spin';
  a.collect(w.ctx);a.collect(w.ctx);
  assert.ok(a.collected);assert.equal(w.game.coins-start,37);assert.ok(w.ctx.signals.get('A'));
 }
 w.dispose();
}
console.log('PASS reward conditions, exactly-once gem value and collection signal');
for(const plane of ['Top','Front','Side']){
 const pts=pattern([{...tile,pos:[10,2,6]}],{...spec,count:16,rise:0,plane,shape:'Orbit',radius:8});
 const center=plane==='Top'?[10,2,-2]:[10,-6,6];
 for(const p of pts)assert.ok(Math.abs(Math.hypot(...p.pos.map((v,i)=>v-center[i]))-8)<.001);
 assert.equal(new Set(pts.map(p=>p.pos.join(','))).size,16);
}
console.log('48 orbit placements verified');
