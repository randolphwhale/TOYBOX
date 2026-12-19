import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {glassTour} from '../../src/parts/glassPipes.js';
import {borrowTour,galleryTour} from '../../src/parts/galleryTour.js';
import {fitOutline,cleanArt,designs} from '../../src/parts/polygonDecor.js';
import {pipeReport} from '../../src/editor/PipeBuilder.js';
const {registry}=await engine();await registry.ensureAll();
for(const d of designs){
 const art=cleanArt(d);art.hit.kind='box';fitOutline(art);
 for(const l of art.layers)for(const [x,y] of l.pts)assert.ok(Math.abs(x-art.hit.x)<=art.hit.w/2+.0001&&y<=art.hit.y+art.hit.h+.0001);
}
for(const mode of ['scope','ride','fly','lock','wall']){
 const l=mode==='scope'?galleryTour():mode==='ride'?glassTour():borrowTour();
 if(mode==='scope')l.parts.find(a=>a.type==='gear_gallery_carbine').type='gear_gallery_scope';
 if(mode==='ride'){
  const t=l.parts.find(a=>a.type==='glass_coin');t.type='glass_patrol';
  const report=pipeReport(l.parts.filter(a=>a.type.startsWith('glass_')),t);
  assert.equal(report.open,0);assert.equal(report.bad,0);console.log(report);
 }
 if(mode==='lock')l.parts.find(a=>a.type==='enemy_flyer').props.$form='off';
 if(mode==='wall')l.parts.push({id:'wall',type:'block',pos:[0,0,-2],scale:[6,6,.2],yaw:0,rot:0,props:{}});
 const w=await makeWorld(l);try{
  const i=stubInput();setInput(w,i);
  const p=w.player,tick=n=>{while(n-->0){w.update(1/60);i.clearEdges()}};
  if(mode==='scope'){
   tick(20);i.aim.held=true;tick(22);console.log(w.camera.camera.fov,w.ctx.firstPerson.scoped);
   assert.ok(w.ctx.firstPerson.scoped&&w.camera.camera.fov<35);
   i.aim.held=false;tick(10);assert.ok(!w.ctx.firstPerson.scoped);
  }else if(mode==='ride'){
   p.pos.set(0,.02,-10);
   tick(220);assert.ok(w.pipes.patrols.length===1);assert.equal(w.game.hearts,2);
  }else{
   tick(4);i.action.pressed=i.crouch.held=true;tick(2);i.crouch.held=false;
   if(mode==='fly'){
    assert.equal(w.borrow.host?.part.type,'enemy_flyer');
    i.jump.held=true;i.move.z=1;tick(98);i.jump.held=false;tick(146);
    console.log('flight',p.pos.toArray());assert.ok(p.pos.z>19&&p.pos.y>5);
    i.move.z=0;i.action.pressed=true;tick(2);assert.ok(!w.borrow.host);for(let j=0;j<65&&!w.game.finished;j++){tick(1);if(j%12===0)console.log(j,p.pos.toArray(),p.vel.toArray(),p.state)};console.log('arrival',p.pos.toArray(),w.game.finished);assert.ok(w.game.finished);
   }else assert.ok(!w.borrow.host);
  }
  console.log(mode,'pass');
 }finally{w.dispose()}
}
