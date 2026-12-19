import {makeWorld} from './lib.mjs';
import {minifyLevel,unminifyLevel} from '../../src/core/LevelStore.js';
import assert from 'node:assert/strict';
for(const streaming of ['always','off','auto']){
 const level={name:'Flight',version:1,settings:{streaming},parts:[
  {type:'start',id:'s',pos:[0,2,0],rot:0,scale:[1,1,1],props:{}},
  {type:'block',id:'b',pos:[800,2,0],rot:1,scale:[2,3,1],props:{sectionCount:3,sectionLayout:'across',sectionRise:.25,sectionGap:1,kartGrip:'sand'}}
 ]};
 const l=unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(level))));
 assert.equal(l.settings.streaming,streaming);
 assert.deepEqual(l.parts[1].props,level.parts[1].props);
 const w=await makeWorld(l);
 const check=()=>{
   for(let i=0;i<3;i++){
     const floor=w.col.groundAt(800,6-6*i,20);
     assert.equal(floor?.y,5+.75*i);
     assert.equal(floor.collider.flags.kartGrip,'sand');
   }
   assert.equal(w.col.groundAt(800,3,20),null);
 };
 check();
 w.deps.camera.position.set(800,10,12);w.deps.camera.lookAt(800,3,0);
 w.ctx.scene.updateMatrixWorld();w.ctx.scene.onBeforeRender();check();
 w.dispose();
}
console.log('Rotated and stretched flight, gaps, grip, travel and share settings passed');
