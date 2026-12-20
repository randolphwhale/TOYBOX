import {weaponShot} from '../../systems/rangedTuning.js';
import {drawString} from '../../systems/weaponMotion.js';
import {rodBetween} from '../../gfx/gearMesh.js';
// realm gear: projectiles + swords, polearms, axes, hammers, bows, shields, wands & staves (defineWeapon/defineProjectile).
// Weapon meshes: built upright (grip at origin, business end toward +Y), ~1 m scale.
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { ARCHETYPES } from '../../systems/weapons.js';
import { C, R, glowMat, curse } from './common.js';

// ------------------------------------------------------------------ mesh builders
function sword(kit, o = {}) {
  const F = R(kit); const g = kit.group();
  const len = o.len ?? 0.8, w = o.w ?? 0.1, blade = o.blade ?? C.steel;
  const bm = o.glow ? glowMat(F, blade, 0.7) : F.m(blade);
  const grip = kit.cyl(0.035, 0.035, o.grip ?? 0.22, F.m(o.gripC ?? C.leather), 8); g.add(grip);
  const pom = kit.sphere(0.05, F.m(o.pommel ?? C.gold)); pom.position.y = -0.06; g.add(pom);
  const gy = (o.grip ?? 0.22);
  const guard = kit.roundedBox(o.guardW ?? 0.34, 0.06, 0.08, 0.025, F.m(o.guardC ?? C.gold)); guard.position.y = gy; g.add(guard);
  if (o.curve) {
    const segs = 4;
    for (let i = 0; i < segs; i++) { const s = kit.box(w * (1 - i * 0.12), len / segs + 0.02, 0.03, bm); s.position.set(Math.sin((i / segs) * 0.9) * o.curve, gy + 0.05 + (i * len) / segs, 0); s.rotation.z = -i * 0.12 * (o.curve / 0.1); g.add(s); }
  } else {
    const b = kit.box(w, len, 0.03, bm); b.position.y = gy + 0.05; g.add(b);
    const tip = kit.cone(w * 0.72, w * 1.3, bm, 4); tip.position.y = gy + 0.041 + len; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.3; g.add(tip);
    const fuller = kit.box(w * 0.22, len * 0.75, 0.046, F.m(o.fuller ?? 0x9aa0ad)); fuller.position.y = gy + 0.1; g.add(fuller);
  }
  if (o.gem) { const gm = kit.sphere(0.045, glowMat(F, o.gem, 1)); gm.position.set(0, gy - 0.015, 0.04); g.add(gm); }
  if (o.runes) for (let i = 0; i < 3; i++) { const r = kit.box(w * 0.4, 0.05, 0.04, glowMat(F, o.runes, 1)); r.position.y = gy + 0.2 + i * len * 0.25; g.add(r); }
  if (o.wavy) for (let i = 0; i < 4; i++) { const n = kit.box(0.04, 0.06, 0.035, bm); n.position.set((i % 2 ? 1 : -1) * w * 0.55, gy + 0.18 + i * len * 0.2, 0); g.add(n); }
  return g;
}
function pole(kit, F, len, c = C.wood) { const p = kit.cyl(0.035, 0.035, len, F.m(c), 8); p.position.y = -0.2; return p; }
function hammer(kit, o = {}) {
  const F = R(kit); const g = kit.group(pole(kit, F, o.len ?? 1.0, o.shaft ?? C.woodDark));
  const top = (o.len ?? 1.0) - 0.25;
  const head = kit.roundedBox(o.hw ?? 0.42, o.hh ?? 0.24, o.hd ?? 0.24, 0.05, F.m(o.head ?? C.steelDark)); head.position.y = top; g.add(head);
  const band = kit.box((o.hw ?? 0.42) + 0.02, 0.06, (o.hd ?? 0.24) + 0.02, F.m(o.band ?? C.gold)); band.position.y = top + (o.hh ?? 0.24) / 2 - 0.03; g.add(band);
  if (o.spike) { const s = kit.cone(0.06, 0.22, F.m(C.steel), 6); s.position.y = top + (o.hh ?? 0.24); g.add(s); }
  if (o.glow) { const r = kit.box(0.12, 0.12, (o.hd ?? 0.24) + 0.03, glowMat(F, o.glow, 1)); r.position.y = top - 0.064; g.add(r); }
  return g;
}
function axe(kit, o = {}) {
  const F = R(kit); const g = kit.group(pole(kit, F, o.len ?? 0.95, C.wood));
  const top = (o.len ?? 0.95) - 0.35;
  for (const s of o.double ? [-1, 1] : [1]) {
    const blade = kit.roundedBox(0.3, 0.34, 0.04, 0.03, F.m(o.blade ?? C.steel)); blade.position.set(s * 0.17, top, 0); g.add(blade);
    const edge = kit.box(0.04, 0.38, 0.05, F.m(0xeef1f6)); edge.position.set(s * 0.32, top - 0.02, 0); g.add(edge);
  }
  const cap = kit.cyl(0.06, 0.06, 0.16, F.m(C.gold), 8); cap.position.y = top + 0.02; g.add(cap);
  return g;
}
function spear(kit, o = {}) {
  const F = R(kit); const g = kit.group(pole(kit, F, o.len ?? 1.5, o.shaft ?? C.wood));
  const top = (o.len ?? 1.5) - 0.2;
  const head = kit.cone(0.08, 0.36, F.m(o.head ?? C.steel), 4); head.position.y = top; g.add(head);
  const col = kit.cyl(0.05, 0.05, 0.08, F.m(C.gold), 8); col.position.y = top - 0.05; g.add(col);
  if (o.pennant) { const p = kit.box(0.02, 0.18, 0.26, F.m(o.pennant)); p.position.set(0, top - 0.25, 0.14); g.add(p); }
  if (o.halberd) { const b = kit.roundedBox(0.28, 0.26, 0.04, 0.03, F.m(C.steel)); b.position.set(0.16, top - 0.2, 0); g.add(b); const hook = kit.cone(0.05, 0.16, F.m(C.steel), 4); hook.position.set(-0.1, top - 0.12, 0); hook.rotation.z = Math.PI / 2; g.add(hook,rodBetween(kit,[.05,top-.12,0],[-.112,top-.12,0],.039,F.m(C.gold),8)); }
  if (o.lance) { const cone = kit.cone(0.16, 1.0, F.m(o.lance), 12); cone.position.y = 0.2; g.add(cone); const vam = kit.cone(0.22, 0.2, F.m(C.steel), 12); vam.position.y = 0.05; vam.rotation.x = Math.PI; g.add(vam); }
  return g;
}
function bow(kit, o = {}) {
  // The hand surrounds the riser at the origin and the arrow flies down
  // +Z. Anchor both string segments to the actual recurved tips.
  const F=R(kit),g=kit.group(),quick=!!o.gem;
  const half=quick?.427:.584,rest=quick?-.173:-.241;
  const wood=F.m(o.wood??C.woodDark),trim=F.m(C.gold);
  const glow=quick?glowMat(F,o.gem,1):F.m(C.steel);
  const lines=[];
  const grip=kit.cyl(.043,.043,.174,F.m(C.leather),9);
  grip.position.set(0,-.087,.023);g.add(grip);
  for(const s of [-1,1]){
    const tip=new THREE.Vector3(0,s*half,rest);
    const curve=new THREE.CubicBezierCurve3(new THREE.Vector3(0,s*.081,.023),
      new THREE.Vector3(0,s*half*.7,.065),new THREE.Vector3(0,s*half*.80,rest-.112),tip);
    const limb=kit.mesh(new THREE.TubeGeometry(curve,12,.028,7,false),wood);
    const band=kit.cyl(.048,.048,.035,trim,9);
    band.position.set(0,s*.082-.0175,.023);
    const cap=kit.mesh(new THREE.OctahedronGeometry(.043),quick?glow:trim);
    cap.position.copy(tip);
    const line=kit.mesh(new THREE.CylinderGeometry(.007,.007,1,6),F.m(C.cream));
    lines.push(line);g.add(limb,band,cap,line);
    if(quick){
      const gem=kit.mesh(new THREE.OctahedronGeometry(.058),glow);
      gem.position.copy(curve.getPoint(.53));gem.scale.y=1.5;g.add(gem);
    }
  }
  const load=kit.group();
  const length=quick?.727:.983;
  const shaft=kit.cyl(.015,.015,length,F.m(C.wood),7);shaft.rotation.x=Math.PI/2;
  const tip=kit.cone(.049,.125,glow,6);tip.rotation.x=Math.PI/2;tip.position.z=length;
  const feather=kit.box(.014,.09,.128,F.m(quick?C.flame:C.leaf));feather.position.set(0,-.045,.091);
  load.add(shaft,tip,feather);load.position.y=.105;g.add(load);
  g.stockDraw={lines,load,half,rest,pull:quick?.308:.407};
  drawString(g,0);return g;
}
function crossbow(kit) {
  const F = R(kit); const g = kit.group();
  const stock = kit.roundedBox(0.1, 0.1, 0.7, 0.03, F.m(C.wood)); g.add(stock);
  const limb = kit.roundedBox(0.7, 0.05, 0.08, 0.02, F.m(C.steelDark)); limb.position.set(0, 0.05, 0.28); g.add(limb);
  const bolt = kit.box(0.03, 0.03, 0.5, F.m(C.steel)); bolt.position.set(0, .092, 0.1); g.add(bolt);
  for(const side of [-1,1])g.add(rodBetween(kit,[side*.328,.081,.28],[0,.107,-.15],.009,F.m(C.cream)));
  return g;
}
function shield(kit, o = {}) {
  const F = R(kit); const g = kit.group();
  if (o.round) {
    const d = kit.cyl(o.r ?? 0.3, o.r ?? 0.3, 0.06, F.m(o.face ?? C.wood), 18); d.rotation.x = Math.PI / 2; d.position.set(0, 0.3, 0); g.add(d);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(o.r ?? 0.3, 0.03, 6, 20), F.m(C.steelDark)); rim.position.set(0, 0.3, 0.03); g.add(rim);
    const boss = kit.sphere(0.08, F.m(C.gold)); boss.position.set(0, 0.22, 0.03); g.add(boss);
  } else {
    const top = kit.roundedBox(0.56, 0.42, 0.07, 0.04, F.m(o.face ?? C.purple)); top.position.y = 0.32; g.add(top);
    const tip = kit.cone(0.28, 0.36, F.m(o.face ?? C.purple), 4); tip.rotation.set(Math.PI, Math.PI / 4, 0); tip.scale.z = 0.18; tip.position.y = 0.34; g.add(tip);
    const band = kit.box(0.08, 0.72, 0.09, F.m(o.band ?? C.gold)); band.position.y = 0.02; g.add(band);
    const bar = kit.box(0.56, 0.08, 0.09, F.m(o.band ?? C.gold)); bar.position.y = 0.54; g.add(bar);
    if (o.emblem) { const e = kit.sphere(0.07, glowMat(F, o.emblem, 1)); e.position.set(0, 0.48, 0.05); g.add(e); }
  }
  return g;
}
function wand(kit, o = {}) {
  const F = R(kit); const g = kit.group();
  const s = kit.cyl(0.025, 0.035, o.len ?? 0.5, F.m(o.wood ?? C.woodDark), 8); g.add(s);
  const orb = kit.sphere(o.orb ?? 0.07, glowMat(F, o.color ?? C.purpleLight, 1)); orb.position.y = (o.len ?? 0.5); g.add(orb);
  if (o.staff) {
    const collar=kit.cyl(.086,.034,.084,F.m(C.gold),10);
    collar.position.y=(o.len??.5)-.093;g.add(collar);
    for (let i = 0; i < 3; i++) { const p = kit.cone(0.025, 0.16, F.m(C.gold), 5); const a = (i / 3) * Math.PI * 2; p.position.set(Math.sin(a) * 0.07, (o.len ?? 0.5) - 0.05, Math.cos(a) * 0.07); p.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); g.add(p); } }
  return g;
}
function flail(kit) {
  const F = R(kit); const g = kit.group(kit.cyl(0.035, 0.035, 0.4, F.m(C.wood), 8));
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 4, 8), F.m(C.steelDark)); l.position.set(0.05 * i, 0.42 + i * 0.07, 0); l.rotation.y = i % 2 ? Math.PI / 2 : 0; g.add(l); }
  const ball = kit.sphere(0.13, F.m(C.steelDark)); ball.position.set(0.22, 0.6, 0); g.add(ball);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) { const s = kit.cone(0.035, 0.09, F.m(C.steel), 5); s.position.set(0.22 + x * 0.12, 0.73 + y * 0.12 - (y ? 0 : 0.0), z * 0.12); s.rotation.set(z * Math.PI / 2, 0, -x * Math.PI / 2); g.add(s); }
  return g;
}
function mace(kit, o = {}) {
  const F = R(kit); const g = kit.group(kit.cyl(0.035, 0.035, 0.6, F.m(C.woodDark), 8));
  const h = kit.sphere(0.13, F.m(o.head ?? C.steelDark)); h.position.y = 0.55; g.add(h);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const f = kit.box(0.04, 0.22, 0.12, F.m(C.steel)); f.position.set(Math.sin(a) * 0.12, 0.58, Math.cos(a) * 0.12); f.rotation.y = a; g.add(f); }
  if (o.glow) { const s = kit.sphere(0.06, glowMat(F, o.glow, 1)); s.position.y = 0.8; g.add(s); }
  return g;
}
function dagger(kit, o = {}) { const s = sword(kit, { len: 0.36, w: 0.08, grip: 0.14, guardW: 0.2, ...o }); return s; }
function twin(kit, o) { const a = dagger(kit, o); const b = dagger(kit, o); a.position.x = -0.12; b.position.x = 0.12; a.rotation.z = 0.25; b.rotation.z = -0.25; return kit.group(a, b); }

// ------------------------------------------------------------------ projectiles
const arrowMesh = (fl = C.green) => (kit) => {
  const F = R(kit); const g = kit.group();
  const s = kit.box(0.04, 0.04, 0.7, F.m(C.wood)); s.position.y = 0.1; g.add(s);
  const h = kit.cone(0.06, 0.16, F.m(C.steel), 4); h.rotation.x = Math.PI / 2; h.position.set(0, 0.12, 0.35); g.add(h);
  for (const sx of [-1, 1]) { const f = kit.box(0.1, 0.02, 0.14, F.m(fl)); f.position.set(sx * 0.04, 0.12, -0.3); g.add(f); }
  return g;
};
const orb = (c, r = 0.25) => (kit) => { const F = R(kit); const g = kit.group(); const s = kit.sphere(r, glowMat(F, c, 1.2)); s.castShadow = false; g.add(s); const h = kit.sphere(r * 1.5, kit.glow(c, { opacity: 0.35 })); h.position.y = -r * 0.5; h.castShadow = false; g.add(h); return g; };
const shard = (c) => (kit) => { const F = R(kit); const g = kit.group(); const s = kit.cone(0.14, 0.6, glowMat(F, c, 0.9), 5); s.rotation.x = Math.PI / 2; s.position.set(0, 0.14, -0.2); s.castShadow = false; g.add(s); return g; };

export const P_ARROW = defineProjectile({ id: 'realm_arrow', franchise: 'realm', speed: 34, gravity: 6, radius: 0.12, life: 2.2, hit: { kind: 'pierce', damage: 1 }, trail: 'trail', color: C.cream, buildMesh: arrowMesh() });
export const P_ARROW_BIG = defineProjectile({ id: 'realm_arrow_charged', franchise: 'realm', speed: 48, gravity: 2, radius: 0.14, life: 2, pierce: 2, hit: { kind: 'pierce', damage: 3, knock: 4 }, trail: 'magic', color: C.purpleLight, buildMesh: arrowMesh(C.purple) });
export const P_ARROW_FIRE = defineProjectile({ id: 'realm_arrow_fire', franchise: 'realm', speed: 36, gravity: 5, radius: 0.13, life: 2, hit: { kind: 'fire', damage: 1, element: 'fire' }, trail: 'ember', color: C.ember, buildMesh: arrowMesh(C.ember) });
export const P_BOLT = defineProjectile({ id: 'realm_crossbow_bolt', franchise: 'realm', speed: 42, gravity: 3, radius: 0.12, life: 2, pierce: 1, hit: { kind: 'pierce', damage: 2, knock: 3 }, trail: 'trail', color: C.steel, buildMesh: arrowMesh(C.steelDark) });
export const P_FOE_ARROW = defineProjectile({ id: 'realm_foe_arrow', franchise: 'realm', speed: 22, gravity: 5, radius: 0.14, life: 2.5, hit: { kind: 'pierce', damage: 1 }, trail: 'trail', color: C.red, buildMesh: arrowMesh(C.red) });
export const P_BALLISTA = defineProjectile({ id: 'realm_ballista_bolt', franchise: 'realm', speed: 40, gravity: 1, radius: 0.22, life: 2.5, pierce: 4, hit: { kind: 'pierce', damage: 4, knock: 8 }, trail: 'trail', color: C.wood, buildMesh: (kit) => { const g = arrowMesh(C.purple)(kit); g.scale.setScalar(2); return g; } });
export const P_FIREBALL = defineProjectile({ id: 'realm_fireball', franchise: 'realm', speed: 20, radius: 0.28, life: 2.5, splash: 2.2, hit: { kind: 'fire', damage: 2, element: 'fire' }, trail: 'ember', color: C.ember, buildMesh: orb(C.ember, 0.28) });
export const P_ICEBOLT = defineProjectile({ id: 'realm_ice_bolt', franchise: 'realm', speed: 28, radius: 0.2, life: 2, pierce: 1, hit: { kind: 'ice', damage: 1, element: 'frost' }, trail: 'ice', color: C.frost, buildMesh: shard(C.frost) });
export const P_SPARK = defineProjectile({ id: 'realm_spark', franchise: 'realm', speed: 30, radius: 0.12, life: 1, homing: 4, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: C.purpleLight, buildMesh: orb(C.purpleLight, 0.12) });
export const P_STORM = defineProjectile({ id: 'realm_storm_orb', franchise: 'realm', speed: 24, radius: 0.22, life: 1.6, bounce: 2, hit: { kind: 'shock', damage: 2, element: 'storm' }, trail: 'shock', color: C.storm, buildMesh: orb(C.storm, 0.22) });
export const P_THORN = defineProjectile({ id: 'realm_thorn', franchise: 'realm', speed: 26, gravity: 4, radius: 0.15, life: 1.8, hit: { kind: 'pierce', damage: 1, element: 'bloom' }, trail: 'leaf', color: C.bloom, buildMesh: shard(C.bloom) });
export const P_MISSILE = defineProjectile({ id: 'realm_arcane_missile', franchise: 'realm', speed: 18, radius: 0.16, life: 3, homing: 9, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: C.purple, buildMesh: orb(C.purpleLight, 0.16) });
export const P_METEOR = defineProjectile({ id: 'realm_meteor', franchise: 'realm', speed: 22, gravity: 10, radius: 0.4, life: 4, splash: 3, hit: { kind: 'fire', damage: 3, element: 'fire' }, trail: 'ember', color: C.ember, buildMesh: (kit) => { const F = R(kit); const g = kit.group(); const r = kit.blob(0.4, F.m(0x5a4a3a), undefined, 1, 0.9, 1.1); r.position.y = -0.4; g.add(r); const h = kit.sphere(0.5, kit.glow(C.ember, { opacity: 0.45 })); h.position.y = -0.5; h.castShadow = false; g.add(h); return g; } });
export const P_FOE_HEX = defineProjectile({ id: 'realm_hex_bolt', franchise: 'realm', speed: 11, radius: 0.22, life: 3, homing: 1.2, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: C.purple, buildMesh: orb(C.purple, 0.2),
  onImpact: (proj, info, ctx) => { if (info.entity && info.entity === ctx.player) curse(ctx, 'slow', 3); } });
export const P_FOE_FROG = defineProjectile({ id: 'realm_frog_hex', franchise: 'realm', speed: 12, radius: 0.24, life: 3, homing: 1.5, hit: { kind: 'magic', damage: 0 }, trail: 'leaf', color: C.bloom, buildMesh: orb(C.bloom, 0.22),
  onImpact: (proj, info, ctx) => { if (info.entity && info.entity === ctx.player) curse(ctx, 'frog', 4); } });
export const P_FOE_FIRE = defineProjectile({ id: 'realm_wyrm_fire', franchise: 'realm', speed: 16, gravity: 8, radius: 0.35, life: 3, splash: 1.6, hit: { kind: 'fire', damage: 1, element: 'fire' }, trail: 'ember', color: C.ember, buildMesh: orb(C.ember, 0.32) });
export const P_CANNON = defineProjectile({ id: 'realm_cannonball', franchise: 'realm', speed: 26, gravity: 9, radius: 0.3, life: 3, splash: 2.4, hit: { kind: 'explosion', damage: 2 }, trail: 'smoke', color: 0x333333, buildMesh: (kit) => kit.group(kit.sphere(0.3, R(kit).m(0x2d2d33))) });
export const P_NOTE = defineProjectile({ id: 'realm_song_note', franchise: 'realm', speed: 9, radius: 0.2, life: 2.5, homing: 2, hit: { kind: 'magic', damage: 1 }, trail: 'sparkle', color: C.gold, buildMesh: (kit) => { const F = R(kit); const g = kit.group(); const h = kit.sphere(0.13, glowMat(F, C.gold, 0.8)); g.add(h); const s = kit.box(0.03, 0.32, 0.03, glowMat(F, C.gold, 0.8)); s.position.set(0.11, 0.12, 0); g.add(s); return g; } });

export const PROJECTILES = [P_ARROW, P_ARROW_BIG, P_ARROW_FIRE, P_BOLT, P_FOE_ARROW, P_BALLISTA, P_FIREBALL, P_ICEBOLT, P_SPARK, P_STORM, P_THORN, P_MISSILE, P_METEOR, P_FOE_HEX, P_FOE_FROG, P_FOE_FIRE, P_CANNON, P_NOTE];

// ------------------------------------------------------------------ special-use helpers
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const front = (p, d = 1, y = 0.9) => V(p.pos.x + Math.sin(p.yaw) * d, p.pos.y + y, p.pos.z + Math.cos(p.yaw) * d);
function fx(ctx, kind, pos, o) { try { ctx.particles?.burst(kind, pos, o); } catch (e) {} }
function snd(ctx, n, o) { try { ctx.audio?.play(n, o); } catch (e) {} }
const slamUse = (r, dmg, color) => (p, ctx) => {
  const at = front(p, 1.3, 0.1);
  ctx.combat?.explode?.(at, r, { kind: 'blunt', damage: dmg, knock: 6, owner: p, from: p });
  fx(ctx, 'ring', at, { size: r, color }); fx(ctx, 'dust', at, { count: 12, speed: 5 }); snd(ctx, 'pound', { pos: at }); try { ctx.camera?.shake?.(0.25, 200); } catch (e) {}
  p.model?.throwAnim?.();
};
const spinUse = (r, dmg, kind = 'slash') => (p, ctx) => {
  ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: r, arcDeg: 360, hit: { kind, damage: dmg, knock: 3 }, owner: p });
  for (let i = 0; i < 6; i++) { const a = p.yaw + (i / 6) * Math.PI * 2; fx(ctx, 'slashArc', V(p.pos.x + Math.sin(a) * r * 0.7, p.pos.y + 0.9, p.pos.z + Math.cos(a) * r * 0.7), { size: 0.8 }); }
  snd(ctx, 'swing', { pos: p.pos, pitch: 0.8 }); p.model?.throwAnim?.();
};
const castUse = (proj, n = 1, spread = 0, sfx = 'cast') => (p, ctx, aim) => {
  const from = front(p, 0.7, 1.1); let yaw = p.yaw;
  if (aim?.entity) yaw = Math.atan2(aim.entity.pos.x - p.pos.x, aim.entity.pos.z - p.pos.z);
  const dir=V(Math.sin(yaw),0,Math.cos(yaw));
  for (let i = 0; i < n; i++) {
    const offset=n>1?(i/(n-1)-.5)*spread:0;
    ctx.combat?.fire(proj,weaponShot(ctx,p,from,dir,offset));
  }
  fx(ctx, 'magic', from, { count: 6 }); snd(ctx, sfx, { pos: from }); p.model?.throwAnim?.();
};
const lungeUse = (range, dmg, kind, push = 9) => (p, ctx) => {
  try { p.addExternalVelocity?.(V(Math.sin(p.yaw) * push, 0, Math.cos(p.yaw) * push)); } catch (e) {}
  ctx.combat?.meleeArc?.(p.pos, p.yaw, { range, arcDeg: 50, hit: { kind, damage: dmg, knock: 4 }, owner: p });
  fx(ctx, 'trail', front(p, 1.2), { count: 6 }); snd(ctx, 'thrust', { pos: p.pos }); p.model?.throwAnim?.();
};

// combo shorthands
const S = (time, range, arcDeg, damage, hit = 'slash', extra = {}) => ({ time, active: [time * 0.25, time * 0.6], range, arcDeg, damage, hit, ...extra });
// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
const DECL = {
  realm_battle_axe: 'cleaver:wide',
  realm_bomb_sling: 'cluster:chain',
  realm_buckler: 'buckler:skater',
  realm_claymore: 'cleaver:giantkiller',
  realm_crossbow: 'crossbow:sapping',
  realm_dash_sword: 'echoblade:lantern',
  realm_ember_staff: 'rod:kindling',
  realm_emberbrand: 'echoblade:kindling',
  realm_falchion: 'longblade:giantkiller',
  realm_flail: 'ballchain:wide',
  realm_flame_bow: 'shortbow:kindling',
  realm_frost_staff: 'rod:chilling',
  realm_frostfang: 'curveblade:chilling',
  realm_greatsword: 'cleaver:anchored',
  realm_halberd: 'glaive:harvest',
  realm_hand_and_half: 'longblade:soaking',
  realm_hatchet: 'cleaver:lantern',
  realm_kite_shield: 'tower:featherstep',
  realm_lance: 'pike:skater',
  realm_longbow: 'longbow:reach',
  realm_longsword: 'longblade:reach',
  realm_mace: 'maul:featherstep',
  realm_mallet: 'maul:jolting',
  realm_morning_star: 'maul:kindling',
  realm_practice_sword: 'quickblade:chilling',
  realm_rapier: 'quickblade:patient',
  realm_runeblade: 'echoblade:kindling',
  realm_scimitar: 'curveblade:wide',
  realm_short_sword: 'longblade:tallorder',
  realm_spear: 'pike:heavyhand',
  realm_storm_staff: 'rod:jolting',
  realm_stormcaller: 'echoblade:jolting',
  realm_thorn_wand: 'wand:rhythm',
  realm_thornblade: 'echoblade:rhythm',
  realm_tower_shield: 'tower:giantkiller',
  realm_twin_daggers: 'fangs:miner',
  realm_wand_sparks: 'wand:skater',
  realm_war_hammer: 'maul:anchored',
  realm_whirl_blade: 'glaive:gust',
};
function declared(id) {
  const row = DECL[id]; if (!row) return {};
  const [a, t] = row.split(':');
  if (a === 'rig' || a === 'gadget') return { family: a, traits: [] };
  return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] };
}
const W = (spec) => defineWeapon({ franchise: 'realm', slot: 'hand', ...declared(spec.id), ...spec });

// ------------------------------------------------------------------ SWORDS (lots of kinds)
export const WEAPONS = [
  W({ id: 'realm_practice_sword', label: 'Wooden Practice Sword', tier: 0, tags: ['sword', 'training'], description: 'Bonk! Every hero starts somewhere (blunt 3-hit)',
    combo: [S(0.3, 1.4, 100, 1, 'blunt'), S(0.3, 1.4, 100, 1, 'blunt'), S(0.4, 1.5, 120, 1, 'blunt', { knock: 3 })],
    buildMesh: (kit) => sword(kit, { blade: C.wood, fuller: C.woodDark, guardC: C.woodDark, pommel: C.woodDark, len: 0.7, w: 0.11 }) }),
  W({ id: 'realm_short_sword', label: "Squire's Short Sword", tier: 0, tags: ['sword'], description: 'Quick 3-hit combo: slash, slash, thrust',
    combo: [S(0.26, 1.6, 100, 1), S(0.26, 1.6, 100, 1), S(0.38, 1.9, 60, 2, 'pierce', { lunge: 4, knock: 3 })],
    buildMesh: (kit) => sword(kit, { len: 0.62 }) }),
  W({ id: 'realm_longsword', label: "Knight's Longsword", tier: 0, tags: ['sword'], description: 'Balanced reach and power, 3-hit combo',
    combo: [S(0.32, 2.0, 110, 1), S(0.32, 2.0, 110, 2), S(0.45, 2.2, 140, 2, 'slash', { knock: 4 })],
    buildMesh: (kit) => sword(kit, { len: 0.95, gem: C.purple }) }),
  W({ id: 'realm_greatsword', label: 'Kingsguard Greatsword', tier: 1, tags: ['sword', 'heavy'], description: 'Huge two-handed arcs that send foes flying',
    combo: [S(0.55, 2.6, 160, 3, 'slash', { knock: 6 }), S(0.7, 2.8, 200, 4, 'slash', { knock: 9, lunge: 3 })], heavy: true,
    buildMesh: (kit) => sword(kit, { len: 1.3, w: 0.17, grip: 0.34, guardW: 0.5, gem: C.ember, pommel: C.purple }) }),
  W({ id: 'realm_claymore', label: 'Highland Claymore', tier: 2, tags: ['sword', 'heavy'], description: 'Two-hander with drooping guard; wide sweeping cleaves',
    combo: [S(0.5, 2.5, 220, 3, 'slash', { knock: 5 }), S(0.5, 2.5, 220, 3)], heavy: true,
    buildMesh: (kit) => { const g = sword(kit, { len: 1.15, w: 0.14, grip: 0.32, guardW: 0.6, guardC: C.steelDark, pommel: C.steelDark }); return g; } }),
  W({ id: 'realm_rapier', label: "Duelist's Rapier", tier: 1, tags: ['sword', 'fast'], description: 'Lightning-fast thrusts with long reach',
    combo: [S(0.18, 2.1, 30, 1, 'pierce', { lunge: 3 }), S(0.18, 2.1, 30, 1, 'pierce', { lunge: 3 }), S(0.18, 2.1, 30, 1, 'pierce', { lunge: 3 }), S(0.3, 2.4, 30, 2, 'pierce', { lunge: 6 })],
    buildMesh: (kit) => { const g = sword(kit, { len: 0.95, w: 0.04, guardW: 0.2, guardC: C.gold }); const cup = kit.sphere(0.1, R(kit).m(C.gold)); cup.position.y = 0.18; cup.scale.y = 0.5; g.add(cup); return g; } }),
  W({ id: 'realm_scimitar', label: 'Crescent Scimitar', tier: 1, tags: ['sword', 'curved'], description: 'Curved blade, wide flowing slashes',
    combo: [S(0.28, 1.9, 150, 1), S(0.28, 1.9, 150, 1), S(0.28, 1.9, 150, 2)],
    buildMesh: (kit) => sword(kit, { len: 0.8, w: 0.13, curve: 0.12, guardW: 0.26 }) }),
  W({ id: 'realm_falchion', label: 'Moonsilver Falchion', tier: 2, tags: ['sword', 'magic'], description: 'Silver blade that deals magic damage (great vs. ghosts and bones)',
    combo: [S(0.3, 1.8, 120, 2, 'magic'), S(0.3, 1.8, 120, 2, 'magic')],
    buildMesh: (kit) => sword(kit, { len: 0.78, w: 0.15, blade: 0xe8f0ff, glow: true, curve: 0.06, gem: C.frost }) }),
  W({ id: 'realm_emberbrand', label: 'Emberbrand', tier: 2, tags: ['sword', 'fire', 'element'], description: 'Blazing sword: every slash ignites',
    combo: [S(0.3, 2.0, 120, 1, 'fire'), S(0.3, 2.0, 120, 1, 'fire'), S(0.45, 2.3, 160, 2, 'fire', { knock: 4 })], color: C.ember,
    buildMesh: (kit) => sword(kit, { len: 0.9, blade: C.ember, glow: true, guardC: C.woodDark, gem: C.flame, runes: C.flame }) }),
  W({ id: 'realm_frostfang', label: 'Frostfang Sabre', tier: 2, tags: ['sword', 'ice', 'element'], description: 'Icy sabre that freezes foes solid',
    combo: [S(0.32, 1.9, 120, 1, 'ice'), S(0.4, 2.0, 140, 2, 'ice')], color: C.frost,
    buildMesh: (kit) => sword(kit, { len: 0.85, blade: C.frost, glow: true, curve: 0.08, guardC: C.steel, gem: 0xffffff }) }),
  W({ id: 'realm_stormcaller', label: 'Stormcaller Blade', tier: 3, tags: ['sword', 'lightning', 'element'], description: 'Crackling blade: hits chain lightning to a nearby foe',
    combo: [S(0.28, 2.0, 110, 1, 'shock'), S(0.28, 2.0, 110, 1, 'shock'), S(0.5, 2.4, 180, 2, 'shock', { knock: 5 })], color: C.storm,
    buildMesh: (kit) => sword(kit, { len: 0.95, blade: C.storm, glow: true, wavy: true, guardC: C.purple, gem: C.storm }) }),
  W({ id: 'realm_thornblade', label: 'Thornwood Blade', tier: 1, tags: ['sword', 'nature', 'element'], description: 'Living wood sword; sprouts thorns that root foes',
    combo: [S(0.32, 1.8, 120, 1, 'slash')], color: C.bloom,
    onUse: (p, ctx) => { ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 1.9, arcDeg: 120, hit: { kind: 'slash', damage: 1, element: 'bloom' }, owner: p }); fx(ctx, 'leaf', front(p, 1.2), { count: 8 }); snd(ctx, 'swing', { pos: p.pos }); p.model?.throwAnim?.(); },
    fireRate: 3, buildMesh: (kit) => sword(kit, { len: 0.85, blade: C.leaf, fuller: C.green, guardC: C.woodDark, wavy: true, gem: C.bloom }) }),
  W({ id: 'realm_runeblade', label: 'Runeblade of Emberhold', tier: 3, tags: ['sword', 'magic', 'legendary'], description: 'Legendary blade: swings launch a purple sword-beam',
    combo: [S(0.35, 2.0, 120, 2, 'magic')], fireRate: 2.6,
    onUse: (p, ctx, aim) => { ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 2.0, arcDeg: 120, hit: { kind: 'magic', damage: 2 }, owner: p }); castUse('realm_arcane_missile', 1, 0, 'slash')(p, ctx, aim); },
    buildMesh: (kit) => sword(kit, { len: 1.0, w: 0.12, blade: 0xd8c8ff, glow: true, runes: C.purple, guardC: C.purple, gem: C.ember, pommel: C.purple }) }),
  W({ id: 'realm_twin_daggers', label: 'Twin Daggers', tier: 0, tags: ['dagger', 'fast'], description: 'Flurry of stabs: five quick hits',
    combo: [S(0.14, 1.3, 80, 1, 'pierce'), S(0.14, 1.3, 80, 1, 'pierce'), S(0.14, 1.3, 80, 1, 'pierce'), S(0.14, 1.3, 80, 1, 'pierce'), S(0.28, 1.5, 120, 2, 'slash')],
    buildMesh: (kit) => twin(kit, {}) }),
  W({ id: 'realm_hand_and_half', label: 'Hand-and-a-Half Sword', tier: 1, tags: ['sword'], description: 'Versatile blade: quick cut then a lunging thrust',
    combo: [S(0.3, 1.9, 110, 1), S(0.45, 2.3, 50, 3, 'pierce', { lunge: 6, knock: 5 })],
    buildMesh: (kit) => sword(kit, { len: 1.0, grip: 0.28, guardC: C.steelDark, pommel: C.steelDark, gem: C.green }) }),
  W({ id: 'realm_dash_sword', label: 'Galeheart Sword', tier: 2, tags: ['sword', 'dash'], description: 'Each swing dashes you forward through your foes', fireRate: 2.2,
    onUse: lungeUse(2.4, 2, 'slash', 14), buildMesh: (kit) => sword(kit, { len: 0.85, blade: 0xbfe8ff, guardC: C.green, gem: C.leaf }) }),
  W({ id: 'realm_whirl_blade', label: 'Whirlwind Glaive-Sword', tier: 2, tags: ['sword', 'spin'], description: 'Every swing is a full spin attack', fireRate: 1.8,
    onUse: spinUse(2.4, 2), buildMesh: (kit) => sword(kit, { len: 0.9, w: 0.14, curve: 0.1, guardC: C.purple, gem: C.purpleLight }) }),

  // ------------------------------------------------------------------ OTHER MELEE
  W({ id: 'realm_war_hammer', label: 'War Hammer', tier: 1, tags: ['hammer', 'heavy', 'blunt'], description: 'Ground slam: blunt shockwave (breaks bones and shields)', fireRate: 1.4, heavy: true,
    combo: [S(0.6, 2.0, 120, 3, 'blunt', { knock: 6 })], onUse: slamUse(2.6, 3, C.gold), buildMesh: (kit) => hammer(kit, {}) }),
  W({ id: 'realm_mallet', label: 'Thunder Maul', tier: 3, tags: ['hammer', 'lightning'], description: 'Shocking slam that chains lightning', fireRate: 1.2, heavy: true,
    onUse: (p, ctx) => { slamUse(3, 3, C.storm)(p, ctx); ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 3, arcDeg: 360, hit: { kind: 'shock', damage: 1, element: 'storm' }, owner: p }); fx(ctx, 'shock', front(p, 1.2), { count: 14 }); },
    buildMesh: (kit) => hammer(kit, { hw: 0.5, hh: 0.3, head: C.purple, band: C.storm, glow: C.storm, spike: true }) }),
  W({ id: 'realm_mace', label: 'Flanged Mace', tier: 0, tags: ['mace', 'blunt'], description: 'Solid blunt hits (great vs. armour and bones)',
    combo: [S(0.36, 1.7, 100, 2, 'blunt', { knock: 3 }), S(0.36, 1.7, 100, 2, 'blunt', { knock: 3 })], buildMesh: (kit) => mace(kit) }),
  W({ id: 'realm_morning_star', label: 'Sunrise Morning Star', tier: 2, tags: ['mace', 'fire'], description: 'Blazing mace head: blunt + fire',
    combo: [S(0.4, 1.8, 110, 2, 'fire', { knock: 3 })], buildMesh: (kit) => mace(kit, { head: C.gold, glow: C.ember }) }),
  W({ id: 'realm_flail', label: 'Orbit Flail', tier: 1, tags: ['flail', 'blunt', 'spin'], description: 'Wide orbiting swing hits all around you', fireRate: 2,
    onUse: spinUse(2.8, 2, 'blunt'), buildMesh: (kit) => flail(kit) }),
  W({ id: 'realm_spear', label: 'Pike Spear', tier: 0, tags: ['spear', 'polearm', 'reach'], description: 'Long reach thrusts',
    combo: [S(0.3, 2.8, 35, 1, 'pierce', { lunge: 3 }), S(0.3, 2.8, 35, 1, 'pierce', { lunge: 3 }), S(0.45, 3.2, 35, 2, 'pierce', { lunge: 6, knock: 5 })], buildMesh: (kit) => spear(kit, { pennant: C.purple }) }),
  W({ id: 'realm_halberd', label: 'Grappling Halberd', tier: 2, tags: ['polearm', 'halberd', 'vault'], description: 'Sweep foes; swing while airborne to pole-vault upward', fireRate: 1.8,
    onUse: (p, ctx) => {
      ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 2.8, arcDeg: 150, hit: { kind: 'slash', damage: 2, knock: 4 }, owner: p });
      if (!p.grounded) { try { p.launch ? p.launch(V(Math.sin(p.yaw) * 6, 13, Math.cos(p.yaw) * 6), { lockMs: 250 }) : p.vel?.set?.(Math.sin(p.yaw) * 6, 13, Math.cos(p.yaw) * 6); } catch (e) {} fx(ctx, 'poof', p.pos.clone(), { count: 8 }); }
      snd(ctx, 'swing', { pos: p.pos, pitch: 0.7 }); p.model?.throwAnim?.();
    }, buildMesh: (kit) => spear(kit, { halberd: true, len: 1.6 }) }),
  W({ id: 'realm_lance', label: 'Tourney Lance', tier: 1, tags: ['lance', 'polearm', 'mounted', 'joust'], description: 'Charging thrust; triple damage while riding', fireRate: 1.6,
    onUse: (p, ctx) => { const m = p.mounted ? 3 : 1; ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 3.4, arcDeg: 30, hit: { kind: 'pierce', damage: 2 * m, knock: 6 * m }, owner: p }); if (!p.mounted) try { p.addExternalVelocity?.(V(Math.sin(p.yaw) * 8, 0, Math.cos(p.yaw) * 8)); } catch (e) {} snd(ctx, 'thrust', { pos: p.pos }); fx(ctx, 'trail', front(p, 2), { count: 6 }); p.model?.throwAnim?.(); },
    buildMesh: (kit) => spear(kit, { lance: C.purple, len: 1.7, head: C.gold }) }),
  W({ id: 'realm_battle_axe', label: 'Battle Axe', tier: 1, tags: ['axe', 'spin', 'heavy'], description: 'Big chop; every third swing becomes a spin attack',
    combo: [S(0.4, 1.9, 120, 2, 'slash', { knock: 4 }), S(0.4, 1.9, 120, 2), S(0.6, 2.4, 360, 3, 'slash', { knock: 6 })], heavy: true,
    buildMesh: (kit) => axe(kit, { double: true }) }),
  W({ id: 'realm_hatchet', label: "Woodcutter's Hatchet", tier: 0, tags: ['axe'], description: 'Fast little axe chops',
    combo: [S(0.26, 1.5, 90, 1), S(0.26, 1.5, 90, 1)], buildMesh: (kit) => axe(kit, { len: 0.6 }) }),

  // ------------------------------------------------------------------ RANGED
  W({ id: 'realm_longbow', label: 'Ranger Longbow', kind: 'ranged', tier: 0, tags: ['bow', 'ranged'], description: 'Arrows; hold attack to charge a piercing shot',
    projectile: 'realm_arrow', fireRate: 2.5, ammo: 30, sfx: 'bow', charge: { time: 0.8, projectile: 'realm_arrow_charged' }, buildMesh: (kit) => bow(kit) }),
  W({ id: 'realm_flame_bow', label: 'Cinderstring Bow', kind: 'ranged', tier: 2, tags: ['bow', 'fire'], description: 'Fires flaming arrows (light braziers!)',
    projectile: 'realm_arrow_fire', fireRate: 2.2, ammo: 20, sfx: 'bow', buildMesh: (kit) => bow(kit, { wood: C.red, gem: C.ember }) }),
  W({ id: 'realm_crossbow', label: 'Siege Crossbow', kind: 'ranged', tier: 1, tags: ['crossbow', 'ranged'], description: 'Heavy bolts pierce and pin foes',
    projectile: 'realm_crossbow_bolt', fireRate: 1.2, ammo: 16, sfx: 'bow', recoil: 2, buildMesh: (kit) => crossbow(kit) }),
  W({ id: 'realm_wand_sparks', label: 'Wand of Sparks', kind: 'ranged', tier: 0, tags: ['wand', 'magic'], description: 'Rapid homing sparks (hold attack)',
    projectile: 'realm_spark', fireRate: 7, auto: true, spread: 8, sfx: 'zap', buildMesh: (kit) => wand(kit, {}) }),
  W({ id: 'realm_ember_staff', label: 'Ember Staff', kind: 'ranged', tier: 1, tags: ['staff', 'fire', 'magic'], description: 'Hurls exploding fireballs', fireRate: 1.4,
    projectile: 'realm_fireball', onUse: castUse('realm_fireball'), buildMesh: (kit) => wand(kit, { staff: true, len: 1.1, orb: 0.12, color: C.ember }) }),
  W({ id: 'realm_frost_staff', label: 'Rime Staff', kind: 'ranged', tier: 1, tags: ['staff', 'ice', 'magic'], description: 'Three-way ice shards that freeze', fireRate: 1.6,
    projectile: 'realm_ice_bolt', spread:90/Math.PI, onUse: castUse('realm_ice_bolt', 3, 0.5), buildMesh: (kit) => wand(kit, { staff: true, len: 1.1, orb: 0.12, color: C.frost }) }),
  W({ id: 'realm_storm_staff', label: 'Tempest Staff', kind: 'ranged', tier: 2, tags: ['staff', 'lightning', 'magic'], description: 'Bouncing storm orbs', fireRate: 2,
    projectile: 'realm_storm_orb', onUse: castUse('realm_storm_orb', 1, 0, 'zap'), buildMesh: (kit) => wand(kit, { staff: true, len: 1.1, orb: 0.12, color: C.storm }) }),
  W({ id: 'realm_thorn_wand', label: 'Briar Wand', kind: 'ranged', tier: 1, tags: ['wand', 'nature'], description: 'Spits thorns that root foes in place', fireRate: 3,
    projectile: 'realm_thorn', buildMesh: (kit) => wand(kit, { wood: C.green, color: C.bloom }) }),
  W({ id: 'realm_bomb_sling', label: 'Flask Sling', kind: 'ranged', tier: 2, tags: ['sling', 'bomb'], description: 'Lobs exploding cannonball flasks', fireRate: 1, ammo: 10,
    projectile: 'realm_cannonball', buildMesh: (kit) => { const F = R(kit); const g = kit.group(kit.cyl(0.03, 0.03, 0.4, F.m(C.leather), 6)); const b = kit.sphere(0.12, F.m(C.purple)); b.position.y = 0.4; g.add(b); return g; } }),

  // ------------------------------------------------------------------ SHIELDS (tool: hold aim to block, attack = bash)
  W({ id: 'realm_kite_shield', label: 'Kite Shield', kind: 'tool', tier: 0, tags: ['shield', 'block'], description: 'Hold aim to block from the front; attack to shield-bash',
    block: { arcDeg: 120 }, reflect: false, fireRate: 2, onUse: lungeUse(1.6, 1, 'blunt', 7), buildMesh: (kit) => shield(kit, { emblem: C.ember }) }),
  W({ id: 'realm_buckler', label: 'Parry Buckler', kind: 'tool', tier: 1, tags: ['shield', 'parry', 'reflect'], description: 'Small shield: well-timed blocks reflect projectiles; quick bash',
    block: { arcDeg: 90, parry: 0.25 }, reflect: true, fireRate: 3, onUse: lungeUse(1.4, 1, 'blunt', 5), buildMesh: (kit) => shield(kit, { round: true, r: 0.24 }) }),
  W({ id: 'realm_tower_shield', label: 'Bastion Tower Shield', kind: 'tool', tier: 2, tags: ['shield', 'block', 'heavy'], description: 'Huge shield: blocks everything in front; bash knocks foes far',
    block: { arcDeg: 160 }, fireRate: 1.2, onUse: lungeUse(1.8, 2, 'blunt', 10), buildMesh: (kit) => { const g = shield(kit, { face: C.green, band: C.steel, emblem: C.gold }); g.scale.set(1.2, 1.5, 1); return g; } }),
];
