// Read the distributable lesson and song. Replay the actual player through
// each mechanism with fixed simulation ticks, varying frame and audio state.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {engine} from './lib.mjs';
import {gardenFile,songFile,gardenLevel} from './musicGarden48.mjs';
import {readShare} from '../../src/core/share/index.js';
import {sfx} from '../../src/audio/Sfx.js';
import {beatGuide} from '../../src/editor/music/NoteTools.js';
import {inspectScore} from '../../src/audio/scoreImport.js';
import {MUSIC_VOICES} from '../../src/audio/musicEngine.js';
import {clockImpact} from '../../src/editor/MusicEntry.js';
const {World,kit,registry,THREE}=await engine();
const {level,warnings}=await readShare(readFileSync(gardenFile,'utf8'),{registry});
const song=JSON.parse(readFileSync(songFile,'utf8'));
assert.deepEqual(warnings,[]);
assert.deepEqual(song,level.ext.songs.garden);
assert.deepEqual(song,gardenLevel().ext.songs.garden);
assert.equal(inspectScore(song,MUSIC_VOICES).noteCount,221);
await registry.ensureFor(level);
const impact=clockImpact(level,registry);
assert.ok(impact.affected.includes('Beat Spikes')&&impact.affected.includes('Beat Blocks')&&impact.affected.includes('Melody Lock'));
assert.ok(level.parts.every(p=>registry.getDef(p.type)));
console.log('PASS two separate portable files, 221 notes. Clock impact',impact.affected);

function open(mode,source=level){
  const audio=mode==='no service'?{play(){},setListener(){}}:sfx;
  const w=new World(structuredClone(source),{
    scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(60,16/9,.1,600),dom:null,
    registry,kit,sfx:audio,particles:{burst(){},clear(){}},hud:null,env:null,onExit(){}
  });
  w.fixedStep=true;
  return w;
}
async function run(mode){
  const source=structuredClone(level);
  if(mode==='changed notes'){
    const melody=source.ext.songs.garden.tracks[0].notes;
    for(const n of melody)n.pitch-=6;
    melody[0].step+=1;melody[0].tick+=120;
  }
  sfx.setMuted(mode==='muted');
  const w=open(mode,source);
  try{
    const ctx=w.ctx,trace=[],keys=[],cues=[];
    const part=id=>w.byId.get(id),red=part('red'),blue=part('blue'),thorns=part('thorn'),bridge=part('drumsBridge'),door=part('gate');
    assert.equal(ctx.beat.bpm,112);
    if(mode!=='no service')assert.equal(ctx.music.track,'song:garden');
    ctx.events.on('musicCue',e=>cues.push(e.name));
    ctx.events.on('note',e=>keys.push(e.deg));
    const mix={drums:false,queued:false,inside:false,leaving:false};
    let warning=0,onsets=0,wasUp=false;
    w.registerSystem({update(){
      const f=ctx.beat.beats;
      const hurt=!!thorns._up;
      const peek=thorns.refs.spikes.visible&&!hurt;
      assert.equal(peek,thorns.phase.warn);
      if(thorns.phase.hot)assert.equal(thorns.refs.spikes.scale.y,1);
      if(peek)warning++;
      if(hurt&&!wasUp)onsets++;
      wasUp=hurt;
      trace.push([
        Math.round(f*1e6),+red.colliders[0].enabled,+blue.colliders[0].enabled,
        +hurt,Math.round(thorns.refs.spikes.scale.y*10000),bridge.on,
        +bridge.colliders[0].enabled,+bridge.colliders[1].enabled
      ]);
    }},{name:'trace',phase:'post'});
    let step=0;
    const commands=new Map([
      [200,['KeyW',true]],
      [418,['Space',true]],[460,['Space',false]],
      [575,['Space',true]],[617,['Space',false]],
      [737,['Space',true]],[779,['Space',false]]
    ]);
    let frames=0;
    while(step<950&&!w.game.finished&&!w.game.deaths){
      if(commands.has(step))w.input.simulateKey(...commands.get(step));
      if(mode==='interrupted'&&step===415){
        // Simulate loss of foreground. No World frames, no synthetic catch-up.
        const now=ctx.time,len=trace.length;
        await new Promise(r=>setTimeout(r,170));
        assert.equal(ctx.time,now);assert.equal(trace.length,len);
      }
      const chunk=mode==='busy'?[5,4,5,3,1,5][frames%6]:1;
      let n=1;while(n<chunk&&!commands.has(step+n))n++;
      w.update(n/100);
      step+=n;frames++;
      if(ctx.music){
        const state=ctx.music.source();
        if(ctx.music.layers.intensity>.99)mix.drums=true;
        if(state.pending==='glass')mix.queued=true;
        if(state.layers.Glasshouse===1)mix.inside=true;
        if(mix.inside&&!state.layers.Glasshouse)mix.leaving=true;
      }
    }
    const line={mode,frames,ticks:trace.length,coins:w.game.coins,finished:w.game.finished,
      hearts:w.game.hearts,deaths:w.game.deaths,gate:door.open,warning,onsets,cues};
    console.log(JSON.stringify(line));
    assert.equal(line.finished,true);assert.equal(line.gate,true);
    assert.equal(line.coins,20);assert.equal(line.deaths,0);assert.equal(line.hearts,3);
    assert.ok(warning>10&&onsets>=4);
    assert.ok(!w._pErr&&!w.entities.some(e=>e._errd));
    assert.deepEqual(keys,[0,1,2,3,4,5,6,7,8,9]);
    if(ctx.music){
      assert.deepEqual(cues,['Garden gate','Window']);
      assert.ok(Object.values(mix).every(Boolean));
    }
    let changed=false;
    for(const [beat,r,b,h,,set,A,B] of trace){
      const n=Math.floor(beat/1e6);
      assert.equal(r,+beatGuide(red.part,n));
      assert.equal(b,+beatGuide(blue.part,n));
      assert.equal(h,+beatGuide(thorns.part,n));
      assert.equal(A,+(set==='A'));assert.equal(B,+(set==='B'));
      // At an exact floating-point boundary Carnival uses the raw beat.
      if(beat%1000000!==0)assert.equal(A,+beatGuide(bridge.part,n,'A'));
      if(A!==trace[0][6])changed=true;
    }
    assert.ok(changed);
    return trace;
  }finally{w.dispose();sfx.setMuted(false)}
}
const reference=await run('muted');
for(const mode of ['unavailable','busy','interrupted','changed notes','no service']){
  const rows=await run(mode);
  assert.ok(rows.length>=800);
  assert.deepEqual(rows.slice(0,800),reference.slice(0,800));
}
console.log('PASS 800 shared 100 Hz simulation ticks identical for two beat blocks, Carnival drum collisions, spike extension and clock across six runs');
