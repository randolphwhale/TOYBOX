// Chromium Web Audio. A single real pointer gesture creates the context.
// Observe RMS and scheduling on actual nodes, without an app or renderer.
import assert from 'node:assert/strict';
import {serve,puppeteer} from './lib.mjs';
const P=await puppeteer(),browser=await P.launch({headless:'shell',args:['--no-sandbox','--js-flags=--expose-gc']});
const {srv,url}=serve(process.cwd()+'/src');
const errors=[];
const page=await browser.newPage();
page.on('pageerror',err=>errors.push(String(err.stack||err)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
try{
  await page.goto(url+'audio/score.js');
  await page.evaluate(async()=>{
    const E=await import('/audio/musicEngine.js');
    const {S,mixer}=await import('/audio/core.js');
    const {attachWorld}=await import('/audio/director.js');
    const {Events}=await import('/core/Events.js');
    const {freshScore,cleanScore}=await import('/audio/score.js');
    const {gardenScore}=await import('/editor/music/GardenScore.js');
    const {zoneFromPart}=await import('/audio/zoneMix.js');
    const raw=freshScore('Pulse');
    raw.tracks.length=1;raw.bpm=144;
    Object.assign(raw.tracks[0],{voice:'custom',shape:'sine',attack:.003,release:.1,vibrato:.03,noise:.05,
      notes:Array.from({length:32},(_,step)=>({pattern:0,step,pitch:step%4+1,length:2,delay:0,velocity:.5}))});
    const level={settings:{musicTrack:'song:pulse',bpm:120},parts:[],ext:{songs:{pulse:cleanScore(raw),garden:gardenScore()}}};
    const ctx={level,events:new Events(),time:0,player:{pos:{x:10,y:1,z:0}}};
    const sys=attachWorld(ctx);
    Object.assign(window,{E,S,ctx,mixer,sys,zoneFromPart});
    const button=document.createElement('button');button.textContent='Play';
    button.onclick=()=>ctx.music.play();document.body.replaceChildren(button);
  });
  assert.equal(await page.evaluate(()=>S.ctx),null);
  await page.click('button');
  await page.waitForFunction(()=>S.ctx?.state==='running');
  const result=await page.evaluate(async()=>{
    const expect=(ok,message)=>{if(!ok)throw Error(message+' '+JSON.stringify(E.engineStats()))};
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    const c=S.ctx,st=E.engineState;
    const stats=()=>E.engineStats();
    const tap=source=>{const meter=c.createAnalyser();meter.fftSize=1024;source.connect(meter);return meter};
    const output=tap(S.master);
    const measure=async(meter,duration=200)=>{
      const end=performance.now()+duration,buffer=new Float32Array(meter.fftSize);
      let max=0,n=0;
      do{
        meter.getFloatTimeDomainData(buffer);n++;
        let total=0;
        for(const x of buffer)total+=x*x;
        max=Math.max(max,Math.sqrt(total/buffer.length));
        await delay(18);
      }while(performance.now()<end);
      return {rms:+max.toFixed(7),samples:n};
    };
    const step=()=>{sys.update();sys.frameUpdate(.017)};
    const starting=c.currentTime;
    const advance=()=>{ctx.time=c.currentTime-starting;step()};
    const timer=setInterval(advance,16);
    try{
      const audible=await measure(output,850);
      expect(audible.rms>.00002,'silent gameplay');
      const first=E.mainDeck();
      expect(first.bpm===120,'custom theme missed authoritative BPM');
      ctx.music.set('song:pulse',{fade:2});
      expect(first===E.mainDeck()&&stats().decks===1,'same song changed phase');
      mixer.set('muted',true);await delay(360);
      const muted=await measure(output,180);
      expect(muted.rms<audible.rms*.02,'mute did not silence output');
      mixer.set('muted',false);await delay(120);
      const speaker=ctx.music.speaker('song:garden',{gain:.35,pan:-.5,fade:.1});
      expect(typeof speaker==='function'&&typeof speaker.place==='function','speaker API');
      speaker.place(.75,.5,.06);
      const key=ctx.music.note(5,{voice:'epiano',velocity:.7,length:.5});
      expect(typeof key==='function','keyboard API');
      await delay(120);speaker(.04);key();
      const positional=zoneFromPart({id:'speaker',pos:[0,0,0],scale:[1,1,1],
        props:{musicSpatial:true,musicCue:'song:garden',musicFade:.12,musicExit:.55}});
      const forget=ctx.music.addZone(positional);
      ctx.player.pos.x=0;advance();
      expect(ctx.music.source().speakerStats.active===0,'speaker displaced a rule');
      ctx.music.release();
      for(let i=0;i<30;i++){
        ctx.player.pos.x=i%2?8:0;advance();
        if(i%6===5)await delay(17);
      }
      const speakers=ctx.music.source().speakerStats;
      expect(speakers?.active===0&&speakers.fading===1&&speakers.starts===1&&speakers.returns===14,
        'spatial source restarted '+JSON.stringify(speakers));
      forget();await delay(740);
      expect(ctx.music.source().speakerStats.fading===0,'spatial player was retained');
      const baseline=ctx.beat.bpm;
      const z=zoneFromPart({id:'gate',pos:[0,0,0],scale:[1,1,1],props:{musicCue:'song:garden',musicFade:.55,musicExit:.55}});
      const remove=ctx.music.addZone(z);
      ctx.player.pos.x=0;advance();
      expect(E.mainDeck().id==='song:garden'&&stats().decks===2,'crossfade entry');
      await delay(170);ctx.player.pos.x=8;advance();
      expect(E.mainDeck()===first,'reverse lost position');
      const counts=[];
      for(let i=0;i<28;i++){
        ctx.player.pos.x=i%2?8:0;advance();counts.push(stats().decks);
        if(i%4===3)await delay(25);
      }
      expect(Math.max(...counts)===2&&E.mainDeck()===first,'extra decks after rapid crossings');
      ctx.player.pos.x=0;advance();ctx.battle={active:true};advance();
      expect(ctx.music.track==='battle','battle priority');
      ctx.player.pos.x=80;ctx.battle.active=false;advance();
      expect(ctx.music.track==='song:pulse','stale theme');
      await delay(1500);advance();
      expect(stats().decks===1&&ctx.beat.bpm===baseline,'deck cleanup or clock drift');
      remove();
      const stable=stats();
      await c.suspend();await delay(130);
      const suspended=stats();
      expect(suspended.suspended&&suspended.voices===0,'suspended voices');
      ctx.time+=3;sys.update();await c.resume();await delay(260);
      const resumed=stats();
      expect(!resumed.suspended&&resumed.voices>0,'missing resumption');
      // The scheduler can be .325 s ahead of the device with a .4 s grace window.
      const before=stats();const until=performance.now()+1200;
      while(performance.now()<until){} // force an overdue scheduling tick
      await delay(180);
      const after=stats();
      expect(after.skipped>before.skipped,'overdue notes were not skipped');
      expect(after.played-before.played<7,'played a backlog');
      ctx.music.stop(0);
      const stopped=stats();
      expect(!st.timer&&!stopped.decks&&!stopped.voices,'transport teardown');
      const preview=E.previewScore(ctx.level.ext.songs.pulse,null,null,null,false,false,{meters:true});
      await delay(200);const heard=preview.stats();expect(heard.voices,'silent preview');
      preview.seek(12);await delay(120);
      const sought=preview.stats();expect(sought.step>=12&&sought.step<20,'preview seeking');
      preview();expect(!preview.stats().voices&&preview.stats().stopped,'preview cancellation');
      await delay(125);
      const ending=await measure(output,160);
      expect(ending.rms<.00001,'output persisted after Stop');
      return {rate:c.sampleRate,audible,muted,ending,stable,suspended,resumed,after,stopped,crossings:counts.length,speakers,heard,sought};
    }finally{clearInterval(timer);sys.dispose();E.stop(0)}
  });
  console.log('PASS gameplay output, mute, same-song phase, speaker, keyboard, 28 reversals, battle, teleport, suspend, forced 1200 ms scheduling stall, seek and Stop',JSON.stringify(result));
  assert.equal(result.stopped.errors,0);
  const wave=await page.evaluate(async()=>{
    const {cleanScore,freshScore}=await import('/audio/score.js');
    const raw=cleanScore(freshScore('Head and tail'));
    raw.bpm=120;
    raw.order=[0,1,2];
    raw.clips=[4,8,4].map((length,i)=>({id:'x'+i,start:0,length,repeat:1,transpose:0}));
    raw.loop={from:'x1',to:'x1'};
    const lane=raw.tracks[0];Object.assign(lane,{voice:'custom',shape:'sine',role:'area',layer:'Door',pan:-1});
    lane.notes=[0,1,2].map(pattern=>({pattern,step:0,pitch:pattern*4,length:2,velocity:.7}));
    const read=async(clip,gain)=>{
      const bytes=await E.renderWave(raw,{clip,inputs:{areas:{Door:gain}},tail:false});
      const pcm=new Int16Array(bytes.buffer,44);
      const levels=[0,0];
      for(let i=0;i<pcm.length;i++)levels[i%2]=Math.max(levels[i%2],Math.abs(pcm[i]));
      return {frames:pcm.length/2,levels};
    };
    return [await read(null,1),await read(0,1),await read('loop',1),await read(2,0)];
  });
  assert.deepEqual(wave.map(s=>s.frames),[88200,22050,44100,22050]);
  for(const s of wave.slice(0,3)){assert.ok(s.levels[0]>100);assert.equal(s.levels[1],0)}
  assert.deepEqual(wave[3].levels,[0,0]);
  console.log('PASS whole arrangement, clip, bounded loop, gain and pan in Web Audio WAV',JSON.stringify(wave));
  const proof=await page.evaluate(async()=>{
    const {gardenScore}=await import('/editor/music/GardenScore.js');
    const song=gardenScore(),night={areas:{Glasshouse:1},intensity:1,night:1},day={};
    const read=async(raw,inputs,clip=1)=>{
      const bytes=await E.renderWave(raw,{clip,inputs,tail:false});
      return new Int16Array(bytes.buffer,44);
    };
    const rms=pcm=>{
      let sum=0;
      for(const n of pcm)sum+=n*n;
      return +Math.sqrt(sum/pcm.length/32768**2).toFixed(6);
    };
    const instruments=[];
    for(const [i,l] of song.tracks.entries()){
      const copy=structuredClone(song);copy.tracks[i].solo=true;
      instruments.push([l.title,rms(await read(copy,day)),rms(await read(copy,night))]);
    }
    const mix=await read(song,night,null);
    const one=structuredClone(song);
    one.tracks[0].solo=true;
    const original=await read(one,day);
    one.tracks[0].voice='absent';
    const replaced=await read(one,day);
    return {frames:mix.length/2,rms:rms(mix),instruments,
      patch:original.length===replaced.length&&original.every((n,i)=>n===replaced[i])};
  });
  assert.equal(proof.frames,Math.round(44100*128*15/112));
  assert.ok(proof.rms>.001&&proof.rms<.35);
  assert.deepEqual(proof.instruments.map(([,day,night])=>[day>0,night>0]),[
    [true,false],[false,true],[true,true],[false,true],[true,true],[false,true]
  ]);
  assert.equal(proof.patch,true);
  const layers=await page.evaluate(async()=>{
    const {freshScore}=await import('/audio/score.js');
    const {attachWorld}=await import('/audio/director.js');
    const {Events}=await import('/core/Events.js');
    const {tone,N}=await import('/audio/core.js');
    const song=freshScore('Velvet chords');
    song.bpm=120;
    song.tracks.length=1;
    const l=song.tracks[0];
    Object.assign(l,{voice:'custom',shape:'sine',attack:.005,release:.17});
    for(let step=0;step<32;step++)for(const pitch of [0,4,7]){
      l.notes.push({pattern:0,step,pitch,length:2,velocity:.56,delay:step%2?.5:0});
    }
    const level={settings:{musicTrack:'song:velvet',bpm:120},
      ext:{music:{room:{version:1,dialogue:23,prerender:true}},songs:{velvet:song}},parts:[]};
    const ctx={level,time:0,events:new Events(),paused:true,player:{pos:{x:0,y:0,z:0}}};
    const system=attachWorld(ctx);
    const delay=t=>new Promise(resolve=>setTimeout(resolve,t));
    let preview;
    try{
      ctx.music.play();
      const deck=E.mainDeck(),cache=deck.cache;
      await cache.ready;
      await delay(700);
      const stats=structuredClone(E.engineStats());
      const duck=E.engineState.duck;
      const offline=new OfflineAudioContext(2,S.ctx.sampleRate,S.ctx.sampleRate);
      const left=offline.createGain(),right=offline.createGain(),out=offline.createChannelMerger(2);
      left.connect(out,0,0);right.connect(out,0,1);out.connect(offline.destination);
      const notes=deck.tr.score.steps[1];
      for(const n of notes){
        const at=Math.round((.125+n.delay*.125)*S.ctx.sampleRate)/S.ctx.sampleRate;
        if(!cache.play(n,left,at))throw Error('Missing rendered tone');
        tone(right,at,{type:l.shape,f:N(n.pitch),dur:.25,vol:.115*n.velocity,attack:l.attack,hold:.05,release:l.release});
      }
      const buffer=await offline.startRendering();
      const printed=buffer.getChannelData(0),reference=buffer.getChannelData(1);
      let power=0,difference=0;
      for(let i=0;i<reference.length;i++){
        power+=reference[i]**2;difference+=(reference[i]-printed[i])**2;
      }
      ctx.music.setBpm(176);
      const retired=structuredClone(cache.stats),bpm=deck.cache.bpm;
      await deck.cache.ready;
      ctx.music.stop(0);
      const after=structuredClone(deck.cache.stats);
      preview=E.previewScore(song,null,null,null,false,false,{prerender:true,meters:true});
      for(let i=0;i<120&&!preview.stats().prerender.hits;i++)await delay(100);
      const heard=structuredClone(preview.stats());
      l.notes=[{step:1,pitch:0,length:32,velocity:.7}];
      preview.editNotes(song);
      const edited=structuredClone(preview.stats());
      preview();
      const cleaned=structuredClone(preview.stats());
      song.bpm=60;l.release=2;
      song.clips=[{id:'tail',start:0,length:2,repeat:1,transpose:0}];
      const wav=await E.renderWave(song,{tail:true}),pcm=new Int16Array(wav.buffer,44);
      let late=0;
      for(let i=4*44100*2;i<pcm.length;i++)late=Math.max(late,Math.abs(pcm[i]));
      return {stats,duck,retired,bpm,after,heard,edited,cleaned,
        frames:pcm.length/2,late,referenceRms:Math.sqrt(power/reference.length),errorRatio:Math.sqrt(difference/power)};
    }finally{preview?.();system.dispose();E.stop(0)}
  });
  console.log('Layer render',JSON.stringify(layers));
  assert.equal(layers.stats.prerender.state,'ready');
  assert.equal(layers.stats.prerender.groups,1);
  assert.ok(layers.stats.prerender.hits>0);
  assert.equal(layers.duck,.23);
  assert.ok(layers.referenceRms>.001&&layers.errorRatio<.01);
  assert.equal(layers.bpm,176);
  for(const state of [layers.retired,layers.after,layers.cleaned.prerender]){
    assert.equal(state.state,'off');assert.equal(state.bytes,0);
  }
  assert.ok(layers.heard.prerender.hits>0);
  assert.equal(layers.edited.prerender.hits,0);
  assert.equal(layers.cleaned.voices,0);
  assert.ok(layers.frames>10*44100&&layers.late>250);
  console.log('PASS real prerendered chords against direct synth, dialogue gain, BPM changes, preview edits and extended WAV release');
  assert.deepEqual(errors,[]);
  console.log('PASS eight bars of Clockwork Garden, six solo stems across two mixes and exact missing-patch fallback',JSON.stringify(proof));
}catch(e){console.error('Page errors',errors);throw e}
finally{await browser.close();srv.close()}
