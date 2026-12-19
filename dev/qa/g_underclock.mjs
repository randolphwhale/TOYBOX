// Graph proof for all six middle-district orders, plus live inventory, boss and travel checks.
// This covers logical progression. It does not simulate combat or jumps.
import assert from 'node:assert/strict';
import { openGame } from './lib_game.mjs';
const g = await openGame('tb-underclock');
const {reachability} = await import('../../src/kits/quest/doctor.js');
const {isUnlocked} = await import('../../src/game/GameProject.js');
const ids = Object.keys(g.game.levels);
const levels = ids.map(id=>g.runner.levelFor(id));
const parts = levels.flatMap(l=>l.parts);
for (const [type,n] of Object.entries({mv_room:111,mv_energy_cell:18,mv_shard:36,mv_heart_vessel:24,mv_warp_gate:6,mv_save_station:9,mv_elevator:2,boss_core:7})) {
  assert.equal(parts.filter(p=>p.type===type).length,n,type);
}
for (const [type,k,n] of [['mv_key_item','item',12],['mv_ability_shrine','ability',8]]) {
  assert.equal(new Set(parts.filter(p=>p.type===type).map(p=>p.props[k])).size,n);
}
for(const order of ['234','243','324','342','423','432']) {
  const save={cleared:{}}, shards={};
  for(const j of '01'+order+'5') {
    assert(isUnlocked(g.game,save,ids[j]));
    const l=levels[j], report=reachability(l,{shards});
    assert(report.ok,JSON.stringify(report.issues));
    assert.equal(report.reached,report.rooms);
    assert.equal(report.counts.items,report.counts.reachableItems);
    shards[l.name]=l.parts.filter(p=>p.type==='mv_shard').length;
    save.cleared[ids[j]]=true;
  }
}
const q=()=>g.world().ctx.kits.quest;
const touch=type=>{
  const e=[...q().entities].find(e=>e.part.type===type);
  g.hero().teleport(e.pos.clone());g.frames(3);
};
g.frames(2);
touch('mv_warp_gate');touch('mv_key_item');touch('mv_shard');touch('mv_ability_shrine');
assert.equal(q().levelKey,ids[0]);
assert.equal(q().shardCount(),1);assert.equal(q().items().length,1);assert(q().has('double_jump'));
q().bossDown('Bellhop');assert(!q().isBossDown('Bell'));
g.clear();assert(g.runner.travelTo('game:'+ids[1]));g.frames(2);touch('mv_warp_gate');
assert.equal(q().warpList().length,2);
assert(q().warpTo(q().warpList().find(w=>w.levelId===ids[0])));
g.frames(2);assert.equal(g.levelId(),ids[0]);
assert.equal(q().shardCount(),1);assert.equal(q().items().length,1);assert(q().has('double_jump'));
assert(Math.abs(g.hero().pos.x-4)<.1);
assert.deepEqual(g.close(),[]);
console.log('PASS Underclock inventory, all six unlock orders, room graph, cross-level warp and save continuity');
