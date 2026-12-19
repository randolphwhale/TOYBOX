import {weaponShot} from '../../systems/rangedTuning.js';
// carni gear: projectiles + weapons/tools (defineWeapon). Juggling Clubs (three in the air = triple damage), Ring Toss
// (binds foes), Confetti Cannon, Balance Pole (wide sweeps + steadier footing), Squirt Daisy, Unicycle (back: fast, poor
// brakes), Winding Mallet (blunt: winds keys twice per hit), Ringmaster's Cane (grapple), Big Top Parasol (glider),
// Cork Popgun, Strongman's Dumbbell (heavy slam).
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { K, C, FR, ball, cylC, coneC, torusC, jugglePin, dumbbell, stripeCyl, stripeCone, windKey, bulb } from './models.js';
import { tellOnce } from './windup.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
function aimDir(p, aim, out = new THREE.Vector3()) {
  if (aim?.entity?.pos) { out.set(aim.entity.pos.x - p.pos.x, aim.entity.pos.y + 0.5 - (p.pos.y + 1), aim.entity.pos.z - p.pos.z); if (out.lengthSq() > 1e-4) return out.normalize(); }
  if (aim?.dir) return out.copy(aim.dir).normalize();
  return out.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
}
const centered = (kit, o, y) => { o.position.y = y; return kit.group(o); };
const glowBall = (kit, r, c, op = 1) => { const b = ball(kit, r, c, { emissive: c, emissiveIntensity: 1, transparent: op < 1, opacity: op }); b.castShadow = false; return b; };

// ============================================================ projectiles
const P = (spec) => defineProjectile({ franchise: FR, ...spec });
export const clubProj = P({ id: 'carni_club', speed: 18, radius: 0.32, life: 1.4, returns: true, spin: 16, pitch: false, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: C.white,
  buildMesh: (kit) => { const p = jugglePin(kit, 0.55, 'white', 'crimson'); p.position.y = -0.27; p.rotation.z = Math.PI / 2; return kit.group(p); } });
export const tossRing = P({ id: 'carni_toss_ring', speed: 16, radius: 0.4, life: 1.4, spin: 10, pitch: false, hit: { kind: 'magic', damage: 1, knock: 0 }, color: C.bulb,
  onImpact: (proj, info, ctx) => { const e = info?.entity; if (e?.isEnemy && !e.dead && !e.dying) { if (!e.isBoss) { e.stopT = Math.max(e.stopT || 0, 3); e.poke?.(-0.4); } fx(ctx, 'ring', e.center ? e.center() : info.point, { size: 1.2, color: C.bulb }); fx(ctx, 'sparkle', info.point, { count: 10, color: C.bulb }); sfx(ctx, 'bounce', info.point, { pitch: 1.6 }); tellOnce(ctx, 'ring', 'Ringer! Foes caught in a hoop are bound for a few seconds'); } },
  buildMesh: (kit) => { const t = torusC(kit, 0.32, 0.06, K(kit).m('bulb')); t.rotation.x = Math.PI / 2; return centered(kit, t, 0.06); } });
export const confettiShot = P({ id: 'carni_confetti_shot', speed: 26, radius: 0.16, life: 0.45, hit: { kind: 'shot', damage: 1, knock: 3 }, trail: 'confetti', color: C.crimson,
  buildMesh: (kit) => { const g = kit.group(); const cols = [C.crimson, C.bulb, C.teal, C.pink]; for (let i = 0; i < 3; i++) { const b = kit.box(0.12, 0.02, 0.08, cols[(Math.random() * 4) | 0]); b.position.set((i - 1) * 0.08, 0.1 + i * 0.03, 0); b.rotation.set(i, i * 2, 0); g.add(b); } return g; } });
export const daisyWater = P({ id: 'carni_daisy_water', speed: 20, gravity: 5, radius: 0.24, life: 0.6, pierce: 2, hit: { kind: 'water', damage: 1, element: 'water', knock: 6 }, trail: 'bubble', color: C.water,
  buildMesh: (kit) => { const b = ball(kit, 0.22, C.water, { transparent: true, opacity: 0.7 }); b.scale.z = 1.6; b.castShadow = false; return centered(kit, b, 0.22); } });
export const cork = P({ id: 'carni_cork', speed: 24, gravity: 4, radius: 0.14, life: 1.5, bounce: 1, hit: { kind: 'shot', damage: 1, knock: 6 }, color: C.wood,
  buildMesh: (kit) => { const c = cylC(kit, 0.09, 0.12, 0.2, C.sawdust, 10); c.rotation.x = Math.PI / 2; return centered(kit, c, 0.12); } });
export const elephantSpray = P({ id: 'carni_trunk_spray', speed: 18, gravity: 4, radius: 0.35, life: 0.8, pierce: 4, hit: { kind: 'water', damage: 1, element: 'water', knock: 9 }, trail: 'bubble', color: C.water,
  buildMesh: (kit) => { const b = ball(kit, 0.32, C.water, { transparent: true, opacity: 0.65 }); b.scale.z = 1.8; b.castShadow = false; return centered(kit, b, 0.32); } });
export const PROJECTILES = [clubProj, tossRing, confettiShot, daisyWater, cork, elephantSpray];

// ============================================================ weapon models (melee along +Y, ranged barrel along +Z)
function clubsMesh(kit) { const g = kit.group(); for (let i = 0; i < 3; i++) { const p = jugglePin(kit, 0.5, 'white', ['crimson', 'teal', 'bulb'][i]); p.position.set((i - 1) * 0.1, 0, 0); p.rotation.z = (i - 1) * 0.25; g.add(p); } return g; }
function ringsMesh(kit) { const F = K(kit); const g = kit.group(); for (let i = 0; i < 3; i++) { const t = torusC(kit, 0.22, 0.04, F.m(['bulb', 'crimson', 'teal'][i])); t.position.set(0, 0.2, 0.1 + i * 0.05); g.add(t); } return g; }
function cannonMesh(kit) { const F = K(kit); const g = kit.group(); const b = stripeCyl(kit, 0.12, 0.16, 0.6, 8, 'crimson', 'cream', 2); b.rotation.x = Math.PI / 2; b.position.set(0, 0.15, 0.0); g.add(b); const m = cylC(kit, 0.18, 0.18, 0.06, F.m('brass'), 12); m.rotation.x = Math.PI / 2; m.position.set(0, 0.15, 0.6); g.add(m); const grip = F.panel(0.1, 0.22, 0.12, 'wood', 0.03); grip.position.set(0, -0.12, -0.05); g.add(grip); const st = kit.star(0.08, 0.02, F.m('bulb')); st.position.set(0, 0.28, 0.25); g.add(st); return g; }
function poleMesh(kit) { const F = K(kit); const g = kit.group(); const p = stripeCyl(kit, 0.035, 0.035, 2.2, 6, 'crimson', 'cream', 2); p.position.y = -0.9; g.add(p); for (const y of [-0.9, 1.3]) { const b = ball(kit, 0.09, F.m('brass')); b.position.y = y; g.add(b); } return g; }
function daisyMesh(kit) { const F = K(kit); const g = kit.group(); const stem = cylC(kit, 0.03, 0.03, 0.35, F.m('grass'), 6); stem.rotation.x = Math.PI / 2; stem.position.set(0, 0.1, 0.05); g.add(stem); const c = cylC(kit, 0.07, 0.07, 0.04, F.m('bulb'), 10); c.rotation.x = Math.PI / 2; c.position.set(0, 0.1, 0.25); g.add(c); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const pt = kit.blob(0.05, F.m('white'), undefined, 1, 2, 0.4); pt.position.set(Math.cos(a) * 0.1, 0.05 + Math.sin(a) * 0.1, 0.25); pt.rotation.z = a - Math.PI / 2; g.add(pt); } const bulbM = ball(kit, 0.09, F.m('pink')); bulbM.position.set(0, -0.05, -0.1); g.add(bulbM); return g; }
function unicycleMesh(kit) { const F = K(kit); const g = kit.group(); const w = torusC(kit, 0.28, 0.05, F.m('ink')); w.rotation.y = Math.PI / 2; w.position.set(0, -0.8, -0.15); g.add(w); const post = kit.cyl(0.025, 0.025, 0.5, F.m('brass'), 6); post.position.set(0, -0.8, -0.15); g.add(post); const seat = F.panel(0.2, 0.06, 0.28, 'crimson', 0.03); seat.position.set(0, -0.3, -0.15); g.add(seat); return g; }
function malletMesh(kit) { const F = K(kit); const g = kit.group(); g.add(kit.cyl(0.04, 0.045, 0.9, F.m('wood'), 8)); const h = cylC(kit, 0.17, 0.17, 0.45, F.m('crimson'), 12); h.rotation.z = Math.PI / 2; h.position.y = 0.95; g.add(h); for (const sx of [-1, 1]) { const c = cylC(kit, 0.18, 0.18, 0.05, F.m('brass'), 12); c.rotation.z = Math.PI / 2; c.position.set(sx * 0.22, 0.95, 0); g.add(c); } const k = windKey(kit, 0.4); k.rotation.x = -Math.PI / 2; k.position.set(0, 1.12, 0); g.add(k); return g; }
function caneMesh(kit) { const F = K(kit); const g = kit.group(); const s = stripeCyl(kit, 0.03, 0.03, 0.9, 6, 'crimson', 'cream', 2); s.rotation.x = Math.PI / 2; s.position.set(0, 0.05, -0.2); g.add(s); const hook = torusC(kit, 0.1, 0.03, F.m('gold'), undefined, 10, Math.PI); hook.rotation.y = Math.PI / 2; hook.position.set(0, 0.15, 0.7); g.add(hook); return g; }
function parasolMesh(kit) { const F = K(kit); const g = kit.group(); const s = kit.cyl(0.02, 0.02, 1.0, F.m('wood'), 6); s.position.y = -0.2; g.add(s); const top = stripeCone(kit, 0.75, 0.35, 8, 'crimson', 'cream'); top.position.y = 0.75; g.add(top); const t = ball(kit, 0.05, F.m('gold')); t.position.y = 1.12; g.add(t); return g; }
function popgunMesh(kit) { const F = K(kit); const g = kit.group(); const b = cylC(kit, 0.05, 0.05, 0.5, F.m('teal'), 10); b.rotation.x = Math.PI / 2; b.position.set(0, 0.12, 0.15); g.add(b); const body = F.panel(0.12, 0.16, 0.3, 'brass', 0.04); body.position.set(0, 0.04, -0.1); g.add(body); const grip = F.panel(0.09, 0.2, 0.1, 'wood', 0.03); grip.position.set(0, -0.15, -0.15); g.add(grip); const c = cylC(kit, 0.06, 0.07, 0.08, F.m('sawdust'), 8); c.rotation.x = Math.PI / 2; c.position.set(0, 0.12, 0.43); g.add(c); return g; }
function dumbbellMesh(kit) { const g = kit.group(); const d = dumbbell(kit, 0.7, 0.2); d.rotation.z = Math.PI / 2; d.position.y = 0.4; g.add(d); return g; }

// ============================================================ weapons
const W = (spec) => defineWeapon({ franchise: FR, ...spec });
export const jugglingClubs = W({ id: 'carni_juggling_clubs', family: 'returners', archetype: 'yodisc', traits: ['returning'], label: 'Juggling Clubs', kind: 'ranged', tier: 1, tags: ['juggle', 'throw', 'boomerang', 'blunt'], description: 'Throw clubs that loop back to you. Keep THREE in the air at once and every club does triple damage!',
  fireRate: 5,
  onUse: (p, ctx, aim) => {
    const S = ctx._carniClubs || (ctx._carniClubs = new Set()); for (const e of S) if (!e || e.alive === false) S.delete(e);
    if (S.size >= 3) { sfx(ctx, 'empty', p.pos, { pitch: 1.4 }); return; }
    const e = ctx.combat?.fire('carni_club',weaponShot(ctx,p,chest(p,_b),aimDir(p,aim,_a).clone()));
    if (!e) return;
    e.jugglePower=e.damageMul??1;S.add(e);
    sfx(ctx, 'swing', p.pos, { pitch: 1.3 + S.size * 0.15 });
    if (S.size === 3) { for (const c of S) c.damageMul = 3*c.jugglePower; fx(ctx, 'sparkle', chest(p), { count: 16, color: C.bulb }); sfx(ctx, 'cheer', p.pos, { pitch: 1.4, volume: 0.6 }); tellOnce(ctx, 'juggle', 'Triple juggle! All three clubs hit for TRIPLE damage'); }
    p.model?.throwAnim?.();
  },
  buildMesh: (kit) => clubsMesh(kit) });
export const ringToss = W({ id: 'carni_ring_toss', family: 'returners', archetype: 'chakram', traits: ['jolting'], label: 'Ring Toss Hoops', kind: 'ranged', tier: 1, tags: ['ring', 'bind', 'stun', 'throw'], description: 'Toss a brass hoop: a ringer BINDS a foe in place for 3 seconds (bosses only get dizzy)',
  projectile: 'carni_toss_ring', fireRate: 1.6, ammo: 30, sfx: 'swing', buildMesh: (kit) => ringsMesh(kit) });
export const confettiCannon = W({ id: 'carni_confetti_cannon', family: 'blasters', archetype: 'scatter', traits: ['splitting'], label: 'Confetti Blaster', kind: 'ranged', tier: 2, tags: ['shotgun', 'confetti', 'spread', 'party'], description: 'Hand cannon that blasts a short-range fan of confetti pellets (great point-blank)',
  projectile: 'carni_confetti_shot', fireRate: 1.3, pellets: 7, spread: 22, ammo: 40, recoil: 3, sfx: 'cannon', buildMesh: (kit) => cannonMesh(kit) });
export const balancePole = W({ id: 'carni_balance_pole', family: 'polearms', archetype: 'vaulter', traits: ['reach'], label: 'Balance Pole', kind: 'melee', tier: 0, tags: ['pole', 'sweep', 'wide', 'acrobat', 'blunt'], description: 'Tightrope walker\'s pole: huge sweeping swings, and while held you get steadier air control on wires and beams',
  combo: [{ time: 0.42, active: [0.1, 0.25], range: 2.8, arcDeg: 220, damage: 1, hit: 'blunt', knock: 7, anim: 'spin' }, { time: 0.5, active: [0.12, 0.3], range: 3.0, arcDeg: 300, damage: 2, hit: 'blunt', knock: 10, anim: 'spin' }],
  tuning: (t) => { t.airAccel *= 1.35; t.airDecel *= 1.6; t.turnRate *= 1.15; },
  buildMesh: (kit) => poleMesh(kit) });
export const squirtDaisy = W({ id: 'carni_squirt_daisy', family: 'streams', archetype: 'hose', traits: ['crowdpleaser'], label: 'Squirt Daisy', kind: 'ranged', tier: 0, tags: ['water', 'squirt', 'flower', 'prank'], description: 'The oldest clown trick: a lapel flower that sprays a stream of water (pushes foes, douses lions)',
  projectile: 'carni_daisy_water', fireRate: 8, auto: true, spread: 3, ammo: 150, sfx: 'splash', buildMesh: (kit) => daisyMesh(kit) });
export const unicycle = W({ id: 'carni_unicycle', family: 'rig', traits: [], label: 'Unicycle', slot: 'back', kind: 'tool', tier: 1, tags: ['unicycle', 'speed', 'back', 'movement'], description: 'Back slot: pedal along much faster... with famously poor brakes (you slide when you stop or turn)',
  tuning: (t) => { t.runSpeed *= 1.4; t.groundDecel *= 0.25; t.skidAccel *= 0.4; t.groundAccel *= 0.7; t.turnRate *= 0.75; },
  buildMesh: (kit) => unicycleMesh(kit) });
export const windingMallet = W({ id: 'carni_winding_mallet', family: 'bats', archetype: 'mallet', traits: ['gust'], label: 'Winding Mallet', kind: 'melee', tier: 1, tags: ['mallet', 'hammer', 'blunt', 'windup'], description: 'Big carnival mallet. Whack a wind-up key with it and it winds TWICE per hit. Rings the High Striker, too',
  combo: [{ time: 0.45, active: [0.12, 0.26], range: 2.0, arcDeg: 120, damage: 2, hit: 'blunt', knock: 8, anim: 'chop' }, { time: 0.6, active: [0.16, 0.34], range: 2.2, arcDeg: 160, damage: 3, hit: 'blunt', knock: 11, anim: 'chop', lunge: 2 }],
  buildMesh: (kit) => malletMesh(kit) });
export const ringmasterCane = W({ id: 'carni_ringmaster_cane', family: 'flails', archetype: 'anchor', traits: ['crowdpleaser'], label: 'Ringmaster\'s Cane', tool: 'grapple', kind: 'tool', tier: 2, tags: ['grapple', 'hook', 'cane', 'travel'], description: 'Hook-handled cane: aim and hook onto ledges and poles to swing yourself over', range: 14,
  buildMesh: (kit) => caneMesh(kit) });
export const parasol = W({ id: 'carni_big_top_parasol', family: 'rig', traits: [], label: 'Big Top Parasol', slot: 'back', tool: 'glider', kind: 'tool', tier: 1, tags: ['glider', 'umbrella', 'back', 'float'], description: 'Back slot: hold jump in the air to float down under a striped parasol', glideFall: 2.2,
  buildMesh: (kit) => parasolMesh(kit) });
export const popgun = W({ id: 'carni_cork_popgun', family: 'blasters', archetype: 'popper', traits: ['heavyhand'], label: 'Cork Popgun', kind: 'ranged', tier: 0, tags: ['gun', 'cork', 'bounce', 'gallery'], description: 'Shooting-gallery popgun: corks bounce once off walls. Perfect for tin ducks',
  projectile: 'carni_cork', fireRate: 3, ammo: Infinity, sfx: 'shoot', buildMesh: (kit) => popgunMesh(kit) });
export const strongDumbbell = W({ id: 'carni_strongman_dumbbell', family: 'greats', archetype: 'pillar', traits: ['rhythm'], label: 'Strongman\'s Dumbbell', kind: 'melee', tier: 2, tags: ['heavy', 'crush', 'slam', 'blunt'], description: 'Slow, heavy swings. Hold attack and release for a ground SLAM that crushes everything around you',
  combo: [{ time: 0.6, active: [0.18, 0.34], range: 2.0, arcDeg: 140, damage: 3, hit: 'blunt', knock: 12, anim: 'chop' }],
  heavy: { time: 0.7, active: [0.2, 0.36], range: 3.2, arcDeg: 360, damage: 4, hit: 'crush', knock: 14, anim: 'spin', charge: 0.6 },
  buildMesh: (kit) => dumbbellMesh(kit) });
export const WEAPONS = [jugglingClubs, ringToss, confettiCannon, balancePole, squirtDaisy, unicycle, windingMallet, ringmasterCane, parasol, popgun, strongDumbbell];
