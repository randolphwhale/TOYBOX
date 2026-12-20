import {openGame} from './lib_game.mjs';
import {setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const G=await openGame('tb-unboxing',{fresh:true,unlockAll:true,quiet:false});
const r=G.runner;
delete r._onWin;
G.travel('w1-c4');
const w=G.world(),p=G.hero(),i=w._ownInput;
setInput(w,i);
G.app.restartPlay=()=>{w.restart();r.attachWorld(w)};
let n=0;
const tick=(count=1)=>{while(count-->0){G.step();n++;}};
const k=(key,on=true)=>i.simulateKey(key,on);
try{
 tick(10);
 let hold=0,last='',start;
 const at=[18.6,25.2,31.3,37.3,43.3,49.3,62,80,86];
 k('KeyW');start=p.pos.clone();
 for(let f=0;f<1000&&!p.dead&&r.phase==='play';f++){
  if(hold&&!--hold)k('Space',false);
  if(!hold&&at.length&&p.pos.z>=at[0]&&p.grounded){k('Space');at.shift();hold=21}
  tick();
  if(last!==p.state||n%60===0)console.log(n,p.state,...p.pos.toArray().map(q=>+q.toFixed(2)),...p.vel.toArray().map(q=>+q.toFixed(1)),i.enabled,r.phase,w.game.stars);
  last=p.state;
 }
 assert.equal(r.phase,'clear');k('KeyW',false);k('Space',false);
 await new Promise(ready=>setTimeout(ready,1160));
 console.log('clear',r.phase,r.lastClear?.buttons,i.enabled);
 r._afterClear('replay','w1-c4');
 tick(10);k('KeyW');tick(30);
 console.log('replay',p.state,p.pos.toArray(),i.move,i.enabled,r.phase,w.game.finished);
 assert(p.pos.z-start.z>3.4&&i.enabled&&i.move.z===1);
}finally{G.close()}
