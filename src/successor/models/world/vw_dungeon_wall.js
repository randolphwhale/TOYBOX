// Dungeon Wall: a friendly castle wall for rooms seen from above. Fat, rounded stones in cream and lilac are laid in true courses with
// long and short corner stones; the bright coping with its row of glazed tiles draws the room's outline from the high camera.
// Stones keep their size: a longer wall gets more of them, and every few metres a carved star or a small lit window.
import { Model, THREE, M, mats, paint, softBlobs, rng, TAU, rbox, extrude, starPts, ball, lump, spread, clamp, tint } from '../worldkit.js';
import { cushion, hash, faces, outline, wrap, sheet } from './_sideland.js';

const CAP = 0.26, LIP = 0.055, IN = 0.075; // coping height and overhang; how deep the joints lie behind the faces
const iceTex = () => paint('vwfacet', 256, 256, 2, (g, w, h) => { g.fillStyle = '#f7fbff'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 3, 16, 30, 70, ['#8d9ae0', '#ffffff'], 0.2); const R = rng(4); g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const x = R() * w, y = R() * h, l = 20 + R() * 40; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 4 + R() * 6; for (const X of [-w, 0, w]) for (const Y of [-h, 0, h]) { g.beginPath(); g.moveTo(x + X, y + Y); g.lineTo(x + X + l, y + Y - l); g.stroke(); } } });
// castle stone: nearly white, a few broad warm and lilac clouds. 2 m
const stoneTex = () => paint('vwstone', 256, 256, 2, (g, w, h) => { g.fillStyle = '#fdfaf5'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 14, 26, 22, 56, ['#b4a0d4', '#ffffff', '#e6c49a'], 0.2); softBlobs(g, w, h, 8, 26, 4, 9, ['#a08cc0', '#ffffff'], 0.3); });
const LOOKS = {
  stone: { tones: [0xfff0dc, 0xf3e4e0, 0xe0d4f2, 0xfff0dc, 0xcfc0ec], joint: 0xa493cf, cap: 0xfffcf2, inlay: 0xa07cf2, frame: 0xfff6e6, star: 0xffc94a, row: 0.54, len: 0.92, tex: () => M(0xffffff, { tex: stoneTex(), emissive: 0x8272a6, glow: 0.27 }), glow: 0xffd866, moss: true },
  brick: { tones: [0xff9480, 0xf98474, 0xffa98c, 0xff8c8c], joint: 0xffeccb, cap: 0xfff3da, inlay: 0x55b8f2, frame: 0xffefd2, star: 0xfff0cf, row: 0.37, len: 0.72, tex: () => M(0xffffff, { tex: stoneTex(), emissive: 0x9a5a50, glow: 0.25 }), glow: 0xffe27a },
  hedge: { tones: [0x7fe04c, 0x72d648, 0x92ea54], joint: 0x5cbc42, cap: 0xd6ff70, inlay: 0xffffff, frame: 0xffe0a8, star: 0xe6ff8c, row: 0.98, len: 1.15, tex: () => M(0xffffff, { tex: 'leaves', emissive: 0x4c9438, glow: 0.25 }), glow: 0xffe27a, hedge: true },
  crystal: { tones: [0xa8ecff, 0xc6dcff, 0x92dcfb, 0xd8c8ff], joint: 0x5f8fe6, cap: 0xf4ffff, inlay: 0xff8fd4, frame: 0xffffff, star: 0xffffff, row: 0.56, len: 0.88, tex: () => M(0xffffff, { tex: iceTex(), kind: 'gloss', reflect: 0.1 }), glow: 0x9ffcff },
};
const size = (o = {}) => { const s = o.size || [4, 2.5, 1]; return s.map((x, i) => Math.max(i === 1 ? 0.6 : 0.4, x)); };
// a run of stones from x0 to x1 round the fixed items [[centre, width]...]
function run(x0, x1, len, keep, n) { const out = [], items = keep.filter(([c, w]) => c - w / 2 > x0 - 1e-3 && c + w / 2 < x1 + 1e-3).sort((a, b) => a[0] - b[0]); let a = x0;
  for (const [c, wide] of [...items, [x1, 0]]) { const b = c - wide / 2, L = b - a; if (L > 0.05) { const k = Math.max(1, Math.round(L / len)), cut = [a]; for (let i = 1; i < k; i++) cut.push(a + (i + (hash(n, i, a) - 0.5) * 0.36) * L / k); cut.push(b); for (let i = 0; i < k; i++) out.push([(cut[i] + cut[i + 1]) / 2, cut[i + 1] - cut[i]]); } a = c + wide / 2; } return out; }

export default {
  id: 'vw_dungeon_wall', label: 'Dungeon Wall', family: 'Side view kit', size: [4, 2.5, 1],
  build(opts = {}) {
    const m = new Model(), [w, h, d] = size(opts), K = LOOKS[opts.look] || LOOKS.stone, seed = opts.seed ?? 1, mat = K.tex(), trim = M(0xffffff, { tex: 'paint', emissive: 0xa89c98, glow: 0.24 }), H = h - CAP, base = K.hedge ? 0.3 : 0;
    const n = Math.max(1, Math.round((H - base) / K.row)), ch = (H - base) / n, gap = 0.012, foot = (y) => 0.8 + 0.2 * clamp(y / 0.5), lite = w + d > 7 || h > 3.6;
    m.add(rbox(w - IN * 2, H - 0.01, d - IN * 2, 0.02, { seg: 1 }), mat, { p: [0, 0.005, 0], tone: K.joint });
    const tone = (...k) => K.tones[Math.floor(hash(...k, seed) * K.tones.length)];
    // corner stones: long and short by turns; on a thin wall one stone goes right through
    const lens = (r) => { const long = r % 2 === 0, a = Math.min(w / 2, long ? K.len * 0.82 : K.len * 0.5), b = Math.min(d / 2, long ? K.len * 0.5 : K.len * 0.82); return [w <= 1.35 ? w / 2 : a, d <= 1.35 ? d / 2 : b]; };
    if (K.hedge) topiary(m, mat, K, w, h, d, base, H); else for (let r = 0; r < n; r++) { const [a, b] = lens(r), y = base + r * ch, X = a * 2 >= w - 0.01 ? [0] : [-1, 1], Z = b * 2 >= d - 0.01 ? [0] : [-1, 1], big = 0.075;
      for (const x of X) for (const z of Z) m.add(rbox((x ? a : w) - (x ? gap : 0), ch - gap * 2, (z ? b : d) - (z ? gap : 0), Math.min(big, ch * 0.3), { seg: 1 }), mat, { p: [x * (w - a + gap) / 2, y + gap, z * (d - b + gap) / 2], tone: tone(r, x, z), shade: (px, py, pz, nx, ny, nz) => foot(y + py) * (Math.abs(ny) > 0.9 ? 0.7 : 1) }); }
    // faces between the corners, laid round stars and windows
    faces(w, d, (at, len, k) => {
      const items = [], [a0, b0] = lens(0), [a1, b1] = lens(1), e0 = k % 2 ? Math.max(b0, b1) : Math.max(a0, a1); // fixed features of this face: windows take two courses, stars one
      if (len > 2.4 && n >= (K.hedge ? 2 : 3)) for (const { i, x, p, n: N } of spread(len, 2.1)) { if (N > 2 && hash(i, k % 2, seed, 21) < 0.4) continue; const q = N > 2 ? (i % 3 === seed % 3 ? 1 : 0) : (i + Math.floor(hash(seed, 9) * 2)) % 2, end = Math.max(0, len / 2 - e0 - 0.72), X = N === 1 ? 0 : clamp(x + (hash(i, seed, 22) - 0.5) * (p - 1.6), -end, end), mid = Math.max(1, Math.round(n * 0.5) - (n > 3 ? 1 : 0)); if (n >= 4 && !K.hedge && q) { const rows = Math.max(2, Math.round(0.92 / ch)); items.push({ kind: 'win', x: X, w: 0.74, r0: mid, r1: Math.min(n - 1, mid + rows), }); } else { const rows = Math.max(1, Math.round(0.46 / ch)); items.push({ kind: 'star', x: X, w: rows > 1 ? 0.66 : 0.62, r0: mid, r1: mid + rows }); } }
      const sgn = k >= 2 ? -1 : 1; // the back mirrors the front, so a window goes right through
      if (!K.hedge) for (let r = 0; r < n; r++) { const [a, b] = lens(r), e = k % 2 ? b : a; if (e * 2 >= len - 0.01) continue; const keep = items.filter((o) => r >= o.r0 && r < o.r1).map((o) => [o.x * sgn, o.w]);
        for (const [x, sw] of run(-len / 2 + e, len / 2 - e, K.len, keep, r * 7 + k * 3 + seed)) { const y = base + (r + 0.5) * ch, q = at(x, y, -IN); m.add(cushion(sw - gap * 2, ch - gap * 2, IN, 0.09, { seed: r * 9 + x * 5, lite }), mat, { ...q, tone: tone(r, x, k), shade: (px, py) => foot(y + py) }); } }
      for (const o of items) { const y0 = base + o.r0 * ch, y1 = base + o.r1 * ch, x = o.x * sgn, q = (y, z) => at(x, y, z);
        if (o.kind === 'star') { const s = Math.min(o.w, y1 - y0); if (!K.hedge) m.add(cushion(o.w - gap * 2, y1 - y0 - gap * 2, IN + 0.012, 0.09), mat, { ...q((y0 + y1) / 2, -IN), tone: K.frame }); m.add(extrude(starPts(s * 0.4, s * 0.23), K.hedge ? 0.14 : 0.07, { bevel: 0.026, round: 0.025, steps: 1, bseg: 1 }), K.hedge ? mat : trim, { ...q((y0 + y1) / 2 - 0.012, 0.018), tone: K.star }); }
        else { const W = o.w / 2 - 0.01, T = y1 - y0 - 0.02, i = 0.13, arch = (g, t, cy) => { const p = [[-g, cy, 0.03], [g, cy, 0.03]], c = t - g; for (let j = 0; j <= 6; j++) { const a = j / 6 * Math.PI; p.push([Math.cos(a) * g, c + Math.sin(a) * g, 0]); } return p; };
          m.add(extrude(arch(W, T, 0), IN + 0.05, { bevel: 0.03, round: 0.03, steps: 1, bseg: 1, holes: [arch(W - i, T - i, 0.13).reverse()] }), trim, { ...q(y0 + 0.01, -IN + (IN + 0.05) / 2), tone: K.frame });
          m.add(rbox(o.w + 0.08, 0.1, 0.16, 0.035, { seg: 1 }), trim, { ...q(y0 + 0.005, 0.0), tone: K.cap }); // sill
          m.add(new THREE.ShapeGeometry(new THREE.Shape(arch(W - i + 0.02, T - i + 0.02, 0.1).map((p) => new THREE.Vector2(p[0], p[1])))), M(0xffffff, { kind: 'glow' }), { ...q(y0 + 0.01, -IN + 0.012), tone: K.glow, shade: (px, py) => 0.86 + 0.16 * clamp(py / T) });
          m.add(new THREE.BoxGeometry(0.05, T - i - 0.1, 0.05), trim, { ...q(y0 + 0.12 + (T - i - 0.1) / 2, -IN + 0.03), tone: K.inlay }); m.add(new THREE.BoxGeometry((W - i) * 2, 0.05, 0.05), trim, { ...q(y0 + 0.01 + T * 0.55, -IN + 0.03), tone: K.inlay }); } }
    });
    // coping: slabs along the wall, each with a glazed tile let into the top
    const alongX = w >= d, L = alongX ? w : d, S = alongX ? d : w, put = (g, x, y, z, mt, o = {}) => m.add(g, mt, { p: alongX ? [x, y, z] : [z, y, -x], r: [0, alongX ? 0 : Math.PI / 2, 0], ...o });
    for (const { i, n: N, x, p } of spread(L + LIP * 2, 1)) {
      if (!K.hedge) put(rbox(p - 0.012, CAP, S + LIP * 2, 0.085, { seg: 1 }), x, H, 0, trim, { tone: tint(K.cap, (hash(i, seed, 31) - 0.7) * 0.05), shade: (a, y, z, nx, ny) => (ny < -0.6 ? 0.68 : 1) });
      if (S >= 0.6) for (const { x: z, i: j } of spread(S - 0.1, 0.9)) { if (K.hedge) { const q = hash(i, j, seed, 33); if (q > 0.35) flower(m, put, trim, x + (q - 0.6) * 0.6, h, z + (hash(i, j, 34) - 0.5) * 0.4, q > 0.7 ? 0xff9ed0 : 0xffffff); continue; }
        const q = Math.min(0.47, S * 0.46); put(rbox(q, 0.07, q, 0.03, { seg: 1 }), x, h - 0.045, z, M(0xffffff, { kind: 'gloss', reflect: 0.06 }), { tone: tint(K.inlay, (i + j) % 2 ? 0.05 : 0), r: [0, Math.PI / 4 + (alongX ? 0 : Math.PI / 2), 0] }); }
      if (K.moss && hash(i, seed, 41) > 0.62) { const s = hash(i, 42) > 0.5 ? 1 : -1; put(lump(0.24, { seed: i + 3, amp: 0.1, detail: 1, sq: 0.42 }), x + (i < N - 1 ? p * 0.45 : -p * 0.3), h - 0.075, s * (S / 2 - 0.1), mats.leaves(0xffffff), { tone: 0x9edb48 }); put(lump(0.15, { seed: i + 5, amp: 0.1, detail: 1, sq: 0.6 }), x + (i < N - 1 ? p * 0.45 : -p * 0.3) - 0.24, h - 0.075, s * (S / 2 - 0.02), mats.leaves(0xffffff), { tone: 0x7ccb44 }); }
    }
    if (K.hedge) faces(w, d, (at, len, k) => { for (const { i, x, p } of spread(len, 0.8)) { const q = hash(i, k, seed, 51); if (q < 0.45) continue; const f = at(x + (q - 0.7) * p, base + 0.25 + hash(i, k, 52) * (H - base - 0.5), 0.005); blossom((g, o) => m.add(g, trim, { ...f, ...o }), 0.052, q > 0.75 ? 0xff9ed0 : 0xffffff); } });
    if (K.hedge) { const wood = mats.wood(0xffffff); // planter
      faces(w, d, (at, len, k) => { for (const { i, x, p } of spread(len, 1.4)) { const g = rbox(0.28, p - 0.01, 0.1, 0.03, { seg: 1 }); g.translate(0, -(p - 0.01) / 2, 0); g.rotateZ(Math.PI / 2); const q = at(x, 0.15, -0.045); m.add(g, wood, { ...q, tone: i % 2 ? 0xf2b26c : 0xe39f58 }); } });
      for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(rbox(0.16, 0.34, 0.16, 0.035, { seg: 1 }), wood, { p: [x * (w / 2 - 0.07), 0, z * (d / 2 - 0.07)], tone: 0xffd59a }); }
    return m.done({ ao: 0 });
  },
  variants: [
    { label: 'Stone 4 x 2.5 x 1 m', opts: {} }, { label: 'Brick', opts: { look: 'brick' } }, { label: 'Hedge', opts: { look: 'hedge' } }, { label: 'Crystal', opts: { look: 'crystal' } },
    { label: 'Corner post 1 x 2.5 x 1 m', opts: { size: [1, 2.5, 1] } }, { label: 'Low kerb 3 x 0.8 x 0.6 m', opts: { size: [3, 0.8, 0.6] } }, { label: 'Long 12 x 2.5 x 1 m', opts: { size: [12, 2.5, 1], seed: 4 } }, { label: 'Keep 5 x 4.5 x 3 m', opts: { size: [5, 4.5, 3], seed: 2 } },
  ],
  hitbox: (opts = {}) => [{ type: 'box', size: size(opts), note: 'solid; the coping is flat enough to walk on' }],
  notes: 'Fat, rounded castle stones in cream and lilac under a bright coping with glazed violet tiles, which draws a clear outline of the room from above. Every few metres there is a golden star stone or a small lit window, and a little moss. A longer wall gets more stones of the same size, and walls meet neatly end to end and at corners. It is solid and you can walk along the top; brick, hedge and crystal are the other looks.',
};
// Clipped hedge: soft round bushes a metre wide, grown together (the dips fall on the corners, so hedges meet without a step), under a bright crown.
function topiary(m, mat, K, w, h, d, base, H) {
  const num = (L) => Math.max(1, Math.round(L)), P = outline(w, d, 0.13, (L) => { const n = num(L), o = []; for (let i = 0; i < n; i++) for (const q of [0, 0.14, 0.38, 0.62, 0.86]) o.push((i + q) * L / n); return o; });
  const lobe = (u, L) => Math.pow(Math.abs(Math.sin(u / L * num(L) * Math.PI)), 0.6), T = H + 0.06 - base + 0.08, y0 = base - 0.08;
  m.add(wrap(P, (p) => { const f = lobe(p.u, p.L); return [[0, -0.05, 0.62], [0.14, -0.01, 0.84], [0.45, 0.012, 0.98], [0.8, -0.005, 1], [0.94, -0.03, 0.8], [1, -0.06, 0.6]].map(([t, o, k]) => ({ o: o - 0.075 * (1 - f), y: y0 + t * T, k: k * (0.76 + 0.24 * f) })); }, { cos: -1 }), mat, { tone: K.tones[1] });
  const c = h - H; m.add(wrap(P, (p) => { const f = lobe(p.u, p.L); return [{ o: -0.06, y: H - 0.015 * f, k: 0.66 }, { o: 0.03 * f, y: H - 0.03 - 0.03 * f, k: 0.82 }, { o: 0.075 * f, y: H + c * 0.36, k: 0.96 }, { o: 0.055 * f - 0.005, y: H + c * 0.76, k: 1.03 }, { o: -0.045, y: h - 0.022, k: 1.04 }, { o: -0.13, y: h - 0.01, k: 1.02 }]; }, { cos: -1 }), mat, { tone: K.cap });
  const cuts = (L) => { const n = num(L), o = []; for (let i = 0; i < n; i++) for (const q of [0, 0.25, 0.5, 0.75]) o.push((i + q) * L / n - L / 2); o.push(L / 2); return o.map((x) => clamp(x, -L / 2 + 0.13, L / 2 - 0.13)); };
  m.add(sheet(cuts(w), cuts(d), (x, z) => { const f = Math.max(0, Math.cos(x / (w / 2 - 0.13) * Math.PI / 2)) ** 0.3 * Math.max(0, Math.cos(z / (d / 2 - 0.13) * Math.PI / 2)) ** 0.3 * (0.25 + 0.75 * lobe(x + w / 2, w) * lobe(z + d / 2, d)); return [h - 0.01 + 0.035 * f, 0.94 + 0.12 * f]; }, (x, z) => [x, -z]), mat, { tone: K.cap });
}
function blossom(put, r, c) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, g = ball(r, 6, 3, 1, 1, 0.5); g.translate(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15, 0); put(g, { tone: c }); } const g = ball(r * 0.8, 6, 3, 1, 1, 0.6); g.translate(0, 0, r * 0.35); put(g, { tone: 0xffc83a }); }
function flower(m, put, mat, x, y, z, c) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; put(ball(0.05, 6, 3, 1, 0.5, 1), x + Math.cos(a) * 0.058, y + 0.012, z + Math.sin(a) * 0.058, mat, { tone: c }); } put(ball(0.04, 6, 3, 1, 0.6, 1), x, y + 0.03, z, mat, { tone: 0xffc83a }); }
