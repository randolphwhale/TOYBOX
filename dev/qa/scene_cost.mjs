import { openGame } from './lib_game.mjs';
for(const id of ['arcade','school','buttonwood','palbound','underclock','unboxing','grandprix','gauntlet']){
 const g=await openGame('tb-'+id);
 if(!g.world())g.travel(Object.keys(g.game.levels)[0]);
 const w=g.world(), scene=w.ctx.scene;
 const samples=[];
 for(let i=0;i<300;i++){
   g.step();
   const t=performance.now();
   scene.updateMatrixWorld();scene.onBeforeRender();
   if(i>=150)samples.push(performance.now()-t);
 }
 samples.sort((a,b)=>a-b);
 let count=0,tris=0;
 scene.traverseVisible(o=>{
   if(!o.isMesh||!(o.layers.mask&1))return;
   count++;
   tris+=(o.isInstancedMesh?o.count:1)*((o.geometry.index||o.geometry.attributes.position)?.count||0)/3;
 });
 const report=[id,g.levelId(),count,Math.round(tris),samples[75].toFixed(3),samples[142].toFixed(3)];
 g.close();console.log(...report);
}
