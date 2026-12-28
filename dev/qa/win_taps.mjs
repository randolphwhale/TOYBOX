import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:800,height:600});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 await p.evaluate(async()=>{await app.loadPlay(); app.enterPlay()});
 await p.waitForFunction(()=>app.world?.player&&app.mode==='play');
 await p.evaluate(()=>app.world.ctx.game.win({force:true}));
 await p.waitForFunction(()=>document.querySelector('.hud-win .hz-mi.sel'));
 for(const [width,height] of [[1280,720],[1024,640],[800,600]]){
   await p.setViewport({width,height});
   const choice=()=>p.evaluate(()=>document.querySelector('.hud-win .hz-mi.sel')?.innerText);
   for (const [key,label] of [['ArrowDown',/Back to editor/i],['ArrowUp',/Play again/i]]){
     await p.keyboard.press(key);
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     assert.match(await choice(),label);console.log('PASS',width,height,key,await choice());
   }
 }
 assert.deepEqual(errors,[]);
} finally {await b.close()}
