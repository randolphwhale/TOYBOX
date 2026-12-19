// gulch Wave 4: twelve CLOCKWORK obstacle-course enemies (docs/V3_WAVE4.md user directive). Original designs for Brasswater Gulch.
// Every one extends the shared Clockwork base (src/parts/enemies_more.js): kinematic, no dice, poses a pure function of the behaviour
// clock T = ctx.time (+ phase) (the Bounty Hound also reads where YOU stand), so a retry, a replay or any frame rate plays the same;
// rules motionStop / Start / Reverse / setSpeed drive the clock and Timing 'beat' locks a cycle to the level music.
//
// Roster (pattern x size x course role; no two share both pattern and role). Touch: S stomp it, B bounce pad, P ride it, H harmful,
// X cannot be defeated (def.structural = true: set pieces of the course, not foes).
// | Enemy            | Movement pattern                                         | Size   | Course role             | Touch |
// |------------------|----------------------------------------------------------|--------|-------------------------|-------|
// | Rail Rattler     | shuttles along the RAIL NETWORK it sits on (follows hops) | tiny   | floor hazard            | S H   |
// | Signal Arm       | semaphore arm drops level across the path on a duty cycle | normal | timing gate             | X     |
// | Stamp Mill       | heavy stamps lift on a cam and drop in a pattern order    | giant  | ceiling crusher         | X     |
// | Gyro Buzzard     | circles over a gap, dips to path height once per lap      | normal | gap guard               | S     |
// | Mortar Mule      | lobs fuse shells at marked rings in a fixed order         | large  | projectile lobber       | S x2  |
// | Spark Swarm      | five brass sparks chase each other round a figure-eight   | tiny   | swarm (pop them one by one) | S H |
// | Vault Tortoise   | trundles a closed route inside an iron safe shell         | large  | shield (needs a blast)  | S*    |
// | Bounty Hound     | barks, locks your spot, lunges there, rests, repeats      | normal | chaser                  | S H   |
// | Paddle Patroller | follows a route; paddle wheel in front, open deck behind  | normal | escort / patrol         | S H   |
// | Freight Beetle   | shuttles a lane between two marks with a cargo deck       | giant  | platform you ride       | P X   |
// | Spring Jackrabbit| hops a fixed arc pad to pad (pattern string)              | tiny   | stepping stone          | B X   |
// | Steam Kettle     | builds pressure, then a low steam ring rolls outward      | large  | area denial (jump rope) | X     |
import * as THREE from 'three';
import { startPulse, drawPulse } from '../../play/pulseMesh.js';
import { groundLane, markLane, shaftContact, stationChanged } from '../../parts/clockworkContacts.js';
import { Clockwork, CWD, ROUTE_PROPS, routePath } from '../../parts/enemies_more.js';
import { pingpong } from '../../systems/behaviors.js';
import { yawOf } from '../../parts/enemies_base.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { makePath } from '../../motion/Path.js';
import { C, G, at, cog, hat, barrel, stack, ballC, cylX, cylZ, wagonWheel, bulb, gauge, bandana, puff } from './models.js';
import { RailRunner } from './rails.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const near = (p, x, y, z, r, h = 1.7) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.3 && y < p.pos.y + h;
const cw = (o) => { const d = CWD({ tier: 1, franchise: 'gulch', ...o, tags: ['gulch', 'western', o.sizeClass, o.role, ...(o.tags || [])] }); if (o.structural) { d.clockwork = d.clockwork || true; d.structural = 'structural clockwork: part of the course (a blast or a power star still breaks it)'; d.tags = [...new Set([...d.tags, 'structural'])]; } return d; };
function decalRing(kit, r, color, opacity = 0.5, inner = 0.75) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * inner, r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false }));
  m.renderOrder = 2; m.castShadow = false; return m;
}
function gLine(pts, color = 0xffc66e, closed = false) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
}
const fwdLine = (len, color) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const rig = (kit, h) => { const F = G(kit); const r = F.rigBase(h); return { F, r, I: r.inner }; };
const eyes = (F, I, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); I.add(e); return e; };

// =====================================================================================================================
// 1. Rail Rattler: a tin beetle that shuttles along whatever rail it sits on (hopping piece to piece like a cart)
// =====================================================================================================================
class RailRattler extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.5 }); this.v = clamp(num(this.props.speed, 4), 0.5, 20); this.R = clamp(num(this.props.range, 12), 1, 120); }
  init() {
    const run = new RailRunner(this.ctx); const pts = [];
    if (run.attach(this.home, 2.5)) {
      const f = Math.sin(this.homeYaw) * run.tan.x + Math.cos(this.homeYaw) * run.tan.z; run.dir = f >= 0 ? 1 : -1;
      pts.push([run.pos.x, run.pos.y, run.pos.z]); for (let d = 0; d < this.R; d += 0.5) { if (run.advance(0.5) === 'end') { pts.push([run.pos.x, run.pos.y, run.pos.z]); break; } pts.push([run.pos.x, run.pos.y, run.pos.z]); }
    }
    if (pts.length < 2) { const [wx, wz] = LOCAL(this.homeYaw, 0, this.R); pts.length = 0; pts.push([this.home.x, this.home.y, this.home.z], [this.home.x + wx, this.home.y, this.home.z + wz]); this.offRail = true; }
    this.path = makePath({ pts, curve: 'line' }); this.L = Math.max(0.5, this.path.length);
  }
  cycleLen() { return this.period((2 * this.R) / this.v); }
  clockStep(T, dt) {
    const L = this.L, k = (2 * L) / this._cycleLen, u = cmod(T, this._cycleLen) * k, s = pingpong(u, L), dir = u < L ? 1 : -1;
    const q = this.path.at(s, _a), t = this.path.tangentAt(s, _b);
    this.place(q.x, q.y + (this.offRail ? 0 : -0.1), q.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 20 });
    const endW = Math.min(s, L - s) / Math.max(0.1, this.v * this.warnT); this.telegraph(endW < 1 ? 1 - endW : 0);
    if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.12; this.fx('sparkle', this.pos, { count: 1, color: 0xffb020 }); }
  }
  animate(dt) { const l = this.rig.inner.getObjectByName('legs'); if (l) l.rotation.y = Math.sin(this.t * 30) * 0.3; }
}
function buildRattler(part, kit) {
  const { F, r, I } = rig(kit, 0.5);
  const sh = kit.blob(0.32, C.rust, undefined, 1, 0.6, 1.3); sh.position.y = 0.12; I.add(sh); const band = kit.box(0.5, 0.05, 0.06, C.brass); band.position.y = 0.3; I.add(band);
  const legs = named(kit.group(), 'legs'); for (const sx of [-1, 1]) for (const z of [-0.18, 0, 0.18]) legs.add(at(kit.box(0.28, 0.04, 0.04, C.iron), sx * 0.28, 0.08, z, 0, 0, sx * 0.4)); I.add(legs);
  I.add(at(cog(kit, 0.12, 0.04), 0, 0.42, -0.1)); eyes(F, I, 'angry', 0, 0.26, 0.36, 0.45); return r.root;
}

// =====================================================================================================================
// 2. Signal Arm: a semaphore post whose long arm drops level across the path (closed: it sweeps and shoves) then lifts (open)
// =====================================================================================================================
const GATE_HEIGHT = 1.2;
class SignalArm extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 3 }); const pp = this.props; this.len = clamp(num(pp.reach, 4), 1, 16); this.open = clamp(num(pp.open, 2), 0.3, 20); this.closed = clamp(num(pp.closed, 1.5), 0.3, 20); this.noContact = true; this.stompable = false; this.arm = this.object3D.getObjectByName('arm'); this.lamp = this.object3D.getObjectByName('lamp'); }
  cycleLen() { return this.period(this.open + this.closed + 0.6); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, k = L / (this.open + this.closed + 0.6), c = cmod(T, L), o = this.open * k, sw = 0.3 * k;
    let a; // 0 = level (closed), 1 = up (open)
    if (c < o) a = 1; else if (c < o + sw) a = 1 - smooth((c - o) / sw); else if (c < o + sw + this.closed * k) a = 0; else a = smooth((c - o - sw - this.closed * k) / sw);
    const angle = a * Math.PI / 2.2;
    if (this.arm) this.arm.rotation.z = angle;
    if (this.lamp?.material) this.lamp.material.color?.setHex(a > 0.5 ? 0x3ddc84 : 0xff3b2e);
    this.telegraph(c > o - this.warnT && c < o ? 1 - (o - c) / Math.max(1e-3, this.warnT) : 0);
    if (a > 0.5) return;
    const p = this.ctx.player, length = this.len * this.sc;
    const pivot = _a.copy(this.pos); pivot.y += GATE_HEIGHT * this.sc;
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const tip = _b.set(cs * Math.cos(angle), Math.sin(angle), -sn * Math.cos(angle)).multiplyScalar(length).add(pivot);
    if (shaftContact(this.ctx, p, pivot, tip, 0.11 * this.sc)) {
      const side = Math.sign((p.pos.x - pivot.x) * sn + (p.pos.z - pivot.z) * cs) || 1;
      this.hurtPlayer(1, 1.2, _a.copy(p.pos).addScaledVector(_b.set(sn, 0, cs), -side));
    }
  }
  onStomp() { this.clangStomp(2); }
}
function buildSignal(part, kit) {
  const { F, r, I } = rig(kit, 3); const L = clamp(num(part?.props?.reach, 4), 1, 16);
  I.add(kit.cyl(0.12, 0.15, 3.2, C.iron, 10)); I.add(at(kit.roundedBox(0.6, 0.3, 0.6, 0.06, C.brass), 0, 0, 0));
  const arm = named(kit.group(), 'arm'); arm.position.set(0, GATE_HEIGHT, 0); I.add(arm);
  arm.add(at(kit.box(L, 0.22, 0.12, C.red), L / 2, -0.11, 0));
  for (let i = 1; i < L; i += 1) arm.add(at(kit.box(0.24, 0.24, 0.13, C.cream), i, -0.12, 0));
  const lamp = named(bulb(kit, 0.16, 0xff3b2e), 'lamp'); lamp.material = lamp.material.clone(); lamp.position.set(-0.2, 2.9, 0.15); I.add(lamp);
  eyes(F, I, 'visor', 0, 2.5, 0.16, 0.6); return r.root;
}

// =====================================================================================================================
// 3. Stamp Mill: a giant ore stamp battery; N stamps lift on a cam and drop in pattern order (crushing anything under them)
// =====================================================================================================================
const stampN = (pp) => clamp(Math.round(num(pp?.count, 4)), 1, 8);
class StampMill extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 5 }); const pp = this.props; this.n = stampN(pp); this.gap = 1.4; this.stepT = clamp(num(pp.stepTime, 0.6), 0.15, 5);
    const s = String(pp.order ?? '0123').replace(/[^0-9]/g, ''); this.order = []; for (let i = 0; i < this.n; i++) { const k = s.length ? +s[i % s.length] : i; this.order.push(Number.isFinite(k) ? Math.min(k, this.n - 1) : i); }
    this.noContact = true; this.stompable = false; this.stamps = []; for (let i = 0; i < this.n; i++) this.stamps.push(this.object3D.getObjectByName('st' + i)); this.was = new Array(this.n).fill(0); }
  cycleLen() { return this.period(this.n * this.stepT + 0.6); }
  slotX(i) { return (i - (this.n - 1) / 2) * this.gap; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, k = L / (this.n * this.stepT + 0.6), st = this.stepT * k, c = cmod(T, L), p = this.ctx.player; let warn = 0;
    for (let i = 0; i < this.n; i++) {
      const t0 = this.order[i] * st, u = c - t0; let h = 2.2; // lift height above the deck (0 = slammed)
      if (u >= 0 && u < st * 0.25) h = 2.2 * (1 - (u / (st * 0.25)) ** 2); else if (u >= st * 0.25 && u < st * 0.6) h = 0; else if (u >= st * 0.6 && u < st) h = 2.2 * smooth((u - st * 0.6) / (st * 0.4));
      if (u < 0 && u > -this.warnT) warn = Math.max(warn, 1 + u / this.warnT);
      const s = this.stamps[i]; if (s) { s.position.y = h; s.position.x = this.slotX(i) + (u < 0 && u > -this.warnT ? Math.sin(this.t * 60) * 0.02 : 0); }
      const down = h < 0.15 ? 1 : 0; if (down && !this.was[i]) { const [wx, wz] = LOCAL(this.homeYaw, this.slotX(i) * this.sc, 0); this.fx('poof', _a.set(this.home.x + wx, this.home.y + 0.2, this.home.z + wz), { count: 8, color: 0xd8b880 }); this.sfx('stomp', { pitch: 0.6, volume: 0.5 }); try { this.ctx.camera?.shake?.(0.08, 90); } catch (e) {} }
      this.was[i] = down;
      if (h < 0.9) { const [wx, wz] = LOCAL(this.homeYaw, this.slotX(i) * this.sc, 0), sx = this.home.x + wx, sz = this.home.z + wz; this.crushFoes(this.n * this.gap * this.sc, (e) => Math.hypot(e.pos.x - sx, e.pos.z - sz) < 0.6 * this.sc && Math.abs(e.pos.y - this.home.y) < 1.5); }
      if (h < 0.9 && p) { const [wx, wz] = LOCAL(this.homeYaw, this.slotX(i) * this.sc, 0); if (near(p, this.home.x + wx, this.home.y + 0.4, this.home.z + wz, 0.55 * this.sc)) this.crushHero(_a.set(this.home.x + wx, this.home.y + 2, this.home.z + wz).clone(), ((o) => ({ x: o[0], y: 0, z: o[1] }))(LOCAL(this.homeYaw, 0, p.pos.z - this.home.z >= 0 ? 1 : -1))); }
    }
    this.telegraph(warn);
  }
  onStomp() { this.clangStomp(3); }
}
function buildStampMill(part, kit) {
  const n = stampN(part?.props), w = (n - 1) * 1.4 + 1.6; const { F, r, I } = rig(kit, 5);
  for (const sx of [-1, 1]) { I.add(at(kit.box(0.4, 5, 0.4, C.woodDark), sx * w / 2, 0, -0.5)); I.add(at(kit.box(0.4, 5, 0.4, C.woodDark), sx * w / 2, 0, 0.5)); }
  I.add(at(kit.box(w + 0.6, 0.5, 1.4, C.wood), 0, 4.6, 0)); I.add(at(cylX(kit, 0.12, w, C.iron, 10), 0, 4.2, 0.4));
  for (let i = 0; i < n; i++) { const s = named(kit.group(), 'st' + i); s.position.set((i - (n - 1) / 2) * 1.4, 2.2, 0); I.add(s); s.add(at(kit.cyl(0.08, 0.08, 2.6, C.steel, 8), 0, 0.6, 0)); s.add(kit.cyl(0.55, 0.55, 0.8, C.iron, 14)); s.add(at(kit.cyl(0.58, 0.58, 0.08, C.brass, 14), 0, 0.7, 0)); }
  I.add(at(stack(kit, 0.3, 1.6), w / 2 - 0.3, 5.1, -0.3)); eyes(F, I, 'angry', 0, 4.85, 0.72, 0.9); return r.root;
}

// =====================================================================================================================
// 4. Gyro Buzzard: a rotor-winged buzzard circling over a gap; once a lap it dips to path height at its front point
// =====================================================================================================================
class GyroBuzzard extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8 }); const pp = this.props; this.R = clamp(num(pp.radius, 3), 0.5, 20); this.H = clamp(num(pp.height, 3), 0, 20); this.lap = clamp(num(pp.lap, 4), 0.8, 30); this.rotor = this.object3D.getObjectByName('rotor'); }
  cycleLen() { return this.period(this.lap); }
  clockStep(T, dt) {
    const c = cmod(T, this._cycleLen) / this._cycleLen, a = c * TAU, dc = c > 0.5 ? c - 1 : c; const dip = Math.exp(-((dc / 0.07) ** 2)); // peak at c = 0 (front point, local +Z)
    const lx = Math.sin(a) * this.R, lz = Math.cos(a) * this.R, [wx, wz] = LOCAL(this.homeYaw, lx, lz);
    const [tx, tz] = LOCAL(this.homeYaw, Math.cos(a), -Math.sin(a));
    this.place(this.home.x + wx, this.home.y + this.H * (1 - dip) + 0.2, this.home.z + wz, yawOf(tx, tz), dt, { air: true, turnRate: 20 });
    const pre = (0.86 - c) * this._cycleLen; this.telegraph(pre > 0 && pre < this.warnT ? 1 - pre / Math.max(1e-3, this.warnT) : 0);
  }
  animate(dt) { if (this.rotor) this.rotor.rotation.y += dt * 25; }
}
function buildBuzzard(part, kit) {
  const { F, r, I } = rig(kit, 0.8); I.add(at(kit.blob(0.35, C.black, undefined, 1, 0.9, 1.3), 0, 0.15, 0)); I.add(at(kit.blob(0.2, 0xd88a8a), 0, 0.45, 0.35));
  const bk = kit.cone(0.08, 0.25, C.brass, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.5, 0.58); I.add(bk); I.add(at(kit.cyl(0.03, 0.03, 0.4, C.iron, 6), 0, 0.5, -0.05));
  const rotor = named(kit.group(), 'rotor'); rotor.position.set(0, 0.9, -0.05); I.add(rotor); for (let i = 0; i < 3; i++) rotor.add(at(kit.box(1.4, 0.04, 0.14, C.brass), 0, 0, 0, 0, (i * Math.PI) / 3, 0));
  for (const sx of [-1, 1]) I.add(at(kit.box(0.45, 0.06, 0.3, C.black), sx * 0.42, 0.3, -0.05, 0, 0, sx * 0.3));
  eyes(F, I, 'angry', 0, 0.52, 0.5, 0.4); I.add(at(gauge(kit, 0.12).g, 0, 0.25, 0.42)); return r.root;
}

// =====================================================================================================================
// 5. Mortar Mule: a clockwork mule with a mortar saddle; lobs fuse shells at marked rings in a fixed order
// =====================================================================================================================
const muleN = (pp) => clamp(Math.round(num(pp?.marks, 3)), 1, 8);
class MortarMule extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.8 }); const pp = this.props; this.n = muleN(pp); this.dist = clamp(num(pp.distance, 7), 2, 40); this.gap = clamp(num(pp.spacing, 2.5), 0.5, 20); this.every = clamp(num(pp.every, 1.8), 0.5, 20); this.flight = clamp(num(pp.flight, 1.1), 0.3, 4); this.rad = clamp(num(pp.splash, 1.2), 0.4, 4); this.lastK = null; }
  init() {
    this.marks = []; for (let i = 0; i < this.n; i++) { const [wx, wz] = LOCAL(this.homeYaw, (i - (this.n - 1) / 2) * this.gap, this.dist); const x = this.home.x + wx, z = this.home.z + wz; const y = this.groundY(x, z, this.home.y, 3, 8) ?? this.home.y; this.marks.push(new THREE.Vector3(x, y, z)); }
    const kit = this.ctx.kit; this.rings = []; try { for (const m of this.marks) { const d = decalRing(kit, this.rad, C.rust, 0.45); d.position.set(m.x, m.y + 0.04, m.z); this.addFx(d); this.rings.push(d); } this.shell = ballC(kit, 0.22, C.black); this.shell.add(at(bulb(kit, 0.06, 0xffa040), 0, 0.22, 0)); this.addFx(this.shell); this.shell.visible = false; } catch (e) {}
  }
  cycleLen() { return this.period(this.every * this.n); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const ev = this._cycleLen / this.n, k = Math.floor(T / ev), u = T - k * ev, i = cmod(k, this.n), m = this.marks?.[i]; if (!m) return;
    const fl = Math.min(this.flight, ev * 0.95);
    this.rings?.forEach((r, j) => { if (r.material) r.material.opacity = j === i && u < fl ? 0.45 + 0.4 * (u / fl) : 0.3; });
    if (this.shell) { if (u < fl) { const q = u / fl, s0 = _a.set(this.home.x, this.home.y + 1.8 * this.sc, this.home.z); this.shell.visible = true; this.shell.position.set(s0.x + (m.x - s0.x) * q, s0.y + (m.y - s0.y) * q + 4 * Math.max(2, this.dist * 0.4) * q * (1 - q), s0.z + (m.z - s0.z) * q); } else this.shell.visible = false; }
    if (this.lastK !== null && k !== this.lastK) this.poke(-0.6);
    if (u >= fl && this._boomK !== k) { this._boomK = k; this.fx('fire', _b.copy(m).setY(m.y + 0.3), { count: 12 }); this.fx('smoke', _b, { count: 6 }); this.sfx('explode', { volume: 0.5 }); const p = this.ctx.player; if (p && Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < this.rad + 0.3 && Math.abs(p.pos.y - m.y) < 1.5) this.hurtPlayer(1, 1.4, _b.copy(m)); }
    this.lastK = k; this.telegraph(u > ev - this.warnT ? 1 - (ev - u) / Math.max(1e-3, this.warnT) : 0);
  }
}
function buildMule(part, kit) {
  const { F, r, I } = rig(kit, 1.8); I.add(at(kit.roundedBox(0.8, 0.8, 1.6, 0.25, C.steel), 0, 0.6, 0)); for (const [x, z] of [[-0.3, -0.55], [0.3, -0.55], [-0.3, 0.55], [0.3, 0.55]]) I.add(at(kit.cyl(0.09, 0.09, 0.6, C.iron, 6), x, 0, z));
  I.add(at(kit.roundedBox(0.4, 0.5, 0.6, 0.15, C.steel), 0, 1.15, 0.85)); for (const sx of [-1, 1]) I.add(at(kit.cone(0.08, 0.4, C.steel, 5), sx * 0.15, 1.6, 0.8));
  const mort = cylZ(kit, 0.22, 0.8, C.iron, 12); mort.position.set(0, 1.55, -0.1); mort.rotation.x = -0.8; I.add(mort); I.add(at(kit.roundedBox(0.9, 0.12, 0.8, 0.04, C.leather), 0, 1.38, -0.1));
  eyes(F, I, 'button', 0, 1.38, 1.16, 0.5); return r.root;
}

// =====================================================================================================================
// 6. Spark Swarm: five brass sparks race round a figure-eight. Each spark hurts; a stomp or any hit pops the one it meets
// =====================================================================================================================
class SparkSwarm extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5 }); const pp = this.props; this.n = clamp(Math.round(num(pp.sparks, 5)), 1, 8); this.W = clamp(num(pp.width, 4), 1, 20); this.lapT = clamp(num(pp.lap, 3), 0.5, 20); this.live = new Array(this.n).fill(true); this.noContact = true; this.combat = true; this.sp = []; for (let i = 0; i < 8; i++) this.sp.push(this.object3D.getObjectByName('sp' + i)); this.spot = []; }
  cycleLen() { return this.period(this.lapT); }
  at(T, i, out) { const a = (cmod(T, this._cycleLen) / this._cycleLen + i / this.n) * TAU; const lx = (this.W / 2) * Math.sin(a), lz = (this.W / 4) * Math.sin(2 * a); const [wx, wz] = LOCAL(this.homeYaw, lx, lz); return out.set(this.home.x + wx, this.home.y + 0.7 + 0.15 * Math.sin(a * 3), this.home.z + wz); }
  clockStep(T, dt) {
    const p = this.ctx.player; let lead = -1;
    for (let i = 0; i < 8; i++) { const m = this.sp[i]; if (!m) continue; if (i >= this.n || !this.live[i]) { m.visible = false; continue; } m.visible = true; const w = this.at(T, i, this.spot[i] || (this.spot[i] = new THREE.Vector3())); m.position.set((w.x - this.pos.x) / this.sc, (w.y - this.pos.y) / this.sc, (w.z - this.pos.z) / this.sc); m.rotation.y += dt * 8; if (lead < 0) lead = i;
      if (p && !p.dead && Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < 0.55 && p.pos.y < w.y + 0.3 && p.pos.y > w.y - 1.6) { if ((p.vel?.y ?? 0) < -0.5 && p.pos.y > w.y - 0.2) { this.pop(i); this.bounceUp(4); } else this.hurtPlayer(1, 0.8, w); } }
    if (lead < 0) return; const c = this.spot[lead]; this.place(c.x, c.y - 0.3, c.z, null, dt, { air: true, snap: true });
    for (let i = 0; i < 8; i++) { const m = this.sp[i]; if (m && m.visible) { const w = this.spot[i]; m.position.set((w.x - this.pos.x) / this.sc, (w.y - this.pos.y) / this.sc, (w.z - this.pos.z) / this.sc); } }
  }
  pop(i) { if (!this.live[i]) return; this.live[i] = false; const w = this.spot[i]; if (w) this.fx('sparkle', w, { count: 10, color: C.brass }); this.sfx('pop', { pitch: 1.6 }); try { this.ctx.events?.emit?.('enemyStomped', { entity: this }); } catch (e) {} if (!this.live.slice(0, this.n).some(Boolean)) this.die('poof'); }
  onHit(hit) { if (this.dying || this.dead) return false; let best = -1, bd = Infinity; const hp = hit?.pos || hit?.from?.pos; for (let i = 0; i < this.n; i++) { if (!this.live[i] || !this.spot[i]) continue; const d = hp ? this.spot[i].distanceTo(hp) : i; if (d < bd) { bd = d; best = i; } } if (best >= 0) this.pop(best); return true; }
  onRevive() { this.live.fill(true); }
}
function buildSwarm(part, kit) {
  const { r, I } = rig(kit, 0.5); for (let i = 0; i < 8; i++) { const s = named(kit.group(), 'sp' + i); s.add(cog(kit, 0.16, 0.06, C.brass, 8)); const b = bulb(kit, 0.08, 0xffd36a); b.position.z = 0.05; s.add(b); I.add(s); } return r.root;
}

// =====================================================================================================================
// 7. Vault Tortoise: an iron-safe tortoise on a closed route. Its shell shrugs off everything except a blast or a cart ram,
// which flips it on its back: then any stomp or hit ends it. Rights itself after a while.
// =====================================================================================================================
class VaultTortoise extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1, height: 1.4 }); const pp = this.props; this.v = clamp(num(pp.speed, 1.4), 0.2, 8); this.flipFor = clamp(num(pp.flipTime, 4), 1, 20); this.flipT = 0; this.stompable = false; this.combat = true; this.shellG = this.object3D.getObjectByName('shell'); }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1); this.closed = !!this.path?.closed; }
  cycleLen() { return this.period(this.closed ? this.Lp / this.v : (2 * this.Lp) / this.v); }
  clockStep(T, dt) {
    if (this.flipT > 0) { this.flipT -= dt; this.place(this.pos.x, this.pos.y, this.pos.z, this.yaw, dt, { snap: true }); if (this.flipT <= 0) { this.stompable = false; this.fx('poof', this.center(), { count: 8 }); this.sfx('clang', { pitch: 0.7 }); } return; }
    const k = (this.closed ? this.Lp : 2 * this.Lp) / this._cycleLen, u = cmod(T, this._cycleLen) * k, s = this.closed ? u : pingpong(u, this.Lp), dir = this.closed || u < this.Lp ? 1 : -1;
    const q = this.path.at(s, _a), t = this.path.tangentAt(s, _b); const y = this.groundY(q.x, q.z, this.pos.y, 1, 3) ?? q.y;
    this.place(q.x, y, q.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 6 });
  }
  flip() { this.flipT = this.flipFor; this.stompable = true; this.poke(-1); this.sfx('clang', { pitch: 0.5 }); this.fx('star', this.center(), { count: 8 }); try { this.ctx.camera?.shake?.(0.15, 120); } catch (e) {} }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return false; const k = hit?.kind;
    if (this.flipT > 0) return super.onHit({ ...hit, kind: k === 'stomp' || k === 'pound' ? k : 'crush' }, ctx);
    if (k === 'explosion' || k === 'crush') { this.flip(); return true; }
    this.sfx('clang'); this.fx('sparkle', this.center(), { count: 5, color: C.brass }); this.poke(-0.2); return false;
  }
  onStomp(player, ctx) { if (this.flipT > 0) return super.onStomp(player, ctx); this.clangStomp(3); }
  animate(dt) { const tgt = this.flipT > 0 ? Math.PI : 0; this.rig.spin.rotation.z += (tgt - this.rig.spin.rotation.z) * Math.min(1, dt * 10); if (this.flipT > 0) this.rig.spin.position.y = 1.2 * this.sc; else this.rig.spin.position.y += (0 - this.rig.spin.position.y) * Math.min(1, dt * 10); }
}
function buildTortoise(part, kit) {
  const { F, r, I } = rig(kit, 1.4); const sh = named(kit.group(), 'shell'); I.add(sh);
  sh.add(at(kit.roundedBox(1.8, 1.1, 2, 0.2, C.iron), 0, 0.3, 0)); sh.add(at(kit.roundedBox(1.1, 0.7, 0.06, 0.06, C.steel), 0, 0.5, 1.01)); const dial = gauge(kit, 0.2); dial.g.position.set(0.25, 0.85, 1.05); sh.add(dial.g);
  sh.add(at(kit.box(0.08, 0.36, 0.12, C.brass), -0.4, 0.6, 1.05)); for (const y of [0.35, 1.35]) sh.add(at(kit.box(1.84, 0.06, 2.04, C.brass), 0, y, 0));
  for (const [x, z] of [[-0.75, -0.7], [0.75, -0.7], [-0.75, 0.7], [0.75, 0.7]]) I.add(at(kit.roundedBox(0.35, 0.4, 0.35, 0.12, 0x8a9a6a), x, 0, z));
  I.add(at(kit.blob(0.3, 0x8a9a6a, undefined, 1, 0.8, 1.2), 0, 0.45, 1.2)); eyes(F, I, 'round', 0, 0.62, 1.45, 0.45); return r.root;
}

// =====================================================================================================================
// 8. Bounty Hound: wakes when you come near; barks (locks your spot), lunges to that spot, rests, repeats. Side-step the lunge.
// =====================================================================================================================
class BountyHound extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9 }); const pp = this.props; this.wake = clamp(num(pp.wake, 10), 2, 60); this.lunge = clamp(num(pp.lunge, 9), 2, 30); this.rest = clamp(num(pp.rest, 0.9), 0.1, 10); this.st = 'sleep'; this.stT = 0; this.tgt = new THREE.Vector3(); this.from = new THREE.Vector3(); }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const p = this.ctx.player; this.stT += dt; const bark = Math.max(0.2, this.warnT + 0.2);
    if (this.st === 'sleep') { this.place(this.pos.x, this.pos.y, this.pos.z, this.yaw, dt); if (p && !p.dead && p.pos.distanceTo(this.pos) < this.wake) { this.st = 'bark'; this.stT = 0; this.sfx('blip', { pitch: 0.6 }); } return; }
    if (this.st === 'bark') { if (p) this.place(this.pos.x, this.pos.y, this.pos.z, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z), dt, { turnRate: 12 }); this.telegraph(this.stT / bark); if (this.stT >= bark) { if (!p || p.dead || p.pos.distanceTo(this.pos) > this.wake * 1.6) { this.st = 'home'; this.stT = 0; return; } this.tgt.copy(p.pos); this.from.copy(this.pos); this.st = 'lunge'; this.stT = 0; this.sfx('whoosh', { pitch: 1.2 }); } return; }
    if (this.st === 'lunge') { const D = Math.max(0.1, this.from.distanceTo(this.tgt)), q = Math.min(1, (this.stT * this.lunge) / D); const x = this.from.x + (this.tgt.x - this.from.x) * q, z = this.from.z + (this.tgt.z - this.from.z) * q; const y = this.groundY(x, z, this.pos.y, 1, 3) ?? this.pos.y; this.place(x, y, z, yawOf(this.tgt.x - this.from.x, this.tgt.z - this.from.z), dt, { turnRate: 20 }); if ((this._d = (this._d || 0) - dt) <= 0) { this._d = 0.06; this.fx('poof', this.pos, { count: 1, color: 0xd8b880 }); } if (q >= 1) { this.st = 'rest'; this.stT = 0; } return; }
    if (this.st === 'rest') { this.place(this.pos.x, this.pos.y, this.pos.z, this.yaw, dt); if (this.stT >= this.rest) { this.st = 'bark'; this.stT = 0; this.sfx('blip', { pitch: 0.6 }); } return; }
    if (this.st === 'home') { const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z, d = Math.hypot(dx, dz); if (d < 0.2) { this.st = 'sleep'; return; } const s = Math.min(d, 3 * dt); this.place(this.pos.x + (dx / d) * s, this.pos.y, this.pos.z + (dz / d) * s, yawOf(dx, dz), dt); }
  }
  animate() { const t = this.rig.inner.getObjectByName('tail'); if (t) t.rotation.y = Math.sin(this.t * (this.st === 'lunge' ? 30 : 8)) * 0.5; }
}
function buildHound(part, kit) {
  const { F, r, I } = rig(kit, 0.9); I.add(at(kit.roundedBox(0.5, 0.45, 1.0, 0.15, C.brassDark), 0, 0.3, 0)); for (const [x, z] of [[-0.18, -0.35], [0.18, -0.35], [-0.18, 0.35], [0.18, 0.35]]) I.add(at(kit.cyl(0.06, 0.06, 0.32, C.iron, 6), x, 0, z));
  I.add(at(kit.roundedBox(0.36, 0.34, 0.45, 0.12, C.brass), 0, 0.6, 0.55)); for (const sx of [-1, 1]) I.add(at(kit.roundedBox(0.1, 0.3, 0.16, 0.04, C.leather), sx * 0.2, 0.45, 0.5, 0, 0, sx * 0.3));
  I.add(at(ballC(kit, 0.06, C.black), 0, 0.66, 0.8)); I.add(at(kit.box(0.4, 0.06, 0.5, C.red), 0, 0.5, 0.25)); const tail = named(kit.group(), 'tail'); tail.position.set(0, 0.55, -0.5); tail.add(at(kit.cyl(0.03, 0.03, 0.4, C.iron, 5), 0, 0, 0, -0.6, 0, 0)); I.add(tail);
  I.add(at(hat(kit, 0.6, C.leather), 0, 0.77, 0.5)); eyes(F, I, 'angry', 0, 0.68, 0.78, 0.4); return r.root;
}

// =====================================================================================================================
// 9. Paddle Patroller: a little sternwheel automaton on a route; the paddle wheel in front hurts, its back deck is safe to stomp
// =====================================================================================================================
class PaddlePatroller extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.1 }); this.v = clamp(num(this.props.speed, 2.2), 0.2, 12); this.wheel = this.object3D.getObjectByName('wheel'); }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1); this.closed = !!this.path?.closed; }
  cycleLen() { return this.period(this.closed ? this.Lp / this.v : (2 * this.Lp) / this.v); }
  clockStep(T, dt) {
    const k = (this.closed ? this.Lp : 2 * this.Lp) / this._cycleLen, u = cmod(T, this._cycleLen) * k, s = this.closed ? u : pingpong(u, this.Lp), dir = this.closed || u < this.Lp ? 1 : -1;
    const q = this.path.at(s, _a), t = this.path.tangentAt(s, _b); const y = this.groundY(q.x, q.z, this.pos.y, 1, 3) ?? q.y; this.place(q.x, y, q.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 8 });
    if (!this.closed) { const e = Math.min(s, this.Lp - s) / Math.max(0.1, this.v * this.warnT); this.telegraph(e < 1 ? 1 - e : 0); }
  }
  onTouch(player) { if (this.playerInFront(0.1)) this.hurtPlayer(1); else this.gentlePush(player, 6); }
  animate(dt) { if (this.wheel) this.wheel.rotation.x += dt * this.v * 3; }
}
function buildPaddle(part, kit) {
  const { F, r, I } = rig(kit, 1.1); I.add(at(kit.roundedBox(0.9, 0.5, 1.0, 0.12, C.cream), 0, 0.15, -0.1)); I.add(at(kit.box(0.92, 0.08, 1.02, C.red), 0, 0.6, -0.1));
  I.add(at(stack(kit, 0.12, 0.5), 0, 0.65, -0.3)); const wheel = named(kit.group(), 'wheel'); wheel.position.set(0, 0.4, 0.62); I.add(wheel); const ww = wagonWheel(kit, 0.42, 0.08, C.red, C.brass); wheel.add(ww);
  for (let i = 0; i < 6; i++) wheel.add(at(kit.box(0.7, 0.06, 0.18, C.woodDark), 0, Math.sin((i * TAU) / 6) * 0.42, Math.cos((i * TAU) / 6) * 0.42, (i * TAU) / 6, 0, 0));
  eyes(F, I, 'round', 0, 0.48, 0.42, 0.45); return r.root;
}

// =====================================================================================================================
// 10. Freight Beetle: a giant beetle shuttling a lane with a cargo deck on its back (ride it); its mandibles shove walkers aside
// =====================================================================================================================
class FreightBeetle extends Clockwork {
  onActiveChange(on) { for (const m of this.laneMarks || []) m.visible = on && !this.dead; }
  onDeath() { this.onActiveChange(false); }
  onRevive() { this.onActiveChange(true); }
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 1.9 }); const pp = this.props; this.R = clamp(num(pp.range, 10), 1, 80); this.v = clamp(num(pp.speed, 2), 0.2, 10); this.pause = clamp(num(pp.pause, 1), 0, 10); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; }
  init() {
    this.path = groundLane(this, 0, this.R);
    if (this.ctx.kit) this.laneMarks = [0, 1].map(() => this.addFx(decalRing(this.ctx.kit, 1.2, C.brass, .4)));
  }
  cycleLen() { return this.period((2 * this.R) / this.v + 2 * this.pause); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / ((2 * this.R) / this.v + 2 * this.pause), run = (this.R / this.v) * k, ps = this.pause * k, c = cmod(T, L);
    let s, dir; if (c < run) { s = (c / run) * this.R; dir = 1; } else if (c < run + ps) { s = this.R; dir = 1; } else if (c < 2 * run + ps) { s = this.R * (1 - (c - run - ps) / run); dir = -1; } else { s = 0; dir = -1; }
    markLane(this);
    const q = this.path.at(s, _a), t = this.path.tangentAt(s, _b);
    this.place(q.x, this.groundY(q.x, q.z, q.y, 1, 3) ?? q.y, q.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 2.5 });
    const p = this.ctx.player;
    if (p && !p.dead && !p.mounted && p.pos.y + (p.height ?? 1.6) > this.pos.y && p.pos.y < this.pos.y + 1.4 * this.sc) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const f = Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz, sd = Math.cos(this.yaw) * dx - Math.sin(this.yaw) * dz; if (f > 0.9 * this.sc && f < 2.2 * this.sc && Math.abs(sd) < 1 * this.sc) { const sg = sd >= 0 ? 1 : -1; p.vel.x += Math.cos(this.yaw) * sg * 40 * dt; p.vel.z -= Math.sin(this.yaw) * sg * 40 * dt; } }
  }
  onStomp() {}
  onHit(hit, ctx) { if (hit && (hit.kind === 'explosion' || hit.kind === 'star')) return super.onHit(hit, ctx); this.sfx('clang', { pitch: 0.6 }); this.poke(-0.1); return false; } // structural: only a blast or a power star breaks it
  animate() { const l = this.rig.inner.getObjectByName('legs'); if (l) l.position.y = Math.abs(Math.sin(this.t * 6)) * 0.05; }
}
function buildBeetle(part, kit) {
  const { F, r, I } = rig(kit, 1.9); I.add(at(kit.blob(1.1, 0x2a6a6a, undefined, 1, 0.65, 1.5), 0, 0.2, 0)); I.add(at(kit.box(0.06, 0.6, 3, C.brass), 0, 0.55, 0));
  I.add(at(kit.roundedBox(2.2, 0.2, 2.6, 0.05, C.woodLight), 0, 1.25, -0.1)); for (const sx of [-1, 1]) I.add(at(kit.box(0.08, 0.3, 2.6, C.woodDark), sx * 1.06, 1.45, -0.1));
  I.add(at(barrel(kit, 0.3, 0.7), -0.6, 1.45, -0.7)); I.add(at(kit.roundedBox(0.6, 0.5, 0.6, 0.05, C.wood), 0.5, 1.45, -0.6));
  const legs = named(kit.group(), 'legs'); for (const sx of [-1, 1]) for (const z of [-0.8, 0, 0.8]) legs.add(at(kit.box(0.7, 0.1, 0.1, C.black), sx * 1.1, 0.25, z, 0, 0, sx * -0.5)); I.add(legs);
  I.add(at(kit.blob(0.45, 0x2a6a6a), 0, 0.35, 1.4)); for (const sx of [-1, 1]) I.add(at(kit.cone(0.1, 0.6, C.brass, 6), sx * 0.3, 0.4, 1.85, Math.PI / 2, 0, sx * 0.4));
  eyes(F, I, 'button', 0, 0.75, 1.75, 0.6); return r.root;
}

// =====================================================================================================================
// 11. Spring Jackrabbit: hops between pads ahead of it in pattern order; its spring saddle bounces you high
// =====================================================================================================================
class Jackrabbit extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.8, bounce: 6 }); const pp = this.props; this.n = clamp(Math.round(num(pp.pads, 3)), 2, 9); this.gap = clamp(num(pp.spacing, 3), 0.8, 20); this.hopT = clamp(num(pp.hop, 0.7), 0.2, 4); this.rest = clamp(num(pp.rest, 1), 0.1, 10); this.H = clamp(num(pp.height, 1.6), 0.2, 8);
    const s = String(pp.order ?? '0121').replace(/[^0-9]/g, ''); this.order = []; for (const ch of s || '01') this.order.push(Math.min(+ch, this.n - 1)); if (this.order.length < 2) this.order.push((this.order[0] + 1) % this.n); this.stompable = false; this.contactDamage = 0; }
  init() { this.pads = []; for (let i = 0; i < this.n; i++) { const [wx, wz] = LOCAL(this.homeYaw, 0, i * this.gap); const x = this.home.x + wx, z = this.home.z + wz; this.pads.push(new THREE.Vector3(x, this.groundY(x, z, this.home.y, 2, 6) ?? this.home.y, z)); }
    try { for (const p of this.pads) { const d = decalRing(this.ctx.kit, 0.6, C.sand, 0.5, 0.5); d.position.set(p.x, p.y + 0.03, p.z); this.addFx(d); } } catch (e) {} }
  cycleLen() { return this.period(this.order.length * (this.hopT + this.rest)); }
  clockStep(T, dt) {
    const m = this.order.length, st = this._cycleLen / m, k = Math.floor(cmod(T, this._cycleLen) / st), u = cmod(T, this._cycleLen) - k * st, a = this.pads[this.order[k]], b = this.pads[this.order[(k + 1) % m]]; if (!a || !b) return;
    const rest = (this.rest / (this.hopT + this.rest)) * st;
    if (u < rest) { this.place(a.x, a.y, a.z, yawOf(b.x - a.x, b.z - a.z) || this.yaw, dt, { turnRate: 10 }); this.telegraph(u > rest - this.warnT ? 1 - (rest - u) / Math.max(1e-3, this.warnT) : 0); this._air = false; return; }
    const q = (u - rest) / Math.max(1e-3, st - rest); if (!this._air) { this._air = true; this.sfx('spring', { pitch: 1.5, volume: 0.4 }); }
    this.place(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q + 4 * this.H * q * (1 - q), a.z + (b.z - a.z) * q, yawOf(b.x - a.x, b.z - a.z) || this.yaw, dt, { air: true, turnRate: 10 });
  }
  onStomp() { this.springStomp(); }
  onTouch() {}
  animate() { const s = this.rig.inner.getObjectByName('spring'); if (s) s.scale.y = this._air ? 1.3 : 0.8 + 0.1 * Math.sin(this.t * 10); }
}
function buildRabbit(part, kit) {
  const { F, r, I } = rig(kit, 0.8); I.add(at(kit.blob(0.3, C.sandDark, undefined, 1, 0.9, 1.2), 0, 0.2, 0)); I.add(at(kit.blob(0.2, C.sandDark), 0, 0.5, 0.25));
  for (const sx of [-1, 1]) I.add(at(kit.roundedBox(0.1, 0.5, 0.06, 0.04, C.sandDark), sx * 0.09, 0.75, 0.2, 0, 0, sx * -0.15)); for (const sx of [-1, 1]) I.add(at(kit.cone(0.04, 0.2, C.brass, 5), sx * 0.12, 0.95, 0.12, -0.4, 0, sx * 0.4));
  const spring = named(kit.group(), 'spring'); spring.position.y = 0.45; for (let i = 0; i < 4; i++) { const t = kit.cyl(0.12, 0.12, 0.03, C.steel, 12); t.position.y = i * 0.06; spring.add(t); } I.add(spring);
  I.add(at(kit.roundedBox(0.4, 0.08, 0.3, 0.04, C.leather), 0, 0.7, -0.05)); eyes(F, I, 'round', 0, 0.58, 0.42, 0.35); return r.root;
}

// =====================================================================================================================
// 12. Steam Kettle: a giant kettle builds pressure (lid rattles), then a low steam ring rolls outward: jump it like a rope
// =====================================================================================================================
class SteamKettle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 2.6 }); const pp = this.props; this.R = clamp(num(pp.radius, 7), 2, 30); this.build = clamp(num(pp.build, 1.6), 0.3, 20); this.roll = clamp(num(pp.roll, 1.4), 0.3, 10); this.noContact = true; this.stompable = false; this.lid = this.object3D.getObjectByName('lid'); }
  init() {
    const ring = opacity => {
      const mat = new THREE.MeshBasicMaterial({ color: C.steam, transparent: true, opacity, depthWrite: false });
      const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      m.visible = false; m.renderOrder = 2; m.userData.ownMat = true; return this.addFx(m);
    };
    this.ring = ring(0.8); this.guide = ring(0.18);
  }
  onActiveChange(on) {
    this._stationPose = null;
    if (!on) for (const m of this.extras) m.visible = false;
  }
  onDeath() { this.onActiveChange(false); this._fired = false; }
  cycleLen() { return this.period(this.build + this.roll); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, k = L / (this.build + this.roll), b = this.build * k, c = cmod(T, L);
    const changed = stationChanged(this);
    if (changed) drawPulse(this, startPulse(this, this.R), this.guide, null, this.R);
    if (c < b) { const w = c / b; if (this.lid) { this.lid.position.y = 2.25 + (w > 0.6 ? Math.abs(Math.sin(this.t * 40)) * 0.08 : 0); } if (this.ring) this.ring.visible = false; this.telegraph(w > 0.6 ? (w - 0.6) / 0.4 : 0); this._fired = false; return; }
    this.telegraph(0);
    const q = (c - b) / (L - b), r = 1.2 * this.sc + (this.R - 1.2 * this.sc) * q;
    if (!this._fired) {
      this._fired = true; this.wave = startPulse(this, r);
      this.sfx('whistle', { pitch: 0.7, volume: 0.6 });
      this.fx('poof', _a.set(this.home.x, this.home.y + 2.6 * this.sc, this.home.z), { count: 12, color: 0xffffff });
    } else if (changed || (this.wave.orbit?.rays && r < this.wave.r)) {
      // Surface rays advance outwards. A reversed clock retraces from
      // the source, keeping the once-per-pulse contact latch.
      const hit = this.wave.hit; this.wave = startPulse(this, r); this.wave.hit = hit;
    }
    const p = this.ctx.player;
    if (drawPulse(this, this.wave, this.ring, p?.dead ? null : p, r))
      this.hurtPlayer(1, 1.2, _a.set(this.home.x, p.pos.y, this.home.z));
    this.ring.material.opacity = 0.8 * (1 - q * 0.6);
  }
  onStomp() { this.clangStomp(4); }
}
function buildKettle(part, kit) {
  const { F, r, I } = rig(kit, 2.6); I.add(at(kit.cyl(1.0, 1.25, 1.9, C.steel, 20), 0, 0.1, 0)); I.add(at(kit.cyl(1.27, 1.27, 0.12, C.brass, 20), 0, 0.1, 0)); I.add(at(kit.cyl(1.02, 1.02, 0.12, C.brass, 20), 0, 1.95, 0));
  const lid = named(kit.group(), 'lid'); lid.position.y = 2.25; lid.add(at(kit.cyl(0.6, 0.95, 0.3, C.steel, 18), 0, -0.25, 0)); lid.add(at(ballC(kit, 0.15, C.black), 0, 0.15, 0)); I.add(lid);
  const sp = kit.cyl(0.12, 0.25, 1.2, C.steel, 10); sp.position.set(0, 1.0, 1.1); sp.rotation.x = 0.9; I.add(sp); const hd = kit.torus(0.8, 0.07, C.black); hd.position.set(0, 2.2, 0); hd.rotation.y = Math.PI / 2; I.add(hd);
  const ga = gauge(kit, 0.25); ga.g.position.set(-0.6, 1.2, 0.95); I.add(ga.g); eyes(F, I, 'angry', 0.3, 1.25, 1.12, 0.7); return r.root;
}

// ------------------------------------------------------------------ defs
export const ROSTER = [
  ['gulch_cw_rail_rattler', 'shuttle along the rail network', 'tiny', 'floor hazard'],
  ['gulch_cw_signal_arm', 'semaphore arm duty cycle', 'normal', 'timing gate'],
  ['gulch_cw_stamp_mill', 'stamps drop in pattern order', 'giant', 'ceiling crusher'],
  ['gulch_cw_gyro_buzzard', 'circle with a dip', 'normal', 'gap guard'],
  ['gulch_cw_mortar_mule', 'lob at marked rings in order', 'large', 'projectile lobber'],
  ['gulch_cw_spark_swarm', 'figure-eight chase', 'tiny', 'swarm'],
  ['gulch_cw_vault_tortoise', 'closed route inside a shell', 'large', 'shield'],
  ['gulch_cw_bounty_hound', 'bark, lock, lunge, rest', 'normal', 'chaser'],
  ['gulch_cw_paddle_patroller', 'route follower, front hazard', 'normal', 'escort / patrol'],
  ['gulch_cw_freight_beetle', 'lane shuttle with pauses', 'giant', 'platform you ride'],
  ['gulch_cw_spring_jackrabbit', 'pad-to-pad hop arcs', 'tiny', 'stepping stone'],
  ['gulch_cw_steam_kettle', 'expanding ring pulse', 'large', 'area denial'],
];
export const CLOCKWORK = [
  cw({ id: 'gulch_cw_rail_rattler', label: 'Rail Rattler', touch: 'SH', sizeClass: 'tiny', role: 'floor hazard', size: [0.8, 0.5, 0.9], tags: ['rail', 'beetle', 'sparks', 'track'],
    description: 'A tin beetle that scuttles along the rails it sits on, hopping from piece to piece like a minecart, then scuttles back. Put it on a rail line to make the track itself dangerous.',
    props: { range: CN('Run length (m)', 12, 1, 120, 0.5, 'How far along the rails it runs before turning back'), speed: CN('Speed (m/s)', 4, 0.5, 20, 0.25, 'Running speed') },
    buildMesh: buildRattler, create: (part, ctx) => new RailRattler(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 12)) }),
  cw({ id: 'gulch_cw_signal_arm', label: 'Signal Arm', touch: 'X', structural: true, sizeClass: 'normal', role: 'timing gate', size: [1, 3.2, 1], scaleMode: 'none', tags: ['semaphore', 'signal', 'rail', 'gate', 'barrier'],
    description: 'A railway semaphore with a long striped arm. While its lamp is green the arm points up (pass); then it drops level across the path at hip height and shoves anyone in the way. Its arm points along local +X.',
    props: { reach: CN('Arm length (m)', 4, 1, 16, 0.5, 'How far across the path the arm reaches'), open: CN('Open (s)', 2, 0.3, 20, 0.1, 'Seconds the arm stays up'), closed: CN('Closed (s)', 1.5, 0.3, 20, 0.1, 'Seconds the arm stays down') },
    buildMesh: buildSignal, create: (part, ctx) => new SignalArm(part, ctx), editorGizmo: (part) => gLine([[0, GATE_HEIGHT, 0], [num(part.props?.reach, 4), GATE_HEIGHT, 0]], 0xff6b6b) }),
  cw({ id: 'gulch_cw_stamp_mill', label: 'Stamp Mill', touch: 'X', structural: true, sizeClass: 'giant', role: 'ceiling crusher', tier: 2, size: [7, 5.2, 1.6], scaleMode: 'none', tags: ['stamps', 'crusher', 'mine', 'press', 'sequence'],
    description: 'A towering ore-stamp battery: heavy iron stamps lift on a cam and slam down one by one in the order you set. Read the rhythm and dash under each stamp as it rises.',
    props: { count: CN('Stamps', 4, 1, 8, 1, 'How many stamps side by side (1.4 m apart, along X)'), order: CT('Order', '0123', 'Digits: the slot of each stamp in the drop sequence (equal digits drop together)'), stepTime: CN('Step (s)', 0.6, 0.15, 5, 0.05, 'Time between stamps') },
    buildMesh: buildStampMill, create: (part, ctx) => new StampMill(part, ctx) }),
  cw({ id: 'gulch_cw_gyro_buzzard', label: 'Gyro Buzzard', touch: 'S', sizeClass: 'normal', role: 'gap guard', size: [1.4, 1.2, 1.2], scaleMode: 'none', tags: ['bird', 'flying', 'rotor', 'gap', 'dive'],
    description: 'A rotor-winged clockwork buzzard circling over a gap (place it at the centre). Once every lap it swoops down to the height of its circle centre at its front point: cross while it is behind you.',
    props: { radius: CN('Circle radius (m)', 3, 0.5, 20, 0.25, 'Radius of its circle'), height: CN('Height (m)', 3, 0, 20, 0.25, 'Cruising height above the part'), lap: CN('Lap (s)', 4, 0.8, 30, 0.1, 'Seconds per lap') },
    buildMesh: buildBuzzard, create: (part, ctx) => new GyroBuzzard(part, ctx),
    editorGizmo: (part) => { const R = num(part.props?.radius, 3), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, num(part.props?.height, 3), Math.cos(a) * R]); } return gLine(pts); } }),
  cw({ id: 'gulch_cw_mortar_mule', label: 'Mortar Mule', touch: 'S', sizeClass: 'large', role: 'lobber', size: [1, 2, 2], scaleMode: 'none', tags: ['mule', 'mortar', 'shell', 'artillery', 'marks'],
    description: 'A clockwork mule with a mortar saddle. It lobs fuse shells at marked rings ahead of it in a fixed order (the ring brightens as its shell flies). Get past the rings and stomp it.',
    props: { marks: CN('Target rings', 3, 1, 8, 1, 'How many rings it aims at'), distance: CN('Distance (m)', 7, 2, 40, 0.5, 'How far ahead the rings are'), spacing: CN('Ring spacing (m)', 2.5, 0.5, 20, 0.25, 'Side-to-side spacing'), every: CN('Shot every (s)', 1.8, 0.5, 20, 0.1, 'Seconds between shots'), flight: CN('Flight (s)', 1.1, 0.3, 4, 0.1, 'Seconds a shell is in the air'), splash: CN('Splash radius (m)', 1.2, 0.4, 4, 0.1, 'Size of each ring') },
    buildMesh: buildMule, create: (part, ctx) => new MortarMule(part, ctx),
    editorGizmo: (part) => { const n = muleN(part.props), d = num(part.props?.distance, 7), g = num(part.props?.spacing, 2.5), L = []; for (let i = 0; i < n; i++) L.push(gLine([[0, 1.8, 0], [(i - (n - 1) / 2) * g, 0.1, d]], 0xff6b6b)); return gGroup(...L); } }),
  cw({ id: 'gulch_cw_spark_swarm', label: 'Spark Swarm', touch: 'SH', sizeClass: 'tiny', role: 'swarm', size: [4, 1, 2], scaleMode: 'none', tags: ['swarm', 'sparks', 'cogs', 'figure eight'],
    description: 'Five tiny brass cog-sparks chasing each other round a figure-eight. Each spark stings; land on one or hit it to pop it. Pop them all and the swarm is done.',
    props: { sparks: CN('Sparks', 5, 1, 8, 1, 'How many sparks'), width: CN('Width (m)', 4, 1, 20, 0.25, 'Width of the figure-eight (along X)'), lap: CN('Lap (s)', 3, 0.5, 20, 0.1, 'Seconds per lap') },
    buildMesh: buildSwarm, create: (part, ctx) => new SparkSwarm(part, ctx),
    editorGizmo: (part) => { const W = num(part.props?.width, 4), pts = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU; pts.push([(W / 2) * Math.sin(a), 0.7, (W / 4) * Math.sin(2 * a)]); } return gLine(pts, 0xffd36a); } }),
  cw({ id: 'gulch_cw_vault_tortoise', label: 'Vault Tortoise', touch: 'S', sizeClass: 'large', role: 'shield', size: [1.9, 1.5, 2.6], scaleMode: 'none', tags: ['tortoise', 'safe', 'armor', 'shield', 'trick', 'dynamite'],
    description: 'A tortoise whose shell is a locked iron safe. Bullets, blades and stomps clang off. Blast it (dynamite, a keg) or ram it with a minecart and it flips on its back, legs waving: then any stomp or hit cracks it. It rights itself after a few seconds.',
    props: { ...ROUTE_PROPS(8), shape: { ...ROUTE_PROPS(8).shape, default: 'loop' }, speed: CN('Speed (m/s)', 1.4, 0.2, 8, 0.1, 'Walking speed'), flipTime: CN('Flipped for (s)', 4, 1, 20, 0.5, 'How long it stays on its back') },
    buildMesh: buildTortoise, create: (part, ctx) => new VaultTortoise(part, ctx) }),
  cw({ id: 'gulch_cw_bounty_hound', label: 'Bounty Hound', touch: 'SH', noSync: true, sizeClass: 'normal', role: 'chaser', size: [0.7, 1, 1.2], tags: ['dog', 'hound', 'lunge', 'chaser'],
    description: 'A brass bloodhound in a little hat. When you come near it barks (and locks the spot you stand on), lunges straight there, rests, and barks again. Keep moving and it always lands where you were.',
    props: { wake: CN('Wakes at (m)', 10, 2, 60, 1, 'It starts hunting when you come this close'), lunge: CN('Lunge speed (m/s)', 9, 2, 30, 0.5, 'Speed of each lunge'), rest: CN('Rest (s)', 0.9, 0.1, 10, 0.1, 'Pause after each lunge') },
    buildMesh: buildHound, create: (part, ctx) => new BountyHound(part, ctx) }),
  cw({ id: 'gulch_cw_paddle_patroller', label: 'Paddle Patroller', touch: 'SH', sizeClass: 'normal', role: 'escort / patrol', size: [1, 1.2, 1.4], tags: ['patrol', 'paddle', 'route', 'boat'],
    description: 'A sternwheel automaton that patrols its route without stopping. The spinning paddle wheel in front hurts; brush its back and it only nudges you, and a stomp on its deck stops it for good.',
    props: { ...ROUTE_PROPS(10), speed: CN('Speed (m/s)', 2.2, 0.2, 12, 0.1, 'Patrol speed') },
    buildMesh: buildPaddle, create: (part, ctx) => new PaddlePatroller(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 10)) }),
  cw({ id: 'gulch_cw_freight_beetle', label: 'Freight Beetle', touch: 'PX', structural: true, sizeClass: 'giant', role: 'platform you ride', tier: 2, size: [2.4, 2, 4], scaleMode: 'none', tags: ['beetle', 'platform', 'ride', 'cargo', 'carry'],
    description: 'A giant clockwork beetle hauling a flat cargo deck between two brass marks. Hop on its deck and ride it across; its mandibles shove walkers aside and nothing hurts it.',
    props: { range: CN('Lane length (m)', 10, 1, 80, 0.5, 'Distance between its two marks'), speed: CN('Speed (m/s)', 2, 0.2, 10, 0.1, 'Walking speed'), pause: CN('Pause at marks (s)', 1, 0, 10, 0.1, 'Rest at each mark') },
    colliders: () => [boxCollider(2.2, 0.35, 2.6, [0, 1.1, -0.1])],
    buildMesh: buildBeetle, create: (part, ctx) => new FreightBeetle(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 10), 0xffd36a) }),
  cw({ id: 'gulch_cw_spring_jackrabbit', label: 'Spring Jackrabbit', touch: 'BX', structural: true, bounce: 6, sizeClass: 'tiny', role: 'stepping stone', size: [0.8, 1, 0.9], tags: ['rabbit', 'spring', 'bounce', 'hop', 'pads'],
    description: 'A jackrabbit on a spring saddle that hops between sandy pads ahead of it in the order you set. Land on its saddle for a big spring: time it to reach high ledges.',
    props: { pads: CN('Pads', 3, 2, 9, 1, 'How many pads in a line ahead of the part'), spacing: CN('Pad spacing (m)', 3, 0.8, 20, 0.25, 'Distance between pads'), order: CT('Order', '0121', 'Pad digits in hopping order (0 = the part spot)'), hop: CN('Hop (s)', 0.7, 0.2, 4, 0.05, 'Seconds in the air'), rest: CN('Rest (s)', 1, 0.1, 10, 0.1, 'Seconds on each pad'), height: CN('Hop height (m)', 1.6, 0.2, 8, 0.1, 'Height of each hop') },
    buildMesh: buildRabbit, create: (part, ctx) => new Jackrabbit(part, ctx), editorGizmo: (part) => fwdLine((clamp(Math.round(num(part.props?.pads, 3)), 2, 9) - 1) * num(part.props?.spacing, 3), 0xe2b27a) }),
  cw({ id: 'gulch_cw_steam_kettle', label: 'Steam Kettle', touch: 'X', structural: true, sizeClass: 'large', role: 'area denial', size: [2.6, 2.6, 2.6], scaleMode: 'none', tags: ['kettle', 'steam', 'ring', 'pulse', 'jump rope'],
    description: 'A giant clockwork kettle. Its lid rattles as the pressure builds, then it whistles and a low ring of scalding steam rolls outward across the floor. Jump the ring like a skipping rope.',
    props: { radius: CN('Ring reach (m)', 7, 2, 30, 0.5, 'How far the steam ring rolls'), build: CN('Build-up (s)', 1.6, 0.3, 20, 0.1, 'Quiet time while pressure builds'), roll: CN('Roll time (s)', 1.4, 0.3, 10, 0.1, 'Time the ring takes to roll out') },
    buildMesh: buildKettle, create: (part, ctx) => new SteamKettle(part, ctx),
    editorGizmo: (part) => { const R = num(part.props?.radius, 7), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, 0.1, Math.cos(a) * R]); } return gLine(pts, 0xffffff); } }),
];
