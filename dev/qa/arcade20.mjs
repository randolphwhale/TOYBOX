// Measure arcade room work, mounted gameplay and dismount under a fixed frame clock.
// Run after dev/build/offline.mjs with the saved HTML one directory up.
import {puppeteer} from './lib.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[];
try {
 const p=await b.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 await p.setViewport({width:800,height:600});await p.setOfflineMode(true);
 await p.goto(pathToFileURL(process.argv[2]||'../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
 await p.keyboard.press('Escape');
 const {openGame}=await import('./lib_game.mjs');
 const {unminifyLevel}=await import('../../src/core/LevelStore.js');
 const g=await openGame('tb-arcade'),l=unminifyLevel(g.game.levels.shelf.min);g.close();
 console.log(await p.evaluate(async level=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();await app.editor.registry.ensureFor(level);
  app.enterPlay({level});const w=app.world,r=app.renderer,gl=r.getContext();
  const cabinet=w.entities.find(e=>e.machine&&e.mountable);
  app.clock.getDelta=()=>1/60;let draws=0,uploads=0,canvasDraws=0;const paint=cabinet.machine.draw.bind(cabinet.machine);cabinet.machine.draw=(...args)=>{canvasDraws++;return paint(...args)};
  const draw=r.render.bind(r);r.render=(...args)=>{draws++;return draw(...args)};
  const tex=gl.texSubImage2D.bind(gl);gl.texSubImage2D=(...args)=>{uploads++;return tex(...args)};
  function sample(n){
   const start=performance.now();draws=uploads=canvasDraws=0;
   let times=[];
   for(let i=0;i<n;i++){
    const t=performance.now();app.frame();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));times.push(Math.round(performance.now()-t));
   }
   return {draws,uploads,canvasDraws,times,calls:r.info.render.calls,tris:r.info.render.triangles};
  }
  sample(3);const idle=sample(6);
  const counts={};
  for(const e of w.entities){
   const a=counts[e.part.type]||=[0,0,0];a[0]++;
   e.object3D.traverseVisible(o=>{if(o.isMesh){a[1]++;a[2]+=(o.geometry.index||o.geometry.attributes.position).count/3}});
  }
  w.player.mount(cabinet);sample(2);const playing=sample(8);
  w.player.dismount();const exit=sample(2);
  if(!playing.canvasDraws||!exit.draws)throw Error("Cabinet or room failed to resume");
  return JSON.stringify({idle,playing,exit,counts});
 },l),errors);assert.deepEqual(errors,[]);
}finally{await b.close()}
