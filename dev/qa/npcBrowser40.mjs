// Capture two real offline builds at identical simulated times. A review
// camera follows the same selected wander in the untouched W1 hub.
// --movie saves lossless individual 30 Hz rendered frames for a side by side.
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt,flag} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
import {grubbWalk} from './npcWalk40Route.mjs';
import assert from 'node:assert/strict';
const out=opt('out','../pass40/walk'),before=opt('before',''),file=opt('file','../Toybox-Builder.html'),movie=flag('movie');
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:1200000,args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const checks=[];
try{
 for(const [name,html] of [['before',before],['after',file]]){
  if(!html)continue;
  const page=await b.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))});
  await page.setViewport({width:800,height:540});await page.setOfflineMode(true);
  await page.goto(pathToFileURL(html).href+'?notitle');
  await page.waitForFunction(()=>!!window.app?.editor,{timeout:220000});await page.keyboard.press('Escape');
  await page.addScriptTag({content:grubbWalk.toString()});
  const dir=out+'/'+name;mkdirSync(dir,{recursive:true});
  await page.evaluate(async(level,movie)=>{
    app.renderer.setAnimationLoop(null);await app.loadPlay();await app.editor.registry.ensureFor(level);app.enterPlay({level});
    const c=app.camera.clone(),r=app.renderer;
    r.setPixelRatio(1);r.setSize(512,384,false);c.aspect=4/3;c.fov=41;c.updateProjectionMatrix();
    const walk=grubbWalk(app.world,60,60);
    // Flush and write one frame at a time so swiftshader can reclaim command buffers.
    window.walkFrame=()=>{
      while(true){
        const {done,value}=walk.next();
        if(done)return {trace:value};
        const {i,n}=value;
        if(i%2||(!movie&&![0,8,16,18,20,22,24,32,64,112].includes(i)))continue;
        c.position.copy(n.pos);c.position.x+=1.4;c.position.z-=2.65;c.position.y+=1.36;
        c.lookAt(n.pos.x,n.pos.y+.86,n.pos.z);r.render(app.scene,c);
        return {i:i/2,bytes:r.domElement.toDataURL('image/png').split(',')[1]};
      }
    };
  },world.levels['w1-hub'],movie);
  let report,images=0;
  for(;;){
   const {i,bytes,trace}=await page.evaluate(()=>walkFrame());
   if(trace){report={...trace,images};break}
   assert(bytes.length>1000);writeFileSync(dir+'/'+String(i).padStart(3,'0')+'.png',Buffer.from(bytes,'base64'));
   if(++images%20===0)console.log(name,images,'frames written');
  }
  console.log(name,report.images,'frames',JSON.stringify(report.metrics),'errors',errors);
  assert.deepEqual(errors,[]);assert.equal(report.images,movie?89:10);
  writeFileSync(dir+'/trace.json',JSON.stringify(report)+'\n');
  checks.push(report);await page.close();
 }
 const now=checks.at(-1).metrics;
 assert(now.peakAngles.every(x=>x<.12));assert.equal(now.swings,5);
 if(before){
   assert.deepEqual(checks[0].track,checks[1].track);
   assert(checks[0].metrics.peakAngles[0]>.55&&checks[0].metrics.swings>12);
 }
 console.log('PASS offline Clover Common',checks.length,'builds');
}finally{await b.close()}
