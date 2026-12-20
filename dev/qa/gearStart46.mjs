// Starting equipment is world state, independent of a browser's HUD.
// Exercise settings, hero changes, a Game Journey restore and a fresh restart.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {getWeapon} from '../../src/systems/api.js';
import {ensureHeroes} from '../../src/systems/heroes.js';
import {restoreCarry,snapshotCarry} from '../../src/systems/hub.js';
const {registry}=await engine();await registry.ensureAll();
const gun='base_toy_blaster',other='gallery_pistol',jet='base_jetpack',sling='base_slingshot';
const part=(type,pos,props={},id=type)=>({type,pos,props,id,scale:type==='block'?[22,1,22]:[1,1,1],rot:0,yaw:0});
async function fresh(settings,ext={}){
 const w=await makeWorld({version:1,name:'Parcel armoury',ext,settings:{hero:'pip',...settings},parts:[part('start',[0,.1,0]),part('block',[0,-1,0])]});
 setInput(w,stubInput());return w;
}
const full=(eq,id=gun)=>eq.ammo(id)+eq.clip(id),tick=(w,n=1)=>{while(n-->0){w.update(1/60);w.input.clearEdges()}};
let passes=0,fails=0;
async function probe(name,settings,fn){
 const w=await fresh(settings),c=w.ctx;
 try{await fn(w,c,c.equipment);assert(!w._pErr&&!w.entities.some(e=>e._errd));
  console.log('PASS',name);passes++}
 catch(e){console.error('FAIL',name,e.message,e.stack?.split('\n').filter(s=>s.includes('gearStart46')).at(0));fails++}finally{w.dispose()}
}
await probe('native starts, prefixed IDs, selection, sprite-independent restart',
 {startGear:['gear_'+gun,other,jet]},(w,c,e)=>{
  assert.deepEqual(e.list,[gun,other]);assert.equal(e.active,gun);assert.equal(e.back,jet);
  assert.equal(full(e),96);e.useAmmo(gun);tick(w,6);assert.equal(full(e),95);assert.equal(c.player.loadout.activeRec?.id,gun);
  w.restart();tick(w,6);assert.equal(c.equipment.active,gun);assert.equal(full(c.equipment),96);assert.deepEqual(c.equipment.list,[gun,other]);
 });
await probe('first legal hand, one back, no free starting pickups',
 {startGear:['invalid',['bad'],gun,other,jet,'base_umbrella'],loadoutSlots:1},(w,c,e)=>{
  assert.deepEqual(e.list,[gun]);assert.equal(e.back,jet);assert(!w.entities.some(e=>e.spawned&&e.part.type.startsWith('gear_')));
 });
await probe('family rules also filter starts with a matching back item',
 {startGear:[gun,jet,'realm_short_sword'],families:['blades']},(w,c,e)=>{
  assert.deepEqual(e.list,['realm_short_sword']);assert.equal(e.back,jet);assert.equal(e.clip(gun),0);
 });
await probe('explicit equipment wins a one-slot clash with the hero kit',
 {hero:'clover',startGear:[gun],loadoutSlots:1},(w,c,e)=>{
  const hero=ensureHeroes(c);tick(w,2);assert.equal(hero.hero.id,'clover');assert.deepEqual(e.list,[gun]);
  hero.swap('pip');tick(w,2);assert.deepEqual(e.list,[gun]);assert(!w.entities.some(e=>e.spawned&&e.part.type.startsWith('gear_')));
 });
await probe('changing heroes keeps identical gear and spells supplied by the level',
 {hero:'clover',startGear:[sling],startSpells:['spring_leap']},(w,c,e)=>{
  const hero=ensureHeroes(c);tick(w,2);assert.deepEqual(e.list,[sling]);assert.equal(full(e,sling),getWeapon(sling).ammo);
  assert.equal(c.spells.deck[0].level,1);hero.swap('pip');assert(e.has(sling));assert.equal(c.spells.deck[0].id,'spring_leap');
 });
await probe('swapping heroes retracts only an actual temporary kit',
 {hero:'pip'},(w,c,e)=>{
  const hero=ensureHeroes(c);hero.swap('clover');assert(e.has(sling));assert.equal(c.spells.deck[0].id,'spring_leap');
  hero.swap('pip');assert(!e.has(sling));assert.equal(c.spells.deck.length,0);
  hero.swap('clover');e.remove(sling);e.give(sling);hero.swap('pip');assert(e.has(sling));
 });
await probe('link ammo is applied once before a repeated startup',
 {startGear:[gun]},(w,c,e)=>{
  const snap={gear:{list:[gun],active:0,ammo:{[gun]:7},clips:{[gun]:2}}};restoreCarry(c,snap);
  assert.equal(e.active,gun);assert.equal(e.clip(gun),2);assert.equal(e.ammo(gun),5);
  assert(e._startGiven);e.start();tick(w,5);assert.equal(full(e),7);assert.equal(snapshotCarry(c).gear.clips[gun],2);
 });
await probe('temporary hero cards return from the draw pile and hand',
 {hero:'pip',spellMode:'deck',startDeck:['realm_heal'],handSize:1},(w,c)=>{
  const hero=ensureHeroes(c),s=c.spells;
  assert.equal(s.deck.length,1);hero.swap('clover');assert.equal(s.library.length,2);assert.equal(s.drawPile[0].id,'spring_leap');
  hero.swap('pip');assert.deepEqual(s.library.map(d=>d.id),['realm_heal']);assert.equal(s.drawPile.length,0);
  hero.swap('clover');s.setOpening('spring_leap');s.newRun();assert.equal(s.deck[0].id,'spring_leap');
  hero.swap('pip');assert.equal(s.deck[0].id,'realm_heal');assert.equal(s.library.length,1);assert.equal(s.drawPile.length,0);assert(!s.opening);
 });
await probe('picking up a copy leaves a real spell when a gifted bar card expires',
 {hero:'clover'},(w,c)=>{
  const hero=ensureHeroes(c);assert(c.spells.add('spring_leap'));assert.equal(c.spells.deck[0].level,2);
  hero.swap('pip');assert.equal(c.spells.deck[0].level,1);assert.equal(c.spells.deck[0].id,'spring_leap');
 });
await probe('hero rank is loaned, permanent levels survive repeated restores and swaps',{hero:'clover'},(w,c)=>{
  const hero=ensureHeroes(c),card=()=>c.spells.deck[0],id='spring_leap';
  assert(c.spells.add(id));assert.equal(card().level,2);
  const snap=snapshotCarry(c);assert.equal(snap.deck.cards[0].level,1);
  restoreCarry(c,snap);restoreCarry(c,snap);assert.equal(card().level,2);
  assert(c.spells.add(id));assert.equal(card().level,3);
  assert.equal(snapshotCarry(c).deck.cards[0].level,2);hero.swap('pip');
  assert.equal(card().level,2);assert.equal(card().id,id);
  assert(c.spells.add(id));assert.equal(card().level,3);
  hero.swap('clover');hero.swap('pip');assert.equal(card().level,3);
 });
await probe('an item loan and a hero gift do not rank each other up',{hero:'pip'},(w,c)=>{
  const hero=ensureHeroes(c),id='spring_leap',s=c.spells;
  const done=s.loan(id,{select:true});hero.swap('clover');
  assert.equal(s.current.level,1);assert.equal(s.current.loan,2);
  assert.equal(s.snapshot().cards.length,0);
  s.add(id);done();assert.equal(s.current.level,2);assert.equal(s.snapshot().cards[0].level,1);
  hero.swap('pip');assert.equal(s.current.level,1);assert(!s.current.loan);
 });
console.log(passes,'passed,',fails,'failed');if(fails)process.exitCode=1;

