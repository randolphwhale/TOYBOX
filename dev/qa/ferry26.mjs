import {mkdirSync} from 'node:fs';
mkdirSync('../pass26',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:600,height:370});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 const states=await p.evaluate(async ()=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();
  const reg=app.editor.registry;
  const level=await reg.showcaseLevel('meadow:ferry');
  await reg.ensureFor(level);app.enterPlay({level});
  const w=app.world;
  for(let n=0;n<8;n++)w.update(1/60);
  w.player.pos.set(0,.01,0);w.update(1/60);
  return [level.name,!!app._sling,app._travelling,w.level.ext?.atlas?.current];
 });
 console.log(states);assert.ok(states[1]);
 for(let j=0;j<=20;j++){
  const state=await p.evaluate(j=>{
   const f=app._sling;if(!f)return null;
   app.env.update(.03,app.world.player.pos);f.frame(j?f.duration*.050001:0);
   if([0,7,11,15,19].includes(j))window.frameData=app.renderer.domElement.toDataURL();
   return [app.world.level.ext.atlas.current,!!app._sling,app.world.player.pos.toArray()];
  },j);
  console.log(j,state);
  if([0,7,11,15,19].includes(j)){
   const {writeFileSync}=await import('node:fs');
   writeFileSync('../pass26/f'+j+'.png',Buffer.from((await p.evaluate(()=>window.frameData)).split(',')[1],'base64'));
  }
 }
 assert.deepEqual(await p.evaluate(()=>[app.world.level.ext.atlas.current,app._travelling]),['moon',false]);
 const back=await p.evaluate(()=>{
  const w=app.world;
  for(let j=0;j<12;j++)w.update(1/60);
  const e=w.entities.find(e=>e.part.type==='gravity_sling');
  const n=e.pos.clone().sub(new (e.pos.constructor)(0,-6,0)).normalize();
  w.player.pos.copy(e.pos).addScaledVector(n,-.3);
  w.update(1/60); if(!app._sling)return 'no return flight';
  for(let n=0;n<11&&app._sling;n++){app.env.update(.03,app.world.player.pos);app._sling.frame(app._sling.duration*.105)}
  return app.world.level.ext.atlas.current;
 });
 console.log('return',back);assert.equal(back,'main');
 assert.deepEqual(errors,[]);
}finally{await b.close()}
