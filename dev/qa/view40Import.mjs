// Optional Playwright test. Use after exporting the starter files with
// view40Travel.mjs --out ../pass40/shares. A fresh browser chooses the
// file from the game's Import dialog, starts it and plays via the keyboard.
// Stop automatic ticks to separate key timing from renderer throughput.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {opt,heavySlot} from './lib.mjs';
import {postRoute,allPost,bendRoute} from './view40Route.mjs';
const {firefox,chromium}=createRequire(import.meta.url)('playwright');
const engine=opt('browser','firefox');
const FF=engine==='firefox',browserType=FF?firefox:chromium;
assert(FF||engine==='chromium');
const name=opt('route','ride'),route={ride:postRoute,foot:allPost,bend:bendRoute}[name];
assert(route);
const isBend=name==='bend',title=isBend?'The Hidden Bend':'Orchard Post';
const folder=opt('folder','../pass40/shares');
const level=resolve(folder,isBend?'the-hidden-bend.level.toybox':'orchard-post.level.toybox');
const artifact=pathToFileURL(resolve(opt('file','../Toybox-Builder.html'))).href;
const dir=opt('out','../pass40/import-'+engine+'-'+name);
const width=+opt('width',1152),height=+opt('height',648);
assert(fs.statSync(level).size>1000);
fs.mkdirSync(dir,{recursive:true});
heavySlot('View '+engine+' '+name);
const browser=await browserType.launch(FF?
 {headless:process.argv.includes('--headless'),firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.disabled':false}}:
 {headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let page;
try{
 const context=await browser.newContext({offline:true,viewport:{width,height},deviceScaleFactor:1});
 page=await context.newPage();page.setDefaultTimeout(90000);
 const errors=[],external=[];
 page.on('pageerror',e=>{errors.push(e.message.slice(0,240));console.error('PAGE',errors.at(-1))});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,200));console.error('CONSOLE',errors.at(-1))}});
 page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url().slice(0,140))});
 await page.goto(artifact+'?notitle',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.app?.editor && !!window.__tbShare);
 await page.keyboard.press('Escape');
 const info=await page.evaluate(()=>{
   app.renderer.setAnimationLoop(null);
   const gl=app.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
   const result={renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),gpuLost:gl.isContextLost(),width:innerWidth,height:innerHeight};
   window.__tbShare.openImport();
   return result;
 });
 console.log(engine,browser.version(),JSON.stringify(info),name);assert(!info.gpuLost);
 const pick=page.waitForEvent('filechooser');
 await page.locator('.tbs-dialog [data-act="open-file"]').click();
 await (await pick).setFiles(level);
 const card=page.locator('.tbs-card[data-kind="level"]');
 await card.waitFor({state:'visible'});
 assert((await card.innerText()).includes(title));
 await page.screenshot({path:dir+'/import.png'});
 await page.locator('.tbs-dialog [data-act="play"]').click();
 await page.waitForFunction(()=>window.app?.world?.player && app.mode==='play');
 assert.equal(await page.evaluate(()=>app.world.level.name),title);
 let state;
 for(const [key,n,label] of route){
  if(key)await page.keyboard.down(key);
  state=await page.evaluate(({n,label})=>{
   const w=app.world,p=w.player,c=w.ctx;
   for(let i=0;i<n;i++){
    w.update(1/60);app.hud.update(1/60);app.particles?.update?.(1/60);
   }
   if(label){
    app.renderer.render(app.scene,app.camera);
    app.hud.layout.relayout();
   }
   const tip=document.querySelector('.vw-tip.on'),r=tip?.getBoundingClientRect();
   const marker=c.root.getObjectByName('Return to lane');
   const clip=!!r&&(r.left<0||r.right>innerWidth||r.bottom>innerHeight||r.top<0);
   let obscured=false;
   if(label&&marker?.visible&&r){
    const pin=marker.position.clone().project(app.camera);
    const x=(pin.x+1)*innerWidth/2,y=(1-pin.y)*innerHeight/2;
    obscured=pin.z<1&&x>r.left-12&&x<r.right+12&&y>r.top-12&&y<r.bottom+12;
   }
   return {pos:p.pos.toArray().map(n=>+n.toFixed(2)),carry:p.loadout.carry.item?.part?.type,
    ride:!!p.mounted,coins:w.game.coins,won:w.game.finished,
    view:c.kits.view.key,marker:marker?.visible?marker.userData.returnStatus:null,guide:tip?.textContent,
    obstruction:obscured||clip,overlap:label?app.hud.layout.overlaps():[],
    damage:w.game.hearts,signal:w.signals.get('Parcel'),
    error:!!(p.dead||w._pErr||w.entities.some(e=>e._errd)||app.renderer.getContext().isContextLost())};
  },{n,label});
  if(key)await page.keyboard.up(key);
  if(label)console.log(label,JSON.stringify(state));
  if(['start','behind','return','mill','bridge','cargo','goal'].includes(label)){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    await page.screenshot({path:dir+'/'+label+'.png'});
  }
  assert(!state.error&&!state.obstruction,JSON.stringify(state));
  assert.deepEqual(state.overlap,[]);
  if (label==='bridge')assert(state.signal);
  if (label==='parcel')assert.equal(state.carry,'base_crate');
 }
 assert(state.won);
 if(name==='ride')assert(state.ride&&state.signal&&state.coins>=22);
 if(name==='foot')assert(!state.ride&&state.signal&&state.coins===30);
 if(name==='bend')assert(!state.ride&&state.coins===13);
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('PASS offline file picker, preview, Play now, keyboard and goal',title,name);
} catch(e) {
 try{if(page)await page.screenshot({path:dir+'/failure.png',timeout:10000})}catch{}
 throw e;
} finally{await browser.close()}
