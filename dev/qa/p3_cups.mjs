import assert from 'node:assert/strict';
import { heavySlot } from './lib.mjs';
import { openGame } from './lib_game.mjs';
import { gpSession, recordGpRound } from '../../src/kits/kart/race/gp.js';
heavySlot();
const G = await openGame('tb-grandprix',{fresh:true,unlockAll:true});
const issues=[];
assert.equal(Object.keys(G.game.levels).length,24);
for(const id of Object.keys(G.game.levels)) {
  G.travel(id); G.frames(4);
  const r=G.world().ctx.kits.kart.race;
  const dist=G.hero().pos.distanceTo(r.ctrl.pos);
  process.stdout.write([id,r.track?.L,r.racers.length,dist,r.opts.mode,r.opts.next].join(' ')+'\n');
  if (!(r.track?.L>80 && r.racers.length===8 && dist<24 && r.opts.mode==='gp')) issues.push(id);
}
assert.deepEqual(G.close(),[]);
assert.deepEqual(issues,[]);
const rows=[{name:'You',isPlayer:true},{name:'Blue'}];
let data={};
for(const round of [1,2,2,3,4]){
  const race={ctx:{save:{active:true,data}},opts:{cup:'Brass',cls:'brisk',round,next:round===4?'':'track'}};
  assert.equal(gpSession(race).round,round-1);
  assert.equal(recordGpRound(race,rows).rows[0].points,round*15);
  data=JSON.parse(JSON.stringify(data));
}
console.log('PASS 24 grids and saved standings with retry');
