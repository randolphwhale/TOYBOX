// frost gear: projectiles (defineProjectile) + weapons/tools (defineWeapon). Ice Pick pair (climb ice walls), Snow Shovel,
// Hot Cocoa Flask, Icicle Javelins, Sled Shield, Snowball Sling, Ski Poles, Alphorn, Ember Lantern, Curling Broom,
// Racing Skis (back), Snowshoes (back), Avalanche Mortar.
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { ARCHETYPES } from '../../systems/weapons.js';
import { T, C, ball, glowM, iceM, cocoaMug, sledMesh, skis, lanternBall } from './models.js';
import { warm } from './foe.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
const facing = (p, out = new THREE.Vector3()) => out.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
function aimDir(p, aim, out = new THREE.Vector3()) {
  if (aim?.dir && aim.dir.lengthSq?.() > 1e-4) return out.copy(aim.dir).normalize();
  if (aim?.entity?.pos) { out.set(aim.entity.pos.x - p.pos.x, aim.entity.pos.y + 0.5 - (p.pos.y + 1), aim.entity.pos.z - p.pos.z); if (out.lengthSq() > 1e-4) return out.normalize(); }
  return facing(p, out);
}
const foes = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
const mk = (fn) => (kit) => fn(kit, T(kit));

// ============================================================ projectiles
const snowballMesh = (r) => mk((kit) => { const s = ball(kit, r, C.snow); s.position.y = r; return kit.group(s); });
export const snowballE = defineProjectile({ id: 'frost_snowball_e', franchise: 'frost', speed: 14, gravity: 16, radius: 0.24, life: 3, hit: { kind: 'blunt', damage: 1, knock: 3 }, trail: 'ice', color: C.snow, buildMesh: snowballMesh(0.24),
  onImpact: (proj, info, ctx) => { fx(ctx, 'ice', info.point, { count: 6, color: C.snow }); if (info?.entity === ctx.player) { const w = ctx.weather; if (w?.cold) w.warmth = Math.max(0, w.warmth - 0.08); } } });
export const snowballBig = defineProjectile({ id: 'frost_snowball_big', franchise: 'frost', speed: 12, gravity: 18, radius: 0.5, life: 3, splash: 1.8, hit: { kind: 'blunt', damage: 1, knock: 6 }, trail: 'ice', color: C.snow, buildMesh: snowballMesh(0.5) });
export const snowballP = defineProjectile({ id: 'frost_snowball_p', franchise: 'frost', speed: 22, gravity: 12, radius: 0.22, life: 2.5, hit: { kind: 'ice', damage: 1, knock: 3, element: 'ice' }, trail: 'ice', color: C.snow, buildMesh: snowballMesh(0.22),
  onImpact: (proj, info, ctx) => fx(ctx, 'ice', info.point, { count: 6, color: C.snow }) });
export const icicleE = defineProjectile({ id: 'frost_icicle_e', franchise: 'frost', speed: 20, gravity: 4, radius: 0.14, life: 2, hit: { kind: 'pierce', damage: 1 }, color: C.ice,
  buildMesh: mk((kit) => { const c = kit.cone(0.09, 0.55, iceM(kit), 6); c.rotation.x = Math.PI / 2; c.position.set(0, 0.14, -0.25); return kit.group(c); }) });
export const icicleFall = defineProjectile({ id: 'frost_icicle_fall', franchise: 'frost', speed: 2, gravity: 30, radius: 0.25, life: 3, hit: { kind: 'pierce', damage: 1 }, color: C.ice, pitch: false,
  onImpact: (proj, info, ctx) => { fx(ctx, 'ice', info.point, { count: 10 }); sfx(ctx, 'break', info.point, { pitch: 1.6, volume: 0.6 }); },
  buildMesh: mk((kit) => { const c = kit.cone(0.2, 1.1, iceM(kit), 7); c.rotation.x = Math.PI; c.position.y = 1.1; return kit.group(c); }) });
export const javelin = defineProjectile({ id: 'frost_icicle_javelin', franchise: 'frost', speed: 30, gravity: 6, radius: 0.16, life: 1.6, pierce: 2, stick: 3, hit: { kind: 'pierce', damage: 2, element: 'ice', knock: 2 }, trail: 'ice', color: C.ice,
  buildMesh: mk((kit) => { const g = kit.group(); const c = kit.cone(0.1, 1.2, iceM(kit, C.ice, 0.9), 6); c.rotation.x = Math.PI / 2; c.position.set(0, 0.16, -0.6); g.add(c); return g; }) });
export const auroraBoltE = defineProjectile({ id: 'frost_aurora_bolt_e', franchise: 'frost', speed: 11, gravity: 0, radius: 0.22, life: 3, homing: 1.4, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: C.aurora,
  buildMesh: mk((kit) => { const s = ball(kit, 0.22, glowM(kit, C.aurora, 1)); s.position.y = 0.22; s.castShadow = false; return kit.group(s); }) });
export const auroraBoltP = defineProjectile({ id: 'frost_aurora_bolt', franchise: 'frost', speed: 22, gravity: 0, radius: 0.25, life: 2, homing: 4, pierce: 1, hit: { kind: 'magic', damage: 2 }, trail: 'magic', color: C.aurora,
  buildMesh: mk((kit) => { const s = ball(kit, 0.25, glowM(kit, C.aurora, 1)); s.position.y = 0.25; s.castShadow = false; s.scale.z = 1.6; return kit.group(s); }) });
export const pineconeE = defineProjectile({ id: 'frost_pinecone_e', franchise: 'frost', speed: 13, gravity: 14, radius: 0.16, life: 3, bounce: 1, hit: { kind: 'blunt', damage: 1 }, color: C.wood,
  buildMesh: mk((kit) => { const c = kit.blob(0.14, C.wood, undefined, 0.9, 1.3, 0.9); c.position.y = 0.02; return kit.group(c); }) });
export const snowSpray = defineProjectile({ id: 'frost_snow_spray', franchise: 'frost', speed: 16, gravity: 8, radius: 0.32, life: 0.55, pierce: 3, hit: { kind: 'ice', damage: 1, knock: 6, element: 'ice', freeze: 2 }, trail: 'ice', color: C.snow,
  buildMesh: mk((kit) => { const s = ball(kit, 0.3, kit.mat(C.snow, { transparent: true, opacity: 0.75 })); s.position.y = 0.3; s.castShadow = false; return kit.group(s); }) });
export const emberShot = defineProjectile({ id: 'frost_ember_shot', franchise: 'frost', speed: 18, gravity: 3, radius: 0.2, life: 1.0, hit: { kind: 'fire', damage: 1, element: 'fire' }, trail: 'ember', color: C.ember,
  buildMesh: mk((kit) => { const s = ball(kit, 0.2, glowM(kit, C.ember, 1)); s.position.y = 0.2; s.castShadow = false; return kit.group(s); }) });
export const echoNote = defineProjectile({ id: 'frost_echo_note', franchise: 'frost', speed: 14, gravity: 0, radius: 0.55, life: 1.0, pierce: 6, hit: { kind: 'blunt', damage: 1, knock: 9 }, trail: 'magic', color: C.gold,
  buildMesh: mk((kit) => { const t = kit.torus(0.42, 0.06, glowM(kit, C.gold, 0.8)); t.position.y = 0.1; t.castShadow = false; return kit.group(t); }) });
export const mortarBall = defineProjectile({ id: 'frost_mortar_ball', franchise: 'frost', speed: 17, gravity: 16, radius: 0.4, life: 3.5, splash: 2.6, hit: { kind: 'ice', damage: 2, element: 'ice', knock: 6 }, trail: 'ice', color: C.snow, buildMesh: snowballMesh(0.4),
  onImpact: (proj, info, ctx) => { fx(ctx, 'ice', info.point, { count: 18 }); fx(ctx, 'ring', info.point, { size: 2.6, color: C.snow }); } });
export const curlingStoneShot = defineProjectile({ id: 'frost_curling_shot', franchise: 'frost', speed: 16, gravity: 30, radius: 0.3, life: 2.5, bounce: 3, hit: { kind: 'blunt', damage: 2, knock: 8 }, color: C.rock,
  buildMesh: mk((kit) => { const g = kit.group(); const s = kit.cyl(0.3, 0.3, 0.22, C.rock, 14); g.add(s); const h = kit.box(0.08, 0.12, 0.3, C.wool); h.position.y = 0.22; g.add(h); return g; }) });

export const PROJECTILES = [snowballE, snowballBig, snowballP, icicleE, icicleFall, javelin, auroraBoltE, auroraBoltP, pineconeE, snowSpray, emberShot, echoNote, mortarBall, curlingStoneShot];

// ============================================================ weapon models
function pickMesh(kit, F, sx = 1) {
  const g = kit.group(); g.add(kit.cyl(0.035, 0.04, 0.5, C.wood, 6));
  const grip = kit.cyl(0.045, 0.045, 0.16, C.wool, 8); g.add(grip);
  const head = kit.box(0.34, 0.06, 0.06, C.metal); head.position.set(0.08 * sx, 0.5, 0); g.add(head);
  const pick = kit.cone(0.035, 0.22, C.ice, 4); pick.rotation.z = -Math.PI / 2 * sx; pick.position.set(0.236 * sx, 0.53, 0); g.add(pick);
  const socket=kit.cyl(.041,.035,.058,C.metal,8);
  socket.rotation.z=pick.rotation.z;socket.position.set(.211*sx,.53,0);g.add(socket);
  return g;
}
const shovelMesh = (kit) => { const g = kit.group(); g.add(kit.cyl(0.035, 0.035, 0.95, C.wood, 6)); const h = kit.box(0.24, 0.05, 0.05, C.wool); h.position.y = 0.0; g.add(h); const blade = kit.roundedBox(0.4, 0.42, 0.05, 0.03, C.wool); blade.position.y = 0.92; g.add(blade); const snow = kit.blob(0.16, C.snow, undefined, 1.1, 0.5, 0.4); snow.position.set(0, 1.08, 0.05); g.add(snow); return g; };

// ============================================================ weapons
// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
const DECL = {
  frost_alphorn: 'horn:chilling', frost_avalanche_mortar: 'mortar:chilling', frost_cocoa_flask: 'gadget', frost_curling_broom: 'stick:chilling',
  frost_ember_lantern: 'censer:kindling,harvest', frost_ice_picks: 'hooks:chilling', frost_icicle_javelins: 'trident:chilling', frost_racing_skis: 'rig',
  frost_ski_poles: 'vaulter:chilling', frost_sled_shield: 'tower:chilling', frost_snow_shovel: 'slugger:chilling', frost_snowball_sling: 'popper:chilling', frost_snowshoes: 'rig',
};
function declared(id) {
  const row = DECL[id]; if (!row) return {};
  const [a, t] = row.split(':');
  if (a === 'rig' || a === 'gadget') return { family: a, traits: [] };
  return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] };
}
const W = (spec) => defineWeapon({ franchise: 'frost', ...declared(spec.id), ...spec });

export const icePicks = W({ id: 'frost_ice_picks', label: 'Ice Pick Pair', kind: 'melee', tier: 1, color: C.ice, tags: ['pick', 'climb', 'dual', 'ice'],
  description: 'Twin climbing picks: quick pierce combo. Hold attack against a wall to climb it (ice walls fastest)!',
  combo: [{ time: 0.24, range: 1.6, arcDeg: 100, damage: 1, hit: 'pierce', anim: 'slashR' }, { time: 0.24, range: 1.6, arcDeg: 100, damage: 1, hit: 'pierce', anim: 'slashL' }, { time: 0.4, range: 1.9, arcDeg: 140, damage: 2, hit: 'pierce', knock: 5, anim: 'chop' }],
  onHold: (p, ctx, dt) => {
    const wn = p.body?.wallNormal || p.wallNormal; if (!wn || (!wn.x && !wn.z) || p.grounded) return;
    const ice = !!(p.body?.wallCollider?.flags?.ice); const up = ice ? 6.5 : 4.2;
    if (p.vel) { p.vel.y = Math.max(p.vel.y, up); p.vel.x -= wn.x * 2 * dt; p.vel.z -= wn.z * 2 * dt; }
    p._fpClimbT = (p._fpClimbT ?? 0) - dt; if (p._fpClimbT <= 0) { p._fpClimbT = 0.22; sfx(ctx, 'clang', p.pos, { pitch: 1.8, volume: 0.35 }); fx(ctx, 'ice', _a.set(p.pos.x - wn.x * 0.4, p.pos.y + 1.4, p.pos.z - wn.z * 0.4), { count: 3 }); }
  },
  buildMesh: mk((kit, F) => { const g = kit.group(); const a = pickMesh(kit, F, 1); a.position.x = 0.1; a.rotation.z = -0.2; const b = pickMesh(kit, F, -1); b.position.x = -0.1; b.rotation.z = 0.2; g.add(a, b); return g; }) });

export const snowShovel = W({ id: 'frost_snow_shovel', label: 'Snow Shovel', kind: 'melee', tier: 0, color: C.snow, tags: ['shovel', 'tool', 'snow', 'blunt'],
  description: 'Bonk with the blade; the third swing flings a freezing spray of snow. Shovel into snow piles for snowballs!',
  combo: [{ time: 0.36, range: 1.9, arcDeg: 130, damage: 1, hit: 'blunt', knock: 6 }, { time: 0.36, range: 1.9, arcDeg: 130, damage: 1, hit: 'blunt', knock: 6 }, { time: 0.5, range: 2.1, arcDeg: 160, damage: 1, hit: 'ice', knock: 6, anim: 'chop' }],
  heavy: { time: 0.5, range: 2.2, arcDeg: 180, damage: 2, hit: 'ice', knock: 9, charge: 0.6, anim: 'chop' },
  onHold: (p, ctx, dt) => {
    p._fpShovT = (p._fpShovT ?? 0) - dt; if (p._fpShovT > 0) return; p._fpShovT = 0.55;
    const f = facing(p, _b); const from = chest(p, _a).addScaledVector(f, 0.6);
    try { ctx.combat.fire('frost_snow_spray', { from, dir: f.clone().setY(0.25).normalize(), owner: p }); } catch (e) {}
  },
  buildMesh: shovelMesh });

export const cocoaFlask = W({ id: 'frost_cocoa_flask', label: 'Hot Cocoa Flask', kind: 'tool', tier: 1, color: C.cocoa, fireRate: 0.5, ammo: 5, tags: ['drink', 'heal', 'warmth'],
  description: 'Sip to refill your warmth meter and heal a heart (5 sips; cocoa stands refill it). Steam scalds nearby frosty foes.',
  onUse: (p, ctx) => {
    const eq = ctx.equipment; const left = eq?.ammo?.('frost_cocoa_flask');
    if (Number.isFinite(left) && left <= 0) { sfx(ctx, 'empty', p.pos); toast(ctx, 'Flask empty: refill at a cocoa stand'); return; }
    try { eq?.addAmmo?.('frost_cocoa_flask', -1); } catch (e) {}
    warm(ctx, 1); try { ctx.game?.heal?.(1); } catch (e) {}
    sfx(ctx, 'heal', p.pos); fx(ctx, 'smoke', chest(p, _a).setY(p.pos.y + 1.7), { count: 8, color: 0xffffff }); fx(ctx, 'sparkle', chest(p, _a), { count: 8, color: 0xff6a6a });
    for (const e of foes(ctx, p.pos, 2.6)) { try { e.onHit?.({ kind: 'fire', element: 'fire', damage: 1, from: p, dir: _b.copy(e.pos).sub(p.pos).setY(0).normalize().clone() }, ctx); } catch (err) {} }
    toast(ctx, 'Ahh, cocoa! Toasty warm.');
  },
  buildMesh: mk((kit, F) => { const g = kit.group(); const b = kit.cyl(0.11, 0.11, 0.42, C.wool, 12); g.add(b); const band = kit.cyl(0.115, 0.115, 0.08, C.cream, 12); band.position.y = 0.2; g.add(band); const cap = kit.cyl(0.07, 0.08, 0.1, C.metal, 10); cap.position.y = 0.42; g.add(cap); return g; }) });

export const icicleJavelins = W({ id: 'frost_icicle_javelins', label: 'Icicle Javelins', kind: 'ranged', tier: 1, color: C.ice, tags: ['javelin', 'throw', 'ice', 'pierce'],
  description: 'Hurl icicle spears: they pierce two foes, freeze them and stick in walls. Hold to charge a long throw.',
  projectile: 'frost_icicle_javelin', fireRate: 2, ammo: 24, charge: 0.6, sfx: 'swing',
  buildMesh: mk((kit) => { const g = kit.group(); for (const x of [-0.08, 0, 0.08]) { const c = kit.cone(0.06, 0.9, iceM(kit), 6); c.rotation.x = Math.PI / 2; c.position.set(x, 0.1, 0.1); g.add(c); } return g; }) });

export const sledShield = W({ id: 'frost_sled_shield', label: 'Sled Shield', kind: 'tool', tool: 'shield', tier: 1, color: C.wool, tags: ['shield', 'sled', 'block'],
  description: 'A little wooden sled as a shield: hold to block and bounce snowballs back. Tap to bash. Pound while holding it to belly-slide!',
  block: { arcDeg: 150, parry: 0.25 }, reflect: true, combo: [{ time: 0.4, range: 1.6, arcDeg: 120, damage: 1, hit: 'blunt', knock: 9 }],
  buildMesh: mk((kit) => { const s = sledMesh(kit, 0.6, 0.9); s.rotation.x = -Math.PI / 2; s.position.set(0, 0.45, 0); return kit.group(s); }) });

export const snowballSling = W({ id: 'frost_snowball_sling', label: 'Snowball Sling', kind: 'ranged', tier: 0, color: C.snow, tags: ['snowball', 'sling', 'freeze'],
  description: 'Mitten sling of packed snowballs: every hit freezes foes into ice blocks (then shatter them!)',
  projectile: 'frost_snowball_p', fireRate: 3, ammo: 40, sfx: 'swing',
  buildMesh: mk((kit) => { const g = kit.group(); const y = kit.cyl(0.03, 0.03, 0.35, C.wood, 6); g.add(y); for (const sx of [-1, 1]) { const arm = kit.cyl(0.025, 0.025, 0.2, C.wood, 6); arm.position.set(sx * 0.022, 0.32, 0); arm.rotation.z = -sx * 0.4; g.add(arm); } const band = kit.box(0.2, 0.03, 0.03, C.wool); band.position.y = 0.48; g.add(band); const sb = ball(kit, 0.09, C.snow); sb.position.set(0, 0.42, -0.08); g.add(sb); return g; }) });

export const skiPoles = W({ id: 'frost_ski_poles', label: 'Ski Poles', kind: 'melee', tier: 1, color: C.wool, tags: ['poles', 'dual', 'thrust', 'speed'],
  description: 'Jabbing ski poles: long thrusts that lunge you forward. Great for dashing across ice.',
  combo: [{ time: 0.26, range: 2.2, arcDeg: 40, damage: 1, hit: 'pierce', lunge: 4, anim: 'thrust' }, { time: 0.26, range: 2.2, arcDeg: 40, damage: 1, hit: 'pierce', lunge: 4, anim: 'thrust' }, { time: 0.4, range: 2.5, arcDeg: 70, damage: 2, hit: 'pierce', lunge: 8, knock: 6, anim: 'thrust' }],
  buildMesh: mk((kit) => { const g = kit.group(); for (const x of [-0.07, 0.07]) { const s = kit.cyl(0.02, 0.02, 1.1, C.metal, 6); s.position.x = x; g.add(s); const h = kit.cyl(0.035, 0.035, 0.18, C.wool, 8); h.position.x = x; g.add(h); const b = kit.torus(0.07, 0.015, C.ink); b.rotation.x = Math.PI / 2; b.position.set(x, 0.9, 0); g.add(b); } return g; }) });

export const alphorn = W({ id: 'frost_alphorn', label: 'Alphorn', kind: 'ranged', tier: 2, color: C.gold, tags: ['horn', 'music', 'yodel', 'shockwave'],
  description: 'A festival alphorn: each mighty toot sends an echo ring that bowls over foes and shakes snow loose.',
  projectile: 'frost_echo_note', fireRate: 1.1, ammo: Infinity, sfx: 'whistle',
  buildMesh: mk((kit) => { const g = kit.group(); const tube = kit.cyl(0.04, 0.09, 1.3, C.wood, 8); tube.rotation.x = Math.PI / 2; tube.position.set(0, 0.1, 0); g.add(tube); const bell = kit.cone(0.2, 0.3, C.wood, 12); bell.rotation.x = -Math.PI / 2; bell.position.set(0, 0.1, 1.3); g.add(bell); for (const z of [0.3, 0.8]) { const b = kit.cyl(0.08, 0.08, 0.05, C.wool, 10); b.rotation.x = Math.PI / 2; b.position.set(0, 0.1, z); g.add(b); } return g; }) });

export const emberLantern = W({ id: 'frost_ember_lantern', label: 'Ember Lantern', kind: 'ranged', tier: 2, color: C.ember, tags: ['fire', 'lantern', 'warmth', 'melt'],
  description: 'A glowing ember lantern: fling sparks that melt ice and thaw frozen foes. While held it keeps you warm.',
  projectile: 'frost_ember_shot', fireRate: 3, ammo: Infinity,
  passive: (p, ctx, dt) => { const w = ctx.weather; if (w && w.cold && w.warmth < 1 && ctx.equipment?.active === 'frost_ember_lantern') w.warmth = Math.min(1, w.warmth + dt * 0.03); },
  buildMesh: mk((kit) => { const g = kit.group(); const ring = kit.torus(0.08, 0.015, C.metal); ring.position.y = 0.4; g.add(ring); const frame = kit.cyl(0.12, 0.14, 0.3, kit.mat(C.gold, { transparent: true, opacity: 0.5 }), 8); frame.position.y = 0.08; g.add(frame); const core = ball(kit, 0.08, glowM(kit, C.ember, 1.2)); core.position.y = 0.22; core.castShadow = false; g.add(core); const cap = kit.cone(0.15, 0.1, C.woodDark, 8); cap.position.y = 0.38; g.add(cap); return g; }) });

export const curlingBroom = W({ id: 'frost_curling_broom', label: 'Festival Curling Broom', kind: 'melee', tier: 0, color: C.wool, tags: ['broom', 'blunt', 'sweep', 'curling'],
  description: 'Sweep-sweep! Wide brushes push foes and props along the ice; the finisher slides a curling stone.',
  combo: [{ time: 0.3, range: 2, arcDeg: 160, damage: 1, hit: 'blunt', knock: 8, anim: 'slashR' }, { time: 0.3, range: 2, arcDeg: 160, damage: 1, hit: 'blunt', knock: 8, anim: 'slashL' }],
  heavy: { time: 0.45, range: 2.2, arcDeg: 200, damage: 2, hit: 'blunt', knock: 12, charge: 0.5, anim: 'spin' },
  onHold: (p, ctx, dt) => { p._fpCurlT = (p._fpCurlT ?? 0) - dt; if (p._fpCurlT > 0) return; p._fpCurlT = 1.4; const f = facing(p, _b); try { ctx.combat.fire('frost_curling_shot', { from: _a.set(p.pos.x + f.x * 0.8, p.pos.y + 0.35, p.pos.z + f.z * 0.8), dir: f.clone(), owner: p }); } catch (e) {} },
  buildMesh: mk((kit) => { const g = kit.group(); g.add(kit.cyl(0.03, 0.03, 1.1, C.wood, 6)); const head = kit.roundedBox(0.36, 0.1, 0.12, 0.03, C.wool); head.position.y = 1.05; g.add(head); const br = kit.box(0.34, 0.08, 0.1, C.ink); br.position.y = 1.15; g.add(br); return g; }) });

export const racingSkis = W({ id: 'frost_racing_skis', label: 'Racing Skis', kind: 'tool', slot: 'back', tier: 2, color: C.wool, fireRate: 1.2, tags: ['skis', 'speed', 'slope', 'back'],
  description: 'Back item: faster, slidey running that picks up speed downhill. Attack = skate-push burst.',
  tuning: (t) => { t.runSpeed *= 1.25; t.groundDecel *= 0.4; t.turnRate *= 0.8; },
  passive: (p, ctx, dt) => { if (!p.grounded || !p.vel) return; const n = p.groundNormal; if (!n || n.y > 0.995 || n.y < 0.5) return; p.vel.x += n.x * 22 * dt; p.vel.z += n.z * 22 * dt; const sp = Math.hypot(p.vel.x, p.vel.z); if (sp > 22) { p.vel.x *= 22 / sp; p.vel.z *= 22 / sp; } if (Math.random() < dt * 10) fx(ctx, 'ice', _a.set(p.pos.x, p.pos.y + 0.1, p.pos.z), { count: 1 }); },
  onUse: (p, ctx) => { const f = facing(p, _b); if (p.vel) { p.vel.x += f.x * 7; p.vel.z += f.z * 7; } sfx(ctx, 'whoosh', p.pos); fx(ctx, 'ice', p.pos.clone(), { count: 6 }); },
  buildMesh: mk((kit) => { const s = skis(kit, 1.3); s.rotation.x = Math.PI / 2; s.position.y = 0.6; return kit.group(s); }) });

export const snowshoes = W({ id: 'frost_snowshoes', label: 'Snowshoes', kind: 'tool', slot: 'back', tier: 1, color: C.wood, fireRate: 1, tags: ['shoes', 'grip', 'back'],
  description: 'Back item: never slip on ice, a floatier jump and you stay warm 30% longer in blizzards.',
  tuning: (t) => { t.gravityDown *= 0.85; t.jumpVel *= 1.05; },
  passive: (p, ctx, dt) => { const w = ctx.weather; if (w && w.cold && w.snowing && w.warmth > 0 && w.warmth < 1) w.warmth = Math.min(1, w.warmth + dt / 150); },
  buildMesh: mk((kit) => { const g = kit.group(); for (const x of [-0.18, 0.18]) { const r = kit.torus(0.16, 0.02, C.wood); r.scale.set(0.7, 1.3, 1); r.position.set(x, 0.3, 0); g.add(r); const web = kit.box(0.18, 0.4, 0.01, C.cream); web.position.set(x, 0.32, 0); g.add(web); } return g; }) });

export const avalancheMortar = W({ id: 'frost_avalanche_mortar', label: 'Avalanche Mortar', kind: 'ranged', tier: 3, color: C.snow, tags: ['mortar', 'lob', 'splash', 'freeze'],
  description: 'Festival snow cannon on a strap: lobs huge snowballs that burst and freeze everything nearby.',
  projectile: 'frost_mortar_ball', fireRate: 0.8, ammo: 12, recoil: 3, sfx: 'blast',
  buildMesh: mk((kit) => { const g = kit.group(); const b = kit.cyl(0.16, 0.2, 0.8, C.wool, 12); b.rotation.x = Math.PI / 2; b.position.set(0, 0.15, -0.1); g.add(b); for (const z of [-0.05, 0.6]) { const r = kit.cyl(0.21, 0.21, 0.06, C.gold, 12); r.rotation.x = Math.PI / 2; r.position.set(0, 0.15, z); g.add(r); } const sb = ball(kit, 0.13, C.snow); sb.position.set(0, 0.1, 0.62); g.add(sb); return g; }) });

export const WEAPONS = [icePicks, snowShovel, cocoaFlask, icicleJavelins, sledShield, snowballSling, skiPoles, alphorn, emberLantern, curlingBroom, racingSkis, snowshoes, avalancheMortar];
