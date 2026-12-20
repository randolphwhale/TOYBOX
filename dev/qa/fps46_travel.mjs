// node dev/qa/fps46_travel.mjs --out ../shares
// Test the same workshop level via share code and a standalone file.
// All six hits use the real controller. No teleport, spawn or signal writes.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {engine,makeWorld,opt} from './lib.mjs';
import {exportLevel,exportFile,readShare,canonLevel} from '../../src/core/share/index.js';
import {signalTour,stations,tourRoute} from './fps46_course.mjs';

const {registry}=await engine();
const level=signalTour(),out=opt('out',''),levels=[];
await registry.ensureFor(level);
const {code,env}=await exportLevel(level);
const file=await exportFile(env,{compact:false});
for(const text of [code,new TextEncoder().encode(file.text)]){
 const data=await readShare(text);
 assert.equal(data.kind,'level');assert.deepEqual(data.unknown,{});assert.deepEqual(data.warnings,[]);
 assert(canonLevel(level)===canonLevel(data.level),'unchanged parts and stand settings');
 levels.push(data.level);
}
if(out){
 mkdirSync(out,{recursive:true});writeFileSync(join(out,file.name),file.text);
}
console.log('code + file',file.name,level.parts.length,'parts,',code.length,'characters');
let attempts=0,passed=0;
for(const hz of [60,30,20,120])for(const profile of ['keys','kbm']){
 attempts++;
 const source=(hz<60)===(profile==='kbm')?1:0;
 const w=await makeWorld(structuredClone(levels[source])),i=w.input,e=w.ctx.equipment,p=w.player;
 const mouse=profile==='kbm';
 try{
  i.bindings.reset(profile);i.testPointerLock=mouse;
  const seen=new Set(),fired=new Map();
  for(const s of stations)for(const key of ['Gate','Bell','Stock']){
   const ch=s.name+key;
   w.signals.on(ch,on=>{if(on)fired.set(ch,1+(fired.get(ch)||0))});
  }
  let frames=0;
  for(const [raw,n,label] of tourRoute()){
   const key=mouse&&raw==='Backslash'?'Backquote':raw;
   const shot=mouse&&key==='Slash',look=mouse&&key.startsWith('Arrow');
   const hold=on=>{
    if(shot)i.simulateMouse(0,on);
    else if(look){if(on)i.simulateMouseMove(key==='ArrowLeft'?-139:139,0)}
    else if(key)i.simulateKey(key,on);
   };
   hold(true);
   // Keep the two opposite turn lengths equal even at 30 Hz. Rounding
   // a cumulative clock could give one held key an extra video frame.
   for(let t=0;t<Math.max(1,Math.round(n*hz/60));t++){
    w.update(1/hz);frames++;
    assert(!p.dead&&!w._pErr&&!w.entities.some(a=>a._errd),'live player and world');
    assert(!w.game.wound&&p.pos.y>=-.1);
    if(e.active)seen.add(e.active);
   }
   hold(false);
   if(label&&process.env.TRACE_RANGE)console.log(hz,profile,label,p.pos.toArray().map(v=>v.toFixed(2)).join(' '),
    w.ctx.firstPerson.yaw.toFixed(3),e.active,e.clip(e.active),e.ammo(e.active),p.loadout.reloadT.toFixed(3));
   if(label==='Aurora-timing')assert.equal(p.loadout._fam?.perfectClip,2,'rail timing bonus');
  }
  assert(w.game.finished&&w.ctx.firstPerson.active,'goal in first person');
  assert.equal(w.game.coins,27);assert.equal(fired.size,9);
  for(const count of fired.values())assert.equal(count,1,'one rising edge');
  assert.deepEqual([...seen],stations.map(s=>'gallery_'+s.gun));
  console.log('PASS',hz,profile,source?'file':'code',frames,'steps, 27 coins, all bells and caches');
  passed++;
 }catch(error){
  console.log('FAIL',hz,profile,error.stack.slice(0,300));
 }finally{w.dispose()}
}
console.log(passed,'of',attempts,'routes');
if(passed!==attempts)process.exitCode=1;
