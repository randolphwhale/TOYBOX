// Both hands count. Observe the real callback and the centre-hand gap
// there, independently of the shot's age limit and its 'caught' flag.
import {V,Q,run,part,tick,round,suite,room} from './common.mjs';
const cases=[],id=new Q(),Y=new V(0,1,0),Z=new V(0,0,1);
function toss(parts,{hz=120,height=1,scale=1,strafe=false,native=false,waypoint=false,fast=false,deck=false}={}){
 return run(parts,(w,p,ctx)=>{
  tick(w,35);
  const frame=p.gravityFrame?.q||id,origin=p.pos.clone(),out=Z.clone().applyQuaternion(frame);
  const hand=()=>Y.clone().applyQuaternion(p.gravityFrame?.q||id).add(p.pos);
  let e;
  if(native){
   ctx.equipment.give('base_boomerang');tick(w,10);
   w.events.on('entitySpawned',x=>{if(x.isProjectile)e=x});
   w.input.testPointerLock=true;w.input.simulateMouse(0,true);tick(w);w.input.simulateMouse(0,false);
  }else if(scale!==1){
   const c=origin.clone().addScaledVector(Y.clone().applyQuaternion(frame),height).addScaledVector(out,.58);
   e=w.spawn('base_boomerang_spin',{pos:c.addScaledVector(Y,-.32*scale),scale:[scale,scale,scale],vel:out.clone().multiplyScalar(22)});
   e.owner=p;
  }else{
   e=w.gravity.run(p,()=>ctx.combat.fire('base_boomerang_spin',{
    from:p.pos.clone().add(new V(0,height,.58)),dir:Z.clone(),owner:p,aimed:true}));
  }
  const mark=hand().addScaledVector(out,-6);
  if(waypoint)e._cbPath=[{pos:mark.clone().addScaledVector(Y,-1),body:{height:2}}];
  if(fast){
   e.pos.copy(hand()).addScaledVector(out,2).addScaledVector(Y,-e.rec.radius);
   // A scripted recall faster than stock gear, through a whole arm span.
   e.body.vel.copy(out).multiplyScalar(-420);e.returning=true;
  }
  let calls=0,mesh=0,peak=0,bend=0,gap=99,at=0,marked=99;
  const caught=e._cbCatch;
  e._cbCatch=()=>{
   const c=e.center(new V());
   if(w.gravity.inFrame)c.applyQuaternion(w.gravity.inFrame.q);
   calls++;at=e.age;gap=c.distanceTo(handBefore);caught?.();
  };
  let handBefore;
  for(let i=0;i<hz*3&&e.alive;i++){
   if(strafe&&i===Math.floor(hz*.42))w.input.simulateKey('KeyD',true);
   if(strafe&&i===Math.floor(hz*1.02))w.input.simulateKey('KeyD',false);
   handBefore=hand();tick(w,1,hz);
   if(!e.alive)break;
   const c=e.center(new V());
   marked=Math.min(marked,c.distanceTo(mark));
   mesh=Math.max(mesh,c.distanceTo(e.vis.getWorldPosition(new V())));
   peak=Math.max(peak,c.distanceTo(hand()));
   bend=Math.max(bend,c.clone().sub(hand()).cross(out).length());
  }
  const moved=p.pos.distanceTo(origin);
  const ok=calls===1&&e.caught&&gap<=.901&&mesh<1e-4&&at<2.65&&
   (fast||peak>(waypoint||deck?4:14)&&bend>.7)&&(!waypoint||marked<.81)&&(!strafe||moved>1)&&(!deck||moved>3);
  return {calls,at:round(at),gap:round(gap),peak:round(peak),bend:round(bend),mesh:round(mesh),moved:round(moved),...(waypoint?{marked:round(marked)}:{}),ok};
 });
}
for(const direction of ['down','right','front'])for(const hz of [20,60,120]){
 const {parts}=room(direction);
 const opts=hz===120?{height:1.32}:hz===60?{height:1,strafe:true}:{height:1,scale:4};
 cases.push([direction+' '+hz+'Hz',()=>toss(parts,{hz,...opts})]);
}
for(const key of ['native','waypoint','fast'])cases.push([key,()=>toss(room('down').parts,{[key]:true,hz:key==='fast'?20:120})]);
cases.push(['rolling deck',()=>toss([
 part('base','block',[0,-4,-5],{wrapGravity:true,$motion:{kind:'spin',axis:'z',period:7,rigid:true}},[6,8,5]),
 part('p','start',[1,4.06,-5])],{deck:true})]);
await suite(cases);
