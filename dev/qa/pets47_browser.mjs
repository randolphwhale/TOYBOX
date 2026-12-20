// Offline file:// run. Puppeteer uses temporary profiles and fresh storage,
// so the import, new files and reloads cannot touch a maker's saves.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer} from './lib.mjs';
import {createBindings} from '../../src/input/Bindings.js';
import {STORAGE_KEYS} from '../../src/core/constants.js';
import {exercisePetShelf} from './pet_shelf.mjs';
import {exerciseNotice} from './editor_notice.mjs';
const out = process.env.PETS_SHOTS || '../pets47-shots';
mkdirSync(out,{recursive:true});
const P=await puppeteer();
const browser=await P.launch({headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
const file=process.env.PETS_FILE||'../Toybox-Builder.html';
const url=pathToFileURL(file).href+'?notitle';
let p;
const issues=[];
// Start the file with the selected controls. Switching the scheme in code
// while the renderer holds a pointer lock can pause the window instead.
async function loadProfile(scheme) {
  const write=([key,value])=>localStorage.setItem(key,value);
  const args=[STORAGE_KEYS.controls,JSON.stringify(createBindings({scheme}))];
  const id=await p.evaluateOnNewDocument(write,args);
  return ()=>p.removeScriptToEvaluateOnNewDocument(id.identifier);
}
async function start(width,height,scheme) {
  const context=await browser.createBrowserContext();
  p=await context.newPage();
  p.setDefaultNavigationTimeout(150000);p.setDefaultTimeout(60000);
  p.on('pageerror',e=>{issues.push(e.stack);console.log('pageerror',e.stack)});
  p.on('console',m=>{if(m.type()==='error'){issues.push(m.text());console.log('error',m.text().slice(0,240))}});
  await p.setOfflineMode(true);
  await p.setViewport({width,height});
  const remove=scheme&&await loadProfile(scheme);
  await p.goto(url);
  if(remove)await remove();
  await ready();
  return context;
}
async function ready() {
  await p.waitForFunction(()=>window.app?.editor&&window.__tbGameBoard&&window.__tbShare,{timeout:140000});
  await p.keyboard.press('Escape');
  await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Got it, just build')?.click());
  await p.evaluate(async()=>{
    const notice=document.querySelector('.tb-smallscreen button');if(notice?.offsetWidth)notice.click();
    app.renderer.setAnimationLoop(null);await app.loadPlay();
    [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Got it, just build')?.click();
    window.board=window.__tbGameBoard;
    window.focusChanges=[];
    for(const name of ['blur','focus','visibilitychange'])window.addEventListener(name,()=>{
      window.focusChanges.push({name,hidden:document.hidden,tick:app.world?.ctx.tick});
    });
    window.advanceFrames=(n=40,paint=true)=>{
      const w=app.world;
      for(let i=0;i<n;i++) w.update(1/60);
      app.hud.update(1/60);app.env.update(1/60,w.player.pos);if(paint)app.renderer.render(app.scene,app.camera);
    };
  });
}
const screenshot=async name=>p.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:88});
async function button(text,scope='body') {
  console.log('Button',scope,text);
  const h=await p.waitForFunction((scope,text)=>{
    const buttons=[...document.querySelectorAll(scope+' button')];
    return buttons.find(b=>b.offsetWidth&&b.textContent.trim().normalize('NFKC')===text.normalize('NFKC'));
  },{timeout:25000,polling:100},scope,text);
  await h.evaluate(async el=>{
    for(let parent=el;parent;parent=parent.parentElement){
      const active=parent.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming?.().iterations));
      if(active.length)await Promise.allSettled(active.map(a=>a.finished));
    }
  });
  await h.asElement().click();
  await h.dispose();
}
async function change(selector,value,index=0) {
  const el=(await p.$$(selector))[index];
  assert.ok(el,'Found '+selector+' at '+index);
  await el.click({clickCount:3});
  await p.keyboard.down('Control');await p.keyboard.press('a');await p.keyboard.up('Control');
  await p.keyboard.type(value);await p.keyboard.press('Tab');
}
async function check(text,scope='dialog',value=true) {
  const h=await p.waitForFunction((scope,text)=>{
    return [...document.querySelectorAll(scope+' label')].find(x=>x.textContent.includes(text))?.querySelector('input[type=checkbox]');
  },{timeout:25000,polling:100},scope,text);
  if((await h.evaluate(el=>el.checked))!==value)await h.asElement().click();
  await h.dispose();
}
const waitWorld=async()=>{
  await p.waitForFunction(()=>!!app.world&&!app._travelling&&!app._travelWait&&!app._playWait,{timeout:60000});
  await p.evaluate(()=>advanceFrames(60));
};
async function dimensions(selector) {
  const size=await p.$eval(selector,el=>({width:el.clientWidth,content:el.scrollWidth,height:el.clientHeight,
    main:el.querySelector('.rpe-main')?.clientWidth,mainContent:el.querySelector('.rpe-main')?.scrollWidth}));
  console.log(selector,size);
  assert.ok(size.content<=size.width+2,'No horizontal scroll');
  if(size.main)assert.ok(size.mainContent<=size.main+2,'No clipped form controls');
}

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const menuFrame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const settle=async()=>{await menuFrame();await wait(400)};
const section=async title=>{
  const h=await p.waitForFunction(title=>[...document.querySelectorAll('summary')].find(s=>s.offsetWidth&&s.textContent.includes(title)),
    {timeout:10000},title);
  if(!(await h.evaluate(s=>s.parentElement.open)))await h.asElement().click();
  await menuFrame();await h.dispose();
};
const prefix=async (title,scope='.bts')=>{
  const h=await p.waitForFunction((title,scope)=>[...document.querySelectorAll(scope+' button')].find(el=>
    el.offsetWidth && !el.disabled && el.textContent.trim().startsWith(title)),{timeout:25000,polling:100},title,scope);
  console.log('Pick',title,scope);
  await h.asElement().click();await h.dispose();await menuFrame();
};
const pressInGame=async (key,n=3,paint=false)=>{
  // Schedule the simulated frames on the same browser turn as the real
  // key event, avoiding a process round trip while a GPU frame drains.
  await p.evaluate(n=>{
    const w=app.world;
    const pulse=window.pulse={n};
    const record=()=>{
      const h=w.ctx._npcHub;
      return {near:h?.near?.part?.type,busy:h?.busy,cool:h?.cool,modal:document.body.dataset.uiModal,
        input:w.input.enabled,action:w.input._latch?.action?.down,focus:document.activeElement?.tagName};
    };
    pulse.run=()=>{
      if(pulse.fired)return;
      pulse.fired=true;pulse.delay=Math.round(performance.now()-pulse.start);pulse.before=record();
      advanceFrames(n,false);pulse.after=record();
    };
    window.addEventListener('keydown',()=>{
      pulse.start=performance.now();
      setTimeout(pulse.run,0);
    },{once:true,capture:true});
  },n);
  await p.keyboard.down(key);
  const state=await p.evaluate(()=>{pulse.run();return {before:pulse.before,delay:pulse.delay,after:pulse.after}});
  if(key==='e')console.log('Interaction key',JSON.stringify(state));
  await p.keyboard.up(key);await p.evaluate(b=>advanceFrames(4,b),paint);
};
const input=label=>'input[aria-label="'+label+'"]';
async function author(){
  const context=await start(1160,820);
  await p.evaluate(()=>{
    const part=(type,pos,scale)=>({type,id:type,pos,scale:scale||[1,1,1],props:{},rot:0,yaw:0});
    const level={version:1,name:'Training pier',settings:{kits:['battle','rpg']},parts:[
      part('start',[0,.02,0]),part('block',[0,-1,0],[18,1,18]),part('goal_star',[5,.9,0])]};
    app.editor.replaceLevel(level,'Training pier');board.makeLevelAGame(app.editor);
    board.openGameBoard(app.editor,{sheet:'settings'});
  });
  await button('Pet moves…');
  await p.select('select[aria-label="Pet species"]','tumblet');
  await section('Growth across this game');
  await p.select('select[aria-label=Evolution]','ask');
  await change(input('Trainer XP'),'2.5');
  await p.click(input('Choose training'));
  await p.click(input('Review moves'));
  await p.click(input('Raise together'));
  await p.click(input('Ride in karts'));
  await dimensions('.tbAreas');await screenshot('pet-defaults');
  await section('Growth for Tumblet');
  await change(input('Species Level cap'),'13');
  await p.click('button[aria-label="Reset species Level cap"]');
  assert.equal(await p.$eval(input('Species Level cap'),el=>el.value),'50');
  await change(input('Species Level cap'),'11');
  await p.select('select[aria-label="Species four-note call"]','custom');
  await p.select('select[aria-label="Pet call note 2"]','5');
  await settle();await screenshot('species-rules');
  await button('Apply changes','.tbAreas');
  const growth=await p.evaluate(()=>board.currentGame().options.petGrowth);
  console.log('Pet settings',growth);
  assert.deepEqual(growth,{trainerRate:2.5,evolution:'ask',training:true,recall:true,raising:true,kartRide:true,species:{tumblet:{levelCap:11,call:[0,5,7,12]}}});
  await button('Quests and defaults…');
  await button('RPG defaults','.tbCampaign');
  await section('Hero attributes and XP sources');
  await change(input('Might Cost'),'3');
  await change(input('Quests XP'),'1.75');
  await p.select('select[aria-label="Growth for hero"]','pip');
  await change(input('Grit Base'),'7');
  await dimensions('.tbCampaign');
  await settle();await screenshot('hero-rules');
  await section('Companion training');
  await p.select('select[aria-label="Companion training"]','choose');
  await change(input('Companion XP share'),'0.8');
  await screenshot('companion-rules');
  await button('Apply changes','.tbCampaign');
  const created=await p.evaluate(()=>{
    board.flush();const g=board.currentGame();return {id:g.id,pet:g.options.petGrowth,rpg:g.systems.rpg?.advancement};
  });
  console.log('Hero settings',JSON.stringify(created.rpg));
  assert.equal(created.rpg.heroes.pip.stats.grit.base,7);assert.equal(created.rpg.stats.might.cost,3);
  assert.equal(created.rpg.rates.quest,1.75);assert.equal(created.rpg.companions.mode,'choose');assert.equal(created.rpg.companions.share,.8);
  await p.reload({timeout:150000});await ready();
  await p.evaluate(id=>{board.openGame(id);board.editLevel('l1');app.editor.ui.showLevelSettings();app.editor.ui.renderPanel()},created.id);
  await button('Pet growth and moves…');
  await p.select('select[aria-label="Pet species"]','tumblet');
  await section('Growth for Tumblet');
  assert.equal(await p.$eval(input('Species Level cap'),el=>el.value),'11');
  await change(input('Species Level cap'),'8');
  await button('Cancel','.tbAreas');
  assert.equal(await p.evaluate(()=>app.editor.store.getLevel().ext?.battle?.rules?.species?.tumblet?.levelCap),undefined);
  await button('Pet growth and moves…');
  await p.select('select[aria-label="Pet species"]','tumblet');
  await section('Growth for Tumblet');
  await change(input('Species Level cap'),'8');
  await button('Apply changes','.tbAreas');
  const story=await p.evaluate(()=>{
    const get=()=>app.editor.store.getLevel().ext?.battle?.rules?.species?.tumblet?.levelCap??null;
    const a=get();app.editor.history.undo();const b=get();app.editor.history.redo();const c=get();
    board.flush();window.share=__tbShare.openGameExport(board.currentGame());return [a,b,c];
  });
  assert.deepEqual(story,[8,null,8]);
  await p.waitForFunction(()=>window.share?.code);
  const code=await p.evaluate(()=>share.code);writeFileSync(out+'/author.game.toybox',code);
  await context.close();
  const reader=await start(1060,760);
  await importGame(code);
  await p.evaluate(()=>{board.editLevel('l1');app.enterPlay()});await waitWorld();
  const settings=await p.evaluate(()=>{
    const {rpg:r,battle:b}=app.world.ctx.kits;
    return {local:b.training.profile('tumblet'),call:b.training.call('tumblet'),common:b.training.profile('heximp'),hero:r.attribute('grit'),cost:r.attribute('might').cost,quest:r.questXp(100)};
  });
  assert.ok(settings.local.raising);
  assert.deepEqual(settings.call,[0,5,7,12]);assert.equal(settings.local.levelCap,8);assert.equal(settings.common.levelCap,50);assert.equal(settings.common.trainerRate,2.5);
  assert.equal(settings.hero.base,7);assert.equal(settings.cost,3);assert.equal(settings.quest,175);
  await reader.close();
  console.log('PASS created, reset, cancelled, undo, redo, exported, imported in a fresh profile and played local rules');
}
async function held(){
  const from=await start(1160,820,'th');
  await importGame(sample());
  await p.evaluate(()=>{board.editLevel('jetty');board.openGameBoard(app.editor,{sheet:'settings'})});
  const selector='select[aria-label="Species held item"]';
  const show=async(id,name)=>{
    await p.select('select[aria-label="Pet species"]',id);
    await section('Growth for '+name);
    await p.$eval(selector,el=>el.scrollIntoView({block:'center'}));
  };
  const caption=()=>p.$eval(selector,el=>el.closest('label').textContent);
  await button('Pet moves…');
  await show('tumblet','Tumblet');
  assert.deepEqual(await p.$eval(selector,el=>[el.value,el.options.length]),['inherit',72]);
  await p.select(selector,'chunky_vest');
  assert.match(await p.$eval('.tbAreas',el=>el.innerText),/Chunky Vest blocks Support moves/);
  await p.select(selector,'lucky_coin');
  assert.match(await caption(),/Doubles trainer prize coins/);
  await show('heximp','Heximp');
  await p.select(selector,'share_bell');
  await button('Apply changes','.tbAreas');
  assert.deepEqual(await p.evaluate(()=>{
    const s=board.currentGame().options.petGrowth.species;
    return [s.tumblet.heldItem,s.heximp.heldItem];
  }),['lucky_coin','share_bell']);
  await p.evaluate(()=>{board.flush();board.editLevel('jetty');app.editor.ui.showLevelSettings();app.editor.ui.renderPanel()});
  await button('Pet growth and moves…');
  await show('tumblet','Tumblet');assert.match(await caption(),/Inherited · Lucky Coin/);
  await p.select(selector,'none');
  await button('Cancel','.tbAreas');
  await button('Pet growth and moves…');
  await show('tumblet','Tumblet');assert.match(await caption(),/Inherited · Lucky Coin/);
  await p.select(selector,'share_bell');assert.match(await caption(),/Holder earns a full XP share/);
  await p.select(selector,'inherit');assert.match(await caption(),/Inherited · Lucky Coin/);
  await settle();await dimensions('.tbAreas');await screenshot('held-item');
  await show('heximp','Heximp');assert.match(await caption(),/Inherited · Share Bell/);
  await p.select(selector,'none');
  await button('Apply changes','.tbAreas');
  const edits=await p.evaluate(()=>{
    const read=()=>app.editor.store.getLevel().ext?.battle?.rules?.species?.heximp?.heldItem??null;
    const local=read();app.editor.history.undo();const clear=read();app.editor.history.redo();
    const again=read();
    board.flush();window.share=__tbShare.openGameExport(board.currentGame());return [local,clear,again];
  });
  assert.deepEqual(edits,[false,null,false]);
  await p.waitForFunction(()=>window.share?.code);
  const code=await p.evaluate(()=>share.code);
  await from.close();
  const to=await start(1024,720,'th');
  const id=await importGame(code);await loadSlot(0);
  assert.deepEqual(await p.evaluate(()=>[B.training.heldItem('tumblet'),B.training.heldItem('heximp')]),['lucky_coin',null]);
  await pressInGame('w',30,true);await visible('.bts-starters');await settle();await dimensions('.bts-card');
  await p.keyboard.press('1');await settle();
  const text=await p.$eval('.bts-starters',el=>el.innerText);
  assert.match(text,/Holds Lucky Coin/);assert.doesNotMatch(text,/Share Bell/);
  await screenshot('held-starter');
  await p.keyboard.press('1');await vanished('.bts');await p.evaluate(()=>advanceFrames(45));
  const uid=await p.evaluate(()=>{B.save();app.runner.save.commit();return B.walker().uid});
  await p.reload({timeout:150000});await ready();await loadSlot(0,null,id);
  assert.deepEqual(await p.evaluate(()=>[B.walker().uid,B.walker().item]),[uid,'lucky_coin']);
  await party();assert.match(await p.$eval('.bts-card',el=>el.innerText),/Holding Lucky Coin/);
  await screenshot('held-party');await to.close();
  console.log('PASS all 70 options, support warning, game inheritance, local none, cancel, undo, redo, export, fresh import, starter, file reload and party');
}
async function importGame(code) {
  await p.evaluate(text=>{window.importView=__tbShare.openImport({text})},code);
  await p.waitForSelector('[data-act=add-open]',{visible:true});await p.click('[data-act=add-open]');
  await p.waitForFunction(()=>board.currentGame()?.levels&&Object.keys(board.currentGame().levels).length>0);
  return p.evaluate(()=>board.currentGame().id);
}
const sample=()=>readFileSync(new URL('../../docs/qa/release/build47/pets/windward-club.game.toybox',import.meta.url),'utf8');
async function loadSlot(slot,level='jetty',id=null){
  await p.evaluate(({id,slot,level})=>{
    if(id)board.openGame(id);board.closeGameBoard();
    app.playGame(board.currentGame(),{from:level}).start(slot);
  },{id,slot,level});
  await waitWorld();
  await p.evaluate(()=>{
    window.B=app.world.ctx.kits.battle;B.speed=8;
    window.R=app.world.ctx.kits.rpg;
    // No continuous WebGL render in automated runs. Advance only the
    // staged fight's frame clock while waiting for its next live prompt.
    window.battleClock=setInterval(()=>{if(B.active)B.frameUpdate(1/30)},34);
  });
}
async function move(x,z,yaw=Math.PI){
  await p.evaluate(({x,z,yaw})=>{app.world.player.teleport([x,1.05,z],yaw);advanceFrames(28)}, {x,z,yaw});
}
const visible=selector=>p.waitForFunction(selector=>!!document.querySelector(selector)?.offsetWidth,{timeout:45000,polling:80},selector);
const vanished=selector=>p.waitForFunction(selector=>!document.querySelector(selector)?.offsetWidth,{timeout:45000,polling:80},selector);
async function settleBattle(){
  await p.waitForFunction(()=>!B.active||B.hud.pending && document.querySelector('.btl-menu .btl-b'),{timeout:15000});
  await settle();await p.evaluate(()=>advanceFrames(3));
  return p.evaluate(()=>B.active?B.hud.pending?.spec?.kind:'done');
}
async function stageLayout(label){
  const r=await p.evaluate(()=>{
    const rect=el=>el.getBoundingClientRect(), menu=document.querySelector('.btl-menu');
    const buttons=[...menu.querySelectorAll('button')].filter(b=>b.offsetWidth);
    const clip=buttons.filter(b=>{const a=rect(b);return a.left<0||a.right>innerWidth+1||b.scrollWidth>b.clientWidth+2});
    const hits=buttons.some((b,i)=>buttons.slice(i+1).some(other=>{const x=rect(b),y=rect(other);
      return x.left<y.right-1 && x.right>y.left+1 && x.top<y.bottom-1 && x.bottom>y.top+1}));
    return {width:innerWidth,height:innerHeight,menuBottom:Math.round(rect(menu).bottom),buttons:buttons.length,
      clipped:clip.map(c=>c.innerText.slice(0,60)),overlap:hits,focus:document.activeElement?.innerText?.slice(0,55)};
  });
  console.log(label,r);assert.ok(r.buttons>0);assert.equal(r.overlap,false);assert.deepEqual(r.clipped,[]);assert.ok(r.menuBottom<=r.height+2);
}

async function chooseStarter(){
  await settle();await screenshot('jetty');
  await pressInGame('w',30,true);
  const at=await p.evaluate(()=>({pos:app.world.player.pos.toArray(),offered:!!document.querySelector('.bts-starters')}));
  console.log('Starter approach',at);
  if(!at.offered){await move(0,11);console.log('Placed near the starter to repeat the approach check')}
  await visible('.bts-starters');await settle();await dimensions('.bts-card');
  await p.keyboard.press('Tab');await menuFrame();
  assert.equal(await p.evaluate(()=>document.activeElement?.classList.contains('bts-b')),true);
  await p.keyboard.press('Shift+Tab').catch(async()=>{await p.keyboard.down('Shift');await p.keyboard.press('Tab');await p.keyboard.up('Shift')});
  await p.keyboard.press('1');
  await settle();await screenshot('starter');
  assert.match(await p.$eval('.bts-starters .sel',el=>el.innerText),/Tumblet/);
  await p.keyboard.press('1');await vanished('.bts');
  await p.evaluate(()=>advanceFrames(20));
  const pet=await p.evaluate(()=>B.store.party[0]);assert.equal(pet.species,'tumblet');
  assert.deepEqual(pet.call,[0,4,7,12]);
  await p.evaluate(()=>advanceFrames(30));
  assert.equal(await p.evaluate(()=>!!(app.world.ctx.scene||app.world.ctx.root).getObjectByName('battle-starter-preview')),false);
  assert.deepEqual(pet.moves.map(m=>m.id),['petal_flick','pulled_punch','clover_luck','nectar_sip']);
  console.log('PASS in-world approach, Tab focus, starter confirmation and exact four advertised moves');
}
async function party(){
  assert.equal(await p.evaluate(()=>{app.pauseGame();return app.pause.visible}),true);
  await visible('.pause-resume');
  await button('Pet party','.pause');await visible('.bts-card');
  await settle();await dimensions('.bts-card');
}
async function partyActions(){
  await party();
  await button('Walk with me','.bts');
  await button('Hide follower','.bts');assert.equal(await p.evaluate(()=>B.walker()),null);
  await button('Show follower','.bts');
  await screenshot('party');
  await button('Training & evolution','.bts');
  await prefix('Share a treat');await prefix('Sweet Treat');
  await screenshot('sweet-treat');await prefix('Keep it');
  assert.equal(await p.evaluate(()=>B.store.tools.sweet_treat),3);await prefix('Sweet Treat');await prefix('Share it');
  assert.equal(await p.evaluate(()=>B.store.tools.sweet_treat),2);
  assert.equal(await p.evaluate(()=>B.store.party[0].upbringing.sweet),1);
  await prefix('Training style');
  await settle();await screenshot('styles');await prefix('Power');
  assert.equal(await p.evaluate(()=>B.store.party[0].training),'power');
  await p.keyboard.press('Escape');await visible('.bts-actions');
  await button('Close','.bts');await vanished('.bts');
  await p.evaluate(()=>advanceFrames(20));
  assert.equal(await p.evaluate(()=>B.store.walkUid===B.store.party[0].uid),true);
  console.log('PASS pin, hide and show, train in Pause → Pet party');
}
async function talk(){
  console.log('Talk approach',await p.evaluate(()=>{
    const h=app.world.ctx._npcHub;
    return {near:h?.near?.displayName||h?.near?.name||h?.near?.part?.type,strength:h?.near?.rpgKey,
      paused:app.world.ctx.paused,cool:h?.cool,busy:h?.busy,scheme:app.world.input.scheme,focus:document.activeElement?.tagName};
  }));
  await pressInGame('e');await menuFrame();
  for(let n=0;n<8;n++){
    const state=await p.evaluate(()=>{
      advanceFrames(90,false);
      const h=app.world.ctx._npcHub, d=h?.dlg;
      return {open:!!d,line:d?.text,choices:d?.choices?.map(c=>c.label)||[],active:B.active,
        near:h?.near?.part?.type,owner:h?.panel?.owner?.part?.type,
        joined:R.companions.map(c=>c.rec.key),cool:h?.cool,paused:app.world.ctx.paused};
    });
    console.log('Talk',n,state);
    if(!state.open || state.active)return;
    if(state.choices.length)await pressInGame('1');
    else await pressInGame('Enter');
    await menuFrame();
  }
}
async function hire(){
  await move(-4,13.5);
  await talk();await p.evaluate(()=>advanceFrames(20));
  assert.equal(await p.evaluate(()=>R.companions[0]?.rec.key),'ivy');
  await pressInGame('g');
  await visible('.rpg-book');await settle();
  await p.click('.rpg-book [data-tab=char]');
  const cost=await p.$eval('[data-alloc=grit]',b=>b.getAttribute('aria-label'));
  assert.match(cost,/2 stat points/);
  await p.click('[data-alloc=grit]');assert.equal(await p.evaluate(()=>R.attribute('grit').spent),2);
  await dimensions('.rpg-book');await screenshot('character');
  await p.click('[data-act=resetStats]');assert.equal(await p.evaluate(()=>R.attribute('grit').spent),0);
  await p.click('.rpg-book [data-tab=party]');
  await visible('[data-practice=tempo]');await p.click('[data-practice=tempo]');
  assert.equal(await p.evaluate(()=>R.companions[0].rec.practice),'tempo');
  await settle();await screenshot('companion');
  await p.keyboard.press('Escape');await vanished('.rpg-book');
  console.log('PASS recruited Ivy via dialogue, Journal, stat purchase and refund, companion Tempo');
}
async function trainer(){
  await move(0,-10.5);
  await talk();
  await p.waitForFunction(()=>B.active,{timeout:20000,polling:80});
  assert.equal(await settleBattle(),'main');await stageLayout('trainer');
  await screenshot('trainer');
  const before=await p.evaluate(()=>B.current.state.turn);
  await button('History','.btl-menu');await visible('.history-page');
  await settle();await screenshot('history');await p.keyboard.press('Escape');
  await visible('.btl-menu .fight');
  assert.equal(await p.evaluate(()=>B.current.state.turn),before);
  await p.keyboard.press('1');await visible('.btl-mv');
  await settle();await stageLayout('fight');await screenshot('fight');
  await p.keyboard.press('Escape');await visible('.btl-menu .fight');
  let learned=false,postponed=false;
  for(let step=0;step<15;step++){
    const kind=await settleBattle();
    if(kind==='done')break;
    if(kind==='main'){
      await p.keyboard.press('1');await visible('.btl-mv');
      await p.keyboard.press('1');
    }else if(kind==='learn'){
      assert.match(await p.$eval('.btl-info',el=>el.innerText),/Tendril Lash.*PP/);
      assert.match(await p.$eval('.btl-plate.me',el=>el.innerText),/Lv 6/);
      assert.equal(await p.$eval('.btl-menu',el=>getComputedStyle(el).pointerEvents),'auto');
      const cardsVisible=async selector=>{
        const size=await p.$eval(selector,g=>[g.clientWidth,g.scrollWidth,g.clientHeight,g.scrollHeight]);
        console.log('Lesson grid',selector,size);
        assert.ok(size[1]<=size[0]+2 && size[3]<=size[2]+2,selector+' decisions fit without scrolling');
      };
      await cardsVisible('.btl-grid.lessons');
      await screenshot('new-move');await p.click('.btl-grid.lessons button[data-n="2"]');
      await visible('.btl-menu[aria-label^="Replace Pulled Punch"]');await settle();
      await cardsVisible('.btl-grid.comparison');
      const sides=await p.$$eval('.btl-grid.comparison button',buttons=>buttons.map(b=>b.innerText));
      assert.match(sides[0],/Keep Pulled Punch[\s\S]*PP/);
      assert.match(sides[1],/Learn Tendril Lash[\s\S]*PP/);
      await screenshot('compare');
      await p.keyboard.press('Escape');await visible('.btl-grid.lessons');await settle();
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.n),'2');
      await p.keyboard.press('5');learned=true;
    }else if(kind==='pick'){
      await screenshot('forms');
      await prefix('Wait for now','.btl-menu');postponed=true;
    }else throw Error('unexpected battle menu '+kind);
    await menuFrame();
  }
  assert.ok(learned&&postponed);
  await p.waitForFunction(()=>!B.active);
  await p.evaluate(()=>advanceFrames(30));
  const result=await p.evaluate(()=>({pet:B.store.party[0],flag:app.world.ctx.save.getFlag('club_trial'),phase:app.runner.phase}));
  console.log('Trial result',result);
  assert.equal(result.pet.lvl,6);assert.equal(result.pet.species,'tumblet');assert.equal(result.flag,true);
  assert.ok(result.pet.waitForForm);
  console.log('PASS live trainer, history and cancellation before turn one, combat commands, declined lesson and delayed evolution');
}
async function review(){
  await party();
  await button('Training & evolution','.bts');await prefix('Review moves');
  await prefix('Tendril Lash');await prefix('Replace Pulled Punch');
  await screenshot('review');await prefix('Keep Pulled Punch');
  await prefix('Replace Pulled Punch');await prefix('Learn Tendril Lash');
  assert.equal(await p.evaluate(()=>B.store.party[0].moves[1].id),'tendril_lash');
  await prefix('Evolution');await settle();await screenshot('party-forms');
  await prefix('Budroll');await prefix('Wait for now');await prefix('Budroll');await prefix('Evolve');
  assert.equal(await p.evaluate(()=>B.store.party[0].species),'budroll');
  await p.keyboard.press('Escape');await visible('.bts-actions');
  await settle();await screenshot('budroll');await button('Close','.bts');await vanished('.bts');
  await p.evaluate(()=>advanceFrames(50));
  console.log('PASS reviewed a move, kept the old move, confirmed replacement, deferred then chose a form in Party');
}
// Use real game meshes, shader materials and lights to inspect each family's
// growth in profile. The temporary scene is private to this QA run.
async function familyGallery(){
  await p.evaluate(()=>{
    const scene=new app.scene.constructor(),camera=app.camera.clone();
    scene.background=app.world.ctx.kit.mat(0x394861).color.clone();
    app.scene.traverse(o=>{
      if(o.isHemisphereLight||o.isDirectionalLight||o.isAmbientLight){
        const lamp=o.clone();lamp.castShadow=false;scene.add(lamp);
      }
    });
    camera.clearViewOffset?.();camera.fov=23;camera.position.set(0,1,17.8);
    camera.lookAt(0,.24,0);camera.updateProjectionMatrix();
    const ids=['tumblet','emberoll','blazeroll','budroll','bloomroll',
      'heximp','scorchimp','infernimp','charmimp','hearthimp',
      'deckcrab','snapclaw','cutlaw','pearlcrab','reefcrab'];
    const pets=ids.map((id,i)=>{
      const m=B.buildPet(id),stats=m.userData.pet;
      m.position.set((i%5-2)*2,1.57-2.27*Math.floor(i/5),0);
      m.scale.setScalar(Math.min(1.64/stats.height,.88/stats.radius,1.30));
      scene.add(m);
      return m;
    });
    const ui=document.querySelector('#ui'), saved=ui?.style.visibility;
    if(ui)ui.style.visibility='hidden';
    window.gallery=back=>{
      if(back===null){
        for(const pet of pets)B.disposePet(pet);
        if(ui)ui.style.visibility=saved;
        window.gallery=null;advanceFrames(2);return;
      }
      for(const pet of pets)pet.rotation.y=back?Math.PI-.4:.25;
      app.renderer.render(scene,camera);
    };
  });
  try{
    for(const side of ['front','back']){
      await p.evaluate(side=>gallery(side==='back'),side);
      await screenshot('families-'+side);
    }
  }finally{await p.evaluate(()=>gallery(null))}
}
// Opponents use the shipped AI. For consistency, ask it to suggest our
// moves from a copy too, then press the actual numbered commands. No HUD
// answers, RNG writes, store changes or simulated outcomes in the test.
async function clearAction(title,shot){
  // LevelClear mounts the action nodes before revealing them. A press
  // during the tally only fast-forwards the card, even with nonzero bounds.
  await p.waitForFunction(title=>[...document.querySelectorAll('.menu.in button.mi')]
    .some(b=>b.offsetWidth&&b.textContent.trim()===title),{timeout:45000,polling:100},title);
  await settle();await screenshot(shot);
  const target=await p.evaluate(title=>{
    const b=[...document.querySelectorAll('.menu.in button.mi')].find(b=>b.textContent.trim()===title);
    const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    const {stack,hint,trace}=window.__tbUi.uiState();
    return {hint,stack:stack.map(e=>e.id),reached:b.contains(hit),hit:hit?.className,trace:trace.slice(-12)};
  },title);
  console.log('Clear target',title,target);
  assert.ok(target.reached&&!target.hint&&!target.stack.includes('resume'),'Clear action has the pointer');
  await button(title,'.menu.in');
}
async function finishClub(){
  await move(8,11.9);await pressInGame('e');await visible('.bts-card');
  assert.equal(await p.evaluate(()=>B.store.party.every(r=>r.hp===B.engine.maxHp(r))),true);
  await button('Close','.bts');await vanished('.bts');await p.evaluate(()=>advanceFrames(32,false));
  await move(-8,6.4);await pressInGame('e');
  await p.waitForFunction(()=>B.active,{timeout:20000});
  assert.equal(await settleBattle(),'main');
  const supply=await p.evaluate(()=>{
    const tool=B.hud.pending.spec.tools.find(t=>t.id==='feast');
    return [tool?.after,B.store.tools.feast];
  });
  assert.equal(supply[0],3);assert.ok(supply[1]>0);
  await p.keyboard.press('4');await visible('.btl-menu[aria-label^="Befriend"]');
  await settle();await screenshot('shimmer');await prefix('Feast Basket','.btl-menu');
  await p.waitForFunction(()=>!B.active,{timeout:20000});
  await p.evaluate(()=>advanceFrames(50,false));
  assert.deepEqual(await p.evaluate(()=>[B.store.party.map(r=>r.species),B.store.party[1]?.shimmer,
    B.store.tools.feast,B.isDefeated('static:windward-crab')]),[['budroll','deckcrab'],true,supply[1]-1,true]);
  await move(0,-10.4);await talk();
  await p.waitForFunction(()=>B.active,{timeout:20000});
  assert.equal(await settleBattle(),'main');
  await stageLayout('rue');await screenshot('rue');
  const choices=[];
  for(let step=0;step<50;step++){
    await p.waitForFunction(()=>!B.active || (B.hud.pending && document.querySelector('.btl-menu .btl-b')),
      {polling:80,timeout:30000});
    const pick=await p.evaluate(()=>{
      if(!B.active)return null;
      const q=B.hud.pending?.spec;
      if(!q)return [];
      if(q.kind==='learn')return ['5'];
      if(q.kind==='pick'||q.kind==='confirm')return ['Escape'];
      const cmd=B.engine.chooseAction(structuredClone(B.current.state),0,2);
      if(q.kind==='replace')return [String(cmd.to+1)];
      if(cmd.type==='move')return ['1',String(1+Math.max(cmd.index,0))];
      if(cmd.type==='switch')return ['3',String(cmd.to+1),'1'];
      if(cmd.type==='bag')return ['2',String(q.bag.findIndex(b=>b.id===cmd.id)+1),
        ...(Number.isInteger(cmd.target)?[String(cmd.target+1)]:[])];
      throw Error('Unexpected command '+JSON.stringify(cmd));
    });
    if(!pick)break;
    choices.push(pick.join('/'));
    for(const key of pick){await p.keyboard.press(key);await menuFrame()}
  }
  console.log('Cape command sequence',choices);
  await p.waitForFunction(()=>!B.active,{timeout:20000});
  await p.evaluate(()=>advanceFrames(40));
  await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.offsetWidth&&b.textContent.includes('See the ending')),{timeout:16000});
  assert.deepEqual(await p.evaluate(()=>[B.store.badges,app.runner.save.getFlag('club_badge'),
    app.runner.save.data.finished,app.runner.phase]),[['badge:windward_badge'],true,true,'clear']);
  await clearAction('See the ending','second-clear');
  await p.waitForFunction(()=>app.runner.phase==='credits',{timeout:65000});
  await settle();await screenshot('credits');
  console.log('PASS Rest Spring, one-off shimmering Deckcrab, Captain Rue, Windward Badge, final clear and ending');
}
async function voyage(){
  const c=await start(1120,770);
  const id=await importGame(sample());
  await loadSlot(0);
  await familyGallery();
  await chooseStarter();
  await partyActions();
  await hire();
  await trainer();
  await clearAction('Next: Two pennants','first-clear');
  await p.waitForFunction(()=>app.runner?.cur?.levelId==='cape'&&!app._travelling&&!app._travelWait,{timeout:65000});
  await waitWorld();await p.evaluate(()=>{window.B=app.world.ctx.kits.battle;window.R=app.world.ctx.kits.rpg});
  assert.equal(await p.evaluate(()=>B.training.profile('deckcrab').levelCap),7);
  await settle();await screenshot('cape');
  await review();
  await p.reload({timeout:150000});await ready();await loadSlot(0,null,id);
  assert.equal(await p.evaluate(()=>app.runner.cur.levelId),'cape');
  const after=await p.evaluate(()=>({pet:B.store.party[0],style:R.companions[0]?.rec.practice,walker:B.walker()?.uid}));
  console.log('After reload',after);
  assert.equal(after.pet.species,'budroll');assert.equal(after.pet.training,'power');assert.equal(after.pet.moves[1].id,'tendril_lash');
  assert.equal(after.pet.uid,after.walker);assert.equal(after.style,'tempo');
  assert.equal(after.pet.upbringing.sweet,1);assert.equal(after.pet.upbringing.fight,1);
  await p.evaluate(()=>{
    app.exitPlay();board.openGameBoard(app.editor,{sheet:'settings'});
  });
  await button('Pet moves…');
  await p.select('select[aria-label="Pet species"]','budroll');
  await section('Preview saved party');
  const preview=await p.$eval('.tbAreas',el=>el.innerText);
  assert.match(preview,/File 1/);assert.match(preview,/Budroll/);assert.match(preview,/Tendril Lash/);
  await screenshot('saved-preview');await button('Cancel','.tbAreas');
  console.log('PASS real clear card travel, local overrides, file reload and maker’s saved-party preview');
  await p.reload();await ready();await loadSlot(0,null,id);
  await finishClub();await c.close();
}

async function gear(){
  const c=await start(800,600,'th');await importGame(sample());await loadSlot(1);
  const risk=await p.evaluate(()=>{
    B.store.starter=true;
    const a=B.givePet('bloomroll',8,{item:'chunky_vest',moves:['clover_luck','petal_flick','pulled_punch','nectar_sip']});
    a.hp=1;
    for(const m of a.moves.slice(1))m.pp=0;
    B.store.tools.golden=1;B.save();advanceFrames(15,false);
    window.trial=B.start({wild:{species:'heximp',level:2}});
    return Math.floor(B.engine.maxHp(a)/4);
  });
  assert.equal(await settleBattle(),'main');
  await p.keyboard.press('1');await visible('.btl-menu .rescue');
  for(const [width,height] of [[640,480],[800,600],[1280,720],[1920,1080]]){
    await p.setViewport({width,height});await settle();await p.evaluate(()=>advanceFrames(3));
    const report=await p.$eval('.btl-grid',g=>{
      const r=g.getBoundingClientRect(),cards=[...g.querySelectorAll('button')];
      const all=cards.every(b=>{
        const a=b.getBoundingClientRect();
        return a.top>=r.top-1 && a.bottom<=r.bottom+1 && a.right<=r.right+1 && a.left>=r.left-1;
      });
      const measure=cards.map(b=>b.textContent.replaceAll('  ',' '));
      return {all,count:cards.length,measure,focus:document.activeElement===cards[0]};
    });
    console.log('Last resort at',width,report);
    assert.equal(report.count,5);assert.ok(report.all&&report.focus);
    assert.ok(report.measure[0].includes('Recoil on hit · '+risk+' HP · May faint'));
    assert.match(report.measure[1],/Chunky Vest/);
    assert.ok(report.measure.slice(2).every(t=>t.includes('Out of uses')));
    if(width===800)await screenshot('last-resort');
  }
  await p.keyboard.press('2');await menuFrame();await visible('.btl-menu .rescue');
  assert.equal(await p.evaluate(()=>B.current.state.turn),0);
  await p.keyboard.press('Escape');await visible('.btl-menu .fight');
  await p.keyboard.press('4');await prefix('Golden Treat','.btl-menu');
  await p.waitForFunction(()=>!B.active,{timeout:30000});
  assert.equal(await p.evaluate(()=>B.store.party[0].item),'chunky_vest');
  await c.close();console.log('PASS visible all-blocked causes, predicted recoil, no blocked digit and safe exit via Golden Treat');
}
async function replace(){
  const c=await start(800,600,'th');await importGame(sample());await loadSlot(0);
  await p.evaluate(()=>{
    B.store.starter=true;
    const a=B.givePet('deckcrab',1,{nickname:'Sparrow over Bright Bay',moves:['pulled_punch']});
    a.hp=1;a.status='singed';
    const b=B.givePet('heximp',8,{nickname:'Firefly near the Lighthouse'});b.status='jolted';
    for(const id of ['tumblet','cometpup','flitwing','deckcrab'])B.givePet(id,8);
    B.save();advanceFrames(20,false);
    window.trial=B.start({wild:{species:'tumblet',level:5}});
  });
  assert.equal(await settleBattle(),'main');
  await p.keyboard.press('1');await visible('.btl-mv');await p.keyboard.press('1');
  await p.waitForFunction(()=>B.hud.pending?.spec.kind==='replace',{timeout:30000});
  await settle();await p.keyboard.press('Tab');
  const verify=async(label,n)=>{
    const report=await p.evaluate(()=>{
      const b=document.activeElement,g=document.querySelector('.btl-grid');
      const a=b.getBoundingClientRect(),r=g.getBoundingClientRect();
      const el=document.elementFromPoint((a.left+a.right)/2,(a.top+a.bottom)/2);
      return {key:b.dataset.n,clickable:b.contains(el),fit:a.height>r.height||a.top>=r.top-1&&a.bottom<=r.bottom+1,
        top:Math.round(a.top-r.top),bottom:Math.round(r.bottom-a.bottom),scroll:g.scrollTop};
    });
    console.log(label,report);assert.equal(report.key,String(n));assert.ok(report.fit && report.clickable);
  };
  for(const [width,height] of [[1280,720],[1920,1080],[640,480],[800,600]]){
    await p.setViewport({width,height});await settle();await p.evaluate(()=>advanceFrames(3));
    await verify('Row 2 at '+width,3);
    if(width===1280)await screenshot('resized-replacement');
  }
  for(let n=4;n<=6;n++){
    await p.keyboard.press('Tab');await menuFrame();await verify('Tab to '+n,n);
  }
  await button('History','.btl-menu');await visible('.history-page');
  await p.keyboard.press('Escape');await visible('.btl-grid');await settle();
  await verify('History returns to final replacement',6);
  await p.click('.btl-b[data-n="6"]');await visible('.btl-menu .fight');
  assert.equal(await p.evaluate(()=>B.current.state.sides[0].active),5);
  await c.close();console.log('PASS forced replacement stays focused and clickable after responsive layout and History');
}
async function stress(){
  const c=await start(800,600);await importGame(sample());await loadSlot(1);
  await p.evaluate(()=>{
    const lead=B.givePet('deckcrab',6,{nickname:'Bright Coast · Wide Water',moves:['splash_shot','whirl_cage','jet_dart','drench']});
    for(const m of lead.moves)m.pp=0;
    lead.hp-=2;lead.status='singed';
    B.givePet('heximp',5);
    B.store.bag.pp_tea=1;B.store.tools.treat_meadow=2;B.store.tools.golden=1;B.save();
    window.result=B.start({wild:{species:'tumblet',level:3}});
  });
  assert.equal(await settleBattle(),'main');
  const cover=await p.evaluate(()=>{
    window.hiddenPreviews=B.stage.previews.filter(m=>m.name==='battle-starter-preview');
    return {n:hiddenPreviews.length,visible:hiddenPreviews.some(m=>m.visible),ground:B.stage.groundY};
  });
  console.log('Starter stand clearance',cover);
  assert.equal(cover.n,3);assert.equal(cover.visible,false);assert.ok(cover.ground>2.6);
  for(const [width,height] of [[800,600],[1280,720],[1920,1080],[800,600]]){
    await p.setViewport({width,height});await settle();
    await p.evaluate(()=>advanceFrames(3));await stageLayout('wild at '+width);
    await screenshot('wild-'+width);
  }
  await p.keyboard.press('1');await visible('.btl-mv');await settle();await stageLayout('desperation');
  assert.match(await p.$eval('.btl-menu',x=>x.innerText),/Desperate Tackle/);
  assert.equal((await p.$$('.btl-mv:disabled')).length,4);
  await screenshot('empty-pp');await p.keyboard.press('Escape');await visible('.btl-menu .fight');
  await p.keyboard.press('2');await settle();await stageLayout('bag');
  await screenshot('bag');await p.keyboard.press('Escape');await visible('.btl-menu .fight');
  await p.keyboard.press('3');await settle();await stageLayout('party');
  await screenshot('switching');await p.keyboard.press('Escape');await visible('.btl-menu .fight');
  await p.keyboard.press('4');await settle();await stageLayout('befriend');
  await screenshot('treats');
  assert.match(await p.$eval('.btl-menu',x=>x.innerText),/Favourite/);
  await p.evaluate(()=>{
    window.inputPad={index:0,id:'Synthetic QA pad',connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[inputPad]});
  });
  const pressPad=async i=>{
    await p.evaluate(i=>{inputPad.buttons[i].pressed=true},i);await menuFrame();
    await p.evaluate(i=>{inputPad.buttons[i].pressed=false},i);await menuFrame();
  };
  await menuFrame();await pressPad(13);await menuFrame();
  assert.equal(await p.evaluate(()=>document.activeElement?.classList.contains('btl-b')),true);
  await pressPad(1);await visible('.btl-menu .fight');
  await p.keyboard.press('4');await settle();
  const golden=await p.evaluate(()=>B.hud.pending.spec.tools.find(t=>t.id==='golden').name);
  await prefix(golden,'.btl-menu');
  await p.waitForFunction(()=>!B.active||['learn','pick'].includes(B.hud.pending?.spec.kind),{timeout:12000});
  for(let i=0;i<4;i++){
    const kind=await settleBattle();
    if(kind==='done')break;
    if(kind==='learn')await p.keyboard.press('5');
    else if(kind==='pick')await prefix('Wait for now','.btl-menu');
    else throw Error('unexpected post-befriending choice '+kind);
    await menuFrame();
  }
  await p.waitForFunction(()=>!B.active,{timeout:12000});
  const result=await p.evaluate(async()=>({result:await window.result,n:B.store.party.length,remaining:B.store.tools.golden}));
  assert.ok(await p.evaluate(()=>hiddenPreviews.every(m=>m.visible)));
  console.log('Wild result',result);
  assert.equal(result.result.outcome,'befriend');assert.equal(result.n,3);assert.equal(result.remaining,0);
  console.log('PASS live wild menu, exhausted PP, back without spending a turn, 3 sizes, synthetic pad, exact befriend to party');
  await p.evaluate(()=>{
    B.healParty();while(B.store.party.length<6)B.givePet('tumblet',4);
    for(const box of B.store.boxes)while(box.length<24)box.push(B.makePet('deckcrab',4));
    window.result=B.start({wild:{species:'heximp',level:1}});
  });
  assert.equal(await settleBattle(),'main');
  assert.match(await p.$eval('.btl-menu .friend',x=>x.innerText),/Party and boxes full/);
  assert.ok(await p.$eval('.btl-menu .friend',x=>x.disabled));
  await screenshot('full');await p.keyboard.press('4');
  await p.waitForFunction(()=>!B.active,{timeout:12000});
  assert.equal(await p.evaluate(async()=>(await window.result).outcome),'flee');
  await c.close();
  console.log('PASS full collection blocks befriending, key 4 runs away');
}
async function controls(){
  const c=await start(1050,720,'th');
  const id=await importGame(sample());
  await loadSlot(0);
  const scheme=async mode=>{
    assert.equal(await p.evaluate(()=>app.world.input.scheme),mode);
  };
  const reopen=async(slot,mode)=>{
    const remove=await loadProfile(mode);
    await p.reload();await remove();await ready();await loadSlot(slot,'jetty',id);await scheme(mode);
  };
  const hold=async key=>{
    await p.keyboard.down(key);await menuFrame();await p.keyboard.up(key);await menuFrame();
  };
  const key=async name=>{await p.keyboard.press(name);await menuFrame()};
  const chooseByTab=async name=>{
    for(let i=0;i<36;i++){
      const ok=await p.evaluate(name=>document.activeElement?.matches('.bts-b') && document.activeElement?.innerText.trim().startsWith(name),name);
      if(ok){await wait(170);await key('Enter');return}
      await key('Tab');
    }
    throw Error('No focused '+name);
  };
  const approach=async()=>{
    await p.bringToFront();
    const resume=async()=>{
      const status=await p.evaluate(()=>({paused:app.pause.visible,focus:document.hasFocus(),events:window.focusChanges}));
      if(status.paused){
        console.log('Resume an initial browser focus pause',status);await key('Escape');await vanished('.pause-resume');
        await p.evaluate(()=>advanceFrames(6,false));
      }
      return status.paused;
    };
    await resume();await pressInGame('w',32,true);
    if(await resume())await pressInGame('w',32,true);
    const approach=await p.evaluate(()=>({pos:app.world.player.pos.toArray(),modal:!!document.querySelector('.bts')}));
    console.log('Approach',approach);
    assert.ok(approach.modal,'Reached the starter with W');
    await visible('.bts-starters');await settle();
    const portraits=await p.$$eval('.bts-starters img',images=>images.map(im=>im.naturalWidth));
    console.log('starter portraits',portraits);
    assert.equal(portraits.length,3);assert.ok(portraits.every(w=>w>=96));
  };
  await scheme('th');await approach();
  await key('Escape');await vanished('.bts');await pressInGame('e');
  await visible('.bts-starters');await settle();
  await key('ArrowRight');await key('Enter');await settle();
  assert.match(await p.$eval('.bts-b.sel',el=>el.innerText),/Heximp/);
  await screenshot('two-hands');
  await key('Enter');await vanished('.bts');await p.evaluate(()=>advanceFrames(30));
  assert.equal(await p.evaluate(()=>B.walker()?.species),'heximp');
  assert.equal(await p.evaluate(()=>{app.pauseGame();return app.pause.visible}),true);
  await visible('.pause-resume');await settle();
  for(let i=0;i<10;i++){
    const move=await p.evaluate(()=>{
      const target=app.pause.navRows.findIndex(row=>row.includes(app.pause.petBtn));
      if(target<0)return 'missing';
      const row=app.pause.navRows[target];
      return app.pause.cur[0]!==target?'ArrowDown':app.pause.focused()===app.pause.petBtn?'':row.indexOf(app.pause.petBtn)<app.pause.cur[1]?'ArrowLeft':'ArrowRight';
    });
    if(!move)break;
    assert.notEqual(move,'missing');await hold(move);
  }
  assert.equal(await p.evaluate(()=>app.pause.focused()===app.pause.petBtn),true);
  await hold('Enter');await visible('.bts-card');await settle();
  await chooseByTab('Walk with me');await chooseByTab('Training & evolution');await chooseByTab('Training style');
  await chooseByTab('Focus');await settle();
  assert.equal(await p.evaluate(()=>B.walker().training),'focus');
  await key('Escape');await visible('.bts-actions');await settle();await key('Escape');await vanished('.bts');
  await p.evaluate(()=>advanceFrames(20));
  await screenshot('walking-hex');
  console.log('PASS Two Hands W approach, cancel and reopen, directional starter, Pause, pin, train and return');
  await reopen(1,'km');await approach();
  const pick='.bts-starters button:nth-child(3)';
  await p.click(pick);await settle();await screenshot('mouse-starter');
  await p.click(pick);await vanished('.bts');await p.evaluate(()=>advanceFrames(30));
  assert.equal(await p.evaluate(()=>B.walker()?.species),'deckcrab');
  await p.evaluate(()=>B.givePet('tumblet',5,{nickname:'Skipper'}));
  await party();await p.click('.bts-col.party button:nth-of-type(2)');
  await button('Walk with me','.bts');await button('Close','.bts');
  assert.equal(await p.evaluate(()=>B.walker().nickname),'Skipper');
  await move(-8,7.4);await pressInGame('e');
  const partySlot=i=>'.bts button[data-group=party][data-slot="'+i+'"]';
  const boxSlot=i=>'.bts button[data-group=box][data-slot="'+i+'"]';
  await visible(partySlot(1));await settle();
  await p.click(partySlot(1));await settle();await key('q');await settle();
  await p.click(boxSlot(11));await settle();
  assert.equal(await p.evaluate(()=>B.store.boxes[7][0]?.nickname),'Skipper');
  assert.equal(await p.evaluate(()=>B.walker().species),'deckcrab');
  assert.match(await p.$eval('.bts .sub',el=>el.textContent),/first fit/);
  await screenshot('deposit');
  await p.click(boxSlot(0));await settle();await prefix('Release');await settle();
  await screenshot('keep');await prefix('Keep Skipper');await settle();await key('r');await settle();
  await p.click(boxSlot(5));await settle();await screenshot('storage');
  assert.equal(await p.evaluate(()=>B.store.boxes[0][0]?.nickname),'Skipper');
  await button('Close','.bts');await vanished('.bts');await p.evaluate(()=>advanceFrames(20));
  await p.reload();await ready();await loadSlot(1,'jetty',id);
  assert.equal(await p.evaluate(()=>B.store.boxes[0][0]?.nickname),'Skipper');
  assert.equal(await p.evaluate(()=>B.store.boxes[7].length),0);
  console.log('PASS Keys + Mouse W approach, mouse confirmation, pin, storage kiosk, Q/R, release cancellation, save/reopen');
  // Dispose the service directly while paused in a nested pet screen.
  await party();await button('Training & evolution','.bts');await prefix('Training style');
  await p.evaluate(()=>B.dispose());await vanished('.bts');
  assert.equal(await p.evaluate(()=>B.alive),false);
  await p.reload();await ready();await loadSlot(2,'jetty',id);
  await approach();
  await p.evaluate(()=>B.dispose());await vanished('.bts');
  assert.equal(await p.evaluate(()=>B.store.party.length),0);
  await reopen(0,'th');
  await move(-4,13.5);await talk();await p.evaluate(()=>advanceFrames(24,false));
  assert.equal(await p.evaluate(()=>R.companions[0]?.rec.key),'ivy');
  await pressInGame('g');await visible('.rpg-book');await settle();
  const journalTab=async selector=>{
    for(let i=0;i<40;i++){
      const found=await p.evaluate(selector=>document.activeElement?.matches(selector),selector);
      if(found){await hold('Enter');await settle();return}
      await key('Tab');
    }
    throw Error('Unreachable Journal control '+selector);
  };
  await journalTab('[data-alloc=grit]');
  assert.equal(await p.evaluate(()=>R.attribute('grit').spent),2);
  await journalTab('[data-act=resetStats]');
  assert.equal(await p.evaluate(()=>R.attribute('grit').spent),0);
  await journalTab('[data-tab=party]');await journalTab('[data-practice=craft]');
  assert.equal(await p.evaluate(()=>R.companions[0]?.rec.practice),'craft');
  assert.equal(await p.$eval('[data-practice=craft]',b=>b.getAttribute('aria-pressed')),'true');
  await screenshot('keys-journal');await hold('Escape');await vanished('.rpg-book');
  await p.evaluate(()=>advanceFrames(26,false));
  console.log('PASS Two Hands hire, Tab and Enter through Journal, actual purchase and refund, Craft, close');
  const cancelled=await p.evaluate(async()=>{
    const task=B.start({wild:{species:'tumblet',level:1}});
    B.dispose();
    return [await task,B.active,B.stage.open,!!document.querySelector('.btl'),!!app.world.ctx.paused];
  });
  assert.deepEqual(cancelled,[null,false,false,false,false]);
  console.log('PASS disposals during training, starter and the opening battle transition release their menus and pause state');
  await c.close();
}
async function travel(){
  const c=await start(1120,720);
  await p.evaluate(async()=>{
    const part=(type,pos,props={},scale=[1,1,1])=>({id:type,type,props,scale,rot:0,yaw:0,pos});
    const level={version:1,name:'Trackside friends',settings:{kits:['battle','home']},
      ext:{battle:{rules:{kartRide:true}}},parts:[
        part('start',[0,.03,0]),part('block',[0,-1,0],{},[55,1,55]),
        part('kart_racer',[0,.05,3],{body:'sprocket',paint:'blue',number:8}),
        part('home_f_everyday_cat_pet',[4,0,0]),part('bt_starter',[-6,.02,1])]};
    await app.editor.registry.ensureFor(level);app.enterPlay({level});
  });
  await waitWorld();await p.bringToFront();
  if(await p.evaluate(()=>app.pause.visible))await p.keyboard.press('Escape');
  const position=await p.evaluate(()=>{
    window.W=app.world;window.B=W.ctx.kits.battle;
    B.givePet('tumblet',7);
    window.scout=B.givePet('heximp',8,{nickname:'Scout'});B.walkWith(scout);advanceFrames(40,false);
    window.kart=W.entities.find(e=>e.part?.type==='kart_racer');
    window.carrier=()=>kart.vis.getObjectByName('battle-pet-carrier');
    window.model=()=>(W.ctx.scene||W.ctx.root).getObjectByName('battle-companion');
    W.player.mount(kart);advanceFrames(60);
    return {here:!!carrier(),uid:model()?.userData.walkUid===scout.uid,z:kart.pos.z};
  });
  assert.ok(position.here&&position.uid);
  await pressInGame('w',34,true);
  const distance=await p.evaluate(z=>Math.abs(kart.pos.z-z),position.z);
  console.log('Keyboard drive with passenger',distance);assert.ok(distance>.2);
  await screenshot('kart-ride');
  await p.evaluate(()=>{
    const t=carrier().getWorldPosition(kart.pos.clone()),cam=app.camera;
    cam.position.copy(t);cam.position.x-=1.6;cam.position.z-=2.9;cam.position.y+=1.12;
    cam.lookAt(t);cam.fov=36;cam.updateProjectionMatrix();app.renderer.render(app.scene,cam);
  });
  await screenshot('kart-seat');
  const nap=await p.evaluate(()=>{
    W.player.dismount(true);W.player.teleport([4,.02,1.85],Math.PI);advanceFrames(58,false);
    const bed=W.entities.find(e=>e.part?.type==='home_f_everyday_cat_pet');
    // At this isolated checkpoint the old rectangular bed has a .50 top.
    // The later Cat Nest has an animated cushion at .347.
    const top=bed.object3D.getObjectByName('animPillow') ? .347 : .5;
    const ok=B.restAtBed(scout,bed,{x:0,y:top,z:0});
    advanceFrames(60);
    return {ok,seat:!!carrier(),sleep:model()?.userData.resting===scout.uid,closed:model().userData.pet.rig.lids.visible&&!model().userData.pet.rig.eyes.visible};
  });
  assert.deepEqual(nap,{ok:true,seat:false,sleep:true,closed:true});
  await p.evaluate(()=>{
    const t=model().position.clone(),cam=app.camera;t.y+=.14;
    cam.position.copy(t);cam.position.x+=1.3;cam.position.z+=2.1;cam.position.y+=.86;
    cam.lookAt(t);cam.fov=34;cam.updateProjectionMatrix();app.renderer.render(app.scene,cam);
  });
  await screenshot('resting');
  const wake=await p.evaluate(()=>{
    W.player.teleport([0,.03,-2]);advanceFrames(60);
    return [!!model().visible,!!model().userData.resting,model().userData.walkUid===scout.uid,model().scale.x];
  });
  assert.deepEqual(wake,[true,false,true,1]);await c.close();
  console.log('PASS mounted pinned pet, real keyboard drive, dismount, direct Home pose hook, wake after teleport');
}
// A full box and a sixth party member expose scrollports which an empty
// save cannot. Use game APIs to seed our temporary file, then drive actual
// keyboard and pointer actions, including a disposable release.
async function profiles() {
  const c=await start(800,600,'th');
  const id=await importGame(sample());await loadSlot(0);
  const ids=await p.evaluate(()=>{
    const types=['tumblet','heximp','deckcrab','cometpup','budroll','scorchimp'];
    const roster=[];
    for(let i=0;i<30;i++){
      const nickname=i===29?'Periwinkle':i===5?'Aster at the edge of the sea':'Gust '+(i+1);
      const r=B.givePet(types[i%types.length],5,{toast:false,nickname,shimmer:i===5});
      roster.push(r.uid);
    }
    B.walkWith(B.store.party[5]);
    if(app.world.input.scheme!=='th')throw Error('Keyboard profile did not load');
    advanceFrames(12,false);
    return roster;
  });
  assert.equal(new Set(ids).size,30);
  const key=async code=>{await p.keyboard.press(code);await menuFrame()};
  const size=async (width,height)=>{await p.setViewport({width,height});await settle()};
  const focus=async (selector)=>{
    const data=await p.evaluate(selector=>{
      const b=document.activeElement,r=b.getBoundingClientRect();
      const {x,y}=r;
      return {
        selector,matched:b.matches(selector),label:b.innerText.slice(0,35),
        inView:b.contains(document.elementFromPoint(x+r.width/2,y+r.height/2)),
        width:innerWidth,height:innerHeight,
        clipped:[...document.querySelectorAll('.bts-card,.bts-detail,.bts-body,.bts-col,.bts-grid')]
          .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className)
      };
    },selector);
    console.log('Selection',data);
    assert.ok(data.matched&&data.inView,selector);assert.deepEqual(data.clipped,[]);
  };
  const read=async (name,selector)=>{
    const position=()=>p.$eval('.bts-detail',el=>[el.scrollTop,el.scrollHeight-el.clientHeight]);
    const [top,limit]=await position();assert.equal(top,0);assert.ok(limit>0,'Expected a longer summary');
    await key('PageDown');assert.ok((await position())[0]>0);
    await key('PageUp');assert.equal((await position())[0],0);
    await key(']');assert.ok((await position())[0]>0);
    for(let i=0;i<20 && (await position())[0]<limit-1;i++)await key('PageDown');
    assert.ok(Math.abs((await position())[0]-limit)<=1);
    await focus(selector);await screenshot(name);
    await p.click('.bts-reader button:first-child');await settle();
    assert.ok((await position())[0]<limit);
  };
  await party();await size(640,480);await key('6');await settle();
  const sixth='.bts-col.party button[data-i="5"]';
  await focus(sixth);await read('sixth-profile',sixth);
  await key('Escape');await vanished('.bts');await p.evaluate(()=>advanceFrames(20,false));
  await p.evaluate(()=>{B.openStorage()});await visible('.bts-grid');await settle();
  const last='.bts-grid button[data-slot="23"]';
  // A click first scrolls the grid. The nested menu then rebuilds the
  // controls. The highlight and actual input must stay on the same pet.
  await p.click(last);await settle();await focus(last);await read('last-slot',last);
  await key('r');await settle();
  assert.ok(await p.$eval('.bts-tabs .on',b=>b.textContent.includes('Harbour')));
  await key('Escape');await settle();await focus(last);
  assert.ok(await p.$eval('.bts-tabs .on',b=>b.textContent.includes('Meadow')));
  await key('Enter');await settle();await focus(last);
  await prefix('Release…');await settle();await focus('.bts-actions button:first-child');
  await key('r');await key('Tab');await settle();await focus('.bts-actions .release');
  assert.equal(await p.$$eval('.bts button:not([disabled])',buttons=>buttons.length),2);
  await key('Tab');await focus('.bts-actions button:first-child');
  await screenshot('release-window');await key('Escape');await settle();await focus(last);
  assert.deepEqual(await p.evaluate(()=>B.store.boxes[0].map(r=>r.uid)),ids.slice(6));
  await size(800,600);await screenshot('full-box');await prefix('Release…');await settle();
  await key('Tab');await key('Enter');await settle();
  assert.deepEqual(await p.evaluate(()=>B.store.boxes[0].map(r=>r.uid)),ids.slice(6,-1));
  await button('Close','.bts');await vanished('.bts');await p.reload();await ready();await loadSlot(0,'jetty',id);
  const after=await p.evaluate(()=>({party:B.store.party.map(r=>r.uid),box:B.store.boxes[0].map(r=>r.uid),walker:B.walker()?.uid}));
  assert.deepEqual(after,{party:ids.slice(0,6),box:ids.slice(6,-1),walker:ids[5]});
  await c.close();
  console.log('PASS 640×480 and 800×600, sixth party member, last box slot, keyboard and mouse reading, cross-box cancel, guarded release and reload');
}
const shelf=async()=>{
  await exercisePetShelf(browser,{file,screen:out+'/pet-shelf.jpg',requireNavigation:true});
  await exerciseNotice(browser,file);
};
const failures=[];
try {
  const tests={author,voyage,stress,controls,travel,shelf,profiles,held,replace,gear},target=process.argv[2];
  assert.ok(!target||Object.hasOwn(tests,target),'Unknown exercise '+target);
  for(const [name,run] of Object.entries(tests)){
    if(target && target!==name && !(target==='controls'&&name==='travel'))continue;
    try { console.log('Starting',name);await run(); }
    catch(e){
      failures.push(name);console.log('FAIL',name,String(e.stack||e));
      try{
        const state=await p.evaluate(()=>({
          kind:window.B?.hud?.pending?.spec?.kind,actor:window.app?.world?.player?.pos,events:window.focusChanges,ui:window.__tbUi?.uiState(),
          buttons:[...document.querySelectorAll('button')].filter(b=>b.offsetWidth).slice(-22).map(b=>b.innerText.slice(0,40)),
          text:document.body.innerText.slice(-450)
        }));console.log('State',JSON.stringify(state));await screenshot('failure-'+name);
        await p.browserContext().close();
      }catch(f){console.log(String(f))}
    }
  }
  assert.deepEqual(issues,[]);
  assert.deepEqual(failures,[]);
  console.log('PASS offline Windward Club browser checks',process.argv[2]||'all');
}finally{await browser.close()}
