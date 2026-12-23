// Path Track, the route itself: a dense polyline measured in metres, a frame at every point, and the tools that lay a profile
// or a row of parts along it. No looks in here; those are in path_track.js.
//   route(opts) -> { P, S, L, closed, nodes, nodeS, R, U, dir, hubs, runs, at(s), frame(s) }
//   ride(s): where the built line lies. On the ground it stands on the ground; as the route climbs away the line sinks below the
//   route until its top is level with it, so riders sit on it. opts.ground: ground height under the route, a number or (x, z) => y, default 0.
//   hubs: sharp sideways corners, as distances. The rail is cut there and a round joint covers the cut. runs: [from, to] between hubs.
import { THREE, TAU, V3, clamp, metreUV } from '../worldkit.js';
const loopPts = (r = 5, n = 8) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i / n * TAU; return [Math.cos(a) * r, 0, r + Math.sin(a) * r]; });

export function route(o = {}) {
  if (o.path?.at && o.path.length > 0) { const q = o.path, n = Math.min(4000, Math.max(2, Math.ceil(q.length / 0.07))), P = Array.from({ length: n + 1 }, (_, i) => { const a = q.at(q.closed && i === n ? 0 : i / n * q.length); return V3(a.x, a.y, a.z); }); return measure(P, q.closed, q.nodeS.map((s) => q.at(s)).map((a) => V3(a.x, a.y, a.z)), q.nodeS, null, o.ground); }
  const src = (o.points?.length ? o.points : loopPts()).map((p) => (Array.isArray(p) ? V3(...p) : V3(p.x, p.y, p.z))), pts = src.filter((p, i) => !i || p.distanceTo(src[i - 1]) > 1e-3);
  let closed = o.closed ?? !o.points; if (closed && pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-3) pts.pop(); closed = closed && pts.length > 2;
  if (pts.length < 2) pts.push(pts[0].clone().add(V3(0, 0, 1)));
  const N = pts.length, segs = closed ? N : N - 1, P = [], at = [], curve = o.curve || 'smooth';
  if (curve === 'smooth' && N > 2) { const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'); for (let i = 0; i < segs; i++) { at.push(P.length); const k = clamp(Math.ceil(pts[i].distanceTo(pts[(i + 1) % N]) / 0.07), 8, 260); for (let j = 0; j < k; j++) P.push(c.getPoint((i + j / k) / segs)); } }
  else for (let i = 0; i < (closed ? N : N - 1); i++) { // straight runs, with an arc at each corner when 'round'
    const p = pts[i], a = pts[(i - 1 + N) % N].clone().sub(p), b = pts[(i + 1) % N].clone().sub(p), la = a.length(), lb = b.length(); a.normalize(); b.normalize(); const th = a.angleTo(b);
    if (curve !== 'round' || (!closed && !i) || th > Math.PI - 0.01 || th < 0.01) { at.push(P.length); P.push(p.clone()); continue; }
    const t = Math.min((o.radius ?? 1.5) / Math.tan(th / 2), Math.min(la, lb) * 0.5), r = t * Math.tan(th / 2), c = p.clone().add(a.clone().add(b).normalize().multiplyScalar(r / Math.sin(th / 2))), u = p.clone().addScaledVector(a, t).sub(c), w = p.clone().addScaledVector(b, t).sub(c), sw = Math.PI - th, k = Math.max(4, Math.ceil(sw / 0.07)); if (k % 2) at.push(P.length + (k + 1) / 2); else at.push(P.length + k / 2);
    for (let j = 0; j <= k; j++) P.push(c.clone().addScaledVector(u, Math.sin((1 - j / k) * sw) / Math.sin(sw)).addScaledVector(w, Math.sin(j / k * sw) / Math.sin(sw)));
  }
  if (closed) { if (at[0]) { const k = at[0]; P.push(...P.splice(0, k)); at.forEach((a, i) => { at[i] = a - k; }); } P.push(P[0].clone()); } else { at.push(P.length); P.push(pts[N - 1].clone()); }
  return measure(P, closed, at.map((i) => P[i]), null, at, o.ground);
}
export const DROP = 0.17, DEEP = 0.12; // metres the line sinks below the route in the air, and how much deeper its girder gets there
function measure(P0, closed, nodes, nodeS, idx, ground = 0) {
  const S0 = [0]; for (let i = 1; i < P0.length; i++) S0.push(S0[i - 1] + P0[i].distanceTo(P0[i - 1])); nodeS = nodeS || idx.map((i) => S0[i]);
  const keep = P0.map((p, i) => !i || i === P0.length - 1 || S0[i] - S0[i - 1] > 1e-4), P = P0.filter((_, i) => keep[i]), S = S0.filter((_, i) => keep[i]), L = S[S.length - 1], n = P.length - 1;
  const dir = P.slice(1).map((p, i) => p.clone().sub(P[i]).normalize()), { R, U } = frames(P, S, dir, closed);
  const wrap = (s) => (closed ? ((s % L) + L) % L : clamp(s, 0, L)), find = (s) => { let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (S[m] <= s) a = m; else b = m - 1; } return a; };
  const at = (s) => { s = wrap(s); const k = find(s); return P[k].clone().lerp(P[k + 1], (s - S[k]) / (S[k + 1] - S[k] || 1)); };
  // F along the route, R to its left hand side seen from above, U up. Parts are h long on each side, so they sit on the chord.
  const frame = (s, h = 0.12) => { h = Math.min(h, L / 8); const F = at(s + h).sub(at(s - h)).normalize(), q = wrap(s), k = find(q), r = R[k].clone().lerp(R[k + 1], (q - S[k]) / (S[k + 1] - S[k] || 1)); return square(F, r); };
  const over = (p) => p.y - (typeof ground === 'function' ? ground(p.x, p.z) : ground), air = (p) => 1 - Math.exp(-Math.max(0, over(p)) / (DROP + DEEP)); // never sinks more than the height there is
  const up = (s) => { const q = wrap(s), k = find(q); return square(dir[k], R[k].clone().lerp(R[k + 1], (q - S[k]) / (S[k + 1] - S[k] || 1))).U; }, base = (s) => { const p = at(s); return p.addScaledVector(up(s), -DROP * air(p)); };
  const ride = (s, h = 0.12) => { h = Math.min(h, L / 8); const f = frame(s, h), p = at(s), a = air(p), q = square(base(s + h).sub(base(s - h)).normalize(), f.R), y = over(p); return { ...q, p: p.addScaledVector(q.U, -DROP * a), a, deep: DEEP * a, gap: y - (DROP + DEEP) * a, over: y }; };
  const w = { P, S, L, n, closed, nodes, nodeS, dir, R, U, at, frame, wrap, find, over, air, ride };
  // sharp sideways corners
  const hubs = [], turnAt = (s) => { const k = find(wrap(s)), a = dir[find(wrap(s - 0.3))], b = dir[find(wrap(s + 0.3))], u = U[k], f = (d) => d.clone().addScaledVector(u, -d.dot(u)); return f(a).lengthSq() < 0.1 || f(b).lengthSq() < 0.1 ? 0 : f(a).angleTo(f(b)); };
  let best = null; for (let i = closed ? 0 : 1; i < n; i++) { const a = turnAt(S[i]); if (a > 0.87 && (closed || (S[i] > 0.05 && S[i] < L - 0.05))) { if (best && S[i] - best.s < 0.7) { if (a > best.a + 1e-3) { best.a = a; best.s = S[i]; } } else hubs.push(best = { s: S[i], a }); } }
  w.hubs = hubs.map((h) => h.s); const c = w.hubs;
  w.runs = !c.length ? [[0, L]] : closed ? c.map((s, i) => [s, i + 1 < c.length ? c[i + 1] : c[0] + L]) : [0, ...c].map((s, i) => [s, i < c.length ? c[i] : L]);
  w.loop = closed && !c.length; return w;
}
export function square(F, r) { r = r.clone().addScaledVector(F, -r.dot(F)); if (r.lengthSq() < 1e-6) { r.set(1, 0, 0).addScaledVector(F, -F.x); if (r.lengthSq() < 1e-3) r.set(0, 0, 1).addScaledVector(F, -F.z); } r.normalize(); return { F, R: r, U: F.clone().cross(r).normalize() }; }
// Upright wherever the route runs level or sloped. Where it stands on end the turn is spread along the climb, never sudden.
// In a full loop the loop stays right through the top, like a coaster.
function frames(P, S, dir, closed) {
  const n = P.length - 1, T = P.map((_, i) => { const a = i ? dir[i - 1] : closed ? dir[n - 1] : dir[0], b = i < n ? dir[i] : closed ? dir[0] : dir[n - 1], t = a.clone().add(b); return t.lengthSq() < 1e-4 ? b.clone() : t.normalize(); });
  const flat = (t) => V3(t.z, 0, -t.x), R = [], Q = new THREE.Quaternion(), roll = new Array(n + 1).fill(null), runs = [], pitch = [0]; let r = square(T[0], flat(T[0])).R;
  for (let i = 0; i <= n; i++) {
    if (i) { Q.setFromUnitVectors(T[i - 1], T[i]); pitch.push(pitch[i - 1] + V3().crossVectors(T[i - 1], T[i]).dot(r)); r = r.clone().applyQuaternion(Q); } r = square(T[i], r).R; R.push(r);
    const h = flat(T[i]); if (h.length() < 0.35 && i && i < n) continue; const g = square(T[i], h).R, u = T[i].clone().cross(r); let a = Math.atan2(g.dot(u), g.dot(r));
    if (runs.length && runs[runs.length - 1].b === i - 1) { a += TAU * Math.round((roll[i - 1] - a) / TAU); runs[runs.length - 1].b = i; } else runs.push({ a: i, b: i }); roll[i] = a;
  }
  runs.forEach((q, k) => { // join the level stretches, by the shorter way round
    if (!k) return; const p = runs[k - 1], x = runs[k + 1], add = (d) => { for (let i = q.a; i <= q.b; i++) roll[i] += d; };
    add(TAU * Math.round((roll[p.b] - roll[q.a]) / TAU)); const d = roll[q.a] - roll[p.b]; if (!x || Math.abs(d) < 2.1) return;
    const over = Math.abs(pitch[x.a] - pitch[p.b]) > 4 || S[q.a] - S[p.b] < 3; if (over && !p.over) { q.over = true; add(-Math.sign(d) * Math.PI); }
  });
  for (let k = 1; k < runs.length; k++) { const a = runs[k - 1].b, b = runs[k].a; for (let i = a + 1; i < b; i++) { const t = (S[i] - S[a]) / (S[b] - S[a]); roll[i] = roll[a] + (roll[b] - roll[a]) * t * t * (3 - 2 * t); } }
  const RR = R.map((q, i) => q.clone().applyAxisAngle(T[i], roll[i] || 0)); return { R: RR, U: RR.map((q, i) => T[i].clone().cross(q).normalize()) };
}

// Rings where a swept profile needs them: when the route has turned by `turn`, and at least every `far` metres. Mitred at bends.
function ringsOf(w, [a, b], turn, far) {
  const { S, P, dir, R, n, L } = w, out = [], put = (p, A, B, r) => { const F = A.clone().add(B), q = w.air(p); if (F.lengthSq() < 0.05) F.copy(B); const f = square(F.normalize(), r), e = B.clone().sub(A), half = A.angleTo(B) / 2; e.addScaledVector(F, -e.dot(F)); out.push({ p, q, ...f, e: e.lengthSq() > 1e-8 ? e.normalize() : e.set(0, 0, 0), k: Math.min(2, 1 / Math.max(0.2, Math.cos(half))) }); };
  const seg = (i) => dir[((i % n) + n) % n], i0 = w.find(w.wrap(a)), endDirB = w.loop ? dir[0] : null;
  put(w.at(a), w.loop ? dir[n - 1] : seg(i0), seg(i0), R[i0]); out[0].s = a; let acc = 0, last = a, sunk = out[0].q;
  for (let i = i0 + 1; ; i++) { const s = S[((i % n) + n) % n] + Math.floor(i / n) * L; if (s >= b - 1e-3) break; if (s <= a + 1e-3) continue; const ang = seg(i - 1).angleTo(seg(i)); acc += ang; const next = seg(i).angleTo(seg(i + 1));
    if (acc + next > turn || Math.abs(w.air(P[i % n]) - sunk) > 0.1 || ang > 0.3 || s - last > far || (next > 0.3 && s - last > 0.4)) { put(P[i % n], seg(i - 1), seg(i), R[i % n]); out[out.length - 1].s = s; acc = 0; last = s; sunk = out[out.length - 1].q; } }
  const k = (((w.find(w.closed ? w.wrap(b - 1e-3) : b - 1e-3)) % n) + n) % n; put(w.loop ? P[0] : w.at(b), dir[k], endDirB || dir[k], R[k + 1]); out[out.length - 1].s = b; return out;
}
// sweep: profile = closed outline [[x, y], ...] (x across, y up, anticlockwise seen looking back along the route), flat faces with crisp edges.
// keel(i): that outline point goes down as the girder deepens in the air. skip: faces that lie hidden under another part.
// tone(i, x, y) -> hex or null per outline point. u runs round the profile 0..1, v is metres along.
export function sweep(w, profile, { x = 0, turn = 0.09, far = 8, tone = null, caps = true, cut = 0, skip = [], keel = null } = {}) {
  const m = profile.length, pos = [], nor = [], uv = [], col = [], idx = [], c = new THREE.Color(), v = V3(), N = V3(); let per = 0; const U = [0]; for (let j = 0; j < m; j++) { const a = profile[j], b = profile[(j + 1) % m]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); U.push(per); }
  const put = (r, q, nx, ny, u, k) => { v.copy(r.p).addScaledVector(r.U, q[1] - r.q * (DROP + (keel?.(k) ? DEEP : 0))).addScaledVector(r.R, q[0] + x); const o = v.clone().sub(r.p).dot(r.e); v.addScaledVector(r.e, o * (r.k - 1)); pos.push(v.x, v.y, v.z); N.set(0, 0, 0).addScaledVector(r.R, nx).addScaledVector(r.U, ny); nor.push(N.x, N.y, N.z); uv.push(u, r.s); if (tone) c.set(tone(k, q[0], q[1])); else c.setRGB(1, 1, 1); col.push(c.r, c.g, c.b); };
  for (const run of w.runs) { const q = Math.min(cut, (run[1] - run[0]) * 0.3), R = ringsOf(w, w.loop ? run : [run[0] + (run[0] > 0 || w.closed || Math.abs(w.dir[0].y) < 0.75 ? q : 0), run[1] - q], turn, far); // cut: stop short of a joint that covers the end
    for (let j = 0; j < m; j++) { if (skip.includes(j)) continue; const a = profile[j], b = profile[(j + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, base = pos.length / 3; R.forEach((r) => { put(r, a, nx, ny, U[j] / per, j); put(r, b, nx, ny, U[j + 1] / per, (j + 1) % m); }); for (let i = 0; i < R.length - 1; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); } }
    if (caps && !w.loop) for (const e of [0, 1]) { const r = R[e ? R.length - 1 : 0], tri = THREE.ShapeUtils.triangulateShape(profile.map((q) => new THREE.Vector2(...q)), []), base = pos.length / 3; profile.forEach((q, j) => { put(r, q, 0, 0, 0, j); const k = nor.length; const f = e ? r.F : r.F.clone().negate(); nor[k - 3] = f.x; nor[k - 2] = f.y; nor[k - 1] = f.z; }); for (const t of tri) e ? idx.push(base + t[0], base + t[1], base + t[2]) : idx.push(base + t[0], base + t[2], base + t[1]); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, z)); g.setIndex(idx); return g;
}
// Where arrows and clamps go: in every stretch the arrows are spread evenly and a clamp stands halfway to the next one, clear of joints,
// of the start deck and of places where the route passes itself. k: arrows shrink a little on a very short stretch.
export function rhythm(w, { pitch = 6, end = 0.56, arrow = 0.96 } = {}) {
  const arrows = [], clamps = [], free = (s, r) => { const p = w.at(s); for (let i = 0; i <= w.n; i += 2) { const d = Math.abs(w.S[i] - s), g = w.closed ? Math.min(d, w.L - d) : d; if (g > r * 2.4 && w.P[i].distanceToSquared(p) < r * r) return false; } return true; };
  const deck = (s, r) => { if (!w.closed) return true; const q = w.wrap(s); return Math.min(q, w.L - q) > 0.56 + r; };
  for (const [a, b] of w.runs) { const s0 = a + end + (w.loop ? 0.1 : 0), l = b - end - (w.loop ? 0.1 : 0) - s0; if (l < 0.55) continue; const n = Math.max(1, Math.round(l / pitch)), g = l / n;
    for (let i = 0; i < n; i++) { const c = s0 + (i + 0.5) * g, k = Math.min(1, l / arrow); if (deck(c, 0.46) && free(c, 0.75)) arrows.push({ s: w.wrap(c), k }); if (g > 3.6) for (const e of [-1, 1]) if (deck(c + e * g / 4, 0.22) && free(c + e * g / 4, 0.62)) clamps.push(w.wrap(c + e * g / 4)); } }
  return { arrows, clamps };
}
// A plate or bar with flat faces and crisp chamfers. outline [[x, y], ...] anticlockwise; from z0 to z1; c0, c1 the chamfer at either end.
export function prism(outline, z0, z1, c0 = 0, c1 = c0) {
  const n = outline.length, inset = (c) => outline.map((p, i) => { if (!c) return p; const a = outline[(i + n - 1) % n], b = outline[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), nu = [-u[1] / lu, u[0] / lu], nv = [-v[1] / lv, v[0] / lv], k = c / Math.max(0.35, 1 + nu[0] * nv[0] + nu[1] * nv[1]); return [p[0] + (nu[0] + nv[0]) * k, p[1] + (nu[1] + nv[1]) * k]; });
  const rows = []; if (c0) rows.push([inset(c0), z0]); rows.push([outline, z0 + c0], [outline, z1 - c1]); if (c1) rows.push([inset(c1), z1]);
  const pos = [], put = (...v) => { for (const [p, z] of v) pos.push(p[0], p[1], z); };
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [A, za] = rows[r], [B, zb] = rows[r + 1]; put([A[i], za], [A[j], za], [B[j], zb], [A[i], za], [B[j], zb], [B[i], zb]); }
  const cap = (O, z, f) => { for (const t of THREE.ShapeUtils.triangulateShape(O.map((q) => new THREE.Vector2(...q)), [])) put(...(f ? [0, 1, 2] : [0, 2, 1]).map((q) => [O[t[q]], z])); }; cap(rows[0][0], z0, false); cap(rows[rows.length - 1][0], z1, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return metreUV(g);
}
export function instances(geo, mat, count, name) { const im = new THREE.InstancedMesh(geo, mat, count); im.name = name; im.castShadow = im.receiveShadow = true; im.userData.route = true; return im; }
const X = new THREE.Matrix4(), SC = V3();
export function place(im, i, p, { F, R, U }, y = 0, k = 1) { X.makeBasis(R, U, F).scale(SC.set(k, k, k)).setPosition(p.x + U.x * y, p.y + U.y * y, p.z + U.z * y); im.setMatrixAt(i, X); }
export const basis = ({ p, F, R, U }, y = 0) => new THREE.Matrix4().makeBasis(R, U, F).setPosition(p.x + U.x * y, p.y + U.y * y, p.z + U.z * y);
