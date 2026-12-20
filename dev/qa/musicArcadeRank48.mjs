// Compare the authored Arcade Shelf scenes with identical camera and setup.
// Node counts show scene complexity, not a GPU frame time.
import {resolveGame} from './lib_game.mjs';
import {getLevel} from '../../src/game/GameProject.js';
import {engine,makeWorld,silence} from './lib.mjs';
const project=await resolveGame('tb-arcade');
const {registry}=await engine();
const rows=[];
for(const id of Object.keys(project.levels)){
  const level=getLevel(project,id);
  await registry.ensureFor(level);
  const quiet=silence();
  const w=await makeWorld(level);
  try{
    const scene=w.ctx.scene;
    for(let frame=0;frame<8;frame++)w.update(1/60);
    scene.updateMatrixWorld();scene.onBeforeRender();
    let meshes=0,vertices=0;
    scene.traverseVisible(o=>{
      if(!o.isMesh||!(o.layers.mask&1))return;
      meshes++;
      vertices+=(o.geometry?.attributes?.position?.count||0)*(o.isInstancedMesh?o.count:1);
    });
    rows.push({id,title:level.name,parts:level.parts.length,entities:w.entities.length,meshes,vertices});
  }finally{w.dispose();quiet.restore()}
}
console.log('Arcade Shelf · '+rows.length+' scenes · authored parts, world entities, visible mesh nodes, total visible vertices before frustum culling');
for(const row of rows.sort((a,b)=>b.meshes-a.meshes))console.log(JSON.stringify(row));
