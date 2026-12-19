// Offline UI and keyboard play. A disposable Chromium profile owns all files
// and slot writes. Run after creating ../Toybox-Builder.html.
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, watch, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {puppeteer, opt} from './lib.mjs';
import {findSavedLevel} from '../../src/core/LevelStore.js';

const out = resolve(opt('out','../pipe-browser'));
const file=resolve(opt('file','../Toybox-Builder.html'));
mkdirSync(out,{recursive:true});
const P = await puppeteer(); // takes a dev/qa heavy slot
const b = await P.launch({protocolTimeout:300000,headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg = await b.newPage();
const errors = [], log = (...x) => console.log(...x);
const ev = (f,...args) => pg.evaluate(f,...args);
const wait = (f,...args) => pg.waitForFunction(f,{timeout:180000,polling:120},...args);
const shot = name => pg.screenshot({type:'jpeg',quality:91,path:resolve(out,name+'.jpg')});
// Watch a fresh directory. A previous run can never satisfy the download.
function downloaded(dir){
  return new Promise((ok,fail)=>{
    const inspect=()=>{
      const f=readdirSync(dir).find(n=>n.endsWith('.level.toybox'));
      if(f){clearTimeout(end);watcher.close();ok(resolve(dir,f));}
    };
    const watcher=watch(dir,inspect);
    const end=setTimeout(()=>{watcher.close();fail(Error('The level file did not reach disk'));},60000);
    inspect();
  });
}
async function guideLayout(){
  const layout=await ev(()=>{
    const rects=[...document.querySelectorAll('.glass-guide:not([hidden]) .gp-badge:not([hidden]), .glass-guide:not([hidden]) .gp-tip')]
      .map(el=>el.getBoundingClientRect());
    const outside=rects.some(r=>r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight);
    const overlap=rects.some((r,i)=>rects.slice(i+1).some(o=>r.left<o.right&&r.right>o.left&&r.top<o.bottom&&r.bottom>o.top));
    return {width:innerWidth,height:innerHeight,panels:rects.length,outside,overlap};
  });
  log('Fork labels and prompt',layout);
  assert(layout.panels===3&&!layout.outside&&!layout.overlap);
}
const button = async label => {
  const el = await wait(txt => [...document.querySelectorAll('button')].find(b => b.textContent.trim()===txt && b.offsetWidth), label);
  await el.asElement().click();
  await el.dispose();
};
const name = 'Glassworks • Bell Harbour';
const start = async () => {
  await wait(() => !!window.app?.editor);
  await pg.keyboard.press('Escape');
  await ev(async () => { app.renderer.setAnimationLoop(null); await app.loadPlay(); });
};
const tick = async (n,stop='') => ev((n,stop) => {
  const w=app.world,net=w.pipes,p=w.player;
  let t=0;
  for(;t<n;t++){
    w.update(1/60); app.hud.update(1/60); app.particles.update(1/60);
    const r=net.ride;
    if ((stop==='ride'&&r)||(stop==='guide'&&r?.guide)||(stop==='pocket'&&r?.pocket===1)||
        (stop==='gate'&&r?.gateWait>.14)||(stop==='merge'&&r?.n.k==='fork'&&r?.n.center.z>5&&!r?.passed)||
        (stop==='out'&&!r)||(stop==='win'&&w.game.finished))break;
  }
  app.env.update(1/60,p.pos);app.renderer.render(app.scene,app.camera);
  return {frames:Math.min(n,t+1),time:+w.ctx.time.toFixed(2),at:p.pos.toArray().map(v=>+v.toFixed(3)),n:net.ride?.n.k,
    pocket:net.ride?.pocket,choice:net.ride?.choice?.name,holds:[...(p._holds?.keys()||[])],dead:p.dead,
    deaths:w.game.deaths,hearts:w.game.hearts,coins:w.game.coins,won:w.game.finished,guide:document.querySelector('.glass-guide:not([hidden])')?.innerText};
},n,stop);
try {
  log('Offline browser',await b.version());
  pg.setDefaultTimeout(180000);
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
  await pg.setOfflineMode(true);
  await pg.setViewport({width:1200,height:800});
  await pg.goto(pathToFileURL(file).href+'?notitle',{timeout:180000});
  await start();
  await pg.click('[data-tip="Browse Toy Sets"]');
  await button('Showcase levels');
  const card = await wait(name=>[...document.querySelectorAll('.tb-showcase')].find(card=>card.innerText.includes(name)),name);
  const open = await card.asElement().$('button.primary');
  await open.evaluate(el=>el.scrollIntoView({block:'center'}));
  const label = await card.evaluate(el=>el.innerText);
  log('Showcase menu',label);
  assert(!label.includes('unavailable'));
  await open.click();
  await wait(name=>app.store.getLevel().name===name,name);
  await ev(()=>{app.editor.autosave.flush();app.editor.frameLevel(true);app.editor.update(.05);app.renderer.render(app.scene,app.camera)});
  const original = await ev(()=>app.store.toJSON());
  assert(original.parts.some(p=>p.props.pocket));
  log('Original pieces',original.parts.length);
  await pg.reload({timeout:180000});
  await start();
  const saved = await ev(()=>app.store.toJSON());
  assert.deepEqual(saved.parts,original.parts); assert.equal(saved.name,name);
  log('Reload kept all',saved.parts.length,'parts, props and poses');
  await ev(()=>{app.editor.ui.openShare('export')});
  await wait(()=>!!document.querySelector('.tbs-codefull')?.value);
  const code=await ev(()=>document.querySelector('.tbs-codefull').value);
  assert.match(code,/^TB2\.Lz\./);
  writeFileSync(resolve(out,'Bell-Harbour.code.txt'),code+'\n');
  const downloads=mkdtempSync(resolve(out,'download-'));
  await b.defaultBrowserContext().setDownloadBehavior({policy:'allow',downloadPath:downloads});
  await pg.click('[data-act="download"]');
  const disk=await downloaded(downloads);
  const raw=readFileSync(disk);
  assert.equal(JSON.parse(raw.toString('utf8')).format,'toybox-share');
  writeFileSync(resolve(out,'Bell-Harbour.level.toybox'),raw);
  log('Downloaded plain file',raw.length,'bytes');
  await pg.keyboard.press('Escape');
  await wait(()=>!document.querySelector('.tbs-back'));
  await ev(()=>{window.__tbShare.openImport()});
  const [chooser]=await Promise.all([pg.waitForFileChooser(),pg.click('[data-act="open-file"]')]);
  await chooser.accept([disk]);
  await wait(()=>document.querySelector('.tbs-card[data-kind="level"]'));
  await pg.click('[data-act="save"]');
  await wait(()=>!!localStorage.getItem('toybox.levels.v1'));
  const library = await ev(()=>JSON.parse(localStorage.getItem('toybox.levels.v1')));
  const slots=Object.keys(library);
  const imported=findSavedLevel(name,library);
  assert.equal(imported.parts.length,original.parts.length);
  const authored=course=>course.parts.filter(p=>p.type.startsWith('glass_')).map(({type,pos,rot,props})=>
    [type,pos,rot,props.pocket,props.courier,props.prefer,props.disable,props.output,props.$motion]);
  assert.deepEqual(authored(imported),authored(original));
  log('UI export, file chooser and import. Share code',code.length,'characters, slots',slots);
  await pg.keyboard.press('Escape');
  await ev(()=>{app.editor.frameLevel(true);app.editor.update(.05);app.renderer.render(app.scene,app.camera)});
  await pg.keyboard.press('Tab');
  await wait(()=>app.mode==='play'&&app.world?.pipes);
  log('Start',await tick(1));
  await shot('01-approach');
  await pg.keyboard.down('w');
  const entered=await tick(110,'ride'); log('Walk to dock',entered); assert.equal(entered.n,'mouth');
  await pg.keyboard.up('w');
  const approach=await tick(100,'guide');log('Early guidance',approach);
  assert(approach.guide.includes('shelter'));
  await tick(11); await guideLayout(); await shot('02-choice');
  await pg.keyboard.down('Space');
  const pocket=await tick(95,'pocket');log('Shelter',pocket); assert.equal(pocket.pocket,1);
  await tick(25); await guideLayout(); await shot('03-bell');
  await tick(30);
  await pg.keyboard.up('Space');
  const gate=await tick(360,'gate');log('Gate',gate);
  assert.equal(gate.n,'gate'); await shot('04-shutter');
  const merge=await tick(260,'merge');log('Merge',merge);
  assert.equal(merge.n,'fork'); assert.equal(merge.hearts,3);
  await tick(14); await shot('05-merge');
  const released=await tick(220,'out');log('Released',released);
  assert(!released.holds.length&&released.at[2]>14);
  await pg.keyboard.down('w');
  const win=await tick(140,'win'); await pg.keyboard.up('w');
  log('Star',win); assert(win.won&&!win.dead);
  await shot('06-finish');
  await ev(()=>app.exitPlay());
  assert(await ev(()=>!document.querySelector('.glass-guide')));
  // Exercise the real numeric inspector at both ends of the speed slider. On the fast
  // run, tap the indicated Jet key for one frame before entering the fork.
  for(const speed of [24,2]){
    await ev(()=>{
      const ed=app.editor,dock=ed.store.parts.find(p=>p.type==='glass_mouth'&&p.props.mode==='entrance');
      ed.setTool('select');ed.setSelection([dock.id]);ed.update(.03);ed.ui.renderPanel();
    });
    await ev(()=>{
      const el=document.querySelector('[data-tb="prop:speed"] input.tb-num');
      el.scrollIntoView({block:'center'});el.focus();el.select();
    });
    await pg.keyboard.type(String(speed));
    assert.equal(await ev(()=>document.activeElement.value),String(speed));
    await pg.keyboard.press('Enter');
    log('Typed speed',speed,await ev(()=>app.editor.selectedParts()[0]?.props.speed));
    await wait(speed=>app.editor.selectedParts()[0]?.props.speed===speed,speed);
    await pg.keyboard.press('Tab');
    await wait(()=>app.mode==='play'&&app.world?.pipes);
    if(speed===24)await pg.setViewport({width:760,height:480});
    await tick(1);await pg.keyboard.down('w');
    const entry=await tick(110,'ride');await pg.keyboard.up('w');assert.equal(entry.n,'mouth');
    if(speed===24){
      const near=await tick(60,'guide');assert(near.guide.includes('Jet'));
      const choice=await ev(()=>[...document.querySelectorAll('.gp-badge:not([hidden])')].find(el=>el.innerText.includes('Jet')).querySelector('kbd').innerText);
      const key=choice.toLowerCase();
      await pg.keyboard.down(key);const picked=await tick(1);await pg.keyboard.up(key);
      log('Fast route key',choice,'early overlay',picked.guide);
      assert(/picked/i.test(picked.guide));
      await tick(8);await guideLayout();await shot('08-fast');
    }
    const arrival=await tick(2100,'out');assert(!arrival.holds.length&&arrival.at[2]>14);
    await pg.keyboard.down('w');const result=await tick(160,'win');await pg.keyboard.up('w');
    log('Inspector speed',speed,result);
    assert(result.won&&!result.dead&&!result.deaths);
    assert.equal(result.coins,speed===24?15:10);
    await ev(()=>app.exitPlay());
    if(speed===24)await pg.setViewport({width:1200,height:800});
  }

  // Build a three-section 57.375 m bridge between two hand-authored, rotated docks.
  await ev(()=>{
    const ed=app.editor;
    ed.replaceLevel({version:1,name:'Bridge test',parts:[],settings:{}},'Clear QA course');
    const yaw=37, a=yaw*Math.PI/180;
    const [dock]=ed.addParts([
      {type:'glass_mouth',pos:[0,0,0],rot:0,yaw,scale:[1,1,1],props:{trim:'sky',$group:'Bridge'}},
      {type:'glass_mouth',pos:[61.375*Math.sin(a),0,61.375*Math.cos(a)],rot:2,yaw,scale:[1,1,1],props:{trim:'sky',$group:'Bridge'}},
    ],'Align docks');
    ed.setTool('select');ed.setSelection([dock.id]);
    ed.frameLevel(true);ed.update(.03);app.renderer.render(app.scene,app.camera);
  });
  await wait(()=>document.querySelector('select[aria-label="Forward length"]'));
  const helper=await ev(()=>{
    const el=document.querySelector('select[aria-label="Forward length"]');
    el.scrollIntoView({block:'center'});return el.selectedOptions[0].textContent;
  });
  log('Bridge suggestion',helper);assert(helper.includes('57.375 m')&&helper.includes('Joins'));
  await shot('07-builder');
  await button('Add at forward');
  const custom=await ev(()=>{
    const e=app.editor,q=e.selectedParts()[0];
    e.history.undo();const before=e.store.parts.length;e.history.redo();
    e.autosave.flush();
    return {q,before,after:e.store.parts.length};
  });
  assert.equal(custom.q.type,'glass_tube');assert.equal(custom.q.yaw,37);assert.equal(custom.q.props.length,19.125);
  assert.equal(custom.before,2);assert.equal(custom.after,5);
  log('Bridge placed, undo and redo',custom);
  await pg.reload({timeout:180000});await start();
  const check=await ev(()=>{
    const e=app.editor;
    const selected=e.store.parts.find(p=>p.type==='glass_tube');
    e.setTool('select');e.setSelection([selected.id]);
    e.frameLevel(true);e.update(.03);app.renderer.render(app.scene,app.camera);
    return {length:selected.props.length,yaw:selected.yaw,count:e.store.parts.length,group:e.store.parts.every(p=>p.props.$group==='Bridge')};
  });
  assert.deepEqual(check,{length:19.125,yaw:37,count:5,group:true});
  await wait(()=>document.body.innerText.includes('5 connected'));
  const links=await ev(()=>{
    app.enterPlay();const w=app.world;
    const p=w.player,n=w.pipes.nodes[0];
    p.pos.copy(n.lip.at);p.pos.y-=.78;
    w.update(1/60);
    return w.pipes.nodes.map(n=>n.ends.filter(s=>s.next).length);
  });
  assert.deepEqual(links,[1,1,2,2,2]);
  const end=await tick(700,'out');
  log('Bridge exit after reload',links,end);
  assert(!end.holds.length&&end.at[0]>37&&end.at[2]>48);
  await ev(()=>app.exitPlay());
  // Re-open the older showcase using its original identifier. Walk into
  // the dock from the original start and let the fork choose the high route.
  const legacy=await ev(async()=>{
    const reg=app.editor.registry,level=await reg.showcaseLevel('meadow:glass');
    await reg.ensureFor(level);
    app.enterPlay({level});
    return level.name;
  });
  assert.equal(legacy,'Glassworks • The High Road');
  await tick(1);await pg.keyboard.down('w');
  const high=await tick(110,'ride');await pg.keyboard.up('w');
  assert.equal(high.n,'mouth');
  const other=await tick(580,'out');
  log('The High Road via the original identifier',other);
  assert(!other.holds.length&&other.at[0]>14&&other.at[1]>8&&!other.dead);
  await ev(()=>app.exitPlay());
  assert.deepEqual(errors,[]);
  log('PASS old showcase, offline showcase, autosave, export, imported slot, three keyboard rides, speed slider limits, star, builder and bridge');
} catch(error) {
  log('ERRORS',error.stack,errors);
  log('Page',(await ev(()=>document.body.innerText)).slice(-520));
  await shot('failure');
  throw error;
} finally { await b.close(); }
