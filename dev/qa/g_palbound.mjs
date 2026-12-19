// Validate the route tables against the actual battle engine, then enter the lab, collect a starter and test paired captains.
import assert from 'node:assert/strict';
import {openGame} from './lib_game.mjs';
import {heavySlot} from './lib.mjs';
heavySlot('g_palbound');
const g=await openGame('tb-palbound');
const {parseTable,parseParty}=await import('../../src/kits/battle/world/overworld.js');
const {DUELIST}=await import('../../src/kits/cards/data.js');
const {isUnlocked,finaleLevel}=await import('../../src/game/GameProject.js');
const list=Object.keys(g.game.levels);
const levels=list.map(id=>g.runner.levelFor(id));
const B=g.world().ctx.kits.battle;
const all=levels.flatMap(l=>l.parts);
const by=t=>all.filter(p=>p.type===t);
assert.equal(list.length,26);
assert.equal(by('bt_leader').length,16);
assert.equal(new Set(by('bt_leader').map(p=>p.props.type)).size,16);
assert.equal(by('bt_zone').length,18);
for(const z of by('bt_zone'))assert.equal(parseTable(B,z.props.pets).length,4,z.props.name);
for(const t of [...by('bt_trainer'),...by('bt_leader')])if(t.props.party)assert.equal(parseParty(B,t.props.party,5).length,t.props.party.split(',').length,t.props.party);
for(const d of by('card_duelist'))assert(DUELIST[d.props.duelist],d.props.duelist);
assert.equal(by('rpg_quest_giver').length,24);
assert.equal(by('bt_static').length,8);
const trainers = [...by('bt_leader'),...by('bt_trainer')];
assert.equal(new Set(trainers.map(t=>t.id)).size,trainers.length,'A trainer shares its saved battle identity');
for (const t of by('bt_static')) assert(B.speciesFor(t.props.species));
assert.equal(finaleLevel(g.game),'stair');
const s={cleared:{}};
for(const id of list){
 assert(isUnlocked(g.game,s,id),id);s.cleared[id]=true;
}
assert.equal(g.levelId(),'lab');
const ent=type=>g.world().entities.find(e=>e.part?.type===type);
g.frames(5);
assert(ent('goal_star').inactive);
await ent('bt_starter').use();
g.frames(40);
assert.equal(B.store.party.length,1);assert(g.save.getFlag('first_pal'));assert(!ent('goal_star').inactive);
g.travel('ring0');g.frames(5);
const battle=g.world().ctx.kits.battle;
assert.equal(battle.store.party.length,1);
assert(ent('goal_star').inactive);
for(const sp of ['deckcrab','heximp','volthound','nipfox','puffling'])battle.givePet(sp,10);
for(const name of ['Captain Pyre','Captain Rosalind']){
  battle.healParty();
  const trainer=battle.trainerByName(name);assert(trainer,name);
  const result=await battle.start({trainer});
  assert.equal(result?.outcome,'win',name);
  assert(g.save.getFlag(trainer.flag));
  g.frames(10);
  assert.equal(ent('goal_star').inactive,name==='Captain Pyre');
}
assert.equal(battle.store.badges.length,2);
g.travel('ring0');g.frames(45);assert(!ent('goal_star').inactive);
assert.deepEqual(g.close(),[]);
console.log('PASS Palbound tables, unlocks, starter, battle engine, badges, reverse captain order, saved exit');

// Check every stage loads and its exit respects the full set of required victories.
// Drive event boundaries directly here, keeping the real battles above independent.
const G=await openGame('tb-palbound',{unlockAll:true});
for (const id of list){
  assert(G.travel(id)); G.frames(4);
  const w=G.world(), ctx=w.ctx, goal=w.entities.find(e=>e.part.type==='goal_star');
  assert(goal.inactive,id+' exit visible before milestones');
  const flags=w.level.ext.rules.filter(r=>r.then.some(a=>a.group==='finish')).map(r=>r.when.flag);
  assert(flags.length,id);
  for(const r of w.level.ext.rules){
    if(['petBefriended','battleWon'].includes(r.when.on)){
      ctx.rules.fire(r.when.on,{group:r.when.group,groups:[r.when.group]});
      assert(G.save.getFlag(r.then[0].flag),r.when.group);
    }
  }
  for (const flag of flags){
    ctx.rules.flags.set(flag,true); G.frames(3);
    if(!['lab','legends'].includes(id)&&flags.at(-1)!==flag)assert(goal.inactive,id+' opened early');
  }
  G.frames(30); assert(!goal.inactive,id+' blocked after milestones');
  for(const t of w.entities.filter(e=>e.part.type==='bt_trainer'||e.part.type==='bt_leader')){
    assert(!t.inactive,id+' hidden opponent');
    assert(t.buildParty().length>=2,id+' invalid team');
  }
}
assert.deepEqual(G.close(),[]);
console.log('PASS all 26 live maps, trainer teams, battle rule bindings and exit conditions');
