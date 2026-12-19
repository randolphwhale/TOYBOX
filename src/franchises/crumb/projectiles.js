// crumb projectiles (defineProjectile): enemy shots + player gear/spell shots. Several feed Heat & Chill (chili = heat
// puff, frost = chill puff) and some leave things behind (whipped-cream foam platforms, toast platforms, jam puddles).
import * as THREE from 'three';
import { defineProjectile } from '../../systems/api.js';
import { C, K, ball, cylC, coneC, sugarCube, toastSlice } from './models.js';
import { heatPuff } from './heat.js';
import { spawnPart } from '../../parts/mech_util.js';

const FR = 'crumb';
const fx = (ctx, k, pos, o) => { try { if (pos) ctx.particles?.burst(k, pos, o); } catch (e) {} };
const lift = (o, y) => { o.position.y = y; return o; };
const P = (spec) => defineProjectile({ franchise: FR, ...spec });

// ---- enemy shots
export const pea = P({ id: 'crumb_pea', speed: 13, gravity: 14, radius: 0.18, life: 3, bounce: 1, hit: { kind: 'shot', damage: 1 }, color: C.pea,
  buildMesh: (kit) => kit.group(lift(ball(kit, 0.18, C.pea), 0.18)) });
export const toastLob = P({ id: 'crumb_toast_lob', speed: 11, gravity: 16, radius: 0.35, life: 3, hit: { kind: 'blunt', damage: 1 }, color: C.toast,
  onImpact: (proj, info, ctx) => { if (info?.entity) return; const p = info?.point; if (!p) return; spawnPart(ctx, 'crumb_toast_platform', new THREE.Vector3(p.x, p.y + 0.02, p.z), Math.random() * 6.28, {}); fx(ctx, 'dust', p, { count: 6, color: C.toast }); },
  buildMesh: (kit) => { const t = toastSlice(kit, 0.7, 0.14, 0.7); t.rotation.x = Math.PI / 2; t.position.set(0, 0.35, 0); return kit.group(t); } });
export const teaDrop = P({ id: 'crumb_tea_drop', speed: 2, gravity: 18, radius: 0.16, life: 2.5, hit: { kind: 'fire', damage: 1, element: 'fire' }, color: C.tea, trail: 'smoke',
  onImpact: (proj, info, ctx) => { fx(ctx, 'splash', info?.point, { count: 6, color: C.tea }); if (info?.point) heatPuff(ctx, info.point, 0.6, 2, 2); },
  buildMesh: (kit) => { const d = ball(kit, 0.16, C.tea, { emissive: 0x401a00 }); d.scale.y = 1.4; d.position.y = 0.16; return kit.group(d); } });
export const iceShard = P({ id: 'crumb_ice_shard', speed: 15, gravity: 6, radius: 0.18, life: 2, hit: { kind: 'ice', damage: 1, element: 'ice' }, color: C.ice, trail: 'ice',
  buildMesh: (kit) => { const c = coneC(kit, 0.12, 0.5, kit.mat(C.ice, { emissive: 0x2a6080 }), 5); c.rotation.x = Math.PI / 2; c.position.y = 0.18; return kit.group(c); } });
export const frostBreath = P({ id: 'crumb_frost_breath', speed: 12, gravity: 0, radius: 0.4, life: 0.8, pierce: 2, hit: { kind: 'ice', damage: 1, element: 'ice' }, color: C.frost, trail: 'ice',
  onImpact: (proj, info, ctx) => { if (info?.point) heatPuff(ctx, info.point, -0.8, 2.5, 3); },
  buildMesh: (kit) => { const s = ball(kit, 0.4, kit.mat(C.frost, { transparent: true, opacity: 0.6 })); s.castShadow = false; s.position.y = 0.4; return kit.group(s); } });
export const sugarLob = P({ id: 'crumb_sugar_lob', speed: 14, gravity: 16, radius: 0.3, life: 3, hit: { kind: 'blunt', damage: 1, knock: 5 }, splash: 1.4, color: C.sugar,
  buildMesh: (kit) => { const s = sugarCube(kit, 0.5); s.position.y = 0.05; return kit.group(s); } });
export const meatballShot = P({ id: 'crumb_meatball', speed: 12, gravity: 18, radius: 0.35, life: 3, bounce: 2, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: 0x8a4a2a,
  buildMesh: (kit) => kit.group(lift(ball(kit, 0.35, 0x8a4a2a), 0.35)) });

// ---- player shots
export const cream = P({ id: 'crumb_cream_glob', speed: 18, gravity: 12, radius: 0.32, life: 2.5, hit: { kind: 'ball', damage: 1, knock: 4 }, color: C.cream,
  onImpact: (proj, info, ctx) => { const p = info?.point; if (!p) return; const n = info.normal; const up = !n || n.y > 0.5; spawnPart(ctx, 'crumb_cream_foam', new THREE.Vector3(p.x, up ? p.y : p.y - 0.4, p.z), 0, {}); fx(ctx, 'poof', p, { count: 8, color: C.cream }); },
  buildMesh: (kit) => { const g = kit.group(); const b = kit.blob(0.32, C.cream, undefined, 1, 0.8, 1.3); g.add(b); const t = kit.cone(0.15, 0.3, C.cream, 8); t.position.y = 0.45; g.add(t); return g; } });
export const sprinkle = P({ id: 'crumb_sprinkle', speed: 30, gravity: 3, radius: 0.09, life: 0.5, hit: { kind: 'shot', damage: 1, knock: 2 }, color: C.sprinkle1,
  buildMesh: (kit) => { const cs = [C.sprinkle1, C.sprinkle2, C.sprinkle3, C.mint]; const c = kit.capsule(0.05, 0.16, cs[(Math.random() * 4) | 0]); c.rotation.x = Math.PI / 2; c.position.y = 0.06; return kit.group(c); } });
export const chili = P({ id: 'crumb_chili_squirt', speed: 20, gravity: 5, radius: 0.22, life: 0.8, pierce: 2, hit: { kind: 'fire', damage: 1, element: 'fire' }, color: C.ember, trail: 'fire',
  onImpact: (proj, info, ctx) => { if (info?.point) heatPuff(ctx, info.point, 1.4, 2.6, 3); },
  buildMesh: (kit) => { const s = ball(kit, 0.22, kit.mat(C.ember, { emissive: C.ember, emissiveIntensity: 1 })); s.scale.z = 1.6; s.castShadow = false; s.position.y = 0.22; return kit.group(s); } });
export const frostPop = P({ id: 'crumb_frost_pop', speed: 24, gravity: 2, radius: 0.22, life: 1.2, hit: { kind: 'ice', damage: 1, element: 'ice' }, color: C.ice, trail: 'ice',
  onImpact: (proj, info, ctx) => { if (info?.point) heatPuff(ctx, info.point, -1.4, 2.6, 4); },
  buildMesh: (kit) => { const s = ball(kit, 0.22, kit.mat(C.ice, { emissive: 0x5ab0e0, emissiveIntensity: 0.8 })); s.castShadow = false; s.position.y = 0.22; return kit.group(s); } });
export const pepperPuff = P({ id: 'crumb_pepper_puff', speed: 16, gravity: 0, radius: 0.35, life: 0.45, pierce: 4, hit: { kind: 'magic', damage: 1, knock: 3 }, color: 0x6a6a6a, trail: 'smoke',
  onImpact: (proj, info, ctx) => { const e = info?.entity; if (e && e.isEnemy && !e.dead && !e.isBoss) e.stopT = Math.max(e.stopT || 0, 1.2); },
  buildMesh: (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const b = ball(kit, 0.12, 0x4a4a4a); b.position.set(Math.sin(i * 1.6) * 0.15, 0.3 + Math.cos(i * 1.6) * 0.12, 0); g.add(b); } return g; } });
export const peaShot = P({ id: 'crumb_pea_p', speed: 26, gravity: 4, radius: 0.15, life: 1.2, hit: { kind: 'shot', damage: 1 }, color: C.pea,
  buildMesh: (kit) => kit.group(lift(ball(kit, 0.15, C.pea), 0.15)) });
export const sugarShell = P({ id: 'crumb_sugar_shell', speed: 17, gravity: 14, radius: 0.3, life: 3, hit: { kind: 'blunt', damage: 2, knock: 6 }, splash: 1.8, color: C.sugar,
  buildMesh: (kit) => { const s = sugarCube(kit, 0.5); s.position.y = 0.05; return kit.group(s); } });
export const jamBlob = P({ id: 'crumb_jam_blob', speed: 16, gravity: 12, radius: 0.3, life: 2.5, hit: { kind: 'water', damage: 1, knock: 1 }, color: C.jam,
  onImpact: (proj, info, ctx) => { const e = info?.entity; if (e && e.isEnemy && !e.dead && !e.isBoss) { e.stopT = Math.max(e.stopT || 0, 2); } fx(ctx, 'splash', info?.point, { count: 8, color: C.jam }); },
  buildMesh: (kit) => { const s = ball(kit, 0.3, kit.mat(C.jam, { emissive: 0x400010, emissiveIntensity: 0.6 })); s.position.y = 0.3; return kit.group(s); } });
export const forkThrow = P({ id: 'crumb_fork_throw', speed: 26, gravity: 6, radius: 0.18, life: 1.5, pierce: 2, stick: 3, hit: { kind: 'pierce', damage: 2 }, color: C.steel,
  buildMesh: (kit) => { const g = kit.group(); const h = cylC(kit, 0.04, 0.04, 0.8, C.steel, 6); h.rotation.x = Math.PI / 2; h.position.y = 0.18; g.add(h); for (let i = 0; i < 3; i++) { const t = coneC(kit, 0.025, 0.25, C.steel, 4); t.rotation.x = Math.PI / 2; t.position.set((i - 1) * 0.05, 0.18, 0.5); g.add(t); } return g; } });

export const PROJECTILES = [pea, toastLob, teaDrop, iceShard, frostBreath, sugarLob, meatballShot, cream, sprinkle, chili, frostPop, pepperPuff, peaShot, sugarShell, jamBlob, forkThrow];
