// Opening casts before the first world tick, ordinary controls, a physical
// Tome, alternate rules and death/restart. No synthetic 'spell' events.
import assert from 'node:assert/strict';
import {engine,makeWorld} from '../lib.mjs';
import {loadDiscovered,acquireFusion,releaseFusion} from '../../../src/systems/fusion.js';
import {inheritMagic} from '../../../src/game/Magic.js';
import {playSettings} from '../../../src/game/PlaySettings.js';
const {registry}=await engine();await registry.ensureAll();
const fire='fireball',frost='ice_bolt',water='bubble_trap',rock='quake',wind='gust';
const ids=[fire,frost,water,rock,wind],on={fusion:'on'};
const part=(type,pos,props={},scale=[1,1,1])=>({id:type,type,pos,props,scale,rot:0,yaw:0});
let good=0,bad=0;
async function check(label,opts,fn){
 const {tome,balance,project,...rules}=opts;
 const l={version:1,name:'Storm Almanac',settings:{manaMax:300,startSpells:ids,
  spellRules:Object.fromEntries(ids.map(id=>[id,{cooldown:0,mana:2}])),...rules},
  parts:[part('start',[0,.05,0]),part('block',[0,-1,0],{},[30,1,30])]};
 if(tome!=null)l.parts.push(part('fusion_tome',[7,0,4],{announce:false,window:tome}));
 if(balance)l.ext={balance};
 const w=await makeWorld(playSettings(l,project&&{options:{magic:project}},'storm')), c=w.ctx,events=[],pairs=[];
 const s=()=>c.__fusion,off=[];
 const listen=()=>{
   off.push(c.events.on('fusion',v=>events.push(v.id)),c.events.on('spellPair',v=>pairs.push(v.label)));
 };
 const tick=(n=1)=>{while(n-->0)w.update(1/60)};
 const cast=id=>{const i=c.spells.deck.findIndex(d=>d.id===id);assert(i>=0,id);assert(c.spells.cast(i),'cast '+id+' ('+c.spells.why(i)+')')};
 const tap=id=>{const key='Digit'+(ids.indexOf(id)+1);w.input.simulateKey(key,true);tick();w.input.simulateKey(key,false);tick()};
 const chain=(first=fire,second=water,third=rock)=>{cast(first);tick(5);cast(second);tick(5);cast(third);tick()};
 const restart=()=>{for(const f of off.splice(0))f();w.restart();listen();events.length=pairs.length=0};
 listen();
 try {
  await fn({w,c,s,events,pairs,cast,tap,tick,chain,restart});
  assert(!w._pErr&&!w.entities.some(e=>e._errd));
  good++;console.log('PASS',label);
 }catch(e){bad++;console.error('FAIL',label,e.message,events,pairs)}
 finally{for(const f of off)f();w.dispose()}
}
const eq=assert.deepEqual;
await check('classic requires Tome for aspect bonuses',{},({cast,tick,s,events,pairs})=>{
 tick();cast(fire);tick();cast(water);eq(events,[]);eq(pairs,['Cool spring']);assert(!s());
});
await check('on before first tick',on,({cast,s,events})=>{
 cast(fire);cast(frost);eq(events,['steam_blast']);eq(s().refs,1);
});
await check('three keyboard casts + one school pair',on,({tap,tick,events,pairs})=>{
 tick(6);tap(fire);tap(water);tap(rock);eq(pairs,['Cool spring']);eq(events,['geyser','tidal_forge']);
});
await check('late second',on,({cast,tick,events})=>{
 tick();cast(fire);tick(92);cast(frost);eq(events,[]);
});
await check('project sets window, local shortens it',{project:{fusion:'on',fusionWindow:4},fusionWindow:.12},({cast,tick,events,s})=>{
 tick();cast(fire);tick(10);cast(frost);eq(events,[]);eq(s().window,.12);
});
await check('numeric boundary inclusive',{...on,fusionWindow:.25},({cast,tick,events,s})=>{
 tick();cast(fire);tick(15);cast(frost);eq(events,['steam_blast']);eq(s().window,.25);
});
await check('Tome-specific timing',{tome:3.5},({cast,tick,events,s})=>{
 tick();cast(fire);tick(187);cast(frost);eq(events,['steam_blast']);eq(s().window,3.5);
});
await check('active Tome releases back to configured timing',{...on,fusionWindow:.6},({s,c,tick})=>{
 tick();const owner={};acquireFusion(c,{window:2,owner});eq(s().window,2);
 const alt={};acquireFusion(c,{window:3,owner:alt});eq(s().window,3);
 releaseFusion(c,alt);eq(s().window,2);releaseFusion(c,owner);eq(s().window,.6);eq(s().refs,1);
});
await check('zero means no automatic pair even at t = 0',{...on,fusionWindow:0},({tick,cast,s,events})=>{
 tick();cast(fire);cast(frost);eq(events,[]);assert(!s().pending);
});
await check('zero in a level wins over a Tome',{tome:3,fusionWindow:0},({tick,cast,s,events})=>{
 tick();cast(fire);cast(frost);eq(events,[]);assert(!s().pending);
});
await check('grand only',{...on,fusionWindow:0,pairWindow:0},({tick,chain,events,pairs})=>{
 tick();chain();eq(events,['tidal_forge']);eq(pairs,[]);
});
await check('zero grand window even on immediate casts',{...on,grandWindow:0},({tick,cast,events})=>{
 tick();cast(fire);cast(water);cast(rock);eq(events,['geyser']);
});
await check('short grand window',{...on,grandWindow:.12},({tick,chain,events})=>{
 tick();chain();eq(events,['geyser']);
});
await check('first grand enters recovery, later one pays off',{...on,grandCooldown:.8},({tick,chain,events,s})=>{
 tick();chain();assert(s().grandCooldown>.65&&s().grandCooldown<=.8);
 chain();eq(events.filter(x=>x==='tidal_forge').length,1);tick(65);chain();eq(events.filter(x=>x==='tidal_forge').length,2);
});
await check('zero recovery',{...on,grandCooldown:0},({chain,tick,s,events})=>{
 tick();chain();chain();eq(s().grandCooldown,0);eq(events.filter(x=>x==='tidal_forge').length,2);
});
await check('legacy balance zero still wins',{...on,balance:{window:0},pairWindow:1},({tick,chain,pairs})=>{
 tick();chain();eq(pairs,[]);
});
await check('game school setting, no book',{project:{pairWindow:.2}},({tick,cast,pairs})=>{
 tick();cast(fire);tick(16);cast(water);eq(pairs,[]);
});
await check('late school pair, longer project timing',{project:{pairWindow:5}},({tick,cast,pairs})=>{
 tick();cast(fire);tick(208);cast(water);eq(pairs,['Cool spring']);
});
await check('off, even with a tome',{tome:2,fusion:'off'},({tick,chain,events,pairs,s})=>{
 tick();chain();eq(events,[]);eq(pairs,[]);assert(!s()?.pending);
});
await check('discovered mode includes only known aspects',{fusion:'discovered-only'},({tick,chain,events,pairs})=>{
 const d=loadDiscovered();delete d.geyser;delete d.mudslide;delete d.tidal_forge;tick();chain();eq(events,[]);eq(pairs,['Cool spring']);
 d.geyser=1;d.tidal_forge=1;tick(175);chain();eq(events,['geyser','tidal_forge']);
});
await check('skip an old life or failed cast',on,({c,tick,cast,events,s})=>{
 tick(6);cast(fire);c.spells.mana=0;assert(!c.spells.cast(1));assert(s().pending);c.player.dead=true;tick();assert(!s().pending);eq(events,[]);
});
await check('restart from off to on then back',{tome:2,fusion:'off'},({c,s,tick,cast,events,restart})=>{
 tick();const prev=s();c.settings.fusion='on';restart();assert(prev.disposed);tick();eq(s().refs,2);
 cast(fire);cast(frost);eq(events,['steam_blast']);c.settings.fusion='off';restart();tick();eq(s().refs,1);cast(fire);cast(frost);eq(events,[]);
});
await check('options normalization',on,()=>{
 eq(inheritMagic({fusion:'on',pairWindow:30},{fusion:'bogus',grandCooldown:Infinity,grandWindow:-1}),{fusion:'on',pairWindow:15,grandWindow:0});
});
console.log({good,bad});if(bad)process.exitCode=1;
