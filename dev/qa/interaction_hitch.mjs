import {engine} from './lib.mjs';
import assert from 'node:assert/strict';
await engine();
const {Input,BUTTONS}=await import('../../src/play/Input.js');
for(const [delay,change,expect] of [[600,'same',true],[600,'swap',false],[600,'dead',false],[600,'none',false],[1500,'same',false]]){
 const i=Object.create(Input.prototype);
 i._latch=Object.fromEntries([...BUTTONS,'pause'].map(k=>[k,{}]));
 const hub={near:change==='none'?null:{}};
 i.player={ctx:{_npcHub:hub}}; i.instantRetry=true;i._tapLatch={};i._mouse={};
 i._lastPoll=performance.now();i._press('action',true);i._press('action',false);i._press('jump',true);
 if(change==='swap')hub.near={};
 if(change==='dead')i.player.dead=true;
 i._dropStale(i._lastPoll+delay);
 assert.equal(i._latch.action.down,expect);assert.equal(i._latch.jump.down,false);
}
console.log('PASS 5 interaction hitch scenarios');
for(const [held,dead,delay] of [[true,false,600],[false,false,600],[true,true,600],[true,false,1500]]){
 const i=Object.create(Input.prototype);
 i._latch=Object.fromEntries([...BUTTONS,'pause'].map(k=>[k,{}]));
 i.player={dead};i.enabled=true;i._actionHeld=()=>held;i.instantRetry=true;i._tapLatch={};i._mouse={};
 i._lastPoll=performance.now();i._press('jump',true);i._dropStale(i._lastPoll+delay);
 assert.equal(i._latch.jump.down,held&&!dead&&delay<1200);
}
console.log('PASS held, released, dead and expired jump');
