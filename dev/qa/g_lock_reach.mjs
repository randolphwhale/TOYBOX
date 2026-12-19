// Verify the lock in door-local space, including the straight approach at the collision stop.
import assert from 'node:assert/strict';
import { openGame } from './lib_game.mjs';
import { LevelBuilder } from '../../src/games/_shared/build.js';
const b = new LevelBuilder('Key reach');
b.block('block',0,0,1,8,8);
b.start([0,1,-6]);
for (const [x,yaw] of [[-4,0],[4,90]]) b.add('locked_door',[x,1,0],{yaw});
const g = await openGame({format:'toybox-game',id:'lock-test',title:'Lock test',start:'test',levels:{test:{level:b.level()}}});
try {
  const ctx = g.world().ctx;
  for (const e of g.world().entities.filter(e=>e.part?.type==='locked_door')) {
    g.hero().pos.copy(e.world(0,0,-1.85)); e.step(1/60); assert.equal(e.unlocked,false);
    ctx.game.addKey();
    g.hero().pos.copy(e.world(0,0,-2.35)); e.step(1/60); assert.equal(ctx.game.keys,1);
    g.hero().pos.copy(e.world(0,0,-1.85)); e.step(1/60); assert.equal(e.unlocked,true);
    ctx.game.addKey();
    for(let i=0;i<60;i++) e.step(1/60);
    assert.equal(e.open,1); assert.equal(ctx.game.keys,1); ctx.game.useKey();
  }
  assert.equal(g.world().entities.filter(e=>e.part?.type==='locked_door').length,2);
} finally { g.close(); }
console.log('PASS locked door reach and single key consumption');
