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
   const type='enemy_walker';
   const [added]=e.addParts([{id:'demo',type,props:{},scale:[4,4,4],pos:[4,1,0],yaw:0,rot:0}],'Test');
   e.setSelection([added.id]);u.renderPanel();
   const sec=()=>u.props.querySelector('[data-sec=appearance]');
   if(!sec())throw Error('Missing appearance');
   if(!sec().classList.contains('open'))sec().querySelector('.tb-xsec-h').click();
   u.renderPanel();
   const apply=(k,v)=>{const f=sec().querySelector(k);if(!f)throw Error(sec().innerText);if(f.type==='checkbox')f.checked=v;else f.value=v;f.dispatchEvent(new Event('change'));u.renderPanel()};
   apply('input[type=color]','#efa400');
   apply('input[type=checkbox]',true);
   apply('select','on');
   apply('input[type=text]','Q');
   const look=e.selectedParts()[0].props.$look;
   if(!look.invisible||look.channel!=='Q'||look.shadow!=='on'||!Object.values(look.colors).includes('#efa400'))throw Error(JSON.stringify(look));
   const panel=sec(); if(panel.scrollWidth>panel.clientWidth+2)throw Error('Panel overflow');
 });
 const rpg='[data-sec=species]';
 await p.evaluate(s=>{const box=document.querySelector(s);if(!box)throw Error('RPG not listed');if(!box.classList.contains('open'))box.querySelector('.tb-xsec-h').click()},rpg);
 await p.waitForSelector(rpg+' input[type=number]',{timeout:15000});
 const level=await p.evaluate(s=>{
  const root=document.querySelector(s),n=root.querySelector('input[type=number]');
  if(root.scrollWidth>root.clientWidth+3)throw Error('RPG panel overflow');
  n.value=10;n.dispatchEvent(new Event('change'));return app.editor.selectedParts()[0].props.$lvl;
 },rpg);
 assert.equal(level,10);
 assert.deepEqual(errors,[]);console.log('PASS offline editor swatches, shadow, invisible and channel and RPG level 10 for giant Wobbler');
}finally{await b.close()}
