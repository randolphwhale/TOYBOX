// Native pickup approaches, signal changes, authored poses, old routes and
// directly sampled instance matrices. The expected axes come from the
// fixture geometry, never from Gravity.sample or the stored pickup frame.
import {V,M,run,room,part,tick,suite,round,ups} from './common.mjs';
import {gravityTour} from '../../../src/parts/gravityShowcase.js';
import {trialLevel} from '../../../src/parts/orbitTrials.js';
const cases=[],Y=new V(0,1,0),types=['coin','big_coin','key','suit_gecko','fold_suit_popup','frost_suit_snowsmith'];
const modelUp=e=>{
 e.spinNode.updateWorldMatrix(true,false);
 if(!e._iv)return Y.clone().transformDirection(e.spinNode.matrixWorld);
 const {set,id}=e._iv;
 set._sync();set.flush();
 const mesh=set.parts[0].mesh,m=new M();
 mesh.getMatrixAt(set.packed?set.drawIds.indexOf(id):id,m);
 mesh.updateWorldMatrix(true,false);
 return Y.clone().transformDirection(m.premultiply(mesh.matrixWorld));
};
const inside=(e,where)=>e.colliders[0].containsPoint(where.x,where.y,where.z);
for(const type of types){
 for(const dir of Object.keys(ups))cases.push([type+' '+dir,()=>{
  const {parts,at,up,q}=room(dir),where=at(0,.1,2.7);
  const target=part('item',type,where.toArray(),{bobMul:0,rewardSignal:'touch'},[1,1,1],37);
  parts.push(target);const original=JSON.stringify(target);
  return run(parts,(w,p,ctx)=>{
   const e=w.byId.get('item');
   tick(w,20);
   const angle=modelUp(e).angleTo(up),shift=e.pos.distanceTo(where);
   const forward=new V(0,0,1);
   const yaw=forward.clone().transformDirection(e.object3D.matrixWorld)
    .angleTo(forward.applyAxisAngle(Y,37*Math.PI/180).applyQuaternion(q));
   const sensor=inside(e,where.clone().addScaledVector(up,e.centerY))&&!inside(e,where.clone().addScaledVector(up,-.2));
   const shots=[],burst=ctx.particles.burst;
   ctx.particles.burst=function(name,pos,...args){
    if(name===(type==='fold_suit_popup'?'paper':'sparkle')){
     const v=pos.clone();if(w.gravity.inFrame)v.applyQuaternion(w.gravity.inFrame.q);
     shots.push(v);
    }
    return burst.call(this,name,pos,...args);
   };
   w.input.simulateKey('KeyW',true);
   for(let i=0;i<100&&!e.collected;i++)tick(w);
   const reward=e.suitId?p.suit?.id===e.suitId:type==='key'?w.game.keys===1:w.game.coins===(type==='coin'?1:10);
   const signal=!e.rewardSignal||!!w.signals.get('touch');
   const height=type==='fold_suit_popup'?.8:e.suitId?.7:type==='key'?.5:e.centerY;
   const fx=where.clone().addScaledVector(up,height);
   const gap=Math.min(99,...shots.map(v=>v.distanceTo(fx)));
   return {angle:round(angle),yaw:round(yaw),shift:round(shift),sensor,reward,signal,fx:round(gap),
    ok:reward&&signal&&gap<.001&&sensor&&e.collected&&Math.max(shift,angle,yaw)<1e-5&&original===JSON.stringify(target)};
  });
 }]);
 for(const shape of ['moon','column'])cases.push([type+' '+shape,()=>{
  const parts=trialLevel('star_admiral_quasar',shape).parts.filter(o=>o.type!=='star_admiral_quasar');
  const spots=parts.filter(o=>o.type==='heart');
  for(const spot of spots)spot.type=type;
  return run(parts,w=>{
   tick(w,5);let count=0,angle=0,miss=0;
   for(const spot of spots){
    const e=w.byId.get(spot.id);
    if(!e||e.collected)continue;
    const up=e.pos.clone();if(shape==='column')up.y=0;up.normalize();
    angle=Math.max(angle,modelUp(e).angleTo(up));
    if(!inside(e,e.pos.clone().addScaledVector(up,e.centerY))||inside(e,e.pos.clone().addScaledVector(up,-.2)))miss++;
    count++;
   }
   return {count,angle:round(angle),miss,ok:count===12&&angle<.025&&!miss};
  });
 }]);
}
for(const type of ['coin','key','suit_gecko']){
 cases.push(['manual '+type,()=>{
  const {parts,at}=room('up'),where=at(3,.1,3);
  const spec={kind:'spin',axis:'x',phase:.18,period:10,channel:'run'};
  parts.push(part('item',type,where.toArray(),{$motion:spec},[1,1,1],31));
  return run(parts,w=>{
   const e=w.byId.get('item');let angle=0,shift=0,miss=0,travel=0,first;
   for(let i=0;i<100;i++){
    if(i===20)w.signals.set('run',true);
    tick(w,1,60);
    const expected=Y.clone().applyQuaternion(e._motionTilt.quaternion).applyAxisAngle(Y,31*Math.PI/180);
    first??=expected.clone();
    travel=Math.max(travel,expected.angleTo(first));
    angle=Math.max(angle,modelUp(e).angleTo(expected));
    shift=Math.max(shift,e.pos.distanceTo(where));
    if(!inside(e,where.clone().addScaledVector(expected,e.centerY)))miss++;
   }
   return {angle:round(angle),shift:round(shift),travel:round(travel),miss,
    ok:travel>.6&&!miss&&Math.max(shift,angle)<1e-5};
  });
 }]);
 cases.push(['rigid '+type,()=>{
  const {parts,at}=room('right'),where=at(4,3,2);
  parts.push(part('base','block',where.toArray(),{$group:'wheel',$motion:{kind:'spin',axis:'z',period:2,rigid:true}}));
  parts.push(part('item',type,where.clone().addScaledVector(Y,1.1).toArray(),{$group:'wheel'},[1,1,1],28));
  return run(parts,w=>{
   const e=w.byId.get('item'),base=w.byId.get('base');
   let angle=0,shift=0,miss=0,range=0;
   for(let i=0;i<120;i++){
    tick(w,1,60);base._motionTilt.updateWorldMatrix(true,false);
    const axis=Y.clone().transformDirection(base._motionTilt.matrixWorld);
    const pivot=base._motionTilt.localToWorld(new V(0,1.1,0));
    range=Math.max(range,axis.angleTo(Y));
    angle=Math.max(angle,modelUp(e).angleTo(axis));
    shift=Math.max(shift,e.pos.distanceTo(pivot));
    if(!inside(e,pivot.clone().addScaledVector(axis,e.centerY)))miss++;
   }
   return {angle:round(angle),shift:round(shift),range:round(range),miss,
    ok:range>3&&!miss&&Math.max(shift,angle)<1e-5};
  });
 }]);
 cases.push(['launched '+type,()=>{
  const {parts,at,up}=room('right');
  return run(parts,w=>{
   tick(w,20);
   const v=up.clone().multiplyScalar(6),start=at(2,.2,2);
   const e=w.spawn(type,{pos:start,vel:v}),a=w.spawn(type,{pos:at(-2,.2,2),props:{pop:true}});
   tick(w,8);
   // A launch retains Build 39's centre pivot at the first field change.
   const speed=e.vel.dot(up),travel=e.pos.clone().addScaledVector(up,.5).sub(start).addScaledVector(Y,-.5).dot(up);
   return {travel:round(travel),speed:round(speed),pop:!!a.pop,
    ok:!a._pickupPose&&!e._pickupPose&&!!a.pop&&a.pop.t>0&&Math.abs(travel-.3375)<1e-5&&Math.abs(speed-13/3)<1e-5};
  });
 }]);
}
for(const dir of Object.keys(ups)){
 cases.push(['flip '+dir,()=>{
  const {parts,at}=room(dir);
  parts.push(part('a','coin',at(2,.1,0).toArray()),part('b','big_coin',at(5,.1,0).toArray()));
  return run(parts,(w,p)=>{
   const flip=()=>{w.input.simulateKey('KeyV',true);tick(w);w.input.simulateKey('KeyV',false)};
   const view=w.ctx.kits.view;
   tick(w,95);w.input.simulateKey('KeyD',true);tick(w,48);
   const side=view.key==='side'&&w.game.coins===1;
   flip();tick(w,33);w.input.simulateKey('KeyD',false);tick(w,30);
   const away=view.key==='excursion'&&w.game.coins===11;
   flip();tick(w,5);
   const back=view.key==='side'&&p.grounded&&w.game.coins===11;
   return {side,away,back,ok:side&&away&&back&&!p.dead};
  },{ext:{view:{preset:'side',side:{axis:90,flip:true}}}});
 }]);
}
for(const k of ['KeyW','KeyS'])cases.push(['Pocket Planet '+k,()=>run([],(w,p)=>{
 tick(w,15,60);w.input.simulateKey(k,true);
 for(let i=0;i<260&&!w.game.finished;i++)tick(w,1,60);
 return {coins:w.game.coins,star:w.game.finished,ok:w.game.finished&&w.game.coins===11&&!p.dead};
},gravityTour(true))]);
cases.push(['locked inverted key',()=>{
 const {parts,at}=room('up');
 parts.push(part('item','key',at(0,.1,0).toArray(),{collectSignal:'allow',lockedLook:'hide',rewardSignal:'paid'}));
 return run(parts,w=>{
  const e=w.byId.get('item');
  tick(w,60);
  const hidden=!e.spinNode.visible&&!e.collected&&!w.game.keys&&!w.signals.get('paid');
  w.signals.set('allow',true);tick(w,8);
  const once=w.game.keys===1&&!!w.signals.get('paid');
  return {hidden,once,ok:hidden&&once};
 });
}]);
cases.push(['static batch and field signals',()=>{
 const {parts,at,up}=room('right');
 Object.assign(parts[1].props,{enable:'on',signal:'turn',override:'up'});
 for(let i=0;i<40;i++)parts.push(part('c'+i,'coin',at(i%8-4,.05,3+(i>>3)).toArray(),{takeWhen:'display only'}));
 return run(parts,w=>{
  const coins=w.entities.filter(e=>e.part?.type==='coin'),g=w.gravity,sample=g.sample;
  let samples=0,angle=0;
  g.sample=function(e,...args){if(e.part?.type==='coin')samples++;return sample.call(this,e,...args)};
  w.signals.set('on',true);tick(w);
  for(const e of coins)angle=Math.max(angle,modelUp(e).angleTo(up));
  samples=0;tick(w,40);
  const stationary=samples;
  coins[0].pos.x+=35;tick(w);
  const moved=samples===1&&modelUp(coins[0]).angleTo(Y)<1e-5;
  coins[0].pos.x-=35;tick(w);
  angle=Math.max(angle,modelUp(coins[0]).angleTo(up));
  g.groups.set('A','front');tick(w);
  angle=Math.max(angle,modelUp(coins[0]).angleTo(new V(0,0,-1)));
  g.groups.delete('A');tick(w);
  angle=Math.max(angle,modelUp(coins[0]).angleTo(up));
  w.signals.set('turn',true);tick(w);
  for(const e of coins)angle=Math.max(angle,modelUp(e).angleTo(Y.clone().negate()));
  w.signals.set('on',false);tick(w);
  for(const e of coins)angle=Math.max(angle,modelUp(e).angleTo(Y));
  return {angle:round(angle),stationary,moved,count:coins.length,ok:coins.length===40&&angle<1e-5&&stationary===0&&moved};
 });
}]);
await suite(cases);
