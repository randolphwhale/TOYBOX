// gloom gear (defineWeapon), projectiles (defineProjectile) and throwables (defineProp).
// HELD CONVENTION: grip at origin; melee blades along +Y, ranged barrels along +Z.
import * as THREE from 'three';
import { defineWeapon as defineWeapon0, defineProjectile, defineProp } from '../../systems/api.js';
import { ARCHETYPES } from '../../systems/weapons.js';
// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
const WDECL = { gloom_bat_a_pult: 'boomerang:kindling', gloom_bell_hammer: 'bell:jolting', gloom_candle_staff: 'censer:lantern', gloom_garlic_garland: 'rig', gloom_ghost_net: 'net:skater',
  gloom_howl_horn: 'horn:miner', gloom_lantern: 'censer:lantern', gloom_moon_sickle: 'yodisc:lantern', gloom_scythe: 'glaive:lantern', gloom_seed_spitter: 'repeater:splitting', gloom_shadow_cloak: 'rig',
  gloom_silver_rapier: 'quickblade:lantern', gloom_spook_vac: 'hose:patient', gloom_sweeping_broom: 'stick:wide', gloom_wisp_wand: 'wand:sapping' };
function wDeclared(id) { const row = WDECL[id]; if (!row) return {}; const [a, t] = row.split(':'); if (a === 'rig') return { family: 'rig', archetype: 'rig', traits: [] }; return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] }; }
const defineWeapon = (o) => defineWeapon0({ ...wDeclared(o.id), ...o });
import { GL, gk, emis, pumpkin, candle, batWings, wisp, ghostMat } from './models.js';
import { gloomLive, stunEnemy, fearEnemy } from './enemies_base.js';

const FR = 'gloom';
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
const facing = (p, aim) => (aim?.dir ? _w.copy(aim.dir) : _w.set(Math.sin(p.yaw), 0, Math.cos(p.yaw))).normalize();
// enemies in a cone in front of the player
function cone(ctx, p, range, cosLimit, aim) {
  const f = facing(p, aim); const out = [];
  for (const e of ctx.world?.entitiesInRadius?.(p.pos, range, (e) => e.isEnemy && !e.dead && !e.dying) || []) {
    _v.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); const d = _v.length(); if (d < 0.01) { out.push(e); continue; }
    if ((_v.x * f.x + _v.z * f.z) / d >= cosLimit) out.push(e);
  }
  return out;
}

// ================================================================ projectiles
export const projGoo = defineProjectile({ id: 'gloom_goo', franchise: FR, speed: 12, gravity: 20, radius: 0.25, life: 3, hit: { kind: 'water', damage: 1 }, trail: 'bubble', color: GL.slime,
  buildMesh: (kit) => { const F = gk(kit); const m = kit.blob(0.25, emis(F, GL.slime, 0.6), undefined, 1, 0.9, 1); m.position.y = -0.25; return kit.group(m); } });
export const projPlate = defineProjectile({ id: 'gloom_plate', franchise: FR, speed: 11, radius: 0.25, life: 2.5, hit: { kind: 'blunt', damage: 1 }, trail: 'sparkle', color: 0xd6c8ff,
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const p = kit.cyl(0.28, 0.2, 0.05, ghostMat(F, 0xffffff, 0.8), 14); p.position.y = -0.03; g.add(p); const rim = kit.torus(0.24, 0.025, F.m(GL.lilac)); rim.geometry.translate(0, -(0.24 + 0.025), 0); rim.rotation.x = Math.PI / 2; g.add(rim); return g; } });
export const projWail = defineProjectile({ id: 'gloom_wail', franchise: FR, speed: 6, radius: 0.45, life: 2.2, pierce: 3, hit: { kind: 'magic', damage: 1 }, color: GL.lilac,
  buildMesh: (kit) => { const t = kit.torus(0.4, 0.07, kit.glow(GL.lilac, { opacity: 0.7 })); t.position.y = -0.45; return kit.group(t); } });
export const projHex = defineProjectile({ id: 'gloom_hex_bolt', franchise: FR, speed: 13, radius: 0.2, life: 2.5, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: GL.slime });
export const projVesper = defineProjectile({ id: 'gloom_vesper_bolt', franchise: FR, speed: 10, radius: 0.25, life: 3.5, homing: 1.2, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: GL.red,
  buildMesh: (kit) => { const h = kit.heart(0.4, kit.mat(GL.red, { emissive: GL.red, emissiveIntensity: 0.7 })); h.position.y = -0.2; return kit.group(h); } });
export const projPumpkinHead = defineProjectile({ id: 'gloom_pumpkin_head', franchise: FR, speed: 12, gravity: 18, radius: 0.3, life: 3, splash: 1.6, hit: { kind: 'fire', damage: 1 }, trail: 'ember', color: GL.pumpkin,
  buildMesh: (kit) => { const F = gk(kit); const p = pumpkin(kit, F, 0.24, { angry: true }); p.position.y = -0.28; return kit.group(p); } });
// player projectiles
export const projVac = defineProjectile({ id: 'gloom_vac_blob', franchise: FR, speed: 22, radius: 0.3, life: 1.5, hit: { kind: 'magic', damage: 2, element: 'light' }, trail: 'magic', color: GL.ghost,
  buildMesh: (kit) => { const F = gk(kit); const m = kit.blob(0.3, ghostMat(F, GL.ghost, 0.8)); m.position.y = -0.3; const e = F.eyes('button'); e.scale.setScalar(0.4); e.position.set(0, 0.05, 0.27); return kit.group(m, e); } });
export const projNet = defineProjectile({ id: 'gloom_net', franchise: FR, speed: 16, gravity: 6, radius: 0.4, life: 1.4, hit: { kind: 'magic', damage: 2, element: 'silver' }, trail: 'sparkle', color: 0xc0c8e0,
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const ring = kit.torus(0.38, 0.03, F.m(0xc0c8e0)); ring.geometry.translate(0, -(0.38 + 0.03), 0); ring.rotation.x = Math.PI / 2; g.add(ring); for (let i = 0; i < 4; i++) { const s = kit.box(0.76, 0.015, 0.015, F.m(0xe8e0d0)); s.rotation.y = (i / 4) * Math.PI; g.add(s); } return g; } });
export const projBat = defineProjectile({ id: 'gloom_friend_bat', franchise: FR, speed: 13, radius: 0.25, life: 2.5, homing: 4, hit: { kind: 'pierce', damage: 1 }, trail: 'trail', color: GL.plum,
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const b = kit.sphere(0.16, F.m(GL.plum)); b.position.y = -0.16; g.add(b); const ws = batWings(kit, F, 0.35, GL.violet); ws.forEach((w, i) => { w.position.set((i ? 1 : -1) * 0.1, 0, 0); g.add(w); }); const e = F.eyes('round'); e.scale.setScalar(0.35); e.position.set(0, 0.04, 0.12); g.add(e); return g; } });
export const projWisp = defineProjectile({ id: 'gloom_wisp_bolt', franchise: FR, speed: 18, radius: 0.18, life: 2, homing: 2.5, hit: { kind: 'magic', damage: 1, element: 'light' }, trail: 'magic', color: GL.slime,
  buildMesh: (kit) => { const F = gk(kit); const w = wisp(kit, F, 0.14); w.position.y = -0.14; return kit.group(w); } });
export const projSeed = defineProjectile({ id: 'gloom_pumpkin_seed', franchise: FR, speed: 24, radius: 0.12, life: 1.2, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0xfff1c9,
  buildMesh: (kit) => { const F = gk(kit); const s = kit.blob(0.1, F.m(0xfff1c9), undefined, 0.7, 0.4, 1.4); s.position.y = -0.05; return kit.group(s); } });
export const projMoon = defineProjectile({ id: 'gloom_moon_sliver', franchise: FR, speed: 20, radius: 0.3, life: 1.2, pierce: 4, hit: { kind: 'magic', damage: 2, element: 'light' }, trail: 'sparkle', color: 0xfff4c2,
  buildMesh: (kit) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 16, Math.PI), kit.glow(0xfff4c2)); t.rotation.x = Math.PI / 2; return kit.group(t); } });

// ================================================================ weapons
// lantern: makes Shylights solid (passive light), attack = bright flash that stuns ghosts in front
export const lantern = defineWeapon({
  id: 'gloom_lantern', franchise: FR, label: 'Shylight Lantern', kind: 'tool', fireRate: 1.2, color: GL.slime, tier: 0, tags: ['light', 'lamp'],
  description: 'Carry it lit: Shylights turn solid in its glow. Attack = dazzling flash that stuns spooks in front of you.',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const h = kit.torus(0.1, 0.02, F.m(GL.iron)); h.position.y = 0.219; g.add(h); const top = kit.cone(0.15, 0.12, F.m(GL.iron), 6); top.position.y = 0.123; g.add(top); const gl = kit.cyl(0.12, 0.12, 0.24, emis(F, GL.slime, 1.2), 6); gl.position.y = -0.1; g.add(gl); const b = kit.cyl(0.14, 0.14, 0.04, F.m(GL.iron), 6); b.position.y = -0.14; g.add(b); for (let i = 0; i < 3; i++) { const bar = kit.box(0.02, 0.26, 0.02, F.m(GL.iron)); const a = (i / 3) * Math.PI * 2; bar.position.set(Math.sin(a) * 0.13, -0.12, Math.cos(a) * 0.13); g.add(bar); } return g; },
  onUse(p, ctx, aim) {
    const c = chest(p); sfx(ctx, 'zap', { pos: c, pitch: 1.6 }); fx(ctx, 'ring', c, { size: 4, color: GL.slime }); fx(ctx, 'sparkle', c, { count: 20, color: 0xeaffd8 });
    for (const e of cone(ctx, p, 8, 0.3, aim)) { if (e.isGhost || e.isGloom) stunEnemy(e, 2.2); }
  },
});
// spook-vac: hold attack = suck nearby spooks in and capture small ones; tap aim+attack (or when nothing is near) = blast a captured ghost out
const vacStore = new WeakMap();
export const spookVac = defineWeapon({
  id: 'gloom_spook_vac', franchise: FR, label: 'Spook-Vac', kind: 'tool', auto: true, fireRate: 12, color: GL.lilac, tier: 1, tags: ['vacuum', 'ghost'],
  description: 'Hold attack to vacuum up spooks (small ones get captured). With captures stored, aim + attack (or attack with nothing near) blasts them back out.',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const tank = kit.capsule(0.12, 0.25, F.m(GL.violet)); tank.rotation.x = Math.PI / 2; tank.position.set(0, -0.05, -0.15); g.add(tank); const nz = kit.cyl(0.13, 0.07, 0.45, F.m(GL.iron), 10); nz.rotation.x = Math.PI / 2; nz.position.z = 0.05; g.add(nz); const mouth = kit.torus(0.13, 0.03, emis(F, GL.slime, 1)); mouth.position.z = 0.5; mouth.position.y = -0.16; g.add(mouth); const gauge = kit.sphere(0.06, emis(F, GL.pumpkin, 0.9)); gauge.position.set(0,.042,.006); g.add(gauge); return g; },
  onUse(p, ctx, aim) {
    const st = vacStore.get(ctx) || 0; const blastWanted = ctx.input?.aim?.held;
    const targets = cone(ctx, p, 7, 0.55, aim);
    if ((blastWanted || !targets.length) && st > 0 && ctx.input?.attack?.pressed) {
      vacStore.set(ctx, st - 1); ctx.combat?.fire?.('gloom_vac_blob', { from: chest(p), dir: facing(p, aim).clone(), owner: p }); sfx(ctx, 'blast', { pos: p.pos, pitch: 1.3 });
      try { ctx.game?.toast?.(`Spook-Vac: ${st - 1} stored`); } catch (e) {} return;
    }
    if (!ctx.input?.attack?.held) return;
    const c = chest(p); const f = facing(p, aim); fx(ctx, 'magic', _v.copy(c).addScaledVector(f, 3 + Math.random() * 3), { count: 2, color: GL.lilac });
    if (Math.random() < 0.15) sfx(ctx, 'whoosh', { pos: c, pitch: 0.6, volume: 0.25 });
    for (const e of targets) {
      const d = e.pos.distanceTo(p.pos); _v.set(p.pos.x - e.pos.x, 0, p.pos.z - e.pos.z).normalize();
      if (e.vel?.isVector3 && e.noPhysics) e.vel.addScaledVector(_v, 1.6); else if (e.body?.vel && !e.heavy) { e.body.vel.x += _v.x * 1.2; e.body.vel.z += _v.z * 1.2; }
      const small = !e.boss && (e.body?.radius ?? 1) < 0.65;
      if (d < 1.9 && small) { try { e.onHit?.({ kind: 'magic', damage: 99, element: 'light', from: p, dir: _v.clone() }, ctx); } catch (err) {} if (e.dead) { vacStore.set(ctx, Math.min(9, (vacStore.get(ctx) || 0) + 1)); sfx(ctx, 'pickup', { pos: p.pos, pitch: 1.6 }); try { ctx.game?.toast?.(`Captured! (${vacStore.get(ctx)} stored)`); } catch (err) {} } }
    }
  },
});
export const silverRapier = defineWeapon({
  id: 'gloom_silver_rapier', franchise: FR, label: 'Silver Rapier', kind: 'melee', color: 0xe0e8ff, tier: 0, tags: ['sword', 'silver', 'fencing'],
  description: 'Quick silver thrusts: extra damage to ghosts',
  combo: [{ time: 0.24, range: 2.0, arcDeg: 50, damage: 1, hit: 'pierce', anim: 'thrust', lunge: 3 }, { time: 0.24, range: 2.0, arcDeg: 50, damage: 1, hit: 'pierce', anim: 'thrust', lunge: 3 }, { time: 0.4, range: 2.4, arcDeg: 80, damage: 2, hit: 'pierce', anim: 'thrust', lunge: 6, knock: 8 }],
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const grip = kit.cyl(0.035, 0.035, 0.22, F.m(GL.plum), 8); grip.position.y = -0.1; g.add(grip); const guard = kit.torus(0.1, 0.02, F.m(GL.gold)); guard.position.y = 0.05; g.add(guard); const blade = kit.cyl(0.012, 0.028, 0.95, F.m(0xe0e8ff, { emissive: 0x8090b0, emissiveIntensity: 0.3 }), 6); blade.position.y = 0.12; g.add(blade); const pom = kit.sphere(0.04, F.m(GL.gold)); pom.position.y = -0.16; g.add(pom); return g; },
});
export const scythe = defineWeapon({
  id: 'gloom_scythe', franchise: FR, label: 'Moon Scythe', kind: 'melee', color: GL.slime, tier: 1, tags: ['reaper', 'blade'],
  description: 'Wide sweeping arcs that hit everything around you; finisher spins',
  combo: [{ time: 0.42, range: 2.6, arcDeg: 170, damage: 1, hit: 'slash', anim: 'slashR' }, { time: 0.42, range: 2.6, arcDeg: 170, damage: 1, hit: 'slash', anim: 'slashL' }, { time: 0.6, range: 2.8, arcDeg: 360, damage: 2, hit: 'slash', anim: 'spin', knock: 10 }],
  heavy: { time: 0.7, range: 3.2, arcDeg: 360, damage: 3, hit: 'slash', anim: 'spin', knock: 12, charge: 0.6 },
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const sh = kit.cyl(0.035, 0.04, 1.3, F.m(GL.woodDark), 6); sh.position.y = -0.25; g.add(sh); const bl = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 4, 16, Math.PI * 0.75), F.m(0xc8d0e0, { emissive: GL.slime, emissiveIntensity: 0.25 })); bl.scale.set(1, 1, 0.5); bl.position.set(-0.4,.954,0); bl.rotation.z = 0.1; g.add(bl); const band = kit.cyl(0.05, 0.05, 0.06, emis(F, GL.slime, 1), 8); band.position.y = 0.95; g.add(band); return g; },
});
export const candleStaff = defineWeapon({
  id: 'gloom_candle_staff', franchise: FR, label: 'Candle Staff', kind: 'tool', fireRate: 1.5, color: GL.flame, tier: 1, tags: ['light', 'staff', 'candle'],
  description: 'Lit staff (counts as lantern light). Attack plants a candle on the ground: a light bubble that keeps Shylights solid (max 3).',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const st = kit.cyl(0.035, 0.045, 1.2, F.m(GL.wood), 6); st.position.y = -0.3; g.add(st); const cup = kit.cyl(0.1, 0.06, 0.08, F.m(GL.gold), 8); cup.position.y = 0.9; g.add(cup); const c = candle(kit, F, 0.2, 0.06); c.position.y = 0.96; const wick=kit.cyl(.009,.009,.045,F.m(GL.woodDark),5);wick.position.y=.187;c.add(wick);g.add(c); return g; },
  onUse(p, ctx) {
    const x = p.pos.x + Math.sin(p.yaw) * 1.1, z = p.pos.z + Math.cos(p.yaw) * 1.1; let y = p.pos.y;
    try { const g = ctx.world?.groundAt?.(x, z, p.pos.y + 1, 3); if (g) y = g.y ?? g; } catch (e) {}
    ctx.spawn?.('gloom_planted_candle', { pos: [x, y, z] }); sfx(ctx, 'fire', { pos: p.pos, pitch: 1.4 }); fx(ctx, 'ember', _v.set(x, y + 0.5, z), { count: 8 });
  },
});
export const bellHammer = defineWeapon({
  id: 'gloom_bell_hammer', franchise: FR, label: 'Bell Hammer', kind: 'melee', fireRate: 1.6, color: GL.gold, tier: 1, tags: ['hammer', 'bell', 'stun'],
  description: 'Bonk! Every swing rings a bell that stuns spooks in a ring around you',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const h = kit.cyl(0.04, 0.04, 0.8, F.m(GL.wood), 6); h.position.y = -0.2; g.add(h); const bell = kit.cone(0.22, 0.32, F.m(GL.gold), 12); bell.rotation.z = Math.PI / 2; bell.position.set(0.16, 0.6, 0); g.add(bell); const back = kit.cyl(0.12, 0.12, 0.2, F.m(GL.gold), 10); back.rotation.z = Math.PI / 2; back.position.set(-0.05, 0.6, 0); g.add(back); return g; },
  onUse(p, ctx) {
    ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 2.0, arcDeg: 120, hit: { kind: 'blunt', damage: 2, knock: 8 }, owner: p });
    const c = chest(p); sfx(ctx, 'clang', { pos: c, pitch: 0.7 }); fx(ctx, 'ring', c, { size: 4, color: GL.gold }); fx(ctx, 'slashArc', c, { size: 2 });
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 4.5, (e) => e.isGloom && !e.dead) || []) stunEnemy(e, 1.6);
  },
});
export const ghostNet = defineWeapon({ id: 'gloom_ghost_net', franchise: FR, label: 'Ghost Net', kind: 'ranged', projectile: 'gloom_net', fireRate: 1.6, color: 0xc0c8e0, tier: 0, tags: ['net', 'ghost', 'catch'],
  description: 'Fling a silvery net: double damage to ghosts',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const h = kit.cyl(0.03, 0.03, 0.8, F.m(GL.wood), 6); h.rotation.x = Math.PI / 2; h.position.z = -0.2; g.add(h); const ring = kit.torus(0.22, 0.025, F.m(0xc0c8e0)); ring.position.set(0, -0.22, 0.75); g.add(ring); const mesh = kit.blob(0.2, F.m(0xe8e0d0, { transparent: true, opacity: 0.6 }), undefined, 1, 0.5, 1); mesh.position.set(0, -0.1, 0.75); g.add(mesh); return g; } });
export const batapult = defineWeapon({ id: 'gloom_bat_a_pult', franchise: FR, label: 'Bat-a-pult', kind: 'ranged', projectile: 'gloom_friend_bat', fireRate: 2.5, ammo: 24, color: GL.plum, tier: 2, tags: ['slingshot', 'bat', 'homing'],
  description: 'Slingshot that launches friendly homing bats (24 bats)',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const y = kit.cyl(0.035, 0.04, 0.3, F.m(GL.woodDark), 6); y.position.y = -0.3; g.add(y); for (const sx of [-1, 1]) { const a = kit.cyl(0.03, 0.03, 0.3, F.m(GL.woodDark), 6); a.rotation.z = sx * 0.5; a.position.set(sx * 0.04, 0, 0); g.add(a); } const band = kit.box(0.32, 0.03, 0.03, F.m(GL.red)); band.position.set(0, 0.24, 0); g.add(band); const bat = kit.sphere(0.07, F.m(GL.plum)); bat.position.set(0, 0.22, -0.05); g.add(bat); return g; } });
export const wispWand = defineWeapon({ id: 'gloom_wisp_wand', franchise: FR, label: 'Wisp Wand', kind: 'ranged', projectile: 'gloom_wisp_bolt', fireRate: 4, color: GL.slime, tier: 0, tags: ['wand', 'magic', 'homing'],
  description: 'Bone wand that flicks seeking green wisps',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const w = kit.cyl(0.025, 0.035, 0.5, F.m(GL.bone), 6); w.rotation.x = Math.PI / 2; w.position.z = -0.1; g.add(w); const tip = wisp(kit, F, 0.06); tip.position.set(0, -0.06, 0.42); g.add(tip); return g; } });
export const seedSpitter = defineWeapon({ id: 'gloom_seed_spitter', franchise: FR, label: 'Pumpkin Seed Spitter', kind: 'ranged', projectile: 'gloom_pumpkin_seed', fireRate: 8, auto: true, spread: 6, ammo: 120, color: GL.pumpkin, tier: 1, tags: ['blaster', 'pumpkin', 'auto'],
  description: 'Hollow pumpkin blaster: rapid-fire seeds (120)',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const p = pumpkin(kit, F, 0.16, { face: false }); p.position.set(0, -0.12, -0.1); g.add(p); const b = kit.cyl(0.04, 0.05, 0.4, F.m(GL.moss), 8); b.rotation.x = Math.PI / 2; b.position.z = 0.05; g.add(b); return g; } });
export const moonSickle = defineWeapon({ id: 'gloom_moon_sickle', franchise: FR, label: 'Moon Sickle', kind: 'ranged', projectile: 'gloom_moon_sliver', fireRate: 1.4, color: 0xfff4c2, tier: 2, tags: ['sickle', 'light', 'pierce'],
  description: 'Throw piercing slivers of moonlight (great against ghosts)',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const h = kit.cyl(0.03, 0.035, 0.3, F.m(GL.woodDark), 6); h.position.y = -0.15; g.add(h); const bl = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 4, 14, Math.PI), kit.glow(0xfff4c2)); bl.position.set(-0.2, 0.15, 0); g.add(bl); return g; } });
export const shadowCloak = defineWeapon({ id: 'gloom_shadow_cloak', franchise: FR, label: 'Shadow Cloak', kind: 'tool', slot: 'back', color: GL.plum, tier: 2, tags: ['cloak', 'stealth', 'cape'],
  description: 'Back item: while you stand (almost) still, Gloomwick spooks cannot see you',
  passive(p, ctx, dt) { const still = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0) < 1.2; try { p.model?.setOpacity?.(still ? 0.45 : 1); } catch (e) {} },
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); // a flared hooded cape: dark outside, plum lining, glowing clasp
    const c = kit.mesh(new THREE.CylinderGeometry(0.14, 0.42, 0.85, 16, 1, true, Math.PI - 1.9, 3.8).translate(0, -0.43, 0), F.m(GL.deep, { side: THREE.DoubleSide })); g.add(c); const l = kit.mesh(new THREE.CylinderGeometry(0.13, 0.4, 0.8, 16, 1, true, Math.PI - 1.8, 3.6).translate(0, -0.42, 0), F.m(GL.plum, { side: THREE.BackSide })); g.add(l);
    const hood = kit.mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-1.2), F.m(GL.deep, { side: THREE.DoubleSide })); hood.position.set(0, 0.02, -0.1); g.add(hood); const clasp = kit.sphere(0.06, emis(F, GL.slime, 1)); clasp.position.set(0, 0.0, 0.05); g.add(clasp); return g; } });
export const garlic = defineWeapon({ id: 'gloom_garlic_garland', franchise: FR, label: 'Garlic Garland', kind: 'tool', slot: 'back', color: 0xfff6e0, tier: 1, tags: ['garlic', 'aura', 'repel'],
  description: 'Back item: smelly aura that makes Gloomwick spooks keep their distance',
  passive(p, ctx, dt) { if (Math.random() < dt * 3) fx(ctx, 'sparkle', _v.set(p.pos.x, p.pos.y + 1.2, p.pos.z), { count: 1, color: 0xfff6e0 }); },
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const b = kit.blob(0.08, F.m(0xfff6e0), undefined, 1, 1.2, 1); b.position.set(Math.sin(a) * 0.22, -0.1, Math.cos(a) * 0.22); g.add(b); const tip = kit.cone(0.03, 0.06, F.m(0xfff6e0), 5); tip.position.set(Math.sin(a) * 0.22, 0.09, Math.cos(a) * 0.22); g.add(tip); } const rope = kit.torus(0.22, 0.015, F.m(GL.moss)); rope.geometry.translate(0, -(0.22 + 0.015), 0); rope.rotation.x = Math.PI / 2; g.add(rope); return g; } });
export const broomSweep = defineWeapon({ id: 'gloom_sweeping_broom', franchise: FR, label: 'Sweeping Broom', kind: 'melee', color: GL.gold, tier: 0, tags: ['broom', 'blunt'],
  description: 'Big bristly broom: knocks spooks far away',
  combo: [{ time: 0.38, range: 2.2, arcDeg: 140, damage: 1, hit: 'blunt', knock: 10, anim: 'slashR' }, { time: 0.38, range: 2.2, arcDeg: 140, damage: 1, hit: 'blunt', knock: 10, anim: 'slashL' }],
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const s = kit.cyl(0.03, 0.035, 1.1, F.m(GL.wood), 6); s.position.y = -0.3; g.add(s); const br = kit.cone(0.18, 0.4, F.m(GL.gold), 8); br.rotation.x = Math.PI; br.position.y = 1.2; g.add(br); const tie = kit.cyl(0.07, 0.07, 0.06, F.m(GL.red), 8); tie.position.y = 0.78; g.add(tie); return g; } });
export const howlHorn = defineWeapon({ id: 'gloom_howl_horn', franchise: FR, label: 'Howl Horn', kind: 'tool', fireRate: 0.5, color: GL.lilac, tier: 2, tags: ['horn', 'fear'],
  description: 'Blow a spooky AWOOO: nearby enemies flee in fright for 3 s',
  buildMesh: (kit) => { const F = gk(kit); const g = kit.group(); const h = kit.cone(0.12, 0.5, F.m(GL.bone), 10); h.rotation.x = -Math.PI / 2; h.position.z = 0.25; g.add(h); const band = kit.torus(0.09, 0.02, F.m(GL.gold)); band.position.set(0, -0.09, 0.1); g.add(band); return g; },
  onUse(p, ctx) { const c = chest(p); sfx(ctx, 'roar', { pos: c, pitch: 1.4 }); fx(ctx, 'ring', c, { size: 6, color: GL.lilac }); for (const e of ctx.world?.entitiesInRadius?.(p.pos, 7, (e) => e.isEnemy && !e.dead) || []) fearEnemy(e, 3, p.pos); } });

// ================================================================ throwables
export const pumpkinBomb = defineProp({ id: 'gloom_pumpkin_bomb', franchise: FR, label: 'Pumpkin Bomb', category: 'items', radius: 0.35, mass: 1.2, bounce: 0.3, shape: 'ball', carry: 'overhead', kickable: true, fuse: 3, blast: 3, respawn: true, tier: 0, tags: ['bomb', 'pumpkin', 'explosive'],
  description: 'Jack-o-lantern with a fizzing fuse: pick it up, throw it, BOOM (respawns)',
  buildMesh: (kit) => { const F = gk(kit); const spin = kit.group(); spin.name = 'spin'; const p = pumpkin(kit, F, 0.3, { angry: true }); spin.add(p); const fuse = kit.cyl(0.02, 0.02, 0.2, F.m(GL.iron), 4); fuse.position.set(0.12, 0.5, 0); fuse.rotation.z = -0.4; spin.add(fuse); const spark = kit.sphere(0.05, emis(F, GL.flame, 1.5)); spark.position.set(0.2, 0.68, 0); spin.add(spark); return kit.group(spin); } });
export const miniPumpkin = defineProp({ id: 'gloom_throw_pumpkin', franchise: FR, label: 'Throwing Pumpkin', category: 'items', radius: 0.3, mass: 0.8, bounce: 0.35, shape: 'ball', carry: 'overhead', kickable: true, hit: { kind: 'ball', damage: 1 }, tier: 0, tags: ['pumpkin', 'throw'],
  description: 'Plump pumpkin to carry, kick or chuck at spooks',
  buildMesh: (kit) => { const F = gk(kit); const spin = kit.group(); spin.name = 'spin'; spin.add(pumpkin(kit, F, 0.26, { face: false })); return kit.group(spin); } });
export const skullBall = defineProp({ id: 'gloom_skull_ball', franchise: FR, label: 'Skull Ball', category: 'sports', radius: 0.32, mass: 0.5, bounce: 0.7, shape: 'ball', carry: 'overhead', kickable: true, tier: 0, tags: ['ball', 'skull', 'bone'],
  description: 'Bouncy giggling skull: kick it into a goal!',
  buildMesh: (kit) => { const F = gk(kit); const spin = kit.group(); spin.name = 'spin'; const s = kit.sphere(0.32, F.m(GL.bone)); spin.add(s); for (const sx of [-1, 1]) { const e = kit.sphere(0.08, F.m(GL.deep)); e.position.set(sx * 0.12, 0.38, 0.25); spin.add(e); } const n = kit.cone(0.04, 0.06, F.m(GL.deep), 3); n.position.set(0, 0.25, 0.3); spin.add(n); for (let i = 0; i < 4; i++) { const t = kit.box(0.05, 0.06, 0.04, F.m(0xffffff)); t.position.set(-0.08 + i * 0.055, 0.12, 0.29); spin.add(t); } return kit.group(spin); } });
export const potion = defineProp({ id: 'gloom_potion_bottle', franchise: FR, label: 'Bubbling Potion', category: 'items', radius: 0.22, height: 0.6, mass: 0.4, bounce: 0.1, shape: 'oval', carry: 'hand', kickable: false, hit: { kind: 'magic', damage: 2 }, tier: 1, tags: ['potion', 'throw', 'splash'],
  description: 'Throw it: shatters in a green splash that stuns spooks',
  onImpact(prop, hit, ctx) { if ((hit?.speed ?? 0) < 6) return; const p = prop.pos.clone().setY(prop.pos.y + 0.3); fx(ctx, 'splash', p, { count: 16, color: GL.slime }); fx(ctx, 'magic', p, { count: 14, color: GL.slime }); sfx(ctx, 'break', { pos: p, pitch: 1.5 }); for (const e of ctx.world?.entitiesInRadius?.(p, 2.5, (e) => e.isEnemy && !e.dead) || []) { stunEnemy(e, 2); try { e.onHit?.({ kind: 'magic', damage: 1, from: ctx.player, dir: new THREE.Vector3(0, 0, 1) }, ctx); } catch (err) {} } prop.pos.copy(prop.home); prop.body?.vel?.set(0, 0, 0); },
  buildMesh: (kit) => { const F = gk(kit); const spin = kit.group(); spin.name = 'spin'; const b = kit.sphere(0.2, F.m(0xbfe8ff, { transparent: true, opacity: 0.55 })); spin.add(b); const liq = kit.sphere(0.16, emis(F, GL.slime, 0.8)); liq.position.y = 0.02; spin.add(liq); const neck = kit.cyl(0.06, 0.08, 0.15, F.m(0xbfe8ff, { transparent: true, opacity: 0.55 }), 8); neck.position.y = 0.36; spin.add(neck); const cork = kit.cyl(0.065, 0.06, 0.08, F.m(GL.wood), 8); cork.position.y = 0.5; spin.add(cork); return kit.group(spin); } });

export const PROJECTILES = [projGoo, projPlate, projWail, projHex, projVesper, projPumpkinHead, projVac, projNet, projBat, projWisp, projSeed, projMoon];
export const WEAPONS = [lantern, spookVac, silverRapier, scythe, candleStaff, bellHammer, ghostNet, batapult, wispWand, seedSpitter, moonSickle, shadowCloak, garlic, broomSweep, howlHorn];
export const PROPS = [pumpkinBomb, miniPumpkin, skullBall, potion];
export { gloomLive };
