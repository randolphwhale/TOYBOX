// Starhopper Squadron kart-track pieces (Wave 4B, w4_retro): eight station-and-orbit ribbon pieces on registerTrackPiece (the road
// comes with its machine) and the rebuilt full track "Ringside Run". Every machine runs on its own clock (this.t), so laps repeat.
//   Airlock Doors      two blast doors slide shut across the road on a cycle (lights go red first)  -> squash
//   Comet Crossing     a comet streaks across the road on a loop, tail and all                      -> spin
//   Mag-Rail Coils     glowing accelerator coils in the road: thread the lit lane                   -> boost
//   Meteor Drop        three marked craters; rocks fall on them in turn                              -> tumble
//   Tractor Beam       a gantry beam sweeps back and forth over the road and drags you sideways     -> wobble
//   Orbit Pylon        a pylon in the middle of the road with pods orbiting it                       -> bump
//   Low-G Ring         a holo ring over the road: drive through it and gravity lets go               -> launch (hop)
//   Pulsar Press       a press head marches across the lanes and slams down                          -> squash
//   Launch Gantry      the start / finish grid under the countdown gantry (scenery)
import * as THREE from 'three';
import { box, cyl, archShell } from '../../collision/shapes.js';
import { Mech, num } from '../../parts/mech_util.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { SF, glowMat, glassMat, rockLump, CYAN, ORANGE, NAVY, HULL, RED, LIME, VIOLET } from './models.js';
import { trackPiece, closeFit } from './retro.js';

const TAU = Math.PI * 2;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, ...(tip ? { tip } : {}) });
const frac = (x) => x - Math.floor(x);

class Piece extends Mech {
  constructor(part, ctx) { super(part, ctx); this._cd = new WeakMap(); this.alwaysActive = true; }
  get ph() { return frac((this.t + num(this.part, 'phase', 0)) / Math.max(0.5, num(this.part, 'period', 3))); }
  kartHit(l, body) {
    const k = body || this; if (this.t < (this._cd.get(k) || 0)) return null;
    const r = this.hit(l, k); if (r) this._cd.set(k, this.t + (r === 'boost' ? 1.2 : 1.0));
    return r === 'boost' ? null : r;
  }
  hit() { return null; }
  step(dt) { this.anim?.(dt); const p = this.playerLocal(); if (p && Math.abs(p.y) < 3 && !this.player?.mounted) this.onFoot?.(p); }
  hurt(at) { if ((this._fh || 0) > this.t) return; this._fh = this.t + 1; try { this.player?.hurt?.(1, { from: this.world(at[0], at[1], at[2]) }); } catch (e) { /* */ } }
  boostKart(k, s, t) { try { k.boost?.(s, t, 'magrail'); } catch (e) { /* */ } }
}
const kp = (o) => ({ category: 'sports', scaleMode: 'none', tier: 1, franchise: 'star', w4: true, kartHazard: true, colliders: () => [], ...o, tags: ['space', 'station', ...(o.tags || [])], family: 'hazards',
  props: { period: N('Cycle (s)', 3, 1, 10, 0.1, 'One full cycle of the machine'), phase: N('Phase (s)', 0, 0, 10, 0.1, 'Offset its clock against its neighbours'), ...(o.props || {}) } });
const W = (part) => num(part, 'width', 14);
const glow = (kit, c, k = 1.2) => { const m = glowMat(kit, c, k); return m; };

// ---- 1. Airlock Doors
class Airlock extends Piece {
  shut() { const p = this.ph; return p < 0.55 ? 0 : p < 0.65 ? (p - 0.55) / 0.1 : p < 0.85 ? 1 : p < 0.95 ? 1 - (p - 0.85) / 0.1 : 0; }
  anim() { const s = this.shut(), r = this.refs, w = W(this.part); if (r.L) r.L.position.x = -w / 2 - w / 4 + s * (w / 2); if (r.R) r.R.position.x = w / 2 + w / 4 - s * (w / 2); if (r.lamp) r.lamp.material = this.ph > 0.45 && this.ph < 0.95 ? r.red : r.green; }
  hit(l) { const s = this.shut(); return s > 0 && Math.abs(l.x) + 0.6 >= (1 - s) * W(this.part) / 2 && Math.abs(l.z) < 1.2 && l.y < 5 ? 'squash' : null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const airlock = kp({ id: 'star_kt_airlock_doors', label: 'Airlock Doors', size: [16, 6, 2], tags: ['airlock', 'door', 'crush', 'timing'], hazard: 'star_airlock',
  description: 'A station airlock frame over the road whose two blast doors slide shut on a cycle. The lamp turns red before they close: be through, or be squashed.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const w = W(part);
    for (const sx of [-1, 1]) { const post = F.panel(1.2, 6, 1.6, 'hull', 0.1); post.position.set(sx * (w / 2 + 0.6), 0, 0); g.add(post); const st = F.glowStrip(5.2, 'accent', 0.08); st.rotation.z = Math.PI / 2; st.position.set(sx * (w / 2 + 0.6), 2.8, 0.82); g.add(st); }
    const lin = F.panel(w + 2.4, 1, 1.6, 'navy', 0.1); lin.position.y = 6; g.add(lin);
    const doors = []; for (const sx of [-1, 1]) { const d = kit.group(); const slab = F.panel(w / 2, 5, 0.5, 'metal', 0.08); slab.position.y = 0; d.add(slab); const hz = F.glowStrip(w / 2 - 0.4, 'accent', 0.12); hz.position.set(0, 2.5, 0.3); d.add(hz); d.position.x = sx * (w / 2 + w / 4); g.add(d); doors.push(d); }
    const red = glow(kit, RED, 1.6), green = glow(kit, LIME, 1.2); const lamp = kit.mesh(new THREE.SphereGeometry(0.35, 12, 8), green); lamp.position.set(0, 6.7, 0); g.add(lamp);
    g.userData.refs = { L: doors[0], R: doors[1], lamp, red, green }; return g; },
  colliders: (part) => { const w = W(part); return [box(1.2, 6, 1.6, [-(w / 2 + 0.6), 0, 0]), box(1.2, 6, 1.6, [w / 2 + 0.6, 0, 0]), box(w + 2.4, 1, 1.6, [0, 6, 0])]; }, // p1_collide: + the lintel
  create: (part, ctx) => new Airlock(part, ctx) });

// ---- 2. Comet Crossing
class Comet extends Piece {
  x() { const w = W(this.part) + 16; return (this.ph - 0.5) * w * 1.6; }
  anim() { const r = this.refs; if (r.c) { r.c.position.x = this.x(); r.c.visible = Math.abs(this.x()) < W(this.part) / 2 + 9; } }
  hit(l) { return Math.abs(l.x - this.x()) < 2.4 && Math.abs(l.z) < 2.4 && l.y < 3 ? 'spin' : null; }
  onFoot(p) { if (Math.abs(p.x - this.x()) < 1.4 && Math.abs(p.z) < 1.4) this.hurt([this.x(), 1, 0]); }
}
const comet = kp({ id: 'star_kt_comet_crossing', label: 'Comet Crossing', size: [18, 4, 4], tags: ['comet', 'crossing', 'spin', 'timing'], hazard: 'star_comet',
  props: { period: N('Crossing every (s)', 2.6, 1, 8, 0.1) },
  description: 'Hazard-striped marker posts on both kerbs and a tame little comet that streaks across the road between them on a loop, tail and all. Clip it and you spin.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const w = W(part);
    for (const sx of [-1, 1]) for (const z of [-2.5, 2.5]) { const p = kit.cyl(0.18, 0.22, 2.4, F.m('accent'), 8); p.position.set(sx * (w / 2 + 1), 1.2, z); g.add(p); const b = kit.mesh(new THREE.SphereGeometry(0.22, 10, 8), glow(kit, ORANGE, 1.4)); b.position.set(sx * (w / 2 + 1), 2.5, z); g.add(b); }
    const c = kit.group(); c.position.y = 1.4; g.add(c); const head = kit.mesh(new THREE.IcosahedronGeometry(1.2, 1), glow(kit, CYAN, 1.3)); c.add(head);
    for (let i = 1; i <= 5; i++) { const t = kit.mesh(new THREE.SphereGeometry(1.1 - i * 0.17, 10, 8), glassMat(kit, i % 2 ? CYAN : 0xffffff, 0.5 - i * 0.07)); t.position.x = -i * 1.1; c.add(t); }
    g.userData.refs = { c }; return g; },
  colliders: (part) => { const w = W(part); return [-1, 1].flatMap((sx) => [cyl(0.22, 2.4, [sx * (w / 2 + 1), 0, -2.5]), cyl(0.22, 2.4, [sx * (w / 2 + 1), 0, 2.5])]); },
  create: (part, ctx) => new Comet(part, ctx) });

// ---- 3. Mag-Rail Coils
class MagRail extends Piece {
  lane() { return Math.floor(this.ph * 3) % 3 - 1; }
  anim() { const r = this.refs, ln = this.lane(); (r.lanes || []).forEach((m, i) => { m.material = i - 1 === ln ? r.on : r.off; }); if (r.rings) r.rings.rotation.z = this.t * 2; }
  hit(l, k) { const w = W(this.part), lw = w / 3; if (Math.abs(l.z) > 3 || Math.abs(l.x) > w / 2 || l.y > 2.5) return null; const ln = Math.max(-1, Math.min(1, Math.round(l.x / lw))); const lit = ln === this.lane();
    this.boostKart(k, lit ? 1.6 : 1.15, lit ? 1.4 : 0.6); if (lit) this.burst('sparkle', this.world(l.x, 0.6, 0), { count: 8, color: CYAN }); this.sfx('boost', { pitch: lit ? 1.4 : 1 }); return 'boost'; }
}
const magRail = kp({ id: 'star_kt_mag_rail', label: 'Mag-Rail Coils', size: [14, 4, 6], tags: ['boost', 'coil', 'magnet', 'lanes'], hazard: 'star_magrail',
  props: { period: N('Lane cycle (s)', 2.4, 1, 6, 0.1, 'The lit lane steps across the road once per cycle') },
  description: 'Three lanes of accelerator coils set in the road under a ring of magnets. One lane is lit at a time and the light steps across: thread the lit lane for a huge boost, any other lane for a nudge.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const w = W(part); const on = glow(kit, CYAN, 1.8), off = kit.mat(NAVY);
    const lanes = []; for (let i = -1; i <= 1; i++) { const m = kit.mesh(new THREE.BoxGeometry(w / 3 - 0.6, 0.06, 5.2), off); m.position.set((i * w) / 3, 0.05, 0); g.add(m); lanes.push(m); for (let k = 0; k < 4; k++) { const c = kit.mesh(new THREE.BoxGeometry(w / 3 - 1, 0.04, 0.2), glow(kit, VIOLET, 0.8)); c.position.set((i * w) / 3, 0.1, -2 + k * 1.33); g.add(c); } }
    const rings = kit.group(); rings.position.y = 0.2; g.add(rings);
    const arc = kit.mesh(new THREE.TorusGeometry(w / 2 + 1, 0.3, 8, 40, Math.PI), F.m('metal')); arc.position.y = 0; g.add(arc);
    for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; const mg = kit.mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), glow(kit, i % 2 ? CYAN : ORANGE, 0.9)); mg.position.set(Math.cos(a) * (w / 2 + 1), Math.sin(a) * (w / 2 + 1), 0); g.add(mg); }
    g.userData.refs = { lanes, on, off, rings }; return g; },
  colliders: (part) => { const w = W(part); return archShell(w+1.4,0,w/2+0.7,0.6,0.6); },
  create: (part, ctx) => new MagRail(part, ctx) });

// ---- 4. Meteor Drop
const SPOTS = (part) => { const w = W(part); return [[-w / 4, -6], [w / 4, 0], [-w / 8, 6]]; };
class Meteor extends Piece {
  st(i) { const p = frac(this.ph + i / 3); return p; } // 0..0.7 falling (shadow grows), 0.7..0.8 impact, rest smoulder
  anim() { const r = this.refs; SPOTS(this.part).forEach((s, i) => { const p = this.st(i); const m = r.rocks?.[i]; if (m) { m.position.y = p < 0.75 ? 26 * (1 - p / 0.75) + 0.8 : 0.8; m.visible = p < 0.95; } const sh = r.marks?.[i]; if (sh) sh.scale.setScalar(0.4 + Math.min(1, p / 0.75) * 0.6); }); }
  hit(l) { let h = null; SPOTS(this.part).forEach(([x, z], i) => { const p = this.st(i); if (p > 0.72 && p < 0.84 && Math.hypot(l.x - x, l.z - z) < 2.8) h = 'tumble'; }); return h; }
  onFoot(pl) { SPOTS(this.part).forEach(([x, z], i) => { const p = this.st(i); if (p > 0.72 && p < 0.84 && Math.hypot(pl.x - x, pl.z - z) < 2) this.hurt([x, 1, z]); }); }
}
const meteor = kp({ id: 'star_kt_meteor_drop', label: 'Meteor Drop', size: [14, 2, 16], tags: ['meteor', 'rock', 'falling', 'timing'], hazard: 'star_meteor',
  props: { period: N('Cycle (s)', 3.6, 1.5, 10, 0.1, 'Each crater takes a rock once per cycle, one after another') },
  description: 'Three glowing target rings in the road where small meteors come down in turn: the ring grows as its rock falls. Be under one when it lands and you tumble.',
  buildMesh: (part, kit) => { const g = kit.group(); const rocks = [], marks = [], falling = kit.group(); g.add(falling);
    for (const [x, z] of SPOTS(part)) { const m = kit.mesh(new THREE.RingGeometry(1.9, 2.5, 28).rotateX(-Math.PI / 2), glow(kit, RED, 1.2)); m.position.set(x, 0.06, z); m.castShadow = false; g.add(m); marks.push(m);
      const r = rockLump(kit, 1.1, 'rock', Math.round(x * 7 + z)); r.position.set(x, 20, z); falling.add(r); rocks.push(r); const fl = kit.mesh(new THREE.ConeGeometry(0.9, 2.6, 8), glow(kit, ORANGE, 1.6)); fl.position.y = 1.6; fl.castShadow = false; r.add(fl); }
    g.userData.refs = { rocks, marks, falling }; return g; },
  create: (part, ctx) => new Meteor(part, ctx) });

// ---- 5. Tractor Beam
class Tractor extends Piece {
  x() { return Math.sin(this.ph * TAU) * (W(this.part) / 2 - 2); }
  anim() { const r = this.refs; if (r.head) r.head.position.x = this.x(); }
  hit(l, k) { if (Math.abs(l.x - this.x()) < 2 && Math.abs(l.z) < 2.5 && l.y < 4) { if (k.speed > 8) k.speed *= 0.8; return 'wobble'; } return null; }
}
const tractor = kp({ id: 'star_kt_tractor_beam', label: 'Tractor Beam', size: [16, 8, 3], tags: ['beam', 'gantry', 'slow', 'sweeper'], hazard: 'star_tractor',
  props: { period: N('Sweep (s)', 4, 1.5, 10, 0.1) },
  description: 'A docking gantry over the road whose tractor-beam head slides from kerb to kerb. Drive through the green cone and it grabs you: you wobble and lose speed.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const w = W(part);
    for (const sx of [-1, 1]) { const leg = F.panel(0.8, 7.5, 0.8, 'metal', 0.06); leg.position.set(sx * (w / 2 + 0.8), 0, 0); g.add(leg); }
    const beam = F.panel(w + 2.6, 0.8, 1, 'hull', 0.08); beam.position.y = 7.5; g.add(beam);
    const head = kit.group(); head.position.y = 7; g.add(head); const pod = F.panel(1.8, 0.9, 1.6, 'navy', 0.12); head.add(pod); const lens = kit.mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.2, 16), glow(kit, LIME, 1.6)); lens.position.y = -0.5; head.add(lens);
    const cone = kit.mesh(new THREE.ConeGeometry(2, 6.6, 20, 1, true), glassMat(kit, LIME, 0.25)); cone.position.y = -3.6; cone.castShadow = false; head.add(cone);
    g.userData.refs = { head }; return g; },
  colliders: (part) => { const w = W(part); return [box(0.8, 7.5, 0.8, [-(w / 2 + 0.8), 0, 0]), box(0.8, 7.5, 0.8, [w / 2 + 0.8, 0, 0]), box(w + 2.6, 0.8, 1, [0, 7.5, 0])]; },
  create: (part, ctx) => new Tractor(part, ctx) });

// ---- 6. Orbit Pylon
class Orbit extends Piece {
  pods(fn) { const R = num(this.part, 'reach', 5), a0 = this.ph * TAU; for (let i = 0; i < 3; i++) { const a = a0 + (i / 3) * TAU; fn(Math.sin(a) * R, Math.cos(a) * R); } }
  anim() { if (this.refs.rot) this.refs.rot.rotation.y = this.ph * TAU; }
  hit(l) { let h = null; if (Math.hypot(l.x, l.z) < 1.8) h = 'bump'; this.pods((x, z) => { if (Math.hypot(l.x - x, l.z - z) < 1.8 && l.y < 3) h = 'bump'; }); return h; }
  onFoot(p) { this.pods((x, z) => { if (Math.hypot(p.x - x, p.z - z) < 1.1) this.hurt([x, 1, z]); }); }
}
const orbit = kp({ id: 'star_kt_orbit_pylon', label: 'Orbit Pylon', size: [12, 5, 12], tags: ['orbit', 'pylon', 'bumper', 'sweeper'], hazard: 'star_orbit',
  props: { period: N('Orbit (s)', 4, 1.5, 10, 0.1), reach: N('Orbit radius (m)', 5, 3, 8, 0.25) },
  description: 'A beacon pylon in the middle of the road with three little moon pods circling it. Pick a side and slip between the pods, or get bumped.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const R = num(part, 'reach', 5);
    const base = kit.cyl(1.4, 1.6, 0.5, F.m('navy'), 16); base.position.y = 0.25; g.add(base); const col = kit.cyl(0.5, 0.6, 3.6, F.m('hull'), 12); col.position.y = 0.6; g.add(col); const tip = kit.mesh(new THREE.SphereGeometry(0.6, 14, 10), glow(kit, ORANGE, 1.5)); tip.position.y = 4.2; g.add(tip);
    const orbitRing = kit.mesh(new THREE.TorusGeometry(R, 0.05, 6, 48).rotateX(Math.PI / 2), glow(kit, CYAN, 0.8)); orbitRing.position.y = 1.2; orbitRing.castShadow = false; orbitRing.userData.passable='orbit guide'; g.add(orbitRing);
    const rot = kit.group(); g.add(rot); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; const pod = rockLump(kit, 0.9, ['rock', 'dust', 'metal'][i], i + 3); pod.position.set(Math.sin(a) * R, 1.2, Math.cos(a) * R); rot.add(pod); }
    g.userData.refs = { rot }; return g; },
  colliders: () => [cyl(1.5, 0.75),cyl(0.55,4.65)],
  create: (part, ctx) => new Orbit(part, ctx) });

// ---- 7. Low-G Ring
class LowG extends Piece {
  anim() { if (this.refs.ring) this.refs.ring.rotation.z = this.t * 0.8; }
  hit(l) { const R = num(this.part, 'radius', 4.5); if (Math.abs(l.z) < 1.2 && Math.abs(l.x) < R - 0.6 && l.y < R * 2) { this.sfx('whoosh', { pitch: 0.7 }); this.burst('sparkle', this.world(l.x, 1, 0), { count: 10, color: VIOLET }); return { launch: num(this.part, 'power', 8) }; } return null; }
  onFoot(p) { if (Math.abs(p.z) < 0.7 && Math.abs(p.x) < 3 && (this._fc || 0) <= this.t) { this._fc = this.t + 1; try { this.player.bounce?.(14); } catch (e) { /* */ } } }
}
const lowG = kp({ id: 'star_kt_lowg_ring', label: 'Low-G Ring', size: [10, 10, 1], tags: ['gravity', 'ring', 'hop', 'stunt'], hazard: 'star_lowg',
  props: { radius: N('Ring radius (m)', 4.5, 3, 8, 0.25), power: N('Hop power', 8, 4, 16, 0.5, 'Upward speed when gravity lets go') },
  description: 'A violet holo ring standing on the road: drive through it and gravity lets go for a moment, so the kart floats up into a long, slow hop. Great before a gap or a crest.',
  buildMesh: (part, kit) => { const g = kit.group(); const R = num(part, 'radius', 4.5);
    const ring = kit.mesh(new THREE.TorusGeometry(R, 0.22, 8, 48), glow(kit, VIOLET, 1.5)); ring.position.y = R; ring.castShadow = false; g.add(ring);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const n = kit.mesh(new THREE.OctahedronGeometry(0.3), glow(kit, CYAN, 1.2)); n.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); ring.add(n); }
    const disc = kit.mesh(new THREE.CircleGeometry(R - 0.3, 32), glassMat(kit, VIOLET, 0.12)); disc.position.y = R; disc.castShadow = false; g.add(disc);
    g.userData.refs = { ring }; return g; },
  create: (part, ctx) => new LowG(part, ctx) });

// ---- 8. Pulsar Press
class Press extends Piece {
  slot() { return Math.floor(this.ph * 4) % 4; }
  sx() { const w = W(this.part); return -w / 2 + w / 8 + (this.slot() * w) / 4; }
  down() { const p = frac(this.ph * 4); return p < 0.45 ? 0 : p < 0.55 ? (p - 0.45) / 0.1 : p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15; }
  anim() { const r = this.refs; if (r.head) { r.head.position.x = this.sx(); r.head.position.y = 6.5 - this.down() * 5.6; } }
  hit(l) { const w = W(this.part); return this.down() > 0.8 && Math.abs(l.x - this.sx()) < w / 8 + 0.6 && Math.abs(l.z) < 1.8 && l.y < 2 ? 'squash' : null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const press = kp({ id: 'star_kt_pulsar_press', label: 'Pulsar Press', size: [16, 8, 4], tags: ['press', 'crusher', 'lanes', 'timing'], hazard: 'star_press',
  props: { period: N('March (s)', 4.8, 2, 12, 0.1, 'The head visits all four lanes once per cycle') },
  description: 'A gantry press whose head marches across the road one lane at a time and slams down in each. Read which lane is next and take another one.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const w = W(part);
    for (const sx of [-1, 1]) { const leg = F.panel(1, 8, 1.4, 'navy', 0.08); leg.position.set(sx * (w / 2 + 0.9), 0, 0); g.add(leg); }
    const rail = F.panel(w + 2.8, 0.7, 1.6, 'metal', 0.08); rail.position.y = 8; g.add(rail);
    for (let i = 0; i < 4; i++) { const m = kit.mesh(new THREE.BoxGeometry(w / 4 - 0.6, 0.05, 3), glow(kit, ORANGE, 0.5)); m.position.set(-w / 2 + w / 8 + (i * w) / 4, 0.05, 0); m.castShadow = false; g.add(m); }
    const head = kit.group(); g.add(head); const blk = F.panel(w / 4 - 0.2, 1.2, 3, 'hull', 0.12); head.add(blk); const face = F.glowStrip(w / 4 - 0.6, 'accent', 0.14); face.position.set(0, -0.62, 1.4); head.add(face);
    const rod = kit.cyl(0.25, 0.25, 6, F.m('metal'), 8); rod.position.y = 3.4; head.add(rod);
    g.userData.refs = { head }; return g; },
  colliders: (part) => { const w = W(part); return [box(1, 8, 1.4, [-(w / 2 + 0.9), 0, 0]), box(1, 8, 1.4, [w / 2 + 0.9, 0, 0]), box(w+2.8,0.7,1.6,[0,8,0])]; },
  create: (part, ctx) => new Press(part, ctx) });

// ---- Launch Gantry (start / finish scenery)
const gantry = kp({ id: 'star_kt_launch_gantry_rig', label: 'Launch Gantry', size: [18, 9, 2], tags: ['gantry', 'start', 'finish', 'scenery'], props: {},
  description: 'A countdown gantry over the start line: hull-white legs, a navy beam and a row of launch lights. Pure scenery.',
  buildMesh: (part, kit) => { const F = SF(kit); const g = kit.group(); const w = W(part);
    for (const sx of [-1, 1]) { const leg = F.panel(1.2, 8, 1.2, 'hull', 0.1); leg.position.set(sx * (w / 2 + 1), 0, 0); g.add(leg); const st = F.glowStrip(7, 'glow', 0.08); st.rotation.z = Math.PI / 2; st.position.set(sx * (w / 2 + 1), 4, 0.65); g.add(st); }
    const beam = F.panel(w + 3.4, 1.6, 1.2, 'navy', 0.12); beam.position.y = 7.8; g.add(beam);
    for (let i = 0; i < 5; i++) { const l = kit.mesh(new THREE.SphereGeometry(0.35, 12, 8), glow(kit, i < 4 ? RED : LIME, 1.4)); l.position.set((i - 2) * 1.6, 8.4, 0.7); g.add(l); }
    const chk = F.panel(w + 2, 0.5, 0.3, 'light', 0.05); chk.position.y = 7.3; g.add(chk); return g; },
  colliders: (part) => { const w = W(part); return [box(1.2, 8, 1.2, [-(w / 2 + 1), 0, 0]), box(1.2, 8, 1.2, [w / 2 + 1, 0, 0]), box(w+3.4,1.6,1.2,[0,7.8,0])]; } });

// Ribbon track pieces: the road comes with its machine
const T = { theme: 'metal' };
export const KART_PIECES = [
  trackPiece(airlock, { ...T, length: 16 }),
  trackPiece(comet, { ...T, length: 18, theme: 'neon' }),
  trackPiece(magRail, { ...T, fam: 'pads', length: 16, surface: 'mag', theme: 'neon' }),
  trackPiece(meteor, { ...T, length: 24 }),
  trackPiece(tractor, { ...T, length: 16 }),
  trackPiece(orbit, { ...T, length: 22, width: 18 }),
  trackPiece(lowG, { ...T, fam: 'jumps', length: 24, theme: 'neon', mounts: () => [{ f: 0.3 }] }),
  trackPiece(press, { ...T, length: 16 }),
  trackPiece(gantry, { ...T, id: 'star_kt_launch_gantry', fam: 'basics', label: 'Launch Gantry (finish line)', desc: 'A short straight whose launch gantry stands over the start / finish line: lay it right after a Start Grid (the arch rises 4 m back, on the line). The race needs the kit Start Grid for its line and slots.', width: 14,
    props: { length: N('Length', 10, 6, 40, 1) }, drop: ['period', 'phase'],
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length)] }] }), mounts: () => [{ at: [0, 0, -4] }],
    extraDef: { kartHazard: false } }),
];

// ================================================================== full track: Ringside Run (rebuilt from the star pieces)
export function ringsideRunTrack(base = 1) {
  const M = { theme: 'metal' }, Nn = { theme: 'neon' };
  const list = [
    ['kt_grid', { length: 24, gridSlots: 8, edgeL: 'wall', edgeR: 'wall', ...M }], ['star_kt_launch_gantry', { ...M, length: 10 }], ['star_kt_mag_rail', { length: 16, ...Nn }],
    ['kt_bank_90', { radius: 24, bank: 22, edgeL: 'rail', ...Nn }], ['star_kt_airlock_doors', { length: 16, period: 3.4, ...M }], ['star_kt_comet_crossing', { length: 18, ...Nn }],
    ['kt_curve_90', { radius: 26, bank: 8, ...M }], ['star_kt_lowg_ring', { length: 24, ...Nn }], ['kt_straight', { length: 6, ...M }],
    ['kt_corkscrew_l', { length: 34, radius: 6, ...Nn }], ['star_kt_tractor_beam', { length: 16, ...M }],
    ['kt_curve_90', { radius: 24, ...M }], ['star_kt_orbit_pylon', { length: 22, width: 18, ...M }], ['star_kt_pulsar_press', { length: 16, ...M }], ['kt_straight', { length: 10, ...M }],
    ['kt_hairpin', { radius: 16, angle: 90, edgeL: 'bumper', ...Nn }], ['star_kt_meteor_drop', { length: 24, ...M }], ['kt_straight', { length: 20, ...M }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, base, 0], yaw: 0 }, 'rr', { back: 17, side: 14 }); // index 1 is the finish arch
  const { parts, lastOut } = layChain(list, { pos: [0, base, 0], yaw: 0 }, 'rr');
  const close = closeChain(parts, lastOut, 'rr_close'); if (close) { close.props.theme = 'metal'; parts.push(close); }
  return parts;
}
export { pieceGeom, localToWorld, dirToWorld, DECK_Y };
