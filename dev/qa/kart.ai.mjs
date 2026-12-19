// Race each built-in grid with AI controls in a real World, without forcing results.
import { heavySlot, opt, finish } from './lib.mjs';
import { openGame } from './lib_game.mjs';
heavySlot();
const G=await openGame('tb-grandprix',{fresh:true,unlockAll:true});
const issues=[], rows=[];
for(const id of Object.keys(G.game.levels)){
 if(opt('only') && !opt('only').split(',').includes(id)) continue;
 G.travel(id); G.frames(3);
 const r=G.world().ctx.kits.kart.race;
 r.opts.playerKart=false;r.opts.intro=false;
 if(opt('laps')) r.opts.laps=+opt('laps');
 r.start();
 const ai=r.racers.filter(x=>!x.isPlayer), t=r.track;
 const par=(r.opts.laps*t.L)/(r.baseTop*.45)+20;
 let time=0;
 while(time<par*1.3 && !ai.every(x=>x.finished)){ G.frames(15,1/30); time+=.5; }
 const row={id,src:t.source,closed:t.closed,laps:r.opts.laps,finish:ai.filter(x=>x.finished).length,time,tows:Math.max(...ai.map(x=>x.recoveries||0))};
 rows.push(row);
 process.stdout.write(JSON.stringify(row)+'\n');
 if(t.source==='oval'||ai.length!==7||row.finish!==7||row.tows>2)issues.push(id);
}
issues.push(...G.close());
finish({name:'kart.ai',status:issues.length?'FAIL':'PASS',summary:rows.length+' grids, '+issues.length+' problems',offenders:issues});
