import assert from 'node:assert/strict';
import {course,pt,sim,registry} from './world.mjs';
import {createSaveApi} from '../../../src/game/GameSave.js';
const {FURNITURE}=await import('../../../src/parts/kit_home.js');
const {itemInfo}=await import('../../../src/kits/home/data/nature.js');
const {lunarPhase}=await import('../../../src/kits/home/stations.js');

const part=(id,x=0,z=0,props={},name=id,yaw=0)=>pt(name,'home_f_'+id,[x,1,z],props,yaw);
const furniture=(H,id)=>H.list('furniture').find(c=>c.f.id===id);
const use=(H,id)=>furniture(H,id).interact.act();
function pick(H,id){
  const [name,menu,send]=H.panels.lastArgs;
  assert.equal(H.panels.last,'choose');
  assert(menu.some(row=>row[0]===id),name+' lacks '+id);
  send(id);return send;
}
const action=({inp,tick})=>{inp.action.pressed=true;tick(2);assert(!inp.action.pressed);};

{
  const level=course('Watering demo',[
    part('spring_drop',-3,0),part('spring_sprout',3,0),
    pt('herbs','home_garden_bed',[0,1,4],{cols:3,rows:3,crop:'crop_turnip'},90)
  ]);
  const s=await sim(level),{H,w,inp,tick,spot,done}=s;
  const notes=[];H.toast=t=>notes.push(t);
  spot([-3,1,1],Math.PI);assert.equal(H.near?.f?.id,'spring_drop');
  action(s);pick(H,'water');assert.match(notes.at(-1),/watering can/);assert(!H.home.rainCan);
  const eq=w.ctx.equipment;eq.give('home_can');eq.select(eq.list.indexOf('home_can'));
  assert.equal(H.act.tool(),'can');action(s);pick(H,'water');assert.equal(H.home.rainCan,1);
  const g=H.first('garden');
  assert.equal(g.cols,3);assert.equal(g.rows,3);
  const wet=()=>g.tiles().filter(t=>t[2]).length;
  const water=()=>{inp.attack.pressed=true;tick(26);};
  spot([2,1,2],0);water();assert(H.home.rainCan);assert.equal(wet(),0);
  spot([0,1,3.18],0);water();assert.equal(wet(),9);assert(!H.home.rainCan);
  use(H,'spring_drop');pick(H,'water');assert.match(notes.at(-1),/refills/);
  const store=H.bag.count('seed_honey_clover');
  use(H,'spring_sprout');const cb=pick(H,'seed_honey_clover');
  cb('seed_honey_clover');use(H,'spring_sprout');assert.equal(H.bag.count('seed_honey_clover'),store+1);
  assert.match(notes.at(-1),/daily reset/);
  H.home.wxNext='clear';H.newDay('test');
  use(H,'spring_sprout');const old=H.panels.lastArgs[2];
  H.newDay('test');old('seed_wheat');assert.equal(H.bag.count('seed_wheat'),0);
  use(H,'spring_sprout');pick(H,'seed_wheat');assert.equal(H.bag.count('seed_wheat'),1);
  use(H,'spring_drop');pick(H,'water');assert(H.home.rainCan);done();
  console.log('PASS rain chain, missing tool, real watering sweep on a rotated bed, reserve on miss, daily seed and stale menu guards');
}
{
  const level=course('Fruit stall',[
    part('summer_ice',-4),part('autumn_apple'),part('everyday_laundry',4),
    part('village_honey_cart',-4,-4),part('village_crate_cart',0,-4),part('village_flour_cart',4,-4)
  ]);
  const gameId='qa-b49-fruit';
  const first=await sim(level,{save:createSaveApi({gameId})}),{H,spot}=first;
  const notes=[];H.toast=t=>notes.push(t);
  spot([-4,1,1.16],Math.PI);assert.equal(H.near?.f?.id,'summer_ice');
  action(first);pick(H,'how');assert.match(notes.at(-1),/strawberry/);
  H.bag.add('crop_peach_tree',1);
  action(first);pick(H,'crop_peach_tree');
  assert.equal(H.bag.count('good_ice'),1);assert.equal(H.bag.count('crop_peach_tree'),0);
  action(first);pick(H,'usual');assert.equal(H.bag.count('good_toast'),1);
  action(first);assert(!H.panels.lastArgs[1].some(row=>row[0]==='usual'));
  spot([0,1,1.02],Math.PI);assert.equal(H.near?.f?.id,'autumn_apple');
  H.bag.add('crop_apple_tree');action(first);pick(H,'juice');assert.equal(H.bag.count('crop_apple_tree'),1);
  H.bag.add('crop_apple_tree');action(first);pick(H,'juice');
  assert.equal(H.bag.count('good_cider'),1);assert.equal(H.bag.count('crop_apple_tree'),0);
  H.bag.add('crop_cotton_puff');use(H,'everyday_laundry');pick(H,'spin');
  assert.equal(H.bag.count('good_cloth'),2);
  use(H,'everyday_laundry');pick(H,'usual');assert.equal(H.panels.last,'storage');
  for(const [model,id] of [['honey','good_honey'],['crate','crop_carrot'],['flour','crop_wheat']]){
    const key='village_'+model+'_cart';use(H,key);pick(H,'pick');use(H,key);assert.equal(H.bag.count(id),1);
  }
  const held=furniture(H,'village_honey_cart');held.ent.pos.x+=5;held.interact.act();
  assert.equal(H.bag.count('good_toast'),1);
  H.commit();first.done();
  const second=await sim(level,{save:createSaveApi({gameId})});
  for(const id of ['good_tonic','good_ice','good_cider'])assert(itemInfo(id)?.value);
  for(const id of ['good_ice','good_cider','good_honey','good_toast'])assert.equal(second.H.bag.count(id),1);
  use(second.H,'summer_ice');assert(!second.H.panels.lastArgs[1].some(row=>row[0]==='usual'));
  second.done();
  console.log('PASS real harvest-consumption actions, missing ingredient, old toast and storage uses, carts, moving receipt and active save');
}
{
  const level=course('Frostwatch',[part('winter_bell',-3),part('odd_moon_fountain'),part('autumn_leaf_sign',3),part('cadet_cloudbed',6)]);
  const s=await sim(level),{H,w,tick,done}=s,notes=[];
  H.toast=t=>notes.push(t);w.ctx.clock.configure({start:23.75,speed:0});tick();
  const clock=furniture(H,'winter_bell');
  assert.match(clock.interact.label(),/0h 15m/);
  assert(Math.abs(clock.ent.object3D.getObjectByName('animMinute').rotation.z+Math.PI*1.5)<.001);
  use(H,'winter_bell');assert.match(notes.at(-1),/to midnight/);
  use(H,'odd_moon_fountain');assert.match(notes.at(-1),/moon/i);
  assert.equal(lunarPhase({ctx:{clock:{calendar:{day:10962}}}}),'New moon');
  use(H,'autumn_leaf_sign');assert.match(notes.at(-1),/Tomorrow/);
  H.forecast=i=>({weather:'clear',day:i+1,season:'winter'});
  use(H,'autumn_leaf_sign');assert.equal(H.panels.last,'forecast');
  const old=H.home.wxNext;w.ctx.clock.calendar={source:'computer',serviceDay:12};
  use(H,'cadet_cloudbed');assert.equal(H.home.wxNext,old);assert.match(notes.at(-1),/computer/);
  delete w.ctx.clock.calendar;done();
  console.log('PASS live clock hands, countdown and moon phase, forecast hook and fallback, computer weather-bed safeguard');
}
{
  const details={cabinet:'Beat Tapper',board:'Sundae',tournament:'2028-02-29',tapOffset:-45,practicePercent:60,target:500,targetSignal:'A',song:'First'};
  const level=course('Game table',[
    pt('room','home_room',[0,1,0],{name:'Music',w:8,d:7,furniture:'free'}),
    {...part('base_game_table',0,0,details),pos:[0,1.2,0]}
  ]);
  level.ext={songs:{firstSong:{name:'First'}}};
  const s=await sim(level),{H,D,w,tick,done}=s;
  const z=D.zones()[0],table=()=>furniture(H,'base_game_table');
  const old=w.ctx.music;let cabinet,ended=0,scores=0;
  w.ctx.events.on('homeBeatTarget',()=>scores++);
  w.ctx.music={...old,openHomeCabinet(ctx,opts){
    assert.equal(ctx,w.ctx);cabinet=opts;return ()=>{ended++;opts.onClose();};
  }};
  table().interact.act();assert.equal(H.panelOpen,'homeCabinet');assert(!D.open(z));
  assert.equal(cabinet.song,'song:firstSong');assert.equal(cabinet.tournament,'2028-02-29');assert.equal(cabinet.target,500);
  cabinet.onTarget();assert.equal(scores,1);cabinet.onClose();
  assert(!H.panelOpen);assert(D.open(z));assert(D.pickUp(table().record));D.cursor.z=-1;assert(D.place());D.close();tick();
  assert.equal(table().ent.part.props.targetSignal,'A');assert.equal(table().ent.part.props.tapOffset,-45);
  const prompts=[];H.toast=t=>prompts.push(t);
  const api=w.ctx.music.openHomeCabinet;
  w.ctx.music.openHomeCabinet=()=>null;table().interact.act();
  assert(!H.panelOpen);assert.match(prompts.join(" · "),/Spark Stack/);
  w.ctx.music.openHomeCabinet=api;table().interact.act();assert.equal(H.panelOpen,'homeCabinet');
  done();assert.equal(ended,1);assert(!H.panelOpen);
  console.log('PASS optional cabinet bridge spy, target, modal exclusion, missing chart, move and teardown');
}
for(const f of FURNITURE.filter(f=>f.builder==='collection')){
  const def=registry.getDef(f.part);assert(def&&f.price>0&&f.desc&&def.props.variant);
  if(f.also)assert(def.tags.includes(f.also));
}
console.log('PASS collection descriptions, alternate verbs, price and maker registration');
