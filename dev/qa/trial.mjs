import {engine, makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import {trialFor} from '../../src/editor/tryPart.js';
const {registry}=await engine();let count=0;
for(const d of registry.allDefs()){
 if(d.hidden)continue;
 const {level}=trialFor(d);
 assert.equal(level.parts.filter(p=>p.type==='start').length,1,d.id);
 assert.ok(level.parts.every(p=>registry.getDef(p.type)&&p.pos.every(Number.isFinite)),d.id);
 assert.ok(level.parts.some(p=>p.type===d.id));count++;
}
for(const type of ['bt_starter','bt_zone','switch','door','teleporter','warp_tube','pz_block','kart_racer','ground_slab','home_house_bakery','start','card_binder']){
 const selection={type,props:{channel:'C'},scale:[1,1,1]}, {level}=trialFor(registry.getDef(type),selection);
 const w=await makeWorld(level);
 for(let f=0;f<30;f++)w.update(1/60);
 assert(!w.player.dead && w.player.pos.y>=.8,type);
 if(type==='bt_starter')assert.equal(w.ctx._npcHub.inter.size,1);
 if(type==='switch')assert.equal(level.parts.find(p=>p.type==='door').props.channel,'C');
 w.dispose();
 assert.deepEqual(selection.props,{channel:'C'});
}
console.log('PASS '+count+' maker stage definitions, 12 playable samples and immutable selection');
