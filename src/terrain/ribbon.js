// V1-08 Terrain. terrain_ribbon data: a cross-section (profile) swept along a smooth 3D path with per-node width / bank / roll.
// Pure math (three.js-free); the mesh is built by gfx/curvekit.js sweepProfileGeo, colliders here. Basis of kart tracks (Wave 3
// track physics will run in ribbon-surface coordinates using samplePath / ribbonFrames).
//
// props: pts [[x,y,z],...] (local metres, >= 2), closed, nodes [{w?, bank?, roll?}] (per point, degrees), profile, width, thick,
//   height (walls / rails / pipe), autoBank 0..100 (%), supports 'none'|'pillars'|'fill', smooth (true: centripetal Catmull-Rom).
// ribbonSpec(props, {maxSamples}) -> spec {pts, closed, nodes, profile, width, thick, height, autoBank, supports, path, frames}
// samplePath(pts, {closed, smooth, spacing, maxSamples}) -> {P: [[x,y,z]], T: [[x,y,z]], S: [s], length, nodeS: [s per pt], n}
// ribbonFrames(path, {nodes, autoBank, closed, width}) -> {R, U, W, bank} arrays per sample (R right, U up, unit vectors)
// profileLoops(name, w, thick, height) -> [{pts: [[l, y]], closed, top: [bool per segment], inner?}]  clockwise loops in (l, y)
//   (l along R, y along U). top segments get the top material and are walkable.
// topAtLateral(loops, l) -> height of the walkable top at lateral offset l (max over top segments, clamped at the ends)
// ribbonColliders(spec, {flags, maxColliders}) -> ColliderDesc[]  chains of circular prisms whose top()/bottom() follow the swept
//   surface (banked roads, half-pipes, tube floor + ceiling, walls). Sections rolled past 50 degrees (loops, corkscrews) and
//   near-vertical path pieces get no collider: they are for kart physics (Wave 3).
// ribbonBounds(spec) -> {min:[x,y,z], max:[x,y,z]}; ribbonSize(spec) -> [w, h, d] centred (for def.sizeFor).
export const RIBBON_PROFILES = ['road', 'bridge', 'wall', 'fence', 'halfpipe', 'tube', 'slide', 'trench', 'track'];
const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DEG = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const DEFAULT_RIBBON_PTS = [[0, 0.5, -14], [-4, 0.5, -5], [4, 1.5, 5], [0, 2.5, 14]];

export function cleanPts(pts) {
  const out = [];
  if (Array.isArray(pts)) for (const p of pts) { if (!Array.isArray(p)) continue; const x = +p[0], y = +p[1], z = +p[2]; if (![x, y, z].every(Number.isFinite)) continue; const l = out[out.length - 1]; if (l && Math.hypot(l[0] - x, l[1] - y, l[2] - z) < 0.05) continue; out.push([x, y, z]); if (out.length >= 512) break; }
  return out.length >= 2 ? out : DEFAULT_RIBBON_PTS.map((p) => [...p]);
}

// centripetal Catmull-Rom point between p1 and p2
function crPoint(p0, p1, p2, p3, t) {
  const tj = (a, b) => Math.max(1e-4, Math.pow(len(sub(b, a)), 0.5));
  const t0 = 0, t1 = t0 + tj(p0, p1), t2 = t1 + tj(p1, p2), t3 = t2 + tj(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => add(mul(a, (tb - u) / (tb - ta)), mul(b, (u - ta) / (tb - ta)));
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}

export function samplePath(ptsIn, { closed = false, smooth = true, spacing = 0.75, maxSamples = 2000 } = {}) {
  const pts = cleanPts(ptsIn); const m = pts.length; const segs = closed ? m : m - 1;
  const get = (i) => (closed ? pts[((i % m) + m) % m] : pts[clamp(i, 0, m - 1)]);
  const ext = (i) => { // phantom end points for open paths (mirror)
    if (closed || (i >= 0 && i < m)) return get(i);
    return i < 0 ? sub(mul(pts[0], 2), pts[1]) : sub(mul(pts[m - 1], 2), pts[m - 2]);
  };
  // dense pre-sampling to measure arc length
  const fine = []; const fineNode = [];
  for (let s = 0; s < segs; s++) {
    const a = get(s), b = get(s + 1); const L = len(sub(b, a)); const k = Math.max(2, Math.min(64, Math.ceil(L / 0.25)));
    fineNode.push(fine.length);
    for (let i = 0; i < k; i++) fine.push(smooth && m > 2 ? crPoint(ext(s - 1), a, b, ext(s + 2), i / k) : add(a, mul(sub(b, a), i / k)));
  }
  fineNode.push(fine.length); fine.push(closed ? [...get(0)] : [...get(m - 1)]);
  const cum = [0]; for (let i = 1; i < fine.length; i++) cum.push(cum[i - 1] + len(sub(fine[i], fine[i - 1])));
  const length = cum[cum.length - 1];
  const n = Math.max(2, Math.min(maxSamples, Math.ceil(length / Math.max(0.05, spacing)) + 1));
  const P = [], S = []; let j = 1;
  for (let i = 0; i < n; i++) {
    const s = (length * i) / (n - 1); while (j < cum.length - 1 && cum[j] < s) j++;
    const k = (s - cum[j - 1]) / Math.max(1e-9, cum[j] - cum[j - 1]); P.push(add(fine[j - 1], mul(sub(fine[j], fine[j - 1]), clamp(k, 0, 1)))); S.push(s);
  }
  const T = P.map((p, i) => {
    let a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
    if (closed && (i === 0 || i === n - 1)) { a = P[n - 2]; b = P[1]; }
    return norm(sub(b, a));
  });
  const nodeS = fineNode.slice(0, closed ? m : m).map((fi) => cum[Math.min(fi, cum.length - 1)]);
  if (!closed) nodeS[m - 1] = length;
  return { P, T, S, length, nodeS, n, closed };
}

export function ribbonFrames(path, { nodes = [], autoBank = 0, closed = false, width = 4 } = {}) {
  const { P, T, S, n, nodeS } = path;
  const steep = T.some((t) => Math.abs(t[1]) > 0.97);
  const R = new Array(n), U = new Array(n);
  if (!steep) for (let i = 0; i < n; i++) { const r = norm(cross([0, 1, 0], T[i])); R[i] = r; U[i] = norm(cross(T[i], r)); }
  else { // rotation-minimising frames (double reflection), start from a world-up frame
    let r0 = cross([0, 1, 0], T[0]); if (len(r0) < 1e-3) r0 = [1, 0, 0]; R[0] = norm(r0); U[0] = norm(cross(T[0], R[0]));
    for (let i = 0; i < n - 1; i++) {
      const v1 = sub(P[i + 1], P[i]); const c1 = dot(v1, v1) || 1e-9;
      const rL = sub(R[i], mul(v1, (2 / c1) * dot(v1, R[i]))), tL = sub(T[i], mul(v1, (2 / c1) * dot(v1, T[i])));
      const v2 = sub(T[i + 1], tL); const c2 = dot(v2, v2) || 1e-9;
      R[i + 1] = norm(sub(rL, mul(v2, (2 / c2) * dot(v2, rL)))); U[i + 1] = norm(cross(T[i + 1], R[i + 1]));
    }
  }
  // per-node params, smoothstep-blended between nodes
  const m = nodeS.length; const nodeVal = (k, key, d) => fin(+(nodes[((k % m) + m) % m]?.[key]), d);
  const param = (s, key, d) => {
    if (m < 2) return nodeVal(0, key, d);
    let k = 0; while (k < m - 1 && nodeS[k + 1] < s) k++;
    const s0 = nodeS[k], s1 = k + 1 < m ? nodeS[k + 1] : path.length; const t = clamp((s - s0) / Math.max(1e-6, s1 - s0), 0, 1); const e = t * t * (3 - 2 * t);
    const a = nodeVal(k, key, d), b = k + 1 < m ? nodeVal(k + 1, key, d) : closed ? nodeVal(0, key, d) : a; return a + (b - a) * e;
  };
  const W = new Array(n), bank = new Array(n);
  const ab = clamp(fin(+autoBank, 0), 0, 100) / 100;
  // signed horizontal curvature -> auto bank (outer edge up), smoothed
  const kap = new Array(n).fill(0);
  if (ab > 0) for (let i = 1; i < n - 1; i++) { const ds = Math.max(1e-3, S[i + 1] - S[i - 1]); const dT = sub(T[i + 1], T[i - 1]); kap[i] = dot(dT, R[i]) / ds; }
  const kS = kap.map((_, i) => { let s = 0, c = 0; for (let k = -6; k <= 6; k++) { const j = i + k; if (j < 0 || j >= n) continue; s += kap[j]; c++; } return s / c; });
  for (let i = 0; i < n; i++) {
    W[i] = Math.max(0.5, param(S[i], 'w', width));
    const auto = ab > 0 ? -Math.sign(kS[i]) * Math.min(35 * DEG, Math.atan((22 * 22 * Math.abs(kS[i])) / 25)) * ab : 0;
    const b = param(S[i], 'bank', 0) * DEG + param(S[i], 'roll', 0) * DEG + auto; bank[i] = b;
    if (b) { const c = Math.cos(b), s = Math.sin(b); const r = R[i], u = U[i]; R[i] = norm(add(mul(r, c), mul(u, s))); U[i] = norm(sub(mul(u, c), mul(r, s))); }
  }
  return { R, U, W, bank };
}

function arc(cx, cy, r, a0, a1, k) { const out = []; for (let i = 0; i <= k; i++) { const a = a0 + ((a1 - a0) * i) / k; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return out; }
// Loops are clockwise in (l, y) => normals point out of the solid. Every loop is closed (last point joins the first).
export function profileLoops(name, w = 4, thick = 0.5, height = 1) {
  const h = w / 2, T = Math.max(0.1, thick), H = Math.max(0.2, height);
  const loop = (pts, topIdx, inner = false) => ({ pts, closed: true, top: pts.map((_, i) => topIdx.includes(i)), inner });
  switch (name) {
    case 'bridge': return [loop([[-h - 0.25, H], [-h, H], [-h, 0], [h, 0], [h, H], [h + 0.25, H], [h + 0.25, -T], [-h - 0.25, -T]], [2, 0, 4])];
    case 'wall': return [loop([[-h, H], [h, H], [h, 0], [-h, 0]], [0])];
    case 'fence': return [loop([[-0.06, H], [0.06, H], [0.06, H - 0.12], [-0.06, H - 0.12]], [])];
    case 'halfpipe': case 'slide': {
      const R = name === 'slide' ? h : Math.min(H, h * 0.8); const wallTop = name === 'slide' ? R * 0.75 : R;
      const left = arc(-h + R, R, R, Math.PI, Math.PI * 1.5, 8).filter((p) => p[1] <= wallTop + 1e-6); const right = arc(h - R, R, R, Math.PI * 1.5, Math.PI * 2, 8).filter((p) => p[1] <= wallTop + 1e-6);
      if (left[0][1] < wallTop) left.unshift([left[0][0], wallTop]); if (right[right.length - 1][1] < wallTop) right.push([right[right.length - 1][0], wallTop]);
      const lipL = left[0][0] - 0.3, lipR = right[right.length - 1][0] + 0.3;
      const pts = [[lipL, wallTop], ...left, ...right, [lipR, wallTop], [lipR, -T], [lipL, -T]];
      const top = []; for (let i = 0; i < left.length + right.length + 1; i++) top.push(i);
      return [loop(pts, top)];
    }
    case 'tube': {
      const R = h, k = 24; const outer = arc(0, R, R + T, Math.PI / 2, Math.PI / 2 - Math.PI * 2, k).slice(0, k); // clockwise
      const inner = arc(0, R, R, -Math.PI / 2, Math.PI * 1.5, k).slice(0, k); // counter-clockwise: normals face the bore
      // walkable = lower half of the bore
      const top = inner.map((p, i) => { const q = inner[(i + 1) % k]; return p[1] < R * 0.9 && q[1] < R * 0.9; });
      return [{ pts: outer, closed: true, top: outer.map(() => false) }, { pts: inner, closed: true, top, inner: true }];
    }
    case 'trench': {
      const D = Math.max(0.5, H), rim = 1.5; const r = Math.min(D * 0.6, h * 0.6);
      const l = arc(-h + r, -D + r, r, Math.PI, Math.PI * 1.5, 5), rr = arc(h - r, -D + r, r, Math.PI * 1.5, Math.PI * 2, 5);
      const pts = [[-h - rim, 0], [-h, 0], ...l, ...rr, [h, 0], [h + rim, 0], [h + rim, -D - T], [-h - rim, -D - T]];
      const top = []; for (let i = 0; i < pts.length - 3; i++) top.push(i);
      return [loop(pts, top)];
    }
    case 'track': case 'road': default: {
      const kb = name === 'track' ? 0.6 : 0.35, kh = 0.08;
      return [loop([[-h - kb, kh], [-h, 0], [h, 0], [h + kb, kh], [h + kb, -T], [-h - kb, -T]], [0, 1, 2])];
    }
  }
}
const tops = new WeakMap(); // the upper edges of a cross-section: [lowest l, highest l, start l, start y, rise, run, end y] each, looked up very often
export function topAtLateral(loops, l) {
  let E = tops.get(loops);
  if (!E) {
    const e = []; for (const lp of loops) { const p = lp.pts, k = p.length; for (let i = 0; i < k; i++) if (lp.top[i]) { const a = p[i], b = p[(i + 1) % k], d = b[0] - a[0]; e.push(Math.min(a[0], b[0]), Math.max(a[0], b[0]), a[0], a[1], b[1] - a[1], d, b[1]); } }
    tops.set(loops, E = new Float64Array(e));
  }
  let best = -Infinity;
  for (let i = 0; i < E.length; i += 7) if (l >= E[i] - 1e-6 && l <= E[i + 1] + 1e-6 && E[i + 1] - E[i] > 1e-6) { const y = E[i + 3] + E[i + 4] * ((l - E[i + 2]) / E[i + 5]); if (y > best) best = y; }
  if (best > -Infinity) return best;
  let nearest = null, nd = Infinity;
  for (let i = 0; i < E.length; i += 7) { const da = Math.abs(E[i + 2] - l), db = Math.abs(E[i + 2] + E[i + 5] - l); if (da < nd) { nd = da; nearest = E[i + 3]; } if (db < nd) { nd = db; nearest = E[i + 6]; } }
  return nearest ?? 0;
}
export function bottomAtLateral(loops, l) {
  let best = null;
  for (const lp of loops) {
    if (!lp.bot) continue; const p = lp.pts, k = p.length;
    for (let i = 0; i < k; i++) {
      if (!lp.bot[i]) continue; const a = p[i], b = p[(i + 1) % k];
      const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
      if (l >= lo - 1e-6 && l <= hi + 1e-6 && hi - lo > 1e-6) { const y = a[1] + ((b[1] - a[1]) * (l - a[0])) / (b[0] - a[0]); best = best == null ? y : Math.min(best, y); }
    }
  }
  return best;
}
const hasBot = (loops) => loops.some((lp) => Array.isArray(lp.bot));
function lateralSpan(loops) { let lo = Infinity, hi = -Infinity; for (const lp of loops) for (const [l] of lp.pts) { lo = Math.min(lo, l); hi = Math.max(hi, l); } return [lo, hi]; }

export function ribbonSpec(props = {}, { maxSamples = 1600, spacing } = {}) {
  const profile = RIBBON_PROFILES.includes(props.profile) ? props.profile : 'road';
  const defaultW = { road: 6, bridge: 4, wall: 1, fence: 0.2, halfpipe: 8, tube: 4, slide: 3, trench: 4, track: 10 }[profile];
  const width = clamp(fin(+props.width, defaultW), 0.2, 128);
  const thick = clamp(fin(+props.thick, profile === 'wall' ? 0 : 0.5), 0, 32);
  const height = clamp(fin(+props.height, { wall: 3, fence: 1.1, halfpipe: 3, bridge: 1, trench: 2, tube: 0, slide: 1 }[profile] ?? 1), 0.2, 128);
  const closed = !!props.closed, smooth = props.smooth !== false;
  const pts = cleanPts(props.pts);
  const nodes = Array.isArray(props.nodes) ? props.nodes.map((q) => (q && typeof q === 'object' ? q : {})) : [];
  const path = samplePath(pts, { closed, smooth, spacing: spacing ?? clamp(width / 8, 0.5, 2), maxSamples });
  const frames = ribbonFrames(path, { nodes, autoBank: props.autoBank ?? 0, closed, width });
  const supports = ['none', 'pillars', 'fill'].includes(props.supports) ? props.supports : profile === 'bridge' ? 'pillars' : 'none';
  return { profile, width, thick, height, closed, smooth, pts, nodes, path, frames, supports, autoBank: props.autoBank ?? 0 };
}
// spec.loops (optional): the exact cross-section as loops (same format as profileLoops) or a function (i) -> loops, for callers whose
// surface is not one of the named profiles (kart bowl / halfpipe sections): colliders then follow the drawn section (p1_collide)
export const loopsFor = (spec, i) => (spec.loops ? (typeof spec.loops === 'function' ? spec.loops(i) : spec.loops) : profileLoops(spec.profile, spec.frames.W[i], spec.thick || 0.5, spec.height));

export function ribbonBounds(spec) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const { P } = spec.path, { R, U } = spec.frames; const step = Math.max(1, Math.floor(P.length / 400));
  for (let i = 0; i < P.length; i += step) {
    for (const lp of loopsFor(spec, i)) for (const [l, y] of lp.pts) { const q = add(P[i], add(mul(R[i], l), mul(U[i], y))); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); } }
  }
  if (spec.supports !== 'none') mn[1] = Math.min(mn[1], 0);
  return { min: mn, max: mx };
}
export function ribbonSize(spec) { const b = ribbonBounds(spec); return [Math.max(0.5, 2 * Math.max(Math.abs(b.min[0]), Math.abs(b.max[0]))), Math.max(0.5, b.max[1] - Math.min(0, b.min[1])), Math.max(0.5, 2 * Math.max(Math.abs(b.min[2]), Math.abs(b.max[2])))]; }

// ------------------------------------------------------------------ colliders
export function ribbonColliders(spec, { flags = {}, maxColliders = 1500 } = {}) {
  const { P } = spec.path, { R, U, W, bank } = spec.frames; const n = P.length;
  const out = [];
  const isTube = spec.profile === 'tube', isWall = spec.profile === 'wall' || spec.profile === 'fence';
  // surface height (local y) at local (x, z) near sample window [a, b]
  // (plain numbers in one reused record: a ribbon in a turned gravity is asked this many thousands of times a frame)
  const Q = { cy: 0, ry: 0, uy: 0, w: 0, l: 0, past: false, x: NaN, z: NaN, a: -1, b: -1 };
  const project = (x, z, a, b) => {
    if (x === Q.x && z === Q.z && a === Q.a && b === Q.b) return Q; Q.x = x; Q.z = z; Q.a = a; Q.b = b; // the top and the underside of one spot are asked for together
    let best = Infinity, i = a, t = 0, braw = 0;
    for (let j = a; j < b; j++) {
      const p = P[j], q = P[j + 1]; const dx = q[0] - p[0], dz = q[2] - p[2]; const L2 = dx * dx + dz * dz || 1e-9;
      const raw = ((x - p[0]) * dx + (z - p[2]) * dz) / L2, c = raw < 0 ? 0 : raw > 1 ? 1 : raw; const ex = p[0] + dx * c - x, ez = p[2] + dz * c - z; const d = ex * ex + ez * ez;
      if (d < best) { best = d; i = j; t = c; braw = (raw - c) * Math.sqrt(L2); }
    }
    const A = P[i], B = P[i + 1], r0 = R[i], r1 = R[i + 1], u0 = U[i], u1 = U[i + 1];
    const cx = A[0] + (B[0] - A[0]) * t, cz = A[2] + (B[2] - A[2]) * t;
    let rx = r0[0] + (r1[0] - r0[0]) * t, ry = r0[1] + (r1[1] - r0[1]) * t, rz = r0[2] + (r1[2] - r0[2]) * t; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const ux = u0[0] + (u1[0] - u0[0]) * t, uy = u0[1] + (u1[1] - u0[1]) * t, uz = u0[2] + (u1[2] - u0[2]) * t, ul = Math.hypot(ux, uy, uz) || 1;
    const rxz = Math.hypot(rx, rz) || 1e-6;
    Q.cy = A[1] + (B[1] - A[1]) * t; Q.ry = ry; Q.uy = uy / ul; Q.w = W[i] + (W[i + 1] - W[i]) * t; Q.l = ((x - cx) * rx + (z - cz) * rz) / (rxz * rxz);
    // p1_collide: past either END of the ribbon (not just of this window) there is no surface: a disc overhanging the end must
    // not extrapolate the end height flat (a box floating over the next sloped piece / over thin air past a loop's exit)
    Q.past = (i === 0 && braw < -0.02) || (i === n - 2 && braw > 0.02);
    return Q;
  };
  const spacingBase = Math.max(0.3, Math.min(...W.map((w) => w)) / 3);
  const totalLen = spec.path.length; let spacing = Math.max(spacingBase, totalLen / maxColliders);
  if (isWall) spacing = Math.max(Math.max(0.1, spec.width) * 0.9, totalLen / maxColliders);
  const k = Math.max(1, Math.ceil(totalLen / spacing));
  const sIdx = (s) => { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (spec.path.S[m] < s) lo = m; else hi = m; } return lo; };
  for (let c = 0; c <= k; c++) {
    const s = Math.min(totalLen, (totalLen * c) / k); const i = Math.min(n - 1, sIdx(s));
    // rolled / near-vertical: kart physics only (karts ignore track colliders on the track). p1_collide: an UPSIDE-DOWN stretch
    // (loop / corkscrew crown, inverted road) is solid like any slab seen from above: its back is the top, the deck the underside
    const inv = U[i][1] <= -0.55;
    if (!inv && (Math.abs(bank[i]) > 50 * DEG || U[i][1] < 0.55)) continue;
    const loops = loopsFor(spec, i); const [lo, hi] = lateralSpan(loops);
    const rr = isWall ? Math.max(0.08, (hi - lo) / 2) : Math.max(Math.abs(lo), Math.abs(hi)) * Math.max(0.3, Math.hypot(R[i][0], R[i][2]));
    const cx = P[i][0] + R[i][0] * ((lo + hi) / 2) * (isWall ? 1 : 0), cz = P[i][2] + R[i][2] * ((lo + hi) / 2) * (isWall ? 1 : 0);
    // window of samples covering this circle
    const sA = sIdx(Math.max(0, s - rr - spacing)), sB = Math.min(n - 1, sIdx(Math.min(totalLen, s + rr + spacing)) + 1);
    // y range over the window
    let y0 = Infinity, y1 = -Infinity;
    for (let j = sA; j <= sB; j++) for (const lp of loopsFor(spec, j)) for (const [l, y] of lp.pts) { const yy = P[j][1] + R[j][1] * l + U[j][1] * y; y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
    if (spec.supports === 'fill') y0 = Math.min(y0, 0);
    if (!(y1 > y0)) continue;
    const a = sA, b = Math.max(sA + 1, sB);
    const L = loopsFor(spec, Math.min(n - 1, a)), [plo, phi] = lateralSpan(L), under = hasBot(L), least = under ? Math.min(...L.flatMap((lp) => lp.pts.map((q) => q[1]))) : 0;
    const surf = (x, z, which) => {
      const q = project(x, z, a, b), l = clamp(q.l, plo, phi);
      if (q.past) return null;
      let yl;
      if (isTube) { // p1_collide: the outside follows the outer circle (was a flat lid at the crown: a box over a round pipe)
        const Rb = q.w / 2, Ro = Rb + (spec.thick || 0); const ll = clamp(l, -Rb, Rb); const dz = Math.sqrt(Math.max(0, Rb * Rb - ll * ll)), dzo = Math.sqrt(Math.max(0, Ro * Ro - l * l));
        yl = which === 'floorTop' ? Rb - dz : which === 'floorBot' ? Rb - dzo : which === 'ceilBot' ? Rb + dz : Rb + dzo;
      }
      else if (which === 'bottom' && under) { const b = bottomAtLateral(L, l); yl = b == null ? least : b; } // shell: inner curve / down to its feet
      else if (which === 'bottom') yl = isWall ? 0 : topAtLateral(L, l) - Math.max(0.2, spec.thick || 0.5);
      else yl = isWall ? spec.height : topAtLateral(L, l);
      return q.cy + q.ry * l + q.uy * yl;
    };
    const H = y1 - y0; const ox = cx, oz = cz;
    // a column past the ribbon's ends gets top = bottom = base (no solid there)
    const frac = (x, z, which) => { const y = surf(x, z, which); return y == null ? 0 : (y - y0) / H; };
    const mk = (topW, botW) => ({ shape: 'cyl', offset: [ox, y0, oz], radius: rr, h: H, top: (u, v) => frac(ox + u * rr, oz + v * rr, topW), bottom: botW ? (u, v) => frac(ox + u * rr, oz + v * rr, botW) : (u, v) => 0, flags: { solid: true, ...flags } });
    if (isTube) { out.push(mk('floorTop', 'floorBot')); out.push(mk('ceilTop', 'ceilBot')); }
    else if (inv) out.push(mk('bottom', 'top'));
    else out.push(mk('top', spec.supports === 'fill' || isWall ? null : 'bottom'));
  }
    return out;
}
