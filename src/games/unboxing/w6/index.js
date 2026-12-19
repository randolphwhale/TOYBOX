import { LevelBuilder } from '../../_shared/build.js';

const names=['Emberfern Camp','Thunderfern Basin','Rampart Run','Vine and Portcullis','The Sunken Keep','Stampede Causeway','Grumblejaw','Lava Larder'];
const ids=['hub','c1','c2','c3','c4','c5','boss','secret'].map(s=>'w6-'+s);
const nodes={},levels={},missions={};
function stage(i,hint,settings={}){
  const b=new LevelBuilder(names[i],{sky:i===7?'night':i%2?'day':'sunset',killY:-14,...settings});
  b.id=ids[i]; b.start([0,1,-5]); b.sign('Dot: '+hint,[3,1,-4],{yaw:180});
  if(i) missions[b.id]={blurb:hint};
  return b;
}
function floor(b,x,z,w,d,y=1,stone=false,h=1){
  if(stone) return b.add('realm_dungeon_floor',[x,y-h,z],{scale:[w/10,h,d/10]});
  return b.add('ground_slab',[x,y-h,z],{scale:[w/8,h,d/8]});
}
function wall(b,x,z,w=4,angle=0,y=1){
  b.add('realm_crenel_wall',[x,y,z],{yaw:angle,scale:[w/4,1,1]});
}
function prize(b,id,label,pos,when){
  b.star(b.id+'-'+id,label,pos,when?{group:id,hidden:true}:{});
  if(when)b.rule(when,[{do:'appear',group:id},{do:'toast',text:label+'!'}],{name:label,once:true});
}
function finish(b,notes,buttons=[]){
  for(const [i,p] of buttons.entries())b.add('meadow_medal',p,{pid:b.id+'-button-'+(i+1),props:{$kind:'w6buttons'}});
  for(const [x,y,z,text] of notes)b.note(text,[x,y,z]);
  levels[b.id]=b.level();
}
function grove(b,x,z,y=1){
  b.add('fern_palm_tree',[x,y,z]); b.add('fern_giant_fern',[x+2,y,z-1]); b.add('fern_glow_mushrooms',[x-1,y,z+2]);
}
function fort(b,x,z,y=1){
  for(const s of [-1,1]){
    wall(b,x+s*14,z,26,90,y);
    wall(b,x+s*9,z-13,10,0,y);
    b.add('realm_banner_post',[x+s*12,y,z+10]);
    b.add('heart',[x+s*10,y,z-8]);
  }
  wall(b,x,z+13,28,0,y);
}
{
  const b=stage(0,'Catch six coins along the training track. Then shoot the crystal by the armoury.');
  floor(b,0,0,64,56);
  b.door('attic',[0,1,-24],{label:'Attic Landing',entrance:'from-w6-hub'});
  nodes[b.id]=[0.5,0.55];
  const doors=[[-16,-12],[-16,0],[-16,12],[0,18],[16,12],[16,0],[16,-12]];
  for(const [j,[x,z]] of doors.entries()){
    const yaw=x<0?90:x===0?180:270, id=ids[j+1];
    nodes[id]=[0.5+x/44,0.5-z/50];
    b.door(id,[x,1,z],{yaw,label:names[j+1],color:j===5?0xe25539:j===6?0xa26ce9:0x55bc75});
    b.entrance('from-'+id,[x*0.73,1,z*0.73],{yaw}); b.add('realm_banner_post',[x||3,1,z+2.5]);
  }
  for (const [type,who,x,z,say] of [
    ['npc_fern_moa','Moa',-7,-12,'The little hunter wants a race. Follow the trail behind the west wall!'],
    ['npc_fern_tamsin','Tamsin',-5,11,'I grow ladders from soil. My green suit is just inside the vine dungeon.'],
    ['npc_realm_bard','Lark',-9,1,'My last ballad was called The Bridge That Was. It was very short.'],
    ['npc_realm_smith','Hale',8,5,'I left a longbow beside the range. The crystal opens my prize locker.'],
    ['npc_realm_queen','Isolde',6,11,'The old watchmen hid their keys above the gate. Ivy is fond of iron.'],
    ['npc_fern_kesh','Kesh',9,-9,'Let the Monarch hit stone. The harder he charges, the longer he sleeps.']]){
    b.dialogue(who,{nodes:[{id:'hello',who,say}]}); b.npc(type,[x,1,z],who,{yaw:180});
  }
  for(const s of [-1,1]) {grove(b,s*21,21); b.add('realm_round_tower',[s*9,1,23]); b.add('fern_climb_vine',[s*9,1,19]); }
  b.add('realm_castle_gate',[0,1,23]); b.add('realm_drawbridge',[-6,1,-19],{props:{startDown:true}});
  b.add('fern_raptor_mount',[-22,1,-18]); b.add('fern_bone_arch',[-26,1,-14]);
  b.row('coin',[-26,1.4,-11],[-26,1.4,14],6,{group:'training'});
  prize(b,'race','Tailwind',[-26,1,18],{on:'collectedAll',group:'training'});
  b.add('gear_realm_longbow',[25,1,-13]); b.add('realm_weapon_rack',[28,1,-10]);
  b.add('realm_crystal_switch',[25,1,8],{props:{channel:'B'}});
  prize(b,'bow','A clear shot',[25,1,-7],{on:'channelOn',channel:'B'});
  finish(b,[[-26,2,0,'Use an unbroken lane so a sprinting mount can collect all six coins.'],[25,2,8,'The switch opens a reward back at the firing line. It accepts melee hits too.']]);
}
{
  const b=stage(1,'Five amber idols guard the way to a buried star. Take a raptor over the river or climb the hanging vines.');
  floor(b,0,7,80,34); floor(b,0,56,80,40);
  floor(b,0,30,80,12,-3); b.add('water',[0,-3,30],{scale:[20,3.5,3]});
  b.add('fern_raptor_mount',[4,1,2]); b.add('fern_tricera_tank',[-6,1,5]);
  b.add('fern_cw_herd_grazer',[-21,1,7],{props:{width:14,depth:10,count:4}});
  b.add('fern_cw_stampede',[-15,1,18],{yaw:90,props:{length:30,width:6,period:11}});
  for(const x of [-35,33]) for(const z of [1,17,43,63])grove(b,x,z);
  for (const x of [-26,26]){
    b.add('fern_stepped_pyramid',[x,1,51]); b.add('fern_idol_head',[x,6,51]);
    b.add('fern_climb_vine',[x,0,36],{props:{length:6}});
    b.add('fern_bone_arch',[x,1,22]);
  }
  for(const [i,z] of [25,30,35].entries()){
    floor(b,0,z,6,4,i===1?2.6:1.5,true);
    b.add('coin',[0,i===1?3.2:2,z]);
  }
  b.add('fern_vine_swing',[-26,6,30]); b.add('fern_amber_crystals',[23,1,39]);
  floor(b,26,27,6,6,2); floor(b,26,36,6,4,3);
  prize(b,'jump','The long way over',[26,3,36]);
  for(const [x,z] of [[-13,6],[-31,19],[22,12],[18,44],[-14,58]]) b.add('fern_idol',[x,1,z],{group:'idols'});
  prize(b,'relic','Five guardians',[0,1,50],{on:'collectedAll',group:'idols'});
  b.checkpoint([0,1,40]); b.add('fern_cw_frill_sentry',[8,1,49],{yaw:180});
  b.add('fern_sun_altar',[-8,1,51]);
  for(let i=0;i<4;i++){
    const y=2.5+1.5*i; floor(b,0,56+5*i,22-3*i,5,y,true,y-1);
    for(const s of [-1,1])b.add('fern_glyph_pillar',[s*(9-i*1.5),y,56+5*i]);
  }
  b.goal([0,7,72]);
  finish(b,[[26,3,27,'The far pair of islands leave a four metre leap from edge to edge. Approach at speed.'],[0,2,49,'The idols share one counter. Move the altar star independently of the five hiding places.']],[[35,1,8],[-26,5,54],[4,7,71]]);
}
{
  const b=stage(2,'Watch the warning circles. Grab both flags on the outer ramparts and bring them to the red tower.');
  floor(b,0,2,14,20,1,true);
  b.add('realm_catapult',[4,1,7]); b.add('realm_banner_post',[-5,1,7]);
  for(let i=0;i<4;i++){
    const z=22+i*22;
    floor(b,0,z,9,20,1,true);
    for (const s of [-1,1]) {
      floor(b,s*11,z,7,12,1,true);
      b.add('realm_trebuchet',[s*11,1,z+2],{yaw:-90*s,props:{period:4.5+i*0.4,range:11,damage:1}});
      b.add('realm_banner_post',[s*12,1,z-3]);
      for (const dz of [-8,7]) wall(b,s*4.3,z+dz,4,90);
    }
    b.add('realm_cw_pawn',[-3,1,z-4],{yaw:90,props:{period:1,cells:3,phase:i/4}});
    b.add('realm_arrow_wall',[4,1,z+4],{yaw:-90,props:{range:9,rate:2.5,offset:i/3}});
    b.add('coin',[0,1.5,z]); b.coinArc(0,z+8,1,0,z+14,1);
    if(i===1)b.checkpoint([0,1,z-7]);
  }
  for(const [x,z] of [[-10,19],[10,63]]) b.add('realm_crown_purse',[x,1,z],{group:'banners'});
  prize(b,'flags','Both standards',[0,1,104],{on:'collectedAll',group:'banners'});
  floor(b,0,108,18,20,1,true); b.add('realm_castle_gate',[0,1,109]); b.goal([0,1,115]);
  b.star('w6-c2-dawn','Before first light',[0,1,101],{group:'fast'});
  b.rule({on:'timer',value:24},{do:'vanish',group:'fast'},{name:'Lower the sunrise prize',once:true});
  b.sign('Pass the fourth battery within 24 seconds for a star.',[-3,1,0],{yaw:180});
  finish(b,[[0,2,22,'Each trebuchet aims across the parapet. Match its range to the horizontal offset.'],[10,2,63,'The purses beside the banners act as portable flags. Both must be taken in one run.']],[[12,1,45],[-3,1,71],[-7,1,113]]);
}
{
  const b=stage(3,'Find a key on each terrace. Grow a ladder on soft earth or use the vines to go over the gate.');
  floor(b,0,10,30,38); floor(b,0,43,30,28);
  b.add('suit_thornvine',[0,1,0]); b.add('suit_soil_bed',[-7,1,9]);
  for(const [i,z] of [15,36].entries()){
    for (const s of [-1,1]) {
      wall(b,s*8.4,z,13.2);
      b.add('realm_torch_post',[s*3,1,z-1.5]);
    }
    b.add('realm_key_door',[0,1,z],{props:{channel:i?'B':'A'}});
    const x=i?8:-8;
    b.add('fern_vine_net',[x,1,z-0.85],{yaw:180,props:{width:4,height:5}});
    floor(b,x,z+2,6,4,5.4,true);
    b.add('fern_climb_vine',[x,1,z+4.4],{props:{length:5}});
    b.add('realm_castle_key',[i?-6:5,1,z-7]);
    b.add('fern_cw_trilo_march',[i?8:-8,1,z-9],{yaw:i?-90:90});
    b.add('realm_crystal_switch',[x,5.4,z+2],{props:{channel:'C'}});
  }
  b.checkpoint([0,1,22]);b.add('realm_portcullis',[0,1,47],{props:{channel:'B'}});
  for(const s of [-1,1])wall(b,s*4.3,47,4.4);
  prize(b,'roof','Keys are optional',[-10,5.4,17]);
  prize(b,'crystal','The hidden switch',[8,1,51],{on:'channelOn',channel:'C'});
  b.goal([0,1,54]);
  finish(b,[[0,2,36,'The second key door also lifts the portcullis. The vine route leaves enough room to go around it.'],[8,6,38,'Either roof crystal reveals the same prize. Try taking a different route through each gate.']],[[13,1,9],[-12,1,31],[10,5.4,39]]);
}
{
  const b=stage(4,'Find the hide shrine in the eastern vault. Gather the four amber shards, then pass through the thorns.',{kits:{quest:true,view:true}});
  b.setExt('view',{preset:'top',top:{jump:true}});
  b.setExt('quest',{start:'all',abilities:[],energy:3,map:true,areaNames:{Flood:'Sunken Keep'}});
  for(const [x,z,name] of [[0,0,'Boathouse'],[0,18,'Crossroads'],[18,18,'Raptor tomb'],[-18,18,'Root cellar'],[0,36,'Throne room']]){
    floor(b,x,z,18,18,1,true);
    b.add('mv_room',[x,1,z],{scale:[1.125,1,1.125],props:{area:'Flood',name}});
    for(const s of [-1,1]) {
      b.add('realm_dungeon_pillar',[x+s*6,1,z+6]);
      b.add('fern_glow_mushrooms',[x+s*6,1,z-6]);
      if(z!==18 || x*s>0) wall(b,x+s*8.5,z,17,90);
      if(x!==0) wall(b,x,z+s*8.5,17);
    }
  }
  b.add('mv_map_station',[-5,1,0],{props:{area:'Flood'}});
  b.add('mv_fern_raptor_shrine',[19,1,18],{pid:'w6-hide'});
  b.add('mv_fern_thorn_hedge',[0,1,27],{props:{width:4}});
  for(const s of [-1,1])wall(b,s*5.5,27,7);
  b.add('mv_fern_vine_curtain',[-10,1,18],{yaw:90,props:{width:6}});
  b.add('gear_realm_short_sword',[2,1,2]); b.add('realm_cw_rune_sentinel',[-18,1,18]);
  b.add('realm_mimic_chest',[4,1,36]);
  for(const [i,[x,z]] of [[0,6],[22,18],[-22,18],[0,32]].entries()){
    b.add('mv_shard',[x,1,z],{pid:'w6-shard-'+i,group:'shards',props:{area:'Flood',persist:false}});
  }
  prize(b,'amber','Whole again',[0,1,37],{on:'collectedAll',group:'shards'});
  prize(b,'roots','Among the roots',[-21,1,12]);
  b.add('realm_throne',[0,1,43],{yaw:180}); b.goal([0,1,40]);
  finish(b,[[0,2,0,'Five map volumes share the Flood area. Keep the cell boundaries aligned with the walls.'],[19,2,18,'The shrine teaches Raptor Hide. Its matching hedge checks the ability even after a restart.']],[[6,1,20],[24,1,15],[-19,1,24]]);
}
{
  const b=stage(5,'Run with the herd. The stone road crumbles behind you. Dodge Ser Cinder’s lance and strike during his wind-up.');
  floor(b,0,3,18,22); b.add('fern_raptor_mount',[2,1,2]); b.add('fern_bone_arch',[0,1,9]);
  for (let j=0;j<2;j++){
    const z=14+j*36;
    b.add('fern_cw_stampede',[-4,1,z],{props:{width:5,length:27,period:7,rows:2,perRow:2,speed:10}});
    for(let i=0;i<12;i++){
      const x=i%4===0?1:0;
      for(const side of [-1,1]) b.add('fern_collapse_tile',[x+side,0.5,z+1+i*2],{props:{delay:0.75,respawn:3}});
      if(i%3===1)b.add('coin',[x,1.5,z+1+i*2]);
    }
    floor(b,0,z+30,14,12,1,true);
    for (const x of [-6,6]) b.add('realm_banner_post',[x,1,z+27]);
    b.add('fern_raptor_mount',[-4,1,z+32]);
  }
  b.checkpoint([0,1,41]); b.add('gear_realm_bomb_sling',[0,1,82]);
  b.add('fern_flower_lift',[5,1,42],{props:{height:6}}); prize(b,'flower','A moment to breathe',[5,7,42]);
  b.star('w6-c5-gallop','Full gallop',[0,1,78],{group:'ride'});
  b.rule({on:'timer',value:11},{do:'vanish',group:'ride'},{name:'Outrun the second herd',once:true});
  b.sign('Reach the second banner pair within eleven seconds for a racing star.',[-3,1,3],{yaw:180});
  floor(b,0,101,32,30,1,true); fort(b,0,101);
  b.checkpoint([0,1,88]); b.add('realm_ser_cinder',[0,1,102],{group:'knight',yaw:180,props:{arena:10}});
  b.add('goal_star',[0,1,111],{hidden:true,group:'medal'});
  b.rule({on:'defeatedAll',group:'knight'},{do:'appear',group:'medal'},{name:'The knight yields',once:true});
  finish(b,[[0,2,17,'Staggered collapse tiles leave a two metre line through the middle. Riders can cut each bend.'],[0,2,88,'The charge breaks against the fort walls. Give the rider a place to dismount before the fight.']],[[6,1,10],[5,1,47],[-5,1,82]]);
}
{
  const b=stage(6,'Lure the Thunder Monarch into stone. When he reels, hit his head. Blast him with explosive flasks while he charges.');
  floor(b,0,10,36,36,1,true); fort(b,0,11);
  b.add('gear_realm_bomb_sling',[0,1,-2]); b.checkpoint([0,1,-1]);
  for(const [x,z,y,yaw] of [[-11,9,2.3,90],[11,9,2.3,-90],[0,21,2.7,180]]){
    floor(b,x,z,5,5,y,true,y-1); b.add('realm_ballista',[x,y,z],{yaw});
    b.add('fern_tar_bomb_pot',[x+1.7,y,z-1.5]);
  }
  b.add('fern_grumblejaw',[0,1,13],{yaw:180,group:'monarch'});
  b.add('goal_star',[0,1,4],{group:'seal',hidden:true});
  b.rule({on:'defeatedAll',group:'monarch'},{do:'appear',group:'seal'},{name:'A safe place for the sixth key',once:true});
  finish(b,[[0,2,13,'Keep the monarch on flat ground. The walls interrupt a charge and expose his head.'],[-11,3,9,'Each siege ledge has a throwable bomb for an attack away from the charge lane.']]);
}
{
  const b=stage(7,'Kick off one wall, turn and jump from the other. Or race up the steps before the lava rises!');
  floor(b,0,0,10,14,1,true);
  for(const x of [-2.7,2.7]){
    b.add('block',[x,1,4],{scale:[0.5,13,3],props:{color:'#844f45'}});
    b.add('block',[x,14,4],{scale:[0.5,12,3],props:{color:'#583d48'}});
  }
  for(let i=0;i<11;i++){ const z=i<6?-3+i*4:17-(i-6)*4; floor(b,i<6?-6:-10,z,4,4,3+i*2,true); }
  floor(b,-7,-3,10,4,25,true); floor(b,-4,3,3,8,25,true);
  b.add('fern_lava_flow',[0,-5,1],{props:{width:16,depth:18,rise:27,mode:'always',speed:0.62}});
  for(let i=0;i<10;i++)b.add('coin',[i%2?1.5:-1.5,3+i*2.3,4]);
  floor(b,0,10,8,6,12,true); b.add('heart',[0,12,9]);
  floor(b,0,-2,8,6,18,true); prize(b,'oven','Rear oven',[0,18,-3]);
  floor(b,0,11,10,8,25,true); b.add('fern_bone_arch',[0,25,10]); b.goal([0,25,13]);
  b.cam([0,1,4],[6,25,6],{mode:'hintYaw',yaw:0,dist:8,pitch:0,strength:1});
  finish(b,[[0,4,4,'Alternate the coin trail between walls. The shaft stays open in front so the camera can see the next landing.'],[0,17,-2,'A shelf behind the camera holds the bonus. The rising pool eventually covers both rest stops.']]);
}
export const world={n:6,id:'w6',name:'Wild Keep',hub:ids[0],need:58,color:0x489461,map:{style:'island',nodes},levels,missions};
