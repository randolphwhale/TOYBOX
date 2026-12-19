// Six aisles grouped by the kind of input each game asks for.
import { goals } from '../../ui/arcade/prizes.js';
import { LevelBuilder } from '../_shared/build.js';
import { showcaseLevel } from '../_shared/showcase.js';

export const meta = { id:'tb-arcade', title:'The Arcade Shelf' };
// Key, source board, plaque, mission, time medal in seconds.
const games = [
  ['lantern','Lanterntail Run','Lanterntail','Run along two lanes. Change lanes before the path ends.',90],
  ['keep','Hollowbell Keep','Hollowbell','Read the rooms from above. Find the keys and reach the star.',180],
  ['doors','The Twelve Doors','Twelve Doors','Work out where each block belongs. Undo when a corner traps you.',420],
  ['light','Lightworks Yard','Lightworks','Align the mirrors so the beam reaches the receiver.',150],
  ['siege','Pebble Ring Siege','Siege','Defend the core through two minutes of enemy waves.',130],
  ['rush','Goal Rush','Goal Rush','Find a bank shot off a bumper. Score ten before time runs out.',65],
  ['bash','Bumper Bash','Bumper Bash','Keep your combo alive for 90 seconds and score at least 180.',100],
  ['market','Berry Market','Berry Market','Pick up the berries and sell them. Invest in upgrades to reach 500.',175],
  ['pong',null,'Table Tennis','Beat all three rivals, leave each result screen with Esc and collect the star by the bleachers.',230],
  ['volley','Net Sports Park','Volley','Win the volleyball match. Reach the high returns with a jump.',130],
  ['soccer','Match Day: 3v3 Soccer Showdown','Three a Side','Pass around the defence and finish with more goals than the blue team.',140],
  ['stadium','Decathlon Stadium','Decathlon','Stand on the golden pad and earn a medal across ten events.',550],
  ['bowl','Lanes, Strokes and Frames','Ten Frames','Finish ten frames on either lane. Try for a clean card.',230],
  ['golf','Lanes, Strokes and Frames','Nine Greens','Complete all nine greens. Check the slopes before putting.',410],
  ['flight','Starport: Dogfight Run','Starport','Fly the slalom, take down eight raiders and dock at the station.',280],
  ['party','Party Pack: The Party Cup','Party Cup','Talk to the host and win an eight-round party cup.',420],
  ['pals','Clover Route: a Pet Battle Adventure','Clover Route','Choose a companion, train in the grass and defeat the route rival.',420],
  ['cards','Shelf Scuffle Club','Card Club','Build a deck and win at the club tables.',430],
  ['combo','Style Showcase: Combo Carnival','Combo Carnival','Keep your moves varied as you work your way to the goal.',90],
  ['suits','Suit Up Park','Suit Up','Try different suits to reach the goal at the end of the park.',130],
  ['laser','Laser Lab','Laser Lab','Read the beam rhythm, then dash from one safe pad to the next.',35],
  ['saw','Saw Sprint','Saw Sprint','Time each crossing. A short pause can save a full retry.',42],
  ['boss','Boss Rush','Boss Rush','Survive the entire boss parade. Take a breather at the checkpoint.',700],
  ['final','Beat Street','Encore','Earn six stars anywhere on the shelf, then take the final rhythm run.',36],
];
const colours = ['#7965ef','#1cabc2','#fa638e','#eb9441','#45b379','#ba63cd'];
const cabinets = Object.entries(goals);
const ladder = [
  ['Sunny','easy','allround',3,'slow','Stay near the centre. Let the ball bounce before you return it.'],
  ['Moss','medium','defender',5,'slow','Change direction to get past a patient defender.'],
  ['Ember','medium','attacker',7,'normal','Block hard drives and smash the high returns.'],
];
function tableHall() {
  const b = new LevelBuilder('Table Tennis',{sky:'sunset'});
  b.block('block',0,0,1,20,13,1,{props:{color:'#4c3967',pattern:'checker'}});
  b.start([-12,1,-4.8]);
  const wins = ladder.map((_,i)=>({channel:'ABC'[i]}));
  for(const [i,[name,difficulty,personality,target,pace,tip]] of ladder.entries()) {
    const x=12*(i-1), channel=wins[i].channel;
    b.add('volley_net',[x,1,0],{props:{sport:'tabletennis'}});
    b.add('volley_controller',[x-3.6,1,-6.7],{yaw:180,props:{
      sport:'tabletennis',minigame:true,difficulty,personality,target,pace,
      hint:i===0?'on':'auto',bestOf:'1',winLevel:false,winChannel:channel,
    }});
    b.add('volley_rival',[x,1.15,4.1],{yaw:180,props:{team:'rival',name,num:i+1,skill:i+2}});
    b.add('champ_bleachers',[x,1,9.2],{yaw:180});
    b.sign((i+1)+' · '+name+' to '+target+'. '+tip,[x+3,1,-6.8],{yaw:180});
    b.add('fun_confetti_cannon',[x+3.6,1,5],{props:{channel}});
    b.rule({on:'channelOn',channel},{do:'appear',group:'trophy'},{if:wins,once:true,name:'Complete the ladder at '+name});
    b.rule({on:'channelOn',channel},{do:'appear',group:'flag'+i},{once:true,name:'Raise the winner light at '+name});
    b.add('lamp_post',[x-3.9,1,4.8],{hidden:true,group:'flag'+i});
  }
  b.sign('Win at each table. Esc returns you to the hall. Collect the star in front of the middle bleachers.',[0,1,-9],{yaw:180});
  b.add('goal_star',[0,2.2,6.5],{hidden:true,group:'trophy'});
  return b.level();
}
function lobby() {
  const b = new LevelBuilder('Neon Concourse',{sky:'night'});
  b.start([0,1,21],{yaw:180});
  b.block('block',0,0,1,21,28,1,{props:{pattern:'checker',color:'#434576'}});
  for(const [i,[key,,label]] of games.entries()) {
    const aisle=i>>2, side=aisle%2?1:-1;
    const z=16-Math.floor(aisle/2)*17-(i%4)*4;
    const x=18*side;
    b.door(key,[x,1,z],{yaw:-90*side,label});
    b.block('block',x+2*side,z,5.8,0.5,2,4.8,{props:{color:colours[aisle],pattern:'dots'}});
  }
  for(const [i,[id,[,target]]] of cabinets.entries()) {
    const x=(i%2?1:-1)*5,z=14-9*Math.floor(i/2);
    const channel='ABCDEFGH'[i];
    b.add('fun_arcade_'+id,[x,1,z],{props:{target,channel,medals:true}});
    b.add('fun_confetti_cannon',[x,1,z-2],{props:{channel}});
    b.rule({on:'channelOn',channel},{do:'toast',text:'Cabinet target reached! Your best score is saved after the round.'},{name:'Prize lights '+channel});
  }
  b.add('fun_arcade_multi',[0,1,14],{props:{prizeDesk:true}});
  b.block('block',0,12.6,4.4,1.5,0.25,3.4,{props:{pattern:'dots',color:'#ffb735'}});
  b.sign('Prize Desk · One ticket for bronze, two for silver, three for gold. Only your best medal counts.',[2,1,14]);
  for(const x of [-11,11]) for(const z of [20,1,-16,-24]) b.add('lamp_post',[x,1,z]);
  b.sign('Play the cabinets in the centre. The side doors lead to 24 challenges. Six stars open Encore.',[2,1,18]);
  b.sign('Try the two new machines at the far end. Guide the kite through gates or swap bins to sort parcels.',[-2,1,18]);
  b.note('Move a door and its back panel together. Labels, clear times and stars come from the linked level.',[16,2,16],{title:'Door row'});
  b.note('Each cabinet has a target and a dedicated channel. The channel can trigger a maker rule or any connected toy.',[5,3,14],{title:'Winning a round'});
  return b.level();
}
// The editor opens these notes on an independent copy after a clear.
const workshops = {
  lantern:['vw_layer_door','Move the lane door back along the landing. Test whether the player has room to stop before changing lanes.'],
  keep:['key','Place the key behind a guard. Check that the route to the key does not cross its own locked door.'],
  doors:['pz_crate','Move a crate one square off its direct route to a tile. Leave enough space to stand behind it.'],
  light:['pz_mirror','Rotate a mirror one step. Trace the new beam, then move a second mirror to send it back to the receiver.'],
  siege:['md_spawner','Move a spawner behind a pillar. Check how much cover both the core and the attackers get.'],
  rush:['md_bumper_scorer','Slide a bumper across the shooting lane. Try to keep one direct shot and one bank shot open.'],
  bash:['md_capture_point','Move the scoring area closer to a bumper. Play one round and compare how often you lose a combo.'],
  market:['md_seller','Bring the selling station closer to the berries. Time one round trip before adjusting upgrade costs.'],
  pong:['volley_controller','Select the umpire chair and change the rival style to Trickster. Keep the winning channel so all three lights still unlock the star.'],
  volley:['volley_controller','Find the volleyball umpire chair and set a new points target. Switch on auto-swing to try a beginner match.'],
  soccer:['match_player','Move a forward nearer the wing. Keep them inside the field and check whether the opening pass still reaches them.'],
  stadium:['ath_hurdle_lane','Move the hurdle lane beside the sprint lane. Allow space for the run-out beyond the last hurdle.'],
  bowl:['bowl_lane','Duplicate a lane, move it onto clear floor and try a first frame there. Check that your throw starts on the correct lane.'],
  golf:['mg_bumper','Move the bumper off the straight shot. Use a test putt to judge how close it can sit to the hole.'],
  flight:['dogfight_slalom_gate','Raise a gate and fly through it. Leave enough distance to pitch down before the next one.'],
  party:['party_host','Set the host to three rounds. Check the results after a short cup before building a longer party.'],
  pals:['bt_zone','Move an encounter patch off the main path. Walk through it, then check the safe route back to the healer.'],
  cards:['card_table','Place the table beside the binder. Confirm that each prompt can be reached separately.'],
  combo:['style_hoop','Move the hoop over the trampoline. Test the jump before adding an enemy to the landing.'],
  suits:['suit_gecko','Move the gecko pickup away from the wall. Check that the player can still suit up before climbing.'],
  laser:['ch_laser','Move a beam farther from its neighbour. Leave enough standing room for a player to wait for the next opening.'],
  saw:['ch_groove_saw','Place the saw across the route. Watch a full cycle to check that its endpoints leave a safe waiting spot.'],
  boss:['wave_spawn_point','Move one spawn point to the far side of the arena. Keep the arrival clear of walls and the checkpoint.'],
  final:['ch_beat_conductor','Change the tempo of the conductor. Play the first sequence to check the jumps still fit the beat.'],
};
function tune(l,id) {
  const parts=t=>l.parts.filter(p=>p.type===t);
  // Preserve the playing side of narrow sideline rails at the editor minimum.
  for (const p of parts('block')) for (const axis of [0,2]) {
    if (p.scale[axis] >= .25) continue;
    if (id==='soccer') p.pos[axis]+=Math.sign(p.pos[axis])*(.25-p.scale[axis]);
    p.scale[axis]=.25;
  }
  if (id==='volley') {
    const j=1;
    parts('volley_controller').forEach((p,i)=>{ p.props.winLevel=i===j; });
    const [x,,z]=parts('volley_net')[j].pos;
    parts('start')[0].pos=[x,1,z-12];
    l.settings.objectives=[];
  }
  if (id==='bowl'||id==='golf') {
    l.settings.objectives=l.settings.objectives.filter(o=>o.type===(id==='bowl'?'bowling':'golf'));
    if(id==='bowl') parts('start')[0].pos=[-24,1,-22];
  }
  if (id==='party') Object.assign(parts('party_host')[0].props,{rounds:8,roundTime:35});
  if (id==='stadium') parts('decathlon_controller')[0].props.winLevel=true;
}
export async function buildGame({makeGame}) {
  const levels={shelf:lobby()};
  for (const [id,name,label,mission] of games) {
    const l=id==='pong'?tableHall():await showcaseLevel(name);
    tune(l,id);
    l.name=label;
    const spawn=l.parts.find(p=>p.type==='start');
    const [type,lesson]=workshops[id];
    const feature=l.parts.find(p=>p.type===type && (id!=='volley'||p.props.winLevel)) || spawn;
    (l.ext??={}).editor={...l.ext?.editor,starter:id,notes:[
      {id:'first',title:'Player brief',at:spawn.pos,text:mission},
      {id:'maker',title:'Edit '+label,at:feature.pos,text:lesson},
    ]};
    levels[id]=l;
  }
  const game=makeGame({...meta,rev:3,author:'Toybox',levels,saveSlots:3,
    worlds:[{id:'arcade',name:'Neon Concourse',hub:'shelf',levels:games.map(row=>row[0]),select:'hub'}],
    unlocks:[{target:'final',needs:{stars:6}}],
    credits:{after:'final',sections:[{title:'Encore',names:['Thanks for playing!','Come back and beat your best times.']}]},
  });
  for(const [id,,,mission,gold] of games) {
    const e=game.levels[id]; e.blurb=mission;
    e.medals={gold,silver:Math.ceil(gold*1.5),bronze:gold*3};
  }
  return game;
}

