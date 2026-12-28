import {execFileSync} from 'node:child_process';
const courses=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',"const {courses}=await import('./dev/qa/trials33.mjs'); console.log(JSON.stringify(courses))"]).toString().trim().split('\n').at(-1));
import {mkdirSync} from 'node:fs';
mkdirSync('../pass38',{recursive:true});
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});await p.setOfflineMode(true);
 await p.setViewport({width:1060,height:800});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,800));console.log(errors.at(-1))}});
 await p.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay()});
 await p.evaluate(async()=>{

  const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,props,yaw:0,rot:0});
  const level={name:'Foam',version:1,parts:[part('start',[0,1.1,0]),part('water_blob',[0,0,0])],settings:{killY:-40},ext:{view:{preset:'side',side:{axis:90}}}};
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
  const w=app.world,fx=w.ctx.particles,burst=fx.burst.bind(fx),log=[];
  fx.burst=(k,pos,o)=>{if(k==='splash')log.push([pos.toArray(),o.speed]);burst(k,pos,o)};
  for(let j=0;j<22;j++)w.update(1/60);
  window.waterLog=log;
 });

 const checks=await p.evaluate(()=>{
  const w=app.world,log=window.waterLog;
  w.input.simulateKey('Space',true);
  for(let j=0;j<50;j++){
   w.update(1/60);
   app.particles.update(1/60);
   if(log.length && j>34)break;
  }
  app.hud.update(.05);app.renderer.render(app.scene,app.camera);
  w.input.simulateKey('Space',false);
  return [log,w.player.state,w.player.pos.toArray()];
 });

 console.log('Foam',JSON.stringify(checks));await p.screenshot({path:'../pass38/foam.png'});
 assert.equal(checks[0].length,1);
 for(const [i,l] of courses.entries()){
 const result=await p.evaluate(async level=>{
  if(app.mode==='play')app.exitPlay();
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
  const w=app.world;
  for(let j=0;j<70;j++)w.update(1/60);
  app.hud.update(.05);app.renderer.render(app.scene,app.camera);
  return [w.ctx.firstPerson?.active,w.entities.find(e=>e.isBoss)?.part.type,w.player.pos.toArray(),w.game.hearts];
 },l);
 console.log(l.name,result);assert(result[0]&&result[1]);assert.equal(result[3],3);
 const gap=await p.evaluate(()=>{const boss=document.querySelector(".hud .hx-boss.on"),toast=document.querySelector(".hud .hud-toast");return boss&&toast?toast.getBoundingClientRect().top-boss.getBoundingClientRect().bottom:null});
 console.log("Boss to message gap",gap);if(gap!==null)assert(gap>=0);
 await p.screenshot({path:'../pass38/course'+i+'.png'});
 }
 console.log(errors);assert.equal(errors.length,0)
}finally{await b.close()}
