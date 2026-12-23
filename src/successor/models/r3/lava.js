import { THREE, Model, paint, rng, sstep, clamp, mix, TAU } from '../worldkit.js';
import { shadeOf } from './_hazards_shades.js';
// Molten lava, five draws, nothing rebuilt per frame:
//   melt    the liquid: big painted shapes with clean edges, red pools to yellow hearts, drifting (map offset)
//   skin    flat dark plates of cooling crust on the same waves, cut out of a second texture that drifts another way and repeats at another length
//   lip     the rolled edge and the thick tongues that run down the sides (map offset: it slides down)
//   crust   the wall of basalt columns under the lip and the rock floes that rock and turn on the swell
//   bubbles fat domes that swell, wobble and burst into a ring and a few drops
// Everything glows by itself (matcap: painted light, no sun needed), so noon and night look equally hot.
// All motion is texture offsets on shared textures plus morph weights on the mesh. Both survive gameMaterial()'s clone.
const LAVA = '#ff6410', CRUST = '#553047', HEAT = '#ffd23a';
const DROP = 0.09;                                  // the liquid stands this far below the declared height, so crests stay inside it
const WAVES = [[1.45, 0.75, 1.15, 0.042], [-0.7, 1.75, 0.85, 0.034]]; // [kx, kz, speed, height]: slow and heavy
const TURN = 0.42, POP = 3.4, BURST = 0.8;          // floe sway, seconds per bubble, the part of its life after which it bursts
const MELT = 6, SKIN = 8, FALL = [2, 2.4]; // metres per repeat

// ------------------------------------------------------------------ painting
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrap = (a, n) => ((a % n) + n) % n;
// soft noise that repeats after n cells in x and m in y; the random corners are kept in a small table
const LAT = new Map(), noise = (x, y, n, m, s) => { const key = (s * 64 + n) * 64 + m; let T = LAT.get(key); if (!T) { T = new Float32Array(n * m); for (let i = 0; i < T.length; i++) T[i] = hash(i % n, (i / n) | 0, s); LAT.set(key, T); }
  const i = Math.floor(x), j = Math.floor(y), a = wrap(i, n), b = wrap(j, m) * n, c = a + 1 === n ? 0 : a + 1, d = b + n === n * m ? 0 : b + n; let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = T[b + a], q = T[d + a]; return mix(p + (T[b + c] - p) * f, q + (T[d + c] - q) * f, g); };
// Painting is cheap because only soft fields are worked out, on a coarse grid; `grow` makes them `k` times finer with a smooth curve and
// the crisp edges are cut from the fine field.
const field = (n, fn) => { const F = new Float32Array(n * n); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) F[i++] = fn((x + 0.5) / n, (y + 0.5) / n); return F; };
const grow = (F, n, k) => { const m = n * k, A = new Float32Array(n * m), B = new Float32Array(m * m), I = [], W = [];
  for (let i = 0; i < m; i++) { const x = (i + 0.5) / k - 0.5, j = Math.floor(x), f = x - j, g = 1 - f; for (let q = 0; q < 4; q++) I.push(wrap(j - 1 + q, n)); W.push(g * g * g / 6, (3 * f * f * f - 6 * f * f + 4) / 6, (3 * g * g * g - 6 * g * g + 4) / 6, f * f * f / 6); }
  for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) { const q = x * 4, r = y * n; A[y * m + x] = F[r + I[q]] * W[q] + F[r + I[q + 1]] * W[q + 1] + F[r + I[q + 2]] * W[q + 2] + F[r + I[q + 3]] * W[q + 3]; }
  for (let y = 0; y < m; y++) { const q = y * 4, a = I[q] * m, b = I[q + 1] * m, c = I[q + 2] * m, d = I[q + 3] * m, w = W[q], v = W[q + 1], u = W[q + 2], t = W[q + 3]; for (let x = 0; x < m; x++) B[y * m + x] = A[a + x] * w + A[b + x] * v + A[c + x] * u + A[d + x] * t; } return B; };
const fill = (g, n, fn) => { const im = g.createImageData(n, n), d = im.data, c = [0, 0, 0, 255]; for (let i = 0, y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { c[3] = 255; fn(c, i, x, y); const k = i * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3]; } g.putImageData(im, 0, 0); };
const set = (c, a) => { c[0] = a[0]; c[1] = a[1]; c[2] = a[2]; }, lay = (c, a, k) => { if (k > 0) { c[0] += (a[0] - c[0]) * k; c[1] += (a[1] - c[1]) * k; c[2] += (a[2] - c[2]) * k; } };
const cutAt = (a, x, w) => clamp((x - a) / w + 0.5); // a clean painted edge at a, w wide
const mix3 = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
const over = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const inks = (o) => { const L = o.lava || LAVA, K = o.crust || CRUST, H = o.heat || HEAT, l = (h) => rgb(shadeOf(h, LAVA, L)), k = (h) => rgb(shadeOf(h, CRUST, K)), y = (h) => rgb(shadeOf(h, HEAT, H));
  return { key: L + K + H, red: l('#d62a0a'), deep: l('#f0480c'), base: l(LAVA), amber: l('#ff8f1a'), gold: y('#ffb526'), heat: y(HEAT), ember: l('#b8200e'), skin: k('#7c2434'), skinLit: k('#a03c46'), rockDark: k('#351c33'), rock: k(CRUST), rockLit: k('#7c4a62'), rockEdge: k('#b27882') }; };

const meltTex = (I) => paint('lava3melt' + I.key, 512, 512, MELT, (g, n) => {
  // a few big lazy shapes with clean edges: dark pools, orange, amber tongues with yellow hearts, and brush lines that follow the pools
  const S = n / 4, wx = (u, v) => u + (noise(u * 3, v * 3, 3, 3, 1) - 0.5) * 0.42, wy = (u, v) => v + (noise(u * 3, v * 3, 3, 3, 2) - 0.5) * 0.42;
  const H = grow(field(S, (u, v) => { const x = wx(u, v), y = wy(u, v); return noise(x * 6, y * 4, 6, 4, 3) * 0.84 + noise(x * 11, y * 8, 11, 8, 4) * 0.16; }), S, 4), L = grow(field(S, (u, v) => noise(u * 7, v * 7, 7, 7, 6)), S, 4);
  fill(g, n, (c, i) => { const h = H[i], l = L[i];
    set(c, I.base); lay(c, I.deep, cutAt(0.385, h, -0.01)); lay(c, I.red, 0.6 * cutAt(0.26, h, -0.01)); lay(c, I.amber, cutAt(0.585, h, 0.01)); lay(c, I.gold, cutAt(0.665, h, 0.01)); lay(c, I.heat, cutAt(0.725, h, 0.01));
    const w = 0.02 * sstep(0.42, 0.7, l); if (w > 0.003) lay(c, I.amber, cutAt(w, Math.abs(h - 0.405), -0.008)); });
});

// Plates: a jittered honeycomb, with whole rafts of cells missing so that wide rivers stay open. Alpha is a distance to the plate's
// edge, so a plate shrinks and melts away where the vertices turn it down (towards the rim) instead of going see-through.
// Irregular stones that tile: at(X, Y) fills `o` with the nearest stone (a, b, its middle px, py), how far its border is (e; the next
// border e2) and which way that border lies (nx, ny; stone na, nb behind it). soft > 0 rounds the corners off.
const cells = (N, tile, jit, k, soft = 0) => { const c = tile / N, TX = [], TY = [], o = {}, SX = new Float64Array(25), SY = new Float64Array(25); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { TX.push((0.5 + (hash(i, j, k) - 0.5) * jit) * c); TY.push((0.5 + (hash(i, j, k + 1) - 0.5) * jit) * c); }
  return (X, Y) => { const ci = Math.floor(X / c), cj = Math.floor(Y / c); let d1 = 1e9, q = 0; for (let n = 0; n < 25; n++) { const i = ci + n % 5 - 2, j = cj + ((n / 5) | 0) - 2, t = wrap(j, N) * N + wrap(i, N), x = SX[n] = TX[t] + i * c, y = SY[n] = TY[t] + j * c, d = (x - X) * (x - X) + (y - Y) * (y - Y); if (d < d1) { d1 = d; q = n; } }
    const px = SX[q], py = SY[q]; let e = 1e9, e2 = 1e9, w = q, sum = 0; for (let n = 0; n < 25; n++) { if (n === q) continue; const dx = SX[n] - px, dy = SY[n] - py, l = Math.sqrt(dx * dx + dy * dy); if (l > c * 2.9) continue; const d = ((SX[n] + px) / 2 - X) * dx / l + ((SY[n] + py) / 2 - Y) * dy / l; if (soft) sum += Math.exp(-d * soft); if (d < e) { e2 = e; e = d; w = n; } else if (d < e2) e2 = d; }
    const dx = SX[w] - px, dy = SY[w] - py, l = Math.hypot(dx, dy), id = (n, f) => wrap(f ? cj + ((n / 5) | 0) - 2 : ci + n % 5 - 2, N); o.a = id(q, 0); o.b = id(q, 1); o.na = id(w, 0); o.nb = id(w, 1); o.px = px; o.py = py; o.nx = dx / l; o.ny = dy / l; o.e = soft ? -Math.log(sum) / soft : e; o.e2 = e2; return o; }; };
const skinTex = (I) => paint('lava3skin' + I.key, 512, 512, SKIN, (g, n) => { const N = 7, S = n / 4, at = cells(N, SKIN, 0.85, 11, 11);
  const raft = [], R = (a, b) => raft[b * N + a] ??= noise((a + 0.5) / N * 3, (b + 0.5) / N * 3, 3, 3, 21) * 0.7 + hash(a, b, 13) * 0.3, side = new Float32Array(S * S), lean = new Float32Array(S * S), tone = new Float32Array(S * S); let q = 0;
  const T = grow(field(S, (u, v) => { const X = u * SKIN, Y = v * SKIN, { a, b, px, py, e, nx, ny } = at(X, Y), r = R(a, b), k = hash(a, b, 16), t = k * TAU; side[q] = nx * -0.55 + ny * -0.83; tone[q] = k; lean[q++] = (X - px) * Math.cos(t) + (Y - py) * Math.sin(t) + Math.sin(((Y - py) * Math.cos(t) - (X - px) * Math.sin(t)) * 5 + k * 9) * 0.06; return r < 0.46 ? -0.3 : e - mix(0.05, -0.01, sstep(0.46, 0.64, r)); }), S, 4), D = grow(side, S, 4);
  // a glowing rim, then a dark slab: a light edge towards the light, a dark one away from it, and one broad chipped plane
  fill(g, n, (c, i, x, y) => { const t = T[i], j = (y >> 2) * S + (x >> 2), d = D[i]; c[3] = 255 * clamp(0.5 + t * 1.7); set(c, I.ember); if (t < -0.05) return;
    lay(c, I.amber, 0.75 * cutAt(0.03, t, -0.02)); if (t < 0.015) return; lay(c, I.skin, cutAt(0.045, t, 0.02)); lay(c, I.rock, cutAt(0.085, t, 0.025)); if (t < 0.07) return;
    lay(c, I.skinLit, 0.28 * tone[j] * cutAt(0.1, t, 0.02)); lay(c, I.rockLit, 0.5 * cutAt(0.02, lean[j], 0.05) * cutAt(0.15, t, 0.02)); lay(c, I.rockEdge, 0.85 * cutAt(0.35, d, 0.3) * cutAt(0.09, t, 0.02) * cutAt(0.135, t, -0.02)); lay(c, I.rockDark, 0.6 * cutAt(-0.35, d, -0.3) * cutAt(0.17, t, -0.05)); });
});

// The falling sheet: long tongues of heat with clean edges, always moving down
const fallTex = (I) => paint('lava3fall' + I.key, 256, 256, FALL, (g, n) => { const S = n / 4, H = grow(field(S, (u, v) => { const x = u + (noise(u * 4, v * 2, 4, 2, 31) - 0.5) * 0.12; return noise(x * 9, v * 2, 9, 2, 32); }), S, 4);
  fill(g, n, (c, i) => { const h = H[i]; set(c, I.base); lay(c, I.deep, cutAt(0.36, h, -0.03)); lay(c, I.amber, cutAt(0.64, h, 0.03)); lay(c, I.gold, cutAt(0.74, h, 0.03)); }); });

// Basalt, an atlas of four: two chiselled column faces, the top of a floe, a plain broken side. Each is a handful of flat chipped planes
// under one light, with a worn light edge above and a dark one below. No lines.
const LIGHT = [-0.5, 0.8];
const rockTex = (I) => paint('lava3rock' + I.key, 256, 256, 1, (g, n) => { const H = n / 2, P = [0, 1, 2, 3].map((k) => Array.from({ length: k === 3 ? 3 : 5 }, (_, i) => { const a = hash(i, k, 71) * TAU; return [hash(i, k, 72), k === 3 ? 0.5 : hash(i, k, 73), Math.sin(a) * LIGHT[0] + Math.cos(a) * LIGHT[1]]; }));
  fill(g, n, (c, i, x, y) => { const k = (y < H ? 0 : 2) + (x < H ? 0 : 1), u = (x % H + 0.5) / H, v = 1 - (y % H + 0.5) / H, top = k === 2; let d1 = 9, d2 = 9, q = 0, w = 0; for (let j = 0; j < P[k].length; j++) { const p = P[k][j], dx = u - p[0], dy = (v - p[1]) * 0.8, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; w = q; d1 = d; q = j; } else if (d < d2) { d2 = d; w = j; } }
    const f = P[k][q][2], e = P[k][w][2], m = mix(e, f, 0.5 + 0.5 * clamp((d2 - d1) / 0.012)); set(c, I.rock); lay(c, I.rockLit, sstep(0.0, 0.9, m) * 0.75); lay(c, I.rockDark, sstep(0.0, -0.9, m) * 0.6);
    if (k === 3 && v < 0.14) return set(c, I.gold); // a swatch of heat for the glowing collar round each floe
    if (top) return; lay(c, I.rockDark, 0.45 * sstep(0.35, 0, v)); lay(c, I.rockEdge, 0.6 * cutAt(0.945 + 0.025 * Math.sin(u * 17 + k), v, 0.03)); if (k < 2) lay(c, I.rockEdge, 0.5 * cutAt(0.055 + 0.025 * Math.sin(v * 11 + k * 2), u, -0.03)); }); });
const CELL = (k, u, v) => [(k % 2 + clamp(u, 0.02, 0.98)) / 2, ((k < 2 ? 1 : 0) + clamp(v, 0.02, 0.98)) / 2];

// Painted light. Seen-from-the-camera shading, as handhelds do it: [picture key, stops from facing the light to turned away]
const pixels = (g, w, h, fn) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = fn((x + 0.5) / w, (y + 0.5) / h); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } g.putImageData(im, 0, 0); };
const lightTex = (key, px, fn) => paint(key, px, px, 0, (g, w, h) => pixels(g, w, h, (u, v) => { let x = u * 2 - 1, y = 1 - v * 2; const l = Math.hypot(x, y); if (l > 0.99) { x *= 0.99 / l; y *= 0.99 / l; } return fn(x, y, Math.sqrt(1 - x * x - y * y)); }), { repeat: false });
const grey = (k) => { const c = 255 * clamp(k); return [c, c, c]; };
const flowLight = () => lightTex('lava3litA', 64, (x, y, z) => grey(0.93 + 0.1 * y - 0.3 * x));
const rockLight = () => lightTex('lava3litB', 64, (x, y, z) => { const k = clamp(-x * 0.42 + y * 0.8 + z * 0.42), f = mix(0.5, 1, sstep(0.1, 0.95, k)); return [255 * f, 255 * f ** 1.12, 255 * f ** 1.02]; });
const bubbleLight = (I) => lightTex('lava3litC' + I.key, 64, (x, y, z) => { const k = -x * 0.45 + y * 0.62 + z * 0.62; let c = over(I.base, I.amber, sstep(-0.05, 0.3, k)); c = over(c, I.gold, sstep(0.3, 0.55, k)); c = over(c, I.heat, sstep(0.62, 0.85, k)); c = over(c, [255, 250, 222], sstep(0.955, 0.975, k)); return over(c, I.gold, 0.8 * sstep(0.5, 0.25, z) * sstep(0.1, -0.5, y)); });
const MATS = new Map();
const mat = (key, make) => MATS.get(key) || MATS.set(key, make()).get(key);
// The game's shader patch dims what is lit at night and spares what glows, and it reads that glow from `totalEmissiveRadiance`, which
// matcap shaders do not have. Here the surface itself is the glow. Lives in the class, so every clone keeps it.
class GlowMaterial extends THREE.MeshMatcapMaterial { constructor(o) { super(o); this.self(); } copy(m) { super.copy(m); return this.self(); } self() { this.defines = { MATCAP: '', totalEmissiveRadiance: '(outgoingLight * 0.4)' }; return this; } }
const glow = (o) => { const m = new GlowMaterial({ vertexColors: true, ...o }); m.userData.rim = 0; return m; };

// ------------------------------------------------------------------ building
class Buf { constructor(cs = 3) { this.cs = cs; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.count = 0; }
  v(p, n, u, c) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(...c); return this.count++; }
  tri(...a) { this.i.push(...a); }
  flat(a, b, c, uv, ca, cb, cc, up) { // one crisp facet: three own corners
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, m = up ? [0, 1, 0] : n.map((x) => x / l); this.tri(this.v(a, m, uv(a, m), ca), this.v(b, m, uv(b, m), cb), this.v(c, m, uv(c, m), cc)); return m; }
  geo(morphs) { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('color', F(this.c, this.cs)); g.setIndex(this.i);
    if (morphs) { g.morphTargetsRelative = true; for (const [k, l] of Object.entries(morphs)) g.morphAttributes[k] = l.map((a) => F(a, k === 'color' ? this.cs : 3)); } g.userData.worldUV = true; return g; } }

const cuts = (L, pitch) => { const e = L / 2 + 0.002, n = Math.max(1, Math.round((L - 0.46) / pitch)), o = [-e]; for (let i = 0; i <= n; i++) o.push(mix(-e + 0.22, e - 0.22, i / n)); o.push(e); return o; };
const calm = (w, d, x, z) => sstep(0.12, 0.85, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z))); // no swell at the edge: neighbouring pools meet level
const pitch = (L) => (L > 8 ? 1.25 : 0.6);
const RIM = [1.1, 2.2, 1.8]; // turns orange into yellow: the line of light just under the edge. The top itself is not hotter there, or joined pools would show a seam

function surface([w, h, d], at, skin, { bubbles }) {
  // plates melt away round the bubbles
  const near = (x, z) => { let k = 1; for (const [a, b] of bubbles) k = Math.min(k, mix(0.2, 1, sstep(0.1, 0.9, Math.hypot(x - a, z - b)))); return k; };
  const B = new Buf(skin ? 4 : 3), S = h - DROP, X = cuts(w, pitch(w)), Z = cuts(d, pitch(d)), M = { position: [[], [], [], []], normal: [[], [], [], []], color: [[], [], [], []] };
  for (const z of Z) for (const x of X) { const e = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)), k = calm(w, d, x, z);
    B.v([x, S + (skin ? 0.006 : 0), z], [0, 1, 0], [x + at[0], -(z + at[1])], skin ? ((a) => { const m = sstep(0.85, 0.4, a); return [mix(1, 2.9, m), mix(1, 1.0, m), mix(1, 0.35, m), a]; })(Math.min(near(x, z), mix(0.25, 1, sstep(0.2, 0.95, e)))) : [1, 1, 1]);
    WAVES.forEach(([kx, kz, , a], i) => { const f = kx * (x + at[0]) + kz * (z + at[1]), s = Math.sin(f), c = Math.cos(f), A = a * k; // sin(f - wt) = sin f cos wt - cos f sin wt
      for (const [j, y, g] of [[i * 2, s, c], [i * 2 + 1, -c, s]]) { M.position[j].push(0, y * A, 0); M.normal[j].push(-kx * g * A, 0, -kz * g * A); const q = y * k; M.color[j].push(...(skin ? [0.07 * q, 0.1 * q, 0.06 * q, 0] : [0.05 * q, 0.2 * q, 0.1 * q])); } }); }
  const n = X.length; for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, e = c + 1; (i + j) % 2 ? B.tri(a, c, b, b, c, e) : B.tri(a, c, e, a, e, b); }
  return B.geo(M);
}

// Walk round the footprint, corners cut by a small radius: s metres -> [x, z, nx, nz]
function walk(w, d, r) { const a = w - 2 * r, b = d - 2 * r, q = r * TAU / 4, L = 2 * (a + b) + 4 * q; return { L, corner: (k) => { let s = 0; for (let i = 0; i < k; i++) s += (i % 2 ? b : a) + q; return s + (k % 2 ? b : a) + q / 2; }, at(s) { s = wrap(s, L); let k = 0; for (;; k++) { const l = (k % 2 ? b : a) + q; if (s <= l || k === 3) break; s -= l; }
  const l = k % 2 ? b : a, hw = l / 2, hd = (k % 2 ? w : d) / 2; let x, z, nx = 0, nz = 1; if (s <= l) { x = -hw + s; z = hd; } else { const t = (s - l) / r; nx = Math.sin(t); nz = Math.cos(t); x = hw + nx * r; z = hd - r + nz * r; } const t = k * TAU / 4, c = Math.cos(t), S = Math.sin(t); return [x * c + z * S, -x * S + z * c, nx * c + nz * S, -nx * S + nz * c]; } }; }

function lip([w, h, d], seed) { // one sheet: rolls over the edge and hangs in tongues of different length
  const B = new Buf(), S = h - DROP, W = walk(w, d, 0.01), R = rng(seed * 91 + 3), big = W.L > 30, n = Math.max(6, Math.round(W.L / (big ? 2.3 : 1.05))), part = Array.from({ length: n }, () => 0.7 + R() * 0.6), sum = part.reduce((a, b) => a + b), cols = []; let acc = 0;
  const F = big ? [0, 0.24, 0.5, 0.76] : [0, 0.14, 0.32, 0.5, 0.68, 0.86], reach = Math.min(1.5, S * 0.86);
  part.forEach((p, k) => { const len = reach * (k % 2 ? 0.34 + R() ** 1.4 * 0.66 : 0.06 + R() * 0.16); for (const f of F) cols.push([(acc + p * f) / sum * W.L, Math.sin(Math.PI * f) ** 0.6, len, -Math.cos(Math.PI * f)]); acc += p; });
  for (let k = 0; k < 4; k++) { const s = W.corner(k); let b = 0; cols.forEach((c, i) => { if (Math.abs(c[0] - s) < Math.abs(cols[b][0] - s)) b = i; }); cols[b][0] = s; } // keep the corners square
  const rows = [], put = ([s, f, len, bow], u) => { const [x, z, nx, nz] = W.at(s), T = Math.min(0.13 + f * len, S - 0.05), fat = 0.05 * f, q = (o, y, ny, c, dn) => { const m = Math.hypot(1, ny); return B.v([x + nx * o, y, z + nz * o], [(nx + nz * bow * dn) / m, ny / m, (nz - nx * bow * dn) / m], [u, -dn], c); };
    return [q(0, S, 2, [1, 1.05, 1], 0), q(0, S - 0.05, 0.6, RIM, 0.06), q(-0.05 + fat, S - T * 0.7, -0.1, mix3([0.72, 0.34, 0.6], [1, 0.62, 0.7], f), T * 0.7), q(-0.16 + 0.03 * f, S - T, -1.6, [0.74, 0.2, 0.5], T)]; };
  const tile = Math.max(1, Math.round(W.L / FALL[0])) * FALL[0] / W.L; for (const c of cols) rows.push(put(c, c[0] * tile)); rows.push(put([cols[0][0] + W.L, ...cols[0].slice(1)], (cols[0][0] + W.L) * tile));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 3; j++) { const a = rows[i][j], b = rows[i + 1][j], c = rows[i][j + 1], e = rows[i + 1][j + 1]; B.tri(a, c, b, b, c, e); } return B.geo();
}

// Where floes and bubbles sit: biggest first, never touching each other or the rim
function plan([w, , d], seed) {
  const R = rng(seed * 57 + 11), used = [], m = Math.min(w, d), area = w * d, put = (r, sx = (x) => x, sz = sx) => { for (let k = 0; k < 300; k++) { const a = w / 2 - r - 0.3, b = d / 2 - r - 0.3; if (a < 0 || b < 0) return null; const x = sx((R() * 2 - 1) * a), z = sz((R() * 2 - 1) * b); if (used.every(([u, v, q]) => Math.hypot(u - x, v - z) > q + r + 0.3)) { used.push([x, z, r]); return [x, z, r]; } } return null; };
  const X = cuts(w, pitch(w)), Z = cuts(d, pitch(d)), snap = (C, v) => C.slice(2, -2).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)); // bubbles sit on a corner of the grid, so the plates can be melted there
  const nf = area < 6 ? 2 : area < 20 ? 3 : area < 60 ? 5 : 8, nb = area < 6 ? 2 : area < 20 ? 3 : 5, fr = Math.min(0.62, m * 0.14), br = Math.min(0.4, m * 0.12), floes = [], bubbles = [];
  const floe = (i) => { const p = i < nf && put(fr * [1, 0.45, 0.7, 0.5, 0.9, 0.38, 0.62][i % 7]); if (p) floes.push(p); }, bubble = (i) => { const p = i < nb && put(br * [1, 0.62, 0.8][i % 3], (x) => snap(X, x), (z) => snap(Z, z)); if (p) bubbles.push(p); };
  for (let i = 0; i < Math.max(nf, nb); i++) { if (area < 6) { bubble(i); floe(i); } else { floe(i); bubble(i); } }
  return { floes, bubbles };
}

function crust(size, at, seed, floes) {
  const [w, h, d] = size, B = new Buf(), S = h - DROP, R = rng(seed * 29 + 7), SEAM = [2.6, 0.75, 0.5], HOT = [7, 2.6, 0.6], ONE = [1.75, 1.6, 1.6], FOOT = [1.15, 0.92, 1.05];
  // the wall: a row of basalt columns, some snapped across, the corner ones whole and equal so that both sides meet, with a V-shaped seam between them that glows a little, and more at the top
  const quad = (a, b, c, e, U, ca, cb, cc, ce) => { const uv = new Map([[a, U[0]], [b, U[1]], [c, U[2]], [e, U[3]]]), f = (p) => uv.get(p); B.flat(a, b, c, f, ca, cb, cc); B.flat(a, c, e, f, ca, cc, ce); };
  for (let k = 0; k < 4; k++) { const L = k % 2 ? d : w, D = (k % 2 ? w : d) / 2, c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k], P = (x, y, o) => { const z = D + o; return [x * c + z * s, y, -x * s + z * c]; };
    const lim = L / 2 - 0.09, n = Math.max(2, Math.round(L / (L > 8 ? 1.5 : 0.72))), X = Array.from({ length: n + 1 }, (_, i) => -lim + (i + (i && i < n ? (R() - 0.5) * 0.4 : 0)) / n * lim * 2), BACK = -0.17, hole = CELL(3, 0.5, 0.5);
    /* closes the gap behind the column tops */ quad(P(-lim - 0.02, S - 0.31, BACK), P(lim + 0.02, S - 0.31, BACK), P(lim + 0.02, S - 0.12, BACK + 0.06), P(-lim - 0.02, S - 0.12, BACK + 0.06), [hole, hole, hole, hole], SEAM, SEAM, HOT, HOT);
    for (let i = 0; i < n; i++) { const post = !i || i === n - 1, top = post ? S - 0.17 : S - 0.13 - R() * 0.1, parts = post ? 1 : h > 1.6 ? 2 + (R() < 0.5) : R() < (w * d > 60 ? 0.25 : 0.45) ? 2 : 1, ys = [0]; for (let q = 1; q < parts; q++) ys.push(top * (q / parts + (R() - 0.5) * 0.36)); ys.push(top);
      for (let q = 0; q < parts; q++) { const x0 = X[i], x1 = X[i + 1], y0 = ys[q], y1 = ys[q + 1], g = 0.05, l = i ? g : 0, r = i < n - 1 ? g : 0, o = -0.09 - (i && i < n - 1 ? (R() - 0.3) * 0.035 : 0), f = q ? g * 0.7 : 0, tilt = (R() - 0.5) * 0.09, cell = R() < 0.5 ? 0 : 1, U = (u, v) => CELL(cell, u, v);
        const oL = i ? o : -0.09, oR = i < n - 1 ? o : -0.09, a = P(x0 + l, y0 + f, oL), b = P(x1 - r, y0 + f, oR), e = P(x1 - r, y1 - g - tilt * (r ? 1 : 0), oR), t = P(x0 + l, y1 - g + tilt * (l ? 1 : 0), oL), C0 = q ? ONE : FOOT, last = q === parts - 1, CT = last ? HOT : SEAM;
        quad(a, b, e, t, [U(0, 0), U(1, 0), U(1, 1), U(0, 1)], C0, C0, ONE, ONE); const A = P(x0, y0, l ? BACK : oL), G = P(x1, y0, r ? BACK : oR), E = r ? P(x1, y1, BACK) : P(x1 - 0.06, y1, -0.15), T = l ? P(x0, y1, BACK) : P(x0 + 0.06, y1, -0.15), lit = [1.35, 1.2, 1.2];
        if (l) quad(A, a, t, T, [U(0.02, 0), U(0.1, 0), U(0.1, 0.9), U(0.02, 0.9)], SEAM, C0, ONE, CT); if (r) quad(b, G, E, e, [U(0.9, 0), U(0.98, 0), U(0.98, 0.9), U(0.9, 0.9)], C0, SEAM, CT, ONE);
        quad(t, e, E, T, [U(0, 0.97), U(1, 0.97), U(1, 0.97), U(0, 0.97)], lit, lit, CT, CT); if (q) quad(A, G, b, a, [U(0, 0.02), U(1, 0.02), U(1, 0.05), U(0, 0.05)], SEAM, SEAM, ONE, ONE); } } }
  { const x = w / 2 - 0.08, z = d / 2 - 0.08, u = (p) => CELL(2, 0.5 + p[0] / w * 0.9, 0.5 + p[2] / d * 0.9), a = [-x, 0, -z], b = [x, 0, -z], c = [x, 0, z], e = [-x, 0, z]; B.flat(a, b, c, u, FOOT, FOOT, FOOT); B.flat(a, c, e, u, FOOT, FOOT, FOOT); }
  const still = B.count, own = [];
  // floes: chipped slabs lying almost flat, glowing where they dip into the melt
  floes.forEach(([cx, cz, r], q) => { const k = r > 0.42 ? 8 : r > 0.26 ? 7 : 5, a0 = R() * TAU, th = 0.09 + r * 0.16, tip = R() * TAU, slope = 0.05 + R() * 0.05, P = Array.from({ length: k }, (_, i) => { const a = a0 + (i + (R() - 0.5) * 0.55) / k * TAU; return [Math.sin(a), Math.cos(a), r * (0.84 + R() * 0.26) * (1 + 0.14 * Math.cos(2 * (a - tip)))]; });
    const ringAt = (s, y, tilt = 1) => P.map(([sx, sz, l]) => [cx + sx * l * s, S + y + tilt * slope * (sx * Math.sin(tip) + sz * Math.cos(tip)) * l * s, cz + sz * l * s]), r0 = ringAt(1, -0.05, 0).map(([x, y, z], i) => { const o = 0.05 + r * (0.06 + 0.1 * hash(i, q, 61)); return [x + P[i][0] * o, y, z + P[i][1] * o]; }), r1 = ringAt(1.03, 0.05, 0.35), r2 = ringAt(1.0, th), r3 = ringAt(0.84, th * 1.3), mid = [cx, S + th * 1.34, cz];
    const uv = (p) => CELL(2, 0.5 + (q % 2 ? -1 : 1) * (p[0] - cx) / r * 0.3 + (hash(q, 1, 62) - 0.5) * 0.35, 0.5 - (p[2] - cz) / r * 0.3 + (hash(q, 2, 62) - 0.5) * 0.35), wall = (p) => CELL(3, 0.5 + ((p[0] - cx) - (p[2] - cz)) / r * 0.3, 0.22 + 0.7 * clamp((p[1] - S) / th));
    const C0 = [1.05, 1, 0.9], C1 = [1.1, 1.25, 1.5], C2 = [1.1, 1, 1], C3 = [1.75, 1.75, 1.6], C4 = [1.25, 1.25, 1.25], one = () => CELL(3, 0.5, 0.06);
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; for (const [A, C, U, ca, cb] of [[r1, r0, one, C1, C0], [r2, r1, wall, C2, [9, 2.8, 0.5]], [r3, r2, uv, C3, C3]]) { B.flat(A[i], C[i], C[j], U, ca, cb, cb, U === one); B.flat(A[i], C[j], A[j], U, ca, cb, ca, U === one); } B.flat(mid, r3[i], r3[j], uv, C4, C4, C4); }
    own.push([B.count, cx, cz, q]); });
  // motion: each floe rides the waves as a stiff raft, and turns and drifts to and fro in its own time
  const M = { position: Array.from({ length: 6 }, () => new Array(B.count * 3).fill(0)), normal: Array.from({ length: 6 }, () => new Array(B.count * 3).fill(0)) }; let i = still;
  for (const [end, cx, cz, q] of own) { const ph = q * 2.4, yaw = 0.3; for (; i < end; i++) { const x = B.p[i * 3] - cx, y = B.p[i * 3 + 1] - S, z = B.p[i * 3 + 2] - cz, nx = B.n[i * 3], ny = B.n[i * 3 + 1], nz = B.n[i * 3 + 2];
    WAVES.forEach(([kx, kz, , a], j) => { const f = kx * (cx + at[0]) + kz * (cz + at[1]), s = Math.sin(f), c = Math.cos(f), A = a * calm(w, d, cx, cz), tilt = 1.1; for (const [t, v, g] of [[j * 2, s, c], [j * 2 + 1, -c, s]]) { const gx = kx * g * A * tilt, gz = kz * g * A * tilt; M.position[t][i * 3] = -gx * y; M.position[t][i * 3 + 1] = v * A + gx * x + gz * z; M.position[t][i * 3 + 2] = -gz * y; M.normal[t][i * 3] = -gx * ny; M.normal[t][i * 3 + 1] = gx * nx + gz * nz; M.normal[t][i * 3 + 2] = -gz * ny; } });
    for (const [t, k] of [[4, Math.sin(ph)], [5, Math.cos(ph)]]) { M.position[t][i * 3] = yaw * z * k + 0.06 * k; M.position[t][i * 3 + 2] = -yaw * x * k + 0.05 * (t === 4 ? Math.cos(ph) : -Math.sin(ph)); M.normal[t][i * 3] = yaw * nz * k; M.normal[t][i * 3 + 2] = -yaw * nx * k; } } }
  return B.geo(M);
}

function bubbles([, h], list) { // at rest everything is folded into a point under the surface; three weights each: dome, burst up, burst out
  const B = new Buf(), S = h - DROP, many = list.length > 3, ws = many ? 9 : 11, hs = 3, T = [], W1 = [1, 1, 1], set = [];
  const v = (c, n, col, i, dome, up, out) => { const k = B.v([c[0], S - 0.06, c[1]], n, [0, 0], col); T.push([k, i, dome, up, out]); return k; }, O = [0, 0, 0];
  list.forEach(([x, z, r], i) => { const c = [x, z], g = [];
    for (let a = 0; a <= hs; a++) { const row = [], e = (a / hs) ** 0.9 * TAU / 4; for (let b = 0; b < ws; b++) { const t = b / ws * TAU, q = a ? Math.cos(e) * r : r * 1.2, y = a ? Math.sin(e) * r * 0.92 + 0.075 : 0.045; row.push(v(c, a ? [Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)] : [Math.sin(t) * 0.3, 0.95, Math.cos(t) * 0.3], a ? W1 : [1, 0.55, 0.12], i, [Math.sin(t) * q, y, Math.cos(t) * q], O, O)); if (a === hs) break; } g.push(row); }
    for (let a = 0; a < hs; a++) for (let b = 0; b < ws; b++) { const n = (b + 1) % ws; if (a === hs - 1) B.tri(g[a][b], g[a][n], g[hs][0]); else B.tri(g[a][b], g[a][n], g[a + 1][b], g[a][n], g[a + 1][n], g[a + 1][b]); }
    // the torn ring, a low crown that spreads
    const ringRows = [[0.98, 0.02, 1.32, 0.05, [-0.6, 0.8]], [1.1, 0.34, 1.5, 0.12, [0, 1]], [1.2, 0.02, 1.68, 0.05, [0.7, 0.7]]].map(([q1, y1, q2, y2, [no, ny]]) => Array.from({ length: ws }, (_, b) => { const t = b / ws * TAU, j = 1 + (b % 2 ? 0.55 : 0); return v(c, [Math.sin(t) * no, ny, Math.cos(t) * no], W1, i, O, [Math.sin(t) * q1 * r, 0.06 + y1 * r * j, Math.cos(t) * q1 * r], [Math.sin(t) * q2 * r, 0.06 + y2 * r, Math.cos(t) * q2 * r]); }));
    for (let a = 0; a < 2; a++) for (let b = 0; b < ws; b++) { const n = (b + 1) % ws, [p, q, s, u] = [ringRows[a][b], ringRows[a][n], ringRows[a + 1][b], ringRows[a + 1][n]]; B.tri(p, s, q, q, s, u); }
    for (let k = 0; k < 3; k++) { const t = k * 2.1 + i * 2 + 0.4, z0 = r * [0.3, 0.2, 0.25, 0.16][k], q = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]].map((n) => v(c, n, W1, i, O, [Math.sin(t) * r * 0.7 + n[0] * z0, r * (1.9 - k * 0.22) + n[1] * z0, Math.cos(t) * r * 0.7 + n[2] * z0], [Math.sin(t) * r * 1.9 + n[0] * z0 * 0.7, r * 0.55 + n[1] * z0 * 0.7, Math.cos(t) * r * 1.9 + n[2] * z0 * 0.7])); for (const f of [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]]) B.tri(...f.map((e) => q[e])); }
  });
  const M = Array.from({ length: list.length * 3 }, () => new Array(B.count * 3).fill(0)); for (const [k, i, ...l] of T) l.forEach((o, j) => { if (o !== O) { M[i * 3 + j][k * 3] = o[0]; M[i * 3 + j][k * 3 + 1] = o[1]; M[i * 3 + j][k * 3 + 2] = o[2]; } });
  return B.geo({ position: M });
}
const FLOW = { melt: [0.085, 0.06], skin: [-0.045, 0.05], lip: [0, 0.16] }; // metres a second; opposite ways, so the pattern never comes round the same
// Life of bubble i at time t: k 0..1. It bursts at k = BURST.
export const bubbleAt = (i, t) => wrap(t / POP + i * 0.382 + 0.1, 1);
const sizeOf = (o) => Array.isArray(o.size) ? o.size : [4, 0.9, 4];
// Where the bubbles are, for the game's burst effect: [[x, y, z, radius], ...] in the piece's own space
export const bubbleSpots = (o = {}) => plan(sizeOf(o), o.seed || 2).bubbles.map(([x, z, r]) => [x, sizeOf(o)[1] - DROP, z, r]);

export default {
  id: 'lava', label: 'Lava Pool', family: 'Hazards', size: [4, 0.9, 4],
  build(opts = {}) {
    const size = sizeOf(opts), [w, , d] = size, seed = opts.seed || 2, at = opts.at ? [opts.at[0], opts.at[1]] : [w / 2, d / 2], I = inks(opts.colours || {}), P = plan(size, seed), root = new Model().done({ ao: 0 }), bounds = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, size[1] + 0.35, d / 2)); // room for floes and bubbles; the sum of all morphs would be far too large
    const add = (name, g, m, cast) => { const e = new THREE.Mesh(g, m); e.name = name; e.castShadow = !!cast; g.boundingBox = bounds.clone(); g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere()); root.add(e); return e; }, k = I.key;
    add('melt', surface(size, at, false, P), mat('melt' + k, () => glow({ map: meltTex(I), matcap: flowLight() })));
    add('skin', surface(size, at, true, P), mat('skin' + k, () => glow({ map: skinTex(I), matcap: flowLight(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
    add('lip', lip(size, seed), mat('lip' + k, () => glow({ map: fallTex(I), matcap: flowLight() })));
    add('crust', crust(size, at, seed, P.floes), mat('crust' + k, () => glow({ map: rockTex(I), matcap: rockLight() })), true);
    if (P.bubbles.length) add('bubbles', bubbles(size, P.bubbles), mat('bubble' + k, () => glow({ matcap: bubbleLight(I) })));
    return root;
  },
  animate(group, t) {
    group.traverse((o) => { const f = o.morphTargetInfluences, x = o.isMesh && FLOW[o.name], map = o.material?.map; if (x && map) map.offset.set(wrap(x[0] * t * map.repeat.x, 1), wrap(x[1] * t * map.repeat.y, 1)); if (!f) return;
      if (o.name === 'bubbles') { for (let i = 0; i * 3 < f.length; i++) { const k = bubbleAt(i, t), s = (k - BURST) / (1 - BURST), up = sstep(0, 0.62, k);
        const wob = Math.sin(k * 46) * 0.05 * up; f[i * 3] = k < BURST ? up * (1 + wob) + 0.22 * sstep(0.68, BURST, k) : 0; /* the ring widens and sinks, it never shrinks back */ const x = clamp(s * 1.8), end = sstep(0.55, 1, s); f[i * 3 + 1] = s > 0 && s < 0.98 ? (1 - x) * Math.min(1, 0.6 + x * 4) - 0.5 * end : 0; f[i * 3 + 2] = s > 0 && s < 0.98 ? x + 0.3 * end : 0; } return; }
      WAVES.forEach(([, , s], i) => { f[i * 2] = Math.cos(s * t); f[i * 2 + 1] = Math.sin(s * t); }); if (f.length > 4) { f[4] = Math.cos(TURN * t); f[5] = Math.sin(TURN * t); } });
  },
  palette: [
    { key: 'lava', label: 'Lava', design: LAVA, shades: ['#d62a0a', '#f0480c', '#ff8f1a', '#b8200e'] },
    { key: 'heat', label: 'Hottest parts', design: HEAT, shades: ['#ffb526'] },
    { key: 'crust', label: 'Crust', design: CRUST, shades: ['#351c33', '#7c2434', '#a03c46', '#7c4a62', '#b27882'] },
  ],
  variants: [
    { label: 'Normal, 4 x 4', opts: {} }, { label: 'Small, 2 x 2', opts: { size: [2, 0.6, 2] } }, { label: 'Long channel, 3 x 16', opts: { size: [3, 0.9, 16] } },
    { label: 'Lake, 12 x 12', opts: { size: [12, 0.9, 12] } }, { label: 'Deep, 4 x 2.5 x 4', opts: { size: [4, 2.5, 4] } },
  ],
  hitbox: (o = {}) => { const [w, h, d] = sizeOf(o); return [{ type: 'box', size: [w, h - 0.05, d], pos: [0, 0, 0], sensor: true, hurts: true, note: 'not solid: you sink in, it burns and hops you out. The rock floes are part of the lava and burn too' }]; },
  blurb: 'A pool of bright, thick lava held in by a wall of dark basalt blocks, with rocks floating on it and fat bubbles that swell and burst. The floating rocks and yellow bubbles of the old lava came back, and it still burns.',
  notes: 'Bright lava painted in big clean shapes, with dark plates of crust drifting over it, rocks that ride a slow swell, and fat bubbles that burst into a ring and drops. Thick tongues run down a wall of basalt blocks, so it also works as a free block. Touching any of it burns, the rocks too. The patterns keep their size, so a pool can be any size, and pools placed side by side join without a line.',
};
