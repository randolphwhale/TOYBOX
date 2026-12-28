import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const pp=await puppeteer(),b=await pp.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await p.setOfflineMode(true);await p.setViewport({width:1024,height:700});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>window.app?.editor,{timeout:90000});await p.keyboard.press('Escape');
 await p.evaluate(async()=>{
   const e=app.editor,r=e.registry,u=e.ui;app.renderer.setAnimationLoop(null);
   const type='grass_block',d=r.getDef(type);
   u.showLevelSettings();
   window.qaPart={id:'test',type,props:Object.fromEntries(Object.entries(d.props||{}).map(([k,t])=>[k,t.default])),scale:[1,1,1],pos:[0,1,0],yaw:0,rot:0};
   const added=e.addParts([qaPart],'Test placement');e.setSelection([added[0].id]);
   u.renderPanel();
   window.before=e.store.parts.length;
   u.props.querySelector('.tb-repeat').click();
 });
 await p.select('.makerPattern [name=shape]','Ring');
 await p.click('.makerPattern button[type=submit]');
 const counts=await p.evaluate(()=>{
   const e=app.editor,n=()=>e.store.parts.length-before,a=n();e.undo();const b=n();e.redo();return [a,b,n()];
 });
 assert.deepEqual(counts,[5,0,5]);assert.deepEqual(errors,[]);console.log('PASS offline ring, undo, redo',counts);
}finally{await b.close()}
