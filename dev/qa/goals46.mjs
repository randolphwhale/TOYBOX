// Authored star placement, sensor, visible bob and reward point. Exercise
// actual movement, gates, mounting and flips. Teleport probes isolate the
// pickup envelope and scripted holds separately from those routes.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,opt,seedRandom} from './lib.mjs';
import {islandTour} from '../../src/parts/gravityShowcase.js';
seedRandom(4605);
const {registry,THREE:T}=await engine();await registry.ensureAll();
const Y=new T.Vector3(0,1,0),only=opt('only','');
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
let n=0,failed=0;
async function play(label,level,run){
 if(only&&!label.includes(only))return;
 const w=await makeWorld(level),i=stubInput(),p=w.player,c=w.ctx;
 const goal=w.entities.find(e=>e.part.type==='goal_star');
 setInput(w,i);i.flipView={pressed:false};
 const tick=(k=1)=>{while(k-->0){w.update(1/60);i.clearEdges();i.flipView.pressed=false}};
 const pressed=code=>{i[code].pressed=true;tick()};
 n++;
 try{
  const report=await run({w,p,c,i,goal,tick,pressed});
  assert(!p.dead&&!w._pErr&&!w.entities.some(x=>x._errd));
  console.log('PASS',label,report??'');
 }catch(e){
  failed++;console.log('FAIL',label,e.message.replaceAll('\n',' ').slice(0,115),p.pos.toArray().map(x=>+x.toFixed(2)).join('/'));
  if(process.env.TRACE_GOAL)console.log(e.stack.slice(0,330));
 }finally{w.dispose()}
}
for(const [direction,axis] of Object.entries(axes)){
 const up=new T.Vector3(...axis),q=new T.Quaternion().setFromUnitVectors(Y,up);
 const at=(x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(q);
 const along=at(1,0,0);
 for(const mode of ['foot','crate','trotter','held','signal','small','wide','display','switch','pop','throw','kart','excursion','objective']){
  const parts=[];
  const add=(type,v,props={},scale=[1,1,1],yaw=0)=>parts.push({type,id:'win'+parts.length,pos:v.toArray(),props,scale,yaw,rot:0});
  const ground=at(0,-.5,0),[a,b,d]=at(46,1,36).toArray().map(Math.abs);ground.y-=b*.5;
  add('block',ground,{},[a*.5,b,d*.5]);
  add('start',at(0,2.25,0),{},[1,1,1],90);
  const field={direction,enemies:true};
  if(mode==='switch')field.enable='Shift';
  add('gravity_field',new T.Vector3(0,-24,0),field,[6,5,6]);
  const target=at(9,.01,0);
  const props={bobMul:0,rewardSignal:'Finish',rewardMode:'pulse'};
  if(mode==='signal')Object.assign(props,{collectSignal:'Open',lockedLook:'hide'});
  if(mode==='small')props.collectRadius=.25;
  if(mode==='wide')props.collectRadius=1.8;
  if(mode==='display')props.takeWhen='display only';
  if(mode==='kart')props.takeWhen='in kart';
  if(mode!=='pop'&&mode!=='throw')add('goal_star',target,props,[1,1,1],37);
  if(mode==='trotter')add('travel_trotter',at(1.6,1.65,0));
  if(mode==='crate')add('base_crate',at(1.45,.01,0),{localGravity:true});
  if(mode==='kart')add('kart',at(1.6,.15,0),{},[1,1,1],90);
  const level={name:direction+' '+mode,version:1,parts,settings:{killY:-60},
   ext:{view:{preset:'side',side:{axis:90,flip:true,rideFlip:true}}}};
  if(mode==='objective')level.settings.objectives=[{type:'collect',count:1,tag:'coin'}];
  await play(level.name,level,({w,i,p,c,goal,tick,pressed})=>{
   const rewards=[],stars=[],confetti=[],burst=c.particles.burst,view=c.kits.view;
   w.signals.on('Finish',v=>rewards.push(v));
   c.particles.burst=function(kind,pos,opts){
    const facing=()=>Y.clone().applyQuaternion(opts?.frame??new T.Quaternion());
    if(kind==='star')stars.push({at:pos.clone(),axis:facing()});
    if(kind==='confetti'&&opts?.count===60)confetti.push({at:pos.clone(),axis:facing(),foot:p.pos.clone()});
    return burst.call(this,kind,pos,opts);
   };
   if(mode==='switch'){
    p.hold('demo',{hide:false});tick(2);
    for(const on of [true,false,true]){
     w.signals.set('Shift',on);tick(4);assert(goal.pos.distanceTo(target)<.001);
     goal.object3D.updateWorldMatrix(true,false);
     const axis=Y.clone().transformDirection(goal.object3D.matrixWorld);
     assert(axis.angleTo(on?up:Y)<.01,'tilt on switch');
    }
    return;
   }
   tick(105);
   if(mode==='pop'){
    const e=c.spawn('goal_star',{pos:target.toArray(),props:{pop:true,popHeight:1.8}});
    assert(e?.pop);tick(23);
    assert(!e._pickupPose&&e.pop.t>.2&&e.spinNode.position.y>e.baseY+.25);
    e.spinNode.updateWorldMatrix(true,false);
    const point=new T.Vector3(0,e.centerY-e.baseY,0).applyMatrix4(e.spinNode.matrixWorld);
    w.gravity.run(e,()=>e.collect(c));
    assert(stars[0].at.distanceTo(point)<.025&&stars[0].axis.angleTo(up)<.005,'pop burst');
    assert(confetti[0].axis.angleTo(up)<.005,'pop victory');
    return;
   }
   if(mode==='throw'){
    const e=c.spawn('goal_star',{pos:at(9,3,0).toArray(),vel:at(4,8,0).toArray()});
    assert(e?.vel);tick(2);
    const start=e.pos.clone();tick(10);
    assert(!e._pickupPose&&e.vel&&start.distanceTo(e.pos)>.15,'launch');
    return;
   }
   const checkPoint=target.clone().add(up);
   goal.spinNode.updateWorldMatrix(true,false);
   const axis=Y.clone().transformDirection(goal.spinNode.matrixWorld);
   assert(axis.angleTo(up)<.01,'mesh up');
   const drift=goal.pos.distanceTo(target);
   assert(drift<.001,'anchor moved '+drift);
   const inSensor=v=>goal.colliders[0].containsPoint(v.x,v.y,v.z);
   assert(inSensor(checkPoint),'sensor misses centre');
   assert(!inSensor(target.clone().addScaledVector(up,-.25)),'sensor behind floor');
   assert(p.grounded&&!w.game.finished);
   const probe=x=>{p.teleport(at(x,.12,0),Math.PI/2,true);tick(3)};
   if(mode==='held'){p.hold('demo',{hide:false});probe(9);assert(p.held)}
   else if(mode==='objective'){
    probe(9);tick(21);
    assert(!w.game.finished&&!goal.collected&&!rewards.length&&!confetti.length);
    w.game.addCoins(1);tick(26);
   }
   else if(mode==='signal'){
    probe(9);assert(!w.game.finished&&!goal.spinNode.visible&&!goal.halo.visible);
    w.signals.set('Open',true);tick(6);
   }else if(mode==='small'){
    probe(8.16);assert(!w.game.finished,'reduced radius bypassed');probe(8.54);
   }else if(mode==='wide')probe(7.36);
   else if(mode==='display'){
    probe(9);assert(!w.game.finished&&!goal.collected&&!rewards.length);return;
   }else{
    const ride=mode==='trotter'||mode==='kart';
    if(ride||mode==='crate'){
     pressed('action');tick(24);
     if(ride)assert(p.mounted,'mount');
     else assert(p.loadout.carry.item,'pick up');
    }
    if(mode!=='kart'){
     pressed('flipView');tick(35);assert.equal(view.key,'excursion');
     if(mode!=='excursion'){pressed('flipView');tick(58);assert.equal(view.key,'side')}
    }
    if(mode==='kart')i.move.z=1;
    else i.move.x=1;
    for(let j=0;j<195&&!w.game.finished;j++){
     if(mode==='excursion'){
      const a=c.camera.inputYaw??c.camera.yaw;
      i.move.x=-Math.cos(a);i.move.z=Math.sin(a);
     }
     tick();
    }
    if(mode==='excursion')assert.equal(view.key,'excursion');
    if(ride)assert(p.mounted,'still mounted');
    if(mode==='crate')assert(p.loadout.carry.item,'still carrying');
   }
   assert(w.game.finished&&goal.collected,'touch reaches the goal');
   assert.deepEqual(rewards,[true,false]);
   assert(stars.length===1&&stars[0].at.distanceTo(checkPoint)<.04&&stars[0].axis.angleTo(up)<.005,'burst at displayed star');
   assert(confetti.length===1&&confetti[0].axis.angleTo(up)<.005,'confetti direction');
   assert(confetti[0].foot.addScaledVector(up,1.5).distanceTo(confetti[0].at)<.01,'confetti over player');
   return 'reach '+(9-p.pos.dot(along)).toFixed(2);
  });
 }
}
for(const hz of [20,60,120]){
 const part=(id,type,pos,props={},scale=[1,1,1],yaw=0)=>({id,type,pos,props,rot:0,scale,yaw});
 const parts=[
  part('base','block',[0,-4,-5],{$group:'spin',wrapGravity:true,$motion:{kind:'spin',axis:'x',period:6,rigid:true}},[6,8,5]),
  part('p','start',[-2,4.1,-5]),
  part('star','goal_star',[2,4.1,-5],{$group:'spin',takeWhen:'display only'},[1.45,1.45,1.45],31),
 ];
 await play('rotating '+hz,{name:'Spin',version:1,parts,settings:{killY:-60}},({w,i,goal})=>{
  const base=w.byId.get('base');
  let angle=0,miss=0,inverted=0;
  for(let j=0;j<hz*6;j++){
   w.update(1/hz);i.clearEdges();
   base._motionTilt.updateWorldMatrix(true,false);
   const up=Y.clone().transformDirection(base._motionTilt.matrixWorld);
   const ideal=goal.pos.clone().addScaledVector(up,goal.centerY*goal.scale.y);
   if(up.y<-.99)inverted++;
   goal.spinNode.updateWorldMatrix(true,false);
   angle=Math.max(angle,Y.clone().transformDirection(goal.spinNode.matrixWorld).angleTo(up));
   if(!goal.colliders[0].containsPoint(ideal.x,ideal.y,ideal.z))miss++;
  }
  assert(angle<.0001&&!miss&&inverted>0,'drift '+angle+' misses '+miss);
  assert(!w.game.finished&&!goal.collected);
  return inverted+' inverted steps';
 });
}
for(const hz of [20,30,60,120]){
 const level=islandTour();
 await play('Harbour Moon '+hz,level,({w,p,i,goal})=>{
  let j=0;
  for(;j<hz*8&&!w.game.finished;j++){
   i.move.z=j<hz/3?0:1;w.update(1/hz);i.clearEdges();
  }
  assert(w.game.finished&&goal.collected,'finish on underside');
  assert(p.pos.y<0&&w.game.coins>=8);
  return w.game.coins+' coins in '+j+' steps';
 });
}
console.log('goals',n-failed,'of',n);
if(failed)process.exitCode=1;
