// crumb Wave 4 kart content (docs/V3_WAVE4.md): three themed vehicles, eight kitchen track hazards and one full track.
//   Vehicles (defineVehicle): Biscuit Tin Bolt (kart: a round tin on cookie wheels), Gravy Boat (boat: the jug floats, its spout
//     is the bow), Fizz Bottle Rocket (rocket: a corked pop bottle; the one crumb ride that flies straight up).
//   Track hazards (kart physics reads def.hazard + kartHit(local) for any entity, so they sit on kt_ roads like the kit's own):
//     Hob Ring      a burner ring set in the road: flares on a beat       -> spin
//     Rolling Pin   rolls across the road and back                        -> squash
//     Syrup Spill   a golden puddle, always there                         -> stuck (slow)
//     Cleaver Gate  two cleavers chop down across the road in turn        -> squash
//     Toaster Jump  a pop-up toaster: drive over as it pops               -> launch
//     Whisk Spinner a whisk lying flat, sweeping round like a turnstile   -> spin
//     Sugar Chicane sugar cubes in a zig-zag: clip one and you wobble     -> bump / wobble
//     Kettle Vent   a kettle at the roadside blowing a steam jet across   -> wobble (and pushes karts sideways)
//   Every hazard keeps a per-kart cooldown, so a kart parked in one is not hit every frame.
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { beam as sugarBlock } from '../../collision/trackSolids.js';
import { box, cyl } from '../../collision/shapes.js';
import { Mech, num } from '../../parts/mech_util.js';
import { trackPiece, closeFit } from './retro.js';
import { layChain, closeChain } from '../../parts/kit_kart_track.js';
import { K, C, emis, glass, ball, cylC, coneC, torusC, cookie, toastSlice, sugarCube, rollingPinMesh, hobRing, whiskMesh, kettleMesh } from './models.js';

const TAU = Math.PI * 2;
const bx = (kit, w, h, d, c) => kit.mesh(new THREE.BoxGeometry(w, h, d), c); // centred box
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const RHYTHM = { period: N('Period (s)', 3, 0.8, 12, 0.1, 'Length of one cycle: learn the rhythm'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset within the cycle (0-1), to stagger copies') };

// ================================================================== vehicles
function tinKart(kit) {
  const F = K(kit); const g = kit.group();
  const tin = cylC(kit, 0.95, 0.95, 0.55, C.china, 24); tin.position.y = 0.6; g.add(tin);
  const rim = torusC(kit, 0.95, 0.06, C.porcelain); rim.rotation.x = Math.PI / 2; rim.position.y = 0.88; g.add(rim);
  const band = cylC(kit, 0.97, 0.97, 0.12, C.porcelain, 24); band.position.y = 0.5; g.add(band);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const dot = ball(kit, 0.07, C.pink); dot.position.set(Math.cos(a) * 0.97, 0.66, Math.sin(a) * 0.97); g.add(dot); }
  const seat = F.panel(0.7, 0.25, 0.6, C.cream, 0.08); seat.position.set(0, 0.85, -0.2); g.add(seat);
  const wheelBar = cylC(kit, 0.04, 0.04, 0.4, C.steelDark, 6); wheelBar.position.set(0, 1.1, 0.45); wheelBar.rotation.x = -0.5; g.add(wheelBar);
  const sw = torusC(kit, 0.18, 0.035, C.jam); sw.position.set(0, 1.25, 0.52); sw.rotation.x = -1.0; g.add(sw);
  for (const [x, z] of [[-0.95, 0.7], [0.95, 0.7], [-0.95, -0.7], [0.95, -0.7]]) {
    const w = cookie(kit, 0.36, 0.22); w.rotation.z = Math.PI / 2; w.position.set(x, 0.36, z); g.add(w);
  }
  const spoiler = toastSlice(kit, 1.2, 0.1, 0.4); spoiler.position.set(0, 1.05, -0.95); g.add(spoiler);
  g.userData.seat = [0, 1.05, -0.2];
  return g;
}
function gravyBoat(kit) {
  const g = kit.group();
  const hull = kit.mesh(new THREE.SphereGeometry(1, 20, 12, 0, TAU, Math.PI / 2, Math.PI / 2), C.porcelain); hull.scale.set(1.1, 0.7, 1.8); hull.rotation.x = Math.PI; hull.position.y = 0.7; g.add(hull);
  const lip = torusC(kit, 1, 0.07, C.china); lip.scale.set(1.1, 1.8, 1); lip.rotation.x = Math.PI / 2; lip.position.y = 0.7; g.add(lip);
  const spout = coneC(kit, 0.35, 1.0, C.porcelain, 12); spout.rotation.x = Math.PI / 2.2; spout.position.set(0, 0.75, 1.95); g.add(spout);
  const handle = torusC(kit, 0.45, 0.09, C.china); handle.position.set(0, 0.9, -1.85); g.add(handle);
  const gravy = cylC(kit, 0.95, 0.95, 0.05, C.tea, 20); gravy.scale.z = 1.7; gravy.position.y = 0.55; g.add(gravy);
  const bench = bx(kit, 1.4, 0.12, 0.4, C.wood); bench.position.set(0, 0.7, -0.3); g.add(bench);
  g.userData.seat = [0, 0.8, -0.3];
  return g;
}
function fizzRocket(kit) {
  const g = kit.group();
  const body = kit.mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 18), glass(kit, C.lime, 0.7)); body.position.y = 1.5; g.add(body);
  const neck = coneC(kit, 0.55, 0.9, glass(kit, C.lime, 0.7), 18); neck.position.y = 3.05; g.add(neck);
  const label = cylC(kit, 0.57, 0.57, 0.7, C.jam, 18); label.position.y = 1.6; g.add(label);
  const cork = cylC(kit, 0.2, 0.24, 0.35, C.crust, 10); cork.position.y = 3.6; g.add(cork);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; const fin = bx(kit, 0.08, 0.8, 0.6, C.jam); fin.position.set(Math.cos(a) * 0.6, 0.6, Math.sin(a) * 0.6); fin.rotation.y = -a; g.add(fin); }
  for (let i = 0; i < 7; i++) { const b = ball(kit, 0.07 + (i % 3) * 0.03, C.frost); b.position.set(Math.sin(i * 2.3) * 0.3, 0.8 + i * 0.3, Math.cos(i * 2.3) * 0.3); g.add(b); }
  const flame = kit.mesh(new THREE.ConeGeometry(0.35, 0.9, 10), emis(kit, C.butterMelt, 1.2)); flame.rotation.x = Math.PI; flame.position.y = -0.1; g.add(flame);
  g.userData.seat = [0, 2.2, 0.62];
  return g;
}
export const biscuitBolt = defineVehicle({ id: 'crumb_vh_biscuit_bolt', label: 'Biscuit Tin Bolt', class: 'kart', franchise: 'crumb', stats: { top: 21, acc: 3.4, turn: 2.2, mass: 3, hull: 4 }, traits: ['drift'], tier: 1,
  description: 'A round blue biscuit tin on four cookie wheels with a toast spoiler: light, grippy and quick off the line. Press Interact next to it to get in', tags: ['crumb', 'kart', 'tin', 'biscuit'], buildMesh: (kit) => tinKart(kit) });
export const gravyBoatV = defineVehicle({ id: 'crumb_vh_gravy_boat', label: 'Gravy Boat', class: 'boat', franchise: 'crumb', stats: { top: 11, acc: 2.2, turn: 1.5, mass: 4, hull: 5 }, traits: ['steady'], tier: 0, water: 'float',
  description: 'A china gravy jug big enough to sit in: floats on soup lakes and broth rivers, the spout cuts the waves. Press Interact next to it to get in', tags: ['crumb', 'boat', 'gravy', 'soup'], buildMesh: (kit) => gravyBoat(kit) });
export const fizzRocketV = defineVehicle({ id: 'crumb_vh_fizz_rocket', label: 'Fizz Bottle Rocket', class: 'rocket', franchise: 'crumb', stats: { top: 24, acc: 4, turn: 1.6, mass: 2, hull: 2 }, traits: ['fizz'], tier: 2,
  description: 'A corked pop bottle with jam-red fins: shake it, pop the cork and ride the fizz straight up to the high shelves. Press Interact next to it to get in', tags: ['crumb', 'rocket', 'fizz', 'bottle'], buildMesh: (kit) => fizzRocket(kit) });
export const VEHICLES = [biscuitBolt, gravyBoatV, fizzRocketV].filter(Boolean);

// ================================================================== hazards
class Hazard extends Mech {
  constructor(part, ctx) { super(part, ctx); this.period = Math.max(0.5, num(part, 'period', this.def?.period0 || 3)); this.phase = num(part, 'phase', 0); this._cd = new WeakMap(); this.alwaysActive = true; }
  get cycle() { const t = (this.ctx.time ?? this.t) / this.period + this.phase; return t - Math.floor(t); }
  kartHit(l, body) {
    const k = body || this; const now = this.ctx.time ?? this.t; const until = this._cd.get(k) || 0; if (now < until) return null;
    const r = this.hit(l, this.cycle); if (r) { this._cd.set(k, now + (typeof r === 'object' ? 0.6 : 1.0)); this.onKartHit?.(r); }
    return r;
  }
  hit() { return null; }
  step(dt) { this.anim?.(dt, this.cycle); if (!this.player?.mounted) this.onFoot?.(dt, this.cycle); } // karts get kartHit; onFoot is for walkers only
  // the hero on foot: the same rhythm, gentler outcome
  footLocal() { const p = this.playerLocal(); return p && Math.abs(p.y) < 3 ? p : null; }
  sfxAt(name, o = {}) { try { this.ctx.audio?.play?.(name, { pos: this.pos, ...o }); } catch (e) { /* */ } }
  puff(kind, y = 0.6, o = {}) { try { this.ctx.particles?.burst?.(kind, this.pos.clone().setY(this.pos.y + y), o); } catch (e) { /* */ } }
}
const hz = (o) => ({ category: 'sports', scaleMode: 'none', tier: 1, franchise: 'crumb', w4: true, kartHazard: true, ...o, tags: ['kart', 'track', 'hazards', 'kitchen', ...(o.tags || [])], family: 'hazards', props: { ...RHYTHM, ...(o.props || {}) } });

// ---- Hob Ring: a burner sunk into the road; it flares for the last third of the cycle
class HobHazard extends Hazard {
  hot(q) { return q > 0.62 && q < 0.95; }
  anim(dt, q) { const r = this.refs; const on = this.hot(q), warn = q > 0.45 && !on; if (r.flame) { r.flame.visible = on; r.flame.scale.y = 1 + 0.3 * Math.sin(this.t * 30); } if (r.glow) r.glow.material.emissiveIntensity = on ? 1.4 : warn ? 0.4 + 0.4 * Math.sin(this.t * 20) : 0.1; if (on && !this._lit) this.sfxAt('fire', { volume: 0.5 }); this._lit = on; }
  hit(l, q) { return this.hot(q) && Math.hypot(l.x, l.z) < 2.6 && l.y < 2 ? 'spin' : null; }
  onFoot(dt, q) { const p = this.footLocal(); if (p && this.hot(q) && Math.hypot(p.x, p.z) < 2.4 && p.y < 1.5) this.player?.hurt?.(1, { from: this.pos, kind: 'fire' }); }
}
const hobHazard = hz({
  id: 'crumb_kh_hob_ring', label: 'Hob Ring Hazard', size: [5.6, 0.4, 5.6], period0: 3, tags: ['fire', 'hob'],
  description: 'A big gas ring set flush into the road. It flickers, then flares blue-orange for a second: drive through on the dark beat or spin out.',
  buildMesh: (part, kit) => { const g = kit.group(); const plate = cylC(kit, 2.8, 2.8, 0.12, C.hob, 28); plate.position.y = 0.06; g.add(plate); const ring = hobRing(kit, 2.2, false); ring.position.y = 0.13; g.add(ring);
    const glowM = emis(kit, C.ember, 0.1); const glow = kit.mesh(new THREE.TorusGeometry(1.6, 0.12, 8, 32), glowM); glow.rotation.x = Math.PI / 2; glow.position.y = 0.18; g.add(glow);
    const fl = kit.group(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const f = kit.mesh(new THREE.ConeGeometry(0.22, 1.1, 6), emis(kit, i % 2 ? 0x6fb6ff : C.ember, 1.3)); f.position.set(Math.cos(a) * 1.6, 0.7, Math.sin(a) * 1.6); fl.add(f); } fl.visible = false; g.add(fl);
    g.userData.refs = { flame: fl, glow }; return g; },
  colliders: () => [], create: (part, ctx) => new HobHazard(part, ctx), hazard: 'crumb_hob',
});

// ---- Rolling Pin: rolls across the road (local x) and back
class PinHazard extends Hazard {
  x(q) { const w = num(this.part, 'width', 14) / 2; return Math.sin(q * TAU) * w; }
  anim(dt, q) { const r = this.refs; if (!r.pin) return; const x = this.x(q); r.pin.position.x = x; r.roll.rotation.x = 0; r.roll.rotation.z = 0; r.spin.rotation.z = -x / 0.7; }
  hit(l, q) { const x = this.x(q); return Math.abs(l.x - x) < 1.4 && Math.abs(l.z) < 4.2 && l.y < 2 ? 'squash' : null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const pinHazard = hz({
  id: 'crumb_kh_rolling_pin', label: 'Rolling Pin Sweep', size: [14, 1.6, 8], period0: 4, tags: ['rolling pin', 'crush'],
  props: { width: N('Road width (m)', 14, 6, 24, 0.5, 'How far it rolls each way') },
  sizeFor: (part) => [num(part, 'width', 14), 1.6, 8],
  description: 'A giant rolling pin rolls across the road and back like a steamroller. Time the gap behind it, or get flattened (squash).',
  buildMesh: (part, kit) => { const g = kit.group(); const pin = kit.group(); pin.position.y = 0.7; const spin = kit.group(); const rp = rollingPinMesh(kit, 8, 0.7); rp.rotation.y = Math.PI / 2; spin.add(rp); const roll = kit.group(); roll.add(spin); pin.add(roll); g.add(pin);
    for (const s of [-1, 1]) { const post = cylC(kit, 0.12, 0.12, 1.2, C.wood, 8); post.position.set(s * (num(part, 'width', 14) / 2 + 0.8), 0.6, 4.4); g.add(post); const cap = ball(kit, 0.22, C.jam); cap.position.set(s * (num(part, 'width', 14) / 2 + 0.8), 1.25, 4.4); g.add(cap); }
    g.userData.refs = { pin, roll, spin }; return g; },
  colliders: (part) => [-1, 1].map(s => cyl(0.16, 1.45, [s * (num(part, 'width', 14) / 2 + 0.8), 0, 4.4])),
  create: (part, ctx) => new PinHazard(part, ctx), hazard: 'crumb_pin',
});

// ---- Syrup Spill: always sticky
class SyrupHazard extends Hazard {
  anim(dt) { const r = this.refs; if (r.top) r.top.scale.setScalar(1 + 0.02 * Math.sin(this.t * 2)); }
  hit(l) { const w = num(this.part, 'w', 6) / 2, d = num(this.part, 'd', 8) / 2; return Math.abs(l.x) < w && Math.abs(l.z) < d && l.y < 1.2 ? 'stuck' : null; }
  // walkers: the kart result (spin / stuck) through systems/hazards.js, the same zone and timing as karts
}
const syrupHazard = hz({
  id: 'crumb_kh_syrup_spill', label: 'Syrup Spill', size: [6, 0.2, 8], tags: ['syrup', 'slow', 'sticky'],
  props: { w: N('Width (m)', 6, 2, 16, 0.5, 'Puddle width'), d: N('Length (m)', 8, 2, 20, 0.5, 'Puddle length') },
  sizeFor: (part) => [num(part, 'w', 6), 0.2, num(part, 'd', 8)],
  description: 'A golden syrup puddle across part of the road. Karts that drive in get stuck to a crawl: steer round it or hop over the edge.',
  buildMesh: (part, kit) => { const g = kit.group(); const w = num(part, 'w', 6), d = num(part, 'd', 8); const top = kit.group(); const m = glass(kit, C.butterDark, 0.85);
    const base = kit.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 28), m); base.scale.set(w, 1, d); base.position.y = 0.05; top.add(base);
    for (let i = 0; i < 6; i++) { const b = kit.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16), m); const s = 0.25 + (i % 3) * 0.1; b.scale.set(w * s, 1, d * s); b.position.set(Math.sin(i * 2.1) * w * 0.45, 0.05, Math.cos(i * 1.7) * d * 0.45); top.add(b); }
    const shine = kit.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 16), emis(kit, C.butterMelt, 0.4)); shine.scale.set(w * 0.3, 1, d * 0.15); shine.position.set(-w * 0.12, 0.1, -d * 0.1); top.add(shine);
    g.add(top); g.userData.refs = { top }; return g; },
  colliders: () => [], create: (part, ctx) => new SyrupHazard(part, ctx), hazard: 'crumb_syrup',
});

// ---- Cleaver Gate: two cleavers chop down across the road, left then right
class CleaverHazard extends Hazard {
  down(q, side) { const o = side < 0 ? 0 : 0.5; const k = (q - o + 1) % 1; return k < 0.08 ? k / 0.08 : k < 0.3 ? 1 : k < 0.5 ? 1 - (k - 0.3) / 0.2 : 0; }
  anim(dt, q) { const r = this.refs; for (const s of [-1, 1]) { const piv = s < 0 ? r.l : r.r; if (piv) piv.rotation.z = -s * (1 - this.down(q, s)) * 1.2; } const d = this.down(q, -1) > 0.98 || this.down(q, 1) > 0.98; if (d && !this._thud) { this.sfxAt('thud', { volume: 0.6 }); this.puff('poof', 0.2, { count: 6 }); } this._thud = d; }
  hit(l, q) { const w = num(this.part, 'width', 14) / 2; if (Math.abs(l.z) > 1.2 || l.y > 2.5) return null; for (const s of [-1, 1]) if (this.down(q, s) > 0.85 && s * l.x > 0 && s * l.x < w) return 'squash'; return null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const cleaverHazard = hz({
  id: 'crumb_kh_cleaver_gate', label: 'Cleaver Gate', size: [14, 7, 2], period0: 3.2, tags: ['cleaver', 'crush', 'gate'],
  props: { width: N('Road width (m)', 14, 6, 24, 0.5, 'Span of the gate') }, sizeFor: (part) => [num(part, 'width', 14), 7, 2],
  description: 'An arch with two giant cleavers that chop down across the road, left half then right half. Take the side that just lifted.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const w = num(part, 'width', 14);
    for (const s of [-1, 1]) { const post = F.panel(0.8, 6.4, 0.8, C.wood, 0.1); post.position.set(s * (w / 2 + 0.6), 0, 0); g.add(post); }
    const beam = F.panel(w + 2.2, 0.7, 0.9, C.woodDark, 0.12); beam.position.y = 6.3; g.add(beam);
    const mk = (s) => { const piv = kit.group(); piv.position.set(s * (w / 2), 6.2, 0); const blade = bx(kit, w / 2 - 0.2, 4.2, 0.14, C.steel); blade.position.set(-s * (w / 4), -3.4, 0); piv.add(blade); const edge = bx(kit, w / 2 - 0.2, 0.2, 0.16, C.porcelain); edge.position.set(-s * (w / 4), -5.45, 0); piv.add(edge); const hole = cylC(kit, 0.35, 0.35, 0.18, C.woodDark, 12); hole.rotation.x = Math.PI / 2; hole.position.set(-s * 0.9, -2, 0); piv.add(hole); g.add(piv); return piv; };
    g.userData.refs = { l: mk(-1), r: mk(1) }; return g; },
  colliders: (part) => { const w = num(part, 'width', 14); return [box(0.8, 6.4, 0.8, [-(w / 2 + 0.6), 0, 0]), box(0.8, 6.4, 0.8, [w / 2 + 0.6, 0, 0]), box(w + 2.2, 0.7, 0.9, [0, 6.3, 0])]; },
  create: (part, ctx) => new CleaverHazard(part, ctx), hazard: 'crumb_cleaver',
});

// ---- Toaster Jump: pops up on the beat; hit the slot as it pops to fly
class ToasterHazard extends Hazard {
  pop(q) { return q > 0.8 ? (q - 0.8) / 0.2 : 0; }
  anim(dt, q) { const r = this.refs; const p = this.pop(q); if (r.toast) r.toast.position.y = 0.6 + p * 1.6; if (r.lever) r.lever.position.y = 1.7 - (q < 0.8 ? q / 0.8 : 1 - p) * 0.9; if (p > 0 && !this._pop) { this.sfxAt('spring', { volume: 0.5 }); this.puff('sparkle', 1.5, { count: 6 }); } this._pop = p > 0; }
  hit(l, q) { return Math.abs(l.x) < 2.6 && Math.abs(l.z) < 1.6 && l.y < 2.2 ? (this.pop(q) > 0 ? { launch: num(this.part, 'power', 22) } : 'bump') : null; }
  onFoot(dt, q) { const p = this.footLocal(); if (p && this.pop(q) > 0 && Math.abs(p.x) < 2.4 && Math.abs(p.z) < 1.4 && p.y < 1.6) this.player?.bounce?.(16); }
}
const toasterHazard = hz({
  id: 'crumb_kh_toaster_jump', label: 'Toaster Jump', size: [5.6, 2.4, 3.4], period0: 2.5, tags: ['toaster', 'launch', 'jump'],
  props: { power: N('Launch power', 22, 8, 40, 1, 'Upward speed when it pops') },
  description: 'A chrome toaster laid in a ramp. Drive over it as the toast pops and you are fired into the air; hit it early and you just bump.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const body = F.panel(5.2, 1.2, 3.0, C.steel, 0.35); g.add(body);
    const slot = bx(kit, 4.2, 0.1, 1.1, C.black); slot.position.y = 1.22; g.add(slot); const toast = kit.group(); const sl = toastSlice(kit, 4, 0.5, 1.4); sl.rotation.x = -Math.PI / 2; toast.add(sl); toast.position.y = 0.6; g.add(toast);
    const lever = bx(kit, 0.4, 0.2, 0.4, C.jam); lever.position.set(2.7, 1.7, 0); g.add(lever); const dial = cylC(kit, 0.25, 0.25, 0.1, C.hob, 12); dial.rotation.z = Math.PI / 2; dial.position.set(2.62, 0.6, 0.8); g.add(dial);
    g.userData.refs = { toast, lever }; return g; },
  colliders: () => [box(5.2, 1.2, 3)], create: (part, ctx) => new ToasterHazard(part, ctx), hazard: 'crumb_toaster',
});

// ---- Whisk Spinner: a whisk lying flat, sweeping round its hub
class WhiskHazard extends Hazard {
  ang(q) { return q * TAU; }
  anim(dt, q) { if (this.refs.arm) this.refs.arm.rotation.y = this.ang(q); }
  // p3_motion_cam: what the arm IS at distance t from the hub (whiskMesh(len = L / 1.2) lying flat): a thin handle to 0.35 len,
  // then the balloon of loops (widest 0.2 len at 0.71 len, closed at 1.09 len). Hits test that profile plus the body's reach, so
  // nothing pricks beside the bare handle or past the tip
  _near(x, z, a, reach) { const len = num(this.part, 'length', 6) / 1.2, end = 1.09 * len; for (const s of [1, -1]) { const ax = Math.sin(a) * s, az = Math.cos(a) * s; const t = Math.max(0, Math.min(end, x * ax + z * az)); const u = (t - 0.71 * len) / (0.38 * len), w = Math.max(t < 0.35 * len ? 0.06 * len : 0, Math.abs(u) < 1 ? 0.2 * len * Math.sqrt(1 - u * u) : 0); if (Math.hypot(x - ax * t, z - az * t) < w + reach) return t; } return -1; }
  hit(l, q) { return l.y < 1.8 && this._near(l.x, l.z, this.ang(q), 0.75) >= 0 ? 'spin' : null; }
  onFoot(dt, q) { const p = this.footLocal(); if (!p || p.y >= 1.2) return; const a = this.ang(q), t = this._near(p.x, p.z, a, 0.4); if (t > 0.5) { const s = Math.cos(a) * p.z + Math.sin(a) * p.x >= 0 ? 1 : -1; this.player?.hurt?.(1, { from: this.world(Math.sin(a) * s * t, 0.5, Math.cos(a) * s * t) }); } }
}
const whiskHazard = hz({
  id: 'crumb_kh_whisk_spinner', label: 'Whisk Spinner', size: [12, 1.6, 12], period0: 4, tags: ['whisk', 'spin', 'sweeper'],
  props: { length: N('Arm length (m)', 6, 3, 10, 0.5, 'Reach of each whisk from the hub') }, sizeFor: (part) => { const L = num(part, 'length', 6) * 2; return [L, 1.6, L]; },
  description: 'Two whisks joined at a hub, lying flat and sweeping round like a turnstile. Slip through behind an arm or get spun.',
  buildMesh: (part, kit) => { const g = kit.group(); const L = num(part, 'length', 6); const hub = cylC(kit, 0.6, 0.7, 0.9, C.jam, 16); hub.position.y = 0.45; g.add(hub); const cap = ball(kit, 0.4, C.porcelain); cap.position.y = 0.95; g.add(cap);
    const arm = kit.group(); arm.position.y = 0.6; for (const s of [1, -1]) { const w = whiskMesh(kit, L / 1.2); w.rotation.x = s * Math.PI / 2; w.position.z = s * L * 0.02; w.scale.setScalar(1); arm.add(w); } g.add(arm);
    g.userData.refs = { arm }; return g; },
  colliders: () => [cyl(0.7, 0.9)], create: (part, ctx) => new WhiskHazard(part, ctx), hazard: 'crumb_whisk',
});

// ---- Sugar Chicane: a zig-zag of sugar cubes (solid on foot, wobble for karts)
const CUBES = [[-4, -6], [-2, -6], [2, -2], [4, -2], [-4, 2], [-2, 2], [2, 6], [4, 6]];
class SugarHazard extends Hazard {
  anim() {}
  hit(l) { for (const [x, z] of CUBES) { const dx = Math.abs(l.x - x), dz = Math.abs(l.z - z); if (dx < 1.5 && dz < 1.5 && l.y < 2) return dx < 1.1 && dz < 1.1 ? 'bump' : 'wobble'; } return null; }
  onKartHit() { this.puff('sparkle', 0.8, { count: 5, color: 0xffffff }); }
}
const sugarHazard = hz({
  id: 'crumb_kh_sugar_chicane', label: 'Sugar Cube Chicane', size: [10, 1.4, 14], tags: ['sugar', 'chicane', 'bump'],
  description: 'Pairs of sugar cubes set in a zig-zag down the road. Thread the line; clip a cube and you bump and wobble (and leave a sugary sparkle).',
  buildMesh: (part, kit) => { const g = kit.group(); CUBES.forEach(([x, z], i) => { const c = sugarCube(kit, 1.3); c.position.set(x, 0, z); c.rotation.y = i * 0.3; g.add(c); }); return g; },
  colliders: () => CUBES.map(([x, z], i) => sugarBlock(1.3, 1.3, 1.3, [x, 0, z], i * 0.3)), create: (part, ctx) => new SugarHazard(part, ctx), hazard: 'crumb_sugar',
});

// ---- Kettle Vent: steam jets across the road (local -x) on the beat
class KettleHazard extends Hazard {
  on(q) { return q > 0.5 && q < 0.85; }
  anim(dt, q) { const r = this.refs; const on = this.on(q); if (r.jet) { r.jet.visible = on; if (on) r.jet.scale.set(1 + 0.1 * Math.sin(this.t * 30), 1, 1 + 0.1 * Math.sin(this.t * 25)); } if (r.lid) r.lid.position.y = 2.25 + (q > 0.4 && !on ? Math.abs(Math.sin(this.t * 30)) * 0.08 : 0); if (on && !this._on) this.sfxAt('steam', { volume: 0.5 }); this._on = on; }
  hit(l, q) { const R = num(this.part, 'reach', 12); return this.on(q) && l.x < -1 && l.x > -1 - R && Math.abs(l.z) < 1.6 && l.y < 3 ? 'wobble' : null; }
  onKartHit() { /* sideways shove is the wobble itself */ }
  onFoot(dt, q) { const p = this.footLocal(); const R = num(this.part, 'reach', 12); if (p && this.on(q) && p.x < -1 && p.x > -1 - R && Math.abs(p.z) < 1.4 && p.y < 2.5) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.player?.addExternalVelocity?.(new THREE.Vector3(-c * 9 * dt * 6, 0, s * 9 * dt * 6)); } }
}
const kettleHazard = hz({
  id: 'crumb_kh_kettle_vent', label: 'Kettle Vent', size: [3, 3, 3], period0: 3, tags: ['kettle', 'steam', 'wind'],
  props: { reach: N('Steam reach (m)', 12, 4, 24, 0.5, 'How far across the road the jet blows') },
  description: 'A kettle at the roadside whose spout points across the track. When it whistles a steam jet blasts over the road: karts wobble, walkers are shoved.',
  buildMesh: (part, kit) => { const g = kit.group(); const k = kettleMesh(kit, 1.6); k.rotation.y = -Math.PI / 2; g.add(k); const lid = kit.group(); lid.position.y = 2.25; g.add(lid);
    const R = num(part, 'reach', 12); const jet = kit.mesh(new THREE.CylinderGeometry(1.4, 0.3, R, 12, 1, true), glass(kit, C.frost, 0.35)); jet.rotation.z = Math.PI / 2; jet.position.set(-1 - R / 2, 1.4, 0); jet.visible = false; g.add(jet);
    g.userData.refs = { jet, lid }; return g; },
  colliders: () => [cyl(1.2, 2.2)], create: (part, ctx) => new KettleHazard(part, ctx), hazard: 'crumb_kettle',
});

// Wave 4B (w4_retro): every hazard is a REAL ribbon track piece now (registerTrackPiece): the road comes with its kitchen machine.
const TH = { theme: 'candy' };
const side = (p, k = 2) => p.width / 2 + k;
export const KART_HAZARDS = [
  trackPiece(hobHazard, { ...TH, length: 18, mounts: () => [{ f: 0.3, lat: -3.5 }, { f: 0.7, lat: 3.5, props: { phase: 0.5 } }] }),
  trackPiece(pinHazard, { ...TH, length: 16 }),
  trackPiece(syrupHazard, { ...TH, length: 20, map: { w: 'syrupW', d: 'syrupL' }, props: { syrupW: N('Puddle width (m)', 5, 2, 12, 0.5, 'Leaves a clean line on the other side'), syrupL: N('Puddle length (m)', 9, 2, 18, 0.5) }, mounts: () => [{ f: 0.5, lat: 3.5 }] }),
  trackPiece(cleaverHazard, { ...TH, length: 16 }),
  trackPiece(toasterHazard, { ...TH, fam: 'jumps', length: 16, props: { power: N('Launch power', 16, 8, 40, 1, 'Upward speed when it pops') } }),
  trackPiece(whiskHazard, { ...TH, length: 18, map: { length: 'arm' }, props: { arm: N('Arm length (m)', 5, 3, 8, 0.5, 'Reach of each whisk from the hub') } }),
  trackPiece(sugarHazard, { ...TH, length: 20 }),
  trackPiece(kettleHazard, { ...TH, length: 20, props: { reach: N('Steam reach (m)', 16, 4, 24, 0.5, 'How far across the road the jet blows') }, mounts: (p) => [{ f: 0.5, lat: side(p), yaw: 90 }] }),
];

// The full Sunday Roast Raceway route, laid from the crumb kitchen pieces (used by showcases.js)
export function racewayTrack(base = 1) {
  const T = (o = {}) => ({ theme: 'candy', ...o });
  const list = [
    ['kt_grid', T({ length: 34, gridSlots: 8, edgeL: 'wall', edgeR: 'wall' })], ['crumb_kh_hob_ring', T({ length: 18 })],
    ['kt_curve_90', T({ radius: 24, bank: 10 })], ['crumb_kh_syrup_spill', T({ length: 20 })], ['crumb_kh_sugar_chicane', T({ length: 20 })],
    ['kt_bank_90', T({ radius: 22, bank: 22, edgeL: 'rail' })], ['crumb_kh_whisk_spinner', T({ length: 18, period: 5 })], ['crumb_kh_rolling_pin', T({ length: 16 })], ['crumb_kh_cleaver_gate', T({ length: 16 })], ['kt_straight', T({ length: 10 })],
    ['kt_ramp_up', T({ rise: 4, length: 18 })], ['kt_curve_90', T({ radius: 22 })], ['crumb_kh_toaster_jump', T({ length: 16, period: 2 })], ['kt_ramp_down', T({ rise: -4, length: 18 })], ['kt_straight', T({ length: 10 })],
    ['kt_hairpin', T({ radius: 16, angle: 90 })], ['crumb_kh_kettle_vent', T({ length: 20 })],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, base, 0], yaw: 0 }, 'srr', { back: 9, side: 14 });
  const { parts, lastOut } = layChain(list, { pos: [0, base, 0], yaw: 0 }, 'srr');
  const close = closeChain(parts, lastOut, 'srr_close'); if (close) { close.props = { ...close.props, theme: 'candy' }; parts.push(close); }
  return parts;
}
