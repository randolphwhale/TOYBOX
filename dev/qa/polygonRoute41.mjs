// Test the actual file downloaded by polygonStudio41, with a second receiver
// (the Node gameplay engine) and varied jump timings at 60 ticks per second.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {engine,makeWorld} from './lib.mjs';
import {readShare} from '../../src/core/share/index.js';
const {registry}=await engine();
const path=process.argv[2]||'docs/qa/release/build41/polygon/mothlight-lane.level.toybox';
const {level}=await readShare(readFileSync(path,'utf8'),{registry});
await registry.ensureFor(level);
assert.equal(level.name,'Mothlight Lane');
assert.ok(level.parts.every(p=>registry.getDef(p.type)));
const lamps=level.parts.filter(p=>p.props?.$art?.name==='Harbour lamp');
const moths=level.parts.filter(p=>p.props?.$art?.name==='Moon moth');
const coins=level.parts.filter(p=>p.type==='coin').length;
assert.equal(coins,10);assert.equal(lamps.length,3);assert.equal(moths.length,2);
assert.equal(new Set(lamps.map(p=>p.props.$art.id)).size,1);
console.log(level.name,level.parts.length,'parts,',coins,'coins');
// Toggle an invisible solid under the player and one recoloured lamp. Other
// linked lamps keep their materials and the platform keeps its collision.
const lights=structuredClone(level),step=lights.parts.find(p=>p.props?.$art?.name==='Dawn steps');
const lamp=lights.parts.find(p=>p.id===lamps[1].id);
const reveal={channel:'Reveal',invisible:true,shadow:'on'};
for(const p of [step,lamp])p.props.$look={...p.props.$look,...reveal};
const signalWorld=await makeWorld(lights);
try{
 const stand=signalWorld.byId.get(step.id),lit=signalWorld.byId.get(lamp.id);
 const colours=e=>e.object3D.children.map(c=>c.material.color.getHexString());
 const others=lamps.filter(p=>p.id!==lamp.id).map(p=>signalWorld.byId.get(p.id));
 for(const on of [false,true,false]){
  signalWorld.signals.set('Reveal',on);
  for(let i=0;i<120;i++)signalWorld.update(1/60);
  const player=signalWorld.player;
  assert.ok(stand.colliders.length&&player.grounded&&Math.abs(player.pos.y-2)<.02);
  for(const e of [stand,lit])assert.ok(e.object3D.children.every(m=>m.material.colorWrite===on&&m.castShadow));
  assert.equal(colours(lit)[4],'ff7498');
  assert.deepEqual(others.map(e=>colours(e)[4]),['ffad55','46bfa8']);
  assert.ok(others.every(e=>e.object3D.children.every(m=>m.material.colorWrite)));
 }
 console.log('PASS hidden → visible → hidden with signal, solid step, no change to linked lamps');
}finally{signalWorld.dispose()}
async function run(jumps,check=false){
 const w=await makeWorld(level);
 try{
  if(check){
   const colours=lamps.map(p=>w.byId.get(p.id).object3D.children[4].material.color.getHexString());
   assert.deepEqual(colours,['ffad55','ff7498','46bfa8']);
   console.log('Three linked lamps, runtime glass colours',colours);
  }
  for(let i=0;i<120;i++)w.update(1/60);
  if(check){
   assert.ok(moths.every(p=>Math.abs(w.byId.get(p.id).pos.y-p.pos[1])>.03));
   console.log('Both moths moved from their authored positions');
  }
  assert.ok(w.player.grounded&&Math.abs(w.player.pos.y-2)<.02);
  w.input.simulateKey('KeyW',true);
  let i=0;
  for(;i<230&&!w.game.finished&&!w.game.deaths;i++){
   if(jumps.includes(i))w.input.simulateKey('Space',true);
   if(jumps.includes(i-25))w.input.simulateKey('Space',false);
   w.update(1/60);
  }
  return {win:w.game.finished,coins:w.game.coins,deaths:w.game.deaths,ticks:i};
 }finally{w.dispose()}
}
const fall=await run([],true),blocked=await run([58]);
console.log('No jump',fall,'one jump',blocked);
assert.ok(!fall.win&&fall.deaths===1);assert.ok(!blocked.win&&blocked.deaths===0);
const times=[111,114,117,120,123];
for(const one of [53,56,59,62,65]){
 const scores=[];
 for(const two of times){
  const r=await run([one,two]);
  assert.ok(r.win&&r.deaths===0,'Jump ticks '+one+' and '+two);scores.push(r.coins);
 }
 console.log('First jump',one,'second jumps',times,'coins',scores);
}
console.log('PASS downloaded level, moving and recoloured copies, first gap, last ledge and 25 jump pairs');
