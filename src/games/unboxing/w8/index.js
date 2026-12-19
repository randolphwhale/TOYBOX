import { LevelBuilder } from '../../_shared/build.js';
import { modeCard } from '../../_shared/kitblocks.js';
const blue='#404469', gold='#ff8751', mint='#90f6d5', pink='#faca63';
const stage=(name,sky='night')=>new LevelBuilder(name,{sky,killY:-14});
const roof=(b,x,z,y,w,d,c=blue,h=1,o={})=>b.block('block',x,z,y,w/2,d/2,h,{props:{color:c,pattern:c===blue?'metal':'checker'},...o});
const at=(b,t,x,y,z,props={},yaw=0)=>b.add(t,[x,y,z],{props,yaw});
const hint=(b,x,y,z,text)=>b.sign('Dot • '+text,[x,y,z],{yaw:180});
function notes(b,x,y,z,a,c){
  b.note(a,[x,y+2,z],{title:'How the route works'});
  b.note(c,[0,3,0],{title:'Tuning the challenge'});
}
function buttons(b,k,coords){
  coords.forEach(([x,y,z],j)=>b.add('meadow_medal',[x,y,z],{pid:'w8-c'+k+'-'+['orbit','nova','lunar'][j],props:{$kind:'w8buttons'}}));
}
function launchpad(b,x,y,z){
  at(b,'star_landing_pad',x,y,z);
  at(b,'travel_rocket_pod',x,y+.5,z);
}
function hub(){
  const b=stage('Launch Boulevard','sunset');
  roof(b,0,0,1,48,50);b.start([0,1,-16]);
  b.door('attic',[-6,1,-22],{label:'Attic Landing',entrance:'from-w8-hub'});
  launchpad(b,0,1,0);
  for(const [k,x,z,yaw] of [['c1',-10,-13,45],['c2',-11,-4,90],['c3',-11,6,90],['c4',-10,15,135],['c5',10,-13,-45],['boss',11,0,-90],['secret',10,15,-135]]){
    b.door('w8-'+k,[x,1,z],{yaw,color:k==='boss'?0xff5577:k==='secret'?0xffcc44:0x8efac4});
    b.entrance('from-w8-'+k,[x*.76,1,z*.76],{yaw});
    at(b,'stomp_lamp_post',x+1.8,1,z+1.8);
  }
  for(const [type,who,x,z,say] of [
    ['stomp_npc_mayor','Mayor',-4,-13,'A rocket in the middle of a roundabout! That’ll put us on the map.'],
    ['npc_star_wrenna','Wrenna',5,-11,'I parked my shuttle on the high deck. Catch the lift by the east curb.'],
    ['stomp_npc_dot','Dot',-5,0,'Find the size ray on the west sidewalk. Big feet make light work of hopscotch.'],
    ['stomp_npc_benny','Benny',4,6,'I dropped three medals downtown. If only I could fit down a storm drain.'],
    ['npc_star_lumen','Lumen',4,14,'The moons pull you in. Jump off near the top or you’ll slide back.'],
    ['npc_star_odo','Odo',-4,14,'Titan-Bot Five has a rocket punch. Keep your distance until Mungo gets tired.']]){
    b.dialogue(who,{nodes:[{id:'hello',who,say}]});b.npc(type,[x,1,z],who,{yaw:180,props:{wander:0}});
  }
  for(const s of [-1,1]){
    at(b,'stomp_corner_shop',s*16,1,-21);
    at(b,'stomp_toy_house',s*8,1,21);
    at(b,'stomp_toy_tree',s*21,1,21);
    at(b,'stomp_bus_stop',s*11,1,-21);
  }
  at(b,'stomp_size_ray_arch',-18,1,-13,{to:'big',width:5});
  for(let i=0;i<5;i++)roof(b,-19+2*(i%2),-8+6*i,2.5+i*1.5,4,4,i%2?mint:gold);
  b.star('w8-hub-hop','Giant hopscotch',[-19,8.5,16]);
  at(b,'star_gravity_lift',17,1,-9,{height:10});
  roof(b,17,5,9,8,8,mint);at(b,'star_orbital_pod',17,9,7);
  at(b,'star_lowgrav_bubble',17,7,-4,{radius:7});
  b.star('w8-hub-dock','Shuttle docking',[17,9,3]);
  notes(b,17,1,-9,'Two routes frame the square. Each one demonstrates a different way to reach a high platform.','The lift throws a pilot into low gravity. Increase the radius for a longer, slower approach.');
  return b.level();
}
function tiny(){
  const b=stage('Downtown, Tiny','day');b.start([0,1,-4]);
  roof(b,0,0,1,16,14);
  hint(b,3,1,0,'Shrink to run under the traffic barriers. Follow the gutter for a shortcut, or climb the shop windows.');
  at(b,'stomp_size_ray_arch',0,1,4,{width:5});
  roof(b,0,29,1,6,44);
  roof(b,-4.5,29,.4,3,44,mint);
  for(let i=0;i<5;i++){
    const z=10+8*i;
    roof(b,0,z,3.25,6,1,gold,1.5);
    roof(b,5,z,1.5+.6*i,4,7,i%2?pink:mint);
    at(b,'coin',5,2+.6*i,z);
    at(b,i%2?'stomp_toy_house':'stomp_corner_shop',11,1,z,{},-90);
    roof(b,11,z,1,8,8);
    if(i%2)at(b,'stomp_lost_marble',-5,.4,z+3);
    at(b,'stomp_lamp_post',-6,.4,z);
  }
  at(b,'stomp_matchbox_stair',0,1,47);
  b.star('w8-c1-window','Window shopping',[5,3.9,43]);
  b.star('w8-c1-drain','Gutter run',[-5,.4,45]);
  roof(b,0,58,1,18,14,pink);b.goal([0,1,61]);
  at(b,'stomp_giant_toy_car',-5,1,58);
  buttons(b,1,[[5,2.1,18],[-4,.4,27],[2,1,50]]);
  notes(b,0,1,10,'The beams leave a crawl space above the pavement. The green gutter is an open alternate route.','Each display rises a little more. Lift the first shelf to require a running jump.');
  return b.level();
}
function locks(){
  const b=stage('Hull Breach Dash');b.start([0,1,-4]);roof(b,0,0,1,14,14);
  hint(b,3,1,2,'Follow the doors as they open. Step outside the ship for the scenic route.');
  for(let i=0;i<3;i++){
    const z=7+i*24;
    roof(b,0,z+8,1,4.5,16,blue);
    at(b,'star_blast_doors',0,1,z+2,{gap:4,count:4,period:4,wave:.14,open:.62-i*.08});
    roof(b,0,z+20,1,14,8,mint);
    at(b,'star_lowgrav_bubble',-6,1,z+8,{radius:10});
    for(let j=0;j<3;j++){
      const x=-(j===1?10:7);
      roof(b,x,z+2+6*j,1+j*.5,3,3,pink);
      at(b,'coin',x,1.6+j*.5,z+2+6*j);
    }
    at(b,'star_antenna',6,1,z+17);
    at(b,'star_solar_wing',9,1,z+20);
    if(i===1)b.checkpoint([0,1,z+20]);
  }
  b.star('w8-c2-vacuum','Outside the hull',[-10,1.5,39]);
  at(b,'star_gravity_lift',4,1,74,{height:9});roof(b,9,74,8,5,5,gold);
  b.star('w8-c2-mast','Radio mast',[9,8,74]);
  buttons(b,2,[[-7,1,9],[4,1,49],[-7,2,69]]);
  b.goal([0,1,77]);
  notes(b,0,1,9,'Doors are four metres apart. The wave clock follows a runner through each lock.','The hull route bends away from the ship. Reduce gravity to give the outside jumps extra range.');
  return b.level();
}
function growth(){
  const b=stage('Grow Up, Blast Off','sunset');b.start([0,1,-5]);
  roof(b,0,18,1,12,52);
  hint(b,3,1,0,'Grow to smash the walls. Step on the orange pad before shrinking. Ride the light into orbit!');
  at(b,'stomp_size_ray_arch',0,1,4,{to:'big',width:7});
  for(const z of [11,19,27]){
    at(b,'stomp_brittle_facade',0,1,z,{w:8,h:4});
    for(const s of [-1,1]){
      roof(b,9*s,z,1,6,8,pink);
      at(b,'stomp_toy_house',9*s,1,z);
    }
  }
  at(b,'stomp_weight_plate',3,1,31,{min:'big',latch:true,channel:'A',titanBreaks:false});
  at(b,'stomp_size_ray_arch',0,1,35,{to:'tiny',width:6});
  roof(b,0,39,6,12,2,gold,4.2);
  at(b,'star_gravity_lift',0,1,42,{height:11});
  roof(b,0,50,10,16,10,mint);b.checkpoint([0,10,48]);
  b.star('w8-c3-both','Two sizes',[5,10,51],{hidden:true,group:'plate'});
  b.rule({on:'channelOn',channel:'A'},{do:'appear',group:'plate'},{name:'Heavy cargo'});
  at(b,'star_zero_g_zone',0,10,53,{width:8,depth:8,height:15});
  hint(b,-3,10,49,'Hold Jump in the blue field. Drift out at the top.');
  roof(b,0,62,21,18,10,pink);launchpad(b,-5,21,62);
  b.star('w8-c3-rocket','Flight crew',[-8,21,65]);
  buttons(b,3,[[-4,1,16],[4,1,41],[-6,10,49]]);
  b.goal([3,21,64]);
  notes(b,0,1,35,'The last arch shrinks even a giant for the narrow hatch. The exterior ledge rewards a heavy visitor.','Height and lift in the zero-G field set how long the climb takes.');
  return b.level();
}
function patrol(){
  const b=stage('Pebble Belt Patrol');b.start([0,1,-11]);roof(b,0,0,1,46,46);
  modeCard(b,{win:'survive',time:48,lives:3,protect:true,title:'Pebble Belt • Hold the station',countIn:false});
  hint(b,4,1,-9,'Board the fighter or pilot the robot. Attack fires, Jump boosts, Crouch brakes. Keep the core intact until relief arrives!');
  at(b,'stomp_unity_megabot',-5,1,-5);at(b,'star_dart_fighter',0,1,-6);at(b,'gear_star_pip_blaster',-5,1,-8);
  at(b,'md_guard_target',0,1,2,{name:'Beacon',hp:20,repair:20,shield:8,channel:'H'});
  b.add('switch',[8,1,5],{hidden:true,group:'backup',props:{mode:'once',channel:'H'}});
  b.rule({on:'timer',value:25},[{do:'appear',group:'backup'},{do:'toast',text:'Repair switch online by the east dock! Full HP at 32s earns a star.'}],{name:'Emergency power'});
  hint(b,7,1,7,'At 25 seconds a switch appears here. Step on it to restore the beacon and shield it for eight seconds. Keep full health at 32 seconds!');
  for(const [x,z,yaw] of [[0,16,180],[-16,0,90],[16,0,-90]]){
    at(b,'md_spawner',x,1,z,{name:'Dock '+yaw,waves:'star_trundle_bot | enemy_walker*2 | star_blip, enemy_walker',loop:true,ramp:.1,cap:3,rest:6,interval:1.2,reward:'heart'},yaw);
    at(b,'star_airlock_arch',x*1.18,1,z*1.18,{},yaw);
  }
  for(const s of [-1,1]){
    at(b,'star_repair_kit',12*s,1,11);
    at(b,'star_comm_dish',18*s,1,-18);
    at(b,'star_asteroid',30*s,5,10);
    at(b,'star_asteroid_chunk',26*s,9,-14);
  }
  b.star('w8-c4-watch','Perfect watch',[0,1,6],{hidden:true,group:'watch'});
  b.rule({on:'timer',value:32},{do:'appear',group:'watch'},{name:'Relief in sixteen seconds',if:[{var:'BeaconHP',op:'>=',value:20}]});
  b.rule({on:'varCompare',var:'BeaconHP',op:'<',value:20},{do:'vanish',group:'watch'},{name:'Beacon took damage',once:false});
  b.star('w8-c4-dish','Downlink',[-14,1,-18]);
  buttons(b,4,[[17,1,9],[-8,1,17],[8,1,-17]]);
  b.add('goal_star',[0,1,20],{hidden:true,group:'finish'});
  b.rule({on:'timer',value:48},{do:'appear',group:'finish'},{name:'Station secure'});
  notes(b,0,1,2,'The guard publishes its health as BeaconHP. Holding full health can earn a star after 32 seconds.','Three gates feed the same arena. Raise Rest to leave a longer repair window between waves.');
  return b.level();
}
function moon(b,x,z,y,size,style){
  at(b,'star_planetoid',x,y-2*size,z,{size,style,pull:3});
}
function hollow(){
  const b=stage('The Hollow Moon');b.start([0,1,-4]);
  roof(b,0,0,1,14,14);at(b,'star_suit_moonwalk',-3,1,3);
  hint(b,3,1,0,'Leap from the crowns of the moons. Swim through the blue bubbles or take the rock path. Aim for the walker’s cockpit.');
  moon(b,0,12,2,3,'rock');moon(b,3,20,3,3,'ice');
  roof(b,0,29,3,14,10,mint);at(b,'star_starlight_tree',-5,3,32);
  b.checkpoint([0,3,29]);at(b,'gear_star_pulse_rifle',4,3,30);
  for(let i=0;i<4;i++){
    const z=39+7*i;
    moon(b,4+(i%2)*2,z,3+.5*i,3,'moss');
    b.add('water_blob',[-5,1+i*.5,z],{scale:[1.5,1.5,1.5],props:{flowUp:1}});
    at(b,'coin',5,4+i*.5,z);
  }
  moon(b,-13,46,5,3,'gas');
  b.star('w8-c5-far','Far side',[-13,5,46]);
  moon(b,13,53,6,3,'ice');b.star('w8-c5-crater','Ice crater',[13,6,53]);
  roof(b,0,79,5,30,30,blue);b.checkpoint([4,5,66]);
  b.add('star_vanguard_walker',[0,5,79],{yaw:180,group:'walker',props:{hp:6}});
  for(const s of [-1,1]){at(b,'heart',s*11,5,72);at(b,'star_crystal_spire',s*12,5,90);}
  b.add('goal_star',[0,5,89],{hidden:true,group:'exit'});
  b.rule({on:'defeatedAll',group:'walker'},{do:'appear',group:'exit'},{name:'Walker down'});
  buttons(b,5,[[3,3,20],[-5,4,53],[11,5,84]]);
  notes(b,0,2,12,'Moon landings use the curved upper surface. Each atmosphere has reduced gravity and a mild pull.','The isolated gas moon is a swimming challenge. Grow the adjacent blob to shorten the leap.');
  return b.level();
}
function mungo(){
  const b=stage('Mega Mungo vs Titan-Bot Five','sunset');roof(b,0,0,1,54,54);b.start([0,1,-23]);
  hint(b,4,1,-19,'Pilot Titan-Bot Five. Jump over the shock waves and attack as soon as Mungo pauses.');
  at(b,'stomp_unity_megabot',0,1,-16);
  b.checkpoint([0,1,-19]);
  b.add('stomp_boss_mega_mungo',[0,1,3],{yaw:180,group:'mungo',props:{hp:18,arena:19,dropStar:false,channel:'B'}});
  b.add('goal_star',[0,1,20],{hidden:true,group:'key'});
  b.rule({on:'channelOn',channel:'B'},{do:'appear',group:'key'},{name:'Mungo yields'});
  b.rule({on:'defeatedAll',group:'mungo'},{do:'appear',group:'key'},{name:'Final key'});
  for(const s of [-1,1]){
    at(b,'star_repair_kit',18*s,1,-10);at(b,'heart',16*s,1,15);
    at(b,'gear_stomp_rocket_fist',9*s,1,-21);
    for(let i=0;i<5;i++)at(b,i%2?'stomp_toy_house':'stomp_corner_shop',s*23,1,-20+10*i,{},-90*s);
  }
  notes(b,0,1,-16,'The robot starts just outside the downtown arena. Spare rocket fists allow a pilot to finish on foot.','Mungo signals B on defeat. His own star is disabled so the game awards one Lid Key.');
  return b.level();
}
function small(){
  const b=stage('Small Step');roof(b,0,0,1,10,12);b.start([0,1,-3]);
  hint(b,3,1,0,'Keep an eye on your shadow. Aim for the coin at the top of each moon.');
  const trail=[[0,11,1],[-3,17,2],[-2,24,3],[3,29,3],[8,33,2],[9,40,3],[5,45,4],[-1,48,4],[-6,53,3],[-5,60,4],[0,65,5],[5,70,6]];
  trail.forEach(([x,z,y],i)=>{
    moon(b,x,z,y,i<4?2.8:2.4,['rock','ice','candy','moss'][i%4]);
    at(b,'coin',x,y+.6,z);
  });
  moon(b,15,36,3,2.5,'gas');
  b.star('w8-secret-detour','One giant leap',[15,3,36]);
  roof(b,5,78,6,8,8,mint);at(b,'star_antenna',8,6,80);b.goal([5,6,78]);
  notes(b,8,2,33,'The trail curves twice. Extra space outside the first bend lets a careful jumper leave the route.','The final eight moons have a smaller radius, reducing both the landing area and the reach of low gravity.');
  return b.level();
}
export const world={n:8,id:'w8',name:'Big and Far',hub:'w8-hub',need:88,color:0xff8751,map:{style:'island',nodes:{}},
 levels:{'w8-hub':hub(),'w8-c1':tiny(),'w8-c2':locks(),'w8-c3':growth(),'w8-c4':patrol(),'w8-c5':hollow(),'w8-boss':mungo(),'w8-secret':small()},
 missions:Object.fromEntries(['Shrink to slip beneath the street barriers.','Follow the opening doors to the last airlock.','Smash the shops and ride a beam into orbit.','Guard the beacon for 48 seconds.','Cross the lunar sea and stop the Vanguard Walker.','Pilot Titan-Bot Five to win the final Lid Key.','Hop the moons without a checkpoint.'].map((blurb,i)=>['w8-'+(['c1','c2','c3','c4','c5','boss','secret'][i]),{blurb}]))};
