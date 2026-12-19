import {makeWorld,engine} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();
const defs=registry.allDefs().filter(d=>d.props?.lightMode&&d.homeFurniture||d.props?.impactCount||d.props?.supplyCount||d.props?.pickupMode&&d.id.startsWith('kart_'));
const counts={};
for(let i=0;i<defs.length;i+=32){
 const group=defs.slice(i,i+32);
 const parts=['start','block',...group.map(d=>d.id)].map((type,k)=>({type,id:type,rot:0,yaw:0,pos:[k*4,2,3],scale:[1,1,1],props:{lightMode:'channel',lightChannel:'test',supplyCount:2,refillTime:.5,impactCount:2,impactAction:'return home',pickupMode:'player',activationChannel:'test'}}));
 const w=await makeWorld({settings:{},parts,version:1,name:'Control checks'});
 const ctx=w.ctx;
 for(const d of group){
  const e=w.byId.get(d.id);assert.ok(e,d.id);ctx.signals.set('test',false);
  let kind;
  if(d.homeFurniture){
    kind='lamps';const c=ctx.kits.home.ctl.get(e);c.tick(.1);assert.equal(c.on,false,d.id);
    ctx.signals.set('test',true);c.tick(.1);assert.equal(c.on,true,d.id);
    assert.equal(c.interact,null);
  }else if(d.props.supplyCount){
    kind='stands';assert.ok(e.stock,d.id);
    let taken=0;e.onCollect=()=>taken++;ctx.player.pos.copy(e.pos);
    const collect=Object.getPrototypeOf(Object.getPrototypeOf(e)).collect;
    collect.call(e,ctx);assert.equal(taken,1,d.id);
    for(let k=0;k<40;k++)e.update(1/60,ctx);
    assert.ok(!e.collected && e.spinNode.visible && !e.canCollect(ctx),d.id);
    ctx.player.pos.x+=100;e.update(.01,ctx);assert.ok(e.canCollect(ctx),d.id);
    collect.call(e,ctx);assert.equal(taken,2,d.id);
    e.update(.6,ctx);assert.ok(e.collected,d.id);
  }else if(d.props.impactCount){
    kind='props';e.pos.x+=2;e._impact(8);e._impact(8);assert.equal(e.impactTally,1);
    e.update(.13,ctx);e._impact(8);e.update(.01,ctx);assert.ok(e.pos.equals(e.home),d.id);
  }else{
    kind='kart';e.update(.01,ctx);assert.ok(!e.object3D.visible,d.id);
    ctx.signals.set('test',true);e.update(.01,ctx);assert.ok(e.object3D.visible,d.id);
  }
  counts[kind]=(counts[kind]||0)+1;
 }
 w.dispose();
}
console.log(counts);
