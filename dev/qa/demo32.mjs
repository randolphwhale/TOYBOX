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
 for(const [type,sec] of [['vw_move_zone','zoneMoves'],['block','appearance']]){
  await p.evaluate(async type=>{
   const e=app.editor;await e.registry.ensureFor({parts:[{type}]});
   const [a]=e.addParts([{type,pos:[0,4,0],rot:0,yaw:0,scale:[1,1,1],props:{}}],'Place');e.setTool('select');e.setSelection([a.id]);window.partId=a.id;
  },type);
  const root='[data-sec="'+sec+'"]';
  await p.waitForSelector(root+' .tb-xsec-h');
  await p.evaluate(s=>{if(!document.querySelector(s+'.open'))document.querySelector(s+' .tb-xsec-h').click()},root);
  await p.waitForSelector(root+' select');
  const k=await p.evaluate(({root,type})=>{
   const field=[...document.querySelectorAll(root+' select')].find(x=>[...x.options].some(o=>o.value===(type==='block'?'whole':'off')));
   field.value=type==='block'?'whole':'off';field.dispatchEvent(new Event('change'));return app.editor.store.get(window.partId).props
  },{root,type});
  console.log(k);assert.ok(type==='block'?k.$look?.passage==='whole':k.$moves?.jump===false);
  if(type!=='block')await p.waitForSelector(root+' select:disabled');
 }
 await p.evaluate(async()=>{
  app.renderer.setAnimationLoop(null);await app.loadPlay();
  const part=(type,pos,scale,props={})=>({id:type+pos[0],type,pos,scale,props,yaw:0,rot:0});
  const level={name:'Hidden road',version:1,settings:{killY:-40},parts:[part('start',[0,.05,0],[1,1,1]),part('block',[-.1,-1,0],[70,1,26]),part('block',[0,0,0],[6,4,4],{$look:{passage:'radius'}}),part('block',[15,0,0],[6,4,4],{$look:{passage:'whole'}}),...['auto','outline','opaque'].map((obstruction,i)=>part('block',[-10-i*10,0,2.5],[6,4,1],{$look:{obstruction}}))]};
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
 });
 for(const [name,x] of [['radius',0],['whole',15],['outside',0],['auto',-10],['outline',-20],['opaque',-30]]){
  console.log(name,await p.evaluate(([x,name])=>{
   const w=app.world,p=w.player;
   p.pos.set(x,.01,name==='outside'?-6:0);p.vel.set(0,0,0);
   for(let j=0;j<50;j++)w.update(1/60);
   app.camera.position.set(x,2,8);app.camera.lookAt(x,1,0);app.camera.updateMatrixWorld();
   for(let j=0;j<36;j++)w.camera.rig._fades(1/60,p,app.camera.position,1);app.hud.update(.01);app.renderer.render(app.scene,app.camera);
   return [p.pos.toArray(),[...w._passages.values()].map(a=>a.amount),w.camera.rig.fade.k]
  },[x,name]));
  await p.screenshot({path:'../pass32/'+name+'.png'})
 }
 console.log(errors);assert.equal(errors.length,0)
}finally{await b.close()}
