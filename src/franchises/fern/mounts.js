// fern mounts (defineMount): the dinosaur stable, Thunderfern's signature ride-ons. Every mount has a Pecking Order
// `rank` (the rider counts as that rank) and its attack ability ROARS, scaring smaller creatures.
// Raptor (double jump, pounce-bite), Tricera-tank (armoured horn charge), Pteranodon (flap + glide, dive-bomb),
// Bronto (huge walking platform, ground stomp, wades deep water), Mammoth (trunk toss), Stego Glider-back (glide +
// spiked roll), Ankylo (club-tail sweep), Thunder Monarch (Grumblejaw, post-boss), Giant Dragonfly (craft).
// Models come from models.dino() with pivots renamed to the Mount rig names (legFL.., legL/R, head, tail, wingL/R).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { FERN, dino, hornZ, frond } from './models.js';
import { roar } from './pecking.js';

const _f = new THREE.Vector3(), _p = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };

// ------------------------------------------------------------------ model helper
function rigDino(kit, o, seatY, saddle = {}) {
  const r = dino(kit, o);
  const L = r.refs.legs; const names = o.biped ? ['legL', 'legR'] : ['legFL', 'legFR', 'legBL', 'legBR'];
  L.forEach((l, i) => { l.name = names[i] || ''; });
  if (r.refs.head) r.refs.head.name = 'head';
  if (r.refs.tail) r.refs.tail.name = 'tail';
  r.refs.wings.forEach((w) => { w.name = w.userData.side < 0 ? 'wingL' : 'wingR'; });
  // saddle blanket + bone pommel
  const sz = saddle.z ?? 0, w = saddle.w ?? 0.7;
  const bl = kit.roundedBox(w, 0.1, saddle.d ?? 0.7, 0.04, saddle.color ?? FERN.clay); bl.position.set(0, seatY - 0.08, sz); r.g.add(bl);
  const st = kit.box(w + 0.04, 0.04, 0.12, FERN.amber); st.position.set(0, seatY - 0.04, sz + (saddle.d ?? 0.7) * 0.25); r.g.add(st);
  const pm = kit.cyl(0.05, 0.06, 0.2, FERN.bone, 6); pm.position.set(0, seatY - 0.02, sz + (saddle.d ?? 0.7) * 0.42); r.g.add(pm);
  for (const sx of [-1, 1]) { const tas = kit.cone(0.05, 0.16, FERN.amber, 5); tas.rotation.x = Math.PI; tas.position.set(sx * (w / 2 + 0.02), seatY - 0.22, sz); r.g.add(tas); }
  r.g.userData.fern = r.refs;
  return r;
}

// ------------------------------------------------------------------ abilities (mount, ctx) -> cooldown
const fwdOf = (m) => _f.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
function mroar(m, ctx, radius = 9) { return roar(ctx, m.pos, m.rec.rank ?? 3, radius, { owner: m }); }
function arc(m, ctx, range, deg, hit) {
  const f = fwdOf(m); const o = _p.copy(m.pos).addScaledVector(f, m.body.radius * 0.5); o.y += 0.2;
  return safe(() => ctx.combat.meleeArc(o, m.yaw, { range: m.body.radius + range, arcDeg: deg, height: m.body.height + 0.6, hit: { ...hit, from: ctx.player }, owner: m })) || [];
}
const pounce = (m, ctx) => {
  const f = fwdOf(m); if (m.body.grounded) { m.body.vel.x += f.x * 9; m.body.vel.z += f.z * 9; m.body.vel.y = 7; m.body.grounded = false; }
  arc(m, ctx, 1.8, 100, { kind: 'slash', damage: 2, knock: 8 }); m._snapT = 0.25; mroar(m, ctx, 7);
  safe(() => ctx.particles.burst('slashArc', m.pos.clone().addScaledVector(f, 1.2).setY(m.pos.y + 1), { count: 4 }));
  return 0.7;
};
const hornCharge = (m, ctx) => { m.chargeT = 1.0; m._charged.clear(); m.sfx('gallop'); mroar(m, ctx, 10); safe(() => ctx.camera.shake(0.2, 300)); return 2.2; };
const quakeStomp = (m, ctx) => {
  mroar(m, ctx, 12);
  if (!m.body.grounded) { m.body.vel.y = -22; m._slam = true; return 0.8; }
  m.body.vel.y = 5; m.body.grounded = false; m._slam = true; return 1.4;
};
const diveBomb = (m, ctx) => {
  if (!m.body.grounded) { const f = fwdOf(m); m.body.vel.x = f.x * 10; m.body.vel.z = f.z * 10; m.body.vel.y = -20; m._slam = true; mroar(m, ctx, 8); return 1; }
  mroar(m, ctx, 9); arc(m, ctx, 1.4, 120, { kind: 'slash', damage: 1, knock: 6 }); m._snapT = 0.25; return 0.8;
};
const trunkToss = (m, ctx) => {
  const f = fwdOf(m); let best = null, bd = 4.2;
  for (const e of safe(() => ctx.world.entitiesInRadius(m.pos, 4.5, (e) => e !== m && !e.dead && !e.dying && !e.isProjectile && (e.isProp || e.isEnemy) && !e.carriedBy)) || []) {
    const dx = e.pos.x - m.pos.x, dz = e.pos.z - m.pos.z, d = Math.hypot(dx, dz); if (d < 0.01 || (dx * f.x + dz * f.z) / d < 0.4) continue; if (d < bd) { bd = d; best = e; }
  }
  m._snapT = 0.3; m.sfx('whoosh', { pitch: 0.7 });
  if (best?.isProp) { best.body.vel.set(f.x * 16, 9, f.z * 16); best.body.grounded = false; best.lastTouch = 'player'; best.thrownT = 1.5; best.wake?.(); safe(() => ctx.particles.burst('dust', best.pos.clone(), { count: 8 })); }
  else if (best) safe(() => best.onHit({ kind: 'blunt', damage: 2, knock: 12, from: ctx.player, dir: f.clone() }, ctx));
  else mroar(m, ctx, 10);
  return 0.9;
};
const spikeRoll = (m, ctx) => { m.chargeT = 0.8; m._charged.clear(); m._rollT = 0.8; m.sfx('whoosh'); mroar(m, ctx, 7); return 1.8; };
const tailSweep = (m, ctx) => {
  const hits = safe(() => ctx.combat.meleeArc(m.pos.clone().setY(m.pos.y + 0.2), m.yaw, { range: m.body.radius + 2.2, arcDeg: 360, height: 1.8, hit: { kind: 'blunt', damage: 2, knock: 13, from: ctx.player }, owner: m })) || [];
  m._spinT = 0.45; m.sfx('swing', { pitch: 0.6 }); safe(() => ctx.particles.burst('ring', m.pos.clone().setY(m.pos.y + 0.4), { size: 3, color: FERN.stone }));
  if (!hits.length) mroar(m, ctx, 8);
  return 1.1;
};
const monarchBite = (m, ctx) => { arc(m, ctx, 2.6, 110, { kind: 'slash', damage: 3, knock: 12 }); m._snapT = 0.3; mroar(m, ctx, 14); safe(() => ctx.camera.shake(0.35, 300)); return 0.9; };

// visual extras animated each frame through the ability timers (stored on the mount)
function wrapAbility(fn) { return (m, ctx) => { if (!m._fernAnim) { m._fernAnim = true; const up = m.update.bind(m); m.update = (dt, c) => { up(dt, c); fernAnim(m, dt); }; } return fn(m, ctx); }; }
function fernAnim(m, dt) {
  const vis = m.object3D.children[0]; if (!vis) return;
  if (m._spinT > 0) { m._spinT -= dt; vis.rotation.y = (1 - Math.max(0, m._spinT) / 0.45) * Math.PI * 2; if (m._spinT <= 0) vis.rotation.y = 0; }
  if (m._rollT > 0) { m._rollT -= dt; vis.rotation.x = (1 - Math.max(0, m._rollT) / 0.8) * Math.PI * 2; if (m._rollT <= 0) vis.rotation.x = 0; }
}
const wrapRoot = (r) => { const root = new THREE.Group(); root.add(r.g); root.userData.fern = r.refs; return root; };

// ------------------------------------------------------------------ mounts
const MD = (spec) => defineMount({ franchise: 'fern', tags: ['dino', 'fern', ...(spec.tags || [])], ...spec, ability: spec.ability ? wrapAbility(spec.ability) : undefined });

export const raptorMount = MD({ id: 'fern_raptor_mount', label: 'Raptor', rank: 2, tier: 0, tags: ['raptor', 'fast'], radius: 0.6, height: 1.6, seat: [0, 1.42, -0.05],
  description: 'Speedy saddle raptor: double jump, attack = pounce-bite (and a little roar). Rank 2.',
  gait: { walk: 6, run: 15, accel: 40, turn: 7 }, jump: { vel: 15, airJumps: 1 }, swim: 'none', abilityCd: 0.7, ability: pounce,
  buildMesh: (kit) => wrapRoot(rigDino(kit, { color: 0x3f8f6a, accent: FERN.clay, belly: FERN.sand, biped: true, r: 0.42, len: 0.6, legH: 0.75, legR: 0.1, head: 0.34, snout: 0.42, tail: 1.3, crest: 1, eyes: 'angry', claws: true, plates: 4, plateScale: 0.45 }, 1.46, { w: 0.6, d: 0.6 })) });
export const triceraTank = MD({ id: 'fern_tricera_tank', label: 'Tricera-tank', rank: 4, tier: 1, tags: ['triceratops', 'tank', 'charge'], radius: 1.05, height: 2.0, seat: [0, 1.9, -0.25], protectsPlayer: true,
  description: 'Armoured three-horn with a log howdah: attack = thundering horn charge that bowls everything over. Rank 4.',
  gait: { walk: 4, run: 10, accel: 22, turn: 4 }, jump: { vel: 11 }, swim: 'none', abilityCd: 2.2, ability: hornCharge,
  buildMesh: (kit) => {
    const r = rigDino(kit, { color: 0x7a8f4a, accent: FERN.clay, belly: FERN.sand, r: 0.8, len: 1.1, legH: 0.55, legR: 0.2, head: 0.6, snout: 0.35, beak: true, horns: 3, hornScale: 1.6, frill: true, tail: 1.1, teeth: false, eyes: 'angry' }, 1.95, { w: 1.1, d: 0.9, z: -0.25 });
    for (const sx of [-1, 1]) { const log = kit.cyl(0.1, 0.1, 1.1, FERN.mud, 8); log.rotation.x = Math.PI / 2; log.position.set(sx * 0.55, 2.0, -0.25); r.g.add(log); const shield = kit.roundedBox(0.08, 0.5, 0.9, 0.04, FERN.stoneDark); shield.position.set(sx * 0.86, 1.15, 0); r.g.add(shield); for (const z of [-0.25, 0.25]) { const stud = kit.sphere(0.06, FERN.bone); stud.position.set(sx * 0.9, 1.42, z); r.g.add(stud); } }
    return wrapRoot(r);
  } });
export const pteranodonMount = MD({ id: 'fern_pteranodon_mount', label: 'Pteranodon', rank: 3, tier: 1, tags: ['flying', 'pterosaur', 'glide'], radius: 0.6, height: 1.2, seat: [0, 1.05, -0.05],
  description: 'Leathery flyer: jump to flap (6 flaps), hold jump to glide. Attack in the air = dive-bomb slam. Rank 3.',
  gait: { walk: 3.5, run: 12, accel: 26, turn: 6 }, jump: { vel: 12, flap: 6, glide: true }, swim: 'surface', abilityCd: 1, ability: diveBomb,
  buildMesh: (kit) => wrapRoot(rigDino(kit, { color: FERN.teal, accent: FERN.clay, belly: FERN.sand, biped: true, arms: false, r: 0.38, len: 0.5, legH: 0.35, legR: 0.07, head: 0.3, beak: true, snout: 0.55, crest: 1, wings: 1.7, wingColor: 0xd98a4b, tail: 0.3, eyes: 'round' }, 1.05, { w: 0.55, d: 0.5 })) });
export const brontoMount = MD({ id: 'fern_bronto_mount', label: 'Bronto', rank: 5, tier: 2, tags: ['sauropod', 'giant', 'platform'], radius: 1.4, height: 3.0, seat: [0, 2.75, -0.3], protectsPlayer: true,
  description: 'Gentle long-neck giant: a walking lookout tower that wades through deep water. Attack = earth-shaking stomp (the biggest roar of all). Rank 5.',
  gait: { walk: 3.2, run: 7.5, accel: 12, turn: 2.6 }, jump: { vel: 9 }, swim: 'surface', stompRadius: 4.5, abilityCd: 1.4, ability: quakeStomp,
  buildMesh: (kit) => { const r = rigDino(kit, { color: 0x7a9a6a, accent: FERN.clay, belly: FERN.sand, r: 1.0, len: 1.5, legH: 1.0, legR: 0.3, neck: 2.4, neckTilt: 0.45, head: 0.42, snout: 0.3, tail: 3, tailR: 0.5, teeth: false, eyes: 'round', plates: 6, plateScale: 0.4 }, 2.72, { w: 1.2, d: 1.1, z: -0.3, color: FERN.berry }); for (const sx of [-1, 1]) { const b = kit.cyl(0.04, 0.04, 0.9, FERN.mud, 5); b.position.set(sx * 0.6, 2.75, -0.3); r.g.add(b); const fl = kit.box(0.02, 0.25, 0.35, FERN.amber); fl.position.set(sx * 0.6, 3.5, -0.15); r.g.add(fl); } return wrapRoot(r); } });
export const mammothMount = MD({ id: 'fern_mammoth_mount', label: 'Mammoth', rank: 4, tier: 2, tags: ['mammoth', 'trunk', 'ice age'], radius: 1.1, height: 2.4, seat: [0, 2.25, -0.2],
  description: 'Woolly mammoth: attack = trunk grab-and-toss (hurls props and foes ahead). Wades through water. Rank 4.',
  gait: { walk: 3.8, run: 9, accel: 18, turn: 3.6 }, jump: { vel: 10 }, swim: 'surface', abilityCd: 0.9, ability: trunkToss,
  buildMesh: (kit) => wrapRoot(rigDino(kit, { color: 0x6a4028, fur: 0x8a5a36, accent: FERN.clay, belly: 0x7a4a2a, r: 0.95, len: 1.05, legH: 0.7, legR: 0.26, head: 0.68, snout: 0.25, trunk: true, tusks: true, ears: true, tail: 0.45, tailR: 0.25, teeth: false, eyes: 'round', fur2: true }, 2.28, { w: 1.1, d: 0.9, z: -0.2, color: FERN.teal })) });
export const stegoGlider = MD({ id: 'fern_stego_glider', label: 'Stego Glider-back', rank: 3, tier: 1, tags: ['stegosaurus', 'glide', 'roll'], radius: 0.9, height: 1.8, seat: [0, 1.72, -0.35],
  description: 'Stego whose big back plates catch the wind: hold jump to glide. Attack = spiked rolling tackle. Rank 3.',
  gait: { walk: 4.2, run: 10.5, accel: 24, turn: 4.5 }, jump: { vel: 12, glide: true }, swim: 'none', abilityCd: 1.8, ability: spikeRoll,
  buildMesh: (kit) => wrapRoot(rigDino(kit, { color: 0x6f9a3a, accent: FERN.clay, belly: FERN.sand, r: 0.7, len: 1.0, legH: 0.5, legR: 0.18, head: 0.3, snout: 0.3, plates: 7, plateScale: 1.3, spikes: true, tail: 1.4, teeth: false, eyes: 'round' }, 1.72, { w: 0.8, d: 0.6, z: -0.35 })) });
export const ankyloMount = MD({ id: 'fern_ankylo_mount', label: 'Ankylo', rank: 3, tier: 1, tags: ['ankylosaurus', 'armour', 'club'], radius: 0.95, height: 1.5, seat: [0, 1.35, -0.1], protectsPlayer: true,
  description: 'Living tank: attack = 360 degree club-tail wrecking sweep. Rank 3.',
  gait: { walk: 3.5, run: 8.5, accel: 20, turn: 4 }, jump: { vel: 10 }, swim: 'none', abilityCd: 1.1, ability: tailSweep,
  buildMesh: (kit) => wrapRoot(rigDino(kit, { color: 0x8a7a5a, shell: 0x7d705c, accent: FERN.clay, belly: FERN.sand, r: 0.75, len: 0.95, legH: 0.35, legR: 0.2, head: 0.35, snout: 0.25, club: true, tail: 1.4, eyes: 'angry', teeth: false }, 1.38, { w: 0.9, d: 0.7, z: -0.1 })) });
export const monarchMount = MD({ id: 'fern_monarch_mount', label: 'Thunder Monarch', rank: 5, tier: 3, tags: ['tyrant', 'boss', 'monarch'], radius: 1.1, height: 3.0, seat: [0, 2.55, -0.2],
  description: 'Grumblejaw, humbled and loyal: thunderous run, colossal bite and the mightiest ROAR in the valley. Rank 5.',
  gait: { walk: 4.5, run: 13, accel: 24, turn: 4.2 }, jump: { vel: 14 }, swim: 'surface', abilityCd: 0.9, ability: monarchBite,
  buildMesh: (kit) => {
    const r = rigDino(kit, { color: 0x3f7a3a, accent: FERN.clay, belly: FERN.sand, biped: true, r: 0.85, len: 1.0, legH: 1.15, legR: 0.26, head: 0.72, snout: 0.7, tail: 2.2, crest: 2, eyes: 'round', claws: true }, 2.6, { w: 0.9, d: 0.8, z: -0.2, color: 0xb02a2a });
    const crown = kit.group(); crown.position.set(0, 0.1, -0.15); r.refs.head.add(crown);
    for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; const s = kit.cone(0.08, 0.38 + (i === 2 ? 0.2 : 0), FERN.bone, 6); s.position.set(Math.sin(a) * 0.45, 0, Math.cos(a) * 0.2); crown.add(s); }
    const gem = kit.sphere(0.13, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.6 }); gem.position.set(0, 0.04, 0.37); crown.add(gem);
    return wrapRoot(r);
  } });

// ------------------------------------------------------------------ craft: giant dragonfly (free flight)
export const dragonfly = defineCraft({ id: 'fern_giant_dragonfly', franchise: 'fern', label: 'Giant Dragonfly', model: 'heli', tier: 2, tags: ['flying', 'insect', 'fern'],
  description: 'A prehistoric dragonfly as big as a canoe: hover-fly anywhere (jump = up, crouch = down). Attack = buzz horn.',
  speed: { min: 0, cruise: 12, boost: 20 }, turn: { yaw: 2.2, pitch: 1.2 }, hull: 5, radius: 1, height: 1, seat: [0, 0.95, -0.15],
  buildMesh: (kit) => {
    const root = kit.group(); const vis = kit.group(); vis.name = 'vis'; root.add(vis);
    const thorax = kit.blob(0.32, FERN.teal, undefined, 1, 0.9, 1.3); thorax.position.set(0, 0.45, 0.2); vis.add(thorax);
    const head = kit.sphere(0.24, FERN.teal); head.position.set(0, 0.55, 0.75); vis.add(head);
    for (const sx of [-1, 1]) { const eye = kit.sphere(0.16, 0x9ad94a, { emissive: 0x2a5a10 }); eye.position.set(sx * 0.17, 0.66, 0.82); vis.add(eye); }
    for (let i = 0; i < 6; i++) { const seg = kit.cyl(0.11 - i * 0.012, 0.12 - i * 0.012, 0.32, i % 2 ? FERN.teal : 0x1f7a6a, 8); seg.rotation.x = Math.PI / 2; seg.position.set(0, 0.55, -0.2 - i * 0.3); vis.add(seg); }
    const tip = kit.cone(0.06, 0.2, FERN.clay, 6); tip.rotation.x = -Math.PI / 2; tip.position.set(0, 0.55, -2.05); vis.add(tip);
    for (const sx of [-1, 1]) for (const [z, len] of [[0.35, 1.7], [0.05, 1.5]]) {
      const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 0.2, 0.75, z);
      const m = kit.blob(0.22, 0xdff4ff, { transparent: true, opacity: 0.45 }, len / 0.44 * 0.5, 0.06, 0.6); m.position.set(sx * len * 0.5, 0, 0); w.add(m);
      const vein = kit.box(len, 0.02, 0.02, 0x2f8f6a); vein.position.set(sx * len * 0.5, 0.02, 0); w.add(vein); vis.add(w);
    }
    for (const sx of [-1, 1]) for (const z of [0.1, 0.35]) { const leg = kit.cyl(0.02, 0.02, 0.4, 0x1f3a2a, 4); leg.position.set(sx * 0.18, 0.05, z); leg.rotation.z = sx * 0.4; vis.add(leg); }
    const sad = kit.roundedBox(0.5, 0.08, 0.5, 0.03, FERN.clay); sad.position.set(0, 0.86, -0.15); vis.add(sad);
    return root;
  } });

// ------------------------------------------------------------------ costumes
export const explorerCostume = defineCostume({ id: 'fern_jungle_explorer', franchise: 'fern', label: 'Jungle Explorer', colors: { body: 0xc8a86a, accent: 0xe8d8a8, skin: 0xffd6a8, trim: FERN.jungle },
  hat: (kit) => { const g = kit.group(); const brim = kit.cyl(0.42, 0.42, 0.04, 0xe8d8a8, 18); g.add(brim); const dome = kit.blob(0.26, 0xe8d8a8, undefined, 1, 0.75, 1); dome.position.y = 0.02; g.add(dome); const band = kit.cyl(0.265, 0.265, 0.06, FERN.jungle, 16); band.position.y = 0.05; g.add(band); const f = kit.blob(0.05, FERN.leaf, undefined, 1, 0.3, 2.2); f.position.set(0.24, 0.12, 0); f.rotation.z = 0.6; g.add(f); return g; },
  back: (kit) => { const g = kit.group(); const p = kit.roundedBox(0.42, 0.45, 0.2, 0.06, FERN.mud); p.position.y = -0.55; g.add(p); const roll = kit.cyl(0.08, 0.08, 0.46, FERN.jungle, 8); roll.rotation.z = Math.PI / 2; roll.position.y = -0.1; g.add(roll); return g; } });
export const cavekidCostume = defineCostume({ id: 'fern_cave_kid', franchise: 'fern', label: 'Cave Kid', colors: { body: 0xd98a4b, accent: 0x6a3a1a, skin: 0xffcf9e, trim: FERN.bone },
  hat: (kit) => { const g = kit.group(); const hair = kit.blob(0.32, 0x6a3a1a, undefined, 1.1, 0.6, 1.05); hair.position.y = -0.05; g.add(hair); const bone = kit.cyl(0.03, 0.03, 0.4, FERN.bone, 6); bone.rotation.z = Math.PI / 2; bone.position.y = 0.2; g.add(bone); for (const sx of [-1, 1]) { const k = kit.sphere(0.05, FERN.bone); k.position.set(sx * 0.2, 0.16, 0); g.add(k); } return g; },
  back: (kit) => { const g = kit.group(); const c = kit.cyl(0.05, 0.08, 0.7, FERN.bone, 6); c.position.set(0, -0.75, 0); c.rotation.z = 0.5; g.add(c); return g; } });
export const raptorHoodCostume = defineCostume({ id: 'fern_raptor_hood', franchise: 'fern', label: 'Raptor Hoodie', colors: { body: 0x3f8f6a, accent: 0x3f8f6a, skin: 0xffd6a8, trim: FERN.clay },
  hat: (kit) => { const g = kit.group(); const hood = kit.blob(0.34, 0x3f8f6a, undefined, 1, 0.8, 1.1); hood.position.y = -0.1; g.add(hood); const snout = kit.roundedBox(0.3, 0.12, 0.3, 0.05, 0x3f8f6a); snout.position.set(0, 0.12, 0.3); g.add(snout); for (let i = -1; i <= 1; i += 2) { const t = kit.cone(0.03, 0.07, FERN.bone, 5); t.rotation.x = Math.PI; t.position.set(i * 0.1, 0.06, 0.42); g.add(t); } const crest = kit.wedge(0.05, 0.18, 0.3, FERN.clay); crest.position.set(0, 0.36, -0.1); g.add(crest); return g; },
  back: (kit) => { const g = kit.group(); const t = kit.cone(0.12, 0.7, 0x3f8f6a, 8); t.rotation.x = -2.2; t.position.set(0, -0.95, -0.1); g.add(t); return g; } });

export const MOUNTS = [raptorMount, triceraTank, pteranodonMount, brontoMount, mammothMount, stegoGlider, ankyloMount, monarchMount, dragonfly].filter(Boolean);
export const COSTUMES = [explorerCostume, cavekidCostume, raptorHoodCostume].filter(Boolean);
