// dune Wave 4: CLOCKWORK obstacle-course enemies + two light / sand tactical foes. Every clockwork one is a pure function of
// the clock T = ctx.time (+ phase) and the level geometry (Clockwork base from src/parts/enemies_more.js: phase, warn, sync to
// the level beat, respawn, combat, rule verbs motionStart / motionStop / motionReverse / setSpeed), so each attempt plays out the
// same and makers can lay them out to the beat. Original designs (docs/design/franchises_B.md 5.2).
//
// ROSTER (whole franchise, 27 foes; no two share both movement pattern and course role):
// | enemy                 | movement pattern               | size   | course role                                   | touch |
// |-----------------------|--------------------------------|--------|-----------------------------------------------|-------|
// | Scarab Convoy *       | path, single file, loops       | normal | platform-enemy you ride (the sand balls)      | P S   |
// | Pendulum Censer *     | pendulum swing                 | large  | timing gate (+1 s smoke trail behind it)      | H X   |
// | Glyph Slab Crusher *  | pattern-string wall slams      | giant  | corridor crusher (top is a platform)          | H P   |
// | Sun Disc Sentry *     | rotating light cone (sentry)   | large  | area denial / stealth spotlight (alarm|burn)  | X     |
// | Sand Fin *            | circle under sand, bite nodes  | normal | floor hazard on a fixed loop                  | H S   |
// | Canopic Jumper *      | hop station to station, tones  | tiny   | stepping stone / bounceable, tone-order hint  | B     |
// | Mummy Wrap Line *     | timed bandage extend / reel    | normal | gap guard that becomes a timed tightrope      | P S   |
// | Hourglass Guardian *  | paces while sand runs, freezes | normal | escort / patrol that is a platform when frozen| H P   |
// | Mirror Beetle *       | pace a line                    | tiny   | puzzle shield: sweeps a beam on / off         | S     |
// | Dust Devil *          | path (loop / line / track)     | normal | moving launcher (lifts and flings)            | X     |
// | Obelisk Shadow Hand * | sundial sweep (rotation)       | giant  | area denial: the shadow chills (or hides you) | X     |
// | Shade Djinn           | chase, light-gated             | normal | chaser: only beatable in light                | S*    |
// | Sand Sculptor         | flee + raise walls             | normal | shield / support (walls block you and beams)  | S     |
// | (existing, enemies.js) Scarab Roller: charge / normal / chaser; Bandage Dancer: whirl / normal / area denial; Sand Shark:
// |   burrow-stalk / normal / ambush; Jackal Sentry: turret / large / projectile (bursts); Scorpion Catapult: lob / large /
// |   projectile lobber; Mirage Twin: decoy split / normal / needs-a-trick; Canopic Hopper: hop-chase / small / swarm;
// |   Sun Wisp: orbit + dive / small / aerial harasser; Obsidian Golem: brute / large / shield (blunt only); Vulture Glider:
// |   circle + divebomb / large / aerial dive; Sand Spout Worm: pop-up / normal / turret gate; Lapis Bat: flutter / tiny /
// |   swarm; Basket Cobra: ambush lunge / normal / close-range denial; Glyph Slab: proximity drop / large / ceiling crusher.
// * = clockwork (11). Sizes cover tiny / normal / large / giant; roles: rideable platform, timing gate, crusher, area denial,
//   floor hazard, stepping stone, gap guard, escort, puzzle shield, launcher, chaser, support, projectile, swarm, aerial.
import { strikeBtn } from '../../input/strike.js';
import * as THREE from 'three';
import { beamPath } from '../../play/orbits.js';
import { kartOf, strikeBox } from '../../play/contactShape.js';
import { EnemyBase, fwd, yawOf, num } from '../../parts/enemies_base.js';
import { Clockwork, ClockworkRig, routePath, routeLocalPts } from '../../parts/enemies_more.js';
import { buildTimeline, evalTimeline, walkableExtent, pingpong } from '../../systems/behaviors.js';
import { makePath } from '../../motion/Path.js';
import { makeRig, at, sc, bigEyes, alertMark } from '../../parts/enemies_models.js';
import { box as boxCol, cyl as cylCol } from '../../collision/shapes.js';
import { Mech } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { C, D, ball, cylC, coneC, torusC, glyph, sunDisc, scarabBody, wrapBody, canopic } from './models.js';
import { inShade, lightAt, markBeam, sunDir } from './sun.js';
import { BEAM_COLORS, BeamDraw, traceBeams } from './beams.js';
import { mech, sig, setSig, toast } from './common.js';

const TAU = Math.PI * 2;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const spawn = (ctx, type, o) => { try { return ctx.spawn?.(type, o) || null; } catch (e) { console.error(e); return null; } };

// ---------------------------------------------------------------- shared props (same vocabulary as the core clockwork kit)
const CN = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CS = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const CT = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const CB = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up, it is never defeated.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
const cwProps = (o) => ({
  phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0, 0.5 or 1/N steps for alternating or wave patterns'),
  warn: CN('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it glows and ticks before each change'),
  ...(o.noSync ? {} : { sync: CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music tempo'), beats: CN('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat') }),
  respawn: CS('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time (it always comes back on retry)'),
  respawnTime: CN('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
  combat: CB('Weapons defeat it', false, 'Off: a pure stomp-and-dodge obstacle that weapons bounce off'),
});
const ROUTE = (len = 10) => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], 'loop', 'Line: straight ahead. Loop: a rectangle around the part. Circle: around the part. Track: a named Path Track'),
  length: CN('Line length (m)', len, 1, 64, 0.5, 'Route length for the Line shape'),
  width: CN('Loop width (m)', 8, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: CN('Loop depth (m)', 6, 1, 64, 0.5, 'Rectangle depth for the Loop shape'),
  radius: CN('Circle radius (m)', 4, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: CT('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
// clockwork def
const CW = (o) => ({
  category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: true, tier: o.tier ?? 1,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed', 'appear', 'vanish', 'toggle'],
  ...o, description: o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') : '') + ' Same every attempt.',
  tags: ['clockwork', 'obstacle course', 'course', 'pattern', 'dune', ...(o.tags || [])],
  props: { ...(o.props || {}), ...cwProps(o) },
});
// editor gizmo helpers (part-local lines)
const gMat = (c) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthTest: false });
function gLine(pts, color = 0xffd65a, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), gMat(color)); }
function gRoute(part, color = 0xffd65a) { const r = routeLocalPts({ shape: 'loop', width: 8, depth: 6, radius: 4, ...(part.props || {}) }); return gLine(r.pts.map(([x, y, z]) => [x, y + 0.1, z]), color, r.closed); }
function gArc(R, a0, a1, y = 0.1, color = 0xffd65a, n = 24) { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); p.push([Math.sin(a) * R, y, Math.cos(a) * R]); } return gLine(p, color); }
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const rp = (pp) => ({ shape: 'loop', width: 8, depth: 6, radius: 4, length: 10, ...pp });
// a translucent ground decal owned by an enemy (course reading marks)
function decal(kit, geo, color, op = 0.35) { const m = new THREE.Mesh(geo, kit?.mat ? kit.mat(color, { transparent: true, opacity: op, depthWrite: false }) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op })); m.renderOrder = 2; return m; }
// the clockwork tell every dune course foe wears: a little gold sun-key on its back
function sunKey(kit) { const g = new THREE.Group(); g.add(at(cylC(kit, 0.035, 0.035, 0.24, C.gold, 8), 0, 0, -0.12, Math.PI / 2, 0, 0)); const d = at(cylC(kit, 0.12, 0.12, 0.04, kit.mat(C.gold, { emissive: C.glow, emissiveIntensity: 0.4 }), 12), 0, 0, -0.27, Math.PI / 2, 0, 0); g.add(d); return g; }

// =============================================================== 1. SCARAB CONVOY (rig) + Convoy Ball (member)
export class ScarabConvoy extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 3)), 1, 10); this.ballD = clamp(num(pp.ball, 1.4), 0.8, 2.6); this.speed = Math.max(0.3, num(pp.speed, 0) || 4.2 / this.ballD); this.gapM = Math.max(this.ballD + 1.2, num(pp.gap, 4)); }
  spawnAll() {
    this.path = routePath(this.ctx, { ...this.part, props: rp(this.props) }, this.pos, this.yaw); this.L = Math.max(0.01, this.path.length);
    this.clock.T0 = this.phase * (this.path.closed ? this.L / this.speed : 2 * this.L / this.speed);
    for (let i = 0; i < this.count; i++) { const q = this.sAt(this.clock.now(), i); const p = this.path.at(q.s, v1); const e = this.spawnMember('dune_convoy_ball', p, this.yaw, { ball: this.ballD }); if (e) e.slot = i; }
  }
  sAt(T, k) { const u = this.speed * T - k * this.gapM; if (this.path.closed) return { s: mod(u, this.L), dir: 1 }; const m = mod(u, 2 * this.L); return { s: m <= this.L ? m : 2 * this.L - m, dir: m <= this.L ? 1 : -1 }; }
}
function buildConvoyBall(kit, part) {
  const D0 = clamp(num(part?.props?.ball, 1.4), 0.8, 2.6), F = D(kit);
  const r = makeRig(kit, 0.7), I = r.inner;
  const bug = new THREE.Group(); I.add(bug);
  const sb = scarabBody(kit, 0.75); bug.add(sb);
  const eyes = at(bigEyes(kit, 0.07, 0.09), 0, 0.42, 0.34); bug.add(eyes);
  const key = sunKey(kit); key.position.set(0, 0.5, -0.32); bug.add(key);
  const ballG = new THREE.Group(); ballG.position.set(0, D0 / 2, 0.35 + D0 / 2); I.add(ballG);
  const b = ball(kit, D0 / 2, F.m('sandDark')); ballG.add(b);
  for (let i = 0; i < 6; i++) { const lump = sc(ball(kit, D0 * 0.12, F.m('sand')), 1, 0.6, 1); const a = (i / 6) * TAU; lump.position.set(Math.cos(a) * D0 * 0.42, Math.sin(a) * D0 * 0.42, (i % 2 ? 1 : -1) * D0 * 0.12); ballG.add(lump); }
  I.add(alertMark(kit, 1.1)); Object.assign(r, { eyes, key, ballG, bug }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export class ConvoyBall extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.38, height: 0.7 }); this.slot = 0; this.ballD = clamp(num(this.props.ball, 1.4), 0.8, 2.6); this.q = {}; }
  clockStep(T, dt) {
    const tr = this.ctrl; if (!tr?.path) return; const q = tr.sAt(T, this.slot); const p = tr.path.at(q.s, v1);
    const t = tr.path.tangentAt(q.s, v2); const yaw = Math.hypot(t.x, t.z) > 1e-3 ? yawOf(t.x * q.dir, t.z * q.dir) : this.yaw;
    const y = this.groundY(p.x, p.z, p.y) ?? p.y;
    this.place(p.x, y, p.z, yaw, dt, { turnRate: 9 });
    this.roll = (this.roll || 0) + Math.hypot(this.body.vel.x, this.body.vel.z) * dt / (this.ballD / 2);
  }
  animate(dt) { const r = this.rig; if (r.ballG) r.ballG.rotation.x = this.roll || 0; if (r.key) r.key.rotation.z += dt * 4; r.bug.position.y = Math.abs(Math.sin(this.t * 12)) * 0.03; this.eyeAnim(r.eyes); }
}

// =============================================================== 2. PENDULUM CENSER
function buildCenser(kit) {
  const F = D(kit); const g = kit.group();
  const beam = kit.box(0.5, 0.4, 0.5, F.m('stoneDark')); g.add(beam); beam.name = 'anchor';
  const arm = new THREE.Group(); arm.name = 'arm'; g.add(arm);
  const chain = at(cylC(kit, 0.04, 0.04, 1, F.m('gold'), 6), 0, -0.5, 0); chain.name = 'chain'; arm.add(chain);
  const pot = new THREE.Group(); pot.name = 'pot'; arm.add(pot);
  pot.add(at(sc(ball(kit, 0.5, F.m('gold')), 1, 0.8, 1), 0, 0, 0));
  pot.add(at(torusC(kit, 0.42, 0.06, F.m('lapis'), undefined, 18), 0, 0.05, 0, Math.PI / 2, 0, 0));
  pot.add(at(coneC(kit, 0.32, 0.4, F.m('gold'), 12), 0, 0.5, 0));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; pot.add(at(sc(ball(kit, 0.08, F.g('glow', 0.8)), 1, 1, 1), Math.sin(a) * 0.42, -0.05, Math.cos(a) * 0.42)); }
  pot.add(at(sc(ball(kit, 0.14, F.g(0xff9a3a, 1)), 1, 1, 1), 0, -0.42, 0));
  return g;
}
export class PendulumCenser extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 1.0 }); const pp = this.props;
    this.len = clamp(num(pp.length, 4), 1.5, 12); this.arc = clamp(num(pp.arc, 70), 10, 170) * Math.PI / 180; this.periodS = Math.max(0.8, num(pp.period, 3)); this.trailS = clamp(num(pp.trail, 1), 0, 3);
    this.unkillable = true; this.stompable = false; this.noContact = true; this.diveable = false; this.trail = []; this.trailAcc = 0;
    const o = this.object3D; this.arm = o.getObjectByName('arm'); this.pot = o.getObjectByName('pot'); this.chain = o.getObjectByName('chain'); this.anchorY = this.home.y;
    if (this.chain) { this.chain.scale.y = this.len; this.chain.position.y = -this.len / 2; } if (this.pot) this.pot.position.y = -this.len;
  }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    const P = this._cycleLen, a = Math.sin(TAU * T / P) * this.arc / 2;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    if (this.arm) this.arm.rotation.x = a;
    // the pot in world space
    const lz = Math.sin(a) * this.len, ly = -Math.cos(a) * this.len; const [wx, wz] = LOCAL(this.homeYaw, 0, lz);
    const pot = v1.set(this.home.x + wx, this.home.y + ly, this.home.z + wz);
    this.trailAcc += dt; if (this.trailAcc > 0.08) { this.trailAcc = 0; if (this.trailS > 0) { this.trail.push({ x: pot.x, y: pot.y, z: pot.z, t: T }); this.fx('smoke', pot.clone(), { count: 1, color: 0xd8c8b0, speed: 0.3 }); } }
    while (this.trail.length && T - this.trail[0].t > this.trailS) this.trail.shift();
    const p = this.ctx.player; if (!p?.pos || p.dead) return;
    const hit = (q, r) => { const dx = p.pos.x - q.x, dz = p.pos.z - q.z, dy = p.pos.y + 0.8 - q.y; return dx * dx + dz * dz < r * r && Math.abs(dy) < r + 0.5; };
    if (hit(pot, 0.85)) this.hurtPlayer(1, 2.2, pot.clone());
    else for (const q of this.trail) if (hit(q, 0.45)) { this.hurtPlayer(1, 0.6, new THREE.Vector3(q.x, q.y, q.z)); break; }
    const edge = Math.abs(Math.cos(TAU * T / P)) < 0.08; if (edge && !this._edge) this.sfx('switch', { pitch: 0.55, volume: 0.25 }); this._edge = edge; // chain creak at each end
  }
}

// =============================================================== 3. GLYPH SLAB CRUSHER (horizontal, pattern string)
function buildCrusher(kit, part) {
  const F = D(kit); const g = kit.group(); const W = clamp(num(part?.props?.width, 3), 1.5, 8), H = clamp(num(part?.props?.height, 3), 1.5, 6);
  const housing = F.panel(0.6, H + 0.4, W + 0.4, 'stoneDark', 0.05); housing.position.set(-0.3, 0, 0); housing.name = 'housing'; g.add(housing);
  const face = F.panel(0.9, H, W, 'stone', 0.06); face.position.set(0.45, 0, 0); g.add(face);
  const gl = glyph(kit, 'eye', Math.min(W, H) * 0.7, 'lapis'); gl.rotation.y = Math.PI / 2; gl.position.set(0.92, H * 0.15, 0); g.add(gl);
  const lamp = cylC(kit, 0.18, 0.18, 0.06, F.g('glow', 0.2), 12); lamp.rotation.z = Math.PI / 2; lamp.position.set(0.93, H * 0.82, 0); lamp.name = 'lamp'; g.add(lamp);
  return g;
}
// the entity IS the slab (its collider moves with it, so its top carries riders); the housing stays put in the wall
export class GlyphCrusher extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.5 }); const pp = this.props;
    this.W = clamp(num(pp.width, 3), 1.5, 8); this.H = clamp(num(pp.height, 3), 1.5, 6); this.reach = clamp(num(pp.reach, 4), 1, 12); this.slotS = Math.max(0.3, num(pp.slot, 0.8));
    this.pat = String(pp.pattern ?? 'X..X.XX.').toUpperCase().replace(/[^X.]/g, '') || 'X..';
    this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.unkillable = true; this.ext = 0; this.lampMat = null;
    this.lamp = this.object3D.getObjectByName('lamp'); this.lamp?.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); this.lampMat = o.material; } });
  }
  init() { // move the housing out of the moving object into the world, where the part was placed
    const h = this.object3D.getObjectByName('housing'); if (!h) return; this.object3D.remove(h); const [wx, wz] = LOCAL(this.homeYaw, -0.3, 0);
    h.position.set(this.home.x + wx, this.home.y, this.home.z + wz); h.rotation.y = this.homeYaw; h.scale.setScalar(this.sc || 1);
    if (this.gravityFrame) { h.position.applyQuaternion(this.gravityFrame.q); h.quaternion.premultiply(this.gravityFrame.q); }
    this.housing = this.addFx(h);
  }
  onActiveChange(on) { if (this.housing) this.housing.visible = on; }
  onRespawnHide() { this.onActiveChange(false); }
  onRevive() { this.onActiveChange(true); }
  cycleLen() { return this.period(this.pat.length * this.slotS, this.pat.length); }
  clockStep(T, dt) {
    const P = this._cycleLen, n = this.pat.length, sl = P / n, c = mod(T, P), i = Math.floor(c / sl), ci = c - i * sl;
    const slam = this.pat[i] === 'X', nxt = this.pat[(i + 1) % n] === 'X';
    let e = 0; if (slam) { const out = Math.min(0.12, sl * 0.2), hold = sl * 0.35; e = ci < out ? smooth(ci / out) : ci < out + hold ? 1 : 1 - smooth(Math.min(1, (ci - out - hold) / Math.max(0.05, sl - out - hold))); }
    const [wx, wz] = LOCAL(this.homeYaw, e * this.reach, 0);
    this.place(this.home.x + wx, this.home.y, this.home.z + wz, this.homeYaw, dt, { turnRate: Infinity });
    const warnW = nxt && ci > sl - this.warnT ? (ci - (sl - this.warnT)) / Math.max(0.01, this.warnT) : 0;
    if (this.lampMat) this.lampMat.emissiveIntensity = 0.2 + 1.4 * Math.max(warnW, slam && e > 0 ? 1 : 0);
    if (e > 0.9 && this.ext <= 0.9) { this.sfx('pound', { pitch: 0.75, volume: 0.6 }); this.fx('dust', this.slabWorld(0.9, 0.2), { count: 8, speed: 3 }); }
    if (e > this.ext) this.crushCheck();
    this.ext = e;
  }
  slabWorld(lx, ly) { const [wx, wz] = LOCAL(this.homeYaw, lx, 0); return new THREE.Vector3(this.pos.x + wx, this.pos.y + ly, this.pos.z + wz); }
  crushCheck() { // the advancing face (local x 0.9 ahead of the entity) sweeps the hero
    const p = this.ctx.player;
    if (!p?.pos || p.dead || p.grounded && p.groundCollider?.owner === this) return;
    const face = { pos: this.pos, yaw: this.homeYaw + Math.PI / 2 };
    const dir = fwd(face.yaw, v1);
    const travel = Math.max(0, v2.subVectors(this.pos, this.prevPos).dot(dir));
    // Sweep the carved face between substeps. A short slot and a long
    // stroke can otherwise pass completely through a person or kart.
    if (strikeBox(face, p, this.W / 2, .9 - travel, .9, 0, this.H - .1)) {
      this.hurtPlayer(1, 2.4, v2.copy(p.pos).sub(dir));
    }
  }
}

// =============================================================== 4. SUN DISC SENTRY (rotating light cone)
function buildSentry(kit) {
  const F = D(kit); const r = makeRig(kit, 3), I = r.inner;
  I.add(F.panel(1.6, 0.6, 1.6, 'stoneDark', 0.06));
  const body = new THREE.Group(); body.name = 'turn'; I.add(body);
  body.add(at(cylC(kit, 0.5, 0.62, 1.8, F.m('stone'), 12), 0, 1.5, 0));
  const head = at(jackalLike(kit, F), 0, 2.4, 0); body.add(head);
  const disc = sunDisc(kit, 0.42); disc.position.set(0, 2.55, 0.45); disc.name = 'disc'; body.add(disc);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24, 1, true), kit.glow ? kit.glow(BEAM_COLORS.gold, { opacity: 0.16 }) : new THREE.MeshBasicMaterial({ color: BEAM_COLORS.gold, transparent: true, opacity: 0.16 }));
  cone.geometry.translate(0, -0.5, 0); cone.geometry.rotateX(-Math.PI / 2); cone.name = 'cone'; cone.position.set(0, 2.55, 0.5); cone.castShadow = false; body.add(cone);
  Object.assign(r, { body, cone, disc }); return r.root;
}
function jackalLike(kit, F) { const g = kit.group(); g.add(sc(ball(kit, 0.42, F.m('obsidian')), 1, 0.9, 1.1)); for (const sx of [-1, 1]) g.add(at(coneC(kit, 0.12, 0.45, F.m('obsidian'), 6), sx * 0.22, 0.48, -0.05)); g.add(at(sc(ball(kit, 0.2, F.m('obsidian')), 0.8, 0.7, 1.3), 0, -0.1, 0.4)); for (const sx of [-1, 1]) g.add(at(sc(ball(kit, 0.06, F.g('glow', 1)), 1, 1, 0.5), sx * 0.16, 0.08, 0.35)); return g; }
export class SunDiscSentry extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.8, height: 3 }); const pp = this.props;
    this.mode = pp.sweep === 'spin' ? 'spin' : 'sweep'; this.arc = clamp(num(pp.arc, 120), 10, 360) * Math.PI / 180; this.periodS = Math.max(1, num(pp.period, 6)); this.range = clamp(num(pp.range, 10), 3, 30); this.half = clamp(num(pp.cone, 18), 5, 45) * Math.PI / 180;
    this.onSee = pp.onSee === 'burn' ? 'burn' : 'alarm'; this.channel = typeof pp.channel === 'string' ? pp.channel : 'A';
    this.unkillable = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.seenT = 0; this.alarmT = 0;
    const r = this.rig; this.turn = r.body; this.cone = r.cone; if (this.cone) { this.cone.material = this.cone.material.clone(); this.cone.scale.set(Math.tan(this.half) * this.range, Math.tan(this.half) * this.range, this.range); }
  }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    const P = this._cycleLen; const a = this.mode === 'spin' ? TAU * T / P : Math.sin(TAU * T / P) * this.arc / 2;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    if (this.turn) this.turn.rotation.y = a; this.look = this.homeYaw + a;
    if (this.alarmT > 0) { this.alarmT -= dt; if (this.alarmT <= 0 && this.channel) setSig(this.ctx, this.channel, false); }
    const p = this.ctx.player; if (!p?.pos || p.dead || p.unseen || this.ctx.stealth?.obscured?.()) { this.seenT = 0; return; }
    const eye = v1.set(this.home.x, this.home.y + 2.55, this.home.z); const to = v2.set(p.pos.x - eye.x, p.pos.y + 0.9 - eye.y, p.pos.z - eye.z); const d = to.length();
    let seen = false;
    if (d < this.range && d > 0.3) { to.divideScalar(d); const fx = Math.sin(this.look), fz = Math.cos(this.look); const cosA = to.x * fx + to.z * fz; if (cosA > Math.cos(this.half)) { let hit = null; try { hit = this.ctx.world?.raycast?.(eye, to, d - 0.4, MASK.SOLID, { ignore: this }); } catch (e) {} seen = !hit; } }
    if (seen) { this.seenT += dt; if (this.seenT > 0.15) this.spotted(p); } else this.seenT = 0;
  }
  spotted(p) {
    if (this.onSee === 'burn') { if (this.hurtPlayer(1, 0.8)) this.fx('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 6, color: BEAM_COLORS.gold }); return; }
    if (this.alarmT <= 0) { this.sfx('alarm', { volume: 0.6 }); this.fx('sparkle', this.center(), { count: 8, color: 0xff5a4a }); try { this.ctx.rules?.fire?.('seen', { entity: this, by: this }); } catch (e) {} }
    this.alarmT = 2; if (this.channel) setSig(this.ctx, this.channel, true);
  }
  animate(dt) { if (this.rig.disc) this.rig.disc.rotation.z += dt * 2; if (this.cone) this.cone.material.opacity = this.alarmT > 0 ? 0.3 : 0.16; }
}

// =============================================================== 5. SAND FIN (loop under the sand, bites at nodes)
function buildFin(kit) {
  const F = D(kit); const r = makeRig(kit, 0.9), I = r.inner;
  const body = new THREE.Group(); body.name = 'body'; I.add(body);
  body.add(at(sc(ball(kit, 0.55, F.m('sandDark')), 0.9, 0.7, 1.6), 0, 0.4, 0));
  body.add(at(sc(coneC(kit, 0.32, 0.9, F.m('stoneDark'), 6), 0.35, 1, 1), 0, 1.0, -0.1, -0.25, 0, 0));
  const jaw = new THREE.Group(); jaw.position.set(0, 0.45, 0.75); body.add(jaw);
  for (let i = 0; i < 5; i++) jaw.add(at(coneC(kit, 0.05, 0.14, 0xfff6e0, 4), -0.2 + i * 0.1, 0.12, 0, Math.PI, 0, 0));
  const eyes = at(bigEyes(kit, 0.07, 0.16, { pupil: 0x401010 }), 0, 0.6, 0.72); body.add(eyes);
  const ring = decal(kit, new THREE.RingGeometry(0.7, 0.95, 24).rotateX(-Math.PI / 2), C.sandDark, 0.5); ring.name = 'ring'; ring.position.y = 0.03; I.add(ring);
  Object.assign(r, { body, eyes, jaw }); return r.root;
}
export class SandFin extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9 }); const pp = this.props; this.R = clamp(num(pp.radius, 4), 1, 20); this.periodS = Math.max(1.5, num(pp.period, 6)); this.nodes = clamp(Math.round(num(pp.bites, 2)), 1, 8); this.dir = pp.dir === 'cw' ? -1 : 1; this.up = 0; this.markers = []; }
  init() { for (let i = 0; i < this.nodes; i++) { const a = (i / this.nodes) * TAU; try { const m = decal(this.ctx.kit, new THREE.CircleGeometry(0.9, 20).rotateX(-Math.PI / 2), 0x8a4a2a, 0.3); const x = this.home.x + Math.sin(this.homeYaw + a) * this.R, z = this.home.z + Math.cos(this.homeYaw + a) * this.R; m.position.set(x, (this.groundY(x, z, this.home.y) ?? this.home.y) + 0.03, z); this.addFx(m); this.markers.push(m); } catch (e) {} } }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    const P = this._cycleLen, u = mod(T / P, 1), a = this.dir * u * TAU;
    const x = this.home.x + Math.sin(this.homeYaw + a) * this.R, z = this.home.z + Math.cos(this.homeYaw + a) * this.R;
    const y = this.groundY(x, z, this.home.y) ?? this.home.y;
    // nearest bite node (fraction of the loop) -> surfacing profile
    const seg = 1 / this.nodes, dn = Math.abs(mod(u + seg / 2, seg) - seg / 2) * P; // seconds from the nearest node
    const warnS = this.warnT + 0.3; let up = 0;
    if (dn < 0.45) up = 1; else if (dn < 0.45 + warnS) up = 0.25 * (1 - (dn - 0.45) / warnS);
    const tyaw = this.homeYaw + a + this.dir * Math.PI / 2;
    this.place(x, y - (1 - up) * 0.75, z, tyaw, dt, { turnRate: Infinity });
    if (up >= 1 && this.up < 1) { this.sfx('chomp', { pitch: 0.8 }); this.fx('debris', this.pos.clone().setY(y + 0.4), { count: 10, color: C.sand }); this.poke(0.6); }
    this.up = up; this.noContact = up < 1; this.stompable = up >= 1; this.telegraph(up > 0 && up < 1 ? up * 4 : 0);
    if ((this._dust = (this._dust || 0) - dt) <= 0 && up < 1) { this._dust = 0.12; this.fx('dust', this.pos.clone().setY(y + 0.1), { count: 1, color: C.sand, speed: 1 }); }
  }
  onTouch() { if (this.up >= 1) this.hurtPlayer(1, 1.4); }
  animate(dt) { const r = this.rig; if (r.jaw) r.jaw.rotation.x = this.up >= 1 ? 0.4 + Math.sin(this.t * 18) * 0.3 : 0; if (r.eyes) r.eyes.visible = this.up >= 1; this.eyeAnim(r.eyes); }
}

// =============================================================== 6. CANOPIC JUMPER (hops station to station, one tone each)
function buildJumper(kit) { const r = makeRig(kit, 1), I = r.inner; const j = canopic(kit, 0.42, 'jackal'); j.name = 'jar'; I.add(j); const key = sunKey(kit); key.position.set(0, 0.5, -0.3); I.add(key); const eyes = at(bigEyes(kit, 0.06, 0.1), 0, 0.62, 0.3); I.add(eyes); Object.assign(r, { jar: j, eyes, key }); return r.root; }
const TONES = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2];
export class CanopicJumper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.9, bounce: 4 }); const pp = this.props; this.hopS = Math.max(0.3, num(pp.hop, 0.6)); this.restS = Math.max(0.1, num(pp.rest, 0.6)); this.arcH = clamp(num(pp.height, 1.8), 0.3, 8); this.order = String(pp.order ?? '').split(/[ ,]+/).map((x) => parseInt(x, 10) - 1).filter((x) => x >= 0); this.unkillable = true; this.diveable = false; }
  init() {
    const path = routePath(this.ctx, { ...this.part, props: rp({ shape: 'circle', radius: 3, ...this.props }) }, this.home, this.homeYaw); const n = clamp(Math.round(num(this.props.stations, 4)), 2, 8);
    const st = []; for (let i = 0; i < n; i++) { const p = path.at(path.closed ? (i / n) * path.length : (i / (n - 1)) * path.length, v1); const g = this.groundY(p.x, p.z, p.y + 3, 1, 12); st.push(new THREE.Vector3(p.x, g ?? p.y, p.z)); }
    const ord = this.order.filter((k) => k < n); this.seq = ord.length >= 2 ? ord : st.map((_, i) => i); this.st = st;
  }
  cycleLen() { return this.period((this.hopS + this.restS) * (this.seq?.length || 4)); }
  clockStep(T, dt) {
    const n = this.seq.length, P = this._cycleLen, one = P / n, c = mod(T, P), k = Math.floor(c / one), ci = c - k * one, rest = one * this.restS / (this.hopS + this.restS);
    const a = this.st[this.seq[k]], b = this.st[this.seq[(k + 1) % n]];
    let x = a.x, y = a.y, z = a.z, air = false;
    if (ci > rest) { const f = (ci - rest) / (one - rest); x = a.x + (b.x - a.x) * f; z = a.z + (b.z - a.z) * f; y = a.y + (b.y - a.y) * f + this.arcH * 4 * f * (1 - f); air = true; }
    this.place(x, y, z, yawOf(b.x - a.x, b.z - a.z), dt, { turnRate: 14, air });
    if (!air && this._air) { this.sfx('blip', { pitch: TONES[this.seq[k] % TONES.length], volume: 0.5 }); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.05), { size: 1, color: C.turq }); this.poke(-0.8); }
    this._air = air; this.telegraph(!air && ci > rest - this.warnT ? (ci - (rest - this.warnT)) / Math.max(0.01, this.warnT) : 0);
  }
  onStomp() { this.springStomp(this.bounceH); }
  animate(dt) { const r = this.rig; if (r.jar) r.jar.rotation.z = this._air ? 0 : Math.sin(this.t * 30) * 0.02; this.eyeAnim(r.eyes); }
}

// =============================================================== 7. MUMMY WRAP LINE (shoots a bandage tightrope across a gap)
function buildMummy(kit) { const F = D(kit); const r = makeRig(kit, 1.6), I = r.inner; const w = wrapBody(kit, 1.5); I.add(w.g); const arm = new THREE.Group(); arm.name = 'arm'; arm.position.set(0.3, 1.05, 0.15); I.add(arm); arm.add(at(cylC(kit, 0.09, 0.08, 0.6, F.m('linen'), 8), 0, 0, 0.3, Math.PI / 2, 0, 0)); const eyes = at(bigEyes(kit, 0.06, 0.1, { pupil: 0xff5a4a }), 0, 1.3, 0.3); I.add(eyes); const key = sunKey(kit); key.position.set(0, 1.0, -0.3); I.add(key); Object.assign(r, { arm, eyes, key }); return r.root; }
export class MummyWrapLine extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6 }); const pp = this.props; this.L = clamp(num(pp.length, 8), 2, 24); this.holdS = Math.max(0.3, num(pp.hold, 2.5)); this.waitS = Math.max(0.3, num(pp.wait, 1.5)); this.ext = 0; this.span = null; }
  init() { this.span = spawn(this.ctx, 'dune_wrap_span', { pos: [this.home.x, this.home.y, this.home.z], yawRad: this.homeYaw, props: { length: this.L } }); if (this.span) this.span.owner = this; }
  cycleLen() { return this.period(this.waitS + 0.5 + this.holdS + 0.8); }
  clockStep(T, dt) {
    const c = mod(T, this._cycleLen), W = this.waitS, O = 0.5, H = this.holdS;
    let e = 0; if (c < W) e = 0; else if (c < W + O) e = smooth((c - W) / O); else if (c < W + O + H) e = 1; else e = 1 - smooth(Math.min(1, (c - W - O - H) / 0.8));
    this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    this.telegraph(c < W && c > W - this.warnT ? (c - (W - this.warnT)) / Math.max(0.01, this.warnT) : 0);
    if (e > 0.98 && this.ext <= 0.98) this.sfx('whoosh', { pitch: 1.3 });
    this.ext = e; this.span?.setExtent?.(e);
  }
  onDeath() { this.span?.setExtent?.(0); }
  animate(dt) { const r = this.rig; if (r.arm) r.arm.rotation.x = -0.3 - this.ext * 0.4 + (this._tw ? -0.4 : 0); this.eyeAnim(r.eyes); }
}
// the bandage itself (hidden part): 8 collider segments that switch on as the wrap reaches them
const SPAN_N = 8;
class WrapSpan extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = clamp(num(part.props?.length, 8), 2, 24); this.e = -1; this.want = 0; this.band = this.object3D.getObjectByName('band'); }
  step() { if (Math.abs(this.want - this.e) > 1e-3) this.apply(this.want); }
  setExtent(e) { this.want = e; this.apply(e); }
  apply(e) {
    if (this.band) { this.band.scale.z = Math.max(0.001, e); this.band.visible = e > 0.01; }
    if (!this.colliders?.length) return; this.e = e;
    for (let i = 0; i < SPAN_N; i++) this.setColEnabled(i, e * SPAN_N >= i + 1 - 0.05);
  }
}
export const wrapSpan = mech('dune_wrap_span', 'Wrap Tightrope', 'Bandage span of a Mummy Wrap Line (spawned by it)', [0.5, 0.2, 8], { hidden: true, category: 'enemies' },
  (part, kit) => { const F = D(kit); const L = clamp(num(part.props?.length, 8), 2, 24); const g = kit.group(); const band = new THREE.Group(); band.name = 'band'; g.add(band); const strip = kit.box(0.45, 0.1, L, F.m('linen')); strip.position.set(0, 1.0, L / 2 + 0.4); band.add(strip); for (let i = 0; i < Math.round(L / 0.8); i++) { const s = kit.box(0.48, 0.12, 0.08, F.m('sandDark')); s.position.set(0, 1.0, 0.6 + i * 0.8); band.add(s); } return g; },
  (part) => { const L = clamp(num(part.props?.length, 8), 2, 24); const out = []; for (let i = 0; i < SPAN_N; i++) out.push(boxCol(0.5, 0.15, L / SPAN_N, [0, 0.95, 0.4 + (i + 0.5) * L / SPAN_N])); return out; }, WrapSpan);

// =============================================================== 8. HOURGLASS GUARDIAN (walks while the sand runs, statue while it flips)
function buildGuardian(kit) {
  const F = D(kit); const r = makeRig(kit, 1.7), I = r.inner;
  I.add(F.panel(0.9, 0.3, 0.9, 'stoneDark', 0.05));
  const glassG = new THREE.Group(); glassG.name = 'glass'; glassG.position.y = 0.95; I.add(glassG);
  for (const sy of [-1, 1]) glassG.add(at(sc(coneC(kit, 0.42, 0.6, kit.mat(0xcfefff, { transparent: true, opacity: 0.45 }), 14), 1, 1, 1), 0, sy * 0.3, 0, sy > 0 ? Math.PI : 0, 0, 0));
  const top = at(sc(coneC(kit, 0.34, 0.45, F.m('sand'), 12), 1, 1, 1), 0, 0.33, 0, Math.PI, 0, 0); top.name = 'sandTop'; glassG.add(top);
  const bot = at(coneC(kit, 0.34, 0.45, F.m('sand'), 12), 0, -0.36, 0); bot.name = 'sandBot'; glassG.add(bot);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) I.add(at(cylC(kit, 0.04, 0.04, 1.3, F.m('gold'), 6), sx * 0.38, 0.95, sz * 0.38));
  const cap = F.panel(0.95, 0.12, 0.95, 'gold', 0.03); cap.position.y = 1.6; I.add(cap);
  const eyes = at(bigEyes(kit, 0.08, 0.14), 0, 1.25, 0.42); I.add(eyes);
  const key = sunKey(kit); key.position.set(0, 1.3, -0.45); I.add(key);
  Object.assign(r, { glassG, top, bot, eyes, key }); return r.root;
}
export class HourglassGuardian extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.7 }); const pp = this.props; this.range = clamp(num(pp.range, 6), 0.5, 40); this.speed = Math.max(0.3, num(pp.speed, 2)); this.runS = Math.max(0.5, num(pp.run, 3)); this.flipS = Math.max(0.5, num(pp.flip, 2)); this.stompable = false; this.frozen = false; }
  init() { const f = fwd(this.homeYaw, v1); this.L = Math.max(0.25, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: 0.4 })); }
  cycleLen() { return this.period(this.runS + this.flipS); }
  clockStep(T, dt) {
    const P = this._cycleLen, n = Math.floor(T / P), c = mod(T, P), run = this.runS / (this.runS + this.flipS) * P;
    // walk distance: full cycles of running so far + this one's running part, ping-ponged along the line
    const walked = (n * run + Math.min(c, run)) * this.speed, s = pingpong(walked, this.L), dir = mod(walked, 2 * this.L) <= this.L ? 1 : -1;
    const fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw), x = this.home.x + fx * s, z = this.home.z + fz * s;
    const frozen = c >= run;
    this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, dir > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: frozen ? 0 : 10 });
    if (frozen !== this.frozen) { this.frozen = frozen; this.sfx(frozen ? 'stomp' : 'switch', { pitch: frozen ? 0.6 : 1.2, volume: 0.4 }); this.poke(frozen ? -0.5 : 0.4); }
    this.flipK = frozen ? (c - run) / (P - run) : 0; this.sandK = frozen ? 1 : c / run;
    this.telegraph(!frozen && c > run - this.warnT ? (c - (run - this.warnT)) / Math.max(0.01, this.warnT) : 0);
    this.noContact = frozen;
  }
  onStomp() { if (!this.frozen) this.hurtPlayer(1, 1.2); }
  onTouch() { if (!this.frozen) this.hurtPlayer(1, 1.2); }
  animate(dt) {
    const r = this.rig; if (r.glassG) r.glassG.rotation.z = this.frozen ? smooth(this.flipK) * Math.PI : 0;
    if (r.top && r.bot) { const k = this.sandK ?? 0; r.top.scale.setScalar(Math.max(0.05, 1 - k)); r.bot.scale.setScalar(Math.max(0.05, k)); }
    if (r.key) r.key.rotation.z += this.frozen ? 0 : dt * 5; if (r.eyes) r.eyes.scale.y = this.frozen ? 0.15 : 1; this.eyeAnim(r.eyes);
  }
}

// =============================================================== 9. MIRROR BEETLE (paces; its shell turns beams 90 degrees)
function buildMirrorBeetle(kit) {
  const F = D(kit); const r = makeRig(kit, 0.6), I = r.inner;
  const sb = scarabBody(kit, 0.5); I.add(sb);
  const mirror = new THREE.Group(); mirror.name = 'mirror'; mirror.position.set(0, 0.55, -0.05); I.add(mirror);
  const plate = kit.box(0.04, 0.42, 0.55, kit.mat(0xe8f4ff, { emissive: 0x9fd8ff, emissiveIntensity: 0.3, metalness: 0.6, roughness: 0.15 })); plate.rotation.y = Math.PI / 4; mirror.add(plate);
  mirror.add(at(cylC(kit, 0.03, 0.03, 0.2, F.m('gold'), 6), 0, -0.2, 0));
  const eyes = at(bigEyes(kit, 0.05, 0.07), 0, 0.3, 0.26); I.add(eyes); const key = sunKey(kit); key.position.set(0, 0.35, -0.28); I.add(key);
  Object.assign(r, { mirror, eyes, key }); return r.root;
}
export class MirrorBeetle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.6 }); const pp = this.props; this.range = clamp(num(pp.range, 4), 0.5, 30); this.speed = Math.max(0.2, num(pp.speed, 1.2)); this.pause = Math.max(0, num(pp.pause, 0.8)); this.turnDir = pp.turn === 'right' ? -1 : 1; }
  init() { const f = fwd(this.homeYaw, v1); this.L = Math.max(0.25, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: 0.3 })); this.tl = buildTimeline([0, this.L], this.L, { speed: this.speed, endWait: this.pause }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw);
    const x = this.home.x + fx * r.s, z = this.home.z + fz * r.s;
    this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, this.homeYaw, dt, { turnRate: Infinity }); // walks backwards on the way home: the mirror keeps its angle
  }
  // beams.js: hitting the beetle -> the light leaves sideways (90 degrees, the mirror's side) instead of burning it
  onBeam(b, ctx) { markBeam(this, ctx); this._lit = 0.2; const yaw = this.homeYaw + this.turnDir * Math.PI / 2; const d = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); this._out = { o: this.center().addScaledVector(d, 0.6), d, color: b.color, power: b.power }; }
  animate(dt) { const r = this.rig; if (this._lit > 0) { this._lit -= dt; this.glow = 0.5; } if (r.key) r.key.rotation.z += dt * 3; this.eyeAnim(r.eyes); this.relay(dt); }
  relay(dt) { // re-emit the turned beam from the shell while lit (drawn + traced by a tiny local emitter)
    if (!(this._lit > 0) || !this._out) { this._draw?.hide?.(); return; }
    if ((this._racc = (this._racc || 0) + dt) < 1 / 30) return; this._racc = 0;
    if (!this._draw) this._draw = new BeamDraw(this.ctx); const o = this._out; this._draw.begin(); try { traceBeams(this.ctx, this, o.o, o.d, o.color, o.power, this._draw, { foes: true }); } catch (e) {} this._draw.end();
  }
  dispose() { this._draw?.dispose?.(); super.dispose?.(); }
}

// =============================================================== 10. DUST DEVIL (a twister on a route: lifts and flings)
function buildDevil(kit) {
  const r = makeRig(kit, 2.6), I = r.inner; const spin = new THREE.Group(); spin.name = 'twist'; I.add(spin);
  for (let i = 0; i < 6; i++) { const t = torusC(kit, 0.25 + i * 0.14, 0.06 + i * 0.01, kit.mat(C.sand, { transparent: true, opacity: 0.55 }), undefined, 16); t.rotation.x = Math.PI / 2; t.position.set(Math.sin(i) * 0.06, 0.2 + i * 0.42, 0); spin.add(t); }
  for (let i = 0; i < 8; i++) { const p = sc(ball(kit, 0.07, C.sandDark), 1, 1, 1); const a = i * 0.8; p.position.set(Math.cos(a) * (0.3 + i * 0.1), 0.3 + i * 0.3, Math.sin(a) * (0.3 + i * 0.1)); spin.add(p); }
  Object.assign(r, { spin }); return r.root;
}
export class DustDevil extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 2.6 }); const pp = this.props; this.speed = Math.max(0.3, num(pp.speed, 3)); this.lift = clamp(num(pp.lift, 3), 1, 12); this.fling = clamp(num(pp.fling, 8), 0, 20); this.unkillable = true; this.stompable = false; this.noContact = true; this.contactDamage = 0; this.diveable = false; this.cool = 0; }
  init() { this.path = routePath(this.ctx, { ...this.part, props: rp(this.props) }, this.home, this.homeYaw); this.L = Math.max(0.01, this.path.length); }
  cycleLen() { return this.path.closed ? this.L / this.speed : 2 * this.L / this.speed; }
  clockStep(T, dt) {
    const u = this.speed * T, m = this.path.closed ? mod(u, this.L) : pingpong(u, this.L), dir = this.path.closed || mod(u, 2 * this.L) <= this.L ? 1 : -1;
    const p = this.path.at(m, v1), t = this.path.tangentAt(m, v2); const y = this.groundY(p.x, p.z, p.y) ?? p.y;
    this.travel = v3.set(t.x * dir, 0, t.z * dir).normalize();
    this.place(p.x, y, p.z, this.yaw, dt, { turnRate: 0 });
    if (this.cool > 0) this.cool -= dt;
    const pl = this.ctx.player; if (!pl?.pos || pl.dead || this.cool > 0) return;
    const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z; if (dx * dx + dz * dz < 0.95 * 0.95 && pl.pos.y > this.pos.y - 0.4 && pl.pos.y < this.pos.y + 2.4) {
      this.cool = 0.9; const vy = Math.sqrt(2 * 30 * this.lift);
      try { if (pl.launch) pl.launch(new THREE.Vector3(this.travel.x * this.fling, vy, this.travel.z * this.fling), { lockMs: 250 }); else pl.bounce?.(vy); } catch (e) {}
      this.sfx('whoosh', { pitch: 0.7 }); this.fx('dust', this.center(), { count: 14, speed: 5, color: C.sand }); try { this.ctx.events?.emit?.('enemyBounced', { entity: this }); } catch (e) {}
    }
    if ((this._d = (this._d || 0) - dt) <= 0) { this._d = 0.1; this.fx('dust', this.pos.clone().setY(y + 0.1), { count: 1, color: C.sand, speed: 1.5 }); }
  }
  animate(dt) { if (this.rig.spin) this.rig.spin.rotation.y += dt * 9; }
}

// =============================================================== 11. OBELISK SHADOW HAND (a sweeping gnomon shadow)
function buildObelisk(kit, part) {
  const F = D(kit); const g = kit.group(); const H = clamp(num(part?.props?.height, 6), 3, 14), L = clamp(num(part?.props?.reach, 9), 3, 24);
  g.add(F.panel(1.8, 0.4, 1.8, 'stoneDark', 0.05));
  const shaft = kit.box(0.9, H - 0.9, 0.9, F.m('stone')); shaft.geometry.translate(0, (H - 0.9) / 2 + 0.4, 0); g.add(shaft);
  g.add(at(coneC(kit, 0.65, 0.9, F.m('gold'), 4), 0, H - 0.05, 0, 0, Math.PI / 4, 0));
  for (let i = 0; i < 3; i++) { const gl = glyph(kit, ['sun', 'eye', 'moon'][i], 0.55, 'lapis'); gl.position.set(0, 1.2 + i * 1.2, 0.46); g.add(gl); }
  const sh = new THREE.Group(); sh.name = 'shadow'; g.add(sh);
  const wedge = new THREE.Shape(); wedge.moveTo(-0.55, 0); wedge.lineTo(-0.25, L); wedge.lineTo(0.25, L); wedge.lineTo(0.55, 0); wedge.closePath();
  const wg = new THREE.ShapeGeometry(wedge); wg.rotateX(Math.PI / 2); wg.translate(0, 0.04, 0);
  const wm = new THREE.Mesh(wg, kit.mat(0x2a1a3a, { transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })); wm.renderOrder = 2; wm.name = 'wedge'; sh.add(wm);
  return g;
}
export class ObeliskShadowHand extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 3 }); const pp = this.props; this.periodS = Math.max(2, num(pp.period, 12)); this.reach = clamp(num(pp.reach, 9), 3, 24); this.effect = pp.effect === 'hide' ? 'hide' : 'chill'; this.dir = pp.dir === 'ccw' ? 1 : -1; this.unkillable = true; this.stompable = false; this.noContact = true; this.contactDamage = 0; this.inT = 0; this.sh = this.object3D.getObjectByName('shadow'); }
  cycleLen() { return this.period(this.periodS, 16); }
  clearShadow() { this.ctx.stealth?.setShadow?.(this, false); this.inT = 0; }
  onActiveChange(on) { if (!on) this.clearShadow(); }
  die(style, hit) { this.clearShadow(); super.die(style, hit); }
  dispose() { this.clearShadow(); this.ribbon?.geometry.dispose(); super.dispose(); }
  // A tangent-plane shadow floats above the far side of a curved surface.
  // Use the same transported centreline for the taper and the contact test.
  curvedShadow(yaw, feet) {
    const path = beamPath(this, yaw, .04, this.reach), n = path.length;
    if (!this.ribbon || this.ribbon.geometry.attributes.position.count !== 2 * n) {
      if (this.ribbon) { this.sh.remove(this.ribbon); this.ribbon.geometry.dispose(); }
      const geo = new THREE.BufferGeometry(), index = [];
      for (let i = 0; i < 2 * (n - 1); i += 2) index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
      geo.setIndex(index); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * n), 3));
      this.ribbon = new THREE.Mesh(geo, this.sh.getObjectByName('wedge').material);
      this.ribbon.renderOrder = 2; this.sh.add(this.ribbon);
    }
    this.ribbon.visible = n > 1; if (n < 2) return false;
    const geo = this.ribbon.geometry, attr = geo.attributes.position;
    const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = new THREE.Vector3(0, 1, 0);
    const edge = new THREE.Vector3(), v = new THREE.Vector3();
    let best = Infinity, along = 0, across = 0, high = 0;
    for (let i = 0; i < n; i++) {
      const a = path[i], b = path[i + 1];
      if (b) edge.subVectors(b, a);
      side.projectOnPlane(edge).normalize();
      const width = .55 - .3 * i / 20;
      for (let j = 0; j <= 1; j++) {
        v.subVectors(a, this.pos).addScaledVector(side, j ? width : -width).applyAxisAngle(up, -this.homeYaw);
        attr.setXYZ(2 * i + j, v.x, v.y, v.z);
      }
      if (!feet || !b) continue;
      v.subVectors(feet, a);
      const t = clamp(v.dot(edge) / Math.max(1e-8, edge.lengthSq()), 0, 1);
      v.addScaledVector(edge, -t);
      if (v.lengthSq() < best) {
        best = v.lengthSq(); along = (i + t) / 20; across = Math.abs(v.dot(side)); high = Math.sqrt(Math.max(0, best - across ** 2));
      }
    }
    attr.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    return along * this.reach > .6 && along < (n - 1) / 20 && across < .8 - .3 * along && high < 1.2;
  }
  clockStep(T, dt) {
    const a = this.dir * TAU * T / this._cycleLen; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const p = this.ctx.player, feet = p && !p.dead && (kartOf(p) || p).pos, yaw = this.homeYaw + a;
    const curved = !!this.gravityFrame?.orbit && !!this.sh;
    if (this.sh) { this.sh.rotation.y = curved ? 0 : a; this.sh.getObjectByName('wedge').visible = !curved; }
    if (this.ribbon) this.ribbon.visible = curved;
    let inside = false;
    if (curved) inside = this.curvedShadow(yaw, feet);
    else if (feet) {
      const dx = feet.x - this.home.x, dz = feet.z - this.home.z;
      const along = dx * Math.sin(yaw) + dz * Math.cos(yaw), side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      inside = along > .6 && along < this.reach && Math.abs(side) < .8 - .3 * along / this.reach && Math.abs(feet.y - this.home.y) < 1.2;
    }
    if (this.effect === 'hide') { this.ctx.stealth?.setShadow?.(this, inside); return; }
    if (inside) { this.inT += dt; if (this.inT > 0.4) { this.inT = 0; if (this.hurtPlayer(1, 0.5)) this.fx('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 6, color: 0xa8c8ff }); } } else this.inT = 0;
  }
}

// =============================================================== 12. SHADE DJINN (light-gated chaser; free roaming)
function buildDjinn(kit) {
  const F = D(kit); const r = makeRig(kit, 1.6), I = r.inner; const body = new THREE.Group(); body.name = 'body'; I.add(body);
  body.add(at(sc(ball(kit, 0.45, kit.mat(0x2a1a4a, { transparent: true, opacity: 0.85, emissive: 0x3a1a6a, emissiveIntensity: 0.4 })), 1, 1.1, 1), 0, 1.0, 0));
  body.add(at(coneC(kit, 0.4, 0.9, kit.mat(0x2a1a4a, { transparent: true, opacity: 0.7 }), 10), 0, 0.35, 0, Math.PI, 0, 0));
  for (const sx of [-1, 1]) body.add(at(sc(ball(kit, 0.16, kit.mat(0x2a1a4a, { transparent: true, opacity: 0.8 })), 1, 0.7, 0.7), sx * 0.55, 1.0, 0.1));
  const eyes = at(bigEyes(kit, 0.08, 0.13, { white: 0xffe08a, pupil: 0x2a0a3a }), 0, 1.12, 0.4); body.add(eyes);
  body.add(at(torusC(kit, 0.2, 0.04, F.m('gold'), undefined, 14), 0, 1.5, 0, Math.PI / 2, 0, 0));
  I.add(alertMark(kit, 2.0)); Object.assign(r, { body, eyes }); r.alert = I.getObjectByName('alert'); return r.root;
}
export class ShadeDjinn extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, gravity: 0 }); this.gravity = 0; this.hp = this.maxHp = Math.max(1, num(this.props.hp, 3)); this.light = 0; this.lightAcc = 0; this.stompable = true; this.contactDamage = 1; this.lit = false; this.hoverY = this.home.y + 0.3; }
  think(dt) {
    this.lightAcc -= dt; if (this.lightAcc <= 0) { this.lightAcc = 0.2; this.light = lightAt(this.ctx, this.center(v1), this); }
    const lit = this.light >= 1; if (lit !== this.lit) { this.lit = lit; this.poke(lit ? -0.6 : 0.5); this.sfx(lit ? 'fizz' : 'whoosh', { pitch: lit ? 1.4 : 0.6, volume: 0.4 }); }
    const d = this.toPlayer(v2); const sp = lit ? 0.8 : 5.2;
    if (d < 16 && d > 0.6) { this.turnToward(yawOf(v2.x, v2.z), lit ? 2 : 7, dt); this.walk(sp); } else this.stopH(dt, 10);
    this.body.vel.y = (this.hoverY + Math.sin(this.t * 2) * 0.2 - this.pos.y) * 3;
    this.stompable = lit; this.contactDamage = lit ? 0 : 1;
  }
  onBeam(b, ctx) { markBeam(this, ctx); this.light = 1.5; this.lit = true; this.onHit({ kind: 'fire', element: 'light', damage: 2 * (b.power || 1), knock: 1, from: ctx.player, dir: b.d?.clone?.() }, ctx); }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    if (!this.lit && hit?.kind !== 'star') { this.sfx('whoosh', { pitch: 1.8, volume: 0.3 }); this.fx('smoke', this.center(), { count: 4, color: 0x2a1a4a }); toast(ctx, 'The Djinn is untouchable in the dark: bring it into the light!'); return false; }
    return super.onHit(hit, ctx);
  }
  onStomp(player, ctx) { if (!this.lit) { this.hurtPlayer(1); return; } return super.onStomp(player, ctx); }
  animate(dt) { const r = this.rig; const k = this.lit ? 0.55 : 1; r.body.scale.setScalar(r.body.scale.x + (k - r.body.scale.x) * Math.min(1, dt * 6)); if (this._op !== this.lit) { this._op = this.lit; this.setOpacity(this.lit ? 0.55 : 1); } this.eyeAnim(r.eyes); }
}

// =============================================================== 13. SAND SCULPTOR (raises sand walls between you and its allies)
function buildSculptor(kit) {
  const F = D(kit); const r = makeRig(kit, 1.3), I = r.inner;
  I.add(at(sc(ball(kit, 0.42, F.m('clay')), 1, 1.15, 1), 0, 0.55, 0));
  I.add(at(sc(ball(kit, 0.3, F.m('linen')), 1, 0.9, 1), 0, 1.05, 0.02));
  const eyes = at(bigEyes(kit, 0.07, 0.1), 0, 1.08, 0.26); I.add(eyes);
  const staff = new THREE.Group(); staff.name = 'staff'; staff.position.set(0.42, 0.7, 0.1); I.add(staff); staff.add(at(cylC(kit, 0.03, 0.03, 1.2, F.m('gold'), 6), 0, 0.2, 0)); staff.add(at(sc(ball(kit, 0.1, F.g('turq', 0.8)), 1, 1, 1), 0, 0.82, 0));
  I.add(alertMark(kit, 1.6)); Object.assign(r, { eyes, staff }); r.alert = I.getObjectByName('alert'); return r.root;
}
export class SandSculptor extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.3 }); this.hp = 1; this.cd = 1; this.walls = []; this.stompable = true; this.contactDamage = 0; }
  think(dt) {
    const d = this.toPlayer(v1); this.cd -= dt;
    if (d < 4) { this.turnToward(yawOf(-v1.x, -v1.z), 6, dt); if (this.body.grounded && this.ledgeAhead(0.6)) this.stopH(dt, 30); else this.walk(2.6); }
    else if (d < 14) { this.turnToPlayer(4, dt); this.stopH(dt, 20); if (this.cd <= 0) { this.cd = num(this.props.every, 4); this.raise(v1); } }
    else this.stopH(dt, 10);
  }
  raise(dir) {
    this.walls = this.walls.filter((w) => w && w.alive !== false && !w._removed); if (this.walls.length >= 3) return;
    const p = this.plr(); if (!p) return; const mx = (this.pos.x + p.pos.x) / 2, mz = (this.pos.z + p.pos.z) / 2; const y = (() => { try { return this.ctx.world?.groundAt?.(mx, mz, this.pos.y + 2, 6)?.y; } catch (e) { return null; } })() ?? this.pos.y;
    const w = spawn(this.ctx, 'dune_sand_wall', { pos: [mx, y, mz], yawRad: yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z), props: { life: 6 } });
    if (w) this.walls.push(w); this.poke(-0.8); this.sfx('stomp', { pitch: 0.7, volume: 0.5 }); this.fx('dust', this.pos, { count: 8, color: C.sand });
  }
  animate(dt) { const r = this.rig; if (r.staff) r.staff.rotation.z = this.cd > 3.5 ? -0.8 : Math.sin(this.t * 3) * 0.15; this.eyeAnim(r.eyes); }
}
class SandWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = Math.max(1, num(part.props?.life, 6)); this.k = 0; this.hpW = 2; this.letsLight = false; }
  step(dt, ctx) {
    this.life -= dt; const want = this.life > 0 ? 1 : 0; this.k += (want - this.k) * Math.min(1, dt * (want ? 6 : 3));
    this.object3D.scale.y = Math.max(0.02, this.k); this.setColEnabled(0, this.k > 0.5);
    if (this.life <= -0.8) { try { ctx.despawn?.(this); } catch (e) {} }
    const p = this.player; if (p && strikeBtn(ctx.input)?.pressed && p.pos.distanceTo(this.pos) < 2.2) this.crumble();
  }
  onHit() { this.crumble(); return true; }
  beamHit() { this.hpW -= 0.05; if (this.hpW <= 0) this.crumble(); return null; } // a beam slowly bakes it to dust
  crumble() { if (this.life <= 0) return; this.life = 0; this.burst('debris', this.pos.clone().setY(this.pos.y + 1), { count: 14, color: C.sand }); this.sfx('break', { pitch: 0.7 }); }
}
export const sandWall = mech('dune_sand_wall', 'Sculpted Sand Wall', 'Sand wall raised by a Sand Sculptor (crumbles when hit or after a few seconds)', [3, 2.2, 0.8], { hidden: true, category: 'contraptions' },
  (part, kit) => { const F = D(kit); const g = kit.group(); const w = kit.box(3, 2.2, 0.8, F.m('sand')); w.geometry.translate(0, 1.1, 0); g.add(w); for (let i = 0; i < 5; i++) { const b = kit.blob ? kit.blob(0.4, F.m('sandDark'), undefined, 1, 0.5, 1) : ball(kit, 0.3, F.m('sandDark')); b.position.set(-1.2 + i * 0.6, 2.15, 0); g.add(b); } return g; },
  () => [boxCol(3, 2.2, 0.8)], SandWall);

// =============================================================== defs
const touchOff = { stompable: false };
// Indestructible clockwork hazards still break to a BLAST (bombs, Sand Bomb, explosive props): the one hit kind that is meant to
// end a hazard. They clang off everything else. (Starshine already ends them in the base class.)
for (const C of [PendulumCenser, GlyphCrusher, SunDiscSentry, CanopicJumper, DustDevil, ObeliskShadowHand]) {
  const base = C.prototype.onHit;
  C.prototype.onHit = function (hit, ctx) { if (this.unkillable && hit?.kind === 'explosion') { this.unkillable = false; this.hp = Math.min(this.hp ?? 1, 1); } return base.call(this, hit, ctx); };
}
export const CLOCKWORK = [
  CW({ id: 'dune_scarab_convoy', label: 'Scarab Convoy', touch: 'PS', size: [1.6, 1.6, 2.4], scaleMode: 'none', tags: ['scarab', 'ball', 'ride', 'platform', 'convoy', 'path'],
    description: 'Dung beetles push big sand balls single file around a route. The balls are rolling platforms you can ride; bigger balls roll slower.',
    props: { ...ROUTE(10), count: CN('Beetles', 3, 1, 10, 1, 'How many beetles in the convoy'), ball: CN('Ball size (m)', 1.4, 0.8, 2.6, 0.1, 'Ball diameter: bigger balls make roomier, slower platforms'), gap: CN('Gap (m)', 4, 1.5, 20, 0.5, 'Distance between one beetle and the next'), speed: CN('Speed (m/s, 0 = by ball size)', 0, 0, 10, 0.1, 'Rolling speed; 0 picks it from the ball size') },
    buildMesh: (part, kit) => { const g = new THREE.Group(); const r = routeLocalPts(rp(part.props || {})); const P = makePath({ pts: r.pts, closed: r.closed }); const n = clamp(Math.round(num(part.props?.count, 3)), 1, 10), gap = Math.max(2, num(part.props?.gap, 4)); for (let i = 0; i < n; i++) { const p = P.at(mod(-i * gap, P.length), {}); const b = buildConvoyBall(kit, part); b.position.set(p.x, p.y, p.z); g.add(b); } return g; },
    create: (part, ctx) => new ScarabConvoy(part, ctx), editorGizmo: (part) => gRoute(part) }),
  CW({ id: 'dune_convoy_ball', label: 'Convoy Beetle', touch: 'PS', size: [1.2, 1.6, 2.2], hidden: true, tags: ['scarab'], description: 'One beetle and its sand ball (spawned by a Scarab Convoy).', props: { ball: CN('Ball size (m)', 1.4, 0.8, 2.6, 0.1, 'Ball diameter') },
    buildMesh: (part, kit) => buildConvoyBall(kit, part), create: (part, ctx) => new ConvoyBall(part, ctx),
    colliders: (part) => { const d = clamp(num(part.props?.ball, 1.4), 0.8, 2.6); return [cylCol(d * 0.42, d * 0.92, [0, 0, 0.35 + d / 2])]; } }),
  CW({ id: 'dune_pendulum_censer', label: 'Pendulum Censer', touch: 'HX', size: [1.2, 5, 1.2], scaleMode: 'none', tags: ['pendulum', 'swing', 'smoke', 'incense', 'gate', 'timing'],
    description: 'A golden incense burner swinging on a chain. Its smoke lingers for a moment where it passed, so the safe gap is AHEAD of the swing, not behind it.',
    props: { length: CN('Chain length (m)', 4, 1.5, 12, 0.25, 'Chain length below the anchor (place the part where the chain hangs from)'), arc: CN('Swing arc (deg)', 70, 10, 170, 5, 'Total swing angle'), period: CN('Period (s)', 3, 0.8, 12, 0.1, 'Seconds for a full there-and-back swing'), trail: CN('Smoke lingers (s)', 1, 0, 3, 0.1, 'How long its harmful smoke trail stays (0 = none)'), frame: CB('Stone frame', true, 'A sandstone gallows carries the chain (off: hang it under your own beam or ceiling)') },
    buildMesh: (part, kit) => { const g = buildCenser(kit); const L = clamp(num(part.props?.length, 4), 1.5, 12); const ch = g.getObjectByName('chain'), pot = g.getObjectByName('pot'); if (ch) { ch.scale.y = L; ch.position.y = -L / 2; } if (pot) pot.position.y = -L;
      // p2_reds (p2_coherence): it hung from a lone 0.5 m block in mid-air. Now a sandstone gallows (lintel + two pillars down to
      // the pot's floor, clear of the swing plane) carries the chain, so it reads as a temple censer on any floor
      if (part.props?.frame !== false) { const F = D(kit), H = L + 1.0; const lin = kit.box(3.6, 0.45, 0.6, F.m('stoneDark')); lin.position.y = -0.1; g.add(lin); for (const sx of [-1, 1]) { const pil = kit.box(0.5, H, 0.5, F.m('stone')); pil.position.set(sx * 1.55, -H + 0.15, 0); g.add(pil); const cap = kit.box(0.7, 0.2, 0.7, F.m('gold')); cap.position.set(sx * 1.55, 0.1, 0); g.add(cap); } }
      return g; },
    colliders: (part) => { if (part.props?.frame === false) return []; const L = clamp(num(part.props?.length, 4), 1.5, 12), H = L + 1.0; return [boxCol(0.5, H, 0.5, [-1.55, -H + 0.15, 0]), boxCol(0.5, H, 0.5, [1.55, -H + 0.15, 0]), boxCol(3.6, 0.45, 0.6, [0, -0.1, 0])]; }, // the stone frame is solid; the swinging pot hurts (PendulumCenser)
    create: (part, ctx) => new PendulumCenser(part, ctx),
    editorGizmo: (part) => { const L = clamp(num(part.props?.length, 4), 1.5, 12), A = clamp(num(part.props?.arc, 70), 10, 170) * Math.PI / 360; const p = []; for (let i = 0; i <= 20; i++) { const a = -A + (2 * A * i) / 20; p.push([0, -Math.cos(a) * L, Math.sin(a) * L]); } return gLine(p); } }),
  CW({ id: 'dune_glyph_crusher', label: 'Glyph Slab Crusher', touch: 'HP', size: [1.2, 3.4, 3.4], scaleMode: 'none', tier: 2, tags: ['crusher', 'slab', 'wall', 'corridor', 'pattern', 'timing'],
    description: 'A carved slab that slams sideways across a corridor (along its +X) following a pattern: X = slam, . = rest, one letter per slot. Its lamp glows before each slam; the slab top is a ledge you can ride.',
    props: { pattern: CT('Pattern', 'X..X.XX.', 'Letters X (slam) and . (rest), played in a loop'), slot: CN('Slot time (s)', 0.8, 0.3, 4, 0.05, 'Seconds per letter (or one beat with Timing = Beat)'), reach: CN('Reach (m)', 4, 1, 12, 0.25, 'How far the slab shoots across'), width: CN('Slab width (m)', 3, 1.5, 8, 0.25, 'Width across the corridor'), height: CN('Slab height (m)', 3, 1.5, 6, 0.25, 'Height of the slab') },
    buildMesh: (part, kit) => buildCrusher(kit, part), create: (part, ctx) => new GlyphCrusher(part, ctx),
    colliders: (part) => { const W = clamp(num(part.props?.width, 3), 1.5, 8), H = clamp(num(part.props?.height, 3), 1.5, 6); return [boxCol(0.9, H, W, [0.45, 0, 0])]; },
    editorGizmo: (part) => { const R = clamp(num(part.props?.reach, 4), 1, 12); return gLine([[0, 0.1, 0], [R + 0.9, 0.1, 0]], 0xff5a4a); } }),
  CW({ id: 'dune_sun_sentry', label: 'Sun Disc Sentry', touch: 'X', size: [1.6, 3.2, 1.6], scaleMode: 'none', tier: 2, tags: ['sentry', 'light', 'cone', 'stealth', 'alarm', 'statue', 'sweep'],
    description: 'Jackal statue whose sun disc throws a visible cone of light that sweeps at a steady rate. Caught in the cone: it raises the alarm (turns its channel on) or burns you. Duck behind cover: walls block its light.',
    props: { sweep: CS('Motion', ['sweep', 'spin'], 'sweep', 'Sweep: back and forth across the arc. Spin: full turns'), arc: CN('Sweep arc (deg)', 120, 10, 360, 5, 'Total sweep angle'), period: CN('Period (s)', 6, 1, 30, 0.5, 'Seconds per sweep cycle'), range: CN('Range (m)', 10, 3, 30, 0.5, 'Length of the light cone'), cone: CN('Cone half-angle (deg)', 18, 5, 45, 1, 'Width of the light cone'), onSee: CS('When it sees you', ['alarm', 'burn'], 'alarm', 'Alarm: its channel turns on for 2 s and the rule trigger "seen" fires. Burn: it hurts you'), channel: { type: 'channel', label: 'Alarm channel', default: 'A' } },
    buildMesh: (part, kit) => { const g = buildSentry(kit); const r = g.userData.rig; const R = clamp(num(part.props?.range, 10), 3, 30), h = clamp(num(part.props?.cone, 18), 5, 45) * Math.PI / 180; if (r?.cone) r.cone.scale.set(Math.tan(h) * R, Math.tan(h) * R, R); return g; },
    create: (part, ctx) => new SunDiscSentry(part, ctx),
    colliders: () => [boxCol(1.6, 0.6, 1.6), cylCol(0.6, 2.2, [0, 0.6, 0])],
    editorGizmo: (part) => { const R = clamp(num(part.props?.range, 10), 3, 30), A = clamp(num(part.props?.arc, 120), 10, 360) * Math.PI / 360; return gGroup(gArc(R, -A, A, 0.1), gLine([[0, 0.1, 0], [Math.sin(-A) * R, 0.1, Math.cos(-A) * R]]), gLine([[0, 0.1, 0], [Math.sin(A) * R, 0.1, Math.cos(A) * R]])); } }),
  CW({ id: 'dune_sand_fin', label: 'Sand Fin', touch: 'HS', size: [1.2, 1.2, 2], scaleMode: 'none', tags: ['shark', 'fin', 'sand', 'circle', 'bite', 'burrow'],
    description: 'A fin circling a fixed loop under the sand. It only surfaces to bite at its marked spots (dark circles on the ground); the fin rises just before. Stomp it while it is up.',
    props: { radius: CN('Loop radius (m)', 4, 1, 20, 0.25, 'Radius of its circle around the part'), period: CN('Period (s)', 6, 1.5, 30, 0.5, 'Seconds per lap'), bites: CN('Bite spots', 2, 1, 8, 1, 'Evenly spaced spots on the loop where it surfaces'), dir: CS('Direction', ['ccw', 'cw'], 'ccw', 'Which way it circles') },
    buildMesh: (part, kit) => buildFin(kit),
    create: (part, ctx) => new SandFin(part, ctx), editorGizmo: (part) => gArc(clamp(num(part.props?.radius, 4), 1, 20), 0, TAU, 0.1, 0xd6a85c, 40) }),
  CW({ id: 'dune_canopic_jumper', label: 'Canopic Jumper', touch: 'B', size: [0.8, 1, 0.8], scaleMode: 'none', tags: ['jar', 'hop', 'bounce', 'stepping stone', 'music', 'puzzle'],
    description: 'A haunted jar that hops from station to station (around a circle, along a line or a track) and rings a note on every landing. Bounce off it to reach high ledges; the note order can hint at a puzzle answer.',
    props: { ...ROUTE(8), shape: CS('Route', ['circle', 'line', 'loop', 'track'], 'circle', 'Where its stations sit: around a circle, along a line, around a rectangle or along a Path Track'), stations: CN('Stations', 4, 2, 8, 1, 'Landing spots spread along the route (it finds the ground or pillar top under each)'), order: CT('Hop order', '', 'Optional station numbers like 1 3 2 4 (empty = in order)'), hop: CN('Hop time (s)', 0.6, 0.3, 3, 0.05, 'Seconds in the air'), rest: CN('Rest time (s)', 0.6, 0.1, 5, 0.05, 'Seconds standing on each station'), height: CN('Hop height (m)', 1.8, 0.3, 8, 0.1, 'Height of each hop arc') },
    buildMesh: (part, kit) => buildJumper(kit), create: (part, ctx) => new CanopicJumper(part, ctx), bounce: 4,
    editorGizmo: (part) => gRoute({ props: rp({ shape: 'circle', radius: 3, ...(part.props || {}) }) }, 0x2fc6b8) }),
  CW({ id: 'dune_mummy_wrap', label: 'Mummy Wrap Line', touch: 'PS', size: [1, 1.7, 1], scaleMode: 'none', tags: ['mummy', 'bandage', 'bridge', 'tightrope', 'gap', 'timing'],
    description: 'A mummy at a gap\'s edge that shoots its bandage straight ahead as a tightrope, holds it, then reels it back in. Cross while the wrap is out; stomp the mummy and the bridge is gone for good.',
    props: { length: CN('Wrap length (m)', 8, 2, 24, 0.5, 'How far the bandage reaches'), hold: CN('Hold (s)', 2.5, 0.3, 15, 0.1, 'Seconds the bandage stays out'), wait: CN('Reeled in (s)', 1.5, 0.3, 15, 0.1, 'Seconds before it shoots again') },
    buildMesh: (part, kit) => buildMummy(kit), create: (part, ctx) => new MummyWrapLine(part, ctx),
    editorGizmo: (part) => gLine([[0, 1, 0.4], [0, 1, 0.4 + clamp(num(part.props?.length, 8), 2, 24)]], 0xf0e6cc) }),
  CW({ id: 'dune_hourglass_guardian', label: 'Hourglass Guardian', touch: 'HP', size: [1, 1.8, 1], scaleMode: 'none', tags: ['hourglass', 'statue', 'patrol', 'platform', 'freeze', 'timing'],
    description: 'A walking hourglass that patrols a line only while its sand runs. When the sand runs out it freezes into a statue and flips: then it is a safe stepping block, until it walks again.',
    props: { range: CN('Walk distance (m)', 6, 0.5, 40, 0.5, 'How far it walks before turning (turns early at ledges)'), speed: CN('Speed (m/s)', 2, 0.3, 8, 0.1, 'Walking speed'), run: CN('Sand runs (s)', 3, 0.5, 20, 0.1, 'Seconds of walking'), flip: CN('Frozen (s)', 2, 0.5, 20, 0.1, 'Seconds it stands still as a platform') },
    buildMesh: (part, kit) => buildGuardian(kit), create: (part, ctx) => new HourglassGuardian(part, ctx),
    colliders: () => [boxCol(0.95, 1.7, 0.95)],
    editorGizmo: (part) => gLine([[0, 0.1, 0], [0, 0.1, clamp(num(part.props?.range, 6), 0.5, 40)]]) }),
  CW({ id: 'dune_mirror_beetle', label: 'Mirror Beetle', touch: 'S', size: [0.7, 0.8, 0.9], scaleMode: 'none', tags: ['beetle', 'mirror', 'beam', 'light', 'puzzle', 'pace'],
    description: 'A tiny beetle pacing a line with a mirror on its back. A sunbeam that hits it is turned 90 degrees, so its walk sweeps the reflection on and off a receiver: doors that open in rhythm. Stomp it and the rhythm stops.',
    props: { range: CN('Walk distance (m)', 4, 0.5, 30, 0.5, 'Length of its line'), speed: CN('Speed (m/s)', 1.2, 0.2, 6, 0.1, 'Walking speed'), pause: CN('Pause at ends (s)', 0.8, 0, 10, 0.1, 'Rest at each end'), turn: CS('Mirror sends light', ['left', 'right'], 'left', 'Which side the turned beam leaves from') },
    buildMesh: (part, kit) => buildMirrorBeetle(kit), create: (part, ctx) => new MirrorBeetle(part, ctx),
    editorGizmo: (part) => gLine([[0, 0.1, 0], [0, 0.1, clamp(num(part.props?.range, 4), 0.5, 30)]], 0x9fd8ff) }),
  CW({ id: 'dune_dust_devil', label: 'Dust Devil', touch: 'X', size: [1.6, 2.8, 1.6], scaleMode: 'none', tags: ['wind', 'twister', 'launcher', 'lift', 'path', 'sand'],
    description: 'A small sand twister travelling its route. Step into it to be lifted and flung along its direction of travel: a moving launcher.',
    props: { ...ROUTE(10), speed: CN('Speed (m/s)', 3, 0.3, 12, 0.1, 'Travel speed'), lift: CN('Lift (m)', 3, 1, 12, 0.25, 'How high it throws you'), fling: CN('Fling (m/s)', 8, 0, 20, 0.5, 'Sideways speed along its travel') },
    buildMesh: (part, kit) => buildDevil(kit), create: (part, ctx) => new DustDevil(part, ctx), editorGizmo: (part) => gRoute(part, 0xedcf8e) }),
  CW({ id: 'dune_shadow_hand', label: 'Obelisk Shadow Hand', touch: 'X', size: [1.8, 6, 1.8], scaleMode: 'none', tier: 2, tags: ['obelisk', 'shadow', 'sundial', 'sweep', 'hazard', 'stealth'],
    description: 'A giant obelisk whose long shadow sweeps the ground like a sundial hand. Standing in the shadow chills you (jump over it as it passes) or, set to Hide, makes you invisible to sentries.',
    props: { period: CN('Period (s)', 12, 2, 60, 0.5, 'Seconds per full turn'), reach: CN('Shadow length (m)', 9, 3, 24, 0.5, 'How far the shadow reaches'), effect: CS('Shadow', ['chill', 'hide'], 'chill', 'Chill: hurts you if you stand in it. Hide: sentries and foes cannot see you inside it'), dir: CS('Direction', ['cw', 'ccw'], 'cw', 'Which way the shadow turns'), height: CN('Obelisk height (m)', 6, 3, 14, 0.5, 'Height of the obelisk') },
    buildMesh: (part, kit) => buildObelisk(kit, part), create: (part, ctx) => new ObeliskShadowHand(part, ctx),
    colliders: (part) => [boxCol(1.8, 0.4, 1.8), boxCol(0.9, clamp(num(part.props?.height, 6), 3, 14) - 0.4, 0.9, [0, 0.4, 0])],
    editorGizmo: (part) => gArc(clamp(num(part.props?.reach, 9), 3, 24), 0, TAU, 0.1, 0x6a4a8a, 40) }),
];
// tactical (free roaming)
const FOE = (o) => ({ category: 'enemies', scaleMode: 'uniform', tier: o.tier ?? 1, emits: ['defeated', 'stomped'], ...o, tags: ['dune', 'desert', ...(o.tags || [])] });
export const TACTICAL = [
  FOE({ id: 'dune_shade_djinn', label: 'Shade Djinn', size: [1.2, 1.7, 1], tier: 2, tags: ['djinn', 'shadow', 'ghost', 'light', 'chaser', 'night'], material: 'ghost',
    description: 'A fast, untouchable spirit of shade. In direct sun or in a sunbeam it shrinks into a slow, harmless wisp you can stomp or strike (beams burn it). Lure it into the light, or turn the Sun Wheel.',
    props: { hp: { type: 'number', label: 'Health', default: 3, min: 1, max: 20, step: 1 } }, buildMesh: (part, kit) => buildDjinn(kit), create: (part, ctx) => new ShadeDjinn(part, ctx) }),
  FOE({ id: 'dune_sand_sculptor', label: 'Sand Sculptor', size: [1, 1.4, 1], tags: ['builder', 'support', 'wall', 'sand', 'coward'],
    description: 'A timid sand-shaper who never attacks: it raises sand walls between you and its friends (walls crumble to a hit, to beams, or after 6 s) and backs away when you get close. Stomp it to stop the walls.',
    props: { every: { type: 'number', label: 'Seconds between walls', default: 4, min: 1, max: 20, step: 0.5 } }, buildMesh: (part, kit) => buildSculptor(kit), create: (part, ctx) => new SandSculptor(part, ctx) }),
];
export const CLOCKWORK_ALL = [...CLOCKWORK, wrapSpan, ...TACTICAL, sandWall];
