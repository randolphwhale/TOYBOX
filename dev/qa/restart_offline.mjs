import {puppeteer,heavySlot,opt} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:480000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.setDefaultTimeout(180000);
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:800,height:600});
 await p.goto(pathToFileURL(opt('file','../Toybox-Builder.html')).href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 await p.evaluate(async()=>{await app.loadPlay(); app.enterPlay()});
 await p.waitForFunction(()=>app.world?.player&&app.mode==='play');
 await p.mouse.click(380,300);
 await p.waitForFunction(()=>!!document.pointerLockElement);
 await p.evaluate(()=>app.pauseGame());
 await p.waitForFunction(()=>app.pause.visible&&!document.pointerLockElement);
 await p.evaluate(()=>{app.trip={hubLevel:null,label:'QA'};app.pause.applyMutators(['bouncy'])});
 await p.waitForFunction(()=>document.pointerLockElement&&!app.pause.visible);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const x=await p.evaluate(()=>[app.pause.visible,!!document.pointerLockElement,app.world.ctx.mutators.active.has('bouncy')]);
 assert.deepEqual(x,[false,true,true]);assert.deepEqual(errors,[]);
 console.log('PASS offline rendered restart, mouse captured, Bouncy active, pause closed');
 // Force the standalone (no runner) win event to isolate the actual card,
 // including a second reset from a kit and a reset over a loss.
 await p.evaluate(()=>{app.trip=null;app.renderer.setAnimationLoop(null)});
 for(const path of ['click','world','app','loss']){
  await p.evaluate(path=>{
   if(path==='loss')app.hud.showLose();
   else app.world.ctx.events.emit('win',{time:12,coins:3});
  },path);
  if(path!=='loss')await p.waitForSelector('.hud-winbtns .go',{visible:true});
  if(path==='click'){
   await p.waitForFunction(()=>!document.pointerLockElement);
   await p.click('.hud-winbtns .go');
  }else await p.evaluate(path=>path==='world'?app.world.restart():app.restartPlay(),path);
  await p.waitForFunction(()=>!app.hud.winEl&&!app.hud.loseEl&&!app.pause.visible);
  await p.keyboard.down('w');
  const r=await p.evaluate(()=>{
   const w=app.world, start=w.player.pos.clone();
   for(let i=0;i<30;i++)w.update(1/60);
   const delta=w.player.pos.clone().sub(start);
   return {on:w.input.enabled,move:Math.hypot(delta.x,delta.z),error:!!w._pErr};
  });
  await p.keyboard.up('w');
  assert(r.on&&!r.error&&r.move>.75,JSON.stringify({path,r}));
  console.log('PASS standalone restart',path,r);
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
