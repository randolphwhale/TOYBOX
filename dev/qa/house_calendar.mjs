// Standalone play and save checks for new houses, furniture and village stock.
import { makeWorld, engine } from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();
const {FURNITURE}=await import('../../src/parts/kit_home.js');
const part=(id,type,pos,props={},yaw=0)=>({id,type,pos,props,yaw,rot:0,scale:[1,1,1]});
const level={version:1,name:'Independent houses',settings:{calendar:{source:'story',date:'2026-03-31',start:11}},parts:[
  part('s','start',[0,1,5]),part('ground','ground_slab',[0,0,0],{},0),
  part('bakery','home_house_bakery',[0,1,0],{name:'Bakery',wall_left:'wall_mint'}),
  part('clone','home_house_bakery',[15,1,0],{name:'Bakery',style:'coast',layout:'empty'},90),
  part('shop','home_shop',[0,1,-8],{preset:'seasonal',open:22,close:5}),
  part('piano','home_f_luxury_piano',[-8,1,-6],{song:'Lullaby'}),
  part('bed','home_f_everyday_cat_pet',[-7,1,0]),part('gift','bt_starter',[8,1,7]),
]};
level.parts[1].scale=[8,1,8];
const tick=(w,n=5)=>{for(let j=0;j<n;j++)w.update(1/60)};
assert.equal(FURNITURE.filter(f=>f.builder==='collection').length,240);
assert.equal(new Set(FURNITURE.filter(f=>f.builder==='collection').map(f=>f.label)).size,240);
for(const type of ['home_build_door','home_house_bakery','home_house_cap']){
  const cols=registry.getDef(type).colliders({type,props:{}});
  const z=type.includes('house')?2.9:0;
  assert.ok(!cols.some(c=>Math.abs(c.offset[0])<c.half[0]+.45 && Math.abs(c.offset[2]-z)<c.half[1] && c.offset[1]<2.1 && c.offset[1]+c.h>.21),type);
}
let w=await makeWorld(level);
tick(w);
const H=w.ctx.kits.home, B=w.ctx.kits.battle, calendar=w.ctx.clock.calendar;
const [a,b]=H.decor.zones();
assert.equal(a.live.length,9);
assert.equal(b.live.length,0);
assert.notEqual(a.data(),b.data());
assert.ok(a.ent.object3D.getObjectByName('house:roof').visible);
w.player.pos.set(0,1.2,0);tick(w);
assert.equal(a.ent.object3D.getObjectByName('house:roof').visible,false);
w.player.pos.set(0,1,5);tick(w);
assert.ok(a.ent.object3D.getObjectByName('house:roof').visible);
const {attachWorld}=await import('../../src/audio/director.js');
w.ctx.level.ext={songs:{s1:{name:'Lullaby',tracks:[{voice:'bell',steps:[0,4,2,1]}]}}};
const music=attachWorld(w.ctx);
const piano=H.list('furniture').find(c=>c.f.id==='luxury_piano');
piano.interact.act();assert.equal(w.ctx.music.source().override,'song:s1');
piano.interact.act();assert.ok(!w.ctx.music.source().override);
music.dispose();
const shop=H.first('shop');
assert.ok(!shop.open());
w.ctx.clock.set(23);assert.ok(shop.open());
for(const season of ['spring','summer','autumn','winter']){
  calendar.setSeason(season);const stock=shop.stock();
  assert.equal(stock.length,10);assert.ok(stock.every(it=>it.f.set===season));
}
const day=H.day;
H.sleep();tick(w);assert.equal(H.day,day+1);
calendar.advance(-24);tick(w);calendar.advance(24);tick(w);assert.equal(H.day,day+1);
const lead=B.givePet('Tumblet',5);
lead.hp=0;H.list('furniture').find(c=>c.f.verb==='petcare').interact.act();
assert.ok(lead.hp>0);
a.data().wall='wall_lemon';H.commit();w.dispose();
w=await makeWorld({...level,parts:level.parts.slice().reverse()});tick(w);
const saved=w.ctx.kits.home.decor.zones().find(z=>z.ent.part.id==='bakery');
assert.equal(saved.data().wall,'wall_lemon');
assert.equal(saved.live.length,9);w.dispose();
console.log('PASS walk-in houses, independent layouts, save reload, seasonal stock, overnight trading, sleep, pet-care, score override and clock rollback');
