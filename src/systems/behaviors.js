import {surfaceContact,turnsEnemies} from '../play/surfaceMoon.js';
import {markOnPlanet} from '../play/orbits.js';
// Wave 1 stream V1-10 (Behaviours) owns. PLAN3 3.3: `$ai` behaviour presets for ANY enemy, aggro modes, territories with
// leash, facing rules and clockwork determinism. Hooked by src/parts/enemies_base.js (EnemyBase), so every enemy that extends
// EnemyBase (meadow + every franchise kit) accepts `$ai` with no per-enemy code.
//
// $ai (part.props.$ai) = {
//   mode:   'native' | 'path' | 'pace' | 'loop' | 'circle' | 'sentry' | 'timed' | 'hop' | 'guard'      (AI_MODES)
//   aggro:  'native' | 'never' | 'inZone'      default: 'never' for every non-native mode, 'native' for native     (AI_AGGRO)
//   facing: 'travel' | 'fixed' | 'player'      default 'travel'                                                    (AI_FACING)
//   zone:   '<territory name>'                 named `territory` volume; '' = auto (a territory containing home)
//   leash:  m                                  max distance from home (0 = none; guard/chase layers pick a sensible one)
//   speed (m/s, default 2), pause (s at path ends / nodes), period (s per cycle: circle 6, sentry 3, timed 2, hop 1 per hop),
//   phase (0..1 of a cycle), delay (s before the clock starts),
//   range (pace: metres each way, 3), pts ([[x,y,z],..] path points relative to home, world axes), track ('<path_track name>'),
//   closed (path: loop instead of there-and-back), repeat ('pingpong'|'loop'|'once'), radius (circle 3, guard alert 5),
//   dir (circle: 1 = turns left, -1 = right), arc (sentry sweep in degrees, 90), sight (notice range, 6),
//   act (timed: 'hop'|'lunge'|'spin'|'shoot'|'native'), dist / height / hops (hop: metres per hop, arc height, hops each way),
//   ledge ('turn'|'ignore': pace clips its range at ledges and walls), fly (no ground snapping; default = enemy has no gravity),
//   sync ('time'|'beat') + beats (cycle = beats of the level BPM), warn (telegraph seconds, 0.4),
//   onExit ('turn'|'home'|'stuck', overrides the territory), channel (sentry: pulsed when it spots the hero),
//   origin ([x,y,z] world anchor for pts instead of home; formations), center ([x,y,z] world circle centre; formations)
// }
//
// Clockwork: every non-native pattern (path pace loop circle sentry timed hop) is a PURE function of the behaviour clock
//   T = (ctx.time - delay) * k + phase * cycle       (k = 1 unless a rule stops / reverses it)
// so a restart, a replay or any frame rate gives the same positions (dev/qa/v1_ai.determinism.mjs). Ground height comes from
// the collision world (deterministic for a deterministic level). No Math.random anywhere in this module.
// Pattern enemies are kinematic (no gravity / knockback); model, animation, stomp and contact rules are the enemy's own.
// With aggro 'inZone' / 'native' a pattern enemy notices the hero (sight), chases inside its territory / leash, then walks back
// to where its clock says it should be and resumes the pattern in sync. guard is reactive by design.
//
// API
//   normalizeAI(spec) -> filled copy (never throws)          isClockwork(spec) -> true when positions are a pure f(time)
//   attachBehavior(enemy, spec, ctx) -> Behavior | null       (EnemyBase calls it; null for an empty native spec)
//   Behavior: { spec, mode, kinematic, update(dt, ctx) -> handled, afterPhysics(dt), allowTarget(), onRuleAction(verb, args),
//               clock, zone, dispose() }
//   Clock(ctx, offset)                                         rule-controllable deterministic clock (stop/start/reverse/setSpeed)
//   Territories: registerTerritory(ctx, t) / unregisterTerritory(ctx, t) / findTerritory(ctx, name) / territoryAt(ctx, pos) /
//                territories(ctx)   (t = territory entity from src/parts/volumes.js: name, contains(p, inset), clampInside(p, inset))
//   Pure pattern helpers (editor previews, Wave 2 scrub slider): buildTimeline, evalTimeline, pingpong, evalCircle, evalSentry,
//   evalTimed, evalHop, previewPoints(part, def) -> [{x,y,z}] ghost ribbon, aiGizmo(part) -> THREE.Object3D (editor overlay).
import * as THREE from 'three';
import { AI_MODES, AI_AGGRO, AI_FACING } from '../core/constants.js';
import { makePath } from '../motion/Path.js';

const TAU = Math.PI * 2;
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v !== '' && Number.isFinite(+v) ? +v : d));
const posNum = (v, d) => { const n = num(v, d); return n > 0 ? n : d; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const wrapA = (a) => { a = mod(a + Math.PI, TAU); return a - Math.PI; };
const approachAngle = (a, b, step) => { const d = wrapA(b - a); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; };
const yawOf = (x, z) => Math.atan2(x, z);
const smooth = (t) => t * t * (3 - 2 * t);

export const CLOCKWORK_MODES = ['path', 'pace', 'loop', 'circle', 'sentry', 'timed', 'hop'];
export const TIMED_ACTS = ['hop', 'lunge', 'spin', 'shoot', 'native'];
export const EXIT_MODES = ['turn', 'home', 'stuck'];
const PERIOD_DEFAULT = { circle: 6, sentry: 3, timed: 2, hop: 1 };

// ------------------------------------------------------------------ spec
export function normalizeAI(spec) {
  const raw = spec && typeof spec === 'object' ? spec : {};
  const s = { ...raw };
  s.mode = AI_MODES.includes(s.mode) ? s.mode : 'native';
  const nonNative = s.mode !== 'native';
  s.aggroExplicit = AI_AGGRO.includes(raw.aggro);
  s.aggro = s.aggroExplicit ? raw.aggro : nonNative ? 'never' : 'native';
  s.facing = AI_FACING.includes(s.facing) ? s.facing : 'travel';
  s.speed = posNum(s.speed, s.mode === 'guard' ? 3 : 2);
  s.pause = Math.max(0, num(s.pause, s.mode === 'pace' ? 0.3 : 0));
  s.period = Math.max(0.1, posNum(s.period, PERIOD_DEFAULT[s.mode] ?? 2));
  s.phase = num(s.phase, 0); s.delay = Math.max(0, num(s.delay, 0));
  s.range = Math.max(0, num(s.range, 3));
  s.radius = Math.max(0.25, num(s.radius, s.mode === 'guard' ? 5 : 3));
  s.dir = num(s.dir, 1) < 0 ? -1 : 1;
  s.arc = clamp(num(s.arc, 90), 0, 360);
  s.sight = Math.max(0, num(s.sight, 6));
  s.leash = Math.max(0, num(s.leash, 0));
  s.act = TIMED_ACTS.includes(s.act) ? s.act : 'hop';
  s.dist = Math.max(0.25, num(s.dist, 2)); s.height = Math.max(0, num(s.height, 1.2)); s.hops = Math.max(1, Math.round(num(s.hops, 3)));
  s.ledge = s.ledge === 'ignore' ? 'ignore' : 'turn';
  s.repeat = ['pingpong', 'loop', 'once'].includes(s.repeat) ? s.repeat : (s.mode === 'loop' || s.closed ? 'loop' : 'pingpong');
  s.closed = s.mode === 'loop' || s.repeat === 'loop' && s.closed !== false;
  s.sync = s.sync === 'beat' ? 'beat' : 'time'; s.beats = Math.max(0.25, num(s.beats, 4));
  s.warn = clamp(num(s.warn, 0.4), 0, 2);
  s.zone = typeof s.zone === 'string' ? s.zone.trim() : (s.zone && typeof s.zone === 'object' ? s.zone : '');
  s.onExit = EXIT_MODES.includes(s.onExit) ? s.onExit : '';
  s.channel = typeof s.channel === 'string' ? s.channel : '';
  if (s.pts != null && !(Array.isArray(s.pts) && s.pts.length)) delete s.pts;
  if (typeof s.track !== 'string') delete s.track;
  return s;
}
export function isClockwork(spec) { const s = normalizeAI(spec); return CLOCKWORK_MODES.includes(s.mode) && s.aggro === 'never'; }

// ------------------------------------------------------------------ clock
// W3-09: a Beat Conductor (challenge kit) installs ctx.beat = {bpm, ...}; it wins over the music / level setting
export function levelBpm(ctx) { return posNum(ctx?.beat?.bpm, posNum(ctx?.music?.bpm, posNum(ctx?.level?.settings?.bpm, 120))); }
// Deterministic clock driven by ctx.time. Rule verbs rebase it, so the result stays exact (no accumulated dt).
export class Clock {
  constructor(ctx, offset = 0, delay = 0) { this.ctx = ctx; this.k = 1; this.running = true; this.delay = delay; this.T0 = offset; this.base = 0; }
  _t() { const t = this.ctx && Number.isFinite(this.ctx.time) ? this.ctx.time : 0; return Math.round(t * 1e9) / 1e9; } // identical cycle boundaries across substep rates
  now() { const t = this._t(); if (this.base === 0 && this.k === 1 && this.running) return this.T0 + Math.max(0, t - this.delay); return this.T0 + (this.running ? (t - this.base) * this.k : 0); }
  rebase() { const n = this.now(); this.T0 = n; this.base = Math.max(this._t(), 1e-9); this.delay = 0; }
  stop() { this.rebase(); this.running = false; }
  start() { this.rebase(); this.running = true; }
  reverse() { this.rebase(); this.k = -this.k; }
  setSpeed(k) { this.rebase(); this.k = (this.k < 0 ? -1 : 1) * Math.max(0, num(k, 1)); }
}

// ------------------------------------------------------------------ timelines (path / pace / loop): pure
// nodeS: arc length of each node; waits: seconds at each node (number or array). Returns {cycle, segs[{t0,t1,s0,s1}], once}.
export function buildTimeline(nodeS, L, { closed = false, repeat = 'pingpong', speed = 2, waits = 0, endWait = 0 } = {}) {
  const n = nodeS.length; const segs = []; let t = 0; speed = Math.max(0.01, speed);
  const W = (i) => Math.max(0, Array.isArray(waits) ? num(waits[i], 0) : num(waits, 0));
  const move = (s0, s1) => { const d = Math.abs(s1 - s0); if (d <= 1e-9) return; const dt = d / speed; segs.push({ t0: t, t1: t + dt, s0, s1 }); t += dt; };
  const wait = (s, w) => { if (w > 1e-9) { segs.push({ t0: t, t1: t + w, s0: s, s1: s, wait: true }); t += w; } };
  if (L <= 1e-9 || n < 2 && !closed) { segs.push({ t0: 0, t1: 1, s0: 0, s1: 0, wait: true }); return { cycle: 1, segs, once: false, L: 0 }; }
  if (closed) {
    for (let i = 0; i < n; i++) { move(nodeS[i], i + 1 < n ? nodeS[i + 1] : L); wait(i + 1 < n ? nodeS[i + 1] : L, W((i + 1) % n)); }
  } else {
    for (let i = 0; i < n - 1; i++) { move(nodeS[i], nodeS[i + 1]); wait(nodeS[i + 1], W(i + 1) + (i + 1 === n - 1 ? endWait : 0)); }
    if (repeat !== 'once') for (let i = n - 1; i > 0; i--) { move(nodeS[i], nodeS[i - 1]); wait(nodeS[i - 1], W(i - 1) + (i - 1 === 0 ? endWait : 0)); }
  }
  if (!segs.length) segs.push({ t0: 0, t1: 1, s0: 0, s1: 0, wait: true });
  return { cycle: Math.max(1e-6, t), segs, once: !closed && repeat === 'once', L, closed };
}
// -> {s, dir (+1/-1 travel sign, 0 waiting), seg, next (upcoming moving direction), toNext (s until next move), cycle index}
export function evalTimeline(tl, T, out = {}) {
  const c = tl.cycle; const tt = tl.once ? clamp(T, 0, c - 1e-9) : mod(T, c);
  const segs = tl.segs; let lo = 0, hi = segs.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].t0 <= tt) lo = m; else hi = m - 1; }
  const g = segs[lo]; const f = g.t1 > g.t0 ? clamp((tt - g.t0) / (g.t1 - g.t0), 0, 1) : 0;
  out.s = g.s0 + (g.s1 - g.s0) * f; out.dir = g.wait ? 0 : Math.sign(g.s1 - g.s0); out.seg = lo; out.cycleN = Math.floor(T / c);
  out.next = 0; out.toNext = 0; out.waitLeft = g.wait ? g.t1 - tt : 0; out.lastDir = 0;
  if (g.wait) {
    for (let k = 1; k <= segs.length; k++) { const q = segs[(lo + k) % segs.length]; if (!q.wait) { out.next = Math.sign(q.s1 - q.s0); break; } }
    for (let k = 1; k <= segs.length; k++) { const q = segs[mod(lo - k, segs.length)]; if (!q.wait) { out.lastDir = Math.sign(q.s1 - q.s0); break; } }
  }
  return out;
}
export const pingpong = (u, L) => { if (L <= 0) return 0; const m = mod(u, 2 * L); return m <= L ? m : 2 * L - m; };

// circle: centre to the side the enemy turns toward; starts where it stands, heading the way it faces.
export function evalCircle(o, T, out = {}) {
  const dir = (o.dir || 1) > 0 ? 1 : -1; let R = o.radius, cx, cz, ux, uz, wx, wz;
  if (o.center) {
    cx = +o.center[0] || 0; cz = +o.center[2] || 0; ux = o.home.x - cx; uz = o.home.z - cz; const l = Math.hypot(ux, uz);
    if (l > 1e-4) { R = l; ux /= l; uz /= l; } else { ux = 1; uz = 0; }
    wx = dir > 0 ? uz : -uz; wz = dir > 0 ? -ux : ux;
  } else {
    wx = Math.sin(o.yaw); wz = Math.cos(o.yaw);
    const rx = -wz, rz = wx; // the enemy's right; centre on the left for dir 1 (turns left), on the right for dir -1
    ux = dir > 0 ? rx : -rx; uz = dir > 0 ? rz : -rz; cx = o.home.x - ux * R; cz = o.home.z - uz * R;
  }
  const ph = TAU * (T / o.period), c = Math.cos(ph), s = Math.sin(ph);
  out.x = cx + R * (c * ux + s * wx); out.z = cz + R * (c * uz + s * wz); out.y = o.home.y;
  out.yaw = yawOf(-s * ux + c * wx, -s * uz + c * wz); out.moving = true; out.cycleN = Math.floor(T / o.period);
  return out;
}
// sentry: sweeps yaw between -arc/2 and +arc/2 of its placed facing, pausing at each end.
export function evalSentry(o, T, out = {}) {
  const half = (o.arc * Math.PI / 180) / 2, P = o.period, hold = Math.min(o.pause, P * 0.45), turn = Math.max(0.05, P / 2 - hold);
  const tt = mod(T + turn / 2, P); let a;
  if (tt < turn) a = -half + 2 * half * smooth(tt / turn); else if (tt < turn + hold) a = half;
  else if (tt < 2 * turn + hold) a = half - 2 * half * smooth((tt - turn - hold) / turn); else a = -half;
  if (o.arc >= 360) a = TAU * (T / P);
  out.yaw = o.yaw + a; out.x = o.home.x; out.y = o.home.y; out.z = o.home.z; out.moving = false; out.cycleN = Math.floor((T + turn / 2) / P);
  return out;
}
// timed: stays home; every period does its act. warn = telegraph ramp before the beat. lift / fwd offsets for hop / lunge.
export function evalTimed(o, T, out = {}) {
  const P = o.period, c = mod(T, P), w = Math.min(o.warn, P * 0.5);
  out.x = o.home.x; out.y = o.home.y; out.z = o.home.z; out.yaw = o.yaw; out.lift = 0; out.fwd = 0; out.spin = 0; out.moving = false;
  out.warn = c > P - w ? (c - (P - w)) / Math.max(1e-6, w) : 0; out.cycleN = Math.floor(T / P); out.act = null; out.air = false;
  if (o.act === 'hop' || o.act === 'native') { const air = Math.min(0.6, P * 0.6); if (c < air) { const u = c / air; out.lift = o.height * 4 * u * (1 - u); out.air = true; out.act = 'hop'; } }
  else if (o.act === 'lunge') { const D = o.dist, a = 0.18, h = 0.25, b = 0.5; if (c < a) out.fwd = D * smooth(c / a); else if (c < a + h) out.fwd = D; else if (c < a + h + b) out.fwd = D * (1 - smooth((c - a - h) / b)); out.act = c < a + h + b ? 'lunge' : null; }
  else if (o.act === 'spin') { const d = Math.min(0.6, P * 0.5); if (c < d) { out.spin = TAU * smooth(c / d); out.act = 'spin'; } }
  else if (o.act === 'shoot') { out.act = c < 0.15 ? 'shoot' : null; }
  out.x += Math.sin(o.yaw) * out.fwd; out.z += Math.cos(o.yaw) * out.fwd;
  return out;
}
// hop: `hops` hops of `dist` along its facing and back (ping-pong), one hop per period: rest (crouch telegraph) then air.
// Landing points are fixed in space; groundY(i) gives the ground height of point i (cached by the caller).
export function evalHop(o, T, groundY, out = {}) {
  const P = o.period, N = o.hops, k = Math.floor(T / P), c = mod(T, P), kk = mod(k, 2 * N);
  const air = Math.min(0.6, P * 0.7), rest = P - air;
  const from = kk < N ? kk : 2 * N - kk, to = kk < N ? kk + 1 : 2 * N - kk - 1;
  const u = c < rest ? 0 : (c - rest) / air;
  const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), D = o.dist;
  const sFrom = from * D, sTo = to * D, s = sFrom + (sTo - sFrom) * u;
  const y0 = groundY ? groundY(from) : o.home.y, y1 = groundY ? groundY(to) : o.home.y;
  out.x = o.home.x + fx * s; out.z = o.home.z + fz * s; out.y = y0 + (y1 - y0) * u + o.height * 4 * u * (1 - u);
  const dir = Math.sign(sTo - sFrom) || 1; out.yaw = dir > 0 ? o.yaw : o.yaw + Math.PI;
  out.air = u > 0 && u < 1; out.warn = c < rest && c > rest - Math.min(o.warn, rest) ? (c - (rest - Math.min(o.warn, rest))) / Math.max(1e-6, Math.min(o.warn, rest)) : 0;
  out.moving = out.air; out.cycleN = Math.floor(T / (2 * N * P)); out.hopN = k;
  // turning happens during the rest before a reversal hop
  if (!out.air && c < rest) { const cdir = kk < N ? 1 : -1, pdir = mod(k - 1, 2 * N) < N ? 1 : -1; out.yaw = (c > rest * 0.4 || k === 0 ? cdir : pdir) > 0 ? o.yaw : o.yaw + Math.PI; }
  return out;
}

// ------------------------------------------------------------------ territories (per ctx registry)
const REG = new WeakMap();
function reg(ctx) { let r = ctx && REG.get(ctx); if (!r && ctx) { r = new Set(); REG.set(ctx, r); } return r || new Set(); }
export function registerTerritory(ctx, t) { if (ctx && t) reg(ctx).add(t); }
export function unregisterTerritory(ctx, t) { if (ctx && t) reg(ctx).delete(t); }
const liveT = (t) => t && t.alive !== false && !t._disposed;
export function territories(ctx) { return [...reg(ctx)].filter(liveT); }
export function findTerritory(ctx, name) { if (!name) return null; if (typeof name === 'object') return name; for (const t of reg(ctx)) if (liveT(t) && t.name === name) return t; return null; }
// smallest auto-assign territory that contains pos (nested camps: the inner one wins)
export function territoryAt(ctx, pos, { autoOnly = true } = {}) {
  let best = null, bv = Infinity;
  for (const t of reg(ctx)) { if (!liveT(t) || t.inactive || (autoOnly && !t.autoAssign)) continue; if (!t.contains(pos, 0)) continue; const v = t.volume?.() ?? 1; if (v < bv) { bv = v; best = t; } }
  return best;
}

// ------------------------------------------------------------------ helpers (world)
function trackPath(ctx, name) {
  const w = ctx?.world; const list = w?.entities || ctx?.entities || [];
  for (const e of list) {
    if (e?.part?.type !== 'path_track' || e.alive === false) continue;
    const nm = e.part.props?.name ?? e.name; if (nm !== name) continue;
    if (e.path && typeof e.path.at === 'function') return e.path;
    const pts = e.part.props?.pts; if (!Array.isArray(pts) || pts.length < 2) return null;
    return makePath({ pts: pts.map((p) => [e.pos.x + (+p[0] || 0), e.pos.y + (+p[1] || 0), e.pos.z + (+p[2] || 0)]), closed: !!e.part.props?.closed, curve: e.part.props?.curve });
  }
  return null;
}
function groundAt(ctx, x, z, yRef, up = 1.0, down = 2.5) {
  const w = ctx?.world; if (!w?.groundAt) return null;
  try { const g = w.groundAt(x, z, yRef + up, up + down); return g ? g : null; } catch (e) { return null; }
}
function rayBlocked(ctx, ax, ay, az, bx, by, bz) {
  const w = ctx?.world; if (!w?.raycast) return false;
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 1e-6) return false;
  try { const h = w.raycast(new THREE.Vector3(ax, ay, az), new THREE.Vector3(dx / L, dy / L, dz / L), L); return !!h; } catch (e) { return false; }
}
// A moving support sphere beneath the actor is only a local collision
// proxy. Its horizon is not a ledge. Check each projected point against
// the actual world, including intervening walls and hazardous floors.
function orbitalExtent(ctx,f,x,y,z,dx,dz,max,radius,step,owner,arc){
  const {field,center,r}=f.orbit,col=ctx.worldRef.col,opts={ignore:owner};
  const start=new THREE.Vector3(x,y,z),along=new THREE.Vector3(dx,0,dz);
  const dir=along.clone().applyQuaternion(f.q),up=new THREE.Vector3(0,1,0).applyQuaternion(f.q);
  const first=markOnPlanet(f,start);
  let point=first.pos,normal=first.axis,foot=point.clone().addScaledVector(normal,.45);
  let current=field,ok=0;
  for(let d=step;d<=max+1e-6;d+=step){
    const s=d+radius,prior=point;
    if(!arc){
      const hit=markOnPlanet(f,start.clone().addScaledVector(along,s));
      point=hit.pos;normal=hit.axis;
    }else if(!field._surface){
      normal=up.clone().multiplyScalar(Math.cos(s/r)).addScaledVector(dir,Math.sin(s/r));
      point=center.clone().addScaledVector(normal,r);
    }else{
      const next=prior.clone().addScaledVector(dir,ok?step:s);
      const hit=surfaceContact(current,next,current._surface.shell?.enabled);
      if(!hit||Math.abs(hit.distance)>1||hit.ground?.flags.hazard)break;
      dir.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(normal,hit.normal));
      current=hit.field;normal=hit.normal;point=next.addScaledVector(normal,-hit.distance);
    }
    const ds=point.distanceTo(prior);
    if(ds<1e-5||ds>(ok?step:s)+.6)break;
    const next=point.clone().addScaledVector(normal,.45),delta=next.clone().sub(foot);
    if(col.raycast(foot,delta,delta.length(),undefined,opts))break;
    const ground=col.raycast(next,normal.clone().negate(),1,undefined,opts);
    if(!ground||ground.collider.flags.hazard)break;
    foot=next;ok=d;
  }
  return Math.min(max,ok);
}
// how far a walker can go from (x,y,z) along (dx,dz) before a ledge, a hazard or a wall (<= max), probing every 0.25 m
export function walkableExtent(ctx, x, y, z, dx, dz, max, { radius = 0.4, step = 0.25, surface=false, owner } = {}) {
  if (!ctx?.world?.groundAt) return max;
  const frame=surface&&ctx.worldRef?.gravity?.inFrame;
  if(frame?.orbit)return orbitalExtent(ctx,frame,x,y,z,dx,dz,max,radius,step,owner,surface==='arc');
  let ok = 0, py = y;
  for (let d = step; d <= max + 1e-6; d += step) {
    const px = x + dx * d, pz = z + dz * d;
    const g = groundAt(ctx, px + dx * radius, pz + dz * radius, py, 0.6, 1.0);
    if (!g || g.collider?.flags?.hazard) break;
    if (rayBlocked(ctx, x + dx * ok, py + 0.45, z + dz * ok, px + dx * radius, py + 0.45, pz + dz * radius)) break;
    ok = d; py = g.y;
  }
  return Math.max(0, Math.min(max, ok));
}
function bounceVy(player, h) { const g = posNum(player?._t?.gravityUp, 40); return Math.sqrt(2 * g * Math.max(0.2, h)); }
export { bounceVy };

// ------------------------------------------------------------------ Behavior
const _p = new THREE.Vector3();
export class Behavior {
  constructor(e, spec, ctx) {
    this.e = e; this.ctx = ctx; this.raw = spec || {}; this.spec = normalizeAI(spec);
    this.mode = this.spec.mode; this.replaces = this.mode !== 'native';
    this.clockwork = CLOCKWORK_MODES.includes(this.mode);
    this.kinematic = this.replaces && this.mode !== 'guard';
    this.fly = this.spec.fly ?? (e.gravity === 0);
    this.home = { x: e.home?.x ?? e.pos.x, y: e.home?.y ?? e.pos.y, z: e.home?.z ?? e.pos.z };
    this.yaw0 = e.homeYaw ?? e.yaw;
    this.state = this.mode === 'guard' ? 'idle' : 'pattern'; this.stateT = 0;
    this.pose = { x: this.home.x, y: this.home.y, z: this.home.z, yaw: this.yaw0, warn: 0, air: false, moving: false, cycleN: 0, act: null };
    this.zone = null; this.returning = false; this.retT = 0; this._ready = false; this._gy = new Map(); this._lastCycle = null;
    this._warnOn = false; this._wasAir = false; this._lastAct = null; this._spot = 0;
    this.clock = new Clock(ctx, 0, this.spec.delay);
  }
  get cycle() { return this._cycleLen || 1; }
  // lazy init: colliders, territories and tracks exist once the world is built
  _init() {
    this._ready = true; const s = this.spec, e = this.e, ctx = this.ctx;
    if (s.sync === 'beat') s.period = Math.max(0.1, s.beats * 60 / levelBpm(ctx));
    // territory
    let z = s.zone ? findTerritory(ctx, s.zone) : null;
    if (!z && !s.zone) z = territoryAt(ctx, this.home);
    this.zone = z;
    this.onExit = s.onExit || z?.onExit || 'turn';
    if (z && !s.aggroExplicit && this.mode === 'native') s.aggro = z.aggro === 'never' ? 'never' : z.aggro === 'always' ? 'native' : 'inZone';
    if (!this.replaces && s.aggro === 'inZone' && !z && !(s.leash > 0)) s.aggro = 'native';
    // pattern geometry
    const fx = Math.sin(this.yaw0), fz = Math.cos(this.yaw0);
    if (this.mode === 'pace') {
      let rp = s.range, rm = s.range;
      if (s.ledge !== 'ignore' && !this.fly) {
        const r = e.body?.radius ?? 0.4;
        const opts={radius:r*.6,surface:'arc',owner:e};
        rp = walkableExtent(ctx, this.home.x, this.home.y, this.home.z, fx, fz, s.range, opts);
        rm = walkableExtent(ctx, this.home.x, this.home.y, this.home.z, -fx, -fz, s.range, opts);
      }
      this.paceA = -rm; this.paceB = rp;
      const L = rp + rm; this.tl = buildTimeline([0, L], L, { speed: s.speed, waits: 0, endWait: s.pause + 0.3 });
      this.tOff = rm / s.speed; // start at home heading forward
    } else if (this.mode === 'path' || this.mode === 'loop') {
      let path = s.track ? trackPath(ctx, s.track) : null;
      if (!path) {
        let pts = s.pts;
        if (!pts) { // defaults: loop = 4 m square starting here (forward, then left); path = 4 m straight there-and-back
          const lx = Math.cos(this.yaw0), lz = -Math.sin(this.yaw0);
          pts = this.mode === 'loop' ? [[0, 0, 0], [fx * 4, 0, fz * 4], [fx * 4 + lx * 4, 0, fz * 4 + lz * 4], [lx * 4, 0, lz * 4]] : [[0, 0, 0], [fx * 4, 0, fz * 4]];
        }
        const o = Array.isArray(s.origin) ? { x: +s.origin[0] || 0, y: +s.origin[1] || 0, z: +s.origin[2] || 0 } : this.home;
        path = makePath({ pts: pts.map((p) => [o.x + (+p[0] || 0), o.y + (+p[1] || 0), o.z + (+p[2] || 0)]), closed: this.mode === 'loop' || s.closed, curve: s.curve, nodes: s.nodes });
      }
      this.path = path;
      // Store the creation frame. A field can rotate the patrol long after
      // this path was compiled, including after a reset back to normal up.
      if (!s.track) this.pathAnchor = {x:this.home.x,y:this.home.y,z:this.home.z};
      const waits = path.nodes ? path.nodes.map((n) => n.wait + s.pause) : s.pause;
      this.tl = buildTimeline(path.nodeS, path.length, { closed: path.closed, repeat: s.repeat, speed: s.speed, waits, endWait: path.closed ? 0 : 0.3 });
      this.tOff = 0;
    }
    this._cycleLen = this.tl ? this.tl.cycle : this.mode === 'hop' ? s.period * 2 * s.hops : s.period;
    this.clock.T0 = s.phase * this._cycleLen;
    // pattern enemies stay where the pattern puts them: no separation pushes, no carry from platforms
    if (this.kinematic) { e.body && (e.body.grounded = !this.fly); }
  }
  _gyAt(i, x, z, yRef) { // cached ground height at a fixed landing point
    let y = this._gy.get(i); if (y !== undefined) return y;
    const g = groundAt(this.ctx, x, z, yRef, 1.2, 3); y = g ? g.y : yRef; this._gy.set(i, y); return y;
  }
  // A pattern is drawn on the tangent plane at its start. Send distances
  // along great circles from that fixed origin, keeping vertical lifts radial.
  // Trace the authored offset from home, parallel-transporting the tangent
  // directions along the surface. Re-evaluating from home prevents loop drift.
  _routeBasis(normal){
    const up=new THREE.Vector3(0,1,0),rot=this.routeRotation;
    const original=rot?normal.clone().applyQuaternion(rot.clone().invert()):normal;
    const basis=new THREE.Quaternion().setFromUnitVectors(up,original);
    return rot?basis.premultiply(rot):basis;
  }
  _surfacePose(out,f,field){
    const V=THREE.Vector3,Q=THREE.Quaternion;
    const pos=new V().copy(this.worldAnchor);
    const shell=field._surface.shell;
    const accept=shell?a=>shell.enabled(a)&&a.part.props.wrapEnemies&&!a.part.props.wrapKartOnly:
      a=>turnsEnemies(a.part.props,a.part)&&!a.part.props.kartOnly&&(!a.part.props.enable||this.ctx.signals.get(a.part.props.enable));
    const base=surfaceContact(field,pos,accept);
    if(!base)return out;
    let normal=base.normal;
    pos.addScaledVector(normal,-base.distance);
    const orient=this._routeBasis(normal);
    const step=new V(out.x-this.home.x,0,out.z-this.home.z).applyQuaternion(orient);
    const count=Math.min(48,Math.max(1,Math.ceil(step.length()/.65)));
    step.multiplyScalar(1/count);
    const face=new V(Math.sin(out.yaw),0,Math.cos(out.yaw)).applyQuaternion(orient);
    const turn=new Q();let current=base.field;
    for(let j=0;j<count;j++){
      const trial=pos.clone().add(step);
      const sample=surfaceContact(current,trial,accept);
      if(!sample||Math.abs(sample.distance)>1.5)break;
      current=sample.field;
      pos.copy(trial).addScaledVector(sample.normal,-sample.distance);
      turn.setFromUnitVectors(normal,sample.normal);
      step.applyQuaternion(turn);face.applyQuaternion(turn);normal=sample.normal;
    }
    pos.addScaledVector(normal,out.y-this.home.y+(this.fly?Math.max(0,base.distance):0)).applyQuaternion(f.inv);
    face.applyQuaternion(f.inv);
    out.x=pos.x;out.y=pos.y;out.z=pos.z;out.yaw=yawOf(face.x,face.z);
    return out;
  }
  _planetPose(out,f){
    const {center,r}=f.orbit;
    const base=new THREE.Vector3().copy(this.worldAnchor).sub(center);
    const height=base.length();
    if(height<1e-5||r<1e-5)return out;
    base.normalize();
    const orient=this._routeBasis(base);
    const x=out.x-this.home.x,z=out.z-this.home.z,d=Math.hypot(x,z),a=d/r;
    const normal=base.clone().multiplyScalar(Math.cos(a));
    if(d>1e-6)normal.addScaledVector(new THREE.Vector3(x,0,z).applyQuaternion(orient),Math.sin(a)/d);
    const y=out.y-this.home.y;
    const pos=center.clone().addScaledVector(normal,this.fly?Math.max(height,r):r).applyQuaternion(f.inv);
    if(!this.fly){
      const g=groundAt(this.ctx,pos.x,pos.z,pos.y,.55,.25);
      if(g&&g.y>pos.y)pos.y=g.y;
    }
    pos.addScaledVector(normal.clone().applyQuaternion(f.inv),y);
    const face=new THREE.Vector3(Math.sin(out.yaw),0,Math.cos(out.yaw)).applyQuaternion(orient);
    face.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(base,normal)).applyQuaternion(f.inv);
    out.x=pos.x;out.y=pos.y;out.z=pos.z;out.yaw=yawOf(face.x,face.z);
    return out;
  }
  // pure pattern pose at clock time T (plus ground snapping)
  evalPose(T, out = this.pose) {
    const f=this.e?.gravityFrame;
    const surface=this.worldAnchor&&f?.field?._surface&&!this.spec.track&&
      (this.routeRotation?this.support.parent:f.field);
    const globe=this.worldAnchor&&f?.orbit&&!f.field._surface&&!this.spec.track;
    const s = this.spec, h = this.home; out.warn = 0; out.air = false; out.act = null; out.lift = 0; out.spin = 0;
    switch (this.mode) {
      case 'pace': {
        const r = evalTimeline(this.tl, T + this.tOff, this._tr || (this._tr = {}));
        const fx = Math.sin(this.yaw0), fz = Math.cos(this.yaw0), u = this.paceA + r.s;
        out.x = h.x + fx * u; out.z = h.z + fz * u; out.y = h.y; out.cycleN = r.cycleN; out.moving = r.dir !== 0;
        const d = r.dir || (r.waitLeft < 0.3 ? r.next : r.lastDir) || 1; out.yaw = d > 0 ? this.yaw0 : this.yaw0 + Math.PI;
        if (r.dir === 0 && r.waitLeft < 0.3 + s.warn && r.waitLeft > 0.3) out.warn = 1 - (r.waitLeft - 0.3) / Math.max(1e-6, s.warn);
        break;
      }
      case 'path': case 'loop': {
        const r = evalTimeline(this.tl, T, this._tr || (this._tr = {}));
        const p = this.path.at(r.s, _p); out.x = p.x; out.y = p.y; out.z = p.z;
        if(this.pathAnchor&&this.ctx.worldRef?.gravity){
          out.x+=h.x-this.pathAnchor.x;out.y+=h.y-this.pathAnchor.y;out.z+=h.z-this.pathAnchor.z;
        }
        out.cycleN = r.cycleN; out.moving = r.dir !== 0;
        const d = r.dir || (r.waitLeft < 0.3 ? r.next : r.lastDir) || 1; const t = this.path.tangentAt(clamp(r.s + (d > 0 ? 0.01 : -0.01), 0, this.path.length), {});
        if (Math.hypot(t.x, t.z) > 1e-3) out.yaw = yawOf(t.x * d, t.z * d);
        break;
      }
      case 'circle': evalCircle({ home: h, yaw: this.yaw0, radius: s.radius, period: s.period, dir: s.dir, center: s.center }, T, out); break;
      case 'sentry': evalSentry({ home: h, yaw: this.yaw0, arc: s.arc, period: s.period, pause: s.pause || 0.5 }, T, out); break;
      case 'timed': {
        evalTimed({ home: h, yaw: this.yaw0, period: s.period, warn: s.warn, act: s.act, height: s.height, dist: s.dist }, T, out);
        if (s.act === 'native' && typeof this.e?.onBeat === 'function') { out.lift = 0; out.act = out.act ? 'native' : null; out.air = false; }
        out.y = h.y + out.lift; break;
      }
      case 'hop': {
        const fx = Math.sin(this.yaw0), fz = Math.cos(this.yaw0);
        evalHop({ home: h, yaw: this.yaw0, period: s.period, hops: s.hops, dist: s.dist, height: s.height, warn: s.warn }, T,
          this.fly || globe || surface ? null : (i) => this._gyAt(i, h.x + fx * s.dist * i, h.z + fz * s.dist * i, h.y), out);
        break;
      }
      default: out.x = h.x; out.y = h.y; out.z = h.z; out.yaw = this.yaw0;
    }
    if(surface)return this._surfacePose(out,f,surface);
    if(globe)return this._planetPose(out,f);
    if(this.mode==='hop')return out;
    // ground snap (walkers follow bumps and stairs; fliers keep the drawn height)
    if (!this.fly && this.mode !== 'timed' && this.mode !== 'sentry') { const g = groundAt(this.ctx, out.x, out.z, out.y, 0.7, 1.5); if (g) out.y = g.y; }
    return out;
  }
  // aggro gate used by EnemyBase.getTarget(): false hides the hero from the native AI
  allowTarget(target) {
    if (!this._ready) this._init();
    if (this.returning || this.state === 'return') return false;
    const s = this.spec;
    if (s.aggro === 'never') return false;
    if (s.aggro === 'inZone') {
      const p = target?.pos || this.ctx.player?.pos; if (!p) return false;
      if (this.zone) return this.zone.contains(p, -0.3);
      if (s.leash > 0) return Math.hypot(p.x - this.home.x, p.z - this.home.z) <= s.leash;
    }
    return true;
  }
  // called by EnemyBase.update instead of / before think(). Returns true when it handled this step (think is skipped).
  update(dt, ctx = this.ctx) {
    if (!this._ready) this._init();
    this.stateT += dt;
    if (!this.replaces) return this._nativeStep(dt);
    if (this.mode === 'guard') return this._guardStep(dt);
    // pattern / chase / return layer
    const T = this.clock.now(); this.evalPose(T);
    if (this.state === 'pattern') {
      if (this.spec.aggro !== 'never' && this._notices()) { this._enter('notice'); }
      else { this._applyPose(dt); this._telegraph(dt); this._cycleEvents(); return true; }
    }
    return this._chaseLayer(dt);
  }
  _enter(st) {
    const e = this.e; this.state = st; this.stateT = 0; this.kinematic = st === 'pattern';
    if (st === 'notice') { e.showAlert?.(0.7); e.sfx?.('jump', { pitch: 1.8, volume: 0.4 }); if (e.body) { e.body.vel.set(0, this.fly ? 0 : 5, 0); e.body.grounded = false; } }
    if (st === 'pattern') e.glow = 0; else if (e._noSepOrig !== undefined) e.noSeparate = e._noSepOrig;
  }
  _notices() {
    const e = this.e, p = e.getTarget ? e.getTarget() : this.ctx.player; if (!p?.pos || p.dead) return false;
    const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, dy = p.pos.y - e.pos.y; const d = Math.hypot(dx, dz);
    if (d > this.spec.sight || Math.abs(dy) > 2.5) return false;
    if (this.mode === 'sentry') { const a = Math.abs(wrapA(yawOf(dx, dz) - e.yaw)); if (a > 0.6) return false; if (rayBlocked(this.ctx, e.pos.x, e.pos.y + 0.8, e.pos.z, p.pos.x, p.pos.y + 0.8, p.pos.z)) return false; }
    return true;
  }
  _leashOk(x, z) {
    if (this.zone) return this.zone.contains({ x, y: this.e.pos.y, z }, 0);
    const L = this.spec.leash > 0 ? this.spec.leash : Math.max(8, this.spec.sight * 2);
    return Math.hypot(x - this.pose.x, z - this.pose.z) <= L;
  }
  _chaseLayer(dt) {
    const e = this.e, s = this.spec;
    if (this.state === 'notice') {
      e.stopH?.(dt, 30); e.turnToPlayer?.(10, dt);
      if (this.stateT > 0.45) { this._enter('chase'); if (this.mode === 'sentry' && s.channel) { try { this.ctx.signals?.pulse?.(s.channel); } catch (err) {} } }
      return true;
    }
    if (this.state === 'chase') {
      const p = e.getTarget ? e.getTarget() : null;
      const d = p?.pos ? Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) : Infinity;
      if (!p || d > s.sight * 1.6 || !this._leashOk(e.pos.x, e.pos.z) || this.stateT > 12) { this._enter('return'); return true; }
      e.turnToPlayer?.(6, dt);
      const sp = Math.max(2.5, s.speed * 1.6);
      if (!this.fly && e.ledgeAhead?.(0.3)) e.stopH?.(dt, 40); else if (this.fly) this._flyToward(p.pos.x, p.pos.y + 0.3, p.pos.z, sp); else e.walk?.(sp);
      return true;
    }
    // return: walk to where the clock says we should be, then resume in sync
    const dx = this.pose.x - e.pos.x, dz = this.pose.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.35 && (this.fly || Math.abs(this.pose.y - e.pos.y) < 1.2) || this.stateT > 6) {
      if (this.stateT > 6) e.fx?.('poof', e.center?.(), { count: 10 });
      this._enter('pattern'); this._applyPose(dt, true); return true;
    }
    e.turnToward?.(yawOf(dx, dz), 8, dt);
    const sp = Math.min(Math.max(3, s.speed * 1.8), d / Math.max(dt, 1e-3));
    if (this.fly) this._flyToward(this.pose.x, this.pose.y, this.pose.z, sp); else e.walk?.(sp);
    return true;
  }
  _flyToward(x, y, z, sp) { const e = this.e, v = e.body.vel; v.set(x - e.pos.x, y - e.pos.y, z - e.pos.z); const l = v.length(); if (l > 1e-4) v.multiplyScalar(Math.min(sp, l * 4) / l); }
  // kinematic placement: pose -> pos (+ derived velocity for animation, contacts and riders), facing rule
  _applyPose(dt, snap = false) {
    const e = this.e, p = this.pose, b = e.body;
    if (e._noSepOrig === undefined) e._noSepOrig = !!e.noSeparate;
    e.noSeparate = true; // pattern enemies hold their clock slot: no crowd pushes
    const px = e.pos.x, py = e.pos.y, pz = e.pos.z;
    e.pos.set(p.x, p.y, p.z);
    if (b) {
      const inv = dt > 0 ? 1 / dt : 0, jump = snap || (p.x - px) ** 2 + (p.y - py) ** 2 + (p.z - pz) ** 2 > 4;
      if (jump) b.vel.set(0, 0, 0); else b.vel.set((p.x - px) * inv, (p.y - py) * inv, (p.z - pz) * inv);
      b.grounded = !this.fly && !p.air;
    }
    const f = this.spec.facing; let want = p.yaw ?? e.yaw;
    if (f === 'fixed') want = this.yaw0;
    else if (f === 'player') { const pl = this.ctx.player; if (pl?.pos) { const dx = pl.pos.x - e.pos.x, dz = pl.pos.z - e.pos.z; if (dx * dx + dz * dz > 1e-4) want = yawOf(dx, dz); } }
    if (this.mode === 'sentry' && f === 'travel') want = p.yaw;
    const rate = this.mode === 'sentry' ? 40 : 11;
    e.yaw = snap || this._first !== true ? want : approachAngle(e.yaw, want, rate * dt); this._first = true;
    if (p.spin) e.rig?.spin && (e.rig.spin.rotation.y = p.spin); else if (this._spun && e.rig?.spin) e.rig.spin.rotation.y = 0;
    this._spun = !!p.spin;
    if (p.act === 'shoot' && this._lastAct !== 'shoot') this._shoot();
    if (p.act === 'native' && this._lastAct !== 'native') { try { e.onBeat?.(this.ctx, p.cycleN); } catch (err) {} }
    this._lastAct = p.act;
  }
  _shoot() {
    const e = this.e, fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), h = (e.body?.height ?? 1) * 0.6;
    if (typeof e.fireShot === 'function') { try { e.fireShot(); return; } catch (err) {} }
    if (typeof e.spit === 'function') { try { e.spit(); return; } catch (err) {} }
    const sp = 8, pos = [e.pos.x + fx * ((e.body?.radius ?? 0.5) + 0.3), e.pos.y + h, e.pos.z + fz * ((e.body?.radius ?? 0.5) + 0.3)];
    try { const s = this.ctx.spawn?.('proj_seed', { pos, yawRad: e.yaw, props: {} }); if (s) { s.owner = e; s.body?.vel?.set(fx * sp, 0, fz * sp); } } catch (err) {}
    e.sfx?.('shoot', { pitch: 1.3 }); e.poke?.(0.6);
  }
  // readable telegraphs: squash + rising ticks before a state change, a squash on take-off / landing
  _telegraph(dt) {
    const e = this.e, p = this.pose;
    if (p.warn > 0) {
      e.glow = Math.max(e.glow * 0.8, 0.45 * p.warn);
      if (!this._warnOn) { this._warnOn = true; e.poke?.(-0.35); e.sfx?.('blip', { pitch: 1.1, volume: 0.35 }); this._tick2 = false; }
      else if (!this._tick2 && p.warn > 0.5) { this._tick2 = true; e.sfx?.('blip', { pitch: 1.5, volume: 0.35 }); e.poke?.(-0.25); }
    } else if (this._warnOn) { this._warnOn = false; e.glow = 0; }
    if (p.air && !this._wasAir) { e.poke?.(0.9); e.sfx?.('jump', { pitch: 1.7, volume: 0.35 }); }
    if (!p.air && this._wasAir) { e.poke?.(-0.8); e.fx?.('dust', e.pos, { count: 5, speed: 2 }); }
    this._wasAir = p.air;
  }
  _cycleEvents() {
    const n = this.pose.cycleN; if (n === this._lastCycle) return;
    const first = this._lastCycle === null; this._lastCycle = n; if (first) return;
    try { this.ctx.events?.emit?.('clockworkCycle', { entity: this.e, cycle: n }); } catch (err) {}
  }
  // guard: holds its post, chases inside the alert ring / territory, walks home and faces its post again
  _guardStep(dt) {
    const e = this.e, s = this.spec, h = this.home;
    const p = e.getTarget ? e.getTarget() : null;
    const dP = p?.pos ? Math.hypot(p.pos.x - h.x, p.pos.z - h.z) : Infinity;
    const leash = s.leash > 0 ? s.leash : s.radius * 1.8;
    const inside = (x, z) => this.zone ? this.zone.contains({ x, y: e.pos.y, z }, 0) : Math.hypot(x - h.x, z - h.z) <= leash;
    const alert = p && dP <= s.radius && Math.abs(p.pos.y - e.pos.y) < 3 && (!this.zone || this.zone.contains(p.pos, -0.3));
    if (this.state === 'idle') {
      e.stopH?.(dt, 30); e.turnToward?.(this.yaw0, 4, dt);
      if (alert && s.aggro !== 'never') { this.state = 'notice'; this.stateT = 0; e.showAlert?.(0.7); e.sfx?.('jump', { pitch: 1.8, volume: 0.4 }); if (e.body?.grounded) e.body.vel.y = 5; }
      return true;
    }
    if (this.state === 'notice') { e.stopH?.(dt, 30); e.turnToPlayer?.(10, dt); if (this.stateT > 0.4) { this.state = 'chase'; this.stateT = 0; } return true; }
    if (this.state === 'chase') {
      if (!p || dP > s.radius * 1.3 || !inside(e.pos.x, e.pos.z)) { this.state = 'home'; this.stateT = 0; return true; }
      e.turnToPlayer?.(7, dt);
      if (!this.fly && e.ledgeAhead?.(0.3)) e.stopH?.(dt, 40); else if (this.fly) this._flyToward(p.pos.x, p.pos.y + 0.3, p.pos.z, s.speed * 1.4); else e.walk?.(s.speed * 1.4);
      return true;
    }
    // home
    const dx = h.x - e.pos.x, dz = h.z - e.pos.z, d = Math.hypot(dx, dz);
    if (alert && s.aggro !== 'never' && this.stateT > 0.8 && inside(e.pos.x, e.pos.z)) { this.state = 'chase'; this.stateT = 0; return true; }
    if (d < 0.3 || this.stateT > 10) { if (this.stateT > 10) { e.pos.set(h.x, h.y, h.z); e.fx?.('poof', e.center?.(), { count: 10 }); } e.stopH?.(dt, 40); this.state = 'idle'; this.stateT = 0; return true; }
    e.turnToward?.(yawOf(dx, dz), 8, dt);
    const sp = Math.min(s.speed, d / Math.max(dt, 1e-3) * 0.5 + 0.5);
    if (this.fly) this._flyToward(h.x, h.y, h.z, sp); else e.walk?.(sp);
    return true;
  }
  // native AI + territory / leash: steer back and drop aggro outside
  _nativeStep(dt) {
    const e = this.e, s = this.spec, z = this.zone, h = this.home;
    if (!z && !(s.leash > 0)) return false;
    if (this.onExit === 'stuck' && z) return false; // afterPhysics clamps
    const outside = z ? !z.contains(e.pos, -0.05) : Math.hypot(e.pos.x - h.x, e.pos.z - h.z) > s.leash;
    if (!this.returning && outside && !e.knockT) { this.returning = true; this.retT = 0; e.glow = 0; }
    if (!this.returning) return false;
    this.retT += dt;
    const dx = h.x - e.pos.x, dz = h.z - e.pos.z, d = Math.hypot(dx, dz);
    const done = this.onExit === 'home' || !z ? d < 0.6 || (!z && d < s.leash * 0.5) : z.contains(e.pos, 1.0) || d < 0.6;
    if (done) { this.returning = false; return false; }
    if (this.retT > 8) { e.pos.set(h.x, h.y, h.z); e.body?.vel?.set(0, 0, 0); e.fx?.('poof', e.center?.(), { count: 10 }); this.returning = false; return true; }
    e.turnToward?.(yawOf(dx, dz), 8, dt);
    const sp = clamp(num(e.speed, 2), 1.5, 4);
    if (this.fly) this._flyToward(h.x, h.y, h.z, sp); else e.walk?.(sp);
    return true;
  }
  afterPhysics(dt) {
    const z = this.zone, e = this.e; if (!z || this.onExit !== 'stuck' || this.kinematic) return;
    if (z.contains(e.pos, 0.05)) return;
    const bx = e.pos.x, bz = e.pos.z; z.clampInside(e.pos, 0.1);
    const nx = e.pos.x - bx, nz = e.pos.z - bz, l = Math.hypot(nx, nz);
    if (l > 1e-5 && e.body) { const v = e.body.vel, vn = (v.x * nx + v.z * nz) / l; if (vn < 0) { v.x -= (nx / l) * vn; v.z -= (nz / l) * vn; } }
  }
  onRuleAction(verb, args) {
    const c = this.clock;
    if (verb === 'motionStop') { c.stop(); return true; }
    if (verb === 'motionStart') { c.start(); return true; }
    if (verb === 'motionReverse') { c.reverse(); return true; }
    if (verb === 'setSpeed' || verb === 'motionSpeed') { c.setSpeed(args?.value ?? args); return true; }
    return false;
  }
  dispose() { this.e = null; }
}

// EnemyBase hook. Native specs with nothing to do return null (zero cost).
export function attachBehavior(enemy, spec, ctx) {
  if (!enemy || !spec || typeof spec !== 'object') return null;
  const s = normalizeAI(spec);
  if (s.mode === 'native' && !s.zone && !(s.leash > 0) && !s.aggroExplicit && !spec._auto) return null;
  try { return new Behavior(enemy, spec, ctx); } catch (e) { console.error('[behaviors]', e); return null; }
}

// ------------------------------------------------------------------ editor previews (pure; no world)
// Ghost ribbon points for a part with $ai (world space, no ground snapping): what the Behaviour tab / scrub slider draws.
export function previewPoints(part, samples = 64) {
  const s = normalizeAI(part?.props?.$ai); const p = Array.isArray(part?.pos) ? part.pos : [0, 0, 0];
  const home = { x: +p[0] || 0, y: +p[1] || 0, z: +p[2] || 0 }; const yaw = ((+part?.yaw || 0) + (part?.rot | 0) * 90) * Math.PI / 180;
  const fake = { home, homeYaw: yaw, yaw, pos: new THREE.Vector3(home.x, home.y, home.z), gravity: s.fly ? 0 : 40, body: { radius: 0.4 } };
  const b = new Behavior(fake, { ...s, ledge: 'ignore', fly: true }, { time: 0 });
  b._init(); const out = []; const C = b.cycle; const o = {};
  for (let i = 0; i <= samples; i++) { b.evalPose(s.phase * C + (i / samples) * C, o); out.push({ x: o.x, y: o.y, z: o.z }); }
  return out;
}
function lineMat(color) { return new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }); }
// Editor overlay for any enemy with $ai (local to the part: the editor parents gizmos to the part's object). Requested hook:
// EditorScene adds aiGizmo(part) next to def.editorGizmo for parts whose props.$ai is set (docs/HOOKS3.md).
export function aiGizmo(part) {
  const g = new THREE.Group(); const s = normalizeAI(part?.props?.$ai); if (s.mode === 'native' && !(s.leash > 0)) return g;
  const p = Array.isArray(part?.pos) ? part.pos : [0, 0, 0]; const yaw = ((+part?.yaw || 0) + (part?.rot | 0) * 90) * Math.PI / 180;
  const toLocal = (q) => { const dx = q.x - (+p[0] || 0), dz = q.z - (+p[2] || 0), c = Math.cos(-yaw), si = Math.sin(-yaw); return new THREE.Vector3(dx * c + dz * si, q.y - (+p[1] || 0) + 0.1, -dx * si + dz * c); };
  const col = s.aggro === 'never' ? 0x7fd3ff : 0xffb347;
  if (s.mode === 'native' || s.mode === 'guard') {
    const R = s.mode === 'guard' ? s.radius : s.leash; const pts = [];
    for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU; pts.push(new THREE.Vector3(Math.cos(a) * R, 0.1, Math.sin(a) * R)); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(s.mode === 'guard' ? 0xff6b6b : 0xffd23f)));
    return g;
  }
  if (s.mode === 'sentry') {
    const R = Math.max(2, s.sight), half = (s.arc * Math.PI / 180) / 2 + 0.6; const pts = [new THREE.Vector3(0, 0.1, 0)];
    for (let i = 0; i <= 24; i++) { const a = -half + (2 * half * i) / 24; pts.push(new THREE.Vector3(Math.sin(a) * R, 0.1, Math.cos(a) * R)); }
    pts.push(new THREE.Vector3(0, 0.1, 0)); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0xff6b6b))); return g;
  }
  try {
    const pts = previewPoints(part, 96).map(toLocal);
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(col)));
    // one tick per second of travel (time ruler on the ribbon)
    const C = new Behavior({ home: { x: 0, y: 0, z: 0 }, homeYaw: 0, yaw: 0, pos: new THREE.Vector3(), gravity: 0, body: { radius: 0.4 } }, { ...s, ledge: 'ignore', fly: true }, { time: 0 });
    C._init(); const n = Math.min(60, Math.floor(C.cycle)); const tick = [];
    for (let i = 1; i <= n; i++) { const q = pts[Math.round((i / C.cycle) * 96)] || pts[pts.length - 1]; tick.push(q.clone().setY(q.y - 0.12), q.clone().setY(q.y + 0.18)); }
    if (tick.length) g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tick), lineMat(0xffffff)));
  } catch (e) {}
  return g;
}
