// Device transitions use Input's normal mappings, latch, polling and World.
// Simulate only the devices. The browser test adds actual page events.
import assert from 'node:assert/strict';
import {engine,makeWorld,seedRandom} from './lib.mjs';
import {glyph,setFamily} from '../../src/input/glyphs.js';
seedRandom(42);
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,scale,props,yaw:0,rot:0});
const failures=[];let runs=0;
async function test(name,check,type='enemy_knight'){
 const w=await makeWorld({version:1,name:'Keys in borrowed hands',settings:{killY:-32},
  ext:{view:{preset:'first',possession:true}},parts:[
   part('start',[0,.1,0]),part('block',[0,-2,0],{},[24,2,24]),
   part(type,[0,.05,3],{radius:0,focus:.55}),
   part('gear_gallery_carbine',[0,5,19]),part('gear_gallery_pump',[1,5,19])
  ]});
 runs++;
 try{
  const i=w.input,b=w.borrow,p=w.player,c=w.ctx,eq=c.equipment,fp=c.firstPerson;
  i.bindings.reset('auto');setFamily('km');i.family='km';i.testPointerLock=true;
  for(const gun of ['pump','carbine'])eq.give(registry.getDef('gear_gallery_'+gun).weaponId);
  const tick=(n=1)=>{while(n-->0)w.update(1/60)};
  const key=(code,value=true)=>i.simulateKey(code,value);
  const tap=code=>{key(code);key(code,false)};
  const chord=(action='KeyE',crouch='ShiftLeft')=>{key(crouch);tap(action);key(crouch,false)};
  const stall=(button='action')=>{
   assert.ok(i._latch[button].down,button+' latch');
   i._lastPoll=performance.now()-4600;i._latch[button].t=i._lastPoll+10;
  };
  const held=()=>assert.ok(b.host?.part.type===type&&p.isHeldBy('borrow')&&fp.active,'owner');
  const free=()=>assert.ok(!b.host&&!p.isHeldBy('borrow')&&fp.active,'exit');
  tick(5);
  await check({w,c,i,p,eq,b,fp,tick,key,tap,chord,stall,held,free});
  console.log('PASS',name);
 }catch(err){console.log('FAIL',name,err.stack.slice(0,430));failures.push(name)}
 finally{w.input.bindings.reset('auto');setFamily('km');w.dispose()}
}
await test('short chord before a slow WebGL frame',({chord,stall,tick,held,free,i,b,fp,tap})=>{
 chord();stall();tick(20);held();
 i.simulateMouse(0,true);tick(40);assert.equal(b.focus,1);assert.ok(fp.scoped);
 i.simulateMouse(0,false);tick(4);assert.ok(!fp.scoped);
 tap('KeyE');stall();tick(2);free();
},'watch_nest');
await test('cancel on blur or disabled input',({chord,stall,tick,free,i})=>{
 chord();stall();i.simulateBlur();tick(3);free();
 chord();i.enabled=false;stall();tick(3);i.enabled=true;tick(3);free();
});
await test('unrelated stale interaction and reversed chord stay inert',({tap,stall,free,tick,i})=>{
 tap('KeyE');stall();tick();free();
 tap('KeyE');tap('ShiftLeft');tick();free();
});
await test('capture survives a frame recording',({chord,i,tick,held})=>{
 chord();i.poll(1/60);const frame=i.snapshot();i.clearEdges();i.simulateBlur();
 i.feed(frame);tick(3);held();
});
await test('a held trigger and swap cannot leak to equipment',({i,b,eq,key,chord,held,free,tick,tap})=>{
 chord();tick(23);held();
 const id=eq.active,start=eq.clip(id);
 i.simulateMouse(0,true);i.simulateMouse(1,true);i.simulateMouse(2,true);key('KeyQ');key('KeyF');tick(9);held();
 tap('KeyE');tick(40);free();
 assert.equal(eq.active,id);assert.equal(eq.clip(id),start);assert.equal(eq.list.length,2);
 assert.ok(!i.attack.held&&!i.spin.held&&!i.aim.held&&!i.cast.held&&!i.swap.held);
 i.simulateMouse(0,false);i.simulateMouse(1,false);i.simulateMouse(2,false);key('KeyQ',false);key('KeyF',false);tick(3);
 assert.equal(eq.active,id);assert.equal(eq.list.length,2);
 i.simulateMouse(2,true);tick(1);assert.equal(eq.clip(id),start-1);
});
await test('two hands remap, camera and repeated signature',({i,b,fp,chord,tap,key,tick,held,free,stall})=>{
 const bindings=i.bindings;
 bindings.setProfile('keys');bindings.setOpt('aimMode','toggle');
 for(const [action,code] of [['action','KeyY'],['aim','KeyH'],['attack','KeyU']]){
  assert.ok(bindings.assign(action,code,{context:'foot',slot:'b'}).ok);
  assert.equal(glyph(action),code.slice(3));
 }
 chord('KeyY');tick(24);held();
 const yaw=fp.yaw;key('ArrowRight');tick(8);key('ArrowRight',false);assert.ok(Math.abs(fp.yaw-yaw)>.03);
 tap('KeyH');stall('aim');tick(3);assert.ok(b.stage>0);
 tick(300);tap('KeyH');tick(4);assert.ok(b.stage>0);
 tick(110);tap('KeyU');stall('attack');tick(2);assert.ok(b.startedAt>0);
 tap('KeyY');tick(2);free();assert.ok(!i.aim.held);
});
await test('mid-turn binding change replaces old action',({i,chord,tap,tick,held,free})=>{
 chord();tick(23);held();
 assert.ok(i.bindings.assign('action','KeyY',{context:'foot',slot:'a'}).ok);
 assert.equal(glyph('action'),'Y');
 tap('KeyE');tick(3);held();tap('KeyY');tick(3);free();
});
for(const frames of [3,42])await test('standard pad and Y ownership '+frames,({i,b,fp,eq,tick,held,free})=>{
 const pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 i._readPad=()=>pad;
 const press=(...buttons)=>pad.buttons.forEach((o,j)=>{o.pressed=buttons.includes(j)});
 tick(3);press(4,1);tick(2);held();press();tick(20);
 assert.equal(glyph('attack'),'RT');assert.equal(glyph('aim'),'LT');
 const yaw=fp.yaw;pad.axes[2]=.8;tick(10);pad.axes[2]=0;assert.ok(Math.abs(fp.yaw-yaw)>.06);
 press(6);tick(2);assert.ok(b.stage>0);press();tick(115);
 const id=eq.active,clip=eq.clip(id);
 press(3,7);tick(frames);assert.ok(b.startedAt>0);
 press(2,3,7);tick(2);free();press(3,7);tick(43);press();tick(6);
 assert.equal(eq.active,id);assert.equal(eq.clip(id),clip);assert.equal(eq.list.length,2);
 press(3);tick(3);press();tick(2);assert.notEqual(eq.active,id);
});
console.log('input checks',runs-failures.length,'passed of',runs);
if(failures.length)process.exitCode=1;
