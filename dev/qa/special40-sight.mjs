// Cross-entity interactions on the wall of a moon and a wrapped cylinder.
import {assert,check,part,point,mark,finish,V,fmt,pos} from './special40-world.mjs';
import {litAt,heroLit} from '../../src/franchises/gloom/light.js';
const arc=(z,h=0)=>[(16+h)*Math.cos(z/16),0,(16+h)*Math.sin(z/16)];
const walk='enemy_walker',zone='territory',shadow='dune_shadow_hand',eye='gloom_cw_gallery_gazer';
for(const shape of ['box','cyl'])for(const mode of ['auto','named','ignore']){
 const auto=mode==='auto',guard=mode==='named';
 const props={shape,name:'perch',autoAssign:auto,onExit:'stuck'};
 const ai=guard?{$ai:{mode:'guard',zone:'perch',aggro:'inZone',radius:9,speed:2.5}}:{};
 await check(zone,shape+'-'+mode,({w,e,p,tick,place,damage})=>{
  const a=w.byId.get(walk);tick(6);assert.ok(a.gravityFrame);
  assert.equal(e.members().includes(a),mode!=='ignore','membership');
  if(mode==='ignore'){assert.ok(!a.behavior?.zone);return}
  const b=a.behavior;
  assert.ok(new V().copy(b.home).distanceTo(new V(16,0,0))<.01,'anchor moved');
  const target=()=>w.gravity.run(a,()=>b.allowTarget(p));
  assert.equal(target(),false,'leaked outside target');
  place(new V(...arc(3)));tick(4);assert.ok(target(),'missing target inside');
  if(guard){
   assert.equal(b.state,'notice');tick(34);assert.equal(b.state,'chase');
   assert.ok(a.pos.z>.1,'guard stood still');
  }
  place(new V(...arc(6)));tick(6);assert.equal(target(),false,'did not drop target');
  if(guard){tick(120);assert.equal(b.state,'idle');assert.ok(a.pos.distanceTo(new V(16,0,0))<.48,'guard did not return')}
  // Real afterPhysics clamp. Move the enemy just past the opposite fence.
  a.pos.set(...arc(-5));a.body.vel.set(0,0,-3);tick(2);
  assert.ok(e.contains(a.pos,.02),'stuck escaped');damage(0);
  return 'clamp='+pos(a.pos);
 },{origin:[16,-1.5,0],props,extras:[part(walk,[16,0,0],ai)],surfacePad:arc(6)});
}
await check('gloom_cw_candle_procession','floor-and-lights',({w,e,tick,damage})=>{
 const tile=w.byId.get('gloom_dark_floor');
 tick(8);assert.ok(tile.solid&&tile.colliders[0].enabled,'unlit tile at origin');
 let worst=0;
 for(let j=0;j<135;j++){
  tick();
  const flame=mark(e.members[0].children[1]);
  worst=Math.max(worst,flame.distanceTo(e.lights[0].pos));
  assert.ok(litAt(w.ctx,flame),'visible candle gives no light');
 }
 assert.ok(worst<.75,'displaced light');
 assert.ok(!tile.solid&&!tile.colliders[0].enabled,'floor stayed on');
 e.setActive(false);tick(2);assert.ok(!litAt(w.ctx,e.lights[0].pos),'disabled light persisted');
 e.setActive(true);tick(2);assert.ok(litAt(w.ctx,e.lights[0].pos),'missing relit procession');
 damage(0);return 'maxFlameOffset='+fmt(worst);
},{props:{count:1,speed:2.2,light:1.7,length:8},extras:[part('gloom_dark_floor',[16.9,-.4,0])]});
await check('gloom_cw_falling_chandelier','oriented-shaft',({w,e,tick,damage})=>{
 tick(3);
 assert.ok(litAt(w.ctx,point(e,0,4,0)),'dark under lamp');
 assert.ok(!litAt(w.ctx,point(e,-3,0,0)),'leak to side');
 assert.ok(!litAt(w.ctx,point(e,0,8,0)),'leak above lamp');
 assert.ok(e.light.pos.distanceTo(point(e,0,e.y+.8,0))<.05,'displaced light');
 e.setActive(false);tick();assert.ok(!litAt(w.ctx,point(e,0,1,0)),'disabled shaft persisted');
 e.setActive(true);tick();assert.ok(litAt(w.ctx,point(e,0,1,0)),'shaft absent');damage(0);
});
for(const test of ['dark','lit','side','shadow','unseen','rear']){
 const pad=test==='rear'?arc(-3):test==='side'?[16,-3,0]:arc(3);
 const extras=test==='dark'?[]:[part('gloom_planted_candle',pad)];
 if(test==='shadow')extras.push(part(shadow,[16,0,0],{period:60,effect:'hide'}));
 await check(eye,test,({w,p,e,tick,damage})=>{
  if(test==='unseen')p.unseen=true;
  tick(45);
  const on=test==='lit',st=e._w3st;
  assert.equal(heroLit(w.ctx,.3),test!=='dark','outside-frame light');
  assert.equal(w.gravity.run(e,()=>heroLit(w.ctx,.3)),test!=='dark','inside-frame light');
  assert.equal(st.vis,on,'line of sight');assert.equal(!!w.signals.get('bell'),on,'alarm');
  if(on){
   assert.equal(st.state,'alert');assert.ok(st.point.distanceTo(p.pos)<.25,'alarm point drift');
   w.byId.get('gloom_planted_candle').destroy();tick(242);
   assert.ok(!st.vis&&!w.signals.get('bell'),'alarm failed to clear');
  }
  damage(0);
 },{props:{sweep:0,alarm:'bell'},extras,surfacePad:pad});
}
for(const test of ['brief','dwell','edge','far','leap']){
 const pad=test==='far'?arc(8):test==='edge'?[16,1.25,3]:test==='leap'?arc(3,3):arc(3);
 await check(shadow,test,({e,tick,place,damage})=>{
  tick(2);e.onRuleAction('motionStop');tick(12);damage(0);
  if(test==='brief'){place(new V(...arc(-3)));tick(20);damage(0)}
  else if(test==='leap'){tick(8);damage(0)}
  else {tick(16);damage(test==='edge'?0:1)}
 },{props:{period:60},surfacePad:pad});
}
await check(shadow,'overlap-disable-suit',({w,p,e,tick,place,damage})=>{
 const b=w.byId.get('second');
 tick(5);const hidden=()=>w.ctx.stealth.playerHidden();
 assert.ok(hidden(),'not hidden');
 e.setActive(false);tick();assert.ok(hidden(),'lost second shadow');
 b.setActive(false);tick();assert.ok(!hidden(),'stale shadow');
 b.setActive(true);tick();assert.ok(hidden(),'missing reactivation');
 p.unseen=true;place(new V(...arc(-3)));tick();assert.ok(p.unseen&&hidden(),'suit overwritten');
 p.unseen=false;tick();assert.ok(!hidden(),'suit release stale');
 place(new V(...arc(3)));tick();assert.ok(hidden());b.destroy();tick();assert.ok(!hidden(),'destroyed shadow persisted');
 damage(0);
},{props:{period:60,effect:'hide'},surfacePad:arc(3),extras:[part(shadow,[16,0,0],{period:60,effect:'hide'},1,0,'second')]});
for(const test of ['wall','sleep','reawaken','alarm-handoff','noise','decoy','near']){
 const pad=arc(['noise','decoy'].includes(test)?-3:3),extras=[part('gloom_planted_candle',pad)];
 if(test==='wall')extras.push(part('block',[17,-1,1.65],{},[4,2,.45]));
 if(test==='alarm-handoff')extras.push(part(eye,[16,.5,0],{sweep:0,alarm:'bell'},1,0,'second'));
 await check(eye,test,({w,e,p,tick,damage})=>{
  const s=w.ctx.stealth;
  const ping=()=>!!w.signals.get('bell');
  const state=()=>s.stateOf(e);
  if(test==='noise'||test==='decoy'){
   tick(2);assert.equal(state(),'calm');
   w.gravity.run(p,()=>s.noise(p.pos,5));
   assert.equal(state(),'curious','missed noise');
   assert.ok(e._w3st.point.distanceTo(p.pos)<.05,'noise in local frame');
   if(test==='decoy'){
    w.gravity.run(e,()=>assert.ok(s.gate(e)?.pos.distanceTo(p.pos)<.05,'decoy outside frame'));
    assert.ok(s.gate(e)?.pos.distanceTo(p.pos)<.05,'decoy stranded in local frame');
   }
   return;
  }
  tick(45);
  if(test==='wall'){assert.ok(!e._w3st.vis&&!ping(),'saw through wall');return}
  assert.ok(ping()&&state()==='alert','did not sound alarm');
  if(test==='near'){
   assert.equal(w.gravity.run(p,()=>s.alertsNear(p.pos,5)),1,'near alert missing');
   return;
  }
  if(test==='reawaken'){
   e.onHit({kind:'star'});tick(6);
   assert.ok(!ping(),'alarm on after death');tick(94);
  }else{
   e.setActive(false);tick(2);
   if(test==='alarm-handoff'){
    const other=w.byId.get('second');
    assert.ok(ping()&&state()==='calm'&&s.stateOf(other)==='alert','silenced second guard');
    other.setActive(false);tick();assert.ok(!ping(),'last alarm never cleared');return;
   }
   assert.ok(!ping()&&!e._w3st.vis&&state()==='calm','inactive alarm');
   e.setActive(true);tick(48);
  }
  assert.equal(s.viewers.filter(a=>a===e).length,1,'watcher registration');
  assert.ok(!e.dead&&e._w3st.vis&&state()==='alert'&&ping(),'alarm failed to return');
  damage(0);
 },{props:{sweep:0,alarm:'bell',respawn:'seconds',respawnTime:.5},surfacePad:pad,extras});
}
finish();
