// Offline comparison. Boot one editor per file. Walk up to Dot's actual W1
// sign, then test a double-faced board from three positions on a small lawn.
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
import assert from 'node:assert/strict';
const out=opt('out','../sign40'),before=opt('before',''),file=opt('file','../Toybox-Builder.html');
let id=0;
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+(++id),type,pos,scale,props,rot:0,yaw:0});
const lawn={version:1,name:'Bell garden',settings:{sky:'day'},parts:[
 part('ground_slab',[0,0,0],[3,1,3]),part('start',[0,1.05,1.65]),
 part('signpost',[0,1,0],[1,1,1],{text:'The hilltop bell rings when the last light falls.|Watch for the fireflies.',read:'always',title:'Bell garden',display:'title'}),
 part('tree',[-4,1,-5]),part('tree',[4,1,4])
]};
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),browser=await P.launch({headless:'shell',protocolTimeout:240000,args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 console.log(await browser.version());
 const failures=[];
 for(const [name,html] of [['before',before],['after',file]]){
  if(!html)continue;
  const page=await browser.newPage(),errors=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))});
   await page.setViewport({width:960,height:600});await page.setOfflineMode(true);
   await page.evaluateOnNewDocument(()=>localStorage.setItem('toybox.controls.v1',JSON.stringify({scheme:'th'})));
   await page.goto(pathToFileURL(html).href+'?notitle',{timeout:220000});
   await page.waitForFunction(()=>!!window.app?.editor,{timeout:220000});
   await page.keyboard.press('Escape');
   await page.evaluate(async()=>{
    app.renderer.setAnimationLoop(null);app.renderer.shadowMap.enabled=false;
    await app.loadPlay();
   });
   const scenarios=[['Mascot',world.levels['w1-boss']],['Front',lawn],['Side',null],['Reverse',null],['First',null]];
   let previousPortrait;
   for(const [label,level] of scenarios){
    const start=await page.evaluate(async(label,level)=>{
     if(level){
      if(app.mode==='play')app.exitPlay();
      await app.editor.registry.ensureFor(level);app.enterPlay({level});
     }
     const w=app.world,p=w.player,i=w.input,c=app.camera;
     const tick=n=>{for(let j=0;j<n;j++)w.update(1/60)};
     if(label==='Mascot'){
      tick(36);i.simulateKey('KeyA',true);i.simulateKey('KeyW',true);
      for(let j=0;j<45&&!w.ctx._npcHub.near;j++)tick(1);
      i.simulateKey('KeyA',false);i.simulateKey('KeyW',false);tick(25);
     }else{
      if(label==='Side')p.pos.set(1.65,1,0);else p.pos.set(0,1,1.65);
      p.yaw=label==='Side'?-Math.PI/2:label==='Reverse'?0:Math.PI;
      w.camera.snapBehind();w.camera.yaw=p.yaw;tick(55);
      if(label==='First'){w.ctx.kits.view.setView('first');tick(60)}
     }
     const r=w.camera.rig;
     return {yaw:w.camera.yaw,near:!!w.ctx._npcHub.near?.isSign,style:r.level.style,held:r.manualT,clip:r.clipDist,
       player:p.pos.toArray(),view:w.ctx.kits?.view?.kind,boss:!!r.bossT,first:!!w.ctx.firstPerson?.active,silhouette:r._silWant};
    },label,level);
    console.log(name,label,'approach',JSON.stringify(start));
    assert(start.near,label+' prompt');
    if(label==='Mascot'){
     await page.keyboard.down('e');
     await page.evaluate(()=>{for(let i=0;i<3&&!app.world.ctx._npcHub.panel;i++)app.world.update(1/60)});
     await page.keyboard.up('e');
    }else{
     // Controlled poses exercise the actual reader directly. Keep the W1
     // approach above as the end-to-end keyboard case.
     await page.evaluate(()=>app.world.ctx._npcHub.near.interact());
    }
    const state=await page.evaluate(label=>{
     const w=app.world,h=w.ctx._npcHub,c=app.camera,r=w.camera.rig,steps=[60,30,45,60,20,90,48,80,35,50,120,60];
     if(!h.panel?.owner?.isSign)throw Error(label+' failed to open');
     const x=[],anchor=w.player.pos.clone().set(13,5,-8);
     let peak=0;
     for(let t=0,j=0;t<(label==='Mascot'?5:1.6);j++){
      const dt=1/steps[j%steps.length];w.update(dt);t+=dt;
      if(t>2.5){c.updateMatrixWorld(true);const u=anchor.clone().project(c).x*957;if(x.length)peak=Math.max(peak,Math.abs(u-x.at(-1)));x.push(u)}
     }
     app.hud.update(1/60);app.hud.layout.relayout();app.renderer.render(app.scene,c);
     return {angle:w.camera.yaw,optical:!!r.readView,turn:(r.readView?.turn||0)*180/Math.PI,
      silhouette:r._silWant,first:!!w.ctx.firstPerson?.active,
      text:h.dlg?.text,stepPx1914:peak,camera:c.position.toArray(),errors:!!w._pErr||w.entities.some(e=>e._errd)};
    },label);
    const portrait=await page.$eval('.sd-pf img',async el=>{
     await el.decode();
     await Promise.all(el.closest('.sd-pf').parentElement.getAnimations().filter(a=>isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{})));
     return el.currentSrc;
    });
    assert.ok(portrait.startsWith('data:image/'));
    state.reusedPortrait=label!=='Mascot'&&previousPortrait===portrait;
    previousPortrait=portrait;
    await page.screenshot({path:out+'/'+name+'-'+label+'.png'});
    const end=await page.evaluate(()=>{
     const w=app.world;w.ctx._npcHub.closePanel();
     for(let n=0;n<66;n++)w.update(1/60);
     return {yaw:w.camera.yaw,held:!!w.camera.rig.readView,silhouette:w.camera.rig._silWant,first:!!w.ctx.firstPerson?.active};
    });
    console.log(name,label,JSON.stringify({...state,start:start.yaw,end:end.yaw}));
    assert(state.text&&!state.errors&&!end.held);
    if(name==='after'){
     assert(Math.abs(Math.sin((state.angle-start.yaw)/2))<.001&&Math.abs(Math.sin((end.yaw-start.yaw)/2))<.001);
     assert.equal(state.optical,['Front','Side','Reverse'].includes(label));
     assert.equal(state.reusedPortrait,['Side','Reverse','First'].includes(label));
     assert.equal(state.first,label==='First');
     assert.equal(start.first,state.first);assert.equal(end.first,state.first);
     if(state.optical){
      assert.equal(state.silhouette,false);
      assert.equal(start.silhouette,end.silhouette);
     }
     assert(state.stepPx1914<.1);
     assert(Math.abs(state.turn)<=32.01);
    }
   }
   assert.deepEqual(errors,[]);
  }catch(e){
    console.error(name,e.message,errors);
    try{await page.screenshot({path:out+'/'+name+'-failure.png'})}catch{}
    failures.push(name+': '+e.message);
  }finally{await page.close()}
 }
 assert.deepEqual(failures,[]);
 console.log('PASS offline reading, lettering, movement frame and return');
}finally{await browser.close()}
