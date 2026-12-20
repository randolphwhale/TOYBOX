// tide Wave 4 bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and the defeat
// channel. Sub-file of the franchise index (kit_combat is an app-chunk file, not a pack).
//   MB Bosun Barnaby "Two-Anchors" (mini-boss, tug_of_war): swings an anchor on each arm, reels you in with the chains, then slams.
//      Pull-and-launch breaks his poise; he opens after each slam.
//   B  The Drowned Dreadnought (boss, climb_giant, 3 phases): a barnacled ghost warship risen from the deep. Jump its bow waves, dodge
//      the lobbed ghost-shot and falling rigging, climb the masts its slams raise and stomp the ghost-lamp on its deck.
//      (rising_tide was the first pick, but its flood patches outlive the boss: hook request in HOOKS3 "Wave 4 requests")
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, T, anchor, barrel, cannonBarrel, tricorn, plankDeck, shellFan } from './models.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function barnabyMesh(part,kit,shirt=C.stripe) {
  const F = T(kit); const g = kit.group();
  for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.2, 0.24, 0.8, C.ink, 8), sx * 0.35, 0)); g.add(at(kit.roundedBox(0.36, 0.2, 0.5, 0.06, C.ironDark), sx * 0.35, 0, 0.08)); }
  g.add(at(kit.blob(0.9, shirt, undefined, 1.1, 1, 0.9), 0, 0.7)); // barrel chest
  for(let i=0;i<3;i++){
    const r=.86-Math.abs(i-1)*.08;
    const stripe=kit.torus(r,.05,C.foam);stripe.geometry.translate(0,-r-.05,0);
    stripe.scale.set(1.12,1,1);stripe.rotation.x=Math.PI/2;
    stripe.position.y=1.22+i*.35;g.add(stripe);
  }
  g.add(at(kit.box(1.5, 0.16, 0.9, C.darkwood), 0, 0.85)); g.add(at(kit.box(0.24, 0.2, 0.05, C.gold), 0, 0.83, 0.46));
  g.add(at(kit.sphere(.48,C.skin),0,2.35));
  g.add(at(kit.blob(.405,C.beard,undefined,1.22,.785,.85),0,2.161,.249));
  const eyes=F.eyes('angry');eyes.position.set(0,2.856,.45);eyes.scale.setScalar(.996);g.add(eyes);
  g.add(at(kit.blob(.119,C.skin,undefined,1.36,1,1.2),0,2.611,.5));
  for(const side of [-1,1]){
    g.add(at(kit.blob(.123,C.beard,undefined,1.5,.77,1),side*.166,2.512,.563,0,0,side*.125));
  }
  g.add(at(tricorn(kit,2.175,C.ink),0,3.084));
  const arms=[];
  for(const side of [-1,1]){
    const arm=at(kit.group(),side*.9,2.2,0);g.add(arm);
    arm.add(at(kit.sphere(.32,C.skin),0,-.32));
    arm.add(at(kit.cyl(.2,.26,.78,C.skin,8),0,-.78));
    arm.add(at(kit.sphere(.245,C.skin),0,-1));
    arm.add(at(kit.cyl(.249,.247,.136,C.gold,9),0,-.74));
    const chain=at(kit.group(),0,-.78,.04);arm.add(chain);
    for(let i=0;i<5;i++)chain.add(at(kit.torus(.08,.025,0x8496b1),0,-.16-i*.145,0,0,i%2?Math.PI/2:0));
    const iron=anchor(kit,.45,0x8299b3);iron.position.y=-1.386;chain.add(iron);
    arm.rotation.z=side*.55;chain.rotation.z=-arm.rotation.z;
    arms.push({arm,chain,side});
  }
  g.userData.poseBoss=({step,speed,t,wind,strike,open,id},boss)=>{
    const pull=boss.suck?Math.min(1,boss.suck.t):0;
    const toss=id==='lob_barrage'?.8*strike:0;
    for(const {arm,chain,side} of arms){
      const swing=.26*speed*Math.sin(step)*side;
      arm.rotation.x=-.12+swing-wind*1.1-.9*pull+.14*open;
      arm.rotation.z=side*(.55+.47*wind+.16*strike);
      chain.rotation.z=-arm.rotation.z;
      chain.rotation.x=-arm.rotation.x+.18*Math.sin(3*t+side)-1.14*pull-toss;
    }
  };
  return g;
}
function dreadMesh(part,kit,timber=0x2e3a3a){
  const F=T(kit),g=kit.group(),ghost=F.glowStrip?0x7ff0d4:C.ghost;
  const hull=kit.roundedBox(3.6,1.94,4.82,.52,timber);
  hull.position.z=-.22;g.add(hull);
  // A forward ram with its keel at the waterline, not a rotated cone
  // below the ground. Keep the lantern within the vulnerable deck area.
  const bow=kit.cone(1.35,1.55,timber,4);
  bow.geometry.rotateY(Math.PI/4);bow.rotation.x=Math.PI/2;
  bow.position.set(0,1,1.65);g.add(bow);
  g.add(at(plankDeck(kit,3.42,4.6,.16),0,1.94,-.23));
  for(let i=0;i<9;i++){
    const side=i%2?1:-1;
    g.add(at(kit.blob(.18,i%3?0x9aa69a:0xc8d0b8,undefined,1,.6,1),side*1.74,.34+(i%3)*.36,-2+i*.49));
  }
  const guns=[];
  for(const side of [-1,1])for(const z of [-1.68,-.18,1.32]){
    const c=cannonBarrel(kit,.73,.18);c.rotation.y=side*Math.PI/2;
    c.position.set(side*1.78,1.21,z);g.add(c);
    const fire=at(kit.sphere(.14,ghost,{emissive:ghost,emissiveIntensity:1.5}),side*2.52,1.07,z);
    g.add(fire);guns.push({c,fire,side,z});
  }
  // A squared-off, tattered sail behind the lamp. The gaps are real.
  g.add(at(kit.cyl(.13,.17,3.22,C.darkwood,8),0,2.1,-1.08));
  g.add(at(kit.box(3.44,.13,.13,C.darkwood),0,4.89,-1.08));
  const sails=[];
  for(let i=0;i<7;i++){
    const cloth=kit.box(.45,1.28+(i%3)*.28,.054,0x4a5a58);
    cloth.geometry.translate(0,-1.28-(i%3)*.28,0);
    cloth.position.set((i-3)*.47,4.93,-1.03);g.add(cloth);sails.push(cloth);
  }
  g.add(at(kit.box(3.28,1.08,1.16,0x2a3434),0,2.1,-1.89));
  for(const x of [-1,0,1])g.add(at(kit.box(.46,.35,.05,ghost,{emissive:ghost,emissiveIntensity:1.2}),x,2.62,-1.29));
  for(let i=0;i<3;i++)g.add(at(shellFan(kit,.34,0x6a7a72),i-1,2.14,-2.37));
  g.add(at(barrel(kit,.32,.76),1.13,2.1,1.07));
  const stand=at(kit.group(),0,2.1,.64);g.add(stand);
  stand.add(kit.cyl(.44,.59,.88,C.darkwood,10));
  stand.add(at(kit.cyl(.68,.63,.13,C.gold,12),0,.82));
  const lamp=at(kit.group(),0,.96,0);lamp.name='weak';stand.add(lamp);
  const light=kit.sphere(.62,ghost,{emissive:ghost,emissiveIntensity:1.1});lamp.add(light);
  const eyes=F.eyes('angry');eyes.position.set(0,.67,.592);eyes.scale.setScalar(1.24);lamp.add(eyes);
  lamp.add(at(tricorn(kit,2.612,0x2d3c43),0,1.072));
  const ring=kit.torus(.74,.044,C.gold);ring.geometry.translate(0,-.784,0);
  ring.rotation.x=Math.PI/2;ring.position.y=.179;lamp.add(ring);
  g.userData.poseBoss=({t,open,wind,strike,id})=>{
    lamp.position.y=.96+.12*Math.sin(t*3)+.18*open;
    ring.rotation.z=t*1.7;
    ring.rotation.y=.25*Math.sin(t*2);
    light.material.emissiveIntensity=.6+open*.85+.16*Math.sin(t*5);
    for(const {c,fire,side,z} of guns){
      const recoil=id==='lob_barrage'?strike:0;
      c.position.x=side*(1.78-.27*recoil);
      fire.scale.setScalar(.6+recoil*1.25+.14*Math.cos(t*6+z)+.35*wind);
    }
    sails.forEach((cloth,i)=>{cloth.rotation.x=.12+.18*wind+.09*Math.sin(3*t+i*.46)});
  };
  return g;
}

export const barnabyDef = bossCoreDef({ id: 'tide_bosun_barnaby', label: 'Bosun Barnaby "Two-Anchors"', franchise: 'tide', tags: ['tide', 'pirate', 'sea', 'miniboss', 'anchor', 'brute'],
  pattern: 'tug_of_war', modules: 'suction_bite, wind_push, slam_ring, lob_barrage', phases: 1, hp: 16, size: 1.8, color: 0x2a7f9e, name: 'Bosun Barnaby "Two-Anchors"',
  subtitle: 'He reels you in on his anchor chains: break free, then hit him after the slam', arena: 13, sizeBox: [3, 3.2, 1.6], buildMesh: barnabyMesh, meshScale:.83, bodyHeight:2.6,
  description: 'Mini-boss: the Brinebeard bosun swings an anchor on each fist. He hauls you in on the chains and slams the deck; run against the pull, launch him off balance and strike while he heaves the anchors back. Drops a Goal Star.' });
export const dreadDef = bossCoreDef({ id: 'tide_drowned_dreadnought', label: 'The Drowned Dreadnought', franchise: 'tide', tags: ['tide', 'pirate', 'sea', 'ghost', 'ship', 'giant', 'water'],
  pattern: 'climb_giant', modules: 'floor_wave, lob_barrage, ceiling_drop, slam_ring', phases: 3, hp: 36, size: 3.2, color: 0x2e3a3a, name: 'The Drowned Dreadnought',
  subtitle: 'A ghost warship risen from the deep: climb aboard and stomp its ghost-lamp', arena: 20, sizeBox: [4, 7, 8], buildMesh: dreadMesh, meshScale:.83, bodyHeight:3.76, bodyRadius:1.79,
  description: 'Boss: a barnacled ghost warship risen from the deep. Jump its bow waves, dodge the lobbed ghost-shot and the rigging it drops, climb the masts its slams raise and stomp the ghost-lamp on its deck. Phase changes fire <channel>:2 / :3 (link a Tide Riser to flood the arena). Drops a Goal Star.' });
export const BOSSES2 = [barnabyDef, dreadDef];
