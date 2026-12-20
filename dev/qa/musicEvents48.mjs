import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Events} from '../../src/core/Events.js';
import {kit} from '../../src/gfx/meshkit.js';
import fun from '../../src/franchises/_base/fun.js';
import {attachWorld,slipstream} from '../../src/audio/director.js';
import {director,normalizeCutscene} from '../../src/systems/director.js';
import {capturedCall,petCall} from '../../src/audio/petCall.js';

const parts=new Map(fun.map(p=>[p.id,p]));
const signals=[],events=new Events(),point=new Vector3();
const ctx={
  time:0,kit,events,
  level:{parts:[],settings:{musicTrack:'meadow',bpm:120,petCalls:true,petNightTheme:'dungeon',petRainTheme:'town'}},
  player:{pos:point},
  battle:{active:false},
  game:{hearts:1,maxHearts:3},
  signals:{set:(ch,value)=>signals.push([ch,value])},
  registry:{getDef:type=>parts.get(type)},
  world:{addCollider:(desc,e)=>e.colliders.push({desc,enabled:true})}
};
const sim=attachWorld(ctx);
const make=(type,props)=>parts.get(type).create({id:type,type,pos:[0,0,0],props},ctx);
const lock=(props={})=>make('fun_melody_lock',{playHint:false,...props});
const note=(deg,beat,pos=point)=>{
  ctx.time=beat/2;
  events.emit('note',{deg,pos});
};
const classic=lock();
for(const [i,d] of [5,7,3,4].entries())note(d,i*15);
assert.equal(classic.open,true);assert.deepEqual(signals.pop(),['A',true]);classic.dispose();

const timed=lock({rhythm:'1 0.5 1.5',tolerance:.16,channel:'G',stayOpen:false});
assert.equal(timed.gems.length,4);
assert.ok(timed.gems[2].position.x-timed.gems[1].position.x<timed.gems[3].position.x-timed.gems[2].position.x);
const paint=b=>{ctx.time=b/2;timed.update(1/60,ctx);assert.ok(!timed._errd)};
note(0,0,new Vector3(20,0,0));assert.equal(timed.prog,0);
note(0,0);paint(.2);assert.equal(timed.cursor.visible,true);assert.equal(timed.cursor.scale.x,1);
note(2,.31);assert.equal(timed.prog,0);assert.ok(timed.wrongT>0);
note(0,1);paint(1.99);assert.ok(timed.cursor.scale.x>1);paint(2.17);assert.equal(timed.prog,0);
note(0,3);note(2,4.16);note(3,4.5);note(4,6.12);
assert.equal(timed.open,true);assert.deepEqual(signals.pop(),['G',true]);
for(let i=0;i<30;i++)paint(6.12+i/30);
assert.equal(timed.colliders[0].enabled,false);assert.equal(timed.cursor.visible,false);
timed.onSignal('G',false);
for(let i=0;i<30;i++)paint(7.12+i/30);
assert.equal(timed.open,false);assert.equal(timed.colliders[0].enabled,true);
const demo=lock({rhythm:'1 .5 1.5',playHint:true});
let sent=0;const off=events.on('note',()=>sent++);
for(let i=0;i<300;i++){ctx.time=i/60;demo.update(1/60,ctx);timed.update(1/60,ctx)}
assert.equal(demo._errd,undefined);assert.equal(demo.hintI,-1);
assert.equal(sent,0);assert.equal(timed.open,false);
assert.deepEqual(demo.gems.map(g=>g.scale.x),[1,1,1,1]);
off();demo.dispose();timed.dispose();
note(0,11);assert.equal(timed.prog,0);
console.log('PASS real Melody Lock, legacy untimed notes, timing edges, visual cursor, colliders, reset, silent-event hint and disposal');

const owner=()=>ctx.music.source().owner,track=()=>ctx.music.source().requested;
const old=make('fun_jukebox',{}),current=make('fun_jukebox',{});
old.apply('town',false);current.apply('town',false);old.dispose();
assert.equal(track(),'town');assert.equal(owner(),'rule');
ctx.music.set('star',{sync:'bar'});current.dispose();
assert.equal(track(),'meadow');assert.equal(ctx.music.source().pending,'star');
ctx.time=6;sim.frameUpdate(1/60);assert.equal(track(),'star');
const first=ctx.music.scene('race'),second=ctx.music.scene('race');
first();assert.equal(track(),'race');second();assert.equal(track(),'star');
const movie=director(ctx);
const cs=normalizeCutscene({tracks:[{kind:'sound',items:[
  {at:0,kind:'music',value:'town',duringScene:true},
  {at:1,kind:'silence',duringScene:true},{at:2,kind:'sfx',value:'click'}
]}]});
assert.equal(cs.sounds[0].duringScene,true);
for(const exit of ['skip','end','reset']){
  assert.ok(movie._begin(cs,{letterbox:false}));
  movie._sound(cs.sounds[0]);assert.equal(owner(),'script');assert.equal(track(),'town');
  ctx.battle.active=true;sim.frameUpdate(.01);assert.equal(track(),'town');
  movie._sound(cs.sounds[1]);assert.equal(track(),'silence');
  ctx.music.set('race');assert.equal(track(),'silence');
  if(exit==='reset')movie.reset();else movie.stop(exit==='skip');
  assert.equal(track(),'battle');
  ctx.clock={phase:'night'};sim.frameUpdate(.01);assert.equal(track(),'dungeon');
  ctx.weather={kind:'rain'};sim.frameUpdate(.01);assert.equal(track(),'town');
  ctx.battle.active=false;events.emit('battleEnd',{});assert.equal(track(),'race');
  ctx.weather=null;ctx.clock=null;
}
movie._sound({kind:'music',value:'star'});movie.reset();assert.equal(track(),'star');
console.log('PASS two jukebox owners, same-song replacement, pending rule and temporal scene music over battle on skip, end and reset');

const pet={species:'starter',nickname:'Chime',call:[-2,5,7,10]};
const party=[pet];
ctx.kits={battle:{store:{party},training:{call:()=>[0,4,7,0]},walker:()=>pet},mode:{combo:{n:6}}};
assert.deepEqual(petCall(pet,ctx.kits.battle),pet.call);
assert.deepEqual(petCall({species:'old'},ctx.kits.battle),[0,4,7,0]);
assert.deepEqual(petCall({species:'old'}),petCall({species:'old',call:[0,999,0,0]}));
events.emit('petBefriended',{how:'starter',rec:pet});
const score=capturedCall();
assert.deepEqual(score.tracks[0].notes.map(n=>n.pitch),pet.call);
score.tracks[0].notes[0].pitch=99;
assert.equal(capturedCall().tracks[0].notes[0].pitch,pet.call[0]);
events.emit('petFoundItem',{rec:pet});events.emit('battleStart',{spec:{trainer:true}});
const racer=z=>({handle:{speed:20,pos:new Vector3(0,0,z),yaw:0}});
const a=racer(2),b=racer(6);ctx.race={playerRec:a,racers:[a,b]};
assert.equal(slipstream(ctx),1);b.handle.pos.x=4;assert.equal(slipstream(ctx),0);
b.handle.pos.x=0;b.handle.yaw=Math.PI;assert.equal(slipstream(ctx),0);b.handle.yaw=0;
ctx.level.settings.lapSync='bar';ctx.time=6.1;
events.emit('kartRace',{type:'finalLap',who:'player',place:1});
const mix=()=>{sim.frameUpdate(.01);return ctx.music.source().mix};
assert.equal(mix().finalLap,0);
assert.deepEqual([mix().leading,mix().draft,mix().health,mix().pet,mix().combo],[1,1,1,1,.75]);
events.emit('kartRace',{type:'finish',who:'player'});ctx.time=8.1;assert.equal(mix().finalLap,0);
events.emit('kartRace',{type:'finalLap',who:'player'});ctx.time=10;assert.equal(mix().finalLap,1);
sim.dispose();events.emit('petBefriended',{how:'starter',rec:{species:'new'}});
assert.equal(capturedCall().name,score.name);
console.log('PASS pet capture and fallback, rain before night, slipstream, health, combo and last-lap cancellation on finish');
