import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {sampleLevel} from '../../src/sampleLevel.js';
import {suitFxStep} from '../../src/play/player/suitlook.js';
const {registry,THREE}=await engine();
for(const d of registry.allDefs())if(d.category==='powerups'){
  assert.ok(!/Action: (?:action\s*\(|function|undefined)/.test(d.description),d.id);
}
const level={version:1,name:'Snap',parts:sampleLevel.parts.slice(0,2),settings:{}};
const w=await makeWorld(level), p=w.player;
for(let i=0;i<10;i++)w.update(1/60);
p.giveSuit('gecko');
let grabbed=false;
const target={pos:p.pos.clone().addScaledVector(p.forward,3),collect(){grabbed=true}};
p.suitPick=()=>target;
assert.ok(p._suitAction(w.input,p._computeTuning()));
const m=p.model,L=m._lash;
suitFxStep(m,p,0.04);
const start=L.mesh.localToWorld(new THREE.Vector3(0,-0.5,0));
assert.ok(start.distanceTo(m.mouth.getWorldPosition(new THREE.Vector3()))<1e-5);
assert.ok(!grabbed);
for(let i=0;i<10;i++)w.update(1/60);
assert.ok(grabbed);
for(let i=0;i<15;i++)w.update(1/60);
assert.ok(!L.mesh.visible);
p.giveSuit('lilyhop');
const step=p.suit.def.step;
w.ctx.world.waterAt=()=>({surfaceY:1});
function skip(held){
  p.grounded=false;p.state='fall';p.pos.y=1.05;p.vel.set(0,-3,9);p.suit.data.skips=0;
  step(p,1/60,{jump:{held}},{x:1,z:0,mag:1},{});
  return p.vel.clone();
}
const short=skip(false),high=skip(true);
assert.ok(short.y>0&&high.y>short.y&&high.x>0);
w.dispose();
console.log('PASS suit descriptions, animated mouth contact, catch timing, retreat and directional Lilyhop skips');
for(const type of ['fold_origami_frog','travel_bounder']){
  const test=await makeWorld({...level,parts:[...level.parts,{id:'frog',type,pos:[0,1,4],rot:0,yaw:0,scale:[1,1,1],props:{}}]});
  const mount=test.entities.find(e=>e.part.id==='frog');
  mount.ability(mount,test.ctx);
  mount._tongueT=0.192;
  mount._tongueTip=new THREE.Vector3(1,1.5,8);
  mount._animate(1/60);
  const end=mount._tongue.localToWorld(new THREE.Vector3(0,1,0));
  assert.ok(end.distanceTo(mount._tongueTip)<1e-5,type);
  mount._tongueT=0;
  mount._animate(1/60);
  assert.ok(!mount._tongue.visible);
  test.dispose();
}
console.log('PASS both frog mounts reach offset targets and retract');
