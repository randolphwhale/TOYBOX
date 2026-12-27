import { puppeteer } from './lib.mjs';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
fs.mkdirSync(process.argv[3],{recursive:true});
const P=await puppeteer(), b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try {
 const pg=await b.newPage(), errors=[];
 pg.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 pg.on('console',m=>{if(m.type()==='error') {console.error(m.text().slice(0,260));errors.push(m.text().slice(0,260));}});
 await pg.setViewport({width:1024,height:640});
 await pg.setOfflineMode(true);
 await pg.goto(pathToFileURL(process.argv[2]).href+'?title');
 await pg.waitForFunction(()=>window.app && window.__tbFront?.screen==='title',{timeout:60000});
 console.log('title ok');
 await pg.screenshot({path:process.argv[3]+'/title.png'});
 await pg.evaluate(()=>{app.renderer.setAnimationLoop(null);window.__tbFront.go('games')});
 await pg.waitForSelector('[data-act="how"]');
 console.log('games',await pg.$$eval('[data-act="how"]',nodes=>nodes.length));
 await pg.screenshot({path:process.argv[3]+'/games.png'});
 if(process.argv[4]==='inspect'){
   const cards=await pg.$$('[data-act="how"]');
   assert.equal(cards.length,8);
   for(const [i,card] of cards.entries()){
     await card.evaluate(el=>el.click());
     await pg.waitForSelector('dialog[open] nav button',{timeout:60000});
     const counts=await pg.evaluate(()=>{
       const d=document.querySelector('dialog[open]');
       const items=d.querySelectorAll('nav button');
       for(const item of items) item.click();
       return [d.getAttribute('aria-label'),items.length];
     });
     console.log(...counts);
     if(i===1) await pg.screenshot({path:process.argv[3]+'/board.png'});
     await pg.evaluate(()=>document.querySelector('dialog[open]').close());
     await pg.waitForSelector('dialog',{hidden:true});
   }
 } else await pg.evaluate(()=>window.__tbFront.toEditor());
 assert.deepEqual(errors,[]);
 console.log('PASS offline');
} finally {await b.close()}
