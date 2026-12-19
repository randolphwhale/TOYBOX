import {markOnPlanet} from '../../play/orbits.js';
import {hazardTouches,strikeBox} from '../../play/contactShape.js';
// Starhopper Squadron: clockwork obstacle-course roster (Wave 4, USER DIRECTIVE 1). Original designs; every position is a pure
// function of the clockwork clock (src/parts/enemies_more.js Clockwork / ClockworkRig, systems/behaviors.js Clock + timelines), so
// makers can lay them out to the beat and every attempt plays the same. Shared props: phase, warn, sync/beats, respawn, combat.
//
// Roster (pattern | size | course role | touch)        S stomp, B springboard, P ride on it, H harmful, X cannot be defeated
//   Orbitkin Shell     orbit (tilted rings, gaps)      | tiny moons     | area denial: a shell you time through        | S moons
//   Pulse Pylon        stationary beat emitter         | normal         | floor hazard: jump-rope ring on the beat     | X (stomp skips a pulse)
//   Shuttlebug         closed route, docks at ports    | large          | stepping-stone: ride it, hatch opens at port | P
//   Laser Skimmer      side-to-side slide (pace)       | normal         | gap guard: moving laser fence to its twin    | B (stomp cuts beam 3 s)
//   Gyro Sentinel      spin in place                   | large          | shield / needs a trick: in through the gap   | dive / spin / shots
//   Comet Train        loop on an ellipse, 3-8 cars    | giant          | platform-enemy you ride; the head burns      | P cars, X head
//   Airlock Lurker     timed lunge from a doorway      | normal         | timing gate                                   | H lunging, S resting
//   Mag Hopper         hop sequence between plates     | tiny           | bounceable stepping stone                     | B
//   Drift Jelly        vertical lap (water blobs)      | normal         | escort / patrol inside water                  | S bell, H tendrils
//   Sweepbot           serpentine rows in a rectangle  | large          | pusher patrol: shoves you toward edges        | P top, X
//   Pulsar Press       slam, then slide to next slot   | giant          | ceiling crusher marching along a row          | P top, X
//   Satellite Lobber   timed shoot to marked targets   | normal         | projectile lobber (fixed landing marks)       | S
//   Sparklet Swarm     lissajous knot around an anchor | tiny x N       | swarm                                         | H, X
//   Echo Trooper       replays your path, delayed      | normal         | chaser (deterministic: your own route)        | S
import * as THREE from 'three';
import { Clockwork, ClockworkRig } from '../../parts/enemies_more.js';
import { fwd, num } from '../../parts/enemies_base.js';
import { ball, cylC, coneC, torusC, at, sc, bigEyes } from '../../parts/enemies_models.js';
import { box } from '../../collision/shapes.js';
import { makePath } from '../../motion/Path.js';
import { buildTimeline, evalTimeline, walkableExtent } from '../../systems/behaviors.js';
import { SF, saucer, visor, antenna, thruster, glowMat, glassMat, ringFlat, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';

const TAU = Math.PI * 2;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ props
const CN = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CS = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const CB = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const TOUCH = { S: 'Stomp it.', B: 'Springboard: stomping bounces you up.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Only a blast (or a power star) stops it.' };
function cwProps(beat = true) {
  const p = {
    phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Neighbours at 0 / 0.5 alternate'),
    warn: CN('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it glows and ticks before each move'),
    respawn: CS('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time'),
    respawnTime: CN('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
    combat: CB('Weapons defeat it', false, 'Off: a pure stomp-and-dodge obstacle that weapons clang off'),
  };
  if (beat) { p.sync = CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level tempo'); p.beats = CN('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'); }
  return p;
}
const CW = (o) => ({
  category: 'enemies', scaleMode: 'uniform', clockwork: true, franchise: 'star', tier: o.tier ?? 1,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o, id: 'star_' + o.id,
  description: o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') : '') + ' Same every attempt.',
  tags: ['star', 'space', 'clockwork', 'obstacle course', 'course', 'pattern', ...(o.tags || [])],
  props: { ...(o.props || {}), ...cwProps(o.beat !== false) },
});
// editor gizmos (part-local lines)
const gMat = (c) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthTest: false });
function gLine(pts, c = 0x7fd3ff, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), gMat(c)); }
function gCircle(r, y = 0.1, c = 0x7fd3ff, plane = 'xz', n = 48) { const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push(plane === 'xz' ? [Math.sin(a) * r, y, Math.cos(a) * r] : [Math.sin(a) * r, y + r + Math.cos(a) * r, 0]); } return gLine(pts, c, true); }
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
function disc(kit, r, color, op = 0.45) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity: op, depthWrite: false, emissive: color, emissiveIntensity: 0.6 })); m.renderOrder = 2; m.castShadow = false; return m; }

// ------------------------------------------------------------------ shared rig bits
function rigOf(kit, h) { const r = SF(kit).rigBase(h); return r; }
function eyesAt(kit, r, x, y, z, s = 1, style) { const e = style ? SF(kit).eyes(style) : bigEyes(kit, 0.12 * s, 0.14 * s); at(e, x, y, z); r.inner.add(e); r.eyes = e; return e; }
function finishRig(r, extra) { Object.assign(r, extra || {}); return r.root; }

// ================================================================== 1. Orbitkin Shell (rig) + Orbitkin (member)
function mOrbitAnchor(kit) {
  const F = SF(kit); const g = kit.group();
  const core = kit.sphere(0.45, F.m('rock')); core.position.y = 1.05; g.add(core);
  g.add(at(kit.cyl(0.08, 0.14, 1.1, F.m('metal'), 8), 0, 0, 0)); g.add(F.panel(0.9, 0.18, 0.9, 'navy', 0.06));
  const ring = ringFlat(kit, 0.75, 0.035, glowMat(kit, CYAN, 0.8)); ring.position.y = 1.5; ring.rotation.z = 0.4; g.add(ring);
  return g;
}
function mOrbitkin(kit) {
  const r = rigOf(kit, 0.6); const F = SF(kit);
  r.inner.add(at(kit.sphere(0.3, F.m(0xb9b2c6)), 0, 0, 0));
  for (const [x, z, rr] of [[0.12, 0.2, 0.07], [-0.16, 0.12, 0.05], [0.05, -0.2, 0.06]]) r.inner.add(at(kit.cyl(rr, rr * 0.8, 0.03, F.m(0x8f88a3), 10), x, 0.56, z, 0.3, 0, 0.2));
  eyesAt(kit, r, 0, 0.32, 0.26, 0.8);
  const halo = ringFlat(kit, 0.42, 0.025, glowMat(kit, ORANGE, 0.7)); halo.position.y = 0.3; r.inner.add(halo);
  return finishRig(r, { halo });
}
class OrbitkinShell extends ClockworkRig {
  constructor(part, ctx) {
    super(part, ctx, { object3D: mOrbitAnchor(ctx.kit) }); const pp = this.props;
    this.count = clamp(Math.round(num(pp.count, 6)), 1, 12); this.radius = Math.max(1, num(pp.radius, 3)); this.periodS = Math.max(1, num(pp.period, 5));
    this.incline = num(pp.incline, 30) * Math.PI / 180; this.layers = pp.layers === 'two' ? 2 : 1; this.gaps = clamp(Math.round(num(pp.gaps, 1)), 0, 6);
    this.hub = { x: this.pos.x, y: this.pos.y + 1.05 + 0.25, z: this.pos.z };
  }
  spawnAll() {
    this.clock.T0 = this.phase * this.periodS;
    for (let L = 0; L < this.layers; L++) for (let i = 0; i < this.count; i++) {
      if (this.gaps && i % Math.max(1, Math.floor(this.count / this.gaps)) === 0 && i < this.gaps * Math.max(1, Math.floor(this.count / this.gaps))) continue; // gap slots
      const q = this.slotPose(this.clock.now(), L * 100 + i, {}); const e = this.spawnMember('star_orbitkin', q, q.yaw); if (e) e.slot = L * 100 + i;
    }
  }
  slotPose(T, slot, out) {
    const L = Math.floor(slot / 100), i = slot % 100, dir = L ? -1 : 1, tilt = L ? -this.incline : this.incline, yawL = L ? Math.PI / 2 : 0;
    const th = dir * TAU * (T / this.periodS) + (TAU * i) / this.count, R = this.radius;
    let lx = Math.sin(th) * R, lz = Math.cos(th) * R; const ly = lz * Math.sin(tilt); lz *= Math.cos(tilt);
    const [ax, az] = LOCAL(yawL, lx, lz); const [wx, wz] = LOCAL(this.yaw, ax, az);
    out.x = this.hub.x + wx; out.y = this.hub.y + ly - 0.3; out.z = this.hub.z + wz; out.yaw = this.yaw + th + Math.PI / 2 * dir; return out;
  }
}
class Orbitkin extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.32, height: 0.6 }); this.slot = 0; this.q = {}; }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q); this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: Infinity, air: true }); }
  onStomp(p, ctx) { this.bounceUp(4); return super.onStomp(p, ctx); }
  animate(dt) { this.rig.inner.rotation.y += dt * 2; if (this.rig.halo) this.rig.halo.rotation.z += dt * 3; this.eyeAnim(this.rig.eyes); }
}

// ================================================================== 2. Pulse Pylon
function mPylon(kit) {
  const r = rigOf(kit, 1.6); const F = SF(kit), I = r.inner;
  I.add(F.panel(1.1, 0.3, 1.1, 'navy', 0.08));
  I.add(at(kit.cyl(0.22, 0.32, 1.1, F.m('hull'), 12), 0, 0.3, 0));
  const orb = kit.sphere(0.3, glowMat(kit, VIOLET, 1)); orb.position.y = 1.25; orb.castShadow = false; I.add(orb);
  for (let i = 0; i < 3; i++) { const fin = F.panel(0.08, 0.7, 0.4, 'accent', 0.03); fin.position.set(Math.sin(i * 2.09) * 0.3, 0.35, Math.cos(i * 2.09) * 0.3); fin.rotation.y = i * 2.09; I.add(fin); }
  eyesAt(kit, r, 0, 0.95, 0.3, 0.8, 'visor');
  return finishRig(r, { orb });
}
class PulsePylon extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.6 }); const pp = this.props;
    this.periodS = Math.max(0.6, num(pp.period, 2.4)); this.maxR = Math.max(1.5, num(pp.maxRadius, 7)); this.speed = Math.max(1, num(pp.ringSpeed, 5)); this.ringH = Math.max(0.2, num(pp.ringHeight, 0.45));
    this.stompable = false; this.unkillable = true; this.skipCycle = -1;
  }
  init() {
    const k = this.ctx.kit; this.ring = ringFlat(k, 1, 0.06, glowMat(k, VIOLET, 1.2)); this.ring.visible = false; this.addFx(this.ring);
    this.floor = disc(k, this.maxR, VIOLET, 0.08); this.floor.position.set(this.home.x, this.home.y + 0.03, this.home.z); this.addFx(this.floor);
  }
  cycleLen() { return this.period(this.periodS, 4); }
  clockStep(T, dt) {
    const P = this._cycleLen, c = mod(T, P), n = Math.floor(T / P), life = this.maxR / this.speed;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const warnT = Math.max(0.05, num(this.warnT, 0.4)); this.telegraph(c > P - warnT && n + 1 !== this.skipCycle ? (c - (P - warnT)) / warnT : 0);
    const live = c < life && n !== this.skipCycle, R = 0.6 + c * this.speed;
    if (this.ring) { this.ring.visible = live; if (live) { this.ring.position.set(this.home.x, this.home.y + this.ringH, this.home.z); this.ring.scale.set(R, 1, R); } }
    if (live && !this._live) { this.sfx('zap', { pitch: 0.7, volume: 0.4 }); this.poke(-0.4); }
    this._live = live;
    if (live) {
      const p = this.ctx.player; if (p?.pos && !p.dead) {
        const d = Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z), dy = p.pos.y - (this.home.y + this.ringH);
        if (Math.abs(d - R) < 0.35 && dy < 0.25 && dy > -1.7) this.hurtPlayer(1, 0.8);
      }
    }
  }
  onStomp() { this.clangStomp(5); const P = this._cycleLen || 1; this.skipCycle = Math.floor(this.T() / P) + 1; this.sfx('switch', { pitch: 0.8 }); }
  animate(dt) { const o = this.rig.orb; if (o) o.scale.setScalar(1 + (this._live ? 0.25 : 0) + Math.sin(this.t * 6) * 0.05); }
}

// ================================================================== 3. Shuttlebug (rideable route flyer)
function routePts(pp) {
  const shape = pp.shape || 'loop';
  if (shape === 'line') return { pts: [[0, 0, 0], [0, 0, Math.max(2, num(pp.length, 12))]], closed: false };
  if (shape === 'circle') { const R = Math.max(1, num(pp.radius, 6)), pts = []; for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; pts.push([Math.sin(a) * R, 0, Math.cos(a) * R - R]); } return { pts, closed: true, curve: 'round', radius: R * 0.7 }; }
  const w = Math.max(1, num(pp.width, 10)), d = Math.max(1, num(pp.depth, 8)); return { pts: [[0, 0, 0], [0, 0, d], [w, 0, d], [w, 0, 0]], closed: true };
}
function mShuttle(kit) {
  const r = rigOf(kit, 1.2); const F = SF(kit), I = r.inner;
  I.add(at(F.panel(1.9, 0.5, 2.3, 'hull', 0.2), 0, 0.2, 0));
  const hatch = kit.group(); for (const s of [-1, 1]) { const h = F.panel(0.94, 0.1, 2.1, 'accent', 0.04); h.position.x = s * 0.47; const pv = kit.group(); pv.position.set(s * 0.95, 0.7, 0); h.position.x = -s * 0.47; pv.add(h); hatch.add(pv); } I.add(hatch);
  for (const s of [-1, 1]) { I.add(at(saucerWing(kit), s * 1.1, 0.35, 0, 0, 0, s * 0.2)); }
  I.add(at(visor(kit, 1.0, 0.2), 0, 0.45, 1.16)); eyesAt(kit, r, 0, 0.47, 1.19, 1.1);
  for (const z of [-0.8, 0.8]) for (const s of [-1, 1]) { const t = thruster(kit, 0.13, 0.2); t.position.set(s * 0.7, 0.18, z); t.rotation.x = Math.PI; I.add(t); }
  const legs = []; for (const s of [-1, 1]) { const l = at(kit.cyl(0.05, 0.05, 0.5, F.m('metal'), 6), s * 0.7, -0.3, 0); I.add(l); legs.push(l); }
  return finishRig(r, { hatch, legs });
}
function saucerWing(kit) { const F = SF(kit); const g = kit.group(); g.add(F.panel(0.5, 0.12, 1.4, 'navy', 0.05)); g.add(at(F.glowStrip(1.2, 'glow', 0.04), 0.1, 0.12, 0, 0, Math.PI / 2)); return g; }
class Shuttlebug extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 1.2 }); const pp = this.props;
    this.speed = Math.max(0.3, num(pp.speed, 3)); this.dock = Math.max(0, num(pp.dock, 1.5)); this.dump = pp.dump !== false; this.alt = num(pp.altitude, 0);
    this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false;
  }
  init() {
    const r = routePts(this.props); const pts = r.pts.map(([x, y, z]) => { const [wx, wz] = LOCAL(this.homeYaw, x, z); return [this.home.x + wx, this.home.y + this.alt + y, this.home.z + wz]; });
    this.path = makePath({ pts, closed: r.closed, curve: r.curve || 'line', radius: r.radius });
    this.tl = buildTimeline(this.path.nodeS, this.path.length, { closed: r.closed, speed: this.speed, waits: this.dock, endWait: this.dock });
    this.lastNode = this.path.nodeS.length - 1;
    for (const s of this.path.nodeS) { const p = this.path.at(s, {}); const d = disc(this.ctx.kit, 1.2, ORANGE, 0.25); d.position.set(p.x, (this.groundY(p.x, p.z, p.y + 0.5) ?? p.y) + 0.04, p.z); this.addFx(d); }
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const p = this.path.at(r.s, v1); const t = this.path.tangentAt(r.s, v2);
    const docked = r.dir === 0; let dn = Infinity; for (const ns of this.path.nodeS) dn = Math.min(dn, Math.abs(r.s - ns), this.path.closed ? Math.abs(this.path.length - Math.abs(r.s - ns)) : Infinity); const lift = 0.6 * smooth(Math.min(1, dn / 1.5));
    this.place(p.x, p.y + lift, p.z, Math.hypot(t.x, t.z) > 0.1 ? Math.atan2(t.x, t.z) : this.yaw, dt, { turnRate: 3, air: !docked });
    // hatch opens at the last port of the route (telegraphed by the warning time)
    const atDump = this.dump && docked && Math.abs(r.s - this.path.nodeS[this.lastNode]) < 0.05;
    const wl = r.waitLeft ?? 0, open = atDump && wl < this.dock * 0.6;
    this.telegraph(atDump && !open ? 1 - (wl - this.dock * 0.6) / Math.max(0.05, this.dock * 0.4) : 0);
    if (open !== this._open) { this.setCollidersEnabled?.(!open); this.sfx(open ? 'door' : 'switch', { pitch: 1.2, volume: 0.4 }); this._open = open; }
    this.docked = docked;
  }
  animate(dt) {
    const r = this.rig; if (r.hatch) r.hatch.children.forEach((pv, i) => { const tgt = this._open ? (i ? -1.2 : 1.2) : 0; pv.rotation.z += (tgt - pv.rotation.z) * Math.min(1, dt * 8); });
    if (r.legs) r.legs.forEach((l) => { l.scale.y += ((this.docked ? 1 : 0.2) - l.scale.y) * Math.min(1, dt * 6); });
    this.eyeAnim(r.eyes);
  }
}

// ================================================================== 4. Laser Skimmer (rail slider + beam to its twin)
function mSkimmer(kit, part) {
  const len = Math.max(1, num(part?.props?.beamLen, 6)), bh = part?.props?.beam === 'high' ? 1.5 : 0.55;
  const r = rigOf(kit, 1.2); const F = SF(kit), I = r.inner;
  const em = (z, rot) => { const g = kit.group(); g.add(F.panel(0.7, 0.3, 0.7, 'navy', 0.06)); g.add(at(kit.cyl(0.12, 0.16, bh + 0.2, F.m('hull'), 10), 0, 0.3, 0)); const lens = kit.sphere(0.16, glowMat(kit, RED, 1)); lens.position.y = bh + 0.25; lens.castShadow = false; g.add(lens); g.position.z = z; g.rotation.y = rot; return g; };
  I.add(em(0, 0)); I.add(em(len, Math.PI));
  const beam = kit.box(0.08, 0.08, len, glowMat(kit, RED, 1.6)); beam.position.set(0, bh + 0.26, len / 2); beam.geometry.translate(0, -0.04, 0); beam.castShadow = false; I.add(beam);
  eyesAt(kit, r, 0, 0.75, 0.2, 0.7);
  return finishRig(r, { beam });
}
class LaserSkimmer extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 1.2 }); const pp = this.props;
    this.range = Math.max(0, num(pp.range, 6)); this.periodS = Math.max(0.6, num(pp.period, 4)); this.len = Math.max(1, num(pp.beamLen, 6)); this.bh = pp.beam === 'high' ? 1.5 : 0.55;
    this.cutT = 0; this.unkillable = true;
  }
  cycleLen() { return this.period(this.periodS, 8); }
  clockStep(T, dt) {
    const u = Math.sin(TAU * T / this._cycleLen) * this.range / 2; const [ox, oz] = LOCAL(this.homeYaw, u, 0);
    this.place(this.home.x + ox, this.home.y, this.home.z + oz, this.homeYaw, dt, { turnRate: Infinity });
    if (this.cutT > 0) this.cutT -= dt;
    const on = this.cutT <= 0; if (this.rig.beam) this.rig.beam.visible = on;
    if (!on) return;
    const p = this.ctx.player; if (!p?.pos || p.dead) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c, by = this.pos.y + this.bh + 0.22, h = p.height ?? 1.6;
    if (lz > 0.3 && lz < this.len - 0.3 && Math.abs(lx) < 0.35 && p.pos.y < by + 0.05 && p.pos.y + h > by - 0.05) this.hurtPlayer(1, 0.9);
  }
  onStomp() { this.springStomp(4); this.cutT = 3; this.sfx('switch', { pitch: 0.6 }); }
  animate() { this.eyeAnim(this.rig.eyes); }
}

// ================================================================== 5. Gyro Sentinel (spinning shield arcs, core only through the gap)
function mGyro(kit, part) {
  const arc = clamp(num(part?.props?.arc, 120), 20, 170) * Math.PI / 180, R = 1.8;
  const r = rigOf(kit, 2.2); const F = SF(kit), I = r.inner;
  I.add(F.panel(1.2, 0.3, 1.2, 'navy', 0.1));
  const core = kit.sphere(0.55, F.m('hull')); core.position.y = 0.4; I.add(core);
  I.add(at(ringFlat(kit, 0.6, 0.06, F.m('accent')), 0, 0.95, 0));
  eyesAt(kit, r, 0, 1.0, 0.5, 1.1);
  const crown = kit.cone(0.3, 0.5, F.m('accent'), 6); crown.position.y = 1.45; I.add(crown);
  const spin = kit.group(); spin.position.y = 0;
  for (const s of [0, Math.PI]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.6, 24, 1, true, s - arc / 2, arc), kit.mat(CYAN, { transparent: true, opacity: 0.55, emissive: CYAN, emissiveIntensity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    m.geometry.translate(0, 0.8, 0); m.castShadow = false; spin.add(m);
    for (const e of [-1, 1]) { const post = kit.cyl(0.08, 0.08, 1.7, glowMat(kit, ORANGE, 0.8), 6); post.position.set(Math.sin(s + e * arc / 2) * R, 0, Math.cos(s + e * arc / 2) * R); spin.add(post); }
  }
  I.add(spin);
  return finishRig(r, { spin });
}
class GyroSentinel extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.7, height: 2.0 }); const pp = this.props;
    this.periodS = Math.max(1, 60 / Math.max(1, num(pp.rpm, 12))); this.arc = clamp(num(pp.arc, 120), 20, 170) * Math.PI / 180; this.R = 1.8;
    this.combat = true; this.stompable = false; this.contactDamage = 0; this.hp = Math.max(1, num(pp.hp, 2)); this.ang = 0;
  }
  cycleLen() { return this.period(this.periodS, 8); }
  clockStep(T, dt) {
    this.ang = (this.props.dir === 'cw' ? -1 : 1) * TAU * T / this._cycleLen;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const p = this.ctx.player; if (!p?.pos || p.dead) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    if (Math.abs(d - this.R) > 0.45 || p.pos.y > this.pos.y + 1.7 || p.pos.y + 1.6 < this.pos.y) return;
    const a = Math.atan2(dx, dz) - this.yaw - this.ang;
    for (const s of [0, Math.PI]) { const da = Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))); if (da < this.arc / 2 + 0.08) { this.hurtPlayer(1, 1.4); break; } }
  }
  onStomp(player) { this.clangStomp(3); this.hurtPlayer(1, 0.6); } // the spiky crown: no stomping, go in through the gap
  animate(dt) { if (this.rig.spin) this.rig.spin.rotation.y = this.ang; this.eyeAnim(this.rig.eyes); }
}

// ================================================================== 6. Comet Train (rig) + chunk / head members
function mCometAnchor(kit) { const g = kit.group(); const F = SF(kit); g.add(F.panel(1.2, 0.2, 1.2, 'navy', 0.06)); const b = kit.sphere(0.35, glowMat(kit, 0x9feaff, 0.8)); b.position.y = 0.25; b.castShadow = false; g.add(b); return g; }
function mCometChunk(kit) {
  const r = rigOf(kit, 1.0); const F = SF(kit), I = r.inner;
  const ice = kit.mat(0xcff4ff, { emissive: 0x4fc8ff, emissiveIntensity: 0.25 });
  I.add(at(F.panel(2.2, 0.5, 2.2, 0xa8e4ff, 0.22), 0, 0.3, 0)); I.add(at(kit.blob(0.9, ice, undefined, 1.3, 0.45, 1.2), 0, 0.05, 0));
  for (const [x, z] of [[0.6, 0.5], [-0.7, -0.4], [0.2, -0.7]]) I.add(at(kit.cone(0.16, 0.4, ice, 5), x, 0.75, z));
  return r.root;
}
function mCometHead(kit) {
  const r = rigOf(kit, 1.6); const F = SF(kit), I = r.inner;
  const core = kit.sphere(0.8, kit.mat(0xffb347, { emissive: 0xff6a1a, emissiveIntensity: 0.9 })); core.position.y = 0; I.add(core);
  const tail = kit.cone(0.75, 2.2, kit.mat(0xffd27a, { transparent: true, opacity: 0.55, emissive: 0xff8a1f, emissiveIntensity: 1, depthWrite: false }), 12); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.8, -0.5); tail.castShadow = false; I.add(tail);
  eyesAt(kit, r, 0, 0.95, 0.7, 1.3, 'angry');
  return finishRig(r, { tail });
}
class CometTrain extends ClockworkRig {
  constructor(part, ctx) {
    super(part, ctx, { object3D: mCometAnchor(ctx.kit) }); const pp = this.props;
    this.cars = clamp(Math.round(num(pp.cars, 5)), 3, 8); this.a = Math.max(3, num(pp.a, 10)); this.b = Math.max(2, num(pp.b, 6)); this.speed = Math.max(0.5, num(pp.speed, 3)); this.alt = num(pp.altitude, 1.5);
    this.gap = 2.6; this.L = 0; const n = 64, pts = [];
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU; const [wx, wz] = LOCAL(this.yaw, Math.sin(t) * this.a, Math.cos(t) * this.b - this.b); pts.push([this.pos.x + wx, this.pos.y + this.alt, this.pos.z + wz]); }
    this.path = makePath({ pts, closed: true, curve: 'line' });
  }
  spawnAll() {
    this.clock.T0 = this.phase * this.path.length / this.speed;
    for (let i = 0; i < this.cars; i++) { const q = this.slotPose(this.clock.now(), i, {}); const e = this.spawnMember(i === 0 ? 'star_comet_head' : 'star_comet_chunk', q, q.yaw); if (e) e.slot = i; }
  }
  slotPose(T, i, out) { const s = mod(T * this.speed - i * this.gap, this.path.length); const p = this.path.at(s, v1), t = this.path.tangentAt(s, v2); out.x = p.x; out.y = p.y; out.z = p.z; out.yaw = Math.atan2(t.x, t.z); return out; }
}
class CometCar extends Clockwork {
  constructor(part, ctx, head) {
    super(part, ctx, head ? { radius: 0.8, height: 1.6 } : { radius: 1.1, height: 0.8 }); this.slot = 0; this.q = {}; this.head = head;
    this.unkillable = true; this.stompable = false;
    if (!head) { this.noContact = true; this.contactDamage = 0; this.diveable = false; }
  }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q); this.place(q.x, q.y - (this.head ? 0.8 : 0.4), q.z, q.yaw, dt, { turnRate: Infinity, air: true }); }
  onStomp() { this.hurtPlayer(1, 1); }
  onTouch() { this.hurtPlayer(1, 1.2); }
  animate(dt) { if (this.head) { const t = this.rig.tail; if (t) t.scale.set(1 + Math.sin(this.t * 13) * 0.08, 1, 1 + Math.sin(this.t * 11) * 0.1); this.rig.inner.rotation.z = Math.sin(this.t * 3) * 0.05; } }
}

// ================================================================== 7. Airlock Lurker
function mLurker(kit) {
  const r = rigOf(kit, 1.2); const F = SF(kit), I = r.inner;
  const body = at(sc(ball(kit, 0.55, 0x5b3f9a), 1, 0.8, 1.15), 0, 0.45, 0); I.add(body);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) I.add(at(coneC(kit, 0.06, 0.3, 0xffd27a, 6), s * 0.25, 0.25 + i * 0.12, 0.55 + i * 0.02, Math.PI / 2, 0, 0));
  eyesAt(kit, r, 0, 0.72, 0.5, 1.2, 'slit');
  const jaw = at(sc(ball(kit, 0.3, 0x2a1d4a), 1.4, 0.4, 1), 0, 0.2, 0.45); I.add(jaw);
  return finishRig(r, { body, jaw });
}
class AirlockLurker extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.0 }); const pp = this.props; this.periodS = Math.max(1.5, num(pp.period, 3)); this.dist = Math.max(0.5, num(pp.dist, 2.6)); this.hide = Math.max(0, num(pp.hide, 0.9)); }
  cycleLen() { return this.period(this.periodS, 4); }
  phaseAt(c) { // hide -> warn -> lunge (0.18 s) -> rest (stompable) -> retract
    const w = Math.max(0.15, this.warnT || 0.4), rest = Math.max(0.4, this._cycleLen - this.hide - w - 0.18 - 0.5);
    if (c < this.hide) return { u: -0.6, ph: 'hide' }; c -= this.hide;
    if (c < w) return { u: -0.6, ph: 'warn', w: c / w }; c -= w;
    if (c < 0.18) return { u: -0.6 + (this.dist + 0.6) * smooth(c / 0.18), ph: 'lunge' }; c -= 0.18;
    if (c < rest) return { u: this.dist, ph: 'rest' }; c -= rest;
    return { u: this.dist - (this.dist + 0.6) * smooth(c / 0.5), ph: 'back' };
  }
  clockStep(T, dt) {
    const q = this.phaseAt(mod(T, this._cycleLen)); const f = fwd(this.homeYaw, v1);
    this.place(this.home.x + f.x * q.u, this.home.y, this.home.z + f.z * q.u, this.homeYaw, dt, { turnRate: Infinity });
    this.telegraph(q.ph === 'warn' ? q.w : 0);
    this.stompable = q.ph === 'rest'; this.contactDamage = q.ph === 'lunge' || q.ph === 'warn' ? 1 : (q.ph === 'rest' ? 0 : 1);
    this.object3D.visible = q.ph !== 'hide' || this.ctx.editing;
    this.noContact = q.ph === 'hide'; this.ph = q.ph;
    if (q.ph === 'lunge' && this._ph !== 'lunge') { this.sfx('crusher', { pitch: 1.6, volume: 0.5 }); }
    this._ph = q.ph;
  }
  animate(dt) { const r = this.rig; if (r.jaw) r.jaw.position.y = 0.2 - (this.ph === 'lunge' || this.ph === 'warn' ? 0.12 : 0); this.eyeAnim(r.eyes); }
}

// ================================================================== 8. Mag Hopper (hop sequence between plates)
function hopperPads(pp) {
  const n = clamp(Math.round(num(pp.pads, 4)), 2, 12), sp = Math.max(1, num(pp.spacing, 2.5)), pat = pp.pattern || 'square', out = [];
  for (let i = 0; i < n; i++) {
    if (pat === 'line') out.push([0, i * sp]);
    else if (pat === 'zigzag') out.push([(i % 2) * sp, i * sp * 0.8]);
    else { const a = (i / n) * TAU; const R = sp / (2 * Math.sin(Math.PI / n)); out.push([Math.sin(a) * R, Math.cos(a) * R - R]); }
  }
  return { pts: out, closed: pat === 'square' };
}
function mHopper(kit) {
  const r = rigOf(kit, 0.6); const F = SF(kit), I = r.inner;
  I.add(at(sc(ball(kit, 0.32, 0xd8423c), 1, 0.7, 1), 0, 0.28, 0));
  const top = at(sc(ball(kit, 0.3, 0x3c6ad8), 1, 0.35, 1), 0, 0.42, 0); I.add(top);
  for (const s of [-1, 1]) I.add(at(F.panel(0.12, 0.25, 0.2, 'metal', 0.03), s * 0.3, 0.05, 0));
  eyesAt(kit, r, 0, 0.32, 0.27, 0.7);
  return finishRig(r, { top });
}
class MagHopper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.34, height: 0.6, bounce: 6 }); const pp = this.props; this.periodS = Math.max(0.4, num(pp.period, 1)); this.height = Math.max(0.3, num(pp.height, 1.6)); this.contactDamage = 0; this.stompable = false; }
  init() {
    const h = hopperPads(this.props); this.closed = h.closed;
    this.pads = h.pts.map(([x, z]) => { const [wx, wz] = LOCAL(this.homeYaw, x, z); const X = this.home.x + wx, Z = this.home.z + wz; return [X, this.groundY(X, Z, this.home.y) ?? this.home.y, Z]; });
    for (const p of this.pads) { const d = this.ctx.kit.cyl(0.55, 0.6, 0.06, this.ctx.kit.mat(0x8d9ab0), 16); d.position.set(p[0], p[1], p[2]); this.addFx(d); const g = disc(this.ctx.kit, 0.4, 0x3c6ad8, 0.6); g.position.set(p[0], p[1] + 0.07, p[2]); this.addFx(g); }
    this.seq = this.closed ? this.pads.map((_, i) => i) : [...this.pads.keys(), ...[...this.pads.keys()].reverse().slice(1, -1)];
  }
  cycleLen() { return this.period(this.periodS, 1) * this.seq.length; }
  clockStep(T, dt) {
    const P = this._cycleLen / this.seq.length, k = Math.floor(mod(T, this._cycleLen) / P), f = mod(T, P) / P;
    const a = this.pads[this.seq[k]], b = this.pads[this.seq[(k + 1) % this.seq.length]];
    const air = f > 0.35, u = air ? smooth((f - 0.35) / 0.65) : 0, lift = air ? this.height * 4 * u * (1 - u) : 0;
    this.place(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + lift, a[2] + (b[2] - a[2]) * u, Math.atan2(b[0] - a[0], b[2] - a[2]), dt, { turnRate: 10, air });
    this.telegraph(!air && f > 0.35 - 0.2 ? (f - 0.15) / 0.2 : 0); this.air = air;
  }
  onStomp() { this.springStomp(); }
  onTouch(player) { this.gentlePush(player, 6); }
  animate(dt) { const r = this.rig; if (r.top) r.top.scale.y = this.air ? 0.35 : 0.25 + Math.sin(this.t * 20) * 0.03; this.eyeAnim(r.eyes); }
}

// ================================================================== 9. Drift Jelly (vertical lap, made for water blobs)
function mJellyC(kit) {
  const r = rigOf(kit, 1.2); const I = r.inner;
  const bell = at(new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 10, 0, TAU, 0, Math.PI / 2), kit.mat(0xff9ad8, { transparent: true, opacity: 0.8, emissive: 0xff5ac8, emissiveIntensity: 0.35 })), 0, 0.55, 0); I.add(bell);
  const tents = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const t = at(cylC(kit, 0.04, 0.02, 0.7, 0xffc8ee, 6), Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3); I.add(t); tents.push(t); }
  eyesAt(kit, r, 0, 0.75, 0.45, 0.9);
  return finishRig(r, { bell, tents });
}
class DriftJelly extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.1 }); const pp = this.props; this.R = Math.max(0.5, num(pp.radius, 2.5)); this.periodS = Math.max(1, num(pp.period, 6)); this.plane = pp.plane === 'flat' ? 'flat' : 'upright'; this.canSwim = true; this.ignoreWater = true; }
  cycleLen() { return this.period(this.periodS, 8); }
  clockStep(T, dt) {
    const a = TAU * T / this._cycleLen; let lx = Math.sin(a) * this.R, ly = 0, lz = 0;
    if (this.plane === 'upright') ly = this.R - Math.cos(a) * this.R; else lz = Math.cos(a) * this.R - this.R;
    const [wx, wz] = LOCAL(this.homeYaw, lx, lz); const tx = Math.cos(a), ty = this.plane === 'upright' ? Math.sin(a) : 0;
    this.place(this.home.x + wx, this.home.y + ly, this.home.z + wz, this.homeYaw + (tx >= 0 ? Math.PI / 2 : -Math.PI / 2), dt, { turnRate: 8, air: true });
    this.rig.spin.rotation.x = -ty * 0.4;
  }
  onTouch() { this.hurtPlayer(1, 0.8); }
  animate(dt) { const r = this.rig; const k = 1 + Math.sin(this.t * 4) * 0.12; if (r.bell) r.bell.scale.set(k, 2 - k, k); r.tents?.forEach((t, i) => { t.rotation.x = Math.sin(this.t * 4 + i) * 0.3; }); this.eyeAnim(r.eyes); }
}

// ================================================================== 10. Sweepbot (serpentine rows, pushes you)
function mSweep(kit) {
  const r = rigOf(kit, 1.2); const F = SF(kit), I = r.inner;
  I.add(at(F.panel(1.8, 0.9, 1.4, 'hull', 0.2), 0, 0.15, 0)); I.add(at(F.trim(1.84, 0.12, 1.44, 'accent'), 0, 0.85, 0));
  const drum = at(cylC(kit, 0.3, 0.3, 1.9, 0x39e6ff, 12), 0, 0.3, 0.8, 0, 0, Math.PI / 2); I.add(drum);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const bristle = at(kit.box(0.08, 0.2, 1.8, kit.mat(0x2a4fc0)), 0, Math.cos(a) * 0.3, Math.sin(a) * 0.3, a); bristle.rotation.set(a, 0, Math.PI / 2); drum.add(at(cylC(kit, 0.04, 0.04, 1.85, 0x2a4fc0, 5), Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34)); }
  I.add(at(visor(kit, 1.0, 0.18), 0, 0.6, 0.71)); eyesAt(kit, r, 0, 0.62, 0.74, 1.0);
  I.add(at(antenna(kit, 0.4, ORANGE), 0.6, 1.05, -0.4));
  return finishRig(r, { drum });
}
class Sweepbot extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.9, height: 1.1 }); const pp = this.props;
    this.w = Math.max(2, num(pp.width, 8)); this.d = Math.max(2, num(pp.depth, 8)); this.rowGap = Math.max(1, num(pp.rowGap, 2.5)); this.speed = Math.max(0.3, num(pp.speed, 2)); this.push = Math.max(0, num(pp.push, 7));
    this.unkillable = true; this.stompable = false; this.contactDamage = 0; this.noContact = true; this.diveable = false;
  }
  init() {
    const rows = Math.max(1, Math.floor(this.d / this.rowGap) + 1), pts = [];
    for (let i = 0; i < rows; i++) { const z = Math.min(this.d, i * this.rowGap); const xs = i % 2 ? [this.w, 0] : [0, this.w]; for (const x of xs) { const [wx, wz] = LOCAL(this.homeYaw, x, z); pts.push([this.home.x + wx, this.home.y, this.home.z + wz]); } }
    this.path = makePath({ pts, closed: false, curve: 'line' });
    this.tl = buildTimeline(this.path.nodeS, this.path.length, { closed: false, speed: this.speed, waits: 0.3, endWait: 0.6 });
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const p = this.path.at(r.s, v1), t = this.path.tangentAt(r.s, v2), sgn = r.dir < 0 ? -1 : 1;
    const y = this.groundY(p.x, p.z, this.pos.y) ?? p.y; const yaw = Math.atan2(t.x * sgn, t.z * sgn);
    this.place(p.x, y, p.z, r.dir === 0 ? null : yaw, dt, { turnRate: 6 });
    const pl = this.ctx.player; if (!pl?.pos || pl.dead || r.dir === 0) return;
    const f=fwd(this.yaw,v2),s=this.sc||1;
    const target=strikeBox(this,pl,.95*s,.45*s,1.15*s,-.05*s,.68*s);
    const vel=target?.vel||target?.body?.vel;
    if(vel){vel.x+=f.x*this.push*dt*8;vel.z+=f.z*this.push*dt*8; if (!this._pushT || this.t - this._pushT > 0.5) { this.sfx('whoosh', { pitch: 1.4, volume: 0.3 }); this._pushT = this.t; } }
  }
  animate(dt) { if (this.rig.drum) this.rig.drum.rotation.x += dt * 12; this.eyeAnim(this.rig.eyes); }
}

// ================================================================== 11. Pulsar Press (giant crusher that marches along slots)
function mPress(kit) {
  const r = rigOf(kit, 1.6); const F = SF(kit), I = r.inner;
  I.add(at(F.panel(2.4, 1.3, 2.4, 'navy', 0.18), 0, 0.15, 0));
  I.add(at(F.panel(2.6, 0.2, 2.6, 'accent', 0.06), 0, 0, 0));
  for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) I.add(at(kit.cone(0.18, 0.3, F.m('metal'), 6), x, -0.25, z, Math.PI));
  const lids = []; for (const s of [-1, 1]) { const e = at(kit.sphere(0.2, glowMat(kit, 0xfff2a0, 1)), s * 0.5, 0.8, 1.15); e.castShadow = false; I.add(e); lids.push(e); }
  I.add(at(F.glowStrip(2.0, 'glow', 0.07), 0, 1.35, 1.21));
  const core = kit.sphere(0.35, glowMat(kit, VIOLET, 1)); core.position.y = 1.45; I.add(core);
  return finishRig(r, { lids, core });
}
class PulsarPress extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 1.6 }); const pp = this.props;
    this.H = Math.max(1.5, num(pp.height, 4)); this.slots = clamp(Math.round(num(pp.slots, 3)), 1, 12); this.spacing = Math.max(1.5, num(pp.spacing, 3)); this.rest = Math.max(0.2, num(pp.rest, 0.8));
    this.unkillable = true; this.stompable = false; this.contactDamage = 0; this.noContact = true; this.diveable = false;
  }
  init() {
    this.floorY = this.groundY(this.home.x, this.home.z, this.home.y + 0.2, 0.4, 2) ?? this.home.y;
    this.seq = this.slots > 1 ? [...Array(this.slots).keys(), ...[...Array(this.slots).keys()].reverse().slice(1, -1)] : [0];
    const start=this.home.clone(),[dx,dz]=LOCAL(this.homeYaw,0,this.spacing);
    start.y=this.floorY;
    this.path={at:(i,out)=>out.set(start.x+i*dx,start.y,start.z+i*dz)};
    this.marks=Array.from({length:this.slots},()=>{
      const d=disc(this.ctx.kit,1.3*(this.sc||1),VIOLET,.12);
      d.material=d.material.clone();this.addFx(d);return d;
    });
  }
  slotXZ(i) { const [wx, wz] = LOCAL(this.homeYaw, 0, i * this.spacing); return [this.home.x + wx, this.home.z + wz]; }
  stepLen() { return 0.5 + 0.18 + this.rest + 0.8 + 0.6; }
  cycleLen() { return Math.max(this.period(this.stepLen() * this.seq.length, 4 * this.seq.length), 0.5); }
  clockStep(T, dt) {
    const per = this._cycleLen / this.seq.length, k = Math.floor(mod(T, this._cycleLen) / per); let c = mod(T, per);
    const a = this.seq[k], b = this.seq[(k + 1) % this.seq.length]; let off = this.H, ph = 'hang', u = 0, w = 0;
    if (c < 0.5) { ph = 'warn'; w = c / 0.5; } else if ((c -= 0.5) < 0.18) { ph = 'drop'; off = this.H * (1 - c / 0.18); } else if ((c -= 0.18) < this.rest) { ph = 'rest'; off = 0; }
    else if ((c -= this.rest) < 0.8) { ph = 'rise'; off = this.H * smooth(c / 0.8); } else { c -= 0.8; ph = 'move'; u = smooth(c / Math.max(0.1, per - 0.5 - 0.18 - this.rest - 0.8)); }
    const base=this.path.at(a+(b-a)*u,v1);
    this.place(base.x,base.y+off,base.z,this.homeYaw,dt,{turnRate:Infinity,air:ph!=='rest'});
    if(ph==='drop'||ph==='rest'&&this.ph==='drop')this.crush();
    if (ph === 'rest' && this.ph === 'drop') { this.sfx('pound', { pitch: 0.6 }); this.fx('dust', this.pos, { count: 16, speed: 4 }); this.shake(0.25, 180); }
    this.ph = ph; this.telegraph(ph === 'warn' ? w : 0);
    const frame=this.gravityFrame,field=frame?.orbit?.field;
    const changed=!this._marked||field!==this._field||field&&(!this._origin?.equals(field.pos)||this._angle!==field.yaw);
    this.marks.forEach((m,i)=>{
      if(changed){
        const at=this.path.at(i,v1);
        m.quaternion.identity();
        if(frame?.orbit){
          const hit=markOnPlanet(frame,at);
          m.position.copy(hit.pos).addScaledVector(hit.axis,.045);
          m.quaternion.setFromUnitVectors(v2.set(0,1,0),hit.axis);
        }else{
          m.position.copy(at);m.position.y+=.045;
          if(frame){m.position.applyQuaternion(frame.q);m.quaternion.copy(frame.q)}
        }
      }
      m.material.opacity=i===a&&(ph==='warn'||ph==='drop')?.55:.12;
    });
    if(changed){this._marked=true;this._field=field;this._origin=field?.pos.clone();this._angle=field?.yaw}
  }
  crush() {
    const s=this.sc||1,r=1.3*s;
    const under=e=>!!strikeBox(this,e,r,-r,r,-.05,.5*s);
    this.crushFoes(3*s+1,under);
    if(under(this.ctx.player))this.crushHero();
  }
  animate(dt) { const r = this.rig; if (r.core) r.core.scale.setScalar(this.ph === 'warn' ? 1.3 : 1); r.lids?.forEach((l) => { l.scale.y = this.ph === 'warn' || this.ph === 'drop' ? 1 : 0.3; }); }
}

// ================================================================== 12. Satellite Lobber (timed mortar to marked targets)
function lobTargets(pp) { const n = clamp(Math.round(num(pp.targets, 3)), 1, 8), near = Math.max(1.5, num(pp.near, 3)), far = Math.max(near, num(pp.far, 9)), spread = num(pp.spread, 40) * Math.PI / 180, out = []; for (let i = 0; i < n; i++) { const u = n === 1 ? 0.5 : i / (n - 1); const d = near + (far - near) * u, a = (u - 0.5) * spread; out.push([Math.sin(a) * d, Math.cos(a) * d]); } return out; }
function mLobber(kit) {
  const r = rigOf(kit, 1.4); const F = SF(kit), I = r.inner;
  I.add(F.panel(1.0, 0.35, 1.0, 'navy', 0.08)); I.add(at(kit.cyl(0.14, 0.2, 0.5, F.m('metal'), 8), 0, 0.35, 0));
  const head = kit.group(); head.position.y = 0.85; I.add(head);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 8, 0, TAU, 0, 1.0), kit.mat(0xe6ebf3, { side: THREE.DoubleSide })); dish.rotation.x = -Math.PI / 2 - 0.5; head.add(dish);
  head.add(at(kit.cyl(0.04, 0.04, 0.6, F.m('accent'), 6), 0, 0, 0.1, Math.PI / 2 - 0.5));
  const tip = at(kit.sphere(0.1, glowMat(kit, ORANGE, 1)), 0, 0.25, 0.45); tip.castShadow = false; head.add(tip);
  const e = bigEyes(kit, 0.09, 0.12); at(e, 0, 0.05, 0.42); head.add(e); r.eyes = e;
  return finishRig(r, { head, tip });
}
class SatelliteLobber extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.3 }); const pp = this.props; this.periodS = Math.max(0.8, num(pp.period, 2.2)); this.flight = Math.max(0.4, num(pp.flight, 1.2)); this.blast = Math.max(0.6, num(pp.blast, 1.3)); this.arcH = Math.max(1, num(pp.arc, 5)); }
  init() {
    const k = this.ctx.kit; this.tg = lobTargets(this.props).map(([x, z]) => { const [wx, wz] = LOCAL(this.homeYaw, x, z); const X = this.home.x + wx, Z = this.home.z + wz; return [X, (this.groundY(X, Z, this.home.y + 1, 3, 4) ?? this.home.y), Z]; });
    this.marks = this.tg.map((t) => { const d = disc(k, this.blast, ORANGE, 0.15); d.position.set(t[0], t[1] + 0.04, t[2]); this.addFx(d); return d; });
    this.shell = k.sphere(0.28, glowMat(k, ORANGE, 1.2)); this.shell.geometry.translate(0, -0.28, 0); this.shell.visible = false; this.addFx(this.shell);
  }
  cycleLen() { return this.period(this.periodS, 4) * this.tg.length; }
  clockStep(T, dt) {
    const per = this._cycleLen / this.tg.length, k = Math.floor(mod(T, this._cycleLen) / per), c = mod(T, per), t = this.tg[k];
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const fly = c < this.flight, u = c / this.flight;
    if (this.shell) { this.shell.visible = fly; if (fly) { const sx = this.home.x, sy = this.home.y + 1.4, sz = this.home.z; this.shell.position.set(sx + (t[0] - sx) * u, sy + (t[1] - sy) * u + this.arcH * 4 * u * (1 - u), sz + (t[2] - sz) * u); } }
    this.marks?.forEach((m, i) => { m.material.opacity = i === k && fly ? 0.2 + 0.45 * u : 0.1; });
    if (!fly && this._fly) { // landed: blast
      this.fx('explosion', v1.set(t[0], t[1] + 0.3, t[2]), { count: 12, size: this.blast }); this.sfx('explode', { pitch: 1.3, volume: 0.45, pos: v1 });
      const p = this.ctx.player; if (p?.pos && !p.dead && Math.hypot(p.pos.x - t[0], p.pos.z - t[2]) < this.blast + 0.3 && Math.abs(p.pos.y - t[1]) < 1.4) this.hurtPlayer(1, 1, v1.set(t[0], t[1], t[2]));
    }
    if (fly && !this._fly) { this.sfx('cannon', { pitch: 1.6, volume: 0.35 }); this.poke(-0.6); }
    this._fly = fly; this.telegraph(c > per - (this.warnT || 0.4) ? (c - (per - (this.warnT || 0.4))) / (this.warnT || 0.4) : 0);
    this.aimYaw = Math.atan2(this.tg[(c > per - 0.6 ? k + 1 : k) % this.tg.length][0] - this.home.x, this.tg[(c > per - 0.6 ? k + 1 : k) % this.tg.length][2] - this.home.z);
  }
  animate(dt) { const h = this.rig.head; if (h && this.aimYaw != null) { const want = this.aimYaw - this.yaw; h.rotation.y += Math.atan2(Math.sin(want - h.rotation.y), Math.cos(want - h.rotation.y)) * Math.min(1, dt * 8); } this.eyeAnim(this.rig.eyes); }
}

// ================================================================== 13. Sparklet Swarm (lissajous knot of sparks)
function mSwarm(kit, part) {
  const n = clamp(Math.round(num(part?.props?.count, 6)), 2, 12); const g = kit.group(); const sparks = [];
  for (let i = 0; i < n; i++) { const s = kit.group(); const c = kit.sphere(0.18, glowMat(kit, 0xfff27a, 1.4)); c.geometry.translate(0, -0.18, 0); c.castShadow = false; s.add(c); for (let j = 0; j < 3; j++) { const sp = kit.cone(0.05, 0.3, glowMat(kit, CYAN, 1), 4); sp.geometry.translate(0, -0.15, 0); sp.rotation.set(j * 2.1, j, 0); sp.castShadow = false; s.add(sp); } g.add(s); sparks.push(s); }
  const root = new THREE.Group(); root.add(g); const r = { root, base: g, spin: g, inner: g, sparks, h: 1 }; root.userData.rig = r;
  for (let i = 0; i < n; i++) { const p = swarmPose(0, i, n, part?.props || {}); sparks[i].position.set(p[0], p[1], p[2]); }
  return root;
}
function swarmPose(T, i, n, pp) { const A = Math.max(0.5, num(pp.width, 3)), B = Math.max(0.5, num(pp.depth, 2)), H = Math.max(0, num(pp.rise, 1)), per = Math.max(1, num(pp.period, 5)); const t = TAU * T / per + (TAU * i) / n; return [A * Math.sin(t), 1.2 + H * Math.sin(3 * t) * 0.5, B * Math.sin(2 * t)]; }
class SparkletSwarm extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6 }); this.unkillable = true; this.stompable = false; this.noContact = true; this.n = clamp(Math.round(num(this.props.count, 6)), 2, 12); }
  cycleLen() { return this.period(Math.max(1, num(this.props.period, 5)), 8); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const pp = { ...this.props, period: this._cycleLen }, p = this.ctx.player, sp = this.rig.sparks || [];
    for (let i = 0; i < this.n; i++) {
      const q = swarmPose(T, i, this.n, pp); const [wx, wz] = LOCAL(this.homeYaw, q[0], q[2]);
      if (sp[i]) sp[i].position.set(q[0], q[1], q[2]);
      const x=this.home.x+wx,y=this.home.y+q[1],z=this.home.z+wz;
      if(hazardTouches(p,x,y,z,.18*(sp[i]?.scale.x??1)))this.hurtPlayer(1,.7,v1.set(x,y,z));
    }
  }
  animate(dt) { (this.rig.sparks || []).forEach((s, i) => { s.rotation.y += dt * (4 + i); s.scale.setScalar(1 + Math.sin(this.t * 9 + i) * 0.15); }); }
}

// ================================================================== 14. Echo Trooper (replays your route, delayed)
function mEcho(kit) {
  const r = rigOf(kit, 1.5); const I = r.inner; const holo = kit.mat(0x7ff5ff, { transparent: true, opacity: 0.6, emissive: 0x39e6ff, emissiveIntensity: 0.9, depthWrite: false });
  I.add(at(kit.roundedBox(0.7, 0.8, 0.5, 0.15, holo), 0, 0.45, 0)); I.add(at(kit.sphere(0.3, holo), 0, 1.15, 0));
  for (const s of [-1, 1]) { I.add(at(kit.cyl(0.08, 0.08, 0.45, holo, 6), s * 0.18, 0, 0)); I.add(at(kit.cyl(0.07, 0.07, 0.5, holo, 6), s * 0.45, 0.55, 0, 0, 0, s * 0.3)); }
  I.add(at(visor(kit, 0.42, 0.12, ORANGE), 0, 1.4, 0.25)); r.eyes = null;
  const scan = []; for (let i = 0; i < 3; i++) { const l = at(kit.box(0.9, 0.02, 0.6, glowMat(kit, CYAN, 1.2)), 0, 0.3 + i * 0.4, 0); l.castShadow = false; I.add(l); scan.push(l); }
  return finishRig(r, { scan });
}
class EchoTrooper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.5 }); const pp = this.props; this.lag = clamp(num(pp.delay, 2), 0.5, 6); this.wake = Math.max(1, num(pp.wake, 8)); this.buf = []; this.awake = false; this.fadeT = 0; }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const p = this.ctx.player, t = this.ctx.time || 0;
    if (!this.awake) {
      this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
      if (p?.pos && !p.dead && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < this.wake) { this.awake = true; this.t0 = t; this.sfx('warp', { pitch: 1.4, volume: 0.4 }); this.showAlert?.(0.6); }
      return;
    }
    if (p?.pos && !p.dead) this.buf.push([t, p.pos.x, p.pos.y, p.pos.z, p.yaw ?? 0]);
    while (this.buf.length > 2 && this.buf[1][0] <= t - this.lag) this.buf.shift();
    const head = this.buf[0];
    if (head && head[0] <= t - this.lag) this.place(head[1], head[2], head[3], head[4], dt, { turnRate: Infinity, air: true });
    if (p?.dead) { this.buf.length = 0; this.awake = false; this._placed = false; }
  }
  onStomp(p, ctx) { this.buf.length = 0; return super.onStomp(p, ctx); }
  animate(dt) { (this.rig.scan || []).forEach((l, i) => { l.position.y = 0.1 + mod(this.t * 0.8 + i * 0.33, 1) * 1.4; }); this.setOpacity?.(this.awake ? 1 : 0.35); }
}

// ================================================================== defs
// X types shrug off every hit but a blast: an explosion counts as a power star (bombs are the maker's "off switch" for a hazard)
for (const C of [PulsePylon, LaserSkimmer, Sweepbot, PulsarPress, SparkletSwarm, CometCar, Shuttlebug, CometTrain]) {
  const base = C.prototype.onHit; if (typeof base !== 'function') continue;
  C.prototype.onHit = function onHit(hit, ctx) { return base.call(this, this.unkillable && hit?.kind === 'explosion' ? { ...hit, kind: 'star' } : hit, ctx); };
}
const ROUTE = {
  shape: CS('Route', ['loop', 'circle', 'line'], 'loop', 'Loop: a rectangle (ports at the corners). Circle: four ports round a circle. Line: there and back'),
  width: CN('Loop width (m)', 10, 2, 64, 0.5, 'Rectangle width'), depth: CN('Loop depth (m)', 8, 2, 64, 0.5, 'Rectangle depth'),
  radius: CN('Circle radius (m)', 6, 1, 32, 0.5, 'Circle route radius'), length: CN('Line length (m)', 12, 2, 64, 0.5, 'Line route length'),
};
export const COURSE = [
  CW({ id: 'orbitkin_shell', label: 'Orbitkin Shell', size: [6, 3, 6], touch: 'S', tags: ['moons', 'orbit', 'ring', 'shell', 'tiny', 'area denial'],
    description: 'A pebble planet circled by tiny Orbitkin moons on tilted rings: the gaps in the ring are your way through. Stomp a moon for a bounce.',
    props: { count: CN('Moons per ring', 6, 1, 12, 1, 'How many slots on each ring'), gaps: CN('Gaps', 1, 0, 6, 1, 'Empty slots left in each ring'), radius: CN('Orbit radius (m)', 3, 1, 16, 0.25, 'Ring radius'), period: CN('Lap time (s)', 5, 1, 60, 0.5, 'Seconds per orbit'), incline: CN('Tilt (deg)', 30, 0, 80, 5, 'How steeply each ring is tilted'), layers: CS('Rings', ['one', 'two'], 'one', 'Two: a second ring crosses the first and turns the other way') },
    buildMesh: (part, kit) => { const g = mOrbitAnchor(kit); const R = num(part.props?.radius, 3); const ring = ringFlat(kit, R, 0.03, glowMat(kit, ORANGE, 0.5)); ring.position.y = 1.3; ring.rotation.x = num(part.props?.incline, 30) * Math.PI / 180; g.add(ring); return g; },
    create: (part, ctx) => new OrbitkinShell(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.radius, 3), 1.3) }),
  CW({ id: 'orbitkin', label: 'Orbitkin', size: [0.6, 0.6, 0.6], touch: 'S', hidden: true, tags: ['moon', 'tiny'], description: 'Tiny moon of an Orbitkin Shell.', buildMesh: (part, kit) => mOrbitkin(kit), create: (part, ctx) => new Orbitkin(part, ctx) }),
  CW({ id: 'pulse_pylon', label: 'Pulse Pylon', size: [1.1, 1.6, 1.1], touch: 'X', tags: ['beat', 'ring', 'shockwave', 'jump rope', 'floor hazard'],
    description: 'Beacon that sends a violet ring rolling across the floor every cycle: jump it like a skipping rope. Stomp its top to skip its next pulse.',
    props: { period: CN('Every (s)', 2.4, 0.6, 20, 0.1, 'Seconds between rings'), maxRadius: CN('Reach (m)', 7, 1.5, 30, 0.5, 'How far each ring travels'), ringSpeed: CN('Ring speed (m/s)', 5, 1, 20, 0.5, 'How fast the ring spreads'), ringHeight: CN('Ring height (m)', 0.45, 0.2, 2, 0.05, 'Height of the ring above the floor') },
    buildMesh: (part, kit) => mPylon(kit), create: (part, ctx) => new PulsePylon(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.maxRadius, 7), 0.1, 0xb48cff) }),
  CW({ id: 'shuttlebug', label: 'Shuttlebug', size: [2.2, 1.2, 2.4], touch: 'P', tier: 1, tags: ['ride', 'platform', 'shuttle', 'route', 'large', 'stepping stone'],
    description: 'Cargo beetle-shuttle that flies a set route and docks at each port for a moment. Ride its back; at the last port its hatch swings open (glowing warning first).',
    props: { ...ROUTE, speed: CN('Speed (m/s)', 3, 0.3, 12, 0.1, 'Flying speed'), dock: CN('Dock time (s)', 1.5, 0, 10, 0.1, 'Pause at each port'), altitude: CN('Height (m)', 0, -4, 20, 0.25, 'Route height above where you placed it'), dump: CB('Opens at last port', true, 'Off: a plain ride that never drops you') },
    colliders: () => [box(1.9, 0.5, 2.3, [0, 0.2, 0])],
    buildMesh: (part, kit) => mShuttle(kit), create: (part, ctx) => new Shuttlebug(part, ctx), editorGizmo: (part) => { const r = routePts(part.props || {}); return gLine(r.pts.map(([x, y, z]) => [x, 0.2, z]), 0x7fd3ff, r.closed); } }),
  CW({ id: 'laser_skimmer', label: 'Laser Skimmer', size: [1, 1.2, 6], touch: 'B', tags: ['laser', 'beam', 'fence', 'twin', 'rail', 'gap guard'],
    description: 'Twin emitters sliding side to side in step, a red laser fence strung between them. Low beam: jump it. High beam: duck or slide under. Stomp the near emitter to cut the beam for 3 s.',
    props: { beamLen: CN('Beam length (m)', 6, 1, 30, 0.5, 'Distance to the twin emitter'), range: CN('Slide width (m)', 6, 0, 30, 0.5, 'Total side-to-side travel'), period: CN('Period (s)', 4, 0.6, 30, 0.1, 'Seconds per full slide'), beam: CS('Beam', ['low', 'high'], 'low', 'Low: jump over. High: crouch-slide under') },
    buildMesh: (part, kit) => mSkimmer(kit, part), create: (part, ctx) => new LaserSkimmer(part, ctx), editorGizmo: (part) => { const h = num(part.props?.range, 6) / 2; return gLine([[-h, 0.1, 0], [h, 0.1, 0]], 0xff6b6b); } }),
  CW({ id: 'gyro_sentinel', label: 'Gyro Sentinel', size: [3.6, 2.2, 3.6], touch: '', tier: 2, tags: ['shield', 'spin', 'guard', 'large', 'trick'],
    description: 'Sentinel spinning two hard-light shield arcs around its core. Touching a shield hurts and its crown is spiked: slip in through a gap, then dive, spin or shoot the core (2 hits).',
    props: { rpm: CN('Turns per minute', 12, 1, 60, 1, 'Spin speed'), arc: CN('Shield width (deg)', 120, 20, 170, 5, 'Width of each of the two shields; the gaps are what is left'), dir: CS('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), hp: CN('Hits', 2, 1, 9, 1, 'Hits to defeat the core') },
    buildMesh: (part, kit) => mGyro(kit, part), create: (part, ctx) => new GyroSentinel(part, ctx), editorGizmo: () => gCircle(1.8, 0.1, 0x39e6ff) }),
  CW({ id: 'comet_train', label: 'Comet Train', size: [8, 2, 8], scaleMode: 'none', touch: 'PX', tier: 1, tags: ['comet', 'ice', 'train', 'ride', 'platform', 'giant'],
    description: 'A blazing comet towing a train of ice chunks around a long ellipse. Hop on the chunks and ride; never touch the burning head.',
    props: { cars: CN('Cars', 5, 3, 8, 1, 'Head plus ice chunks'), a: CN('Ellipse width (m)', 10, 3, 60, 0.5, 'Half-width of the ellipse'), b: CN('Ellipse depth (m)', 6, 2, 60, 0.5, 'Half-depth of the ellipse'), speed: CN('Speed (m/s)', 3, 0.5, 15, 0.25, 'Train speed'), altitude: CN('Height (m)', 1.5, 0, 30, 0.25, 'Height of the track above the part') },
    buildMesh: (part, kit) => mCometAnchor(kit), create: (part, ctx) => new CometTrain(part, ctx),
    editorGizmo: (part) => { const a = num(part.props?.a, 10), b = num(part.props?.b, 6), y = num(part.props?.altitude, 1.5), pts = []; for (let i = 0; i < 48; i++) { const t = (i / 48) * TAU; pts.push([Math.sin(t) * a, y, Math.cos(t) * b - b]); } return gLine(pts, 0x9feaff, true); } }),
  CW({ id: 'comet_chunk', label: 'Comet Chunk', size: [2.2, 0.8, 2.2], touch: 'P', hidden: true, tags: ['ice', 'platform'], description: 'Ice car of a Comet Train.', colliders: () => [box(2.2, 0.6, 2.2, [0, 0.2, 0])], buildMesh: (part, kit) => mCometChunk(kit), create: (part, ctx) => new CometCar(part, ctx, false) }),
  CW({ id: 'comet_head', label: 'Comet Head', size: [1.6, 1.6, 1.6], touch: 'HX', hidden: true, tags: ['comet', 'fire'], description: 'Burning head of a Comet Train.', buildMesh: (part, kit) => mCometHead(kit), create: (part, ctx) => new CometCar(part, ctx, true) }),
  CW({ id: 'airlock_lurker', label: 'Airlock Lurker', size: [1.2, 1.1, 1.4], touch: 'HS', tags: ['doorway', 'ambush', 'lunge', 'timing gate'],
    description: 'Purple gulper hiding in a doorway. On its beat it glows, lunges forward and snaps; then it sits out, tired, before slurping back. Run past right after the snap, or stomp it while it rests.',
    props: { period: CN('Cycle (s)', 3, 1.5, 20, 0.1, 'Seconds per hide-lunge-rest cycle'), dist: CN('Lunge (m)', 2.6, 0.5, 8, 0.1, 'How far it lunges'), hide: CN('Hidden (s)', 0.9, 0, 10, 0.1, 'Time out of sight at the start of each cycle') },
    buildMesh: (part, kit) => mLurker(kit), create: (part, ctx) => new AirlockLurker(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, -0.6], [0, 0.1, num(part.props?.dist, 2.6)]], 0xff6b6b) }),
  CW({ id: 'mag_hopper', label: 'Mag Hopper', size: [0.6, 0.6, 0.6], touch: 'B', tags: ['magnet', 'hop', 'plates', 'springboard', 'tiny', 'stepping stone'],
    description: 'Tiny magnet that hops from metal plate to metal plate in a fixed order, one hop per beat. Land on it for a big spring; it never hurts.',
    props: { pads: CN('Plates', 4, 2, 12, 1, 'How many plates it visits'), spacing: CN('Spacing (m)', 2.5, 1, 10, 0.25, 'Distance between plates'), pattern: CS('Pattern', ['square', 'line', 'zigzag'], 'square', 'Square: a closed ring. Line / zigzag: there and back'), period: CN('Hop every (s)', 1, 0.4, 10, 0.1, 'Time per hop'), height: CN('Hop height (m)', 1.6, 0.3, 8, 0.1, 'Arc height'), bounce: CN('Bounce height (m)', 6, 1, 14, 0.5, 'How high it springs you') },
    buildMesh: (part, kit) => mHopper(kit), create: (part, ctx) => new MagHopper(part, ctx), editorGizmo: (part) => { const h = hopperPads(part.props || {}); return gLine(h.pts.map(([x, z]) => [x, 0.1, z]), 0x3c6ad8, h.closed); } }),
  CW({ id: 'drift_jelly', label: 'Drift Jelly', size: [1.2, 1.2, 1.2], touch: 'HS', tags: ['jellyfish', 'water', 'blob', 'swim', 'lap', 'patrol'],
    description: 'Space jelly that swims the same lap forever: an upright loop (made for floating water blobs) or a flat circle. Tendrils sting; its soft bell can be stomped.',
    props: { radius: CN('Lap radius (m)', 2.5, 0.5, 16, 0.25, 'Size of the lap'), period: CN('Lap time (s)', 6, 1, 60, 0.5, 'Seconds per lap'), plane: CS('Lap', ['upright', 'flat'], 'upright', 'Upright: a loop up and over. Flat: a horizontal circle') },
    buildMesh: (part, kit) => mJellyC(kit), create: (part, ctx) => new DriftJelly(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.radius, 2.5), 0, 0xff9ad8, part.props?.plane === 'flat' ? 'xz' : 'xy') }),
  CW({ id: 'sweepbot', label: 'Sweepbot', size: [1.8, 1.2, 1.6], touch: 'PX', tier: 1, tags: ['cleaner', 'robot', 'rows', 'push', 'patrol', 'large'],
    description: 'Deck-cleaning robot that sweeps a rectangle in back-and-forth rows. It never hurts, but its brush drum shoves you ahead of it, off edges if you let it. Ride its roof.',
    props: { width: CN('Row length (m)', 8, 2, 64, 0.5, 'Length of each row'), depth: CN('Area depth (m)', 8, 2, 64, 0.5, 'Depth of the swept area'), rowGap: CN('Row gap (m)', 2.5, 1, 10, 0.25, 'Distance between rows'), speed: CN('Speed (m/s)', 2, 0.3, 8, 0.1, 'Sweeping speed'), push: CN('Push', 7, 0, 20, 0.5, 'How hard the brush shoves') },
    colliders: () => [box(1.8, 0.95, 1.4, [0, 0.15, 0])],
    buildMesh: (part, kit) => mSweep(kit), create: (part, ctx) => new Sweepbot(part, ctx), editorGizmo: (part) => { const w = num(part.props?.width, 8), d = num(part.props?.depth, 8), g = Math.max(1, num(part.props?.rowGap, 2.5)), pts = []; for (let z = 0, i = 0; z <= d + 1e-6; z += g, i++) { if (i % 2) pts.push([w, 0.1, z], [0, 0.1, z]); else pts.push([0, 0.1, z], [w, 0.1, z]); } return gLine(pts); } }),
  CW({ id: 'pulsar_press', label: 'Pulsar Press', size: [2.6, 1.6, 2.6], touch: 'PX', tier: 2, tags: ['crusher', 'press', 'slam', 'ceiling', 'giant', 'march'],
    description: 'Giant press that slams down on a glowing mark, rises, then slides to the next mark along its row, there and back. Its eyes and the mark light up before each slam. Its roof is a lift.',
    props: { slots: CN('Marks', 3, 1, 12, 1, 'How many slam marks in its row'), spacing: CN('Spacing (m)', 3, 1.5, 12, 0.25, 'Distance between marks'), height: CN('Lift (m)', 4, 1.5, 12, 0.25, 'Height it hangs above the floor'), rest: CN('Rest (s)', 0.8, 0.2, 5, 0.1, 'Time on the floor after a slam') },
    colliders: () => [box(2.4, 1.45, 2.4, [0, 0.15, 0])],
    buildMesh: (part, kit) => mPress(kit), create: (part, ctx) => new PulsarPress(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, 0], [0, 0.1, (num(part.props?.slots, 3) - 1) * num(part.props?.spacing, 3)]], 0xb48cff) }),
  CW({ id: 'satellite_lobber', label: 'Satellite Lobber', size: [1, 1.4, 1], touch: 'S', tags: ['mortar', 'lob', 'dish', 'shooter', 'artillery'],
    description: 'Dish turret that lobs a blazing shell at each of its marked targets in turn. The target mark glows brighter as the shell falls. Stomp the dish.',
    props: { targets: CN('Targets', 3, 1, 8, 1, 'How many landing marks'), near: CN('Nearest (m)', 3, 1.5, 30, 0.5, 'Distance of the first mark'), far: CN('Farthest (m)', 9, 1.5, 40, 0.5, 'Distance of the last mark'), spread: CN('Spread (deg)', 40, 0, 180, 5, 'Fan angle of the marks'), period: CN('Shot every (s)', 2.2, 0.8, 20, 0.1, 'Seconds between shells'), flight: CN('Flight time (s)', 1.2, 0.4, 5, 0.1, 'Seconds in the air'), blast: CN('Blast radius (m)', 1.3, 0.6, 4, 0.1, 'Size of each landing blast'), arc: CN('Arc height (m)', 5, 1, 20, 0.5, 'Peak of the lob') },
    buildMesh: (part, kit) => mLobber(kit), create: (part, ctx) => new SatelliteLobber(part, ctx), editorGizmo: (part) => gGroup(...lobTargets(part.props || {}).map(([x, z]) => { const c = gCircle(num(part.props?.blast, 1.3), 0.1, 0xff8a1f); c.position.set(x, 0, z); return c; })) }),
  CW({ id: 'sparklet_swarm', label: 'Sparklet Swarm', size: [6, 2.5, 4], scaleMode: 'none', touch: 'HX', tags: ['swarm', 'sparks', 'electric', 'knot', 'tiny'],
    description: 'A knot of crackling sparks chasing each other round a figure-of-eight around their anchor. Read the knot and slip through where it thins.',
    props: { count: CN('Sparks', 6, 2, 12, 1, 'How many sparks'), width: CN('Width (m)', 3, 0.5, 16, 0.25, 'Half-width of the knot'), depth: CN('Depth (m)', 2, 0.5, 16, 0.25, 'Half-depth of the knot'), rise: CN('Rise (m)', 1, 0, 6, 0.25, 'Up-down wobble'), period: CN('Lap time (s)', 5, 1, 40, 0.5, 'Seconds per lap') },
    buildMesh: (part, kit) => mSwarm(kit, part), create: (part, ctx) => new SparkletSwarm(part, ctx), editorGizmo: (part) => { const pts = []; for (let i = 0; i < 64; i++) pts.push(swarmPose((i / 64) * 5, 0, 1, { ...(part.props || {}), period: 5 })); return gLine(pts, 0xfff27a, true); } }),
  CW({ id: 'echo_trooper', label: 'Echo Trooper', size: [1, 1.5, 1], touch: 'HS', tier: 2, beat: false, tags: ['hologram', 'chaser', 'echo', 'replay'],
    description: 'Hologram trooper that wakes when you come near, then retraces your exact route a couple of seconds behind you. Keep moving, never double back; stomp it from above.',
    props: { delay: CN('Delay (s)', 2, 0.5, 6, 0.25, 'How far behind you it follows'), wake: CN('Wake range (m)', 8, 1, 40, 0.5, 'How close you come before it starts') },
    buildMesh: (part, kit) => mEcho(kit), create: (part, ctx) => new EchoTrooper(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.wake, 8), 0.1, 0x39e6ff) }),
];
