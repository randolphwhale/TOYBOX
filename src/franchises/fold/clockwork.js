// fold Wave 4: clockwork obstacle-course enemies (Paperfold flavour). Built on the shared Clockwork base (src/parts/enemies_more.js):
// every position is a pure function of the part clock T = ctx.time (+ phase), no dice, rules motionStart / motionStop /
// motionReverse / setSpeed drive the clock, Timing 'beat' locks a cycle to the level BPM, `$motion` carries the whole part.
//
// ROSTER (Wave 4 directive: pattern x size x structural role; the 16 free-roaming foes of enemies.js are listed for coverage)
// | Enemy                 | Movement pattern                         | Size   | Course role                              | Touch |
// |-----------------------|------------------------------------------|--------|------------------------------------------|-------|
// | Accordion Crawler     | concertina extend / hold / contract      | large  | timed bridge across a gap                | B P   |
// | Flip-Book Runner      | paces; solid only on its "page" (duty)   | normal | timing gate (pairs at opposite phase)    | S H   |
// | Paper Chain Dancers   | row sidesteps in unison, fixed gaps      | normal | escort / patrol wall with gaps           | S H   |
// | Pinwheel Sentry       | blades rotate about a post               | large  | area denial (rotating bars, hub spring)  | B H X |
// | Shuriken Orbit        | stars circle a pencil pole               | tiny   | gap guard at a crossing                  | H X   |
// | Stamp Marcher         | lift, step one tile, slam (path)         | large  | ceiling crusher + rideable top           | P H   |
// | Sticky-Note Flapper   | notes flap out one by one in order       | normal | stepping-stone climbing sequence         | P X   |
// | Paper Plane Shuttle   | closed air loop at constant speed        | normal | platform-enemy you ride                  | P     |
// | Hole-Punch Line       | punches floor cells in sequence, heals   | giant  | floor hazard (holes are drops)           | H X   |
// | Inkwell Mortar        | lobs ink to fixed marks on a beat        | tiny   | projectile lobber (can paint steps)      | S H   |
// | Shredder Wall         | advances at constant speed, resets       | giant  | chaser (auto-scroll pressure)            | H X   |
// | (enemies.js) Ink Blot / Origami Crane flock / Crumple Ball / Paper Samurai / Eraser Brute / Tack Turret ...           |
// |   = swarm (splits) / dive swarm / roller / shield needs-a-trick (guards front) / giant bounceable / turret             |
// | (tactical.js) Paper Tiger (shield: harmless edge-on) / Crease Golem (shape-shifter) / Blotter (eats ink, bursts)       |
// Touch: S stomp defeats, B bounce pad, P ride on it, H harmful, X cannot be defeated.
import * as THREE from 'three';
import { Clockwork, routePath } from '../../parts/enemies_more.js';
import { fwd, num } from '../../parts/enemies_base.js';
import { box as boxCol, cyl as cylCol } from '../../collision/shapes.js';
import { buildTimeline, evalTimeline, walkableExtent } from '../../systems/behaviors.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, FK, sheet, tri, crease, pencil, plane as planeMesh, paperDoll, pyramid, facet, named, at } from './models.js';

const TAU = Math.PI * 2;
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const LOC = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const P = (part, k, d, a, b) => clamp(num(+part?.props?.[k], d), a, b);

// ------------------------------------------------------------------ props + def helper (same vocabulary as the shared cw_ parts)
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up.', P: 'Safe to ride on.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
function cwProps(o) {
  const p = {
    phase: N('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Neighbours at 0, 0.5 or 1/N make alternating or wave patterns'),
    warn: N('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it shivers and glows before each change'),
    sync: S('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music tempo'),
    beats: N('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'),
    respawn: S('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time (it always comes back on retry)'),
    respawnTime: N('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
    combat: { type: 'bool', label: 'Weapons defeat it', default: false, tip: 'Off: a pure stomp-and-dodge obstacle that weapons bounce off' },
  };
  if (o.bounce != null) p.bounce = N('Bounce height (m)', o.bounce, 1, 12, 0.5, 'How high it springs you when you land on it');
  return p;
}
const ROUTE = (shape = 'loop') => ({
  shape: S('Route', ['line', 'loop', 'circle', 'track'], shape, 'Line: straight ahead and back. Loop: a rectangle. Circle: around the part. Track: a named Path Track'),
  length: N('Line length (m)', 10, 1, 64, 0.5, 'Route length for the Line shape'), width: N('Loop width (m)', 10, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: N('Loop depth (m)', 6, 1, 64, 0.5, 'Rectangle depth for the Loop shape'), radius: N('Circle radius (m)', 5, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: T('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
// course = {pattern, size, role}: read by docs, the palette search and dev/qa/w4_fold.mjs (roster coverage)
const CW = (o) => ({
  category: 'enemies', scaleMode: o.scaleMode || 'none', hidden: false, clockwork: true, tier: o.tier ?? 1,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o, Cls: undefined, description: o.description + ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') + ' Same every attempt.',
  tags: ['paper', 'clockwork', 'obstacle course', 'course', 'pattern', o.course.role, o.course.size, ...(o.tags || [])],
  props: { ...(o.props || {}), ...cwProps(o) }, create: (part, ctx) => new o.Cls(part, ctx),
});

// ------------------------------------------------------------------ shared bits
function eyes(kit, s = 1, angry = false) { const F = FK(kit); const e = F.eyes(angry ? 'angry' : 'round'); e.scale.setScalar(s); return e; }
function windKey(kit, s = 1) { // the paper wind-up tab every fold course enemy wears (the clockwork tell)
  const g = named(kit.group(), 'key'); const stem = kit.box(0.05 * s, 0.05 * s, 0.22 * s, C.gold); stem.position.z = -0.11 * s; g.add(stem);
  for (const sx of [-1, 1]) { const t = tri(kit, 0.22 * s, 0.2 * s, C.gold); t.rotation.z = sx * Math.PI / 2; t.position.set(0, 0.03 * s, -0.24 * s); t.rotation.y = Math.PI / 2; g.add(t); }
  return g;
}
function ring(kit, r, color, op = 0.45) { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.78, r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity: op, depthWrite: false })); m.castShadow = false; m.renderOrder = 2; return m; }
function playerIn(ent, cx, cy, cz, r, h) { // cylinder hazard test against the hero
  const p = ent.ctx.player; if (!p?.pos || p.dead) return false;
  const pr = p.radius ?? 0.4, ph = p.height ?? 1.6;
  return Math.hypot(p.pos.x - cx, p.pos.z - cz) < r + pr * 0.8 && p.pos.y + ph > cy && p.pos.y < cy + h;
}
function falling(ent) { const p = ent.ctx.player; return !!p && (p.vel?.y ?? 0) < 0.5; }

// =====================================================================================================================
// 1. Accordion Crawler: concertina caterpillar; extends into a walkable bridge, holds, folds back up
class Accordion extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 0.9, bounce: 4 });
    this.n = Math.round(P(part, 'length', 6, 2, 12)); this.ext = P(part, 'extend', 1, 0.3, 5); this.hold = P(part, 'hold', 1.5, 0, 20); this.rest = P(part, 'rest', 1.2, 0.2, 20);
    this.stompable = false; this.e = 1 / this.n; this.pleats = this.object3D.getObjectByName('pleats'); this.head = this.object3D.getObjectByName('head');
  }
  cycleLen() { return this.period(this.rest + this.ext * 2 + this.hold); }
  clockStep(T, dt) {
    const c = mod(T, this._cycleLen), sc = this._cycleLen / (this.rest + this.ext * 2 + this.hold); const r = this.rest * sc, x = this.ext * sc, h = this.hold * sc;
    let k; if (c < r) k = 0; else if (c < r + x) k = sm((c - r) / x); else if (c < r + x + h) k = 1; else k = 1 - sm((c - r - x - h) / x);
    this.e = (1 + k * (this.n - 1)) / this.n; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const reach = this.e * this.n; for (let i = 0; i < this.n; i++) this.colliders?.[i] && (this.colliders[i].enabled = i + 1 <= reach + 0.15);
    this.telegraph(c > r - this.warnT && c < r ? 1 - (r - c) / Math.max(1e-3, this.warnT) : c > r + x + h - this.warnT && c < r + x + h ? 0.8 : 0);
  }
  onStomp() { this.springStomp(); }
  onTouch(p) { this.gentlePush(p, 3); }
  animate() {
    const L = this.n, segs = this.pleats?.children || [], m = segs.length, len = this.e * L, pl = L / m, seg = len / m, a = Math.acos(clamp(seg / pl, 0, 1));
    segs.forEach((s, j) => { s.position.set(0, 0.32 + (pl / 2) * Math.sin(a) * 0.9, seg * (j + 0.5)); s.rotation.x = (j % 2 ? 1 : -1) * a; });
    if (this.head) this.head.position.z = len;
  }
}
function buildAccordion(part, kit) {
  const n = Math.round(P(part, 'length', 6, 2, 12)), W = 1.6, g = kit.group(), pl = named(kit.group(), 'pleats'); g.add(pl);
  for (let j = 0; j < n * 2; j++) { const s = sheet(kit, W, 0.08, 0.5, j % 2 ? C.cream : 'stripes'); s.geometry = s.geometry.clone().translate(0, -0.04, 0); s.scale.z = 1.02; pl.add(s); }
  const tail = kit.roundedBox(W * 0.9, 0.7, 0.5, 0.08, kit.mat(C.green)); tail.position.z = -0.25; g.add(tail); const k = windKey(kit, 1.4); k.position.set(0, 0.45, -0.5); g.add(k);
  const head = named(kit.group(), 'head'); g.add(head); const hb = kit.roundedBox(W * 0.95, 0.8, 0.6, 0.1, kit.mat(C.green)); head.add(hb);
  head.add(at(eyes(kit, 1.1), 0, 0.5, 0.31)); for (const sx of [-1, 1]) { const an = kit.cyl(0.02, 0.02, 0.5, C.ink, 5); an.position.set(sx * 0.3, 0.75, 0.1); an.rotation.z = sx * 0.4; head.add(an); }
  return g;
}

// 2. Flip-Book Runner: paces its lane but only exists on every other "page"
class FlipBook extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3 }); this.range = P(part, 'range', 5, 0.5, 40); this.speed = P(part, 'speed', 2.2, 0.2, 10); this.flip = P(part, 'flip', 1.6, 0.3, 20); this.duty = P(part, 'duty', 0.5, 0.1, 0.9); this.solid = true; this.k = 1; }
  init() { const f = fwd(this.homeYaw, _v); this.L = Math.max(0.25, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: 0.35 })); this.tl = buildTimeline([0, this.L], this.L, { speed: this.speed, endWait: 0.25 }); }
  cycleLen() { return this.period(this.flip); }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw);
    const x = this.home.x + fx * r.s, z = this.home.z + fz * r.s; const d = r.dir || r.lastDir || 1;
    this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, d > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: 14 });
    const P0 = this._cycleLen, c = mod(T, P0), on = this.duty * P0, solid = c < on;
    if (solid !== this.solid) { this.solid = solid; this.sfx('whoosh', { pitch: solid ? 1.7 : 1.2, volume: 0.35 }); this.fx('sparkle', this.center(), { count: 4, color: C.paper }); }
    this.noContact = !solid; this.stompable = solid;
    this.telegraph(solid ? (c > on - this.warnT ? (c - (on - this.warnT)) / Math.max(1e-3, this.warnT) : 0) : (c > P0 - this.warnT ? 0.6 : 0));
  }
  animate(dt) {
    this.k += ((this.solid ? 1 : 0) - this.k) * Math.min(1, dt * 18); const b = this.rig.inner; b.scale.set(1, 1, Math.max(0.05, this.k)); this.setOpacity(0.3 + 0.7 * this.k);
    const pg = this.object3D.getObjectByName('page'); if (pg) pg.rotation.y = (1 - this.k) * Math.PI * 0.9;
    this.rig.spin.rotation.z = Math.sin(this.t * 16) * 0.06 * this.k;
  }
}
function buildFlipBook(part, kit) {
  const F = FK(kit), r = F.rigBase(1.3); const d = paperDoll(kit, 1.05, C.orange, C.paper, 'dots'); r.inner.add(d);
  const e = eyes(kit, 0.75, true); e.position.set(0, 1.25, 0.09); r.inner.add(e);
  const page = named(kit.group(), 'page'); page.position.set(-0.4, 0.2, -0.1); const pg = sheet(kit, 0.02, 1.2, 0.8, C.cream); pg.position.z = 0.4; page.add(pg); r.inner.add(page);
  const k = windKey(kit); k.position.set(0, 0.7, -0.12); r.inner.add(k); return r.root;
}

// 3. Paper Chain Dancers: a row of linked dolls sidestepping in unison; empty links are the safe gaps
class ChainDancers extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 1.3 });
    this.count = Math.round(P(part, 'count', 6, 2, 16)); this.gapEvery = Math.round(P(part, 'gapEvery', 3, 0, 16)); this.spacing = P(part, 'spacing', 1.1, 0.7, 4);
    this.steps = Math.round(P(part, 'steps', 3, 1, 20)); this.stepLen = P(part, 'step', 1, 0.25, 4); this.stepTime = P(part, 'stepTime', 0.6, 0.2, 4);
    this.noContact = true; this.dolls = (this.object3D.getObjectByName('dolls')?.children || []).map((o, i) => ({ o, i, alive: !(this.gapEvery && (i + 1) % this.gapEvery === 0) }));
    for (const d of this.dolls) d.o.visible = d.alive; this.off = 0; this.hopY = 0;
  }
  cycleLen() { return this.period(this.stepTime * this.steps * 2, this.steps * 2); }
  clockStep(T, dt) {
    const st = this._cycleLen / (this.steps * 2), n = Math.floor(T / st), f = mod(T, st) / st, pos = (k) => { const m = mod(k, this.steps * 2); return m <= this.steps ? m : this.steps * 2 - m; };
    const a = pos(n), b = pos(n + 1), mv = sm(clamp(f / 0.55, 0, 1));
    this.off = (a + (b - a) * mv - this.steps / 2) * this.stepLen; this.hopY = Math.sin(clamp(f / 0.55, 0, 1) * Math.PI) * 0.3;
    if (f < 0.05 && this._tick !== n) { this._tick = n; this.sfx('blip', { pitch: 1.6, volume: 0.2 }); }
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    // per-doll contact (the gaps are real gaps)
    const p = this.ctx.player; if (!p?.pos || p.dead) return;
    for (const d of this.dolls) {
      if (!d.alive) continue; const lx = this.off + (d.i - (this.count - 1) / 2) * this.spacing; const [wx, wz] = LOC(this.homeYaw, lx, 0);
      const cx = this.home.x + wx, cz = this.home.z + wz, cy = this.home.y + this.hopY;
      if (!playerIn(this, cx, cy, cz, 0.4, 1.35)) continue;
      if (falling(this) && p.pos.y > cy + 0.85) { d.alive = false; d.o.visible = false; this.bounceUp(3); this.fx('confetti', _v.set(cx, cy + 0.8, cz), { count: 10 }); this.sfx('pop', { pitch: 1.4 }); try { this.ctx.events?.emit?.('enemyStomped', { entity: this }); } catch (e) {} if (!this.dolls.some((q) => q.alive)) this.die('poof'); }
      else this.hurtPlayer(1, 1, _w.set(cx, cy, cz));
      break;
    }
  }
  revive() { for (const d of this.dolls) { d.alive = !(this.gapEvery && (d.i + 1) % this.gapEvery === 0); d.o.visible = d.alive; } super.revive(); }
  animate() {
    for (const d of this.dolls) { d.o.position.x = this.off + (d.i - (this.count - 1) / 2) * this.spacing; d.o.position.y = this.hopY; d.o.rotation.z = Math.sin(this.t * 6 + d.i) * 0.06; }
    const ch = this.object3D.getObjectByName('links'); if (ch) { ch.position.x = this.off; ch.position.y = this.hopY; }
  }
}
function buildChain(part, kit) {
  const n = Math.round(P(part, 'count', 6, 2, 16)), sp = P(part, 'spacing', 1.1, 0.7, 4), gapEvery = Math.round(P(part, 'gapEvery', 3, 0, 16));
  const g = kit.group(), dolls = named(kit.group(), 'dolls'), links = named(kit.group(), 'links'); g.add(dolls, links);
  const cols = [C.red, C.blue, C.green, C.purple, C.orange, C.teal];
  for (let i = 0; i < n; i++) { const d = kit.group(); d.add(paperDoll(kit, 1, cols[i % cols.length], C.paper)); const e = eyes(kit, 0.55); e.position.set(0, 1.25, 0.08); d.add(e); d.position.x = (i - (n - 1) / 2) * sp; dolls.add(d);
    if (i < n - 1 && !(gapEvery && ((i + 1) % gapEvery === 0 || (i + 2) % gapEvery === 0))) { const l = kit.box(sp - 0.5, 0.06, 0.04, C.cream); l.position.set((i + 0.5 - (n - 1) / 2) * sp, 0.62, 0); links.add(l); } }
  return g;
}

// 4. Pinwheel Sentry: paper blades sweep around a post at knee height; the hub on top is a springboard
class Pinwheel extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 1.3, bounce: 5 }); this.R = P(part, 'radius', 2.6, 1, 8); this.n = Math.round(P(part, 'blades', 4, 1, 6)); this.turn = P(part, 'turn', 4, 0.5, 30); this.dir = part.props?.dir === 'ccw' ? -1 : 1; this.bh = P(part, 'bladeHeight', 0.55, 0.2, 3); this.stompable = false; this.unkillable = true; this.rot = this.object3D.getObjectByName('rotor'); this.a = 0; }
  cycleLen() { return this.period(this.turn); }
  clockStep(T, dt) {
    let k = 1; const ch = this.props.channel; if (ch) { try { if (this.ctx.signals?.get?.(ch)) k = 2; } catch (e) {} }
    this.a = this.dir * (T / this._cycleLen) * TAU * k; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const p = this.ctx.player; if (!p?.pos || p.dead || p.invincible) return;
    const y0 = this.home.y + this.bh - 0.15; if (p.pos.y > y0 + 0.4 || p.pos.y + (p.height ?? 1.6) < y0) return;
    const dx = p.pos.x - this.home.x, dz = p.pos.z - this.home.z, d = Math.hypot(dx, dz); if (d > this.R + 0.4 || d < 0.3) return;
    const pa = Math.atan2(dx, dz) - this.homeYaw;
    for (let i = 0; i < this.n; i++) { const ba = this.a + (i / this.n) * TAU; const da = Math.abs(Math.atan2(Math.sin(pa - ba), Math.cos(pa - ba))); if (da * d < 0.45) { this.hurtPlayer(1, 1.2, _w.copy(this.home)); break; } }
  }
  onStomp() { this.springStomp(); }
  onTouch(p) { this.gentlePush(p, 4); }
  animate() { if (this.rot) this.rot.rotation.y = this.a; }
}
function buildPinwheel(part, kit) {
  const R = P(part, 'radius', 2.6, 1, 8), n = Math.round(P(part, 'blades', 4, 1, 6)), bh = P(part, 'bladeHeight', 0.55, 0.2, 3), g = kit.group();
  const post = pencil(kit, 0.9, 0.16, C.blue); post.position.y = 0.05; g.add(post);
  const hub = kit.roundedBox(0.8, 0.22, 0.8, 0.08, kit.mat(C.yellow)); hub.position.y = 1.05; g.add(hub); const e = eyes(kit, 0.6); e.position.set(0, 1.2, 0.35); g.add(e);
  const rot = named(kit.group(), 'rotor'); rot.position.y = bh; g.add(rot); const cols = [C.red, C.blue, C.yellow, C.green, C.purple, C.orange];
  for (let i = 0; i < n; i++) { const arm = kit.group(); arm.rotation.y = (i / n) * TAU; const b = tri(kit, 0.5, R, cols[i % cols.length], 0.18); b.rotation.set(Math.PI / 2, 0, 0); b.position.y = 0.02; arm.add(b); const bar = kit.box(0.08, 0.08, R, C.ink); bar.position.set(0, -0.04, R / 2); arm.add(bar); const tip = kit.sphere(0.1, C.gold); tip.position.set(0, -0.07, R); arm.add(tip); rot.add(arm); }
  return g;
}

// 5. Shuriken Orbit: origami stars circle a pencil pole; the crossing is safe only between stars
class Orbit extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.25, height: 1.6 }); this.R = P(part, 'radius', 1.8, 0.6, 10); this.n = Math.round(P(part, 'count', 2, 1, 8)); this.turn = P(part, 'turn', 3, 0.4, 30); this.dir = part.props?.dir === 'ccw' ? -1 : 1; this.h = P(part, 'height', 0.8, 0.1, 6); this.noContact = true; this.unkillable = true; this.stars = this.object3D.getObjectByName('stars')?.children || []; this.a = 0; }
  cycleLen() { return this.period(this.turn); }
  clockStep(T, dt) {
    this.a = this.dir * (T / this._cycleLen) * TAU; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    for (let i = 0; i < this.n; i++) { const a = this.a + (i / this.n) * TAU, [x, z] = LOC(this.homeYaw, Math.sin(a) * this.R, Math.cos(a) * this.R); if (playerIn(this, this.home.x + x, this.home.y + this.h - 0.35, this.home.z + z, 0.35, 0.7)) { this.hurtPlayer(1, 1, _w.set(this.home.x + x, this.home.y, this.home.z + z)); break; } }
    if (Math.floor(T / (this._cycleLen / Math.max(1, this.n))) !== this._wh) { this._wh = Math.floor(T / (this._cycleLen / Math.max(1, this.n))); this.sfx('whoosh', { pitch: 2, volume: 0.15 }); }
  }
  animate(dt) { this.stars.forEach((s, i) => { const a = this.a + (i / this.n) * TAU; s.position.set(Math.sin(a) * this.R, this.h, Math.cos(a) * this.R); s.rotation.y += dt * 14; }); }
}
function buildOrbit(part, kit) {
  const R = P(part, 'radius', 1.8, 0.6, 10), n = Math.round(P(part, 'count', 2, 1, 8)), h = P(part, 'height', 0.8, 0.1, 6), g = kit.group();
  const pole = pencil(kit, Math.max(1.2, h + 0.6), 0.14, C.red); pole.position.y = 0.2; g.add(pole);
  const st = named(kit.group(), 'stars'); g.add(st);
  for (let i = 0; i < n; i++) { const s = kit.group(); for (let k = 0; k < 4; k++) { const t = tri(kit, 0.3, 0.42, k % 2 ? C.red : C.paper, 0.1); t.rotation.set(-Math.PI / 2, 0, (k * Math.PI) / 2); s.add(t); } const c = kit.cyl(0.08, 0.08, 0.06, C.steel, 8); c.position.y = -0.03; s.add(c); const a = (i / n) * TAU; s.position.set(Math.sin(a) * R, h, Math.cos(a) * R); st.add(s); }
  const guide = ring(kit, R + 0.15, C.red, 0.25); guide.position.y = 0.03; g.add(guide);
  return g;
}

// 6. Stamp Marcher: a giant rubber stamp: lifts, steps one tile along its line, SLAMS; rideable on top; can ink the tiles
class StampMarcher extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.6 }); this.tiles = Math.round(P(part, 'tiles', 4, 1, 20)); this.cell = P(part, 'cell', 2, 1, 6); this.H = P(part, 'lift', 2.2, 0.8, 6); this.rest = P(part, 'rest', 0.7, 0.1, 10); this.leaves = ['none', 'step'].includes(part.props?.leaves) ? part.props.leaves : 'none'; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.ph = 'rest'; }
  init() { this.floorY = this.groundY(this.home.x, this.home.z, this.home.y + 0.2, 0.4, 3) ?? this.home.y; }
  stepLen() { return 0.35 + 0.55 + this.warnT + 0.12 + this.rest; }
  cycleLen() { return this.period(this.stepLen() * this.tiles * 2, this.tiles * 2); }
  clockStep(T, dt) {
    const sl = this._cycleLen / (this.tiles * 2), n = Math.floor(T / sl), c = mod(T, sl) * (this.stepLen() / sl);
    const at = (k) => { const m = mod(k, this.tiles * 2); return m <= this.tiles ? m : this.tiles * 2 - m; }, a = at(n), b = at(n + 1);
    let u = a, y = 0, ph = 'rest'; const tUp = 0.35, tMv = 0.55, tW = this.warnT, tS = 0.12;
    if (c < tUp) { y = this.H * sm(c / tUp); ph = 'lift'; } else if (c < tUp + tMv) { y = this.H; u = a + (b - a) * sm((c - tUp) / tMv); ph = 'move'; } else if (c < tUp + tMv + tW) { y = this.H; u = b; ph = 'warn'; } else if (c < tUp + tMv + tW + tS) { y = this.H * (1 - (c - tUp - tMv - tW) / tS); u = b; ph = 'slam'; } else { y = 0; u = b; }
    const [dx, dz] = LOC(this.homeYaw, 0, u * this.cell); this.place(this.home.x + dx, this.floorY + y, this.home.z + dz, this.homeYaw, dt, { turnRate: Infinity, air: y > 0.01 });
    if (ph === 'slam') this.crush();
    if (ph === 'rest' && this.ph === 'slam') { this.sfx('pound', { pitch: 0.9 }); this.fx('dust', this.pos, { count: 10, speed: 4 }); const p = this.ctx.player, d = p?.pos ? p.pos.distanceTo(this.pos) : 99; if (d < 8) this.shake(0.25 * (1 - d / 8), 180); if (this.leaves === 'step') spawnPart(this.ctx, 'fold_ink_step', _v.set(this.pos.x, this.floorY + 1.62, this.pos.z), this.homeYaw, { life: 3 }); }
    this.ph = ph; this.telegraph(ph === 'warn' ? 1 : 0);
  }
  crush() { const p = this.ctx.player; if (!p?.pos || p.dead) return; const l = _v.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z); const cs = Math.cos(-this.yaw), sn = Math.sin(-this.yaw), lx = l.x * cs + l.z * sn, lz = -l.x * sn + l.z * cs; if (Math.abs(lx) < 1.0 && Math.abs(lz) < 1.0 && p.pos.y < this.pos.y + 0.4 && p.pos.y > this.floorY - 0.3) this.hurtPlayer(1, 1.6, _w.copy(this.pos).setY(p.pos.y)); }
  animate() { const h = this.object3D.getObjectByName('handle'); if (h) h.rotation.z = this.ph === 'warn' ? Math.sin(this.t * 50) * 0.04 : 0; }
}
function buildStamp(part, kit) {
  const g = kit.group(); const pad = kit.roundedBox(1.8, 0.35, 1.8, 0.06, kit.mat(C.red)); g.add(pad);
  const face = kit.box(1.5, 0.04, 1.5, C.ink); face.position.y = -0.02; g.add(face);
  const blk = kit.roundedBox(1.9, 0.6, 1.9, 0.08, kit.mat(C.wood)); blk.position.y = 0.35; g.add(blk);
  const hd = named(kit.group(), 'handle'); hd.position.y = 0.95; g.add(hd); const neck = kit.cyl(0.25, 0.35, 0.4, C.wood, 10); hd.add(neck); const knob = kit.sphere(0.4, C.red); knob.position.y = 0.3; hd.add(knob);
  const e = eyes(kit, 0.9, true); e.position.set(0, 0.6, 0.96); g.add(e); const k = windKey(kit, 1.3); k.position.set(0, 0.6, -0.96); g.add(k);
  return g;
}

// 7. Sticky-Note Flapper: notes stuck on a wall flap out one after another: a climbing sequence you read and follow
class StickyNotes extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.4 }); this.n = Math.round(P(part, 'count', 5, 2, 10)); this.hold = P(part, 'hold', 1.4, 0.3, 10); this.gap = P(part, 'gap', 0.7, 0.2, 5); this.noContact = true; this.unkillable = true; this.notes = this.object3D.getObjectByName('notes')?.children || []; this.out = new Array(this.n).fill(0); }
  cycleLen() { return this.period(this.gap * this.n + this.hold + 1.2); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const sc = this._cycleLen / (this.gap * this.n + this.hold + 1.2), c = mod(T, this._cycleLen) / sc;
    for (let i = 0; i < this.n; i++) {
      const t0 = i * this.gap, u = c - t0; let k = 0, w = 0;
      if (u > -this.warnT && u < 0) w = 1 + u / Math.max(1e-3, this.warnT); else if (u >= 0 && u < 0.2) k = u / 0.2; else if (u >= 0.2 && u < 0.2 + this.hold) k = 1; else if (u >= 0.2 + this.hold && u < 0.4 + this.hold) k = 1 - (u - 0.2 - this.hold) / 0.2;
      if (k > 0 && this.out[i] === 0) this.sfx('whoosh', { pitch: 1.4 + i * 0.08, volume: 0.25 });
      this.out[i] = k; const h = this.colliders?.[i]; if (h) h.enabled = k > 0.85; this.notes[i] && (this.notes[i].userData.w = w);
    }
  }
  animate() { this.notes.forEach((n, i) => { const k = this.out[i] || 0, w = n.userData.w || 0; const f = n.getObjectByName('flap'); if (f) f.rotation.x = -Math.PI / 2 + sm(k) * Math.PI / 2 - w * 0.25 * Math.abs(Math.sin(this.t * 30)); }); }
}
const noteSlot = (i, pattern) => (pattern === 'line' ? [(i - 0) * 1.4, 0.9] : [(i % 2 ? 0.7 : -0.7), 0.9 + i * 1.15]);
function buildNotes(part, kit) {
  const n = Math.round(P(part, 'count', 5, 2, 10)), pat = part.props?.pattern === 'line' ? 'line' : 'zigzag', g = kit.group(), ns = named(kit.group(), 'notes'); g.add(ns);
  const cols = [C.yellow, C.pink, 0x9fe3ff, 0xb8f28c, C.orange];
  for (let i = 0; i < n; i++) { const [x, y] = noteSlot(i, pat); const slot = kit.group(); slot.position.set(x, y, 0); const flap = named(kit.group(), 'flap'); flap.rotation.x = -Math.PI / 2; slot.add(flap);
    const s = sheet(kit, 1.2, 0.08, 1.0, cols[i % cols.length]); s.position.z = 0.5; s.geometry = s.geometry.clone().translate(0, -0.04, 0); flap.add(s);
    const e = eyes(kit, 0.45); e.position.set(0, 0.06, 0.6); e.rotation.x = -Math.PI / 2; flap.add(e); const num_ = kit.box(0.1, 0.02, 0.1 + i * 0.03, C.ink); num_.position.set(0.4, 0.01, 0.8); flap.add(num_); ns.add(slot); }
  return g;
}

// 8. Paper Plane Shuttle: flies a closed loop at constant speed; land on its back for a ride
class PlaneShuttle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 0.5 }); this.speed = P(part, 'speed', 3, 0.5, 15); this.alt = P(part, 'height', 0, -10, 30); this.noContact = true; this.stompable = false; this.unkillable = true; this.bank = 0; }
  init() { this.path = routePath(this.ctx, { props: { shape: 'loop', width: 10, depth: 6, ...this.props } }, this.home, this.homeYaw); this.Lp = Math.max(1, this.path.length || 1); this.closed = !!this.path.closed || ['loop', 'circle'].includes(this.props.shape ?? 'loop'); }
  cycleLen() { return this.period(this.path ? (this.closed ? this.Lp : this.Lp * 2) / this.speed : 6); }
  clockStep(T, dt) {
    if (!this.path) return; const u = (mod(T, this._cycleLen) / this._cycleLen) * (this.closed ? this.Lp : this.Lp * 2);
    const s = this.closed ? u : u <= this.Lp ? u : 2 * this.Lp - u, dir = this.closed || u <= this.Lp ? 1 : -1;
    const a = this.path.at(s, {}), b = this.path.at(clamp(s + 0.25 * dir, 0, this.Lp), {}); const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const dy = (yaw - this.yaw + 3 * Math.PI) % TAU - Math.PI; this.bank += (clamp(-dy * 8, -0.35, 0.35) - this.bank) * Math.min(1, dt * 4);
    this.place(a.x, a.y + this.alt, a.z, Number.isFinite(yaw) ? yaw : this.yaw, dt, { turnRate: 8, air: true });
  }
  animate() { this.rig.spin.rotation.z = this.bank * 0.5; }
}
function buildPlaneShuttle(part, kit) { const g = kit.group(); const p = planeMesh(kit, C.paper, 1.4, C.blue); p.position.z = 0.6; g.add(p); const deck = sheet(kit, 1.3, 0.06, 1.7, 'grid'); deck.position.set(0, 0.36, -0.2); g.add(deck); const e = eyes(kit, 0.6); e.position.set(0, 0.2, 1.2); g.add(e); const k = windKey(kit); k.position.set(0, 0.3, -1.3); g.add(k); return g; }

// 9. Hole-Punch Line: a gantry punch runs along a paper floor strip punching holes in a readable order; the paper heals
const PUNCH_ORDERS = ['sweep', 'pingpong', 'alternate', 'pairs'];
function punchOrder(n, mode) {
  if (mode === 'pingpong') return [...Array(n).keys(), ...Array.from({ length: Math.max(0, n - 2) }, (_, i) => n - 2 - i)];
  if (mode === 'alternate') return [...Array(n).keys()].filter((i) => i % 2 === 0).concat([...Array(n).keys()].filter((i) => i % 2 === 1));
  if (mode === 'pairs') { const o = []; for (let i = 0; i < n; i += 2) o.push(i); return o; }
  return [...Array(n).keys()];
}
class HolePunchLine extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 0.6 }); this.n = Math.round(P(part, 'cells', 6, 2, 16)); this.cell = 2; this.step = P(part, 'stepTime', 0.7, 0.2, 5); this.heal = P(part, 'heal', 2.2, 0.3, 20); this.rest = P(part, 'rest', 1, 0, 20);
    this.order = punchOrder(this.n, PUNCH_ORDERS.includes(part.props?.pattern) ? part.props.pattern : 'sweep'); this.noContact = true; this.unkillable = true; this.stompable = false;
    this.cells = this.object3D.getObjectByName('cells')?.children || []; this.holes = this.object3D.getObjectByName('holes')?.children || []; this.head = this.object3D.getObjectByName('head'); this.open = new Array(this.n).fill(false); this.hx = 0; this.hy = 1;
  }
  cycleLen() { return this.period(this.order.length * this.step + this.rest, this.order.length); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const sc = this._cycleLen / (this.order.length * this.step + this.rest), c = mod(T, this._cycleLen) / sc, L = this.order.length * this.step + this.rest;
    for (let i = 0; i < this.n; i++) { let o = false; this.order.forEach((ci, k) => { if (ci !== i) return; const tp = k * this.step + this.step * 0.55, u = mod(c - tp, L); if (u < this.heal) o = true; }); if (o !== this.open[i]) { this.open[i] = o; const h = this.colliders?.[i]; if (h) h.enabled = !o; if (o) { const [x, z] = LOC(this.homeYaw, 0, i * this.cell + 1); this.fx('confetti', _v.set(this.home.x + x, this.home.y + 0.4, this.home.z + z), { count: 8 }); this.sfx('pound', { pitch: 1.5, volume: 0.4 }); } } }
    const k = Math.min(this.order.length - 1, Math.floor(c / this.step)), f = (c - k * this.step) / this.step, inRest = c >= this.order.length * this.step;
    const cur = this.order[inRest ? this.order.length - 1 : k], nxt = this.order[(k + 1) % this.order.length];
    this.hx = cur; this.hy = inRest ? 1 : f < 0.45 ? 1 : f < 0.55 ? 1 - (f - 0.45) / 0.1 : f < 0.7 ? 0 : sm((f - 0.7) / 0.3);
    if (!inRest && f > 0.85) this.hx = cur + (nxt - cur) * sm((f - 0.85) / 0.15);
    if (this.hy < 0.3) { const [x, z] = LOC(this.homeYaw, 0, cur * this.cell + 1); if (playerIn(this, this.home.x + x, this.home.y + 0.3, this.home.z + z, 0.7, 1.2)) this.hurtPlayer(1, 1.4, _w.set(this.home.x + x, this.home.y, this.home.z + z)); }
    this.telegraph(!inRest && f > 0.3 && f < 0.45 ? 0.8 : 0);
  }
  animate() { this.cells.forEach((m, i) => { m.visible = !this.open[i]; }); this.holes.forEach((m, i) => { m.visible = !!this.open[i]; }); if (this.head) { this.head.position.z = this.hx * this.cell + 1; this.head.position.y = 0.6 + this.hy * 1.6; } }
}
function buildPunch(part, kit) {
  const n = Math.round(P(part, 'cells', 6, 2, 16)), L = n * 2, g = kit.group(), cells = named(kit.group(), 'cells'), holes = named(kit.group(), 'holes'); g.add(cells, holes);
  for (let i = 0; i < n; i++) { const c = sheet(kit, 2, 0.3, 1.96, i % 2 ? C.cream : 'grid'); c.position.z = i * 2 + 1; cells.add(c); const hr = kit.group(); hr.position.z = i * 2 + 1; const r = ring(kit, 0.95, C.ink, 0.6); r.position.y = 0.31; hr.add(r); for (const sx of [-1, 1]) { const e = kit.box(0.12, 0.3, 1.9, C.cream); e.position.x = sx * 0.94; hr.add(e); } hr.visible = false; holes.add(hr); }
  for (const sx of [-1, 1]) { const rail = kit.box(0.2, 0.2, L, C.steel); rail.position.set(sx * 1.25, 2.6, L / 2); g.add(rail); for (const z of [0, L]) { const leg = kit.box(0.2, 2.6, 0.2, C.steelDark); leg.position.set(sx * 1.25, 0, z); g.add(leg); } }
  const head = named(kit.group(), 'head'); head.position.set(0, 2.2, 1); g.add(head); const body = kit.roundedBox(2.2, 0.7, 1.2, 0.1, kit.mat(C.blue)); body.position.y = 0.3; head.add(body);
  const pin = kit.cyl(0.85, 0.85, 0.35, C.steel, 18); pin.position.y = -0.05; head.add(pin); const e = eyes(kit, 0.8, true); e.position.set(0, 0.7, 0.61); head.add(e);
  return g;
}

// 10. Inkwell Mortar: a little ink pot that lobs a blob to fixed marks on a beat (optionally leaving short-lived ink steps)
class Mortar extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.7 }); this.range = P(part, 'range', 6, 1.5, 30); this.spots = Math.round(P(part, 'spots', 1, 1, 5)); this.spacing = P(part, 'spacing', 2, 0.5, 8); this.every = P(part, 'period', 2.4, 0.8, 20); this.ft = 1.1; this.leaves = part.props?.leaves === 'step' ? 'step' : 'none'; this.marks = []; this.blob = null; this.landed = -1; }
  init() {
    const kit = this.ctx.kit; try { this.blob = kit.blob(0.32, kit.mat(C.ink, { emissive: 0x101040 }), undefined, 1, 1, 1); this.addFx(this.blob); this.blob.visible = false; } catch (e) {}
    for (let i = 0; i < this.spots; i++) { const t = this.spot(i); const gy = this.groundY(t.x, t.z, this.home.y + 1, 2, 6) ?? this.home.y; t.y = gy; this.marks.push(t); try { const r = ring(kit, 1, C.inkBlue, 0.4); r.position.set(t.x, gy + 0.04, t.z); this.addFx(r); } catch (e) {} }
  }
  spot(i) { const [x, z] = LOC(this.homeYaw, 0, this.range + i * this.spacing); return new THREE.Vector3(this.home.x + x, this.home.y, this.home.z + z); }
  cycleLen() { return this.period(this.every, 2); }
  clockStep(T, dt) {
    this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const n = Math.floor(T / this._cycleLen), c = mod(T, this._cycleLen), tgt = this.marks[mod(n, this.spots)]; if (!tgt || !this.blob) return;
    const fly = c < this.ft; this.blob.visible = fly && !this.dead;
    if (fly) { const u = c / this.ft, sx = this.pos.x, sy = this.pos.y + 0.8, sz = this.pos.z; this.blob.position.set(sx + (tgt.x - sx) * u, sy + (tgt.y - sy) * u + 3.2 * 4 * u * (1 - u), sz + (tgt.z - sz) * u); if (c < dt * 1.5) { this.poke(-0.6); this.sfx('pop', { pitch: 0.8, volume: 0.5 }); } }
    else if (this.landed !== n) { this.landed = n; this.fx('splash', _v.copy(tgt).setY(tgt.y + 0.2), { count: 12, color: C.inkBlue }); this.sfx('splash', { pitch: 0.7, volume: 0.5 }); if (playerIn(this, tgt.x, tgt.y, tgt.z, 1.1, 1.2)) this.hurtPlayer(1, 1, _w.copy(tgt)); if (this.leaves === 'step') spawnPart(this.ctx, 'fold_ink_step', _v.copy(tgt).setY(tgt.y + 0.02), this.homeYaw, { life: Math.max(1.5, this._cycleLen * 0.9) }); }
    this.telegraph(c > this._cycleLen - this.warnT ? (c - (this._cycleLen - this.warnT)) / Math.max(1e-3, this.warnT) : 0);
  }
  animate() { this.eyeAnim?.(this.object3D.getObjectByName('eyes')); }
}
function buildMortar(part, kit) { const F = FK(kit), r = F.rigBase(0.8); const pot = kit.cyl(0.32, 0.4, 0.55, C.inkBlue, 14); r.inner.add(pot); const neck = kit.cyl(0.22, 0.3, 0.15, C.ink, 14); neck.position.y = 0.55; r.inner.add(neck); const lab = kit.box(0.5, 0.2, 0.02, C.cream); lab.position.set(0, 0.2, 0.37); r.inner.add(lab); const e = named(eyes(kit, 0.6), 'eyes'); e.position.set(0, 0.42, 0.36); r.inner.add(e); const q = kit.cyl(0.025, 0.02, 0.8, C.paper, 5); q.position.set(0.1, 0.5, -0.05); q.rotation.z = -0.35; r.inner.add(q); return r.root; }

// 11. Shredder Wall: a wide shredder that advances at a fixed speed (auto-scroll chaser), then resets
class Shredder extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 2.5 }); this.W = P(part, 'width', 6, 2, 30); this.speed = P(part, 'speed', 2.2, 0.3, 12); this.range = P(part, 'range', 30, 4, 200); this.rest = P(part, 'rest', 2, 0, 30); this.start = part.props?.start === 'near' ? 'near' : 'time'; this.noContact = true; this.unkillable = true; this.stompable = false; this.u = 0; this._seq = null; this.rollers = this.object3D.getObjectByName('rollers'); }
  init() {
    // Sample the sweep from its original tangent. Reusing the current
    // tangent every frame folds long runs back through the cylinder.
    const start=this.home.clone(),[x,z]=LOC(this.homeYaw,0,1);
    this.path={at:(s,out)=>out.set(start.x+x*s,start.y,start.z+z*s)};
  }
  cycleLen() { return this.range / this.speed + this.rest; }
  clockStep(T, dt) {
    let c;
    if (this.start === 'time') c = mod(T, this._cycleLen);
    else { const p = this.ctx.player; if (this._seq == null && p?.pos && p.pos.distanceTo(this.home) < 5) this._seq = T; c = this._seq == null ? this._cycleLen : T - this._seq; if (c > this._cycleLen) { this._seq = null; c = this._cycleLen; } }
    const run = this.range / this.speed; this.u = c < run ? c * this.speed : 0; const hidden = c >= run;
    const at=this.path.at(this.u,_v); this.place(at.x, at.y, at.z, this.homeYaw, dt, { turnRate: Infinity, snap: c < dt * 2 });
    this.object3D.visible = !hidden || c > this._cycleLen - 0.6; this.setOpacity(hidden ? clamp((c - (this._cycleLen - 0.6)) / 0.6, 0.05, 1) : 1);
    const p = this.ctx.player; if (hidden || !p?.pos || p.dead) return;
    const lx0 = p.pos.x - this.pos.x, lz0 = p.pos.z - this.pos.z, cs = Math.cos(-this.yaw), sn = Math.sin(-this.yaw), lx = lx0 * cs + lz0 * sn, lz = -lx0 * sn + lz0 * cs;
    if (Math.abs(lx) < this.W / 2 && lz > -0.7 && lz < 1.0 && p.pos.y < this.pos.y + 2.6 && p.pos.y + 1.6 > this.pos.y) this.hurtPlayer(1, 1.8, _w.copy(this.pos).addScaledVector(fwd(this.yaw, _v), -2));
    if (Math.floor(c * 4) !== this._ch) { this._ch = Math.floor(c * 4); this.sfx('break', { pitch: 0.6, volume: 0.15 }); }
  }
  animate(dt) { if (this.rollers) this.rollers.children.forEach((r) => { r.rotation.x += dt * 12; }); if (Math.sin(this.t * 9) > 0.95) this.fx('confetti', _v.copy(this.pos).setY(this.pos.y + 1.2), { count: 2 }); }
}
function buildShredder(part, kit) {
  const W = P(part, 'width', 6, 2, 30), g = kit.group(); const body = kit.roundedBox(W, 1.6, 1.4, 0.12, kit.mat(C.steelDark)); body.position.set(0, 1.0, -0.4); g.add(body);
  const top = kit.roundedBox(W, 0.4, 1.6, 0.1, kit.mat(C.red)); top.position.set(0, 2.5, -0.4); g.add(top);
  const rollers = named(kit.group(), 'rollers'); g.add(rollers); for (const y of [0.45, 0.95]) { const r = kit.group(); r.position.set(0, y, 0.35); const cy = kit.cyl(0.22, 0.22, W - 0.2, C.steel, 10); cy.rotation.z = Math.PI / 2; cy.position.set((W - 0.2) / 2, -0.22, 0); r.add(cy); for (let x = -W / 2 + 0.4; x < W / 2; x += 0.5) { const t = pyramid(kit, 0.08, 0.2, C.steel, 3); t.position.set(x, 0.15, 0); r.add(t); } rollers.add(r); }
  const e = eyes(kit, 1.2, true); e.position.set(0, 1.75, 0.32); g.add(e);
  for (let x = -W / 2 + 0.5; x < W / 2; x += 0.9) { const strip = kit.box(0.2, 0.9, 0.02, C.paper); strip.position.set(x, 0.0, -1.15); g.add(strip); }
  return g;
}

// ------------------------------------------------------------------ part defs
// The unkillable obstacles still fall to a blast (paper bomb, TNT, a Pop Keg): every fold clockwork can be cleared by some hero
// attack, and it comes back on retry like the rest.
for (const Cls of [Pinwheel, Orbit, StickyNotes, PlaneShuttle, HolePunchLine, Shredder]) {
  const base = Cls.prototype.onHit;
  Cls.prototype.onHit = function (hit, ctx) { if (hit?.kind === 'explosion' && this.unkillable && !this.dying && !this.dead) { this.unkillable = false; this.fx?.('poof', this.center?.(), { count: 10 }); } return base.call(this, hit, ctx); };
}

export const CLOCKWORK = [
  CW({ id: 'fold_cw_accordion', label: 'Accordion Crawler', touch: 'BP', size: [1.6, 1.0, 6], bounce: 4, Cls: Accordion, course: { pattern: 'extend', size: 'large', role: 'timed bridge' },
    tags: ['caterpillar', 'bridge', 'concertina', 'platform', 'gap'], description: 'Concertina paper caterpillar: stretches out into a walkable bridge, holds, then folds itself back up. Its pleats tighten just before it moves.',
    props: { length: N('Length (segments)', 6, 2, 12, 1, 'Full length in 1 m pleats (also the bridge length)'), extend: N('Stretch time (s)', 1, 0.3, 5, 0.1, 'Seconds to stretch out (and to fold back)'), hold: N('Hold (s)', 1.5, 0, 20, 0.1, 'Seconds it stays stretched out'), rest: N('Rest (s)', 1.2, 0.2, 20, 0.1, 'Seconds folded up') },
    colliders: (part) => Array.from({ length: Math.round(P(part, 'length', 6, 2, 12)) }, (_, i) => boxCol(1.6, 0.62, 1.0, [0, 0, i + 0.5])),
    buildMesh: buildAccordion }),
  CW({ id: 'fold_cw_flipbook', label: 'Flip-Book Runner', touch: 'SH', size: [0.9, 1.4, 0.6], Cls: FlipBook, course: { pattern: 'pace + page duty', size: 'normal', role: 'timing gate' },
    tags: ['page', 'flip', 'gate', 'phase', 'runner'], description: 'A cut-out runner drawn on every other page of a flip-book: solid and harmful on its page, a flat harmless outline on the next. Two with opposite phases make an alternating gate.',
    props: { range: N('Run distance (m)', 5, 0.5, 40, 0.5, 'How far it runs before turning back (stops at ledges)'), speed: N('Speed (m/s)', 2.2, 0.2, 10, 0.1, 'Running speed'), flip: N('Page time (s)', 1.6, 0.3, 20, 0.1, 'Seconds for one solid + outline cycle'), duty: N('Solid share', 0.5, 0.1, 0.9, 0.05, 'Part of each cycle it is solid') },
    buildMesh: buildFlipBook }),
  CW({ id: 'fold_cw_chain', label: 'Paper Chain Dancers', touch: 'SH', size: [6.6, 1.4, 0.6], Cls: ChainDancers, course: { pattern: 'unison sidestep', size: 'normal', role: 'patrol wall with gaps' },
    tags: ['dolls', 'chain', 'dance', 'wall', 'gap', 'group'], description: 'A chain of cut-out dolls sidestepping across a corridor in perfect unison. Missing links are the gaps to slip through; stomp a doll to pop it out of the chain.',
    props: { count: N('Dolls', 6, 2, 16, 1, 'Links in the chain (empty links included)'), gapEvery: N('Gap every', 3, 0, 16, 1, 'Every Nth link is empty (0 = no gaps)'), spacing: N('Spacing (m)', 1.1, 0.7, 4, 0.1, 'Distance between dolls'), steps: N('Steps each way', 3, 1, 20, 1, 'Sidesteps before reversing'), step: N('Step (m)', 1, 0.25, 4, 0.25, 'Length of one sidestep'), stepTime: N('Step time (s)', 0.6, 0.2, 4, 0.05, 'Seconds per sidestep (hop + rest)') },
    buildMesh: buildChain }),
  CW({ id: 'fold_cw_pinwheel', label: 'Pinwheel Sentry', touch: 'BHX', size: [5.2, 1.3, 5.2], bounce: 5, Cls: Pinwheel, course: { pattern: 'rotate', size: 'large', role: 'area denial' },
    tags: ['pinwheel', 'blades', 'rotating bar', 'spin', 'spring'], description: 'A pencil post with paper blades sweeping round at knee height: jump each blade as it passes. Its yellow hub is a springboard. A signal on its channel doubles the spin.',
    props: { radius: N('Blade length (m)', 2.6, 1, 8, 0.1, 'Reach of each blade'), blades: N('Blades', 4, 1, 6, 1, 'Number of blades'), turn: N('Turn time (s)', 4, 0.5, 30, 0.1, 'Seconds per full turn'), dir: S('Direction', ['cw', 'ccw'], 'cw', 'Spin direction'), bladeHeight: N('Blade height (m)', 0.55, 0.2, 3, 0.05, 'Height of the blades above its base'), channel: { type: 'channel', label: 'Fast on channel', default: '', tip: 'While this channel is on it spins twice as fast' } },
    buildMesh: buildPinwheel }),
  CW({ id: 'fold_cw_orbit', label: 'Shuriken Orbit', touch: 'HX', size: [3.6, 1.6, 3.6], Cls: Orbit, course: { pattern: 'circle', size: 'tiny', role: 'gap guard' },
    tags: ['shuriken', 'star', 'orbit', 'circle', 'pole', 'guard'], description: 'Origami throwing stars circling a pencil pole at a fixed radius, evenly spaced. Put one where the path crosses and wait for the gap.',
    props: { radius: N('Orbit radius (m)', 1.8, 0.6, 10, 0.1, 'Distance from the pole'), count: N('Stars', 2, 1, 8, 1, 'Stars on the orbit'), turn: N('Turn time (s)', 3, 0.4, 30, 0.1, 'Seconds per orbit'), dir: S('Direction', ['cw', 'ccw'], 'cw', 'Orbit direction'), height: N('Height (m)', 0.8, 0.1, 6, 0.1, 'Height of the stars') },
    colliders: () => [cylCol(0.16, 1.6)], buildMesh: buildOrbit }),
  CW({ id: 'fold_cw_stamp', label: 'Stamp Marcher', touch: 'PH', size: [1.9, 1.6, 1.9], Cls: StampMarcher, course: { pattern: 'lift-step-slam', size: 'large', role: 'ceiling crusher' },
    tags: ['stamp', 'crusher', 'slam', 'march', 'ink', 'platform'], description: 'A giant rubber stamp that lifts, steps one tile along its line and SLAMS down; its wooden top is a ride. Set it to leave ink stamps that become short-lived stepping stones.',
    props: { tiles: N('Tiles each way', 4, 1, 20, 1, 'Steps before it marches back'), cell: N('Tile size (m)', 2, 1, 6, 0.25, 'Length of one step'), lift: N('Lift height (m)', 2.2, 0.8, 6, 0.1, 'How high it rises between slams'), rest: N('Rest (s)', 0.7, 0.1, 10, 0.05, 'Seconds down after each slam'), leaves: S('Leaves', ['none', 'step'], 'none', 'Step: each slam leaves a 3 s ink step on top of the print') },
    colliders: () => [boxCol(1.8, 0.95, 1.8, [0, 0, 0])], buildMesh: buildStamp }),
  CW({ id: 'fold_cw_notes', label: 'Sticky-Note Flapper', touch: 'PX', size: [2.6, 6.4, 1.2], Cls: StickyNotes, course: { pattern: 'ordered flaps', size: 'normal', role: 'stepping stones' },
    tags: ['sticky note', 'wall', 'climb', 'ledges', 'sequence', 'vertical'], description: 'Sticky notes on a wall flap out as ledges one after another, in a fixed order, then fold flat. Place its back against a wall and climb the sequence.',
    props: { count: N('Notes', 5, 2, 10, 1, 'Number of notes'), pattern: S('Layout', ['zigzag', 'line'], 'zigzag', 'Zigzag: a climbing staircase. Line: a row across'), hold: N('Out time (s)', 1.4, 0.3, 10, 0.1, 'Seconds each note stays out'), gap: N('Next note after (s)', 0.7, 0.2, 5, 0.05, 'Delay between one note and the next') },
    colliders: (part) => { const n = Math.round(P(part, 'count', 5, 2, 10)), pat = part.props?.pattern === 'line' ? 'line' : 'zigzag'; return Array.from({ length: n }, (_, i) => { const [x, y] = noteSlot(i, pat); return boxCol(1.2, 0.12, 1.0, [x, y - 0.12, 0.5]); }); },
    buildMesh: buildNotes }),
  CW({ id: 'fold_cw_plane', label: 'Paper Plane Shuttle', touch: 'P', size: [1.8, 0.7, 2.6], Cls: PlaneShuttle, course: { pattern: 'closed air loop', size: 'normal', role: 'ride platform' },
    tags: ['plane', 'shuttle', 'flying platform', 'ride', 'loop', 'air'], description: 'A big paper dart that flies the same closed loop forever at a constant speed: hop on its back and ride it across the sky.',
    props: { ...ROUTE('loop'), speed: N('Speed (m/s)', 3, 0.5, 15, 0.1, 'Flying speed'), height: N('Height offset (m)', 0, -10, 30, 0.25, 'Raises the whole route') },
    colliders: () => [boxCol(1.4, 0.42, 2.0, [0, 0, 0])], buildMesh: buildPlaneShuttle }),
  CW({ id: 'fold_cw_punch', label: 'Hole-Punch Line', touch: 'HX', size: [2.6, 3, 12], Cls: HolePunchLine, course: { pattern: 'punch sequence', size: 'giant', role: 'floor hazard' },
    tags: ['hole punch', 'floor', 'holes', 'sequence', 'gantry', 'drop'], description: 'A strip of paper floor with a punch running along a gantry above: it punches holes in a readable order and the paper heals behind it. Holes are drops; the punch head hurts.',
    props: { cells: N('Floor tiles', 6, 2, 16, 1, 'Length of the strip in 2 m tiles'), pattern: S('Order', PUNCH_ORDERS, 'sweep', 'Sweep: front to back. Pingpong: there and back. Alternate: evens then odds. Pairs: every other tile'), stepTime: N('Punch every (s)', 0.7, 0.2, 5, 0.05, 'Seconds between punches'), heal: N('Hole lasts (s)', 2.2, 0.3, 20, 0.1, 'Seconds before the paper heals'), rest: N('Rest (s)', 1, 0, 20, 0.1, 'Pause after the whole order') },
    colliders: (part) => Array.from({ length: Math.round(P(part, 'cells', 6, 2, 16)) }, (_, i) => boxCol(2, 0.3, 2, [0, 0, i * 2 + 1])), buildMesh: buildPunch }),
  CW({ id: 'fold_cw_mortar', label: 'Inkwell Mortar', touch: 'SH', size: [0.8, 0.9, 0.8], Cls: Mortar, course: { pattern: 'timed lob to marks', size: 'tiny', role: 'projectile lobber' },
    tags: ['ink', 'mortar', 'lob', 'artillery', 'marks', 'beat'], description: 'A little ink pot that lobs a blob to the same marked spots on every beat (it cycles through up to 5 marks). Set Leaves to Step and each splash becomes a short-lived ink stepping stone.',
    props: { range: N('Range (m)', 6, 1.5, 30, 0.5, 'Distance to the first mark'), spots: N('Marks', 1, 1, 5, 1, 'How many marks it cycles through'), spacing: N('Mark spacing (m)', 2, 0.5, 8, 0.25, 'Distance between marks'), period: N('Every (s)', 2.4, 0.8, 20, 0.1, 'Seconds between lobs'), leaves: S('Leaves', ['none', 'step'], 'none', 'Step: each splash leaves an ink step') },
    buildMesh: buildMortar }),
  CW({ id: 'fold_cw_shredder', label: 'Shredder Wall', touch: 'HX', size: [6, 2.8, 1.8], Cls: Shredder, course: { pattern: 'constant advance', size: 'giant', role: 'chaser' },
    tags: ['shredder', 'wall', 'chase', 'autoscroll', 'pressure'], description: 'A wide paper shredder that grinds forward at a fixed speed for its range, vanishes and starts again. Start: Near waits until the hero comes close, then chases once.',
    props: { width: N('Width (m)', 6, 2, 30, 0.5, 'Width of the shredder'), speed: N('Speed (m/s)', 2.2, 0.3, 12, 0.1, 'Advance speed'), range: N('Range (m)', 30, 4, 200, 1, 'How far it travels before resetting'), rest: N('Rest (s)', 2, 0, 30, 0.5, 'Seconds hidden before it starts again'), start: S('Start', ['time', 'near'], 'time', 'Time: runs on the clock. Near: starts when the hero is within 5 m of its start') },
    buildMesh: buildShredder }),
];
