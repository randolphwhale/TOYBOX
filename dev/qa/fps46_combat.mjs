// Full game-world projectiles and input. The instrumented training dummies
// retain their engine bodies. They receive actual projectile and splash hits
// but don't attack, die or walk away during a calibration run.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {engine,makeWorld,stubInput,setInput,seedRandom,opt} from './lib.mjs';
import {allWeapons,getProjectile} from '../../src/systems/api.js';

seedRandom(4604);const {registry,THREE}=await engine();await registry.ensureAll();
const csv=opt('csv',''),only=opt('only','');
const weapons=allWeapons().filter(r=>r.kind==='ranged');
const gallery=weapons.filter(r=>r.id.startsWith('gallery_'));
assert.equal(gallery.length,13);
const meters=[],failed=[];let n=0;
const near=(a,b,eps=.00001)=>assert(Math.abs(a-b)<=eps,String(a)+' expected '+String(b));
const V=THREE.Vector3;
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,yaw:0,rot:0,props});
const block=(z,d=.16,x=0,y=3)=>part('block',[x,0,z],[5,y,d]);
async function test(label,id,fn,{props={},extra=[],balance={},first=true,hearts=false}={}){
 if(only&&!label.includes(only))return;
 const w=await makeWorld({name:'Proof lane',version:1,settings:{sky:'day'},ext:{view:{preset:first?'first':'free',injury:!hearts,recovery:3},balance},
  parts:[part('start',[0,.1,0]),part('block',[0,-2,0],[60,2,60]),part('gear_'+id,[0,.1,0],[1,1,1],props),...extra]});
 const c=w.ctx,i=stubInput(),eq=c.equipment,p=w.player,lo=p.loadout,f=c.firstPerson;
 const tick=(k=1)=>{while(k-->0){w.update(1/60);i.clearEdges()}};
 const press=(action,k=1)=>{
  const b=i[action]??={};b.pressed=b.held=true;tick(k);
  b.held=false;b.released=true;tick();
 };
 const shoot=(k=1)=>press('attack',k);
 const enemy=(x,z,y=0,height=2,radius=.43)=>{
  const e=c.spawn('enemy_walker',{pos:[x,y,z]});
  e.update=()=>{};e.onPlayerContact=()=>{};e.noContact=true;e.noSeparate=true;
  e.body.radius=radius;e.body.height=height;e.tape=[];
  e.onHit=h=>{e.tape.push({...h});return true};
  return e;
 };
 setInput(w,i);n++;
 try{
  tick(18);
  assert.equal(eq.active,id);assert.equal(f.active,first);assert(p.grounded);
  f.pitch=f.yaw=0;tick(2);
  const shots=[],fire=c.combat.fire;
  c.combat.fire=function(no,o){
   const e=fire.call(this,no,o);
   if(o.owner===p&&e)shots.push({e,from:o.from?.clone(),dir:o.dir.clone().normalize(),at:c.time});
   return e;
  };
  const rec=eq.activeRec;
  const clip=()=>eq.clip(id),stock=()=>eq.ammo(id),ammo=()=>clip()+stock();
  await fn({w,c,i,p,lo,eq,f,id,rec,clip,stock,ammo,shots,tick,press,shoot,enemy});
  assert(!w._pErr&&!w.entities.some(e=>e._errd),'game update failure');
  console.log('PASS',label);
 }catch(e){failed.push(label);console.log('FAIL',label,e.stack.slice(0,380))}
 finally{w.dispose()}
}
for(const g of gallery){
 await test('gallery trigger '+g.id,g.id,({id,rec,ammo,clip,shoot,tick,shots,enemy,f})=>{
  const t=enemy(0,5,0,2.1,.55),a=ammo(),k=clip();
  shoot();assert(f.gun.userData.flash.visible);
  near(shots[0].e.vis.position.y,shots[0].e.rec.radius);
  tick(30);assert(!f.gun.userData.flash.visible);
  assert.equal(shots.length,rec.pellets);assert.equal(ammo(),a-1);assert.equal(clip(),k-1);
  const pr=getProjectile(rec.projectile),contact=t.tape.find(x=>x.kind==='shot');
  assert(contact,'missed the dummy');
  near(contact.damage,pr.hit.damage);
  meters.push([id,rec.clip,rec.ammo,rec.fireRate,rec.reload,pr.speed,pr.hit.damage,rec.pellets,t.tape.length,contact.damage]);
 });
}
for(const [id,count] of [['musket',4],['scope',2],['rail',13]]){
 await test('pierce '+id,'gallery_'+id,({shoot,tick,enemy})=>{
  const line=Array.from({length:count+1},(_,k)=>enemy(0,4+2.2*k));
  shoot();tick(65);assert.deepEqual(line.map(t=>t.tape.length),[...Array(count).fill(1),0]);
 });
}
// The revolver has a single base bank and two more from its stock Ricochet trait.
for(const [id,want] of [['six',3],['prism',4]]){
 await test('bank '+id,'gallery_'+id,({shoot,tick,shots})=>{
  shoot();const e=shots[0].e;
  let last=1,n=0;for(let k=0;k<125&&e.alive;k++){
   tick();const sign=Math.sign(e.body.vel.z);if(sign&&sign!==last){n++;last=sign}
  }
  assert.equal(n,want);
 },{extra:[block(3),block(-3)]});
}
await test('Flintlock push','gallery_flint',({shoot,tick,enemy})=>{
 const t=enemy(0,6);shoot();tick(16);assert(t.body.vel.z>12);
});
await test('Comet splash and self protection','gallery_comet',({p,shoot,tick,enemy})=>{
 const t=enemy(0,5),side=enemy(1.8,5);shoot();tick(30);
 assert(t.tape.some(h=>h.kind==='shot'));assert(side.tape.some(h=>h.kind==='explosion'));
 assert(!p.dead);
});
await test('Wisp turns into a target outside the direct lane','gallery_wisp',({shoot,tick,shots,enemy})=>{
 const t=enemy(1.95,12);shoot();tick(19);assert(shots[0].e.body.vel.x>1.4);tick(80);assert(t.tape.length>0);
});
for(const id of ['blunder','pump']){
 await test('range limit '+id,'gallery_'+id,({shoot,tick,enemy,rec,shots})=>{
  const t=enemy(0,24);shoot();tick(70);assert.equal(t.tape.length,0);assert(!shots.some(s=>s.e.alive));
  assert.equal(shots.length,rec.pellets);
 });
}
for(const rec of weapons.filter(r=>r.clip)){
 await test('manual and idle reload '+rec.id,rec.id,({ammo,clip,rec,press,shoot,tick,lo,eq,id})=>{
  const a=ammo(),k=clip();
  press('reload');assert(lo.reloadT<=0,'full clip');shoot();
  assert.equal(clip(),k-1);press('reload');assert(lo.reloadT>0,'did not start');
  tick(Math.ceil(rec.reload*60)+2);assert.equal(clip(),k);
  assert.equal(ammo(),a-1);
  assert(eq.useAmmo(id));tick(60);assert.equal(clip(),k-1);tick(Math.ceil(rec.reload*60)+60);
  assert.equal(clip(),k,'idle');assert.equal(ammo(),a-2);
 });
}
await test('paid overcharge drains only the remaining four rounds','gallery_pump',({shoot,clip,stock,tick,shots,lo})=>{
 const a=stock();shoot(58);assert.equal(clip(),0);assert.equal(stock(),a);
 assert.equal(shots.length,7);assert(shots.at(-1).e.damageMul>3);assert(lo.reloadT>0);
 tick(145);assert.equal(clip(),5);assert.equal(stock(),a-5);
});
await test('perfect reload raises the full paid volley','gallery_pump',({shoot,press,tick,lo,shots})=>{
 shoot();press('reload');tick(60);press('reload');assert.equal(lo._fam.perfectClip,5);
 shoot();tick(1);assert.equal(lo._fam.perfectClip,4);assert.equal(shots.length,12);
 for(const {e} of shots.slice(-6))near(e.damageMul,1.25);
});
await test('rollback on swap clears perfect and reload state','gallery_pump',({shoot,press,tick,lo,eq})=>{
 shoot();press('reload');tick(60);press('reload');assert.equal(lo._fam.perfectClip,5);
 eq.give('gallery_prism');tick(3);assert.equal(lo._fam.perfectClip,0);assert(lo.reloadT<=0);
 shoot();press('reload');tick(3);assert(lo.reloadT>0);
 eq.cycle(1);tick(2);assert(lo.reloadT<=0);
});
await test('jump fire follows the reticle','gallery_pistol',({i,tick,shots,f,clip,p,shoot})=>{
 i.jump.pressed=i.jump.held=true;tick(5);i.jump.held=false;f.pitch=-.2;tick();
 assert(!p.grounded);shoot();assert.equal(clip(),11);assert(shots[0].dir.y>.16);
});
for(const [aim,rounds] of [[false,3],[true,3],[false,0]]){
 await test('downward air shot, aim '+aim+' rounds '+rounds,'gallery_pistol',({i,tick,shots,f,eq,id,clip,p,shoot})=>{
  eq.restore(id,{rounds:{clip:rounds,total:rounds}});tick(3);
  i.jump.pressed=i.jump.held=true;tick(22);i.jump.held=false;f.pitch=1.04;
  i.aim.pressed=i.aim.held=aim;tick(2);assert(!p.grounded);
  const y=p.vel.y;shoot();
  assert.equal(shots.length,rounds?1:0);assert.equal(clip(),Math.max(0,rounds-1));
  if(rounds&&!aim)assert(p.vel.y>y+2,'hop');
  else assert(p.vel.y<y+.5,'unpaid or scoped hop');
 });
}
for(const id of ['realm_frost_staff','tide_blunderbuss','stomp_megaphone','gallery_pump']){
 for(const spread of [0,3]){
  await test('fan '+id+' at '+spread,id,({shoot,shots,rec,f,tick})=>{
   f.pitch=-1.25;tick(2);shoot();assert(shots.length>=3);
   const line=f.w.camera.camera.getWorldDirection(new V());
   const angles=shots.map(s=>s.dir.angleTo(line));
   if(spread===0)assert(Math.max(...angles)<.0001);
   else assert(Math.max(...angles)>.32&&Math.max(...angles)<Math.PI*.5);
   assert(rec.spread<=150.001);
  },{balance:{spread:3},props:{tuneShots:true,shotSpread:spread}});
 }
}
for(const first of [true,false])for(const id of ['gallery_pistol','champ_javelin_thrower','realm_ember_staff','tide_trident','volt_rail_lance']){
 await test('damage scale '+id+' first '+first,id,({shoot,tick,enemy,shots})=>{
  const t=enemy(0,4,0,3,.6);shoot(id==='champ_javelin_thrower'?63:1);tick(26);
  assert.equal(shots.length,1);assert(t.tape.length,'miss');
  near(t.tape[0].damage,shots[0].e.rec.hit.damage*3);
 },{first,balance:{shot:1.5},props:{tuneShots:true,shotDamage:2}});
}
for(const id of ['gallery_pistol','gallery_scope','gallery_rail','gallery_flint','gallery_prism']){
 await test('wall stop '+id,id,({enemy,shoot,tick})=>{
  const t=enemy(0,2.52);shoot();tick(38);assert.equal(t.tape.length,0);
 },{extra:[block(2,.055)]});
}
const supply=(props={})=>part('watch_supplies',[0,.1,0],[1,1,1],{clips:2,heal:true,output:'Pantry',reset:1,...props});
for(const id of ['gallery_carbine','tide_blunderbuss','volt_rail_lance','gallery_pump']){
 await test('cache cap and reset '+id,id,({c,w,eq,rec,tick,ammo,id})=>{
  const cache=w.entities.find(e=>e.part.type==='watch_supplies');
  const signal=[];c.signals.on('Pantry',s=>signal.push(s));
  tick(3);assert.deepEqual(signal,[]);assert(cache.ready);assert.equal(ammo(),rec.ammo);assert(!c.signals.get('Pantry'));
  const loss=rec.clip?1:Math.min(rec.ammo,8);eq.addAmmo(id,-loss);tick(1);
  const size=rec.clip||Math.ceil(rec.ammo/5);
  assert.equal(ammo(),rec.ammo-loss+Math.min(loss,size*2));
  assert(!cache.ready);assert.deepEqual(signal,[true,false]);
  eq.addAmmo(id,rec.ammo-ammo());tick(70);assert(cache.ready);
  c.game.damage(1);assert(c.game.wound>0);tick(2);assert.equal(c.game.wound,0);assert(!cache.ready);
 },{extra:[supply()],props:{tuneShots:true,shotClip:.5,shotCapacity:.6}});
}
for(const type of ['watch_nest','watch_rack','watch_beacon']){
 for(const [damage,hearts] of [[3,true],[5,false],[1,true]]){
  await test('lookout '+type+' power '+damage,'gallery_pistol',({p,c,tick})=>{
   const tape=[],signal=[],hurt=p.hurt;
   p.hurt=function(amount,...args){tape.push(amount);return hurt.call(this,amount,...args)};
   c.signals.on('Alarm',s=>signal.push(s));
   c.game.hearts=c.game.maxHearts=8;
   tick(110);
   assert.deepEqual(signal,[true,false]);
   if(type==='watch_beacon'){
    assert.deepEqual(tape,[]);assert.equal(c.game.hearts,8);
   }else{
    assert.deepEqual(tape,[damage]);
    assert.equal(c.game.hearts,hearts?8-damage:1);
    assert.equal(c.game.wound>0,!hearts);
   }
  },{extra:[part(type,[0,0,6],[1,1,1],{focus:.75,rest:3,range:24,damage,velocity:2,output:'Alarm'})],hearts});
 }
}
await test('lookout chained target, timeout and sleep','gallery_pistol',({c,w,shoot,tick})=>{
 const nest=w.entities.find(e=>e.part.type==='watch_nest');
 const signal=[];c.signals.on('Wicket',s=>signal.push(s));
 shoot();tick(68);shoot();tick(16);assert.deepEqual(signal,[]);
 assert(nest.ray.visible);
 shoot();tick(16);assert.deepEqual(signal,[true,false]);
 assert(!nest.ray.visible&&nest.sleep>1);
 tick(159);assert(nest.ray.visible);
},{extra:[part('watch_relay',[0,0,8],[1,1,1],{output:'Wicket',hits:2,window:1,reset:2}),
 part('watch_nest',[4,0,10],[1,1,1],{disable:'Wicket',linger:2.5,focus:4})]});
console.log('combat',n-failed.length,'passed of',n);
if(csv)writeFileSync(csv,'id,clip,total,rate,reload,speed,damage,pellets,dummyHits,firstDirectDamage\n'+meters.map(r=>r.join(',')).join('\n')+'\n');
if(failed.length)process.exitCode=1;
