// Simulated keyboard, mouse and standard pad devices, normal Input polling
// and World updates. Browser tests complement this with DOM events.
import assert from 'node:assert/strict';
import {engine,makeWorld,seedRandom} from './lib.mjs';
import {glyph,setFamily} from '../../src/input/glyphs.js';
import {SNAP_BITS} from '../../src/play/Input.js';
seedRandom(46);
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1])=>({type,id:type,pos,scale,props:{},rot:0,yaw:0});
let n=0,failures=0;
async function test(label,check,profile='keys',first=true){
 n++;
 const id='gallery_carbine';
 const w=await makeWorld({name:'Keys in the gallery',version:1,settings:{sky:'day'},
  ext:{view:{preset:first?'first':'free'}},parts:[
   part('start',[0,.1,0]),part('block',[0,-2,0],[20,2,20]),
   part('gear_'+id,[0,.1,0])]});
 const i=w.input,eq=w.ctx.equipment,lo=w.player.loadout,f=w.ctx.firstPerson;
 try{
  i.bindings.reset(profile);setFamily('km');i.family='km';i.testPointerLock=true;
  const key=(k,down=true)=>i.simulateKey(k,down);
  const tap=k=>{key(k);key(k,false)};
  const tick=(frames=1)=>{while(frames-->0)w.update(1/60)};
  const mouse=(k=0)=>{i.simulateMouse(k,true);i.simulateMouse(k,false)};
  const shots=()=>w.entities.filter(e=>e.isProjectile&&e.owner===w.player);
  tick(14);
  assert.equal(eq.active,id);assert.equal(f.active,first);
  await check({w,eq,i,lo,f,id,key,tap,tick,mouse,shots});
  console.log('PASS',label);
 }catch(e){failures++;console.log('FAIL',label,e.stack.slice(0,340))}
 finally{i.bindings.reset('auto');setFamily('km');w.dispose()}
}
for(const [profile,attack,aim,reload,right] of [
 ['keys','Slash','Period','Backslash','ArrowRight'],
 ['keysIJKL','KeyH','Semicolon','Backslash','KeyL']]){
 await test(profile+' aim, movement and reload glyph',({key,tap,tick,i,lo,f,id,eq,shots})=>{
  const initial=f.yaw;
  key(right);tick(10);key(right,false);
  assert(Math.abs(f.yaw-initial)>.08);
  tap(aim);tick(3);assert(lo.aiming);
  tap(attack);tick();assert.equal(eq.clip(id),19);assert.equal(shots().length,1);
  tap(aim);tick();assert(!lo.aiming);assert(lo.reloadT<=0,'Aim release leaked into reload');
  tap(reload);tick(13);assert(lo.reloadT>0);
  assert.equal(glyph('reload'),'\\');
  assert(i.bindings.assign('reload','KeyB',{slot:'b'}).ok);
  assert.equal(glyph('reload'),'B');
 },profile);
}
await test('mouse tap, hold cadence, manual reload, perfect and jam',({i,tick,mouse,tap,eq,lo,id})=>{
 mouse();tick(11);assert.equal(eq.clip(id),19);
 i.simulateMouse(0,true);tick(23);i.simulateMouse(0,false);tick();
 assert.equal(eq.clip(id),16);
 assert(i.bindings.assign('reload','KeyY',{slot:'a'}).ok);
 tap('Backquote');tick();assert(lo.reloadT<=0);
 tap('KeyY');tick(48);assert(lo.reloadT>0);
 tap('KeyY');tick();assert.equal(lo._fam.perfectClip,20);assert.equal(eq.clip(id),20);
 mouse();tick(6);assert.equal(lo._fam.perfectClip,19);
 tap('KeyY');tick(6);tap('KeyY');tick(1);assert(lo._fam.jam>.5);
 const now=lo.reloadT;tap('KeyY');tick();assert(lo.reloadT<now,'second jam stacked');
},'kbm');
await test('blaster tap of Aim reloads while held sights remain usable',({eq,id,lo,i,tick,mouse})=>{
 mouse();tick(10);i.simulateMouse(2,true);tick(18);i.simulateMouse(2,false);tick();
 assert(lo.reloadT<=0);mouse(2);tick(4);assert(lo.reloadT>0);
 tick(110);assert.equal(eq.clip(id),20);
},'kbm');
await test('reload recording leaves pre-46 bits stable',({i,tap,id,lo,eq,tick})=>{
 assert.equal(SNAP_BITS.indexOf('reload'),15);assert.equal(SNAP_BITS.indexOf('flipView'),14);
 eq.useAmmo(id);tap('Backslash');i.poll(1/60);
 const replay=i.snapshot();assert.equal(replay[5],1<<15);
 i.clearEdges();i.simulateBlur();i.feed([0,0,0,0,0,0,-1,0,0,0,0,0]);tick();
 assert(lo.reloadT<=0);i.feed(replay);tick(2);assert(lo.reloadT>0);
});
await test('scope release and reload do not survive focus loss',({i,lo,eq,id,tap,tick})=>{
 eq.useAmmo(id);tap('Period');tap('Backslash');i.simulateBlur();tick(2);
 assert(!lo.aiming);assert(lo.reloadT<=0);
 i.enabled=false;tap('Backslash');tick(2);i.enabled=true;tick(2);assert(lo.reloadT<=0);
});
for(const first of [true,false]){
 await test('same-frame mouse edges in '+(first?'first person':'third person'),({eq,id,tick,mouse,lo})=>{
  mouse(2);mouse();tick(3);
  assert.equal(eq.clip(id),19);assert(lo.reloadT<=0);
 },'kbm',first);
 await test('pad RT and LT, Down in '+(first?'first person':'third person'),({eq,id,i,tick,lo})=>{
  const pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  i._readPad=()=>pad;
  const use=(...keys)=>pad.buttons.forEach((o,j)=>{o.pressed=keys.includes(j)});
  tick(4);use(6);tick(4);assert(lo.aiming);
  use(6,7);tick(2);use();tick(1);assert.equal(eq.clip(id),19);assert(lo.reloadT<=0);
  assert.equal(glyph('attack'),'RT');assert.equal(glyph('aim'),'LT');
  use(13);tick(4);assert.equal(lo.reloadT>0,first);
  if(first)assert.equal(glyph('reload'),'D-pad ↓');
  use();tick(50);if(!first)assert(lo.reloadT<=0);
 },'auto',first);
}
await test('new input profile after rebinding leaves the physical trigger released',({i,eq,id,tick})=>{
 i.simulateMouse(0,true);tick(3);assert.equal(eq.clip(id),19);
 i.bindings.setProfile('keys');tick(22);
 assert.equal(eq.clip(id),19);i.simulateMouse(0,false);tick(4);
 i.simulateKey('Slash',true);tick();assert.equal(eq.clip(id),18);
},'kbm');
console.log('device tests',n-failures,'of',n);
if(failures)process.exitCode=1;
