import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 await p.evaluate(()=>{app.renderer.setAnimationLoop(null);app.editor.ui.showLevelSettings()});
 await p.waitForSelector('.tb-music-entry');
 for(const width of [800,1024,1280,1600]){
  await p.setViewport({width,height:width===800?600:720});
  const info=await p.evaluate(()=>{
   const box=document.querySelector('.tb-music-entry'),button=box.querySelector('button'),text=box.querySelector('p');
   button.scrollIntoView({block:'center',behavior:'instant'});
   const r=button.getBoundingClientRect(),h=text.getBoundingClientRect();
   return {gap:h.top-r.bottom,width:r.width,over:button.scrollWidth-button.clientWidth,txt:text.scrollWidth-text.clientWidth};
  });
  console.log(width,info);assert(info.gap>=6&&info.width>100&&info.over<=1&&info.txt<=1);
 }
 const checks=await p.evaluate(async()=>{
  const e=app.editor;const reg=e.registry;
  const count=reg.byCategory().find(x=>x.id==='obstacles').defs.length;
  await app.loadPlay();
  e.store.setExt({editor:{notes:[{id:'own',at:[5,2,0],text:'mine'}]}});
  const level={name:'Pin check',version:1,settings:{},ext:{editor:{notes:[{id:'a',at:[0,2,0],text:'here'},{id:'b',at:[5,2,0],text:'there'}]}},parts:['ground_slab','start'].map((type,i)=>({type,id:type,pos:[0,i,0],scale:[1,1,1],rot:0,yaw:0,props:{}}))};
  await reg.ensureFor(level);app.enterPlay({level});
  const pins=()=>{let n=0;app.scene.traverseVisible(o=>{if(o.parent?.name==='maker-notes'||o.parent?.name==='play-note-pins')n++});return n};
  const states=[pins()];for(const v of [true,false,true]){app.applySettings({...app.settings(),display:{...app.settings().display,makerPins:v}});states.push(pins())}
  app.exitPlay();return {count,states,stale:!!app.scene.getObjectByName('play-note-pins')};
 });
 console.log(checks,errors);assert.deepEqual(checks,{count:100,states:[0,2,0,2],stale:false});assert.deepEqual(errors,[]);
 console.log('PASS Music button geometry and maker pins');
}finally{await b.close()}
