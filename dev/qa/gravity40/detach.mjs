// Inherit measured material velocity once, release in the air, land, then
// ride again. Negative controls explicitly disable carry on a flat deck.
import {engine,makeWorld} from '../lib.mjs';
import {bridge} from './bridge.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const hz=120,rounded=x=>+x.toFixed(5);
async function run(kind,move,carry){
 const level=bridge(kind,move);
 level.parts[0].props.$motion.carry=carry;
 if(!carry&&move==='slide')level.parts[0].props.$motion.pts=[[0,0,0],[2.5,0,0]];
 level.parts[2].pos=[1.25,4.06,-5];
 const w=await makeWorld(level);
 try{
  const p=w.player,base=w.byId.get('base'),marker=base._motionTilt||base.object3D;
  const tick=()=>{w.update(1/hz);marker.updateWorldMatrix(true,false)};
  const local=new V(1.25,8,0).divide(base.scale);
  const anchor=()=>local.clone().applyMatrix4(marker.matrixWorld);
  for(let n=0;n<.5*hz;n++)tick();
  const start=p.pos.clone();
  let was=anchor();
  for(let n=0;n<hz;n++){was=anchor();tick()}
  const material=anchor().sub(was).multiplyScalar(hz);
  const drift=p.pos.distanceTo(anchor()),walk=p.pos.distanceTo(start);
  if(!carry){
   const ok=p.grounded&&!p.body._carried&&walk<.001&&drift>.2;
   console.log(JSON.stringify({kind,move,carry,ok,walk:rounded(walk),drift:rounded(drift)}));
   return ok;
  }
  const up=new V(0,1,0).transformDirection(marker.matrixWorld);
  w.input.simulateKey('Space',true);tick();
  const lift=p.vel.dot(up),expected=p._t.jumpVel+Math.max(0,material.dot(up));
  const side=p.vel.clone().sub(material).projectOnPlane(up).length();
  let peak=0,air=0,locked=0,landed=false,recapture=0;
  for(let n=0;n<2.5*hz;n++){
   if(n===18)w.input.simulateKey('Space',false);
   tick();
   if(!p.grounded){
    air++;
    if(p.body._carried)locked++;
    const local=marker.worldToLocal(p.pos.clone()).multiply(base.scale);
    peak=Math.max(peak,local.y-8);
   }else if(air){
    landed=true;
    if(p.body._carried)recapture++;
   }
  }
  const ok=drift<.002&&Number.isFinite(lift)&&Math.abs(expected-lift)<1&&side<.35&&
    air>hz*.22&&peak>.8&&!locked&&landed&&recapture>30&&!p.dead;
  console.log(JSON.stringify({kind,move,carry,ok,walk:rounded(walk),drift:rounded(drift),
   lift:rounded(lift),expected:rounded(expected),side:rounded(side),air,peak:rounded(peak),locked,landed,recapture}));
  return ok;
 }finally{w.dispose()}
}
const bad=[],log=console.error,errors=[];
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const kind of ['paired','rounded'])for(const move of ['slide','yaw','roll','bank','tilt']){
  if(!await run(kind,move,true))bad.push([kind,move]);
  if(['slide','yaw'].includes(move)&&!await run(kind,move,false))bad.push([kind,move,'free']);
 }
}finally{console.error=log}
assert.deepEqual(errors,[]);
assert.deepEqual(bad,[]);
