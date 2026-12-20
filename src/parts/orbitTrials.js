// Editable arenas. All interactions use ordinary parts, signals and level settings.
export const trials=[
 ['dune_sphinx_of_riddles','The Three Seals','moon','Read the riddle, stand on its glyph and fire while the Sphinx reels.'],
 ['dune_dune_leviathan','The Last Reservoir','column','Find three bullseyes near the supply crates. Hit one, turn back and shoot the stranded rider.'],
 ['dune_sundial_sentinel','Chasing Noon','moon','Jump the gold rings. Fire when the sun reaches the glyph.'],
 ['carni_carousel_cavalry','The Last Roundabout','moon','Jump the charge. Shoot the dizzy horses, then fire at the exposed hub.'],
 ['carni_maestro_metronome','Brass Orbit','column','Jump the baton. Press Interact at the lit gong on the downbeat. Follow the lights. Fire during the stun.'],
 ['carni_ringmaster_overwind','After Midnight','column','Jump the clock hand. Dodge the act, then fire when the Ringmaster winds down. Follow him between rings.'],
 ['meadow_boss_strawgantua','The Harvest Crown','moon','Leap over the shock wave. Use the stone steps to reach the crown or aim high.'],
 ['stomp_boss_gridlock','Rush Hour','column','Break all three signal boxes. Fire at the giant before the lights come back.'],
 ['stomp_boss_mega_mungo','King of the Hill','moon','Take the high ground and aim for the crown. Circle back for ammunition.'],
 ['star_hollow_moon','Craterfall','column','Move off the dark marks before impact. Jump onto the rocks for a clear shot at the top.'],
 ['volt_midnight_express','Last Train Home','moon','Break the couplings and unload on the engine. Watch for extra couplings after each phase.'],
 ['cloud_headmaster_nimbostratus','Flight School','moon','Jump through five rings in order. Light all four beacons against the wind. Then duel your examiner.'],
 ['tide_drowned_dreadnought','High Water','column','Climb the pillars or aim high. Move clear of falling rocks and jump the waves.'],
 ['dune_pharaoh_solstice','The Longest Day','moon','Keep moving during the solar sweep. Use the prism to break his shield and press the attack.'],
 ['stomp_titan_bot_five','Break Formation','column','Dodge the fists and fire while the vents are open. Watch for the split at half health.'],
 ['crumb_head_chef','Double Oven','moon','Shoot each mitt while it rests. Daze both together to bring the chef down. Jump the rolling pin.'],
 ['cloud_admiral_cumulo','Board the Anvilhead','column','Target the four engines under the airship. When it sinks, take on the Admiral.'],
 ['volt_overlord_mainframe','Power Spiral','moon','Climb the neon ledges or aim up at the nodes. Destroy each set and hit the core before it reboots.'],
 ['champ_unbeaten_mascot','Return Match','moon','Face the purple orb and swing just before it reaches you. Close in and hit the mascot while the shield is down.'],
 ['gulch_iron_baron','Brass Sunset','column','Use rockets to chip the armour, sidestep the charge and jump the steam rings.'], 
 ['star_vanguard_walker','The Brass Giant','column','Leap over the orange shock rings. Fire rockets at the cockpit and sidestep the plasma fan.'],
 ['tide_maelstrom_kraken','Ink Tide','moon','Keep clear of the tentacles. Blast the armoured mantle with rockets and jump the ink.'],
 ['frost_grandmother_glacier','Spring Thaw','moon','Fire the Ember Lantern at the four glowing joints. Jump the ice rings and keep moving during the storm.'],
 ['fern_grumblejaw','Thunder Run','column','Sidestep each charge and fire rockets between leaps. Stay clear of the landing.'],
 ['star_admiral_quasar','The Last Shuttle','moon','Dodge the beam. Focus the prism on the Admiral when he lands and follow the escape ship.'],
 ['fold_great_unraveller','The Fourth Fold','column','Watch for four shapes. Aim the prism when the dragon lands, the tiger tires and the crane perches.']
];
export function trialLevel(type,shape){
 const [,name,defaultShape]=trials.find(t=>t[0]===type),moon=(shape||defaultShape)==='moon';
 const parts=[],r=16;
 function add(type,pos,props={},scale=[1,1,1],yaw=0){
  parts.push({type,id:'trial'+parts.length,pos,props,scale,yaw,rot:0});
 }
 const encounters={
  star_vanguard_walker:['star_rocket_pod',{drop:'goal_star'}],
  tide_maelstrom_kraken:['star_rocket_pod',{}],
  frost_grandmother_glacier:['frost_ember_lantern',{}],
  fern_grumblejaw:['star_rocket_pod',{}],
  star_admiral_quasar:['gallery_prism',{}],
  fold_great_unraveller:['gallery_prism',{arena:6}]
 };
 if(encounters[type]){
  const [gear,props]=encounters[type];
  const arena=trialLevel('dune_pharaoh_solstice',moon?'moon':'column');
  arena.name=name;
  arena.settings.sky=type.startsWith('star_')?'space':type.startsWith('fold_')?'sunset':'day';
  // The forward supply box obscures the target in first person. Split
  // the opening lane between ammo on one side and healing on the other.
  for(const p of arena.parts){
   if(!['watch_supplies','heart'].includes(p.type)||p.pos[2]<=0||Math.abs(p.pos[1])>.01)continue;
   const side=p.type==='heart'?-2.15:2.45;
   if(moon)p.pos[0]=Math.sqrt(p.pos[0]**2-side**2);
   p.pos[1]=side;
  }
  arena.parts.find(p=>p.type==='gear_gallery_prism').type='gear_'+gear;
  const boss=arena.parts.find(p=>p.type==='dune_pharaoh_solstice');
  boss.type=type;boss.props=props;
  arena.ext.view.injury=type!=='fold_great_unraveller';
  return arena;
 }
 if(['cloud_headmaster_nimbostratus','tide_drowned_dreadnought','dune_pharaoh_solstice','stomp_titan_bot_five','crumb_head_chef','cloud_admiral_cumulo','volt_overlord_mainframe','champ_unbeaten_mascot','gulch_iron_baron'].includes(type)){
  const bat=type==='champ_unbeaten_mascot',baron=type==='gulch_iron_baron';
  const start=[r+.1,0,0],a=type==='cloud_admiral_cumulo'?.65:bat||baron?.29:.43;
  const solar=type==='dune_pharaoh_solstice',tower=type==='volt_overlord_mainframe',injury=type==='cloud_admiral_cumulo'||bat||baron||solar||tower||type==='crumb_head_chef';
  add('start',start);
  add(bat?'gear_champ_baseball_bat':baron?'gear_star_rocket_pod':solar||tower?'gear_gallery_prism':'gear_gallery_six',start.slice());
  // The spiral rises 12.1 m from its tangent plane. Leave room above
  // its outer corner for a held bounce, including high-altitude fade.
  // Keep this local to the starter. A maker's field still ends where set.
  if(moon)add('gravity_planet',[0,-r,0],tower?{enemies:true,reach:22}:{enemies:true},[2,2,2]);
  else add('cylinder',[0,-r,0],{wrapGravity:true,wrapEnemies:true,...(tower?{wrapReach:22}:{})},[16,16,16]);
  const ship=type==='cloud_admiral_cumulo',orbit=ship?r+4:r;
  add(type,[orbit*Math.cos(a),0,orbit*Math.sin(a)],{dropStar:true,loot:'goal_star',...(tower?{catwalkWidth:3.2}:{})},[1,1,1],ship?90:0);
  for(const [n,d,h] of [[6,tower?7:5,.3],[12,8,.2]])for(let j=0;j<n;j++){
   const y=d*Math.sin(j*2*Math.PI/n),z=d*Math.cos(j*2*Math.PI/n);
   const pos=[Math.sqrt((r+h)**2-z*z-(moon?y*y:0)),y,z];
   if(n===6)add('watch_supplies',pos,{heal:true,clips:3,reset:tower?2:4},tower?[2,2,2]:[1.35,1.35,1.35]);
   else add('heart',pos);
  }
  return {name,version:1,settings:{killY:-60},ext:{view:{preset:'first',injury,recovery:2}},parts};
 }
 const at=(a,h=.1)=>[(r+h)*Math.cos(a),0,(r+h)*Math.sin(a)];
 const giant=['meadow_boss_strawgantua','stomp_boss_gridlock','stomp_boss_mega_mungo','star_hollow_moon','volt_midnight_express'].includes(type);
 const clock=type.includes('ringmaster');
 const ride=type.includes('carousel'),maestro=type.includes('maestro'),worm=type.includes('leviathan'),dial=type.includes('sundial');
 const start=at(type==='volt_midnight_express'?.86:.43);
 add('start',start,{},[1,1,1],worm?0:giant&&moon?Math.round(180-Math.atan2(start[2],start[0])*180/Math.PI):180);
 add(giant?'gear_gallery_six':ride||clock&&!moon?'gear_gallery_carbine':'gear_gallery_pump',start);
 // The Sentinel stands 6 m tall. Give a player above its head room for
 // the Pump's airborne shot as well as a normal jump. Brass Orbit
 // also needs room for a full running triple jump between gongs.
 if(moon)add('gravity_planet',[0,-r,0],dial?{enemies:true,reach:12}:{enemies:true},[2,2,2]);
 else add('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true,...(dial||type==='carni_maestro_metronome'?{wrapReach:12}:{})},[16,16,16]);
 add(type,[r,0,0],giant?{dropStar:true}:clock?{ringGap:8,loot:'goal_star'}:ride?{charge:4,loot:'goal_star'}:maestro?{arena:8,gongs:3}:{channel:'victory',loot:'goal_star'});
 if(worm)for(let j=-1;j<=1;j++){
  const target=at(.76+j*.29,.3);target[1]=j*2.4;
  add('watch_relay',target,{output:['A','B','C'][j+1],reset:16});
 }
 for(let j=0;j<4;j++){
  const a=(j+.5)*Math.PI/2;
  const pos=[r,Math.sin(a)*6,Math.cos(a)*6];
  if(moon){const k=(r+.35)/Math.hypot(...pos);pos.forEach((x,i)=>pos[i]=x*k)}
  else {const k=(r+.35)/Math.hypot(r,pos[2]);pos[0]*=k;pos[2]*=k}
  add('watch_supplies',pos,{heal:true,reset:clock||giant?4:6,clips:3},clock||giant?[1.35,1.35,1.35]:[1,1,1]);
 }
 if(giant)for(let j=0;j<8;j++){
  const a=j*Math.PI/4,y=7*Math.cos(a),z=7*Math.sin(a);
  add('heart',[Math.sqrt((r+.2)**2-z*z-(moon?y*y:0)),y,z]);
 }
 if((clock||giant)&&!moon)for(const y of [-8,-4,0,4,8])add('heart',[16.2,y,1]);
 return {name,version:1,settings:{sky:maestro?'neon':worm?'sunset':'day',killY:-60,...(dial?{clock:{start:13,speed:28}}:{})},ext:{view:{preset:'first'}},parts};
}
