import { Model, spread, THREE, TAU, clamp, mix, paint, sstep, rng, css, tint, wrapDraw } from '../worldkit.js';
import { addFlame, flickerRow } from './_hazards_flame.js';
// Oil Puddle: a thin near-black pool with a rounded wet lip. Three things make it oil:
//   1. the outline: a main pool with splash lobes, a finger or two and loose drops (a smooth union of simple shapes, traced and meshed),
//   2. black gloss: a wet lip that catches the sun, and one crisp curved gleam of sky that walks round the pool with the camera,
//   3. a rainbow film: one stirred swirl of nested colour bands over about a third of the black, melting into it at the edge and slowly drifting.
// Everything is in metres. A bigger pool gets more lobes, drops and contours, never bigger ones.

const OIL = 0x120e1a, SKY = 0x5fb2f2, FILM = { teal: 0x1fd0c0, pink: 0xe23fae, gold: 0xffc53a };

// ------------------------------------------------------------------ outline
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
// Kinds of lobe, walked round the shore in this order: [root radius, tip radius, reach from the pool, lean along the shore, drop in the notch after it].
// One fat, one thin, one middling: a splash with a big, a medium and a small shape in it, and round ends, never points.
const LOBES = [[0.42, 0.43, 0.37, 0.02, 0], [0.17, 0.17, 0.35, 0.06, 0.1], [0.34, 0.35, 0.36, 0, 0], [0.27, 0.28, 0.36, -0.03, 0.075], [0.36, 0.38, 0.27, 0, 0.12]];
function shapes(w, d) {
  const wide = Math.min(w, d), long = Math.max(w, d), k = clamp(wide / 2, 0.2, 1.3), strip = long > wide * 1.7, m = (strip ? 0.44 : 0.37) * k, hw = w / 2 - m, hd = d / 2 - m, r = Math.min(hw, hd, 0.9), a = hw - r, b = hd - r, q = r * TAU / 4;
  const seg = [2 * a, q, 2 * b, q, 2 * a, q, 2 * b, q], L = seg.reduce((x, y) => x + y), n = Math.max(5, Math.round(L / Math.max(0.8 * k * clamp(0.75 + L / k / 16, 1, 1.45), strip ? 0.9 * k + 0.45 : 0))), parts = [], drops = [];
  const shore = (u) => { // a point on the pool's own edge, the way out, and how much room there is that way
    let x = (((u % 1) + 1) % 1) * L, s = 0; while (s < 7 && x > seg[s]) x -= seg[s++];
    const e = s >> 1, f = seg[s] ? x / seg[s] : 0, g = (s & 1 ? f : 0) * TAU / 4 + e * TAU / 4, nx = Math.sin(g), nz = Math.cos(g), t = s & 1 ? 1 : f * 2 - 1;
    const px = [a * t, a, -a * t, -a][e] + nx * r, pz = [b, -b * t, -b, b * t][e] + nz * r;
    return [px, pz, nx, nz, Math.min(Math.abs(nx) > 1e-6 ? (w / 2 - px * Math.sign(nx)) / Math.abs(nx) : 9, Math.abs(nz) > 1e-6 ? (d / 2 - pz * Math.sign(nz)) / Math.abs(nz) : 9)]; };
  if (strip) spread(long, 1.25 * k + 0.2).forEach(({ x, i, n }) => { const q = wide / 2 * [0.84, 0.62, 0.76, 0.56][i % 4], o = (wide / 2 - q - 0.02) * (i % 2 ? 1 : -1), c = clamp(x + (i % 3 - 1) * 0.12 * k, q - long / 2, long / 2 - q), v = w > d ? [c, o] : [o, c]; parts.push([...v, q, ...v, q]); }); // a slick is a row of pools of different sizes
  for (let i = 0; i < n; i++) {
    const [rb, rt, reach, lean, drop] = LOBES[i % 5], u = i + 0.16 + 0.12 * Math.sin(i * 2.4), [px, pz, nx, nz, room] = shore(u / n), out = Math.min(room, reach * k) - rt * k, l = lean * k;
    parts.push([px - nx * 0.2 * k, pz - nz * 0.2 * k, rb * k, px + nx * out + nz * l, pz + nz * out - nx * l, rt * k]);
    if (drop * k > 0.035) drops.push([0.5, 0.36, 0.64, 0.25, 0.75].map((v) => { const [x, z, mx, mz, far] = shore((u + v) / n), o = Math.min(far, 0.46 * k) - drop * k; return [x + mx * o, z + mz * o, drop * k, mx, mz, far - o - drop * k]; })); // a few places to try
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
  f.pool.k = f.k = S.k; return f;
}
// closed loops of the zero line: [x, z, nx, nz] with n pointing out, more points where it curves
function trace(f, w, d) {
  const small = Math.min(1, f.k), c = Math.max(0.04 * small, Math.min(Math.max(w, d) / 260, Math.sqrt(w * d) / 170)), thrift = clamp(Math.sqrt((w + d) / 8), 1, 1.5), gap = Math.max(small, 0.5) * thrift, nx = Math.ceil(w / c) + 4, nz = Math.ceil(d / c) + 4, ox = -nx * c / 2, oz = -nz * c / 2, V = [], next = new Map(), P = new Map();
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
    for (let i = 1; i < fine.length; i++) { const p = o[o.length - 1], q = fine[i], far = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.acos(clamp(p[2] * q[2] + p[3] * q[3], -1, 1)); if (far > 0.22 * gap || (far > 0.03 * gap && turn > 0.23 * thrift)) o.push(q); }
    if (Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.03 * small) o.pop();
    const xs = o.map((p) => p[0]), wide = Math.max(...xs) - Math.min(...xs);
    for (let i = 0, D = Math.min(0.1 * small, wide * 0.36); o.length > 8 && i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], x = q[0] - p[0], z = q[1] - p[1]; if (x * (x - D * (q[2] - p[2])) + z * (z - D * (q[3] - p[3])) < 0 && Math.hypot(D * (q[2] - p[2]), D * (q[3] - p[3])) > 0.02 * small) { o.splice((i + 1) % o.length, 1); i = Math.max(-1, i - 2); } } // no point may cross its neighbour on the way in
    return o;
  });
}
// ------------------------------------------------------------------ mesh
// rows: [distance in from the shore, height, lean of the normal (0 up, 1 outward)]; the middle is one flat cut-out, so it needs no points of its own. uv.x = 0 at the shore, 0.1 where the flat begins (a drop stops at 0.03: no film, no gleam)
function sheet(loops, rows, cap = true) {
  const pos = [], nor = [], uv = [], idx = [], last = rows[rows.length - 1];
  for (const L of loops) {
    let ar = 0; L.forEach((p, i) => { const q = L[(i + 1) % L.length]; ar += p[0] * q[1] - q[0] * p[1]; });
    const c = Math.min(1, Math.sqrt(Math.abs(ar) / TAU) * 0.72 / last[0]), base = pos.length / 3, n = L.length; // a small drop gets a smaller lip
    for (const [q, y, l] of rows) for (const [x, z, nx, nz] of L) { const D = q * c, m = Math.sqrt(1 - l * l); pos.push(x - nx * D, y * Math.sqrt(c), z - nz * D); nor.push(nx * l, m, nz * l); uv.push(q / last[0] * (c < 1 ? 0.03 : 0.1), 0); }
    const tri = (a, b, e) => ((pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[e * 3] - pos[a * 3]) - (pos[b * 3] - pos[a * 3]) * (pos[e * 3 + 2] - pos[a * 3 + 2]) > 0 ? idx.push(a, b, e) : idx.push(a, e, b));
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * n + i, b = base + j * n + (i + 1) % n; ar < 0 ? idx.push(a, b, b + n, a, b + n, a + n) : idx.push(a, b + n, b, a, a + n, b + n); }
    if (cap) { const o = base + (rows.length - 1) * n; for (const t of THREE.ShapeUtils.triangulateShape(L.map((_, i) => new THREE.Vector2(pos[(o + i) * 3], pos[(o + i) * 3 + 2])), [])) tri(o + t[0], o + t[1], o + t[2]); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('uv', new F(uv, 2)); g.setIndex(idx); return g;
}
// ------------------------------------------------------------------ paint
// one turn of the film's colours, gold to teal and round again; the order real oil shows them in
const ramp = (FILM) => paint('oilBands' + FILM, 256, 4, 0, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, w, 0), [t, m, o] = FILM, mid = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex(), violet = tint(mid(m, 0x3a2cf0, 0.55), 0, 0.1), blue = mid(t, 0x2348f0, 0.62);
  for (const [x, c] of [[0, o], [0.1, o], [0.26, m], [0.36, m], [0.5, violet], [0.64, blue], [0.78, t], [0.88, t], [1, o]]) q.addColorStop(x, css(c));
  g.fillStyle = q; g.fillRect(0, 0, w, h);
}, { repeat: true });
// deep places in the pool, each as far from the others as it can be: [x, z, depth]; one for every `each` square metres (at k = 1)
function deep(f, w, d, n, wall) {
  const k = f.k, c = [], out = [], step = Math.max(0.09 * k, Math.sqrt(w * d) / 60);
  for (let z = step / 2 - d / 2; z < d / 2; z += step) for (let x = step / 2 - w / 2; x < w / 2; x += step) { const v = -f.pool(x, z) / k; if (v > wall) c.push([x, z, Math.min(v, 1.1), 9]); }
  if (c.length && Math.max(w, d) > 1.7 * Math.min(w, d)) return spread(Math.max(w, d), Math.max(w, d) / n).map(({ x, i, p }) => { const at = x * 1.13 + (i % 2 ? 0.1 : -0.12) * p, o = (q) => q[2] * k * 1.5 - Math.abs(q[w > d ? 0 : 1] - at); return c.reduce((p, q) => (o(q) > o(p) ? q : p)); }); // along a slick: one to each stretch
  while (out.length < n && c.length) { const a = c.reduce((p, q) => (q[3] + q[2] * 1.2 * k > p[3] + p[2] * 1.2 * k ? q : p)); if (a[3] < 1.1 * k) break; out.push(a); for (const q of c) q[3] = Math.min(q[3], Math.hypot(q[0] - a[0], q[1] - a[1])); }
  return out;
}
// The film, worked out once for each pool shape: red = place in the colour bands (how thick the film is), green = how much film there is.
// Each swirl starts as a long drop of film and is stirred round its middle, so its bands curl; near the shore they bend to follow it. No two neighbours share size, slant or curl.
const SWIRLS = [[1.01, 2.4, 4.8, 0.43, 1.05], [0.8, 0.6, -2.9, 0.34, 1.3], [0.92, 4.3, 3.3, 0.36, 1.25], [0.68, 1.5, -2.2, 0.32, 1.4], [0.84, 5.6, 3.5, 0.36, 1.2]]; // size, slant, curl, plumpness, length
function bake(f, w, d) {
  const k = f.k, c = Math.max(0.03 * Math.min(1, k), Math.max(w, d) / 180), nx = Math.ceil(w / c), nz = Math.ceil(d / c), px = new Uint16Array(nx * nz * 4), H = THREE.DataUtils.toHalfFloat, strip = Math.max(w, d) > 1.7 * Math.min(w, d), S = deep(f, w, d, clamp(Math.round(strip ? Math.max(w, d) / k / 2.8 : w * d / k / k / 3.7), 1, 24), strip ? 0.36 : 0.52), along = w > d ? 0 : TAU / 4;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = ((i + 0.5) / nx - 0.5) * w, z = ((j + 0.5) / nz - 0.5) * d; let h = -1;
    S.forEach(([sx, sz], n) => { const [size, lie, curl, fat, len] = SWIRLS[n % 5], r = size * (S.length > 1 ? 1.22 : 1), long = len * (strip ? [1.5, 1.15, 1.35][n % 3] : 1), slant = strip ? along + [0.12, -0.16, 0.05, -0.08][n % 4] + (sx * Math.cos(along) + sz * Math.sin(along) > 0.1 ? TAU / 2 : 0) : lie + (n / 5 | 0) * 1.9, a = (x - sx) / r / k + 0.07 * Math.sin(z / k * 4.1 + n), b = (z - sz) / r / k + 0.07 * Math.sin(x / k * 3.7 + n * 2), q = a * a + b * b; if (q > (long + 0.3) ** 2) return; const g = slant + curl * Math.exp(-q / 0.17), u = a * Math.cos(g) + b * Math.sin(g), v = b * Math.cos(g) - a * Math.sin(g); const y = v + 0.04 - 0.1 * u; h = -smin(-h, Math.hypot((u - 0.18) / (u > 0.18 ? long : 0.78), y / (fat * mix(1.12, 0.7, sstep(-0.1, 1, u)))) - 1, 0.12); });
    if (h > -0.4) h = smin(h, (-f.pool(x, z) / k - 0.07) / 0.3, 0.3);
    px.set([H(Math.max(h, 0) * 1.5), H(sstep(0, 0.48, h)), 0, 0], (j * nx + i) * 4);
  }
  const t = new THREE.DataTexture(px, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const keep = (map, key, make) => { if (map.has(key)) return map.get(key); const v = make(); map.set(key, v); if (map.size > 24) { const [old, m] = map.entries().next().value; map.delete(old); m.dispose(); } return v; }; // a maker who drags the size about must not fill the memory; three.js uploads a dropped one again if it is still in use
export const oilTime = { value: 0 };
const MATS = new Map(), FILMS = new Map();
const GLEAMS = 8; // the most gleams of sky one pool carries, one to a normal pool
const FIRES = 12; // the most flames one pool carries; each throws a warm glow on the oil round its foot
function oilMat(fires, pal, f, w, d) {
  const fire = fires ? 1 : 0;
  const film = Object.keys(FILM).map((k) => new THREE.Color(pal[k] || FILM[k]).getHex()), oil = new THREE.Color(pal.oil || OIL).getHex(), key = [w, d, fires || 0, oil, ...film].join(), gl = deep(f, w, d, clamp(Math.round(w * d / f.k / f.k / 7), 1, GLEAMS), 0.4).map(([x, z, v], i) => [x, z, Math.min(v, 0.62) * f.k * [0.78, 0.62, 0.7][i % 3]]); return keep(MATS, key, () => { const MAT = new THREE.MeshLambertMaterial({ color: oil, vertexColors: true }); const U = { uOilT: oilTime, uFilm: { value: keep(FILMS, w + ',' + d, () => bake(f, w, d)) }, uGleam: { value: Array.from({ length: GLEAMS }, (_, i) => new THREE.Vector3(...(gl[i] || [0, 0, 0]))) }, uPool: { value: new THREE.Vector3(w, d, f.k) }, uRamp: { value: ramp(film) }, uSky: { value: new THREE.Color(fire ? 0xff6a1e : SKY) }, uFire: { value: fire }, uGlow: { value: Array.from({ length: FIRES }, (_, i) => new THREE.Vector3(...(fires?.[i] || [0, 0, 0]))) } };
  MAT.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vOilW; varying vec3 vOilP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvOilP = vec3(position.xz, uv.x); vOilW = (modelMatrix * vec4(transformed, 1.0)).xyz;').replace('#include <common>', '#include <common>\n#ifndef USE_UV\n#endif');
    s.fragmentShader = `uniform float uOilT; uniform sampler2D uFilm, uRamp; uniform vec3 uSky, uPool; uniform float uFire; uniform vec3 uGleam[${GLEAMS}]; uniform vec3 uGlow[${FIRES}]; varying vec3 vOilW; varying vec3 vOilP;\n` + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 N = inverseTransformDirection(normalize(vNormal), viewMatrix), V = normalize(cameraPosition - vOilW), R = reflect(-V, N);
      float lit = clamp(dot(outgoingLight, vec3(0.333)) / dot(diffuseColor.rgb, vec3(0.333)), 0.0, 1.0), nv = clamp(dot(N, V), 0.0, 1.0), F = pow(1.0 - nv, 2.2), T = uOilT;
      vec2 p = vOilP.xy; float e = vOilP.z;
      // the film: read the baked swirl through a slow warp, so it wavers as if afloat, while its bands breathe in and out
      vec2 o = p / uPool.z, q = o + 0.03 * vec2(sin(o.y * 4.3 + T * 0.35), sin(o.x * 3.9 - T * 0.3 + 1.7)); float calm = smoothstep(0.088, 0.1, e);
      vec2 fm = texture2D(uFilm, q * uPool.z / uPool.xy + 0.5).rg;
      vec3 film = texture2D(uRamp, vec2(fm.r + 0.14 + 0.1 * sin(T * 0.22), 0.5)).rgb * fm.g * mix(1.0, 0.62, smoothstep(0.85, 1.4, fm.r)) * calm;
      // the gleam: one crisp curved stroke of sky and a dot, on the far side of the pool; it walks round as the camera turns
      vec2 back = -normalize(V.xz + 1e-4), side = vec2(back.y, -back.x); float white = 0.0;
      for (int i = 0; i < ${GLEAMS}; i++) { vec3 G = uGleam[i]; if (G.z <= 0.0) continue; vec2 g = (p - G.xy) / G.z; float l = length(g), ed = max(fwidth(l), 0.012), a = (atan(dot(g, side), dot(g, back)) - 0.8) / 0.46, wd = 0.12 * sqrt(max(0.0, 1.0 - a * a));
        white = max(white, step(abs(a), 0.98) * (1.0 - smoothstep(wd - ed, wd + ed * 0.4, abs(l - 1.0)))); white = max(white, 1.0 - smoothstep(0.09 - ed, 0.09 + ed * 0.4, length(g - side * 0.12 - back * 0.99))); }
      white *= calm * (1.0 - uFire);
      vec3 sky = uSky * (0.004 + 0.11 * F * F) * smoothstep(-0.05, 0.3, R.y) + white * vec3(0.74, 0.9, 1.0) * 0.85;
      // the wet lip: a crisp sun streak where it faces the light, and a thin line of sky all along its crest
      float bend = smoothstep(0.04, 0.09, 1.0 - N.y), gl = dot(N, normalize(vec3(-0.45, 1.0, 0.72) * 0.55 + V)), aw = min(fwidth(gl), 0.012) + 0.004, glint = bend * smoothstep(0.965 - aw, 0.965 + aw, gl);
      float crest = smoothstep(0.008, 0.03, 1.0 - N.y) * (1.0 - smoothstep(0.045, 0.1, 1.0 - N.y)) * smoothstep(-0.35, 0.75, dot(normalize(N.xz + 1e-5), normalize(vec2(-0.45, 0.72)))) * (0.65 + 0.35 * sin(p.x * 4.3 + p.y * 3.1));
      // fire light: a pool of amber round every foot, red at its edge
      float glow = 0.0; if (uFire > 0.5) for (int i = 0; i < ${FIRES}; i++) { float r = uGlow[i].z; if (r > 0.0) glow = max(glow, 1.0 - distance(p, uGlow[i].xy) / r); }
      vec3 warm = mix(vec3(0.85, 0.13, 0.03), vec3(1.0, 0.6, 0.1), smoothstep(0.35, 0.75, glow)); glow = smoothstep(0.0, 0.5, glow) * 0.92 * calm;
      outgoingLight += (sky + film * (1.0 - white) * (0.6 + 0.2 * F) * (1.0 - 0.7 * uFire) + mix(uSky, vec3(1.0), 0.25) * crest * 0.52 + 0.95 * glint) * mix(0.4, 1.0, lit);
      outgoingLight = mix(outgoingLight, warm, glow);
    }\n#include <opaque_fragment>`);
  };
  MAT.customProgramCacheKey = () => 'tbOil3'; return MAT; });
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
  const o = (burnt > 1 ? 0.055 : 0.02) * Math.min(1, f.k), f2 = (x, z) => (burnt ? f.pool : f)(x, z) - o; f2.k = f.k; const g = sheet(trace(f2, w, d), (burnt ? [[0, 0.006, 0], [0.07, 0.006, 0], [0.17, 0.006, 0]] : [[0, 0.006, 0], [0.06, 0.006, 0]]).map(([q, ...o]) => [q * Math.min(1, f.k), ...o]), burnt > 0), P = g.attributes.position, U = g.attributes.uv, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { c[i * 3] = clamp(U.getX(i) * 10); c[i * 3 + 1] = burnt ? 1 : 0; U.setXY(i, P.getX(i), P.getZ(i)); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const EDGE = [[0, 0, 0.95], [0.012, 0.03, 0.8], [0.045, 0.051, 0.38], [0.1, 0.058, 0]];
// where the flames stand: the first on the deepest oil, each next one as far from the others as it can; a big fire gets bigger flames and gaps, not more of them
function fires(f, w, d) {
  const k = f.k, c = [], n = Math.min(FIRES, Math.round(2.7 + w * d / 3 / k)); for (let z = -d / 2; z < d / 2; z += 0.11 * k) for (let x = -w / 2; x < w / 2; x += 0.11 * k) { const v = -f.pool(x, z) / k; if (v > 0.26) c.push([x, z, Math.min(v, 0.6), 9]); } c.sort((a, b) => b[2] - a[2]);
  const out = [], big = clamp(Math.sqrt(w * d / n) / k, 1, 1.3);
  while (out.length < n && c.length) { const a = c.reduce((p, q) => (q[3] + q[2] * 0.4 * k > p[3] + p[2] * 0.4 * k ? q : p)); if (a[3] < 0.5 * k) break; out.push([a[0], a[1], clamp(0.36 + a[2] * 1.1, 0.6, 1) * big * [1, 0.76, 0.9][out.length % 3]]); for (const q of c) q[3] = Math.min(q[3], Math.hypot(q[0] - a[0], q[1] - a[1])); }
  return out;
}
export default {
  id: 'elem_oil_puddle', label: 'Oil Puddle', family: 'Hazards', size: [2, 0.1, 2],
  build(opts = {}) {
    const [w, , d] = Array.isArray(opts.size) ? opts.size : [2, 0.1, 2], st = opts.state || 'oil', pal = { ...opts.$look?.palette, ...opts.palette }, m = new Model(), f = field(w, d), k = f.k;
    m.add(stain(f, w, d, ['oil', 'burning', 'burnt'].indexOf(st)), stainMat(), { in: m.node('stain'), ao: false, shadow: false });
    if (st !== 'burnt') {
      const oil = m.node('oil'), F = st === 'burning' && fires(f, w, d), fk = Math.min(1, k), r = 0.42 * fk, g = F ? f.pool : f; // the loose drops burn away first
      m.add(sheet(trace(g, w, d), EDGE.map(([q, y, l]) => [q * Math.min(1, k), y * Math.min(1, 0.4 + 0.6 * k), l])), oilMat(F && F.map(([x, z, s]) => [x, z, s * r * 1.75]), pal, f, w, d), { in: oil, ao: false, shadow: false });
      if (F) addFlame(m, { name: 'flame', p: [0, 0.03, 0], r, h: 1.25 * fk, at: F, parent: oil }); // they sit in the oil node, so they shrink with it
    }
    return m.done({ ao: 0 });
  },
  // as the burning pool shrinks its flames shrink more slowly, so the last of it is one small fire and not a few specks
  animate(group, t) { oilTime.value = t; const n = group.getObjectByName('flame'); if (!n) return; const s = clamp(n.parent.scale.x, 0.15), big = s ** -0.4; flickerRow(n, t, big, big); },
  variants: [{ label: 'Normal, 2 x 2', opts: {} }, { label: 'Burning', opts: { state: 'burning' } }, { label: 'Long, 6 x 1.6', opts: { size: [6, 0.1, 1.6] } }, { label: 'Big, 5 x 4', opts: { size: [5, 0.1, 4] } }, { label: 'Long, burning', opts: { size: [6, 0.1, 1.6], state: 'burning' } }, { label: 'Burnt off, until it refills', opts: { state: 'burnt' } }],
  hitbox: (o = {}) => {
    const [w, , d] = Array.isArray(o.size) ? o.size : [2, 0.1, 2], round = Math.max(w, d) < 2.7 && Math.max(w, d) < Math.min(w, d) * 1.3, r = Math.min(w, d) * 0.44, out = [], st = o.state || 'oil';
    const area = (h, more) => (round ? { type: 'cylinder', size: [r, h], pos: [0, 0, 0], sensor: true, ...more } : { type: 'box', size: [w - 0.2, h, d - 0.2], pos: [0, 0, 0], sensor: true, ...more });
    if (st !== 'burnt') out.push(area(0.12, { note: 'touch only: you walk through it and slip' }));
    if (st === 'burning') out.push(area(0.9, { hurts: true, note: 'fire, only while it burns' }));
    return out;
  },
  palette: [
    { key: 'oil', label: 'Oil', design: '#120e1a', shades: ['#120e1a'] }, { key: 'teal', label: 'Rainbow, teal band', design: '#1fd0c0' }, { key: 'pink', label: 'Rainbow, pink band', design: '#e23fae' }, { key: 'gold', label: 'Rainbow, gold band', design: '#ffc53a' },
  ],
  blurb: 'A slick of black oil with a wet rounded edge and one swirl of rainbow film drifting on it. The dark pool and its purple and teal sheen come from the old model.',
  notes: 'A thin, mostly black slick with a rounded wet edge, a crisp gleam of sky that moves round as you do, and a slowly drifting swirl of rainbow film. Bigger pools get more swirls, each a different size and curl. You walk through it and slip. Any flame sets it alight; it shrinks as it burns and leaves a scorched patch until it refills.',
};
