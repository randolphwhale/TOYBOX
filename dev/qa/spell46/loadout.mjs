// Spell policies and travel in real Worlds. Cards in the hand, draw and
// discard piles account for the whole library exactly once, even mid-draw.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from '../lib.mjs';
import {snapshotCarry,restoreCarry} from '../../../src/systems/hub.js';
import {emptyGame,validateGame} from '../../../src/game/GameProject.js';
import {playSettings} from '../../../src/game/PlaySettings.js';
import {getSpell} from '../../../src/systems/api.js';
const {registry}=await engine();await registry.ensureAll();
const fire='fireball',ice='ice_bolt',heal='heal',shield='shield_bubble',wind='gust',leap='spring_leap',water='bubble_trap',blink='blink';
const all=[fire,ice,heal,shield,wind,leap,water,blink],D={spellMode:'deck',handSize:3,openingSpell:fire,deckSize:10,startDeck:[...all,fire]};
const ids=cards=>cards.map(c=>c.id),deckOf=S=>S.mode==='deck'?S.library:S.deck;
function invariant(S) {
 assert(S.selected>=0&&S.selected<Math.max(S.deck.length,1));
 if(S.mode!=='deck')return;
 assert(S.library.length<=S.deckSize&&S.deck.length<=S.handSize);
 const actual=[...S.deck.filter(c=>!c.drawing),...S.drawPile,...S.discard];
 const key=c=>[c.id,c.level,!!c.loan].join('/');
 assert.deepEqual(actual.map(key).sort(),S.library.map(key).sort());
 assert(!S.opening||S.library.some(c=>c.id===S.opening));
}
const part=(type,pos)=>({id:type,type,pos,rot:0,yaw:0,scale:type==='block'?[18,1,18]:[1,1,1],props:{}});
const level=settings=>({version:1,name:'Gilded stacks',settings:{hero:'pip',...settings},parts:[part('start',[0,0,0]),part('block',[0,-1,0])]});
let worlds=[],good=0,bad=0;
async function fresh(settings,game=null,local=null){
 const l=level(settings);
 if(local)l.ext={balance:local};
 const w=await makeWorld(playSettings(l,game,'stacks'));worlds.push(w);setInput(w,stubInput());return w.ctx;
}
const save=c=>JSON.parse(JSON.stringify(snapshotCarry(c)));
async function journey(c,settings){
 const s=save(c),x=await fresh(settings);
 restoreCarry(x,s);invariant(x.spells);return x;
}
async function run(name,cb){
 try{
  await cb();
  for(const w of worlds){invariant(w.ctx.spells);assert(!w._pErr&&!w.entities.some(e=>e._errd))}
  console.log('PASS',name); good++;
 }catch(e){bad++;console.log('FAIL',name,JSON.stringify(e.message).slice(0,210),e.stack?.split('\n').find(l=>l.includes('loadout.mjs'))?.trim())}
 finally{for(const w of worlds)w.dispose();worlds=[]}
}
await run('bar filters starts before upgrades',async()=>{
 const c=await fresh({startSpells:['spell_'+fire,ice,ice,heal,ice],schools:['rime']});
 assert.deepEqual(ids(c.spells.deck),[ice]);assert.equal(c.spells.current.level,3);assert(!c.spells.add(fire));
});
await run('legacy bar keeps ordered levels and picks the first legal card',async()=>{
 const c=await fresh({startLoadout:{spells:['spell_'+fire,heal,fire,wind,blink,leap,water]}});
 assert.deepEqual(ids(c.spells.deck),[fire,heal,wind,blink,leap]);assert.equal(c.spells.current.level,2);
});
await run('deck fallback preserves copies and cards beyond slot five',async()=>{
 const c=await fresh({...D,startDeck:undefined,startSpells:D.startDeck});
 assert.deepEqual(ids(c.spells.library),D.startDeck);assert.equal(c.spells.current.id,fire);
 assert.equal(c.spells.deck.length,3);assert.equal(c.spells.drawPile.length,6);
});
await run('empty explicit deck stays empty after the HUD attaches',async()=>{
 const S=(await fresh({...D,startDeck:[],startSpells:[fire]})).spells;
 assert.equal(S.deck.length,0);assert(S._startGiven);
});
await run('project validation, preview, room override and sparse card tuning',async()=>{
 const g=emptyGame('Academy');g.levels.stacks={level:level({})};
 g.options.magic={spellMode:'deck',startDeck:[fire,heal,wind],handSize:1,openingSpell:heal,
  manaRegen:0,overcast:false,spellRules:{[fire]:{mana:11,cooldown:2.5},[wind]:{blocked:true}}};
 const out=validateGame(JSON.stringify(g));assert(out.ok,out.errors?.join(' '));
 assert.deepEqual(out.game.options.magic,g.options.magic);
 const pj=out.game,copy=JSON.stringify(pj);
 const pr=playSettings(level({}),pj,'stacks',true);
 assert.deepEqual(pr.settings.startDeck,[fire,heal,wind]);pr.settings.startDeck.length=0;
 const S=(await fresh({},pj)).spells;
 assert.equal(S.mode,'deck');assert.equal(S.regen,0);assert.equal(S.current.id,heal);assert(!S.overcastOn);
 assert.deepEqual(ids(S.library),[fire,heal]);assert(!S.add(wind));
 const room=(await fresh({startSpells:[fire,ice],handSize:2,openingSpell:fire,spellRules:{[fire]:{mana:0}}},pj)).spells;
 assert.deepEqual(ids(room.library),[fire,ice]);assert.equal(room.costOf(0),0);assert.equal(room.cooldownOf(0),2.5);
 assert.equal((await fresh({startDeck:[]},pj)).spells.deck.length,0);
 assert.equal(JSON.stringify(pj),copy);
});
await run('cost and cooldown are instance-local including zero and held cards',async()=>{
 const rec=getSpell(fire),original=[rec.mana,rec.cooldown];
 const c=await fresh({...D,spellRules:{[fire]:{mana:14,cooldown:4}}},null,{mana:.5,cool:.25}),S=c.spells;
 assert.equal(S.current.id,fire);assert.equal(S.costOf(),7);assert.equal(S.cooldownOf(),1);
 assert(S.keep());assert.equal(S.costOf(),11);assert.equal(S.costOf(0,{overcast:true}),21);
 assert(S.cast());assert.equal(S.mana,89);assert.equal(S.current.cd,1);
 assert.deepEqual([rec.mana,rec.cooldown],original);
 const z=(await fresh({startSpells:[fire],spellRules:{[fire]:{mana:0,cooldown:0}}})).spells;
 assert(z.cast());assert.equal(z.current.cd,0);assert.equal(z.mana,100);
});
await run('the last duplicate refunds mana when maxed in Deck mode',async()=>{
 const c=await fresh({spellMode:'deck',startDeck:[fire,fire]}),S=c.spells;
 S.mana=0;for(let i=0;i<3;i++)assert(S.add(fire));
 assert.equal(S.mana,getSpell(fire).mana);assert.deepEqual(S.library.map(x=>x.level),[3,3]);
});
await run('same deck on both sides of a door keeps the actual hand and both piles',async()=>{
 const c=await fresh(D),S=c.spells;
 assert(S.add(fire));assert(S.add(fire));S.setTwist(fire,'A');S.select(2);assert(S.keep());
 S.deck[2].cd=.89;S.mana=17;S._discardSlot(1);S._draw(1);S._discardSlot(0);invariant(S);
 const round=x=>({held:x.deck.map(d=>[d.id,d.level,d.cd,!!d.drawing,!!d.pinned]),draw:ids(x.drawPile),lost:ids(x.discard),sel:x.selected,open:x.opening,mana:x.mana});
 const wanted=round(S),x=await journey(c,D),T=x.spells;
 assert.deepEqual(round(T),wanted);assert.equal(T.twistOf(fire),'A');assert.equal(T.library.find(q=>q.id===fire).level,3);
 T.update(.62);assert(!T.deck[0].drawing);invariant(T);
 const y=await journey(x,{...D,startDeck:[]});assert.deepEqual(round(y.spells),round(T));
});
await run('restricted room and small bar stow overflow, no duplication or rank inflation on return',async()=>{
 let c=await fresh(D);c.spells.add(fire);c.spells.select(0);
 const restricted={schools:['rime'],startSpells:[ice]};
 const x=await journey(c,restricted);
 assert.deepEqual(ids(x.spells.deck),[ice]);assert.equal(x.spells.current.level,1);
 assert.equal(save(x).deck.stowed.length,8);
 const y=await journey(x,{startSpells:[wind,heal]});
 assert.equal(y.spells.deck.length,5);assert.equal(save(y).deck.stowed.length,4);
 c=await journey(y,D);
 assert.deepEqual(ids(c.spells.library).sort(),[...D.startDeck].sort());
 assert.deepEqual(c.spells.library.filter(v=>v.id===fire).map(v=>v.level),[2,2]);
 for(let i=0;i<2;i++)c=await journey(c,D);
 assert.equal(c.spells.library.length,9);assert.equal(c.spells.library.find(v=>v.id===ice).level,1);
});
await run('legacy cards migrate selection by identity, local cards stay first, mana clamps',async()=>{
 const c=await fresh({startSpells:[heal],manaMax:20});
 restoreCarry(c,{deck:{cards:[{id:fire,level:2},{id:ice,level:1}],mana:50,selected:1}});
 assert.deepEqual(ids(c.spells.deck),[heal,fire,ice]);assert.equal(c.spells.current.id,ice);assert.equal(c.spells.mana,20);
 assert.equal(c.spells.deck[1].level,2);
});
await run('temporary cards stay out of a carry even while circulating, real copies survive',async()=>{
 for(const spellMode of ['bar','deck']){
  const c=await fresh({spellMode,handSize:1}),S=c.spells,release=S.loan(fire);
  assert.equal(typeof release,'function');assert.equal(save(c).deck.cards.length,0);
  assert(S.add(fire));assert.equal(save(c).deck.cards.length,1);
  if(spellMode==='deck'){S._discardSlot(0);S._draw(0);invariant(S)}
  release();release();assert.deepEqual(ids(deckOf(S)),[fire]);assert.equal(deckOf(S)[0].level,1);invariant(S);
 }
});
await run('new deck drops stale openings, drawing cannot be kept and reset clears results',async()=>{
 const S=(await fresh(D)).spells;
 S.setOpening(fire);S._discardSlot(0);assert.equal(S.keep(0),false);
 S.setDeck([heal,wind]);assert.equal(S.opening,null);S.setOpening(heal);
 S.lastFail={why:'mana'};S.lastCast={id:heal};S.reset();
 assert.equal(S.opening,null);assert.equal(S.lastFail,null);assert.equal(S.lastCast,null);
});
console.log('Spell starts and travel',good,'passed,',bad,'failed');if(bad)process.exitCode=1;
