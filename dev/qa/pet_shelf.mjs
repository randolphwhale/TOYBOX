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
   const type='bt_world_pet',d=r.getDef(type);
   u.showLevelSettings();
   window.qaPart={id:'test',type,props:Object.fromEntries(Object.entries(d.props||{}).map(([k,t])=>[k,t.default])),scale:[1,1,1],pos:[0,1,0],yaw:0,rot:0};
   const added=e.addParts([qaPart],'Test placement');e.setSelection([added[0].id]);
   u.renderPanel();
   const btn=Array.from(u.props.querySelectorAll('button')).find(x=>x.textContent.includes('Tumblet'));
   if(!btn)throw Error(u.props.innerText.slice(0,300));btn.click();
 });
 await p.waitForSelector('.petShelf');
 await p.waitForFunction(()=>document.querySelectorAll('.petShelf img[src]').length===15);
 if(process.argv[2])await p.screenshot({path:process.argv[2]});
 await p.type('.petShelf input','Heximp');
 await p.waitForFunction(()=>document.querySelectorAll('.petShelf img[src]').length===1);
 await p.click('.petShelf section button');
 const choice=await p.evaluate(()=>app.editor.selectedParts()[0].props.species);
 console.log(choice);assert.equal(choice,'Heximp');
 assert.deepEqual(errors,[]);
}finally{await b.close()}
