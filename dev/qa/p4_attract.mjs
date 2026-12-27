import {serve,puppeteer,opt} from './lib.mjs';
import assert from 'node:assert/strict';
const P=await puppeteer(), {srv,url}=serve(opt('dist','dist'));
const b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const pg=await b.newPage(),errs=[];
 pg.on('pageerror',e=>errs.push(e.message));
 await pg.evaluateOnNewDocument(()=>{
   const t=window.setTimeout;
   window.setTimeout=(fn,n,...a)=>{if(n===45000)window.triggerIdle=fn;return t(fn,n,...a)};
 });
 await pg.goto(url+'?title');
 await pg.waitForFunction(()=>window.app?.front?.world&&window.triggerIdle,{timeout:90000});
 await pg.evaluate(()=>{app.renderer.setAnimationLoop(null);window.triggerIdle()});
 const names=[];
 for(let i=0;i<3;i++){
   await pg.waitForFunction(prev=>app.front?.world&&app.front.replay&&app.front.level.name!==prev,{polling:100,timeout:30000},names.at(-1));
   const r=await pg.evaluate(()=>{
     const f=app.front;let frames=0;
     while(f.replay&&frames++<1000)app._frontFrame(1/60);
     return [f.level.name,frames,f.world.player.dead,f.world.player.pos.toArray()];
   });
   console.log(r);names.push(r[0]);assert(!r[2]&&r[1]>100&&r[1]<1000);
 }
 await pg.waitForFunction(()=>!document.querySelector('.tbf.demo')&&app.front?.world,{polling:100});
 await pg.evaluate(()=>window.triggerIdle());
 await pg.waitForSelector('.tbf.demo');
 await pg.keyboard.press('Enter');
 assert(await pg.evaluate(()=>__tbFront.screen==='title'&&!document.querySelector('.tbf.demo')&&!app.runner&&!app.world));
 assert.deepEqual(errs,[]);
 console.log('PASS demos and key return');
}finally{await b.close();srv.close()}
