import { Model, spread, THREE, TAU, clamp, mix, M, paint, rng, css, wrapDraw, lathe, tube, tint } from '../worldkit.js';
import { steel } from './_h_metal.js';
import { addFlame, flickerRow } from './_h_flame.js';
// Oil Puddle: a thin near-black pool with a rounded wet lip. Three things make it oil:
//   1. the outline: a main pool with splash lobes, a finger or two and loose drops (a smooth union of simple shapes, traced and meshed),
//   2. a mirror: painted clouds 3 m above the pool, looked up along the reflected view ray, so they slide as the camera moves,
//   3. a rainbow film: a hand-painted colour ramp read along flowing contour lines that hug the shore and slowly drift.
// Everything is in metres. A bigger pool gets more lobes, drops and contours, never bigger ones.

const OIL = 0x120e1a, SKY = 0x5fb2f2, TIN = 0xe23a30, FILM = { teal: 0x1fd0c0, pink: 0xe23fae, gold: 0xffc53a };

// ------------------------------------------------------------------ outline
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
// Kinds of lobe, walked round the shore in this order: [root radius, tip radius, reach from the pool, lean along the shore, drop in the notch after it].
// One fat, one thin, one middling: a splash with a big, a medium and a small shape in it, and round ends, never points.
const LOBES = [[0.42, 0.43, 0.37, 0.02, 0], [0.17, 0.17, 0.35, 0.06, 0.1], [0.34, 0.35, 0.36, 0, 0], [0.27, 0.28, 0.36, -0.03, 0.075], [0.36, 0.38, 0.27, 0, 0.12]];
function shapes(w, d) {
  const wide = Math.min(w, d), long = Math.max(w, d), k = clamp(wide / 2, 0.2, 1.3), strip = long > wide * 1.7, m = (strip ? 0.44 : 0.37) * k, hw = w / 2 - m, hd = d / 2 - m, r = Math.min(hw, hd, 0.9), a = hw - r, b = hd - r, q = r * TAU / 4;
  const seg = [2 * a, q, 2 * b, q, 2 * a, q, 2 * b, q], L = seg.reduce((x, y) => x + y), n = Math.max(5, Math.round(L / (0.8 * k * clamp(0.75 + L / k / 16, 1, 1.45)))), parts = [], drops = [];
  const shore = (u) => { // a point on the pool's own edge, the way out, and how much room there is that way
    let x = (((u % 1) + 1) % 1) * L, s = 0; while (s < 7 && x > seg[s]) x -= seg[s++];
    const e = s >> 1, f = seg[s] ? x / seg[s] : 0, g = (s & 1 ? f : 0) * TAU / 4 + e * TAU / 4, nx = Math.sin(g), nz = Math.cos(g), t = s & 1 ? 1 : f * 2 - 1;
    const px = [a * t, a, -a * t, -a][e] + nx * r, pz = [b, -b * t, -b, b * t][e] + nz * r;
    return [px, pz, nx, nz, Math.min(Math.abs(nx) > 1e-6 ? (w / 2 - px * Math.sign(nx)) / Math.abs(nx) : 9, Math.abs(nz) > 1e-6 ? (d / 2 - pz * Math.sign(nz)) / Math.abs(nz) : 9)]; };
  if (strip) spread(long, 1.25 * k + 0.2).forEach(({ x, i, n }) => { const q = wide / 2 * [0.84, 0.62, 0.76, 0.56][i % 4], o = (wide / 2 - q - 0.02) * (i % 2 ? 1 : -1), c = clamp(x + (i % 3 - 1) * 0.12 * k, q - long / 2, long / 2 - q), v = w > d ? [c, o] : [o, c]; parts.push([...v, q, ...v, q]); }); // a slick is a row of pools of different sizes
  for (let i = 0; i < n; i++) {
    const [rb, rt, reach, lean, drop] = LOBES[i % 5], u = i + 0.16 + 0.12 * Math.sin(i * 2.4), [px, pz, nx, nz, room] = shore(u / n), out = Math.min(room, reach * k) - rt * k, l = lean * k;
    parts.push([px - nx * 0.2 * k, pz - nz * 0.2 * k, rb * k, px + nx * out + nz * l, pz + nz * out - nx * l, rt * k]);
    if (drop) drops.push([0.5, 0.36, 0.64, 0.25, 0.75].map((v) => { const [x, z, mx, mz, far] = shore((u + v) / n), o = Math.min(far, 0.46 * k) - drop * k; return [x + mx * o, z + mz * o, drop * k, mx, mz, far - o - drop * k]; })); // a few places to try
  }
  return { a, b, r, k, parts, drops };
}
function field(w, d) { // signed distance in metres, below zero inside
  const S = shapes(w, d), sk = 0.16 * S.k;
  const loose = []; const f = (x, z) => {
    const qx = Math.abs(x) - S.a, qz = Math.abs(z) - S.b; let v = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - S.r;
    for (const [ax, az, ra, bx, bz, rb] of S.parts) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)); v = smin(v, Math.hypot(x - ax - dx * t, z - az - dz * t) - mix(ra, rb, t), sk); }
    for (const [cx, cz, r] of loose) v = Math.min(v, Math.hypot(x - cx, z - cz) - r);
    return v;
  };
  f.pool = (x, z) => { const keep = loose.splice(0), v = f(x, z); loose.push(...keep); return v; }; // the main pool alone
  // a loose drop lies clear of the pool, or it is left out
  for (const tries of S.drops) place: for (const [x, z, r, nx, nz, more] of tries) for (let o = 0; o <= Math.max(0, more) + 1e-6; o += 0.02) if (f(x + nx * o, z + nz * o) > r + 0.09 * S.k) { loose.push([x + nx * o, z + nz * o, r]); break place; }
  f.k = S.k; return f;
}
// closed loops of the zero line: [x, z, nx, nz] with n pointing out, more points where it curves
function trace(f, w, d) {
  const small = Math.min(1, f.k), c = Math.max(0.04 * small, Math.max(w, d) / 260), nx = Math.ceil(w / c) + 4, nz = Math.ceil(d / c) + 4, ox = -nx * c / 2, oz = -nz * c / 2, V = [], next = new Map(), P = new Map();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) V.push(f(ox + i * c, oz + j * c));
  const id = (i, j) => j * (nx + 1) + i, cut = (p, q) => { const k = Math.min(p, q) * 2 + (Math.abs(p - q) === 1 ? 0 : 1); if (!P.has(k)) { const t = V[p] / (V[p] - V[q]), X = (o) => ox + (o % (nx + 1)) * c, Z = (o) => oz + Math.floor(o / (nx + 1)) * c; P.set(k, [mix(X(p), X(q), t), mix(Z(p), Z(q), t)]); } return k; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], E = []; // in and out crossings while walking round the cell
    for (let e = 0; e < 4; e++) { const p = q[e], o = q[(e + 1) % 4]; if ((V[p] < 0) !== (V[o] < 0)) E.push([V[p] < 0, cut(p, o)]); }
    for (let e = 0; e < E.length; e++) if (E[e][0]) next.set(E[e][1], E[(e + 1) % E.length][1]);
  }
  const loops = []; while (next.size) { const L = []; let k = next.keys().next().value; while (next.has(k)) { L.push(P.get(k)); const n = next.get(k); next.delete(k); k = n; } if (L.length > 5) loops.push(L); }
  const grad = (x, z) => { const e = 0.004, gx = f(x + e, z) - f(x - e, z), gz = f(x, z + e) - f(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
  return loops.map((L) => {
    const fine = L.map(([x, z]) => { for (let i = 0; i < 2; i++) { const g = grad(x, z), v = f(x, z); x -= g[0] * v; z -= g[1] * v; } return [x, z, ...grad(x, z)]; }), o = [fine[0]];
    for (let i = 1; i < fine.length; i++) { const p = o[o.length - 1], q = fine[i], far = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.acos(clamp(p[2] * q[2] + p[3] * q[3], -1, 1)); if (far > 0.16 * small || (far > 0.028 * small && turn > 0.21)) o.push(q); }
    if (Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.03 * small) o.pop();
    const xs = o.map((p) => p[0]), wide = Math.max(...xs) - Math.min(...xs);
    for (let i = 0, D = Math.min(0.1 * small, wide * 0.36); o.length > 8 && i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], x = q[0] - p[0], z = q[1] - p[1]; if (x * (x - D * (q[2] - p[2])) + z * (z - D * (q[3] - p[3])) < 0 && Math.hypot(D * (q[2] - p[2]), D * (q[3] - p[3])) > 0.02 * small) { o.splice((i + 1) % o.length, 1); i = Math.max(-1, i - 2); } } // no point may cross its neighbour on the way in
    return o;
  });
}
// ------------------------------------------------------------------ mesh
// Delaunay triangles of a loop plus loose inner points, kept where they lie inside the loop (points are nudged by a hair, as round drops confuse it)
function fill(loop, inner) {
  const p = [...[...loop, ...inner].map(([x, z], i) => [x + Math.sin(i * 7.1) * 1e-4, z + Math.cos(i * 4.3) * 1e-4]), [-1e3, -800], [1e3, -810], [30, 1e3]], n = p.length - 3; let T = [[n, n + 1, n + 2]];
  const circ = (t) => { const [a, b, c] = t.map((i) => p[i]), D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])), A = a[0] ** 2 + a[1] ** 2, B = b[0] ** 2 + b[1] ** 2, C = c[0] ** 2 + c[1] ** 2, x = (A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / D, y = (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / D; t.c = [x, y, (a[0] - x) ** 2 + (a[1] - y) ** 2]; return t; }; T.forEach(circ);
  for (let i = 0; i < n; i++) { const [x, y] = p[i], E = new Map(), keep = []; for (const t of T) { if ((x - t.c[0]) ** 2 + (y - t.c[1]) ** 2 < t.c[2]) for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], r = b + '_' + a; E.has(r) ? E.delete(r) : E.set(a + '_' + b, [a, b]); } else keep.push(t); } for (const [a, b] of E.values()) keep.push(circ([a, b, i])); T = keep; }
  const inside = (x, y) => { let s = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i], b = loop[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) s = !s; } return s; };
  return T.filter((t) => t.every((i) => i < n) && inside((p[t[0]][0] + p[t[1]][0] + p[t[2]][0]) / 3, (p[t[0]][1] + p[t[1]][1] + p[t[2]][1]) / 3));
}
// rows: [distance in from the shore, height, lean of the normal (0 up, 1 outward)]. uv = (distance in from the shore, uvY(loop, i))
function sheet(loops, f, rows, { step = 0.22 } = {}) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const L of loops) {
    let ar = 0; L.forEach((p, i) => { const q = L[(i + 1) % L.length]; ar += p[0] * q[1] - q[0] * p[1]; }); const R = Math.sqrt(Math.abs(ar) / TAU), last = rows[rows.length - 1], c = Math.min(1, R * 0.72 / last[0]), base = pos.length / 3, n = L.length; let s = 0; const arc = L.map((p, i) => { const q = L[(i + n - 1) % n]; return (s += i ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0); }), per = Math.max(1, Math.round(s)) / s;
    for (const [q, y, l] of rows) L.forEach(([x, z, nx, nz], i) => { const D = q > 0 ? q * c : q, m = Math.sqrt(1 - l * l); pos.push(x - nx * D, y * Math.sqrt(c), z - nz * D); nor.push(nx * l, m, nz * l); uv.push(D, arc[i] * per); });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * n + i, b = base + j * n + (i + 1) % n; ar < 0 ? idx.push(a, b, b + n, a, b + n, a + n) : idx.push(a, b + n, b, a, a + n, b + n); }
    const o = base + (rows.length - 1) * n, ring = L.map((_, i) => [pos[(o + i) * 3], pos[(o + i) * 3 + 2]]), inner = [];
    if (c === 1) { const xs = L.map((p) => p[0]), zs = L.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), g = Math.max(step, Math.sqrt(Math.abs(ar) / 2 / 260)); const e = last[0] * 2; let j = 0; if (rows.length > 4) L.forEach(([x, z, nx, nz], i) => { const X = x - nx * e, Z = z - nz * e; if (Math.abs(f(X, Z) + e) < e * 0.04 && inner.every(([a, b]) => Math.hypot(a - X, b - Z) > e * 0.35)) inner.push([X, Z]); }); const near = inner.length; // a second line inside the shore keeps the film's bands parallel to it
      for (let z = z0 + g * 0.31; z < Math.max(...zs); z += g * 0.87, j++) for (let x = x0 + g * (j % 2 ? 0.52 : 0.03); x < Math.max(...xs); x += g) if (f(x, z) < -(near ? e : last[0]) - g * 0.42) inner.push([x + 1e-4 * j, z]); } else inner.push([ring.reduce((a, p) => a + p[0], 0) / n + 1e-4, ring.reduce((a, p) => a + p[1], 0) / n]);
    for (const [x, z] of inner) { pos.push(x, last[1] * Math.sqrt(c), z); nor.push(0, 1, 0); uv.push(Math.max(last[0] * c, -f(x, z)), 0.5); }
    for (const [a, b, e] of fill(ring, inner)) { const A = (o + a) * 3, B = (o + b) * 3, C = (o + e) * 3; (pos[B + 2] - pos[A + 2]) * (pos[C] - pos[A]) - (pos[B] - pos[A]) * (pos[C + 2] - pos[A + 2]) > 0 ? idx.push(o + a, o + b, o + e) : idx.push(o + a, o + e, o + b); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('uv', new F(uv, 2)); g.setIndex(idx); return g;
}
// ------------------------------------------------------------------ paint
// little painted clouds, 4 m to the tile: red = how much cloud, green = its shaded belly
const clouds = () => paint('oilClouds', 512, 512, 0, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const puff = (x, y, s, list) => wrapDraw(g, w, h, () => { for (const [col, dy, k] of [['#ff0000', 0, 1], ['#ffff00', -5, 0.86]]) { g.fillStyle = col; for (const [a, b, r] of list) { g.beginPath(); g.ellipse(x + a * s, y + b * s + dy * s, r * s * k, r * s * k * 0.8, 0, 0, 7); g.fill(); } } });
  const A = [[-34, 6, 16], [-12, -4, 23], [16, 0, 20], [38, 8, 13]], B = [[-26, 4, 16], [0, -5, 24], [26, 5, 15]], D = [[-40, 5, 14], [-18, -3, 20], [8, 1, 17], [32, 6, 13], [50, 8, 8]];
  for (const [x, y, s, l] of [[70, 80, 1.1, A], [236, 150, 0.8, B], [420, 60, 0.6, D], [330, 292, 1.15, D], [90, 330, 0.65, B], [470, 220, 0.75, A], [190, 440, 0.95, D], [430, 420, 0.9, B], [30, 200, 0.45, B], [320, 30, 0.4, A], [290, 400, 0.4, A]]) puff(x, y, s, l);
}, { repeat: true });
// one turn of the rainbow: bare oil, teal, bare, magenta melting into gold, bare
const ramp = (FILM) => paint('oilRamp' + FILM, 256, 4, 0, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, w, 0), [t, m, o] = FILM; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  for (const [x, c, a] of [[0, t, 0], [0.05, t, 0.85], [0.08, t, 1], [0.24, t, 1], [0.32, 0x4a63e8, 1], [0.4, m, 1], [0.54, m, 1], [0.61, o, 1], [0.72, o, 1], [0.78, o, 0], [1, t, 0]]) q.addColorStop(x, css(c, a));
  g.fillStyle = q; g.fillRect(0, 0, w, h);
}, { repeat: true });
export const oilTime = { value: 0 };
const MATS = {};
function oilMat(fire = 0, pal = {}) {
  const film = Object.keys(FILM).map((k) => new THREE.Color(pal[k] || FILM[k]).getHex()), oil = new THREE.Color(pal.oil || OIL).getHex(), key = [fire, oil, ...film].join(); if (MATS[key]) return MATS[key]; const MAT = MATS[key] = new THREE.MeshLambertMaterial({ color: oil, vertexColors: true }); const U = { uOilT: oilTime, uClouds: { value: clouds() }, uRamp: { value: ramp(film) }, uSky: { value: new THREE.Color(fire ? 0xff7a1e : SKY) }, uFire: { value: fire } };
  MAT.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vOilW; varying vec3 vOilP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvOilP = vec3(position.xz, uv.x); vOilW = (modelMatrix * vec4(transformed, 1.0)).xyz;').replace('#include <common>', '#include <common>\n#ifndef USE_UV\n#endif');
    s.fragmentShader = `uniform float uOilT; uniform sampler2D uClouds, uRamp; uniform vec3 uSky; uniform float uFire; varying vec3 vOilW, vOilP;\n` + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 N = inverseTransformDirection(normalize(vNormal), viewMatrix), V = normalize(cameraPosition - vOilW), R = reflect(-V, N);
      float lit = clamp(dot(outgoingLight, vec3(0.333)) / dot(diffuseColor.rgb, vec3(0.333)), 0.0, 1.0), nv = clamp(dot(N, V), 0.0, 1.0), F = pow(1.0 - nv, 2.2), T = uOilT;
      vec2 p = vOilP.xy; float e = vOilP.z, E = 0.2 * (1.0 - exp(-e / 0.2));
      // film thickness: hugs the shore, folded by slow swirls
      vec2 q = p + 0.16 * vec2(sin(p.y * 2.7 + T * 0.13), sin(p.x * 2.3 - T * 0.11 + 1.7)); q += 0.09 * vec2(sin(q.y * 5.1 - T * 0.17 + 0.6), sin(q.x * 4.7 + T * 0.15));
      float k = E * 5.5 + 0.8 * sin(q.x * 2.1 + q.y * 1.3 + 0.8) + 0.6 * sin(q.y * 2.9 - q.x * 1.1 + 2.1) - T * 0.035;
      float patchy = smoothstep(-0.25, 0.35, sin(q.x * 1.9 - q.y * 1.5 + 0.4) + 0.55 * sin(q.y * 2.6 + q.x * 0.7 - 0.9));
      vec3 film = texture2D(uRamp, vec2(k, 0.5), -2.0).rgb * patchy * smoothstep(0.03, 0.1, e);
      // the painted sky, 3 m up the mirror ray
      float up = max(R.y, 0.24); vec2 c = (vOilW.xz + R.xz / up * 2.0) / 5.2; vec4 cl = texture2D(uClouds, c, -2.0); float calm = smoothstep(0.1, 0.125, e), white = calm * smoothstep(0.35, 0.6, cl.r), top = smoothstep(0.35, 0.6, cl.g);
      vec3 sky = uSky * (0.02 + 0.5 * F * F) * smoothstep(-0.05, 0.3, R.y) + white * mix(mix(vec3(0.42, 0.6, 0.9), vec3(1.0, 0.35, 0.05), uFire), mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.72, 0.2), uFire), top) * (0.5 + 0.4 * F);
      // the wet lip: a crisp sun streak where it faces the light, and a thin line of sky all along its crest
      float bend = step(0.012, 1.0 - N.y), gl = dot(N, normalize(vec3(-0.45, 1.0, 0.72) * 0.55 + V)), aw = min(fwidth(gl), 0.012) + 0.004, glint = bend * smoothstep(0.965 - aw, 0.965 + aw, gl);
      float crest = smoothstep(0.008, 0.03, 1.0 - N.y) * (1.0 - smoothstep(0.045, 0.1, 1.0 - N.y)) * smoothstep(-0.35, 0.75, dot(normalize(N.xz + 1e-5), normalize(vec2(-0.45, 0.72)))) * (0.65 + 0.35 * sin(p.x * 4.3 + p.y * 3.1));
      outgoingLight += (sky * (1.0 - 0.5 * dot(film, vec3(0.4))) + film * (0.62 + 0.2 * F) * (1.0 - 0.6 * uFire) + mix(uSky, vec3(1.0), 0.25) * crest * 0.52 + 0.95 * glint) * mix(0.4, 1.0, lit);
    }\n#include <opaque_fragment>`);
  };
  MAT.customProgramCacheKey = () => 'tbOil'; return MAT;
}
// What the oil leaves on the ground: a damp hem while the pool lies there, the scorched patch once it has burnt off. Red of the vertex colour = how solid.
let STAIN; const CHAR = 0x2a2024;
const stainMat = () => { if (STAIN) return STAIN;
  STAIN = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2, map: paint('oilChar', 256, 256, 2, (g, w, h) => {
    g.fillStyle = css(CHAR); g.fillRect(0, 0, w, h); const r = rng(8); g.lineCap = 'round';
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, a = r() * TAU, l = 14 + r() * 26; g.strokeStyle = css([0x4d3d40, 0x181218, 0x66544f][i % 3], 0.3); g.lineWidth = 5 + r() * 9; wrapDraw(g, w, h, () => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); } }) });
  STAIN.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'float eat = 0.5 + 0.25 * (sin(vMapUv.x * 27.0 + sin(vMapUv.y * 19.0) * 1.6) + sin(vMapUv.y * 31.0 + sin(vMapUv.x * 17.0) * 1.8)); float in1 = smoothstep(0.0, 0.5, vColor.r * 1.5 - 0.5 * eat); diffuseColor.rgb = mix(vec3(0.24, 0.1, 0.025), diffuseColor.rgb, mix(1.0, smoothstep(0.35, 0.62, vColor.r - 0.3 * eat), vColor.g)); diffuseColor.a = in1 * mix(0.6, 0.92, vColor.g);'); };
  STAIN.customProgramCacheKey = () => 'tbOilStain'; return STAIN; };
function stain(f, w, d, burnt) { // burnt: a wider hem of singed ground round the char
  const o = burnt > 1 ? 0.055 : 0.02, f2 = (x, z) => (burnt > 1 ? f.pool : f)(x, z) - o; f2.k = f.k; const g = sheet(trace(f2, w, d), f2, (burnt ? [[0, 0.012, 0], [0.05, 0.012, 0], [0.1, 0.012, 0], [0.17, 0.012, 0]] : [[0, 0.012, 0], [0.05, 0.012, 0]]).map(([q, ...o]) => [q * Math.min(1, f.k), ...o]), { step: 0.6 }), P = g.attributes.position, U = g.attributes.uv, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { c[i * 3] = clamp(U.getX(i) / (burnt ? 0.17 : 0.05) / Math.min(1, f.k)); c[i * 3 + 1] = burnt ? 1 : 0; U.setXY(i, P.getX(i), P.getZ(i)); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
// ------------------------------------------------------------------ the tipped can (an option)
const tin = (red) => paint('oilTin' + red, 256, 128, 0, (g, w, h) => { // once round, foot at the bottom
  g.fillStyle = css(red); g.fillRect(0, 0, w, h); g.fillStyle = css(tint(red, -0.13, -0.05, -0.02)); g.fillRect(0, h - 12, w, 12); g.fillStyle = 'rgba(255,170,130,0.55)'; g.fillRect(0, 0, w, 7);
  g.fillStyle = '#fff0d2'; g.fillRect(0, 38, w, 54); g.fillStyle = '#ffc53a'; g.fillRect(0, 38, w, 5); g.fillRect(0, 87, w, 5); g.fillStyle = 'rgba(120,20,40,0.35)'; g.fillRect(0, 92, w, 4);
  for (const x of [64, 192]) { g.fillStyle = '#1a1424'; g.beginPath(); g.moveTo(x, 43); g.bezierCurveTo(x + 5, 53, x + 15, 60, x + 15, 69); g.arc(x, 69, 15, 0, Math.PI); g.bezierCurveTo(x - 15, 60, x - 5, 53, x, 43); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.arc(x, 69, 9, 0.35 * Math.PI, 0.8 * Math.PI); g.stroke(); }
}, { repeat: false });
const CAN = { r: 0.24, h: 0.56 };
function canSpot(f, w, d) { // where the shore lies towards the back left corner: mouth of the can, and the way back to the pool
  let q = Math.hypot(w, d) / 2 + 0.2; const l = Math.hypot(w, d), ux = -w / l, uz = -d / l; while (q > 0.1 && f(ux * q, uz * q) > -0.12) q -= 0.02;
  return { x: ux * q, z: uz * q, yaw: Math.atan2(-ux, -uz) };
}
function addCan(m, f, w, d, pal = {}) {
  const c = canSpot(f, w, d), n = m.node('can', [c.x, 0, c.z], m.root, [0, c.yaw, 0]), { r, h } = CAN, o = { in: n, r: [Math.PI / 2, 0, 0], p: [0, r + 0.018, -h - 0.35] }; // lies along +Z, mouth at the origin
  const body = lathe([[r, 0.02, 0], [r, h - 0.02, 0]], { seg: 20 }), u = body.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) / Math.max(1, Math.round(TAU * r))) + 0.12, u.getY(i) / (h - 0.04)); m.add(body, M(0xffffff, { kind: 'gloss', tex: tin(new THREE.Color(pal.can || TIN).getHex()), reflect: 0.03 }), o);
  m.add(lathe([[0, 0.025], [r - 0.03, 0.025, 0.01], [r - 0.025, 0, 0.006], [r + 0.018, 0, 0.012], [r + 0.018, 0.035, 0.012], [r - 0.005, 0.04, 0]], { seg: 20, steps: 2 }), steel(), o);
  m.add(lathe([[r - 0.005, h - 0.04, 0], [r + 0.018, h - 0.035, 0.012], [r + 0.018, h, 0.012], [r - 0.02, h + 0.01, 0.01], [0.075, h + 0.13, 0.03], [0.055, h + 0.27, 0.01], [0.075, h + 0.275, 0.008], [0.075, h + 0.31, 0.008], [0.045, h + 0.31, 0.006], [0.04, h + 0.26]], { seg: 20, steps: 2 }), steel(), o);
  const y = r + 0.018, run = tube([[0, y - 0.01, -0.12], [0, y - 0.014, -0.03], [0, y - 0.04, 0.03], [0, 0.14, 0.07], [0, 0.03, 0.08]], (v) => mix(0.036, 0.026, Math.sin(v * Math.PI)) + 0.05 * Math.max(0, v - 0.8) * 5, undefined, { seg: 8, rings: 9, caps: false }); run.attributes.uv.array.fill(0); m.add(run, oilMat(0, pal), { in: n, ao: false, shadow: false }); // the last of it still runs out
  return n;
}
const EDGE = [[0, 0, 0.95], [0.008, 0.024, 0.86], [0.028, 0.043, 0.6], [0.06, 0.054, 0.26], [0.1, 0.058, 0]];
// where the flames stand: one tall one near the middle of each stretch, small ones round it
function fires(f, w, d) {
  const k = f.k, c = [], out = [], sp = Math.max(1, Math.sqrt(w * d / 7) / k); // big fires get wider spacing, so a pool never costs more than about a dozen flames
  for (let z = -d / 2; z < d / 2; z += 0.11 * k) for (let x = -w / 2; x < w / 2; x += 0.11 * k) { const v = -f(x, z) / k; if (v > 0.2) c.push([x, z, v]); } c.sort((a, b) => b[2] - a[2]);
  for (const [x, z, v] of c) if (out.every(([X, Z, , r]) => Math.hypot(X - x, Z - z) > (r + (v > 0.4 ? 0.36 : 0.22)) * k * sp)) out.push([x, z, clamp(0.36 + v * 1.1, 0.5, 1) * Math.min(1.25, Math.sqrt(sp)) * (out.length % 3 === 1 ? 0.85 : 1), v > 0.4 ? 0.36 : 0.22]);
  return out;
}
export default {
  id: 'elem_oil_puddle', label: 'Oil Puddle', family: 'Hazards', size: [2, 0.1, 2],
  build(opts = {}) {
    const [w, , d] = opts.size || [2, 0.1, 2], st = opts.state || 'oil', pal = { ...opts.$look?.palette, ...opts.palette }, m = new Model(), f = field(w, d), k = f.k;
    m.add(stain(f, w, d, ['oil', 'burning', 'burnt'].indexOf(st)), stainMat(), { in: m.node('stain'), ao: false, shadow: false });
    if (st !== 'burnt') {
      const oil = m.node('oil'); m.add(sheet(trace(f, w, d), f, EDGE.map(([q, y, l]) => [q * Math.min(1, k), y * Math.min(1, 0.4 + 0.6 * k), l])), oilMat(st === 'burning' ? 1 : 0, pal), { in: oil, ao: false, shadow: false });
      if (st === 'burning') { const F = fires(f, w, d); for (const j of [0, 1]) { const at = F.filter((_, i) => i % 2 === j); if (at.length) addFlame(m, { name: 'flame' + j, p: [0, -0.03, 0], r: 0.4 * k, h: 1.15 * k, at, seg: 9, rings: 8, parent: oil }); } } // they sit in the oil node, so they shrink with it
    }
    if (opts.can) addCan(m, f, w, d, pal);
    return m.done({ ao: 0 });
  },
  animate(group, t) { oilTime.value = t; for (const i of [0, 1]) { const n = group.getObjectByName('flame' + i); if (n) flickerRow(n, t + i * 0.53); } },
  variants: [{ label: 'Normal, 2 x 2', opts: {} }, { label: 'Burning', opts: { state: 'burning' } }, { label: 'Long, 6 x 1.6', opts: { size: [6, 0.1, 1.6] } }, { label: 'Big, 5 x 4', opts: { size: [5, 0.1, 4] } }, { label: 'Long, burning', opts: { size: [6, 0.1, 1.6], state: 'burning' } }, { label: 'Burnt off, until it refills', opts: { state: 'burnt' } }, { label: 'With an oil can', opts: { can: true } }],
  hitbox: (o = {}) => {
    const [w, , d] = o.size || [2, 0.1, 2], round = Math.max(w, d) < Math.min(w, d) * 1.3, r = Math.min(w, d) * 0.44, out = [], st = o.state || 'oil';
    const area = (h, more) => (round ? { type: 'cylinder', size: [r, h], pos: [0, 0, 0], sensor: true, ...more } : { type: 'box', size: [w - 0.2, h, d - 0.2], pos: [0, 0, 0], sensor: true, ...more });
    if (st !== 'burnt') out.push(area(0.12, { note: 'touch only: you walk through it and slip' }));
    if (st === 'burning') out.push(area(0.9, { hurts: true, note: 'fire, only while it burns' }));
    if (o.can) { const c = canSpot(field(w, d), w, d), L = CAN.h + 0.04, b = -0.35 - CAN.h / 2; out.push({ type: 'box', size: [CAN.r * 1.9, CAN.r * 2, L], pos: [c.x + Math.sin(c.yaw) * b, 0, c.z + Math.cos(c.yaw) * b], rot: [0, c.yaw, 0], note: 'the can is solid' }); }
    return out;
  },
  palette: [
    { key: 'oil', label: 'Oil', design: '#120e1a', shades: ['#120e1a'] }, { key: 'teal', label: 'Rainbow, first band', design: '#1fd0c0' }, { key: 'pink', label: 'Rainbow, second band', design: '#e23fae' }, { key: 'gold', label: 'Rainbow, third band', design: '#ffc53a' },
    { key: 'can', label: 'Oil can', design: '#e23a30' },
  ],
  notes: 'A thin black slick with a rounded wet edge, a mirror of little clouds that slides as you move, and rainbow bands that slowly drift. You walk through it and slip. Any flame sets it alight; it shrinks as it burns and leaves a scorched patch until it refills. The tipped can is optional.',
};
