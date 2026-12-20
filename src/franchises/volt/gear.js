import {weaponShot} from '../../systems/rangedTuning.js';
// volt gear: weapons, tools and their projectiles (defineWeapon / defineProjectile). Flow pips boost volt melee damage.
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { spawnPart } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { VF, C, glowM, ghostM, neonBar, neonRing } from './models.js';
import { addFlow, flowMul, hackStep } from './flow.js';

// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
import { ARCHETYPES } from '../../systems/weapons.js';
const WDECL = {
  volt_boom_box: 'drum:jolting', volt_grapple_gun: 'anchor:jolting', volt_hack_glove: 'gadget', volt_hover_cape: 'rig', volt_katana: 'quickblade:jolting',
  volt_kunai_rope: 'anchor:skater', volt_paint_blaster: 'painter:jolting', volt_plasma_smg: 'repeater:jolting', volt_rail_lance: 'coilgun:jolting',
  volt_shuriken: 'fans:jolting', volt_smoke_pellets: 'deployable:jolting', volt_stun_tonfas: 'boxers:jolting', volt_water_cannon: 'hose:jolting',
};
const WD = (id) => { const row = WDECL[id]; if (!row) return {}; const [a, t] = row.split(':'); if (a === 'rig' || a === 'gadget') return { family: a, traits: [] }; return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] }; };

const FR = 'volt';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const fwdOf = (p) => V(Math.sin(p.yaw), 0, Math.cos(p.yaw));
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst?.(k, pos, o); } catch (e) {} };
function slash(p, ctx, { range = 2, arc = 120, damage = 1, kind = 'slash', knock = 5, lunge = 0, color = C.cyan, sound = 'slash' } = {}) {
  if (lunge && p.vel) { const f = fwdOf(p); p.vel.x += f.x * lunge; p.vel.z += f.z * lunge; }
  const hits = ctx.combat?.meleeArc?.(p.pos, p.yaw, { range, arcDeg: arc, owner: p, hit: { kind, damage: damage * flowMul(ctx), knock } }) || [];
  const at = p.pos.clone().addScaledVector(fwdOf(p), range * 0.6).setY(p.pos.y + 0.9);
  sfx(ctx, sound, { pos: p.pos }); fx(ctx, 'slashArc', at, { size: range, color }); if (p.model?.swingAnim) p.model.swingAnim(0); else p.model?.throwAnim?.();
  if (hits.length) { addFlow(ctx, 4 * hits.length, 'hit'); fx(ctx, 'shock', at, { count: 6, color }); }
  return hits;
}
// aim direction: auto-aim entity, else facing with the aim ray's pitch
function aimDir(p, aim) {
  const from = V(p.pos.x, p.pos.y + 1, p.pos.z);
  if (aim?.entity) return { from, dir: V(aim.entity.pos.x - from.x, aim.entity.pos.y + 0.6 - from.y, aim.entity.pos.z - from.z).normalize() };
  if (aim?.dir) return { from, dir: aim.dir.clone().normalize() };
  return { from, dir: fwdOf(p) };
}

// ---------------------------------------------------------------- projectiles
let throwingStarGeo;
function throwingStar(kit){
  // A single edged plate keeps overlapping blade faces from flickering
  // at eye distance. The bright hub stands proud on both sides.
  if(!throwingStarGeo){
    const shape=new THREE.Shape();
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      shape[j?'lineTo':'moveTo'](.205*Math.cos(a),.205*Math.sin(a));
      shape.lineTo(.104*Math.cos(a+.23),.104*Math.sin(a+.23));
      shape.lineTo(.111*Math.cos(a+.49),.111*Math.sin(a+.49));
    }
    shape.closePath();
    throwingStarGeo=new THREE.ExtrudeGeometry(shape,{depth:.018,bevelSize:.006,bevelThickness:.006,bevelSegments:1});
    throwingStarGeo.translate(0,0,-.009).rotateX(Math.PI/2);
    throwingStarGeo.userData.shared=true;
  }
  const plate=kit.mesh(throwingStarGeo,VF(kit).m('metal'));
  const light=kit.cyl(.073,.073,.046,glowM(kit,'cyan'),8);
  const stud=kit.cyl(.043,.043,.061,VF(kit).m('dark'),8);
  light.position.y=-.023;stud.position.y=-.0305;
  const g=kit.group(plate,light,stud);g.name='spin';
  return kit.group(g);
}
export const shurikenStar = defineProjectile({ id: 'volt_shuriken_star', franchise: FR, label: 'Shuriken', speed: 30, radius: 0.18, life: 1.4, pierce: 1, hit: { kind: 'slash', damage: 1 }, trail: 'trail', color: C.cyan,
  buildMesh:throwingStar });
export const plasmaBolt = defineProjectile({ id: 'volt_plasma_bolt', franchise: FR, label: 'Plasma Bolt', speed: 36, radius: 0.12, life: 0.9, hit: { kind: 'shock', damage: 0.5 }, trail: 'trail', color: C.magenta,
  buildMesh(kit) { const m = kit.capsule(0.08, 0.3, glowM(kit, 'magenta', 1.5)); m.rotation.x = Math.PI / 2; m.castShadow = false; return kit.group(m); } });
export const railSlug = defineProjectile({ id: 'volt_rail_slug', franchise: FR, label: 'Rail Slug', speed: 90, radius: 0.16, life: 0.8, pierce: 6, hit: { kind: 'pierce', damage: 3, knock: 10 }, trail: 'trail', color: C.acid,
  buildMesh(kit) { const m = kit.capsule(0.07, 0.9, glowM(kit, 'acid', 2)); m.rotation.x = Math.PI / 2; m.castShadow = false; return kit.group(m); } });
export const waterBlob = defineProjectile({ id: 'volt_water_blob', franchise: FR, label: 'Water Blast', speed: 22, gravity: 12, radius: 0.25, life: 1.2, hit: { kind: 'water', damage: 0.5, knock: 9 }, trail: 'bubble', color: 0x6fd8ff,
  buildMesh(kit) { return kit.group(kit.sphere(0.25, kit.mat(0x6fd8ff, { transparent: true, opacity: 0.7, emissive: 0x1d6a8a }))); } });
export const empOrb = defineProjectile({ id: 'volt_emp_orb', franchise: FR, label: 'EMP Orb', speed: 18, radius: 0.3, life: 1.2, splash: 4, hit: { kind: 'shock', damage: 2, knock: 6 }, trail: 'shock', color: C.cyan,
  buildMesh(kit) { const g = kit.group(kit.sphere(0.25, glowM(kit, 'cyan', 1.4))); const r = neonRing(kit, 0.38, 0.03, 'acid'); r.position.y = 0.25; g.add(r); return g; } });
export const paintGlob = defineProjectile({ id: 'volt_paint_glob', franchise: FR, label: 'Paint Glob', speed: 20, gravity: 18, radius: 0.22, life: 1.6, hit: { kind: 'ball', damage: 0.5, knock: 2 }, trail: 'trail', color: C.acid,
  buildMesh(kit) { return kit.group(kit.blob(0.22, glowM(kit, 'acid', 0.9), undefined, 1, 0.8, 1)); },
  onImpact(proj, hit, ctx) {
    if (hit?.entity) { try { hit.entity.painted = 6; hit.entity.glowColor?.setHex?.(C.acid); if (hit.entity.glow !== undefined) hit.entity.glow = 0.7; } catch (e) {} return; }
    const pt = hit?.point || proj.pos; if (!proj.fromPlayer) return;
    spawnPart(ctx, 'volt_paint_pad', { x: pt.x, y: pt.y - 0.05, z: pt.z }, 0);
  } });
export const droneZap = defineProjectile({ id: 'volt_drone_zap', franchise: FR, label: 'Drone Zap', speed: 16, radius: 0.16, life: 2, hit: { kind: 'shock', damage: 1 }, trail: 'trail', color: C.red,
  buildMesh(kit) { return kit.group(kit.sphere(0.16, glowM(kit, 'red', 1.5))); } });
export const sniperBolt = defineProjectile({ id: 'volt_sniper_bolt', franchise: FR, label: 'Sniper Bolt', speed: 40, radius: 0.14, life: 2, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: C.magenta,
  buildMesh(kit) { const m = kit.capsule(0.07, 0.6, glowM(kit, 'magenta', 1.6)); m.rotation.x = Math.PI / 2; return kit.group(m); } });
export const enemyShuriken = defineProjectile({ id: 'volt_ninja_star', franchise: FR, label: 'Ninja Star', speed: 18, radius: 0.18, life: 2, hit: { kind: 'slash', damage: 1 }, trail: 'trail', color: C.magenta,
  buildMesh(kit) { const g = kit.group(); for (let i = 0; i < 4; i++) { const b = kit.box(0.42, 0.03, 0.1, glowM(kit, 'magenta')); b.rotation.y = (i * Math.PI) / 4; g.add(b); } const s = kit.group(g); s.name = 'spin'; return kit.group(s); } });
export const sonicRing = defineProjectile({ id: 'volt_sonic_ring', franchise: FR, label: 'Sonic Ring', speed: 9, radius: 0.5, life: 3, hit: { kind: 'shock', damage: 1 }, color: C.violet,
  buildMesh(kit) { const r = neonRing(kit, 0.6, 0.06, 'violet', 20); r.position.y = -0.3; return kit.group(r); } });

// ---------------------------------------------------------------- weapon models
const katanaMesh = (kit) => { const F = VF(kit); const g = kit.group(); const blade = kit.box(0.05, 1.0, 0.12, glowM(kit, 'cyan', 1.1)); blade.position.y = 0.25; g.add(blade); const guard = kit.box(0.24, 0.05, 0.2, F.m('acid')); guard.position.y = 0.2; g.add(guard); const h = kit.cyl(0.04, 0.04, 0.32, F.m('dark'), 8); h.position.y = -0.12; g.add(h); return g; };
const tonfaMesh = (kit) => { const F = VF(kit); const g = kit.group(); for (const x of [-0.18, 0.18]) { const b = kit.cyl(0.05, 0.05, 0.835, F.m('dark'), 8); b.rotation.x = Math.PI / 2; b.position.set(x, 0, -0.235); g.add(b); const t = kit.cyl(0.055, 0.055, 0.25, glowM(kit, 'acid'), 8); t.rotation.x = Math.PI / 2; t.position.set(x, 0, 0.2); g.add(t); const hd = kit.cyl(0.035, 0.035, 0.2, 'metal', 6); hd.position.set(x, -0.2, -0.2); g.add(hd); } return g; };
const starMesh = (kit) => { const w=throwingStar(kit);w.rotation.x=Math.PI/2;return w; };
const gunMesh = (kit, len, body = 'dark', glow = 'magenta', extra) => { const F = VF(kit); const g = kit.group(); const b = F.panel(0.18, 0.22, len, body, 0.05); b.position.y = -0.11; g.add(b); const br = kit.cyl(0.05, 0.05, len * 0.62, 'metal', 8); br.rotation.x = Math.PI / 2; br.position.set(0, 0.02, len * 0.43); g.add(br); const s = kit.box(0.2, 0.05, len * 0.6, glowM(kit, glow)); s.position.set(0, 0.088, 0); g.add(s); const gr = kit.box(0.1, 0.22, 0.12, F.m('asphalt')); gr.position.set(0, -0.3, -len * 0.2); gr.rotation.x = 0.3; g.add(gr); if (extra) extra(g, F); return g; };

const _up = new THREE.Vector3();
// ---------------------------------------------------------------- weapons
export const katana = defineWeapon({ ...WD('volt_katana'), id: 'volt_katana', franchise: FR, label: 'Neon Katana', kind: 'melee', fireRate: 3.2, tier: 0, tags: ['sword', 'melee', 'dash'],
  description: 'Dash-slash blade: lunges forward; Flow pips add damage', color: C.cyan, buildMesh: katanaMesh, sfx: 'slash',
  combo: [{ time: 0.3, active: [0.05, 0.18], range: 2.2, arcDeg: 120, damage: 1.5, hit: 'slash', lunge: 6 }],
  onUse(p, ctx) { const dash = !p.grounded ? 4 : 7; slash(p, ctx, { range: 2.3, arc: 120, damage: 1.5, lunge: dash, color: C.cyan }); if (!p.grounded) addFlow(ctx, 3, 'airslash'); } });
export const tonfas = defineWeapon({ ...WD('volt_stun_tonfas'), id: 'volt_stun_tonfas', franchise: FR, label: 'Stun Tonfas', kind: 'melee', fireRate: 4.5, tier: 0, tags: ['melee', 'shock', 'blunt'],
  description: 'Rapid shock jabs that knock enemies back', color: C.acid, buildMesh: tonfaMesh, sfx: 'zap',
  combo: [{ time: 0.22, active: [0.04, 0.12], range: 1.7, arcDeg: 90, damage: 1, hit: 'shock', knock: 7 }],
  onUse(p, ctx) { slash(p, ctx, { range: 1.8, arc: 90, damage: 1, kind: 'shock', knock: 8, color: C.acid, sound: 'zap' }); } });
export const shuriken = defineWeapon({ ...WD('volt_shuriken'), id: 'volt_shuriken', franchise: FR, label: 'Shuriken', kind: 'ranged', projectile: 'volt_shuriken_star', fireRate: 5, ammo: 30, tier: 0, tags: ['throw', 'ninja'],
  description: 'Fast throwing stars that pierce one enemy', color: C.cyan, buildMesh: starMesh, sfx: 'swing' });
export const smg = defineWeapon({ ...WD('volt_plasma_smg'), id: 'volt_plasma_smg', franchise: FR, label: 'Plasma SMG', kind: 'ranged', projectile: 'volt_plasma_bolt', fireRate: 11, spread: 7, auto: true, ammo: 120, tier: 1, tags: ['gun', 'auto'],
  description: 'Hold attack to spray magenta plasma', color: C.magenta, sfx: 'laser', buildMesh: (kit) => gunMesh(kit, 0.6, 'dark', 'magenta', (g, F) => { const mag = kit.box(0.08, 0.3, 0.1, F.m('acid')); mag.position.set(0, -0.35, 0.08); g.add(mag); }) });
export const railLance = defineWeapon({ ...WD('volt_rail_lance'), id: 'volt_rail_lance', franchise: FR, label: 'Rail Lance', kind: 'ranged', projectile: 'volt_rail_slug', fireRate: 0.9, ammo: 12, recoil: 6, tier: 2, tags: ['gun', 'pierce', 'sniper'],
  description: 'Hyper-fast slug that pierces a whole line of enemies (kicks you back)', color: C.acid, sfx: 'blast',
  buildMesh: (kit) => gunMesh(kit, 1.1, 'asphalt', 'acid', (g) => { for (const x of [-0.08, 0.08]) { const r = kit.box(0.03, 0.06, 0.9, glowM(kit, 'cyan')); r.position.set(x, 0.05, 0.75); g.add(r); } }),
  onUse(p, ctx, aim) {
    if ((ctx.equipment?.ammo?.('volt_rail_lance') ?? 1) <= 0) { sfx(ctx, 'empty'); return; }
    ctx.equipment?.addAmmo?.('volt_rail_lance', -1);
    const native=aimDir(p,aim);
    const shot=weaponShot(ctx,p,native.from.addScaledVector(native.dir,.6),native.dir);
    const { from, dir } = shot;
    ctx.combat?.fire('volt_rail_slug',shot);
    if (p.vel) { p.vel.x -= dir.x * 6; p.vel.z -= dir.z * 6; }
    sfx(ctx, 'blast', { pos: from }); fx(ctx, 'muzzle', from, { count: 8, size: 0.8, color: C.acid }); try { ctx.camera?.shake?.(0.2, 150); } catch (e) {}
  } });
export const waterCannon = defineWeapon({ ...WD('volt_water_cannon'), id: 'volt_water_cannon', franchise: FR, label: 'Water Cannon', kind: 'ranged', projectile: 'volt_water_blob', fireRate: 8, spread: 5, auto: true, ammo: 200, tier: 1, tags: ['water', 'push', 'hose'],
  description: 'Hose down enemies (pushes them, shorts out bots, douses fire)', color: 0x6fd8ff, sfx: 'splash',
  buildMesh: (kit) => { const F = VF(kit); const g = gunMesh(kit, 0.7, 'cyan', 'acid'); const tank = kit.cyl(0.16, 0.16, 0.4, kit.mat(0x6fd8ff, { transparent: true, opacity: 0.7 }), 10); tank.position.set(0, 0.12, -0.2); g.add(tank); void F; return g; } });

// grapple: pull toward the aim point (or a wall/roof in front) within 22 m
export const grapple = defineWeapon({ ...WD('volt_grapple_gun'), id: 'volt_grapple_gun', franchise: FR, label: 'Grapple Gun', kind: 'tool', fireRate: 1.5, tier: 1, tags: ['grapple', 'tool', 'traversal'],
  description: 'Fires a cable at the wall or roof ahead and yanks you there', color: C.magenta,
  buildMesh: (kit) => gunMesh(kit, 0.55, 'asphalt', 'magenta', (g) => { const hook = kit.cone(0.1, 0.2, glowM(kit, 'acid'), 4); hook.rotation.x = Math.PI / 2; hook.position.set(0, 0.02, 0.556); g.add(hook); }),
  onUse(p, ctx, aim) {
    const o = V(p.pos.x, p.pos.y + 1.2, p.pos.z); const f = fwdOf(p);
    let hit = null;
    for (const pitch of [0.35, 0.7, 0.1, 1.0]) { const d = V(f.x * Math.cos(pitch), Math.sin(pitch), f.z * Math.cos(pitch)); try { hit = ctx.world?.raycast?.(o, d, 22, MASK.SOLID); } catch (e) { hit = null; } if (hit) break; }
    if (!hit && aim?.point && aim.point.distanceTo(o) < 22 && aim.point.distanceTo(o) > 2) hit = { point: aim.point };
    if (!hit) { sfx(ctx, 'empty'); try { ctx.game?.toast?.('Nothing to grapple'); } catch (e) {} return; }
    const to = hit.point.clone().sub(p.pos); const dist = to.length(); const t = Math.min(0.9, 0.25 + dist / 40);
    const v = V(to.x / t, 0, to.z / t); v.y = to.y / t + 0.5 * 38 * t * 0.8 + 3;
    try { p.launch?.(v, { lockMs: t * 900 }); } catch (e) {}
    sfx(ctx, 'thrust', { pos: o }); fx(ctx, 'trail', hit.point, { count: 10, color: C.magenta }); addFlow(ctx, 8, 'grapple'); void _up;
  } });

// hover cape: hold attack in the air to hover/glide on rotor-thrust (fuel recharges on the ground)
const CAPE = new WeakMap();
export const hoverCape = defineWeapon({ ...WD('volt_hover_cape'), id: 'volt_hover_cape', franchise: FR, label: 'Hover Cape', kind: 'tool', fireRate: 20, auto: true, tier: 1, tags: ['glide', 'hover', 'cape', 'vigilante'],
  description: 'Caped-vigilante hover: hold attack in mid-air to float and glide (fuel recharges on landing)', color: C.magenta,
  buildMesh: (kit) => { const F = VF(kit); const g = kit.group(); const cape = kit.box(0.7, 0.9, 0.05, F.m('magenta')); cape.position.y = -0.45; g.add(cape); const trim = kit.box(0.72, 0.06, 0.06, glowM(kit, 'cyan')); g.add(trim); const em = kit.box(0.2, 0.2, 0.06, glowM(kit, 'acid')); em.position.set(0, -0.4, 0.03); em.rotation.z = 0.785; g.add(em); return g; },
  onUse(p, ctx) {
    let s = CAPE.get(p); if (!s) { s = { fuel: 1, last: 0 }; CAPE.set(p, s); }
    const now = ctx.time ?? 0; const dt = Math.min(0.1, now - s.last || 0.05); s.last = now;
    if (p.grounded) { s.fuel = 1; return; }
    if (s.fuel <= 0) return;
    s.fuel -= dt / 2.2;
    p.addExternalVelocity?.(V(Math.sin(p.yaw) * 2, (p.vel?.y ?? 0) < -1 ? 1.5 : 0.6, Math.cos(p.yaw) * 2));
    if (Math.random() < 0.5) fx(ctx, 'sparkle', V(p.pos.x, p.pos.y + 0.6, p.pos.z), { count: 1, color: C.magenta });
  } });
// recharge cape fuel when grounded even if not pressing attack: weapons tick via onUse only, so refill lazily (above)

// hack glove: aim at a hackable machine within 15 m and HOLD attack
export const hackGlove = defineWeapon({ ...WD('volt_hack_glove'), id: 'volt_hack_glove', franchise: FR, label: 'Hack Glove', kind: 'tool', fireRate: 10, auto: true, tier: 0, tags: ['hack', 'tool', 'signature'],
  description: 'Hold attack facing a terminal, door, turret, camera or drone (15 m) to hack it', color: C.cyan,
  buildMesh: (kit) => { const F = VF(kit); const g = kit.group(); g.add(F.panel(0.35, 0.3, 0.4, 'dark', 0.08)); for (let i = 0; i < 4; i++) { const f = kit.box(0.06, 0.06, 0.22, F.m('asphalt')); f.position.set(-0.12 + i * 0.08, 0.2, 0.2); g.add(f); } const pad = kit.box(0.25, 0.02, 0.25, glowM(kit, 'cyan')); pad.position.y = 0.3; g.add(pad); const r = neonRing(kit, 0.16, 0.02, 'magenta'); r.position.y = 0.32; g.add(r); return g; },
  onUse(p, ctx, aim) { const r = hackStep(ctx, p, aim, 0.1); if (!r) { const now = ctx.time ?? 0; if (!hackGlove._m || now - hackGlove._m > 2) { hackGlove._m = now; try { ctx.game?.toast?.('No hackable machine in range'); } catch (e) {} } } } });

// smoke pellets: smoke cloud; nearby enemies lose track of you (stunned/frozen-ish) for 3 s
export const smoke = defineWeapon({ ...WD('volt_smoke_pellets'), id: 'volt_smoke_pellets', franchise: FR, label: 'Smoke Pellets', kind: 'tool', fireRate: 0.7, ammo: 6, tier: 0, tags: ['ninja', 'stealth', 'tool'],
  description: 'Vanish in smoke: enemies nearby are dazed for 3 s', color: C.violet,
  buildMesh: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const b = kit.sphere(0.12, i ? kit.mat(C.violet) : glowM(kit, 'magenta', 0.5)); b.position.set(-0.15 + i * 0.15, 0, 0); g.add(b); } return g; },
  onUse(p, ctx) {
    if ((ctx.equipment?.ammo?.('volt_smoke_pellets') ?? 1) <= 0) { sfx(ctx, 'empty'); return; }
    ctx.equipment?.addAmmo?.('volt_smoke_pellets', -1);
    const c = V(p.pos.x, p.pos.y + 0.6, p.pos.z); fx(ctx, 'smoke', c, { count: 30, speed: 4, size: 2 }); fx(ctx, 'poof', c, { count: 16 }); sfx(ctx, 'poof', { pos: c });
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 6, (e) => e.isEnemy && !e.dead) || []) { e.dazedT = 3; e.stopT = Math.max(e.stopT || 0, 1.2); try { e.rig?.dizzy && (e.rig.dizzy.visible = true); } catch (er) {} }
    addFlow(ctx, 6, 'smoke');
  } });

// kunai rope: throw a kunai at a point; a temporary grind cable stretches from you to it
export const kunaiRope = defineWeapon({ ...WD('volt_kunai_rope'), id: 'volt_kunai_rope', franchise: FR, label: 'Kunai Rope', kind: 'tool', fireRate: 0.8, ammo: 8, tier: 2, tags: ['zipline', 'grind', 'ninja'],
  description: 'Pin a cable to the wall or roof ahead: a temporary grind line for 12 s', color: C.acid,
  buildMesh: (kit) => { const g = kit.group(); const b = kit.cone(0.07, 0.4, VF(kit).m('metal'), 4); b.position.y = 0.1; g.add(b); const r = neonRing(kit, 0.1, 0.02, 'acid');r.position.y=.081;
    const guard=kit.cyl(.092,.095,.026,VF(kit).m('dark'),10);guard.position.y=.069;g.add(r,guard); const h = kit.cyl(0.03, 0.03, 0.2, VF(kit).m('dark'), 6); h.position.y = -0.1; g.add(h); return g; },
  onUse(p, ctx, aim) {
    if ((ctx.equipment?.ammo?.('volt_kunai_rope') ?? 1) <= 0) { sfx(ctx, 'empty'); return; }
    const o = V(p.pos.x, p.pos.y + 1.2, p.pos.z); const f = fwdOf(p); let hit = null;
    for (const pitch of [0.25, 0.5, 0.05]) { const d = V(f.x * Math.cos(pitch), Math.sin(pitch), f.z * Math.cos(pitch)); try { hit = ctx.world?.raycast?.(o, d, 20, MASK.SOLID); } catch (e) {} if (hit && hit.dist > 3) break; hit = null; }
    const end = hit ? hit.point.clone() : o.clone().addScaledVector(f, 14).setY(o.y + 2);
    ctx.equipment?.addAmmo?.('volt_kunai_rope', -1);
    const start = V(p.pos.x - f.x * 1.5, p.pos.y - 0.6, p.pos.z - f.z * 1.5);
    spawnPart(ctx, 'volt_kunai_cable', start, 0, { offset: [end.x - start.x, end.y - 1 - start.y, end.z - start.z], speed: 12 });
    sfx(ctx, 'swing', { pos: o }); fx(ctx, 'sparkle', end, { count: 12, color: C.acid });
  } });

// paint blaster: globs mark enemies and paint solid acid platforms where they splat
export const paintBlaster = defineWeapon({ ...WD('volt_paint_blaster'), id: 'volt_paint_blaster', franchise: FR, label: 'Paint Blaster', kind: 'ranged', projectile: 'volt_paint_glob', fireRate: 2.5, ammo: 20, tier: 2, tags: ['paint', 'platform', 'tool'],
  description: 'Lob glowing paint: splats harden into temporary platforms; painted enemies glow', color: C.acid, sfx: 'pop',
  buildMesh: (kit) => gunMesh(kit, 0.5, 'magenta', 'acid', (g) => { const can = kit.cyl(0.12, 0.12, 0.3, glowM(kit, 'acid', 0.6), 10); can.position.set(0,.119,-.1); g.add(can); }),
  onUse(p, ctx, aim) {
    if ((ctx.equipment?.ammo?.('volt_paint_blaster') ?? 1) <= 0) { sfx(ctx, 'empty'); return; }
    ctx.equipment?.addAmmo?.('volt_paint_blaster', -1);
    const f = fwdOf(p); const from = V(p.pos.x + f.x * 0.6, p.pos.y + 1.1, p.pos.z + f.z * 0.6);
    const dir = aim?.entity ? V(aim.entity.pos.x - from.x, 0.5, aim.entity.pos.z - from.z).normalize() : V(f.x, 0.35, f.z).normalize();
    const shot=weaponShot(ctx,p,from,dir);
    ctx.combat?.fire('volt_paint_glob',shot);sfx(ctx,'pop',{pos:shot.from});
  } });

// boom box: sonic knockback ring around you
export const boomBox = defineWeapon({ ...WD('volt_boom_box'), id: 'volt_boom_box', franchise: FR, label: 'Boom Box', kind: 'tool', fireRate: 0.8, tier: 2, tags: ['sonic', 'knockback', 'music'],
  description: 'Drop the bass: a sonic ring knocks every enemy around you away', color: C.violet,
  buildMesh: (kit) => { const F = VF(kit); const g = kit.group(); g.add(F.panel(0.7, 0.4, 0.25, 'dark', 0.08)); for (const x of [-0.2, 0.2]) { const s = kit.cyl(0.12, 0.12, 0.04, glowM(kit, 'violet'), 14); s.rotation.x = Math.PI / 2; s.position.set(x, 0.2, 0.111); g.add(s); } const h = kit.box(0.5, 0.05, 0.05, 'metal'); h.position.y = 0.45; g.add(h);
    for(const x of [-.206,.206]){
      const brace=kit.box(.058,.096,.06,'metal');brace.position.set(x,.38,0);g.add(brace);
    }
    return g; },
  onUse(p, ctx) {
    const c = V(p.pos.x, p.pos.y + 0.6, p.pos.z); fx(ctx, 'ring', c, { size: 5, color: C.violet }); fx(ctx, 'shock', c, { count: 14, color: C.violet }); sfx(ctx, 'blast', { pos: c, pitch: 0.7 });
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 5, (e) => e.isActor && !e.dead && e !== p && !e.isProjectile) || []) { const d = V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize(); try { e.onHit?.({ kind: 'blunt', damage: 0.5 * flowMul(ctx), knock: 14, from: p, dir: d }, ctx); } catch (er) {} }
    addFlow(ctx, 5, 'boom');
  } });

export const projectiles = [shurikenStar, plasmaBolt, railSlug, waterBlob, empOrb, paintGlob, droneZap, sniperBolt, enemyShuriken, sonicRing];
export const weapons = [katana, tonfas, shuriken, smg, railLance, waterCannon, grapple, hoverCape, hackGlove, smoke, kunaiRope, paintBlaster, boomBox];
export default [...projectiles, ...weapons].filter(Boolean);
