// Integration check. Force the race result only, then exercise the real HUD action,
// game clear callback, map lock, score carry and practice exit.
import {openGame} from './lib_game.mjs';
import {heavySlot} from './lib.mjs';
import {raceOptions} from '../../src/game/RaceOptions.js';
import assert from 'node:assert/strict';
heavySlot();
const g=await openGame('tb-grandprix');
try {
  assert.equal(g.phase(),'map');
  const options=raceOptions(g.game,g.save);
  options.buttons[1].next();
  for(let i=1;i<=4;i++){
    const id='acorn-'+i;
    assert(g.runner.isUnlocked(id),id);
    g.runner.travelTo('game:'+id);g.frames(3);
    const r=g.world().ctx.kits.kart.race;
    assert.equal(r.opts.cls,'breezy');
    r.start();r.raceT=50;r._finish(r.playerRec);
    assert.deepEqual(r.results.rows.map(row => row.points),[15,12,10,8,6,4,2,1]);
    assert.equal(r.results.standings.find(x=>x.isPlayer).points,i*15);
    if(i<4)r.nextRound();else r.continue();
    g.frames(3);
    assert(g.save.isCleared(id),id+' did not clear, phase '+g.phase());
  }
  assert(g.runner.isUnlocked('clover-1'));
  options.buttons[0].next();
  g.travel('clover-1');g.frames(4);
  const trial=g.world().ctx.kits.kart.race;
  assert.equal(trial.mode,'timetrial');
  assert.equal(trial.racers.length,1);
  trial.start();trial.raceT=44;trial._finish(trial.playerRec);trial.continue();
  assert(!g.save.isCleared('clover-1'));
  assert.equal(g.phase(),'map');
  console.log('ok');
}finally{const errs=g.close();if(errs.length)console.error(errs.slice(0,4));}
console.log('PASS standings, four clears, next cup, speed class and practice isolation');
