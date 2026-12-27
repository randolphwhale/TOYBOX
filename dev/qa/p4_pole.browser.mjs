import { BUILD } from '../../src/games/school/levels.js';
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
  const course=BUILD.a6();
  course.parts.find(p=>p.type==='start').pos=[7,1,1];
  await pg.evaluate(level=>{
    app.renderer.setAnimationLoop(null);
    document.querySelectorAll('button').forEach(x=>{if(/Got it/.test(x.textContent))x.click()});
    app.editor.replaceLevel(level,'qa');
    app.enterPlay();
  },course);
  await pg.waitForFunction(()=>!!app.world?.player,{timeout:30000,polling:100});
  for(const [mode,side] of [['km','KeyA'],['th','KeyD']]){
    await pg.evaluate(mode=>{
      const w=app.world;
      w.input.bindings.setScheme(mode);
      w.player.respawn(w.spawnPoint.pos.clone(),0);
      w.camera.yaw=0;
      for(let i=0;i<20;i++)w.update(1/60);
    },mode);
    await pg.keyboard.down('KeyW');
    const state=await pg.evaluate(()=>{
      const w=app.world;
      for(let i=0;i<60&&w.player.state!=='pole';i++)w.update(1/60);
      return w.player.state;
    });
    await pg.keyboard.up('KeyW');
    assert.equal(state,'pole');
    await pg.keyboard.down(side);
    const turn=await pg.evaluate(()=>{
      const w=app.world, p=w.player;
      const angle=()=>Math.atan2(p.pos.x-7,p.pos.z-3);
      let total=0;
      for(let i=0;i<135;i++){
        const a=angle(); w.update(1/60);
        const d=angle()-a;total+=Math.atan2(Math.sin(d),Math.cos(d));
      }
      return total;
    });
    await pg.keyboard.up(side);
    await pg.keyboard.down('KeyW');
    const [rise,drift]=await pg.evaluate(()=>{
      const w=app.world,p=w.player,start=p.pos.clone();
      for(let i=0;i<36;i++)w.update(1/60);
      return [p.pos.y-start.y,Math.hypot(p.pos.x-start.x,p.pos.z-start.z)];
    });
    await pg.keyboard.up('KeyW');
    console.log(mode,side,turn,rise,drift);
    assert(turn*(side==='KeyA'?-1:1)>2*Math.PI && rise>1 && drift<0.001);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS offline browser pole controls in both schemes');
} finally { await b.close() }
