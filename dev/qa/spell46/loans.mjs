// A primer changes the entire loadout, including a hand in the middle of
// a draw. Bound the old removal loop so a broken build fails rather than hangs.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from '../lib.mjs';
import {snapshotCarry} from '../../../src/systems/hub.js';
import {grantRandomItem,activeGrants} from '../../../src/systems/racing.js';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1])=>({id:type,type,pos,scale,props:{},rot:0,yaw:0});
const elems=['fireball','ice_bolt','bubble_trap','gust','chain_lightning'];
const f=elems[0],ice=elems[1],heal='heal',deck={spellMode:'deck',handSize:2,startDeck:[heal,ice],openingSpell:heal};
const ids=a=>a.map(c=>c.id),lib=S=>S.mode==='deck'?S.library:S.deck;
function check(S){
 if(S.mode!=='deck')return;
 assert(S.deck.length<=S.handSize);
 const all=[...S.deck.filter(c=>!c.drawing),...S.drawPile,...S.discard];
 assert.equal(all.length,S.library.length);
 assert.equal(all.length,new Set(all).size);
 assert(S.library.every(c=>all.includes(c)));
}
let total=0,failed=0;
async function run(label,settings,fn){
 const w=await makeWorld({version:1,name:'One borrowed card',settings,parts:[
   part('start',[0,.1,0]),part('block',[0,-1,0],[24,1,24]),part('fusion_primer',[8,0,0]),part('circuit_item_box',[-8,0,0])]});
 setInput(w,stubInput());
 const S=w.ctx.spells,pad=w.entities.find(e=>e.part?.id==='fusion_primer');
 let calls=0;const remove=S.remove;S.remove=i=>{if(++calls>24)throw Error('remove made no progress');return remove(i)};
 try{total++;await fn(S,pad,w.ctx,w);check(S);console.log('PASS',label)}
 catch(e){failed++;console.log('FAIL',label,e.message.split('\n').join(' ').slice(0,200),e.stack.split('\n').find(x=>x.includes('at file:')))}
 finally{w.dispose()}
}
await run('deck swap during last-slot redraw',deck,(S,pad)=>{
 S._discardSlot(1);pad.apply(pad.ctx);assert.deepEqual(ids(S.library),elems);assert.equal(S.deck.length,2);check(S);
 const original=S.deck.slice();S.mana=0;pad.apply(pad.ctx);assert.equal(S.mana,0);assert(S.deck.every((c,i)=>c===original[i]));
});
await run('restricted pad keeps legal cards and caps its count',{...deck,deckSize:4,spellRules:{[f]:{level:3},[ice]:{blocked:true}}},(S,pad)=>{
 pad.apply(pad.ctx);assert.deepEqual(ids(S.library),elems.filter(x=>x!==ice));assert.equal(S.library[0].level,3);
});
for(const spellMode of ['bar','deck']){
 await run('empty preset preserves '+spellMode,{spellMode,startSpells:[heal],spellRules:Object.fromEntries(elems.map(id=>[id,{blocked:true}]))},(S,pad)=>{
  S.mana=11;pad.apply(pad.ctx);assert.deepEqual(ids(lib(S)),[heal]);assert.equal(S.mana,11);
 });
 await run('owned ranks survive '+spellMode,{spellMode,startSpells:[ice],spellRules:{[ice]:{level:2}}},(S,pad)=>{
  for(let i=0;i<2;i++)S.add(ice);
  pad.apply(pad.ctx);assert.equal(lib(S).find(c=>c.id===ice).level,3);
 });
 await run('loan visible to listeners before pickup, shared release and real pickup '+spellMode,{spellMode},(S,p,c)=>{
  let copy;const off=c.events.on('spell',e=>{if(e.added)copy=snapshotCarry(c).deck.cards});
  const one=S.loan(f),two=S.loan(f);off();assert.deepEqual(copy,[]);assert.equal(typeof two,'function');
  one();one();assert.equal(lib(S).length,1);
  assert(S.add(f));assert.equal(lib(S).length,1);assert.equal(lib(S)[0].level,1);
  assert.equal(snapshotCarry(c).deck.cards.length,1);
  two();assert.equal(lib(S).length,1);assert(!lib(S)[0].loan);assert.equal(lib(S)[0].level,1);
 });
}
await run('no room if all live slots are pinned',deck,(S,p,c)=>{
 S.keep(0);S.keep(1);
 assert(!S.loan(f,{select:true}));assert.deepEqual(ids(S.library),[heal,ice]);
});
await run('a temporary draw never replaces a kept card',deck,(S,p,c)=>{
 S.keep(0);const release=S.loan(f,{select:true});
 assert.equal(S.current.id,f);assert.equal(S.deck[0].id,heal);assert(S.deck[0].pinned);
 check(S);assert.deepEqual(ids(snapshotCarry(c).deck.cards),[heal,ice]);release();check(S);assert.deepEqual(ids(S.deck),[heal,ice]);
});
function box(c){
 const rnd=Math.random;
 try{Math.random=()=>.75;return grantRandomItem(c)}
 finally{Math.random=rnd}
}
await run('a box can expire in the discard after every box has gone',deck,(S,p,c,w)=>{
 const gift=box(c);assert.equal(gift.kind,'spell');assert.equal(S.current.id,gift.id);
 assert(!snapshotCarry(c).deck.cards.some(d=>d.id===gift.id));
 S._discardSlot(S.selected);
 for(let i=0;i<610;i++)w.update(1/60);
 assert.equal(activeGrants(c).length,0);assert(!S.library.some(d=>d.id===gift.id));
});
await run('boxes respect game restrictions and do not interfere with a later copy',{...deck,spellRules:{[f]:{blocked:true}}},(S,p,c,w)=>{
 const gift=box(c);assert.notEqual(gift.id,f);assert.equal(gift.kind,'spell');
 assert(S.add(gift.id));for(let i=0;i<610;i++)w.update(1/60);
 assert.equal(S.library.filter(d=>d.id===gift.id).length,1);assert.equal(activeGrants(c).length,0);
 const next=box(c);assert(next);w.restart();assert.equal(activeGrants(w.ctx).length,0);
});
await run('a placed box can go away without swallowing the grant timer',deck,(S,p,c,w)=>{
 const box=w.entities.find(e=>e.part?.id==='circuit_item_box');
 const rnd=Math.random;
 try {Math.random=()=>.8;assert(box.take(w.player))}finally{Math.random=rnd}
 const id=S.current.id;assert.equal(activeGrants(c)[0].id,id);
 assert(!box.take(w.player));w._remove(box); w.entities=w.entities.filter(e=>e!==box);
 for(let i=0;i<595;i++)w.update(1/60);
 assert.equal(activeGrants(c).length,1);assert(S.library.some(d=>d.id===id));
 for(let i=0;i<10;i++)w.update(1/60);
 assert.equal(activeGrants(c).length,0);assert(!S.library.some(d=>d.id===id));
});
await run('locked shops and no spells leave the box ready',{spellsOff:true},(S,p,c,w)=>{
 c.equipment.canLoan=()=>false;
 const box=w.entities.find(e=>e.part?.id==='circuit_item_box');
 assert(!box.take(w.player));assert(box.ready);assert(!activeGrants(c).length);
});
console.log('Primers and loans',total-failed,'of',total);if(failed)process.exitCode=1;
