import {mkdirSync} from 'node:fs';
mkdirSync('../pass31',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1200,height:800});
 await p.goto(pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});
 // Authoring and history regression. Leave real frame timing to
 // polygonFrames41 --live so a GPU queue cannot starve the inspector.
 await p.evaluate(()=>app.renderer.setAnimationLoop(null));await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 const click=async (label,root='body')=>{
  const found=await p.waitForFunction((s,txt)=>[...document.querySelectorAll(s+' button')]
   .find(b=>b.textContent.trim()===txt&&b.offsetWidth&&!b.disabled),{timeout:25000,polling:100},root,label);
  try{await found.evaluate(b=>b.click())}finally{await found.dispose()}
 };
 const inStudio=t=>click(t,'.tbPolygon[open]');
 await p.evaluate(()=>{
  const e=app.editor;
  const [a]=e.addParts([{type:'polygon_decor',pos:[0,4,0],rot:0,yaw:0,scale:[1,1,1],props:{}}],'Studio');
  e.setTool('select');e.setSelection([a.id]);e.ui.renderPanel();window.partId=a.id;
 });
 await click('Polygon Studio…');
 await p.waitForSelector('.tbAreas canvas');
 await inStudio('Collision');
 await p.select('.tbAreas select[aria-label="Collision"]','box');
 await inStudio('Layers');
 await p.screenshot({path:'../pass31/model.png'});
 await inStudio('Star');await inStudio('Apply changes');
 const count=()=>p.evaluate(()=>app.editor.store.get(partId).props.$art?.layers.length);
 assert.equal(await count(),6);
 await p.evaluate(()=>app.editor.history.undo());assert.equal(await count(),undefined);
 await p.evaluate(()=>app.editor.history.redo());assert.equal(await count(),6);
 assert.equal(await p.evaluate(()=>app.editor.store.get(partId).props.$art.hit.kind),'box');
 console.log('model pass');
 await p.evaluate(()=>{const b=window.__tbGameBoard;b.newGame('blank');b.openGameBoard(app.editor,{sheet:'settings'})});
 await click('Tune game…');await p.evaluate(()=>{const d=document.querySelector('.tbAreas');d.querySelector('details').open=true;const n=d.querySelector('input');n.value='1.5';n.dispatchEvent(new Event('input'))});await p.screenshot({path:'../pass31/balance.png'});await click('Apply changes');
 await click('Pet moves…');
 await p.waitForSelector('input[aria-label="Find a species"]');
 await p.screenshot({path:'../pass31/lessons.png'});
 await p.evaluate(()=>{const s=document.querySelector('input[aria-label$=" level"]:not([aria-label="Preview level"]):not([aria-label="Learn at level"])');s.value=7;s.dispatchEvent(new Event('change'))});
 await click('Apply changes');
 console.log(await p.evaluate(()=>Object.keys(window.__tbGameBoard.currentGame().options.learnsets||{})),errors);
 assert.equal(await p.evaluate(()=>Object.keys(window.__tbGameBoard.currentGame().options.learnsets||{}).length),1);
 assert.deepEqual(errors,[]);
}finally{await b.close()}
