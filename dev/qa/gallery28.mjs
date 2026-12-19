import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const guns=registry.allDefs().filter(d=>d.id.startsWith('gear_gallery_'));
assert.equal(guns.length,13);
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,rot:0,yaw:0,props});
for(const d of guns){
 const w=await makeWorld({name:'Range',version:1,ext:{view:{preset:'first',injury:true,recovery:3}},parts:[part('start',[0,0,0]),part('block',[0,-2,0],[15,2,20]),part(d.id,[0,0,0])],settings:{}});
 try{
  const p=w.player,i=stubInput();setInput(w,i);
  const go=n=>{while(n-->0){w.update(1/60);i.clearEdges()}};
  go(20);
  const g=w.game,eq=w.ctx.equipment,f=w.ctx.firstPerson;
  assert.ok(f.active);assert.equal(g.recovery,3);
  assert.equal(eq.active,d.weaponId);
  const start=eq.clip(eq.active);
  i.attack.pressed=i.attack.held=true;go(1);i.attack.held=false;
  const shots=w.entities.filter(e=>e.isProjectile);
  console.log(d.id,shots.length,eq.clip(eq.active),f.yaw,f.pitch);
  assert.equal(shots.length,eq.activeRec.pellets);assert.equal(eq.clip(eq.active),start-1);
  assert.ok(shots.every(e=>e.body.vel.z>0));
  go(12);g.damage(10);assert.equal(g.hearts,1);g.heal();assert.equal(g.wound,0);
  g.damage(1);go(190);assert.equal(g.wound,0);assert.equal(g.hearts,g.maxHearts);
  g.damage();g.damage();assert.equal(g.hearts,0);
 }finally{w.dispose()}
}
