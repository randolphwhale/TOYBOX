import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import {showMakerPins} from '../../src/gfx/makerPins.js';
const {registry,kit}=await engine();
const gp=await import('../../src/game/GameProject.js');
await registry.ensureAll();
const level={name:'Guides',version:1,settings:{},parts:['start','firefly_swarm','motion_anchor','kt_ai_hint','water_sea','star_blast_doors','star_zero_g_zone'].map((type,i)=>({type,id:type,pos:[i*8,0,0],scale:type==='star_blast_doors'?[3,3,3]:[1,1,1],props:{always:true}}))};
for(const allow of [true,false,undefined]){
 const g=gp.makeGame({title:'Guides',options:{allowMakerPins:allow},levels:{one:level}});
 const restored=await gp.importGameCode(await gp.exportGameCode(g));assert.equal(restored.options.allowMakerPins,!!allow);
}
const w=await makeWorld(level);
for(let i=0;i<2;i++){
 for(const on of [false,true,false,true]){
  showMakerPins(w,on);
  for(let j=0;j<45;j++){
   w.update(1/60);
   const gate=w.byId.get('star_blast_doors');
   for(const [k,door] of gate.refs.doors.entries())assert.ok(Math.abs(door.position.y*3+gate.pos.y-gate.handle(k*4+3).y0)<.001);
  }
  for(const k of ['firefly_swarm','motion_anchor','kt_ai_hint','water_sea','star_zero_g_zone']){
   const e=w.byId.get(k);assert.ok(e?._makerGuides?.length,k);
   assert.ok(e._makerGuides.every(m=>m.visible===on),k);
  }
  const ff=w.byId.get('firefly_swarm');assert.equal(ff.pts.visible,true);
 }
 w.restart();
}
w.dispose();console.log('PASS game code on, off and legacy defaults, helper visibility, restart, lit swarm and four moving panel collider heights at 3x');
