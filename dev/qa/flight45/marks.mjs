// A mark created part way through a turn must not inherit past movement.
import {V,Q,run,part,tick,round,suite} from './common.mjs';
import {materialMark,updateMark} from '../../../src/play/materialMark.js';
const group={$group:'Marks'},cases=[];
for(const axis of ['x','y','z',[1,.3,.27]]){
 cases.push(['bind '+axis,()=>run([
  part('p','start',[0,30,0]),
  part('base','block',[3,1,-4],{...group,$motion:{kind:'spin',axis,period:6,rigid:true}},[3,4,2],38),
  part('deck','block',[5,6,-7],group,[2,1,3],24),
  part('decal','cb_surface',[5,7.1,-7],group,[1,1,1],24)
 ],w=>{
  tick(w,47);
  const items=['deck','decal'].map(k=>w.byId.get(k));
  const pose=e=>{
   const o=e._motionTilt||e.object3D;
   o.updateWorldMatrix(true,false);
   return {pos:new V(.45,.81,-.27).applyMatrix4(o.matrixWorld),dir:new V(0,1,0).transformDirection(o.matrixWorld)};
  };
  const marks=items.map(e=>{
   const {pos,dir}=pose(e);return materialMark(pos,new Q().setFromUnitVectors(new V(0,1,0),dir),e);
  });
  let gap=0,angle=0,repeats=0;
  for(let i=0;i<123;i++){
   tick(w,1,30);
   for(let k=0;k<marks.length;k++){
    const m=updateMark(marks[k]),{pos,dir}=pose(items[k]);
    gap=Math.max(gap,m.pos.distanceTo(pos));
    angle=Math.max(angle,new V(0,1,0).applyQuaternion(m.rotation).angleTo(dir));
    const revision=m.turn;
    if(updateMark(m).turn!==revision)repeats++;
   }
  }
  return {gap:round(gap),angle:round(angle),repeats,ok:gap<1e-5&&angle<1e-5&&!repeats&&marks.every(m=>m.turn>0)};
 })]);
}
await suite(cases);
