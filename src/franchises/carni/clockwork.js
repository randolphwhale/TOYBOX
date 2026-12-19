// carni clockwork obstacle-course enemies (Wave 4, docs/V3_WAVE4.md USER DIRECTIVE). Everything in the Cogwork Carnival keeps
// time: these foes tick to the LEVEL BEAT (ctx.beat; Timing = Beat by default, so a maker who changes the tempo changes the
// whole course) and never roll dice, so every attempt plays out the same. They extend the shared Clockwork base
// (src/parts/enemies_more.js: rule verbs motionStart / motionStop / motionReverse / setSpeed, respawn, 'clockworkCycle').
//
// Roster (pattern x size x structural role; no two share both pattern and role):
//   Tick-Tock Marcher     steps one cell per beat along a route          normal  escort / patrol            S
//   Cymbal Monkey         claps a shock ring on a beat pattern           tiny    area denial                S between claps
//   Juggler's Arc         pins fly fixed parabolas between two jugglers  normal  stepping stones (bounce)    B pins, H sides
//   Jack Sprung           pops up on its beat, then sinks                normal  timing gate + lift          B head
//   Hoop Roller           burning hoop rolls a lane; pass THROUGH it      large   needs-a-trick (shield)      H rim
//   Dove Flight           flock flying a figure-eight in the air         tiny    swarm / air stepping stones B top, H sides
//   Strongbot Press       lifts a barbell, holds, SLAMS it               large   ceiling crusher + ride      P bar, H under
//   Calliope Steamroller  rolls the route at a constant pace, unstoppable giant  chaser (auto-scroll)       X, P roof
//   Confetti Mortar       lobs shells to fixed marked spots on a pattern normal  projectile lobber           S
//   Carousel Chargers     ring of horses turning + bobbing in turn        large   platform enemy you ride     P
//   Wire Walker           unicycles a tightrope, juggles at each end     normal  gap guard                   S
//   Tin Top               spiky top spinning along a floor route          tiny    floor hazard                X, H
// Touch: S stomp it, B bounce pad, P ride it, H hurts, X cannot be defeated (only a blast or a star wrecks it). Original designs.
import * as THREE from 'three';
import { strikeBox } from '../../play/contactShape.js';
import { Clockwork, ClockworkRig, routePath, routeLocalPts } from '../../parts/enemies_more.js';
import { num, fwd, yawOf } from '../../parts/enemies_base.js';
import { levelBpm, pingpong } from '../../systems/behaviors.js';
import { box, cyl } from '../../collision/shapes.js';
import { makePath } from '../../motion/Path.js';
import { K, C, ball, cylC, coneC, torusC, windKey, bulb, bulbRow, stripeCyl, stripeCone, clownHead, jugglePin, carouselHorse, circusDrum, dumbbell, brassGear } from './models.js';

const TAU = Math.PI * 2;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const smooth = (t) => t * t * (3 - 2 * t);
const named = (o, n) => { o.name = n; return o; };
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const patternOf = (s, d = 'x...') => { const t = String(s ?? d).toLowerCase().replace(/[^x.o-]/g, ''); return t.length ? t : d; };
const isHit = (ch) => ch === 'x' || ch === 'o';

// ------------------------------------------------------------------ shared base: beat time
export class CarniCW extends Clockwork {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.sync = this.props.sync === 'time' ? 'time' : 'beat';
    this.stepSec = Math.max(0.1, num(this.props.stepTime, 0.5));
  }
  beatLen() { return this.sync === 'beat' ? 60 / levelBpm(this.ctx) : this.stepSec; }
  // beats elapsed at clock time T (continuous across tempo changes: the Beat Clock re-anchors)
  B(T) { if (this.sync === 'time') return T / this.stepSec; const bc = this.ctx.beat; return typeof bc?.at === 'function' ? bc.at(T) : (T * levelBpm(this.ctx)) / 60; }
  period(sec, beats) { return this.sync === 'beat' ? beats * this.beatLen() : beats * this.stepSec; }
  near(r = 16) { const p = this.ctx.player; return !!p?.pos && p.pos.distanceToSquared(this.pos) < r * r; }
  tick(name = 'ui', pitch = 1, vol = 0.25) { if (this.near()) this.sfx(name, { pitch, volume: vol }); }
  playerLocal(out = _w) { const p = this.ctx.player; if (!p?.pos) return null; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return out.set(dx * c - dz * s, p.pos.y - this.pos.y, dx * s + dz * c); }
  standingOnMe() { const p = this.ctx.player; return !!p && p.grounded !== false && p.body?.groundCollider?.owner === this; }
  // the 'cannot be defeated' foes still give way to a real blast (a bomb, TNT, a cannon shell) or a star
  onHit(hit, ctx = this.ctx) { if (this.unkillable && hit?.kind === 'explosion') hit = { ...hit, kind: 'star' }; return super.onHit(hit, ctx); }
}

// ------------------------------------------------------------------ rig base (multi-body)
class CarniRig extends ClockworkRig {
  constructor(part, ctx, o = {}) { super(part, ctx, o); this.sync = this.props.sync === 'time' ? 'time' : 'beat'; this.stepSec = Math.max(0.1, num(this.props.stepTime, 0.5)); }
  beatLen() { return this.sync === 'beat' ? 60 / levelBpm(this.ctx) : this.stepSec; }
  B(T) { if (this.sync === 'time') return T / this.stepSec; const bc = this.ctx.beat; return typeof bc?.at === 'function' ? bc.at(T) : (T * levelBpm(this.ctx)) / 60; }
  local(lx, ly, lz, out) { const [x, z] = LOCAL(this.yaw, lx, lz); out.x = this.pos.x + x; out.y = this.pos.y + ly; out.z = this.pos.z + z; return out; }
}

// ------------------------------------------------------------------ models (original; bottom-centre, front +Z)
function rig(kit, h) { return K(kit).rigBase(h); }
function backKey(kit, y, z, s = 0.8) { const k = windKey(kit, s); k.rotation.y = Math.PI; k.position.set(0, y, z); return k; }
export function marcherMesh(kit) {
  const F = K(kit); const r = rig(kit, 1.4), I = r.inner;
  const legs = named(kit.group(), 'legs'); I.add(legs);
  for (const sx of [-1, 1]) { const l = named(kit.group(), sx < 0 ? 'legL' : 'legR'); l.position.set(sx * 0.13, 0.55, 0); const m = cylC(kit, 0.08, 0.07, 0.5, F.m('ink'), 8); m.position.y = -0.27; l.add(m); const boot = kit.box(0.16, 0.1, 0.24, F.m('ink')); boot.position.set(0, -0.55, 0.04); l.add(boot); legs.add(l); }
  const body = cylC(kit, 0.26, 0.24, 0.55, F.m('crimson'), 14); body.position.y = 0.82; I.add(body);
  for (const sx of [-1, 1]) { const belt = kit.box(0.06, 0.6, 0.05, F.m('cream')); belt.position.set(sx * 0.08, 0.55, 0.24); belt.rotation.z = sx * 0.55; I.add(belt); }
  for (let i = 0; i < 3; i++) { const b = ball(kit, 0.035, F.m('gold'), undefined, 8); b.position.set(0, 0.74 + i * 0.12, 0.26); I.add(b); }
  const head = ball(kit, 0.2, F.m('blush'), undefined, 14); head.position.y = 1.25; I.add(head);
  for (const sx of [-1, 1]) { const e = ball(kit, 0.035, F.m('ink'), undefined, 8); e.position.set(sx * 0.07, 1.28, 0.18); I.add(e); const ck = ball(kit, 0.04, F.m('red'), undefined, 8); ck.position.set(sx * 0.12, 1.2, 0.15); I.add(ck); }
  const shako = cylC(kit, 0.17, 0.2, 0.42, F.m('ink'), 14); shako.position.y = 1.58; I.add(shako);
  const brim = cylC(kit, 0.22, 0.22, 0.04, F.m('gold'), 14); brim.position.y = 1.39; I.add(brim);
  const plume = ball(kit, 0.09, F.m('crimson'), undefined, 10); plume.scale.set(0.8, 1.6, 0.8); plume.position.set(0, 1.88, 0.02); I.add(plume);
  const arm = named(kit.group(), 'arm'); arm.position.set(0.3, 1.02, 0); const am = cylC(kit, 0.06, 0.06, 0.45, F.m('crimson'), 8); am.position.y = -0.2; arm.add(am); I.add(arm);
  const stick = cylC(kit, 0.025, 0.025, 0.4, F.m('wood'), 6); stick.position.set(-0.3, 0.95, 0.1); stick.rotation.x = 0.8; I.add(stick);
  const drum = circusDrum(kit, 0.2, 0.16, 'cream', 'crimson'); drum.position.set(-0.3, 0.72, 0.18); drum.rotation.x = Math.PI / 2; I.add(drum);
  I.add(backKey(kit, 0.85, -0.25, 0.7));
  return r.root;
}
export function cymbalMonkeyMesh(kit) {
  const F = K(kit); const r = rig(kit, 0.75), I = r.inner;
  const stand = circusDrum(kit, 0.32, 0.18, 'teal', 'bulb'); I.add(stand);
  const body = ball(kit, 0.2, F.m('wood'), undefined, 12); body.scale.set(1, 1.15, 0.9); body.position.y = 0.4; I.add(body);
  const vest = ball(kit, 0.205, F.m('crimson'), undefined, 12); vest.scale.set(1.02, 0.7, 0.95); vest.position.y = 0.36; I.add(vest);
  const head = ball(kit, 0.17, F.m('wood'), undefined, 12); head.position.y = 0.68; I.add(head);
  const face = ball(kit, 0.12, F.m('sawdust'), undefined, 12); face.scale.set(1, 0.9, 0.6); face.position.set(0, 0.66, 0.1); I.add(face);
  for (const sx of [-1, 1]) { const ear = ball(kit, 0.07, F.m('sawdust'), undefined, 8); ear.position.set(sx * 0.17, 0.72, 0); I.add(ear); const e = ball(kit, 0.03, F.m('ink'), undefined, 6); e.position.set(sx * 0.05, 0.7, 0.16); I.add(e); }
  const fez = cylC(kit, 0.07, 0.09, 0.1, F.m('crimson'), 10); fez.position.y = 0.86; I.add(fez);
  for (const sx of [-1, 1]) {
    const a = named(kit.group(), sx < 0 ? 'armL' : 'armR'); a.position.set(sx * 0.18, 0.48, 0.02);
    const am = cylC(kit, 0.04, 0.04, 0.24, F.m('wood'), 6); am.rotation.z = (sx * Math.PI) / 2; am.position.x = sx * 0.12; a.add(am);
    const cym = named(cylC(kit, 0.15, 0.15, 0.025, F.m('gold'), 18), 'cym'); cym.rotation.z = Math.PI / 2; cym.position.x = sx * 0.26; a.add(cym);
    I.add(a);
  }
  I.add(backKey(kit, 0.42, -0.2, 0.45));
  return r.root;
}
function jugglerFigure(kit, c = 'teal') {
  const F = K(kit); const g = kit.group();
  const legs = cylC(kit, 0.18, 0.22, 0.7, F.m('ink'), 10); legs.position.y = 0.35; g.add(legs);
  const body = stripeCyl(kit, 0.26, 0.3, 0.62, 8, c, 'cream', 2); body.position.y = 0.66; g.add(body);
  const ruff = torusC(kit, 0.22, 0.06, F.m('white'), undefined, 14); ruff.rotation.x = Math.PI / 2; ruff.position.y = 1.3; g.add(ruff);
  const head = clownHead(kit, 0.24); head.position.y = 1.32; g.add(head);
  for (const sx of [-1, 1]) { const a = named(cylC(kit, 0.06, 0.06, 0.55, F.m(c), 8), sx < 0 ? 'armL' : 'armR'); a.position.set(sx * 0.32, 1.12, 0.14); a.rotation.x = -1.0; g.add(a); }
  g.add(backKey(kit, 0.95, -0.3, 0.55));
  return g;
}
export function jugglerArcMesh(kit, part) {
  const span = Math.max(2, num(part?.props?.span, 6)); const g = kit.group();
  const a = jugglerFigure(kit, 'teal'); g.add(a);
  const b = jugglerFigure(kit, 'purple'); b.position.z = span; b.rotation.y = Math.PI; g.add(b);
  const F = K(kit); for (const z of [0, span]) { const pad = circusDrum(kit, 0.55, 0.12, 'crimson', 'bulb'); pad.position.set(0, -0.06, z); g.add(pad); }
  void F; return g;
}
export function pinMesh(kit) { const r = rig(kit, 0.6); const p = jugglePin(kit, 0.62, 'white', 'crimson'); p.position.y = 0.0; r.inner.add(p); return r.root; }
export function jackMesh(kit) {
  const F = K(kit); const r = rig(kit, 1.1), I = r.inner;
  const crate = named(kit.group(), 'crate'); I.add(crate);
  const bx = F.panel(1.2, 1.0, 1.2, 'teal', 0.06); crate.add(bx);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const st = kit.box(0.1, 1.02, 0.1, F.m('brass')); st.position.set(sx * 0.56, 0, sz * 0.56); crate.add(st); }
  const star = kit.star(0.22, 0.04, F.m('bulb')); star.position.set(0, 0.32, 0.61); crate.add(star);
  const crank = named(brassGear(kit, 0.22, 0.08, 8), 'crank'); crank.position.set(0.63, 0.55, 0); crank.rotation.y = Math.PI / 2; crate.add(crank);
  const up = named(kit.group(), 'up'); I.add(up);
  const spring = named(kit.group(), 'spring'); up.add(spring);
  for (let i = 0; i < 8; i++) { const t = torusC(kit, 0.24, 0.045, F.m('brass'), undefined, 14); t.rotation.x = Math.PI / 2; t.position.y = i * 0.125; spring.add(t); }
  const head = named(kit.group(), 'head'); up.add(head);
  const lid = F.panel(1.16, 0.12, 1.16, 'crimson', 0.04); head.add(lid);
  const ch = clownHead(kit, 0.34); ch.position.y = 0.12; head.add(ch);
  return r.root;
}
export function hoopMesh(kit) {
  const F = K(kit); const r = rig(kit, 2.9), I = r.inner;
  const wheel = named(kit.group(), 'wheel'); wheel.position.y = 1.45; I.add(wheel);
  const ring = torusC(kit, 1.35, 0.11, F.m('brass'), undefined, 40); ring.rotation.y = Math.PI / 2; wheel.add(ring);
  const ring2 = torusC(kit, 1.22, 0.04, F.m('crimson'), undefined, 40); ring2.rotation.y = Math.PI / 2; wheel.add(ring2);
  const flames = named(kit.group(), 'flames'); wheel.add(flames);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const f = coneC(kit, 0.11, 0.38, F.g('orange', 1.4), 7); f.position.set(0, Math.cos(a) * 1.47, Math.sin(a) * 1.47); f.rotation.x = a; flames.add(f); }
  return r.root;
}
export function doveMesh(kit) {
  const F = K(kit); const r = rig(kit, 0.45), I = r.inner;
  const body = ball(kit, 0.17, F.m('white'), undefined, 12); body.scale.set(0.85, 0.8, 1.3); body.position.y = 0.2; I.add(body);
  const head = ball(kit, 0.1, F.m('white'), undefined, 10); head.position.set(0, 0.32, 0.2); I.add(head);
  const beak = coneC(kit, 0.03, 0.08, F.m('orange'), 6); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.31, 0.32); I.add(beak);
  for (const sx of [-1, 1]) { const e = ball(kit, 0.018, F.m('ink'), undefined, 6); e.position.set(sx * 0.05, 0.35, 0.27); I.add(e); }
  for (const sx of [-1, 1]) { const w = named(kit.group(), sx < 0 ? 'wingL' : 'wingR'); w.position.set(sx * 0.12, 0.26, 0); const m = kit.box(0.34, 0.03, 0.2, F.m('cream')); m.position.x = sx * 0.17; w.add(m); I.add(w); }
  const tail = kit.box(0.14, 0.03, 0.16, F.m('cream')); tail.position.set(0, 0.2, -0.24); tail.rotation.x = 0.3; I.add(tail);
  const key = windKey(kit, 0.32); key.rotation.y = Math.PI; key.position.set(0, 0.36, -0.08); key.rotation.x = -0.6; I.add(key);
  return r.root;
}
export function pressBarMesh(kit) {
  const F = K(kit); const r = rig(kit, 0.5), I = r.inner;
  const bar = dumbbell(kit, 3.2, 0.36); I.add(bar);
  const grip = cylC(kit, 0.07, 0.07, 3.3, F.m('iron'), 10); grip.rotation.z = Math.PI / 2; grip.position.y = 0.0; I.add(grip);
  const deck = F.panel(3.0, 0.12, 0.6, 'brass', 0.04); deck.position.y = 0.2; I.add(deck);
  for (let i = 0; i < 7; i++) { const s = kit.box(0.2, 0.01, 0.6, F.m(i % 2 ? 'crimson' : 'cream')); s.position.set(-1.2 + i * 0.4, 0.325, 0); I.add(s); }
  return r.root;
}
function strongbotFigure(kit) {
  const F = K(kit); const g = kit.group();
  for (const sx of [-1, 1]) { const l = cylC(kit, 0.16, 0.19, 0.9, F.m('iron'), 10); l.position.set(sx * 0.3, 0.45, 0); g.add(l); }
  const body = ball(kit, 0.62, F.m('crimson'), undefined, 16); body.scale.set(1.15, 0.9, 0.85); body.position.y = 1.45; g.add(body);
  const belt = cylC(kit, 0.6, 0.6, 0.16, F.m('gold'), 18); belt.position.y = 1.05; g.add(belt);
  const head = ball(kit, 0.26, F.m('brass'), undefined, 14); head.position.y = 2.2; g.add(head);
  const tache = kit.box(0.34, 0.06, 0.05, F.m('ink')); tache.position.set(0, 2.1, 0.24); g.add(tache);
  for (const sx of [-1, 1]) { const e = ball(kit, 0.045, F.g('bulb', 1.2), undefined, 8); e.position.set(sx * 0.09, 2.27, 0.22); g.add(e); }
  const arms = named(kit.group(), 'arms'); arms.position.y = 1.75; g.add(arms);
  for (const sx of [-1, 1]) { const a = named(kit.group(), 'arm'); a.position.x = sx * 0.72; const m = cylC(kit, 0.13, 0.11, 1, F.m('iron'), 10); m.position.y = 0.5; a.add(m); arms.add(a); }
  const key = windKey(kit, 1.0); key.rotation.y = Math.PI; key.position.set(0, 1.5, -0.55); g.add(key);
  return g;
}
export function steamrollerMesh(kit) {
  const F = K(kit); const r = rig(kit, 4), I = r.inner;
  const roller = named(kit.group(), 'roller'); roller.position.set(0, 1.0, 1.7); I.add(roller);
  const drum = cylC(kit, 1.0, 1.0, 4.4, F.m('iron'), 24); drum.rotation.z = Math.PI / 2; roller.add(drum);
  for (const x of [-2.25, 2.25]) { const cap = cylC(kit, 1.05, 1.05, 0.12, F.m('brass'), 24); cap.rotation.z = Math.PI / 2; cap.position.x = x; roller.add(cap); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const rib = kit.box(4.42, 0.08, 0.14, F.m('brassDark')); rib.position.set(-2.21, Math.cos(a) * 0.98 - 0.04, Math.sin(a) * 0.98); rib.rotation.x = -a; roller.add(rib); }
  const cab = F.panel(4.0, 1.7, 3.0, 'crimson', 0.12); cab.position.set(0, 0.5, -1.1); I.add(cab);
  const trim = bulbRow(kit, 3.6, 9, 'bulb', 'white', 0.07); trim.position.set(0, 2.25, 0.42); I.add(trim);
  const deck = F.panel(4.2, 0.2, 3.2, 'cream', 0.06); deck.position.set(0, 2.2, -1.1); I.add(deck);
  const pipes = named(kit.group(), 'pipes'); pipes.position.set(0, 2.4, -1.4); I.add(pipes);
  for (let i = 0; i < 7; i++) { const h = 0.8 + Math.abs(3 - i) * -0.1 + 0.5; const p = cylC(kit, 0.12, 0.12, h, F.m('brass'), 10); p.position.set(-1.2 + i * 0.4, h / 2, 0); pipes.add(p); const m = coneC(kit, 0.14, 0.12, F.m('brassDark'), 10); m.position.set(-1.2 + i * 0.4, h + 0.06, 0); pipes.add(m); }
  for (const x of [-1.6, 1.6]) { const w = cylC(kit, 0.75, 0.75, 0.3, F.m('ink'), 18); w.rotation.z = Math.PI / 2; w.position.set(x * 1.3, 0.75, -2.0); I.add(w); }
  const face = clownHead(kit, 0.6); face.position.set(0, 2.5, 0.35); I.add(face);
  const key = windKey(kit, 1.8); key.rotation.y = Math.PI; key.position.set(0, 1.4, -2.6); I.add(key);
  return r.root;
}
export function mortarMesh(kit) {
  const F = K(kit); const r = rig(kit, 1.2), I = r.inner;
  const base = circusDrum(kit, 0.6, 0.35, 'teal', 'bulb'); I.add(base);
  const tube = named(kit.group(), 'tube'); tube.position.y = 0.4; I.add(tube);
  const barrel = stripeCyl(kit, 0.32, 0.4, 0.9, 8, 'crimson', 'cream', 1); barrel.rotation.x = 0.5; tube.add(barrel);
  const lip = torusC(kit, 0.33, 0.06, F.m('brass'), undefined, 18); lip.position.set(0, 0.8, 0.42); lip.rotation.x = Math.PI / 2 + 0.5; tube.add(lip);
  const head = clownHead(kit, 0.22); head.position.set(0, 0.42, -0.45); I.add(head);
  I.add(backKey(kit, 0.6, -0.62, 0.6));
  return r.root;
}
export function chargerMesh(kit, part) {
  const r = rig(kit, 1.5); const cols = ['cream', 'pink', 'mint', 'sky', 'bulb', 'purple'];
  const h = carouselHorse(kit, { color: cols[num(part?.props?.slot, 0) % cols.length], pole: false, s: 1.0, keyName: 'hk' }); h.position.y = -0.1; r.inner.add(h);
  const F = K(kit); const pole = cylC(kit, 0.05, 0.05, 2.6, F.m('brass'), 8); pole.position.y = 1.3; r.inner.add(pole);
  return r.root;
}
export function chargersHubMesh(kit, part) {
  const F = K(kit); const g = kit.group(); const R = Math.max(2, num(part?.props?.radius, 3.5));
  const drum = circusDrum(kit, 0.9, 0.6, 'teal', 'bulb'); g.add(drum);
  const col = stripeCyl(kit, 0.35, 0.35, 3.4, 8, 'crimson', 'cream', 2); col.position.y = 0.6; g.add(col);
  const roof = named(stripeCone(kit, R + 0.6, 1.2, 14, 'crimson', 'cream'), 'roof'); roof.position.y = 3.9; g.add(roof);
  const rim = cylC(kit, R + 0.65, R + 0.65, 0.18, F.m('brass'), 32); rim.position.y = 3.95; g.add(rim);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; const b = bulb(kit, 0.08, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * (R + 0.7), 3.9, Math.cos(a) * (R + 0.7)); g.add(b); }
  const fin = ball(kit, 0.2, F.m('gold')); fin.position.y = 5.2; g.add(fin);
  return g;
}
export function wireWalkerMesh(kit) {
  const F = K(kit); const r = rig(kit, 1.9), I = r.inner;
  const wheel = named(kit.group(), 'wheel'); wheel.position.y = 0.32; I.add(wheel);
  const tyre = torusC(kit, 0.28, 0.05, F.m('ink'), undefined, 18); tyre.rotation.y = Math.PI / 2; wheel.add(tyre);
  const groove = torusC(kit, 0.24, 0.025, F.m('brass'), undefined, 18); groove.rotation.y = Math.PI / 2; wheel.add(groove);
  for (let i = 0; i < 4; i++) { const s = cylC(kit, 0.015, 0.015, 0.48, F.m('brass'), 4); s.rotation.x = (i / 4) * Math.PI; wheel.add(s); }
  const fork = cylC(kit, 0.03, 0.03, 0.6, F.m('brass'), 6); fork.position.y = 0.62; I.add(fork);
  const seat = kit.box(0.18, 0.05, 0.26, F.m('ink')); seat.position.y = 0.92; I.add(seat);
  const body = named(kit.group(), 'rider'); body.position.y = 0.95; I.add(body);
  const torso = stripeCyl(kit, 0.18, 0.22, 0.5, 8, 'mint', 'cream', 2); body.add(torso);
  const head = ball(kit, 0.17, F.m('blush'), undefined, 12); head.position.y = 0.66; body.add(head);
  const hat = cylC(kit, 0.11, 0.13, 0.2, F.m('purple'), 10); hat.position.y = 0.88; body.add(hat);
  for (const sx of [-1, 1]) { const e = ball(kit, 0.028, F.m('ink'), undefined, 6); e.position.set(sx * 0.06, 0.69, 0.15); body.add(e); }
  const pole = named(kit.group(), 'pole'); pole.position.y = 0.38; body.add(pole);
  const bar = cylC(kit, 0.025, 0.025, 2.4, F.m('wood'), 6); bar.rotation.z = Math.PI / 2; pole.add(bar);
  for (const sx of [-1, 1]) { const w = ball(kit, 0.08, F.m('crimson'), undefined, 8); w.position.x = sx * 1.22; pole.add(w); }
  body.add(backKey(kit, 0.25, -0.22, 0.45));
  return r.root;
}
export function tinTopMesh(kit) {
  const F = K(kit); const r = rig(kit, 0.75), I = r.inner;
  const spin = named(kit.group(), 'top'); I.add(spin);
  const lower = coneC(kit, 0.42, 0.42, F.m('crimson'), 16); lower.rotation.x = Math.PI; lower.position.y = 0.25; spin.add(lower);
  const band = cylC(kit, 0.44, 0.44, 0.1, F.m('brass'), 18); band.position.y = 0.48; spin.add(band);
  const upper = cylC(kit, 0.3, 0.42, 0.18, F.m('cream'), 16); upper.position.y = 0.62; spin.add(upper);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const s = coneC(kit, 0.06, 0.2, F.m('iron'), 6); s.position.set(Math.sin(a) * 0.4, 0.5, Math.cos(a) * 0.4); s.rotation.set(Math.cos(a) * 1.4, 0, -Math.sin(a) * 1.4); spin.add(s); }
  for (let i = 0; i < 4; i++) { const st = kit.box(0.08, 0.2, 0.02, F.m(i % 2 ? 'teal' : 'bulb')); const a = (i / 4) * TAU; st.position.set(Math.sin(a) * 0.36, 0.52, Math.cos(a) * 0.36); st.rotation.y = a; spin.add(st); }
  const knob = cylC(kit, 0.05, 0.05, 0.2, F.m('brass'), 8); knob.position.y = 0.8; spin.add(knob);
  for (const sx of [-1, 1]) { const e = ball(kit, 0.05, F.m('white'), undefined, 8); e.position.set(sx * 0.12, 0.66, 0.27); I.add(e); const pu = ball(kit, 0.025, F.m('ink'), undefined, 6); pu.position.set(sx * 0.12, 0.66, 0.31); I.add(pu); }
  return r.root;
}

// ------------------------------------------------------------------ 1. Tick-Tock Marcher
export class Marcher extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.5 }); this.cell = Math.max(0.25, num(this.props.cell, 1)); this.legT = 0; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.01, this.path.length); this.closed = !!this.path.closed; }
  cycleLen() { const steps = (this.closed ? 1 : 2) * Math.max(1, Math.round((this.L || 6) / this.cell)); return this.period(0, steps); }
  clockStep(T, dt) {
    const B = this.B(T), n = Math.floor(B), f = B - n, k = smooth(clamp(f / 0.45, 0, 1)), u = (n + k) * this.cell;
    let s, dir = 1;
    if (this.closed) s = mod(u, this.L); else { const m = mod(u, 2 * this.L); s = m <= this.L ? m : 2 * this.L - m; dir = m <= this.L ? 1 : -1; }
    const p = this.path.at(s, _v); const t = this.path.tangentAt(s, _w);
    const y = this.groundY(p.x, p.z, p.y) ?? p.y;
    this.place(p.x, y, p.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 14 });
    this.legT = f < 0.45 ? Math.sin((f / 0.45) * Math.PI) : 0;
    if (n !== this._n) { this._n = n; this.poke(-0.25); this.tick('kick', 1.6 + (n % 2) * 0.2, 0.18); }
  }
  animate() { const r = this.rig, s = (this._n || 0) % 2 ? 1 : -1; const L = r.root.getObjectByName?.('legL'), R = r.root.getObjectByName?.('legR'), A = r.root.getObjectByName?.('arm'); if (!this._legs) this._legs = { L, R, A }; const g = this._legs; if (g.L) g.L.rotation.x = 0.6 * this.legT * s; if (g.R) g.R.rotation.x = -0.6 * this.legT * s; if (g.A) g.A.rotation.x = -0.8 * this.legT; }
}

// ------------------------------------------------------------------ 2. Cymbal Monkey
export class CymbalMonkey extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.8 }); this.pat = patternOf(this.props.pattern, 'x...'); this.R = Math.max(1, num(this.props.radius, 4)); this.open = 0; this.clap = -1; }
  init() {
    try { const F = K(this.ctx.kit); const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 40), this.ctx.kit.mat(C.bulb, { emissive: C.bulb, emissiveIntensity: 1.2, transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.visible = false; ring.position.copy(this.home).setY(this.home.y + 0.25); this.ring = this.addFx(ring); void F; } catch (e) {}
  }
  cycleLen() { return this.period(0, this.pat.length); }
  clockStep(T, dt) {
    const B = this.B(T), n = Math.floor(B), f = B - n, L = this.pat.length;
    const next = isHit(this.pat[mod(n + 1, L)]), now = isHit(this.pat[mod(n, L)]);
    this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    // arms: open across the beat before a clap, shut on the clap
    this.open = next ? smooth(f) : now && f < 0.15 ? 1 - f / 0.15 : 0;
    this.telegraph(next && f > 0.4 ? (f - 0.4) / 0.6 : 0);
    if (now && this.clap !== n) { this.clap = n; this._hitThis = false; this.sfx('clang', { pitch: 2.2, volume: this.near(20) ? 0.5 : 0 }); this.poke(-0.6); this.fx('sparkle', this.center(), { count: 6, color: C.bulb }); }
    const ringOn = now && f < 0.5, r = 0.4 + (this.R - 0.4) * (f / 0.5);
    if (this.ring) { this.ring.visible = ringOn; if (ringOn) { this.ring.scale.setScalar(r); this.ring.material.opacity = 0.85 * (1 - f / 0.5); this.ring.position.y = this.pos.y + 0.25; } }
    // the ring hurts anything standing in its band (jump over it)
    if (ringOn && !this._hitThis) { const p = this.ctx.player; if (p?.pos) { const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (Math.abs(d - r) < 0.45 && p.pos.y - this.pos.y < 0.7 && p.pos.y - this.pos.y > -0.8) { this._hitThis = true; this.hurtPlayer(1, 1.2); } } }
    this.stompable = !(now && f < 0.25); this.contactDamage = 1;
  }
  animate() { const r = this.rig; if (!this._arms) this._arms = [r.root.getObjectByName('armL'), r.root.getObjectByName('armR')]; const a = 0.15 + this.open * 1.1; if (this._arms[0]) this._arms[0].rotation.y = -a; if (this._arms[1]) this._arms[1].rotation.y = a; }
}

// ------------------------------------------------------------------ 3. Juggler's Arc (rig) + pins
export class JugglerArc extends CarniRig {
  constructor(part, ctx) { super(part, ctx); this.span = Math.max(2, num(this.props.span, 6)); this.H = Math.max(0.5, num(this.props.height, 3)); this.count = clamp(Math.round(num(this.props.pins, 3)), 1, 7); this.flight = Math.max(0.5, num(this.props.flight, 2)); }
  spawnAll() { this.clock.T0 = num(this.props.phase, 0) * 2 * this.flight * this.beatLen(); for (let i = 0; i < this.count; i++) { const q = this.pinPose(this.clock.now(), i, {}); const e = this.spawnMember('carni_cw_pin', q, this.yaw, {}); if (e) e.slot = i; } }
  pinPose(T, i, out) {
    const cyc = 2 * this.flight, c = mod(this.B(T) + (i * cyc) / this.count, cyc), out1 = c < this.flight, q = out1 ? c / this.flight : (c - this.flight) / this.flight;
    const z = out1 ? q * this.span : (1 - q) * this.span, h = (out1 ? this.H : this.H * 0.55) * 4 * q * (1 - q);
    out.spin = c * 3.2; out.air = true; return this.local(out1 ? -0.25 : 0.25, 1.35 + h, z, out);
  }
  tick() { const b = this.B(this.clock.now()); if (!this._arms) { this._arms = []; this.object3D.traverse((o) => { if (o.name === 'armL' || o.name === 'armR') this._arms.push(o); }); } this._arms.forEach((a, i) => { a.rotation.x = -1.0 + Math.sin(b * Math.PI * 2 + i) * 0.25; }); }
}
export class Pin extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.65, bounce: 3.5 }); this.slot = 0; this.q = {}; this.noSeparate = true; }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.pinPose) return; const q = c.pinPose(T, this.slot, this.q); this.place(q.x, q.y - 0.3, q.z, c.yaw, dt, { turnRate: Infinity, air: true }); this.rig.spin.rotation.x = q.spin; }
  onStomp() { this.springStomp(this.bounceH); }
}

// ------------------------------------------------------------------ 4. Jack Sprung
export class JackSprung extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.1 }); const pp = this.props; this.H = Math.max(0.5, num(pp.height, 3)); this.every = Math.max(2, Math.round(num(pp.every, 4))); this.up = clamp(num(pp.up, 2), 0.5, this.every - 1); this.lift = 0; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; }
  cycleLen() { return this.period(0, this.every); }
  clockStep(T, dt) {
    const B = this.B(T), c = mod(B, this.every);
    // c in [0,1): cranking (warn), [1,1.12): pop, then up, then 0.5 beat down
    let lift = 0, warn = 0;
    if (c < 1) warn = c; else if (c < 1.12) lift = this.H * smooth((c - 1) / 0.12); else if (c < 1 + this.up) lift = this.H; else if (c < 1.5 + this.up) lift = this.H * (1 - smooth((c - 1 - this.up) / 0.5));
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const was = this.lift; this.lift = lift; this.telegraph(warn > 0.35 ? (warn - 0.35) / 0.65 : 0); this.crankRate = warn > 0 ? 2 + warn * 16 : 1;
    const col = this.colliderDescs?.[1]; if (col) col.offset[1] = (lift - this.H) / (this.sc || 1);
    const threshold = Math.min(.5, this.H / 2);
    if (lift > threshold && was <= threshold) { this.tick('spring', 1.2, 0.5); this.fx('confetti', _v.copy(this.pos).setY(this.pos.y + 1 + lift), { count: 10 }); if (this.standingOnMe() || this._onLid) { const p = this.ctx.player; try { p.bounce?.(Math.sqrt(2 * 40 * (this.H + 2))); } catch (e) {} } }
    // stomping the popped head springs you high (B)
    const p = this.ctx.player; const on = this.standingOnMe();
    if (on && lift > this.H * 0.8 && !this._onLid && (p?.vel?.y ?? 0) <= 0.5) { this.springStomp(this.bounceH); }
    this._onLid = on;
  }
  animate(dt) { const r = this.rig; if (!this._p) this._p = { up: r.root.getObjectByName('up'), spring: r.root.getObjectByName('spring'), crank: r.root.getObjectByName('crank') }; const P = this._p; if (P.up) P.up.position.y = 1.0 + this.lift - 0.0; if (P.spring) { P.spring.scale.y = Math.max(0.02, this.lift / 1.0); P.spring.position.y = -this.lift + 0.0; P.spring.visible = this.lift > 0.05; } if (P.crank) P.crank.rotation.x += dt * (this.crankRate || 1) * 3; }
}

// ------------------------------------------------------------------ 5. Hoop Roller
export class HoopRoller extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 1.4, height: 2.9 }); const pp = this.props; this.range = Math.max(1, num(pp.range, 10)); this.speedB = Math.max(0.25, num(pp.speed, 2)); this.pauseB = Math.max(0, num(pp.pause, 1)); this.flaming = pp.flaming !== false; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.unkillable = true; this.R = 1.35 * this.sc; this.rewards = 0; this.diveable = false; }
  cycleLen() { return this.period(0, 2 * (this.range / this.speedB + this.pauseB)); }
  clockStep(T, dt) {
    const B = this.B(T), run = this.range / this.speedB, cyc = 2 * (run + this.pauseB), c = mod(B, cyc);
    let d, dir; if (c < run) { d = (c / run) * this.range; dir = 1; } else if (c < run + this.pauseB) { d = this.range; dir = 0; } else if (c < 2 * run + this.pauseB) { d = this.range * (1 - (c - run - this.pauseB) / run); dir = -1; } else { d = 0; dir = 0; }
    const f = fwd(this.homeYaw, _v), x = this.home.x + f.x * d, z = this.home.z + f.z * d, y = this.groundY(x, z, this.home.y) ?? this.home.y;
    this.place(x, y, z, this.homeYaw, dt, { turnRate: Infinity }); this.roll = d / this.R; this.dirNow = dir;
    if (dir === 0 && c > run && c < run + 0.05 && this.near()) this.sfx('whoosh', { pitch: 0.6, volume: 0.3 });
    this.ringCheck();
  }
  ringCheck() {
    const l = this.playerLocal(); if (!l) return; const p = this.ctx.player;
    const a = l.z, b = l.x, cy = this.R + 0.08 * this.sc, h = (p.height ?? 1.6) * 0.5, rho = Math.hypot(b, l.y + h - cy);
    const inPlane = Math.abs(a) < 0.35, side = Math.sign(a) || 1;
    if (inPlane && rho > this.R - 0.42 && rho < this.R + 0.4 && this.flaming) { if ((this._burnCd || 0) <= this.ctx.time) { this._burnCd = this.ctx.time + 0.8; this.hurtPlayer(1, 1.4); } }
    else if (inPlane && rho > this.R + 0.4 && rho < this.R + 0.8 && l.y < 0.4) { this.gentlePush(p, 6); }
    // passing clean through the middle: a cheer (and a ticket, up to 3 per hoop)
    if (this._side && side !== this._side && rho < this.R - 0.42 && Math.abs(a) < 1.2) {
      this.fx('confetti', _w.copy(p.pos).setY(p.pos.y + 1), { count: 16 }); this.sfx('cheer', { pitch: 1.3, volume: 0.6 });
      try { this.ctx.events?.emit?.('hoopPass', { entity: this }); } catch (e) {}
      if (this.rewards < num(this.props.tickets, 3)) { this.rewards++; try { this.ctx.spawn?.('carni_ticket', { pos: [p.pos.x, p.pos.y + 1.2, p.pos.z], props: { pop: true } }); } catch (e) {} }
    }
    if (Math.abs(a) > 0.05) this._side = side;
  }
  animate(dt) { const r = this.rig; if (!this._wh) this._wh = { w: r.root.getObjectByName('wheel'), f: r.root.getObjectByName('flames') }; if (this._wh.w) this._wh.w.rotation.x = this.roll || 0; if (this._wh.f) { this._wh.f.visible = this.flaming; this._wh.f.children.forEach((c, i) => c.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(this.t * 9 + i)))); } if (this.flaming && Math.random() < dt * 6) this.fx('fire', _v.copy(this.pos).setY(this.pos.y + this.R * 2), { count: 1, size: 0.6 }); }
}

// ------------------------------------------------------------------ 6. Dove Flight (rig) + doves
export class DoveFlight extends CarniRig {
  constructor(part, ctx) { super(part, ctx); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 5)), 1, 12); this.a = Math.max(0.5, num(pp.width, 5)); this.b = Math.max(0.25, num(pp.depth, 2.5)); this.H = num(pp.height, 3); this.beats = Math.max(2, num(pp.beats, 16)); this.shape = pp.shape === 'circle' ? 'circle' : 'eight'; }
  spawnAll() { this.clock.T0 = num(this.props.phase, 0) * this.beats * this.beatLen(); for (let i = 0; i < this.count; i++) { const q = this.dovePose(this.clock.now(), i, {}); const e = this.spawnMember('carni_cw_dove', q, q.yaw, {}); if (e) e.slot = i; } }
  dovePose(T, i, out) {
    const th = TAU * (this.B(T) / this.beats + i / this.count), th2 = th + 0.05;
    const f = (t, o) => { if (this.shape === 'circle') { o[0] = Math.sin(t) * this.a; o[1] = Math.cos(t) * this.a; } else { o[0] = Math.sin(t) * this.a; o[1] = Math.sin(2 * t) * this.b; } return o; };
    const p0 = f(th, [0, 0]), p1 = f(th2, [0, 0]);
    this.local(p0[0], this.H + Math.sin(th * 2) * 0.25, p0[1], out);
    const [dx, dz] = LOCAL(this.yaw, p1[0] - p0[0], p1[1] - p0[1]); out.yaw = yawOf(dx, dz); out.air = true; return out;
  }
}
export class Dove extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.45, bounce: 3 }); this.slot = 0; this.q = {}; this.noSeparate = true; this.offT = -1; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c?.dovePose) return; const q = c.dovePose(T, this.slot, this.q); this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: 16, air: true });
    if (this.offT >= 0) { const back = this.offT + 2 * this.beatLen(); if (T >= back || T < this.offT) { this.offT = -1; this.object3D.visible = true; this.noContact = false; this.fx('poof', this.center(), { count: 5, color: 0xffffff }); } }
  }
  onStomp() { this.springStomp(this.bounceH); this.fx('sparkle', this.center(), { count: 8, color: 0xffffff }); this.offT = this.clockNow(); this.object3D.visible = false; this.noContact = true; }
  onTouch() { this.hurtPlayer(1, 0.8); }
  animate() { const r = this.rig; if (!this._wg) this._wg = [r.root.getObjectByName('wingL'), r.root.getObjectByName('wingR')]; const a = Math.sin(this.t * 22 + this.slot) * 0.8; if (this._wg[0]) this._wg[0].rotation.z = a; if (this._wg[1]) this._wg[1].rotation.z = -a; }
}

// ------------------------------------------------------------------ 7. Strongbot Press (the entity is the barbell)
export class StrongbotPress extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 1.6, height: 0.6 }); const pp = this.props; this.H = Math.max(1, num(pp.height, 3)); this.every = Math.max(4, Math.round(num(pp.every, 6))); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.unkillable = true; this.diveable = false; this.off = 0; }
  init() {
    this.floorY = this.groundY(this.home.x, this.home.z, this.home.y + 0.3, 0.6, 2) ?? this.home.y;
    try { const fig = strongbotFigure(this.ctx.kit); const [x, z] = LOCAL(this.homeYaw, 0, -1.0); fig.position.set(this.home.x + x, this.floorY, this.home.z + z); fig.rotation.y = this.homeYaw; this.fig = this.addFx(fig); this.figArms = fig.getObjectByName('arms'); } catch (e) {}
  }
  cycleLen() { return this.period(0, this.every); }
  seq(c) { // 0-2 lift, 2-3 hold (shake), 3-3.25 slam, rest
    if (c < 2) return { off: this.H * smooth(c / 2), ph: 'lift', w: 0 };
    if (c < 3) return { off: this.H, ph: 'hold', w: c - 2 };
    if (c < 3.25) return { off: this.H * (1 - ((c - 3) / 0.25) ** 2), ph: 'slam', w: 0 };
    return { off: 0, ph: 'rest', w: 0 };
  }
  clockStep(T, dt) {
    const q = this.seq(mod(this.B(T), this.every));
    this.place(this.home.x, this.floorY + 0.15 + q.off, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: q.off > 0.02 });
    if (q.ph === 'slam') this.crushCheck();
    if (q.ph === 'rest' && this.ph === 'slam') { this.sfx('pound', { pitch: 0.7, volume: this.near(24) ? 0.9 : 0 }); this.fx('dust', this.pos, { count: 16, speed: 5 }); const p = this.ctx.player; const d = p?.pos ? p.pos.distanceTo(this.pos) : 99; if (d < 12) this.shake(0.35 * (1 - d / 12), 220); }
    if (q.ph === 'hold') { this.telegraph(q.w); this.rig.spin.rotation.z = Math.sin(this.t * 50) * 0.01 * q.w; } else { this.telegraph(0); this.rig.spin.rotation.z = 0; }
    this.ph = q.ph; this.off = q.off;
    if (this.figArms) this.figArms.position.y = 1.75 + Math.max(0, q.off - 1.4) * 0.6;
    if (this.fig) this.fig.position.y = this.floorY;
  }
  crushCheck() {
    const l = this.playerLocal(); if (!l) return; const p = this.ctx.player;
    if (Math.abs(l.x) < 1.7 && Math.abs(l.z) < 0.5 && p.pos.y < this.pos.y - 0.1 && p.pos.y + (p.height ?? 1.6) > this.pos.y - 0.3) this.hurtPlayer(1, 1.8, _v.copy(this.pos).setY(p.pos.y));
  }
}

// ------------------------------------------------------------------ 8. Calliope Steamroller (giant chaser)
export class Steamroller extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 2.2, height: 3.8 }); const pp = this.props; this.speed = Math.max(0.3, num(pp.speed, 2.5)); this.wait = Math.max(0, num(pp.wait, 4)); this.loop = pp.repeat !== 'pingpong'; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.unkillable = true; this.diveable = false; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.5, this.path.length); }
  cycleLen() { return ((this.L || 30) / this.speed + this.period(0, this.wait)) * (this.loop ? 1 : 2); }
  clockStep(T, dt) {
    const W = this.period(0, this.wait), run = this.L / this.speed; let s, dir = 1;
    if (this.loop) { const c = mod(T, run + W); s = c < W ? 0 : (c - W) * this.speed; this.waiting = c < W; }
    else { const c = mod(T, 2 * (run + W)); if (c < W) { s = 0; this.waiting = true; } else if (c < W + run) { s = (c - W) * this.speed; this.waiting = false; } else if (c < 2 * W + run) { s = this.L; this.waiting = true; dir = -1; } else { s = this.L - (c - 2 * W - run) * this.speed; this.waiting = false; dir = -1; } }
    const p = this.path.at(Math.min(this.L, s), _v), t = this.path.tangentAt(Math.min(this.L - 0.01, s), _w);
    const y = this.groundY(p.x, p.z, p.y, 1.2, 3) ?? p.y;
    const snap = this.loop && s < 0.01 && this._s > this.L * 0.5; if (snap) this.fx('poof', this.center(), { count: 30, size: 2 });
    this.place(p.x, y, p.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 3, snap }); this._s = s; this.dirNow = dir; this.rollA = (this.rollA || 0) + (this.waiting ? 0 : (this.speed * dt) / 1.0);
    if (!this.waiting) this.crush(); this.telegraph(this.waiting && this.loop && mod(T, run + W) > W - 1 ? 1 : 0);
    const bn = Math.floor(this.B(T)); if (bn !== this._bn) { this._bn = bn; if (this.near(30)) this.sfx('whistle', { pitch: [0.8, 1.0, 1.2, 1.0][mod(bn, 4)], volume: 0.35 }); this.fx('smoke', _w.copy(this.pos).setY(this.pos.y + 4.2), { count: 2, size: 1.2, speed: 2 }); }
  }
  crush() {
    // Yaw already tracks the return leg. The drum stays at the nose
    // throughout the turn, and its side caps can catch the wider chassis.
    const p = this.ctx.player, s = this.sc;
    if (!strikeBox(this, p, 2.3 * s, .7 * s, 2.7 * s, 0, 2.05 * s)) return;
    const dir = fwd(this.yaw, _w);
    if (!this.hurtPlayer(1, 1.5, _v.copy(p.pos).sub(dir)) && !p.mounted) {
      p.addExternalVelocity?.(dir.multiplyScalar(this.speed));
    }
  }
  animate() { const r = this.rig; if (!this._ro) this._ro = r.root.getObjectByName('roller'); if (this._ro) this._ro.rotation.x = this.rollA || 0; }
}

// ------------------------------------------------------------------ 9. Confetti Mortar
export class Mortar extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.2 }); const pp = this.props; this.pat = patternOf(pp.pattern, 'x...'); this.dists = String(pp.dists ?? '5,8').split(/[ ,]+/).map(Number).filter((v) => Number.isFinite(v) && v > 0.5).slice(0, 6); if (!this.dists.length) this.dists = [6]; this.flight = Math.max(0.5, num(pp.flight, 2)); this.blast = Math.max(0.5, num(pp.blast, 1.4)); this.xs = [...this.pat].filter(isHit).length || 1; this.shells = []; this.marks = []; }
  init() {
    const kit = this.ctx.kit; if (!kit) return; const F = K(kit);
    this.floorY = this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y;
    for (let i = 0; i < 4; i++) { const s = ball(kit, 0.22, F.m(['crimson', 'bulb', 'teal', 'pink'][i]), undefined, 10); s.visible = false; this.shells.push(this.addFx(s)); }
    const f = fwd(this.homeYaw, _v);
    for (const d of [...new Set(this.dists)]) { const x = this.home.x + f.x * d, z = this.home.z + f.z * d; const y = this.groundY(x, z, this.home.y + 1, 1.5, 4) ?? this.home.y; const m = new THREE.Mesh(new THREE.RingGeometry(this.blast * 0.8, this.blast, 28).rotateX(-Math.PI / 2), kit.mat(C.crimson, { transparent: true, opacity: 0.35, depthWrite: false, emissive: C.crimson, emissiveIntensity: 0.4 })); m.position.set(x, y + 0.04, z); m.renderOrder = 2; m.userData.d = d; m.userData.y = y; this.marks.push(this.addFx(m)); }
  }
  cycleLen() { return this.period(0, this.pat.length); }
  shotIndex(n) { const L = this.pat.length; const full = Math.floor(n / L); let k = full * this.xs; for (let i = 0; i < mod(n, L); i++) if (isHit(this.pat[i])) k++; return k; }
  clockStep(T, dt) {
    const B = this.B(T), n = Math.floor(B), f = B - n, L = this.pat.length;
    this.place(this.home.x, this.floorY ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    this.telegraph(isHit(this.pat[mod(n + 1, L)]) && f > 0.5 ? (f - 0.5) * 2 : 0);
    if (isHit(this.pat[mod(n, L)]) && this._fired !== n) { this._fired = n; this.poke(-0.8); this.tick('cannon', 1.4, 0.45); this.fx('confetti', _v.copy(this.pos).setY(this.pos.y + 1.3), { count: 8 }); }
    const fl = fwd(this.homeYaw, _w); let si = 0; const hot = new Set();
    for (let k = Math.ceil(this.flight) + 1; k >= 0; k--) {
      const m = n - k; if (!isHit(this.pat[mod(m, L)])) continue; const age = B - m; if (age < 0 || age > this.flight + 0.25) continue;
      const d = this.dists[mod(this.shotIndex(m), this.dists.length)], mk = this.marks.find((q) => q.userData.d === d), ty = mk?.userData.y ?? this.pos.y;
      if (age <= this.flight) {
        const q = age / this.flight, h = 1.6 + d * 0.45, y = this.pos.y + 1.2 + (ty - this.pos.y - 1.2) * q + h * 4 * q * (1 - q);
        const s = this.shells[si++ % this.shells.length]; if (s) { s.visible = true; s.position.set(this.home.x + fl.x * d * q, y, this.home.z + fl.z * d * q); }
        if (mk) hot.add(mk);
      } else if (this._burst !== m) { this._burst = m; this.burstAt(this.home.x + fl.x * d, ty, this.home.z + fl.z * d); }
    }
    for (; si < this.shells.length; si++) this.shells[si].visible = false;
    for (const mk of this.marks) mk.material.opacity = hot.has(mk) ? 0.55 + 0.3 * Math.sin(this.t * 20) : 0.25;
  }
  burstAt(x, y, z) {
    const at = _v.set(x, y + 0.3, z); this.fx('confetti', at, { count: 22 }); this.fx('ring', at, { size: this.blast, color: C.bulb }); if (this.near(22)) this.sfx('pop', { pitch: 0.8, volume: 0.6 });
    const p = this.ctx.player; if (p?.pos && Math.hypot(p.pos.x - x, p.pos.z - z) < this.blast && p.pos.y - y < 1.6 && p.pos.y - y > -0.8) this.hurtPlayer(1, 1.2, _w.set(x, y, z));
  }
}

// ------------------------------------------------------------------ 10. Carousel Chargers (rig) + horses you ride
export class CarouselChargers extends CarniRig {
  constructor(part, ctx) { super(part, ctx); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 4)), 1, 8); this.R = Math.max(2, num(pp.radius, 3.5)); this.beats = Math.max(2, num(pp.beats, 16)); this.bob = Math.max(0, num(pp.bob, 1.2)); this.dir = pp.dir === 'cw' ? -1 : 1; }
  spawnAll() { this.clock.T0 = num(this.props.phase, 0) * this.beats * this.beatLen(); for (let i = 0; i < this.count; i++) { const q = this.horsePose(this.clock.now(), i, {}); const e = this.spawnMember('carni_cw_charger', q, q.yaw, { slot: i }); if (e) e.slot = i; } }
  horsePose(T, i, out) {
    const B = this.B(T), th = this.dir * TAU * (B / this.beats) + (TAU * i) / this.count;
    const up = 0.5 - 0.5 * Math.cos(Math.PI * B + (i % 2) * Math.PI); // even horses rise while odd ones sink, one beat each way
    this.local(Math.sin(th) * this.R, 0.6 + up * this.bob, Math.cos(th) * this.R, out);
    const [tx, tz] = LOCAL(this.yaw, Math.cos(th) * this.dir, -Math.sin(th) * this.dir); out.yaw = yawOf(tx, tz); out.air = true; return out;
  }
  tick(dt) { const roof = this._roof || (this._roof = this.object3D.getObjectByName('roof')); if (roof) roof.rotation.y = this.dir * TAU * (this.B(this.clock.now()) / this.beats); void dt; }
}
export class Charger extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.4 }); this.slot = num(this.props.slot, 0); this.q = {}; this.noSeparate = true; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.unkillable = true; this.diveable = false; }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.horsePose) return; const q = c.horsePose(T, this.slot, this.q); this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: Infinity, air: true }); }
}

// ------------------------------------------------------------------ 11. Wire Walker
export class WireWalker extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.9 }); const pp = this.props; this.len = Math.max(1, num(pp.length, 8)); this.speedB = Math.max(0.25, num(pp.speed, 1.5)); this.pauseB = Math.max(0, num(pp.pause, 2)); }
  cycleLen() { return this.period(0, 2 * (this.len / this.speedB + this.pauseB)); }
  clockStep(T, dt) {
    const B = this.B(T), run = this.len / this.speedB, cyc = 2 * (run + this.pauseB), c = mod(B, cyc);
    let d, dir, pause = 0; if (c < run) { d = (c / run) * this.len; dir = 1; } else if (c < run + this.pauseB) { d = this.len; dir = -1; pause = (c - run) / Math.max(0.01, this.pauseB); } else if (c < 2 * run + this.pauseB) { d = this.len * (1 - (c - run - this.pauseB) / run); dir = -1; } else { d = 0; dir = 1; pause = (c - 2 * run - this.pauseB) / Math.max(0.01, this.pauseB); }
    const f = fwd(this.homeYaw, _v); this.place(this.home.x + f.x * d, this.home.y, this.home.z + f.z * d, dir > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: 10, air: true });
    this.wheelA = d / 0.3; this.juggle = pause; this.telegraph(pause > 0.6 ? (pause - 0.6) / 0.4 : 0);
  }
  animate() { const r = this.rig; if (!this._q) this._q = { w: r.root.getObjectByName('wheel'), p: r.root.getObjectByName('pole'), b: r.root.getObjectByName('rider') }; const Q = this._q; if (Q.w) Q.w.rotation.x = this.wheelA || 0; const wob = this.juggle > 0.6 ? Math.sin(this.t * 30) * 0.2 * this.juggle : Math.sin(this.t * 3) * 0.06; if (Q.p) Q.p.rotation.z = wob; if (Q.b) Q.b.rotation.z = wob * 0.5; }
}

// ------------------------------------------------------------------ 12. Tin Top
export class TinTop extends CarniCW {
  constructor(part, ctx) { super(part, ctx, { radius: 0.42, height: 0.75 }); this.speedB = Math.max(0.25, num(this.props.speed, 2)); this.stompable = false; this.unkillable = true; this.contactDamage = 1; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.5, this.path.length); this.closed = !!this.path.closed; }
  cycleLen() { return this.period(0, ((this.closed ? 1 : 2) * (this.L || 6)) / this.speedB); }
  clockStep(T, dt) {
    const u = this.B(T) * this.speedB; let s; if (this.closed) s = mod(u, this.L); else s = pingpong(u, this.L);
    const p = this.path.at(s, _v); const y = this.groundY(p.x, p.z, p.y) ?? p.y; this.place(p.x, y, p.z, this.homeYaw, dt, { turnRate: Infinity }); this.spinA = (this.spinA || 0) + dt * 18;
    if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.12; if (this.near(10)) this.fx('sparkle', _w.copy(this.pos).setY(this.pos.y + 0.05), { count: 1, color: C.bulb, size: 0.4 }); }
  }
  onStomp() { this.clangStomp(3); }
  animate() { const r = this.rig; if (!this._t) this._t = r.root.getObjectByName('top'); if (this._t) { this._t.rotation.y = this.spinA || 0; this._t.rotation.z = Math.sin(this.t * 7) * 0.05; } }
}

// ------------------------------------------------------------------ part definitions
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: landing on it springs you up.', P: 'Safe to ride on.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
const cwProps = (o) => ({
  phase: N('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Neighbours at 0 / 0.5 alternate'),
  sync: S('Timing', ['beat', 'time'], 'beat', 'Beat: follows the level music tempo (change the tempo, the whole course follows). Time: fixed seconds'),
  stepTime: N('Seconds per step (Time)', 0.5, 0.1, 4, 0.05, 'Length of one "beat" when Timing is Time'),
  warn: N('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it glows and ticks before each change'),
  respawn: S('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time'),
  respawnTime: N('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
  combat: { type: 'bool', label: 'Weapons defeat it', default: false, tip: 'Off: a pure stomp-and-dodge obstacle that weapons bounce off' },
  ...(o.bounce != null ? { bounce: N('Bounce height (m)', o.bounce, 1, 12, 0.5, 'How high it springs you') } : {}),
});
const ROUTE = (len = 8) => ({
  shape: S('Route', ['line', 'loop', 'circle', 'track'], 'line', 'Line: straight ahead. Loop: a rectangle. Circle: round the part. Track: a named Path Track'),
  length: N('Line length (m)', len, 1, 64, 0.5, 'Route length for Line'), width: N('Loop width (m)', 6, 1, 64, 0.5, 'Loop'), depth: N('Loop depth (m)', 4, 1, 64, 0.5, 'Loop'),
  radius: N('Circle radius (m)', 3, 0.5, 32, 0.25, 'Circle'), track: T('Track name', '', 'Name of a Path Track part (Route = Track)'),
});
// course metadata used by the editor search and by dev/qa/w4_carni.mjs (roster rules): pattern, size class, structural role
const CW = (o) => ({
  category: 'enemies', scaleMode: o.scaleMode || 'uniform', clockwork: true, hidden: !!o.hidden,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed', 'appear', 'vanish', 'toggle'],
  ...o, description: o.hidden ? o.description : o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') : '') + ' Ticks to the level beat: same every attempt.',
  tags: ['carnival', 'clockwork', 'obstacle course', 'course', 'pattern', 'rhythm', ...(o.tags || [])],
  props: o.hidden ? o.props || {} : { ...(o.props || {}), ...cwProps(o) },
});
const gl = (pts, color = 0x7fd3ff, closed = false) => { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false })); };
const gRoute = (part, color) => { const r = routeLocalPts(part.props || {}); return gl(r.pts.map(([x, y, z]) => [x, y + 0.1, z]), color, r.closed); };

export const CLOCKWORK = [
  CW({ id: 'carni_cw_marcher', label: 'Tick-Tock Marcher', touch: 'S', size: [0.8, 1.9, 0.8], pattern: 'step', sizeClass: 'normal', role: 'patrol', tags: ['soldier', 'tin', 'march', 'patrol', 'step'],
    description: 'Tin drummer-soldier that takes exactly one step per beat along its route, turning at the ends. Its footfall IS the metronome: count the steps and walk in its shadow.',
    props: { ...ROUTE(8), cell: N('Step length (m)', 1, 0.25, 4, 0.25, 'Metres per beat') },
    buildMesh: (part, kit) => marcherMesh(kit), create: (part, ctx) => new Marcher(part, ctx), editorGizmo: (part) => gRoute(part) }),
  CW({ id: 'carni_cw_cymbal_monkey', label: 'Cymbal Monkey', touch: 'S', size: [0.7, 0.9, 0.7], pattern: 'stationary pulse', sizeClass: 'tiny', role: 'area denial', tags: ['monkey', 'cymbal', 'shockwave', 'ring', 'clap'],
    description: 'Wind-up monkey on a drum that CLAPS a shock ring across the floor on its beat pattern (x = clap, . = rest). Its arms open a beat early: jump the ring as it passes. Stomp it between claps.',
    props: { pattern: T('Clap pattern', 'x...', 'One letter per beat: x claps, . rests. "x.x...." claps twice then rests'), radius: N('Ring reach (m)', 4, 1, 12, 0.5, 'How far the ring travels') },
    buildMesh: (part, kit) => cymbalMonkeyMesh(kit), create: (part, ctx) => new CymbalMonkey(part, ctx),
    editorGizmo: (part) => { const R = num(part.props?.radius, 4), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, 0.1, Math.cos(a) * R]); } return gl(pts, 0xffd23a); } }),
  CW({ id: 'carni_cw_juggler_arc', label: "Juggler's Arc", touch: 'BH', size: [1, 2, 6], scaleMode: 'none', pattern: 'parabola', sizeClass: 'normal', role: 'stepping stone', tags: ['juggler', 'pins', 'arc', 'stepping stones', 'bounce'],
    description: 'Two clockwork jugglers toss pins back and forth along fixed arcs. The pins are the obstacle AND the path: land on a pin to spring onward, get hit by one and it hurts.',
    props: { span: N('Gap between jugglers (m)', 6, 2, 20, 0.5, 'Distance to the second juggler (straight ahead)'), height: N('Arc height (m)', 3, 0.5, 10, 0.25, 'Top of the high arc'), pins: N('Pins', 3, 1, 7, 1, 'Pins in the air'), flight: N('Beats per throw', 2, 0.5, 8, 0.5, 'Beats a pin takes to cross') },
    buildMesh: (part, kit) => jugglerArcMesh(kit, part), colliders: (part) => [cyl(0.4, 1.6), cyl(0.4, 1.6, [0, 0, Math.max(2, num(part.props?.span, 6))])],
    create: (part, ctx) => new JugglerArc(part, ctx),
    editorGizmo: (part) => { const s = num(part.props?.span, 6), h = num(part.props?.height, 3), pts = []; for (let i = 0; i <= 24; i++) { const q = i / 24; pts.push([0, 1.35 + h * 4 * q * (1 - q), q * s]); } return gl(pts, 0xffd23a); } }),
  CW({ id: 'carni_cw_pin', label: 'Juggling Pin', hidden: true, touch: 'BH', size: [0.4, 0.7, 0.4], bounce: 3.5, pattern: 'parabola', role: 'stepping stone', description: "A pin thrown by a Juggler's Arc.",
    buildMesh: (part, kit) => pinMesh(kit), create: (part, ctx) => new Pin(part, ctx) }),
  CW({ id: 'carni_cw_jack_sprung', label: 'Jack Sprung', touch: 'B', size: [1.2, 1.4, 1.2], pattern: 'pop-up', sizeClass: 'normal', role: 'timing gate', tags: ['jack in the box', 'spring', 'pop', 'gate', 'lift'],
    description: 'Jack-in-the-box that cranks for a beat, then POPS its head up to full height, blocking the lane (or flinging whoever stands on the lid up to a ledge), then sinks. Stomp the popped head for a big spring.',
    props: { height: N('Pop height (m)', 3, 0.5, 8, 0.25, 'How high the head rises'), every: N('Pops every (beats)', 4, 2, 32, 1, 'Cycle length'), up: N('Stays up (beats)', 2, 0.5, 16, 0.5, 'Beats the head stays up') },
    colliders: (part) => { const H = Math.max(0.5, num(part.props?.height, 3)); return [box(1.2, 1.0, 1.2), box(1.1, H + 1.12, 1.1, [0, -H, 0])]; },
    buildMesh: (part, kit) => jackMesh(kit), create: (part, ctx) => new JackSprung(part, ctx) }),
  CW({ id: 'carni_cw_hoop_roller', label: 'Hoop Roller', touch: 'HX', size: [0.5, 2.9, 2.9], pattern: 'rolling lane', sizeClass: 'large', role: 'needs a trick', tags: ['hoop', 'fire', 'ring', 'roll', 'jump through'],
    description: 'A burning circus hoop rolls up and down its lane. It is too tall to clear: time a jump THROUGH the middle (a clean pass earns a cheer and a ticket). The flaming rim burns.',
    props: { range: N('Lane length (m)', 10, 1, 40, 0.5, 'Rolls this far ahead and back'), speed: N('Speed (m per beat)', 2, 0.25, 8, 0.25, 'Rolling pace'), pause: N('Pause at ends (beats)', 1, 0, 8, 0.5, 'Rest at each end'), flaming: { type: 'bool', label: 'On fire', default: true, tip: 'Off: a plain hoop (rim pushes you instead of burning)' }, tickets: N('Ticket rewards', 3, 0, 10, 1, 'Tickets for clean passes') },
    buildMesh: (part, kit) => hoopMesh(kit), create: (part, ctx) => new HoopRoller(part, ctx), editorGizmo: (part) => gl([[0, 0.1, 0], [0, 0.1, num(part.props?.range, 10)]], 0xff6b6b) }),
  CW({ id: 'carni_cw_dove_flight', label: 'Dove Flight', touch: 'BH', size: [1, 1, 1], scaleMode: 'none', pattern: 'figure eight', sizeClass: 'tiny', role: 'swarm', tags: ['doves', 'birds', 'flock', 'flying', 'stepping stones'],
    description: 'A flock of clockwork doves flying a figure-eight above the part. Flying into one hurts; land on top of one to spring off it (it flutters away for two beats). A living staircase in the air.',
    props: { count: N('Doves', 5, 1, 12, 1, 'Birds in the flock'), width: N('Width (m)', 5, 0.5, 30, 0.5, 'Half-width of the figure'), depth: N('Depth (m)', 2.5, 0.25, 20, 0.25, 'Half-depth of the figure'), height: N('Height (m)', 3, -5, 30, 0.25, 'Flying height above the part'), beats: N('Beats per lap', 16, 2, 64, 1, 'Lap time'), shape: S('Shape', ['eight', 'circle'], 'eight', 'Figure-eight or circle') },
    buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const perch = cylC(kit, 0.05, 0.05, 1, F.m('brass'), 6); perch.position.y = 0.5; g.add(perch); const d = doveMesh(kit); d.position.y = 1; g.add(d); return g; },
    create: (part, ctx) => new DoveFlight(part, ctx),
    editorGizmo: (part) => { const a = num(part.props?.width, 5), b = num(part.props?.depth, 2.5), h = num(part.props?.height, 3), c = part.props?.shape === 'circle', pts = []; for (let i = 0; i <= 64; i++) { const t = (i / 64) * TAU; pts.push(c ? [Math.sin(t) * a, h, Math.cos(t) * a] : [Math.sin(t) * a, h, Math.sin(2 * t) * b]); } return gl(pts); } }),
  CW({ id: 'carni_cw_dove', label: 'Clockwork Dove', hidden: true, touch: 'BH', size: [0.5, 0.5, 0.5], bounce: 3, pattern: 'figure eight', role: 'swarm', description: 'A dove of a Dove Flight.',
    buildMesh: (part, kit) => doveMesh(kit), create: (part, ctx) => new Dove(part, ctx) }),
  CW({ id: 'carni_cw_strongbot_press', label: 'Strongbot Press', touch: 'PHX', size: [3.4, 3, 2.4], scaleMode: 'none', pattern: 'lift and slam', sizeClass: 'large', role: 'ceiling crusher', tags: ['strongman', 'barbell', 'crusher', 'lift', 'ride'],
    description: 'A brass strongman heaves his barbell overhead for two beats, shakes on the third... and SLAMS it down. Ride the bar up to a high ledge, but never stand under it when it drops.',
    props: { height: N('Lift height (m)', 3, 1, 8, 0.25, 'How high the bar goes'), every: N('Cycle (beats)', 6, 4, 32, 1, '2 beats lift, 1 hold, slam, rest') },
    colliders: () => [box(3.3, 0.5, 0.75, [0, -0.25, 0])],
    buildMesh: (part, kit) => pressBarMesh(kit), create: (part, ctx) => new StrongbotPress(part, ctx) }),
  CW({ id: 'carni_cw_steamroller', label: 'Calliope Steamroller', touch: 'PX', size: [4.6, 4.2, 5.4], pattern: 'constant advance', sizeClass: 'giant', role: 'chaser', tags: ['steamroller', 'calliope', 'chase', 'auto scroll', 'giant'],
    description: 'A giant steam-organ roller that trundles along its route at a steady pace, whistling the beat. Nothing stops it: keep ahead of the roller, or climb aboard its roof and ride. Loops back to the start in a puff of steam.',
    props: { ...ROUTE(40), speed: N('Speed (m/s)', 2.5, 0.3, 10, 0.1, 'Steady pace'), wait: N('Wait at start (beats)', 4, 0, 32, 1, 'Beats before it sets off'), repeat: S('At the end', ['loop', 'pingpong'], 'loop', 'Loop: vanishes and starts again. Pingpong: reverses') },
    colliders: () => [box(4.0, 2.3, 3.0, [0, 0, -1.1])],
    buildMesh: (part, kit) => steamrollerMesh(kit), create: (part, ctx) => new Steamroller(part, ctx), editorGizmo: (part) => gRoute(part, 0xff6b6b) }),
  CW({ id: 'carni_cw_mortar', label: 'Confetti Mortar', touch: 'S', size: [1.2, 1.3, 1.2], pattern: 'fixed lob', sizeClass: 'normal', role: 'projectile lobber', tags: ['mortar', 'cannon', 'lob', 'confetti', 'artillery'],
    description: 'A barrel clown that lobs confetti shells on its beat pattern to FIXED spots ahead, marked by red rings that glow while a shell is coming. Read the rings, not the sky. Stomp the barrel.',
    props: { pattern: T('Fire pattern', 'x...', 'One letter per beat: x fires'), dists: T('Landing spots (m)', '5,8', 'Distances ahead, used in turn'), flight: N('Flight (beats)', 2, 0.5, 8, 0.5, 'Beats a shell is in the air'), blast: N('Blast radius (m)', 1.4, 0.5, 4, 0.1, 'Ring size') },
    buildMesh: (part, kit) => mortarMesh(kit), create: (part, ctx) => new Mortar(part, ctx),
    editorGizmo: (part) => { const ds = String(part.props?.dists ?? '5,8').split(/[ ,]+/).map(Number).filter((v) => v > 0); const g = new THREE.Group(); for (const d of ds) { const pts = []; for (let i = 0; i <= 20; i++) { const q = i / 20; pts.push([0, 1.2 + (1.6 + d * 0.45) * 4 * q * (1 - q), d * q]); } g.add(gl(pts, 0xff6b6b)); } return g; } }),
  CW({ id: 'carni_cw_carousel_chargers', label: 'Carousel Chargers', touch: 'P', size: [8, 5.4, 8], scaleMode: 'none', pattern: 'orbit and bob', sizeClass: 'large', role: 'ride platform', tags: ['carousel', 'horses', 'merry go round', 'ride', 'platform'],
    description: 'A runaway carousel with no floor: its painted horses circle the pole and bob up and down in turn, one beat each way. Hop from saddle to saddle; the high ones reach ledges.',
    props: { count: N('Horses', 4, 1, 8, 1, 'Horses on the ring'), radius: N('Radius (m)', 3.5, 2, 10, 0.25, 'Ring radius'), beats: N('Beats per turn', 16, 2, 64, 1, 'One full turn'), bob: N('Bob height (m)', 1.2, 0, 4, 0.1, 'Up and down travel'), dir: S('Turns', ['ccw', 'cw'], 'ccw', 'Direction') },
    colliders: () => [cyl(0.4, 4)],
    buildMesh: (part, kit) => chargersHubMesh(kit, part), create: (part, ctx) => new CarouselChargers(part, ctx),
    editorGizmo: (part) => { const R = num(part.props?.radius, 3.5), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, 0.7, Math.cos(a) * R]); } return gl(pts); } }),
  CW({ id: 'carni_cw_charger', label: 'Carousel Horse (charger)', hidden: true, touch: 'P', size: [0.9, 1.6, 1.4], pattern: 'orbit and bob', role: 'ride platform', description: 'A horse of a Carousel Chargers ring.',
    props: { slot: N('Slot', 0, 0, 7, 1, '') }, colliders: () => [box(0.7, 0.3, 1.2, [0, 0.95, 0])],
    buildMesh: (part, kit) => chargerMesh(kit, part), create: (part, ctx) => new Charger(part, ctx) }),
  CW({ id: 'carni_cw_wire_walker', label: 'Wire Walker', touch: 'SH', size: [0.8, 1.9, 0.8], pattern: 'wire pingpong', sizeClass: 'normal', role: 'gap guard', tags: ['unicycle', 'tightrope', 'wire', 'acrobat', 'gap'],
    description: 'Unicyclist who rides a tightrope over a gap, stops at each end to juggle (the safe window to cross under or past), wobbles, then rides back. Place it on a tightrope; it does not need ground.',
    props: { length: N('Wire length (m)', 8, 1, 40, 0.5, 'Rides this far ahead and back'), speed: N('Speed (m per beat)', 1.5, 0.25, 8, 0.25, 'Riding pace'), pause: N('Juggle at ends (beats)', 2, 0, 8, 0.5, 'Rest at each end') },
    buildMesh: (part, kit) => wireWalkerMesh(kit), create: (part, ctx) => new WireWalker(part, ctx), editorGizmo: (part) => gl([[0, 0, 0], [0, 0, num(part.props?.length, 8)]]) }),
  CW({ id: 'carni_cw_tin_top', label: 'Tin Top', touch: 'HX', size: [0.85, 0.85, 0.85], pattern: 'spin along route', sizeClass: 'tiny', role: 'floor hazard', tags: ['spinning top', 'spikes', 'floor', 'hazard', 'toy'],
    description: 'A spiked tin spinning top that whirls along its floor route. Too spiky to stomp (you clang off): hop over it as it passes.',
    props: { ...ROUTE(6), speed: N('Speed (m per beat)', 2, 0.25, 8, 0.25, 'Spinning pace') },
    buildMesh: (part, kit) => tinTopMesh(kit), create: (part, ctx) => new TinTop(part, ctx), editorGizmo: (part) => gRoute(part, 0xff6b6b) }),
];
