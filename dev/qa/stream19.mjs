import {makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const parts=[];
const add=(type,x,y,z)=>parts.push({type,pos:[x,y,z],scale:[1,1,1],yaw:0,rot:0,props:{},id:'r'+parts.length});
add('start',0,1,0);
for(let sector=0;sector<10;sector++){
 for(let x=0;x<16;x++)for(let z=0;z<16;z++)add('block',sector*300+x*2,0,z*2);
 add('tree',sector*300+8,1,4);
}
const w=await makeWorld({version:1,name:'Islands',settings:{},parts});
const b=w._batch, c=w.deps.camera, scene=w.ctx.scene;
assert.ok(b.stream);
const tick=()=>{scene.updateMatrixWorld();scene.onBeforeRender()};
const view=x=>{c.position.set(x,6,10);c.lookAt(x,0,0);w.player.pos.x=x;tick()};
view(0);
const first=b.stats.resident;
assert.ok(first>0 && first<b.stats.regions/2);
const cold=w.entities.find(e=>e.pos.x===2700 && b.has(e));
assert.ok(cold.colliders.length>0);
assert.ok(b.unbatch(cold));assert.equal(first,b.stats.resident);
assert.ok(cold.object3D.parent && cold.object3D.visible);
view(180);for(let i=0;i<10;i++)tick();
assert.ok(b.stats.prefetched);
view(900);for(let i=0;i<130;i++)tick();
assert.ok(b.stats.evictions>0);
view(0);assert.ok(b.stats.required>first);
assert.equal(b.root.children.length,b.stats.meshesOut);
console.log({first,...b.stats});
const before=b.stats.required;
c.lookAt(300,0,10);tick();assert.ok(b.stats.required>before);
const next=w.entities.find(e=>b.has(e)&&e.pos.x===300);
w._remove(next);
assert.ok(!b.has(next));assert.equal(b.root.children.length,b.stats.meshesOut);
w.restart();view(0);
assert.notEqual(w._batch,b);assert.equal(b.root.children.length,0);
assert.equal(w._batch.stats.resident,first);
assert.ok(w.byId.get(next.id).alive);
w.dispose();tick();assert.equal(b.root.children.length,0);
console.log('camera turn, unbatch, removal, restart and disposal passed');
for(const streaming of ['always','auto','off']){
 const v=await makeWorld({version:1,name:'Tiny',settings:{streaming},parts:parts.slice(0,18)});
 assert.equal(!!v._batch.stream,streaming==='always');
 v.dispose();
}
