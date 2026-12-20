// Reuse one actual GameRunner, input and World, including the real 1.1s win
// transition. The headless host normally replaces this with a synchronous stub.
import {openGame} from './lib_game.mjs';
import {setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const id='w1-c4',G=await openGame('tb-unboxing',{fresh:true,unlockAll:true,quiet:false});
const r=G.runner;
delete r._onWin;
G.travel(id);
const w=G.world(),p=G.hero(),i=w._ownInput;
setInput(w,i);
G.app.restartPlay=()=>{w.restart();r.attachWorld(w)};
const tick=(count=1)=>G.frames(count);
const k=(key,on=true)=>i.simulateKey(key,on);
const card=()=>new Promise(ready=>setTimeout(ready,1140));
const clears=()=>G.save.data.stats?.clears||0;
function ready(label,extra=0){
  assert.equal(r.phase,'play');assert(!w.game.finished&&i.enabled&&!r._clearHold);
  assert.equal(w._sys.post.filter(v=>v.name==='gamePersist').length,1);
  assert.equal(w.game.maxHearts,3+extra);
  assert.equal(w.ctx.gameInfo.levelId,id);
  assert.equal(w.input,i);assert.equal(r.run.world,w);
  tick(10);
  assert(!i.move.x&&!i.move.z&&!i.jump.held&&!i.action.pressed&&!p.dead&&p.grounded);
  assert(Math.abs(p.pos.z+3)<1e-4);
  console.log(label,'neutral at',p.pos.toArray(),'hearts',w.game.hearts,'banked',G.save.stars(id),'clears',clears());
}
async function complete(pass){
 const at=[18.6,25.2,31.3,37.3,43.3,49.3,62,80,86];
 let hold=0,steps=30,jumps=[];
 const start=p.pos.z;
 k('KeyW');tick(30);
 console.log('run',pass,'first half second',p.state,p.pos.z-start,'m',i.move,'enabled',i.enabled);
 assert(p.pos.z-start>3.4&&i.enabled&&i.move.z===1);
 for(;steps<1000&&!p.dead&&r.phase==='play';steps++){
  if(hold&&!--hold)k('Space',false);
  if(!hold&&at.length&&p.pos.z>=at[0]&&p.grounded){k('Space');at.shift();hold=21;jumps.push(steps+11)}
  tick();
 }
 assert.equal(r.phase,'clear');assert(w.game.finished&&!i.enabled&&p.pos.z>96&&!at.length);
 assert(!w.game.win({force:true}));k('KeyW',false);k('Space',false);
 console.log('course',pass,{jumps,steps,finish:p.pos.z,stars:w.game.stars,coins:w.game.coins});
 await card();
 assert.equal(clears(),pass);assert(r.lastClear?.buttons.includes('replay')&&!i.enabled);
 assert(G.save.isCleared(id)&&G.save.isGot(id,'w1-c4-fast'));
 // A press under the card must not turn into a move, jump or interact on replay.
 k('KeyD');k('Space');k('KeyE');
 r._afterClear('replay',id);
 ready('replay '+pass);
 k('KeyD',false);k('Space',false);k('KeyE',false);
}
try{
 ready('first start');
 await complete(1);
 const stars=G.save.stars(id),best=G.save.best(id);
 await complete(2);
 assert.equal(G.save.stars(id),stars);assert.equal(G.save.best(id)?.time,best?.time);
 k('KeyD');tick(19);k('KeyD',false);k('Space');tick(5);
 assert(i.enabled&&p.pos.x< -1.5&&!p.grounded&&p.vel.y>3);k('Space',false);
 console.log('fresh strafe and jump',p.state,p.pos.toArray());
 // Use synthetic results only for ordering/ownership of interrupted transitions.
 r.game.options.assist={extraHearts:2};G.save.setAssist(true);
 for(let j=0;j<3;j++){
  assert(w.game.win({force:true}));assert(!i.enabled&&r._clearHold);
  w.restart();if(j%2)r.attachWorld(w);ready('mid-fanfare restart '+j,2);
 }
 await card();assert.equal(clears(),2);assert.equal(r.phase,'play');
 const fresh=G.save.data.stats.deaths||0;
 w.events.emit('playerDied',{});assert.equal(G.save.data.stats.deaths,fresh+1);
 i.enabled=false;assert(w.game.win({force:true}));w.restart();assert(!i.enabled);
 i.enabled=true;assert(w.game.win({force:true}));r.dispose();assert(i.enabled);
 await card();assert.equal(clears(),2);assert.equal(r.phase,'off');
 console.log('PASS replay40 two full runs, two replays, direct retry, delayed callback cancellation, assist, death, save and disposal');
}finally{G.close()}
