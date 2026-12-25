// The modelled parts the cloud styles share: round lobes of cloud heaped along every wall and lip, low lobes on round land, and the light on them.
// Decoration only: nothing here is solid. In metres, in the piece's own frame.
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { canvas, rng as random, soften } from '../terrainPaint.js';

const hash = (...a) => { let t = 0x9e3779b9; for (const v of a) { t = Math.imul(t ^ (Math.round(v) | 0), 0x5bd1e995); t ^= t >>> 13; t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 15; } return t >>> 0; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---- a mesh under construction ----
export class Skin {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = []; this.face = 0; }
  put(p, n, c, u = 0, v = 0) { this.pos.push(...p); this.nor.push(...n); this.col.push(c, c, c); this.uv.push(u, v); return this.pos.length / 3 - 1; }
  // One puff: the front of an egg. c = its centre, r = [radius along s, along t, along n], n points out of the wall. Rings reach `far` degrees round, and a flat back, inside the cloud, closes it.
  // Set `face` to 1 or -1 (its mirror image) and the uv runs across the puff's own round front, -1..1, for marks drawn with `ink`
  lobe(c, s, t, n, r, far, shade, N = 16, J = 4) {
    const at = this.pos.length / 3, put = (th, q, k) => { const a = Math.sin(th), l = [a * Math.cos(q), a * Math.sin(q), Math.cos(th)], p = [0, 1, 2].map((i) => c[i] + s[i] * l[0] * r[0] + t[i] * l[1] * r[1] + n[i] * l[2] * r[2]), m = [0, 1, 2].map((i) => s[i] * l[0] / r[0] + t[i] * l[1] / r[1] + n[i] * l[2] / r[2]), h = Math.hypot(...m); this.put(p, m.map((x) => x / h), shade(l[1], k, p), ...(this.face ? [l[0] * this.face, l[1]] : [(p[0] + p[2]) / 4, p[1] / 4])); };
    const flip = (s[1] * t[2] - s[2] * t[1]) * n[0] + (s[2] * t[0] - s[0] * t[2]) * n[1] + (s[0] * t[1] - s[1] * t[0]) * n[2] < 0, tri = (a, b, d) => (flip ? this.idx.push(at + a, at + d, at + b) : this.idx.push(at + a, at + b, at + d));
    put(0, 0, 0); for (let j = 1; j <= J; j++) for (let i = 0; i < N; i++) put(j / J * far * Math.PI / 180, (i + (j & 1) / 2) / N * 6.2832, j / J);
    const id = (j, i) => 1 + (j - 1) * N + (i + N) % N;
    for (let i = 0; i < N; i++) tri(0, id(1, i), id(1, i + 1));
    for (let j = 1; j < J; j++) for (let i = 0; i < N; i++) { if (j & 1) { tri(id(j, i), id(j + 1, i + 1), id(j, i + 1)); tri(id(j, i), id(j + 1, i), id(j + 1, i + 1)); } else { tri(id(j, i), id(j + 1, i), id(j, i + 1)); tri(id(j, i + 1), id(j + 1, i), id(j + 1, i + 1)); } }
    for (let i = 1; i < N - 1; i++) tri(id(J, 0), id(J, i + 1), id(J, i));
  }
  mesh(material, name) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = true; m.userData.skin = true; return m; // skin: open at the back, inside the land
  }
}
// ---- where there is open wall ----
const within = (blocks) => (p) => blocks.some((b) => p[0] > b.lo[0] && p[0] < b.hi[0] && p[1] > b.lo[1] && p[1] < b.hi[1] && p[2] > b.lo[2] && p[2] < b.hi[2]);
// Upright walls as rectangles, as few and as wide as possible: { a (0 = facing x, 2 = facing z), sg, at (its plane), s0, s1, y0, y1, end: [is s0 an outer corner?, is s1?], sunk (it stands on more land), t0, t1 (its true foot and head, where y0 and y1 reach into other land) }.
// Whatever stands against other land is left out. faces: [{ a, sg, at, s0, s1, y0, y1 }] pieces of wall; they may touch and overlap.
function tidy(faces, blocks, keep) {
  const inside = within(blocks), planes = new Map(), out = [], sorted = (v) => v.sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 0.004);
  for (const f of faces) { const k = [f.a, f.sg, f.at.toFixed(2)].join(); if (!planes.has(k)) planes.set(k, []); planes.get(k).push(f); }
  for (const list of planes.values()) { const { a, sg, at } = list[0], s = 2 - a, S = sorted([...list.flatMap((f) => [f.s0, f.s1]), ...blocks.flatMap((b) => [b.lo[s], b.hi[s]])]), Y = sorted([...list.flatMap((f) => [f.y0, f.y1]), ...blocks.flatMap((b) => [b.lo[1], b.hi[1]])]), W = S.length - 1, open = [];
    for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < W; i++) { const u = (S[i] + S[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2, p = [0, y, 0]; p[s] = u; p[a] = at + sg * 0.03; open[j * W + i] = list.some((f) => u > f.s0 && u < f.s1 && y > f.y0 && y < f.y1) && (keep || !inside(p)); }
    const was = [...open]; for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < W; i++) { if (!open[j * W + i]) continue; let e = i + 1, t = j + 1; while (e < W && open[j * W + e]) e++;
      const same = (q) => { for (let x = i; x < e; x++) if (!open[q * W + x]) return false; return !(i > 0 && open[q * W + i - 1]) && !(e < W && open[q * W + e]); }; while (t < Y.length - 1 && same(t)) t++;
      for (let q = j; q < t; q++) for (let x = i; x < e; x++) open[q * W + x] = false;
      const w = { a, sg, at, s0: S[i], s1: S[e], y0: Y[j], y1: Y[t], t0: Y[j], t1: Y[t] }; w.end = [w.s0, w.s1].map((v, n) => { const p = [0, (w.y0 + w.y1) / 2, 0]; p[s] = v + (n ? 0.03 : -0.03); p[a] = at - sg * 0.05; const q = [...p]; q[a] = at + sg * 0.05; if (inside(q)) w[n ? 's1' : 's0'] += n ? 0.55 : -0.55; else if (!keep && inside(p) && !list.some((f) => p[1] > f.y0 && p[1] < f.y1 && p[s] > f.s0 && p[s] < f.s1)) (w.shy ||= [])[n] = true; return !inside(p) && !inside(q); }); if (w.shy) { const by = clamp((w.s1 - w.s0 - 0.5) * 0.1, 0.04, 0.12); if (w.shy[0]) w.s0 += by; if (w.shy[1]) w.s1 -= by; } // into the land where it meets another wall
      // Where every part of its foot stands on land or on a narrower wall, it runs on down into that; its head likewise under more land. Under a cover the head stays down
      const next = (q, y, off) => { let land = 0; for (let x = i; x < e; x++) { const p = [0, y, 0]; p[s] = (S[x] + S[x + 1]) / 2; p[a] = at + off; if (!keep && inside(p)) land++; else if (!(q >= 0 && q < Y.length - 1 && was[q * W + x])) return null; } return land; };
      const above = next(t, w.t1 + 0.2, -sg * 0.05), below = next(j - 1, w.t0 - 0.05, sg * 0.1), over = [0, w.t1 + 0.05, 0]; over[s] = (w.s0 + w.s1) / 2; over[a] = at - sg * 0.05;
      if (above !== null) w.y1 += 1.05; else if (!keep && inside(over)) w.y1 -= Math.min(0.12, (w.y1 - w.y0) * 0.1);
      if (below !== null) { w.y0 -= 1.05; w.sunk = below === e - i; } out.push(w); } } // it stands on land: its foot goes in
  return out;
}
const sides = (b) => [0, 2].flatMap((a) => [1, -1].map((sg) => ({ a, sg, at: sg > 0 ? b.hi[a] : b.lo[a], s0: b.lo[2 - a], s1: b.hi[2 - a], y0: b.lo[1], y1: b.hi[1] })));
// (the land's lowest foot goes a little below the floor: left out while the walls are worked out, or it would show under a cover as a wall of its own)
export const openWalls = (boxes, blocks) => { const floor = Math.min(...blocks.map((b) => b.lo[1])), low = Math.min(floor, ...boxes.map((b) => b.lo[1])), walls = tidy(boxes.flatMap(sides).map((f) => ({ ...f, y0: Math.max(f.y0, floor) })).filter((f) => f.y1 - f.y0 > 0.02), blocks);
  for (const w of walls) if (w.y0 === floor && !w.sunk) w.y0 = w.t0 = low; return walls; };
const axis = (k, v = 1) => [0, 1, 2].map((i) => (i === k ? v : 0));
// Swells: how far a wall bulges at a place, 0 (a dip) .. 1 (a head). One field for a whole piece, fixed to it, so walls, corners and lips that meet agree everywhere, and resizing
// leaves the swells where they are. size: metres from swell to swell on each axis; melt: how soft the dips are (bigger = sharper).
export function swells(size, seed = 0, melt = 9) {
  const cells = new Map(), spot = (i, j, k) => { const id = i + ',' + j + ',' + k; let c = cells.get(id); if (!c) { const h = hash(i, j, k, seed), g = hash(h, 7); cells.set(id, c = [i + 0.12 + 0.76 * (h & 1023) / 1023, j + 0.12 + 0.76 * (h >>> 10 & 1023) / 1023, k + 0.12 + 0.76 * (h >>> 20 & 1023) / 1023, (g & 1023) / 1023]); } return c; };
  return (x, y, z) => { x /= size[0]; y /= size[1]; z /= size[2]; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let sum = 0;
    for (let a = i - 1; a < i + 2; a++) for (let b = j - 1; b < j + 2; b++) for (let c = k - 1; c < k + 2; c++) { const q = spot(a, b, c), d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 - 0.16 * q[3]; sum += Math.exp(-melt * d); }
    return clamp(1 + 1.45 * Math.log(sum) / melt, 0, 1.15); };
}
// Upright walls dressed in cloud. Each wall is one closed skin: rounded over at the head and the foot, turned round the corners (two walls that share a corner meet exactly), and pushed
// out by the swells. opt: { field (from swells()), out (metres the heads stand out of the wall), back (how far in the dips lie), round (corner radius), head, foot (how round it turns in at
// the top and the bottom), grid (metres), tile and band (metres a painting covers along and up), base (the height the painting starts at), soft (how far the light forgets the
// swells, 0..1), arc (the angles at which head and foot bend), most (the largest share of a wall's height that head or foot may take), sag (metres the heads hang down at the foot: a scalloped hem), shade(h, up, p): brightness }
export function puff(M, walls, { field, out = 0.2, back = 0.14, round = 0.5, head = 0.3, foot = 0.3, grid = 0.3, tile = 4, band = 4, base = 0, soft = 0.4, sag = 0, most = 0.3, arc: bends = [[90, 62, 32], [40, 80]], shade }) {
  const step = grid * clamp(Math.sqrt(walls.reduce((n, w) => n + (w.s1 - w.s0) * (w.y1 - w.y0), 0) / 90), 1, 1.7); // one mesh width for the whole piece, or walls would not meet at the corners
  const free = Math.min(...walls.map((w) => (w.s1 - w.s0) * (w.end[0] && w.end[1] ? 1 : 2)).filter((l) => l > 0.1)); // room for each rounded corner, the same on every wall of the piece: walls that meet must round it alike
  for (const w of walls) {
    const H = w.y1 - w.y0, L = w.s1 - w.s0; if (H < 0.1 || L < 0.1) continue;
    const tall = H * (w.y0 < w.t0 - 0.2 || w.y1 > w.t1 + 0.2 ? 2 : 1); // room for head and foot
    const s = 2 - w.a, small = Math.min(1, tall / 0.8, free / 1.2), B = back * small, O = out * small, rc = Math.min(round, free * 0.42, L - 0.05), bend = L < 2 ? 5 : 3, rh = Math.min(head, tall * most, H * 0.48), rf = Math.min(foot, tall * most, H * 0.48);
    const deep = Math.min(0.3, L * 0.35);
    // columns: [place along the wall, turn away from facing straight out, round the corner?, how far in]. An end that stops behind a cover folds into the land
    const cols = [], corner = (e) => { for (let i = 0; i <= bend; i++) { const t = (e ? i : bend - i) / bend * Math.PI / 4; cols.push([e ? w.s1 - rc : w.s0 + rc, e ? t : -t, true]); } }, from = w.end[0] ? w.s0 + rc : w.s0, to = w.end[1] ? w.s1 - rc : w.s1, n = Math.max(1, Math.round((to - from) / step));
    if (w.end[0]) corner(0); else { if (w.shy?.[0]) cols.push([from, 0, false, deep]); cols.push([from, 0, false]); } for (let i = 1; i < n; i++) cols.push([from + (to - from) * i / n, 0, false]); if (w.end[1]) corner(1); else { cols.push([to, 0, false]); if (w.shy?.[1]) cols.push([to, 0, false, deep]); }
    // rows, top to bottom: [height, how far in, tilt (90 = up)]
    // The first and last dive into the land, so the open back never shows
    const rows = [], turned = (r, t) => Math.min(Math.max(r, 0.3), Math.max(0.03, rc - B - 0.04)) * (1 - Math.cos(t * Math.PI / 180)), rise = (r, t) => r * Math.sin(t * Math.PI / 180), top = w.y1 - rh, low = w.y0 + rf;
    for (const t of bends[0]) rows.push([w.y1 - rh + rise(rh, t), turned(rh, t), t]); rows.push([top, 0, 0]); for (let j = Math.floor((top - step * 0.3) / step); j * step > low + step * 0.3; j--) rows.push([j * step, 0, 0]); rows.push([low, 0, 0]); /* at the same heights on every wall */ for (const t of bends[1]) rows.push([w.y0 + rf - rise(rf, t), turned(rf, t), -t]);
    const [t0, i0, a0] = rows[0], [t1, i1, a1] = rows[rows.length - 1], into = (r) => Math.min(0.06, Math.max(0, rc - B - r)); rows.unshift([t0 - 0.12, i0 + into(i0), a0]); const dive = t1 + Math.min(0.35, H * 0.3); rows.push([dive, i1 + into(i1), a1]); // beside a cover it stays low, or its edge would show under the cover's round edge
    const first = M.pos.length / 3, W = cols.length;
    for (const [y0, inn, tilt] of rows) for (const [mid, turn, bent, fold = 0] of cols) {
      const near = Math.min(w.shy?.[0] ? mid - w.s0 : 9, w.shy?.[1] ? w.s1 - mid : 9), y = y0 === dive && near < 0.2 ? t1 + 0.03 : y0, tl = tilt * Math.PI / 180, ct = Math.cos(tl), sn = Math.sin(turn), cs = Math.cos(turn), p = [0, y, 0], N = [0, Math.sin(tl), 0], T = [0, 0, 0], V = [0, ct, 0], reach = (bent ? rc : 0) - inn - B - fold - 0.15 * Math.max(smooth((y - (w.t1 ?? 1e9) - 0.35) / 0.3), smooth(((w.t0 ?? -1e9) - y - 0.35) / 0.3)); // where it runs on into other land it steps back behind the wall that is there
     
      p[s] = mid + sn * reach; p[w.a] = w.at + w.sg * (cs * reach - (bent ? rc : 0)); N[s] = sn * ct; N[w.a] = w.sg * cs * ct; T[s] = cs; T[w.a] = -w.sg * sn; V[s] = -sn * Math.sin(tl); V[w.a] = -w.sg * cs * Math.sin(tl);
      const h = field(...p) * (0.25 + 0.75 * smooth(near / Math.min(0.5, L * 0.35))), firm = w.sunk && !bent ? smooth(1 - (y - w.t0) / 0.6) * smooth(Math.min(w.end[0] ? mid - w.s0 - rc : 9, w.end[1] ? w.s1 - rc - mid : 9) / 0.4) * Math.max(0, B + 0.05 - h * (O + B)) : 0, droop = sag * small * (h - 0.5) * smooth((w.y1 - y) / H), l = (N[1] > 0 ? 1 - 0.9 * N[1] : 1 + 0.6 * N[1]) * (O + B), e = 0.06, slope = (A) => (field(p[0] + A[0] * e, p[1] + A[1] * e, p[2] + A[2] * e) - field(p[0] - A[0] * e, p[1] - A[1] * e, p[2] - A[2] * e)) / (2 * e) * l, gs = slope(T), gy = slope(V), nn = N.map((x, i) => x - T[i] * gs - V[i] * gy), k = Math.hypot(...nn), lit = nn.map((x, i) => x / k * (1 - soft) + N[i] * soft), z = Math.hypot(...lit), nrm = lit.map((x) => x / z);
      M.put(p.map((x, i) => x + N[i] * (h * l + firm) - (i === 1 ? droop : 0)), nrm, shade(h, nn[1] / k, p), (p[0] + p[2]) / tile, (y + inn - base) / band); }
    const at = (j, i) => first + j * W + i, flip = (s === 2) === (w.sg > 0), tri = (a, b, c) => (flip ? M.idx.push(a, c, b) : M.idx.push(a, b, c)), J = rows.length - 1;
    for (let j = 0; j < J; j++) for (let i = 0; i < W - 1; i++) { const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i), d = at(j + 1, i + 1); if ((i + j) & 1) { tri(a, c, d); tri(a, d, b); } else { tri(a, c, b); tri(b, c, d); } }
  }
}
// Puffs of cloud, painted. A tile of round heads that lie over each other, each fading into the shade of the next: no outlines. dir: the way the shade falls (radians, 90 = down the
// tile), spread: how much that wanders, wide: how much wider than high. White paint changes nothing; the colours are the style's.
export function puffs(S, { seed, n, r, dir, spread, wide = 1, head, body, dip, deep = 0.6, off = 0.3, blur = 4 }) {
  return canvas(S, S, (g) => {
    g.fillStyle = body; g.fillRect(0, 0, S, S); const R = random(seed), c = (hex, a) => `${hex}${Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0')}`;
    for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, q = r[0] + R() * (r[1] - r[0]), a = dir + (R() - 0.5) * spread, dx = Math.cos(a) * q * off, dy = Math.sin(a) * q * off;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy, w = q * wide; if (X < -w * 2 || Y < -q * 2 || X > S + w * 2 || Y > S + q * 2) continue;
        g.save(); g.translate(X, Y); g.scale(wide, 1);
        let h = g.createRadialGradient(dx, dy, q * 0.55, dx, dy, q * 1.08); h.addColorStop(0, c(dip, deep)); h.addColorStop(1, c(dip, 0)); g.fillStyle = h; g.fillRect(-q * 2, -q * 2, q * 4, q * 4);
        h = g.createRadialGradient(-dx * 0.5, -dy * 0.5, q * 0.1, 0, 0, q); h.addColorStop(0, head); h.addColorStop(0.72, c(body, 0.94)); h.addColorStop(1, c(body, 0)); g.fillStyle = h; g.fillRect(-q * 2, -q * 2, q * 4, q * 4); g.restore(); } }
    soften(g, S, S, blur);
  });
}
// The walls of the cover. up: its upright faces. lip: its edge where a level one hangs over, `hang` metres deeper than the cover is thick
export function coverWalls({ stretches, blocks, runs }, hang = 0.2) {
  const up = [], lip = [];
  for (const s of stretches) for (const c of s.cells) {
    if (s.a !== 1) { const f = { a: s.a, sg: s.sg, at: s.c }, z = s.p === 1 ? 'p' : 'q', o = z === 'p' ? 'q' : 'p'; up.push({ ...f, s0: c[o + '0'], s1: c[o + '1'], y0: c[z + '0'], y1: c[z + '1'] }); continue; }
    c.e.forEach((kind, i) => { if (kind !== 'free' && kind !== 'low') return; const a = i < 2 ? 2 : 0, sg = i & 1 ? 1 : -1, run = runs.find((r) => r.face === s.f && r.kind === kind && r.out[a] === sg && Math.abs(r.top - s.c) < 0.01), deep = s.f === 'top' ? Math.min(hang * Math.min(1, s.t / 0.4), Math.max(0, (run?.drop || 0) * 0.5)) : 0; // p is z and q is x
      lip.push({ a, sg, at: [c.p0, c.p1, c.q0, c.q1][i], s0: i < 2 ? c.q0 : c.p0, s1: i < 2 ? c.q1 : c.p1, y0: s.sg > 0 ? s.c - s.t - deep : s.c, y1: s.sg > 0 ? s.c : s.c + s.t }); }); }
  return { up: tidy(up, blocks), lip: tidy(lip, blocks, true) };
}
// Single round puffs in a row along the head or the foot of walls, big and small by turns, each one a full round shape of its own. opt: { r: [smallest, biggest] metres, out (how far the biggest
// stand out), at: 'head' | 'foot', lift (metres the puffs pass that edge), every (their distance, in radii), turn (each puff gets a `face`, mirrored by turns), shade(up): up = -1 at a puff's foot .. 1 at its head }
export function beads(M, walls, { r, out, at = 'head', lift = 0, every = 1.25, flat = 0.85, seed = 0, shade, turn = false }) {
  const seen = new Set(), long = walls.reduce((n, w) => n + w.s1 - w.s0, 0), grow = clamp(Math.sqrt(long / 60), 1, 1.5), head = at === 'head';
  for (const w of walls) { const L = w.s1 - w.s0, H = w.y1 - w.y0, s = 2 - w.a, fit = Math.min(1, L / (r[1] * 2.4)) * Math.min(1, head ? 1 : H / (r[1] * 1.8)), lo = r[0] * grow * fit, hi = r[1] * grow * fit, O = out * Math.min(1, fit * 1.2), S = axis(s), n = axis(w.a, w.sg); if (L < 0.2 || H < 0.1) continue;
    const mid = (rt) => (head ? w.y1 + lift - rt : w.y0 - lift + rt), R = random(hash(w.a * 3 + w.sg, w.at * 40, w.s0 * 40, w.y1 * 40, seed)); let from = w.s0, to = w.s1;
    w.end.forEach((is, e) => { const v = e ? w.s1 : w.s0; if (!is) return; const x = s === 0 ? v : w.at, z = s === 0 ? w.at : v, Q = random(hash(x * 40, z * 40, seed, 5)), q = lo + (hi - lo) * (0.7 + 0.3 * Q()), rt = q * flat, i = q - O * 1.12, d = Math.SQRT1_2, key = [x, z, head ? w.y1 : w.y0].map((k) => k.toFixed(2)).join(); if (e) to -= q * 0.95; else from += q * 0.95; if (seen.has(key)) return; seen.add(key); if (turn) M.face = Q() < 0.5 ? 1 : -1;
      const sx = s === 0 ? (e ? 1 : -1) : w.sg, sz = s === 0 ? w.sg : e ? 1 : -1; M.lobe([x - sx * i, mid(rt), z - sz * i], [d * sz, 0, -d * sx], [0, 1, 0], [d * sx, 0, d * sz], [q, rt, q], 125, shade, 16, 5); });
    if (to - from < lo * 0.4) continue; const list = []; let sum = 0; while (sum < (to - from) * 0.8) { const k = R(), q = lo + (hi - lo) * (list.length & 1 ? 0.55 + 0.45 * k : 0.4 * k); list.push(q); sum += q * every; } const k = (to - from) / sum; let u = from;
    for (const q of list) { const st = q * every * k, rt = q * flat, big = clamp((q - lo) / Math.max(0.01, hi - lo), 0, 1), depth = q * 0.95, c = [0, mid(rt) - R() * 0.05, 0]; if (turn) M.face = -M.face || 1; c[s] = u + st / 2; c[w.a] = w.at + w.sg * (O * (0.45 + 0.55 * big) - depth); u += st; M.lobe(c, S, [0, 1, 0], n, [q, rt, depth], 108, shade, 14, 4); } }
}

// ---- small things on level ground ----
function dome(M, p, m, w, h, turn, shade, N = 14) {
  const a = Math.abs(m[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * m[2] - a[2] * m[1], a[2] * m[0] - a[0] * m[2], a[0] * m[1] - a[1] * m[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l); const t = [m[1] * s[2] - m[2] * s[1], m[2] * s[0] - m[0] * s[2], m[0] * s[1] - m[1] * s[0]], first = M.pos.length / 3;
  const put = (q, k, up, slope) => { const c = Math.cos(q), d = Math.sin(q), n = m.map((x, i) => x + (s[i] * c + t[i] * d) * slope), g = Math.hypot(...n), nn = n.map((x) => x / g); M.put(p.map((x, i) => x + (s[i] * c + t[i] * d) * k * w + m[i] * up), nn, shade(up / h, nn[1], p), up / h, 0); };
  const R = [[1, -0.12, 0.1], [0.86, 0.1, 1.2], [0.6, 0.62, 0.9], [0.3, 0.92, 0.4]]; for (const [k, u, g] of R) for (let i = 0; i < N; i++) put(turn + i / N * 6.2832, k, u * h, g * h / w * 1.6); put(0, 0, h, 0);
  const I = (j, i) => first + j * N + (i % N); for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) M.idx.push(I(j, i), I(j, i + 1), I(j + 1, i), I(j, i + 1), I(j + 1, i + 1), I(j + 1, i));
  for (let i = 0; i < N; i++) M.idx.push(I(3, i), I(3, i + 1), first + 4 * N); for (let i = 1; i < N - 1; i++) M.idx.push(I(0, 0), I(0, i + 1), I(0, i));
}
// A tuft of cloud on level ground: three low lobes. For `blades.draw`
export function tuft(B, { p, n, R }, big = 1) {
  const M = new Skin(), turn = R() * 6.28, w = (0.3 + 0.14 * R()) * big, c = Math.cos(turn), d = Math.sin(turn);
  for (const [off, k] of [[0, 1], [-0.95, 0.68 + 0.15 * R()], [0.9, 0.55 + 0.2 * R()]]) dome(M, [p[0] + c * off * w, p[1], p[2] + d * off * w], n, w * k, w * k * 0.62, turn, (h) => 0.84 + 0.2 * smooth(h), 9);
  const first = B.pos.length / 3; B.pos.push(...M.pos); B.nor.push(...M.nor); B.col.push(...M.col); for (const i of M.idx) B.idx.push(first + i);
}

// The light on cloud: it goes right in, so the dark side is a clear colour and never grey, and the edge against the sky shines a little.
// dark, mid: colours the shaded and half-lit cloud turns to; line: the bright edge. By night k is small and all of it stays dim.
export const cloudLight = (key, dark, mid, line, edge = 0.3) => ({ key: 'cloud' + key, glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ const vec3 L = vec3(0.3, 0.59, 0.11); float k = dot(lit, L) / max(0.05, dot(c, L)), f = 1.0 - facing; f *= f;
  lit = mix(lit, c * k, 0.75); // the sky's own colours count for little: cloud lights itself
  lit *= mix(mix(vec3(${dark.join()}), vec3(${mid.join()}), smoothstep(0.3, 0.68, k)), vec3(1.0), smoothstep(0.55, 1.0, k));
  return lit + (vec3(${line.join()}) - 0.45 * lit) * f * f * ${edge.toFixed(3)} * min(1.0, k * k * 1.5); }` });
const mats = new Map();
export function puffMaterial(id, color, shift, options, glow = 0) {
  const key = id + '|' + (shift?.key || ''); let m = mats.get(key);
  if (!m) { m = terrainMaterial({ color, shift, ...options }); m.emissive.set(glow); if (shift) m.emissive.multiply(new THREE.Color(shift.picked)); mats.set(key, m); }
  return m;
}
export { clamp, smooth, hash, random };
