// Controlled rig poses. Read the actual wrist transforms in the actor's
// coordinate system, with game meshes and materials active on both worlds.
import assert from 'node:assert/strict';
import {run,finish} from './controlWorld.mjs';
import {num} from './drive.mjs';
for(const shape of ['moon','column'])for(const [id,test]of [
 ['champ_coach_klaxon',['blast','medicine','drill']],
 ['champ_grand_champion',['intro','pose','shotput','javelin','discus']]
]){
 await run(id,shape,'wrist poses',({e,local,row})=>{
  const r=e.refs,root=r.head.parent;
  const hall=(obj,x,y,z)=>root.worldToLocal(obj.localToWorld(e.pos.clone().set(x,y,z)));
  const at=(o,x=0,y=0,z=0)=>hall(o,x,y,z).toArray().map(num);
  row.poses={};row.maxGrip=0;row.clearance=[];
  for(const name of test){
   local(()=>{e.setState(name);e.stateT=.576;e.animate(1/60)});
   root.updateWorldMatrix(true,true);
   const gear=r.cup?{cup:r.cup,spear:r.spear,disc:r.disc,ball:r.ball}:{horn:r.horn,ball:r.ball};
   const equipped=Object.keys(gear).filter(k=>gear[k].visible);
   const held=equipped[0];
   assert.equal(equipped.length,1);
   const focus=held==='cup'?at(r.cup,0,.39,0):held==='horn'?at(r.horn,0,0,.55):at(gear[held]);
   const eyes=at(r.head,0,r.cup?.441:.399,.35);
   const gap=num(Math.hypot(focus[0]-eyes[0],focus[1]-eyes[1]));
   row.poses[name]={held,focus,eyes,gap};
   row.clearance.push(gap);
   for(const [i,wrist]of [r.left,r.right].entries()){
    const hand=r.arms[i].children.find(x=>x.geometry?.type==='SphereGeometry');
    const actual=hall(wrist,0,0,0);
    assert(hand,'missing hand');
    hand.geometry.computeBoundingBox();
    const centre=hand.geometry.boundingBox.getCenter(e.pos.clone());
    const intended=root.worldToLocal(hand.localToWorld(centre));
    row.maxGrip=Math.max(row.maxGrip,num(actual.distanceTo(intended)));
   }
  }
  assert(row.maxGrip<.002);
  assert(row.clearance.every(g=>g>.455),'equipment masks face');
 });
}
finish();
