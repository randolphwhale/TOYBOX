// Registered and legacy shots. Observe both endpoints of every simulated
// step and the visible root's transformed midpoint, independently of aim.
import {V,Q,ups,run,part,tick,round,arr,suite,chamber} from './common.mjs';
const cases=[],Y=new V(0,1,0),identity=new Q();
const center=e=>e.pos.clone().addScaledVector(Y.clone().applyQuaternion(e.gravityFrame?.q||identity),e.body.height*.5);
const drawn=e=>{
 e.object3D.updateWorldMatrix(true,false);
 return new V(0,.5*e.body.height/e.scale.y,0).applyMatrix4(e.object3D.matrixWorld);
};
const start=part('p','start',[21,7,0]);
const spawn=(w,p,id,s=1,at=[10,4,-8],vel=[0,0,24])=>{
 const shot=w.spawn(id,{pos:at,scale:[s,s,s],vel,props:{flightGravity:0}});
 shot.owner=p;return shot;
};
function swap(direction,s,hz,id='base_laser'){
 const parts=[start,chamber('down',{signal:'toggle',override:direction})];
 return run(parts,(w,p)=>{
  const e=spawn(w,p,id,s);
  tick(w,2,hz);
  let drift=0,rendered=0,query=0,upError=0,toggles=0;
  for(let i=0;i<8;i++){
   const before=center(e),v=e.body.vel.clone(),on=i%2===0;
   w.signals.set('toggle',on);
   tick(w,1,hz);
   const after=center(e),expected=before.addScaledVector(v,1/hz);
   drift=Math.max(drift,expected.distanceTo(after));
   rendered=Math.max(rendered,expected.distanceTo(drawn(e)));
   if(e.rec)query=Math.max(query,expected.distanceTo(e.center(new V())));
   upError=Math.max(upError,Y.clone().applyQuaternion(e.gravityFrame?.q||identity).distanceTo(new V(...ups[on?direction:'down'])));
   toggles++;
  }
  const ok=e.alive&&drift<1e-5&&rendered<1e-5&&query<1e-5&&upError<1e-5;
  return {drift:round(drift),rendered:round(rendered),query:round(query),upError:round(upError),toggles,ok};
 });
}
for(const d in ups)for(const [s,hz] of [[.25,20],[1,60],[4,120]])
 cases.push(['switch '+d+' '+s+'x '+hz+'Hz',()=>swap(d,s,hz)]);
for(const name of ['proj_seed','proj_cannonball'])for(const d of ['right','up'])
 cases.push([name+' '+d,()=>swap(d,1,120,name)]);
for(const direction in ups)cases.push(['fire '+direction,()=>run([start,chamber(direction)],(w,p,ctx)=>{
 tick(w,3);
 const from=new V(12,5,-6),dir=new V(0,0,1),inv=p.gravityFrame?.inv||identity;
 const e=w.gravity.run(p,()=>ctx.combat.fire('base_laser',{
  from:from.clone().applyQuaternion(inv),dir:dir.clone().applyQuaternion(inv),owner:p,aimed:true}));
 const birth=e.center(new V()).distanceTo(from);
 const distinct=!p.gravityFrame||p.gravityFrame!==e.gravityFrame;
 tick(w);
 const target=from.clone().addScaledVector(dir,e.rec.speed/120);
 const step=target.distanceTo(center(e)),mesh=target.distanceTo(drawn(e));
 return {birth:round(birth),step:round(step),mesh:round(mesh),distinct,ok:e.alive&&birth<1e-5&&step<1e-5&&mesh<1e-5&&distinct};
})]);
cases.push(['retention at the edge',()=>run([start,part('f','gravity_field',[0,-2,0],{direction:'right'})],(w,p)=>{
 const e=spawn(w,p,'base_laser',4,[-5.95,2,-4]);
 let active=0,error=0;
 for(let j=0;j<36;j++){
  tick(w);
  if(e.gravityFrame?.field?.id==='f')active++;
  error=Math.max(error,Math.abs(center(e).x+5.95));
 }
 return {active,error:round(error),ok:active===36&&error<1e-5&&e.alive};
})]);
cases.push(['radial flight',()=>run([start,part('g','gravity_planet',[0,-8,0],{spots:0})],(w,p)=>{
 const e=spawn(w,p,'base_laser',4,[10,0,-4],[0,0,9]);
 let peak=0,rendered=0,total=0,old,impact,steps=0;
 e._cbImpact=(shot,hit)=>{
  if(hit.point)impact=hit.point.clone().applyQuaternion(w.gravity.inFrame?.q||identity);
 };
 for(let i=0;i<96;i++){
  const before=center(e);tick(w);
  // Contact clips the final step. Check its actual impact against the
  // sphere instead of extrapolating a full step through the surface.
  if(!e.alive)break;
  steps++;
  const now=center(e),expected=before.addScaledVector(e.body.vel,1/120),q=e.gravityFrame?.q;
  peak=Math.max(peak,expected.distanceTo(now));
  rendered=Math.max(rendered,expected.distanceTo(drawn(e)));
  if(i&&q)total+=q.angleTo(old);
  old=q;
 }
 const gap=impact?Math.abs(impact.length()-8):99;
 return {peak:round(peak),rendered:round(rendered),angle:round(total),steps,gap:round(gap),
   ok:!e.alive&&steps>=60&&total>.45&&peak<1e-5&&rendered<1e-5&&gap<1e-4};
})]);
cases.push(['stuck arrow',()=>run([start,chamber('down',{signal:'toggle',override:'up'}),
 part('stop','block',[12,0,2.5],{},[4,10,.5])],(w,p)=>{
 const e=spawn(w,p,'base_arrow',1,[12,5,0],[0,0,36]);
 tick(w,14);
 const before=drawn(e),q=e.object3D.quaternion.clone();
 w.signals.set('toggle',true);tick(w,6);
 const offset=before.distanceTo(drawn(e)),rotation=q.angleTo(e.object3D.quaternion);
 return {before:arr(before),offset:round(offset),rotation:round(rotation),
  ok:e.stuckT>0&&offset<1e-5&&rotation<1e-5};
})]);
await suite(cases);
