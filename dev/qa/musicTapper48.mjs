// Exercise both the score-derived chart and the mounted arcade simulation.
// Run with Node. musicWorld48 also drives these through real browser keys.
import assert from 'node:assert/strict';
import {freshScore,cleanScore,publishScore} from '../../src/audio/score.js';
import {inspectScore} from '../../src/audio/scoreImport.js';
import {gardenScore} from '../../src/editor/music/GardenScore.js';
import {compileChart,cabinetChart} from '../../src/audio/tapChart.js';
import {ArcadeMachine} from '../../src/ui/arcade/engine.js';
import {beatTapper,GAMES} from '../../src/ui/arcade/games.js';
import {wallet} from '../../src/ui/arcade/prizes.js';
import {medianTap,latency,cabinetDay,tournamentDate} from '../../src/ui/arcade/sessions.js';
import {openHomeCabinet} from '../../src/ui/arcade/home.js';
import {sfx} from '../../src/audio/Sfx.js';
import {engineState} from '../../src/audio/musicEngine.js';
import {engine} from './lib.mjs';
import {gardenLevel} from './musicGarden48.mjs';

const raw=cleanScore(freshScore('Clipped waltz'));
raw.bpm=120;raw.sig=3;raw.swing=.125;
raw.tapLane=raw.tracks[0].id;
Object.assign(raw.clips[0],{repeat:2,start:2,length:12,transpose:-2});
raw.tracks[0].mute=true;
raw.tracks[1].solo=true;
const stamp=(step,pitch,delay=0)=>({pattern:0,step,pitch,delay,length:1,velocity:.8});
raw.tracks[0].notes=[stamp(1,7),stamp(2,0),stamp(4,4,.25),stamp(9,2),stamp(16,2)];
const file=JSON.parse(JSON.stringify(publishScore(raw)));
inspectScore(file);
assert.equal(file.tapLane,raw.tapLane);
const waltz=compileChart(file);
assert.equal(waltz.sig,3);
assert.deepEqual(waltz.notes.map(n=>n.pitch),[-2,2,0,-2,2,0]);
assert.deepEqual(waltz.notes.map(n=>n.lane),[1,2,0,1,2,0]);
assert.deepEqual(waltz.notes.map(n=>n.tick),[0,300,840,1440,1740,2280]);
assert.equal(waltz.notes[0].t,1.5);
assert.equal(waltz.notes[3].t,3);
assert.equal(file.tracks[0].mute,true);
assert.throws(()=>inspectScore({...file,tapLane:'old'}),/missing/);
assert.throws(()=>compileChart({...file,tapLane:'old'}),/missing/);
assert.throws(()=>compileChart({...file,tracks:{}}),/missing/);
assert.throws(()=>compileChart({...file,tracks:Array(13).fill(file.tracks[0])}),/12 lanes/);
for(const [notes,issue] of [
  [[],/at least one/],[[stamp(2,2),stamp(2,4)],/cannot be pressed/],
  [[stamp(2,1),stamp(2,1,.25)],/Spread/]
]){
  const other=structuredClone(file);other.tracks[0].notes=notes;
  assert.throws(()=>compileChart(other),issue);
}
const s=gardenScore(),level={settings:{musicTrack:'song:a'},ext:{songs:{a:s}}};
const {chart}=cabinetChart(level,'@level');
assert.equal(chart.maximum,22700);
assert.equal(chart.notes.length,68);assert.equal(chart.instrument.voice,'drum');
assert.deepEqual(cabinetChart(level,'song:a').chart,chart);
assert.deepEqual(cabinetChart(level,'a').chart,chart);
assert.equal(cabinetChart(level,'').chart,null);
assert.ok(cabinetChart(level,'missing').error);
assert.equal(new Set(chart.notes.map(n=>n.lane)).size,3);
assert.equal(openHomeCabinet({level},{song:'@level'}),null);
console.log('PASS marked lane, mute and solo, concert pitch, three-beat count-in, swing, fractional taps, clipped repeats, errors, 68-tap original');

const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)
},configurable:true});
const save={active:true,data:{},writes:0,commit(){this.writes++}};
const day='2028-02-29';
const cfg={clock:{calendar:{date:day}}};
let over=0,goals=0;
const opts={chart,chartKey:'a',board:'Glasshouse',save,tournament:day,practicePercent:75,
  tapOffset:-10,medals:true,target:1400,onTarget:()=>goals++,onOver:()=>over++,today:()=>cabinetDay(cfg)};
const m=new ArcadeMachine([beatTapper],opts);
assert.equal(medianTap([0,1,2]),null);
assert.equal(medianTap([-240,49,51,53,51,49,170,48]),50);
assert.equal(tournamentDate({tournament:'2027-02-29'}),'');
assert.equal(cabinetDay({clock:{preview:true}}),'');
m.update(.3,{down:true});assert.equal(m.mode,'records');
m.update(.19,{a:true});assert.equal(m.mode,'calibration');
for(let i=1;i<=530;i++)m.update(.01,{a:i>=150&&i%50===7});
assert.deepEqual(m.sync.samples,Array(8).fill(70));
m.update(.01,{a:true});assert.equal(m.mode,'records');
assert.equal(latency(),70);assert.equal(m.api.offset,.06);
m.update(.2,{up:true});assert.equal(m.mode,'title');
console.log('PASS visual and audible calibration state, eight simulated +70 ms taps, -10 ms cabinet, device persistence');

function perform(machine,drive=null){
  assert.equal(machine.mode,'play');
  const order=machine.s.notes.map(n=>[n.lane,n.t]);
  const dt=.01,rate=machine.practice?machine.practiceRate:1;
  let ticks=0,i=0;
  while(machine.mode==='play'&&++ticks<6000){
    const p={};
    while(i<order.length&&order[i][1]+machine.api.offset<=machine.s.time+dt*rate){
      p[['left','a','right'][order[i++][0]]]=true;
    }
    if(drive)drive(dt,p);
    else machine.update(dt,p);
  }
  assert.equal(machine.mode,'over');assert.equal(machine.complete,true);
  assert.equal(machine.s.combo,order.length);assert.equal(machine.s.judge,'PERFECT');
  assert.ok(machine.s.notes.every(n=>n.hit===1));
  return {ticks,order,score:machine.score};
}
m.start();
cfg.clock.calendar.date='2028-03-01'; // date changes during that run
const ranked=perform(m),eventKey=m.board();
assert.equal(ranked.score,chart.maximum);
assert.equal(eventKey,'beat_tapper|board:Glasshouse|event:'+day);
assert.equal(save.data.arcadeBest[eventKey],ranked.score);
assert.equal(wallet(save).earned,3);assert.equal(over,1);assert.equal(goals,1);
m.update(.25,{up:true});assert.equal(m.practice,true);
assert.equal(m.api.offset,.045);
m.update(.3,{a:true});
const practice=perform(m);
assert.deepEqual(practice.order,ranked.order);assert.equal(practice.score,ranked.score);
assert.ok(Math.abs(practice.ticks*.75-ranked.ticks)<2);
assert.match(m.board(),/rehearse:0.75/);
assert.equal(wallet(save).earned,3);assert.equal(over,1);assert.equal(goals,1);
m.update(.25,{up:true});m.start();perform(m);
assert.equal(m.board(),'beat_tapper|board:Glasshouse');
assert.equal(wallet(save).earned,3);assert.equal(over,2);assert.equal(goals,2);
assert.equal(save.writes,3);
const other=new ArcadeMachine([beatTapper],{...opts,chartKey:'b'});
assert.equal(other.hiscore(),ranked.score);
other.start();perform(other);assert.equal(save.writes,3);
const isolated=new ArcadeMachine([beatTapper],{...opts,board:''});
assert.equal(isolated.hiscore(),0);
assert.ok(chart.notes.every(n=>n.hit==null));
const original=new ArcadeMachine(GAMES);
original.gi=GAMES.indexOf(beatTapper);original.start();
assert.equal(original.s.notes.length,48);assert.equal(original.board(),'beat_tapper');
console.log('PASS timed ranked and 75% rehearsal',ranked.ticks,practice.ticks,'ticks.',ranked.score,'points, independent dated and named boards, one ticket payout, stock song intact');

const {World,registry,kit,THREE}=await engine();
const worldLevel=gardenLevel();
await registry.ensureFor(worldLevel);
const w=new World(worldLevel,{scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(60,16/9,.1,600),
  dom:null,registry,kit,sfx,particles:{burst(){},clear(){}},hud:null,env:null,onExit(){}});
try{
  const cab=w.byId.get('cabinet');
  assert.ok(cab?.mountable);
  for(const id of ['fun_arcade_beat_tapper','fun_arcade_multi']){
    const limit=registry.getDef(id).props.target;
    assert.deepEqual(limit.soft,[0,5000]);
    assert.ok(limit.max>=chart.maximum&&limit.hard[1]>=2048*400);
  }
  assert.equal(registry.getDef('fun_arcade_hop_lane').props.target.max,5000);
  assert.equal(typeof w.ctx.music.openHomeCabinet,'function');
  assert.equal(w.ctx.music.openHomeCabinet(w.ctx,{song:'@level'}),null);
  const before=engineState.suppress;
  const tick=n=>{for(let j=0;j<n;j++)w.update(1/60)};
  const key=(code,on)=>w.input.simulateKey(code,on);
  tick(120);
  key('KeyD',true);key('KeyW',true);tick(47);
  key('KeyD',false);key('KeyW',false);tick(8);
  key('KeyE',true);tick(1);key('KeyE',false);tick(30);
  assert.equal(w.player.mounted,cab);
  assert.equal(engineState.suppress,before+1);
  const drive=(dt,p)=>cab.drive({move:{x:p.left?-1:p.right?1:0,z:0},jump:{pressed:p.a}},dt);
  for(let k=0;k<30;k++)drive(.01,{});
  drive(.01,{a:true});
  const mounted=perform(cab.machine,drive);
  assert.equal(mounted.score,ranked.score);
  assert.equal(w.ctx.signals.get('H'),true);
  w.player.dismount(true);
  assert.equal(engineState.suppress,before);
  w.player.mount(cab);
}finally{w.dispose()}
assert.equal(engineState.suppress,0);
console.log('PASS mounted cabinet drive, 68 perfect hits, H signal, dismount and level shutdown release music');
