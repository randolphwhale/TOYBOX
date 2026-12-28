import {mkdirSync} from 'node:fs';
mkdirSync('../pass25',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1024,height:640});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 const states=await p.evaluate(async name=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();
  const reg=app.editor.registry;
  const level=await reg.showcaseLevel('meadow:'+name);
  await reg.ensureFor(level);app.enterPlay({level});
  const w=app.world;
  for(let n=0;n<80;n++){w.update(1/60);app.hud.update(1/60);app.env.update(1/60,w.player.pos)}
  if(name==='ceiling'){
   const field=w.gravity.fields[0];
   w.gravity.groups.set('A','up');
   for(let n=0;n<115;n++)w.update(1/60);
  }
  app.renderer.render(app.scene,app.camera);
  return [level.name,w.player.pos.toArray(),w.entities.length,w.camera.camera.position.toArray(),w.gravity.fields.length];
 },process.argv[2]);
 console.log(states,errors);assert.equal(states[4],process.argv[2]==='parcel'?2:1);if(process.argv[2]==='ceiling')assert.ok(Math.abs(states[1][1]-12)<.01);assert.equal(errors.length,0);
 await p.screenshot({path:'../pass25/'+(process.argv[2]||'lab')+'.png'});
}finally{await b.close()}
