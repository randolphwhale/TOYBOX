// realm Wave 4B bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and defeat
// channel. Sub-file of the franchise index (kit_combat is an app-chunk file, not a pack).
//   MB Gatewarden Brannoc (mini-boss, duelist): the gatehouse captain with a tower shield and a flanged mace. His guard is up from
//      the front; bait his shield-bash charge into a wall or a whiffed mace slam and strike while he staggers.
//   MB The Vault Mimic (mini-boss, shell_game): the treasure vault's guardian splits into three identical chests and shuffles them.
//      Light (a lantern, a Sunburst, a light spell) shows the real one; hitting a fake is shrugged off.
//   B  The Hollow King (boss, conductor, 3 phases): a crowned suit of empty armour on a throne of chains. His dead court still keeps
//      time: every ember wave, bolt fan and sweeping beam lands ON THE BEAT (120 bpm); learn the rhythm, strike the burning helm when
//      he tires. (machine_tender was the first pick, but its support foes outlive the boss: hook request for a 'support def' prop.)
// Wyrm Emberjaw (bosses.js) is the franchise's other full boss.
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, R } from './common.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function brannocMesh(part,kit,color){
  const F=R(kit),g=kit.group(),legs=[],enamel=color??C.red;
  for(const side of [-1,1]){
    const leg=at(kit.group(),side*.38);
    leg.add(at(kit.cyl(.24,.28,.97,C.steelDark,8),0,.134));
    leg.add(at(kit.roundedBox(.52,.245,.77,.079,C.steelDark),0,0,.097));
    leg.add(at(kit.cyl(.268,.261,.123,C.steel,8),0,.437));
    legs.push({leg,side});g.add(leg);
    g.add(at(kit.sphere(.426,C.steel),side*.924,1.733));
  }
  g.add(at(kit.roundedBox(1.5,1.293,1,.25,C.steel),0,1.131));
  g.add(at(kit.box(1.56,.5,1.04,enamel),0,.831));
  g.add(at(kit.box(.296,.297,.062,C.gold),0,1.511,.512,0,0,Math.PI/4));
  const head=at(kit.group(),0,2.28);
  head.add(kit.cyl(.46,.515,.775,C.steel,10));
  head.add(at(kit.box(.798,.2,.096,C.night),0,.243,.464));
  head.add(at(kit.cone(.144,.56,enamel,6),0,.688,-.087,-.31));
  const eyes=at(F.eyes('angry'),0,.35,.52);
  eyes.scale.setScalar(.623);
  head.add(eyes);g.add(head);
  const shield=at(kit.group(),-.769,1.734,.682);
  shield.add(at(kit.roundedBox(1.316,1.929,.187,.097,C.gold),0,-1.077));
  shield.add(at(kit.roundedBox(1.196,1.806,.169,.076,enamel),0,-1.014,.06));
  shield.add(at(kit.box(1.124,.136,.094,C.gold),0,.002,.121));
  shield.add(at(kit.box(.153,1.685,.096,C.gold),0,-.979,.127));
  shield.add(at(kit.sphere(.169,C.steel),0,-.085,.146));
  for(const x of [-.477,.477])for(const y of [-.793,.618])shield.add(at(kit.sphere(.044,C.gold),x,y,.139));
  const hand=at(kit.group(),1.182,1.712,.393,.296);
  hand.add(at(kit.cyl(.081,.075,1.423,C.woodDark,8),0,-.414));
  hand.add(at(kit.sphere(.27,C.steelDark),0,-.219));
  hand.add(at(kit.sphere(.292,C.steelDark),0,.661));
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    hand.add(at(kit.box(.145,.391,.113,C.steel),Math.cos(a)*.275,.737,Math.sin(a)*.275,0,-a));
  }
  g.add(shield,hand);
  g.userData.poseBoss=({t,step,speed,charge,id,wind,strike,open},e)=>{
    const blocked=e.ctx?.combat?.defenceOf?.(e)?.guard>0;
    for(const {leg,side} of legs){
      leg.position.y=.238*speed*Math.max(0,side*Math.sin(step));
      leg.position.z=.251*speed*side*Math.cos(step);
    }
    const bash=id==='charge_lane';
    shield.position.x=-1.096+(blocked?.472:0)+(bash?.37*wind:0);
    shield.position.z=charge?1.174:.682+.242*wind;
    shield.position.y=1.718-.483*open;
    shield.rotation.y=-.17-.684*open;
    shield.rotation.z=.367*open;
    head.rotation.x=.373*open-.111*wind;
    hand.rotation.x=.296+.086*Math.sin(t*3.55)-wind*(bash?.377:1.145)+1.389*strike+open;
  };
  return g;
}

function mimicMesh(part,kit,color){
  const F=R(kit),g=kit.group(),legs=[];
  g.add(at(kit.roundedBox(2.4,.953,1.6,.12,color??C.wood),0,.311));
  const lid=at(kit.group(),0,1.215,-.779,-.484);
  lid.name='lid';
  lid.add(kit.roundedBox(2.394,.544,1.599,.191,C.woodDark).translateZ(.8));
  lid.add(at(kit.box(2.437,.118,.199,C.gold),0,.03,1.5));
  for(const x of [-.893,0,.893]){
    g.add(at(kit.box(.134,.97,1.64,C.gold),x,.31));
    lid.add(at(kit.roundedBox(.13,.556,1.63,.061,C.gold),x,0,.801));
  }
  g.add(at(kit.box(2.355,.056,1.511,C.night),0,1.244));
  for(let i=0;i<7;i++){
    const x=(i-3)*.323;
    lid.add(at(kit.cone(.1,.273,C.bone,5),x,.047,1.509,Math.PI));
    g.add(at(kit.cone(.093,.214,C.bone,5),x,1.281,.647));
  }
  const tongue=at(kit.blob(.398,C.red,undefined,1.629,.361,1.283),0,1.259,.091);
  g.add(tongue);
  g.add(at(kit.roundedBox(.448,.426,.084,.052,C.gold),0,.813,.832));
  g.add(at(kit.cyl(.077,.077,.056,C.night,12),0,1.087,.858,Math.PI/2));
  g.add(at(kit.box(.096,.163,.044,C.night),0,.91,.896));
  const eyes=at(F.eyes('angry'),0,.328,1.632);
  eyes.scale.setScalar(1.295);lid.add(eyes);g.add(lid);
  for(let i=0;i<4;i++){
    g.add(at(kit.cyl(.173,.173,.064,C.gold,10,{emissive:C.gold,emissiveIntensity:.24}),
      (i<2?-1:1)*(.55+i%2*.247),1.41,i%2*.33-.093,Math.PI*.361,i%2*.4));
  }
  for(const side of [-1,1])for(const z of [-.53,.53]){
    const leg=at(kit.cyl(.121,.091,.394,C.woodDark,6),side*1.05,0,z);
    legs.push({leg,side:side*Math.sign(z)});g.add(leg);
  }
  g.userData.poseBoss=({t,step,speed,wind,strike,open})=>{
    for(const {leg,side} of legs)leg.position.y=.096*speed*Math.max(0,side*Math.sin(step));
    lid.rotation.x=-.479+.069*Math.sin(t*4)-.409*wind+.34*strike-.338*open;
    tongue.scale.z=1+wind*.347+.511*open;
    tongue.position.y=1.259+.028*Math.sin(t*9);
  };
  return g;
}

export const brannocDef = bossCoreDef({ id: 'realm_gatewarden_brannoc', label: 'Gatewarden Brannoc', franchise: 'realm', tags: ['realm', 'knight', 'miniboss', 'shield', 'gatehouse'],
  pattern: 'duelist', modules: 'charge_lane, slam_ring, grab_throw', phases: 2, hp: 18, size: 1.7, color: C.red, name: 'Gatewarden Brannoc',
  subtitle: 'His shield is up from the front: bait the bash into a wall, then strike', arena: 14, sizeBox: [2.6, 3.3, 1.8], buildMesh: brannocMesh, meshScale:.84, bodyHeight:2.57,
  description: 'Mini-boss: the gatehouse captain with a tower shield and a flanged mace. Hits from the front clang off his guard. Bait his shield-bash charge into a wall, or dodge a mace slam, and strike while he staggers. At half health he grabs and hurls you more quickly. Drops a Goal Star.' });
export const mimicDef = bossCoreDef({ id: 'realm_vault_mimic', label: 'The Vault Mimic', franchise: 'realm', tags: ['realm', 'chest', 'miniboss', 'treasure', 'dungeon', 'trick'],
  pattern: 'shell_game', modules: 'clone_split, homing_orb, burrow_erupt', phases: 2, hp: 16, size: 1.4, color: C.wood, name: 'The Vault Mimic',
  subtitle: 'Three chests, one is hungry: light shows the real one', arena: 13, sizeBox: [2.4, 2, 1.6], buildMesh: mimicMesh, meshScale:.796, bodyHeight:1.731,
  description: 'Mini-boss: the treasure vault\'s guardian. It splits into three chests and shuffles them, spitting homing coins. Light (a lantern, a light spell) shows which one is real; hits on a fake are shrugged off. Put it behind a Boss Door at the end of a dungeon. Drops a Goal Star.' });
function kingMesh(part,kit,color){
  const g=kit.group(),armour=[],robe=color??C.purple;
  g.add(kit.roundedBox(3.4,.6,2.4,.086,C.stoneDark));
  g.add(at(kit.roundedBox(3,3.387,.49,.144,C.night),0,.563,-1));
  g.add(at(kit.box(1.563,1.937,.127,robe),0,1.176,-.691));
  for(const side of [-1,1]){
    g.add(at(kit.box(.5,1.2,2,C.night),side*1.4,.6));
    g.add(at(kit.sphere(.248,C.gold),side*1.4,1.785,.744));
    const arm=at(kit.group(),side*.983,2.39,-.153);
    arm.add(at(kit.sphere(.458,C.steelDark),0,-.391));
    arm.add(at(kit.cyl(.239,.213,1.197,C.steel,8),0,-.916,.451,-.694));
    arm.add(at(kit.sphere(.282,C.steelDark),0,-1.089,.856));
    arm.add(at(kit.cyl(.298,.298,.072,C.gold,9),0,-.904,.745,-.694));
    g.add(arm);armour.push({arm,side});
    // Hung from the high back, each link passes through its neighbour.
    g.add(at(kit.sphere(.159,C.gold),side*1.338,3.559,-.678));
    for(let i=0;i<9;i++){
      g.add(at(kit.torus(.147,.039,C.steel),side*1.341,3.387-i*.214,-.567,0,(i%2)*Math.PI/2));
    }
  }
  g.add(at(kit.roundedBox(1.585,1.353,.996,.214,C.steelDark),0,1.436,-.1));
  g.add(at(kit.box(1.536,.6,1.064,robe),0,.998,-.084));
  g.add(at(kit.box(.705,.68,.956,robe),0,.611,.37));
  const head=at(kit.group(),0,2.717,-.091);
  head.name='weak';
  head.add(kit.cyl(.5,.555,.818,C.steelDark,10));
  head.add(at(kit.box(.819,.217,.086,C.night),0,.282,.508));
  const slit=at(kit.box(.7,.087,.073,C.ember,{emissive:C.ember,emissiveIntensity:1.16}),0,.361,.576);
  head.add(slit);
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5;
    head.add(at(kit.cone(.128,.392,C.gold,4),Math.cos(a)*.413,.83,Math.sin(a)*.413));
  }
  head.add(at(kit.torus(.48,.066,C.gold),0,.795,-.546,Math.PI/2));
  g.add(head);
  const ash=at(kit.cone(.126,.407,C.flame,6,{emissive:C.flame,emissiveIntensity:1.24}),0,.744);
  head.add(ash);
  g.userData.poseBoss=({tick,clock,wind,strike,open,phase})=>{
    for(const {arm,side} of armour)arm.rotation.x=-.113-.748*wind+.211*tick+.128*side*Math.sin(clock*Math.PI*2);
    head.rotation.x=.502*open-.152*wind+.109*tick;
    head.rotation.z=.07*Math.cos(clock*2*Math.PI);
    slit.material.emissiveIntensity=1.17+tick*1.31+strike;
    ash.scale.y=.96+.16*phase+wind*.651+tick*.367;
    ash.rotation.z=.137*Math.sin(18*clock);
  };
  return g;
}
export const kingDef = bossCoreDef({ id: 'realm_hollow_king', label: 'The Hollow King', franchise: 'realm', tags: ['realm', 'king', 'armour', 'ghost', 'throne', 'dungeon'],
  pattern: 'conductor', modules: 'floor_wave, bullet_fan, sweep_beam, slam_ring', phases: 3, hp: 30, size: 2.2, color: C.purple, name: 'The Hollow King',
  subtitle: 'His dead court keeps time: every blow lands on the beat', arena: 18, sizeBox: [3.4, 4.2, 2.4], buildMesh: kingMesh, meshScale:.855, bodyHeight:3.264,
  description: 'Boss: a crowned suit of empty armour on a throne of chains. His dead court still keeps time: ember waves, bolt fans and sweeping beams all land on the beat (120 bpm). Learn the rhythm, dodge between the beats and strike the burning helm when he tires. Each phase adds waves and bolts to the song. Drops a Goal Star.' });
export const BOSSES2 = [brannocDef, mimicDef, kingDef];
