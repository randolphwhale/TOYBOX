// fern gear: Stone Age weapons & tools (defineWeapon / defineProjectile). Held models: grip at origin, business end +Y
// (ranged: barrel / tip toward +Z). Bone Club, Stone Spear (throw, charge), Flint Axe, Boomerang, Blowpipe (sleep darts),
// Vine Whip (grapple), Leaf Glider (back), Roar Horn (Pecking Order roar), Tar Bombs, Bola Vines (entangle), Flint & Tinder,
// Sabre Claws, Shell Shield, Sling-Egg (hatchling helpers).
import * as THREE from 'three';
import {rodBetween} from '../../gfx/gearMesh.js';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { FERN, F_, hornZ, frond } from './models.js';
import { roar, playerRank, fernState, now } from './pecking.js';

const _v = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
// Wave 4 re-home: every weapon declares its combat family / archetype / signature traits (systems/weapons.js weaponInfo)
const HOME = {
  fern_blowpipe: ['blasters', 'popper', ['wetwork']], fern_bola_vines: ['trappers', 'bola', ['reach']], fern_bone_club: ['bats', 'slugger', ['returning']],
  fern_boomerang: ['returners', 'boomerang', ['twin']], fern_flint_axe: ['greats', 'cleaver', ['lumber']], fern_flint_tinder: ['streams', 'torch', ['gust']],
  fern_leaf_glider: ['rig', null, []], fern_roar_horn: ['instruments', 'horn', ['rhythm']], fern_sabre_claws: ['twins', 'fangs', ['reach']],
  fern_shell_shield: ['shields', 'discshield', ['conductor']], fern_sling_egg: ['lobbers', 'seedpod', ['heavyhand']], fern_stone_spear: ['polearms', 'trident', ['featherstep']],
  fern_tar_bombs: ['lobbers', 'cluster', ['chain']], fern_vine_whip: ['flails', 'lash', ['reach']],
};
const home = (id) => { const h = HOME[id]; return h ? { family: h[0], ...(h[1] ? { archetype: h[1] } : {}), traits: h[2] } : {}; };
const W = (o) => defineWeapon({ franchise: 'fern', ...home(o.id), tags: ['fern', 'stone age', ...(o.tags || [])], ...o });
const stun = (e, t) => { if (!e || e.dead || e.dying || e.isProp) return; if (typeof e.stun === 'function') e.stun(t); else if (typeof e.freeze === 'function') e.freeze(Math.min(2, t)); };

// ------------------------------------------------------------------ projectiles
export const spearProj = defineProjectile({ id: 'fern_spear_throw', franchise: 'fern', label: 'Thrown Spear', speed: 26, gravity: 10, radius: 0.14, life: 3, pierce: 1, stick: true, hit: { kind: 'pierce', damage: 2, knock: 6 }, color: FERN.bone,
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.035, 0.035, 1.3, FERN.mud, 6); s.rotation.x = Math.PI / 2; s.position.y = 0.14; g.add(s); const h = hornZ(kit, 0.07, 0.26, FERN.stone); h.position.set(0, 0.14, 0.72); g.add(h); const w = kit.cyl(0.045, 0.045, 0.1, FERN.clay, 6); w.rotation.x = Math.PI / 2; w.position.set(0, 0.14, 0.58); g.add(w); return g; } });
export const boomerangProj = defineProjectile({ id: 'fern_boomerang_spin', franchise: 'fern', label: 'Boomerang', speed: 19, gravity: 0, radius: 0.3, life: 3.2, returns: true, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: FERN.clay, trail: 'leaf',
  buildMesh: (kit) => { const g = kit.group(); const sp = kit.group(); sp.name = 'spin'; sp.position.y = 0.3; for (const s of [-1, 1]) { const a = kit.roundedBox(0.42, 0.05, 0.11, 0.03, FERN.clay); a.position.set(s * 0.15, 0, s * 0.08); a.rotation.y = s * 0.6; sp.add(a); } const c = kit.cyl(0.06, 0.06, 0.06, FERN.bone, 8); sp.add(c); g.add(sp); return g; } });
export const blowDart = defineProjectile({ id: 'fern_sleep_dart', franchise: 'fern', label: 'Sleep Dart', speed: 34, gravity: 2, radius: 0.08, life: 1.4, hit: { kind: 'pierce', damage: 1 }, color: 0x9ad94a, trail: 'trail',
  onImpact: (proj, h) => { if (h?.entity && proj.fromPlayer) stun(h.entity, 3); },
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.02, 0.02, 0.35, FERN.bone, 5); s.rotation.x = Math.PI / 2; s.position.y = 0.08; g.add(s); const f = kit.cone(0.05, 0.1, FERN.berry, 6); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.08, -0.18); g.add(f); return g; } });
export const tarBombProj = defineProjectile({ id: 'fern_tar_bomb', franchise: 'fern', label: 'Tar Bomb', speed: 15, gravity: 20, radius: 0.24, life: 4, splash: 1.4, hit: { kind: 'blunt', damage: 1 }, color: FERN.tar,
  onImpact: (proj, h, ctx) => { if (proj._splat) return; proj._splat = true; const p = h?.point || proj.pos; safe(() => ctx.spawn('fern_tar_puddle', { pos: [p.x, p.y + 0.02, p.z] })); safe(() => ctx.particles.burst('splash', proj.pos.clone(), { count: 12, color: FERN.tar })); },
  buildMesh: (kit) => { const g = kit.group(); const p = kit.blob(0.24, FERN.clay, undefined, 1, 0.9, 1); p.position.y = 0.02; g.add(p); const t = kit.sphere(0.1, FERN.tar); t.position.y = 0.42; g.add(t); return g; } });
export const bolaProj = defineProjectile({ id: 'fern_bola', franchise: 'fern', label: 'Bola Vines', speed: 21, gravity: 9, radius: 0.32, life: 2, hit: { kind: 'blunt', damage: 1 }, color: FERN.jungle,
  onImpact: (proj, h, ctx) => { const e = h?.entity; if (e && proj.fromPlayer) { stun(e, 3.5); safe(() => ctx.particles.burst('leaf', e.pos.clone().setY(e.pos.y + 0.6), { count: 14 })); if (e.body) { e.body.vel.x *= 0.1; e.body.vel.z *= 0.1; } } },
  buildMesh: (kit) => { const g = kit.group(); const sp = kit.group(); sp.name = 'spin'; sp.position.y = 0.32; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const st = kit.sphere(0.09, FERN.stone); st.position.set(Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26); sp.add(st); const v = kit.cyl(0.015, 0.015, 0.26, FERN.jungle, 4); v.rotation.z = Math.PI / 2; v.rotation.y = a + Math.PI / 2; v.position.set(Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13); sp.add(v); } g.add(sp); return g; } });
export const sparkProj = defineProjectile({ id: 'fern_tinder_spark', franchise: 'fern', label: 'Tinder Spark', speed: 14, gravity: 4, radius: 0.2, life: 0.55, pierce: 2, hit: { kind: 'fire', damage: 1, element: 'fire' }, color: 0xff7a1a, trail: 'ember' });
export const eggProj = defineProjectile({ id: 'fern_sling_egg_shot', franchise: 'fern', label: 'Sling Egg', speed: 15, gravity: 18, radius: 0.2, life: 3, hit: { kind: 'blunt', damage: 1 }, color: 0xf6efd8,
  onImpact: (proj, h, ctx) => {
    if (proj._hatched) return; proj._hatched = true;
    const p = proj.pos; const pals = (ctx.entities || []).filter((e) => e._fernHatchling && !e.dead && e.alive !== false);
    if (pals.length >= 3) pals[0].die?.('poof');
    const e = safe(() => ctx.spawn('fern_compy', { pos: [p.x, p.y + 0.3, p.z], props: { tamed: true } }));
    if (e) { e._fernHatchling = true; safe(() => e.makeTame?.(true)); }
    safe(() => ctx.particles.burst('sparkle', p.clone(), { count: 12, color: 0xfff6d0 })); safe(() => ctx.audio.play('pickup', { pos: p }));
  },
  buildMesh: (kit) => { const g = kit.group(); const e = kit.blob(0.2, 0xf6efd8, undefined, 0.85, 1.2, 0.85); e.position.y = 0.02; g.add(e); const s = kit.sphere(0.05, FERN.jungle); s.position.set(0.12, 0.25, 0.1); g.add(s); return g; } });

// ------------------------------------------------------------------ meshes
const shaft = (kit, len, c = FERN.mud, r = 0.035) => kit.cyl(r, r * 0.9, len, c, 7);
function clubMesh(kit) { const g = kit.group(shaft(kit, 0.71, FERN.bone, 0.045)); const knob = kit.blob(0.17, FERN.bone, undefined, 1, 1.4, 1); knob.position.y = 0.62; g.add(knob); for (const sx of [-1, 1]) { const k = kit.sphere(0.09, 0xe6dcc4); k.position.set(sx * 0.1, 0.92, 0); g.add(k); } const wrap = kit.cyl(0.055, 0.055, 0.14, FERN.clay, 7); wrap.position.y = 0.06; g.add(wrap); return g; }
function spearMesh(kit) { const g = kit.group(); const s = shaft(kit, 1.35); s.position.y = -0.25; g.add(s); const h = kit.cone(0.08, 0.28, FERN.stone, 4); h.position.y = 1.1; g.add(h); const w = kit.cyl(0.05, 0.05, 0.1, FERN.clay, 6); w.position.y = 1.05; g.add(w); const f = kit.blob(0.06, FERN.berry, undefined, 0.4, 1.4, 0.4); f.position.set(0.06, 0.95, 0); g.add(f); return g; }
function axeMesh(kit) { const g = kit.group(shaft(kit, 0.75)); const head = kit.wedge(0.08, 0.3, 0.34, FERN.stoneDark); head.rotation.y = Math.PI / 2; head.position.set(0.12, 0.52, 0); g.add(head); const edge = kit.box(0.04, 0.32, 0.06, 0xdedad0); edge.position.set(0.3, 0.53, 0); g.add(edge); const tie = kit.cyl(0.05, 0.05, 0.12, FERN.clay, 6); tie.position.y = 0.66; g.add(tie); return g; }
function boomMesh(kit) {
  const g=kit.group();
  for(const side of [-1,1]){
    const arm=kit.roundedBox(.104,.424,.053,.021,FERN.clay);
    arm.position.set(.016*side,.012,0);arm.rotation.z=-side*.79;
    for(const [along,color,width] of [[.259,FERN.bone,.025],[.301,FERN.jungle,.054]]){
      const band=kit.box(.109,width,.059,color);band.position.y=along;arm.add(band);
    }
    g.add(arm);
  }
  const stud=kit.cyl(.057,.057,.07,FERN.bone,9);
  stud.rotation.x=Math.PI/2;stud.position.set(0,.048,-.035);g.add(stud);
  return g;
}
function pipeMesh(kit) { const g = kit.group(); const p = kit.cyl(0.04, 0.035, 0.9, FERN.leaf, 8); p.rotation.x = Math.PI / 2; p.position.z = -0.105; g.add(p); for (const z of [0.05, 0.35, 0.65]) { const r = kit.cyl(0.048, 0.048, 0.04, FERN.dark, 8); r.rotation.x = Math.PI / 2; r.position.z = z; g.add(r); } const m = kit.cyl(0.06, 0.04, 0.08, FERN.bone, 8); m.rotation.x = Math.PI / 2; m.position.z = -0.15; g.add(m); return g; }
function whipMesh(kit) { const g = kit.group(); const h = kit.cyl(0.04, 0.04, 0.3, FERN.mud, 6); h.rotation.x = Math.PI / 2; g.add(h); for (let i = 0; i < 5; i++) { const s = kit.cyl(0.025, 0.025, 0.2, FERN.jungle, 5); s.rotation.x = Math.PI / 2 + Math.sin(i) * 0.3; s.position.set(0, Math.sin(i * 1.3) * 0.04, 0.22 + i * 0.17); g.add(s); } const lf = kit.blob(0.06, FERN.leaf, undefined, 1, 0.3, 1.8); lf.position.z = 1.08; g.add(lf); return g; }
function gliderMesh(kit) { const g = kit.group(); const bar = kit.cyl(0.03, 0.03, 1.6, FERN.mud, 6); bar.rotation.z = Math.PI / 2; bar.position.set(0.8, 0.4, 0); g.add(bar); for (const s of [-1, 1]) { const l = kit.blob(0.32, FERN.leaf, undefined, 1.9, 0.12, 1.2); l.position.set(s * 0.55, 0.45, -0.05); l.rotation.z = s * 0.12; g.add(l); const vein = kit.box(0.9, 0.02, 0.03, FERN.dark); vein.position.set(s * 0.55, 0.5, -0.05); g.add(vein); } const c = kit.blob(0.2, FERN.jungle, undefined, 1, 0.3, 1.4); c.position.set(0, 0.48, 0.05); g.add(c); return g; }
function hornMesh(kit) { const g = kit.group(); for (let i = 0; i < 4; i++) { const s = kit.cyl(0.05 + i * 0.03, 0.04 + i * 0.03, 0.16, i % 2 ? FERN.bone : 0xe6dcc4, 8); s.position.set(i * 0.03, 0.08 + i * 0.15, 0); s.rotation.z = -0.15 * i; g.add(s); } const bell = kit.cyl(0.2, 0.13, 0.14, FERN.bone, 10); bell.position.set(0.14, 0.64, 0); bell.rotation.z = -0.5; g.add(bell); const st = kit.box(0.05, 0.2, 0.05, FERN.clay); st.position.set(0.02, 0.35, 0.09); g.add(st); return g; }
function potMesh(kit) { const g = kit.group(); const p = kit.blob(0.16, FERN.clay, undefined, 1, 0.9, 1); p.position.z = 0.1; g.add(p); const t = kit.sphere(0.07, FERN.tar); t.position.set(0, 0.26, 0.1); g.add(t); return g; }
function bolaMesh(kit) { const g = kit.group(); for (let i = 0; i < 3; i++) { const st = kit.sphere(0.08, FERN.stone); st.position.set(-0.1 + i * 0.1, 0.1 + (i % 2) * 0.12, 0.15 + i * 0.05); g.add(st,rodBetween(kit,[0,.05,0],[st.position.x,st.position.y+.08,st.position.z],.016,FERN.jungle,5)); } return g; }
function tinderMesh(kit) { const g = kit.group(); const f = kit.roundedBox(0.1, 0.08, 0.16, 0.03, FERN.stoneDark); f.position.z = 0.05; g.add(f); const s = kit.box(0.08, 0.06, 0.1, 0xdedad0); s.position.set(0, 0.05, 0.13); g.add(s); const fl = kit.cone(0.05, 0.14, FERN.lava, 6, { emissive: FERN.lava }); fl.position.set(0, 0.10, 0.15); g.add(fl); return g; }
function clawMesh(kit) { const g = kit.group(); const p = kit.roundedBox(0.16, 0.14, 0.12, 0.05, 0xe8c070); g.add(p); for (let i = -1; i <= 1; i++) { const c = kit.cone(0.025, 0.26, FERN.bone, 5); c.position.set(i * 0.05, 0.10, 0.023); c.rotation.x = -0.2; g.add(c); } return g; }
function shellMesh(kit) { const g = kit.group(); const s = kit.blob(0.34, FERN.moss, undefined, 1, 1.2, 0.45); s.position.set(0, -0.052, 0.12); g.add(s); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const st = kit.cone(0.05, 0.12, FERN.bone, 5); st.rotation.x = Math.PI / 2; st.position.set(Math.sin(a) * 0.18, 0.36 + Math.cos(a) * 0.22, 0.219); g.add(st); } const r = kit.torus(0.3, 0.03, FERN.clay); r.scale.set(1, 1.22, 1); r.position.set(0, -.046, .16); g.add(r); return g; }
function slingMesh(kit) { const g = kit.group(); const h = kit.cyl(0.035, 0.035, 0.3, FERN.mud, 6); g.add(h); for (const s of [-1, 1]) { const a = kit.cyl(0.03, 0.025, 0.25, FERN.mud, 6); a.position.set(s * 0.024, 0.26, 0); a.rotation.z = -s * 0.4; g.add(a,rodBetween(kit,[s*.116,.477,0],[0,.435,-.082],.017,FERN.jungle)); } const e = kit.blob(0.09, 0xf6efd8, undefined, 0.85, 1.2, 0.85); e.position.set(0, 0.382, -0.08); g.add(e); return g; }

// ------------------------------------------------------------------ weapons
export const boneClub = W({ id: 'fern_bone_club', label: 'Bone Club', kind: 'melee', tier: 0, color: FERN.bone, tags: ['club', 'blunt'],
  description: 'Big fossil femur: BONK! Three-hit combo, the last one sends critters flying.',
  combo: [{ time: 0.36, range: 1.8, damage: 1, hit: 'blunt', anim: 'slashR', knock: 6 }, { time: 0.36, range: 1.8, damage: 1, hit: 'blunt', anim: 'slashL', knock: 6 }, { time: 0.55, range: 2.0, damage: 2, hit: 'blunt', anim: 'chop', knock: 12 }],
  heavy: { charge: 0.5, time: 0.6, range: 2.2, arcDeg: 200, damage: 3, hit: 'blunt', anim: 'spin', knock: 14 }, buildMesh: clubMesh });
export const stoneSpear = W({ id: 'fern_stone_spear', label: 'Stone Spear', kind: 'ranged', tier: 0, color: FERN.stone, projectile: 'fern_spear_throw', fireRate: 1.4, charge: 0.8, tags: ['spear', 'throw', 'pierce'],
  description: 'Hold attack to wind up, release to hurl a flint spear that pierces through two foes.', muzzle: [0, 0, 1.1], buildMesh: (kit) => { const g = spearMesh(kit); g.rotation.x = Math.PI / 2; return kit.group(g); } });
export const flintAxe = W({ id: 'fern_flint_axe', label: 'Flint Axe', kind: 'melee', tier: 1, color: 0xdedad0, tags: ['axe', 'slash', 'chop'],
  description: 'Knapped flint axe: quick chops, cuts rope bridges and vines. Hold for an overhead cleave.',
  combo: [{ time: 0.32, range: 1.7, damage: 1, hit: 'slash', anim: 'slashR' }, { time: 0.32, range: 1.7, damage: 1, hit: 'slash', anim: 'slashL' }, { time: 0.5, range: 1.9, damage: 2, hit: 'slash', anim: 'chop', knock: 9 }],
  heavy: { charge: 0.45, time: 0.55, range: 2.1, arcDeg: 80, damage: 3, hit: 'slash', anim: 'chop', knock: 10 }, buildMesh: axeMesh });
export const boomerang = W({ id: 'fern_boomerang', label: 'Jungle Boomerang', kind: 'ranged', tier: 0, color: FERN.clay, projectile: 'fern_boomerang_spin', fireRate: 2, maxActive: 1, tags: ['throw', 'returns'],
  description: 'Throw it, it whirls out and comes back, bonking everything on the way (both ways!).', buildMesh: boomMesh });
export const blowpipe = W({ id: 'fern_blowpipe', label: 'Blowpipe', kind: 'ranged', tier: 1, color: 0x9ad94a, projectile: 'fern_sleep_dart', fireRate: 3, ammo: 30, tags: ['dart', 'sleep'],
  description: 'Reed blowpipe with sleepy darts: hit creatures doze off for 3 seconds (stomp them!).', buildMesh: pipeMesh });
export const vineWhip = W({ id: 'fern_vine_whip', label: 'Vine Whip', kind: 'tool', tool: 'grapple', range: 16, tier: 1, color: FERN.jungle, tags: ['grapple', 'whip', 'vine'],
  description: 'Lash a vine onto any surface within 16 m and swing yourself there. Jump to let go with a fling.', buildMesh: whipMesh });
export const leafGlider = W({ id: 'fern_leaf_glider', label: 'Leaf Glider', slot: 'back', tool: 'glider', glideFall: 1.3, tier: 0, color: FERN.leaf, tags: ['glide', 'back', 'leaf'],
  description: 'Two giant leaves on a stick (back slot): hold jump while falling to drift gently down.', buildMesh: gliderMesh });
export const roarHorn = W({ id: 'fern_roar_horn', label: 'Roar Horn', kind: 'tool', tier: 0, color: FERN.amber, fireRate: 0.5, tags: ['roar', 'horn', 'pecking order'],
  description: 'Blow it to ROAR like a big dino (rank 3): smaller creatures run away, bigger ones get mad. Pecking Order!',
  onUse: (p, ctx) => {
    const rank = Math.min(5, playerRank(ctx) + 2);
    const n = roar(ctx, p.pos, rank, 11, { owner: p, color: FERN.amber, pitch: 1.1 });
    safe(() => ctx.game.toast(n ? `ROAAAR! ${n} creature${n > 1 ? 's' : ''} flee!` : 'ROAAAR!'));
    safe(() => p.model?.castAnim?.());
  },
  buildMesh: hornMesh });
export const tarBombs = W({ id: 'fern_tar_bombs', label: 'Tar Bombs', kind: 'ranged', tier: 1, color: FERN.tar, projectile: 'fern_tar_bomb', fireRate: 1.5, ammo: 12, tags: ['bomb', 'tar', 'slow'],
  description: 'Lob clay pots of tar: they splat sticky puddles that slow everyone down.', buildMesh: potMesh });
export const bolaVines = W({ id: 'fern_bola_vines', label: 'Bola Vines', kind: 'ranged', tier: 1, color: FERN.jungle, projectile: 'fern_bola', fireRate: 1.2, ammo: 15, tags: ['bola', 'entangle'],
  description: 'Whirling stones on vines: tangles a creature up for a few seconds.', buildMesh: bolaMesh });
export const flintTinder = W({ id: 'fern_flint_tinder', label: 'Flint & Tinder', kind: 'ranged', tier: 2, color: 0xff7a1a, projectile: 'fern_tinder_spark', fireRate: 8, auto: true, spread: 10, ammo: 120, tags: ['fire', 'spark'],
  description: 'Strike sparks into a short gout of flame (hold attack). Burns rope bridges, amber and ice.', buildMesh: tinderMesh });
export const sabreClaws = W({ id: 'fern_sabre_claws', label: 'Sabre Claws', kind: 'melee', tier: 2, color: 0xe8c070, tags: ['claws', 'slash', 'fast'],
  description: 'Sabre-tooth claw gloves: lightning swipes, and the third lunges you forward.',
  combo: [{ time: 0.2, range: 1.4, arcDeg: 90, damage: 1, hit: 'slash', anim: 'slashR', lunge: 2 }, { time: 0.2, range: 1.4, arcDeg: 90, damage: 1, hit: 'slash', anim: 'slashL', lunge: 2 }, { time: 0.4, range: 1.7, arcDeg: 100, damage: 2, hit: 'slash', anim: 'thrust', lunge: 6, knock: 8 }],
  buildMesh: clawMesh });
export const shellShield = W({ id: 'fern_shell_shield', label: 'Shell Shield', kind: 'tool', tool: 'shield', tier: 1, color: FERN.moss, tags: ['shield', 'block', 'shell'],
  description: 'Tortoise-shell shield: hold aim to block hits and bounce spit back. Attack to shell-bash.', buildMesh: shellMesh });
export const slingEgg = W({ id: 'fern_sling_egg', label: 'Sling-Egg', kind: 'ranged', tier: 2, color: 0xf6efd8, projectile: 'fern_sling_egg_shot', fireRate: 0.8, ammo: 6, tags: ['egg', 'summon', 'pal'],
  description: 'Sling a dino egg: it hatches a chirpy Compy pal that fights for you (up to 3).', buildMesh: slingMesh });

export const PROJECTILES = [spearProj, boomerangProj, blowDart, tarBombProj, bolaProj, sparkProj, eggProj];
export const WEAPONS = [boneClub, stoneSpear, flintAxe, boomerang, blowpipe, vineWhip, leafGlider, roarHorn, tarBombs, bolaVines, flintTinder, sabreClaws, shellShield, slingEgg];
export const GEAR_DEFS = [...PROJECTILES, ...WEAPONS].filter(Boolean);
