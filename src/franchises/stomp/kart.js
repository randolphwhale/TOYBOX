// stomp Wave 4 racing layer (docs/V3_WAVE4.md): rides (defineVehicle), eight themed kart track pieces (REAL ribbon pieces through
// trackPiece / registerTrackPiece: the road comes with its machine) and the full track "Rush Hour Rampage" (a monster-truck race).
// Kart pieces act on any kart through the kart kit's duck-typed API: hazards set def.hazard and answer kartHit(local, kart) (spin |
// tumble | squash | wobble | {launch}); boost pieces call kart.boost(secs, power, src) on karts found with entitiesInRadius(isKart).
//   Rides: Boulevard Bumper (kart: rubber bumpers, bounces off walls), Micro Racer (pocket kart: tiny and twitchy, fits pipes),
//          Brontide Basher (monster truck: crushes small foes and toy buildings), Longlegs (stride mech, the class-unique stomp ride:
//          strides over a toy-town block, stamps Corps units flat).
//   Pieces: City Grid (start / finish with tram rails and countdown lights), Skyscraper Wall-Ride (near-vertical bank up a tower face),
//          Subway Dive (down into a tunnel: a tram crosses on a beat: squash), Kaiju Footfall Zone (a giant foot stamps on glowing
//          marks in turn), Collapsing Flyover (an overpass shedding chunks: tumble), Canal Jump (kicker over a canal), Shrink Tunnel
//          (the lane narrows through a size-ray arch: a pocket-size speed burst), Rooftop Hop (two gaps between rooftops).
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { box, cyl } from '../../collision/shapes.js';
import { Mech, num } from '../../parts/mech_util.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { C, ball, cylC, coneC, torusC, at, windows, toyTower } from './models.js';
import { trackPiece, closeFit } from './retro.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const RHYTHM = { period: N('Period (s)', 3, 0.8, 12, 0.1, 'Length of one cycle'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') };
const glow = (kit, c, i = 1) => kit.mat(c, { emissive: c, emissiveIntensity: i });

// ================================================================== rides
const bumperRec = { id: 'stomp_vh_boulevard_bumper', label: 'Boulevard Bumper', class: 'kart', franchise: 'stomp', model: { style: 'sprocket', c: C.hazard, a: C.ink, d: 0x2a2c34 },
  stats: { top: 19, acc: 3.4, turn: 2.0, mass: 4, hull: 6 }, traits: ['bumper'], tier: 1, tags: ['stomp', 'kart', 'taxi', 'bumper'],
  description: 'Boulevard Bumper: a chequered toy taxi-kart wrapped in rubber bumpers. No drift: it bounces off walls, rivals and parked cars instead. Press Interact next to it to get in' };
export const boulevardBumper = defineVehicle({ ...bumperRec, buildMesh: (kit, part) => { const o = BUILDERS.kart(kit, bumperRec.model, part, bumperRec);
  const ring = torusC(kit, 1.05, 0.12, C.ink, undefined, 24); ring.rotation.x = Math.PI / 2; ring.scale.set(0.85, 1.25, 1); ring.position.y = 0.45; o.add(ring);
  const sign = kit.roundedBox(0.5, 0.22, 0.2, 0.05, glow(kit, C.hazard, 0.6)); sign.position.set(0, 1.25, -0.3); o.add(sign); for (let i = 0; i < 4; i++) o.add(at(kit.box(0.1, 0.06, 0.21, i % 2 ? C.ink : C.white), -0.15 + i * 0.1, 1.27, -0.3)); return o; } });
const microRec = { id: 'stomp_vh_micro_racer', label: 'Micro Racer', class: 'kart', franchise: 'stomp', model: { style: 'sprocket', c: C.pink, a: C.white, d: 0x2a2c34 },
  stats: { top: 22, acc: 3.8, turn: 2.6, mass: 1, hull: 2 }, traits: ['pipes'], tier: 1, tags: ['stomp', 'kart', 'tiny', 'pocket', 'scale'], body: { radius: 0.45, height: 0.6 },
  description: 'Micro Racer: a pocket-size wind-up racer from Professor Minim\'s lab. Tiny and twitchy, it fits drain pipes and dollhouse doors. Press Interact next to it to squeeze in' };
export const microRacer = defineVehicle({ ...microRec, buildMesh: (kit, part) => { const o = BUILDERS.kart(kit, microRec.model, part, microRec); o.scale.setScalar(0.55);
  const key = kit.group(); key.position.set(0, 0.9, -0.9); key.add(at(kit.box(0.05, 0.05, 0.3, C.gold), 0, 0, 0)); for (const sx of [-1, 1]) key.add(at(ball(kit, 0.12, C.gold), sx * 0.13, 0, -0.18)); o.add(key); const g = kit.group(o); return g; } });
const basherRec = { id: 'stomp_vh_brontide_basher', label: 'Brontide Basher', class: 'buggy', franchise: 'stomp', model: { style: 'monster', c: C.green, a: C.purple, t: C.hazard },
  stats: { top: 17, acc: 3.2, turn: 1.3, mass: 9, hull: 10 }, traits: ['crush'], tier: 2, tags: ['stomp', 'monster truck', 'truck', 'crush', 'kaiju'], body: { radius: 1.4, height: 2.6, step: 1.0 },
  description: 'Brontide Basher: a monster truck dressed as a kaiju, spikes down its cab and a tail on the tow hitch. Rolls over parked cars and crushes small foes and toy buildings; Special toggles rear steer. Press Interact next to it to climb up' };
export const brontideBasher = defineVehicle({ ...basherRec, seat: [0, 2.2, -0.2], buildMesh: (kit, part) => { const o = BUILDERS.buggy(kit, basherRec.model, part, basherRec);
  for (let i = 0; i < 5; i++) { const sp = coneC(kit, 0.16 - i * 0.015, 0.4, C.purple, 5); sp.position.set(0, 2.55 - i * 0.05, 0.6 - i * 0.45); sp.rotation.x = -0.4; o.add(sp); }
  const tail = kit.group(); tail.position.set(0, 1.6, -1.7); for (let i = 0; i < 4; i++) tail.add(at(kit.blob(0.24 - i * 0.04, i % 2 ? C.greenDark : C.green, undefined, 1, 0.9, 1.5), 0, -i * 0.08, -i * 0.35)); o.add(tail);
  const eyes = kit.eyes ? kit.eyes(0.12, 0.2) : null; if (eyes) { eyes.position.set(0, 2.0, 1.25); o.add(eyes); } return o; } });
const longlegsRec = { id: 'stomp_vh_longlegs', label: 'Longlegs Stride Mech', class: 'mech', franchise: 'stomp', model: { style: 'tall', c: C.corps, a: C.hazard, t: C.white },
  stats: { top: 9, acc: 1.6, turn: 1.9, mass: 9, hull: 12, step: 2.4, jets: 0 }, traits: ['fist'], tier: 2, tags: ['stomp', 'mech', 'walker', 'stride', 'giant', 'class unique'], body: { radius: 1.2, height: 4.6, step: 2.4 },
  description: 'Longlegs: the Defence Corps stride mech on stilt legs. Steps straight over toy-town blocks (2.4 m steps), stamps Corps units flat and punches with Attack. The stomp class-unique ride. Press Interact next to it to climb aboard' };
export const longlegs = defineVehicle({ ...longlegsRec, buildMesh: (kit, part) => { const o = BUILDERS.mech(kit, longlegsRec.model, part, longlegsRec);
  for (const sx of [-1, 1]) { const st = kit.box(0.18, 1.6, 0.18, C.hazard); st.position.set(sx * 0.55, 0, 0); o.add(st); for (let i = 0; i < 4; i++) o.add(at(kit.box(0.19, 0.12, 0.19, C.ink), sx * 0.55, 0.2 + i * 0.4, 0)); }
  const lamp = ball(kit, 0.16, C.lemon, { emissive: C.lemon, emissiveIntensity: 0.8 }); lamp.position.set(0, 4.3, 0.6); o.add(lamp); return o; } });
export const RIDES2 = [boulevardBumper, microRacer, brontideBasher, longlegs].filter(Boolean);

// ================================================================== kart piece machines (rigs)
const karts = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e?.isKart && e.alive !== false) || []; } catch (e) { return []; } };
class Piece extends Mech {
  constructor(part, ctx) { super(part, ctx); this.period = Math.max(0.5, num(part, 'period', (this.def || DEFS[part.type])?.period0 || 3)); this.phase = num(part, 'phase', 0); this._cd = new WeakMap(); this.alwaysActive = true; this.refs = this.object3D.userData?.refs || {}; }
  get cycle() { const t = (this.ctx.time ?? this.t) / this.period + this.phase; return t - Math.floor(t); }
  kartHit(l, body) {
    const k = body || this; const now = this.ctx.time ?? this.t; if (now < (this._cd.get(k) || 0)) return null;
    const r = this.hit(l, this.cycle, k); if (r) this._cd.set(k, now + (typeof r === 'object' ? 0.6 : 1.0)); return r;
  }
  hit() { return null; }
  step(dt) { this.anim?.(dt, this.cycle); this.onFoot?.(dt, this.cycle); }
  footLocal() { const p = this.playerLocal(); return p && Math.abs(p.y) < 4 ? p : null; }
  toL(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return { x: dx * c + dz * s, y: p.y - this.pos.y, z: -dx * s + dz * c }; }
}
const DEFS = {};
const kp = (o) => { const d = { category: 'sports', scaleMode: 'none', tier: 1, franchise: 'stomp', w4: true, ...o, tags: ['stomp', 'kart', 'kart track', 'track', 'race', ...(o.tags || [])], props: { ...(o.rhythm ? RHYTHM : {}), ...(o.props || {}) }, create: o.Cls ? (part, ctx) => new o.Cls(part, ctx) : undefined }; delete d.Cls; delete d.rhythm; DEFS[d.id] = d; return d; };
const roadW = (part) => num(part, 'width', 14);

// 1. City Grid gantry: traffic lights over the start line (decor; the countdown lights run on a 4 s loop)
class Gantry extends Piece { anim(dt, q) { (this.refs.lights || []).forEach((m, i) => { m.material = this.refs.mats[(q * 4 | 0) > i ? 1 : 0]; }); } }
const gantry = kp({ id: 'stomp_kt_city_grid', label: 'City Grid Gantry', size: [16, 8, 2], period0: 4, tags: ['start', 'finish', 'grid', 'gantry', 'tram', 'scenery'],
  props: { width: N('Width (m)', 16, 8, 40, 0.5, 'Inside width (across X)') }, sizeFor: (p) => [num(p, 'width', 16) + 2, 8, 2],
  description: 'The Big Stomp Boulevard start line: a steel gantry of traffic lights over the grid, tram rails set in the road, chequered flags.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = num(part, 'width', 16);
    for (const sx of [-1, 1]) { g.add(at(kit.box(0.8, 7, 0.8, C.steelDark), sx * (W / 2 + 0.6), 0, 0)); g.add(at(kit.box(1.2, 0.4, 1.2, C.hazard), sx * (W / 2 + 0.6), 0, 0)); }
    g.add(at(kit.box(W + 2, 0.7, 0.8, C.steel), 0, 6.3, 0)); const ban = kit.box(W * 0.6, 0.9, 0.1, C.ink); ban.position.set(0, 5.2, 0.45); g.add(ban); for (let i = 0; i < Math.floor(W * 0.6); i++) g.add(at(kit.box(0.5, 0.45, 0.12, i % 2 ? C.white : C.ink), -W * 0.3 + 0.25 + i, 5.45 - (i % 2) * 0.45 + 0.45 * (i % 2), 0.46));
    const mats = [kit.mat(0x3a2020), glow(kit, 0xff3b3b, 1.4)]; const lights = [];
    for (let i = 0; i < 4; i++) { const hs = kit.roundedBox(0.7, 1.1, 0.5, 0.08, C.ink); hs.position.set(-2.4 + i * 1.6, 6.9, 0); g.add(hs); const l = kit.sphere(0.22, mats[0]); l.position.set(-2.4 + i * 1.6, 7.45, 0.26); g.add(l); lights.push(l); }
    for (const sx of [-1, 1]) for (let z = -16; z <= 16; z += 32) { const rail = kit.box(0.12, 0.04, 32, C.steelDark); rail.position.set(sx * 0.7 - 2.5, 0.36, z === -16 ? -8 : 8); rail.castShadow = false; g.add(rail); }
    g.userData.refs = { lights, mats }; return g; },
  colliders: (part) => { const W = num(part, 'width', 16); return [box(0.8, 7, 0.8, [-(W / 2 + 0.6), 0, 0]), box(0.8, 7, 0.8, [W / 2 + 0.6, 0, 0]),box(W+2,0.7,0.8,[0,6.3,0]),box(W*0.6,0.9,0.1,[0,5.2,0.45]), ...[-2.4,-0.8,0.8,2.4].map(x=>box(0.7,1.1,0.5,[x,6.9,0]))]; }, Cls: Gantry });

// 2. Skyscraper face for the wall-ride (decor: a tower front with lit windows; the road itself banks near vertical)
const towerFace = kp({ id: 'stomp_kt_skyscraper_wall', label: 'Skyscraper Wall-Ride', size: [4, 16, 20], tags: ['wall ride', 'bank', 'skyscraper', 'tower'],
  description: 'A toy-town office tower whose glass face the road climbs: a near-vertical banked turn up the building. Keep your speed up and the kart clings.',
  buildMesh: (part, kit) => { const g = kit.group(); const t = toyTower(kit, 4, 16, 10, C.sky, 6, 0.4); t.rotation.y = Math.PI / 2; g.add(t); const sign = kit.box(0.2, 1.2, 6, glow(kit, C.pink, 0.8)); sign.position.set(-2.1, 12, 0); g.add(sign); return g; },
  colliders: () => [box(10, 16.2, 4)] });

// 3. Subway Dive: a tram crosses the tunnel floor on a beat
class Subway extends Piece {
  tx(q) { const W = roadW(this.part) / 2 + 6; return q < 0.6 ? 99 : W - ((q - 0.6) / 0.4) * 2 * W; }
  anim(dt, q) { const t = this.refs.tram; if (t) { const x = this.tx(q); t.visible = x < 90; t.position.x = x; } const w = this.refs.warn; if (w) w.material.emissiveIntensity = q > 0.4 && q < 0.6 ? (Math.sin(q * 120) > 0 ? 1.6 : 0.2) : 0.1; }
  hit(l, q) { const x = this.tx(q); return Math.abs(l.x - x) < 4.2 && Math.abs(l.z) < 2 && l.y < 3 ? 'squash' : null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const subway = kp({ id: 'stomp_kt_subway_dive', label: 'Subway Dive', size: [16, 6, 6], period0: 5, rhythm: true, tags: ['subway', 'tunnel', 'tram', 'hazards'], hazard: 'stomp_subway_tram',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'How far the tram crosses') }, sizeFor: (p) => [roadW(p) + 4, 6, 6],
  description: 'The road dives under the boulevard into a tiled subway hall. Every few seconds a toy tram rattles across the road: the warning lamp flashes first. Squash, or time it.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = roadW(part);
    for (const sx of [-1, 1]) g.add(at(kit.tiledBox(1, 5.5, 6, kit.soilInfo('tiles').side, {}), sx * (W / 2 + 1), 0, 0)); g.add(at(kit.box(W + 3, 0.6, 6, C.concrete), 0, 5.5, 0));
    const tram = kit.group(); tram.add(at(kit.roundedBox(8, 2.4, 2.6, 0.3, C.hazard), 0, 0.2, 0)); tram.add(at(kit.box(7.6, 0.7, 2.62, C.glass), 0, 1.4, 0)); tram.add(at(kit.box(8.02, 0.2, 2.64, C.red), 0, 0.9, 0)); for (const x of [-2.5, 2.5]) tram.add(at(cylC(kit, 0.35, 0.35, 2.7, C.ink, 12), x, 0.3, 0, Math.PI / 2)); tram.visible = false; g.add(tram);
    const warn = kit.sphere(0.35, glow(kit, 0xff3b3b, 0.1)); warn.position.set(-(W / 2 + 0.4), 4.5, 0); g.add(warn);
    const sign = kit.box(3, 0.7, 0.1, C.corps); sign.position.set(0, 4.4, 3.05); g.add(sign); for (let i = 0; i < 5; i++) g.add(at(kit.box(0.35, 0.35, 0.02, C.white), -1 + i * 0.5, 4.57, 3.11));
    g.userData.refs = { tram, warn }; return g; },
  colliders: (part) => { const W = roadW(part); return [box(1, 5.5, 6, [-(W / 2 + 1), 0, 0]), box(1, 5.5, 6, [W / 2 + 1, 0, 0]),box(W+3,0.6,6,[0,5.5,0]),box(3,0.7,0.1,[0,4.4,3.05])]; }, Cls: Subway });

// 4. Kaiju Footfall Zone: a huge foot stamps on three marks in turn (the next mark glows)
class Footfall extends Piece {
  slot(q) { return Math.floor(q * 3) % 3; } frac(q) { return (q * 3) % 1; }
  mx(s) { return (s - 1) * roadW(this.part) / 3; }
  anim(dt, q) { const s = this.slot(q), f = this.frac(q); const ft = this.refs.foot; if (ft) { ft.position.x = this.mx(s); ft.position.y = f < 0.6 ? 12 - f * 6 : f < 0.72 ? Math.max(0, 8.4 - (f - 0.6) * 70) : Math.min(12, (f - 0.72) * 40); }
    (this.refs.marks || []).forEach((m, i) => { m.material.emissiveIntensity = i === s ? (f > 0.3 ? 1.4 : 0.6) : 0.05; });
    if (s !== this._s) { this._s = s; this._boom = false; } if (f > 0.7 && !this._boom) { this._boom = true; this.sfx?.('pound', { pitch: 0.5 }); this.burst?.('dust', this.world(this.mx(s), 0.3, 0), { count: 10 }); } }
  hit(l, q) { const f = this.frac(q); if (f < 0.66 || f > 0.85) return null; const x = this.mx(this.slot(q)); return Math.abs(l.x - x) < 2.4 && Math.abs(l.z) < 2.6 && l.y < 3 ? 'squash' : null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const footfall = kp({ id: 'stomp_kt_kaiju_footfall', label: 'Kaiju Footfall Zone', size: [16, 12, 6], period0: 3.6, rhythm: true, tags: ['kaiju', 'foot', 'stomp', 'hazards'], hazard: 'stomp_footfall',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Span of the three marks') }, sizeFor: (p) => [roadW(p) + 2, 12, 6],
  description: 'A rampaging kaiju is crossing the road! Its foot stamps down on three footprint marks in turn: the next one glows. Steer for a dark mark or get squashed flat.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = roadW(part); const marks = [];
    const foot = kit.group(); foot.add(at(kit.blob(1.8, C.green, undefined, 1.2, 0.6, 1.4), 0, 0.9, 0)); for (let i = -1; i <= 1; i++) foot.add(at(coneC(kit, 0.35, 0.8, C.cream, 6), i * 0.9, 0.5, 2.3, Math.PI / 2)); foot.add(at(cylC(kit, 1.3, 1.5, 8, C.green, 14), 0, 5.5, -0.3)); g.add(foot);
    for (let i = 0; i < 3; i++) { const m = kit.mesh(new THREE.CircleGeometry(2.2, 24).rotateX(-Math.PI / 2), glow(kit, C.lava, 0.05)); m.position.set((i - 1) * W / 3, 0.38, 0); m.scale.z = 1.25; g.add(m); marks.push(m); }
    for (const sx of [-1, 1]) g.add(at(kit.box(0.3, 1.2, 4, C.hazard), sx * (W / 2 + 1), 0, 0));
    g.userData.refs = { foot, marks }; return g; },
  colliders: part=>[-1,1].map(sx=>box(0.3,1.2,4,[sx*(roadW(part)/2+1),0,0])), Cls: Footfall });

// 5. Collapsing Flyover: chunks of the deck above drop on two lanes alternately
class Flyover extends Piece {
  lane(q) { return q < 0.5 ? -1 : 1; } frac(q) { return (q * 2) % 1; }
  anim(dt, q) { const L = this.lane(q), f = this.frac(q); const ch = this.refs.chunk; if (ch) { ch.position.x = L * roadW(this.part) / 4; ch.position.y = f < 0.5 ? 7.5 : Math.max(0.3, 7.5 - (f - 0.5) * 40); ch.rotation.z = f * 2; }
    (this.refs.cracks || []).forEach((m, i) => { m.material.emissiveIntensity = (i ? 1 : -1) === L && f > 0.15 && f < 0.7 ? 1.2 : 0.05; }); }
  hit(l, q) { const f = this.frac(q); if (f < 0.62 || f > 0.95) return null; const x = this.lane(q) * roadW(this.part) / 4; return Math.abs(l.x - x) < 2.6 && Math.abs(l.z) < 2.4 && l.y < 2.8 ? 'tumble' : null; }
  onFoot(dt, q) { const p = this.footLocal(); const f = this.frac(q); if (!p || f < 0.65 || f > 0.95) return; const x = this.lane(q) * roadW(this.part) / 4; const y = Math.max(0.3, 7.5 - (f - 0.5) * 40); if (Math.abs(p.x - x) < 2.0 && Math.abs(p.z) < 1.9 && p.y < y + 0.6 && p.y + 1.7 > y - 0.5) this.player?.hurt?.(1, { from: this.world(x, 2, 0) }); }
}
const flyover = kp({ id: 'stomp_kt_collapsing_flyover', label: 'Collapsing Flyover', size: [16, 9, 6], period0: 4, rhythm: true, tags: ['flyover', 'overpass', 'debris', 'hazards'], hazard: 'stomp_flyover_debris',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Span of the flyover') }, sizeFor: (p) => [roadW(p) + 2, 9, 6],
  description: 'The road passes under a cracked flyover. A crack glows over one lane, then a slab drops onto it: switch lanes in time or tumble.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = roadW(part); const cracks = [];
    for (const sx of [-1, 1]) g.add(at(cylC(kit, 0.7, 0.8, 8, C.concrete, 12), sx * (W / 2 + 1), 4, 0)); g.add(at(kit.box(W + 4, 1, 5, C.concrete), 0, 8, 0)); g.add(at(kit.box(W + 4, 0.3, 5.2, C.hazard), 0, 9, 0));
    for (const sx of [-1, 1]) { const c = kit.box(W / 2 - 1, 0.05, 0.4, glow(kit, C.orange, 0.05)); c.position.set(sx * W / 4, 7.95, 0); c.rotation.y = 0.3 * sx; g.add(c); cracks.push(c); }
    const chunk = kit.group(); chunk.add(kit.roundedBox(3.2, 1, 3, 0.15, C.concrete)); chunk.add(at(kit.box(3.22, 0.2, 0.3, C.hazard), 0, 0.9, 0)); g.add(chunk);
    g.userData.refs = { chunk, cracks }; return g; },
  colliders: (part) => { const W = roadW(part); return [cyl(0.75,8,[-(W/2+1),0,0]),cyl(0.75,8,[W/2+1,0,0]),box(W+4,1.3,5,[0,8,0])]; }, Cls: Flyover });

// 6. Canal Jump kicker (launch over a canal; the gap is real)
class Kicker extends Piece { hit(l) { return Math.abs(l.x) < num(this.part, 'width', 12) / 2 && l.z > -1 && l.z < 2 && l.y < 2 ? { launch: num(this.part, 'power', 18) } : null; } }
const canalKicker = kp({ id: 'stomp_kt_canal_jump', label: 'Canal Jump', size: [12, 2, 4], tags: ['jump', 'canal', 'water', 'launch'], hazard: 'stomp_canal_kicker',
  props: { width: N('Width (m)', 12, 4, 24, 0.5), power: N('Launch power', 18, 8, 36, 1) }, sizeFor: (p) => [num(p, 'width', 12), 2, 4],
  description: 'A hazard-striped ramp at the canal edge with lamp posts: launch over the water, trick in the air for a boost on landing.',
  buildMesh: (part, kit) => { const g = kit.group(); const W = num(part, 'width', 12);
    for (const sx of [-1, 1]) { const lp = kit.group(); lp.add(cylC(kit, 0.08, 0.1, 4, C.ink, 8)); lp.children[0].position.y = 2; lp.add(at(ball(kit, 0.3, C.lemon, { emissive: C.lemon, emissiveIntensity: 0.8 }), 0, 4.1, 0)); lp.position.set(sx * (W / 2 + 0.4), 0, 0); g.add(lp); }
    const water = kit.mesh(new THREE.PlaneGeometry(W + 8, 10).rotateX(-Math.PI / 2), C.water, { transparent: true, opacity: 0.85 }); water.position.set(0, -2.5, 8); g.add(water);
    for (const sx of [-1, 1]) g.add(at(kit.box(1.5, 3, 10, C.concrete), sx * (W / 2 + 4.5), -3, 8));
    return g; },
  colliders: () => [], Cls: Kicker });

// 7. Shrink Tunnel: a size-ray arch over a narrowed lane; karts through the beam get a pocket-size burst of speed
class ShrinkArch extends Piece {
  step(dt, ctx) { super.step(dt); const now = ctx.time ?? this.t; for (const k of karts(ctx, this.pos, 6)) { const l = this.toL(k.pos); if (Math.abs(l.z) < 1.4 && Math.abs(l.x) < 4 && (this._cd.get(k) || 0) < now) { this._cd.set(k, now + 1.5); try { k.boost?.(1.4, 0.9, 'shrink'); } catch (e) {} this.burst?.('sparkle', this.world(l.x, 1, 0), { count: 10, color: C.beamP }); this.sfx?.('zap', { pitch: 1.6 }); } } }
  anim(dt) { const r = this.refs.ring; if (r) r.rotation.z += dt * 2; }
}
const shrinkArch = kp({ id: 'stomp_kt_shrink_tunnel', label: 'Shrink Tunnel', size: [10, 7, 2], tags: ['shrink', 'tunnel', 'boost', 'scale', 'narrow'], hazard: 'stomp_shrink_ray',
  description: 'Professor Minim\'s size-ray arch over a lane that pinches to half width: drive through the pink beam to shrink to pocket size for a burst of speed.',
  buildMesh: (part, kit) => { const g = kit.group();
    for (const sx of [-1, 1]) { g.add(at(kit.roundedBox(1, 5, 1.2, 0.15, C.purple), sx * 4.2, 0, 0)); g.add(at(ball(kit, 0.4, C.beamP, { emissive: C.beamP, emissiveIntensity: 1.2 }), sx * 4.2, 5.2, 0)); }
    const ring = kit.group(); ring.position.y = 3.2; ring.add(torusC(kit, 3.4, 0.25, C.steel, undefined, 32)); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ring.add(at(ball(kit, 0.18, C.beamP, { emissive: C.beamP, emissiveIntensity: 1 }), Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0)); } g.add(ring);
    const beam = kit.mesh(new THREE.CircleGeometry(3.1, 28), new THREE.MeshBasicMaterial({ color: C.beamP, transparent: true, opacity: 0.22, side: THREE.DoubleSide })); beam.position.y = 3.2; g.add(beam);
    g.userData.refs = { ring }; return g; },
  colliders: () => [box(1, 5, 1.2, [-4.2, 0, 0]), box(1, 5, 1.2, [4.2, 0, 0])], Cls: ShrinkArch });

// 8. Rooftop Hop decor: water tanks and AC boxes along the roof edges (the gaps are the road itself)
const rooftopDecor = kp({ id: 'stomp_kt_rooftop_hop', label: 'Rooftop Hop', size: [16, 3, 4], tags: ['rooftop', 'jump', 'gap', 'city'],
  description: 'Two gaps between toy-town rooftops: hit each kicked roof edge at speed and trick for a boost. Miss and the crane fetches you from the alley.',
  buildMesh: (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { g.add(at(kit.box(1.4, 1, 1.4, C.steel), sx * 8.6, 0, -2)); const tk = kit.group(); tk.add(cylC(kit, 0.8, 0.8, 1.4, C.trunk, 12)); tk.children[0].position.y = 2.2; tk.add(at(coneC(kit, 0.9, 0.6, C.red, 12), 0, 3.2, 0)); for (const z of [-0.5, 0.5]) tk.add(at(kit.box(0.1, 1.5, 0.1, C.ink), 0.6, 0, z)); tk.position.set(sx * 9, 0, 3); g.add(tk); } return g; },
  colliders: () => [] });

// ================================================================== the eight track pieces (registerTrackPiece through trackPiece)
const TH = { theme: 'brick', surface: 'tarmac' };
export const KART_PIECES = [
  trackPiece(gantry, { ...TH, id: 'stomp_kt_city_grid', fam: 'basics', label: 'City Grid', desc: 'The Big Stomp Boulevard start / finish straight: grid slots, tram rails and a gantry of countdown lights.', width: 16,
    props: { gridSlots: N('Grid slots', 8, 2, 12, 1), length: N('Length', 34, 16, 80, 1) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { grid: 1 } })] }], extras: [{ kind: 'grid', slots: p.gridSlots, stagger: 3, s: p.length - 4 }] }), mounts: () => [{ f: 0.82 }] }),
  trackPiece(towerFace, { ...TH, fam: 'banks', edgeL: 'rail', props: { radius: N('Radius', 22, 12, 60, 0.5, 'Radius of the turn (m)'), bank: N('Wall angle', 72, 50, 85, 1, 'How steep the wall-ride gets (degrees)') },
    geom: (p, O) => ({ segs: [{ ops: [O.line(4), O.turn(90, p.radius, { bank: { deg: p.bank, in: 0.25, out: 0.25 }, tags: { stick: 1 } }), O.line(4)] }] }),
    mounts: (p) => [{ f: 0.5, lat: -(p.width / 2 + 3), yaw: 90 }] }),
  trackPiece(subway, { ...TH, fam: 'hazards', props: { depth: N('Depth (m)', 4, 2, 8, 0.5, 'How far the road dives') },
    ops: (p, O) => [O.line(4), O.line(14, { rise: -p.depth }), O.line(16), O.line(14, { rise: p.depth }), O.line(4)], mounts: () => [{ f: 0.5 }] }),
  trackPiece(footfall, { ...TH, length: 18 }),
  trackPiece(flyover, { ...TH, length: 18 }),
  trackPiece(canalKicker, { ...TH, fam: 'jumps', drop: ['power'], desc: 'A hazard-striped kicker at the canal edge and a real gap over the water: hit it at speed, trick in the air for a boost on landing.',
    props: { gap: N('Gap (m)', 8, 4, 16, 0.5, 'Width of the canal'), height: N('Lip height (m)', 2, 1, 4, 0.1, 'Height of the take-off') },
    geom: (p, O) => ({ segs: [{ ops: [O.line(6), O.line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(4)], start: { p: [0, O.DECK_Y + p.height * 0.55, 15 + p.gap] }, openStart: false }] }),
    mounts: () => [{ at: [0, 0, 15] }] }),
  trackPiece(shrinkArch, { ...TH, fam: 'pads', ops: (p, O) => [O.line(5, { w0: 1, w1: 0.55 }), O.line(12, { w0: 0.55, w1: 0.55, tags: { shortcut: 1 } }), O.line(5, { w0: 0.55, w1: 1 })], mounts: () => [{ f: 0.5 }] }),
  trackPiece(rooftopDecor, { ...TH, fam: 'jumps', surface: 'cobble', props: { gap: N('Gap (m)', 5, 3, 10, 0.5, 'Width of each alley') },
    geom: (p, O) => { const g = p.gap; const y1 = 1.6, y2 = y1 * 0.55, y3 = y2 + 1.4, y4 = y3 * 0.55; return { segs: [
      { ops: [O.line(6), O.line(7, { rise: y1, shape: 'kick', lip: 'trick' })], openEnd: false },
      { ops: [O.line(4), O.line(7, { rise: y3 - y2, shape: 'kick', lip: 'trick' })], start: { p: [0, O.DECK_Y + y2, 13 + g] }, openStart: false, openEnd: false },
      { ops: [O.line(9, { rise: -y4 }), O.line(4)], start: { p: [0, O.DECK_Y + y4, 13 + g + 11 + g] }, openStart: false }] }; },
    mounts: () => [{ at: [0, 0, 4] }] }),
];

// ================================================================== full track: Rush Hour Rampage (a monster-truck race)
// City Grid -> Shrink Tunnel lane -> Skyscraper Wall-Ride -> Subway Dive -> Kaiju Footfall Zone -> Canal Jump -> Collapsing Flyover ->
// Rooftop Hop -> the long boulevard home. The hero's ride waits on the grid: a monster truck (Steam Roller body on Monster wheels:
// heavy, crushes traps without spinning). Rivals fill the grid automatically.
export function rushHourRampage() {
  const R = { surface: 'tarmac', theme: 'brick' };
  const list = [
    ['stomp_kt_city_grid', { ...R, length: 34, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['stomp_kt_shrink_tunnel', { ...R }],
    ['kt_curve_90_wide', { ...R, radius: 30, bank: 6 }], ['kt_straight', { ...R, length: 50 }], ['stomp_kt_skyscraper_wall', { ...R, radius: 22, bank: 70 }],
    ['kt_straight', { ...R, length: 80 }], ['stomp_kt_subway_dive', { ...R, depth: 4, period: 5 }], ['kt_bank_90', { ...R, radius: 26, bank: 20 }],
    ['stomp_kt_kaiju_footfall', { ...R, length: 20, period: 3.6 }], ['stomp_kt_canal_jump', { ...R, gap: 8, height: 2 }], ['kt_curve_90', { ...R, radius: 24 }],
    ['stomp_kt_collapsing_flyover', { ...R, length: 20, period: 4 }], ['stomp_kt_rooftop_hop', { ...R, gap: 5 }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, 4, 0], yaw: 0 }, 'rh', { back: 5, side: 3 });
  const { parts, lastOut } = layChain(list, { pos: [0, 4, 0], yaw: 0 }, 'rh');
  const close = closeChain(parts, lastOut, 'rh_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'rhx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Rush Hour Rampage', laps: 3, racers: 6, width: 18, rival: 'closer' } });
  for (const [i, f] of [[3, 0.5], [5, 0.3]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(5, 0.7, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 6, shape: 'zigzag' } }); }
  // the city below: a street slab, toy buildings around the circuit, the grandstand and the monster truck waiting on the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 70, sz = mx[1] - mn[1] + 70;
  add('ground_slab', [cx, -6, cz], { scale: [r3(sx / 8), 1, r3(sz / 8)] });
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const deco = ['stomp_toy_house', 'stomp_corner_shop', 'stomp_apartment', 'stomp_toy_tree', 'stomp_toy_cottage', 'stomp_water_tower'];
  for (let i = 0; i < 30; i++) { const x = mn[0] - 25 + rnd() * (sx - 20), z = mn[1] - 25 + rnd() * (sz - 20); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 20) { near = true; break; } } if (!near) add(deco[i % deco.length], [x, -5.5, z], { yaw: (rnd() * 4 | 0) * 90 }); }
  { const k = on(0, 0.4, -14); if (k) { add('kart_grandstand', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]], { yaw: k.yaw + 90, props: { length: 18 } }); } }
  { const k = on(0, 0.5, 14); if (k) add('stomp_neon_sign', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]], { yaw: k.yaw - 90, scale: [2, 2, 2] }); }
  { const k = on(0, 0.12, 0); if (k) { add('kart_racer', [k.pos[0], k.pos[1] - DECK_Y + 0.4, k.pos[2]], { yaw: k.yaw, props: { body: 'roller', wheels: 'monsters', paint: 'green', cc: 'brisk' } });
    const s = on(0, 0.42, -4); if (s) add('start', [s.pos[0], s.pos[1] + 0.5, s.pos[2]], { yaw: k.yaw });
    const b = on(0, 0.06, -6); if (b) add('signpost', [b.pos[0], b.pos[1] - DECK_Y, b.pos[2]], { yaw: k.yaw, props: { text: 'Monster trucks only! Press {action} by the truck to climb in, then roll onto the grid' } }); } }
  return {
    version: 1, name: 'Big Stomp Boulevard: Rush Hour Rampage', franchise: 'stomp',
    settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, music: 'stomp', objectives: [{ type: 'race', label: 'Finish Rush Hour Rampage in the top 3, in a monster truck' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Rush Hour Rampage' } } }, parts: out,
  };
}
