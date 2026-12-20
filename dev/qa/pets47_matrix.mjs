// Isolated offline browser exercise. Run under xvfb-run for a real window,
// e.g. xvfb-run -a -s "-screen 0 2160x1400x24" node dev/qa/pets47_matrix.mjs --browser firefox
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {heavySlot,opt} from './lib.mjs';
import {buildGame} from '../../src/games/palbound/index.js';
import {createBindings} from '../../src/input/Bindings.js';
import {STORAGE_KEYS} from '../../src/core/constants.js';
import {MOVE_LIST} from '../../src/kits/battle/engine/index.js';
const {chromium,firefox}=createRequire(import.meta.url)('playwright');
const family=opt('browser','firefox');
const ff=family==='firefox';
assert.ok(['firefox','chromium'].includes(family));
const out=join(process.env.PETS_SHOTS||'../pets47-shots',family);
mkdirSync(out,{recursive:true});
const url=pathToFileURL(process.env.PETS_FILE||'../Toybox-Builder.html').href+'?notitle';
const lab=buildGame({makeGame:g=>g}).levels.lab;
const long=MOVE_LIST.slice().sort((a,b)=>b.name.length-a.name.length)[0];
const pad=(type,pos,scale=[1,1,1])=>({id:type,type,scale,rot:0,yaw:0,pos,props:{}});
const bare={version:1,name:'First walk',settings:{sky:'day',killY:-20},parts:[
  pad('start',[0,.03,0]),pad('block',[0,-1,0],[16,1,16]),pad('bt_starter',[0,0,-3])
]};
const allSizes=[[800,600],[1280,720],[1920,1080]];
let sizes=allSizes;
const errors=[],requests=[],findings=[];
const check=(ok,msg)=>{if(!ok){findings.push(msg);console.error('CHECK',msg)}};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let p,scale,tag,measuredDPR;
const shot=async name=>{
  await p.evaluate(()=>stepWorld(3));
  await p.screenshot({path:join(out,tag+'-'+name+'.jpg'),type:'jpeg',quality:86,timeout:90000});
};
const animation=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const stab=async()=>{await animation();await wait(155)};
const key=async key=>{await p.keyboard.press(key);await animation()};
const visible=selector=>p.waitForSelector(selector,{state:'visible',timeout:35000});
const hidden=selector=>p.waitForSelector(selector,{state:'hidden',timeout:35000});
const until=(fn,time=45000)=>p.waitForFunction(fn,null,{timeout:time,polling:95});
const main=async()=>{
  await until(()=>window.B?.hud.pending?.spec?.kind==='main' && document.querySelector('.btl-menu .fight'));
  await stab();
};
async function profileAt(zoom,[width,height]=[1280,720]) {
  // Each run owns a fresh browser profile. Attempt the actual browser's
  // default page zoom, then measure it before claiming that coverage.
  const dir=mkdtempSync(join(tmpdir(),'toybox-matrix-'));
  const browser=ff?firefox:chromium;
  const config=ff?
    {firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.disabled':false,'browser.zoom.full':true,
      'toolkit.zoomManager.zoomValues':'0.5,0.75,1.0,1.1,1.25,1.5,2.0'}}:
    {headless:!process.env.CHROMIUM_EXE,executablePath:process.env.CHROMIUM_EXE,
      args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-gpu-compositing']};
  if(zoom!==1){
    if(ff){
      // A global preference is the same one changed by Settings → Default Zoom.
      const process=spawnSync('python3',['-c',
        'import sqlite3,sys\nc=sqlite3.connect(sys.argv[1]);c.executescript("""'+
        'CREATE TABLE groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL);'+
        'CREATE TABLE settings (id INTEGER PRIMARY KEY, name TEXT NOT NULL);'+
        'CREATE TABLE prefs (id INTEGER PRIMARY KEY, groupID INTEGER REFERENCES groups(id), settingID INTEGER NOT NULL REFERENCES settings(id), value BLOB, timestamp INTEGER NOT NULL DEFAULT 0);'+
        'CREATE INDEX groups_idx ON groups (name); CREATE INDEX settings_idx ON settings (name);'+
        'CREATE INDEX prefs_idx ON prefs (timestamp,groupID,settingID);'+
        "INSERT INTO settings(id,name) VALUES(1,'browser.content.full-zoom');"+
        'INSERT INTO prefs(groupID,settingID,value) VALUES(NULL,1,'+zoom+'); PRAGMA user_version=4;""");c.commit();c.close()',
        join(dir,'content-prefs.sqlite')]);
      if(process.status)console.log('No default Zoom profile',String(process.stderr).slice(0,170));
    }else{
      mkdirSync(join(dir,'Default'));
      writeFileSync(join(dir,'Default/Preferences'),JSON.stringify({
        partition:{default_zoom_level:{x:Math.log(zoom)/Math.log(1.2)}}}));
    }
  }
  const options={headless:false,offline:true,viewport:{width,height},deviceScaleFactor:1,...config};
  console.log('Launching',family,zoom,options.headless?'bundled browser':'private desktop');
  let ctx=await browser.launchPersistentContext(dir,options);
  ctx.setDefaultNavigationTimeout(90000);ctx.setDefaultTimeout(90000);
  p=ctx.pages()[0]||await ctx.newPage();
  const calibration=join(dir,'size.html');
  writeFileSync(calibration,'<!doctype html><title>Browser size</title>Zoom test');
  await p.goto(pathToFileURL(calibration).href,{waitUntil:'load'});
  await wait(350);
  const read=async()=>{
    const dimensions=await p.evaluate(()=>({css:[innerWidth,innerHeight],ratio:devicePixelRatio}));
    const frame=await p.screenshot({type:'png'});
    return {...dimensions,pixels:[frame.readUInt32BE(16),frame.readUInt32BE(20)]};
  };
  const zoomed=info=>info.pixels[0]===width && info.pixels[1]===height &&
    Math.abs(info.css[0]*zoom-width)<=2 && Math.abs(info.css[1]*zoom-height)<=2;
  let props=await read();
  console.log('Initial browser scale',family,zoom,props);
  if(zoom!==1 && !zoomed(props)){
    await p.keyboard.press('Control+=');
    await p.keyboard.press('Control+=');
    await wait(500);
    props=await read();console.log('After browser shortcuts',props);
  }
  scale=1;
  const faithful=zoomed(props);
  measuredDPR=faithful?props.ratio:zoom;
  if(faithful && Math.abs(measuredDPR-zoom)>.025)
    console.log('Measured CSS-to-capture zoom with driver-reported DPR',measuredDPR);
  if(!faithful){
    console.log('Using equivalent smaller CSS viewport and DPR. This is not a native browser zoom result.');
    await ctx.close();
    const spare=mkdtempSync(join(dir,'temporary-'));
    ctx=await browser.launchPersistentContext(spare,{...options,deviceScaleFactor:zoom});
    p=ctx.pages()[0]||await ctx.newPage();
    scale=zoom;
  }
  return {ctx,dir,faithful};
}
async function resize(w,h,zoom){
  // Native Firefox default zoom changes innerWidth, but Playwright's
  // live viewport request waits for the unscaled CSS width indefinitely.
  // Those profiles start at the exact target size. Keep the real resize
  // exercise in plain Firefox and in both Chromium profiles.
  if(ff && zoom!==1 && scale===1){
    assert.deepEqual(p.viewportSize(),{width:w,height:h});
  }else await p.setViewportSize({width:Math.round(w/scale),height:Math.round(h/scale)});
  await stab();await p.evaluate(()=>{
    const prompt=document.querySelector('.tb-smallscreen button');
    if(prompt?.offsetWidth)throw Error('Editor hint covers play controls');
    stepWorld(28,false);
  });
  const metrics=await p.evaluate(()=>({w:innerWidth,h:innerHeight,dpr:devicePixelRatio}));
  console.log(tag,w,h,metrics);
  check(Math.abs(metrics.dpr-measuredDPR)<.025,tag+' measured pixel ratio at '+w);
  check(Math.abs(metrics.w*zoom-w)<2 && Math.abs(metrics.h*zoom-h)<2,tag+' measured viewport at '+w);
}
async function boot(level) {
  p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message.slice(0,220))});
  p.on('console',m=>{if(m.type()==='error'){console.error('CONSOLE',m.text().slice(0,220));errors.push(m.text())}});
  p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url().slice(0,130))});
  p.setDefaultTimeout(45000);p.setDefaultNavigationTimeout(160000);
  // Enter play with a saved keyboard scheme. Changing a locked mouse
  // session to keyboard under the first render also exits pointer lock.
  const saved=createBindings({profile:'keysIJKL'});
  assert.ok(saved.assign('action','KeyV',{context:'foot',slot:'a',mode:'swap'}).ok);
  await p.addInitScript(([key,value])=>localStorage.setItem(key,value),[STORAGE_KEYS.controls,JSON.stringify(saved)]);
  await p.goto(url,{waitUntil:'domcontentloaded'});await p.bringToFront();
  await until(()=>!!window.app?.editor,150000);
  console.log('Loaded editor',tag,level.name);
  await p.keyboard.press('Escape');
  await p.evaluate(async level=>{
    for(const el of document.querySelectorAll('button'))if(el.textContent.trim()==='Got it, just build')el.click();
    const notice=document.querySelector('.tb-smallscreen button');if(notice?.offsetWidth)notice.click();
    window.changes47=[];
    for(const name of ['blur','focus','visibilitychange','pointerlockchange'])
      window.addEventListener(name,()=>changes47.push([name,document.hidden,app.pause?.visible]),true);
    app.renderer.setAnimationLoop(null);await app.loadPlay();
    await app.editor.registry.ensureFor(level);
    app.enterPlay({level});
    window.stepWorld=(n,paint=true)=>{
      const w=app.world;
      for(let i=0;i<n;i++)w.update(1/60);
      if(paint){app.hud.update(1/60);app.env.update(1/60,w.player.pos);app.renderer.render(app.scene,app.camera)}
    };
  },level);
  await until(()=>!!app.world&&!app._playWait&&!app._travelWait,120000);
  await p.evaluate(()=>{
    window.W=app.world;
    window.B=W.ctx.kits.battle;
    window.tickBattle=setInterval(()=>{if(B.active)W.update(1/30)},34);
    stepWorld(60);
    const controls=W.input.bindings;
    if(controls.profile!=='keysIJKL'||!controls.codesFor('action','foot').includes('KeyV'))
      throw Error('Missing saved keyboard bindings');
  });
  await p.bringToFront();await stab();
  const state=await p.evaluate(()=>({paused:app.pause.visible,changes:changes47,focus:document.hasFocus()}));
  console.log('Initial play focus',tag,state);
  if(state.paused){
    await key('Escape');await until(()=>!app.pause.visible);
    await p.evaluate(()=>stepWorld(5,false));
    console.log('Resumed first-frame focus pause');
  }
}
async function interact(){
  await p.evaluate(()=>{
    window.pressed47=new Promise(resolve=>{
      window.addEventListener('keydown',()=>setTimeout(()=>{stepWorld(3,false);resolve(true)},0),{once:true,capture:true});
      setTimeout(()=>resolve(false),6000);
    });
  });
  await p.keyboard.down('v');assert.ok(await p.evaluate(()=>pressed47),'V reached game');
  await p.keyboard.up('v');await p.evaluate(()=>stepWorld(5,false));await stab();
  const state=await p.evaluate(()=>({pause:app.pause.visible,changes:changes47,focus:document.hasFocus(),
    panel:!!document.querySelector('.bts-starters'),near:W.ctx._npcHub?.near?.part?.type,enabled:W.input.enabled}));
  console.log('Remapped interact',tag,state);
  assert.ok(!state.pause,'Interact must not enter Pause');
}
async function firstWalk(level) {
  const heights=await p.evaluate(()=>{
    const s=W.ctx.scene||W.ctx.root, previews=[];
    s.traverse(o=>{if(o.name==='battle-starter-preview')previews.push(o.position.y)});
    const a=[...B.reg.starter][0];
    W.player.teleport([a.pos.x,a.pos.y+.05,a.pos.z+2],Math.PI);
    stepWorld(36);
    return {y:a.pos.y,previews};
  });
  assert.equal(heights.previews.length,3);
  for(const h of heights.previews)assert.ok(Math.abs(h-heights.y-1.03)<.02);
  await interact();await visible('.bts-starters');
  await key('Escape');await hidden('.bts');
  await p.evaluate(()=>stepWorld(42,false));await interact();await visible('.bts-starters');
  await key('l');await stab();await key('Enter');await stab();
  assert.match(await p.locator('.bts-starters .sel').innerText(),/Heximp/);
  await shot('confirm');await key('Enter');await hidden('.bts');
  const state=await p.evaluate(()=>{
    const root=W.ctx.scene||W.ctx.root, a=[...B.reg.starter][0];
    stepWorld(4,false);
    const walk=()=>root.getObjectByName('battle-companion');
    const first=walk()?.position.clone();
    stepWorld(65);
    return {party:B.store.party.map(p=>p.species),closed:a.closed,preview:!!root.getObjectByName('battle-starter-preview'),
      hop:first?.distanceTo(walk()?.position)||0,visible:walk()?.visible,uid:walk()?.userData?.walkUid===B.store.party[0]?.uid};
  });
  console.log(level.name,'starter',state);
  assert.deepEqual(state.party,['heximp']);
  check(state.closed && !state.preview && state.hop>.35 && state.visible && state.uid,level.name+' single walker after an animated hop');
  await shot('first-walk');
}
async function layout(kind,width,withPets=false) {
  const report=await p.evaluate(withPets=>{
    const menu=document.querySelector('.btl-menu'),grid=menu.querySelector('.btl-grid');
    const visible=el=>el.offsetWidth && el.offsetHeight;
    const buttons=[...menu.querySelectorAll('button')].filter(visible);
    const keys=buttons.filter(b=>!b.disabled&&b.dataset.n).map(b=>b.dataset.n);
    const rect=b=>b.getBoundingClientRect();
    const hit=(a,b)=>a.left<b.right-1 && a.right>b.left+1 && a.top<b.bottom-1 && a.bottom>b.top+1;
    const clip=buttons.filter(b=>b.scrollWidth>b.clientWidth+2||rect(b).left<-1||rect(b).right>innerWidth+1).map(b=>b.innerText.slice(0,50));
    const collision=buttons.some((b,i)=>buttons.slice(i+1).some(o=>hit(rect(b),rect(o))));
    const focus=document.activeElement;
    const focused=!!focus && menu.contains(focus) && !focus.disabled &&
      (!grid.contains(focus)||hit(rect(focus),rect(grid)));
    const readable=focused && (!grid.contains(focus) || rect(focus).height>rect(grid).height ||
      rect(focus).top>=rect(grid).top-1 && rect(focus).bottom<=rect(grid).bottom+1);
    const clickable=b=>{
      const r=rect(b),target=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
      return b.contains(target);
    };
    const allOnScreen=buttons.every(b=>!grid.contains(b)||rect(b).top>=rect(grid).top-2&&rect(b).bottom<=rect(grid).bottom+2);
    const plates=[...document.querySelectorAll('.btl-plate')];
    const metrics=[];
    if(withPets){
      const stage=B.stage;
      app.camera.updateMatrixWorld();
      for(const [i,pet] of stage.pets.entries()){
        if(!pet?.m?.visible)continue;
        const point=pet.m.position.clone().addScalar(0);
        point.y+=pet.h*.52;
        point.project(app.camera);
        const x=(1+point.x)*innerWidth*.5,y=(1-point.y)*innerHeight*.5;
        const box={left:x-4,top:y-4,right:x+4,bottom:y+4};
        metrics.push({x:Math.round(x),y:Math.round(y),shown:x>0&&x<innerWidth&&y>0&&
          y<rect(menu.parentNode).top && !plates.some(p=>hit(box,rect(p)))});
      }
    }
    return {label:menu.getAttribute('aria-label'),clip,collision,focused,readable,allOnScreen,
      pointer:getComputedStyle(menu).pointerEvents!=='none' && !app.pause.visible &&
        (!focused||clickable(focus)) && (!withPets || buttons.filter(b=>!b.disabled).every(clickable)),
      grid:[grid.clientHeight,grid.scrollHeight],keys,focus:focus?.innerText?.slice(0,28),metrics,
      hudOverlap:[...document.querySelectorAll('#ui>.rpg-hud,#ui>.hud')].some(visible),
      status:plates.map(b=>b.innerText.replaceAll('\n',' ').slice(0,90)),
      last:document.querySelector('.btl-log p:last-child')?.textContent};
  },withPets);
  console.log(kind,width,JSON.stringify(report));
  const t=tag+' '+kind+' '+width;
  check(!report.clip.length&&!report.collision,t+' decision targets fit and stay apart');
  check(report.focused && report.readable,t+' reachable visible focus');
  check(report.pointer,t+' answerable by mouse');
  check(report.keys.length===new Set(report.keys).size,t+' no duplicate quick keys');
  check(!report.hudOverlap,t+' no overlapping HUD');
  check(!!report.last,t+' latest outcome');
  if(withPets){
    check(report.allOnScreen,t+' every main command fits');
    check(report.metrics.length===2 && report.metrics.every(r=>r.shown),t+' both active pets clear of HUD');
  }
  return report;
}
async function turnPages(kind,zoom) {
  for(const [w,h] of sizes) {
    await resize(w,h,zoom);
    const r=await layout(kind,w,true);
    check(r.keys.includes('1')&&r.keys.includes('3')&&!r.keys.includes('2'),kind+' disabled empty bag');
    check(kind==='trainer'?!r.keys.includes('5'):r.keys.includes('5'),kind+' correct escape command');
    if(kind==='wild')check(r.status[1].includes('Singed') && r.status[1].includes('Deckcrab'),kind+' includes status and species');
    await shot(kind+'-'+w);
    const turn=await p.evaluate(()=>B.current.state.turn);
    await key('2');assert.equal(await p.locator('.btl-menu .fight').isVisible(),true);
    await key('1');await visible('.btl-mv');await stab();
    await layout(kind+' moves',w);
    const before=await p.locator('.btl-mv').nth(1).boundingBox();
    await key('l');await stab();
    const text=await p.locator('.btl-info').innerText();
    const after=await p.locator('.btl-mv').nth(1).boundingBox();
    check(Math.abs(before.y-after.y)<1,kind+' moves stay put when focus changes');
    check(!!text,kind+' keyboard preview');
    await p.locator('.btl-mv').nth(0).hover();await p.locator('.btl-mv').nth(1).hover();
    await stab();
    const mouse=await p.locator('.btl-info').innerText();
    check(mouse===text,kind+' same keyboard and mouse preview');
    await p.mouse.move(3,3);
    if(kind==='wild'){
      check((await p.locator('.btl-mv:disabled').count())>=1,'zero PP disabled');
      check((await p.locator('.btl-menu').innerText()).includes('Out of uses'),'zero PP explained');
      await shot('detail-'+w);
    }
    await p.locator('button.history').click();await visible('.history-page');await stab();
    await key('Escape');await visible('.btl-mv');await stab();
    await key('Escape');await main();
    await key('3');await visible('.btl-mon');await stab();await layout(kind+' party',w);
    assert.equal(await p.locator('.btl-mon').count(),6);
    await key('Escape');await main();
    if(kind==='wild'){
      await key('4');await until(()=>document.querySelector('.btl-menu')?.textContent.includes('Harbour Box'));
      await stab();await layout('storage target',w);
      await key('Escape');await main();
    }
    assert.equal(await p.evaluate(()=>B.current.state.turn),turn);
  }
}
async function battles(zoom) {
  await p.evaluate(long=>{
    B.store.party.length=0;B.store.starter=true;
    const a=B.givePet('deckcrab',1,{nickname:'Sparrow over Bright Bay',moves:['pulled_punch',long,'jet_dart','splash_shot']});
    a.hp=1;a.status='singed';a.moves.at(-1).pp=0;
    const b=B.givePet('heximp',50,{nickname:'Firefly near the Lighthouse',moves:['ember_bite','pulled_punch','shade_poke','kindle']});
    b.status='jolted';
    for(const id of ['tumblet','cometpup','flitwing','deckcrab'])B.givePet(id,50);
    while(B.store.boxes[0].length<24)B.store.boxes[0].push(B.makePet('deckcrab',2));
    B.store.bag={};B.store.tools={net:1,treat:4,spicy_treat:1};
    B.speed=1;B.save();
    stepWorld(26,false);
    window.heroStart=W.player.pos.clone();window.frameStart=W.ctx.tick;
    window.trial=B.start({wild:{species:'tumblet',level:5}});
  },long.id);
  await main();
  await turnPages('wild',zoom);
  await key('1');await visible('.btl-mv');await key('1');
  await until(()=>B.hud.pending?.spec.kind==='replace',28000);
  await stab();
  for(const [w,h] of sizes){
    await resize(w,h,zoom);await layout('forced',w);
    assert.equal(await p.locator('.btl-mon').count(),6);
    assert.match(await p.locator('.btl-menu').innerText(),/Fainted/);
    assert.match(await p.locator('.btl-menu').innerText(),/Jolted/);
    await shot('forced-'+w);
    const turn=await p.evaluate(()=>B.current.state.turn);
    await key('Escape');await key('1');
    assert.equal(await p.evaluate(()=>B.hud.pending?.spec.kind),'replace');
    assert.equal(await p.evaluate(()=>B.current.state.turn),turn);
    await key('Tab');await animation();
    check(await p.evaluate(()=>document.querySelector('.btl-menu').contains(document.activeElement)),tag+' trapped focus on forced replacement');
  }
  assert.equal(await p.evaluate(()=>W.ctx.tick===frameStart && W.player.pos.equals(heroStart)),true);
  await key('2');await main();
  assert.match(await p.locator('.btl-plate.me').innerText(),/Jolted/);
  for(let i=0;i<5;i++){
    await key('5');
    await until(()=>!B.active || B.hud.pending?.spec.kind==='main',25000);
    if(!await p.evaluate(()=>B.active))break;
  }
  assert.ok(await p.evaluate(()=>!B.active),'Escape resolved within five attempts');
  const finish=await p.evaluate(async()=>({result:await trial,hero:W.player.pos.equals(heroStart),view:app.camera.view?.enabled}));
  console.log('Live wild result',finish);
  assert.equal(finish.result.outcome,'flee');
  assert.ok(finish.hero&&!finish.view);
  await p.evaluate(()=>{
    B.healParty();
    [B.store.party[0],B.store.party[1]]=[B.store.party[1],B.store.party[0]];
    stepWorld(30,false);
    B.speed=8;
    window.trial=B.start({name:'Keeper',party:[{species:'cometpup',level:3}]});
  });
  await main();await turnPages('trainer',zoom);
  for(let i=0;i<8;i++){
    const kind=await p.evaluate(()=>B.hud.pending?.spec.kind);
    if(kind==='main'){await key('1');await visible('.btl-mv');await key('1')}
    else if(kind==='learn')await key('5');
    else if(kind==='pick'||kind==='confirm')await key('Escape');
    await until(()=>!B.active || !!B.hud.pending?.spec);
    if(!await p.evaluate(()=>B.active))break;
  }
  assert.equal(await p.evaluate(()=>B.active),false);
  const r=await p.evaluate(async()=>({outcome:(await trial).outcome,wins:B.store.wins,clear:!app.camera.view?.enabled}));
  console.log('Live trainer result',r);
  assert.deepEqual(r,{outcome:'win',wins:1,clear:true});
  // Last in this disposable profile. Check that a live Hatchery Pal does
  // not acquire a second walking model from the battle-party bridge.
  const hatch=await p.evaluate(()=>{
    const p=W.player.pos;
    B.store.party.length=0;
    const pal=W.ctx.pals.hatchPal('enemy_walker',[p.x+1,p.y+.35,p.z+1]);
    stepWorld(72,false);
    const actor=W.ctx.pals.list.find(q=>q===pal);
    const pet=B.walker();
    const walker=(W.ctx.scene||W.ctx.root).getObjectByName('battle-companion');
    return {active:!!actor?.object3D?.visible,party:pet?.species,paired:!!pet?.palUid&&pet.palUid===actor?.rec?.uid,
      walkerVisible:!!walker?.visible,both:!!walker?.visible&&!!actor?.object3D?.visible};
  });
  console.log('Hatchery traveller',hatch);
  assert.deepEqual(hatch,{active:true,party:'tumblet',paired:true,walkerVisible:false,both:false});
}
heavySlot('pets47-'+family);
const profiles=[{zoom:1},...(ff?allSizes.map(size=>({zoom:1.25,size})):[{zoom:1.25}])];
for(const {zoom,size} of profiles) {
  let ctx,dir;
  sizes=size?[size]:allSizes;
  tag=family+'-'+Math.round(zoom*100)+(size?'-'+size[0]:'');
  try {
    const profile=await profileAt(zoom,size);ctx=profile.ctx;dir=profile.dir;
    console.log('Profile',tag,profile.faithful?'native':'effective viewport');
    const level=zoom===1?bare:lab;
    await boot(level);
    try{await firstWalk(level)}catch(e){
      console.error('STARTER',tag,e.message.slice(0,320));findings.push(tag+' '+level.name);
      await shot('starter-error');
      if(await p.locator('.bts').count())await key('Escape');
    }
    assert.ok(await p.evaluate(()=>!app.pause.visible),'Cannot measure play while paused');
    await battles(zoom);
    console.log('Completed profile',tag);
  }catch(e){
    findings.push(tag+' '+e.message.slice(0,180));console.error('FAIL',tag,e.stack?.slice(0,720));
    if(p&&!p.isClosed())try{
      console.error('State',await p.evaluate(()=>[document.body.innerText.slice(-600),window.B?.hud?.pending?.spec?.kind]));
      await p.screenshot({path:join(out,tag+'-failure.jpg'),quality:85,type:'jpeg'});
    }catch{}
  }finally{
    if(ctx)await ctx.close();
    if(dir)rmSync(dir,{recursive:true,force:true});
  }
}
assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);assert.deepEqual(findings,[]);
console.log('PASS',family,'offline battle matrix');
