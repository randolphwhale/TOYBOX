// Actual world and bindings. Only the render gap is synthetic.
import assert from 'node:assert/strict';
import {pt,course} from './world.mjs';
import {makeWorld} from '../lib.mjs';
import {openModal} from '../../../src/input/uiStack.js';

const w=await makeWorld(course('A key through the kitchen door',[
  pt('r','home_room',[0,1,0],{name:'Kitchen',layout:'empty',furniture:'free'}),
  pt('a','home_f_base_floor_lamp',[0,1.2,-1]),
  pt('b','home_f_base_floor_lamp',[-2,1.2,-1]),
  pt('npc','npc_meadow_mole',[0,1,6],{radius:0}),
],[0,1.2,.2]));
const i=w.input,p=w.player,c=w.ctx,H=c.kits.home,D=H.decor;
const tick=(n=1)=>{while(n-->0)w.update(1/60)};
const key=(k,on=true)=>i.simulateKey(k,on);
const release=()=>{key('KeyB',false);key('KeyE',false);tick(2);};
function lag(k='KeyE',ms=700,hold=false){
  key(k);if(!hold)key(k,false);
  const l=i._latch[k==='KeyB'?'decorate':'action'];
  assert(l.down,'press edge');
  i._avgGap=17;i._lastPoll=performance.now()-ms-16;l.t=i._lastPoll+15;
}
const spot=(x,z=.2,y=1.2)=>{p.teleport([x,y,z],Math.PI);tick(15);};
function pressed(k='action'){
  i.poll();const edge=i[k].pressed;i.clearEdges();return edge;
}
try{
  i.bindings.reset('auto');tick(15);spot(0);
  const lamp=H.near;
  assert.equal(lamp.f.id,'base_floor_lamp');assert(lamp.on);
  lag('KeyB',3900,true);tick(4);assert(D.active&&p.isHeldBy('homeDecor'),'B held into Decorate');
  release();D.close();spot(0);assert.equal(H.near,lamp);
  lag('KeyB',500);tick(3);assert(!D.active,'released B');
  lag('KeyB',500,true);spot(0,9,1);assert(!D.active,'room changed');release();
  spot(0);const room=D.zoneAt(p.pos);lag('KeyB',400,true);room.ent.inactive=true;
  assert(!pressed('decorate'),'inactive room');room.ent.inactive=false;release();
  i.bindings.bind('decorate','KeyO',{context:'foot',slot:0});
  key('KeyO');i._lastPoll=performance.now()-1000;i._avgGap=16;
  i._latch.decorate.t=i._lastPoll+1;tick(1);assert(D.active,'remapped decorate');
  key('KeyO',false);D.close();i.bindings.reset('auto');tick(5);
  console.log('PASS held B through a 3.9 s hitch, release, room change, inactive room and remapping');
  spot(0);assert.equal(H.near,lamp);
  lag();tick(5);assert(!lamp.on,'tap the exact lamp once');
  lag('KeyE',1350);tick(3);assert(!lamp.on,'tap too old');
  lag('KeyE',3100,true);tick(2);assert(lamp.on,'held action');release();
  console.log('PASS tapped E through 700 ms, expired at 1350 ms, held for 3.1 s');
  lag('KeyE',500,true);spot(-2);release();assert.equal(H.near.f.id,lamp.f.id);
  assert(H.near!==lamp&&H.near.on&&lamp.on,'different lamp');
  spot(0);lag();const old=lamp.record;lamp.record=old.slice();
  assert(!pressed(),'replacement record');lamp.record=old;
  lag('KeyE',540,true);const target=lamp.ent;target.inactive=true;
  assert(!pressed(),'inactive');target.inactive=false;release();
  lag();const x=target.pos.x;target.pos.x+=.5;
  assert(!pressed(),'moved between frames');target.pos.x=x;
  lag('KeyE',500,true);p.hold('stage');assert(!pressed(),'new hold');p.release('stage');release();
  lag('KeyE',500,true);H.panelOpen='piano';assert(!pressed(),'piano owns input');H.panelOpen=null;release();
  lag('KeyE',500,true);const panel=openModal('test-home-menu',{block:true,pointer:false});
  tick(2);panel.close();release();assert(lamp.on,'press cancelled across modal');
  lag('KeyE',500,true);i.simulateBlur();tick(2);assert(lamp.on,'blur');release();
  lag('KeyB',500,true);c.paused=true;assert(!pressed('decorate'),'pause');c.paused=false;release();
  console.log('PASS lamp swap, replaced record, deactivation, hold, modal, piano, blur and pause');
  spot(0,7.15,1);
  assert.equal(c._npcHub.near?.part.id,'npc');
  lag();assert(pressed(),'NPC tap');
  lag();spot(0);assert(!c._npcHub.panel,'changing rooms cancelled tap');
  assert(H.near===lamp&&lamp.on,'no transfer from NPC to lamp');
  lag();tick(1);assert(!lamp.on);assert(!c._npcHub.panel);
  console.log('PASS NPC tap and transition to Home without transferring an interaction');
}finally{
  i.bindings.reset('auto');w.dispose();
}
