// Tests the single-file export with networking disabled. Uses real Chromium
// key and mouse events, with deterministic simulation steps between events.
// Run node dev/qa/host42_browser.mjs [--file ../Toybox-Builder.html] [--out DIR].
import {puppeteer,opt} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const out=opt('out',null),path=opt('file','../Toybox-Builder.html');
if(out)mkdirSync(out,{recursive:true});
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:200000,
 args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[],failures=[];let count=0;
try{
 const p=await b.newPage();
 p.on('pageerror',e=>{console.error(e.stack?.slice(0,220));errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))});
 await p.setOfflineMode(true);
 const resize=async(width=1092,height=684)=>{
  await p.setViewport({width,height});await p.evaluate(()=>app.resize());
 };
 await p.setViewport({width:1092,height:684});
 await p.goto(pathToFileURL(path).href+'?notitle',{timeout:120000});
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:120000});
 await p.keyboard.press('Escape');
 await p.evaluate(async()=>{
  app.renderer.setAnimationLoop(null);app.renderer.setPixelRatio(1);app.renderer.shadowMap.enabled=false;
  await app.loadPlay();
  window.__level=async({type='enemy_knight',first=true,props={},gear=true,view={}}={})=>{
   if(app.world)app.exitPlay();
   const reg=app.editor.registry,level=await reg.showcaseLevel('meadow:range');
   level.ext.view={possession:true,preset:first?'first':'free',injury:true,recovery:3,...view};
   level.parts=level.parts.filter(p=>(gear&&p.type==='gear_gallery_carbine')||(!p.type.startsWith('gear_')&&!p.type.startsWith('enemy_')));
   if(type)level.parts.push({type,id:'guest',pos:[0,.1,-.6],scale:[1,1,1],yaw:0,rot:0,props:{swoop:false,radius:0,focus:.6,...props}});
   await reg.ensureFor(level);
   app.enterPlay({level});window.w=app.world;
   w.input.bindings.reset('auto');
  };
  window.__advance=(n,render)=>{
   for(let j=0;j<n;j++)w.update(1/60);
   const h=app.hud,f=w.ctx.firstPerson,b=w.borrow,e=w.ctx.equipment;
   h.update(.06);h.layout?.relayout();
   if(render)app.renderer.render(app.scene,app.camera);
   const card=h.formCard,pos=card.getBoundingClientRect(),ret=h.el.querySelector('.hx-reticle');
   return {type:b?.host?.part.type||null,eye:f.active,hands:f.hands?.kind||'',card:card.hidden?'':card.innerText,
    xy:[pos.left,pos.top,pos.right,pos.bottom],overlap:h.layout?.overlaps(),pad:w.input.family,
    lock:w.input.pointerLocked,clip:e?.clip(e.active),yaw:f.yaw,stage:b?.stage,guard:b?.guard,
    hp:w.game.hearts,warning:h.injury.style.display==='none'?'':h.warning.innerText,tint:h.injury.style.boxShadow,
    scope:f.scoped,lens:h.scopeLens.style.display,ret:ret?.classList?.contains('show'),focus:b?.focus,
    shot:w.entities.filter(x=>x.isProjectile&&x.owner===w.player).map(x=>x.part.type),
    reload:h.reloadCue.style.display==='none'?'':h.reloadCue.innerText,
    pos:w.player.pos.toArray(),held:w.input.attack.held,gun:!!f.gun?.visible};
  };
 });
 const save=async name=>{if(out)await p.screenshot({path:join(out,name+'.png')})};
 const tick=async(n=1,file)=>{
  const r=await p.evaluate(({n,file})=>__advance(n,file),{n,file});
  if(file)await save(file);
  return r;
 };
 const kb=p.keyboard;
 const begin=async(o={})=>{
  await p.evaluate(o=>__level(o),o);
  return tick(6);
 };
 const lock=async()=>{
  if(!await p.evaluate(()=>w.input.pointerLocked)){
   await p.mouse.click(500,290);
   await p.waitForFunction(()=>w.input.pointerLocked,{timeout:8000});
  }
 };
 const chord=async(action='e')=>{
  await kb.down('ShiftLeft');await kb.press(action);await kb.up('ShiftLeft');
  return tick(18);
 };
 const verifyCard=async(r,type)=>{
  assert.equal(r.type,type);assert.ok(r.card.includes('Hop out'));
  assert.deepEqual(r.overlap,[]);
  const [l,t,x,y]=r.xy,{width,height}=p.viewport();
  assert.ok(l>=0&&t>=0&&x<=width&&y<=height,'card outside viewport '+r.xy);
 };
 async function test(name,fn){
  count++;
  try{const info=await fn();console.log('PASS',name,info||'')}
  catch(err){
   console.error('FAIL',name,err.stack?.slice(0,750));failures.push(name);
   console.error(await p.evaluate(()=>[window.__tbKeys?.debug?.().trace.slice(-5),window.w?.input?.pointerLocked,app.pause?.visible,app.mode,
    window.partId&&app.store.get(partId)?.props,app.editor.ui.panelRaf]));
   await save('failed-'+count);
   await kb.up('ShiftLeft');await kb.up('w');await kb.up('q');
   for(const button of ['left','right'])await p.mouse.up({button}).catch(()=>{});
  }
 }
 await test('Sniper Nest scope, charge and release',async()=>{
  const start=await begin({type:'watch_nest'});assert.ok(start.gun);
  await lock();
  const r=await chord();await verifyCard(r,'watch_nest');
  assert.ok(!r.gun&&r.eye&&r.hands==='sight'&&r.ret&&r.card.includes('LMB'));
  await tick(2,'sentry');
  await p.mouse.down();
  const charged=await tick(45,'scope');
  assert.ok(charged.focus===1&&charged.scope&&charged.lens==='block'&&charged.card.includes('Pierce'));
  await p.mouse.up();
  const fired=await tick(1);assert.ok(fired.shot.includes('borrow_lance')&&!fired.scope);
  await kb.press('e');const end=await tick(20,'return');
  assert.ok(!end.type&&end.eye&&end.gun&&end.clip===start.clip);
  return 'pointer lock, visible reticle, one piercing shot, retained clip '+end.clip;
 });
 await test('Knight shield, combo, injury, rebind and ownership',async()=>{
  const initial=await begin({view:{tint:0}});await lock();
  const r=await chord();await verifyCard(r,'enemy_knight');
  await tick(7,'knight');
  await kb.down('ShiftLeft');const guard=await tick(4,'parry');await kb.up('ShiftLeft');
  assert.ok(guard.guard>0);
  await tick(35);
  await p.mouse.down({button:'right'});const special=await tick(6,'riposte');await p.mouse.up({button:'right'});
  assert.ok(special.stage>0&&special.card.includes('Riposte'));
  await tick(126);assert.ok(await p.evaluate(()=>w.player.hurt(1)));
  const hurt=await tick(2,'injury');assert.ok(hurt.warning.includes('Take cover')&&hurt.tint.includes(', 0)'));
  await p.evaluate(()=>w.game.heal());assert.equal((await tick(15)).warning,'');
  assert.ok(await p.evaluate(()=>w.input.bindings.assign('action','KeyY',{slot:'a',context:'foot'}).ok));
  const custom=await tick(1);assert.ok(custom.card.includes('Y'));
  await kb.press('e');assert.ok((await tick(2)).type);
  await p.mouse.down();await kb.down('q');await tick(6);await kb.press('y');
  const dropped=await tick(46);await p.mouse.up();await kb.up('q');await tick(4);
  assert.ok(!dropped.type&&!dropped.held&&dropped.gun&&dropped.clip===initial.clip);
  await p.mouse.down();const next=await tick(2);await p.mouse.up();
  assert.equal(next.clip,initial.clip-1);
  return 'zero-tint text warning, Y exit, no extra rounds';
 });
 await test('Two hands on keys, narrow layout, flight and signature',async()=>{
  await begin({type:'enemy_flyer',gear:false});
  await p.evaluate(()=>w.input.bindings.setProfile('keys'));
  await resize(704,432);
  assert.ok(await p.evaluate(()=>!document.querySelector('.tb-smallscreen')?.offsetHeight),'editor banner during play');
  const r=await chord('Enter');await verifyCard(r,'enemy_flyer');
  assert.ok(r.card.includes('Enter')&&r.card.includes('Rise')&&r.card.includes('/'));
  const overlap=await p.evaluate(()=>{
   // Generic layout QA permits temporary announcements over other widgets.
   // Check the host's name explicitly, including the profile change toast.
   app.hud.toast('Showing two-hands key prompts');
   app.hud.layout.relayout();
   return app.hud.layout.overlaps(0,[]).filter(o=>o.a==='eye-host'||o.b==='eye-host');
  });
  assert.deepEqual(overlap,[]);
  await kb.down('Space');await kb.down('ArrowRight');const rise=await tick(16,'flight');
  await kb.up('Space');await kb.up('ArrowRight');
  assert.ok(rise.pos[1]>r.pos[1]+.9&&Math.abs(rise.yaw-r.yaw)>.1);
  await kb.press('.');const combo=await tick(4);assert.ok(combo.stage>0);
  await kb.press('Enter');assert.ok(!(await tick(5)).type);
  await resize();return '704 × 432, Enter, right arrow, Space, period';
 });
 await test('third-person halo and capture prompt',async()=>{
  await resize();await begin({type:'enemy_mole',gear:false,first:false});
  await kb.down('ShiftLeft');await tick(2);
  const label=await p.evaluate(()=>app.hud.hostCard.invite.innerText);assert.ok(label.includes('Diggle'));
  await kb.press('e');await kb.up('ShiftLeft');
  const r=await tick(20,'diggle');await verifyCard(r,'enemy_mole');
  assert.ok(!r.eye&&!r.hands&&await p.evaluate(()=>w.borrow.ring.visible));
  return label.trim().replaceAll('\n',' ');
 });
 await test('Popgun Park reload and timed recovery',async()=>{
  const initial=await begin({type:null});await lock();
  assert.ok(initial.clip>0&&initial.gun&&initial.eye);
  await p.mouse.down();const r=await tick(5);await p.mouse.up();assert.ok(r.clip<initial.clip);
  assert.ok(await p.evaluate(()=>w.player.loadout._startReload(w.ctx.equipment.activeRec)));
  const reloading=await tick(12,'reload');assert.ok(reloading.reload);
  const loaded=await tick(150);assert.ok(!loaded.reload&&loaded.clip===initial.clip);
  await p.evaluate(()=>w.player.hurt(1));const hurt=await tick(2);
  assert.ok(hurt.warning.includes('3s'));const safe=await tick(179);assert.ok(!safe.warning&&safe.hp===initial.hp);
  return reloading.reload;
 });
 await test('first-person grip gallery',async()=>{
  await resize(934,600);
  const kinds={enemy_shell:'wheels',enemy_walker:'paws',enemy_crab:'claws',enemy_spiky:'spines',
   enemy_boomerang:'discs',enemy_turret:'barrel',enemy_jelly:'orb'};
  for(const [type,kind] of Object.entries(kinds)){
   await begin({type,gear:false});
   const r=await chord();await verifyCard(r,type);
   assert.ok(r.eye&&r.hands===kind&&r.ret,type+' grip '+r.hands);
   await tick(5,kind);
   await kb.press('e');assert.equal((await tick(2)).type,null);
  }
  await resize();
  return Object.values(kinds).join(', ');
 });
 await test('editor and saved level replay',async()=>{
  await p.evaluate(async()=>{
   app.exitPlay();const e=app.editor,type='enemy_walker';
   await e.registry.ensureFor({parts:[{type}]});
   const [placed]=e.addParts([{type,pos:[0,4,0],rot:0,yaw:0,scale:[1,1,1],props:{}}],'Place');
   e.setTool('select');e.setSelection([placed.id]);window.partId=placed.id;
   e.ui.renderPanel();
  });
  const root='.tb-xsec[data-sec="behaviour"]';
  const panel=await p.evaluate(()=>[app.editor.def('enemy_walker').category,...[...app.editor.ui.propsScroll.querySelectorAll('.tb-xsec')].map(x=>x.dataset.sec)]);
  assert.ok(panel.includes('behaviour'),JSON.stringify(panel));
  await p.waitForSelector(root+' .tb-xsec-h',{timeout:60000});
  await p.evaluate(s=>{if(!document.querySelector(s+'.open'))document.querySelector(s+' .tb-xsec-h').click();app.editor.ui.renderPanel()},root);
  await p.waitForSelector(root+' select');
  await p.evaluate(s=>{
   const field=[...document.querySelectorAll(s+' select')].find(x=>[...x.options].some(o=>o.textContent==='Swoop'));
   field.selectedIndex=[...field.options].findIndex(o=>o.textContent==='Swoop');
   field.dispatchEvent(new Event('change',{bubbles:true}));
   app.editor.ui.renderPanel();
  },root);
  const open=()=>p.evaluate(s=>{
   const panel=[...document.querySelectorAll(s+' details')].find(d=>d.querySelector('summary')?.textContent==='While borrowed');
   panel.open=true;panel.scrollIntoView({block:'center'});
  },root);
  await p.waitForFunction(()=>app.store.get(partId).props.$form==='flit'&&!app.editor.ui.panelRaf,{timeout:90000});
  await open();const ctrl=root+' details input.tb-num';
  await p.waitForSelector(ctrl,{visible:true});
  // Triple-click can leave the caret after the original value while
  // the panel scrolls. Select exactly the text we're about to replace.
  await p.$eval(ctrl,x=>{x.focus();x.select()});
  await kb.type('1.45');assert.equal(await p.$eval(ctrl,x=>x.value),'1.45');await kb.press('Enter');
  await p.waitForFunction(()=>app.store.get(partId).props.$borrow?.pace===1.45&&!app.editor.ui.panelRaf,{timeout:90000});
  await open();await p.$eval(root+' details .tb-toggle',x=>x.click());
  await p.waitForFunction(()=>app.store.get(partId).props.$borrow?.signature===false&&!app.editor.ui.panelRaf,{timeout:90000});
  await open();await save('tuning');
  const saved=await p.evaluate(()=>{
   const text=JSON.stringify(app.store.toJSON());const level=JSON.parse(text);
   const value=level.parts.find(a=>a.id===partId).props;
   app.store.load(level);return app.store.get(partId).props;
  });
  assert.equal(saved.$form,'flit');assert.equal(saved.$borrow.pace,1.45);assert.equal(saved.$borrow.signature,false);
  await begin({type:'enemy_walker',props:saved,gear:false});
  const r=await chord();await verifyCard(r,'enemy_walker');
  assert.ok(r.card.includes('Rise')&&!r.card.includes('RMB')&&await p.evaluate(()=>w.borrow.pace===1.45));
  return 'walker uses flight, pace 1.45, Aim removed';
 });
 console.log('offline browser',count-failures.length,'passed of',count,'page or console errors',errors.length);
 if(errors.length)console.log(errors.slice(0,5));
 if(failures.length||errors.length)process.exitCode=1;
}finally{await b.close()}
