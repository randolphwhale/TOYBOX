// Music Room and in-world cue timing, independent of a browser and sound device.
import assert from 'node:assert/strict';
import {Events} from '../../src/core/Events.js';
import {createRules} from '../../src/logic/Rules.js';
import {attachWorld} from '../../src/audio/director.js';
import {cleanScore,freshScore,compileScore,scoreMidi,publishScore,remix} from '../../src/audio/score.js';
import {importMidi,cueTimes} from '../../src/audio/songFile.js';
import {inspectScore} from '../../src/audio/scoreImport.js';
import {arrangementSize,playbackSpan,sequenceIndex,cueAtOrAfter,stepTick,noteTicks} from '../../src/audio/arrangement.js';
import {TRACKS,TRACK_LIST,MUSIC_VOICES,engineState,resolveTrack,registerSongs} from '../../src/audio/musicEngine.js';
import {musicPlayers} from '../../src/audio/musicPlayers.js';
import {voiceBank,rememberVoice,rideGain,laneMix} from '../../src/audio/voiceBank.js';
import {classicScore} from '../../src/audio/classicSong.js';
import {boundary,createZoneDirector,fadeDuration,sectionStep,zoneSchedule} from '../../src/audio/zoneDirector.js';
import {zoneFromPart} from '../../src/audio/zoneMix.js';
import {gardenScore} from '../../src/editor/music/GardenScore.js';
import {acceptGuide,answers,arrange,beatGuide,duration,guideNotes,meter,pasteNotes,setTick,transform,writeAnswer} from '../../src/editor/music/NoteTools.js';
import logic from '../../src/parts/logic_parts.js';
import {calendarInfo,civilDay} from '../../src/systems/calendar.js';
import {clockImpact} from '../../src/editor/MusicEntry.js';
import {ruleRefs,brokenRefs} from '../../src/editor/rulesView.js';

const assertClose=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,x+' != '+y);
const validate=s=>inspectScore(s,MUSIC_VOICES);
const score=gardenScore(),g=validate(score),wire=publishScore(score);
assert.deepEqual(g.warnings,[]);
assert.deepEqual(validate(JSON.parse(JSON.stringify(wire))).score,score);
assert.ok(g.noteCount>=100);
for(const tr of TRACK_LIST){
  const copy=remix(TRACKS[tr.id]);
  assert.ok(validate(cleanScore(copy)).noteCount>0,tr.id);
}
console.log('PASS Clockwork Garden',g.noteCount,'authored notes,',TRACK_LIST.length,'editable built-in arrangements');

const basic=cleanScore(freshScore('Seams'));
basic.bpm=120;
const melody=basic.tracks[0],drums=basic.tracks.at(-1);
const note=(step,pitch=0,length=2,pattern=0)=>({pattern,pitch,step,length,delay:0,velocity:.8});
melody.notes.push(note(0),note(0,4),note(0,7),...[480,640,800].map(t=>duration(setTick(note(0,9),t,32),160)),note(31,7,6));
drums.notes.push(setTick(note(8,1),999,32));
basic.markers=[{id:'rise',name:'Rise',pattern:0,step:0,channel:'A'},{id:'fall',name:'Fall',pattern:0,step:16,channel:''}];
const raw=publishScore(basic);
assert.equal(raw.ppq,480);
assert.deepEqual(raw.tracks[0].notes.map(n=>n.tick),[0,0,0,480,640,800,3720]);
assert.equal(raw.tracks.at(-1).notes[0].tick,999);
assert.deepEqual(validate(raw).score,basic);
const pure=structuredClone(raw);
for(const t of pure.tracks)for(const n of t.notes){delete n.step;delete n.delay;delete n.length}
assert.deepEqual(validate(pure).score,basic);
const back=importMidi(scoreMidi(basic),'Seams');
assert.equal(back.noteCount,8);
assert.deepEqual(back.score.tracks.flatMap(t=>t.notes.map(stepTick)).sort((a,b)=>a-b),[0,0,0,480,640,800,999,3720]);
const linked=structuredClone(basic);
linked.tracks[0].gainMap.push({pattern:0,step:4,value:.6});
const index=arrange(linked,0,'link');
assert.deepEqual(linked.order,[0,0]);
Object.assign(linked.clips[index],{start:4,length:16,repeat:2,transpose:3});
linked.loop={from:linked.clips[index].id,to:linked.clips[index].id};
const before=compileScore(linked);
assert.equal(arrangementSize(before),64);
assert.equal(before.steps[32][0].pitch,12);
assert.equal(before.steps[36][0].pitch,1);
assert.deepEqual(playbackSpan(before,'loop'),[32,64]);
const clipId=linked.clips[index].id;
arrange(linked,index,'unlink');
const after=compileScore(linked);
assert.equal(after.loop.from,clipId);
assert.deepEqual(after.steps.map(s=>s.map(({pattern,...n})=>n)),before.steps.map(s=>s.map(({pattern,...n})=>n)));
assert.equal(linked.tracks[0].gainMap.length,2);
assert.equal(new Set(linked.markers.map(m=>m.id)).size,4);
assert.throws(()=>arrange(linked,index,'split',6),/repeats/);
linked.clips[index].repeat=1;
const split=arrange(linked,index,'split',8);
assert.equal(split,2);assert.equal(linked.loop.to,linked.clips[2].id);
assert.deepEqual(linked.clips.slice(1).map(c=>[c.start,c.length]),[[4,4],[8,12]]);
assert.equal(arrange(linked,2,'move',-1),1);
assert.equal(arrange(linked,1,'remove'),0);
assert.equal(linked.loop,undefined);
assert.throws(()=>meter(linked,3),/25/);
const shorter=cleanScore(freshScore());meter(shorter,3);
assert.equal(shorter.clips[0].length,24);meter(shorter,4);
assert.equal(shorter.clips[0].length,32);
console.log('PASS 480 PPQ and MIDI chord, triplet, late snare, sustained notes, cue IDs, link, unlink, split, move, remove, meter');

const phrase=[note(4,2),note(6,4),note(10,9)];
transform(phrase,'invert',0,32);
assert.deepEqual(phrase.map(n=>n.pitch),[10,8,3]);
transform(phrase,'reverse',0,32);assert.deepEqual(phrase.map(n=>n.step),[10,8,4]);
transform(phrase,'nudge',15,32);assert.equal(stepTick(phrase[0]),1215);
transform(phrase,'quantize',120,32);assert.equal(stepTick(phrase[0]),1200);
transform(phrase,'gate',.75,32);assert.equal(noteTicks(phrase[0]),180);
const target={notes:[]};pasteNotes(phrase,12,2,target,32);
assert.deepEqual(target.notes.map(n=>n.step),[18,16,12]);
assert.throws(()=>pasteNotes(phrase,31,2,target,32),/earlier/);
assert.equal(target.notes.length,3);
assert.throws(()=>transform(phrase,'transpose',60,32),/C8/);
assert.deepEqual(phrase.map(n=>n.pitch),[10,8,3]);
const reply=answers(melody,0,4,0);
assert.equal(reply.length,3);
assert.equal(reply[1].notes.at(-1).pitch%12,0);
assert.deepEqual(reply[0].notes.map(n=>stepTick(n)-1920),[0,0,0,480,640,800]);
assert.equal(answers(melody,0,4,1)[2].fill[0].step,12);
const work=structuredClone(basic);
writeAnswer(work,0,0,0,reply[2]);
assert.equal(work.tracks.at(-1).notes.length,5);
const guides=guideNotes(melody,0,4);
assert.equal(guides[0].kind,'Bass');assert.equal(guides[1].kind,'Chord');
assert.equal(acceptGuide(work,guides[1]),true);assert.equal(acceptGuide(work,guides[1]),false);
assert.ok(validate(work).noteCount>validate(basic).noteCount);
assert.equal(beatGuide({type:'ch_beat_flame'},2),true);
assert.equal(beatGuide({type:'ch_beat_spikes'},2),false);
assert.equal(beatGuide({type:'ch_beat_red',props:{offset:-1}},0),false);
assert.equal(beatGuide({type:'ch_beat_yellow',props:{offset:1}},1),true);
console.log('PASS note transforms, explicit quantization, edited answers, ghost accompaniment, beat block offsets');

const bad=[
 s=>s.version=9,s=>s.ppq=960,s=>s.sig=2,s=>s.swing=Infinity,s=>s.tracks[0].voice='x'.repeat(65),
 s=>s.tracks=Array(13).fill(s.tracks[0]),s=>s.order=Array(33).fill(0),s=>s.clips[0].start=1,
 s=>s.clips[0].repeat=33,s=>s.tracks[0].pan=NaN,s=>s.tracks[0].pads=[5],
 s=>s.tracks[0].notes[0].pitch=-37,s=>s.tracks[0].notes=Array(4097).fill(s.tracks[0].notes[0]),
 s=>s.tracks[0].notes[0].tick++,s=>s.tracks[0].notes[0].ticks=0,s=>s.tracks[2].notes=[null],
 s=>s.tracks[0].notes[0].length=1e9,s=>s.tracks[0].notes[0].velocity=0,s=>s.tracks[0].notes[0].slide=99,
 s=>s.markers[1].id=s.markers[0].id,s=>s.markers[1].step=s.markers[0].step,
 s=>s.loop={from:'none',to:'other'},s=>s.tracks[0].notes=Array(129).fill(s.tracks[0].notes[0])
];
for(const edit of bad){const s=structuredClone(raw);edit(s);assert.throws(()=>validate(s),undefined,String(edit))}
const partial=structuredClone(raw);
partial.tracks[0].voice='missing';
assert.match(validate(partial).warnings[0],/marimba/);
const tooLong=structuredClone(linked);
tooLong.clips[0].repeat=32;
assert.throws(()=>validate(tooLong),/64 bars/);
const legacy={name:'Old cassette',bpm:124,sig:3,tracks:[{voice:'bell',steps:[0,1,2,null]}]};
assert.deepEqual(registerSongs({legacy,basic}),['song:legacy','song:basic']);
assert.equal(resolveTrack('legacy'),'song:legacy');assert.equal(TRACKS['song:legacy'].song.len,4);
const oldSong={name:'Accordion walk',sig:3,bpm:132,swing:.12,scale:'major',root:-2,
  tracks:[{voice:'synth',steps:[1,null,'-',-1,{n:7,len:2},'']},{voice:'drum',steps:[-1,1,2,3,4,5]},
    {voice:'bass',octave:-1,steps:[{n:0,len:3}]}]};
const original=structuredClone(oldSong),copy=classicScore(oldSong),playable=compileScore(copy);
assert.deepEqual(oldSong,original);
assert.deepEqual(copy.tracks.map(t=>t.voice),['saw_lead','drum','sub']);
assert.equal(playable.steps.length,12);assert.equal(playable.sig,3);assert.equal(playable.swing,.12);
assert.deepEqual(copy.tracks[0].notes.map(n=>[n.step,n.pitch,n.length]),[[0,0,2],[6,-3,2],[8,10,4]]);
assert.equal(copy.tracks[1].notes[0].pitch,7);assert.equal(copy.tracks[2].notes[0].pitch,-14);
assert.equal(copy.tracks[2].octave,-1);assert.equal(validate(copy).noteCount,10);
const long=classicScore({...oldSong,bars:3});
assert.equal(compileScore(long).steps.length,36);assert.equal(long.tracks[0].notes[1].step,18);
assert.ok(Math.abs(long.tracks[0].notes[1].delay-.24)<1/120);
assert.throws(()=>classicScore({...oldSong,bars:120}),/64 bars/);
assert.throws(()=>classicScore({...oldSong,tracks:Array(7).fill(oldSong.tracks[0])}),/six lanes/);
const oldMap=clockImpact({settings:{musicTrack:'tape'},ext:{songs:{tape:oldSong}},parts:[]});
assert.deepEqual([oldMap.bpm,oldMap.sig],[132,3]);
assert.equal(clockImpact({settings:{},parts:[{type:'ch_beat_red'}]}).fit,true);
assert.equal(clockImpact({settings:{},parts:[]}).fit,false);
console.log('PASS',bad.length+1,'invalid or oversized scores rejected, missing patch warning, pre-piano-roll song and tempo advisory');
const song=structuredClone(basic);
song.order=[1,0,2];
song.clips=[{id:'intro',start:0,length:4,repeat:1,transpose:0},{id:'loop',start:0,length:8,repeat:2,transpose:0},
 {id:'outro',start:0,length:4,repeat:1,transpose:0}];
song.loop={from:'loop',to:'loop'};
song.markers.push({id:'pre',name:'Pickup',pattern:1,step:0,channel:''},{id:'end',name:'Ending',pattern:2,step:0,channel:'C'});
const compiled=compileScore(song);
assert.deepEqual(compiled.cues.map(c=>c.index),[0,4,12,20]);
assert.deepEqual([0,3,4,12,19,20,35,36,37].map(i=>sequenceIndex(compiled,i)),[0,3,4,12,19,4,19,4,5]);
assert.equal(sectionStep({musicPosition:'marker',musicTo:'Rise'},null,compiled),4);
assert.equal(sectionStep({musicPosition:'marker',musicTo:'missing'},null,compiled),null);
assert.equal(sectionStep({musicPosition:'resume'},null,compiled,37),37);
assert.equal(sequenceIndex(compiled,sectionStep({musicPosition:'resume'},null,compiled,37)),5);
assert.equal(sectionStep(null,{musicLeave:'restart'}),0);
assert.equal(sectionStep(null,{musicLeave:'continue'}),null);
assert.equal(cueAtOrAfter(compiled,'Rise',13),20);
assert.equal(cueAtOrAfter(compiled,'Pickup',1),null);
assert.equal(cueAtOrAfter(compiled,'Ending',0),null);
assert.equal(cueAtOrAfter(compiled,'rise',12),12);
assert.equal(boundary('marker','Rise',{beats:4,sig:4},compiled),5);
assert.equal(boundary('marker','missing',{beats:4.5,sig:4},compiled),8);
const level={settings:{music:false,musicTrack:'song:loop',victoryTheme:'town'},parts:[],ext:{songs:{loop:song}}};
assert.deepEqual(cueTimes(level).map(c=>c.sec),[0,.5,1.5]);
const events=new Events(),fired=[],pulses=[],changes=[];
const ctx={level,events,time:0,player:{pos:{x:20,y:1,z:0}},entities:[],signals:{pulse:k=>pulses.push(k)}};
events.on('musicCue',cue=>fired.push(cue));
events.on('music',command=>changes.push(command));
const sim=attachWorld(ctx);
ctx.rules=createRules(ctx);
const rule={id:'second',when:{on:'musicCue',group:'Rise',occurrence:2},once:false,
  then:[{do:'music',value:'song:loop',beats:1,fade:0},{do:'music',value:'intensity',intensity:.6}]};
const result=ctx.rules.compile([rule]);
assert.ok(result.ok);assert.deepEqual(result.warnings,[]);
assert.deepEqual(ctx.rules.get('second').missing,[]);
assert.deepEqual(ruleRefs(rule),[]);assert.deepEqual(brokenRefs(rule,[],null),[]);
assert.equal(ruleRefs({when:{on:'hit',group:'Rock'}})[0].ref,'Rock');
const frame=(t,dt=.016)=>{
  ctx.time=t;sim.update();sim.frameUpdate(dt);ctx.rules?.update?.(dt);
};
for(let i=0;i<360;i++){frame(i/60);sim.update()}
assert.deepEqual(fired.map(c=>c.name),['Pickup','Rise','Rise','Rise','Rise','Rise','Rise']);
assert.deepEqual(fired.map(c=>c.occurrence),[1,1,2,1,2,1,2]);
assert.deepEqual(fired.map(c=>c.time),[0,.5,1.5,2.5,3.5,4.5,5.5]);
assert.equal(new Set(fired.map(c=>c.id)).size,2);
assert.equal(ctx.rules.get('second').fired,3);
assert.equal(ctx.rules.stats.loops,0);
assert.deepEqual(pulses,Array(6).fill('A'));
assert.equal(ctx.music.layers.intensity,.6);
assert.equal(changes.length,6);
assert.equal(ctx.music.source().owner,'rule');
ctx.rules.run({do:'music',value:'release'});frame(6);
assert.equal(ctx.music.layers.intensity,0);
assert.equal(ctx.music.source().owner,'level');
ctx.rules.dispose();ctx.rules=null;
console.log('PASS muted simulation, intro once, coda excluded, 6 cue pulses, 3 second-occurrence rules, no same-tick re-entry');

const create=(id,x,scale,props)=>logic.find(d=>d.id==='trigger_zone').create(
  {id,type:'trigger_zone',pos:[x,0,0],scale:[scale,1,scale],props},ctx);
const gate=create('gate',0,2,{musicLayer:1,musicFeather:2,musicFade:0,musicExit:0});
const glass=create('glass',0,1,{musicStem:'Glasshouse',musicSync:'bar',musicExitSync:'now',musicFade:0,musicExit:0});
const amber=create('amber',0,2,{musicCue:'dungeon',musicFade:0,musicExit:0});
const beta=create('beta',0,1,{musicCue:'cosy',musicFade:0,musicExit:0});
const alpha=create('alpha',0,1,{musicCue:'town',musicFade:0,musicExit:0});
const rain=create('snow',0,2,{musicCue:'frost',musicTime:'night',musicSchedule:'winter friday 18-06',musicPriority:3,musicFade:0});
const night={phase:'night',hours:22,calendar:calendarInfo(civilDay('2026-12-18'),{})};
assert.equal(zoneSchedule(rain.part.props,night,'clear'),true);
ctx.clock={...night,phase:'day'};
const move=(x,t)=>{ctx.player.pos.x=x;frame(t);return ctx.music.source()};
assert.equal(move(3,6.1).zone,'amber');assertClose(ctx.music.layers.intensity,.5);
assert.equal(move(0,6.2).zone,'alpha');
assert.equal(ctx.music.track,'town');
assert.deepEqual(ctx.music.source().lower,['beta','amber']);
assert.equal(ctx.music.source().pending,'glass');
assert.equal(ctx.music.source().beat,16);
move(3,6.9);move(3,8.1);
assert.equal(ctx.music.source().layers.Glasshouse,undefined);
move(0,8.3);move(0,10);
assert.equal(ctx.music.source().layers.Glasshouse,1);
ctx.clock=night;frame(10.1);
assert.equal(ctx.music.track,'frost');
ctx.clock={...night,calendar:{...night.calendar,season:'autumn'}};frame(10.2);
assert.equal(ctx.music.track,'town');
assert.equal(ctx.beat.bpm,120);
ctx.music.set('boss',{sync:'bar'});assert.equal(ctx.music.source().pending,'boss');
ctx.music.set('cosy',{fade:0,beats:1});assert.equal(ctx.music.track,'cosy');
ctx.battle={active:true};frame(10.25);assert.equal(ctx.music.source().owner,'battle');
ctx.music.set('star',{scripted:true});assert.equal(ctx.music.track,'star');
ctx.music.release();assert.equal(ctx.music.track,'battle');
move(20,11);ctx.battle.active=false;frame(11.1);
assert.equal(ctx.music.track,'song:loop');assert.deepEqual(ctx.music.source().layers,{});
frame(13);assert.equal(ctx.music.track,'song:loop');
for(let i=0;i<24;i++)assert.equal(move(i%2?20:0,13.1+i*.1).owner,i%2?'level':'zone');
ctx.events.emit('bossbar',{visible:true});assert.equal(ctx.music.track,'boss');
ctx.events.emit('bossbar',{visible:false});assert.equal(ctx.music.track,'song:loop');
move(0,16);assert.equal(ctx.music.track,'town');
ctx.events.emit('playerDied');assert.equal(ctx.music.track,'song:loop');
move(20,16.1);ctx.events.emit('respawn');frame(16.2);assert.equal(ctx.music.track,'song:loop');
ctx.music.set('silence',{fade:0});frame(16.3);assert.equal(ctx.music.source().volume,0);
ctx.music.set('auto',{fade:0});frame(16.4);assert.equal(ctx.music.source().volume,1);
ctx.music.set('battle',{scripted:true});
ctx.events.emit('win');assert.equal(ctx.music.track,'town');assert.equal(ctx.music.source().owner,'victory');
for(const z of [gate,glass,amber,alpha,beta,rain])z.dispose();
sim.dispose();
assert.equal(ctx.music.set('frost'),null);
const restart={level,time:0,events:new Events()};
const sys=attachWorld(restart);assert.equal(restart.music.track,'song:loop');
events.emit('bossbar',{visible:true});assert.equal(restart.music.track,'song:loop');
sys.dispose();
console.log('PASS 6 real trigger volumes, priority, queued exit, 24 edge crossings, seasonal veto, release, script, battle, silence, boss, death, victory and restart');

const zone=zoneFromPart({id:'wait',type:'trigger_zone',pos:[0,0,0],scale:[1,1,1],
  props:{musicCue:'boss',musicDirection:'front',musicStay:.5,musicMargin:.4,musicFadeUnit:'beats',musicFade:2,musicExit:4,musicFilter:1000}});
const state=createZoneDirector();
const sample=(z,t,dt=.25)=>state.sample([zone],{x:0,y:1,z},{clock:{beats:t*2,bpm:120,sig:4},time:t,dt,resolve:resolveTrack});
assert.equal(fadeDuration(zone.part.props,true,120),1);
assert.equal(fadeDuration(zone.part.props,false,120),2);
sample(-4,0);assert.equal(sample(-1.9,.1).waiting[0]?.stay,true);
assert.equal(sample(0,.59).active.length,0);
assert.equal(sample(0,.6).active.length,1);
assert.ok(sample(0,.7).filter<18000);
assert.equal(sample(2.25,.8).active.length,1);assert.equal(sample(2.5,.9).active.length,0);
assert.equal(sample(1.9,1).active.length,0);
assert.equal(sample(1.3,2).active.length,0);
assert.equal(sample(1.8,2.2).active.length,0);
assert.equal(sample(1.9,3).active.length,0,'Turning inside a zone is not a fresh entry from the front');
console.log('PASS directional transit, minimum stay, exit hysteresis and low-pass fade');

const checkBank=voiceBank(),out=checkBank.bind({});
const calls=[];
for(const t of [0,1,2])rememberVoice(out,{stop:v=>calls.push([t,v]),disconnect(){}},t);
checkBank.cancel(1.5,0,true);assert.equal(checkBank.size,2);
checkBank.cancel(1.75,.25);assert.equal(checkBank.size,0);
assert.deepEqual(calls,[[2,1.5],[0,2],[1,2]]);
const param=value=>({value,ramps:[],cancelScheduledValues(){this.ramps.length=0},setValueAtTime(){},linearRampToValueAtTime(value,time){this.ramps.push([value,time])}});
const a=param(1),b=param(0);
rideGain(a,0,0,0,2,true);rideGain(b,0,0,1,2,true);
for(let i=0;i<16;i++)assertClose(a.ramps[i][0]**2+b.ramps[i][0]**2,1);
assertClose(b.ramps.at(-1)[1],2);
assert.equal(laneMix(score.tracks[0],{areas:{Glasshouse:.2}}),.8);
assert.equal(laneMix(score.tracks[1],{areas:{Glasshouse:.2}}),.2);
assert.equal(engineState.decks.length,0);
console.log('PASS 16 equal-power envelope points, correlated layers, future-only and full bank cancellation');

{
  const source=zoneFromPart({id:'courtyard',pos:[0,0,0],scale:[1,1,1],
    props:{musicCue:'town',musicSpatial:true,musicStay:.3,musicSync:'bar',musicExitSync:'now'}});
  const manager=createZoneDirector();
  const sample=(x,time)=>manager.sample([source],{x,y:1,z:0},{
    time,dt:.016,resolve:resolveTrack,clock:{beats:time*2,bpm:120,sig:4}
  });
  assert.equal(sample(0,.1).waiting[0].stay,true);
  assert.equal(sample(0,.5).waiting[0].at,4);
  assert.equal(sample(5,1).speakers.length,0);
  assert.equal(sample(0,1.5).waiting[0].stay,true);
  assert.equal(sample(0,1.9).waiting[0].at,4);
  const on=sample(0,2.1);
  assert.equal(on.speakers[0].zone,source);
  assert.equal(on.entered[0],source);
  assert.equal(on.winner,undefined);
  const off=sample(5,2.2);
  assert.equal(off.speakers.length,0);
  assert.equal(off.left[0],source);
  console.log('PASS positional cues wait, cancel, enter on the level bar and release without changing the theme');
}

for(const cap of [1,4]){
  const pool=musicPlayers(cap);
  let created=0,stopped=0;
  const spawn=()=>{
    created++;
    const end=()=>{stopped++};
    end.place=(gain,pan,seconds,power)=>{
      assert.equal(gain,0);
      assert.equal(pan,.4);
      assert.equal(seconds,12);
      assert.equal(power,cap===1);
    };
    return {end,pan:.4,level:1};
  };
  const leave=()=>pool.keep(new Set(),()=>12,cap===1);
  const initial=pool.take(0,'track',spawn);
  for(let i=0;i<200;i++){
    leave();
    assert.equal(pool.size,1);
    assert.equal(pool.take(0,'track',spawn),initial);
  }
  assert.deepEqual(pool.stats(),{starts:1,returns:200,active:1,fading:0});
  leave();
  assert.notEqual(pool.take(0,'different',spawn),initial);
  assert.equal(stopped,1);
  for(let i=1;i<=24;i++){
    leave();
    pool.take(i,'track',spawn);
    assert.equal(pool.size,Math.min(i,cap)+1);
  }
  assert.equal(pool.stats().fading,cap);
  pool.clear();pool.clear();
  assert.equal(pool.size,0);assert.equal(stopped,created);
}
console.log('PASS 400 fade reversals reuse the same player, track replacement, one outgoing theme and four fading speakers maximum');
