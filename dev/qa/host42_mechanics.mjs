// Focused world-level checks. These complement the full roster sweep with
// obstacles, enemies, launchers, effects and controller transitions.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import {eye} from '../../src/play/firstPerson.js';
import {formFor} from '../../src/play/Possession.js';
import {installStickers} from '../../src/systems/stickers.js';
import {LevelStore} from '../../src/core/LevelStore.js';
import {exportLevel,readShare,exportFile} from '../../src/core/share/index.js';
import {makeGame,getLevel,exportGameCode,importGameCode} from '../../src/game/GameProject.js';
seedRandom(42);
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const part=(type,pos,props={},scale=[1,1,1],id=type)=>({type,id,pos,props,scale,yaw:0,rot:0});
const floor=()=>part('block',[0,-2,0],{},[32,2,32],'floor');
const wall=(pos=[0,0,6],id='wall',scale=[5,4,.12])=>part('block',pos,{},scale,id);
function level({type='enemy_walker',position=[0,.05,3],start=[0,.05,0],props,scale,extras=[],terrain=[floor()],view={}}={}){
 return {version:1,name:'Borrowed bodies',settings:{sky:'day',killY:-70},
  ext:{view:{preset:'first',possession:true,...view}},parts:[part('start',start),...terrain,
    ...(type?[part(type,position,props,scale,'guest')]:[]),...extras]};
}
const same=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b);
const results=[];
async function test(name,opts,fn){
 if(process.argv[2]&&!name.includes(process.argv[2]))return;
 let w;
 try{
  const l=opts.level||level(opts);
  w=await makeWorld(l);const p=w.player,b=w.borrow,i=stubInput(),e=w.entities.find(a=>a.part?.id==='guest');
  const c=w.ctx,fp=c.firstPerson,eq=c.equipment;setInput(w,i);
  const tick=(count=1,check)=>{for(let j=0;j<count;j++){
   w.update(1/60);i.clearEdges();
   assert.ok(Number.isFinite(p.pos.lengthSq()+p.vel.lengthSq()),'hero finite');
   if(b.host)assert.ok(b.host.pos.distanceTo(p.pos)<.05,'position tether');
   check?.();
  }};
  const capture=()=>{
   i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;
   assert.ok(b.host===e&&p.isHeldBy('borrow'),'capture at '+p.pos.toArray()+' from '+p.state+' target '+e.pos.toArray());assert.equal(e._borrowed,true);
  };
  const exit=()=>{i.action.pressed=true;tick();assert.ok(!b.host&&!p.isHeldBy('borrow'),'release')};
  const attack=(n=1)=>{i.attack.pressed=i.attack.held=true;tick(n);i.attack.held=false;tick()};
  const info=await fn({w,c,p,b,e,i,tick,capture,exit,attack,fp,eq,l});
  console.log('PASS',name,info??'');results.push(true);
 }catch(err){console.log('FAIL',name,err.stack?.slice(0,420));results.push(false)}
 finally{w?.dispose()}
}

await test('walkers cannot jump and held attacks stay in the host',{},({capture,exit,i,e,b,tick})=>{
 capture();tick(16);i.jump.pressed=i.jump.held=true;let peak=0;
 tick(30,()=>{peak=Math.max(peak,e.pos.y)});assert.ok(peak<.1);
 i.jump.held=false;i.move.z=1;tick(15);i.move.z=0;
 const start=e.pos.z;i.attack.held=i.attack.pressed=true;tick(10);
 assert.ok(b.rush&&e.pos.z>start+.9);exit();assert.equal(i.attack.held,false);
});
await test('a grounded host cannot earn Hang Time',{},({c,capture,exit,p,tick})=>{
 const stats=installStickers(c);
 capture();tick(144);
 assert.equal(stats.sess.air,0);
 exit();tick(20);
 p.launch(new V(0,15,0));tick(25);
 assert.ok(stats.sess.air>.2);
});
await test('flight and neutral capture key',{type:'enemy_flyer',position:[0,2,3]},({e,i,b,tick,exit})=>{
 i.crouch.held=i.action.pressed=true;tick(13);
 assert.ok(b.host===e);same(e.pos.y,2,.1);
 i.crouch.held=false;i.jump.held=true;tick(22);const y=e.pos.y;assert.ok(y>3);
 i.jump.held=false;i.crouch.held=true;tick(14);assert.ok(e.pos.y<y-.9);exit();
});
await test('swimmer can rise in water but cannot fly on dry land',
 {type:'enemy_fish',position:[0,.4,3],extras:[part('water',[0,0,3],{},[4,3,4])]},
 ({e,i,tick,capture})=>{
  capture();tick(4);assert.ok(e.body.water);const y=e.pos.y;
  i.jump.held=true;tick(15);assert.ok(e.pos.y>y+.7);
  tick(120);assert.ok(e.pos.y<3.7);
 });
await test('dry fin movement and one flop',{type:'enemy_fish'},({e,i,tick,capture})=>{
 capture();tick(8);i.jump.held=true;tick(18);same(e.pos.y,0,.05);
 i.jump.pressed=true;tick(7);assert.ok(e.pos.y>.2);tick(30);same(e.pos.y,0,.05);
});
await test('wall climb requires contact',{type:'cw_wallcreep',extras:[wall()]},({e,i,tick,capture,b})=>{
 capture();i.jump.held=true;i.move.z=1;tick(15);assert.ok(!b.climbing&&e.pos.y<.1);
 tick(44);assert.ok(b.climbing&&e.pos.y>.6);
 i.jump.held=false;i.move.z=-1;tick(35);assert.ok(!b.climbing&&e.pos.y<.1);
});
await test('shell banks instead of clipping',{type:'enemy_shell',extras:[wall()]},({e,tick,capture,attack})=>{
 capture();tick(10);attack(1);
 let far=0,reflected=false;tick(38,()=>{far=Math.max(far,e.pos.z);reflected||=e.body.vel.z<-1});
 assert.ok(far>4.5&&far<6&&reflected&&e.pos.z<2);
});
await test('ram stops and stuns at a wall',{type:'enemy_charger',extras:[wall()]},({e,b,tick,capture,attack})=>{
 capture();tick(10);attack(1);tick(22);assert.ok(!b.rush&&b.stun>0&&e.pos.z<6);
});
await test('growing snowball uses a larger contact body then resets',{type:'enemy_snowball'},
 ({e,tick,capture,attack})=>{
  const r=e.body.radius;capture();tick(4);attack();tick(35);
  assert.ok(e.body.radius>r*1.19);tick(44);same(e.body.radius,r);
 });
await test('tunnel through crawlspace and emerge safely',
 {type:'enemy_mole',extras:[wall([0,.5,7],'roof',[6,1,2.4])]},({w,c,e,b,p,i,tick,capture,exit})=>{
  capture();tick(5);assert.ok(e.body.height>.8);
  i.attack.held=i.attack.pressed=true;tick(27);
  assert.ok(b.low&&e.body.height<.4&&e.pos.z>6);
  i.attack.held=false;tick(3);assert.ok(b.stuck);
  i.action.pressed=true;tick();assert.ok(b.host===e&&b.blockedUntil>c.time);
  i.move.z=1;tick(125);i.move.z=0;assert.ok(!b.low&&!b.stuck&&e.body.height>.8);
  exit();assert.ok(w.col.canStand(p.pos,p.radius,p.height));
 });
await test('no room after a forced release falls back to spawn',
 {type:'enemy_mole',extras:[wall([0,.5,7],'roof',[6,1,2.4])]},({w,p,i,e,tick,capture,b})=>{
  capture();i.attack.held=i.attack.pressed=true;tick(27);
  assert.ok(b.low);w.despawn(e);tick(2);assert.ok(!b.host&&!p.dead&&p.pos.z<1);
 });
for(const [name,props] of [['logic_pressure_plate',{out:'press',who:'player'}],['tide_pressure_plate',{channel:'press'}]]){
 await test(name+' uses actual ground',{position:[0,1.1,3],extras:[part(name,[0,0,3],props)]},
  ({w,e,i,capture,tick})=>{
   capture();tick(36);assert.ok(e.body.grounded);assert.ok(w.signals.get('press'));
   i.move.z=1;tick(42);assert.ok(!w.signals.get('press'));
  });
}
await test('spring sends the host up',{position:[0,1.1,3],extras:[part('spring',[0,0,3],{power:22})]},
 ({e,capture,tick})=>{
  capture();let peak=0;tick(60,()=>{peak=Math.max(peak,e.pos.y)});assert.ok(peak>6&&peak<7.8);return peak.toFixed(2)+' m';
 });
await test('a solid wall blocks capture',{extras:[wall([0,0,1.5])]},({b,i,tick})=>{
 i.action.pressed=i.crouch.held=true;tick();assert.ok(!b.host&&!b.candidate);
});
for(const element of ['wind','water','fire','frost']){
 await test('Huffkin '+element+' narrow sustained jet',
  {type:'cw_huffkin',props:{element,on:.6,off:1,length:5}},
  ({b,c,e,fp,capture,attack,tick})=>{
   capture();fp.yaw=0;
   const hits=[];
   const bag=(x,z)=>{
    const t=c.spawn('enemy_walker',{pos:[x,0,z]});
    t.noContact=t.noSeparate=true;t.update=()=>{};
    t.onHit=hit=>{hits.push(hit);return true};return t;
   };
   const a=bag(0,5.6),d=bag(1.7,5.6);
   attack();tick(14);
   same(b.baseCool,1.6);
   assert.ok(e.rig.jet.visible,'jet telegraph');
   assert.ok(a.knockT>0&&!d.knockT,'narrow beam');
   fp.yaw=.58;tick(7);assert.ok(d.knockT>0);tick(25);
   assert.ok(!b.jet&&!e.rig.jet.visible&&b.cool>.7);
   if(['wind','water'].includes(element))assert.equal(hits.length,0);
   else assert.deepEqual(hits.map(hit=>hit.element),Array(2).fill(element==='frost'?'ice':'fire'));
  });
}
await test('a visible target takes a hit once',{type:'enemy_crab',extras:[part('enemy_walker',[0,0,4.65])]},
 ({w,e,capture,attack,tick})=>{
  const target=w.entities.find(o=>o.part.type==='enemy_walker');
  let hits=0;const onHit=target.onHit;
  target.onHit=function(...args){hits++;return onHit.apply(this,args)};
  capture();attack();tick(18);assert.equal(hits,1);assert.ok(target.dead||!target.alive);
  assert.ok(!e.dead);
 });
await test('cover stops close attacks',{type:'enemy_crab',extras:[wall([0,0,4]),part('enemy_walker',[0,0,4.7])]},
 ({w,capture,attack,tick})=>{
  const target=w.entities.find(o=>o.part.type==='enemy_walker');
  let hits=0;target.onHit=()=>{hits++};capture();attack();tick(10);assert.equal(hits,0);
 });
await test('shield deflects an enemy shot without self damage',{type:'enemy_knight'},
 ({i,e,p,c,tick,capture})=>{
  capture();tick(20);
  const health=e.hp,shot=c.combat.fire('watch_pea',{owner:{pos:new V(0,1,11)},from:e.pos.clone().add(new V(0,.55,1.7)),dir:new V(0,0,-1)});
  i.crouch.held=true;tick(2);
  assert.ok(shot.owner===p&&shot.spawner===e&&shot.body.vel.z>0);tick(12);same(e.hp,health);
 });
await test('lookout range, sleep, partial shot, full shot and signal',
 {type:'watch_nest',props:{focus:.4,rest:.3,range:14,disable:'sleep',linger:.15,velocity:1.4,damage:2,output:'fired'}},
 ({w,b,c,e,tick,capture,attack,fp})=>{
  let shots=0;w.signals.on('fired',on=>{if(on)shots++});
  capture();w.signals.set('sleep',true);attack(12);assert.ok(b.locked&&!b.focus&&!shots);
  w.signals.set('sleep',false);tick(3);assert.ok(b.locked);tick(10);assert.ok(!b.locked);
  attack(6);
  const weak=w.entities.find(o=>o.part.type==='watch_tracer');
  assert.ok(weak&&weak.damageMul===2&&weak.body.vel.length()>44&&weak.life<.31&&shots===1);
  tick(20);fp.pitch=-.24;attack(31);
  const pierce=w.entities.find(o=>o.part.type==='borrow_lance');
  assert.ok(pierce&&pierce.pierceLeft>=3&&pierce.spawner===e&&shots===2);
  assert.ok(pierce.body.vel.clone().normalize().dot(w.camera.camera.getWorldDirection(new V()))>.999);
  assert.ok(!b.focus&&!e.ray.visible&&!fp.scoped);
 });
await test('giant first-person sentry aims along a spinning planet',
 {type:'watch_rack',start:[8.05,0,0],position:[8.05,0,3],scale:[2.5,2.5,2.5],
  terrain:[part('gravity_planet',[0,-8,0],{enemies:true,spin:16})]},({w,c,fp,e,capture,tick,attack,exit})=>{
  capture();tick(30);assert.ok(e.gravityFrame);fp.pitch=-.35;fp.yaw=.63;attack();
  const axis=w.camera.camera.getWorldDirection(new V());
  const fired=w.entities.filter(o=>o.part.type==='watch_pea');
  assert.equal(fired.length,3);assert.ok(Math.max(...fired.map(o=>axis.dot(o.body.vel.clone().normalize())))>.99);
  const eyePos=e.pos.clone().add(new V(0,eye(e),0).applyQuaternion(e.gravityFrame.q));
  assert.ok(eyePos.distanceTo(w.camera.camera.position)<.01);
  exit();assert.ok(fp.active);
 });
for (const type of ['cw_dozer','champ_crowd_wave','cloud_cw_anvil_squall'])
 await test('oversized solid on a curved floor '+type,
  {type,start:[0,8.1,0],position:[0,7.8,2.6],scale:[1.8,1.8,1.8],
   props:{$ai:{mode:'pace',speed:3,range:3,aggro:'never'}},
   terrain:[part('gravity_planet',[0,-8,0],{enemies:true})]},
  ({w,e,p,capture,tick,exit,i})=>{
   capture();i.aim.pressed=true;tick(115);
   const start=e.pos.clone();exit();
   assert.ok(p.pos.distanceTo(start)<6);
   tick(44);
   assert.ok(!p.dead&&p.pos.length()>7.75&&p.pos.length()<14);
  });
await test('aerial attack keeps its downward spread in first person',
 {type:'fold_lantern_yokai',position:[0,3.5,2]},({c,fp,capture,attack})=>{
  capture();fp.pitch=0;
  const dir=[],fire=c.combat.fire;
  c.combat.fire=function(id,a){if(id==='borrow_ember')dir.push(a.dir.clone());return fire.apply(this,arguments)};
  attack();assert.equal(dir.length,3);
  assert.ok(dir.every(v=>v.y<-.5)&&dir[0].dot(dir[2])<.96);
 });
for(const type of ['gloom_cw_gallery_gazer','gloom_cw_lantern_warden','stomp_searchlight_chopper']){
 await test('borrowed alarms '+type,
  {type,props:{alarm:'A',channel:'A'},
   extras:type==='gloom_cw_gallery_gazer'?[part('gloom_candle_stand',[1,0,3])]:[]},
  ({w,c,e,capture,exit,tick,i,attack})=>{
   let pulses=0;w.signals.on('A',on=>{if(on)pulses++});
   capture();tick(22);
   const vision=e._w3st;
   if(vision){
    c.stealth.noise(e.pos,6);c.stealth.alertAll(e.pos,6,e.pos);
    assert.equal(vision.state,'calm');assert.ok(!vision.cone?.visible);
   }
   assert.equal(pulses,0);
   if(e.beam?.pos){
    const start=e.beam.pos.clone();i.move.z=1;tick(24);i.move.z=0;
    assert.ok(e.beam.pos.distanceTo(start)>1&&e.beam.pos.distanceTo(e.pos)<2.1);
   }
   attack();tick(20);assert.equal(pulses,1);exit();
   if(vision){tick(85);assert.ok(!vision.suspended&&vision.cone?.visible)}
  });
}
for(const [type,all] of [['gloom_cw_night_owl',true],['gloom_snuffer',false]]){
 await test('borrowed lights '+type,
  {type,extras:[part('gloom_candle_stand',[1,0,3],{},undefined,'near'),part('gloom_candle_stand',[4,0,3],{},undefined,'far')]},
  ({w,capture,attack,tick})=>{
   const lamp=id=>w.entities.find(a=>a.part.id===id);
   capture();tick(20);assert.ok(lamp('near').lit&&lamp('far').lit);
   attack();tick(15);assert.ok(!lamp('near').lit);assert.equal(lamp('far').lit,!all);
  });
}
await test('borrowed parrot calls only nearby sentries',
 {type:'tide_parrot_spy',props:{alertRadius:9},extras:[part('enemy_walker',[7,0,3],{},undefined,'near'),part('enemy_walker',[12,0,3],{},undefined,'far')]},
 ({w,capture,attack,tick})=>{
  const calls=[];
  for(const a of w.entities)if(a.part.type==='enemy_walker')a.alert=time=>{calls.push([a.part.id,time])};
  capture();attack();tick(16);assert.deepEqual(calls,[['near',8]]);
 });
await test('view zone masks the host only while inside',
 {type:'enemy_flyer',view:{preset:'free'},extras:[part('vw_view_zone',[0,-.1,8],{view:'first',blend:0},[1,1,.38])]},
 ({fp,i,e,capture,tick,b,exit})=>{
  const mask=e.object3D.layers.mask;
  capture();assert.ok(!fp.active);i.move.z=1;tick(40);
  assert.ok(fp.active&&fp.hands?.host===e&&!b.ring.visible&&e.object3D.layers.mask===0);
  tick(68);assert.ok(!fp.active&&!fp.hands&&b.ring.visible&&e.object3D.layers.mask===mask);exit();
 });
await test('moving rig and host stay aligned on a gravity switch',
 {type:'watch_beacon',scale:[2.5,2.5,2.5],terrain:[
  part('gravity_field',[0,-3,0],{direction:'down',group:'test',enemies:true},[3,4,3]),
  part('gravity_switch',[5,0,0],{group:'test',sequence:'down,up',advance:'flip',remote:true}),
  floor(),wall([0,10,0],'ceiling',[10,1,10])
 ]},({w,p,e,fp,capture,tick,exit})=>{
  tick(2);capture();tick(36);w.signals.pulse('flip');tick(90);
  assert.ok(fp.active&&e.gravityFrame&&p.gravityFrame);
  assert.ok(new V(0,1,0).applyQuaternion(e.gravityFrame.q).y<-.9);
  exit();assert.ok(fp.active&&!p.dead);
 });
await test('controller edges survive hitstop',{},({w,i,b,capture,tick})=>{
 w._hitstop=.08;capture();i.aim.pressed=true;tick(10);assert.ok(b.stage>0);
});
for(const event of ['respawn','death','despawn','teleport','competing hold','cutscene','battle','host killed']){
 await test('interrupt '+event,{type:'enemy_charger'},({w,b,p,e,i,c,tick,capture})=>{
  capture();tick(30);i.attack.pressed=true;tick(2);assert.ok(b.wind>0);
  let releases=0;c.events.on('releasedHost',()=>releases++);
  if(event==='respawn')p.respawn();
  if(event==='death')p.kill('fall');
  if(event==='despawn')w.despawn(e);
  if(event==='teleport')p.teleport([7,1,8],0,true);
  if(event==='competing hold')p.hold('other',{pos:[7,1,8],hide:false});
  if(event==='cutscene')c.cutscene={};
  if(event==='battle')c.battle={active:true};
  if(event==='host killed')e.onHit({kind:'star',damage:99,from:p},c);
  tick(3);assert.ok(!b.host&&!p.isHeldBy('borrow')&&!e._borrowed);assert.equal(releases,1);
  if(event==='respawn')assert.ok(p.pos.z<1&&!p.dead);
  if(event==='death')assert.ok(p.dead);
  if(event==='teleport'||event==='competing hold')assert.ok(p.pos.x>6&&p.pos.z>7);
  if(event==='competing hold')assert.ok(p.isHeldBy('other'));
  if(event==='cutscene')c.cutscene=null;
  if(event==='battle')c.battle=null;
 });
}
{
 const lesson=level({type:'enemy_charger'});
 lesson.settings.kits=['battle'];
 await test('battle releases the host before staging, only on accepted entry',{level:lesson},
 async({w,c,b,capture,i,tick,e,p})=>{
  const B=c.kits.battle;assert(B);
  await B.pickStarter(['tumblet'],16);assert(B.usable());
  capture();tick(30);i.attack.pressed=true;tick(2);assert.ok(b.wind>0);
  const events=[];
  c.events.on('releasedHost',()=>events.push('released'));
  c.events.on('battleStart',()=>events.push(b.host?'still held':'free'));
  assert.equal(await B.start({}),null);
  assert.ok(b.host&&e._borrowed&&p.isHeldBy('borrow'));
  const running=B.start({wild:{species:'Digby',level:2}});
  const freeAtEntry=!b.host&&!p.isHeldBy('borrow')&&!e._borrowed;
  const t=c.time,at=p.pos.clone(),held=B.active;
  if(held)tick(4);
  const result=await running;assert(result&&!result.error);
  assert(freeAtEntry&&held,'released before staging');
  assert.deepEqual(events,['released','free']);
  assert(!B.active&&!b.host&&!e._borrowed&&p.pos.distanceTo(at)<.001);same(c.time,t);
  tick(12);assert(!p.dead&&c.time>t&&!p.isHeldBy('borrow'));
 });
}
await test('inventory, ammo, reload and aim resume after release',
 {extras:[part('gear_gallery_carbine',[0,20,0]),part('gear_gallery_rail',[0,20,1])]},
 ({eq,c,p,i,tick,capture,exit,attack,b})=>{
  eq.give(registry.getDef('gear_gallery_rail').weaponId);eq.give(registry.getDef('gear_gallery_carbine').weaponId);
  tick(4);const id=eq.active,clip=eq.clip(id),ammo=eq.ammo(id);
  assert.ok(clip>1&&eq.useAmmo(id));assert.ok(p.loadout._startReload(eq.activeRec));
  const reload=p.loadout.reloadT;
  capture();tick(30);
  i.swap.pressed=i.drop.pressed=i.cast.pressed=true;attack(58);i.aim.pressed=i.aim.held=true;tick(2);
  assert.equal(eq.active,id);assert.equal(eq.list.length,2);assert.equal(eq.clip(id),clip-1);
  assert.equal(eq.ammo(id),ammo);same(p.loadout.reloadT,reload);assert.ok(!p.loadout.aiming);
  i.aim.held=false;exit();tick(Math.ceil(reload*60)+3);assert.equal(eq.clip(id),clip);
  return id;
 });
for(const [id,shot] of [['champ_archery_bow','champ_arrow'],['champ_javelin_thrower','champ_javelin']]){
 await test('cancel independent charge '+id,{extras:[part('gear_'+id,[0,10,0])]},
  ({w,eq,p,c,b,i,capture,tick,exit})=>{
   const fire=c.combat.fire;let thrown=0;
   c.combat.fire=function(name,...args){
    const result=fire.call(this,name,...args);if(result&&name===shot)thrown++;return result;
   };
   eq.give(id);tick(6);i.attack.pressed=i.attack.held=true;tick(12);
   const charging=p._champTicker;assert.ok(charging?.alive);
   capture();i.attack.held=false;tick(24);
   assert.ok(charging._ended&&!thrown);
   exit();tick(40);i.attack.pressed=i.attack.held=true;tick(7);i.attack.held=false;tick(3);
   assert.equal(thrown,1);
  });
}
await test('cancel independent putt',{extras:[part('golf_tee',[8,0,8]),part('sc_golf_ball',[0,.04,1]),part('gear_sc_putter',[0,10,0])]},
 ({w,eq,c,i,capture,tick})=>{
  eq.give('sc_putter');tick(4);
  // Exercise a charge begun by a same-frame use event, before the putter's
  // following update temporarily immobilises the hero for aiming.
  const hub=c._scorecards;hub.beginCharge();assert.ok(hub.charge);
  const ball=hub.charge.ball,target=ball.pos.clone();
  capture();i.attack.held=false;tick(26);
  assert.ok(!hub.charge&&ball.pos.distanceTo(target)<.04&&!hub.strokes);
 });
await test('damage and healing retain the host until death',{view:{injury:true,recovery:2}},
 ({p,c,b,w,tick,capture})=>{
  capture();tick(35);assert.ok(!p.iframes||p.iframes<.01);
  p.hurt(1);tick(2);assert.ok(w.game.wound>0&&b.host);w.game.heal();assert.equal(w.game.wound,0);
  tick(100);assert.ok(p.hurt(1));tick(90);
  assert.ok(w.game.wound>0&&p.hurt(1));assert.equal(w.game.hearts,0);tick(3);assert.ok(p.dead&&!b.host);
 });
await test('linked twins reward exactly one token',{type:'gulch_boiler_twins'},
 ({c,w,e,p,b,tick,capture,exit})=>{
  let rewards=0,deaths=0;
  c.events.on('entitySpawned',payload=>{if((payload.entity||payload).part?.type==='gulch_token')rewards++});
  c.events.on('enemyDied',({entity})=>{if(entity===e||entity===e.twin)deaths++});
  capture();assert.ok(e.twin&&e.twin.twin===e);const other=e.twin;tick(20);exit();
  assert.equal(rewards,0);assert.equal(deaths,0);
  e.onHit({kind:'explosion',from:p,damage:100},c);tick(10);
  assert.ok(e.dead&&other.enraged);assert.equal(rewards,0);
  other.onHit({kind:'explosion',from:p,damage:100},c);tick(2);
  assert.equal(rewards,1);assert.equal(deaths,2);
 });
await test('nearest flock member can take its own turn',
 {type:'cloud_storm_petrel',props:{flock:3}},({w,e,p,i,b,tick,exit})=>{
  tick(19);
  const flock=w.entities.filter(o=>o.part?.type==='cloud_storm_petrel');
  assert.equal(flock.length,4);
  const guest=flock.find(o=>o!==e);p.teleport(guest.pos.clone(),0,true);
  i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;
  assert.ok(b.host&&flock.includes(b.host)&&b.host!==e);
  tick(23);exit();
 });
await test('legacy form and tuning round trips',{},async()=>{
 const settings={pace:1.35,recovery:.65,reach:1.4,power:2,signature:false};
 const l=level({type:'enemy_walker',props:{$form:'flit',$borrow:settings},view:{injury:true,recovery:4,fov:82}});
 const {code,env}=await exportLevel(l);
 const game=await importGameCode(await exportGameCode(makeGame({levels:{lab:l}})));
 const store=new LevelStore();store.load(structuredClone(l));
 const variants=[store.toJSON(),(await readShare(code)).level,
  (await readShare((await exportFile(env,{compact:false})).text)).level,getLevel(game,'lab')];
 for(const candidate of variants){
  const item=candidate.parts.find(x=>x.type==='enemy_walker');assert.equal(item.props.$form,'flit');
  assert.deepEqual({...item.props.$borrow},settings);assert.equal(candidate.ext.view.fov,82);
  const w=await makeWorld(candidate);
  try{
   const i=stubInput();setInput(w,i);i.crouch.held=i.action.pressed=true;w.update(1/60);i.clearEdges();
   const b=w.borrow;assert.ok(b.host&&b.mode==='fly'&&!b.sequence&&w.ctx.firstPerson.active);
   same(b.pace,1.35);same(b.power,2);same(b.recovery,.65);same(b.reach,1.4);
  }finally{w.dispose()}
 }
 return 'LevelStore, level code, readable file, game code';
});
await test('blocked form stays protected',{props:{$form:'off'}},({e,i,b,tick})=>{
 assert.ok(!formFor(e));i.crouch.held=i.action.pressed=true;tick(3);assert.ok(!b.host&&!b.candidate);
});
console.log('world checks',results.filter(Boolean).length,'passed of',results.length);
if(results.some(x=>!x))process.exitCode=1;
