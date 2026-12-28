import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1024,height:640});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 const result=await p.evaluate(async()=>{
   app.renderer.setAnimationLoop(null);
   app.editor.ui.openGameCrumb();
   await new Promise(r=>setTimeout(r,200));
   document.querySelector('.gb-fe[data-tip="Save files"]').click();
   const change=label=>{
     const btn=[...document.querySelectorAll('.gb-td-tabs ~ * button, .gb-seg button')].find(x=>x.textContent.trim()===label);
     if(!btn)throw Error('Missing '+label);
     btn.scrollIntoView({block:'center'});
     const clipped=btn.scrollWidth>btn.clientWidth+1||btn.scrollHeight>btn.clientHeight+1;
     btn.click();
     return [app.editor.editingGame.options.allowMakerPins,clipped];
   };
   return [change('Player choice'),change('Hidden'),change('Player choice')];
 });
 console.log(result,errors);assert.deepEqual(result,[[true,false],[false,false],[true,false]]);assert.deepEqual(errors,[]);
}finally{await b.close()}
