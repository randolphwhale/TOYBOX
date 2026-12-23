import { THREE, Model, paint, rng, sstep, clamp, mix, TAU } from '../worldkit.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
// Molten lava, five draws, nothing rebuilt per frame:
//   melt    the liquid: marbled orange with yellow hearts, drifting (map offset)
//   skin    dark plates of cooling crust on the same waves, cut out of a second texture that drifts another way and repeats at another length
//   lip     the hot rim and the thick tongues that run down the sides (map offset: it slides down)
//   crust   the dark wall under the lip and the rock floes that rock and turn on the swell
//   bubbles fat domes that swell, wobble and burst into a ring and a few drops
// Everything glows by itself (matcap: painted light, no sun needed), so noon and night look equally hot.
// All motion is texture offsets on shared textures plus morph weights on the mesh. Both survive gameMaterial()'s clone.
const LAVA = '#ff6410', CRUST = '#553047', HEAT = '#ffd23a';
const DROP = 0.09;                                  // the liquid stands this far below the declared height, so crests stay inside it
const WAVES = [[1.45, 0.75, 1.15, 0.042], [-0.7, 1.75, 0.85, 0.034]]; // [kx, kz, speed, height]: slow and heavy
const TURN = 0.42, POP = 3.4, BURST = 0.8;          // floe sway, seconds per bubble, the part of its life after which it bursts
const MELT = 5, SKIN = 8, FALL = [2, 2.4], ROCK = 2.6; // metres per repeat

// ------------------------------------------------------------------ painting
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrap = (a, n) => ((a % n) + n) % n;
// soft noise that repeats after n cells in x and m in y; the random corners are kept in a small table
const LAT = new Map(), noise = (x, y, n, m, s) => { const key = (s * 64 + n) * 64 + m; let T = LAT.get(key); if (!T) { T = new Float32Array(n * m); for (let i = 0; i < T.length; i++) T[i] = hash(i % n, (i / n) | 0, s); LAT.set(key, T); }
  const i = Math.floor(x), j = Math.floor(y), a = wrap(i, n), b = wrap(j, m) * n, c = a + 1 === n ? 0 : a + 1, d = b + n === n * m ? 0 : b + n; let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = T[b + a], q = T[d + a]; return mix(p + (T[b + c] - p) * f, q + (T[d + c] - q) * f, g); };
const pixels = (g, w, h, fn) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = fn((x + 0.5) / w, (y + 0.5) / h); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] ?? 255; } g.putImageData(im, 0, 0); };
const mix3 = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
const over = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const inks = (o) => { const L = o.lava || LAVA, K = o.crust || CRUST, H = o.heat || HEAT, l = (h) => rgb(shadeOf(h, LAVA, L)), k = (h) => rgb(shadeOf(h, CRUST, K)), y = (h) => rgb(shadeOf(h, HEAT, H));
  return { key: L + K + H, red: l('#d62a0a'), deep: l('#f0480c'), base: l(LAVA), amber: l('#ff8f1a'), gold: y('#ffb526'), heat: y(HEAT), pale: y('#ffe98a'), ember: l('#b8200e'), skinHot: l('#8e1f1c'), skin: k('#7c2434'), skinLit: k('#a03c46'), rockDark: k('#351c33'), rock: k(CRUST), rockLit: k('#7c4a62'), rockEdge: k('#b27882') }; };

const meltTex = (I) => paint('lava3melt' + I.key, 512, 512, MELT, (g, w, h) => pixels(g, w, h, (u, v) => {
  // long kneaded bands: noise stretched along the flow and pushed about by slower noise
  const a = noise(u * 3, v * 3, 3, 3, 1) - 0.5, b = noise(u * 3, v * 3, 3, 3, 2) - 0.5, x = u + a * 0.34, y = v + b * 0.3;
  const n = noise(x * 7, y * 4, 7, 4, 3) * 0.62 + noise(x * 15, y * 8, 15, 8, 4) * 0.28 + noise(x * 30, y * 17, 30, 17, 5) * 0.1;
  const vein = 1 - Math.abs(noise(x * 7 + 0.5, y * 5, 7, 5, 6) * 2 - 1), hot = n + 0.08 * sstep(0.8, 1, vein);
  let c = over(I.deep, I.base, sstep(0.34, 0.4, hot)); c = over(c, I.amber, sstep(0.49, 0.545, hot)); c = over(c, I.gold, sstep(0.62, 0.66, hot)); c = over(c, I.heat, sstep(0.71, 0.77, hot));
  return over(c, I.red, 0.55 * sstep(0.31, 0.2, n));
}));

// Plates: a jittered honeycomb, with whole rafts of cells missing so that wide rivers stay open. Alpha is a distance to the plate's
// edge, so a plate shrinks and melts away where the vertices turn it down (towards the rim) instead of going see-through.
// Irregular stones that tile: at(X, Y) fills `o` with the nearest stone (a, b, its middle px, py), how far its border is (e; the next
// border e2) and which way that border lies (nx, ny; stone na, nb behind it). soft > 0 rounds the corners off.
const cells = (N, tile, jit, k, soft = 0) => { const c = tile / N, TX = [], TY = [], o = {}, SX = new Float64Array(25), SY = new Float64Array(25); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { TX.push((0.5 + (hash(i, j, k) - 0.5) * jit) * c); TY.push((0.5 + (hash(i, j, k + 1) - 0.5) * jit) * c); }
  return (X, Y) => { const ci = Math.floor(X / c), cj = Math.floor(Y / c); let d1 = 1e9, q = 0; for (let n = 0; n < 25; n++) { const i = ci + n % 5 - 2, j = cj + ((n / 5) | 0) - 2, t = wrap(j, N) * N + wrap(i, N), x = SX[n] = TX[t] + i * c, y = SY[n] = TY[t] + j * c, d = (x - X) * (x - X) + (y - Y) * (y - Y); if (d < d1) { d1 = d; q = n; } }
    const px = SX[q], py = SY[q]; let e = 1e9, e2 = 1e9, w = q, sum = 0; for (let n = 0; n < 25; n++) { if (n === q) continue; const dx = SX[n] - px, dy = SY[n] - py, l = Math.sqrt(dx * dx + dy * dy); if (l > c * 2.9) continue; const d = ((SX[n] + px) / 2 - X) * dx / l + ((SY[n] + py) / 2 - Y) * dy / l; if (soft) sum += Math.exp(-d * soft); if (d < e) { e2 = e; e = d; w = n; } else if (d < e2) e2 = d; }
    const dx = SX[w] - px, dy = SY[w] - py, l = Math.hypot(dx, dy), id = (n, f) => wrap(f ? cj + ((n / 5) | 0) - 2 : ci + n % 5 - 2, N); o.a = id(q, 0); o.b = id(q, 1); o.na = id(w, 0); o.nb = id(w, 1); o.px = px; o.py = py; o.nx = dx / l; o.ny = dy / l; o.e = soft ? -Math.log(sum) / soft : e; o.e2 = e2; return o; }; };
const skinTex = (I) => paint('lava3skin' + I.key, 512, 512, SKIN, (g, w, h) => { const N = 7, at = cells(N, SKIN, 0.85, 11, 11);
  const raft = [], R = (a, b) => raft[b * N + a] ??= noise((a + 0.5) / N * 3, (b + 0.5) / N * 3, 3, 3, 21) * 0.7 + hash(a, b, 13) * 0.3;
  pixels(g, w, h, (u, v) => {
    const X = (u + (noise(u * 14, v * 14, 14, 14, 14) - 0.5) * 0.016) * SKIN, Y = (v + (noise(u * 14, v * 14, 14, 14, 15) - 0.5) * 0.016) * SKIN, { a: A, b: B, px: cx, py: cy, e, nx, ny } = at(X, Y), r = R(A, B);
    const t = r < 0.46 ? -1 : e - mix(0.05, -0.01, sstep(0.46, 0.64, r)); if (t < -0.29) return [...I.ember, 0];
    // colour, from the glowing edge inwards: ember, hot crust, then a painted slab with a lit side, a shaded side and folds like cooling skin
    const side = nx * -0.55 + ny * -0.83, slab = hash(A, B, 16), a = slab * TAU, px = X - cx, py = Y - cy, along = px * Math.cos(a) + py * Math.sin(a), across = py * Math.cos(a) - px * Math.sin(a), fold = Math.sin((across + along * along * 0.8) * 13 + slab * 9);
    let c = over(I.ember, I.skinHot, sstep(0.0, 0.035, t)); c = over(c, over(I.skin, I.rock, slab * 0.35), sstep(0.025, 0.08, t));
    c = over(c, I.skinLit, 0.4 * sstep(0.3, 0.8, fold) * sstep(0.07, 0.13, t)); c = over(c, I.rockDark, 0.35 * sstep(0.3, 0.9, -fold) * sstep(0.07, 0.13, t));
    c = over(c, I.rockEdge, sstep(0.2, 0.75, side) * sstep(0.02, 0.04, t) * sstep(0.1, 0.06, t) * 0.85); c = over(c, I.rockDark, sstep(0.2, 0.8, -side) * sstep(0.03, 0.06, t) * sstep(0.17, 0.08, t) * 0.7);
    return [...c, 255 * clamp(0.5 + t * 1.7)]; }); });

// The falling sheet: long soft tongues of heat, always moving down
const fallTex = (I) => paint('lava3fall' + I.key, 256, 256, FALL, (g, w, h) => pixels(g, w, h, (u, v) => {
  const x = u + (noise(u * 4, v * 2, 4, 2, 31) - 0.5) * 0.12, n = noise(x * 11, v * 2, 11, 2, 32) * 0.65 + noise(x * 22, v * 3, 22, 3, 33) * 0.35;
  let c = over(I.deep, I.base, sstep(0.26, 0.34, n)); return over(c, I.amber, 0.85 * sstep(0.56, 0.63, n));
}));

// Cooled rock: big chipped planes with worn light edges and a few glowing cracks
const rockTex = (I) => paint('lava3rock' + I.key, 256, 256, ROCK, (g, w, h) => { const N = 4, at = cells(N, ROCK, 0.85, 41);
  pixels(g, w, h, (u, v) => { const X = (u + (noise(u * 8, v * 8, 8, 8, 44) - 0.5) * 0.05) * ROCK, Y = (v + (noise(u * 8, v * 8, 8, 8, 45) - 0.5) * 0.05) * ROCK, { a, b, na, nb, px, py, e, e2, nx, ny } = at(X, Y);
    const side = -nx * 0.5 + ny * 0.85, lean = clamp(0.5 + (-(X - px) * 0.5 - (Y - py) * 0.85) / (ROCK / N) * 0.8), k = hash(a, b, 43), burn = hash(a + na, b + nb, 46) < 0.3;
    let c = over(I.rockDark, I.rock, 0.4 + 0.6 * lean); c = over(c, I.rockLit, 0.5 * sstep(0.5, 1, lean) * k); c = over(c, I.rockEdge, sstep(0.2, 0.7, -side) * sstep(0.075, 0.03, e) * 0.7);
    if (burn) { const q = sstep(0.02, 0.2, e2); c = over(c, I.rockDark, sstep(0.026, 0.008, e)); c = over(c, I.ember, q * sstep(0.075 * q, 0.03 * q, e)); return over(c, I.amber, q * sstep(0.034 * q, 0.014 * q, e)); } return over(c, I.rockDark, sstep(0.026, 0.008, e)); }); });

// Painted light. Seen-from-the-camera shading, as handhelds do it: [picture key, stops from facing the light to turned away]
const lightTex = (key, px, fn) => paint(key, px, px, 0, (g, w, h) => pixels(g, w, h, (u, v) => { let x = u * 2 - 1, y = 1 - v * 2; const l = Math.hypot(x, y); if (l > 0.99) { x *= 0.99 / l; y *= 0.99 / l; } return fn(x, y, Math.sqrt(1 - x * x - y * y)); }), { repeat: false });
const grey = (k) => { const c = 255 * clamp(k); return [c, c, c]; };
const flowLight = () => lightTex('lava3litA', 64, (x, y, z) => grey(0.93 + 0.1 * y - 0.3 * x));
const rockLight = () => lightTex('lava3litB', 64, (x, y, z) => { const k = clamp(-x * 0.42 + y * 0.8 + z * 0.42), f = mix(0.5, 1, sstep(0.1, 0.95, k)); return [255 * f, 255 * f ** 1.12, 255 * f ** 1.02]; });
const bubbleLight = (I) => lightTex('lava3litC' + I.key, 128, (x, y, z) => { const k = -x * 0.45 + y * 0.62 + z * 0.62; let c = over(I.base, I.amber, sstep(-0.05, 0.3, k)); c = over(c, I.gold, sstep(0.3, 0.55, k)); c = over(c, I.heat, sstep(0.62, 0.85, k)); c = over(c, [255, 250, 222], sstep(0.955, 0.975, k)); return over(c, I.gold, 0.8 * sstep(0.5, 0.25, z) * sstep(0.1, -0.5, y)); });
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

const cuts = (L, pitch) => { const e = L / 2 - 0.01, n = Math.max(1, Math.round((L - 0.46) / pitch)), o = [-e]; for (let i = 0; i <= n; i++) o.push(mix(-e + 0.22, e - 0.22, i / n)); o.push(e); return o; };
const calm = (w, d, x, z) => sstep(0.12, 0.85, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z))); // no swell at the edge: neighbouring pools meet level
const RIM = [1.1, 3.0, 2.6]; // turns orange into yellow

function surface([w, h, d], at, skin) {
  const B = new Buf(skin ? 4 : 3), S = h - DROP, X = cuts(w, w > 8 ? 1.25 : 0.6), Z = cuts(d, d > 8 ? 1.25 : 0.6), M = { position: [[], [], [], []], normal: [[], [], [], []], color: [[], [], [], []] };
  for (const z of Z) for (const x of X) { const e = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)), k = calm(w, d, x, z), rim = sstep(0.75, 0.1, e);
    B.v([x, S + (skin ? 0.006 : 0), z], [0, 1, 0], [x + at[0], -(z + at[1])], skin ? [mix(2.4, 1, sstep(0.3, 1.1, e)), mix(1.1, 1, sstep(0.3, 1.1, e)), mix(0.7, 1, sstep(0.3, 1.1, e)), mix(0.5, 1, sstep(0.15, 1.0, e))] : e < 0.1 ? RIM : [1, mix(1, 1.6, rim), mix(1, 1.4, rim)]);
    WAVES.forEach(([kx, kz, , a], i) => { const f = kx * (x + at[0]) + kz * (z + at[1]), s = Math.sin(f), c = Math.cos(f), A = a * k; // sin(f - wt) = sin f cos wt - cos f sin wt
      for (const [j, y, g] of [[i * 2, s, c], [i * 2 + 1, -c, s]]) { M.position[j].push(0, y * A, 0); M.normal[j].push(-kx * g * A, 0, -kz * g * A); const q = y * k; M.color[j].push(...(skin ? [0.07 * q, 0.1 * q, 0.06 * q, 0] : [0.05 * q, 0.2 * q, 0.1 * q])); } }); }
  const n = X.length; for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, e = c + 1; (i + j) % 2 ? B.tri(a, c, b, b, c, e) : B.tri(a, c, e, a, e, b); }
  return B.geo(M);
}

// Walk round the footprint, corners cut by a small radius: s metres -> [x, z, nx, nz]
function walk(w, d, r) { const a = w - 2 * r, b = d - 2 * r, q = r * TAU / 4, L = 2 * (a + b) + 4 * q; return { L, corner: (k) => { let s = 0; for (let i = 0; i < k; i++) s += (i % 2 ? b : a) + q; return s + (k % 2 ? b : a) + q / 2; }, at(s) { s = wrap(s, L); let k = 0; for (;; k++) { const l = (k % 2 ? b : a) + q; if (s <= l || k === 3) break; s -= l; }
  const l = k % 2 ? b : a, hw = l / 2, hd = (k % 2 ? w : d) / 2; let x, z, nx = 0, nz = 1; if (s <= l) { x = -hw + s; z = hd; } else { const t = (s - l) / r; nx = Math.sin(t); nz = Math.cos(t); x = hw + nx * r; z = hd - r + nz * r; } const t = k * TAU / 4, c = Math.cos(t), S = Math.sin(t); return [x * c + z * S, -x * S + z * c, nx * c + nz * S, -nx * S + nz * c]; } }; }

function lip([w, h, d], seed) { // one sheet: rolls over the edge and hangs in tongues of different length
  const B = new Buf(), S = h - DROP, W = walk(w, d, 0.07), R = rng(seed * 91 + 3), big = W.L > 30, n = Math.max(6, Math.round(W.L / (big ? 2.3 : 1.05))), part = Array.from({ length: n }, () => 0.7 + R() * 0.6), sum = part.reduce((a, b) => a + b), cols = []; let acc = 0;
  const F = big ? [0, 0.24, 0.5, 0.76] : [0, 0.13, 0.32, 0.5, 0.68, 0.87], reach = Math.min(1.5, S * 0.86);
  part.forEach((p, k) => { const len = reach * (k % 2 ? 0.34 + R() ** 1.4 * 0.66 : 0.06 + R() * 0.16); for (const f of F) cols.push([(acc + p * f) / sum * W.L, Math.sin(Math.PI * f) ** 0.6, len, -Math.cos(Math.PI * f)]); acc += p; });
  for (let k = 0; k < 4; k++) { const s = W.corner(k); let b = 0; cols.forEach((c, i) => { if (Math.abs(c[0] - s) < Math.abs(cols[b][0] - s)) b = i; }); cols[b][0] = s; } // keep the corners square
  const rows = [], put = ([s, f, len, bow], u) => { const [x, z, nx, nz] = W.at(s), T = 0.13 + f * len, fat = 0.05 * f, q = (o, y, ny, c, dn) => { const m = Math.hypot(1, ny); return B.v([x + nx * o, y, z + nz * o], [(nx + nz * bow * dn) / m, ny / m, (nz - nx * bow * dn) / m], [u, -dn], c); };
    return [q(-0.011, S, 2, RIM, 0), q(-0.002, S - 0.05, 0.6, [1, 1.5, 1.2], 0.06), q(-0.045 + fat, S - T * 0.7, -0.1, mix3([0.72, 0.34, 0.6], [1, 0.62, 0.7], f), T * 0.7), q(-0.125, S - T, -1.6, [0.74, 0.2, 0.5], T)]; };
  const tile = Math.max(1, Math.round(W.L / FALL[0])) * FALL[0] / W.L; for (const c of cols) rows.push(put(c, c[0] * tile)); rows.push(put([cols[0][0] + W.L, ...cols[0].slice(1)], (cols[0][0] + W.L) * tile));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 3; j++) { const a = rows[i][j], b = rows[i + 1][j], c = rows[i][j + 1], e = rows[i + 1][j + 1]; B.tri(a, c, b, b, c, e); } return B.geo();
}

// Where floes and bubbles sit: biggest first, never touching each other or the rim
function plan([w, , d], seed) {
  const R = rng(seed * 57 + 11), used = [], m = Math.min(w, d), area = w * d, put = (r) => { for (let k = 0; k < 300; k++) { const a = w / 2 - r - 0.3, b = d / 2 - r - 0.3; if (a < 0 || b < 0) return null; const x = (R() * 2 - 1) * a, z = (R() * 2 - 1) * b; if (used.every(([u, v, q]) => Math.hypot(u - x, v - z) > q + r + 0.12)) { used.push([x, z, r]); return [x, z, r]; } } return null; };
  const nf = area < 6 ? 2 : area < 20 ? 4 : area < 60 ? 6 : 9, nb = area < 6 ? 2 : area < 20 ? 3 : 5, fr = Math.min(0.62, m * 0.155), br = Math.min(0.4, m * 0.12), floes = [], bubbles = [];
  for (let i = 0; i < Math.max(nf, nb); i++) { if (i < nf) { const p = put(fr * [1, 0.5, 0.78, 0.36, 0.9, 0.42, 0.66][i % 7]); if (p) floes.push(p); } if (i < nb) { const p = put(br * [1, 0.62, 0.8][i % 3]); if (p) bubbles.push(p); } }
  return { floes, bubbles };
}

function crust(size, at, seed, floes) {
  const [w, h, d] = size, B = new Buf(), S = h - DROP, R = rng(seed * 29 + 7), box = (p, n) => (Math.abs(n[1]) > 0.6 ? [p[0], p[2]] : Math.abs(n[0]) > Math.abs(n[2]) ? [p[2], p[1]] : [p[0], p[1]]);
  // the wall: chipped blocks, hot under the lip and at the foot
  const W = walk(w, d, 0.07), n = Math.max(8, Math.round(W.L / (W.L > 30 ? 1.8 : 0.8))), st = Array.from({ length: n }, (_, i) => (i + 0.5 + (R() - 0.5) * 0.5) / n * W.L); for (let k = 0; k < 4; k++) { const s = W.corner(k); let b = 0; st.forEach((c, i) => { if (Math.abs(c - s) < Math.abs(st[b] - s)) b = i; }); st[b] = s; }
  const lv = h > 1.6 ? [S - 0.085, S * 0.66, S * 0.33, 0] : [S - 0.085, S * 0.42, 0], TOPC = [5.5, 1.9, 0.5], MID = [3.7, 1.2, 0.85], FOOT = [2.1, 0.85, 0.85];
  const ring = lv.map((y, j) => st.map((s) => { const [x, z, nx, nz] = W.at(s), o = j === 0 ? -0.09 : -0.03 - R() * 0.09; return [x + nx * o, y + (j && j < lv.length - 1 ? (R() - 0.5) * 0.2 * Math.min(1, h) : 0), z + nz * o]; }));
  for (let j = 0; j < lv.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, a = ring[j][i], b = ring[j][k], c = ring[j + 1][i], e = ring[j + 1][k], ca = j ? MID : TOPC, cb = j === lv.length - 2 ? FOOT : MID; if (R() < 0.5) { B.flat(a, c, b, box, ca, cb, ca); B.flat(b, c, e, box, ca, cb, cb); } else { B.flat(a, c, e, box, ca, cb, cb); B.flat(a, e, b, box, ca, cb, ca); } }
  for (let i = 1; i < n - 1; i++) { const r = ring[lv.length - 1]; B.flat(r[0], r[i + 1], r[i], box, FOOT, FOOT, FOOT); }
  const still = B.count, own = [];
  // floes: chipped slabs, tipped like ice, glowing where they dip into the melt
  floes.forEach(([cx, cz, r], q) => { const k = r > 0.42 ? 8 : r > 0.26 ? 7 : 5, a0 = R() * TAU, th = 0.1 + r * 0.24, tip = R() * TAU, slope = 0.16 + R() * 0.12, P = Array.from({ length: k }, (_, i) => { const a = a0 + (i + (R() - 0.5) * 0.55) / k * TAU; return [Math.sin(a), Math.cos(a), r * (0.82 + R() * 0.3) * (1 + 0.18 * Math.cos(2 * (a - tip)))]; });
    const ringAt = (s, y, tilt = 1) => P.map(([sx, sz, l]) => [cx + sx * l * s, S + y + tilt * slope * (sx * Math.sin(tip) + sz * Math.cos(tip)) * l * s, cz + sz * l * s]), r0 = ringAt(1, -0.05, 0).map(([x, y, z], i) => [x + P[i][0] * (0.05 + r * 0.11), y, z + P[i][1] * (0.05 + r * 0.11)]), r1 = ringAt(1.03, 0.05, 0.35), r2 = ringAt(1.0, th), r3 = ringAt(0.86, th * 1.32), mid = [cx, S + th * 1.36, cz], shift = [q * 0.37, q * 0.61], uv = (p, m) => { const b = box(p, m); return [b[0] + shift[0], b[1] + shift[1]]; };
    const C0 = [22, 20, 0.7], C1 = [22, 34, 1.6], C2 = [1.1, 1, 1], C3 = [1.7, 1.8, 1.7], C4 = [1.35, 1.35, 1.35], one = () => [0.25, 0.25];
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; for (const [A, C, ca, cb, hot] of [[r1, r0, C1, C0, 1], [r2, r1, C2, [12, 3.6, 0.5], 0], [r3, r2, C3, C3, 0]]) { const U = hot ? one : uv; B.flat(A[i], C[i], C[j], U, ca, cb, cb, hot); B.flat(A[i], C[j], A[j], U, ca, cb, ca, hot); } B.flat(mid, r3[i], r3[j], uv, C4, C4, C4); }
    own.push([B.count, cx, cz, q]); });
  // motion: each floe rides the waves as a stiff raft, and turns and drifts to and fro in its own time
  const M = { position: Array.from({ length: 6 }, () => new Array(B.count * 3).fill(0)), normal: Array.from({ length: 6 }, () => new Array(B.count * 3).fill(0)) }; let i = still;
  for (const [end, cx, cz, q] of own) { const ph = q * 2.4, yaw = 0.3; for (; i < end; i++) { const x = B.p[i * 3] - cx, y = B.p[i * 3 + 1] - S, z = B.p[i * 3 + 2] - cz, nx = B.n[i * 3], ny = B.n[i * 3 + 1], nz = B.n[i * 3 + 2];
    WAVES.forEach(([kx, kz, , a], j) => { const f = kx * (cx + at[0]) + kz * (cz + at[1]), s = Math.sin(f), c = Math.cos(f), A = a * calm(w, d, cx, cz), tilt = 1.5; for (const [t, v, g] of [[j * 2, s, c], [j * 2 + 1, -c, s]]) { const gx = kx * g * A * tilt, gz = kz * g * A * tilt; M.position[t][i * 3] = -gx * y; M.position[t][i * 3 + 1] = v * A + gx * x + gz * z; M.position[t][i * 3 + 2] = -gz * y; M.normal[t][i * 3] = -gx * ny; M.normal[t][i * 3 + 1] = gx * nx + gz * nz; M.normal[t][i * 3 + 2] = -gz * ny; } });
    for (const [t, k] of [[4, Math.sin(ph)], [5, Math.cos(ph)]]) { M.position[t][i * 3] = yaw * z * k + 0.06 * k; M.position[t][i * 3 + 2] = -yaw * x * k + 0.05 * (t === 4 ? Math.cos(ph) : -Math.sin(ph)); M.normal[t][i * 3] = yaw * nz * k; M.normal[t][i * 3 + 2] = -yaw * nx * k; } } }
  return B.geo(M);
}

function bubbles([, h], list) { // at rest everything is folded into a point under the surface; three weights each: dome, burst up, burst out
  const B = new Buf(), S = h - DROP, many = list.length > 3, ws = many ? 9 : 12, hs = many ? 3 : 4, T = [], W1 = [1, 1, 1], set = [];
  const v = (c, n, col, i, dome, up, out) => { const k = B.v([c[0], S - 0.06, c[1]], n, [0, 0], col); T.push([k, i, dome, up, out]); return k; }, O = [0, 0, 0];
  list.forEach(([x, z, r], i) => { const c = [x, z], g = [];
    for (let a = 0; a <= hs; a++) { const row = [], e = (a / hs) ** 0.9 * TAU / 4; for (let b = 0; b < ws; b++) { const t = b / ws * TAU, q = a ? Math.cos(e) * r : r * 1.2, y = a ? Math.sin(e) * r * 0.92 + 0.075 : 0.045; row.push(v(c, a ? [Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)] : [Math.sin(t) * 0.3, 0.95, Math.cos(t) * 0.3], a ? W1 : [1, 0.55, 0.12], i, [Math.sin(t) * q, y, Math.cos(t) * q], O, O)); if (a === hs) break; } g.push(row); }
    for (let a = 0; a < hs; a++) for (let b = 0; b < ws; b++) { const n = (b + 1) % ws; if (a === hs - 1) B.tri(g[a][b], g[a][n], g[hs][0]); else B.tri(g[a][b], g[a][n], g[a + 1][b], g[a][n], g[a + 1][n], g[a + 1][b]); }
    // the torn ring, a low crown that spreads
    const ringRows = [[0.98, 0.02, 1.32, 0.05, [-0.6, 0.8]], [1.1, 0.34, 1.5, 0.12, [0, 1]], [1.2, 0.02, 1.68, 0.05, [0.7, 0.7]]].map(([q1, y1, q2, y2, [no, ny]]) => Array.from({ length: ws }, (_, b) => { const t = b / ws * TAU, j = 1 + (b % 2 ? 0.55 : 0); return v(c, [Math.sin(t) * no, ny, Math.cos(t) * no], W1, i, O, [Math.sin(t) * q1 * r, 0.06 + y1 * r * j, Math.cos(t) * q1 * r], [Math.sin(t) * q2 * r, 0.06 + y2 * r, Math.cos(t) * q2 * r]); }));
    for (let a = 0; a < 2; a++) for (let b = 0; b < ws; b++) { const n = (b + 1) % ws, [p, q, s, u] = [ringRows[a][b], ringRows[a][n], ringRows[a + 1][b], ringRows[a + 1][n]]; B.tri(p, s, q, q, s, u); }
    for (let k = 0; k < 4; k++) { const t = k * 1.7 + i * 2 + 0.4, z0 = r * [0.3, 0.2, 0.25, 0.16][k], q = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]].map((n) => v(c, n, W1, i, O, [Math.sin(t) * r * 0.7 + n[0] * z0, r * (1.9 - k * 0.22) + n[1] * z0, Math.cos(t) * r * 0.7 + n[2] * z0], [Math.sin(t) * r * 1.9 + n[0] * z0 * 0.7, r * 0.55 + n[1] * z0 * 0.7, Math.cos(t) * r * 1.9 + n[2] * z0 * 0.7])); for (const f of [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]]) B.tri(...f.map((e) => q[e])); }
  });
  const M = Array.from({ length: list.length * 3 }, () => new Array(B.count * 3).fill(0)); for (const [k, i, ...l] of T) l.forEach((o, j) => { if (o !== O) { M[i * 3 + j][k * 3] = o[0]; M[i * 3 + j][k * 3 + 1] = o[1]; M[i * 3 + j][k * 3 + 2] = o[2]; } });
  return B.geo({ position: M });
}
const FLOW = { melt: [0.085, 0.06], skin: [-0.045, 0.05], lip: [0, 0.16] }; // metres a second; opposite ways, so the pattern never comes round the same
// Life of bubble i at time t: k 0..1. It bursts at k = BURST.
export const bubbleAt = (i, t) => wrap(t / POP + i * 0.382 + 0.1, 1);
const sizeOf = (o) => o.size || [4, 0.9, 4];
// Where the bubbles are, for the game's burst effect: [[x, y, z, radius], ...] in the piece's own space
export const bubbleSpots = (o = {}) => plan(sizeOf(o), o.seed || 2).bubbles.map(([x, z, r]) => [x, sizeOf(o)[1] - DROP, z, r]);

export default {
  id: 'lava', label: 'Lava Pool', family: 'Hazards', size: [4, 0.9, 4],
  build(opts = {}) {
    const size = sizeOf(opts), [w, , d] = size, seed = opts.seed || 2, at = opts.at ? [opts.at[0], opts.at[1]] : [w / 2, d / 2], I = inks(opts.colours || {}), P = plan(size, seed), root = new Model().done({ ao: 0 }), bounds = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, size[1] + 0.35, d / 2)); // room for floes and bubbles; the sum of all morphs would be far too large
    const add = (name, g, m, cast) => { const e = new THREE.Mesh(g, m); e.name = name; e.castShadow = !!cast; g.boundingBox = bounds.clone(); g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere()); root.add(e); return e; }, k = I.key;
    add('melt', surface(size, at, false), mat('melt' + k, () => glow({ map: meltTex(I), matcap: flowLight() })));
    add('skin', surface(size, at, true), mat('skin' + k, () => glow({ map: skinTex(I), matcap: flowLight(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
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
    { key: 'lava', label: 'Lava', design: LAVA, shades: ['#d62a0a', '#f0480c', '#ff8f1a', '#b8200e', '#8e1f1c'] },
    { key: 'heat', label: 'Hottest parts', design: HEAT, shades: ['#ffb526', '#ffe98a'] },
    { key: 'crust', label: 'Crust', design: CRUST, shades: ['#351c33', '#7c2434', '#a03c46', '#7c4a62', '#b27882'] },
  ],
  variants: [
    { label: 'Normal, 4 x 4', opts: {} }, { label: 'Small, 2 x 2', opts: { size: [2, 0.6, 2] } }, { label: 'Long channel, 3 x 16', opts: { size: [3, 0.9, 16] } },
    { label: 'Lake, 12 x 12', opts: { size: [12, 0.9, 12] } }, { label: 'Deep, 4 x 2.5 x 4', opts: { size: [4, 2.5, 4] } },
  ],
  hitbox: (o = {}) => { const [w, h, d] = sizeOf(o); return [{ type: 'box', size: [w, h - 0.05, d], pos: [0, 0, 0], sensor: true, hurts: true, note: 'not solid: you sink in, it burns and hops you out. The rock floes are part of the lava and burn too' }]; },
  notes: 'Molten lava with dark plates of cooling crust drifting over it, rock floes that rock and turn on a slow swell, and fat bubbles that burst into a ring. Thick tongues of lava run down a dark rock wall, so it also works as a free block. Touching any of it burns, the floes too. The patterns keep their size, so a pool can be any size.',
};
