// Use browser key delivery through the real app. Stop autonomous frames so the
// key-down and key-up are both queued before the same 30 Hz World update.
import { puppeteer } from './lib.mjs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const P = await puppeteer();
const b = await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try {
  const pg=await b.newPage(), errors=[];
  pg.on('pageerror',e=>errors.push(e.message));
  await pg.setOfflineMode(true);
  await pg.goto(pathToFileURL(process.argv[2]).href+'?notitle');
  await pg.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
  await pg.keyboard.press('Escape');
  await pg.evaluate(()=>{
    app.renderer.setAnimationLoop(null);
    document.querySelectorAll('button').forEach(x=>{if(/Got it/.test(x.textContent))x.click()});
    app.editor.replaceLevel({version:1,name:'Turn',settings:{sky:'day',killY:-30},parts:[
      {id:'g',type:'ground_slab',pos:[0,0,0],scale:[10,1,10],props:{}},
      {id:'s',type:'start',pos:[0,1,0],yaw:0,props:{}}
    ]},'qa');
    app.enterPlay();
  });
  await pg.waitForFunction(()=>!!app.world?.player,{timeout:30000,polling:100});
  for(const fps of [30,60,144]){
    const before=await pg.evaluate(hz=>{
      const w=app.world;
      for(let i=0;i<hz;i++)w.update(1/hz);
      w.camera.yaw=w.player.yaw+1.5;
      return w.camera.yaw-w.player.yaw;
    },fps);
    await pg.keyboard.press('c');
    // Simulate a stalled frame at 60 Hz, then resume polling.
    if (fps === 60) await new Promise(resolve=>setTimeout(resolve,350));
    const after=await pg.evaluate(hz=>{
      const w=app.world;
      for(let i=0;i<Math.ceil(.35*hz);i++)w.update(1/hz);
      return Math.acos(Math.cos(w.camera.yaw-w.player.yaw));
    },fps);
    console.log(fps,before,after);
    assert(Math.abs(before)>1 && after<.05);
  }
  // Deliver the press and part of the hold across separate slow frames.
  await pg.evaluate(()=>{
    const w=app.world;
    w.input.instantRetry=false;
    w.input.bindings.opts.holdRetry=true;
    window.retryCount=0;
    w.events.on('respawn',()=>window.retryCount++);
    w.update(1/60);
  });
  await pg.keyboard.down('KeyR');
  for(const n of [14,35]){
    await new Promise(resolve=>setTimeout(resolve,350));
    const count=await pg.evaluate(frames=>{
      for(let i=0;i<frames;i++) app.world.update(1/60);
      return window.retryCount;
    },n);
    assert.equal(count,n===14?0:1);
  }
  await pg.keyboard.up('KeyR');
  console.log('PASS one held retry across two stalls');
  assert.deepEqual(errors,[]);
  console.log('PASS offline browser C key');
} finally { await b.close() }
