// The rendered rigid group, not the collider's own transform, locates
// the sample points. Check the material at those points and at dry decoys.
import {V,run,part,tick,round,suite} from './common.mjs';
const cases=[],group={$group:'Raft'},start=part('p','start',[60,10,0]);
const spin=(axis='x',period=6)=>({kind:'spin',axis,period,rigid:true});
const base=(axis='x')=>part('base','block',[0,-4,-5],{...group,$motion:spin(axis)},[6,8,5]);
const matrix=e=>{const o=e._motionTilt||e.object3D;o.updateWorldMatrix(true,false);return o.matrixWorld};
const point=(e,...v)=>new V(...v).applyMatrix4(matrix(e));
const turn=(e,v)=>v.clone().divide(e.scale).transformDirection(matrix(e)).multiplyScalar(v.length());
const up=new V(0,1,0);
const velocity=(at,w)=>new V(Math.PI/3,0,0).cross(at.clone().sub(w.byId.get('base').pos));
for(const type of ['water','water_round','water_poly']){
 const pond=part('lake',type,[1,5,-6],{...group,flow:4,flowUp:1.5},[1,.55,2.4],37);
 cases.push([type+' quarter-turn',()=>run([start,base(),pond],(w,p,ctx)=>{
  const e=w.byId.get('lake');
  tick(w,180);
  const at=point(e,0,.5,-.84),raw=ctx.water.sample(at);
  const old=new V(0,.5,-.84).multiply(e.scale).applyAxisAngle(up,e.yaw).add(e.pos);
  const decoy=ctx.water.sample(old),dry=!decoy;
  const current=turn(e,new V(0,1.5,4)).distanceTo(raw?.current||{x:99,y:0,z:0});
  const motion=raw?velocity(at,w).distanceTo(raw.vel):99;
  ctx.water.drain('lake',0);tick(w,2);
  const empty=!ctx.water.sample(point(e,0,.5,-.84));
  ctx.water.fill('lake',0);tick(w,2);
  const full=!!ctx.water.sample(point(e,0,.5,-.84));
  return {wet:!!raw,dry,current:round(current),motion:round(motion),empty,full,
   ok:!!raw&&dry&&empty&&full&&current<1e-5&&motion<.12};
 })]);
}
for(const type of ['water_blob','pill','water_tube']){
 const tube=type==='water_tube',pill=type==='pill',s=type==='water_blob'?[1.25,.6,1.7]:[1,1,1];
 const props=tube?{preset:'straight',rise:0,span:10,radius:1,flowAlong:3}:{shape:pill?'pill':'sphere',flow:3};
 const pond=part('lake',pill?'water_blob':type,[1,5,-6],{...group,...props},s,23);
 cases.push([type+' inside exit',()=>run([start,base(),pond],(w,p,ctx)=>{
  const e=w.byId.get('lake');
  tick(w,124);
  const delta=tube?new V(.3,.4,0):pill?new V(0,.7,.5):new V(.7,.55,.2);
  const at=point(e,delta.x,delta.y+(tube?1:2),delta.z+(tube?2.4:0));
  const expected=turn(e,delta.clone().divide(e.scale).normalize()),want=((tube?1:2)-delta.length())*Math.min(...s);
  const smp=ctx.water.sample(at);
  const normal=smp?expected.distanceTo(smp.exitNormal):99,gap=smp?Math.abs(want-smp.dist):99;
  const current=smp?turn(e,new V(0,0,3)).distanceTo(smp.current):99;
  const motion=smp?velocity(at,w).distanceTo(smp.vel):99;
  return {wet:!!smp,normal:round(normal),gap:round(gap),current:round(current),motion:round(motion),
    ok:smp?.mode==='blob'&&Math.max(normal,gap,current)<.002&&motion<.12};
 })]);
}
for(const [type,probe,flow] of [
 ['current',[0,1.6,1],[0,1.5,4]],['bubble_stream',[0,2.2,0],[0,5,0]],
 ['whirl',[0,2,0],[0,-3,0]],['waterfall',[0,0,.5],[0,-1.8,3]]
]){
 const zone=part('zone',type,[0,5,-6],{...group,speed:4,up:1.5,lift:5,sink:3,push:3},[1,1.15,.86],31);
 cases.push([type+' direction',()=>run([start,base(),zone,part('pool','water',[0,-24,0],{},[15,50,15])],(w,p,ctx)=>{
  const e=w.byId.get('zone');
  tick(w,180);
  const at=point(e,...probe),s=ctx.water.sample(at),axis=turn(e,up);
  const gap=turn(e,new V(...flow)).distanceTo(s.current),air=s.air;
  let ring=0;
  if(type==='whirl'||type==='waterfall'){
   ring=99;
   ctx.water.fx.ring=(pos,n)=>{
    const local=pos.clone().applyMatrix4(matrix(e).clone().invert());
    ring=Math.max(axis.distanceTo(n||up),Math.abs(local.y-(type==='whirl'?3:.05)),Math.abs(local.z-(type==='whirl'?0:.5)));
   };
   e.rt=e._t=0;e.update(1/120,ctx);
  }
  return {gap:round(gap),air,ring:round(ring),ok:gap<1e-5&&air===(type==='bubble_stream')&&ring<1e-5};
 })]);
}
cases.push(['drifting with a spinning pool',()=>run([
 part('base','block',[0,-4,-5],{...group,wrapGravity:true,$motion:spin('x',16)},[6,8,5]),
 part('pool','water',[0,4.01,-5],group,[3,3,2]),part('p','start',[0,4.45,-5])
],(w,p,ctx)=>{
 const e=w.byId.get('pool');
 let swim=0,lateral=0,misaligned=0,wet=0;
 for(let i=0;i<240;i++){
  tick(w);
  const local=p.pos.clone().applyMatrix4(matrix(e).clone().invert()).multiply(e.scale);
  if(p.state==='swim')swim++;
  if(p.body.water?.body===e)wet++;
  lateral=Math.max(lateral,Math.hypot(local.x,local.z));
  misaligned=Math.max(misaligned,p.gravityFrame?up.clone().applyQuaternion(p.gravityFrame.q).distanceTo(turn(e,up)):99);
 }
 return {swim,wet,lateral:round(lateral),misaligned:round(misaligned),
  ok:swim>=238&&wet>=238&&lateral<.16&&misaligned<.01};
})]);
cases.push(['sideways vent and direct mover',()=>run([
 start,part('lake','water',[2,1,0],{$motion:{...spin('z'),rigid:false},flowUp:2},[1,3,1]),
 part('zone','bubble_stream',[2,1,0],{$motion:{...spin('z'),rigid:false},lift:4})
],(w,p,ctx)=>{
 const zone=w.byId.get('zone');
 tick(w,180);
 zone._t=0;zone.update(1/120,ctx);
 const s=ctx.water.sample(point(zone,0,1.5,0));
 const current=s?new V(-6,0,0).distanceTo(s.current):99;
 const column=zone._mesh.scale.y*6;
 return {column:round(column),current:round(current),air:s?.air,
  ok:Math.abs(column-3)<.02&&current<1e-5&&s?.air===true};
})]);
cases.push(['solid control',()=>run([start,base()],w=>{
 tick(w,180);
 const e=w.byId.get('base'),c=e.colliders[0],at=point(e,0,.5,0);
 return {water:!!c.flags.water,ok:!c.flags.water&&c.containsPoint(at.x,at.y,at.z)};
})]);
await suite(cases);
