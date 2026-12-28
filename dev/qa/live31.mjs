import {lookoutTour} from '../../src/parts/galleryTour.js';
import {mkdirSync} from 'node:fs';
mkdirSync('../pass31',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1200,height:800});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 const setup=await p.evaluate(async level=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();
  const reg=app.editor.registry;
  await reg.ensureFor(level);app.enterPlay({level});
  const w=app.world;for(let j=0;j<42;j++)w.update(1/60);
  app.hud.update(.05);app.renderer.render(app.scene,app.camera);
  return [w.ctx.firstPerson?.active,w.ctx.equipment.active,w.game.recovery,app.camera.position.toArray()];
 },lookoutTour());
 console.log(setup);assert.equal(setup[0],true);assert.equal(setup[1],'gallery_carbine');
 const ret=await p.evaluate(()=>{
  const el=document.querySelector('.hx-reticle.show'),b=el?.getBoundingClientRect();
  return b?[b.x+b.width/2,b.y+b.height/2]:null;
 });
 console.log('reticle',ret);
 await p.screenshot({path:'../pass31/range.png'});
 assert.ok(ret&&Math.abs(ret[0]-600)<2&&Math.abs(ret[1]-400)<2);
 await p.evaluate(()=>{window.buttons=[];const i=app.world.input;for(const k of ['_onMouseDown','_codeDown','_codeUp','_releaseAll']){const old=i[k];i[k]=function(...args){const result=old.apply(this,args);buttons.push([k,this.scheme,[...this._keys.keys()],k==='_releaseAll'?new Error().stack.slice(0,150):null]);return result}};for(const name of ['mousedown','mouseup','pointerlockchange'])document.addEventListener(name,e=>buttons.push([name,e.target.nodeName,e.buttons,app.world.input.pointerLocked]),true)});
 await p.mouse.click(600,400);
 await p.waitForFunction(()=>document.pointerLockElement!=null,{timeout:5000});
 await p.evaluate(()=>app.world.update(1/60));
 await p.mouse.down();
 const result=await p.evaluate(()=>{
  const w=app.world;for(let j=0;j<6;j++){w.update(1/60);buttons.push([w.input.enabled,w.input.pointerLocked,[...w.input._keys.keys()],w.input.attack.held,w.player.state,w.player.loadout?.cd,w.ctx.paused])}w.player.iframes=0;w.player.hurt(1,{reason:'test'});
  for(let j=0;j<10;j++)w.update(1/60);
  app.hud.update(.05);app.renderer.render(app.scene,app.camera);
  return [w.game.hearts,w.game.wound,w.ctx.equipment.clip('gallery_carbine'),app.hud.injury.style.display];
 });
 console.log(result,errors,await p.evaluate(()=>buttons));
 await p.mouse.up();await p.screenshot({path:'../pass31/injury.png'});
 assert.ok(result[2]<20);assert.equal(result[0],1);assert.equal(result[3],'block');assert.deepEqual(errors,[]);
}finally{await b.close()}
