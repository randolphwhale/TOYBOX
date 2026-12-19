import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
for(const kind of ['water','water_round','water_poly']){
 const w=await makeWorld({name:kind,version:1,settings:{killY:-40},parts:[part('start',[0,6,0]),part(kind,[0,0,0],[2,kind==='water_poly'?2:4,2]),part('block',[0,-1,0],[18,1,18])]});
 const p=w.player,i=stubInput();setInput(w,i);
 const events=[];let j=0;
 w.ctx.particles.burst=(k,pos,o)=>{if(k==='splash')events.push([j,+pos.y.toFixed(3)])};
 for(;j<260;j++){if(j===180)i.jump.held=i.jump.pressed=true;w.update(1/60);i.clearEdges()}
 console.log(kind,p.state,p.swimSub,events);
 assert.equal(events.length,3);
 assert(events.every(e=>Math.abs(e[1]-4)<.01));
 assert.equal(p.swimSub,'surface');
 w.dispose()
}
const {Particles}=await import('../../src/gfx/particles.js');
const fx=new Particles(new THREE.Scene());
fx.burst('bubble',new THREE.Vector3(),{count:4});assert.equal(fx.pools.ring.list.length,0);
fx.burst('splash',new THREE.Vector3(),{count:12,speed:1000,noRing:true});assert.equal(fx.pools.ring.list.length,0);
assert(fx.pools.puff.list.every(p=>p.vel.length()<6));console.log('bounded spray and isolated bubbles');
