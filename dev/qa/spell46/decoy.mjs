// Collect or start with Mirage Step and press Cast. Check the afterimage
// both outside and inside the observer's real enemy-physics context.
import {V,Q,part,room,run,suite,tick,round,arr,ups} from '../flight45/common.mjs';
const cases=[],Y=new V(0,1,0),settings={killY:-100,startSpells:['dune_mirage_step']};
function cast(w){
 w.input.simulateKey('KeyF',true);tick(w,4);w.input.simulateKey('KeyF',false);tick(w);
 return w.entities.find(e=>e.isDecoy);
}
for(const face of Object.keys(ups)){
 const {parts,at,up}=room(face);
 parts[1].props.enemies=true;
 parts.push(part('foe','tinker_dummy',at(3,0,-3).toArray()));
 cases.push([face+' afterimage',()=>run(parts,(w,p,c)=>{
  tick(w,60);
  const target=w.byId.get('foe'),resolve=c.targetProvider,start=p.pos.clone(),d=cast(w);
  if(!d)return {ok:false,cast:c.spells.lastCast?.id};
  const dot=up.dot(Y.clone().applyQuaternion(d.object3D.getWorldQuaternion(new Q())));
  const distance=d.pos.distanceTo(target.pos),outside=target.getTarget()===d,atStart=d.pos.distanceTo(start);
  let inside=false,miss=null;
  const sparkles=[],poofs=[],burst=c.particles.burst;
  c.particles.burst=(kind,pos,opts)=>{
   if(kind==='sparkle'&&opts?.count===4)sparkles.push(pos.clone());
   if(kind==='poof'&&opts?.count===10)poofs.push(pos.clone());
   return burst.call(c.particles,kind,pos,opts);
  };
  w.gravity.run(target,()=>{
   const lured=target.getTarget();
   inside=lured===d;
   miss=Math.abs(target.distToPlayer()-distance);
   d.hurt();d.hurt();d.hurt();
  });
  const restored=d.pos.distanceTo(start);
  tick(w,5);
  const effects=sparkles.length===3&&sparkles.every(pos=>pos.distanceTo(start.clone().add(up))<.001)
    &&poofs.some(pos=>pos.distanceTo(start.clone().addScaledVector(up,.8))<.001);
  const clean=resolve===c.targetProvider&&!d.alive&&!c._decoys?.size;
  return {outside,inside,miss:round(miss),dot:round(dot),atStart:round(atStart),restored:round(restored),effects,clean,
   ok:effects&&outside&&inside&&miss<.00001&&dot>.9999&&atStart<.001&&restored<.001&&clean&&start.distanceTo(p.pos)>5};
 },{settings})]);
}
for(const kind of ['slide','spin']){
 const motion=kind==='slide'?{kind:'line',period:7,pts:[[0,0,0],[2,0,0]],mode:'pingpong'}:{kind:'spin',period:26,axis:'y'};
 cases.push(['moon '+kind,()=>run([
  part('moon','gravity_planet',[0,-16,0],{spots:0,$motion:motion},[2,2,2]),
  part('start','start',[9.63,12.84,0])
 ],(w,p,c)=>{
  tick(w,120);
  const d=cast(w),m=w.byId.get('moon');
  if(!d)return {ok:false,cast:c.spells.lastCast?.id};
  const local=()=>d.pos.clone().sub(m.pos).sub(new V(0,16,0)).applyQuaternion(m.object3D.getWorldQuaternion(new Q()).invert());
  const anchor=local(),start=d.pos.clone();
  let drift=0,dot=1;
  for(let i=0;i<180;i++){
   tick(w);
   const up=d.pos.clone().sub(m.pos).sub(new V(0,16,0)).normalize();
   drift=Math.max(drift,local().distanceTo(anchor));
   dot=Math.min(dot,up.dot(Y.clone().applyQuaternion(d.object3D.getWorldQuaternion(new Q()))));
  }
  const travel=start.distanceTo(d.pos);
  w.restart();
  const clean=!c._decoys?.size&&!w.entities.some(e=>e.isDecoy);
  return {anchor:arr(anchor),travel:round(travel),drift:round(drift),dot:round(dot),clean,ok:travel>.05&&drift<.004&&dot>.9999&&clean};
 },{settings})]);
}
await suite(cases);
