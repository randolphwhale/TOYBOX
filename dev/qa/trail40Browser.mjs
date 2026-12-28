// The unmodified Harbour Moon lesson. Perform three ordinary jumps from
// keyboard events. Compare drawn ribbon vertices before and after the fix.
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import {islandTour} from '../../src/parts/gravityShowcase.js';
import assert from 'node:assert/strict';
const out=opt('out','../pass40/harbour'),before=opt('before',''),file=opt('file','../Toybox-Builder.html');
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const report=[];
 for(const [name,html] of [['old',before],['new',file]]){
  if(!html)continue;
  const page=await b.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))});
  await page.setViewport({width:1024,height:576});await page.setOfflineMode(true);
  await page.goto(pathToFileURL(html).href+'?notitle');
  await page.waitForFunction(()=>!!window.app?.editor,{timeout:150000});await page.keyboard.press('Escape');
  await page.evaluate(async level=>{
    app.renderer.setAnimationLoop(null);await app.loadPlay();
    await app.editor.registry.ensureFor(level);app.enterPlay({level});
    let mx=0,dt=1/60;window.advance=(n,paint)=>{
     const w=app.world,p=w.player,m=p.model;
     for(let j=0;j<n;j++){
      w.update(dt);app.hud.update(dt);app.particles?.update?.(dt);app.env?.update?.(dt,p.pos);
      const tr=m.trail;if(!tr?.visible)continue;
      tr.updateWorldMatrix(true,false);
      const attrs=tr.geometry.attributes.position;
      const v=p.pos.clone().fromBufferAttribute(attrs,0).lerp(p.pos.clone().fromBufferAttribute(attrs,1),.5).applyMatrix4(tr.matrixWorld);
      const chest=p.pos.clone().set(0,.75*p.scale,0).applyQuaternion(m.root.quaternion).add(m.root.position);
      mx=Math.max(mx,chest.distanceTo(v));
     }
     if(paint)app.renderer.render(app.scene,app.camera);
     return {state:p.state,visible:m.trail.visible,coins:w.game.coins,at:p.pos.toArray().map(n=>+n.toFixed(4)),max:+mx.toFixed(6),fault:!!w._pErr||p.dead||w.entities.some(e=>e._errd)};
    };
    advance(30);
  },islandTour());
  const step=async(n,label)=>{
   const v=await page.evaluate(({n,label})=>advance(n,!!label),{n,label});
   if(label){
    console.log(name,label,JSON.stringify(v));
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await page.screenshot({path:out+'/'+name+'-'+label+'.png'});
   }
   assert(!v.fault);return v;
  };
  await page.keyboard.down('w');await step(24);
  for(const n of [27,28,0]){
   await page.keyboard.down('Space');await step(5);await page.keyboard.up('Space');await step(n);
  }
  const v=await step(4,'throw');assert.equal(v.state,'jump3');assert(v.visible);
  await step(7,'turn');const end=await step(10,'rim');
  report.push(end);assert.deepEqual(errors,[]);await page.close();
 }
 assert(report.at(-1).max<.0001,'detached speed stripe');
 if(before){
  assert(report[0].max>5,'did not reproduce the old fault');
  assert.deepEqual(report[0].at,report[1].at);assert.equal(report[0].coins,report[1].coins);
 }
 console.log('PASS offline Harbour Moon triple jump',report.length,'builds');
}finally{await b.close()}
