// Wave 3 W3-02: the kart TRACK service (kart.md sections 1, 2, 8). Bakes every track piece (`kt_*` ribbon parts from
// src/parts/kit_kart_track.js) and every drawn terrain_ribbon whose profile is road / track / bridge / halfpipe / tube / slide into
// world-space SEGMENTS, links them end to start (splits, merges, crossings, closed loops), and answers the surface-space queries the
// kart physics and the race / AI layer (W3-03) need.
//
// API (W3-03 imports this through src/kits/kart/index.js; everything is plain data, three.js-free):
//   trackFor(ctx) -> Track            one per World (lazy; baked on first use after the level's entities exist; rebakes on demand)
//   createTrack(ctx, {entities?}) -> Track   (tests: bake from any entity list {part, pos, yaw, def})
//   Track:
//     segs[]                           WSeg {id, P,T,U,L (world [x,y,z] arrays), W, S, n, len, flags, surf, kg, kn, prof, xp(i), edgeL, edgeR,
//                                      vergeL, vergeR, next[], prev[], closed, owner (entity), partType, role, name, minSpeed, skimSpeed, current,
//                                      gateBit, aiSpeed, D (route distance per sample)}
//     ensure() / rebuild() / dirty()   bake now / force a rebake (editor changes) / mark stale
//     frame(segId, s, out?) -> {P,T,U,L,W,kg,kn,flags,surf,i,t}   interpolated frame at arc length s
//     surfacePoint(segId, s, u, h=0, out?) -> {pos, n, eU, T, l, y, dl, dy, k}   world point on the surface (cross-section aware)
//     surfaceAt(segId, s, u) -> surface index (SURFACES; patches and edges included; -1 = off the road)
//     locate(pos, {maxH=3, minH=-1.5, near?:{seg,s}, exclude?, fwd?:[x,y,z], prefer?:Set<seg>}) -> {seg, s, u, h, i} | null   nearest surface
//                                      point above / below pos; fwd / prefer break ties between roads that cross at the same height
//     overlaps() -> [{a, b, dy, kind}]  road surfaces that clash (footprints overlap with < OVERLAP_CLEAR m headroom); findOverlaps(segs)
//     transition(segId, end:'end'|'start', pos, ent?) -> {seg, s} | null   the segment that continues past an end (gates respected)
//     length, closed, route[{seg, d0}], startD    the main route (grid piece first, 'main' branches), its length and the start line distance
//     progress(segId, s) -> d          route distance of any point (branches / shortcuts are mapped onto the route)
//     routePoint(d, u=0) -> {pos, T, U, L, W, seg, s, kg}       point on the main route (AI lines, minimap, ghosts)
//     sampleRoute(step=2) -> [{d, pos, T, U, L, W, kg, seg, s, aiSpeed, flags}]
//     respawnNear(d, {u}) -> {seg, s, u}   a safe spot at / behind route distance d (no loops, gaps, water or skim strips)
//     gridSlots(n) -> [{pos, yaw, seg, s, u}]   starting boxes (Start Grid piece: kt_grid, else any piece isGridPiece() accepts, W4K;
//                                                 else behind the start line)
//     zones[], zonesNear(pos, r) -> [Zone]       prop pieces with kartZone + piece zones (lifts) (world pose read from their entity each query)
//     inTrackWater(pos) -> bool                   inside an underwater piece's water volume
//     aiHints -> [{d, lane, speed, shortcut}]    from AI Hint markers
//     sectors -> [{d, index}]                    from Sector Gates (ordered)
//     onLap(n)                                   tell switch junctions a new lap began (lap-switched branches)
//                                                (the race does not call it: a gated piece's owner answers gateBlocked(bit, ent) per kart,
//                                                 ent = the kart entity, so it can read race.lapOf(ent) itself; fold's page turn does)
//     stats() -> {segs, samples, links, length, closed}
//     gap links: an open end facing a free start within 60 m (cliff drops, gap jumps, lifts) gets seg.gapNext / gapPrev; the route
//                follows them (jump distance counted), locate() never lands past an open end
//   W3-03 race adapter (race/track.js shape) on every Track:
//     sampleAt(d) -> {pos, T, N, B, halfWidth, flags}   nearest(pos) -> {s, u, dist}   startS (= startD)
//   install(ctx, world, kit?) -> {service, trackFor, createTrack, getTrack() (null while the level has no track), tracks(), track}
//     called once by src/kits/kart/index.js (W3-03); the default export carries the same functions
import {
  SURFACES, SURF, FLAG, xsParams, xsAt, easeAt, pieceGeom, isTrackPiece, isGridPiece, kartZoneOf, DECK_Y,
} from '../../../parts/kit_kart_track.js';
import { ribbonSpec, RIBBON_PROFILES } from '../../../terrain/ribbon.js';
import { pointOn } from '../../../terrain/road.js';
import { ROAD, layAll } from '../../../terrain/roads.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const CELL = 6;
const TRACK_PROFILES = new Set(['road', 'track', 'bridge', 'halfpipe', 'tube', 'slide']);
export const TRACK_CELL = CELL;

// terrain_ribbon presets (same shapes as src/parts/terrain_parts.js presetPts: kept in step by hand, they are tiny)
function presetPts(name, L) {
  const y = 0.6;
  switch (name) {
    case 'straight': return { pts: [[0, y, -L / 2], [0, y, L / 2]] };
    case 'arc': { const R = L / 2; return { pts: Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [-R / 2 + R - R * Math.cos(a), y, -R / 2 + R * Math.sin(a)]; }) }; }
    case 'hill': return { pts: [[0, y, -L / 2], [0, y, -L / 4], [0, y + L * 0.14, 0], [0, y, L / 4], [0, y, L / 2]] };
    case 'circuit': return { pts: Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * L * 0.5, y, Math.sin(a) * L * 0.32]; }), closed: true };
    case 'figure8': return { pts: Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return [Math.sin(t) * L * 0.5, y + 2.75 * (1 - Math.cos(t)), Math.sin(t) * Math.cos(t) * L * 0.55]; }), closed: true };
    case 'helix': { const R = L / 4; return { pts: Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 4; return [Math.cos(a) * R, y + (i / 16) * L * 0.3, Math.sin(a) * R]; }) }; }
    case 's_bend': default: return { pts: [[0, y, -L / 2], [-L / 7, y, -L / 6], [L / 7, y + L * 0.035, L / 6], [0, y + L * 0.07, L / 2]] };
  }
}
// a drawn ribbon -> local Seg in the same shape as pieceGeom segs
function ribbonSeg(part) {
  const pr = part.props || {}; const profile = RIBBON_PROFILES.includes(pr.profile) ? pr.profile : 'road';
  if (!TRACK_PROFILES.has(profile)) return null;
  const L = clamp(+pr.length || 32, 4, 1024); const preset = pr.preset ?? (Array.isArray(pr.pts) ? 'custom' : 's_bend');
  const pp = preset === 'custom' && Array.isArray(pr.pts) ? { pts: pr.pts, closed: !!pr.closed } : presetPts(preset, L);
  const spec = ribbonSpec({ ...pr, profile, pts: pp.pts, closed: pp.closed }, { maxSamples: 1600, spacing: 0.75 });
  const { P, S, n, length } = spec.path; const { R, U, W } = spec.frames;
  const T = spec.path.T.map((t) => [...t]);
  const kg = new Float32Array(n), kn = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); const ds = S[b] - S[a]; if (ds < 1e-6) continue; const dT = mul(sub(T[b], T[a]), 1 / ds); kg[i] = dot(dT, R[i]); kn[i] = dot(dT, U[i]); }
  const flags = new Uint16Array(n), surf = new Uint8Array(n).fill(profile === 'slide' ? SURF.ice : SURF.tarmac);
  const prof = profile === 'tube' ? { kind: 'tube' } : profile === 'halfpipe' || profile === 'slide' ? { kind: 'halfpipe', r: Math.min(spec.height, (spec.width / 2) * 0.8) } : { kind: 'flat' };
  for (let i = 0; i < n; i++) if (U[i][1] < 0.57 || prof.kind !== 'flat') flags[i] |= FLAG.STICK | FLAG.NORESPAWN;
  const edge = profile === 'bridge' ? 'rail' : profile === 'track' ? 'kerb' : 'open';
  return { P: P.map((p) => [...p]), T, U: U.map((u) => [...u]), L: R.map((r) => [...r]), W: W.map((w) => (profile === 'bridge' ? w : w)), S: [...S], n, len: length, flags, surf, kg, kn, prof,
    edgeL: edge, edgeR: edge, vergeL: 2, vergeR: 2, name: 'ribbon', role: 'main', closed: !!pp.closed, minSpeed: 9, skimSpeed: 0, current: 0, gateBit: -1, aiSpeed: 1, wallH: 1 };
}

// A Road that runs free (parts/road.js) -> a segment in world metres, with its line, so that the surface a kart feels is the one that is drawn:
// junctions and all. A carpet is none: there a kart drives on the land itself, and World._roads.kindAt says what it is covered with
function roadSeg(line, e, part) {
  const A = line.at, n = A.length, kg = new Float32Array(n), kn = new Float32Array(n), flags = new Uint16Array(n), rail = part.props?.rails === true;
  A.forEach((q, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), ds = A[b].s - A[a].s; if (ds > 1e-3) { const d = mul(sub(A[b].t, A[a].t), 1 / ds); kg[i] = dot(d, q.l); kn[i] = dot(d, q.u); } if (q.u[1] < 0.57) flags[i] |= FLAG.STICK | FLAG.NORESPAWN; if (q.empty) flags[i] |= FLAG.NORESPAWN; });
  // Where it stands on end, and a little before and after, a road holds the kart that drives on it: at any speed, standing still and backwards
  const HOLD = 8, steep = A.filter((q) => q.u[1] < 0.62).map((q) => q.s), hold = new Float32Array(n); if (steep.length) A.forEach((q, i) => { let d = Infinity; for (const s of steep) { let x = Math.abs(s - q.s); if (line.closed) x = Math.min(x, line.long - x); if (x < d) d = x; } const x = clamp(1 - (d - 2) / HOLD, 0, 1); hold[i] = x * x * (3 - 2 * x); });
  const seg = { hold: steep.length ? hold : null, P: A.map((q) => q.p), T: A.map((q) => q.t), U: A.map((q) => q.u), L: A.map((q) => q.l), W: A.map((q) => q.h * 2), S: A.map((q) => q.s), n, len: line.long, flags, surf: new Uint8Array(n).fill(SURF[line.look] ?? 0), kg, kn, prof: { kind: 'flat' }, edgeL: rail ? 'rail' : 'open', edgeR: rail ? 'rail' : 'open', vergeL: 0, vergeR: 0,
    name: part.props?.name || 'road', role: 'main', closed: line.closed, minSpeed: 9, skimSpeed: 0, current: 0, gateBit: -1, aiSpeed: 1, wallH: 1, road: line, owner: e, part, partType: part.type, k: 0, scale: 1, next: [], prev: [], patches: [], gapNext: [], moving: false, _xp: null };
  seg.local = seg; seg.pose = [e.pos?.x ?? 0, e.pos?.y ?? 0, e.pos?.z ?? 0, e.yaw ?? 0]; return seg;
}

// ------------------------------------------------------------------ Track
export class Track {
  constructor(ctx, o = {}) { this.ctx = ctx; this.o = o; this.segs = []; this.zones = []; this._dirty = true; this.version = 0; this.route = []; this.length = 0; this.closed = false; this.startD = 0; this.aiHints = []; this.sectors = []; this._lap = 0; }
  dirty() { this._dirty = true; }
  _net() { return (this.ctx?.worldRef || this.ctx?.world?.worldRef)?._roads || null; }
  ensure() { const v = this._net()?.version ?? 0; if (this._dirty || v !== (this._laid ?? v)) this.rebuild(); this._laid = v; this._refreshMoving(); return this; }
  _entities() {
    if (this.o.entities) return this.o.entities;
    const w = this.ctx?.worldRef || this.ctx?.world?.worldRef; const list = w?.entities || this.ctx?.entities || [];
    return list;
  }
  rebuild() {
    this._dirty = false; this.version++;
    const segs = [], zones = [], waters = [], roads = [];
    for (const e of this._entities()) {
      const part = e?.part; if (!part || e.alive === false) continue;
      if (isTrackPiece(part.type)) {
        const g = pieceGeom(part); if (!g) continue; const base = segs.length;
        g.segs.forEach((ls, k) => { const w = this._wseg(ls, e, part, k); w.inNext = (ls.next || []).map((j) => base + j); segs.push(w); });
        for (const z of g.zones || []) zones.push({ ...z, entity: e, part, type: part.type });
        if (g.water) waters.push({ min: g.water.min, max: g.water.max, entity: e });
      } else if (part.type === 'terrain_ribbon') {
        const ls = ribbonSeg(part); if (ls) segs.push(this._wseg(ls, e, part, 0, true));
      }
      if (part.type === ROAD && !e.inactive) roads.push(e);
      const z = kartZoneOf(part, e.def); if (z) zones.push({ ...z, entity: e, part, type: part.type });
    }
    if (roads.length) { const net = this._net(), laid = this.o.entities || !net ? layAll(roads.map((e) => e.part)) : net.roads; for (const r of laid) { const e = roads.find((q) => q.part === r.part); if (e && !r.line.carpet && !r.part.props?.$motion) segs.push(roadSeg(r.line, e, r.part)); } } // (one that moves carries karts as any platform does)
    segs.forEach((s, i) => { s.id = i; });
    this.segs = segs; this.zones = zones; this.waters = waters;
    this._index(); this._link(); this._route(); this._patches(); this._markers();
  }
  _wseg(ls, e, part, k, scaled = false) {
    const pos = e.pos ? [e.pos.x, e.pos.y, e.pos.z] : part.pos || [0, 0, 0];
    const yaw = Number.isFinite(e.yaw) ? e.yaw : ((part.rot || 0) * Math.PI) / 2 + ((part.yaw || 0) * Math.PI) / 180;
    const sc = scaled ? Math.abs(e.scale?.x || part.scale?.[0] || 1) : 1;
    const seg = { ...ls, local: ls, owner: e, part, partType: part.type, k, scale: sc, pose: [pos[0], pos[1], pos[2], yaw], next: [], prev: [], patches: [] };
    seg.closed = !!ls.closed;
    this._transform(seg);
    seg.moving = !!e.mover || !!part.props?.$motion;
    return seg;
  }
  _transform(seg) {
    const [x, y, z, yaw] = seg.pose; const c = Math.cos(yaw), s = Math.sin(yaw), k = seg.scale; const ls = seg.local;
    const P = (q) => [x + (q[0] * c + q[2] * s) * k, y + q[1] * k, z + (-q[0] * s + q[2] * c) * k];
    const D = (q) => [q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c];
    seg.P = ls.P.map(P); seg.T = ls.T.map(D); seg.U = ls.U.map(D); seg.L = ls.L.map(D);
    seg.W = k === 1 ? ls.W : ls.W.map((w) => w * k); seg.S = k === 1 ? ls.S : ls.S.map((v) => v * k); seg.len = ls.len * k;
    if (k !== 1) { seg.kg = ls.kg.map((v) => v / k); seg.kn = ls.kn.map((v) => v / k); }
    seg._xp = null;
  }
  _refreshMoving() {
    let moved = false;
    for (const s of this.segs) {
      if (!s.moving) continue; const e = s.owner; if (!e?.pos) continue;
      const p = s.pose; if (Math.abs(p[0] - e.pos.x) + Math.abs(p[1] - e.pos.y) + Math.abs(p[2] - e.pos.z) + Math.abs(p[3] - e.yaw) < 1e-5) continue;
      s.pose = [e.pos.x, e.pos.y, e.pos.z, e.yaw]; this._transform(s); moved = true;
    }
    if (moved) this._index();
  }
  // per-sample cross-section params (flat sections are cheap; others depend on the width there)
  xp(seg, i, s = seg.S[i]) {
    if (seg.prof.kind === 'flat') return { kind: 'flat', f: seg.W[i] / 2, r: 1, phi: 0, umax: seg.W[i] / 2, wrap: false };
    if (seg.prof.rise || seg.prof.settle) return xsParams(seg.prof, seg.W[i], easeAt(seg.prof, s, seg.len));
    if (!seg._xp) seg._xp = new Map();
    const w = Math.round(seg.W[i] * 20) / 20; let x = seg._xp.get(w); if (!x) { x = xsParams(seg.prof, w); seg._xp.set(w, x); } return x;
  }
  // ---------------------------------------------------------------- spatial hash of samples
  _index() {
    const H = new Map();
    this.segs.forEach((s, si) => { for (let i = 0; i < s.n; i++) { const p = s.P[i]; const key = Math.floor(p[0] / CELL) + ',' + Math.floor(p[2] / CELL); let a = H.get(key); if (!a) H.set(key, (a = [])); a.push(si, i); } });
    this.hash = H;
  }
  _near(pos, r, fn) {
    const x0 = Math.floor((pos[0] - r) / CELL), x1 = Math.floor((pos[0] + r) / CELL), z0 = Math.floor((pos[2] - r) / CELL), z1 = Math.floor((pos[2] + r) / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const a = this.hash.get(x + ',' + z); if (!a) continue; for (let k = 0; k < a.length; k += 2) fn(a[k], a[k + 1]); }
  }
  // ---------------------------------------------------------------- links
  _link() {
    const segs = this.segs; let links = 0;
    const fits = (A, ia, B, ib) => { const d = sub(B.P[ib], A.P[ia]); return Math.abs(dot(d, A.L[ia])) <= A.W[ia] / 2 + 0.3 && Math.abs(dot(d, A.U[ia])) < 0.9 && Math.abs(dot(d, A.T[ia])) < 1.0; };
    for (const A of segs) for (const b of A.inNext || []) { if (!A.next.includes(b)) { A.next.push(b); segs[b].prev.push(A.id); links++; } }
    for (const A of segs) {
      if (A.closed) { A.next.push(A.id); A.prev.push(A.id); continue; }
      const e = A.n - 1;
      this._near(A.P[e], A.W[e] / 2 + 1, (bi, j) => {
        if (j !== 0) return; const B = segs[bi]; if (B === A || B.closed) return;
        if (dot(A.T[e], B.T[0]) > 0.85 && fits(A, e, B, 0) && !A.next.includes(bi)) { A.next.push(bi); B.prev.push(A.id); links++; }
      });
    }
    // gap links (jumps, cliff drops, bubble lifts): an end with no next 'continues' to a free start ahead, for the route only
    for (const A of segs) {
      A.gapNext = []; if (A.next.length || A.closed) continue; const e = A.n - 1; let best = -1, bd = Infinity;
      for (const B of segs) {
        if (B === A || B.prev.length || B.closed) continue; const d = sub(B.P[0], A.P[e]); const along = dot(d, A.T[e]); const h = Math.hypot(d[0], d[2]);
        if (along < -0.5 || h > 60 || Math.abs(d[1]) > 25 || dot(A.T[e], B.T[0]) < 0.5) continue; const sc = h + Math.abs(dot(d, A.L[e])) * 2;
        if (sc < bd) { bd = sc; best = B.id; }
      }
      if (best >= 0) { A.gapNext.push(best); segs[best].gapPrev = (segs[best].gapPrev || []).concat(A.id); }
    }
    this._links = links;
  }
  transition(segId, end, pos, ent) {
    const A = this.segs[segId]; if (!A) return null;
    const list = end === 'end' ? A.next : A.prev; if (!list.length) return null;
    let best = null, bd = Infinity;
    for (const id of list) {
      const B = this.segs[id]; if (this._blocked(B, ent)) continue;
      const i = end === 'end' ? 0 : B.n - 1; const d = pos ? sub(pos, B.P[i]) : [0, 0, 0];
      const lat = Math.abs(dot(d, B.L[i])); const off = Math.max(0, lat - B.W[i] / 2) * 4 + lat * 0.1 + Math.abs(dot(d, B.U[i]));
      if (off < bd) { bd = off; best = { seg: id, s: end === 'end' ? 0 : B.len }; }
    }
    return best;
  }
  _blocked(B, ent) { if (!B || B.gateBit < 0) return false; const o = B.owner; try { return !!o?.gateBlocked?.(B.gateBit, ent); } catch (e) { return false; } }
  // ---------------------------------------------------------------- frames and surface points
  _idx(seg, s) {
    const S = seg.S, n = seg.n; if (s <= 0) return [0, 0]; if (s >= seg.len) return [n - 2, 1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    return [lo, (s - S[lo]) / Math.max(1e-9, S[lo + 1] - S[lo])];
  }
  frame(segId, s, out = {}) {
    const seg = typeof segId === 'object' ? segId : this.segs[segId]; const [i, t] = this._idx(seg, clamp(s, 0, seg.len)); const j = Math.min(seg.n - 1, i + 1);
    out.P = lerp(seg.P[i], seg.P[j], t); out.T = norm(lerp(seg.T[i], seg.T[j], t)); out.U = norm(lerp(seg.U[i], seg.U[j], t)); out.L = norm(lerp(seg.L[i], seg.L[j], t));
    out.W = seg.W[i] + (seg.W[j] - seg.W[i]) * t; out.kg = seg.kg[i] + (seg.kg[j] - seg.kg[i]) * t; out.kn = seg.kn[i] + (seg.kn[j] - seg.kn[i]) * t;
    const k = t < 0.5 ? i : j; out.flags = seg.flags[k]; out.surf = seg.surf[k]; out.i = k; out.t = t; out.seg = seg;
    return out;
  }
  // how firmly a road holds a kart there, 0..1. Nobody in it: not at all
  holdAt(seg, s, kart) { if (!seg.hold || kart && kart.ridden === false && !kart.ai && !kart.driver) return 0; const [i, t] = this._idx(seg, clamp(s, 0, seg.len)); return seg.hold[i] + (seg.hold[Math.min(seg.n - 1, i + 1)] - seg.hold[i]) * t; }
  surfacePoint(segId, s, u, h = 0, out = {}) {
    const seg = typeof segId === 'object' ? segId : this.segs[segId]; const f = this.frame(seg, s, out._f || (out._f = {}));
    if (seg.road) { const q = pointOn(seg.road, clamp(s, 0, seg.len), u, out._r || (out._r = {})), up = dot(sub(q.p, f.P), f.U); out.pos = add(q.p, mul(q.n, h)); out.n = q.n; out.eU = norm(sub(f.L, mul(q.n, dot(f.L, q.n)))); out.T = f.T; out.l = u; out.y = up; out.dl = 1; out.dy = 0; out.k = 0; out.f = f; out.over = q.over; out.xp = this.xp(seg, f.i); return out; }
    const x = this.xp(seg, f.i, clamp(s, 0, seg.len)); const q = xsAt(x, u, out._q || (out._q = {}));
    const n = norm(sub(mul(f.U, q.dl), mul(f.L, q.dy))); const eU = norm(add(mul(f.L, q.dl), mul(f.U, q.dy)));
    out.pos = add(add(f.P, add(mul(f.L, q.l), mul(f.U, q.y))), mul(n, h)); out.n = n; out.eU = eU; out.T = f.T; out.l = q.l; out.y = q.y; out.dl = q.dl; out.dy = q.dy; out.k = q.k; out.f = f; out.xp = x;
    return out;
  }
  // road surface at (s, u): patches first, then edges (kerb / verge), -1 off the road
  surfaceAt(segId, s, u) {
    const seg = typeof segId === 'object' ? segId : this.segs[segId]; const [i] = this._idx(seg, clamp(s, 0, seg.len));
    for (const p of seg.patches) if (s >= p.s0 && s <= p.s1 && u >= p.u0 && u <= p.u1) return p.surf;
    if (seg.prof.kind !== 'flat') return seg.surf[i];
    const h = seg.W[i] / 2, a = Math.abs(u), side = u >= 0 ? seg.edgeL : seg.edgeR;
    if (a <= h) return seg.surf[i];
    if (side === 'kerb' && a <= h + 0.6) return SURF.kerb;
    if (side === 'verge' && a <= h + (u >= 0 ? seg.vergeL : seg.vergeR)) return SURF.grass;
    return -1;
  }
  patchAt(segId, s, u) { const seg = this.segs[segId]; for (const p of seg?.patches || []) if (s >= p.s0 && s <= p.s1 && u >= p.u0 && u <= p.u1) return p; return null; }
  // what stands at a road's side there: nothing where another road runs into it
  edgeAt(seg, s, side) { const kind = side > 0 ? seg.edgeL : seg.edgeR; if (!seg.road || kind === 'open') return kind; const q = pointOn(seg.road, s, side * (this.frame(seg, s, {}).W / 2 + 0.4)); return q.over ? 'open' : kind; }
  // usable lateral range on the left (+) and right (-) side, with the edge kind there
  edgeRange(seg, i) {
    const h = seg.W[i] / 2;
    const ext = (e, v) => (e === 'kerb' ? 0.6 : e === 'verge' ? v : 0);
    return { left: h + ext(seg.edgeL, seg.vergeL), right: h + ext(seg.edgeR, seg.vergeR), half: h };
  }
  // project a world point onto the nearest surface (pos may be above, below or beside it)
  locate(pos, o = {}) {
    const maxH = o.maxH ?? 3, minH = o.minH ?? -1.5; let best = null, bscore = Infinity; const seen = new Set();
    const tryAt = (si, i) => {
      const seg = this.segs[si]; if (o.exclude?.has?.(si)) return; const key = si * 100000 + i; if (seen.has(key)) return; seen.add(key);
      const d = sub(pos, seg.P[i]); const ds = dot(d, seg.T[i]); if (Math.abs(ds) > 1.2) return;
      const raw = seg.S[i] + ds; if (raw > seg.len + (seg.next.length ? 1.2 : 0.02) || raw < (seg.prev.length ? -1.2 : -0.02)) return; // past an open end: off the road
      const s = clamp(raw, 0, seg.len); const f = this.frame(seg, s, {});
      const dd = sub(pos, f.P); const l = dot(dd, f.L), y = dot(dd, f.U); const x = this.xp(seg, f.i, s);
      if (raw > 0 && raw < seg.len && Math.abs(dot(dd, f.T)) > 1.2) return; // projected through a sharp kink (a kicker's back drop): not on this frame
      let u, h;
      if (x.kind === 'flat') { u = l; h = y; }
      else {
        const al = Math.abs(l), sg = l < 0 ? -1 : 1;
        if (x.side && sg !== x.side || x.kind !== 'tube' && al <= x.f && y < x.r * 0.5) { u = l; h = y; }
        else { const cx = sg * x.f; const ph = Math.atan2(al - x.f, x.r - y); const phc = x.wrap ? ph : clamp(ph, 0, x.phi); u = sg * (x.f + x.r * phc); h = x.r - Math.hypot(l - cx, y - x.r); if (!x.wrap && phc !== ph) { const c = Math.cos(phc), d = Math.sin(phc), a1 = al - x.f - x.r * d, b1 = y - x.r * (1 - c); h = b1 * c - a1 * d; if (ph > phc || y > x.r) u += sg * Math.max(0, a1 * c + b1 * d); } /* past the lip: how far above the wall's own line, and how far beyond its end */ if (x.kind === 'tube') { const a = Math.atan2(l, x.r - y); u = x.r * a; h = x.r - Math.hypot(l, y - x.r); } }
      }
      if (h > maxH || h < minH) return;
      const er = x.kind === 'flat' ? this.edgeRange(seg, f.i) : x;
      const over = Math.max(0, u - er.left, -u - er.right); if (over > (o.slack ?? 0.6)) return;
      let score = Math.abs(h) + over * 2 + (s <= 0 || s >= seg.len ? Math.abs(ds) : 0);
      if (o.near && o.near.seg === si) score -= 0.25;
      if (score < bscore) { bscore = score; best = { seg: si, s, u, h, i: f.i, over }; }
      if (bias) { const c = perSeg.get(si); if (!c || score < c.score) perSeg.set(si, { score, r: { seg: si, s, u, h, i: f.i, over }, T: f.T }); }
    };
    // route-aware choice where two roads are both within reach (an over-under, a junction, a deck laid over another): prefer the
    // road heading the way the kart goes and the one it is already on / joined to, so two surfaces at one spot never make it flick
    // between them. Only ever decides BETWEEN segments: with a single road in reach the plain nearest point stands.
    const bias = !!(o.fwd || o.prefer); const perSeg = bias ? new Map() : null;
    const pick = () => {
      if (!bias || perSeg.size < 2) return best; let b = null, bs = Infinity;
      for (const [si, c] of perSeg) { if (c.score > bscore + 0.6) continue; const sc = c.score + (o.fwd ? (1 - Math.abs(dot(c.T, o.fwd))) * 0.6 : 0) - (o.prefer?.has?.(si) ? 0.2 : 0); if (sc < bs) { bs = sc; b = c.r; } }
      return b || best;
    };
    if (o.near) { const seg = this.segs[o.near.seg]; if (seg) { const [i] = this._idx(seg, o.near.s); for (let k = Math.max(0, i - 3); k <= Math.min(seg.n - 1, i + 3); k++) tryAt(o.near.seg, k); } }
    this._near(pos, o.r ?? 14, tryAt);
    return pick();
  }
  // ---------------------------------------------------------------- main route, progress
  _route() {
    const segs = this.segs; this.route = []; this.length = 0; this.closed = false; this.startD = 0;
    for (const s of segs) s.D = null;
    if (!segs.length) return;
    let start = segs.find((s) => s.partType === 'kt_grid') || segs.find((s) => s.part && isGridPiece(s.part)) || segs.find((s) => s.closed) || segs.find((s) => !s.prev.length && !s.gapPrev?.length && s.role === 'main') || segs[0];
    const seen = new Set(); let cur = start, d = 0;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id); this.route.push({ seg: cur.id, d0: d }); cur.D = new Float32Array(cur.n); for (let i = 0; i < cur.n; i++) cur.D[i] = d + cur.S[i]; d += cur.len;
      if (cur.closed) { this.closed = true; break; }
      const nx = (cur.next.length ? cur.next : cur.gapNext || []).map((i) => segs[i]); let nn = nx.find((s) => s.role === 'main' && !seen.has(s.id)) || nx.find((s) => !seen.has(s.id));
      if (!nn && nx.some((s) => s.id === start.id)) this.closed = true;
      if (nn && !cur.next.length) d += Math.max(0, Math.hypot(nn.P[0][0] - cur.P[cur.n - 1][0], nn.P[0][2] - cur.P[cur.n - 1][2]) - 0); // the jump distance counts
      cur = nn || null;
    }
    this.length = d;
    if (start.part && isGridPiece(start.part)) { const ex = pieceGeom(start.part)?.extras?.find((e) => e.kind === 'grid'); this.startD = ex ? Math.min(start.len, ex.s) : start.len - 4; }
    // everything off the route: nearest route sample (by position) gives each sample its route distance
    const routeSegs = new Set(this.route.map((r) => r.seg));
    for (const s of segs) {
      if (routeSegs.has(s.id)) continue; s.D = new Float32Array(s.n);
      for (let i = 0; i < s.n; i++) { let bd = Infinity, bv = 0; this._near(s.P[i], 18, (si, j) => { if (!routeSegs.has(si)) return; const o = segs[si]; const dd = (o.P[j][0] - s.P[i][0]) ** 2 + (o.P[j][1] - s.P[i][1]) ** 2 * 4 + (o.P[j][2] - s.P[i][2]) ** 2; if (dd < bd) { bd = dd; bv = o.D[j]; } }); s.D[i] = bd < Infinity ? bv : i > 0 ? s.D[i - 1] + (s.S[i] - s.S[i - 1]) : 0; }
      // keep it monotonic along the branch
      for (let i = 1; i < s.n; i++) if (s.D[i] < s.D[i - 1] && s.D[i - 1] - s.D[i] < this.length * 0.5) s.D[i] = s.D[i - 1];
    }
  }
  progress(segId, s) { const seg = this.segs[segId]; if (!seg?.D) return 0; const [i, t] = this._idx(seg, clamp(s, 0, seg.len)); const a = seg.D[i], b = seg.D[Math.min(seg.n - 1, i + 1)]; return Math.abs(b - a) > this.length * 0.5 ? a : a + (b - a) * t; }
  routeLoc(d) {
    if (!this.route.length) return null; const L = this.length || 1; if (this.closed) d = ((d % L) + L) % L; else d = clamp(d, 0, L);
    let r = this.route[0]; for (const x of this.route) if (x.d0 <= d) r = x; else break;
    return { seg: r.seg, s: clamp(d - r.d0, 0, this.segs[r.seg].len) };
  }
  routePoint(d, u = 0) { const loc = this.routeLoc(d); if (!loc) return null; const sp = this.surfacePoint(loc.seg, loc.s, u, 0, {}); const f = sp.f; return { pos: sp.pos, T: f.T, U: sp.n, L: f.L, W: f.W, seg: loc.seg, s: loc.s, kg: f.kg, flags: f.flags, aiSpeed: this.segs[loc.seg].aiSpeed }; }
  sampleRoute(step = 2) { const out = []; for (let d = 0; d < this.length; d += step) { const p = this.routePoint(d); if (p) out.push({ d, ...p }); } return out; }
  respawnNear(d, o = {}) {
    const bad = FLAG.NORESPAWN | FLAG.SKIM | FLAG.WATER | FLAG.STICK;
    for (let back = 0; back < Math.max(60, this.length); back += 1) {
      const loc = this.routeLoc(d - back); if (!loc) return null; const seg = this.segs[loc.seg]; const f = this.frame(seg, loc.s, {});
      if (f.flags & bad) continue; if (f.U[1] < 0.8) continue;
      // also clear of a nearby gap end
      if (!seg.next.length && seg.len - loc.s < 6) continue; if (!seg.prev.length && loc.s < 3 && !seg.closed && this.route[0].seg !== seg.id) continue;
      if (this.roadAbove(f.P, f.W)) continue; // under a bridge: the crane lowers karts straight down, from the sky
      return { seg: loc.seg, s: loc.s, u: clamp(o.u ?? 0, -f.W / 2 + 1.5, f.W / 2 - 1.5) };
    }
    return null;
  }
  // another road surface overhead within `up` metres (a bridge / over-under deck over this point)
  roadAbove(p, w = 8, except = -1, up = 40) {
    let hit = false;
    this._near(p, w / 2 + 8, (si, i) => { if (hit || si === except) return; const sg = this.segs[si], q = sg.P[i]; if (q[1] < p[1] + 1 || q[1] > p[1] + up) return; const dx = p[0] - q[0], dz = p[2] - q[2]; if (Math.abs(dx * sg.L[i][0] + dz * sg.L[i][2]) < sg.W[i] / 2 + w / 2 && Math.abs(dx * sg.T[i][0] + dz * sg.T[i][2]) < 1.5) hit = true; });
    return hit;
  }
  gridSlots(n = 12) {
    const out = []; const g = this.segs.find((s) => s.partType === 'kt_grid') || this.segs.find((s) => s.part && isGridPiece(s.part));
    if (g) {
      const ex = pieceGeom(g.part)?.extras?.find((e) => e.kind === 'grid'); const st = ex?.stagger ?? 3, s0 = (ex?.s ?? g.len - 4) - 3;
      for (let k = 0; k < n; k++) { const row = Math.floor(k / 2), lane = k % 2 ? -1 : 1; const s = s0 - row * st * 2 - (k % 2) * st; const u = lane * g.W[0] * 0.22; const sp = this.surfacePoint(g.id, Math.max(0.5, s), u, 0, {}); out.push({ pos: sp.pos, yaw: Math.atan2(sp.T[0], sp.T[2]), seg: g.id, s: Math.max(0.5, s), u }); }
      return out;
    }
    for (let k = 0; k < n; k++) { const d = this.startD - 4 - Math.floor(k / 2) * 5 - (k % 2) * 2.5; const loc = this.routeLoc(d); if (!loc) break; const f = this.frame(loc.seg, loc.s, {}); const u = (k % 2 ? -1 : 1) * Math.min(3, f.W * 0.22); const sp = this.surfacePoint(loc.seg, loc.s, u, 0, {}); out.push({ pos: sp.pos, yaw: Math.atan2(sp.T[0], sp.T[2]), seg: loc.seg, s: loc.s, u }); }
    return out;
  }
  // ---------------------------------------------------------------- zones (prop pieces)
  zoneWorld(z) {
    const e = z.entity; const yaw = Number.isFinite(e?.yaw) ? e.yaw : 0; const c = Math.cos(yaw), s = Math.sin(yaw); const p = e?.pos ? [e.pos.x, e.pos.y, e.pos.z] : z.part.pos;
    return { center: [p[0] + z.pos[0] * c + z.pos[2] * s, p[1] + z.pos[1], p[2] - z.pos[0] * s + z.pos[2] * c], yaw, c, s };
  }
  // zone-local coordinates of a world point (x across, y up from the zone base, z along)
  zoneLocal(z, pos) { const w = this.zoneWorld(z); const dx = pos[0] - w.center[0], dz = pos[2] - w.center[2]; return { x: dx * w.c - dz * w.s, y: pos[1] - w.center[1], z: dx * w.s + dz * w.c }; }
  inZone(z, pos, pad = 0) {
    if (z.entity?.inactive || z.entity?.alive === false) return null;
    const l = this.zoneLocal(z, pos); const [w, h, d] = z.size;
    if (l.y < -1 - pad || l.y > h + pad) return null;
    if (z.round) { if (Math.hypot(l.x, l.z) > z.round + pad) return null; } else if (Math.abs(l.x) > w / 2 + pad || Math.abs(l.z) > d / 2 + pad) return null;
    return l;
  }
  // inside the water volume of an underwater piece (pos [x,y,z]) -> true
  inTrackWater(pos) {
    for (const w of this.waters || []) {
      const e = w.entity; const yaw = Number.isFinite(e?.yaw) ? e.yaw : 0; const c = Math.cos(yaw), s = Math.sin(yaw); const dx = pos[0] - e.pos.x, dz = pos[2] - e.pos.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c, ly = pos[1] - e.pos.y;
      if (lx >= w.min[0] && lx <= w.max[0] && ly >= w.min[1] - 1 && ly <= w.max[1] + 1 && lz >= w.min[2] && lz <= w.max[2]) return true;
    }
    return false;
  }
  zonesNear(pos, r = 4) { const out = []; for (const z of this.zones) { if (z.kind === 'surface' || z.kind === 'aiHint') continue; const w = this.zoneWorld(z); const R = Math.hypot(z.size[0], z.size[2]) / 2 + r + (z.round || 0); if (Math.abs(w.center[0] - pos[0]) < R && Math.abs(w.center[2] - pos[2]) < R) out.push(z); } return out; }
  _patches() {
    for (const z of this.zones) {
      if (z.kind !== 'surface') continue; const w = this.zoneWorld(z);
      const loc = this.locate(add(w.center, [0, 0.4, 0]), { maxH: 2.5, minH: -2.5 }); if (!loc) continue;
      const seg = this.segs[loc.seg]; const f = this.frame(seg, loc.s, {}); const fwd = [Math.sin(w.yaw), 0, Math.cos(w.yaw)];
      const al = Math.abs(dot(fwd, f.T)); // pads placed across the road swap their extents
      const [W, , D] = z.size; const along = al > 0.7 ? D : W, across = al > 0.7 ? W : D;
      seg.patches.push({ s0: loc.s - along / 2, s1: loc.s + along / 2, u0: loc.u - across / 2, u1: loc.u + across / 2, surf: z.surf, speed: (z.speed || 0) * Math.sign(dot(fwd, f.T) || 1), zone: z });
    }
  }
  _markers() {
    this.aiHints = []; this.sectors = [];
    for (const z of this.zones) {
      if (z.kind !== 'aiHint' && z.kind !== 'sector') continue; const w = this.zoneWorld(z); const loc = this.locate(add(w.center, [0, 0.4, 0]), { maxH: 3, minH: -3 }); if (!loc) continue;
      const d = this.progress(loc.seg, loc.s);
      if (z.kind === 'aiHint') this.aiHints.push({ d, lane: z.lane, speed: z.speed, shortcut: z.shortcut, seg: loc.seg, s: loc.s }); else this.sectors.push({ d, index: z.index, zone: z });
    }
    this.aiHints.sort((a, b) => a.d - b.d); this.sectors.sort((a, b) => a.index - b.index || a.d - b.d);
  }
  onLap(n) { if (n === this._lap) return; this._lap = n; const seen = new Set(); for (const s of this.segs) { if (s.gateBit < 0 || seen.has(s.owner)) continue; seen.add(s.owner); try { s.owner?.onLap?.(n); } catch (e) { /* */ } } }
  // W3-03 race adapter (docs/HOOKS3.md 'W3-03 Kart race'): sampleAt(s) on the main route with plain {x,y,z} vectors
  sampleAt(d) { const p = this.routePoint(d); if (!p) return null; return { pos: { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, T: { x: p.T[0], y: p.T[1], z: p.T[2] }, N: { x: p.U[0], y: p.U[1], z: p.U[2] }, B: { x: -p.L[0], y: -p.L[1], z: -p.L[2] }, halfWidth: p.W / 2, flags: p.flags }; }
  nearest(pos, hintS) { const q = [pos.x, pos.y, pos.z]; const loc = this.locate(q, { maxH: 12, minH: -12, slack: 40, r: 30 }); if (!loc) return null; return { s: this.progress(loc.seg, loc.s), u: -loc.u, dist: Math.abs(loc.h) + loc.over }; }
  get startS() { return this.startD; }
  // road surfaces that clash (see findOverlaps); cached per bake
  overlaps(o) { this.ensure(); if (!o && this._ovV === this.version) return this._ov; const r = findOverlaps(this.segs, o || {}); if (!o) { this._ov = r; this._ovV = this.version; } return r; }
  stats() { return { segs: this.segs.length, samples: this.segs.reduce((a, s) => a + s.n, 0), links: this._links || 0, length: Math.round(this.length * 10) / 10, closed: this.closed, zones: this.zones.length }; }
}
// ------------------------------------------------------------------ overlap / self-intersection check (placement-time validation)
// findOverlaps(segs, {clear=3.4, step=1, only?:Set<part id>}) -> [{a:{seg, part, s0, s1, pos}, b:{...}, dy, kind:'coplanar'|'clash'}]
// Two road surfaces CLASH where their footprints overlap in plan and they are less than `clear` metres apart vertically (a kart
// cannot pass between them: z-fighting decks, a deck through another deck). Stacked roads with headroom (bridges, over-unders,
// figure-8 crossings) are fine. Samples that join through the track graph (a piece's own end and the next piece's start, splits,
// merges, the wrap of a closed ribbon) are not overlaps. Pieces are authored valid, so two segments of ONE kt_ piece are not
// compared (a loop's legs, a split's branches); a single segment is compared with itself (a connector or a drawn ribbon folding over).
export const OVERLAP_CLEAR = 3.4;
export function findOverlaps(segs, o = {}) {
  const clear = o.clear ?? OVERLAP_CLEAR, step = o.step ?? 1, C = 8; const pts = []; const H = new Map();
  segs.forEach((sg, si) => {
    let last = -1e9;
    for (let i = 0; i < sg.n; i++) {
      if (sg.S[i] - last < step && i !== sg.n - 1) continue; last = sg.S[i];
      if (sg.U[i][1] < 0.7) continue; // walls, loops, tubes: no plan footprint to speak of
      const p = sg.P[i]; const k = pts.length; pts.push({ si, i, p, hw: sg.W[i] / 2, s: sg.S[i] });
      const key = Math.floor(p[0] / C) + ',' + Math.floor(p[2] / C); let a = H.get(key); if (!a) H.set(key, (a = [])); a.push(k);
    }
  });
  // graph distance between (A, sa) and (B, sb) over segment ends (joints cost 0, a segment costs its length), capped at `cap`
  const linked = (A, B, sa, sb, cap) => {
    let best = Infinity;
    if (A === B) { const d = Math.abs(sa - sb); best = A.closed ? Math.min(d, A.len - d) : d; if (best < cap) return best; }
    const dist = new Map(); const q = [];
    const push = (seg, end, d) => { if (d >= cap) return; const k = seg.id * 2 + (end === 'end' ? 1 : 0); if ((dist.get(k) ?? Infinity) <= d) return; dist.set(k, d); q.push([seg, end, d]); };
    push(A, 'start', sa); push(A, 'end', A.len - sa);
    while (q.length) {
      q.sort((x, y) => y[2] - x[2]); const [X, end, d] = q.pop(); if (d > (dist.get(X.id * 2 + (end === 'end' ? 1 : 0)) ?? Infinity)) continue;
      if (X === B) best = Math.min(best, d + (end === 'start' ? sb : B.len - sb));
      if (end === 'end') { for (const y of [...X.next, ...(X.gapNext || [])]) push(segs[y], 'start', d); for (const y of X.next) { const Y = segs[y]; for (const z of Y.prev) push(segs[z], 'end', d); } push(X, 'start', d + X.len); }
      else { for (const y of [...X.prev, ...(X.gapPrev || [])]) push(segs[y], 'end', d); for (const y of X.prev) { const Y = segs[y]; for (const z of Y.next) push(segs[z], 'start', d); } push(X, 'end', d + X.len); }
    }
    return best;
  };
  const pairs = new Map();
  for (let ka = 0; ka < pts.length; ka++) {
    const a = pts[ka]; const A = segs[a.si]; if (o.only && !o.only.has(A.part?.id)) { /* still compared as b below */ }
    const x0 = Math.floor((a.p[0] - 20) / C), x1 = Math.floor((a.p[0] + 20) / C), z0 = Math.floor((a.p[2] - 20) / C), z1 = Math.floor((a.p[2] + 20) / C);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const list = H.get(x + ',' + z); if (!list) continue;
      for (const kb of list) {
        if (kb <= ka) continue; const b = pts[kb]; const B = segs[b.si];
        if (o.only && !o.only.has(A.part?.id) && !o.only.has(B.part?.id)) continue;
        if (A !== B && A.part && A.part === B.part && A.partType !== 'terrain_ribbon') continue; // one authored piece
        const dy = Math.abs(a.p[1] - b.p[1]); if (dy >= clear) continue;
        const h = Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]); const reach = a.hw + b.hw - 0.4; if (h >= reach) continue;
        if (linked(A, B, a.s, b.s, a.hw + b.hw + 2) < a.hw + b.hw + 2) continue;
        const key = a.si < b.si ? a.si + ':' + b.si : b.si + ':' + a.si; const [P, Q] = a.si <= b.si ? [a, b] : [b, a];
        let r = pairs.get(key);
        if (!r) { r = { a: { seg: P.si, part: segs[P.si].part, s0: P.s, s1: P.s, pos: P.p }, b: { seg: Q.si, part: segs[Q.si].part, s0: Q.s, s1: Q.s, pos: Q.p }, dy, n: 0 }; pairs.set(key, r); }
        r.n++; r.a.s0 = Math.min(r.a.s0, P.s); r.a.s1 = Math.max(r.a.s1, P.s); r.b.s0 = Math.min(r.b.s0, Q.s); r.b.s1 = Math.max(r.b.s1, Q.s);
        if (dy < r.dy) { r.dy = dy; r.a.pos = P.p; r.b.pos = Q.p; }
      }
    }
  }
  return [...pairs.values()].map((r) => ({ ...r, kind: r.dy < 0.5 ? 'coplanar' : 'clash' }));
}
export function createTrack(ctx, o = {}) { return new Track(ctx, o); }
// kit hook: src/kits/kart/index.js (W3-03) calls install(ctx, world, kit) -> ctx.kits.kart.track
export function install(ctx) {
  const t = trackFor(ctx);
  return {
    service: t, trackFor, createTrack,
    // the race's centreline: the baked main route, or null (no kt_ pieces / drawn track) so the race uses its own sources
    getTrack() { t.ensure(); return t.length > 4 && t.route.length ? t : null; },
    tracks() { const g = this.getTrack(); return g ? [g] : []; },
    get track() { return this.getTrack(); },
  };
}
const TRACKS = new WeakMap();
export function trackFor(ctx) {
  if (!ctx) return null; let t = TRACKS.get(ctx); if (!t) { t = new Track(ctx); TRACKS.set(ctx, t); try { ctx.events?.on?.('entitySpawned', (e) => { if (e?.part && (isTrackPiece(e.part.type) || e.part.type === 'terrain_ribbon' || kartZoneOf(e.part, e.def))) t.dirty(); }); } catch (e) { /* */ } }
  return t;
}
export { SURFACES, SURF, FLAG, DECK_Y };
export default { trackFor, createTrack, Track, install };
