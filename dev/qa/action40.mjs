// Hold a physical key across a simulated polling gap while the game clock
// is frozen. Contrast a hitch with a release, a modal or a changed context.
import assert from 'node:assert/strict';
import {engine, makeWorld} from './lib.mjs';
import {orchardPost} from '../../src/parts/orchardPost.js';
const {registry}=await engine();await registry.ensureAll();
let cases=0,failures=0;
const delay=3600;
async function scenario(name,run){
 const w=await makeWorld(orchardPost()),p=w.player,i=w.input,c=w.ctx;
 const tick=n=>{while(n-->0)w.update(1/60)};
 const hold=(code,action,change)=>{
  i._lastPoll=performance.now();i.simulateKey(code,true);
  assert(i._latch[action].down,'mapping for '+code);change?.();
  i._dropStale(i._lastPoll+delay);
 };
 try{
  i.bindings.setScheme('th');i.bindings.bind('action','KeyE',{context:'foot',slot:0});
  tick(80);i.bindings.bind('flipView','KeyY',{context:'foot',slot:0});w.update(0);
  await run({w,p,c,i,tick,hold});
  assert(!w._pErr&&!w.entities.some(e=>e._errd));cases++;
  console.log('PASS',name);
 }catch(e){console.error('FAIL',name,e.message);failures++}finally{i.simulateBlur();w.dispose()}
}
for(const remap of [false,true])await scenario(remap?'rebound Interact':'default Interact',({p,i,tick,hold})=>{
 const code=remap?'KeyO':'KeyE';
 if(remap)i.bindings.bind('action',code,{context:'foot',slot:0});
 hold(code,'action');tick(1);
 assert.equal(p.loadout.carry.item?.part.type,'base_crate');
 // Repeated polls during the same hold never put it back down.
 tick(18);assert(p.loadout.carry.item);i.simulateKey(code,false);tick(6);
 hold(code,'action');tick(1);i.simulateKey(code,false);tick(8);assert(!p.loadout.carry.item);
});
await scenario('jump',({p,tick,hold})=>{hold('Space','jump');tick(3);assert(!p.grounded&&p.vel.y>0)});
for(const name of ['attack','cast','aim'])await scenario('hold '+name,({i,hold})=>{
 const code=i.bindings.codesFor(name).find(code=>!code.startsWith('Mouse'));
 assert(code,'missing binding '+name);
 hold(code,name);assert(i._latch[name].down);i.poll(1/60);assert(i[name].pressed||i[name].held);
 i.clearEdges();i.poll(1/60);assert(!i[name].pressed);
});
for(const change of ['released','dead','blur','disabled','respawn','moved','tick','view','ride','turn','actor','carrying','npc','new binding']){
 await scenario('cancel '+change,({p,c,i,hold})=>{
   hold('KeyE','action',()=>{
    switch(change){
     case 'released':i.simulateKey('KeyE',false);break;
     case 'dead':p.dead=true;break;
     case 'blur':i.simulateBlur();break;
     case 'disabled':i.enabled=false;break;
     case 'respawn':p.respawn();break;
     case 'moved':p.pos.z+=1;break;
     case 'tick':c.tick++;break;
     case 'view':c.kits.view.key='first';break;
     case 'ride':p.mounted={};break;
     case 'turn':p.yaw+=1;break;
     case 'actor':i.player={...p};break;
     case 'carrying':p.loadout.carry.item={};break;
     case 'npc':c._npcHub={near:{alive:true}};break;
     case 'new binding':i.bindings.bind('action','KeyO',{context:'foot',slot:0});break;
    }
   });
   try{assert.equal(i._latch.action.down,false)}finally{
    i.player=p;p.dead=false;p.mounted=null;p.loadout.carry.item=null;
   }
 });
}
console.log(cases,'passed,',failures,'failed');if(failures)process.exitCode=1;

