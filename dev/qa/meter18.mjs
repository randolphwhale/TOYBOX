// Compare the exact same WebGL frame with individual terrain and clustered terrain.
// Run after dev/build/offline.mjs with the saved HTML one directory up.
import {puppeteer} from './lib.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[];
try {
 const p=await b.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 await p.setViewport({width:800,height:600});await p.setOfflineMode(true);
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
 await p.keyboard.press('Escape');
 const stats=await p.evaluate(async()=>{
  app.renderer.setAnimationLoop(null);const ui=app.editor.ui;
  const scene=app.editor.scene3d;
  scene.reset(app.editor.store.parts);
  const get=()=>{ui.openBudget();const n=document.querySelectorAll('.tb-bud-top');const result=[...n].slice(-2).map(row=>row.lastChild.textContent);ui.modal.close();return result};
  const before=get();
  for(const e of scene.entries.values())e.builtAt=-5000;
  scene.flushMerges(20000);
  const after=get();
  if(before[0]!==after[0])throw Error('Duplicate geometry '+before+' vs '+after);
  const cam=app.editor.camera;cam.position.set(0,500,0);cam.lookAt(0,550,0);cam.updateMatrixWorld(true);
  const away=get();if(away[1]!=='0')throw Error('Camera estimate '+away);
  ui.openBudget();const panel=document.querySelector('.tb-bud');
  const data={before,after,away,total:panel.innerText,overflow:panel.scrollWidth-panel.clientWidth};
  ui.modal.close();
  await app.loadPlay();
  const parts=[];
  const put=(type,x,y,z,props={},scale=[1,1,1])=>parts.push({type,pos:[x,y,z],props,scale,id:'p'+parts.length,yaw:0,rot:0});
  put('start',0,1,2);put('grass_block',0,0,0,{},[36,1,36]);
  put('meadow_cw_snoozecap',-2,1,0,{phase:.8});put('meadow_cw_leafcutters',4,1,0,{shape:'line',length:5});put('meadow_garden_sprinkler',0,1,-3,{arcs:3,radius:4});put('cb_foe',2,1,2,{role:'swarm'});
  const level={name:'Garden',version:1,settings:{},parts};
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
  const w=app.world;w.update(1/60);app.frame();
  if(w._bodyLines||app._stats)throw Error('Visible by default');
  app.setSettings({display:{frameMeter:true,bodyGuide:true}});
  app.frame();app.frame();
  data.lines=w._bodyLines.layer.children[1].geometry.drawRange.count;
  app._stats.start-=1100;app.frame();
  data.meter=app._stats.box.innerText;
  app.setSettings({display:{frameMeter:false,bodyGuide:false}});
  app.frame();data.hidden=!w._bodyLines.layer.visible&&!app._stats;
  app.camera.position.set(2,6,10);app.camera.lookAt(0,2,-1);
  app.renderer.render(app.scene,app.camera);
  data.png=app.renderer.domElement.toDataURL();
  return data;
 });
 const {png,...details}=stats;console.log(details,errors);
 if(process.argv[2])(await import('node:fs')).writeFileSync(process.argv[2],Buffer.from(png.split(',')[1],'base64'));
 assert.ok(stats.lines>72&&stats.hidden&&stats.overflow<3&&stats.meter.includes('p95'));assert.deepEqual(errors,[]);
}finally{await b.close()}
