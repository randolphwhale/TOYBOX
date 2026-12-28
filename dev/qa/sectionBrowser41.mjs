// Load an ordinary saved document with repeating parts. Read the editor
// pick and render through the game's installed WebGLRenderer, then run
// from the authored start. Additional beauty passes use a fixed camera.
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import assert from 'node:assert/strict';
const file=opt('file','../Toybox-Builder.html'),out=opt('out','../terrain41');
const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,props,rot:0,yaw:0});
const row=(id,pos,scale,props={})=>part(id,id,pos,scale,{sectionCount:16,...props});
const level={name:'The long approach',version:1,settings:{sky:'day',killY:-30},parts:[
 part('startpoint','start',[0,3.05,-1]),
 row('shape_stepping_stones',[2.5,0,0],[2.5,3,12],{style:'grass'}),
 row('ice_block',[0,0,61],[2.5,4,6]),
 row('fence',[0,4,65],[2.5,1,1]),
 row('castle_wall',[0,0,84],[1,2,2]),
 row('tower',[0,0,95],[1.8,2,1.8],{sectionGap:1}),
 row('candy_block',[0,3,-64],[3,1.5,7]),
 row('arch_gate',[0,4.5,-68],[1.5,1,1.25])
]};
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:240000,args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const page=await b.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
 await page.setOfflineMode(true);await page.setViewport({width:1024,height:576});
 await page.evaluateOnNewDocument(l=>localStorage.setItem('toybox.autosave',JSON.stringify(l)),level);
 await page.goto(pathToFileURL(file).href+'?notitle');
 await page.waitForFunction(()=>window.app?.editor?.active,{polling:200,timeout:180000});
 await page.evaluate(()=>app.renderer.setAnimationLoop(null));await page.keyboard.press('Escape');
 const setup=await page.evaluate(()=>{
   const ed=app.editor,group=ed.scene3d.partsGroup;
   ed.scene3d.finishAnims();group.updateMatrixWorld(true);
   const column=group.getObjectByName('Pillar row');
   if(!column)throw Error('pillars missing from editor');
   // 359 is underneath the start marker. Check foremost and exposed picks.
   const picks=[];
   for(const idx of [359,362])for(const h of [96,4]){
     const a=column.pillars[idx];
     const centre=app.camera.position.clone().set(a.x,a.base+a.y,a.z).applyMatrix4(column.matrixWorld);
     ed.camera.position.copy(centre);ed.camera.position.y+=h;ed.camera.position.z+=.02;
     ed.camera.lookAt(centre);ed.camera.updateMatrixWorld(true);
     app.renderer.render(app.scene,ed.camera);
     ed.raycaster.setFromCamera({x:0,y:0},ed.camera);const hit=ed.hitPart();
     picks.push([hit?.id,hit?.hit?.instanceId,hit?.hit?.point?.distanceTo(centre)]);
   }
   ed.setTool('select');ed.setSelection(['shape_stepping_stones']);
   return {picks,n:column.pillars.length,selected:[...ed.selection]};
 });
 console.log(await b.version(),'loaded in editor',JSON.stringify(setup));
 assert.equal(setup.n,768);assert.deepEqual(setup.selected,['shape_stepping_stones']);
 for(const pick of setup.picks.slice(0,2))assert.equal(pick[0],'startpoint');
 for(const [id,n,err] of setup.picks.slice(2)){assert.equal(id,'shape_stepping_stones');assert.equal(n,362);assert(err<.001)}
 const live=await page.evaluate(async l=>{
   await app.loadPlay();await app.editor.registry.ensureFor(l);app.enterPlay({level:l});
   const w=app.world,p=w.player;
   window.stepFrames=n=>{while(n-->0){w.update(1/60);app.hud.update(1/60);app.env?.update?.(1/60,p.pos)}};
   stepFrames(10);app.scene.updateMatrixWorld(true);
   const f=w.byId.get('shape_stepping_stones').object3D.getObjectByName('Pillar row');
   let glints=0,texture=0;
   w.byId.get('ice_block').object3D.traverse(o=>{
     if(o.name==='iceGlints'){glints++;if(o.material.map?.image?.width>0)texture++}
   });
   return {n:f.pillars.length,glints,texture};
 },level);
 console.log('play',live);assert.deepEqual(live,{n:768,glints:16,texture:16});
 const capture=async(name,from,to)=>{
  const {png,...rec}=await page.evaluate(({from,to})=>{
    const w=app.world,p=w.player,c=app.camera,r=app.renderer;
    if(from){c.position.fromArray(from);c.lookAt(...to)}
    c.updateMatrixWorld();r.render(app.scene,c);
    const m=w.byId.get('shape_stepping_stones').object3D.getObjectByName('Pillar row');
    const active=m.cells.filter(e=>e.level);
    return {png:r.domElement.toDataURL('image/png').split(',')[1],
      cells:active.length,detail:[...new Set(active.map(e=>e.level))],
      columns:m.geometry.drawRange.count/3,all:r.info.render.triangles,draws:r.info.render.calls,
      pos:p.pos.toArray().map(n=>+n.toFixed(3)),state:p.state,gpu:r.getContext().getError(),
      error:p.dead||!!w._pErr||w.entities.some(e=>e._errd)};
  },{from,to});
  console.log(name,JSON.stringify(rec));writeFileSync(out+'/'+name+'.png',Buffer.from(png,'base64'));
  assert(!rec.error&&rec.gpu===0&&rec.columns<=60000&&rec.all>200);
  return rec;
 };
 await page.keyboard.down('w');await page.evaluate(()=>stepFrames(132));await page.keyboard.up('w');
 const playing=await capture('run');assert(playing.pos[2]>14&&playing.pos[1]>3.5&&playing.detail.includes(24));
 await capture('lip',[3.8,4.8,18],[0,3.6,21]);
 await capture('under',[1.25,-7.5,18],[0,0,22]);
 const overview=await capture('overview',[0,142,14],[0,2,0]);
 assert.equal(overview.cells,64);
 await capture('ice',[4,7.5,50],[0,4,61]);
 await capture('walls',[13,12,68],[-5,5,92]);
 await capture('cake',[7,8.5,-54],[0,5,-66]);
 assert.deepEqual(errors,[]);console.log('PASS editor picks, ice material, live support, top and underside views');
}finally{await b.close()}

