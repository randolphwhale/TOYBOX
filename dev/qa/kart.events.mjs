// Real GameRunner travel. Shorten arena clocks after entering to keep QA cheap.
import assert from 'node:assert/strict';
import {heavySlot} from './lib.mjs';
import {openGame} from './lib_game.mjs';
import {raceOptions} from '../../src/game/RaceOptions.js';
heavySlot();
const G=await openGame('tb-grandprix',{fresh:true,unlockAll:true});
const prefs=G.save.data.raceOptions??={};
const {KART_BODIES,kartStats}=await import('../../src/parts/kit_kart_track.js');
assert.equal(G.game.systems.kart.garage.length,KART_BODIES.length);
for(const k of G.game.systems.kart.garage){ const stats=kartStats(k.body,k.wheels,k.kite); for(const key of ['speed','accel','handling'])assert.equal(k[key],stats[key]);}
const run=(id,mode)=>{
  prefs.mode=mode;
  assert(G.travel(id));
  G.frames(3);
  const r=G.world().ctx.race;
  assert(r);
  r.opts.intro=false;
  return r;
};
try {
  for(let i=0;i<4;i++){
    prefs.arena=i;
    const r=run('acorn-1','battle');
    assert(r.isBattle,r.mode);
    r.opts.time=16;
    G.frames(700,1/30);
    process.stdout.write(JSON.stringify([G.world().level.name,r.mode,r.state,r.racers.map(x=>[x.hold?.toFixed(1),x.coins,x.balloons])])+'\n');
    assert.equal(r.state,'done');
    assert.equal(r.results.kind,'battle');
    if(r.crown)assert(r.racers.filter(x=>x.hold>0).length>1);
    if(r.mode==='coins')assert(r.racers.some(x=>x.coins>0));
    if(r.mode==='balloon')assert(r.racers.some(x=>x.balloons<r.opts.balloons));
  }
  const options=raceOptions(G.game,G.save);
  for(const id of Object.keys(G.game.levels)) {
    const level=G.runner.levelFor(id);
    prefs.mode='mission'; options.prepare(level);
    assert(level.ext.kart.mission,id);
    assert(options.buttons[0].describe(id));
    const spec=level.ext.kart.mission;
    if(spec.kind==='gates'||spec.kind==='hit'||spec.kind==='boost') {
      const r=run(id,'mission'); assert(r.mission,id);
      assert.equal(r.mission.spec.kind,spec.kind);
      if(spec.kind==='gates')assert.equal(r.mission.gates.length,spec.count+2);
    }
    const r=run(id,'timetrial');
    assert.equal(r.staff.length,3,id);
    for(const g of r.staff) {
      assert(g.mesh,'ghost model '+id);g.start();g.tick(g.g.time/2);g.tick(.1);
      assert(Number.isFinite(g.pos.x+g.pos.y+g.pos.z));
    }
    assert(!G.save.isCleared(id));
  }
  prefs.mode='clean';
  const dry=G.runner.levelFor('acorn-1');
  options.prepare(dry);
  assert(!dry.parts.some(p=>p.type.startsWith('kart_item_')));
  prefs.body='windup';
  const kart=run('acorn-1','gp');
  G.frames(200,1/30);
  const rec=kart.playerRec;
  assert.equal(rec.ent?.startWindow,2);
  kart.addCoins(rec,7); assert.equal(rec.ent.coins,7);
  assert(rec.ent.crane('fall')); assert.equal(rec.coins,5);
  G.frames(2);assert.equal(rec.coins,5);
  assert(!G.save.data.kartCups);
  process.stdout.write('PASS 4 battles, 24 missions, 72 recorded staff ghosts, GP isolation\n');
} finally {const errors=G.close();assert.deepEqual(errors,[]);}
