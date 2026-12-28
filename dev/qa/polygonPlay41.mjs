// Import the original level download in a fresh offline browser and play with
// real key events. Explicit 60 Hz steps decouple timing from GPU throughput.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {readShare} from '../../src/core/share/index.js';
import {puppeteer} from './lib.mjs';
const levelFile=path.resolve(process.argv[2]||'docs/qa/release/build41/polygon/mothlight-lane.level.toybox');
const root=path.resolve(process.argv[3]||'../polygon41-play');
mkdirSync(root,{recursive:true});
const course=(await readShare(readFileSync(levelFile,'utf8'))).level;
assert.equal(course.name,'Mothlight Lane');
const artOf=l=>l.parts.filter(p=>p.type==='polygon_decor').map(p=>p.props.$art);
const P=await puppeteer(),browser=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const page=await browser.newPage(),errors=[],net=[];
const log=(label,value)=>console.log(label,JSON.stringify(value));
async function shot(file){
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 await page.screenshot({path:path.join(root,file+'.png')});
}
try{
 page.setDefaultTimeout(90000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,200));console.error(errors.at(-1))}});
 page.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});
 await page.evaluateOnNewDocument(()=>{
  window.emptyAtStartup=['toybox.autosave','toybox.polygon.v1'].every(k=>localStorage.getItem(k)===null);
 });
 await page.setOfflineMode(true);await page.setViewport({width:800,height:600});
 await page.goto(pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.app?.editor&&!!window.__tbShare,{polling:100,timeout:180000});
 await page.keyboard.press('Escape');
 const info=await page.evaluate(()=>{
  app.renderer.setAnimationLoop(null);
  const gl=app.renderer.getContext();
  const info={empty:window.emptyAtStartup,lost:gl.isContextLost(),editor:app.editor.store.toJSON().name};
  window.__tbShare.openImport();
  return info;
 });
 log('Offline recipient '+await browser.version(),info);
 assert.ok(info.empty&&!info.lost&&info.editor!==course.name);
 await page.waitForFunction(()=>!!document.querySelector('.tbs-dialog [data-act="open-file"]'),{polling:100});
 await page.evaluate(async()=>{
  await Promise.all([...document.querySelectorAll('.tbs-dialog,.tbs-back')].flatMap(d=>d.getAnimations().map(a=>a.finished)));
 });
 const [picker]=await Promise.all([page.waitForFileChooser(),page.click('.tbs-dialog [data-act="open-file"]')]);
 await picker.accept([levelFile]);
 console.log('Opened',path.basename(levelFile));
 await page.waitForFunction(()=>[...document.querySelectorAll('.tbs-dialog button')].some(b=>b.offsetWidth&&b.textContent.includes('Play now')),{polling:100});
 assert.ok(await page.$eval('.tbs-card[data-kind="level"]',el=>el.textContent.includes('Mothlight Lane')));
 await shot('import');
 await page.click('.tbs-dialog [data-act="play"]');
 await page.waitForFunction(()=>app.mode==='play'&&!!app.world?.player,{polling:100});
 assert.equal(await page.evaluate(()=>app.world.level.name),course.name);
 console.log('Play now opened',course.name);
 await page.setViewport({width:1200,height:760});
 const play=await page.evaluate(()=>{
  const w=app.world;for(let i=0;i<120;i++){w.update(1/60);app.hud.update(1/60);app.particles?.update(1/60)}
  const drawings=w.entities.filter(e=>e.part.type==='polygon_decor');
  app.resize();app.renderer.render(app.scene,app.camera);app.hud.layout.relayout();return {x:w.player.pos.x,y:w.player.pos.y,grounded:w.player.grounded,art:drawings.map(e=>e.part.props.$art),proxies:drawings.map(e=>e.colliders.length)};
 });
 assert.deepEqual(play.art,artOf(course));assert.deepEqual(play.proxies,artOf(course).map(a=>+(a.hit.kind!=='none')));
 assert.equal(play.proxies.reduce((a,b)=>a+b),1);assert.equal(new Set(play.art.map(a=>a.id)).size,4);
 assert.ok(play.grounded&&Math.abs(play.y-2)<.02);await shot('in-play');
 log('PASS downloaded level, Play now in a fresh browser context and 120 ticks',{designs:play.art.map(a=>a.name),proxies:play.proxies,y:play.y,grounded:play.grounded});
 const run=n=>page.evaluate(n=>{
  const w=app.world;
  let ticks=0;for(;ticks<n&&!w.game.finished;ticks++){w.update(1/60);app.hud.update(1/60);app.particles?.update(1/60)}
  const p=w.player;
  if(w._pErr||w.entities.some(e=>e._errd)||app.renderer.getContext().isContextLost())throw Error('Runtime or graphics error');
  return {ticks,z:+p.pos.z.toFixed(2),y:+p.pos.y.toFixed(2),grounded:p.grounded,coins:w.game.coins,deaths:w.game.deaths,finished:w.game.finished};
 },n);
 await page.keyboard.down('w');
 const takeoff=await run(58);log('Walk from steps through arch',takeoff);
 assert.ok(takeoff.z>7&&takeoff.coins===3&&takeoff.grounded);
 await page.keyboard.down('Space');const air=await run(25);await page.keyboard.up('Space');
 log('Jump across opening',air);assert.ok(air.y>2&&!air.grounded);
 await page.evaluate(()=>{app.hud.layout.relayout();app.renderer.render(app.scene,app.camera)});await shot('jump');
 const landed=await run(33);log('Land between lamps',landed);assert.ok(landed.z>15&&landed.grounded);
 await page.keyboard.down('Space');await run(25);await page.keyboard.up('Space');
 const finish=await run(42);await page.keyboard.up('w');log('Jump up ledge to goal',finish);
 assert.ok(finish.z>20&&finish.coins===10&&finish.finished&&finish.deaths===0);
 await page.evaluate(()=>app.frame());
 await shot('finish');
 assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
 console.log('PASS offline level file picker, preview, Play now and two-jump finish without a shelf');
}catch(err){await page.screenshot({path:path.join(root,'failed.png')});throw err}finally{await browser.close()}
