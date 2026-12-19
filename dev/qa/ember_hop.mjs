import {makeWorld,setInput,stubInput} from './lib.mjs';
import assert from 'node:assert/strict';
const parts=['ground_slab','start'].map((type,i)=>({type,id:'p'+i,pos:[0,i,0],props:{},scale:[1,1,1],yaw:0,rot:0}));
const w=await makeWorld({name:'Ember',version:1,settings:{},parts});
const p=w.player,i=stubInput();setInput(w,i);
const step=()=>w.update(1/60);
function until(fn){for(let j=0;j<130;j++){step();if(fn())return;}throw Error(p.state+' '+p.vel.y)}
until(()=>p.grounded);p.givePowerup('blaster');
i.jump.pressed=i.jump.held=true;
until(()=>p.vel.y<-.2&&!p.grounded);
i.attack.pressed=true;step();
assert.ok(p.emberSpent&&p.vel.y>8&&p.fireballs[0].body.vel.y<0);
until(()=>p.vel.y<-.2);
i.attack.pressed=true;step();
assert.ok(p.vel.y<0&&p.fireballs.length===2);
until(()=>p.grounded);step();assert.equal(p.emberSpent,false);
w.dispose();console.log('PASS Ember Orb recoil, repeat prevention, landing reset');
