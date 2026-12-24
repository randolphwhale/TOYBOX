// TOYBOX successor model kit: everything a remodelled piece is made from. Imports three.js only, so a model file works in the
// approval gallery, in the shot tool (dev/models/shot.mjs) and in the game alike. See dev/models/BRIEF.md for how to use it.
//
// Look: "handheld toy platformer". Smooth, chunky, bevelled shapes with a clear silhouette; bright saturated paint; quiet
// hand-painted textures at a fixed size in METRES; soft baked shading in vertex colours; a gentle sky rim. No outlines, no noise.
import * as THREE from 'three';
export { THREE };

// ------------------------------------------------------------------ maths
export const TAU = Math.PI * 2;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// ------------------------------------------------------------------ palette (shared hues so every piece belongs to one game)
export const C = {
  red: 0xe8322f, redDark: 0xb01e2c, orange: 0xff8a1c, yellow: 0xffcf21, gold: 0xffc02e, goldDark: 0xd98a12, cream: 0xfff0cf, white: 0xfdfbf6,
  green: 0x35b83a, greenDark: 0x1f8a3c, leaf: 0x3fb43c, leafLight: 0x86d64a, leafDark: 0x1f8b45, lime: 0xa6e02e, teal: 0x14b8a6, tealDark: 0x0b8579,
  sky: 0x58c4f6, blue: 0x2f7de8, blueDark: 0x1f4fb8, navy: 0x25305e, purple: 0x8b52d8, purpleDark: 0x5f35a5, pink: 0xff7fb0, magenta: 0xe0409a,
  wood: 0xdb9a52, woodLight: 0xf0c07a, woodDark: 0xa9673a, bark: 0xb0733f, barkDark: 0x84522e, stone: 0xb9b3a6, stoneLight: 0xd8d2c2, stoneDark: 0x8b8680,
  slate: 0x6d7a94, iron: 0x6f7a8c, ironDark: 0x454e63, steel: 0xb8c4d4, earth: 0xc48843, clay: 0xd9714a, ink: 0x22213a, black: 0x2a2836, glass: 0xbfeaff, water: 0x2ea9ea, lava: 0xff5a12,
};

// ------------------------------------------------------------------ geometry
// Average normals of vertices sharing a position where the faces meet softer than `cos` (1 = always crisp, -1 = always smooth).
export function smooth(g, cos = 0.3) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; (map.get(k) || map.set(k, []).get(k)).push(i); }
  const src = n.array.slice();
  for (const l of map.values()) if (l.length > 1) for (const i of l) {
    let x = 0, y = 0, z = 0; const ax = src[i * 3], ay = src[i * 3 + 1], az = src[i * 3 + 2];
    for (const j of l) { const bx = src[j * 3], by = src[j * 3 + 1], bz = src[j * 3 + 2]; if (ax * bx + ay * by + az * bz > cos) { x += bx; y += by; z += bz; } }
    const m = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / m, y / m, z / m);
  }
  return g;
}
// Grid of rings -> closed skin. pt(u, v) -> Vector3; u goes round, v bottom to top. UVs in metres unless uvm = false.
export function skinGrid(seg, rings, pt, { capA = false, capB = false, uvm = true } = {}) {
  const pos = [], uv = [], idx = [], P = [];
  for (let j = 0; j <= rings; j++) { P.push([]); for (let i = 0; i <= seg; i++) P[j].push(pt((i % seg) / seg, j / rings)); }
  // metre UVs: u = arc length round the widest ring (snapped by the material's tile when it matters), v = mean length up the skin
  let per = 0; for (const r of P) { let s = 0; for (let i = 0; i < seg; i++) s += r[i].distanceTo(r[i + 1]); per = Math.max(per, s); }
  const vs = [0]; for (let j = 1; j <= rings; j++) { let s = 0; for (let i = 0; i < seg; i++) s += P[j][i].distanceTo(P[j - 1][i]); vs.push(vs[j - 1] + s / seg); }
  if (uvm) per = Math.max(1, Math.round(per)); // whole metres round: 1 m (and 1/2, 1/4 m) tiles close without a seam
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const q = P[j][i]; pos.push(q.x, q.y, q.z); uv.push(uvm ? i / seg * per : i / seg, uvm ? vs[j] : j / rings); }
  const w = seg + 1;
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const cap = (j, flip) => {
    const base = pos.length / 3; let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < seg; i++) { cx += P[j][i].x; cy += P[j][i].y; cz += P[j][i].z; }
    pos.push(cx / seg, cy / seg, cz / seg); uv.push(cx / seg, cz / seg);
    for (let i = 0; i < seg; i++) { const q = P[j][i]; pos.push(q.x, q.y, q.z); uv.push(q.x, q.z); }
    for (let i = 0; i < seg; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % seg); flip ? idx.push(base, b, a) : idx.push(base, a, b); }
  };
  if (capA) cap(0, true); if (capB) cap(rings, false);
  let vol = 0; const A = V3(), B = V3(), D = V3();
  for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); D.fromArray(pos, idx[i + 2] * 3); vol += A.dot(B.cross(D)); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g);
}
// Loft up Y through rings [y, rx, rz, cz = 0, squareness = 2 (2 round, 4+ boxy), cx = 0]; Catmull-Rom between them.
// f(u, v, y) optional radius multiplier (lumps, flutes, scallops).
export function loft(S, { seg = 20, rings = 0, capA = true, capB = true, f = null } = {}) {
  rings = rings || (S.length - 1) * 2;
  const at = (v) => { const x = v * (S.length - 1), i = Math.min(S.length - 2, Math.floor(x)), t = x - i, o = [], a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) { const D = k === 4 ? 2 : 0; o.push(cr(a[k] ?? D, b[k] ?? D, c[k] ?? D, d[k] ?? D, t)); } return o; };
  return skinGrid(seg, rings, (u, v) => { const [y, rx, rz, cz, e, cx] = at(v), a = u * TAU, s = -Math.sin(a), c = -Math.cos(a);
    let r = 1 / Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), 1 / e); if (f) r *= f(u, v, y);
    return V3(cx + s * Math.max(rx, 1e-4) * r, y, cz + c * Math.max(rz, 1e-4) * r); }, { capA, capB });
}
// Tube along points (Catmull-Rom). w(v), h(v) = half width / half thickness (h along `up`), numbers or functions.
export function tube(pts, w, h = w, { seg = 8, rings = 10, up = V3(0, 1, 0), closed = false, caps = true, square = 2 } = {}) {
  pts = pts.map((p) => (Array.isArray(p) ? V3(...p) : p)); const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const W = typeof w === 'function' ? w : () => w, H = typeof h === 'function' ? h : () => h, fr = [];
  // parallel transport frames from `up`, so a tube may point anywhere without flipping
  let n0 = null; for (let j = 0; j <= rings; j++) { const v = j / rings, q = closed ? v % 1 : v, p = c.getPointAt(q), T = c.getTangentAt(q); let n;
    if (!n0) { n = up.clone().addScaledVector(T, -up.dot(T)); if (n.lengthSq() < 1e-4) { n.set(1, 0, 0).addScaledVector(T, -T.x); if (n.lengthSq() < 1e-4) n.set(0, 0, 1); } } else n = n0.clone().addScaledVector(T, -n0.dot(T));
    n.normalize(); n0 = n; fr.push([p, T.clone().cross(n).normalize(), n]); }
  if (closed) { const a = fr[0], b = fr[rings]; const ang = Math.atan2(b[2].dot(a[1]), b[2].dot(a[2])); for (let j = 1; j <= rings; j++) { const T = fr[j][1].clone().cross(fr[j][2]), q = new THREE.Quaternion().setFromAxisAngle(T.normalize(), 0); q.setFromAxisAngle(T, ang * j / rings); fr[j][1].applyQuaternion(q); fr[j][2].applyQuaternion(q); }
    if (fr[rings][2].dot(a[2]) < 0.99) for (let j = 1; j <= rings; j++) { const T = fr[j][1].clone().cross(fr[j][2]).normalize(), q = new THREE.Quaternion().setFromAxisAngle(T, -2 * ang * j / rings); fr[j][1].applyQuaternion(q); fr[j][2].applyQuaternion(q); } }
  return skinGrid(seg, rings, (u, v) => { const [p, sd, n] = fr[Math.round(v * rings)], a = u * TAU, x = Math.cos(a), y = Math.sin(a), r = square === 2 ? 1 : 1 / Math.pow(Math.pow(Math.abs(x), square) + Math.pow(Math.abs(y), square), 1 / square);
    return p.clone().addScaledVector(sd, x * r * W(v)).addScaledVector(n, y * r * H(v)); }, { capA: !closed && caps, capB: !closed && caps });
}
// Lying ring (torus-like band) at height y; rx, rz = radii, w = half width across, h = half height.
export const ring = (y, rx, rz, w, h = w, { n = 16, seg = 8, rings = 28, square = 2 } = {}) => tube(Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return V3(Math.sin(a) * rx, y, -Math.cos(a) * rz); }), w, h, { closed: true, seg, rings, square });
// Turned shape (vase, post, wheel, bell...) from a side profile of [radius, y] points, bottom to top.
// Corners are filleted: a point may carry its own fillet radius [r, y, fillet]; `fillet` is the default. Crisp enough, never razor sharp.
export function lathe(profile, { seg = 24, fillet = 0.04, steps = 3, cos = 0.5 } = {}) {
  const pts = roundPath(profile, fillet, steps, false); const rows = pts.length;
  const pos = [], uv = [], idx = []; let v = 0; const rm = Math.max(...pts.map((p) => p[0])), per = Math.max(1, Math.round(TAU * rm));
  for (let j = 0; j < rows; j++) { if (j) v += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); for (let i = 0; i <= seg; i++) { const a = (i % seg) / seg * TAU; pos.push(Math.sin(a) * pts[j][0], pts[j][1], Math.cos(a) * pts[j][0]); uv.push(i / seg * per, v); } }
  const w = seg + 1; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (pts[j][0] > 1e-5) idx.push(a, b, d); if (pts[j + 1][0] > 1e-5) idx.push(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, cos);
}
// Round the corners of a polyline [[x, y, r?], ...] with small arcs (quadratic). closed: a loop.
export function roundPath(pts, r = 0.05, steps = 3, closed = true) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], rr = p[2] ?? r; if ((!closed && (i === 0 || i === n - 1)) || rr <= 0) { out.push([p[0], p[1]]); continue; }
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]); if (la < 1e-6 || lb < 1e-6) continue;
    const ka = Math.min(rr, la * 0.49) / la, kb = Math.min(rr, lb * 0.49) / lb, A = [mix(p[0], a[0], ka), mix(p[1], a[1], ka)], B = [mix(p[0], b[0], kb), mix(p[1], b[1], kb)];
    for (let k = 0; k <= steps; k++) { const t = k / steps, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  }
  return out;
}
// Box with rounded edges, centred on x/z, standing on y = 0. r = edge radius in metres (never scales with the size). UVs in metres per face.
export function rbox(w, h, d, r = 0.06, { seg = 2 } = {}) {
  r = Math.max(0.001, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)); const pos = [], nor = [], uv = [], idx = [];
  const H = [w / 2 - r, h / 2 - r, d / 2 - r], cuts = (L) => { const o = []; for (let i = 0; i <= seg; i++) o.push([-L, -Math.PI / 4 + i / seg * Math.PI / 4]); for (let i = 0; i <= seg; i++) o.push([L, i / seg * Math.PI / 4]); return o; };
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const a = (ax + 1) % 3, b = (ax + 2) % 3, U = cuts(H[a]), W = cuts(H[b]), base = pos.length / 3;
    for (const [q, qa] of W) for (const [p, pa] of U) {
      const n = [0, 0, 0]; n[ax] = s; n[a] = Math.tan(pa); n[b] = Math.tan(qa); const l = Math.hypot(...n); n[0] /= l; n[1] /= l; n[2] /= l;
      const c = [0, 0, 0]; c[ax] = s * H[ax]; c[a] = p; c[b] = q; const x = c[0] + n[0] * r, y = c[1] + n[1] * r + h / 2, z = c[2] + n[2] * r; pos.push(x, y, z); nor.push(...n);
      if (ax === 0) uv.push(-s * z, y); else if (ax === 1) uv.push(x, -s * z); else uv.push(s * x, y);
    }
    const m = U.length; for (let j = 0; j < W.length - 1; j++) for (let i = 0; i < m - 1; i++) { const i0 = base + j * m + i, i1 = i0 + 1, i2 = i0 + m, i3 = i2 + 1; s > 0 ? idx.push(i0, i1, i3, i0, i3, i2) : idx.push(i0, i3, i1, i0, i2, i3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// Pillow: like rbox but the faces swell outward (cushions, puffy toys). puff = how far, in metres.
export function pillow(w, h, d, r = 0.1, puff = 0.05, n = 6) {
  const g = new THREE.BoxGeometry(w, h, d, n, n, n), p = g.attributes.position, H = [w / 2, h / 2, d / 2], v = V3(), q = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = [v.x, v.y, v.z]; q.set(...a.map((x, k) => clamp(x, -(H[k] - r), H[k] - r))); v.sub(q); if (v.lengthSq() > 1e-12) v.normalize().multiplyScalar(r); v.add(q);
    const e = a.map((x, k) => 1 - (x / H[k]) ** 2); v.x += Math.sign(a[0]) * puff * e[1] * e[2] * (Math.abs(a[0]) / H[0]); v.y += Math.sign(a[1]) * puff * e[0] * e[2] * (Math.abs(a[1]) / H[1]); v.z += Math.sign(a[2]) * puff * e[0] * e[1] * (Math.abs(a[2]) / H[2]); p.setXYZ(i, v.x, v.y + h / 2, v.z); }
  metreUV(g); return smooth(g, 0.2);
}
// Flat outline [[x, y, cornerRadius?], ...] (counter-clockwise, front view) pushed out to `depth` with rounded edges, centred on z = 0.
// holes: more outlines. round = default corner radius of the outline, bevel = edge rounding. Emblems, signs, arrows, gears, brackets.
export function extrude(outline, depth = 0.2, { bevel = 0.04, round = 0.04, holes = [], steps = 3, bseg = 2, curve = 8 } = {}) {
  const S = (o) => (o instanceof THREE.Shape || o instanceof THREE.Path ? o.getPoints(curve) : roundPath(o, round, steps).map((p) => V2(p[0], p[1])));
  const sh = new THREE.Shape(S(outline)); for (const h of holes) sh.holes.push(new THREE.Path(S(h)));
  const b = Math.min(bevel, depth / 2 - 1e-3), g0 = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: bseg, curveSegments: curve });
  g0.translate(0, 0, -depth / 2 + b); const g = weld(g0); metreUV(g); return smooth(g, 0.55);
}
const weld = (g) => (g.index ? g.toNonIndexed() : g); // ExtrudeGeometry is a triangle soup; smooth() averages by position
export const starPts = (R = 0.5, r = R * 0.52, n = 5, cy = 0) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + i / (n * 2) * TAU, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q + cy]; });
export const circlePts = (r = 0.5, n = 24, cx = 0, cy = 0, ry = r) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry, 0]; });
export const rectPts = (w, h, cx = 0, cy = 0) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
export const arrowPts = (w = 0.6, h = 0.8, shaft = 0.4) => { const s = w * shaft / 2, y = h * 0.05; return [[-s, -h / 2], [s, -h / 2], [s, y], [w / 2, y], [0, h / 2], [-w / 2, y], [-s, y]]; };
export const gearPts = (R = 0.5, teeth = 8, depth = 0.1) => { const o = []; for (let i = 0; i < teeth; i++) for (const [f, q] of [[0.06, R - depth], [0.18, R], [0.42, R], [0.54, R - depth]]) { const a = (i + f) / teeth * TAU; o.push([Math.cos(a) * q, Math.sin(a) * q]); } return o; };
export const heartPts = (s = 1, n = 28) => Array.from({ length: n }, (_, i) => { const t = -i / n * TAU + Math.PI; const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [x / 34 * s, (y + 2.5) / 34 * s, 0]; });
// Smooth lumpy ball (foliage clumps, clouds, stones). amp 0..0.3, f = lump frequency, sq = squash y.
export function lump(r = 0.5, { amp = 0.12, f = 2.2, seed = 1, detail = 3, sq = 1, flat = null } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = V3(), R = rng(seed), o = Array.from({ length: 5 }, () => [V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(f * (0.7 + R() * 0.8)), R() * TAU]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let k = 0; for (const [d, ph] of o) k += Math.sin(v.dot(d) + ph); v.multiplyScalar(r * (1 + amp * k / 2.2)); v.y *= sq; if (flat != null && v.y < flat) v.y = flat + (v.y - flat) * 0.12; p.setXYZ(i, v.x, v.y, v.z); }
  metreUV(g); return smooth(g, -1);
}
export const ball = (r = 0.5, ws = 18, hs = 12, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); return g; };
export const cyl = (rt, rb, h, { seg = 20, bevel = 0.03 } = {}) => lathe([[0, 0], [rb, 0], [rt, h], [0, h]], { seg, fillet: Math.min(bevel, h * 0.49) }); // rounded-edge cylinder on y = 0
// Move vertices: fn(v) edits the Vector3 in place (bend, taper, wobble, lean). Normals are rebuilt.
export function warp(g, fn, cos = 0.3) { const p = g.attributes.position, v = V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); } return smooth(g, cos); }
// UVs in metres by dominant axis (box projection); `tile` metres per repeat is set on the texture, not here.
export function metreUV(g, k = 1) {
  if (g.index) { const h = g.toNonIndexed(); g.index = null; for (const a of Object.keys(g.attributes)) g.deleteAttribute(a); for (const [a, b] of Object.entries(h.attributes)) g.setAttribute(a, b); }
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), A = V3(), B = V3(), D = V3(), n = V3();
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); D.fromBufferAttribute(p, i + 2); n.copy(B).sub(A).cross(D.clone().sub(A)); const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    for (let j = 0; j < 3; j++) { const q = [A, B, D][j]; const s = y >= x && y >= z ? [q.x, -q.z * Math.sign(n.y || 1)] : x >= z ? [-q.z * Math.sign(n.x), q.y] : [q.x * Math.sign(n.z), q.y]; uv[(i + j) * 2] = s[0] * k; uv[(i + j) * 2 + 1] = s[1] * k; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// Turn / flip a geometry's UVs (wood grain along the plank's length: grain runs along V by default).
export const turnUV = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); return g; };
export const shiftUV = (g, a, b) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + a, u.getY(i) + b); return g; };
// Plank: rounded board, length along `axis`, grain along the length, each with its own piece of the wood texture (seed).
export function plank(len, wide, thick, { axis = 'x', r = 0.035, seed = 1, wobble = 0 } = {}) {
  const g = rbox(wide, len, thick, r); const R = rng(seed * 77 + 5); shiftUV(g, R() * 3.7, R() * 5.3);
  if (wobble) { const a = R() * 6, b = R() * 6; warp(g, (v) => { v.x += Math.sin(v.y * 2.1 + a) * wobble; v.z += Math.sin(v.y * 1.6 + b) * wobble * 0.5; }, 0.75); }
  g.translate(0, -len / 2, 0); if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return g; // centred on the origin
}
export function mergeGeos(list) { // position, normal, uv, color
  let n = 0; const L = list.map((g) => (g.index ? g.toNonIndexed() : g)); for (const g of L) n += g.attributes.position.count;
  const o = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(n * s).fill(k === 'color' ? 1 : 0); let i = 0; for (const g of L) { const q = g.attributes[k]; if (q) a.set(q.array.subarray(0, q.count * s), i); i += g.attributes.position.count * s; } o.setAttribute(k, new THREE.BufferAttribute(a, s)); } return o;
}

// ------------------------------------------------------------------ painted textures (canvas). All tile, all sized in metres.
const hasDom = typeof document !== 'undefined';
export const css = (c, a = 1) => { const n = new THREE.Color(c).getHex(); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
export const tint = (c, l = 0, s = 0, h = 0) => new THREE.Color(c).offsetHSL(h, s, l).getHex(); // lighter / darker / shifted version of a colour
const TX = new Map();
// paint(key, w, h, metresPerTile, fn(g, w, h)) -> cached repeating texture. Colours painted here are final sRGB colours.
export function paint(key, w, h, metres, fn, { repeat = true, pixel = false } = {}) {
  if (!hasDom) return null; if (TX.has(key)) return TX.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (pixel) t.magFilter = THREE.NearestFilter;
  const m = Array.isArray(metres) ? metres : [metres, metres]; if (repeat && metres) t.repeat.set(1 / m[0], 1 / m[1]); TX.set(key, t); return t;
}
export const wrapDraw = (g, S, H, fn) => { for (const x of [-S, 0, S]) for (const y of [-H, 0, H]) { g.save(); g.translate(x, y); fn(); g.restore(); } };
export function softBlobs(g, w, h, seed, n, r0, r1, cols, a) { const R = rng(seed); for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = r0 + R() * (r1 - r0), c = cols[(R() * cols.length) | 0]; wrapDraw(g, w, h, () => { if (x < -r) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, css(c, a)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }); } }
const tileBlur = (g, w, h, px) => { const b = document.createElement('canvas'); b.width = w * 3; b.height = h * 3; const q = b.getContext('2d'); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) q.drawImage(g.canvas, i * w, j * h); g.filter = `blur(${px}px)`; g.drawImage(b, w, h, w, h, 0, 0, w, h); g.filter = 'none'; };
// White-based textures multiply the material colour, so one texture serves every colour.
export const TEX = {
  // painted wood: a clean light board with a few broad soft grain bands, along V. 1 x 2 m
  wood: () => paint('wood', 256, 512, [1, 2], (g, w, h) => { g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, w, h); const R = rng(5); g.lineCap = 'round';
    for (let i = 0; i < 34; i++) { const x = R() * w, a = R() * 6.28, amp = 3 + R() * 7, dark = R() < 0.55; g.strokeStyle = dark ? `rgba(168,98,44,${0.12 + R() * 0.14})` : 'rgba(255,255,255,0.6)'; g.lineWidth = 2 + R() * 7; wrapDraw(g, w, 0, () => { g.beginPath(); for (let y = 0; y <= h; y += 16) { const X = x + Math.sin(y / h * 6.2832 + a) * amp + Math.sin(y / h * 12.566 + a * 2) * amp * 0.4; y ? g.lineTo(X, y) : g.moveTo(X, y); } g.stroke(); }); }
    tileBlur(g, w, h, 1); }),
  // bark: long soft vertical ridges. 1 x 1 m
  bark: () => paint('bark', 256, 256, 1, (g, w, h) => { g.fillStyle = '#f8f0e6'; g.fillRect(0, 0, w, h); const R = rng(9); g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * h, l = 40 + R() * 90, b = (R() - 0.5) * 16; g.strokeStyle = R() < 0.65 ? `rgba(120,66,30,${0.14 + R() * 0.14})` : 'rgba(255,240,215,0.4)'; g.lineWidth = 3 + R() * 6; wrapDraw(g, w, h, () => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b, y + l / 2, x, y + l); g.stroke(); }); } tileBlur(g, w, h, 1.2); }),
  // quiet mottled stone. 2 m
  stone: () => paint('stone', 256, 256, 2, (g, w, h) => { g.fillStyle = '#f2efe9'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 40, 18, 60, ['#8f8a94', '#ffffff', '#b9a890'], 0.2); softBlobs(g, w, h, 8, 90, 3, 9, ['#7c7884', '#ffffff'], 0.26); }),
  // brushed / painted metal: nearly flat with faint long streaks. 2 m
  metal: () => paint('metal', 256, 256, 2, (g, w, h) => { g.fillStyle = '#f6f7fa'; g.fillRect(0, 0, w, h); const R = rng(12); for (let i = 0; i < 130; i++) { g.fillStyle = R() < 0.5 ? 'rgba(60,70,100,0.06)' : 'rgba(255,255,255,0.4)'; const y = R() * h, x = R() * w, l = 40 + R() * 140; wrapDraw(g, w, 0, () => g.fillRect(x, y, l, 1 + R())); } softBlobs(g, w, h, 6, 12, 40, 90, ['#8790a8', '#ffffff'], 0.12); }),
  // soft cloth weave with big gentle folds of tone. 0.5 m
  cloth: () => paint('cloth', 128, 128, 0.5, (g, w, h) => { g.fillStyle = '#f7f4f0'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? 'rgba(60,40,70,0.07)' : 'rgba(255,255,255,0.5)'; g.fillRect(x, y, 4, 4); } tileBlur(g, w, h, 0.6); }),
  // foliage: big overlapping painterly leaf dabs in close tones, always bright. 1.2 m
  leaves: () => paint('leaves', 256, 256, 1.2, (g, w, h) => { g.fillStyle = '#dfe9d2'; g.fillRect(0, 0, w, h); const R = rng(21), N = 520; for (let i = 0; i < N; i++) { const x = R() * w, y = R() * h, r = 11 + R() * 8, a = Math.PI / 2 + (R() - 0.5) * 2.2, l = R(); const c = l < 0.4 ? [212, 228, 200] : l < 0.78 ? [234, 242, 220] : [255, 255, 236]; wrapDraw(g, w, h, () => { g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(96,140,84,0.13)'; leafPath(g, r * 1.1, 1.6); g.fill(); g.fillStyle = `rgba(${c},0.8)`; leafPath(g, r, 0); g.fill(); }); } tileBlur(g, w, h, 1.1); }),
  // twisted rope, along V. 0.25 m
  rope: () => paint('rope', 64, 64, 0.25, (g, w, h) => { g.fillStyle = '#f3e6cf'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (let i = -2; i < 6; i++) { const y = i * 32; g.strokeStyle = 'rgba(110,64,24,0.5)'; g.lineWidth = 6; g.beginPath(); g.moveTo(-8, y + 40); g.lineTo(72, y); g.stroke(); g.strokeStyle = 'rgba(255,252,238,0.7)'; g.lineWidth = 5; g.beginPath(); g.moveTo(-8, y + 56); g.lineTo(72, y + 16); g.stroke(); } g.filter = 'blur(1px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none'; }),
  // worn paint: almost flat, softly uneven. 2 m
  paint: () => paint('paint', 128, 128, 2, (g, w, h) => { g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 3, 16, 20, 50, ['#8d86a8', '#ffffff'], 0.09); }),
  // paper / parchment. 1 m
  paper: () => paint('paper', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fbf4e2'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 5, 22, 12, 34, ['#d9b877', '#ffffff'], 0.16); }),
};
function leafPath(g, r, o) { g.beginPath(); g.moveTo(-r, o); g.quadraticCurveTo(0, -r * 0.8 + o, r, o); g.quadraticCurveTo(0, r * 0.8 + o, -r, o); g.closePath(); }
// Any picture that belongs to one face (sign, screen, book page, poster): UV 0..1, no repeat. fn draws in pixels.
export const picture = (key, w, h, fn, o) => paint('pic:' + key, w, h, 0, fn, { repeat: false, ...o });
// a flat panel for a picture, facing +Z, w x h metres, centred; sits just proud of the face behind it
export const panel = (w, h) => new THREE.PlaneGeometry(w, h);

// ------------------------------------------------------------------ materials (cached; never edit one in place: clone it first)
// One soft sky rim shared by all: edges turned away from the viewer catch the sky, stronger on top. That, the vertex shade and
// the painted reflection below are the whole lighting trick; everything else is plain Lambert / Phong, as cheap as the terrain.
export const RIM = { color: { value: new THREE.Color(0xd8f0ff) }, k: { value: 0.2 } };
function rimmed(m, k) {
  m.onBeforeCompile = (s) => { s.uniforms.uRimC = RIM.color; s.uniforms.uRimK = { value: k };
    s.fragmentShader = 'uniform vec3 uRimC; uniform float uRimK;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 rn = normalize(vNormal); float up = (vec4(rn, 0.0) * viewMatrix).y * 0.5 + 0.5; float rf = pow(1.0 - clamp(dot(rn, normalize(vViewPosition)), 0.0, 1.0), 2.6); outgoingLight += (diffuseColor.rgb * 0.75 + 0.25) * uRimC * rf * up * uRimK; }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'tbRim' + m.type; m.userData.rim = k; return m;
}
let ENV; // painted sky / horizon / ground picture that metal, glass and glossy paint mirror
export function envTex() { if (ENV || !hasDom) return ENV; ENV = paint('env', 256, 128, 0, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#8fd0ff'], [0.3, '#dff4ff'], [0.46, '#ffffff'], [0.5, '#fff3cf'], [0.53, '#a8b8a0'], [0.7, '#8a8f8c'], [1, '#5f5a63']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h); for (const [x, y, rx, ry] of [[60, 34, 26, 12], [180, 26, 18, 10]]) { const r = g.createRadialGradient(x, y, 0, x, y, rx); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.6, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(x - rx, y - rx, rx * 2, rx * 2); } }, { repeat: false }); ENV.mapping = THREE.EquirectangularReflectionMapping; return ENV; }
const MC = new Map();
// M(color, {tex: 'wood'|..|Texture, kind: 'matte'|'gloss'|'metal'|'glass'|'glow', opacity, emissive, glow (0..1 self light), side, rim})
//  matte: wood, stone, cloth, plants, earth (Lambert)       gloss: painted toys, plastic, ceramic (soft highlight + faint reflection)
//  metal: gold, brass, steel (clear painted reflection)     glass: see-through, reflective       glow: unlit bright (lamps, beams)
export function M(color = 0xffffff, o = {}) {
  const kind = o.kind || 'matte', t = typeof o.tex === 'string' ? TEX[o.tex]() : o.tex || null;
  const key = [new THREE.Color(color).getHex(), kind, t ? t.uuid : '', o.opacity ?? '', o.emissive ?? '', o.glow ?? '', o.side ?? '', o.rim ?? '', o.alphaTest ?? '', o.reflect ?? '', o.offset ?? ''].join('|');
  if (MC.has(key)) return MC.get(key);
  const b = { color, map: t, vertexColors: true, side: o.side ?? THREE.FrontSide }; let m;
  if (kind === 'glow') m = new THREE.MeshBasicMaterial(b);
  else if (kind === 'matte') m = rimmed(new THREE.MeshLambertMaterial(b), o.rim ?? 0.2);
  else { const P = { gloss: [46, 0x3a3a3a, 0.1], metal: [70, 0x8a7a5a, 0.5], glass: [90, 0xffffff, 0.45] }[kind]; m = new THREE.MeshPhongMaterial({ ...b, shininess: P[0], specular: P[1], envMap: envTex(), reflectivity: o.reflect ?? P[2], combine: kind === 'metal' ? THREE.MixOperation : THREE.AddOperation }); if (kind === 'metal') { m.combine = THREE.MultiplyOperation; m.reflectivity = o.reflect ?? 0.55; m.color.multiplyScalar(1.25); } rimmed(m, o.rim ?? 0.25); }
  if (o.opacity != null || kind === 'glass') { m.transparent = true; m.opacity = o.opacity ?? 0.35; m.depthWrite = o.depthWrite ?? false; }
  if (o.alphaTest) { m.alphaTest = o.alphaTest; }
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -o.offset; } // decals lying on a face
  if (m.emissive && (o.emissive != null || o.glow)) { m.emissive.set(o.emissive ?? color); m.emissiveIntensity = o.glow ?? 1; if (t && o.emissive == null) m.emissiveMap = t; }
  m.userData.tb = { color, kind, tex: typeof o.tex === 'string' ? o.tex : null }; MC.set(key, m); return m;
}
// Ready-made favourites
export const mats = {
  wood: (c = C.wood) => M(c, { tex: 'wood' }), bark: (c = C.bark) => M(c, { tex: 'bark' }), stone: (c = C.stone) => M(c, { tex: 'stone' }), leaves: (c = C.leaf) => M(c, { tex: 'leaves' }), cloth: (c = C.red) => M(c, { tex: 'cloth' }), rope: (c = 0xe0b878) => M(c, { tex: 'rope' }),
  paint: (c = C.red) => M(c, { tex: 'paint', kind: 'gloss' }), gold: () => M(C.gold, { kind: 'metal' }), brass: () => M(0xe0a040, { kind: 'metal' }), steel: () => M(C.steel, { kind: 'metal', tex: 'metal' }), iron: (c = C.iron) => M(c, { kind: 'metal', tex: 'metal', reflect: 0.3 }), glass: (c = C.glass, a = 0.35) => M(c, { kind: 'glass', opacity: a }), glow: (c = C.yellow) => M(c, { kind: 'glow' }),
};

// ------------------------------------------------------------------ building
// Model: collects meshes under named moving nodes. Everything under one node with one material is merged into one mesh.
//   const m = new Model(); const lid = m.node('lid', [0, 0.6, -0.3]);           // a pivot that will move
//   m.add(rbox(1, .6, .8, .08), mats.wood(), { p: [0, 0, 0] });  m.add(geo, mat, { in: lid, p, r, s, shade, shadow:false })
//   return m.done({ ao: 0.55 });
export class Model {
  constructor() { this.root = new THREE.Group(); this.root.userData.node = true; this.items = []; }
  node(name, p = [0, 0, 0], parent = this.root, r = [0, 0, 0]) { const g = new THREE.Group(); g.name = name; g.position.set(...p); g.rotation.set(...r); g.userData.node = true; (parent || this.root).add(g); return g; }
  // o: p position, r rotation, s scale (number or [x,y,z]), in: node, shade: number | fn(x,y,z,nx,ny,nz) -> brightness (local, before p/r/s)
  //    tone: colour multiplier (hex) baked in vertices (vary planks / leaves without new materials); ao:false keep out of the baked shade
  add(geo, mat, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) metreUV(g);
    const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(1), old = g.attributes.color, P = g.attributes.position, N = g.attributes.normal, t = o.tone != null ? new THREE.Color(o.tone) : null;
    for (let i = 0; i < n; i++) { let k = typeof o.shade === 'function' ? o.shade(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : o.shade ?? 1; for (let j = 0; j < 3; j++) c[i * 3 + j] = k * (old ? old.array[i * old.itemSize + j] : 1) * (t ? [t.r, t.g, t.b][j] : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const mt = new THREE.Matrix4().compose(V3(...(o.p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]), o.order || 'YXZ')), Array.isArray(o.s) ? V3(...o.s) : V3(1, 1, 1).multiplyScalar(o.s ?? 1)); g.applyMatrix4(mt);
    if (mt.determinant() < 0) for (const a of Object.values(g.attributes)) for (let i = 0; i < n; i += 3) for (let j = 0; j < a.itemSize; j++) { const x = (i + 1) * a.itemSize + j, y = (i + 2) * a.itemSize + j, q = a.array[x]; a.array[x] = a.array[y]; a.array[y] = q; }
    this.items.push({ g, mat, node: o.in || this.root, ao: o.ao !== false, shadow: o.shadow !== false, order: o.order2 || 0 }); return this;
  }
  // ao: strength of the baked soft shade (0 off). ground: false for pieces that hang in the air. Returns the Group.
  done({ ao = 0.55, ground = true, reach = 0.35 } = {}) {
    this.root.updateMatrixWorld(true); if (ao > 0) bakeAO(this.items, ao, ground, reach);
    const by = new Map(); for (const it of this.items) { const k = it.node.uuid + it.mat.uuid + it.shadow; (by.get(k) || by.set(k, []).get(k)).push(it); }
    for (const l of by.values()) { const mesh = new THREE.Mesh(mergeGeos(l.map((i) => i.g)), l[0].mat), see = l[0].mat.transparent && l[0].mat.opacity < 0.8; mesh.castShadow = l[0].shadow && !see && l[0].mat.type !== 'MeshBasicMaterial'; mesh.receiveShadow = !see; mesh.geometry.userData.worldUV = true; l[0].node.add(mesh); }
    return this.root;
  }
}
// Soft shade where surfaces meet: the model is dropped into a coarse occupancy grid and each vertex looks outward along its
// normal for how full the space in front of it is. A few milliseconds per model; big flat faces need some vertices to show it.
function bakeAO(items, strength, ground, reach) {
  const v = V3(), n = V3(), box = new THREE.Box3(), W = [];
  for (const it of items) { const P = it.g.attributes.position, a = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(it.node.matrixWorld); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; if (it.ao) box.expandByPoint(v); } W.push(a); }
  if (box.isEmpty()) return; const sz = box.getSize(V3()), cell = Math.max(0.045, Math.max(sz.x, sz.y, sz.z) / 56), nx = Math.ceil(sz.x / cell) + 5, ny = Math.ceil(sz.y / cell) + 5, nz = Math.ceil(sz.z / cell) + 5, o = box.min.clone().addScalar(-2 * cell), G = new Uint8Array(nx * ny * nz);
  const A = V3(), B = V3(), D = V3();
  items.forEach((it, k) => { if (!it.ao || it.mat.transparent) return; const a = W[k]; for (let i = 0; i < a.length; i += 9) { A.fromArray(a, i); B.fromArray(a, i + 3).sub(A); D.fromArray(a, i + 6).sub(A); const s = Math.min(80, Math.ceil(Math.max(B.length(), D.length(), B.distanceTo(D)) / (cell * 0.8))); for (let p = 0; p <= s; p++) for (let q = 0; q <= s - p; q++) { const x = ((A.x + (B.x * p + D.x * q) / s - o.x) / cell) | 0, y = ((A.y + (B.y * p + D.y * q) / s - o.y) / cell) | 0, z = ((A.z + (B.z * p + D.z * q) / s - o.z) / cell) | 0; G[(z * ny + y) * nx + x] = 1; } } });
  const occ = (x, y, z) => { if (ground && y < box.min.y) return 0.7; const i = Math.floor((x - o.x) / cell), j = Math.floor((y - o.y) / cell), k = Math.floor((z - o.z) / cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : G[(k * ny + j) * nx + i]; };
  const R = rng(3), dirs = Array.from({ length: 14 }, () => V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize()), dist = [1.9, 3.2, 5, 7.5].map((d) => Math.min(d * cell, reach * d / 5)); const nm = new THREE.Matrix3(), memo = new Map();
  items.forEach((it, k) => { if (!it.ao) return; const a = W[k], N = it.g.attributes.normal, c = it.g.attributes.color.array; nm.getNormalMatrix(it.node.matrixWorld);
    for (let i = 0; i < N.count; i++) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2], key = `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)},${Math.round(n.x * 4)},${Math.round(n.y * 4)},${Math.round(n.z * 4)}`; let s = memo.get(key);
      if (s == null) { let h = 0, w = 0; for (const d of dirs) { const dx = n.x * 1.15 + d.x, dy = n.y * 1.15 + d.y, dz = n.z * 1.15 + d.z, l = Math.hypot(dx, dy, dz) || 1; let blocked = 0; for (const t of dist) { const e = Math.max(t, 1.7 * cell); if (!blocked) { const q = occ(x + n.x * cell * 1.1 + dx / l * e, y + n.y * cell * 1.1 + dy / l * e, z + n.z * cell * 1.1 + dz / l * e); if (q) blocked = q * (1 - t / (dist[3] * 1.6)); } } h += blocked; w++; } s = 1 - strength * Math.pow(h / w, 0.85); memo.set(key, s); }
      c[i * 3] *= s; c[i * 3 + 1] *= mix(s, 1, 0.03); c[i * 3 + 2] *= mix(s, 1, 0.1); } }); // shade leans a little cool
}
// Spread `n = round(length / pitch)` items over a length, centred: positions and the true pitch (repeat, never stretch).
export const spread = (len, pitch, min = 1) => { const n = Math.max(min, Math.round(len / pitch)), p = len / n; return Array.from({ length: n }, (_, i) => ({ i, n, p, x: -len / 2 + (i + 0.5) * p })); };
// Two half-planes crossed / fanned etc. are not provided on purpose: leaves and grass are solid little shapes.
export function blade(h = 0.4, w = 0.05, bend = 0.12, seg = 4) { const g = tube([[0, 0, 0], [0, h * 0.5, bend * 0.3], [0, h, bend]], (v) => w * (1 - v * v * 0.92), (v) => w * 0.35 * (1 - v * 0.8), { seg: 5, rings: seg, up: V3(0, 0, 1) }); return g; }
export function countTris(o) { let t = 0, d = 0; o.traverse((m) => { if (m.isMesh) { d++; t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }); return { tris: Math.round(t), draws: d }; }
