// Integration with the authored Orchard Post stage. A separate source may be
// supplied for testing this branch before it is merged with the stage.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {engine,makeWorld,puppeteer,r2,setInput,stubInput} from './lib.mjs';
import {drawingBounds,polygonDecor,readArtwork} from '../../src/parts/polygonDecor.js';
import {exportDrawing,importDrawing} from '../../src/editor/PolygonLibrary.js';

const source=path.resolve(process.env.ORCHARD||'src/parts/orchardPost.js');
const {orchardPost}=await import(pathToFileURL(source).href);
const stage=orchardPost(),designs=stage.parts.filter(p=>p.type==='polygon_decor');
const banner=stage.parts.find(p=>p.type==='hub_banner');
console.log('Orchard Post fixture',createHash('sha256').update(readFileSync(source)).digest('hex'));
const {registry,THREE:T}=await engine();await registry.ensureFor(stage);
assert.ok(banner&&designs.length);assert.ok(stage.parts.every(p=>registry.getDef(p.type)));
const close=(a,b,eps=.0001)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b);
for(const p of designs){
 const {art,issue}=readArtwork(p.props.$art);assert.equal(issue,'',p.id+' · '+issue);
 assert.deepEqual(art.layers,p.props.$art.layers);
 for(const [k,v] of Object.entries(p.props.$art.hit))assert.deepEqual(art.hit[k],v);
 // A trigonometric pinwheel includes -0 coordinates. JSON stores these as 0.
 assert.deepEqual(await importDrawing(new Blob([exportDrawing(art)])),JSON.parse(JSON.stringify({...art,id:''})));
 const box=new T.Box3().setFromObject(polygonDecor.buildMesh(p));
 const size=box.getSize(new T.Vector3()).toArray();
 drawingBounds(art).size.forEach((v,i)=>close(v,size[i]));
 console.log(art.name,art.layers.length,'layers',size.map(n=>r2(n,4)),art.hit.kind,JSON.stringify(p.props.$art.hit));
}
const world=await makeWorld(stage);
try{
 const spinning=designs.filter(p=>p.props.$motion?.kind==='spin');
 const turning=spinning.map(p=>world.byId.get(p.id));
 const bannerObject=world.byId.get(banner.id);
 assert.ok(bannerObject);assert.equal(bannerObject.part.props.text,banner.props.text);
 assert.ok(!new T.Box3().setFromObject(bannerObject.object3D).isEmpty());
 for(let k=0;k<90;k++)world.update(1/60);
 for(const e of turning){
  const tilt=e._motionTilt;
  assert.ok(tilt?.children.length);tilt.updateMatrixWorld(true);
  const q=tilt.getWorldQuaternion(new T.Quaternion());
  const angle=q.angleTo(new T.Quaternion());
  assert.ok(angle>.1);console.log('Moving design',e.part.props.$art.name,'angle after 1.5 s',r2(angle*180/Math.PI),'degrees');
 }
 for(const p of designs){
  const e=world.byId.get(p.id),hit=p.props.$art.hit;
  if(hit.kind==='none')assert.equal(e.colliders.length,0);
  if(hit.kind==='box'){
   const [box]=e.colliders;assert.equal(box.shape,'box');close(box.h,hit.h*p.scale[1]);
   close(box.hx*2,hit.w*p.scale[0]);close(box.hz*2,hit.d*p.scale[2]);
  }
 }
}finally{world.dispose()}

for(const p of designs.filter(p=>p.props.$motion?.kind==='line'&&p.props.$art.hit.kind==='box')){
 const fixture=structuredClone(stage),hit=p.props.$art.hit;
 const start=fixture.parts.find(p=>p.type==='start');
 start.pos=[p.pos[0],p.pos[1]+(hit.y+hit.h)*p.scale[1]+.02,p.pos[2]];
 const world=await makeWorld(fixture);
 try{
  const e=world.byId.get(p.id),c=e.colliders[0],hero=world.player;
  setInput(world,stubInput());
  let min=Infinity,max=-Infinity,air=0,slip=0;
  for(let k=0;k<360;k++){
   world.update(1/60);if(k<16)continue;
   min=Math.min(min,c.cx);max=Math.max(max,c.cx);
   slip=Math.max(slip,Math.hypot(hero.pos.x-c.cx,hero.pos.z-c.cz));
   if(!hero.grounded)air++;
  }
  const span=Math.abs(p.props.$motion.pts.at(-1)[0]-p.props.$motion.pts[0][0]);
  assert.ok(air===0&&slip<.22&&max-min>span*.95);
  console.log('Start above',p.props.$art.name,'360 ticks, travel',r2(max-min),'maximum offset',r2(slip,3),'airborne after settle',air);
 }finally{world.dispose()}
}
console.log('PASS authored placement data, geometry, native motion and runtime contacts');
if(!process.argv.includes('--node')){
 const dest=path.resolve(process.argv[2]||'../orchard41');
 mkdirSync(dest,{recursive:true});
 const pp=await puppeteer(),b=await pp.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
 const page=await b.newPage(),errors=[];
 page.setDefaultTimeout(120000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 const shot=async name=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await page.screenshot({path:path.join(dest,name+'.png')});
 };
 try{
  await page.setOfflineMode(true);await page.setViewport({width:1200,height:768});
  await page.evaluateOnNewDocument(l=>localStorage.setItem('toybox.autosave',JSON.stringify(l)),stage);
  await page.goto(pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle');
  await page.waitForFunction(()=>!!window.app?.editor,{polling:100,timeout:180000});
  await page.evaluate(()=>app.renderer.setAnimationLoop(null));await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.app.editor.active);
  const before=await page.evaluate(()=>app.editor.store.toJSON());
  assert.equal(before.name,stage.name);
  for(const p of designs){
   const tag=p.props.$art.id.replace(/[^a-z0-9_-]/gi,'');
   const result=await page.evaluate(id=>{
    const e=app.editor;e.setTool('select');e.clearSelection();e.scene3d.finishAnims();e.scene3d.flushDirty();
    const bounds=e.scene3d.boxOf([id]);e.cam.frameBox(bounds,false);e.cam.goalPitch=.18;e.cam.goalYaw=.14;
    e.cam.snap();app.frame();
    return {width:bounds.max.x-bounds.min.x,height:bounds.max.y-bounds.min.y};
   },p.id);
   assert.ok(result.width>0&&result.height>0);
   await shot(tag+'-level');
   await page.evaluate(id=>{
    const e=app.editor;e.setSelection([id]);e.ui.renderPanel();
    [...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent==='Polygon Studio…').click();
   },p.id);
   await page.waitForSelector('.tbPolygon canvas');
   const ui=await page.evaluate(()=>{
    const dlg=document.querySelector('.tbPolygon'),control=name=>dlg.querySelector('[aria-label="'+name+'"]');
    return {name:control('Design name').value,count:control('Layer').options.length,hit:control('Collision').value,warning:!dlg.querySelector('.ps-warning').hidden};
   });
   assert.deepEqual(ui,{name:p.props.$art.name,count:p.props.$art.layers.length,hit:p.props.$art.hit.kind,warning:false});
   await shot(tag+'-studio');
   await page.evaluate(()=>[...document.querySelectorAll('.tbPolygon button')].find(b=>b.textContent==='Cancel').click());
   await page.waitForSelector('.tbPolygon',{hidden:true});
   console.log('Studio preview and Cancel',ui.name,ui.count,'layers',ui.hit);
  }
  assert.deepEqual(await page.evaluate(()=>app.editor.store.toJSON()),before);
  assert.deepEqual(errors,[]);
  console.log('PASS offline Orchard Post editor views, all authored Studio designs and untouched level');
  // Two intentional overlays at one position used to be suppressed, and
  // if imported another way they were offered as removable duplicates.
  const overlap=await page.evaluate(([a,b])=>{
   const e=app.editor,n=e.store.parts.length;
   const art=structuredClone(e.store.get(a).props.$art),other=e.store.get(b).props.$art;
   const pts=art.layers.flatMap(l=>l.pts);
   const minY=Math.min(...pts.map(p=>p[1]));
   art.pivot=[.43,Math.min(8,minY+1.25),-.38];
   const pos=[350,7,-360],scale=[1.25,.8,1.5],c=art.layers[0].color.slice(1).toLowerCase();
   const tint={$look:{colors:{[c]:'#46b8ad'}}};
   function place(drawing,extra={},yaw=0,stretch=scale){
    e.pickType('polygon_decor',{props:{$art:drawing,...extra},rot:0,yaw,scale:stretch});
    e.commitPlacement([{pos,rot:0,yaw}]);return e.store.parts.length-n;
   }
   const counts=[place(art,tint),place(art,tint),place(art),place(other),place(other,{},90),
    place(other,{},90,[1,1,2]),place(other,{},90,[1,1,2])];
   e.setTool('select');for(let i=counts.at(-1)-1;i>0;i--)e.history.undo();
   const part=e.store.parts.at(-1);
   e.scene3d.finishAnims();e.setSelection([part.id]);e.scene3d.flushDirty();
   const saved=e.saveStamp('Shifted sign'),proto=saved.buildMesh(null,e.kit);
   const box=e.scene3d.boxOf([part.id]).clone().setFromObject(proto);
   const centre=box.getCenter(box.min.clone());centre.y=box.min.y;
   const details={base:saved.baseFor(),size:saved.size,actualBase:centre.toArray(),actualSize:box.getSize(box.min.clone()).toArray(),
    tint:proto.children[0].children[0].children[0].material.color.getHexString()};
   const before=e.scaleFrame().pos;
   e.scaleSelectionBy(1.25);const after=e.scaleFrame().pos;e.history.undo();
   e.dropToGround();const dropped=e.scaleFrame().pos;e.history.undo();e.history.undo();e.scene3d.finishAnims();
   return {counts,details,before,after,dropped};
  },designs.slice(0,2).map(p=>p.id));
  console.log('Stamp, resize and drop',JSON.stringify(overlap));
  const {counts,details,before:anchor,after,dropped}=overlap;
  assert.deepEqual(counts,[1,1,2,3,4,5,5]);
  assert.equal(details.tint,'46b8ad');assert.ok(details.base[1]<0);
  details.base.forEach((v,i)=>close(v,details.actualBase[i]));
  details.size.forEach((v,i)=>close(v,details.actualSize[i]));
  anchor.forEach((v,i)=>close(v,after[i],.012));close(dropped[1],0,.01);
  assert.deepEqual(await page.evaluate(()=>app.editor.store.toJSON()),before);
  assert.deepEqual(errors,[]);
  console.log('PASS distinct same-pivot paint, exact repeat suppression, stamped bounds and colour, resize, drop and Undo');
  const mix=await page.evaluate(id=>{
   const e=app.editor,p=e.store.get(id);
   const art=structuredClone(p.props.$art);
   art.pivot=[-.63,1.83,.74];
   e.pickType(p.type,{rot:1,yaw:17,scale:[1.25,.8,1.5],props:{$art:art}});
   const paint=()=>[...document.querySelectorAll('canvas.tb-design-thumb')].filter(c=>c.offsetWidth).map(c=>c.ariaLabel);
   e.setTool('path');e.ui.renderPanel();const line=paint();
   e.setTool('scatter');e.pickType('flowers');e.ui.renderPanel();const scatter=paint();
   const q=e.scatterDrawing();
   return {line,scatter,art:q.props.$art.name,turn:[q.rot,q.yaw],scale:q.scale,types:e.scatterTypes()};
  },designs[0].id);
  console.log('Line and scatter thumbnails',JSON.stringify(mix));
  assert.equal(mix.art,designs[0].props.$art.name);
  assert.ok(mix.line.includes(mix.art)&&mix.scatter.includes(mix.art));
  assert.deepEqual(mix.types,['polygon_decor','flowers']);
  assert.deepEqual(mix.turn,[1,17]);assert.deepEqual(mix.scale,[1.25,.8,1.5]);
  await shot('mixed-brush');
  assert.deepEqual(await page.evaluate(()=>app.editor.store.toJSON()),before);
  assert.deepEqual(errors,[]);
  console.log('PASS custom drawing thumbnail, sampled facing and scale survive a second brush type');
 }finally{await b.close()}
}
