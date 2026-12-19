import assert from 'node:assert/strict';
import {makeWorld} from './lib.mjs';
import {sampleLevel} from '../../src/sampleLevel.js';
import {SEASONAL_RECIPES, ensureSatchel} from '../../src/systems/satchel.js';
import {scheduleIssues} from '../../src/systems/calendar.js';

const shop={id:'market',type:'vendor_stall',pos:[0,1,4],rot:0,yaw:0,scale:[1,1,1],
  props:{name:'Market',opening:'08:00-18:00',stock:'key:3x1@winter, mana:3@summer, heart:2',restock:true}};
const settings={calendar:{source:'story',date:'2028-01-01',start:7}};
const quest={id:'winter',name:'Winter pie',available:'winter day',autoStart:true,steps:[
  {type:'visit',where:'Market',radius:10,during:'winter 08:00-18:00'},
  {type:'donate',what:'carp'},
  {type:'decorate',what:'stool',n:2},
  {type:'make',item:'winter_bundle'}
]};
const level={version:1,settings,name:'Crossing',parts:[...sampleLevel.parts.slice(0,2),shop],ext:{rpg:{quests:[quest]},quest:{v:1},home:{v:1}}};
const w=await makeWorld(level);
const tick=()=>{for(let i=0;i<42;i++)w.update(1/60)};
const stall=w.entities.find(e=>e.part.id==='market');
const {clock,game,kits}=w.ctx;
const {rpg,home}=kits;
tick();
assert.equal(rpg.questState('winter'),'none');
stall.openShop();
assert.ok(!stall.hub.shop);
clock.calendar.advance(1);tick();
assert.equal(rpg.questState('winter'),'active');
assert.equal(rpg.curStep('winter').type,'donate');
home.home.museum.carp=1;tick();
assert.equal(rpg.curStep('winter').type,'decorate');
const original=home.decor.zones;
home.decor.zones=()=>[{data:()=>({items:[['stool'],['stool']]})}];
tick();home.decor.zones=original;
assert.equal(rpg.curStep('winter').type,'make');
assert.ok(kits.quest.meets('calendar:winter 08:00-18:00').ok);
assert.ok(!kits.quest.meets('calendar:summer').ok);
game.addSparks(20,'seed');const sparks=game.sparks;
stall.openShop();
assert.deepEqual(stall.stock.map(s=>s.give),['key','heart']);
assert.ok(stall.buy(0));
assert.ok(!stall.buy(0));
clock.calendar.advance(12);
assert.ok(!stall.buy(1));assert.equal(game.sparks,sparks-3);
stall.hub.closePanel();
clock.calendar.advance(12);
assert.equal(stall.stock[0].sold,0);
const bag=ensureSatchel(w.ctx);
bag.add('cloth',2);bag.add('wood',1);
assert.equal(bag.craft(SEASONAL_RECIPES.find(r=>r.id==='autumn_bundle')),false);
assert.ok(bag.craft(SEASONAL_RECIPES.find(r=>r.id==='winter_bundle')));
assert.equal(bag.count('trap_snare'),2);
tick();assert.equal(rpg.questState('winter'),'done');
clock.calendar.setSeason('summer');
assert.equal(stall.stock[0].give,'mana');
assert.ok(scheduleIssues('rain snow',level).length);
assert.ok(scheduleIssues('2027-02-29',level).length);
w.dispose();
console.log('PASS timed access, stock rotation, closure and refill, exploration gate, RPG offers and visits, donation and room state, seasonal crafting');
