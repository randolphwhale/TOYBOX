import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {lookoutTour} from '../../src/parts/galleryTour.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
for(const view of ['free','first']){
 const l=lookoutTour();l.ext.view.preset=view;
 const w=await makeWorld(l);
 try{
 const i=stubInput();setInput(w,i);
 const tick=n=>{while(n-->0)w.update(1/60)};
 tick(10);
 const guards=w.entities.filter(e=>['watch_nest','watch_rack'].includes(e.part.type));
 const bull=w.entities.find(e=>e.part.type==='watch_relay');
 const o=w.player.pos.clone();o.y+=1;
 const dir=bull.pos.clone().sub(o);dir.y+=1;dir.normalize();
 w.ctx.combat.fire('borrow_seed',{owner:w.player,from:o,dir,aimed:true});
 tick(65);
 console.log(view,guards.map(e=>e.sleep),bull.cool);
 assert.equal(guards.length,2);
 assert.ok(guards.every(g=>g.sleep>6.8&&g.lock===0));
 tick(490);assert.ok(guards.every(g=>!g.sleep));
 }finally{w.dispose()}
}
