// Optional Playwright Firefox pass against the offline HTML, using an
// ephemeral profile. Use xvfb-run on Linux with no physical display.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {heavySlot} from './lib.mjs';
import {inspectScore} from '../../src/audio/scoreImport.js';

const {firefox}=createRequire(import.meta.url)('playwright');
const out=resolve(process.argv[2]||'../music48-firefox');
fs.mkdirSync(out,{recursive:true});
heavySlot('musicFirefox48');
const browser=await firefox.launch({headless:process.argv.includes('--headless'),firefoxUserPrefs:{
  'webgl.force-enabled':true,'webgl.disabled':false
}});
const errors=[],network=[];
const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:980,height:700}});
const page=await context.newPage();
const shot=label=>page.screenshot({path:resolve(out,label+'.png')});
page.setDefaultTimeout(120000);
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,250))});
page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))});
page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
const btn=name=>page.locator('#music-room').getByRole('button',{name,exact:true});
const cell=name=>page.locator('#music-room .roll button[aria-label^="'+name+' ·"]');
const setup=async()=>{
  await page.waitForFunction(()=>!!window.app?.editor&&!!window.__tbAudio);
  await page.evaluate(()=>{app.renderer.setAnimationLoop(null);app.setQuality({scale:.75,shadows:'off'})});
  await page.keyboard.press('Escape');
};
const output=async()=>{
  const state=await page.evaluate(()=>__tbAudio.S.ctx?.state);
  if(state!=='running')return {state};
  return page.evaluate(async()=>{
    const {S,engine}=__tbAudio,c=S.ctx;
    const analyser=c.createAnalyser();analyser.fftSize=4096;S.master.connect(analyser);
    const data=new Float32Array(analyser.fftSize),start=c.currentTime;
    const until=performance.now()+1600;
    let peak=0;
    while(performance.now()<until){
      analyser.getFloatTimeDomainData(data);
      for(const x of data)peak=Math.max(Math.abs(x),peak);
      await new Promise(r=>setTimeout(r,32));
    }
    S.master.disconnect(analyser);
    return {state:c.state,elapsed:c.currentTime-start,peak,...engine.engineStats()};
  });
};
try{
  console.log('Firefox',browser.version(),process.platform);
  await page.addInitScript(()=>{
    const part=(id,type,pos,scale=[1,1,1])=>({id,type,pos,props:{},rot:0,yaw:0,scale});
    if(!localStorage.getItem('toybox.autosave'))localStorage.setItem('toybox.autosave',JSON.stringify({
      name:'First notes',version:1,settings:{sky:'day'},parts:[part('p1','start',[0,1,0]),part('p2','block',[0,-1,0],[9,1,9])]}));
  });
  await page.goto(pathToFileURL(resolve(process.env.OFFLINE||'../Toybox-Builder.html')).href+'?notitle',{waitUntil:'domcontentloaded'});
  await setup();
  await page.evaluate(()=>app.editor.ui.showLevelSettings());
  await page.locator('.tb-music-entry button').click();
  await page.waitForSelector('#music-room .roll');
  await cell('C4 bar 1 beat 1').press('Enter');
  await cell('C4 bar 1 beat 1').press('ArrowUp');
  await page.keyboard.press('ArrowRight');await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  for(const name of ['E4 bar 1 beat 2','G4 bar 1 beat 3','A4 bar 1 beat 4','G4 bar 2 beat 1',
    'E4 bar 2 beat 2','D4 bar 2 beat 3','C4 bar 2 beat 4','Kick bar 1 beat 1','Snare bar 2 beat 1']){
    await cell(name).press('Enter');
  }
  const count=()=>page.locator('#music-room .roll .dot').count();
  assert.equal(await count(),11);
  await page.keyboard.press('Control+z');assert.equal(await count(),10);
  await page.keyboard.press('Control+y');assert.equal(await count(),11);
  await btn('▶ Play').click();const preview=await output();
  console.log('Preview',JSON.stringify(preview));
  await shot('notes');
  await btn('■ Stop').click();
  await btn('Share').click();
  const save=async(name,filename)=>{
    const delivery=page.waitForEvent('download');
    await btn(name).click();
    const download=await delivery;
    assert.equal(await download.failure(),null);
    const file=resolve(out,filename);
    await download.saveAs(file);return fs.readFileSync(file);
  };
  const song=JSON.parse(await save('Export Toybox song','firefox.toybox-song.json'));
  assert.equal(inspectScore(song).noteCount,11);
  const wav=await save('Export WAV','firefox.wav');
  assert.equal(wav.subarray(0,4).toString(),'RIFF');
  let peak=0;
  for(let i=44;i<wav.length;i+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(i)));
  assert.ok(peak>250);console.log('Offline WAV bytes',wav.length,'peak',peak);
  await btn('Use in level').click();
  const body=await page.evaluate(()=>{
    const e=app.editor;e.autosave.flush();return e.store.getLevel();
  });
  assert.deepEqual(body.ext.songs.tune1,song);
  await page.reload({waitUntil:'domcontentloaded'});await setup();
  const reloaded=await page.evaluate(()=>app.editor.store.toJSON());
  assert.deepEqual(reloaded.ext.songs.tune1,song);assert.equal(reloaded.parts.length,2);
  await page.evaluate(()=>app.enterPlay());
  await page.waitForFunction(()=>!!app.world?.player);
  await page.evaluate(()=>{for(let i=0;i<90;i++)app.world.update(1/60)});
  const playing=await output();console.log('Play',JSON.stringify(playing));
  await page.keyboard.down('w');
  const result=await page.evaluate(()=>{
    const w=app.world;
    for(let i=0;i<32;i++){w.update(1/60);app.hud.update(1/60)}
    app.renderer.render(app.scene,app.camera);
    return {theme:w.ctx.music.track,z:w.player.pos.z,grounded:w.player.grounded,
      deaths:w.game.deaths,lost:app.renderer.getContext().isContextLost()};
  });
  await page.keyboard.up('w');await shot('play');
  console.log('Keyboard movement',JSON.stringify(result));
  assert.ok(result.theme==='song:tune1'&&result.z>1&&result.grounded&&!result.deaths&&!result.lost);
  if(playing.state==='running'&&playing.elapsed>.5)assert.ok(playing.peak>.001&&playing.played>0&&!playing.errors);
  else console.log('No live audio output available on this Firefox host.');
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('PASS Firefox keyboard authoring, undo, redo, preview transport, song file, rendered audio, offline reload and play');
}catch(e){
  await shot('failure').catch(()=>{});
  throw e;
}finally{await browser.close()}
