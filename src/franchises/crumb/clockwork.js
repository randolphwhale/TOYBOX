// crumb Wave 4: CLOCKWORK obstacle-course enemies (PLAN3 3.3 / docs/V3_WAVE4.md directive 1). Every pattern is a pure function
// of the clock T = ctx.time (+ phase) and the level geometry (Clockwork base, src/parts/enemies_more.js): no Math.random, same
// every attempt, sync 'beat' locks them to the level tempo, rule verbs motionStop / motionStart / motionReverse / setSpeed drive
// the clock. Original kitchen designs; well-known platformer enemies were only a quality bar.
//
// Roster (pattern x size x structural role; no two share both pattern and role). Touch: S stomp defeats, B bounce pad,
// P platform, H harmful, X cannot be defeated.
// | id                         | movement pattern                         | size   | course role                      | touch |
// | crumb_rolling_pin_patrol   | rolls a lane there-and-back              | large  | floor hazard (jump it)           | H X   |
// | crumb_toast_popper         | timed pop-up (fixed spot)                | normal | timed platform you ride          | P X   |
// | crumb_pea_stream           | single-file stream along a route         | tiny   | swarm (gaps to slip through)     | H S   |
// | crumb_meatball_orbit       | rotating arms round a hub                | large  | area denial (sweeping)           | H B   |
// | crumb_whisk_top            | spin-up, dash between two marks, rest    | normal | gap guard (bridge dasher)        | H S   |
// | crumb_egg_timer            | pace walker + countdown shock ring       | normal | escort / patrol (jump-rope ring) | S H   |
// | crumb_kettle_puffer        | stationary periodic steam column         | large  | launcher / timed lift            | X     |
// | crumb_dumpling_hopper      | fixed hops, leaves floating dumplings    | normal | stepping stone / bounceable      | B P   |
// | crumb_cleaver_chopper      | chops a row of marks in a set order      | giant  | ceiling crusher                  | H X   |
// | crumb_sugar_caravan        | ant line carrying cubes along a route    | tiny   | platform enemy you ride          | P     |
// | crumb_jelly_guard          | walks a rectangle                        | normal | shield / needs a trick (heat)    | B H S |
// | crumb_pepper_mortar        | lobs to marked spots in a fixed order    | normal | projectile lobber                | H S   |
// | crumb_echo_eclair          | replays your own path a few seconds late | normal | chaser                           | H S   |
// Helper part crumb_cw_slab (hidden): the toast / sugar cube / dumpling platforms the controllers pose every frame.
import * as THREE from 'three';
import { hazardTouches } from '../../play/contactShape.js';
import { roundContact } from '../../parts/clockworkContacts.js';
import { Clockwork, routePath } from '../../parts/enemies_more.js';
import { fwd, num } from '../../parts/enemies_base.js';
import { makeRig, ball, cylC, coneC, at, sc, bigEyes } from '../../parts/enemies_models.js';
import { buildTimeline, evalTimeline, walkableExtent, levelBpm } from '../../systems/behaviors.js';
import { box, oneWay, cyl } from '../../collision/shapes.js';
import { Mech } from '../../parts/mech_util.js';
import { K, C, emis, rollingPinMesh, kettleMesh, sugarCube, toastSlice, whiskMesh } from './models.js';
import { heatAtLocal } from './heat.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const TOUCH = { S: 'Stomp defeats it.', B: 'Bounce pad: stomping springs you up.', P: 'Its top is a platform.', H: 'Touching it hurts.', X: 'Cannot be defeated.' };
// part-local (lx, lz) -> world offset for yaw
const LOC = (yaw, lx, lz, out) => { const c = Math.cos(yaw), s = Math.sin(yaw); out.x = lx * c + lz * s; out.z = -lx * s + lz * c; return out; };
// hero feet / centre helpers (null when there is no live hero)
const hero = (ctx) => { const p = ctx.player; return p && p.pos && !p.dead ? p : null; };
function heroSphere(ctx, x, y, z) { // distance from a point to the hero capsule (feet .. head)
  const p = hero(ctx); if (!p) return Infinity; const h = p.height ?? 1.6, r = p.radius ?? 0.4;
  const yy = clamp(y, p.pos.y + r * 0.5, p.pos.y + h - r * 0.5); return Math.hypot(x - p.pos.x, y - yy, z - p.pos.z) - r;
}
// world -> part-local for a yaw around an origin
function local(ox, oz, yaw, x, z, out) { const dx = x - ox, dz = z - oz, c = Math.cos(yaw), s = Math.sin(yaw); out.x = dx * c - dz * s; out.z = dx * s + dz * c; return out; }
const heroFalling = (p) => (p.vel?.y ?? 0) < 0.5;
function bounceHero(ctx, h) { const p = hero(ctx); if (!p) return; try { p.bounce?.(Math.sqrt(2 * 40 * Math.max(0.5, h))); } catch (e) {} }

// shared props every crumb clockwork enemy carries (the Clockwork base reads warn / bounce / combat / respawn / phase / sync)
const CW = (o = {}) => ({
  phase: N('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Neighbours at 0 / 0.5 alternate'),
  warn: N('Warning (s)', o.warn ?? 0.45, 0, 1.5, 0.05, 'Wobble and tick before each move'),
  sync: S('Timing', ['time', 'beat'], 'time', 'Beat: its cycle lasts Beats per cycle of the level tempo'),
  beats: N('Beats per cycle', o.beats ?? 4, 0.5, 64, 0.5, 'Used when Timing is Beat'),
  ...(o.noRespawn ? {} : { respawn: S('Comes back', ['never', 'seconds'], 'never', 'Seconds: a defeated one returns after Respawn time, in step with its clock'), respawnTime: N('Respawn time (s)', 5, 0.5, 60, 0.5, 'Used when Comes back is seconds') }),
  combat: B('Weapons hurt it', false, 'Off: only stomps, pounds and stars count (course rules)'),
});
const CWD = (o) => ({
  category: 'enemies', scaleMode: 'uniform', clockwork: true, franchise: 'crumb',
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed', 'appear', 'vanish', 'toggle'],
  ...o,
  description: `${o.description} ${o.touch.split('').map((t) => TOUCH[t]).join(' ')} Role: ${o.role}. Same every attempt.`,
  tags: ['kitchen', 'clockwork', 'obstacle course', 'course', 'pattern', o.size3, o.role, ...(o.tags || [])],
  courseRole: o.role, sizeClass: o.size3,
  props: { ...(o.props || {}), ...CW(o.cw) },
});
// editor gizmo helpers (part-local)
const gm = (c) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthTest: false });
const gLine = (pts, c = 0x7fd3ff) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), gm(c));
const gGroup = (...a) => { const g = new THREE.Group(); for (const o of a) if (o) g.add(o); return g; };
function gCircle(r, y = 0.1, c = 0xff6b6b, n = 40) { const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); } return gLine(pts, c); }
function decal(kit, r, color, opacity = 0.45) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false })); m.renderOrder = 2; m.castShadow = false; return m; }
function spawnSlab(ctx, shape, pos, props = {}) { try { return ctx.spawn?.('crumb_cw_slab', { pos: [pos.x, pos.y, pos.z], props: { shape, ...props } }) || null; } catch (e) { return null; } }

// ====================================================================== models (bottom-centre, front +Z)
function eyesOn(kit, I, y, z, s = 0.12, sp = 0.15, angry = false) { const e = bigEyes(kit, s, sp, { angry }); e.position.set(0, y, z); I.add(e); return e; }
function buildPin(part, kit) {
  const w = clamp(num(part.props?.width, 4), 1, 16); const r = makeRig(kit, 0.9), I = r.inner;
  const piv = new THREE.Group(); piv.position.y = 0.42; I.add(piv); const pin = rollingPinMesh(kit, w, 0.42); piv.add(pin); r.pin = piv;
  const face = new THREE.Group(); face.position.y = 0.42; I.add(face); r.eyes = eyesOn(kit, face, 0.08, 0.42, 0.11, 0.17, true);
  const flour = kit.box(w * 0.7, 0.02, 0.6, kit.mat(0xffffff, { transparent: true, opacity: 0.5 })); flour.position.set(0, 0.01, -0.5); flour.castShadow = false; I.add(flour);
  return r.root;
}
function buildToaster(kit) {
  const F = K(kit); const r = makeRig(kit, 1.1), I = r.inner;
  I.add(F.panel(1.4, 1.0, 1.0, C.steel, 0.16));
  for (const x of [-0.3, 0.3]) { const slot = kit.box(0.16, 0.04, 0.8, C.black); slot.position.set(x, 1.0, 0); I.add(slot); }
  const glowS = kit.box(0.5, 0.05, 0.84, emis(kit, C.ember, 1)); glowS.position.set(0, 0.99, 0); glowS.visible = false; I.add(glowS); r.glowS = glowS;
  const lever = kit.box(0.12, 0.08, 0.22, C.jam); lever.position.set(0.76, 0.7, 0); I.add(lever); r.lever = lever;
  for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) { const ft = kit.sphere(0.08, C.black); ft.position.set(x, 0, z); I.add(ft); }
  r.eyes = eyesOn(kit, I, 0.62, 0.52, 0.12, 0.22);
  return r.root;
}
function buildPeaPod(kit) {
  const r = makeRig(kit, 0.8), I = r.inner;
  const pod = sc(ball(kit, 0.45, C.pea), 0.8, 0.8, 1.4); pod.position.set(0, 0.4, -0.2); I.add(pod);
  const mouth = cylC(kit, 0.22, 0.28, 0.2, 0x3e8a2a, 14); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 0.4, 0.42); I.add(mouth);
  const leaf = sc(ball(kit, 0.2, C.lime), 1.4, 0.2, 0.7); leaf.position.set(0, 0.8, -0.3); I.add(leaf);
  r.eyes = eyesOn(kit, I, 0.62, 0.2, 0.09, 0.14);
  return r.root;
}
function buildMeatHub(part, kit) {
  const R = clamp(num(part.props?.radius, 3), 1, 12); const arms = clamp(Math.round(num(part.props?.arms, 2)), 1, 6), per = clamp(Math.round(num(part.props?.balls, 1)), 1, 4);
  const r = makeRig(kit, 0.6), I = r.inner;
  const plate = kit.cyl(1.0, 0.8, 0.18, C.porcelain, 28); I.add(plate); const rim = kit.torus(0.92, 0.06, C.china); rim.rotation.x = Math.PI / 2; rim.position.y = 0.18; I.add(rim);
  const rot = new THREE.Group(); rot.position.y = 0.55; I.add(rot); r.rot = rot; r.balls = [];
  const fork = cylC(kit, 0.06, 0.06, 0.6, C.steel, 8); fork.position.y = -0.1; rot.add(fork);
  for (let a = 0; a < arms; a++) {
    const arm = new THREE.Group(); arm.rotation.y = (a / arms) * TAU; rot.add(arm);
    const strand = cylC(kit, 0.05, 0.05, R, C.butterMelt, 6); strand.rotation.x = Math.PI / 2; strand.position.z = R / 2; arm.add(strand);
    for (let k = 0; k < per; k++) { const rr = R - k * 1.1; if (rr < 0.8) break; const b = ball(kit, 0.5, 0x8a4a2a); b.position.z = rr; arm.add(b); const sauce = sc(ball(kit, 0.32, C.tomato), 1, 0.45, 1); sauce.position.set(0, 0.32, rr); arm.add(sauce); r.balls.push({ arm: a, r: rr }); }
  }
  return r.root;
}
function buildWhiskTop(kit) {
  const r = makeRig(kit, 1.2), I = r.inner; const spinG = new THREE.Group(); I.add(spinG); r.top = spinG;
  const w = whiskMesh(kit, 1.1); w.rotation.x = Math.PI; w.position.y = 1.15; spinG.add(w);
  const cap = kit.sphere(0.2, C.jam); cap.position.y = 1.2; spinG.add(cap);
  r.eyes = eyesOn(kit, I, 0.85, 0.28, 0.1, 0.14, true);
  return r.root;
}
function buildEggTimer(kit) {
  const r = makeRig(kit, 1.1), I = r.inner;
  const egg = sc(ball(kit, 0.5, C.porcelain), 0.9, 1.1, 0.9); egg.position.y = 0.55; I.add(egg);
  const dial = new THREE.Group(); dial.position.set(0, 0.62, 0.44); I.add(dial); r.dial = dial;
  const face = kit.cyl(0.26, 0.26, 0.04, C.butter, 20); face.rotation.x = Math.PI / 2; dial.add(face);
  const hand = kit.box(0.04, 0.2, 0.03, C.jam); hand.geometry.translate(0, 0.1, 0.03); dial.add(hand); r.hand = hand;
  for (const s of [-1, 1]) { const leg = cylC(kit, 0.06, 0.06, 0.3, C.cookieDark, 8); leg.position.set(s * 0.2, 0.12, 0); I.add(leg); (r.legs ||= []).push(leg); }
  const bell = coneC(kit, 0.14, 0.16, C.steel, 10); bell.position.y = 1.15; I.add(bell); r.bell = bell;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), kit.glow ? kit.glow(0xffd23f, { opacity: 0.8 }) : new THREE.MeshBasicMaterial({ color: 0xffd23f })); ring.position.y = 0.08; ring.visible = false; ring.castShadow = false; r.root.add(ring); r.ring = ring;
  r.eyes = eyesOn(kit, I, 0.95, 0.38, 0.09, 0.13);
  return r.root;
}
function buildKettlePuffer(kit) {
  const r = makeRig(kit, 2.2), I = r.inner; const k = kettleMesh(kit, 1.3); I.add(k);
  const steam = new THREE.Group(); steam.position.set(0, 1.5, 1.6); r.root.add(steam); r.steam = steam; steam.visible = false;
  for (let i = 0; i < 7; i++) { const p = kit.sphere(0.45 + (i % 3) * 0.12, kit.mat(0xffffff, { transparent: true, opacity: 0.55 })); p.castShadow = false; p.position.y = i * 0.9; steam.add(p); }
  r.eyes = eyesOn(kit, I, 1.1, 1.0, 0.14, 0.26);
  return r.root;
}
function buildDumpling(kit, s = 1) {
  const g = kit.group(); const b = sc(ball(kit, 0.5 * s, C.cream), 1, 0.6, 1); b.position.y = 0.3 * s; g.add(b);
  for (let i = 0; i < 6; i++) { const f = sc(ball(kit, 0.12 * s, 0xf1e2c0), 1, 1.4, 0.6); const a = (i / 6) * TAU; f.position.set(Math.sin(a) * 0.12 * s, 0.6 * s, Math.cos(a) * 0.12 * s); f.rotation.y = a; g.add(f); }
  return g;
}
function buildDumplingHopper(kit) { const r = makeRig(kit, 0.9), I = r.inner; const d = buildDumpling(kit, 1.3); I.add(d); r.body = d; r.eyes = eyesOn(kit, I, 0.45, 0.6, 0.11, 0.16); return r.root; }
function cleaverMesh(kit, L) {
  const g = kit.group(); const blade = kit.box(0.12, 2.2, L, C.steel); blade.position.y = 0; g.add(blade);
  const edge = kit.box(0.04, 0.12, L, 0xeef3f8); edge.position.y = -0.05; g.add(edge);
  const spine = kit.box(0.2, 0.18, L, C.steelDark); spine.position.y = 2.15; g.add(spine);
  const handle = cylC(kit, 0.16, 0.16, 1.3, C.woodDark, 10); handle.rotation.x = Math.PI / 2; handle.position.set(0, 1.8, -L / 2 - 0.6); g.add(handle);
  return g;
}
function buildChopper(part, kit) {
  const n = clamp(Math.round(num(part.props?.marks, 4)), 2, 8), sp = clamp(num(part.props?.spacing, 2), 1, 6);
  const F = K(kit); const r = makeRig(kit, 1), I = r.inner; const len = n * sp + 0.6;
  const board = F.panel(sp * 0.92 + 1.2, 0.25, len, C.wood, 0.1); board.position.z = (len - 0.6) / 2 - sp / 2 + 0.3; I.add(board);
  for (let i = 0; i < n; i++) { const m = kit.box(sp * 0.9, 0.02, 0.06, C.woodDark); m.position.set(0, 0.26, i * sp - sp / 2 + 0.05); I.add(m); const m2 = m.clone(); m2.position.z = i * sp + sp / 2 - 0.05; I.add(m2); }
  const kn = new THREE.Group(); kn.rotation.y = Math.PI / 2; const k = cleaverMesh(kit, sp * 1.1); kn.add(k); const holder = new THREE.Group(); holder.add(kn); holder.position.set(0, 5, 0); r.root.add(holder); r.knife = holder;
  r.shadow = decal(kit, sp * 0.55, 0x1b1530, 0.0); r.shadow.position.y = 0.27; r.root.add(r.shadow);
  return r.root;
}
function antMesh(kit) {
  const g = kit.group(); for (let i = 0; i < 3; i++) { const b = ball(kit, 0.11 + (i === 1 ? -0.02 : 0), 0x3a2418); b.position.set(0, 0.16, -0.18 + i * 0.18); g.add(b); }
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const l = cylC(kit, 0.015, 0.015, 0.22, 0x2a1a10, 4); l.rotation.z = s * 1.1; l.position.set(s * 0.12, 0.1, -0.12 + i * 0.12); g.add(l); }
  const e = bigEyes(kit, 0.05, 0.06); e.position.set(0, 0.2, 0.28); g.add(e); return g;
}
function buildCaravan(kit) { const r = makeRig(kit, 0.5), I = r.inner; const hill = sc(ball(kit, 0.7, C.sugar), 1, 0.45, 1); I.add(hill); for (let i = 0; i < 6; i++) { const cub = sugarCube(kit, 0.22); cub.position.set(Math.sin(i * 2.1) * 0.45, 0.1, Math.cos(i * 2.1) * 0.45); I.add(cub); } return r.root; }
function buildJellyGuard(kit) {
  const r = makeRig(kit, 1.3), I = r.inner; const F = K(kit);
  const body = F.panel(1.3, 1.2, 1.3, kit.mat(C.jelly, { transparent: true, opacity: 0.78 }), 0.25); I.add(body); r.body = body;
  const core = kit.sphere(0.22, C.lime); core.position.y = 0.55; I.add(core);
  const helm = kit.box(1.35, 0.12, 1.35, C.mint); helm.position.y = 1.2; I.add(helm); r.helm = helm;
  r.eyes = eyesOn(kit, I, 0.75, 0.66, 0.12, 0.2, true);
  return r.root;
}
function buildMortar(kit) {
  const r = makeRig(kit, 1.5), I = r.inner;
  const body = cylC(kit, 0.42, 0.5, 1.2, C.woodDark, 14); body.position.y = 0.6; I.add(body);
  const head = new THREE.Group(); head.position.y = 1.25; I.add(head); r.head = head;
  const top = kit.sphere(0.45, C.wood); head.add(top); const muzzle = cylC(kit, 0.16, 0.2, 0.5, C.steelDark, 10); muzzle.rotation.x = -0.7; muzzle.position.set(0, 0.25, 0.25); head.add(muzzle);
  const crank = kit.box(0.5, 0.06, 0.06, C.steel); crank.position.y = 0.48; head.add(crank); r.crank = crank;
  r.eyes = eyesOn(kit, I, 0.85, 0.48, 0.11, 0.17, true);
  return r.root;
}
function buildEclair(kit) {
  const r = makeRig(kit, 0.9), I = r.inner; const body = new THREE.Group(); I.add(body); r.body = body;
  const pastry = sc(ball(kit, 0.4, C.toast), 0.8, 0.65, 1.6); pastry.position.y = 0.38; body.add(pastry);
  const icing = sc(ball(kit, 0.41, C.choc), 0.78, 0.35, 1.58); icing.position.y = 0.5; body.add(icing);
  for (let i = 0; i < 5; i++) { const s = kit.box(0.04, 0.03, 0.12, [C.sprinkle1, C.sprinkle2, C.sprinkle3][i % 3]); s.position.set(((i * 37) % 5 - 2) * 0.06, 0.66, -0.4 + i * 0.2); s.rotation.y = i; body.add(s); }
  r.eyes = eyesOn(kit, body, 0.5, 0.58, 0.1, 0.13, true);
  r.trail = []; return r.root;
}

// ====================================================================== 1. Rolling Pin Patrol (floor hazard)
// structural machines (platforms, lifts, sweepers) shrug off weapons, stomps and pounds; only a blast (a bomb, a cherry bomb) or a
// star breaks one, and with Comes back = seconds it rebuilds in step with its clock
class Structural extends Clockwork {
  onHit(hit, ctx = this.ctx) {
    if (this.unkillable && hit?.kind === 'explosion' && !this.dying && !this.dead) { this.unkillable = false; let r; try { r = super.onHit({ ...hit, kind: 'star' }, ctx); } finally { this.unkillable = true; } return r; }
    return super.onHit(hit, ctx);
  }
}
class RollingPin extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 0.9 }); const pp = this.props;
    this.range = Math.max(1, num(pp.range, 6)); this.speed = Math.max(0.3, num(pp.speed, 2.5)); this.pause = Math.max(0, num(pp.pause, 0.6)); this.width = clamp(num(pp.width, 4), 1, 16);
    this.stompable = false; this.noContact = true; this.contactDamage = 0; this.diveable = false; this.unkillable = true; this.R = 0.42 * this.sc; this.roll = 0;
  }
  init() { this.tl = buildTimeline([0, this.range], this.range, { speed: this.speed, endWait: this.pause + 0.2 }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const f = fwd(this.homeYaw, _v);
    const x = this.home.x + f.x * r.s, z = this.home.z + f.z * r.s, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, this.homeYaw, dt, { turnRate: Infinity }); this.roll = r.s / this.R;
    this.telegraph(r.dir === 0 && r.waitLeft < this.warnT ? 1 - r.waitLeft / Math.max(1e-3, this.warnT) : 0);
    this.crushFoes(this.width * this.sc / 2 + this.R + 1, (e) => { const m = local(this.pos.x, this.pos.z, this.homeYaw, e.pos.x, e.pos.z, {}); return Math.abs(m.x) < this.width * this.sc / 2 + 0.2 && Math.abs(m.z) < this.R + 0.3 && e.pos.y < y + this.R * 1.7 && e.pos.y > y - 0.5; });
    const p = hero(this.ctx); if (!p) return;
    const l = local(this.pos.x, this.pos.z, this.homeYaw, p.pos.x, p.pos.z, _w); const pr = p.radius ?? 0.4;
    if (Math.abs(l.x) < this.width * this.sc / 2 + pr * 0.5 && Math.hypot(l.z, p.pos.y + 0.3 - (y + this.R)) < this.R + pr * 0.7 && p.pos.y < y + this.R * 1.7) { const sg = l.z >= 0 ? 1 : -1; this.crushHero(this.pos.clone().setY(y + this.R * 2), { x: f.x * sg, y: 0, z: f.z * sg }); } // p1_function: it flattens what it rolls over
  }
  onStomp() { this.clangStomp(2.2); }
  animate() { this.rig.pin.rotation.x = this.roll; this.eyeAnim?.(this.rig.eyes); }
}
// ====================================================================== 2. Toast Popper (timed platform you ride)
class ToastPopper extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.75, height: 1.0 }); const pp = this.props;
    this.periodS = Math.max(1.5, num(pp.period, 3.5)); this.height = clamp(num(pp.height, 3), 0.5, 12); this.hang = clamp(num(pp.hang, 1.2), 0.2, 10);
    this.stompable = false; this.noContact = true; this.contactDamage = 0; this.diveable = false; this.unkillable = true; this.lift = 0;
  }
  init() { this.toast = spawnSlab(this.ctx, 'toast', this.pos); if (this.toast) this.toast.ctrl = this; }
  cycleLen() { return Math.max(this.period(this.periodS), this.warnT + 0.25 + this.hang + 0.45 + 0.2); }
  clockStep(T, dt) {
    const L = this._cycleLen, c = mod(T, L), w = this.warnT; let lift = 0, warn = 0;
    if (c < w) warn = c / Math.max(1e-3, w);
    else if (c < w + 0.25) lift = this.height * smooth((c - w) / 0.25);
    else if (c < w + 0.25 + this.hang) lift = this.height;
    else if (c < w + 0.7 + this.hang) lift = this.height * (1 - smooth((c - w - 0.25 - this.hang) / 0.45));
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    if (lift > 0.05 && this.lift <= 0.05) { this.sfx('spring', { pitch: 0.8 }); this.fx('sparkle', _v.set(this.pos.x, this.pos.y + 1.2, this.pos.z), { count: 5, color: C.toast }); }
    this.lift = lift; this.warnK = warn; this.telegraph(warn);
    const t = this.toast; if (t && t.alive !== false) { t.setPose(_v.set(this.pos.x, this.pos.y + 0.75 * this.sc + lift * this.sc, this.pos.z), this.yaw); t.setLive?.(lift > 0.3); }
  }
  animate() { const r = this.rig; if (r.glowS) r.glowS.visible = this.warnK > 0 || this.lift > 0.05; if (r.lever) r.lever.position.y = 0.7 - (this.lift > 0.05 ? 0 : 0.35 * (this.warnK || 0)); this.eyeAnim?.(r.eyes); }
  dispose() { try { if (this.toast) this.ctx.despawn?.(this.toast); } catch (e) {} }
  onRespawnHide() { this.toast?.setLive?.(false); }
}
// ====================================================================== 3. Pea Stream (swarm)
class PeaStream extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 0.8 }); const pp = this.props;
    this.speed = clamp(num(pp.speed, 3), 0.3, 16); this.gap = clamp(num(pp.gap, 0.6), 0.15, 6); this.stompable = false; this.noContact = true; this.contactDamage = 0; this.unkillable = true;
    this.popped = new Set(); this.peaR = 0.28 * this.sc;
  }
  init() {
    this.path = routePath(this.ctx, this.part, this.pos, this.homeYaw); this.L = Math.max(0.5, this.path.length); this.closed = !!this.path.closed || this.props.shape === 'loop' || this.props.shape === 'circle';
    const n = this.closed ? clamp(Math.round(num(this.props.count, 8)), 1, 32) : clamp(Math.ceil(this.L / (this.speed * this.gap)) + 1, 1, 40); this.nPool = n;
    this.meshes = []; const kit = this.ctx.kit; const geo = new THREE.SphereGeometry(this.peaR, 14, 10); const mat = kit.mat(C.pea);
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.visible = false; this.addFx(m); this.meshes.push(m); }
  }
  cycleLen() { return this.closed ? this.L / this.speed : this.gap; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const p = hero(this.ctx); let used = 0; const o = this._o || (this._o = {});
    if (this.closed) {
      const n = this.nPool;
      for (let i = 0; i < n; i++) { const d = T * this.speed + (i * this.L) / n; this.peaAt(used++, mod(d, this.L), i + ':' + Math.floor(d / this.L), p, o); }
    } else {
      const nNew = Math.floor(T / this.gap), nOld = Math.ceil((T - this.L / this.speed) / this.gap);
      for (let k = Math.max(nOld, nNew - this.nPool + 1); k <= nNew && used < this.nPool; k++) { const s = (T - k * this.gap) * this.speed; if (s < 0 || s > this.L) continue; this.peaAt(used++, s, String(k), p, o); }
      if (this.popped.size > 64) { const lo = nOld - 2; for (const k of this.popped) if (+k < lo) this.popped.delete(k); }
    }
    for (let i = used; i < this.meshes.length; i++) this.meshes[i].visible = false;
  }
  peaAt(i, s, key, p, o) {
    const m = this.meshes[i]; if (!m) return; this.path.at(s, o); const x = o.x, z = o.z; const gy = this.groundY(x, z, o.y + 0.3, 0.5, 1.5) ?? o.y; const y = gy + this.peaR;
    if (this.popped.has(key)) { m.visible = false; return; }
    m.visible = true; m.position.set(x, y, z); m.rotation.x = s / this.peaR;
    if (!p) return; const d = heroSphere(this.ctx, x, y, z); if (d > this.peaR) return;
    if (heroFalling(p) && p.pos.y > y + this.peaR * 0.3) { this.popped.add(key); bounceHero(this.ctx, 1.6); this.sfx('pop', { pitch: 1.6 }); this.fx('poof', _v.set(x, y, z), { count: 6, color: C.pea }); try { this.ctx.events?.emit?.('enemyStomped', { entity: this }); } catch (e) {} }
    else this.hurtPlayer(1, 0.8, _v.set(x, y, z));
  }
}
// ====================================================================== 4. Meatball Orbit (area denial)
class MeatballOrbit extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 0.6 }); const pp = this.props;
    this.R = clamp(num(pp.radius, 3), 1, 12); this.periodS = clamp(num(pp.period, 5), 0.8, 60); this.dir = pp.dir === 'right' ? -1 : 1; this.stompable = false; this.noContact = true; this.contactDamage = 0; this.unkillable = true; this.ang = 0;
  }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    this.ang = this.dir * (mod(T, this._cycleLen) / this._cycleLen) * TAU; const p = hero(this.ctx); if (!p) return;
    const arms = clamp(Math.round(num(this.props.arms, 2)), 1, 6); const br = 0.5 * this.sc;
    const previous = this.reboundBall; this.reboundBall = null;
    for (const b of this.rig.balls || []) {
      const a = this.homeYaw + this.ang + (b.arm / arms) * TAU; const x = this.pos.x + Math.sin(a) * b.r * this.sc, z = this.pos.z + Math.cos(a) * b.r * this.sc, y = this.pos.y + 0.55 * this.sc;
      const at = _v.set(x, y, z);
      if (!roundContact(this.ctx, p, at, br)) continue;
      // A rebound may overlap this same ball on the next physics substep.
      // Keep the departing feet safe only until they separate from that ball.
      if (!p.mounted && previous === b && !heroFalling(p)) { this.reboundBall = b; continue; }
      if (!p.mounted && heroFalling(p) && p.pos.y > y + br * 0.4) {
        this.reboundBall = b; bounceHero(this.ctx, 2.2); this.sfx('spring', { pitch: 0.7 }); this.poke(-0.4);
      } else this.hurtPlayer(1, 1.1, at);
      break;
    }
  }
  animate() { if (this.rig.rot) this.rig.rot.rotation.y = this.ang; }
}
// ====================================================================== 5. Whisk Top (gap guard: dashes across a bridge)
class WhiskTop extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.2 }); const pp = this.props;
    this.dash = clamp(num(pp.dashLen, 6), 1, 40); this.dashSpeed = clamp(num(pp.dashSpeed, 10), 2, 30); this.rest = clamp(num(pp.rest, 1.4), 0.3, 10); this.spinUp = 0.6; this.spinA = 0;
  }
  init() { const f = fwd(this.homeYaw, _v); this.L = Math.max(0.5, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.dash, { radius: 0.4 })); this.tDash = this.L / this.dashSpeed; }
  cycleLen() { return 2 * (this.rest + this.spinUp + this.tDash); }
  clockStep(T, dt) {
    const half = this.rest + this.spinUp + this.tDash, c = mod(T, 2 * half), back = c >= half, q = back ? c - half : c; let s, ph;
    if (q < this.rest) { s = 0; ph = 'rest'; } else if (q < this.rest + this.spinUp) { s = 0; ph = 'spin'; } else { s = this.L * smooth((q - this.rest - this.spinUp) / this.tDash); ph = 'dash'; }
    const u = back ? this.L - s : s; const f = fwd(this.homeYaw, _v); const x = this.home.x + f.x * u, z = this.home.z + f.z * u, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, this.homeYaw + (back ? Math.PI : 0), dt, { turnRate: Infinity });
    const still = ph === 'rest'; this.stompable = still; this.contactDamage = still ? 0 : 1; this.ph = ph;
    this.spinRate = ph === 'rest' ? 0 : ph === 'spin' ? 25 * ((q - this.rest) / this.spinUp) : 25; this.spinA += this.spinRate * dt;
    this.telegraph(ph === 'spin' ? (q - this.rest) / this.spinUp : 0);
    if (ph === 'dash' && this._ph !== 'dash') this.sfx('whoosh', { pitch: 1.4, volume: 0.6 }); this._ph = ph;
  }
  onTouch(player) { if (this.ph === 'rest') this.gentlePush(player, 5); else this.hurtPlayer(1, 1.2); }
  animate() { const r = this.rig; r.top.rotation.y = this.spinA; r.spin.rotation.z = this.ph === 'rest' ? Math.sin(this.t * 3) * 0.12 : Math.sin(this.t * 40) * 0.03; this.eyeAnim?.(r.eyes); }
}
// ====================================================================== 6. Egg Timer (patrol + countdown shock ring)
class EggTimer extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.1 }); const pp = this.props;
    this.range = clamp(num(pp.range, 5), 0.5, 40); this.speed = clamp(num(pp.speed, 1.5), 0.2, 8); this.fuse = clamp(num(pp.fuse, 4), 1, 60); this.ringR = clamp(num(pp.ring, 3.5), 1, 12); this.ringT = 0.7; this.rewind = 0.8; this.ringNow = 0;
  }
  init() { const f = fwd(this.homeYaw, _v); this.L = Math.max(0.25, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: 0.35 })); this.tl = buildTimeline([0, this.L], this.L, { speed: this.speed, endWait: 0.4 }); }
  cycleLen() { return this.fuse + this.ringT + this.rewind; }
  clockStep(T, dt) {
    const C0 = this._cycleLen, n = Math.floor(T / C0), c = mod(T, C0), walkT = n * this.fuse + Math.min(c, this.fuse);
    const r = evalTimeline(this.tl, walkT, this._r || (this._r = {})); const f = fwd(this.homeYaw, _v);
    const x = this.home.x + f.x * r.s, z = this.home.z + f.z * r.s, y = this.groundY(x, z, this.pos.y) ?? this.home.y; const walking = c < this.fuse;
    this.place(x, y, z, walking ? ((r.dir || r.lastDir || 1) > 0 ? this.homeYaw : this.homeYaw + Math.PI) : this.yaw, dt, { turnRate: Math.PI / 0.3 });
    this.left = walking ? 1 - c / this.fuse : c < this.fuse + this.ringT ? 0 : (c - this.fuse - this.ringT) / this.rewind; this.walking = walking;
    this.telegraph(walking && c > this.fuse - this.warnT ? 1 - (this.fuse - c) / Math.max(1e-3, this.warnT) : 0);
    this.ringNow = !walking && c < this.fuse + this.ringT ? (c - this.fuse) / this.ringT : 0;
    if (this.ringNow > 0 && !this._rang) { this._rang = true; this.sfx('bell', { pitch: 1.4 }); this.poke(1); }
    if (!this.ringNow) this._rang = false;
    if (this.ringNow > 0) { const p = hero(this.ctx); if (p) { const rr = this.ringNow * this.ringR * this.sc, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (Math.abs(d - rr) < 0.45 && Math.abs(p.pos.y - y) < 0.5) this.hurtPlayer(1, 1, this.pos); } }
  }
  animate() {
    const r = this.rig; if (r.hand) r.dial.rotation.z = -(1 - (this.left ?? 1)) * TAU; if (r.ring) { r.ring.visible = this.ringNow > 0; const k = Math.max(0.01, this.ringNow * this.ringR); r.ring.scale.set(k, 1, k); }
    if (r.legs) r.legs.forEach((l, i) => { l.rotation.x = this.walking ? Math.sin(this.t * 12 + i * Math.PI) * 0.5 : 0; });
    if (r.bell) r.bell.rotation.z = this.ringNow > 0 ? Math.sin(this.t * 60) * 0.3 : 0; this.eyeAnim?.(r.eyes);
  }
}
// ====================================================================== 7. Kettle Puffer (launcher / timed lift)
class KettlePuffer extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 2.2 }); const pp = this.props;
    this.periodS = clamp(num(pp.period, 4), 1, 60); this.up = clamp(num(pp.up, 1.6), 0.3, 30); this.lift = clamp(num(pp.lift, 8), 2, 40); this.colH = clamp(num(pp.column, 7), 2, 40); this.scald = !!pp.scald;
    this.stompable = false; this.noContact = true; this.contactDamage = 0; this.unkillable = true; this.diveable = false; this.on = false;
  }
  cycleLen() { return Math.max(this.period(this.periodS), this.up + this.warnT + 0.2); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, c = mod(T, L), w0 = L - this.up - this.warnT; const on = c >= L - this.up; this.warnK = c >= w0 && !on ? (c - w0) / Math.max(1e-3, this.warnT) : 0; this.telegraph(this.warnK);
    if (on !== this.on) { this.on = on; if (on) this.sfx('whoosh', { pitch: 1.8, volume: 0.6 }); }
    if (!on) return; const p = hero(this.ctx); if (!p || (p.mounted && !this.scald)) return;
    LOC(this.homeYaw, 0, 1.6 * this.sc, _w); const cx = this.pos.x + _w.x, cz = this.pos.z + _w.z, base = this.pos.y + 1.4 * this.sc;
    // The lower cloud touches a standing hero's head before their feet
    // reach the spout. A low kart can clip the scalding edge as well.
    if (hazardTouches(p, cx, base - 0.6 * this.sc, cz, 0.55 * this.sc, (this.colH + 0.6) * this.sc)) {
      if (this.scald) { this.hurtPlayer(1, 0.8); return; }
      const k = 1 - clamp((p.pos.y - base) / (this.colH * this.sc), 0, 1); const target = this.lift * (0.4 + 0.6 * k);
      if (p.addExternalVelocity) p.addExternalVelocity(_v.set(0, target, 0)); else if (p.vel && p.vel.y < target) p.vel.y = target;
    }
  }
  animate(dt) { const r = this.rig; if (r.steam) { r.steam.visible = this.on || this.warnK > 0.6; const k = this.on ? this.colH / 6.3 : 0.25; r.steam.scale.set(1, Math.max(0.05, k), 1); r.steam.children.forEach((s, i) => { s.position.y = (i * 0.9 + this.t * 3) % 6.3; }); } r.spin.rotation.z = this.warnK ? Math.sin(this.t * 50) * 0.03 : 0; this.eyeAnim?.(r.eyes); }
}
// ====================================================================== 8. Dumpling Hopper (stepping stone / bounceable)
class DumplingHopper extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 0.9, bounce: 4 }); const pp = this.props;
    this.hops = clamp(Math.round(num(pp.hops, 3)), 1, 12); this.dist = clamp(num(pp.dist, 2.5), 0.5, 10); this.hopH = clamp(num(pp.height, 1.6), 0.2, 8); this.hopT = clamp(num(pp.hopTime, 0.9), 0.3, 5); this.trail = clamp(num(pp.trail, 3), 0, 30);
    this.stompable = false; this.contactDamage = 0; this.diveable = false; this.lift = 0;
  }
  init() {
    this.spots = []; const f = fwd(this.homeYaw, _v);
    for (let k = 0; k <= this.hops; k++) { const x = this.home.x + f.x * this.dist * k * this.sc, z = this.home.z + f.z * this.dist * k * this.sc; const gy = this.groundY(x, z, this.home.y + 2, 2.5, 6) ?? this.home.y; this.spots.push({ x, z, y: gy, slab: null }); }
    if (this.trail > 0) for (const s of this.spots) { s.slab = spawnSlab(this.ctx, 'dumpling', _w.set(s.x, s.y, s.z)); if (s.slab) { s.slab.ctrl = this; s.slab.setLive?.(false); } }
  }
  cycleLen() { return 2 * this.hops * this.hopT; }
  spotOf(i) { return i < this.hops ? i + 1 : 2 * this.hops - (i + 1); } // landing spot of hop i
  clockStep(T, dt) {
    const L = this._cycleLen, c = mod(T, L), i = Math.floor(c / this.hopT), u = (c - i * this.hopT) / this.hopT;
    const from = i < this.hops ? i : 2 * this.hops - i, to = this.spotOf(i); const a = this.spots[from], b = this.spots[to];
    const air = u > 0.25; const k = air ? (u - 0.25) / 0.75 : 0; const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, y = a.y + (b.y - a.y) * k + 4 * this.hopH * k * (1 - k);
    this.place(x, y, z, to > from ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: Math.PI / 0.2, air }); this.lift = y - (a.y + (b.y - a.y) * k);
    this.telegraph(!air ? u / 0.25 : 0);
    if (air !== this._air) { if (!air) { this.poke(-1); this.fx('ring', this.pos, { size: 1.2 }); this.sfx('splash', { pitch: 1.4, volume: 0.4 }); } this._air = air; }
    if (this.trail <= 0) return;
    const n = Math.floor(T / L); // landing times: hop i of cycle m lands at m*L + (i+1)*hopT
    for (let s = 0; s < this.spots.length; s++) {
      let last = -Infinity;
      for (const m of [n - 1, n]) for (let h = 0; h < 2 * this.hops; h++) { if (this.spotOf(h) !== s) continue; const t = m * L + (h + 1) * this.hopT; if (t <= T && t > last) last = t; }
      const live = T - last < this.trail && !(s === to && !air); const sl = this.spots[s].slab; if (sl) sl.setLive?.(live, T - last < 0.1);
    }
  }
  onStomp() { this.springStomp(this.bounceH); }
  onTouch(player) { this.gentlePush(player, 4); }
  animate() { const r = this.rig; r.body.scale.y = 1 + clamp(this.body.vel.y * 0.04, -0.25, 0.25); this.eyeAnim?.(r.eyes); }
  dispose() { for (const s of this.spots || []) { try { if (s.slab) this.ctx.despawn?.(s.slab); } catch (e) {} } }
}
// ====================================================================== 9. Cleaver Chopper (ceiling crusher, giant)
class CleaverChopper extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 0.3 }); const pp = this.props;
    this.n = clamp(Math.round(num(pp.marks, 4)), 2, 8); this.sp = clamp(num(pp.spacing, 2), 1, 6); this.step = clamp(num(pp.step, 1.4), 0.5, 10);
    const ord = String(pp.order ?? '1234').replace(/[^1-8]/g, '').split('').map((d) => +d - 1).filter((d) => d < this.n); this.order = ord.length ? ord : [...Array(this.n).keys()];
    this.stompable = false; this.noContact = true; this.contactDamage = 0; this.unkillable = true; this.diveable = false; this.kY = 5; this.kZ = 0;
  }
  cycleLen() { return this.period(this.step, 2) * this.order.length; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const st = this._cycleLen / this.order.length, c = mod(T, this._cycleLen), i = Math.floor(c / st), q = c - i * st;
    const cur = this.order[i], prev = this.order[(i + this.order.length - 1) % this.order.length];
    const move = Math.min(0.3, st * 0.2), w = Math.min(this.warnT + 0.1, st * 0.3), drop = 0.1, stay = Math.min(0.35, st * 0.2); let y = 4.5, z = cur * this.sp, down = false, warn = 0;
    if (q < move) z = (prev + (cur - prev) * smooth(q / move)) * this.sp;
    else if (q < move + w) warn = (q - move) / w;
    else if (q < move + w + drop) y = 4.5 * (1 - (q - move - w) / drop);
    else if (q < move + w + drop + stay) { y = 0; down = true; }
    else y = 4.5 * smooth((q - move - w - drop - stay) / Math.max(0.05, st - move - w - drop - stay));
    if (down && !this._down) { this.sfx('pound', { pitch: 1.2 }); this.shake(0.15, 120); this.fx('debris', this.worldAt(0, 0.3, z, _v), { count: 8, color: C.wood }); }
    this._down = down; this.kY = y; this.kZ = z; this.warnK = warn; this.telegraph(warn);
    if (y < 1.6) { const p = hero(this.ctx); if (p) { const l = local(this.pos.x, this.pos.z, this.homeYaw, p.pos.x, p.pos.z, _w); if (Math.abs(l.x) < this.sp * 0.55 * this.sc && Math.abs(l.z - z * this.sc) < 0.45 * this.sc + (p.radius ?? 0.4) && p.pos.y < this.pos.y + (y + 2.2) * this.sc) this.hurtPlayer(1, 1.6, this.worldAt(0, 0, z, _v)); } }
  }
  worldAt(lx, ly, lz, out) { LOC(this.homeYaw, lx * this.sc, lz * this.sc, out); out.x += this.pos.x; out.z += this.pos.z; out.y = this.pos.y + ly * this.sc; return out; }
  onStomp() { this.clangStomp(1.5); }
  animate() { const r = this.rig; if (r.knife) { r.knife.position.set(0, 0.3 + this.kY, this.kZ); r.knife.rotation.x = this.warnK ? Math.sin(this.t * 40) * 0.03 : 0; } if (r.shadow) { r.shadow.position.z = this.kZ; r.shadow.material.opacity = 0.08 + 0.45 * (1 - this.kY / 4.5); } }
}
// ====================================================================== 10. Sugar Caravan (platform enemy you ride)
class SugarCaravan extends Structural {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 0.5 }); const pp = this.props;
    this.count = clamp(Math.round(num(pp.count, 4)), 1, 12); this.speed = clamp(num(pp.speed, 1.6), 0.2, 8); this.gap = clamp(num(pp.gap, 1.6), 0.6, 8); this.cube = clamp(num(pp.cube, 1.4), 0.6, 3);
    this.stompable = false; this.noContact = true; this.contactDamage = 0; this.unkillable = true;
  }
  init() {
    this.path = routePath(this.ctx, this.part, this.pos, this.homeYaw); this.L = Math.max(0.5, this.path.length); this.closed = !!this.path.closed || this.props.shape === 'loop' || this.props.shape === 'circle';
    this.ants = []; for (let i = 0; i < this.count; i++) { const a = antMesh(this.ctx.kit); a.scale.setScalar(this.cube / 1.4 * 1.6); this.addFx(a); const s = spawnSlab(this.ctx, 'cube', this.pos, { size: this.cube }); if (s) s.ctrl = this; this.ants.push({ mesh: a, slab: s }); }
  }
  cycleLen() { return this.closed ? this.L / this.speed : 2 * this.L / this.speed; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const o = this._o || (this._o = {}), o2 = this._o2 || (this._o2 = {});
    for (let i = 0; i < this.ants.length; i++) {
      let d = T * this.speed - i * this.gap, s, dir = 1;
      if (this.closed) s = mod(d, this.L); else { const m = mod(d, 2 * this.L); s = m <= this.L ? m : 2 * this.L - m; dir = m <= this.L ? 1 : -1; }
      this.path.at(s, o); this.path.at(clamp(s + 0.1 * dir, 0, this.L), o2); const gy = this.groundY(o.x, o.z, o.y + 0.4, 0.6, 2) ?? o.y; const yaw = Math.atan2(o2.x - o.x, o2.z - o.z) || 0;
      const A = this.ants[i]; A.mesh.position.set(o.x, gy, o.z); A.mesh.rotation.y = yaw; A.mesh.children.forEach((c, k) => { if (k >= 3 && k < 9) c.rotation.x = Math.sin(this.t * 16 + k) * 0.4; });
      if (A.slab && A.slab.alive !== false) A.slab.setPose(_v.set(o.x, gy + 0.32 * this.cube / 1.4 * 1.6 + Math.abs(Math.sin(this.t * 8 + i)) * 0.03, o.z), yaw);
    }
  }
  dispose() { for (const a of this.ants || []) { try { if (a.slab) this.ctx.despawn?.(a.slab); } catch (e) {} } }
  onRespawnHide() { for (const a of this.ants || []) a.slab?.setLive?.(false); }
  onRevive() { for (const a of this.ants || []) a.slab?.setLive?.(true, true); }
}
// ====================================================================== 11. Jelly Guard (shield / needs a trick: heat)
class JellyGuard extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.65, height: 1.3, bounce: 4.5 }); const pp = this.props;
    this.w = clamp(num(pp.width, 4), 0.5, 30); this.d = clamp(num(pp.depth, 4), 0.5, 30); this.speed = clamp(num(pp.speed, 1.4), 0.2, 8); this.melt = 0; this.stompable = false; this.contactDamage = 1;
  }
  init() { const lp = [[0, 0], [this.w, 0], [this.w, this.d], [0, this.d], [0, 0]]; let acc = 0; this.nodes = lp.map((p, i) => { if (i) acc += Math.hypot(p[0] - lp[i - 1][0], p[1] - lp[i - 1][1]); return { x: p[0], z: p[1], s: acc }; }); this.L = acc; }
  cycleLen() { return this.L / this.speed; }
  clockStep(T, dt) {
    const s = mod(T * this.speed, this.L); let k = 1; while (k < this.nodes.length - 1 && this.nodes[k].s < s) k++; const a = this.nodes[k - 1], b = this.nodes[k]; const u = (s - a.s) / Math.max(1e-3, b.s - a.s);
    const lx = a.x + (b.x - a.x) * u, lz = a.z + (b.z - a.z) * u; LOC(this.homeYaw, lx * this.sc, lz * this.sc, _w); const x = this.home.x + _w.x, z = this.home.z + _w.z, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, this.homeYaw + Math.atan2(b.x - a.x, b.z - a.z), dt, { turnRate: 8 });
    if ((this._hT = (this._hT ?? 0) - dt) <= 0) { this._hT = 0.25; if (heatAtLocal(this.ctx, this.center(_v)) > 0.45) this.melt = Math.max(this.melt, 4); }
    if (this.melt > 0) { this.melt -= dt; if (this.melt <= 0) { this.sfx('spring', { pitch: 0.6 }); this.fx('sparkle', this.center(), { count: 6, color: C.jelly }); } }
    this.stompable = this.melt > 0;
  }
  onHit(hit, ctx) { const el = hit?.element || hit?.kind; if (el === 'fire') { this.melt = 4; this.fx('smoke', this.center(), { count: 6 }); this.sfx('fire', { volume: 0.4 }); return true; } return super.onHit(hit, ctx); }
  onStomp(player, ctx) { if (this.melt > 0) return super.onStomp(player, ctx); this.springStomp(this.bounceH); }
  animate() { const r = this.rig, m = this.melt > 0; r.body.scale.set(m ? 1.15 : 1, m ? 0.72 + Math.sin(this.t * 14) * 0.05 : 1 + Math.sin(this.t * 6) * 0.03, m ? 1.15 : 1); r.helm.visible = !m; this.eyeAnim?.(r.eyes); }
}
// ====================================================================== 12. Pepper Mortar (projectile lobber)
class PepperMortar extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.5 }); const pp = this.props;
    this.n = clamp(Math.round(num(pp.marks, 3)), 1, 8); this.sp = clamp(num(pp.spacing, 3), 1, 12); this.first = clamp(num(pp.first, 3), 1, 30); this.every = clamp(num(pp.every, 1.6), 0.4, 20); this.flight = clamp(num(pp.flight, 1.2), 0.4, 4);
  }
  init() {
    const kit = this.ctx.kit; this.marks = []; const f = fwd(this.homeYaw, _v);
    for (let i = 0; i < this.n; i++) { const dd = (this.first + i * this.sp) * this.sc; const x = this.home.x + f.x * dd, z = this.home.z + f.z * dd; const y = this.groundY(x, z, this.home.y + 3, 3, 8) ?? this.home.y; const m = decal(kit, 1.1 * this.sc, 0x1b1530, 0.14); m.position.set(x, y + 0.03, z); this.addFx(m); this.marks.push({ x, y, z, m }); }
    this.shells = []; const g = new THREE.SphereGeometry(0.22 * this.sc, 10, 8), mat = kit.mat(C.pepper); for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(g, mat); s.visible = false; this.addFx(s); this.shells.push(s); }
  }
  cycleLen() { return this.period(this.every, 2) * this.n; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const st = this._cycleLen / this.n; const k0 = Math.floor(T / st);
    const mz = this.center(_w).add(_v.set(Math.sin(this.homeYaw) * 0.4, 0.55 * this.sc, Math.cos(this.homeYaw) * 0.4)); let used = 0; this.targetK = -1;
    for (const m of this.marks) m.m.material.opacity = 0.14;
    for (let k = k0 - 3; k <= k0 + 1; k++) {
      const tf = k * st, u = (T - tf) / this.flight, mk = this.marks[mod(k, this.n)]; if (!mk) continue;
      if (u > -this.warnT / this.flight && u < 0) mk.m.material.opacity = 0.14 + 0.4 * (1 + u * this.flight / this.warnT);
      if (u >= 0 && u < 1) { mk.m.material.opacity = 0.3 + 0.4 * u; const s = this.shells[used++]; if (s) { s.visible = true; s.position.set(mz.x + (mk.x - mz.x) * u, mz.y + (mk.y - mz.y) * u + 4 * (2 + this.sp * 0.4) * u * (1 - u), mz.z + (mk.z - mz.z) * u); } }
      if (u >= 1 && u < 1 + 0.3 / this.flight) { if (this._boom !== k) { this._boom = k; this.fx('dust', _v.set(mk.x, mk.y + 0.2, mk.z), { count: 10, color: 0x444444 }); this.sfx('pop', { pitch: 0.6 }); } const p = hero(this.ctx); if (p && Math.hypot(p.pos.x - mk.x, p.pos.z - mk.z) < 1.2 * this.sc && Math.abs(p.pos.y - mk.y) < 1.2) this.hurtPlayer(1, 1, _v.set(mk.x, mk.y, mk.z)); }
      if (u >= 0 && u < 0.05 && this._fired !== k) { this._fired = k; this.sfx('boom', { pitch: 1.8, volume: 0.4 }); this.poke(-0.6); }
    }
    for (let i = used; i < this.shells.length; i++) this.shells[i].visible = false;
    const tNext = (k0 + 1) * st - T; this.telegraph(tNext < this.warnT ? 1 - tNext / Math.max(1e-3, this.warnT) : 0);
  }
  animate() { const r = this.rig; if (r.crank) r.crank.rotation.y = this.t * 3; this.eyeAnim?.(r.eyes); }
}
// ====================================================================== 13. Echo Eclair (chaser: replays your path)
class EchoEclair extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.8 }); this.delay = clamp(num(this.props.delay, 2.5), 0.5, 15); this.buf = []; this.started = false; this.sample = 0; }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const p = hero(this.ctx); const now = this.ctx.time ?? T;
    if (p && !this.started && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < num(this.props.wake, 6) && !p.dead) { this.started = true; this.t0 = now; this.buf.length = 0; this.sfx('blip', { pitch: 0.8 }); this.showAlert?.(0.6); }
    if (this.started && p && (this.sample -= dt) <= 0) { this.sample = 1 / 30; this.buf.push(now, p.pos.x, p.pos.y, p.pos.z); if (this.buf.length > 4 * 30 * 30) this.buf.splice(0, 4 * 30); }
    let x = this.home.x, y = this.home.y, z = this.home.z, yaw = this.homeYaw;
    if (this.started) {
      const want = now - this.delay; const b = this.buf; let i = 0; while (i + 4 < b.length && b[i + 4] <= want) i += 4;
      if (b.length && b[i] <= want) { x = b[i + 1]; y = b[i + 2]; z = b[i + 3]; const dx = x - this.pos.x, dz = z - this.pos.z; yaw = Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : this.yaw; this.walkingK = Math.min(1, Math.hypot(dx, dz) / Math.max(1e-3, dt) / 4); }
    }
    this.place(x, y, z, yaw, dt, { turnRate: 14, air: true });
    if (p?.dead && this.started) { this.started = false; this.buf.length = 0; }
    this.telegraph(this.started && now - this.t0 < this.delay ? (now - this.t0) / this.delay : 0);
  }
  revive() { this.started = false; this.buf.length = 0; super.revive(); }
  animate() { const r = this.rig; r.body.rotation.z = Math.sin(this.t * 14) * 0.08 * (this.walkingK || 0); r.body.position.y = Math.abs(Math.sin(this.t * 10)) * 0.06 * (this.walkingK || 0); this.eyeAnim?.(r.eyes); }
}

// ====================================================================== helper: platform slab posed by a controller
class Slab extends Mech {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.live = true; this.kind = part.props?.shape || 'toast'; }
  setLive(on, pop) { if (on === this.live) return; this.live = on; this.object3D.visible = on; this.setCollidersEnabled(on); if (on && pop) { this.burst('poof', this.pos.clone(), { count: 5 }); } }
  step(dt) { if (this.kind === 'dumpling' && this.live) this.object3D.position.y = this.pos.y + Math.sin(this.t * 3) * 0.03; }
}
const slabSize = (part) => { const k = part.props?.shape; const s = clamp(num(part.props?.size, 1.4), 0.4, 4); return k === 'toast' ? [1.1, 0.24, 0.9] : k === 'dumpling' ? [1.5, 0.5, 1.5] : [s, s * 0.8, s]; };
export const cwSlab = {
  id: 'crumb_cw_slab', category: 'contraptions', label: 'Clockwork Platform', description: 'A toast, sugar cube or dumpling platform moved by a crumb clockwork enemy (placed by it, not by hand).',
  hidden: true, size: [1.2, 0.3, 1.2], scaleMode: 'none', franchise: 'crumb', tags: ['kitchen', 'platform', 'helper'], props: { shape: { type: 'select', label: 'Shape', options: ['toast', 'cube', 'dumpling'], default: 'toast' }, size: { type: 'number', label: 'Size', default: 1.4, min: 0.4, max: 4, step: 0.1 } },
  buildMesh: (part, kit) => { const k = part.props?.shape; const [w, h] = slabSize(part); if (k === 'toast') return toastSlice(kit, 1.1, 0.24, 0.9); if (k === 'dumpling') { const g = buildDumpling(kit, 1.5); return g; } const g = sugarCube(kit, w); return g; },
  colliders: (part) => { const [w, h, d] = slabSize(part); return part.props?.shape === 'dumpling' ? [oneWay(w, h * 0.7, d)] : [box(w, h, d)]; },
  create: (part, ctx) => new Slab(part, ctx),
};

// ====================================================================== defs
const routeProps = (len = 10) => ({
  shape: S('Route', ['line', 'loop', 'circle', 'track'], 'line', 'Line: straight ahead. Loop: a rectangle. Circle: round the part. Track: a named Path Track'),
  length: N('Line length (m)', len, 1, 64, 0.5, 'Route length for Line'), width: N('Loop width (m)', 6, 1, 64, 0.5, 'Loop rectangle width'), depth: N('Loop depth (m)', 4, 1, 64, 0.5, 'Loop rectangle depth'),
  radius: N('Circle radius (m)', 3, 0.5, 32, 0.25, 'Circle radius'), track: T('Track name', '', 'Name of a Path Track to follow (Route = Track)'),
});
const fwdLine = (L, c = 0x7fd3ff) => gLine([[0, 0.1, 0], [0, 0.1, L]], c);
function gRoute(part) { const pp = part.props || {}; const sh = pp.shape || 'line'; if (sh === 'loop') { const w = num(pp.width, 6) / 2, d = num(pp.depth, 4) / 2; return gLine([[-w, 0.1, -d], [-w, 0.1, d], [w, 0.1, d], [w, 0.1, -d], [-w, 0.1, -d]]); } if (sh === 'circle') return gCircle(num(pp.radius, 3), 0.1, 0x7fd3ff); return fwdLine(num(pp.length, 10)); }

export const CLOCKWORK = [
  CWD({ id: 'crumb_rolling_pin_patrol', label: 'Rolling Pin Patrol', touch: 'HX', role: 'floor hazard', size3: 'large', size: [4, 0.9, 1], tags: ['rolling pin', 'lane', 'roll'],
    description: 'A grumpy rolling pin rolls up and down its lane, flattening everything; jump over it as it comes. Pauses and wobbles at each end.',
    props: { range: N('Lane length (m)', 6, 1, 40, 0.5, 'How far it rolls before rolling back'), speed: N('Speed (m/s)', 2.5, 0.3, 12, 0.1, 'Rolling speed'), pause: N('Pause at ends (s)', 0.6, 0, 5, 0.1, 'Rest at each end of the lane'), width: N('Width (m)', 4, 1, 16, 0.5, 'Length of the pin across the lane') },
    buildMesh: (part, kit) => buildPin(part, kit), create: (part, ctx) => new RollingPin(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 6), 0xff6b6b) }),
  CWD({ id: 'crumb_toast_popper', label: 'Toast Popper', touch: 'PX', role: 'timed platform you ride', size3: 'normal', size: [1.4, 1.1, 1.0], tags: ['toaster', 'toast', 'pop', 'lift'],
    description: 'A toaster that pops a slice of toast up on a timer: ride the toast to the top, hop off before it drops. The slots glow red just before it pops.',
    props: { period: N('Every (s)', 3.5, 1.5, 30, 0.1, 'Seconds per pop'), height: N('Pop height (m)', 3, 0.5, 12, 0.25, 'How high the toast rises'), hang: N('Hang time (s)', 1.2, 0.2, 10, 0.1, 'How long the toast stays up') },
    colliders: () => [box(1.4, 1.0, 1.0)],
    buildMesh: (part, kit) => buildToaster(kit), create: (part, ctx) => new ToastPopper(part, ctx), editorGizmo: (part) => gLine([[0, 1, 0], [0, 1 + num(part.props?.height, 3), 0]], 0xffd23f) }),
  CWD({ id: 'crumb_pea_stream', label: 'Pea Stream', touch: 'HS', role: 'swarm', size3: 'tiny', size: [0.9, 0.8, 1.2], scaleMode: 'none', tags: ['peas', 'stream', 'swarm', 'rattle'],
    description: 'A pea pod that rolls peas down its route in single file with exact gaps. Slip through a gap or stomp a pea to pop it (the stream keeps coming).',
    props: { ...routeProps(10), speed: N('Speed (m/s)', 3, 0.3, 16, 0.1, 'Rolling speed'), gap: N('Gap (s)', 0.6, 0.15, 6, 0.05, 'Seconds between peas (line routes)'), count: N('Peas (loops)', 8, 1, 32, 1, 'How many peas on a loop or circle route') },
    buildMesh: (part, kit) => buildPeaPod(kit), create: (part, ctx) => new PeaStream(part, ctx), editorGizmo: (part) => gRoute(part), cw: { noRespawn: true } }),
  CWD({ id: 'crumb_meatball_orbit', label: 'Meatball Orbit', touch: 'HB', role: 'area denial', size3: 'large', size: [2, 1, 2], scaleMode: 'none', tags: ['meatball', 'spaghetti', 'orbit', 'rotating bar'],
    description: 'Meatballs on spaghetti arms sweep round a plate. Touching a meatball from the side hurts; landing on top bounces you.',
    props: { radius: N('Arm length (m)', 3, 1, 12, 0.25, 'Distance from the plate to the outer meatball'), arms: N('Arms', 2, 1, 6, 1, 'Number of spaghetti arms'), balls: N('Meatballs per arm', 1, 1, 4, 1, 'Meatballs along each arm (1.1 m apart)'), period: N('Turn time (s)', 5, 0.8, 60, 0.1, 'Seconds per full turn'), dir: S('Turns', ['left', 'right'], 'left', 'Direction of turn') },
    buildMesh: (part, kit) => buildMeatHub(part, kit), create: (part, ctx) => new MeatballOrbit(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.radius, 3)), cw: { noRespawn: true } }),
  CWD({ id: 'crumb_whisk_top', label: 'Whisk Top', touch: 'HS', role: 'gap guard', size3: 'normal', size: [1, 1.3, 1], tags: ['whisk', 'top', 'spin', 'dash', 'bridge'],
    description: 'A whisk that spins up, dashes to its far mark, rests dizzy, then dashes back: perfect for guarding a narrow bridge. Spinning it hurts; stomp it while it rests.',
    props: { dashLen: N('Dash length (m)', 6, 1, 40, 0.5, 'Distance between its two marks (stops early at ledges)'), dashSpeed: N('Dash speed (m/s)', 10, 2, 30, 0.5, 'Dash speed'), rest: N('Rest (s)', 1.4, 0.3, 10, 0.1, 'Dizzy rest at each mark (stompable)') },
    buildMesh: (part, kit) => buildWhiskTop(kit), create: (part, ctx) => new WhiskTop(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.dashLen, 6), 0xffa04a) }),
  CWD({ id: 'crumb_egg_timer', label: 'Egg Timer', touch: 'SH', role: 'escort / patrol', size3: 'normal', size: [1, 1.3, 1], tags: ['egg', 'timer', 'ring', 'patrol', 'countdown'],
    description: 'A wind-up egg timer that patrols its beat while its dial counts down; at zero it stops and rings a shock ring that spreads along the floor (jump it), then rewinds and walks on.',
    props: { range: N('Walk distance (m)', 5, 0.5, 40, 0.5, 'How far it walks each way'), speed: N('Speed (m/s)', 1.5, 0.2, 8, 0.1, 'Walking speed'), fuse: N('Countdown (s)', 4, 1, 60, 0.5, 'Seconds of walking between rings'), ring: N('Ring radius (m)', 3.5, 1, 12, 0.25, 'How far the ring spreads') },
    buildMesh: (part, kit) => buildEggTimer(kit), create: (part, ctx) => new EggTimer(part, ctx), editorGizmo: (part) => gGroup(fwdLine(num(part.props?.range, 5)), gCircle(num(part.props?.ring, 3.5), 0.1, 0xffd23f)) }),
  CWD({ id: 'crumb_kettle_puffer', label: 'Kettle Puffer', touch: 'X', role: 'launcher / timed lift', size3: 'large', size: [2.2, 2.4, 2.4], scaleMode: 'none', tags: ['kettle', 'steam', 'updraft', 'lift', 'launcher'],
    description: 'A kettle that whistles, then blows a tall steam column from its spout on a timer: step into the steam to be carried up to high ledges. Set Scalding to turn the steam into a hazard instead.',
    props: { period: N('Every (s)', 4, 1, 60, 0.1, 'Seconds per puff'), up: N('Puff length (s)', 1.6, 0.3, 30, 0.1, 'How long the steam blows'), lift: N('Lift (m/s)', 8, 2, 40, 0.5, 'Upward speed of the steam'), column: N('Column height (m)', 7, 2, 40, 0.5, 'Height of the steam column'), scald: B('Scalding', false, 'On: the steam hurts instead of lifting') },
    colliders: () => [cyl(1.0, 1.7)],
    buildMesh: (part, kit) => buildKettlePuffer(kit), create: (part, ctx) => new KettlePuffer(part, ctx), editorGizmo: (part) => gLine([[0, 1.5, 1.6], [0, 1.5 + num(part.props?.column, 7), 1.6]], 0xffffff), cw: { noRespawn: true } }),
  CWD({ id: 'crumb_dumpling_hopper', label: 'Dumpling Hopper', touch: 'BP', role: 'stepping stone / bounceable', size3: 'normal', size: [1.3, 0.9, 1.3], bounce: 4, tags: ['dumpling', 'hop', 'soup', 'trail', 'springboard'],
    description: 'A plump dumpling that hops a fixed line of spots and back. Each landing leaves a floating dumpling platform for a few seconds (great over soup). Stomp it to spring high.',
    props: { hops: N('Hops each way', 3, 1, 12, 1, 'Spots along its line'), dist: N('Hop length (m)', 2.5, 0.5, 10, 0.25, 'Distance between spots'), height: N('Hop height (m)', 1.6, 0.2, 8, 0.1, 'Arc height'), hopTime: N('Hop time (s)', 0.9, 0.3, 5, 0.05, 'Seconds per hop'), trail: N('Platforms last (s)', 3, 0, 30, 0.5, 'How long a landing platform floats (0 = none)'), bounce: N('Bounce height (m)', 4, 1, 12, 0.25, 'Height of the stomp bounce') },
    buildMesh: (part, kit) => buildDumplingHopper(kit), create: (part, ctx) => new DumplingHopper(part, ctx), editorGizmo: (part) => { const n = num(part.props?.hops, 3), d = num(part.props?.dist, 2.5); const g = gGroup(fwdLine(n * d)); for (let k = 0; k <= n; k++) { const c = gCircle(0.6, 0.1, 0xffd23f, 16); c.position.z = k * d; g.add(c); } return g; }, cw: { noRespawn: true } }),
  CWD({ id: 'crumb_cleaver_chopper', label: 'Cleaver Chopper', touch: 'HX', role: 'ceiling crusher', size3: 'giant', size: [3, 5.5, 8], scaleMode: 'none', tags: ['knife', 'cleaver', 'chop', 'crusher', 'cutting board'],
    description: 'A giant cleaver over a cutting board chops its marks in a set order (for example 1-3-2-4). Its shadow darkens the next mark first: stand on a mark it just left.',
    props: { marks: N('Marks', 4, 2, 8, 1, 'Number of chopping marks along the board'), spacing: N('Mark size (m)', 2, 1, 6, 0.25, 'Length of each mark'), order: T('Order', '1234', 'Digits 1-8: the order it chops in, repeated forever'), step: N('Seconds per chop', 1.4, 0.5, 10, 0.1, 'Time from one chop to the next') },
    buildMesh: (part, kit) => buildChopper(part, kit), create: (part, ctx) => new CleaverChopper(part, ctx), cw: { noRespawn: true },
    editorGizmo: (part) => { const n = num(part.props?.marks, 4), sp = num(part.props?.spacing, 2); const g = gGroup(); for (let i = 0; i < n; i++) { const c = gCircle(sp * 0.45, 0.3, 0xff6b6b, 20); c.position.z = i * sp; g.add(c); } return g; } }),
  CWD({ id: 'crumb_sugar_caravan', label: 'Sugar Caravan', touch: 'P', role: 'platform enemy you ride', size3: 'tiny', size: [1.4, 0.6, 1.4], scaleMode: 'none', tags: ['ants', 'sugar cube', 'caravan', 'moving platform', 'ride'],
    description: 'A line of tiny ants marching their route, each carrying a sugar cube on its back: hop from cube to cube to ride across. They turn round at the end of a line route.',
    props: { ...routeProps(10), count: N('Ants', 4, 1, 12, 1, 'How many cube-carriers'), speed: N('Speed (m/s)', 1.6, 0.2, 8, 0.1, 'Marching speed'), gap: N('Spacing (m)', 1.6, 0.6, 8, 0.1, 'Distance between ants'), cube: N('Cube size (m)', 1.4, 0.6, 3, 0.1, 'Size of each sugar cube') },
    buildMesh: (part, kit) => buildCaravan(kit), create: (part, ctx) => new SugarCaravan(part, ctx), editorGizmo: (part) => gRoute(part), cw: { noRespawn: true } }),
  CWD({ id: 'crumb_jelly_guard', label: 'Jelly Guard', touch: 'BHS', role: 'shield / needs a trick', size3: 'normal', size: [1.3, 1.4, 1.3], bounce: 4.5, tags: ['jelly', 'guard', 'shield', 'heat', 'melt', 'trick'],
    description: 'A wobbly jelly sentry walking a square. Its set jelly bounces stomps off and its side stings. The trick: heat it (a lit hob on its beat, a fire weapon, a Chili Charm) and it goes soft for 4 s: stomp it then.',
    props: { width: N('Square width (m)', 4, 0.5, 30, 0.5, 'Side of its walk (to the right)'), depth: N('Square depth (m)', 4, 0.5, 30, 0.5, 'Side of its walk (forward)'), speed: N('Speed (m/s)', 1.4, 0.2, 8, 0.1, 'Walking speed'), bounce: N('Bounce height (m)', 4.5, 1, 12, 0.25, 'How high a stomp on set jelly throws you') },
    buildMesh: (part, kit) => buildJellyGuard(kit), create: (part, ctx) => new JellyGuard(part, ctx),
    editorGizmo: (part) => { const w = num(part.props?.width, 4), d = num(part.props?.depth, 4); return gLine([[0, 0.1, 0], [w, 0.1, 0], [w, 0.1, d], [0, 0.1, d], [0, 0.1, 0]]); } }),
  CWD({ id: 'crumb_pepper_mortar', label: 'Pepper Mortar', touch: 'HS', role: 'projectile lobber', size3: 'normal', size: [1, 1.8, 1], tags: ['pepper', 'mortar', 'lob', 'shells', 'marks'],
    description: 'A pepper mill that lobs peppercorn shells onto marked spots in front of it, one mark after another. A mark darkens before its shell lands. Stomp the mill to stop it.',
    props: { marks: N('Marks', 3, 1, 8, 1, 'Spots it shells, in order'), first: N('First mark (m)', 3, 1, 30, 0.5, 'Distance to the nearest mark'), spacing: N('Mark spacing (m)', 3, 1, 12, 0.5, 'Distance between marks'), every: N('Every (s)', 1.6, 0.4, 20, 0.1, 'Seconds between shots'), flight: N('Flight time (s)', 1.2, 0.4, 4, 0.1, 'Seconds a shell is in the air') },
    buildMesh: (part, kit) => buildMortar(kit), create: (part, ctx) => new PepperMortar(part, ctx),
    editorGizmo: (part) => { const g = gGroup(); const n = num(part.props?.marks, 3), f = num(part.props?.first, 3), s = num(part.props?.spacing, 3); for (let i = 0; i < n; i++) { const c = gCircle(1.1, 0.1, 0xff6b6b, 20); c.position.z = f + i * s; g.add(c); } return g; } }),
  CWD({ id: 'crumb_echo_eclair', label: 'Echo Eclair', touch: 'HS', role: 'chaser', size3: 'normal', size: [0.8, 0.9, 1.3], tags: ['eclair', 'echo', 'chaser', 'shadow', 'follow'],
    description: 'Wakes when you come near, then follows your exact footsteps a few seconds behind you. Keep moving and it never catches you; stop or double back and it bumps into you. Stomp it from a ledge it is about to cross.',
    props: { delay: N('Delay (s)', 2.5, 0.5, 15, 0.25, 'How far behind you it walks'), wake: N('Wakes within (m)', 6, 1, 40, 0.5, 'Distance at which it starts following') },
    buildMesh: (part, kit) => buildEclair(kit), create: (part, ctx) => new EchoEclair(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.wake, 6), 0.1, 0xffd23f) }),
];
export const CLOCKWORK_IDS = CLOCKWORK.map((d) => d.id);
