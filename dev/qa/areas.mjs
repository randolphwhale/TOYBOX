import {openGame,resolveGame} from './lib_game.mjs';
import {newRoom,atlas,room,switchRoom,areaParts} from '../../src/game/Areas.js';
import assert from 'node:assert/strict';
const game=await resolveGame('tb-school');
const {putLevel,getLevel,levelStats}=await import('../../src/game/GameProject.js');
game.id='qa-travel-17';game.saveSlots=3;game.options.memory={health:'game',purse:'level',gear:'game',home:'game',rpg:'game',pets:'game',flags:'area',rules:'area',signals:'area',loot:'area',foes:'area'};
const [a,b]=Object.keys(game.levels);
const piece=(type,x,props={})=>({id:'t'+x,type,scale:[1,1,1],pos:[x,1,0],yaw:0,rot:0,props});
const l={version:1,name:'Atrium',settings:{},parts:[piece('start',0),{...piece('block',1),pos:[0,0,0],scale:[30,1,20]},piece('coin',6),piece('enemy_walker',8),piece('bonus_star',10)]};
putLevel(game,b,structuredClone(l));
const id=newRoom(l,'Loft');
room(l,id).level.parts.push(piece('entry_point',3,{name:'stairs'}),piece('bonus_star',5));
l.ext.vars={score:{value:4}};
l.ext.rules=[{id:'first',once:true,when:{on:'start'},then:[{do:'toast',text:'Welcome'}]}];
switchRoom(l,id);putLevel(game,a,l);
assert.equal(areaParts(getLevel(game,a)).length,9);
assert.equal(levelStats(game,a).stars.length,2);
const G=await openGame(game,{from:a,unlockAll:true,quiet:false});
const ctx=()=>G.world().ctx;
try{
 assert.equal(G.levelId(),a);assert.ok(ctx().journey);assert.equal(G.world().level.parts.length,5);
 G.frames(3);ctx().game.hearts=2;ctx().game.coins=23;
 ctx().signals.set('gate',true);ctx().signals.setValue('count',14);
 ctx().rules.flags.set('torch',true);ctx().rules.vars.set('score',13);
 ctx().save.data.home.design='azure';ctx().save.data.bag={fish_pie:55};ctx().save.data.party=[{nickname:'QA'}];
 G.world().entities.find(e=>e.part?.type==='coin').collect(ctx());
 assert.equal(G.runner.travelTo('area:'+id+'#missing'),false);
 assert.equal(G.runner.travelTo('area:'+id+'#stairs'),true);
 assert.equal(G.hero().pos.x,3);assert.equal(ctx().game.hearts,2);assert.equal(ctx().game.coins,24);
 assert.equal(ctx().rules.flags.get('torch'),false);assert.equal(ctx().signals.get('gate'),false);
 assert.equal(ctx().save.data.home.design,'azure');assert.equal(ctx().save.data.bag.fish_pie,55);assert.equal(ctx().save.data.party[0].nickname,'QA');
 ctx().game.hearts=1;assert.ok(G.travel(b));assert.equal(ctx().game.hearts,1);assert.equal(ctx().game.coins,0);
 assert.ok(G.travel(a));assert.equal(ctx().game.coins,24);assert.equal(ctx().signals.get('gate'),true);assert.equal(ctx().signals.value('count'),14);
 assert.equal(ctx().rules.flags.get('torch'),true);assert.equal(ctx().rules.vars.get('score'),13);
 assert.ok(G.world().entities.find(e=>e.part?.type==='coin').inactive);
 assert.ok(G.travel(b));G.save.commit();console.log('PASS area routing, entrance validation, health, coins, flags, channels, variables, kit records and pickups');
}finally{G.close()}
const H=await openGame(game,{from:a,fresh:false,unlockAll:true,quiet:false});
try{assert.equal(H.world().ctx.game.coins,24);assert.ok(H.world().ctx.rules.flags.get('torch'));console.log('PASS save reload')}finally{H.close()}
const hub={...structuredClone(l),ext:{battle:{levelCap:70},rpg:{startLevel:3},home:{test:true}},parts:[piece('start',0),{...piece('block',1),pos:[0,0,0],scale:[15,1,15]}]};
putLevel(game,a,hub);
game.id='qa-transfers';
const R=await openGame(game,{from:a,unlockAll:true,quiet:false});
try{
 const c=R.world().ctx;
 const starter=await c.kits.battle.pickStarter(['tumblet'],5);
 c.growth.giveXp(9,'test');const xp=c.growth.xp;assert.ok(xp>0);
 c.kits.home.home.plots.house={wall:'red',items:[{id:'desk',x:1,z:3}]};
 c.equipment.give('base_wooden_sword');
 R.frames(3);assert.ok(R.travel(b));R.frames(2);
 const next=R.world().ctx;
 assert.equal(next.kits.battle.store.party[0].species,starter.species);
 assert.equal(next.growth.xp,xp);
 assert.ok(next.equipment.has('base_wooden_sword'));
 assert.ok(R.travel(a));assert.equal(R.world().ctx.kits.home.home.plots.house.items[0].z,3);
 console.log('PASS live starter and XP transfer to plain level, weapon and home layout restoration');
}finally{R.close()}
