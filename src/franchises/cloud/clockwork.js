// cloud Wave 4: 13 CLOCKWORK obstacle-course enemies (deterministic: every pattern is a pure function of the part clock T =
// ctx.time + phase, built on the Clockwork / ClockworkRig bases of src/parts/enemies_more.js; rule verbs motionStart / motionStop /
// motionReverse / setSpeed drive them; sync 'beat' locks a cycle to the level tempo). Every one wears the cadet "wind-key" (a copper
// pinwheel on its back) so players learn that it runs on a schedule.
//
// Roster (pattern / size / course role). No two share both pattern and role.
//   Lane Drifter        conveyor route, evenly spaced convoy   normal  stepping stones (bounce pads)
//   Barometer Bobber    vertical bob (clock or pressure var)    large   platform you ride
//   Thunderhead Pacer   pace + strike at both marked ends       large   area denial (scorch marks below)
//   Anvil Squall        hang - warn - drop - rest - rise         giant   ceiling crusher (also a slow elevator)
//   Propeller Patrol    3D loop (circle + altitude waves)       normal  escort / air patrol (prop wash pushes)
//   Kite Train          figure-eight string of kites            normal  gap guard (tails sting, noses bounce)
//   Rat Relay           vertical rope run, counter-phase        tiny    timing gate on climbs
//   Broadside Battery   rolling sequence of arcing shots        large   projectile lobber (marked landing spots)
//   Weathercock Spinner rotate to bearings + gust                normal  shield / needs a trick (stomp from behind)
//   Hailstone Skippers  hop wave along a line                   tiny    swarm
//   Semaphore Cadet     sentry: flag, then gust that way        normal  gap guard (readable gusts)
//   Swabber Loop        ping-pong mop, wet strip dries on timer normal  floor hazard (soap slide)
//   Echo Gull           follows YOUR trail N seconds behind     tiny    chaser
import * as THREE from 'three';
import {roundContact, stationChanged} from '../../parts/clockworkContacts.js';
import {markOnPlanet} from '../../play/orbits.js';
import { Clockwork, ClockworkRig, routePath, routeLocalPts } from '../../parts/enemies_more.js';
import { fwd, yawOf, num } from '../../parts/enemies_base.js';
import { makeRig, ball, cylC, coneC, torusC, at, sc, bigEyes, alertMark } from '../../parts/enemies_models.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { levelBpm } from '../../systems/behaviors.js';
import { CK, puff, balloon, propeller, cadetCap, goggles, boltMesh, vaneArrow } from './models.js';
import { pressureOf } from './skyway.js';

const TAU = Math.PI * 2;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];

// ------------------------------------------------------------------ props (labels + tips for text.lint)
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CB = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up, it is never defeated.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
function cwProps(o) {
  const p = {
    phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0 and 0.5 to alternate'),
    warn: CN('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it glows and ticks before each change'),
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
const ROUTE = (len = 12) => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], 'line', 'Line: straight ahead. Loop: a rectangle around the part. Circle: around the part. Track: a named Path Track'),
  length: CN('Line length (m)', len, 1, 64, 0.5, 'Route length for the Line shape'),
  width: CN('Loop width (m)', 8, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: CN('Loop depth (m)', 6, 1, 64, 0.5, 'Rectangle depth for the Loop shape'),
  radius: CN('Circle radius (m)', 4, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: CT('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
const CWD = (o) => ({
  category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: true, tier: 1,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o,
  description: o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') : '') + ' Same every attempt.',
  tags: ['clockwork', 'obstacle course', 'course', 'pattern', 'sky', ...(o.tags || [])],
  props: { ...(o.props || {}), ...cwProps(o) },
});
const MEMBER = (o) => ({ category: 'enemies', scaleMode: 'none', hidden: true, clockwork: true, tags: ['clockwork'], props: {}, ...o });

// ------------------------------------------------------------------ editor gizmos (part-local)
const gMat = (c) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthTest: false });
function gLine(pts, color = 0x7fd3ff, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), gMat(color)); }
function gGroup(...c) { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; }
function gRoute(part, color = 0x7fd3ff, y = 0.1) { const r = routeLocalPts(part.props || {}); return gLine(r.pts.map(([x, yy, z]) => [x, yy + y, z]), color, r.closed); }
function gCircle(R, y = 0.1, color = 0xff6b6b, n = 32) { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; p.push([Math.sin(a) * R, y, Math.cos(a) * R]); } return gLine(p, color, true); }

// ------------------------------------------------------------------ shared model bits
// the cadet wind-key: a copper pinwheel on a short stem (the clockwork tell of the sky world)
function windKey(kit, F, s = 1) {
  const g = new THREE.Group(); g.name = 'windkey';
  g.add(at(cylC(kit, 0.03 * s, 0.03 * s, 0.22 * s, F.m('copper'), 6), 0, 0, -0.11 * s, Math.PI / 2, 0, 0));
  const wheel = new THREE.Group(); wheel.name = 'pin'; wheel.position.z = -0.24 * s; g.add(wheel);
  for (let i = 0; i < 4; i++) { const b = kit.box(0.05 * s, 0.2 * s, 0.02 * s, F.m(i % 2 ? 'cadet' : 'gold')); b.geometry.translate(0, 0.1 * s, 0); b.rotation.z = (i / 4) * TAU; wheel.add(b); }
  wheel.add(ball(kit, 0.04 * s, F.m('copper'), undefined, 8));
  return g;
}
function decalDisc(ctx, r, color, opacity = 0.45) {
  const kit = ctx.kit; const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), kit?.mat ? kit.mat(color, { transparent: true, opacity, depthWrite: false }) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
  m.renderOrder = 2; m.castShadow = false; m.receiveShadow = false; return m;
}
function spinPin(r, dt, k = 6) { if (r.key?.children?.[1]) r.key.children[1].rotation.z += dt * k; }
const hurtNear = (ent, pos, r, h = 2.2, n = 1) => { const p = ent.ctx.player; if (!p?.pos || p.dead) return false; const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z; if (dx * dx + dz * dz > r * r || p.pos.y > pos.y + h || p.pos.y + 1.6 < pos.y - 0.3) return false; return ent.hurtPlayer(n, 1.2, v2.copy(pos)); };

// =====================================================================================================================
// 1. LANE DRIFTER (rig) + member: balloon-fish carried along a route at even spacing: stepping stones across gaps
// =====================================================================================================================
function buildDrifterFish(kit) {
  const F = CK(kit); const r = makeRig(kit, 0.8), I = r.inner;
  const body = sc(at(ball(kit, 0.45, F.m('sky')), 0, 0.42, 0), 1, 0.85, 1.15); I.add(body);
  I.add(sc(at(ball(kit, 0.34, F.m('cloud')), 0, 0.32, 0.12), 1, 0.7, 1));
  const tail = new THREE.Group(); tail.position.set(0, 0.42, -0.5); I.add(tail);
  for (const sy of [-1, 1]) tail.add(at(coneC(kit, 0.16, 0.36, F.m('cadet'), 4), 0, sy * 0.12, -0.12, -Math.PI / 2 + sy * 0.5, 0, 0));
  for (const sx of [-1, 1]) I.add(at(sc(ball(kit, 0.14, F.m('gold')), 0.3, 1, 1.2), sx * 0.44, 0.4, 0.05));
  const eyes = at(bigEyes(kit, 0.11, 0.14), 0, 0.55, 0.4); I.add(eyes);
  const top = at(sc(ball(kit, 0.2, F.m('canvas')), 1.6, 0.35, 1.6), 0, 0.78, 0); I.add(top); // the flat cushion you land on
  const key = windKey(kit, F, 0.8); key.position.set(0, 0.5, -0.3); I.add(key);
  Object.assign(r, { eyes, tail, key }); return r.root;
}
class DrifterRig extends ClockworkRig {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props;
    this.count = clamp(Math.round(num(pp.count, 4)), 1, 12); this.speed = Math.max(0.2, num(pp.speed, 2.5)); this.height = num(pp.height, 0);
  }
  spawnAll() {
    this.path = routePath(this.ctx, this.part, this.pos, this.yaw); this.L = Math.max(0.5, this.path.length);
    this.clock.T0 = this.phase * (this.L / this.speed);
    for (let i = 0; i < this.count; i++) { const q = this.slotPose(this.clock.now(), i, {}); const e = this.spawnMember('cloud_cw_drifter', q, q.yaw, { bounce: this.props.bounce }); if (e) e.slot = i; }
  }
  slotPose(T, i, out) {
    const s = mod(this.speed * T + (i * this.L) / this.count, this.L), p = this.path.at(s, v1), t = this.path.tangentAt(s, v2);
    out.x = p.x; out.y = p.y + this.height; out.z = p.z; out.yaw = Math.hypot(t.x, t.z) > 1e-3 ? yawOf(t.x, t.z) : this.yaw;
    // open routes: fade in over the first metre, fade out over the last (it pops and re-forms at the start)
    out.fade = this.path.closed ? 1 : Math.min(1, s / 1, (this.L - s) / 1); return out;
  }
}
class Drifter extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.85, bounce: 4 }); this.slot = 0; this.q = {}; this.contactDamage = 0; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q);
    this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: 10, air: true, snap: q.fade < 0.05 });
    const f = clamp(q.fade, 0.05, 1); this.rig.base.scale.setScalar(f); this.noContact = q.fade < 0.4;
    if (q.fade < 0.06 && !this._popped) { this._popped = true; this.fx('poof', this.center(), { count: 6, color: 0xffffff }); } else if (q.fade > 0.3) this._popped = false;
  }
  onStomp() { this.springStomp(this.bounceH); }
  onTouch() {}
  onHit() { this.sfx('bounce', { pitch: 1.5, volume: 0.4 }); this.poke(-0.4); return false; }
  animate(dt) { const r = this.rig; r.tail.rotation.y = Math.sin(this.t * 7) * 0.4; spinPin(r, dt, 4); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 2. BAROMETER BOBBER: brass barometer balloon with a deck: rides up and down a vertical line (clock, or the level pressure var)
// =====================================================================================================================
function buildBobber(kit) {
  const F = CK(kit); const r = makeRig(kit, 1.6), I = r.inner;
  const deck = at(cylC(kit, 1.25, 1.2, 0.3, F.m('woodLight'), 20), 0, 0.15, 0); I.add(deck);
  I.add(at(torusC(kit, 1.24, 0.06, F.m('copper'), undefined, 28), 0, 0.3, 0, Math.PI / 2, 0, 0));
  const dial = new THREE.Group(); dial.position.set(0, -0.35, 0); I.add(dial);
  dial.add(at(cylC(kit, 0.62, 0.62, 0.14, F.m('gold'), 24), 0, 0, 0)); dial.add(at(cylC(kit, 0.52, 0.52, 0.15, F.m('canvas'), 24), 0, 0, 0));
  const needle = new THREE.Group(); needle.position.y = 0.09; dial.add(needle); needle.add(at(kit.box(0.05, 0.03, 0.46, F.m('cadet')), 0, 0, 0.2));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; dial.add(at(kit.box(0.04, 0.03, 0.12, F.m('dark')), Math.sin(a) * 0.44, 0.08, Math.cos(a) * 0.44, 0, a, 0)); }
  const eyes = at(bigEyes(kit, 0.12, 0.2), 0, -0.36, 0.62); I.add(eyes);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; const s = at(cylC(kit, 0.03, 0.03, 0.9, F.m('rope'), 5), Math.cos(a) * 0.9, -0.4, Math.sin(a) * 0.9, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); I.add(s); }
  const bal = balloon(kit, 0.5, 'sky', 'canvas', 1.1); bal.position.set(0, -1.9, 0); bal.scale.y = -1; I.add(bal);
  const key = windKey(kit, F, 1.2); key.position.set(0, -0.35, -0.65); I.add(key);
  Object.assign(r, { eyes, needle, key }); return r.root;
}
class Bobber extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 0.4 }); const pp = this.props;
    this.travel = Math.max(0.5, num(pp.travel, 5)); this.periodS = Math.max(1, num(pp.period, 6)); this.follow = pp.follow === 'pressure' ? 'pressure' : 'clock'; this.varName = String(pp.var || 'pressure');
    this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.lift = 0;
  }
  cycleLen() { return this.period(this.periodS, 8); }
  clockStep(T, dt) {
    let u;
    if (this.follow === 'pressure') { const tgt = clamp(pressureOf(this.ctx, this.varName), 0, 1); this.lift += clamp(tgt - this.lift, -dt * 0.35, dt * 0.35); u = this.lift; }
    else { const c = mod(T, this._cycleLen) / this._cycleLen; u = 0.5 - 0.5 * Math.cos(c * TAU); const w = (1 - Math.abs(Math.cos(c * TAU))); this.telegraph(0); this._near = w; }
    this.u = u; this.place(this.home.x, this.home.y + u * this.travel, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
  }
  animate(dt) { const r = this.rig; r.needle.rotation.y = -2.2 + (this.u || 0) * 4.4; spinPin(r, dt, 2); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 3. THUNDERHEAD PACER: storm cloud pacing a line high up; at each END it rumbles and strikes straight down onto a scorch mark
// =====================================================================================================================
function buildThunderhead(kit) {
  const F = CK(kit); const r = makeRig(kit, 1.6), I = r.inner;
  const p = puff(kit, 2.6, 1.3, 2.2, F.m('storm'), false); p.position.y = 0.2; I.add(p);
  I.add(at(sc(ball(kit, 0.9, F.m('stormDark')), 1.4, 0.45, 1.2), 0, 0.25, 0));
  const eyes = at(bigEyes(kit, 0.16, 0.26, { angry: true }), 0, 0.85, 1.0); I.add(eyes);
  const glow = at(sc(ball(kit, 0.6, F.g('bolt', 0.2)), 1.6, 0.25, 1.4), 0, 0.12, 0); glow.name = 'glow'; I.add(glow);
  const key = windKey(kit, F, 1.3); key.position.set(0, 0.9, -1.05); I.add(key);
  r.alert = alertMark(kit, 2.1); I.add(r.alert);
  Object.assign(r, { eyes, glow, key }); return r.root;
}
class Thunderhead extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 1.4 }); const pp = this.props;
    this.range = Math.max(0, num(pp.range, 8)); this.speed = Math.max(0.3, num(pp.speed, 2.5)); this.strikeT = Math.max(0.3, num(pp.strike, 1.2));
    this.stompable = false; this.contactDamage = 1; this.trick = new Set(['pound', 'explosion', 'shock', 'star', 'crush']);
  }
  onHit(hit, ctx = this.ctx) { if (!this.trick.has(hit?.kind) && !this.trick.has(hit?.element)) { this.sfx('clang', { pitch: 0.6 }); this.poke(-0.15); return false; } return super.onHit({ ...hit, kind: hit.kind === 'shock' ? 'explosion' : hit.kind }, ctx); }
  init() {
    const f = fwd(this.homeYaw, v1); this.ends = [];
    for (const s of [0, this.range]) { const x = this.home.x + f.x * s, z = this.home.z + f.z * s; const gy = this.groundBelow(x, z); this.ends.push({ x, z, gy }); if (gy != null) { try { const d = decalDisc(this.ctx, 1.3, 0x2a2430, 0.5); d.position.set(x, gy + 0.03, z); this.addFx(d); this.ends[this.ends.length - 1].decal = d; } catch (e) {} } }
    this.leg = this.range / this.speed;
  }
  groundBelow(x, z) { const w = this.ctx.world; try { const g = w?.groundAt?.(x, z, this.home.y - 0.5, 40); return g ? g.y : null; } catch (e) { return null; } }
  cycleLen() { return this.period(2 * (this.range / this.speed + this.strikeT), 8); }
  clockStep(T, dt) {
    const L = this._cycleLen, half = L / 2, c = mod(T, L), k = c < half ? 0 : 1, u = c - k * half, move = Math.max(0.01, half - this.strikeT);
    const s = u < move ? smooth(u / move) * this.range : this.range; const d = k === 0 ? s : this.range - s;
    const f = fwd(this.homeYaw, v1); this.place(this.home.x + f.x * d, this.home.y, this.home.z + f.z * d, this.homeYaw, dt, { turnRate: Infinity, air: true });
    // strike window at the end of each leg: warn (glow + rumble) then the bolt
    const end = this.ends?.[k === 0 ? 1 : 0]; const w = u - move; const warn = Math.max(0.3, this.warnT + 0.2);
    let charge = 0;
    if (w >= 0 && end) {
      if (w < warn) { charge = w / warn; if (!this._rumble) { this._rumble = 1; this.sfx('thunder', { volume: 0.35, pitch: 1.4 }); this.showAlert(warn); } }
      else if (this._rumble === 1) { this._rumble = 2; this.strike(end); }
      if (end.decal) end.decal.material.opacity = 0.5 + 0.4 * charge;
    } else { this._rumble = 0; for (const e of this.ends || []) if (e.decal) e.decal.material.opacity = 0.45; }
    this.charge = charge; this.telegraph(charge);
  }
  strike(end) {
    const gy = end.gy ?? this.pos.y - 8; const top = this.pos.y; const h = Math.max(1, top - gy);
    try { const b = boltMesh(this.ctx.kit, h); b.position.set(end.x, gy, end.z); this.addFx(b); this._bolt = { o: b, t: 0.25 }; } catch (e) {}
    this.fx('sparkle', v1.set(end.x, gy + 0.3, end.z), { count: 16, color: 0xfff36a }); this.fx('ring', v1.set(end.x, gy + 0.1, end.z), { color: 0xfff36a, size: 1.6 });
    this.sfx('zap', { pitch: 0.8 }); this.shake(0.15, 140);
    if (this.ctx.player?.suit?.id !== 'cloud_stormcaller') hurtNear(this, v1.set(end.x, gy, end.z), 1.3, h); // Stormcaller: lightning-proof
    try { this.ctx.events?.emit?.('lightningStrike', { pos: v1.clone(), source: this }); } catch (e) {}
  }
  afterPhysics(dt) { if (this._bolt) { this._bolt.t -= dt; if (this._bolt.t <= 0) { this.removeFx(this._bolt.o); this._bolt = null; } } }
  animate(dt) { const r = this.rig; r.glow.material.emissiveIntensity = 0.2 + (this.charge || 0) * 2.2; spinPin(r, dt, 3); this.eyeAnim(r.eyes); r.spin.position.y = 0.8 + Math.sin(this.t * 1.5) * 0.08; }
}

// =====================================================================================================================
// 4. ANVIL SQUALL (giant): anvil-topped storm block; hangs, darkens its shadow, drops and crushes, rests (ride it), rises slowly
// =====================================================================================================================
function buildAnvil(kit) {
  const F = CK(kit); const r = makeRig(kit, 3), I = r.inner;
  const core = kit.roundedBox(3.4, 2.2, 3.4, 0.35, F.m('storm')); I.add(core);
  const cap = kit.roundedBox(4.4, 0.5, 4.4, 0.2, F.m('stormDark')); cap.position.y = 2.1; I.add(cap);
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5], [0, 1.7], [0, -1.7], [1.7, 0], [-1.7, 0]]) I.add(at(sc(ball(kit, 0.55, F.m('storm')), 1, 0.7, 1), x, 2.45, z));
  const eyes = at(bigEyes(kit, 0.3, 0.55, { angry: true }), 0, 1.3, 1.72); I.add(eyes);
  const brow = at(kit.box(1.8, 0.16, 0.1, F.m('stormDark')), 0, 1.72, 1.72); I.add(brow);
  const mouth = at(kit.box(1.0, 0.12, 0.06, F.m('dark')), 0, 0.6, 1.72); I.add(mouth);
  const glow = at(kit.box(3.0, 0.08, 3.0, F.g('bolt', 0.2)), 0, 0.02, 0); glow.castShadow = false; I.add(glow);
  const key = windKey(kit, F, 2); key.position.set(0, 1.4, -1.72); I.add(key);
  Object.assign(r, { eyes, glow, key, brow }); return r.root;
}
class AnvilSquall extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.8, height: 2.6 }); const pp = this.props;
    this.H = Math.max(1.5, num(pp.height, 6)); this.rest = Math.max(0.3, num(pp.rest, 1.5)); this.periodS = Math.max(1, num(pp.period, 5)); this.riseSpeed = Math.max(0.5, num(pp.riseSpeed, 1.6));
    this.gust = pp.gust !== false; this.dropSpeed = 22; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false;
  }
  init() {
    this.floorY = this.groundY(this.home.x, this.home.z, this.home.y + 0.2, 0.4, 3) ?? this.home.y; this.tDrop = this.H / this.dropSpeed; this.tRise = this.H / this.riseSpeed;
    try { this.shadow = decalDisc(this.ctx, 2.2, 0x1b1530, 0.15); this.shadow.position.set(this.home.x, this.floorY + 0.03, this.home.z); this.addFx(this.shadow); } catch (e) {}
  }
  cycleLen() { const w = Math.max(0.5, this.warnT + 0.3); return Math.max(this.period(this.periodS, 8), w + this.tDrop + this.rest + this.tRise + 0.1); }
  seq(c) {
    const w = Math.max(0.5, this.warnT + 0.3);
    if (c < w) return { off: this.H, ph: 'warn', k: c / w };
    if ((c -= w) < this.tDrop) return { off: this.H - this.dropSpeed * c, ph: 'drop', k: 1 };
    if ((c -= this.tDrop) < this.rest) return { off: 0, ph: 'rest', k: 0 };
    if ((c -= this.rest) < this.tRise) return { off: this.riseSpeed * c, ph: 'rise', k: 0 };
    return { off: this.H, ph: 'hang', k: 0 };
  }
  clockStep(T, dt) {
    const q = this.seq(mod(T, this._cycleLen));
    this.place(this.home.x, this.floorY + q.off, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: q.ph !== 'rest' });
    if (q.ph === 'drop') this.crush();
    if (q.ph === 'rest' && this.ph === 'drop') this.land();
    this.ph = q.ph; this.k = q.k; this.telegraph(q.ph === 'warn' ? q.k : 0);
    if (this.shadow) this.shadow.material.opacity = 0.12 + 0.5 * (1 - q.off / this.H) + (q.ph === 'warn' ? 0.25 * q.k : 0);
  }
  crush() {
    const p = this.ctx.player; if (!p?.pos || p.dead) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    if (Math.abs(dx) < 1.9 && Math.abs(dz) < 1.9 && p.pos.y + 1.6 > this.pos.y - 0.05 && p.pos.y < this.pos.y + 0.8) this.hurtPlayer(1, 1.8, v2.set(this.pos.x - dx, this.pos.y, this.pos.z - dz));
  }
  land() {
    this.sfx('pound', { pitch: 0.55 }); this.fx('dust', this.pos, { count: 20, speed: 5 }); this.fx('ring', v1.copy(this.pos).setY(this.floorY + 0.1), { size: 4, color: 0xdfe8f4 });
    const p = this.ctx.player; const d = p?.pos ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 99; if (d < 12) this.shake(0.4 * (1 - d / 12), 260);
    // downdraft: a ring gust that shoves the hero outward if standing on the same floor within 6 m (jump it)
    if (this.gust && p?.pos && d > 1.9 && d < 6 && p.grounded && Math.abs(p.pos.y - this.floorY) < 0.8 && p.vel) { const k = 9 * (1 - d / 6) + 3; p.vel.x += ((p.pos.x - this.pos.x) / d) * k; p.vel.z += ((p.pos.z - this.pos.z) / d) * k; }
  }
  animate(dt) { const r = this.rig; r.glow.material.emissiveIntensity = this.ph === 'warn' ? 0.4 + this.k * 2 : 0.15; r.brow.position.y = this.ph === 'warn' || this.ph === 'drop' ? 1.62 : 1.72; spinPin(r, dt, 2); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 5. PROPELLER PATROL: beanie-prop imp flying a closed loop with altitude waves; its prop wash shoves anyone behind it
// =====================================================================================================================
function buildPropImp(kit) {
  const F = CK(kit); const r = makeRig(kit, 0.9), I = r.inner;
  I.add(sc(at(ball(kit, 0.38, F.m('teal')), 0, 0.42, 0), 1, 0.95, 1));
  I.add(sc(at(ball(kit, 0.25, F.m('canvas')), 0, 0.34, 0.2), 1, 0.8, 0.7));
  const eyes = at(bigEyes(kit, 0.1, 0.13), 0, 0.52, 0.32); I.add(eyes);
  const g = goggles(kit, 0.38); g.position.y = 0.62; I.add(g);
  const cap = at(cylC(kit, 0.28, 0.36, 0.16, F.m('cadet'), 12), 0, 0.78, 0); I.add(cap);
  const prop = propeller(kit, 0.6, 2, 'gold'); prop.position.set(0, 0.95, 0); prop.rotation.x = -Math.PI / 2; I.add(prop);
  for (const sx of [-1, 1]) I.add(at(coneC(kit, 0.06, 0.3, F.m('teal'), 5), sx * 0.36, 0.38, -0.05, 0, 0, sx * 1.3));
  const key = windKey(kit, F, 0.7); key.position.set(0, 0.42, -0.36); I.add(key);
  Object.assign(r, { eyes, prop, key }); return r.root;
}
class PropPatrol extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.42, height: 0.9 }); const pp = this.props;
    this.R = Math.max(0.5, num(pp.radius, 4)); this.periodS = Math.max(1, num(pp.period, 8)); this.amp = Math.max(0, num(pp.amp, 1.5)); this.waves = Math.max(0, Math.round(num(pp.waves, 2)));
    this.dir = pp.dir === 'cw' ? -1 : 1; this.wash = Math.max(0, num(pp.wash, 6));
  }
  cycleLen() { return this.period(this.periodS, 8); }
  clockStep(T, dt) {
    const th = this.dir * TAU * (T / this._cycleLen); const cx = this.home.x, cz = this.home.z;
    const [ox, oz] = LOCAL(this.homeYaw, Math.sin(th) * this.R, -Math.cos(th) * this.R + this.R);
    const y = this.home.y + this.amp * Math.sin(this.waves * th);
    const [tx, tz] = LOCAL(this.homeYaw, Math.cos(th) * this.dir, Math.sin(th) * this.dir);
    this.place(cx + ox, y, cz + oz, yawOf(tx, tz), dt, { turnRate: 14, air: true });
    // prop wash: a 3 m tube behind the imp pushes the hero backwards along its tail
    const p = this.ctx.player; if (this.wash > 0 && p?.pos && p.vel && !p.dead) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const dx = p.pos.x - this.pos.x, dy = p.pos.y + 0.8 - this.pos.y, dz = p.pos.z - this.pos.z; const along = -(dx * fx + dz * fz);
      if (along > 0.4 && along < 3.2 && Math.abs(dx * fz - dz * fx) < 1 && Math.abs(dy) < 1.2) { p.vel.x -= fx * this.wash * dt * 6; p.vel.z -= fz * this.wash * dt * 6; if ((this._wf = (this._wf || 0) - dt) <= 0) { this._wf = 0.12; this.fx('sparkle', v1.set(this.pos.x - fx * 1.2, this.pos.y + 0.5, this.pos.z - fz * 1.2), { count: 1, color: 0xffffff }); } }
    }
  }
  animate(dt) { const r = this.rig; r.prop.rotation.z += dt * 30; spinPin(r, dt, 8); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 6. KITE TRAIN (rig) + member: diamond kites tracing a figure-eight one after another across a gap
// =====================================================================================================================
function buildKite(kit) {
  const F = CK(kit); const r = makeRig(kit, 1.2), I = r.inner;
  const s = new THREE.Shape(); s.moveTo(0, 0.75); s.lineTo(0.55, 0.05); s.lineTo(0, -0.6); s.lineTo(-0.55, 0.05); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); geo.translate(0, 0.55, 0);
  const sail = kit.mesh(geo, F.m('cadet')); I.add(sail);
  const s2 = new THREE.Shape(); s2.moveTo(0, 0.4); s2.lineTo(0.3, 0.05); s2.lineTo(0, -0.3); s2.lineTo(-0.3, 0.05); s2.closePath();
  const g2 = new THREE.ExtrudeGeometry(s2, { depth: 0.07, bevelEnabled: false }); g2.rotateX(-Math.PI / 2); g2.translate(0, 0.551, 0); I.add(kit.mesh(g2, F.m('gold')));
  I.add(at(kit.box(0.04, 0.04, 1.3, F.m('woodDark')), 0, 0.62, 0.05)); I.add(at(kit.box(1.05, 0.04, 0.04, F.m('woodDark')), 0, 0.62, 0.1));
  const eyes = at(bigEyes(kit, 0.1, 0.14), 0, 0.68, 0.32); eyes.rotation.x = -Math.PI / 2; I.add(eyes);
  const tail = new THREE.Group(); tail.position.set(0, 0.55, -0.6); I.add(tail);
  for (let i = 0; i < 4; i++) { const b = at(kit.box(0.18, 0.05, 0.14, F.m(i % 2 ? 'gold' : 'canvas')), 0, 0, -0.25 - i * 0.3, 0, 0, 0.7); b.name = 'bow' + i; tail.add(b); }
  const key = windKey(kit, F, 0.7); key.position.set(0, 0.7, -0.2); I.add(key);
  Object.assign(r, { eyes, tail, key }); return r.root;
}
class KiteTrain extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 4)), 1, 10); this.a = Math.max(0.5, num(pp.a, 5)); this.b = Math.max(0, num(pp.b, 2)); this.periodS = Math.max(2, num(pp.period, 10)); this.lift = num(pp.lift, 2); }
  spawnAll() { this.clock.T0 = this.phase * this.periodS; for (let i = 0; i < this.count; i++) { const q = this.slotPose(this.clock.now(), i, {}); const e = this.spawnMember('cloud_cw_kite', q, q.yaw, { bounce: this.props.bounce }); if (e) e.slot = i; } }
  slotPose(T, i, out) {
    const th = TAU * (T / this.periodS) - (i * TAU) / Math.max(this.count, 1) * 0.5 / Math.max(1, this.count / 4);
    const lx = this.a * Math.sin(th), lz = this.b * Math.sin(2 * th), ly = this.lift + 0.6 * Math.cos(2 * th);
    const tx = this.a * Math.cos(th), tz = 2 * this.b * Math.cos(2 * th); const [wx, wz] = LOCAL(this.yaw, lx, lz), [twx, twz] = LOCAL(this.yaw, tx, tz);
    out.x = this.pos.x + wx; out.y = this.pos.y + ly; out.z = this.pos.z + wz; out.yaw = yawOf(twx, twz); out.bank = clamp(-tz * 0.08, -0.6, 0.6); return out;
  }
}
class Kite extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.9, bounce: 4 }); this.slot = 0; this.q = {}; }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q); this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: Infinity, air: true }); this.rig.spin.rotation.z = q.bank; }
  onStomp() { this.springStomp(this.bounceH); }   // the sail is a trampoline
  onTouch(player) { this.hurtPlayer(1, 1); }        // the snapping tail and frame sting from the side
  animate(dt) { const r = this.rig; r.tail.children.forEach((b, i) => { b.position.x = Math.sin(this.t * 6 - i) * 0.12 * (i + 1); }); spinPin(r, dt, 6); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 7. RAT RELAY (rig) + member: rigging rats running up and down a rope line in counter-phase: a timing gate on climbs
// =====================================================================================================================
function buildRelayRat(kit) {
  const F = CK(kit); const r = makeRig(kit, 0.5), I = r.inner;
  I.add(sc(at(ball(kit, 0.22, F.m('storm')), 0, 0.22, 0), 0.9, 0.8, 1.4)); I.add(sc(at(ball(kit, 0.14, F.m('storm')), 0, 0.3, 0.3), 1, 0.9, 1.3));
  I.add(at(ball(kit, 0.04, F.m('pink')), 0, 0.33, 0.48)); const eyes = at(bigEyes(kit, 0.06, 0.1), 0, 0.4, 0.38); I.add(eyes);
  for (const sx of [-1, 1]) I.add(at(cylC(kit, 0.08, 0.08, 0.03, F.m('pink'), 10), sx * 0.12, 0.45, 0.26, Math.PI / 2, 0, 0));
  I.add(at(kit.box(0.24, 0.05, 0.22, F.m('cadet')), 0, 0.42, 0.26)); I.add(at(cylC(kit, 0.02, 0.03, 0.5, F.m('pink'), 5), 0, 0.2, -0.45, -Math.PI / 2 + 0.3, 0, 0));
  const key = windKey(kit, F, 0.5); key.position.set(0, 0.36, -0.15); I.add(key);
  Object.assign(r, { eyes, key }); return r.root;
}
function buildRelayRope(kit, part) {
  const F = CK(kit); const g = new THREE.Group(); const H = Math.max(1, num(part?.props?.height, 6));
  g.add(at(cylC(kit, 0.05, 0.05, H + 0.6, F.m('rope'), 6), 0, (H + 0.6) / 2, 0)); g.add(at(kit.box(0.6, 0.12, 0.6, F.m('woodDark')), 0, 0, 0)); g.add(at(torusC(kit, 0.16, 0.04, F.m('copper'), undefined, 12), 0, H + 0.6, 0, Math.PI / 2, 0, 0));
  return g;
}
class RatRelay extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: buildRelayRope(ctx.kit, part) }); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 2)), 1, 6); this.H = Math.max(1, num(pp.height, 6)); this.speed = Math.max(0.3, num(pp.speed, 2.5)); this.pause = Math.max(0, num(pp.pause, 0.5)); }
  spawnAll() { this.cyc = 2 * (this.H / this.speed + this.pause); this.clock.T0 = this.phase * this.cyc; for (let i = 0; i < this.count; i++) { const q = this.slotPose(this.clock.now(), i, {}); const e = this.spawnMember('cloud_cw_relay_rat', q, q.yaw); if (e) e.slot = i; } }
  slotPose(T, i, out) {
    const c = mod(T + (i % 2 ? this.cyc / 2 : 0) + Math.floor(i / 2) * 0.35, this.cyc), half = this.cyc / 2, run = this.H / this.speed;
    const up = c < half; const u = up ? c : c - half; const s = u < run ? u / run : 1; const h = up ? s * this.H : (1 - s) * this.H;
    const side = i % 2 ? -1 : 1; const [ox, oz] = LOCAL(this.yaw, side * 0.18, 0.12);
    out.x = this.pos.x + ox; out.y = this.pos.y + 0.2 + h; out.z = this.pos.z + oz; out.yaw = this.yaw; out.up = up; out.moving = u < run; return out;
  }
}
class RelayRat extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5 }); this.slot = 0; this.q = {}; }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q); this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: Infinity, air: true }); this.rig.spin.rotation.x = q.up ? -1.3 : 1.3; this.moving = q.moving; if (q.moving && !this._mv) this.sfx('squeak', { pitch: 1.6, volume: 0.3 }); this._mv = q.moving; }
  animate(dt) { spinPin(this.rig, dt, this.moving ? 12 : 2); this.eyeAnim(this.rig.eyes); }
}

// =====================================================================================================================
// 8. BROADSIDE BATTERY: a row of deck cannons lobbing cannonballs in a rolling sequence onto marked landing spots
// =====================================================================================================================
function buildBattery(kit, part) {
  const F = CK(kit); const g = new THREE.Group(); const n = clamp(Math.round(num(part?.props?.count, 4)), 1, 8), gap = Math.max(1, num(part?.props?.spacing, 2));
  const w = (n - 1) * gap + 1.6; g.add(at(kit.box(w, 0.5, 1.8, F.m('woodDark')), 0, 0, 0)); g.add(at(kit.box(w + 0.1, 0.1, 1.9, F.m('copper')), 0, 0.5, 0));
  const barrels = new THREE.Group(); barrels.name = 'barrels'; g.add(barrels);
  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * gap) / 2 + i * gap; const b = new THREE.Group(); b.position.set(x, 0.9, 0); b.name = 'b' + i; barrels.add(b);
    b.add(at(cylC(kit, 0.24, 0.3, 1.4, F.m('copper'), 12), 0, 0, 0.2, Math.PI / 2 - 0.5, 0, 0)); b.add(at(torusC(kit, 0.27, 0.05, F.m('gold'), undefined, 12), 0, 0.33, 0.78, -0.5, 0, 0));
    for (const sx of [-1, 1]) b.add(at(cylC(kit, 0.25, 0.25, 0.1, F.m('wood'), 12), sx * 0.34, -0.25, -0.1, 0, 0, Math.PI / 2));
    const fuse = at(ball(kit, 0.07, F.g('gold', 0.2)), 0, 0.25, -0.45); fuse.name = 'fuse'; b.add(fuse);
  }
  const eyes = at(bigEyes(kit, 0.14, 0.26, { angry: true }), 0, 0.3, 0.92); g.add(eyes);
  const r = makeRig(kit, 1); r.inner.add(g); const key = windKey(kit, F, 1); key.position.set(0, 0.5, -0.95); r.inner.add(key); Object.assign(r, { eyes, barrels, key }); return r.root;
}
class Battery extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.9, height: 1.2 }); const pp = this.props;
    this.n = clamp(Math.round(num(pp.count, 4)), 1, 8); this.gap = Math.max(1, num(pp.spacing, 2)); this.range = Math.max(2, num(pp.range, 10)); this.step = Math.max(0.2, num(pp.step, 0.6));
    this.flight = Math.max(0.5, num(pp.flight, 1.4)); this.arcH = Math.max(1, num(pp.arc, 5)); this.rest = Math.max(0, num(pp.rest, 1.5));
    this.stompable = false; this.contactDamage = 0; this.noContact = true; this.balls = []; this.trick = new Set(['pound', 'explosion', 'star', 'crush']);
  }
  onHit(hit, ctx = this.ctx) { if (!this.trick.has(hit?.kind)) { this.sfx('clang', { pitch: 0.8 }); this.poke(-0.15); return false; } return super.onHit(hit, ctx); }
  init() {
    this.spots = [];
    for (let i = 0; i < this.n; i++) {
      const decal = this.addFx(decalDisc(this.ctx, 1.1, 0xff4d4d, 0.25));
      decal.material = decal.material.clone(); decal.userData.ownMat = true;
      const m = this.addFx(ball(this.ctx.kit, 0.32, CK(this.ctx.kit).m('iron')));
      m.visible = false;
      this.spots.push({decal, ball:m, up:new THREE.Vector3(), from:new THREE.Vector3(), to:new THREE.Vector3()});
    }
  }
  aim() {
    const f = this.gravityFrame;
    for (let i = 0; i < this.n; i++) {
      const s = this.spots[i], lx = (i - (this.n - 1) / 2) * this.gap;
      const [ox, oz] = LOCAL(this.homeYaw, lx, this.range), [sx, sz] = LOCAL(this.homeYaw, lx, 1);
      s.from.set(this.home.x + sx, this.home.y + 1.4, this.home.z + sz);
      const x = this.home.x + ox, z = this.home.z + oz;
      const gy = this.ctx.world?.groundAt?.(x, z, this.home.y + 6, 30, {ignore:this})?.y;
      s.to.set(x, gy ?? this.home.y, z); s.up.set(0, 1, 0);
      // Both the landing mark and the last ball sample use the same
      // surface normal. Keep the flight itself in the gun's frame.
      if (f?.orbit) {
        const hit = markOnPlanet(f, s.to);
        s.to.copy(hit.pos).applyQuaternion(f.inv);
        s.up.copy(hit.axis).applyQuaternion(f.inv);
      }
      s.decal.position.copy(s.to).addScaledVector(s.up, 0.03);
      s.decal.quaternion.setFromUnitVectors(v1.set(0,1,0), s.up);
      if (f) { s.decal.position.applyQuaternion(f.q); s.decal.quaternion.premultiply(f.q); }
    }
  }
  onActiveChange(on) { if (!on) for (const m of this.extras) m.visible = false; }
  onDeath() {
    this.onActiveChange(false);
    for (const s of this.spots || []) s.flying = false;
  }
  cycleLen() { return this.period(this.n * this.step + this.flight + this.rest, 8); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    if (stationChanged(this)) this.aim();
    // Rescale the entire sequence for beat sync so the last cannon
    // still fires. The first barrel warns during the previous rest.
    const raw = this.n * this.step + this.flight + this.rest;
    const c = mod(T, this._cycleLen) * raw / this._cycleLen;
    const p = this.ctx.player;
    for (let i = 0; i < this.n; i++) {
      const s = this.spots[i], t0 = i * this.step;
      const u = (c - t0) / this.flight;
      const warn = 1 - mod(t0 - c, raw) / Math.max(0.3, this.warnT);
      const fuse = this.rig.barrels?.children?.[i]?.getObjectByName?.('fuse');
      if (fuse) fuse.material.emissiveIntensity = warn > 0 && warn < 1 ? 0.4 + warn * 2.5 : 0.2;
      s.decal.visible = true;
      s.decal.material.opacity = u > 0 && u < 1 ? 0.25 + 0.45 * u : warn > 0 && warn < 1 ? 0.3 : 0.18;
      if (u >= -1e-8 && u <= 1 + 1e-8) {
        if (!s.flying) {
          s.flying = true; this.sfx('cannon', { pitch: 1.1, volume: 0.5 });
          this.fx('smoke', v1.copy(s.from).setY(s.from.y + 0.2), { count: 4, size: 0.6 });
        }
        const up = v2.set(0, 1, 0).lerp(s.up, u).normalize();
        const at = v1.lerpVectors(s.from, s.to, u).addScaledVector(up, 0.32);
        at.y += this.arcH * 4 * u * (1 - u);
        s.ball.visible = true; s.ball.position.copy(at);
        if (this.gravityFrame) s.ball.position.applyQuaternion(this.gravityFrame.q);
        if (roundContact(this.ctx, p, at, 0.32)) this.hurtPlayer(1, 1.2, at);
      } else if (s.flying) {
        s.flying = false; s.ball.visible = false;
        this.fx('debris', v1.copy(s.to).addScaledVector(s.up, 0.3), { count: 8, color: 0x4a5060 });
        this.fx('ring', v1.copy(s.to).addScaledVector(s.up, 0.1), { size: 1.4, color: 0xffa04a });
        this.sfx('pound', { pitch: 1.2, volume: 0.4 });
        const at = v1.copy(s.to).addScaledVector(s.up, 0.4);
        if (roundContact(this.ctx, p, at, 1.1)) this.hurtPlayer(1, 1.2, at);
      }
    }
  }
  animate(dt) { spinPin(this.rig, dt, 3); this.eyeAnim(this.rig.eyes); }
}

// =====================================================================================================================
// 9. WEATHERCOCK SPINNER: copper rooster turning to fixed bearings; its beak gust shoves ahead; only its tail side is safe to stomp
// =====================================================================================================================
function buildCock(kit) {
  const F = CK(kit); const r = makeRig(kit, 1.3), I = r.inner;
  I.add(at(cylC(kit, 0.45, 0.55, 0.3, F.m('stormDark'), 14), 0, 0.15, 0));
  const head = new THREE.Group(); head.position.y = 0.3; I.add(head);
  head.add(sc(at(ball(kit, 0.42, F.m('copper')), 0, 0.5, 0), 0.9, 1, 1.2));
  head.add(at(coneC(kit, 0.1, 0.3, F.m('gold'), 6), 0, 0.75, 0.6, Math.PI / 2, 0, 0));
  for (let i = 0; i < 3; i++) head.add(at(coneC(kit, 0.09, 0.28, F.m('cadet'), 6), 0, 1.02 + i * 0.02, 0.15 - i * 0.18, -0.3 + i * 0.3, 0, 0));
  const tail = new THREE.Group(); tail.position.set(0, 0.55, -0.45); head.add(tail);
  for (let i = 0; i < 4; i++) tail.add(at(kit.box(0.06, 0.6, 0.16, F.m(i % 2 ? 'gold' : 'copperDark')), (i - 1.5) * 0.12, 0.3, -0.1, -0.5, 0, (i - 1.5) * 0.25));
  const eyes = at(bigEyes(kit, 0.1, 0.28, { angry: true }), 0, 0.72, 0.38); head.add(eyes);
  const arrow = vaneArrow(kit, 1.2); arrow.position.y = 1.35; head.add(arrow);
  const key = windKey(kit, F, 0.8); key.position.set(0, 0.25, -0.5); I.add(key);
  Object.assign(r, { eyes, head, tail, key }); return r.root;
}
class Weathercock extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 1.3 }); const pp = this.props;
    this.bearings = String(pp.bearings ?? '0,90,180,270').split(/[ ,]+/).map(Number).filter(Number.isFinite); if (!this.bearings.length) this.bearings = [0];
    this.hold = Math.max(0.5, num(pp.hold, 2)); this.turnT = 0.5; this.reach = Math.max(1, num(pp.reach, 6)); this.force = Math.max(0, num(pp.force, 8)); this.vaneCh = String(pp.vane || '');
  }
  cycleLen() { return this.period(this.bearings.length * (this.hold + this.turnT), 8); }
  clockStep(T, dt) {
    const seg = this.hold + this.turnT, c = mod(T, this._cycleLen), i = Math.floor(c / seg), u = c - i * seg, n = this.bearings.length;
    const a0 = this.bearings[i % n] * Math.PI / 180, a1 = this.bearings[(i + 1) % n] * Math.PI / 180;
    let d = mod(a1 - a0 + Math.PI, TAU) - Math.PI; const turning = u > this.hold; const yaw = this.homeYaw + a0 + (turning ? d * smooth((u - this.hold) / this.turnT) : 0);
    this.place(this.home.x, this.home.y, this.home.z, yaw, dt, { turnRate: Infinity });
    this.telegraph(u > this.hold - Math.max(0.3, this.warnT) && !turning ? (u - (this.hold - Math.max(0.3, this.warnT))) / Math.max(0.3, this.warnT) : 0);
    if (u > this.hold - 0.45 && u < this.hold - 0.4 && !this._crowed) { this._crowed = true; this.sfx('whistle', { pitch: 1.6, volume: 0.4 }); } else if (u < 0.1) this._crowed = false;
    this.turning = turning;
    if (this.vaneCh) { const idx = clamp(Math.round(Math.sin(a0 + (turning ? d : 0))), -1, 1); try { this._vaneMap ||= this.ctx._cloudSky?.vanes; this.ctx._cloudSky?.vanes?.set(this.vaneCh, idx); } catch (e) {} }
    // gust out of the beak while holding a bearing
    const p = this.ctx.player; if (!turning && this.force > 0 && p?.pos && p.vel && !p.dead) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (along > 0.5 && along < this.reach && side < 1.2 + along * 0.2 && Math.abs(p.pos.y - this.pos.y) < 2.5) { const k = this.force * (1 - along / this.reach * 0.6); p.vel.x += fx * k * dt * 4; p.vel.z += fz * k * dt * 4; if ((this._gf = (this._gf || 0) - dt) <= 0) { this._gf = 0.08; this.fx('sparkle', v1.set(this.pos.x + fx * (1 + along * 0.5), this.pos.y + 1.1, this.pos.z + fz * (1 + along * 0.5)), { count: 1, color: 0xe8fff8 }); } }
    }
  }
  onStomp(player, ctx) { if (this.playerInFront(0.2)) { this.hurtPlayer(1, 1); return; } return super.onStomp(player, ctx); } // the comb and beak face front
  onTouch(player) { if (this.playerInFront(-0.2)) this.hurtPlayer(1, 1); else this.gentlePush(player, 4); }
  animate(dt) { const r = this.rig; r.tail.rotation.x = this.turning ? -0.3 : Math.sin(this.t * 3) * 0.08; spinPin(r, dt, 4); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 10. HAILSTONE SKIPPERS (rig) + member: a wave of tiny hailstone beetles skipping along a line in sequence (a swarm)
// =====================================================================================================================
function buildHailstone(kit) {
  const F = CK(kit); const r = makeRig(kit, 0.45), I = r.inner;
  I.add(sc(at(ball(kit, 0.24, F.t(0xe4f6ff, 0.92)), 0, 0.24, 0), 1, 0.85, 1.1)); for (const [x, z] of [[0.1, 0.05], [-0.12, -0.06], [0.02, -0.15]]) I.add(at(ball(kit, 0.06, F.m('cloud')), x, 0.42, z));
  const eyes = at(bigEyes(kit, 0.06, 0.09), 0, 0.3, 0.2); I.add(eyes);
  for (const sx of [-1, 1]) I.add(at(cylC(kit, 0.02, 0.02, 0.14, F.m('storm'), 5), sx * 0.15, 0.05, 0.05, 0, 0, sx * 0.6));
  const key = windKey(kit, F, 0.4); key.position.set(0, 0.28, -0.2); I.add(key);
  Object.assign(r, { eyes, key }); return r.root;
}
class Skippers extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 6)), 1, 16); this.hop = Math.max(0.5, num(pp.hop, 1.5)); this.len = Math.max(this.hop, num(pp.length, 9)); this.height = Math.max(0.2, num(pp.height, 1.2)); this.periodS = Math.max(0.3, num(pp.period, 0.8)); this.spread = clamp(num(pp.spread, 0.12), 0, 1); }
  spawnAll() { this.hops = Math.max(1, Math.floor(this.len / this.hop)); this.cyc = 2 * this.hops * this.periodS; this.clock.T0 = this.phase * this.cyc; for (let i = 0; i < this.count; i++) { const q = this.slotPose(this.clock.now(), i, {}); const e = this.spawnMember('cloud_cw_hailstone', q, q.yaw); if (e) e.slot = i; } }
  slotPose(T, i, out) {
    const t = mod(T - i * this.spread * this.periodS * 2, this.cyc), k = Math.floor(t / this.periodS), f = (t - k * this.periodS) / this.periodS;
    const fwdLeg = k < this.hops; const from = fwdLeg ? k : 2 * this.hops - k, to = fwdLeg ? k + 1 : 2 * this.hops - k - 1; const s = (from + (to - from) * f) * this.hop;
    const lat = ((i % 3) - 1) * 0.6; const [ox, oz] = LOCAL(this.yaw, lat, s);
    out.x = this.pos.x + ox; out.z = this.pos.z + oz; out.lift = this.height * 4 * f * (1 - f); out.y = this.pos.y; out.yaw = fwdLeg ? this.yaw : this.yaw + Math.PI; out.f = f; return out;
  }
}
class Hailstone extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.26, height: 0.45 }); this.slot = 0; this.q = {}; }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q); const gy = this.groundY(q.x, q.z, this.pos.y) ?? q.y; this.place(q.x, gy + q.lift, q.z, q.yaw, dt, { turnRate: 16, air: q.lift > 0.05 }); const low = q.f < 0.08 || q.f > 0.92; if (low && !this._low) { this.poke(-0.8); if (this.slot === 0) this.sfx('freeze', { pitch: 1.8, volume: 0.25 }); } this._low = low; }
  animate(dt) { spinPin(this.rig, dt, 10); this.eyeAnim(this.rig.eyes); }
}

// =====================================================================================================================
// 11. SEMAPHORE CADET: cadet-bot flagging a sequence (L / R / F / B); after each flag a strong gust blows that way (readable)
// =====================================================================================================================
function buildSemaphore(kit) {
  const F = CK(kit); const r = makeRig(kit, 1.5), I = r.inner;
  I.add(at(kit.roundedBox(0.7, 0.8, 0.5, 0.12, F.m('navy')), 0, 0.3, 0)); I.add(at(kit.box(0.72, 0.1, 0.52, F.m('gold')), 0, 0.72, 0));
  I.add(at(cylC(kit, 0.12, 0.16, 0.3, F.m('iron'), 10), 0, 0.05, 0));
  const head = at(kit.roundedBox(0.5, 0.42, 0.44, 0.14, F.m('canvas')), 0, 0.84, 0); I.add(head);
  const cap = cadetCap(kit, 1.2); cap.position.set(0, 1.25, 0); I.add(cap);
  const eyes = at(bigEyes(kit, 0.08, 0.13), 0, 1.06, 0.23); I.add(eyes);
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.4, 0.95, 0); I.add(arm); arms.push(arm);
    arm.add(at(cylC(kit, 0.04, 0.04, 0.9, F.m('woodLight'), 6), 0, 0.45, 0));
    const flag = at(kit.box(0.04, 0.36, 0.44, F.m(sx < 0 ? 'cadet' : 'gold')), 0, 0.78, 0.22); arm.add(flag);
  }
  const key = windKey(kit, F, 0.8); key.position.set(0, 0.4, -0.3); I.add(key);
  Object.assign(r, { eyes, arms, key }); return r.root;
}
const SEM_DIR = { F: 0, R: -Math.PI / 2, B: Math.PI, L: Math.PI / 2 };
class Semaphore extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.5 }); const pp = this.props;
    this.seq = String(pp.sequence ?? 'LRFR').toUpperCase().replace(/[^LRFBW]/g, '') || 'F'; this.flagT = Math.max(0.4, num(pp.flagTime, 1)); this.blowT = Math.max(0.3, num(pp.blowTime, 1.5)); this.reach = Math.max(2, num(pp.reach, 10)); this.force = Math.max(0, num(pp.force, 10));
  }
  cycleLen() { return this.period(this.seq.length * (this.flagT + this.blowT), 8); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const seg = this.flagT + this.blowT, c = mod(T, this._cycleLen), i = Math.floor(c / seg), u = c - i * seg; const ch = this.seq[i % this.seq.length];
    this.cur = ch; this.blowing = ch !== 'W' && u >= this.flagT; this.flagK = Math.min(1, u / (this.flagT * 0.6)); this.telegraph(!this.blowing && ch !== 'W' ? u / this.flagT : 0);
    if (this.blowing && !this._b) { this.sfx('whoosh', { pitch: 0.8, volume: 0.6 }); } this._b = this.blowing;
    const p = this.ctx.player; if (!this.blowing || !p?.pos || !p.vel || p.dead) return;
    const a = this.homeYaw + SEM_DIR[ch], fx = Math.sin(a), fz = Math.cos(a);
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (along > -1 && along < this.reach && side < 2.2 && Math.abs(p.pos.y - this.pos.y) < 4) { p.vel.x += fx * this.force * dt * 5; p.vel.z += fz * this.force * dt * 5; }
    if ((this._gf = (this._gf || 0) - dt) <= 0) { this._gf = 0.07; const s = 1 + ((this.t * 7) % this.reach); this.fx('sparkle', v1.set(this.pos.x + fx * s, this.pos.y + 1 + Math.sin(s) * 0.5, this.pos.z + fz * s), { count: 1, color: 0xe8fff8 }); }
  }
  animate(dt) {
    const r = this.rig, ch = this.cur || 'W', k = this.flagK || 0;
    const pose = { F: [-2.6, 2.6], B: [0.4, -0.4], L: [-2.8, -0.3], R: [0.3, 2.8], W: [-0.2, 0.2] }[ch];
    r.arms[0].rotation.z += (pose[0] * k - r.arms[0].rotation.z) * Math.min(1, dt * 12); r.arms[1].rotation.z += (pose[1] * k - r.arms[1].rotation.z) * Math.min(1, dt * 12);
    spinPin(r, dt, this.blowing ? 14 : 3); this.eyeAnim(r.eyes);
  }
}

// =====================================================================================================================
// 12. SWABBER LOOP: deckhand mopping up and down a lane; the soapy strip it leaves slides you along until it dries
// =====================================================================================================================
function buildSwabber(kit) {
  const F = CK(kit); const r = makeRig(kit, 1.2), I = r.inner;
  I.add(sc(at(ball(kit, 0.36, F.m('canvas')), 0, 0.5, 0), 1, 1.1, 0.9)); I.add(at(kit.box(0.74, 0.12, 0.6, F.m('cadet')), 0, 0.46, 0));
  for (let i = 0; i < 3; i++) I.add(at(kit.box(0.74, 0.04, 0.62, F.m('navy')), 0, 0.3 + i * 0.16, 0));
  I.add(at(ball(kit, 0.26, F.m('storm')), 0, 1.02, 0.02)); const eyes = at(bigEyes(kit, 0.07, 0.11), 0, 1.06, 0.22); I.add(eyes);
  const hat = at(cylC(kit, 0.22, 0.26, 0.12, F.m('canvas'), 12), 0, 1.25, 0); I.add(hat);
  const mop = new THREE.Group(); mop.position.set(0.3, 0.6, 0.3); I.add(mop);
  mop.add(at(cylC(kit, 0.03, 0.03, 1.1, F.m('woodLight'), 6), 0, -0.1, 0.25, 0.9, 0, 0));
  for (let i = 0; i < 7; i++) mop.add(at(cylC(kit, 0.03, 0.02, 0.3, F.m('rope'), 4), (i - 3) * 0.05, -0.52, 0.7, 0.9 + (i % 2) * 0.2, 0, 0));
  const bucket = at(cylC(kit, 0.16, 0.13, 0.25, F.m('copper'), 10), -0.38, 0.12, 0); I.add(bucket);
  const key = windKey(kit, F, 0.7); key.position.set(0, 0.55, -0.35); I.add(key);
  Object.assign(r, { eyes, mop, key }); return r.root;
}
class SwabberLoop extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.2 }); const pp = this.props;
    this.range = Math.max(1, num(pp.range, 8)); this.speed = Math.max(0.3, num(pp.speed, 1.8)); this.dry = Math.max(0.5, num(pp.dry, 3)); this.slide = Math.max(0, num(pp.slide, 7)); this.cells = [];
  }
  init() {
    const n = Math.max(2, Math.ceil(this.range)); const f = fwd(this.homeYaw, v1);
    for (let i = 0; i < n; i++) { const s = (i + 0.5) * (this.range / n); const x = this.home.x + f.x * s, z = this.home.z + f.z * s; const y = this.groundY(x, z, this.home.y) ?? this.home.y; const c = { s, x, z, y, wetAt: -99, dir: 1 };
      try { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, this.range / n + 0.02).rotateX(-Math.PI / 2), this.ctx.kit.mat(0xbfefff, { transparent: true, opacity: 0, depthWrite: false })); m.position.set(x, y + 0.025, z); m.rotation.y = this.homeYaw; m.renderOrder = 2; m.castShadow = false; this.addFx(m); c.m = m; } catch (e) {}
      this.cells.push(c); }
  }
  cycleLen() { return this.period(2 * this.range / this.speed + 0.6, 8); }
  clockStep(T, dt) {
    const L = this._cycleLen, c = mod(T, L), half = L / 2, out = c < half, u = (out ? c : c - half) / half; const s = (out ? u : 1 - u) * this.range;
    const f = fwd(this.homeYaw, v1), x = this.home.x + f.x * s, z = this.home.z + f.z * s, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, out ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: Math.PI / 0.3 });
    const now = this.ctx.time || 0; const p = this.ctx.player;
    for (const cell of this.cells) {
      if (Math.abs(cell.s - s) < 0.5) { cell.wetAt = now; cell.dir = out ? 1 : -1; }
      const wet = clamp(1 - (now - cell.wetAt) / this.dry, 0, 1); if (cell.m) cell.m.material.opacity = 0.55 * wet;
      if (wet > 0.05 && p?.pos && p.vel && p.grounded && !p.dead && Math.abs(p.pos.y - cell.y) < 0.4) {
        const dx = p.pos.x - cell.x, dz = p.pos.z - cell.z, along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
        if (Math.abs(along) < this.range / this.cells.length / 2 + 0.05 && side < 0.65) { const k = this.slide * wet * cell.dir; p.vel.x += f.x * k * dt * 6; p.vel.z += f.z * k * dt * 6; }
      }
    }
  }
  animate(dt) { const r = this.rig; r.mop.rotation.y = Math.sin(this.t * 8) * 0.5; spinPin(r, dt, 5); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// 13. ECHO GULL: a cadet's training gull that flies along YOUR path exactly `delay` seconds behind you; never stop on your own trail
// =====================================================================================================================
function buildGull(kit) {
  const F = CK(kit); const r = makeRig(kit, 0.6), I = r.inner;
  I.add(sc(at(ball(kit, 0.26, F.m('cloud')), 0, 0.3, 0), 0.9, 0.85, 1.4)); I.add(sc(at(ball(kit, 0.17, F.m('cloud')), 0, 0.42, 0.3), 1, 1, 1.1));
  I.add(at(coneC(kit, 0.06, 0.22, F.m('gold'), 6), 0, 0.4, 0.5, Math.PI / 2, 0, 0)); const eyes = at(bigEyes(kit, 0.06, 0.12, { angry: true }), 0, 0.5, 0.4); I.add(eyes);
  const wings = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.18, 0.36, 0); I.add(w); wings.push(w); w.add(at(kit.box(0.6, 0.04, 0.26, F.m('cloudShade')), sx * 0.3, 0, 0)); w.add(at(kit.box(0.2, 0.045, 0.2, F.m('storm')), sx * 0.58, 0, -0.02)); }
  I.add(at(kit.box(0.2, 0.04, 0.24, F.m('cloudShade')), 0, 0.32, -0.42));
  const key = windKey(kit, F, 0.5); key.position.set(0, 0.42, -0.2); I.add(key);
  Object.assign(r, { eyes, wings, key }); return r.root;
}
class EchoGull extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.32, height: 0.6, bounce: 3 }); const pp = this.props; this.delay = clamp(num(pp.delay, 2), 0.5, 10); this.wake = Math.max(1, num(pp.wake, 8)); this.lift = num(pp.lift, 0.6); this.trail = []; this.awake = false; this.noSync = true; }
  clockStep(T, dt) {
    const p = this.ctx.player, now = this.ctx.time || 0;
    if (!this.awake) { this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); if (p?.pos && !p.dead && p.pos.distanceTo(this.home) < this.wake) { this.awake = true; this.wakeT = now; this.showAlert(0.8); this.sfx('whistle', { pitch: 1.8, volume: 0.5 }); this.trail.length = 0; } return; }
    // A delayed waypoint is fixed in world space even as the bird turns.
    if(p?.pos&&!p.dead){
      const point=p.pos.clone();
      if(this.gravityFrame)point.applyQuaternion(this.gravityFrame.q);
      this.trail.push({t:now,point});
    }
    while (this.trail.length > 2 && this.trail[1].t <= now - this.delay) this.trail.shift();
    const sample=this.trail[0]; if(!sample)return;
    const a=sample.point.clone();
    if(this.gravityFrame)a.applyQuaternion(this.gravityFrame.inv);
    const ready = now - this.wakeT > this.delay * 0.3; let tx = a.x, ty = a.y + this.lift, tz = a.z;
    if (!ready) { const k = (now - this.wakeT) / (this.delay * 0.3); tx = this.home.x + (a.x - this.home.x) * k; ty = this.home.y + (a.y + this.lift - this.home.y) * k; tz = this.home.z + (a.z - this.home.z) * k; }
    const dx = tx - this.pos.x, dz = tz - this.pos.z; this.place(tx, ty, tz, Math.hypot(dx, dz) > 0.02 ? yawOf(dx, dz) : this.yaw, dt, { turnRate: 12, air: true });
    if (p?.dead) { this.awake = false; }
  }
  revive() { super.revive(); this.awake = false; this.trail.length = 0; }
  animate(dt) { const r = this.rig; r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * (this.awake ? 18 : 3)) * 0.6; }); spinPin(r, dt, 6); this.eyeAnim(r.eyes); }
}

// =====================================================================================================================
// definitions
// =====================================================================================================================
const fwdLine = (len, color = 0x7fd3ff, y = 0.1) => gLine([[0, y, 0], [0, y, len]], color);
export const CLOCKWORK = [
  CWD({ id: 'cloud_cw_lane_drifter', label: 'Lane Drifter Shoal', touch: 'B', size: [1.2, 1, 1.2], scaleMode: 'none', bounce: 4, tags: ['fish', 'balloon', 'stepping stones', 'conveyor', 'convoy'],
    description: 'A shoal of balloon-fish carried along a route at even spacing like a breeze-borne conveyor: hop from back to back across the gap. On open routes each fish pops at the end and re-forms at the start.',
    props: { ...ROUTE(14), count: CN('Fish', 4, 1, 12, 1, 'How many fish share the route, evenly spaced'), speed: CN('Speed (m/s)', 2.5, 0.2, 12, 0.1, 'How fast the current carries them'), height: CN('Float height (m)', 0, -4, 12, 0.25, 'Height above the route line') },
    buildMesh: (part, kit) => { const g = new THREE.Group(); const r = routeLocalPts(part.props || {}); const f = buildDrifterFish(kit); f.position.set(r.pts[0][0], num(part.props?.height, 0), r.pts[0][2]); g.add(f); return g; },
    create: (part, ctx) => new DrifterRig(part, ctx), editorGizmo: (part) => gRoute(part, 0x7fd3ff, num(part.props?.height, 0) + 0.4) }),
  CWD({ id: 'cloud_cw_barometer_bobber', label: 'Barometer Bobber', touch: 'P', size: [2.6, 1.6, 2.6], tags: ['barometer', 'platform', 'elevator', 'balloon', 'ride', 'pressure'],
    description: 'A brass barometer balloon with a round deck: rises and sinks along a vertical line on a steady period, or follows the level PRESSURE variable (Pressure Valves and rules move every bobber at once). Its needle shows where it is heading.',
    props: { travel: CN('Travel (m)', 5, 0.5, 40, 0.5, 'Height between its lowest and highest point'), period: CN('Period (s)', 6, 1, 60, 0.5, 'Seconds for one full up-and-down'), follow: CS('Moves with', ['clock', 'pressure'], 'clock', 'Clock: bobs on its period. Pressure: its height follows the level variable (0 = bottom, 1 = top)'), var: CT('Pressure variable', 'pressure', 'Level variable read when Moves with is Pressure (0 to 1)') },
    colliders: () => [boxCollider(2.4, 0.3, 2.4, [0, 0, 0])],
    buildMesh: (part, kit) => buildBobber(kit), create: (part, ctx) => new Bobber(part, ctx), editorGizmo: (part) => gGroup(gLine([[0, 0.4, 0], [0, 0.4 + num(part.props?.travel, 5), 0]]), gCircle(1.2, num(part.props?.travel, 5) + 0.4, 0x7fd3ff)) }),
  CWD({ id: 'cloud_cw_thunderhead_pacer', label: 'Thunderhead Pacer', touch: 'H', size: [2.6, 1.6, 2.2], tags: ['storm', 'cloud', 'lightning', 'strike', 'area denial'],
    description: 'A brooding storm cloud that paces a line high overhead. At each end of its walk it rumbles and glows, then strikes straight down onto the scorch mark below: cross under it mid-walk. Only a ground pound, a blast or lightning disperses it.',
    props: { range: CN('Walk (m)', 8, 0, 40, 0.5, 'Distance between the two strike marks (along its facing)'), speed: CN('Speed (m/s)', 2.5, 0.3, 12, 0.1, 'Walking speed between the marks'), strike: CN('Strike wait (s)', 1.2, 0.3, 6, 0.1, 'Time spent over each mark (the warning glow is part of it)') },
    buildMesh: (part, kit) => buildThunderhead(kit), create: (part, ctx) => new Thunderhead(part, ctx), editorGizmo: (part) => { const L = num(part.props?.range, 8); return gGroup(fwdLine(L, 0xffe14d, 0.8), gCircle(1.3, -0.2), (() => { const c = gCircle(1.3, -0.2); c.position.z = L; return c; })()); } }),
  CWD({ id: 'cloud_cw_anvil_squall', label: 'Anvil Squall', touch: 'PX', size: [4.4, 3, 4.4], scaleMode: 'none', tags: ['anvil', 'crusher', 'thunder', 'giant', 'elevator', 'drop'],
    description: 'A giant anvil-topped storm block. It hangs, darkens its shadow and rumbles, SLAMS down (a downdraft ring shoves everyone nearby: jump it), rests, then rises slowly. Ride its top on the way up to reach high ledges.',
    props: { height: CN('Hang height (m)', 6, 1.5, 30, 0.5, 'How high above the floor it hangs'), period: CN('Period (s)', 5, 1, 30, 0.5, 'Seconds per cycle (stretched if the drop and rise need longer)'), rest: CN('Rest (s)', 1.5, 0.3, 10, 0.1, 'Time on the floor after a slam'), riseSpeed: CN('Rise speed (m/s)', 1.6, 0.5, 8, 0.1, 'How fast it climbs back up (the elevator ride)'), gust: CB('Downdraft ring', true, 'Its slam shoves everyone standing within 6 m') },
    colliders: () => [boxCollider(3.6, 2.4, 3.6, [0, 0, 0])],
    buildMesh: (part, kit) => buildAnvil(kit), create: (part, ctx) => new AnvilSquall(part, ctx), editorGizmo: (part) => gGroup(gLine([[0, 0.1, 0], [0, -num(part.props?.height, 6), 0]], 0xff6b6b), gCircle(2.2, -num(part.props?.height, 6) + 0.1), gCircle(6, -num(part.props?.height, 6) + 0.1, 0xffd23f)) }),
  CWD({ id: 'cloud_cw_propeller_patrol', label: 'Propeller Patrol', touch: 'S', size: [0.9, 1.1, 0.9], tags: ['imp', 'propeller', 'flying', 'loop', 'patrol', 'escort'],
    description: 'A beanie-propeller imp flying a closed loop with smooth climbs and dips (it starts at the near edge of its circle). The prop wash behind it pushes you backwards: approach from the front or the side.',
    props: { radius: CN('Loop radius (m)', 4, 0.5, 30, 0.25, 'Radius of its circle (the part sits on the circle, not the centre)'), period: CN('Period (s)', 8, 1, 60, 0.5, 'Seconds per lap'), amp: CN('Climb (m)', 1.5, 0, 10, 0.25, 'How far it rises and dips'), waves: CN('Dips per lap', 2, 0, 8, 1, 'How many climbs and dips per lap'), dir: CS('Direction', ['ccw', 'cw'], 'ccw', 'Which way round it flies'), wash: CN('Prop wash', 6, 0, 20, 0.5, 'Push behind it (0 = none)') },
    buildMesh: (part, kit) => buildPropImp(kit), create: (part, ctx) => new PropPatrol(part, ctx), editorGizmo: (part) => { const R = num(part.props?.radius, 4); const c = gCircle(R, 0.4, 0x7fd3ff); c.position.z = R; return c; } }),
  CWD({ id: 'cloud_cw_kite_train', label: 'Kite Train', touch: 'BH', size: [1.2, 1.2, 1.2], scaleMode: 'none', bounce: 4, tags: ['kite', 'figure eight', 'gap', 'guard', 'string'],
    description: 'A string of diamond kites tracing a figure-eight across a gap, one after another. Land on a sail to bounce higher; the snapping frame and tail sting from the side.',
    props: { count: CN('Kites', 4, 1, 10, 1, 'Kites in the string'), a: CN('Width (m)', 5, 0.5, 30, 0.25, 'Half-width of the figure-eight'), b: CN('Depth (m)', 2, 0, 20, 0.25, 'Half-depth of the figure-eight'), period: CN('Period (s)', 10, 2, 60, 0.5, 'Seconds per figure-eight'), lift: CN('Height (m)', 2, -4, 20, 0.25, 'Flying height above the part') },
    buildMesh: (part, kit) => { const k = buildKite(kit); k.position.y = num(part.props?.lift, 2); return k; },
    create: (part, ctx) => new KiteTrain(part, ctx), editorGizmo: (part) => { const a = num(part.props?.a, 5), b = num(part.props?.b, 2), L = num(part.props?.lift, 2), pts = []; for (let i = 0; i <= 64; i++) { const t = (i / 64) * TAU; pts.push([a * Math.sin(t), L + 0.6 * Math.cos(2 * t), b * Math.sin(2 * t)]); } return gLine(pts); } }),
  CWD({ id: 'cloud_cw_rat_relay', label: 'Rigging Rat Relay', touch: 'S', size: [0.8, 6.6, 0.8], scaleMode: 'none', tags: ['rat', 'rope', 'climb', 'timing', 'gate', 'rigging'],
    description: 'A rope line where rigging rats sprint up and down in counter-phase, pausing at the top and bottom: time your climb past them, or stomp one off the line.',
    props: { count: CN('Rats', 2, 1, 6, 1, 'Rats on the line (odd ones run opposite to even ones)'), height: CN('Rope height (m)', 6, 1, 30, 0.5, 'How high the rats run'), speed: CN('Speed (m/s)', 2.5, 0.3, 10, 0.1, 'Running speed'), pause: CN('Pause (s)', 0.5, 0, 5, 0.1, 'Rest at each end') },
    buildMesh: (part, kit) => { const g = buildRelayRope(kit, part); const r = buildRelayRat(kit); r.position.set(0.18, 0.3, 0.12); g.add(r); return g; },
    create: (part, ctx) => new RatRelay(part, ctx), editorGizmo: (part) => gLine([[0.3, 0.2, 0.2], [0.3, 0.2 + num(part.props?.height, 6), 0.2]], 0x7fd3ff) }),
  CWD({ id: 'cloud_cw_broadside_battery', label: 'Broadside Battery', touch: '', size: [7.6, 1.4, 1.8], scaleMode: 'none', tags: ['cannon', 'battery', 'lob', 'artillery', 'sequence', 'airship'],
    description: 'A row of deck cannons that lob cannonballs one after another onto red marks ahead of them: a rolling wave of shots across a crossing. The fuse sparks tell you which barrel fires next. Blades bounce off the iron: only a blast or a ground pound wrecks it.',
    props: { count: CN('Cannons', 4, 1, 8, 1, 'Cannons in the row'), spacing: CN('Spacing (m)', 2, 1, 6, 0.25, 'Gap between cannons (and between marks)'), range: CN('Range (m)', 10, 2, 40, 0.5, 'How far ahead the marks are'), step: CN('Fire step (s)', 0.6, 0.2, 4, 0.05, 'Delay between one cannon and the next'), flight: CN('Flight time (s)', 1.4, 0.5, 4, 0.1, 'Time a ball spends in the air'), arc: CN('Arc height (m)', 5, 1, 20, 0.5, 'Top of the lob'), rest: CN('Rest (s)', 1.5, 0, 10, 0.1, 'Quiet time after the last shot') },
    colliders: (part) => { const n = clamp(Math.round(num(part.props?.count, 4)), 1, 8), gap = Math.max(1, num(part.props?.spacing, 2)); return [boxCollider((n - 1) * gap + 1.6, 1.2, 1.8, [0, 0, 0])]; },
    buildMesh: (part, kit) => buildBattery(kit, part), create: (part, ctx) => new Battery(part, ctx),
    editorGizmo: (part) => { const n = clamp(Math.round(num(part.props?.count, 4)), 1, 8), gap = Math.max(1, num(part.props?.spacing, 2)), R = num(part.props?.range, 10); const g = new THREE.Group(); for (let i = 0; i < n; i++) { const x = -((n - 1) * gap) / 2 + i * gap; const pts = []; for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push([x, 1.4 + num(part.props?.arc, 5) * 4 * u * (1 - u) - 1.4 * u, 1 + (R - 1) * u]); } g.add(gLine(pts, 0xff6b6b)); const c = gCircle(1.1, 0.05); c.position.set(x, 0, R); g.add(c); } return g; } }),
  CWD({ id: 'cloud_cw_weathercock', label: 'Weathercock Spinner', touch: 'HS', size: [1.2, 2.6, 1.2], tags: ['rooster', 'vane', 'gust', 'rotate', 'bearings', 'shield'],
    description: 'A copper rooster that turns to fixed bearings in order, crows, and blows a gust out of its beak while it holds each one. Its comb and beak hurt: sneak round to its tail side while it turns and stomp it. Give it a Vane channel and the Wind Lanes on that channel bend with it.',
    props: { bearings: CT('Bearings (deg)', '0,90,180,270', 'Headings it turns to, in order, relative to its placed facing'), hold: CN('Hold (s)', 2, 0.5, 20, 0.1, 'Time it faces each bearing (and gusts)'), reach: CN('Gust reach (m)', 6, 1, 20, 0.5, 'How far its gust carries'), force: CN('Gust force', 8, 0, 30, 0.5, 'Push strength (0 = none)'), vane: CT('Vane channel', '', 'Wind Lanes with this Vane channel bend to match its heading (empty = none)') },
    buildMesh: (part, kit) => buildCock(kit), create: (part, ctx) => new Weathercock(part, ctx),
    editorGizmo: (part) => { const g = new THREE.Group(); for (const b of String(part.props?.bearings ?? '0,90,180,270').split(/[ ,]+/).map(Number).filter(Number.isFinite)) { const a = (b * Math.PI) / 180, R = num(part.props?.reach, 6); g.add(gLine([[0, 1.1, 0], [Math.sin(a) * R, 1.1, Math.cos(a) * R]], 0xffd23f)); } return g; } }),
  CWD({ id: 'cloud_cw_hail_skippers', label: 'Hailstone Skippers', touch: 'S', size: [2, 0.5, 1.2], scaleMode: 'none', tags: ['hail', 'swarm', 'hop', 'wave', 'tiny', 'beetle'],
    description: 'A swarm of tiny hailstone beetles skipping up and down a line in a ripple, each a little behind the one before. Jump the wave as it rolls past, or stomp a gap in it.',
    props: { count: CN('Skippers', 6, 1, 16, 1, 'How many in the swarm'), length: CN('Line length (m)', 9, 1, 40, 0.5, 'Length of their line'), hop: CN('Hop length (m)', 1.5, 0.5, 6, 0.25, 'Distance of one skip'), height: CN('Hop height (m)', 1.2, 0.2, 5, 0.1, 'Top of each skip'), period: CN('Hop time (s)', 0.8, 0.3, 4, 0.05, 'Seconds per skip'), spread: CN('Ripple', 0.12, 0, 1, 0.02, 'Delay between neighbours, in hops (0 = all together)') },
    buildMesh: (part, kit) => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const h = buildHailstone(kit); h.position.set((i - 1) * 0.6, 0, -i * 0.3); g.add(h); } return g; },
    create: (part, ctx) => new Skippers(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 9)) }),
  CWD({ id: 'cloud_cw_semaphore', label: 'Semaphore Cadet', touch: 'S', size: [1, 1.6, 0.6], tags: ['flags', 'signal', 'gust', 'sentry', 'robot', 'gap'],
    description: 'A cadet-bot that signals with two flags (left, right, forward, back or wait), then a gust blows that way across the gap for a moment. Read the flags, then cross while the wind blows somewhere else.',
    props: { sequence: CT('Flag sequence', 'LRFR', 'Letters L R F B (gust directions, relative to its facing) and W (wait), repeated'), flagTime: CN('Signal (s)', 1, 0.4, 5, 0.1, 'How long it shows each flag before the gust'), blowTime: CN('Gust (s)', 1.5, 0.3, 8, 0.1, 'How long each gust blows'), reach: CN('Gust reach (m)', 10, 2, 30, 0.5, 'How far the gust carries'), force: CN('Gust force', 10, 0, 30, 0.5, 'Push strength') },
    buildMesh: (part, kit) => buildSemaphore(kit), create: (part, ctx) => new Semaphore(part, ctx),
    editorGizmo: (part) => { const R = num(part.props?.reach, 10); return gGroup(...['F', 'L', 'R', 'B'].filter((c) => String(part.props?.sequence ?? 'LRFR').toUpperCase().includes(c)).map((c) => gLine([[0, 1, 0], [Math.sin(SEM_DIR[c]) * R, 1, Math.cos(SEM_DIR[c]) * R]], 0xe8fff8))); } }),
  CWD({ id: 'cloud_cw_swabber_loop', label: 'Swabber Loop', touch: 'S', size: [0.9, 1.4, 0.9], tags: ['mop', 'deck', 'slippery', 'soap', 'floor', 'pingpong'],
    description: 'A deckhand mopping up and down a deck lane. The soapy strip behind the mop slides you along in the direction it was mopped until it dries (watch the shine fade).',
    props: { range: CN('Lane length (m)', 8, 1, 40, 0.5, 'Length of the mopped lane (along its facing)'), speed: CN('Speed (m/s)', 1.8, 0.3, 8, 0.1, 'Mopping speed'), dry: CN('Dries after (s)', 3, 0.5, 20, 0.5, 'How long a patch stays slippery'), slide: CN('Slide force', 7, 0, 20, 0.5, 'How hard the soap slides you') },
    buildMesh: (part, kit) => buildSwabber(kit), create: (part, ctx) => new SwabberLoop(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 8), 0xbfefff) }),
  CWD({ id: 'cloud_cw_echo_gull', label: 'Echo Gull', touch: 'S', size: [0.8, 0.6, 1], noSync: true, tags: ['gull', 'bird', 'chaser', 'trail', 'follower'],
    description: 'A training gull that wakes when you come near, then flies along YOUR exact path a few seconds behind you. Keep moving, and never double back over your own trail.',
    props: { delay: CN('Delay (s)', 2, 0.5, 10, 0.1, 'How far behind you it flies'), wake: CN('Wakes within (m)', 8, 1, 40, 0.5, 'Distance that wakes it from its perch'), lift: CN('Flies above trail (m)', 0.6, 0, 3, 0.1, 'Height above your footsteps') },
    buildMesh: (part, kit) => buildGull(kit), create: (part, ctx) => new EchoGull(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.wake, 8), 0.1, 0xffd23f) }),
];
export const CLOCKWORK_MEMBERS = [
  MEMBER({ id: 'cloud_cw_drifter', label: 'Lane Drifter', description: 'One fish of a Lane Drifter Shoal (spawned by it).', size: [1.2, 1, 1.2], buildMesh: (part, kit) => buildDrifterFish(kit), create: (part, ctx) => new Drifter(part, ctx) }),
  MEMBER({ id: 'cloud_cw_kite', label: 'Train Kite', description: 'One kite of a Kite Train (spawned by it).', size: [1.2, 1.2, 1.2], buildMesh: (part, kit) => buildKite(kit), create: (part, ctx) => new Kite(part, ctx) }),
  MEMBER({ id: 'cloud_cw_relay_rat', label: 'Relay Rat', description: 'One rat of a Rigging Rat Relay (spawned by it).', size: [0.6, 0.5, 0.8], buildMesh: (part, kit) => buildRelayRat(kit), create: (part, ctx) => new RelayRat(part, ctx) }),
  MEMBER({ id: 'cloud_cw_hailstone', label: 'Hailstone Skipper', description: 'One beetle of a Hailstone Skippers swarm (spawned by it).', size: [0.5, 0.5, 0.5], buildMesh: (part, kit) => buildHailstone(kit), create: (part, ctx) => new Hailstone(part, ctx) }),
];
// the roster table (also used by dev/qa/w4_cloud.mjs to check the design rule: no two share pattern AND role, 9+ roles, every size)
export const ROSTER = [
  ['cloud_cw_lane_drifter', 'conveyor', 'normal', 'stepping stone'], ['cloud_cw_barometer_bobber', 'vertical bob', 'large', 'platform you ride'],
  ['cloud_cw_thunderhead_pacer', 'pace + end strike', 'large', 'area denial'], ['cloud_cw_anvil_squall', 'drop crusher', 'giant', 'ceiling crusher'],
  ['cloud_cw_propeller_patrol', '3D loop', 'normal', 'escort / patrol'], ['cloud_cw_kite_train', 'figure-eight', 'normal', 'gap guard'],
  ['cloud_cw_rat_relay', 'vertical counter-phase', 'tiny', 'timing gate'], ['cloud_cw_broadside_battery', 'rolling sequence lob', 'large', 'projectile lobber'],
  ['cloud_cw_weathercock', 'rotate to bearings', 'normal', 'shield / needs a trick'], ['cloud_cw_hail_skippers', 'hop wave', 'tiny', 'swarm'],
  ['cloud_cw_semaphore', 'sentry sequence', 'normal', 'gap guard'], ['cloud_cw_swabber_loop', 'pingpong', 'normal', 'floor hazard'],
  ['cloud_cw_echo_gull', 'trail follow', 'tiny', 'chaser'],
];
