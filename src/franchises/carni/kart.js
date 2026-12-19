import { sweptSection } from '../../collision/sweptSection.js';
import { coneRoof } from '../../collision/trackSolids.js';
// carni Wave 4 racing: rides (defineVehicle), eight midway kart-track pieces and one full track, "Calliope Loop".
//   Rides: Carousel Kart (kart: a carousel horse bolted to a striped chassis, kite trait = parasol glide on jumps), Penny-Farthing
//     Highwheel (bike, 'tall': brake hard and you go over the bars), Swan Pedalo (boat, paddle-wheel steamer), Cannonball Rocket
//     (rocket, 'firework': light the fuse and hang on), Calliope Express (rail, class-unique: a steam-organ train on its own loop).
//   Kart pieces (the kart physics reads def.hazard + kartHit(local) on any entity; boosts call the kart's own boost()):
//     Carousel Sweep    horses on a turntable sweep across the road             -> bump
//     Hoop of Fire      a flaming ring: thread the middle for a boost, clip it  -> spin
//     Beat Barrier      striped booms drop across the road on every downbeat    -> squash
//     Cannon Launcher   drive into the cannon mouth                             -> launch
//     Beat Boost Pad    pulses on the beat: hit it lit for a big boost           -> boost
//     Punch Clown       a giant punching clown at the roadside swings in         -> bump
//     Calliope Vent     steam blasts across the road on beats 2 and 4           -> wobble
//     Teacup Twister    a spinning teacup floor in the road                     -> spin (drift through to keep control)
//   Plus the Ticket Arch (start / finish banner). Every piece keeps a per-kart cooldown.
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { box, cyl, ellipsoid } from '../../collision/shapes.js';
import { Mech, num } from '../../parts/mech_util.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { K, C, ball, cylC, coneC, torusC, bulb, bulbRow, stripeCyl, stripeCone, awning, carouselHorse, clownHead, brassGear, circusDrum } from './models.js';
import { beatsNow, sigOf } from './mechs2.js';
import { trackPiece } from './retro.js';

const TAU = Math.PI * 2;
const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, ...(tip ? { tip } : {}) });
const named = (o, n) => { o.name = n; return o; };

// ================================================================== rides
function carouselKart(kit) {
  const F = K(kit); const g = kit.group();
  const tub = F.panel(1.5, 0.45, 2.3, 'crimson', 0.18); tub.position.y = 0.3; g.add(tub);
  for (let i = 0; i < 5; i++) { const s = kit.box(1.52, 0.46, 0.22, F.m('cream')); s.position.set(0, 0.3, -0.9 + i * 0.45); if (i % 2) g.add(s); }
  const rim = kit.box(1.6, 0.08, 2.4, F.m('brass')); rim.position.y = 0.75; g.add(rim);
  const horse = carouselHorse(kit, { keyName: 'kkey' }); horse.scale.setScalar(0.62); horse.position.set(0, 0.78, 0.05); g.add(horse);
  const pole = kit.cyl(0.04, 0.04, 1.7, F.m('brass'), 8); pole.position.set(0, 0.78, 0.35); g.add(pole); const cap = stripeCone(kit, 0.45, 0.35, 8); cap.position.set(0, 2.45, 0.35); g.add(cap);
  for (const [x, z] of [[-0.78, 0.75], [0.78, 0.75], [-0.78, -0.75], [0.78, -0.75]]) { const w = cylC(kit, 0.32, 0.32, 0.26, F.m('ink'), 14); w.rotation.z = Math.PI / 2; w.position.set(x, 0.32, z); g.add(w); const hub = cylC(kit, 0.14, 0.14, 0.28, F.m('brass'), 8); hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); g.add(hub); }
  const br = bulbRow(kit, 1.2, 5, 'bulb', 'crimson', 0.06); br.position.set(0, 0.6, 1.17); g.add(br);
  g.userData.seat = [0, 1.25, -0.15];
  return g;
}
function highwheel(kit) {
  const F = K(kit); const g = kit.group();
  const big = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 28), F.m('ink')); big.rotation.y = Math.PI / 2; big.position.set(0, 0.95, 0.35); g.add(big);
  for (let i = 0; i < 12; i++) { const sp = kit.box(0.02, 1.85, 0.02, F.m('brass')); const piv = kit.group(sp); sp.position.y = -0.925; piv.position.set(0, 0.95, 0.35); piv.rotation.x = (i / 12) * Math.PI; g.add(piv); }
  const hub = cylC(kit, 0.1, 0.1, 0.2, F.m('brass'), 10); hub.rotation.z = Math.PI / 2; hub.position.set(0, 0.95, 0.35); g.add(hub);
  const small = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.04, 6, 16), F.m('ink')); small.rotation.y = Math.PI / 2; small.position.set(0, 0.25, -0.9); g.add(small);
  const spine = kit.box(0.06, 0.06, 1.5, F.m('crimson')); spine.position.set(0, 1.3, -0.3); spine.rotation.x = -0.75; g.add(spine);
  const fork = kit.box(0.06, 1.0, 0.06, F.m('crimson')); fork.position.set(0, 0.95, 0.35); g.add(fork);
  const bars = kit.box(0.8, 0.05, 0.05, F.m('brass')); bars.position.set(0, 1.98, 0.42); g.add(bars); for (const sx of [-1, 1]) { const grip = ball(kit, 0.06, F.m('cream')); grip.position.set(sx * 0.4, 1.98, 0.42); g.add(grip); }
  const saddle = F.panel(0.24, 0.08, 0.36, 'woodDark', 0.04); saddle.position.set(0, 1.92, 0.05); g.add(saddle);
  const pen = kit.box(0.3, 0.2, 0.02, F.m('crimson')); pen.position.set(0, 2.25, -0.2); g.add(pen); const pole = kit.cyl(0.015, 0.015, 0.6, F.m('brass'), 6); pole.position.set(0, 1.85, -0.2); g.add(pole);
  g.userData.seat = [0, 2.0, 0.0];
  return g;
}
function swanPedalo(kit) {
  const F = K(kit); const g = kit.group();
  const hull = kit.mesh(new THREE.SphereGeometry(1, 20, 12, 0, TAU, Math.PI / 2, Math.PI / 2), F.m('white')); hull.scale.set(1.1, 0.6, 1.7); hull.rotation.x = Math.PI; hull.position.y = 0.55; g.add(hull);
  const deck = kit.box(1.8, 0.1, 2.6, F.m('cream')); deck.position.y = 0.5; g.add(deck);
  const neck = kit.mesh(new THREE.TorusGeometry(0.55, 0.16, 8, 16, Math.PI * 1.1), F.m('white')); neck.rotation.y = Math.PI / 2; neck.position.set(0, 1.1, 1.3); g.add(neck);
  const head = ball(kit, 0.24, F.m('white')); head.position.set(0, 1.62, 1.65); g.add(head); const beak = coneC(kit, 0.09, 0.3, F.m('orange'), 8); beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.58, 1.95); g.add(beak);
  for (const sx of [-1, 1]) { const eye = ball(kit, 0.04, F.m('ink')); eye.position.set(sx * 0.16, 1.68, 1.78); g.add(eye); const wing = kit.blob ? kit.blob(0.5, F.m('white')) : ball(kit, 0.5, F.m('white')); wing.scale.set(0.35, 0.6, 1.2); wing.position.set(sx * 0.9, 0.8, -0.3); g.add(wing);
    const wheel = cylC(kit, 0.45, 0.45, 0.12, F.m('crimson'), 12); wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 1.15, 0.45, -0.4); g.add(wheel); }
  const bench = F.panel(1.2, 0.18, 0.45, 'crimson', 0.05); bench.position.set(0, 0.6, -0.4); g.add(bench);
  const canopy = awning(kit, 1.6, 1.0); canopy.position.set(0, 2.2, -0.4); g.add(canopy); for (const sx of [-0.75, 0.75]) { const p = kit.cyl(0.03, 0.03, 1.6, F.m('brass'), 6); p.position.set(sx, 0.6, -0.4); g.add(p); }
  g.userData.seat = [0, 0.8, -0.4];
  return g;
}
function cannonball(kit) {
  const F = K(kit); const g = kit.group();
  const body = stripeCyl(kit, 0.6, 0.6, 2.4, 10, 'crimson', 'cream', 2); body.position.y = 0.6; g.add(body);
  const nose = kit.cone(0.6, 1.0, F.m('brass'), 18); nose.position.y = 3.0; g.add(nose); const tip = bulb(kit, 0.12, 'bulb'); tip.position.y = 4.05; g.add(tip);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const fin = kit.box(0.08, 0.9, 0.6, F.m('teal')); fin.position.set(Math.cos(a) * 0.62, 0.6, Math.sin(a) * 0.62); fin.rotation.y = -a; g.add(fin); }
  for (const y of [0.6, 1.8, 3.0]) { const b = kit.cyl(0.63, 0.63, 0.07, F.m('brass'), 18); b.position.y = y; g.add(b); }
  const fuse = kit.cyl(0.03, 0.03, 0.5, F.m('ink'), 6); fuse.position.set(0, 0.1, 0); g.add(fuse); const spark = bulb(kit, 0.1, 'orange'); spark.position.y = 0.05; g.add(spark);
  const star = kit.box(0.3, 0.3, 0.04, F.g('bulb', 0.8)); star.position.set(0, 2.2, 0.62); star.rotation.z = Math.PI / 4; g.add(star);
  g.userData.seat = [0, 2.0, 0.66];
  return g;
}
function calliopeDecor(o, kit) {
  const F = K(kit); const cab = o.children?.length ? o : o; const top = kit.group(); top.position.set(0, 1.2, 0);
  for (let i = 0; i < 5; i++) { const p = kit.cyl(0.07, 0.07, 0.4 + (i % 3) * 0.15, F.m('brass'), 8); p.position.set(-0.4 + i * 0.2, 0, -0.5); top.add(p); }
  const aw = awning(kit, 1.4, 0.6); aw.position.set(0, 0.9, -0.2); top.add(aw); const br = bulbRow(kit, 1.2, 5, 'bulb', 'crimson', 0.05); br.position.set(0, 0.7, 0.1); top.add(br);
  cab.add(top); return o;
}
const carouselKartRec = { id: 'carni_vh_carousel_kart', label: 'Carousel Kart', class: 'kart', franchise: 'carni', stats: { top: 20, acc: 3.2, turn: 2.0, mass: 4, hull: 5 }, traits: ['kite'], tier: 1, tags: ['carni', 'carousel', 'kart', 'racing'],
  description: 'A painted carousel horse bolted to a candy-striped chassis, pole, canopy and all. Hop and hold Jump while steering to drift; on jumps the striped canopy opens like a parasol and floats you. Press Interact next to it to climb on', buildMesh: (kit) => carouselKart(kit) };
export const carouselKartV = defineVehicle(carouselKartRec);
export const highwheelV = defineVehicle({ id: 'carni_vh_highwheel', label: 'Penny-Farthing Highwheel', class: 'bike', franchise: 'carni', stats: { top: 16, acc: 2.4, turn: 1.6, mass: 2, hull: 3 }, traits: ['tall'], tier: 1, tags: ['carni', 'bicycle', 'penny farthing', 'acrobat'],
  description: 'A ringmaster\'s penny-farthing with a pennant: you sit high enough to see over the midway. Brake hard and you go over the bars! Press Interact next to it to climb up', buildMesh: (kit) => highwheel(kit) });
export const swanV = defineVehicle({ id: 'carni_vh_swan_pedalo', label: 'Swan Pedalo', class: 'boat', franchise: 'carni', stats: { top: 9, acc: 2.0, turn: 1.4, mass: 4, hull: 5 }, traits: ['steamer'], tier: 0, water: 'float', tags: ['carni', 'boat', 'swan', 'pedalo', 'pier'],
  description: 'The tunnel-of-love swan boat with paddle wheels and a striped canopy: steady and stately on the pier lagoon. Press Interact next to it to step aboard', buildMesh: (kit) => swanPedalo(kit) });
export const cannonballV = defineVehicle({ id: 'carni_vh_cannonball', label: 'Human Cannonball Rocket', class: 'rocket', franchise: 'carni', stats: { top: 24, acc: 4, turn: 1.4, mass: 2, hull: 2 }, traits: ['firework'], tier: 2, tags: ['carni', 'rocket', 'cannonball', 'firework', 'stunt'],
  description: 'The Great Cannonball act, strapped to a striped firework. Press Jump to light the fuse, then hang on and steer the arc: it ends in a shower of confetti. Press Interact next to it to climb in', buildMesh: (kit) => cannonball(kit) });
const calliopeRec = { id: 'carni_vh_calliope_express', label: 'Calliope Express', class: 'rail', franchise: 'carni', model: { style: 'coaster', c: C.crimson, a: C.bulb }, stats: { top: 18, acc: 2.5, mass: 5, hull: 6, safe: 40 }, traits: ['steamer'], tier: 1, railShape: 'bend', tags: ['carni', 'train', 'calliope', 'rail', 'music'],
  description: 'A little steam-organ train on its own curving track: the pipes toot the carnival theme as it chuffs round the bend of the midway. Press Interact next to it to ride' };
export const calliopeV = defineVehicle({ ...calliopeRec, buildMesh: (kit, part) => calliopeDecor(BUILDERS.rail(kit, calliopeRec.model, part, calliopeRec), kit) });
export const RIDES = [carouselKartV, highwheelV, swanV, cannonballV, calliopeV].filter(Boolean);

// ================================================================== kart pieces
class Piece extends Mech {
  constructor(part, ctx) { super(part, ctx); this._cd = new WeakMap(); this.alwaysActive = true; }
  get B() { return beatsNow(this.ctx); }
  kartHit(l, body) {
    const k = body || this; const now = this.ctx.time ?? this.t; if (now < (this._cd.get(k) || 0)) return null;
    const r = this.hit(l, k); if (r) this._cd.set(k, now + (typeof r === 'object' ? 0.6 : r === 'boost' ? 1.2 : 1.0));
    return r === 'boost' ? null : r;
  }
  hit() { return null; }
  step(dt) { this.anim?.(dt); if (!this.player?.mounted) this.onFoot?.(dt); } // karts get kartHit; onFoot is for walkers only
  foot() { const p = this.playerLocal(); return p && Math.abs(p.y) < 3 && !this.player?.mounted ? p : null; }
  boostKart(k, s, t) { try { k.boost?.(s, t, 'carni'); } catch (e) { /* */ } }
}
const kp = (o) => ({ category: 'sports', scaleMode: 'none', tier: 1, franchise: 'carni', w4: true, kartHazard: true, colliders: () => [], ...o, tags: ['kart', 'track', 'race', 'carnival', ...(o.tags || [])], family: 'hazards', props: o.props || {} });

// ---- 1. Carousel Sweep: a turntable at the roadside; four horses on long arms sweep across the road
class Sweep extends Piece {
  ang() { return this.B * (TAU / (4 * Math.max(1, num(this.part, 'bars', 1)) * 4)) * 4; }
  anim() { if (this.refs.rot) this.refs.rot.rotation.y = this.ang(); }
  arms(fn) { const R = num(this.part, 'reach', 7), a0 = this.ang(); for (let i = 0; i < 4; i++) { const a = a0 + (i / 4) * TAU; fn(Math.sin(a) * R, Math.cos(a) * R); } }
  hit(l) { let h = null; this.arms((x, z) => { if (Math.hypot(l.x - x, l.z - z) < 1.6 && l.y < 2.5) h = 'bump'; }); return h; }
  onFoot() { const p = this.foot(); if (!p) return; this.arms((x, z) => { if (Math.hypot(p.x - x, p.z - z) < 1.0 && p.y < 2) this.player?.hurt?.(1, { from: this.world(x, 1, z) }); }); }
}
const sweep = kp({ id: 'carni_kt_carousel_sweep', label: 'Carousel Sweep', size: [16, 4, 16], tags: ['carousel', 'sweeper', 'rhythm'], hazard: 'carni_sweep',
  props: { reach: N('Arm reach (m)', 7, 4, 14, 0.5, 'How far the horses reach: set it to cross the road'), bars: N('Bars per turn', 1, 1, 4, 1, 'One full turn every this many bars (follows the level tempo)') },
  description: 'A carousel hub beside the road whose horses ride out on long brass arms and sweep across it, one turn per bar. Slip between the horses or get bumped.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const R = num(part, 'reach', 7);
    const base = circusDrum(kit, 1.6, 0.6); g.add(base); const roof = stripeCone(kit, 1.9, 1.4, 12); roof.position.y = 3.2; g.add(roof); const pole = stripeCyl(kit, 0.25, 0.25, 3.2, 6, 'brass', 'cream', 1); g.add(pole);
    const rot = kit.group(); rot.position.y = 0; g.add(rot);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const arm = kit.box(0.12, 0.12, R, F.m('brass')); arm.position.set(Math.sin(a) * R / 2, 2.4, Math.cos(a) * R / 2); arm.rotation.y = a; rot.add(arm); const h = carouselHorse(kit, { keyName: 'sk' + i }); h.scale.setScalar(0.8); h.position.set(Math.sin(a) * R, 0.2, Math.cos(a) * R); h.rotation.y = a + Math.PI / 2; rot.add(h); const p = kit.cyl(0.05, 0.05, 2.3, F.m('brass'), 6); p.position.set(Math.sin(a) * R, 0.2, Math.cos(a) * R); rot.add(p); }
    g.userData.refs = { rot }; return g; },
  colliders: () => [cyl(1.6,0.6),cyl(0.25,3.2),coneRoof(1.9,1.4,[0,3.2,0])], create: (part, ctx) => new Sweep(part, ctx) });

// ---- 2. Hoop of Fire: thread the middle = boost; clip the burning rim = spin
class Hoop extends Piece {
  anim() { const f = this.refs.fl; if (f) f.rotation.z = this.t * 1.5; }
  hit(l, k) { const R = num(this.part, 'radius', 3), cy = R + 0.6; const d = Math.hypot(l.x, l.y + 0.4 - cy); if (Math.abs(l.z) > 0.8) return null; if (d < R - 1.0) { this.boostKart(k, 1.5, 1.4); this.sfx('whoosh', { pitch: 1.3 }); this.burst('sparkle', this.world(0, cy, 0), { count: 10, color: C.orange }); return 'boost'; } if (d < R + 0.6) return 'spin'; return null; }
  onFoot() { const p = this.foot(); if (!p) return; const R = num(this.part, 'radius', 3), d = Math.hypot(p.x, p.y + 0.8 - R - 0.6); if (Math.abs(p.z) < 0.5 && Math.abs(d - R) < 0.4) this.player?.hurt?.(1, { from: this.world(0, R, 0), kind: 'fire' }); }
}
const hoop = kp({ id: 'carni_kt_fire_hoop', label: 'Hoop of Fire', size: [8, 7.5, 1], tags: ['fire', 'hoop', 'boost', 'stunt'], hazard: 'carni_hoop',
  props: { radius: N('Hoop radius (m)', 3, 2, 6, 0.25, 'Put it after a kicker for a mid-air threading') },
  description: 'The lion-tamer\'s hoop, ablaze, on two striped posts over the road. Thread the middle for a big boost; clip the burning rim and you spin out.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const R = num(part, 'radius', 3), cy = R + 0.6;
    const ring = kit.mesh(new THREE.TorusGeometry(R, 0.14, 8, 40), F.m('brass')); ring.position.y = cy; g.add(ring);
    const fl = kit.group(); fl.position.y = cy; g.add(fl); const n = Math.round(R * 6); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const f = kit.mesh(new THREE.ConeGeometry(0.2, 0.7, 5), F.g(i % 2 ? 'orange' : 'bulb', 1.3)); f.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); f.rotation.z = a - Math.PI / 2; f.castShadow = false; fl.add(f); }
    for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.12, 0.14, cy, 6, 'crimson', 'cream', 1); p.position.x = sx * (R + 0.2); g.add(p); const b = kit.box(0.5, 0.15, 0.5, F.m('brass')); b.position.x = sx * (R + 0.2); g.add(b); }
    g.userData.refs = { fl }; return g; },
  create: (part, ctx) => new Hoop(part, ctx) });

// ---- 3. Beat Barrier: two striped booms that slam down across the road on beat 1 and lift on beat 2
class Barrier extends Piece {
  down() { const s = sigOf(this.ctx), b = this.B, ib = b - Math.floor(b / s) * s; return ib < 1 ? 1 : ib < 1.3 ? 1 - (ib - 1) / 0.3 : ib > s - 0.25 ? (ib - (s - 0.25)) / 0.25 : 0; }
  anim() { const d = this.down(), r = this.refs; if (r.L) r.L.rotation.z = (1 - d) * 1.3; if (r.R) r.R.rotation.z = -(1 - d) * 1.3; if (r.lamp) r.lamp.visible = d > 0 || Math.floor(this.B * 4) % 2 === 0; }
  hit(l) { const W = num(this.part, 'width', 14); return this.down() > 0.8 && Math.abs(l.z) < 1.0 && Math.abs(l.x) < W / 2 && l.y < 2 ? 'squash' : null; }
  // walkers: the shared crush primitive through systems/hazards.js (same squash region and timing as karts)
}
const barrier = kp({ id: 'carni_kt_beat_barrier', label: 'Beat Barrier', size: [15, 4, 1.5], tags: ['gate', 'boom', 'crush', 'rhythm'], hazard: 'carni_barrier',
  props: { width: N('Road width (m)', 14, 6, 30, 0.5) },
  description: 'Two red-and-white booms that slam down across the road on every downbeat and lift on the next beat (they flash just before). Cross between the slams or get squashed.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const W = num(part, 'width', 14); const refs = {};
    for (const sx of [-1, 1]) { const post = F.panel(0.7, 1.6, 0.7, 'brass', 0.08); post.position.x = sx * (W / 2 + 0.4); g.add(post); const piv = kit.group(); piv.position.set(sx * (W / 2 + 0.4), 1.3, 0); g.add(piv);
      for (let i = 0; i < 6; i++) { const seg = kit.box(W / 12, 0.3, 0.3, F.m(i % 2 ? 'cream' : 'crimson')); seg.position.x = -sx * (W / 24 + (i * W) / 12); piv.add(seg); } if (sx < 0) refs.L = piv; else refs.R = piv; }
    const lamp = bulb(kit, 0.18, 'red'); lamp.position.set(-W / 2 - 0.4, 1.8, 0); g.add(lamp); const l2 = bulb(kit, 0.18, 'red'); l2.position.set(W / 2 + 0.4, 1.8, 0); lamp.add(l2); l2.position.set(W + 0.8, 0, 0); refs.lamp = lamp;
    g.userData.refs = refs; return g; },
  colliders: (part) => { const W = num(part, 'width', 14); return [box(0.7, 1.6, 0.7, [-(W / 2 + 0.4), 0, 0]), box(0.7, 1.6, 0.7, [W / 2 + 0.4, 0, 0])]; }, create: (part, ctx) => new Barrier(part, ctx) });

// ---- 4. Cannon Launcher: a big circus cannon lying in the road: drive into the mouth and you are fired up and over
class Cannon extends Piece {
  hit(l) { if (Math.abs(l.x) < 2.2 && l.z > -2.5 && l.z < 0.5 && l.y < 2.5) { this.sfx('explode', { pitch: 1.4, volume: 0.7 }); this.burst('confetti', this.world(0, 2, 2), { count: 24 }); return { launch: num(this.part, 'power', 18) }; } return null; }
  onFoot() { const p = this.foot(); if (p && Math.abs(p.x) < 1.2 && p.z > -2 && p.z < 0 && p.y < 1.5 && (this._fc || 0) <= this.t) { this._fc = this.t + 1; try { this.player.launch?.([0, 0, 0]); } catch (e) {} try { this.player.bounce(22); } catch (e) {} this.sfx('explode', { pitch: 1.4, volume: 0.6 }); } }
}
const cannon = kp({ id: 'carni_kt_cannon_launcher', label: 'Cannon Launcher', size: [5, 3, 6], tags: ['cannon', 'launch', 'jump', 'stunt'], hazard: 'carni_cannon',
  props: { power: N('Launch power', 18, 8, 30, 1, 'Upward speed given to the kart') },
  description: 'A huge spangled circus cannon set into the road, mouth toward you. Drive in and BOOM: you are fired up and over the next stretch in a shower of confetti.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const barrel = stripeCyl(kit, 1.8, 2.2, 5, 12, 'teal', 'cream', 2); barrel.rotation.x = Math.PI / 2 - 0.22; barrel.position.set(0, 0.2, -2.4); g.add(barrel);
    const mouth = kit.mesh(new THREE.TorusGeometry(2.1, 0.22, 8, 24), F.m('brass')); mouth.position.set(0, 1.3, 2.5); mouth.rotation.x = -0.22; g.add(mouth);
    const ramp = F.panel(3.6, 0.3, 2.4, 'woodDark', 0.04); ramp.position.set(0, 0, 3.2); g.add(ramp); for (const sx of [-1, 1]) { const w = cylC(kit, 1.3, 1.3, 0.3, F.m('crimson'), 16); w.rotation.z = Math.PI / 2; w.position.set(sx * 2.4, 1.3, -1); g.add(w); }
    const star = kit.box(0.6, 0.6, 0.05, F.g('bulb', 0.9)); star.rotation.z = Math.PI / 4; star.position.set(0, 2.9, -0.5); g.add(star); return g; },
  colliders: ()=>{
    const out=[box(3.6,0.3,2.4,[0,0,3.2])];
    for(const sx of [-1,1])out.push(ellipsoid(0.15,1.3,1.3,[sx*2.4,0,-1]));
    // Hollow candy-striped barrel. Match the cylinder's original foot,
    // taper and launch pitch so its entrance stays open on foot.
    const edge=(end,i)=>{
      const a=i*Math.PI/12, angle=Math.PI/2-0.22, r=2.2-end*0.4;
      const pt=t=>[t*Math.sin(a),0.2+5*end*Math.cos(angle)-t*Math.cos(a)*Math.sin(angle),
        -2.4+5*end*Math.sin(angle)+t*Math.cos(a)*Math.cos(angle)];
      return [pt(r+0.04),pt(r-0.15)];
    };
    for(let i=0;i<24;i++) {
      const arc=end=>[...edge(end,i),...edge(end,i+1).reverse()];
      sweptSection(out,arc(0),arc(1),{});
    }
    return out;
  },
  create: (part, ctx) => new Cannon(part, ctx) });

// ---- 5. Beat Boost Pad: lit on the beat; hit it while lit for a big boost, between beats for a small one
class BeatPad extends Piece {
  lit() { const ph = this.B - Math.floor(this.B); return ph < 0.3 || ph > 0.85; }
  anim() { const r = this.refs, on = this.lit(); if (r.glow && r.glow.material.emissiveIntensity !== undefined) r.glow.material.emissiveIntensity = on ? 1.6 : 0.2; }
  hit(l, k) { const w = num(this.part, 'w', 4), d = num(this.part, 'd', 4); if (Math.abs(l.x) > w / 2 || Math.abs(l.z) > d / 2 || l.y > 2) return null; const on = this.lit(); this.boostKart(k, on ? 1.6 : 1.15, on ? 1.4 : 0.6); if (on) this.burst('sparkle', this.world(0, 0.5, 0), { count: 8, color: C.bulb }); this.sfx('boost', { pitch: on ? 1.4 : 1 }); return 'boost'; }
}
const beatPad = kp({ id: 'carni_kt_beat_pad', label: 'Beat Boost Pad', size: [4, 0.2, 4], tags: ['boost', 'pad', 'rhythm', 'beat'], hazard: 'carni_beatpad',
  props: { w: N('Width', 4, 2, 12, 0.25), d: N('Length', 4, 2, 12, 0.25) },
  description: 'A drum-skin boost pad that lights on every beat. Roll over it while it is lit for a huge boost; off the beat you only get a nudge.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const w = num(part, 'w', 4), d = num(part, 'd', 4); const s = kit.box(w, 0.08, d, F.m('crimson')); g.add(s);
    const glowM = F.g('bulb', 0.2); const glow = kit.mesh(new THREE.BoxGeometry(w * 0.7, 0.04, d * 0.2).translate(0, 0.1, 0), glowM); g.add(glow);
    for (let i = 0; i < 3; i++) { const ch = kit.mesh(new THREE.BoxGeometry(w * 0.5, 0.04, 0.2).translate(0, 0.1, -d * 0.3 + i * d * 0.3), glowM); g.add(ch); }
    const rim = kit.box(w + 0.15, 0.06, 0.15, F.m('brass')); rim.position.z = d / 2; g.add(rim); const rim2 = rim.clone(); rim2.position.z = -d / 2; g.add(rim2);
    g.userData.refs = { glow }; return g; },
  sizeFor: (part) => [num(part, 'w', 4), 0.2, num(part, 'd', 4)], create: (part, ctx) => new BeatPad(part, ctx) });

// ---- 6. Punch Clown: a giant spring-loaded clown head at the roadside that boxes out across the road on beat 3
class Clown extends Piece {
  ext() { const s = sigOf(this.ctx), ib = this.B - Math.floor(this.B / s) * s; const t = ib - 2; return t < 0 ? 0 : t < 0.2 ? t / 0.2 : t < 0.8 ? 1 : Math.max(0, 1 - (t - 0.8) / 0.6); }
  anim() { const e = this.ext(), r = this.refs; if (r.fist) r.fist.position.z = 1 + e * num(this.part, 'reach', 6); if (r.spring) r.spring.scale.z = 0.2 + e * num(this.part, 'reach', 6); }
  hit(l) { const z = 1 + this.ext() * num(this.part, 'reach', 6); return this.ext() > 0.5 && Math.hypot(l.x, l.z - z) < 1.8 && l.y < 2.6 ? 'bump' : null; }
  onFoot() { const p = this.foot(); const z = 1 + this.ext() * num(this.part, 'reach', 6); if (p && this.ext() > 0.5 && Math.hypot(p.x, p.z - z) < 1.2 && p.y < 2.5) { try { this.player.launch?.([Math.sin(this.yaw) * 14, 6, Math.cos(this.yaw) * 14]); } catch (e) {} } }
}
const clown = kp({ id: 'carni_kt_punch_clown', label: 'Punch Clown', size: [3, 4, 3], tags: ['clown', 'bumper', 'punch', 'rhythm'], hazard: 'carni_clown',
  props: { reach: N('Reach (m)', 6, 2, 12, 0.5, 'How far the boxing glove springs out toward +Z') },
  description: 'A grinning clown jack-in-the-box at the roadside: on beat 3 of each bar a boxing glove springs out across the road (+Z). Get bumped, or time it.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const bx = F.panel(2.4, 2.2, 2.4, 'teal', 0.1); g.add(bx); for (let i = 0; i < 4; i++) { const s = kit.box(2.42, 0.25, 2.42, F.m('bulb')); s.position.y = 0.3 + i * 0.5; if (i % 2) g.add(s); }
    const head = clownHead(kit, 0.9); head.position.set(0, 3.0, 0); g.add(head);
    const spring = kit.mesh(new THREE.CylinderGeometry(0.3, 0.3, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), F.m('brass')); spring.position.set(0, 1.4, 1); g.add(spring);
    const fist = kit.group(); fist.position.set(0, 1.4, 1); g.add(fist); const glove = ball(kit, 0.7, F.m('red')); glove.scale.set(1, 0.9, 1.1); fist.add(glove); const cuff = cylC(kit, 0.45, 0.45, 0.3, F.m('white'), 12); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.6; fist.add(cuff);
    g.userData.refs = { fist, spring }; return g; },
  colliders: () => [box(2.4, 2.2, 2.4),ellipsoid(0.94,1.25,0.94,[0,2.2,0.0])], create: (part, ctx) => new Clown(part, ctx) });

// ---- 7. Calliope Vent: steam jets across the road on beats 2 and 4
class Vent extends Piece {
  on() { const b = this.B, n = Math.floor(b), ph = b - n; return n % 2 === 1 && ph < 0.6; }
  anim() { const r = this.refs, on = this.on(); if (r.jet) { r.jet.visible = on; r.jet.scale.z = 0.8 + Math.random() * 0.3; } if (on && Math.random() < 0.3) this.burst('smoke', this.world(0, 1.2, 2 + Math.random() * num(this.part, 'length', 12)), { count: 1 }); }
  hit(l) { const L = num(this.part, 'length', 12); return this.on() && Math.abs(l.x) < 1.6 && l.z > 0.5 && l.z < L && l.y < 3 ? 'wobble' : null; }
  onFoot() { const p = this.foot(); const L = num(this.part, 'length', 12); if (p && this.on() && Math.abs(p.x) < 1.2 && p.z > 0.5 && p.z < L && p.y < 2.5) { try { const v = this.player.vel; if (v) { v.x += Math.sin(this.yaw) * 0.8; v.z += Math.cos(this.yaw) * 0.8; } } catch (e) {} } }
}
const vent = kp({ id: 'carni_kt_calliope_vent', label: 'Calliope Vent', size: [2.5, 3.5, 2.5], tags: ['steam', 'vent', 'wind', 'rhythm'], hazard: 'carni_vent',
  props: { length: N('Jet length (m)', 12, 4, 30, 0.5, 'How far the steam reaches across the road (+Z)') },
  description: 'A roadside steam calliope whose pipes blast a jet across the road on beats 2 and 4. Drive through the gaps or wobble.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const L = num(part, 'length', 12); const b = F.panel(2.2, 1.6, 1.6, 'crimson', 0.08); g.add(b);
    for (let i = 0; i < 4; i++) { const p = kit.cyl(0.14, 0.14, 1.2 + i * 0.35, F.m('brass'), 8); p.position.set(-0.6 + i * 0.4, 1.6, -0.3); g.add(p); }
    const nozzle = cylC(kit, 0.3, 0.4, 0.6, F.m('brass'), 10); nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, 1.0, 1.0); g.add(nozzle);
    const jet = kit.mesh(new THREE.ConeGeometry(1.4, L, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, L / 2), kit.mat(0xffffff, { transparent: true, opacity: 0.45, depthWrite: false })); jet.position.set(0, 1.0, 1.2); jet.castShadow = false; g.add(jet);
    g.userData.refs = { jet }; return g; },
  colliders: () => [box(2.2, 1.6, 1.6)], create: (part, ctx) => new Vent(part, ctx) });

// ---- 8. Teacup Twister: a spinning teacup-ride floor set into the road; drive through without drifting and you spin out
class Teacup extends Piece {
  anim(dt) { if (this.refs.rot) this.refs.rot.rotation.y += dt * 1.6; }
  hit(l, k) { const R = num(this.part, 'radius', 5); if (Math.hypot(l.x, l.z) > R || l.y > 2) return null; if (k?.drift || k?.drifting) return null; return 'spin'; }
  // walkers: the kart result (spin / stuck) through systems/hazards.js, the same zone and timing as karts
}
const teacup = kp({ id: 'carni_kt_teacup_twister', label: 'Teacup Twister', size: [10, 0.6, 10], tags: ['spin', 'teacup', 'turntable', 'patch'], hazard: 'carni_teacup',
  props: { radius: N('Radius (m)', 5, 3, 10, 0.25) },
  description: 'A spinning teacup-ride floor set flush in the road, with three empty cups whirling on it. Drift across it and you keep control; drive straight in and you spin out.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const R = num(part, 'radius', 5); const rot = kit.group(); g.add(rot);
    const fl = kit.cyl(R, R, 0.08, F.m('cream'), 32); rot.add(fl); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const s = kit.box(0.4, 0.02, R * 0.95, F.m(i % 2 ? 'pink' : 'teal')); s.position.set(Math.sin(a) * R * 0.48, 0.09, Math.cos(a) * R * 0.48); s.rotation.y = a; rot.add(s); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; const c = kit.cyl(0.55, 0.38, 0.45, F.m(['pink', 'mint', 'bulb'][i]), 14); c.position.set(Math.sin(a) * R * 0.75, 0.08, Math.cos(a) * R * 0.75); rot.add(c); }
    const rim = kit.mesh(new THREE.TorusGeometry(R, 0.1, 6, 40).rotateX(Math.PI / 2).translate(0, 0.08, 0), F.m('brass')); g.add(rim); g.userData.refs = { rot }; return g; },
  create: (part, ctx) => new Teacup(part, ctx) });

// ---- Ticket Arch (start / finish scenery)
const arch = kp({ id: 'carni_kt_ticket_arch', label: 'Ticket Arch', size: [17, 8, 2], tags: ['arch', 'start', 'finish', 'banner', 'scenery'],
  props: { width: N('Inside width (m)', 16, 8, 40, 0.5) },
  description: 'A start / finish arch made of two giant ticket rolls and a bulb-lit marquee reading ADMIT ONE in pictures. Pure scenery.',
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const W = num(part, 'width', 16);
    for (const sx of [-1, 1]) { const roll = stripeCyl(kit, 1.0, 1.0, 6.5, 10, 'crimson', 'cream', 2); roll.position.x = sx * (W / 2 + 1); g.add(roll); const cap = kit.cyl(1.05, 1.05, 0.2, F.m('brass'), 16); cap.position.set(sx * (W / 2 + 1), 6.5, 0); g.add(cap); const tk = F.panel(1.4, 2.2, 0.05, 'bulb', 0.05); tk.position.set(sx * (W / 2 + 1), 3, 1.05); g.add(tk); }
    const ban = F.panel(W + 2.4, 1.6, 0.4, 'midnight', 0.1); ban.position.y = 6.0; g.add(ban); const br = bulbRow(kit, W + 1.8, Math.round(W) + 3, 'bulb', 'crimson', 0.1); br.position.set(0, 7.7, 0.25); g.add(br); const br2 = br.clone(); br2.position.y = 6.0; g.add(br2);
    for (let i = 0; i < 5; i++) { const t = F.panel(1.1, 0.7, 0.05, i % 2 ? 'cream' : 'bulb', 0.04); t.position.set((i - 2) * 2.2, 6.8, 0.22); t.rotation.z = (i - 2) * 0.05; g.add(t); }
    const fl = bulbRow(kit, 1, 1, 'crimson', null, 0.01); g.add(fl); return g; },
  colliders: (part) => { const W = num(part, 'width', 16); return [cyl(1.0, 6.5, [-(W / 2 + 1), 0, 0]), cyl(1.0, 6.5, [W / 2 + 1, 0, 0])]; } });

// Wave 4B (w4_retro): every piece is a REAL ribbon track piece now (registerTrackPiece): the road comes with its machine.
const side = (p, k = 3.5) => p.width / 2 + k;
const T = { theme: 'candy' };
export const KART_PIECES = [
  trackPiece(sweep, { ...T, length: 20, props: { reach: N('Arm reach (m)', 10, 4, 16, 0.5, 'How far the horses reach across the road') }, mounts: (p) => [{ f: 0.5, lat: -side(p) }] }),
  trackPiece(hoop, { ...T, fam: 'jumps', desc: 'A kicker, a real gap and the lion-tamer\'s blazing hoop standing in it: thread the middle in mid-air for a big boost; clip the rim and you spin out.',
    props: { gap: N('Gap (m)', 9, 5, 16, 0.5) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(6), O.line(9, { rise: 2.2, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [O.line(10, { rise: -1.2 }), O.line(4)], start: { p: [0, O.DECK_Y + 1.2, 15 + p.gap] }, openStart: false }] }),
    mounts: (p) => [{ at: [0, 3.05 - p.radius - 0.2, 15 + p.gap / 2] }], solid: false }),
  trackPiece(barrier, { ...T, length: 18 }),
  trackPiece(cannon, { ...T, length: 18, fam: 'jumps', props: { power: N('Launch power', 14, 8, 30, 1, 'Upward speed given to the kart') }, mounts: () => [{ f: 0.35 }] }),
  trackPiece(beatPad, { ...T, fam: 'pads', length: 24, mounts: () => [{ f: 0.25, lat: -3 }, { f: 0.5, lat: 3 }, { f: 0.75, lat: 0 }] }),
  trackPiece(clown, { ...T, length: 24, props: { reach: N('Reach (m)', 8, 2, 14, 0.5, 'How far each glove springs across the road') }, mounts: (p) => [{ f: 0.3, lat: side(p, 2), yaw: -90 }, { f: 0.7, lat: -side(p, 2), yaw: 90 }] }),
  trackPiece(vent, { ...T, length: 20, map: { length: 'jet' }, props: { jet: N('Jet length (m)', 16, 4, 30, 0.5, 'How far the steam reaches across the road') }, mounts: (p) => [{ f: 0.5, lat: -side(p, 2), yaw: 90 }] }),
  trackPiece(teacup, { ...T, length: 18 }),
  trackPiece(arch, { ...T, id: 'carni_kt_ticket_arch', fam: 'basics', label: 'Ticket Arch (finish line)', desc: 'A short straight whose ticket arch stands over the start / finish line: lay it right after a Start Grid (the arch rises 4 m back, on the line). The race needs the kit Start Grid for its line and slots.', width: 14, drop: ['width'],
    props: { length: N('Length', 10, 6, 40, 1) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length)] }] }), mounts: () => [{ at: [0, 0, -4] }] }),
];

// ================================================================== full track: Calliope Loop (rebuilt from the carni pieces)
export function calliopeLoop() {
  const R = { surface: 'tarmac', theme: 'candy' };
  const list = [
    ['kt_grid', { ...R, length: 22, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['carni_kt_ticket_arch', { ...R, length: 10 }], ['carni_kt_beat_pad', { ...R, length: 24 }],
    ['kt_curve_90_wide', { ...R, radius: 32, bank: 8 }], ['carni_kt_fire_hoop', { ...R }],
    ['kt_curve_90', { ...R, radius: 24, bank: 6 }], ['carni_kt_beat_barrier', { ...R, length: 18 }], ['carni_kt_calliope_vent', { ...R, length: 22 }], ['carni_kt_carousel_sweep', { ...R, length: 20 }],
    ['carni_kt_teacup_twister', { ...R, length: 20 }], ['kt_bank_90', { ...R, radius: 26, bank: 24, edgeL: 'rail' }], ['carni_kt_cannon_launcher', { ...R, length: 18 }], ['carni_kt_punch_clown', { ...R, length: 24 }], ['kt_straight', { ...R, length: 5.5 }],
    ['kt_curve_90', { ...R, radius: 24 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 1, 0], yaw: 0 }, 'cl');
  const close = closeChain(parts, lastOut, 'cl_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = []; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'clx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const byIdx = parts.filter((q) => q.type !== 'carni_kt_ticket_arch'); // placement indices below skip the finish arch piece
  const on = (idx, f, lat = 0, seg = 0) => { const p = byIdx[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0, dyaw = 0) => { const k = on(idx, f, lat); if (k) add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw + dyaw, props }); return k; };
  // ground under it all
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2;
  add('ground_slab', [cx, 0, cz], { scale: [Math.min(64, Math.ceil((mx[0] - mn[0] + 60) / 8)), 1, Math.min(64, Math.ceil((mx[1] - mn[1] + 60) / 8))] });
  out.push(...parts);
  { const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Calliope Loop', laps: 3, racers: 8, width: 16, rival: 'closer' } }); }
  for (const [i, f] of [[12, 0.5], [7, 0.15]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(8, 0.85, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // midway scenery inside / outside the loop
  for (const [dx, dz, type, yaw] of [[-0.15, -0.1, 'carni_ferris_wheel', 30], [0.12, 0.05, 'carni_big_top_wall', 0], [0.05, -0.2, 'carni_bandstand', 0], [-0.05, 0.18, 'carni_clock_tower', 0]]) add(type, [cx + dx * (mx[0] - mn[0]), 1, cz + dz * (mx[1] - mn[1])], { yaw });
  for (const [i, f, l] of [[0, 0.4, -14], [5, 0.5, 14], [8, 0.4, -13], [12, 0.5, 14]]) { const k = on(i, f, l); if (k) add('carni_tier_seating', [k.pos[0], 1, k.pos[2]], { yaw: k.yaw + (l < 0 ? 90 : -90) }); }
  for (const [i, f, l] of [[1, 0.2, 12], [2, 0.8, 14], [4, 0.5, 14], [6, 0.2, -15], [9, 0.5, 14], [13, 0.5, 14]]) { const k = on(i, f, l); if (k) add('carni_lamp_post', [k.pos[0], 1, k.pos[2]]); }
  { const k = on(0, 0.6, 9); if (k) add('start', [k.pos[0], k.pos[1] + 0.2, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Cogwork Carnival: Calliope Loop', franchise: 'carni',
    settings: { sky: 'sunset', killY: -40, timeLimit: 0, gravity: 1, bpm: 132, musicTrack: 'carni', kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Calliope Loop in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Calliope Loop' } } }, parts: out,
  };
}
