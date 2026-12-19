// Free crate on an orbital support. Let it settle long enough to sleep
// before motion starts. The material reference comes from the rendered deck.
import {engine,makeWorld} from '../lib.mjs';
import {bridge} from './bridge.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const errors=[],log=console.error;
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const move of ['still','slide','yaw','roll','tilt']){
  const level=bridge('paired',move);
  const motion=level.parts[0].props.$motion;
  if(motion)motion.delay=1.2;
  level.parts.push({id:'crate',type:'base_crate',pos:[2,4.02,-5],scale:[1,1,1],
    yaw:0,rot:0,props:{localGravity:true}});
  const w=await makeWorld(level);
  try{
   const base=w.byId.get('base'),crate=w.byId.get('crate'),marker=base._motionTilt||base.object3D;
   const local=new V(2,8,0).divide(base.scale);
   let peak=0,air=0,sleep=0,driftAt=null;
   for(let i=0;i<420;i++){
    w.update(1/60);if(i<60)continue;
    marker.updateWorldMatrix(true,true);
    const expected=local.clone().applyMatrix4(marker.matrixWorld);
    const gap=expected.distanceTo(crate.pos);
    peak=Math.max(gap,peak);
    if(!crate.body.grounded)air++;
    if(crate.asleep)sleep++;
    if(gap>.01)driftAt??={i,gap,sleep:crate.asleep,ground:crate.body.groundCollider?.owner?.id};
   }
   const ok=air===0&&peak<.01;
   console.log(JSON.stringify({move,peak,air,sleep,driftAt,ok}));
   if(!ok)process.exitCode=1;
  }finally{w.dispose()}
 }
}finally{console.error=log}
assert.deepEqual(errors,[]);
