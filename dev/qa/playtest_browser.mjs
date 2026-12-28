import {puppeteer} from './lib.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[];
try {
 const p=await b.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 await p.setViewport({width:800,height:600});await p.setOfflineMode(true);
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
 await p.keyboard.press('Escape');
 const before=await p.evaluate(()=>{const e=app.editor;e.ui.openPartInfo(e.def('switch'));return JSON.stringify(e.store.getLevel().parts);});
 await p.waitForSelector('.tb-try-part',{visible:true,timeout:8000});
 await p.click('.tb-try-part');
 await p.waitForFunction(()=>app.mode==='play'&&app.world?.level.parts.some(p=>p.type==='door'),{timeout:12000});
 await p.evaluate(()=>app.exitPlay());
 assert.equal(await p.evaluate(()=>JSON.stringify(app.editor.store.getLevel().parts)),before);
 console.log('PASS switch trial with door and editor return');
 await p.evaluate(async()=>{
   app.renderer.setAnimationLoop(null);
   await app.loadPlay();
   const parts=['ground_slab','start','card_binder'].map((type,i)=>({type,id:'test'+i,pos:[i===2?5:0,i?1:0,0],yaw:0,rot:0,scale:[1,1,1],props:{}}));
   const level={version:1,name:'Learning',settings:{},parts};
   await app.editor.registry.ensureFor(level);app.enterPlay({level});
   for(let k=0;k<25;k++)app.world.update(1/60);
 });
 await p.keyboard.press('F8');
 const message=await p.evaluate(()=>{
   const w=app.world,h=app.hud,p=w.player;
   const input=w.input;
   p._startSpin(p._computeTuning());w.update(.04);
   input.jump.pressed=true;input.jump.held=true;
   w.update(1/60);h.update(1/60);
   app.renderer.render(app.scene,app.camera);
   return document.querySelector('.playtest-strip')?.textContent;
 });
 console.log(message);assert.match(message,/twirl/i);
 await p.screenshot({path:'../labcheck.png'});
 await p.keyboard.press('F8');
 assert.equal(await p.evaluate(()=>!!document.querySelector('.playtest-strip')),false);
 await p.evaluate(()=>{app.world.ctx.kits.cards.store.chooseStarter('quick_paws');app.world.ctx.kits.cards.openBinder({tab:'decks'});});
 await p.waitForSelector('.scb',{timeout:8000});
 const card=await p.evaluate(()=>{
   const btn=[...document.querySelectorAll('.scb button')].find(b=>b.textContent.includes('Compare openings'));
   if(!btn||btn.getBoundingClientRect().right>innerWidth)throw new Error('Comparison outside viewport');
   btn.click();
   return document.querySelector('.scb').textContent.slice(-1600);
 });
 console.log(card);assert.match(card,/Restore pinned deck|Same 10/);
 await p.screenshot({path:'../deckcheck.png'});
 assert.deepEqual(errors,[]);console.log('PASS real move strip and opening hand comparison');
}finally{await b.close()}
