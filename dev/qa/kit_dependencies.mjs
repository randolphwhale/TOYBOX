import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {kitsFor} from '../../src/kits/load.js';
import {isKartPiece} from '../../src/parts/ownKarts.js';
import {sampleLevel} from '../../src/sampleLevel.js';
const {registry}=await engine();
const level=(type,props={},ext={})=>({version:1,name:'Kit probe',settings:{},ext,parts:[
  ...sampleLevel.parts.slice(0,2),...(type?[{type,id:'probe',pos:[0,1,5],scale:[1,1,1],yaw:0,rot:0,props}]:[])]});
const probe=w=>w.entities.find(e=>e.part?.id==='probe');
assert.deepEqual(kitsFor(level('vendor_stall',{stock:'heart, key'}),true),[]);
assert.deepEqual(kitsFor(level('vendor_stall',{stock:'heart, bt_storage:99'}),true),['battle']);
assert.deepEqual(kitsFor(level('realm_reward_chest',{loot:'coins'}),true),[]);
for (const d of registry.allDefs().filter(d=>d.id==='vendor_stall'||d.id.startsWith('shop_'))) {
  const w=await makeWorld(level(d.id,{stock:'heart, rpg:fish_pie:8'}));
  assert.equal(probe(w).stock[1]?.give,'rpg:fish_pie',d.id);
  assert.equal(probe(w).stock[1]?.price,8);
  w.dispose();
}
const chest=await makeWorld(level('realm_reward_chest',{loot:'rpg'}));
let roll;
const L=chest.ctx.loot, original=L.roll; // without the RPG kit
assert.equal(chest.ctx.kits.rpg,undefined);
L.roll=(id,...args)=>{roll=id;return original(id,...args)};
probe(chest).openUp();
assert.equal(roll,'realm_hoard');
chest.dispose();
const gift=await makeWorld(level(null,{}, {rules:[{id:'gift',when:{on:'levelStart'},then:[{do:'givePet',value:'Heximp'}]}]}));
for(let i=0;i<8;i++)gift.update(1/60);
assert.equal(gift.ctx.kits.battle.store.party.length,1);
assert.ok(gift.ctx.scene.getObjectByName('battle-companion'));
gift.dispose();
for (const [verb,kit] of Object.entries({giveAbility:'quest',giveCard:'cards',setView:'view',resetPuzzle:'puzzle',addScore:'mode',startRace:'kart',startBattle:'battle'})){
  assert.deepEqual(kitsFor(level(null,{}, {rules:[{then:[{do:verb}]}]}),true),[kit]);
}
assert.deepEqual(kitsFor(level(null,{}, {rules:[{then:[{do:'startQuest'}]}]}),true),[]);
let tracks=0, karts=0;
for (const d of registry.allDefs().filter(d=>d.kit==='kart' && !/^(kt|kart)_/.test(d.id))){
  const w=await makeWorld(level(d.id));
  const track=w.ctx.kits.kart.track.service;
  track.ensure();
  if (isKartPiece(d.id)) {
    assert.ok(probe(w)?.isKart,d.id);
    assert.ok(!track.segs.some(s=>s.partType===d.id),d.id);
    karts++;
  } else {
    assert.ok(track.segs.some(s=>s.partType===d.id),d.id);
    tracks++;
  }
  w.dispose();
}
console.log('PASS vendors, dungeon chest, gift, rule loading,',karts,'karts and',tracks,'themed tracks');
