// Deliberate teardown paths only. Count three.js disposal events on actual
// resources. Visibility alone cannot detect reuse of a released template.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
import {Entity} from '../../../src/play/Entity.js';
import {pulseMesh} from '../../../src/play/pulseMesh.js';
import {sweepTube} from '../../../src/parts/bossPath.js';
import {disposeTree} from '../../../src/parts/enemies_base.js';
const {registry,THREE:T,kit}=await engine();await registry.ensureAll();
const restore=seedRandom(45);
function watch(items){
 const counts=new Map();
 for(const x of new Set(items)){
  counts.set(x,0);x.addEventListener('dispose',()=>counts.set(x,counts.get(x)+1));
 }
 return (expected,who)=>{
  assert(counts.size,who+' counted zero objects');
  for(const [x,n] of counts)assert.equal(n,expected,who+' '+x.type+' disposal count');
  return counts.size;
 };
}
function trackActor(e){
 const own=e._mats.map(r=>r.m);
 e.object3D.traverse(m=>{
  if(m.geometry&&!m.geometry.userData.shared&&!m.userData.sharedGeo)own.push(m.geometry);
  if(m.userData.ownMat)own.push(m.material);
 });
 return watch(own);
}
const cached=kit.mat(0x2ca37c),paint=cached.color.getHex(),side=cached.side;
const external=new T.BoxGeometry(),borrowed=new T.BoxGeometry();
external.userData.shared=true;
const retained=watch([external,borrowed,cached]);
const sample=()=>{
 const g=new T.Group(),externalMesh=new T.Mesh(external,cached),optOut=new T.Mesh(borrowed,cached);
 optOut.userData.sharedGeo=true;g.add(externalMesh,optOut);
 return g;
};
const outside=sample().clone();
function untouched(){
 assert.equal(outside.children[0].geometry,external);
 assert.equal(outside.children[1].geometry,borrowed);
 assert(!borrowed.userData.shared);
 assert.equal(kit.mat(0x2ca37c),cached);
 assert.equal(cached.color.getHex(),paint);assert.equal(cached.side,side);
 return retained(0,'external template and paint');
}
for(let round=1;round<=3;round++){
 const fx=sample(),geo=new T.SphereGeometry(),privatePaint=cached.clone();
 const pulse=pulseMesh(cached);
 for(let i=0;i<6;i++){
  const m=new T.Mesh(geo,privatePaint);m.userData.ownMat=true;fx.add(m);
 }
 assert.notEqual(pulse.material,cached);fx.add(pulse);
 const count=watch([geo,privatePaint,pulse.geometry,pulse.material]);
 disposeTree(fx);
 console.log(JSON.stringify({test:'detached group and pulse',round,releasedOnce:count(1,'detached effects'),retained:untouched()}));
}
for(const shape of ['moon','column'])for(const noBatch of [false,true]){
 const {level}=mission('boss_core',shape,{props:{pattern:'shell_game'}});
 const w=await makeWorld(level,{noBatch}),input=stubInput();
 setInput(w,input);
 const step=n=>{for(let i=0;i<n;i++){w.update(1/60);input.clearEdges()}};
 try{
  for(let round=1;round<=3;round++){
   step(25);
   const e=w.entities.find(x=>x.part.type==='boss_core');
   w.gravity.run(e,()=>e.summon('trickster',2,4),true);step(2);
   const [one,two]=e.adds;
   for(const x of [one,two])assert(x?._echo&&x.noBlobShadow&&x.alive!==false);
   const tube=sweepTube(cached.clone());tube.userData.ownMat=true;
   e.object3D.add(tube,tube.clone());
   const mark=e.addFx(pulseMesh(cached)),effects=watch([mark.material,mark.geometry]);
   const boss=trackActor(e),first=trackActor(one),second=trackActor(two);
   w.despawn(one);step(2);
   const released=first(1,'first ghost');second(0,'live ghost');boss(0,'live caster');effects(0,'live pulse');
   assert(two.object3D.parent&&two.alive!==false&&e.object3D.parent);
   // The exact cache path used by immutable scenery, with per-node and
   // per-geometry opt-outs alongside one locally owned repeated shape.
   const made=[];
   const def={repeatMesh:true,buildMesh(){
    const g=sample(),shape=new T.BoxGeometry();made.push(shape);
    g.add(new T.Mesh(shape,cached),new T.Mesh(shape,cached));return g;
   }};
   const ctx={...w.ctx,registry:{getDef:()=>def}};
   const make=()=>new Entity({type:'release_fixture',props:{}},ctx,{colliders:[]});
   const a=make(),b=make();w._register(a);w._register(b);
   assert.equal(made.length,noBatch?2:1);
   const tA=watch([made[0]]),tB=watch([made.at(-1)]);
   w.despawn(a);w._remove(a);
   tA(noBatch?1:0,'template source');tB(0,'template clone');untouched();
   assert(b.object3D.parent);
   if(round===3){w.dispose();w.dispose()}else w.restart();
   first(1,'removed ghost');
   const actors=released+second(1,'second ghost')+boss(1,'caster');
   tA(1,'first template');tB(1,'second template');
   console.log(JSON.stringify({test:'world',shape,noBatch,round,actors,effects:effects(1,'pulse'),shapes:made.length,retained:untouched()}));
  }
 }finally{w.dispose()}
}
restore();
