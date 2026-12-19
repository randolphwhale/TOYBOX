import {kartOf} from '../../play/contactShape.js';
// fern Wave 4: clockwork obstacle-course beasts of Thunderfern Valley (docs/V3_WAVE4.md directive 1, franchises_A.md 7.3).
// Every one is a pure function of the behaviour clock (enemies_more.js Clockwork / ClockworkRig: ctx.time + phase, no dice),
// accepts phase / warn / sync:'beat' / respawn / combat, and the rule verbs motionStart / motionStop / motionReverse.
//
// Roster (new clockwork types; the 18 reactive Pecking-Order beasts in enemies.js cover chaser (Nipper, Terror Bird), area
// denial (Tar Blob, Lava Newt) and lobber (Spitter Frill) in their native, reactive way):
// | id                   | movement pattern                              | size  | structural role in a course             | touch |
// | fern_cw_herd_grazer  | nose-to-tail herd on a route, stops to graze  | giant | platform you ride (backs)               | P     |
// | fern_cw_stampede     | rows sweep a lane every period after a rumble | large | timing gate (cross between runs / hop backs) | HB |
// | fern_cw_vine_shuttler| climbs up and down its own vine               | normal| patrol on a climbable (share the vine)  | SH    |
// | fern_cw_dragonfly    | hovers a route, stops at each end             | large | gap ferry (hang under it)               | X     |
// | fern_cw_snapjaw      | floats a water lap, jaw opens on the beat     | large | timed stepping stone                    | P/H   |
// | fern_cw_pollen_puffer| inflates in place, bursts on a timer          | normal| bounce pad, then area denial (spores)   | S B H |
// | fern_cw_dung_beetle  | pushes a giant ball along a route, back again | normal| floor hazard + moving step (the ball)   | S     |
// | fern_cw_plummet_sloth| hangs high, drops on a schedule, climbs back  | large | ceiling crusher, then a lift            | H P   |
// | fern_cw_trilo_march  | conga of curling bugs; curl on slopes / timer | tiny  | swarm                                   | S/H   |
// | fern_cw_geyser_frog  | hops pad to pad along a line, one hop a beat  | tiny  | moving springboard                      | B     |
// | fern_cw_pterodrift   | wide circle overhead, drops rocks at marks    | large | projectile lobber (bomber)              | S     |
// | fern_cw_lava_skipper | arcs across a gap and back, splash on landing | tiny  | gap guard                               | HX    |
// | fern_cw_frill_sentry | sweeps an arc, yawns (frill down) at each end | normal| shield: needs timing or a flank         | S/H   |
// Every (pattern, role) pair is different; sizes cover tiny / normal / large / giant.
import * as THREE from 'three';
import { Clockwork, ClockworkRig, routePath, routeLocalPts } from '../../parts/enemies_more.js';
import { fwd, yawOf, num } from '../../parts/enemies_base.js';
import { buildTimeline, evalTimeline, walkableExtent } from '../../systems/behaviors.js';
import { makePath } from '../../motion/Path.js';
import { box, climbVolume } from '../../collision/shapes.js';
import { alertMark } from '../../parts/enemies_models.js';
import { dino, animDino, FERN, F_, hornZ, frond } from './models.js';

const TAU = Math.PI * 2;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];

// ------------------------------------------------------------------ props + def helpers (same vocabulary as the meadow clockwork set)
export const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
export const CB = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
export const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
export const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const TOUCH_TEXT = { S: 'Stomp it.', B: 'Bounce pad: landing on it springs you up.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
function cwProps(o) {
  const p = {
    phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0, 0.5 or 1/N steps for alternating or wave patterns'),
    warn: CN('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it shakes, glows or rumbles before each change'),
    sync: CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music tempo'),
    beats: CN('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'),
    respawn: CS('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time (it always comes back on retry)'),
    respawnTime: CN('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
    combat: CB('Weapons defeat it', false, 'Off: a pure stomp-and-dodge obstacle that weapons bounce off'),
  };
  if (o.bounce != null) p.bounce = CN('Bounce height (m)', o.bounce, 1, 12, 0.5, 'How high it springs you when you land on it');
  if (o.noSync) { delete p.sync; delete p.beats; }
  return p;
}
const ROUTE_PROPS = (len = 10, shape = 'line') => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], shape, 'Line: straight ahead. Loop: a rectangle beside the part. Circle: around a centre beside it. Track: a named Path Track'),
  length: CN('Line length (m)', len, 1, 64, 0.5, 'Route length for the Line shape'),
  width: CN('Loop width (m)', 10, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: CN('Loop depth (m)', 8, 1, 64, 0.5, 'Rectangle depth for the Loop shape'),
  radius: CN('Circle radius (m)', 5, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: CT('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
// movement pattern per def (the roster table above, machine-readable for dev/qa/w4_fern.mjs and the palette)
const PATTERN = { fern_cw_herd_grazer: 'route + graze stops', fern_cw_stampede: 'lane sweep on a period', fern_cw_vine_shuttler: 'vertical shuttle', fern_cw_dragonfly: 'hover route, end stops',
  fern_cw_snapjaw: 'floating lap, jaw on the beat', fern_cw_pollen_puffer: 'inflate in place', fern_cw_dung_beetle: 'push a ball there and back', fern_cw_plummet_sloth: 'drop and climb',
  fern_cw_trilo_march: 'conga line, curl wave', fern_cw_geyser_frog: 'hop pad to pad', fern_cw_pterodrift: 'overhead circle', fern_cw_lava_skipper: 'arc across a gap', fern_cw_frill_sentry: 'sweep an arc' };
const CWD = (o) => ({ coursePattern: PATTERN[o.id],
  category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: true,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o, description: o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH_TEXT[t]).join(' ') : '') + ' Same every attempt.',
  tags: ['fern', 'clockwork', 'obstacle course', 'course', 'pattern', 'jungle', ...(o.tags || [])],
  props: { ...(o.props || {}), ...(o.hidden ? {} : cwProps(o)) },
});
// hidden member parts (spawned by a rig): no palette entry, props come from the rig
const MEMBER = (o) => ({ category: 'enemies', scaleMode: 'uniform', hidden: true, clockwork: true, tags: ['fern', 'clockwork', ...(o.tags || [])], props: {}, ...o });

// rig = enemies_models.makeRig (root/base/spin/inner); extras land on the rig object (this.rig.<name> at play time)
function rig(kit, h, build) {
  const F = F_(kit); const r = F.rigBase(h);
  const res = build(F, r) || {};
  if (res.g) r.inner.add(res.g);
  r.root.userData.fern = res.refs || null;
  return r.root;
}
const dinoRig = (kit, h, o, extra) => rig(kit, h, (F, r) => { const d = dino(kit, o); if (extra) extra(d, F, r); return d; });

// editor gizmos (part-local, unscaled)
const gMat = (c) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthTest: false });
function gLine(pts, c = 0x7fd3ff, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), gMat(c)); }
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const gRoute = (part, c = 0x7fd3ff, y = 0.1) => { const r = routeLocalPts({ ...part.props, shape: part.props?.shape === 'track' ? 'line' : part.props?.shape }); return gLine(r.pts.map(([x, , z]) => [x, y, z]), c, r.closed); };
const fwdLine = (len, c = 0x7fd3ff, y = 0.1) => gLine([[0, y, 0], [0, y, len]], c);
function decal(kit, r, color, opacity = 0.45) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false })); m.renderOrder = 2; m.castShadow = false; return m; }

// path position at arc s with travel sign; out = {x, y, z, yaw}
function onPath(path, s, dir, out) { const p = path.at(s, v1); const t = path.tangentAt(s, v2); out.x = p.x; out.y = p.y; out.z = p.z; out.yaw = Math.hypot(t.x, t.z) > 1e-4 ? yawOf(t.x * dir, t.z * dir) : null; out.ty = t.y * dir; return out; }
// arc distance travelled on a route with a stop of `stop` s every `walk` s
function stopGo(T, speed, walk, stop) { const cyc = walk + stop, k = Math.floor(T / cyc), c = T - k * cyc; return speed * (k * walk + Math.min(c, walk)); }
function sOnRoute(u, L, closed) { if (closed) return { s: mod(u, L), dir: 1 }; const m = mod(u, 2 * L); return m <= L ? { s: m, dir: 1 } : { s: 2 * L - m, dir: -1 }; }

// ============================================================================ 1. Herd Grazer (giant, P)
class HerdGrazer extends ClockworkRig {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props;
    this.count = clamp(Math.round(num(pp.count, 3)), 1, 8); this.spacing = Math.max(2, num(pp.spacing, 5)); this.speed = Math.max(0.2, num(pp.speed, 1.4));
    this.walkT = Math.max(0.5, num(pp.walk, 6)); this.graze = Math.max(0, num(pp.graze, 2.5));
  }
  spawnAll() {
    this.path = routePath(this.ctx, this.part, this.pos, this.yaw); this.L = Math.max(0.01, this.path.length);
    this.clock.T0 = this.phase * (this.walkT + this.graze);
    for (let i = 0; i < this.count; i++) { const q = this.sAt(this.clock.now(), i); const p = this.path.at(q.s, v1); const e = this.spawnMember('fern_cw_grazer_calf', p, this.yaw); if (e) e.slot = i; }
  }
  sAt(T, slot) { return sOnRoute(stopGo(T, this.speed, this.walkT, this.graze) - slot * this.spacing, this.L, this.path.closed); }
  grazing(T) { return this.graze > 0 && mod(T, this.walkT + this.graze) > this.walkT; }
}
class GrazerCalf extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2.2 }); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.unkillable = true; this.slot = 0; this._q = {}; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c?.path) return;
    const q = c.sAt(T, this.slot), o = onPath(c.path, q.s, q.dir, this._q);
    const y = this.groundY(o.x, o.z, o.y) ?? o.y; this.place(o.x, y, o.z, o.yaw ?? this.yaw, dt, { turnRate: 3 });
    this.grazeK = (this.grazeK || 0) + ((c.grazing(T) ? 1 : 0) - (this.grazeK || 0)) * Math.min(1, dt * 3);
  }
  animate(dt) { const r = this.object3D.userData.fern; const sp = Math.hypot(this.body.vel.x, this.body.vel.z); animDino(r, this.t, Math.min(1, sp / 1.2), { rate: 4, amp: 0.4, neckSway: 0.15 }); if (r?.neck) r.neck.rotation.x = 0.7 + this.grazeK * 1.3; }
}

// ============================================================================ 2. Stampede Lane (large, H + B on backs)
class Stampede extends ClockworkRig {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props;
    this.rows = clamp(Math.round(num(pp.rows, 2)), 1, 5); this.perRow = clamp(Math.round(num(pp.perRow, 3)), 1, 6);
    this.width = Math.max(2, num(pp.width, 8)); this.length = Math.max(4, num(pp.length, 24)); this.speed = Math.max(3, num(pp.speed, 12));
    this.periodS = Math.max(2, num(pp.period, 9)); this.rumble = clamp(num(pp.rumble, 2), 0, 6);
  }
  get P() { return this.props.sync === 'beat' ? Math.max(1, num(this.props.beats, 16)) * 60 / (this.ctx?.beat?.bpm || this.ctx?.level?.settings?.bpm || 120) : this.periodS; }
  spawnAll() {
    this.clock.T0 = this.phase * this.P;
    for (let r = 0; r < this.rows; r++) for (let k = 0; k < this.perRow; k++) {
      const lat = this.perRow > 1 ? (k / (this.perRow - 1) - 0.5) * (this.width - 2) : 0;
      const e = this.spawnMember('fern_cw_stampeder', this.pos, this.yaw); if (e) { e.lat = lat; e.back = r * 3.4 + (k % 2) * 1.3; }
    }
  }
  // seconds into the run (negative while the ground rumbles) and the run duration
  runT(T) { const c = mod(T, this.P); return c - this.rumble; }
  tick(dt) {
    const T = this.clock.now(), c = this.runT(T), p = this.ctx.player;
    const on = c > -this.rumble && c < (this.length + 3.4 * this.rows + 2) / this.speed;
    if (on !== this._on) { this._on = on; try { this.ctx.events?.emit?.('fernStampede', { entity: this, on }); } catch (e) {} }
    if (c < 0 && c > -this.rumble && p?.pos) {
      this._dustT = (this._dustT || 0) - dt;
      if (this._dustT <= 0) { this._dustT = 0.18; const s = (1 + c / this.rumble) * 3; for (const sx of [-1, 1]) { const [wx, wz] = LOCAL(this.yaw, sx * this.width * 0.4, -s); try { this.ctx.particles?.burst?.('dust', new THREE.Vector3(this.pos.x + wx, this.pos.y + 0.2, this.pos.z + wz), { count: 3, speed: 2 }); } catch (e) {} } }
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (d < this.length + 6 && (this._shT = (this._shT || 0) - dt) <= 0) { this._shT = 0.35; try { this.ctx.camera?.shake?.(0.05 + 0.1 * (1 + c / this.rumble), 200); } catch (e) {} }
    }
  }
}
class Stampeder extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.95, height: 1.9 }); this.unkillable = true; this.stompable = false; this.lat = 0; this.back = 0; this._shown = true; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c) return;
    const s = c.runT(T) * c.speed - this.back, vis = s >= 0 && s <= c.length;
    const [wx, wz] = LOCAL(c.yaw, this.lat, clamp(s, 0, c.length));
    const x = c.pos.x + wx, z = c.pos.z + wz, y = this.groundY(x, z, c.pos.y, 1.5, 3) ?? c.pos.y;
    this.place(x, y, z, c.yaw, dt, { snap: vis !== this._shown, turnRate: Infinity });
    if (vis !== this._shown) { this._shown = vis; this.object3D.visible = vis; this.noContact = !vis; if (vis) this.fx('dust', this.pos, { count: 6, speed: 3 }); }
    if (vis && (this._stepT = (this._stepT || 0) - dt) <= 0) { this._stepT = 0.25; this.fx('dust', this.pos, { count: 2, speed: 2 }); }
  }
  onStomp() { this.springStomp(this.bounceH); }
  onTouch() { this.hurtPlayer(1, 2.2); }
  animate(dt) { const r = this.object3D.userData.fern; animDino(r, this.t, this._shown ? 1 : 0, { rate: 16, amp: 0.8, headPitch: 0.25 }); }
}

// ============================================================================ 3. Vine Shuttler (normal, S from above, H)
class VineShuttler extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.9 }); const pp = this.props; this.H = Math.max(1, num(pp.height, 5)); this.speed = Math.max(0.2, num(pp.speed, 1.6)); this.pause = Math.max(0, num(pp.pause, 0.6)); }
  init() {
    this.tl = buildTimeline([0, this.H], this.H, { speed: this.speed, endWait: this.pause });
    if (this.props.vine !== false) { try { const [wx, wz] = LOCAL(this.homeYaw, 0, -0.32); this.vine = this.ctx.spawn?.('fern_climb_vine', { pos: [this.home.x + wx, this.home.y, this.home.z + wz], yawRad: this.homeYaw, props: { length: this.H + 1.6, sway: 0 } }); } catch (e) {} }
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {}));
    this.place(this.home.x, this.home.y + 0.1 + r.s, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    this.climbDir = r.dir; this.telegraph(r.dir === 0 && r.waitLeft < this.warnT ? 1 - r.waitLeft / Math.max(1e-3, this.warnT) : 0);
  }
  animate(dt) { const r = this.object3D.userData.fern; if (!r) return; const m = this.climbDir ? 1 : 0; r.arms.forEach((a, i) => { a.rotation.x = -1.6 + Math.sin(this.t * 9 + i * Math.PI) * 0.6 * m; }); r.legs.forEach((l, i) => { l.rotation.x = -0.6 + Math.sin(this.t * 9 + i * Math.PI) * 0.5 * m; }); if (r.tail) r.tail.rotation.y = Math.sin(this.t * 3) * 0.6; }
}

// ============================================================================ 4. Dragonfly Ferry (large, X: hang under it)
class DragonflyFerry extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 0.9 }); const pp = this.props; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.unkillable = true; this.speed = Math.max(0.3, num(pp.speed, 3)); this.stop = Math.max(0, num(pp.stop, 1.6)); }
  init() {
    this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); const L = Math.max(0.01, this.path.length);
    this.tl = buildTimeline(this.path.closed ? [0] : [0, L], L, { closed: this.path.closed, speed: this.speed, endWait: this.stop, waits: this.path.closed ? this.stop : 0 });
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const o = onPath(this.path, r.s, r.dir || r.lastDir || 1, this._q || (this._q = {}));
    this.place(o.x, o.y + Math.sin(T * 3) * 0.08, o.z, o.yaw ?? this.yaw, dt, { turnRate: 4, air: true }); this.moving = r.dir !== 0;
  }
  animate(dt) { const w = this.rig.wings; if (w) for (const [i, m] of w.entries()) m.rotation.z = (i % 2 ? -1 : 1) * Math.sin(this.t * 48 + i) * 0.35; }
}

// ============================================================================ 5. Snapjaw Log (large, P closed / H open)
class Snapjaw extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.0, height: 0.7 }); const pp = this.props; this.noContact = true; this.stompable = false; this.unkillable = true; this.contactDamage = 0; this.speed = Math.max(0, num(pp.speed, 1.2)); this.shut = Math.max(0.3, num(pp.closed, 2.5)); this.openS = Math.max(0.3, num(pp.open, 1.2)); this.jaw = 0; }
  init() { this.path = this.speed > 0 ? routePath(this.ctx, this.part, this.home, this.homeYaw) : null; }
  cycleLen() { return this.period(this.shut + this.openS, 4); }
  clockStep(T, dt) {
    let x = this.home.x, y = this.home.y, z = this.home.z, yaw = this.homeYaw;
    if (this.path) { const q = sOnRoute(this.speed * T, Math.max(0.01, this.path.length), this.path.closed), o = onPath(this.path, q.s, q.dir, this._q || (this._q = {})); x = o.x; y = o.y; z = o.z; if (o.yaw != null) yaw = o.yaw; }
    const P = this._cycleLen, k = P / (this.shut + this.openS), c = mod(T, P), shutK = this.shut * k, warn = Math.min(this.warnT * 2, shutK * 0.5);
    const open = c > shutK, w = !open && c > shutK - warn ? (c - (shutK - warn)) / warn : 0;
    this.jaw += ((open ? 1 : w * 0.15) - this.jaw) * Math.min(1, dt * 14); this.telegraph(w);
    this.place(x, y + Math.sin(T * 1.7) * 0.05, z, yaw, dt, { turnRate: 3, air: true });
    if (open !== this.isOpen) { this.isOpen = open; this.sfx(open ? 'crusher' : 'kick', { pitch: open ? 0.7 : 1.2, volume: 0.5 }); this.poke(open ? 0.5 : -0.6); }
    const p = this.ctx.player;
    if (open && p?.grounded && p.groundCollider?.owner === this) { this.hurtPlayer(1, 1.2); try { p.bounce?.(9); } catch (e) {} }
  }
  animate() { const j = this.rig.jaw; if (j) j.rotation.x = -this.jaw * 0.9; }
}

// ============================================================================ 6. Pollen Puffer (normal: S deflated, B burst cloud, H spores)
class PollenPuffer extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.1, bounce: 7 }); const pp = this.props; this.rest = Math.max(0.5, num(pp.rest, 2.5)); this.grow = Math.max(0.3, num(pp.inflate, 1.2)); this.cloudT = Math.max(0.3, num(pp.cloud, 1)); this.sporeT = Math.max(0, num(pp.spores, 1.6)); this.R = Math.max(0.8, num(pp.radius, 2.2)); this.puff = 0; }
  init() { try { this.ring = decal(this.ctx.kit, this.R, 0xf2d24a, 0.0); this.ring.position.set(this.home.x, this.home.y + 0.04, this.home.z); this.addFx(this.ring); } catch (e) {} }
  cycleLen() { return this.period(this.rest + this.grow + this.cloudT + this.sporeT, 4); }
  clockStep(T, dt) {
    const k = this._cycleLen / (this.rest + this.grow + this.cloudT + this.sporeT), c = mod(T, this._cycleLen) / k;
    const ph = c < this.rest ? 'rest' : c < this.rest + this.grow ? 'grow' : c < this.rest + this.grow + this.cloudT ? 'cloud' : 'spores';
    this.puff = ph === 'rest' ? 0 : ph === 'grow' ? smooth((c - this.rest) / this.grow) : 0.15;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    this.stompable = ph === 'rest'; this.telegraph(ph === 'grow' ? (c - this.rest) / this.grow : 0);
    if (ph !== this.ph) {
      this.ph = ph;
      if (ph === 'cloud') { this.sfx('pop', { pitch: 0.6 }); this.fx('poof', this.center(), { count: 18, color: 0xfff27a }); this.poke(1.2); }
      if (ph === 'spores') this.fx('sparkle', this.center(), { count: 14, color: 0xd8f04a });
    }
    const p = this.ctx.player; if (!p?.pos || p.dead) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, hd = Math.hypot(dx, dz), dy = p.pos.y - this.pos.y;
    if (ph === 'cloud' && hd < 1.6 && dy > 0.4 && dy < 3.2 && (p.vel?.y ?? 0) <= 2) { this.bounceUp(this.bounceH); this.fx('poof', p.pos, { count: 8, color: 0xfff27a }); this.sfx('spring', { pitch: 0.9 }); }
    if (ph === 'spores' && hd < this.R && dy < 1.6 && dy > -0.5) this.hurtPlayer(1, 0.6);
    if (this.ring) this.ring.material.opacity = ph === 'spores' ? 0.35 : ph === 'grow' ? 0.12 : 0;
  }
  onTouch(player) { if (this.ph === 'rest') this.gentlePush(player); else this.hurtPlayer(1); }
  animate() { const b = this.rig.bulb, cl = this.rig.cloud; if (b) b.scale.setScalar(0.6 + this.puff * 0.9); if (cl) { const on = this.ph === 'cloud'; cl.visible = on || this.ph === 'spores'; cl.scale.setScalar(on ? 1 : 0.6); cl.position.y = on ? 2.2 : 0.6; } }
}

// ============================================================================ 7. Dung Beetle Pusher (normal + giant ball, S)
class DungBeetle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8 }); const pp = this.props; this.speed = Math.max(0.3, num(pp.speed, 2)); this.pause = Math.max(0, num(pp.pause, 0.8)); this.ballR = clamp(num(pp.ball, 1.3), 0.5, 3); }
  init() {
    this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); const L = Math.max(0.01, this.path.length); this.L = L;
    this.tl = buildTimeline(this.path.closed ? [0] : [0, L], L, { closed: this.path.closed, speed: this.speed, endWait: this.pause });
    try { const p = this.path.at(Math.min(L, this.ballR + 0.6), v1); this.ball = this.ctx.spawn?.('fern_cw_dung_ball', { pos: [p.x, p.y, p.z], yawRad: this.homeYaw, props: { r: this.ballR } }); if (this.ball) this.ball.ctrl = this; } catch (e) {}
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})), lead = this.ballR + 0.6;
    const s = clamp(r.s, 0, this.L), dir = r.dir || r.lastDir || 1;
    const o = onPath(this.path, s, 1, this._q || (this._q = {}));
    const y = this.groundY(o.x, o.z, o.y) ?? o.y; this.place(o.x, y, o.z, o.yaw ?? this.yaw, dt, { turnRate: 8 });
    // the ball sits ahead (in path order) of the beetle, pushed forward and dragged back
    const b = this.ball; if (b && !b.dead && !b._removed) { const bs = Math.min(this.L + lead, s + lead); const bp = this.path.at(Math.min(this.L, bs), v1); const by = this.groundY(bp.x, bp.z, bp.y) ?? bp.y; b.drive(bp.x, by, bp.z, dt, dir * (r.dir ? this.speed : 0)); }
    this.moving = r.dir !== 0; this.pushing = r.dir > 0;
  }
  onDeath() { if (this.ball) this.ball.drive(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z, 0, 0); }
  animate(dt) { const r = this.object3D.userData.fern; animDino(r, this.t, this.moving ? 1 : 0, { rate: 14, amp: 0.5 }); }
}
// the ball: a rolling sphere hazard pushed by its beetle; harmless (a step) when still
class DungBall extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: Math.max(0.5, num(part.props?.r, 1.3)) * 0.95, height: 2 * Math.max(0.5, num(part.props?.r, 1.3)) }); this.R = Math.max(0.5, num(this.props.r, 1.3)); this.unkillable = true; this.stompable = false; this.roll = 0; this.v = 0; this.noSeparate = true; }
  drive(x, y, z, dt, v) { this.v = v; this.roll += (v * dt) / this.R; this.place(x, y, z, this.yaw, dt, { turnRate: Infinity }); }
  clockStep() {}
  onStomp(player) { if (Math.abs(this.v) > 0.2) this.springStomp(2.5); }
  onTouch(player) { if (Math.abs(this.v) > 0.2) this.hurtPlayer(1, 1.6); else this.gentlePush(player, 2); }
  animate() { const s = this.rig.ballSpin; if (s) s.rotation.x = this.roll; }
}

// ============================================================================ 8. Plummet Sloth (large ceiling crusher, then a lift)
class PlummetSloth extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { object3D:buildSloth(ctx.kit),radius: 0.85, height: 1.3 }); const pp = this.props; this.H = Math.max(2, num(pp.height, 6)); this.hang = Math.max(0.5, num(pp.hang, 2.5)); this.rest = Math.max(0, num(pp.rest, 1.8)); this.climb = Math.max(0.3, num(pp.climb, 1.6)); this.stompable = false; this.unkillable = true; this.contactDamage = 0; this.noContact = true; this.drop = Math.sqrt(2 * this.H / 30); }
  init() { try { this.shadow = decal(this.ctx.kit, 1.1, 0x10200f, 0); this.shadow.position.set(this.home.x, this.home.y + 0.04, this.home.z); this.addFx(this.shadow); } catch (e) {} }
  cycleLen() { return this.period(this.hang + this.drop + this.rest + this.H / this.climb, 4); }
  clockStep(T, dt) {
    const k = this._cycleLen / (this.hang + this.drop + this.rest + this.H / this.climb), c = mod(T, this._cycleLen) / k;
    let h, ph; const up = this.H / this.climb;
    if (c < this.hang) { h = this.H; ph = 'hang'; } else if (c < this.hang + this.drop) { const u = (c - this.hang) / this.drop; h = this.H * (1 - u * u); ph = 'drop'; }
    else if (c < this.hang + this.drop + this.rest) { h = 0; ph = 'rest'; } else { h = this.H * smooth((c - this.hang - this.drop - this.rest) / up); ph = 'climb'; }
    const warn = ph === 'hang' && c > this.hang - this.warnT * 2 ? (c - (this.hang - this.warnT * 2)) / (this.warnT * 2) : 0;
    this.place(this.home.x, this.home.y + h, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: h > 0.05 }); this.telegraph(warn);
    if (this.shadow) { this.shadow.material.opacity = ph === 'rest' ? 0 : 0.18 + 0.4 * (1 - h / this.H) + warn * 0.2; this.shadow.scale.setScalar(0.7 + warn * 0.4); }
    if (ph !== this.ph) { if (ph === 'rest') { this.fx('dust', this.pos, { count: 16, speed: 5 }); this.sfx('pound', { pitch: 0.6 }); try { this.ctx.camera?.shake?.(0.25, 250); } catch (e) {} this.poke(-1.2); } this.ph = ph; }
    const p = this.ctx.player;
    const victim=kartOf(p)||p;
    // Sweep the underside through the final step into rest, including a tall drop.
    if(victim?.pos&&(ph==='drop'||this.phase_==='drop'&&ph==='rest')){
      const b=victim.body||victim,dx=victim.pos.x-this.pos.x,dz=victim.pos.z-this.pos.z;
      if(dx*dx+dz*dz<(.75*this.sc+(b.radius??.4))**2&&victim.pos.y+(b.height??1.6)>=this.pos.y&&
         victim.pos.y<(this._prevBottom??this.pos.y)+.12)this.hurtPlayer(1,1.5);
    }
    this._prevBottom=this.pos.y;
    this.phase_ = ph;
  }
  animate() { const r = this.rig; if (r.arms) for (const [i, a] of r.arms.entries()) a.rotation.x = this.phase_ === 'climb' ? -2.6 + Math.sin(this.t * 6 + i * Math.PI) * 0.4 : this.phase_ === 'drop' ? -0.4 : -2.9; if (r.vine) r.vine.scale.y = Math.max(0.01, (this.H - (this.pos.y - this.home.y)) + 1); }
}

// ============================================================================ 9. Trilo March (tiny swarm conga; curled = armoured)
class TriloMarch extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 6)), 1, 16); this.gap = Math.max(0.3, num(pp.gap, 0.9)); this.speed = Math.max(0.2, num(pp.speed, 2)); this.curlEvery = Math.max(0, num(pp.curlEvery, 4)); this.curlFor = Math.max(0.2, num(pp.curlFor, 1.2)); }
  spawnAll() { this.path = routePath(this.ctx, this.part, this.pos, this.yaw); this.L = Math.max(0.01, this.path.length); for (let i = 0; i < this.count; i++) { const q = this.sAt(this.clock.now(), i); const p = this.path.at(q.s, v1); const e = this.spawnMember('fern_cw_trilo', p, this.yaw); if (e) e.slot = i; } }
  sAt(T, k) { return sOnRoute(this.speed * T - k * this.gap, this.L, this.path.closed); }
  // the curl wave runs down the line: bug k curls gap*k/speed after the leader
  curled(T, k) { if (!this.curlEvery) return false; return mod(T - (k * this.gap) / this.speed, this.curlEvery + this.curlFor) > this.curlEvery; }
}
class TriloBug extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.32, height: 0.45 }); this.slot = 0; this.curl = 0; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c?.path) return; const q = c.sAt(T, this.slot), o = onPath(c.path, q.s, q.dir, this._q || (this._q = {}));
    const y = this.groundY(o.x, o.z, o.y) ?? o.y; this.place(o.x, y, o.z, o.yaw ?? this.yaw, dt, { turnRate: 10 });
    const curled = c.curled(T, this.slot) || o.ty < -0.12; this.curled = curled; this.stompable = !curled;
    this.curl += ((curled ? 1 : 0) - this.curl) * Math.min(1, dt * 10);
  }
  onTouch(player) { if (this.curled) this.hurtPlayer(1); else this.hurtPlayer(1); }
  onStomp(player, ctx) { if (this.curled) { this.clangStomp(3); return; } return super.onStomp(player, ctx); }
  animate() { const s = this.rig.shellNode; if (s) { s.rotation.x = this.curl * 2.2; s.position.y = 0.15 + this.curl * 0.1; } const l = this.rig.legsNode; if (l) l.visible = this.curl < 0.5; }
}

// ============================================================================ 10. Geyser Frog (tiny moving springboard)
class GeyserFrog extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, bounce: 5 }); const pp = this.props; this.stompable = false; this.unkillable = true; this.contactDamage = 0; this.dist = Math.max(0.5, num(pp.hop, 3)); this.hops = clamp(Math.round(num(pp.hops, 3)), 1, 16); this.periodS = Math.max(0.5, num(pp.period, 1.4)); this.hh = Math.max(0.2, num(pp.height, 1.6)); this.gy = []; }
  init() { const f = fwd(this.homeYaw, v1); for (let i = 0; i <= this.hops; i++) { const x = this.home.x + f.x * this.dist * i, z = this.home.z + f.z * this.dist * i; this.gy[i] = this.groundY(x, z, this.home.y, 2, 4) ?? this.home.y; } try { for (let i = 0; i <= this.hops; i++) { const d = decal(this.ctx.kit, 0.55, 0x3fbfae, 0.55); d.position.set(this.home.x + f.x * this.dist * i, this.gy[i] + 0.03, this.home.z + f.z * this.dist * i); this.addFx(d); } } catch (e) {} }
  cycleLen() { return this.period(this.periodS, 2) * this.hops * 2; }
  clockStep(T, dt) {
    const P = this._cycleLen / (this.hops * 2), N = this.hops, k = Math.floor(T / P), c = mod(T, P), kk = mod(k, 2 * N), air = Math.min(0.6, P * 0.6), rest = P - air;
    const from = kk < N ? kk : 2 * N - kk, to = kk < N ? kk + 1 : 2 * N - kk - 1, u = c < rest ? 0 : (c - rest) / air;
    const f = fwd(this.homeYaw, v1), s = (from + (to - from) * u) * this.dist, y = this.gy[from] + (this.gy[to] - this.gy[from]) * u + this.hh * 4 * u * (1 - u);
    this.place(this.home.x + f.x * s, y, this.home.z + f.z * s, to > from ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: 14, air: u > 0 && u < 1 });
    if (u > 0 && !this._up) { this._up = true; this.sfx('jump', { pitch: 1.8, volume: 0.3 }); } if (u === 0 && this._up) { this._up = false; this.poke(-0.8); this.fx('splash', this.pos, { count: 5 }); }
    this.telegraph(c < rest && c > rest - this.warnT ? (c - (rest - this.warnT)) / this.warnT : 0);
  }
  onStomp() { this.springStomp(this.bounceH); }
  onTouch(player) { this.gentlePush(player, 3); }
  animate() { const r = this.rig; if (r.legsNode) r.legsNode.scale.y = this._up ? 1.6 : 1 - 0.3 * (this.glow || 0); }
}

// ============================================================================ 11. Pterodrift (large bomber)
class Pterodrift extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { object3D:buildPtero(ctx.kit),radius: 0.8, height: 0.8 }); const pp = this.props; this.R = Math.max(1, num(pp.radius, 6)); this.alt = Math.max(2, num(pp.altitude, 7)); this.periodS = Math.max(2, num(pp.period, 10)); this.drops = clamp(Math.round(num(pp.drops, 4)), 0, 12); this.marks = []; }
  init() {
    // circle centred on the part; drop points evenly spaced, shown as warning rings on the ground below
    for (let i = 0; i < this.drops; i++) { const a = (i / this.drops) * TAU; const x = this.home.x + Math.sin(this.homeYaw + a) * this.R, z = this.home.z + Math.cos(this.homeYaw + a) * this.R; const gy = this.groundY(x, z, this.home.y, 2, this.alt + 10) ?? this.home.y; let ring = null; try { ring = decal(this.ctx.kit, 1.0, 0xff5a1f, 0.15); ring.position.set(x, gy + 0.05, z); this.addFx(ring); } catch (e) {} this.marks.push({ a, x, z, gy, ring }); }
  }
  cycleLen() { return this.period(this.periodS, 8); }
  clockStep(T, dt) {
    const P = this._cycleLen, u = mod(T, P) / P, a = u * TAU, x = this.home.x + Math.sin(this.homeYaw + a) * this.R, z = this.home.z + Math.cos(this.homeYaw + a) * this.R;
    this.place(x, this.home.y + this.alt + Math.sin(a * 3) * 0.4, z, this.homeYaw + a + Math.PI / 2, dt, { turnRate: 6, air: true });
    const n = Math.floor(T / P);
    for (const [i, m] of this.marks.entries()) {
      const du = mod(m.a / TAU - u, 1) * P; // seconds until overhead
      if (m.ring) { const w = du < 1.6 ? 1 - du / 1.6 : 0; m.ring.material.opacity = 0.12 + w * 0.5; m.ring.scale.setScalar(1 + w * 0.3); }
      const key = n * 100 + i; if (du < dt * 1.5 && this._last !== key) { this._last = key; this.dropRock(m); }
    }
  }
  dropRock(m) { try { this.ctx.combat?.fire?.('fern_lava_rock', { from: this.pos.clone().setY(this.pos.y - 0.3), dir: new THREE.Vector3(0, -1, 0), owner: this, speedMul: 0.4 }); } catch (e) {} this.sfx('whoosh', { pitch: 0.7, volume: 0.5 }); this.poke(0.6); }
  animate() { const w = this.rig.wings; if (w) for (const [i, m] of w.entries()) m.rotation.z = (i % 2 ? -1 : 1) * (0.15 + Math.sin(this.t * 2.2) * 0.12); }
}

// ============================================================================ 12. Lava Skipper (tiny gap guard)
class LavaSkipper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.5 }); const pp = this.props; this.unkillable = true; this.stompable = false; this.W = Math.max(1, num(pp.width, 5)); this.hh = Math.max(0.5, num(pp.height, 2.6)); this.periodS = Math.max(0.6, num(pp.period, 2.4)); this.dip = Math.max(0, num(pp.dip, 0.6)); }
  init() { try { for (const sx of [0, 1]) { const d = decal(this.ctx.kit, 0.9, 0xff7a1a, 0); const [wx, wz] = LOCAL(this.homeYaw, sx * this.W, 0); d.position.set(this.home.x + wx, this.home.y + 0.05, this.home.z + wz); this.addFx(d); (this.splash ||= []).push(d); } } catch (e) {} }
  cycleLen() { return this.period(this.periodS, 4); }
  clockStep(T, dt) {
    const P = this._cycleLen, half = P / 2, c = mod(T, P), leg = Math.floor(c / half), cc = c - leg * half, air = half - this.dip * (half / this.periodS * 2) * 0.5, u = clamp(cc / Math.max(0.1, air), 0, 1);
    const sx = leg === 0 ? u : 1 - u, [wx, wz] = LOCAL(this.homeYaw, sx * this.W, 0), inAir = cc < air;
    this.place(this.home.x + wx, this.home.y + (inAir ? this.hh * 4 * u * (1 - u) : -0.6), this.home.z + wz, this.homeYaw + (leg === 0 ? Math.PI / 2 : -Math.PI / 2), dt, { turnRate: Infinity, air: true });
    this.object3D.visible = inAir; this.noContact = !inAir;
    if (inAir !== this._air) { this._air = inAir; if (!inAir) { this.fx('fire', this.pos, { count: 8 }); this.sfx('splash', { pitch: 1.4, volume: 0.4 }); const sp = this.splash?.[leg === 0 ? 1 : 0]; if (sp) { sp.material.opacity = 0.6; sp.scale.setScalar(0.4); } } }
    for (const s of this.splash || []) { s.material.opacity = Math.max(0, s.material.opacity - dt * 1.2); s.scale.setScalar(Math.min(1.6, s.scale.x + dt * 2)); }
    this.rig.spin.rotation.x = inAir ? (u - 0.5) * 2 : 0;
  }
  onStomp() { this.hurtPlayer(1); }
}

// ============================================================================ 13. Frill Sentry (normal shield: front blocks, yawns at each end)
class FrillSentry extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.2 }); const pp = this.props; this.arc = clamp(num(pp.arc, 120), 0, 360) * Math.PI / 180; this.turn = Math.max(0.3, num(pp.turn, 1.6)); this.yawn = Math.max(0.2, num(pp.yawn, 1.2)); this.frill = 1; }
  cycleLen() { return this.period(2 * (this.turn + this.yawn), 8); }
  clockStep(T, dt) {
    const k = this._cycleLen / (2 * (this.turn + this.yawn)), c = mod(T, this._cycleLen) / k, h = this.arc / 2, seg = this.turn + this.yawn;
    const half = Math.floor(c / seg), cc = c - half * seg, sgn = half === 0 ? 1 : -1;
    const a = cc < this.turn ? -sgn * h + sgn * 2 * h * smooth(cc / this.turn) : sgn * h;
    const yawning = cc >= this.turn; const w = !yawning && cc > this.turn - this.warnT ? (cc - (this.turn - this.warnT)) / this.warnT : 0;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw + a, dt, { turnRate: Infinity }); this.yawning = yawning;
    this.frill += ((yawning ? 0 : 1) - this.frill) * Math.min(1, dt * 10); this.telegraph(w);
    if (yawning !== this._y) { this._y = yawning; if (yawning) this.sfx('whoosh', { pitch: 0.5, volume: 0.3 }); else this.sfx('kick', { pitch: 0.9 }); }
  }
  onStomp(player, ctx) { if (this.yawning || !this.playerInFront(0.3)) return super.onStomp(player, ctx); this.clangStomp(3); this.hurtPlayer(1); }
  onTouch(player) { if (!this.yawning && this.playerInFront(0)) this.hurtPlayer(1, 1.6); else this.gentlePush(player); }
  onHit(hit, ctx) { if (!this.yawning && hit?.dir && (Math.sin(this.yaw) * hit.dir.x + Math.cos(this.yaw) * hit.dir.z) < -0.3) { this.sfx('clang'); this.poke(-0.2); return false; } return super.onHit(hit, ctx); }
  animate() { const f = this.rig.frill; if (f) { f.scale.set(0.3 + this.frill * 0.7, 0.3 + this.frill * 0.7, 1); f.rotation.x = -0.35 - (1 - this.frill) * 0.9; } const r = this.object3D.userData.fern; if (r?.jaw) r.jaw.rotation.x = this.yawning ? 0.7 : 0.05; }
}

// ------------------------------------------------------------------ models
const buildCalf = (kit) => dinoRig(kit, 2.2, { color: FERN.moss, belly: FERN.sand, accent: FERN.clay, len: 1.6, r: 1.0, sy: 0.75, legH: 0.7, legR: 0.24, neck: 1.6, neckTilt: 0.7, head: 0.34, tail: 2.2, tailR: 0.5, eyes: 'round', teeth: false });
const buildStampeder = (kit) => dinoRig(kit, 1.9, { color: FERN.clay, belly: FERN.sand, accent: FERN.bone, len: 1.0, r: 0.75, sy: 0.85, legH: 0.5, legR: 0.2, head: 0.5, horns: 3, frill: true, eyes: 'angry', tail: 1.1 });
const buildShuttler = (kit) => dinoRig(kit, 0.9, { color: FERN.teal, belly: FERN.lime, accent: FERN.amber, biped: true, len: 0.3, r: 0.28, legH: 0.25, head: 0.24, tail: 0.9, tailR: 0.35, eyes: 'round', claws: true }, (d) => { d.g.rotation.x = -0.25; d.g.position.z = 0.12; });
function buildDragonfly(kit) {
  return rig(kit, 0.9, (F, r) => {
    const g = kit.group(); const body = kit.capsule(0.22, 1.9, FERN.teal); body.rotation.x = Math.PI / 2; body.position.set(0, 0.45, -1.0); g.add(body);
    const head = kit.sphere(0.34, FERN.teal); head.position.set(0, 0.2, 1.05); g.add(head); for (const sx of [-1, 1]) { const e = kit.sphere(0.2, 0x7fffd8, { emissive: 0x2ab89a }); e.position.set(sx * 0.2, 0.3, 1.2); g.add(e); }
    const tail = kit.cyl(0.08, 0.14, 2.2, FERN.dark, 8); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.45, -1.1); g.add(tail);
    r.wings = []; for (const [sx, z] of [[-1, 0.35], [1, 0.35], [-1, -0.2], [1, -0.2]]) { const wp = kit.group(); wp.position.set(sx * 0.18, 0.7, z); const w = kit.blob(0.5, 0xbff6ff, { transparent: true, opacity: 0.55 }, 3.2, 0.06, 0.8); w.position.set(sx * 1.5, -0.03, 0); wp.add(w); g.add(wp); r.wings.push(wp); }
    // the hang bar under the body: a bone pole on two vine cords
    const bar = kit.cyl(0.07, 0.07, 2.4, FERN.bone, 8); bar.rotation.z = Math.PI / 2; bar.position.set(0, -1.2, 0); g.add(bar);
    for (const sx of [-1, 1]) { const c = kit.cyl(0.03, 0.03, 1.4, FERN.jungle, 5); c.position.set(sx * 1.0, -1.2, 0); g.add(c); }
    return { g };
  });
}
function buildSnapjaw(kit) {
  return rig(kit, 0.7, (F, r) => {
    const g = kit.group(); const log = kit.roundedBox(1.6, 0.7, 3.4, 0.3, FERN.mud); log.position.z = -0.4; g.add(log);
    for (let i = 0; i < 5; i++) { const k = kit.cone(0.14, 0.22, FERN.dark, 5); k.position.set((i % 2 ? 0.35 : -0.35), 0.68, -1.6 + i * 0.6); g.add(k); }
    const top = kit.group(); top.position.set(0, 0.42, 1.2); const upper = kit.roundedBox(1.2, 0.32, 1.3, 0.12, FERN.mud); upper.position.z = 0.6; top.add(upper); g.add(top);
    const jaw = kit.group(); jaw.position.set(0, 0.38, 1.25); const low = kit.roundedBox(1.1, 0.26, 1.2, 0.1, FERN.sand); low.position.set(0, -0.26, 0.55); jaw.add(low);
    for (const sx of [-1, 1]) for (const z of [0.4, 0.8]) { const t = kit.cone(0.05, 0.14, FERN.bone, 5); t.position.set(sx * 0.42, 0, z); jaw.add(t); } g.add(jaw); r.jaw = jaw;
    for (const sx of [-1, 1]) { const e = kit.sphere(0.13, 0xffe14d, { emissive: 0x806a10 }); e.position.set(sx * 0.35, 0.68, 1.05); g.add(e); }
    return { g };
  });
}
function buildPuffer(kit) {
  return rig(kit, 1.1, (F, r) => {
    const g = kit.group(); const stem = kit.cyl(0.1, 0.16, 0.6, FERN.jungle, 8); g.add(stem); const fr = frond(kit, 0.9, FERN.leaf, 5); g.add(fr);
    const bulb = kit.group(); bulb.position.y = 0.55; const b = kit.blob(0.45, 0xf2d24a, undefined, 1, 0.9, 1); b.position.y = -0.2; bulb.add(b); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const s = kit.sphere(0.08, FERN.amber); s.position.set(Math.sin(a) * 0.38, 0.25, Math.cos(a) * 0.38); bulb.add(s); } g.add(bulb); r.bulb = bulb;
    const cloud = kit.group(); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const c = kit.sphere(0.55, 0xfff6b0, { transparent: true, opacity: 0.6, depthWrite: false }); c.castShadow = false; c.position.set(Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6); cloud.add(c); } cloud.visible = false; g.add(cloud); r.cloud = cloud;
    return { g };
  });
}
const buildBeetle = (kit) => dinoRig(kit, 0.8, { color: 0x3a2a4a, belly: FERN.purple, accent: FERN.teal, len: 0.5, r: 0.45, sy: 0.7, legH: 0.22, legR: 0.07, head: 0.22, tail: 0, horns: 1, eyes: 'round', shell: 0x4a3a6a, teeth: false });
function buildDungBall(kit, part) {
  const R = Math.max(0.5, num(part?.props?.r, 1.3));
  return rig(kit, 2 * R, (F, r) => { const g = kit.group(); const s = kit.group(); s.position.y = R; const b = kit.blob(R, FERN.mud, undefined, 1, 1, 1); b.position.y = -R; s.add(b); for (let i = 0; i < 10; i++) { const a = i * 2.4, e = Math.sin(i * 1.7); const t = kit.sphere(R * 0.16, i % 2 ? FERN.jungle : FERN.stoneDark); t.position.set(Math.cos(a) * R * 0.92 * Math.cos(e), Math.sin(e) * R * 0.92 - R * 0.16, Math.sin(a) * R * 0.92 * Math.cos(e)); s.add(t); } g.add(s); r.ballSpin = s; return { g }; });
}
function buildSloth(kit) {
  return rig(kit, 1.3, (F, r) => {
    const g = kit.group(); const body = kit.blob(0.75, 0x7a6a4a, undefined, 1, 0.85, 1.1); body.position.y = 0.1; g.add(body); const moss = kit.blob(0.78, FERN.moss, undefined, 1.02, 0.45, 1.12); moss.position.y = 0.75; g.add(moss);
    const face = kit.blob(0.36, FERN.sand, undefined, 1, 0.8, 0.6); face.position.set(0, 0.55, 0.62); g.add(face); const eyes = F.eyes('round'); eyes.scale.setScalar(0.5); eyes.position.set(0, 0.85, 0.82); g.add(eyes);
    r.arms = []; for (const sx of [-1, 1]) { const a = kit.group(); a.position.set(sx * 0.55, 1.0, 0.1); const arm = kit.cyl(0.12, 0.12, 1.0, 0x7a6a4a, 8); arm.position.y = -1.0; a.add(arm); for (const k of [-1, 0, 1]) { const c = hornZ(kit, 0.04, 0.22, FERN.bone); c.position.set(k * 0.06, -1.05, 0.08); a.add(c); } g.add(a); r.arms.push(a); }
    const vine = kit.cyl(0.06, 0.06, 1, FERN.jungle, 6); vine.position.y = 1.3; g.add(vine); r.vine = vine;
    return { g };
  });
}
function buildTrilo(kit) {
  return rig(kit, 0.45, (F, r) => {
    const g = kit.group(); const legs = kit.group(); for (let i = 0; i < 6; i++) { const l = kit.cyl(0.02, 0.02, 0.18, FERN.stoneDark, 4); l.position.set((i % 2 ? 1 : -1) * 0.22, 0, -0.18 + Math.floor(i / 2) * 0.18); l.rotation.z = (i % 2 ? 1 : -1) * 0.8; legs.add(l); } g.add(legs); r.legsNode = legs;
    const sh = kit.group(); sh.position.y = 0.15; for (let i = 0; i < 5; i++) { const s = kit.roundedBox(0.5 - Math.abs(i - 2) * 0.06, 0.16, 0.14, 0.06, i % 2 ? 0x6a8aa8 : 0x5a7a98); s.position.set(0, 0, -0.28 + i * 0.14); sh.add(s); } const eyes = F.eyes('round'); eyes.scale.setScalar(0.25); eyes.position.set(0, 0.12, 0.38); sh.add(eyes); g.add(sh); r.shellNode = sh;
    return { g };
  });
}
function buildFrog(kit) {
  return rig(kit, 0.6, (F, r) => {
    const g = kit.group(); const legs = kit.group(); for (const sx of [-1, 1]) { const l = kit.blob(0.14, FERN.teal, undefined, 1, 1.3, 1.6); l.position.set(sx * 0.3, 0, -0.1); legs.add(l); } g.add(legs); r.legsNode = legs;
    const body = kit.blob(0.36, FERN.teal, undefined, 1.1, 0.75, 1.1); body.position.y = 0.12; g.add(body); const belly = kit.blob(0.3, FERN.lime, undefined, 1, 0.5, 1); belly.position.set(0, 0.1, 0.06); g.add(belly);
    const spot = kit.disc(0.18, 0.04, FERN.amber); spot.position.y = 0.62; g.add(spot); const eyes = F.eyes('round'); eyes.scale.setScalar(0.45); eyes.position.set(0, 0.55, 0.22); g.add(eyes);
    return { g };
  });
}
const buildPtero = (kit) => dinoRig(kit, 0.8, { color: FERN.clay, belly: FERN.bone, accent: FERN.clayDark, biped: true, arms: false, len: 0.5, r: 0.32, legH: 0.15, head: 0.3, beak: true, crest: 2, wings: 2.2, wingColor: 0xc8743a, tail: 0.4, eyes: 'angry' }, (d, F, r) => { r.wings = d.refs.wings; });
function buildSkipper(kit) {
  return rig(kit, 0.5, (F, r) => { const g = kit.group(); const b = kit.blob(0.25, FERN.lava, { emissive: FERN.lava }, 0.8, 0.8, 1.6); g.add(b); const fin = kit.cone(0.15, 0.3, FERN.amber, 5); fin.position.set(0, 0.35, -0.1); g.add(fin); const tail = kit.cone(0.18, 0.35, FERN.amber, 5); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.2, -0.45); g.add(tail); const eyes = F.eyes('angry'); eyes.scale.setScalar(0.25); eyes.position.set(0, 0.28, 0.3); g.add(eyes); return { g }; });
}
const buildSentry = (kit) => dinoRig(kit, 1.2, { color: FERN.jungle, belly: FERN.lime, accent: FERN.clay, len: 0.6, r: 0.48, legH: 0.38, head: 0.4, eyes: 'angry', tail: 0.9 }, (d, F, r) => {
  const fr = kit.group(); fr.position.set(0, -0.15, -0.05); const disc = kit.cyl(0.9, 0.9, 0.07, FERN.clay, 16); disc.rotation.x = Math.PI / 2; fr.add(disc); for (let i = 0; i < 9; i++) { const a = -Math.PI * 0.9 + (i / 8) * Math.PI * 1.8; const s = kit.cone(0.08, 0.35, FERN.bone, 5); s.position.set(Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.04); s.rotation.z = -a; fr.add(s); } d.refs.head.add(fr); r.frill = fr;
});

// X/B/P types shrug off every hit but a blast: an explosion counts as a power star (a bomb is the maker's off switch)
for (const C of [GrazerCalf, Stampeder, VineShuttler, DragonflyFerry, Snapjaw, PollenPuffer, DungBeetle, DungBall, PlummetSloth, TriloBug, GeyserFrog, Pterodrift, LavaSkipper, FrillSentry]) {
  const base = C.prototype.onHit;
  C.prototype.onHit = function onHit(hit, ctx) { return base.call(this, this.unkillable && hit?.kind === 'explosion' ? { ...hit, kind: 'star' } : hit, ctx); };
}

// ------------------------------------------------------------------ part definitions
const CALF_COL = () => [box(1.9, 2.15, 3.2, [0, 0, 0])];
export const COURSE_DEFS = [
  CWD({ id: 'fern_cw_herd_grazer', label: 'Herd Grazer', touch: 'P', size: [2.4, 2.3, 5], scaleMode: 'none', sizeClass: 'giant', courseRole: 'platform you ride', tags: ['herd', 'sauropod', 'ride', 'platform', 'graze'],
    description: 'A line of long-necked calves walking a route nose to tail. Every few seconds the whole herd stops to graze, then walks on: their broad backs are moving platforms.',
    props: { ...ROUTE_PROPS(16, 'loop'), count: CN('Calves', 3, 1, 8, 1, 'How many walk in the line'), spacing: CN('Spacing (m)', 5, 2, 16, 0.5, 'Distance from one calf to the next'), speed: CN('Speed (m/s)', 1.4, 0.2, 6, 0.1, 'Walking speed'), walk: CN('Walk for (s)', 6, 0.5, 60, 0.5, 'Seconds of walking between grazing stops'), graze: CN('Graze for (s)', 2.5, 0, 20, 0.5, 'Seconds the herd stands still with heads down (0 = never stops)') },
    buildMesh: (part, kit) => { const g = kit.group(); const r = routeLocalPts({ ...part.props, shape: part.props?.shape || 'loop', width: part.props?.width ?? 10, depth: part.props?.depth ?? 8 }); const P = makePath({ pts: r.pts, closed: r.closed }); const n = clamp(Math.round(num(part.props?.count, 3)), 1, 8); for (let i = 0; i < n; i++) { const s = mod(-i * num(part.props?.spacing, 5), P.length); const p = P.at(s, {}); const c = buildCalf(kit); c.position.set(p.x, p.y, p.z); const t = P.tangentAt(s, {}); c.rotation.y = Math.atan2(t.x, t.z); g.add(c); } return g; },
    create: (part, ctx) => new HerdGrazer(part, ctx), editorGizmo: (part) => gRoute({ props: { ...part.props, shape: part.props?.shape || 'loop' } }) }),
  CWD({ id: 'fern_cw_stampede', label: 'Stampede Lane', touch: 'HB', bounce: 4, size: [8, 2, 4], scaleMode: 'none', sizeClass: 'large', courseRole: 'timing gate', tags: ['stampede', 'herd', 'lane', 'rumble', 'timing'],
    description: 'An authored stampede: the ground rumbles and dust rises at the start of the lane, then rows of horned beasts thunder down it and vanish at the end, on a fixed period. Cross between runs, hide behind rocks, or hop across their backs.',
    props: { rows: CN('Rows', 2, 1, 5, 1, 'Rows of beasts per run'), perRow: CN('Beasts per row', 3, 1, 6, 1, 'Beasts side by side'), width: CN('Lane width (m)', 8, 2, 30, 0.5, 'How wide the herd runs'), length: CN('Lane length (m)', 24, 4, 64, 1, 'How far they run before vanishing'), speed: CN('Run speed (m/s)', 12, 3, 30, 0.5, 'Charging speed'), period: CN('Every (s)', 9, 2, 60, 0.5, 'Seconds from one run to the next (Timing = Beat: beats per cycle)'), rumble: CN('Rumble warning (s)', 2, 0, 6, 0.25, 'Seconds of shaking and dust before each run') },
    buildMesh: (part, kit) => { const g = kit.group(); const W = num(part.props?.width, 8), L = Math.min(24, num(part.props?.length, 24)); const strip = new THREE.Mesh(new THREE.PlaneGeometry(W, L).rotateX(-Math.PI / 2).translate(0, 0.03, L / 2), kit.mat(FERN.mud, { transparent: true, opacity: 0.35, depthWrite: false })); strip.castShadow = false; g.add(strip); for (const [x, z] of [[-W / 3, 1.5], [0, 0], [W / 3, 1.5]]) { const b = buildStampeder(kit); b.position.set(x, 0, z); g.add(b); } return g; },
    create: (part, ctx) => new Stampede(part, ctx), editorGizmo: (part) => { const W = num(part.props?.width, 8) / 2, L = num(part.props?.length, 24); return gLine([[-W, 0.1, 0], [W, 0.1, 0], [W, 0.1, L], [-W, 0.1, L]], 0xff6b6b, true); } }),
  CWD({ id: 'fern_cw_vine_shuttler', label: 'Vine Shuttler', touch: 'SH', size: [0.8, 1, 0.8], sizeClass: 'normal', courseRole: 'patrol on a climbable', tags: ['vine', 'climb', 'gecko', 'monkey', 'vertical'],
    description: 'A sticky-handed lizard-monkey that climbs up and down its own hanging vine on a schedule. You can climb the same vine: hop round it or stomp it from above.',
    props: { height: CN('Climb height (m)', 5, 1, 30, 0.5, 'How far up the vine it climbs'), speed: CN('Speed (m/s)', 1.6, 0.2, 6, 0.1, 'Climbing speed'), pause: CN('Pause (s)', 0.6, 0, 6, 0.1, 'Rest at the top and bottom'), vine: CB('Brings its vine', true, 'Off: place it on your own vine or rope instead') },
    buildMesh: (part, kit) => { const g = kit.group(); const v = kit.cyl(0.07, 0.07, num(part.props?.height, 5) + 1.6, FERN.jungle, 6); v.position.z = -0.32; g.add(v); const s = buildShuttler(kit); s.position.y = 0.1; g.add(s); return g; },
    create: (part, ctx) => new VineShuttler(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, 0.2], [0, num(part.props?.height, 5), 0.2]]) }),
  CWD({ id: 'fern_cw_dragonfly', label: 'Dragonfly Ferry', touch: 'X', size: [5, 2.2, 4], scaleMode: 'none', sizeClass: 'large', courseRole: 'gap ferry (hang under it)', tags: ['dragonfly', 'ferry', 'hang', 'bars', 'ride', 'flying'],
    description: 'A giant dragonfly that hovers a route and waits at each end. Jump up and grab the bone bar under it to be carried across a gap; let go with Jump.',
    props: { ...ROUTE_PROPS(12), speed: CN('Speed (m/s)', 3, 0.3, 12, 0.1, 'Flying speed'), stop: CN('Wait at stops (s)', 1.6, 0, 10, 0.1, 'Seconds hovering at each end (or each corner of a closed route)') },
    colliders: () => [climbVolume('bars', 2.4, 0.6, 0.5, [0, -1.6, 0]), box(1.2, 0.35, 3.0, [0, 0.35, -0.6])],
    buildMesh: (part, kit) => buildDragonfly(kit), create: (part, ctx) => new DragonflyFerry(part, ctx), editorGizmo: (part) => gRoute(part) }),
  CWD({ id: 'fern_cw_snapjaw', label: 'Snapjaw Log', touch: 'PH', size: [1.6, 0.8, 4.4], scaleMode: 'none', sizeClass: 'large', courseRole: 'timed stepping stone', tags: ['crocodile', 'log', 'river', 'jaw', 'water', 'stepping stone'],
    description: 'A log-backed river croc that floats a lap (or stays put with speed 0). Its jaws snap open on a rhythm: while shut its back is a stepping stone, while open it bites whoever stands on it. Place it at the water surface.',
    props: { ...ROUTE_PROPS(10, 'circle'), speed: CN('Float speed (m/s)', 1.2, 0, 6, 0.1, '0 = floats in place'), closed: CN('Shut for (s)', 2.5, 0.3, 20, 0.1, 'Seconds the jaws stay shut (safe)'), open: CN('Open for (s)', 1.2, 0.3, 10, 0.1, 'Seconds the jaws gape (bites)') },
    colliders: () => [box(1.5, 0.7, 4.2, [0, 0, 0])],
    buildMesh: (part, kit) => buildSnapjaw(kit), create: (part, ctx) => new Snapjaw(part, ctx), editorGizmo: (part) => (num(part.props?.speed, 1.2) > 0 ? gRoute({ props: { ...part.props, shape: part.props?.shape || 'circle' } }) : null) }),
  CWD({ id: 'fern_cw_pollen_puffer', label: 'Pollen Puffer', touch: 'S', bounce: 7, size: [1.2, 1.3, 1.2], sizeClass: 'normal', courseRole: 'bounce pad, then area denial', tags: ['plant', 'pollen', 'spores', 'bounce', 'timer'],
    description: 'A pollen bulb that swells, bursts into a bouncy cloud (land in it for a huge bounce), then sheds stinging spores around its foot before deflating. Stomp it while it is flat; never stand in the yellow ring.',
    props: { rest: CN('Flat for (s)', 2.5, 0.5, 20, 0.1, 'Seconds deflated (stompable)'), inflate: CN('Swell for (s)', 1.2, 0.3, 6, 0.1, 'Seconds swelling (the warning)'), cloud: CN('Cloud for (s)', 1, 0.3, 5, 0.1, 'Seconds the bounce cloud hangs above it'), spores: CN('Spores for (s)', 1.6, 0, 8, 0.1, 'Seconds the spores sting around it'), radius: CN('Spore radius (m)', 2.2, 0.8, 8, 0.1, 'Size of the stinging ring') },
    buildMesh: (part, kit) => buildPuffer(kit), create: (part, ctx) => new PollenPuffer(part, ctx), editorGizmo: (part) => { const R = num(part.props?.radius, 2.2), pts = []; for (let i = 0; i <= 32; i++) pts.push([Math.sin((i / 32) * TAU) * R, 0.1, Math.cos((i / 32) * TAU) * R]); return gLine(pts, 0xf2d24a); } }),
  CWD({ id: 'fern_cw_dung_beetle', label: 'Ball Roller Beetle', touch: 'S', size: [1, 0.9, 1.2], sizeClass: 'normal (giant ball)', courseRole: 'floor hazard + moving step', tags: ['beetle', 'ball', 'roll', 'push', 'boulder'],
    description: 'A beetle that pushes a giant ball of mud and moss along its route, then drags it back. The rolling ball knocks you down (its top is a bouncy step); stomp the beetle and the ball stops for good, a handy step.',
    props: { ...ROUTE_PROPS(10), speed: CN('Speed (m/s)', 2, 0.3, 8, 0.1, 'Rolling speed'), pause: CN('Pause at ends (s)', 0.8, 0, 6, 0.1, 'Rest before turning round'), ball: CN('Ball radius (m)', 1.3, 0.5, 3, 0.1, 'Size of the ball') },
    buildMesh: (part, kit) => { const g = kit.group(); g.add(buildBeetle(kit)); const b = buildDungBall(kit, { props: { r: part.props?.ball ?? 1.3 } }); b.position.z = num(part.props?.ball, 1.3) + 0.6; g.add(b); return g; },
    create: (part, ctx) => new DungBeetle(part, ctx), editorGizmo: (part) => gRoute(part, 0xff6b6b) }),
  CWD({ id: 'fern_cw_plummet_sloth', label: 'Plummet Sloth', touch: 'HP', size: [1.6, 1.4, 1.6], sizeClass: 'large', courseRole: 'ceiling crusher, then a lift', tags: ['sloth', 'drop', 'crusher', 'ceiling', 'lift', 'elevator'],
    description: 'A heavy, mossy sloth that hangs high above the ground, lets go on a schedule (its shadow darkens first), lands with a thud, rests, then hauls itself back up its vine. Never be under it when it drops; stand on its back while it rests to ride it up.',
    props: { height: CN('Hang height (m)', 6, 2, 30, 0.5, 'How high above its spot it hangs'), hang: CN('Hang for (s)', 2.5, 0.5, 20, 0.1, 'Seconds at the top'), rest: CN('Rest for (s)', 1.8, 0, 20, 0.1, 'Seconds on the ground'), climb: CN('Climb speed (m/s)', 1.6, 0.3, 8, 0.1, 'Speed climbing back up') },
    colliders: () => [box(1.5, 1.4, 1.5, [0, 0, 0])],
    buildMesh: (part, kit) => { const g = kit.group(); const s = buildSloth(kit); s.position.y = num(part.props?.height, 6); g.add(s); g.add(decal(kit, 1.1, 0x10200f, 0.35)); return g; },
    create: (part, ctx) => new PlummetSloth(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, 0], [0, num(part.props?.height, 6), 0]], 0xff6b6b) }),
  CWD({ id: 'fern_cw_trilo_march', label: 'Trilo March', touch: 'S', size: [1, 0.5, 3], scaleMode: 'none', sizeClass: 'tiny', courseRole: 'swarm', tags: ['trilobite', 'bugs', 'swarm', 'conga', 'curl', 'march'],
    description: 'A marching line of armoured trilobites following a route. A curl wave runs down the line on a timer (and on downhill stretches): curled bugs are spiky and cannot be stomped, so time your stomps between the waves.',
    props: { ...ROUTE_PROPS(10), count: CN('Bugs', 6, 1, 16, 1, 'How many march'), gap: CN('Gap (m)', 0.9, 0.3, 4, 0.1, 'Space between bugs'), speed: CN('Speed (m/s)', 2, 0.2, 8, 0.1, 'Marching speed'), curlEvery: CN('Curl every (s)', 4, 0, 30, 0.5, 'Seconds between curl waves (0 = only on slopes)'), curlFor: CN('Curl for (s)', 1.2, 0.2, 6, 0.1, 'Seconds each bug stays curled') },
    buildMesh: (part, kit) => { const g = kit.group(); const n = clamp(Math.round(num(part.props?.count, 6)), 1, 16), gap = num(part.props?.gap, 0.9); for (let i = 0; i < Math.min(n, 8); i++) { const b = buildTrilo(kit); b.position.z = -i * gap; g.add(b); } return g; },
    create: (part, ctx) => new TriloMarch(part, ctx), editorGizmo: (part) => gRoute(part) }),
  CWD({ id: 'fern_cw_geyser_frog', label: 'Geyser Frog', touch: 'B', bounce: 5, size: [0.8, 0.7, 0.8], sizeClass: 'tiny', courseRole: 'moving springboard', tags: ['frog', 'hop', 'springboard', 'bounce', 'pads'],
    description: 'A plump vent frog that hops pad to pad along a line, one exact hop per period, and back. Land on its back for a big spring; the teal pads show where it will be.',
    props: { hop: CN('Hop length (m)', 3, 0.5, 10, 0.25, 'Distance between pads'), hops: CN('Hops each way', 3, 1, 16, 1, 'Number of pads after the first'), period: CN('Hop every (s)', 1.4, 0.5, 10, 0.1, 'One hop per period'), height: CN('Hop height (m)', 1.6, 0.2, 6, 0.1, 'Arc height') },
    buildMesh: (part, kit) => { const g = kit.group(); g.add(buildFrog(kit)); const D = num(part.props?.hop, 3), n = clamp(Math.round(num(part.props?.hops, 3)), 1, 16); for (let i = 1; i <= n; i++) { const d = decal(kit, 0.55, 0x3fbfae, 0.5); d.position.set(0, 0.03, i * D); g.add(d); } return g; },
    create: (part, ctx) => new GeyserFrog(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.hop, 3) * clamp(Math.round(num(part.props?.hops, 3)), 1, 16)) }),
  CWD({ id: 'fern_cw_pterodrift', label: 'Pterodrift', touch: 'S', size: [4.6, 1, 2], sizeClass: 'large', courseRole: 'projectile lobber (bomber)', tags: ['pterosaur', 'bomber', 'flying', 'circle', 'drop'],
    description: 'A crested glider circling high over the part, dropping a lava rock at each marked point of its circle. The orange rings on the ground brighten just before a rock lands there.',
    props: { radius: CN('Circle radius (m)', 6, 1, 30, 0.5, 'Radius of its circle around the part'), altitude: CN('Height (m)', 7, 2, 30, 0.5, 'Flying height above the part'), period: CN('Lap time (s)', 10, 2, 60, 0.5, 'Seconds per lap'), drops: CN('Drops per lap', 4, 0, 12, 1, 'Evenly spaced drop points (0 = it only circles)') },
    buildMesh: (part, kit) => { const g = kit.group(); const p = buildPtero(kit); p.position.set(0, num(part.props?.altitude, 7), 0); g.add(p); return g; },
    create: (part, ctx) => new Pterodrift(part, ctx), editorGizmo: (part) => { const R = num(part.props?.radius, 6), pts = []; for (let i = 0; i <= 48; i++) pts.push([Math.sin((i / 48) * TAU) * R, 0.1, Math.cos((i / 48) * TAU) * R]); return gLine(pts, 0xff9a2e); } }),
  CWD({ id: 'fern_cw_lava_skipper', label: 'Lava Skipper', touch: 'HX', size: [0.7, 0.6, 0.9], sizeClass: 'tiny', courseRole: 'gap guard', tags: ['lava', 'fish', 'arc', 'gap', 'jump'],
    description: 'A molten minnow that leaps across a gap in a high arc, dives into the far side, and leaps back. Place it at a lava or pit edge facing along the gap; cross while it is under.',
    props: { width: CN('Leap width (m)', 5, 1, 20, 0.25, 'Distance across (to the part\'s right)'), height: CN('Leap height (m)', 2.6, 0.5, 10, 0.1, 'Top of the arc'), period: CN('Round trip (s)', 2.4, 0.6, 20, 0.1, 'Seconds for there and back'), dip: CN('Under for (s)', 0.6, 0, 5, 0.1, 'Seconds submerged at each side') },
    buildMesh: (part, kit) => buildSkipper(kit), create: (part, ctx) => new LavaSkipper(part, ctx),
    editorGizmo: (part) => { const W = num(part.props?.width, 5), H = num(part.props?.height, 2.6), pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push([u * W, H * 4 * u * (1 - u), 0]); } return gLine(pts, 0xff6b6b); } }),
  CWD({ id: 'fern_cw_frill_sentry', label: 'Frill Sentry', touch: 'SH', size: [1.2, 1.4, 1.6], sizeClass: 'normal', courseRole: 'shield (needs timing or a flank)', tags: ['frill', 'shield', 'sentry', 'sweep', 'guard'],
    description: 'A guard lizard sweeping its gaze through an arc with its spiked frill raised: the frill blocks stomps and weapons from the front. At each end of the sweep it yawns and folds the frill: stomp it then, or sneak round behind.',
    props: { arc: CN('Sweep arc (deg)', 120, 0, 360, 5, 'How far it turns each way (total)'), turn: CN('Turn time (s)', 1.6, 0.3, 10, 0.1, 'Seconds to sweep across'), yawn: CN('Yawn (s)', 1.2, 0.2, 6, 0.1, 'Seconds the frill is down at each end') },
    buildMesh: (part, kit) => buildSentry(kit), create: (part, ctx) => new FrillSentry(part, ctx),
    editorGizmo: (part) => { const a = num(part.props?.arc, 120) * Math.PI / 360; return gGroup(gLine([[0, 0.1, 0], [Math.sin(-a) * 3, 0.1, Math.cos(-a) * 3]], 0xffd23f), gLine([[0, 0.1, 0], [Math.sin(a) * 3, 0.1, Math.cos(a) * 3]], 0xffd23f)); } }),
  // hidden members (spawned by the rigs above)
  MEMBER({ id: 'fern_cw_grazer_calf', label: 'Grazer Calf', size: [2.4, 2.3, 5], colliders: CALF_COL, buildMesh: (part, kit) => buildCalf(kit), create: (part, ctx) => new GrazerCalf(part, ctx) }),
  MEMBER({ id: 'fern_cw_stampeder', label: 'Stampeder', size: [1.6, 2, 2.6], bounce: 4, buildMesh: (part, kit) => buildStampeder(kit), create: (part, ctx) => new Stampeder(part, ctx) }),
  MEMBER({ id: 'fern_cw_dung_ball', label: 'Mud Ball', size: [2.6, 2.6, 2.6], buildMesh: (part, kit) => buildDungBall(kit, part), colliders: (part) => [box(Math.max(0.5, num(part.props?.r, 1.3)) * 1.2, Math.max(0.5, num(part.props?.r, 1.3)) * 2, Math.max(0.5, num(part.props?.r, 1.3)) * 1.2)], create: (part, ctx) => new DungBall(part, ctx) }),
  MEMBER({ id: 'fern_cw_trilo', label: 'Trilo Bug', size: [0.6, 0.45, 0.8], buildMesh: (part, kit) => buildTrilo(kit), create: (part, ctx) => new TriloBug(part, ctx) }),
];
