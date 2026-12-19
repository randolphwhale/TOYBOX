// Default shots are fired through the local combat service. --native
// instead exercises the actual paintball marker muzzle and attack input.
import {V,ups,run,tick,round,suite,room,part} from './common.mjs';
const cases=[],native=process.argv.includes('--native'),Y=new V(0,1,0);
for(const direction in ups){
 cases.push([(native?'paintball ':'shot ')+direction,()=>{
  const {parts,slab}=room(direction);
  parts.push(slab('target',0,0,4,9,6,1));
  return run(parts,(w,p,ctx)=>{
   tick(w,40);if(native)ctx.equipment.give('champ_paintball_marker');tick(w,10);
   let impact,axis,shots=0;
   w.events.on('entitySpawned',e=>{
    if(!e.isProjectile)return;
    shots++;
    const impl=e.impact;
    e.impact=function(actor,point,...rest){
     if(point&&!impact){
      impact=point.clone();
      axis=rest[0]?.clone();
      const f=w.gravity.inFrame;
      if(f){impact.applyQuaternion(f.q);axis?.applyQuaternion(f.q)}
     }
     return impl.call(this,actor,point,...rest);
    };
   });
   if(native){
    w.input.testPointerLock=true;
    w.input.simulateMouse(0,true);tick(w,3);w.input.simulateMouse(0,false);
   }else{
    w.gravity.run(p,()=>{
     const e=ctx.combat.fire('base_laser',{from:p.pos.clone().add(new V(0,1,.6)),dir:new V(0,0,1),owner:p,aimed:true});
     e._cbSurface='slick';
    });
   }
   tick(w,42);
   const paint=ctx.elements.surfaces().find(s=>s.kind==='paint');
   const offset=paint&&impact?paint.pos.distanceTo(impact):99;
   const mesh=paint?.mesh&&impact?paint.mesh.position.distanceTo(impact):99;
   const present=!!paint&&ctx.elements.surfaceAt(impact)===paint;
   const angle=axis&&paint?.mesh?Y.clone().applyQuaternion(paint.mesh.quaternion).angleTo(axis):99;
   return {shots,offset:round(offset),mesh:round(mesh),angle:round(angle),present,
    ok:shots===1&&present&&offset<.001&&mesh<.08&&angle<.001};
  });
 }]);
 if(native)continue;
 cases.push(['shock '+direction,()=>{
  const {parts,up}=room(direction);
  return run(parts,(w,p,ctx)=>{
   tick(w,40);
   const el=ctx.elements,at=p.pos.clone();
   const s=w.gravity.run(p,()=>el.surface(p.pos,1.8,'puddle',8));
   const gap=s.pos.distanceTo(at),tilt=up.angleTo(new V(0,1,0).applyQuaternion(s.mesh.quaternion));
   const hit=el.surfaceAt(at)===s,local=w.gravity.run(p,()=>el.surfaceAt(p.pos)===s);
   w.gravity.run(p,()=>el.area(p.pos,1,'shock',{from:p}));
   const changed=el.surfaceAt(at)?.kind==='charged';
   const clear=!el.surfaceAt(at.clone().addScaledVector(up,1.5));
   w.gravity.run(p,()=>el.clearSurface(p.pos,.1,'charged'));
   const gone=el.surfaces().length===0;
   return {gap:round(gap),tilt:round(tilt),hit,local,changed,clear,gone,ok:gap<1e-5&&tilt<1e-5&&hit&&local&&changed&&clear&&gone};
  });
 }]);
 cases.push(['bounce '+direction,()=>{
  const {parts,up}=room(direction);
  return run(parts,(w,p,ctx)=>{
   tick(w,40);
   const at=p.pos.clone();
   w.gravity.run(p,()=>ctx.elements.surface(p.pos,1.8,'paint',8,{variant:'bouncy'}));
   p.teleport(at.clone().addScaledVector(up,1),0,true);
   let speed=0,side=0,height=0;
   for(let i=0;i<72;i++){
    tick(w);speed=Math.max(speed,p.vel.dot(up));
    side=Math.max(side,p.vel.clone().cross(up).length());
    height=Math.max(height,p.pos.clone().sub(at).dot(up));
   }
   return {speed:round(speed),side:round(side),height:round(height),ok:speed>13&&side<.01&&height>1.3};
  });
 }]);
 for(const kind of ['lofted','updraft','placed'])cases.push([kind+' '+direction,()=>{
  const {parts,up,origin}=room(direction);
  if(kind==='placed')parts.push(part('paint','cb_surface',origin.toArray(),{kind:'updraft'}));
  return run(parts,(w,p,ctx)=>{
   if(kind!=='placed'){
    tick(w,40);
    if(kind==='lofted')ctx.elements.setStatus(p,'lofted',2);
    else w.gravity.run(p,()=>ctx.elements.surface(p.pos,1.8,'updraft',8));
   }
   let speed=0,side=0,height=0;
   for(let i=0;i<96;i++){
    tick(w);speed=Math.max(speed,p.vel.dot(up));
    side=Math.max(side,p.vel.clone().cross(up).length());
    height=Math.max(height,p.pos.clone().sub(origin).dot(up));
   }
   const s=ctx.elements.surfaces()[0];
   const angle=kind==='lofted'?0:s?Y.clone().applyQuaternion(s.mesh.quaternion).angleTo(up):99;
   return {speed:round(speed),side:round(side),height:round(height),angle:round(angle),
    ok:speed>6&&side<.01&&height>(kind==='lofted'?.32:2)&&angle<1e-5};
  });
 }]);
}
await suite(cases);
