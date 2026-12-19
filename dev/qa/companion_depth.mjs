import assert from 'node:assert/strict';
import {openGame} from './lib_game.mjs';
import {heavySlot} from './lib.mjs';
heavySlot('companion_depth');
const g = await openGame('tb-palbound',{unlockAll:true});
const {resolveEncounters} = await import('../../src/kits/battle/world/overworld.js');
const {compareOpenings} = await import('../../src/kits/cards/engine.js');
const {buildDeck} = await import('../../src/kits/cards/collection.js');
const B = g.world().ctx.kits.battle;
const props = { pets:'Tumblet 60, Digby 40', schedule:'rain > add > Deckcrab 25; dusk > replace 2 > Heximp 75, Digby 25; rain > replace > Tumblet 10; flag:bridge > multiply > Digby 2' };
const grove = (bridge=false) => resolveEncounters(B,props,{phase:'dusk'},'rain',{getFlag:()=>bridge});
assert.deepEqual(grove().table.map(r=>r.weight),[75,25,25]);
assert.deepEqual(grove(true).table.map(r=>r.weight),[75,50,25]);
props.schedule += '; dusk > replace 2 > Tumblet 15';
assert.match(grove().warnings[0],/Tied/);
props.schedule += '; rain > close; dusk > add > Digby 2';
assert.deepEqual(grove().table,[]);
const starter = buildDeck('starter:quick_paws');
const other = buildDeck('starter:toy_parade');
assert.equal(starter.length, 20);
const pair = compareOpenings(starter,starter.slice().reverse());
assert.deepEqual(pair.before,pair.after);
assert.deepEqual(pair.removed,[]);
const swap = [...starter.slice(1),other.find(x=>!starter.includes(x))];
assert(swap.at(-1));
const change = compareOpenings(starter,swap);
assert.deepEqual(change.removed,[starter[0]]);
assert.deepEqual(change.added,[swap.at(-1)]);
assert.deepEqual(change,compareOpenings(starter,swap));
console.log('Paired hands',change);
g.frames(5);
await g.world().entities.find(e=>e.part.type==='bt_starter').use();g.frames(30);
for (let i=0;i<8;i++){
  g.travel('ring'+i); g.frames(5);
  const b=g.world().ctx.kits.battle;
  const leaders=g.world().entities.filter(e=>e.part.type==='bt_leader');
  assert.equal(leaders.length,2);
  const sizes=leaders.map(t=>t.buildParty().length);
  for(const t of leaders){
    b.store.defeated[t.pid]=true;
    assert(!t.rematchReady());
  }
  for(const t of leaders)b.store.badges.push(t.badge);
  for(const [idx,t] of leaders.entries()){
    assert(t.rematchReady(),t.trainerName);
    const party=t.buildParty();
    assert(party.length>=sizes[idx] && party.length<=6);
    assert.equal(party[0].species,b.speciesFor(t.part.props.rematchLead).id);
    assert(t.rematchLine().includes(t.part.props.rematchLead));
    if(i===0){
      if(idx===0) for(const sp of ['deckcrab','heximp','volthound','nipfox','puffling']) b.givePet(sp,13);
      b.healParty();
      const count=b.store.bag[t.rewardItem]||0;
      const res=await b.start({trainer:t});
      assert.equal(res?.outcome,'win');
      assert.equal(b.store.bag[t.rewardItem]||0,count);
      assert.equal(b.store.badges.length,2);
      g.frames(10);
    }
  }
}
assert.deepEqual(g.close(),[]);
console.log('PASS encounter priorities, comparison samples, 16 paired teams, two live rematches and reward isolation');
