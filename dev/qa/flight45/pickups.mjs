// Measure the actual animated pickup model, the overlap sensor and the
// acquisition effect separately. Do not infer all three from the root.
import {V,Q,part,tick,run,room,round,suite} from './common.mjs';
import {trialLevel} from '../../../src/parts/orbitTrials.js';
const Y=new V(0,1,0),cases=[],gear='gear_gallery_prism';
const actual=e=>{
 e.spinNode.updateWorldMatrix(true,false);
 return Y.clone().transformDirection(e.spinNode.matrixWorld);
};
const at=(e,h)=>{e.object3D.updateWorldMatrix(true,false);return new V(0,h,0).applyMatrix4(e.object3D.matrixWorld)};
for(const type of [gear,'heart']){
 for(const shape of ['moon','column'])cases.push([type+' '+shape,()=>{
  const parts=trialLevel('star_admiral_quasar',shape).parts.filter(o=>o.type!=='star_admiral_quasar');
  const bodies=parts.filter(o=>o.type==='heart');
  for(const o of bodies)o.type=type;
  return run(parts,(w,p)=>{
   tick(w,5);
   let count=0,angle=0,axisGap=0,miss=0,grave=0;
   for(const o of bodies){
    const e=w.byId.get(o.id);
    if(!e||e.collected)continue;
    const radial=e.pos.clone();if(shape==='column')radial.y=0;
    const up=radial.normalize();
    const v=actual(e),centre=at(e,e.centerY),ideal=e.pos.clone().addScaledVector(up,e.centerY);
    angle=Math.max(angle,v.angleTo(up));
    axisGap=Math.max(axisGap,centre.distanceTo(ideal));
    if(!e.colliders[0].containsPoint(ideal.x,ideal.y,ideal.z))miss++;
    const inner=e.pos.clone().addScaledVector(up,-.2);
    if(e.colliders[0].containsPoint(inner.x,inner.y,inner.z))grave++;
    count++;
   }
   return {count,angle:round(angle),axisGap:round(axisGap),miss,grave,
    ok:count===12&&angle<.025&&axisGap<.025&&!miss&&!grave};
  });
 }]);
 for(const direction of ['down','right','up','front'])cases.push([type+' '+direction,()=>{
  const {parts,at,up}=room(direction);
  const where=at(0,.1,2.6);
  parts.push(part('pickup',type,where.toArray()));
  return run(parts,(w,p,ctx)=>{
   const e=w.byId.get('pickup');w.game.hearts=1;tick(w,16);
   const angle=actual(e).angleTo(up),shift=e.pos.distanceTo(where);
   const hits=[],burst=ctx.particles.burst;
   ctx.particles.burst=function(name,pos,...rest){
    if(name==='sparkle')hits.push(pos.clone().applyQuaternion(w.gravity.inFrame?.q||new Q()));
    return burst.call(this,name,pos,...rest);
   };
   w.input.simulateKey('KeyW',true);
   for(let i=0;i<90&&!e.collected;i++)tick(w);
   const want=where.clone().addScaledVector(up,type==='heart'?.5:.6);
   const gap=Math.min(99,...hits.map(v=>v.distanceTo(want)));
   const reward=type==='heart'?w.game.hearts===2:ctx.equipment.active==='gallery_prism';
   return {angle:round(angle),shift:round(shift),gap:round(gap),reward,collected:e.collected,
    ok:reward&&e.collected&&angle<1e-5&&shift<1e-5&&gap<1e-5};
  });
 }]);
}
for(const direction of ['down','right','up','front'])cases.push(['drop '+direction,()=>{
 const {parts,up}=room(direction);
 return run(parts,(w,p,ctx)=>{
  tick(w,40);
  const where=p.pos.clone().addScaledVector(up,.1),e=w.spawn(gear,{pos:where,props:{noPickT:1.5}});
  const born=actual(e).angleTo(up);
  tick(w,95);
  const locked=!e.collected&&!ctx.equipment.active;
  const angle=actual(e).angleTo(up),shift=e.pos.distanceTo(where);
  const halo=e.object3D.getObjectByName('halo').getWorldPosition(new V());
  const height=halo.sub(p.pos).dot(up);
  tick(w,102);
  const received=ctx.equipment.active==='gallery_prism';
  return {born:round(born),angle:round(angle),shift:round(shift),height:round(height),locked,received,
   ok:locked&&received&&Math.max(angle,born,shift,Math.abs(height-.16))<1e-5};
 });
}]);
for(const type of [gear,'heart']){
 cases.push(['beside '+type,()=>{
  const {parts,at}=room('right');
  parts[0].pos=at(1.18,.08).toArray();
  parts.push(part('pickup',type,at(0,.1).toArray()));
  return run(parts,(w,p)=>{
   const e=w.byId.get('pickup');
   tick(w,60);const missed=!e.collected;
   p.pos.copy(at(0,.04));p.vel.set(0,0,0);
   tick(w,2);
   return {missed,collected:e.collected,ok:missed&&e.collected};
  });
 }]);
 for(const hz of [20,60,120])cases.push(['rotating '+type+' '+hz,()=>{
  const parts=[
   part('base','block',[0,-4,-5],{$group:'spin',wrapGravity:true,$motion:{kind:'spin',axis:'x',period:6,rigid:true}},[6,8,5]),
   part('p','start',[-2,4.1,-5]),
   part('pickup',type,[2,4.1,-5],{$group:'spin'},type===gear?[1.5,1.5,1.5]:[1,1,1],31),
  ];
  return run(parts,w=>{
   const e=w.byId.get('pickup'),base=w.byId.get('base');
   let angle=0,miss=0,inverted=0;
   for(let i=0;i<hz*6;i++){
    tick(w,1,hz);
    base._motionTilt.updateWorldMatrix(true,false);
    const up=Y.clone().transformDirection(base._motionTilt.matrixWorld);
    const ideal=e.pos.clone().addScaledVector(up,e.centerY*e.scale.y);
    if(up.y<-.99)inverted++;
    angle=Math.max(angle,actual(e).angleTo(up));
    if(!e.colliders[0].containsPoint(ideal.x,ideal.y,ideal.z))miss++;
   }
   return {angle:round(angle),miss,inverted,ok:angle<.0001&&!miss&&inverted>0};
  });
 }]);
}
cases.push(['refill on side',()=>{
 const {parts,at}=room('right');
 parts.push(part('pickup',gear,at(0,.1).toArray(),{supplyCount:2,refillTime:.5}));
 return run(parts,(w,p)=>{
  const e=w.byId.get('pickup');
  tick(w,90);
  const first=!e.collected&&e.stock.left===1&&e.stock.leave;
  p.pos.copy(at(2,.04));p.vel.set(0,0,0);tick(w,2);
  const left=!e.stock.leave;
  p.pos.copy(at(0,.04));p.vel.set(0,0,0);tick(w,2);
  const last=e.stock.left===0&&e.collected;
  return {first,left,last,ok:first&&left&&last};
 });
}]);
cases.push(['cycled direction',()=>{
 const {parts,at,up}=room('right');
 parts[1].props.enable='arm';
 parts.push(part('pickup',gear,at(2,.1).toArray()));
 return run(parts,w=>{
  const e=w.byId.get('pickup'),at=e.pos.clone();
  let angle=0,miss=0,shift=0;
  for(let i=0;i<20;i++){
   const active=!(i%2),axis=active?up:Y;
   w.signals.set('arm',active);tick(w);
   angle=Math.max(angle,actual(e).angleTo(axis));
   shift=Math.max(shift,e.pos.distanceTo(at));
   const ideal=at.clone().addScaledVector(axis,e.centerY);
   if(!e.colliders[0].containsPoint(ideal.x,ideal.y,ideal.z))miss++;
  }
  return {angle:round(angle),miss,shift:round(shift),ok:angle<1e-5&&shift<1e-5&&!miss};
 });
}]);
await suite(cases);
