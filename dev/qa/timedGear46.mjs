// Real equipment and carry services with explicit owner changes and timer
// expiry. The grant owner controls time, so these probes invoke release().
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {allWeapons} from '../../src/systems/api.js';
import {snapshotCarry,restoreCarry} from '../../src/systems/hub.js';
import {prepareJourney} from '../../src/game/Journey.js';
import {ensureHeroes} from '../../src/systems/heroes.js';
const {registry}=await engine();await registry.ensureAll();
const gun='base_toy_blaster',other='gallery_pistol',light='base_slingshot';
const jet='base_jetpack',back='base_umbrella',scope='gallery_scope';
const part=(type,pos,props={})=>({type,id:type,pos,props,scale:type==='block'?[20,1,20]:[1,1,1],rot:0,yaw:0});
const fresh=async settings=>{
 const w=await makeWorld({name:'Time loans',version:1,settings:{hero:'pip',...settings},
   parts:[part('start',[0,.1,0]),part('block',[0,-1,0])]});
 setInput(w,stubInput());return w;
};
const json=v=>JSON.parse(JSON.stringify(v));
const carry=c=>json(snapshotCarry(c)).gear;
const drops=(w,id)=>w.entities.filter(e=>e.part.type==='gear_'+id&&e.spawned&&!e.collected&&e.alive!==false);
const tick=(w,n)=>{while(n-->0){w.update(1/60);w.input.clearEdges()}};
let n=0,fail=0;
async function test(name,fn,settings={}){
 const w=await fresh(settings),c=w.ctx,e=c.equipment;n++;
 try{
  await fn(e,c,w);tick(w,3);assert(!w._pErr&&!w.player._loErr&&!w.entities.some(e=>e._errd));
  console.log('PASS',name);
 }catch(err){fail++;console.error('FAIL',name,err.message.slice(0,145),err.stack.split('\n').find(s=>s.includes('timedGear46')));}
 finally{w.dispose();}
}
const borrow=(eq,id=gun)=>{
 assert(eq.canLoan(id),id);
 const close=eq.loan(id);assert.equal(typeof close,'function',id);
 assert(eq.has(id)&&eq.isLoan(id));assert(!eq.canLoan(id));assert.equal(eq.loan(id),null);
 return close;
};
const refuse=(eq,id)=>{
 const v=eq.version,before=eq.snapshot();assert(!eq.canLoan(id));assert.equal(eq.loan(id),null);
 assert.equal(eq.version,v);assert.deepEqual(eq.snapshot(),before);
};
await test('every registered hand and back item expires without salvage',(e,c,w)=>{
 const empty=carry(c);
 for(const {id} of allWeapons()){
  const release=borrow(e,id);assert.deepEqual(carry(c),empty,id);
  assert.equal(release(),true);assert.equal(release(),false);
  assert(!e.has(id)&&!e.isLoan(id),id);assert.equal(drops(w,id).length,0);
 }
 console.log('equipment records',allWeapons().length);
});
await test('already owned, locked, invalid and full slots stay untouched',(e,c,w)=>{
 e.give(gun);e.useAmmo(gun);e.give(jet);
 refuse(e,gun);refuse(e,other);refuse(e,back);refuse(e,'not_registered');
 e.lock(gun);refuse(e,gun);e.remove(gun);refuse(e,gun);
 e.give(other);e.lock(gun,false);
 assert.equal(drops(w,gun).length,0);assert.equal(drops(w,jet).length,0);
},{loadoutSlots:1});
await test('excluded family and lock on another hand',(e)=>{
 refuse(e,gun);const id='realm_short_sword';assert(e.give(id));e.lock(id);
 refuse(e,'base_wooden_sword');
},{families:['blades']});
await test('reselect, nested timeouts and portable selection',(e,c)=>{
 e.give(other);e.give(light);e.select(0);const prior=carry(c);
 const a=borrow(e),b=borrow(e,scope),j=borrow(e,jet);
 assert.deepEqual(carry(c),prior);e.select(e.list.indexOf(gun));e.select(e.list.indexOf(scope));
 a();assert.equal(e.active,scope);assert.deepEqual(carry(c),prior);
 b();assert.equal(e.active,other);j();assert.deepEqual(carry(c),prior);
});
await test('switching back to earned gear before expiry preserves that choice',(e)=>{
 e.give(other);e.give(light);const close=borrow(e);
 e.select(0);close();assert.equal(e.active,other);
});
await test('drop ends this grant and cannot outlive the next receipt',(e,c,w)=>{
 const old=borrow(e);assert.equal(e.dropActive(),gun);
 assert(!e.has(gun));assert(!drops(w,gun).length);
 const next=borrow(e);assert.equal(old(),false);assert(e.isLoan(gun));
 assert(next());assert(!e.has(gun));
});
await test('an earned pickup replaces timed supply and keeps its tuning',(e,c,w)=>{
 const close=borrow(e);e.useAmmo(gun);e.useAmmo(gun);
 const stand=c.spawn('gear_'+gun,{pos:[1,.1,0],props:{tuneShots:true,shotClip:.5}});
 stand.collect(c);const stock=e.rounds(gun);assert.deepEqual(stock,{total:96,clip:6});
 assert(!e.isLoan(gun));assert.equal(close(),false);
 assert.equal(e.dropActive(),gun);const list=drops(w,gun);
 assert.equal(list.length,1);list[0].noPickT=0;list[0].collect(c);
 assert.deepEqual(e.rounds(gun),stock);assert(!e.isLoan(gun));
});
await test('a real partial drop replaces a timed copy without extra ammo',(e,c,w)=>{
 e.give(gun);e.useAmmo(gun);e.useAmmo(gun);const exact=e.rounds(gun);e.dropActive();
 const close=borrow(e),[item]=drops(w,gun);item.noPickT=0;item.collect(c);close();
 assert.deepEqual(e.rounds(gun),exact);assert.deepEqual(carry(c).list,[gun]);
});
await test('a locked expiration waits for unlock without becoming portable',(e,c)=>{
 const close=borrow(e);e.lock(gun);close();assert(e.has(gun));assert(!carry(c).list.length);
 e.lock(gun,false);assert(!e.has(gun));
 const later=borrow(e);e.lock(gun);later();e.give(gun);e.lock(gun,false);assert(e.has(gun)&&!e.isLoan(gun));
});
await test('no theft or stow of timed supplies and no loan of a pending item',(e,c)=>{
 const owner={},close=borrow(e);assert(!e.recovery.takeBy(owner));close();
 e.give(gun);e.useAmmo(gun);const exact=e.rounds(gun);
 assert(e.recovery.takeBy(owner));refuse(e,gun);
 assert.equal(e.recovery.release(owner),'hand');assert.deepEqual(e.rounds(gun),exact);
 e.remove(gun);e.recovery.store(gun,{rounds:exact});refuse(e,gun);
 assert.deepEqual(carry(c).stowed,[{id:gun,rounds:exact}]);
});
await test('restoring a real link claims a timed receipt once',(e,c)=>{
 const close=borrow(e);e.useAmmo(gun);
 const saved={gear:{list:[gun],active:0,clips:{[gun]:0},ammo:{[gun]:4}}};
 restoreCarry(c,saved);restoreCarry(c,saved);close();
 assert.deepEqual(e.rounds(gun),{clip:0,total:4});assert(!e.isLoan(gun));
});
await test('a full hero slot yields to permanent travel equipment',(e,c,w)=>{
 const hero=ensureHeroes(c);hero.swap('clover');assert(e.isLoan(light));
 const release=borrow(e,jet);restoreCarry(c,{gear:{list:[gun],back,active:0,ammo:{[gun]:2}}});
 assert.deepEqual(e.list,[gun]);assert.equal(e.back,back);assert.equal(e.clip(gun),2);
 hero.swap('pip');release();assert.deepEqual(e.list,[gun]);assert.equal(e.back,back);
 assert(!drops(w,jet).length&&!drops(w,light).length);
},{loadoutSlots:1});
await test('a pending recovery can take a nonactive temporary slot',(e,c,w)=>{
 e.give(gun);e.useAmmo(gun);const exact=e.rounds(gun),owner={};assert(e.recovery.takeBy(owner));
 const close=borrow(e,other);e.give(scope);assert.equal(e.active,scope);
 assert.equal(e.recovery.release(owner),'hand');assert.deepEqual(e.rounds(gun),exact);
 assert(!e.has(other));assert(e.has(scope));assert(!drops(w,other).length);close();
},{loadoutSlots:2});
await test('hero and timed grant share a weapon without a refill',(e,c)=>{
 const close=borrow(e,light);e.useAmmo(light);const prior=e.rounds(light);
 const hero=ensureHeroes(c);hero.swap('clover');close();
 assert(e.isLoan(light));assert.deepEqual(e.rounds(light),prior);
 hero.set('clover');hero.swap('clover');assert.deepEqual(e.rounds(light),prior);
 hero.swap('pip');assert(!e.has(light));assert(!carry(c).list.length);
});
await test('hero replacement with a true stand survives later swaps',(e,c)=>{
 const hero=ensureHeroes(c);hero.swap('clover');refuse(e,light);
 e.give(light);assert(!e.isLoan(light));
 hero.swap('pip');hero.swap('clover');hero.swap('pip');assert(e.has(light));
});
await test('equip listener sees no loan in carry and may immediately replace it',(e,c)=>{
 let seen=0;const off=c.events.on('equip',v=>{
  if(v.id===gun&&e.isLoan(gun)){seen++;assert(!carry(c).list.length);e.give(gun);}
 });
 const release=e.loan(gun);off?.();assert.equal(seen,1);release();
 assert(e.has(gun)&&!e.isLoan(gun));assert.deepEqual(e.rounds(gun),{clip:12,total:96});
});
await test('Journey writes only permanent loadout, including selection',async(e,c)=>{
 const source={_journey:{level:'a',policy:{gear:'game'}},data:{}};
 prepareJourney(c,source);e.give(gun);e.give(scope);e.select(0);e.useAmmo(gun);const before=carry(c);
 borrow(e,jet);borrow(e,other);c.journey.capture();
 const next=await fresh({});
 try{
  prepareJourney(next.ctx,{_journey:{level:'b',policy:{gear:'game'}},data:json(source.data)});
  next.ctx.journey.restore();assert.deepEqual(carry(next.ctx),before);
 }finally{next.dispose();}
});
await test('a reset and restart reject stale timer releases',(e,c,w)=>{
 const old=borrow(e);e.reset();e.give(gun);assert.equal(old(),false);assert(e.has(gun));
 const close=borrow(e,other);w.restart();tick(w,4);c.equipment.give(other);assert.equal(close(),false);
 assert(c.equipment.has(other));assert(!c.equipment.isLoan(other));
});
console.log(n-fail,'passed of',n);if(fail)process.exitCode=1;
