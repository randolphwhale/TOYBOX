// champ Wave 4 bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and the defeat
// channel. Sub-file of the franchise index (kit_combat is an app-chunk file, not a pack). Each one plays a loop the W2 champ bosses do not:
//   MB The Unbeaten Mascot (mini-boss, return_to_sender): a giant foam-headed mascot with a tennis racket. It serves homing balls;
//      only its own balls, batted back, open it up (Coach Klaxon is a jump-the-ring drill, this one is a rally).
//   B  Maestro Riposte, the Fencing Grandmaster (boss, duelist, 3 phases): a towering fencer whose guard parries button-mashing.
//      Bait its lunge (charge_lane) and bind (grab_throw), sidestep the blade sweep, and strike in the opening after each miss.
//      (The Grand Champion is a multi-event gauntlet; this is a read-the-tell duel.)
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, F, ballMesh } from './models.js';
import { jock } from './clockwork.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function mascotMesh(part,kit,jersey=C.purple) {
  const f = F(kit); const g = kit.group();
  for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.32, 0.36, 0.9, jersey, 10), sx * 0.45, 0)); g.add(at(kit.roundedBox(0.7, 0.3, 1.0, 0.12, C.chalk), sx * 0.45, 0, 0.15)); }
  g.add(at(kit.blob(1.0, jersey, undefined, 1.05, 1.0, 0.9), 0, 0.85)); // fuzzy body
  g.add(at(kit.blob(0.6, C.yellow, undefined, 1, 1.1, 0.5), 0, 1.25, 0.78)); // belly patch
  const num = kit.roundedBox(0.5, 0.5, 0.06, 0.05, C.chalk); g.add(at(num, 0, 1.52, 1.035)); g.add(at(kit.box(0.1, 0.36, 0.07, C.navy), 0, 1.59, 1.09)); // "1"
  const head = kit.group(); head.position.y = 2.6; g.add(head);
  head.add(at(kit.sphere(0.95, C.purple), 0, 0)); head.add(at(kit.blob(0.55, C.chalk, undefined, 1.2, 0.8, 0.7), 0, 0.15, 0.6));
  const e=f.eyes('angry');e.scale.setScalar(1.38);e.position.set(0,1.052,.906);head.add(e);
  for(const side of [-1,1]){
    head.add(at(kit.cone(.297,.68,C.purple,8),side*.556,1.476,0,0,0,-side*.47));
    head.add(at(kit.cone(.174,.455,C.pink,6),side*.56,1.514,.126,0,0,-side*.47));
  }
  head.add(at(kit.cyl(.84,.915,.181,C.gold,20),0,1.315));
  head.add(at(kit.blob(.155,C.navy,undefined,1.22,.87,.84),0,.666,.99));
  head.add(at(kit.blob(.207,C.navy,undefined,1.37,.596,.38),0,.33,.955));
  head.add(at(kit.blob(.157,C.chalk,undefined,1.37,.44,.38),0,.437,.994));
  for(const side of [-1,1]){
    g.add(at(kit.cyl(.225,.193,.858,jersey,10),side*1.265,1.276,.075,0,0,side*.556));
    g.add(at(kit.sphere(.213,C.purple),side*1.265,1.063,.075));
    g.add(at(kit.cyl(.184,.204,.606,C.purple,10),side*1.265,1.276,.075,.203,0,-side*.54));
    g.add(at(kit.sphere(.213,C.chalk),side*1.566,1.59,.206));
  }
  const r = kit.group(); at(r, 1.57, 1.78, 0.2, 0, 0, -0.35); g.add(r);
  r.add(at(kit.cyl(0.07, 0.07, 0.8, C.black, 8), 0, 0)); r.add(at(kit.torus(0.48, 0.06, C.track), 0, 0.8));
  for(let i=-3;i<=3;i++){
    const d=i*.115,span=Math.sqrt(.46*.46-d*d);
    r.add(at(kit.box(.018,span*2,.018,C.net),d,1.34-span,0));
    r.add(at(kit.box(span*2,.018,.018,C.net),0,1.33+d,.008));
  }
  const b = ballMesh(kit, 'tennis', 0.3); b.position.set(-1.55, 1.91, 0.2); g.add(b);
  g.userData.poseBoss=({t,step,speed,wind,strike,open,id})=>{
    const toss=id==='homing_orb'?wind:0;
    const forehand=id==='bullet_fan'||id==='homing_orb';
    const serve=forehand?strike:0;
    head.rotation.z=.045*Math.sin(t*3)+open*.42;
    head.rotation.x=.17*wind+.28*open;
    r.rotation.x=-.95*wind+1.05*serve+.08*Math.sin(step)*speed;
    r.rotation.z=-.35+.5*wind+1.25*serve-.85*open;
    b.position.set(-1.55*(1-toss),1.91+.51*toss+1.25*Math.sin(toss*Math.PI),.2+1.44*toss);
    b.visible=serve<.04;
    g.scale.y=1+.014*Math.sin(t*5)-.08*wind+.065*strike-.08*open;
  };
  return g;
}

function riposteMesh(part,kit,jersey=C.chalk) {
  const g = kit.group();
  const body = jock(kit, 4.6, jersey, C.red, {shorts:C.chalk,shoe:C.black,skin:C.chalk}); g.add(body);
  // A moving mesh guard covers the entire head. The grille, illuminated
  // eye slits and bib share the same point of rotation at the jaw.
  body.getObjectByName('head').visible=false;
  const mask=at(kit.group(),0,4.6*.74+.583,.008);body.add(mask);
  mask.add(at(kit.blob(.678,C.navy,undefined,1,1,.849),0,-.655));
  mask.add(at(kit.roundedBox(1.14,.976,.203,.091,C.black),0,-.465,.5));
  mask.add(at(kit.cyl(.53,.637,.429,C.silver,12),0,-.895));
  for(const side of [-1,1]){
    const slit=kit.box(.299,.108,.031,0x49d8ff,{emissive:0x36d9ff,emissiveIntensity:1.3});
    mask.add(at(slit,side*.237,.013,.616,0,0,side*.245));
  }
  for(let i=-3;i<=3;i++)mask.add(at(kit.box(.023,.953,.026,C.silver),i*.156,-.46,.642));
  for(let j=0;j<6;j++)mask.add(at(kit.box(1.071,.024,.029,C.silver),0,-.421+j*.172,.645));
  // en garde: sabre forward on the right, left hand high behind
  const hand=body.getObjectByName('armR'),free=body.getObjectByName('armL');
  for(const arm of [hand,free])arm.add(at(kit.sphere(.298,jersey),0,-.298));
  hand.rotation.set(-1.05,0,0);free.rotation.set(1.05,0,-.8);
  const blade=kit.group();
  blade.position.y=-4.6*.3;blade.rotation.x=1.31-hand.rotation.x;
  hand.add(blade);
  blade.add(at(kit.cyl(0.32, 0.32, 0.1, C.gold, 16), 0, 0)); blade.add(at(kit.cyl(0.07, 0.07, 0.45, C.black, 8), 0, -0.45));
  blade.add(at(kit.cyl(0.035, 0.02, 3.2, C.silver, 6), 0, 0.1)); blade.add(at(kit.sphere(0.07, C.red), 0, 3.32));
  // piste lights on the belt: red/green scoring lamps
  const lamps=[C.red,C.lime].map((color,i)=>{
    const lamp=at(kit.sphere(.15,color,{emissive:color,emissiveIntensity:1}),i?.37:-.37,1.95,.59);
    body.add(lamp);return lamp;
  });
  // The short strip stays close to the feet on convex surfaces.
  g.add(at(kit.box(2.6,.06,3.8,C.silver),0,0,0));
  for(const z of [-1.5,0,1.5])g.add(at(kit.box(2.6,.02,.08,C.navy),0,.06,z));
  g.userData.poseBoss=({step,speed,wind,strike,open,charge,id},boss)=>{
    const lunge=charge?1:id==='grab_throw'?strike:0;
    hand.rotation.x=-1.05-.48*lunge+.75*wind+.55*open;
    free.rotation.x=.9+.7*wind-.48*open;
    blade.rotation.x=1.31-hand.rotation.x-.71*wind+.25*lunge+.6*open;
    blade.rotation.z=id==='sweep_beam'?1.4*(wind-strike):-.24*wind+.22*strike;
    mask.rotation.x=.07*Math.sin(step)*speed+.19*wind+.42*open;
    body.rotation.y=-.28*wind+.22*lunge;
    for(let i=0;i<2;i++){
      const bright=i===0?boss._cbDef?.guard>0:open>.12;
      lamps[i].scale.setScalar(bright?1.12:.76);
      lamps[i].material.emissiveIntensity=bright?1.45:.06;
    }
  };
  return g;
}

export const mascotDef = bossCoreDef({ id: 'champ_unbeaten_mascot', label: 'The Unbeaten Mascot', franchise: 'champ', tags: ['champ', 'sports', 'miniboss', 'mascot', 'tennis', 'rally'],
  pattern: 'return_to_sender', modules: 'homing_orb, bullet_fan, slam_ring', phases: 1, hp: 14, size: 1.7, color: C.purple, name: 'The Unbeaten Mascot',
  subtitle: 'It has never lost a rally: hit its own serves back at it', arena: 13, sizeBox: [3.2, 3.8, 2], buildMesh: mascotMesh, meshScale:.66, bodyHeight:2.82,
  description: 'Mini-boss: the league mascot with a giant racket. It serves homing balls and sprays volleys; only its own serves, batted, parried or reflected back, knock it open. Jump its belly-flop ring. Drops a Goal Star.' });
export const riposteDef = bossCoreDef({ id: 'champ_maestro_riposte', label: 'Maestro Riposte', franchise: 'champ', tags: ['champ', 'sports', 'boss', 'fencing', 'duel', 'giant'],
  pattern: 'duelist', modules: 'charge_lane, grab_throw, sweep_beam, slam_ring', phases: 3, hp: 30, size: 2.4, color: C.chalk, name: 'Maestro Riposte, Fencing Grandmaster',
  subtitle: 'Its guard parries mashing: bait the lunge, sidestep, then strike the opening', arena: 18, sizeBox: [3, 5.4, 3], buildMesh: riposteMesh, meshScale:.78, bodyHeight:3.55,
  description: 'Boss: a towering fencer. Its guard parries button-mashing; it lunges down a lane, tries to bind you and sweeps its blade. Sidestep a lunge or dodge the bind and it is open: strike then. Faster each phase (phase changes fire <channel>:2 / :3). Drops a Goal Star.' });
export const BOSSES2 = [mascotDef, riposteDef];
