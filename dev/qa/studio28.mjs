import {mkdirSync} from 'node:fs';
mkdirSync('../pass28',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1200,height:800});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 const click=async t=>{await p.waitForFunction(txt=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===txt&&b.offsetWidth),{timeout:9000},t);await p.evaluate(txt=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===txt&&b.offsetWidth).click(),t)};
 await p.evaluate(()=>{
  const e=app.editor;
  const [a]=e.addParts([{type:'polygon_decor',pos:[0,4,0],rot:0,yaw:0,scale:[1,1,1],props:{}}],'Studio');
  e.setTool('select');e.setSelection([a.id]);window.partId=a.id;
 });
 await click('Polygon Studio…');
 await p.waitForSelector('.tbAreas canvas');
 await p.evaluate(()=>{let s=[...document.querySelectorAll('.tbAreas select')].at(-1);s.value='box';s.dispatchEvent(new Event('change'))});
 await p.screenshot({path:'../pass28/model.png'});
 await click('Star');await click('Apply changes');
 const count=()=>p.evaluate(()=>app.editor.store.get(partId).props.$art?.layers.length);
 assert.equal(await count(),6);
 await p.evaluate(()=>app.editor.history.undo());assert.equal(await count(),undefined);
 await p.evaluate(()=>app.editor.history.redo());assert.equal(await count(),6);
 console.log('model pass');
 await p.evaluate(()=>{const b=window.__tbGameBoard;b.newGame('blank');b.openGameBoard(app.editor,{sheet:'settings'})});
 await click('Pet moves…');
 await p.waitForSelector('input[aria-label="Find a species"]');
 await p.screenshot({path:'../pass28/lessons.png'});
 await p.evaluate(()=>{const s=document.querySelector('input[aria-label$=" level"]:not([aria-label="Preview level"]):not([aria-label="Learn at level"])');s.value=7;s.dispatchEvent(new Event('change'))});
 await click('Apply changes');
 console.log(await p.evaluate(()=>Object.keys(window.__tbGameBoard.currentGame().options.learnsets||{})),errors);
 assert.equal(await p.evaluate(()=>Object.keys(window.__tbGameBoard.currentGame().options.learnsets||{}).length),1);
 assert.deepEqual(errors,[]);
}finally{await b.close()}
