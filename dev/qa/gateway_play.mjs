import {openGame,resolveGame} from './lib_game.mjs';
import {newRoom,room,roomLinks} from '../../src/game/Areas.js';
import assert from 'node:assert/strict';
const game=await resolveGame('tb-school');
const {putLevel}=await import('../../src/game/GameProject.js');
const id=Object.keys(game.levels)[0];game.id='qa-crossing';game.saveSlots=3;
const part=(type,x,z,props={},scale=[1,1,1])=>({id:type,type,pos:[x,1,z],scale,props,rot:0,yaw:0});
const lvl={version:1,name:'Routes',settings:{},parts:[part('start',0,0),{...part('block',0,0,{},[30,1,30]),pos:[0,0,0]}]};
const dest=newRoom(lvl,'Interior');const target='area:'+dest;
room(lvl,dest).memory={health:'reset'};
const a=lvl.ext.atlas;a.memory={health:'game',signals:'area',elapsed:'level',loot:'area',rules:'area'};
lvl.ext.rules=[{id:'one',once:true,when:{on:'levelStart'},then:[{do:'toast',text:'Hi'}]}];
for(const t of ['enter','stand','signal','edge'])lvl.parts.push(part('gateway_'+t,4,3,{target,delay:.5,channel:t==='signal'?'Transfer':'',direction:'forward'},[1.5,2,2]));
lvl.parts.push(part('switch',8,3,{mode:'timed',time:8,channel:'Timed'}),part('locked_door',-8,3),part('gem',9,7,{$revisit:'fresh'}),part('enemy_walker',-10,0),part('teleporter',0,-5,{target}));
assert.deepEqual(roomLinks(lvl).issues,[]);
putLevel(game,id,lvl);
const G=await openGame(game,{from:id,quiet:false});
const ctx=()=>G.world().ctx,find=t=>G.world().entities.find(e=>e.part.type===t);
try{
 G.frames(3);
 const rule=ctx().rules.get('one');assert.ok(rule?.latched);
 ctx().game.hearts=1;ctx().game.time=23;
 find('switch').activate();find('locked_door').unlocked=true;find('gem').collect(ctx());
 find('enemy_walker').dead=true;
 const pass=()=>{assert.equal(ctx().level.ext.atlas.current,dest);assert.equal(ctx().game.hearts,3);assert.ok(G.runner.travelTo('area:main'));assert.equal(ctx().game.hearts,1)};
 for(const mode of ['enter','stand','signal','edge']){
   const e=find('gateway_'+mode),p=G.hero();
   p.pos.set(4,1,-6);e.step(.1,ctx());
   if(mode==='signal'){ctx().signals.set('Transfer',true);e.step(.1,ctx())}
   else if(mode==='edge'){p.pos.z=14;e.step(.01,ctx())}
   else{
     p.pos.z=3;p.grounded=false;
     if(mode==='stand'){e.step(.65,ctx());assert.equal(G.world().level.ext.atlas.current,'main');p.grounded=true}
     e.step(.25,ctx());assert.equal(G.world().level.ext.atlas.current,'main');e.step(.3,ctx());
   }
   pass();assert.equal(ctx().game.time,23);assert.equal(find('switch').timer,8);
   assert.ok(find('locked_door').unlocked);assert.ok(find('enemy_walker').inactive);assert.ok(!find('gem').inactive);
   assert.ok(ctx().rules.get('one').latched);
 }
 const tele=find('teleporter');G.hero().pos.set(0,1.36,-5);tele.step(.5,ctx());pass();
 console.log('PASS four gateway modes, teleporter, arrival guards, scaled edge crossing, timer, one-shot event, lock, switch, per-piece exception and enemy memory');
}finally{G.close()}
