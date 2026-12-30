// W3-03 Kart race: RaceTrack = the race's view of a track (kart.md 1, 5.1). Sampled every ~1 m:
//   pos (x,y,z), tangent T, right vector B (horizontal), surface normal N, half width hw, racing line offset line[i] (m, + = right),
//   target speed fraction vf[i] (0..1 of top speed, from the racing line's curvature with braking / accel passes).
// API: L, closed, M, step, at(s,out), tangent(s,out), right(s,out), normal(s,out), halfWidth(s), lineU(s), speedFrac(s), bend(s, ahead),
//      world(s, u, out) (point at s with lateral offset u), project(pos, hintS) -> {s, u, d, h}, wrap(s), delta(a, b) (signed shortest ds),
//      bounds {minX, maxX, minZ, maxZ}, poly (Float32Array x,z pairs every ~4 m for the minimap), source ('kit' | 'checkpoints' | 'path' | 'rings' | 'oval').
// Builders: trackFromSamples(list, closed), trackFromPoints(points, {closed, widths, width}), ovalTrack(centre, yaw, w, len).
// findTrack(ctx, controller) picks a source: W3-02 baked track (ctx.kits.kart.track) > kart_checkpoint parts > path_track named by the
// controller > race_ring parts > an oval in front of the controller. Mirror (speed class) flips u and the racing line.
import * as THREE from 'three';
import { clamp, wrapAngle } from '../../../core/math.js';
import { ribbonSpec } from '../../../terrain/ribbon.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class RaceTrack {
  constructor(xs, ys, zs, hws, closed, source = 'points', ns = null) {
    const M = xs.length; this.M = M; this.closed = !!closed; this.source = source;
    this.x = Float32Array.from(xs); this.y = Float32Array.from(ys); this.z = Float32Array.from(zs); this.hw = Float32Array.from(hws);
    this.tx = new Float32Array(M); this.ty = new Float32Array(M); this.tz = new Float32Array(M);
    this.bx = new Float32Array(M); this.bz = new Float32Array(M);
    this.nx = new Float32Array(M); this.ny = new Float32Array(M); this.nz = new Float32Array(M);
    this.cum = new Float32Array(M + 1);
    let L = 0;
    for (let i = 0; i < M; i++) {
      this.cum[i] = L;
      const j = i + 1 < M ? i + 1 : closed ? 0 : i;
      if (j !== i) L += Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i], this.z[j] - this.z[i]);
    }
    this.cum[M] = L; this.L = Math.max(1, L); this.step = this.L / (closed ? M : Math.max(1, M - 1));
    for (let i = 0; i < M; i++) {
      const a = closed ? (i - 1 + M) % M : Math.max(0, i - 1), b = closed ? (i + 1) % M : Math.min(M - 1, i + 1);
      let dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a], dz = this.z[b] - this.z[a]; const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l; this.tx[i] = dx; this.ty[i] = dy; this.tz[i] = dz;
      const h = Math.hypot(dx, dz) || 1; this.bx[i] = -dz / h; this.bz[i] = dx / h; // right = T x UP (driver's right: yaw 0 faces +z, right is -x)
      if (ns) { this.nx[i] = ns[i * 3]; this.ny[i] = ns[i * 3 + 1]; this.nz[i] = ns[i * 3 + 2]; } else { this.nx[i] = 0; this.ny[i] = 1; this.nz[i] = 0; }
    }
    this.mirror = false;
    this.line = new Float32Array(M); this.vf = new Float32Array(M).fill(1); this.curv = new Float32Array(M);
    this._bounds(); this.solveLine(); this.solveSpeed();
  }
  _bounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < this.M; i++) { const x = this.x[i], z = this.z[i]; if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    this.bounds = { minX, maxX, minZ, maxZ };
    const k = Math.max(1, Math.round(4 / this.step)), n = Math.ceil(this.M / k); const p = new Float32Array(n * 2);
    for (let i = 0, o = 0; i < this.M; i += k, o += 2) { p[o] = this.x[i]; p[o + 1] = this.z[i]; }
    this.poly = p;
  }
  wrap(s) { if (!this.closed) return clamp(s, 0, this.L); const L = this.L; return ((s % L) + L) % L; }
  delta(a, b) { const d = b - a; if (!this.closed) return d; const L = this.L; return ((d + L / 2) % L + L) % L - L / 2; }
  _f(s) { const u = this.wrap(s) / this.step; const i = Math.min(this.M - 1, Math.floor(u)); const j = this.closed ? (i + 1) % this.M : Math.min(this.M - 1, i + 1); return [i, j, u - i]; }
  idx(s) { return this._f(s)[0]; }
  at(s, out = new THREE.Vector3()) { const [i, j, f] = this._f(s); return out.set(this.x[i] + (this.x[j] - this.x[i]) * f, this.y[i] + (this.y[j] - this.y[i]) * f, this.z[i] + (this.z[j] - this.z[i]) * f); }
  tangent(s, out = new THREE.Vector3()) { const i = this.idx(s); return out.set(this.tx[i], this.ty[i], this.tz[i]); }
  right(s, out = new THREE.Vector3()) { const i = this.idx(s); const m = this.mirror ? -1 : 1; return out.set(this.bx[i] * m, 0, this.bz[i] * m); }
  normal(s, out = new THREE.Vector3()) { const i = this.idx(s); return out.set(this.nx[i], this.ny[i], this.nz[i]); }
  halfWidth(s) { const [i, j, f] = this._f(s); return this.hw[i] + (this.hw[j] - this.hw[i]) * f; }
  lineU(s) { const [i, j, f] = this._f(s); return (this.line[i] + (this.line[j] - this.line[i]) * f) * (this.mirror ? -1 : 1); }
  speedFrac(s) { const [i, j, f] = this._f(s); return this.vf[i] + (this.vf[j] - this.vf[i]) * f; }
  heading(s) { const i = this.idx(s); return Math.atan2(this.tx[i], this.tz[i]); }
  bend(s, ahead) {
    if (!this.turnCum) return Math.abs(wrapAngle(this.heading(s + ahead) - this.heading(s)));
    const a = this.wrap(s), b = a + ahead, ia = Math.floor(a / this.step), L = this.L; const C = this.turnCum, M = this.M;
    const at = (x) => { const k = Math.floor(x / this.step); const loops = Math.floor(k / M); return C[M] * loops + C[((k % M) + M) % M]; };
    return this.closed ? at(b) - at(a) : C[Math.min(M, Math.floor(Math.min(b, L) / this.step))] - C[Math.min(M, ia)];
  }
  // signed curvature (1/m, + = turning right) at s
  curvature(s) { return this.curv[this.idx(s)] * (this.mirror ? -1 : 1); }
  world(s, u, out = new THREE.Vector3()) { this.at(s, out); const i = this.idx(s), m = this.mirror ? -1 : 1; out.x += this.bx[i] * u * m; out.z += this.bz[i] * u * m; return out; }
  // nearest arc length (windowed around hintS when given; full scan when far or without a hint)
  project(pos, hint = null, out = {}) {
    const M = this.M; let best = Infinity, bi = 0;
    const scan = (i0, n) => {
      for (let k = 0; k < n; k++) {
        let i = i0 + k; if (this.closed) i = ((i % M) + M) % M; else if (i < 0 || i >= M) continue;
        const dx = pos.x - this.x[i], dz = pos.z - this.z[i], dy = (pos.y - this.y[i]) * 0.6; const d = dx * dx + dz * dz + dy * dy;
        if (d < best) { best = d; bi = i; }
      }
    };
    if (hint != null && Number.isFinite(hint)) { const W = Math.min(M, Math.ceil(30 / this.step)); scan(this.idx(hint) - W, W * 2 + 1); }
    if (hint == null || !Number.isFinite(hint) || best > 20 * 20) scan(0, M);
    const i = bi, j = this.closed ? (bi + 1) % M : Math.min(M - 1, bi + 1), h = this.closed ? (bi - 1 + M) % M : Math.max(0, bi - 1);
    // refine on the better neighbouring segment
    const seg = (a, b) => { const ex = this.x[b] - this.x[a], ez = this.z[b] - this.z[a], el = ex * ex + ez * ez || 1; return clamp(((pos.x - this.x[a]) * ex + (pos.z - this.z[a]) * ez) / el, 0, 1); };
    const fj = seg(i, j), fh = seg(h, i);
    let s = this.cum[i];
    if (fj > 0 || fh >= 1) s = this.cum[i] + fj * this.step; else s = this.cum[h] + fh * this.step;
    s = this.wrap(s);
    this.at(s, _v); const rx = pos.x - _v.x, rz = pos.z - _v.z, k = this.idx(s), m = this.mirror ? -1 : 1;
    out.s = s; out.u = (rx * this.bx[k] + rz * this.bz[k]) * m; out.h = pos.y - _v.y; out.d = Math.hypot(rx, rz);
    return out;
  }
  // racing line: iterative smoothing of the offset path (a cheap minimum-curvature pass), clamped to the road
  solveLine(iters = 120) {
    const M = this.M; if (M < 8) return;
    const k = Math.max(2, Math.round(7 / this.step)); const u = this.line; u.fill(0);
    const px = new Float32Array(M), pz = new Float32Array(M);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < M; i++) { px[i] = this.x[i] + this.bx[i] * u[i]; pz[i] = this.z[i] + this.bz[i] * u[i]; }
      for (let i = 0; i < M; i++) {
        let a = i - k, b = i + k;
        if (this.closed) { a = (a + M) % M; b = b % M; } else { if (a < 0 || b >= M) continue; }
        const mx = (px[a] + px[b]) / 2, mz = (pz[a] + pz[b]) / 2;
        const want = (mx - this.x[i]) * this.bx[i] + (mz - this.z[i]) * this.bz[i];
        const lim = Math.max(0, this.hw[i] - 1.6);
        u[i] = clamp(u[i] + (want - u[i]) * 0.5, -lim, lim);
      }
    }
    // signed curvature of the line (heading change per metre, + = right turn)
    for (let i = 0; i < M; i++) { px[i] = this.x[i] + this.bx[i] * u[i]; pz[i] = this.z[i] + this.bz[i] * u[i]; }
    for (let i = 0; i < M; i++) {
      let a = i - k, b = i + k; if (this.closed) { a = (a + M) % M; b = b % M; } else { a = Math.max(0, a); b = Math.min(M - 1, b); }
      const h1 = Math.atan2(px[i] - px[a], pz[i] - pz[a]), h2 = Math.atan2(px[b] - px[i], pz[b] - pz[i]);
      const ds = Math.max(0.5, Math.hypot(px[b] - px[a], pz[b] - pz[a]));
      // heading measured from +z toward +x: increasing heading = turning left in three.js (x left of a +z driver) -> right turn = decreasing
      this.curv[i] = -wrapAngle(h2 - h1) / ds;
    }
  }
  // target speed fraction from curvature (lateral grip a = 24 m/s2 at the base top speed of 20 m/s), then braking / accel passes
  solveSpeed(top = 20, aLat = 24, brake = 16, accel = 7) {
    const M = this.M; const v = new Float32Array(M);
    for (let i = 0; i < M; i++) { const c = Math.abs(this.curv[i]); v[i] = Math.min(top, c > 1e-4 ? Math.sqrt(aLat / c) : top); }
    const ds = this.step; const passes = this.closed ? 2 : 1;
    for (let p = 0; p < passes; p++) for (let n = M - 1; n >= 0; n--) { const i = n, j = this.closed ? (n + 1) % M : Math.min(M - 1, n + 1); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * brake * ds)); }
    for (let p = 0; p < passes; p++) for (let n = 0; n < M; n++) { const i = n, h = this.closed ? (n - 1 + M) % M : Math.max(0, n - 1); if (h !== i) v[i] = Math.min(v[i], Math.sqrt(v[h] * v[h] + 2 * accel * ds)); }
    for (let i = 0; i < M; i++) this.vf[i] = clamp(Math.max(v[i] / top, this.vmin ? this.vmin[i] : 0), 0.42, 1);
    this._turn();
  }
  // prefix sum of |curvature| so bend(s, ahead) works on loops / corkscrews too (a heading flip over a loop is no bend)
  _turn() {
    const M = this.M; const c = (this.turnCum ||= new Float32Array(M + 1)); c[0] = 0;
    for (let i = 0; i < M; i++) c[i + 1] = c[i] + Math.abs(this.curv[i]) * this.step;
  }
  // W3-02 surface data: geodesic curvature (turning within the road surface), steep / stuck-on samples (loops, walls) driven
  // centred and flat out, and per-piece minimum speeds (a loop needs pace)
  applySurface(kg, steep, vminMps, top = 20) {
    const M = this.M; this.vmin = new Float32Array(M);
    for (let i = 0; i < M; i++) {
      if (steep[i]) { this.curv[i] = 0; this.line[i] = 0; }
      else if (Number.isFinite(kg[i])) this.curv[i] = Math.sign(this.curv[i] || 1) * Math.abs(kg[i]);
      this.vmin[i] = clamp((vminMps[i] || 0) / top, 0, 1);
    }
    // ease the line back to the centre around steep stretches
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < M; i++) { if (steep[i]) continue; const a = this.closed ? (i - 1 + M) % M : Math.max(0, i - 1), b = this.closed ? (i + 1) % M : Math.min(M - 1, i + 1); if (steep[a] || steep[b]) this.line[i] *= 0.5; }
    this.solveSpeed();
  }
  setMirror(on) { this.mirror = !!on; }
}

// ------------------------------------------------------------------ builders
export function trackFromSamples(list, closed, source = 'kit') {
  const xs = [], ys = [], zs = [], hw = [], ns = [];
  for (const p of list) { xs.push(p.x); ys.push(p.y); zs.push(p.z); hw.push(p.hw ?? 5); ns.push(p.nx ?? 0, p.ny ?? 1, p.nz ?? 0); }
  return new RaceTrack(xs, ys, zs, hw, closed, source, ns);
}
export function trackFromPoints(points, o = {}) {
  const closed = o.closed !== false;
  const pts = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  if (pts.length < 2) return null;
  if (pts.length === 2) pts.splice(1, 0, pts[0].clone().lerp(pts[1], 0.5).add(new THREE.Vector3(0.01, 0, 0.01)));
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal', 0.5);
  const L = Math.max(4, curve.getLength()); const M = Math.max(48, Math.min(3000, Math.round(L / 1.0)));
  const sp = curve.getSpacedPoints(closed ? M : M - 1);
  if (closed) sp.pop();
  const widths = o.widths || null, base = o.width ?? 10;
  const xs = [], ys = [], zs = [], hw = [];
  // widths per control point -> interpolate by nearest control point along the curve
  const ctrlU = widths ? pts.map((_, i) => i / (closed ? pts.length : pts.length - 1)) : null;
  for (let i = 0; i < sp.length; i++) {
    xs.push(sp[i].x); ys.push(sp[i].y); zs.push(sp[i].z);
    if (widths) {
      const t = i / sp.length; let k = 0; while (k + 1 < ctrlU.length && ctrlU[k + 1] <= t) k++;
      const k2 = closed ? (k + 1) % widths.length : Math.min(widths.length - 1, k + 1); const t0 = ctrlU[k], t1 = k + 1 < ctrlU.length ? ctrlU[k + 1] : 1;
      const f = clamp((t - t0) / Math.max(1e-4, t1 - t0), 0, 1); hw.push(((widths[k] ?? base) * (1 - f) + (widths[k2] ?? base) * f) / 2);
    } else hw.push(base / 2);
  }
  return new RaceTrack(xs, ys, zs, hw, closed, o.source || 'points');
}
export function ovalTrack(c, yaw, width = 10, len = 60, rad = 22) {
  const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), r = new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(-1);
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2; // stadium: start line at c heading f, loop to the right
    const along = Math.sin(a) * (len / 2 + rad * 0.6), side = (1 - Math.cos(a)) * rad;
    pts.push(new THREE.Vector3(c.x + f.x * along + r.x * side, c.y + 0.2, c.z + f.z * along + r.z * side));
  }
  return trackFromPoints(pts, { closed: true, width, source: 'oval' });
}

// W3-02 baked track adapter (duck typed, see docs/HOOKS3.md "W3-03 Kart race")
function fromKit(t) {
  if (!t) return null;
  try {
    if (t instanceof RaceTrack) return t;
    // W3-02 Track (src/kits/kart/track): main route sampled from its start line; W is the full deck width
    if (typeof t.routePoint === 'function') {
      if (!t.segs?.some((sg) => sg.partType && sg.partType !== 'terrain_ribbon' && sg.partType !== 'land_road')) return null; // drawn ribbons only: use the ribbon source
      const L = +t.length; if (!(L > 20)) return null;
      const closed = !!t.closed, M = Math.max(16, Math.min(4000, Math.round(L))), d0 = +t.startD || 0, list = [];
      for (let i = 0; i < M; i++) {
        const d = closed ? (d0 + (i / M) * L) % L : (i / (M - 1)) * L; const q = t.routePoint(d, 0); if (!q?.pos) continue;
        let P = q.pos, U = q.U || [0, 1, 0];
        const sg = t.segs?.[q.seg];
        // routeLoc clamps points in open air to the take-off lip. Bridge those metres
        // for pursuit and projection so a jump has a continuous heading and progress.
        if (sg?.gapNext?.length && q.s >= sg.len && sg.D) {
          const landing = t.segs[sg.gapNext[0]];
          const end = sg.D[sg.n - 1], start = landing?.D?.[0];
          if (start > end && d >= end && d < start) {
            const f = (d - end) / (start - end);
            P = P.map((v, j) => v + f * (landing.P[0][j] - v));
            U = [0, 1, 0];
          }
        }
        list.push({ x: P[0], y: P[1], z: P[2], hw: Math.max(2, (+q.W || 10) / 2), nx: U[0], ny: U[1], nz: U[2], kg: +q.kg, steep: U[1] < 0.75 || !!(q.flags & 3), vmin: (+sg?.minSpeed || 0) * (U[1] < 0.75 ? 1.25 : 0) });
      }
      if (list.length < 16) return null;
      const rt = trackFromSamples(list, closed, 'kit'); rt.kit = t; rt.startS = 0;
      // Keep a run-up and landing corridor for jumps. Match the route samples'
      // origin and scale, including grids that start partway through a piece.
      rt.jumps = [];
      for (const { seg, d0: start } of t.route || []) {
        const sg = t.segs[seg], landing = t.segs[sg.gapNext?.[0]];
        if (!landing?.D || landing.D[0] <= start + sg.len) continue;
        const toS = d => rt.wrap((d - (closed ? d0 : 0)) * rt.L / L);
        rt.jumps.push({ lip: toS(start + sg.len), land: toS(landing.D[0]) });
      }
      rt.applySurface(list.map((q) => q.kg), list.map((q) => q.steep), list.map((q) => q.vmin));
      return rt;
    }
    const L = +(t.length ?? t.L ?? t.totalLength); if (!(L > 4)) return null;
    const closed = t.closed !== false; const step = 1; const M = Math.max(16, Math.min(4000, Math.round(L / step)));
    const list = []; const T = new THREE.Vector3();
    for (let i = 0; i < M; i++) {
      const s = (i / (closed ? M : M - 1)) * L; let p = null, hw = 5, n = null;
      if (typeof t.sampleAt === 'function') { const smp = t.sampleAt(s) || {}; p = smp.pos || smp.p || smp; hw = +(smp.halfWidth ?? (smp.width != null ? smp.width / 2 : 5)); n = smp.N || smp.n || null; }
      else if (typeof t.at === 'function') { p = t.at(s, new THREE.Vector3()); hw = +(t.halfWidth?.(s) ?? 5); n = t.normalAt?.(s, T) || null; }
      if (!p || !Number.isFinite(p.x)) return null;
      list.push({ x: p.x, y: p.y, z: p.z, hw: Number.isFinite(hw) ? hw : 5, nx: n?.x ?? 0, ny: n?.y ?? 1, nz: n?.z ?? 0 });
    }
    const rt = trackFromSamples(list, closed, 'kit'); rt.kit = t; rt.startS = +(t.startS ?? 0) || 0; return rt;
  } catch (e) { console.warn('[kart race] could not read the kit track', e); return null; }
}

// terrain_ribbon -> world samples (same sampler as the ribbon mesh, so the race line sits on the drawn road)
function ribbonLocal(e) {
  const pr = e.part.props || {}; const L = clamp(+pr.length || 32, 4, 1024); const y = 0.6;
  let pts = Array.isArray(pr.pts) && (pr.preset === 'custom' || pr.preset == null) ? pr.pts : null, closed = !!pr.closed;
  if (!pts && pr.preset === 'circuit') { pts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * L * 0.5, y, Math.sin(a) * L * 0.32]; }); closed = true; }
  if (!pts && pr.preset === 'figure8') { pts = Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return [Math.sin(t) * L * 0.5, y + 2.75 * (1 - Math.cos(t)), Math.sin(t) * Math.cos(t) * L * 0.55]; }); closed = true; }
  if (!pts || pts.length < 2) return null;
  return ribbonSpec({ ...pr, pts, closed }, { maxSamples: 1600, spacing: 1 });
}
function toWorld(e, q, out) { const c = Math.cos(e.yaw), sn = Math.sin(e.yaw), k = e.scale?.x || 1; const x = q[0] * k, z = q[2] * k; return out.set(e.pos.x + x * c + z * sn, e.pos.y + q[1] * k, e.pos.z - x * sn + z * c); }
function ribbonDist(e, p) { const sp = ribbonLocal(e); if (!sp) return 1e9; let b = 1e9; const v = new THREE.Vector3(); for (let i = 0; i < sp.path.P.length; i += 4) b = Math.min(b, toWorld(e, sp.path.P[i], v).distanceTo(p)); return b; }
// drop / lift sampled heights onto the collision surface (a ribbon's deck top sits above its centreline; checkpoints float)
function settle(ctx, list, up = 2.5, down = 4) {
  const w = ctx?.world; if (!w?.groundAt) return list;
  for (const q of list) {
    let g = null; try { g = w.groundAt(q.x, q.z, q.y + up, up + down); } catch (e) { g = null; }
    const y = typeof g === 'number' ? g : g?.y ?? g?.height; if (Number.isFinite(y) && y > q.y - down && y < q.y + up) q.y = y;
  }
  return list;
}
function fromRibbon(e, ctrl, ctx) {
  const sp = ribbonLocal(e); if (!sp || sp.path.P.length < 8) return null;
  const k = e.scale?.x || 1, v = new THREE.Vector3(), c = Math.cos(e.yaw), sn = Math.sin(e.yaw);
  let list = sp.path.P.map((q, i) => { toWorld(e, q, v); const U = sp.frames.U[i]; const thick = 0; return { x: v.x, y: v.y + thick, z: v.z, hw: (sp.frames.W[i] * k) / 2, nx: U[0] * c + U[2] * sn, ny: U[1], nz: -U[0] * sn + U[2] * c }; });
  if (sp.closed && list.length > 2) { const a = list[0], b = list[list.length - 1]; if (Math.hypot(a.x - b.x, a.z - b.z) < 0.3) list.pop(); }
  if (sp.closed) { let bi = 0, bd = Infinity; list.forEach((q, i) => { const d = (q.x - ctrl.pos.x) ** 2 + (q.z - ctrl.pos.z) ** 2; if (d < bd) { bd = d; bi = i; } }); list = list.slice(bi).concat(list.slice(0, bi));
    // run the way the controller faces
    const f = [Math.sin(ctrl.yaw), Math.cos(ctrl.yaw)], d = [list[2].x - list[0].x, list[2].z - list[0].z]; if (f[0] * d[0] + f[1] * d[1] < 0) { const first = list[0]; list = [first, ...list.slice(1).reverse()]; } }
  settle(ctx, list, 1.6, 0.8);
  const rt = trackFromSamples(list, sp.closed, 'ribbon'); rt.ribbon = e; return rt;
}

// Roads (parts/road.js), free or carpets: one that comes round to its beginning, or several laid end to end
function fromRoads(ctrl, ctx, named) {
  const laid = (ctx.worldRef || ctx.world?.worldRef)?._roads?.roads || []; if (!laid.length) return null;
  const left = laid.filter((r) => r.line.at.some((q) => !q.gone)), routes = [], turned = (q) => ({ ...q, t: q.t.map((v) => -v), l: q.l.map((v) => -v) }), gap = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  while (left.length) { const r = left.shift(); let at = r.line.at.slice(), closed = r.line.closed; const of = [r];
    for (let go = !closed; go;) { go = false; for (let i = 0; i < left.length && !go; i++) { const A = left[i].line.at; if (left[i].line.closed) continue; const end = at.at(-1), start = at[0], rev = () => A.slice().reverse().map(turned);
      if (gap(end, A[0]) < 1.5) at = at.concat(A); else if (gap(end, A.at(-1)) < 1.5) at = at.concat(rev()); else if (gap(start, A.at(-1)) < 1.5) at = A.concat(at); else if (gap(start, A[0]) < 1.5) at = rev().concat(at); else continue; of.push(left.splice(i, 1)[0]); go = true; } }
    if (!closed && at.length > 8 && gap(at[0], at.at(-1)) < 1.5) closed = true; routes.push({ at, closed, of }); }
  const far = (r) => r.at.reduce((d, q) => Math.min(d, Math.hypot(q.p[0] - ctrl.pos.x, q.p[1] - ctrl.pos.y, q.p[2] - ctrl.pos.z)), 1e9), name = (r) => r.of.some((q) => q.part.props?.name === named);
  const best = (named && routes.find(name)) || routes.map((r) => ({ r, d: far(r) + (r.closed ? 0 : 8) })).filter((x) => x.d < 48).sort((a, b) => a.d - b.d)[0]?.r; if (!best) return null;
  let list = []; for (const q of best.at) { const l = list.at(-1); if (l && Math.hypot(q.p[0] - l.x, q.p[1] - l.y, q.p[2] - l.z) < 0.5) continue; list.push({ x: q.p[0], y: q.p[1], z: q.p[2], hw: q.h, nx: q.u[0], ny: q.u[1], nz: q.u[2], steep: q.u[1] < 0.75 }); } if (list.length < 8) return null;
  const f = [Math.sin(ctrl.yaw), Math.cos(ctrl.yaw)], way = (i) => { const a = list[i], b = list[Math.min(list.length - 1, i + 2)]; return f[0] * (b.x - a.x) + f[1] * (b.z - a.z); };
  if (best.closed) { const a = list[0], b = list.at(-1); if (Math.hypot(a.x - b.x, a.z - b.z) < 0.5) list.pop(); let bi = 0, bd = Infinity; list.forEach((q, i) => { const d = (q.x - ctrl.pos.x) ** 2 + (q.y - ctrl.pos.y) ** 2 + (q.z - ctrl.pos.z) ** 2; if (d < bd) { bd = d; bi = i; } }); list = list.slice(bi).concat(list.slice(0, bi)); if (way(0) < 0) list = [list[0], ...list.slice(1).reverse()]; }
  else if (Math.hypot(list[0].x - ctrl.pos.x, list[0].z - ctrl.pos.z) > Math.hypot(list.at(-1).x - ctrl.pos.x, list.at(-1).z - ctrl.pos.z)) list.reverse();
  const rt = trackFromSamples(list, best.closed, 'road'); rt.roads = best.of.map((r) => r.part.id);
  if (list.some((q) => q.steep)) { const n = list.length, at3 = (i) => list[best.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))], kg = list.map((q, i) => { const a = at3(i - 2), b = at3(i + 2), d1 = [q.x - a.x, q.y - a.y, q.z - a.z], d2 = [b.x - q.x, b.y - q.y, b.z - q.z], l1 = Math.hypot(...d1) || 1, l2 = Math.hypot(...d2) || 1, x = d2.map((v, k) => v / l2 - d1[k] / l1), t = d1.map((v) => v / l1), l = [q.ny * t[2] - q.nz * t[1], q.nz * t[0] - q.nx * t[2], q.nx * t[1] - q.ny * t[0]]; return (x[0] * l[0] + x[1] * l[1] + x[2] * l[2]) * 2 / (l1 + l2); }); rt.applySurface(kg, list.map((q) => q.steep), list.map((q) => (q.steep ? 11 : 0))); }
  return rt;
}

// pick the race centreline for a controller entity
export function findTrack(ctx, ctrl) {
  const props = ctrl?.part?.props || {};
  const width = clamp(+props.width || 12, 4, 40);
  // 1) W3-02 track (named or the first one)
  const kt = ctx.kits?.kart?.track;
  if (kt && props.source !== 'checkpoints') {
    let t = null;
    try { t = (props.trackName && kt.get?.(props.trackName)) || kt.getTrack?.(props.trackName || undefined) || kt.tracks?.()?.[0] || kt.track || null; } catch (e) { t = null; }
    const rt = fromKit(t); if (rt) return rt;
  }
  const ents = (ctx.entities || []).filter((e) => e.alive !== false);
  // 2) kart_checkpoint parts, by index (each one may set its own width)
  const cps = ents.filter((e) => e.part?.type === 'kart_checkpoint').sort((a, b) => (+a.part.props?.index || 0) - (+b.part.props?.index || 0));
  if (cps.length >= 2) {
    const pts = [ctrl.pos.clone(), ...cps.map((e) => e.pos.clone())];
    const widths = [width, ...cps.map((e) => clamp(+e.part.props?.width || width, 4, 40))];
    const closed = props.closed !== false && props.layout !== 'sprint';
    const rt = trackFromPoints(pts, { closed, widths, width, source: 'checkpoints' }); if (rt) return rt;
  }
  // 3) a named path_track
  const pname = String(props.path || '').trim();
  if (pname && ctx.motion?.track) {
    let P = null; try { P = ctx.motion.track(pname); } catch (e) { P = null; }
    if (P && P.length > 8) {
      const n = Math.max(24, Math.min(400, Math.round(P.length / 3))), pts = [];
      for (let i = 0; i < n; i++) pts.push(P.at((i / n) * P.length, new THREE.Vector3()).clone());
      // start the path at the point nearest the controller
      let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = p.distanceToSquared(ctrl.pos); if (d < bd) { bd = d; bi = i; } });
      const rot = pts.slice(bi).concat(pts.slice(0, bi));
      const rt = trackFromPoints(rot, { closed: P.closed !== false, width, source: 'path' }); if (rt) return rt;
    }
  }
  { const rt = fromRoads(ctrl, ctx, pname); if (rt) return rt; }
  // 4) a closed road / track ribbon (terrain_ribbon): the nearest one to the controller (or the one named by the controller)
  const ribs = ents.filter((e) => e.part?.type === 'terrain_ribbon' && ['road', 'track', 'bridge', 'halfpipe', 'trench'].includes(e.part.props?.profile || 'road'));
  if (ribs.length) {
    const named = pname ? ribs.find((e) => e.part.props?.name === pname || e.part.props?.$group === pname) : null;
    const pick = named || ribs.map((e) => ({ e, d: ribbonDist(e, ctrl.pos) })).filter((x) => x.d < 40).sort((a, b) => a.d - b.d)[0]?.e;
    const rt = pick ? fromRibbon(pick, ctrl, ctx) : null; if (rt) return rt;
  }
  // 5) Grand Circuit race rings (unifies the on-foot circuit)
  const rings = ents.filter((e) => e.part?.type === 'race_ring').sort((a, b) => (+a.part.props?.index || 1) - (+b.part.props?.index || 1));
  if (rings.length >= 2) { const rt = trackFromPoints([ctrl.pos.clone(), ...rings.map((e) => e.pos.clone())], { closed: true, width, source: 'rings' }); if (rt) return rt; }
  // 6) fallback oval ahead of the controller (so rivals still drive)
  return ovalTrack(ctrl.pos, ctrl.yaw, width, 60, 22);
}
export { UP };
