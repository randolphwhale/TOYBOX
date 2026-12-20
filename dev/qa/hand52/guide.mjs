// On the first frame that actually says Swing, tap. Leave earlier frames alone.
import assert from 'node:assert/strict';
import {test,finish,part,bat,racket} from './core.mjs';
import {allWeapons} from '../../../src/systems/api.js';
import {isBat} from '../../../src/systems/gearTuning.js';

for(const {id} of allWeapons().filter(isBat))for(const first of [false,true]){
 await test((first?'first ':'free ')+id,id,({lo,events,p,dummy,fire,tick,tap})=>{
  const shot=fire(dummy(),{z:8,speed:12,t:.56});
  let seen=false,k=0;
  while(k++<40&&lo.batCue!=='swing'){tick();seen||=lo.batCue==='incoming';}
  assert(seen,'no lead');
  assert.equal(lo.batCue,'swing','no swing prompt');
  tap();tick(15);
  assert(shot.owner===p,'missed following cue');assert.equal(lo.batCue,'returned');
  assert.equal(events.filter(e=>e.name==='batted').length,1);
  tick(29);assert.equal(lo.batCue,'');
 },{first});
}
for(const hz of [20,30,60,120])for(const type of ['champ_tennis_shot','watch_pea','watch_tracer']){
 await test('cue '+hz+' '+type,bat,({lo,p,tick,tap,dummy,fire})=>{
  const s=fire(dummy(0,17),{type,z:14,t:.35});
  for(let k=0;lo.batCue!=='swing'&&k<hz;k++)tick();
  assert.equal(lo.batCue,'swing');tap();tick(Math.ceil(.24*hz));
  assert(s.owner===p,'missed following cue');
 },{hz,first:true});
}
for(const mode of ['disabled','wall','rear','outgoing','side','friendly','held','suspended','lodged','expired']){
 const extra=mode==='wall'?[part('block',[0,0,.82],[4,2.4,.12])]:[];
 await test('exclude '+mode,bat,({p,eq,lo,tick,tap,dummy,fire})=>{
  if(mode==='disabled'){eq.give(bat,{tune:{tuneReturns:true,batGuide:false}});tick();}
  const s=fire(mode==='friendly'?p:dummy(),{x:mode==='side'?3:0,z:mode==='rear'?-6:6,speed:12,v:[0,0,['rear','outgoing'].includes(mode)?1:-1]});
  if(mode==='held')p.hold('glass');
  if(mode==='lodged')s.stuckT=2;
  if(mode==='expired')s._done=true;
  for(let k=0;k<(mode==='disabled'?20:24);k++){
   if(mode==='suspended'){
    tick(5);assert(lo.batCue);
    lo.suspend();assert.equal(lo.batCue,'');break;
   }
   tick();assert(!lo.batCue,'unexpected '+lo.batCue);
  }
  if(mode==='disabled'){tap();tick(10);assert.equal(lo.batCue,'returned');}
 },{extra});
}
await test('swap clears guide',racket,({lo,tick,eq,dummy,fire})=>{
 fire(dummy(),{z:6,speed:12});tick(6);assert(lo.batCue);
 eq.give('gallery_pistol');tick(2);assert.equal(lo.batCue,'');
});
finish();
