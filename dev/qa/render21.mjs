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
 await p.evaluate(async level=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();await app.editor.registry.ensureFor(level);
  app.enterPlay({level});const w=app.world,r=app.renderer,gl=r.getContext();
  app.clock.getDelta=()=>.05;
  for(let i=0;i<4;i++)app.frame();
 },l);
 await p.keyboard.down('w');
 const stats=await p.evaluate(()=>{
  const w=app.world,r=app.renderer,gl=r.getContext(),from=w.player.pos.clone();
  const count={},uploadsByType={};
  w.entities.forEach(e=>e.object3D?.traverse(o=>o._label=e.part.type));
  const rb=r.renderBufferDirect.bind(r);
  r.renderBufferDirect=(...args)=>{const o=args[4],k=(args[0].isOrthographicCamera?'shadow ':'')+(o._label||o.name||o.parent?.name||o.type);const rec=count[k]??=[0,0];rec[0]++; rec[1]+=(o.geometry.index||o.geometry.attributes.position).count/3*(o.isInstancedMesh?o.count:1);return rb(...args)};
  let calls=0,uploads=0,tris=0;
  const put=gl.texSubImage2D.bind(gl);
  gl.texSubImage2D=(...args)=>{uploads++;const k=args.at(-1)?.constructor.name;uploadsByType[k]=(uploadsByType[k]||0)+1;return put(...args)};
  const a=new Uint8Array(4),ms=[];
  for(let i=0;i<12;i++){
    const t=performance.now();
    app.frame();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);
    ms.push(Math.round(performance.now()-t));calls+=r.info.render.calls;tris+=r.info.render.triangles;
  }
  return {count,uploadsByType,distance:from.distanceTo(w.player.pos),calls,uploads,tris,ms};
 });
 await p.keyboard.up('w');
 console.log(stats,errors);
 assert(stats.distance>1);assert.deepEqual(errors,[]);
}finally{await b.close()}
