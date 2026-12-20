// gulch gear: projectiles, guns (Six-Popper with reload, Lever Rifle, Scattergun, Slingshot, Rivet Gun, Gatling Crank, Bola),
// tools (Lasso, Pickaxe, Steam Gauntlet, Prospector's Pan, Hot Poker, Dynamite Satchel), props (dynamite, TNT keg,
// tonic, tumbleweed, barrel) and spells (Quick Draw, Dust Devil, Ricochet, Tumbleweed Stampede, Steam Burst, Gold Rush).
import * as THREE from 'three';
import {rodBetween} from '../../gfx/gearMesh.js';
import { rand } from '../../parts/enemies_base.js';
import { defineWeapon, defineProjectile, defineSpell, defineProp } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { ARCHETYPES } from '../../systems/weapons.js';
import { C, at, cylZ, cylX, ballC, cog, barrel, bulb } from './models.js';

const FR = 'gulch';
const _v = new THREE.Vector3();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sfx = (ctx, n, pos, o = {}) => { try { ctx.audio?.play?.(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o = {}) => { try { ctx.particles?.burst?.(k, pos, o); } catch (e) {} };
const spawn = (ctx, type, pos, o = {}) => { try { return ctx.spawn?.(type, { pos: [pos.x, pos.y, pos.z], ...o }) || null; } catch (e) { console.error(e); return null; } };
const chest = (p) => V(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1.0, p.pos.z + Math.cos(p.yaw) * 0.6);
const aimDir = (p, aim) => (aim?.dir?.isVector3 ? aim.dir.clone() : V(Math.sin(p.yaw), 0, Math.cos(p.yaw))).normalize();
// bullets that strike scenery give gulch mechanisms (targets, valves, poles, TNT) a chance to react
function poke(ctx, point, hit, proj) {
  if (!point || !ctx.world?.entitiesInRadius) return;
  let best = null, bd = 1.6;
  for (const e of ctx.world.entitiesInRadius(point, 4, (e) => !e.isActor && typeof e.onHit === 'function' && e.alive !== false) || []) {
    const dy = point.y - e.pos.y; if (dy < -0.4 || dy > 5) continue; const d = Math.hypot(point.x - e.pos.x, point.z - e.pos.z); if (d < bd) { bd = d; best = e; }
  }
  if (best) try { best.onHit({ ...hit, from: proj?.owner ?? ctx.player, dir: proj?.body?.vel?.clone?.().normalize?.() ?? V(0, 0, 1), pos: point.clone() }, ctx); } catch (e) {}
}
const pokeImpact = (hit) => (proj, info, ctx) => { if (!info?.entity && !info?.expired && proj?.fromPlayer) poke(ctx, info.point, hit, proj); };

// ------------------------------------------------------------------ projectiles
const bulletMesh = (c, len = 0.3, r = 0.07) => (kit) => { const g = kit.group(); const m = kit.cyl(r, r, len, c, 8, { emissive: c, emissiveIntensity: 0.6 }); m.geometry.translate(0, -len / 2, 0); m.rotation.x = Math.PI / 2; m.castShadow = false; g.add(m); const tip = ballC(kit, r, c, { emissive: c, emissiveIntensity: 0.6 }); tip.position.z = len / 2; tip.castShadow = false; g.add(tip); return g; };
export const projectiles = [
  defineProjectile({ id: 'gulch_bullet', franchise: FR, speed: 44, radius: 0.1, life: 1.2, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0xffd36a, buildMesh: bulletMesh(0xffd36a), onImpact: pokeImpact({ kind: 'shot', damage: 1 }) }),
  defineProjectile({ id: 'gulch_rifle_round', franchise: FR, speed: 64, radius: 0.1, life: 1.2, pierce: 3, hit: { kind: 'pierce', damage: 2, knock: 4 }, trail: 'trail', color: 0xffb347, buildMesh: bulletMesh(0xffb347, 0.5), onImpact: pokeImpact({ kind: 'shot', damage: 2 }) }),
  defineProjectile({ id: 'gulch_buckshot', franchise: FR, speed: 36, radius: 0.09, life: 0.38, hit: { kind: 'shot', damage: 1, knock: 3 }, color: 0xffe9a0, onImpact: pokeImpact({ kind: 'shot', damage: 1 }) }),
  defineProjectile({ id: 'gulch_pebble', franchise: FR, speed: 28, gravity: 14, radius: 0.12, life: 2, bounce: 2, hit: { kind: 'blunt', damage: 1 }, color: C.sandDark, buildMesh: (kit) => kit.group(kit.blob(0.12, C.sandDark)), onImpact: pokeImpact({ kind: 'blunt', damage: 1 }) }),
  defineProjectile({ id: 'gulch_rivet', franchise: FR, speed: 40, radius: 0.08, life: 1, hit: { kind: 'pierce', damage: 1, knock: 1 }, stick: 2.5, color: C.brass, buildMesh: bulletMesh(C.brass, 0.22, 0.05),
    onImpact: (proj, info, ctx) => { const e = info?.entity; if (e && e !== ctx.player && !e.dead) { if (typeof e.pin === 'function') e.pin(1.5); else if (e.body?.vel) e.body.vel.set(0, Math.min(0, e.body.vel.y), 0); } else pokeImpact({ kind: 'pierce', damage: 1 })(proj, info, ctx); } }),
  defineProjectile({ id: 'gulch_bola_shot', franchise: FR, speed: 22, gravity: 8, radius: 0.25, life: 1.5, hit: { kind: 'blunt', damage: 1, knock: 0 }, spin: 14, color: C.leather,
    buildMesh: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const b = ballC(kit, 0.1, C.iron); b.position.set(Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28); g.add(b); const r = kit.cyl(0.015, 0.015, 0.28, C.leather, 4); r.geometry.translate(0, -0.14, 0); r.rotation.set(Math.PI / 2, 0, 0); r.rotation.y = a; r.position.set(Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14); g.add(r); } return g; },
    onImpact: (proj, info, ctx) => { const e = info?.entity; if (e && e !== ctx.player && typeof e.pin === 'function') e.pin(3.5); } }),
  defineProjectile({ id: 'gulch_ricochet_shot', franchise: FR, speed: 38, radius: 0.13, life: 3, bounce: 5, homing: 2.5, pierce: 2, hit: { kind: 'shot', damage: 2 }, trail: 'sparkle', color: 0xffe066, buildMesh: bulletMesh(0xffe066, 0.36, 0.1) }),
  defineProjectile({ id: 'gulch_steam_bolt', franchise: FR, speed: 24, radius: 0.22, life: 1.4, hit: { kind: 'water', damage: 1, knock: 4 }, trail: 'smoke', color: 0xffffff,
    buildMesh: (kit) => { const m = kit.mat(0xffffff, { transparent: true, opacity: 0.85 }); const g = kit.group(); for (const [z, r] of [[0, 0.22], [-0.2, 0.16], [-0.36, 0.1]]) { const b = ballC(kit, r, m); b.position.z = z; b.castShadow = false; g.add(b); } return g; } }),
  // enemy fire
  defineProjectile({ id: 'gulch_outlaw_bullet', franchise: FR, speed: 20, radius: 0.15, life: 2.2, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0xff5a3a, buildMesh: bulletMesh(0xff5a3a, 0.36, 0.1) }),
  defineProjectile({ id: 'gulch_sniper_round', franchise: FR, speed: 46, radius: 0.13, life: 1.6, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0xff3030, buildMesh: bulletMesh(0xff3030, 0.6, 0.09) }),
  defineProjectile({ id: 'gulch_cactus_needle', franchise: FR, speed: 13, radius: 0.12, life: 1.3, hit: { kind: 'pierce', damage: 1 }, color: C.cream, buildMesh: bulletMesh(C.cream, 0.4, 0.04) }),
  defineProjectile({ id: 'gulch_cannonball', franchise: FR, speed: 18, gravity: 16, radius: 0.35, life: 4, splash: 2.6, hit: { kind: 'explosion', damage: 1 }, trail: 'smoke', color: C.iron, buildMesh: (kit) => { const g = kit.group(ballC(kit, 0.35, C.iron)); const f = kit.cyl(0.05, 0.05, 0.15, C.brass, 6); f.position.y = 0.3; g.add(f); return g; } }),
  defineProjectile({ id: 'gulch_gold_pan', franchise: FR, speed: 15, gravity: 6, radius: 0.3, life: 2, spin: 16, hit: { kind: 'blunt', damage: 1 }, color: C.steel, buildMesh: (kit) => kit.group(kit.cyl(0.3, 0.22, 0.08, C.steel, 14)) }),
  defineProjectile({ id: 'gulch_lasso_loop', franchise: FR, speed: 17, radius: 0.35, life: 0.7, hit: { kind: 'blunt', damage: 1 }, color: 0xc9a26b,
    buildMesh: (kit) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 6, 16), kit.mat(0xc9a26b)); t.rotation.x = Math.PI / 2; return kit.group(t); },
    onImpact: (proj, info, ctx) => { const p = ctx.player, o = proj.owner; if (info?.entity === p && o?.pos && p?.launch) { const d = V(o.pos.x - p.pos.x, 0, o.pos.z - p.pos.z); const L = d.length() || 1; d.multiplyScalar(Math.min(12, L * 1.6) / L); d.y = 6; try { p.launch(d, { lockMs: 350 }); } catch (e) {} } } }),
  defineProjectile({ id: 'gulch_steam_ring', franchise: FR, speed: 9, radius: 0.5, life: 2.2, pierce: 9, hit: { kind: 'water', damage: 1, knock: 6 }, color: 0xffffff,
    buildMesh: (kit) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.16, 6, 18), kit.mat(0xffffff, { transparent: true, opacity: 0.75 })); t.rotation.x = Math.PI / 2; t.position.y = 0.3; return kit.group(t); } }),
];

// ------------------------------------------------------------------ weapon models (HELD: ranged barrels +Z, melee along +Y)
function revolver(kit) {
  const g = kit.group();
  g.add(at(kit.roundedBox(0.09, 0.2, 0.1, 0.03, C.woodDark), 0, -0.16, -0.04)); // grip
  g.add(at(kit.roundedBox(0.1, 0.1, 0.18, 0.02, C.steel), 0, 0, 0.02));
  const cyl = cylZ(kit, 0.075, 0.12, C.brass, 6); g.add(at(cyl, 0, 0.05, 0.06));
  g.add(at(cylZ(kit, 0.03, 0.3, C.iron, 8), 0, 0.07, 0.26));
  g.add(at(kit.box(0.02, 0.03, 0.02, C.brass), 0, 0.091, 0.39));
  const tg = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 4, 10, Math.PI), kit.mat(C.brass)); tg.rotation.y = Math.PI / 2; tg.position.set(0, -0.04, 0.02); g.add(tg);
  return g;
}
function rifle(kit) {
  const g = kit.group();
  g.add(at(kit.roundedBox(0.08, 0.14, 0.4, 0.03, C.wood), 0, -0.08, -0.28)); g.add(at(kit.roundedBox(0.09, 0.1, 0.2, 0.02, C.brass), 0, -0.03, 0.02));
  g.add(at(cylZ(kit, 0.025, 0.8, C.iron, 8), 0, 0.02, 0.5)); g.add(at(cylZ(kit, 0.035, 0.5, C.woodLight, 8), 0, -0.03, 0.35));
  const lever = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 10), kit.mat(C.brass)); lever.position.set(0, -0.1, 0.02); lever.rotation.y = Math.PI / 2; g.add(lever);
  g.add(at(cylZ(kit, 0.03, 0.18, C.brassDark, 8), 0, 0.09, 0.08));
  return g;
}
function scattergun(kit) {
  const g = kit.group(); g.add(at(kit.roundedBox(0.09, 0.15, 0.35, 0.04, C.woodDark), 0, -0.08, -0.2));
  for (const sx of [-1, 1]) g.add(at(cylZ(kit, 0.04, 0.6, C.steel, 10), sx * 0.04, 0.02, 0.32));
  g.add(at(cylZ(kit, 0.075, 0.08, C.brass, 12), 0, 0.02, 0.6)); g.add(at(kit.roundedBox(0.12, 0.08, 0.268, 0.02, C.rust), 0, -0.04, 0.076));
  return g;
}
function slingshot(kit) {
  const g = kit.group(); g.add(at(kit.cyl(0.03, 0.035, 0.2, C.woodDark, 6), 0, -0.2, 0));
  for (const sx of [-1, 1]) { const a = kit.cyl(0.025, 0.03, 0.18, C.woodDark, 6); a.rotation.z = -sx * 0.5; a.position.set(sx * 0.02, 0, 0); g.add(a); g.add(at(ballC(kit, 0.025, C.brass), sx * 0.09, 0.16, 0)); }
  for(const s of [-1,1])g.add(rodBetween(kit,[s*.096,.16,0],[s*.023,.16,-.1],.011,C.red)); g.add(at(kit.box(0.06, 0.04, 0.03, C.leather), 0, 0.14, -0.1));
  return g;
}
function lassoMesh(kit) { const g = kit.group(); const t = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 18), kit.mat(0xc9a26b)); t.castShadow = true; t.position.y = 0.18; g.add(t); const t2 = t.clone(); t2.scale.setScalar(0.8); t2.position.set(0.02, 0.15, 0.02); g.add(t2); g.add(at(kit.cyl(0.025, 0.025, 0.3, 0xc9a26b, 6), 0, -0.2)); return g; }
function pickaxe(kit) { const g = kit.group(); g.add(at(kit.cyl(0.035, 0.04, 0.85, C.wood, 8), 0, -0.15)); const h = kit.group(); h.position.y = 0.68; g.add(h); for (const sx of [-1, 1]) { const p = kit.cone(0.05, 0.32, C.steel, 6); p.rotation.z = sx * -Math.PI / 2 + sx * 0.25; p.position.x = sx * 0.02; h.add(p); } h.add(kit.roundedBox(0.14, 0.1, 0.1, 0.02, C.iron)); g.add(at(kit.box(0.09, 0.05, 0.09, C.brass), 0, 0.6)); return g; }
function gauntlet(kit) { const g = kit.group(); g.add(at(kit.roundedBox(0.2, 0.22, 0.3, 0.06, C.brass), 0, -0.05, 0.05)); for (let i = 0; i < 4; i++) g.add(at(kit.roundedBox(0.04, 0.06, 0.12, 0.015, C.steel), -0.075 + i * 0.05, 0.08, 0.16)); g.add(at(cylZ(kit, 0.04, 0.2, C.iron, 8), 0.1, 0.05, -0.12)); g.add(at(kit.cyl(0.03, 0.03, 0.14, C.rust, 6), -0.08, 0.15, -0.05)); g.add(at(cog(kit, 0.07, 0.03), 0.105, -0.02, 0.05)); g.children[g.children.length - 1].rotation.y = Math.PI / 2; return g; }
function panMesh(kit) { const g = kit.group(); g.add(at(kit.cyl(0.03, 0.03, 0.3, C.woodDark, 6), 0, -0.25)); const pan = kit.cyl(0.32, 0.24, 0.07, C.steel, 18); pan.rotation.x = Math.PI / 2; pan.position.set(0, 0.25, 0); g.add(pan); g.add(at(ballC(kit, 0.05, C.brass), 0.08, 0.26, 0.05)); return g; }
function poker(kit) { const g = kit.group(); g.add(at(kit.cyl(0.025, 0.025, 0.9, C.iron, 6), 0, -0.2)); g.add(at(kit.box(0.14, 0.06, 0.04, C.leather), 0, -0.2)); const tip = kit.cone(0.05, 0.22, 0xff6a1f, 6, { emissive: 0xff4a10, emissiveIntensity: 1 }); tip.position.y = 0.68; g.add(tip); return g; }
function satchel(kit) { const g = kit.group(); g.add(at(kit.roundedBox(0.26, 0.22, 0.14, 0.05, C.leather), 0, -0.1)); for (let i = 0; i < 3; i++) { const s = kit.cyl(0.035, 0.035, 0.26, C.red, 8); s.position.set(-0.07 + i * 0.07, 0.02, 0.02); g.add(s); } g.add(at(kit.box(0.27, 0.04, 0.15, C.brass), 0, 0.05)); return g; }
function gatling(kit) { const g = kit.group(); g.add(at(kit.roundedBox(0.2, 0.2, 0.3, 0.05, C.brass), 0, -0.08, -0.05)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(at(cylZ(kit, 0.025, 0.6, C.iron, 6), Math.sin(a) * 0.07, 0.02 + Math.cos(a) * 0.07, 0.35)); } g.add(at(cylZ(kit, 0.1, 0.05, C.brassDark, 12), 0, 0.02, 0.6)); const crank = kit.box(0.02, 0.14, 0.02, C.steel); crank.position.set(0.13, 0, -0.1);
    g.add(crank,rodBetween(kit,[.062,.012,-.1],[.154,.012,-.1],.019,C.brass,8),
      rodBetween(kit,[.125,.128,-.1],[.214,.128,-.1],.024,C.woodDark)); return g; }
function rivetGun(kit) { const g = kit.group(); g.add(at(kit.roundedBox(0.1, 0.18, 0.12, 0.03, C.woodDark), 0, -0.16, -0.03)); g.add(at(kit.roundedBox(0.14, 0.14, 0.3, 0.05, C.rust), 0, -0.02, 0.06)); g.add(at(cylZ(kit, 0.04, 0.18, C.brass, 10), 0, 0.02, 0.28)); g.add(at(kit.cyl(0.05, 0.05, 0.14, C.steel, 8), 0, 0.06, -0.04)); g.add(at(bulb(kit, 0.025, 0xffb020), 0.06, 0.05, 0.1)); return g; }
function bolaMesh(kit) { const g = kit.group(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; const b = ballC(kit, 0.07, C.iron); b.position.set(Math.sin(a) * 0.12, -0.15 + Math.cos(a) * 0.06, Math.cos(a) * 0.12); g.add(b,rodBetween(kit,[0,.03,0],b.position.toArray(),.012,C.leather,5)); } g.add(at(kit.cyl(.019,.014,.164,C.leather,6),0,.012)); return g; }

// ------------------------------------------------------------------ weapons
// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
const WDECL = {
  gulch_bola: 'bola:burrowing', gulch_dynamite_satchel: 'keg:chain', gulch_gatling_crank: 'repeater:giantkiller', gulch_hot_poker: 'pike:kindling,reach',
  gulch_lasso: 'lash:springheel', gulch_lever_rifle: 'coilgun:burrowing', gulch_pickaxe: 'maul:miner', gulch_prospector_pan: 'racket:gilded',
  gulch_rivet_gun: 'repeater:gilded', gulch_scattergun: 'scatter:chain', gulch_six_popper: 'popper:key', gulch_slingshot: 'popper:kindling', gulch_steam_gauntlet: 'pistons:conductor',
};
function wDeclared(id) { const row = WDECL[id]; if (!row) return {}; const [a, t] = row.split(':'); return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] }; }
const W = (o) => defineWeapon({ franchise: FR, ...wDeclared(o.id), ...o, tags: ['western', ...(o.tags || [])] });
export const weapons = [
  W({ id: 'gulch_six_popper', label: 'Six-Popper', description: 'Trusty revolver: six quick shots, then a spin-reload', kind: 'ranged', projectile: 'gulch_bullet', fireRate: 6, clip: 6, reload: 1.1, ammo: 72, spread: 2, recoil: 0.4, color: 0xffd36a, sfx: { fire: 'shoot', reload: 'reload' }, tier: 0, tags: ['gun', 'pistol'], buildMesh: revolver }),
  W({ id: 'gulch_lever_rifle', label: 'Lever Rifle', description: 'Long rifle: hard-hitting rounds pierce up to 3 outlaws. Hold aim for a steady shot', kind: 'ranged', projectile: 'gulch_rifle_round', fireRate: 1.6, clip: 8, reload: 1.6, ammo: 40, recoil: 2, aimAssist: 25, color: 0xffb347, tier: 1, tags: ['gun', 'rifle'], buildMesh: rifle }),
  W({ id: 'gulch_scattergun', label: 'Scattergun', description: 'Double-barrel spread of buckshot; the kick hops you backwards', kind: 'ranged', projectile: 'gulch_buckshot', fireRate: 1.4, pellets: 7, spread: 26, clip: 2, reload: 1.3, ammo: 30, recoil: 5, color: 0xffe9a0, sfx: { fire: 'blast' }, tier: 1, tags: ['gun', 'shotgun'], buildMesh: scattergun }),
  W({ id: 'gulch_slingshot', label: 'Brass Slingshot', description: 'Hold to stretch, release to fling a bouncing pebble. Never runs out', kind: 'ranged', projectile: 'gulch_pebble', fireRate: 3, charge: 0.6, color: C.sandDark, sfx: { fire: 'bow' }, tier: 0, tags: ['sling', 'kid'], buildMesh: slingshot }),
  W({ id: 'gulch_rivet_gun', label: 'Rivet Gun', description: 'Rapid rivets that stick in walls and pin outlaws in place for a moment', kind: 'ranged', projectile: 'gulch_rivet', fireRate: 7, auto: true, ammo: 90, spread: 4, color: C.brass, tier: 2, tags: ['gun', 'steampunk', 'pin'], buildMesh: rivetGun }),
  W({ id: 'gulch_gatling_crank', label: 'Gatling Crank', description: 'Hand-cranked six-barrel: a brass blizzard (hold attack)', kind: 'ranged', projectile: 'gulch_bullet', fireRate: 12, auto: true, spread: 9, ammo: 150, recoil: 0.3, color: 0xffd36a, tier: 3, tags: ['gun', 'heavy'], buildMesh: gatling }),
  W({ id: 'gulch_bola', label: 'Bola', description: 'Whirl and throw: tangles an outlaw up for a few seconds', kind: 'ranged', projectile: 'gulch_bola_shot', fireRate: 1.3, ammo: 15, color: C.leather, sfx: { fire: 'whoosh' }, tier: 1, tags: ['throw', 'snare'], buildMesh: bolaMesh }),
  W({ id: 'gulch_lasso', label: 'Lasso', description: 'Reel in and stun small enemies or fetch light carryable props up to 18 m away. Hook a brass hitching rail to pull yourself across.', kind: 'tool', tool: 'lasso', range: 18, color: 0xc9a26b, sfx: { fire: 'whoosh' }, tier: 0, tags: ['rope', 'snare', 'retrieve'], buildMesh: lassoMesh }),
  W({ id: 'gulch_pickaxe', label: "Miner's Pickaxe", description: 'Miner\'s pick: crushes Crumble Rock, chips Ore Rocks into nuggets, bonks outlaws', tool: 'pickaxe', color: C.steel, tier: 0, tags: ['tool', 'mining', 'melee'], buildMesh: pickaxe,
    combo: [{ time: 0.42, active: [0.14, 0.26], range: 1.9, arcDeg: 90, damage: 2, hit: 'blunt', anim: 'chop', knock: 6 }, { time: 0.5, active: [0.16, 0.3], range: 2.0, arcDeg: 90, damage: 2, hit: 'blunt', anim: 'chop', knock: 9 }] }),
  W({ id: 'gulch_steam_gauntlet', label: 'Steam Gauntlet', description: 'Piston punch with a burst of steam. Punch mid-air to rocket forward', kind: 'melee', fireRate: 2.2, color: 0xffffff, tier: 2, tags: ['melee', 'steampunk', 'mobility'], buildMesh: gauntlet,
    onUse(p, ctx, aim) {
      const yaw = p.yaw; const f = V(Math.sin(yaw), 0, Math.cos(yaw)); const c = chest(p);
      ctx.combat?.meleeArc?.(V(p.pos.x, p.pos.y, p.pos.z), yaw, { range: 2.3, arcDeg: 80, owner: p, hit: { kind: 'blunt', damage: 2, knock: 12 }, statics: true, staticKind: 'blunt' });
      fx(ctx, 'smoke', c.clone().addScaledVector(f, 0.8), { count: 6, size: 1, speed: 5, color: 0xffffff }); fx(ctx, 'ring', c.clone().addScaledVector(f, 1.2), { size: 1, color: 0xffffff });
      sfx(ctx, 'blast', c, { pitch: 1.4, volume: 0.6 }); try { ctx.camera?.shake?.(0.15, 120); } catch (e) {}
      if (!p.grounded && p.launch) { const v = f.clone().multiplyScalar(16); v.y = 6; try { p.launch(v, { lockMs: 220 }); } catch (e) {} fx(ctx, 'smoke', p.pos.clone(), { count: 10, size: 1.2, color: 0xffffff }); }
    } }),
  W({ id: 'gulch_prospector_pan', label: "Prospector's Pan", description: 'Bonk with a ringing clang; swing it into bullets to bat them back', kind: 'melee', reflect: true, color: C.steel, sfx: { swing: 'swing', hit: 'clang' }, tier: 1, tags: ['melee', 'reflect'], buildMesh: panMesh,
    combo: [{ time: 0.34, damage: 1, hit: 'blunt', anim: 'slashR' }, { time: 0.34, damage: 1, hit: 'blunt', anim: 'slashL' }, { time: 0.5, damage: 2, hit: 'blunt', anim: 'chop', knock: 10 }] }),
  W({ id: 'gulch_hot_poker', label: 'Hot Poker', description: 'Glowing forge poker: fire damage, lights fuses and rope bridges', kind: 'melee', element: 'fire', color: 0xff6a1f, tier: 2, tags: ['melee', 'fire'], buildMesh: poker,
    combo: [{ time: 0.3, damage: 1, hit: 'fire', anim: 'thrust', range: 2.0, arcDeg: 60 }, { time: 0.3, damage: 1, hit: 'fire', anim: 'slashR' }, { time: 0.45, damage: 2, hit: 'fire', anim: 'thrust', range: 2.3, arcDeg: 50, lunge: 4 }] }),
  W({ id: 'gulch_dynamite_satchel', label: 'Dynamite Satchel', description: 'Lights and lobs a stick of dynamite (3 s fuse). Pick sticks back up to re-throw!', kind: 'ranged', fireRate: 1.1, ammo: 8, color: C.red, tier: 2, tags: ['explosive', 'throw'], buildMesh: satchel,
    onUse(p, ctx, aim) {
      if ((ctx.equipment?.ammo?.('gulch_dynamite_satchel') ?? 1) <= 0) { sfx(ctx, 'empty', p.pos); return; }
      try { if (ctx.equipment?.useAmmo) ctx.equipment.useAmmo('gulch_dynamite_satchel'); else ctx.equipment?.addAmmo?.('gulch_dynamite_satchel', -1); } catch (e) {}
      const shot=ctx.firstPerson?.shot?.(p);
      const d=shot?.dir??aimDir(p,aim),from=shot?.from??chest(p);
      from.y+=shot?-.25:.3;
      const e = spawn(ctx, 'gulch_dynamite', from, { yawRad: p.yaw, props: { lit:true,fuse:2.6,localGravity:!!p.gravityFrame||!!shot } });
      if (e?.body) {
        // Aim directly and let gravity bend the arc. A fixed upward boost
        // made it impossible to lob a stick down through a hatch.
        if(shot)e.body.vel.copy(d).multiplyScalar(14);
        else e.body.vel.set(d.x*12,7+d.y*6,d.z*12);
        e.body.vel.x+=(p.vel?.x??0)*.4;e.body.vel.z+=(p.vel?.z??0)*.4;
        e.lastTouch = 'player';
        e.shotScale=ctx.equipment?.activeRec?.shotScale??1;
      }
      sfx(ctx, 'whoosh', from); sfx(ctx, 'fire', from, { volume: 0.4, pitch: 1.6 });
    } }),
];

// ------------------------------------------------------------------ props (dynamite, TNT keg, tonic, tumbleweed, barrel)
// wraps a defineProp def so its entity runs `fn(e, dt, ctx)` every update (even while carried) and can react to hits
function extend(def, fn, onHit) {
  if (!def) return def; const base = def.create;
  def.create = (part, ctx) => {
    const e = base(part, ctx); const up = e.update.bind(e); const hit = e.onHit?.bind(e);
    e.update = (dt, c = ctx) => { try { fn(e, dt, c); } catch (err) { if (!e._gerr) { e._gerr = 1; console.error(err); } } if (e.alive !== false) up(dt, c); };
    if (onHit) e.onHit = (h, c = ctx) => { try { onHit(e, h, c); } catch (err) {} return hit ? hit(h, c) : true; };
    return e;
  };
  return def;
}
function boom(e, ctx, r, dmg) {
  if (e._boomed) return; e._boomed = true;
  const pos = V(e.pos.x, e.pos.y + 0.3, e.pos.z);
  try { if (e.carriedBy) ctx.player?.loadout?.carry?.drop?.(); } catch (err) {}
  try { ctx.despawn?.(e); } catch (err) {}
  const byPlayer = e.lastTouch === 'player' || e.lastTouch === ctx.player;
  ctx.combat?.explode?.(pos, r, { kind: 'explosion', damage: dmg*(e.shotScale??1), owner: byPlayer ? ctx.player : null, from: byPlayer ? ctx.player : e });
  fx(ctx, 'debris', pos, { count: 10, color: C.red }); fx(ctx, 'smoke', pos, { count: 10, size: 1.6 });
}
function fuseStep(e, dt, ctx) {
  if (e._boomed) return;
  if (e.lit === undefined) { e.lit = !!e.part?.props?.lit; e.fuseT = +e.part?.props?.fuse || e.rec.gulchFuse || 3; }
  if (!e.lit && e.carriedBy) { e.lit = true; e.fuseT = Math.max(e.fuseT, 2.5); sfx(ctx, 'fire', e.pos, { pitch: 1.8, volume: 0.5 }); }
  if (!e.lit) return;
  e.fuseT -= dt; e._spk = (e._spk || 0) - dt;
  if (e._spk <= 0) { e._spk = e.fuseT < 1 ? 0.04 : 0.09; const tip = e.object3D.getObjectByName('fuse'); const p = tip ? tip.getWorldPosition(_v) : _v.set(e.pos.x, e.pos.y + 0.6, e.pos.z); fx(ctx, 'sparkle', p.clone(), { count: 1, color: rand() < 0.5 ? 0xffd23f : 0xff6a1f, speed: 2 }); }
  if (e.fuseT < 1 && e.object3D) { const s = 1 + Math.abs(Math.sin(e.fuseT * 30)) * 0.12; e.object3D.scale.set(s, s, s); }
  if (e.fuseT <= 0) boom(e, ctx, e.rec.gulchBlast || 3, e.rec.gulchDamage || 3);
}
const lightOnFire = (e, h) => { if (h && ['fire', 'explosion'].includes(h.kind) || h?.element === 'fire') { if (!e.lit) { e.lit = true; e.fuseT = 1.2; } } };
function dynamiteMesh(kit) {
  const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.18; g.add(s);
  for (let i = 0; i < 3; i++) { const st = kit.cyl(0.07, 0.07, 0.5, C.red, 10); st.geometry.translate(0, -0.25, 0); st.rotation.x = Math.PI / 2; st.position.set(-0.075 + i * 0.075, i === 1 ? 0.06 : 0, 0); s.add(st); }
  s.add(at(kit.box(0.26, 0.17, 0.08, C.cream), 0, -0.06, 0)); const f = kit.cyl(0.015, 0.015, 0.25, C.black, 4); f.position.set(0, 0.12, 0.2); f.rotation.x = 0.6; s.add(f);
  const tip = kit.group(); tip.name = 'fuse'; tip.position.set(0, 0.32, 0.33); s.add(tip);
  return g;
}
export const dynamite = extend(defineProp({ id: 'gulch_dynamite', franchise: FR, label: 'Dynamite', description: 'Bundle of dynamite: picking it up lights the fuse, so throw it fast! (fire lights it too)', radius: 0.25, mass: 0.6, bounce: 0.3, shape: 'box', carry: 'hand', kickable: true, throwSpeed: 16, hit: { kind: 'blunt', damage: 1 }, category: 'items', gulchFuse: 3, gulchBlast: 3.2, gulchDamage: 3, tier: 0, tags: ['explosive', 'throw', 'western'], buildMesh: dynamiteMesh }), fuseStep, lightOnFire);
export const tntKeg = extend(defineProp({ id: 'gulch_tnt_keg', franchise: FR, label: 'Mining Powder Keg', description: 'Heavy keg of blasting powder: hoist it, lob it, it goes off on a hard landing (or 5 s after lighting)', radius: 0.45, mass: 2.5, bounce: 0.1, shape: 'box', carry: 'overhead', kickable: false, throwSpeed: 12, category: 'items', gulchFuse: 5, gulchBlast: 4.5, gulchDamage: 4,
  onImpact: (prop, info, ctx) => { if ((prop.lastTouch === 'player' && prop.lit && info.speed > 6) || info.speed > 18) boom(prop, ctx, 4.5, 4); },
  tier: 1, tags: ['explosive', 'throw', 'western'],
  buildMesh: (kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; g.add(s); s.add(barrel(kit, 0.42, 0.9, C.woodDark, C.iron)); s.add(at(kit.box(0.5, 0.3, 0.02, C.cream), 0, 0.3, 0.42)); s.add(at(kit.box(0.2, 0.12, 0.03, C.red), 0, 0.36, 0.43)); const f = kit.cyl(0.02, 0.02, 0.3, C.black, 4); f.position.set(0.1, 0.9, 0); s.add(f); const tip = kit.group(); tip.name = 'fuse'; tip.position.set(0.1, 1.2, 0); s.add(tip); return g; } }), fuseStep, lightOnFire);

function tonicStep(e, dt, ctx) { if (e._thrown === undefined) e._thrown = false; if (e.carriedBy) e._thrown = true; }
function shatter(e, ctx) {
  if (e._boomed) return; e._boomed = true; const pos = V(e.pos.x, e.pos.y + 0.2, e.pos.z);
  try { ctx.despawn?.(e); } catch (err) {}
  fx(ctx, 'splash', pos, { count: 14, color: 0x8cff6a }); fx(ctx, 'magic', pos, { count: 10, color: 0x8cff6a }); sfx(ctx, 'break', pos, { pitch: 1.6 });
  const byPlayer = e.lastTouch === 'player' || e.lastTouch === ctx.player;
  for (const a of ctx.world?.entitiesInRadius?.(pos, 2, (x) => x.isActor && !x.isProp && !x.isProjectile && !x.dead && !x.dying) || []) { if (!byPlayer && a.isEnemy) { a.tonicT = 8; continue; } try { a.onHit?.({ kind: 'magic', damage: 1, from: byPlayer ? ctx.player : e, dir: V(a.pos.x - pos.x, 0, a.pos.z - pos.z).normalize(), pos }, ctx); } catch (err) {} }
  const p = ctx.player; if (!byPlayer && p && !p.dead && p.pos.distanceTo(pos) < 1.7 && !p.invincible) try { p.hurt?.(1, { from: pos, knockback: true, reason: 'tonic' }); } catch (err) {}
}
export const tonic = extend(defineProp({ id: 'gulch_tonic', franchise: FR, label: 'Snake-Oil Tonic', description: 'Fizzing green bottle: shatters on impact. Outlaws get pepped up, so throw it AT them', radius: 0.2, mass: 0.4, bounce: 0.2, shape: 'oval', carry: 'hand', throwSpeed: 16, category: 'items',
  onImpact: (prop, info, ctx) => { if (info.speed > 5) shatter(prop, ctx); }, tier: 1, tags: ['throw', 'potion'],
  buildMesh: (kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.2; g.add(s); const b = kit.sphere(0.17, 0x6fdc5a, { transparent: true, opacity: 0.85, emissive: 0x3fa02a, emissiveIntensity: 0.4 }); b.position.y = -0.2; s.add(b); s.add(at(kit.cyl(0.05, 0.06, 0.18, 0x6fdc5a, 8), 0, 0.08)); s.add(at(kit.cyl(0.06, 0.06, 0.06, C.woodDark, 8), 0, 0.24)); s.add(at(kit.box(0.2, 0.12, 0.02, C.cream), 0, -0.08, 0.15)); return g; } }), tonicStep, (e, h, ctx) => { if (h && ['shot', 'pierce', 'slash', 'blunt', 'explosion'].includes(h.kind)) { e.lastTouch = 'player'; shatter(e, ctx); } });

export const tumbleweed = defineProp({ id: 'gulch_tumbleweed', franchise: FR, label: 'Tumbleweed', description: 'Light, bouncy, rolls for ages. Kick it around the prairie', radius: 0.5, mass: 0.3, bounce: 0.75, shape: 'ball', carry: 'overhead', kickable: true, category: 'items', tier: 0, tags: ['ball', 'western', 'kick'],
  buildMesh: (kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.5; g.add(s); for (let i = 0; i < 7; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 4, 12), kit.mat(i % 2 ? 0xb08a50 : 0x9a7440)); t.rotation.set(i * 0.9, i * 1.7, i * 0.4); t.castShadow = true; s.add(t); } s.add(ballC(kit, 0.25, 0x8a6a3a)); return g; } });
export const barrelProp = defineProp({ id: 'gulch_barrel', franchise: FR, label: 'Rolling Barrel', description: 'Iron-banded barrel: carry it, roll it, stack it', radius: 0.42, height: 1.0, mass: 1.6, bounce: 0.25, shape: 'box', carry: 'overhead', kickable: true, category: 'items', tier: 0, tags: ['western', 'throw'],
  buildMesh: (kit) => { const g = kit.group(); const s = kit.group(); s.name = 'spin'; g.add(s); s.add(barrel(kit, 0.42, 0.95)); return g; } });
export const props = [dynamite, tntKeg, tonic, tumbleweed, barrelProp];

// ------------------------------------------------------------------ spell helper entity (hidden): timed effects
class SpellFx extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const pr = part.props || {}; this.kind = pr.kind || 'timeslow'; this.dur = +pr.dur || 4; this.T = 0; this.level = +pr.level || 1; this.tick = 0; this.hits = new Map();
    this.dir = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (this.kind === 'goldrush') this.off = ctx.events?.on?.('enemyDied', (ev) => { const p = ev?.pos; if (!p) return; for (let i = 0; i < 2; i++) try { ctx.spawn?.('gulch_nugget', { pos: [p.x, p.y + 1, p.z], vel: [(rand() - 0.5) * 6, 8, (rand() - 0.5) * 6] }); } catch (e) {} fx(ctx, 'sparkle', V(p.x, p.y + 1, p.z), { count: 12, color: C.gold }); });
  }
  update(dt, ctx) {
    const W = ctx.worldRef; const ts = this.kind === 'timeslow' ? 1 : (Number.isFinite(W?.timeScale) && W.timeScale > 0 ? W.timeScale : 1);
    const rdt = this.kind === 'timeslow' ? dt / Math.max(0.05, W?.timeScale || 1) : dt / ts; // real seconds
    this.T += rdt;
    if (this.kind === 'timeslow') {
      if (W) W.timeScale = this.T < this.dur - 0.4 ? 0.3 : 0.3 + 0.7 * Math.min(1, (this.T - (this.dur - 0.4)) / 0.4);
      const p = ctx.player; if (p && rand() < rdt * 10) fx(ctx, 'sparkle', V(p.pos.x, p.pos.y + 1, p.pos.z), { count: 1, color: 0xffd36a });
    } else if (this.kind === 'dustdevil') {
      this.pos.addScaledVector(this.dir, rdt * 5); const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 2, 4); if (g) this.pos.y += (g.y - this.pos.y) * Math.min(1, rdt * 8);
      this.setPose(this.pos, this.yaw + rdt * 12);
      if (rand() < rdt * 25) fx(ctx, 'dust', V(this.pos.x + (rand() - 0.5), this.pos.y + rand() * 3, this.pos.z + (rand() - 0.5)), { count: 1, size: 0.8, speed: 3 });
      for (const a of ctx.world?.entitiesInRadius?.(this.pos, 2.6, (x) => x.isActor && x.body && !x.dead && !x.dying && !x.isProjectile) || []) {
        const dx = this.pos.x - a.pos.x, dz = this.pos.z - a.pos.z; const d = Math.hypot(dx, dz) || 1;
        a.body.vel.x = (dx / d) * 3 + (-dz / d) * 6; a.body.vel.z = (dz / d) * 3 + (dx / d) * 6; a.body.vel.y = Math.max(a.body.vel.y, 7); a.body.grounded = false;
        const last = this.hits.get(a) ?? -9; if (this.T - last > 0.7 && !a.isProp) { this.hits.set(a, this.T); try { a.onHit?.({ kind: 'magic', damage: this.level, from: ctx.player, dir: this.dir.clone(), pos: a.pos.clone() }, ctx); } catch (e) {} }
      }
    } else if (this.kind === 'goldrush') { const p = ctx.player; if (p && rand() < rdt * 6) fx(ctx, 'sparkle', V(p.pos.x, p.pos.y + 1.5, p.pos.z), { count: 1, color: C.gold }); }
    if (this.T >= this.dur) { this.finish(); }
  }
  finish() { if (this._fin) return; this._fin = true; if (this.kind === 'timeslow' && this.ctx.worldRef) this.ctx.worldRef.timeScale = 1; try { this.off?.(); } catch (e) {} if (this.kind === 'goldrush') try { this.ctx.game?.toast?.('Gold Rush over'); } catch (e) {} this.destroy(); }
  dispose() { if (this.kind === 'timeslow' && this.ctx.worldRef && !this._fin) this.ctx.worldRef.timeScale = 1; try { this.off?.(); } catch (e) {} }
}
export const spellFx = {
  id: 'gulch_spell_fx', category: 'spells', label: 'Gulch Spell Effect', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {},
  buildMesh(part, kit) {
    const g = kit.group(); if (part?.props?.kind !== 'dustdevil') return g;
    const m = kit.mat(0xe2b27a, { transparent: true, opacity: 0.55 });
    for (let i = 0; i < 6; i++) { const r = 0.3 + i * 0.28; const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09 + i * 0.02, 5, 14), m); t.rotation.x = Math.PI / 2; t.position.set(Math.sin(i) * 0.2, 0.2 + i * 0.55, Math.cos(i) * 0.2); t.castShadow = false; g.add(t); }
    return g;
  },
  create: (part, ctx) => new SpellFx(part, ctx),
};

// ------------------------------------------------------------------ spells
// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const SDECL = { gulch_quick_draw: 'clockwork|charm|time|reload', gulch_dust_devil: 'tempest|summon|wind,earth', gulch_ricochet: 'clockwork|bolt|treasure',
  gulch_tumbleweed_stampede: 'grove|summon|nature,wind', gulch_steam_burst: 'tide|move|water,fire', gulch_gold_rush: 'clockwork|trick|treasure' };
const sDeclared = (id) => { const r = SDECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const S = (o) => defineSpell({ franchise: FR, ...sDeclared(o.id), ...o, tags: ['western', ...(o.tags || [])] });
const fxSpawn = (ctx, p, kind, dur, level, yaw) => spawn(ctx, 'gulch_spell_fx', V(p.pos.x, p.pos.y, p.pos.z), { yawRad: yaw ?? p.yaw, props: { kind, dur, level } });
export const spells = [
  S({ id: 'gulch_quick_draw', label: 'Quick Draw', description: 'Time crawls for everyone but you (4 s, longer per level)', color: 0xffd36a, glyph: 'Q', mana: 40, cooldown: 10, tier: 0, tags: ['time', 'slow'],
    cast: (p, ctx, aim, lvl = 1) => { if ((ctx.worldRef?.timeScale ?? 1) < 0.99) return false; const e = fxSpawn(ctx, p, 'timeslow', 3 + lvl, lvl); sfx(ctx, 'whistle', p.pos, { pitch: 0.6 }); fx(ctx, 'ring', V(p.pos.x, p.pos.y + 1, p.pos.z), { size: 3, color: 0xffd36a }); try { ctx.game?.toast?.('Quick Draw!'); } catch (e) {} return !!e; } }),
  S({ id: 'gulch_dust_devil', label: 'Dust Devil', description: 'Unleash a whirling twister that hoovers up and pummels outlaws', color: 0xe2b27a, glyph: 'D', mana: 35, cooldown: 4, tier: 0, tags: ['wind', 'attack'],
    cast: (p, ctx, aim, lvl = 1) => { const d = aimDir(p, aim); const e = fxSpawn(ctx, p, 'dustdevil', 4 + lvl, lvl, Math.atan2(d.x, d.z)); sfx(ctx, 'whoosh', p.pos, { pitch: 0.6 }); return !!e; } }),
  S({ id: 'gulch_ricochet', label: 'Ricochet', description: 'A lucky brass bullet that bounces 5 times and seeks outlaws', color: 0xffe066, glyph: 'R', mana: 20, cooldown: 0.8, tier: 1, tags: ['shot'],
    cast: (p, ctx, aim, lvl = 1) => { const d = aimDir(p, aim); let ok = false; for (let i = 0; i < lvl; i++) { const a = Math.atan2(d.x, d.z) + (i - (lvl - 1) / 2) * 0.25; ok = !!ctx.combat?.fire?.('gulch_ricochet_shot', { from: chest(p), dir: V(Math.sin(a), d.y, Math.cos(a)), owner: p }) || ok; } if (ok) sfx(ctx, 'shoot', p.pos, { pitch: 1.5 }); return ok; } }),
  S({ id: 'gulch_tumbleweed_stampede', label: 'Tumbleweed Stampede', description: 'A herd of bouncing tumbleweeds rolls out ahead of you', color: 0xb08a50, glyph: 'T', mana: 30, cooldown: 3, tier: 1, tags: ['summon', 'props'],
    cast: (p, ctx, aim, lvl = 1) => { const d = aimDir(p, aim); const side = V(d.z, 0, -d.x); let n = 0; for (let i = 0; i < 2 + lvl; i++) { const o = (i - (1 + lvl) / 2) * 1.1; const pos = V(p.pos.x + d.x * 1.5 + side.x * o, p.pos.y + 0.6, p.pos.z + d.z * 1.5 + side.z * o); const e = spawn(ctx, 'gulch_tumbleweed', pos); if (e?.body) { e.body.vel.set(d.x * 13, 4 + rand() * 3, d.z * 13); e.lastTouch = 'player'; n++; } } sfx(ctx, 'whoosh', p.pos); return n > 0; } }),
  S({ id: 'gulch_steam_burst', label: 'Steam Burst', description: 'Vent a scalding ring of steam around you and pop upward', color: 0xffffff, glyph: 'S', mana: 30, cooldown: 2.5, tier: 1, tags: ['area', 'mobility'],
    cast: (p, ctx, aim, lvl = 1) => { const c = V(p.pos.x, p.pos.y + 0.5, p.pos.z); ctx.combat?.explode?.(c, 3 + lvl * 0.6, { kind: 'water', damage: lvl, owner: p, from: p, knock: 8 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.combat?.fire?.('gulch_steam_ring', { from: c, dir: V(Math.sin(a), 0, Math.cos(a)), owner: p, speedMul: 0.8 }); } fx(ctx, 'smoke', c, { count: 18, size: 1.6, speed: 6, color: 0xffffff }); sfx(ctx, 'blast', c, { pitch: 1.3 }); try { p.launch?.(V(p.vel?.x ?? 0, 12, p.vel?.z ?? 0), { lockMs: 120 }); } catch (e) {} return true; } }),
  S({ id: 'gulch_gold_rush', label: 'Gold Rush', description: 'For 12 s every outlaw you drop coughs up brass nuggets', color: C.gold, glyph: 'G', mana: 50, cooldown: 15, tier: 2, tags: ['coins', 'buff'],
    cast: (p, ctx, aim, lvl = 1) => { const e = fxSpawn(ctx, p, 'goldrush', 8 + lvl * 4, lvl); sfx(ctx, 'coin', p.pos, { pitch: 0.7 }); fx(ctx, 'sparkle', V(p.pos.x, p.pos.y + 1, p.pos.z), { count: 30, color: C.gold }); try { ctx.game?.toast?.('Gold Rush!'); } catch (e) {} return !!e; } }),
];

export const gearDefs = [...projectiles, ...weapons, ...props, spellFx, ...spells];
