// Run from toybox/. Real worlds, fixed stimuli, assertions at the destination and
// on the public state. The same harness can compare a previous worktree by
// setting TOYBOX_QA_LIB to the absolute path of its dev/qa/lib.mjs.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const {engine, makeWorld, stubInput, setInput} = await import(process.env.TOYBOX_QA_LIB ? pathToFileURL(process.env.TOYBOX_QA_LIB).href : './lib.mjs');
const {registry, THREE} = await engine();
await registry.ensureAll();
const V3 = THREE.Vector3;
let serial = 0;
const part = (type, pos, scale=[1,1,1], props={}, id=type+'_'+ ++serial) => ({id,type,pos,scale,yaw:0,rot:0,props});
const floor = () => part('block',[0,-2,0],[24,2,24]);
const entrance = () => part('start',[0,.02,0]);
const markerOf = w => (w.ctx.root || w.root || w.ctx.scene).getObjectByName('Return to lane');
const close = (n,goal,tol=.045) => assert.ok(Math.abs(n-goal)<tol, n+' vs '+goal+' (±'+tol+')');
const line = (pts,speed) => ({$motion:{kind:'line',pts:[[0,0,0],pts],mode:'pingpong',speed}});
let failures=0, checks=0;
async function trial(name, parts, scope, {hz=60,side={},base=true,preset='side',real=false}={}) {
  const level={name,version:1,settings:{killY:-40},ext:{view:{preset,side:{flip:true,flipTime:0,layers:2,spacing:6,axis:90,...side}}},
    parts:[entrance(),...(base?[floor()]:[]),...parts]};
  const w=await makeWorld(level), p=w.player,v=w.ctx.kits.view, i=real?w.input:stubInput();
  if(!real){setInput(w,i);i.flipView={pressed:false,held:false,released:false}}
  const tick=(n=1)=>{while(n-->0){w.update(1/hz);if(!real){i.clearEdges();i.flipView.pressed=false}}};
  const flip=()=>{i.flipView.pressed=true;tick()};
  const explore=()=>{flip();assert.equal(v.key,'excursion','enter free play')};
  const move=(x,y,z)=>{p.teleport([x,y,z],Math.PI/2,true);tick(2)};
  const mark=()=>{const m=markerOf(w);assert(m?.visible,'visible return preview');return m};
  const find=type=>w.entities.find(e=>e.part?.type===type);
  try{
    tick(Math.round(hz*.5));
    await scope({w,p,v,i,tick,flip,explore,move,mark,find,hz});
    assert.ok(!w._pErr,'no player update fault');
    assert.ok(!w.entities.some(e=>e._errd),'no actor update fault');
    assert(p.pos.toArray().every(Number.isFinite),'finite player pose');
    console.log('PASS', name);
  }catch(err){
    failures++;
    console.error('FAIL',name,err.message.replaceAll('\n',' '), 'at',err.stack.split('\n').find(l=>l.includes('flip40.mjs'))?.trim());
    if(process.env.DEBUG_FLIP)console.error(err.stack);
  }finally{checks++;w.dispose()}
}
for(const hz of [30,60,120]){
  // no room for the crate at his chest (posts either side) nor on his hat (the ceiling), though he would fit himself
  await trial('room for the body but not the crate '+hz,[
    part('base_crate',[-2,0,0]),part('block',[5,2,0],[1,.28,1]),part('block',[5.85,0,0],[.16,2,.5]),part('block',[4.15,0,0],[.16,2,.5])
  ],({p,i,find,explore,move,mark,flip,tick})=>{
    const prop=find('base_crate');assert(p.loadout.carry.pickUp(prop));explore();move(5,.01,5);tick(3);
    const m=mark();assert.equal(m.userData.returnStatus,'nearby');
    const x=m.position.x;assert(Math.abs(x-5)>1.35);
    flip();close(p.pos.z,0);close(p.pos.x,x);
    assert(p._laneOffset?.length()>3,'depth rejoin is visible');
    i.move.x=-1;
    for(let j=0;j<hz;j++){
      assert.equal(prop.carriedBy,p);assert.equal(p.loadout.carry.item,prop);
      // it stays in his arms (0.9 m ahead at most), both as drawn and for physics
      const held=(a,b)=>assert(Math.hypot(a.x-b.x,a.z-b.z)<1.05,'left his arms');
      if(p.model.pip.load.t>.3)held(prop.object3D.position,p.model.root.position);
      held(prop.pos,p.pos);
      tick();
    }
    assert(!p._laneOffset);assert(!p.dead);
    p.loadout.carry.drop();tick(8);assert(!prop.carriedBy);
  },{hz});
  await trial('held timer, remount, unpause '+hz,[],({p,w,v,i,tick,explore,move})=>{
    explore();move(4,0,4);p.hold('test',{hide:false});i.flipView.pressed=true;
    tick(hz*2);assert.equal(v.key,'excursion','immediate hold owns position');
    assert(!markerOf(w)?.visible);
    p.release('test');tick(hz/2);assert.equal(v.key,'excursion');
    w.ctx.cutscene=true;tick(hz);assert.equal(v.key,'excursion');w.ctx.cutscene=false;
    w.ctx.paused=true;tick(hz);assert.equal(v.key,'excursion');w.ctx.paused=false;
    tick(hz);assert.equal(v.key,'side');close(p.pos.z,0);
  },{hz,side:{flipTime:1}});
  await trial('up gesture through paired doors '+hz,[
    part('vw_layer_door',[0,0,0]),part('vw_layer_door',[0,0,-6])
  ],({p,v,i,tick})=>{
    let fired=0;const prev=v.ctx.rules?.fire;
    if(prev)v.ctx.rules.fire=function(trigger,...rest){if(trigger==='layerChanged')fired++;return prev.call(this,trigger,...rest)};
    i.move.z=1;tick(hz*2);assert.equal(v.layer,1);close(p.pos.z,-6);assert(!p.isHeldBy('view-layer'));
    if(prev)assert.equal(fired,1);
    i.move.z=0;tick(3);i.move.z=1;tick(hz);assert.equal(v.layer,0);close(p.pos.z,0);
    if(prev)assert.equal(fired,2);
  },{hz});
}
await trial('carry in front also needs space',[
  part('stomp_traffic_cone',[-2,0,0]),part('block',[5.78,0,0],[.16,2,.5])
],({p,find,explore,move,mark,flip})=>{
  const prop=find('stomp_traffic_cone');assert(p.loadout.carry.pickUp(prop));explore();move(5,0,4);
  assert.equal(mark().userData.returnStatus,'nearby');flip();
  assert(prop.pos.x<5.34);close(prop.pos.z,0);assert.equal(prop.carriedBy,p);
});
await trial('timer retry and newly opened passage',[],({w,p,v,tick,explore,move,mark})=>{
  explore();move(8,0,5);const wall=w.ctx.spawn('block',{pos:[4,0,0],scale:[12,3,.6]});
  tick(35);assert.equal(mark().userData.returnStatus,'blocked');assert.equal(v.key,'excursion');assert(!p.dead);
  w.ctx.despawn(wall);tick(2);assert.equal(mark().userData.returnStatus,'direct');
  tick(100);assert.equal(v.key,'excursion');tick(22);assert.equal(v.key,'side');close(p.pos.z,0);
},{side:{flipTime:.5}});
await trial('wall appears under previous nearby marker',[part('block',[6,0,0],[1,3,.7])],({w,v,explore,move,mark,flip})=>{
  explore();move(6,0,5);const m=mark();assert.equal(m.userData.returnStatus,'nearby');
  w.ctx.spawn('block',{pos:[3,0,0],scale:[12,3,.8]});w.update(1/120);
  assert.equal(mark().userData.returnStatus,'blocked','preview invalidated on the first rendered frame');
  flip();assert.equal(v.key,'excursion');
});
await trial('moving support carries the fallback',[
  part('block',[0,-1,0],[1.25,1,1],line([7,0,0],2),'ferry'),
  part('block',[10,-1,5],[4,1,1.5]),part('block',[10,0,0],[4,3,1])
],({w,p,v,tick,explore,move,mark,flip})=>{
  const ferry=w.byId.get('ferry');assert.equal(p.body.groundCollider?.owner?.id,'ferry');
  const off=p.pos.x-ferry.pos.x;explore();move(10,0,5);tick(72);
  assert.equal(mark().userData.returnStatus,'origin');close(mark().position.x,ferry.pos.x+off);
  flip();tick(8);assert.equal(v.key,'side');assert(p.grounded);
  assert.equal(p.body.groundCollider?.owner?.id,'ferry');close(p.pos.x,ferry.pos.x+off,.09);
},{base:false});
await trial('removed launch support cannot be a rescue',[
  part('block',[0,-1,0],[1.25,1,1],{},'source'),
  part('block',[10,-1,5],[4,1,1.5]),part('block',[10,0,0],[4,3,1])
],({w,v,explore,move,mark,flip,tick})=>{
  explore();move(10,0,5);w.ctx.despawn(w.byId.get('source'));tick(3);
  assert.equal(mark().userData.returnStatus,'blocked');flip();assert.equal(v.key,'excursion');
},{base:false});
await trial('a real gap remains a gap',[
  part('block',[0,-1,0],[1.25,1,1]),part('block',[10,-1,5],[4,1,1.5])
],({p,v,explore,move,mark,flip,tick})=>{
  explore();move(10,0,5);assert.equal(mark().userData.returnStatus,'direct');
  assert.equal(mark().userData.airborne,true,'preview warns of open air');
  flip();tick(12);assert.equal(v.key,'side');assert(p.pos.y<-.4);assert(!p.grounded);
},{base:false});
await trial('original zone moves during excursion',[
  part('vw_view_zone',[0,0,0],[1.5,1,.4],{view:'side',...line([0,0,8],1)},'swing')
],({w,p,v,tick,explore,move,mark,flip})=>{
  const z=w.byId.get('swing');close(v.lane.oz,z.pos.z,.06);
  explore();move(3,0,7);tick(90);close(mark().position.z,z.pos.z,.06);
  flip();tick(4);assert.equal(v.kind,'side');close(p.pos.z,z.pos.z,.18);
},{preset:'free'});
await trial('overlapping move rules sampled on arrival',[
  part('vw_move_zone',[5,0,0],[.45,1,.3],{priority:1,$moves:{jump:true,spin:false}}),
  part('vw_move_zone',[5,0,0],[.2,1,.2],{priority:1,$moves:{jump:false}}),
  part('vw_move_zone',[5,0,0],[.14,1,.12],{priority:5,$moves:{dive:false}})
],({p,v,i,explore,move,flip,tick})=>{
  explore();move(5,0,6);assert(p.moveEnabled('jump'));i.jump.pressed=i.jump.held=true;
  flip();tick(6);assert.equal(v.kind,'side');for(const key of ['jump','spin','dive'])assert.equal(p.moveEnabled(key),false,key);
  close(p.pos.y,0);i.jump.held=false;move(12,0,0);assert(p.moveEnabled('jump'));assert(p.moveEnabled('dive'));
});
await trial('priority view zone occludes exact return',[
  part('vw_view_zone',[4,0,0],[.16,1,.16],{view:'top',priority:8})
],({p,v,explore,move,mark,flip,tick})=>{
  explore();move(4,0,5);assert.equal(mark().userData.returnStatus,'nearby');
  flip();tick(4);assert.equal(v.kind,'side');assert(Math.abs(p.pos.x-4)>1.26);
});
await trial('layer destination occupied',[
  part('block',[0,0,-6],[1,3,1])
],({p,v,i,tick})=>{
  assert(!v.setLayer('2'));tick(40);assert.equal(v.layer,0);close(p.pos.z,0);assert(!p.held);assert(!p.dead);
});
await trial('layer target blocked in transit',[],({w,p,v,tick})=>{
  let count=0;const prev=w.ctx.rules?.fire;
  if(prev)w.ctx.rules.fire=function(name,...args){if(name==='layerChanged')count++;return prev.call(this,name,...args)};
  assert(v.setLayer('2'));tick(15);w.ctx.spawn('block',{pos:[0,0,-6],scale:[4,3,1]});
  tick(60);assert.equal(v.layer,0);close(p.pos.z,0);assert(!p.held);assert(!p.dead);assert.equal(count,0);
});
await trial('hold wins layer event',[],({p,v})=>{
  p.hold('glass');assert(!v.setLayer('2'));assert(!p.isHeldBy('view-layer'));assert(p.isHeldBy('glass'));
});
await trial('manual retry cancels owned transition',[],({p,v,i,tick})=>{
  assert(v.setLayer('2'));tick(9);i.respawn.pressed=true;tick(2);
  assert(!p.isHeldBy('view-layer'));assert(!v.state().layerAnim);assert.equal(v.layer,0);tick(48);close(p.pos.z,0);
});
await trial('forced view and death discard excursions',[],({w,p,v,i,explore,move,flip,tick})=>{
  explore();move(4,0,4);v.setView('top');tick(2);assert.equal(v.kind,'top');assert(!markerOf(w)?.visible);
  tick(70);assert.equal(v.kind,'top');v.setView('side');tick(48);
  explore();move(4,0,4);p.kill('test');tick(2);assert(!markerOf(w)?.visible);tick(150);assert.equal(v.kind,'side');
  close(p.pos.z,0);assert(!p.dead);assert(!p._laneOffset);
  explore();move(3,0,4);flip();assert(p._laneOffset);p.respawn();tick();assert(!p._laneOffset);
},{side:{flipTime:1}});
await trial('restart disposes preview and profile',[],({p,w,v,tick,explore,move,mark})=>{
  explore();move(4,0,5);const m=mark();w.restart();tick(12);
  assert.equal(m.parent,null);assert(!p._laneOffset);assert.notEqual(v,w.ctx.kits.view);assert.equal(w.ctx.kits.view.kind,'side');
});
for(const type of ['travel_trotter','travel_bounder']){
  await trial('ride and rider clearance '+type,[
    part(type,[0,0,0]),part('block',[5,2.2,0],[.9,1,.6])
  ],({p,v,i,find,tick,explore,mark,flip})=>{
    const r=find(type);assert(p.mounted===r||p.mount(r));tick(30);assert.equal(p.mounted,r);
    explore();r.pos.set(5,0,5);r.yaw=Math.PI/2;r.body.vel.set(0,0,0);p._seat();tick(6);
    assert.equal(mark().userData.returnStatus,'nearby');
    flip();assert.equal(p.mounted,r);assert.equal(v.kind,'side');
    close(r.pos.z,0);close(p.pos.z,0,.1);assert(p._laneOffset);
    close(r.object3D.position.z,p.model.root.position.z,.1);
    i.move.x=-1;i.move.z=.6;
    const x=r.pos.x;tick(65);
    assert.equal(p.mounted,r);assert(r.pos.x<x-2);close(r.pos.z,0,.12);assert(!p._laneOffset);
    i.move.x=i.move.z=0;i.action.pressed=true;tick(4);assert(!p.mounted);assert(!p.dead);
  },{side:{rideFlip:true}});
}
await trial('classic mount pauses the excursion',[
  part('travel_trotter',[2,0,5])
],({p,v,find,tick,explore,flip})=>{
  explore();const r=find('travel_trotter');assert(p.mount(r));tick(70);flip();assert.equal(v.key,'excursion');
  p.dismount(true);tick(68);assert.equal(v.kind,'side');
},{side:{flipTime:.5}});
await trial('a flip tap survives a long render',[],({p,w,v,i,tick})=>{
  const tap=()=>{
    i._lastPoll=performance.now();i.simulateKey('KeyV',true);i.simulateKey('KeyV',false);
    i._dropStale(i._lastPoll+3600);
  };
  tap();tick();assert.equal(v.key,'excursion');tap();tick();assert.equal(v.key,'side');
  tap();i._releaseAll();tick();assert.equal(v.key,'side');
  tap();p.respawn();tick();assert.equal(v.key,'side');
},{real:true});
await trial('direct landing would drift on the new gravity plane',[
  part('block',[0,-1,0],[8,1,2]),part('gravity_field',[0,-12,-6],[2,2.4,.45],{direction:'front'}),
  part('block',[0,-8,-5.5],[5,16,.5])
],({p,v,tick})=>{
  assert(!v.setLayer('2'));tick(90);assert.equal(v.layer,0);
  close(p.pos.z,0);close(p.pos.y,0);assert(!p.held&&!p.dead);
},{base:false});
await trial('a field activated during a crossing changes the destination',[
  part('gravity_field',[0,-10,-6],[2,2,.45],{direction:'front',enable:'turn'})
],({w,p,v,tick})=>{
  assert(v.setLayer('2'));tick(11);w.signals.set('turn',true);tick(60);
  assert.equal(v.layer,0);close(p.pos.z,0);close(p.pos.y,0);assert(!p.held&&!p.dead);
  w.signals.set('turn',false);assert(v.setLayer('2'));tick(50);assert.equal(v.layer,1);close(p.pos.z,-6);
});
await trial('moving Layer Door tracks its real arrival',[
  part('vw_layer_door',[0,0,0],[1,1,1],line([6,0,0],1.4))
],({p,v,i,find,tick})=>{
  const d=find('vw_layer_door'),x=d.pos.x;assert(v.canUseDoor(d));
  i.action.pressed=true;tick(12);assert(p.isHeldBy('view-layer'));tick(19);
  assert.equal(v.layer,1);assert(d.pos.x>x+.48);close(p.pos.x,d.pos.x,.06);
  close(p.pos.z,-6);assert(!p.held&&!p.dead);
});
for(const mode of ['locked','gone','blocked','open']){
 await trial('front carry follows a '+mode+' door',[
   part('vw_layer_door',[0,0,0]),part('stomp_traffic_cone',[-2,0,0])
 ],({w,p,v,i,find,tick})=>{
   const d=find('vw_layer_door'),cone=find('stomp_traffic_cone');
   assert(p.loadout.carry.pickUp(cone));tick(4);
   const before=cone.pos.clone().sub(p.pos);
   assert(before.x>.4,'hand faces down lane');
   i.action.pressed=true;tick(9);assert(p.isHeldBy('view-layer'),'use with cargo');
   if(mode==='locked')d.onRuleAction('lock');
   if(mode==='gone')w.ctx.despawn(d);
   if(mode==='blocked')w.ctx.spawn('block',{pos:[.79,0,-6],scale:[.12,2,.5]});
   tick(46);
   assert.equal(v.layer,mode==='open'?1:0);close(p.pos.z,mode==='open'?-6:0);
   assert.equal(p.loadout.carry.item,cone);assert.equal(cone.carriedBy,p);assert(!p.held);
   close(cone.pos.x-p.pos.x,before.x,.05);close(cone.pos.z-p.pos.z,before.z,.05);
   if(mode==='locked'){ d.onRuleAction('unlock');i.action.pressed=true;tick(40);assert.equal(v.layer,1); }
 });
}
await trial('checkpoint wins against timed return',[],({w,p,v,explore,move,tick})=>{
  explore();move(4,0,3);assert(w.game.setCheckpoint([6,.02,-6],Math.PI/2));p.respawn();tick(105);
  assert.equal(v.key,'side');assert.equal(v.layer,1);close(p.pos.x,6);close(p.pos.z,-6);assert(!p.held);
  assert(!markerOf(w)?.visible);
},{side:{flipTime:.5}});
await trial('do not mount into ceiling on a ride lane',[
  part('travel_trotter',[1,0,0]),part('block',[1,2.12,0],[.7,.5,.8])
],({w,p,i,tick,find})=>{
  const r=find('travel_trotter');i.action.pressed=true;tick(12);
  assert(!p.mounted);assert(!p.mount(r));assert(!p.mounted);
  const ceiling=w.entities.find(e=>e.part?.type==='block'&&e.pos.y>1);
  w.ctx.despawn(ceiling);tick(4);assert(p.mount(r));tick(6);assert.equal(p.mounted,r);
},{side:{rideFlip:true}});
await trial('a second controller retains its hold if it interrupts a layer change',[],({p,v,tick})=>{
  assert(v.setLayer('2'));tick(11);
  p.hold('theatre',{hide:false,pos:new V3(4,.1,0)});tick(26);
  assert(!p.isHeldBy('view-layer'));assert(p.isHeldBy('theatre'));assert.equal(v.layer,0);
  p.release('theatre');tick(60);close(p.pos.z,0,.08);assert(!p.held&&!p.dead);
});
await trial('first person overrides a timed excursion and returns control',[],({w,p,i,v,explore,move,tick})=>{
  explore();move(3,0,4);v.setView('first');tick(70);
  assert(w.ctx.firstPerson?.active);assert(!markerOf(w)?.visible);
  i.move.z=1;const at=p.pos.clone();tick(20);assert(p.pos.distanceTo(at)>1);i.move.z=0;
  v.setView('side');tick(105);assert(!w.ctx.firstPerson?.active);assert.equal(v.key,'side');
  close(p.pos.z,0,.08);assert(p.model.root.visible);
},{side:{flipTime:.5}});
console.log(checks-failures,'passed,',failures,'failed');
if(failures)process.exitCode=1;
