// Exercise both game export choices in the offline editor. Compare the
// actual downloaded bytes to the code and import every file independently.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {engine,puppeteer} from './lib.mjs';
import {makeGame} from '../../src/game/GameProject.js';
import {gardenScore} from '../../src/editor/music/GardenScore.js';
import {publishScore} from '../../src/audio/score.js';
import {readShare,canonGame} from '../../src/core/share/index.js';
import {decodeCode} from '../../src/core/share/codec.js';

await engine();
const track=publishScore(gardenScore());
const level=name=>({name,settings:{sky:'day',musicTrack:'song:garden'},
  parts:[{type:'start',id:'pip',pos:[0,1,0]},{type:'grass_block',id:'step',pos:[0,0,0],scale:[8,1,8]}],
  ext:{songs:{garden:structuredClone(track)}}});
const game=makeGame({title:'Fête du jardin 🎵',author:'Chloé',levels:{arch:level('Under the arch'),gate:level('At the gate')}});
const signature=canonGame(game);
const out=path.resolve(process.argv[2]||'../music-files');
mkdirSync(out,{recursive:true});
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:240000,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await b.newPage(),client=await page.createCDPSession();
page.setDefaultTimeout(150000);
const errors=[],network=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,210))});
page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
const save='.tbs-dialog [data-act="download"]';
const copies='.tbs-dialog input[aria-label="Full song copies"]';
const wait=fn=>page.waitForFunction(fn,{polling:100});
const ready=()=>wait(()=>document.querySelector('.tbs-dialog [data-act="download"]')?.closest('.tbs-row')?.querySelector('small')?.textContent?.includes('B'));
const compact=()=>page.$eval(save,b=>b.closest('.tbs-row').querySelector('input[type="checkbox"]').checked);
const shelf=()=>page.evaluate(()=>!!document.querySelector('.tbs-dialog input[aria-label="Full song copies"]')?.offsetWidth);
const close=async()=>{
 await page.locator('.tbs-dialog [aria-label="Close"]').click();
 await wait(()=>!document.querySelector('.tbs-dialog'));
};
const download=async()=>{
 const to=mkdtempSync(path.join(out,'download-'));
 await client.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:to});
 await page.locator(save).click();
 for(let j=0;j<400;j++){
  const name=readdirSync(to).find(x=>x.endsWith('.toybox'));
  if(name)return readFileSync(path.join(to,name),'utf8');
  await new Promise(r=>setTimeout(r,60));
 }
 throw Error('Download failed');
};
try{
 await page.setOfflineMode(true);await page.setViewport({width:1024,height:720});
 await page.goto(pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle',{waitUntil:'domcontentloaded'});
 await wait(()=>window.app?.editor&&window.__tbShare);
 await page.evaluate(()=>app.renderer.setAnimationLoop(null));await page.keyboard.press('Escape');
 await page.evaluate(game=>{window.shelfExport=__tbShare.openGameExport(game)},game);
 await ready();assert(await shelf());assert.equal(await compact(),false);
 const sizes=[];
 for(const [full,small] of [[false,false],[false,true],[true,true],[true,false]]){
  const checked=await page.$eval(copies,e=>e.checked);
  if(full!==checked){
   await page.locator(copies).click();await ready();
   assert.equal(await compact(),small,'Remember the current file choice while rebuilding');
  }
  if(small!==await compact()){
   await page.$eval(save,b=>b.closest('.tbs-row').querySelector('input[type="checkbox"]').click());
   await ready();
  }
  assert.equal(await compact(),small);
  const code=await page.evaluate(()=>shelfExport.code);
  const raw=JSON.parse((await decodeCode(code)).json);
  assert.equal(raw.musicBundle,full?undefined:1);
  assert.equal(canonGame((await readShare(code)).game),signature);
  const data=await download(),bytes=new TextEncoder().encode(data).length;
  if(small)assert.equal(data,code+'\n');
  else{
   const wire=JSON.parse(data);
   assert.equal(wire.musicBundle,full?undefined:1);
   if(full)assert.ok(wire.data.levels.gate.min.x.songs.garden.tracks.length);
   else assert.equal(wire.data.levels.gate.min.x.songs.garden.$scoreFrom[0],'arch');
  }
  assert.equal(canonGame((await readShare(data)).game),signature);
  const label=await page.$eval(save,b=>b.closest('.tbs-row').querySelector('small').textContent);
  assert.ok(label.endsWith(Math.max(1,Math.round(bytes/1024))+' KB'));
  console.log('PASS',full?'full copies':'shared score',small?'compact':'readable',bytes,'UTF-8 bytes',label);
  sizes.push(bytes);
  if(!small)await page.screenshot({path:path.join(out,full?'copies.png':'shared.png')});
 }
 assert(sizes[0]<sizes[3]&&sizes[1]<sizes[0]);
 await close();
 await page.evaluate(game=>{__tbShare.openGameExport(game)},makeGame({title:'One copy',levels:{solo:level('Solo')}}));
 await ready();assert.equal(await shelf(),false);await close();
 await page.evaluate(()=>{__tbShare.openLevelExport()});await ready();assert.equal(await shelf(),false);await close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('PASS sharing options hidden when no aliases are written, no errors or network requests');
}catch(e){
 console.error(e.message.slice(0,180),errors);
 await page.screenshot({path:path.join(out,'failed.png')}).catch(()=>{});
 throw e;
}finally{await b.close()}
