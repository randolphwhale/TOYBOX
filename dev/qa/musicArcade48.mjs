// Decathlon ranks first by visible mesh count before frustum culling among
// the 25 Arcade Shelf scenes (musicArcadeRank48.mjs). Compare identical
// settings, camera, physics ticks and boot state in fresh browser pages.
// Use --prerender for a third pass using locally cached dry chords.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolveGame} from './lib_game.mjs';
import {getLevel} from '../../src/game/GameProject.js';
import {gardenScore} from '../../src/editor/music/GardenScore.js';
import {lane,compileScore,publishScore} from '../../src/audio/score.js';
import {inspectScore} from '../../src/audio/scoreImport.js';
import {puppeteer} from './lib.mjs';

const original=getLevel(await resolveGame('tb-arcade'),'stadium');
const file=process.env.OFFLINE||'../Toybox-Builder.html';
const P=await puppeteer();
const browser=await P.launch({headless:'shell',protocolTimeout:300000,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--expose-gc']});
const number=(n)=>+n.toFixed(3);
function summary(array){
 const a=array.slice().sort((a,b)=>a-b);
 const value=q=>number(a[Math.max(0,Math.ceil(a.length*q)-1)]);
 return {p50:value(.5),p95:value(.95),p99:value(.99),max:value(1)};
}
function dense(bpm,sig){
 const demo=gardenScore();
 assert.equal(sig,demo.sig);
 demo.name='Clockwork Decathlon';
 demo.bpm=bpm;demo.markers=[];
 for(const l of demo.tracks){
   l.role='always';l.volume*=.65;delete l.invert;
 }
 for(const [i,v] of ['bell','lute','vibes','epiano','drum','pluck'].entries()){
   const l={...lane(v),volume:.11,pan:(i-2.5)/3,echo:i%2?.2:0,room:i%2?0:.15};
   for(const pattern of [0,1,2])for(let step=0;step<32;step++){
     if(i>1&&step%2)continue;
     const motif=[0,4,7,9,12,9,7,4];
     const pitch=v==='drum'?[1,2,0,6][step/2%4]:motif[(i+step+pattern)%8]-12+12*(i%3);
     l.notes.push({pitch,step,pattern,length:i<2?1:3,velocity:step%4===0?.75:.4});
   }
   demo.tracks.push(l);
 }
 const out=publishScore(demo);
 const {noteCount}=inspectScore(out);
 const c=compileScore(out);
 console.log('Dense score',JSON.stringify({lanes:out.tracks.length,notes:noteCount,expanded:c.steps.flat().length,
   peak:c.peak,bpm:out.bpm,sig:out.sig}));
 return out;
}

async function sample(variant,clock){
 const page=await browser.newPage(),errors=[];
 const level=structuredClone(original);
 if(variant!=='stock'){
   const song=dense(clock.bpm,clock.sig);
   level.ext??={};level.ext.songs={...level.ext.songs,test:song};
   Object.assign(level.settings,{musicTrack:'song:test',bpm:clock.bpm,timeSig:clock.sig});
   if(variant==='prerender')level.ext.music={room:{version:1,prerender:true}};
 }
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,250));console.error(errors.at(-1))}});
 page.setDefaultTimeout(180000);
 const client=await page.createCDPSession();
 await client.send('Performance.enable');
 const measure=async()=>{
   // Ignore dead JS wrappers where possible. Native audio and graphics
   // driver memory are outside Runtime.getHeapUsage's scope.
   await client.send('HeapProfiler.collectGarbage');
   const heap=await client.send('Runtime.getHeapUsage');
   const metrics=Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
   const resources=await page.evaluate(()=>{
     const info=app.renderer.info;
     return {geometries:info.memory.geometries,textures:info.memory.textures,
       decks:__tbAudio.engine.engineStats().decks,voices:__tbAudio.engine.engineStats().voices};
   });
   return {jsMiB:number(heap.usedSize/1048576),arrayMiB:number((heap.backingStorageSize||0)/1048576),
     nodes:metrics.Nodes,listeners:metrics.JSEventListeners,...resources};
 };
 try{
  await page.setViewport({width:640,height:400,deviceScaleFactor:1});
  await page.setOfflineMode(true);
  await page.evaluateOnNewDocument(()=>localStorage.setItem('toybox.autosave',JSON.stringify({
    name:'Blank',version:1,settings:{sky:'day'},parts:[] })));
  await page.goto(pathToFileURL(file).href+'?notitle',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.app?.editor&&!!window.__tbAudio,{polling:180});
  await page.evaluate(()=>{app.renderer.setAnimationLoop(null);app.setQuality({scale:.75,shadows:'off'})});
  await page.keyboard.press('Escape');
  const start=await page.evaluate(async source=>{
    await app.loadPlay();await app.editor.registry.ensureFor(source);
    app.enterPlay({level:source});
    app.clock.getDelta=()=>1/60;
    const {beat,music}=app.world.ctx;
    return {track:music.level,bpm:beat.bpm,sig:beat.sig,parts:source.parts.length,
      resolution:[app.renderer.domElement.width,app.renderer.domElement.height]};
  },level);
  console.log(variant,'level',JSON.stringify(start));
  if(clock)assert.deepEqual([start.bpm,start.sig],[clock.bpm,clock.sig]);
  await page.waitForFunction(()=>__tbAudio.S.ctx?.state==='running'&&__tbAudio.engine.engineStats().played>2,{polling:100});
  const frames=async n=>page.evaluate(async n=>{
    const cpu=[],wall=[],voices=[],calls=[],triangles=[],pulses=[];
    const {engine,S}=__tbAudio;
    const meter=S.ctx.createAnalyser();meter.fftSize=1024;
    const data=new Float32Array(meter.fftSize);
    S.master.connect(meter);
    const next=()=>new Promise(r=>requestAnimationFrame(()=>r(performance.now())));
    const before=engine.engineStats();
    let previous=await next(),sample=0;
    for(let i=0;i<n;i++){
      const start=performance.now();app.frame();cpu.push(performance.now()-start);
      calls.push(app.renderer.info.render.calls);triangles.push(app.renderer.info.render.triangles);
      const end=await next();wall.push(end-previous);previous=end;
      const st=engine.engineStats();voices.push(st.voices);pulses.push(st.decks);
      meter.getFloatTimeDomainData(data);
      for(const v of data)sample=Math.max(sample,Math.abs(v));
    }
    S.master.disconnect(meter);
    const after=engine.engineStats(),delta={};
    for(const k of ['played','dropped','skipped','errors'])delta[k]=after[k]-before[k];
    return {cpu,wall,calls,triangles,voices,pulses,delta,sample,lost:app.renderer.getContext().isContextLost(),
      pause:app.pause.visible,time:app.world.ctx.time,engine:after};
  },n);
  const warm=await frames(8);
  console.log(variant,'warm',JSON.stringify({cpu:summary(warm.cpu),frame:summary(warm.wall),stats:warm.engine}));
  if(variant==='prerender')await page.waitForFunction(
    ()=>__tbAudio.engine.engineStats().prerender?.hits>0,{polling:150,timeout:45000});
  const runs=[];
  for(let pass=0;pass<3;pass++){
    const run=await frames(12);
    console.log(variant,'group',pass+1,JSON.stringify({frame:summary(run.wall),misses:run.delta,voices:summary(run.voices),peak:number(run.sample)}));
    assert.ok(!run.lost&&!run.pause&&run.time>warm.time);
    assert.equal(run.delta.errors,0);
    runs.push(run);
  }
  const batch=field=>runs.flatMap(row=>row[field]);
  if(variant==='prerender')console.log('Rendered layer state',JSON.stringify(runs.at(-1).engine.prerender));
  const missed={};
  for(const key in runs[0].delta)missed[key]=runs.reduce((total,row)=>total+row.delta[key],0);
  const report={variant,frames:batch('cpu').length,frameMs:summary(batch('wall')),submitMs:summary(batch('cpu')),
    calls:summary(batch('calls')),triangles:summary(batch('triangles')),voices:summary(batch('voices')),
    maxDecks:Math.max(...batch('pulses')),devicePeak:number(Math.max(...runs.map(r=>r.sample))),steps:missed};
  assert.ok(report.devicePeak>.001&&report.voices.max>0);
  const before=await measure(),restarts=[];
  console.log(variant,'before',JSON.stringify(before));
  for(let i=1;i<=10;i++){
    const record=await page.evaluate(async()=>{
      app.restartPlay();
      const {engine}=__tbAudio;
      const instant=engine.engineStats();
      for(let j=0;j<2;j++){await new Promise(r=>requestAnimationFrame(r));app.frame()}
      return {instant:instant.decks,after:engine.engineStats().decks,time:app.world.ctx.time};
    });
    restarts.push(record);
    assert.ok(record.instant<=2&&record.after<=2&&record.time>0);
    if(i===5)console.log(variant,'mid',JSON.stringify(await measure()));
  }
  await page.waitForFunction(()=>__tbAudio.engine.engineStats().decks===1,{polling:120});
  await page.evaluate(()=>new Promise(r=>setTimeout(r,1500)));
  const after=await measure();
  await page.evaluate(()=>app.exitPlay());
  await page.waitForFunction(()=>!__tbAudio.engine.engineStats().decks&&!__tbAudio.engine.engineState.timer,{polling:100});
  const closed=await measure();
  const retention={before,after,jsMiB:number(after.jsMiB-before.jsMiB),arrayMiB:number(after.arrayMiB-before.arrayMiB),
    restartDecks:restarts.map(r=>r.instant),closed};
  assert.equal(after.decks,1);assert.equal(closed.voices,0);
  assert.deepEqual(errors,[]);
  console.log(variant,'result',JSON.stringify({...report,retention}));
  return start;
 }finally{await page.close()}
}
try{
 console.log('Arcade profile',await browser.version(),createHash('sha256').update(readFileSync(file)).digest('hex'));
 console.log('640 × 400 viewport, 0.75 scale, DPR 1, shadows off, 60 Hz simulation, SwiftShader. 8 warmup then 3 × 12 measured frames per variant.');
 const baseline=await sample('stock');
 await sample('authored',baseline);
 if(process.argv.includes('--prerender'))await sample('prerender',baseline);
 console.log('PASS game and audio remained active, restart series and teardown completed');
}finally{await browser.close()}
