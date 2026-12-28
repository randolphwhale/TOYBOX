import {lookoutTour} from '../../src/parts/galleryTour.js';
import {mkdirSync} from 'node:fs';
mkdirSync('../pass32',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1060,height:800});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,800));console.log(errors.at(-1))}});
 await p.evaluate(()=>{app.renderer.setAnimationLoop(null);app.editor.ui.showLevelSettings();app.editor.ui.renderPanel()});
 const state=await p.evaluate(()=>{
  const get=()=>[...document.querySelectorAll('.tb-moves button')];
  const jump=get().find(x=>x.textContent==='Jump');jump.click();
  app.editor.ui.renderPanel();
  const field=[...document.querySelectorAll('select')].find(x=>x.options[0]?.text==='Use game setting');
  field.value='outline';field.dispatchEvent(new Event('change'));app.editor.ui.renderPanel();
  return [get().length,get().filter(x=>x.disabled).length,app.editor.store.getLevel().ext.player];
 });
 console.log(state);assert.equal(state[0],20);assert.ok(state[1]>=8);assert.equal(state[2].obstruction,'outline');assert.equal(state[2].moves.jump,false);
 await p.evaluate(()=>document.querySelector('.tb-moves').scrollIntoView({block:'center'}));await p.screenshot({path:'../pass32/moves.png'});
 await p.evaluate(()=>{const b=window.__tbGameBoard;b.newGame('blank');b.openGameBoard(app.editor,{sheet:'settings'})});
 await p.waitForFunction(()=>[...document.querySelectorAll('.gb-select')].some(x=>x.options[0]?.text==='Dark shape, and a hole close up'));
 await p.evaluate(()=>{const x=[...document.querySelectorAll('.gb-select')].find(x=>x.options[0]?.text==='Dark shape, and a hole close up');x.value='opaque';x.dispatchEvent(new Event('change'));x.scrollIntoView({block:'center'})});
 await p.screenshot({path:'../pass32/game.png'});console.log(errors);assert.equal(errors.length,0);
}finally{await b.close()}
