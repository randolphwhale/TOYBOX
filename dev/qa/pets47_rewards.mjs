// Isolated battle service with the real turn engine and reward path. No
// World, renderer or browser profile. Each fixture uses its own save.
import assert from 'node:assert/strict';
import {createBattleWorld} from '../../src/kits/battle/world/service.js';
import {trainingFor} from '../../src/kits/battle/world/training.js';
import * as E from '../../src/kits/battle/engine/index.js';

let serial=0;
function fixture(rules={},project={}) {
  const saves=[],awards=[];
  const ctx={
    level:{name:'Club '+(++serial),ext:{battle:{rules}}},
    gameInfo:{game:{options:project}},
    game:{coins:0,addCoins(n){awards.push(n);this.coins+=n}},
    save:{active:true,data:{},commit(){saves.push(structuredClone(this.data));return true}}
  };
  const b=createBattleWorld(ctx);
  const trainer={
    pid:'coach',trainerName:'Coach',isTrainer:true,
    rewardCoins:15,rematchCoins:3,rewardItem:'full_potion',
    buildParty(){return [b.makePet('cometpup',3)]}
  };
  return {ctx,b,trainer,saves,awards};
}
const move=(state,legal)=>legal.find(a=>a.type==='move');
{
  const {b,trainer,ctx,awards}=fixture({benchRate:0,evolution:'off',raising:true});
  const leader=b.givePet('tumblet',20,{item:'lucky_coin',moves:['prize_toss']});
  const bell=b.givePet('deckcrab',14,{item:'share_bell'});
  const spare=b.givePet('heximp',13,{item:'lucky_coin'});
  b.autoPick=move;
  const enter=async (noItems,prize)=>{
    const before=ctx.game.coins;
    const result=await b.start({trainer,rules:{noItems}});
    assert.equal(result.outcome,'win');
    // The level-20 lead scatters 100 through Prize Toss. Two Lucky Coins
    // are carried, one participates. Only the trainer's own purse doubles.
    assert.equal(ctx.game.coins-before,100+prize);
    assert.equal(b.store.bag.full_potion,1);
    assert.deepEqual(b.store.party.map(r=>r.item),['lucky_coin','share_bell','lucky_coin']);
  };
  await enter(false,30);
  assert.equal(leader.xp,27);assert.equal(bell.xp,27);assert.equal(spare.xp,0);
  assert.equal(leader.upbringing.fight,1);assert.equal(bell.upbringing.fight,0);
  await enter(false,6);
  assert.equal(leader.xp,54);assert.equal(bell.xp,54);
  await enter(true,3);
  assert.equal(leader.xp,81);assert.equal(bell.xp,54);
  bell.hp=0;await enter(false,6);assert.equal(bell.xp,54);
  assert.deepEqual(awards,[130,106,103,106]);
  b.dispose();
  console.log('PASS Lucky Coin, Share Bell, Prize Toss, no items, rematch purse, one-time prize, no bench practice and no fainted XP');
}
for(const mode of ['neither','one','both']) {
  const {b,trainer,awards}=fixture({evolution:'off'});
  const lead=b.givePet('tumblet',20,{moves:['petal_flick'],item:mode==='both'?'lucky_coin':null});
  const reserve=b.givePet('heximp',20,{moves:['petal_flick'],item:'lucky_coin'});
  b.autoPick=(state,legal)=>state.sides[0].active===0 && mode!=='neither'?
    legal.find(a=>a.type==='switch'&&a.to===1):move(state,legal);
  assert.equal((await b.start({trainer})).outcome,'win');
  assert.deepEqual(awards,[mode==='neither'?15:30]);
  assert.equal(lead.xp,mode==='neither'?27:14);assert.equal(reserve.xp,14);
  b.dispose();
}
console.log('PASS no bonus for an unused Lucky Coin, one for a switched-in holder, no stacking for two entrants');
{
  const {b,awards}=fixture({evolution:'off'});
  const pet=b.givePet('tumblet',20,{ability:'coin_nose',anyAbility:true,item:'lucky_coin',moves:['prize_toss']});
  b.autoPick=move;
  assert.equal((await b.start({wild:{species:'cometpup',level:3}})).outcome,'win');
  assert.equal(pet.ability,'coin_nose');assert.deepEqual(awards,[200]);
  assert.equal(b.store.wins,0);
  b.dispose();
  console.log('PASS wild Prize Toss pays the Coin Nose amount without Lucky Coin or trainer counters');
}
{
  const plan=trainingFor({level:{ext:{battle:{rules:{benchRate:.25}}}}});
  const party=['tumblet','deckcrab','heximp'].map((species,i)=>E.makePet({species,level:10,item:i===2?'share_bell':null}));
  const foe=E.makePet({species:'cometpup',level:5});
  const entered=new Set(party.slice(0,2).map(r=>r.uid));
  const xp=noItems=>plan.rewards(party,entered,[foe],false,noItems).map(g=>g.amount);
  assert.deepEqual(xp(false),[15,15,15]);
  assert.deepEqual(xp(true),[15,15,4]);
  party[0].hp=0;assert.deepEqual(xp(false),[30,30]);
  party[2].lvl=50;assert.deepEqual(xp(false),[30]);
  console.log('PASS Share Bell keeps the participant split, respects cap and reverts to the configured bench fraction during no items');
}

{
  const parent={petGrowth:{species:{tumblet:{heldItem:'training_weights'},heximp:{heldItem:'lucky_coin'}}}};
  const field={species:{heximp:{heldItem:false},cometpup:{heldItem:'share_bell'}}};
  const stable=structuredClone({parent,field});
  const {b,trainer,ctx,saves}=fixture(field,parent);
  assert.equal(b.training.heldItem('heximp'),null);
  assert.equal(b.makePet('heximp',12).item,null);
  assert.equal(b.makePet('tumblet',12,{item:null}).item,null);
  assert.equal(b.makePet('tumblet',12,{item:'hot_coal'}).item,'hot_coal');
  assert.equal(b.makePet('tumblet',12).item,'training_weights');
  assert.equal(trainer.buildParty()[0].item,'share_bell');
  const lead=await b.pickStarter(['tumblet'],20);
  assert.equal(lead.item,'training_weights');
  assert.equal(saves.at(-1).party[0].item,'training_weights');
  b.store.tools.golden=1;
  b.autoPick=(st,list)=>list.find(a=>a.type==='befriend'&&a.tool==='golden');
  assert.equal((await b.start({wild:{species:'cometpup',level:3}})).outcome,'befriend');
  assert.equal(b.store.party[1].item,'share_bell');
  assert.deepEqual({parent,field},stable);
  b.dispose();
  parent.petGrowth.species.tumblet.heldItem='leftover_crumbs';
  const reopened=createBattleWorld(ctx);
  assert.equal(reopened.store.party[0].item,'training_weights');
  assert.equal(reopened.store.party[1].item,'share_bell');
  assert.equal(reopened.makePet('tumblet',20).item,'leftover_crumbs');
  reopened.dispose();
  const fresh=fixture();
  assert.equal(fresh.b.makePet('tumblet',20).item,null);fresh.b.dispose();
  console.log('PASS project and area equipment, script overrides, starter, trainer and capture, reopen after a setting change, no leakage');
}
{
  const defaults={species:{tumblet:{heldItem:'lucky_coin'}}};
  for(const bad of [false,null,0,'','none',{},[],['badge_sand'],'constructor','__proto__']){
    const local={species:{tumblet:{heldItem:bad}}};
    assert.equal(E.petItem(defaults,local,'tumblet'),bad===false?null:'lucky_coin');
  }
  for(const item of Object.keys(E.ITEMS)){
    const settings={species:{deckcrab:{heldItem:item}}};
    const {b}=fixture(settings);
    const rec=b.makePet('deckcrab',5);
    assert.equal(rec.item,item);
    for(const noItems of [false,true]){
      const state=E.createBattle({seed:'safe',sides:[{party:[rec]},{party:[b.makePet('cometpup',5)]}],rules:{noItems}});
      const fighter=E.activePet(state,0);
      assert.equal(fighter.itemStart,item);
      if(noItems)assert.equal(fighter.item,null);
      assert.ok(E.legalActions(state,0).length>0);
      assert.equal(rec.item,item);
    }
    b.dispose();
  }
  console.log('PASS',Object.keys(E.ITEMS).length,'assigned items enter the arena with or without items allowed, malformed overrides inherit');
}
{
  const {b,saves}=fixture({species:{cometpup:{heldItem:'share_bell'}}});
  const empty=b.givePet('tumblet',30,{moves:['light_fingers']});
  b.store.tools.golden=1;
  let borrowed=null,first=true;
  b.autoPick=(state,legal)=>{
    if(first){first=false;return move(state,legal)}
    borrowed=E.activePet(state,0).item;
    return legal.find(a=>a.type==='befriend'&&a.tool==='golden');
  };
  const outcome=await b.start({wild:{species:'cometpup',level:34}});
  assert.equal(outcome.outcome,'befriend');
  assert.equal(borrowed,'share_bell');
  assert.equal(empty.item,null);
  assert.deepEqual(saves.at(-1).party.map(r=>r.item),[null,'share_bell']);
  b.dispose();
  console.log('PASS Light Fingers borrows an item in battle, then befriending returns exactly one to the original holder');
}
