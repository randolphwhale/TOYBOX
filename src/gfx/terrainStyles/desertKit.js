// Shared by the desert designs: paintings with a size of their own, small models in plain colours, and places on walls and edges.
import * as THREE from 'three';
import { rng } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { shiftColour } from '../paletteShades.js';

export const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export const hash = (...a) => { let h = 2166136261; for (const x of a) { h ^= Math.round(x * 64) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; };
// a picture worked out point by point: at(u, v) -> [r, g, b], u and v from 0 to 1, v downwards. It must repeat at the borders.
export function picture(w, h, at) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const p = at((x + 0.5) / w, (y + 0.5) / h); d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
// smooth noise that repeats after nx by ny cells, 0..1
export function soft(nx, ny, seed) {
  const R = rng(seed), t = Float32Array.from({ length: nx * ny }, R), s = (x) => x * x * (3 - 2 * x);
  return (u, v) => { const x = (((u % 1) + 1) % 1) * nx, y = (((v % 1) + 1) % 1) * ny, i = Math.floor(x) % nx, j = Math.floor(y) % ny, a = s(x - Math.floor(x)), b = s(y - Math.floor(y)), I = (i + 1) % nx, J = (j + 1) % ny;
    return mix(mix(t[i + nx * j], t[I + nx * j], a), mix(t[i + nx * J], t[I + nx * J], a), b); };
}
// uneven cells that repeat: at(u, v) -> { id, edge (distance to the nearest border, in cells), x, y (from the cell's middle, in cells) }
// round: how much the corners are rounded off (then `edge` is a smooth distance)
export function cells(nx, ny, seed, jitter = 0.8, round = 0) {
  const R = rng(seed), P = Array.from({ length: nx * ny }, () => [0.5 + (R() - 0.5) * jitter, 0.5 + (R() - 0.5) * jitter]);
  return (u, v) => { const x = (((u % 1) + 1) % 1) * nx, y = (((v % 1) + 1) % 1) * ny, i = Math.floor(x), j = Math.floor(y); let best = 1e9, bx = 0, by = 0, id = 0; const near = [];
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const k = ((i + a + nx) % nx) + nx * ((j + b + ny) % ny), dx = i + a + P[k][0] - x, dy = j + b + P[k][1] - y, d = dx * dx + dy * dy; near.push(dx, dy); if (d < best) { best = d; bx = dx; by = dy; id = k; } }
    let edge = 9, sum = 0; for (let q = 0; q < near.length; q += 2) { const ex = near[q] - bx, ey = near[q + 1] - by, l = ex * ex + ey * ey; if (l > 1e-6) { const d = ((near[q] + bx) * ex + (near[q + 1] + by) * ey) / 2 / Math.sqrt(l); edge = Math.min(edge, d); if (round && d < 1.5) sum += Math.exp(-d / round); } }
    if (round) edge = -round * Math.log(sum);
    return { id, edge, x: -bx, y: -by }; };
}
export const flatPaint = (hex, tall = 1) => () => { const n = soft(120, 120 * tall, 3), m = soft(14, 14 * tall, 4), c = rgb(hex); return picture(256, 256 * tall, (u, v) => { const k = 1 + (n(u, v) - 0.5) * 0.06 + (m(u, v) - 0.5) * 0.04; return c.map((x) => Math.min(255, x * k)); }); };

// A painting laid over the ground's own plain colour, `size` metres to a repeat (the shared tile is 4 m, too small for plates, bricks and
// boulders). base: the plain colour it was painted for. where: 'ground' = laid on whichever way a face points; 'wall' = runs round the
// corners of upright faces and leaves level ones plain.
const textures = new Map();
// tall: how high the picture is for its width. On round land a wall painting follows the surface's own coordinates (uv, metres / 4 along).
export function overlay(key, make, size, base, where = 'ground', lip = 0.94, tall = 1) {
  const tex = { get value() { let t = textures.get(key); if (!t && typeof document !== 'undefined') { t = new THREE.CanvasTexture(make()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; textures.set(key, t); } return t || null; } };
  const code = where === 'ground' ? `vec3 q = p / ${size.toFixed(2)}, dx = dFdx(q), dy = dFdy(q), a = abs(n), c; if (a.y >= max(a.x, a.z) - 0.02) c = textureGrad(tbOver, q.xz, dx.xz, dy.xz).rgb; else if (a.x > a.z) c = textureGrad(tbOver, q.zy, dx.zy, dy.zy).rgb; else c = textureGrad(tbOver, q.xy, dx.xy, dy.xy).rgb;
#ifndef TB_TRI
c = mix(tbBase * ${lip.toFixed(2)}, c, smoothstep(0.45, 0.85, a.y)); // on plain ground the lip shows the slab's own thickness
#endif` : (g, level) => `vec2 m = ${g}, g = m / vec2(${size.toFixed(2)}, ${(size * tall).toFixed(2)}); vec3 c = mix(texture2D(tbOver, g).rgb, tbBase, ${level});`;
  const paint = (id, glsl) => ({ key: key + where + size + lip + tall + id, uniforms: { tbOver: tex, tbBase: { value: new THREE.Color(base) } }, glsl: `uniform sampler2D tbOver; uniform vec3 tbBase; vec3 tbLay(vec3 p, vec3 n, vec3 colour, vec2 uv){ ${glsl}
return colour * c / tbBase; }
#define tbPaint(P, N, C) tbLay(P, N, C, vMapUv) // the uv is declared further down` });
  if (where === 'ground') return paint('', code);
  return { ...paint('', code('vec2(p.x + p.z, -p.y)', 'smoothstep(0.75, 0.95, abs(n.y))')), round: (band) => paint('round' + band, code(`vec2(uv.x * 4.0, uv.y * ${(-band).toFixed(1)})`, '1.0 - smoothstep(0.35, 0.6, abs(determinant(mat2(dFdx(m), dFdy(m)))) / max(length(cross(dFdx(p), dFdy(p))), 1e-9))' /* plain where the coordinates would smear */)) };
}
// The sky's blue light turns pale yellows grey and olive where the sun does not reach. This warms shaded sand and stone again, by as much
// as they have a colour of their own: a maker's white stays white.
export const warm = (k) => ({ key: 'desert' + k, glsl: `vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 colour, float facing){ vec3 w = vec3(0.2126, 0.7152, 0.0722); float top = max(colour.r, max(colour.g, colour.b)), own = (top - min(colour.r, min(colour.g, colour.b))) / max(top, 0.02);
  return lit * mix(vec3(1.0), vec3(1.17, 1.0, 0.8), ${k.toFixed(2)} * own * (1.0 - smoothstep(0.4, 1.0, dot(lit, w) / max(dot(colour, w), 0.02)))); }` });

// ---- small models, each point with a colour of its own ----
let plain = null; export const plainMaterial = () => (plain ||= terrainMaterial({ amp: 0, finish: warm(0.6) }));
const POW = [0.75, 0.9, 1], paints = new Map();
// shift: the maker's own colour for the ground or the walls (dress gets it): models made of the same stuff turn with it
export const colour = (hex, k = 1, shift = null) => { if (shift) hex = shiftColour(hex, shift); const id = hex + k; let c = paints.get(id); if (!c) { const q = new THREE.Color(hex); paints.set(id, c = [q.r, q.g, q.b].map((v, i) => (v * k) ** (1 / POW[i]))); } return c; }; // the shared material bends point colours a little: bend them back
export const newBatch = () => ({ pos: [], nor: [], col: [], idx: [], feet: [] });
const V = new THREE.Vector3(), N3 = new THREE.Matrix3();
// geo: any indexed geometry; tint: a colour, or (x, y, z) in the geometry's own frame -> colour
export function put(B, geo, matrix, tint) {
  const p = geo.attributes.position, n = geo.attributes.normal, first = B.pos.length / 3, fn = typeof tint === 'function'; N3.getNormalMatrix(matrix);
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const c = fn ? tint(V.x, V.y, V.z) : tint; V.applyMatrix4(matrix); B.pos.push(V.x, V.y, V.z); V.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); B.nor.push(V.x, V.y, V.z); B.col.push(c[0], c[1], c[2]); }
  const flip = matrix.determinant() < 0, I = geo.index.array; for (let i = 0; i < I.length; i += 3) B.idx.push(first + I[i], first + I[i + (flip ? 2 : 1)], first + I[i + (flip ? 1 : 2)]);
}
export function batchMesh(B, material = plainMaterial()) {
  if (!B.idx.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', B.pos], ['normal', B.nor], ['color', B.col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(B.pos.length / 3 * 2), 2)); g.setIndex(B.idx);
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
}
const M = new THREE.Matrix4(), S = new THREE.Matrix4(), Rz = new THREE.Matrix4();
// a frame: origin p, x along u, y along v, z = their cross product, turned about z, scaled
export function frame(p, u, v, scale = 1, turn = 0) { const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; M.set(u[0], v[0], w[0], p[0], u[1], v[1], w[1], p[1], u[2], v[2], w[2], p[2], 0, 0, 0, 1); const k = Array.isArray(scale) ? scale : [scale, scale, scale]; return new THREE.Matrix4().copy(M).multiply(Rz.makeRotationZ(turn)).multiply(S.makeScale(...k)); }
// a frame standing on ground whose normal is n, turned about it; y points up out of the ground
export function standing(p, n, scale = 1, turn = 0, lean = 0) { const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l); const k = Array.isArray(scale) ? scale : [scale, scale, scale]; return frame(p, s, n, 1).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationZ(lean)).multiply(new THREE.Matrix4().makeScale(...k)); }
const made = new Map(); export const template = (key, f) => { let g = made.get(key); if (!g) { g = f(); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); made.set(key, g); } return g; };

// ---- places ----
// Spots on the open upright walls of a union of blocks, on an uneven lattice fixed to the wall's plane, so a block made bigger keeps the
// ones it had. Each has `r` metres of open, level wall all round it. -> [{ p, u, n, r, R }]
export function wallSpots(blocks, { cell = [2.6, 2], chance = 0.5, r = [0.3, 0.8], top = 0.3, foot = 0.1, max = 24, skip = null }) {
  const solid = (x, y, z) => blocks.some((b) => x > b.lo[0] && x < b.hi[0] && y > b.lo[1] && y < b.hi[1] && z > b.lo[2] && z < b.hi[2]), out = [];
  blocks.forEach((b) => { for (const [a, sg, face] of [[0, 1, 'right'], [0, -1, 'left'], [2, 1, 'front'], [2, -1, 'back']]) { if (b.faces.includes(face)) continue; const k = 2 - a, at = sg > 0 ? b.hi[a] : b.lo[a];
    const point = (s, y, o) => { const p = [0, y, 0]; p[a] = at + sg * o; p[k] = s; return p; }, open = (s, y) => s > b.lo[k] && s < b.hi[k] && y > b.lo[1] + 0.001 && y < b.hi[1] - (b.faces.includes('top') ? top : 0) && !solid(...point(s, y, 0.05));
    for (let i = Math.floor(b.lo[k] / cell[0]); i * cell[0] < b.hi[k]; i++) for (let j = Math.floor(b.lo[1] / cell[1]); j * cell[1] < b.hi[1]; j++) { const R = rng(hash(i, j, a, sg, at)); if (R() > chance) continue;
      let s = (i + 0.2 + 0.6 * R()) * cell[0], y = (j + 0.2 + 0.6 * R()) * cell[1]; const want = mix(r[0], r[1], R()); // slide it to where it fits
      const lo = b.lo[1] + foot, hi = b.hi[1] - (b.faces.includes('top') ? top : 0.1), fit = Math.min(want, (b.hi[k] - b.lo[k]) / 2 - 0.2, (hi - lo) / 2 - 0.02); if (fit < r[0]) continue; s = clamp(s, b.lo[k] + fit + 0.18, b.hi[k] - fit - 0.18); y = clamp(y, lo + fit, hi - fit);
      let ok = open(s, y); for (let q = 0; q < 8 && ok; q++) ok = open(s + Math.cos(q * TAU / 8) * fit, y + Math.sin(q * TAU / 8) * fit); if (!ok || out.some((o) => o.a === a && o.sg === sg && o.at === at && Math.hypot(o.s - s, o.y - y) < (o.r + fit) * 0.95)) continue;
      const u = [0, 0, 0]; u[k] = a === 2 ? sg : -sg; out.push({ p: point(s, y, 0), u, n: point(0, 0, 0).map((_, q) => (q === a ? sg : 0)), r: fit, R, a, sg, at, s, y }); } } });
  const most = Math.round(max * Math.sqrt(blocks.length)); if (out.length > most) out.sort((x, y) => y.r + hash(y.s, y.y) / 2 ** 33 - x.r - hash(x.s, x.y) / 2 ** 33).length = most; // too many: rather the big ones
  return skip ? out.filter((q) => !skip(q)) : out;
}
// Places along the open edges of the cover, about `every` metres apart: [{ p (on the outer edge, at the top), out, along, run, R, w (room along the edge) }]
export function edgeSpots(runs, { every = 1, jitter = 0.35, chance = 1, ends = 0, max = 140, kinds = ['free'] }) {
  const out = [], list = runs.filter((r) => r.face === 'top' && kinds.includes(r.kind)), total = list.reduce((s, r) => s + Math.hypot(r.to[0] - r.from[0], r.to[2] - r.from[2]), 0), keep = chance; every *= Math.max(1, Math.ceil(total / every / max - 0.15)); // very long edges: further apart, still even
  for (const r of list) { const k = r.out[0] ? 2 : 0, lo = r.from[k] + ends + r.round[0] * 0.5, hi = r.to[k] - ends - r.round[1] * 0.5, at = r.from[2 - k], along = [0, 0, 0]; along[k] = 1;
    for (let i = Math.floor(lo / every); i * every < hi; i++) { const R = rng(hash(i, k, at, r.top)), pass = R() < keep, s = (i + 0.5 + (R() - 0.5) * 2 * jitter) * every; if (!pass || s < lo || s > hi) continue; const p = [0, r.top, 0]; p[k] = s; p[2 - k] = at; out.push({ p, out: r.out, along, run: r, R, w: every }); } }
  return out;
}
// A closed round body from its profile, bottom to top: rows [radius, height, hard?]. The first and last row close to a point. A hard row
// has a crease. shape(angle, row) scales the radius there; bend(x, y, z) -> [x, y, z] moves the finished points.
export function turned(rows, seg = 12, { shape = () => 1, bend = null } = {}) {
  const pos = [], idx = [], ring = (r, y, i) => { const at = pos.length / 3; for (let k = 0; k < seg; k++) { const a = k / seg * TAU, q = r * shape(a, i); const p = [Math.cos(a) * q, y, Math.sin(a) * q]; pos.push(...(bend ? bend(...p) : p)); } return at; };
  const dot = (y) => { const p = [0, y, 0]; pos.push(...(bend ? bend(...p) : p)); return pos.length / 3 - 1; };
  let last = null; const body = rows.slice(1, -1), low = dot(rows[0][1]);
  body.forEach(([r, y, hard], i) => { let here = ring(r, y, i); if (last === null) for (let k = 0; k < seg; k++) idx.push(low, here + k, here + (k + 1) % seg); else for (let k = 0; k < seg; k++) { const j = (k + 1) % seg; idx.push(last + k, here + k, last + j, last + j, here + k, here + j); }
    if (hard) here = ring(r, y, i); last = here; });
  const top = dot(rows[rows.length - 1][1]); for (let k = 0; k < seg; k++) idx.push(last + k, top, last + (k + 1) % seg);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// A closed tube along points [x, y, z], radius r(t) with t = 0..1; both ends are rounded off. squash flattens it along `up`.
export function tube(points, r, { seg = 8, up = [0, 0, 1], squash = 1 } = {}) {
  const pos = [], idx = [], n = points.length, v = points.map((p) => new THREE.Vector3(...p)), U = new THREE.Vector3(...up), T = new THREE.Vector3(), A = new THREE.Vector3(), W = new THREE.Vector3(); let last = null, first = null;
  const row = (c, t, rad) => { A.crossVectors(U, t).normalize(); W.crossVectors(t, A).normalize(); const at = pos.length / 3; for (let k = 0; k < seg; k++) { const a = k / seg * TAU, x = Math.cos(a) * rad, y = Math.sin(a) * rad * squash; pos.push(c.x + A.x * x + W.x * y, c.y + A.y * x + W.y * y, c.z + A.z * x + W.z * y); }
    if (last !== null) for (let k = 0; k < seg; k++) { const j = (k + 1) % seg; idx.push(last + k, last + j, at + k, last + j, at + j, at + k); } else first = at; last = at; };
  const C = new THREE.Vector3(); for (let i = 0; i < n; i++) { T.subVectors(v[Math.min(n - 1, i + 1)], v[Math.max(0, i - 1)]).normalize(); const R = r(i / (n - 1)); if (i === 0) row(C.copy(v[0]).addScaledVector(T, -R * 0.55), T, R * 0.66); row(v[i], T, R); if (i === n - 1) row(C.copy(v[i]).addScaledVector(T, R * 0.55), T, R * 0.66); }
  const e = (c, d, R) => { T.subVectors(v[c], v[d]).normalize(); C.copy(v[c]).addScaledVector(T, R * 0.8); pos.push(C.x, C.y, C.z); return pos.length / 3 - 1; }, a = e(0, 1, r(0)), b = e(n - 1, n - 2, r(1));
  for (let k = 0; k < seg; k++) { const j = (k + 1) % seg; idx.push(a, first + j, first + k, b, last + k, last + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Sides that look the same whatever `sides` says: one plain colour with a painting laid over it, and no ledges
export const oneWall = (hex, paint) => ({ crisp: null, v1: { paint: flatPaint(hex, 4), plain: flatPaint(hex), material: { paint } }, v2: { paint: flatPaint(hex), plain: flatPaint(hex), layers: [[40, 0, '#ffffff']], material: { paint } } });
export const wallFor = (mode, hex, paint) => ({ ...oneWall(hex, paint), crisp: { paint: paint.round(mode === 'v1' ? 16 : 4) } }); // for one of the two choices
// A flat outline [[x, y], ...] given thickness, with softened rims: closed, facing +z, its back at z = -0.04
export const slab = (key, points, depth, bevel = 0.02) => template('slab' + key, () => { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: depth + 0.04 - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1 }); g.translate(0, 0, bevel - 0.04); return g; });
export const archPoints = (w, h, n = 10) => [[-w, -h], [w, -h], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [w * Math.cos(a), h - w + w * Math.sin(a)]; })];
