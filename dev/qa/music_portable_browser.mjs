import {puppeteer,serve} from './lib.mjs';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox']});
const {srv,url}=serve(process.cwd());
try{
const p=await b.newPage();await p.setViewport({width:800,height:600});
p.on('pageerror',e=>console.error(e.message));
await p.goto(url+'src/audio/score.js');
// Served without a bundler, so name three.js for the modules that reach it.
await p.evaluate(()=>{const m=document.createElement('script');m.type='importmap';m.textContent='{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/","three/examples/":"/node_modules/three/examples/"}}';document.head.append(m);});
const report=await p.evaluate(async()=>{
  const {freshScore,scoreMidi}=await import('/src/audio/score.js'),{renderWave}=await import('/src/audio/musicEngine.js');
  const s=freshScore();s.order=[0,1];s.bpm=120;
  s.tracks[0].notes.push({pattern:0,pitch:2,length:1,step:0});s.tracks[0].room=.5;s.tracks[0].echo=.7;
  s.tracks[3].notes.push({pattern:0,pitch:1,length:1,step:6});
  const data=await renderWave(s,{clip:0,tail:false});
  const samples=new Int16Array(data.buffer,44);
  const dense=freshScore();dense.order=Array(3).fill(0);dense.bpm=200;
  dense.tracks[0].voice='chip';
  for(let step=0;step<32;step++)for(let pitch=0;pitch<20;pitch++)dense.tracks[0].notes.push({step,pitch,length:1,pattern:0});
  const heavy=await renderWave(dense,{tail:false});
  const {openMusicRoom}=await import('/src/editor/MusicRoom.js');
  const level={settings:{musicTrack:'song:one'},parts:[{id:'a',type:'trigger_zone',pos:[0,0,0],scale:[1,1,1],props:{name:'Piano',musicSpatial:true,musicCue:'song:one'}},{id:'b',type:'trigger_zone',pos:[0,0,0],scale:[2,2,2],props:{name:'Porch',musicCue:'town'}}],name:'Example',ext:{songs:{one:s}}};
  window.__musicTest={level};
  openMusicRoom({store:{getLevel:()=>level},history:{push:cmd=>cmd.do({setExt:o=>level.ext=o,setSettings:o=>Object.assign(level.settings,o)})}},'one');
  window.__musicTest.midi=scoreMidi(s);
  return {frames:samples.length/2,signal:samples.some(x=>Math.abs(x)>200),dense:heavy.length};
});
assert.equal(report.frames,176400);assert(report.signal);assert.equal(report.dense,Math.round(44100*96*15/200)*4+44);
console.log(report);
const ui=await p.evaluate(async()=>{
  const click=text=>[...document.querySelectorAll('#music-room button')].find(b=>b.textContent===text).click();
  click('Zone map');
  const map=document.querySelector('.music-map canvas');
  click('Listen here');
  const read=()=>document.querySelector('.music-map output').textContent;
  if(!read().includes('Piano 70%')||!read().includes('Porch'))throw Error(read());
  for(let i=0;i<5;i++)map.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
  if(read().includes('Piano')||!read().includes('Porch'))throw Error(read());
  for(let i=0;i<5;i++)map.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
  if(!read().includes('Level'))throw Error(read());
  click('Share');
  const input=document.querySelector('#music-room input[accept*=".mid"]');
  const dt=new DataTransfer();dt.items.add(new File([window.__musicTest.midi],'Cliffs.mid'));input.files=dt.files;
  input.dispatchEvent(new Event('change'));
  for(let i=0;i<100&&!document.querySelector('.pending');i++)await new Promise(r=>setTimeout(r,25));
  click('Import as copy');
  const sig=document.querySelector('[aria-label="Time signature"]');
  sig.value='3';sig.dispatchEvent(new Event('change'));
  const overflow=[];
  for(const tab of ['Markers & signals','Automation','Synth','Layer test','Zone map','Edit notes','Note list','Song shelf','Share']){
    click(tab);
    for(const b of document.querySelectorAll('#music-room button')){
      if(b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2)overflow.push([tab,b.textContent]);
    }
  }
  const rect=document.querySelector('.sheet').getBoundingClientRect();

  click('Use in level');
  return {overflow,sig:window.__musicTest.level.settings.timeSig,track:window.__musicTest.level.settings.musicTrack,bottom:rect.bottom};
});
console.log(ui);assert.equal(ui.track,'song:tune1');assert(ui.bottom<=600);assert.equal(ui.sig,3);assert.deepEqual(ui.overflow,[]);
await p.mouse.click(50,40);
const state=await p.evaluate(async()=>{
 const {S}=await import('/src/audio/core.js');
 const {attachWorld}=await import('/src/audio/director.js');
 const {zoneFromPart}=await import('/src/audio/zoneMix.js');
 const {level}=window.__musicTest;
 const world={level,player:{pos:{x:.75,y:.1,z:0}},clock:{phase:'day'},time:0};
 const sys=attachWorld(world),zone=zoneFromPart(level.parts[0]);
 zone.zoneContains=()=>true;
 world.music.addZone(zone);
 world.music.play();await S.ctx.resume();
 let pos=0;
 const pan=S.ctx.createStereoPanner.bind(S.ctx);
 S.ctx.createStereoPanner=function(){pos++;return pan()};
 sys.frameUpdate(.02);
 const count=world.music.source().speakers.length;
 sys.dispose();world.music.stop(0);
 return {count,pos};
});
console.log(state);assert.equal(state.count,1);assert(state.pos>0);
}finally{srv.close();await b.close()}
