// Music Room pane. Every function is driven through the real interface and
// checked in the exported song, then the layout is measured for movement.
//   npx vite --port 5199     (once)
//   node dev/qa/music_room_browser.mjs [--url http://127.0.0.1:5199/] [--shots folder]
import {puppeteer,opt,sleep} from './lib.mjs';
import assert from 'node:assert/strict';
const url=opt('url','http://127.0.0.1:5199/'), shots=opt('shots','');
const P=await puppeteer(), browser=await P.launch({headless:'shell',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const errors=[];let checks=0;
const ok=(value,name)=>{checks++;assert.ok(value,name);};
const same=(a,b,name)=>{checks++;assert.deepEqual(a,b,name);};
async function room({width=1440,height=900,zones=false,noAudio=false}={}){
  const p=await browser.newPage();await p.setViewport({width,height});
  p.on('pageerror',e=>errors.push(e.stack));
  if(noAudio)await p.evaluateOnNewDocument(()=>{window.AudioContext=window.webkitAudioContext=undefined;});
  await p.goto(url+'src/audio/score.js');
  await p.evaluate(async zones=>{
    document.body.innerHTML='';sessionStorage.clear();
    window.saved=[];window.files=[];
    HTMLAnchorElement.prototype.click=function(){files.last=this.download;};
    const make=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{files.push(b);return make(b);};
    const {openMusicRoom}=await import('/src/editor/MusicRoom.js');
    const {freshScore}=await import('/src/audio/score.js');
    const one=freshScore('First');one.tracks[0].notes.push({pattern:0,pitch:0,step:0,length:2,velocity:1,delay:0});
    const level=window.level={name:'T',settings:{bpm:100},ext:{songs:{one}},parts:zones?[{id:'z',type:'trigger_zone',pos:[0,0,0],scale:[1,1,1],props:{musicCue:'town',name:'Yard'}}]:[]};
    const app={setExt:o=>level.ext={...level.ext,...o},setSettings:o=>Object.assign(level.settings,o)};
    window.reopen=key=>openMusicRoom({store:{getLevel:()=>level},history:{push:c=>{saved.push(c.label);window.lastEdit=c;c.do(app);}}},key);
    window.app2=app;reopen();
  },zones);
  const q=s=>'#music-room '+s;
  const t={p,
    async click(text,scope=''){await p.evaluate((text,scope)=>{const b=[...document.querySelectorAll('#music-room '+scope+' button')].find(b=>b.textContent===text);if(!b)throw Error('No button '+text);if(b.disabled)throw Error('Disabled '+text);b.click();},text,scope);},
    async set(name,v){await p.evaluate((name,v)=>{const el=document.querySelector('#music-room [aria-label="'+name+'"]');if(!el)throw Error('No field '+name);el.focus();el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},name,v);await sleep(30);},
    async tab(name){await p.evaluate(name=>{const b=[...document.querySelectorAll('#music-room .tabs button')].find(b=>b.textContent===name);if(!b.classList.contains('on'))b.click();},name);},
    // Export through the interface, then put the previous tool panel back.
    async song(){return p.evaluate(async()=>{
      const tabs=()=>[...document.querySelectorAll('#music-room .tabs button')], on=tabs().find(b=>b.classList.contains('on'))?.textContent;
      if(on!=='Share')tabs().find(b=>b.textContent==='Share').click();
      [...document.querySelectorAll('#music-room button')].find(b=>b.textContent==='Export Toybox song').click();
      const s=JSON.parse(await files.at(-1).text());
      if(on!=='Share')tabs().find(b=>b.textContent===(on||'Share')).click();
      return s;});},
    async at(f,x=.4){const r=await p.evaluate(f=>{const r=document.querySelector('#music-room [data-f="'+f+'"]').getBoundingClientRect();return [r.x,r.y,r.width,r.height]},f);return [r[0]+r[2]*x,r[1]+r[3]/2];},
    async tap(f,o={}){await p.mouse.move(...await t.at(f,o.x));await p.mouse.down(o);await p.mouse.up(o);await sleep(25);},
    async drag(a,b,o={}){await p.mouse.move(...await t.at(a,o.x));await p.mouse.down(o);await p.mouse.move(...await t.at(b,o.x),{steps:12});await p.mouse.up(o);await sleep(25);},
    text:s=>p.$eval(q(s),e=>e.textContent), count:s=>p.$$eval(q(s),e=>e.length),
    layout:()=>p.evaluate(()=>['.sheet','header','.transport','.order','.lanes','.desk','.cap','.scroll','.side','.status','.roll'].map(s=>{const r=document.querySelector('#music-room '+s).getBoundingClientRect();return [s,r.x,r.y,r.width,r.height].map(v=>typeof v==='number'?Math.round(v*10)/10:v).join(' ')}).join('\n')),
    async shot(name){if(shots)await p.screenshot({path:shots+'/'+name+'.png'});},
  };
  return t;
}
const notes=(s,i=0,pattern=0)=>s.tracks[i].notes.filter(n=>n.pattern===pattern);

async function writing(){
  const t=await room(), {p}=t;
  // stamp, hold, erase, select, resize, move
  await t.tap('cell:0:0:0');same(notes(await t.song()).map(n=>[n.pitch,n.step,n.length]),[[0,0,2]],'click stamps');
  await t.drag('cell:0:4:4','cell:0:4:10');same(notes(await t.song())[1].length,8,'drag holds');
  await t.drag('cell:0:4:10','cell:0:4:6',{x:.97});same(notes(await t.song())[1].length,4,'drag the end resizes');
  await p.keyboard.down('Shift');await t.drag('cell:0:4:4','cell:0:7:8');await p.keyboard.up('Shift');
  same(notes(await t.song())[1],{pattern:0,step:8,pitch:7,length:4,velocity:1,delay:0},'shift-drag moves');
  await p.keyboard.down('Shift');await t.tap('cell:0:7:8');await p.keyboard.up('Shift');
  ok((await t.text('.side h3')).includes('G4, step 9'),'shift-click selects');
  await t.set('Velocity',60);await t.set('Delay',25);await t.set('Length',5);
  same(notes(await t.song())[1],{pattern:0,step:8,pitch:7,length:5,velocity:.6,delay:.25},'note dials');
  await p.click('#music-room [aria-label=Undo]');same(notes(await t.song())[1].length,4,'undo');
  await p.click('#music-room [aria-label=Redo]');same(notes(await t.song())[1].length,5,'redo');
  await t.tap('cell:0:0:0');same(notes(await t.song()).length,1,'click erases');
  await t.tap('cell:0:7:8',{button:'right'});same(notes(await t.song()).length,0,'right click erases');
  await t.drag('cell:0:0:0','cell:0:9:6');ok(notes(await t.song()).length>=3,'drag paints across pitches');
  await t.drag('cell:0:0:0','cell:0:9:6',{button:'right'});same(notes(await t.song()).length,0,'right drag erases across');
  // keyboard
  await p.focus('#music-room [data-f="cell:0:0:0"]');
  await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowUp');await p.keyboard.press('Enter');await sleep(30);
  same(notes(await t.song()).map(n=>[n.pitch,n.step]),[[2,2]],'arrows and Enter');
  await p.focus('#music-room [data-f="cell:0:2:2"]');await p.keyboard.press('Space');await p.keyboard.press('Delete');await sleep(30);
  same(notes(await t.song()).length,0,'Delete erases');
  ok(await p.evaluate(()=>document.activeElement.dataset.f==='cell:0:2:2'),'the cursor stays on its cell');
  await p.keyboard.press('p');await sleep(300);same(await t.text('.play'),'■ Stop','P plays');await p.keyboard.press('p');same(await t.text('.play'),'▶ Play','P stops');
  await p.keyboard.down('Control');await p.keyboard.press('z');await p.keyboard.up('Control');await sleep(30);same(notes(await t.song()).length,1,'Ctrl+Z');
  // answer, clear
  await t.click('Answer');same(notes(await t.song()).map(n=>n.step),[2,18],'Answer');
  await t.click('Clear lane');same(notes(await t.song()).length,0,'Clear lane');
  // views and range
  await t.tap('cell:0:0:0');await t.click('Piano roll');ok(await t.count('[data-f="cell:0:1:1"]'),'piano roll shows sharps and sixteenths');
  for(let i=0;i<3;i++)await t.click('Octave ↑');
  same(await p.$eval('#music-room .desk .cap > button:last-child',b=>b.textContent+' '+b.style.visibility),'Find hidden notes (1) visible','hidden note found');
  await t.click('Find hidden notes (1)');ok(await t.count('[data-f="cell:0:0:0"]'),'and shown');
  await t.click('Octave ↓');
  const lowest=()=>p.$$eval('#music-room .key:not(.drum)',k=>k.at(-1).textContent), before=await lowest();
  await p.mouse.move(...await t.at('cell:3:0:0'));await p.mouse.wheel({deltaY:300});await sleep(60);ok(before!==await lowest(),'wheel scrolls pitch');
  await t.click('Simple stamps');
  await p.close();console.log('  notes, keyboard, undo, views');
}
async function mixing(){
  const t=await room(), {p}=t;
  await t.tap('cell:0:0:0');
  await t.set('Instrument','flute');await t.set('Level',40);await t.set('Octave',1);await t.set('Pan',-50);await t.set('Filter Hz',2000);await t.set('Echo',30);await t.set('Room',20);await t.set('Adaptive layer','night');
  const l=(await t.song()).tracks[0];
  same([l.voice,l.volume,l.octave,l.pan,l.filter,l.echo,l.room,l.role],['flute',.4,1,-.5,2000,.3,.2,'night'],'instrument dials');
  await t.set('Filter Hz slider',500);ok(Math.abs((await t.song()).tracks[0].filter-1900)<30,'filter slider is logarithmic');
  await p.click('#music-room [aria-label="Mute Flute"]');await p.click('#music-room [aria-label="Solo Velvet bass"]');await t.set('Level of Velvet bass 3',120);
  let s=await t.song();same([s.tracks[0].mute,s.tracks[2].solo,s.tracks[2].volume],[true,true,1.2],'mute, solo and level in the list');
  await t.click('+ Lane');s=await t.song();same([s.tracks.length,s.tracks[4].voice],[5,'bell'],'add lane');
  await t.click('Remove lane');same((await t.song()).tracks.length,4,'remove lane');
  await t.click('Tin drums','.lanes');same(await t.count('.key.drum'),8,'eight drums');
  await t.tap('cell:3:7:0');same(notes(await t.song(),3)[0].pitch,7,'crash');
  // song settings
  await t.set('BPM',140);await t.set('Swing %',20);await t.set('Song name','Hill walk');await t.set('Time signature','3');
  s=await t.song();same([s.bpm,s.swing,s.name,s.sig],[140,.2,'Hill walk',3],'song settings');same(await t.count('.ruler'),13,'3/4 grid');
  await t.set('Time signature','4');
  // arrangement
  await t.click('Link');await t.click('Duplicate');await t.click('+ Blank');same((await t.song()).order,[0,0,1,2],'link, duplicate, blank');
  same(notes(await t.song(),3,1).length,1,'duplicate copies notes');same(notes(await t.song(),3,2).length,0,'blank is empty');
  await p.click('#music-room [data-clip="0"]');await t.click('Unlink ×2');same((await t.song()).order,[3,0,1,2],'unlink');
  await t.click('Remove','.clipops');same((await t.song()).order,[0,1,2],'remove clip');
  await p.click('#music-room .remix');
  await p.evaluate(()=>{const e=document.querySelector('#music-room .remix');e.selectedIndex=3;e.dispatchEvent(new Event('change'));});
  s=await t.song();ok(s.name.endsWith('remix')&&s.order.length===4,'remix a theme');
  // typed values must not swallow the click that follows
  await p.click('#music-room [aria-label=BPM]',{count:3});await p.keyboard.type('90');await p.click('#music-room [data-clip="1"]');await sleep(60);
  same((await t.song()).bpm,90,'typed tempo kept');ok(await p.$eval('#music-room [data-clip="1"]',e=>e.classList.contains('on')),'and the click after it lands');
  // hear edits without a restart, playhead and progress
  await p.click('#music-room .play');await sleep(1500);const bar=await t.text('.transport output');
  await t.set('Level',70);await t.set('Pan',20);await t.set('BPM',150);await sleep(250);
  const later=await t.text('.transport output');ok(later!=='Bar 1 · 1'&&later>=bar,'the loop keeps its place through edits: '+bar+' then '+later);
  same(await t.count('.clip.live'),1,'playing clip shown');
  await p.click('#music-room .play');same(await t.count('.clip.live'),0,'stop clears it');
  // recording
  const n=(await t.song()).tracks.reduce((a,l)=>a+l.notes.length,0);
  await p.click('#music-room .record');await sleep(500);ok(await p.$eval('#music-room .record',e=>e.classList.contains('on')),'recording');
  const key=await p.$('#music-room .key');await key.click();await sleep(60);await p.click('#music-room .record');
  same((await t.song()).tracks.reduce((a,l)=>a+l.notes.length,0),n+1,'tap record adds a note');
  await p.click('#music-room .transport input');await p.click('#music-room .record');same(await t.text('.transport output'),'Counting in…','count in');await p.click('#music-room .play');
  await p.close();console.log('  mixer, song, arrangement, transport, recording');
}
async function panels(){
  const t=await room({zones:true}), {p}=t;
  await t.tap('cell:0:0:0');await t.tap('cell:0:2:4');await t.tap('cell:0:4:6');
  await p.click('#music-room .ruler:nth-child(4)');same(await t.text('.tabs .on'),'Markers & signals','ruler opens markers');
  await t.set('Marker name','Bridge');await p.evaluate(()=>{document.querySelector('#music-room [aria-label="Output signal"]').value='A';});await t.click('Add marker');
  same((await t.song()).markers,[{name:'Bridge',pattern:0,step:4,channel:'A'}],'add marker');
  await t.set('Marker name','Gate');await t.click('Update');same((await t.song()).markers[0].name,'Gate','update marker');
  await t.click('Remove','.studio');same((await t.song()).markers.length,0,'remove marker');
  await t.tab('Automation');await t.set('Step',1);
  await p.evaluate(()=>{document.querySelector('#music-room .studio label:nth-of-type(2) input').value=20;});await t.click('Set point');
  same((await t.song()).tracks[0].gainMap,[{step:0,pattern:0,value:.2}],'set a point');
  const c=await p.$eval('#music-room .curve',e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}), g=await p.$eval('#music-room .roll',e=>e.getBoundingClientRect().right);
  ok(Math.abs(c[0]+c[2]-g)<3,'automation lines up with the grid');
  await p.mouse.move(c[0]+c[2]*.5,c[1]+70);await p.mouse.down();await p.mouse.move(c[0]+c[2]*.9,c[1]+8,{steps:20});await p.mouse.up();await sleep(40);
  const curve=(await t.song()).tracks[0].gainMap;ok(curve.length>8&&curve.at(-1).value>1.2,'draw a fade');
  await p.click('#music-room [aria-label=Undo]');same((await t.song()).tracks[0].gainMap.length,1,'one drawing is one undo');
  await t.tab('Automation');await t.set('Step',1);await t.click('Remove','.studio');same((await t.song()).tracks[0].gainMap.length,0,'remove point');
  await t.tab('Synth');await t.click('Square');await t.set('Attack',50);await t.set('Tail',400);await t.set('Vibrato',1);await t.set('Tuning',12);
  let l=(await t.song()).tracks[0];same([l.voice,l.shape,l.attack,l.release,l.vibrato,l.detune],['custom','square',.05,.4,1,12],'synth');
  await t.set('Instrument','marimba');await t.tab('Synth');await t.click('Use synth');same((await t.song()).tracks[0].voice,'custom','use synth');
  await t.set('Adaptive layer','rain');await t.tab('Layer test');await t.set('Rain / storm',80);same(await t.text('.studio button'),'Hear all layers','slider starts the simulation');await t.click('Hear all layers');await p.click('#music-room .play');
  await t.tab('Edit notes');
  for(const [name,want] of [['Pitch +1',[[1,0],[3,4],[5,6]]],['Pitch −1',[[0,0],[2,4],[4,6]]],['Nudge right',[[0,1],[2,5],[4,7]]],['Nudge left',[[0,0],[2,4],[4,6]]],['Reverse',[[0,30],[2,26],[4,24]]],['Nudge right',[[0,31],[2,27],[4,25]]],['Snap eighths',[[0,30],[2,28],[4,26]]]]){
    await t.click(name);same(notes(await t.song()).map(n=>[n.pitch,n.step]),want,name);
  }
  await t.set('Time signature','3');same((await t.song()).sig,4,'3/4 refused while late steps are used');
  await t.tab('Note list');await p.click('#music-room .readout button');await t.click('Delete selected note');same(notes(await t.song()).length,2,'note list');
  await t.tab('Song shelf');await t.click('Listen');same(await t.text('.play'),'■ Stop','listen');await t.click('Copy · Here · First · one');same((await t.song()).name,'First','copy from shelf');
  await t.tab('Zone map');await t.click('Listen here');ok((await t.text('.music-map output')).includes('Yard'),'zone map');same(await t.text('.play'),'■ Stop','map plays');await p.click('#music-room .play');await t.shot('map');
  await t.tab('Share');await t.set('Credit','x').catch(()=>{});await p.evaluate(()=>{const e=document.querySelector('#music-room [placeholder="Composer or source"]');e.value='Dana';e.dispatchEvent(new Event('change'));});same((await t.song()).credit,'Dana','credit');
  await t.click('Export MIDI');ok(await p.evaluate(()=>files.last.endsWith('.mid')),'export MIDI');
  await t.set('WAV selection','clip');await t.click('Export WAV');await p.waitForFunction(()=>document.querySelector('#music-room .studio').textContent.includes('seconds of stereo WAV'),{timeout:20000});checks++;
  await p.evaluate(async()=>{const midi=files.filter(f=>f.type==='audio/midi').at(-1),dt=new DataTransfer();dt.items.add(new File([midi],'Cliff.mid'));const i=document.querySelector('#music-room input[accept*=".mid"]');i.files=dt.files;i.dispatchEvent(new Event('change'));});
  await p.waitForSelector('#music-room .pending');await t.click('Listen','.pending');await t.click('Replace draft');ok((await t.song()).tracks[0].notes.length,'import MIDI');
  await p.evaluate(async()=>{const f=files.filter(f=>f.type==='application/json')[0],dt=new DataTransfer();dt.items.add(new File([f],'a.json'));const i=document.querySelector('#music-room input[accept=".json"]');i.files=dt.files;i.dispatchEvent(new Event('change'));});
  await sleep(80);same((await t.song()).name,'My tune 1'.slice(0,7),'import song');
  await p.close();console.log('  every tool panel');
}
async function saving(){
  const t=await room(), {p}=t;
  await t.tap('cell:0:0:0');await sleep(600);
  await p.keyboard.press('Escape');ok(await p.$('#music-room .leave'),'Esc asks before losing work');
  await p.keyboard.press('Escape');ok(!await p.$('#music-room .leave')&&await p.$('#music-room'),'Esc again keeps editing');
  await t.click('Cancel');await t.click('Discard changes');ok(!await p.$('#music-room'),'discard');
  await p.evaluate(()=>reopen());await p.keyboard.press('Escape');ok(!await p.$('#music-room'),'nothing to lose, no question');
  // interrupted work
  await p.evaluate(()=>reopen());await t.tap('cell:0:0:0');await sleep(600);
  await p.evaluate(()=>{document.querySelector('#music-room').remove();reopen();});ok(await p.$('#music-room .draft button'),'draft offered');
  await t.click('Recover');same(notes(await t.song()).length,1,'draft recovered');
  await t.set('BPM',133);await p.click('#music-room [aria-label="Fit to current level"]');await t.click('Use in level');
  same(await p.evaluate(()=>[level.settings.musicTrack,level.settings.bpm,Object.keys(level.ext.songs)]),['song:tune1',100,['one','tune1']],'use, keeping the level tempo');
  await p.evaluate(()=>{lastEdit.undo(app2);});same(await p.evaluate(()=>[String(level.settings.musicTrack),Object.keys(level.ext.songs)]),['undefined',['one']],'the editor can undo it');
  await p.evaluate(()=>reopen('one'));await t.set('BPM',77);await t.click('Use in level');same(await p.evaluate(()=>level.settings.bpm),77,'adopt the song tempo');
  await p.evaluate(()=>reopen('one'));await t.click('New tune');await t.tap('cell:0:0:0');await t.click('Save only');
  same(await p.evaluate(()=>[level.settings.musicTrack,Object.keys(level.ext.songs)]),['song:one',['one','tune1']],'new tune, save only');
  await p.close();console.log('  save, cancel, recover, undo');
}
// Faults found in review, kept so they cannot return.
async function noAudio(){
  const t=await room({noAudio:true}), {p}=t;
  try{
    await p.click('#music-room .play');
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    same(await t.text('.play'),'▶ Play','no playhead without an audio clock');
    await p.click('#music-room .record');
    same(await p.$eval('#music-room .record',el=>el.getAttribute('aria-pressed')),'false','recording needs an audio clock');
  }finally{await p.close();}
}
async function guards(){
  const t=await room({width:1366,height:650}), {p}=t, undo=()=>p.click('#music-room [aria-label=Undo]');
  const focused=()=>p.evaluate(()=>{const e=document.activeElement;return !!e.closest('#music-room')&&e.id!=='music-room';});
  await t.tap('cell:0:4:8');await t.drag('cell:0:4:4','cell:0:4:12',{button:'right'});same(notes(await t.song()).length,0,'right drag from an empty cell erases');
  await undo();same(notes(await t.song()).length,1,'and can be undone');
  const e=await t.at('cell:0:4:8',.95);await p.mouse.move(...e);await p.mouse.down();await p.mouse.move(e[0]-15,e[1],{steps:4});await p.mouse.up();await sleep(30);
  same(notes(await t.song()).length,1,'a short pull on the end keeps the note');
  await undo();ok(await focused(),'focus stays inside when Undo runs out');
  await t.tap('cell:0:4:8');await p.mouse.wheel({deltaY:-400});await sleep(60);ok(await focused(),'focus stays inside after the wheel');
  await t.click('+ Blank');ok((await t.text('.side h3')).includes('next stamp'),'the selection does not follow into another clip');
  await p.click('#music-room [data-clip="0"]');
  // every pitch can be reached with a short grid
  await t.tab('Edit notes');await t.click('Piano roll');for(let i=0;i<2;i++)await t.click('Pitch +1');
  for(let i=0;i<5;i++)await t.click('Pitch +1');const high=notes(await t.song())[0].pitch;
  await t.tab('Note list');await p.click('#music-room .readout button');ok(await t.count('[data-f="cell:0:'+high+':8"]'),'the note list brings its note on screen');
  const name=()=>p.$eval('#music-room .key',k=>k.textContent), was=await name();
  await p.mouse.move(...await t.at('cell:0:'+high+':0'));for(let i=0;i<4;i++){await p.mouse.wheel({deltaY:-200});await sleep(40);}ok(was!==await name(),'the wheel still scrolls pitch');
  await t.tab('Markers & signals');await t.set('Step',1);await t.click('Add marker');await t.set('Step',9);await t.click('Add marker');
  await p.click('#music-room .studio input',{count:3});await p.keyboard.type('1');for(const x of await p.$$('#music-room .studio button'))if(await x.evaluate(e=>e.textContent==='Remove')){await x.click();break;}
  await sleep(60);same((await t.song()).markers.map(m=>m.step),[8],'a typed step acts on that step');
  await t.tab('Note list');await p.evaluate(()=>{const c=document.querySelectorAll('#music-room .roll > button[aria-pressed=false]')[3];c.focus();});await p.keyboard.press('Enter');await sleep(60);
  same(await t.count('.readout button'),notes(await t.song()).length,'keyboard stamps reach the note list');
  await t.set('Filter Hz',500);await p.focus('#music-room [aria-label="Filter Hz slider"]');for(let i=0;i<3;i++){await p.keyboard.press('ArrowRight');await sleep(30);}ok((await t.song()).tracks[0].filter>520,'filter moves by arrow keys');
  // a quick stroke leaves no gaps
  await t.tab('Automation');const c=await p.$eval('#music-room .curve',e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
  await p.mouse.move(c[0]+4,c[1]+30);await p.mouse.down();await p.mouse.move(c[0]+c[2]*.5,c[1]+30);await p.mouse.move(c[0]+c[2]-4,c[1]+30);await p.mouse.up();await sleep(40);
  ok((await t.song()).tracks[0].gainMap.length===32,'a quick stroke fills every step');
  // tab trap, name typed before Esc
  await p.focus('#music-room input[type=radio]:checked');await p.keyboard.press('Tab');ok(await focused(),'Tab wraps');
  await p.click('#music-room .name',{count:3});await p.keyboard.type('Keepme');await p.keyboard.press('Escape');await t.click('Keep editing');ok(await focused(),'focus returns from the question');
  same(await p.$eval('#music-room .name',e=>e.value),'Keepme','typed name kept');
  await p.close();
  const small=await room({width:390,height:844});
  ok(await small.p.$eval('#music-room .scroll',e=>e.clientWidth>=340&&e.clientHeight>=300),'usable in a very narrow window');await small.shot('390');await small.p.close();
  console.log('  review findings');
}
async function steady(width,height){
  const t=await room({width,height,zones:true}), {p}=t, first=await t.layout();
  const still=async name=>same(await t.layout(),first,name+' must not move the layout at '+width+'x'+height);
  await p.mouse.move(...await t.at('cell:0:0:4'));await p.mouse.down();await still('pressing a note');await p.mouse.up();await sleep(40);await still('releasing it');
  await p.keyboard.down('Shift');await t.tap('cell:0:0:4');await p.keyboard.up('Shift');await still('selecting');
  await t.click('Link');await still('linking');await p.click('#music-room .play');await sleep(300);await still('playing');await p.click('#music-room .play');
  await t.click('Tin drums','.lanes');
  const frame=(await t.layout()).split('\n').slice(0,10).join(), want=first.split('\n').slice(0,10).join();same(frame,want,'drums');
  await t.click('Marimba','.lanes');await t.shot('simple-'+width);
  const spill=[];
  for(const tab of ['Markers & signals','Automation','Synth','Layer test','Zone map','Edit notes','Note list','Song shelf','Share']){
    await t.tab(tab);
    const r=await p.evaluate(()=>{const s=document.querySelector('#music-room .sheet').getBoundingClientRect(),d=document.querySelector('#music-room .desk').getBoundingClientRect(),dock=document.querySelector('#music-room .studio').getBoundingClientRect();
      return {bad:[...document.querySelectorAll('#music-room button')].filter(b=>b.style.visibility!=='hidden'&&!b.closest('.roll')&&(b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2)).map(b=>b.textContent),in:s.bottom<=innerHeight&&s.right<=innerWidth&&dock.bottom<=d.bottom+1,x:document.querySelector('#music-room header').scrollWidth>document.querySelector('#music-room header').clientWidth+1,
      grid:document.querySelector('#music-room .scroll').clientHeight};});
    if(r.bad.length||!r.in||r.x||r.grid<110)spill.push([tab,r]);
    if(shots)await t.shot(width+'-'+tab.split(' ')[0]);
  }
  same(spill,[],'nothing spills at '+width+'x'+height);
  await p.close();console.log('  steady at '+width+'x'+height);
}
try{
  const only=opt('only','');
  const jobs={writing,mixing,panels,saving,guards,noAudio,steady:async()=>{for(const [w,h] of [[800,600],[1024,700],[1280,720],[1440,900],[1920,1080]])await steady(w,h);}};
  // Separate tabs share one sound clock, so run the groups in turn.
  for(const [k,f] of Object.entries(jobs))if(!only||only.split(',').includes(k))await f();
  same(errors,[],'no page errors');
  console.log('PASS Music Room pane • '+checks+' checks');
}catch(e){console.log('FAIL after '+checks+' checks: '+e.message);if(errors.length)console.log(errors.join('\n'));process.exitCode=1;}
finally{await browser.close();}
