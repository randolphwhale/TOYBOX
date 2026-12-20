// Real controls in World. Include short taps, a held card, remaps, focus
// changes, a return from possession and both replay formats.
import assert from 'node:assert/strict';
import {engine,makeWorld} from '../lib.mjs';
import {setFamily} from '../../../src/input/glyphs.js';
const {registry}=await engine();await registry.ensureAll();
const fire='fireball',ice='ice_bolt',wind='gust',mark='cb_rewind_mark',door='cb_shade_door';
const D={spellMode:'deck',startDeck:[fire,ice,wind],handSize:2,openingSpell:fire};
const part=(type,pos,scale=[1,1,1])=>({id:type,type,pos,scale,rot:0,yaw:0,props:{}});
let total=0,failed=0;
async function test(name,settings,fn,host=false){
 const w=await makeWorld({version:1,name:'Hand of stars',settings:{manaRegen:0,...settings},ext:host?{view:{possession:true}}:{},
  parts:[part('start',[0,.1,0]),part('block',[0,-1,0],[44,1,44]),...(host?[part('enemy_knight',[0,.05,3])]:[])]});
 const i=w.input,S=w.ctx.spells,p=w.player,events=[];
 i.bindings.reset('auto');setFamily('km');i.family='km';i.testPointerLock=true;
 w.ctx.events.on('spellCast',v=>events.push(v));
 const tick=(n=1,hz=60)=>{while(n-->0)w.update(1/hz)},down=k=>i.simulateKey(k,true),up=k=>i.simulateKey(k,false);
 const tap=k=>{down(k);up(k);tick()};
 try{tick(8);await fn({i,S,p,w,events,tick,down,up,tap});assert(!w._pErr&&!w.entities.some(e=>e._errd));console.log('PASS',name)}
 catch(e){failed++;console.error('FAIL',name,e.message.replaceAll('\n',' ').slice(0,132),e.stack?.split('\n').find(l=>l.includes('hands.mjs'))?.trim())}
 finally{i.bindings.reset('auto');w.dispose();total++}
}
await test('bar casts immediately even if held',{startSpells:[fire]},({events,tick,down,up})=>{
 down('Digit1');tick();assert.equal(events.length,1);tick(65);up('Digit1');tick();assert.equal(events.length,1);
});
await test('short deck taps fire exactly once including a same-frame pair',D,({events,tick,down,up,tap,S})=>{
 tap('Digit1');assert.equal(events.length,1);assert(S.deck[0].drawing);
 down('Digit2');tick(11);assert.equal(events.length,1);up('Digit2');tick(2);assert.equal(events.length,2);
 tick(50);assert(S.deck.every(c=>!c.drawing));
});
for(const hz of [30,60,120])await test('hold to keep at '+hz+' Hz',D,({down,up,S,events,tick,tap})=>{
 down('Digit1');tick(Math.round(hz*.4)-1,hz);assert(!S.current.pinned);assert.equal(events.length,0);
 tick(1,hz);assert(S.current.pinned);tick(hz,hz);up('Digit1');tick();
 assert.equal(events.length,0);assert.equal(S.costOf(),27);tap('Digit1');assert.equal(S.mana,73);
 assert.equal(S.current.id,fire);assert(!S.current.drawing);
 down('Digit1');tick(30);up('Digit1');tick(60);assert(!S.current.pinned);assert.equal(events.length,1);
});
await test('custom key keeps the second card and old key loses ownership',D,({down,up,tick,i,S,tap,events})=>{
 assert(i.bindings.assign('spell2','KeyY',{context:'foot',slot:'a'}).ok);
 tap('Digit2');assert.equal(events.length,0);
 down('KeyY');tick(25);up('KeyY');tick(2);assert.equal(S.selected,1);assert(S.deck[1].pinned);assert.equal(events.length,0);
});
await test('blur cancels a held number or overcast without charging for either',D,({down,tick,i,events,S})=>{
 for(const key of ['KeyF','Digit1']){down(key);tick(12);i.simulateBlur();tick(40);assert.equal(events.length,0,key)}
 assert.equal(S.mana,100);assert(!S.current.pinned);assert(!S.charge);
});
await test('overcast applies once and never repeats on release',{startSpells:[fire]},({down,tick,up,events,S})=>{
 down('KeyF');tick(59);assert.equal(events.length,0);tick();assert.equal(events.length,1);assert(events[0].overcast);assert.equal(S.mana,64);
 tick(40);up('KeyF');tick(4);assert.equal(events.length,1);
});
await test('a short cast works without overcast',{startSpells:[fire],overcast:false},({down,tick,up,events,S})=>{
 down('KeyF');tick();assert.equal(events.length,1);tick(78);up('KeyF');tick();assert.equal(S.mana,82);
});
await test('the host does not return a stale spell',D,({down,up,tap,tick,events,w,S})=>{
 down('KeyF');tick(5);down('ShiftLeft');tap('KeyE');up('ShiftLeft');tick(3);
 assert(w.borrow.host);up('KeyF');tick(60);tap('KeyE');tick(6);assert(!w.borrow.host);
 assert.equal(events.length,0);assert.equal(S.mana,100);
},true);
await test('Input snapshots replay card holds, old short snapshots still fire',D,({i,tick,S,events})=>{
 i.simulateKey('Digit1',true);i.poll();const frame=i.snapshot();i.simulateBlur();
 for(let j=0;j<28;j++){i.feed(frame.map((x,k)=>k===6&&j?-1:x));tick()}
 i.feed([]);tick();assert(S.current.pinned);assert.equal(events.length,0);
 i.feed([0,0,0,0,0,0,0]);tick();assert.equal(events.length,1);
});
await test('record and play a kept card and a quick cast',D,({w,S,down,up,tick,tap})=>{
 const sim=w.sim;sim.record();down('Digit1');tick(26);up('Digit1');tick(2);tap('Digit1');tick(3);
 assert(S.current.pinned);assert.equal(S.mana,73);
 const rec=sim.stopRecording();w.restart();
 sim.play(rec);tick(rec.frames.length);
 const T=w.ctx.spells;assert(T.current.pinned);assert.equal(T.mana,73);
});
for(const id of [mark,door])for(const mode of ['bar','deck'])await test(id+' free return via '+mode,{
 spellMode:mode,handSize:1,startSpells:[id,fire],openingSpell:id,spellRules:{[id]:{mana:29}}
},({S,p,events,tick,tap,down,up})=>{
 const start=p.pos.clone();tap('KeyF');assert.equal(events.length,1);assert.equal(S.mana,71);
 if(id===mark){down('KeyW');tick(30);up('KeyW')}
 tick(78);assert(p.pos.distanceTo(start)>2,'outward distance');
 assert.equal(S.current.id,id);assert.equal(S.costOf(),0);
 S.mana=0;assert.equal(S.why(),null);S.freeNext=1;S.attune={el:'light',n:1};tap('KeyF');tick(2);
 assert.equal(events.length,2);assert.equal(S.freeNext,1);assert.equal(S.attune?.n,1);
 assert.equal(S.mana,0);assert(p.pos.distanceTo(start)<.28,'returned to mark');
 if(mode==='deck'){tick(40);assert.equal(S.current.id,fire)}
});
for(const id of [mark,door])await test(id+' expires and releases its hand slot',{
 spellMode:'deck',handSize:1,startDeck:[id,fire],openingSpell:id,
},({S,tick,tap})=>{
 tap('KeyF');tick(86);assert.equal(S.current.id,id);tick(620);assert.equal(S.current.id,fire);
 assert.equal(S.discard[0].id,id);
});
console.log('Hands',total-failed,'of',total,'passed');if(failed)process.exitCode=1;
