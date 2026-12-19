// Supplement g_perf on machines where software rendering produces too few
// frames. Time only World.update, at a fixed 60 Hz, in the production player.
import {ensureDist,openApp,pct} from './lib.mjs';
import {resolveGame} from './lib_game.mjs';
import {levelIds} from '../../src/game/GameProject.js';
import assert from 'node:assert/strict';
const game=await resolveGame('tb-school');
const A=await openApp(ensureDist(),{width:640,height:360}),{pg}=A;
try {
 await pg.evaluate(async g=>{
   await app.loadPlay();
   app.renderer.setAnimationLoop(null);
   app.playGame(g,{skipTitle:true});
 },JSON.parse(JSON.stringify(game)));
 await pg.waitForFunction(()=>app.world?.ctx?.gameInfo?.levelId==='hub',{polling:50,timeout:30000});
 for(const id of ['hub',...levelIds(game)]){
  const r=await pg.evaluate(async id=>{
   const loaded=()=>app.world?.ctx?.gameInfo?.levelId===id&&app.world.level.name===app.runner.levelFor(id).name;
   let ready=loaded(); for(let t=0;t<20 && !ready;t++){ready=app.runner.travelTo('game:'+id,{force:true})!==false; if(!ready) await new Promise(ok=>setTimeout(ok,250));} if(!ready)throw Error('travel '+id);
   for(let t=0;t<400 && !loaded();t++)await new Promise(ok=>setTimeout(ok,25));
   if(!loaded())throw Error('stale level '+id);
   const w=app.world,ms=[];
   for(let i=0;i<420;i++){
    const start=performance.now();
    w.update(1/60);
    if(i>=120)ms.push(performance.now()-start);
   }
   return {ms,name:w.level.name};
  },id);
  const p95=pct(r.ms,95);
  console.log(id,r.name,r.ms.length,'samples, p95',p95.toFixed(2),'ms');
  if(p95>4)process.exitCode=1;
 }
 assert.deepEqual(A.errors,[]);
}finally{await A.close()}
