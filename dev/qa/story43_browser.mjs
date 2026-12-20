// Offline file:// run. Puppeteer uses temporary profiles and fresh storage,
// so the import, new files and reloads cannot touch a maker's saves.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer} from './lib.mjs';
const out = process.env.STORY_SHOTS || '../story43-shots';
mkdirSync(out,{recursive:true});
const P=await puppeteer();
const browser=await P.launch({headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
const url=pathToFileURL('../Toybox-Builder.html').href+'?notitle';
let p;
const issues=[];
async function start(width,height) {
  const context=await browser.createBrowserContext();
  p=await context.newPage();
  p.setDefaultNavigationTimeout(150000);p.setDefaultTimeout(60000);
  p.on('pageerror',e=>{issues.push(e.stack);console.log('pageerror',e.stack)});
  p.on('console',m=>{if(m.type()==='error'){issues.push(m.text());console.log('error',m.text().slice(0,240))}});
  await p.setOfflineMode(true);
  await p.setViewport({width,height});
  await p.goto(url);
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
  },{timeout:45000,polling:100},scope,text);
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
  },{timeout:45000,polling:100},scope,text);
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
// A global button animation used to grow both reply hit areas by 25% on
// entry. Sample the actual rectangles during the transition as well as after.
async function checkReplies() {
  const report=await p.$eval('.hn-dlg.sd:not(.tb-hidden)',async box=>{
    const list=box.querySelector('.hn-choices'),buttons=[...list.querySelectorAll('button')];
    const samples=[];
    const end=performance.now()+350;
    do {
      const wrap=list.getBoundingClientRect();
      const positions=buttons.map(x=>x.getBoundingClientRect());
      const clipped=positions.some(r=>r.left<wrap.left-1||r.right>wrap.right+1||r.top<wrap.top-1||r.bottom>wrap.bottom+1);
      const overlaps=positions.some((r,i)=>positions.slice(i+1).some(s=>r.left<s.right&&s.left<r.right&&r.top<s.bottom&&s.top<r.bottom));
      samples.push({clipped,overlaps});
      await new Promise(resolve=>requestAnimationFrame(resolve));
    } while(performance.now()<end);
    return {samples:samples.length,buttons:buttons.length,failures:samples.filter(s=>s.clipped||s.overlaps)};
  });
  console.log('Reply layout',report);
  assert.equal(report.buttons,2);
  assert.deepEqual(report.failures,[]);
}
try {
  const fixture=out+'/export.json';
  let created,code;
  if(process.argv.includes('--replay')){
    ({created,code}=JSON.parse(readFileSync(fixture,'utf8')));
    console.log('Replay of existing export. Skipped project authoring.');
  }else{
  const author=await start(1160,820);
  await p.evaluate(()=>{
    const part=(type,pos,scale)=>({type,id:type,pos,scale:scale||[1,1,1],props:{},rot:0,yaw:0});
    const level={version:1,name:'Lantern Pier',settings:{sky:'sunset',kits:{rpg:true,home:false}},parts:[
      part('start',[0,.02,0]),part('block',[0,-1,0],[16,1,16]),part('goal_star',[5,.9,0])]};
    app.editor.replaceLevel(level,'Lantern Pier');
    board.makeLevelAGame(app.editor);board.openGameBoard(app.editor,{sheet:'settings'});
  });
  assert.deepEqual(await p.evaluate(()=>board.currentGame().systems),{rpg:true});
  await button('Quests and defaults…');
  await button('+ Blank quest','.tbCampaign');
  await change('.tbCampaign input[aria-label=Name]','Night crossing');
  await check('Starts by itself');
  await button('Choice','.tbCampaign');
  await p.click('.tbCampaign button[title="Delete step"]');
  await p.waitForSelector('.tbCampaign .rpe-option');
  await change('.tbCampaign .rpe-option > label > input','Light the beacon',0);
  await change('.tbCampaign .rpe-option > label > input','beacon',1);
  await change('.tbCampaign .rpe-option > label > input','Ring the bell',3);
  await change('.tbCampaign .rpe-option > label > input','bell',4);
  await check('Use RPG throughout');
  await p.click('.tbCampaign .rpe-option:nth-of-type(2) summary');
  await change('.tbCampaign .rpe-option:nth-of-type(2) .rpe-conditions input[aria-label="Score to change"]','Courage');
  await change('.tbCampaign .rpe-option:nth-of-type(2) .rpe-conditions input[aria-label="Change score"]','3');
  await p.click('.tbCampaign .rpe-option:nth-of-type(2) summary');
  await p.click('.tbCampaign .rpe-main > .rpe-more summary');
  const previewPaths=await p.$eval('.tbCampaign .rpe-main > .rpe-more',e=>e.innerText);
  assert.ok(previewPaths.includes('Courage +3')&&previewPaths.includes('bell on'));
  await p.evaluate(()=>document.querySelector('.tbCampaign .rpe-main > .rpe-more').scrollIntoView({block:'center'}));
  await screenshot('branch-preview');
  await p.click('.tbCampaign .rpe-main > .rpe-more summary');
  await p.evaluate(()=>document.querySelector('.rpe-branches').scrollIntoView({block:'center'}));
  await dimensions('.tbCampaign');await screenshot('campaign-editor');
  await button('RPG defaults','.tbCampaign');
  await change('.tbCampaign input[aria-label="Start level"]','5');
  await p.click('.tbCampaign [aria-label="Reset for Start level"]');
  assert.equal(await p.$eval('.tbCampaign input[aria-label="Start level"]',x=>x.value),'1');
  await change('.tbCampaign input[aria-label="Start level"]','6');
  await change('.tbCampaign input[aria-label="Loot rate"]','0');
  await check('Map screen','.tbCampaign',false);
  await dimensions('.tbCampaign');
  await screenshot('defaults');
  await button('Apply changes','.tbCampaign');
  await button('Story paths…');
  await button('Use The last ferry','.tbAreas');
  await p.click('.tbAreas summary');
  await check('Keep story scores');await check('Keep hero and companions');
  await button('Apply changes','.tbAreas');
  created=await p.evaluate(()=>{
    board.flush();
    const g=board.currentGame();
    return {id:g.id,quest:g.story.quests?.[0],rpg:g.systems.rpg,n:g.options.threads?.scenes?.length};
  });
  console.log('Saved',created);
  assert.equal(created.quest.name,'Night crossing');assert.equal(created.quest.autoStart,true);
  assert.equal(created.quest.steps.length,1);assert.equal(created.quest.steps[0].type,'choice');
  assert.equal(created.quest.steps[0].options[1].set[0].flag,'bell');
  assert.equal(created.quest.steps[0].options[1].story.delta,3);
  assert.equal(created.rpg.startLevel,6);assert.equal(created.rpg.lootRate,0);assert.equal(created.n,7);
  assert.equal(created.rpg.map,false);
  console.log('Reloading',p.url());await p.reload({timeout:150000});await ready();
  const id=await p.evaluate(id=>{
    board.openGame(id);const g=board.currentGame();
    window.share=__tbShare.openGameExport(g);
    return g.story.quests[0].id;
  },created.id);
  assert.equal(id,created.quest.id);
  await p.waitForFunction(()=>window.share?.code);
  code=await p.evaluate(()=>share.code);
  console.log('Saved and reopened project, export length',code.length);
  writeFileSync(fixture,JSON.stringify({created,code}));
  await author.close();
  }

  const player=await start(960,680);
  await p.evaluate(text=>{window.importView=__tbShare.openImport({text})},code);
  await p.waitForSelector('[data-act=add-open]',{visible:true});await p.click('[data-act=add-open]');
  await p.waitForFunction(()=>board.currentGame()?.story?.quests?.length===1);
  const imported=await p.evaluate(()=>{
    const g=board.currentGame();
    return {id:g.id,quest:g.story.quests[0],settings:g.systems.rpg};
  });
  assert.deepEqual(imported.quest,created.quest);assert.deepEqual(imported.settings,created.rpg);
  console.log('Fresh profile imported identical quest and RPG defaults');
  await p.evaluate(()=>{board.editLevel('l1');app.enterPlay()});
  await waitWorld();
  const preview=await p.evaluate(()=>({
    level:app.world.ctx.kits.rpg.level,
    question:app.world.ctx._npcHub?.dlg?.text, choices:app.world.ctx._npcHub?.dlg?.choices.map(o=>o.label),
    durable:app.world.ctx.save.active,
  }));
  assert.equal(preview.level,6);
  assert.deepEqual(preview.choices,['Light the beacon','Ring the bell']);
  assert.equal(preview.durable,false);
  console.log('Editor preview',preview);
  await checkReplies();
  await screenshot('question');
  await p.evaluate(()=>{app.exitPlay();board.closeGameBoard();const r=app.playGame(board.currentGame(),{from:'l1'});r.start(0)});
  await waitWorld();
  await p.evaluate(()=>app.runner.save.commit());
  console.log('Reloading',p.url());await p.reload({timeout:150000});await ready();
  await p.evaluate(id=>{board.openGame(id);board.closeGameBoard();app.playGame(board.currentGame(),{from:'l1'}).start(0)},imported.id);
  await waitWorld();
  const restored=await p.evaluate(()=>app.world.ctx._npcHub?.dlg?.choices.map(o=>o.label));
  assert.deepEqual(restored,preview.choices);
  console.log('Restored active question');

  // The question may be dismissed and recovered from the Journal. Keyboard
  // events use actual controls, with manual frame advancement for determinism.
  const pressInGame=async key=>{
    await p.keyboard.down(key);
    await p.evaluate(()=>advanceFrames(3,false));
    await p.keyboard.up(key);
    await p.evaluate(()=>advanceFrames(4,false));
  };
  const menuFrame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const pressInMenu=async key=>{
    await p.keyboard.down(key);await menuFrame();
    await p.keyboard.up(key);await menuFrame();
  };
  const focused=()=>p.evaluate(()=>document.activeElement?.textContent.trim());
  const openSave=slot=>p.evaluate((game,slot)=>JSON.parse(localStorage.getItem('toybox.save.'+game+'.'+slot)||'null'),imported.id,slot);
  const storyText=()=>p.$eval('.tbThreads',el=>el.innerText);
  await pressInGame('Escape');
  await p.evaluate(()=>advanceFrames(75,false));
  assert.equal(await p.evaluate(()=>!!app.world.ctx._npcHub?.dlg),false);
  await p.keyboard.press('g');
  await p.waitForSelector('.rpg-book',{visible:true});
  await button('Quests','.rpg-book');
  await p.waitForSelector('.rpg-book [data-answer]',{visible:true});
  if(created.rpg.map===false)assert.equal(await p.$('.rpg-book button[data-tab=map]'),null);
  assert.equal(await focused(),'Quests');
  await p.keyboard.press('Tab');assert.equal(await focused(),'Party');
  await p.keyboard.down('Shift');await p.keyboard.press('Tab');await p.keyboard.up('Shift');
  assert.equal(await focused(),'Quests');
  assert.match(await p.$eval('.rpg-book footer',el=>el.textContent),/Lantern Pier/);
  console.log('Journal tabs obey Map screen, focus moves by Tab and Shift+Tab, footer displays the level name.');
  await dimensions('.rpg-book');await screenshot('deferred');
  await p.keyboard.press('f');
  await p.evaluate(()=>advanceFrames(80));
  assert.deepEqual(await p.evaluate(()=>app.world.ctx._npcHub.dlg.choices.map(c=>c.label)),restored);
  const focusedReply=()=>p.evaluate(()=>document.activeElement?.getAttribute('aria-label'));
  assert.equal(await focusedReply(),'Light the beacon');
  await pressInGame('Tab');assert.equal(await focusedReply(),'Ring the bell');
  await p.keyboard.down('Shift');await pressInGame('Tab');await p.keyboard.up('Shift');
  assert.equal(await focusedReply(),'Light the beacon');
  await pressInGame('ArrowDown');
  assert.equal(await p.evaluate(()=>app.world.ctx._npcHub.dlg.sel),1);
  assert.equal(await focusedReply(),'Ring the bell');
  assert.equal(await p.$eval('.hn-choice[aria-current=true]',el=>el.getAttribute('aria-label')),'Ring the bell');
  await checkReplies();
  await screenshot('selection');
  await pressInGame('Enter');
  const result=await p.evaluate(id=>({
    done:app.world.ctx.kits.rpg.questState(id),bell:app.runner.save.getFlag('bell'),beacon:app.runner.save.getFlag('beacon'),
    selected:Object.values(app.runner.save.data.rpg.quests[id].answers)
  }),created.quest.id);
  console.log('Deferred, opened Journal, selected by keyboard',result);
  assert.deepEqual(result,{done:'done',bell:true,beacon:false,selected:['Ring the bell']});
  await p.evaluate(()=>{advanceFrames(32);app.pauseGame()});
  await button('Story •');
  await menuFrame();
  assert.equal(await focused(),'Nell  ·  The last ferry');
  await pressInMenu('Enter');
  assert.equal(await focused(),'Send the medicine');
  await p.keyboard.press('Tab');assert.equal(await focused(),'Let Bram sail');
  await p.keyboard.down('Shift');await p.keyboard.press('Tab');await p.keyboard.up('Shift');
  assert.equal(await focused(),'Send the medicine');
  console.log('Tab and Shift+Tab stay in both the active quest and Story. Focused replies match the keyboard selection.');
  await pressInMenu('ArrowDown');
  assert.equal(await focused(),'Let Bram sail');
  await pressInMenu('ArrowUp');
  assert.equal(await focused(),'Send the medicine');
  await dimensions('.tbThreads');await screenshot('story-reader');
  await pressInMenu('Enter');
  assert.match(await storyText(),/Mercy \+15/);
  assert.equal(await focused(),'Stay until dawn');
  await pressInMenu('Enter');
  assert.match(await storyText(),/Bram and Nell \+10/);
  assert.equal(await focused(),'Watch the sunrise');
  await pressInMenu('Enter');
  assert.match(await storyText(),/Ending • A light across the water/);
  await screenshot('ending');
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.tbThreads button')].some(el=>el.textContent==='New Game Plus • File 3')));
  const source=await openSave(0);
  assert.ok(source?.finished&&source.flags['read.light']&&source.flags.bell);
  assert.equal(source.storyChoices.bell.label,'Send the medicine');
  assert.equal(source.rpg.quests[created.quest.id].st,'done');
  assert.equal(source.vars.Mercy,15);
  if(created.quest.steps[0].options[1].story)assert.equal(source.vars.Courage,3);
  await button('New Game Plus • File 2','.tbThreads');
  await screenshot('confirmation');
  await button('Cancel','.tbThreads');assert.equal(await openSave(1),null);
  await button('New Game Plus • File 2','.tbThreads');
  await button('Create new file','.tbThreads');
  const dest=await openSave(1),original=await openSave(0);
  assert.equal(dest.vars.cycle,1);assert.equal(dest.vars.Mercy,15);
  if(created.quest.steps[0].options[1].story)assert.equal(dest.vars.Courage,3);
  assert.ok(dest.flags['memory.light']);assert.ok(!dest.flags['read.light']&&!dest.flags.bell&&!dest.finished);
  assert.equal(dest.rpg.lvl,source.rpg.lvl);assert.equal(dest.rpg.bag,undefined);assert.equal(dest.rpg.quests,undefined);
  // A title transition may touch a timestamp or elapsed time. Verify the
  // selected story, RPG progress and flags all remain with the first player.
  for(const k of ['flags','storyChoices','rpg','vars','finished'])assert.deepEqual(original[k],source[k]);
  console.log('Made and cancelled a request, then created a distinct second file. Source remains complete.');
  await p.setViewport({width:840,height:650});
  await p.reload({timeout:150000});await ready();
  await p.evaluate(id=>{board.openGame(id);board.closeGameBoard();app.playGame(board.currentGame(),{from:'l1'}).start(1)},imported.id);
  await waitWorld();
  const next=await p.evaluate(id=>({level:app.world.ctx.kits.rpg.level,state:app.world.ctx.kits.rpg.questState(id),
    choices:app.world.ctx._npcHub?.dlg?.choices.map(c=>c.label),cycle:app.runner.save.getVar('cycle'),plus:app.runner.save.getFlag('memory.light')}),created.quest.id);
  assert.deepEqual(next,{level:dest.rpg.lvl,state:'active',choices:restored,cycle:1,plus:true});
  await p.click('.hn-choice[data-i="0"]');await p.evaluate(()=>advanceFrames(45));
  assert.ok(await p.evaluate(()=>app.runner.save.getFlag('beacon')));
  // Synthetic standard gamepad via Chromium's Gamepad API. Reach Story
  // directly from the pause card. This does not simulate a physical device.
  await p.evaluate(()=>{
    window.inputPad={index:0,id:'Synthetic QA pad',connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[inputPad]});
    app.pauseGame();
  });
  const pressPad=async i=>{
    await p.evaluate(i=>{inputPad.buttons[i].pressed=true},i);
    await menuFrame();
    await p.evaluate(i=>{inputPad.buttons[i].pressed=false},i);
    await menuFrame();
  };
  await menuFrame();
  for(let n=0;n<3;n++)await pressPad(13);
  assert.ok(await p.evaluate(()=>app.pause.focused()===app.pause.storyBtn));
  await pressPad(0);
  await p.waitForSelector('.tbThreads[open]',{visible:true,timeout:12000});
  assert.match(await storyText(),/A familiar crossing/);
  await dimensions('.tbThreads');await screenshot('second-journey');
  await pressPad(1);
  await p.waitForFunction(()=>!document.querySelector('.tbThreads'));
  await menuFrame();await menuFrame();await menuFrame();await menuFrame();await menuFrame();
  await pressPad(0);
  await p.waitForSelector('.tbThreads[open]',{visible:true,timeout:12000});
  for(let n=0;n<4 && !(await focused()).includes('A familiar crossing');n++)await pressPad(13);
  assert.equal(await focused(),'Nell  ·  A familiar crossing');
  await pressPad(0);assert.equal(await focused(),'Build together');
  await pressPad(0);assert.equal(await focused(),'Watch the sunrise');
  await pressPad(0);
  console.log('Simulated pad reached Story from Pause, backed out, returned, and chose the second-journey ending.');
  const fresh=await openSave(1);
  assert.ok(fresh.flags.boat_fixed&&fresh.flags.beacon&&fresh.finished);
  assert.equal(fresh.vars.Mercy,35);
  assert.equal((await openSave(0)).vars.Mercy,15);
  console.log('Reopened second file, picked alternate quest by mouse and played the New Game Plus scene.',next);
  // Use the remaining file from scratch for the other ending. Occupying it
  // should now prevent creating any further journey without deleting a save.
  await p.reload({timeout:150000});await ready();
  await p.evaluate(id=>{board.openGame(id);board.closeGameBoard();app.playGame(board.currentGame(),{from:'l1'}).start(2)},imported.id);
  await waitWorld();
  await p.click('.hn-choice[data-i="1"]');
  await p.evaluate(()=>{advanceFrames(45);app.pauseGame()});
  await button('Story •');
  await button('Nell  ·  The last ferry','.tbThreads');
  await button('Let Bram sail','.tbThreads');
  await button('Wait for calmer water','.tbThreads');
  await button('Remember the bay','.tbThreads');
  assert.match(await storyText(),/Ending • A quiet shore/);
  assert.match(await storyText(),/New Game Plus needs a free slot/);
  const last=await openSave(2);
  assert.ok(last.finished&&last.flags['read.mist']&&!last.flags['read.light']&&last.flags.bram_home);
  assert.ok((await openSave(0)).flags['read.light']);
  assert.ok((await openSave(1)).flags.boat_fixed);
  await screenshot('quiet-shore');
  console.log('Independent file three reached A quiet shore. No empty slot offered, both earlier files intact.');
  await player.close();
  assert.deepEqual(issues,[]);
  console.log('PASS offline campaign editor, export, import, preview, reload, keyboard, journal, story and New Game Plus');

} catch(err) {
  if(p&&!p.isClosed()){
    console.log(await p.evaluate(()=>({text:document.body.innerText.slice(-1100),mode:window.app?.mode,focused:document.activeElement?.outerHTML?.slice(0,160)})));
    await screenshot('failure');
  }
  throw err;
} finally { await browser.close(); }
