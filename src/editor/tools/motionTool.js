// Wave 2 stream V2-04. The Motion tool (key M) + the editor side of src/motion: anything follows any path (editor_ux.md 4).
//
// What it does
//   - Select ANY part (platform, coin, enemy, hazard, water, light, camera volume...), press M, then
//       drag from it to where it should go            -> back-and-forth (`line`) motion, preview starts at once (F1)
//       click points, Enter / double-click / click the first point (loop) -> drawn `path` motion (F2)
//     Several parts selected: a drag gives each the same back-and-forth; a drawn path becomes a shared track they all ride,
//     spread evenly. Nothing selected: click points to draw a free-standing shared track (path_track, F5).
//   - Selected movers show their route (the shared PathWidget for paths / lines / tracks, handles for orbit centre + radius,
//     bob height, swing arm, wave length, hinge), a phase knob (drag: where it is at t = 0), a ghost at the far end, time
//     beads (one per 0.5 s of travel) and red segments where a solid mover would push through terrain.
//   - Click the route of another mover with several parts selected: they all share that route (F4, spread evenly).
//   - The Preview clock (Space while the tool is on, or the bar at the bottom) animates every mover in the editor with the
//     same evaluator as play (motion/Mover.js makeEvaluator); scrub, x0.25 / x1 / x4, reset (Home). Editing while
//     previewing is fine: dragged parts go back to their rest pose.
//   - Legacy moving_platform / elevator / signal_platform offsets are shown through the same handles (legacyMotion); editing
//     writes $motion and clears the old props.
//
// Exports for the Motion panel and other streams (pure helpers work in node):
//   specOf(part), hasOwnMotion(part), isLegacyMover(part), effectiveSpec(part, level), evaluatorFor(part, level), poseAt(entry, t),
//   trajectoryOf(entry), beadsOf(entry, step), motionInfo(part, level) -> {T, maxSpeed, minY, entry}, PRESETS, presetSpec(id, part, def),
//   convertKind(spec, kind, part), trackParts(level), findTrack(level, name), trackWorldPath(level, name), uniqueTrackName(level),
//   followersOf(level, name), planShare(level, ownerId, ids, opts), planDistribute(level, id, n, opts), planStagger(level, ids, amount),
//   planGroupMove(level, ids), startPoses(level, ids), legacyPatch(part, spec)
//   clock (the Preview clock: playing, active, t, speed, play(), pause(), toggle(), reset(), seek(t), on(fn))
//   motionEditor(ed) -> controller (applyPreset, commitSpec, share, distribute, stagger, groupMove, pickMover, startDraw, layer)
import * as THREE from 'three';
import { registerTool } from './registry.js';
import { PathWidget, injectCss, screenOf, tubeAlong, freeCenter, stackTop } from './pathWidget.js';
import { normalizeMotion, makeEvaluator, legacyMotion, KINDS } from '../../motion/Mover.js';
import { bendAt, bendOf } from '../../motion/Band.js';
import { makePath, transformPts } from '../../motion/Path.js';
import { TRACK_TYPE, trackLocalSpec, trackPathOf, trackName, presetPts } from '../../motion/tracks.js';
import { partGroups } from '../../core/LevelStore.js';
import { partYaw } from '../../core/math.js';
import { HEIGHT_STEP } from '../../core/constants.js';
import { AddParts, PatchParts, ReplaceLevel, xform } from '../History.js';
import { h, kbdHtml } from '../dom.js';
import { icon } from '../icons.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const r3 = (v) => Math.round(v * 1000) / 1000;
const num = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LEG = new Set(['path', 'line', 'wave', 'pivot']);
export const LEGACY_TYPES = new Set(['moving_platform', 'elevator', 'signal_platform']);
export const LEGACY_KEYS = ['offset', 'speed', 'pause', 'easing', 'mode', 'startOnStep'];
const GEOM_KEYS = ['pts', 'closed', 'curve', 'radius', 'nodes', 'sharp', 'to'];
const ACTOR_CATS = new Set(['enemies', 'characters']);
const GROUND_CATS = new Set(['land', 'terrain', 'shapes', 'decor', 'nature', 'scenery']);
export const KIND_INFO = {
  path: { label: 'Path', icon: 'pathBrush', tip: 'Follows a route you draw' },
  line: { label: 'Back & forth', icon: 'move', tip: 'Goes to a point and back' },
  orbit: { label: 'Orbit', icon: 'restart', tip: 'Circles round a centre' },
  spin: { label: 'Spin', icon: 'rotate', tip: 'Turns on the spot' },
  bob: { label: 'Bob', icon: 'up', tip: 'Floats up and down' },
  swing: { label: 'Swing', icon: 'clock', tip: 'Swings from a pivot above' },
  wave: { label: 'Wave', icon: 'water', tip: 'Glides forward in a wave' },
  pivot: { label: 'Hinge', icon: 'rotateL', tip: 'Folds about a hinge and back' },
};

// ================================================================== pure helpers (no DOM; work in node tests)
export const hasOwnMotion = (part) => !!(part?.props?.$motion && typeof part.props.$motion === 'object');
export const isLegacyMover = (part) => LEGACY_TYPES.has(part?.type) && !hasOwnMotion(part);
export function specOf(part) {
  if (hasOwnMotion(part)) return part.props.$motion;
  if (LEGACY_TYPES.has(part?.type)) { try { return legacyMotion(part); } catch (e) { return null; } }
  return null;
}
export const trackParts = (level) => (level?.parts || []).filter((p) => p?.type === TRACK_TYPE);
export const findTrack = (level, name) => { if (!name) return null; const n = String(name).trim(); return trackParts(level).find((p) => trackName(p) === n) || null; };
export function trackWorldPath(level, name, cache) {
  if (cache?.has(name)) return cache.get(name);
  const tp = findTrack(level, name); let path = null; try { path = tp ? trackPathOf(tp) : null; } catch (e) { path = null; }
  cache?.set(name, path); return path;
}
export function uniqueTrackName(level, base = 'Track') {
  const used = new Set(trackParts(level).map(trackName)); let i = 1; while (used.has(base + ' ' + i)) i++; return base + ' ' + i;
}
export const followersOf = (level, name) => (level?.parts || []).filter((p) => specOf(p)?.track === name);
export function uniqueGroupName(level, base = 'Group') {
  const used = new Set(); for (const p of level?.parts || []) for (const g of partGroups(p)) used.add(g);
  let i = 1; while (used.has(base + ' ' + i)) i++; return base + ' ' + i;
}
const yawOf = (part) => partYaw(part || {});
const toWorldDir = (v, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const toLocalDir = (v, yaw) => toWorldDir(v, -yaw);

// Spec as the runtime sees it: track settings merged in (attachMover), track spread phases filled (createMotion layout).
export function effectiveSpec(part, level, opts = {}) {
  const raw = opts.spec || specOf(part); if (!raw) return null;
  const m = { ...raw };
  if (m.track) {
    const tp = findTrack(level, m.track); const tpr = tp?.props || {};
    if (tp) {
      if (m.kind === undefined) m.kind = 'path';
      for (const k of ['speed', 'mode', 'orient', 'ease', 'pause']) if (m[k] === undefined && tpr[k] !== undefined && tpr[k] !== '') m[k] = tpr[k];
      if (m.period === undefined && m.speed === undefined && tpr.lap > 0) m.period = tpr.lap;
      if (m.channel === undefined && tpr.channel) m.channel = tpr.channel;
      if (m.closed === undefined) m.closed = !!trackWorldPath(level, m.track, opts.cache)?.closed;
      if (m.phase === undefined || m.phase === null) m.phase = (opts.layout || trackLayout(level, opts.cache)).get(part.id) ?? 0;
    }
  }
  return m;
}
// runtime layout of track followers without an explicit phase (motion/Mover.js createMotion.layout)
export function trackLayout(level, cache) {
  const out = new Map(); const by = new Map();
  for (const p of level?.parts || []) { const s = specOf(p); if (!s?.track || (s.phase !== undefined && s.phase !== null)) continue; if (!by.has(s.track)) by.set(s.track, []); by.get(s.track).push(p); }
  for (const [name, list] of by) {
    const path = trackWorldPath(level, name, cache); if (!path) continue; const L = path.length || 1; const tp = findTrack(level, name); const spread = tp?.props?.spread !== false;
    const withS = list.map((p) => ({ p, s: path.nearest(p.pos).s })).sort((a, b) => a.s - b.s);
    withS.forEach(({ p, s }, i) => {
      const mode = specOf(p).mode ?? tp?.props?.mode; let ph = spread ? i / withS.length : s / L;
      if (spread && path.closed && withS.length) ph = withS[0].s / L + i / withS.length;
      if ((mode === 'pingpong') && !path.closed) ph *= 0.5;
      out.set(p.id, ph);
    });
  }
  return out;
}
function defaultsFor(sp, raw, def) {
  const cat = def?.category; const actor = ACTOR_CATS.has(cat);
  const solid = typeof def?.colliders === 'function' && !['items', 'powerups', 'enemies', 'characters', 'water', 'logic'].includes(cat);
  if (raw?.orient === undefined && sp.kind === 'swing') sp.orient = solid ? 'keep' : 'follow';
  if (raw?.orient === undefined && actor && LEG.has(sp.kind) && sp.kind !== 'pivot') sp.orient = 'follow';
  sp._solid = solid; sp._actor = actor;
  return sp;
}
// cached evaluator for one part: {part, sp, E, base, T, raw}
export function evaluatorFor(part, level, opts = {}) {
  const raw = effectiveSpec(part, level, opts); if (!raw) return null;
  const sp = defaultsFor(normalizeMotion(raw), raw, opts.def);
  const base = { pos: [...part.pos], yaw: yawOf(part) };
  const cache = opts.cache || new Map();
  let E; try { E = makeEvaluator(sp, base, { track: (name) => trackWorldPath(level, name, cache), bend: bendOf({ ...part, props: { ...part.props, $motion: raw } }, level?.parts) }); } catch (e) { return null; }
  return { part, sp, E, base, raw, T: E.T, out: { pos: [0, 0, 0], yawD: 0, tilt: null, tan: null, s: 0, dir: 0, curv: 0 } };
}
// pose at preview time t (seconds). once / onSignal / startOn loop with a short rest so the preview keeps showing them.
export function poseAt(en, t, out = {}) {
  const sp = en.sp, T = en.T; let tt = Math.max(0, t - sp.delay);
  if (T > 0 && Number.isFinite(T) && (sp.mode === 'once' || sp.mode === 'onSignal')) { const per = T + 1.2; tt = tt % per; if (tt > T) tt = T; }
  else if (T > 0 && Number.isFinite(T)) tt += sp.phase * T;
  const o = en.out; en.E.pose(tt, o);
  let yaw = en.base.yaw + o.yawD;
  if ((sp.orient === 'follow' || sp.orient === 'bank') && o.tan && Math.hypot(o.tan[0], o.tan[2]) > 1e-4) yaw = Math.atan2(o.tan[0], o.tan[2]) + num(sp.yawOffset, 0) * DEG;
  let tilt = o.tilt; if (tilt && o.swingTilt && sp.orient === 'keep' && sp.radius > 0) tilt = null;
  out.pos = out.pos || [0, 0, 0]; out.pos[0] = o.pos[0]; out.pos[1] = o.pos[1]; out.pos[2] = o.pos[2]; out.yaw = yaw; out.tilt = tilt ? tilt.slice() : null;
  return out;
}
// one full cycle of positions (phase 0, no delay) for drawing the route
export function trajectoryOf(en, maxPts = 900) {
  const T = en.T; const o = en.out;
  if (!(T > 0) || !Number.isFinite(T)) {
    if (en.E.path) { const off = en.E.world ? [0, 0, 0] : en.base.pos; return en.E.path.sample(0.4).map((q) => [q[0] + off[0], q[1] + off[1], q[2] + off[2]]); }
    return [en.base.pos.slice()];
  }
  const n = clamp(Math.ceil(T / 0.03), 48, maxPts); const pts = [];
  for (let i = 0; i <= n; i++) { en.E.pose((i / n) * T, o); pts.push([o.pos[0], o.pos[1], o.pos[2]]); }
  return pts;
}
export function beadsOf(en, step = 0.5, cap = 400) {
  const T = en.T; if (!(T > 0) || !Number.isFinite(T)) return [];
  const n = Math.min(cap, Math.floor(T / step)); const o = en.out; const out = [];
  for (let i = 0; i < n; i++) { en.E.pose(i * step, o); out.push([o.pos[0], o.pos[1], o.pos[2]]); }
  return out;
}
export function motionInfo(part, level, opts = {}) {
  const en = evaluatorFor(part, level, opts); if (!en) return null;
  const traj = trajectoryOf(en, 600); const T = en.T; let maxSpeed = 0, minY = Infinity, ext = 0;
  const dt = T > 0 && Number.isFinite(T) ? T / Math.max(1, traj.length - 1) : 0;
  for (let i = 0; i < traj.length; i++) {
    const q = traj[i]; minY = Math.min(minY, q[1]); ext = Math.max(ext, Math.hypot(q[0] - traj[0][0], q[1] - traj[0][1], q[2] - traj[0][2]));
    if (i && dt > 0) maxSpeed = Math.max(maxSpeed, Math.hypot(q[0] - traj[i - 1][0], q[1] - traj[i - 1][1], q[2] - traj[i - 1][2]) / dt);
  }
  return { T, maxSpeed, minY, extent: ext, entry: en, traj };
}

// ---------------------------------------------------------------- presets (editor_ux 4.1 defaults; size aware)
// On a 2D Path "forward" is along the path, and a route is laid out in the upright sheet he plays in, not flat on the ground
const onPath = (part) => (part?.props?.$on?.path ? part.props.$on : null);
const pathYaw = (part) => yawOf(part) + (90 - num(onPath(part).turn, 0)) * DEG; // the way the path runs under the piece
const lens = (part) => { const v = toLocalDir(toWorldDir([-1, 0, 0], pathYaw(part)), yawOf(part)).map(r3); return v[2] > 0.999 ? 'z' : v; }; // toward the camera, for turning in the picture
const fwdOf = (part, d) => toWorldDir([0, 0, d], onPath(part) ? pathYaw(part) : yawOf(part)).map(r3);
const sizeOf = (def, part) => { const s = def?.size || [1, 1, 1], sc = part?.scale || [1, 1, 1]; return [s[0] * (sc[0] || 1), s[1] * (sc[1] || 1), s[2] * (sc[2] || 1)]; };
const shapePts = (shape, part, L, W, rise = 0, turns = 2) => { const p = presetPts(shape, L, W, rise, turns); return { ...p, pts: (onPath(part) ? transformPts(p.pts.map((q) => [0, q[0] + q[1], q[2]]), [0, 0, 0], pathYaw(part)) : transformPts(p.pts, [0, 0, 0], yawOf(part))).map((q) => q.map(r3)) }; };
export const PRESETS = [
  { id: 'line', label: 'Back & forth', icon: 'move', tip: '6 m forward and back, the classic moving platform', make: (p) => ({ kind: 'line', pts: [[0, 0, 0], fwdOf(p, 6)], speed: 3, pause: 0.5 }) },
  { id: 'path', label: 'Draw a path', icon: 'pathBrush', tip: 'Click points in the world; Enter to finish', draw: true },
  { id: 'lift', label: 'Lift', icon: 'up', tip: 'Up 6 m and back down, resting at each end', make: () => ({ kind: 'line', pts: [[0, 0, 0], [0, 6, 0]], speed: 2.5, pause: 1.2 }) },
  { id: 'orbit', label: 'Orbit', icon: 'restart', tip: 'Circles a point 4 m ahead, 6 s per lap', make: (p) => ({ kind: 'orbit', radius: 4, period: 6, ...(onPath(p) ? { axis: lens(p), center: [0, 4, 0] } : {}) }) },
  { id: 'spin', label: 'Spin', icon: 'rotate', tip: 'One turn every 4 s', make: () => ({ kind: 'spin', period: 4 }) },
  { id: 'bob', label: 'Bob', icon: 'up', tip: 'Floats 0.5 m up and down every 2 s', make: () => ({ kind: 'bob', amp: 0.5, period: 2 }) },
  { id: 'swing', label: 'Swing', icon: 'clock', tip: 'Hangs from a pivot 3 m above and swings 45° each way, staying level', make: (p) => ({ kind: 'swing', amp: 45, period: 3, radius: 3, orient: 'keep', ...(onPath(p) ? { axis: lens(p) } : {}) }) },
  { id: 'pendulum', label: 'Pendulum', icon: 'clock', tip: 'A long arm that swings 70° each way and tilts with it (axes, wrecking balls)', make: (p) => ({ kind: 'swing', amp: 70, period: 2.6, radius: 4, orient: 'follow', ease: 'linear', ...(onPath(p) ? { axis: lens(p) } : {}) }) },
  { id: 'sweep', label: 'Sweep', icon: 'rotateL', tip: 'Turns 60° left and right on the spot (sweepers, searchlights)', make: () => ({ kind: 'swing', axis: 'y', amp: 60, period: 3 }) },
  { id: 'wave', label: 'Wave', icon: 'water', tip: 'Glides 6 m forward on a 1 m wave and back (flying fish, clouds)', make: (p) => ({ kind: 'wave', amp: 1, length: 6, wavelength: 3, speed: 2, ...(onPath(p) ? { way: r3(90 - num(onPath(p).turn, 0)) } : {}) }) },
  { id: 'loop', label: 'Loop', icon: 'restart', tip: 'Goes round a 6 m circle path', make: (p) => ({ kind: 'path', ...shapePts('circle', p, 6, 6), speed: 2.5 }) },
  { id: 'figure8', label: 'Figure 8', icon: 'pathBrush', tip: 'A figure-eight route 8 by 6 m', make: (p) => ({ kind: 'path', ...shapePts('figure8', p, 8, 6), speed: 3 }) },
  { id: 'square', label: 'Patrol', icon: 'grid', tip: 'A 4 m square with rounded corners (walkers face where they go)', make: (p) => ({ kind: 'path', ...shapePts('square', p, 4, 4), speed: 2 }) },
  { id: 'zigzag', label: 'Zigzag', icon: 'pathBrush', tip: 'Zigzags 9 m forward and back', make: (p) => ({ kind: 'path', ...shapePts('zigzag', p, 9, 4), speed: 2.5 }) },
  { id: 'helix', label: 'Spiral up', icon: 'up', tip: 'Spirals up 6 m in two turns and back down', make: (p) => ({ kind: 'path', ...shapePts('helix', p, 4, 4, 6, 2), speed: 2.5 }) },
  { id: 'hinge', label: 'Hinge', icon: 'rotateL', tip: 'Folds 90° about its back edge and back (drawbridges, trapdoors)', make: (p, def) => ({ kind: 'pivot', angle: 90, axis: 'x', pivot: [0, 0, -r3(sizeOf(def, p)[2] / 2)], time: 1.2, pause: 1 }) },
];
export function presetSpec(id, part, def) {
  const P = PRESETS.find((q) => q.id === id); if (!P || !P.make) return null;
  const s = P.make(part, def);
  if (ACTOR_CATS.has(def?.category) && LEG.has(s.kind) && s.kind !== 'pivot') s.orient = 'follow';
  return s;
}
// switching kind keeps what it can (path -> line keeps the first and last node, timing, phase, starts, facing...)
const KEEP = ['phase', 'delay', 'startOn', 'channel', 'invert', 'carry', 'rigid', 'rail', 'sync', 'leash', 'think', 'yawOffset'];
export function convertKind(spec, kind, part, def) {
  const old = spec || {}; if (old.kind === kind) return { ...old };
  const base = presetSpec({ line: 'line', orbit: 'orbit', spin: 'spin', bob: 'bob', swing: 'swing', wave: 'wave', pivot: 'hinge', path: 'loop' }[kind], part, def) || { kind };
  for (const k of KEEP) if (old[k] !== undefined) base[k] = old[k];
  if (old.orient && old.orient !== 'keep') base.orient = old.orient;
  const pts = Array.isArray(old.pts) && old.pts.length >= 2 ? old.pts : null;
  if (kind === 'line' && pts) base.pts = [pts[0], pts[pts.length - 1]];
  if (kind === 'path' && pts) { base.pts = pts.map((q) => q.slice()); base.closed = !!old.closed; base.curve = old.curve || (old.kind === 'line' ? 'line' : 'smooth'); for (const k of ['nodes', 'sharp', 'radius']) if (old[k] !== undefined) base[k] = old[k]; delete base.speed; }
  if (kind === 'path' && old.track) { base.track = old.track; delete base.pts; delete base.closed; delete base.curve; }
  if (kind === 'orbit' && pts) { const e = pts[pts.length - 1]; const d = Math.hypot(e[0], e[2]) / 2; if (d > 0.5) { base.radius = r3(d); base.center = toLocalDir([e[0] / 2, 0, e[2] / 2], yawOf(part)).map(r3); } }
  const timed = (k) => ['path', 'line', 'wave'].includes(k);
  if (old.timing === 'period' || (old.period !== undefined && old.speed === undefined)) { if (old.period !== undefined) { base.period = old.period; if (timed(kind)) { base.timing = 'period'; delete base.speed; } } }
  else if (old.speed !== undefined && timed(kind) && timed(old.kind)) base.speed = old.speed;
  return base;
}
// props patch that writes a spec (legacy platforms: clears their old route props)
export function legacyPatch(part, spec) {
  const patch = { $motion: spec };
  if (LEGACY_TYPES.has(part?.type)) for (const k of LEGACY_KEYS) if (part.props && k in part.props) patch[k] = undefined;
  return patch;
}
const followSpec = (owner, extra = {}) => { const s = {}; for (const [k, v] of Object.entries(owner || {})) if (!GEOM_KEYS.includes(k) && k !== 'track' && k !== 'phase' && k !== 'offset') s[k] = structuredClone(v); s.kind = 'path'; return { ...s, ...extra }; };
// pose at t = 0 for each part (followers of tracks are moved there: in play their placed position does not matter)
export function startPoses(level, ids, opts = {}) {
  const cache = new Map(); const layout = trackLayout(level, cache); const out = new Map();
  for (const id of ids) {
    const p = (level.parts || []).find((q) => q.id === id); if (!p) continue;
    const en = evaluatorFor(p, level, { cache, layout, def: opts.defOf?.(p.type) }); if (!en) continue;
    const ps = poseAt(en, 0, {}); out.set(id, ps);
  }
  return out;
}
const replaceParts = (level, list) => { const m = new Map(list.map((p) => [p.id, p])); return { ...level, parts: level.parts.map((p) => m.get(p.id) || p).concat(list.filter((p) => !level.parts.some((q) => q.id === p.id))) }; };
const withProps = (p, patch) => { const props = { ...(p.props || {}) }; for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete props[k]; else props[k] = structuredClone(v); } return { ...p, props }; };
// F4: share the owner's route with `ids`. Returns {add:[track part], patch:[{id, props, pos?}], name}
export function planShare(level, ownerId, ids, opts = {}) {
  const owner = level.parts.find((p) => p.id === ownerId); if (!owner) return null;
  const sp = specOf(owner); if (!sp) return null;
  let name = sp.track; const add = []; let lvl = level;
  if (!name) {
    if (sp.kind !== 'path' && sp.kind !== 'line') return null;
    const en = evaluatorFor(owner, level, { def: opts.defOf?.(owner.type) }); if (!en?.E.path) return null;
    const P = en.E.path, bend = en.E.bend; const world = (bend ? P.sample(2) : P.pts).map((q) => [q[0] + owner.pos[0], q[1] + owner.pos[1], q[2] + owner.pos[2]]);
    if (bend) for (const q of world) { const w = bend.to(q[0], q[2]); q[0] = w.x; q[2] = w.z; }
    name = uniqueTrackName(level);
    const origin = world[0].map(r3);
    const tdef = opts.defOf?.(TRACK_TYPE); const dflt = {}; for (const [k, s] of Object.entries(tdef?.props || {})) dflt[k] = s && typeof s === 'object' && 'default' in s ? structuredClone(s.default) : s;
    const tpart = { id: opts.newId?.() || 'tmp_track', type: TRACK_TYPE, pos: origin, rot: 0, yaw: 0, scale: [1, 1, 1],
      props: { ...dflt, name, shape: 'custom', closed: sp.kind === 'path' && !!sp.closed, curve: sp.kind === 'line' ? 'line' : sp.curve || 'smooth', radius: sp.radius ?? 1.5, show: opts.show || 'none', rider: '', riders: 0,
        mode: normalizeMotion(sp).mode, speed: num(sp.speed, 3), orient: sp.orient || 'keep', spread: true,
        $path: { pts: world.map((q) => [r3(q[0] - origin[0]), r3(q[1] - origin[1]), r3(q[2] - origin[2])]), ...(sp.nodes ? { nodes: structuredClone(sp.nodes) } : {}), ...(sp.sharp ? { sharp: [...sp.sharp] } : {}), closed: sp.kind === 'path' && !!sp.closed, curve: sp.kind === 'line' ? 'line' : sp.curve || 'smooth' } } };
    add.push(tpart); lvl = replaceParts(level, [tpart]);
  }
  const all = [...new Set([ownerId, ...ids])].map((id) => lvl.parts.find((p) => p.id === id)).filter(Boolean);
  const path = trackWorldPath(lvl, name, new Map()); if (!path) return null;
  const ordered = all.map((p) => ({ p, s: p.id === ownerId ? -1 : path.nearest(p.pos).s })).sort((a, b) => a.s - b.s).map((x) => x.p);
  const n = ordered.length; const mode = normalizeMotion({ ...sp, kind: 'path', closed: path.closed }).mode; const half = mode === 'pingpong' && !path.closed;
  const ownerSpec = sp.track ? sp : followSpec(sp);
  const patched = ordered.map((p, i) => { const own = p.id === ownerId ? ownerSpec : (specOf(p) && !specOf(p).track ? followSpec(specOf(p)) : followSpec(ownerSpec)); const spec = { ...followSpec(own), track: name, phase: r3((half ? 0.5 : 1) * (opts.spread === false ? 0 : i / n)) }; if (p.id !== ownerId && !specOf(p)) { for (const k of ['speed', 'period', 'timing', 'mode', 'orient', 'ease', 'pause']) if (ownerSpec[k] !== undefined) spec[k] = structuredClone(ownerSpec[k]); } return withProps(p, legacyPatch(p, spec)); });
  const lvl2 = replaceParts(lvl, patched);
  const poses = startPoses(lvl2, patched.map((p) => p.id), opts);
  const patch = patched.map((p) => { const ps = poses.get(p.id); return { id: p.id, props: p.props, pos: ps ? ps.pos.map(r3) : p.pos }; });
  return { add, patch, name };
}
// Distribute N copies along the route of `id` (shares the route first when it is the part's own path)
export function planDistribute(level, id, n, opts = {}) {
  n = Math.max(1, Math.min(64, Math.round(n)));
  const part = level.parts.find((p) => p.id === id); const sp = specOf(part); if (!sp) return null;
  if (sp.kind === 'orbit' && !sp.track) { // copies round the same circle: WYSIWYG (each starts where it is drawn)
    const en = evaluatorFor(part, level, { def: opts.defOf?.(part.type) }); if (!en) return null;
    const add = []; const T = en.T || 1;
    const baseCentre = (() => { const c = Array.isArray(sp.center) ? sp.center : [0, 0, num(sp.radius, 4)]; const w = toWorldDir(c, yawOf(part)); return [part.pos[0] + w[0], part.pos[1] + w[1], part.pos[2] + w[2]]; })();
    for (let i = 1; i < n; i++) {
      en.E.pose(((num(sp.phase, 0) + i / n) % 1) * T, en.out); const pos = en.out.pos.map(r3);
      const cw = [baseCentre[0] - pos[0], baseCentre[1] - pos[1], baseCentre[2] - pos[2]]; const cl = toLocalDir(cw, yawOf(part)).map(r3);
      const copy = structuredClone(part); copy.id = opts.newId?.() || null; copy.pos = pos; copy.props.$motion = { ...structuredClone(sp), center: cl, radius: r3(Math.hypot(...cl)), phase: num(sp.phase, 0) };
      add.push(copy);
    }
    return { add, patch: [], name: null };
  }
  let lvl = level; let add = []; let patch = []; let name = sp.track;
  if (!name) { const sh = planShare(level, id, [id], opts); if (!sh) return null; name = sh.name; add = sh.add; lvl = replaceParts(level, [...sh.add, ...sh.patch.map((q) => ({ ...level.parts.find((p) => p.id === q.id), props: q.props, pos: q.pos }))]); }
  const cur = followersOf(lvl, name); const src = lvl.parts.find((p) => p.id === id);
  const copies = []; for (let i = cur.length; i < n; i++) { const c = structuredClone(src); c.id = opts.newId?.() || ('tmp_d' + i); copies.push(c); }
  lvl = replaceParts(lvl, copies);
  const all = followersOf(lvl, name); const path = trackWorldPath(lvl, name, new Map()); const tp = findTrack(lvl, name);
  const mode = normalizeMotion({ ...effectiveSpec(src, lvl), kind: 'path', closed: path?.closed }).mode; const half = mode === 'pingpong' && !path?.closed;
  const ordered = all.map((p) => ({ p, ph: num(specOf(p).phase, 0) })).sort((a, b) => (a.p.id === id ? -1 : b.p.id === id ? 1 : a.ph - b.ph));
  const start = num(specOf(src).phase, 0);
  const N = ordered.length;
  const repl = ordered.map(({ p }, i) => withProps(p, { $motion: { ...specOf(p), phase: r3(((half ? start * 2 : start) + i / N) % 1 * (half ? 0.5 : 1)) } }));
  if (tp) repl.push(withProps(tp, { spread: true }));
  lvl = replaceParts(lvl, repl);
  const poses = startPoses(lvl, repl.filter((p) => p.type !== TRACK_TYPE).map((p) => p.id), opts);
  const fin = repl.map((p) => ({ ...p, pos: poses.get(p.id)?.pos.map(r3) || p.pos }));
  const addIds = new Set([...add.map((p) => p.id), ...copies.map((c) => c.id)]);
  add = [...add.filter((p) => !fin.some((f) => f.id === p.id)), ...fin.filter((f) => addIds.has(f.id))];
  patch = [...patch, ...fin.filter((f) => !addIds.has(f.id)).map((f) => ({ id: f.id, props: f.props, pos: f.pos }))];
  // the owner's share patch (props) when it was not re-touched above
  return { add, patch, name };
}
// F6: fan out phases "left to right" (along the selection's longer horizontal axis). amount 0..1 (1 = evenly round a cycle)
export function planStagger(level, ids, amount, opts = {}) {
  const parts = ids.map((id) => level.parts.find((p) => p.id === id)).filter((p) => p && specOf(p)); if (parts.length < 2) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity; for (const p of parts) { minX = Math.min(minX, p.pos[0]); maxX = Math.max(maxX, p.pos[0]); minZ = Math.min(minZ, p.pos[2]); maxZ = Math.max(maxZ, p.pos[2]); }
  const ax = maxX - minX >= maxZ - minZ ? 0 : 2; const ordered = parts.slice().sort((a, b) => a.pos[ax] - b.pos[ax]);
  const base = num(opts.basePhase ?? specOf(ordered[0]).phase, 0); const n = ordered.length;
  const repl = ordered.map((p, i) => withProps(p, legacyPatch(p, { ...specOf(p), phase: r3(((base + amount * (i / n)) % 1 + 1) % 1) })));
  const lvl = replaceParts(level, repl); const tracked = repl.filter((p) => specOf(p).track).map((p) => p.id);
  const poses = startPoses(lvl, tracked, opts);
  return { add: [], patch: repl.map((p) => ({ id: p.id, props: p.props, pos: poses.get(p.id)?.pos.map(r3) || p.pos })) };
}
// group movers: every selected part joins one group, the leader (first with motion) moves them all rigidly
export function planGroupMove(level, ids) {
  const parts = ids.map((id) => level.parts.find((p) => p.id === id)).filter(Boolean); if (parts.length < 2) return null;
  const leader = parts.find((p) => specOf(p)) || null; if (!leader) return null;
  const common = partGroups(leader).find((g) => parts.every((p) => partGroups(p).includes(g)));
  const name = common || uniqueGroupName(level, 'Moving group');
  const patch = parts.map((p) => {
    const groups = partGroups(p); const props = {};
    if (!groups.includes(name)) props.$group = groups.length ? [...groups, name] : name;
    if (p.id === leader.id) Object.assign(props, legacyPatch(p, { ...specOf(p), rigid: name }));
    else if (hasOwnMotion(p) && p.props.$motion.rigid) props.$motion = { ...p.props.$motion, rigid: undefined };
    return { id: p.id, props };
  }).filter((q) => Object.keys(q.props).length);
  return { add: [], patch, name, leader: leader.id };
}

// ================================================================== Preview clock (shared; other streams may drive / read it)
export const clock = {
  playing: false, active: false, t: 0, speed: 1, length: 10, _fns: new Set(),
  play() { this.playing = true; this.active = true; this._emit(); },
  pause() { this.playing = false; this._emit(); },
  toggle() { if (this.playing) this.pause(); else this.play(); },
  reset() { this.playing = false; this.active = false; this.t = 0; this._emit(); },
  seek(t) { this.t = Math.max(0, +t || 0); this.active = true; this._emit(); },
  setSpeed(k) { this.speed = [0.25, 1, 4].includes(k) ? k : 1; this._emit(); },
  tick(dt) { if (this.playing) { this.t += dt * this.speed; if (this.t > 36000) this.t = 0; } },
  on(fn) { this._fns.add(fn); return () => this._fns.delete(fn); },
  _emit() { for (const f of [...this._fns]) { try { f(this); } catch (e) { /* ignore */ } } },
};
// Preview time for the editor: a shared clock other streams install (ed.preview with .time / .t) wins over ours.
const previewTime = (ed) => { const p = ed?.preview; if (p && p !== clock && typeof p === 'object') { const t = num(p.time ?? p.t, NaN); if (Number.isFinite(t)) return { t, on: !!(p.playing || p.active || t > 0) }; } return { t: clock.t, on: clock.active }; };

// ================================================================== editor glue
const PREF_KEY = 'toybox.motion.v1';
const prefs = (() => { let o = {}; try { o = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { o = {}; } return { paths: o.paths !== false, beads: o.beads !== false, save() { try { localStorage.setItem(PREF_KEY, JSON.stringify({ paths: this.paths, beads: this.beads })); } catch (e) { /* ignore */ } } }; })();
class Compound { constructor(cmds, label) { this.cmds = cmds; this.label = label; } do(s) { let r; for (const c of this.cmds) { const x = c.do(s); if (r === undefined) r = x; } return r; } undo(s) { for (let i = this.cmds.length - 1; i >= 0; i--) this.cmds[i].undo(s); } }

injectCss('tb-motion-css', `
.tbm-prev { position: fixed; z-index: 39; display: flex; align-items: center; gap: 8px; padding: 6px 10px 6px 6px; background: rgba(255,255,255,0.96); border-radius: 16px;
  box-shadow: 0 4px 0 rgba(42,50,82,0.08), 0 12px 30px rgba(20,30,60,0.18); transform: translateX(-50%); font: 800 12px var(--font); color: var(--ink2); }
body.tbm-bars .tb-toasts { top: 124px; } body.tbm-bars.tbpw-on .tb-toasts { top: 172px; } body.tbpw-on .tb-toasts { top: 124px; }
.tbm-prev .tbm-pp { width: 34px; height: 34px; border-radius: 11px; border: 0; background: var(--play); color: #fff; display: grid; place-items: center; cursor: pointer; box-shadow: 0 3px 0 var(--play2); }
.tbm-prev .tbm-pp.pause { background: #ffb21a; box-shadow: 0 3px 0 #e0920a; }
.tbm-prev .tbm-pp:active { transform: translateY(2px); box-shadow: none; }
.tbm-prev input[type=range] { width: 150px; }
.tbm-prev .tbm-t { min-width: 78px; text-align: center; font: 900 12px var(--font); color: var(--ink); font-variant-numeric: tabular-nums; }
.tbm-prev .tb-seg { padding: 2px; border-radius: 10px; } .tbm-prev .tb-seg button { height: 26px; padding: 0 8px; font-size: 11.5px; }
.tbm-prev .tbm-b { border: 0; height: 30px; min-width: 30px; padding: 0 8px; border-radius: 10px; background: var(--soft); color: var(--ink2); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font: 800 11.5px var(--font); }
.tbm-prev .tbm-b:hover { background: var(--soft2); color: var(--ink); } .tbm-prev .tbm-b.on { background: #e6f7ff; color: #0b84b8; box-shadow: 0 0 0 2px #3fd0ff inset; }
.tbm-prev .tbm-lbl { font: 900 11px var(--font); letter-spacing: .6px; text-transform: uppercase; color: var(--ink3); padding-left: 2px; }
`);

const COL = { own: 0x3fd0ff, track: 0xffd23f, sel: 0x7ff3ff, warn: 0xff4040, ghost: 0x7ff3ff };
const lineMats = new Map();
const lineMat = (c, op, dt = true) => { const k = c + ':' + op + ':' + dt; if (!lineMats.has(k)) lineMats.set(k, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: dt, depthWrite: false })); return lineMats.get(k); };
const basicMats = new Map();
const bmat = (c, op = 1, dt = false) => { const k = c + ':' + op + ':' + dt; if (!basicMats.has(k)) basicMats.set(k, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: dt, depthWrite: false })); return basicMats.get(k); };
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x7ff3ff, transparent: true, opacity: 0.28, depthWrite: false });
const SPH = new THREE.SphereGeometry(1, 14, 10), RINGG = new THREE.TorusGeometry(1, 0.1, 6, 32), CONEG = new THREE.ConeGeometry(0.5, 1.2, 12), CYLG = new THREE.CylinderGeometry(1, 1, 1, 10);
const SHARED_G = new Set([SPH, RINGG, CONEG, CYLG]);
const noPick = (o) => { o.traverse((c) => { c.raycast = () => {}; c.castShadow = false; c.receiveShadow = false; }); return o; };
const disposeKids = (g) => { for (const c of [...g.children]) { g.remove(c); c.traverse((o) => { if (o.geometry && !SHARED_G.has(o.geometry) && !o.userData.sharedGeo) o.geometry.dispose(); }); } };
const qYaw = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);

// ---------------------------------------------------------------- MotionLayer: route overlays + preview for one editor
class MotionLayer {
  constructor(ed, ctl) {
    this.ed = ed; this.ctl = ctl; this.group = new THREE.Group(); this.group.name = 'motionLayer'; (ed.scene3d?.overlay || ed.root).add(this.group);
    this.entries = new Map(); this.dirty = true; this.override = new Map(); this.moved = new Set(); this.highlight = new Set(); this.hideRoute = new Set();
    // incremental refresh: 'changed' only re-evaluates the movers whose part changed (a live drag of 300 parts on a 3000-part level
    // used to re-stringify every mover and rebuild every route each frame); adds / removes / resets / track edits do a full pass
    this.full = true; this.changedIds = new Set();
    const markFull = () => { this.dirty = true; this.full = true; };
    for (const ev of ['added', 'removed', 'reset']) ed.store.on(ev, markFull);
    ed.store.on('changed', (ps) => {
      this.dirty = true; if (this.full) return;
      for (const p of ps || []) { if (!p || p.type === TRACK_TYPE) { this.full = true; return; } this.changedIds.add(p.id); }
      if (this.changedIds.size > 2000) this.full = true;
    });
    this.maxT = 10;
  }
  // build (or rebuild) one entry; returns the entry or null
  evalEntry(p, lvl, cache, layout, trackSig) {
    const raw = specOf(p); if (!raw) { this.entries.delete(p.id); return null; }
    const sig = JSON.stringify([p.pos, p.rot, p.yaw, raw, raw.track ? trackSig.get(raw.track) : 0, raw.track ? layout.get(p.id) : 0]);
    let e = this.entries.get(p.id);
    if (e && e.sig === sig) { e.en.part = p; e.changed = false; return e; }
    const en = evaluatorFor(p, lvl, { cache, layout, def: this.defOf(p.type) });
    if (!en) { this.entries.delete(p.id); return null; }
    const traj = trajectoryOf(en);
    let ext = 0; for (const q of traj) ext = Math.max(ext, Math.hypot(q[0] - traj[0][0], q[1] - traj[0][1], q[2] - traj[0][2]));
    // sigNP: everything but the position (a pure move of a part-relative route only translates its visuals)
    const sigNP = en.E.world || raw.track ? null : JSON.stringify([p.rot, p.yaw, raw]);
    e = { id: p.id, sig, sigNP, en, traj, still: ext < 0.05, track: raw.track || '', legacy: isLegacyMover(p), beads: null, screen: null, changed: true };
    this.entries.set(p.id, e); e.obj = null;
    return e;
  }
  markFull() { this.dirty = true; this.full = true; }
  computeMaxT() {
    let maxT = 0; for (const e of this.entries.values()) if (e.en.T > 0 && Number.isFinite(e.en.T)) maxT = Math.max(maxT, e.en.T + e.en.sp.delay);
    this.maxT = clamp(maxT || 10, 10, 600);
  }
  // only the parts named by 'changed' events: no track followers involved (their phases depend on each other) -> cheap
  refreshSome() {
    const ids = this.changedIds; this.changedIds = new Set();
    const lvl = this.level(); const cache = new Map(); let any = false; const empty = new Map();
    for (const id of ids) {
      const p = this.ed.store.get(id); const had = this.entries.get(id);
      if (!p) { if (had) { this.entries.delete(id); any = true; } continue; }
      const raw = specOf(p);
      if (raw?.track || had?.track) { this.changedIds = new Set(); return false; } // track follower: needs the layout pass
      if (!raw) { if (had) { this.entries.delete(id); any = true; } continue; }
      const e = this.evalEntry(p, lvl, cache, empty, empty); if (!e || e.changed) any = true;
    }
    this.dirty = false;
    if (any) { this.computeMaxT(); this.rebuildVisuals(); }
    return true;
  }
  level() { return this.ed.store.getLevel(); }
  defOf(type) { return this.ed.def?.(type) || this.ed.registry?.getDef?.(type); }
  // rebuild evaluators / routes whose inputs changed
  refresh() {
    if (!this.full && !this.override.size && this.changedIds.size && this.refreshSome()) return;
    this.dirty = false; this.full = false; this.changedIds = new Set();
    const lvl0 = this.level(); const lvl = this.override.size ? { ...lvl0, parts: lvl0.parts.map((p) => this.override.get(p.id) || p) } : lvl0;
    const cache = new Map(); const layout = trackLayout(lvl, cache); const seen = new Set();
    const trackSig = new Map(); for (const tp of trackParts(lvl)) trackSig.set(trackName(tp), JSON.stringify([tp.pos, tp.rot, tp.yaw, tp.props]));
    for (const p of lvl.parts) { if (this.evalEntry(p, lvl, cache, layout, trackSig)) seen.add(p.id); }
    for (const id of [...this.entries.keys()]) if (!seen.has(id)) this.entries.delete(id);
    this.computeMaxT();
    this.rebuildVisuals();
  }
  // per-mover visuals are cached (this.vis: id -> {g, k}) and rebuilt only when that mover's route, selection or display state
  // changed: a live drag of a few movers no longer rebuilds every route of the level each frame
  rebuildVisuals() {
    this.visualKey = this.visKey();
    const vis = (this.vis ||= new Map()); const seen = new Set();
    const sel = this.ed.selection; const showAll = prefs.paths; const pv = previewTime(this.ed).on; const fewSel = sel.size <= 12;
    for (const e of this.entries.values()) {
      const selected = sel.has(e.id) || this.highlight.has(e.id) || (e.track && this.ctl.trackSelected === e.track);
      if (!showAll && !selected) continue;
      const k = e.sig + '|' + (selected ? 1 : 0) + (pv ? 1 : 0) + (prefs.beads ? 1 : 0) + (this.hideRoute.has(e.id) ? 1 : 0) + (selected && fewSel ? 1 : 0);
      const kNP = e.sigNP ? e.sigNP + k.slice(e.sig.length) : null; const pos = e.en.part.pos;
      seen.add(e.id); const old = vis.get(e.id);
      if (old && old.k === k) continue;
      if (old && kNP && old.kNP === kNP) { old.g.position.set(pos[0] - old.base[0], pos[1] - old.base[1], pos[2] - old.base[2]); old.k = k; continue; } // moved only
      if (old) { disposeKids(old.g); this.group.remove(old.g); }
      const G = new THREE.Group(); G.name = 'mv:' + e.id; this.group.add(G); vis.set(e.id, { g: G, k, kNP, base: [pos[0], pos[1], pos[2]] });
      this.buildVisual(e, G, selected, pv);
    }
    for (const [id, v] of vis) if (!seen.has(id)) { disposeKids(v.g); this.group.remove(v.g); vis.delete(id); }
  }
  buildVisual(e, G, selected, pv) {
    {
      const c = e.track ? COL.track : COL.own;
      if (e.still) { // spin / still: an arc arrow round the part
        const en = e.en; const def = this.defOf(en.part.type); const s = sizeOf(def, en.part); const R = Math.max(s[0], s[2]) / 2 + 0.45; const y = en.part.pos[1] + Math.min(s[1], 3) + 0.25;
        if (en.sp.kind === 'spin' || en.sp.kind === 'swing' || en.sp.kind === 'pivot') {
          const pts = []; const a0 = yawOf(en.part); for (let i = 0; i <= 40; i++) { const a = a0 + (i / 40) * (en.sp.kind === 'spin' ? 1.5 * Math.PI : 0.8 * Math.PI) - (en.sp.kind === 'spin' ? 0 : 0.4 * Math.PI); pts.push([en.part.pos[0] + Math.sin(a) * R, y, en.part.pos[2] + Math.cos(a) * R]); }
          const m = selected ? tubeAlong(pts, 0.05, false, bmat(COL.sel, 0.95, false), 22) : new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((q) => new THREE.Vector3(...q))), lineMat(c, 0.6, false));
          if (m) G.add(noPick(m));
          const last = pts[pts.length - 1], prev = pts[pts.length - 3]; const cone = new THREE.Mesh(CONEG, bmat(selected ? COL.sel : c, 0.9, false)); cone.scale.setScalar(0.32); cone.position.set(...last);
          cone.lookAt(new THREE.Vector3(2 * last[0] - prev[0], 2 * last[1] - prev[1], 2 * last[2] - prev[2])); cone.rotateX(Math.PI / 2); G.add(noPick(cone));
        }
        return;
      }
      if (this.hideRoute.has(e.id) && selected) { /* the path widget draws this route */ }
      else if (selected) { const m = tubeAlong(e.traj, 0.06, false, bmat(COL.sel, 0.9, true), 22); const m2 = tubeAlong(e.traj, 0.045, false, bmat(COL.sel, 0.25, false), 21); if (m) G.add(m); if (m2) G.add(m2); }
      else {
        const geo = new THREE.BufferGeometry().setFromPoints(e.traj.map((q) => new THREE.Vector3(q[0], q[1] + 0.02, q[2])));
        G.add(noPick(new THREE.Line(geo, lineMat(c, 0.7, true)))); const l2 = new THREE.Line(geo, lineMat(c, 0.16, false)); l2.userData.sharedGeo = true; G.add(noPick(l2));
      }
      // beads: selected always, everyone while previewing
      if (prefs.beads && (selected || pv) && !(this.hideRoute.has(e.id) && selected)) {
        const bs = beadsOf(e.en); if (bs.length) {
          const im = new THREE.InstancedMesh(SPH, bmat(selected ? 0xffffff : c, selected ? 0.95 : 0.7, false), bs.length); const mt = new THREE.Matrix4(); const r = selected ? 0.075 : 0.055;
          bs.forEach((q, i) => { mt.makeScale(r, r, r).setPosition(q[0], q[1], q[2]); im.setMatrixAt(i, mt); }); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.renderOrder = 24; G.add(noPick(im));
        }
      }
      if (selected && this.ed.selection.size <= 12) this.addSelectedExtras(e, G);
    }
  }
  visKey() { return [...this.ed.selection].join(',') + '|' + [...this.highlight].join(',') + '|' + prefs.paths + prefs.beads + '|' + previewTime(this.ed).on + '|' + [...this.hideRoute].join(',') + '|' + (this.ctl.trackSelected || ''); }
  // phase knob (where it is at t = 0) + far-end ghost
  addSelectedExtras(e, G = this.group) {
    const en = e.en; const p0 = poseAt(en, 0, {}).pos;
    const knob = new THREE.Mesh(RINGG, bmat(0xffb21a, 1, false)); knob.position.set(p0[0], p0[1] + 0.1, p0[2]); knob.rotation.x = Math.PI / 2; knob.scale.setScalar(0.42); knob.renderOrder = 28; G.add(noPick(knob));
    const dot = new THREE.Mesh(SPH, bmat(0xffb21a, 1, false)); dot.position.copy(knob.position); dot.scale.setScalar(0.12); dot.renderOrder = 28; G.add(noPick(dot));
    e.knob = p0;
    if (previewTime(this.ed).on) return;
    const sp = en.sp; let at = null;
    if ((sp.kind === 'line' || sp.kind === 'path') && en.E.path && !en.E.path.closed) { const q = en.E.path.pts[en.E.path.pts.length - 1]; at = en.E.world ? q : [q[0] + en.base.pos[0], q[1] + en.base.pos[1], q[2] + en.base.pos[2]]; }
    else if (sp.kind === 'wave') { const f = toWorldDir([0, 0, sp.length], en.base.yaw + num(sp.way, 0) * DEG); at = [en.base.pos[0] + f[0], en.base.pos[1] + f[1], en.base.pos[2] + f[2]]; }
    if (!at || e.track) return;
    let turn = 0; if (en.E.bend) { const q = en.E.bend.to(at[0], at[2]); at = [q.x, at[1], q.z]; turn = q.turn; }
    const ent = this.ed.scene3d.entries.get(e.id); if (!ent?.model) return;
    let g; try { g = ent.model.clone(true); } catch (err) { return; }
    g.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } o.raycast = () => {}; });
    const holder = new THREE.Group(); holder.add(g); holder.position.set(...at); holder.rotation.y = partYaw(en.part) + turn; const sc = en.part.scale || [1, 1, 1]; holder.scale.set(sc[0] || 1, sc[1] || 1, sc[2] || 1);
    g.traverse((o) => { o.userData.sharedGeo = true; }); holder.userData.sharedGeo = true; G.add(holder);
  }
  // screen-space hit test against routes (unselected movers too): returns entry id or null
  routeAt(mx, my, skip) {
    let best = null, bd = 81; const A = {}, B = {};
    for (const e of this.entries.values()) {
      if (skip?.has(e.id) || e.still) continue; const tr = e.traj; const step = Math.max(1, Math.floor(tr.length / 160));
      for (let i = 0; i + step < tr.length; i += step) { screenOf(this.ed, tr[i], A); screenOf(this.ed, tr[i + step], B); if (A.behind || B.behind) continue;
        const dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy; let t = l2 > 0 ? ((mx - A.x) * dx + (my - A.y) * dy) / l2 : 0; t = clamp(t, 0, 1); const d = (A.x + dx * t - mx) ** 2 + (A.y + dy * t - my) ** 2; if (d < bd) { bd = d; best = e.id; } }
    }
    return best;
  }
  // ---- preview: pose every mover's editor mesh at the preview time
  applyPreview() {
    const ed = this.ed; const { t, on } = previewTime(ed);
    const dragging = ed.tc?.dragging || ed.ptr?.kind === 'move';
    if (!on) { this.restoreAll(); return; }
    const lvl = this.level(); const poses = new Map(); const tmp = {};
    for (const e of this.entries.values()) { const ps = poseAt(e.en, t, tmp); poses.set(e.id, { pos: ps.pos.slice(), yaw: ps.yaw, tilt: ps.tilt }); }
    // rigid group followers move with their leader
    for (const e of this.entries.values()) {
      const rg = e.en.sp.rigid; if (!rg) continue; const gname = typeof rg === 'string' ? rg : partGroups(e.en.part)[0]; if (!gname) continue;
      const L = poses.get(e.id); const q = qYaw(L.yaw); if (L.tilt) q.multiply(new THREE.Quaternion(...L.tilt)); q.multiply(qYaw(-e.en.base.yaw));
      for (const f of lvl.parts) {
        if (f.id === e.id || !partGroups(f).includes(gname)) continue;
        const own = poses.get(f.id) || { pos: [...f.pos], yaw: yawOf(f), tilt: null };
        const rel = new THREE.Vector3(own.pos[0] - e.en.base.pos[0], own.pos[1] - e.en.base.pos[1], own.pos[2] - e.en.base.pos[2]).applyQuaternion(q);
        const fq = q.clone().multiply(qYaw(own.yaw)); if (own.tilt) fq.multiply(new THREE.Quaternion(...own.tilt));
        poses.set(f.id, { pos: [L.pos[0] + rel.x, L.pos[1] + rel.y, L.pos[2] + rel.z], quat: fq });
      }
    }
    const now = new Set();
    for (const [id, ps] of poses) {
      const ent = ed.scene3d.entries.get(id); if (!ent) continue; const part = ent.part;
      if (dragging && ed.selection.has(id)) continue;
      const H = ent.holder; H.position.set(ps.pos[0], ps.pos[1], ps.pos[2]);
      if (ps.quat) H.quaternion.copy(ps.quat); else { H.quaternion.copy(qYaw(ps.yaw)); if (ps.tilt) H.quaternion.multiply(new THREE.Quaternion(...ps.tilt)); }
      const sc = part.scale || [1, 1, 1]; H.scale.set(sc[0] || 1, sc[1] || 1, sc[2] || 1);
      H.updateMatrix(); H.updateMatrixWorld(true); ent.boxDirty = true; now.add(id);
    }
    for (const id of this.moved) if (!now.has(id)) this.restore(id);
    this.moved = now;
  }
  restore(id) { const ent = this.ed.scene3d.entries.get(id); if (ent) { this.ed.scene3d.applyXform(ent.holder, ent.part); ent.boxDirty = true; } }
  restoreAll() { if (!this.moved.size) return; for (const id of this.moved) this.restore(id); this.moved.clear(); }
  ownsRoutes() { return this.ctl.active || !!this.ed.ui?.panelOpen?.('motion') || clock.active; }
  frame(dt) {
    const ed = this.ed; if (!ed.active) { if (this.prevBar) { this.prevBar.remove(); this.prevBar = null; document.body.classList.remove('tbm-bars'); } return; }
    const foreign = ed.preview && ed.preview !== clock; if (!foreign) clock.tick(dt); // the editor's own Preview clock drives ours when present
    // one set of route lines at a time: ours while the tool / tab / preview is up; Editor.update skips its built-in overlay then (ownsRoutes)
    this.group.visible = this.ownsRoutes();
    if (this.dirty) this.refresh(); else if (this.visKey() !== this.visualKey) this.rebuildVisuals();
    this.applyPreview();
    this.syncBar();
  }
  // ---- preview bar
  wantBar() { const ed = this.ed; return ed.active && !ed.ui?.modal?.open && (ed.tool === 'motion' || ed.ui?.panelOpen?.('motion') || clock.active) && (this.entries.size > 0 || ed.tool === 'motion'); }
  syncBar() {
    if (!this.wantBar()) { if (this.prevBar) { this.prevBar.remove(); this.prevBar = null; document.body.classList.remove('tbm-bars'); } return; }
    if (!this.prevBar) { this.buildBar(); document.body.classList.add('tbm-bars'); }
    const b = this.prevBar; const r = this.ed.canvas.getBoundingClientRect();
    // top centre, under the top bar (the bottom edge belongs to the status bar, Layers and the minimap); toasts move below us
    const y = stackTop(this.ed, '.tbm-prev'); // below the gizmo bar / tool chips when they show
    b.style.left = Math.round(freeCenter(this.ed, y + 22) ?? r.left + r.width / 2) + 'px'; b.style.top = Math.round(y) + 'px';
    const L = this.maxT; clock.length = L;
    if (this._barPlaying !== clock.playing) { this._barPlaying = clock.playing; this.bPP.className = 'tbm-pp' + (clock.playing ? ' pause' : ''); this.bPP.innerHTML = clock.playing ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>' : icon('play', 18); this.bPP.dataset.tip = clock.playing ? 'Pause the preview' : 'Preview: run every mover in the editor'; }
    const tt = clock.t % L; if (!this._scrubbing) { this.bRange.max = String(L); this.bRange.value = String(tt); this.bRange.style.setProperty('--p', (tt / L) * 100 + '%'); }
    const lbl = clock.active ? tt.toFixed(1) + ' s / ' + L.toFixed(L < 100 ? 1 : 0) + ' s' : 'at rest'; if (this.bT.textContent !== lbl) this.bT.textContent = lbl;
  }
  buildBar() {
    const b = h('div', { class: 'tbm-prev', onpointerdown: (e) => e.stopPropagation() });
    this.bPP = h('button', { class: 'tbm-pp', 'data-key': 'Space', onclick: () => clock.toggle() }); this._barPlaying = null;
    this.bRange = h('input', { class: 'tb-range', type: 'range', min: 0, max: 10, step: 0.01, value: 0, 'data-tip': 'Scrub', 'data-sub': 'Drag to any moment: motion is exact, so scrubbing shows precisely where everything will be' });
    this.bRange.addEventListener('input', () => { this._scrubbing = true; clock.pause(); clock.seek(+this.bRange.value); this.bRange.style.setProperty('--p', (+this.bRange.value / (+this.bRange.max || 1)) * 100 + '%'); });
    this.bRange.addEventListener('change', () => { this._scrubbing = false; });
    this.bT = h('span', { class: 'tbm-t' }, 'at rest');
    const spd = h('div', { class: 'tb-seg' }); const renderSpd = () => spd.replaceChildren(...[[0.25, '×¼'], [1, '×1'], [4, '×4']].map(([k, l]) => h('button', { class: clock.speed === k ? 'on' : '', 'data-tip': 'Preview speed ' + l, onclick: () => { clock.setSpeed(k); renderSpd(); } }, l))); renderSpd();
    const eye = h('button', { class: 'tbm-b' + (prefs.paths ? ' on' : ''), 'data-tip': prefs.paths ? 'Routes of every mover: shown' : 'Routes: only the selected mover', 'data-sub': 'Faint lines show where everything moves', html: icon('pathBrush', 15) + 'Routes' });
    eye.onclick = () => { prefs.paths = !prefs.paths; prefs.save(); eye.classList.toggle('on', prefs.paths); eye.dataset.tip = prefs.paths ? 'Routes of every mover: shown' : 'Routes: only the selected mover'; };
    const beads = h('button', { class: 'tbm-b' + (prefs.beads ? ' on' : ''), 'data-tip': 'Time beads', 'data-sub': 'One bead per half second of travel: close beads = slow, wide beads = fast', html: icon('clock', 15) });
    beads.onclick = () => { prefs.beads = !prefs.beads; prefs.save(); beads.classList.toggle('on', prefs.beads); };
    b.append(this.bPP, this.bRange, this.bT, spd,
      h('button', { class: 'tbm-b', 'data-tip': 'Back to the start (rest pose)', 'data-key': 'Home', onclick: () => clock.reset(), html: icon('restart', 15) }), eye, beads);
    (this.ed.ui?.root || document.body).append(b); this.prevBar = b;
  }
  dispose() { this.restoreAll(); disposeKids(this.group); this.vis = new Map(); this.group.parent?.remove(this.group); this.prevBar?.remove(); }
}

// ---------------------------------------------------------------- the controller (one per editor)
const CTL = new WeakMap();
export function motionEditor(ed) {
  if (!ed) return null; let c = CTL.get(ed); if (c) return c;
  c = new MotionController(ed); CTL.set(ed, c); return c;
}
class MotionController {
  constructor(ed) {
    this.ed = ed; this.layer = new MotionLayer(ed, this); this.widget = null; this.bind = null; this.handles = []; this.g = null; this.pick = null; this.trackSelected = '';
    this.handleGroup = new THREE.Group(); this.handleGroup.name = 'motionHandles'; (ed.scene3d?.overlay || ed.root).add(this.handleGroup);
    this.selSig = ''; this.mode = 'idle';
    // per-frame hook: Editor.update calls ed.motion.frame(dt) natively (the Editor constructor creates this controller)
    if (!ed.preview) ed.preview = clock;
    ed.motion = this;
  }
  get active() { return this.ed.tool === 'motion'; }
  level() { return this.ed.store.getLevel(); }
  defOf(type) { return this.ed.def?.(type) || this.ed.registry?.getDef?.(type); }
  toast(t, k = '', ms) { try { this.ed.ui?.toast?.(t, k, ms); } catch (e) { /* ignore */ } }
  planOpts() { const ed = this.ed; let n = 0; return { defOf: (t) => this.defOf(t), newId: () => { let id; do { id = 'p' + (ed.store._idc + n++); } while (ed.store.get(id)); return id; } }; }
  // ---- commits (one undo step each)
  commit(patches, label, adds = []) {
    const ed = this.ed; const before = [], after = [];
    for (const q of patches) {
      const p = ed.store.get(q.id); if (!p) continue; const b = xform(p); const a = structuredClone(b);
      if (q.props) { for (const [k, v] of Object.entries(q.props)) { if (v === undefined) delete a.props[k]; else a.props[k] = structuredClone(v); } }
      if (q.pos) a.pos = q.pos.map(r3);
      if (JSON.stringify(a) === JSON.stringify(b)) continue;
      before.push({ id: p.id, patch: b }); after.push({ id: p.id, patch: a });
    }
    const cmds = []; if (adds.length) cmds.push(new AddParts(adds, label)); if (before.length) cmds.push(new PatchParts(before, after, label));
    if (!cmds.length) return [];
    const r = ed.history.push(cmds.length === 1 ? cmds[0] : new Compound(cmds, label));
    this.layer.override.clear(); this.layer.markFull(); this.selSig = ''; ed.ui?.schedulePanel?.(true);
    return Array.isArray(r) ? r : [];
  }
  commitSpec(ids, fn, label = 'Motion') {
    const patches = []; for (const id of ids) { const p = this.ed.store.get(id); if (!p) continue; const cur = specOf(p); const nx = fn(cur ? structuredClone(cur) : null, p); if (nx === undefined) continue; patches.push({ id, props: nx === null ? { $motion: undefined } : legacyPatch(p, nx) }); }
    const r = this.commit(patches, label);
    // track followers that changed phase: put them where they start
    const tracked = ids.filter((id) => specOf(this.ed.store.get(id))?.track);
    if (tracked.length) this.snapFollowers(tracked, true);
    return r;
  }
  snapFollowers(ids, merge = false) {
    const lvl = this.level(); const poses = startPoses(lvl, ids, this.planOpts()); const ps = [];
    for (const id of ids) { const q = poses.get(id); const p = this.ed.store.get(id); if (q && p && Math.hypot(q.pos[0] - p.pos[0], q.pos[1] - p.pos[1], q.pos[2] - p.pos[2]) > 1e-3) ps.push({ id, pos: q.pos }); }
    if (!ps.length) return;
    if (merge) { // fold into the previous undo step
      const ed = this.ed; const last = ed.history.undoStack[ed.history.undoStack.length - 1];
      ed.store.patchParts(ps.map((q) => ({ id: q.id, patch: { pos: q.pos.map(r3) } })));
      if (last instanceof PatchParts) for (const q of ps) { const a = last.after.find((x) => x.id === q.id); if (a) a.patch.pos = q.pos.map(r3); else { const p = ed.store.get(q.id); last.before.push({ id: q.id, patch: { ...xform(p), pos: [...p.pos] } }); last.after.push({ id: q.id, patch: { ...xform(p), pos: q.pos.map(r3) } }); } }
      else if (last instanceof Compound) { /* rare: leave positions live */ }
    } else this.commit(ps, 'Place riders on the track');
  }
  applyPlan(plan, label, select = true) {
    if (!plan) return false;
    const adds = plan.add || []; const addIds = new Set(adds.map((p) => p.id));
    const added = this.commit((plan.patch || []).filter((q) => !addIds.has(q.id)), label, adds);
    if (select) { const ids = [...(plan.patch || []).map((q) => q.id).filter((id) => this.ed.store.get(id)), ...added.filter((p) => p.type !== TRACK_TYPE).map((p) => p.id)]; if (ids.length) this.ed.setSelection(ids); }
    return true;
  }
  // ---- high level actions (panel + tool)
  applyPreset(id, ids = [...this.ed.selection]) {
    const P = PRESETS.find((q) => q.id === id); if (!P) return;
    if (P.draw) { if (this.ed.tool !== 'motion') this.ed.setTool('motion'); this.startDrawFor(ids); return; }
    this.commitSpec(ids, (cur, p) => { const s = presetSpec(id, p, this.defOf(p.type)); if (cur) for (const k of ['startOn', 'channel', 'invert', 'rigid', 'carry', 'rail', 'phase', 'delay']) if (cur[k] !== undefined && s[k] === undefined) s[k] = cur[k]; return s; }, P.label);
    clock.play(); this.toast(P.label + (ids.length > 1 ? ' for ' + ids.length + ' parts' : '') + ': drag the handles to adjust', 'good', 1800);
  }
  share(ownerId, ids, spread = true) {
    const plan = planShare(this.level(), ownerId, ids, { ...this.planOpts(), spread });
    if (!plan) { this.toast('That route cannot be shared (draw a path first)', 'info'); return false; }
    this.applyPlan(plan, 'Share path'); clock.play();
    this.toast((ids.length > 1 ? ids.length + ' parts now ride ' : 'Now riding ') + plan.name + ', evenly spread', 'good', 2200); return true;
  }
  distribute(id, n) {
    const plan = planDistribute(this.level(), id, n, this.planOpts());
    if (!plan) { this.toast('Give it a path, line or orbit first', 'info'); return false; }
    this.applyPlan(plan, 'Spread ' + n + ' along the route'); clock.play(); this.toast(n + ' riders, evenly spread', 'good'); return true;
  }
  stagger(ids, amount, live = false) {
    const plan = planStagger(this.level(), ids, amount, this.planOpts()); if (!plan) return;
    if (live) { for (const q of plan.patch) { const p = this.ed.store.get(q.id); this.layer.override.set(q.id, { ...p, props: q.props, pos: q.pos }); } this.layer.markFull(); if (!clock.active) clock.play(); return; }
    this.applyPlan(plan, 'Stagger', false);
  }
  groupMove(ids = [...this.ed.selection]) {
    const plan = planGroupMove(this.level(), ids); if (!plan) { this.toast('Give one of them a motion first', 'info'); return; }
    this.applyPlan(plan, 'Move together', false); clock.play(); this.toast('They now move together with ' + (this.defOf(this.ed.store.get(plan.leader)?.type)?.label || 'the leader') + ' (group "' + plan.name + '")', 'good', 2400);
  }
  // F5: N riders of any part type on a track, evenly spread (one undo step)
  addRiders(trackId, type, n) {
    const ed = this.ed; const tp = ed.store.get(trackId); const def = this.defOf(type); if (!tp || !def) return false;
    n = Math.max(1, Math.min(64, Math.round(n))); const name = trackName(tp); if (!name) { this.toast('Give the track a name first', 'info'); return false; }
    const o = this.planOpts(); const lvl = this.level(); const path = trackWorldPath(lvl, name, new Map()); if (!path) return false;
    const half = (tp.props?.mode === 'pingpong' || tp.props?.mode === 'once') && !path.closed; const base0 = ed.defaultProps ? ed.defaultProps(def) : {};
    const have = followersOf(lvl, name).length; const parts = [];
    for (let i = 0; i < n; i++) parts.push({ id: o.newId(), type, pos: [...tp.pos], rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...structuredClone(base0), $motion: { kind: 'path', track: name, phase: r3((half ? 0.5 : 1) * ((have + i) / (have + n))) } } });
    // re-spread the riders already there so everyone is evenly spaced
    const old = followersOf(lvl, name).map((p, i) => ({ ...p, props: { ...p.props, $motion: { ...specOf(p), phase: r3((half ? 0.5 : 1) * (i / (have + n))) } } }));
    const lvl2 = { ...lvl, parts: lvl.parts.map((p) => old.find((q) => q.id === p.id) || p).concat(parts) };
    const poses = startPoses(lvl2, [...parts, ...old].map((p) => p.id), o);
    for (const p of parts) p.pos = poses.get(p.id)?.pos.map(r3) || p.pos;
    this.commit(old.map((p) => ({ id: p.id, props: legacyPatch(p, p.props.$motion), pos: poses.get(p.id)?.pos })), 'Add ' + n + ' riders', parts);
    ed.addRecent?.(type); clock.play(); this.toast(n + ' × ' + (def.label || type) + ' now ride ' + name, 'good', 2000); return true;
  }
  removeMotion(ids = [...this.ed.selection]) { this.commitSpec(ids, (cur, p) => (hasOwnMotion(p) || isLegacyMover(p) ? null : undefined), 'Remove motion'); }
  pickMover(cb, msg = 'Click another moving part') { this.pick = cb; if (this.ed.tool !== 'motion') this.ed.setTool('motion'); this.toast(msg, 'info', 2000); this.ed.ui?.refreshStatus?.(); }
  makeRuleFor(id) {
    const ed = this.ed; const p = ed.store.get(id); if (!p) return;
    const before = ed.store.toJSON(); const after = structuredClone(before); const ap = after.parts.find((q) => q.id === id); if (!ap) return;
    let g = partGroups(ap)[0]; if (!g) { g = uniqueGroupName(after, (this.defOf(ap.type)?.label || 'Mover')); ap.props.$group = g; }
    ap.props.$motion = { ...(specOf(ap) || { kind: 'line' }), startOn: 'rule' }; for (const k of LEGACY_TYPES.has(ap.type) ? LEGACY_KEYS : []) delete ap.props[k];
    after.ext = after.ext && typeof after.ext === 'object' ? after.ext : { v: 3 }; after.ext.rules = Array.isArray(after.ext.rules) ? after.ext.rules : [];
    const rid = 'r' + Math.floor(Math.random() * 1e9).toString(36);
    after.ext.rules.push({ id: rid, name: 'Start ' + g + ' moving', when: { on: 'channelOn', channel: 'A' }, then: [{ do: 'motionStart', group: g }], enabled: true });
    ed.history.push(new ReplaceLevel(before, after, 'Make a rule to start it'));
    ed.setSelection([id]);
    const opened = ed.ui?.openPanel?.('rules');
    this.toast(opened ? 'Rule added: "When signal A turns on, start ' + g + ' moving". Change the WHEN part in the Rules tab.' : 'Rule added: "When signal A turns on, start ' + g + ' moving" (edit it in the Rules tab)', 'good', 3200);
  }
  // ---- selection binding (widget / handles)
  selectionSig() { const ps = this.ed.selectedParts(); const lvl = this.level(); return ps.map((p) => p.id + JSON.stringify([p.pos, p.rot, p.yaw, p.props?.$motion, isLegacyMover(p) ? p.props : 0, p.type === TRACK_TYPE ? p.props : 0, specOf(p)?.track ? findTrack(lvl, specOf(p).track)?.props : 0, specOf(p)?.track ? findTrack(lvl, specOf(p).track)?.pos : 0])).join('|'); }
  rebind() {
    this.selSig = this.selectionSig();
    if (this.mode === 'draw') return;
    const keep = this.widget && this.bind ? { id: this.bind.id, kind: this.bind.kind, sel: this.widget.selected } : null; // node selection survives edits
    this.disposeWidget(); this.handles = []; this.trackSelected = ''; this.layer.hideRoute.clear();
    if (!this.active) { this.renderHandles(); return; }
    const ed = this.ed; const sel = ed.selectedParts(); const lvl = this.level();
    let track = null, followers = [], own = null;
    if (sel.length === 1) {
      const p = sel[0]; const sp = specOf(p);
      if (p.type === TRACK_TYPE) track = p;
      else if (sp?.track) track = findTrack(lvl, sp.track);
      else if (sp && (sp.kind === 'path' || sp.kind === 'line')) own = p;
      else if (sp) this.handles = this.handlesFor(p);
    } else if (sel.length > 1) {
      const names = new Set(sel.map((p) => (p.type === TRACK_TYPE ? trackName(p) : specOf(p)?.track || '#none')));
      if (names.size === 1 && !names.has('#none')) track = findTrack(lvl, [...names][0]);
    }
    if (track) { followers = followersOf(lvl, trackName(track)).map((p) => p.id); this.bindTrack(track, followers); }
    else if (own) this.bindOwn(own);
    if (keep && keep.sel >= 0 && this.widget && this.bind?.id === keep.id && this.bind.kind === keep.kind) this.widget.select(keep.sel);
    this.renderHandles(); ed.ui?.refreshStatus?.();
  }
  disposeWidget() { this.widget?.dispose(); this.widget = null; this.bind = null; }
  widgetOpts(extra) {
    const self = this;
    return {
      onSelect: () => self.ed.ui?.refreshStatus?.(),
      menu: [{ label: 'Share as a track others can ride', icon: 'link', when: () => self.bind?.kind === 'own', run: () => self.share(self.bind.id, [self.bind.id]) },
        { label: 'Spread copies along the route…', icon: 'duplicate', when: () => !!self.bind && self.bind.kind !== 'trackOnly', run: () => { self.ed.ui?.openPanel?.('motion'); self.toast('Use "Spread along the route" in the Motion tab', 'info'); } }],
      ...extra,
    };
  }
  bindOwn(p) {
    const sp = specOf(p); const def = this.defOf(p.type);
    const en = evaluatorFor(p, this.level(), { def }); if (!en?.E.path) return;
    const pts = en.E.path.pts.map((q) => [q[0] + p.pos[0], q[1] + p.pos[1], q[2] + p.pos[2]]), bend = en.E.bend;
    if (bend) for (const q of pts) { const w = bend.to(q[0], q[2]); q[0] = w.x; q[2] = w.z; } // its points stand where it goes, on the bent path
    const line = sp.kind === 'line';
    this.bind = { kind: 'own', id: p.id };
    if (!bend) this.layer.hideRoute.add(p.id);
    this.widget = new PathWidget(this.ed, this.widgetOpts({
      label: (def?.label || 'Part') + (line ? ': back & forth' : ': path'), curve: line ? 'line' : sp.curve || 'smooth', minPoints: 2, allowClose: true,
      snapOrigin: p.pos, exclude: new Set([p.id]), hover: ACTOR_CATS.has(def?.category) ? 0 : 0, place: ACTOR_CATS.has(def?.category) ? 'surface' : 'plane',
      beads: () => (prefs.beads ? beadsOf(this.layer.entries.get(p.id)?.en || en) : []),
      warnSegments: (samples) => this.solidWarn(p, samples),
      onChange: (st, info) => this.onOwnChange(p.id, st, info),
    }));
    this.widget.setState({ pts, closed: !line && !!sp.closed, curve: line ? 'line' : sp.curve || 'smooth', radius: sp.radius ?? 1, nodes: sp.nodes, sharp: sp.sharp });
  }
  ownSpecFrom(p, st, final) {
    const sp = structuredClone(specOf(p)); const o = st.pts[0]; const pos = [r3(o[0]), r3(o[1]), r3(o[2])];
    const bend = bendOf(p, this.level().parts), now = bend && bendAt(bend.band, bend.band.nearest(pos[0], pos[2], bend.s, 12).s, pos[0], pos[2]);
    // once it is put down, the path turns the piece and its route with it by as much as it bends in between (bands/keep.js)
    const by = now && final ? bend.band.heading(bend.s) - bend.band.heading(now.s) : 0;
    const flat = now ? st.pts.map((q) => { const w = now.from(q[0], q[2]), d = toWorldDir([w.x - pos[0], q[1] - pos[1], w.z - pos[2]], by); return [pos[0] + d[0], q[1], pos[2] + d[2]]; }) : st.pts;
    const rel = flat.map((q) => [r3(q[0] - pos[0]), r3(q[1] - pos[1]), r3(q[2] - pos[2])]);
    if (sp.kind === 'line' && (rel.length > 2 || st.curve !== 'line' || st.closed)) { sp.kind = 'path'; if (!sp.mode && !st.closed) sp.mode = 'pingpong'; }
    sp.pts = rel;
    if (sp.kind === 'path') { sp.closed = !!st.closed; sp.curve = st.curve; sp.radius = st.radius; if (st.nodes) sp.nodes = st.nodes; else delete sp.nodes; if (st.sharp) sp.sharp = st.sharp; else delete sp.sharp; }
    else { delete sp.nodes; delete sp.sharp; delete sp.curve; delete sp.closed; if (st.nodes) sp.nodes = st.nodes; }
    if (sp.kind === 'path' && sp.mode === 'loop' && !sp.closed && specOf(p).closed) sp.mode = 'pingpong';
    if (sp.kind === 'path' && sp.closed && !specOf(p).closed && (sp.mode === 'pingpong' || !sp.mode)) sp.mode = 'loop';
    return { sp, pos };
  }
  onOwnChange(id, st, info) {
    const p = this.ed.store.get(id); if (!p) return;
    const { sp, pos } = this.ownSpecFrom(p, st, info.final);
    if (!info.final) { this.layer.override.set(id, { ...p, pos, props: { ...p.props, $motion: sp } }); this.layer.markFull(); return; }
    this.commit([{ id, props: legacyPatch(p, sp), pos }], info.label || 'Edit path');
  }
  bindTrack(tp, followers) {
    const sp = trackLocalSpec(tp); const yaw = yawOf(tp); const name = trackName(tp);
    const pts = transformPts(sp.pts, tp.pos, yaw);
    this.trackSelected = name; this.bind = { kind: 'track', id: tp.id, followers };
    this.widget = new PathWidget(this.ed, this.widgetOpts({
      label: 'Track "' + (name || '?') + '"' + (followers.length ? ' · ' + followers.length + ' rider' + (followers.length > 1 ? 's' : '') : ''), color: 0xffd23f, curve: sp.curve, minPoints: 2, allowClose: true,
      snapOrigin: tp.pos, exclude: new Set([tp.id, ...followers]), place: 'plane',
      onChange: (st, info) => this.onTrackChange(tp.id, st, info),
    }));
    for (const id of followers) this.layer.hideRoute.add(id);
    this.widget.setState({ pts, closed: sp.closed, curve: sp.curve, radius: sp.radius, nodes: sp.nodes, sharp: sp.sharp });
  }
  trackPropsFrom(tp, st) {
    const yaw = yawOf(tp); const o = st.pts[0]; const pos = o.map(r3);
    const local = st.pts.map((q) => { const d = toLocalDir([q[0] - pos[0], q[1] - pos[1], q[2] - pos[2]], yaw); return d.map(r3); });
    const $path = { pts: local, closed: !!st.closed, curve: st.curve, radius: st.radius }; if (st.nodes) $path.nodes = st.nodes; if (st.sharp) $path.sharp = st.sharp;
    return { pos, props: { $path, shape: 'custom', closed: !!st.closed, curve: st.curve, radius: st.radius } };
  }
  onTrackChange(id, st, info) {
    const tp = this.ed.store.get(id); if (!tp) return;
    const { pos, props } = this.trackPropsFrom(tp, st);
    const nt = { ...tp, pos, props: { ...tp.props, ...props } };
    if (!info.final) { this.layer.override.set(id, nt); this.layer.markFull(); return; }
    // followers move to where they start on the edited track (one undo step with the track edit)
    const lvl = this.level(); const lvl2 = { ...lvl, parts: lvl.parts.map((p) => (p.id === id ? nt : p)) };
    const fol = followersOf(lvl2, trackName(nt)).map((p) => p.id); const poses = startPoses(lvl2, fol, this.planOpts());
    this.commit([{ id, props, pos }, ...fol.map((fid) => ({ id: fid, pos: poses.get(fid)?.pos }))].filter((q) => q.props || q.pos), info.label || 'Edit track');
  }
  // red segments: a solid mover's route that passes through other solid parts
  solidWarn(p, samples) {
    const def = this.defOf(p.type); if (!(typeof def?.colliders === 'function') || ['items', 'powerups', 'enemies', 'characters', 'water', 'logic'].includes(def?.category) || (samples?.length || 0) < 2) return [];
    const ed = this.ed; const ex = new Set([p.id]); for (const q of this.level().parts) { const s = specOf(q); if (s?.rigid && partGroups(q).some((g) => partGroups(p).includes(g))) ex.add(q.id); }
    let objs; try { objs = ed.surfacePickables(ex); } catch (e) { return []; }
    const rc = new THREE.Raycaster(); rc.camera = ed.camera; const out = []; const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    const s = ed.scene3d.sizeOf(p); const lift = Math.min(s[1] * 0.5, 1.5);
    const step = Math.max(1, Math.floor(samples.length / 120));
    ed.scene3d.partsGroup.updateMatrixWorld();
    for (let i = 0; i + step < samples.length; i += step) {
      const q0 = samples[i], q1 = samples[i + step]; a.set(q0[0], q0[1] + lift, q0[2]); b.set(q1[0], q1[1] + lift, q1[2]); d.subVectors(b, a); const L = d.length(); if (L < 1e-3) continue;
      rc.set(a, d.normalize()); rc.far = L; const cand = ed.scene3d.cullForRay(rc.ray, objs, L);
      if (rc.intersectObjects(cand, true).length) out.push([q0, q1]);
    }
    this.warnCount = out.length;
    return out;
  }
  // ---- handles for orbit / bob / swing / wave / pivot (single selection)
  handlesFor(p) {
    const sp = normalizeMotion(specOf(p)); const yaw = yawOf(p); const base = p.pos; const W = (v) => { const w = toWorldDir(v, yaw); return [base[0] + w[0], base[1] + w[1], base[2] + w[2]]; };
    const out = [];
    const write = (fn, label) => ({ apply: (wpt, final, e) => { const nx = fn(structuredClone(specOf(p)), wpt, e); if (!nx) return; if (!final) { this.layer.override.set(p.id, { ...p, props: { ...p.props, $motion: nx } }); this.layer.markFull(); } else this.commit([{ id: p.id, props: legacyPatch(p, nx) }], label); } });
    if (sp.kind === 'orbit') {
      const c = Array.isArray(sp.center) ? sp.center : sp.axis === 'x' || sp.axis === 'z' ? [0, sp.radius ?? 4, 0] : [0, 0, sp.radius ?? 4];
      const cw = W(c); const flat = !(sp.axis === 'x' || sp.axis === 'z');
      out.push({ id: 'centre', pos: cw, color: 0xffb21a, shape: 'pin', drag: flat ? 'plane' : 'vertical', tip: 'Orbit centre: drag to move it', ...write((s, w) => { const l = toLocalDir([w[0] - base[0], w[1] - base[1], w[2] - base[2]], yaw).map(r3); if (flat) l[1] = r3(c[1]); s.center = l; s.radius = r3(Math.max(0.2, Math.hypot(l[0], flat ? 0 : l[1], l[2]))); return s; }, 'Orbit centre') });
      // radius ring handle: on the circle opposite the part (moves the centre along the part-centre line)
      const dir = [cw[0] - base[0], cw[1] - base[1], cw[2] - base[2]]; const dl = Math.hypot(...dir) || 1; const R = sp.radius ?? dl;
      out.push({ id: 'radius', pos: [base[0] + dir[0] / dl * 2 * R, base[1] + dir[1] / dl * 2 * R, base[2] + dir[2] / dl * 2 * R], color: 0x3fd0ff, shape: 'ball', drag: flat ? 'plane' : 'vertical', tip: 'Orbit size: drag to change the radius',
        ...write((s, w) => { const d2 = Math.hypot(w[0] - base[0], flat ? 0 : w[1] - base[1], w[2] - base[2]) / 2; const R2 = r3(Math.max(0.25, d2)); const l = toLocalDir([dir[0] / dl * R2, dir[1] / dl * R2, dir[2] / dl * R2], yaw).map(r3); s.center = l; s.radius = R2; return s; }, 'Orbit radius') });
    } else if (sp.kind === 'bob') {
      const ax = toWorldDir(sp.axis === 'x' ? [1, 0, 0] : sp.axis === 'z' ? [0, 0, 1] : [0, 1, 0], yaw);
      const top = [base[0] + ax[0] * sp.amp, base[1] + ax[1] * sp.amp + (sp.axis === 'y' || !sp.axis ? 0.01 : 0), base[2] + ax[2] * sp.amp];
      out.push({ id: 'amp', pos: top, color: 0x7cf29a, shape: 'ball', drag: sp.axis === 'y' || !sp.axis ? 'vertical' : 'plane', tip: 'How far it bobs: drag', line: [base, top], ...write((s, w) => { const d = (w[0] - base[0]) * ax[0] + (w[1] - base[1]) * ax[1] + (w[2] - base[2]) * ax[2]; s.amp = r3(clamp(Math.abs(d), 0.05, 60)); return s; }, 'Bob height') });
    } else if (sp.kind === 'swing' && sp.axis !== 'y') {
      const R = sp.radius ?? 3; const pv = [base[0], base[1] + R, base[2]];
      out.push({ id: 'pivot', pos: pv, color: 0xff7ab8, shape: 'pin', drag: 'vertical', tip: 'Pivot: drag up or down for a longer or shorter arm', line: [base, pv], ...write((s, w) => { s.radius = r3(clamp(w[1] - base[1], 0, 80)); return s; }, 'Swing arm') });
    } else if (sp.kind === 'wave') {
      const f = toWorldDir([0, 0, 1], yaw + num(sp.way, 0) * DEG); const end = [base[0] + f[0] * sp.length, base[1], base[2] + f[2] * sp.length];
      out.push({ id: 'len', pos: end, color: 0x9b8cff, shape: 'ball', drag: 'plane', tip: 'How far it travels: drag', line: [base, end], ...write((s, w) => { s.length = r3(clamp((w[0] - base[0]) * f[0] + (w[2] - base[2]) * f[2], 0.5, 400)); return s; }, 'Wave length') });
      const mid = [base[0] + f[0] * sp.length / 2, base[1] + sp.amp, base[2] + f[2] * sp.length / 2];
      out.push({ id: 'amp', pos: mid, color: 0x9b8cff, shape: 'ball', drag: 'vertical', tip: 'Wave height: drag', ...write((s, w) => { s.amp = r3(clamp(Math.abs(w[1] - base[1]), 0, 60)); return s; }, 'Wave height') });
    } else if (sp.kind === 'pivot') {
      const hw = W(Array.isArray(sp.pivot) ? sp.pivot : [0, 0, 0]);
      out.push({ id: 'hinge', pos: hw, color: 0xff9a2e, shape: 'pin', drag: 'plane', tip: 'Hinge point: drag', ...write((s, w) => { s.pivot = toLocalDir([w[0] - base[0], (s.pivot?.[1] ?? 0), w[2] - base[2]], yaw).map(r3); s.pivot[1] = r3(Array.isArray(specOf(p).pivot) ? specOf(p).pivot[1] : 0); return s; }, 'Hinge point') });
    }
    return out;
  }
  renderHandles() {
    disposeKids(this.handleGroup);
    for (const hd of this.handles) {
      const hov = this.hoverHandle === hd.id; const g = new THREE.Group(); g.position.set(...hd.pos);
      const m = new THREE.Mesh(SPH, bmat(hov ? 0xffffff : hd.color, 1, false)); m.scale.setScalar(hd.shape === 'pin' ? 0.22 : 0.2); m.renderOrder = 29; g.add(m);
      const rim = new THREE.Mesh(SPH, bmat(0x1c2540, 0.5, false)); rim.scale.setScalar(m.scale.x * 1.3); rim.renderOrder = 28; g.add(rim);
      if (hd.shape === 'pin') { const st = new THREE.Mesh(CYLG, bmat(hd.color, 0.7, false)); st.scale.set(0.03, 0.6, 0.03); st.position.y = -0.3; st.renderOrder = 28; g.add(st); }
      this.handleGroup.add(noPick(g));
      if (hd.line) { const t = tubeAlong(hd.line, 0.025, false, bmat(hd.color, 0.7, false), 27); if (t) this.handleGroup.add(t); }
    }
  }
  handleAt(mx, my) { for (const hd of this.handles) { const s = screenOf(this.ed, hd.pos); if (!s.behind && (s.x - mx) ** 2 + (s.y - my) ** 2 < 15 * 15) return hd; } return null; }
  knobAt(mx, my) {
    const sel = this.ed.selection; if (sel.size !== 1) return null; const id = [...sel][0]; const e = this.layer.entries.get(id); if (!e?.knob || e.still) return null;
    const s = screenOf(this.ed, e.knob); return !s.behind && (s.x - mx) ** 2 + (s.y - my) ** 2 < 13 * 13 ? e : null;
  }
  worldOnDrag(kind, ref) {
    const ed = this.ed;
    if (kind === 'plane') { const q = ed.planeHit(ref[1]); return q ? [q.x, ref[1], q.z] : null; }
    const n = new THREE.Vector3(); ed.camera.getWorldDirection(n); n.y = 0; if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...ref)); const v = new THREE.Vector3();
    return ed.raycaster.ray.intersectPlane(pl, v) ? [ref[0], v.y, ref[2]] : null;
  }
  // ---- drawing new motion for the selection (F2) / a free track (F5)
  startDrawFor(ids, firstClick) {
    const ed = this.ed; const parts = ids.map((id) => ed.store.get(id)).filter(Boolean);
    this.disposeWidget(); this.handles = []; this.renderHandles();
    const lead = parts[0]; const def = lead ? this.defOf(lead.type) : null;
    const free = !lead; this.mode = 'draw';
    this.widget = new PathWidget(ed, {
      label: free ? 'New track' : parts.length > 1 ? 'Path for ' + parts.length + ' parts (they will share it)' : 'Path for ' + (def?.label || 'part'),
      color: free || parts.length > 1 ? 0xffd23f : 0x3fd0ff, curve: 'smooth', minPoints: 2, allowClose: true, nodeOptions: false,
      snapOrigin: lead ? lead.pos : null, exclude: new Set(ids), place: lead && ACTOR_CATS.has(def?.category) ? 'surface' : free ? 'surface' : 'plane', hover: free ? 0.5 : 0,
      planeY: lead ? lead.pos[1] : ed.layerY,
      onFinish: (st) => { this.mode = 'idle'; this.finishDraw(ids, st); },
      onCancel: () => { this.mode = 'idle'; this.disposeWidget(); this.selSig = ''; this.toast('Path cancelled', '', 900); },
    });
    if (lead) this.widget.startDraw(lead.pos.slice()); else this.widget.startDraw(null);
    if (firstClick) this.widget.pointerDown(firstClick);
    ed.ui?.refreshStatus?.();
  }
  finishDraw(ids, st) {
    const ed = this.ed; this.disposeWidget(); ed.ui?.hoverTag?.(null);
    if (!ids.length) { // free-standing track
      const origin = st.pts[0]; const tdef = this.defOf(TRACK_TYPE); const props = ed.defaultProps ? ed.defaultProps(tdef) : {};
      const name = uniqueTrackName(this.level());
      Object.assign(props, { name, shape: 'custom', closed: !!st.closed, curve: st.curve, radius: st.radius, riders: 0, rider: '', mode: st.closed ? 'loop' : 'pingpong', $path: { pts: st.pts.map((q) => [r3(q[0] - origin[0]), r3(q[1] - origin[1]), r3(q[2] - origin[2])]), closed: !!st.closed, curve: st.curve } });
      const added = this.commit([], 'Draw track', [{ type: TRACK_TYPE, pos: origin.map(r3), rot: 0, yaw: 0, scale: [1, 1, 1], props }]);
      if (added[0]) { ed.setSelection([added[0].id]); this.toast('Track "' + name + '" drawn. Add riders in the Motion tab, or give parts a motion that rides it.', 'good', 2800); }
      return;
    }
    const lead = ed.store.get(ids[0]); if (!lead) return;
    const o = lead.pos; const rel = st.pts.map((q) => [r3(q[0] - o[0]), r3(q[1] - o[1]), r3(q[2] - o[2])]);
    const spec = { kind: 'path', pts: rel, closed: !!st.closed, curve: st.curve, speed: 3 }; if (st.radius !== undefined && st.curve === 'round') spec.radius = st.radius;
    const def = this.defOf(lead.type); if (ACTOR_CATS.has(def?.category)) spec.orient = 'follow';
    const prev = specOf(lead); if (prev) for (const k of ['startOn', 'channel', 'invert', 'carry', 'rigid', 'rail', 'delay']) if (prev[k] !== undefined) spec[k] = prev[k];
    this.commit([{ id: lead.id, props: legacyPatch(lead, spec) }], 'Draw path');
    if (ids.length > 1) this.share(lead.id, ids);
    else { clock.play(); this.toast('Path drawn: drag points to adjust, click the line to add one', 'good', 2000); }
    ed.setSelection(ids);
  }
  // ---- tool gestures
  pointerDown(e) {
    const ed = this.ed; const mx = e.clientX, my = e.clientY;
    if (this.mode === 'draw' && this.widget) { this.widget.pointerDown(e); return; }
    if (this.pick) {
      const hp = ed.hitPart(); const id = hp?.id || this.layer.routeAt(mx, my); const p = id ? ed.store.get(id) : null;
      if (p && specOf(p)) { const cb = this.pick; this.pick = null; try { cb(p); } catch (err) { console.warn(err); } } else this.toast('That part does not move: click a moving part (Esc to cancel)', 'info');
      ed.ui?.refreshStatus?.(); return;
    }
    const hd = this.handleAt(mx, my);
    if (hd) { this.g = { kind: 'handle', hd, x: mx, y: my, moved: false }; return; }
    const kn = this.knobAt(mx, my);
    if (kn) { this.g = { kind: 'phase', e: kn, x: mx, y: my, moved: false }; return; }
    if (this.widget && this.widget.pointerDown(e)) { this.g = { kind: 'widget' }; return; }
    const sel = ed.selectedParts();
    const hp = ed.hitPart(); const hpart = hp ? ed.store.get(hp.id) : null; const hdef = hpart ? this.defOf(hpart.type) : null;
    const groundHit = hpart && GROUND_CATS.has(hdef?.category) && !specOf(hpart) && !ed.selection.has(hpart.id);
    // a route of another mover
    const rid = !hpart || groundHit ? this.layer.routeAt(mx, my, new Set(this.bind?.kind === 'own' ? [this.bind.id] : [])) : null;
    if (rid) {
      const others = sel.filter((p) => p.id !== rid);
      if (sel.length >= 1 && others.length && !e.shiftKey && others.some((p) => !specOf(p) || specOf(p).track !== specOf(ed.store.get(rid))?.track)) { this.share(rid, others.map((p) => p.id)); return; }
      ed.setSelection([rid], e.shiftKey); return;
    }
    if (hpart && (!groundHit || e.shiftKey)) {
      if (e.shiftKey || e.ctrlKey || e.metaKey) { ed.toggleSelect(hpart.id); return; }
      if (!ed.selection.has(hpart.id)) { ed.setSelection([hpart.id]); if (!specOf(hpart)) this.g = { kind: 'maybeLine', x: mx, y: my, ids: [hpart.id], fresh: true }; return; }
    }
    // selection without motion: drag = back and forth, click = start a path
    const still = sel.filter((p) => !specOf(p));
    if (sel.length && still.length === sel.length) { this.g = { kind: 'maybeLine', x: mx, y: my, ids: sel.map((p) => p.id) }; return; }
    if (sel.length && (!hpart || groundHit)) { if (this.widget?.selected >= 0) { this.widget.select(-1); return; } ed.clearSelection(); return; }
    if (!sel.length && (!hpart || groundHit)) { this.startDrawFor([], e); return; }
  }
  pointerMove(e) {
    const ed = this.ed; const g = this.g;
    if (this.mode === 'draw' && this.widget) { this.widget.pointerMove(e); return; }
    if (!g) return;
    if (g.kind === 'widget') { this.widget?.pointerMove(e); return; }
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
    g.moved = true;
    if (g.kind === 'handle') { const w = this.worldOnDrag(g.hd.drag, g.hd.pos); if (w) { if (!e.shiftKey) { for (const k of [0, 2]) w[k] = ed.snapOn('xz'[k / 2 | 0]) ? Math.round(w[k] / (ed.gridSize / 2)) * (ed.gridSize / 2) : w[k]; if (g.hd.drag === 'vertical') w[1] = Math.round(w[1] / (HEIGHT_STEP / 2)) * (HEIGHT_STEP / 2); } g.w = w; g.hd.apply(w, false, e); } return; }
    if (g.kind === 'phase') {
      const en = g.e.en; const T = en.T; if (!(T > 0) || !Number.isFinite(T)) return; let best = 0, bd = Infinity; const o = en.out; const sc = {};
      const N = 240; for (let i = 0; i < N; i++) { en.E.pose((i / N) * T, o); screenOf(ed, o.pos, sc); if (sc.behind) continue; const d = (sc.x - e.clientX) ** 2 + (sc.y - e.clientY) ** 2; if (d < bd) { bd = d; best = i / N; } }
      const p = ed.store.get(g.e.id); const ph = r3(best - (en.sp.mode === 'once' || en.sp.mode === 'onSignal' ? 0 : 0));
      g.phase = ph; this.layer.override.set(p.id, { ...p, props: { ...p.props, $motion: { ...specOf(p), phase: ph } } }); this.layer.markFull(); return;
    }
    if (g.kind === 'maybeLine') { // rubber band from the first part to the cursor (back-and-forth preview)
      const lead = ed.store.get(g.ids[0]); if (!lead) return; const def = this.defOf(lead.type);
      let w = null; if (ACTOR_CATS.has(def?.category)) { const hp = ed.hitPart(true); if (hp && !g.ids.includes(hp.id)) w = [hp.hit.point.x, hp.hit.point.y, hp.hit.point.z]; }
      if (!w) { const q = ed.planeHit(lead.pos[1]); if (!q) return; w = [q.x, lead.pos[1], q.z]; }
      if (!e.shiftKey) { w[0] = lead.pos[0] + ed.snapV(w[0] - lead.pos[0], 'x'); w[2] = lead.pos[2] + ed.snapV(w[2] - lead.pos[2], 'z'); }
      const to = [r3(w[0] - lead.pos[0]), r3(w[1] - lead.pos[1]), r3(w[2] - lead.pos[2])]; g.to = to; g.kind = 'lineDrag';
    }
    if (g.kind === 'lineDrag') {
      const lead = ed.store.get(g.ids[0]); const def = this.defOf(lead.type);
      let w = null; if (ACTOR_CATS.has(def?.category)) { const hp = ed.hitPart(true); if (hp && !g.ids.includes(hp.id)) w = [hp.hit.point.x, hp.hit.point.y, hp.hit.point.z]; }
      if (!w) { const q = ed.planeHit(lead.pos[1]); if (!q) return; w = [q.x, lead.pos[1], q.z]; }
      if (!e.shiftKey) { w[0] = lead.pos[0] + ed.snapV(w[0] - lead.pos[0], 'x'); w[2] = lead.pos[2] + ed.snapV(w[2] - lead.pos[2], 'z'); }
      g.to = [r3(w[0] - lead.pos[0]), r3(w[1] - lead.pos[1]), r3(w[2] - lead.pos[2])];
      for (const id of g.ids) { const p = ed.store.get(id); if (p) this.layer.override.set(id, { ...p, props: { ...p.props, $motion: { kind: 'line', pts: [[0, 0, 0], g.to], speed: 3, pause: 0.5 } } }); }
      this.layer.highlight = new Set(g.ids); this.layer.markFull();
      ed.ui?.hoverTag?.(Math.hypot(...g.to).toFixed(1) + ' m', e.clientX, e.clientY);
    }
  }
  pointerUp(e) {
    const ed = this.ed; const g = this.g; this.g = null;
    if (this.mode === 'draw' && this.widget) { this.widget.pointerUp(e); return; }
    if (!g) return;
    if (g.kind === 'widget') { this.widget?.pointerUp(e); return; }
    if (g.kind === 'handle') { if (g.moved && g.w) g.hd.apply(g.w, true, e); else this.toast(g.hd.tip, 'info', 1400); return; }
    if (g.kind === 'phase') { if (g.moved && g.phase !== undefined) this.commitSpec([g.e.id], (cur) => ({ ...cur, phase: g.phase }), 'Set start point'); else this.toast('Drag the ring along the route to choose where it starts', 'info', 1600); return; }
    if (g.kind === 'lineDrag') {
      this.layer.highlight = new Set(); ed.ui?.hoverTag?.(null);
      if (!g.to || Math.hypot(...g.to) < 0.5) { this.layer.override.clear(); this.layer.markFull(); this.toast('Drag further to make it move', 'info'); return; }
      this.commitSpec(g.ids, (cur, p) => { const s = { kind: 'line', pts: [[0, 0, 0], g.to], speed: 3, pause: 0.5 }; if (ACTOR_CATS.has(this.defOf(p.type)?.category)) s.orient = 'follow'; if (cur) for (const k of ['startOn', 'channel', 'invert', 'carry', 'rigid', 'rail', 'delay']) if (cur[k] !== undefined) s[k] = cur[k]; return s; }, 'Back and forth');
      clock.play(); this.toast('Back and forth ' + Math.hypot(...g.to).toFixed(1) + ' m: drag the end point to adjust', 'good', 1800); return;
    }
    if (g.kind === 'maybeLine') { if (g.fresh) return; this.startDrawFor(g.ids, e); }
  }
  keyDown(e) {
    const c = e.code;
    if (this.pick && c === 'Escape') { this.pick = null; this.toast('Cancelled', '', 800); this.ed.ui?.refreshStatus?.(); return true; }
    if (this.widget && this.widget.keyDown(e)) { this.ed.ui?.refreshStatus?.(); return true; }
    if (c === 'Space' && !e.repeat) { clock.toggle(); return true; }
    if (c === 'Home') { clock.reset(); return true; }
    if ((c === 'Enter' || c === 'NumpadEnter') && this.ed.selection.size && [...this.ed.selection].every((id) => !specOf(this.ed.store.get(id)))) { this.startDrawFor([...this.ed.selection]); return true; }
    return false;
  }
  hover() {
    const ed = this.ed; const m = ed.mouse; let cur = null;
    if (this.mode === 'draw' && this.widget) { cur = this.widget.hover(); ed.scene3d.setHover(null); ed.canvas.style.cursor = cur || 'crosshair'; this.hoverTagDraw(); return; }
    const hd = this.handleAt(m.x, m.y); const hid = hd?.id || null; if (hid !== this.hoverHandle) { this.hoverHandle = hid; this.renderHandles(); }
    if (hd) { ed.scene3d.setHover(null); ed.canvas.style.cursor = 'grab'; ed.ui?.hoverTag?.(hd.tip, m.x, m.y); return; }
    if (this.knobAt(m.x, m.y)) { ed.scene3d.setHover(null); ed.canvas.style.cursor = 'grab'; ed.ui?.hoverTag?.('Start point: drag along the route', m.x, m.y); return; }
    if (this.widget) cur = this.widget.hover();
    if (cur) { ed.scene3d.setHover(null); ed.canvas.style.cursor = cur; ed.ui?.hoverTag?.(null); return; }
    const hp = ed.hitPart(); const p = hp ? ed.store.get(hp.id) : null; const def = p ? this.defOf(p.type) : null;
    const ground = p && GROUND_CATS.has(def?.category) && !specOf(p);
    const rid = !p || ground ? this.layer.routeAt(m.x, m.y) : null;
    const hl = rid ? new Set([rid]) : new Set(); if ([...hl].join() !== [...this.layer.highlight].join() && !this.g) this.layer.highlight = hl;
    if (rid) { const rp = ed.store.get(rid); ed.scene3d.setHover(rp, 0x7ff3ff); ed.canvas.style.cursor = 'pointer'; const others = ed.selection.size && [...ed.selection].some((id) => id !== rid); ed.ui?.hoverTag?.(others ? 'Click: ride this route too (shared, evenly spread)' : 'Route of ' + (this.defOf(rp?.type)?.label || 'a mover'), m.x, m.y); return; }
    if (p && !ground && !ed.selection.has(p.id)) { ed.scene3d.setHover(p, specOf(p) ? 0x7ff3ff : 0xffffff); ed.canvas.style.cursor = 'pointer'; ed.ui?.hoverTag?.((specOf(p) ? 'Moves · ' : '') + (def?.label || p.type), m.x, m.y); return; }
    ed.scene3d.setHover(null); ed.ui?.hoverTag?.(null);
    const sel = ed.selectedParts(); ed.canvas.style.cursor = sel.length && sel.every((q) => !specOf(q)) ? 'crosshair' : 'default';
  }
  hoverTagDraw() { const w = this.widget; if (!w?.drawing || !w.cursor) { this.ed.ui?.hoverTag?.(null); return; } const s = w.state.pts; const last = s[s.length - 1]; if (!last) return; const d = Math.hypot(w.cursor[0] - last[0], w.cursor[2] - last[2]); const dy = w.cursor[1] - last[1]; this.ed.ui?.hoverTag?.(d.toFixed(1) + ' m' + (Math.abs(dy) > 0.01 ? (dy > 0 ? ' · +' : ' · ') + dy.toFixed(1) + ' m up' : ''), this.ed.mouse.x, this.ed.mouse.y); }
  hint() {
    const k = (s) => kbdHtml(s); const ed = this.ed; const sel = ed.selectedParts(); const S = '<span class="tb-hint-sep">·</span>';
    if (this.pick) return '<b>Sync:</b> click another moving part to copy its lap time ' + S + ' ' + k('Esc') + ' cancel';
    if (this.mode === 'draw') return '<b>Click</b> to add points ' + S + ' ' + k('Enter') + ' or double-click to finish ' + S + ' click the first point to loop ' + S + ' ' + k('Ctrl') + ' sticks to surfaces ' + S + ' ' + k('Backspace') + ' undo point';
    if (!sel.length) return '<b>Click a part</b> to give it motion ' + S + ' click the ground to draw a shared track ' + S + ' ' + k('Space') + ' preview';
    if (sel.every((p) => !specOf(p))) return '<b>Drag</b> to where it should go (back and forth) ' + S + ' <b>click</b> points to draw a path ' + S + ' or pick a preset in the Motion tab';
    if (this.widget) return '<b>Drag</b> points (' + k('Shift') + ' height) ' + S + ' click the line to add ' + S + ' ' + k('Del') + ' remove ' + S + ' double-click: sharp corner ' + S + ' ' + k('R') + ' reverse ' + S + ' ring = start point';
    if (this.handles.length) return '<b>Drag the handles</b> to shape the motion ' + S + ' ring = start point ' + S + ' ' + k('Space') + ' preview';
    return 'Settings in the Motion tab ' + S + ' ' + k('Space') + ' preview';
  }
  frame(dt) {
    const ed = this.ed;
    if (this.active && !this.g && this.mode !== 'draw' && !this.widget?.drag) { const sig = this.selectionSig(); if (sig !== this.selSig) this.rebind(); }
    else if (!this.active && (this.widget || this.handles.length)) { this.disposeWidget(); this.handles = []; this.renderHandles(); this.layer.hideRoute.clear(); this.mode = 'idle'; this.trackSelected = ''; }
    this.layer.frame(dt);
    this.handleGroup.visible = ed.active;
    this.widget?.update(dt);
  }
  activate() { this.selSig = ''; this.mode = 'idle'; try { this.ed.ui?.openPanel?.('motion'); } catch (e) { /* ignore */ } }
  deactivate() {
    if (this.mode === 'draw') this.widget?.cancelDraw(); this.mode = 'idle'; this.pick = null; this.g = null;
    this.disposeWidget(); this.handles = []; this.renderHandles(); this.layer.hideRoute.clear(); this.layer.highlight = new Set(); this.layer.override.clear(); this.layer.markFull();
    if (!this.ed.ui?.panelOpen?.('motion')) clock.reset();
    this.ed.ui?.hoverTag?.(null);
  }
}

// ================================================================== registration
registerTool({
  id: 'motion', label: 'Motion', icon: 'move', key: 'M', color: '#16a99c', order: 10,
  tip: 'Motion: make anything move (drag = back and forth, click points = path)',
  activate: (ed) => motionEditor(ed).activate(),
  deactivate: (ed) => motionEditor(ed).deactivate(),
  hint: (ed) => motionEditor(ed).hint(),
  onPointerDown: (e, ed) => motionEditor(ed).pointerDown(e),
  onPointerMove: (e, ed) => motionEditor(ed).pointerMove(e),
  onPointerUp: (e, ed) => motionEditor(ed).pointerUp(e),
  onHover: (ed) => motionEditor(ed).hover(),
  onKey: (e, ed) => motionEditor(ed).keyDown(e),
});
// the layer (routes + preview) runs whenever the editor exists, not only while the tool is on: the Editor constructor calls motionEditor(ed)
export { KINDS };
import '../panels/motionPanel.js';
