// frost Wave 4: twelve CLOCKWORK obstacle-course enemies (docs/V3_WAVE4.md user directive, franchises_B.md 3.2). Original designs.
// Every one extends the shared Clockwork base (src/parts/enemies_more.js): kinematic, no dice, positions a pure function of the
// behaviour clock T = ctx.time (+ phase), so a retry, a replay or any frame rate plays the same (rules motionStop / Start /
// Reverse / setSpeed drive the clock; sync 'beat' locks a cycle to beats of the level music).
//
// Roster (pattern x size x course role; no two share both pattern and role):
// | Enemy            | Movement pattern                                  | Size   | Course role                       | Touch |
// |------------------|---------------------------------------------------|--------|-----------------------------------|-------|
// | Icicle Row       | ceiling icicles fall in a pattern-string order    | tiny   | ceiling crusher (sequence)        | H X   |
// | Slalom Skier     | sine carve down a lane, lifted back to the top    | normal | escort / patrol (moving gate)     | S     |
// | Curling Penguin  | belly-slide straight between two marks, rebound   | normal | platform you ride                 | P     |
// | Snow Roller      | rolls a closed route, GROWS with distance, sheds  | large  | floor hazard (size = jump needed) | H X   |
// | Geyser Marmot    | pops from N burrows in a fixed order              | tiny   | stepping-stone / bounceable       | B     |
// | Aurora Ribbon    | ribbon flowing a route, colour cycles green / red | normal | timing gate (boost or burn)       | B H   |
// | Frost Breather   | stationary, inhale / exhale cone on a duty cycle  | large  | area denial (freeze-shove)        | X     |
// | Lantern Bat      | pendulum across a gap, lantern warms you          | normal | gap guard                         | B H   |
// | Plough Yak       | paces a lane, plough blade in front               | giant  | shield / needs a trick (top)      | S x3  |
// | Flurry Devil     | flake swarm spiralling a rising helix, drifts     | tiny   | swarm                             | H X   |
// | Tracker Yetling  | steps exactly in YOUR footprints, N s behind      | normal | chaser (deterministic replay)     | S H   |
// | Catapult Elk     | lobs snowballs at marked spots in a fixed order   | large  | projectile lobber                 | S     |
import * as THREE from 'three';
import { roundContact, groundLane, markLane } from '../../parts/clockworkContacts.js';
import { Clockwork } from '../../parts/enemies_more.js';
import { routePath } from '../../parts/enemies_more.js';
import { walkableExtent, buildTimeline, evalTimeline, pingpong } from '../../systems/behaviors.js';
import { fwd, yawOf } from '../../parts/enemies_base.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { T, C, ball, glowM, iceM, icicle, beanie, scarf, skis, snowPile, lanternBall, yetiBody, crystalCluster } from './models.js';
import { warm, chill } from './foe.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const named = (o, n) => { o.name = n; return o; };

// ------------------------------------------------------------------ props + def factory (mirrors the shared clockwork contract)
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const CB = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
const ROUTE = (len = 10) => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], 'loop', 'Line: straight ahead. Loop: a rectangle around the part. Circle: around the part. Track: a named path track'),
  length: CN('Line length (m)', len, 1, 64, 0.5, 'Route length for the Line shape'),
  width: CN('Loop width (m)', 8, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: CN('Loop depth (m)', 6, 1, 64, 0.5, 'Rectangle depth for the Loop shape'),
  radius: CN('Circle radius (m)', 4, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: CT('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
function common(o) {
  const p = {
    phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0, 0.5 or 1/N for alternating or wave patterns'),
    warn: CN('Warning time (s)', 0.5, 0, 1.5, 0.05, 'How long it glows, shivers or puffs before each change'),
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
const cw = (o) => ({
  category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: true, tier: o.tier ?? 1,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o, description: o.description + ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') + ' Same every attempt.',
  tags: ['frost', 'clockwork', 'obstacle course', 'course', 'pattern', o.sizeClass, o.role, ...(o.tags || [])],
  props: { ...(o.props || {}), ...common(o) },
});

// ------------------------------------------------------------------ world-space helpers owned by the enemy (removed on dispose)
function decalRing(kit, r, color, opacity = 0.5, inner = 0.75) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * inner, r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false }));
  m.renderOrder = 2; m.castShadow = false; return m;
}
function gLine(pts, color = 0x7fd3ff, closed = false) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
}
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const near = (p, x, y, z, r, h = 1.7) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.3 && y < p.pos.y + h;

// =====================================================================================================================
// 1. Icicle Row: ceiling crusher. Icicles fall in the order of a pattern string, shatter, then regrow together.
// =====================================================================================================================
const rowOrder = (pp, n) => { const s = String(pp.pattern ?? '').replace(/[^0-9a-zA-Z]/g, ''); const out = []; for (let i = 0; i < n; i++) { const ch = s[i % Math.max(1, s.length)]; const k = s.length ? parseInt(ch, 36) : i; out.push(Number.isFinite(k) ? k : i); } return out; };
const rowCount = (pp) => clamp(Math.round(num(pp?.count, 6)), 1, 16);
class IcicleRow extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 1.2 }); const pp = this.props;
    this.n = rowCount(pp); this.gap = clamp(num(pp.spacing, 1.2), 0.5, 6); this.step = clamp(num(pp.stepTime, 0.45), 0.1, 5); this.regrow = clamp(num(pp.regrow, 1.6), 0.4, 20);
    this.order = rowOrder(pp, this.n); this.steps = Math.max(...this.order) + 1; this.noContact = true; this.stompable = false; this.diveable = false;
    this.ics = []; for (let i = 0; i < this.n; i++) this.ics.push(this.object3D.getObjectByName('ic' + i));
    this.fallH = new Array(this.n).fill(6); this.state = new Array(this.n).fill(0);
  }
  init() { for (let i = 0; i < this.n; i++) { const [x, z] = this.icXZ(i); const g = this.groundY(x, z, this.home.y, 0.2, 40); this.fallH[i] = g == null ? 8 : Math.max(0.5, this.home.y + 0.2 * this.sc - g); } }
  icXZ(i) { const lx = (i - (this.n - 1) / 2) * this.gap; const [wx, wz] = LOCAL(this.homeYaw, lx, 0); return [this.home.x + wx, this.home.z + wz]; }
  cycleLen() { return this.period(this.steps * this.step + 0.9 + this.regrow); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const L = this._cycleLen, c = cmod(T, L), k = L / (this.steps * this.step + 0.9 + this.regrow), st = this.step * k, p = this.ctx.player;
    let warnAny = 0;
    for (let i = 0; i < this.n; i++) {
      const ic = this.ics[i]; if (!ic) continue; const t0 = 0.5 + this.order[i] * st, u = c - t0, H = this.fallH[i];
      let y = 0, s = 1, shiver = 0, st2 = 0;
      if (u < -this.warnT || c > L - this.regrow * k) { // hanging (or regrowing at the end of the cycle)
        const g = c > L - this.regrow * k ? (c - (L - this.regrow * k)) / (this.regrow * k) : 1; s = Math.max(0.02, smooth(clamp(g, 0, 1)));
        if (u > -this.warnT - 1e-6 && u < 0) shiver = 1;
      } else if (u < 0) { shiver = 1 + u / Math.max(1e-3, this.warnT); warnAny = Math.max(warnAny, shiver); st2 = 1; }
      else { const fall = 0.5 * 26 * u * u; if (fall < H) { y = -fall; st2 = 2; } else { s = 0.02; st2 = 3; } }
      if (st2 === 0 && shiver) st2 = 1;
      ic.position.y = y / this.sc; ic.position.x = (i - (this.n - 1) / 2) * this.gap / this.sc + (st2 === 1 ? Math.sin(this.t * 70 + i) * 0.03 : 0); ic.scale.setScalar(s);
      if (st2 !== this.state[i]) {
        if (st2 === 1) this.sfx('break', { pitch: 2.4, volume: 0.25 });
        if (st2 === 3) { const [x, z] = this.icXZ(i); this.fx('ice', _a.set(x, this.home.y - H + 0.2, z), { count: 10 }); this.sfx('break', { pitch: 1.6, volume: 0.5 }); }
        this.state[i] = st2;
      }
      if (st2 === 2 && p) { const [x, z] = this.icXZ(i); const tipY = this.home.y + y - 0.9 * this.sc; if (near(p, x, tipY, z, 0.35 * this.sc)) this.hurtPlayer(1, 1.2, _a.set(x, tipY + 1, z)); }
    }
    this.telegraph(warnAny);
  }
  onStomp() { this.clangStomp(2); }
}
function buildIcicleRow(part, kit) {
  const pp = part?.props || {}; const n = rowCount(pp), gap = clamp(num(pp.spacing, 1.2), 0.5, 6), w = (n - 1) * gap + 1.2;
  const F = T(kit); const r = F.rigBase(1.2); const I = r.inner;
  const ledge = kit.roundedBox(w, 0.3, 0.9, 0.12, C.snowShade); ledge.position.y = 0.95; I.add(ledge);
  const cap = kit.blob(0.5, C.snow, undefined, w * 1.05, 0.28, 0.95); cap.position.y = 1.2; I.add(cap);
  for (let i = 0; i < n; i++) {
    const g = named(kit.group(), 'ic' + i); g.position.x = (i - (n - 1) / 2) * gap; I.add(g);
    const len = 0.85 + ((i * 5) % 3) * 0.08; const c = kit.cone(0.16, len, iceM(kit, C.ice, 0.88), 7); c.rotation.x = Math.PI; c.position.y = 0.95 - len; g.add(c);
    const crack = kit.box(0.2, 0.02, 0.2, glowM(kit, 0xdff6ff, 0.5)); crack.position.y = 0.94; g.add(crack);
  }
  return r.root;
}

// =====================================================================================================================
// 2. Slalom Skier: carves a sine down its lane (local +Z), is lifted back to the top and starts again. A moving gate.
// =====================================================================================================================
class SlalomSkier extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.5 }); const pp = this.props;
    this.L = clamp(num(pp.length, 16), 2, 120); this.A = clamp(num(pp.amplitude, 2), 0, 20); this.wl = clamp(num(pp.wavelength, 6), 1, 60); this.v = clamp(num(pp.speed, 6), 0.5, 30); this.gapT = clamp(num(pp.lift, 1.2), 0.3, 20);
    this.poles = [this.object3D.getObjectByName('poleL'), this.object3D.getObjectByName('poleR')];
  }
  cycleLen() { return this.period(this.L / this.v + this.gapT); }
  clockStep(T, dt) {
    const k = this._cycleLen / (this.L / this.v + this.gapT), c = cmod(T, this._cycleLen), run = (this.L / this.v) * k;
    if (c >= run) { // lifted back: hidden, harmless
      if (!this._lift) { this._lift = true; this.fx('poof', this.center(), { count: 8, color: 0xffffff }); this.object3D.visible = false; this.noContact = true; }
      this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { snap: true }); this.telegraph(c > this._cycleLen - this.warnT ? 1 - (this._cycleLen - c) / Math.max(1e-3, this.warnT) : 0); return;
    }
    if (this._lift) { this._lift = false; this.object3D.visible = true; this.noContact = false; this.fx('poof', this.home, { count: 6, color: 0xffffff }); }
    const s = (c / run) * this.L, w = TAU / this.wl, lx = this.A * Math.sin(w * s), [wx, wz] = LOCAL(this.homeYaw, lx, s);
    const x = this.home.x + wx, z = this.home.z + wz, y = this.groundY(x, z, this.pos.y, 1.2, 3) ?? this.home.y;
    const [dx, dz] = LOCAL(this.homeYaw, this.A * w * Math.cos(w * s), 1);
    this.place(x, y, z, yawOf(dx, dz), dt, { turnRate: 14 });
    this.lean = -Math.cos(w * s) * Math.min(1, this.A * w);
    const side = Math.sign(Math.sin(w * s)); if (side !== this._side) { this._side = side; this.plant = 0.25; this.sfx('whoosh', { pitch: 1.5, volume: 0.25 }); this.fx('ice', this.pos, { count: 5 }); }
    if ((this._spray = (this._spray || 0) - dt) <= 0) { this._spray = 0.08; this.fx('ice', this.pos, { count: 1 }); }
  }
  animate(dt) { if (this.plant > 0) this.plant -= dt; this.rig.spin.rotation.z = (this.lean || 0) * 0.45; const pl = this.plant > 0 ? 0.6 : 0; this.poles.forEach((p, i) => { if (p) p.rotation.x = -0.5 - (i === (this._side > 0 ? 0 : 1) ? pl : 0); }); }
}
function buildSkier(part, kit) {
  const F = T(kit); const r = F.rigBase(1.5); const I = r.inner;
  const legs = kit.roundedBox(0.4, 0.55, 0.3, 0.1, C.night); legs.position.y = 0.1; I.add(legs);
  const body = kit.roundedBox(0.55, 0.55, 0.4, 0.15, C.wool); body.position.y = 0.6; I.add(body);
  const head = ball(kit, 0.24, C.skin); head.position.y = 1.32; I.add(head);
  const hat = beanie(kit, 0.62, C.ice, C.snow); hat.position.y = 1.4; I.add(hat);
  const gog = kit.roundedBox(0.4, 0.12, 0.1, 0.05, glowM(kit, 0xffb02e, 0.5)); gog.position.set(0, 1.36, 0.2); I.add(gog);
  const sc = scarf(kit, 0.22, C.gold); sc.position.y = 1.08; I.add(sc);
  const sk = skis(kit, 1.5, C.gold); sk.position.y = 0.02; I.add(sk);
  for (const [nm, sx] of [['poleL', -1], ['poleR', 1]]) { const g = named(kit.group(), nm); g.position.set(sx * 0.4, 0.75, 0); g.add(at(kit.cyl(0.025, 0.025, 1.0, C.metal, 5), 0, -0.9, 0)); g.add(at(kit.cyl(0.08, 0.08, 0.02, C.night, 8), 0, -0.85, 0)); I.add(g); }
  return r.root;
}

// =====================================================================================================================
// 3. Curling Penguin: belly-slides straight between two marks, honks, rebounds. A platform you ride (its back is flat).
// =====================================================================================================================
class CurlingPenguin extends Clockwork {
  onActiveChange(on) { for (const m of this.laneMarks || []) m.visible = on && !this.dead; }
  onDeath() { this.onActiveChange(false); }
  onRevive() { this.onActiveChange(true); }
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 0.6 }); const pp = this.props;
    this.range = clamp(num(pp.range, 8), 1, 60); this.v = clamp(num(pp.speed, 4), 0.3, 20); this.pause = clamp(num(pp.pause, 0.8), 0, 10);
    this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.head = this.object3D.getObjectByName('head');
  }
  init() {
    const f = fwd(this.homeYaw, _a); this.R = Math.max(0.5, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: 0.5, surface: true, owner: this }));
    this.path = groundLane(this, 0, this.R);
    this.tl = buildTimeline([0, this.R], this.R, { speed: this.v, endWait: this.pause });
    if (this.ctx.kit) this.laneMarks = [0, 1].map(() => this.addFx(decalRing(this.ctx.kit, .7, C.wool, .55)));
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {}));
    markLane(this);
    const q = this.path.at(r.s, _a), t = this.path.tangentAt(r.s, _b);
    const d = r.dir || r.next || 1;
    this.place(q.x, this.groundY(q.x, q.z, q.y) ?? q.y, q.z, yawOf(d * t.x, d * t.z), dt, { turnRate: Math.PI / .35 });
    if (r.dir === 0 && this._dir !== 0) { this.sfx('horn', { pitch: 1.8, volume: 0.4 }); this.honk = 0.4; this.poke(-0.5); }
    this._dir = r.dir; this.telegraph(r.dir === 0 && r.waitLeft < this.warnT ? 1 - r.waitLeft / Math.max(1e-3, this.warnT) : 0);
    if (r.dir && (this._ice = (this._ice || 0) - dt) <= 0) { this._ice = 0.1; this.fx('ice', this.pos, { count: 1 }); }
  }
  onTouch(player) { this.gentlePush(player, 3); }
  animate(dt) { if (this.honk > 0) this.honk -= dt; if (this.head) this.head.rotation.x = this.honk > 0 ? -0.6 : 0; this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.04; }
}
function buildPenguin(part, kit) {
  const F = T(kit); const r = F.rigBase(0.6); const I = r.inner;
  const body = kit.roundedBox(0.9, 0.45, 1.3, 0.22, C.night); body.position.y = 0.05; I.add(body);
  const belly = kit.roundedBox(0.7, 0.12, 1.1, 0.06, C.snow); belly.position.y = 0.02; I.add(belly);
  const deck = kit.roundedBox(0.8, 0.06, 1.0, 0.03, C.ice); deck.position.y = 0.5; I.add(deck); // the flat riding back (frosted)
  const head = named(kit.group(), 'head'); head.position.set(0, 0.32, 0.62); I.add(head);
  head.add(ball(kit, 0.26, C.night)); head.add(at(ball(kit, 0.18, C.snow), 0, -0.02, 0.12)); head.add(at(kit.cone(0.08, 0.22, C.gold, 6), 0, -0.02, 0.3, Math.PI / 2, 0, 0));
  head.add(eyesAt(F, 'round', 0, 0.08, 0.2, 0.55));
  for (const sx of [-1, 1]) { I.add(at(kit.roundedBox(0.12, 0.06, 0.45, 0.03, C.night), sx * 0.52, 0.2, 0.1, 0, 0, sx * 0.4)); I.add(at(kit.roundedBox(0.16, 0.05, 0.22, 0.02, C.gold), sx * 0.18, 0.05, -0.72)); }
  const sc = scarf(kit, 0.2, C.wool); sc.position.set(0, 0.22, 0.5); sc.scale.setScalar(0.8); I.add(sc);
  return r.root;
}

// =====================================================================================================================
// 4. Snow Roller: rolls a closed route; its radius grows with distance travelled and sheds back at the start node. The size
//    (and so the jump you need) is the same at the same place every lap.
// =====================================================================================================================
class SnowRoller extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1 }); const pp = this.props;
    this.v = clamp(num(pp.speed, 4), 0.3, 20); this.r0 = clamp(num(pp.startSize, 0.5), 0.25, 3); this.rMax = clamp(num(pp.maxSize, 1.6), this.r0, 6); this.grow = clamp(num(pp.growRate, 0.05), 0, 1);
    this.stompable = false; this.contactDamage = 1; this.diveable = false; this.ballN = this.object3D.getObjectByName('ball'); this.r = this.r0;
  }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1); this.closed = !!this.path?.closed; }
  cycleLen() { return this.period(this.closed ? this.Lp / this.v : 2 * this.Lp / this.v); }
  clockStep(T, dt) {
    const k = this.closed ? 1 : 2, u = (cmod(T, this._cycleLen) / this._cycleLen) * this.Lp * k; const s = this.closed ? u : pingpong(u, this.Lp);
    const q = this.path.at(s, this._q || (this._q = {})); const r = Math.min(this.rMax, this.r0 + this.grow * u);
    if (r < this.r - 0.05) { this.fx('poof', this.center(), { count: 24, color: 0xffffff }); this.sfx('break', { pitch: 0.7, volume: 0.6 }); }
    this.r = r; const y = this.groundY(q.x, q.z, this.pos.y, 1.5, 3) ?? q.y;
    const tg = this.path.tangentAt(s, this._tg || (this._tg = {})); const yaw = Math.hypot(tg.x, tg.z) > 1e-4 ? yawOf(tg.x, tg.z) : this.yaw;
    this.place(q.x, y, q.z, yaw, dt, { turnRate: 10 });
    this.body.radius = r * 0.92; this.body.height = r * 2; this.roll = (this.roll || 0) + (this.v * dt) / Math.max(0.2, r);
  }
  onStomp() { this.clangStomp(2.5); this.hurtPlayer(1, 1.2); }
  animate() { if (this.ballN) { this.ballN.scale.setScalar(this.r / this.sc); this.ballN.position.y = this.r / this.sc; this.ballN.rotation.x = this.roll || 0; } this.rig.spin.rotation.z = 0; }
}
function buildRoller(part, kit) {
  const r = T(kit).rigBase(1); const g = named(kit.group(), 'ball'); g.position.y = 0.5; r.inner.add(g); g.scale.setScalar(0.5);
  g.add(ball(kit, 1, C.snow)); for (let i = 0; i < 7; i++) { const a = i * 2.39, h = Math.cos(i * 1.7); const lump = ball(kit, 0.32, C.snowShade); lump.position.set(Math.cos(a) * 0.9 * Math.sqrt(1 - h * h), h * 0.9, Math.sin(a) * 0.9 * Math.sqrt(1 - h * h)); g.add(lump); }
  for (const [x, y, z, c] of [[0.6, 0.3, 0.7, C.pine], [-0.7, -0.2, 0.6, C.wood], [0.2, 0.8, -0.5, C.pineDark]]) { const b = kit.cyl(0.05, 0.05, 0.5, c, 5); b.position.set(x, y, z); b.rotation.set(x, y, z); g.add(b); }
  return r.root;
}

// =====================================================================================================================
// 5. Geyser Marmot: pops up from one of N burrows in a fixed order; its round head is a springboard (stepping stone).
// =====================================================================================================================
const holeOrder = (pp, n) => { const s = String(pp.order ?? '').replace(/[^0-9]/g, ''); const o = s ? [...s].map((c) => clamp(+c, 0, n - 1)) : []; return o.length ? o : Array.from({ length: n }, (_, i) => i); };
class GeyserMarmot extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 0.9, bounce: 6 }); const pp = this.props;
    this.n = clamp(Math.round(num(pp.holes, 3)), 1, 9); this.gap = clamp(num(pp.spacing, 3), 0.8, 20); this.up = clamp(num(pp.up, 1.4), 0.3, 10); this.down = clamp(num(pp.down, 0.6), 0.2, 10);
    this.ord = holeOrder(pp, this.n); this.stompable = false; this.contactDamage = 0; this.lift = 0; this.diveable = false;
  }
  holeXZ(i) { if(this.holes)return [this.holes[i].x,this.holes[i].z];const [wx, wz] = LOCAL(this.homeYaw, 0, i * this.gap); return [this.home.x + wx, this.home.z + wz]; }
  init() {
    const holes=[];this.hy = []; for (let i = 0; i < this.n; i++) { const [x, z] = this.holeXZ(i);holes.push({x,y:this.home.y,z}); this.hy.push(this.groundY(x, z, this.home.y, 1.5, 4) ?? this.home.y); try { const m = snowPile(this.ctx.kit, 0.55, 0.3); m.position.set(x, this.hy[i], z); m.traverse((o) => { o.castShadow = false; }); this.addFx(m); const d = decalRing(this.ctx.kit, 0.42, C.cocoa, 0.8, 0.01); d.position.set(x, this.hy[i] + 0.17, z); this.addFx(d); } catch (e) {} }
    if(this.gravityFrame?.orbit)this.holes=holes;
  }
  cycleLen() { return this.period((this.up + this.down) * this.ord.length); }
  clockStep(T, dt) {
    const slot = this._cycleLen / this.ord.length, c = cmod(T, this._cycleLen), i = Math.floor(c / slot), u = c - i * slot, k = slot / (this.up + this.down);
    const hole = this.ord[i], next = this.ord[(i + 1) % this.ord.length], dn = this.down * k, up = this.up * k;
    let lift = 0; if (u > dn) { const w = u - dn; lift = w < 0.15 ? w / 0.15 : w > up - 0.15 ? Math.max(0, (up - w) / 0.15) : 1; }
    const [x, z] = this.holeXZ(lift > 0 ? hole : next); const y = this.hy[lift > 0 ? hole : next] ?? this.home.y;
    this.place(x, y - (1 - lift) * 0.9 * this.sc, z, this.homeYaw, dt, { snap: hole !== this._hole, air: true }); this._hole = lift > 0 ? hole : next;
    this.noContact = lift < 0.5; this.object3D.visible = lift > 0.02;
    const warnNext = u > dn + up - this.warnT * k ? 1 : u < dn ? 1 - u / Math.max(1e-3, dn) : 0;
    if (warnNext > 0 && (this._puff = (this._puff || 0) - dt) <= 0) { this._puff = 0.12; const [nx, nz] = this.holeXZ(u < dn ? hole : next); this.fx('poof', _a.set(nx, (this.hy[u < dn ? hole : next] ?? y) + 0.3, nz), { count: 2, color: 0xffffff }); }
    if (lift >= 1 && this.lift < 1) { this.sfx('pop', { pitch: 1.3, volume: 0.5 }); this.poke(1); }
    this.lift = lift;
  }
  onStomp() { if (this.lift > 0.5) { this.springStomp(this.bounceH); this.squish = 0.25; } }
  onTouch(player) { this.gentlePush(player, 2); }
  animate(dt) { if (this.squish > 0) this.squish -= dt; this.rig.base.scale.y = this.squish > 0 ? 0.7 : 1; this.rig.spin.rotation.y = Math.sin(this.t * 2) * 0.3; }
}
function buildMarmot(part, kit) {
  const F = T(kit); const r = F.rigBase(0.9); const I = r.inner;
  const body = kit.blob(0.42, C.cocoa, undefined, 1, 1.15, 0.95); I.add(body);
  const belly = kit.blob(0.3, C.cream, undefined, 1, 1, 0.5); belly.position.set(0, 0.05, 0.18); I.add(belly);
  const pad = kit.blob(0.34, C.snow, undefined, 1, 0.35, 1); pad.position.y = 0.88; I.add(pad); // snow cap = the springboard
  I.add(eyesAt(F, 'round', 0, 0.62, 0.36, 0.7)); I.add(at(ball(kit, 0.06, C.ink), 0, 0.5, 0.42));
  for (const sx of [-1, 1]) { I.add(at(ball(kit, 0.09, C.cocoa), sx * 0.26, 0.82, 0.05)); I.add(at(kit.box(0.06, 0.08, 0.02, C.snow), sx * 0.03, 0.42, 0.41)); }
  return r.root;
}

// =====================================================================================================================
// 6. Aurora Ribbon: a ribbon of light flowing a route. GREEN half of its cycle: touching it flings you along it (boost);
//    RED half: it burns cold. A timing gate you either ride or wait out.
// =====================================================================================================================
const RIB_N = 7;
class AuroraRibbon extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 0.8 }); const pp = this.props;
    this.v = clamp(num(pp.speed, 3), 0.3, 20); this.cyc = clamp(num(pp.cycle, 4), 0.5, 60); this.duty = clamp(num(pp.green, 0.5), 0.1, 0.9); this.push = clamp(num(pp.fling, 12), 2, 30);
    this.noContact = true; this.stompable = false; this.diveable = false; this.gravity = 0;
    this.segs = []; for (let i = 0; i < RIB_N; i++) this.segs.push(this.object3D.getObjectByName('rs' + i));
    this._mG = null; this._mR = null;
  }
  init() {
    this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1); this.closed = !!this.path?.closed;
    const kit = this.ctx.kit; if (kit) { this._mG = kit.mat(C.aurora, { emissive: C.aurora, emissiveIntensity: 1, transparent: true, opacity: 0.85 }); this._mR = kit.mat(0xff4a5a, { emissive: 0xff2a3a, emissiveIntensity: 1, transparent: true, opacity: 0.85 }); }
  }
  cycleLen() { return this.period(this.cyc); }
  ptAt(T, out) { const u = T * this.v; const s = this.closed ? cmod(u, this.Lp) : pingpong(u, this.Lp); return this.path.at(s, out); }
  clockStep(T, dt) {
    const c = cmod(T, this._cycleLen) / this._cycleLen, green = c < this.duty; const pre = green ? this.duty - c : 1 - c;
    const q = this.ptAt(T, this._q || (this._q = {})); this.place(q.x, q.y, q.z, this.yaw, dt, { air: true });
    this.green = green; this.telegraph(pre * this._cycleLen < this.warnT ? 1 - (pre * this._cycleLen) / Math.max(1e-3, this.warnT) : 0);
    if (green !== this._green) { this._green = green; this.sfx(green ? 'chime' : 'zap', { pitch: green ? 1.4 : 0.8, volume: 0.35 }); const m = green ? this._mG : this._mR; if (m) for (const sgm of this.segs) sgm?.traverse((o) => { if (o.isMesh) o.material = m; }); }
    const p = this.ctx.player; const gap = 0.32 / this.v; let hitI = -1;
    for (let i = 0; i < RIB_N; i++) {
      const qq = i === 0 ? q : this.ptAt(T - i * gap * 2, _b); const sg = this.segs[i];
      if (sg) { sg.position.set((qq.x - this.pos.x) / this.sc, (qq.y - this.pos.y) / this.sc + 0.4, (qq.z - this.pos.z) / this.sc); const [lx, lz] = LOCAL(-this.yaw, sg.position.x, sg.position.z); sg.position.x = lx; sg.position.z = lz; sg.scale.setScalar((1 - i / (RIB_N + 2)) * (1 + 0.15 * Math.sin(this.t * 8 + i))); }
      if (hitI < 0 && near(p, qq.x, qq.y + 0.4, qq.z, 0.55)) hitI = i;
    }
    if (hitI >= 0 && !(this._cool > 0)) {
      this._cool = 0.6;
      if (green) { const a = this.ptAt(T, _a), b = this.ptAt(T - 0.05, _b); const dx = a.x - b.x, dz = a.z - b.z, dl = Math.hypot(dx, dz) || 1; try { p.vel.x = (dx / dl) * this.push; p.vel.z = (dz / dl) * this.push; p.bounce?.(9); } catch (e) {} this.sfx('spring', { pitch: 1.6 }); this.fx('sparkle', p.pos, { count: 10, color: C.aurora }); }
      else { this.hurtPlayer(1, 1); chill(this.ctx, 0.2); }
    }
    if (this._cool > 0) this._cool -= dt;
  }
  animate() {}
}
function buildRibbon(part, kit) {
  const r = T(kit).rigBase(0.8); const I = r.inner;
  for (let i = 0; i < RIB_N; i++) { const g = named(kit.group(), 'rs' + i); g.position.set(0, 0.4, -i * 0.6); const m = ball(kit, 0.32, kit.mat(C.aurora, { emissive: C.aurora, emissiveIntensity: 1, transparent: true, opacity: 0.85 })); m.castShadow = false; m.scale.set(1, 0.45, 1.4); g.add(m); I.add(g); }
  return r.root;
}

// =====================================================================================================================
// 7. Frost Breather: a carved ice idol. Inhales (frost gathers in its mouth), then exhales a freezing cone: anyone caught is
//    frozen solid and SHOVED down the cone as a sliding ice block (no damage, but ledges are near). Area denial by timing.
// =====================================================================================================================
class FrostBreather extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.8, height: 2.2 }); const pp = this.props;
    this.range = clamp(num(pp.range, 6), 1, 30); this.on = clamp(num(pp.breath, 1.5), 0.2, 10); this.off = clamp(num(pp.rest, 2), 0.2, 20); this.shove = clamp(num(pp.shove, 9), 0, 25);
    this.half = (clamp(num(pp.spread, 25), 5, 60) * Math.PI) / 180; this.turn = (clamp(num(pp.turn, 0), -180, 180) * Math.PI) / 180;
    this.stompable = false; this.contactDamage = 0; this.unkillable = true; this.mouth = this.object3D.getObjectByName('mouth');
    this.cone = null;
  }
  // heat melts it (fire / explosions): the only way to clear it, then it re-forms on its respawn timer
  onHit(hit, ctx = this.ctx) { if (hit && (hit.kind === 'fire' || hit.element === 'fire' || hit.kind === 'explosion')) { this.unkillable = false; const r = super.onHit({ ...hit, kind: 'explosion' }, ctx); this.unkillable = true; return r; } return super.onHit(hit, ctx); }
  init() {
    try { const L = this.range, R = Math.tan(this.half) * L; const g = new THREE.ConeGeometry(R, L, 18, 1, true); g.translate(0, -L / 2, 0); g.rotateX(-Math.PI / 2);
      this.cone = this.addFx(new THREE.Mesh(g, this.ctx.kit.mat(0xd8f4ff, { transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, emissive: 0x6fc8ff, emissiveIntensity: 0.4 }))); this.cone.castShadow = false; this.cone.visible = false; } catch (e) {}
  }
  cycleLen() { return this.period(this.on + this.off + 0.8); }
  clockStep(T, dt) {
    const k = this._cycleLen / (this.on + this.off + 0.8), c = cmod(T, this._cycleLen), n = Math.floor(T / this._cycleLen); const inh = 0.8 * k, on = this.on * k;
    const yaw = this.homeYaw + this.turn * n; this.place(this.home.x, this.home.y, this.home.z, yaw, dt, { turnRate: 3 });
    const ph = c < inh ? 'inhale' : c < inh + on ? 'breath' : 'rest';
    this.telegraph(ph === 'inhale' ? c / inh : 0); this.inhale = ph === 'inhale' ? c / inh : 0;
    if (ph !== this.ph) { if (ph === 'breath') { this.sfx('whoosh', { pitch: 0.6 }); this.hitDone = false; } if (ph === 'inhale') this.sfx('freeze', { pitch: 1.6, volume: 0.35 }); this.ph = ph; }
    const mouthY = this.pos.y + 1.45 * this.sc, f = fwd(this.yaw, _a);
    if (this.cone) { this.cone.visible = ph === 'breath'; this.cone.position.set(this.pos.x + f.x * 0.7 * this.sc, mouthY, this.pos.z + f.z * 0.7 * this.sc); this.cone.rotation.set(0, this.yaw, 0); }
    if (ph === 'breath') {
      if ((this._p = (this._p || 0) - dt) <= 0) { this._p = 0.05; const d = 1 + ((T * 37) % 1) * (this.range - 1); this.fx('ice', _b.set(this.pos.x + f.x * d, mouthY - d * 0.05, this.pos.z + f.z * d), { count: 2 }); }
      const p = this.ctx.player; if (p?.pos && !p.dead && !this.hitDone) {
        const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x), dy = p.pos.y + 0.8 - mouthY;
        if (along > 0.3 && along < this.range && side < Math.tan(this.half) * along + 0.4 && Math.abs(dy) < Math.tan(this.half) * along + 1) {
          this.hitDone = true; try { p.stun?.(1.1); p.vel.x = f.x * this.shove; p.vel.z = f.z * this.shove; } catch (e) {}
          chill(this.ctx, 0.25); this.sfx('freeze', { pitch: 1 }); this.fx('ice', p.pos, { count: 20 }); try { this.ctx.events?.emit?.('heroFrozen', { by: this }); } catch (e) {}
        }
      }
    }
  }
  onStomp() { this.clangStomp(3); }
  onTouch(player) { this.gentlePush(player, 3); }
  animate() { if (this.mouth) this.mouth.scale.setScalar(1 + (this.inhale || 0) * 0.8 + (this.ph === 'breath' ? 0.5 : 0)); this.rig.spin.rotation.z = this.inhale > 0.6 ? Math.sin(this.t * 50) * 0.02 : 0; }
}
function buildBreather(part, kit) {
  const F = T(kit); const r = F.rigBase(2.2); const I = r.inner;
  I.add(at(kit.roundedBox(1.4, 0.35, 1.4, 0.1, C.rock), 0, 0, 0));
  const body = kit.roundedBox(1.1, 1.5, 1.0, 0.25, iceM(kit, C.iceDeep, 0.92)); body.position.y = 0.35; I.add(body);
  const head = kit.roundedBox(1.25, 0.6, 1.1, 0.2, iceM(kit, C.ice, 0.92)); head.position.y = 1.75; I.add(head);
  for (const sx of [-1, 1]) { I.add(at(kit.cone(0.12, 0.6, C.horn, 6), sx * 0.5, 2.2, 0, 0, 0, -sx * 0.5)); I.add(at(kit.roundedBox(0.22, 0.12, 0.05, 0.04, glowM(kit, 0x9fe8ff, 1)), sx * 0.26, 1.98, 0.56)); }
  const mouth = named(kit.group(), 'mouth'); mouth.position.set(0, 1.45, 0.52); I.add(mouth);
  const ring = kit.torus(0.22, 0.07, C.snow); mouth.add(ring); const core = ball(kit, 0.14, glowM(kit, 0xbfefff, 1)); core.castShadow = false; mouth.add(core);
  for (let i = 0; i < 5; i++) { const ic = kit.cone(0.05, 0.25, iceM(kit, C.ice, 0.9), 5); ic.rotation.x = Math.PI; ic.position.set(-0.4 + i * 0.2, 1.45, 0.52); I.add(ic); }
  return r.root;
}

// =====================================================================================================================
// 8. Lantern Bat: swings on a chain across a gap like a pendulum. Its body hurts, its head is a springboard, and its lantern's
//    light pool warms you up. Gap guard.
// =====================================================================================================================
class LanternBat extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 0.8, bounce: 4 }); const pp = this.props;
    this.Lc = clamp(num(pp.chain, 3), 1, 20); this.arc = (clamp(num(pp.arc, 60), 5, 85) * Math.PI) / 180; this.T0 = clamp(num(pp.period, 3), 0.5, 30);
    this.stompable = false; this.chain = this.object3D.getObjectByName('chain'); this.wings = this.object3D.getObjectByName('wings');
    this.anchor = this.home.clone().setY(this.home.y + this.Lc * this.sc);
  }
  cycleLen() { return this.period(this.T0); }
  clockStep(T, dt) {
    const th = this.arc * Math.sin((TAU * T) / this._cycleLen); this.th = th; const L = this.Lc * this.sc;
    const [wx, wz] = LOCAL(this.homeYaw, Math.sin(th) * L, 0);
    this.place(this.home.x + wx, this.home.y + (1-Math.cos(th))*L, this.home.z + wz, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const p = this.ctx.player; if (p?.pos && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 2.4 && Math.abs(p.pos.y - this.pos.y + 1) < 3) warm(this.ctx, dt * 0.25);
    const peak = Math.abs(Math.cos((TAU * T) / this._cycleLen)) < 0.05; if (peak && !this._peak) this.sfx('swing', { pitch: 0.6, volume: 0.2 }); this._peak = peak;
  }
  onStomp() { this.springStomp(this.bounceH); }
  animate() { if (this.chain) { this.chain.rotation.z = this.th || 0; this.chain.scale.y = this.Lc; } if (this.wings) this.wings.children.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.4 + Math.sin(this.t * 14) * 0.5); }); }
}
function buildLanternBat(part, kit) {
  const F = T(kit); const r = F.rigBase(0.8); const I = r.inner;
  const chain = named(kit.group(), 'chain'); chain.position.y = 0.7; I.add(chain); chain.add(at(kit.cyl(0.03, 0.03, 1, C.metal, 5), 0, 0, 0));
  const body = ball(kit, 0.3, C.night); body.position.y = 0.55; I.add(body);
  I.add(eyesAt(F, 'glow', 0, 0.6, 0.24, 0.6));
  for (const sx of [-1, 1]) I.add(at(kit.cone(0.08, 0.22, C.night, 4), sx * 0.15, 0.85, 0));
  const wings = named(kit.group(), 'wings'); wings.position.y = 0.6; I.add(wings);
  for (const sx of [-1, 1]) { const w = kit.group(); const m = kit.box(0.6, 0.04, 0.32, 0x34506e); m.position.x = sx * 0.34; w.add(m); wings.add(w); }
  const lamp = lanternBall(kit, C.gold, 0.18); lamp.position.y = 0.0; I.add(lamp);
  I.add(at(kit.cyl(0.015, 0.015, 0.25, C.metal, 4), 0, 0.22, 0));
  return r.root;
}

// =====================================================================================================================
// 9. Plough Yak: a giant yak pushing a snow-plough. Paces its lane; the blade shoves you off (no damage, cannot be hurt from
//    the front or sides). The trick: get ABOVE it (a ledge, a marmot, a slope) and stomp its hump three times.
// =====================================================================================================================
class PloughYak extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.3, height: 2.6, bounce: 5 }); const pp = this.props;
    this.range = clamp(num(pp.range, 12), 1, 80); this.v = clamp(num(pp.speed, 1.6), 0.2, 10); this.pause = clamp(num(pp.pause, 1), 0, 10); this.hits = clamp(Math.round(num(pp.hits, 3)), 1, 9);
    this.taken = 0; this.contactDamage = 0; this.diveable = false; this.head = this.object3D.getObjectByName('head'); this.legs = ['l0', 'l1', 'l2', 'l3'].map((n) => this.object3D.getObjectByName(n));
  }
  init() {
    const f = fwd(this.homeYaw, _a), ex = (s) => walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x * s, f.z * s, this.range, { radius: 1.2 });
    this.Rp = ex(1); this.Rm = ex(-1); const L = Math.max(0.5, this.Rp + this.Rm); this.tl = buildTimeline([0, L], L, { speed: this.v, endWait: this.pause + 0.6 }); this.tOff = this.Rm / this.v;
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T + this.tOff, this._r || (this._r = {})); const u = r.s - this.Rm, f = fwd(this.homeYaw, _a);
    const x = this.home.x + f.x * u, z = this.home.z + f.z * u, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    const d = r.dir || (r.waitLeft < 0.6 ? r.next : r.lastDir) || 1; this.place(x, y, z, d > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: Math.PI / 0.6 });
    this.moving = r.dir !== 0; this.telegraph(r.dir === 0 && r.waitLeft < 0.6 + this.warnT && r.waitLeft > 0.6 ? 1 : 0);
    if (this.moving && (this._sn = (this._sn || 0) - dt) <= 0) { this._sn = 0.07; const fy = fwd(this.yaw, _b); this.fx('poof', _b.set(this.pos.x + fy.x * 1.7 * this.sc, this.pos.y + 0.3, this.pos.z + fy.z * 1.7 * this.sc), { count: 1, color: 0xffffff }); }
  }
  onStomp(player) {
    if (player && player.pos.y < this.pos.y + this.body.height * 0.75) return this.onTouch(player);
    this.taken++; this.poke(-1); this.sfx('pound', { pitch: 0.7 }); this.fx('poof', this.center(), { count: 14, color: 0xffffff });
    if (this.taken >= this.hits) { this.bounceUp(this.bounceH); return this.onHit({ kind: 'stomp', from: player, dir: new THREE.Vector3(0, -1, 0) }, this.ctx); }
    this.bounceUp(this.bounceH); this.hurtFlash(0.3, 0xffffff); this.showAlert(0.5);
  }
  onTouch(player) {
    const f = fwd(this.yaw, _a), dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, front = dx * f.x + dz * f.z > 0.2;
    const k = front && this.moving ? 9 : 3; const dl = Math.hypot(dx, dz) || 1;
    try { player.vel.x = (front ? f.x : dx / dl) * k; player.vel.z = (front ? f.z : dz / dl) * k; if (front && this.moving) player.bounce?.(5); } catch (e) {}
    if (front && this.moving && !(this._clk > 0)) { this._clk = 0.5; this.sfx('kick', { pitch: 0.6 }); }
  }
  animate(dt) { if (this._clk > 0) this._clk -= dt; const m = this.moving ? 1 : 0; this.legs.forEach((l, i) => { if (l) l.rotation.x = Math.sin(this.t * 6 + i * Math.PI * 0.5) * 0.35 * m; }); if (this.head) this.head.rotation.y = Math.sin(this.t * 1.3) * 0.12; }
}
function buildYak(part, kit) {
  const F = T(kit); const r = F.rigBase(2.6); const I = r.inner;
  const body = kit.blob(1.1, 0x7a5a44, undefined, 1.05, 0.85, 1.35); body.position.y = 1.05; I.add(body);
  const fringe = kit.blob(1.05, 0x5e4432, undefined, 1.1, 0.5, 1.3); fringe.position.y = 0.7; I.add(fringe);
  const hump = kit.blob(0.75, C.snow, undefined, 1.1, 0.45, 1.2); hump.position.set(0, 2.0, -0.1); I.add(hump);
  const blanket = kit.roundedBox(1.6, 0.12, 1.2, 0.05, C.wool); blanket.position.set(0, 1.75, -0.4); blanket.rotation.x = 0.15; I.add(blanket);
  for (let i = 0; i < 4; i++) { const l = named(kit.group(), 'l' + i); l.position.set(i % 2 ? 0.6 : -0.6, 0.8, i < 2 ? 0.7 : -0.8); l.add(at(kit.cyl(0.18, 0.2, 0.8, 0x5e4432, 8), 0, -0.8, 0)); I.add(l); }
  const head = named(kit.group(), 'head'); head.position.set(0, 1.25, 1.25); I.add(head);
  head.add(kit.blob(0.5, 0x6a4c38, undefined, 1, 0.9, 1.1)); head.add(eyesAt(F, 'button', 0, 0.45, 0.45, 1.1));
  for (const sx of [-1, 1]) head.add(at(kit.cone(0.1, 0.65, C.horn, 6), sx * 0.55, 0.65, 0, 0, 0, -sx * 1.1));
  head.add(at(kit.box(0.35, 0.14, 0.1, 0x3a2a20), 0, 0.12, 0.5));
  const blade = kit.roundedBox(2.6, 0.9, 0.18, 0.06, C.wool); blade.position.set(0, 0.05, 1.85); blade.rotation.x = -0.2; I.add(blade);
  const edge = kit.box(2.62, 0.1, 0.2, C.metal); edge.position.set(0, 0.02, 1.9); I.add(edge);
  for (const sx of [-1, 1]) I.add(at(kit.box(0.1, 0.1, 0.7, C.woodDark), sx * 0.9, 0.5, 1.5));
  return r.root;
}

// =====================================================================================================================
// 10. Flurry Devil: a swarm of ice-flakes spiralling up and down a helix column while the column drifts along its lane.
// =====================================================================================================================
const FLK = 8;
class FlurryDevil extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 3 }); const pp = this.props;
    this.R = clamp(num(pp.radius, 1.4), 0.3, 8); this.H = clamp(num(pp.height, 3), 0.5, 16); this.spin = clamp(num(pp.spin, 2), 0.3, 12); this.range = clamp(num(pp.range, 6), 0, 60); this.v = clamp(num(pp.speed, 1.5), 0.1, 10);
    this.n = clamp(Math.round(num(pp.flakes, 6)), 2, FLK); this.noContact = true; this.stompable = false; this.unkillable = true; this.diveable = false; this.gravity = 0;
    this.fl = []; for (let i = 0; i < FLK; i++) { const o = this.object3D.getObjectByName('fl' + i); if (o) o.visible = i < this.n; this.fl.push(o); }
  }
  // heat melts it (fire / explosions): the only way to clear it, then it re-forms on its respawn timer
  onHit(hit, ctx = this.ctx) { if (hit && (hit.kind === 'fire' || hit.element === 'fire' || hit.kind === 'explosion')) { this.unkillable = false; const r = super.onHit({ ...hit, kind: 'explosion' }, ctx); this.unkillable = true; return r; } return super.onHit(hit, ctx); }
  init() { this.path = groundLane(this, -this.range / 2, this.range / 2); }
  cycleLen() { return this.period(this.range > 0 ? (2 * this.range) / this.v : this.spin * 2); }
  clockStep(T, dt) {
    const s = this.range > 0 ? pingpong(T * this.v, this.range) : 0;
    const { x, y, z } = this.path.at(s, _a), gy = this.groundY(x, z, y, 1.5, 3) ?? y;
    this.place(x, gy, z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const w = TAU / this.spin, p = this.ctx.player; let hit = false;
    for (let i = 0; i < this.n; i++) {
      const a = w * T + (TAU * i) / this.n, h = this.H * (0.5 + 0.45 * Math.sin(w * 0.5 * T + (TAU * i) / this.n)), rr = this.R * (0.6 + 0.4 * h / this.H);
      const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr, o = this.fl[i];
      if (o) { o.position.set(lx / this.sc, h / this.sc, lz / this.sc); o.rotation.y = a * 3; }
      if (!hit && p) {
        const [ox, oz] = LOCAL(this.yaw, lx, lz), at = _a.set(x + ox, gy + h, z + oz);
        if (roundContact(this.ctx, p, at, 0.3)) { hit = true; this.hurtPlayer(1, 0.8, at); }
      }
    }
    if ((this._s = (this._s || 0) - dt) <= 0) { this._s = 0.1; this.fx('sparkle', _a.set(x, gy + 0.2, z), { count: 1, color: 0xdff6ff }); }
  }
  animate() {}
}
function buildFlurry(part, kit) {
  const r = T(kit).rigBase(3); const I = r.inner;
  const swirl = kit.blob(0.7, C.snowShade, undefined, 1, 0.25, 1); swirl.position.y = 0.02; I.add(swirl);
  for (let i = 0; i < FLK; i++) {
    const g = named(kit.group(), 'fl' + i); const a = (TAU * i) / FLK; g.position.set(Math.cos(a) * 1.2, 0.5 + i * 0.3, Math.sin(a) * 1.2); I.add(g);
    for (let k = 0; k < 3; k++) { const b = kit.box(0.42, 0.05, 0.08, iceM(kit, 0xe8f8ff, 0.95)); b.rotation.y = (k * Math.PI) / 3; b.castShadow = false; g.add(b); }
    const c = ball(kit, 0.07, glowM(kit, 0xbfefff, 0.9)); c.castShadow = false; g.add(c);
  }
  return r.root;
}

// =====================================================================================================================
// 11. Tracker Yetling: a yeti cub that walks EXACTLY in your footprints a set number of seconds behind you (jumps where you
//    jumped, waits where you waited). Deterministic: the same inputs give the same chase. Stop moving and it catches up.
// =====================================================================================================================
class TrackerYetling extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 1.0 }); const pp = this.props;
    this.lag = clamp(num(pp.delay, 2), 0.5, 10); this.wake = clamp(num(pp.wake, 10), 2, 60); this.trail = []; this.awake = false; this.arms = [this.object3D.getObjectByName('armL'), this.object3D.getObjectByName('armR')];
  }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const p = this.ctx.player, now = this.ctx.time ?? T;
    if (!this.awake) {
      this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
      if (p?.pos && p.pos.distanceTo(this.home) < this.wake) { this.awake = true; this.t0 = now; this.showAlert(1); this.sfx('roar', { pitch: 2.2, volume: 0.4 }); this.trail.push({ t: now, x: this.home.x, y: this.home.y, z: this.home.z }); }
      return;
    }
    if (p?.pos && !p.dead) { const l = this.trail[this.trail.length - 1]; if (!l || now - l.t > 1 / 30) this.trail.push({ t: now, x: p.pos.x, y: p.pos.y, z: p.pos.z }); }
    const tgt = now - this.lag; while (this.trail.length > 2 && this.trail[1].t <= tgt) this.trail.shift();
    const a = this.trail[0], b = this.trail[1] || a; const u = b.t > a.t ? clamp((tgt - a.t) / (b.t - a.t), 0, 1) : 1;
    const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u; const dx = x - this.pos.x, dz = z - this.pos.z;
    this.place(x, y, z, Math.hypot(dx, dz) > 0.01 ? yawOf(dx, dz) : this.yaw, dt, { turnRate: 12, air: Math.abs(dz) + Math.abs(dx) > 0 && y > (this.groundY(x, z, y) ?? y) + 0.2 });
    this.telegraph(0);
  }
  revive() { super.revive(); this.awake = false; this.trail.length = 0; }
  animate() { const sp = Math.hypot(this.body.vel.x, this.body.vel.z), m = Math.min(1, sp / 3); this.arms.forEach((a, i) => { if (a) a.rotation.x = Math.sin(this.t * 12 + i * Math.PI) * 0.9 * m - (this.awake ? 0.3 : 0); }); this.rig.spin.rotation.z = Math.sin(this.t * 12) * 0.08 * m; }
}
function buildYetling(part, kit) {
  const F = T(kit); const r = F.rigBase(1); const I = r.inner;
  const body = yetiBody(kit, 0.5); I.add(body);
  for (const [nm, sx] of [['armL', -1], ['armR', 1]]) { const g = named(kit.group(), nm); g.position.set(sx * 0.32, 0.55, 0); g.add(at(kit.blob(0.12, C.fur, undefined, 1, 1.8, 1), 0, -0.2, 0)); I.add(g); }
  const fp = kit.group(); for (const sx of [-1, 1]) fp.add(at(kit.blob(0.1, 0x7fb8e0, undefined, 1.2, 0.3, 1.6), sx * 0.14, 0.02, 0.1)); I.add(fp);
  return r.root;
}

// =====================================================================================================================
// 12. Catapult Elk: plants its hooves and lobs snowballs at marked spots in a fixed order (the red ring that glows is next).
// =====================================================================================================================
class CatapultElk extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.8, height: 2.2 }); const pp = this.props;
    this.n = clamp(Math.round(num(pp.marks, 3)), 1, 8); this.dist = clamp(num(pp.distance, 6), 2, 40); this.gap = clamp(num(pp.spacing, 2.5), 0.5, 20); this.every = clamp(num(pp.every, 1.6), 0.4, 20); this.flight = clamp(num(pp.flight, 1.1), 0.3, 4);
    this.splash = clamp(num(pp.splash, 1.1), 0.4, 4); this.antlers = this.object3D.getObjectByName('antlers'); this.balls = []; this.rings = [];
  }
  markXZ(i) { const [wx, wz] = LOCAL(this.homeYaw, (i - (this.n - 1) / 2) * this.gap, this.dist); return [this.home.x + wx, this.home.z + wz]; }
  init() {
    const kit = this.ctx.kit; this.my = [];
    for (let i = 0; i < this.n; i++) { const [x, z] = this.markXZ(i); const y = this.groundY(x, z, this.home.y, 3, 8) ?? this.home.y; this.my.push(y); try { const d = decalRing(kit, this.splash, C.wool, 0.4); d.position.set(x, y + 0.04, z); this.rings.push(this.addFx(d)); const b = ball(kit, 0.35, C.snow); b.visible = false; this.balls.push(this.addFx(b)); } catch (e) {} }
  }
  cycleLen() { return this.period(this.every * this.n); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const slot = this._cycleLen / this.n, p = this.ctx.player; let windup = 0;
    for (let i = 0; i < this.n; i++) {
      // ball i: thrown at slot start i, lands after `flight` (may overlap the next throw)
      const u = cmod(T - i * slot, this._cycleLen), b = this.balls[i], rg = this.rings[i], [tx, tz] = this.markXZ(i), ty = this.my?.[i] ?? this.home.y;
      const fl = Math.min(this.flight, this._cycleLen * 0.9);
      if (u < fl) {
        const k = u / fl, sx = this.pos.x, sy = this.pos.y + 2.2 * this.sc, sz = this.pos.z, h = Math.max(2, this.dist * 0.45);
        if (b) { b.visible = true; b.position.set(sx + (tx - sx) * k, sy + (ty - sy) * k + h * 4 * k * (1 - k), sz + (tz - sz) * k); }
        if (rg) rg.material.opacity = 0.35 + 0.5 * k;
        if (u + dt >= fl && !this._land?.[i]) { (this._land ||= [])[i] = true; this.fx('poof', _a.set(tx, ty + 0.3, tz), { count: 16, color: 0xffffff }); this.sfx('pound', { pitch: 1.4, volume: 0.4 }); if (near(p, tx, ty + 0.3, tz, this.splash)) { this.hurtPlayer(1, 1.1, _a.set(tx, ty, tz)); chill(this.ctx, 0.1); } }
      } else { if (b) b.visible = false; if (rg) rg.material.opacity = 0.25; if (this._land) this._land[i] = false; }
      const toThrow = slot - cmod(T - i * slot, slot); if (cmod(T - i * slot, this._cycleLen) > this._cycleLen - this.warnT) windup = Math.max(windup, 1 - toThrow / Math.max(1e-3, this.warnT));
    }
    this.telegraph(windup); this.windup = windup;
  }
  animate() { if (this.antlers) this.antlers.rotation.x = -0.9 * (this.windup || 0); }
}
function buildElk(part, kit) {
  const F = T(kit); const r = F.rigBase(2.2); const I = r.inner;
  const body = kit.blob(0.75, 0x9a6a44, undefined, 0.9, 0.75, 1.3); body.position.y = 1.0; I.add(body);
  const rump = kit.blob(0.4, C.cream, undefined, 1, 1, 0.5); rump.position.set(0, 1.1, -0.9); I.add(rump);
  for (let i = 0; i < 4; i++) I.add(at(kit.cyl(0.09, 0.07, 0.9, 0x6a4a30, 6), i % 2 ? 0.35 : -0.35, 0, i < 2 ? 0.6 : -0.6));
  const neck = kit.cyl(0.22, 0.3, 0.8, 0x9a6a44, 8); neck.position.set(0, 1.35, 0.75); neck.rotation.x = 0.5; I.add(neck);
  const head = kit.blob(0.32, 0x8a5a3a, undefined, 0.9, 0.9, 1.4); head.position.set(0, 1.85, 1.05); I.add(head);
  I.add(eyesAt(F, 'round', 0, 1.95, 1.35, 0.6)); I.add(at(ball(kit, 0.08, C.ink), 0, 1.82, 1.5));
  const ant = named(kit.group(), 'antlers'); ant.position.set(0, 2.05, 0.95); I.add(ant);
  const cup = kit.cyl(0.32, 0.22, 0.22, C.wood, 10); cup.position.set(0, 0.45, -0.1); ant.add(cup); ant.add(at(ball(kit, 0.26, C.snow), 0, 0.62, -0.1));
  for (const sx of [-1, 1]) { ant.add(at(kit.cyl(0.04, 0.05, 0.6, C.horn, 5), sx * 0.22, 0.2, 0, 0, 0, -sx * 0.7)); ant.add(at(kit.cyl(0.03, 0.04, 0.35, C.horn, 5), sx * 0.38, 0.4, 0.1, 0.4, 0, -sx * 0.2)); }
  const sc = scarf(kit, 0.28, C.wool); sc.position.set(0, 1.45, 0.85); I.add(sc);
  return r.root;
}

// =====================================================================================================================
// part definitions
// =====================================================================================================================
const fwdLine = (len, color) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);
export const CLOCKWORK = [
  cw({ id: 'frost_icicle_row', label: 'Icicle Row', touch: 'HX', sizeClass: 'tiny', role: 'ceiling crusher', size: [6, 1.2, 0.9], scaleMode: 'none', tags: ['icicle', 'ceiling', 'sequence', 'drop'],
    description: 'A row of ceiling icicles that crack, shimmer and drop one after another in the order of its pattern, shatter, then regrow together. Hang it under a ledge or arch.',
    props: { count: CN('Icicles', 6, 1, 16, 1, 'How many icicles in the row'), spacing: CN('Spacing (m)', 1.2, 0.5, 6, 0.1, 'Distance between icicles'), pattern: CT('Drop order', '012345', 'One digit per icicle: icicles with the same digit fall together, 0 first. Empty = left to right'), stepTime: CN('Step time (s)', 0.45, 0.1, 5, 0.05, 'Seconds between one digit and the next'), regrow: CN('Regrow (s)', 1.6, 0.4, 20, 0.1, 'Seconds the row takes to regrow before the next pass') },
    buildMesh: buildIcicleRow, create: (part, ctx) => new IcicleRow(part, ctx),
    editorGizmo: (part) => { const n = rowCount(part.props || {}), g = clamp(num(part.props?.spacing, 1.2), 0.5, 6), L = []; for (let i = 0; i < n; i++) L.push(gLine([[(i - (n - 1) / 2) * g, 0.1, 0], [(i - (n - 1) / 2) * g, -6, 0]], 0xff6b6b)); return gGroup(...L); } }),
  cw({ id: 'frost_slalom_skier', label: 'Slalom Skier', touch: 'S', sizeClass: 'normal', role: 'patrol', size: [0.9, 1.5, 1.5], tags: ['skier', 'slope', 'sine', 'gate', 'downhill'],
    description: 'A racer who carves an exact sine down its lane (place it at the top, facing downhill), plants a pole at every turn, then is lifted back to the top. A moving gate to weave through.',
    props: { length: CN('Lane length (m)', 16, 2, 120, 0.5, 'How far down it skis'), amplitude: CN('Swing (m)', 2, 0, 20, 0.25, 'Half-width of its weave'), wavelength: CN('Turn spacing (m)', 6, 1, 60, 0.5, 'Metres for one full left-right weave'), speed: CN('Speed (m/s)', 6, 0.5, 30, 0.5, 'Skiing speed'), lift: CN('Lift back (s)', 1.2, 0.3, 20, 0.1, 'Seconds hidden before it starts again at the top') },
    buildMesh: buildSkier, create: (part, ctx) => new SlalomSkier(part, ctx),
    editorGizmo: (part) => { const L = num(part.props?.length, 16), A = num(part.props?.amplitude, 2), w = TAU / num(part.props?.wavelength, 6), pts = []; for (let s = 0; s <= L; s += 0.5) pts.push([A * Math.sin(w * s), 0.1, s]); return gLine(pts); } }),
  cw({ id: 'frost_curling_penguin', label: 'Curling Penguin', touch: 'P', sizeClass: 'normal', role: 'platform', size: [1.1, 0.6, 1.6], tags: ['penguin', 'ride', 'platform', 'slide', 'ice'],
    description: 'A penguin that belly-slides straight between two red marks, honks and slides back. Its frosted back is a moving platform; it nudges you aside instead of hurting.',
    props: { range: CN('Slide distance (m)', 8, 1, 60, 0.5, 'How far it slides (stops early at walls and ledges)'), speed: CN('Speed (m/s)', 4, 0.3, 20, 0.25, 'Sliding speed'), pause: CN('Pause at marks (s)', 0.8, 0, 10, 0.1, 'Rest at each end') },
    colliders: () => [boxCollider(0.9, 0.56, 1.25, [0, 0, 0], { ice: true })],
    buildMesh: buildPenguin, create: (part, ctx) => new CurlingPenguin(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 8), 0x7fd3ff) }),
  cw({ id: 'frost_snow_roller', label: 'Snow Roller', touch: 'HX', sizeClass: 'large', role: 'floor hazard', size: [1.2, 1.2, 1.2], scaleMode: 'none', tags: ['snowball', 'boulder', 'roll', 'grow', 'loop'],
    description: 'A snowball rolling a route, GROWING as it goes and shedding back to small at the start: at any spot on the loop it is always the same size, so learn where to jump it.',
    props: { ...ROUTE(10), speed: CN('Speed (m/s)', 4, 0.3, 20, 0.25, 'Rolling speed'), startSize: CN('Start radius (m)', 0.5, 0.25, 3, 0.05, 'Radius at the start of the route'), maxSize: CN('Max radius (m)', 1.6, 0.25, 6, 0.05, 'It stops growing here'), growRate: CN('Growth (m per m)', 0.05, 0, 1, 0.01, 'Radius gained per metre rolled') },
    buildMesh: buildRoller, create: (part, ctx) => new SnowRoller(part, ctx),
    editorGizmo: (part) => { const pp = part.props || {}, sh = pp.shape || 'loop'; if (sh === 'circle') { const R = num(pp.radius, 4), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, 0.1, -Math.cos(a) * R]); } return gLine(pts); } if (sh === 'line' || sh === 'track') return fwdLine(num(pp.length, 10)); const w = num(pp.width, 8) / 2, d = num(pp.depth, 6) / 2; return gLine([[-w, 0.1, -d], [-w, 0.1, d], [w, 0.1, d], [w, 0.1, -d]], 0x7fd3ff, true); } }),
  cw({ id: 'frost_geyser_marmot', label: 'Geyser Marmot', touch: 'B', sizeClass: 'tiny', role: 'stepping stone', bounce: 6, size: [1, 0.9, 1], tags: ['marmot', 'burrow', 'pop', 'spring', 'whack'],
    description: 'A marmot that pops out of one of its snow burrows in a fixed order (a puff of snow shows the next hole). Its snowy head is a springboard: time a bounce to reach high ledges.',
    props: { holes: CN('Burrows', 3, 1, 9, 1, 'How many burrows in a line ahead of the part'), spacing: CN('Spacing (m)', 3, 0.8, 20, 0.25, 'Distance between burrows'), order: CT('Order', '012', 'Burrow digits in popping order (0 = the part spot)'), up: CN('Up (s)', 1.4, 0.3, 10, 0.1, 'Seconds above ground'), down: CN('Down (s)', 0.6, 0.2, 10, 0.1, 'Seconds hidden between pops') },
    buildMesh: buildMarmot, create: (part, ctx) => new GeyserMarmot(part, ctx),
    editorGizmo: (part) => { const n = clamp(Math.round(num(part.props?.holes, 3)), 1, 9), g = num(part.props?.spacing, 3); return fwdLine((n - 1) * g, 0xffd23f); } }),
  cw({ id: 'frost_aurora_ribbon', label: 'Aurora Ribbon', touch: 'BH', sizeClass: 'normal', role: 'timing gate', size: [1, 0.8, 1], scaleMode: 'none', tags: ['aurora', 'ribbon', 'light', 'boost', 'colour', 'flying'],
    description: 'A ribbon of northern light flowing its route in mid-air. While it glows GREEN, touching it flings you along its flow; while RED it burns with cold. Its colour flips on a fixed cycle.',
    props: { ...ROUTE(10), speed: CN('Flow speed (m/s)', 3, 0.3, 20, 0.25, 'How fast it flows'), cycle: CN('Colour cycle (s)', 4, 0.5, 60, 0.25, 'Seconds for one green + red cycle'), green: CN('Green share', 0.5, 0.1, 0.9, 0.05, 'Fraction of the cycle it is green'), fling: CN('Fling speed (m/s)', 12, 2, 30, 0.5, 'How hard a green touch flings you') },
    buildMesh: buildRibbon, create: (part, ctx) => new AuroraRibbon(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 10), 0x3ddc84) }),
  cw({ id: 'frost_frost_breather', label: 'Frost Breather', touch: 'X', sizeClass: 'large', role: 'area denial', size: [1.4, 2.4, 1.4], scaleMode: 'none', tags: ['statue', 'idol', 'cone', 'freeze', 'breath', 'shove'],
    description: 'A carved ice idol that inhales (frost gathers in its mouth) then exhales a freezing cone. Anyone caught is frozen into a block and shoved down the cone: harmless, unless the cone points at a ledge. Can turn between breaths.',
    props: { range: CN('Cone length (m)', 6, 1, 30, 0.5, 'Reach of its breath'), spread: CN('Cone angle (deg)', 25, 5, 60, 1, 'Half-angle of the cone'), breath: CN('Breath (s)', 1.5, 0.2, 10, 0.1, 'How long each exhale lasts'), rest: CN('Rest (s)', 2, 0.2, 20, 0.1, 'Quiet time between breaths'), shove: CN('Shove (m/s)', 9, 0, 25, 0.5, 'How hard the frozen block slides'), turn: CN('Turn per breath (deg)', 0, -180, 180, 15, 'Rotates by this much after every breath (0 = fixed)') },
    buildMesh: buildBreather, create: (part, ctx) => new FrostBreather(part, ctx),
    editorGizmo: (part) => { const L = num(part.props?.range, 6), a = (num(part.props?.spread, 25) * Math.PI) / 180, w = Math.tan(a) * L; return gGroup(gLine([[0, 1.45, 0.6], [-w, 1.45, L], [w, 1.45, L], [0, 1.45, 0.6]], 0x9fe8ff)); } }),
  cw({ id: 'frost_lantern_bat', label: 'Lantern Bat', touch: 'BH', sizeClass: 'normal', role: 'gap guard', bounce: 4, size: [1.3, 0.8, 0.8], scaleMode: 'none', tags: ['bat', 'pendulum', 'swing', 'lantern', 'warmth', 'gap'],
    description: 'A bat hanging from a chain above a gap (place it at the low point; the chain anchor is above). It swings side to side like a pendulum: its body hurts, its head is a springboard, and its lantern warms you nearby.',
    props: { chain: CN('Chain length (m)', 3, 1, 20, 0.25, 'Anchor height above the low point'), arc: CN('Swing (deg)', 60, 5, 85, 1, 'Half-angle of the swing'), period: CN('Period (s)', 3, 0.5, 30, 0.1, 'Seconds for a full left-right-back swing') },
    buildMesh: buildLanternBat, create: (part, ctx) => new LanternBat(part, ctx),
    editorGizmo: (part) => { const L = num(part.props?.chain, 3), a = (num(part.props?.arc, 60) * Math.PI) / 180, pts = []; for (let i = 0; i <= 24; i++) { const t = -a + (2 * a * i) / 24; pts.push([Math.sin(t) * L, L - Math.cos(t) * L, 0]); } return gGroup(gLine(pts, 0xffd23f), gLine([[0, L, 0], [0, 0, 0]], 0x9aa8b8)); } }),
  cw({ id: 'frost_plough_yak', label: 'Plough Yak', touch: 'S', sizeClass: 'giant', role: 'shield', bounce: 5, tier: 2, size: [2.8, 2.6, 4.2], scaleMode: 'none', tags: ['yak', 'plough', 'shield', 'push', 'giant', 'trick'],
    description: 'A giant yak pushing a snow-plough up and down its lane. The blade shoves you away and nothing hurts it from the front or sides. Get above it (a ledge, a marmot bounce) and stomp its hump: three stomps send it home.',
    props: { range: CN('Lane length (m)', 12, 1, 80, 0.5, 'Furthest it walks each way (stops at walls and ledges)'), speed: CN('Speed (m/s)', 1.6, 0.2, 10, 0.1, 'Walking speed'), pause: CN('Pause at ends (s)', 1, 0, 10, 0.1, 'Rest before turning'), hits: CN('Stomps to defeat', 3, 1, 9, 1, 'Stomps on its hump') },
    buildMesh: buildYak, create: (part, ctx) => new PloughYak(part, ctx), editorGizmo: (part) => fwdLine(Math.min(12, num(part.props?.range, 12)), 0x7fd3ff) }),
  cw({ id: 'frost_flurry_devil', label: 'Flurry Devil', touch: 'HX', sizeClass: 'tiny', role: 'swarm', size: [3, 3, 3], scaleMode: 'none', tags: ['swarm', 'flakes', 'helix', 'whirlwind', 'snow'],
    description: 'A whirl of razor ice-flakes spiralling up and down a column while the column drifts back and forth along its lane. Read the gaps in the spiral, or go around.',
    props: { flakes: CN('Flakes', 6, 2, 8, 1, 'How many flakes in the swarm'), radius: CN('Radius (m)', 1.4, 0.3, 8, 0.1, 'Width of the spiral'), height: CN('Height (m)', 3, 0.5, 16, 0.25, 'Height of the column'), spin: CN('Spin (s per turn)', 2, 0.3, 12, 0.1, 'Seconds for a flake to go round'), range: CN('Drift (m)', 6, 0, 60, 0.5, 'Length of its lane (0 = stays put)'), speed: CN('Drift speed (m/s)', 1.5, 0.1, 10, 0.1, 'Drift speed') },
    buildMesh: buildFlurry, create: (part, ctx) => new FlurryDevil(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, -num(part.props?.range, 6) / 2], [0, 0.1, num(part.props?.range, 6) / 2]], 0xbfefff) }),
  cw({ id: 'frost_tracker_yetling', label: 'Tracker Yetling', touch: 'SH', sizeClass: 'normal', role: 'chaser', noSync: true, size: [0.9, 1, 0.9], tags: ['yeti', 'follow', 'footprints', 'chaser', 'shadow'],
    description: 'A yeti cub that wakes when you come near and then walks EXACTLY in your footprints a few seconds behind you: it jumps where you jumped and stops where you stopped. Keep moving, or turn and stomp it.',
    props: { delay: CN('Steps behind (s)', 2, 0.5, 10, 0.25, 'How far behind you it walks'), wake: CN('Wakes at (m)', 10, 2, 60, 1, 'It starts following when you come this close') },
    buildMesh: buildYetling, create: (part, ctx) => new TrackerYetling(part, ctx) }),
  cw({ id: 'frost_catapult_elk', label: 'Catapult Elk', touch: 'S', sizeClass: 'large', role: 'lobber', size: [1.4, 2.6, 2.4], scaleMode: 'none', tags: ['elk', 'catapult', 'snowball', 'lob', 'marks', 'artillery'],
    description: 'An elk with a snowball cup between its antlers. It lobs snowballs at marked rings ahead of it in a fixed order (the ring brightens as its snowball flies). Each landing splashes the ring.',
    props: { marks: CN('Target rings', 3, 1, 8, 1, 'How many rings it aims at'), distance: CN('Distance (m)', 6, 2, 40, 0.5, 'How far ahead the rings are'), spacing: CN('Ring spacing (m)', 2.5, 0.5, 20, 0.25, 'Side-to-side spacing of the rings'), every: CN('Throw every (s)', 1.6, 0.4, 20, 0.1, 'Seconds between throws'), flight: CN('Flight time (s)', 1.1, 0.3, 4, 0.1, 'Seconds a snowball is in the air'), splash: CN('Splash radius (m)', 1.1, 0.4, 4, 0.1, 'Size of each ring') },
    buildMesh: buildElk, create: (part, ctx) => new CatapultElk(part, ctx),
    editorGizmo: (part) => { const n = clamp(Math.round(num(part.props?.marks, 3)), 1, 8), d = num(part.props?.distance, 6), g = num(part.props?.spacing, 2.5), L = []; for (let i = 0; i < n; i++) L.push(gLine([[0, 2.2, 0], [(i - (n - 1) / 2) * g, 0.1, d]], 0xff6b6b)); return gGroup(...L); } }),
];
export const CLOCKWORK_ROLES = Object.fromEntries(CLOCKWORK.map((d) => [d.id, { role: d.role, size: d.sizeClass }]));
