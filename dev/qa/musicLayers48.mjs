import assert from 'node:assert/strict';
import {layerResponse,changeResponse,lowHealth} from '../../src/audio/layerResponse.js';
import {stableLayers,planAttacks,stampSpan} from '../../src/audio/stableLayers.js';
import {engineState} from '../../src/audio/musicEngine.js';
import {voiceBank} from '../../src/audio/voiceBank.js';
import {freshScore,compileScore,lane} from '../../src/audio/score.js';
import {attachWorld} from '../../src/audio/director.js';
import {Events} from '../../src/core/Events.js';
import {LevelStore} from '../../src/core/LevelStore.js';
import {SetExt,History} from '../../src/editor/History.js';
import {engine} from './lib.mjs';
await engine();
const {exportLevel,readShare}=await import('../../src/core/share/index.js');

const old={track:'cosy',bpm:96,songs:['legacy'],extra:{room:15}};
const defaults=layerResponse(old);
assert.deepEqual(defaults,{editable:true,speed:'run',health:'third',combo:8,dialogue:65,prerender:false});
for(const foreign of [null,[],42,{room:'legacy'},{room:null},{room:{}},{room:{version:2,health:'off',extra:'untouched'}}]){
  assert.equal(layerResponse(foreign).editable,false);
  assert.equal(layerResponse(foreign).health,'third');
  assert.equal(changeResponse(foreign,'health','off'),foreign);
}
const malformed={room:{version:1,speed:'__proto__',health:'auto',combo:Infinity,dialogue:-1,prerender:'false'}};
assert.deepEqual(layerResponse(malformed),defaults);
assert.equal(changeResponse(old,'__proto__',true),old);
for(const [mode,results] of Object.entries({last:[0,1,0,0],half:[0,1,1,1],third:[0,1,1,0],off:[0,0,0,0]})){
  assert.deepEqual([0,1,2,3].map(hearts=>lowHealth({health:mode},{hearts,maxHearts:6})),results);
}
const base={version:1,name:'Layer test',settings:{sky:'day'},parts:[{id:'1',pos:[0,0,0],rot:0,type:'start',props:{}}],ext:{music:old}};
const store=new LevelStore(base),history=new History(store);
for(const [key,value] of Object.entries({speed:'walk',health:'half',combo:3,dialogue:27,prerender:true})){
  const before=store.level.ext.music;
  history.push(new SetExt('music',before,changeResponse(before,key,value)));
}
const desired={...old,room:{version:1,speed:'walk',health:'half',combo:3,dialogue:27,prerender:true}};
assert.deepEqual(store.level.ext.music,desired);
for(let i=0;i<5;i++)history.undo();
assert.deepEqual(store.level.ext.music,old);
for(let i=0;i<5;i++)history.redo();
assert.deepEqual(store.level.ext.music,desired);
const sent=await exportLevel(store.level);
for(const input of [sent.json,sent.code]){
  const received=await readShare(input);
  assert.deepEqual(received.level.ext.music,desired);
}
assert.equal(changeResponse({...desired,room:{...desired.room,later:87}},'combo',8).room.later,87);
console.log('PASS original theme, BPM, unrelated keys, five undo and redo pairs, compact and JSON transfer and foreign versions');

function run(music){
  const game={combo:3,hearts:3,maxHearts:6};
  const ctx={time:0,events:new Events(),player:{pos:{x:0,y:1,z:0}},game,
    level:{...base,ext:{music}}};
  const sys=attachWorld(ctx);
  for(let i=0;i<65;i++){
    ctx.time=i/10;ctx.player.pos.x=i*.7;
    sys.update();sys.frameUpdate(.1);
  }
  const {health,combo}=engineState.inputs;
  const score={game,theme:ctx.music.level,bpm:ctx.beat.bpm,beats:ctx.beat.beats};
  const result={score,health,combo,speed:ctx.music.layers.speed,render:engineState.prerender};
  sys.dispose();
  assert.equal(engineState.prerender,false);
  return result;
}
const baseline=run(old),local=run(desired);
assert.deepEqual(local.score,baseline.score);
assert.equal(local.score.theme,'cosy');
assert.equal(baseline.combo,.375);assert.equal(local.combo,1);
assert.equal(baseline.health,0);assert.equal(local.health,1);
assert.equal(baseline.speed,0);assert.ok(local.speed>.84);
assert.equal(baseline.render,false);assert.equal(local.render,true);
console.log('PASS same beat, points and hearts with independent mix thresholds',JSON.stringify({baseline,local}));

const raw=freshScore('Palm Court');
raw.bpm=120;
raw.tracks=[lane('bell'),lane('marimba'),lane('drum'),lane('custom')];
raw.tracks[1].role='night';
raw.tracks[3].noise=.12;
raw.order=[0,0,0];
raw.clips=[0,0,5].map((transpose,i)=>({id:'c'+i,start:0,length:8,repeat:1,transpose}));
const note=(pitch,step=0,delay=0)=>({pattern:0,step,pitch,delay,length:2,velocity:1});
raw.tracks[0].notes=[note(0),note(4),note(7),note(0,0,.5),note(0,4),note(4,4),note(7,4)];
for(const l of raw.tracks.slice(1))l.notes=[note(5)];
const score=compileScore(raw);
const plan=await planAttacks(score,.125,48000);
assert.equal(plan.batches.length,4);
assert.equal(plan.batches[0].plays,4);assert.equal(plan.batches[0].notes.length,3);
assert.equal(plan.batches[0].strikes.length,2);
assert.ok(plan.batches.every(g=>g.lane.voice==='bell'));
assert.ok(stampSpan(lane('bell'),{length:32},.25)>12.8);
const dense=freshScore();
dense.tracks=Array.from({length:12},(_,i)=>{
  const l=lane('custom');
  l.notes=Array.from({length:320},(_,j)=>({...note(j%4+i,j%32,j/320),length:32,velocity:.1+j/400}));
  return l;
});
const large=await planAttacks(compileScore(dense),.25,96000);
assert.ok(large.frames*4<=12*1024*1024);
assert.ok(large.batches.reduce((n,g)=>n+g.notes.length,0)<=256);
console.log('PASS synchronized chords, late starts, transpositions, linked clips, adaptive, drum and breath exclusions, bounded high-rate memory',large.frames*4);

const unsupported=stableLayers(score,120,48000,()=>assert.fail());
await unsupported.ready;
assert.equal(unsupported.stats.state,'unavailable');
const original=globalThis.OfflineAudioContext;
try{
  const nodes=[];
  let starts=0,renders=0,printed=0;
  class Offline {
    constructor(channels,length){assert.equal(channels,1);this.length=length;starts++}
    createGain(){return {connect(){}}}
    async startRendering(){renders++;return {length:this.length}}
  }
  globalThis.OfflineAudioContext=Offline;
  const stamp=()=>printed++;
  const retired=stableLayers(score,120,48000,stamp);retired.dispose();
  const current=stableLayers(score,120,48000,stamp);
  await Promise.all([current.ready,retired.ready]);
  assert.deepEqual([starts,renders,printed],[1,1,8]);
  const bank=voiceBank(),out=bank.bind({context:{createBufferSource(){
    const node={connect(){},disconnect(){},start(...args){this.time=args},stop(at){this.end=at}};
    nodes.push(node);return node;
  }}});
  let direct=0;
  for(const n of score.steps[0]){
    if(!current.play(n,out,1+.125*n.delay))direct++;
  }
  assert.equal(direct,3);assert.equal(bank.size,2);
  assert.deepEqual(nodes.map(n=>n.time[0]),[1,1.0625]);
  bank.cancel(1.03,0,true);
  assert.equal(bank.size,1);assert.equal(nodes[1].end,1.03);
  bank.cancel(2);assert.equal(bank.size,0);
  current.dispose();assert.equal(current.stats.bytes,0);
  assert.equal(current.play(score.steps[0][0],out,0),false);
  globalThis.OfflineAudioContext=class{constructor(){throw Error('Render unavailable')}};
  const refused=stableLayers(score,120,48000,stamp);await refused.ready;
  assert.equal(refused.stats.state,'unavailable');assert.equal(refused.play(score.steps[0][0],out,1),false);
  console.log('PASS deferred and unavailable render, direct fallback, chord collapse, live late timing, cancellation and cleanup');
}finally{
  if(original)globalThis.OfflineAudioContext=original;
  else delete globalThis.OfflineAudioContext;
}
