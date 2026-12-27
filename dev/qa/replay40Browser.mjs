// Real DOM input, GameRunner, save, victory delay, clear card, click,
// pointer lock and keyboard on the standalone file. Follow the middle lane.
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import {resolveGame} from './lib_game.mjs';
import assert from 'node:assert/strict';
const out=opt('out','../pass40/replay'),before=opt('before',''),file=opt('file','../Toybox-Builder.html');
mkdirSync(out,{recursive:true});heavySlot();
const game=await resolveGame('tb-unboxing');
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:700000,args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 for(const [name,html] of [['before',before],['after',file]]){
  if(!html)continue;
  const page=await b.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
  await page.setViewport({width:960,height:540});await page.setOfflineMode(true);
  await page.goto(pathToFileURL(html).href+'?notitle');
  const until=fn=>page.waitForFunction(fn,{polling:125,timeout:200000});
  await until(()=>!!window.app?.editor);await page.keyboard.press('Escape');
  await page.evaluate(async game=>{
    app.renderer.setAnimationLoop(null);await app.loadPlay();
    app.playGame(game,{skipTitle:true,from:'w1-c4',unlockAll:true});
    window.motionEvents=[];
    for(const evt of ['mousemove','mousedown','mouseup','pointerlockchange']){
      document.addEventListener(evt,e=>{
        const input=app.world?.input;
        motionEvents.push([evt,e.movementX,e.movementY,e.buttons,input?.pointerLocked,input?.enabled,
          input?._captureFrames,Math.floor(performance.now()),input?._mouse?.dx,input?._mouse?.dy]);
        if(motionEvents.length>36)motionEvents.shift();
      },true);
    }
    window.tickRun=n=>{
      const w=app.world,i=w.input,p=w.player,dt=1/60;
      for(let j=0;j<n&&!w.game.finished&&!app.pause.visible;j++){
        w.update(dt);app.hud.update(dt);app.runner.tick(dt);app.particles?.update?.(dt);app.env?.update?.(dt,p.pos);
      }
      return {level:app.runner.cur?.levelId,phase:app.runner.phase,at:p.pos.toArray().map(q=>+q.toFixed(4)),state:p.state,won:w.game.finished,
        lens:[w.camera.rig.yaw,w.camera.rig.pitch],on:i.enabled,move:[i.move.x,i.move.z],lock:i.pointerLocked,paused:app.pause.visible,keys:[...i._keys.keys()],stars:w.game.stars,
        card:!!document.querySelector('.tbg.clear .menu.in'),error:!!w._pErr||w.entities.some(e=>e._errd)};
    };
    window.paintRun=()=>app.renderer.render(app.scene,app.camera);
  },game);
  const ready=()=>until(()=>app.world?.player&&!app._travelling&&!app._travelWait);
  await ready();
  const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
  const step=async(n,label)=>{
    const r=await page.evaluate(n=>tickRun(n),n);
    if(label)console.log(name,label,JSON.stringify(r));
    if(label==='movement'||label==='strafe')console.log('pointer events',JSON.stringify(await page.evaluate(()=>motionEvents.splice(0))));
    if(r.paused||label==='replay'||label==='keyboard replay')console.log(name,'stack',JSON.stringify(await page.evaluate(()=>__tbUi.uiState())));
    assert(!r.error&&!r.paused&&r.state!=='dead');return r;
  };
  const shot=async tag=>{
    await page.evaluate(()=>{paintRun()});await page.screenshot({path:out+'/'+name+'-'+tag+'.png'});
  };
  const board=async()=>{
    await until(()=>!!document.querySelector('.tbg.clear .menu.in'));
    await step(0,'card');
  };
  const last=await step(10,'start');assert.equal(last.level,'w1-c4');
  if(!last.lock)await page.mouse.click(480,250);
  await step(0,'pointer');
  await down('w');let at=10;
  for(const n of [128,175,223,279,320,368,435,542,584]){
    await step(n-1-at);await down('Space');const v=await step(21);
    await up('Space');at=n+20;
    if(v.won)break;
  }
  const v=await step(110,'finish');await up('w');assert(v.won&&v.at[2]>96&&v.stars>=1);
  await board();await shot('card');
  const btn=await page.evaluate(()=>Array.from(document.querySelectorAll('.tbg.clear .mi')).findIndex(e=>e.textContent.trim()==='Play again'));
  assert(btn>0);
  await page.click('.tbg.clear .mi[data-i="'+btn+'"]');
  await until(()=>!document.querySelector('.tbg.clear')&&app.runner.phase==='play'&&!app.world.game.finished);
  const settlePointer=async()=>{
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    if(name==='before'&&await page.evaluate(()=>app.pause.visible)){
      console.log('old build auto-paused',JSON.stringify(await page.evaluate(()=>__tbUi.uiState())));
      await page.evaluate(()=>app.resume());
      await until(()=>!app.pause.visible&&!__tbUi.anyOpen());
    }
    if(name==='after')assert(!await page.evaluate(()=>app.pause.visible||__tbUi.anyOpen()));
  };
  await settlePointer();
  await step(10,'replay');await down('w');const run=await step(30,'movement');await up('w');await shot('movement');
  if(name==='before')assert(!run.on&&run.at[2]===-3);
  else {
   assert(run.on&&run.move[1]===1&&run.at[2]>.4&&Math.abs(run.at[0])<.02,JSON.stringify(run));
   await down('Space');assert((await step(4,'fresh jump')).state.startsWith('jump'));await up('Space');
   // Exercise the keyboard path on a second course. Force this second
   // result to isolate navigation from course completion.
   assert(await page.evaluate(()=>app.runner.travelTo('game:w1-c3',{force:true})));
   await ready();const s=await step(12,'canal');assert.equal(s.level,'w1-c3');
   assert(await page.evaluate(()=>app.world.game.win({force:true})));await board();
   const choose=async(k)=>{await down(k);await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));await up(k)};
   await choose('ArrowDown');
   await until(()=>document.querySelector('.tbg.clear .mi.sel')?.textContent.trim()==='Play again');
   await choose('Enter');
   await until(()=>!document.querySelector('.tbg.clear')&&app.runner.phase==='play'&&!app.world.game.finished);
   await settlePointer();const idle=await step(15,'keyboard replay');assert(idle.on&&idle.at[2]===-3);
   await down('d');const right=await step(24,'strafe');await up('d');assert(right.at[0]<-1.8);
  }
  console.log('errors',JSON.stringify(errors));
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS offline Play again');
}finally{await b.close()}
