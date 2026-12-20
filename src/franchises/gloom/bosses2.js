// gloom Wave 4 boss (The Grandfather: the Thirteenth Hour finale) and miniboss (Madame Cobwebb) on the Boss Builder (bossCoreDef, src/parts/kit_combat.js) + six light-and-clock items.
//   The Grandfather (mini-boss, conductor pattern): the mansion clock come alive; every attack lands on its tick (hands sweep the floor
//   as jump beams, chime rings), and it opens up after each loop of the dial.
//   Madame Cobwebb (mini-boss, swarm mother): the chandelier spider matron; spiderlings drop from the ceiling and she lobs silk; her
//   adds are the ammo.
// Items: Candle (you carry a small light until you are hit), Matchbox (relights every light near you), Lantern Oil (the lantern
// shines 60% further for 30 s), Spirit Bell (stops every clockwork ghost near you for 3 s), Clock Key (turns every House Clock
// forward an hour), Raven Feather (the gloom collectible: counter `feathers`).
import * as THREE from 'three';
import { bossCoreDef } from '../../parts/kit_combat.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { Entity } from '../../play/Entity.js';
import { GL, gk, emis, candle, batWings } from './models.js';
import { carryCandle, setLightsNear, lightState } from './light.js';

const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
function grandfatherMesh(part,kit,wood=GL.woodDark){
  const F=gk(kit),g=kit.group();
  g.add(F.panel(2.2,5.2,1.3,wood,.1));
  const roof=at(kit.cone(1.4,.9,F.m(GL.wood),4),0,5.2);roof.rotation.y=Math.PI/4;g.add(roof);
  const face=at(kit.cyl(.85,.85,.1,F.m(GL.bone),28),0,4.1,.66);
  face.rotation.x=Math.PI/2;g.add(face);
  g.add(at(kit.torus(.89,.055,F.m(GL.gold)),0,3.155,.76));
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const t=kit.box(.07,.14,.035,F.m(GL.deep));
    t.position.set(Math.sin(a)*.63,4.1+Math.cos(a)*.63,.77);t.rotation.z=-a;g.add(t);
  }
  const eyes=F.eyes('angry');eyes.scale.setScalar(.9);eyes.position.set(0,4.26,.83);g.add(eyes);
  const hand=at(kit.group(),0,4.1,.816);g.add(hand);
  hand.add(kit.box(.068,.63,.038,F.m(GL.deep)));
  hand.add(at(kit.cone(.09,.17,F.m(GL.deep),4),0,.55));
  g.add(at(kit.sphere(.09,F.m(GL.gold)),0,4.01,.85));
  // The case opens from its hinge. The bob and its rod share the high pivot.
  g.add(at(kit.box(1.78,2.76,.07,F.m(GL.deep)),0,.27,.67));
  const pend=at(kit.group(),0,2.99,.775);g.add(pend);
  pend.add(at(kit.box(.075,2.1,.035,F.m(GL.gold)),0,-2.1));
  const brass=at(kit.cyl(.34,.34,.085,F.m(GL.gold),18),0,-2.04,0);
  brass.rotation.x=Math.PI/2;pend.add(brass);
  const jewel=at(kit.sphere(.13,emis(F,GL.flame,1)),0,-2.17,.08);pend.add(jewel);
  const door=at(kit.group(),-.94,.24,1.01);g.add(door);
  for(const x of [.07,1.81])door.add(at(kit.box(.14,2.86,.10,F.m(GL.wood)),x,0));
  for(const y of [0,2.72])door.add(at(kit.box(1.88,.14,.10,F.m(GL.wood)),.94,y));
  door.add(at(kit.box(1.6,2.58,.014,kit.mat(0x8bc5ea,{transparent:true,opacity:.18,depthWrite:false})),.94,.14));
  door.add(at(kit.sphere(.08,F.m(GL.gold)),1.75,1.24,.07));
  const arms=[];
  for(const side of [-1,1]){
    const arm=at(kit.group(),side*1.1,4,0);g.add(arm);
    arm.add(at(kit.box(.3,1.8,.3,F.m(GL.wood)),0,-1.8));
    arm.add(at(kit.sphere(.25,F.m(GL.gold)),0,-2.05));arms.push({arm,side});
    g.add(at(kit.box(.5,.4,.9,F.m(wood)),side*.6,0,.1));
  }
  g.userData.poseBoss=({clock,tick,wind,strike,open,step,speed,phase})=>{
    pend.rotation.z=Math.cos(clock*2*Math.PI)*(.22+.035*phase)*(1-open*.78);
    hand.rotation.z=-Math.floor(clock*2)*Math.PI/6+.07*tick;
    door.rotation.y=-1.88*open;
    jewel.scale.setScalar(1+.35*tick+.42*open);
    for(const {arm,side} of arms){
      arm.rotation.x=-wind*1.08+strike*.31+.18*speed*side*Math.sin(step);
      arm.rotation.z=side*(.34+.47*wind-.22*open);
    }
  };
  return g;
}
function spidersLegs(kit,g,color,shin=color){
  const legs=[];
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const spread=(i-1.5)*.67;
    const leg=at(kit.group(),side*.58,2.02,spread*.77);
    const knee=new THREE.Vector3(side*1.03,.38,spread*.41);
    const foot=new THREE.Vector3(side*1.56,-2.02,spread*.92);
    function segment(a,b,r,s,mat){
      const vector=b.clone().sub(a);
      const limb=kit.cyl(s,r,vector.length(),mat,6);
      limb.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vector.normalize());
      limb.position.copy(a);leg.add(limb);
    }
    segment(new THREE.Vector3(),knee,.09,.105,color);
    segment(knee,foot,.095,.022,shin);
    leg.add(at(kit.sphere(.125,kit.mat(GL.gold,{emissive:GL.gold,emissiveIntensity:.236})),
      knee.x,knee.y-.125,knee.z));
    g.add(leg);legs.push({leg,side,i});
  }
  return ({step,speed,wind,t,open,strike})=>{
    for(const {leg,side,i} of legs){
      const wave=step+i*Math.PI+(side>0?0:Math.PI);
      const front=i===3?1:0;
      leg.rotation.x=.19*speed*Math.cos(wave)+.05*Math.sin(t*2+i)+front*.42*wind;
      leg.rotation.z=side*(.11*speed*Math.max(0,Math.sin(wave))+.58*front*wind-.06*open);
    }
    g.scale.y=1-.08*wind+.04*strike-.08*open;
  };
}
function spiderling(kit,role){
  if(role!=='swarm')return;
  const F=gk(kit),root=kit.group(),g=kit.group();root.add(g);
  g.scale.x=g.scale.z=.185;g.position.y=0;
  g.add(at(kit.blob(1.12,F.m(GL.deep),undefined,1,.95,1.28),0,1.14));
  for(const side of [-1,1])g.add(at(kit.sphere(.22,emis(F,GL.red,1)),side*.4,2,1.12));
  const move=spidersLegs(kit,g,F.m(GL.plum));
  root.userData.poseBoss=p=>{move(p);g.scale.y*=.185};
  g.scale.y=.185;
  return root;
}
function cobwebbMesh(part,kit,silk=GL.deep){
  const F=gk(kit),g=kit.group();
  const velvet=F.m(silk,{emissive:GL.plum,emissiveIntensity:.16});
  g.add(at(kit.blob(1.2,velvet,undefined,1,.8,1.3),0,1.4));
  g.add(at(kit.blob(.7,F.m(GL.plum),undefined,1,.9,1),0,2.2,1.1));
  const stockings=F.m(GL.violet,{emissive:GL.lilac,emissiveIntensity:.196});
  const gait=spidersLegs(kit,g,velvet,stockings);
  const eyes=F.eyes('glow');eyes.scale.setScalar(1.374);eyes.position.set(0,2.843,1.781);g.add(eyes);
  for(const sx of [-1,1])g.add(at(kit.sphere(.12,emis(F,GL.red,1)),sx*.45,2.75,1.55));
  const hat=at(kit.group(),.12,3.28,.95);g.add(hat);
  hat.add(kit.cone(.35,.7,F.m(GL.violet),10));hat.add(kit.cyl(.5,.5,.06,F.m(GL.violet),14));
  hat.add(at(kit.cyl(.32,.34,.095,F.m(GL.gold),12),0,.08));
  for(const side of [-1,1]){
    const fang=at(kit.cone(.083,.223,emis(F,GL.bone,.375),6),side*.143,2.596,1.672,Math.PI);
    g.add(fang);
  }
  const lace=at(kit.torus(.694,.062,kit.mat(0xeee8ff)),0,2.297,1.03);
  lace.geometry.translate(0,-.756,0);
  lace.rotation.x=Math.PI/2;g.add(lace);
  g.userData.poseBoss=p=>{
    gait(p);
    hat.rotation.z=-.28-.14*p.strike+.09*Math.cos(p.step)*p.speed;
    eyes.scale.y=1.374-.45*p.wind+.22*p.strike;
  };
  return g;
}
export const grandfatherDef = bossCoreDef({ id: 'gloom_the_grandfather', label: 'The Grandfather', franchise: 'gloom', tags: ['gloom', 'spooky', 'boss', 'clock', 'rhythm', 'final boss'], pattern: 'conductor', modules: 'sweep_beam, floor_wave, slam_ring',
  phases: 3, hp: 24, size: 2, color: 0x3a2a26, name: 'The Grandfather', subtitle: 'Every tick an attack: jump the sweeping hands', arena: 12, sizeBox: [3.6, 6, 1.6], buildMesh: grandfatherMesh, meshScale:.76, bodyHeight:3.83,
  description: 'Boss (the Thirteenth Hour finale): the mansion\'s grandfather clock, awake and furious. Every attack lands on its tick: the hour hand sweeps the floor (jump it), chimes roll out in rings, and it stamps the floor. After each loop of the dial its case swings open: hit the pendulum. Drops a Goal Star.' });
export const cobwebbDef = bossCoreDef({ id: 'gloom_madame_cobwebb', label: 'Madame Cobwebb', franchise: 'gloom', tags: ['gloom', 'spooky', 'miniboss', 'spider', 'chandelier'], pattern: 'swarm_mother', modules: 'summon_adds, ceiling_drop, bullet_fan',
  phases: 2, hp: 16, size: 2, color: 0x241638, name: 'Madame Cobwebb', subtitle: 'The chandelier matron: her spiderlings are your ammo', arena: 12, sizeBox: [4, 3.4, 4], buildMesh: cobwebbMesh, meshScale:.81, bodyHeight:2.77,buildMinion:spiderling,
  description: 'Mini-boss: the chandelier spider matron in her lace collar and hat. She drops from the ceiling, lobs fans of silk and lowers spiderlings on threads: stomp the spiderlings and throw them back at her. Drops a Goal Star.' });
export const BOSSES2 = [grandfatherDef, cobwebbDef];

// ------------------------------------------------------------------ items
const spinWrap = (kit, child, y = 0.5) => { const s = kit.group(child); s.name = 'spin'; s.position.y = y; return kit.group(s); };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
class Pick extends Collectible { constructor(part, ctx, fn, y = 0.5) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.1, radius: 0.55, centerY: y }); this.fn = fn; } onCollect(ctx) { this.fn(ctx, this); } }
class BellEcho extends Entity { constructor(part, ctx) { super(part, ctx); this.left = 3; this.held = []; } update(dt) { if ((this.left -= dt) > 0) return; for (const e of this.held) { try { e.onRuleAction?.('motionStart'); } catch (er) {} } this.held = []; try { this.ctx.despawn?.(this); } catch (e) {} } }
const item = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, props: {}, franchise: 'gloom', w4: true, size: [0.9, 1.1, 0.9], ...o, tags: ['gloom', 'spooky', ...(o.tags || [])], colliders: () => [sensorCyl(0.5, 1.1)], create: (part, ctx) => new Pick(part, ctx, o.onCollect) });
export const ITEMS2 = [
  item({ id: 'gloom_carry_candle', label: 'Candle', tags: ['candle', 'light', 'carry'], description: 'Pick it up and you carry a small light (3 m) for 90 s: Dark Floors firm up under you and Shylights freeze. It goes out the moment you are hit, or in a Snuff Draft',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.2, 0.22, 0.06, F.m(GL.gold), 12)); g.add(at(candle(kit, F, 0.4, 0.08), 0, 0.05)); return spinWrap(kit, g, 0.35); },
    onCollect: (ctx, it) => { carryCandle(ctx, 90, 3.2); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: p, pitch: 1.2 }); burst(ctx, 'sparkle', p, { count: 10, color: GL.flame }); toast(ctx, 'You carry a candle: do not get hit!'); } }),
  item({ id: 'gloom_matchbox', label: 'Matchbox', tags: ['match', 'light', 'relight'], description: 'Strike a match: every candle, lamp and hearth within 10 m lights up at once (Moon Window shutters stay as they are)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.roundedBox(0.5, 0.18, 0.32, 0.03, F.m(GL.red))); g.add(at(kit.box(0.5, 0.02, 0.2, F.m(0xe8d0a0)), 0, 0.18)); g.add(at(kit.box(0.04, 0.04, 0.35, F.m(0xe8d0a0)), 0.12, 0.2, 0.05)); g.add(at(kit.sphere(0.04, F.m(GL.red)), 0.12, 0.2, 0.22)); return spinWrap(kit, g, 0.4); },
    onCollect: (ctx, it) => { const w = toWorld(it, 0, 0.6, 0); const n = setLightsNear(ctx, w, 10, true); sound(ctx, 'pop', { pos: w, pitch: 1.5 }); burst(ctx, 'ring', w, { size: 4, color: GL.flame }); toast(ctx, n ? `Matchbox: ${n} light${n > 1 ? 's' : ''} relit` : 'Matchbox: nothing to light here'); } }),
  item({ id: 'gloom_lantern_oil', label: 'Lantern Oil', tags: ['oil', 'lantern', 'light', 'buff'], description: 'A flask of whale-free lantern oil: for 30 s the Gloom Lantern shines 60% further',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.blob(0.25, kit.mat(0xffd27a, { transparent: true, opacity: 0.8, emissive: 0xffa020, emissiveIntensity: 0.5 }), undefined, 1, 1.1, 1)); g.add(at(kit.cyl(0.07, 0.09, 0.2, F.m(GL.woodDark), 8), 0, 0.5)); return spinWrap(kit, g, 0.4); },
    onCollect: (ctx, it) => { lightState(ctx).oilUntil = (ctx.time ?? 0) + 30; const w = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: w }); burst(ctx, 'sparkle', w, { count: 10, color: 0xffd27a }); toast(ctx, 'Lantern Oil: your lantern shines further for 30 s'); } }),
  item({ id: 'gloom_spirit_bell', label: 'Spirit Bell', tags: ['bell', 'pause', 'clockwork', 'ghost'], description: 'Ring it: every gloom clockwork ghost within 14 m stops dead for 3 s (processions, chandeliers, waltzers, wardens...)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.12, 0.3, 0.4, F.m(GL.gold), 14)); g.add(at(kit.sphere(0.13, F.m(GL.gold)), 0, 0.33)); g.add(at(kit.box(0.04, 0.2, 0.04, F.m(GL.woodDark)), 0, 0.55)); return spinWrap(kit, g, 0.35); },
    onCollect: (ctx, it) => { const w = toWorld(it, 0, 0.6, 0); const hit = [];
      for (const e of ctx.entities || []) { if (!e?.isClockwork || e.dead || !String(e.part?.type || '').startsWith('gloom_') || e.pos.distanceTo(w) > 14) continue; try { if (e.onRuleAction?.('motionStop')) hit.push(e); } catch (er) {} }
      sound(ctx, 'bell', { pos: w, pitch: 1.3 }); burst(ctx, 'ring', w, { size: 8, color: GL.gold }); toast(ctx, hit.length ? 'The Spirit Bell rings: the ghosts stand still' : 'The Spirit Bell rings');
      if (hit.length) { const echo = ctx.spawn?.('gloom_bell_echo', { pos: [w.x, w.y, w.z], props: {} }); if (echo) echo.held = hit; } } }),
  item({ id: 'gloom_clock_key', label: 'Clock Key', tags: ['clock', 'key', 'hour', 'time'], description: 'A winding key: turns every House Clock in the level forward one hour (stairs, doors and ghosts on the hour channel flip)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(at(kit.torus(0.18, 0.05, F.m(GL.gold)), 0, 0.2)); g.add(at(kit.box(0.08, 0.45, 0.08, F.m(GL.gold)), 0, -0.25)); g.add(at(kit.box(0.2, 0.08, 0.08, F.m(GL.gold)), 0.08, -0.22)); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { let n = 0; for (const e of ctx.entities || []) if (e?.part?.type === 'gloom_house_clock' && e.advance) { e.advance(1); n++; } const w = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: w }); burst(ctx, 'sparkle', w, { count: 12, color: GL.gold }); toast(ctx, n ? 'Clock Key: the house clock jumps an hour' : 'Clock Key (no House Clock here)'); } }),
  item({ id: 'gloom_raven_feather', label: 'Raven Feather', tags: ['feather', 'collect', 'collectible'], description: 'A glossy raven feather: the Gloomwick collectible (counts for "collect" objectives and adds 1 to the rule counter feathers)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); const v = kit.blob(0.12, F.m(0x2a2240, { emissive: 0x4a3a7a, emissiveIntensity: 0.4 }), undefined, 0.6, 3.2, 0.2); v.rotation.z = 0.4; g.add(v); g.add(at(kit.box(0.02, 0.5, 0.02, F.m(GL.bone)), 0.05, -0.15)); return spinWrap(kit, g, 0.5); },
    onCollect: (ctx, it) => { try { ctx.rules?.vars?.add?.('feathers', 1); } catch (e) {} report(ctx, 'gloom_raven_feather'); const w = toWorld(it, 0, 0.6, 0); sound(ctx, 'coin', { pos: w, pitch: 0.8 }); burst(ctx, 'sparkle', w, { count: 8, color: GL.lilac }); } }),
  // hidden helper: the Spirit Bell's echo starts the stopped clockwork again after 3 s, then leaves
  { id: 'gloom_bell_echo', category: 'items', hidden: true, franchise: 'gloom', label: 'Spirit Bell echo', tags: ['gloom', 'helper'], size: [0.5, 0.5, 0.5], scaleMode: 'none', props: {}, colliders: () => [],
    buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new BellEcho(part, ctx) },
];

