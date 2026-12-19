import assert from 'node:assert/strict';
import {makeWorld} from './lib.mjs';
const parts=[];
const add=(type,x,y,z)=>parts.push({type,id:'p'+parts.length,pos:[x,y,z],scale:[1,1,1],rot:0,yaw:0,props:{}});
add('start',0,1,0);
for(let x=-20;x<20;x++)for(let z=-20;z<20;z++)add('block',x*2,0,z*2);
const w=await makeWorld({version:1,name:'churn',settings:{},parts});
w.update(1/60);
const grid=w._fixedGrid, q=()=>w.entitiesInRadius(w.player.pos,5);
for(let i=0;i<160;i++){
 const coin=w.spawn('coin',{pos:[3,1,1]});
 const hits=q();
 assert(hits.at(-1)===coin);
 assert.deepEqual(hits,w.entities.filter(e=>hits.includes(e)));
 w.despawn(coin);
 assert(!q().includes(coin));
 assert.equal(w._fixedGrid,grid);
}
const block=q().find(e=>e.part?.type==='block');
w.despawn(block);assert(!q().includes(block));assert.notEqual(w._fixedGrid,grid);
w.restart();w.update(1/60);assert.equal(w.entities.length,parts.length);
w.dispose(); console.log('PASS 160 spawns and removals, terrain invalidation, order and restart');
