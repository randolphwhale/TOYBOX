import {openGame} from './lib_game.mjs';
const g=await openGame('tb-arcade');
if(!g.world())g.travel(Object.keys(g.game.levels)[0]);
const world=g.world(),scene=world.ctx.scene;
let t=[],u=[],r=[];
for(let frame=0;frame<900;frame++) {
 const a=performance.now();
 g.step();
 const b=performance.now();
 scene.updateMatrixWorld();scene.onBeforeRender();
 const c=performance.now();
 if(frame>=120){t.push(c-a);u.push(b-a);r.push(c-b);}
}
let meshes=0, nodes=0;
scene.traverseVisible(o=>{if(o.isMesh&&(o.layers.mask&1))meshes++;nodes++});
const summary=arr=>{arr.sort((a,b)=>a-b);return [.5,.95,.99,1].map(p=>+arr[Math.ceil(p*arr.length)-1].toFixed(4))};
process.stdout.write(JSON.stringify({level:g.runner.cur.levelId,parts:world.entities.length,meshes,nodes,sim:summary(u),scene:summary(r),total:summary(t),over16:t.filter(x=>x>1000/60).length}));
g.close();
