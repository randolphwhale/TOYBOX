// Death Zones: the boundary of a level. Crossing it is a fall: the hero dies and comes back at the last checkpoint.
//
// Level data (level.settings; every area has its own settings, so every area has its own zones):
//   killY: -30                      the bottom face's fixed height. The only field old levels have; it keeps its meaning.
//   deathZones: {                   absent = just the bottom face at killY
//     faces: {
//       bottom: { on: false } | { mode: 'auto', gap: 15 }     on by default; its fixed height is always killY
//       top | left | right | back | front: { on: true, mode: 'fixed', at: 40 } | { on: true, mode: 'auto', gap: 20 }
//     },
//     fall: { on: true, max: 25 }   falling further than max metres, along whichever way gravity pulls, is a fall too
//   }
// 'auto' faces sit `gap` metres beyond the outermost piece on their side. Pieces are measured where they are placed, along with
// the whole route of anything that moves, so the answer is the same in the editor and in play and never shifts mid-level.
//
// Pure part (editor + tests): FACES, readZones, zonesPatch, levelBounds, resolveZones, faceAt, zoneSummary.
// Play part: DeathZones, one per World (world.deathZones). It asks gravity for one thing only: which way is up for this actor
// (upOf, below), so a reworked gravity system has a single line to answer.
import { Vector3 } from 'three';
import { makeEvaluator, normalizeMotion, legacyMotion } from '../motion/Mover.js';
import { bendOf } from '../motion/Band.js';
import { TRACK_TYPE, trackName, trackPathOf } from '../motion/tracks.js';

export const FACES = [
  { id: 'bottom', label: 'Bottom', axis: 1, sign: -1, outer: 'lowest' },
  { id: 'top', label: 'Top', axis: 1, sign: 1, outer: 'highest' },
  { id: 'left', label: 'Left', axis: 0, sign: -1, outer: 'leftmost' },
  { id: 'right', label: 'Right', axis: 0, sign: 1, outer: 'rightmost' },
  { id: 'back', label: 'Back', axis: 2, sign: -1, outer: 'furthest back' },
  { id: 'front', label: 'Front', axis: 2, sign: 1, outer: 'furthest forward' },
];
export const FACE = Object.fromEntries(FACES.map((f) => [f.id, f]));
export const DEFAULT_FLOOR = -30, DEFAULT_GAP = 15, DEFAULT_FALL = 25, LIMIT = 10000;
// with the bottom off, anything this far past the last piece is lost for good and comes back anyway
export const LOST = 300;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d) => (v === null || v === '' || !Number.isFinite(+v) ? d : +v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ settings <-> zones
// -> { faces: { id: { on, mode, at, gap } }, fall: { on, max } } with every field filled in
export function readZones(settings) {
  const raw = isObj(settings?.deathZones) ? settings.deathZones : {}; const faces = {};
  for (const f of FACES) {
    const r = isObj(raw.faces?.[f.id]) ? raw.faces[f.id] : {}, bottom = f.id === 'bottom';
    faces[f.id] = {
      on: bottom ? r.on !== false : r.on === true,
      mode: r.mode === 'auto' ? 'auto' : 'fixed',
      at: bottom ? num(settings?.killY, DEFAULT_FLOOR) : clamp(num(r.at, f.sign * 40), -LIMIT, LIMIT),
      gap: clamp(num(r.gap, DEFAULT_GAP), 0, LIMIT),
    };
  }
  const fall = isObj(raw.fall) ? raw.fall : {};
  return { faces, fall: { on: fall.on === true, max: clamp(num(fall.max, DEFAULT_FALL), 1, LIMIT) } };
}
// zones -> the settings patch that stores them. Whatever is at its default is left out, so a level that only moves its floor
// looks exactly like one made before Death Zones. A face that is switched off keeps its place for when it comes back on.
export function zonesPatch(z) {
  const faces = {};
  for (const f of FACES) {
    const s = z.faces[f.id], bottom = f.id === 'bottom', o = {};
    if (s.on !== bottom) o.on = s.on;
    if (s.mode === 'auto') o.mode = 'auto';
    if (s.gap !== DEFAULT_GAP) o.gap = s.gap;
    if (!bottom && s.at !== f.sign * 40) o.at = s.at;
    if (Object.keys(o).length) faces[f.id] = o;
  }
  const out = {};
  if (Object.keys(faces).length) out.faces = faces;
  if (z.fall.on || z.fall.max !== DEFAULT_FALL) out.fall = { on: z.fall.on, max: z.fall.max };
  return { killY: z.faces.bottom.at, deathZones: Object.keys(out).length ? out : undefined };
}

// ------------------------------------------------------------------ how far the pieces reach
// Zones, camera shots, tracks and logic are maker tools, not pieces a player sees: they do not push a face outward.
const REGION = /(^|_)(volume|zone|territory|region|area_trigger|current|formation)($|_)/;
const TOOLS = new Set([TRACK_TYPE, 'gravity_field', 'gravity_shape', 'camera_mark', 'cam_curtain', 'home_room', 'home_plot', 'sky_controller']);
export const countsAsPiece = (type, def) => !!type && !TOOLS.has(type) && !REGION.test(type) && def?.category !== 'logic';

const LEGACY_MOVERS = new Set(['moving_platform', 'elevator', 'signal_platform']);
// -> { points: [[x, y, z]], turns } : where a moving part's origin goes (world space); null when it stays put
function route(part, level, tracks, yaw) {
  const own = part.props?.$motion; let raw = isObj(own) ? own : null;
  if (!raw && LEGACY_MOVERS.has(part.type)) raw = legacyMotion(part);
  if (!raw) return null;
  const track = (name) => {
    const key = String(name ?? '').trim(); if (!key) return null;
    if (!tracks.has(key)) { const t = level.parts.find((p) => p?.type === TRACK_TYPE && trackName(p) === key); tracks.set(key, t ? trackPathOf(t) : null); }
    return tracks.get(key);
  };
  if (raw.track) { const path = track(raw.track); return path ? { points: path.sample(0.5), turns: false } : null; }
  const sp = normalizeMotion(raw), E = makeEvaluator(sp, { pos: [...part.pos], yaw }, { track, bend: bendOf(part, level.parts) });
  const o = { pos: [0, 0, 0], yawD: 0, tilt: null, tan: null, s: 0, dir: 0, curv: 0 };
  if (!(E.T > 0) || !Number.isFinite(E.T)) {
    const at = E.world ? [0, 0, 0] : part.pos;
    return E.path ? { points: E.path.sample(0.5).map((q) => [q[0] + at[0], q[1] + at[1], q[2] + at[2]]), turns: false } : null;
  }
  const points = []; let turns = false;
  for (let i = 0; i <= 96; i++) { E.pose((i / 96) * E.T, o); points.push([...o.pos]); if (o.tilt || Math.abs(o.yawD) > 1e-3 || (o.tan && (sp.orient === 'follow' || sp.orient === 'bank'))) turns = true; }
  return { points, turns };
}
// Box of one placed part: { min: [x, y, z], max: [x, y, z] }
export function partBounds(part, def, level = { parts: [] }, tracks = new Map()) {
  let size = def?.size;
  if (def?.sizeFor) { try { const s = def.sizeFor(part); if (Array.isArray(s) && s.length === 3 && s.every((v) => v > 0)) size = s; } catch (e) { /* keep the plain size */ } }
  size = Array.isArray(size) ? size : [1, 1, 1];
  const sc = part.scale || [1, 1, 1], w = Math.abs(size[0] * sc[0]), h = Math.abs(size[1] * sc[1]), d = Math.abs(size[2] * sc[2]);
  const yaw = ((part.rot || 0) * Math.PI) / 2 + ((part.yaw || 0) * Math.PI) / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  let base = [0, 0, 0];
  if (def?.baseFor) { const [x, y, z] = def.baseFor(part); base = [x * sc[0] * c + z * sc[2] * s, y * sc[1], -x * sc[0] * s + z * sc[2] * c]; }
  let hx = (Math.abs(c) * w + Math.abs(s) * d) / 2, hz = (Math.abs(s) * w + Math.abs(c) * d) / 2, y0 = base[1], y1 = base[1] + h;
  let points = [part.pos];
  let r = null; try { r = route(part, level, tracks, yaw); } catch (e) { r = null; }
  if (r?.points.length) {
    points = r.points;
    if (r.turns) { const R = Math.hypot(w, h, d) / 2, m = base[1] + h / 2; hx = hz = R; y0 = m - R; y1 = m + R; } // any way round
  }
  // ziplines and rails run from their post to an end of their own, as far away as the maker likes
  const end = def?.props?.offset?.type === 'vec3' && !LEGACY_MOVERS.has(part.type) ? part.props?.offset || def.props.offset.default : null;
  if (Array.isArray(end) && end.length === 3 && end.every(Number.isFinite)) points = points.flatMap((p) => [p, [p[0] + end[0] * c + end[2] * s, p[1] + end[1], p[2] - end[0] * s + end[2] * c]]);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    const lo = [p[0] + base[0] - hx, p[1] + y0, p[2] + base[2] - hz], hi = [p[0] + base[0] + hx, p[1] + y1, p[2] + base[2] + hz];
    for (let i = 0; i < 3; i++) { if (lo[i] < min[i]) min[i] = lo[i]; if (hi[i] > max[i]) max[i] = hi[i]; }
  }
  return { min, max };
}
// Box of the whole level, and which piece sticks out furthest on each side. null when there is nothing to measure.
export function levelBounds(level, getDef) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], outer = {}, tracks = new Map(); let any = false;
  for (const p of level?.parts || []) {
    const def = p && getDef(p.type);
    if (!def || !countsAsPiece(p.type, def)) continue;
    const b = partBounds(p, def, level, tracks); if (![...b.min, ...b.max].every(Number.isFinite)) continue;
    any = true;
    for (const f of FACES) {
      const side = f.sign < 0 ? b.min : b.max, all = f.sign < 0 ? min : max;
      if (f.sign * side[f.axis] > f.sign * all[f.axis]) { all[f.axis] = side[f.axis]; outer[f.id] = p.id; }
    }
  }
  return any ? { min, max, outer } : null;
}

// ------------------------------------------------------------------ where the faces are
const NOTHING = { min: [0, 0, 0], max: [0, 0, 0], outer: {} };
export function faceAt(face, s, bounds) {
  if (s.mode !== 'auto') return s.at;
  return (face.sign < 0 ? bounds || NOTHING : bounds || NOTHING)[face.sign < 0 ? 'min' : 'max'][face.axis] + face.sign * s.gap;
}
// -> { id: coordinate } for the faces that are on
export function resolveZones(z, bounds) {
  const out = {};
  for (const f of FACES) if (z.faces[f.id].on) out[f.id] = faceAt(f, z.faces[f.id], bounds);
  return out;
}
export const needsBounds = (z) => !z.faces.bottom.on || FACES.some((f) => z.faces[f.id].on && z.faces[f.id].mode === 'auto');

const metres = (v) => (Math.round(v * 10) / 10).toString().replace('-', '−') + ' m';
export function zoneSummary(z, planes) {
  const on = FACES.filter((f) => z.faces[f.id].on); const words = [];
  if (z.faces.bottom.on) words.push('bottom at ' + metres(planes.bottom));
  const rest = on.filter((f) => f.id !== 'bottom');
  if (rest.length > 2) words.push(rest.length + (z.faces.bottom.on ? ' more sides' : ' sides'));
  else for (const f of rest) words.push(f.label.toLowerCase() + ' at ' + metres(planes[f.id]));
  if (z.fall.on) words.push('falls over ' + metres(z.fall.max));
  const s = words.join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : 'None: the hero can fall forever';
}

// ------------------------------------------------------------------ play
const Y = new Vector3(0, 1, 0), _p = new Vector3(), _up = new Vector3(), _d = new Vector3();
const STRIDE = 6;      // metres in one tick: more is a teleport, not a fall
const DRIFT = 4;       // m/s: a glide, a parachute or a hover comes down slower than this
const DRIFT_TIME = 0.8; // ...for this long before it stops counting as falling
const RISE = 1;        // m/s: going up this fast (a bounce, an air jump, a launch) makes the next way down a new fall
// Held by a surface, by water or by something that flies: coming down like this is a choice, not a fall
const CARRIED = new Set(['swim', 'wallslide', 'wallcrawl', 'ceilwalk', 'poster', 'burrow', 'bubble', 'swing', 'hover', 'kite', 'plane', 'rocket']);
const HOST_FLIES = new Set(['fly', 'swim', 'rope', 'fixed']);

export class DeathZones {
  constructor(world) { this.w = world; this.drop = 0; this.slow = 0; this.last = new Vector3(); this.up = new Vector3(0, 1, 0); this.fresh = true; this.landed = false; }
  // settings are read again only when they change, so this is cheap to ask every substep
  _sync() {
    const s = this.w.level.settings || {};
    if (this.zones && this._k === s.killY && this._z === s.deathZones) return;
    this._k = s.killY; this._z = s.deathZones;
    this.zones = readZones(s);
    this.bounds = needsBounds(this.zones) ? levelBounds(this.w.level, (t) => this.w.deps.registry.getDef(t)) || NOTHING : null;
    this.planes = resolveZones(this.zones, this.bounds);
    this.walls = FACES.filter((f) => f.id !== 'bottom' && f.id in this.planes);
    this._floor = this.planes.bottom ?? this.bounds.min[1] - LOST;
  }
  // Always a real height: with the bottom off it lies far below the level, so whatever drops out still gets cleaned up.
  get floor() { this._sync(); return this._floor; }
  // The face a world position is past (undefined inside). `slack` metres past a side or the top still count as inside.
  wallPast(pos, slack = 0) {
    this._sync();
    for (const f of this.walls) { const v = f.axis === 0 ? pos.x : f.axis === 1 ? pos.y : pos.z; if (f.sign * (v - this.planes[f.id]) > slack) return f.id; }
    return undefined;
  }
  // An actor's own code can run in its gravity frame, where its position is turned. Always compare in the world.
  worldPos(pos) { const f = this.w.gravity?.inFrame; return f ? _p.copy(pos).applyQuaternion(f.q) : pos; }
  upOf(e) { const q = e.gravityFrame?.q; return q ? _up.copy(Y).applyQuaternion(q) : _up.copy(Y); }
  // Did this enemy leave the level? Bosses may leap over a side or the top and come back.
  enemyOut(e) {
    const pos = this.worldPos(e.pos);
    if (pos.y < this.floor) return true;
    if (!(e.isBoss || e.boss || e.def?.boss) && this.wallPast(pos)) return true;
    // Upside down there is no floor to land in: let go once it is well clear of every piece.
    if (e.gravityFrame && !e.body?.grounded) {
      const b = this.reach ??= this.bounds || levelBounds(this.w.level, (t) => this.w.deps.registry.getDef(t)) || NOTHING;
      return pos.y > b.max[1] + 60 || pos.x < b.min[0] - 60 || pos.x > b.max[0] + 60 || pos.z < b.min[2] - 60 || pos.z > b.max[2] + 60;
    }
    return false;
  }
  // Which way back in for a flier within `near` metres of a side or the top (null when there is room)
  inward(pos, near) {
    this._sync(); let any = false; _d.set(0, 0, 0);
    for (const f of this.walls) { const k = f.axis === 0 ? 'x' : f.axis === 1 ? 'y' : 'z'; if (f.sign * (pos[k] - this.planes[f.id]) > -near) { _d[k] -= f.sign; any = true; } }
    return any ? _d.normalize() : null;
  }
  _lost(pos) {
    if (this.planes.bottom !== undefined) return false;
    const b = this.bounds;
    return pos.x < b.min[0] - LOST || pos.x > b.max[0] + LOST || pos.y < b.min[1] - LOST || pos.y > b.max[1] + LOST || pos.z < b.min[2] - LOST || pos.z > b.max[2] + LOST;
  }
  _supported(p) {
    if (this.w.pipes?.ride) return true;
    const borrow = this.w.borrow, host = borrow?.host, ride = p.mounted || host;
    if (!ride) return p.grounded || p.held || p.climb || p.onHandhold || CARRIED.has(p.state);
    if (ride === host && (HOST_FLIES.has(borrow.jump) || borrow.climbing)) return true;
    // rails, ziplines and ropes carry the hero and have no body of their own; a craft is flying, not falling
    if (ride.isCraft || ride.flies || ride.hang || !ride.body) return true;
    return ride.kb ? !ride.kb.airborne : !!(ride.body.grounded || ride.wet || ride.onWater || ride.body.water);
  }
  // How far the hero has come down since the top of this fall, along the pull they are in
  _fallen(p, h) {
    const up = this.upOf(p), step = _d.copy(p.pos).sub(this.last);
    const turned = up.dot(this.up) < 0.86; // gravity flipped: that is the start of a new fall
    const jumped = step.lengthSq() > STRIDE * STRIDE;
    this.last.copy(p.pos); this.up.copy(up);
    // a Start or checkpoint high in the air must not kill forever: the first way down after a spawn is free
    if (p._sinceSpawn && p._sinceSpawn !== this.spawn) { this.spawn = p._sinceSpawn; this.landed = false; }
    const held = this._supported(p); if (held) this.landed = true;
    if (this.fresh || turned || jumped || held || !this.landed) { this.fresh = false; this.drop = 0; this.slow = 0; return 0; }
    const down = -step.dot(up);
    this.drop = down < -RISE * h ? 0 : Math.max(0, this.drop + down);
    this.slow = down > 0 && down < DRIFT * h ? this.slow + h : 0;
    if (this.slow > DRIFT_TIME) this.drop = 0;
    return this.drop;
  }
  // -> why the hero should fall to their death this substep: a face id, 'drop', 'lost', or null
  check(p, h) {
    this._sync();
    const fallen = this.zones.fall.on ? this._fallen(p, h) : 0;
    if (p.pos.y < this._floor) return 'bottom';
    if (this.walls.length) {
      const wall = this.wallPast(_p.copy(p.pos).addScaledVector(this.upOf(p), (p.height || 1.6) / 2));
      if (wall) return wall;
    }
    if (this.zones.fall.on && fallen > this.zones.fall.max) return 'drop';
    return this._lost(p.pos) ? 'lost' : null;
  }
  // one substep, after everything has moved
  step(p, h) {
    if (p.dead) { this.fresh = true; return; }
    const why = this.check(p, h); if (!why) return;
    p.fallSpeed = -p.vel.dot(this.upOf(p)); // the fall goes on in the death pose (PlayerModel 'dead'), it does not freeze in mid-air
    p.fallCause = why; p.kill?.('fall'); this.fresh = true;
  }
}
