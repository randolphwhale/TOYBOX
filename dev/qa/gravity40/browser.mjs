// Offline build smoke. Exercise the actual import dialog, file chooser,
// Play button, keyboard input and WebGL scene. Advance the simulation with
// a fixed clock; these captures are not frame-time measurements.
import {puppeteer} from '../lib.mjs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../../docs/qa/release/build40/gravity/',import.meta.url));
const source=resolve(process.argv[2]||'../Toybox-Builder.html');
const P=await puppeteer();
const browser=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none',
 '--enable-unsafe-swiftshader','--renderer-process-limit=1']});
try{
 const p=await browser.newPage(),errors=[],requests=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,300));console.error(errors.at(-1))}});
 p.on('request',r=>{if(/^https?:/i.test(r.url()))requests.push(r.url().slice(0,100))});
 await p.setOfflineMode(true);
 await p.setViewport({width:960,height:600});
 await p.goto(pathToFileURL(source).href+'?notitle',{timeout:90000});
 await p.waitForFunction(()=>!!window.app?.editor?.ui,{timeout:90000});
 await p.keyboard.press('Escape');
 await p.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay();app.editor.ui.openShare('import')});
 const choose='.tbs-import [data-act="open-file"]';
 await p.waitForFunction(selector=>{
  const el=document.querySelector(selector);if(!el)return false;
  const r=el.getBoundingClientRect();
  return r.width>0&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 },{timeout:90000},choose);
 const [picker]=await Promise.all([p.waitForFileChooser({timeout:90000}),p.click(choose)]);
 await picker.accept([resolve(root,'tumbling-ferry.level.toybox')]);
 await p.waitForSelector('.tbs-import [data-act="play"]',{visible:true});
 await p.click('.tbs-import [data-act="play"]');
 await p.waitForFunction(()=>!!window.app?.world?.player);
 const warm=await p.evaluate(()=>{
  const w=app.world;
  for(let j=0;j<30;j++){w.update(1/60);app.hud.update(1/60)}
  app.renderer.domElement.focus();
  return {name:w.level.name,grounded:w.player.grounded};
 });
 console.log('Imported',warm);assert.equal(warm.name,'Tumbling Ferry');assert.ok(warm.grounded);
 await p.keyboard.down('w');
 let prior=0;
 for(const frame of [1,58,93,99,105,111,127,175,216,240]){
  const sample=await p.evaluate(({frame,prior})=>{
   const w=app.world,p=w.player;
   let air=0,dropped=0,offset=0,steps=0,winRelease=false;
   for(let j=prior;j<frame&&!w.game.finished;j++){
    w.update(1/60);app.hud.update(1/60);steps++;
    if(!p.grounded||p.dead)air++;
    // Opening the victory modal releases movement on the winning tick.
    if(w.input.move.z<.99){if(w.game.finished)winRelease=true;else dropped++}
    offset=Math.max(offset,p.model.root.position.distanceTo(p.pos));
   }
   app.env.update(1/60,p.pos);app.renderer.render(app.scene,app.camera);
   return {frame,steps,air,dropped,winRelease,coins:w.game.coins,offset,goal:w.game.finished,actualFrame:prior+steps,
    field:p.gravityFrame?.field?.id,up:p.model.root.position.clone().set(0,1,0).applyQuaternion(p.model.root.quaternion).toArray()};
  },{frame,prior});
  prior=frame;
  console.log(JSON.stringify(sample));
  await p.screenshot({path:resolve(root,'ferry-'+frame+'.jpg'),type:'jpeg',quality:88});
  assert.ok(sample.steps>0&&!sample.air&&!sample.dropped&&sample.offset<.001);
  if(frame===240)assert.ok(sample.goal&&sample.coins===15);
 }
 await p.keyboard.up('w');
 console.log('Page errors',errors.length,'HTTP requests',requests.length);
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
}finally{await browser.close()}
