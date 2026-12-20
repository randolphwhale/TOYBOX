// Real offline editor and game, using a new profile and local downloads.
// The game is stepped at 60 Hz between real keyboard and pointer events.
// Run with --file ../Toybox-Builder.html --out ../home-browser
// --audio requires Build 48's local speaker and preview-key APIs.
// --arcade also tests the live B48 arcade bridge. --trace records the
// browser's pointer events and frame-entry key state for input diagnosis.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,watch,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {puppeteer,opt,flag} from '../lib.mjs';
import {findSavedLevel} from '../../../src/core/LevelStore.js';

const name='Morning Crumb Bakery',out=resolve(opt('out','../home-browser'));
const file=resolve(opt('file','../Toybox-Builder.html'));
mkdirSync(out,{recursive:true});
const P=await puppeteer();
const b=await P.launch({protocolTimeout:300000,headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage(),errors=[],failures=[],times=[];
const ev=(fn,...args)=>pg.evaluate(fn,...args);
const wait=(fn,...args)=>pg.waitForFunction(fn,{timeout:90000,polling:150},...args);
const shot=async key=>{
  if(await ev(()=>app.mode==='play'))await ev(()=>{
    app.env.update(1/60,app.world.player.pos);
    app.renderer.render(app.scene,app.camera);
  });
  await pg.screenshot({type:'jpeg',quality:92,path:resolve(out,key+'.jpg')});
};
const log=(...args)=>console.log(...args);
async function check(id,fn){
  try{await fn();log('PASS',id);}
  catch(e){
    failures.push(id);log('FAIL',id,e.message.slice(0,700),e.stack?.split('\n').slice(-4).join('\n'));
    try{await shot('failed-'+id);}catch{}
  }
}
const button=async label=>{
  const h=await wait(t=>[...document.querySelectorAll('button')].find(q=>q.textContent.trim()===t&&q.offsetWidth),label);
  await h.asElement().click();await h.dispose();
};
function downloaded(dir){
  return new Promise((ok,fail)=>{
    const watcher=watch(dir,()=>{
      const f=readdirSync(dir).find(n=>n.endsWith('.level.toybox'));
      if(f){clearTimeout(end);watcher.close();ok(resolve(dir,f));}
    });
    const end=setTimeout(()=>{watcher.close();fail(Error('Download did not complete'));},60000);
  });
}
async function start(){
  await wait(()=>!!window.app?.editor);
  await pg.keyboard.press('Escape');
  await ev(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay();});
}
const tick=(n=1)=>ev(n=>{
  const w=app.world,p=w.player,H=w.ctx.kits.home,D=H.decor;
  const start=performance.now(),inp=w.input;
  if(window.trace)for(const key of ['action','decorate']){
    const a=inp._latch?.[key];if(!a?.down)continue;
    window.trace.actions.push({key,
    t:+start.toFixed(2),age:+(start-a.t).toFixed(2),gap:+(start-inp._lastPoll).toFixed(2),
    keys:[...inp._keys.keys()],near:H.near?.f?.id,panel:H.panelOpen,enabled:inp.enabled,
      state:p.state,yaw:w.camera.inputYaw
    });
  }
  for(let i=0;i<n;i++){
    w.update(1/60);app.hud.update(1/60);app.particles.update(1/60);
    if(window.__tbMenuNav?.manual)window.__tbMenuNav.tick(1/60);
  }
  const c=H.list('furniture').find(c=>c.f.id==='luxury_piano');
  return {n,ms:+(performance.now()-start).toFixed(2),at:p.pos.toArray().map(v=>+v.toFixed(2)),state:p.state,inputYaw:w.camera.inputYaw,pointer:D.pointer,alive:!p.dead,
    holds:[...(p._holds?.keys()||[])],near:H.near?.f?.id||H.near?.kind,panel:H.panelOpen,cover:+D.coverAt(p.pos).toFixed(3),
    room:D.zoneAt(p.pos)?.key,items:D.zones()[0]?.live.length,manual:D.active,drawer:D.ui?.root?.dataset.drawer,
    hand:D.hand?.f?.id,hover:D.hover?.[0],cursor:[D.cursor.x,D.cursor.z],why:D.why,msg:D.msg,order:D.order?.kind,
    track:w.ctx.music?.track,song:c?.songKey,voice:!!c?.voice,gain:c?.gain,piano:!!c?.music,phrase:c?.phrase?.slice(),
    light:D.light?.intensity,heart:w.game.hearts,cake:H.bag.count('good_cake')};
},n);
async function press(key,n=2){
  await pg.keyboard.down(key);
  const s=await tick(n);
  await pg.keyboard.up(key);
  await tick(2);
  times.push({key,ms:s.ms,frames:n});
  return s;
}
const spot=(x,z,yaw=0)=>ev((x,z,yaw)=>app.world.player.teleport([x,1.22,z],yaw),x,z,yaw);
const click=async selector=>{await pg.click(selector);return tick(3);};
const act=id=>click('.hm-dec [data-a="'+id+'"]');
const size=async(width,height)=>{
  await pg.setViewport({width,height});
  await ev(()=>window.dispatchEvent(new Event('resize')));await tick(8);
};
async function layout(id,sel='.hm-dec'){
  const report=await ev(sel=>{
    const p=document.querySelector(sel),rect=p.getBoundingClientRect();
    const visible=[...p.querySelectorAll('button,input')].filter(el=>el.offsetWidth);
    const over=visible.filter(el=>{const r=el.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight;}).map(el=>el.textContent);
    return {screen:[innerWidth,innerHeight],panel:[rect.width,rect.height],scroll:[p.scrollWidth-p.clientWidth,p.scrollHeight-p.clientHeight],buttons:visible.length,over};
  },sel);
  log(id,report);assert(report.buttons>0);assert.deepEqual(report.over,[]);assert.equal(report.scroll[0],0);
}
async function clearPanels(){
  await ev(()=>{const H=app.world?.ctx.kits?.home;H?.panels.closeAll();H?.decor.close();H?.decor.stand();});
  await tick(10);
}
try{
  log('Offline browser',await b.version(),file);
  pg.setDefaultTimeout(95000);
  pg.on('pageerror',e=>errors.push(String(e.stack||e).slice(0,750)));
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
  await pg.setViewport({width:1200,height:800});
  await pg.setOfflineMode(true);
  await pg.goto(pathToFileURL(file).href+'?notitle',{timeout:200000});
  await start();
  await pg.click('[data-tip="Browse Toy Sets"]');await button('Showcase levels');
  const card=await wait(name=>[...document.querySelectorAll('.tb-showcase')].find(el=>el.innerText.includes(name)),name);
  const go=await card.asElement().$('button.primary');
  await go.evaluate(el=>el.scrollIntoView({block:'center'}));
  const title=await card.evaluate(el=>el.innerText);log('Showcase menu',title);assert(!title.includes('unavailable'));
  await go.click();await wait(name=>app.store.getLevel().name===name,name);
  await ev(()=>{app.editor.autosave.flush();app.editor.frameLevel(true);app.editor.update(.05);app.renderer.render(app.scene,app.camera);});
  const original=await ev(()=>app.store.toJSON());
  log('Original',original.parts.length,'pieces',original.ext?.songs?.firstBatch?.name);
  assert.equal(original.ext.songs.firstBatch.name,'First Batch');
  await pg.reload({timeout:200000});await start();
  if(flag('trace'))await ev(()=>{
    window.trace={actions:[],events:[]};
    for(const type of ['pointerlockchange','mousemove','mousedown','mouseup','keydown','keyup','blur','focus']){
      window.addEventListener(type,e=>window.trace.events.push([
        type,e.button,e.buttons,e.clientX,e.clientY,e.screenX,e.screenY,e.movementX,e.movementY,
        e.timeStamp,e.isTrusted,!!document.pointerLockElement,e.code,app.world?.camera.inputYaw,
      ]),true);
    }
  });
  const saved=await ev(()=>app.store.toJSON());
  assert.deepEqual(saved.parts,original.parts);assert.deepEqual(saved.ext.songs,original.ext.songs);
  log('PASS autosave reload kept every piece and note');
  await check('share',async()=>{
    await ev(()=>{app.editor.ui.openShare('export')});
    await wait(()=>!!document.querySelector('.tbs-codefull')?.value);
    const code=await ev(()=>document.querySelector('.tbs-codefull').value);
    assert.match(code,/^TB2\.Lz\./);
    writeFileSync(resolve(out,'Morning-Crumb.code.txt'),code+'\n');
    const dir=mkdtempSync(resolve(out,'download-'));
    await b.defaultBrowserContext().setDownloadBehavior({policy:'allow',downloadPath:dir});
    const pending=downloaded(dir);await pg.click('[data-act="download"]');
    const disk=await pending,raw=readFileSync(disk);
    assert.equal(JSON.parse(raw.toString('utf8')).format,'toybox-share');
    writeFileSync(resolve(out,'Morning-Crumb.level.toybox'),raw);
    await pg.keyboard.press('Escape');await wait(()=>!document.querySelector('.tbs-back'));
    await ev(()=>{window.__tbShare.openImport()});
    const [chooser]=await Promise.all([pg.waitForFileChooser(),pg.click('[data-act="open-file"]')]);
    await chooser.accept([disk]);await wait(()=>document.querySelector('.tbs-card[data-kind="level"]'));
    await pg.click('[data-act="save"]');await wait(()=>!!localStorage.getItem('toybox.levels.v1'));
    const library=await ev(()=>JSON.parse(localStorage.getItem('toybox.levels.v1')));
    const imported=findSavedLevel(name,library);
    assert.equal(imported.parts.length,original.parts.length);
    const homes=level=>level.parts.filter(p=>p.type.startsWith('home_')).map(p=>[p.type,p.pos,p.rot,p.yaw,p.scale,p.props.$group,p.props.$homeId,p.props.$homeAnchor,p.props.speaker,p.props.song,p.props.recipe]);
    assert.deepEqual(homes(imported),homes(original));
    assert.deepEqual(imported.ext.songs,original.ext.songs);
    log('Plain and compressed exports',raw.length,'bytes,',code.length,'characters. Imported to',Object.keys(library));
  });
  await pg.keyboard.press('Escape');
  await check('builder',async()=>{
    await ev(()=>{
      const ed=app.editor,parts=ed.store.parts.filter(p=>p.props.$group==='Morning Crumb');
      ed.setTool('select');ed.setSelection(parts.map(p=>p.id));ed.ui.renderPanel();
      ed.frameLevel(true);ed.update(.04);app.renderer.render(app.scene,app.camera);
    });
    const sel='select[aria-label="Style for this house"]';
    await pg.waitForSelector(sel,{timeout:14000});
    await pg.select(sel,'coast');await button('Apply to house');
    const report=await ev(()=>{
      const ed=app.editor,get=()=>ed.store.parts.filter(p=>p.props.style==='coast').length;
      const count=get();ed.history.undo();const undo=get();ed.history.redo();const redo=get();
      ed.frameLevel(true);ed.update(.04);app.renderer.render(app.scene,app.camera);
      return {count,undo,redo};
    });
    log('Style swap',report);await shot('01-blueprint');
    assert(report.count>=20&&report.undo===0&&report.redo===report.count);
    await ev(()=>{app.editor.history.undo();app.editor.setSelection([]);app.editor.autosave.flush();});
  });
  await ev(()=>{app.editor.setSelection([]);app.editor.frameLevel(true);app.editor.update(.05);app.renderer.render(app.scene,app.camera);});
  await pg.keyboard.press('Tab');
  await wait(()=>app.mode==='play'&&app.world?.ctx.kits.home);
  await ev(()=>{if(window.__tbMenuNav)window.__tbMenuNav.manual=true;});
  const startState=await tick(8);log('Start',startState);
  await shot('02-front');
  await check('entry',async()=>{
    await press('w',52);const s=await tick(18);log('Walked in',s);
    await shot('03-service');
    assert.equal(s.items,23);assert.equal(s.room,name);assert.equal(s.cover,1);assert(s.alive&&s.light>.1);
    if(flag('audio'))assert(s.voice&&s.song==='song:firstBatch'&&s.track===startState.track);
  });
  await check('decorate',async()=>{
    await spot(0,.6,Math.PI);await tick(12);
    await press('b');const state=await tick(45);
    log('Decorate key',state);
    assert(state.manual);assert.deepEqual(state.holds,['homeDecor']);
    await layout('Workbench 1200');await shot('04-workbench');
    await size(800,600);
    const list=await press('b');log('Catalogue key',list);assert.equal(list.drawer,'storage');
    await wait(()=>[...document.querySelectorAll('.hm-dec .it img')].some(el=>el.src.startsWith('data:image/webp')));
    await layout('Catalogue 800');await shot('05-catalogue');
    const image=()=>ev(()=>document.querySelector('.hm-dec .it img')?.src);
    const day=await image();
    await press('x');await wait(()=>document.querySelector('.hm-dec .it.lamp img')?.src.startsWith('data:image/webp'));
    assert.notEqual(await image(),day);
    const page=await press('PageDown');assert.equal(page.drawer,'storage');
    const q=await press('f');assert.equal(q.drawer,'filters');
    await layout('Filters 800');await shot('06-filters');
    await press('ArrowRight');
    assert(await ev(()=>!!app.world.ctx.kits.home.decor.filters.set));
    await press('x');
    await pg.click('.hm-dec [data-search]');await pg.keyboard.type('stool');
    assert.equal(await ev(()=>app.world.ctx.kits.home.decor.filters.search),'stool');
    await pg.keyboard.press('Enter');await tick(5);
    const matches=await ev(()=>app.world.ctx.kits.home.decor.stripList().map(x=>x.id));
    log('Search results',matches);assert(matches.includes('f:base_stool'));
    const first=matches.indexOf('f:base_stool');
    for(let i=0;i<first;i++)await press('ArrowRight');
    const selected=await press('Enter');assert.equal(selected.hand,'base_stool');
    let moved=await press('ArrowUp');assert.equal(moved.drawer,'');
    log('Placement cursor',moved.cursor,moved.pointer);
    for(let i=0;i<10&&Math.abs(moved.cursor[0])>.27;i++)moved=await press(moved.cursor[0]<0?'d':'a');
    for(let i=0;i<8&&Math.abs(moved.cursor[1])>.27;i++)moved=await press(moved.cursor[1]<0?'s':'w');
    assert(!moved.why,moved.why);
    const placed=await press('Enter');log('Placed from search',placed);assert.equal(placed.items,24);
    await press('x');
    const undone=await press('f');assert.equal(undone.items,23);
    await act('tools');await click('[data-command="redo"]');
    assert.equal((await tick()).items,24);
    await act('close');await press('f');
    await act('browse');await click('[data-tab="arrange"]');
    const quote=await click('[data-command="lounge"]');log('Lounge preview',quote);
    assert.equal(quote.order,'layout');
    const heading=await ev(()=>document.querySelector('.hm-dec .hd')?.innerText);
    assert.match(heading,/Preview.*7 \/ 80/);assert.equal(quote.msg,'');
    await shot('07-preview');
    await press('Escape');assert(!(await tick()).order);
    await act('browse');await click('[data-tab="arrange"]');await click('[data-command="lounge"]');
    const arranged=await press('Enter');assert.equal(arranged.items,7);
    assert.equal((await press('f')).items,23);
    await size(1200,800);
    const screen=await ev(()=>{
      const D=app.world.ctx.kits.home.decor;
      const q=D.zone.live.find(r=>r.rec[0]==='base_round_table').ent.pos.clone();
      app.camera.updateWorldMatrix(true,false);
      q.x+=.32;q.y+=.74;q.project(app.camera);
      const x=(q.x+1)*innerWidth/2,y=(1-q.y)*innerHeight/2;
      return {x,y,target:document.elementFromPoint(x,y)?.tagName};
    });
    log('Table pointer',screen);assert.equal(screen.target,'CANVAS');
    await pg.mouse.move(screen.x,screen.y);const pointed=await tick(4);
    log('Pointer hover',pointed.hover);
    await pg.mouse.click(screen.x,screen.y);const lifted=await tick(4);
    log('Pointer lift',lifted);assert.equal(lifted.hand,'base_round_table');assert.equal(lifted.items,21);
    await pg.mouse.wheel({deltaY:90});await tick(4);await shot('08-lift');
    await act('browse');await click('[data-tab="arrange"]');
    const liftedQuote=await click('[data-command="lounge"]');assert.equal(liftedQuote.order,'layout');
    const keep=await press('Escape');assert.equal(keep.hand,'base_round_table');assert.equal(keep.items,21);
    const cancel=await press('Escape');assert(cancel.manual&&cancel.items===23);
    await act('done');const release=await tick(44);assert(!release.manual&&!release.holds.length);
  });
  await clearPanels();await size(800,600);
  await check('counter',async()=>{
    await spot(-2.72,.99,Math.PI);const near=await tick(25);
    assert.equal(near.near,'village_pie');
    const pie=await press('e');log('Pie counter',pie);assert.equal(pie.cake,1);
    assert.equal((await press('e')).cake,1);await shot('09-pie');
  });
  await check('seat',async()=>{
    await spot(1.32,1.55,Math.PI);const near=await tick(14);
    log('Chair prompt',near.near);assert.equal(near.near,'nook_chair');
    await press('e');const seat=await tick(26);log('Sitting',seat);
    assert.deepEqual(seat.holds,['homeSeat']);assert.equal(seat.state,'held');
    await shot('10-seated');await press('s',4);
    const done=await tick(6);assert(!done.holds.length&&done.alive);
  });
  await clearPanels();
  await check('piano',async()=>{
    await spot(2.53,-.93,Math.PI);const near=await tick(20);
    assert.equal(near.near,'luxury_piano');
    const keys=await press('e');assert.equal(keys.panel,'piano');await tick(10);
    await layout('Piano 800','.hm-pn');
    const key=id=>click('.hm-pn [data-a="'+id+'"]');
    await key('record');
    for(const n of [0,4,7,12])await click('.hm-pn .hm-pkey[data-v="'+n+'"]');
    await key('rest');await key('record');const loop=await key('loop');
    assert.deepEqual(loop.phrase,[0,4,7,12,null]);
    await shot('11-piano');
    const silence=await key('track');assert(!silence.voice&&!silence.piano);
    const music=await key('track');assert(music.piano);if(flag('audio'))assert(music.voice);
    await key('loop');await key('close');
    assert(!(await tick(12)).panel);
  });
  await clearPanels();
  await check('walk-out',async()=>{
    await spot(0,.11,Math.PI);const old=await tick(100);
    // The camera can retain the last manual orbit across a teleport.
    // Use Camera Behind from the keyboard with the hero facing indoors.
    const reset=await press('c',23);log('Camera before exit',old.inputYaw,reset.inputYaw);
    await press('s',56);const s=await tick(36);
    log('Returned to lane',s);assert(!s.room&&s.alive&&s.cover===0);assert.equal(s.track,startState.track);
    assert(s.gain<.08&&s.light<.03);
  });
  await ev(()=>app.exitPlay());
  assert(await ev(()=>!document.querySelector('.hm-dec,.hm-pn')&&!app.scene.getObjectByName('home:lamplight')));
  await pg.keyboard.press('Tab');await wait(()=>app.mode==='play'&&app.world?.ctx.kits.home);
  const revisit=await tick(20);log('Same session revisit',revisit);
  await check('revisit',async()=>{
    assert.equal(revisit.items,23);assert.equal(revisit.cake,1);assert.deepEqual(revisit.phrase,[0,4,7,12,null]);
  });
  if(flag('arcade'))await check('beat-cabinet',async()=>{
    const api=await ev(()=>{
      const ctx=app.world.ctx;
      const e=ctx.spawn('home_f_base_game_table',{pos:[0,1.08,9],props:{cabinet:'Beat Tapper',target:250}});
      window.beatTable=e;
      return {api:!!ctx.music?.openHomeCabinet,table:e?.c?.f?.id};
    });
    assert(api.api&&api.table==='base_game_table');
    await spot(0,10.19,Math.PI);
    const near=await tick(15);assert.equal(near.near,'base_game_table');
    const panel=await press('e');
    log('Timing game panel',panel.panel);
    assert.equal(panel.panel,'homeCabinet');
    await wait(()=>!!document.querySelector('.tbx-arcade.on canvas'));
    await pg.keyboard.press('Space');
    await shot('12-arcade');
    await pg.keyboard.press('e');
    assert(!(await tick(6)).panel);
    await press('e');
    await wait(()=>!!document.querySelector('.tbx-arcade.on canvas'));
    await ev(()=>app.world.ctx.despawn(window.beatTable));
    assert(!(await tick(6)).panel);
    assert(!await ev(()=>!!document.querySelector('.tbx-arcade.on')));
  });
  const core=times.filter(t=>t.frames===2).map(t=>t.ms).sort((a,b)=>a-b);
  const summary={count:core.length,p50:core[Math.floor(core.length*.5)],p95:core[Math.floor(core.length*.95)]};
  writeFileSync(resolve(out,'controls.json'),JSON.stringify({summary,times},null,2)+'\n');
  log('CPU time of 2-step control samples, ms',summary);
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
  log('PASS bakery play, furnishing controls, real UI export and reload');
}finally{
  if(flag('trace')){
    try{writeFileSync(resolve(out,'trace.json'),JSON.stringify(await ev(()=>window.trace),null,2)+'\n');}catch{}
  }
  if(errors.length)log('Browser errors',errors.slice(0,6));
  if(failures.length)log('Failed checks',failures);
  await b.close();
}
