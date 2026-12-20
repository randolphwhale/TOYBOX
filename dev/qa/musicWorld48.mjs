// The offline build, an empty level and a real authoring gesture. Reopen it,
// then use the file picker as a player and run the Clockwork Garden lesson.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {puppeteer} from './lib.mjs';
import {readShare} from '../../src/core/share/index.js';
import {gardenFile} from './musicGarden48.mjs';

const out=path.resolve(process.argv[2]||'../music48-world');
const lesson=path.resolve(gardenFile),course=(await readShare(readFileSync(lesson,'utf8'))).level;
mkdirSync(out,{recursive:true});
const P=await puppeteer(),browser=await P.launch({headless:'shell',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage();
const errors=[],network=[];
page.on('pageerror',e=>{errors.push(e.message);console.error('error',e.message)});
page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,300));console.error(errors.at(-1))}});
page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
page.setDefaultTimeout(120000);
const log=(label,data)=>console.log(label,JSON.stringify(data));
const html=pathToFileURL(process.env.OFFLINE||'../Toybox-Builder.html').href+'?notitle';
const shot=async name=>{
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  await page.screenshot({path:path.join(out,name+'.png')});
};
const check=fn=>page.waitForFunction(fn,{polling:120});
const setup=async()=>{
  await check(()=>!!window.app?.editor&&!!window.__tbShare&&!!window.__tbAudio);
  await page.evaluate(()=>{app.renderer.setAnimationLoop(null);app.setQuality({scale:.75,shadows:'off'})});
  console.log('Offline editor ready');
  await page.keyboard.press('Escape');
};
const read=()=>page.evaluate(()=>app.editor.store.toJSON());
const button=async title=>{
  const handle=await page.evaluateHandle(name=>[...document.querySelectorAll('#music-room button')].find(b=>b.textContent.trim()===name),title);
  const b=handle.asElement();
  assert.ok(b,'No button '+title);await b.click();await handle.dispose();
};
const open=async()=>{
  await page.evaluate(()=>app.editor.ui.showLevelSettings());
  await check(()=>!app.editor.ui.panelRaf&&!!document.querySelector('.tb-music-entry button')?.offsetWidth);
  // Level Settings can rebuild during lazy content arrival. Resolve the
  // live button at the gesture rather than retaining the previous node.
  await page.locator('.tb-music-entry button').click();
  await check(()=>!!document.querySelector('#music-room .roll'));
};
const play=async()=>{
  await check(()=>app.mode==='play'&&!!app.world?.player);
  log('World',await page.evaluate(()=>[app.world.level.name,app.world.level.parts.length,app.world.ctx.music.track]));
};
const signal=async()=>page.evaluate(async()=>{
  const {S,engine}=__tbAudio,c=S.ctx;
  if(!c)return {state:'no audio'};
  const analyser=c.createAnalyser();analyser.fftSize=2048;S.master.connect(analyser);
  const buffer=new Float32Array(analyser.fftSize);
  let peak=0,readings=0;
  const end=performance.now()+1900;
  while(performance.now()<end){
    analyser.getFloatTimeDomainData(buffer);
    let energy=0;
    for(const v of buffer)energy+=v*v;
    peak=Math.max(peak,Math.sqrt(energy/buffer.length));readings++;
    await new Promise(r=>setTimeout(r,50));
  }
  S.master.disconnect(analyser);
  return {...engine.engineStats(),peak,readings,state:c.state};
});
const state=()=>page.evaluate(()=>{
  const {engine,mixer}=__tbAudio;
  return {track:engine.currentTrack(),playing:engine.isPlaying(),levels:mixer.levels()};
});
const run=ticks=>page.evaluate(n=>{
  const w=app.world;
  for(let i=0;i<n&&!w.game.finished;i++){
    w.update(1/60);app.hud.update(1/60);app.particles?.update(1/60);
  }
  if(w._pErr||w.entities.some(e=>e._errd)||app.renderer.getContext().isContextLost())throw Error('Runtime or graphics error');
  const p=w.player,music=w.ctx.music,source=music.source();
  return {
    x:+p.pos.x.toFixed(2),z:+p.pos.z.toFixed(2),y:+p.pos.y.toFixed(2),yaw:+w.camera.yaw.toFixed(3),coins:w.game.coins,deaths:w.game.deaths,
    grounded:p.grounded,finished:w.game.finished,gate:w.byId.get('gate')?.open,
    layer:source.layers.Glasshouse||0,drums:music.layers.intensity,bpm:music.bpm,
    pending:source.pending||'',theme:music.track
  };
},ticks);
const scene=async name=>{
  await page.evaluate(()=>{app.resize();app.hud.layout.relayout();app.renderer.render(app.scene,app.camera)});
  await shot(name);
};
try{
  console.log('Offline',await browser.version());
  await page.setOfflineMode(true);
  await page.setViewport({width:940,height:640});
  const seed=await page.evaluateOnNewDocument(()=>{
    // Keep the approach deterministic. A synthetic pointer-lock movement at
    // Play now can otherwise steer the first W hold away from the keys.
    localStorage.setItem('toybox.controls.v1',JSON.stringify({scheme:'th'}));
    if(localStorage.getItem('toybox.autosave'))return;
    const part=(id,type,pos,scale=[1,1,1])=>({id,type,pos,props:{},rot:0,yaw:0,scale});
    localStorage.setItem('toybox.autosave',JSON.stringify({name:'First loop',version:1,settings:{sky:'day',killY:-32},
      parts:[part('p1','start',[0,1,0]),part('p2','block',[0,-1,0],[7,1,7])]}));
  });
  await page.goto(html,{waitUntil:'domcontentloaded'});await setup();
  await page.removeScriptToEvaluateOnNewDocument(seed.identifier);
  assert.equal((await read()).name,'First loop');
  if(!process.env.ONLY_GARDEN){
    await page.evaluate(()=>{__tbAudio.sfx.setMusicStyle('meadow');__tbAudio.sfx.setMusicVolume(.61);__tbAudio.sfx.music(false)});
    const before=await state();
    await open();console.log('Music Room opened from Level Settings');
    await button('▶ Play');await button('Cancel');
    assert.ok(!await page.evaluate(()=>!!app.editor.studioBackdrop));
    assert.deepEqual(await state(),before);
    await open();
    for(const name of ['C4 bar 1 beat 1','D4 bar 1 beat 2','E4 bar 1 beat 3','G4 bar 1 beat 4','A4 bar 2 beat 1','G4 bar 2 beat 2','C4 bar 2 beat 3','Kick bar 1 beat 1','Kick bar 2 beat 1']){
      await page.click('#music-room .roll [aria-label^="'+name+' ·"]');
    }
    await button('▶ Play');
    console.log('Stamped two bars');
    const preview=await signal();log('Live editor output',preview);
    assert.ok(preview.peak>.0001);
    await shot('stamps');
    await button('Use in level');
    const l=await read();
    assert.equal(l.parts.length,2);assert.equal(l.settings.musicTrack,'song:tune1');
    assert.equal(l.ext.songs.tune1.tracks.flatMap(l=>l.notes).length,9);
    const undo=await page.evaluate(()=>{
      const e=app.editor;e.history.undo();
      const reverted=e.store.getLevel();
      const empty=!reverted.ext?.songs?.tune1&&!reverted.settings?.musicTrack;
      e.history.redo();e.autosave.flush();return empty;
    });
    assert.ok(undo);
    console.log('PASS Cancel restores sound state, 9 notes share one published history command');
    await page.reload({waitUntil:'domcontentloaded'});await setup();
    const reloaded=await read();assert.deepEqual(reloaded.ext.songs,l.ext.songs);
    await page.evaluate(()=>app.enterPlay());await play();
    const info=await run(120);assert.equal(info.theme,'song:tune1');assert.ok(info.grounded);
    const playing=await signal();log('Playback after reload',playing);
    assert.ok(playing.peak>.0001&&playing.played>0&&!playing.errors);
    assert.equal(playing.decks,1);
    console.log('PASS empty level playback after offline reload');
    await page.evaluate(()=>app.exitPlay());
    await check(()=>app.mode==='edit');
  }
  await page.evaluate(()=>window.__tbShare.openImport());
  await check(()=>!!document.querySelector('.tbs-dialog [data-act="open-file"]'));
  await page.evaluate(async()=>{
    await Promise.all([...document.querySelectorAll('.tbs-dialog,.tbs-back')].flatMap(d=>d.getAnimations().map(a=>a.finished)));
  });
  console.log('Opening the lesson file');
  const [picker]=await Promise.all([page.waitForFileChooser(),page.locator('.tbs-dialog [data-act="open-file"]').click()]);
  await picker.accept([lesson]);
  await check(()=>[...document.querySelectorAll('.tbs-dialog button')].some(b=>b.offsetWidth&&b.textContent.includes('Play now')));
  await page.locator('.tbs-dialog [data-act="play"]').click();await play();
  assert.equal(await page.evaluate(()=>app.world.level.name),course.name);
  assert.deepEqual(await page.evaluate(()=>app.world.level.ext.songs),course.ext.songs);
  await page.evaluate(()=>{
    window.proof={keys:[],cues:[]};
    const ctx=app.world.ctx;
    ctx.events.on('note',e=>proof.keys.push(e.deg));
    ctx.events.on('musicCue',e=>proof.cues.push(e.name));
  });
  const spawn=await run(120);log('Gates',spawn);
  assert.ok(spawn.grounded&&!spawn.gate&&!spawn.drums&&!spawn.layer);
  const garden=await signal();log('Garden audio',garden);
  assert.equal(garden.track,'song:garden');assert.ok(garden.peak>.0001&&!garden.errors);
  await scene('approach');
  await page.keyboard.down('w');
  const gate=await run(62);log('Keyboard',gate);
  assert.ok(gate.drums>.92&&gate.gate);
  await scene('piano');
  const wait=await run(69);log('Drum bridge',wait);
  assert.deepEqual(await page.evaluate(()=>proof.keys),[0,1,2,3,4,5,6,7,8,9]);
  assert.equal(wait.pending,'glass');
  await page.keyboard.down('Space');const jump=await run(25);await page.keyboard.up('Space');
  assert.ok(jump.y>2);await scene('bridge');
  const bells=await run(69);log('Glasshouse',bells);assert.equal(bells.layer,1);
  await scene('conservatory');
  await page.keyboard.down('Space');await run(25);await page.keyboard.up('Space');
  const leave=await run(72);log('Back to the garden',leave);assert.ok(leave.layer<.3);
  await page.keyboard.down('Space');await run(25);await page.keyboard.up('Space');
  const finish=await run(62);await page.keyboard.up('w');log('Goal',finish);
  assert.equal(finish.coins,20);assert.ok(!finish.deaths&&finish.finished);
  const cues=await page.evaluate(()=>proof.cues);
  assert.deepEqual(cues,['Garden gate','Window']);
  await scene('finish');
  console.log('PASS offline import, 10 piano keys, timed gate, drum and bell transitions, 3 jumps, 20 coins and final star');
  // Let the win card release its input capture. Calling app.restartPlay()
  // directly here would leave the old score screen in front of the cabinet.
  await page.locator('.hud-win .hud-winbtns .go').click();
  await check(()=>!app.world.game.finished&&!document.querySelector('.hud-win'));
  await run(120);
  await page.keyboard.down('d');await page.keyboard.down('w');await run(47);
  await page.keyboard.up('d');await page.keyboard.up('w');await run(8);
  await page.keyboard.down('e');await run(1);await page.keyboard.up('e');
  assert.equal(await page.evaluate(()=>app.world.player.mounted?.id),'cabinet');
  const cabinet=()=>page.evaluate(()=>{
    const c=app.world.byId.get('cabinet'),m=c.machine;
    c.presentArcade();
    return {mode:m.mode,taps:m.opts.chart?.notes.length,playing:c.playing,
      suppressed:__tbAudio.engine.engineState.suppress,combo:m.s?.combo,score:m.score,
      time:m.s?.time,latency:m.latency};
  });
  const press=async(k,ticks=15)=>{
    await page.keyboard.down(k);await run(1);await page.keyboard.up(k);
    await run(ticks);return cabinet();
  };
  await run(30);const at=await cabinet();log('Play again, walk and mount',at);
  assert.ok(at.playing&&at.suppressed===1&&at.taps===68);
  assert.equal((await press('s')).mode,'records');
  await shot('medals');
  assert.equal((await press('Space',45)).mode,'calibration');
  await shot('calibration');
  assert.equal((await press('w')).mode,'records');
  assert.equal((await press('w')).mode,'title');
  assert.equal((await press('Space',127)).mode,'play');
  const tapped=await press('a',1);log('Tap',tapped);
  assert.equal(tapped.combo,1);assert.equal(tapped.score,100);
  await shot('beat-tapper');
  const left=await press('e',6);assert.ok(!left.playing&&!left.suppressed);
  const home=await page.evaluate(()=>{
    const ctx=app.world.ctx;
    window.closedCount=0;
    window.homeExit=ctx.music.openHomeCabinet(ctx,{song:'@level',board:'Glasshouse',onClose(){closedCount++}});
    return typeof homeExit;
  });
  assert.equal(home,'function');
  await check(()=>!!document.querySelector('.tbx-arcade.on'));
  await shot('home-cabinet');
  await page.keyboard.press('e');
  await check(()=>window.closedCount===1);
  assert.deepEqual(await page.evaluate(()=>{
    homeExit();return [closedCount,__tbAudio.engine.engineState.suppress,document.querySelector('.tbx-arcade').style.display];
  }),[1,0,'none']);
  console.log('PASS mounted cabinet, records, calibration screen, perfect tap from keyboard, Home opener and idempotent close');
  // A fixed camera and three precisely chosen simulation instants make the
  // authored warning readable alongside the actual meshes and collider bits.
  // This separate set is never part of the preceding unmodified player route.
  const part=(id,type,pos,props={},scale=[1,1,1])=>({id,type,pos,props,scale,rot:0,yaw:0});
  const fixture={version:1,name:'Beat display',settings:{bpm:112,timeSig:3,musicTrack:'song:garden',sky:'day'},
    ext:{songs:course.ext.songs,music:{room:{version:1,prerender:true}}},
    parts:[part('g','ground_slab',[0,0,0],{},[1.65,1,1.7]),part('s','start',[0,1,-3]),
      ...['red','blue','yellow','green'].map((lane,i)=>part(lane,'ch_beat_'+lane,[(i-1.5)*2.32,1,3],{width:2,depth:2})),
      part('spike','ch_beat_spikes',[-1.9,1,0],{width:3,depth:2,pattern:'x...'}),
      part('jet','ch_beat_flame',[2,1,0],{height:2,pattern:'x...'})]};
  await page.evaluate(async level=>{
    app.exitPlay();await app.editor.registry.ensureFor(level);app.enterPlay({level});
  },fixture);
  await play();await run(90);
  for(const [name,beat] of [['safe',2.25],['warning',3.74],['hot',4.35]]){
    const frame=await page.evaluate(b=>{
      const w=app.world,ctx=w.ctx;
      ctx.time=ctx.beat.timeOf(b)-.01;
      w.update(.01);app.hud.update(.01);
      app.camera.position.set(1.5,7,-8);app.camera.lookAt(0,1.2,1.4);
      app.camera.updateMatrixWorld(true);
      app.renderer.render(app.scene,app.camera);
      return {
        b:ctx.beat.beats,sig:ctx.beat.sig,
        plates:['red','blue','yellow','green'].map(id=>{
          const e=w.byId.get(id);
          return [e.colliders[0].enabled,e.refs.solids[0].visible,e.refs.ghosts[0].visible];
        }),
        hazards:['spike','jet'].map(id=>{
          const {hot,warn}=w.byId.get(id).phase;return [hot,warn];
        })
      };
    },beat);
    log(name,frame);
    assert.ok(Math.abs(frame.b-beat)<1e-4);
    assert.equal(frame.sig,3);
    for(const [solid,shown,ghost] of frame.plates)assert.ok(solid===shown&&ghost!==shown);
    for(const h of frame.hazards)assert.deepEqual(h,[name==='hot',name==='warning']);
    await shot('plates-'+name);
  }
  await check(()=>__tbAudio.engine.engineStats().prerender?.hits>0);
  log('Cached',await signal());
  console.log('PASS fixed 3/4 view, collision, warning, hot colours and prerendered music');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
}catch(error){
  await page.screenshot({path:path.join(out,'failed.png')}).catch(()=>{});
  throw error;
}finally{await browser.close()}
