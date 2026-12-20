// A box pool, curved pool or blob in six switchable chambers. The exact
// same world point is sampled through the water service and the player.
// Confirm that the actual swimmer is carried along with an active flow.
import {V,Q,ups,run,part,tick,round,suite,chamber} from './common.mjs';
const cases=[];
for(const type of ['water','water_round','water_blob'])for(const zone of ['current','bubble_stream'])for(const direction in ups){
 const at=new V(12,5,0),up=new V(...ups[direction]),blob=type==='water_blob';
 const parts=[part('p','start',at.clone().addScaledVector(up,-.9).toArray()),chamber(direction),
  part('pool',type,[12,blob?3:4,0],{},blob?[1,1,1]:[3,4,3]),
  part('push',zone,[12,4,0],{speed:5,lift:5})];
 cases.push([type+' '+zone+' '+direction,()=>run(parts,(w,p,ctx)=>{
  tick(w,3);
  const q=p.gravityFrame?.q||new Q(),inv=q.clone().invert();
  const raw=ctx.water.sample(at);
  const sample=w.gravity.run(p,()=>ctx.water.sample(at.clone().applyQuaternion(inv)));
  const expected=zone==='current'?new V(0,0,5):new V(0,5,0);
  const actual=sample&&new V().copy(sample.current).applyQuaternion(q);
  const error=Math.max(actual?.distanceTo(expected)??99,raw?expected.distanceTo(raw.current):99);
  const air=!!sample?.air,p0=p.pos.clone(),body=p.body.water;
  const force=body&&new V().copy(body.current).applyQuaternion(q);
  // Collision samples the body midpoint. A bubble stream weakens toward
  // the rim, so a fixed chest probe ten centimetres away is not its oracle.
  const mid=p.pos.clone().addScaledVector(up,p.body.height*.5);
  const bodyError=force?.distanceTo(ctx.water.sample(mid).current)??99;
  tick(w,20);
  const progress=p.pos.clone().sub(p0).dot(expected.normalize());
  return {error:round(error),bodyError:round(bodyError),air,swim:p.swimSub,progress:round(progress),
    ok:p.state==='swim'&&!!sample&&air===(zone==='bubble_stream')&&raw.air===air&&body?.air===air&&Math.max(error,bodyError)<1e-5&&progress>.08};
 })]);
}
for(const direction in ups){
 const at=new V(12,5,0),up=new V(...ups[direction]);
 cases.push(['fizz '+direction,()=>run([part('p','start',at.clone().addScaledVector(up,-.9).toArray()),
  chamber(direction),part('pool','water',[12,4,0],{liquid:'fizz'},[3,4,3])],(w,p,ctx)=>{
  tick(w,3);
  const q=p.gravityFrame?.q||new Q(),inv=q.clone().invert();
  const sample=w.gravity.run(p,()=>ctx.water.sample(at.clone().applyQuaternion(inv)));
  const current=new V().copy(sample.current).applyQuaternion(q);
  const observed=p.body.water,force=observed&&new V().copy(observed.current).applyQuaternion(q);
  const error=Math.max(current.distanceTo(new V(0,2.2,0)),force?.distanceTo(current)??99);
  return {error:round(error),liquid:observed?.liquid,ok:error<1e-5&&observed?.liquid==='fizz'};
 })]);
}
for(const direction of ['right','left','front','back'])cases.push(['waterline '+direction,()=>run([
 part('p','start',[12,5,0]),chamber(direction),part('pool','water',[12,4,0],{},[3,4,3])
],(w,p,ctx)=>{
 tick(w,3);
 const at=new V(12,5,0).addScaledVector(new V(...ups[direction]),6.1).applyQuaternion(p.gravityFrame.inv);
 const read=above=>w.gravity.run(p,()=>ctx.water.sample(at,{}, {above}));
 const outside=read(.05),surface=read(.2);
 const depth=surface?.depth??99;
 return {depth:round(depth),ok:!outside&&surface?.inside===false&&Math.abs(depth+.1)<1e-5};
})]);
await suite(cases);
