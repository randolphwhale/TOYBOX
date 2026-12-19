// tide Wave 4B: twelve CLOCKWORK obstacle-course foes for above, on and under the water (docs/V3_WAVE4.md user directive,
// franchises_A.md 4.3). Original designs. Every one extends the shared Clockwork base (src/parts/enemies_more.js): kinematic, no
// dice, its pose a pure function of the behaviour clock T = ctx.time (+ phase), so a retry, a replay or any frame rate plays the
// same; rules motionStop / Start / Reverse / setSpeed drive the clock and Timing 'beat' locks a cycle to the level music.
// They ignore gravity, so they work the same in air and in water: hang a Shoal Wheel in a sea, run a Reef Ray under the surface.
//
// Roster (pattern x size x course role; no two share both pattern and role; X = structural, def.structural = true):
// | Enemy           | Movement pattern                                         | Size   | Course role                | Touch |
// |-----------------|----------------------------------------------------------|--------|----------------------------|-------|
// | Shoal Wheel     | ring of fish orbiting a point, gaps in the ring          | tiny   | swarm (read the gaps)      | H X   |
// | Urchin Roller   | rolls a route on the floor, pauses at the ends           | tiny   | floor hazard               | H X   |
// | Clam Row        | clams open / shut in a travelling wave                   | tiny   | stepping stone (bounce)    | B X   |
// | Bobber Mine     | bobs straight up and down on its chain                   | normal | gap guard                  | H     |
// | Moray Gate      | eel lunges across a corridor from a wall hole on a beat  | normal | timing gate                | H X   |
// | Rigging Monkey  | climbs up and down a rope line, pausing at the yard      | normal | escort / patrol (vertical) | S     |
// | Puffer Buoy     | bobs on the swell; puffs up spiky on a duty cycle        | normal | shield / needs a trick     | S H   |
// | Reef Ray        | glides a closed route, banking on the turns              | large  | platform you ride          | P X   |
// | Anchor Drop     | anchor drops from a davit, rests, winches back up        | large  | ceiling crusher            | H X   |
// | Cannon Crew     | load / aim / fire cycle at marked rings, fixed order     | large  | projectile lobber          | S     |
// | Wake Shark      | swims EXACTLY your path a few seconds behind you         | large  | chaser                     | S H   |
// | Bellows Jelly   | giant jelly drifting a lane, stinging rim on a pulse      | giant  | area denial                | H X   |
import * as THREE from 'three';
import { roundContact } from '../../parts/clockworkContacts.js';
import { Clockwork, routePath, CWD, ROUTE_PROPS } from '../../parts/enemies_more.js';
import { pingpong } from '../../systems/behaviors.js';
import { yawOf } from '../../parts/enemies_base.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { T, C, ball, anchor, cannonBarrel, keg, rope, shellFan, bandana } from './models.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const named = (o, n) => { o.name = n; return o; };
const glow = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
const near = (p, x, y, z, r, h = 1.7) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.3 && y < p.pos.y + h;
function decalRing(kit, r, color, opacity = 0.5, inner = 0.72) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * inner, r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false }));
  m.renderOrder = 2; m.castShadow = false; return m;
}
function gLine(pts, color = 0x7ff5e8, closed = false) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
}
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const fwdLine = (len, color) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);
const circle = (R, y = 0.1, color = 0x7ff5e8) => { const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, y, Math.cos(a) * R]); } return gLine(pts, color); };
const CN = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CT = (label, d, tip) => ({ type: 'text', label, default: d, tip });
// shared def factory: the W4-INT clockwork contract (CWD) + tide tags, sizeClass / role, structural flag for X-only foes
const cw = (o) => { const d = CWD({ tier: 1, ...o, tags: ['tide', 'sea', o.sizeClass, o.role, ...(o.tags || [])] }); d.franchise = 'tide'; if (o.structural) d.structural = true; return d; };

// =====================================================================================================================
// 1. Shoal Wheel: a ring of small fish orbiting its centre. Some slots are empty: swim (or jump) through a gap.
// =====================================================================================================================
const shoalCount = (pp) => clamp(Math.round(num(pp?.count, 10)), 3, 24);
const gapSet = (pp, n) => { const s = String(pp?.gaps ?? '0,1').split(/[ ,]+/).map((x) => Math.round(+x)).filter((x) => Number.isFinite(x) && x >= 0 && x < n); return new Set(s); };
class ShoalWheel extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 0.6 }); const pp = this.props;
    this.n = shoalCount(pp); this.R = clamp(num(pp.radius, 3), 0.8, 20); this.spin = clamp(num(pp.spin, 4), 0.5, 60); this.fig8 = pp.figure === true || pp.figure === 'true';
    this.gaps = gapSet(pp, this.n); this.noContact = true; this.stompable = false; this.diveable = false;
    this.fish = []; for (let i = 0; i < this.n; i++) this.fish.push(this.object3D.getObjectByName('f' + i));
  }
  cycleLen() { return this.period(this.spin); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const u = cmod(T, this._cycleLen) / this._cycleLen, p = this.ctx.player, s = this.sc;
    for (let i = 0; i < this.n; i++) {
      const f = this.fish[i]; if (!f) continue; const a = (i / this.n + u) * TAU;
      const lx = Math.sin(a) * this.R, lz = Math.cos(a) * this.R * (this.fig8 ? Math.sin(a) : 1), ly = this.fig8 ? 0 : Math.sin(a * 3) * 0.15;
      f.position.set(lx / s, (0.3 + ly) / s, lz / s); f.rotation.y = a + Math.PI / 2;
      if (this.gaps.has(i) || !p) continue;
      const [wx, wz] = LOCAL(this.homeYaw, lx, lz);
      const at = _a.set(this.home.x + wx, this.home.y + 0.3 + ly, this.home.z + wz);
      if (roundContact(this.ctx, p, at, 0.35 * s)) this.hurtPlayer(1, 0.8, at);
    }
  }
  onStomp() { this.clangStomp(2); }
}
function buildShoal(part, kit) {
  const pp = part?.props || {}; const n = shoalCount(pp), gaps = gapSet(pp, n);
  const r = T(kit).rigBase(0.6); const I = r.inner;
  const core = ball(kit, 0.12, glow(kit, 0x7ff5e8, 0.6)); core.position.y = 0.24; I.add(core);
  for (let i = 0; i < n; i++) {
    const g = named(kit.group(), 'f' + i); I.add(g); if (gaps.has(i)) continue;
    const c = i % 3 === 0 ? C.coral2 : i % 3 === 1 ? 0x3ac8e8 : 0xffd84a;
    g.add(at(kit.blob(0.16, c, undefined, 0.7, 0.9, 1.6), 0, -0.14, 0));
    g.add(at(kit.cone(0.13, 0.22, c, 4), 0, 0, -0.34, -Math.PI / 2, 0, 0));
    const e = ball(kit, 0.04, 0x15152a); e.position.set(0.08, 0.02, 0.16); g.add(e); const e2 = e.clone(); e2.position.x = -0.08; g.add(e2);
  }
  return r.root;
}

// =====================================================================================================================
// 2. Urchin Roller: a spiny urchin that rolls its route along the floor (following the ground), resting at each end.
// =====================================================================================================================
class UrchinRoller extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 0.9 }); const pp = this.props;
    this.v = clamp(num(pp.speed, 3), 0.2, 20); this.rest = clamp(num(pp.pause, 0.6), 0, 10); this.stompable = false; this.contactDamage = 1; this.diveable = false;
    this.ballN = this.object3D.getObjectByName('ball');
  }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1); this.closed = !!this.path?.closed; }
  cycleLen() { return this.period(this.closed ? this.Lp / this.v + this.rest : 2 * (this.Lp / this.v + this.rest)); }
  clockStep(T, dt) {
    const k = this._cycleLen / (this.closed ? this.Lp / this.v + this.rest : 2 * (this.Lp / this.v + this.rest)), c = cmod(T, this._cycleLen) / k;
    let s;
    if (this.closed) s = Math.min(this.Lp, c * this.v);
    else { const leg = this.Lp / this.v + this.rest, w = c % leg, out = c < leg; const m = Math.min(this.Lp, w * this.v); s = out ? m : this.Lp - m; }
    const q = this.path.at(s, this._q || (this._q = {})); const y = this.groundY(q.x, q.z, this.pos.y, 1.2, 3) ?? q.y;
    const tg = this.path.tangentAt(s, this._tg || (this._tg = {})); const yaw = Math.hypot(tg.x, tg.z) > 1e-4 ? yawOf(tg.x, tg.z) : this.yaw;
    const moved = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
    this.place(q.x, y, q.z, yaw, dt, { turnRate: 12 }); this.roll = (this.roll || 0) + moved / 0.45;
    const resting = moved < 1e-4; this.telegraph(resting ? 0.4 : 0);
  }
  onStomp() { this.clangStomp(3); this.hurtPlayer(1, 1); }
  animate() { if (this.ballN) this.ballN.rotation.x = this.roll || 0; this.rig.spin.rotation.z = 0; }
}
function buildUrchin(part, kit) {
  const r = T(kit).rigBase(0.9); const g = named(kit.group(), 'ball'); g.position.y = 0.45; r.inner.add(g);
  g.add(at(ball(kit, 0.36, C.purple), 0, -0.36, 0));
  for (let i = 0; i < 26; i++) { const h = 1 - (2 * (i + 0.5)) / 26, rr = Math.sqrt(1 - h * h), a = i * 2.399; const sp = kit.cone(0.05, 0.36, i % 4 ? 0x5a3a8a : 0xffd1f0, 5); sp.position.set(Math.cos(a) * rr * 0.3, h * 0.3 - 0.18 * 0, Math.sin(a) * rr * 0.3); sp.lookAt(Math.cos(a) * rr * 2, h * 2, Math.sin(a) * rr * 2); sp.rotateX(Math.PI / 2); g.add(sp); }
  const eyes = T(kit).eyes('angry'); eyes.scale.setScalar(0.55); eyes.position.set(0, 0.08, 0.33); g.add(eyes);
  return r.root;
}

// =====================================================================================================================
// 3. Clam Row: clams in a line open and shut in a travelling wave. An OPEN clam springs you up; a SHUTTING clam bites.
// =====================================================================================================================
const clamN = (pp) => clamp(Math.round(num(pp?.count, 4)), 1, 12);
class ClamRow extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 0.6, bounce: 6 }); const pp = this.props;
    this.n = clamN(pp); this.gap = clamp(num(pp.spacing, 2.2), 0.8, 12); this.open = clamp(num(pp.open, 1.6), 0.2, 20); this.shut = clamp(num(pp.shut, 1.2), 0.2, 20); this.wave = clamp(num(pp.wave, 0.5), 0, 5);
    this.noContact = true; this.stompable = false; this.diveable = false; this.lids = []; for (let i = 0; i < this.n; i++) this.lids.push(this.object3D.getObjectByName('lid' + i));
    this.state = new Array(this.n).fill(-1); this._cd = 0;
  }
  cycleLen() { return this.period(this.open + this.shut); }
  clamXZ(i) { const [wx, wz] = LOCAL(this.homeYaw, 0, i * this.gap); return [this.home.x + wx, this.home.z + wz]; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, k = L / (this.open + this.shut), p = this.ctx.player; let warnAny = 0; this._cd -= dt;
    for (let i = 0; i < this.n; i++) {
      const c = cmod(T - i * this.wave * k, L), openT = this.open * k; let ang, st;
      if (c < 0.25 * k) { ang = smooth(c / (0.25 * k)); st = 1; } else if (c < openT) { ang = 1; st = 1; } else if (c < openT + 0.15 * k) { ang = 1 - smooth((c - openT) / (0.15 * k)); st = 2; } else { ang = 0; st = 0; }
      if (st === 1 && c > openT - this.warnT) warnAny = Math.max(warnAny, 1 - (openT - c) / Math.max(1e-3, this.warnT));
      const lid = this.lids[i]; if (lid) lid.rotation.x = -ang * 1.1;
      if (st !== this.state[i]) { if (st === 2) this.sfx('chomp', { pitch: 1.3, volume: 0.4 }); this.state[i] = st; }
      if (!p) continue; const [x, z] = this.clamXZ(i), top = this.home.y + 0.45 * this.sc;
      if (!near(p, x, top, z, 0.55 * this.sc, 1)) continue;
      if (st === 1 && p.vel && p.vel.y <= 0.5 && this._cd <= 0 && p.pos.y > top - 0.4) { this._cd = 0.3; this.springStomp(this.bounceH); this.fx('bubble', _a.set(x, top, z), { count: 6 }); }
      else if (st === 2) this.hurtPlayer(1, 1, _a.set(x, top, z));
    }
    this.telegraph(warnAny);
  }
  onStomp() {}
}
function buildClams(part, kit) {
  const pp = part?.props || {}; const n = clamN(pp), gap = clamp(num(pp.spacing, 2.2), 0.8, 12);
  const r = T(kit).rigBase(0.6); const I = r.inner;
  for (let i = 0; i < n; i++) {
    const g = kit.group(); g.position.z = i * gap; I.add(g);
    g.add(at(kit.blob(0.55, C.shell, undefined, 1, 0.4, 0.85), 0, 0, 0));
    const pearl = ball(kit, 0.14, glow(kit, C.pearl, 0.35)); pearl.position.set(0, 0.2, 0.05); g.add(pearl);
    const hinge = named(kit.group(), 'lid' + i); hinge.position.set(0, 0.3, -0.42); g.add(hinge);
    const lid = kit.blob(0.55, 0xff9fb8, undefined, 1, 0.35, 0.85); lid.position.set(0, -0.05, 0.42); hinge.add(lid);
    for (let k = -2; k <= 2; k++) { const rib = kit.box(0.04, 0.05, 0.8, 0xffc8d4); rib.position.set(k * 0.18, 0.14, 0.42); rib.rotation.y = k * 0.18; hinge.add(rib); }
  }
  return r.root;
}

// =====================================================================================================================
// 4. Bobber Mine: a spiked sea mine on a chain bobbing straight up and down (chain length = range). Guards a gap or a shaft.
//    Any hit from range sets it off (it comes back after its respawn time).
// =====================================================================================================================
class BobberMine extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 1.1 }); const pp = this.props;
    this.range = clamp(num(pp.range, 3), 0.2, 30); this.per = clamp(num(pp.period, 3), 0.4, 60); this.stompable = false; this.contactDamage = 1; this.diveable = false;
    this.combat = true; this.chain = this.object3D.getObjectByName('chain'); this.hp = 1;
  }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    const u = cmod(T, this._cycleLen) / this._cycleLen, h = (1 - Math.cos(u * TAU)) * 0.5 * this.range;
    this.place(this.home.x, this.home.y + h, this.home.z, this.homeYaw, dt, { air: true });
    if (this.chain) { this.chain.scale.y = Math.max(0.05, (h + 0.2) / 0.2); this.chain.position.y = -h / this.sc; }
    this.telegraph(u > 0.45 && u < 0.5 ? (u - 0.45) / 0.05 : 0);
  }
  onTouch() { this.hurtPlayer(1, 1.4); this.blow(); }
  onStomp() { this.hurtPlayer(1, 1.4); this.blow(); }
  onHit(hit, ctx) { if (this.dying || this.dead) return; this.blow(); return true; }
  blow() { if (this.dying || this.dead) return; this.fx('explosion', this.center(), { count: 18 }); this.sfx('explode', { volume: 0.6 }); this.die('poof', { kind: 'explosion' }); }
}
function buildBobber(part, kit) {
  const r = T(kit).rigBase(1.1); const I = r.inner;
  const chain = named(kit.group(), 'chain'); I.add(chain); chain.add(at(kit.cyl(0.04, 0.04, 0.2, C.ironDark, 6), 0, 0, 0));
  const body = ball(kit, 0.42, C.iron); body.position.y = 0.15; I.add(body);
  for (let i = 0; i < 10; i++) { const h = 1 - (2 * (i + 0.5)) / 10, rr = Math.sqrt(1 - h * h), a = i * 2.399; const s = kit.cyl(0.035, 0.07, 0.22, C.gold, 6); s.position.set(Math.cos(a) * rr * 0.42, 0.57 + h * 0.42 - 0.11, Math.sin(a) * rr * 0.42); s.lookAt(Math.cos(a) * rr * 3, 0.57 + h * 3, Math.sin(a) * rr * 3); s.rotateX(Math.PI / 2); I.add(s); }
  const band = kit.torus(0.43, 0.04, C.sash); band.rotation.x = Math.PI / 2; band.position.y = 0.57 - 0.47; I.add(band);
  const eye = ball(kit, 0.1, glow(kit, 0xff4a3a, 0.9)); eye.position.set(0, 0.55, 0.36); I.add(eye);
  return r.root;
}

// =====================================================================================================================
// 5. Moray Gate: an eel in a hole in a wall lunges across the corridor (local +Z) on a beat and pulls back. Pairs make a gauntlet.
// =====================================================================================================================
class MorayGate extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1 }); const pp = this.props;
    this.reach = clamp(num(pp.reach, 4), 1, 16); this.out = clamp(num(pp.out, 1), 0.2, 10); this.inT = clamp(num(pp.rest, 1.6), 0.2, 20);
    this.noContact = true; this.stompable = false; this.diveable = false; this.body2 = this.object3D.getObjectByName('eel'); this.ext = 0;
  }
  cycleLen() { return this.period(this.out + this.inT + 0.5); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const L = this._cycleLen, k = L / (this.out + this.inT + 0.5), c = cmod(T, L);
    const t1 = 0.2 * k, t2 = t1 + this.out * k, t3 = t2 + 0.3 * k; let e;
    if (c < t1) e = smooth(c / t1); else if (c < t2) e = 1; else if (c < t3) e = 1 - smooth((c - t2) / (t3 - t2)); else e = 0;
    const w = c > L - this.warnT ? 1 - (L - c) / Math.max(1e-3, this.warnT) : 0; this.telegraph(w);
    if (e > 0.5 && this.ext <= 0.5) this.sfx('chomp', { pitch: 0.8, volume: 0.5 });
    this.ext = e; if (this.body2) { this.body2.scale.z = Math.max(0.05, e); this.body2.position.x = w > 0 ? Math.sin(this.t * 60) * 0.03 : 0; }
    const p = this.ctx.player; if (!p || e < 0.2) return;
    const L2 = this.reach * e * this.sc; for (let s = 0.5; s <= L2; s += 0.6) { const [wx, wz] = LOCAL(this.homeYaw, 0, s); if (near(p, this.home.x + wx, this.home.y + 0.5 * this.sc, this.home.z + wz, 0.4 * this.sc, 1.5)) { this.hurtPlayer(1, 1.2, _a.set(this.home.x + wx, this.home.y, this.home.z + wz)); break; } }
  }
  onStomp() { this.clangStomp(2); }
}
function buildMoray(part, kit) {
  const reach = clamp(num(part?.props?.reach, 4), 1, 16);
  const r = T(kit).rigBase(1); const I = r.inner;
  const hole = kit.torus(0.6, 0.18, C.rockDark); hole.rotation.x = 0; hole.position.set(0, -0.28, 0); I.add(hole);
  I.add(at(kit.cyl(0.55, 0.55, 0.12, 0x10202a, 20), 0, 0.5, -0.05, Math.PI / 2, 0, 0));
  const eel = named(kit.group(), 'eel'); eel.position.y = 0.5; I.add(eel);
  const segs = Math.max(3, Math.round(reach / 0.55));
  for (let i = 0; i < segs; i++) { const z = (i + 0.5) * (reach / segs); const s = ball(kit, 0.3 - (i / segs) * 0.05, i % 2 ? C.eel : 0x58a84a); s.position.set(0, -0.3, z); eel.add(s); }
  const head = kit.group(); head.position.z = reach; eel.add(head);
  head.add(at(kit.blob(0.34, C.eel, undefined, 0.9, 0.8, 1.3), 0, -0.28, 0.1));
  head.add(at(kit.cone(0.1, 0.3, 0xfff6e0, 4), 0.12, -0.2, 0.42, Math.PI / 2, 0, 0)); head.add(at(kit.cone(0.1, 0.3, 0xfff6e0, 4), -0.12, -0.2, 0.42, Math.PI / 2, 0, 0));
  const eyes = T(kit).eyes('slit'); eyes.scale.setScalar(0.6); eyes.position.set(0, 0.06, 0.3); head.add(eyes);
  return r.root;
}

// =====================================================================================================================
// 6. Rigging Monkey: climbs up and down a rope line (local +Y) between the deck and the yard, pausing at each end. A vertical
//    patrol that blocks a climb: wait for it to go up, or stomp it from the yard.
// =====================================================================================================================
class RiggingMonkey extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 0.9 }); const pp = this.props;
    this.H = clamp(num(pp.height, 6), 1, 40); this.v = clamp(num(pp.speed, 2), 0.3, 12); this.rest = clamp(num(pp.pause, 1), 0, 10);
    this.stompable = true; this.contactDamage = 1;
  }
  init() { try { const L = this.H; const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L, 6).translate(0, L / 2, 0), this.ctx.kit.mat(C.rope)); ln.position.set(this.home.x - Math.cos(this.homeYaw) * 0.0 + Math.sin(this.homeYaw) * -0.35, this.home.y, this.home.z + Math.cos(this.homeYaw) * -0.35); this.addFx(ln); } catch (e) {} }
  cycleLen() { return this.period(2 * (this.H / this.v + this.rest)); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (2 * (this.H / this.v + this.rest)), c = cmod(T, L) / k, leg = this.H / this.v + this.rest;
    const w = c % leg, up = c < leg, m = Math.min(this.H, w * this.v), h = up ? m : this.H - m;
    this.place(this.home.x, this.home.y + h, this.home.z, this.homeYaw, dt, { air: true, turnRate: Infinity });
    this.climb = (this.climb || 0) + Math.abs(h - (this._h ?? h)); this._h = h;
    this.telegraph(w > leg - this.warnT && w > this.H / this.v ? 1 - (leg - w) / Math.max(1e-3, this.warnT) : 0);
  }
  animate() { const a = Math.sin((this.climb || 0) * 3); const L = this.object3D.getObjectByName('armL'), R = this.object3D.getObjectByName('armR'); if (L) L.rotation.x = -1.6 + a * 0.5; if (R) R.rotation.x = -1.6 - a * 0.5; }
}
function buildMonkey(part, kit) {
  const F = T(kit); const r = F.rigBase(0.9); const I = r.inner;
  I.add(at(kit.blob(0.3, 0x8a5a36, undefined, 1, 1.1, 0.9), 0, 0.15, 0));
  I.add(at(kit.blob(0.2, 0xe8c49a, undefined, 1, 1.1, 0.5), 0, 0.25, 0.18));
  const head = ball(kit, 0.24, 0x8a5a36); head.position.y = 0.66; I.add(head);
  I.add(at(kit.blob(0.15, 0xe8c49a, undefined, 1.1, 0.8, 0.6), 0, 0.72, 0.15));
  for (const sx of [-1, 1]) I.add(at(ball(kit, 0.09, 0xe8c49a), sx * 0.24, 0.86, 0));
  const bd = bandana(kit, 0.7, C.sash); bd.position.y = 0.86; I.add(bd);
  const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.92, 0.2); I.add(e);
  for (const [nm, sx] of [['armL', -1], ['armR', 1]]) { const g = named(kit.group(), nm); g.position.set(sx * 0.26, 0.5, 0); g.add(at(kit.cyl(0.06, 0.06, 0.5, 0x8a5a36, 6), 0, -0.5, 0)); I.add(g); }
  const tail = kit.torus(0.18, 0.04, 0x8a5a36); tail.position.set(0, 0.1, -0.35); tail.rotation.y = Math.PI / 2; I.add(tail);
  return r.root;
}

// =====================================================================================================================
// 7. Puffer Buoy: bobs on the swell; every cycle it puffs up into a spiky ball (harmful all round), then deflates. Stomp it only
//    while it is deflated: the trick is the timing.
// =====================================================================================================================
class PufferBuoy extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 0.9 }); const pp = this.props;
    this.calm = clamp(num(pp.calm, 2), 0.3, 20); this.puff = clamp(num(pp.puff, 1.5), 0.3, 20); this.bobA = clamp(num(pp.bob, 0.3), 0, 3);
    this.stompable = true; this.contactDamage = 1; this.puffed = 0; this.spikes = this.object3D.getObjectByName('spikes'); this.bodyN = this.object3D.getObjectByName('puff');
  }
  cycleLen() { return this.period(this.calm + this.puff); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (this.calm + this.puff), c = cmod(T, L), on = c >= this.calm * k;
    const g = on ? Math.min(1, (c - this.calm * k) / (0.2 * k)) * Math.min(1, (L - c) / (0.2 * k)) : 0;
    this.place(this.home.x, this.home.y + Math.sin((T / L) * TAU * 2) * this.bobA, this.home.z, this.homeYaw, dt, { air: true });
    if (on && this.puffed < 0.5 && g >= 0.5) { this.sfx('pop', { pitch: 0.7, volume: 0.5 }); this.fx('bubble', this.center(), { count: 8 }); }
    this.puffed = g; this.stompable = g < 0.3; this.telegraph(!on && c > this.calm * k - this.warnT ? 1 - (this.calm * k - c) / Math.max(1e-3, this.warnT) : 0);
    this.body.radius = (0.5 + g * 0.45) * this.sc;
  }
  onStomp(player, ctx) { if (this.puffed > 0.3) { this.hurtPlayer(1, 1.3); this.bounceUp(2); return; } super.onStomp(player, ctx); }
  animate() { const g = this.puffed || 0; if (this.bodyN) this.bodyN.scale.setScalar(1 + g * 0.9); if (this.spikes) { this.spikes.scale.setScalar(0.3 + g * 1.5); this.spikes.visible = g > 0.05; } }
}
function buildPuffer(part, kit) {
  const F = T(kit); const r = F.rigBase(0.9); const I = r.inner;
  const p = named(kit.group(), 'puff'); p.position.y = 0.45; I.add(p);
  p.add(at(kit.blob(0.42, 0xf2d26a, undefined, 1, 0.95, 1.05), 0, -0.4, 0));
  p.add(at(kit.blob(0.3, 0xfff2c8, undefined, 1, 0.6, 1), 0, -0.42, 0.06));
  for (let i = 0; i < 6; i++) p.add(at(ball(kit, 0.06, 0x8a6a28), Math.sin(i * 1.1) * 0.3, 0.05 + (i % 3) * 0.1 - 0.1, Math.cos(i * 1.1) * 0.3 - 0.1));
  const e = F.eyes('round'); e.scale.setScalar(0.65); e.position.set(0, 0.08, 0.36); p.add(e);
  p.add(at(kit.cone(0.12, 0.2, 0xf2d26a, 6), 0, -0.1, -0.5, -Math.PI / 2, 0, 0));
  const sp = named(kit.group(), 'spikes'); p.add(sp);
  for (let i = 0; i < 16; i++) { const h = 1 - (2 * (i + 0.5)) / 16, rr = Math.sqrt(1 - h * h), a = i * 2.399; const s = kit.cone(0.04, 0.2, 0xfff6e0, 4); s.position.set(Math.cos(a) * rr * 0.4, h * 0.4, Math.sin(a) * rr * 0.4); s.lookAt(Math.cos(a) * rr * 2, h * 2, Math.sin(a) * rr * 2); s.rotateX(Math.PI / 2); sp.add(s); }
  const ring = kit.torus(0.5, 0.05, C.sash); ring.rotation.x = Math.PI / 2; ring.position.y = -0.05; I.add(ring);
  return r.root;
}

// =====================================================================================================================
// 8. Reef Ray: a large ray gliding its route (any height: above or under water), banking on the turns. Its back is a moving
//    platform; it never hurts.
// =====================================================================================================================
class ReefRay extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 0.5 }); const pp = this.props;
    this.v = clamp(num(pp.speed, 3), 0.3, 20); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false;
    this.wings = [this.object3D.getObjectByName('wingL'), this.object3D.getObjectByName('wingR')];
  }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1); this.closed = !!this.path?.closed; }
  cycleLen() { return this.period(this.closed ? this.Lp / this.v : 2 * this.Lp / this.v); }
  clockStep(T, dt) {
    const u = (cmod(T, this._cycleLen) / this._cycleLen) * this.Lp * (this.closed ? 1 : 2), s = this.closed ? u : pingpong(u, this.Lp);
    const q = this.path.at(s, this._q || (this._q = {})); const tg = this.path.tangentAt(s, this._tg || (this._tg = {}));
    const sign = !this.closed && u > this.Lp ? -1 : 1;
    const yaw = Math.hypot(tg.x, tg.z) > 1e-4 ? yawOf(tg.x * sign, tg.z * sign) : this.yaw; let dy = yaw - this.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
    this.bank = clamp((this.bank || 0) * 0.9 + clamp(dy / Math.max(1e-3, dt), -2, 2) * 0.03, -0.35, 0.35);
    this.place(q.x, q.y, q.z, yaw, dt, { air: true, turnRate: 3 });
  }
  onTouch(player) { this.gentlePush(player, 2); }
  animate() { const f = Math.sin(this.t * 2.2) * 0.22; if (this.wings[0]) this.wings[0].rotation.z = f; if (this.wings[1]) this.wings[1].rotation.z = -f; this.rig.spin.rotation.z = this.bank || 0; }
}
function buildRay(part, kit) {
  const F = T(kit); const r = F.rigBase(0.5); const I = r.inner;
  I.add(at(kit.blob(0.9, 0x3d6f8f, undefined, 1, 0.22, 1.1), 0, 0, 0));
  I.add(at(kit.roundedBox(1.5, 0.08, 1.6, 0.04, 0x5b8fae), 0, 0.36, 0)); // the flat riding back
  for (const [nm, sx] of [['wingL', -1], ['wingR', 1]]) { const w = named(kit.group(), nm); w.position.set(sx * 0.7, 0.2, 0); w.add(at(kit.blob(0.8, 0x3d6f8f, undefined, 1.2, 0.12, 0.8), sx * 0.75, -0.08, -0.1)); for (let i = 0; i < 4; i++) w.add(at(ball(kit, 0.07, 0xbfe8ff), sx * (0.5 + i * 0.25), 0.04, -0.2 + (i % 2) * 0.2)); I.add(w); }
  const tail = kit.cyl(0.05, 0.02, 1.8, 0x2a4f68, 6); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.2, -0.9); I.add(tail);
  const e = F.eyes('round'); e.scale.setScalar(0.55); e.position.set(0, 0.36, 0.9); I.add(e);
  return r.root;
}

// =====================================================================================================================
// 9. Anchor Drop: a ship's anchor hanging from a davit plunges straight down, rests on the floor (safe to pass while it rests),
//    then is winched back up. Ceiling crusher: the red ring shows where it lands.
// =====================================================================================================================
class AnchorDrop extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.9, height: 1.6 }); const pp = this.props;
    this.hang = clamp(num(pp.hang, 2), 0.2, 20); this.rest = clamp(num(pp.rest, 1.5), 0.2, 20); this.winch = clamp(num(pp.winch, 2), 0.3, 20);
    this.noContact = true; this.stompable = false; this.diveable = false; this.anc = this.object3D.getObjectByName('anchor'); this.cable = this.object3D.getObjectByName('cable'); this.drop = 0; this.fallH = 6;
  }
  init() {
    const g = this.groundY(this.home.x, this.home.z, this.home.y - 0.2, 0.2, 60); this.fallH = g == null ? 8 : Math.max(0.5, this.home.y - g);
    try { const d = decalRing(this.ctx.kit, 1.1 * this.sc, C.sash, 0.45); d.position.set(this.home.x, this.home.y - this.fallH + 0.03, this.home.z); this.addFx(d); this.ring = d; } catch (e) {}
  }
  cycleLen() { return this.period(this.hang + 0.5 + this.rest + this.winch); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const L = this._cycleLen, k = L / (this.hang + 0.5 + this.rest + this.winch), c = cmod(T, L), H = this.fallH;
    let y, st; const a = this.hang * k, b = a + 0.5 * k, d2 = b + this.rest * k;
    if (c < a) { y = 0; st = 0; } else if (c < b) { const u = (c - a) / (b - a); y = Math.min(H, H * u * u); st = 1; } else if (c < d2) { y = H; st = 2; } else { y = H * (1 - smooth((c - d2) / (L - d2))); st = 3; }
    this.telegraph(c < a && c > a - this.warnT ? 1 - (a - c) / Math.max(1e-3, this.warnT) : 0);
    if (st === 2 && this._st === 1) { this.sfx('pound', { pitch: 0.6 }); this.fx('splash', _a.set(this.home.x, this.home.y - H + 0.2, this.home.z), { count: 18 }); try { this.ctx.camera?.shake?.(0.25, 160); } catch (e) {} }
    this._st = st; this.drop = y;
    if (this.anc) this.anc.position.y = -y / this.sc; if (this.cable) this.cable.scale.y = Math.max(0.05, y / this.sc + 0.5);
    if (this.ring) this.ring.material.opacity = st === 0 || st === 1 ? 0.25 + 0.35 * (c / Math.max(1e-3, b)) : 0.2;
    const bot = this.home.y - y; if (st === 1) this.crushFoes(this.fallH + 2, (e) => Math.hypot(e.pos.x - this.home.x, e.pos.z - this.home.z) < 0.8 * this.sc && e.pos.y < bot + 0.3 && e.pos.y > bot - 1.6);
    const p = this.ctx.player; if (!p) return;
    if (st === 1 && near(p, this.home.x, bot + 0.3, this.home.z, 0.8 * this.sc, 1.6)) this.crushHero(_a.set(this.home.x, bot + 1.6, this.home.z).clone());
  }
  onStomp() { this.clangStomp(2); }
}
function buildAnchorDrop(part, kit) {
  const F = T(kit); const r = F.rigBase(1.6); const I = r.inner;
  // davit (the crane arm it hangs from)
  I.add(at(kit.roundedBox(0.3, 0.3, 1.6, 0.06, C.darkwood), 0, 1.6, -0.6));
  I.add(at(kit.cyl(0.18, 0.18, 0.3, C.iron, 12), 0, 1.6, 0, 0, 0, Math.PI / 2));
  const cable = named(kit.group(), 'cable'); cable.position.y = 1.6; I.add(cable); const cm = kit.cyl(0.04, 0.04, 1, C.ironDark, 6); cm.position.y = -1; cable.add(cm); cable.rotation.x = 0;
  const anc = named(kit.group(), 'anchor'); I.add(anc);
  const a = anchor(kit, 1.1, C.iron); a.position.y = 0; anc.add(a);
  anc.add(at(F.glowStrip(0.6, 'glow', 0.06), 0, 0.15, 0.25));
  return r.root;
}

// =====================================================================================================================
// 10. Cannon Crew: a deck cannon and its gunner on a strict cycle: LOAD (ramrod), AIM (fuse glows), FIRE at the next marked ring
//     in a fixed order. Cannonballs are lobbed (visible arc), splash the ring and hurt whoever stands in it. Stomp the gunner.
// =====================================================================================================================
class CannonCrew extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.7, height: 1.4 }); const pp = this.props;
    this.n = clamp(Math.round(num(pp.marks, 3)), 1, 8); this.dist = clamp(num(pp.distance, 8), 2, 40); this.spacing = clamp(num(pp.spacing, 3), 0.5, 20); this.every = clamp(num(pp.every, 2.4), 0.6, 20); this.flight = clamp(num(pp.flight, 1.2), 0.4, 4); this.R = clamp(num(pp.splash, 1.3), 0.4, 4);
    this.stompable = true; this.contactDamage = 1; this.balls = []; this.rings = []; this.fuse = this.object3D.getObjectByName('fuse'); this.barrel = this.object3D.getObjectByName('barrel');
  }
  mark(i) { const lx = (i - (this.n - 1) / 2) * this.spacing; const [wx, wz] = LOCAL(this.homeYaw, lx, this.dist); const x = this.home.x + wx, z = this.home.z + wz; return [x, this.groundY(x, z, this.home.y, 3, 20) ?? this.home.y, z]; }
  init() {
    this.marks = []; for (let i = 0; i < this.n; i++) this.marks.push(this.mark(i));
    try { for (const m of this.marks) { const d = decalRing(this.ctx.kit, this.R, C.sash, 0.35); d.position.set(m[0], m[1] + 0.03, m[2]); this.addFx(d); this.rings.push(d); } } catch (e) {}
    try { for (let i = 0; i < 2; i++) { const b = ball(this.ctx.kit, 0.28, C.iron); b.visible = false; this.addFx(b); this.balls.push(b); } } catch (e) {}
  }
  cycleLen() { return this.period(this.every * this.n); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, per = L / this.n, p = this.ctx.player;
    const shotN = Math.floor(T / per), into = cmod(T, per); this.fuseT = into / per;
    if (this.fuse) { this.fuse.visible = this.fuseT > 0.55; this.fuse.scale.setScalar(0.6 + (this.fuseT > 0.55 ? (this.fuseT - 0.55) * 2 : 0)); }
    if (shotN !== this._shot && this._shot != null) { this.sfx('cannon', { volume: 0.7 }); const [mx, mz] = LOCAL(this.homeYaw, 0, 1.4); this.fx('smoke', _b.set(this.home.x + mx, this.home.y + 1.1 * this.sc, this.home.z + mz), { count: 8 }); this.poke(-0.4); }
    this._shot = shotN; let bi = 0;
    for (let k = 0; k < 2; k++) { // up to two balls in flight: shots fired at T0 = (shotN - k) * per
      const n0 = shotN - k, t = T - n0 * per, b = this.balls[bi++]; if (!b) continue;
      if (n0 < 0 || t < 0 || t > this.flight) { b.visible = false; continue; }
      const m = this.marks[cmod(n0, this.n)], [ox, oz] = LOCAL(this.homeYaw, 0, 1.2), o = [this.home.x + ox, this.home.y + 1.1 * this.sc, this.home.z + oz];
      const u = t / this.flight, h = Math.max(2, this.dist * 0.45); b.visible = true; b.position.set(o[0] + (m[0] - o[0]) * u, o[1] + (m[1] - o[1]) * u + h * 4 * u * (1 - u), o[2] + (m[2] - o[2]) * u);
      if (u > 0.97 && !b.userData.hit) { b.userData.hit = true; this.fx('splash', _a.set(m[0], m[1] + 0.2, m[2]), { count: 14 }); this.sfx('explode', { pitch: 1.4, volume: 0.4 }); if (p && Math.hypot(p.pos.x - m[0], p.pos.z - m[2]) < this.R && Math.abs(p.pos.y - m[1]) < 1.6) this.hurtPlayer(1, 1.4, _a.set(m[0], m[1], m[2])); }
      if (u < 0.5) b.userData.hit = false;
    }
    for (let i = 0; i < this.rings.length; i++) { const next = cmod(shotN + (into > per - this.flight ? 1 : 0), this.n) === i; this.rings[i].material.opacity = next ? 0.6 : 0.25; }
    if (this.barrel) this.barrel.rotation.x = -0.35 - (this.fuseT > 0.9 ? (this.fuseT - 0.9) * 2 : 0);
  }
  onRespawnHide() { for (const b of this.balls) b.visible = false; }
}
function buildCrew(part, kit) {
  const F = T(kit); const r = F.rigBase(1.4); const I = r.inner;
  I.add(at(kit.roundedBox(1.2, 0.4, 1.4, 0.08, C.darkwood), 0, 0, 0));
  for (const sx of [-1, 1]) I.add(at(kit.cyl(0.25, 0.25, 0.1, C.ironDark, 14), sx * 0.62, 0.25, 0.35, 0, 0, Math.PI / 2));
  const barrel = named(kit.group(), 'barrel'); barrel.position.set(0, 0.6, 0.1); I.add(barrel);
  const cb = cannonBarrel(kit, 1.3, 0.24); barrel.add(cb);
  const fuse = named(ball(kit, 0.09, glow(kit, 0xffb02e, 1)), 'fuse'); fuse.position.set(0, 0.95, -0.4); fuse.castShadow = false; I.add(fuse);
  // the gunner (stomp his hat)
  const g = kit.group(); g.position.set(-0.85, 0, -0.4); I.add(g);
  g.add(at(kit.roundedBox(0.5, 0.6, 0.4, 0.14, C.stripe), 0, 0.3, 0));
  g.add(at(ball(kit, 0.22, C.skin), 0, 0.92, 0));
  const bd = bandana(kit, 0.6, C.sash); bd.position.y = 1.12; g.add(bd);
  const e = F.eyes('angry'); e.scale.setScalar(0.45); e.position.set(0, 1.12, 0.19); g.add(e);
  g.add(at(kit.cyl(0.03, 0.03, 1.1, C.darkwood, 5), 0.3, 0.3, 0.2, 0.5, 0, 0)); // ramrod
  const k = keg(kit, 0.22); k.position.set(0.9, 0, -0.5); I.add(k);
  return r.root;
}

// =====================================================================================================================
// 11. Wake Shark: wakes when you come near, then swims EXACTLY your path a few seconds behind you (in the air its fin follows
//     your footsteps on the surface). Keep moving, or turn and stomp it on the nose.
// =====================================================================================================================
class WakeShark extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.8, height: 0.9 }); const pp = this.props;
    this.delay = clamp(num(pp.delay, 2.5), 0.5, 10); this.wake = clamp(num(pp.wake, 10), 2, 60); this.trail = []; this.awake = false; this.stompable = true; this.contactDamage = 1;
  }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const p = this.ctx.player, now = this.ctx.time ?? this.t;
    if (!this.awake) { this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { air: true }); if (p && p.pos.distanceTo(this.home) < this.wake) { this.awake = true; this.sfx('splash', { pitch: 0.6 }); this.showAlert?.(0.6); } return; }
    if (p && !p.dead) { const l = this.trail[this.trail.length - 1]; if (!l || now - l.t > 0.05) this.trail.push({ t: now, x: p.pos.x, y: p.pos.y, z: p.pos.z }); }
    const want = now - this.delay; while (this.trail.length > 2 && this.trail[1].t <= want) this.trail.shift();
    const a = this.trail[0], b = this.trail[1]; if (!a || a.t > want) return;
    const u = b ? clamp((want - a.t) / Math.max(1e-3, b.t - a.t), 0, 1) : 0, x = b ? a.x + (b.x - a.x) * u : a.x, y = b ? a.y + (b.y - a.y) * u : a.y, z = b ? a.z + (b.z - a.z) * u : a.z;
    const dx = x - this.pos.x, dz = z - this.pos.z; this.place(x, y, z, Math.hypot(dx, dz) > 0.01 ? yawOf(dx, dz) : this.yaw, dt, { air: true, turnRate: 10 });
  }
  onRuleAction(verb, args) { if (verb === 'motionStop') { this.awake = false; this.trail.length = 0; return true; } return super.onRuleAction(verb, args); }
  animate() { const t = this.object3D.getObjectByName('tail'); if (t) t.rotation.y = Math.sin(this.t * 8) * 0.4; }
}
function buildShark(part, kit) {
  const F = T(kit); const r = F.rigBase(0.9); const I = r.inner;
  I.add(at(kit.blob(0.45, C.shark, undefined, 1, 0.9, 2.2), 0, 0, 0));
  I.add(at(kit.blob(0.32, 0xe8eef2, undefined, 1, 0.6, 2), 0, -0.02, 0.1));
  I.add(at(kit.cone(0.28, 0.7, C.shark, 4), 0, 0.72, -0.1, 0, Math.PI / 4, 0));
  for (const sx of [-1, 1]) I.add(at(kit.blob(0.25, C.shark, undefined, 1.6, 0.2, 0.8), sx * 0.5, 0.2, 0.2, 0, 0, sx * 0.4));
  const tail = named(kit.group(), 'tail'); tail.position.set(0, 0.45, -0.95); I.add(tail); tail.add(at(kit.cone(0.3, 0.6, C.shark, 4), 0, -0.3, -0.25, -Math.PI / 2, 0, 0));
  const e = F.eyes('angry'); e.scale.setScalar(0.55); e.position.set(0, 0.6, 0.7); I.add(e);
  for (let i = -2; i <= 2; i++) I.add(at(kit.cone(0.04, 0.1, 0xffffff, 3), i * 0.07, 0.25, 0.95, Math.PI, 0, 0));
  return r.root;
}

// =====================================================================================================================
// 12. Bellows Jelly: a giant jellyfish drifting back and forth along a lane. It pulses on a fixed beat: on each pulse its
//     stinging rim flares out to the full radius (area denial), then draws in, leaving a calm column under its bell.
// =====================================================================================================================
class BellowsJelly extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.6, height: 3 }); const pp = this.props;
    this.range = clamp(num(pp.range, 6), 0, 60); this.v = clamp(num(pp.speed, 1), 0.1, 10); this.pulse = clamp(num(pp.pulse, 3), 0.6, 30); this.reachR = clamp(num(pp.reach, 4), 1.5, 20);
    this.noContact = true; this.stompable = false; this.diveable = false; this.bell = this.object3D.getObjectByName('bell'); this.rim = this.object3D.getObjectByName('rim'); this.flare = 0;
  }
  cycleLen() { const drift = this.range > 0 ? (2 * this.range) / this.v : this.pulse; return this.period(Math.max(this.pulse, Math.round(drift / this.pulse) * this.pulse)); }
  clockStep(T, dt) {
    const L = this._cycleLen, c = cmod(T, L); const s = this.range > 0 ? pingpong((c / L) * 2 * this.range, this.range) - this.range / 2 : 0;
    const [wx, wz] = LOCAL(this.homeYaw, 0, s); this.place(this.home.x + wx, this.home.y + Math.sin((c / L) * TAU) * 0.3, this.home.z + wz, this.homeYaw, dt, { air: true, turnRate: Infinity });
    const per = L / Math.max(1, Math.round(L / this.pulse)), q = cmod(T, per) / per; // 0..1 inside one pulse
    const f = q < 0.6 ? 0 : q < 0.75 ? smooth((q - 0.6) / 0.15) : 1 - smooth((q - 0.75) / 0.25);
    if (f > 0.5 && this.flare <= 0.5) { this.sfx('whoosh', { pitch: 0.5, volume: 0.5 }); this.fx('bubble', this.center(), { count: 12 }); }
    this.flare = f; this.telegraph(q > 0.6 - this.warnT / per && q < 0.6 ? 1 - (0.6 - q) * per / Math.max(1e-3, this.warnT) : 0);
    const p = this.ctx.player; if (!p) return; const R = (1.3 + f * (this.reachR - 1.3)) * this.sc;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), dy = p.pos.y - this.pos.y;
    if (dy > -1.5 * this.sc && dy < 3 * this.sc && d < R + 0.3 && d > R - 1.1 && f > 0.25) this.hurtPlayer(1, 1.2, this.pos);
    else if (dy > 2.6 * this.sc && dy < 3.4 * this.sc && d < 1.6 * this.sc) this.clangStomp(4); // its bell is springy, never a step
  }
  animate() { const f = this.flare || 0; if (this.bell) this.bell.scale.set(1 + f * 0.15, 1 - f * 0.2, 1 + f * 0.15); if (this.rim) { const k = 1 + f * ((this.reachR - 1.3) / 1.3); this.rim.scale.set(k, 1, k); } }
}
function buildJelly(part, kit) {
  const F = T(kit); const r = F.rigBase(3); const I = r.inner;
  const bell = named(kit.group(), 'bell'); bell.position.y = 1.8; I.add(bell);
  const dome = kit.blob(1.4, kit.mat(C.jelly, { transparent: true, opacity: 0.6, emissive: C.jelly, emissiveIntensity: 0.25 }), undefined, 1, 0.7, 1); dome.castShadow = false; bell.add(dome);
  bell.add(at(kit.blob(0.6, glow(kit, 0xffd1f0, 0.6), undefined, 1, 0.8, 1), 0, 0.2, 0));
  const e = F.eyes('round'); e.scale.setScalar(1.1); e.position.set(0, 0.6, 1.2); bell.add(e);
  const rim = named(kit.group(), 'rim'); rim.position.y = 1.8; I.add(rim);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const t = kit.cyl(0.05, 0.02, 1.8, glow(kit, 0xff9ed8, 0.7), 5); t.position.set(Math.sin(a) * 1.25, -1.8, Math.cos(a) * 1.25); rim.add(t); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; const arm = kit.cyl(0.12, 0.05, 1.6, 0xffb8e4, 6); arm.position.set(Math.sin(a) * 0.4, 0.2, Math.cos(a) * 0.4); I.add(arm); }
  return r.root;
}

// =====================================================================================================================
// part definitions
// =====================================================================================================================
export const CLOCKWORK = [
  cw({ id: 'tide_shoal_wheel', label: 'Shoal Wheel', touch: 'HX', structural: true, sizeClass: 'tiny', role: 'swarm', size: [6, 1, 6], scaleMode: 'none', tags: ['fish', 'shoal', 'ring', 'orbit', 'underwater', 'gaps'],
    description: 'A ring of small fish orbiting its centre, with empty slots: slip through a gap as it comes round. Works in air or deep in a sea. Figure-eight makes the ring pinch.',
    props: { count: CN('Fish slots', 10, 3, 24, 1, 'Slots in the ring'), gaps: CT('Empty slots', '0,1', 'Slot numbers left empty (0 = first), e.g. 0,1 or 0,5'), radius: CN('Radius (m)', 3, 0.8, 20, 0.25, 'Ring radius'), spin: CN('Lap time (s)', 4, 0.5, 60, 0.1, 'Seconds for one lap'), figure: { type: 'bool', label: 'Figure eight', default: false, tip: 'Pinch the ring into a figure eight' } },
    buildMesh: buildShoal, create: (part, ctx) => new ShoalWheel(part, ctx), editorGizmo: (part) => circle(num(part.props?.radius, 3), 0.3) }),
  cw({ id: 'tide_urchin_roller', label: 'Urchin Roller', touch: 'HX', structural: true, sizeClass: 'tiny', role: 'floor hazard', size: [0.9, 0.9, 0.9], scaleMode: 'uniform', tags: ['urchin', 'spiky', 'roll', 'floor', 'seabed'],
    description: 'A spiny purple urchin rolling its route along the floor or seabed (it follows the ground), resting a moment at each end. Jump it or time your crossing.',
    props: { ...ROUTE_PROPS(8), speed: CN('Speed (m/s)', 3, 0.2, 20, 0.25, 'Rolling speed'), pause: CN('Rest at ends (s)', 0.6, 0, 10, 0.1, 'Rest at each end of a Line route') },
    buildMesh: buildUrchin, create: (part, ctx) => new UrchinRoller(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 8), 0xc87aff) }),
  cw({ id: 'tide_clam_row', label: 'Clam Row', touch: 'BX', structural: true, bounce: 6, sizeClass: 'tiny', role: 'stepping stone', size: [1.2, 0.6, 6], scaleMode: 'none', tags: ['clam', 'spring', 'bounce', 'wave', 'pearl'],
    description: 'Giant clams in a line (ahead of the part) opening and shutting in a travelling wave. Land on an OPEN clam and it springs you high; a clam snapping SHUT bites. Ride the wave across.',
    props: { count: CN('Clams', 4, 1, 12, 1, 'How many clams'), spacing: CN('Spacing (m)', 2.2, 0.8, 12, 0.1, 'Distance between clams'), open: CN('Open (s)', 1.6, 0.2, 20, 0.1, 'Seconds each clam stays open'), shut: CN('Shut (s)', 1.2, 0.2, 20, 0.1, 'Seconds each clam stays shut'), wave: CN('Wave delay (s)', 0.5, 0, 5, 0.05, 'Delay from one clam to the next (0 = all together)') },
    buildMesh: buildClams, create: (part, ctx) => new ClamRow(part, ctx), editorGizmo: (part) => fwdLine((clamN(part.props) - 1) * num(part.props?.spacing, 2.2), 0xffd1b8) }),
  cw({ id: 'tide_bobber_mine', label: 'Bobber Mine', touch: 'H', sizeClass: 'normal', role: 'gap guard', size: [1.1, 1.1, 1.1], scaleMode: 'uniform', tags: ['mine', 'bob', 'chain', 'explode', 'vertical', 'underwater'],
    description: 'A spiked sea mine on its chain, bobbing straight up and down between its anchor point and Range above. Touching it blows you back; a shot, a thrown prop or any attack sets it off from a safe distance.',
    props: { range: CN('Range (m)', 3, 0.2, 30, 0.25, 'How high it bobs above the part'), period: CN('Period (s)', 3, 0.4, 60, 0.1, 'Seconds for one down-up-down') },
    buildMesh: buildBobber, create: (part, ctx) => new BobberMine(part, ctx), editorGizmo: (part) => gLine([[0, 0, 0], [0, num(part.props?.range, 3) + 1, 0]], 0xff6b6b) }),
  cw({ id: 'tide_moray_gate', label: 'Moray Gate', touch: 'HX', structural: true, sizeClass: 'normal', role: 'timing gate', size: [1.2, 1.2, 4], scaleMode: 'none', tags: ['eel', 'moray', 'wall', 'lunge', 'gauntlet', 'beat'],
    description: 'An eel in a hole in the wall (set the part against a wall, facing the corridor). On its beat it lunges straight across the corridor, holds, then pulls back. Two facing each other with Phase 0.5 make a gauntlet.',
    props: { reach: CN('Reach (m)', 4, 1, 16, 0.25, 'How far it lunges'), out: CN('Out (s)', 1, 0.2, 10, 0.1, 'Seconds it stays out'), rest: CN('In (s)', 1.6, 0.2, 20, 0.1, 'Seconds it stays in its hole') },
    buildMesh: buildMoray, create: (part, ctx) => new MorayGate(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.reach, 4), 0xff6b6b) }),
  cw({ id: 'tide_rigging_monkey', label: 'Rigging Monkey', touch: 'S', sizeClass: 'normal', role: 'patrol', size: [0.8, 0.9, 0.8], scaleMode: 'uniform', tags: ['monkey', 'rope', 'climb', 'mast', 'vertical', 'pirate'],
    description: 'A bandana-wearing monkey climbing up and down its rope (Height above the part), resting at the yard and the deck. It blocks a climb: wait for it to pass, or stomp it from above.',
    props: { height: CN('Rope height (m)', 6, 1, 40, 0.25, 'How high it climbs'), speed: CN('Climb speed (m/s)', 2, 0.3, 12, 0.1, 'Climbing speed'), pause: CN('Rest (s)', 1, 0, 10, 0.1, 'Rest at the top and bottom') },
    buildMesh: buildMonkey, create: (part, ctx) => new RiggingMonkey(part, ctx), editorGizmo: (part) => gLine([[0, 0, -0.35], [0, num(part.props?.height, 6), -0.35]], 0xc8a96a) }),
  cw({ id: 'tide_puffer_buoy', label: 'Puffer Buoy', touch: 'SH', sizeClass: 'normal', role: 'shield', size: [1, 0.9, 1], scaleMode: 'uniform', tags: ['puffer', 'fish', 'spiky', 'timing', 'bob', 'float'],
    description: 'A pufferfish in a life ring bobbing on the swell. Every cycle it puffs up into a spiky ball (harmful from every side, even on top), then deflates. Stomp it while it is small.',
    props: { calm: CN('Small (s)', 2, 0.3, 20, 0.1, 'Seconds it stays small (stompable)'), puff: CN('Puffed (s)', 1.5, 0.3, 20, 0.1, 'Seconds it stays puffed up (spiky)'), bob: CN('Bob (m)', 0.3, 0, 3, 0.05, 'Up-down swell') },
    buildMesh: buildPuffer, create: (part, ctx) => new PufferBuoy(part, ctx) }),
  cw({ id: 'tide_reef_ray', label: 'Reef Ray', touch: 'PX', structural: true, sizeClass: 'large', role: 'platform', size: [3, 0.5, 2.4], scaleMode: 'none', tags: ['ray', 'manta', 'ride', 'platform', 'glide', 'underwater'],
    description: 'A big gentle ray gliding its route at its own height (above or under the water), banking into the turns. Its flat back is a moving platform; it never hurts.',
    props: { ...ROUTE_PROPS(12), speed: CN('Speed (m/s)', 3, 0.3, 20, 0.25, 'Gliding speed') },
    colliders: () => [boxCollider(1.6, 0.42, 1.7, [0, 0, 0])],
    buildMesh: buildRay, create: (part, ctx) => new ReefRay(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 12), 0x7ff5e8) }),
  cw({ id: 'tide_anchor_drop', label: 'Anchor Drop', touch: 'HX', structural: true, sizeClass: 'large', role: 'ceiling crusher', size: [1.6, 1.8, 2], scaleMode: 'none', tags: ['anchor', 'drop', 'crusher', 'davit', 'ceiling', 'slammer'],
    description: 'A ship\'s anchor on a davit (place it high: it drops straight down to the floor below). It plunges, rests on the floor (safe while it rests), then is winched back up. A red ring marks where it lands.',
    props: { hang: CN('Hang (s)', 2, 0.2, 20, 0.1, 'Seconds it hangs up top'), rest: CN('Rest on floor (s)', 1.5, 0.2, 20, 0.1, 'Seconds it rests on the floor'), winch: CN('Winch up (s)', 2, 0.3, 20, 0.1, 'Seconds to winch it back up') },
    buildMesh: buildAnchorDrop, create: (part, ctx) => new AnchorDrop(part, ctx), editorGizmo: () => gLine([[0, 0, 0], [0, -8, 0]], 0xff6b6b) }),
  cw({ id: 'tide_cannon_crew', label: 'Cannon Crew', touch: 'S', sizeClass: 'large', role: 'lobber', size: [2, 1.6, 1.6], scaleMode: 'none', tier: 2, tags: ['cannon', 'pirate', 'lob', 'artillery', 'marks', 'deck'],
    description: 'A deck cannon and its gunner on a strict cycle: load, fuse, FIRE at the next red ring ahead in a fixed order. The ring brightens before its cannonball lands. Stomp the gunner to silence it.',
    props: { marks: CN('Target rings', 3, 1, 8, 1, 'How many rings it fires at'), distance: CN('Distance (m)', 8, 2, 40, 0.5, 'How far ahead the rings are'), spacing: CN('Ring spacing (m)', 3, 0.5, 20, 0.25, 'Side-to-side spacing of the rings'), every: CN('Fire every (s)', 2.4, 0.6, 20, 0.1, 'Seconds between shots'), flight: CN('Flight time (s)', 1.2, 0.4, 4, 0.1, 'Seconds a ball is in the air'), splash: CN('Splash radius (m)', 1.3, 0.4, 4, 0.1, 'Size of each ring') },
    buildMesh: buildCrew, create: (part, ctx) => new CannonCrew(part, ctx),
    editorGizmo: (part) => { const n = clamp(Math.round(num(part.props?.marks, 3)), 1, 8), d = num(part.props?.distance, 8), g = num(part.props?.spacing, 3), L = []; for (let i = 0; i < n; i++) L.push(gLine([[0, 1.2, 1], [(i - (n - 1) / 2) * g, 0.1, d]], 0xff6b6b)); return gGroup(...L); } }),
  cw({ id: 'tide_wake_shark', label: 'Wake Shark', touch: 'SH', noSync: true, sizeClass: 'large', role: 'chaser', size: [1.2, 1.4, 2.4], scaleMode: 'uniform', tags: ['shark', 'chaser', 'follow', 'wake', 'swim'],
    description: 'A shark that wakes when you come near and then swims EXACTLY your path a few seconds behind you, through every loop you swam. Keep moving, or turn and stomp its nose.',
    props: { delay: CN('Seconds behind', 2.5, 0.5, 10, 0.25, 'How far behind you it follows'), wake: CN('Wakes at (m)', 10, 2, 60, 1, 'It starts following when you come this close') },
    buildMesh: buildShark, create: (part, ctx) => new WakeShark(part, ctx) }),
  cw({ id: 'tide_bellows_jelly', label: 'Bellows Jelly', touch: 'HX', structural: true, sizeClass: 'giant', role: 'area denial', size: [3, 3.4, 3], scaleMode: 'none', tier: 2, tags: ['jellyfish', 'giant', 'pulse', 'sting', 'drift', 'underwater'],
    description: 'A giant glowing jellyfish drifting back and forth along its lane. On every pulse its stinging rim flares out to Reach, then draws back in: the calm column right under its bell is safe, and its bell bounces you off.',
    props: { range: CN('Drift (m)', 6, 0, 60, 0.5, 'Length of its lane (0 = stays put)'), speed: CN('Drift speed (m/s)', 1, 0.1, 10, 0.1, 'Drift speed'), pulse: CN('Pulse (s)', 3, 0.6, 30, 0.1, 'Seconds between pulses'), reach: CN('Reach (m)', 4, 1.5, 20, 0.25, 'How far the rim flares out') },
    buildMesh: buildJelly, create: (part, ctx) => new BellowsJelly(part, ctx), editorGizmo: (part) => gGroup(gLine([[0, 0.1, -num(part.props?.range, 6) / 2], [0, 0.1, num(part.props?.range, 6) / 2]], 0xff9ed8), circle(num(part.props?.reach, 4), 1.8, 0xff9ed8)) }),
];
export const CLOCKWORK_ROLES = Object.fromEntries(CLOCKWORK.map((d) => [d.id, { role: d.role, size: d.sizeClass, structural: !!d.structural }]));
