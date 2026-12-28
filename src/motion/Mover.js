// Wave 1 Motion stream (V1-05). See CONTRACTS3.md section 3 (signatures kept; additions listed below).
// Drives ANY entity along a $motion spec. Phase comes from ctx.time / the substep sum (never wall clock or Math.random), so a
// restart or a replay reproduces every mover exactly. Movers move entities through entity.setPose(pos, yaw) (colliders follow,
// World derives collider velocities from the pose delta so riders are carried).
//
// $motion (part.props.$motion) = {
//   kind: 'path'|'line'|'orbit'|'spin'|'bob'|'swing'|'wave'|'pivot'
//   pts?: [[x,y,z],...]           path / line points RELATIVE to the part's placed position (unrotated metres). line without
//                                 pts goes `to` (unrotated) or 6 m forward along the part's facing.
//   track?: '<path_track name>'   follow a shared named path_track instead of pts (world space; see tracks.js). Followers that
//                                 give no phase are spread evenly along the track (track prop spread, default on) in the
//                                 order of where they were placed along it; spread off = phase from where each was placed.
//   offset?: [x,y,z]              (track) metres added to the track point (e.g. hover 1 m above a road centre line)
//   closed?, curve?: 'line'|'smooth'|'round', radius? (round fillet / orbit radius / swing arm), nodes?: [{wait, speedMul, signal, name}]
//   mode: 'loop'|'pingpong'|'once'|'onSignal'   defaults: line/wave/pivot 'pingpong'; path 'loop' when closed else 'pingpong';
//                                 others 'loop'. once = play one cycle (or one leg) and stop. onSignal: open legs go to the far end
//                                 while `channel` is ON and back while OFF; cyclic motions run while ON.
//   speed?: m/s (path/line/wave; pivot: deg/s)  |  period?: s (lap / cycle time). Give either; the one given wins
//                                 (path/line with only period: the whole cycle incl. waits takes `period`).
//   pause?: s                     stop at the ends (pingpong / once) or at the lap start (loop). line default 0.5
//   axis?: 'x'|'y'|'z' (local to the part's facing) or [x,y,z]; amp? (bob/wave m, swing/spin-pingpong deg); arc? (orbit deg, 360)
//   center?: [x,y,z] (orbit centre, local to the part's facing; default: radius metres ahead, so the part starts on the circle)
//   pivot?: [x,y,z] (pivot hinge point, local), angle? (pivot deg, 90), time? (pivot seconds per leg, 1.2)
//   length?, wavelength? (wave: travel length 6 m along the facing, sine wavelength 3 m), dir?: 1|-1 (orbit/spin sense)
//   way?: deg (wave)              turns the way it travels away from the part's facing
//   bend?: false                  for a piece standing on a 2D Path (props.$on): its route no longer follows the path's bends. The route
//                                 is written as if the path ran straight on from the piece, and laid along it (Band.js bendAt)
//   ease?: 'linear'|'smooth'|'in'|'out'|'inOut'  applied per run between stops (legs) or per cycle (cyclic kinds)
//   phase?: 0..1 (fraction of a cycle), delay?: s (holds at the start), sync?: true (clock = level clock: movers placed at
//                                 different times stay in step; false = each starts at 0 when it starts)
//   orient?: 'keep'|'follow'|'bank' keep = facing unchanged (kind rotations still apply: spin, pivot, swing tilt for non-solid parts);
//                                 follow = face the travel direction (smooth turns, turns round during end pauses); bank = follow + lean
//                                 into turns and pitch along slopes (visual only)
//   yawOffset?: deg               added to the follow heading
//   channel?: string, invert?: bool  any mode: runs only while the channel is ON (OFF when invert). onSignal: see mode.
//   startOn?: 'touch'|'rule'      idle until the player stands on / touches it, or until ctx.motion.start(group) / mover.start()
//   carry?: true                  riders are carried (World derives collider velocity from the pose delta; false needs the
//                                 HOOKS3 'noCarry' collision hook)
//   rigid?: true | '<group>'      group rigid mover: every other part in this part's first $group (or the named group) moves
//                                 with it as one rigid body (positions, yaw and tilt about the leader's origin); followers may
//                                 have their own $motion on top (a coin bobbing on a moving ship)
//   rail?: 'ground'|'fly'         gravity actors (enemies, NPCs, pals): ground = walk the route with physics (gravity, slopes,
//                                 knockback; path y ignored; the route waits when the actor is pushed > leash m off it);
//                                 fly = kinematic (no gravity). Default: ground for actors with gravity on mostly flat
//                                 path / line routes, fly otherwise.
//   leash?: 4, think?: false      (actors) keep the native think() running (shooting, animations that read state) when true
// }
//
// attachMover(entity, spec, ctx) -> Mover | null
//   Mover = { entity, spec (normalised), group: string[] (from part $group), playing, s (arc pos / angle of the last pose),
//             clock (motion seconds), dir (+1|-1), speedK, cycle (s), vel {x,y,z} (m/s last step), done (once finished),
//             rail ('ground'|'fly'|null), followers [] (rigid), update(dt), start(), stop(), reverse(), setSpeed(k), reset(),
//             dispose(), sample(t) -> pose }
//   Base pose: the entity's pose at attach time (part pos / yaw); motion is applied as an offset from it (entities whose own
//   update writes pos from a `home` / `base` / `anchor` vector get that vector shifted too, so built-in animation composes).
//
// createMotion(ctx) -> ctx.motion (World builds it in _buildSystems; 'pre' phase system, before entity updates):
//   { attach(entity, spec?), get(entity), start(g)/stop(g)/reverse(g)/setSpeed(g, k)/reset(g) -> count (g = $group name,
//     '#<type>' auto-group, an entity or a Mover; '' / null = all), movers, byGroup(g), track(name) -> world Path | null,
//     trackNames(), sample(spec, t, base) (pure preview pose for the editor), update(dt), dispose() }
// Events: node arrival -> ctx.signals.pulse(node.signal) (if any), ctx.rules.fire('moverArrived', {group, groups, entity,
//   node, name, end}) and ctx.events.emit('moverArrived', same) for path ends, waits and named / signalling nodes.
// Pure helpers: normalizeMotion(spec), legacyMotion(part) (moving_platform / elevator / signal_platform props -> $motion),
//   samplePose(spec, t, base, opts) (editor preview / time beads, no entity), EASES.
import * as THREE from 'three';
import { MOTION_KINDS, MOTION_MODES, MOTION_ORIENT, MOTION_EASES } from '../core/constants.js';
import { partGroups } from '../core/LevelStore.js';
import { makePath } from './Path.js';
import { bendOf } from './Band.js';
import { TRACK_TYPE, trackPathOf, trackName } from './tracks.js';

export const KINDS = MOTION_KINDS.includes('pivot') ? MOTION_KINDS.slice() : [...MOTION_KINDS, 'pivot'];
const LEG_KINDS = new Set(['path', 'line', 'wave', 'pivot']);
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const pick = (v, list, d) => (list.includes(v) ? v : d);
const num = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const vec = (v, d) => (Array.isArray(v) && v.length >= 3 ? [num(v[0], 0), num(v[1], 0), num(v[2], 0)] : d && d.slice());
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export const EASES = {
  linear: (t) => t,
  smooth: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};
const easeInv = (f, y) => { if (f === EASES.linear) return y; let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };

const KIND_DEF = {
  path: { speed: 3, period: 8 }, line: { speed: 3, period: 4, ease: 'smooth', pause: 0.5 }, wave: { speed: 2, period: 6, amp: 1 },
  orbit: { period: 6, speed: 4 }, spin: { period: 4, amp: 90 }, bob: { period: 2, amp: 0.5 },
  swing: { period: 3, amp: 45, radius: 3 }, pivot: { period: 2.4, angle: 90, pause: 1 },
};

// Fill defaults; never throws. Unknown keys are kept. (Pure: no entity needed; per-entity defaults are added at attach.)
export function normalizeMotion(spec) {
  const raw = spec && typeof spec === 'object' ? spec : {};
  const s = { ...raw };
  s.kind = pick(s.kind, KINDS, 'line');
  const K = KIND_DEF[s.kind];
  const closedPath = s.kind === 'path' && (s.track ? s.closed !== false : !!s.closed);
  s.mode = pick(s.mode, MOTION_MODES, s.kind === 'path' ? (closedPath ? 'loop' : 'pingpong') : LEG_KINDS.has(s.kind) ? 'pingpong' : 'loop');
  s.orient = pick(s.orient, MOTION_ORIENT, 'keep');
  s.ease = pick(s.ease, MOTION_EASES, K.ease || 'linear');
  const hasSpeed = raw.speed !== undefined && raw.speed !== null && raw.speed !== '' && Number.isFinite(+raw.speed);
  const hasPeriod = raw.period !== undefined && raw.period !== null && raw.period !== '' && Number.isFinite(+raw.period);
  s.timing = raw.timing === 'speed' || raw.timing === 'period' ? raw.timing : hasSpeed ? 'speed' : hasPeriod ? 'period' : LEG_KINDS.has(s.kind) && s.kind !== 'pivot' ? 'speed' : 'period';
  s.speed = clamp(num(raw.speed, K.speed ?? 3), 0, 200);
  s.period = clamp(Math.abs(num(raw.period, K.period ?? 4)), 0.05, 36000);
  s.pause = clamp(num(raw.pause, K.pause ?? 0), 0, 600);
  s.phase = num(raw.phase, 0); s.delay = clamp(num(raw.delay, 0), 0, 36000);
  s.carry = raw.carry !== false;
  s.sync = raw.sync !== false;
  s.dir = num(raw.dir, 1) < 0 ? -1 : 1;
  if (raw.amp !== undefined || K.amp !== undefined) s.amp = num(raw.amp, K.amp ?? 0);
  if (raw.radius !== undefined || K.radius !== undefined) s.radius = Math.max(0, num(raw.radius, K.radius ?? 0));
  if (s.kind === 'orbit') s.arc = clamp(num(raw.arc, 360), 1, 36000);
  if (s.kind === 'wave') { s.length = Math.max(0.1, num(raw.length, 6)); s.wavelength = Math.max(0.1, num(raw.wavelength, 3)); }
  if (s.kind === 'pivot') {
    s.angle = clamp(num(raw.angle, K.angle), -3600, 3600);
    s.time = Math.max(0.05, num(raw.time, hasPeriod ? s.period / 2 : 1.2));
    if (raw.mode === undefined && raw.channel) s.mode = 'onSignal';
  }
  if (!(typeof s.axis === 'string' && 'xyz'.includes(s.axis) && s.axis.length === 1) && !Array.isArray(s.axis)) s.axis = s.kind === 'swing' || s.kind === 'pivot' ? 'x' : 'y';
  if (s.pts != null && !Array.isArray(s.pts)) delete s.pts;
  if (s.curve != null && !['line', 'smooth', 'round'].includes(s.curve)) delete s.curve;
  if (s.startOn != null && !['touch', 'rule', 'signal'].includes(s.startOn)) delete s.startOn;
  if (s.rail != null && !['ground', 'fly'].includes(s.rail)) delete s.rail;
  s.leash = Math.max(0.5, num(raw.leash, 4));
  return s;
}

// Legacy moving_platform / elevator / signal_platform props -> an equivalent $motion (editor adapter, PLAN3 3.1).
export function legacyMotion(part) {
  const pr = (part && part.props) || {}, type = part?.type;
  const off = vec(pr.offset, type === 'elevator' ? [0, 8, 0] : [0, 0, 6]);
  const yaw = ((part?.rot || 0) * Math.PI) / 2 + ((part?.yaw || 0) * Math.PI) / 180, c = Math.cos(yaw), sn = Math.sin(yaw);
  const to = [off[0] * c + off[2] * sn, off[1], -off[0] * sn + off[2] * c];
  const speed = Math.max(0.2, num(pr.speed, 3)), ease = pr.easing === 'linear' ? 'linear' : 'smooth';
  if (type === 'signal_platform') return { kind: 'line', pts: [[0, 0, 0], to], speed, ease, mode: 'onSignal', channel: pr.channel || 'A', invert: !!pr.inverted, pause: 0 };
  if (type === 'elevator') return { kind: 'line', pts: [[0, 0, 0], to], speed, ease: 'smooth', mode: 'once', startOn: 'touch', pause: 0 };
  const mode = ['pingpong', 'loop', 'once'].includes(pr.mode) ? pr.mode : 'pingpong';
  const m = { kind: 'line', pts: [[0, 0, 0], to], speed, ease, mode, pause: Math.max(0, num(pr.pause, 0.6)) };
  if (mode === 'loop') { const d = Math.hypot(...to) / 2; Object.assign(m, { kind: 'orbit', center: [off[0] / 2, off[1] / 2, off[2] / 2], radius: d, period: (Math.PI * 2 * d) / speed, timing: 'period', ease: 'linear' }); delete m.pts; }
  if (pr.startOnStep) m.startOn = 'touch';
  return m;
}

// ------------------------------------------------------------------ small vector / quaternion helpers (no allocation in hot paths)
const axisVec = (axis) => (Array.isArray(axis) ? (() => { const l = Math.hypot(+axis[0] || 0, +axis[1] || 0, +axis[2] || 0) || 1; return [(+axis[0] || 0) / l, (+axis[1] || 0) / l, (+axis[2] || 0) / l]; })() : axis === 'x' ? [1, 0, 0] : axis === 'z' ? [0, 0, 1] : [0, 1, 0]);
// rotate local v about unit axis k by angle a (Rodrigues), into out
function rotAxis(v, k, a, out) {
  const c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
  const cx = k[1] * v[2] - k[2] * v[1], cy = k[2] * v[0] - k[0] * v[2], cz = k[0] * v[1] - k[1] * v[0];
  out[0] = v[0] * c + cx * s + k[0] * d; out[1] = v[1] * c + cy * s + k[1] * d; out[2] = v[2] * c + cz * s + k[2] * d; return out;
}
// local (part frame) -> world offset for a part yaw
const toWorldDir = (v, yaw, out) => { const c = Math.cos(yaw), s = Math.sin(yaw); const x = v[0] * c + v[2] * s, z = -v[0] * s + v[2] * c; out[0] = x; out[1] = v[1]; out[2] = z; return out; };
const quatAxis = (k, a, out) => { const h = a / 2, s = Math.sin(h); out[0] = k[0] * s; out[1] = k[1] * s; out[2] = k[2] * s; out[3] = Math.cos(h); return out; };
const quatMul = (a, b, out) => { const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]; out[0] = x; out[1] = y; out[2] = z; out[3] = w; return out; };
const quatRot = (q, v, out) => { // rotate vector by quaternion
  const [qx, qy, qz, qw] = q, x = v[0], y = v[1], z = v[2];
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  out[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy; out[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz; out[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx; return out;
};
const qY = (a, out) => quatAxis([0, 1, 0], a, out);
const isIdent = (q) => !q || (Math.abs(q[0]) < 1e-7 && Math.abs(q[1]) < 1e-7 && Math.abs(q[2]) < 1e-7);

// ------------------------------------------------------------------ evaluator (pure): spec + base -> pose at motion time t
// Leg timeline: events [{t0, t1, type:'run'|'wait', segs:[{sa, sb, ta, tb}], D, s, node, next}] over one cycle T.
function buildTimeline(track, sp) {
  const L = track.length, nodeS = track.nodeS, nodes = track.nodes || [], n = nodeS.length, closed = !!track.closed;
  const mode = sp.mode, ease = EASES[sp.ease] || EASES.linear;
  // forward visits [{s, node}] and the control segment between consecutive visits (speedMul of the segment's start node)
  const fwd = []; for (let i = 0; i < n; i++) fwd.push({ s: nodeS[i], node: i }); if (closed) fwd.push({ s: L, node: 0 });
  if (fwd.length < 2) fwd.push({ s: L, node: Math.max(0, n - 1) });
  const fsegs = []; for (let k = 0; k + 1 < fwd.length; k++) fsegs.push({ a: fwd[k], b: fwd[k + 1], mul: nodes[fwd[k].node]?.speedMul || 1 });
  const legs = [fsegs];
  if (mode === 'pingpong') legs.push(fsegs.slice().reverse().map((g) => ({ a: g.b, b: g.a, mul: g.mul })));
  const endPause = mode !== 'loop' || closed; // loop on an open route jumps back: its pause sits at the start instead
  let travelUnits = 0, waits = mode === 'loop' && !closed ? sp.pause : 0;
  for (const leg of legs) leg.forEach((g, i) => { travelUnits += Math.abs(g.b.s - g.a.s) / g.mul; waits += (nodes[g.b.node]?.wait || 0) + (i === leg.length - 1 && endPause ? sp.pause : 0); });
  let v;
  if (sp.kind === 'pivot') v = Math.abs(sp.angle || 1) / Math.max(0.05, sp.time);
  else if (sp.timing === 'period') v = travelUnits / Math.max(0.05, sp.period - waits);
  else v = sp.speed;
  if (!(v > 0)) v = 0;
  const ev = []; let t = 0, halfT = 0;
  const addWait = (dur, s, node, end) => { if (dur > 1e-6) { ev.push({ t0: t, t1: t + dur, type: 'wait', s, node, end }); t += dur; } };
  if (mode === 'loop' && !closed) addWait(sp.pause, fwd[0].s, 0, true);
  for (let li = 0; li < legs.length && Number.isFinite(t); li++) {
    const leg = legs[li]; let run = null;
    for (let i = 0; i < leg.length; i++) {
      const g = leg[i], len = Math.abs(g.b.s - g.a.s), dt = v > 0 ? len / (v * g.mul) : Infinity;
      if (!run) run = { type: 'run', segs: [], D: 0, sa: g.a.s, arrivals: [] };
      if (len > 0) { run.segs.push({ sa: g.a.s, sb: g.b.s, ta: run.D, tb: run.D + dt }); run.D += dt; }
      const end = i === leg.length - 1;
      const w = (nodes[g.b.node]?.wait || 0) + (end && endPause ? sp.pause : 0);
      run.arrivals.push({ raw: run.D, node: g.b.node, end });
      if (w > 1e-6 || end) {
        run.sb = g.b.s; run.t0 = t;
        if (!Number.isFinite(run.D)) { run.t1 = Infinity; ev.push(run); t = Infinity; break; }
        if (run.D > 0) { run.t1 = t + run.D; ev.push(run); t += run.D; }
        addWait(w, g.b.s, g.b.node, end); run = null;
      }
    }
    if (li === 0) halfT = t;
  }
  const arrivals = [];
  for (const e of ev) if (e.type === 'run' && Number.isFinite(e.t1)) for (const a of e.arrivals) arrivals.push({ t: e.t0 + (e.D > 0 ? easeInv(ease, a.raw / e.D) * (e.t1 - e.t0) : 0), node: a.node, end: a.end });
  // during a wait, which way does the next run go (follow orientation turns round during the pause)
  for (let i = 0; i < ev.length; i++) if (ev[i].type === 'wait') for (let j = 1; j <= ev.length; j++) { const e = ev[(i + j) % ev.length]; if (e.type === 'run') { ev[i].nextDir = e.sb >= e.sa ? 1 : -1; break; } }
  const T = ev.length ? ev[ev.length - 1].t1 : 0;
  return { ev, T, halfT: legs.length > 1 ? halfT : T, arrivals, ease, v, legs: legs.length, closed };
}
// evaluate a timeline at cycle time u -> {s, dir (+1/-1/0), nextDir}
function evalTimeline(tl, u, out) {
  const ev = tl.ev; if (!ev.length) { out.s = 0; out.dir = 0; out.nextDir = 1; return out; }
  let lo = 0, hi = ev.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ev[m].t0 <= u) lo = m; else hi = m - 1; }
  const e = ev[lo];
  if (e.type === 'wait') { out.s = e.s; out.dir = 0; out.nextDir = e.nextDir || 1; return out; }
  if (!Number.isFinite(e.t1)) { out.s = e.sa; out.dir = 0; out.nextDir = e.sb >= e.sa ? 1 : -1; return out; }
  const r = clamp((u - e.t0) / (e.t1 - e.t0), 0, 1), raw = tl.ease(r) * e.D;
  const segs = e.segs; let k = 0; while (k < segs.length - 1 && segs[k].tb < raw) k++;
  const g = segs[k]; if (!g) { out.s = e.sa; out.dir = 0; out.nextDir = 1; return out; }
  const f = g.tb > g.ta ? clamp((raw - g.ta) / (g.tb - g.ta), 0, 1) : 1;
  out.s = g.sa + (g.sb - g.sa) * f; out.dir = g.sb >= g.sa ? 1 : -1; out.nextDir = out.dir;
  return out;
}

// Build the pure evaluator for a normalised spec. base = {pos:[x,y,z], yaw}. opts.track(name) -> world Path (for spec.track).
export function makeEvaluator(sp, base, opts = {}) {
  const bp = vec(base?.pos, [0, 0, 0]), byaw = num(base?.yaw, 0);
  const kind = sp.kind; const E = { kind, leg: LEG_KINDS.has(kind), T: 1, tl: null, path: null, world: false };
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];
  const axisL = axisVec(sp.axis), axisW = toWorldDir(axisL, byaw, [0, 0, 0]);
  const ease = EASES[sp.ease] || EASES.linear;
  if (kind === 'path' || kind === 'line') {
    let path = null;
    if (sp.track && opts.track) { path = opts.track(sp.track); if (path) E.world = true; }
    if (!path) {
      let pts = Array.isArray(sp.pts) && sp.pts.length >= 1 ? sp.pts : null;
      if (kind === 'line') {
        if (pts && pts.length > 2) pts = [pts[0], pts[pts.length - 1]];
        if (!pts || pts.length < 2) { const to = vec(sp.to, null) || toWorldDir([0, 0, 6], byaw, [0, 0, 0]); pts = [(pts && pts[0]) || [0, 0, 0], to]; }
      }
      if (!pts) pts = [[0, 0, 0], toWorldDir([0, 0, 6], byaw, [0, 0, 0])];
      path = makePath({ pts, closed: kind === 'path' && !!sp.closed, curve: kind === 'line' ? 'line' : sp.curve || 'smooth', radius: sp.radius ?? 1, nodes: sp.nodes, sharp: sp.sharp });
    }
    E.path = path; E.tl = buildTimeline(path, sp);
  } else if (kind === 'wave') {
    const L = sp.length; E.path = makePath({ pts: [[0, 0, 0], [0, 0, L]] }); E.tl = buildTimeline(E.path, sp);
  } else if (kind === 'pivot') {
    const A = Math.abs(sp.angle) || 1; E.tl = buildTimeline({ length: A, nodeS: [0, A], nodes: [{ wait: 0, speedMul: 1 }, { wait: 0, speedMul: 1 }], closed: false }, sp);
  } else {
    let T = sp.period;
    if (kind === 'orbit' && sp.timing === 'speed' && sp.speed > 0) T = Math.max(0.05, (TAU * (sp.radius || 1) * (sp.arc / 360)) / sp.speed);
    E.T = T;
  }
  if (E.tl) E.T = E.tl.T || 0;
  // orbit geometry (local frame): centre and the start angle
  let oc = null, oR = 0, o0 = 0, oe1 = null, oe2 = null;
  if (kind === 'orbit') {
    const hasC = Array.isArray(sp.center) && sp.center.length >= 3;
    oR = sp.radius ?? 4;
    oc = hasC ? vec(sp.center, [0, 0, 0]) : (sp.axis === 'x' || sp.axis === 'z' ? [0, oR, 0] : [0, 0, oR]); // default: start on the circle
    // basis perpendicular to the axis: e1 from the centre toward the part (or any perpendicular), e2 = axis x e1
    let r = [-oc[0], -oc[1], -oc[2]]; const d = r[0] * axisL[0] + r[1] * axisL[1] + r[2] * axisL[2]; r = [r[0] - axisL[0] * d, r[1] - axisL[1] * d, r[2] - axisL[2] * d];
    let l = Math.hypot(...r); if (l < 1e-6) { r = Math.abs(axisL[1]) > 0.9 ? [0, 0, -1] : [0, -1, 0]; l = 1; }
    if (hasC && (sp.radius === undefined || sp.radius === null)) oR = l;
    oe1 = [r[0] / l, r[1] / l, r[2] / l]; oe2 = [axisL[1] * oe1[2] - axisL[2] * oe1[1], axisL[2] * oe1[0] - axisL[0] * oe1[2], axisL[0] * oe1[1] - axisL[1] * oe1[0]];
    o0 = 0;
  }
  const pv = vec(sp.pivot, [0, 0, 0]);
  const off = vec(sp.offset, [0, 0, 0]);
  const te = { s: 0, dir: 0, nextDir: 1 }, _pa = { x: 0, y: 0, z: 0 }, _pt = { x: 0, y: 0, z: 1 }, _tan = [0, 0, 1];
  const bend = !E.world && opts.bend || null, _b = { x: 0, z: 0, turn: 0 }; E.bend = bend; // laid along a 2D Path (Band.js bendAt)
  // cyclic fraction for time t
  const cyc = (t) => {
    const T = E.T; if (!(T > 0)) return 0;
    if (sp.mode === 'once') return clamp(t / T, 0, 1);
    let f = (t / T) % 1; if (f < 0) f += 1; return f;
  };
  // pose(t, out): out = {pos:[x,y,z] world target, yawD (rad about world Y), tilt:[x,y,z,w] local or null, tan:[x,y,z] world | null, s, dir, curv}
  E.pose = (t, out) => {
    flat(t, out); if (!bend) return out;
    bend.to(out.pos[0], out.pos[2], _b); out.pos[0] = _b.x; out.pos[2] = _b.z; out.yawD += _b.turn;
    if (out.tan) { const c = Math.cos(_b.turn), s = Math.sin(_b.turn), x = out.tan[0], z = out.tan[2]; out.tan = [x * c + z * s, out.tan[1], -x * s + z * c]; }
    return out;
  };
  const flat = (t, out) => {
    out.tilt = null; out.yawD = 0; out.tan = null; out.dir = 0; out.curv = 0; out.s = 0;
    const P = out.pos;
    if (E.tl) {
      let u = t;
      const T = E.T;
      if (sp.mode === 'once' || sp.mode === 'onSignal') u = clamp(t, 0, T);
      else if (T > 0 && Number.isFinite(T)) { u = t % T; if (u < 0) u += T; } else u = Math.max(0, t);
      evalTimeline(E.tl, u, te); out.s = te.s; out.dir = te.dir; out.nextDir = te.nextDir;
      const tdir = te.dir || te.nextDir || 1;
      if (kind === 'path' || kind === 'line') {
        const a = E.path.at(te.s, _pa); const g = E.path.tangentAt(te.s, _pt);
        if (E.world) { toWorldDir(off, byaw, tmp); P[0] = a.x + tmp[0]; P[1] = a.y + tmp[1]; P[2] = a.z + tmp[2]; }
        else { P[0] = bp[0] + a.x; P[1] = bp[1] + a.y; P[2] = bp[2] + a.z; }
        _tan[0] = g.x * tdir; _tan[1] = g.y * tdir; _tan[2] = g.z * tdir; out.tan = _tan; out.curv = sp.orient === 'bank' ? E.path.curvatureAt(te.s) * tdir : 0;
      } else if (kind === 'wave') {
        const k = TAU / sp.wavelength, s = te.s, amp = sp.amp;
        const fwd = toWorldDir([0, 0, 1], byaw + num(sp.way, 0) * DEG, tmp), up = axisW;
        const w = Math.sin(s * k) * amp, dw = Math.cos(s * k) * amp * k;
        P[0] = bp[0] + fwd[0] * s + up[0] * w; P[1] = bp[1] + fwd[1] * s + up[1] * w; P[2] = bp[2] + fwd[2] * s + up[2] * w;
        const tx = fwd[0] + up[0] * dw, ty = fwd[1] + up[1] * dw, tz = fwd[2] + up[2] * dw, l = Math.hypot(tx, ty, tz) || 1;
        out.tan = [(tx / l) * tdir, (ty / l) * tdir, (tz / l) * tdir];
      } else { // pivot: rotate about the hinge
        const a = Math.sign(sp.angle || 1) * te.s * DEG;
        const hl = pv; // local hinge
        rotAxis([-hl[0], -hl[1], -hl[2]], axisL, a, tmp); // origin relative to hinge, rotated (local)
        tmp[0] += hl[0]; tmp[1] += hl[1]; tmp[2] += hl[2];
        toWorldDir(tmp, byaw, tmp2); P[0] = bp[0] + tmp2[0]; P[1] = bp[1] + tmp2[1]; P[2] = bp[2] + tmp2[2];
        if (Math.abs(axisL[1]) > 0.999 && !Array.isArray(sp.axis)) out.yawD = a * axisL[1]; else out.tilt = quatAxis(axisL, a, [0, 0, 0, 1]);
      }
      return out;
    }
    // cyclic kinds
    const f0 = cyc(t); const pp = sp.mode === 'pingpong' && (kind === 'orbit' || kind === 'spin');
    const f = pp ? ease(f0 < 0.5 ? f0 * 2 : 2 - f0 * 2) : ease(f0);
    P[0] = bp[0]; P[1] = bp[1]; P[2] = bp[2]; out.s = f;
    if (kind === 'orbit') {
      const th = o0 + sp.dir * TAU * (sp.arc / 360) * f, c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) tmp[k] = oc[k] + (oe1[k] * c + oe2[k] * s) * oR;
      toWorldDir(tmp, byaw, tmp2); P[0] += tmp2[0]; P[1] += tmp2[1]; P[2] += tmp2[2];
      // tangent (local) = d/dth
      for (let k = 0; k < 3; k++) tmp[k] = (-oe1[k] * s + oe2[k] * c) * sp.dir * (pp && f0 >= 0.5 ? -1 : 1);
      out.tan = toWorldDir(tmp, byaw, [0, 0, 0]); out.dir = 1; out.curv = 1 / Math.max(0.1, oR) * sp.dir;
      const ang = th - o0;
      if (sp.orient === 'follow' || sp.orient === 'bank') { if (Math.abs(axisL[1]) > 0.999) out.yawD = ang * axisL[1]; else out.tilt = quatAxis(axisL, ang, [0, 0, 0, 1]); out.tan = null; }
    } else if (kind === 'spin') {
      const ang = sp.dir * (sp.mode === 'pingpong' ? (sp.amp || 90) * DEG * f : TAU * f);
      if (Math.abs(axisL[1]) > 0.999 && !Array.isArray(sp.axis)) out.yawD = ang * axisL[1]; else out.tilt = quatAxis(axisL, ang, [0, 0, 0, 1]);
    } else if (kind === 'bob') {
      const w = Math.sin(TAU * f) * sp.amp; P[0] += axisW[0] * w; P[1] += axisW[1] * w; P[2] += axisW[2] * w;
    } else if (kind === 'swing') {
      const th = Math.sin(TAU * f) * (sp.amp * DEG);
      if (Math.abs(axisL[1]) > 0.999 && !Array.isArray(sp.axis)) out.yawD = th; // a sweeper: yaw back and forth in place
      else {
        const R = sp.radius || 0;
        if (R > 0) { rotAxis([0, -R, 0], axisL, th, tmp); tmp[1] += R; toWorldDir(tmp, byaw, tmp2); P[0] += tmp2[0]; P[1] += tmp2[1]; P[2] += tmp2[2]; }
        out.tilt = quatAxis(axisL, th, [0, 0, 0, 1]); out.swingTilt = true;
      }
    }
    return out;
  };
  return E;
}

const newPose = () => ({ pos: [0, 0, 0], yawD: 0, tilt: null, tan: null, s: 0, dir: 0, curv: 0 });
// Pure preview pose (editor Preview clock, time beads, ghosts): no entity, no state. base = {pos:[x,y,z], yaw (rad)}.
// opts.track(name) -> world Path. Returns {pos:[x,y,z], yaw, tilt:[x,y,z,w]|null, s}.
export function samplePose(spec, t, base = {}, opts = {}) {
  const sp = normalizeMotion(spec); const E = makeEvaluator(sp, base, opts); const o = newPose();
  const tt = Math.max(0, (+t || 0) - sp.delay) + sp.phase * (E.T || 0);
  E.pose(tt, o);
  let yaw = num(base.yaw, 0) + o.yawD;
  if ((sp.orient === 'follow' || sp.orient === 'bank') && o.tan && Math.hypot(o.tan[0], o.tan[2]) > 1e-4) yaw = Math.atan2(o.tan[0], o.tan[2]) + num(sp.yawOffset, 0) * DEG;
  return { pos: o.pos.slice(), yaw, tilt: o.tilt ? o.tilt.slice() : null, s: o.s, cycle: E.T };
}

// ------------------------------------------------------------------ entity glue
const SHIFT_VEC = ['home', 'base', 'anchor', 'origin', 'center', 'centre'];
const SHIFT_YAW = ['homeYaw', 'yaw0', 'baseYaw'];
function hasSolid(e) { return (e.colliders || []).some((c) => c && c.solid && c.enabled !== false) || (e.colliderDescs || []).some((d) => d && d.flags?.solid !== false && !d.flags?.sensor && !d.flags?.water); }
// A grab volume is the physical face of an otherwise non-solid piece.
// Looking for it separately keeps the existing swing orientation defaults.
function hasGrip(e) {
  return e.movesAir || // a pull with nothing solid of its own turns as well (parts/gravityShape.js)
    e.colliders?.some(c => c?.flags?.climb || c?.desc?.climb) ||
    e.colliderDescs?.some(d => d?.flags?.climb || d?.climb);
}
function unstatic(e, ctx) {
  const w = ctx?.worldRef;
  if (e._batched && w?._batch) { try { w._batch.unbatch(e); } catch (err) { /* ignore */ } }
  if (e._static) { e._static = false; if (e.object3D) e.object3D.matrixAutoUpdate = true; if (w) { w._partition = w._dynSrc = null; w._egDirty=true; } }
}
// a child group that carries visual tilt (pitch / roll / arbitrary hinge rotation) under the yaw World sets on object3D
function tiltNode(e) {
  const o = e.object3D; if (!o || !o.isObject3D) return null;
  if (e._motionTilt && e._motionTilt.parent === o) return e._motionTilt;
  const g = new THREE.Group(); g.name = 'motionTilt';
  const kids = o.children.slice(); for (const k of kids) g.add(k);
  o.add(g); e._motionTilt = g; return g;
}
const PATHMOVER = (e) => e && e.off && e.off.isVector3 && 'legDur' in e && typeof e.step === 'function';
function shiftEntity(e, dx, dy, dz, dyaw) {
  e.pos.x += dx; e.pos.y += dy; e.pos.z += dz;
  for (const k of SHIFT_VEC) { const v = e[k]; if (v && v.isVector3 && v !== e.pos) { v.x += dx; v.y += dy; v.z += dz; } }
  if (dyaw) { e.yaw = (e.yaw || 0) + dyaw; for (const k of SHIFT_YAW) if (Number.isFinite(e[k])) e[k] += dyaw; if (e.turnTarget !== undefined && Number.isFinite(e.turnTarget)) e.turnTarget += dyaw; }
}

const _q1 = [0, 0, 0, 1], _q2 = [0, 0, 0, 1], _q3 = [0, 0, 0, 1], _v1 = [0, 0, 0];
// the visual tilt about the part origin, applied AFTER the part's (maybe non-uniform) scale like its colliders: the tilt node
// sits inside the scaled object3D, so it gets S^-1 Q S (a stretched wall on a hinge turns as a stretched wall, never sheared)
const _tm = new THREE.Matrix4(), _tsm = new THREE.Matrix4(), _tsi = new THREE.Matrix4(), _tqq = new THREE.Quaternion();
function setTiltNode(o, q, sc) {
  const nu = sc && (Math.abs(sc.x - sc.y) > 1e-6 || Math.abs(sc.x - sc.z) > 1e-6) && sc.x && sc.y && sc.z;
  if (!nu) { if (!o.matrixAutoUpdate) o.matrixAutoUpdate = true; if (q) o.quaternion.set(q[0], q[1], q[2], q[3]); else o.quaternion.set(0, 0, 0, 1); return; }
  o.matrixAutoUpdate = false; o.quaternion.set(0, 0, 0, 1);
  if (!q) { o.matrix.identity(); o.matrixWorldNeedsUpdate = true; return; }
  _tsm.makeScale(sc.x, sc.y, sc.z); _tsi.makeScale(1 / sc.x, 1 / sc.y, 1 / sc.z); _tm.makeRotationFromQuaternion(_tqq.set(q[0], q[1], q[2], q[3]));
  o.matrix.copy(_tsi).multiply(_tm).multiply(_tsm); o.matrixWorldNeedsUpdate = true;
}
// p2_moving: a solid's tilt for its colliders (entity._colTilt, a fresh array whenever it changes: World._syncColliders compares
// references to see the material move; null when level)
function colTilt(e, q) {
  const cur = e._colTilt || null;
  if (!q || isIdent(q)) { if (cur) e._colTilt = null; return; }
  if (cur && Math.abs(cur[0] - q[0]) < 1e-9 && Math.abs(cur[1] - q[1]) < 1e-9 && Math.abs(cur[2] - q[2]) < 1e-9 && Math.abs(cur[3] - q[3]) < 1e-9) return;
  e._colTilt = [q[0], q[1], q[2], q[3]];
}

export function attachMover(entity, spec, ctx) {
  if (!entity || !entity.pos) return null;
  ctx = ctx || entity.ctx || {};
  const rawSpec = spec ?? entity.part?.props?.$motion;
  // track followers inherit the track's riding settings (speed / mode / orient / ease / closed) unless they set their own
  let merged = rawSpec && typeof rawSpec === 'object' ? { ...rawSpec } : {};
  if (merged.track && typeof ctx.motion?.trackPart === 'function') {
    const tp = ctx.motion.trackPart(merged.track); const tpr = tp?.props || {};
    if (tp) {
      if (merged.kind === undefined) merged.kind = 'path';
      for (const k of ['speed', 'mode', 'orient', 'ease', 'pause']) if (merged[k] === undefined && tpr[k] !== undefined && tpr[k] !== '') merged[k] = tpr[k];
      if (merged.period === undefined && merged.speed === undefined && tpr.lap > 0) merged.period = tpr.lap;
      if (merged.channel === undefined && tpr.channel) merged.channel = tpr.channel;
      if (merged.closed === undefined) merged.closed = !!ctx.motion.track(merged.track)?.closed;
    }
  }
  const sp = normalizeMotion(merged);
  const isActor = !!entity.isActor && entity !== ctx.player;
  const solid = hasSolid(entity), tiltContacts = solid || hasGrip(entity);
  if (rawSpec?.orient === undefined && sp.kind === 'swing') sp.orient = solid ? 'keep' : 'follow';
  if (rawSpec?.orient === undefined && isActor && LEG_KINDS.has(sp.kind) && sp.kind !== 'pivot') sp.orient = 'follow';
  const base = { pos: [entity.pos.x, entity.pos.y, entity.pos.z], yaw: num(entity.yaw, 0) };
  const trackFn = (name) => ctx.motion?.track?.(name) || null;
  const bend = bendOf(entity.part, (ctx.level || ctx.world?.level)?.parts);
  let E = makeEvaluator(sp, base, { track: trackFn, bend });
  // rail for gravity actors
  let rail = null;
  if (isActor) {
    if (sp.rail) rail = sp.rail;
    else {
      const grav = num(entity.gravity, 40) > 0 && !entity.flying && !entity.noPhysics;
      let flat = true; if (E.path) { const b = E.path.bounds(); flat = b.max[1] - b.min[1] < 1.2; } else if (sp.kind !== 'wave') flat = false;
      rail = grav && (sp.kind === 'path' || sp.kind === 'line') && flat ? 'ground' : 'fly';
    }
  }
  const tilts = !!(sp.kind === 'pivot' || sp.kind === 'swing' || sp.orient === 'bank' || (sp.kind === 'spin' && !(sp.axis === 'y')) || (sp.kind === 'orbit' && sp.orient !== 'keep' && sp.axis !== 'y'));
  const wantTilt = (q, o) => !!q && (o.swingTilt ? sp.orient !== 'keep' || !(sp.radius > 0) : true);
  const pose = newPose();
  const m = {
    entity, spec: sp, group: partGroups(entity.part), playing: !sp.startOn && sp.mode !== 'onSignal' || (sp.mode === 'onSignal'),
    s: 0, clock: 0, dir: 1, speedK: 1, cycle: E.T, vel: { x: 0, y: 0, z: 0 }, done: false, rail, followers: [], base,
    _armed: !sp.startOn, _lastT: null, _target: base.pos.slice(), _yaw: base.yaw, _yawTgt: base.yaw, _roll: 0, _pitch: 0, _tiltQ: null, _sig: false,
    update(dt) { step(dt); },
    start() { if (!m._armed) { m._armed = true; m.clock = 0; m._lastT = null; } m.playing = true; m.done = false; return true; },
    stop() { m.playing = false; return true; },
    reverse() {
      if (E.tl && sp.mode === 'pingpong' && E.tl.legs > 1 && E.T > 0) { // jump to the matching time on the other half
        const u = cycTime(), half = E.tl.halfT; const target = m.s; let lo, hi;
        if (u < half) { lo = half; hi = E.T; } else { lo = 0; hi = half; }
        const fwd = u >= half; // searching the forward half: s rising
        for (let i = 0; i < 48; i++) { const mid = (lo + hi) / 2; evalTimeline(E.tl, mid, _te); if ((fwd ? _te.s < target : _te.s > target)) lo = mid; else hi = mid; }
        const nu = (lo + hi) / 2; m.clock += nu - u; m._lastT = null; return true;
      }
      m.dir = -m.dir; m.done = false; return true;
    },
    setSpeed(k) { m.speedK = clamp(num(k, 1), -20, 20); return true; },
    reset() { m.clock = sp.sync && !sp.startOn && sp.mode !== 'onSignal' ? num(ctx.time, 0) : 0; m.dir = 1; m.speedK = 1; m.done = false; m._armed = !sp.startOn; m.playing = !sp.startOn; m._lastT = null; return true; },
    sample(t) { const o = newPose(); E.pose(t, o); return { pos: o.pos.slice(), yawD: o.yawD, tilt: o.tilt && o.tilt.slice(), s: o.s }; },
    dispose() { restore(); },
    rebuild() { E = makeEvaluator(sp, base, { track: trackFn, bend }); m.cycle = E.T; },
  };
  const _te = { s: 0, dir: 0, nextDir: 1 };
  m.clock = sp.sync && !sp.startOn && sp.mode !== 'onSignal' ? num(ctx.time, 0) : 0;
  const cycTime = () => { const t = Math.max(0, m.clock - sp.delay) + sp.phase * (E.T || 0); const T = E.T; return T > 0 && Number.isFinite(T) ? ((t % T) + T) % T : t; };
  // ---- entity preparation
  unstatic(entity, ctx);
  if (PATHMOVER(entity)) { entity.off.set(0, 0, 0); entity.dist = 0.01; } // legacy moving_platform: $motion replaces its own offset motion
  const saved = [];
  const override = (k, v) => { saved.push([k, Object.prototype.hasOwnProperty.call(entity, k), entity[k]]); entity[k] = v; };
  if (isActor) {
    if (!sp.think) override('think', function () {});
    if (rail === 'fly') { override('physicsStep', function () {}); override('followPlatform', function () {}); }
  }
  let tiltG = tilts ? tiltNode(entity) : null;
  if (!sp.carry) for (const c of entity.colliders || []) if (c && c.flags) c.flags.noCarry = true; // honoured once the HOOKS3 collision hook lands
  function restore() {
    for (let i = saved.length - 1; i >= 0; i--) { const [k, own, v] = saved[i]; if (own) entity[k] = v; else delete entity[k]; }
    saved.length = 0;
    if (tiltG) setTiltNode(tiltG, null, null);
    for (const f of m.followers) if (f.tilt) setTiltNode(f.tilt, null, null);
    if (entity._colTilt) { entity._colTilt = null; try { ctx.world?._refreshOwner?.(entity); } catch (err) { /* ignore */ } }
  }
  // ---- rigid group followers
  if (sp.rigid) {
    const gname = typeof sp.rigid === 'string' ? sp.rigid : m.group[0];
    const list = gname ? (ctx.entities || []).filter((e) => e && e !== entity && e.pos && e !== ctx.player && partGroups(e.part).includes(gname)) : [];
    for (const f of list) {
      unstatic(f, ctx);
      const rel = [f.pos.x - base.pos[0], f.pos.y - base.pos[1], f.pos.z - base.pos[2]];
      m.followers.push({ e: f, rel, yaw0: num(f.yaw, 0), last: [f.pos.x, f.pos.y, f.pos.z], lastYaw: num(f.yaw, 0), tilt: tilts ? tiltNode(f) : null, actor: !!f.isActor, tiltContacts: hasSolid(f) || hasGrip(f) });
    }
  }
  // ---- touch detection (startOn touch)
  const touches = () => {
    const p = ctx.player; if (!p || p.dead || !p.pos) return false;
    const owners = [entity, ...m.followers.map((f) => f.e)];
    const g = p.groundCollider || p.body?.groundCollider; if (g && p.grounded !== false && owners.includes(g.owner)) return true;
    const ov = p.body?.overlaps; if (Array.isArray(ov)) for (const c of ov) if (c && owners.includes(c.owner)) return true;
    if (!(entity.colliders || []).length) { const dx = p.pos.x - entity.pos.x, dy = p.pos.y - entity.pos.y, dz = p.pos.z - entity.pos.z; if (dx * dx + dz * dz < 1.2 * 1.2 && Math.abs(dy) < 1.5) return true; }
    return false;
  };
  const sigOn = () => { const ch = sp.channel; if (!ch) return true; const on = !!ctx.signals?.get?.(ch); return sp.invert ? !on : on; };
  // ---- arrivals
  const fireArrival = (a) => {
    const node = E.path?.nodes?.[a.node] || null; const sig = node?.signal || '';
    if (!(a.end || sig || node?.name || node?.wait > 0)) return;
    if (sig) { try { ctx.signals?.pulse?.(sig); } catch (err) { /* ignore */ } }
    const payload = { group: m.group[0] || '', groups: m.group, entity, node: a.node, name: node?.name || sig || '', end: !!a.end, mover: m };
    try { ctx.rules?.fire?.('moverArrived', payload); } catch (err) { /* ignore */ }
    try { ctx.events?.emit?.('moverArrived', payload); } catch (err) { /* ignore */ }
  };
  const scanArrivals = (t0, t1) => {
    const tl = E.tl; if (!tl || !tl.arrivals.length || t0 === t1) return;
    const T = E.T; if (!(T > 0) || !Number.isFinite(T)) return;
    const once = sp.mode === 'once' || sp.mode === 'onSignal';
    const lo = Math.min(t0, t1), hi = Math.max(t0, t1); let fired = 0;
    if (once) { for (const a of tl.arrivals) if (a.t > lo && a.t <= hi && fired++ < 8) fireArrival(a); return; }
    const c0 = Math.floor(lo / T), c1 = Math.min(c0 + 3, Math.floor(hi / T));
    for (let c = c0; c <= c1; c++) for (const a of tl.arrivals) { const at = c * T + a.t; if (at > lo && at <= hi && fired++ < 8) fireArrival(a); }
  };
  // ---- apply a world pose to an entity
  const applyTo = (e, tx, ty, tz, tyaw, last, lastYaw, dt, actorMode, tiltObj, tiltQ) => {
    const dx = tx - last[0], dy = ty - last[1], dz = tz - last[2]; let dyaw = wrapA(tyaw - lastYaw);
    if (actorMode === 'ground') {
      // steer: feed-forward route velocity + proportional pull toward the route point; physics (gravity, walls) stays on
      const b = e.body; if (b && b.vel && dt > 0) {
        const ex = tx - e.pos.x, ez = tz - e.pos.z; const fx = dx / dt, fz = dz / dt;
        let vx = fx + ex * 6, vz = fz + ez * 6; const cap = Math.max(4, Math.hypot(fx, fz) * 1.8 + 1.5), h = Math.hypot(vx, vz);
        if (h > cap) { vx *= cap / h; vz *= cap / h; }
        b.vel.x = vx; b.vel.z = vz;
      }
      if (e.home && e.home.isVector3) { e.home.x += dx; e.home.z += dz; }
      const cur = num(e.yaw, 0); const dy2 = wrapA(tyaw - cur); const mx = 12 * dt; e.yaw = cur + clamp(dy2, -mx, mx);
      if (Number.isFinite(e.homeYaw)) e.homeYaw = e.yaw;
      return;
    }
    if (actorMode === 'fly') {
      e.pos.set(tx, ty, tz); if (dyaw) e.yaw = num(e.yaw, 0) + dyaw;
      for (const k of SHIFT_VEC) { const v = e[k]; if (v && v.isVector3 && v !== e.pos) { v.x += dx; v.y += dy; v.z += dz; } }
      if (e.body?.vel && dt > 0) e.body.vel.set(dx / dt, dy / dt, dz / dt);
      if (e.body) e.body.grounded = false;
    } else shiftEntity(e, dx, dy, dz, dyaw);
    if (tiltObj) setTiltNode(tiltObj, tiltQ, e.scale);
    if (typeof e.setPose === 'function') e.setPose(e.pos, e.yaw); else { try { ctx.world?._refreshOwner?.(e); } catch (err) { /* ignore */ } }
  };
  // ---- the step
  let lastTarget = base.pos.slice(), lastYaw = base.yaw;
  function step(dt) {
    if (!(dt >= 0)) dt = 0;
    const ts = Number.isFinite(ctx.timeScale) && ctx.timeScale >= 0 ? ctx.timeScale : 1; const h = dt * ts;
    if (!m._armed) {
      if (sp.startOn === 'touch' && touches()) { m.start(); try { ctx.audio?.play?.('switch', { pos: entity.pos, pitch: 1.4, volume: 0.5 }); } catch (err) { /* ignore */ } }
      else if (sp.startOn === 'signal' && sp.channel && sigOn()) m.start();
    }
    let rate = 0;
    if (m._armed && m.playing) rate = m.dir * m.speedK;
    const gate = sigOn();
    if (sp.mode === 'onSignal') {
      if (E.tl && !E.tl.closed) rate = (gate ? 1 : -1) * Math.abs(m.speedK || 1); // to the far end while ON, home while OFF
      else if (!gate) rate = 0;
      if (!m._armed) rate = 0;
    } else if (sp.channel && !gate) rate = 0;
    // ground actors: the route waits while the actor is far from it (knocked away, blocked)
    if (rail === 'ground') { const ex = m._target[0] - entity.pos.x, ez = m._target[2] - entity.pos.z; if (ex * ex + ez * ez > sp.leash * sp.leash) rate = 0; }
    m.clock += rate * h;
    if (sp.mode === 'onSignal' && E.tl && !E.tl.closed) m.clock = clamp(m.clock, 0, E.T + sp.delay);
    if (sp.mode === 'once') { const end = E.T + sp.delay - sp.phase * (E.T || 0); if (m.clock >= end) { if (!m.done && rate > 0) m.done = true; m.clock = Math.min(m.clock, end); } if (m.clock < 0) m.clock = 0; }
    const t = Math.max(0, m.clock - sp.delay) + sp.phase * (E.T || 0);
    const tPrev = m._lastT;
    E.pose(t, pose);
    m.s = pose.s;
    // orientation
    let yaw = base.yaw + pose.yawD;
    const fol = sp.orient === 'follow' || sp.orient === 'bank';
    if (fol) {
      const tan = pose.tan; // already points along the next run while waiting
      if (tan && Math.hypot(tan[0], tan[2]) > 1e-3) m._yawTgt = Math.atan2(tan[0], tan[2]) + num(sp.yawOffset, 0) * DEG;
      else if (!tan) m._yawTgt = yaw;
      if (m._lastT === null) m._yaw = m._yawTgt; else { const d = wrapA(m._yawTgt - m._yaw), mx = 10 * Math.max(h, 1e-4); m._yaw += clamp(d, -mx, mx); }
      yaw = m._yaw;
    }
    // tilt (visual): kind tilt, bank roll + pitch
    let tq = wantTilt(pose.tilt, pose) ? pose.tilt : null;
    if (sp.orient === 'bank') {
      const sp2 = Math.hypot(m.vel.x, m.vel.z); const rollT = clamp(-pose.curv * sp2 * sp2 * 0.06, -0.5, 0.5);
      const pitchT = pose.tan ? -Math.asin(clamp(pose.tan[1], -1, 1)) : 0;
      const k = 1 - Math.exp(-h / 0.12); m._roll += (rollT - m._roll) * k; m._pitch += (pitchT - m._pitch) * k;
      const qb = quatMul(quatAxis([1, 0, 0], m._pitch, _q2), quatAxis([0, 0, 1], m._roll, _q3), [0, 0, 0, 1]);
      tq = tq ? quatMul(qb, tq, [0, 0, 0, 1]) : qb;
    }
    m._tiltQ = tq;
    const tx = pose.pos[0], ty = pose.pos[1], tz = pose.pos[2];
    if (h > 0) { m.vel.x = (tx - lastTarget[0]) / h; m.vel.y = (ty - lastTarget[1]) / h; m.vel.z = (tz - lastTarget[2]) / h; }
    const actorMode = isActor ? rail : null;
    if (tiltContacts) colTilt(entity, tq); // p2_moving: the colliders tilt with the visual (Collider._placeTilted)
    applyTo(entity, tx, ty, tz, yaw, lastTarget, lastYaw, h, actorMode, tiltG, tq);
    if (entity.motionVel && entity.motionVel.isVector3) entity.motionVel.set(m.vel.x, m.vel.y, m.vel.z); else if (entity.object3D) entity.motionVel = new THREE.Vector3(m.vel.x, m.vel.y, m.vel.z);
    // rigid followers
    if (m.followers.length) {
      const yawD = wrapA(yaw - base.yaw);
      // world rotation delta Qd = Ry(yawD) * Ry(baseYaw) * Qt * Ry(-baseYaw)
      const qy = qY(yawD, _q1); let qd = qy;
      if (tq && !isIdent(tq)) { const a = qY(base.yaw, [0, 0, 0, 1]), ai = qY(-base.yaw, [0, 0, 0, 1]); qd = quatMul(qy, quatMul(a, quatMul(tq, ai, [0, 0, 0, 1]), [0, 0, 0, 1]), [0, 0, 0, 1]); }
      for (const f of m.followers) {
        const fe = f.e; if (!fe || fe.alive === false) continue;
        quatRot(qd, f.rel, _v1);
        const fx = tx + _v1[0], fy = ty + _v1[1], fz = tz + _v1[2], fyaw = f.yaw0 + yawD;
        let fq = null;
        if (tq && !isIdent(tq)) { const a = qY(base.yaw - f.yaw0, [0, 0, 0, 1]), ai = qY(f.yaw0 - base.yaw, [0, 0, 0, 1]); fq = quatMul(a, quatMul(tq, ai, [0, 0, 0, 1]), [0, 0, 0, 1]); }
        if (f.tiltContacts) colTilt(fe, fq);
        applyTo(fe, fx, fy, fz, fyaw, f.last, f.lastYaw, h, f.actor ? 'fly' : null, f.tilt, fq);
        f.last[0] = fx; f.last[1] = fy; f.last[2] = fz; f.lastYaw = fyaw;
      }
    }
    lastTarget[0] = tx; lastTarget[1] = ty; lastTarget[2] = tz; lastYaw = yaw;
    m._target[0] = tx; m._target[1] = ty; m._target[2] = tz;
    if (tPrev !== null && rate !== 0) scanArrivals(tPrev, t);
    m._lastT = t;
  }
  // followers on rigid kinematic actors: freeze their own locomotion
  for (const f of m.followers) if (f.actor) {
    const fe = f.e; const own = (k) => Object.prototype.hasOwnProperty.call(fe, k);
    f.saved = [['think', own('think'), fe.think], ['physicsStep', own('physicsStep'), fe.physicsStep]];
    fe.think = function () {}; fe.physicsStep = function () {};
  }
  const baseRestore = restore;
  m.dispose = () => { baseRestore(); for (const f of m.followers) if (f.saved) for (const [k, own, v] of f.saved) { if (own) f.e[k] = v; else delete f.e[k]; } };
  // install rule verbs for entities that have no rule hook of their own (Rules stream may also call ctx.motion directly)
  if (typeof entity.onRuleAction !== 'function') {
    override('onRuleAction', function (verb) {
      if (verb === 'motionStart') return m.start(); if (verb === 'motionStop') return m.stop(); if (verb === 'motionReverse') return m.reverse();
      return false;
    });
  }
  ctx.rewind?.add({ name: 'mover', roots: [m, saved], get: () => [E, lastTarget, lastYaw], set: (v) => { [E, lastTarget, lastYaw] = v; } }); // checkpoint rewind (play/rewind.js)
  return m;
}

// ------------------------------------------------------------------ ctx.motion
export function createMotion(ctx) {
  const movers = []; const byEnt = new Map(); const trackCache = new Map(); let layoutDirty = false; let pruneT = 0;
  const findTrackPart = (name) => {
    if (!name) return null; name = String(name).trim();
    for (const e of ctx.entities || []) if (e?.part?.type === TRACK_TYPE && trackName(e.part) === name && e.alive !== false) return e.part;
    for (const p of ctx.level?.parts || []) if (p?.type === TRACK_TYPE && trackName(p) === name) return p;
    return null;
  };
  const track = (name) => {
    if (!name) return null; const key = String(name).trim();
    if (trackCache.has(key)) return trackCache.get(key);
    const part = findTrackPart(key); const path = part ? trackPathOf(part) : null;
    if (path) trackCache.set(key, path);
    return path;
  };
  const match = (m, g) => {
    if (g == null || g === '') return true;
    if (typeof g === 'object') return m === g || m.entity === g;
    g = String(g);
    if (g.startsWith('#')) return m.entity?.part?.type === g.slice(1);
    return m.group.includes(g);
  };
  const inGroup = (g) => movers.filter((m) => match(m, g));
  const each = (g, fn) => { const l = inGroup(g); for (const m of l) fn(m); return l.length; };
  // spread track followers with no explicit phase
  const layout = () => {
    layoutDirty = false;
    const groups = new Map();
    for (const m of movers) {
      const raw = m.entity?.part?.props?.$motion; const name = m.spec.track;
      if (!name || m._fixedPhase || (raw && raw.phase !== undefined && raw.phase !== null) || m._ownPhase) continue;
      const path = track(name); if (!path) continue;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(m);
    }
    for (const [name, list] of groups) {
      const path = track(name); const L = path.length || 1;
      const tp = findTrackPart(name); const spread = tp?.props?.spread !== false;
      const withS = list.map((m) => ({ m, s: m._placeS ?? (m._placeS = path.nearest([m.base.pos[0], m.base.pos[1], m.base.pos[2]]).s) }));
      withS.sort((a, b) => a.s - b.s);
      withS.forEach(({ m, s }, i) => {
        let ph = spread ? i / withS.length : s / L;
        if (spread && path.closed && withS.length) ph = (withS[0].s / L) + i / withS.length; // keep the first follower where it was placed
        if (m.spec.mode === 'pingpong' && !path.closed) ph = ph * 0.5; // a pingpong cycle covers the route twice
        m.spec.phase = ph;
      });
    }
  };
  const api = {
    name: 'motion', movers,
    attach(entity, spec) {
      if (!entity) return null; const old = byEnt.get(entity); if (old) return old;
      let m = null;
      try { m = attachMover(entity, spec, ctx); } catch (err) { console.error('[motion] attach ' + (entity.part?.type || ''), err); m = null; }
      if (!m) return null;
      movers.push(m); byEnt.set(entity, m); entity.mover = m;
      if (m.spec.track) layoutDirty = true;
      return m;
    },
    get: (entity) => byEnt.get(entity) || null,
    byGroup: (g) => inGroup(g),
    start: (g) => each(g, (m) => m.start()), stop: (g) => each(g, (m) => m.stop()),
    reverse: (g) => each(g, (m) => m.reverse()), setSpeed: (g, k) => each(g, (m) => m.setSpeed(k)),
    reset: (g) => each(g, (m) => m.reset()),
    track, trackPart: findTrackPart,
    trackNames: () => { const s = new Set(); for (const p of ctx.level?.parts || []) if (p?.type === TRACK_TYPE && trackName(p)) s.add(trackName(p)); for (const e of ctx.entities || []) if (e?.part?.type === TRACK_TYPE && trackName(e.part)) s.add(trackName(e.part)); return [...s]; },
    invalidateTracks() { trackCache.clear(); for (const m of movers) if (m.spec.track) m.rebuild(); },
    sample: (spec, t, base, opts = {}) => samplePose(spec, t, base, { track, ...opts }),
    update(dt) {
      if (layoutDirty) layout();
      for (let i = 0; i < movers.length; i++) {
        const m = movers[i]; const e = m.entity;
        if (e.alive === false || e.inactive || e.dead || e.dying) continue;
        try { m.update(dt); } catch (err) { if (!m._errd) { m._errd = true; console.error('[motion ' + (e.part?.type || '') + ']', err); } }
      }
      if ((pruneT += dt) > 2) { // drop movers of removed entities
        pruneT = 0; let k = 0;
        for (const m of movers) { if (m.entity.alive === false && !m.entity.inactive) { byEnt.delete(m.entity); try { m.dispose(); } catch (err) { /* ignore */ } if (m.entity.mover === m) m.entity.mover = null; } else movers[k++] = m; }
        movers.length = k;
      }
    },
    dispose() { for (const m of movers) { try { m.dispose(); } catch (e) { /* ignore */ } if (m.entity.mover === m) m.entity.mover = null; } movers.length = 0; byEnt.clear(); trackCache.clear(); },
  };
  ctx.rewind?.add({ name: 'motion', roots: [movers, byEnt], get: () => [layoutDirty, pruneT], set: (v) => { [layoutDirty, pruneT] = v; } }); // checkpoint rewind (play/rewind.js)
  return api;
}
