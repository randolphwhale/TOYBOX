import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {allWeapons} from '../../src/systems/api.js';
import {galleryTour} from '../../src/parts/galleryTour.js';
const {registry,THREE}=await engine();await registry.ensureAll();
const w=await makeWorld(galleryTour());
try{
 const p=w.player,i=stubInput();setInput(w,i);
 for(let j=0;j<6;j++)w.update(1/60);
 const fp=w.ctx.firstPerson,c=w.camera.camera,eq=w.ctx.equipment;
 let total=0,bad=0;
 for(const rec of allWeapons().filter(r=>r.slot!=='back')){
  total++;
  try{
   for(const id of [...eq.list])eq.remove(id);
   eq.give(rec.id);if(eq.active!==rec.id)throw Error('equip');
   fp.draw(c,p,false);
   const g=fp.gun;if(!g?.visible)throw Error('hidden');
   const box=new THREE.Box3().setFromObject(g),sz=box.getSize(new THREE.Vector3());
   if(!Number.isFinite(sz.length())||sz.length()<.01)throw Error('size');
   console.log('ok',rec.id,rec.kind,sz.length().toFixed(2));
  }catch(err){console.log('BAD',rec.id,rec.kind,err.message);bad++}
 }
 console.log('total',total,'errors',bad);if(bad)process.exitCode=1;
}finally{w.dispose()}
