// Offline workshop and level tests. Run from the project root.
// A fresh, temporary Chromium profile keeps existing user saves out of the test.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {puppeteer} from './lib.mjs';
import {readShare} from '../../src/core/share/index.js';

const root=path.resolve(process.argv[2]||'../polygon41'),files=path.join(root,'files');
mkdirSync(files,{recursive:true});
const P=await puppeteer(),browser=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[],net=[];
function observed(page){
 page.setDefaultTimeout(90000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,200));console.error(errors.at(-1))}});
 page.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});
 return page;
}
const page=observed(await browser.newPage());
const log=(label,value)=>console.log(label,JSON.stringify(value));
const label=n=>'.tbPolygon [aria-label="'+n+'"]';
const value=n=>page.$eval(label(n),el=>el.value);
const select=(n,s)=>page.select(label(n),s);
const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
async function click(text){
 const selector=await page.evaluate((text)=>{
  const buttons=[...document.querySelectorAll('.tbPolygon button')];
  const b=buttons.find(e=>e.offsetWidth&&(e.textContent.trim()===text||e.ariaLabel===text));
  if(!b)throw Error('No button '+text+' among '+buttons.filter(e=>e.offsetWidth&&e.closest('dialog')).map(e=>e.textContent));
  if(b.disabled)throw Error('Disabled '+text);
  b.dataset.click41='yes';return '[data-click41="yes"]';
 },text);
 await page.click(selector);await page.evaluate(()=>{for(const e of document.querySelectorAll('[data-click41]'))delete e.dataset.click41});
}
async function type(name,v){
 await page.click(label(name),{clickCount:3});
 await page.keyboard.down('Control');await page.keyboard.press('a');await page.keyboard.up('Control');
 await page.keyboard.type(String(v));await page.keyboard.press('Tab');
}
async function shot(file,width,height){
 if(width)await page.setViewport({width,height});
 await frame();
 await page.screenshot({path:path.join(root,file+'.png')});
}
const closed=()=>page.waitForSelector('.tbPolygon',{hidden:true});
async function close(b='Apply changes'){await click(b);await closed()}
async function open(id){
 await page.evaluate(id=>{const e=app.editor;e.setTool('select');e.setSelection([id]);e.ui.renderPanel()},id);
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(e=>e.offsetWidth&&e.textContent==='Polygon Studio…'));
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.offsetWidth&&e.textContent==='Polygon Studio…').click());
 await page.waitForSelector(label('Drawing grid'));await frame();
}
const data=()=>page.evaluate(()=>app.editor.store.toJSON());
const shelf=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('toybox.polygon.v1')||'[]'));
async function layout(name){
 const r=await page.evaluate(()=>{
  const d=document.querySelector('.tbPolygon'),rect=e=>e.getBoundingClientRect();
  return {width:innerWidth,height:innerHeight,w:d.clientWidth,h:d.clientHeight,overflow:[d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight],
   unlabeled:[...d.querySelectorAll('select,input:not([type=file])')].filter(e=>!e.ariaLabel).length,
   clipped:[...d.querySelectorAll('select,button,h3')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.ariaLabel||e.textContent),
   tab:[...d.querySelectorAll('.ps-canvas canvas:not([aria-hidden])')].map(e=>e.tabIndex),
   stage:[...d.querySelectorAll('.ps-canvas canvas:not([aria-hidden])')].map(e=>[e.clientWidth,e.clientHeight,Math.round(rect(e).bottom)])};
 });
 log(name,r);assert.equal(r.unlabeled,0);assert.equal(r.overflow[0],0);assert.deepEqual(r.clipped,[]);assert.deepEqual(r.tab,[0,0]);
}
async function boot(){
 await page.waitForFunction(()=>!!window.app?.editor,{polling:100,timeout:180000});
 await page.evaluate(()=>app.renderer.setAnimationLoop(null));
 await page.keyboard.press('Escape');
}
try{
 console.log('Browser',await browser.version(),'offline with an isolated profile');
 await page.setOfflineMode(true);
 await page.setViewport({width:1190,height:800});
 const cdp=await page.createCDPSession();
 await cdp.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:files});
 const seed=await page.evaluateOnNewDocument(()=>{
  if(localStorage.getItem('toybox.autosave'))return;
  const part=(id,type,pos,scale=[1,1,1])=>({id,type,pos,props:{},rot:0,yaw:0,scale});
  localStorage.setItem('toybox.autosave',JSON.stringify({name:'Studio run',version:1,settings:{sky:'day',killY:-32},
   parts:[part('p1','start',[0,3,0]),part('p2','block',[0,-1,0],[20,1,20])]}));
 });
 await page.goto(pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle');
 await boot();await page.removeScriptToEvaluateOnNewDocument(seed.identifier);
 const id=await page.evaluate(()=>{
  const e=app.editor;e.pickType('polygon_decor');const p=e.placePart();
  p.pos=[-3,0,0];return e.addParts([p],'New drawing')[0].id;
 });
 await open(id);
 const background=await page.evaluate(id=>{
  const e=app.editor,r=app.renderer;
  e.scene3d.finishAnims();e.cam.snap();e.cam.flyT=0;
  app.frame();app.frame();
  const draws=n=>{const before=r.info.render.frame;while(n--)app.frame();return r.info.render.frame-before};
  const held=draws(3);
  app._studioFrame.until=0;
  const cooling=draws(3);
  const renewed=draws(10);
  e.cam.goalTarget.x+=.7;e.cam.snap();const moved=draws(1);
  e.setPreview(true);const animated=draws(2);e.setPreview(false);
  app.resize();const resized=draws(1);
  e.scene3d.popIn(id);const bounce=draws(1);e.scene3d.finishAnims();
  app.frame();e.scene3d.flash([id]);const flash=draws(1);e.scene3d.stepFlashes(1);
  return {held,cooling,renewed,moved,animated,resized,bounce,flash};
 },id);
 log('Editor draws during workshop',background);
 assert.equal(background.held,0);assert.equal(background.cooling,0);assert.equal(background.renewed,1);assert.ok(background.animated>=2);
 for(const key of ['renewed','resized','moved','bounce','flash'])assert.ok(background[key]>=1,key);
 await shot('draw');await layout('desktop');
 await shot('small',800,600);await layout('small');
 for(const [width,height] of [[760,540],[650,840],[390,844]]){
  await shot('compact-'+width,width,height);await layout('compact-'+width);
 }
 await click('Designs');await shot('gallery',960,720);await layout('gallery');
 await click('Load Moon moth');await shot('moth',1200,768);
 await click('Pivot');await shot('pivot');await layout('pivot');
 await click('Collision');await select('Collision','box');await click('Fit to drawing');
 await shot('fit');await layout('collision');
 await close('Cancel');
 assert.deepEqual(await shelf(),[]);
 assert.ok(await page.evaluate(()=>{const n=app.renderer.info.render.frame;app.frame();return !app.editor.studioBackdrop&&app.renderer.info.render.frame>n}));
 console.log('PASS editor presents immediately after close');
 const placed=async id=>(await data()).parts.find(p=>p.id===id);
 const key=k=>page.keyboard.press(k);
 const undo=async()=>{await page.keyboard.down('Control');await key('z');await page.keyboard.up('Control')};
 const redo=async()=>{await page.keyboard.down('Control');await key('y');await page.keyboard.up('Control')};
 const grid=label('Drawing grid'),model=label('3D preview');
 const pos=async (selector,x,y)=>{
  const r=await (await page.$(selector)).boundingBox();return [r.x+r.width*x,r.y+r.height*y];
 };
 const drag=async (a,b,steps=8)=>{
  await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps});await page.mouse.up();await frame();
 };
 const choose=async (file,content)=>{
  if(content!==undefined)writeFileSync(file,content);
  const [picker]=await Promise.all([page.waitForFileChooser(),click('Import design')]);await picker.accept([file]);
 };
 async function download(action){
  const changed=f=>statSync(path.join(files,f),{throwIfNoEntry:false})?.mtimeMs;
  const before=new Map(readdirSync(files).map(f=>[f,changed(f)]));await action();
  for(let i=0;i<100;i++){
   const file=readdirSync(files).find(f=>!f.endsWith('.crdownload')&&!f.startsWith('.')&&changed(f)!==before.get(f));
   if(file)return path.join(files,file);
   await new Promise(r=>setTimeout(r,100));
  }
  throw Error('No download');
 }
 await open(id);await click('New drawing');await frame();
 await type('Design name','Dawn steps');
 await page.focus(grid);await frame();
 const rect=await (await page.$(grid)).boundingBox();
 const pxPerMetre=(Math.min(rect.width,rect.height)-48)*.94/5;
 const pt=(x,y)=>[rect.x+rect.width/2+x*pxPerMetre,rect.y+rect.height/2+(2-y)*pxPerMetre];
 for(const [x,y] of [[-1,0],[1,0],[1,2],[-1,2]])await page.mouse.click(...pt(x,y));
 await click('Finish outline');
 assert.equal(await value('Point X'),'-1');assert.equal(await value('Point Y'),'2');
 await drag(pt(0,2),pt(0,2.5));
 assert.equal(await value('Point Y'),'2.5');
 await page.mouse.click(...pt(0,2.5),{button:'right'});await frame();
 assert.equal(await page.$$eval(label('Selected point')+' option',els=>els.length),4);
 await undo();assert.equal(await page.$$eval(label('Selected point')+' option',els=>els.length),5);
 await redo();assert.equal(await page.$$eval(label('Selected point')+' option',els=>els.length),4);
 await page.focus(grid);await key('ArrowRight');assert.equal(await value('Point X'),'-0.875');
 await undo();assert.equal(await value('Point X'),'-1');
 await type('Depth','1.5');await type('Front / back','0.5');
 await select('Material finish','enamel');await click('Paint #347cc4');
 await click('Duplicate');await click('Mirror');await click('Delete layer');
 await click('Pivot');await click('Centre');assert.equal(await value('Pivot Y'),'1');
 await type('Pivot X','-0.5');await click('Collision');await select('Collision','cylinder');
 await page.click(label('Stretch with X and Z'));await click('Fit to drawing');
 await drag(await pos(model,.72,.4),await pos(model,.47,.25));
 await page.focus(model);await key('ArrowLeft');await key('ArrowDown');await key('+');await frame();
 await shot('custom');
 await close();
 const first=(await placed(id)).props.$art;
 assert.ok(first.id);assert.deepEqual(await shelf(),[first]);
 await page.evaluate(()=>app.editor.history.undo());assert.equal((await placed(id)).props.$art,undefined);
 await page.evaluate(()=>app.editor.history.redo());assert.deepEqual((await placed(id)).props.$art,first);
 const snapshot=()=>page.evaluate(()=>{
  const l=JSON.parse(localStorage.getItem('toybox.autosave'));
  return {source:location.protocol,count:l?.parts?.length,stored:l?.name,keys:localStorage.length,current:window.app?.editor?.store?.level?.name};
 });
 await page.evaluate(()=>app.editor.autosave.flush());log('After first Apply',await snapshot());
 await page.reload();await boot();log('First reload',await snapshot());
 assert.deepEqual((await placed(id)).props.$art,first);assert.deepEqual(await shelf(),[first]);
 await open(id);
 await click('Designs');
 const drawingFile=await download(()=>click('Export design'));
 const exp=JSON.parse(readFileSync(drawingFile,'utf8'));
 assert.equal(exp.format,'toybox-decor-1');assert.deepEqual(exp.art.pivot,[-.5,1,.5]);
 assert.equal(exp.art.hit.kind,'cylinder');assert.equal(exp.art.hit.stretch,true);
 assert.equal(exp.art.layers.length,1);assert.deepEqual(exp.art.layers[0].pts,[[-1,0],[1,0],[1,2],[-1,2]]);
 assert.equal(exp.art.layers[0].finish,'enamel');assert.equal(exp.art.layers[0].color,'#347cc4');
 assert.deepEqual(exp.art,first);await close('Cancel');
 log('PASS drawn with pointer, point edits, keyboard undo/redo, material, pivot, collision, file and reload',first);

 // A new layer can be authored without a pointer and has one-step draft history.
 await open(id);await click('New drawing');await select('Snap spacing','.5');await frame();await page.focus(grid);
 for(const k of ['Enter','ArrowRight','ArrowRight','Enter','ArrowUp','ArrowUp','Enter','ArrowLeft','ArrowLeft','Enter'])await key(k);
 await page.keyboard.down('Shift');await key('Enter');await page.keyboard.up('Shift');await frame();
 assert.equal(await page.$$eval(label('Selected point')+' option',els=>els.length),4);
 assert.equal(await page.$eval('.tbPolygon footer small',e=>e.classList.contains('ps-error')),false);
 await close('Cancel');assert.deepEqual((await placed(id)).props.$art,first);
 console.log('PASS keyboard-only blank drawing, finish, cancel');

 // Give a second room a linked copy with the SAME placement ID. This
 // exercises real active and inactive document storage rather than a flat mock.
 const id2=await page.evaluate(id=>{
  const e=app.editor;e.setTool('select');e.setSelection([id]);e.duplicate();
  const twin=e.store.parts.find(p=>p.type==='polygon_decor'&&p.id!==id);
  const p=structuredClone(e.store.get(id));p.props.$group='Balcony';
  e.store.setExt({atlas:{current:'main',entry:'main',rooms:[{id:'main',label:'Main area'},{id:'gallery',label:'Gallery',level:{parts:[p],settings:{},ext:{}}}]}});
  return twin.id;
 },id);
 const linked=async()=>{
  const level=await data();
  return [...level.parts.filter(p=>p.type==='polygon_decor'),...level.ext.atlas.rooms[1].level.parts].map(p=>p.props.$art);
 };
 await open(id2);assert.equal(await value('Save mode'),'copy');await select('Save mode','linked');
 assert.ok((await page.$eval(label('Save mode'),s=>s.selectedOptions[0].textContent)).includes('3'));
 await click('Designs');await click('Examples');await click('Load Mint crystal');await click('Undo');
 assert.equal(await value('Save mode'),'linked');assert.equal(await value('Design name'),'Dawn steps');
 await click('Layers');await type('Design name','Joint design');await click('Star');await close();
 const shared=(await placed(id2)).props.$art;
 assert.equal(shared.id,first.id);assert.equal(shared.layers.length,2);
 assert.deepEqual(await linked(),[shared,shared,shared]);
 await page.evaluate(()=>app.editor.history.undo());assert.deepEqual(await linked(),[first,first,first]);
 await open(id);await click('Designs');
 const shelfText=()=>page.$eval('.tbPolygon .ps-list',e=>e.textContent);
 assert.match(await shelfText(),/Level copy differs/);
 assert.equal(await page.$(label('Link Joint design')),null);
 await click('Remove Joint design on shelf');assert.match(await shelfText(),/Removed on Apply/);
 await click('Undo');assert.match(await shelfText(),/Level copy differs/);
 await click('Remove Joint design on shelf');await close('Cancel');assert.deepEqual(await shelf(),[shared]);
 console.log('PASS stale shelf cannot link, staged removal, Undo and Cancel');
 await page.evaluate(()=>app.editor.history.redo());assert.deepEqual(await linked(),[shared,shared,shared]);
 await open(id2);await type('Design name','Detached');await close();
 const copy=(await placed(id2)).props.$art;
 assert.notEqual(copy.id,first.id);assert.deepEqual(await linked(),[shared,copy,shared]);
 assert.equal((await data()).ext.atlas.rooms[1].level.parts[0].props.$group,'Balcony');
 const id3=await page.evaluate(()=>{
  const e=app.editor;e.pickType('polygon_decor');const p=e.placePart();p.pos=[3,0,0];return e.addParts([p],'Blank design')[0].id;
 });
 await open(id3);await click('Designs');await shot('shelf',960,720);await layout('shelf');
 await click('Link Joint design');assert.equal(await value('Save mode'),'linked');await close();
 assert.deepEqual((await placed(id3)).props.$art,shared);
 await open(id3);await click('Designs');await click('Copy Detached');assert.equal(await value('Save mode'),'copy');await close();
 const detached=(await placed(id3)).props.$art;
 assert.notEqual(detached.id,copy.id);assert.deepEqual(detached,{...copy,id:detached.id});
 console.log('PASS 3 copies in 2 rooms, restored scope, update together, undo/redo, detach, shelf link and copy');

 // File validation happens before draft replacement, including malformed
 // scalar properties. A good drawing can be imported into a fresh identity.
 await open(id3);await click('Draw polygon');await select('Layer','0');await click('Apply changes');await frame();
 assert.ok(await page.$eval('.tbPolygon footer small',el=>el.textContent.includes('Layer 3')));
 assert.equal((await placed(id3)).props.$art.name,detached.name);
 await click('Undo');await click('Designs');
 console.log('PASS invalid inactive outline blocks Apply and identifies the layer');
 for(const [bad,expected] of [
  [' '.repeat(524289),'512 KB'],['{','readable'],[JSON.stringify({...exp,art:{...exp.art,pivot:[1,2,90]}}),'pivot'],
  [JSON.stringify({...exp,art:{...exp.art,layers:[{...exp.art.layers[0],pts:[[0,0],[1,1],[0,1],[1,0]]}]}}),'cross']
 ]){
  await choose(path.join(files,'invalid.json'),bad);
  await page.waitForFunction(s=>document.querySelector('.tbPolygon footer small')?.textContent.includes(s),{},expected);
  assert.equal(await value('Design name'),detached.name);
 }
 await choose(drawingFile);await page.waitForFunction(()=>document.querySelector('[aria-label="Design name"]')?.value==='Dawn steps');
 await close();const imported=(await placed(id3)).props.$art;
 assert.deepEqual(imported,{...first,id:imported.id});assert.notEqual(imported.id,first.id);
 console.log('PASS damaged, oversized, crossing and out-of-range files retain the draft. Reimported a downloaded design');

 // An asset that formerly sat outside the canvas must remain reachable
 // through a resize, a fine nudge, and the round trip through Apply.
 const tallFile=path.join(files,'tower.json');
 const tower={name:'High water',layers:[{color:'#e24953',pts:[[5,-8],[7,-8],[7,8],[5,8]],depth:1,z:3}],hit:{kind:'box'}};
 await open(id3);await click('Designs');await choose(tallFile,JSON.stringify({format:exp.format,art:tower}));
 await page.waitForFunction(()=>document.querySelector('.tbPolygon [aria-label="Design name"]')?.value==='High water');
 await click('Collision');await click('Fit to drawing');
 const hitValues=async()=>Promise.all(['Width','Height','Depth','X','Y','Z'].map(k=>value('Collision '+k)));
 assert.deepEqual(await hitValues(),['2','16','1','6','-8','3']);
 await shot('tall',800,600);await layout('extreme');
 await close();await open(id3);await click('Collision');assert.deepEqual(await hitValues(),['2','16','1','6','-8','3']);
 await click('Layers');await frame();
 const a=await (await page.$(grid)).boundingBox(),s=(a.height-48)*.94/16;
 const corner=[a.x+a.width/2-s,a.y+a.height/2+8*s];
 await drag(corner,[corner[0]+s/2,corner[1]-s/2]);
 assert.equal(await value('Point X'),'5.5');assert.equal(await value('Point Y'),'-7.5');
 await undo();assert.equal(await value('Point Y'),'-8');
 await close('Cancel');
 console.log('PASS 16 m drawing at x=6. Fit, reopen and drag off-centre corner at 800×600');

 const resizePart=scale=>page.evaluate(({id,scale})=>app.editor.store.patchParts([{id,patch:{scale}}]),{id:id3,scale});
 await resizePart([64,.25,.25]);await open(id3);await click('Collision');
 const size=()=>page.$eval('.tbPolygon .ps-meta strong',e=>e.textContent);
 const proxySize=()=>page.$eval('.tbPolygon .ps-panel .ps-panel p',e=>e.textContent);
 assert.equal(await size(),'128 × 4 × 0.25 m');assert.equal(await proxySize(),'Placed hitbox · 128 × 4 × 0.25 m');
 await select('View model from','Front');await shot('stretched');
 await click('At scale');assert.equal(await size(),'2 × 16 × 1 m');assert.equal(await proxySize(),'Hitbox · 2 × 16 × 1 m');
 await close('Cancel');assert.deepEqual((await placed(id3)).scale,[64,.25,.25]);await resizePart([1,1,1]);
 console.log('PASS 64× / ¼× / ¼× preview and hitbox, original size, Cancel keeps placement scale');

 const dense={name:'Crowded',layers:Array.from({length:24},(_,i)=>({
  color:i%2?'#12997d':'#ff943e',depth:.12,z:-1.2+i*.145,pts:Array.from({length:64},(_,j)=>{
   const a=j*Math.PI/32+i*.03,r=(j%2?1.7:1.98)-i*.036;
   return [Math.cos(a)*r,2+Math.sin(a)*r].map(n=>+n.toFixed(4));
  })
 }))};
 await open(id3);await click('Designs');await choose(path.join(files,'dense.json'),JSON.stringify({format:exp.format,art:dense}));
 await page.waitForFunction(()=>document.querySelector('.tbPolygon [aria-label="Design name"]')?.value==='Crowded');
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.tbPolygon button')].find(e=>e.textContent==='Draw polygon').disabled),true);
 await page.focus(grid);await frame();
 await page.keyboard.down('Shift');await key('ArrowRight');await page.keyboard.up('Shift');
 assert.equal(await value('Point X'),'1.99');await undo();assert.equal(await value('Point X'),'1.98');
 assert.equal(await page.$$eval(label('Selected point')+' option',els=>els.length),64);
 console.log('PASS maximum-sized draft, disabled extra layer, one-centimetre nudge and undo');
 await shot('dense',1050,740);await close('Cancel');assert.equal((await placed(id3)).props.$art.name,'High water');

 // Use the real property buttons, sampled brush and selection frames.
 await page.setViewport({width:1200,height:760});
 const probe=await page.evaluate(({id,imported})=>{
  const e=app.editor;e.scene3d.finishAnims();
  e.store.patchParts([{id,patch:{pos:[-5,2,1],scale:[2,1.5,.4],yaw:30,props:{$art:imported,$look:{colors:{'347cc4':'#d68428'},invisible:true},$group:'Left'}}}]);
  e.setTool('select');e.setSelection([id]);e.ui.renderPanel();e.scene3d.flushDirty();
  const f=e.scaleFrame(),vf=[...e.scene3d.frameCache.values()].find(o=>o.userData.pid===id);
  const button=s=>[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent===s);
  button('Place another').click();
  const brush=e.placePart(),ghost=e.scene3d.ghostProto;
  const marker=ghost.children[1].position.toArray(),model=ghost.children[0].children[0];
  e.setTool('select');e.setSelection([id]);e.ui.renderPanel();
  button('Place unlinked').click();const unlinked=e.placePart();
  e.setTool('select');e.clearSelection();e.scene3d.finishAnims();
  const v=e.cam.target.set(f.pos[0],f.pos[1]+f.size[1]/2,f.pos[2]);
  e.cam.goalTarget.copy(v);e.cam.dist=e.cam.goalDist=10;e.cam.yaw=e.cam.goalYaw=.52;e.cam.pitch=e.cam.goalPitch=.22;e.cam.apply();
  app.frame();
  return {f,frame:vf.position.toArray(),brush,marker,ghostScale:model.scale.toArray(),ghostColour:model.children[0].material.color.getHexString(),unlinked};
 },{id,imported});
 const approx=(a,b)=>a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<.001,JSON.stringify([a,b])));
 approx(probe.f.pos,[-5+Math.cos(Math.PI/6),.5,.5]);
 approx(probe.f.size,[4,3,.6]);approx(probe.frame,[-5+Math.cos(Math.PI/6),.46,.5]);
 approx(probe.marker,[1,-1.48,0]);assert.deepEqual(probe.ghostScale,[2,1.5,.4]);
 assert.equal(probe.ghostColour,'d68428');assert.deepEqual(probe.brush.props,{$art:imported,$look:{colors:{'347cc4':'#d68428'}}});
 assert.deepEqual(probe.unlinked.props.$art,{...imported,id:''});
 assert.equal(probe.brush.yaw,30);assert.deepEqual(probe.brush.scale,[2,1.5,.4]);
 await page.keyboard.down('Alt');await page.mouse.click(600,380);await page.keyboard.up('Alt');
 assert.deepEqual(await page.evaluate(()=>app.editor.placePart().props),probe.brush.props);
 console.log('PASS inspector thumbnail brush, unlinked copy, Alt+click, actual selection and ghost transforms');

 await open(id);await click('Collision');
 const hint=()=>page.$eval('#tb-polygon-orbit',el=>el.textContent);
 assert.match(await hint(),/Invisible in play.*Placement colours/);
 assert.equal(await proxySize(),'Placed hitbox · 5 × 3 × 1 m');
 await select('View model from','Level');await shot('placed-oval');
 await click('At scale');assert.equal(await proxySize(),'Hitbox · 2.5 × 2 × 2.5 m');
 await close('Cancel');
 await page.evaluate(id=>app.editor.store.patchParts([{id,patch:{props:{$look:{passage:'whole'},$hidden:true}}}]),id);
 await open(id);await click('Collision');
 assert.match(await hint(),/Starts hidden.*False terrain/);
 assert.ok(await page.$eval('.tbPolygon footer small',el=>el.textContent.includes('disables collision')));
 await close('Cancel');
 console.log('PASS placement colours, invisible solid, stretched preview, hidden and false terrain labels');

 // A failed shelf write must not roll back or spoil the in-level design.
 const beforeFull=await data(),shelfBefore=await shelf();
 await page.evaluate(()=>{
  const set=Storage.prototype.setItem;
  window.failedWrites=0;
  Storage.prototype.setItem=function(k,v){
   if(k==='toybox.polygon.v1'){window.failedWrites++;throw new DOMException('Full','QuotaExceededError')}
   return set.call(this,k,v);
  };
  window.restoreShelf=()=>{Storage.prototype.setItem=set};
 });
 await open(id);await type('Design name','Level only');await close();
 assert.equal((await placed(id)).props.$art.name,'Level only');
 assert.equal(await page.evaluate(()=>{window.restoreShelf();app.editor.history.undo();return window.failedWrites}),1);
 assert.deepEqual(await shelf(),shelfBefore);assert.deepEqual(await data(),beforeFull);
 console.log('PASS simulated shelf quota failure saves to the level, preserves prior shelf and remains undoable');

 // The shape is exported inside the level, then played from the downloaded
 // file with an empty shelf. Three reused designs remain permeable.
 for(const [target,name] of [[id,'Harbour lamp'],[id2,'Moon moth'],[id3,'Cloud arch']]){
  await open(target);await click('Designs');await click('Examples');await click('Load '+name);await close();
 }
 const course=await page.evaluate(({id,id2,id3,art})=>{
  const e=app.editor;e.store.setName('Mothlight Lane');e.store.setExt({atlas:undefined});
  const patch=(id,pos,scale=[1,1,1],rot=2,props={})=>({id,patch:{pos,scale,yaw:0,rot,props}});
  e.store.patchParts([
   patch(id,[4.1,0,1.9],[1,1,1],2,{$look:undefined,$group:undefined,$hidden:undefined}),
   patch(id2,[-4.1,2.5,2.3],[.72,.72,.72],2,{$motion:{kind:'bob',amp:.17,period:2.8}}),
   patch(id3,[0,0,7],[1.28,1.28,1.28]),
   patch('p1',[0,4,0],[1,1,1],0)
  ]);
  const pin={id:'step',type:'polygon_decor',pos:[-.5,1,0],rot:0,yaw:0,scale:[1,1,1],props:{$art:art}};
  const decor=(type,pos,props={},scale=[1,1,1])=>({type,pos,props,scale,rot:0,yaw:0});
  const sides=[-1,1].flatMap(sign=>[
   decor('tree',[sign*7.3,0,6.8]),decor('bush',[sign*5.3,0,5.5]),
   decor('flowers',[sign*3.7,0,4.1],{color:'#ffd15b'}),
   decor('flowers',[sign*5.8,0,.6],{color:'#ff7393'})
  ]);
  // A two-jump route. The lamps reuse the same drawing with per-placement
  // colour overrides. A second bobbing moth marks the top of the last ledge.
  const repeat=(from,pos,k,props={})=>({...decor('polygon_decor',pos,{$art:e.store.get(from).props.$art,...props},[k,k,k]),rot:2});
  const garden=[-1,1].flatMap(sign=>[
   repeat(id,[sign*3.4,0,13.45],.83,{$look:{colors:sign<0?{'ffad55':'#ff7498','ffe6a0':'#ffc6dc'}:{'ffad55':'#46bfa8','ffe6a0':'#c3ffce'}}}),
   decor('flowers',[sign*2,0,15]),decor('bush',[sign*4.3,0,16.7]),
   decor('tree',[sign*4.8,1.5,21]),decor('flowers',[sign*2.3,1.5,20.2])
  ]);
  const coins=[[3,.4],[5,.4],[7,.4],[9,1.6],[11,2.6],[13,1.4],[15,.4],[17,.4],[19,2.7],[21,2]];
  const floor=e.store.get('p2');e.store.removeParts([floor.id]);
  e.addParts([decor('grass_block',[0,-1,3],{},[9,1,6]),pin,...sides,
   decor('grass_block',[0,-1,15],{},[6,1,3]),decor('grass_block',[0,-.5,21],{},[6,2,3]),
   ...garden,repeat(id2,[0,5.8,22.9],.75,{$motion:{kind:'bob',amp:.3,period:2.55}}),
   ...coins.map(([z,y])=>decor('coin',[0,y,z])),decor('goal_star',[0,2.15,22])],'Mothlight Lane');
  e.autosave.flush();return e.store.toJSON();
 },{id,id2,id3,art:imported});
 const levelFile=await download(()=>page.evaluate(()=>window.__tbShare.downloadLevelFile()));
 const text=readFileSync(levelFile,'utf8');
 console.log('Level file',path.basename(levelFile),Buffer.byteLength(text),'bytes');
 assert.ok(text.length>2000);
 const artOf=l=>l.parts.filter(p=>p.type==='polygon_decor').map(p=>p.props.$art);
 const disk=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('toybox.autosave')));
 const describe=l=>l&&[l.name,l.parts.length,artOf(l).length];
 const stored=await disk();log('Autosaved for file transfer',describe(stored));
 assert.deepEqual(artOf(stored),artOf(course));
 const unpacked=(await readShare(text)).level;
 assert.deepEqual(artOf(unpacked),artOf(course));
 assert.deepEqual(describe(unpacked),describe(course));
 assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
 console.log('PASS offline Polygon Studio and downloaded level. Run polygonPlay41 with the downloaded file to play it in a new browser.');
}catch(err){await page.screenshot({path:path.join(root,'failed.png')});throw err}finally{await browser.close()}
