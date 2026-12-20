import {weaponShot} from '../../systems/rangedTuning.js';
// stomp gear: projectiles (defineProjectile) + weapons/tools (defineWeapon).
// Monster-side: Lamp-post Club, Billboard Shield, Train Nunchuk, Wrecking-Ball Flail, Monster Claw Gloves.
// Corps-side: Corps Blaster, Beam Bazooka, Hydrant Hose, Megaphone Cone, Rocket Fist, Shrink Ray Pistol, Jet Pack.
import * as THREE from 'three';
import {rodBetween} from '../../gfx/gearMesh.js';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { C, S, FR, ball, cylC, coneC, hazardStripes, toyTower } from './models.js';
import { activeMonster } from './rampage.js';
import { ARCHETYPES } from '../../systems/weapons.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
const facing = (p, out = new THREE.Vector3()) => out.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
function aimDir(p, aim, out = new THREE.Vector3()) {
  if (aim?.entity?.pos) { out.set(aim.entity.pos.x - p.pos.x, aim.entity.pos.y + 0.5 - (p.pos.y + 1), aim.entity.pos.z - p.pos.z); if (out.lengthSq() > 1e-4) return out.normalize(); }
  if (aim?.dir) return out.copy(aim.dir).normalize();
  return facing(p, out);
}
const centered = (kit, o, y) => { o.position.y = y; return kit.group(o); };
const glowBall = (kit, r, c, op = 1) => { const b = ball(kit, r, c, { emissive: c, emissiveIntensity: 1, transparent: op < 1, opacity: op }); b.castShadow = false; return b; };

// ============================================================ projectiles
const P = (spec) => defineProjectile({ franchise: FR, ...spec });
export const beamBreath = P({ id: 'stomp_beam_breath', speed: 34, radius: 0.5, life: 0.6, pierce: 3, hit: { kind: 'fire', damage: 2, element: 'fire', knock: 4 }, trail: 'ember', color: C.beam,
  buildMesh: (kit) => { const b = glowBall(kit, 0.5, C.beam, 0.75); b.scale.z = 2.2; return centered(kit, b, 0.5); } });
export const thrownBuilding = P({ id: 'stomp_thrown_building', speed: 24, gravity: 14, radius: 0.9, life: 4, hit: { kind: 'explosion', damage: 4, knock: 10 }, splash: 4, trail: 'dust', color: C.pink,
  buildMesh: (kit) => { const t = toyTower(kit, 1.4, 1.6, 1.4, C.pink, 2); t.position.y = 0.1; return kit.group(t); } });
export const tankShell = P({ id: 'stomp_tank_shell', speed: 18, gravity: 6, radius: 0.2, life: 3, hit: { kind: 'blunt', damage: 1, knock: 4 }, splash: 1.2, trail: 'smoke', color: C.steelDark,
  buildMesh: (kit) => { const s = cylC(kit, 0.1, 0.14, 0.4, C.hazard, 8); s.rotation.x = Math.PI / 2; return centered(kit, s, 0.2); } });
export const tankShellP = P({ id: 'stomp_tank_shell_p', speed: 26, gravity: 5, radius: 0.25, life: 3, hit: { kind: 'explosion', damage: 3, knock: 6 }, splash: 2, trail: 'smoke', color: C.corps,
  buildMesh: (kit) => { const s = cylC(kit, 0.12, 0.17, 0.5, C.corps, 8); s.rotation.x = Math.PI / 2; return centered(kit, s, 0.25); } });
export const jetMissile = P({ id: 'stomp_jet_missile', speed: 15, radius: 0.2, life: 3.5, homing: 2.2, hit: { kind: 'explosion', damage: 1 }, splash: 1.6, trail: 'smoke', color: C.white,
  buildMesh: (kit) => { const g = kit.group(); const b = cylC(kit, 0.07, 0.07, 0.6, C.white, 8); b.rotation.x = Math.PI / 2; b.position.y = 0.2; g.add(b); const n = coneC(kit, 0.07, 0.18, C.red, 8); n.rotation.x = Math.PI / 2; n.position.set(0, 0.2, 0.38); g.add(n); return g; } });
export const corpsRay = P({ id: 'stomp_corps_ray', speed: 30, radius: 0.25, life: 1.6, hit: { kind: 'shock', damage: 1, element: 'shock' }, trail: 'shock', color: 0x7fe8ff,
  buildMesh: (kit) => { const b = glowBall(kit, 0.22, 0x7fe8ff); b.scale.z = 3; return centered(kit, b, 0.25); } });
export const shrinkBolt = P({ id: 'stomp_shrink_bolt', speed: 20, radius: 0.35, life: 2.2, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: 0xff7ab8,
  onImpact: (proj, info, ctx) => { const e = info?.entity; if (e && (e === ctx.player || e.isMonsterSuit)) activeMonster(ctx)?.shrink(); if (e?.isEnemy && !proj.fromPlayer) return; if (e?.isEnemy && proj.fromPlayer && !e.isBoss && !e.isBigMonster && !e.dead) { e.poke?.(-0.8); e.shrunkT = 6; } },
  buildMesh: (kit) => { const g = kit.group(); const r = kit.torus(0.25, 0.06, kit.mat(0xff7ab8, { emissive: 0xff7ab8 })); r.position.y = 0.1; g.add(r); g.add(centered(kit, glowBall(kit, 0.12, 0xffffff), 0.35)); return g; } });
export const corpsBolt = P({ id: 'stomp_corps_bolt', speed: 32, radius: 0.14, life: 1.3, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: C.hazard,
  buildMesh: (kit) => { const b = glowBall(kit, 0.12, C.hazard); b.scale.z = 2.5; return centered(kit, b, 0.14); } });
export const bazookaBeam = P({ id: 'stomp_bazooka_beam', speed: 36, radius: 0.35, life: 1.4, pierce: 4, hit: { kind: 'shock', damage: 3, element: 'shock', knock: 6 }, trail: 'shock', color: 0x7fe8ff,
  buildMesh: (kit) => { const b = glowBall(kit, 0.35, 0x7fe8ff, 0.85); b.scale.z = 3.5; return centered(kit, b, 0.35); } });
export const hoseWater = P({ id: 'stomp_hose_water', speed: 22, gravity: 4, radius: 0.28, life: 0.7, pierce: 3, hit: { kind: 'water', damage: 1, element: 'water', knock: 8 }, trail: 'bubble', color: C.water,
  buildMesh: (kit) => { const b = ball(kit, 0.28, C.water, { transparent: true, opacity: 0.7 }); b.scale.z = 1.6; b.castShadow = false; return centered(kit, b, 0.28); } });
export const coneWave = P({ id: 'stomp_cone_wave', speed: 18, radius: 0.6, life: 0.45, pierce: 6, hit: { kind: 'shock', damage: 1, knock: 10 }, color: C.hazard,
  buildMesh: (kit) => { const t = kit.torus(0.5, 0.06, kit.mat(C.hazard, { emissive: C.hazard, transparent: true, opacity: 0.7 })); t.position.y = 0.1; return kit.group(t); } });
export const rocketFist = P({ id: 'stomp_rocket_fist', speed: 22, radius: 0.35, life: 1.6, returns: true, pierce: 3, hit: { kind: 'blunt', damage: 2, knock: 9 }, trail: 'smoke', color: C.red,
  buildMesh: (kit) => { const g = kit.group(); const f = kit.roundedBox(0.45, 0.4, 0.45, 0.1, C.red); g.add(f); const cuff = cylC(kit, 0.18, 0.18, 0.2, C.hazard, 10); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0.2, -0.3); g.add(cuff); return g; } });
export const mothDust = P({ id: 'stomp_moth_dust', speed: 9, radius: 0.45, life: 2.2, homing: 1.2, hit: { kind: 'magic', damage: 1 }, trail: 'sparkle', color: C.mothWing,
  buildMesh: (kit) => centered(kit, glowBall(kit, 0.35, C.mothWing, 0.6), 0.45) });
export const slimeGlob = P({ id: 'stomp_slime_glob', speed: 13, gravity: 12, radius: 0.35, life: 3, hit: { kind: 'water', damage: 1 }, splash: 1.4, color: C.slime,
  buildMesh: (kit) => { const b = kit.blob(0.35, C.slime, { transparent: true, opacity: 0.85 }, 1, 0.9, 1); return kit.group(b); } });
export const crabBubble = P({ id: 'stomp_crab_bubble', speed: 8, radius: 0.4, life: 3, homing: 0.8, hit: { kind: 'water', damage: 1 }, trail: 'bubble', color: 0xbff0ff,
  buildMesh: (kit) => centered(kit, ball(kit, 0.4, 0xbff0ff, { transparent: true, opacity: 0.5 }), 0.4) });
export const titanMissile = P({ id: 'stomp_titan_missile', speed: 14, radius: 0.3, life: 4, homing: 1.8, hit: { kind: 'explosion', damage: 1 }, splash: 2.2, trail: 'smoke', color: C.red,
  buildMesh: (kit) => { const g = kit.group(); const b = cylC(kit, 0.12, 0.12, 0.8, C.red, 8); b.rotation.x = Math.PI / 2; b.position.y = 0.3; g.add(b); const n = coneC(kit, 0.12, 0.25, C.hazard, 8); n.rotation.x = Math.PI / 2; n.position.set(0, 0.3, 0.5); g.add(n); return g; } });
export const titanBeam = P({ id: 'stomp_titan_beam', speed: 26, radius: 0.55, life: 1.8, pierce: 2, hit: { kind: 'shock', damage: 1, element: 'shock' }, trail: 'shock', color: 0xffe066,
  buildMesh: (kit) => { const b = glowBall(kit, 0.5, 0xffe066, 0.8); b.scale.z = 2.6; return centered(kit, b, 0.55); } });
export const robotBolt = P({ id: 'stomp_robot_bolt', speed: 34, radius: 0.3, life: 1.5, pierce: 1, hit: { kind: 'shock', damage: 2, element: 'shock', knock: 5 }, trail: 'shock', color: 0x7fe8ff,
  buildMesh: (kit) => { const b = glowBall(kit, 0.28, 0x7fe8ff); b.scale.z = 2.4; return centered(kit, b, 0.3); } });
export const jetCannon = P({ id: 'stomp_jet_cannon', speed: 44, radius: 0.15, life: 1.4, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: C.hazard });
export const fizzBomb = P({ id: 'stomp_fizz_bomb', speed: 14, gravity: 16, radius: 0.25, life: 3, bounce: 1, hit: { kind: 'explosion', damage: 2 }, splash: 2.4, color: C.lemon,
  buildMesh: (kit) => { const g = kit.group(); const c = kit.cyl(0.15, 0.15, 0.4, C.lemon, 10); g.add(c); const cap = kit.cyl(0.08, 0.1, 0.1, C.red, 8); cap.position.y = 0.4; g.add(cap); return g; } });
export const PROJECTILES = [beamBreath, thrownBuilding, tankShell, tankShellP, jetMissile, corpsRay, shrinkBolt, corpsBolt, bazookaBeam, hoseWater, coneWave, rocketFist, mothDust, slimeGlob, crabBubble, titanMissile, titanBeam, robotBolt, jetCannon, fizzBomb];

// ============================================================ weapon models
function lampPost(kit) { const g = kit.group(); g.add(kit.cyl(0.05, 0.06, 1.2, C.steelDark, 8)); const arm = kit.box(0.3, 0.05, 0.05, C.steelDark); arm.position.set(0.12, 1.15, 0); g.add(arm); const lamp = kit.cone(0.13, 0.15, C.hazard, 10); lamp.rotation.z = Math.PI; lamp.position.set(0.26, 1.18, 0); g.add(lamp); const bulb = glowBall(kit, 0.07, C.lemon); bulb.position.set(0.26, 1.02, 0); g.add(bulb); return g; }
function billboard(kit) { const g = kit.group(); const b = kit.roundedBox(0.9, 0.6, 0.06, 0.03, C.cream); b.position.y = 0.2; g.add(b); const ad = kit.box(0.7, 0.35, 0.02, C.pink); ad.position.set(0, 0.32, 0.04); g.add(ad); const dot = ball(kit, 0.08, C.hazard); dot.position.set(-0.18, 0.47, 0.06); g.add(dot); const st = hazardStripes(kit, 0.9, 0.08, 0.07); st.position.y = 0.16; g.add(st); const h = kit.box(0.08, 0.3, 0.08, C.steelDark); h.position.set(0, 0, -0.06); g.add(h); return g; }
function trainNunchuk(kit) { const g = kit.group(); for (const sx of [-1, 1]) { const car = kit.roundedBox(0.2, 0.22, 0.42, 0.05, sx < 0 ? C.red : C.sky); car.position.set(sx * 0.2, sx < 0 ? 0 : 0.35, 0); car.rotation.z = sx * 0.3; g.add(car); const win = kit.box(0.21, 0.07, 0.3, C.glass); win.position.set(sx * 0.2, (sx < 0 ? 0 : 0.35) + 0.12, 0); win.rotation.z = sx * 0.3; g.add(win); } const joint=kit.sphere(.039,C.hazard);joint.position.set(0,.23,0);
    g.add(joint,rodBetween(kit,[-.16,.148,0],[0,.269,0],.021,C.steel),
      rodBetween(kit,[0,.269,0],[.169,.416,0],.021,C.steel)); return g; }
function wreckingBall(kit) { const g = kit.group(); g.add(kit.cyl(0.04, 0.04, 0.5, C.hazard, 6)); for (let i = 0; i < 4; i++) { const l = kit.torus(0.05, 0.015, C.steel); l.position.y = 0.5 + i * 0.09; l.rotation.y = i * 1.57; g.add(l); } const b = ball(kit, 0.25, C.ink); b.position.y = 1.1; g.add(b); return g; }
function claws(kit) { const g = kit.group(); const m = kit.roundedBox(0.3, 0.28, 0.32, 0.1, C.green); g.add(m); for (let i = -1; i <= 1; i++) { const c = coneC(kit, 0.04, 0.2, C.cream, 5); c.rotation.x = Math.PI / 2; c.position.set(i * 0.09, 0.16, 0.24); g.add(c); } return g; }
function blaster(kit, c = C.corps) { const F = S(kit); const g = kit.group(); const b = F.panel(0.16, 0.2, 0.55, c, 0.05); b.position.y = 0.1; g.add(b); const br = cylC(kit, 0.05, 0.05, 0.25, C.steelDark, 8); br.rotation.x = Math.PI / 2; br.position.set(0, 0.22, 0.38); g.add(br); const gr = F.panel(0.1, 0.22, 0.12, C.ink, 0.03); gr.position.set(0, -0.1, -0.1); gr.rotation.x = -0.3; g.add(gr); const st = kit.box(0.17, 0.04, 0.2, C.hazard); st.position.set(0, 0.3, 0); g.add(st); return g; }
function bazooka(kit) { const g = kit.group(); const t = cylC(kit, 0.12, 0.12, 1.0, C.olive, 12); t.rotation.x = Math.PI / 2; t.position.y = 0.2; g.add(t); const m = cylC(kit, 0.16, 0.12, 0.15, C.hazard, 12); m.rotation.x = Math.PI / 2; m.position.set(0, 0.2, 0.55); g.add(m); const dish = cylC(kit, 0.14, 0.14, 0.02, 0x7fe8ff, 12, { emissive: 0x7fe8ff }); dish.rotation.x = Math.PI / 2; dish.position.set(0, 0.2, 0.63); g.add(dish); return g; }
function hose(kit) { const g = kit.group(); const n = cylC(kit, 0.06, 0.09, 0.45, C.hazard, 10); n.rotation.x = Math.PI / 2; n.position.set(0, 0.15, 0.2); g.add(n); const coil = kit.torus(0.16, 0.05, C.red); coil.rotation.y = Math.PI / 2; coil.position.set(0, -0.05, -0.1); g.add(coil); return g; }
function megaphone(kit) { const g = kit.group(); const c = cylC(kit, 0.22, 0.07, 0.5, C.hazard, 12); c.rotation.x = Math.PI / 2; c.position.set(0, 0.2, 0.2); g.add(c); const band = cylC(kit, 0.23, 0.23, 0.06, C.ink, 12); band.rotation.x = Math.PI / 2; band.position.set(0, 0.2, 0.44); g.add(band); const h = kit.box(0.06, 0.2, 0.06, C.ink); h.position.set(0, 0, 0.05); g.add(h); return g; }
function rocketGlove(kit) { const g = kit.group(); const f = kit.roundedBox(0.36, 0.32, 0.36, 0.1, C.red); f.position.y = 0.1; g.add(f); const c = cylC(kit, 0.15, 0.15, 0.25, C.hazard, 10); c.rotation.x = Math.PI / 2; c.position.set(0, 0.26, -0.25); g.add(c); return g; }
function shrinkPistol(kit) { const g = blaster(kit, 0xff7ab8); const r = kit.torus(0.08, 0.025, kit.mat(0xff7ab8, { emissive: 0xff7ab8 })); r.position.set(0, 0.14, 0.5); g.add(r); return g; }
function jetpack(kit) { const g = kit.group(); for (const sx of [-1, 1]) { const t = kit.capsule(0.12, 0.35, C.corps); t.position.set(sx * 0.14, -0.6, -0.05); g.add(t); const fl = coneC(kit, 0.09, 0.2, C.orange, 8, { emissive: C.orange }); fl.rotation.x = Math.PI; fl.position.set(sx * 0.14, -0.72, -0.05); g.add(fl); } const st = kit.box(0.4, 0.06, 0.1, C.hazard); st.position.set(0, -0.3, -0.05); g.add(st); return g; }

// ============================================================ weapons
// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
const DECL = {
  stomp_beam_bazooka: 'coilgun:piercer', stomp_billboard_shield: 'tower:tallorder', stomp_claw_gloves: 'grapplers:reach', stomp_corps_blaster: 'popper:chilling',
  stomp_corps_jetpack: 'rig', stomp_fizz_launcher: 'cluster:springheel', stomp_hydrant_hose: 'hose:glass', stomp_lamp_post_club: 'slugger:wide', stomp_megaphone: 'horn:reach',
  stomp_rocket_fist: 'pistons:returning', stomp_shrink_pistol: 'popper:sapping', stomp_train_nunchuk: 'lash:heavyhand', stomp_wrecking_flail: 'ballchain:giantkiller',
};
function declared(id) {
  const row = DECL[id]; if (!row) return {};
  const [a, t] = row.split(':');
  if (a === 'rig' || a === 'gadget') return { family: a, traits: [] };
  return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] };
}
const W = (spec) => defineWeapon({ franchise: FR, ...declared(spec.id), ...spec });
export const lampPostClub = W({ id: 'stomp_lamp_post_club', label: 'Lamp-post Club', kind: 'melee', tier: 0, tags: ['club', 'blunt', 'monster', 'street'], description: 'A street lamp torn from the kerb: wide blunt swings that crack toy buildings',
  combo: [{ time: 0.42, active: [0.1, 0.22], range: 2.2, arcDeg: 150, damage: 2, hit: 'blunt', knock: 8 }, { time: 0.55, active: [0.12, 0.3], range: 2.5, arcDeg: 200, damage: 3, hit: 'blunt', knock: 11, lunge: 2 }],
  buildMesh: (kit) => lampPost(kit) });
export const billboardShield = W({ id: 'stomp_billboard_shield', label: 'Billboard Shield', tool: 'shield', kind: 'tool', tier: 1, tags: ['shield', 'block', 'reflect'], description: 'Hold aim to block behind a roadside billboard; shots bounce back at the Corps', reflect: true,
  combo: [{ time: 0.4, range: 1.6, arcDeg: 120, damage: 1, hit: 'blunt', knock: 9 }],
  buildMesh: (kit) => billboard(kit) });
export const trainNunchukW = W({ id: 'stomp_train_nunchuk', label: 'Train Nunchuk', kind: 'melee', tier: 2, tags: ['nunchuk', 'train', 'combo', 'blunt'], description: 'Two toy train cars on a chain: a fast 4-hit flurry ending in a 360 spin',
  combo: [{ time: 0.22, range: 2.0, arcDeg: 120, damage: 1, hit: 'blunt' }, { time: 0.22, range: 2.0, arcDeg: 120, damage: 1, hit: 'blunt' }, { time: 0.25, range: 2.2, arcDeg: 140, damage: 1, hit: 'blunt', lunge: 2 }, { time: 0.5, range: 2.6, arcDeg: 360, damage: 2, hit: 'blunt', knock: 10 }],
  buildMesh: (kit) => trainNunchuk(kit) });
export const wreckingFlail = W({ id: 'stomp_wrecking_flail', label: 'Wrecking-Ball Flail', kind: 'melee', tier: 3, tags: ['flail', 'heavy', 'crush', 'demolition'], description: 'Demolition ball on a chain: slow, crushing, flattens toy buildings in one swing',
  fireRate: 0.9,
  onUse: (p, ctx) => {
    const ex = new Set();
    ctx.combat?.meleeArc(p.pos, p.yaw, { range: 3.2, arcDeg: 180, hit: { kind: 'crush', damage: 4, knock: 12 }, owner: p, statics: true, staticKind: 'crush', exclude: ex });
    fx(ctx, 'slashArc', _a.set(p.pos.x + Math.sin(p.yaw) * 2, p.pos.y + 0.9, p.pos.z + Math.cos(p.yaw) * 2), { size: 3, color: C.ink }); sfx(ctx, 'swing', p.pos, { pitch: 0.5 });
    try { ctx.camera?.shake?.(0.2, 160); } catch (e) {} p.model?.throwAnim?.();
  },
  buildMesh: (kit) => wreckingBall(kit) });
export const clawGloves = W({ id: 'stomp_claw_gloves', label: 'Monster Claw Gloves', kind: 'melee', tier: 0, tags: ['claws', 'gloves', 'monster', 'slash'], description: 'Fuzzy green monster mitts: a quick 3-swipe combo that feeds the Rampage Meter when you wreck stuff',
  combo: [{ time: 0.2, range: 1.6, arcDeg: 110, damage: 1, hit: 'slash' }, { time: 0.2, range: 1.6, arcDeg: 110, damage: 1, hit: 'slash' }, { time: 0.38, range: 1.9, arcDeg: 160, damage: 2, hit: 'slash', knock: 6, lunge: 3 }],
  buildMesh: (kit) => claws(kit) });
export const corpsBlaster = W({ id: 'stomp_corps_blaster', label: 'Corps Blaster', kind: 'ranged', tier: 0, tags: ['blaster', 'gun', 'corps'], description: 'Standard-issue Defence Corps toy blaster',
  projectile: 'stomp_corps_bolt', fireRate: 5, ammo: 60, sfx: 'laser', buildMesh: (kit) => blaster(kit) });
export const beamBazooka = W({ id: 'stomp_beam_bazooka', label: 'Beam Bazooka', kind: 'ranged', tier: 2, tags: ['bazooka', 'beam', 'pierce', 'charge'], description: 'Charge-up anti-monster beam that pierces a whole column of foes',
  projectile: 'stomp_bazooka_beam', fireRate: 0.8, charge: 0.6, ammo: 12, recoil: 4, sfx: 'blast', buildMesh: (kit) => bazooka(kit) });
export const hydrantHose = W({ id: 'stomp_hydrant_hose', label: 'Hydrant Hose', kind: 'ranged', tier: 1, tags: ['water', 'hose', 'spray'], description: 'Fire-hydrant hose: a strong water stream that shoves foes back',
  projectile: 'stomp_hose_water', fireRate: 9, auto: true, spread: 4, ammo: 120, sfx: 'splash', buildMesh: (kit) => hose(kit) });
export const megaphoneCone = W({ id: 'stomp_megaphone', label: 'Megaphone Cone', kind: 'ranged', tier: 1, tags: ['sonic', 'shout', 'knockback'], description: '"PLEASE REMAIN CALM!" A sonic ring that knocks everything back',
  fireRate: 1.5,spread:90/Math.PI,
  onUse: (p, ctx, aim) => {
    const d = aimDir(p, aim, _a);
    for (let i = -1; i <= 1; i++) {
      ctx.combat?.fire('stomp_cone_wave',weaponShot(ctx,p,chest(p,_b),d,i*.25));
    }
    sfx(ctx, 'whistle', p.pos, { pitch: 0.6 }); fx(ctx, 'ring', chest(p), { size: 1.5, color: C.hazard });
  },
  buildMesh: (kit) => megaphone(kit) });
export const rocketFistW = W({ id: 'stomp_rocket_fist', label: 'Rocket Fist', kind: 'ranged', tier: 2, tags: ['punch', 'robot', 'boomerang'], description: 'Super-robot spare part: launch your fist, it punches through foes and flies back',
  projectile: 'stomp_rocket_fist', fireRate: 1, sfx: 'thrust', buildMesh: (kit) => rocketGlove(kit) });
export const shrinkPistolW = W({ id: 'stomp_shrink_pistol', label: 'Shrink Ray Pistol', kind: 'ranged', tier: 3, tags: ['shrink', 'ray', 'magic'], description: 'Corps prototype: shrunk foes go tiny and harmless for a few seconds (then pop when stomped)',
  projectile: 'stomp_shrink_bolt', fireRate: 1.6, ammo: 20, sfx: 'zap', buildMesh: (kit) => shrinkPistol(kit) });
export const fizzLauncher = W({ id: 'stomp_fizz_launcher', label: 'Fizz-Can Launcher', kind: 'ranged', tier: 2, tags: ['bomb', 'launcher', 'explosive', 'soda'], description: 'Lobs shaken soda cans that bounce once and BURST',
  projectile: 'stomp_fizz_bomb', fireRate: 1.1, ammo: 14, sfx: 'cannon', buildMesh: (kit) => { const g = bazooka(kit); return g; } });
export const corpsJetpack = W({ id: 'stomp_corps_jetpack', label: 'Corps Jetpack', slot: 'back', tool: 'jetpack', kind: 'tool', tier: 2, tags: ['jetpack', 'fly', 'back'], description: 'Back slot: hold jump in the air to fly with Defence Corps rockets', fuel: 1.6, thrust: 26,
  buildMesh: (kit) => jetpack(kit) });
export const WEAPONS = [lampPostClub, billboardShield, trainNunchukW, wreckingFlail, clawGloves, corpsBlaster, beamBazooka, hydrantHose, megaphoneCone, rocketFistW, shrinkPistolW, fizzLauncher, corpsJetpack];
