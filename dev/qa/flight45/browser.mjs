// Real offline import and held key. The second scenario uses the built-in
// equipment grant and pointer-lock test switch before a mouse-button press.
// Game time is stepped explicitly for reproducibility on software WebGL.
import {puppeteer} from '../lib.mjs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../../docs/qa/release/build45/flight/',import.meta.url));
const url=pathToFileURL(resolve(process.argv[2]||'../Toybox-Builder.html')).href+'?notitle';
const out=resolve(process.argv[3]||root,'captures');
await mkdir(out,{recursive:true});
const P=await puppeteer();
const browser=await P.launch({headless:'shell',args:['--no-sandbox','--use-angle=swiftshader',
 '--enable-unsafe-swiftshader','--renderer-process-limit=1'],protocolTimeout:720000});
async function verify(){
 const page=await browser.newPage(),errors=[],network=[],warnings=[];
 page.on('pageerror',e=>{errors.push(e.message.slice(0,300));console.log('page error',errors.at(-1))});
 page.on('console',m=>{
  if(m.type()==='error'){errors.push(m.text().slice(0,300));console.log('console error',errors.at(-1))}
  if(m.type()==='warn'&&/GL_INVALID|WebGLProgram|GLSL/i.test(m.text()))warnings.push(m.text().slice(0,300));
 });
 page.on('request',r=>{if(/^https?:/i.test(r.url()))network.push(r.url().slice(0,140))});
 const snap=name=>page.screenshot({path:resolve(out,name+'.jpg'),type:'jpeg',quality:89});
 page.setDefaultTimeout(720000);
 await page.bringToFront();
 await page.setOfflineMode(true);
 await page.setViewport({width:960,height:600});
 async function start(stage){
  await page.goto(url+'&'+stage);
  await page.waitForFunction(()=>!!window.app?.editor?.ui,{polling:160});
  await page.keyboard.press('Escape');
  await page.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay()});
  console.log(stage+' ready');
 }
 async function center(selector){
  // There is no regular animation loop during a stepped replay. Use
  // timed hit tests rather than waiting for consecutive rendered frames.
  const result=await page.evaluate(async selector=>{
   const start=performance.now();
   let last={};
   for(let j=0;j<240;j++){
    const el=document.querySelector(selector);
    if(el){
     el.scrollIntoView({block:'nearest',behavior:'instant'});
     const r=el.getBoundingClientRect();
     const x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
     last={x,y,w:r.width,h:r.height,hit:hit?.tagName,id:hit?.id};
     if(r.width&&r.height&&el.contains(hit)&&!el.disabled)
      return {...last,ok:true,elapsed:performance.now()-start};
    }
    await new Promise(done=>setTimeout(done,150));
   }
   return {...last,mode:app.mode,dialogs:document.querySelectorAll('[role=dialog]').length,
    front:document.querySelector('[role=dialog]')?.textContent.slice(0,110),elapsed:performance.now()-start};
  },selector);
  console.log('Button',selector,JSON.stringify(result));
  if(!result.ok){await snap('unavailable');throw Error('Unavailable '+selector)}
  return result;
 }
 async function importAndPlay(name,picker=false){
  const started=Date.now();
  const choose='.tbs-import [data-act="open-file"]', paste='.tbs-import .tbs-paste';
  const state=await page.evaluate(selector=>{
   const d=app.editor.ui.openShare('import');
   return {mode:app.mode,open:d?.open,button:!!document.querySelector(selector),visible:document.visibilityState};
  },choose);
  console.log('Dialog',JSON.stringify(state));
  await center(choose);
  console.log(JSON.stringify({name,readyToClickMs:Date.now()-started}));
  const path=resolve(root,name);
  let opened=false,native=false;
  if(picker){
   await page.bringToFront();
   await page.evaluate(selector=>{
    window.clickAudit=[];
    for(const ev of ['click','pointerdown']){
     document.addEventListener(ev,e=>{
      const el=e.target;
      if(el.closest(selector)||el.matches('input[type=file]'))
       window.clickAudit.push({tag:el.tagName,type:e.type,trusted:e.isTrusted,active:navigator.userActivation.isActive});
     },true);
    }
   },choose);
   // Read the hit-tested centre immediately before the trusted click.
   // A software renderer can spend over 30 s in locator stability checks.
   const {x,y}=await center(choose);
   const pickerReady=page.waitForFileChooser({timeout:240000}).catch(err=>{console.log('Picker',err.message);return null});
   await page.mouse.click(x,y);
   const file=await pickerReady;
   console.log('Chooser',JSON.stringify(await page.evaluate(()=>({events:window.clickAudit,inputs:document.querySelectorAll('input[type=file]').length}))));
   if(file){await file.accept([path]);opened=native=true;console.log('File accepted by browser chooser')}
   else{
    await snap('chooser');
    // Reuse only the input the real button opened, if one exists.
    const input=await page.$('body > input[type=file][accept*=".toybox"]');
    if(input){await input.uploadFile(path);opened=true;console.log('Uploaded to picker input')}
   }
  }
  if(!opened){
   await page.$eval(paste,(el,{text,name})=>{
    const transfer=new DataTransfer();
    transfer.items.add(new File([text],name,{type:'application/json'}));
    el.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));
   },{text:await readFile(path,'utf8'),name});
   console.log('Dispatched file drop to import box');
  }
  const play='.tbs-import [data-act="play"]';
  const go=await center(play);
  await page.mouse.click(go.x,go.y);
  await page.waitForFunction(()=>!!window.app?.world?.player,{polling:160});
  return native;
 }
 await start('swim');
 const nativeChooser=await importAndPlay('corkscrew-reef.level.toybox',true);
 const loaded=await page.evaluate(()=>{
  const w=app.world;
  for(let i=0;i<24;i++){w.update(1/60);app.hud.update(1/60);app.particles.update(1/60)}
  app.renderer.domElement.focus();
  return {name:w.level.name,parts:w.level.parts.length,state:w.player.state};
 });
 console.log(JSON.stringify(loaded));assert.equal(loaded.name,'Corkscrew Reef');
 assert.equal(loaded.state,'swim');
 const interactions=process.argv.includes('--interactions-only');
 if(!interactions){
 await page.keyboard.down('w');
 let old=0,total=0,wet=0,air=0,dropped=0,offset=0,seen=new Set(),last;
 for(const frame of [1,80,130,177,226,265,314,332,360]){
  last=await page.evaluate(({old,frame})=>{
   const w=app.world,p=w.player,seen=new Set();
   let air=0,dropped=0,wet=0,steps=0,offset=0;
   for(let j=old;j<frame&&!w.game.finished;j++){
    w.update(1/60);app.hud.update(1/60);app.particles.update(1/60);steps++;
    if(!w.game.finished&&w.input.move.z<.99)dropped++;
    if(p.state!=='swim'||p.dead)air++;
    if(p.body.water?.body){wet++;seen.add(p.body.water.body.id)}
    offset=Math.max(offset,p.model.root.position.distanceTo(p.pos));
   }
   app.env.update(1/60,p.pos);app.renderer.render(app.scene,app.camera);
   const pass=app.scene.getObjectByName('underwaterPass');
   return {frame,steps,wet,seen:[...seen],air,dropped,offset,coins:w.game.coins,goal:w.game.finished,
    position:p.pos.toArray().map(n=>+n.toFixed(3)),field:p.gravityFrame?.field?.id||'down',
    submerged:pass?.visible,tint:+w.ctx.water.tint.toFixed(4),yaw:+w.camera.yaw.toFixed(4)};
  },{old,frame});
  console.log(JSON.stringify(last));old=frame;
  total+=last.steps;wet+=last.wet;air+=last.air;dropped+=last.dropped;offset=Math.max(offset,last.offset);
  for(const id of last.seen)seen.add(id);
  if([1,130,177,226,265,314,360].includes(frame))await snap('reef-'+frame);
  if(last.goal)break;
 }
 await page.keyboard.up('w');
 const swim=last.goal&&last.coins===13&&seen.size===4&&wet===total&&!air&&!dropped&&offset<.001;
 console.log(JSON.stringify({swim,total,wet,air,dropped,offset,pools:[...seen]}));
 // Use the import dialog's file drop for the two-person lock.
 await start('echo');
 await importAndPlay('the-echo-lock.level.toybox');
 const echoStep=async(n,stop=false)=>page.evaluate(({n,stop})=>{
  const w=app.world;app.renderer.domElement.focus();
  for(let i=0;i<n&&!w.game.finished;i++){
   if(stop&&w.player.pos.z>=-1.85)break;
   w.update(1/60);app.hud.update(1/60);app.particles.update(1/60);
  }
  app.env.update(1/60,w.player.pos);app.renderer.render(app.scene,app.camera);
  const signal=id=>!!w.signals.get(id);
  return {name:w.level.name,suit:w.player.suit?.id,z:w.player.pos.z,echo:w.player.suitPropsOf('tt_echo').length,
   plateA:signal('A'),plateB:signal('B'),open:signal('Open'),goal:w.game.finished,coins:w.game.coins};
 },{n,stop});
 const begin=await echoStep(120);await snap('lock-start');
 await page.keyboard.down('w');await echoStep(120,true);await page.keyboard.up('w');
 const second=await echoStep(15);
 await page.keyboard.down('e');const latch=await echoStep(40);await page.keyboard.up('e');
 await echoStep(40);await snap('lock-open');
 await page.keyboard.down('w');const finish=await echoStep(240);await page.keyboard.up('w');
 await snap('lock-goal');
 console.log(JSON.stringify({begin,second,latch,finish}));
 const puzzle=begin.plateA&&!begin.plateB&&!second.plateA&&second.plateB&&latch.echo===1&&latch.open&&finish.coins===9&&finish.goal;
 assert.ok(swim);assert.ok(puzzle);
 }
 // Load a fresh translated wall room. The target face is normal to -Z.
 await start('paint');
 const paintReady=await page.evaluate(async()=>{
  const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,props,yaw:0,rot:0});
  const level={version:1,name:'Wall paint',settings:{sky:'day',killY:-100},parts:[
   part('p','start',[11.92,5,0]),
   part('field','gravity_field',[12,-8,0],[5,3,5],{direction:'right'}),
   part('wall','block',[12.5,-5,0],[.5,20,10]),
   part('target','block',[9,.5,4],[3,9,.5]),
   part('marker','gear_champ_paintball_marker',[18,0,-4])
  ]};
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
  const w=app.world;
  for(let j=0;j<45;j++){w.update(1/60);app.hud.update(1/60)}
  const granted=w.ctx.equipment.give('champ_paintball_marker');
  for(let j=0;j<8;j++)w.update(1/60);
  window.countShots=0;
  w.events.on('entitySpawned',e=>{if(e.isProjectile)window.countShots++});
  app.renderer.domElement.focus();
  window.mouseTarget=null;window.pointerEvents=[];
  for(const type of ['mousedown','mouseup','mousemove','blur','pointerlockchange'])window.addEventListener(type,e=>{
   window.pointerEvents.push({type,trusted:e.isTrusted,buttons:e.buttons,dx:e.movementX,dy:e.movementY});
  },true);
  window.addEventListener('mousedown',e=>window.mouseTarget=e.target.tagName,{capture:true});
  return {grounded:w.player.grounded,field:w.player.gravityFrame?.field?.id,
   granted,gear:w.ctx.equipment.active,scheme:w.input.bindings.scheme,enabled:w.input.enabled,paused:w.paused,mode:app.mode};
 });
 console.log(JSON.stringify({paintReady}));
 await page.mouse.move(480,300);
 const target=await page.evaluate(()=>{
  app.world.input.testPointerLock=true;
  return document.elementFromPoint(480,300)?.tagName;
 });
 await page.mouse.down({button:'left'});
 const press=await page.evaluate(()=>{
  const w=app.world;
  const trace=[];
  for(let i=0;i<3;i++){
   w.update(1/60);
   trace.push({input:w.input._keys.has('Mouse0'),attack:w.input.attack.held,
    context:w.input.context,enabled:w.input.enabled,shots:window.countShots});
  }
  return {mouseTarget:window.mouseTarget,attack:w.input.attack.held,shots:window.countShots,trace,events:window.pointerEvents};
 });
 await page.mouse.up({button:'left'});
 console.log(JSON.stringify({target,press}));
 if(!press.shots){
  console.log('Keyboard fallback /');
  await page.keyboard.down('Slash');
  await page.evaluate(()=>{for(let i=0;i<3;i++)app.world.update(1/60)});
  await page.keyboard.up('Slash');
 }
 if(!await page.evaluate(()=>window.countShots)){
  console.log('Input simulation fallback');
  await page.evaluate(()=>{
   const w=app.world;w.input.simulateMouse(0,true);
   for(let i=0;i<3;i++)w.update(1/60);
   w.input.simulateMouse(0,false);
  });
 }
 const paint=await page.evaluate(()=>{
  const w=app.world;
  for(let i=0;i<28;i++){w.update(1/60);app.hud.update(1/60);app.particles.update(1/60)}
  app.env.update(1/60,w.player.pos);app.renderer.render(app.scene,app.camera);
  const s=w.ctx.elements.surfaces().find(s=>s.kind==='paint');
  return {shots:window.countShots,paint:!!s,normal:s?.axis.toArray(),at:s?.pos.toArray(),
   gap:s?.mesh.position.distanceTo(s.pos),present:!!s&&w.ctx.elements.surfaceAt(s.pos)===s};
 });
 console.log(JSON.stringify(paint));await snap('paint');
 console.log(JSON.stringify({errors,warnings,network}));
 assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);assert.deepEqual(network,[]);
 assert.ok(paintReady.grounded&&paintReady.field==='field');
 assert.ok(paint.shots===1&&paint.paint&&paint.present&&paint.normal[2]<-.999&&
  Math.abs(paint.at[2]-3.5)<.001&&paint.gap<.08);
 // The fallbacks above collect diagnostics without masking a broken
 // browser gesture or a native mouse press that missed the play canvas.
 assert.ok(nativeChooser,'browser chooser required');
 assert.ok(press.mouseTarget==='CANVAS'&&press.attack&&press.shots===1,'native left-click required');
}
try{await verify()}finally{await browser.close()}
