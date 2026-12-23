// Boulder: a family of chisel-cut river stones. Every stone is a true convex solid (flat cuts) whose edges are rolled with one fixed
// radius in metres, so a cliff and a pebble share the same bevel, texture and moss thickness. Bigger sizes get more stones, not bigger ones.
import { Model, THREE, M, C, V3, TAU, clamp, mix, sstep, rng, metreUV, paint, softBlobs, smooth, tube, blade, ball } from '../worldkit.js';

// ---------------------------------------------------------------- one stone
const col = (h) => new THREE.Color(h);
const SUN = col(0xfff0c8), MID = col(0xf5e9dc), SHADE = col(0xaaa9f4), EDGE = col(0xffffff); // warm where the light lands, lavender below

// Convex core from planes [{n, d}]: corners, and the corner loop of every face.
function hull(planes) {
  const V = [], n = planes.length, a = V3(), b = V3(), c = V3();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const A = planes[i], B = planes[j], D = planes[k]; a.crossVectors(B.n, D.n); const det = A.n.dot(a); if (Math.abs(det) < 1e-4) continue;
    b.crossVectors(D.n, A.n); c.crossVectors(A.n, B.n); const p = V3().addScaledVector(a, A.d / det).addScaledVector(b, B.d / det).addScaledVector(c, D.d / det);
    if (planes.some((q) => q.n.dot(p) > q.d + 1e-5)) continue; let v = V.find((q) => q.p.distanceToSquared(p) < 1e-6); if (!v) V.push(v = { p, f: new Set() }); v.f.add(i).add(j).add(k);
  }
  const faces = planes.map((q, i) => { const L = V.filter((v) => v.f.has(i)); if (L.length < 3) return null; const m = V3(); L.forEach((v) => m.add(v.p)); m.multiplyScalar(1 / L.length);
    const u = L[0].p.clone().sub(m).normalize(), w = V3().crossVectors(q.n, u); return L.map((v) => { const e = v.p.clone().sub(m); return [Math.atan2(e.dot(w), e.dot(u)), v]; }).sort((x, y) => x[0] - y[0]).map((x) => x[1]); });
  return { V, faces };
}
// The cuts of a stone that fills w x h x d, standing on y = 0. Returns planes of the core (the stone minus its edge radius r).
export function cutStone(w, h, d, R, { r = 0.17, sides = 0, lean = 0.2, flatTop = 0.05, buried = true } = {}) {
  r = Math.min(r, Math.min(w, h, d) * 0.24); const X = w / 2, Z = d / 2, N = sides || (w + d > 3.4 ? 7 : 6), planes = [], a0 = R() * TAU;
  const sup = (a) => { const s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a)); return Math.pow(Math.pow(s * X, 1.5) + Math.pow(c * Z, 1.5), 1 / 1.5); };
  for (let i = 0; i < N; i++) { const a = a0 + (i + (R() - 0.5) * 0.5) / N * TAU, e = i === 2 ? -0.09 : 0.06 + R() * lean, q = sup(a) * (0.92 + R() * 0.1); planes.push({ n: V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), at: V3(Math.sin(a) * q, h * 0.25, Math.cos(a) * q) }); }
  const S = N - 2, b0 = R() * TAU; for (let i = 0; i < S; i++) { const a = b0 + (i + (R() - 0.5) * 0.5) / S * TAU, e = 0.62 + R() * 0.45, q = sup(a) * (0.7 + R() * 0.12); planes.push({ n: V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), at: V3(Math.sin(a) * q, h * (0.82 + R() * 0.08), Math.cos(a) * q) }); }
  planes.push({ n: V3((R() - 0.5) * 2 * flatTop, 1, (R() - 0.5) * 2 * flatTop).normalize(), at: V3(0, h, 0) }, { n: V3(0, -1, 0), at: V3() });
  for (const p of planes) p.d = p.n.dot(p.at) - (p.n.y > -0.99 ? r : buried ? 0 : r);
  // fit the core exactly into the box asked for, without touching the edge radius
  const H = hull(planes), b = new THREE.Box3().setFromPoints(H.V.map((v) => v.p)), lo = V3(-X + r, buried ? 0 : r, -Z + r), hi = V3(X - r, h - r, Z - r), s = hi.clone().sub(lo).divide(b.max.clone().sub(b.min)), map = (p) => p.sub(b.min).multiply(s).add(lo);
  H.V.forEach((v) => map(v.p)); planes.forEach((p, i) => { p.n.divide(s).normalize(); p.d = H.faces[i] ? p.n.dot(H.faces[i][0].p) : 1e3; }); return { ...H, planes, r, w, h, d, buried };
}
// Skin of a stone: gently swollen faces, rolled edges, ball corners. Colour is painted per vertex: sun to shade, and a pale worn edge.
export function stoneGeo(S, R, { k = 2, dim = 1, fine = true } = {}) {
  const { V, faces, planes, r } = S, P = [], N = [], K = [], c = col(0), q = V3();
  const tone = planes.map(() => 0.92 + R() * 0.12), put = (p, n, f, edge) => { const y = S.buried ? Math.max(0, p.y) : p.y; P.push(p.x, y, p.z); N.push(n.x, n.y, n.z);
    const up = clamp(n.y * 0.62 + 0.36), hi = clamp((S.y0 + y) / Math.max(0.9, S.H || S.h)); c.lerpColors(SHADE, MID, sstep(0.08, 0.72, up * 0.62 + hi * 0.45)).lerp(SUN, sstep(0.45, 1, up)); if (edge) c.lerp(EDGE, edge * clamp(0.45 + n.y * 0.8)); const t = f * dim; K.push(c.r * t, c.g * t, c.b * t); };
  const tri = (A, B, D) => { q.crossVectors(B.p.clone().sub(A.p), D.p.clone().sub(A.p)); if (q.lengthSq() < 1e-12) return; const L = q.dot(A.n) + q.dot(B.n) + q.dot(D.n) > 0 ? [A, B, D] : [A, D, B]; for (const v of L) put(v.p, v.n, v.t, v.e); };
  const quad = (A, B, D, E) => { tri(A, B, D); tri(A, D, E); };
  const on = (v, n, t, e = 0) => ({ p: v.clone().addScaledVector(n, r), n, t, e }), sl = (a, b, t) => a.clone().lerp(b, t).normalize();
  const edges = new Map();
  const edge = (L, i) => L.forEach((v, j) => { const w = L[(j + 1) % L.length], a = V.indexOf(v), b = V.indexOf(w), key = Math.min(a, b) + '_' + Math.max(a, b); (edges.get(key) || edges.set(key, []).get(key)).push([i, a, b]); });
  faces.forEach((L, i) => { if (!L) return;
    const n = planes[i].n, m = V3(); L.forEach((v) => m.add(v.p)); m.multiplyScalar(1 / L.length); const rad = L.reduce((s, v) => s + v.p.distanceTo(m), 0) / L.length, swell = n.y < -0.9 ? 0 : Math.min(0.035, rad * 0.06);
    // rings from the rim to the middle; normals fan out a little, so a flat cut still catches the light like carved stone
    const ringAt = (t) => { const o = []; L.forEach((v, j) => { const w = L[(j + 1) % L.length]; for (const u of fine ? [0, 0.5] : [0]) { const p = v.p.clone().lerp(w.p, u).lerp(m, 1 - t), out = p.clone().sub(m).normalize(); const g = swell * (1 - t * t), nn = t === 1 ? n : n.clone().addScaledVector(out, swell * 2 * t * (1 - t) * 2 / Math.max(rad, 0.1)).normalize(); o.push({ p: p.addScaledVector(n, r + g), n: nn, t: tone[i], e: 0 }); } }); return o; };
    const A = ringAt(1); if (!fine && (rad < 0.3 || n.y < -0.9)) { const mid = { p: m.clone().addScaledVector(n, r), n, t: tone[i], e: 0 }; for (let j = 0; j < A.length; j++) tri(A[j], A[(j + 1) % A.length], mid); return edge(L, i); }
    const B = ringAt(0.55), mid = { p: m.clone().addScaledVector(n, r + swell), n, t: tone[i], e: 0 };
    for (let j = 0; j < A.length; j++) { const g = (j + 1) % A.length; quad(A[j], A[g], B[g], B[j]); tri(B[j], B[g], mid); }
    edge(L, i);
  });
  const wear = (t) => 1 - Math.abs(t * 2 - 1), nb = V.map(() => []);
  for (const e of edges.values()) { if (e.length < 2) continue; const [[f, a, b], [g]] = e; nb[a].push([f, g]); nb[b].push([f, g]);
    for (let i = 0; i < k; i++) { const t0 = i / k, t1 = (i + 1) / k, n0 = sl(planes[f].n, planes[g].n, t0), n1 = sl(planes[f].n, planes[g].n, t1), T0 = mix(tone[f], tone[g], t0), T1 = mix(tone[f], tone[g], t1); quad(on(V[a].p, n0, T0, wear(t0)), on(V[b].p, n0, T0, wear(t0)), on(V[b].p, n1, T1, wear(t1)), on(V[a].p, n1, T1, wear(t1))); } }
  nb.forEach((L, i) => { if (L.length < 3) return; const o = [L[0]]; const rest = L.slice(1); while (rest.length) { const end = o[o.length - 1][1], j = rest.findIndex((x) => x.includes(end)); if (j < 0) return; const x = rest.splice(j, 1)[0]; o.push(x[0] === end ? x : [x[1], x[0]]); }
    const loop = []; for (const [f, g] of o) for (let j = 0; j < k; j++) loop.push(on(V[i].p, sl(planes[f].n, planes[g].n, j / k), mix(tone[f], tone[g], j / k), wear(j / k))); const m = V3(); loop.forEach((v) => m.add(v.n)); const mid = on(V[i].p, m.normalize(), 1, 1); loop.forEach((v, j) => tri(v, loop[(j + 1) % loop.length], mid)); });
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', K]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); return metreUV(g);
}
// Height of the stone's upper side at x, z (edges softened, like the skin).
function topAt(S, x, z) {
  const T = S.tops || (S.tops = S.planes.filter((p) => p.n.y > 0.03 && p.d < 1e2).map((p) => [(p.d + S.r) / p.n.y, p.n.x / p.n.y, p.n.z / p.n.y])); let m = 1e9, s = 0; for (const t of T) m = Math.min(m, t[0] - t[1] * x - t[2] * z);
  for (const t of T) { const e = t[0] - t[1] * x - t[2] * z - m; if (e < 0.3) s += Math.exp(-e / 0.045); } return m - 0.045 * Math.log(s);
}
// Moss: a thick soft blanket laid on the top, hanging over the shoulders in a few round tongues.
export function mossGeo(S, R, { seg = 30, T = 0.1, reach = 1, off = [0, 0] } = {}) {
  const c = [off[0] * S.w, off[1] * S.d], y0 = topAt(S, c[0], c[1]), a1 = R() * TAU, a2 = R() * TAU, P = [], N = V3(), f = [0, 0.45, 0.8, 0.93, 0.995, 0.985], th = [1, 1, 1.06, 0.98, 0.5, -0.2];
  // round scallops of uneven length with narrow notches between them, like icing; the outline is then smoothed so stone corners do not spike it
  const eps = 0.05, big = Math.min(S.w, S.d), n = big > 1.5 ? 7 : big > 0.8 ? 6 : 5, len = Array.from({ length: n }, () => 0.45 + R() * 0.75), k0 = clamp(S.h / 0.8, 0.35, 1.2) * reach; let ts = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, s = Math.sin(a), q = Math.cos(a), u = (i / seg * n + a1) % n, lobe = Math.sqrt(Math.max(0, 1 - (2 * (u % 1) - 1) ** 2)), drop = (0.05 + 0.24 * lobe * len[Math.floor(u) % n]) * k0;
    let t = 0; for (const e of [0.12, 0.03, 0.008]) { while (t < 6 && topAt(S, c[0] + s * t, c[1] + q * t) > y0 - drop) t += e; t = Math.max(0, t - e); } ts.push(t); }
  for (let p = 0; p < 2; p++) ts = ts.map((t, i) => t * 0.5 + (ts[(i + 1) % seg] + ts[(i + seg - 1) % seg]) * 0.25);
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU, s = Math.sin(a), q = Math.cos(a), t = ts[i];
    P.push(f.map((k, j) => { const x = c[0] + s * t * k, z = c[1] + q * t * k, y = topAt(S, x, z); N.set(topAt(S, x - eps, z) - topAt(S, x + eps, z), 2 * eps, topAt(S, x, z - eps) - topAt(S, x, z + eps)).normalize(); return V3(x, y, z).addScaledVector(N, T * th[j] + (j < 4 ? 0.014 : 0) + (j < 3 ? 0.012 * Math.sin(x * 7 + a1) * Math.sin(z * 6 + a2) : 0)); })); }
  const pos = [], cc = [], shade = [1.05, 1.04, 1.06, 1, 0.74, 0.5], add = (i, j) => { const p = P[i % seg][j]; pos.push(p.x, p.y, p.z); cc.push(shade[j], shade[j], shade[j]); };
  for (let i = 0; i < seg; i++) for (let j = 0; j < f.length - 1; j++) { add(i, j); add(i, j + 1); add(i + 1, j + 1); if (j) { add(i, j); add(i + 1, j + 1); add(i + 1, j); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); return smooth(metreUV(g), -1);
}
// ---------------------------------------------------------------- paint
export const rockTex = () => paint('rockface', 256, 256, 2, (g, w, h) => { g.fillStyle = '#f6f3ee'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 14, 26, 24, 62, ['#9a93ae', '#ffffff', '#cdb596'], 0.2);
  const R = rng(31); g.lineCap = 'round'; g.filter = 'blur(3px)'; for (let i = 0; i < 16; i++) { const x = R() * w, y = R() * h, l = 26 + R() * 34, d = R() < 0.5; g.strokeStyle = d ? 'rgba(122,112,170,0.1)' : 'rgba(255,255,255,0.5)'; g.lineWidth = 9 + R() * 10; for (const X of [-w, 0, w]) for (const Y of [-h, 0, h]) { g.beginPath(); g.moveTo(x + X, y + Y); g.lineTo(x + X + l, y + Y + l * 0.45); g.stroke(); } } g.filter = 'none'; }); // broad slanting chisel strokes

// ---------------------------------------------------------------- the group
const size = (o = {}) => { const s = o.size || [2, 1.2, 2]; return [Math.max(0.4, s[0]), Math.max(0.3, s[1]), Math.max(0.4, s[2])]; };
// Which stones, where. Shared by the model and the hitbox. Each: { x, y, z, w, h, d, S, moss, main }
function compose(opts = {}) {
  const [w, h, d] = size(opts), seed = (opts.seed ?? 3) * 7919 + 13, R = rng(seed), out = [];
  const put = (x, y, z, sw, sh, sd, o = {}) => { const S = cutStone(sw, sh, sd, R, { buried: y < 0.02, ...o.cut }); S.y0 = y; S.H = h; out.push({ x, y, z, w: sw, h: sh, d: sd, S, ...o }); return out[out.length - 1]; };
  let L = Math.max(1, Math.round(h / 1.75)), nx = Math.max(1, Math.round(w / 2.2)), nz = Math.max(1, Math.round(d / 2.2)); while (nx * nz * L > 24) { if (L >= nx && L >= nz) L--; else if (nx >= nz) nx--; else nz--; }
  const f = R() < 0.5 ? 1 : -1, single = nx * nz === 1, mw = single ? w * 0.84 : w - 0.3, md = single ? d * 0.86 : d - 0.3, ox = single ? -f * (w - mw) / 2 : 0, oz = single ? -(d - md) / 2 : -0.1;
  // uneven columns: a hero at full height towards the back, its neighbours a hop lower, and one front ledge at half height to climb by
  const cuts = (n, len) => { const g = Array.from({ length: n }, () => 0.8 + R() * 0.45), t = g.reduce((x, y) => x + y, 0); let a = -len / 2; return g.map((v) => { const l = v / t * len, o = [a + l / 2, l]; a += l; return o; }); };
  const X = cuts(nx, mw), Z = cuts(nz, md), hi = nx > 2 ? 1 + Math.floor(R() * (nx - 2)) : f > 0 ? nx - 1 : 0, ledge = nx * nz > 2 ? (hi + (nx > 1 ? 1 : 0)) % nx : -1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const hero = i === hi && j === 0, step = i === ledge && j === nz - 1 && h > 1.6, top = hero ? h : step ? h * 0.55 : h - Math.min(0.55, h * 0.2) * (0.5 + R() * 0.5), inside = i > 0 && j > 0 && i < nx - 1 && j < nz - 1, n = single ? (h < 1.9 ? 1 : Math.max(2, Math.round(h / 1.3))) : hero ? L : Math.max(1, Math.round(top / 2.7 * (L > 1 ? 1 : 0.5)));
    let y = 0; const parts = Array.from({ length: n }, (_, l) => 1 - l * 0.22 + R() * 0.25), sum = parts.reduce((x, v) => x + v, 0);
    for (let l = 0; l < n; l++) { const last = l === n - 1, y1 = last ? top : y + top * parts[l] / sum, inset = single ? Math.min(mw * 0.3, l * mw * 0.12 + (l % 2 ? mw * 0.05 : 0)) : l * 0.24, sw = X[i][1] + (nx > 1 ? 0.3 : 0) - inset, sd = Z[j][1] + (nz > 1 ? 0.3 : 0) - inset, jit = inset * 0.7;
      const cx = ox + clamp(X[i][0] + (R() - 0.5) * jit, -(mw - sw) / 2, (mw - sw) / 2), cz = oz + clamp(Z[j][0] + (R() - 0.5) * jit, -(md - sd) / 2, (md - sd) / 2), lo = l ? y - 0.17 : 0;
      if (!inside || last) put(cx, lo, cz, sw, y1 - lo, sd, { main: true, last, moss: last ? 1 : 0, front: j === nz - 1 && l === 0, cut: { lean: n > 1 ? 0.12 : 0.2 } }); y = y1; }
  }
  // companions at the foot
  if (single) { const s = clamp(Math.min(w, d) / 2, 0.45, 1.15); let a = w * 0.42, b = d * 0.46; a = Math.min(a, 1.1); b = Math.min(b, 1); put(f * (w / 2 - a / 2), 0, d / 2 - b / 2 - 0.02 * d, a, Math.min(h * 0.52, h > 2.4 ? 1.1 : 0.85), b, { moss: 0.5 }); if (h > 2.4) put(-f * (w / 2 - a * 0.36), 0, d / 2 - b * 0.42, a * 0.72, 0.7, b * 0.8, { moss: 0.5 }); const c = 0.34 * s; put(-f * w * (h > 2.4 ? 0.02 : 0.2), 0, d / 2 - c * 0.52, c * 1.25, c * 0.72, c, { pebble: true }); }
  else { const n = Math.max(2, Math.round((w + d) / 2.6)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = 0.8 + R() * 0.5, b = 0.6 + R() * 0.35, hh = Math.min(h * 0.4, 0.36 + R() * 0.34), k = t * (w + d), front = k < w; if (front) put(clamp(-w / 2 + k, -w / 2 + a / 2, w / 2 - a / 2), 0, d / 2 - b / 2, a, hh, b, { moss: i % 2 ? 0.5 : 0 }); else put(f * (w / 2 - b / 2), 0, clamp(d / 2 - (k - w) - 0.3, -d / 2 + a / 2, d / 2 - a / 2), b, hh, a, { moss: i % 2 ? 0.5 : 0 }); } }
  return { list: out, w, h, d, f, single, R };
}
export default {
  id: 'rock', label: 'Boulder', family: 'Scenery', size: [2, 1.2, 2],
  build(opts = {}) {
    const m = new Model(), { list, w, h, d, f, single } = compose(opts), R = rng((opts.seed ?? 3) * 131 + 7), stone = M(0xf4ecdf, { tex: rockTex(), emissive: 0x4a4488, glow: 0.3 }), moss = M(0xa9d63a, { tex: 'leaves' }), plant = M(0xffffff), many = list.length > 9;
    for (const s of list) { m.add(stoneGeo(s.S, R, { fine: single && s.main }), stone, { p: [s.x, s.y, s.z] }); if (s.moss && s.h > 0.2) m.add(mossGeo(s.S, R, { seg: s.main ? (many ? 24 : 40) : 22, T: s.main && w > 1.3 ? 0.1 : clamp(Math.min(s.w, s.d) * 0.1, 0.045, 0.06), reach: s.main ? 1 : 0.7, off: s.main ? [(R() - 0.5) * 0.1, (R() - 0.5) * 0.1] : [0, 0] }), moss, { p: [s.x, s.y, s.z] }); }
    // a fossil snail curled up in one front cut
    let best = null; const buried = (h0, p) => list.some((s) => s !== h0 && Math.abs(p.x - s.x) < s.w / 2 + 0.16 && Math.abs(p.z - s.z) < s.d / 2 + 0.1 && p.y > s.y - 0.2 && p.y < s.y + s.h + 0.12);
    for (const s of list) if (s.main && s.w > 1 && s.h > 0.7 && !(single && s.y > 1.6)) s.S.faces.forEach((L, i) => { const n = s.S.planes[i].n; if (!L || n.z < 0.6 || Math.abs(n.y) > 0.45) return; const c = V3(); L.forEach((v) => c.add(v.p)); c.multiplyScalar(1 / L.length); if (s.last) c.y = Math.min(c.y, s.h * 0.5);
      const rad = Math.min(...L.map((v, j) => { const w2 = L[(j + 1) % L.length].p.clone().sub(v.p); return c.clone().sub(v.p).cross(w2).length() / w2.length(); })), at = c.clone().addScaledVector(n, (s.S.planes[i].d - n.dot(c)) + s.S.r + 0.03).add(V3(s.x, s.y, s.z)); if (rad < 0.14 || buried(s, at)) return; const q = Math.min(rad, 0.4) * n.z; if (!best || q > best.q) best = { q, n, at }; });
    if (best) { const N = 22, g = tube(Array.from({ length: N }, (_, i) => { const t = i / (N - 1), a = 0.6 - t * TAU * 2.1, q = 0.016 + 0.19 * Math.pow(t, 1.2); return [Math.cos(a) * q, Math.sin(a) * q, t > 0.9 ? -(t - 0.9) * 0.5 : 0]; }), (v) => (0.016 + v * 0.045) * (1 - sstep(0.88, 1, v) * 0.75), (v) => (0.02 + v * 0.036) * (1 - sstep(0.88, 1, v) * 0.6), { seg: 6, rings: 32, up: V3(0, 0, 1) }), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), best.n), 'YXZ'); m.add(g, plant, { p: best.at.toArray(), r: [e.x, e.y, e.z], tone: 0xffc68c, ao: false }); }
    // grass tufts with a small flower at the foot
    const feet = list.filter((q) => !q.main && q.z + q.d / 2 > d / 2 - 0.2), room = (x) => Math.min(...feet.map((q) => Math.abs(x - q.x) - q.w / 2)), free = Array.from({ length: 24 }, (_, i) => (i / 23 - 0.5) * (w - 0.5)).filter((x) => room(x) > 0.12 && room(x) < 0.4); // beside a foot stone, never inside one
    const spots = single ? [[-f * w * 0.4, d * 0.4]] : (free.length ? [free[0], free[free.length - 1]] : [0]).map((x) => [x, d / 2 - 0.16]), k = clamp(Math.min(w, d) / 2, 0.6, 1);
    spots.forEach(([x, z], i) => { for (let j = 0; j < 6; j++) { const a = j / 6 * TAU + R(); m.add(blade((0.2 + R() * 0.12) * k, 0.032, 0.1, 3), plant, { p: [x + Math.sin(a) * 0.05, 0, z + Math.cos(a) * 0.04], r: [0, a, 0], tone: j % 2 ? 0x7fd23a : 0x4fb832, ao: false }); }
      flower(m, plant, x + 0.05, z + 0.05, 0.33 * k, i ? 0xffffff : 0xff8fc0, k); });
    return m.done({ ao: 0.5 });
  },
  variants: [
    { label: 'Default 2 x 1.2 x 2 m', opts: {} },
    { label: 'Small 0.9 m', opts: { size: [0.9, 0.6, 0.9] } },
    { label: 'Large 5 x 3 x 4 m', opts: { size: [5, 3, 4], seed: 1 } },
    { label: 'Tall 1.8 x 4 x 1.8 m', opts: { size: [1.8, 4, 1.8] } },
    { label: 'Another cut (seed 1)', opts: { seed: 1 } },
    { label: 'Another cut (seed 2)', opts: { seed: 2 } },
  ],
  hitbox: (opts = {}) => compose(opts).list.filter((s) => !s.pebble).flatMap((s) => {
    const up = s.moss ? 0.05 : 0, W = s.w * 0.9, D = s.d * 0.9; if (Math.max(W, D) / Math.min(W, D) < 1.25) return [{ type: 'cylinder', size: [(W + D) / 4, s.h + up], pos: [s.x, s.y, s.z] }];
    const r = Math.min(W, D) / 2 * 1.02, o = Math.max(W, D) / 2 - r; return [-1, 1].map((k) => ({ type: 'cylinder', size: [r, s.h + up], pos: [s.x + (W > D ? k * o : 0), s.y, s.z + (W > D ? 0 : k * o)] })); }),
  notes: 'Chisel-cut river stones with softly rolled edges, sunny cream on top and cool lavender in the shade, under a thick blanket of moss. Somebody will spot the fossil snail curled up in the front. Make it bigger and you get more stones, stepped so Pip can climb them, with the same edges and texture; the seed option cuts a new one. The stones are solid and you can stand on the mossy tops; the little pebble, grass and flowers are only for show.',
};
function flower(m, mat, x, z, h, c, k) {
  m.add(tube([[0, 0, 0], [0.02, h * 0.5, 0.01], [0.04, h, 0.05]], 0.014, 0.014, { seg: 5, rings: 3 }), mat, { p: [x, 0, z], tone: 0x4fb832, ao: false });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(ball(0.05 * k, 7, 5, 0.85, 0.35, 1.15), mat, { p: [x + 0.04 + Math.sin(a) * 0.055 * k, h + Math.cos(a) * -0.03 * k + 0.012, z + 0.05 + Math.cos(a) * 0.05 * k], r: [0.55, a, 0], order: 'YXZ', tone: c, ao: false }); }
  m.add(ball(0.036 * k, 8, 6, 1, 0.8, 1), mat, { p: [x + 0.04, h + 0.02, z + 0.06], tone: C.yellow, ao: false });
}
