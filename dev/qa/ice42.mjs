// Visibility of solid ice in the live campaign, including the near wall
// that doesn't intersect the liquid. Also check the full dry physical
// surface before/after a real break. No browser is required for this pass.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput} from './lib.mjs';
import {world as w3} from '../../src/games/unboxing/w3/index.js';
const {registry,THREE:T}=await engine();await registry.ensureAll();
const level=w3.levels['w3-c3'],issues=[];
const V=(...a)=>new T.Vector3(...a);
const types=['crumb_ice_cube','frost_thin_ice','frost_frozen_waterfall'];
const pose=(x,z,y)=>V(x,y,z);
const world=await makeWorld(structuredClone(level));
setInput(world,stubInput());
const refs=(id,w=world)=>w.entities.filter(e=>e.part?.type===id);
const tick=(n,w=world)=>{for(let i=0;i<n;i++)w.update(1/60);assert(!w._pErr&&!w.entities.some(e=>e._errd))};
function shells(e) {
 const a=[];
 e.object3D.traverseVisible(o=>{
  if (!o.isMesh) return;
  for (const m of [].concat(o.material||[])) {
   if(!m.visible||m.isSpriteMaterial||!m.colorWrite||m.userData?.decal)continue;
   a.push([o,m]);
  }
 });
 return a;
}
const target=e=>e.pos.clone().add(V(0,e.part.type===types[0]?1:e.part.type===types[2]?2.8:.1,0));
function check(e,label){
 const rows=shells(e), shell=rows.find(([o,m])=>m.transparent&&m.depthWrite&&m.depthTest&&m.opacity<1&&m.opacity>0);
 if(!shell)issues.push(label+' depth');
 console.log(label,rows.map(([o,m])=>[m.opacity,m.depthWrite?'Z':'-',m.color?.getHexString()].join('/')).slice(0,4).join(' '));
 return shell;
}
try{
 tick(18);
 world.root.updateMatrixWorld(true);
 const lake=refs('crumb_soup_lake').find(e=>e.pos.z>30),surf=lake.object3D.getObjectByName('waterSurface');
 assert.equal(surf.material.depthWrite,false);
 console.log(level.name,'surfaceY',surf.getWorldPosition(V()).y,'opacity',surf.material.opacity,'draw',surf.renderOrder);
 const water=shells(lake).map(([o])=>o), ray=new T.Raycaster();
 let total=0,leaks=0;
 for (const id of types) {
  const items=refs(id);assert.equal(items.length,id===types[2]?1:5);
  check(items[0],id);
  for(const e of items){
   const end=target(e),ice=shells(e).map(([o])=>o);
   for(const deg of [0,45,90,135,180,225,270,315])for(const height of [1.6,5,13,22]){
    const angle=deg*Math.PI/180;
    const eye=pose(end.x+Math.sin(angle)*17,end.z+Math.cos(angle)*17,height);
    // Water needs to be farther than the ice to count as a bleed.
    ray.set(eye,end.clone().sub(eye).normalize());
    const front=ray.intersectObjects(ice,false).find(x=>x.object.material?.opacity>=.55);
    const behind=ray.intersectObjects(water,false)[0];
    if (!front||!behind||front.distance>=behind.distance-1e-4) continue;
    total++;
    if(!front.object.material.depthWrite && front.object.renderOrder<behind.object.renderOrder)leaks++;
   }
  }
 }
 console.log('Water behind solid ice',total,'exposed to overpaint',leaks);
 assert(total>100);if(leaks)issues.push('overpaint '+leaks);
 const tile=refs(types[1])[2];
 world.player.respawn(tile.pos.clone().add(V(0,.205,0)),0);
 tick(35);
 console.log('load',tile.load,'cracks',tile.cracks?.visible,'state',world.player.state,'foot',world.player.pos.y);
 assert(tile.cracks?.visible&&tile.load>.2&&world.player.grounded);
 tick(65);assert(tile.broken>0&&!tile.object3D.visible);
 assert(!world.player.grounded||world.player.groundCollider?.owner!==tile);
 console.log('break',tile.broken,'state',world.player.state);
 tick(24);console.log('under ice',world.player.state,world.player.pos.y);
 assert.equal(world.player.state,'swim');
 world.player.respawn(V(0,1.05,23),0);
 for(let j=0;j<360&&tile.broken>0;j++)tick(1);
 if(tile.cracks.visible||tile.sheet?.position.x!==0)issues.push('stale break pose on return');
 assert(tile.object3D.visible&&!tile.load);
 world.player.respawn(tile.pos.clone().add(V(0,.205,0)),0);tick(10);
 assert(world.player.grounded&&tile.load>0);
 console.log('refreeze and land',world.player.pos.y);
} finally {world.dispose()}
const variants=['frost_graded_ice','frost_ice_barrier','frost_rime_wall','suit_ice_block','pz_ice_tile','pz_ice_block','ice_block','crumb_ice_chunk'];
const start={id:'pip',type:'start',pos:[0,0,-11],rot:0,yaw:0,scale:[1,1,1],props:{}};
for(const [index,id] of variants.entries()){
 const def=registry.getDef(id);assert(def,id);
 const p={...start,type:id,id:'floe',pos:[0,0,0],scale:[1.8,1.1,2.25],yaw:index*45,props:{}};
 const w=await makeWorld({version:1,name:'Glacier',settings:{},parts:[start,p]});
 try{const e=refs(id,w)[0];assert(e,id);check(e,id)}
 finally{w.dispose()}
}
if(issues.length)console.log('Problems',issues);
assert.deepEqual(issues,[]);
console.log('PASS campaign, dry variants and a live break, swim and refreeze');
