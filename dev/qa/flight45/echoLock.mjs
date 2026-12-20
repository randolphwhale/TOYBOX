// A two-person lock solved by a single player. --write refreshes the
// share. Every run imports the file, then uses movement and Action only.
import {part,run,tick,suite,round,assert} from './common.mjs';
import {exportLevel,exportFile,readShare} from '../../../src/core/share/index.js';
import {readFile,writeFile} from 'node:fs/promises';
const parts=[];
const add=(...args)=>parts.push(part(...args));
const block=(name,p,size,color,pattern='stone')=>add(name,'block',p,{color,pattern},size);
add('p','start',[0,.18,-8]);
add('clock','suit_ticktock',[0,.2,-8]);
block('court',[0,-1.1,1],[4,1.1,13],'#c5af95','checker');
for(const [z,channel,color,text] of [
 [-8,'A','#53cecb','Wait 2 s.|Run ahead.'],
 [-1,'B','#efb454','Hold {action}|to echo.']
]){
 add('step'+channel,'logic_pressure_plate',[0,.01,z],{who:'anything',out:channel});
 add('hint'+channel,'signpost',[-2.55,0,z+.95],{text,read:'off'},[1.25,1.25,1.25],145);
 add('post'+channel,'banner',[3.08,0,z],{color},[1.1,1.1,1.1],200);
 for(const side of [-1,1]){
  block('border'+channel+side,[1.33*side,0,z],[.14,.065,1.13],color,'metal');
  add('lamp'+channel+side,'logic_bulb',[1.65*side,0,z+.75],{channel,color});
 }
}
for(const side of [-1,1]){
 const suffix=side>0?'E':'W';
 block('wing'+suffix,[5.1*side,0,5.5],[3.15,7,1],'#445674');
 block('crown'+suffix,[5.1*side,7,5.5],[3.22,.36,1.1],'#edba60','metal');
 block('base'+suffix,[2.95*side,0,3.88],[.9,.74,.62],'#607298');
 add('torch'+suffix,'lamp_post',[3.6*side,0,1.7]);
 add('lamp'+suffix,'logic_bulb',[2.74*side,3.08,4.08],{channel:side>0?'B':'A',color:side>0?'#efb454':'#53cecb'},[1.4,1.4,1.4]);
 block('shelf'+suffix,[2.74*side,2.83,4.14],[.69,.25,.55],'#edba60','metal');
 for(const z of [-10.4,-4.5,9.2,12.5])add('pillar'+suffix+z,'lamp_post',[3.48*side,0,z]);
}
add('both','logic_and',[-2.95,.74,3.88],{inA:'A',inB:'B',out:'Both'},[1,1,1],180);
add('memory','logic_latch',[2.95,.74,3.88],{set:'Both',reset:'Reset',out:'Open'},[1,1,1],180);
add('chime','logic_buzzer',[0,5.65,4.85],{channel:'Open',sound:'ding'},[1,1,1],180);
add('lock','door',[0,0,5.5],{channel:'Open'},[1.3,2,1.35]);
for(const z of [-6,-4.5,-3,1,2.5,4,7,8.5,10])add('coin'+z,'coin',[0,.05,z]);
add('key','goal_star',[0,.1,11.8],{collectSignal:'Open'});
const level={version:1,name:'The Echo Lock',parts,settings:{
 sky:'sunset',killY:-9,objectives:[{type:'reach_goal',label:'Light both lamps together and reach the star'}],objectiveMode:'all'}};
const note='Stand still for two seconds on the first plate. Run to the second one and hold Action for half a second. Your echo must press the first plate while you stand on the second. Both lamps latch the gate open.';
const {env}=await exportLevel(level,{note});
const file=await exportFile(env,{compact:false});
const path=new URL('../../../docs/qa/release/build45/flight/'+file.name,import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,file.text+'\n');
const saved=await readShare(await readFile(path));
const portable=await readShare((await exportLevel(saved.level)).code);
assert.equal(saved.hash,(await readShare(file.text)).hash);
assert.equal(saved.hash,portable.hash);assert.deepEqual(saved.warnings,[]);assert.deepEqual(portable.warnings,[]);
console.log(JSON.stringify({name:file.name,hash:saved.hash,count:saved.level.parts.length}));
const cases=[];
for(const hz of [20,30,60,120])for(const input of ['hold','bypass']){
 cases.push([input+' '+hz+'Hz',()=>run([],(w,p)=>{
  const step=()=>tick(w,1,hz),signal=k=>!!w.signals.get(k);
  tick(w,hz*2,hz);
  const lit=(id,color)=>w.byId.get(id).refs.lamp.material.color.getHex()===color;
  const lightsA=()=>lit('lampW',0x53cecb)&&lit('lampA1',0x53cecb)&&lit('lampA-1',0x53cecb);
  const lightsB=()=>lit('lampE',0xefb454)&&lit('lampB1',0xefb454)&&lit('lampB-1',0xefb454);
  const start=signal('A')&&!signal('B')&&p.suit?.id==='ticktock'&&lightsA()&&!lightsB();
  w.input.simulateKey('KeyW',true);
  for(let i=0;i<hz*2&&p.pos.z<-1.85;i++)step();
  w.input.simulateKey('KeyW',false);tick(w,Math.ceil(hz*.24),hz);
  const second=!signal('A')&&signal('B')&&!lightsA()&&lightsB(),at=round(p.pos.z);
  if(input==='hold')w.input.simulateKey('KeyE',true);
  tick(w,Math.ceil(hz*.65),hz);w.input.simulateKey('KeyE',false);
  const both=signal('A')&&signal('B')&&signal('Both')&&lightsA()&&lightsB(),echo=p.suitPropsOf('tt_echo').length;
  tick(w,Math.ceil(hz*.62),hz);
  w.input.simulateKey('KeyW',true);
  for(let i=0;i<hz*4&&!w.game.finished;i++)step();
  w.input.simulateKey('KeyW',false);
  const goal=w.game.finished,coins=w.game.coins,open=signal('Open'),z=round(p.pos.z);
  const expected=input==='hold'?both&&echo===1&&open&&goal&&coins===9:!both&&!echo&&!open&&!goal&&z>4&&z<5.5;
  return {start,second,at,both,echo,open,goal,coins,z,seconds:round(w.ctx.time),ok:!!(start&&second&&expected&&!p.dead)};
 },hz===60?saved.level:portable.level)]);
}
// A separate fixture starts behind the still-closed door.
cases.push(['goal stays locked on the far side',()=>run([],(w,p)=>{
 tick(w,90);
 const locked=!w.game.finished&&!w.signals.get('Open')&&p.pos.z>11;
 w.signals.set('Both',true);tick(w,12);
 const activated=w.game.finished;
 return {locked,activated,ok:locked&&activated};
},{...saved.level,parts:saved.level.parts.map(a=>a.id==='p'?{...a,pos:[0,.2,11.8]}:a)})]);
await suite(cases);
