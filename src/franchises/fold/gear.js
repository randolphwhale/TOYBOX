// fold gear: projectiles (defineProjectile: player + foe shots) and weapons/tools (defineWeapon).
// Brush Sword (mid-air swings paint ink-step platforms), Paper Fan (gust + reflect), Tape Launcher (tapes foes up), Stamp
// Hammer (charged STAMP slam), Scissor Blades, Pencil Spear, Shuriken Toss, Rubber-Band Sling, Glue Gun, Crayon Blaster,
// Misting Bottle (water: douses fire, sogs paper), Candle Wand (fire: burns paper!), Paper Glider (back), Wagasa Shield.
import * as THREE from 'three';
import { defineWeapon, defineProjectile, getWeapon } from '../../systems/api.js';
import {batContact} from '../../systems/batting.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, FK, sheet, tri, facet, gem, pyramid, crane, pencil, brush, lantern, plane, at, M, G } from './models.js';
import { slowPlayer } from './status.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const FR = 'fold';
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
const facing = (p, out = new THREE.Vector3()) => out.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
function aimDir(p, aim, out = new THREE.Vector3()) {
  if (aim?.entity?.pos) { out.set(aim.entity.pos.x - p.pos.x, aim.entity.pos.y + 0.5 - (p.pos.y + 1), aim.entity.pos.z - p.pos.z); if (out.lengthSq() > 1e-4) return out.normalize(); }
  if (aim?.dir) return out.copy(aim.dir).normalize();
  return facing(p, out);
}
const swingFx = (ctx, p, range, color) => fx(ctx, 'slashArc', new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * range * 0.6, p.pos.y + 0.9, p.pos.z + Math.cos(p.yaw) * range * 0.6), { size: range, color });
const snare = (e, t) => { if (e && e.isEnemy && !e.dead && !e.isBoss) { e.stopT = Math.max(e.stopT || 0, t); } };
const mk = (fn) => (kit) => fn(kit, FK(kit));
const P = (spec) => defineProjectile({ franchise: FR, ...spec });

// ============================================================ projectiles
export const PROJECTILES = [
  P({ id: 'fold_tape_shot', speed: 22, gravity: 3, radius: 0.25, life: 1.4, hit: { kind: 'blunt', damage: 1, knock: 1 }, color: 0xe8dcb0, trail: 'trail',
    onImpact: (pr, info, ctx) => { snare(info?.entity, 2.5); fx(ctx, 'leaf', info?.point, { count: 6, color: 0xe8dcb0 }); },
    buildMesh: mk((kit) => { const r = kit.torus(0.2, 0.07, 0xe8dcb0); r.rotation.x = Math.PI / 2; return kit.group(r); }) }),
  P({ id: 'fold_shuriken', speed: 26, gravity: 0, radius: 0.22, life: 1.3, bounce: 2, hit: { kind: 'slash', damage: 1 }, color: C.red,
    buildMesh: mk((kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const t = tri(kit, 0.18, 0.28, i % 2 ? C.red : C.ink, 0.07); t.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 2); t.position.y = 0.2; g.add(t); } return g; }) }),
  P({ id: 'fold_band_shot', speed: 30, gravity: 4, radius: 0.15, life: 1.3, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: C.orange,
    buildMesh: mk((kit) => { const r = kit.torus(0.12, 0.035, C.orange); r.rotation.x = Math.PI / 2; return kit.group(r); }) }),
  P({ id: 'fold_band_big', speed: 36, gravity: 2, radius: 0.22, life: 1.5, pierce: 2, hit: { kind: 'blunt', damage: 3, knock: 8 }, color: C.red, trail: 'trail',
    buildMesh: mk((kit) => { const r = kit.torus(0.18, 0.05, C.red); r.rotation.x = Math.PI / 2; return kit.group(r); }) }),
  P({ id: 'fold_glue_shot', speed: 18, gravity: 8, radius: 0.25, life: 1.6, hit: { kind: 'blunt', damage: 1, knock: 0 }, color: C.glue,
    onImpact: (pr, info, ctx) => { const e = info?.entity; snare(e, 3.5); if (e?.body) { e.body.vel.x = 0; e.body.vel.z = 0; } fx(ctx, 'splash', info?.point, { count: 8, color: C.glue }); } }),
  P({ id: 'fold_crayon', speed: 30, gravity: 2, radius: 0.12, life: 1.1, hit: { kind: 'shot', damage: 1 }, color: C.purple,
    buildMesh: mk((kit) => { const c = kit.cyl(0.07, 0.07, 0.3, [C.red, C.blue, C.green, C.yellow][(Math.random() * 4) | 0], 6); c.rotation.x = Math.PI / 2; c.position.y = 0.12; return kit.group(c); }) }),
  P({ id: 'fold_mist', speed: 16, gravity: 3, radius: 0.35, life: 0.7, pierce: 4, hit: { kind: 'water', damage: 1, knock: 5, element: 'water' }, color: 0x9fd8ff, trail: 'bubble',
    onImpact: (pr, info, ctx) => { try { ctx.elements?.area?.(info?.point, 1.4, 'water', { from: ctx.player }); } catch (e) {} },
    buildMesh: mk((kit) => { const s = kit.sphere(0.3, kit.mat(0x9fd8ff, { transparent: true, opacity: 0.55 })); s.castShadow = false; return kit.group(s); }) }),
  P({ id: 'fold_candle_bolt', speed: 20, gravity: 1, radius: 0.25, life: 1.4, hit: { kind: 'fire', damage: 2, element: 'fire' }, color: C.flame, trail: 'ember',
    onImpact: (pr, info, ctx) => { try { ctx.elements?.area?.(info?.point, 1.6, 'fire', { from: ctx.player }); } catch (e) {} fx(ctx, 'fire', info?.point, { count: 8 }); },
    buildMesh: mk((kit) => { const s = kit.sphere(0.22, kit.mat(C.flame, { emissive: C.flame, emissiveIntensity: 1 })); s.castShadow = false; return kit.group(s); }) }),
  P({ id: 'fold_crane_missile', speed: 14, gravity: 0, radius: 0.3, life: 3, homing: 7, hit: { kind: 'pierce', damage: 1 }, color: C.paper, trail: 'sparkle',
    buildMesh: mk((kit) => { const c = crane(kit, [C.red, C.blue, C.yellow, C.pink][(Math.random() * 4) | 0], 0.45, C.paper); return kit.group(c); }) }),
  P({ id: 'fold_plane_dart', speed: 22, gravity: 0, radius: 0.3, life: 2.5, homing: 3, pierce: 1, hit: { kind: 'pierce', damage: 2 }, color: C.paper,
    buildMesh: mk((kit) => { const p = plane(kit, C.paper, 0.35, C.blue); return kit.group(p); }) }),
  // ---- foe shots
  P({ id: 'fold_staple', speed: 20, gravity: 2, radius: 0.12, life: 1.3, hit: { kind: 'pierce', damage: 1 }, color: C.steel,
    buildMesh: mk((kit) => { const g = kit.group(); const b = kit.box(0.24, 0.03, 0.03, C.steel); b.position.y = 0.12; g.add(b); for (const sx of [-1, 1]) { const l = kit.box(0.03, 0.03, 0.12, C.steel); l.position.set(sx * 0.12, 0.12, -0.06); g.add(l); } return g; }) }),
  P({ id: 'fold_glue_gob', speed: 13, gravity: 12, radius: 0.28, life: 2.5, hit: { kind: 'blunt', damage: 1, knock: 0 }, color: C.glue,
    onImpact: (pr, info, ctx) => { if (info?.entity && info.entity === ctx.player) slowPlayer(ctx, 2.5); fx(ctx, 'splash', info?.point, { count: 8, color: C.glue }); },
    buildMesh: mk((kit) => { const s = kit.blob(0.26, kit.mat(C.glue, { transparent: true, opacity: 0.85 }), undefined, 1, 1, 1.3); return kit.group(s); }) }),
  P({ id: 'fold_tack', speed: 18, gravity: 1, radius: 0.12, life: 1.4, hit: { kind: 'pierce', damage: 1 }, color: C.yellow,
    buildMesh: mk((kit) => { const g = kit.group(); const h = kit.cyl(0.1, 0.1, 0.05, C.yellow, 8); h.rotation.x = Math.PI / 2; h.position.set(0, 0.12, -0.08); g.add(h); const pin = kit.cone(0.025, 0.2, C.steel, 4); pin.rotation.x = Math.PI / 2; pin.position.set(0, 0.12, 0.02); g.add(pin); return g; }) }),
  P({ id: 'fold_tape_strip', speed: 15, gravity: 4, radius: 0.3, life: 1.8, hit: { kind: 'blunt', damage: 1, knock: 0 }, color: 0xe8dcb0,
    onImpact: (pr, info, ctx) => { if (info?.entity && info.entity === ctx.player) slowPlayer(ctx, 2); },
    buildMesh: mk((kit) => { const b = kit.box(0.6, 0.03, 0.2, 0xe8dcb0); b.position.y = 0.2; return kit.group(b); }) }),
  P({ id: 'fold_ember', speed: 9, gravity: 6, radius: 0.25, life: 3, hit: { kind: 'fire', damage: 1, element: 'fire' }, color: C.flame, trail: 'ember',
    onImpact: (pr, info, ctx) => { try { ctx.elements?.area?.(info?.point, 1.6, 'fire', { from: pr.owner }); } catch (e) {} fx(ctx, 'fire', info?.point, { count: 8 }); },
    buildMesh: mk((kit) => { const s = kit.sphere(0.25, kit.mat(C.flame, { emissive: C.flame, emissiveIntensity: 1 })); s.castShadow = false; return kit.group(s); }) }),
  P({ id: 'fold_shred', speed: 15, gravity: 1, radius: 0.18, life: 1.5, hit: { kind: 'slash', damage: 1 }, color: C.paper,
    buildMesh: mk((kit) => { const b = kit.box(0.08, 0.02, 0.5, C.paper); b.position.y = 0.18; return kit.group(b); }) }),
  P({ id: 'fold_paper_bomb', speed: 10, gravity: 14, radius: 0.35, life: 4, hit: { kind: 'explosion', damage: 1 }, splash: 2.4, color: C.red,
    buildMesh: mk((kit) => { const g = kit.group(gem(kit, 0.32, 'dots', 0)); const f = kit.cyl(0.03, 0.03, 0.25, C.ink, 4); f.position.y = 0.62; g.add(f); return g; }) }),
  P({ id: 'fold_feather_dart', speed: 17, gravity: 3, radius: 0.15, life: 1.8, hit: { kind: 'pierce', damage: 1 }, color: C.gold,
    buildMesh: mk((kit) => { const t = tri(kit, 0.2, 0.6, C.gold); t.rotation.x = Math.PI / 2; t.position.y = 0.15; return kit.group(t); }) }),
  P({ id: 'fold_confetti_shot', speed: 16, gravity: 5, radius: 0.22, life: 1.6, hit: { kind: 'blunt', damage: 1, knock: 3 }, color: C.pink, trail: 'sparkle',
    buildMesh: mk((kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const b = kit.box(0.12, 0.12, 0.02, [C.red, C.blue, C.yellow, C.green][i]); b.position.set(Math.cos(i * 1.6) * 0.1, 0.2 + Math.sin(i * 1.6) * 0.1, 0); b.rotation.set(i, i * 2, 0); g.add(b); } return g; }) }),
];

// ============================================================ weapons
// Wave 4 re-home: every fold weapon declares its combat family / archetype / traits (values from the W3-12 REHOME table)
const DECL = {
  fold_brush_sword: ['blades', 'echoblade', ['momentum']], fold_paper_fan: ['bats', 'racket', ['gust']], fold_tape_launcher: ['trappers', 'bola', ['piercer']],
  fold_stamp_hammer: ['greats', 'maul', ['heavyhand']], fold_scissor_blades: ['twins', 'fans', ['twin']], fold_pencil_spear: ['polearms', 'pike', ['gust']],
  fold_shuriken_toss: ['twins', 'fans', ['featherstep']], fold_rubber_band: ['blasters', 'popper', ['wide']], fold_glue_gun: ['trappers', 'glue', ['kindling']],
  fold_crayon_blaster: ['blasters', 'repeater', ['returning']], fold_mister: ['streams', 'hose', ['gilded']], fold_candle_wand: ['staves', 'censer', ['kindling']],
  fold_paper_glider: ['rig', null, []], fold_wagasa_shield: ['shields', 'buckler', ['anchored']],
};
const W = (spec) => { const d = DECL[spec.id]; return defineWeapon({ franchise: FR, ...(d ? { family: d[0], ...(d[1] ? { archetype: d[1] } : {}), traits: d[2] } : {}), ...spec }); };

export const brushSword = W({ id: 'fold_brush_sword', label: 'Brush Sword', kind: 'melee', tier: 1, tags: ['sword', 'brush', 'ink', 'platform'], color: C.ink,
  description: 'A calligraphy brush as long as a sword: ink slashes soak paper foes; swing it IN MID-AIR to paint an ink step under your feet (3 per jump)',
  fireRate: 3,
  onUse: (p, ctx) => {
    const hits = ctx.combat?.meleeArc(p.pos, p.yaw, { range: 2.2, arcDeg: 130, hit: { kind: 'slash', damage: 1, knock: 5, element: 'water' }, owner: p, statics: true }) || [];
    swingFx(ctx, p, 2.2, C.ink); sfx(ctx, 'swing', p.pos); p.model?.throwAnim?.();
    if (p.grounded) p._foldInk = 0;
    else if ((p._foldInk || 0) < 3) { p._foldInk = (p._foldInk || 0) + 1; spawnPart(ctx, 'fold_ink_step', _a.set(p.pos.x + Math.sin(p.yaw) * 0.3, p.pos.y - 0.35, p.pos.z + Math.cos(p.yaw) * 0.3), p.yaw, { life: 4 }); fx(ctx, 'splash', p.pos.clone(), { count: 8, color: C.ink }); sfx(ctx, 'splash', p.pos, { pitch: 1.5 }); }
  },
  buildMesh: (kit) => brush(kit, 1.1, C.red) });

export const paperFan = W({ id: 'fold_paper_fan', label: 'Paper Fan', kind: 'melee', tier: 0, tags: ['fan', 'wind', 'gust', 'reflect'], color: 0xffffff,
  description: 'Snap open a war-fan: a GUST that blows foes away, bats projectiles back and spins pinwheels; in the air each flap slows your fall',
  fireRate: 2.5,returnImmediate:true,returnReach:3.4,returnArc:110,
  onUse: (p, ctx) => {
    const active=p.loadout?.activeRec;
    const rec=active?.id==='fold_paper_fan'?active:getWeapon('fold_paper_fan');
    batContact(p,ctx,rec,{range:rec.returnReach,arcDeg:rec.returnArc});
    ctx.combat?.meleeArc(p.pos, p.yaw, { range: 3.4, arcDeg: 110, hit: { kind: 'blunt', damage: 1, knock: 13 }, owner: p, statics: true });
    const f = facing(p, _a); for (const e of ctx.world?.entitiesInRadius?.(p.pos, 4, (e) => e.isProp && e.body && !e.carriedBy) || []) { e.body.vel.x += f.x * 10; e.body.vel.z += f.z * 10; e.body.vel.y += 3; }
    fx(ctx, 'ring', chest(p).addScaledVector(f, 1.4), { size: 2, color: 0xffffff }); for (let i = 0; i < 6; i++) fx(ctx, 'leaf', chest(p, _b).addScaledVector(f, 1 + i * 0.4), { count: 1, color: C.paper }); sfx(ctx, 'whoosh', p.pos, { pitch: 1.2 });
    if (!p.grounded && p.vel.y < 2) p.vel.y = Math.max(p.vel.y, 3);
  },
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.03, 0.03, 0.35, C.ink, 5)); for (let i = 0; i < 7; i++) { const b = kit.box(0.09, 0.6, 0.015, i % 2 ? C.red : C.paper); b.geometry.translate(0, 0, 0); b.position.y = 0.3; b.rotation.z = (i / 6 - 0.5) * 1.8; g.add(b); } return g; } });

export const tapeLauncher = W({ id: 'fold_tape_launcher', label: 'Tape Launcher', kind: 'ranged', tier: 1, tags: ['tape', 'snare', 'launcher'], color: 0xe8dcb0,
  description: 'Shoots spinning rolls of tape that TAPE UP foes for a few seconds', projectile: 'fold_tape_shot', fireRate: 1.6, ammo: 20,
  buildMesh: (kit) => { const g = kit.group(); const b = kit.cyl(0.12, 0.14, 0.6, C.blue, 10); b.rotation.x = Math.PI / 2; b.position.set(0, 0.2, 0.2); g.add(b); const roll = kit.torus(0.16, 0.06, 0xe8dcb0); roll.rotation.y=Math.PI/2;roll.position.set(0,.122,-.043);
    const grip=sheet(kit,.123,.24,.17,C.ink),track=sheet(kit,.164,.109,.5,C.steel);
    grip.position.set(0,-.08,.012);track.position.set(0,.095,.104);
    g.add(roll,grip,track); return g; } });

export const stampHammer = W({ id: 'fold_stamp_hammer', label: 'Stamp Hammer', kind: 'melee', tier: 2, tags: ['hammer', 'heavy', 'stamp', 'slam'], color: C.red,
  description: 'A giant rubber stamp on a handle. Heavy blows; KEEP HOLDING attack to unleash a STAMP slam that shakes the ground and flattens foes',
  combo: [{ time: 0.45, damage: 2, hit: 'blunt', anim: 'chop', knock: 7, range: 2 }, { time: 0.55, damage: 2, hit: 'blunt', anim: 'chop', knock: 9, range: 2 }],
  onHold: (p, ctx, dt) => {
    p._foldCharge = (p._foldCharge || 0) + dt; if (p._foldCharge < 0.9 || p._foldCharged) return; p._foldCharged = true;
    const at2 = _a.set(p.pos.x + Math.sin(p.yaw) * 1.2, p.pos.y + 0.1, p.pos.z + Math.cos(p.yaw) * 1.2);
    for (const e of ctx.world?.entitiesInRadius?.(at2, 3.4, (e) => (e.isEnemy || (!e.isActor && typeof e.onHit === 'function')) && !e.dead && e !== p) || []) { try { e.onHit?.({ kind: 'pound', damage: 3, from: p, dir: new THREE.Vector3(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize(), pos: e.pos.clone() }, ctx); } catch (err) {} }
    fx(ctx, 'ring', at2, { size: 3.4, color: C.red }); fx(ctx, 'dust', at2, { count: 18 }); sfx(ctx, 'pound', p.pos, { pitch: 0.8 }); try { ctx.camera?.shake?.(0.35, 220); } catch (e) {} p.model?.throwAnim?.();
  },
  onUse: (p, ctx) => { p._foldCharge = 0; p._foldCharged = false; ctx.combat?.meleeArc(p.pos, p.yaw, { range: 2.1, arcDeg: 100, hit: { kind: 'blunt', damage: 2, knock: 8 }, owner: p, statics: true }); swingFx(ctx, p, 2.1, C.red); sfx(ctx, 'swing', p.pos, { pitch: 0.7 }); },
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.05, 0.05, 1.0, C.wood, 6)); const h = sheet(kit, 0.5, 0.35, 0.5, C.red); h.position.y = 0.95; g.add(h); const pad = kit.box(0.55, 0.06, 0.55, C.ink); pad.position.y = 0.92; g.add(pad); const kn = kit.sphere(0.12, C.red); kn.position.y = 1.28; g.add(kn); return g; } });

export const scissorBlades = W({ id: 'fold_scissor_blades', label: 'Scissor Blades', kind: 'melee', tier: 1, tags: ['sword', 'twin', 'fast', 'scissors'], color: C.steel,
  description: 'Two halves of a giant pair of scissors: a fast four-hit snip-snip combo',
  combo: [{ time: 0.22, damage: 1, anim: 'slashR', range: 1.8 }, { time: 0.22, damage: 1, anim: 'slashL', range: 1.8 }, { time: 0.22, damage: 1, anim: 'slashR', range: 1.8 }, { time: 0.4, damage: 2, anim: 'spin', range: 2.2, knock: 8, arcDeg: 360 }],
  buildMesh: (kit) => { const g = kit.group(); const ring = kit.torus(0.12, 0.04, C.red); ring.rotation.y = Math.PI / 2; g.add(ring); const bl = kit.box(0.08, 0.9, 0.03, C.steel); bl.position.y = 0.25; g.add(bl); const tip = pyramid(kit, 0.06, 0.2, C.steel, 3); tip.position.y = 1.15; g.add(tip); return g; } });

export const pencilSpear = W({ id: 'fold_pencil_spear', label: 'Pencil Spear', kind: 'melee', tier: 1, tags: ['spear', 'lance', 'reach', 'pencil'], color: C.yellow,
  description: 'A freshly sharpened pencil: long-reach thrusts that pierce',
  combo: [{ time: 0.36, damage: 2, hit: 'pierce', anim: 'thrust', range: 2.8, arcDeg: 40, lunge: 3 }, { time: 0.5, damage: 2, hit: 'pierce', anim: 'thrust', range: 3.2, arcDeg: 40, lunge: 5, knock: 8 }],
  buildMesh: (kit) => pencil(kit, 1.5, 0.07, C.yellow) });

export const shurikenToss = W({ id: 'fold_shuriken_toss', label: 'Shuriken Toss', kind: 'ranged', tier: 0, tags: ['shuriken', 'throw', 'ninja', 'origami'], color: C.red,
  description: 'Folded paper throwing stars that ricochet twice', projectile: 'fold_shuriken', fireRate: 4,
  buildMesh: (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const t = tri(kit, 0.18, 0.26, i % 2 ? C.red : C.ink, 0.07); t.rotation.z = (i * Math.PI) / 2; t.position.y = 0.2; g.add(t); } return g; } });

export const rubberBand = W({ id: 'fold_rubber_band', label: 'Rubber-Band Sling', kind: 'ranged', tier: 1, tags: ['slingshot', 'charge', 'band'], color: C.orange,
  description: 'Stretch-and-snap rubber bands: tap to ping, HOLD to charge a piercing mega-band', projectile: 'fold_band_shot', fireRate: 3, charge: { time: 0.8, projectile: 'fold_band_big', damageMul: 2 },
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.04, 0.04, 0.4, C.wood, 6)); for (const sx of [-1, 1]) { const f = kit.cyl(0.035, 0.035, 0.35, C.wood, 6); f.position.set(sx * 0.021, 0.38, 0); f.rotation.z = -sx * 0.35; g.add(f); } const band = kit.box(0.3, 0.03, 0.03, C.orange); band.position.y = 0.66; g.add(band); return g; } });

export const glueGun = W({ id: 'fold_glue_gun', label: 'Glue Gun', kind: 'ranged', tier: 2, tags: ['glue', 'snare', 'sticky'], color: C.glue,
  description: 'Hot-glue blobs that stick foes fast in place', projectile: 'fold_glue_shot', fireRate: 2.2, ammo: 24,
  buildMesh: (kit) => { const g = kit.group(); const b = sheet(kit, 0.18, 0.22, 0.5, C.blue); b.position.set(0, 0.15, 0.1); g.add(b); const n = kit.cone(0.05, 0.2, C.steel, 6); n.rotation.x = Math.PI / 2; n.position.set(0, 0.26, 0.33); g.add(n); const st = kit.cyl(0.05, 0.05, 0.4, C.glue, 6); st.rotation.x = Math.PI / 2; st.position.set(0, 0.26, -0.3); g.add(st); g.add(sheet(kit, 0.12, 0.3, 0.14, C.blue)); return g; } });

export const crayonBlaster = W({ id: 'fold_crayon_blaster', label: 'Crayon Blaster', kind: 'ranged', tier: 2, tags: ['blaster', 'auto', 'rapid', 'crayon'], color: C.purple,
  description: 'Rapid-fire wax crayon pellets in every colour (hold to spray)', projectile: 'fold_crayon', fireRate: 8, auto: true, spread: 4,
  buildMesh: (kit) => { const g = kit.group(); const cols = [C.red, C.blue, C.green, C.yellow]; for (let i = 0; i < 4; i++) { const c = kit.cyl(0.05, 0.05, 0.6, cols[i], 6); c.rotation.x = Math.PI / 2; c.position.set((i % 2 - 0.5) * 0.12, 0.15 + (i > 1 ? 0.12 : 0), 0.25); g.add(c); } const receiver=sheet(kit,.276,.25,.263,C.ink);
    receiver.position.set(0,.085,.136);g.add(receiver);
    const band=sheet(kit,.285,.26,.041,C.steel);
    band.position.set(0,.08,.203);g.add(band);
    const grip=sheet(kit,.12,.245,.14,C.ink);grip.position.y=-.08;g.add(grip); return g; } });

export const mister = W({ id: 'fold_mister', label: 'Misting Bottle', kind: 'ranged', tier: 0, tags: ['water', 'spray', 'douse', 'extinguish'], color: 0x9fd8ff,
  description: 'A plant-mister: sprays water that douses fires and makes paper foes SOGGY and slow (and Lantern Yokai fizzle out)', projectile: 'fold_mist', fireRate: 4, auto: true,
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.14, 0.16, 0.45, kit.mat(0x9fd8ff, { transparent: true, opacity: 0.7 }), 10)); const h = kit.box(0.12, 0.14, 0.3, C.green); h.position.set(0, 0.45, 0.05); g.add(h); const n = kit.cyl(0.03, 0.03, 0.12, C.green, 6); n.rotation.x = Math.PI / 2; n.position.set(0, 0.52, 0.18); g.add(n); return g; } });

export const candleWand = W({ id: 'fold_candle_wand', label: 'Candle Wand', kind: 'ranged', tier: 2, tags: ['fire', 'wand', 'magic', 'burn'], color: C.flame,
  description: 'A birthday candle that flings fireballs. Paper foes burn... and so does everything else here. Careful!', projectile: 'fold_candle_bolt', fireRate: 1.6,
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.06, 0.06, 0.7, C.pink, 8)); for (let i = 0; i < 4; i++) { const s = kit.box(0.13, 0.03, 0.03, C.paper); s.position.y = 0.15 + i * 0.15; s.rotation.z = 0.5; g.add(s); } const w = kit.cyl(0.01, 0.01, 0.1, C.ink, 4); w.position.y = 0.7; g.add(w); const fl = kit.cone(0.06, 0.18, kit.mat(C.yellow, { emissive: C.orange, emissiveIntensity: 1 }), 6); fl.position.y = 0.78; fl.castShadow = false; g.add(fl); return g; } });

export const paperGlider = W({ id: 'fold_paper_glider', label: 'Origami Glider Wings', slot: 'back', tool: 'glider', tier: 1, tags: ['glider', 'wings', 'fly', 'back'], color: C.paper, glideFall: 1.2,
  description: 'Folded paper wings on your back: hold jump in the air to glide',
  buildMesh: (kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const w = tri(kit, 0.6, 1.3, sx < 0 ? 'stripes' : C.paper, sx * 0.3); w.rotation.z = -sx * Math.PI / 2; w.position.set(sx * 0.1, 0.4, 0); g.add(w); } return g; } });

export const wagasaShield = W({ id: 'fold_wagasa_shield', label: 'Wagasa Shield', kind: 'tool', tier: 1, tags: ['shield', 'umbrella', 'block', 'parry'], color: C.red, block: { arcDeg: 140, parry: 0.25 },
  description: 'An oiled-paper umbrella: hold to block (a quick block parries projectiles back)',
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.025, 0.025, 1.0, C.wood, 5)); const canopy = kit.cone(0.6, 0.35, M(kit, 'dots'), 12); canopy.position.y = 0.85; g.add(canopy); const tip = kit.sphere(0.04, C.ink); tip.position.y = 1.173; g.add(tip); return g; } });

export const WEAPONS = [brushSword, paperFan, tapeLauncher, stampHammer, scissorBlades, pencilSpear, shurikenToss, rubberBand, glueGun, crayonBlaster, mister, candleWand, paperGlider, wagasaShield];
