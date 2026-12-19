// Six districts. The two arms of each junction hold different parts of its lock.
import { LevelBuilder } from '../_shared/build.js';
import { dialogue } from '../_shared/story.js';
import { questRooms, viewPreset } from '../_shared/kitblocks.js';

export const meta = { id: 'tb-underclock', title: 'Underclock' };
const districts = [
  ['winder', 'The Winding House', '#586885', '#ffbe56', 'double_jump', 'ground_pound', 'brass_key', 'ratchet', 'Bellhop', 'climb_giant',
    'The last tick woke me up. That was three winters ago.', 'Jump again near the peak to climb the brass steps. Land on the bell when the pillars rise.'],
  ['kiln', 'Kiln Junction', '#844961', '#ff9255', 'dash', 'wall_kick', 'ember_key', 'flywheel', 'Hotfoot', 'duelist',
    'I oil the gears. Hotfoot sets them alight. We keep different hours.', 'Dash into the glass. In the arena, sidestep a charge and strike from behind.'],
  ['sluice', 'The Water Clock', '#296d8a', '#66eded', 'swim', '', 'glass_eye', 'reed_pipe', 'Low Tide', 'rising_tide',
    'Every drop used to count one second. Now we have a lake.', 'Dive for the lens. Keep clear of pools when the tide turns in the arena.'],
  ['belfry', 'Silk Belfry', '#586457', '#d3fa84', 'glide', '', 'root_key', 'silk_line', 'Moth Regent', 'swarm_mother',
    'I tied a string to every bell. The moths tied them to each other.', 'Ride the warm air with the cape. Cut through the swarm and hit the Regent.'],
  ['index', 'Archive of Lost Hours', '#5b508c', '#e8acff', 'grapple', '', 'star_chart', 'tuning_fork', 'The Indexer', 'conductor',
    'We filed all the missing hours under M. Someone stole the drawer.', 'Use the floating rings to climb. In the reading room the Indexer attacks on the beat.'],
  ['crown', 'Midnight Crown', '#353459', '#ffe58c', 'phase', '', 'moon_key', 'last_tooth', 'False Dawn', 'shell_game',
    'There are two hands on the clock. Neither of them is ours.', 'Walk through violet veils. Watch for the real Dawn among its copies. One more keeper waits beyond.'],
];
const ids = districts.map(d => d[0]);

function district(i) {
  const [id, name, base, trim, skill, second, left, right, keeper, pattern, story, hint] = districts[i];
  const L = new LevelBuilder(name, { sky: ['sunset','night','day','sunset','night','night'][i], killY: -10 });
  questRooms(L, { start: 'basic', map: true, deep: true });
  viewPreset(L, i === 4 ? 'top' : 'free', { top: { pitch: 52, dist: 16, eight: false } });
  const add = (type,x,z,props={},y=1,yaw=0) => L.add(type,[x,y,z],{ props, yaw });
  // Toy Blocks have a 2 x 1 x 2 unit mesh. Dimensions here are metres.
  const slab = (x,z,w,d,top=1,h=1,color=base,pattern='metal') =>
    L.block('block',x,z,top,w/2,d/2,h,{ props:{ color, pattern } });
  function room(label,x,z,size=14,side=false) {
    L.add('mv_room',[x,-3,z],{scale:[1.25,2.5,1.25], props:{name:label,area:name,color:trim,view:side?'side':'free',sideYaw:90}});
    if (size) slab(x,z,size,size);
  }
  function seal(z,need,label,look='portcullis') {
    add('mv_gate',0,z,{ name:label, need, look, width:4, height:8, style:'iron' });
    for (const s of [-1,1]) {
      slab(8.1*s,z,11,1,10,9);
      slab(8.1*s,z,11,1,10.35,.35,trim);
    }
  }
  const shard = (x,z,y=1) => add('mv_shard',x,z,{area:name},y);
  const heart = (x,z,y=1) => add('mv_heart_vessel',x,z,{},y);
  const cell = (x,z,y=1) => add('mv_energy_cell',x,z,{},y);
  const boss = (z,title,mode,hp,phases) => add('boss_core',0,z,{name:title,pattern:mode,hp,phases,arena:9,color:trim,dropStar:false},1,180);
  const sign = (x,z,text) => L.sign(text,[x,1,z],{yaw:180});
  const s = i % 2 ? -1 : 1;
  const last = i === 5;
  const end = last ? 180 : 140;

  room('Clock Landing',0,0);
  L.start([0,1,-4]);
  add('mv_map_station',-4,1,{area:name},1,180);
  add('mv_warp_gate',4,1,{name:name + ' clock'},1,180);
  L.dialogue('keeper',dialogue(`Old Grubb: ${story}
- Where do I go? -> way
- How do I beat the keeper? -> fight
- Goodbye -> $end
# way
Old Grubb: Visit both ends of each crossing. Find the shrine and two relics. Collect all 36 shards for a secret beyond the last bell.
# fight
Old Grubb: ${hint}`));
  L.npc('npc_meadow_mole',[-2,1,4],'keeper',{yaw:180});
  sign(2,4,'Copy the map at the lectern. Touch the ring to connect this clock. Use {map} to check your finds.');
  const links = [[1],[0,2,3,4],[1,5],[1,5],[1,5],[2,3,4]][i];
  links.forEach((j,k)=>L.door(ids[j],[(k-(links.length-1)/2)*3.5,1,-6],{ label:districts[j][1] }));
  L.note('Each discovered ring joins the same save file. The doors still use the world map unlocks.',[4,3,1],{title:'Clock network'});
  L.note('Two relics and the shrine open the inner court. Change the Needs field to try a different route.',[0,3,70],{title:'Three-part seal'});
  L.note('The boss name and its seal must match. Leave Drop Star off so the exit hall remains part of the route.',[0,4,120],{title:'Keeper'});

  for(let z=10;z<end;z+=20) {
    const depth = z === 110 || z === 130 || z === 150 || z === 170 ? 4 : 6;
    const offset = z===110 || z===150 ? -1 : z===130 || z===170 ? 1 : 0;
    slab(0,z+offset,5,depth,1,1,trim,'checker');
  }
  room('Split Pin',0,20);
  room('Second Hand',0,40);
  room('Return Spring',0,60);
  room('The Inner Court',0,80);
  room('Watch Post',0,100);
  room(keeper + ' Hall',0,120,18);
  room('Hour Strike',0,140);
  sign(-2,16,'Both arms hold parts of the lock. Follow the bright bridges back here.');
  add('mv_save_station',4,40,{name:'Second Hand'},1,180);
  if(i>=3) add('mv_save_station',-4,104,{name:'Watch Post'},1,180);
  else L.checkpoint([-4,1,104]);
  for (const z of [20,60]) for (const dir of [-1,1]) {
    const shrine = z===20 && dir===s, key = z===20 ? left : right;
    const gallery = (i===1 || i===3) && shrine;
    const prize = shrine ? 'Move Shrine' : z===60 && dir===s ? 'Reserve Tank' : 'Relic Locker';
    room((dir<0?'West ':'East ') + (z===20?'Escapement':'Gallery'),20*dir,z,0,gallery);
    room(prize + (prize==='Relic Locker' ? z===20?' I':' II':''),40*dir,z,12);
    slab(10*dir,z,6,4,1,1,trim,'checker');
    slab(30.5*dir,z,7,4,1,1,trim,'checker');
    const raised = z===60 && dir!==s;
    for (let k=0;k<3;k++) {
      const high = k===1 ? (raised ? 2.8 : 1.9) : 1;
      const shift = !gallery && i>1 && k===1 ? dir*(i===4 ? 3 : 1.8) : 0;
      slab((15+5*k)*dir,z+shift,4,4,high,high,k===1?trim:base,'dots');
      if(k===1) shard(20*dir,z+shift,high);
    }
    if (shrine) add('mv_ability_shrine',40*dir,z,{ability:skill});
    else if (z===60 && dir===s) {
      if(second) add('mv_ability_shrine',40*dir,z,{ability:second});
      else cell(40*dir,z);
    } else {
      let y=1;
      if(z===20 && i===2) {
        L.add('water',[40*dir,1,z],{scale:[2.75,3.8,2.75]});
        add('mv_undertow',40*dir,z,{width:9,length:9,deep:3.8});
      } else if(z===60 && i===3) {
        add('mv_updraft',36*dir,z,{height:9}); y=7; slab(42*dir,z,5,6,y,6);
      } else if(z===60 && i===4) {
        y=6; slab(42*dir,z,5,6,y,5);
        add('mv_hook_anchor',42*dir,z,{mount:'float',reach:15},7);
      } else if(z===60 && i===0) { y=4.4; slab(42*dir,z,5,6,y,3.4); }
      else if(i===5 || (z===60 && i===1)) {
        add(i===5?'mv_phase_veil':'mv_rush_panel',30*dir,z,{width:5,height:6},1,90);
      }
      add('mv_key_item',42*dir,z,{item:key},y);
    }
    heart(44*dir,z+4);
  }
  seal(30,'ability:'+skill,'Apprentice gate','barrier');
  seal(70,['item:'+left,'item:'+right,'ability:'+skill,...(second?['ability:'+second]:[])].join(' + '),'Inner court');
  if(second) cell(-4,44);
  cell(4,76); cell(-4,84);
  for (let k=0;k<2+i;k++) add('spikes',((k%2)*2-1)*1.6,75+k*1.6);
  sign(3,97,hint);
  for(const dir of [-1,1]) {
    room(dir<0?'Counterweight':'Bell Loft',20*dir,100,12);
    slab(10.5*dir,100,7,3,1,1,trim);
    if(i===dir+1) {
      add('mv_elevator',17*dir,100,{width:3,rise:6},1);
      slab(23*dir,100,5,5,7.4,6.4); shard(23*dir,100,7.4);
    } else {
      for(let k=0;k<3;k++) slab((16+3*k)*dir,100,3,3,2+k,1+k,trim,'checker');
      shard(22*dir,100,4);
    }
  }
  boss(120,keeper,pattern,4+i*2,1+Math.floor(i/2));
  seal(130,'boss:'+keeper,'Keeper seal','seal');
  if(last) {
    room('The Lost Minute',0,160,18);
    room('Daybreak',0,180);
    sign(2,142,'The minute hand pulls you in. Leap the shock rings, then land on its crown.');
    L.checkpoint([0,1,144]);
    boss(160,'Minute Thief','tug_of_war',18,3);
    seal(170,'boss:Minute Thief','Daybreak seal','seal');
    slab(0,190,4,6,1,1,trim);
    room('The Thirteenth Chime',0,200);
    seal(190,'shards:36','The thirteenth chime','barrier');
    sign(-3,184,'Beyond the last door, all 36 shards can tell you where the missing hours went.');
    L.star('crown-thirteenth','The Thirteenth Chime',[0,1,202]);
    L.dialogue('secret',dialogue('Old Grubb: My pocket watch! I buried it here the night my daughter was born.\nOld Grubb: I wanted one more minute to hold her. I never meant to keep the whole city waiting.\nOld Grubb: There. Hear that? Tomorrow.'));
    L.npc('npc_meadow_mole',[0,1,198],'secret',{yaw:180});
  }
  L.goal([last?3:0,1,end]);
  return L.level();
}

export function buildGame({makeGame}) {
  const levels=Object.fromEntries(ids.map((id,i)=>[id,district(i)]));
  const nodes=Object.fromEntries(ids.map((id,i)=>[id,[[.12,.5],[.32,.5],[.56,.17],[.56,.5],[.56,.83],[.86,.5]][i]]));
  const game = makeGame({...meta,author:'Toybox',rev:2,start:ids[0],saveSlots:3,levels,
    worlds:[{id:'city',name:'Under the floorboards',levels:ids,select:'map',chain:false,map:{style:'island',nodes}}],
    unlocks:ids.slice(1).map((target,k)=>({target,needs:{cleared:k===0?ids[0]:k===4?ids.slice(2,5):ids[1]}})),
    titleScreen:{bg:ids[0],logo:meta.title,sub:'The city between seconds',color:0x7a8cff,color2:0xffc61a,particles:'stars'},
    options:{savesWhen:'always',assist:{extraHearts:2,slowClock:true,skipAfter:0}},
    story:{intro:[{who:'Old Grubb',text:'Listen. No ticks. No tocks. Six districts under the floorboards, all stuck at midnight. Bring the keepers to their senses.'}],
      outro:[{who:'Old Grubb',text:'Somewhere upstairs a little bird springs from a wooden door. In the city below, six thousand windows light up for breakfast.'}]},
    credits:{after:ids[5],sections:[{title:'Clock keepers',names:districts.map(d=>d[8]).concat('Minute Thief')}]}
  });
  ids.forEach((id,i)=>{game.levels[id].blurb=districts[i][10]+' Find both relics and defeat '+districts[i][8]+'.';});
  return game;
}
