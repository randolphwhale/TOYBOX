import {mkdirSync} from 'node:fs';
mkdirSync('../pass34',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1080,height:650});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 const states=await p.evaluate(async ()=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();
  const reg=app.editor.registry;
  const level=await reg.showcaseLevel('meadow:flip');
  await reg.ensureFor(level);app.enterPlay({level});
  const w=app.world;
  for(let n=0;n<40;n++)w.update(1/60);
  return [w.ctx.kits.view.kind,w.input.bindings.codesFor('flipView'),w.input.enabled];
 });
 console.log(states);
 assert.equal(states[0],'side');
 for(const expected of ['free','side']){
  if(expected==="side")await p.evaluate(()=>{const w=app.world,L=w.ctx.kits.view;const start=w.player.pos.clone();w.player.pos.z+=2;for(let j=0;j<25;j++)w.update(1/60);console.log(start,w.player.pos)})
  await p.keyboard.press('v');
  const state=await p.evaluate(()=>{
   const w=app.world;
   for(let j=0;j<45;j++)w.update(1/60);
   app.renderer.render(app.scene,app.camera);
   return [w.ctx.kits.view.kind,w.player.pos.toArray(),document.querySelector(".vw-tip")?.textContent,w.ctx.kits.view.stats];
  });
  console.log(state);await p.evaluate(()=>app.world.update(1/60));
  assert.equal(state[0],expected);assert.match(state[2],expected==="side"?/Flip into 3D/:/Return to your 2D/);
  await p.screenshot({path:'../pass34/'+expected+'.png'});
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
