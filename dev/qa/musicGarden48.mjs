// The Clockwork Garden is a playable, portable music lesson. The first five
// key strikes earn a shortcut through the door. Blue and red drums cross
// the channel. A high bell warns of the thorns. The score adds colour and
// timing cues, with all movement and collision still on simulation time.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {engine} from './lib.mjs';
import {levelEnvelope,exportFile,readShare} from '../../src/core/share/index.js';
import {gardenScore} from '../../src/editor/music/GardenScore.js';
import {layer,flower,readArtwork} from '../../src/parts/polygonDecor.js';
import {publishScore,lane} from '../../src/audio/score.js';
export const musicFolder='docs/qa/release/build48/music/';
export const gardenFile=musicFolder+'clockwork-garden.level.toybox';
export const songFile=musicFolder+'clockwork-garden.toybox-song.json';
export function gardenLesson(){
  const song=gardenScore();
  const bell={...lane('bell'),title:'Thorn warning',pan:-.08,volume:.52};
  for(const pattern of [0,1,2])for(const step of [14,30])
    bell.notes.push({pattern,step,pitch:16,length:1.4,velocity:.68});
  song.tracks.push(bell);
  return publishScore(song);
}

function drawing(name,id,layers){
  const raw=readArtwork({name,id,layers});
  assert.equal(raw.issue,'');return raw.art;
}
const panel=(pts,color,z,depth=.12,finish='matte')=>({...layer(pts,color,z,depth),finish});
const board=(x,y,width,height,...color)=>panel([[x,y],[x+width,y],[x+width,y+height],[x,y+height]],...color);
const brass='#ffb14d',shade='#53447d',jade='#198785',bulb='#fff2b2';
function arch(){
  const cap=(w,h,thin)=>[
    [-w,3.6],[-.77*w,h-.71],[-.3*w,h-.12],[0,h],[.3*w,h-.12],[.77*w,h-.71],[w,3.6],
    [w-thin,3.56],[.77*w-thin*.6,h-.71-thin],[.3*w,h-.12-thin],[0,h-thin],
    [-.3*w,h-.12-thin],[-.77*w+thin*.6,h-.71-thin],[-w+thin,3.56]
  ];
  const leaves=sign=>[[2.95,3.4],[2.2,3.63],[1.99,4.23],[2.59,4.09]].map(([x,y])=>[sign*x,y]);
  return drawing('Conservatory ribs','garden-frame',[
    panel(cap(3.6,5.76,.47),jade,0,.48),
    panel(cap(3.62,5.86,.13),brass,.26,.12,'enamel'),
    panel(cap(3.45,5.42,.08),'#abffde',.28,.08,'glow'),
    ...[-1,1].flatMap(sign=>[
      board(sign*3.34-.21,0,.42,3.8,jade,0,.58),
      board(sign*3.34-.055,.2,.11,3.4,'#93e6c9',.31,.09),
      board(sign*3.34-.36,0,.72,.68,shade,.02,.86),
      board(sign*3.34-.38,.54,.76,.18,brass,.03,.9),
      board(sign*3.34-.35,3.36,.7,.22,brass,.03,.74),
      panel(leaves(sign),'#57b961',.045,.22),
      panel(flower(sign*2.87,3.77,.38,6,.65),'#ff7265',.28,.11,'enamel'),
      panel(flower(sign*2.87,3.77,.16,10,1),bulb,.39,.08,'glow')
    ]),
    panel(flower(0,5.42,.67,12,.82),brass,.4,.24,'alloy'),
    panel(flower(0,5.42,.41,12,1),shade,.59,.16),
    board(-.04,5.38,.08,.36,bulb,.72,.09,'glow'),
    board(-.03,5.38,.28,.08,bulb,.72,.09,'glow')
  ]);
}
function window(){
  const panes=[[-2.52,.8],[-2.52,3.36],[0,4.6],[2.52,3.36],[2.52,.8]];
  return drawing('Aquamarine windows','garden-pane',[
    panel(panes,'#429aba',0,.1,'enamel'),
    board(-2.49,.35,4.98,.64,shade,.04,.25),
    board(-2.54,.9,5.08,.15,brass,.09,.25),
    board(-2.5,2.68,5,.12,jade,.09,.15),
    panel([[-2.48,3.24],[0,4.5],[2.48,3.24],[2.48,3.48],[0,4.73],[-2.48,3.48]],jade,.07,.23),
    ...[-2.43,-1.24,0,1.24,2.43].flatMap(x=>[
      board(x-.06,.97,.12,3.62-Math.abs(x)*.46,jade,.12,.2),
      board(x-.018,1,.036,3.54-Math.abs(x)*.46,'#b3efd8',.25,.07)
    ]),
    ...[-2.31,-1.12,.12,1.35].map(x=>panel([[x,1.2],[x,1.72],[x+.84,2.58],[x+1,2.58],[x+1,2.2]],'#9ee1ed',.073,.04,'enamel')),
    panel(flower(0,2.7,.53,5,.48),bulb,.32,.09,'glow')
  ]);
}
function tulip(){
  return drawing('Bellflower','garden-bell',[
    board(-.08,0,.16,2.75,jade,0,.16),
    panel([[0,.7],[-.62,.89],[-.92,1.62],[-.4,1.47],[0,1]],'#59b459',.04,.11),
    panel([[0,.4],[.57,.67],[.89,1.18],[.31,.99],[0,.74]],'#bddb3f',.16,.09),
    panel(flower(0,2.34,.75,8,.61),'#ff8670',.12,.32,'enamel'),
    panel(flower(0,2.34,.39,10,1),'#ffb951',.34,.16),
    panel(flower(.1,2.47,.12,7,1),bulb,.45,.08,'glow')
  ]);
}

export function gardenLevel(){
  const parts=[];
  const add=(type,pos,props={},scale=[1,1,1],rot=0,id='c'+(parts.length+1))=>{
    parts.push({type,id,pos,props,scale,rot,yaw:0});return id;
  };
  const decor=(art,pos,rot=2,props={})=>add('polygon_decor',pos,{$art:art,...props},[1,1,1],rot);
  add('start',[0,1,0]);
  add('grass_block',[0,-1,8],{},[8,1,12]);
  add('grass_block',[0,-1,36],{},[8,1,12]);
  add('grass_block',[0,-.6,53],{},[6,2,5]);
  add('fun_floor_piano',[0,.01,7],{voice:'marimba'},[1,1,1],3,'keys');
  add('fun_arcade_beat_tapper',[-4.25,0,5.6],{beatSong:'@level',board:'Glasshouse',
    medals:true,target:1600,practicePercent:75,channel:'H'},[1,1,1],2,'cabinet');
  add('fun_melody_lock',[0,0,15],{playHint:false,melody:'C D E G A',rhythm:'.22',tolerance:.14,radius:16,channel:'G'},[1,1,1],2,'gate');
  const rib=arch(),pane=window(),flower=tulip();
  for(const z of [14.2,19.4,24.6,29.8,35,40.2])decor(rib,[0,0,z]);
  for(const sign of [-1,1]){
    const palette=sign>0?{$look:{colors:{ff8670:'#ff6bb4',ffb951:'#e0596c'}}}:{};
    for(const z of [16.8,27.2,32.4,37.6])decor(pane,[sign*3.35,0,z],sign>0?3:1);
    for(const z of [3,10,17,31,39,47,54]){
      const y=z>=48?1.4:0;
      const x=z===31||z===39||z===17?2.28:3.3;
      decor(flower,[sign*x,y,z],2,palette);
      add('flowers',[sign*(x-.69),y,z-.62],{color:sign>0?'#ffc24b':'#ff86a3'});
      add('bush',[sign*(x+.6),y,z+.54]);
    }
    for(const z of [0,7,12,17,26,33,39,45,55]){
      const y=z>=48?1.4:0;
      add('tree',[sign*(z>=48?4.68:6.2),y,z]);
    }
  }
  add('trigger_zone',[0,-.2,24],{name:'Gate drums',musicLayer:1,musicFeather:2,musicSync:'now',
    musicFade:.1,musicExit:.18},[3,2.8,10],0,'drums');
  add('trigger_zone',[0,-.2,27],{name:'The Glasshouse',musicStem:'Glasshouse',musicSync:'bar',
    musicFadeUnit:'beats',musicFade:1,musicExitSync:'beat',musicExit:1,musicMargin:.35},
    [2,2.8,6.5],0,'glass');
  add('ch_beat_red',[-1.6,-.6,22],{width:3.2,depth:4},[1,1,1],0,'red');
  add('ch_beat_blue',[1.6,-.6,22],{width:3.2,depth:4},[1,1,1],0,'blue');
  add('carni_beat_blocks',[0,-.74,22],{pattern:'AB----BA',spacing:2,every:2},[1,1,1],0,'drumsBridge');
  add('ch_beat_spikes',[0,-.2,34],{pattern:'x...',width:3.4,depth:2},[1,1,1],0,'thorn');
  for(const [z,y] of [[1,.45],[5,.9],[9,.9],[13,.45],[17,.45],[19,1.3],[21,2.75],[23,2.2],
    [26,.5],[29,.5],[31,.55],[33,2.4],[35,2.66],[37,1.25],[40,.5],[43,.5],[46,1.2],[48,2.65],[50,2.2],[52,1.85]])
    add('coin',[0,y,z]);
  add('goal_star',[0,2.15,54]);
  return {name:'Clockwork Garden',settings:{music:true,musicTrack:'song:garden',sky:'day',bpm:112,timeSig:4},
    meta:{author:'Toybox Music Room'},parts,ext:{songs:{garden:gardenLesson()}}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {registry}=await engine(),level=gardenLevel();
  const doc=levelEnvelope(level,{note:'Run across the keys. Jump over the drums, the spikes and the last step.'});
  const file=await exportFile(doc,{compact:false});
  const check=await readShare(file.text,{registry});
  assert.deepEqual(check.warnings,[]);
  assert.equal(check.level.parts.length,level.parts.length);
  assert.deepEqual(check.level.ext.songs.garden,level.ext.songs.garden);
  if(process.argv.includes('--write')){
    mkdirSync(musicFolder,{recursive:true});
    writeFileSync(gardenFile,file.text);
    writeFileSync(songFile,JSON.stringify(level.ext.songs.garden));
  }
  const song=level.ext.songs.garden;
  console.log('PASS',level.name,level.parts.length,'parts',song.tracks.reduce((sum,l)=>sum+l.notes.length,0),'notes',Buffer.byteLength(file.text),'bytes');
}
