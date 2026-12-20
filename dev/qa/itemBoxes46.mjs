// World-clock regressions for real Circuit boxes and gates. The camera,
// collision, inventory, decks, systems and entity removal are in use here.
// Leave the DOM-only race board out of these headless clock probes.
import assert from 'node:assert/strict';
import { engine, makeWorld } from './lib.mjs';
import { allWeapons } from '../../src/systems/api.js';
import { snapshotCarry } from '../../src/systems/hub.js';
import { activeGrants } from '../../src/systems/racing.js';
import { setFamily } from '../../src/input/glyphs.js';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,id=type,props={})=>({type,id,pos,props,yaw:0,rot:0,scale:type==='block'?[26,1,26]:[1,1,1]});
const box='circuit_item_box',start='circuit_start_gate',gun='base_toy_blaster';
const deck={spellMode:'deck',handSize:2,startDeck:['heal','ice_bolt'],openingSpell:'heal'};
let failed=0,total=0;
const run=async(label,check,opts={})=>{
 const parts=[part('start',[0,.1,0]),part('block',[0,-1,0]),
   part(box,[opts.auto?0:7,0,0],'a',{respawn:3}),part(box,[-7,0,0],'b')];
 if(opts.gate)parts.push(part(start,[0,0,8],'gate',{autoStart:false}));
 if(opts.kart)parts.push(part('champ_race_kart',[0,0,1.5],'kart'));
 const w=await makeWorld({version:1,name:'Borrowed laps',parts,settings:{hero:'pip',...opts.settings}});
 const c=w.ctx,p=w.player,eq=c.equipment,S=c.spells;
 const get=id=>w.entities.find(e=>e.part?.id===id),a=get('a'),b=get('b'),gate=get('gate');
 const toasts=[],expired=()=>toasts.filter(t=>t.includes('wore off'));
 c.game={...c.game,toast:t=>toasts.push(t)};
 const input=w.input;
 const fixed=(value,fn)=>{const original=Math.random;try{Math.random=()=>value;return fn()}finally{Math.random=original}};
 const take=(source=a,kind='gear',value=kind==='gear'?.25:.75)=>{
   assert.equal(fixed(value,()=>source.take(p)),true,'box refused a valid award');
   const award=activeGrants(c).findLast(g=>g.kind===kind);
   assert(award,'no '+kind+' grant');return award.id;
 };
 const step=(seconds,hz=60)=>{for(let i=0;i<Math.round(seconds*hz);i++)w.update(1/hz)};
 const active=()=>activeGrants(c).map(g=>g.id);
 try{
   total++;await check({w,c,p,S,eq,a,b,gate,input,take,step,active,expired,toasts,fixed,kart:get('kart')});
   assert(!w._pErr&&!w.player._loErr&&!w.entities.some(e=>e._errd),'entity or loadout exception');
   console.log('PASS',label);
 }catch(e){
   const where=e.stack.match(/itemBoxes46\.mjs:\d+:\d+/)?.[0]||'';
   failed++;console.log('FAIL',label,e.message.replace(/\s+/g,' ').trim().slice(0,180),where);
 }finally{input.bindings.reset('auto');setFamily('km');w.dispose()}
};
for(const hz of [20,30,60,120])await run('10 active seconds at '+hz+' Hz',({a,eq,take,step,active,expired})=>{
 const id=take();
 assert.equal(a.ready,false);assert(eq.isLoan(id));assert.equal(eq.active,id);
 step(10-1/hz,hz);assert(a.ready);assert.deepEqual(active(),[id]);assert(eq.has(id));
 step(1/hz,hz);assert(!eq.has(id));assert.deepEqual(active(),[]);assert.equal(expired().length,1);
});
await run('standing pickup, cooldown and retake',({a,eq,step,active,fixed})=>{
 fixed(.25,()=>step(1/60));assert.equal(a.ready,false);assert.equal(active().length,1);
 step(2.9);assert.equal(active().length,1);
 fixed(.25,()=>step(.25));assert.equal(active().length,2);assert.notEqual(...active());
 for(const id of active())assert(eq.isLoan(id));
},{auto:true,settings:{spellsOff:true}});
await run('gate and boxes removed during independent gear and deck loans',({w,c,b,gate,a,take,step,S,eq,active,expired})=>{
 const id=take();step(2);
 const card=take(b,'spell');assert.equal(S.current.id,card);S._discardSlot(S.selected);
 const saved=snapshotCarry(c);assert(!saved.gear.list.includes(id));assert(!saved.deck.cards.some(d=>d.id===card));
 step(1);w.despawn(a);w.despawn(b);w.despawn(gate);
 assert.deepEqual(active(),[id,card]);assert(!c.racing);
 step(7);assert(!eq.has(id));assert.deepEqual(active(),[card]);assert(S.library.some(c=>c.id===card));
 step(2);assert.deepEqual(active(),[]);assert(!S.library.some(d=>d.id===card));assert.equal(expired().length,2);
},{gate:true,settings:deck});
await run('paused timer and box respawn wait for the world',({a,b,c,p,gate,take,step,eq})=>{
 const id=take();step(1);c.paused=true;
 const t=activeGrants(c)[0].t, cd=a.cd;step(3);
 assert.equal(activeGrants(c)[0].t,t);assert.equal(a.cd,cd);assert.equal(b.take(p),false);
 c.paused=false;step(9);assert(!eq.has(id));
},{gate:true});
await run('box local time cannot accelerate or stall a gift',({a,b,take,step,eq,active})=>{
 a.timeScale=0;b.timeScale=3;const id=take();step(9);assert(eq.has(id));step(1);
 assert(!eq.has(id));assert.deepEqual(active(),[]);
});
await run('locked earned gear and disabled spells cannot be displaced',({c,eq,p,a,active,step})=>{
 assert(eq.give(gun));eq.useAmmo(gun);eq.lock(gun);const saved=eq.snapshot();
 assert.equal(a.take(p),false);assert(a.ready);assert.deepEqual(eq.snapshot(),saved);assert.deepEqual(active(),[]);
 step(.5);eq.lock(gun,false);assert.equal(a.take(p),false);assert.deepEqual(eq.snapshot(),saved);
},{settings:{spellsOff:true,loadoutSlots:1}});
await run('fully pinned hand and full equipment allow mana, no paid card exchange',({c,S,eq,p,a,active})=>{
 assert(eq.give(gun));S.keep(0);S.keep(1);S.mana=4;
 assert(a.take(p));assert.equal(S.mana,S.maxMana);assert.equal(eq.active,gun);
 assert.deepEqual(active(),[]);assert(S.deck.every(d=>d.pinned));assert.equal(S.library.length,2);
},{settings:{...deck,loadoutSlots:1}});
await run('permanent gear and spell claims clear both chips and their expiry messages',({b,S,take,step,eq,active,expired})=>{
 const id=take(),card=take(b,'spell');assert(eq.give(id));assert(S.add(card));step(.1);
 assert.deepEqual(active(),[]);step(11);assert(eq.has(id)&&!eq.isLoan(id));assert(S.library.some(c=>c.id===card&&!c.loan));
 assert.deepEqual(expired(),[]);
},{settings:deck});
await run('late receipt survives the old timer',({eq,take,step,active,expired})=>{
 const id=take();step(2);eq.remove(id);assert(eq.give(id));
 step(9);assert(eq.has(id));assert.deepEqual(active(),[]);assert.deepEqual(expired(),[]);
});
await run('collecting a partial physical drop never tops up its replacement',({w,c,eq,take,step,active,expired})=>{
 assert(eq.give(gun));eq.useAmmo(gun);eq.useAmmo(gun);const exact=eq.rounds(gun);
 assert.equal(eq.dropActive(),gun);
 const pickup=w.entities.find(e=>e.part?.type==='gear_'+gun);
 const choices=allWeapons().filter(o=>['ranged','melee'].includes(o.kind)&&o.slot!=='back'&&!o.hidden&&eq.canLoan(o.id));
 const index=choices.findIndex(o=>o.id===gun);assert(index>=0);
 assert.equal(take(undefined,'gear',(index+.5)/choices.length),gun);
 assert(eq.isLoan(gun));eq.useAmmo(gun);pickup.noPickT=0;pickup.collect(c);
 assert.deepEqual(eq.rounds(gun),exact);assert(!eq.isLoan(gun));step(11);
 // The ordinary idle reload can move rounds into the clip after 1.6 s.
 assert.deepEqual(eq.rounds(gun),{clip:12,total:exact.total});assert.deepEqual(snapshotCarry(c).gear.list,[gun]);
 assert.deepEqual(active(),[]);assert.deepEqual(expired(),[]);
},{settings:{spellsOff:true}});
await run('repeated spell in two boxes refreshes one card without leaking another owner',({a,b,take,step,S,active,expired})=>{
 const id=take(a,'spell'),card=S.current;step(2);
 assert.equal(take(b,'spell'),id);assert.deepEqual(active(),[id]);assert.equal(S.current,card);assert.equal(card.loan,1);
 step(8);assert.deepEqual(active(),[id]);assert(S.deck.includes(card));
 step(2);assert.deepEqual(active(),[]);assert(!S.deck.includes(card));assert.equal(expired().length,1);
});
await run('box removes the last of two independent owners only on release',({a,take,step,S,active,expired})=>{
 const id=take(a,'spell'),card=S.current,release=S.loan(id);
 assert.equal(card.loan,2);step(11);assert.equal(card.loan,1);assert(S.deck.includes(card));
 assert.deepEqual(active(),[]);assert.deepEqual(expired(),[]);release();assert(!S.deck.includes(card));
});
await run('expired loan under a lock is removed on unlock only',({eq,c,take,step,active,expired})=>{
 const id=take();eq.lock(id);step(11);assert(eq.has(id));assert.deepEqual(active(),[]);
 assert(!snapshotCarry(c).gear.list.includes(id));assert.deepEqual(expired(),[]);
 eq.lock(id,false);assert(!eq.has(id));
});
await run('gear shared with a hero survives the timer until the other owner releases',({eq,take,step,active,expired})=>{
 const id=take(),owner=eq.loan(id,{share:true});assert(owner);
 step(10);assert(eq.has(id));assert.deepEqual(active(),[]);assert.deepEqual(expired(),[]);
 owner();assert(!eq.has(id));
});
await run('restart discards the timer and its old owner',({w,c,eq,take,step})=>{
 const id=take(),release=activeGrants(c)[0].release;step(1);w.restart();
 assert.deepEqual(activeGrants(w.ctx),[]);assert(!w.ctx.equipment.has(id));
 assert(w.ctx.equipment.give(id));release();assert(w.ctx.equipment.has(id));
});
await run('dead player cannot trigger an award',({p,a,active})=>{
 p.dead=true;assert.equal(a.take(p),false);assert(a.ready);assert.deepEqual(active(),[]);
});
for(const [profile,code,label] of [['kbm','KeyF','F'],['keys','Comma',','],['keysIJKL','KeyU','U'],['kbm','KeyP','P'],['pad',5,'RB']]){
 await run('kart item prompt and action '+profile+' '+label,({input,toasts,kart,step,a,c,p,fixed,active})=>{
   const pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
   input.bindings.reset(profile==='pad'?'auto':profile);
   if(code==='KeyP')assert(input.bindings.assign('trick',code,{context:'vehicle',slot:'a'}).ok);
   if(profile==='pad')input._readPad=()=>pad;
   input.family=profile==='pad'?'pad':profile==='kbm'?'km':'th';setFamily(input.family);
   assert(p.mount(kart));step(.25);assert.equal(input.context,'vehicle');
   assert(fixed(.1,()=>a.take(p)));assert.equal(c._kartItem.n,3);assert.deepEqual(active(),[]);
   assert(toasts.some(t=>t.includes('('+label+' to use)')),toasts.join(' • '));
   if(code==='KeyP'){
     input.simulateKey('KeyF',true);step(.05);input.simulateKey('KeyF',false);
     assert.equal(c._kartItem.n,3);
   }
   const press=down=>profile==='pad'?pad.buttons[code].pressed=down:input.simulateKey(code,down);
   press(true);step(.25);assert.equal(c._kartItem.n,2);
   press(false);step(.1);assert.equal(c._kartItem.n,2);
   press(true);step(.1);assert.equal(c._kartItem.n,1);
   press(false);step(.1);
 },{gate:true,kart:true});
}
console.log('Item boxes',total-failed,'of',total);
if(failed)process.exitCode=1;
