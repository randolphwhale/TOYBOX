// Compare a stuck arrow, sticky charge or planted flower to a point on
// the support's visible geometry, then toggle the surrounding gravity.
import {V,Q,part,chamber,tick,run,round,suite} from './common.mjs';
const cases=[],Y=new V(0,1,0);
function basis(o){o.updateWorldMatrix(true,false);return o.matrixWorld}
for(const [direction,axis] of [['down','z'],['right','x'],['up',[1,.35,.13]],['back','y']]){
 for(const kind of ['arrow','sticky','grow'])cases.push([kind+' '+direction,()=>run([
  part('p','start',[21,7,0]),chamber(direction,{signal:'change',override:'left'}),
  part('target','block',[12,3,2.5],{$motion:{kind:'spin',axis,period:6}},[3,4,.5])
 ],(w,p)=>{
  const shot=w.spawn(kind==='arrow'?'base_arrow':'base_laser',{pos:[12,5,0],vel:[0,0,36],props:{flightGravity:0}});
  const support=w.byId.get('target'),tilt=support._motionTilt||support.object3D;
  shot.owner=p;
  if(kind==='sticky')shot._cbSticky=true;
  if(kind==='grow')shot._cbSurface='grow';
  let normal,bound=false;
  shot._cbImpact=(e,hit)=>{
   if(hit.normal)normal=hit.normal.clone().applyQuaternion(w.gravity.inFrame?.q||new Q());
  };
  // Plain yaw reaches the visible root in World._place after the impact
  // callback. Read the rendered matrix at the end of the same fixed step.
  for(let i=0;i<10;i++){
   tick(w);
   if(normal&&!bound){normal.transformDirection(basis(tilt).clone().invert());bound=true}
  }
  const effect=kind==='grow'?w.entities.find(e=>e.isTempShape):shot;
  if(!normal||!effect||!effect.alive)return {ok:false,reason:'No solid hit or no effect'};
  const pole=()=>new V(0,kind==='grow'?0:effect.rec.radius,0).applyMatrix4(basis(effect.object3D));
  const mat=basis(tilt),inv=mat.clone().invert(),pin=pole().applyMatrix4(inv);
  const up=Y.clone().transformDirection(basis(effect.object3D)),contact=kind==='grow'?up.angleTo(normal.transformDirection(mat)):0;
  const localUp=up.transformDirection(inv);
  let count=0,clearance=0,offset=0,angle=0,query=0;
  for(let i=0;i<95;i++){
   if(i===12)w.signals.set('change',true);
   tick(w,1,60);
   const mat=basis(tilt),expected=pin.clone().applyMatrix4(mat);
   const axis=localUp.clone().transformDirection(mat);
   const actual=pole();
   if(effect.alive)count++;
   offset=Math.max(offset,actual.distanceTo(expected));
   angle=Math.max(angle,Y.clone().transformDirection(basis(effect.object3D)).angleTo(axis));
   clearance=Math.max(clearance,actual.distanceTo(effect.pos.clone().addScaledVector(axis,kind==='grow'?0:effect.rec.radius)));
   if(kind!=='grow'){
    query=Math.max(query,effect.center(new V()).distanceTo(expected));
    w.gravity.run(p,()=>{
     query=Math.max(query,effect.center(new V()).distanceTo(expected.clone().applyQuaternion(p.gravityFrame?.inv||new Q())));
    },true);
   }
  }
  return {count,contact:round(contact),offset:round(offset),angle:round(angle),clearance:round(clearance),query:round(query),
   ok:count===95&&Math.max(contact,offset,angle,clearance,query)<1e-5};
 })]);
}
await suite(cases);
