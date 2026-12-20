import {weaponShot} from '../../systems/rangedTuning.js';
// tide gear: projectiles (defineProjectile) + weapons/tools (defineWeapon). Cutlasses, rapier, pistols, blunderbuss,
// harpoon grapple, anchor flail, trident, shovel, net thrower, keg launcher, parrot scout, spyglass, diving helm.
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { ARCHETYPES } from '../../systems/weapons.js';
import { MASK } from '../../core/constants.js';
import { T, C, cutlassMesh, cannonBarrel, keg, anchor, ball, cylC, coneC } from './models.js';
import { liveSet } from '../../parts/mech_util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
const facing = (p, out = new THREE.Vector3()) => out.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
// aim direction: toward aim entity if any, else facing
function aimDir(p, aim, out = new THREE.Vector3()) {
  if (aim?.entity?.pos) { out.set(aim.entity.pos.x - p.pos.x, aim.entity.pos.y + 0.5 - (p.pos.y + 1), aim.entity.pos.z - p.pos.z); if (out.lengthSq() > 1e-4) return out.normalize(); }
  return facing(p, out);
}
const swingFx = (ctx, p, range, color) => { fx(ctx, 'slashArc', new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * range * 0.6, p.pos.y + 0.9, p.pos.z + Math.cos(p.yaw) * range * 0.6), { size: range, color }); };
const inWater = (ctx, p) => !!(p.isSwimming || ctx.world?.waterAt?.(_b.set(p.pos.x, p.pos.y + 0.5, p.pos.z), 0));

// ============================================================ projectiles
const mk = (fn) => (kit) => fn(kit, T(kit));
export const cannonball = defineProjectile({ id: 'tide_cannonball', franchise: 'tide', speed: 17, gravity: 14, radius: 0.28, life: 4, hit: { kind: 'blunt', damage: 2, knock: 4 }, splash: 1.6, trail: 'smoke', color: 0x3b4450,
  buildMesh: mk((kit) => { const g = kit.group(ball(kit, 0.28, C.iron)); g.children[0].position.y = 0.28; return g; }) });
export const cannonballFriendly = defineProjectile({ id: 'tide_cannonball_p', franchise: 'tide', speed: 24, gravity: 10, radius: 0.28, life: 4, hit: { kind: 'blunt', damage: 3, knock: 6 }, splash: 2, trail: 'smoke', color: 0x3b4450,
  buildMesh: mk((kit) => { const g = kit.group(ball(kit, 0.28, C.iron)); g.children[0].position.y = 0.28; return g; }) });
export const cork = defineProjectile({ id: 'tide_cork', franchise: 'tide', speed: 28, gravity: 4, radius: 0.13, life: 1.4, bounce: 1, hit: { kind: 'shot', damage: 1 }, color: 0xd8a060,
  buildMesh: mk((kit) => { const c = cylC(kit, 0.1, 0.13, 0.22, 0xd8a060, 8); c.rotation.x = Math.PI / 2; c.position.y = 0.13; return kit.group(c); }) });
export const pellet = defineProjectile({ id: 'tide_pellet', franchise: 'tide', speed: 26, gravity: 6, radius: 0.1, life: 0.45, hit: { kind: 'shot', damage: 1, knock: 3 }, color: 0xffc94a, trail: 'smoke' });
export const harpoon = defineProjectile({ id: 'tide_harpoon', franchise: 'tide', speed: 32, gravity: 2, radius: 0.15, life: 1.2, pierce: 1, hit: { kind: 'pierce', damage: 2, knock: 2 }, color: 0xc9a43a,
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.03, 0.03, 1.0, C.darkwood, 6); s.rotation.x = Math.PI / 2; s.position.y = 0.15; g.add(s); const h = coneC(kit, 0.08, 0.25, F.m('brass'), 4); h.rotation.x = Math.PI / 2; h.position.set(0, 0.15, 0.6); g.add(h); return g; }) });
export const tridentBolt = defineProjectile({ id: 'tide_trident_bolt', franchise: 'tide', speed: 26, gravity: 3, radius: 0.18, life: 1.3, pierce: 1, hit: { kind: 'pierce', damage: 2 }, color: 0xc9a43a,
  buildMesh: mk((kit, F) => tridentMesh(kit, F, true)) });
export const tridentShock = defineProjectile({ id: 'tide_trident_shock', franchise: 'tide', speed: 30, gravity: 0, radius: 0.22, life: 1.3, pierce: 3, hit: { kind: 'shock', damage: 3, element: 'shock' }, trail: 'shock', color: 0x7ff5e8,
  buildMesh: mk((kit, F) => tridentMesh(kit, F, true)) });
export const inkBlob = defineProjectile({ id: 'tide_ink', franchise: 'tide', speed: 13, gravity: 9, radius: 0.22, life: 2.5, hit: { kind: 'water', damage: 1 }, color: C.ink, trail: 'smoke',
  onImpact: (proj, info, ctx) => { if (info?.entity && info.entity === ctx.player) inkSplat(ctx, 3); fx(ctx, 'splash', info.point, { count: 8, color: C.ink }); } });
export const spine = defineProjectile({ id: 'tide_spine', franchise: 'tide', speed: 12, gravity: 0, radius: 0.1, life: 0.9, hit: { kind: 'pierce', damage: 1 }, color: 0x6a3a8a,
  buildMesh: mk((kit) => { const c = coneC(kit, 0.06, 0.4, 0x6a3a8a, 5); c.rotation.x = Math.PI / 2; c.position.y = 0.1; return kit.group(c); }) });
export const thrownAnchor = defineProjectile({ id: 'tide_anchor_throw', franchise: 'tide', speed: 15, gravity: 20, radius: 0.35, life: 3, hit: { kind: 'blunt', damage: 1, knock: 6 }, color: C.iron,
  buildMesh: mk((kit) => { const a = anchor(kit, 0.45); a.rotation.x = Math.PI / 2; a.position.set(0, 0.35, -0.3); return kit.group(a); }) });
export const waterJet = defineProjectile({ id: 'tide_water_jet', franchise: 'tide', speed: 24, gravity: 2, radius: 0.3, life: 0.9, pierce: 4, hit: { kind: 'water', damage: 1, knock: 8, element: 'water' }, trail: 'bubble', color: 0x7ff5e8,
  buildMesh: mk((kit) => { const s = ball(kit, 0.3, 0x7ff5e8, { transparent: true, opacity: 0.7, emissive: 0x1fa6a8 }); s.position.y = 0.3; s.scale.z = 1.6; s.castShadow = false; return kit.group(s); }) });
export const kegBomb = defineProjectile({ id: 'tide_keg_bomb', franchise: 'tide', speed: 16, gravity: 16, radius: 0.3, life: 3, bounce: 1, hit: { kind: 'explosion', damage: 3 }, splash: 2.6, color: 0x9a5b3a,
  buildMesh: mk((kit) => { const k = keg(kit, 0.26, true); k.rotation.x = Math.PI / 2; k.position.set(0, 0.28, -0.27); return kit.group(k); }) });
export const netShot = defineProjectile({ id: 'tide_net', franchise: 'tide', speed: 18, gravity: 7, radius: 0.45, life: 1.4, hit: { kind: 'ice', damage: 1, element: 'snare' }, color: C.rope,
  onImpact: (proj, info, ctx) => { const e = info?.entity; if (e && e.isEnemy && !e.dead) { e.snareT = 3; e.frozenT = Math.max(e.frozenT || 0, 3); } fx(ctx, 'leaf', info.point, { count: 8, color: C.rope }); },
  buildMesh: mk((kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const a = kit.box(0.9, 0.03, 0.03, C.rope); a.position.y = 0.45; a.rotation.y = (i * Math.PI) / 3; g.add(a); } const r = kit.torus(0.42, 0.03, C.rope); r.geometry.center(); r.rotation.x = Math.PI / 2; r.position.y = 0.45; g.add(r); return g; }) });
export const parrotShot = defineProjectile({ id: 'tide_parrot', franchise: 'tide', speed: 16, gravity: 0, radius: 0.3, life: 3, homing: 6, hit: { kind: 'pierce', damage: 1 }, color: 0x3fbf6f, trail: 'leaf',
  buildMesh: mk((kit, F) => parrotMesh(kit, F)) });
export const torpedo = defineProjectile({ id: 'tide_torpedo', franchise: 'tide', speed: 20, gravity: 0, radius: 0.25, life: 3, homing: 2.5, hit: { kind: 'explosion', damage: 3 }, splash: 2.2, trail: 'bubble', color: 0xc9a43a,
  buildMesh: mk((kit, F) => { const g = kit.group(); const b = cylC(kit, 0.18, 0.18, 0.9, F.m('brass'), 10); b.rotation.x = Math.PI / 2; b.position.y = 0.25; g.add(b); const n = ball(kit, 0.18, C.sash); n.position.set(0, 0.25, 0.45); g.add(n); return g; }) });

// ============================================================ ink overlay (Squid Inker): a DOM splat that fades (no shared files touched)
let inkEl = null, inkTimer = 0;
export function inkSplat(ctx, secs = 3) {
  if (typeof document === 'undefined') return;
  try {
    if (!inkEl || !inkEl.isConnected) {
      inkEl = document.createElement('div'); inkEl.className = 'tide-ink';
      inkEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;transition:opacity .25s;' +
        'background:radial-gradient(circle at 30% 40%,rgba(42,35,64,.95) 0 14%,transparent 15%),radial-gradient(circle at 62% 55%,rgba(42,35,64,.92) 0 18%,transparent 19%),' +
        'radial-gradient(circle at 48% 28%,rgba(42,35,64,.9) 0 9%,transparent 10%),radial-gradient(circle at 75% 30%,rgba(42,35,64,.85) 0 7%,transparent 8%),radial-gradient(circle at 25% 72%,rgba(42,35,64,.88) 0 10%,transparent 11%)';
      (document.getElementById('app') || document.body).appendChild(inkEl);
    }
    inkEl.style.transition = 'opacity .2s'; inkEl.style.opacity = '1';
    clearTimeout(inkTimer);
    inkTimer = setTimeout(() => { if (inkEl) { inkEl.style.transition = 'opacity 1.2s'; inkEl.style.opacity = '0'; } }, Math.max(300, secs * 1000 - 1200));
    ctx?.game?.toast?.('Inked! Blink it away...');
  } catch (e) {}
}

// ============================================================ models
function tridentMesh(kit, F, flying = false) {
  const g = kit.group();
  const shaft = cylC(kit, 0.035, 0.035, 1.3, C.darkwood, 6); shaft.position.y = 0.65; g.add(shaft);
  const bar = kit.box(0.36, 0.05, 0.05, F.m('brass')); bar.position.y = 1.28; g.add(bar);
  for (const x of [-0.16, 0, 0.16]) { const p = coneC(kit, 0.04, x === 0 ? 0.38 : 0.28, F.m('brass'), 4); p.position.set(x, 1.3 + (x === 0 ? 0.19 : 0.14), 0); g.add(p); }
  if (flying) { g.rotation.x = Math.PI / 2; g.position.set(0, 0.18, -0.7); return kit.group(g); }
  return g;
}
function parrotMesh(kit, F) {
  const g = kit.group();
  const body = ball(kit, 0.2, 0x3fbf6f); body.scale.set(0.9, 0.9, 1.3); body.position.y = 0.3; g.add(body);
  const head = ball(kit, 0.14, 0x3fbf6f); head.position.set(0, 0.42, 0.18); g.add(head);
  const beak = coneC(kit, 0.06, 0.14, 0xffc94a, 6); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.4, 0.32); g.add(beak);
  for (const sx of [-1, 1]) { const w = kit.box(0.32, 0.04, 0.18, sx < 0 ? 0xe84a3a : 0x2f7ad9); w.position.set(sx * 0.25, 0.3, 0); w.rotation.z = sx * 0.4; g.add(w); }
  const tail = kit.box(0.1, 0.03, 0.3, 0xe84a3a); tail.position.set(0, 0.25, -0.3); g.add(tail);
  return g;
}

// ============================================================ weapons
// Wave 4: each weapon declares its own combat family / archetype / traits (the W3 REHOME placements, now owned here)
const DECL = {
  tide_anchor_flail: 'anchor:soaking', tide_blunderbuss: 'scatter:soaking', tide_boarding_axe: 'cleaver:soaking', tide_cork_popper: 'popper:ricochet',
  tide_cutlass: 'curveblade:soaking', tide_diving_helm: 'rig', tide_harpoon_grapple: 'anchor:twin', tide_keg_launcher: 'keg:soaking', tide_net_thrower: 'net:soaking',
  tide_oar: 'slugger:soaking', tide_parrot_scout: 'boomerang:soaking', tide_rapier: 'quickblade:soaking', tide_shovel: 'gadget', tide_spyglass: 'gadget',
  tide_trident: 'trident:jolting', tide_twin_cutlasses: 'fangs:soaking', tide_twin_poppers: 'repeater:soaking',
};
function declared(id) {
  const row = DECL[id]; if (!row) return {};
  const [a, t] = row.split(':');
  if (a === 'rig' || a === 'gadget') return { family: a, traits: [] };
  return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] };
}
const W = (spec) => defineWeapon({ franchise: 'tide', ...declared(spec.id), ...spec });

export const cutlass = W({ id: 'tide_cutlass', label: 'Cutlass', kind: 'melee', tier: 0, tags: ['sword', 'pirate', 'blade'], description: 'Curved deck blade: 3-hit combo, last hit sweeps wide',
  combo: [{ time: 0.3, active: [0.06, 0.16], range: 1.7, arcDeg: 110, damage: 1, hit: 'slash' }, { time: 0.3, active: [0.06, 0.16], range: 1.7, arcDeg: 110, damage: 1, hit: 'slash', lunge: 2 }, { time: 0.5, active: [0.1, 0.25], range: 2.1, arcDeg: 200, damage: 2, hit: 'slash', knock: 5, lunge: 3 }],
  buildMesh: (kit) => cutlassMesh(kit, 0.75) });
export const twinCutlass = W({ id: 'tide_twin_cutlasses', label: 'Twin Cutlasses', kind: 'melee', tier: 2, tags: ['sword', 'dual', 'pirate'], description: 'Two blades: fast flurry that strikes all around you',
  combo: [{ time: 0.22, range: 1.8, arcDeg: 140, damage: 1, hit: 'slash' }, { time: 0.22, range: 1.8, arcDeg: 140, damage: 1, hit: 'slash' }, { time: 0.45, range: 2.2, arcDeg: 360, damage: 2, hit: 'slash', knock: 6 }],
  buildMesh: (kit) => { const g = kit.group(); const a = cutlassMesh(kit, 0.65); a.rotation.set(0,Math.PI,.35,'ZXY'); a.position.x = -0.12; const b = cutlassMesh(kit, 0.65); b.rotation.z = -0.35; b.position.x = 0.12; g.add(a, b); return g; } });
export const rapier = W({ id: 'tide_rapier', label: 'Brass Rapier', kind: 'melee', tier: 1, tags: ['sword', 'fencing', 'pierce'], description: 'Quick thrusting blade with a long reach',
  combo: [{ time: 0.22, active: [0.04, 0.12], range: 2.3, arcDeg: 40, damage: 1, hit: 'pierce', lunge: 3 }, { time: 0.22, range: 2.3, arcDeg: 40, damage: 1, hit: 'pierce', lunge: 3 }, { time: 0.4, range: 2.8, arcDeg: 50, damage: 2, hit: 'pierce', lunge: 6 }],
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.03, 0.03, 0.18, C.darkwood, 6)); const cup = kit.sphere(0.09, F.m('brass')); cup.scale.y = 0.6; cup.position.y = 0.12; g.add(cup); const bl = kit.cyl(0.015, 0.025, 1.0, 0xeef3f7, 5); bl.position.y = 0.2; g.add(bl); return g; } });
export const boardingAxe = W({ id: 'tide_boarding_axe', label: 'Boarding Axe', kind: 'melee', tier: 1, tags: ['axe', 'heavy'], description: 'Heavy chop that knocks foes overboard',
  combo: [{ time: 0.45, active: [0.12, 0.26], range: 1.9, arcDeg: 120, damage: 2, hit: 'slash', knock: 7 }, { time: 0.6, active: [0.15, 0.32], range: 2.1, arcDeg: 160, damage: 3, hit: 'blunt', knock: 10, lunge: 2 }],
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.04, 0.04, 0.95, C.darkwood, 6)); const head = F.panel(0.34, 0.28, 0.06, 0xc0c8d0, 0.02); head.position.set(0.14, 0.7, 0); g.add(head); const sp = coneC(kit, 0.05, 0.18, 0xc0c8d0, 4); sp.rotation.z = Math.PI / 2; sp.position.set(-0.1, 0.84, 0); g.add(sp); return g; } });
export const oar = W({ id: 'tide_oar', label: 'Bonk Oar', kind: 'melee', tier: 0, tags: ['club', 'boat', 'blunt'], description: 'A sturdy oar: wide blunt bonks',
  combo: [{ time: 0.4, range: 2.2, arcDeg: 150, damage: 1, hit: 'blunt', knock: 7 }],
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.035, 0.035, 1.2, C.plank, 6)); const blade = T(kit).panel(0.2, 0.45, 0.04, C.plank2, 0.02); blade.position.y = 1.05; g.add(blade); return g; } });

export const corkPopper = W({ id: 'tide_cork_popper', label: 'Cork Popper', kind: 'ranged', tier: 0, tags: ['pistol', 'gun', 'shooter'], description: 'Flintlock-style pistol that pops bouncy corks',
  projectile: 'tide_cork', fireRate: 3.5, ammo: 30, sfx: 'shoot',
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); const b = cannonBarrel(kit, 0.45, 0.06); b.position.y = 0.2; g.add(b); const grip = F.panel(0.1, 0.25, 0.12, C.darkwood, 0.03); grip.position.set(0, 0, -0.058); grip.rotation.x = .31; g.add(grip); return g; } });
export const twinPoppers = W({ id: 'tide_twin_poppers', label: 'Twin Poppers', kind: 'ranged', tier: 2, tags: ['pistol', 'dual'], description: 'Two cork pistols, rapid fire',
  projectile: 'tide_cork', fireRate: 7, auto: true, spread: 6, ammo: 60,
  buildMesh: (kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const b = cannonBarrel(kit, 0.4, 0.06); b.position.set(sx * 0.12, 0.2, 0); g.add(b); } return g; } });
export const blunderbuss = W({ id: 'tide_blunderbuss', label: 'Blunderbuss', kind: 'ranged', tier: 1, tags: ['shotgun', 'spread', 'recoil'], description: 'Wide spray of pellets; the kick hops you backwards (great mid-air!)',
  projectile: 'tide_pellet', fireRate: 1.2, pellets: 7, spread: 34, ammo: 16, recoil: 6,
  onUse: (p, ctx, aim) => {
    const eq = ctx.equipment; if (eq?.ammo && eq.ammo('tide_blunderbuss') <= 0) { sfx(ctx, 'empty', p.pos); return; }
    if (eq?.addAmmo && Number.isFinite(eq.ammo('tide_blunderbuss'))) eq.addAmmo('tide_blunderbuss', -1);
    const {dir:d,from}=weaponShot(ctx,p,chest(p),aimDir(p, aim, _a));
    const rng = ctx.rng || (() => 0.5); // seeded spread
    for (let i = 0; i < 7; i++) {
      const offset=((i/6-.5)*34*Math.PI)/180+(rng()-.5)*.06,lift=(rng()-.5)*.1;
      ctx.combat?.fire('tide_pellet',weaponShot(ctx,p,from,d,offset,lift));
    }
    fx(ctx, 'muzzle', from.clone().addScaledVector(d, 0.8), { count: 8, size: 1 }); fx(ctx, 'smoke', from.clone().addScaledVector(d, 0.9), { count: 6 }); sfx(ctx, 'blast', from);
    try { ctx.camera?.shake?.(0.25, 160); } catch (e) {}
    // recoil hop: shove back, and a little lift when airborne
    if (!p.grounded) p.vel.y = Math.max(p.vel.y, 8);
    p.vel.x -= d.x * 7; p.vel.z -= d.z * 7;
    p.model?.throwAnim?.();
  },
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); const b = cylC(kit, 0.16, 0.07, 0.7, F.m('brass'), 12); b.rotation.x = Math.PI / 2; b.position.set(0, 0.22, 0.3); g.add(b); const stock = F.panel(0.12, 0.18, 0.5, C.darkwood, 0.04); stock.position.set(0, 0.1, -0.25); g.add(stock); return g; } });

export const harpoonGrapple = W({ id: 'tide_harpoon_grapple', label: 'Harpoon Grapple', kind: 'tool', tier: 1, tags: ['grapple', 'hook', 'harpoon', 'zipline'], description: 'Fires a harpoon line: snags walls/masts within 22 m and yanks you there; skewers foes',
  fireRate: 1.4,
  onUse: (p, ctx, aim) => {
    const o = chest(p, _a.set(0, 0, 0)).clone(); const d = aimDir(p, aim, new THREE.Vector3());
    if (!aim?.entity) d.y = 0.32; d.normalize();
    let hit = null; try { hit = ctx.world?.raycast?.(o, d, 22, MASK.SOLID); } catch (e) {}
    ctx.combat?.fire('tide_harpoon', { from: o, dir: d, owner: p });
    sfx(ctx, 'bow', o);
    if (hit && hit.dist > 2.5) {
      const to = hit.point; const v = new THREE.Vector3(to.x - p.pos.x, to.y - p.pos.y + 1, to.z - p.pos.z); const dist = v.length(); v.normalize();
      const sp = Math.min(26, 12 + dist * 0.8); p.launch?.(new THREE.Vector3(v.x * sp, Math.max(7, v.y * sp + 5), v.z * sp), { lockMs: 280 });
      fx(ctx, 'trail', to, { count: 6, color: C.rope }); sfx(ctx, 'whoosh', p.pos);
    }
  },
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); const b = cylC(kit, 0.08, 0.08, 0.7, F.m('brass'), 10); b.rotation.x = Math.PI / 2; b.position.y = 0.2; g.add(b); const tip = coneC(kit, 0.1, 0.25, 0xdfe7ee, 4); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0.2, 0.47); g.add(tip); const coil = kit.torus(0.12, 0.04, C.rope); coil.rotation.y = Math.PI / 2; coil.position.set(0, 0, -0.1); g.add(coil); return g; } });

export const anchorFlail = W({ id: 'tide_anchor_flail', label: 'Anchor Flail', kind: 'melee', tier: 2, tags: ['flail', 'heavy', 'anchor', 'grapple'], description: 'Swing an anchor on a chain. If it bites a wall instead of a foe, it reels you to it',
  fireRate: 1.3,
  onUse: (p, ctx, aim) => {
    const hits = ctx.combat?.meleeArc(p.pos, p.yaw, { range: 2.8, arcDeg: 160, hit: { kind: 'blunt', damage: 3, knock: 9 }, owner: p }) || [];
    swingFx(ctx, p, 2.8, C.iron); sfx(ctx, 'swing', p.pos, { pitch: 0.7 });
    if (!hits.length) {
      const o = chest(p, new THREE.Vector3()); const d = facing(p, new THREE.Vector3()); d.y = 0.15; d.normalize();
      let hit = null; try { hit = ctx.world?.raycast?.(o, d, 12, MASK.SOLID); } catch (e) {}
      if (hit && hit.dist > 2) { const v = new THREE.Vector3(hit.point.x - p.pos.x, 0, hit.point.z - p.pos.z).normalize(); p.launch?.(new THREE.Vector3(v.x * 18, 8, v.z * 18), { lockMs: 250 }); sfx(ctx, 'clang', hit.point); fx(ctx, 'debris', hit.point, { count: 6, color: C.iron }); }
    } else sfx(ctx, 'clang', p.pos);
    p.model?.throwAnim?.();
  },
  buildMesh: (kit) => { const g = kit.group(); const a = anchor(kit, 0.45); g.add(a); return g; } });

export const trident = W({ id: 'tide_trident', label: 'Tide Trident', kind: 'ranged', tier: 2, tags: ['spear', 'throw', 'shock', 'water'], description: 'Throw a trident; in water it crackles with shock and pierces 3 foes',
  fireRate: 1.6,
  onUse: (p, ctx, aim) => {
    const wet = inWater(ctx, p);
    ctx.combat?.fire(wet ? 'tide_trident_shock' : 'tide_trident_bolt',
      weaponShot(ctx,p,chest(p),aimDir(p,aim,new THREE.Vector3())));
    sfx(ctx, wet ? 'zap' : 'bow', p.pos); p.model?.throwAnim?.();
  },
  buildMesh: (kit) => tridentMesh(kit, T(kit)) });

export const shovel = W({ id: 'tide_shovel', label: 'Treasure Shovel', kind: 'tool', tier: 0, tags: ['dig', 'treasure', 'spade'], description: 'Bonk foes, and dig up X-marks-the-spot for buried loot',
  fireRate: 2,
  onUse: (p, ctx) => {
    let dug = false;
    for (const d of liveSet(ctx, 'tide_dig')) { if (!d.dug && d.pos.distanceTo(p.pos) < 2) { d.dig?.(ctx); dug = true; break; } }
    if (!dug) { ctx.combat?.meleeArc(p.pos, p.yaw, { range: 1.7, arcDeg: 100, hit: { kind: 'blunt', damage: 1, knock: 4 }, owner: p }); swingFx(ctx, p, 1.7, C.sand); sfx(ctx, 'swing', p.pos); }
    fx(ctx, 'dust', new THREE.Vector3(p.pos.x + Math.sin(p.yaw), p.pos.y + 0.1, p.pos.z + Math.cos(p.yaw)), { count: 6, color: C.sand });
    p.model?.throwAnim?.();
  },
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.035, 0.035, 1.0, C.darkwood, 6)); const bl = kit.blob(0.16, F.m('brass'), undefined, 1, 1.3, 0.25); bl.position.y = 0.9; g.add(bl); const hd = kit.box(0.24, 0.05, 0.05, C.darkwood); hd.position.y = -0.02; g.add(hd); return g; } });

export const netThrower = W({ id: 'tide_net_thrower', label: 'Net Thrower', kind: 'ranged', tier: 1, tags: ['net', 'snare', 'trap'], description: 'Flings a weighted net that snares foes',
  projectile: 'tide_net', fireRate: 1, ammo: 12,
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); const b = cylC(kit, 0.18, 0.12, 0.6, C.darkwood, 10); b.rotation.x = Math.PI / 2; b.position.y = 0.2; g.add(b); const n = kit.blob(0.16, C.rope, undefined, 1, 0.8, 1); n.position.set(0, 0.25, 0.3); g.add(n); const ring = cylC(kit, 0.2, 0.2, 0.05, F.m('brass'), 12); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.2, 0.3); g.add(ring); return g; } });

export const kegLauncher = W({ id: 'tide_keg_launcher', label: 'Keg Launcher', kind: 'ranged', tier: 3, tags: ['bomb', 'launcher', 'explosive'], description: 'Lobs bouncing powder kegs that go BOOM',
  projectile: 'tide_keg_bomb', fireRate: 0.8, ammo: 8, sfx: 'cannon',
  buildMesh: (kit) => { const g = kit.group(); const b = cannonBarrel(kit, 0.8, 0.16); b.position.y = 0.2; g.add(b); return g; } });

export const parrotScout = W({ id: 'tide_parrot_scout', label: 'Parrot Scout', kind: 'ranged', tier: 2, tags: ['pet', 'bird', 'homing'], description: 'Send your parrot pal to peck the nearest foe (homing)',
  projectile: 'tide_parrot', fireRate: 0.9,
  buildMesh: (kit) => parrotMesh(kit, T(kit)) });

export const spyglass = W({ id: 'tide_spyglass', label: 'Spyglass', kind: 'tool', tier: 0, tags: ['scope', 'look', 'scout'], description: 'Scout ahead: marks foes and counts treasure in sight',
  fireRate: 0.8,
  onUse: (p, ctx) => {
    const list = ctx.world?.entitiesInRadius?.(p.pos, 45, (e) => (e.isEnemy && !e.dead) || /token|doubloon|pearl|map|chest|dig/.test(e.part?.type || '')) || [];
    let foes = 0, loot = 0; const f = facing(p, _a);
    for (const e of list) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; const d = Math.hypot(dx, dz) || 1; if ((dx * f.x + dz * f.z) / d < 0.5) continue; if (e.isEnemy) { foes++; e.showAlert?.(1.2); } else loot++; fx(ctx, 'sparkle', e.pos.clone().setY(e.pos.y + 1.5), { count: 6, color: e.isEnemy ? 0xff7f6e : 0xffc94a }); }
    try { ctx.game?.toast?.(`Spyglass: ${foes} foe${foes === 1 ? '' : 's'}, ${loot} treasure${loot === 1 ? '' : 's'} ahead`); ctx.camera?.shake?.(0.05, 80); } catch (e) {}
    sfx(ctx, 'ui', p.pos);
  },
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); const segs = [[0.1, 0.25], [0.085, 0.25], [0.07, 0.25]]; segs.forEach(([r, l], i) => { const s = cylC(kit, r, r, l, i === 0 ? F.m('brass') : C.darkwood, 10); s.rotation.x = Math.PI / 2; s.position.set(0, 0.2, i * 0.22); g.add(s); }); const lens = cylC(kit, 0.1, 0.1, 0.02, 0x9ff5e0, 10, { emissive: 0x1fa6a8 }); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.2, -0.13); g.add(lens); return g; } });

export const divingHelm = W({ id: 'tide_diving_helm', label: 'Diving Helm', slot: 'back', kind: 'tool', tier: 1, tags: ['helmet', 'swim', 'underwater'], description: 'Brass helm (back slot): swim faster underwater',
  tuning: (t) => { if (t && typeof t === 'object') { if (t.swimSpeed) t.swimSpeed *= 1.4; if (t.swimStroke) t.swimStroke *= 1.2; } },
  buildMesh: (kit) => { const F = T(kit); const g = kit.group(); const h = kit.sphere(0.3, F.m('brass')); g.add(h); for (const [x, z] of [[0, 0.27], [0.27, 0], [-0.27, 0]]) { const w = cylC(kit, 0.1, 0.1, 0.06, 0x9ff5e0, 10, { emissive: 0x1fa6a8 }); w.rotation.set(Math.PI / 2, 0, Math.atan2(x, z)); w.position.set(x, 0.32, z); w.lookAt(x * 4, 0.32, z * 4); g.add(w); } const collar = kit.cyl(0.26, 0.3, 0.1, F.m('brass'), 14); g.add(collar); return g; } });

export const PROJECTILES = [cannonball, cannonballFriendly, cork, pellet, harpoon, tridentBolt, tridentShock, inkBlob, spine, thrownAnchor, waterJet, kegBomb, netShot, parrotShot, torpedo];
export const WEAPONS = [cutlass, twinCutlass, rapier, boardingAxe, oar, corkPopper, twinPoppers, blunderbuss, harpoonGrapple, anchorFlail, trident, shovel, netThrower, kegLauncher, parrotScout, spyglass, divingHelm];
