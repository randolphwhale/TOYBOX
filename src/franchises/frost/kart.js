import { coneRoof } from '../../collision/trackSolids.js';
// frost Wave 4 racing layer (docs/V3_WAVE4.md): rides (defineVehicle), eight track-side kart pieces and the full track "Yodelhorn
// Descent" (kt_* road pieces, theme 'ice', with black-ice sections). Kart pieces are franchise parts that act on any kart through the
// kart kit's duck-typed API: hazards set def.hazard and answer kartHit(local, kart) (spin | tumble | squash | wobble | stuck | bump |
// {launch}); boost pieces call kart.boost(secs, power, src) on karts found with entitiesInRadius(isKart).
//   Rides: Sleighbell Sprinter (kart on skis: full grip on ice), Powder Plank (sled board: carve boosts), Piste Basher (snow groomer
//          tank: its blade pushes rows of props, the one frost ride that clears a road).
//   Pieces: Avalanche Chute (snowballs roll across on a beat: tumble), Mogul Run (bumps: wobble unless you hop), Icicle Arch (icicles
//          drop on glowing marks in turn: spin), Black Ice Patch (a drift on it charges a free mini-turbo; drive straight = wobble),
//          Ski-Jump Kicker (launch + trick), Aurora Gate (boost ring), Snowbank Verge (soft barrier), Yodelhorn Arch (start/finish).
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { box, ramp, ellipsoid, cyl } from '../../collision/shapes.js';
import { Mech, num } from '../../parts/mech_util.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { C, ball, glowM, iceM, snowPile, pine, icicle, flag, lanternBall } from './models.js';
import { kartsAndWalkers } from '../../systems/hazards.js';
import { trackPiece, closeFit } from './retro.js';

const TAU = Math.PI * 2;
const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const RHYTHM = { period: N('Period (s)', 3, 0.8, 12, 0.1, 'Length of one cycle'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') };

// ================================================================== rides
const bells = (kit, o, y = 0.9, z = 0.75) => { for (const sx of [-1, 1]) { const b = ball(kit, 0.09, C.gold); b.position.set(sx * 0.45, y, z); o.add(b); } return o; };
const sprinterRec = { id: 'frost_vh_sleighbell_sprinter', label: 'Sleighbell Sprinter', class: 'kart', franchise: 'frost', model: { style: 'sprocket', c: C.wool, a: C.gold, d: 0x2a2c34 },
  stats: { top: 20, acc: 3.2, turn: 2.0, mass: 3, hull: 4 }, traits: ['skis'], tier: 1, tags: ['frost', 'kart', 'sleigh', 'skis'],
  description: 'Sleighbell Sprinter: a red festival sleigh-kart on skis with jingling bells. Full grip on ice and snow (none on rock); hop and hold Jump while steering to drift. Press Interact next to it to get in' };
export const sprinter = defineVehicle({ ...sprinterRec, buildMesh: (kit, part) => { const o = BUILDERS.kart(kit, sprinterRec.model, part, sprinterRec); bells(kit, o); const sn = snowPile(kit, 0.3, 0.35); sn.position.set(0, 0.85, -0.85); o.add(sn); return o; } });
const plankRec = { id: 'frost_vh_powder_plank', label: 'Powder Plank', class: 'sled', franchise: 'frost', model: { style: 'board', c: 0x2f7bff, a: C.snow, d: 0x2a2c34 },
  stats: { top: 22, turn: 2.2, mass: 1, hull: 2 }, traits: ['carve'], tier: 1, tags: ['frost', 'snowboard', 'board', 'slope'],
  description: 'Powder Plank: a festival snowboard. Gravity powered: tuck (Crouch) downhill, carve clean turns for boosts and tricks off every lip. Press Interact next to it to strap in' };
export const powderPlank = defineVehicle({ ...plankRec, buildMesh: (kit, part) => BUILDERS.sled(kit, plankRec.model, part, plankRec) });
const basherRec = { id: 'frost_vh_piste_basher', label: 'Piste Basher', class: 'tank', franchise: 'frost', model: { style: 'beam', c: 0xd23c3c, a: 0x2a2c34, t: C.gold },
  stats: { top: 7, acc: 2, turn: 1.1, mass: 9, hull: 14 }, traits: ['dozer'], tier: 2, tags: ['frost', 'groomer', 'plough', 'snowcat'],
  description: 'Piste Basher: the festival snow groomer. Tracks pivot on the spot and its blade pushes whole rows of props and snowballs aside: clear blocked roads or shove snowballs onto a Snow Packer. Press Interact next to it to drive' };
export const pisteBasher = defineVehicle({ ...basherRec, buildMesh: (kit, part) => { const o = BUILDERS.tank(kit, basherRec.model, part, basherRec); const blade = kit.roundedBox(2.8, 0.8, 0.2, 0.06, C.gold); blade.position.set(0, 0.5, 1.6); o.add(blade); const lamp = lanternBall(kit, C.gold, 0.12); lamp.position.set(0, 2.1, 0.4); o.add(lamp); return o; } });
export const RIDES2 = [sprinter, powderPlank, pisteBasher].filter(Boolean);

// ================================================================== kart pieces
// karts + class vehicles + kart-shaped stand-ins for the hero on foot and enemies (systems/hazards.js): every actor meets the piece
const karts = (ctx, pos, r) => kartsAndWalkers(ctx, pos, r);
class Piece extends Mech {
  constructor(part, ctx) { super(part, ctx); this.period = Math.max(0.5, num(part, 'period', (this.def || DEFS[part.type])?.period0 || 3)); this.phase = num(part, 'phase', 0); this._cd = new WeakMap(); this.alwaysActive = true; this.refs = this.object3D.userData?.refs || {}; }
  get cycle() { const t = (this.ctx.time ?? this.t) / this.period + this.phase; return t - Math.floor(t); }
  kartHit(l, body) {
    const k = body || this; const now = this.ctx.time ?? this.t; if (now < (this._cd.get(k) || 0)) return null;
    const r = this.hit(l, this.cycle, k); if (r) this._cd.set(k, now + (typeof r === 'object' ? 0.6 : 1.0)); return r;
  }
  hit() { return null; }
  step(dt) { this.anim?.(dt, this.cycle); if (!this.player?.mounted) this.onFoot?.(dt, this.cycle); } // karts get kartHit; onFoot is for walkers only
  footLocal() { const p = this.playerLocal(); return p && Math.abs(p.y) < 3 ? p : null; }
}
const DEFS = {};
const kp = (o) => { const d = { category: 'sports', scaleMode: 'none', tier: 1, franchise: 'frost', w4: true, ...o, tags: ['frost', 'kart', 'kart track', 'track', 'race', ...(o.tags || [])], props: { ...(o.rhythm ? RHYTHM : {}), ...(o.props || {}) }, create: o.Cls ? (part, ctx) => new o.Cls(part, ctx) : undefined }; delete d.Cls; delete d.rhythm; DEFS[d.id] = d; return d; };
const roadW = (part) => num(part, 'width', 14);

// 1. Avalanche Chute: three snowballs roll across the road (local +x -> -x) one after another
class AvalancheChute extends Piece {
  bx(q, i) { const W = roadW(this.part) / 2 + 3; const k = (q + i / 3) % 1; return W - k * 2 * W; }
  anim(dt, q) { (this.refs.balls || []).forEach((b, i) => { b.position.x = this.bx(q, i); b.rotation.z += dt * 4; }); }
  hit(l, q) { for (let i = 0; i < 3; i++) if (Math.abs(l.x - this.bx(q, i)) < 1.8 && Math.abs(l.z - (i - 1) * 3) < 1.8 && l.y < 2.6) return 'tumble'; return null; }
  onFoot(dt, q) { const p = this.footLocal(); if (!p) return; for (let i = 0; i < 3; i++) if (Math.abs(p.x - this.bx(q, i)) < 1.4 && Math.abs(p.z - (i - 1) * 3) < 1.4 && p.y < 2) { this.player?.hurt?.(1, { from: this.world(this.bx(q, i), 1, (i - 1) * 3) }); } }
}
const avalancheChute = kp({ id: 'frost_kt_avalanche_chute', label: 'Avalanche Chute', size: [14, 4, 10], period0: 4, rhythm: true, tags: ['avalanche', 'snowball', 'hazards'], hazard: 'frost_avalanche',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'How far the snowballs roll') }, sizeFor: (p) => [roadW(p), 4, 10],
  description: 'A gully crossing the road: three big snowballs thunder across in a staggered line. Drive through the gaps or tumble.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = roadW(part); const balls = [], moving=kit.group(); g.add(moving);
    for (let i = 0; i < 3; i++) { const b = kit.group(); b.position.set(0, 1.5, (i - 1) * 3); const s = ball(kit, 1.5, C.snow); b.add(s); const r = rockLumpLite(kit); r.position.set(0.6, 0.6, 0.9); b.add(r); moving.add(b); balls.push(b); }
    for (const sx of [-1, 1]) { const bank = snowPile(kit, 2.4, 0.6); bank.position.set(sx * (W / 2 + 3), 0, 0); g.add(bank); const p = pine(kit, 4); p.position.set(sx * (W / 2 + 4.5), 0, 4); g.add(p); }
    g.userData.refs = { balls, moving }; return g; },
  colliders: part=>[-1,1].flatMap(sx=>{
    const x=sx*(roadW(part)/2+4.5);
    return [ellipsoid(2.4,1.44,2.4,[sx*(roadW(part)/2+3),0,0]),cyl(0.18,1,[x,0,4]),
      ...[0,1,2,3].map(i=>coneRoof(1.28*(1-i*0.2),1.28,[x,0.72*(i+1),4]))];
  }), Cls: AvalancheChute });
function rockLumpLite(kit) { return kit.blob(0.35, C.rock, undefined, 1, 0.7, 1); }

// 2. Mogul Run: a field of snow bumps; karts wobble unless airborne
class MogulRun extends Piece { hit(l) { return Math.abs(l.x) < roadW(this.part) / 2 && Math.abs(l.z) < 8 && l.y < 0.6 ? 'wobble' : null; } }
const MOG = [[-4, -6], [1, -5], [5, -3], [-2, -1], [3, 1], [-5, 2], [0, 4], [4, 6], [-3, 6.5]];
const mogulRun = kp({ id: 'frost_kt_mogul_run', label: 'Mogul Run', size: [14, 0.8, 16], tags: ['moguls', 'bumps', 'hazards'], hazard: 'frost_moguls',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Width of the bump field') }, sizeFor: (p) => [roadW(p), 0.8, 16],
  description: 'A stretch of road chewed into moguls. Karts on the ground wobble through; hop (or hit a kicker before it) and you sail over clean.',
  buildMesh: (part, kit) => { const g = kit.group(); const k = roadW(part) / 14; for (const [x, z] of MOG) { const m = kit.blob(1.4, C.snow, undefined, 1.2, 0.35, 1); m.position.set(x * k, 0, z); g.add(m); } return g; },
  colliders: part=>MOG.map(([x,z])=>ellipsoid(1.68,0.49,1.4,[x*roadW(part)/14,0,z])), Cls: MogulRun });

// 3. Icicle Arch: icicles over three marks drop in turn (the next mark glows)
class IcicleArch extends Piece {
  slot(q) { return Math.floor(q * 3) % 3; }
  frac(q) { return (q * 3) % 1; }
  anim(dt, q) { const s = this.slot(q), f = this.frac(q); (this.refs.ics || []).forEach((ic, i) => { ic.position.y = i === s ? Math.max(0.6, 6 - Math.max(0, f - 0.55) * 30) : 6; }); (this.refs.marks || []).forEach((m, i) => { m.material.emissiveIntensity = i === s ? (f > 0.3 ? 1.4 : 0.6) : 0.1; }); if (s !== this._s) { this._s = s; } }
  hit(l, q) { const s = this.slot(q), f = this.frac(q); if (f < 0.72) return null; const x = (s - 1) * roadW(this.part) / 3; return Math.abs(l.x - x) < 2 && Math.abs(l.z) < 2 && l.y < 2.5 ? 'spin' : null; }
  onFoot(dt, q) { const p = this.footLocal(); const s = this.slot(q), f = this.frac(q); if (!p || f < 0.72) return; const x = (s - 1) * roadW(this.part) / 3; if (Math.hypot(p.x - x, p.z) < 0.95 && p.y < 1.4) this.player?.hurt?.(1, { from: this.world(x, 2, 0) }); } /* the icicle (r 0.5) + the hero */
}
const icicleArch = kp({ id: 'frost_kt_icicle_arch', label: 'Icicle Arch', size: [16, 8, 2], period0: 3, rhythm: true, tags: ['icicle', 'arch', 'hazards'], hazard: 'frost_icicles',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Span of the arch') }, sizeFor: (p) => [roadW(p) + 2, 8, 2],
  description: 'An ice arch over the road with three huge icicles. The mark under the next one to fall glows: steer for a dark mark or spin out.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = roadW(part); const im = iceM(kit, 0xcdeeff, 0.9);
    for (const sx of [-1, 1]) { const post = kit.roundedBox(1, 7, 1.2, 0.2, im); post.position.set(sx * (W / 2 + 0.6), 0, 0); g.add(post); }
    const beam = kit.roundedBox(W + 2.4, 1, 1.4, 0.3, im); beam.position.y = 7; g.add(beam); const cap = kit.roundedBox(W + 2.6, 0.3, 1.5, 0.1, C.snow); cap.position.y = 7.9; g.add(cap);
    const ics = [], marks = [];
    for (let i = 0; i < 3; i++) { const x = (i - 1) * W / 3; const ic = kit.group(); ic.position.set(x, 6, 0); const c = kit.cone(0.5, 1.8, im, 6); c.rotation.x = Math.PI; c.position.y = 0.2; ic.add(c); g.add(ic); ics.push(ic); const m = kit.mesh(new THREE.CircleGeometry(1.6, 20).rotateX(-Math.PI / 2), kit.mat(0x7fd6ff, { emissive: 0x7fd6ff, emissiveIntensity: 0.1, transparent: true, opacity: 0.6 })); m.position.set(x, 0.08, 0); g.add(m); marks.push(m); }
    g.userData.refs = { ics, marks }; return g; },
  colliders: (part) => { const W = roadW(part); return [box(1, 7, 1.2, [-(W / 2 + 0.6), 0, 0]), box(1, 7, 1.2, [W / 2 + 0.6, 0, 0]), box(W + 2.6, 1.2, 1.5, [0, 7, 0])]; }, Cls: IcicleArch }); // p1_collide: + the beam / snow cap

// 4. Black Ice Patch: drifting across it charges a free mini-turbo; going straight just wobbles
class BlackIce extends Piece {
  hit(l, q, k) { const W = num(this.part, 'w', 8) / 2, D = num(this.part, 'd', 12) / 2; if (Math.abs(l.x) > W || Math.abs(l.z) > D || l.y > 1) return null;
    if (k.drifting || k.drift || k.isDrifting) { try { k.boost?.(0.6, 0.6, 'ice'); } catch (e) {} return null; } return 'wobble'; }
  // walkers: real ice under foot. The hero's velocity only follows its controller slowly (grip 2/s), so you skate, overshoot and
  // keep sliding when you let go (it used to scale the speed by 0.5% a second: nothing a player could feel)
  onFoot(dt) { const p = this.footLocal(), pl = this.player; if (!p || !pl?.vel) { this._iv = null; return; } const W = num(this.part, 'w', 8) / 2, D = num(this.part, 'd', 12) / 2;
    if (!(Math.abs(p.x) < W && Math.abs(p.z) < D && p.y < 0.5 && pl.grounded)) { this._iv = null; return; }
    if (!this._iv || Math.hypot(pl.vel.x - this._iv.x, pl.vel.z - this._iv.z) > 4) { this._iv = { x: pl.vel.x, z: pl.vel.z }; return; } /* a jump in velocity is a knock / launch: kept */ const g = Math.min(1, dt * 2); this._iv.x += (pl.vel.x - this._iv.x) * g; this._iv.z += (pl.vel.z - this._iv.z) * g; pl.vel.x = this._iv.x; pl.vel.z = this._iv.z; }
}
const blackIce = kp({ id: 'frost_kt_black_ice', label: 'Black Ice Patch', size: [8, 0.1, 12], tags: ['ice', 'drift', 'boost', 'hazards'], hazard: 'frost_black_ice',
  props: { w: N('Width (m)', 8, 2, 24, 0.5), d: N('Length (m)', 12, 2, 40, 0.5) }, sizeFor: (p) => [num(p, 'w', 8), 0.1, num(p, 'd', 12)],
  description: 'A glassy dark sheet across the road. Drift over it and it hands you a free mini-turbo; drive straight on and you wobble. Walkers skate faster on it.',
  buildMesh: (part, kit) => { const g = kit.group(); const w = num(part, 'w', 8), d = num(part, 'd', 12); const s = kit.mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), kit.mat(0x1a2a3a, { transparent: true, opacity: 0.75, roughness: 0.05, metalness: 0.3 })); s.position.y = 0.06; g.add(s);
    for (let i = 0; i < 5; i++) { const st = kit.box(w * 0.5, 0.01, 0.06, 0xbfe6ff); st.position.set(Math.sin(i * 2.3) * w * 0.2, 0.08, -d / 2 + (i + 0.5) * d / 5); st.rotation.y = 0.4 * (i % 2 ? 1 : -1); g.add(st); } return g; },
  colliders: () => [], Cls: BlackIce });

// 5. Ski-Jump Kicker: launch
class Kicker extends Piece { hit(l) { return Math.abs(l.x) < num(this.part, 'width', 10) / 2 && l.z > -1 && l.z < 2 && l.y < 2 ? { launch: num(this.part, 'power', 18) } : null; } onFoot() { const p = this.footLocal(); if (p && Math.abs(p.x) < num(this.part, 'width', 10) / 2 && p.z > 0.5 && p.z < 1.8 && p.y < 1.6 && p.y > 0.6) this.player?.bounce?.(13); } }
const kicker = kp({ id: 'frost_kt_ski_jump', label: 'Ski-Jump Kicker', size: [10, 1.6, 4], tags: ['jump', 'launch', 'trick'], hazard: 'frost_kicker',
  props: { width: N('Width (m)', 10, 4, 24, 0.5), power: N('Launch power', 18, 8, 36, 1) }, sizeFor: (p) => [num(p, 'width', 10), 1.6, 4],
  description: 'A packed-snow kicker with festival flags. Hit it at speed for a big launch: trick in the air for a boost on landing.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = num(part, 'width', 10); const geo = new THREE.BoxGeometry(W, 1.5, 4); const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0 && pos.getZ(i) < 0) pos.setY(i, -0.7); geo.computeVertexNormals(); geo.translate(0, 0.75, 0); const k = kit.mesh(geo, C.snow); g.add(k);
    const lip = kit.box(W, 0.1, 0.3, 0x2f7bff); lip.position.set(0, 1.52, 1.85); g.add(lip); for (const sx of [-1, 1]) { const f = flag(kit, sx < 0 ? C.wool : C.gold, 2.4); f.position.set(sx * (W / 2 + 0.3), 0, 1.6); g.add(f); } return g; },
  colliders: (part) => { const W = num(part, 'width', 10); return [ramp(W, 1.5, 4, [0, 0, 0])]; }, Cls: Kicker });

// 6. Aurora Gate: boost ring
class AuroraGate extends Piece {
  step(dt, ctx) { const R = num(this.part, 'radius', 4); for (const k of karts(ctx, this.world(0, R, 0), R + 2)) { const l = this.toL(k.pos); if (Math.abs(l.z) < 1.5 && Math.hypot(l.x, l.y - R - 0.4) < R && (this._cd.get(k) || 0) < (ctx.time ?? this.t)) { this._cd.set(k, (ctx.time ?? this.t) + 1); k.boost?.(1.2, 1, 'aurora'); this.sfx('chime', { pitch: 1.3 }); } } (this.refs.bands || []).forEach((b, i) => b.material.color.setHSL((0.45 + i * 0.07 + this.t * 0.05) % 1, 0.8, 0.6)); }
  toL(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return { x: dx * c + dz * s, y: p.y - this.pos.y, z: -dx * s + dz * c }; }
}
const auroraGate = kp({ id: 'frost_kt_aurora_gate', label: 'Aurora Gate', size: [9, 9, 1], tags: ['boost', 'ring', 'aurora'],
  props: { radius: N('Radius (m)', 4, 2, 10, 0.5) }, sizeFor: (p) => { const r = num(p, 'radius', 4); return [r * 2 + 1, r * 2 + 1, 1]; },
  description: 'A ring of frozen northern light standing on the road: drive (or fly) through the middle for a big boost.',
  buildMesh: (part, kit) => { const g = kit.group(); const R = num(part, 'radius', 4); const bands = [];
    for (let i = 0; i < 3; i++) { const m = new THREE.MeshBasicMaterial({ color: 0x8ff0d8, transparent: true, opacity: 0.7 }); const t = kit.mesh(new THREE.TorusGeometry(R - i * 0.25, 0.12, 8, 40), m); t.position.y = R + 0.4; g.add(t); bands.push(t); }
    for (const sx of [-1, 1]) { const ic = kit.group(); const c = kit.cone(0.4, 1.6, iceM(kit), 6); c.position.y = 0.8; ic.add(c); ic.position.set(sx * R * 0.8, 0, 0); g.add(ic); }
    g.userData.refs = { bands }; return g; },
  colliders: () => [], Cls: AuroraGate });

// 7. Snowbank Verge: soft barrier along Z
const verge = kp({ id: 'frost_kt_snowbank_verge', label: 'Snowbank Verge', size: [2.4, 1.4, 12], tags: ['barrier', 'verge', 'edge'],
  props: { length: N('Length (m)', 12, 4, 60, 1) }, sizeFor: (p) => [2.4, 1.4, num(p, 'length', 12)],
  description: 'A ploughed snowbank along the road edge (along Z) with red marker poles: karts that brush it bounce back softly instead of crashing.',
  buildMesh: (part, kit) => { const g = kit.group(); const L = num(part, 'length', 12); const n = Math.max(2, Math.round(L / 2.4)); for (let i = 0; i < n; i++) { const b = kit.blob(1.4, C.snow, undefined, 0.9, 0.55, 1.1); b.position.set(((i * 37) % 5 - 2) * 0.05, 0, -L / 2 + (i + 0.5) * L / n); g.add(b); }
    for (let z = -L / 2 + 1; z <= L / 2; z += 4) { const p = kit.cyl(0.05, 0.05, 1.8, i2c(z), 6); p.position.set(0.9, 0.9, z); g.add(p); } return g; },
  colliders: (part) => [box(2.2, 1.2, num(part, 'length', 12), [0, 0, 0], { bouncy: true })] });
const i2c = (z) => (Math.round(z) % 8 === 0 ? C.wool : 0xffffff);

// 8. Yodelhorn Arch: start / finish
const yodelArch = kp({ id: 'frost_kt_yodelhorn_arch', label: 'Yodelhorn Arch', size: [18, 8, 2], tags: ['arch', 'start', 'finish', 'banner', 'scenery'],
  props: { width: N('Width (m)', 16, 8, 40, 0.5, 'Inside width (across X)') }, sizeFor: (p) => [num(p, 'width', 16) + 2, 8, 2],
  description: 'The festival start-and-finish arch: two log towers, a chequered banner, crossed alphorns and bunting over the road.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = num(part, 'width', 16); const wood = kit.soilInfo('wood')?.side || C.wood;
    for (const sx of [-1, 1]) { const t = kit.tiledBox(1.2, 7, 1.2, wood, {}); t.position.x = sx * (W / 2 + 0.6); g.add(t); const cap = kit.cone(1, 1.3, C.snow, 8); cap.position.set(sx * (W / 2 + 0.6), 7, 0); g.add(cap);
      const horn = kit.group(); const tube = kit.cyl(0.07, 0.14, 3, C.wood, 8); tube.rotation.z = sx * 1.1; horn.add(tube); const bell = kit.cone(0.32, 0.5, C.woodDark, 10); bell.position.set(sx * 1.4, -0.65, 0); bell.rotation.z = Math.PI + sx * 1.1; horn.add(bell); horn.position.set(sx * (W / 2 - 1.2), 5.2, 0.8); g.add(horn); }
    const ban = kit.box(W + 1.2, 1.2, 0.2, C.wool); ban.position.y = 6.2; g.add(ban); for (let i = 0; i < Math.floor(W); i++) { const c = kit.box(0.5, 0.5, 0.22, i % 2 ? 0xffffff : 0x22252c); c.position.set(-W / 2 + 0.5 + i, 6.5, 0); g.add(c); }
    return g; },
  colliders: (part) => { const W = num(part, 'width', 16); return [box(1.2, 7, 1.2, [-(W / 2 + 0.6), 0, 0]), box(1.2, 7, 1.2, [W / 2 + 0.6, 0, 0])]; } });
// Wave 4B (w4_retro): each piece is a REAL ribbon track piece (registerTrackPiece): the road comes with its machine
const TH = { theme: 'ice', surface: 'snow' };
const flags = (part, kit, g, grp, z, W) => { for (const sx of [-1, 1]) { const f = flag(kit, sx < 0 ? C.wool : C.gold, 2.4); f.position.set(sx * (W / 2 + 0.4), z.y, z.z); grp.add(f); } };
export const KART_PIECES = [
  trackPiece(avalancheChute, { ...TH, length: 16 }),
  trackPiece(mogulRun, { ...TH, length: 22, ops: (p, O) => [O.line(3), O.line(p.length - 6, { rise: 0.3, shape: 'waves', waves: 3 }), O.line(3)] }),
  trackPiece(icicleArch, { ...TH, length: 14 }),
  trackPiece(blackIce, { ...TH, fam: 'pads', props: { d: N('Ice length (m)', 12, 4, 40, 0.5, 'Along the road') }, ops: (p, O) => [O.line(3), O.line(p.d, { surf: 'ice' }), O.line(3)], mounts: () => [{ f: 0.5 }] }),
  trackPiece(kicker, { ...TH, fam: 'jumps', drop: ['power'], desc: 'A packed-snow ski jump with festival flags and a real gap: hit it at speed, trick in the air for a boost on landing.',
    props: { gap: N('Gap (m)', 9, 4, 18, 0.5, 'Length of the gap'), height: N('Lip height (m)', 2, 1, 4, 0.1, 'Height of the take-off') },
    geom: (p, O) => ({ segs: [{ ops: [O.line(2), O.line(4, { surf: 'boost' }), O.line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(4)], start: { p: [0, O.DECK_Y + p.height * 0.55, 15 + p.gap] }, openStart: false }] }),
    mounts: () => [], decorate: (part, kit, g, grp) => { const p = part.props || {}; flags(part, kit, g, grp, { y: +(p.height ?? 2), z: 14.6 }, +(p.width ?? 12)); } }),
  trackPiece(auroraGate, { ...TH, fam: 'pads', length: 12 }),
  trackPiece(verge, { ...TH, fam: 'scenery', edgeL: 'open', edgeR: 'open', length: 18, mounts: (p) => [{ f: 0.5, lat: p.width / 2 + 1.2 }, { f: 0.5, lat: -(p.width / 2 + 1.2) }] }),
  trackPiece(yodelArch, { ...TH, surface: 'tarmac', id: 'frost_kt_yodelhorn_arch', fam: 'basics', label: 'Yodelhorn Arch (finish line)', desc: 'A short straight whose yodelhorn arch stands over the start / finish line: lay it right after a Start Grid (the arch rises 4 m back, on the line). The race needs the kit Start Grid for its line and slots.', width: 14,
    props: { length: N('Length', 10, 6, 40, 1) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length)] }] }), mounts: () => [{ at: [0, 0, -4] }] }),
];

// ================================================================== full track: Yodelhorn Descent
// start arch on the summit grid -> black-ice hairpin -> ski-jump gap -> avalanche gully straight -> mogul run -> aurora gate bank ->
// icicle arch -> long sweep home past the lodge. Theme 'ice' walls; three sections are real ice (slippery: drift them).
export function yodelhornDescent() {
  const R = { surface: 'tarmac', theme: 'ice' }, I = { surface: 'ice', theme: 'ice' };
  const list = [
    ['kt_grid', { ...R, length: 24, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['frost_kt_yodelhorn_arch', { ...R, length: 10 }], ['frost_kt_black_ice', { ...R, d: 10 }],
    ['kt_curve_90_wide', { ...I, radius: 30, bank: 8 }], ['kt_ramp_down', { ...R, rise: -4, length: 22 }], ['frost_kt_ski_jump', { ...R, gap: 9, height: 2 }],
    ['frost_kt_avalanche_chute', { ...R, length: 22, period: 4 }], ['kt_bank_90', { ...R, radius: 26, bank: 24, edgeL: 'rail' }], ['frost_kt_snowbank_verge', { ...R, length: 24 }], ['kt_straight', { ...R, length: 40 }],
    ['kt_hairpin', { ...I, radius: 18, angle: 90 }], ['frost_kt_icicle_arch', { ...R, length: 20, period: 3 }], ['frost_kt_mogul_run', { ...R, length: 22 }], ['kt_straight', { ...R, length: 30 }], ['kt_ramp_up', { ...R, rise: 4, length: 22 }], ['kt_curve_90', { ...I, radius: 24 }],
    ['frost_kt_aurora_gate', { ...R, length: 20, radius: 4.5 }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, 6, 0], yaw: 0 }, 'yd', { back: 9, side: 13 }); // index 1 is the finish arch
  const { parts, lastOut } = layChain(list, { pos: [0, 6, 0], yaw: 0 }, 'yd');
  const close = closeChain(parts, lastOut, 'yd_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'ydx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const byIdx = parts.filter((q) => q.type !== 'frost_kt_yodelhorn_arch'); // placement indices below skip the finish arch piece
  const on = (idx, f, lat = 0, seg = 0) => { const p = byIdx[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0, dyaw = 0) => { const k = on(idx, f, lat); if (k) add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw + dyaw, props }); return k; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Yodelhorn Descent', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[1, 0.9], [8, 0.4]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(5, 0.55, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // scenery: snowfield below, pines, the lodge and grandstand by the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 80, sz = mx[1] - mn[1] + 80;
  add('frost_snowfield', [cx, -7, cz], { scale: [r3(sx / 10), 1, r3(sz / 10)] });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { const x = mn[0] - 30 + rnd() * (sx - 20), z = mn[1] - 30 + rnd() * (sz - 20); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 22) { near = true; break; } } if (!near) add(rnd() < 0.7 ? 'frost_pine_tree' : 'frost_laden_pine', [x, -6, z], { scale: [1.4, 1.4, 1.4] }); }
  { const k = on(0, 0.4, -16); if (k) { add('frost_chalet', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]], { yaw: k.yaw + 90 }); add('kart_grandstand', [k.pos[0] + 4, k.pos[1] - DECK_Y, k.pos[2] - 8], { yaw: k.yaw + 90, props: { length: 18 } }); add('frost_lantern_string', [k.pos[0] + 6, k.pos[1] - DECK_Y, k.pos[2] + 6], { yaw: k.yaw }); } }
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Frostfiddle Peaks: Yodelhorn Descent', franchise: 'frost',
    settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, weather: { snow: 0.4 }, objectives: [{ type: 'race', label: 'Finish the Yodelhorn Descent in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Yodelhorn Descent' } } }, parts: out,
  };
}
