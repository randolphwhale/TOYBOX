import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {surfaceTour} from '../../src/parts/gravityShowcase.js';
import assert from 'node:assert/strict';
const {registry,THREE:T}=await engine();await registry.ensureAll();
const w=await makeWorld(surfaceTour(true)),p=w.player,i=stubInput();setInput(w,i);
try{
 const field=w.gravity.fields[0],ray=new T.Raycaster();let tube;
 field.object3D.traverse(m=>{if(m.geometry?.type==='TubeGeometry')tube=m});
 assert(tube);tube.updateWorldMatrix(true,false);
 for(let j=0;j<40;j++)w.update(1/60);
 let min=10,max=-10,seen=0;
 for(let j=0;j<540;j++){
  i.move.z=1;i.move.x=j>220&&j<400?.55:0;w.update(1/60);
  if(j%3)continue;
  assert(p.grounded);
  const up=new T.Vector3(0,1,0).applyQuaternion(p.gravityFrame.q);
  ray.set(p.model.root.position.clone().addScaledVector(up,.5),up.negate());
  const hit=ray.intersectObject(tube,false)[0];assert(hit);
  const delta=hit.distance-.5;min=Math.min(min,delta);max=Math.max(max,delta);seen++;
 }
 console.log('Rendered surface samples',seen,min,max);assert(Math.max(-min,max)<.05);
}finally{w.dispose()}
const ground=(type,pos)=>({type,pos,id:type,props:{},rot:0,yaw:0,scale:[1,1,1]});
const plain=await makeWorld({name:'Step',version:1,settings:{},parts:[ground('block',[0,-1,0]),ground('start',[0,.1,0])]});
try{
 setInput(plain,stubInput());for(let j=0;j<50;j++)plain.update(1/60);
 const hero=plain.player;assert(hero.grounded);hero.pos.y+=.25;
 hero.frameUpdate(1/60);
 const change=hero.model.root.position.y-hero.pos.y;
 assert(change<-.1&&change>-.25);
 for(let j=0;j<30;j++)hero.frameUpdate(1/60);
 assert(hero.model.root.position.distanceTo(hero.pos)<.001);
 console.log('Ordinary step still eased',change);
}finally{plain.dispose()}
