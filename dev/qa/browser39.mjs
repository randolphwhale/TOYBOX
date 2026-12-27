import {mkdirSync} from 'node:fs';
mkdirSync('../pass39',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});await p.setOfflineMode(true);
 await p.setViewport({width:900,height:800});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,800));console.log(errors.at(-1))}});
 await p.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay()});
 const result=await p.evaluate(async()=>{
  const level={version:1,name:'Ribbon',settings:{sky:'space',killY:-50},parts:[
  {type:'gravity_ribbon',id:'ribbon',pos:[0,-2,0],props:{path:'eight',enemies:true},yaw:0,rot:0,scale:[1,1,1]},
  {type:'start',id:'p',pos:[0,2.08,0],props:{},yaw:0,rot:0,scale:[1,1,1]}]};
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
  const w=app.world,p=w.player;
  for(let j=0;j<45;j++)w.update(1/60);
  w.input.simulateKey('KeyW',true);
  const trail=[];let len=0,dist=0;
  const prev=p.pos.clone();
  for(let j=0;j<380;j++){
   w.update(1/60);len+=prev.distanceTo(p.pos);prev.copy(p.pos);
   const off=p.pos.distanceTo(p.model.root.position);
   dist=Math.max(dist,off);
   if(j%60===0)trail.push([j,p.state,p.grounded,off]);
  }
  return {trail,len,dist};
 });
 console.log(result);assert(result.dist<.001&&result.len>30);
 for(const n of [0,14,30,55,87,139]){
  await p.evaluate(count=>{
   const w=app.world;
   for(let j=0;j<count;j++)w.update(1/60);
   app.hud.update(1/60);app.env.update(1/60,w.player.pos);app.renderer.render(app.scene,app.camera);
  },n);
  await p.screenshot({path:'../pass39/view'+n+'.png'});
 }
 console.log(errors);assert.equal(errors.length,0);
}finally{await b.close()}
