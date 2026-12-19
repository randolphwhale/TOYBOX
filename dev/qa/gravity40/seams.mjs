// Use Input.simulateKey and the real camera/controller loop. Measure progress
// after undoing the rendered deck transform, including its nonuniform scale.
import {engine,makeWorld} from '../lib.mjs';
import {bridge} from './bridge.mjs';
import {faceAt} from './mesh.mjs';
import {assessMotion} from './trace.mjs';
import {Vector3 as V,Quaternion as Q} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const round=x=>+x.toFixed(5),degrees=180/Math.PI;
async function run(kind,move,ride,rate='60',farAway){
 const hz=+rate,stride=Math.round(hz/20),level=bridge(kind,move,ride);
 assert.ok([20,30,60,120].includes(hz));
 if(farAway)for(const part of level.parts)part.pos=part.pos.map((c,j)=>c+[215,83,-390][j]);
 const w=await makeWorld(level,{noBatch:true});
 try{
  const base=w.byId.get('base'),far=w.byId.get('far'),p=w.player,body=ride?w.byId.get('ride'):p;
  const marker=base._motionTilt||base.object3D,targets=[base.object3D,far.object3D];
  let pulses=0,air=0,lost=0,seams=0,x=0,seat=0,turn=0,camera=0,dropped=0;
  let lastAngle,lastQ,lastCamera,progress=0,lastField;
  const frames=[],surface=[],fields=[];
  w.signals.on('boarded',v=>{if(v)pulses++});
  if(ride)assert.ok(p.mount(body));
  for(let i=0;i<hz*.5;i++)w.update(1/hz);
  w.input.simulateKey('KeyW',true);
  for(let i=0;i<10*hz;i++){
   w.update(1/hz);
   if(w.input.move.z!==1)dropped++;
   for(const root of targets)root.updateWorldMatrix(true,true);
   const local=marker.worldToLocal(body.pos.clone()).multiply(base.scale);
   x=Math.max(x,Math.abs(local.x));
   const a=Math.atan2(local.z-(kind==='notch'?3.5:5),local.y-4);
   if(i)progress+=Math.atan2(Math.sin(a-lastAngle),Math.cos(a-lastAngle));
   lastAngle=a;
   const q=p.gravityFrame?.q||new Q(),cam=w.camera.camera.quaternion;
   if(i){
    turn=Math.max(turn,q.angleTo(lastQ)*degrees);
    camera=Math.max(camera,cam.angleTo(lastCamera)*degrees);
   }
   lastQ=q.clone();lastCamera=cam.clone();
   const field=p.gravityFrame?.field,b=ride?body.kb?.body||body.body:p;
   if(!b?.grounded)air++;
   if(p.dead||![base,far].includes(field)||b?.groundCollider?.owner!==field||ride&&p.mounted!==body)lost++;
   if(lastField!==field)fields.push([i,field?.id,round(local.z)]);
   lastField=field;
   const up=new V(0,1,0).applyQuaternion(q);
   const root=ride?body.object3D:p.model.root;
   const sample={t:(i+1)/hz,body:body.pos.toArray(),root:root.position.toArray(),up:up.toArray(),
     progress,modelUp:new V(0,1,0).applyQuaternion(root.quaternion).toArray(),zone:field?.id||'none'};
   frames.push(sample);
   if(Math.abs(local.z-5)<.45)seams++;
   if(i%stride===0||Math.abs(local.z-5)<.45){
    const face=faceAt(targets,body.pos,up);
    surface.push({...sample,bodyFace:face,rootFace:face});
   }
   seat=Math.max(seat,p.model.root.position.distanceTo(p.pos));
  }
  w.input.simulateKey('KeyW',false);
  const motion=assessMotion(frames,{minDuration:9.9,maxGap:1/hz,minProgress:2*Math.PI,
    limits:{retreat:.04,rootUp:.04,rootSide:.001,tiltDeg:1}});
  const mesh=assessMotion(surface,{minDuration:9.9,maxGap:stride/hz,limits:{bodyMesh:.14,rootMesh:.14}});
  const stats={...motion.stats,...mesh.stats};
  const peak=Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,v.worst?round(v.worst.value):null]));
  const joins=fields.slice(1).every(([i,id,z])=>Math.abs(z-5)<.1+(ride?36:14)/hz);
  const ok=motion.ok&&mesh.ok&&!air&&!lost&&!dropped&&seams>=4&&fields.length>=3&&x<.1&&seat<.04&&joins&&
    pulses===(kind==='rounded'?fields.length:1)&&
    turn<18*60/hz&&camera<25*60/hz;
  console.log(JSON.stringify({kind,move,ride,hz,farAway,ok,air,lost,dropped,seams,pulses,joins,fields:fields.slice(0,7),changes:fields.length-1,
    laps:round(progress/(2*Math.PI)),x:round(x),seat:round(seat),turn:round(turn),camera:round(camera),
    peak,mesh:surface.length,miss:stats.bodyMesh.missing,fail:motion.failures[0]||mesh.failures[0]}));
  return ok;
 }finally{w.dispose()}
}
const cases=process.argv.slice(2);
if(!cases.length){
 for(const kind of ['paired','rounded','notch'])for(const move of ['still','slide','roll','bank'])cases.push(kind+':'+move);
 cases.push('paired:bank:travel_trotter','rounded:roll:kart_racer','notch:bank:travel_bounder','rounded:slide:kart',
   'notch:roll::20','paired:yaw::30','rounded:tilt::120','paired:tilt::60:far','notch:bank::60:far');
}
const bad=[],log=console.error,errors=[];
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const name of cases)if(!await run(...name.split(':')))bad.push(name);
}finally{console.error=log}
assert.deepEqual(errors,[]);
assert.deepEqual(bad,[]);
