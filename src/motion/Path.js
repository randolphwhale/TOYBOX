// Wave 1 Motion stream (V1-05). Pure module: no THREE scene, no ctx. See CONTRACTS3.md section 3.
// A Path is an arc-length parameterised curve through control points, in metres (s = distance along the path, 0..length).
//
//   makePath(spec) -> Path
//   spec = { pts: [[x,y,z], ...]        >= 1 points ({x,y,z} objects accepted; 1 point = a degenerate path of length 0)
//            closed?: false             true joins the last point back to the first (s wraps modulo length); needs >= 3 points
//            curve?: 'line'|'smooth'|'round'   line = polyline (exact); smooth = centripetal Catmull-Rom through every point;
//                                       round = polyline with corners filleted by circular arcs (radius spec.radius ?? 1,
//                                       shrunk so a fillet never eats more than half of a neighbouring segment)
//            radius?: 1
//            nodes?: [{ wait?:0 (s), speedMul?:1, signal?:'' (channel pulsed on arrival), name?:'' }]  one per point (sparse ok)
//            sharp?: number[]           (smooth / round) indices of control points kept as hard corners }
//   Path = {
//     length, closed, curve, pts (normalised copy, [x,y,z][]),
//     nodeS: number[]                  arc length at each control point (nodeS[0] = 0; round: middle of the fillet arc;
//                                      closed: the closing point is s = length, i.e. node 0 again)
//     nodes: [{wait, speedMul, signal, name}] same length as pts (defaults filled)
//     at(s, out?)        -> point at s ({x,y,z} or THREE.Vector3: a plain object is created when out is omitted).
//                           s is clamped (open) or wrapped (closed).
//     tangentAt(s, out?) -> unit tangent at s (same out convention). Degenerate path -> (0,0,1).
//     curvatureAt(s)     -> signed horizontal curvature (1/m, + = turning left seen from above) for banking
//     nearest(p)         -> { s, dist, point:{x,y,z} } closest point to p ({x,y,z} | [x,y,z])
//     segmentAt(s)       -> index i of the control segment containing s (nodeS[i] <= s < nodeS[i+1])
//     sample(step = 0.5) -> [[x,y,z], ...] points every `step` metres (+ the end) for drawing (editor, rails, beads)
//     bounds()           -> {min:[x,y,z], max:[x,y,z]}
//     wrap(s)            -> s clamped / wrapped exactly like at() does
//   }
// Arc length: line paths are exact; smooth / round paths are tessellated (<= 0.2 m chords, max 96 per segment) and
// interpolated linearly in s, which keeps speed constant to well under 1%.
const v3 = (p) => (Array.isArray(p) ? [+p[0] || 0, +p[1] || 0, +p[2] || 0] : p && typeof p === 'object' ? [+p.x || 0, +p.y || 0, +p.z || 0] : [0, 0, 0]);
const put = (out, x, y, z) => { if (!out) return { x, y, z }; if (typeof out.set === 'function') return out.set(x, y, z); out.x = x; out.y = y; out.z = z; return out; };
const dist3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const CURVES = ['line', 'smooth', 'round'];

export function normalizeNodes(nodes, n) {
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const q = (Array.isArray(nodes) && nodes[i] && typeof nodes[i] === 'object') ? nodes[i] : {};
    const sm = +q.speedMul;
    out[i] = { wait: Math.max(0, Math.min(600, +q.wait || 0)), speedMul: Number.isFinite(sm) && sm > 0 ? Math.min(20, Math.max(0.05, sm)) : 1, signal: typeof q.signal === 'string' ? q.signal : '', name: typeof q.name === 'string' ? q.name : '' };
  }
  return out;
}

// centripetal Catmull-Rom point between p1 and p2 (t in 0..1)
function catmull(p0, p1, p2, p3, t, out) {
  const a = 0.5;
  const d01 = Math.max(1e-4, Math.pow(dist3(p0, p1), a)), d12 = Math.max(1e-4, Math.pow(dist3(p1, p2), a)), d23 = Math.max(1e-4, Math.pow(dist3(p2, p3), a));
  for (let k = 0; k < 3; k++) {
    // Barry-Goldman pyramid with knot spacing d
    let m1 = (p2[k] - p1[k]) / d12 - (p2[k] - p0[k]) / (d01 + d12) + (p1[k] - p0[k]) / d01;
    let m2 = (p3[k] - p2[k]) / d23 - (p3[k] - p1[k]) / (d12 + d23) + (p2[k] - p1[k]) / d12;
    m1 *= d12; m2 *= d12;
    const c0 = p1[k], c1 = m1, c2 = -3 * p1[k] + 3 * p2[k] - 2 * m1 - m2, c3 = 2 * p1[k] - 2 * p2[k] + m1 + m2;
    out[k] = c0 + t * (c1 + t * (c2 + t * c3));
  }
  return out;
}

export function makePath(spec = {}) {
  const raw = Array.isArray(spec.pts) && spec.pts.length ? spec.pts : [[0, 0, 0]];
  // drop consecutive duplicates (zero-length segments break tangents); remember which input index each kept point came from
  const pts = []; const srcIdx = [];
  raw.forEach((p, i) => { const q = v3(p); if (!pts.length || dist3(pts[pts.length - 1], q) > 1e-6) { pts.push(q); srcIdx.push(i); } });
  let closed = !!spec.closed && pts.length > 2;
  if (closed && dist3(pts[0], pts[pts.length - 1]) < 1e-6) { pts.pop(); srcIdx.pop(); closed = pts.length > 2; }
  const curve = CURVES.includes(spec.curve) ? spec.curve : 'line';
  const rawNodes = Array.isArray(spec.nodes) ? srcIdx.map((i) => spec.nodes[i]) : null;
  const nodes = normalizeNodes(rawNodes, pts.length);
  const sharp = new Set(Array.isArray(spec.sharp) ? spec.sharp.map((i) => srcIdx.indexOf(i)).filter((i) => i >= 0) : []);
  const N = pts.length, segN = N < 2 ? 0 : closed ? N : N - 1;

  // ---- tessellate into a dense polyline P with node markers (index into P of each control point's s)
  const P = []; const nodeAt = new Array(N).fill(0);
  const tmp = [0, 0, 0];
  if (segN === 0) { P.push(pts[0].slice()); }
  else if (curve === 'line') {
    for (let i = 0; i < N; i++) { nodeAt[i] = P.length; P.push(pts[i].slice()); }
    if (closed) P.push(pts[0].slice());
  } else if (curve === 'smooth') {
    const get = (i) => (closed ? pts[((i % N) + N) % N] : i < 0 ? [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1], 2 * pts[0][2] - pts[1][2]] : i >= N ? [2 * pts[N - 1][0] - pts[N - 2][0], 2 * pts[N - 1][1] - pts[N - 2][1], 2 * pts[N - 1][2] - pts[N - 2][2]] : pts[i]);
    for (let i = 0; i < segN; i++) {
      const p1 = get(i), p2 = get(i + 1);
      // a sharp node behaves like an end point for its neighbours (tangent along the segment)
      const p0 = sharp.has(i) ? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1], 2 * p1[2] - p2[2]] : get(i - 1);
      const p3 = sharp.has((i + 1) % N) ? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1], 2 * p2[2] - p1[2]] : get(i + 2);
      const k = Math.max(4, Math.min(96, Math.ceil(dist3(p1, p2) / 0.2)));
      nodeAt[i] = P.length;
      for (let j = 0; j < k; j++) P.push(catmull(p0, p1, p2, p3, j / k, tmp).slice());
    }
    if (closed) P.push(pts[0].slice()); else { nodeAt[N - 1] = P.length; P.push(pts[N - 1].slice()); }
  } else { // round: fillet each corner
    const R = Math.max(0, Number.isFinite(+spec.radius) ? +spec.radius : 1);
    const corner = (i) => {
      const prev = pts[(i - 1 + N) % N], c = pts[i], next = pts[(i + 1) % N];
      if ((!closed && (i === 0 || i === N - 1)) || sharp.has(i) || R <= 0) return null;
      const a = [prev[0] - c[0], prev[1] - c[1], prev[2] - c[2]], b = [next[0] - c[0], next[1] - c[1], next[2] - c[2]];
      const la = Math.hypot(...a), lb = Math.hypot(...b); if (la < 1e-6 || lb < 1e-6) return null;
      for (let k = 0; k < 3; k++) { a[k] /= la; b[k] /= lb; }
      const cos = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), th = Math.acos(cos); // angle between legs
      if (th > Math.PI - 1e-3 || th < 1e-3) return null; // straight (or a U-turn spike)
      let r = R, t = r / Math.tan(th / 2); const tMax = Math.min(la, lb) * 0.5;
      if (t > tMax) { t = tMax; r = t * Math.tan(th / 2); }
      const pA = [c[0] + a[0] * t, c[1] + a[1] * t, c[2] + a[2] * t], pB = [c[0] + b[0] * t, c[1] + b[1] * t, c[2] + b[2] * t];
      const bis = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; const lbis = Math.hypot(...bis);
      const dc = r / Math.sin(th / 2); const cen = [c[0] + (bis[0] / lbis) * dc, c[1] + (bis[1] / lbis) * dc, c[2] + (bis[2] / lbis) * dc];
      return { pA, pB, cen, r, sweep: Math.PI - th };
    };
    const C = pts.map((_, i) => corner(i));
    const arc = (cn, steps) => { // points from pA to pB around cen (slerp of the radius vectors)
      const u = [cn.pA[0] - cn.cen[0], cn.pA[1] - cn.cen[1], cn.pA[2] - cn.cen[2]], w = [cn.pB[0] - cn.cen[0], cn.pB[1] - cn.cen[1], cn.pB[2] - cn.cen[2]];
      const out = []; const so = Math.sin(cn.sweep);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, k0 = so > 1e-6 ? Math.sin((1 - t) * cn.sweep) / so : 1 - t, k1 = so > 1e-6 ? Math.sin(t * cn.sweep) / so : t;
        out.push([cn.cen[0] + u[0] * k0 + w[0] * k1, cn.cen[1] + u[1] * k0 + w[1] * k1, cn.cen[2] + u[2] * k0 + w[2] * k1]);
      }
      return out;
    };
    const emitCorner = (i) => {
      const cn = C[i];
      if (!cn) { nodeAt[i] = P.length; P.push(pts[i].slice()); return; }
      const steps = Math.max(3, Math.min(48, Math.ceil((cn.r * cn.sweep) / 0.15)));
      const a = arc(cn, steps); const mid = steps >> 1;
      a.forEach((q, j) => { if (j === mid) nodeAt[i] = P.length; P.push(q); });
    };
    for (let i = 0; i < N; i++) emitCorner(i);
    if (closed) { // close through corner 0 again: its arc start was emitted first, so append from P[0]
      P.push(P[0].slice());
    }
  }
  // ---- cumulative arc length
  const M = P.length; const S = new Float64Array(M);
  for (let k = 1; k < M; k++) S[k] = S[k - 1] + dist3(P[k - 1], P[k]);
  const L = S[M - 1] || 0;
  const nodeS = nodeAt.map((k) => S[Math.min(k, M - 1)]);
  if (closed && curve === 'round' && nodeS.length) { // corner 0 may sit mid-arc: shift so node 0 is s = 0
    const s0 = nodeS[0];
    if (s0 > 0) {
      // rotate the polyline so it starts at node 0's point
      const k0 = nodeAt[0]; const Q = P.slice(k0, M - 1).concat(P.slice(0, k0 + 1));
      P.length = 0; P.push(...Q); const S2 = new Float64Array(P.length); for (let k = 1; k < P.length; k++) S2[k] = S2[k - 1] + dist3(P[k - 1], P[k]);
      return finish(P, S2, nodeS.map((s) => ((s - s0) % L + L) % L), nodes, pts, closed, curve);
    }
  }
  return finish(P, S, nodeS, nodes, pts, closed, curve);
}

function finish(P0, S0, nodeS, nodes, pts, closed, curve) {
  // drop zero-length steps (fillet ends meeting, duplicated closing points): they carry no arc length
  const P = [P0[0]], Sa = [0];
  for (let k = 1; k < P0.length; k++) if (S0[k] - Sa[Sa.length - 1] > 1e-9) { P.push(P0[k]); Sa.push(S0[k]); }
  const M = P.length, S = Sa, L = S[M - 1] || 0;
  nodeS[0] = 0;
  // vertex tangents (central differences; ends one-sided; closed wraps)
  const T = P.map(() => [0, 0, 1]);
  const D = []; // per-interval direction
  for (let k = 0; k < M - 1; k++) { const a = P[k], b = P[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1; D.push([dx / l, dy / l, dz / l]); }
  for (let k = 0; k < M; k++) {
    const a = D[k - 1] || (closed && D.length ? D[D.length - 1] : null), b = D[k] || (closed && D.length ? D[0] : null);
    if (a && b) { const x = a[0] + b[0], y = a[1] + b[1], z = a[2] + b[2], l = Math.hypot(x, y, z); T[k] = l > 1e-9 ? [x / l, y / l, z / l] : b.slice(); }
    else if (a) T[k] = a.slice(); else if (b) T[k] = b.slice();
  }
  const wrap = (s) => { s = +s || 0; if (!(L > 0)) return 0; if (closed) { s %= L; if (s < 0) s += L; return s; } return s < 0 ? 0 : s > L ? L : s; };
  const find = (s) => { let lo = 0, hi = M - 2; if (hi < 0) return 0; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= s) lo = m; else hi = m - 1; } return lo; };
  const segmentAt = (s) => { s = wrap(s); let lo = 0, hi = nodeS.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (nodeS[m] <= s) lo = m; else hi = m - 1; } return Math.max(0, Math.min(lo, closed ? nodeS.length - 1 : Math.max(0, nodeS.length - 2))); };
  const sharpLine = curve === 'line';
  const path = {
    length: L, closed, curve, pts, nodes, nodeS, segmentAt, wrap,
    at(s, out) {
      if (M < 2 || !(L > 0)) return put(out, P[0][0], P[0][1], P[0][2]);
      s = wrap(s); const k = find(s), ds = S[k + 1] - S[k], t = ds > 0 ? (s - S[k]) / ds : 0, a = P[k], b = P[k + 1];
      return put(out, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    },
    tangentAt(s, out) {
      if (M < 2 || !(L > 0)) return put(out, 0, 0, 1);
      s = wrap(s); const k = find(s);
      if (sharpLine) { const d = D[k]; return put(out, d[0], d[1], d[2]); }
      const ds = S[k + 1] - S[k], t = ds > 0 ? (s - S[k]) / ds : 0, a = T[k], b = T[k + 1];
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, l = Math.hypot(x, y, z);
      return l > 1e-9 ? put(out, x / l, y / l, z / l) : put(out, D[k][0], D[k][1], D[k][2]);
    },
    curvatureAt(s) {
      if (!(L > 0)) return 0;
      const h = Math.min(0.75, L * 0.05); const a = path.tangentAt(s - h), b = path.tangentAt(s + h);
      const ha = Math.atan2(a.x, a.z), hb = Math.atan2(b.x, b.z); let d = hb - ha; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const span = closed ? 2 * h : Math.min(L, wrap(s + h)) - Math.max(0, wrap(s - h));
      return span > 1e-6 ? d / span : 0;
    },
    nearest(p) {
      const q = v3(p); let best = { s: 0, dist: Infinity, point: { x: P[0][0], y: P[0][1], z: P[0][2] } };
      if (M < 2) { best.dist = dist3(q, P[0]); return best; }
      for (let k = 0; k < M - 1; k++) {
        const a = P[k], b = P[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz;
        let t = l2 > 0 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy + (q[2] - a[2]) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + dz * t, d = Math.hypot(q[0] - x, q[1] - y, q[2] - z);
        if (d < best.dist) best = { s: S[k] + (S[k + 1] - S[k]) * t, dist: d, point: { x, y, z } };
      }
      if (closed && best.s >= L) best.s = 0;
      return best;
    },
    sample(step = 0.5) {
      step = Math.max(0.05, +step || 0.5); if (!(L > 0)) return [P[0].slice()];
      const n = Math.max(1, Math.min(4000, Math.ceil(L / step))); const out = [];
      for (let i = 0; i <= n; i++) { const q = path.at(closed && i === n ? L - 1e-9 : (i / n) * L); out.push([q.x, q.y, q.z]); }
      if (closed) out[n] = out[0].slice();
      return out;
    },
    bounds() {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (const q of P) for (let k = 0; k < 3; k++) { if (q[k] < min[k]) min[k] = q[k]; if (q[k] > max[k]) max[k] = q[k]; }
      return { min, max };
    },
  };
  return path;
}

// Transform helpers (Mover / path_track): rotate local points about Y by yaw (radians) and translate. Part convention:
// forward = +Z, yaw rotates +Z toward +X (x' = x cos + z sin, z' = -x sin + z cos).
export function transformPts(pts, origin = [0, 0, 0], yaw = 0) {
  const o = v3(origin), c = Math.cos(yaw || 0), s = Math.sin(yaw || 0);
  return (Array.isArray(pts) ? pts : []).map((p) => { const q = v3(p); return [o[0] + q[0] * c + q[2] * s, o[1] + q[1], o[2] - q[0] * s + q[2] * c]; });
}
