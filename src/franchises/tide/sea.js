// tide Wave 4B SEA mechanisms: the six signature pieces that make full water levels designable (PLAN4 section 3: ship decks on
// paths, currents, depth and air gates). They sit on the engine water (water_sea / water / water_tube / current / whirl parts and
// ctx.water) and add the tide verbs on top. All motion is a pure function of ctx.time (deterministic, replay-safe).
//   tide_sailing_ship  SIG  a whole ship (hull, deck, mast, sail, ratline net, crow's nest) sailing a route: line / loop / circle /
//                           named Path Track; floats at the water surface under it (rises and falls with the tide), bobs and
//                           rolls, and carries everything standing on it. Pauses at the ends of a Line route (a ferry).
//   tide_air_pocket    SIG  a glassy air bubble trapped under a ledge: inside it your air meter refills and you hang gently
//                           (plan long dives pocket to pocket)
//   tide_riptide_lane  SIG  a visible flow lane that pushes swimmers (and boats) along it; it can reverse on a cycle or follow
//                           the tide (Tide Riser high = in, low = out)
//   tide_depth_hatch   SIG  depth gate: a round pressure hatch that opens only while the water over it is at least Depth deep
//                           (or, set to Drained, only when the room is dry): flood or drain the chamber with a Tide Riser /
//                           waterLevel rule to pass. A Diver Suit hero cranks it open by hand
//   tide_breath_gate   SIG  air gate: a churning bubble curtain that only lets you through with at least N seconds of air
//                           left: refill at an air pocket first. Without an air meter in the level it is always open
//   tide_mooring_barrel SIG a barrel chained to the bed: it floats at the surface, but never higher than its chain, so at high
//                           tide it is dragged under (a stepping stone that exists only at the right tide)
import * as THREE from 'three';
import { box, cyl, oneWay, climbVolume } from '../../collision/shapes.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { routePath } from '../../parts/enemies_more.js';
import { T, C, ball, barrel, plankDeck, rope, anchor } from './models.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const Tx = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CH0 = { type: 'channel', label: 'Channel (empty = none)', default: '' };
const glow = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
const glass = (kit, c = 0xbff8ff, o = 0.28) => kit.mat(c, { transparent: true, opacity: o, depthWrite: false });
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const water = (ctx, x, y, z, up = 6, down = 30) => { try { const s = ctx.water?.sample?.(_v.set(x, y, z), null, { above: up, below: down }); return s?.inWater ? s : null; } catch (e) { return null; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set(ch, on); } catch (e) {} };
const ROUTE = {
  shape: S('Route', ['line', 'loop', 'circle', 'track'], 'loop', 'Line: straight ahead and back (a ferry). Loop: a rectangle. Circle: round the part. Track: a named Path Track'),
  length: N('Line length (m)', 30, 2, 400, 1, 'Route length for Line'), width: N('Loop width (m)', 30, 4, 400, 1, 'Rectangle width for Loop'),
  depth: N('Loop depth (m)', 20, 4, 400, 1, 'Rectangle depth for Loop'), radius: N('Circle radius (m)', 16, 4, 200, 1, 'Radius for Circle'),
  track: Tx('Track name', '', 'Name of a Path Track part to sail (Route = Track)'),
};

// ===================================================================================================================== ship
const shipLW = (part) => [clamp(num(part, 'hull', 12), 6, 40), clamp(num(part, 'beam', 5), 3, 14)];
const DECK = 1.4; // deck top above the part origin (the waterline sits at the origin)
class SailingShip extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.noSlow = true;
    this.home = this.pos.clone(); this.homeYaw = this.yaw; this.v = clamp(num(part, 'speed', 3), 0, 30); this.wait = clamp(num(part, 'pause', 2), 0, 60);
    this.bobA = clamp(num(part, 'bob', 0.25), 0, 2); this.rollA = clamp(num(part, 'roll', 4), 0, 20) * (Math.PI / 180); this.float = bool(part, 'float', true);
    this.vis = this.object3D.getObjectByName('ship'); this.sail = this.object3D.getObjectByName('sail'); this.flag = this.object3D.getObjectByName('flag'); this.path = null; this.stopped = false; this.k = 1;
  }
  init() {
    if (this.path) return; const pp = { ...(this.part.props || {}) }; if (!pp.shape) pp.shape = 'loop';
    this.path = routePath(this.ctx, { ...this.part, props: pp }, this.home, this.homeYaw); this.L = Math.max(1, this.path?.length || 1); this.closed = !!this.path?.closed;
    this.cycle = this.v > 0 ? (this.closed ? this.L / this.v : 2 * (this.L / this.v + this.wait)) : 1;
  }
  s(T) {
    if (this.v <= 0) return 0; const c = cmod(T, this.cycle);
    if (this.closed) return (c / this.cycle) * this.L;
    const leg = this.L / this.v + this.wait, w = c % leg, m = Math.min(this.L, Math.max(0, w - this.wait) * this.v);
    return c < leg ? m : this.L - m;
  }
  step(dt, ctx) {
    this.init(); if (!this.path) return;
    const T = (ctx.time ?? this.t) * this.k + (this._t0 || 0) + num(this.part, 'phase', 0) * this.cycle;
    if (this.stopped) return;
    const s = this.s(T), q = this.path.at(s, this._q || (this._q = {})), tg = this.path.tangentAt(Math.min(this.L - 0.01, Math.max(0.01, s)), this._tg || (this._tg = {}));
    let yaw = Math.hypot(tg.x, tg.z) > 1e-4 ? Math.atan2(tg.x, tg.z) : this.yaw;
    if (!this.closed && this.v > 0) { const c = cmod(T, this.cycle), leg = this.L / this.v + this.wait; if (c >= leg) yaw += Math.PI; }
    let y = q.y; if (this.float) { const w = water(ctx, q.x, q.y + 2, q.z, 8, 40); if (w) y = w.surfaceY; }
    y += Math.sin(T * 1.3) * this.bobA;
    if (this.yaw !== undefined) { let d = yaw - this.yaw; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; yaw = this.yaw + d * Math.min(1, dt * 2.5); }
    this.setPose(_w.set(q.x, y, q.z), yaw);
    if (this.vis) { this.vis.rotation.z = Math.sin(T * 0.9) * this.rollA; this.vis.rotation.x = Math.sin(T * 1.1 + 1) * this.rollA * 0.4; }
    if (this.sail) this.sail.scale.z = 1 + Math.sin(T * 1.7) * 0.06; if (this.flag) this.flag.rotation.y = Math.sin(T * 3) * 0.3;
    if ((this._fx = (this._fx || 0) - dt) <= 0 && this.float && this.v > 0) { this._fx = 0.25; const [L] = shipLW(this.part); this.burst('splash', this.world(0, 0.1, L * 0.52), { count: 2 }); }
  }
  onRuleAction(verb, args) {
    if (verb === 'motionStop' || verb === 'stop') { this.stopped = true; return true; }
    if (verb === 'motionStart' || verb === 'start') { this.stopped = false; return true; }
    if (verb === 'setSpeed') { this.k = Math.max(0, +args?.value || 1); return true; }
    return false;
  }
}
function shipMesh(part, kit) {
  const [L, W] = shipLW(part); const F = T(kit); const root = kit.group(); const g = kit.group(); g.name = 'ship'; root.add(g);
  const col = str(part, 'colour', 'teal'); const hullC = { teal: C.stripe, red: C.sash, black: 0x2a2a34, white: 0xf3ead2 }[col] || C.stripe;
  // hull below the deck (waterline at y = 0), bow pointing +Z
  const hull = kit.blob(W * 0.5, C.darkwood, undefined, 1, (DECK + 0.6) / (W * 0.5), L / W * 0.95); hull.position.y = -0.7; g.add(hull);
  const band = kit.blob(W * 0.5 + 0.02, hullC, undefined, 1, 0.16, L / W * 0.95); band.position.y = DECK - 0.55; g.add(band);
  const deck = plankDeck(kit, W - 0.3, L - 1.2, 0.2, true); deck.position.y = DECK - 0.2; g.add(deck);
  for (const sx of [-1, 1]) { const r = kit.roundedBox(0.16, 0.6, L - 1.6, 0.05, C.darkwood); r.position.set(sx * (W / 2 - 0.2), DECK, 0); g.add(r); const cap = F.trim(0.22, 0.06, L - 1.6, 'brass'); cap.position.set(sx * (W / 2 - 0.2), DECK + 0.6, 0); g.add(cap); }
  // stern castle + wheel, bowsprit
  const castle = kit.roundedBox(W - 0.6, 1.2, 2.4, 0.1, C.darkwood); castle.position.set(0, DECK, -L / 2 + 1.6); g.add(castle);
  const cdeck = plankDeck(kit, W - 0.7, 2.3, 0.15, true); cdeck.position.set(0, DECK + 1.2, -L / 2 + 1.6); g.add(cdeck);
  const wheel = kit.torus(0.42, 0.05, C.darkwood); wheel.position.set(0, DECK + 1.25, -L / 2 + 2.6); g.add(wheel);
  for (const sx of [-1, 1]) { const lamp = ball(kit, 0.16, glow(kit, 0xffd27a, 0.8)); lamp.position.set(sx * (W / 2 - 0.5), DECK + 1.3, -L / 2 + 0.6); g.add(lamp); }
  const sprit = kit.cyl(0.1, 0.16, 3, C.darkwood, 8); sprit.rotation.x = Math.PI / 2 - 0.35; sprit.position.set(0, DECK + 0.2, L / 2 - 0.8); g.add(sprit);
  // mast, yard, sail, crow's nest, ratline net
  const mast = kit.cyl(0.18, 0.24, 10, C.darkwood, 10); mast.position.set(0, DECK, 0.5); g.add(mast);
  const yard = kit.cyl(0.09, 0.09, W + 1.4, C.darkwood, 8); yard.rotation.z = Math.PI / 2; yard.position.set(-(W + 1.4) / 2, DECK + 7.4, 0.5); g.add(yard);
  const sail = kit.group(); sail.name = 'sail'; sail.position.set(0, DECK + 4.2, 0.7); g.add(sail);
  const sm = kit.blob(W * 0.5, C.sail, undefined, 1, 3.2 / W, 0.18); sm.position.y = -0.2; sail.add(sm);
  for (let i = 0; i < 3; i++) { const st = kit.box(W * 0.9 - i * 0.6, 0.18, 0.05, hullC); st.position.set(0, 0.6 + i * 1.1, W * 0.09 + 0.02); sail.add(st); }
  const nest = kit.cyl(0.8, 0.65, 0.7, C.darkwood, 14); nest.position.set(0, DECK + 8.6, 0.5); g.add(nest);
  const flag = kit.group(); flag.name = 'flag'; flag.position.set(0, DECK + 10, 0.5); g.add(flag); const fl = kit.box(0.05, 0.6, 1, C.ink); fl.position.set(0, -0.3, -0.5); flag.add(fl);
  const net = kit.group(); net.position.set(0, DECK + 0.6, 0.5); g.add(net);
  for (let i = 0; i < 8; i++) { const r = rope(kit, 1.5, 0.03); r.rotation.z = Math.PI / 2; r.position.set(-0.75 - W / 2 + 0.4, i * 1, 0); r.position.x = W / 2 - 0.6; net.add(r); }
  for (let i = 0; i < 3; i++) { const r = rope(kit, 8, 0.03); r.position.set(W / 2 - 1.2 + i * 0.5, 0, 0); net.add(r); }
  const an = anchor(kit, 0.55, C.iron); an.position.set(W / 2 - 0.05, DECK - 1.6, L / 2 - 2); an.rotation.y = Math.PI / 2; g.add(an);
  return root;
}
const ship = {
  id: 'tide_sailing_ship', category: 'contraptions', franchise: 'tide', label: 'Sailing Ship', tier: 1, size: [5, 12, 12], scaleMode: 'none',
  tags: ['tide', 'signature', 'ship', 'boat', 'moving', 'platform', 'path', 'deck', 'sail', 'climb', 'water'],
  description: 'SIGNATURE: a whole ship that SAILS: hull, deck, stern castle, mast, sail, ratline net to climb and a crow\'s nest. It follows its route (loop, circle, a straight ferry run or any named Path Track) at the water surface under it, rising and falling with the tide, bobbing and rolling, and carries everyone aboard. Place it with its waterline at the sea surface. Rules: motionStop / motionStart / setSpeed',
  props: { ...ROUTE, speed: N('Speed (m/s)', 3, 0, 30, 0.25, '0 = moored'), pause: N('Pause at ends (s)', 2, 0, 60, 0.5, 'Line route: wait at each end'), phase: N('Phase', 0, 0, 1, 0.05, 'Start offset along the route (0 to 1): give a fleet different phases'),
    hull: N('Ship length (m)', 12, 6, 40, 0.5), beam: N('Beam (m)', 5, 3, 14, 0.25), bob: N('Bob (m)', 0.25, 0, 2, 0.05), roll: N('Roll (deg)', 4, 0, 20, 0.5, 'Visual roll'), float: B('Float on water', true, 'Ride the water surface (off: keep the placed height)'),
    colour: S('Hull stripe', ['teal', 'red', 'black', 'white'], 'teal') },
  accepts: ['motionStop', 'motionStart', 'setSpeed'],
  buildMesh: shipMesh,
  colliders: (part) => {
    const [L, W] = shipLW(part);
    return [box(W - 0.3, DECK, L - 1.2, [0, 0, 0]), box(W - 0.6, 1.2, 2.4, [0, DECK, -L / 2 + 1.6]), box(0.2, 0.6, L - 1.6, [-(W / 2 - 0.2), DECK, 0]), box(0.2, 0.6, L - 1.6, [W / 2 - 0.2, DECK, 0]),
      cyl(0.24, 10, [0, DECK, 0.5]), oneWay(1.6, 0.3, 1.6, [0, DECK + 8.6 + 0.4, 0.5]), climbVolume('net', 1.6, 8, 0.6, [W / 2 - 0.9, DECK + 0.4, 0.5])];
  },
  create: (part, ctx) => new SailingShip(part, ctx),
};

// ===================================================================================================================== air pocket
const pocketR = (part) => clamp(num(part, 'radius', 2), 0.8, 10);
class AirPocket extends Mech {
  constructor(part, ctx) {
    super(part, ctx); const R = pocketR(part);
    this.zone = { owner: this, air: true, contains: (x, y, z) => { const dx = x - this.pos.x, dy = y - (this.pos.y + R * 0.6), dz = z - this.pos.z; return dx * dx + dy * dy * 1.6 + dz * dz < R * R; }, flow: (x, y, z, out) => out.set(0, Math.max(0, (this.pos.y + R * 0.6 - y)) * 1.5, 0) };
    try { this._off = ctx.water?.addZone?.(this.zone); } catch (e) {}
    this.bub = this.object3D.getObjectByName('bub');
  }
  step(dt) {
    if (this.bub) { this.bub.scale.setScalar(1 + Math.sin(this.t * 2) * 0.03); }
    const p = this.player; if (p && this.zone.contains(p.pos.x, p.pos.y + 0.8, p.pos.z) && p.airMax && p.airLeft < p.airMax) { try { p.refillAir?.(); } catch (e) {} if ((this._s = (this._s || 0) - dt) <= 0) { this._s = 1; this.sfx('splash', { pitch: 1.6, volume: 0.3 }); this.burst('bubble', p.pos.clone().setY(p.pos.y + 1.5), { count: 8 }); } }
    if ((this._b = (this._b || 0) - dt) <= 0) { this._b = 0.5; const R = pocketR(this.part); this.burst('bubble', this.world(((this.t * 3.7) % 1 - 0.5) * R, 0.1, ((this.t * 5.3) % 1 - 0.5) * R), { count: 1, color: 0xbff8ff }); }
  }
  dispose() { try { this._off?.(); } catch (e) {} }
}
const airPocket = {
  id: 'tide_air_pocket', category: 'contraptions', franchise: 'tide', label: 'Air Pocket', tier: 1, size: [4, 3, 4], scaleMode: 'none',
  tags: ['tide', 'signature', 'air', 'breath', 'bubble', 'underwater', 'dive', 'checkpoint'],
  description: 'SIGNATURE: a glassy pocket of trapped air under the sea, ringed by shells. Swim into it and your air refills (and you hang gently in it): space them out to plan long dives. Works with the level air meter (Level Settings > Player > Air)',
  props: { radius: N('Radius (m)', 2, 0.8, 10, 0.1) },
  buildMesh: (part, kit) => {
    const R = pocketR(part); const g = kit.group();
    const bub = kit.blob(R, glass(kit, 0xd8fbff, 0.22), undefined, 1, 0.8, 1); bub.name = 'bub'; bub.castShadow = false; bub.renderOrder = 3; bub.userData.passable = 'air bubble'; g.add(bub);
    const shine = kit.blob(R * 0.25, glow(kit, 0xffffff, 0.5), undefined, 1, 0.5, 1); shine.position.set(-R * 0.4, R * 1.1, R * 0.4); shine.castShadow = false; shine.userData.passable = 'reflection'; g.add(shine);
    const rim = kit.torus(R * 0.98, 0.14, C.shell); rim.rotation.x = Math.PI / 2; rim.position.set(0, 0.05, -R * 0.98 - 0.14); g.add(rim);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const s = kit.cone(0.16, 0.3, i % 2 ? C.coral2 : C.shell, 6); s.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.add(s); }
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [],
  create: (part, ctx) => new AirPocket(part, ctx),
};

// ===================================================================================================================== riptide lane
const laneWHL = (part) => [clamp(num(part, 'width', 3), 1, 40), clamp(num(part, 'height', 3), 0.5, 40), clamp(num(part, 'length', 16), 2, 200)];
class RiptideLane extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.speed = clamp(num(part, 'speed', 6), 0.5, 30); this.flip = str(part, 'reverse', 'never', ['never', 'cycle', 'tide']); this.per = clamp(num(part, 'period', 8), 1, 120);
    this.dir = 1; this.streaks = []; this.object3D.traverse((o) => { if (o.name === 'streak') this.streaks.push(o); });
    const [W, H, L] = laneWHL(part);
    this.zone = { owner: this, air: false, contains: (x, y, z) => { const lx = (x - this.pos.x) * Math.cos(this.yaw) - (z - this.pos.z) * Math.sin(this.yaw), lz = (x - this.pos.x) * Math.sin(this.yaw) + (z - this.pos.z) * Math.cos(this.yaw); return Math.abs(lx) < W / 2 && lz > 0 && lz < L && y > this.pos.y && y < this.pos.y + H; },
      flow: (x, y, z, out) => out.set(Math.sin(this.yaw) * this.speed * this.dir, 0, Math.cos(this.yaw) * this.speed * this.dir) };
    try { this._off = ctx.water?.addZone?.(this.zone); } catch (e) {}
  }
  tideHigh() { for (const e of this.ctx.world?.entities || []) { if (e?.part?.type === 'tide_tide_riser' && typeof e.level === 'number') return e.level > 0.5; } const t = this.ctx.time ?? this.t; return cmod(t, this.per * 2) < this.per; }
  step(dt) {
    const t = this.ctx.time ?? this.t; const want = this.flip === 'cycle' ? (cmod(t, this.per * 2) < this.per ? 1 : -1) : this.flip === 'tide' ? (this.tideHigh() ? 1 : -1) : 1;
    if (want !== this.dir) { this.dir = want; this.sfx('whoosh', { pitch: 0.6, volume: 0.4 }); setSig(this.ctx, str(this.part, 'channel', ''), want > 0); }
    const [, , L] = laneWHL(this.part); for (let i = 0; i < this.streaks.length; i++) { const s = this.streaks[i]; s.position.z = cmod((s.userData.z0 || 0) + t * this.speed * this.dir * 0.5, L); }
    // boats and props on the lane drift with it
    if ((this._c = (this._c || 0) - dt) <= 0) { this._c = 0.1; }
  }
  dispose() { try { this._off?.(); } catch (e) {} }
}
const riptide = {
  id: 'tide_riptide_lane', category: 'contraptions', franchise: 'tide', label: 'Riptide Lane', tier: 1, size: [3, 3, 16], scaleMode: 'none',
  tags: ['tide', 'signature', 'current', 'flow', 'stream', 'swim', 'underwater', 'tide clock'],
  description: 'SIGNATURE: a visible lane of racing water (shimmering streaks show the flow) that sweeps swimmers along it, forward from the part. Reverse: Never, on a Cycle, or with the Tide (a Tide Riser in the level: high tide flows forward, low tide back). Put it inside a sea or a tube; chain lanes into a jet-stream route. Its channel is on while it flows forward',
  props: { width: N('Width (m)', 3, 1, 40, 0.5), height: N('Height (m)', 3, 0.5, 40, 0.5), length: N('Length (m)', 16, 2, 200, 1), speed: N('Flow (m/s)', 6, 0.5, 30, 0.5), reverse: S('Reverses', ['never', 'cycle', 'tide'], 'never'), period: N('Cycle (s)', 8, 1, 120, 1, 'Seconds each way when Reverses = cycle'), channel: CH0 },
  emits: ['activated'],
  buildMesh: (part, kit) => {
    const [W, H, L] = laneWHL(part); const g = kit.group(); const n = Math.max(4, Math.min(60, Math.round(W * L / 6)));
    for (let i = 0; i < n; i++) { const s = kit.box(0.06, 0.06, 1.2 + (i % 3) * 0.4, glow(kit, i % 2 ? 0x9ff5ff : 0xffffff, 0.6)); s.name = 'streak'; s.castShadow = false; s.material = kit.mat(0xd8fbff, { transparent: true, opacity: 0.55, emissive: 0x9ff5ff, emissiveIntensity: 0.6 }); s.position.set(((i * 0.618) % 1 - 0.5) * W, ((i * 0.377) % 1) * H, 0); s.userData.z0 = ((i * 0.791) % 1) * L; g.add(s); }
    for (const sx of [-1, 1]) for (let z = 0; z <= L; z += Math.max(2, L / 8)) { const k = kit.cone(0.12, 0.5, C.kelp, 5); k.position.set(sx * (W / 2 + 0.2), 0, z); g.add(k); }
    return g;
  },
  colliders: () => [],
  editorGizmo: (part) => { const [W, , L] = laneWHL(part); const pts = [[-W / 2, 0.2, 0], [W / 2, 0.2, 0], [W / 2, 0.2, L], [0, 0.2, L + 1.5], [-W / 2, 0.2, L], [-W / 2, 0.2, 0]]; return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: 0x7ff5e8, depthTest: false })); },
  create: (part, ctx) => new RiptideLane(part, ctx),
};

// ===================================================================================================================== depth hatch
const hatchR = (part) => clamp(num(part, 'radius', 1.4), 0.6, 6);
class DepthHatch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.door = this.object3D.getObjectByName('door'); this.wheel = this.object3D.getObjectByName('wheel'); this.lamp = this.object3D.getObjectByName('lamp'); this.open = 0; this.isOpen = false; this.mode = str(part, 'mode', 'flooded', ['flooded', 'drained']); this.need = clamp(num(part, 'depth', 2), 0, 60); }
  wants() {
    const R = hatchR(this.part); const w = water(this.ctx, this.pos.x, this.pos.y + R, this.pos.z, 0.5, 4); const depth = w ? w.surfaceY - (this.pos.y + R * 2) : -1;
    const p = this.player; if (p && p.hasSuit?.('pearl_diver') && p.pos.distanceTo(this.pos) < R + 2.2) return true;
    return this.mode === 'flooded' ? depth >= this.need : depth < 0;
  }
  step(dt) {
    const want = this.wants(); if (want !== this.isOpen) { this.isOpen = want; this.sfx(want ? 'door' : 'clang', { pitch: 0.7 }); this.setColEnabled(0, !want); setSig(this.ctx, str(this.part, 'channel', ''), want); if (want) this.burst('bubble', this.world(0, hatchR(this.part), 0.3), { count: 16 }); try { this.ctx.rules?.fire?.(want ? 'activated' : 'deactivated', { group: this.part.props?.$group || '', entity: this }); } catch (e) {} }
    this.open += ((want ? 1 : 0) - this.open) * Math.min(1, dt * 3);
    if (this.door) this.door.rotation.y = -this.open * 1.9; if (this.wheel) this.wheel.rotation.z = this.open * 6;
    if (this.lamp) this.lamp.material = want ? this._g || (this._g = glow(this.ctx.kit, 0x5dff8a, 1)) : this._r || (this._r = glow(this.ctx.kit, 0xff5a4a, 1));
  }
}
const depthHatch = {
  id: 'tide_depth_hatch', category: 'contraptions', franchise: 'tide', label: 'Depth Hatch', tier: 1, size: [3.4, 3.4, 0.8], scaleMode: 'none',
  tags: ['tide', 'signature', 'door', 'gate', 'pressure', 'depth', 'flood', 'drain', 'underwater', 'diver'],
  description: 'SIGNATURE: a round brass pressure hatch with a gauge lamp. Flooded mode: it opens only while the water over its top is at least Depth deep. Drained mode: only while the water is below it. Flood or drain the chamber (Tide Riser, Moon Dial, waterLevel rules) to get through. A hero in the Diver Suit cranks it open by hand. Channel on while open',
  props: { mode: S('Opens when', ['flooded', 'drained'], 'flooded'), depth: N('Depth needed (m)', 2, 0, 60, 0.5, 'Flooded mode: water this deep over its top'), radius: N('Radius (m)', 1.4, 0.6, 6, 0.1), channel: CH0 },
  emits: ['activated', 'deactivated'],
  buildMesh: (part, kit) => {
    const R = hatchR(part); const F = T(kit); const g = kit.group();
    const frame = kit.torus(R, 0.22, F.m('brass')); frame.rotation.x = 0; g.add(frame);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const b = ball(kit, 0.09, C.ironDark); b.position.set(Math.sin(a) * R, R + 0.22 + Math.cos(a) * R - 0.09, 0.2); g.add(b); }
    const hinge = kit.group(); hinge.name = 'door'; hinge.position.set(-R, 0, 0); g.add(hinge);
    const d = kit.cyl(R - 0.05, R - 0.05, 0.25, C.iron, 28); d.rotation.x = Math.PI / 2; d.position.set(R, R + 0.22, 0.12); hinge.add(d);
    const wh = kit.group(); wh.name = 'wheel'; wh.position.set(R, R + 0.22, 0.3); hinge.add(wh); const t = kit.torus(R * 0.45, 0.05, F.m('brass')); t.position.y = -R * 0.45 - 0.05; wh.add(t);
    for (let i = 0; i < 3; i++) { const s = kit.box(R * 0.9, 0.06, 0.06, F.m('brass')); s.rotation.z = (i / 3) * Math.PI; wh.add(s); }
    const lamp = ball(kit, 0.18, glow(kit, 0xff5a4a, 1)); lamp.name = 'lamp'; lamp.position.set(0, 2 * R + 0.5, 0.15); g.add(lamp);
    const gauge = kit.cyl(0.3, 0.3, 0.1, 0xf3ead2, 18); gauge.rotation.x = Math.PI / 2; gauge.position.set(R + 0.5, 2 * R, 0.15); g.add(gauge);
    return g;
  },
  colliders: (part) => { const R = hatchR(part); return [box(2 * R, 2 * R + 0.44, 0.3, [0, 0, 0]), box(0.5, 2 * R + 0.4, 0.6, [-R - 0.2, 0, 0]), box(0.5, 2 * R + 0.4, 0.6, [R + 0.2, 0, 0])]; },
  create: (part, ctx) => new DepthHatch(part, ctx),
};

// ===================================================================================================================== breath gate
const gateWH = (part) => [clamp(num(part, 'width', 3), 1, 20), clamp(num(part, 'height', 3.5), 1, 20)];
class BreathGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = clamp(num(part, 'air', 10), 1, 120); this.pass = false; this.bubs = []; this.object3D.traverse((o) => { if (o.name === 'b') this.bubs.push(o); }); this.label = this.object3D.getObjectByName('mark'); }
  step(dt) {
    const p = this.player; const max = p?.airMax || 0; const ok = !max || (p.airLeft ?? max) >= this.need || p.hasSuit?.('pearl_diver');
    if (ok !== this.pass) { this.pass = ok; this.setColEnabled(0, !ok); if (!ok && p && p.pos.distanceTo(this.pos) < 4) this.sfx('blip', { pitch: 0.7 }); }
    const [, H] = gateWH(this.part); const t = this.ctx.time ?? this.t;
    for (let i = 0; i < this.bubs.length; i++) { const b = this.bubs[i]; b.position.y = cmod((b.userData.y0 || 0) + t * (this.pass ? 0.6 : 2.4), H); b.scale.setScalar(this.pass ? 0.5 : 1); }
    if (!ok && p && p.pos.distanceTo(this.pos) < 3 && (this._tip = (this._tip || 0) - dt) <= 0) { this._tip = 4; try { this.ctx.game?.toast?.(`Breath Gate: needs ${Math.ceil(this.need)} s of air. Refill at an Air Pocket.`); } catch (e) {} }
  }
}
const breathGate = {
  id: 'tide_breath_gate', category: 'contraptions', franchise: 'tide', label: 'Breath Gate', tier: 1, size: [3, 3.5, 1], scaleMode: 'none',
  tags: ['tide', 'signature', 'gate', 'air', 'breath', 'bubble', 'underwater', 'dive'],
  description: 'SIGNATURE: air gate. A coral frame filled with a churning bubble curtain that pushes you back unless you have at least Air seconds of air left: refill at an Air Pocket or the surface, then swim straight through. Calm bubbles = you may pass. Needs the level air meter (without it the gate is always open); the Diver Suit always passes',
  props: { air: N('Air needed (s)', 10, 1, 120, 1), width: N('Width (m)', 3, 1, 20, 0.5), height: N('Height (m)', 3.5, 1, 20, 0.5) },
  buildMesh: (part, kit) => {
    const [W, H] = gateWH(part); const g = kit.group();
    for (const sx of [-1, 1]) { const post = kit.roundedBox(0.5, H + 0.3, 0.7, 0.15, C.coral2); post.position.x = sx * (W / 2 + 0.25); g.add(post); for (let k = 0; k < 3; k++) { const c = kit.cone(0.12, 0.4, 0xff7f6e, 5); c.position.set(sx * (W / 2 + 0.4), 0.6 + k * H * 0.3, 0.3); c.rotation.z = -sx * 0.8; g.add(c); } }
    const top = kit.roundedBox(W + 1, 0.4, 0.7, 0.15, C.coral2); top.position.y = H + 0.2; g.add(top);
    const mark = kit.torus(0.3, 0.07, glow(kit, 0x9ff5ff, 0.9)); mark.name = 'mark'; mark.position.set(0, H + 0.6, 0.35); g.add(mark);
    const n = Math.round(W * H * 2.5);
    for (let i = 0; i < n; i++) { const b = ball(kit, 0.07 + (i % 3) * 0.04, glass(kit, 0xe8fdff, 0.55)); b.name = 'b'; b.castShadow = false; b.position.set(((i * 0.618) % 1 - 0.5) * W, 0, ((i * 0.31) % 1 - 0.5) * 0.4); b.userData.y0 = ((i * 0.437) % 1) * H; g.add(b); }
    return g;
  },
  colliders: (part) => { const [W, H] = gateWH(part); return [box(W, H, 0.6, [0, 0, 0]), box(0.5, H + 0.3, 0.7, [-(W / 2 + 0.25), 0, 0]), box(0.5, H + 0.3, 0.7, [W / 2 + 0.25, 0, 0]), box(W + 1, 0.4, 0.7, [0, H, 0])]; },
  create: (part, ctx) => new BreathGate(part, ctx),
};

// ===================================================================================================================== mooring barrel
class MooringBarrel extends Mech {
  constructor(part, ctx) { super(part, ctx); this.anchorY = this.pos.y; this.chain = clamp(num(part, 'chain', 4), 0.5, 60); this.vis = this.object3D.getObjectByName('float'); this.chainN = this.object3D.getObjectByName('chain'); this.alwaysActive = true; this.y = 0; }
  step(dt, ctx) {
    const w = water(ctx, this.pos.x, this.anchorY + 0.5, this.pos.z, this.chain + 30, 2);
    const surf = w ? w.surfaceY : this.anchorY; let y = Math.min(surf - 0.55, this.anchorY + this.chain); y = Math.max(this.anchorY, y);
    const T = ctx.time ?? this.t; y += w && surf - 0.55 <= this.anchorY + this.chain ? Math.sin(T * 1.7 + this.anchorY) * 0.06 : 0;
    const dy = y - this.anchorY; this.y = dy;
    if (this.vis) this.vis.position.y = dy; if (this.chainN) this.chainN.scale.y = Math.max(0.05, dy);
    const h = this.handle(0); if (h?.desc && Math.abs(h.desc.offset[1] - dy) > 1e-4) { h.desc.offset = [h.desc.offset[0], dy, h.desc.offset[2]]; this.ctx.world?._refreshOwner?.(this); } // the float rides the chain
    const under = w && surf - 0.55 > this.anchorY + this.chain + 0.2; if (under !== this._u) { this._u = under; if (under) this.burst('bubble', this.world(0, dy + 0.6, 0), { count: 8 }); }
  }
}
const mooring = {
  id: 'tide_mooring_barrel', category: 'contraptions', franchise: 'tide', label: 'Mooring Barrel', tier: 1, size: [1.2, 1.2, 1.2], scaleMode: 'none',
  tags: ['tide', 'signature', 'float', 'barrel', 'chain', 'tide clock', 'stepping stone', 'platform'],
  description: 'SIGNATURE: a striped barrel chained to the bed (place the part ON the bed). It floats at the water surface as a stepping stone, but never higher than its chain: when the tide rises past the chain it is dragged under. Set chains of different lengths so the route across changes with the tide',
  props: { chain: N('Chain length (m)', 4, 0.5, 60, 0.25) },
  buildMesh: (part, kit) => {
    const g = kit.group(); const ch = kit.group(); ch.name = 'chain'; g.add(ch); const c = kit.cyl(0.04, 0.04, 1, C.ironDark, 6); ch.add(c);
    g.add(anchor(kit, 0.35, C.iron));
    const f = kit.group(); f.name = 'float'; g.add(f); const b = barrel(kit, 0.6, 1.1, C.darkwood); f.add(b); const band = kit.cyl(0.62, 0.62, 0.22, C.sash, 18); band.position.y = 0.45; f.add(band);
    f.position.y = clamp(num(part, 'chain', 4), 0.5, 60);
    return g;
  },
  colliders: (part) => [box(1.15, 1.1, 1.15, [0, clamp(num(part, 'chain', 4), 0.5, 60), 0])],
  create: (part, ctx) => new MooringBarrel(part, ctx),
};

export const SEA = [ship, airPocket, riptide, depthHatch, breathGate, mooring];
