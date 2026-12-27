// Real keyboard events on a fresh offline profile. The simulation clock
// runs in fixed steps so software rendering speed cannot alter the route.
// Node resolves editable level data. Play, glyphs and rendering come from
// the built offline artifact. No injected controller or state changes.
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer, heavySlot, opt} from './lib.mjs';
import {orchardPost} from '../../src/parts/orchardPost.js';
import {postRoute} from './view40Route.mjs';
import assert from 'node:assert/strict';
const out=opt('out','../pass40/route');
const width=+opt('width',1280),height=+opt('height',720);
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try {
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error('page',e.message)});
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,256));console.error('console',m.text().slice(0,256))}});
 await p.setOfflineMode(true);await p.setViewport({width,height});
 await p.goto(pathToFileURL(opt('file','../Toybox-Builder.html')).href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:90000});await p.keyboard.press('Escape');
 await p.evaluate(async level=>{
   app.renderer.setAnimationLoop(null);await app.loadPlay();
   await app.editor.registry.ensureFor(level);app.enterPlay({level});
 },orchardPost());
 const inspect=async(n,render)=>p.evaluate(({n,render})=>{
   const w=app.world,p=w.player;
   for(let i=0;i<n;i++){w.update(1/60);app.hud.update(1/60);app.particles?.update?.(1/60)}
   if(n===0)w.update(0);
   if(render)app.renderer.render(app.scene,app.camera);
   const get=t=>w.entities.find(e=>e.part?.type===t);
   const marker=(w.ctx.root||w.root||w.ctx.scene).getObjectByName('Return to lane');
   if (render)app.hud.layout.relayout();
   const tip=document.querySelector('.vw-tip.on'),rect=tip?.getBoundingClientRect();
   const overlap=render ? app.hud.layout.overlaps() : [];
   let pinCovered=false;
   if (render && marker?.visible && rect) {
     app.camera.updateMatrixWorld();
     const point=marker.position.clone().project(app.camera);
     const x=(point.x+1)*innerWidth*.5,y=(1-point.y)*innerHeight*.5;
     pinCovered=point.z<1 && x>rect.left-12 && x<rect.right+12 && y>rect.top-12 && y<rect.bottom+12;
   }
   return {t:+w.ctx.time.toFixed(2),overlap,pinCovered,at:p.pos.toArray().map(v=>+v.toFixed(2)),
     yaw:+w.camera.yaw.toFixed(2),view:w.ctx.kits.view.key,guide:tip?.textContent,
     clipped:!!rect&&(rect.left<0||rect.right>innerWidth||rect.bottom>innerHeight||rect.top<0),
     marker:marker?.visible?marker.userData.returnStatus:null,ride:!!p.mounted,
     crate:!!p.loadout.carry.item,plate:get('logic_item_plate')?.down,
     on:w.signals.get('Parcel'),deck:+get('bridge')?.prog?.toFixed(3),
     coins:w.game.coins,finish:w.game.finished,
     fault:!!(w._pErr || w.entities.some(e=>e._errd) || p.dead || p.pos.y<-.1)};
 },{n,render});
 let use='v',last;
 for(const [key,n,label] of postRoute){
   const event=key==='v'?use:key;
   if(event)await p.keyboard.down(event);
   const s=last=await inspect(n,!!label);
   if(event)await p.keyboard.up(event);
   if(label){
     console.log(label,JSON.stringify(s));
     if (!process.argv.includes('--quick')||['office','behind','mill','cargo','goal'].includes(label)){
       await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
       await p.screenshot({path:out+'/'+label+'.png'});
     }
     if(label==='start'||label==='explore'||label==='trotter'||label==='depth'){
       use=label==='start'?'y':label==='explore'?'v':label==='trotter'?'u':'v';
       const ctx=s.ride?'vehicle':'foot';
       await p.evaluate(({ctx,use})=>app.world.input.bindings.bind('flipView','Key'+use.toUpperCase(),{context:ctx,slot:0}),{ctx,use});
       const fresh=await inspect(0,false);
       const tip=await p.$eval('.vw-tip',e=>e.textContent);
       console.log('rebind',ctx,use,fresh.guide,tip);
       if(!process.argv.includes('--probe'))assert(fresh.guide?.includes(use.toUpperCase()),'a live prompt reflects '+ctx+' changes');
     }
   }
   if(!process.argv.includes('--probe')){
     assert(!s.fault&&!s.clipped&&!s.pinCovered,JSON.stringify(s));
     assert.deepEqual(s.overlap,[],label+' HUD '+JSON.stringify(s.overlap));
     if(label==='parcel')assert(s.crate);
     if(label==='behind')assert(s.marker&&s.crate&&!s.on);
     if(label==='bridge'||label==='crossing')assert(s.on&&s.deck===1);
     if(label==='mill')assert(s.ride&&s.marker&&s.view==='excursion');
     if(label==='ride')assert(s.ride&&s.view==='side'&&Math.abs(s.at[2])<.08);
   }
 }
 assert.deepEqual(errors,[]);assert(last.ride&&last.plate&&last.finish);
 console.log('PASS offline keyboard delivery, mount and goal',width,height);
} finally {await b.close()}
