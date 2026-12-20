// The complete climb from a share file and a compact code. All inputs go
// to Input. No direct writes to positions, directions, collisions or state.
import {engine,makeWorld,opt} from './lib.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {signalHill} from './climbing/signalHill.mjs';
import {exportLevel,exportFile,readShare,canonLevel} from '../../src/core/share/index.js';
const {registry}=await engine(),level=signalHill();
await registry.ensureFor(level);
const {code,env}=await exportLevel(level);
const file=await exportFile(env,{compact:false});
const levels=[];
for(const bytes of [code,new TextEncoder().encode(file.text)]) {
 const item=await readShare(bytes);
 assert.equal(item.kind,'level');assert.deepEqual(item.unknown,{});assert.deepEqual(item.warnings,[]);
 assert(canonLevel(level)===canonLevel(item.level),'round trip changed data');
 levels.push(item.level);
}
const total=level.parts.filter(p=>p.type==='coin').length;
console.log(level.name,file.name,level.parts.length,'parts',total,'coins',code.length,'code chars');
const trace=!!process.env.TRACE;
let failures=0;
for(const hz of (process.env.HZ?[+process.env.HZ]:[20,30,60,120])){
 const w=await makeWorld(structuredClone(levels[hz===30||hz===60?1:0])),p=w.player,i=w.input,actions=[],moves=[];
 i.bindings.setScheme(hz===30||hz===120?'km':'th');
 let frame=0;
 const key=(code,on=true)=>{i.simulateKey(code,on);actions.push([frame,code,on])};
 const fmt=n=>+n.toFixed(3);
 const log=()=>[frame,p.state,p.pos.toArray().map(fmt),p.vel.toArray().map(fmt),p.climb?.side,w.game.coins].join(' ');
 const tick=()=>{
  const prev=p.state,coins=w.game.coins;
  w.update(1/hz);frame++;
  if(trace&&(prev!==p.state||coins!==w.game.coins||!(frame%(hz/2))))console.log(log());
  assert(!p.dead&&!w._pErr&&!w.entities.some(e=>e._errd),'death or script error');
 };
 const wait=(fn,sec=5)=>{let t=0;while(!fn()&&t++<hz*sec)tick();assert(fn(),'timed out '+fn)};
 const hold=n=>{for(let j=0;j<Math.round(n*hz);j++)tick()};
 w.ctx.events.on('playerMove',e=>moves.push(e.name));
 try{
  hold(.5);key('KeyW');wait(()=>p.state==='polePerch');
  hold(.25);key('Space');hold(.19);key('Space',false);
  wait(()=>p.state==='ladder');
  wait(()=>p.state==='net'&&p.pos.y>=14.00,6);key('KeyW',false);hold(.14);
  assert(p.climb.crossable,'no room to pass through the net');
  if(i.bindings.scheme==='km'){i.testPointerLock=true;i.simulateMouse(0,true);tick();i.simulateMouse(0,false)}
  else{key('Slash');tick();key('Slash',false)}
  wait(()=>p.climb?.side===1);hold(.18);
  key('Space');tick();key('KeyW');hold(.21);key('Space',false);
  wait(()=>p.grounded&&p.pos.z>7);wait(()=>p.pos.z>=13.3);key('Space');
  wait(()=>p.state==='climb');key('Space',false);
  wait(()=>w.game.finished);key('KeyW',false);
  console.log('Goal',hz,log(),moves.join(','),JSON.stringify(actions));
  assert.equal(w.game.coins,total,'missed coin');
  for(const move of ['poleTopJump','spin','climbLeap','ledgeVault'])assert(moves.includes(move),'missing '+move);
 }catch(e){failures++;console.error('FAIL',hz,e.message,log())}
 finally{i.simulateBlur();w.dispose()}
}
if(failures)process.exitCode=1;
else if(opt('out','')){
 fs.mkdirSync(opt('out'),{recursive:true});fs.writeFileSync(opt('out')+'/'+file.name,file.text);
}
