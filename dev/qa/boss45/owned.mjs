// Interrupted attack resources. Test concrete objects independently of
// the ownership flags. A forgotten flag must produce a test failure.
import assert from 'node:assert/strict';
import {gustSector} from '../../../src/franchises/frost/bossWeather.js';
import {run,finish} from './controlWorld.mjs';
function inspect({w,e,row},roots,expected){
 const counts=new Map();
 for(const root of roots)root.traverse(m=>{
  if(!m.isMesh)return;
  for(const x of [m.material,m.geometry]){
   if(counts.has(x))continue;
   counts.set(x,0);x.addEventListener('dispose',()=>counts.set(x,counts.get(x)+1));
  }
 });
 assert.equal(counts.size,expected);
 w.despawn(e);
 assert(!e.object3D.parent);
 row.releases={};
 for(const [x,n] of counts){
  assert.equal(n,1,x.type+' release count');
  row.releases[x.type]=(row.releases[x.type]||0)+1;
 }
}
for(const shape of ['moon','column']){
 await run('frost_cornice_king',shape,'crown and avalanche',a=>{
  const {e,local}=a;
  const crown=e.addFx(e.crownFx());
  const wave=local(()=>e.wave(1,true));
  inspect(a,[crown,wave.g],10);
 });
 await run('frost_aurora_stag',shape,'trail and shaft',a=>{
  const {e,local}=a;
  local(()=>{e.trailAt(e.pos.x,e.pos.y,e.pos.z);e.beam(1/60,.4)});
  inspect(a,[e.trail[0].m,e._beam],4);
 });
 await run('frost_grandmother_glacier',shape,'gust',a=>{
  const {e,local}=a;
  const gust=local(()=>gustSector(e,.4,12));
  local(()=>gust.draw(false));
  inspect(a,[gust.mesh],2);
 });
 await run('dune_sundial_sentinel',shape,'dial, glare, shadow and arms',a=>{
  const {e,local}=a;
  local(()=>e.placePlate());
  inspect(a,[e._beam,...e.blades,e.shadow,e.plate.children[0]],10);
 });
}
finish();
