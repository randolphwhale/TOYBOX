import { LevelBuilder } from '../../_shared/build.js';

const names = ['The Midway at Dusk','Lantern Lanes','Three-Ring Rhythm','Haunted Coaster','Portrait Gallery','Clocktower Big Top','Ringmaster Overwind','Mirror Maze Matinee'];
const ids = ['hub','c1','c2','c3','c4','c5','boss','secret'].map(s=>'w5-'+s);
const levels = {}, missions = {}, nodes = {};
function stage(i, text, settings={}) {
  const b = new LevelBuilder(names[i], { sky:i===0?'sunset':'night',killY:-12,...settings });
  b.id=ids[i]; b.start([0,1,-5]);
  b.sign('Dot: '+text,[3,1,-4],{yaw:180});
  if (i) missions[b.id]={blurb:text};
  return b;
}
function deck(b,x,z,w,d,y=1,type='carni_boardwalk') {
  const h=type==='gloom_manor_floor'?0.4:0.5;
  return b.add(type,[x,y-h,z],{scale:[w/4,1,d/4]});
}
function finish(b, a, c, buttons=[]) {
  buttons.forEach((p,i)=>b.add('meadow_medal',p,{pid:b.id+'-button-'+(i+1),props:{$kind:'w5buttons'}}));
  for (const [pos,note] of [a,c]) b.note(note,pos);
  levels[b.id]=b.level();
}
function prize(b,id,label,pos,when) {
  b.star(b.id+'-'+id,label,pos,when?{hidden:true,group:id}:{});
  if (when) b.rule(when,{do:'appear',group:id},{name:label,once:true});
}
function arena(b,type,x,y,z,props) {
  b.add(type,[x,y,z],{props,yaw:180,group:'headliner'});
  b.add('goal_star',[0,y,z+8],{hidden:true,group:'curtain'});
  b.rule({on:'defeatedAll',group:'headliner'},[{do:'appear',group:'curtain'},{do:'toast',text:'Curtain call! The star is on the back of the stage.'}],{name:'Take a bow',once:true});
  for (const s of [-1,1]) {
    b.add('heart',[s*9,y,z-6]);
    b.row('gloom_manor_window_wall',[s*13,y,z-8],[s*13,y,z+8],5,{yaw:-s*90});
    b.add('carni_tent_pole',[s*10,y,z+8]);
  }
  b.row('gloom_manor_wall',[-12,y,z+10],[12,y,z+10],7);
}
{
  const b=stage(0,'Meet the ghost portrait club, then take six coins on a lap around the carousel.');
  deck(b,0,0,56,48,1,'carni_midway_path');
  nodes[b.id]=[0.5,0.54];
  b.door('attic',[0,1,-20],{label:'Attic Landing',entrance:'from-w5-hub'});
  for (let i=1;i<=7;i++) {
    const a=(i-4)*Math.PI/4, x=22*Math.sin(a),z=17*Math.cos(a);
    b.door(ids[i],[x,1,z],{yaw:180+(i-4)*45,label:names[i],color:i===6?0xda445a:i===7?0x9878ff:0xffb743});
    b.entrance('from-'+ids[i],[x*0.75,1,z*0.75],{yaw:180+(i-4)*45});
    nodes[ids[i]]=[0.5+x/56,0.5-z/44];
    b.add('carni_lamp_post',[x*1.13,1,z*1.15]);
  }
  b.add('carni_wind_carousel',[-8,1,1],{props:{start:2}});
  b.ring('coin',[-8,1,1],6,6,{group:'tickets'});
  prize(b,'lap','Six for the roundabout',[-8,1,-6],{on:'collectedAll',group:'tickets'});
  b.add('gloom_crooked_house',[19,1,18],{yaw:180});
  b.add('carni_ticket_booth',[7,1,-16]); b.add('carni_bulb_arch',[0,1,9]);
  const club=[['npc_gloom_mope','Mope',6,-8,'I went invisible in my class photo. Find the three wisps by our portraits to fill the empty seats.'],
    ['npc_gloom_odette','Odette',11,2,'We took the photographs by moonlight. Mope blinked for two years.'],
    ['npc_gloom_cat','Soot',-7,-12,'My favourite ride? The lap of whoever sits down first.'],
    ['carni_npc_barker','Bell',-17,-3,'Six coins round the carousel and you win!'],
    ['carni_npc_volanta','Volanta',-6,11,'Catch the last car for the high route through the house.'],
    ['carni_npc_gus','Gus',9,10,'The Ringmaster winds himself up. Wait for the steam before you strike.']];
  for(const [type,who,x,z,say] of club) {
    b.dialogue(who,{nodes:[{id:'hello',who,say}]}); b.npc(type,[x,1,z],who,{yaw:180});
  }
  for(const z of [-10,0,10]) {
    b.add('gloom_portrait',[26,2,z],{yaw:-90}); b.add('gloom_soul_wisp',[24,1,z],{group:'photos'});
  }
  prize(b,'club','One more for the album',[7,1,-8],{on:'collectedAll',group:'photos'});
  finish(b,[[-8,2,1],'Space coins beyond the horses so players can circle in either direction.'],[[24,2,0],'The portrait pickups share a group. Completing it puts the reward beside Mope.']);
}
{
  const b=stage(1,'Take a lantern over the void, follow the candles or ring the bell to walk the ghost road.');
  deck(b,0,1,36,18); deck(b,0,40,36,16,1,'gloom_manor_floor');
  b.add('gear_gloom_lantern',[-8,1,3]); b.add('gloom_carry_candle',[1,1,4]);
  b.add('gloom_veil_bell',[10,1,5]); b.add('gloom_lantern_lock',[-11,1,7],{props:{channel:'L'}});
  for (const x of [-10,0]) {
    for (let i=0;i<11;i++) for(const dx of [-1,1]) b.add('gloom_dark_floor',[x+dx,0.6,11+i*2]);
    b.row('coin',[x,1.4,11],[x,1.4,31],9);
  }
  b.add('gloom_cw_candle_procession',[1,1,8],{props:{shape:'line',length:25,count:6,speed:2.2,light:3.2,gap:3}});
  for (const z of [12,18,24,30]) b.add('gloom_spectral_bridge',[10,0.6,z]);
  for(const [x,z] of [[-2.4,11],[2.4,16],[-2.4,21],[2.4,26],[-2.4,31]]) {deck(b,x,z,1,1); b.add('gloom_candle_stand',[x,1,z],{props:{radius:4.6}});}
  for(const s of [-1,1]) { b.add('gloom_willow',[s*15,1,39]); b.add('carni_lamp_post',[s*14,1,5]); }
  b.checkpoint([0,1,35]); b.add('gloom_snuffer',[-9,1,42]); b.add('gloom_veil_bell',[13,1,35]);
  b.add('gloom_silk_trampoline',[7,1,42]); b.add('carni_game_stall',[-5,1,45],{yaw:180});
  prize(b,'wick','The lamplighter’s reward',[-12,1,35],{on:'channelOn',channel:'L'});
  prize(b,'night','A star in the rafters',[7,6,42]);
  b.goal([0,1,46]);
  finish(b,[[-10,2,15],'The left lane needs a portable light. The middle lane has overlapping pools of candlelight.'],[[10,2,12],'The bell changes the veil for the entire bridge. Ring the second bell to return.'],[[-15,1,1],[10,1,23],[15,1,45]]);
}
{
  const b=stage(2,'March past three acts. Stay unhurt for the encore and follow the flashing blocks for the high ticket.');
  deck(b,0,3,14,22);
  for (let i=0;i<3;i++) {
    const z=26+i*26;
    deck(b,0,z,12,20,1,'carni_sawdust_floor');
    b.add('carni_bulb_arch',[0,1,z-8]);
    b.add('carni_cw_marcher',[-4,1,z-3],{yaw:90,props:{length:8,phase:i/3,sync:'beat'}});
    b.add('carni_cw_cymbal_monkey',[3,1,z+2],{props:{pattern:['x...','x.x.','xx.x'][i],radius:3.6}});
    b.add('carni_cw_hoop_roller',[-4,1,z+6],{yaw:90,props:{phase:i/3,range:8}});
    b.add('carni_beat_blocks',[0,0,z-11],{props:{pattern:'AABB',every:3-i,offset:i}});
    if(i) deck(b,0,z-13,4,2);
    b.coinArc(0,z-15,1,0,z-8,1);
    if(i===1) b.checkpoint([0,1,z-6]);
  }
  deck(b,11,52,6,14,3);
  b.add('carni_beat_blocks',[7,1.2,49],{yaw:90,props:{pattern:'ABABAB',every:3}});
  b.add('carni_calliope_organ',[11,3,56]);
  prize(b,'organ','Organ loft',[11,3,48]);
  prize(b,'encore','Perfect rhythm',[2,1,85]);
  b.parts.at(-1).props.$group='encore'; b.rule({on:'heroHurt'},{do:'vanish',group:'encore'},{name:'Miss the encore',once:true});
  b.goal([0,1,87]);
  finish(b,[[0,3,41],'The solid drum colour flips twice as often in the last ring. Coins show where to jump.'],[[3,2,80],'Getting hurt removes the encore. The regular goal stays open.'],[[5,1,29],[11,3,55],[-5,1,81]]);
}
{
  const b=stage(3,'Take the runaway cart through the manor. Change cars on the middle landing for the hidden platform.');
  deck(b,0,2,20,20); b.add('carni_coaster_cart',[2,1,4]);
  for(const s of [-1,1]) b.add('carni_ticket_booth',[s*7,1,7]);
  for(const [i,z] of [19,32,45,58,71,84].entries()){
    const h=[2,3.5,5,5,3.5,2][i];
    deck(b,0,z,10,10,h,'gloom_manor_floor');
    b.add('coin',[0,h+0.6,z]);
    for(const s of [-1,1]) b.row('gloom_manor_window_wall',[s*5,h,z-4],[s*5,h,z+4],3,{yaw:-s*90});
    if (i===1 || i===4) b.add('gloom_cw_falling_chandelier',[2,h,z]);
    if (i===2) { b.checkpoint([0,h,z]); b.add('carni_coaster_cart',[3,h,z+2]); }
    if (i===3) b.add('gloom_cw_waltzing_pair',[-3,h,z],{yaw:90,props:{length:6}});
    b.coinArc(0,z+4,h,0,z+9,i===5?1:[3.5,5,5,3.5,2][i]);
  }
  // A second train travels along the outside windows.
  b.path('Last train',[[-8,1,9],[-10,4,28],[-9,4.5,45],[-10,4,70],[-8,1,92]],{speed:6});
  b.add('block',[-8,1,9],{scale:[2,0.6,2],props:{color:'#b73d59'},motion:{kind:'path',track:'Last train',mode:'pingpong',speed:6,carry:true}});
  deck(b,-15,45,6,10,5); b.add('carni_coaster_cart',[-15,5,44]);
  prize(b,'car','A private carriage',[-15,5,48]);
  deck(b,0,99,20,18); b.add('gloom_cobweb_arch',[0,1,94]);
  b.add('gloom_silk_trampoline',[6,1,99]); prize(b,'roof','Through the skylight',[6,6,99]);
  b.goal([0,1,105]);
  finish(b,[[-9,6,45],'The outside carriage follows a smooth path in both directions, so a missed jump costs time only.'],[[0,6,45],'Set the checkpoint before the second descent. The spare cart lets a rider restart here.'],[[7,1,2],[-15,5,41],[-7,1,105]]);
}
{
  const b=stage(4,'Stay in the shadows. The portraits can only see you in the light. Redirect the moonbeam for a second prize.',{kits:{view:true,puzzle:true}});
  b.setExt('view',{preset:'rooms',rooms:{transition:'scroll',camera:'angled'},top:{jump:true}});
  for (const [i,name] of ['Old friends','The reading room','Moonlight','Escape'].entries()){
    const z=i*16;
    deck(b,0,z,20,16,0.98,'gloom_manor_floor');
    b.add('vw_room_zone',[0,0.5,z],{scale:[1.1,1,16/14],props:{name,camera:'angled',transition:'scroll'}});
    for (const x of [-10,10]) b.row('gloom_manor_window_wall',[x,1,z-6],[x,1,z+6],4,{yaw:x<0?90:-90});
    if(i===2)continue;
    b.add('gloom_cw_gallery_gazer',[i===1?-3:3,1,z+6],{yaw:180,props:{alarm:'E',range:12,sweep:65+i*5}});
    b.add('gloom_hiding_wardrobe',[-8,1,z+3],{yaw:90});
    b.add('gloom_armchair',[7,1,z-4]); b.add('gloom_candle_stand',[i===1?-2:2,1,z],{props:{radius:4}});
    b.add('gloom_creaky_floor',[0,1,z+3]);
  }
  b.checkpoint([0,1,21]);
  b.add('pz_room',[0,1,32],{props:{name:'Moonlight',cols:5,rows:5,cell:2,entrance:'N',exit:'S',floor:'night',solve:'beams',signal:'A',lockExit:false}});
  b.add('gloom_pz_moon_lens',[-4,1,30],{yaw:90});
  for(const z of [30,34]) b.add('gloom_pz_moon_mirror',[0,1,z],{props:{angle:45}});
  b.add('gloom_pz_moon_dial',[4,1,34],{props:{channel:'A'}});
  prize(b,'moon','Moonlight in a bottle',[0,1,40],{on:'channelOn',channel:'A'});
  b.star('w5-c4-silent','Without a sound',[0,1,52],{group:'quiet'});
  b.rule({on:'channelOn',channel:'E'},{do:'vanish',group:'quiet'},{name:'Wake the gallery',once:true});
  b.goal([0,1,54]);
  finish(b,[[2,2,0],'Candles mark dangerous pools. Put one out to cross a watcher’s sight line.'],[[0,2,32],'Turn both mirrors to route the light south and then east. The side aisles bypass the optional puzzle.'],[[-8,1,-5],[8,1,17],[-8,1,44]]);
}
{
  const b=stage(5,'Leap from hand to hand. Strike twelve for a star. Dodge the Coachman so he crashes into the wall.');
  deck(b,0,1,18,16);
  b.add('carni_clock_tower',[-7,1,4]); b.add('gloom_house_clock',[5,1,5],{props:{period:2,startHour:8,channel:'D'}});
  prize(b,'chime','Twelve strokes',[4,1,6],{on:'channelOn',channel:'D'});
  for(let i=0;i<8;i++){
    const z=12+i*5, h=2.5+i*1.5, x=i%2?1:-1;
    b.add('block',[x,h-0.5,z],{scale:[3.1,0.5,1.5],props:{color:i%2?'#e5ad38':'#bd4762'},motion:{kind:'spin',axis:'y',period:9-i*0.45,carry:true}});
    b.add('carni_ticket',[x,h+0.4,z]); b.add('carni_clock_face_wall',[x+(i%2?6:-6),h-2,z],{yaw:i%2?-90:90});
    if(i===3){deck(b,7,z,6,6,h);b.checkpoint([6,h,z]); b.add('heart',[8,h,z+1]);}
  }
  deck(b,-6,37,5,5,10); prize(b,'balcony','Private box',[-7,10,37]);
  deck(b,0,65,30,30,14,'carni_sawdust_floor'); b.checkpoint([0,14,52]);
  b.add('gear_gloom_silver_rapier',[2,14,53]); arena(b,'gloom_headless_coachman',0,14,66,{});
  finish(b,[[1,4,12],'Each hand turns a little faster. Keep its narrow side wide enough for a standing landing.'],[[0,15,66],'The solid walls double as brakes. Dodge at the last moment to stun the driver.'],[[6,1,1],[9,7,26],[11,14,56]]);
}
{
  const b=stage(6,'Jump the sweeping clock hand. Hit Overwind when his key stops. Follow him to the next ring.');
  deck(b,0,9,40,36,1,'carni_sawdust_floor');
  for (const x of [-10,0,10]) {
    b.add('carni_circus_ring',[x,1,12]);
    b.add('carni_tier_seating',[x,1,25],{yaw:180});
    b.add('gloom_candle_stand',[x+3,1,19],{props:{radius:4}});
  }
  b.add('gear_carni_winding_mallet',[0,1,-1]); b.checkpoint([0,1,1]);
  for(const s of [-1,1]){
    b.add('gloom_lantern_lock',[s*15,1,17],{props:{channel:'G'}});
    b.add('gear_gloom_lantern',[s*15,1,5]);
    b.add('heart',[s*15,1,14],{group:'supplies',hidden:true});
  }
  b.rule({on:'channelOn',channel:'G'},{do:'appear',group:'supplies'},{name:'Reopen the first-aid stalls',once:true});
  b.add('carni_ringmaster_overwind',[0,1.8,12],{group:'master',props:{ringGap:10,hp:12,window:3.5,loot:'none'}});
  b.add('goal_star',[0,1,21],{group:'key',hidden:true});
  b.rule({on:'defeatedAll',group:'master'},{do:'appear',group:'key'},{name:'Fifth Lid Key',once:true});
  finish(b,[[0,2,12],'Keep ring spacing equal to Ring Gap. The enemy changes rings twice.'],[[15,2,17],'A lantern opens both medical stalls. A player must leave the fight to fetch it.']);
}
{
  const b=stage(7,'Watch the glass. In a silver corridor your view flips. Try a small step before you sprint.');
  deck(b,0,-2,14,12,1,'gloom_manor_floor');
  b.add('mutator_dice',[5,1,1],{props:{mode:'channel',channel:'M',m_mirror:true}});
  const turns=[[0,7],[0,13],[6,13],[12,13],[12,19],[12,25],[6,25],[0,25],[-6,25],[-6,31],[-6,37],[0,37],[6,37],[6,43],[6,49]];
  for(const [i,[x,z]] of turns.entries()){
    deck(b,x,z,6,6,1,'gloom_manor_floor');
    b.add('coin',[x,1.4,z]);
    if([2,6,11].includes(i)){
      b.zone('Glass '+i,[x,0.5,z],[16,4,5],{channel:'M'});
      for(const dz of [-2.7,2.7]) b.add('gloom_hedge_wall',[x,1,z+dz]);
    }
    if([1,5,10].includes(i)) b.add('gloom_mirror_twin',[x+1.7,1,z]);
    if([4,9,13].includes(i)) b.add('carni_cw_jack_sprung',[x+1,1,z]);
  }
  deck(b,-12,25,5,5,2.7); prize(b,'reflection','Beyond the reflection',[-12,2.7,25]);
  b.goal([6,1,50]);
  finish(b,[[6,2,13],'The dice are linked to a shared channel. Each strip flips the view only while occupied.'],[[-6,2,25],'A single raised platform outside the bend rewards looking past the turn.']);
}
export const world={n:5,id:'w5',name:'Midnight Fair',hub:ids[0],need:44,color:0x8657c4,map:{style:'island',nodes},levels,missions};
