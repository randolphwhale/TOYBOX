// What you FEEL inside a zone (wind_zone, weather_zone, gravity_field): many small toys drifting through the box, at the cost of one draw call per kind.
//
//   swarm(g, geo, mat, n, box, pose)     n copies of one little shape. pose(i, t, o) sets o.p (Vector3), o.r (Euler), o.s (Vector3) for copy i.
//                                        Per-copy colour: { tones: (i) => hex }.
//   gusts(g, list, box, flow)            painted wind ribbons that run along curling paths, all in one mesh. See windPath() and flag().
//   runFx(g, t)                          moves everything; call it from animate(). wash() bakes a colour into a shape.
//   where(i, seed)                       three even, un-gridded numbers 0..1 for copy i, so any number of copies fills the box without clumps or rows.
//   crowd(volume, each, min, max)        how many copies: one per `each` cubic metres, so density does not change with the size, with a cap.
import { THREE, V3, M, TAU, rng, clamp, mix, sstep, smooth, metreUV } from '../worldkit.js';

export const crowd = (volume, each, min, max) => clamp(Math.round(volume / each), min, max);
export const where = (i, k = 0.5) => [(k + (i + 1) * 0.8191725) % 1, (k * 1.7 + (i + 1) * 0.6710436) % 1, (k * 2.3 + (i + 1) * 0.5497005) % 1];
export const hold = (u, a = 0.12, b = 0.12) => sstep(0, a, u) * (1 - sstep(1 - b, 1, u)); // grows in at the start of its trip, shrinks away at the end
export const frac = (x) => ((x % 1) + 1) % 1;

// Colour in the vertices: a hex, or fn(x, y, z, nx, ny, nz) -> hex.
export function wash(geo, tone = 0xffffff) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (!g.attributes.uv) metreUV(g); if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), q = new THREE.Color(), old = g.attributes.color;
  for (let i = 0; i < p.count; i++) { q.set(typeof tone === 'function' ? tone(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) : tone); c.set(old ? [q.r * old.getX(i), q.g * old.getY(i), q.b * old.getZ(i)] : [q.r, q.g, q.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const bounds = (mesh, [w, h, d]) => { const b = new THREE.Box3(V3(-w / 2, 0, -d / 2), V3(w / 2, h, d / 2)); mesh.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); mesh.castShadow = mesh.receiveShadow = false; return b; };
const push = (g, fn) => { (g.userData.fx || (g.userData.fx = [])).push(fn); };
export const runFx = (g, t) => { for (const f of g.userData.fx || []) if (typeof f === 'function') f(t); };

export function swarm(g, geo, mat, n, box, pose, { tones = null, name = 'swarm', parent = g } = {}) {
  const G = geo.attributes.color ? geo : wash(geo), mesh = new THREE.InstancedMesh(G, mat, n), o = { p: V3(), r: new THREE.Euler(0, 0, 0, 'YXZ'), s: V3(1, 1, 1) }, q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), c = new THREE.Color();
  mesh.name = name; G.boundingBox = bounds(mesh, box); if (tones) for (let i = 0; i < n; i++) mesh.setColorAt(i, c.set(tones(i)));
  push(g, (t) => { for (let i = 0; i < n; i++) { o.s.set(1, 1, 1); o.r.set(0, 0, 0); pose(i, t, o); mesh.setMatrixAt(i, M4.compose(o.p, q.setFromEuler(o.r), o.s)); } mesh.instanceMatrix.needsUpdate = true; });
  parent.add(mesh); return mesh;
}

// ------------------------------------------------------------------ wind
// One run of the wind along +Z, L metres long, centred: it wanders, turns a full loop on the way and may finish in a snail curl.
// loop: radius (0 = none), at: where along the way (0..1), roll: which way the loop leans, curl: radius of the snail at the end.
export function windPath(L, { loop = 0.35, at = 0.5, roll = 0, curl = 0, sway = 0.12, ph = 0 } = {}) {
  const P = [], z0 = -L / 2, end = L / 2 - (curl ? curl * 1.05 : 0), zl = mix(z0 + loop * 1.2, end - loop * 1.3, at), side = (z) => sway * Math.sin((z - z0) * 1.7 + ph), lift = (z) => sway * 0.7 * Math.sin((z - z0) * 1.25 + ph * 2 + 1), c = Math.cos(roll), s = Math.sin(roll);
  const put = (z, a = 0, b = 0) => P.push(V3(side(z) + a, lift(z) + b, z)), go = (a, b) => { const n = Math.max(2, Math.ceil((b - a) / 0.14)); for (let i = 0; i < n; i++) put(mix(a, b, i / n)); };
  if (loop) { go(z0, zl); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, r = loop * (1 - Math.cos(a)); put(zl + Math.sin(a) * loop + 0.25 * loop * i / 22, -s * r + 0.16 * i / 22 * c, c * r + 0.16 * i / 22 * s); } go(zl + 0.25 * loop, end); } else go(z0, end);
  const e = P.length ? [side(end), lift(end)] : [0, 0]; if (loop) { e[0] += 0.16 * c; e[1] += 0.16 * s; for (let i = P.length - 1; i >= 0 && P[i].z > zl + 0.25 * loop - 1e-6 && i > 0; i--) { if (P[i].x === side(P[i].z)) { P[i].x += 0.16 * c; P[i].y += 0.16 * s; } } }
  if (curl) for (let i = 0; i <= 22; i++) { const u = i / 22, a = u * TAU * 1.2, r = curl * (1 - 0.72 * u); P.push(V3(e[0] - s * (curl - r * Math.cos(a)), e[1] + c * (curl - r * Math.cos(a)), end + Math.sin(a) * r)); } else P.push(V3(e[0], e[1], end));
  return P;
}
const SAMPLES = 72;
function rail(pts) { // even steps along the path, with a frame that never flips (n = the thin way, b = the wide way)
  const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + pts[i].distanceTo(pts[i - 1])); const len = S[S.length - 1], P = [], N = [], B = []; let k = 1;
  for (let j = 0; j <= SAMPLES; j++) { const s = j / SAMPLES * len; while (k < S.length - 1 && S[k] < s) k++; P.push(pts[k - 1].clone().lerp(pts[k], clamp((s - S[k - 1]) / (S[k] - S[k - 1] || 1)))); }
  const T = V3(); let n = null; for (let j = 0; j <= SAMPLES; j++) { T.copy(P[Math.min(SAMPLES, j + 1)]).sub(P[Math.max(0, j - 1)]).normalize(); if (!n) n = Math.abs(T.y) > 0.8 ? V3(0, 0, 1) : V3(0, 1, 0); n = n.clone().addScaledVector(T, -n.dot(T)).normalize(); N.push(n); B.push(T.clone().cross(n)); }
  return { P, N, B, len };
}
// list: { path: [Vector3...], c: [x, y, z] offset, turn: Matrix4 | null, len: metres of ribbon, w: half width, ph: 0..1, speed: metres per second at flow 1, edge, core: colours }
//    or { flag: [x, y, z], len, w, edge, core }: a pennant tied there that streams along `dir`.
// flow(t) -> { run: metres travelled by a speed of 1, pow: 0..1 how hard it blows now }
const PALE = new THREE.Color(0xffffff), RINGS = 26, FLAG = 7;
export function gusts(g, list, box, flow, { dir = [0, 0, 1], name = 'ribbons' } = {}) {
  const R = [], pos = [], col = [], idx = [], c = new THREE.Color(); let v = 0;
  for (const it of list) { const n = it.flag ? FLAG : RINGS, r = { ...it, n, base: v }; if (it.path) { r.rail = rail(it.path.map((p) => { const q = p.clone(); if (it.turn) q.applyMatrix4(it.turn); return q.add(V3(...it.c)); })); } R.push(r);
    for (let j = 0; j <= n; j++) for (let i = 0; i < 4; i++) { pos.push(0, 0, 0); c.set(it.flag ? it.edge : i % 2 ? it.core : it.edge); if (it.flag && i % 2) c.lerp(PALE, 0.32); col.push(c.r, c.g, c.b); if (j < n) { const a = v + j * 4 + i, b = v + j * 4 + (i + 1) % 4; idx.push(a, b, b + 4, a, b + 4, a + 4); } } v += (n + 1) * 4; }
  const geo = new THREE.BufferGeometry(), A = new THREE.BufferAttribute(new Float32Array(pos), 3), N = new THREE.BufferAttribute(new Float32Array(pos.length), 3); A.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', A); geo.setAttribute('normal', N); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v * 2), 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, M(0xffffff, { kind: 'glow' })); mesh.name = name; const b = bounds(mesh, box); geo.boundingBox = b; geo.boundingSphere = mesh.boundingSphere; geo.userData.worldUV = true;
  const p = V3(), n = V3(), s = V3(), D = V3(...dir), up = Math.abs(D.y) > 0.5, X = up ? V3(1, 0, 0) : V3(0, 1, 0);
  const ringAt = (k, w, h) => { // side, front, side, back
    A.setXYZ(k, p.x + s.x * w, p.y + s.y * w, p.z + s.z * w); A.setXYZ(k + 1, p.x + n.x * h, p.y + n.y * h, p.z + n.z * h); A.setXYZ(k + 2, p.x - s.x * w, p.y - s.y * w, p.z - s.z * w); A.setXYZ(k + 3, p.x - n.x * h, p.y - n.y * h, p.z - n.z * h);
    N.setXYZ(k, s.x, s.y, s.z); N.setXYZ(k + 1, n.x, n.y, n.z); N.setXYZ(k + 2, -s.x, -s.y, -s.z); N.setXYZ(k + 3, -n.x, -n.y, -n.z); };
  push(g, (t) => { const { run, pow } = flow(t);
    for (const r of R) {
      if (r.flag) { // hangs when it is calm, streams and flutters when it blows
        const a = mix(-1.15, up ? 0 : 0.06, pow), step = r.len / r.n; p.set(...r.flag); const T = V3();
        for (let j = 0; j <= r.n; j++) { const u = j / r.n, wig = (0.12 + 0.3 * pow) * u * Math.sin(t * 9 * (0.45 + 0.55 * pow) - u * 5 + r.flag[0] * 1.3 + r.flag[2]);
          if (up) T.set(Math.sin(wig), mix(-0.6, 1, pow), mix(0.5, 0, pow)).normalize(); else T.set(Math.sin(wig) * Math.cos(a), Math.sin(a), Math.cos(wig) * Math.cos(a)); s.copy(X).addScaledVector(T, -X.dot(T)).normalize(); n.copy(T).cross(s);
          ringAt(r.base + j * 4, r.w * (1 - 0.93 * u), 0.022 * (1 - 0.6 * u)); p.addScaledVector(T, step); }
        continue;
      }
      const L = r.rail.len, len = Math.min(0.62, r.len / L), u = frac(r.ph + run * r.speed / (L * (1 + len))), head = u * (1 + len), a = clamp(head - len), b2 = clamp(head), body = clamp((b2 - a) / len * 1.6), W = r.w * mix(0.35, 1, pow) * sstep(0, 1, body);
      for (let j = 0; j <= r.n; j++) { const q = j / r.n, x = mix(a, b2, q) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(x)), f = x - i, k = Math.pow(Math.sin(Math.PI * Math.pow(q, 1.9)), 0.75) * W; // thin tail, full head
        p.copy(r.rail.P[i]).lerp(r.rail.P[i + 1], f); n.copy(r.rail.N[i]).lerp(r.rail.N[i + 1], f); s.copy(r.rail.B[i]).lerp(r.rail.B[i + 1], f); ringAt(r.base + j * 4, k, k * 0.62); }
    }
    A.needsUpdate = N.needsUpdate = true; });
  g.add(mesh); return mesh;
}
// How the wind blows over time. gusts: 2 s on, 2 s calm, soft at both ends. Returns flow(t) for gusts() and leaves.
export function breeze({ mode = 'gusts', on = 2, off = 2, calm = 0.1, fixed = null } = {}) {
  if (fixed != null) return (t) => ({ run: t * mix(calm, 1, fixed), pow: fixed });
  if (mode === 'constant') return (t) => ({ run: t, pow: 0.94 + 0.06 * Math.sin(t * 1.7) });
  const T = on + off, K = 120, f = (x) => sstep(0, 0.45, x) * (1 - sstep(on, on + 0.6, x)), I = [0]; for (let i = 0; i < K; i++) I.push(I[i] + mix(calm, 1, f((i + 0.5) / K * T)) * T / K);
  return (t) => { const n = Math.floor(t / T), x = (t / T - n) * K, i = Math.min(K - 1, Math.floor(x)); return { run: n * I[K] + mix(I[i], I[i + 1], x - i), pow: f(t - n * T) }; };
}
// lanes for the wind: even places over a w x h cross-section
export const lanes = (n, w, h, seed = 7) => { const R = rng(seed), nx = Math.max(1, Math.round(Math.sqrt(n * w / h))), ny = Math.ceil(n / nx); return Array.from({ length: n }, (_, i) => { const y = Math.floor(i / nx), row = Math.min(nx, n - y * nx); return [((i % nx + 0.5 + (y % 2 ? 0.17 : -0.17) * (row > 1 ? 1 : 0) + (R() - 0.5) * 0.25) / row - 0.5) * w, ((y + 0.5 + (R() - 0.5) * 0.35) / ny - 0.5) * h]; }); };
export const LEAF = [0xffa62b, 0xff6f4f, 0xffd447, 0xc9ee4a, 0xff8fb0];

// ------------------------------------------------------------------ small shapes
const soup = (tris, cos = 0.5) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); metreUV(g); return smooth(g, cos); };
// a folded leaf along Z with a dent at the stalk, both faces, 32 triangles
export function leaf(L = 0.34) {
  const P = [[-0.5, 0], [-0.3, 0.2], [0, 0.29], [0.28, 0.2], [0.5, 0]], T = [], at = ([z, x], s) => [s * x * L, (Math.abs(x) * 0.55 + z * z * 0.7) * L, z * L], mid = ([z]) => [0, z * z * 0.7 * L, z * L];
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const a = mid(P[i]), b = mid(P[i + 1]), c = at(P[i], s), d = at(P[i + 1], s); for (const t of [[a, b, d], [a, d, c]]) { if (new THREE.Vector3(...t[0]).distanceTo(new THREE.Vector3(...t[2])) < 1e-6 || new THREE.Vector3(...t[1]).distanceTo(new THREE.Vector3(...t[2])) < 1e-6) continue; T.push(t, [t[0], t[2], t[1]]); } }
  return soup(T, 0.6);
}
// turned shape without the empty triangles at its poles
export function spun(profile, seg, cos = -1, turn = 0) { const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg, turn).toNonIndexed(), p = g.attributes.position, T = [], v = (i) => [p.getX(i), p.getY(i), p.getZ(i)], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
  for (let i = 0; i < p.count; i += 3) { const t = [v(i), v(i + 1), v(i + 2)]; if (!same(t[0], t[1]) && !same(t[1], t[2]) && !same(t[0], t[2])) T.push(t); } return soup(T, cos); }
// plump rain drop, tip up, 42 triangles
export const raindrop = (r = 0.06, tall = 5) => spun([[0, -r], [r * 0.85, -r * 0.5], [r * 0.95, r * 0.2], [r * 0.5, r * tall * 0.45], [0, r * tall]], 7);
// snow star: three crossed bars, 36 triangles, thick enough to survive the pixel look
export function snowstar(R = 0.13, w = 0.052, d = 0.05) { const T = []; for (let k = 0; k < 3; k++) { const g = new THREE.BoxGeometry(w, R * 2, d - k * 0.002).toNonIndexed(); g.rotateZ(k * Math.PI / 3); const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) T.push([0, 1, 2].map((j) => [p.getX(i + j), p.getY(i + j), p.getZ(i + j)])); } return soup(T, 0.8); }
// puffy star, domed on both faces, 40 triangles
export function mote(R = 0.13, h = 0.05) { const T = [], o = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i / 10 * TAU, r = i % 2 ? R * 0.56 : R; return [Math.cos(a) * r, Math.sin(a) * r]; }); for (let i = 0; i < 10; i++) { const a = o[i], b = o[(i + 1) % 10]; T.push([[...a, 0], [...b, 0], [0, 0, h]], [[...b, 0], [...a, 0], [0, 0, -h]]); } return soup(T, 0.2); }
