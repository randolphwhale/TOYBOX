// Controlled repaint diagnostic. Times are browser frame intervals and
// synchronous event handler costs. Pass --live to include the editor loop.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {puppeteer} from './lib.mjs';
import {cleanArt,flower,layer} from '../../src/parts/polygonDecor.js';

const live=process.argv.includes('--live');
const dense=cleanArt({name:'Maximum stack',layers:Array.from({length:24},(_,i)=>
 layer(flower(0,2,2-i*.035,32,.82),i%2?'#12997d':'#ff943e',-1.2+i*.145,.12))});
const part=(id,type,pos,props={})=>({id,type,pos,props,scale:[1,1,1],yaw:0,rot:0});
const level={name:'Repaint',version:1,settings:{},parts:[part('s','start',[0,1,0]),part('b','block',[0,0,0]),
 part('simple','polygon_decor',[4,0,0]),part('dense','polygon_decor',[-4,0,0],{$art:dense})]};
const pp=await puppeteer(),b=await pp.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const page=await b.newPage(),errors=[];
 page.setDefaultTimeout(180000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.text().startsWith('Studio sample'))console.log(m.text())});
 await page.setOfflineMode(true);await page.setViewport({width:960,height:720});
 await page.evaluateOnNewDocument(l=>localStorage.setItem('toybox.autosave',JSON.stringify(l)),level);
 await page.goto(pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle');
 await page.waitForFunction(()=>window.app?.editor?.active,{polling:200});
 await page.evaluate(()=>app.renderer.setAnimationLoop(null));await page.keyboard.press('Escape');
 console.log('Browser',await b.version(),'offline, 960×720. Samples in ms, 6 warm-up and 24 measured per action. Editor loop',live?'running':'paused');
 for(const p of level.parts.filter(p=>p.type==='polygon_decor')){
  await page.evaluate(id=>{
   const e=app.editor;e.setTool('select');e.setSelection([id]);e.ui.renderPanel();
   [...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent==='Polygon Studio…').click();
  },p.id);
  await page.waitForSelector('.tbPolygon canvas');
  if(live)await page.evaluate(()=>app.renderer.setAnimationLoop(()=>app.frame()));
  const shape=cleanArt(p.props.$art);
  console.log(shape.name,shape.layers.length,'layers',shape.layers.reduce((n,q)=>n+q.pts.length,0),'vertices');
  for(const action of ['idle','pan','orbit','point']){
   const result=await page.evaluate(async action=>{
    const dlg=document.querySelector('.tbPolygon');
    const control=s=>dlg.querySelector('[aria-label="'+s+'"]');
    const tool=control('Grid tool');tool.value=action==='pan'?'pan':'points';tool.dispatchEvent(new Event('change'));
    const target=control(action==='orbit'?'3D preview':'Drawing grid');
    const frames=[],work=[];
    const counts={model:0},first=app.renderer.info.render.frame;
    let warm=first;
    const watch=(ctx,key)=>{
     const clear=ctx.clearRect;
     ctx.clearRect=function(...args){counts[key]++;return clear.apply(this,args)};
     return ()=>{ctx.clearRect=clear};
    };
    const restore=watch(dlg.querySelector('canvas[aria-hidden]').getContext('2d'),'model');
    for(let i=0;i<30;i++){
     const start=performance.now();
     if(action!=='idle')target.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:i%8<4?'ArrowRight':'ArrowLeft',shiftKey:true}));
     const end=performance.now();await new Promise(r=>requestAnimationFrame(()=>r()));
     if(i===5)warm=app.renderer.info.render.frame;
     if(action==='idle'&&i===5){
      const e=app.editor;
      console.log('Studio sample',JSON.stringify({draws:app.renderer.info.render.frame-first,held:app._studioFrame?.held,
       settled:e.cam.flyT<=0&&!e.scene3d.anims?.length&&!e.scene3d.flashes?.length&&!e.ptr,
       contextLost:app.renderer.getContext().isContextLost()}));
     }
     if(i>=6){frames.push(performance.now()-start);work.push(end-start)}
    }
    const stats=arr=>{arr.sort((a,b)=>a-b);return [.5,.95,1].map(q=>+arr[Math.min(arr.length-1,Math.floor(q*arr.length))].toFixed(2))};
    const modelDraws=counts.model;
    restore();
    const last=app.renderer.info.render.frame;
    return {handler:stats(work),frame:stats(frames),modelDraws,backdropDraws:last-first,afterWarm:last-warm};
   },action);
   console.log(action,'p50 / p95 / worst',JSON.stringify(result));
   if(action==='point'||action==='orbit')assert.ok(result.modelDraws>0,'3D view did not repaint for '+action);
   if(live)assert.equal(result.afterWarm,0,'settled editor rendered during '+action);
  }
  if(live){
   const draw=await page.evaluate(()=>{
    app.renderer.setAnimationLoop(null);
    const frame=()=>app.renderer.info.render.frame;
    document.dispatchEvent(new Event('visibilitychange'));
    const start=frame();app.frame();const refresh=frame();app.frame();
    return [refresh>start,frame()===refresh,!app.renderer.getContext().isContextLost()];
   });
   assert.deepEqual(draw,[true,true,true],'background did not refresh once on visibility event');
  }
  const resumed=await page.evaluate(live=>{
   const start=app.renderer.info.render.frame;
   [...document.querySelectorAll('.tbPolygon button')].find(b=>b.textContent==='Cancel').click();
   if(!live)return null;
   // dialog.close() unsets open synchronously. The native close event
   // releases the watcher and detaches the element in a subsequent task.
   app.frame();
   return {resumed:app.renderer.info.render.frame>start,held:!!app._studioFrame,open:!!app.editor.studioBackdrop?.open};
  },live);
  if(live){
   console.log('First frame after closing',JSON.stringify(resumed));
   assert.deepEqual(resumed,{resumed:true,held:false,open:false});
  }
  await page.waitForFunction(()=>!document.querySelector('.tbPolygon')&&!app.editor.studioBackdrop,{polling:100});
  if(live)console.log('PASS post-warm backdrop, model repaints, visibility refresh, immediate editor resume and close event cleanup');
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
