import { THREE, Model, paint, wrapDraw, rng, sstep, clamp, mix, TAU } from '../worldkit.js';
import { shadeOf } from './_hazards_shades.js';
// Molten lava, four draws, nothing rebuilt per frame:
//   melt    the liquid: flat orange with a few broad yellow swirls that drift (map offset) over a slow swell
//   lip     the same liquid rolling over the edge, with a soft wavy lower edge. The swirls run on over it
//   crust   the plain rock wall under the lip, and the few rocks that bob on the swell
//   bubbles fat domes that swell, wobble and burst into a ring
// Everything glows by itself (matcap: painted light, no sun needed), so noon and night look equally hot.
// All motion is a texture offset plus morph weights on the mesh. Both survive gameMaterial()'s clone.
const LAVA = '#ff6a14', CRUST = '#5a3038', HEAT = '#ffc933';
const DROP = 0.09;                                  // the liquid stands this far below the declared height, so crests stay inside it
const WAVES = [[1.45, 0.75, 1.15, 0.042], [-0.7, 1.75, 0.85, 0.034]]; // [kx, kz, speed, height]: slow and heavy
const TURN = 0.42, POP = 3.4, BURST = 0.8;          // rock sway, seconds per bubble, the part of its life after which it bursts
const TILE = 8, FLOW = [0.085, 0.06];               // metres per repeat, drift in metres a second

const wrap = (a, n) => ((a % n) + n) % n;
const inks = (o) => { const L = o.lava || LAVA, K = o.crust || CRUST, H = o.heat || HEAT; return { key: L + K + H, lava: L, heat: H, amber: shadeOf('#ff9c1f', HEAT, H), rock: K, wall: shadeOf('#b0402f', CRUST, K) }; };

// ------------------------------------------------------------------ painting
// Each swirl is one brush stroke, fat in the middle and pointed at both ends: [x, y, first heading, how it bends, length, width], metres
const SWIRLS = [[0.4, 2.2, -0.9, [2.6, -2.6], 6.2, 0.72], [4, 5.4, 0.7, [-2.3, 2.6], 5.4, 0.66], [0.9, 5.7, 0.9, [-1.5, -0.7], 2.9, 0.46]];
const meltTex = (I) => paint('lava3melt' + I.key, 512, 512, TILE, (g, w, h) => {
  g.fillStyle = I.lava; g.fillRect(0, 0, w, h); g.fillStyle = I.heat; const k = w / TILE, N = 28;
  for (const [x0, y0, a0, [b0, b1], len, fat] of SWIRLS) { let x = x0, y = y0, a = a0; const L = [], R = [];
    for (let i = 0; i <= N; i++) { const t = i / N, r = fat / 2 * Math.sin(Math.PI * t ** 0.8) ** 0.8; L.push([x - Math.sin(a) * r, y + Math.cos(a) * r]); R.unshift([x + Math.sin(a) * r, y - Math.cos(a) * r]); a += mix(b0, b1, t) * 2 / N; x += Math.cos(a) * len / N; y += Math.sin(a) * len / N; }
    wrapDraw(g, w, h, () => { g.beginPath(); for (const [u, v] of [...L, ...R]) g.lineTo(u * k, v * k); g.fill(); }); }
});
// Painted light, seen from the camera: fn(x right, y up, z towards us) -> [r, g, b]
const lightTex = (key, fn) => paint(key, 64, 64, 0, (g, w, h) => { const im = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { let x = (i % w + 0.5) / w * 2 - 1, y = 1 - (Math.floor(i / w) + 0.5) / h * 2; const l = Math.max(1, Math.hypot(x, y) / 0.99); x /= l; y /= l; im.data.set([...fn(x, y, Math.sqrt(1 - x * x - y * y)), 255], i * 4); } g.putImageData(im, 0, 0); }, { repeat: false });
const flowLight = () => lightTex('lava3litA', (x, y) => { const f = clamp(0.93 + 0.1 * y - 0.12 * x); return [255, 255 * f ** 1.7, 255 * f ** 1.7]; });
const rockLight = () => lightTex('lava3litB', (x, y, z) => { const f = mix(0.66, 1, sstep(0.05, 0.95, -x * 0.42 + y * 0.8 + z * 0.42)); return [255 * f, 255 * f ** 1.15, 255 * f]; });
const bubbleLight = (I) => lightTex('lava3litC' + I.key, (x, y, z) => new THREE.Color(I.amber).convertLinearToSRGB().lerp(new THREE.Color(I.heat).convertLinearToSRGB(), sstep(0.36, 0.5, -x * 0.45 + y * 0.62 + z * 0.62)).toArray().map((c) => c * 255));
const MATS = new Map();
const mat = (key, make) => MATS.get(key) || MATS.set(key, make()).get(key);
// The game's shader patch dims what is lit at night and spares what glows, and it reads that glow from `totalEmissiveRadiance`, which
// matcap shaders do not have. Here the surface itself is the glow. Lives in the class, so every clone keeps it.
class GlowMaterial extends THREE.MeshMatcapMaterial { constructor(o) { super(o); this.self(); } copy(m) { super.copy(m); return this.self(); } self() { this.defines = { MATCAP: '', totalEmissiveRadiance: '(outgoingLight * 0.4)' }; return this; } }
const glow = (o) => { const m = new GlowMaterial({ vertexColors: true, ...o }); m.userData.rim = 0; return m; };

// ------------------------------------------------------------------ building
const ONE = [1, 1, 1];
class Buf { constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.count = 0; }
  v(p, n, u = [0, 0], c = ONE) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(...c); return this.count++; }
  flat(pts, cols) { // one flat face with corners of its own, going round anticlockwise
    const [a, b, c] = pts, e = b.map((x, i) => x - a[i]), f = c.map((x, i) => x - a[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, k = pts.map((p, i) => this.v(p, n.map((x) => x / l), [0, 0], Array.isArray(cols[0]) ? cols[i] : cols)); for (let i = 2; i < k.length; i++) this.i.push(k[0], k[i - 1], k[i]); }
  geo(morphs) { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('color', F(this.c, 3)); g.setIndex(this.i);
    if (morphs) { g.morphTargetsRelative = true; for (const [k, l] of Object.entries(morphs)) g.morphAttributes[k] = l.map((a) => F(a, 3)); } g.userData.worldUV = true; return g; } }

const cuts = (L) => { const e = L / 2, n = Math.max(1, Math.round((L - 0.44) / (L > 8 ? 1.25 : 0.6))); return [-e, ...Array.from({ length: n + 1 }, (_, i) => mix(-e + 0.22, e - 0.22, i / n)), e]; };
const calm = (w, d, x, z) => sstep(0.12, 0.85, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z))); // no swell at the edge: neighbouring pools meet level
// the swell at one spot: for each of the four weights, how high and how steep. sin(f - wt) = sin f cos wt - cos f sin wt
const swell = (x, z, at, k) => WAVES.flatMap(([kx, kz, , a]) => { const f = kx * (x + at[0]) + kz * (z + at[1]), s = Math.sin(f), c = Math.cos(f); return [[s, c], [-c, s]].map(([y, g]) => [y * a * k, kx * g * a * k, kz * g * a * k]); });

function surface([w, h, d], at) {
  const B = new Buf(), X = cuts(w), Z = cuts(d), n = X.length, M = { position: [[], [], [], []], normal: [[], [], [], []] };
  for (const z of Z) for (const x of X) { B.v([x, h - DROP, z], [0, 1, 0], [x + at[0], -(z + at[1])]); swell(x, z, at, calm(w, d, x, z)).forEach(([y, gx, gz], j) => { M.position[j].push(0, y, 0); M.normal[j].push(-gx, 0, -gz); }); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, e = c + 1; B.i.push(...((i + j) % 2 ? [a, c, b, b, c, e] : [a, c, e, a, e, b])); }
  return B.geo(M);
}

// Side k of the box: s along it, y, o outwards -> a point
const sides = (w, d) => [0, 1, 2, 3].map((k) => { const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k], D = (k % 2 ? w : d) / 2; return { L: k % 2 ? d : w, n: [s, c], p: (a, y, o) => [a * c + (D + o) * s, y, -a * s + (D + o) * c] }; });

// It swells outwards from the edge, below the level of the liquid, so a pool placed beside this one covers it and the two join without a line
function lip([w, h, d], at) {
  const B = new Buf(), S = h - DROP, round = 2 * (w + d), waves = Math.max(3, Math.round(round / 2.1)), rows = []; let s0 = 0;
  for (const { L, n: [nx, nz], p } of sides(w, d)) { const N = Math.max(4, Math.round(L / (L > 8 ? 0.62 : 0.42)));
    for (let i = 0; i < N; i++) { const a = -L / 2 + i / N * L, t = (s0 + a + L / 2) / round * TAU, T = Math.min(S - 0.1, 0.27 + 0.06 * Math.sin(t * waves) + 0.03 * Math.sin(t * (waves - 2) + 1)); let ox = nx, oz = nz; if (!i) { ox += -nz; oz += nx; } // corner: shared with the side before
      const [x, , z] = p(a, 0, 0), l = Math.hypot(ox, oz), q = (o, y, side, up, c) => B.v([x + ox * o, y, z + oz * o], [ox / l * side, up, oz / l * side], [x + at[0] + nx * (S - y), -(z + at[1] + nz * (S - y))], c);
      rows.push([q(-0.02, S - 0.003, 0, 1) /* starts just under the liquid, so no gap can show */, q(0.05, S - 0.035, 0.75, 0.65), q(0.06, S - T, 1, -0.25, [1, 0.88, 0.88]), q(-0.22, S - T + 0.02, 0.2, -1, [0.9, 0.5, 0.6])]); }
    s0 += L; }
  rows.forEach((r, i) => { const e = rows[(i + 1) % rows.length]; for (let j = 0; j < 3; j++) B.i.push(r[j], r[j + 1], e[j], e[j], r[j + 1], e[j + 1]); });
  return B.geo();
}

// Where rocks and bubbles sit: biggest first, spread out, never touching each other or the rim
function plan([w, , d], seed) {
  const R = rng(seed * 57 + 11), used = [], m = Math.min(w, d), area = w * d, step = area < 6 ? 0 : area < 20 ? 1 : area < 60 ? 2 : 3, floes = [], bubbles = [];
  const put = (list, r) => { const a = w / 2 - r - 0.3, b = d / 2 - r - 0.3; let best = 0.1, spot = null; if (a < 0 || b < 0) return; // of a few tries, the one with the most room round it
    for (let k = 0; k < 60; k++) { const x = (R() * 2 - 1) * a, z = (R() * 2 - 1) * b, room = Math.min(9, ...used.map(([u, v, q]) => Math.hypot(u - x, v - z) - q - r)); if (room > best) { best = room; spot = [x, z, r]; } }
    if (spot) { used.push(spot); list.push(spot); } };
  for (let i = 0; i < 5; i++) { if (i < [2, 3, 4, 5][step]) put(floes, Math.min(0.85, m * 0.14) * [1, 0.6, 0.8, 0.55, 0.9][i]); if (i < [2, 3, 4, 5][step]) put(bubbles, Math.min(0.6, m * 0.14) * [1, 0.65, 0.82][i % 3]); }
  return { floes, bubbles };
}

function crust([w, h, d], at, seed, floes, I) {
  const B = new Buf(), S = h - DROP, R = rng(seed * 29 + 7), ink = (c, k = 1) => new THREE.Color(c).multiplyScalar(k).toArray(), top = ink(I.wall), foot = ink(I.wall, 0.78), rock = ink(I.rock), CUT = 0.1, up = S - 0.12;
  // the wall: a few broad flat faces a side, and a flat cut down each corner
  const S4 = sides(w, d), sole = []; S4.forEach(({ L, p }, k) => { const e = L / 2 - CUT, n = Math.max(2, Math.round(L / 1.9)), X = Array.from({ length: n + 1 }, (_, i) => [mix(-e, e, (i + (i && i < n ? (R() - 0.5) * 0.4 : 0)) / n), i && i < n ? (i % 2 ? -Math.min(0.15, L * 0.035) : 0) : -0.02]), face = (a, b, c, f) => { sole.push(a); B.flat([a, b, c, f], [foot, foot, top, top]); };
    for (let i = 0; i < n; i++) { const [a, o] = X[i], [b, q] = X[i + 1]; face(p(a, 0, o), p(b, 0, q), p(b, up, q - 0.03), p(a, up, o - 0.03)); }
    const N = S4[(k + 1) % 4], b = -N.L / 2 + CUT; face(p(e, 0, -0.02), N.p(b, 0, -0.02), N.p(b, up, -0.05), p(e, up, -0.05)); });
  sole.forEach((a, i) => B.flat([[0, 0, 0], sole[(i + 1) % sole.length], a], foot)); // the underside ends exactly at the foot of the wall
  // the rocks: a flat top, one row of wide chipped faces, the rest under the lava
  const still = B.count, own = []; floes.forEach(([cx, cz, r], q) => { const n = 6, turn = R() * TAU, J = Array.from({ length: n }, () => [(R() - 0.5) * 0.5, 0.86 + R() * 0.2]), lean = R() * TAU, P = (i, k, y, tilt) => { const [a, l] = J[i % n], t = turn + (i % n + a) / n * TAU, x = Math.sin(t) * r * l * k, z = Math.cos(t) * r * l * k; return [cx + x, S + y + (x * Math.sin(lean) + z * Math.cos(lean)) * tilt, cz + z]; }, H = 0.05 + r * 0.26;
    B.flat(Array.from({ length: n }, (_, i) => P(i, 0.66, H, 0.16)), rock);
    for (let i = 0; i < n; i++) B.flat([P(i, 1, -0.16, 0), P(i + 1, 1, -0.16, 0), P(i + 1, 0.66, H, 0.16), P(i, 0.66, H, 0.16)], rock); own.push([B.count, cx, cz, q]); });
  // motion: each rock rides the waves as a stiff raft, and turns and drifts to and fro in its own time
  const zero = () => Array.from({ length: 6 }, () => new Array(B.count * 3).fill(0)), M = { position: zero(), normal: zero() }, put = (t, i, p, n) => { for (let j = 0; j < 3; j++) { M.position[t][i * 3 + j] = p[j]; M.normal[t][i * 3 + j] = n[j]; } }; let i = still;
  for (const [end, cx, cz, q] of own) { const ph = q * 2.4, yaw = 0.3, W = swell(cx, cz, at, calm(w, d, cx, cz)); for (; i < end; i++) { const x = B.p[i * 3] - cx, y = B.p[i * 3 + 1] - S, z = B.p[i * 3 + 2] - cz, nx = B.n[i * 3], ny = B.n[i * 3 + 1], nz = B.n[i * 3 + 2];
    W.forEach(([v, gx, gz], t) => put(t, i, [-gx * y, v + gx * x + gz * z, -gz * y], [-gx * ny, gx * nx + gz * nz, -gz * ny]));
    put(4, i, [(yaw * z + 0.06) * Math.sin(ph), 0, -yaw * x * Math.sin(ph) + 0.05 * Math.cos(ph)], [yaw * nz * Math.sin(ph), 0, -yaw * nx * Math.sin(ph)]); put(5, i, [(yaw * z + 0.06) * Math.cos(ph), 0, -yaw * x * Math.cos(ph) - 0.05 * Math.sin(ph)], [yaw * nz * Math.cos(ph), 0, -yaw * nx * Math.cos(ph)]); } }
  return B.geo(M);
}

function bubbles([, h], list) { // at rest everything is folded into a point under the surface; three weights each: dome, burst up, burst out
  const B = new Buf(), REST = h - DROP - 0.12, ws = 10, hs = 4, T = [], O = [0, 0, 0];
  list.forEach(([x, z, r], i) => { const ringOf = (fn) => Array.from({ length: ws }, (_, b) => { const s = Math.sin(b / ws * TAU), c = Math.cos(b / ws * TAU), [side, up, ...to] = fn(b); const k = B.v([x, REST, z], [s * side, up, c * side]); T.push([k, i, to.map(([q, y], j) => (q ? [s * q * r, y * r + (j < 2 ? 0.12 : 0), c * q * r] : O))]); return k; });
    const join = (a, b) => { for (let k = 0; k < ws; k++) { const n = (k + 1) % ws; B.i.push(a[k], a[n], b[k], a[n], b[n], b[k]); } }, no = [0, 0];
    const dome = Array.from({ length: hs }, (_, a) => { const e = a / hs * TAU / 4; return ringOf(() => [Math.cos(e), Math.sin(e), [Math.cos(e), a ? Math.sin(e) : -0.12 / r], no, no]); }), tip = B.v([x, REST, z], [0, 1, 0]); T.push([tip, i, [[0, r + 0.12, 0], O, O]]);
    dome.forEach((a, k) => { if (k < hs - 1) join(a, dome[k + 1]); else for (let b = 0; b < ws; b++) B.i.push(a[b], a[(b + 1) % ws], tip); });
    // the torn ring, a low crown that spreads
    const crown = [[0.98, 0, 1.2, 0, 0.6, 0.8], [1.12, 0.45, 1.36, 0.1, 0, 1], [1.24, 0, 1.52, 0, 0.7, 0.7]].map(([q1, y1, q2, y2, side, up], a) => ringOf(() => [a ? side : -side, up, no, [q1, y1], [q2, y2]])); join(crown[1], crown[0]); join(crown[2], crown[1]); });
  const M = Array.from({ length: list.length * 3 }, () => new Array(B.count * 3).fill(0)); for (const [k, i, l] of T) l.forEach((o, j) => o.forEach((x, q) => { M[i * 3 + j][k * 3 + q] = x; }));
  return B.geo({ position: M });
}
// Life of bubble i at time t: k 0..1. It bursts at k = BURST.
export const bubbleAt = (i, t) => wrap(t / POP + i * 0.382 + 0.1, 1);
const sizeOf = (o) => Array.isArray(o.size) ? o.size : [4, 0.9, 4];
// Where the bubbles are, for the game's burst effect: [[x, y, z, radius], ...] in the piece's own space
export const bubbleSpots = (o = {}) => plan(sizeOf(o), o.seed || 2).bubbles.map(([x, z, r]) => [x, sizeOf(o)[1] - DROP, z, r]);

export default {
  id: 'lava', label: 'Lava Pool', family: 'Hazards', size: [4, 0.9, 4],
  build(opts = {}) {
    const size = sizeOf(opts), [w, , d] = size, seed = opts.seed || 2, at = opts.at ? [opts.at[0], opts.at[1]] : [w / 2, d / 2], I = inks(opts.colours || {}), P = plan(size, seed), root = new Model().done({ ao: 0 }), bounds = new THREE.Box3(new THREE.Vector3(-w / 2 - 0.07, 0, -d / 2 - 0.07), new THREE.Vector3(w / 2 + 0.07, size[1] + 0.35, d / 2 + 0.07)); // room for rocks and bubbles; the sum of all morphs would be far too large
    const add = (name, g, m, cast) => { const e = new THREE.Mesh(g, m); e.name = name; e.castShadow = !!cast; g.boundingBox = bounds.clone(); g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere()); root.add(e); }, melt = mat('melt' + I.key, () => glow({ map: meltTex(I), matcap: flowLight() }));
    add('melt', surface(size, at), melt);
    add('lip', lip(size, at), melt);
    add('crust', crust(size, at, seed, P.floes, I), mat('crust', () => glow({ matcap: rockLight() })), true);
    if (P.bubbles.length) add('bubbles', bubbles(size, P.bubbles), mat('bubble' + I.key, () => glow({ matcap: bubbleLight(I) })));
    return root;
  },
  animate(group, t) {
    group.traverse((o) => { const f = o.morphTargetInfluences, map = o.material?.map; if (map && (o.name === 'melt' || o.name === 'lip')) map.offset.set(wrap(FLOW[0] * t * map.repeat.x, 1), wrap(FLOW[1] * t * map.repeat.y, 1)); if (!f) return;
      if (o.name === 'bubbles') { for (let i = 0; i * 3 < f.length; i++) { const k = bubbleAt(i, t), s = (k - BURST) / (1 - BURST), up = sstep(0, 0.62, k);
        const wob = Math.sin(k * 46) * 0.05 * up; f[i * 3] = k < BURST ? up * (1 + wob) + 0.22 * sstep(0.68, BURST, k) : 0; /* the ring sinks as it widens */ const x = clamp(s * 1.25), on = s > 0 && s < 0.98; f[i * 3 + 1] = on ? (1 - x) * Math.min(1, 0.6 + x * 4) : 0; f[i * 3 + 2] = on ? x : 0; } return; }
      WAVES.forEach(([, , s], i) => { f[i * 2] = Math.cos(s * t); f[i * 2 + 1] = Math.sin(s * t); }); if (f.length > 4) { f[4] = Math.cos(TURN * t); f[5] = Math.sin(TURN * t); } });
  },
  palette: [
    { key: 'lava', label: 'Lava', design: LAVA, shades: [] },
    { key: 'heat', label: 'Swirls and bubbles', design: HEAT, shades: ['#ff9c1f'] },
    { key: 'crust', label: 'Rock', design: CRUST, shades: ['#b0402f'] },
  ],
  variants: [
    { label: 'Normal, 4 x 4', opts: {} }, { label: 'Small, 2 x 2', opts: { size: [2, 0.6, 2] } }, { label: 'Long channel, 3 x 16', opts: { size: [3, 0.9, 16] } },
    { label: 'Lake, 12 x 12', opts: { size: [12, 0.9, 12] } }, { label: 'Deep, 4 x 2.5 x 4', opts: { size: [4, 2.5, 4] } },
  ],
  hitbox: (o = {}) => { const [w, h, d] = sizeOf(o); return [{ type: 'box', size: [w, h - 0.05, d], pos: [0, 0, 0], sensor: true, hurts: true, note: 'not solid: you sink in, it burns and hops you out. The floating rocks are part of the lava and burn too' }]; },
  blurb: 'A calm pool of thick orange lava in a plain red rock basin, with yellow swirls, a few dark rocks and fat bubbles. The floating rocks and yellow bubbles of the old lava came back, and it still burns.',
  notes: 'Flat orange lava with a few broad yellow swirls that drift slowly. It rolls over the edge in a thick lip with a soft wavy hem. A few dark rocks ride a slow swell, and fat yellow bubbles swell and burst into a ring. Touching any of it burns, the rocks too. The swirls keep their size, so a pool can be any size, and pools placed side by side join without a line.',
};
