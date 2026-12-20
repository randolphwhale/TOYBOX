// Real input and Web Audio in a tiny editor host. See musicWorld48 for the
// full game and standalone player. Do not share a profile with the game.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {puppeteer,serve} from './lib.mjs';
import {inspectScore} from '../../src/audio/scoreImport.js';
import {stepTick,noteTicks} from '../../src/audio/arrangement.js';

const out=path.resolve(process.argv[2]||'../music48-ui');
fs.mkdirSync(out,{recursive:true});
const files=fs.mkdtempSync(path.join(out,'files-'));
const P=await puppeteer(),browser=await P.launch({headless:'shell',args:['--no-sandbox','--js-flags=--expose-gc']});
const {srv,url}=serve(process.cwd()+'/src');
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(String(e.stack||e)));
page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
page.setDefaultTimeout(35000);
const client=await page.createCDPSession();
await client.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:files});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const byLabel=label=>'#music-room [aria-label="'+label+'"]';
const cell=name=>'#music-room .roll [aria-label^="'+name+' ·"]';
async function click(label,context='#music-room',index=0){
  const handle=await page.evaluateHandle((label,context,index)=>[...document.querySelectorAll(context+' button')].filter(b=>b.textContent.trim()===label)[index],label,context,index);
  const el=handle.asElement();
  assert.ok(el,'No button '+label);
  assert.equal(await el.evaluate(b=>b.disabled),false,'Disabled '+label);
  await el.click();await handle.dispose();
}
const field=(label,value)=>page.$eval(byLabel(label),(el,v)=>{
  el.focus();el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));
},String(value));
const dots=()=>page.$$eval('.roll .dot',nodes=>nodes.length);
async function range(from,to){
  const start=await page.$(cell(from)),end=await page.$(cell(to));
  assert.ok(start&&end,'Missing roll cells '+from+' '+to);
  await start.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));
  const a=await start.boundingBox(),b=await end.boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});await page.mouse.up();
}
const shot=async name=>page.screenshot({path:path.join(out,name+'.png')});
const controls=async label=>{
  const report=await page.evaluate(()=>{
    const root=document.querySelector('#music-room'),sheet=root.querySelector('.sheet'),body=root.querySelector('.body');
    const buttons=[...root.querySelectorAll('button')];
    const over=buttons.filter(b=>b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2);
    const unlabeled=[...root.querySelectorAll('input,select,button')].filter(b=>b.type!=='file'&&!b.getAttribute('aria-label')&&!b.closest('label')&&!b.textContent.trim());
    return {width:innerWidth,height:innerHeight,overflow:body.scrollWidth-body.clientWidth,
      visible:sheet.getBoundingClientRect().bottom<=innerHeight&&root.querySelector('header').getBoundingClientRect().top>=0,
      clipped:over.map(b=>b.textContent).slice(0,5),unlabeled:unlabeled.length};
  });
  console.log(label,JSON.stringify(report));
  assert.equal(report.overflow,0);assert.ok(report.visible);assert.deepEqual(report.clipped,[]);assert.equal(report.unlabeled,0);
};
const download=async(label,suffix)=>{
  // Download managers can replace the same filename in place.
  const modified=name=>fs.statSync(path.join(files,name),{bigint:true,throwIfNoEntry:false})?.mtimeNs;
  const original=new Map(fs.readdirSync(files).map(n=>[n,modified(n)]));
  await click(label);
  for(let n=0;n<300;n++){
    const file=fs.readdirSync(files).find(name=>name.endsWith(suffix)&&modified(name)!==original.get(name));
    if(file)return path.join(files,file);
    await wait(80);
  }
  throw Error('Missing download '+suffix+' '+await page.$eval('.error',el=>el.textContent));
};
const init=async()=>{
  await page.setViewport({width:1200,height:820});
  await page.goto(url+'audio/score.js');
  await page.evaluate(async()=>{
    const {openMusicRoom}=await import('/editor/MusicRoom.js');
    const {History}=await import('/editor/History.js');
    const E=await import('/audio/musicEngine.js');
    const {gardenScore}=await import('/editor/music/GardenScore.js');
    const {S,mixer}=await import('/audio/core.js');
    const level={name:'Workshop',settings:{musicTrack:'meadow'},ext:{songs:{garden:gardenScore()}},parts:[
      {type:'start',id:'here',pos:[0,1,-2]},{type:'grass_block',id:'ground',pos:[0,0,0],scale:[8,1,8]},
      {type:'ch_beat_conductor',id:'tempo',pos:[0,1,2],props:{bpm:134,perBar:'4'}},
      {type:'ch_beat_spikes',id:'spikes',pos:[0,1,4],props:{pattern:'x..x....',offset:1}},
      {type:'trigger_zone',id:'pads',pos:[0,0,0],scale:[2,1,2],props:{name:'Greenhouse',musicCue:'song:garden',musicStem:'Glasshouse',musicSync:'now'}},
      {type:'trigger_zone',id:'quiet',pos:[0,0,0],scale:[4,1,4],props:{name:'Outer garden',musicCue:'cosy',musicLayer:.45,musicTime:'night',musicSchedule:'winter friday'}}
    ]};
    const store={level,getLevel:()=>level,get:id=>level.parts.find(p=>p.id===id),
      setExt:o=>Object.assign(level.ext,o),setSettings:o=>Object.assign(level.settings,o),
      patchParts:items=>{for(const {id,patch} of items)Object.assign(store.get(id),patch)}};
    const ed={store,history:new History(store),selection:new Set(['quiet'])};
    document.body.replaceChildren();
    Object.assign(window,{E,S,mixer,ed,level,openRoom:key=>openMusicRoom(ed,key)});
    window.openRoom();
  });
};
try{
  console.log(await browser.version());
  await init();
  assert.equal(await page.$$eval('.roll button.ruler',r=>r.length),16);
  await controls('Stamps');await shot('stamps');
  assert.match(await page.$eval('.clock-choice .fit',e=>e.textContent),/Keeps.*Beat Conductor, Beat Spikes/);
  await click('Zone map');await click('Listen here');
  assert.equal(await page.$eval('[aria-label="Map region"]',el=>el.value),'1');
  const at=await page.$eval('.map-clock',el=>el.textContent);
  assert.ok(at.includes('134 BPM'),at);
  await page.waitForFunction(a=>document.querySelector('.map-clock').textContent!==a,{polling:100},at);
  const bands=await page.evaluate(()=>{
    const map=document.querySelector('.music-map'),canvas=map.querySelector('canvas');
    const height=map.querySelector('input[type=number]');
    const change=value=>{height.value=value;height.dispatchEvent(new Event('input'));return canvas.toDataURL()};
    const low=change(.1),high=change(5),back=change(.1);
    return low!==high&&back===low;
  });
  assert.ok(bands,'Altitude changed the sound but left the map stale');
  await click('Zoom in');await click('Zoom in');await page.focus('.music-map canvas');
  await page.keyboard.down('Shift');await page.keyboard.press('ArrowRight');await page.keyboard.up('Shift');
  assert.match(await page.$eval('.music-map output',el=>el.textContent),/^X 0.1/);
  const follow=await page.$eval('.music-map canvas',canvas=>{
    for(let j=0;j<55;j++)canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}));
    const g=canvas.getContext('2d'),pixels=g.getImageData(0,0,canvas.width,canvas.height).data;
    let gold=0;
    for(let j=0;j<pixels.length;j+=4){
      if(pixels[j]===255&&pixels[j+1]===205&&pixels[j+2]===73)gold++;
    }
    return gold;
  });
  assert.ok(follow>20,'The listener walked off the map');
  await page.keyboard.press('Home');
  assert.match(await page.$eval('.music-map output',el=>el.textContent),/^X 0.0 · Y 0.1 · Z 0.0/);
  await page.evaluate(()=>ed.selection.clear());
  console.log('PASS map opens the selected zone, redraws altitude, zooms, moves 10 cm, follows arrows and recentres');
  await click('■ Stop');await click('Zone map');
  console.log('PASS first gesture starts a moving map clock with the conductor BPM');
  await click('Cancel');
  const settings=await page.evaluate(async()=>{
    const {musicSection}=await import('/editor/MusicEntry.js');
    const {h}=await import('/editor/dom.js');
    const before={track:'song:garden',bpm:109,custom:{choir:[1,2]}};
    level.ext.music=before;delete level.settings.musicTrack;
    const line=(label,...body)=>h('div',{},label,...body);
    document.body.replaceChildren(musicSection(ed,level,h,line,line));
    return document.querySelector('[aria-label="Level theme"]').value;
  });
  assert.equal(settings,'song:garden');
  await page.click('details summary');
  await page.select('[aria-label="Low health"]','last');
  await page.select('[aria-label="Always layers"]','true');
  await page.$eval('[aria-label="Dialogue mix %"]',el=>{el.value='23';el.dispatchEvent(new Event('change'))});
  const configured=await page.evaluate(()=>{
    const after=structuredClone(level.ext.music);ed.history.undo();
    const undone=structuredClone(level.ext.music);ed.history.redo();
    return {after,undone,redo:level.ext.music};
  });
  assert.deepEqual(configured.after,{track:'song:garden',bpm:109,custom:{choir:[1,2]},
    room:{version:1,health:'last',prerender:true,dialogue:23}});
  assert.deepEqual(configured.redo,configured.after);
  assert.equal(configured.undone.room.dialogue,undefined);
  await page.evaluate(()=>openRoom());
  await click('▶ Play');
  await page.waitForFunction(()=>document.querySelector('.layer-status')?.textContent.includes('sounds prerendered'),{polling:90});
  await click('Cancel');
  assert.deepEqual(await page.evaluate(()=>level.ext.music),configured.after);
  await init();
  console.log('PASS inherited theme, local rendering choice, legacy data, mix undo and redo, active render status');
  await range('C4 bar 1 beat 1','G4 bar 1 beat 2.5');
  const count=await dots();assert.ok(count>=3);
  await click('Undo');assert.equal(await dots(),0);
  await click('Redo');assert.equal(await dots(),count);
  await click('Undo');
  await range('C4 bar 1 beat 1','C4 bar 1 beat 3');
  assert.equal(await dots(),1);
  assert.ok(await page.$$eval('.tail',nodes=>nodes.length)>=4);
  await click('Undo');
  await click('Piano roll');
  await page.focus(cell('C4 bar 1 beat 1'));
  await page.keyboard.press('Space');assert.equal(await dots(),0);
  await page.keyboard.press('Enter');assert.equal(await dots(),1);
  await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
  await page.keyboard.down('Shift');await page.keyboard.press('ArrowLeft');await page.keyboard.up('Shift');
  assert.equal(await page.$$eval('.cursor',nodes=>nodes.length),2);
  await page.keyboard.press('Delete');assert.equal(await dots(),0);
  await page.keyboard.down('Control');await page.keyboard.press('z');await page.keyboard.up('Control');
  assert.equal(await dots(),2);
  await click('Redo');assert.equal(await dots(),0);
  console.log('PASS one history entry for a painted stroke, undo/redo and grid keyboard selection');
  await page.click(cell('C4 bar 1 beat 1'));
  await click('Edit notes');await click('Major chord');assert.equal(await dots(),3);
  await page.click(cell('A4 bar 1 beat 2'));
  await click('Triplet');assert.equal(await dots(),6);
  await page.click(cell('C4 bar 2 beat 4.75'));await field('Length ticks',720);
  await page.click(cell('Snare bar 1 beat 3'));await field('Delay ticks',39);
  await field('Song name','Wind-up waltz');await field('BPM',173);
  await page.click(byLabel('Add cue at step 1'));await field('Marker name','Lantern');
  await field('Output signal','B');await click('Add marker');
  await click('Markers & signals');
  await page.evaluate(()=>document.querySelector('.body').scrollTop=0);await shot('roll');
  await click('Simple stamps');assert.ok((await page.$eval('.roll',el=>el.textContent)).includes('×3'));
  await click('Undo');await click('Redo');
  for(const [width,height] of [[390,844],[800,600],[1280,910]]){
    await page.setViewport({width,height});
    await controls('Collapsed chord');
    await shot('simple-'+width);
  }
  await click('Share');
  const file=await download('Export Toybox song','.json');
  const score=JSON.parse(fs.readFileSync(file));
  assert.equal(score.ppq,480);assert.equal(score.name,'Wind-up waltz');
  assert.deepEqual(score.tracks[0].notes.map(n=>n.tick),[0,0,0,480,640,800,3720]);
  assert.deepEqual(score.tracks[3].notes.map(n=>n.tick),[999]);
  assert.equal(score.tracks[0].notes.at(-1).ticks,720);
  assert.equal(score.markers[0].name,'Lantern');assert.equal(score.markers[0].channel,'B');
  inspectScore(score);
  const midi=await download('Export MIDI','.mid');
  assert.equal(fs.readFileSync(midi).subarray(0,4).toString(),'MThd');
  const wave=await download('Export WAV','.wav');
  const audio=fs.readFileSync(wave);
  assert.equal(audio.subarray(0,4).toString(),'RIFF');
  const samples=new Int16Array(audio.buffer,audio.byteOffset+44,(audio.length-44)/2);
  const peak=samples.reduce((m,n)=>Math.max(m,Math.abs(n)),0);assert.ok(peak>300);
  console.log('PASS chord, triplet, tie and 39-tick snare survive view and history roundtrip.',fs.statSync(file).size,'JSON bytes,',audio.length,'WAV bytes. Peak',peak);
  const malformed=path.join(files,'bad.json');
  fs.writeFileSync(malformed,JSON.stringify({...score,tracks:Array(13).fill(score.tracks[0])}));
  const upload=async(file,success)=>{
    const input=await page.$('#music-room input[accept=".json"]');
    await input.uploadFile(file);
    await page.waitForFunction(ok=>ok?document.querySelector('.pending'):document.body.textContent.includes('Cannot import'),{polling:60},success);
  };
  await upload(malformed,false);assert.equal(await page.$('.pending'),null);
  await upload(file,true);await click('Import as copy');
  const exported=JSON.parse(fs.readFileSync(await download('Export Toybox song','.json')));
  assert.deepEqual(exported,score);
  await click('Use in level');
  const result=await page.evaluate(()=>({score:level.ext.songs.tune1,settings:level.settings,conductor:ed.store.get('tempo').props}));
  assert.deepEqual(result.score,score);assert.equal(result.settings.bpm,134);
  assert.equal(result.settings.musicTrack,'song:tune1');
  assert.equal(result.conductor.bpm,134);
  console.log('PASS invalid file preserved the draft, reimport matched every event and cue, Fit retained conductor BPM');

  await page.evaluate(()=>openRoom('tune1'));
  await click('Piano roll');await field('Tempo when used','song');
  assert.match(await page.$eval('.clock-choice .impact',e=>e.textContent),/retimes.*Beat Spikes.*Conductor BPM/);
  await click('Use in level');
  const adopted=await page.evaluate(()=>{
    const read=()=>[level.settings.bpm,ed.store.get('tempo').props.bpm];
    const a=read();ed.history.undo();const b=read();ed.history.redo();return [a,b,read()];
  });
  assert.deepEqual(adopted,[[173,173],[134,134],[173,173]]);
  await page.evaluate(()=>openRoom('tune1'));
  await click('Piano roll');await click('Link');await click('Clips & loop');
  await field('First step',3);await field('Last step',18);await field('Repeats',2);await field('Transpose',5);
  await click('Unlink ×2');
  assert.equal(await page.$eval(byLabel('Repeats'),el=>+el.value),2);
  assert.equal(await page.$eval(byLabel('First step'),el=>+el.value),3);
  assert.equal(await page.$eval(byLabel('Last step'),el=>+el.value),18);
  await field('Repeats',1);await field('Step',9);await click('Split before step');
  assert.equal(await page.$$eval('button.clip',els=>els.length),3);
  await field('Loop from','clip2');await field('Loop through','clip3');await click('Listen to loop');
  await wait(400);await click('■ Stop');
  await controls('Clips');await shot('clips');
  await click('Cancel');assert.equal(await page.evaluate(()=>level.ext.songs.tune1.clips.length),1);
  console.log('PASS conductor adoption is one history entry. Linked clip trim, repeat, transpose, unlink, split and loop preview followed by cancel');
  await page.evaluate(()=>openRoom('tune1'));await click('Make an answer');
  assert.equal(await page.$$eval('.answer',nodes=>nodes.length),3);
  await click('Listen','.answer',0);await click('■ Stop');
  await click('Keep','.answer',1);
  await click('Add A2','.readout',0);
  await shot('answer');
  await click('Piano roll');await click('Synth');
  await field('Noise %',18);await field('Waveform','sawtooth');await field('Patch name','Fuzzy keys');
  await click('Save patch');
  assert.equal(await page.$eval(byLabel('Saved patches'),el=>el.options.length),2);
  await field('Waveform','sine');await field('Saved patches','patch1');await click('Apply patch');
  assert.equal(await page.$eval(byLabel('Waveform'),el=>el.value),'sawtooth');
  await field('Saved patches','patch1');await click('Remove preset');
  assert.equal(await page.$eval(byLabel('Saved patches'),el=>el.options.length),1);
  await page.focus(cell('C4 bar 1 beat 1'));await page.keyboard.press('Enter');await field('Slide',5);
  await click('Automation');await field('Point level %',55);await click('Set point');
  await click('Beat blocks');await field('Beat guide','spikes');
  await click('Copy rhythm to drums');await click('Add warning bells');
  await click('Save only');
  const changed=await page.evaluate(()=>level.ext.songs.tune1);
  assert.equal(changed.tracks[0].notes[0].slide,5);
  assert.ok(changed.tracks[0].notes.length>=12);
  assert.equal(changed.tracks[0].noise,.18);
  assert.ok(changed.tracks[2].notes.some(n=>n.pitch===-15&&n.step===0));
  assert.equal(changed.tracks[0].gainMap[0].value,.55);
  assert.ok(changed.tracks.some(l=>l.voice==='bell'&&l.notes.length));
  assert.equal(changed.tracks[3].notes.length,3);
  console.log('PASS previews, answer and bass acceptance, patch save, apply and delete, slide, automation, warning bells and editable percussion');
  await page.evaluate(()=>openRoom('garden'));
  await click('Beat blocks');await click('Rehearse at 75%');
  await page.waitForSelector('.tbx-arcade.on');
  assert.ok(await page.evaluate(()=>E.engineState.suppress===2));
  await wait(340);await shot('cabinet');
  await page.keyboard.press('Space');await wait(850);await shot('taps');
  await page.keyboard.press('e');
  await page.waitForFunction(()=>E.engineState.suppress===1&&!document.querySelector('.tbx-arcade.on'),{polling:100});
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Beat Tapper lane');
  console.log('PASS Beat Tapper rehearsal, nested sound suppression, keyboard exit and focus return');
  await click('Layer test');await click('Simulate gameplay');
  const zoneSlider=byLabel('Preview Glasshouse');
  await page.$eval(zoneSlider,e=>{e.value='70';e.dispatchEvent(new Event('input'))});
  await page.waitForFunction(()=>+document.querySelector('[role="meter"]').getAttribute('aria-valuenow')>0,{polling:60});
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  assert.equal(await page.$('.running'),null);
  await click('Zone map');await click('Listen here');
  const map=()=>page.$eval('.music-map output',el=>el.textContent);
  assert.ok((await map()).includes('Greenhouse'));
  await page.$eval('.music-map input[type=time]',el=>{el.value='22:30';el.dispatchEvent(new Event('change'))});
  await page.click('.music-map input[type=checkbox]');
  await shot('zone');
  await page.setViewport({width:390,height:840});
  await controls('Zone map narrow');
  await page.$eval('.map-layout',map=>map.scrollIntoView({block:'center'}));
  await shot('zone-narrow');
  await page.setViewport({width:1280,height:910});
  await page.focus('.music-map canvas');
  for(let i=0;i<10;i++)await page.keyboard.press('ArrowRight');
  const read=await map();
  assert.ok(read.includes('Outer garden')&&!read.includes('Greenhouse'),read);
  await click('■ Stop');
  await click('Piano roll');
  for(const tab of ['Markers & signals','Automation','Synth','Layer test','Zone map','Edit notes','Note list','Song shelf','Share']){
    await click(tab);
    await controls(tab);
  }
  await click('Cancel');
  const state=await page.evaluate(()=>({suppress:E.engineState.suppress,levels:mixer.levels(),track:level.settings.musicTrack}));
  assert.equal(state.suppress,0);
  assert.equal(state.track,'song:tune1');
  assert.equal(state.levels.music,.7);
  console.log('PASS isolated layer mix, moving listener, schedules, gain meter, blur, Stop, close, 9 drawer layouts');
  const legacy={name:'Tiny recorder',bpm:109,sig:3,tracks:[{voice:'flute',steps:[1,2,4,null]}]};
  await page.evaluate(song=>{level.ext.songs.old=song;openRoom('old')},legacy);
  assert.match(await page.$eval('.error',e=>e.textContent),/copy/);
  await click('Save only');
  const copied=await page.evaluate(()=>({old:level.ext.songs.old,remix:level.ext.songs.tune2,theme:level.settings.musicTrack}));
  assert.deepEqual(copied.old,legacy);assert.equal(copied.remix.tracks[0].notes.length,3);
  assert.equal(copied.remix.sig,3);assert.equal(copied.theme,'song:tune1');
  console.log('PASS editable copy leaves classic song and selected soundtrack intact');
  await page.evaluate(()=>openRoom());
  await click('Piano roll');await field('Song name','Rescue phrase');await field('BPM',200);
  await page.click(byLabel('Count in'));await click('Tap record');
  await page.waitForFunction(()=>!document.querySelector('header output').textContent.includes('Counting'),{polling:60});
  await page.click(byLabel('Hear D4'));await click('■ Stop');
  await page.waitForFunction(()=>Object.values(sessionStorage).some(s=>s.includes('Rescue phrase')),{polling:60});
  await page.reload();await init();
  await page.waitForSelector('#music-room');
  const drafts=await page.evaluate(()=>Object.values(sessionStorage));
  // This host recreates an unsaved level on each navigation. The recovered
  // draft was attached to its first tune, keyed by the level name and ID.
  assert.equal(drafts.length,1);
  await click('Recover');await click('Save only');
  const rescued=await page.evaluate(()=>level.ext.songs.tune1);
  assert.equal(rescued.name,'Rescue phrase');
  assert.ok(rescued.tracks[0].notes.some(n=>n.pitch===2));
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  console.log('PASS bar count-in, tap recording, interruption, session recovery and cleanup');
  const preserved=await page.evaluate(()=>{
    level.settings.musicTrack='meadow';
    level.ext.songs.meadow=structuredClone(level.ext.songs.garden);
    openRoom();return structuredClone(level.ext.songs.meadow);
  });
  await click('Piano roll');await field('Song name','Brand new');
  await click('Save only');
  const isolated=await page.evaluate(()=>({songs:level.ext.songs,theme:level.settings.musicTrack}));
  assert.deepEqual(isolated.songs.meadow,preserved);
  assert.equal(isolated.theme,'meadow');assert.equal(isolated.songs.tune2.name,'Brand new');
  await page.evaluate(()=>openRoom('tune2'));
  await click('Piano roll');await field('Song name','New response');
  const latest=await page.evaluate(()=>{
    level.ext.songs.tune2.name='Supplier edit';
    level.ext.songs.tune3={unknown:42};
    return structuredClone(level.ext.songs);
  });
  await click('Save only');
  const changes=await page.evaluate(()=>{
    const after=structuredClone(level.ext.songs);ed.history.undo();
    return {after,before:level.ext.songs};
  });
  assert.equal(changes.after.tune4.name,'New response');
  delete changes.after.tune4;
  assert.deepEqual(changes.after,latest);assert.deepEqual(changes.before,latest);
  await page.evaluate(()=>{
    openRoom('tune2');
    // A store operation can replace the whole part object. Preserve its
    // latest settings on both sides of a tempo adoption.
    level.settings={...level.settings,bpm:145};
    level.parts=level.parts.map(p=>p.id==='tempo'?{...p,props:{bpm:149,perBar:'3',accent:'chord'}}:p);
  });
  await click('Piano roll');await field('BPM',108);await field('Tempo when used','song');await click('Use in level');
  const replaced=await page.evaluate(()=>{
    const read=()=>structuredClone([level.settings.bpm,ed.store.get('tempo').props]);
    const after=read();ed.history.undo();return [after,read()];
  });
  assert.deepEqual(replaced,[[108,{bpm:108,perBar:'3',accent:'chord'}],[145,{bpm:149,perBar:'3',accent:'chord'}]]);
  await page.evaluate(()=>{level.ext.songs=['foreign'];openRoom()});
  await click('Save only');assert.match(await page.$eval('.error',e=>e.textContent),/different format/);
  await click('Cancel');assert.deepEqual(await page.evaluate(()=>level.ext.songs),['foreign']);
  console.log('PASS built-in selection isolates a local namesake, concurrent changes kept through save and undo, unsupported collection preserved');
  assert.deepEqual(errors,[]);
}catch(error){
  try{await shot('failed');console.error(errors,await page.$eval('.error',el=>el.textContent))}catch{}
  throw error;
}finally{await browser.close();srv.close()}
