// Clockwork tangents and scripted patrol independence. Compare each actor to
// a second, static world at the same clock time in rendered deck coordinates.
import {engine,makeWorld,stubInput,setInput} from '../lib.mjs';
import {Vector3 as V,Quaternion as Q} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const part=(id,type,pos,props={},scale=[1,1,1],yaw=0)=>({id,type,pos,props,scale,yaw,rot:0});
const decks={
  shell:['block',[0,-4,0],{wrapGravity:true,wrapEnemies:true},[8,8,8],[1,4,.5]],
  rounded:['block',[0,-4,0],{surfaceMoon:true,enemies:true},[8,8,8],[1,4,.5]],
  ribbon:['gravity_ribbon',[0,-2,0],{path:'eight',enemies:true},[1,1,1],[0,2,0]],
  planet:['gravity_planet',[0,-8,0],{enemies:true},[1,1,1],[0,8,0]],
  side:['gravity_planet',[0,-16,0],{enemies:true},[2,2,2],[16,0,0]],
};
const ai={
 circle:{mode:'circle',period:2.5,radius:1.2},pace:{mode:'pace',range:1.5,speed:2},
 sentry:{mode:'sentry',period:3,arc:120},path:{mode:'path',pts:[[0,0,0],[1,0,1.4],[-1,0,2]],speed:2},
};
const motion={roll:{kind:'spin',axis:'x'},tilt:{kind:'spin',axis:[1,1,.3]},
  yaw:{kind:'spin',axis:'y'},slide:{kind:'line',pts:[[0,0,0],[2,1.5,1]],mode:'pingpong',ease:'smooth'}};
async function world(key,mode,move){
 const [type,pos,props,scale,origin]=decks[key];
 const spec=move?{$motion:{...motion[move],period:6,delay:.5}}:{};
 const actor=mode==='clock'?part('a','carni_cw_steamroller',origin,{shape:'line',length:6,repeat:'pingpong',speed:2},[1,1,1],37)
  :part('a','enemy_walker',origin,{$ai:{...ai[mode],aggro:'never'}},[1,1,1],32);
 const w=await makeWorld({name:'Timing test',version:1,settings:{killY:-70},parts:[
  part('base',type,pos,{...props,...spec},scale),actor,
  part('pedestal','block',[-25,-1,0],{},[3,1,3]),part('spawn','start',[-25,.1,0])
 ]});
 setInput(w,stubInput());
 return w;
}
const fwd=e=>new V(Math.sin(e.yaw),0,Math.cos(e.yaw)).applyQuaternion(e.gravityFrame?.q||new Q());
const round=x=>+x.toFixed(5);
async function run(key,mode,move){
 const a=await world(key,mode),b=await world(key,mode,move);
 try{
  const origin=a.byId.get('base').pos,base=b.byId.get('base'),node=base._motionTilt||base.object3D;
  const x=a.byId.get('a'),y=b.byId.get('a');
  let lost=0,drift=0,root=0,facing=0,turn=0,tangent=0,along=0,count=0,travel=0,last=x.pos.clone();
  for(let n=0;n<390;n++){
   a.update(1/60);b.update(1/60);
   if(n<30)continue;
   node.updateWorldMatrix(true,false);
   const material=p=>p.clone().sub(origin).divide(base.scale).applyMatrix4(node.matrixWorld);
   const forward=fwd(x).divide(base.scale).transformDirection(node.matrixWorld);
   const d=material(x.pos).distanceTo(y.pos);
   travel+=last.distanceTo(x.pos);last.copy(x.pos);
   drift=Math.max(drift,d);
   root=Math.max(root,y.pos.distanceTo(y.object3D.position),x.pos.distanceTo(x.object3D.position));
   const angle=forward.angleTo(fwd(y))*180/Math.PI;
   // An exact 180-degree reversal can legitimately pick either turn side.
   // Measure its stationary turn separately, then require heading at travel.
   if(mode==='clock'&&y.waiting)turn=Math.max(turn,angle);
   else facing=Math.max(facing,angle);
   if(!x.alive||!y.alive||x.gravityFrame?.field!==a.byId.get('base')||y.gravityFrame?.field!==base)lost++;
   if(mode==='clock'&&n%3===0&&y.gravityFrame&&y._s>.02&&y._s<y.L-.02){
    b.gravity.run(y,()=>{
     const u=y._s,dir=y.path.tangentAt(u,new V());
     const step=y.path.at(u+.002,new V()).sub(y.path.at(u-.002,new V()));
     tangent=Math.max(tangent,dir.angleTo(step)*180/Math.PI);
     assert.ok(Math.abs(dir.length()-1)<1e-6&&step.length()>.0001);
     count++;
    });
    a.gravity.run(x,()=>{
     const dir=x.path.tangentAt(x._s,new V()).multiplyScalar(x.dirNow);
     along=Math.max(along,dir.angleTo(x.body.vel)*180/Math.PI);
    });
   }
  }
  const ok=!lost&&drift<.06&&root<.001&&facing<1&&(mode==='sentry'||travel>2)&&
    (mode==='clock'?count>=55&&tangent<.5&&along<.5:x.behavior?.mode===mode&&y.behavior?.mode===mode);
  console.log(JSON.stringify({key,mode,move,ok,lost,drift:round(drift),root:round(root),travel:round(travel),
    facing:round(facing),...(mode==='clock'?{turn:round(turn),count,tangent:round(tangent),along:round(along)}:{})}));
  return ok;
 }finally{a.dispose();b.dispose()}
}
const cases=process.argv.slice(2);
if(!cases.length)cases.push('side:clock:slide','side:clock:tilt','planet:clock:yaw','shell:clock:roll',
 'shell:circle:roll','shell:sentry:tilt','shell:path:yaw','rounded:circle:tilt','rounded:pace:roll',
 'planet:path:tilt','planet:circle:roll','ribbon:pace:roll','ribbon:circle:tilt');
const bad=[],log=console.error,errors=[];
console.error=(...args)=>{errors.push(args.join(' '));log(...args)};
try{
 for(const name of cases)if(!await run(...name.split(':')))bad.push(name);
}finally{console.error=log}
assert.deepEqual(errors,[]);
assert.deepEqual(bad,[]);
