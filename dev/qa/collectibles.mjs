// Pickup / save integration, not a routing test. Position the hero at each
// placed collectible and run normal contacts without granting the item.
import {openGame} from './lib_game.mjs';
import {allLevelIds,levelStats} from '../../src/game/GameProject.js';
import {loadRoutes,runRoute} from './gamebot/bot.mjs';
import assert from 'node:assert/strict';
for(const game of process.argv[2]?[process.argv[2]]:['tb-unboxing','tb-gauntlet']){
 const g=await openGame(game,{fresh:true});
 const routes=await loadRoutes(game);
 const missing=[];let total=0,ghosts=0;
 for(const id of allLevelIds(g.game)){
  const items=levelStats(g.game,id).pids;if(!items.length)continue;
  if(['w4-c3','w4-c4','w7-hub','w8-c4'].includes(id)){
   assert(g.travel(id));const result=runRoute(g,routes[id]);assert(result.ok,result.reason);
  }
  assert(g.travel(id));g.frames(3);
  const w=g.world(),p=g.hero();
  if(p.mounted)g.frames(245);
  function approach(e){
   const q=e.pos.clone();
   for(const dy of [-.5,0,-1,.4]){
    if(e.inactive||e.collected||e.alive===false)break;
    if(p.mounted)p.mounted.pos.copy(q).y+=dy;else p.teleport(q.clone().setY(q.y+dy));
    g.frames(3);
   }
  }
  // Drive the trigger independently of the approach route. Do not touch save data.
  const rules=w.level.ext?.rules||[];
  for(const r of rules){
   if(!r.then.some(a=>a.do==='appear'&&w.entities.some(e=>e.part?.props?.$pid&&e.part.props.$group===a.group)))continue;
   if(r.when.on==='channelOn')w.ctx.signals.pulse(r.when.channel);
   if(r.when.on.startsWith('collected'))for(const e of [...w.entities])if(e.part?.props?.$group===r.when.group)approach(e);
   g.frames(5);
  }
  for(const key of items){
   const e=w.entities.find(e=>e.part?.props?.$pid===key);
   total++;
   if(g.save.isGot(id,key))continue;
   if(!e){missing.push([id,key,'no entity']);continue}
   approach(e);
   if(!g.save.isGot(id,key))missing.push([id,key,e.part.type,e.inactive?'locked':'no contact']);
  }
  assert(g.travel(id));g.frames(2);
  for(const e of g.world().entities)if(e.part?.props?.$pid&&g.save.isGot(id,e.part.props.$pid)&&(e.inactive||e.collected||e.ghost||e._ghost))ghosts++;
 }
 const got=g.save.gotCount(),errors=g.close();
 console.log(JSON.stringify({game,total,got,ghosts,missing,errors}));
 if(missing.length||errors.length||got!==total||ghosts!==total)process.exitCode=1;
}
