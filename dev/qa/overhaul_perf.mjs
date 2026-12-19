import {openGame} from './lib_game.mjs';
for(const id of (process.argv.slice(2).length?process.argv.slice(2):['arcade','school','palbound','buttonwood','grandprix','gauntlet','unboxing','underclock'])){
 const g=await openGame('tb-'+id);
 if(!g.world())g.travel(Object.keys(g.game.levels)[0]);
 g.frames(120);
 const times=[];
 for(let i=0;i<900;i++){
   const t=performance.now();g.step();times.push(performance.now()-t);
 }
 const n=g.world()?.entities.length, level=g.runner.cur?.levelId;
 g.close();
 times.sort((a,b)=>a-b);
 console.log(id,level,n,...[.5,.95,.99].map(f=>times[Math.floor(f*times.length)].toFixed(3)));
}
