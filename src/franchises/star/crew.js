// Starhopper Squadron: the station crew (6 townsfolk for the RPG layer; their branching talks live in the Dead Reckoning showcase
// as level.ext.dialogues trees, their quick lines below use the {Choice>channel>reply} syntax so they also work on their own),
// and two Boss Builder bosses (src/parts/kit_combat.js boss_core: pattern + attack modules + phases) in Starhopper colours.
import { defineNPC } from '../../systems/npc.js';
import { bossCoreDef } from '../../parts/kit_combat.js';
import { ball, cylC, torusC } from '../../parts/enemies_models.js';
import { CYAN, ORANGE, NAVY, HULL, at, glowMat } from './models.js';

const SK = [0xffd9b3, 0xe8b48a, 0xc68a5e, 0x8d5a3a];
const NPC = (id, label, look, o) => defineNPC({ id: 'npc_star_' + id, franchise: 'star', label, look: { fr: 'star', ...look }, tags: ['star', 'space', 'crew', ...(o.tags || [])], ...o });
export const CREW = [
  NPC('wrenna', 'Mechanic Wrenna', { shape: 'stout', body: 'accent', legs: 'navy', sleeves: 'navy', accent: 'glow', hat: 'bandana', hatC: 'navy', extras: ['apron', 'belt'], apron: 0x1f2a5c, beltC: 'metal', hair: 0xff8a1f, prop: 'wrench', skin: SK[1] },
    { idle: 'tap', voice: { pitch: 0.95, rate: 1.1 }, bark: 'Who pulled the hangar fuses?!', tags: ['mechanic', 'quest'],
      lines: 'Hangar\'s dark. Somebody walked off with my fuse cells.|Find them and slot them back? {On it>A>You\'re a star. Sockets glow orange when they want a cell.}{Later}' }),
  NPC('pip', 'Cadet Pip', { shape: 'bean', h: 1.15, body: 'hull', legs: 'navy', sleeves: 'accent', accent: 'accent', hat: 'helmet', hatC: 'hull', hatC2: 'glow', extras: ['collar'], hair: 0x3a2a24, skin: SK[2] },
    { idle: 'hop', height: 1.15, voice: { pitch: 1.5, rate: 1.25 }, bark: 'Flight exam tomorrow!', tags: ['cadet', 'kid', 'quest'],
      lines: 'I have my pod docking exam and I keep bonking the pad.|Will you show me how? {Watch this>B>Whoa! Gentle thrust, then coast. Got it!}{No time}' }),
  NPC('odo', 'Quartermaster Odo', { shape: 'robot', body: 'navy', legs: 'navy', accent: 'accent', headC: 'hull', hands: 'metal', extras: ['antenna', 'glow_core'], prop: 'clipboard' },
    { idle: 'sway', voice: { pitch: 0.75, rate: 0.95 }, bark: 'Inventory discrepancy detected.', tags: ['robot', 'shop', 'quest'],
      lines: 'THREE CARGO PODS: UNACCOUNTED FOR. LAST SEEN: DRIFTING.|The tug can tow them home. {I\'ll tow them>C>CONFIRMED. Tug Pollux Jr. is on pad two.}{Not my job}' }),
  NPC('lumen', 'Dr. Lumen', { shape: 'tall', body: 0xf4f8ff, legs: 'navy', sleeves: 0xf4f8ff, accent: 'glow', extras: ['glasses', 'collar'], hair: 0xc8c8d8, prop: 'lantern', skin: SK[0] },
    { idle: 'sway', voice: { pitch: 1.0, rate: 0.9 }, bark: 'Fascinating... it glows!', tags: ['scientist', 'botanist', 'quest'],
      lines: 'The drifting water blobs have fish in them. FISH. In SPACE.|Could you catch me a Comet Guppy? {Of course>D>Splendid! Swim into a blob and look for the sparkly one.}{Fish are slippery}' }),
  NPC('vey', 'Captain Vey', { shape: 'bean', body: 'navy', legs: 'navy', sleeves: 'navy', accent: 'accent', hat: 'cap', hatC: 'navy', extras: ['belt', 'shoulder', 'collar'], beltC: 'accent', hair: 0x2a2a3a, skin: SK[3] },
    { idle: 'bob', voice: { pitch: 0.85 }, bark: 'Eyes on the derelict, cadet.', tags: ['captain', 'quest'],
      lines: 'The old freighter out there still has its black box.|It\'s breached: mind your oxygen. {Ready>E>Bring it back and we\'ll know where it was headed.}{Not yet}' }),
  NPC('scrap', 'Scrap the Salvage Bot', { shape: 'robot', h: 1.0, body: 0x8d9ab0, legs: 0x5a6478, accent: 'accent', headC: 0x8d9ab0, extras: ['antenna'], prop: 'none' },
    { idle: 'float', height: 1.0, voice: { pitch: 1.7, rate: 1.4 }, bark: 'Beep! Shiny?', wander: 5, tags: ['robot', 'salvage', 'trader'],
      lines: 'BEEP. Trade shiny for shinier?|{Show me>>Scrap whirrs happily and shows you a bent spoon. It is very proud of it.}{Bye, Scrap}' }),
];

// ------------------------------------------------------------------ Boss Builder bosses
// A station's armoured eye. The three satellites appear while shield_orbit
// is actually blocking, sharing that attack's radius, phase and clock.
function haloMesh(part,kit,color){
  const s=Math.max(1,Math.min(4,Number(part.props.size)||2.4));
  const root=kit.group(),model=kit.group(),accent=color??CYAN;
  model.scale.setScalar(s);root.add(model);
  const body=at(kit.group(),0,.542);
  model.add(body);
  body.add(ball(kit,.396,HULL));
  body.add(at(cylC(kit,.289,.306,.152,NAVY,18),0,0,.327,Math.PI/2));
  body.add(at(torusC(kit,.246,.022,glowMat(kit,accent)),0,0,.408));
  const iris=at(ball(kit,.161,glowMat(kit,accent)),0,0,.377);
  const pupil=at(ball(kit,.105,NAVY),0,0,.443);
  body.add(iris,pupil,at(ball(kit,.037,HULL),-.046,.041,.534));
  for(const side of [-1,1]){
    body.add(at(kit.box(.241,.035,.046,NAVY),side*.131,.146,.437,0,0,side*.274));
    body.add(at(kit.roundedBox(.181,.286,.211,.041,ORANGE),side*.378,-.152));
    body.add(at(kit.box(.065,.153,.094,glowMat(kit,accent)),side*.414,-.092,.096));
  }
  const halo=at(kit.group(),0,.503,0);
  halo.add(torusC(kit,.333,.031,glowMat(kit,accent)));
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    halo.add(at(kit.box(.059,i%3?.054:.089,.069,i%3?NAVY:ORANGE),
      Math.sin(a)*.397,Math.cos(a)*.397,0,0,0,-a));
  }
  halo.rotation.x=Math.PI/2;body.add(halo);
  const ring=at(kit.group(),0,.69,0);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3;
    const orb=at(kit.group(),Math.cos(a)*(.55+.9/s),0,Math.sin(a)*(.55+.9/s));
    orb.add(ball(kit,.089,HULL),torusC(kit,.119,.018,glowMat(kit,accent)));
    orb.rotation.y=-a;ring.add(orb);
  }
  ring.visible=false;model.add(ring);
  root.userData.poseBoss=({t,tick,wind,strike,guard,open},e)=>{
    ring.visible=guard;
    ring.rotation.y=-3*t-(e.yaw||0);
    body.position.y=.549+.046*Math.sin(t*3.2)-.091*open;
    halo.rotation.z=t*1.61+wind;
    halo.rotation.x=Math.PI/2-.273*open;
    halo.position.y=.485+tick*.054+.094*wind;
    iris.scale.setScalar(1+.412*wind);
    iris.material.emissiveIntensity=.839+tick+wind;
    pupil.scale.setScalar(1-.563*wind+.264*strike);
  };
  return root;
}

// Crater lips are tangent to the rock. A glowing vent sits on the crown
// where the player can land, with a matching miniature for the summons.
function satellite(kit,scale,color,small){
  const V=kit.THREE.Vector3;
  const root=kit.group(),model=kit.group();
  model.scale.setScalar(scale);root.add(model);
  const rock=at(kit.group(),0,.514);
  const lava=glowMat(kit,ORANGE,1.26),slate=0x555370;
  const sphere=ball(kit,.519,color,undefined,small?12:22);
  rock.add(sphere);model.add(rock);
  const craters=[
    [-.61,.49,.63,.099],[.85,-.215,.48,.083],[-.931,-.196,.33,.066],
    [.574,.621,.55,.049],[.778,.615,-.28,.115],[-.23,.418,-.88,.157],
    [-.88,-.34,-.4,.118],[.416,-.49,-.76,.079],[-.44,-.79,.421,.051],
  ];
  for(const [x,y,z,r] of small?craters.slice(0,2):craters){
    const n=new V(x,y,z).normalize(),rim=kit.group();
    rim.position.copy(n).multiplyScalar(.506-r*r*.53);
    rim.quaternion.setFromUnitVectors(new V(0,1,0),n);
    rim.add(at(torusC(kit,r,.016,color,undefined,small?8:12),0,.016,0,Math.PI/2));
    rim.add(at(cylC(kit,r*.92,r*.73,.022,slate,12),0,.01));
    rock.add(rim);
  }
  for(const side of [-1,1]){
    const socket=at(ball(kit,.121,slate,undefined,12),side*.164,.033,.453);
    socket.scale.set(1,1.23,.491);
    rock.add(socket);
    const eye=at(ball(kit,.077,lava,undefined,10),side*.164,.033,.487);
    eye.scale.set(.731,1,.487);rock.add(eye);
    rock.add(at(kit.box(.239,.048,.065,NAVY),side*.177,.143,.453,0,0,side*.311));
  }
  const mouth=at(kit.blob(.187,slate,undefined,1,.29,.246),0,-.222,.462);
  rock.add(mouth);
  const lip=at(kit.group(),0,.479);
  lip.add(cylC(kit,.184,.247,.133,slate,12));
  lip.add(at(torusC(kit,.175,.027,lava,undefined,14),0,.062,0,Math.PI/2));
  const core=at(ball(kit,.149,lava,undefined,12),0,.056,0);
  core.scale.y=.526;lip.add(core);
  if(!small)rock.add(lip);
  root.userData.poseBoss=({t,wind,strike,open,speed,step,phase})=>{
    rock.position.y=.523+.041*speed*Math.abs(Math.sin(step))+.073*wind;
    rock.rotation.z=.074*speed*Math.sin(step)+.118*open;
    mouth.scale.y=1+wind*1.146+strike*.651;
    core.scale.y=.392+.547*wind+.097*phase+.066*Math.cos(t*5);
    lip.position.y=.483+.04*strike;
  };
  return root;
}
const moonMesh=(part,kit,color)=>satellite(kit,Math.max(1,Math.min(4,Number(part.props.size)||3.6)),color??0x9a96a8,false);
const moonlet=(kit,role)=>role==='fodder'?satellite(kit,.913,0x9a96a8,true):null;
function bossFrom(id,label,description,preset,o={}){
  const d=bossCoreDef({...preset,id:'star_'+id,label,description,franchise:'star',tier:3,sizeBox:o.size,
    buildMesh:o.mini?haloMesh:moonMesh,buildMinion:o.mini?undefined:moonlet});
  // Keep the Starhopper defaults on live part records, as in older levels.
  return {...d,tags:['star','space','boss',...(o.mini?['miniboss']:[]),...(o.tags||[])],
    create:(part,ctx)=>d.create({...part,props:{...preset,...part.props}},ctx)};
}
export const BOSSES = [
  bossFrom('warden_halo', 'Warden Halo (mini-boss)', 'Mini-boss of the ring stations: a sentinel that sweeps a hard-light beam and spins shield orbs to the station beat. Jump the sweep, learn the rhythm, punish the opening after each loop',
    { name: 'Warden Halo', pattern: 'conductor', modules: 'sweep_beam, shield_orbit, floor_wave', phases: 1, hp: 14, size: 2.4, color: '#39e6ff', arena: 14 }, { mini: true, tags: ['ring', 'sentinel', 'rhythm'] }),
  bossFrom('hollow_moon', 'The Hollow Moon (boss)', 'Boss: a living moon. It rains meteors from above, slams shockwave rings and calls swarms of moonlets; its weak point is on top, so climb the pillars its slams raise and stomp it. Three phases',
    { name: 'The Hollow Moon', pattern: 'climb_giant', modules: 'ceiling_drop, slam_ring, summon_adds, lob_barrage', phases: 3, hp: 30, size: 3.6, color: '#9a96a8', arena: 18 }, { size: [4, 4.2, 4], tags: ['moon', 'giant', 'planetoid'] }),
].filter(Boolean);
