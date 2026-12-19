import {trialLevel} from '../../src/parts/orbitTrials.js';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,up=new V(0,1,0);
for(const shape of ['moon','column']){
 const type='meadow_boss_strawgantua';
 const w=await makeWorld(trialLevel(type,shape)),p=w.player;
 setInput(w,stubInput());p.invincible=true;
 const run=n=>{while(n-->0)w.update(1/60)};
 for(let j=0;j<360&&!w.entities.some(x=>x.shape==='pillar');j++)run(1);run(16);
 const towers=w.entities.filter(x=>x.shape==='pillar');
 console.log(shape,towers.length);
 assert.equal(towers.length,3);
 for(const t of towers){
  const n=t.pos.clone();if(shape==='column')n.y=0;
  assert(Math.abs(n.length()-16)<.001);
  n.normalize();
  assert(n.dot(up.clone().applyQuaternion(t.object3D.quaternion))>.9999);
  p.pos.copy(t.pos).addScaledVector(n,t.part.props.h+.5);p.vel.set(0,0,0);
  run(20);
  const h=p.pos.clone().sub(t.pos).dot(n);
  console.log(t.part.props.h,h,p.grounded);
  assert(p.grounded&&Math.abs(h-t.part.props.h)<.06);
 }
 const t=towers[0],m=t.arenaMark;
 m.field.pos.z+=.1;m.field.yaw+=.05;
 run(2);
 assert(t.pos.distanceTo(m.offset.clone().applyAxisAngle(up,.05).add(m.field.pos))<.001);
 assert(t.object3D.quaternion.angleTo(m.base.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(up,.05)))<.001);
 console.log('support translation and yaw passed');
 w.dispose();
}
