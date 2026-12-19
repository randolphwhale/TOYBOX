import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:800,height:600});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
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
}finally{await b.close()}
