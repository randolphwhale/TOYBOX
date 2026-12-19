// The academy treats the city as its practice field. Gold marks wind, cyan marks solid landings.
import { LevelBuilder } from '../../_shared/build.js';
import { modeCard } from '../../_shared/kitblocks.js';
const blue='#366598', gold='#ffbb59', mint='#77eade', pink='#f095c9';
const stage=(name,sky='night')=>new LevelBuilder(name,{sky,killY:-14});
const roof=(b,x,z,y,w,d,c=blue,h=1,o={})=>b.block('block',x,z,y,w/2,d/2,h,{props:{color:c,pattern:c===blue?'metal':'checker'},...o});
const at=(b,t,x,y,z,props={},yaw=0)=>b.add(t,[x,y,z],{props,yaw});
const hint=(b,x,y,z,text)=>b.sign('Dot • '+text,[x,y,z],{yaw:180});
function notes(b,x,y,z,a,c){
  b.note(a,[x,y+2,z],{title:'How the route works'});
  b.note(c,[0,3,0],{title:'Tuning the challenge'});
}
function buttons(b,k,coords){
  coords.forEach(([x,y,z],j)=>b.add('meadow_medal',[x,y,z],{pid:'w7-c'+k+'-'+['wind','wire','wing'][j],props:{$kind:'w7buttons'}}));
}
function skyline(b,z0,z1,width){
  for(let i=z0;i<z1;i+=14)for(const s of [-1,1]){
    const y=-2+((i+80)*3+(s+1)*4)%11;
    const x=(width+(i%4))*s;
    roof(b,x,i,y,7,9,blue,16);
    roof(b,x,i,y+.45,7.5,9.5,s<0?pink:mint,.45);
    at(b,i%4?'volt_antenna_mast':'cloud_sky_beacon',x,y+.45,i);
  }
}
function hub(){
  const b=stage('Cadet Rooftops','sunset');
  roof(b,0,0,1,42,44);
  b.start([0,1,-12]);b.door('attic',[0,1,-19],{label:'Attic Landing',entrance:'from-w7-hub'});
  for(const [k,x,z,yaw] of [['c1',0,15,180],['c2',-10,14,145],['c3',-16,6,90],['c4',-16,-7,90],['c5',10,14,-145],['boss',16,6,-90],['secret',16,-7,-90]]){
    b.door('w7-'+k,[x,1,z],{yaw,color:k==='boss'?0xff5577:k==='secret'?0xffcc44:0x43e1cf});
    b.entrance('from-w7-'+k,[x*.72,1,z*.72],{yaw});
    at(b,'cloud_windsock',x*1.18,1,z*1.18);
  }
  at(b,'cloud_academy_gate',0,1,10);
  at(b,'volt_neon_gate',0,1,-7,{text:'CADETS'});
  for(const [type,who,x,z,say] of [
    ['cloud_npc_isobar','Isobar',-5,-9,'My students wired a whole skyline together. I asked for a kite.'],
    ['npc_volt_nyx','Nyx',-4,5,'Three sparks above the cable light the landing lamp. Collect them all.'],
    ['npc_volt_dash','Dash',6,-3,'Wind earns a medal too. Take the golden lane behind the academy.'],
    ['cloud_npc_bosun_jo','Jo',-9,0,'The Quartermaster guards the deck. His hat is softer than his sword.'],
    ['cloud_npc_wrenna','Wrenna',5,8,'The rail starts at the pink end. Jump onto the wire, then let go.'],
    ['npc_volt_lark','Lark',8,-11,'When the bars flash, count one beat before you jump.']]){
    b.dialogue(who,{nodes:[{id:'hello',who,say}]});b.npc(type,[x,1,z],who,{yaw:180,props:{wander:0}});
  }
  at(b,'volt_grind_cable',-10,1,-10,{offset:[0,0,20],neon:'magenta'});
  b.row('coin',[-10,2.1,-6],[-10,2.1,6],3,{group:'sparks'});
  b.star('w7-hub-cable','Landing lamp',[-10,1,10],{hidden:true,group:'lamp'});
  b.rule({on:'collectedAll',group:'sparks'},{do:'appear',group:'lamp'},{name:'Light the lamp'});
  at(b,'cloud_wind_lane',-14,1,19,{length:28,rise:4,color:'gold'},90);
  roof(b,16,19,5,5,5,gold); b.star('w7-hub-wind','Flight school',[16,5,19]);
  skyline(b,-20,24,31);
  notes(b,-10,1,2,'One group links the three rail sparks. The destination lamp appears on a fixed roof.','Move the landing and the lane end together to change the final exam.');
  return b.level();
}

function islands(){
  const b=stage('Archipelago Above','day');
  roof(b,0,0,1,20,14,mint);b.start([0,1,-4]);
  hint(b,3,1,1,'Catch the gold wind, climb the rooftops or take the white clouds. All three meet at the beacon.');
  at(b,'cloud_wind_lane',-6,1,5,{length:24,rise:3,speed:10,color:'gold'});
  roof(b,-6,32,4,10,10,gold);
  at(b,'cloud_sky_windmill',-9,4,34);
  at(b,'cloud_wind_lane',-5,4,35,{length:24,rise:2,speed:13,color:'gold'});
  for(let j=0;j<8;j++){
    const x=j%2?2:0,y=2+j*.5,z=10+6*j;
    roof(b,x,z,y,5,4,j%2?blue:mint);
    at(b,'coin',x,y+.6,z);
    if(j===3)b.checkpoint([x,y,z]);
    if(j===5)at(b,'cloud_cw_hail_skippers',x-2,y,z);
  }
  for(let j=0;j<9;j++)at(b,'cloud_fading_cloud',7,1+j*.5,10+j*5.5,{delay:1.4});
  roof(b,14,32,5,9,10,pink);
  at(b,'cloud_updraft',13,5,32,{height:10});
  roof(b,19,32,13,6,8,mint);at(b,'cloud_telescope',20,13,35);
  b.star('w7-c1-crown','Above the weather',[19,13,32]);
  roof(b,-1,61,6,22,14,gold);at(b,'cloud_sky_beacon',6,6,65);
  b.star('w7-c1-rotor','Windmill landing',[-3,4,31]);
  b.goal([0,6,63]);
  buttons(b,1,[[-8,1,4],[14,5,29],[8,6,60]]);
  notes(b,-6,4,32,'A broad transfer island catches either wind current. Turn Fling off for a gentler stop.','The fading ledges leave time to change course once. Make their delay shorter for a sprint.');
  return b.level();
}
function rail(){
  const b=stage('Line of the Night');
  roof(b,0,0,1,16,16);b.start([0,1,-4]);
  hint(b,3,1,0,'Jump onto a cable. Spring to the next one before the end or dodge the lasers below.');
  at(b,'volt_suit_circuit',-3,1,2);
  for(let k=0;k<4;k++){
    const z=8+k*18,x=k%2?1.4:-1.4;
    roof(b,0,z+9,-1,10,18);
    at(b,'volt_grind_cable',x,1,z-1,{offset:[0,0,19],neon:k%2?'cyan':'magenta',speed:11+k});
    b.row('coin',[x,2,z+3],[x,2,z+15],5,{group:'high-line'});
    at(b,'volt_beat_lasers',0,-1,z+4,{beams:3,spacing:2,width:5});
    if(k===2)b.checkpoint([3.9,-1,z+2]);
    at(b,'volt_patrol_drone',-4,-1,z+14,{hover:1.5,patrol:3});
  }
  roof(b,0,86,1,16,12,mint); roof(b,0,79.5,0,9,1,gold);
  at(b,'volt_neon_gate',0,1,87,{text:'LAST TRAIN'});
  b.star('w7-c2-high','High voltage',[-5,1,88],{hidden:true,group:'high-prize'});
  b.rule({on:'collectedN',group:'high-line',n:14},{do:'appear',group:'high-prize'},{name:'Fourteen high sparks'});
  roof(b,10,34,-1,10,8,pink);at(b,'volt_noodle_stand',13,-1,36);
  b.star('w7-c2-stop','Midnight noodles',[10,-1,34]);
  b.goal([0,1,90]);buttons(b,2,[[5,1,5],[14,-1,31],[4,-1,66]]);
  skyline(b,0,94,23);
  notes(b,0,2,27,'The rails overlap by one metre, leaving a jump window before the outgoing cable ends.','Fourteen of twenty sparks earn the upper prize. The lower street gives a second chance after a missed transfer.');
  return b.level();
}
function power(){
  const b=stage('Jetstream Junction','sunset');b.start([0,1,-4]);
  roof(b,0,0,1,18,16);
  hint(b,3,1,1,'Wait by a blue terminal to switch on its matching wind. The pink maintenance ledges work without power.');
  for(let i=0;i<3;i++){
    const z=i*23,y=1+3*i,ch=['A','B','C'][i];
    const x=i%2?-3:3;
    if(i)roof(b,0,z,y,18,14);
    at(b,'volt_hack_terminal',x,y,z+4,{channel:ch,mode:'on'},180);
    at(b,'cloud_wind_lane',0,y,z+5,{length:15,rise:3,powerChannel:ch,color:'gold',speed:11});
    b.rule({on:'channelOn',channel:ch},{do:'vanish',group:'blackout'},{name:'Power '+ch+' ends blackout',once:true});
    for(let j=0;j<2;j++){
      roof(b,-7,z+10+j*5,y+1+j,3,3,pink);
      at(b,'coin',-7,y+1.5+j,z+10+j*5);
    }
    if(i===1)b.checkpoint([-5,y,z]);
    if(i===2)at(b,'cloud_cw_anvil_squall',4,y,z-2,{period:5});
  }
  roof(b,0,69,10,20,14,mint);
  b.star('w7-c3-dark','Blackout',[-7,10,68],{group:'blackout'});
  at(b,'volt_fan_vent',6,10,68,{height:9});
  roof(b,12,68,17,6,6,gold);
  b.star('w7-c3-relay','Relay mast',[12,17,68]);
  buttons(b,3,[[7,4,20],[-7,8,61],[6,10,73]]);
  b.goal([0,10,73]);
  notes(b,3,1,4,'Stand in front of each terminal to energize its lane. The same three channels retire the blackout prize.','The maintenance steps rise one metre apiece so the entire course can be cleared without power.');
  return b.level();
}
function rhythm(){
  const b=stage('Rooftop Rhythm');b.start([0,1,-3]);
  modeCard(b,{win:'score',target:30,time:60,countIn:false,title:'Beat Dash • 30'});
  roof(b,0,0,1,18,12);
  hint(b,3,1,1,'Dash scored 30. Match it in a minute! Gold coins count one each. The side lanes carry the extras.');
  for(let k=0;k<5;k++){
    const x=[0,3,0,-3,0][k],z=13+k*16;
    roof(b,x,z,1,12,14,k%2?mint:blue);
    b.row('coin',[x,1.5,z-6],[x,1.5,z+6],8,{group:'beats'});
    b.row('coin',[x+4,1.5,z-4],[x+4,1.5,z+4],5,{group:'beats'});
    if(k%2===0)at(b,'volt_cw_laser_jumprope',x,1,z,{span:5,beatsPerTurn:3});
    else at(b,'volt_speed_strip',x,1,z);
    if(k===2)b.checkpoint([x,1,z-5]);
  }
  b.rule({on:'collectedAny',group:'beats'},{do:'addScore',value:1},{once:false,name:'Coins score one'});
  b.star('w7-c4-tempo','Offbeat',[5,1,15]);
  b.star('w7-c4-perfect','Untouched',[-5,1,47],{group:'clean'});
  b.rule({on:'heroHurt'},{do:'vanish',group:'clean'},{name:'Break perfect run'});
  buttons(b,4,[[-5,1,8],[7,1,29],[4,1,41]]);
  b.goal([0,1,82]);skyline(b,0,84,18);
  notes(b,0,1,45,'The mode card counts points from a named coin group. The target ends play even before the last roof.','The clean prize disappears on a hit. Slowing the laser rotations gives a larger safe interval.');
  return b.level();
}
function prize(b,type,y,z,props){
  b.add(type,[0,y,z],{group:'keeper',yaw:180,props});
  b.add('goal_star',[0,y,z+9],{hidden:true,group:'key'});
  b.rule({on:'defeatedAll',group:'keeper'},{do:'appear',group:'key'},{name:'Claim the flight key'});
  for(const x of [-10,10])at(b,'heart',x,y,z);
}
function deck(){
  const b=stage('Galleon in the Wires','sunset');b.start([0,1,-3]);
  roof(b,0,0,1,18,14);hint(b,3,1,2,'Board the moored ship. Follow its cables up to Squall and land on his hat.');
  at(b,'cloud_galleon',0,-1.4,13,{mode:'hold'});
  for(const s of [-1,1])at(b,'volt_grind_cable',s*4,1,5,{offset:[s*2,3,18]});
  roof(b,0,24,4,18,8,gold);
  at(b,'cloud_updraft',6,4,25,{height:12});
  roof(b,12,25,14,6,6,mint);b.star('w7-c5-mast','Crow’s nest',[12,14,25]);
  for(let j=0;j<6;j++){
    const x=-6+j*1.2;
    roof(b,x,30+4*j,5+j,5,4,j%2?blue:mint);
    at(b,'coin',x,5.6+j,30+4*j);
  }
  roof(b,0,66,10,28,28,gold);
  b.checkpoint([0,10,54]);prize(b,'cloud_quartermaster_squall',10,66,{hp:6,arena:9,leapRange:0});
  for(const s of [-1,1])for(const z of [56,76])at(b,'cloud_cargo_stack',s*11,10,z);
  b.star('w7-c5-hold','Below the gangway',[0,4,22]);
  buttons(b,5,[[-6,1,3],[-8,4,27],[7,10,78]]);
  notes(b,0,1,13,'The moored galleon sits between two climbing cables. Hold mode keeps it in boarding range.','Squall stays on the flight deck when his leap range is zero. The star appears after his defeat.');
  return b.level();
}
function mainframe(){
  const b=stage('Overlord MAINFRAME');b.start([0,1,-16]);roof(b,0,0,1,40,40);
  hint(b,3,1,-13,'Ride the gold wind to three circuit breakers. Each shorts the nodes and hits the exposed core twice. Or climb the tower and fight up close.');
  b.checkpoint([0,1,-10]);at(b,'volt_suit_circuit',-3,1,-10);
  prize(b,'volt_overlord_mainframe',1,1,{});
  for(const s of [-1,1]){
    at(b,'cloud_updraft',s*8,1,1,{height:s===1?9:14});
    at(b,'cloud_bounce_cloud',s*5,1,-6,{power:17});
    at(b,'volt_satellite_dish',s*15,1,15);
  }
  // Each pulse energises a dormant field, catching the current node wave exactly once.
  // Leave enough time for the shield to fall, then strike twice before the next phase.
  b.add('trigger_zone',[0,1,1],{scale:[5,5,5],group:'pulse',props:{name:'pulse'},hidden:true});
  b.rule({on:'enemyEnters',zone:'pulse'},{do:'hurt',entity:'@self',value:8},{name:'Overload the shield generators',once:false});
  const relays=[[-16,5,-1,'A'],[-1,9,16,'B'],[16,13,1,'C']];
  for(const [x,y,z,ch] of relays){
    roof(b,x,z,y,7,7,mint);
    at(b,'switch',x,y,z,{mode:'once',channel:ch});
    at(b,'volt_antenna_mast',x+(x>0?2:-2),y,z+2);
    at(b,'heart',x-1,y,z-1);
    b.rule({on:'channelOn',channel:ch},[
      {do:'appear',group:'pulse',for:.4},
      {do:'hurt',group:'keeper',value:2,delay:.7},
      {do:'hurt',group:'keeper',value:2,delay:1.3}
    ],{name:'Short circuit '+ch,once:true});
  }
  for(const [x,y,z,yaw,length,powerChannel] of [[-16,1,-13,0,11,''],[-14,5,1,45,19,'A'],[1,9,14,135,19,'B']]){
    b.add('cloud_wind_lane',[x,y,z],{group:'grid',yaw,props:{length,rise:4,speed:10,color:'gold',fling:false,powerChannel}});
  }
  b.rule({on:'defeatedAll',group:'keeper'},{do:'vanish',group:'grid'},{name:'Power down the wind tunnels'});
  skyline(b,-16,20,29);
  notes(b,8,1,1,'Each breaker briefly wakes a field around the tower. Its arrival rule hits the active node wave, then two delayed jolts reach the core.','Three escalating node waves protect the core. Keep the healing items away from the starting position.');
  return b.level();
}
function storm(){
  const b=stage('Zero Margin');roof(b,0,0,1,14,12);b.start([0,1,-3]);
  at(b,'volt_suit_circuit',0,1,2);
  hint(b,3,1,0,'Run up the neon tower or scramble around the broken stairs. No checkpoints.');
  at(b,'volt_wallrun_tower',0,1,18,{width:6,floors:4});
  for(let i=0;i<14;i++){
    const a=i*Math.PI/6,x=Math.sin(a)*7,z=18-Math.cos(a)*7;
    roof(b,x,z,2+i*1.25,3,3,i%2?pink:mint);
    at(b,'coin',x,2.6+i*1.25,z);
  }
  roof(b,8,13,19.5,5,5,gold);
  b.star('w7-secret-edge','On the edge',[10,19.5,12]);
  for(let i=0;i<6;i++)at(b,'cloud_fading_cloud',8,19,18+i*5,{delay:.65});
  roof(b,8,48,19.5,8,8,mint);b.goal([8,19.5,48]);
  notes(b,0,1,18,'The suit extends wall runs. The staircase makes a full turn and a little more around the tower.','The last clouds fade in under a second. Increase their delay to allow standing starts.');
  return b.level();
}
export const world={n:7,id:'w7',name:'Wind and Wire',hub:'w7-hub',need:72,color:0x4aceda,map:{style:'island',nodes:{}},
 levels:{'w7-hub':hub(),'w7-c1':islands(),'w7-c2':rail(),'w7-c3':power(),'w7-c4':rhythm(),'w7-c5':deck(),'w7-boss':mainframe(),'w7-secret':storm()},
 missions:Object.fromEntries(['Catch the wind to the academy beacon.','Grind above the lasers. Fourteen sparks earn the high prize.','Hack the terminals or leave the skyline dark.','Match the courier’s rooftop record in a minute.','Board a grounded galleon and duel its quartermaster.','Break the tower’s shield to claim the seventh Lid Key.','Climb the storm tower in a single run.'].map((blurb,i)=>['w7-'+(['c1','c2','c3','c4','c5','boss','secret'][i]),{blurb}]))};
