// Play the packaged editor offline with DOM keyboard and mouse input.
// node dev/qa/fps46_browser.mjs --browser chromium --out ../views
// In Firefox use a display that supports WebGL or pass --headless.
// Add --all-grips for in-game contact sheets of every handheld.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {engine,heavySlot,opt} from './lib.mjs';
import {stations,title,tourRoute} from './fps46_course.mjs';

const browser=opt('browser','chromium'),file=opt('file','../Toybox-Builder.html'),out=opt('out','');
const ff=browser==='firefox',only=opt('only','').split(',').filter(Boolean);
const share=resolve(opt('share','docs/qa/release/build46/fps/three-bell-run.level.toybox'));
assert(ff||browser==='chromium');
const guns='flint musket blunder six pistol smg carbine pump scope prism comet wisp rail'.split(' ').map(id=>'gallery_'+id);
const draws=['base_bow','base_slingshot','champ_archery_bow','champ_javelin_thrower','realm_longbow','realm_flame_bow'];
const old=[...draws,'realm_frost_staff','tide_trident','tide_blunderbuss','volt_shuriken','gulch_dynamite_satchel',
 'cloud_flare_pistol','tide_twin_poppers','volt_stun_tonfas','frost_ice_picks','fern_boomerang','base_boomerang'];
if(out)mkdirSync(out,{recursive:true});
const errors=[],external=[],fails=[];let total=0,page;
heavySlot('Range '+browser);
const type=createRequire(import.meta.url)('playwright')[browser];
const b=await type.launch(ff?
 {headless:process.argv.includes('--headless'),firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.disabled':false}}:
 {headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await b.newContext({offline:true,viewport:{width:1140,height:684},deviceScaleFactor:1});
 page=await context.newPage();page.setDefaultTimeout(210000);
 const kb=page.keyboard,mouse=page.mouse;
 page.on('pageerror',e=>{errors.push(e.message.slice(0,220));console.error('PAGE',errors.at(-1))});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,150));console.error('CONSOLE',errors.at(-1))}});
 page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url().slice(0,120))});
 await page.goto(pathToFileURL(resolve(file)).href+'?notitle',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.app?.editor);
 await kb.press('Escape');
 const info=await page.evaluate(async(gear)=>{
  app.renderer.setAnimationLoop(null);app.renderer.setPixelRatio(1);
  app.renderer.shadowMap.enabled=false;
  window.mouseTrace=[];
  for(const evt of ['mousedown','mouseup','pointerlockchange','contextmenu','mousemove']){
   document.addEventListener(evt,e=>{
    if(evt==='mousemove'&&!e.movementX&&!e.movementY)return;
    mouseTrace.push([e.type,e.target.tagName,e.button,e.buttons,e.clientX,e.clientY,e.movementX,e.movementY,!!document.pointerLockElement]);
    if(mouseTrace.length>25)mouseTrace.shift();
   },true);
  }
  await app.loadPlay();
  const reg=app.editor.registry;
  await reg.ensureFor({parts:gear.map(id=>({type:'gear_'+id}))});
  window.setup=async({id='gallery_carbine',profile='keys',props={},tint=100}={})=>{
   if(app.world)app.exitPlay();
   const level=await reg.showcaseLevel('meadow:range');
   // Preserve the underlying terrain, cover and goal. Remove other
   // pickups and moving enemies during the timing measurements.
   level.ext.view={preset:'first',injury:true,recovery:3,tint};
   level.parts=level.parts.filter(p=>!p.type.startsWith('enemy_')&&!p.type.startsWith('gear_'));
   level.parts.push({type:'gear_'+id,id:'fixture',pos:[0,.05,-4],scale:[1,1,1],yaw:0,rot:0,props});
   await reg.ensureFor(level);
   app.enterPlay({level});window.w=app.world;
   w.input.bindings.reset(profile);
  };
  window.advance=(n,draw)=>{
   const ctx=w.ctx,p=w.player,lo=p.loadout,e=ctx.equipment,f=ctx.firstPerson,h=app.hud;
   for(let j=0;j<n;j++){w.update(1/60);app.particles?.update?.(1/60,f.active?app.camera:null)}
   h.update(.08);h.layout?.relayout();
   if(draw)app.renderer.render(app.scene,app.camera);
   const ret=h.el.querySelector('.hx-reticle'),ammo=h.el.querySelector('.hx-ammo');
   const rect=el=>{const b=el?.getBoundingClientRect();return b?.width?[b.left,b.top,b.right,b.bottom]:null};
   const rec=e.activeRec;
   return {id:e.active,clip:e.clip(e.active),stock:e.ammo(e.active),max:rec?.clip,display:ammo?.textContent,
    icon:h.el.querySelector('.hx-wico path')?.getAttribute('d'),drawRing:ret?.classList.contains('draw'),
    gun:f.gun?.visible,fp:f.active,ret:ret?.classList.contains('show'),gap:ret?.style.getPropertyValue('--gap-x'),
    cover:f.cover,blocked:h.el.querySelector('.hx-aimblock')?.classList.contains('show'),lock:w.input.pointerLocked,
    yaw:f.yaw,pitch:f.pitch,aim:lo.aiming,scope:f.scoped,lens:h.scopeLens.style.display,
    charge:lo.charge,draw:f.gun?.children[0].stockDraw?.load.position.z,view:app.camera.fov,
    shots:w.entities.filter(x=>x.isProjectile&&x.owner===p).map(x=>x.part.type),
    label:h.reloadCue.style.display==='none'?'':h.reloadCue.innerText,ready:h.reloadLine?.classList.contains('ready'),
    reload:lo.reloadT,jam:lo._fam?.jam??0,bonus:lo._fam?.perfectClip??0,overlap:draw?h.layout.overlaps():[],
    warning:h.injury.style.display==='none'?'':h.warning.innerText,tint:h.injury.style.boxShadow,
    bars:[rect(h.reloadCue),rect(h.warning),rect(h.el.querySelector('.hx-weapon'))],
    finish:w.game.finished,coins:w.game.coins,wound:w.game.wound,pos:p.pos.toArray(),
    error:!!(p.dead||w._pErr||w.entities.some(x=>x._errd)||app.renderer.getContext().isContextLost())};
  };
  const gl=app.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),lost:gl.isContextLost()};
 },[...guns,...old]);
 console.log(browser,b.version(),JSON.stringify(info));assert(!info.lost);
 const resize=async(width=1140,height=684)=>{
  await page.setViewportSize({width,height});await page.evaluate(()=>app.resize());
 };
 const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
 const shot=async(name)=>{if(out){await paint();await page.screenshot({path:join(out,name+'.png')})}};
 const tick=async(n=1,name)=>{
  const r=await page.evaluate(([n,draw])=>advance(n,draw),[n,!!name]);
  if(name)await shot(name);
  assert(!r.error,'simulation or WebGL failure');
  return r;
 };
 const begin=async(o={})=>{
  await page.evaluate(o=>setup(o),o);
  const r=await tick(12);
  assert(r.fp&&r.ret&&r.gun,'no view');assert.equal(r.id,o.id||'gallery_carbine');
  return r;
 };
 const equip=async id=>{
  await page.evaluate(id=>{
   const e=w.ctx.equipment;
   for(const prev of [...e.list])e.remove(prev);
   if(!e.give(id))throw Error('cannot equip '+id);
   app.hud.clearToasts();
  },id);
  const r=await tick(35);assert.equal(r.id,id);assert(r.gun);return r;
 };
 const press=async(k,n=1)=>{await kb.down(k);const a=await tick(n);await kb.up(k);await tick(1);return a};
 const lock=async()=>{
  if(!await page.evaluate(()=>w.input.pointerLocked)){
   await mouse.click(460,250);await page.waitForFunction(()=>w.input.pointerLocked,undefined,{timeout:12000});
  }
  await tick(4);
 };
 const test=async(code,title,fn)=>{
  if(only.length&&!only.includes(code))return;
  total++;
  try{await resize();const result=await fn();console.log('PASS',code,title,result||'')}
  catch(e){
   fails.push(title);console.error('FAIL',title,e.stack?.slice(0,480));
   await shot('failed-'+code).catch(()=>{});
   console.error(await page.evaluate(()=>window.w&&app.world?advance(0,false):[app.mode,window.target&&app.store.get(window.target)?.props]).catch(e=>e.message));
   if(code==='mouse'||code==='controls')console.error(await page.evaluate(()=>[mouseTrace,window.__tbKeys?.debug?.()?.trace?.slice(-6),
    [...w.input._keys.keys()],w.input._acts('Mouse2'),w.input.aim,w.input.bindings.scheme,w.input.pointerLocked,w.input.enabled]));
   for(const k of ['Slash','Period','Backslash','ArrowRight','KeyW','KeyY'])await kb.up(k).catch(()=>{});
   for(const button of ['left','right'])await mouse.up({button}).catch(()=>{});
  }
 };
 await test('mouse','tuned carbine, remapped reload and shot timing',async()=>{
  await mouse.move(460,250);
  const r=await begin({profile:'kbm',props:{tuneShots:true,shotCapacity:.5,shotClip:.5,shotReload:.5,shotSpread:2}});
  assert.equal(r.clip,10);assert.equal(r.stock,60);
  await lock();await tick(3);await press('KeyC',2);await tick(3);
  assert(await page.evaluate(()=>w.input.bindings.assign('reload','KeyY',{slot:'a'}).ok));
  await mouse.down({button:'right'});
  assert(await page.evaluate(()=>w.input._keys.has('Mouse2')),'right button did not reach play input');
  const aimed=await tick(14,'carbine-aim');assert(aimed.aim&&aimed.view<55);
  assert(Math.abs(aimed.yaw)<.1&&Math.abs(aimed.pitch)<.1,'camera jumped while clicking');
  await mouse.move(469,254);await paint();
  const drag=await tick(2);
  const turn=Math.hypot(drag.yaw-aimed.yaw,drag.pitch-aimed.pitch);
  assert(drag.aim&&turn<.1,'slow mouse drag jumps or loses aim');
  if(!ff)assert(turn>.001,'locked drag was lost');
  await mouse.down();const fired=await tick(3,'carbine-shot');await mouse.up();await mouse.up({button:'right'});
  assert.equal(fired.clip,9);assert(fired.shots.includes('gallery_round_carbine'));
  await tick(4);await press('Backquote');assert((await tick(1)).reload<=0);
  await press('KeyY');const moving=await tick(6,'carbine-reload');
  assert(moving.label.includes('Reloading')&&moving.label.includes('Y'));
  const band=await tick(16,'carbine-mark');assert(band.ready);
  const bonus=await press('KeyY');assert.equal(bonus.clip,10);assert.equal(bonus.bonus,10);
  await mouse.down();const paid=await tick(2);await mouse.up();
  assert.equal(paid.bonus,9);await tick(3);await press('KeyY');await press('KeyY');
  const jam=await tick(3,'carbine-jam');assert(jam.jam>0&&jam.label.includes('Jammed'));
  assert.equal((await tick(120)).clip,10);
  return 'pointer lock, Y, 10/60, 0.8 s, perfect and jam, drag '+turn.toFixed(4)+' rad';
 });
 await test('controls','change the physical Reload key from Pause and return to play',async()=>{
  await begin({profile:'kbm'});await lock();
  await page.evaluate(()=>app.pauseGame());
  await page.locator('.pause-ctrl:visible').click({timeout:20000});
  await page.locator('.tb-ctrl-tab[data-tab="foot"]').click({timeout:20000});
  const slot=page.locator('.tb-slot[data-action="reload"][data-ctx="foot"][data-slot="a"]');
  await slot.waitFor({timeout:20000});await slot.scrollIntoViewIfNeeded();
  const cap=await slot.innerText();assert(cap.trim().length);
  if(cap.trim().startsWith('`'))assert(cap.includes('~'));
  await shot('controls-before');
  await slot.click();await kb.press('Digit7');
  await page.waitForFunction(()=>w.input.bindings.slots('reload').a==='Digit7',undefined,{timeout:10000});
  assert.equal((await slot.innerText()).trim(),'7');
  await shot('controls-after');
  await page.locator('.tb-ctrl-close').click();await page.locator('.pause-resume').click();
  await page.waitForFunction(()=>!app.pause.visible,{},{timeout:15000});
  await paint();await lock();
  const rest=await tick(5);
  assert(rest.lock&&Math.abs(rest.yaw)<.1&&Math.abs(rest.pitch)<.1);
  await mouse.down();await tick(2);await mouse.up();await tick(8);
  await press('Backquote');assert((await tick()).reload<=0);
  await press('Digit7');const reload=await tick(2,'reload-seven');
  assert(reload.label.includes('7')&&reload.reload>0);
  return cap.trim()+' to 7, stale key ignored and pointer locked again';
 });
 await test('keys','scope, two-hand keyboard, wound and manual recovery',async()=>{
  await begin({id:'gallery_musket',tint:0});await resize(704,432);
  const turn=await press('ArrowRight',15);assert(Math.abs(turn.yaw)>.05);
  await tick(60);
  await kb.down('Period');const scope=await tick(25,'musket-scope');
  assert(scope.scope&&!scope.gun&&scope.lens==='block'&&scope.view<39);
  const shot=await press('Slash',2);assert.equal(shot.clip,0);
  await kb.up('Period');await press('Period');await tick(5);
  assert(await page.evaluate(()=>w.player.hurt(1)));
  const danger=await tick(15,'musket-cover');
  assert(danger.gun&&!danger.scope&&danger.warning.includes('Take cover')&&danger.label.includes('Reloading'));
  assert(danger.tint.includes(', 0)'));
  const [a,b]=danger.bars;assert(a&&b&&a[3]<b[1]);
  const marker=await tick(42);assert(marker.ready);
  const bonus=await press('Backslash');assert.equal(bonus.bonus,1);
  assert.equal((await tick(205)).warning,'');assert.equal((await tick(1)).clip,1);
  return '704 × 432, arrow, Period, Slash and Backslash';
 });
 await test('cover','close cover and scoped lens',async()=>{
  await begin({id:'gallery_scope'});
  await page.evaluate(()=>{
   const p=w.player,f=w.ctx.firstPerson;
   p.teleport(p.pos.clone().set(0,.1,32.5));f.yaw=0;f.pitch=0;
  });
  const r=await tick(12,'rifle-wall');assert(r.gun&&r.cover!=null&&r.cover<.7&&r.blocked);
  await kb.down('Period');const scope=await tick(24,'rifle-wall-scope');assert(scope.scope&&scope.blocked);
  await press('Slash');await kb.up('Period');const stop=await tick(6);assert(!stop.shots.length);
  return 'front clearance '+r.cover.toFixed(2)+' m';
 });
 await test('gallery','historical, modern, future and legacy poses',async()=>{
  await begin();await resize(844,510);
  const icons=new Set();
  for(const id of [...guns,...old]){
   const base=await equip(id);const r=await tick(2,id);
   assert(r.ret&&r.gun&&!r.scope,id);
   assert(r.bars[2][0]>=0&&r.bars[2][2]<422,id+' overlaps hand');
   assert.equal(r.overlap.length,0,id+' HUD overlap');
   if(guns.includes(id)){assert(r.icon);icons.add(r.icon)}
   if(draws.includes(id)){
    await kb.down('Slash');const q=await tick(48,id+'-draw');await kb.up('Slash');await tick(3);
    assert(q.drawRing);
    if(id!=='champ_javelin_thrower')assert(q.draw<base.draw-.1);
   }
  }
  assert.equal(icons.size,guns.length);
  return guns.length+' gallery and '+old.length+' earlier grips';
 });
 await test('editor','author, save, reload and play a tuned stand',async()=>{
  await page.evaluate(async()=>{
   if(app.world)app.exitPlay();
   const e=app.editor,type='gear_gallery_pump';
   await e.registry.ensureFor({parts:[{type}]});
   const [placed]=e.addParts([{type,pos:[0,4,0],rot:0,yaw:0,scale:[1,1,1],props:{}}],'Place');
   e.setTool('select');e.setSelection([placed.id]);window.target=placed.id;e.ui.renderPanel();
  });
  const row=k=>'.tb-props .tb-row[data-key="'+k+'"]';
  const tab=page.locator(row('tuneShots')+' .tb-toggle');
  await tab.waitFor({timeout:18000});await tab.click();
  for(const [key,value] of [['shotCapacity','.5'],['shotClip','2'],['shotReload','.5'],['shotSpread','0'],['shotZoom','.5']]){
   const field=page.locator(row(key)+' input.tb-num');
   await field.waitFor({timeout:18000});await field.fill(value);await field.press('Enter');
   await page.waitForFunction(([k,v])=>app.store.get(target).props[k]===+v&&!app.editor.ui.panelRaf,[key,value],{timeout:14000});
  }
  await shot('editor');
  const props=await page.evaluate(()=>{
   const level=JSON.parse(JSON.stringify(app.store.toJSON()));
   app.store.load(level);return app.store.get(target).props;
  });
  const r=await begin({id:'gallery_pump',props});
  assert.equal(r.max,10);assert.equal(r.stock,10);
  await kb.down('Period');const q=await tick(16,'pump-scope');await kb.up('Period');assert(q.scope);
  return '10/10, scope';
 });
 await test('zones','author a zone lens and cross both boundaries',async()=>{
  await page.evaluate(async()=>{
   if(app.world)app.exitPlay();
   const e=app.editor,type='vw_view_zone';
   await e.registry.ensureFor({parts:[{type}]});
   const [part]=e.addParts([{type,pos:[0,0,-4],yaw:0,rot:0,scale:[1,1,1],props:{view:'first'}}],'Place');
   e.setTool('select');e.setSelection([part.id]);window.target=part.id;e.ui.renderPanel();
  });
  const row=k=>'.tb-props .tb-row[data-key="'+k+'"]';
  const toggle=page.locator(row('customLens')+' .tb-toggle');
  await toggle.waitFor({timeout:18000});await toggle.click();
  const field=page.locator(row('fov')+' input.tb-num');
  await field.waitFor({timeout:18000});await field.fill('58');await field.press('Enter');
  await page.waitForFunction(()=>app.store.get(target).props.fov===58&&!app.editor.ui.panelRaf,undefined,{timeout:14000});
  await shot('zone-editor');
  await page.evaluate(async()=>{
   const reg=app.editor.registry;
   app.store.load(JSON.parse(JSON.stringify(app.store.toJSON())));
   const zone=structuredClone(app.store.get(target));
   const level=await reg.showcaseLevel('meadow:range');
   level.ext.view={preset:'free'};
   level.parts=level.parts.filter(p=>!p.type.startsWith('enemy_')&&!p.type.startsWith('gear_'));
   level.parts.push(zone,{type:'gear_realm_longbow',id:'fixture',pos:[0,.05,-4],scale:[1,1,1],yaw:0,rot:0,props:{}});
   await reg.ensureFor(level);app.enterPlay({level});window.w=app.world;w.input.bindings.reset('keys');
  });
  await resize(704,432);
  const active=await tick(75,'zone-entry');
  assert(active.fp&&active.gun&&Math.abs(active.view-58)<.1&&active.bars[2][2]<352);
  await page.evaluate(()=>w.player.teleport([0,.1,9],.74));const outside=await tick(75,'zone-exit');
  assert(!outside.fp&&!outside.gun&&outside.bars[2][0]>352);
  await page.evaluate(()=>w.player.teleport([0,.1,-4],.14));const again=await tick(75,'zone-return');
  assert(again.fp&&again.gun&&Math.abs(again.view-58)<.1&&again.bars[2][2]<352);
  return '58° first, free, first with matching HUD';
 });
 if(process.argv.includes('--all-grips')||only.includes('palms')){
  await test('palms','every handheld in a rendered first-person game',async()=>{
   const {registry}=await engine();await registry.ensureAll();
   const {allWeapons}=await import('../../src/systems/api.js');
   const ids=allWeapons().filter(d=>d.slot!=='back').map(d=>d.id).sort();
   assert(ids.length>0);
   await begin();await resize(600,376);
   await page.evaluate(async ids=>{
    await app.editor.registry.ensureFor({parts:ids.map(id=>({type:'gear_'+id}))});
   },ids);
   for(let first=0;first<ids.length;first+=16){
    const sheet=await page.evaluate(({batch,save})=>{
     const el=document.createElement('canvas'),ctx=el.getContext('2d');
     el.width=1280;el.height=344*Math.ceil(batch.length/4);
     const eq=w.ctx.equipment,scene=app.renderer.domElement;
     ctx.fillStyle='#172030';ctx.fillRect(0,0,el.width,el.height);
     ctx.fillStyle='white';ctx.font='14px monospace';
     for(const [i,id] of batch.entries()){
      for(const prev of [...eq.list])eq.remove(prev);
      if(!eq.give(id))throw Error('equip '+id);
      app.hud.clearToasts();
      const r=advance(10,true);
      if(r.error||!r.gun||!r.fp||r.id!==id)throw Error('view '+id);
      // Copy the lower right, with 20 px beyond the centre crosshair.
      // Read the live drawing buffer during the same animation frame.
      const x=(i%4)*320,y=Math.floor(i/4)*344;
      ctx.drawImage(scene,scene.width*280/600,scene.height*56/376,scene.width*320/600,scene.height*320/376,x,y,320,320);
      ctx.fillText(id,x+6,y+337);
     }
     return save?el.toDataURL().split(',')[1]:null;
    },{batch:ids.slice(first,first+16),save:!!out});
    if(sheet)writeFileSync(join(out,'hands-'+String(first/16+1).padStart(2,'0')+'.png'),Buffer.from(sheet,'base64'));
   }
   return ids.length+' rendered';
  });
 }
 await test('route','import and complete the three-era course',async()=>{
  await page.evaluate(()=>{
   if(app.world)app.exitPlay();
   window.__tbShare.openImport();
  });
  const picker=page.waitForEvent('filechooser');
  await page.locator('.tbs-dialog [data-act="open-file"]').click();
  await (await picker).setFiles(share);
  const card=page.locator('.tbs-card[data-kind="level"]');
  await card.waitFor({state:'visible'});assert((await card.innerText()).includes(title));await shot('import');
  await page.locator('.tbs-dialog [data-act="play"]').click();
  await page.waitForFunction(()=>window.app?.world?.player&&app.mode==='play');
  const course=await page.evaluate(keys=>{
   window.w=app.world;w.input.bindings.reset('keys');
   window.pulses=[];
   for(const name of keys)for(const key of ['Gate','Stock','Bell']){
    const ch=name+key;
    w.signals.on(ch,on=>{if(on)pulses.push(ch)});
   }
   return w.level.name;
  },stations.map(s=>s.name));
  assert.equal(course,title);
  let state;
  const labels=['entry','Copper-align','Copper-1','Willow-end','Willow-1','Aurora-2','Aurora-timing','Aurora-3','Aurora-end'];
  for(const [key,n,label] of tourRoute()){
   if(key)await kb.down(key);
   state=await tick(n,labels.includes(label)?'route-'+label:undefined);
   if(key)await kb.up(key);
   if(label==='Aurora-timing')assert.equal(state.bonus,2);
   assert(!state.wound);
  }
  const signals=await page.evaluate(()=>pulses);
  assert(state.finish&&state.fp);assert.equal(state.coins,27);
  assert.equal(signals.length,9);assert.equal(new Set(signals).size,9);
  return '27 coins, six timed shots, nine channels and goal';
 });
 console.log(total-fails.length,'of',total,'groups passed,',errors.length,'errors,',external.length,'external requests');
 assert(total>0,'choose an existing --only group');
 if(fails.length||errors.length||external.length)process.exitCode=1;
}finally{await b.close()}
