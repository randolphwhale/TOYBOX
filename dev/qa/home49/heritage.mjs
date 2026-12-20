// Cover registration, visible controls, actor state and furnishing previews.
// Run --follower against a snapshot containing the optional Battle companion.
import assert from 'node:assert/strict';
import {flag} from '../lib.mjs';
import {course,pt,sim,kit,registry,THREE} from './world.mjs';
const {FURNITURE}=await import('../../../src/parts/kit_home.js');
const {measure}=await import('../../../src/kits/home/layout.js');
const {buildFurniture}=await import('../../../src/kits/home/models/furniture.js');
const find=(H,id)=>H.list('furniture').find(c=>c.f.id===id&&c.ent.alive&&!c.ent.inactive);
const get=(c,name)=>c.ent.object3D.getObjectByName('anim'+name);
const close=(a,b,e=.0001)=>assert(Math.abs(a-b)<=e,a+' differs from '+b);
const visible=(o,prefix)=>{
  const a=[];o.traverseVisible(m=>{if(m.name.startsWith(prefix))a.push(m.name);});return a;
};
const read=(o)=>{
  const a=[];
  o.traverse(m=>{
    if(!m.isMesh)return;
    const mat=m.userData.base||m.material;
    a.push([(m.geometry.index||m.geometry.attributes.position).count,
      ...[mat].flat().map(x=>x.color?.getHex())]);
  });
  return a;
};
const part=(id,x,z,props={},yaw=0,s=1,y=1)=>pt(id,'home_f_'+id,[x,y,z],props,yaw,s);

{
  const extras=FURNITURE.filter(f=>f.builder==='extra');
  assert(extras.length>=16);assert(FURNITURE.length>=656);
  let lamps=0,tops=0;
  const ray=new THREE.Raycaster();ray.ray.direction.set(0,-1,0);
  const issues=[];
  for(const f of FURNITURE){
    const def=registry.getDef(f.part);assert(def,f.id+' missing from registry');
    assert(def.props.variant&&def.props.solidity,f.id);
    if(f.verb==='music')assert(def.props.speaker&&def.props.song,f.id);
    const {top}=measure(f);
    if(!top&&f.verb!=='light')continue;
    const g=buildFurniture(kit,f),box=new THREE.Box3().setFromObject(g,true);
    if(f.verb==='light'){
      assert(def.props.lightOutput&&def.props.lightMode&&def.props.lit,f.id);
      assert(visible(g,'glow').length>0,f.id+' has no light source');
      lamps++;
    }
    if(!top)continue;
    tops++;
    const y=box.max.y;
    ray.ray.origin.set(0,top+1,0);
    const center=ray.intersectObject(g,true)[0]?.point.y;
    if(Math.abs(top-y)>.006||!(Math.abs(top-center)<.014))issues.push([f.id,top,+y.toFixed(4),center?.toFixed(4)]);
  }
  console.log('Checked',FURNITURE.length,'registered pieces including',extras.length,'franchise additions,',lamps,'lamps and',tops,'surfaces.');
  if(issues.length)console.log('Unexpected support planes',issues);
  assert.equal(issues.length,0);
}
{
  const ids=['stomp_traffic_light_lamp','gloom_jack_lamp','base_floor_lamp','base_wall_clock','neon_clock',
    'base_well','base_toaster','base_rocking_horse','bunk9_gravpad','ember_secretcase','neon_discofloor',
    'clover_music','stomp_monorail_shelf','volt_turntable_deck','volt_vending_buddy'];
  const level=course('Kinship',ids.map((id,i)=>part(id,i%5*3-6,(i/5|0)*3-4,{lightOutput:'F'})));
  const {w,H,tick,spot,done}=await sim(level);
  const actor=id=>find(H,id);
  for(const id of ids)assert(actor(id),id);
  const light=actor(ids[0]),signal=get(light,'Lights');
  const state=()=>signal.children.map(b=>b.visible?1:0).join('');
  assert.equal(state(),'100');
  light.tick(1.51);assert.equal(state(),'010');
  light.tick(1.51);assert.equal(state(),'001');
  light.tick(1.51);assert.equal(state(),'010');
  for(const id of ids.slice(0,3)){
    const c=actor(id),glows=()=>visible(c.ent.object3D,'glow').length;
    assert(glows()>0);c.interact.act();assert(!glows()&&!c.on);
    c.interact.act();assert(glows()&&c.on);assert(w.ctx.signals.get('F'));
  }
  console.log('PASS three lamp controls with output signal, visible emission and red, amber, green, amber sequence');
  const analog=actor('base_wall_clock'),digital=actor('neon_clock'),led=get(digital,'Digits').geometry;
  function time(h){if(w.ctx.clock?.active)w.ctx.clock.set(h);else H.home.hour=h;analog.tick(0);digital.tick(0);}
  time(3.25);
  close(get(analog,'Hour').rotation.z,-3.25/12*2*Math.PI);
  close(get(analog,'Minute').rotation.z,-Math.PI/2);
  assert.equal(led.drawRange.count,(6+5+2+5)*6);
  const version=led.index.version;
  time(3.26);assert.equal(led.index.version,version);
  time(11+11/60);assert.equal(led.drawRange.count,4*2*6);assert.equal(led.index.version,version+1);
  time(0);assert.equal(led.drawRange.count,4*6*6);
  console.log('PASS independent clock hands, 03:15 to 11:11 to 00:00 LED layout and no intra-minute index changes');
  for(const [id,key,axis,dt,delta] of [
    ['base_well','Bucket','y',.5,.29],['base_toaster','Toast','y',.5,.067],
    ['volt_vending_buddy','Snack','y',.5,.127],['bunk9_gravpad','Pad','y',.05,.025],
    ['ember_secretcase','Book','z',.25,.07]
  ]){
    const c=actor(id),o=get(c,key),start=o.position[axis];
    c.interact.act();c.tick(dt);
    assert(Math.abs(o.position[axis]-start)>delta,id);
    c.tick(5);close(o.position[axis],start);
  }
  const rocking=actor('base_rocking_horse'),r=get(rocking,'Rock');
  rocking.interact.act();rocking.tick(.25);assert(Math.abs(r.rotation.x)>.115);
  rocking.interact.act();rocking.tick(.1);close(r.rotation.x,0);
  const train=actor('stomp_monorail_shelf'),rail=get(train,'Rail'),x=rail.position.x;
  train.tick(.85);assert(Math.abs(rail.position.x-x)>.24);
  const dance=actor('neon_discofloor'),floor=get(dance,'Disco'),m=floor.children[0].material;
  dance.interact.act();dance.tick(.8);close(floor.rotation.y,0);assert.notEqual(floor.children[0].material,m);
  const box=actor('clover_music'),bird=get(box,'Tile');
  box.interact.act();box.tick(.4);assert(Math.abs(bird.rotation.y)>.35);
  box.interact.act();const rest=bird.rotation.y;box.tick(.7);close(bird.rotation.y,rest);
  console.log('PASS well, toaster, vending tray, gravpad, hidden book, rocking horse, train, light-up tiles and wind-up tune');
  const machine=actor('volt_vending_buddy'),count=()=>H.bag.count('good_toast');
  const n=count();assert(n>=2);machine.interact.act();assert.equal(count(),n);
  H.newDay('test');machine.interact.act();assert.equal(count(),n+1);
  const deck=actor('volt_turntable_deck'),record=get(deck,'Deck');
  const vars=w.ctx.rules.vars;
  vars.set('mixtapes',2);
  deck.interact.act();
  const [name,buttons,choose]=H.panels.lastArgs;
  assert.equal(name,deck.f.label);assert.deepEqual(buttons.map(b=>b[0]),['song','1','2']);
  const notes=[];w.ctx.music={note:p=>{notes.push(p);return ()=>{};}};
  choose('2');assert(deck.music&&deck.tape===2);deck.tick(.334);assert.equal(notes.at(-1),12);
  assert(Math.abs(record.rotation.y)>1);
  deck.interact.act();assert(!deck.music&&!deck.tape);choose('1');assert(!deck.music);
  deck.interact.act();vars.set('mixtapes',0);H.panels.lastArgs[2]('1');assert(!deck.music);
  deck.interact.act();assert(deck.music&&!deck.tape);
  done();
  console.log('PASS Volt receipt rollover, earned phrase menu, replay guard, loss of unlock, pitch output and platter rotation');
}
{
  const ids=['stomp_traffic_light_lamp','volt_capsule_bed','base_chest','clover_shelf'];
  const {w,H,D,done}=await sim(course('Four finishes',[
    pt('r','home_room',[0,1,0],{name:'Stage',w:12,d:9,layout:'empty',furniture:'owned'}),
    ...ids.map((id,i)=>part(id,i%2?-2:2,i<2?-2:1,{variant:2,paletteWash:'honey'},17.5,1.25,1.2))
  ]));
  const z=D.zones()[0];
  assert.equal(z.live.length,4);
  const chest=find(H,'base_chest'),lid=get(chest,'Lid'),start=lid.position.y;
  chest.interact.act();chest.tick(.5);assert(lid.position.y>start+.05);
  assert(D.open(z));
  for(const id of ids){
    const actor=z.live.find(item=>item.rec[0]===id),picture=read(actor.ent.object3D);
    assert(D.pickUp(actor.rec));D.frame(1/60);
    const root=w.ctx.root||w.ctx.scene;
    const ghost=root.children.find(o=>o.userData.ok!=null);
    assert(ghost,id+' preview missing');
    const model=ghost.children[0];
    assert.deepEqual(read(model),picture,id+' preview differs from object');
    close(model.scale.x,1.25);close(model.rotation.y,17.5*Math.PI/180);
    D.doUndo();D.frame(1/60);assert.equal(z.live.length,4);
  }
  D.close();done();
  console.log('PASS chest open, lift and cancel in room, model, palette wash, variant, free yaw and scale across four previews');
}
if(flag('follower')){
  for(const id of ['everyday_dog_pet','everyday_cat_pet']){
    const {H,w,tick,spot,done}=await sim(course('Pet suite '+id,[
      part(id,0,0,{},34,1.25),pt('pet','bt_starter',[10,1,4])
    ]));
    const b=w.ctx.kits.battle;
    const pet=b.givePet('heximp',6,{nickname:'Lamp'});
    spot([0,1,1.4],Math.PI);tick(20);
    const marker=()=>(w.ctx.scene||w.ctx.root).getObjectByName('battle-companion');
    assert.equal(marker()?.userData.walkUid,pet.uid);
    pet.hp=1;
    find(H,id).interact.act();tick(35);
    assert(pet.hp>1);assert.equal(marker()?.userData.resting,pet.uid);
    tick(340);assert.notEqual(marker()?.userData.resting,pet.uid);
    done();console.log('PASS',id,'heals and settles the selected walker, then releases');
  }
}
