// A stationary player on an authored $motion support. The reference position
// comes from a fixed point on the rendered deck, independently of gravity.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
import { assessMotion } from './trace.mjs';
import { faceAt } from './mesh.mjs';
import { Vector3 as V } from 'three';
import assert from 'node:assert/strict';

const {registry}=await engine();
await registry.ensureAll();
const motions={
  slide:{kind:'line',pts:[[0,0,0],[6,2,-3]],mode:'pingpong',ease:'smooth',pause:0},
  yaw:{kind:'spin',axis:'y'},
  roll:{kind:'spin',axis:'x'},
  bank:{kind:'orbit',orient:'follow',axis:'z',radius:1.5,center:[1.5,0,0]},
  diagonal:{kind:'spin',axis:[1,1,.3]},
};
const decks={
  shell:['block',[5,8,6],{wrapGravity:true},[1,8,1.5]],
  rounded:['block',[5,8,6],{surfaceMoon:true},[1,8,1.5]],
  ribbon:['gravity_ribbon',[1,1,1],{path:'eight'},[0,4,0]],
  ring:['gravity_ribbon',[1,1,1],{lengthFactor:1.3},[11.7,4,0]],
  globe:['gravity_planet',[.625,.625,.625],{spots:0},[0,10,0]],
  rock:['star_planetoid_rock',[1,1,1],{radial:true},[0,4,0]],
  half:['star_half_moon',[1,1,1],{radial:true},[0,2,0]],
  left:['star_peanut_moon',[1,1,1],{radial:true},[-1.4,3.6,0]],
  right:['star_peanut_moon',[1,1,1],{radial:true},[1.6,3.3,0]],
};
function levelFor(key,motion){
  const [type,scale,props,local]=decks[key];
  const mid=local[1]*.5;
  const $motion={...motions[motion],delay:.5,period:6};
  return {name:'Deck '+key+' '+motion,version:1,settings:{killY:-80},parts:[
    {id:'base',type,scale,props:{...props,$motion},pos:[0,-mid,0],rot:0,yaw:0},
    {id:'spawn',type:'start',pos:[local[0],mid+.08,local[2]],scale:[1,1,1],props:{},rot:0,yaw:0}
  ]};
}
async function run(key,motion,hz){
  const level=levelFor(key,motion);
  const w=await makeWorld(level);
  try{
    setInput(w,stubInput());
    const p=w.player,base=w.byId.get('base'),marker=base._motionTilt||base.object3D;
    const local=new V(...decks[key][3]).divide(base.scale);
    const samples=[],mesh=[];
    let air=0,lost=0,travel=0,prev,firstLost=null,heading=0;
    for(let n=0;n<Math.round(6.5*hz);n++){
      w.update(1/hz);
      if(n<Math.round(.5*hz)-1)continue;
      marker.updateWorldMatrix(true,true);
      const anchor=local.clone().applyMatrix4(marker.matrixWorld);
      if(prev)travel+=anchor.distanceTo(prev);
      prev=anchor;
      const up=new V(0,1,0).transformDirection(marker.matrixWorld);
      const forward=new V(0,0,1).transformDirection(marker.matrixWorld);
      heading=Math.max(heading,forward.angleTo(new V(0,0,1).applyQuaternion(p.model.root.quaternion))*180/Math.PI);
      const sample={t:(n+1)/hz,up:up.toArray(),body:p.pos.toArray(),root:p.model.root.position.toArray(),
        modelUp:new V(0,1,0).applyQuaternion(p.model.root.quaternion).toArray(),anchor:anchor.toArray()};
      samples.push(sample);
      if((samples.length-1)%Math.round(hz/10)===0)
        mesh.push({...sample,rootFace:faceAt(marker,p.model.root.position,up)});
      if(!p.grounded)air++;
      if(p.gravityFrame?.field!==base||p.groundCollider?.owner!==base||p.dead){
        lost++;
        firstLost??={t:sample.t,at:sample.body,state:p.state,ground:p.groundCollider?.owner?.id};
      }
    }
    const check=assessMotion(samples,{minDuration:6,maxGap:1/hz,
      limits:{rootUp:.001,rootSide:.001,anchorDrift:.002,tiltDeg:.05}});
    const skin=assessMotion(mesh,{minDuration:6,maxGap:.1,limits:{rootMesh:.05}});
    const stats={...check.stats,...skin.stats};
    const peak=Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,v.worst?+v.worst.value.toFixed(6):null]));
    peak.headingDeg=+heading.toFixed(6);
    const ok=check.ok&&skin.ok&&!air&&!lost&&travel>1&&heading<.05;
    console.log(JSON.stringify({key,motion,hz,ok,air,lost,travel:+travel.toFixed(3),peak,frames:samples.length,
      mesh:stats.rootMesh.samples,misses:stats.rootMesh.missing,firstLost,
      firstFailure:check.failures[0]||skin.failures[0]}));
    return ok;
  }finally{w.dispose()}
}
const cases=process.argv.slice(2);
if(!cases.length)cases.push(
  'shell:slide','shell:yaw','shell:roll','shell:bank','shell:diagonal',
  'rounded:roll','rounded:diagonal','ribbon:roll','ring:yaw','ring:bank','globe:roll','rock:bank',
  'half:diagonal','left:roll','right:diagonal',
  'shell:bank:20','rounded:diagonal:30','ring:bank:120','globe:roll:30','right:bank:20'
);
const bad=[],errors=[],log=console.error;
console.error=(...args)=>{errors.push(args.join(' '));log(...args)};
try{
  for(const name of cases){
    const [key,motion,hz='60']=name.split(':');
    assert.ok(Object.hasOwn(decks,key)&&Object.hasOwn(motions,motion)&&[20,30,60,120].includes(+hz),name);
    if(!await run(key,motion,+hz))bad.push(name);
  }
}finally{console.error=log}
assert.deepEqual(errors,[]);
assert.deepEqual(bad,[]);
