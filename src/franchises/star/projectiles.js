// Starhopper projectiles (hidden parts spawned by ctx.combat.fire). Player gear and enemies share these.
import * as THREE from 'three';
import { defineProjectile } from '../../systems/api.js';
import { SF, glowMat, at, CYAN, ORANGE, RED, VIOLET, LIME } from './models.js';

const bolt = (kit, c, len = 0.5, r = 0.09) => { const g = kit.group(); const m = kit.capsule(r, len, glowMat(kit, c, 1.2)); m.rotation.x = Math.PI / 2; m.position.set(0, r, -len / 2); m.castShadow = false; g.add(m); return g; };
const orb = (kit, c, r) => { const g = kit.group(); const m = kit.sphere(r, glowMat(kit, c, 1)); m.castShadow = false; g.add(m); const h = kit.sphere(r * 1.5, kit.mat(c, { transparent: true, opacity: 0.3, emissive: c, depthWrite: false })); h.position.y = -r * 0.5; h.castShadow = false; g.add(h); return g; };
const _v = new THREE.Vector3();

export const pipBolt = defineProjectile({ id: 'star_pip_bolt', franchise: 'star', speed: 30, radius: 0.15, life: 1.4, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: CYAN, buildMesh: (kit) => bolt(kit, CYAN) });
export const pulseBolt = defineProjectile({ id: 'star_pulse_bolt', franchise: 'star', speed: 38, radius: 0.12, life: 1.1, hit: { kind: 'shot', damage: 1 }, color: 0xbff6ff, buildMesh: (kit) => bolt(kit, 0xbff6ff, 0.6, 0.07) });
export const scatterPellet = defineProjectile({ id: 'star_scatter_pellet', franchise: 'star', speed: 26, radius: 0.13, life: 0.45, hit: { kind: 'shot', damage: 1 }, color: ORANGE, buildMesh: (kit) => orb(kit, ORANGE, 0.1) });
export const rocket = defineProjectile({
  id: 'star_rocket', franchise: 'star', speed: 17, radius: 0.2, life: 3, homing: 3, splash: 2.4, hit: { kind: 'explosion', damage: 2 }, trail: 'smoke', color: ORANGE,
  buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); const b = kit.capsule(0.11, 0.35, F.m('hull')); b.rotation.x = Math.PI / 2; b.position.set(0, 0.1, -0.2); g.add(b); const n = kit.cone(0.11, 0.18, F.m('accent'), 10); n.rotation.x = Math.PI / 2; n.position.set(0, 0.21, 0.28); g.add(n); const fl = kit.sphere(0.09, glowMat(kit, ORANGE)); fl.position.set(0, 0.12, -0.42); fl.castShadow = false; g.add(fl); return g; },
});
export const enemyBolt = defineProjectile({ id: 'star_enemy_bolt', franchise: 'star', speed: 14, radius: 0.18, life: 2.2, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: RED, buildMesh: (kit) => bolt(kit, RED, 0.45, 0.12) });
export const plasmaOrb = defineProjectile({ id: 'star_plasma_orb', franchise: 'star', speed: 9, radius: 0.32, life: 4, homing: 0.8, hit: { kind: 'shock', damage: 1 }, trail: 'magic', color: VIOLET, buildMesh: (kit) => orb(kit, VIOLET, 0.26) });
export const crateLob = defineProjectile({
  id: 'star_crate_lob', franchise: 'star', speed: 12, gravity: 20, radius: 0.36, life: 3, hit: { kind: 'blunt', damage: 1 }, color: ORANGE,
  buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(F.panel(0.62, 0.62, 0.62, 'accent', 0.08)); g.add(at(F.trim(0.66, 0.1, 0.66, 'navy'), 0, 0.26, 0)); return g; },
  onImpact: (p, info, ctx) => { try { ctx.particles?.burst('debris', info.point, { count: 8, color: ORANGE }); ctx.audio?.play('crash', { pos: info.point }); } catch (e) {} },
});
export const foamGlob = defineProjectile({
  id: 'star_foam_glob', franchise: 'star', speed: 15, gravity: 14, radius: 0.24, life: 1.6, hit: { kind: 'ice', damage: 1, element: 'ice' }, color: 0xdff8ff,
  buildMesh: (kit) => orb(kit, 0xdff8ff, 0.2),
  onImpact: (p, info, ctx) => {
    const pt = info.point; if (!pt) return;
    try { ctx.spawn?.('star_foam_platform', { pos: [pt.x, pt.y - 0.3, pt.z], props: {} }); ctx.particles?.burst('ice', pt, { count: 8 }); ctx.audio?.play('freeze', { pos: pt }); } catch (e) {}
  },
});
export const meteor = defineProjectile({
  id: 'star_meteor', franchise: 'star', speed: 24, radius: 0.5, life: 3, splash: 2.6, hit: { kind: 'explosion', damage: 2 }, trail: 'ember', color: ORANGE,
  buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(kit.blob(0.45, F.m('rock'), undefined, 1, 0.9, 1)); const h = kit.sphere(0.55, kit.mat(ORANGE, { transparent: true, opacity: 0.45, emissive: ORANGE, depthWrite: false })); h.position.y = -0.1; h.castShadow = false; g.add(h); return g; },
});
export const tetherBolt = defineProjectile({
  id: 'star_tether_bolt', franchise: 'star', speed: 40, radius: 0.14, life: 0.6, hit: { kind: 'shot', damage: 0 }, color: LIME, buildMesh: (kit) => orb(kit, LIME, 0.12),
  onImpact: (proj, info, ctx) => {
    const pl = ctx.player; if (!pl || pl.dead) return;
    const e = info.entity;
    if (e && e !== pl && e.body) {
      // yank the target toward the player
      _v.set(pl.pos.x - e.pos.x, 0, pl.pos.z - e.pos.z); const d = _v.length() || 1; _v.multiplyScalar(Math.min(16, 4 + d * 1.2) / d);
      if (e.impulse) e.impulse(_v.setY(6), pl); else { e.body.vel.x = _v.x; e.body.vel.z = _v.z; e.body.vel.y = 7; e.body.grounded = false; }
      try { ctx.audio?.play('whoosh', { pos: e.pos }); } catch (er) {}
    } else if (info.point && !info.expired) {
      // anchor hit: reel the player toward the point
      _v.set(info.point.x - pl.pos.x, info.point.y - pl.pos.y, info.point.z - pl.pos.z); const d = _v.length();
      if (d > 1.5) { _v.multiplyScalar(Math.min(22, 8 + d) / d); _v.y = Math.max(_v.y, 6); try { pl.launch?.(_v.clone(), { lockMs: 250 }); ctx.audio?.play('whoosh', { pos: pl.pos }); } catch (er) {} }
    }
  },
});
export const droneBolt = defineProjectile({ id: 'star_drone_bolt', franchise: 'star', speed: 28, radius: 0.1, life: 1.2, hit: { kind: 'shot', damage: 1 }, color: LIME, buildMesh: (kit) => bolt(kit, LIME, 0.3, 0.06) });

export const PROJECTILES = [pipBolt, pulseBolt, scatterPellet, rocket, enemyBolt, plasmaOrb, crateLob, foamGlob, meteor, tetherBolt, droneBolt];
