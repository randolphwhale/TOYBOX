import assert from 'node:assert/strict';
import {heavySlot} from './lib.mjs';
import {openGame} from './lib_game.mjs';
heavySlot();
const G=await openGame('tb-grandprix',{fresh:true});
try{
  const prefs=G.save.data.raceOptions??={};
  prefs.mode='paddock';
  G.travel('acorn-1');G.frames(3);
  assert.equal(G.world().level.name,'Pit Lane');
  assert.equal(G.world().level.parts.filter(p=>p.type==='progress_door').length,6);
  assert.equal(prefs.mode,'gp');
  prefs.pilot='npc_meadow_baker';
  G.travel('acorn-1');G.frames(3);
  const r=G.world().ctx.race;r.opts.intro=false;
  r.start();G.frames(3);
  const kart=G.hero().mounted;
  assert(kart?.pilot,'racer mesh');
  for(const [name,type,driver] of G.game.systems.kart.drivers.slice(1)){
    G.world().ctx.level.ext.kart.setup.type=type;
    kart.onDismount(G.hero());kart.pilot?.removeFromParent();kart.pilot=null;
    kart.onMount(G.hero());
    assert(kart.pilot?.visible,name);
  }
  process.stdout.write('PASS paddock, six gates, GP return and 16 driver meshes\n');
}finally{const errors=G.close();if(errors.length)process.stdout.write(JSON.stringify(errors));}
