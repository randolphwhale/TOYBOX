// Exercise multi-level persistence in one real runner. Activities use their public kit APIs.
import assert from 'node:assert/strict';
import { openGame } from './lib_game.mjs';
const G=await openGame('tb-buttonwood',{fresh:true});
const home=()=>{ G.frames(4); return G.world().ctx.kits.home; };
let H=home();
try {
  assert.equal(G.levelId(),'green');
  assert.equal(H.village.villagers().length,8);
  assert.equal(H.town.report().goals.length,5);
  const fish=H.data.FISH[0].id;
  H.gotCatch(fish,20,'fish');
  assert.ok(H.town.claim(0)); assert.ok(!H.town.claim(0));
  const purse=H.sparks;
  const bed=H.first('garden'); bed.water(0);
  const before=bed.tiles()[0][1], key=bed.key;
  G.travel('hall'); H=home(); assert.equal(H.sparks,purse); assert.equal(H.bag.count(fish),1);
  H.village.donateAll(); assert.equal(H.bag.count(fish),0);
  G.travel('market'); H=home(); assert.equal(H.home.stats.donated,1);
  H.gotCatch(fish,20,'fish'); const shop=H.first('shop');
  assert.ok(shop.sell(fish)>0);
  assert.equal(shop.buy(H.list('shop').find(s=>s.pre==='general').stock().find(s=>s.id==='seed_turnip')),'ok');
  const festivals=[];
  for(let day=2;day<=30;day++){
    H.newDay('test');
    if(day===2) assert.equal(H.home.garden[key][0][1],before+1);
    if(day%7===0) festivals.push(H.town.report().goals[0].label);
  }
  assert.equal(new Set(festivals).size,4);
  for(const id of Object.keys(G.game.levels)){
    assert.ok(G.travel(id)); H=home();
    assert.ok(H.town,id);
    assert.equal(H.day,30);
  }
  G.travel('green'); H=home();
  assert.equal(H.village.villagers().length,10);
  assert.ok(JSON.stringify(G.save.data).length<150000);
  for(const f of H.data.FISH.slice(1,6)) H.gotCatch(f.id,20,'fish');
  H.village.donateAll(); assert.equal(H.town.report().rank,3);
  assert.ok(H.town.celebrate()); assert.ok(G.save.data.finished);
} finally {
  const errors=G.close(); if(errors.length) console.error(errors.slice(0,5));
  assert.equal(errors.length,0);
}
console.log('PASS 23 destinations, shared inventory and purse, festival cycle, 30 days and rank 3 ceremony');
