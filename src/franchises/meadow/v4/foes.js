// meadow Wave 4B: reactive critters with verbs no other world uses (franchises_A.md 0.2: none of the six repeated verbs) and the
// four Boss Builder fights (bossCoreDef from src/parts/kit_combat.js, an app-chunk file: not a pack).
//   Honey Glob       slow sticky blob; stomped, it splats into a honey patch that slows everything on it (a tool as much as a foe)
//   Scarecrow Sentry stands still; its crows are the alarm: when they flap off it lollops after you, then flops and rests
//   Seedspitter Vine potted vine that fires only along its own facing; hit the pot to turn it a quarter (aim it for yourself)
//   Queen Bumblemum (mini-boss, Swarm Mother), Old Rootsnap (mini-boss, Chase), King Wobbleton (boss, Conductor: every move on
//   the beat), Strawgantua (boss, Climb the Giant)
import * as THREE from 'three';
import { EnemyBase } from '../../../parts/enemies_base.js';
import { bossCoreDef } from '../../../parts/kit_combat.js';
import { sensor } from '../../../collision/shapes.js';
import { Entity } from '../../../play/Entity.js';
import { MW, TAU, clamp, n0, CN, at, flower, leafPad, mushroom, eyes, rig, TAGS } from './common.js';

const v1 = new THREE.Vector3();
const E = (o) => ({ category: 'enemies', scaleMode: 'uniform', franchise: 'meadow', tier: 1, emits: ['defeated', 'stomped'], ...o, tags: TAGS('enemy', ...(o.tags || [])) });

// ================================================================== Honey Glob + Honey Patch
function globMesh(kit) { const r = rig(kit, 0.9), I = r.inner; const b = kit.blob(0.55, MW.honey, { transparent: true, opacity: 0.9 }, 1, 0.8, 1); I.add(b); const f = eyes(kit, 0.09, 0.15); f.position.set(0, 0.75, 0.4); I.add(f); I.add(at(kit.blob(0.12, 0xffe9a0, undefined, 1, 0.5, 1), 0.2, 0.75, 0.2)); Object.assign(r, { b, eyes: f }); return r.root; }
class HoneyGlob extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.85 }); this.speed = n0(this.props.speed, 0.9); this.sight = n0(this.props.sight, 7); }
  think(dt) { const d = this.toPlayer(v1); if (d < this.sight && Math.abs(this.playerDY()) < 2) { this.turnToPlayer(2, dt); if (this.ledgeAhead(0.4)) this.stopH(dt); else this.walk(this.speed); } else this.stopH(dt); }
  onTouch(player) { this.hurtPlayer(1, 0.4); if (player?.vel) { player.vel.x *= 0.3; player.vel.z *= 0.3; } }
  onStomp(player, ctx) { this.bouncePlayer(9); const p = this.pos; try { this.ctx.spawn?.('meadow_honey_patch', { pos: [p.x, p.y, p.z], rot: 0, yaw: 0, props: { life: n0(this.props.patch, 8) } }); } catch (e) {} this.sfx('splat', { pitch: 0.8 }); this.onHit({ kind: 'stomp', from: player }, ctx); }
  animate() { this.rig.base.scale.set(1 + Math.sin(this.t * 3) * 0.06, 1 - Math.sin(this.t * 3) * 0.06, 1 + Math.sin(this.t * 3) * 0.06); }
}
class HoneyPatch extends Entity {
  constructor(part, ctx) { super(part, ctx); this.life = n0(part.props?.life, 8); this.t = 0; }
  update(dt) {
    this.t += dt; const p = this.ctx.player; if (this.life > 0 && this.t > this.life) { this.destroy(); return; }
    if (p?.pos && p.grounded && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.4 * this.scale.x && Math.abs(p.pos.y - this.pos.y) < 0.5) { p.vel.x *= 0.82; p.vel.z *= 0.82; }
    if (this.life > 0 && this.life - this.t < 1) this.object3D.visible = Math.floor(this.t * 12) % 2 === 0;
  }
}
// ================================================================== Scarecrow Sentry
function scareMesh(kit) {
  const r = rig(kit, 2.1), I = r.inner; I.add(at(kit.cyl(0.07, 0.07, 0.9, MW.bark, 6), 0, 0, 0));
  I.add(at(kit.roundedBox(0.7, 0.75, 0.4, 0.12, 0x6a8ad8), 0, 0.8, 0)); I.add(at(kit.box(1.8, 0.1, 0.1, MW.bark), 0, 1.4, 0));
  for (const sx of [-1, 1]) I.add(at(kit.blob(0.13, MW.hay, undefined, 1, 1.4, 1), sx * 0.9, 1.3, 0));
  const head = new THREE.Group(); head.position.y = 1.55; I.add(head); head.add(kit.blob(0.3, 0xf2d8a0, undefined, 1, 1.05, 1));
  head.add(at(kit.cyl(0.45, 0.45, 0.04, MW.hay, 16), 0, 0.5, 0)); head.add(at(kit.cyl(0.22, 0.26, 0.28, MW.hay, 12), 0, 0.52, 0));
  const face = eyes(kit, 0.06, 0.1); face.position.set(0, 0.45, 0.27); head.add(face);
  const crows = []; for (const sx of [-1, 1]) { const c = new THREE.Group(); c.position.set(sx * 0.75, 1.45, 0); c.add(kit.blob(0.14, MW.dark, undefined, 1, 0.9, 1.4)); const bk = kit.cone(0.04, 0.12, MW.orange, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.18, 0.2); c.add(bk); I.add(c); crows.push(c); }
  Object.assign(r, { head, crows }); return r.root;
}
class Scarecrow extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 2.0 }); this.sight = n0(this.props.sight, 6); this.runT = n0(this.props.chase, 2.5); this.setState('watch'); this.cro = 1; }
  think(dt) {
    const d = this.toPlayer(v1);
    if (this.state === 'watch') { this.stopH(dt); if (d < this.sight && Math.abs(this.playerDY()) < 2.5) { this.setState('alarm'); this.showAlert(); this.sfx('caw', { pitch: 1.1 }); } return; }
    if (this.state === 'alarm') { this.stopH(dt); this.turnToPlayer(6, dt); this.cro = Math.max(0, 1 - this.stateT * 1.5); if (this.stateT > 0.7) this.setState('hop'); return; }
    if (this.state === 'hop') { this.turnToPlayer(3, dt); if (this.body.grounded) { this.body.vel.y = 6; this.walk(4.5); this.sfx('step_grass', { volume: 0.5 }); } if (this.stateT > this.runT) this.setState('flop'); return; }
    if (this.state === 'flop') { this.stopH(dt, 20); if (this.stateT > 3) { this.setState('home'); } return; }
    if (this.state === 'home') { const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z, dd = Math.hypot(dx, dz); this.cro = Math.min(1, this.cro + dt); if (dd < 0.3) { this.stopH(dt); this.yaw = this.homeYaw; this.setState('watch'); this.cro = 1; } else { this.turnToward(Math.atan2(dx, dz), 5, dt); this.walk(2); } }
  }
  animate() { const r = this.rig; r.crows.forEach((c, i) => { c.visible = this.cro > 0.02; c.position.y = 1.45 + (1 - this.cro) * 3; c.position.x = (i ? 1 : -1) * (0.75 + (1 - this.cro) * 2); }); r.head.rotation.z = this.state === 'flop' ? 0.5 : Math.sin(this.t * 1.3) * 0.05; r.spin.rotation.x = this.state === 'flop' ? 0.25 : 0; }
}
// ================================================================== Seedspitter Vine
function vineMesh(kit) {
  const r = rig(kit, 1.5), I = r.inner; I.add(kit.cyl(0.45, 0.35, 0.55, 0xc8663a, 12)); I.add(at(kit.cyl(0.47, 0.47, 0.1, 0xb85a30, 12), 0, 0.5, 0));
  const head = new THREE.Group(); head.position.y = 1.15; I.add(head); I.add(at(kit.cyl(0.06, 0.08, 0.7, MW.stem, 6), 0, 0.5, 0));
  head.add(at(kit.blob(0.28, MW.leaf, undefined, 1, 0.9, 1.1), 0, -0.25, 0)); const mouth = kit.cyl(0.12, 0.16, 0.25, MW.deep, 10); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 0.02, 0.25); head.add(mouth);
  const f = eyes(kit, 0.06, 0.1); f.position.set(0, 0.28, 0.15); head.add(f);
  for (const sx of [-1, 1]) { const l = leafPad(kit, 0.22, MW.leaf); l.position.set(sx * 0.25, 0.75, 0); l.rotation.z = sx * 0.6; I.add(l); }
  I.add(at(kit.cone(0.08, 0.3, MW.sun, 4), 0, 0.56, 0.48, Math.PI / 2, 0, 0));
  Object.assign(r, { head }); return r.root;
}
class Seedspitter extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.45 }); this.gravity = 0; this.noPhysics = true; this.per = Math.max(0.5, n0(this.props.period, 2)); this.range = n0(this.props.range, 12); this.cool = this.per * 0.5; }
  think(dt) {
    this.cool -= dt; const p = this.plr(); if (!p) return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (this.cool <= 0 && along > 0 && along < this.range && side < 2 && Math.abs(p.pos.y - this.pos.y) < 2.5) { this.cool = this.per; this.poke(0.6); this.sfx('spit', { pitch: 1.3 });
      try { this.ctx.spawn?.('proj_seed', { pos: [this.pos.x + fx * 0.6, this.pos.y + 1.15, this.pos.z + fz * 0.6], rot: 0, yaw: (this.yaw * 180) / Math.PI, props: {}, vel: [fx * 9, 0, fz * 9] }); } catch (e) {} }
  }
  onHit(hit, ctx = this.ctx) {
    if (hit && !['stomp', 'pound', 'explosion', 'star', 'fire', 'crush', 'shell'].includes(hit.kind)) { this.yaw += Math.PI / 2; this.homeYaw = this.yaw; this.poke(-0.4); this.sfx('kick', { pitch: 1.2 }); this.fx('leaf', this.center(), { count: 4 }); return false; }
    return super.onHit(hit, ctx);
  }
  animate() { this.rig.head.rotation.x = -Math.max(0, this.cool - this.per + 0.25) * 2; }
}

export const FOE_DEFS = [
  E({ id: 'meadow_honey_glob', label: 'Honey Glob', size: [1.1, 0.9, 1.1], tags: ['honey', 'blob', 'sticky', 'slow'], props: { speed: CN('Speed (m/s)', 0.9, 0.2, 4, 0.1, 'Oozing speed'), sight: CN('Notices you within (m)', 7, 1, 20, 0.5, 'Oozes toward you inside this range'), patch: CN('Patch lasts (s)', 8, 0, 60, 1, 'How long the honey patch from a stomp stays (0 = for good)') },
    description: 'A slow, sticky blob of runaway honey that oozes after you and gums you up on touch. Stomp it and it splats into a honey patch that slows anything walking on it.',
    buildMesh: (part, kit) => globMesh(kit), create: (part, ctx) => new HoneyGlob(part, ctx) }),
  { id: 'meadow_honey_patch', category: 'land', hidden: true, franchise: 'meadow', label: 'Honey Patch', description: 'A sticky splat of honey: slows anything walking through it. Fades after its time (0 = stays).', size: [2.8, 0.1, 2.8], scaleMode: 'xz', tags: TAGS('honey', 'sticky', 'patch'),
    props: { life: CN('Lasts (s)', 0, 0, 60, 1, '0 = stays for good') }, colliders: () => [sensor(2.8, 0.4, 2.8)],
    buildMesh: (part, kit) => { const g = kit.group(); const m = kit.blob(1.4, MW.honey, { transparent: true, opacity: 0.85, depthWrite: false }, 1, 0.04, 1); m.position.y = 0.012; g.add(m); for (let i = 0; i < 5; i++) { const d = kit.blob(0.25, 0xffd060, undefined, 1, 0.3, 1); d.position.set(Math.cos(i * 1.3) * 0.9, 0.01, Math.sin(i * 1.3) * 0.9); g.add(d); } return g; }, create: (part, ctx) => new HoneyPatch(part, ctx) },
  E({ id: 'meadow_scarecrow_sentry', label: 'Scarecrow Sentry', size: [1.9, 2.1, 0.6], tags: ['scarecrow', 'crows', 'alarm', 'farm'], props: { sight: CN('Crows spot you within (m)', 6, 1, 20, 0.5, 'The crows take off when you come this close'), chase: CN('Lollops for (s)', 2.5, 0.5, 10, 0.5, 'How long it hops after you before it flops') },
    description: 'A patched scarecrow on a pole, perfectly still. Its two crows are the alarm: get too close and they flap off, then it lollops after you in big hops before flopping over, tired. Stomp its hat.',
    buildMesh: (part, kit) => scareMesh(kit), create: (part, ctx) => new Scarecrow(part, ctx) }),
  E({ id: 'meadow_seedspitter', label: 'Seedspitter Vine', size: [1, 1.5, 1], scaleMode: 'none', tags: ['vine', 'turret', 'seed', 'pot', 'aim'], props: { period: CN('Spits every (s)', 2, 0.5, 10, 0.1, 'Seconds between seeds while you are in its line'), range: CN('Range (m)', 12, 2, 30, 0.5, 'How far down its line it notices you') },
    description: 'A potted vine that spits seeds straight down its own line only, never turning. Hit the pot (sword, kick, throw) to turn it a quarter: aim it away, or use its line to guard a door. Stomp its head to stop it.',
    buildMesh: (part, kit) => vineMesh(kit), create: (part, ctx) => new Seedspitter(part, ctx) }),
];

// ================================================================== bosses (Boss Builder modules, own models)
function bossRig(part, kit, build) { const s = clamp(n0(part.props?.size, 2.2), 1, 4); const r = rig(kit, 1.15 * s); build(r.inner, s, kit); return r.root; }
const queenMesh = (part, kit) => bossRig(part, kit, (I, s) => {
  I.add(at(kit.blob(0.55 * s, MW.honey, undefined, 1, 0.9, 1.25), 0, 0.15 * s, 0));
  for (const z of [-0.3, 0.05]) { const t = kit.torus(0.45 * s, 0.05 * s, MW.dark); t.rotation.y = Math.PI / 2; t.rotation.z = Math.PI / 2; t.position.set(0, 0.6 * s - 0.5 * s, z * s); I.add(t); }
  I.add(at(kit.sphere(0.35 * s, MW.dark), 0, 0.75 * s, 0.4 * s)); const f = eyes(kit, 0.1 * s, 0.14 * s); f.position.set(0, 1.25 * s, 0.68 * s); I.add(f);
  const crown = kit.group(); crown.position.set(0, 1.4 * s, 0.4 * s); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; crown.add(at(kit.cone(0.06 * s, 0.2 * s, MW.sun, 6), Math.cos(a) * 0.17 * s, 0, Math.sin(a) * 0.17 * s)); } I.add(crown);
  for (const sx of [-1, 1]) { const w = kit.blob(0.5 * s, 0xdff4ff, { transparent: true, opacity: 0.55 }, 1.4, 0.08, 0.8); w.position.set(sx * 0.7 * s, 1.0 * s, -0.2 * s); I.add(w); }
  const sc = kit.cyl(0.03 * s, 0.03 * s, 0.7 * s, MW.sun, 6); sc.position.set(0.55 * s, 0.5 * s, 0.5 * s); sc.rotation.z = -0.4; I.add(sc);
});
const rootMesh = (part, kit) => bossRig(part, kit, (I, s) => {
  I.add(at(kit.cyl(0.45 * s, 0.6 * s, 0.9 * s, MW.bark, 10), 0, 0, 0));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const r = kit.cyl(0.08 * s, 0.14 * s, 0.7 * s, MW.bark, 6); r.position.set(Math.sin(a) * 0.55 * s, 0, Math.cos(a) * 0.55 * s); r.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9); I.add(r); }
  const jaw = kit.group(); jaw.position.y = 0.9 * s; I.add(jaw); jaw.add(kit.blob(0.55 * s, 0x6a8a3a, undefined, 1, 0.8, 1.2));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI - Math.PI / 2; jaw.add(at(kit.cone(0.06 * s, 0.22 * s, MW.cream, 5), Math.sin(a) * 0.45 * s, 0.32 * s, 0.45 * s + Math.cos(a) * 0.1 * s, Math.PI, 0, 0)); }
  const f = eyes(kit, 0.12 * s, 0.2 * s); f.position.set(0, 0.85 * s, 0.4 * s); jaw.add(f);
  for (const sx of [-1, 1]) { const l = leafPad(kit, 0.35 * s, MW.leaf); l.position.set(sx * 0.4 * s, 0.85 * s, -0.2 * s); l.rotation.z = sx * 0.9; jaw.add(l); }
});
const kingMesh = (part, kit) => bossRig(part, kit, (I, s) => {
  I.add(at(kit.blob(0.6 * s, 0x7ad94a, undefined, 1, 0.95, 1), 0, 0, 0)); I.add(at(kit.blob(0.38 * s, 0xc8f5a0, undefined, 1, 0.9, 0.5), 0, 0.3 * s, 0.32 * s));
  const f = eyes(kit, 0.16 * s, 0.2 * s); f.position.set(0, 1.0 * s, 0.5 * s); I.add(f); I.add(at(kit.box(0.4 * s, 0.05 * s, 0.05 * s, MW.dark), 0, 0.7 * s, 0.57 * s));
  const cape = kit.blob(0.62 * s, MW.red, undefined, 1, 0.9, 0.5); cape.position.set(0, 0.1 * s, -0.25 * s); I.add(cape);
  const crown = kit.group(); crown.position.y = 1.12 * s; crown.add(kit.cyl(0.3 * s, 0.32 * s, 0.14 * s, MW.sun, 12)); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; crown.add(at(kit.cone(0.07 * s, 0.22 * s, MW.sun, 6), Math.cos(a) * 0.27 * s, 0.14 * s, Math.sin(a) * 0.27 * s)); } crown.add(at(kit.sphere(0.06 * s, MW.red), 0, 0.12 * s, 0.3 * s)); I.add(crown);
  for (const sx of [-1, 1]) I.add(at(kit.blob(0.22 * s, 0x5ab83a, undefined, 1.2, 0.6, 1.4), sx * 0.32 * s, 0, 0.12 * s));
  const baton = kit.cyl(0.03 * s, 0.03 * s, 0.6 * s, 0xffffff, 6); baton.position.set(0.6 * s, 0.5 * s, 0.3 * s); baton.rotation.z = -0.8; I.add(baton);
});
const strawMesh = (part, kit) => bossRig(part, kit, (I, s) => {
  for (const sx of [-1, 1]) I.add(at(kit.cyl(0.12 * s, 0.16 * s, 0.7 * s, MW.bark, 8), sx * 0.25 * s, 0, 0));
  I.add(at(kit.roundedBox(0.9 * s, 0.6 * s, 0.5 * s, 0.1 * s, 0x6a8ad8), 0, 0.6 * s, 0)); I.add(at(kit.box(2.0 * s, 0.1 * s, 0.12 * s, MW.bark), 0, 1.05 * s, 0));
  for (const sx of [-1, 1]) I.add(at(kit.blob(0.16 * s, MW.hay, undefined, 1, 1.5, 1), sx * s, 0.92 * s, 0));
  I.add(at(kit.blob(0.3 * s, 0xf2d8a0, undefined, 1, 1.05, 1), 0, 1.15 * s, 0)); I.add(at(kit.cyl(0.5 * s, 0.5 * s, 0.04 * s, MW.hay, 18), 0, 1.68 * s, 0)); I.add(at(kit.cyl(0.22 * s, 0.27 * s, 0.3 * s, MW.hay, 12), 0, 1.7 * s, 0));
  const f = eyes(kit, 0.07 * s, 0.11 * s); f.position.set(0, 1.62 * s, 0.27 * s); I.add(f);
  for (let i = 0; i < 3; i++) I.add(at(kit.torus(0.08 * s, 0.025 * s, MW.red), (i - 1) * 0.6 * s, 1.0 * s, 0.08 * s, Math.PI / 2, 0, 0)); // the three rope knots
});
export const BOSS_DEFS = [
  bossCoreDef({ id: 'meadow_boss_bumblemum', label: 'Queen Bumblemum (mini-boss)', name: 'Queen Bumblemum', subtitle: 'Thread her bee rings, then stomp her when she dips', franchise: 'meadow', pattern: 'swarm_mother', modules: 'summon_adds,bullet_fan,suction_bite', phases: 1, hp: 14, size: 2, color: MW.honey, arena: 14, tags: TAGS('bee', 'queen', 'hive', 'mini-boss', 'miniboss'), buildMesh: queenMesh,
    description: 'Mini-boss. The queen of the hive conducts her bees: she summons worker bees (stomp them, throw them back), sprays pollen fans and inhales to pull you in. She opens up after each loop: stomp her.' }),
  bossCoreDef({ id: 'meadow_boss_rootsnap', label: 'Old Rootsnap (mini-boss)', name: 'Old Rootsnap', subtitle: 'It chases you: make it bite a wall', franchise: 'meadow', pattern: 'chase', modules: 'charge_lane,burrow_erupt,floor_wave', phases: 1, hp: 16, size: 2.2, color: MW.bark, arena: 16, tags: TAGS('root', 'plant', 'chase', 'beanstalk', 'mini-boss', 'miniboss'), buildMesh: rootMesh,
    description: 'Mini-boss. A snapping root-stump that chases you, burrows under the soil and erupts beneath you. When its charge slams into a wall it is stuck for a moment: stomp it then. Made for the top of a beanstalk.' }),
  bossCoreDef({ id: 'meadow_boss_wobbleton', label: 'King Wobbleton (boss)', name: 'King Wobbleton', subtitle: 'Every move lands on the beat: listen to the band', franchise: 'meadow', pattern: 'conductor', modules: 'floor_wave,slam_ring,summon_adds,bullet_fan', phases: 3, hp: 30, size: 2.6, color: 0x7ad94a, arena: 16, tags: TAGS('king', 'boss', 'rhythm', 'beat'), buildMesh: kingMesh,
    description: 'Boss. The jelly king of Wobble Meadows conducts his own fight: shockwave rings, summoned Trundles and pollen fans, all landing on the beat of his band. Learn the rhythm, then stomp him in the gaps. Three phases.' }),
  bossCoreDef({ id: 'meadow_boss_strawgantua', label: 'Strawgantua (boss)', name: 'Strawgantua', subtitle: 'Climb the giant: its weak point is on top', franchise: 'meadow', pattern: 'climb_giant', modules: 'slam_ring,ceiling_drop,floor_wave', phases: 3, hp: 36, size: 3.6, color: 0x6a8ad8, arena: 18, tags: TAGS('scarecrow', 'giant', 'boss', 'climb', 'farm'), buildMesh: strawMesh,
    description: 'Boss. A scarecrow colossus stitched together from a whole harvest. Its slams raise climbable pillars and its crows rain down from above; climb up and stomp the knots on top. Three phases.' }),
];
