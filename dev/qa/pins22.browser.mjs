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
 const states=await p.evaluate(async()=>{
  app.renderer.setAnimationLoop(null);
  const reg=app.editor.registry;await app.loadPlay();
  const level={name:'Pin check',version:1,settings:{},ext:{editor:{notes:[{id:'a',at:[0,2,0],text:'here'}]}},parts:['grass_block','start','firefly_swarm','kt_ai_hint'].map((type,i)=>({type,id:type,pos:i?[i-1,1,0]:[0,0,0],scale:i?[1,1,1]:[15,1,15],rot:0,yaw:0,props:{}}))};
  await reg.ensureFor(level);app.enterPlay({level});
  const sample=()=>{
   const result=[0,0,0],w=app.world;
   w.root.traverseVisible(o=>{
    if(o.parent?.name==='play-note-pins')result[0]++;
    if(w.byId.get('firefly_swarm')._makerGuides.includes(o))result[1]++;
    if(w.byId.get('kt_ai_hint')._makerGuides.includes(o))result[2]++;
   });return result;
  };
  const states=[sample()];
  app.setSettings({display:{makerPins:true}});states.push(sample());
  const prev=app.runner;
  for(const allow of [false,true]){
    app.runner={disposed:false,game:{options:{allowMakerPins:allow}}};
    app.applySettings(app.settings());
    const f=await app.openSettings({params:{tab:'display'}});
    const row=f.stage.querySelector('[data-opt="makerPins"]');
    states.push([!!row,...sample()]);
    if(row){
      row.querySelector('button').click();
      states.push(sample());
    }
    f.back();
  }
  app.runner=prev;app.exitPlay();return states;
 });
 console.log(states,errors);assert.deepEqual(states,[[0,0,0],[1,1,2],[false,0,0,0],[true,1,1,2],[0,0,0]]);assert.deepEqual(errors,[]);
}finally{await b.close()}
