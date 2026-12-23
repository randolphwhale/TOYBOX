// Wallpapers and floors for rooms and houses, drawn flat in code: one calm ground colour and one simple, broad pattern. Same 60 ids and names as src/kits/home/finishes.js.
// Rules: no shading, no fine lines (nothing under 3 px = 2.3 cm), few tones, all close together, so that furniture and Pip stay in front.
// finish(id) -> cached material, 256 px to a 2 x 2 m repeat (walls: u along, v up from the floor; floors: u = x, v = -z, from the middle of the room), so it never stretches.
// Four use a bigger tile, so that one figure stands in the right place: Skyline Print (2 x 4 m), Court Floor and Sawdust Ring (8 x 8 m), Snowy Rug Boards (12 x 8 m).
// finishInfo(id) -> { id, name, base, curtain }: base = the main colour, curtain = a cloth colour that suits a wallpaper (the room uses it for the door mat).
import { M, paint, rng, TAU } from '../worldkit.js';
const S = 256;
// ------------------------------------------------------------------ colour: plain sRGB mixing. Darker leans to plum, lighter leans to cream
const hx = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255], css = (c) => `rgb(${hx(c)})`;
const mx = (a, b, t) => { const p = hx(a), q = hx(b); return p.reduce((s, v, i) => s * 256 + Math.round(v + (q[i] - v) * t), 0); };
const dk = (c, t) => { const [r, g, b] = hx(c); return mx(c, Math.round(r * 0.48) << 16 | Math.round(g * 0.29) << 8 | Math.round(b * 0.36), t); }, lt = (c, t) => mx(c, 0xfff8e4, t);
// ------------------------------------------------------------------ flat shapes. at() repeats a drawing over the edges of the tile
const at = (g, x, y, r, fn, rot = 0) => { for (const X of [x - S, x, x + S]) for (const Y of [y - S, y, y + S]) if (X + r > 0 && X - r < S && Y + r > 0 && Y - r < S) { g.save(); g.translate(X, Y); g.rotate(rot); fn(g); g.restore(); } };
const fill = (g, c, w = S, h = S) => { g.fillStyle = css(c); g.fillRect(0, 0, w, h); };
const rect = (g, x, y, w, h, c, r = 0) => { g.fillStyle = css(c); g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const tile = (g, x, y, w, h, c, r = 0) => { for (const X of [x - S, x, x + S]) for (const Y of [y - S, y, y + S]) if (X + w > 0 && X < S && Y + h > 0 && Y < S) rect(g, X, Y, w, h, c, r); };
const dot = (g, x, y, r, c, ry = r, rot = 0) => { g.fillStyle = css(c); g.beginPath(); g.ellipse(x, y, r, ry, rot, 0, TAU); g.fill(); };
const trace = (g, d) => { g.beginPath(); d.forEach((p, i) => (i ? (p.length === 2 ? g.lineTo(...p) : g.quadraticCurveTo(...p)) : g.moveTo(...p))); };
const poly = (g, d, c) => { trace(g, d); g.closePath(); g.fillStyle = css(c); g.fill(); };
const line = (g, d, w, c, cap = 'round') => { trace(g, d); g.strokeStyle = css(c); g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(); };
const ringOf = (g, x, y, r, w, c) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = css(c); g.lineWidth = w; g.stroke(); };
const leaf = (g, l, w, c) => poly(g, [[-l / 2, 0], [0, -w, l / 2, 0], [0, w, -l / 2, 0]], c);
const cloud = (g, w, c) => { for (const [x, y, r] of [[-0.27, -0.02, 0.15], [-0.03, -0.12, 0.22], [0.25, -0.03, 0.16]]) dot(g, x * w, y * w, r * w, c); rect(g, -0.42 * w, -0.07 * w, 0.83 * w, 0.2 * w, c, 0.1 * w); };
const star = (g, r, c) => poly(g, Array.from({ length: 10 }, (_, i) => { const a = i * TAU / 10 - TAU / 4, q = i % 2 ? r * 0.5 : r; return [Math.cos(a) * q, Math.sin(a) * q]; }), c);
// ------------------------------------------------------------------ boards and blocks
const near = (c, k = 1) => [c, dk(c, 0.07 * k), lt(c, 0.12 * k)];
// broad 2 m boards, each one flat tone with one or two long, broad, faint strokes of grain. up = they run along y
function planks(g, tones, { n = 6, up = true, seed = 3, seam = 0.3, gap = 3, grain = 0.06 } = {}) {
  const q = rng(seed), t = S / n, D = dk(tones[0], seam), b = (a, v, L, w, col) => (up ? tile(g, v, a, w, L, col) : tile(g, a, v, L, w, col));
  for (let i = 0; i < n; i++) { const off = Math.round((i * 0.382 + 0.1) % 1 * S), c = tones[i * 2 % tones.length]; b(0, i * t, S, t, c);
    for (const [v, a] of [[0.32, 0.3], [0.64, 0.7]].slice(i % 2)) { const m = off + S * (a + (q() - 0.5) * 0.12), V = (i + v) * t; at(g, ...(up ? [V, m % S] : [m % S, V]), 80, (g) => leaf(g, 150, 6, dk(c, grain)), up ? TAU / 4 : 0); }
    b(0, (i + 1) * t - gap, S, gap, D); b(off, i * t, gap, t, D); }
}
// courses of flat blocks in running bond
const courses = (g, tones, joint, { rows, cols, gap = 4, r = 2, shift = 0.5 }) => { fill(g, joint); const w = S / cols, h = S / rows; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) tile(g, (i + (j % 2) * shift) * w + gap / 2, j * h + gap / 2, w - gap, h - gap, tones[(i * 2 + j * 3 + (j >> 1)) % tones.length], r); };
// slabs of several sizes packed on an 8 x 8 grid: [x, y, w, h]
const PACK = [[0, 0, 3, 3], [3, 0, 2, 2], [5, 0, 3, 2], [3, 2, 3, 3], [6, 2, 2, 3], [0, 3, 3, 2], [0, 5, 2, 3], [2, 5, 3, 3], [5, 5, 3, 3]];
const slabs = (g, tones, joint, gap, r, turn) => { fill(g, joint); const u = S / 8; PACK.forEach(([x, y, w, h], i) => { const b = [x * u + gap / 2, y * u + gap / 2, w * u - gap, h * u - gap]; tile(g, ...(turn ? [b[1], b[0], b[3], b[2]] : b), tones[i * 2 % tones.length], r); }); };
// places on the tile: a grid of n x n, or the same with a half drop
const half = (n, fn) => { const p = S / n; for (let j = 0; j < 2 * n; j++) for (let i = 0; i < n; i++) fn((i + (j % 2) / 2) * p + p / 4, j * p / 2 + p / 4, i, j); };
const grid = (n, fn) => { const p = S / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) fn((i + 0.5) * p, (j + 0.5) * p, i, j); };
const BIG = { skyline: [256, 512, 2, 4], court: [1024, 1024, 8, 8], snowrug: [1536, 1024, 12, 8], ring: [1024, 1024, 8, 8] }; // [pixels, metres]
const tiled = (g, X, Y, fn) => { const c = document.createElement('canvas'); c.width = c.height = S; fn(c.getContext('2d')); for (let x = 0; x < X; x += S) for (let y = 0; y < Y; y += S) g.drawImage(c, x, y); };
const middle = (g, X, Y, fn) => { for (const x of [0, X]) for (const y of [0, Y]) { g.save(); g.translate(x, y); fn(g); g.restore(); } }; // the tile's corners meet in the middle of the room
// ------------------------------------------------------------------ the painters
const P = {
  plain: (g, [c]) => { fill(g, c); for (let i = 0; i < 4; i++) rect(g, i * 64, 0, 32, S, lt(c, 0.09)); },
  candy: (g, [c, a]) => { fill(g, c); for (let i = 0; i < 6; i++) rect(g, i * S / 6, 0, S / 12, S, a); },
  gingham: (g, [c, a]) => { fill(g, c); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (i % 2 || j % 2) rect(g, i * 32, j * 32, 32, 32, i % 2 && j % 2 ? a : mx(c, a, 0.5)); },
  polka: (g, [c, a]) => { fill(g, c); half(3, (x, y) => at(g, x, y, 12, (g) => dot(g, 0, 0, 9, a))); },
  brick: (g, [c, m]) => courses(g, near(c), m, { rows: 8, cols: 4, gap: 4 }),
  castle: (g, [c, m]) => courses(g, near(c, 1.3), m, { rows: 4, cols: 2, gap: 5, r: 5 }),
  stone: (g, [c, m]) => slabs(g, near(c, 1.4), m, 6, 12),
  timber: (g, [c, w]) => { fill(g, c); const y = 200; for (const x of [0, 128, 256]) for (const d of [-1, 1]) for (const v of [y - S, y]) poly(g, [[x, v + 80], [x + d * 58, v], [x + d * 40, v], [x, v + 55]], w); rect(g, 0, y - 9, S, 18, w); for (const x of [0, 128]) tile(g, x - 9, 0, 18, S, w); }, // the rail falls at 2.4 m, over the windows
  tiles: (g, [c, m, a]) => { fill(g, m); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) tile(g, i * 32 + 1.5, j * 32 + 1.5, 29, 29, (i + j * 2) % 8 === 0 || (i + j * 2) % 8 === 4 ? a : c, 2); },
  daisies: (g, [c, w, e]) => { fill(g, c); half(2, (x, y, i, j) => at(g, x, (y + 224) % S, 20, (g) => { for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); dot(g, 9.5, 0, 6.2, w, 4.2); } dot(g, 0, 0, 5, e); }, j * 0.3)); }, // no flower is cut by the rail or the top of a 3 m wall
  hull: (g, [c, m]) => { fill(g, m); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i * 128 + j * 64, y = j * 128; tile(g, x + 2, y + 2, 124, 124, i ? c : lt(c, 0.16), 9); for (const X of [13, 115]) for (const Y of [13, 115]) at(g, x + X, y + Y, 6, (g) => dot(g, 0, 0, 3.5, m)); } },
  shiplap: (g, [c]) => planks(g, near(c), { n: 6, up: false, seed: 6 }),
  pipes: (g, [c, p, v]) => { fill(g, c); for (const [x, w, k, ys] of [[70, 24, p, [40, 168]], [112, 14, v, [104, 232]]]) { rect(g, x - w / 2, 0, w, S, k); rect(g, x - w * 0.24, 0, w * 0.26, S, lt(k, 0.28)); for (const y of ys) rect(g, x - w / 2 - 4, y - 7, w + 8, 14, dk(k, 0.12), 3); } },
  damask: (g, [c, a]) => { fill(g, c); half(2, (x, y) => at(g, x, y, 60, (g) => { for (const s of [-1, 1]) { g.save(); g.scale(s, 1); poly(g, [[0, 26], [26, 22, 28, -8], [30, -22, 16, -22], [22, 4, 0, 14]], a); g.restore(); } poly(g, [[0, -38], [17, -14, 0, 8], [-17, -14, 0, -38]], a); poly(g, [[0, 24], [9, 34, 0, 44], [-9, 34, 0, 24]], a); })); },
  bamboo: (g, [c]) => { for (let i = 0; i < 8; i++) { const x = i * 32, t = [c, lt(c, 0.16), dk(c, 0.06)][i * 2 % 3]; rect(g, x, 0, 32, S, t); rect(g, x + 28.5, 0, 3.5, S, dk(c, 0.36)); for (const y of [(i * 0.382 % 1) * 128, (i * 0.382 % 1) * 128 + 128]) tile(g, x, y, 28.5, 5, dk(t, 0.26)); } },
  neonwall: (g, [c, a, b]) => { fill(g, c); for (const p of [64, 192]) { rect(g, p - 3, 0, 6, S, a); rect(g, 0, p - 3, S, 6, a); } grid(2, (x, y) => dot(g, x, y, 9, b)); },
  lockers: (g, [c, y]) => { for (let i = 0; i < 4; i++) { const x = i * 64, t = i % 2 ? c : lt(c, 0.1), D = dk(c, 0.42); rect(g, x, 0, 64, S, t); rect(g, x, 84, 64, 20, y); rect(g, x, 0, 4, S, D); for (let k = 0; k < 3; k++) rect(g, x + 18, 24 + k * 13, 32, 5, D, 2); rect(g, x + 48, 122, 7, 26, lt(c, 0.7), 3); } rect(g, 0, 246, S, 4, dk(c, 0.42)); },
  biscuits: (g, [c, b]) => { fill(g, c); const p = S / 3, h = 37; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = (i + 0.5) * p, y = (j + 0.5) * p; rect(g, x - h, y - h, 2 * h, 2 * h, (i + j) % 3 ? b : lt(b, 0.12), 15); for (const X of [-15, 15]) for (const Y of [-15, 15]) dot(g, x + X, y + Y, 4.5, dk(b, 0.2)); } },
  logs: (g, [c, m]) => { const h = S / 6; for (let i = 0; i < 6; i++) { const t = near(c)[i * 2 % 3]; rect(g, 0, i * h, S, h, t); rect(g, 0, (i + 1) * h - 13, S, 10, dk(t, 0.2)); rect(g, 0, (i + 1) * h - 5, S, 5, m); at(g, (i * 0.382 % 1) * S, (i + 0.38) * h, 60, (g) => leaf(g, 100, 5, dk(t, 0.12))); } },
  shoji: (g, [c, w]) => { fill(g, c); for (let k = 0; k < 4; k++) { tile(g, 0, k * 64 + 24, S, 5, w); tile(g, k * 64 - 2.5, 0, 5, S, w); } for (const x of [0, 128]) tile(g, x - 7, 0, 14, S, w); },
  glyphs: (g, [c, d]) => { courses(g, near(c, 0.7), dk(c, 0.3), { rows: 4, cols: 2, gap: 4, r: 4 }); // a carved sign on every other stone
    const G = [(g) => { ringOf(g, 0, -4, 10, 5, d); line(g, [[-17, 15], [17, 15]], 5, d); }, (g) => { for (const y of [-8, 8]) line(g, [[-20, y + 4], [-10, y - 5], [0, y + 4], [10, y - 5], [20, y + 4]], 5, d); }, (g) => { line(g, [[-20, 0], [0, -20, 20, 0], [0, 20, -20, 0]], 5, d); dot(g, 0, 0, 5, d); }, (g) => { line(g, [[-14, 16], [0, -14], [14, 16], [-14, 16]], 5, d); }];
    [[64, 32], [0, 96], [192, 160], [128, 224]].forEach(([x, y], i) => at(g, x, y, 26, G[i])); },
  skyline: (g, [c, b, y], X, Y) => { fill(g, c, X, Y); const B = Y - 88, W = [44, 38, 50, 36, 48, 40], H = [62, 92, 48, 78, 104, 56]; let x = 0; // one flat street standing on the room's rail, sky above and below
    W.forEach((w, i) => { const t = i % 2 ? b : mx(b, c, 0.4), h = H[i]; if (i % 3 === 2) poly(g, [[x, B - h + 0.5], [x + w / 2, B - h - 18], [x + w, B - h + 0.5]], t); rect(g, x, B - h, w, h, t); for (let k = 0; k < 2; k++) for (let j = 0; j < h / 24 - 1.4; j++) if ((i + j * 2 + k) % 3) rect(g, x + w * (k ? 0.58 : 0.2), B - h + 12 + j * 24, 8, 10, y); x += w; }); rect(g, 0, B, X, 4, b); },
  bigtop: (g, [c, a, b]) => { fill(g, c); for (const x of [0, 128]) { rect(g, x, 0, 64, S, a); tile(g, x - 3, 0, 6, S, b); tile(g, x + 61, 0, 6, S, b); } },
  clouds: (g, [c, w]) => { fill(g, c); for (const [x, y, k] of [[60, 58, 84], [188, 122, 66], [62, 188, 62], [196, 242, 80]]) at(g, x, y, 60, (g) => cloud(g, k, w)); },
  stars: (g, [c, y]) => { fill(g, c); for (const [x, v, r] of [[34, 40, 11], [112, 92, 8], [56, 158, 8], [226, 132, 11], [138, 190, 11], [212, 226, 8], [18, 232, 8]]) at(g, x, v, 12, (g) => star(g, r, y), x * 0.3); for (const [x, v] of [[150, 40], [20, 104], [170, 118], [96, 224]]) dot(g, x, v, 2.8, mx(y, c, 0.3)); // and one plain moon
    dot(g, 208, 56, 19, y); dot(g, 217, 49, 17, c); },
  // -------------------------------- floors
  planks: (g, [c]) => planks(g, near(c, 0.75)),
  meadow: (g, [c, a]) => { planks(g, [c, mx(c, a, 0.3), mx(c, a, 0.15)], { seed: 5, grain: 0.06, seam: 0.22 }); for (const [x, y, r] of [[64, 62, 0], [192, 30, 2], [150, 170, 1], [22, 206, 4]]) at(g, x, y, 24, (g) => { line(g, [[0, 0], [2, 9, -4, 18]], 3.5, a); for (let i = 0; i < 3; i++) { g.rotate(TAU / 3); dot(g, 0, -8, 7, a); } }, r); },
  deck: (g, [c]) => planks(g, near(c), { n: 6, seed: 11, seam: 0.62, gap: 5 }),
  haunted: (g, [c]) => { planks(g, [c, dk(c, 0.14), mx(c, 0x4a6a9a, 0.2)], { seed: 9, seam: 0.55, gap: 4, grain: 0.18 }); for (const [x, y] of [[64, 88], [192, 214], [149, 20]]) at(g, x, y, 24, (g) => { dot(g, 0, 0, 10, dk(c, 0.3), 19); dot(g, 0, 0, 4, dk(c, 0.62), 10); }); }, // knots like long eyes
  carpet: (g, [c, how, a]) => { fill(g, c);
    if (how === 'trellis') { for (let k = -4; k < 8; k++) for (const s of [-1, 1]) line(g, [[k * 64, s > 0 ? -8 : S + 8].map((v, i) => (i ? v : v - 8)), [k * 64 + S + 8, s > 0 ? S + 8 : -8]], 5, a, 'butt'); }
    if (how === 'scallop') for (let j = 0; j < 9; j++) for (let i = -1; i < 5; i++) { const x = i * 64 + (j % 2) * 32, y = j * 32; dot(g, x + 0, y + 0, 32, a); dot(g, x, y + 4, 31, j % 2 ? c : lt(c, 0.06)); }
    if (how === 'moss') { const q = rng(5); half(2, (x, y) => at(g, x + (q() - 0.5) * 30, y + (q() - 0.5) * 20, 60, (g) => { for (const [X, Y, r] of [[-15, 3, 17], [2, -8, 20], [18, 4, 15], [0, 10, 15]]) dot(g, X, Y, r, a); }, q() * 6)); } // soft round cushions
    if (how === 'blocks') for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) rect(g, i * 64, j * 64, 64, 64, a);
    if (how === 'clouds') for (const [x, y, k] of [[64, 74, 84], [192, 200, 84]]) at(g, x, y, 60, (g) => cloud(g, k, a)); },
  checker: (g, [c, a]) => { fill(g, c); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) rect(g, i * 64, j * 64, 64, 64, a); },
  cotto: (g, [c, m]) => courses(g, near(c), m, { rows: 4, cols: 4, gap: 5, r: 5, shift: 0 }),
  flags: (g, [c, m]) => slabs(g, near(c, 1.2), m, 6, 12, true),
  hall: (g, [c, m, a]) => { fill(g, m); const k = 128 / 126; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) [[0, 0, 84, 42], [84, 0, 42, 84], [42, 84, 84, 42], [0, 42, 42, 84], [42, 42, 42, 42]].forEach(([x, y, w, h], n) => rect(g, i * 128 + x * k + 2, j * 128 + y * k + 2, w * k - 4, h * k - 4, w === h ? a : near(c, 1.2)[(n + i + j) % 3], 4)); },
  basket: (g, [c, d]) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const x = i * 64, y = j * 64; if ((i + j) % 2) { rect(g, x + k * 32, y, 32, 64, c); rect(g, x + k * 32 + 28, y, 4, 64, d); } else { rect(g, x, y + k * 32, 64, 32, dk(c, 0.07)); rect(g, x, y + k * 32 + 28, 64, 4, d); } } },
  lawn: (g, [c, d]) => { fill(g, c); const q = rng(8); half(3, (x, y) => at(g, x + (q() - 0.5) * 26, y + (q() - 0.5) * 18, 28, (g) => { for (const [r, l] of [[-0.6, 19], [0, 26], [0.6, 19]]) { g.save(); g.rotate(r); poly(g, [[-4.5, 0], [-3.5, -l * 0.6, 0, -l], [3.5, -l * 0.6, 4.5, 0]], d); g.restore(); } })); },
  sand: (g, [c, d]) => { fill(g, c); for (let j = 0; j < 4; j++) { const p = [], ph = j * 1.7; for (let x = -8; x <= S + 8; x += 8) p.push([x, j * 64 + 32 + Math.sin(x / S * TAU * (1 + j % 2) + ph) * 9]); line(g, p, 7, d); } },
  ring: (g, [c, d], X, Y) => { fill(g, c, X, Y); const q = rng(5); for (let i = 0; i < 190; i++) { const x = 12 + q() * (X - 24), y = 12 + q() * (Y - 24); g.save(); g.translate(x, y); g.rotate(q() * 3); rect(g, -6, -2.5, 12, 5, d, 2); g.restore(); } middle(g, X, Y, (g) => ringOf(g, 0, 0, 2.2 * X / 8, 0.34 * X / 8, d)); }, // one wide circus ring raked in the middle of the room
  plate: (g, [c, m]) => { fill(g, m); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i * 128, y = j * 128; rect(g, x + 2, y + 2, 124, 124, (i + j) % 2 ? c : lt(c, 0.1), 6); for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { g.save(); g.translate(x + 16 + a * 32, y + 16 + b * 32); g.rotate((a + b) % 2 ? 0.8 : -0.8); rect(g, -8, -2.5, 16, 5, dk(c, 0.17), 2.5); g.restore(); } } },
  herring: (g, [c, d]) => { const w = S / 6 / Math.SQRT2, l = w * 3, T = near(c), one = (x, y, W, H, t) => { rect(g, x - 0.4, y - 0.4, W + 0.8, H + 0.8, d); rect(g, x + 1.5, y + 1.5, W - 3, H - 3, t); }; g.save(); g.rotate(TAU / 8); for (let i = -10; i < 16; i++) for (let j = -4; j < 5; j++) { const x = i * w + j * l, y = i * w - j * l, k = (i % 3 + 3) % 3; one(x, y, l, w, T[k]); one(x, y + w, w, l, T[(k + 1) % 3]); } g.restore(); }, // closes after 2 m both ways
  litter: (g, [c, a, b]) => { fill(g, c); const T = [a, dk(c, 0.12), b, lt(c, 0.16)]; [[34, 40], [112, 24], [196, 58], [76, 106], [152, 122], [236, 140], [26, 186], [104, 202], [184, 214]].forEach(([x, y], i) => at(g, x, y, 24, (g) => leaf(g, 46, 18, T[i % 4]), i * 2.4)); },
  lights: (g, [c, a, b, e]) => { fill(g, c); const T = [a, e, b, e]; grid(4, (x, y, i, j) => rect(g, x - 28, y - 28, 56, 56, T[(i + j * 2 + (j >> 1)) % 4], 6)); },
  court: (g, [c, w, a], X, Y) => { tiled(g, X, Y, (g) => planks(g, near(c, 0.5), { seed: 4, seam: 0.1, grain: 0.03 })); const M = X / 8, line = (fn, inside) => { g.beginPath(); fn(); if (inside) { g.fillStyle = css(a); g.fill(); } g.strokeStyle = css(w); g.lineWidth = 0.08 * M; g.stroke(); }; // centre circle and line in the middle of the room, a key against each side wall
    middle(g, X, Y, (g) => { line(() => { g.moveTo(0, -2.55 * M); g.lineTo(0, 2.55 * M); }); line(() => g.arc(0, 0, 0.95 * M, 0, TAU), true); });
    for (const y of [2.55 * M, Y - 2.55 * M]) line(() => { g.moveTo(0, y); g.lineTo(X, y); }); for (const y of [0, Y]) for (const s of [-1, 1]) { const e = X / 2 + s * 0.42 * M, k = X / 2 + s * 1.75 * M; line(() => g.rect(Math.min(e, k), y - 0.8 * M, Math.abs(k - e), 1.6 * M), true); line(() => { g.moveTo(e, y - 2.55 * M); g.lineTo(e, y + 2.55 * M); }); } },
  ginger: (g, [c, w]) => { fill(g, w); grid(4, (x, y, i, j) => { const o = (i + j) % 2; rect(g, x - 29, y - 29, 58, 58, o ? c : lt(c, 0.08), 10); if (o) for (let k = 0; k < 4; k++) dot(g, x + [0, 12, 0, -12][k], y + [-12, 0, 12, 0][k], 5, w); }); },
  snowrug: (g, [c, w, a], X, Y) => { tiled(g, X, Y, (g) => planks(g, near(c), { seed: 7 })); const M = X / 12; // one plain bordered rug, 3.4 x 2.4 m, in the middle of the room
    middle(g, X, Y, (g) => { rect(g, -1.7 * M, -1.2 * M, 3.4 * M, 2.4 * M, a, 0.08 * M); rect(g, -1.52 * M, -1.02 * M, 3.04 * M, 2.04 * M, w, 0.04 * M); const b = mx(w, 0x7fa8d8, 0.6); for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); line(g, [[0, 0], [0, -0.74 * M]], 0.1 * M, b); line(g, [[-0.22 * M, -0.68 * M], [0, -0.44 * M], [0.22 * M, -0.68 * M]], 0.1 * M, b); } }); },
  tatami: (g, [c, b]) => { for (const [x, y, w, h, t] of [[0, 0, 128, S, c], [128, 0, 128, 128, lt(c, 0.12)], [128, 128, 128, 128, dk(c, 0.05)]]) { rect(g, x, y, w, h, t); if (h > w) { rect(g, x, y, 9, h, b); rect(g, x + w - 9, y, 9, h, b); } else { rect(g, x, y, w, 9, b); rect(g, x, y + h - 9, w, 9, b); } } },
  mosaic: (g, [c, b, y]) => { fill(g, dk(c, 0.13)); grid(4, (X, Y) => rect(g, X - 30, Y - 30, 60, 60, c, 3)); dot(g, 128, 128, 88, b); dot(g, 128, 128, 77, lt(c, 0.25)); for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i / 12 * TAU); poly(g, [[33, -8], [66, 0], [33, 8]], y); g.restore(); } dot(g, 128, 128, 27, y); },
  roads: (g, [c, w, a]) => { fill(g, a); rect(g, 104, 0, 48, S, c); rect(g, 0, 104, S, 48, c); for (const p of [8, 56, 176, 224]) { rect(g, 125, p, 6, 24, w); rect(g, p, 125, 24, 6, w); } for (const [x, y, t] of [[54, 46, 0xe49478], [206, 206, 0x86a8d8]]) { rect(g, x - 20, y - 18, 40, 18, t); rect(g, x - 20, y, 40, 18, dk(t, 0.18)); } for (const [x, y, r] of [[196, 40, 13], [224, 66, 10], [40, 200, 13], [70, 226, 10]]) dot(g, x, y, r, dk(a, 0.25)); },
};
// ------------------------------------------------------------------ [id, name, painter, colours, cloth that suits it]
const LIST = [
  ['wall_cream', 'Cream Plain', 'plain', [0xfaeac4], 0xd9584f], ['wall_mint', 'Mint Plain', 'plain', [0xb4dfc4], 0xf2806c], ['wall_sky', 'Sky Plain', 'plain', [0xadd4ec], 0xf0b840],
  ['wall_blush', 'Blush Plain', 'plain', [0xf2c2c0], 0x7d6cc0], ['wall_lemon', 'Lemon Plain', 'plain', [0xf6de88], 0x4a8fd0], ['wall_slate', 'Slate Plain', 'plain', [0x8a9ab6], 0xf0b648],
  ['wall_stripe', 'Candy Stripe', 'candy', [0xfbeedc, 0xf5bfc0], 0xd84a60], ['wall_gingham', 'Gingham', 'gingham', [0xf2f3ee, 0xb4cee8], 0x3f6cc0], ['wall_polka', 'Polka Dot', 'polka', [0xfaebca, 0xf0b98a], 0xe0683c],
  ['wall_brick', 'Red Brick', 'brick', [0xc4745a, 0xd89c80], 0xf4e2bc], ['wall_timber', 'Half Timber', 'timber', [0xf5e7c8, 0xba9068], 0xc8483c], ['wall_tile', 'Kitchen Tile', 'tiles', [0xf4f3ec, 0xd2dee2, 0xbcd8ea], 0x3f88cc],
  ['wall_stone', 'Stone Wall', 'stone', [0xb8a89c, 0x988880], 0xc84a44], ['wall_clover', 'Daisy Paper', 'daisies', [0xbcdca4, 0xf2f3da, 0xf0cc6c], 0xe2645c], ['wall_bunk9', 'Hull Panels', 'hull', [0xbccada, 0x98aabe], 0x3f6cc0],
  ['wall_ember', 'Castle Blocks', 'castle', [0x877e9e, 0x69607f], 0xc03c40], ['wall_cabin', 'Ship Planks', 'shiplap', [0xcbb698], 0x3a66a8], ['wall_brass', 'Copper Pipes', 'pipes', [0x94605a, 0xc48460, 0x6c9c92], 0x35988a],
  ['wall_manor', 'Velvet Damask', 'damask', [0x5f3c78, 0x7a5494], 0xe0a83c], ['wall_canopy', 'Bamboo Wall', 'bamboo', [0xd6c078], 0x4fa450], ['wall_neon', 'Neon Grid', 'neonwall', [0x2c2858, 0x7c4892, 0x5ca4c0], 0xe84ab0],
  ['wall_club', 'Locker Stripes', 'lockers', [0x6686bc, 0xe0c284], 0xffb930], ['wall_nook', 'Biscuit Tiles', 'biscuits', [0xf4dfb8, 0xe6c08c], 0xd04c5c], ['wall_chalet', 'Log Cabin', 'logs', [0xb07c58, 0xcaa680], 0xc83c40],
  ['wall_studio', 'Shoji Grid', 'shoji', [0xf8f0dc, 0xb49a80], 0xe07c90], ['wall_suite', 'Glyph Sandstone', 'glyphs', [0xe8c890, 0xc49a62], 0x2f88b0], ['wall_tinytown', 'Skyline Print', 'skyline', [0xb0d8f0, 0x8cb0d4, 0xf6e6ac], 0xe8704c],
  ['wall_bigtop', 'Big Top Stripes', 'bigtop', [0xfaeed8, 0xe6a096, 0xf0d6a0], 0xf4b83c], ['wall_cadet', 'Cloud Paper', 'clouds', [0x9acaf0, 0xe0effa], 0xf8c44c], ['wall_star', 'Starry Night', 'stars', [0x364a86, 0xd8c47c], 0xe8a83c],
  ['floor_pine', 'Pine Planks', 'planks', [0xe9c997]], ['floor_oak', 'Oak Planks', 'planks', [0xcd9458]], ['floor_walnut', 'Walnut Planks', 'planks', [0x965f42]], ['floor_white', 'Whitewash Planks', 'planks', [0xe9dfcb]],
  ['floor_carpet_red', 'Red Carpet', 'carpet', [0xbe4a4a, 'trellis', 0xcf6a5e]], ['floor_carpet_blue', 'Blue Carpet', 'carpet', [0x4c72bc, 'scallop', 0x7094d0]], ['floor_carpet_green', 'Moss Carpet', 'carpet', [0x74a054, 'moss', 0x7fa95c]], ['floor_carpet_cream', 'Cream Carpet', 'carpet', [0xeddcba, 'blocks', 0xe5d2ac]],
  ['floor_checker', 'Checker Tile', 'checker', [0xf2ead8, 0xaab8d0]], ['floor_tile', 'Terracotta Tile', 'cotto', [0xd98a60, 0xe8b48a]], ['floor_stone', 'Flagstone', 'flags', [0xb8b3ac, 0x969a84]], ['floor_weave', 'Woven Mat', 'basket', [0xe2cb8c, 0xccb070]],
  ['floor_grass', 'Lawn', 'lawn', [0x78bc58, 0x64a94c]], ['floor_sand', 'Sand', 'sand', [0xf2d8a0, 0xe6c484]], ['floor_clover', 'Meadow Boards', 'meadow', [0xecdcae, 0x98c07a]], ['floor_bunk9', 'Deck Plating', 'plate', [0x96a8c0, 0x7486a2]],
  ['floor_ember', 'Great Hall Stone', 'hall', [0x7c7490, 0x655d79, 0x88687c]], ['floor_cabin', 'Deck Boards', 'deck', [0xb49070]], ['floor_brass', 'Parlour Parquet', 'herring', [0xb97a4a, 0x9a603a]], ['floor_manor', 'Haunted Boards', 'haunted', [0x6a5480]],
  ['floor_canopy', 'Leaf Litter', 'litter', [0x8e9458, 0xc49a50, 0xb47a4c]], ['floor_neon', 'Light-up Tiles', 'lights', [0x2a2850, 0x5088ac, 0x8e5694, 0x444478]], ['floor_club', 'Court Floor', 'court', [0xdfae70, 0xf8f0dc, 0x8ca4c4]], ['floor_nook', 'Gingerbread Tile', 'ginger', [0xba7f54, 0xdcb48e]],
  ['floor_chalet', 'Snowy Rug Boards', 'snowrug', [0xc99560, 0xf4f0e6, 0xc8605c]], ['floor_studio', 'Tatami Weave', 'tatami', [0xd0cc90, 0x74946c]], ['floor_suite', 'Sun Mosaic', 'mosaic', [0xecd6a8, 0xa4bcd4, 0xf0c468]], ['floor_tinytown', 'Road Map', 'roads', [0x9ba1aa, 0xe4e4dc, 0x98c484]],
  ['floor_bigtop', 'Sawdust Ring', 'ring', [0xeecf96, 0xdeb67a]], ['floor_cadet', 'Cloud Carpet', 'carpet', [0xa0caf2, 'clouds', 0xdcecfa]],
];
const BY = new Map(LIST.map((f) => [f[0], f])), pick = (id) => BY.get(id) || BY.get(String(id).startsWith('floor') ? 'floor_oak' : 'wall_cream');
export const WALL_IDS = LIST.map((f) => f[0]).filter((i) => i.startsWith('wall')), FLOOR_IDS = LIST.map((f) => f[0]).filter((i) => i.startsWith('floor'));
export const finishInfo = (id) => { const f = pick(id); return { id: f[0], name: f[1], base: f[3][0], curtain: f[4] || 0xd9584f }; };
export const finish = (id) => { const [key, , how, c] = pick(id), [w, h, mu, mv] = BIG[how] || [S, S, 2, 2]; return M(0xffffff, { glow: /neon/.test(key) ? 0.45 : key[0] === 'w' ? 0.18 : 0.08, tex: paint('fin_' + key, w, h, [mu, mv], (g) => P[how](g, c, w, h)) }); };
