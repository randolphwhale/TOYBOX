import {mkdirSync} from 'node:fs';
mkdirSync('../pass28',{recursive:true});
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
 const click=async t=>{await p.waitForFunction(txt=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===txt&&b.offsetWidth),{timeout:9000},t);await p.evaluate(txt=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===txt&&b.offsetWidth).click(),t)};
 await p.evaluate(()=>{
  const e=app.editor;const [a]=e.addParts([{type:'glass_mouth',pos:[0,4,0],rot:0,yaw:0,scale:[1,1,1],props:{}}],'Dock');
  e.setTool('select');e.setSelection([a.id]);
 });
 await click('Add at forward');
 assert.deepEqual(await p.evaluate(()=>{const p=app.editor.selectedParts()[0];return [p.type,p.pos]}),['glass_tube',[0,4,4]]);
 console.log('Connected');
 await p.evaluate(async()=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();
  const reg=app.editor.registry,level=await reg.showcaseLevel('meadow:glass');
  await reg.ensureFor(level);app.enterPlay({level});
  const w=app.world;for(let j=0;j<15;j++)w.update(1/60);
  w.player.pos.set(0,0,-10);
 });
 for(const n of [15,55,128,43]){
  const state=await p.evaluate(n=>{
   const w=app.world;for(let j=0;j<n;j++)w.update(1/60);
   app.renderer.render(app.scene,app.camera);
   return [w.pipes.ride?.n.k,w.player.pos.toArray(),w.game.coins];
  },n);console.log(state);
  await p.screenshot({path:'../pass28/p'+n+'.png'});
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
