// Ribbon Moon. One idea: a fat candy ribbon sewn into a loop in the sky. The game's gravity pulls toward the centre line of
// a round band, 2 m from its middle to its skin, all the way round, so EVERY side is ground. The skin therefore stays on that circle:
// a broad running ribbon on top, a second ribbon below, a piped candy cord along all four edges and a soft wall between them.
//
// The path is the same formula as MoonPath in src/play/surfaceMoon.js. The skin is within 3 cm of r = 2, only the cords rise above it.
import { Model, M, V3, TAU, THREE, smooth, paint, starPts, roundPath, clamp, css } from '../worldkit.js';

const R = 2, TILE = 4;                 // band radius; metres of ribbon per painted repeat (a star and a moon, 2 m apart)
const EDGE = 61, CORD = 67.5, WALL = 74; // degrees from the top: end of the running ribbon, middle of the cord, start of the wall
const WIDE = R * EDGE * 2 / 360 * TAU; // the running ribbon is 4.26 m across
const STYLES = {
  //        running ribbon, its chevrons, hem, stitches, underside, its quilting, wall, cord stripe, tail of the shooting stars
  lagoon: { top: '#2f7ff2', chev: '#4a97fb', hem: '#fff3d6', stitch: '#ff6fa5', under: '#9a7cf5', quilt: '#b79dff', wall: '#ffb3cf', wall2: '#ffa1c3', cord: '#ff5f9b', tail: '#a9d4ff', moon: '#ffe27a', star: '#fffbe9' },
  sherbet: { top: '#ff5f8f', chev: '#ff7ba3', hem: '#fff3d6', stitch: '#37b893', under: '#ff9d6b', quilt: '#ffbd92', wall: '#a5efcb', wall2: '#90e6bd', cord: '#35c79b', tail: '#ffc4d2', moon: '#ffe88a', star: '#fffbe9' },
  midnight: { top: '#5a46c8', chev: '#6d59da', hem: '#ffe9b0', stitch: '#8a6be0', under: '#3f78d8', quilt: '#639af0', wall: '#c3b6ff', wall2: '#b3a4fb', cord: '#ffb52e', tail: '#b6a8ff', moon: '#ffdf70', star: '#fff6dc' },
};

// ------------------------------------------------------------------ the path
const point = (o, t) => { const a = t * TAU, l = clamp(+o.lengthFactor || 1, 0.9, 1.5); return o.path === 'eight' ? V3(14 * l * Math.sin(a), 6 - 4 * Math.cos(a), 9 * Math.sin(2 * a)) : V3(9 * l * Math.sin(a), R, 9 * Math.cos(a)); };
// Measure the loop once, then ask for frames at any distance d along it (metres, wraps round):
// centre p, tangent T, side S, up U. It never twists: the running ribbon always faces the sky.
function route(o) {
  const K = 1440, len = [0], P = Array.from({ length: K + 1 }, (_, i) => point(o, i % K / K)); for (let i = 1; i <= K; i++) len.push(len[i - 1] + P[i].distanceTo(P[i - 1]));
  const L = len[K];
  const at = (d) => { d = ((d % L) + L) % L; let a = 0, b = K; while (b - a > 1) { const c = (a + b) >> 1; len[c] <= d ? a = c : b = c; }
    const t = (a + (d - len[a]) / (len[b] - len[a])) / K, T = point(o, t + 1e-4).sub(point(o, t - 1e-4)).normalize(), U = V3(0, 1, 0).addScaledVector(T, -T.y).normalize(); return { p: point(o, t), T, U, S: T.clone().cross(U), d }; };
  return { L, at };
}

// ------------------------------------------------------------------ paint. Every picture is one strip: x across the band, y (up) along it, in metres.
const strip = (key, wide, long, px, fn) => paint('gravity_ribbon_' + key, px[0], px[1], 0, (g, w, h) => { g.scale(w / wide, h / long); g.lineCap = g.lineJoin = 'round'; fn(g, wide, long); }, { repeat: true });
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const star = (g, x, y, r, col) => { g.save(); g.translate(x, y); poly(g, roundPath(starPts(r, r * 0.56).map(([a, b]) => [a, -b, r * 0.22]), 0, 4)); g.fillStyle = col; g.fill(); g.restore(); };
const disc = (g, x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = col; g.fill(); };
const crescent = (g, x, y, r, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.arc(0, 0, r, 0.85, TAU - 0.85); g.arc(r * 0.52, 0, r * 0.76, TAU - 1.42, 1.42, true); g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = r * 0.14; g.strokeStyle = col; g.stroke(); g.restore(); };
function hems(g, W, L, s) {
  for (const k of [0, 1]) { g.save(); if (k) { g.translate(W, 0); g.scale(-1, 1); }
    g.fillStyle = 'rgba(30,20,90,0.16)'; g.fillRect(0, 0, 0.53, L); g.fillStyle = s.hem; g.fillRect(0, 0, 0.46, L);
    g.strokeStyle = s.stitch; g.lineWidth = 0.085; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0.25, (i + 0.27) * L / 8); g.lineTo(0.25, (i + 0.73) * L / 8); g.stroke(); }
    g.restore(); }
}
const chevrons = (g, W, L, s) => { g.fillStyle = s.chev; for (let i = -2; i < 5; i++) { const y = i * L / 4, d = 0.75, t = L / 8; poly(g, [[0, y + d], [W / 2, y], [W, y + d], [W, y + d + t], [W / 2, y + t], [0, y + d + t]]); g.fill(); } };
// one shooting star, flying up the strip (the way the ribbon runs): three fat tails behind a plump star
function shooting(g, x, y, s, r = 0.62) {
  g.fillStyle = s.tail; for (const [dx, l, w] of [[-0.6, 1.35, 0.15], [0.6, 1.35, 0.15], [0, 1.95, 0.2]]) { poly(g, roundPath([[dx - w, 0.1], [dx + w, 0.1], [dx + w * 0.45, l, 0.1], [dx - w * 0.45, l, 0.1]], 0.02, 4).map(([a, b]) => [x + a * r, y + b * r])); g.fill(); }
  star(g, x, y + 0.05, r * 1.09, 'rgba(20,20,110,0.22)'); star(g, x, y, r, s.star);
}
const sparks = (g, W, s, list) => { for (const [x, y, r] of list) disc(g, W / 2 + x, y, r, css(s.star, 0.75)); };
const topTex = (id, s) => strip('top_' + id, WIDE, TILE, [512, 512], (g, W, L) => {
  g.fillStyle = s.top; g.fillRect(0, 0, W, L); chevrons(g, W, L, s); shooting(g, W / 2, 0.8, s);
  crescent(g, W / 2 - 0.05, 3, 0.52, -0.5, s.moon); sparks(g, W, s, [[1.05, 2.6, 0.075], [-1.1, 1.75, 0.075], [1.2, 0.5, 0.055], [-1.15, 3.45, 0.055]]); hems(g, W, L, s);
});
// the one sleepy moon on the whole ribbon
// (bend: drawn a little wider towards the inside of the ring, where the band is shorter, so it looks round once it is wrapped)
const moonTex = (id, s, bend) => strip('nap_' + id + bend, WIDE, TILE, [512, 512], (g, W, L) => {
  g.fillStyle = s.top; g.fillRect(0, 0, W, L); chevrons(g, W, L, s); g.save(); g.translate(W / 2, L / 2); g.rotate(bend ? -Math.PI / 2 : Math.PI / 2); // upright for someone standing in front of the piece
  const round = (r, col) => { poly(g, Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU, y = Math.sin(a) * r; return [Math.cos(a) * r / (1 + bend * R * Math.sin(y / R)), y]; })); g.fillStyle = col; g.fill(); };
  round(1.13, 'rgba(20,20,110,0.2)'); round(1.06, s.moon); disc(g, -0.62, -0.5, 0.17, 'rgba(240,160,50,0.3)'); disc(g, 0.55, -0.66, 0.12, 'rgba(240,160,50,0.3)'); disc(g, 0.15, 0.8, 0.13, 'rgba(240,160,50,0.3)');
  for (const k of [-1, 1]) { g.beginPath(); g.arc(k * 0.42, -0.12, 0.2, 0.25, Math.PI - 0.25); g.lineWidth = 0.09; g.strokeStyle = '#4a3560'; g.stroke(); disc(g, k * 0.66, 0.22, 0.17, 'rgba(255,110,120,0.55)'); }
  g.beginPath(); g.ellipse(0, 0.36, 0.1, 0.12, 0, 0, TAU); g.fillStyle = '#4a3560'; g.fill();
  g.restore(); hems(g, W, L, s);
});
// underside: a harlequin quilt, moons and stars down the middle, a small star on every quilting point
const underTex = (id, s) => strip('under_' + id, WIDE, TILE, [512, 512], (g, W, L) => {
  g.fillStyle = s.under; g.fillRect(0, 0, W, L); g.fillStyle = s.quilt; const p = L / 4, q = (W - 0.92) / 4, X = 0.46;
  for (const x of [X, X + 2 * q, X + 4 * q]) for (const y of [0, L / 2, L]) { poly(g, [[x, y - p], [x + q, y], [x, y + p], [x - q, y]]); g.fill(); }
  shooting(g, W / 2, 1.8, s, 0.4); crescent(g, W / 2 - 0.04, 0, 0.42, -0.5, s.moon); crescent(g, W / 2 - 0.04, L, 0.42, -0.5, s.moon);
  for (const k of [-1, 1]) for (const y of [1, 3]) star(g, W / 2 + k * q, y, 0.15, s.star); hems(g, W, L, s);
});
const wallTex = (id, s) => strip('wall_' + id, 1.12, TILE, [128, 512], (g, W, L) => { g.fillStyle = s.wall; g.fillRect(0, 0, W, L); g.fillStyle = s.wall2; for (let i = 0; i < 2; i++) { poly(g, [[0, i * 2 + 0.3], [W / 2, i * 2], [W, i * 2 + 0.3], [W, i * 2 + 1.3], [W / 2, i * 2 + 1], [0, i * 2 + 1.3]]); g.fill(); star(g, W / 2, i * 2 + 0.52, 0.27, s.hem); } });
const cordTex = (id, s) => strip('cord_' + id, 1, 1, [64, 128], (g) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 1, 1); g.fillStyle = s.cord; for (let i = -1; i < 2; i++) { poly(g, [[0, i], [1, i + 0.7], [1, i + 1.2], [0, i + 0.5]]); g.fill(); } });

// ------------------------------------------------------------------ the skin
// Sweep an open piece of the cross-section along frames F (F[i].v = painted tiles so far, k = repeats per tile). sec = [[degrees from the top, distance from the centre line], ...]
function sweep(F, sec, k) {
  const pos = [], uv = [], put = ({ p, S, U }, [a, r]) => { const q = a / 360 * TAU; return p.clone().addScaledVector(S, Math.sin(q) * r).addScaledVector(U, Math.cos(q) * r); };
  const a0 = sec[0][0], a1 = sec[sec.length - 1][0], rows = F.map((f) => sec.map((c) => put(f, c)));
  for (let i = 0; i < F.length - 1; i++) for (let j = 0; j < sec.length - 1; j++) for (const [x, y] of (i + j) % 2 ? [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]] : [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { pos.push(...rows[i + y][j + x].toArray()); uv.push((sec[j + x][0] - a0) / (a1 - a0), F[i + y].v * k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.2);
}
const mirror = (sec, k) => sec.map(([a, r]) => [k - a, r]).reverse();
const RIBBON = [[-EDGE, 1.9], [-EDGE + 2.2, 1.99], [-44, 2], [-29.5, 2], [-14.7, 2], [0, 2], [14.7, 2], [29.5, 2], [44, 2], [EDGE - 2.2, 1.99], [EDGE, 1.9]];
const PIPE = [-100, -50, 0, 50, 100].map((d) => { const q = d / 360 * TAU, x = Math.sin(q) * 0.215, y = 1.88 + Math.cos(q) * 0.215; return [CORD + Math.atan2(x, y) / TAU * 360, Math.hypot(x, y)]; });
const SIDE = [[WALL - 1.5, 1.9], [WALL + 1, 1.96], [82, 1.985], [90, 1.99], [98, 1.985], [106 - 1, 1.96], [107.5, 1.9]];
const turn = (sec, d) => sec.map(([a, r]) => [a + d, r]);

export default {
  id: 'gravity_ribbon', label: 'Ribbon Moon', family: 'World effects and gravity', size: [22, 4, 22],
  build(opts = {}) {
    const m = new Model(), id = STYLES[opts.style] ? opts.style : 'lagoon', s = STYLES[id], eight = opts.path === 'eight';
    const { L, at } = route(opts), tiles = Math.max(4, Math.round(L / TILE)), F = [], cut = [], D = { ao: false };
    const nap = eight ? Math.round(tiles / 2) : 0; // the sleepy moon lies at the front of the ring, or on top of the bridge
    for (let i = 0; i < tiles; i++) { // whole tiles, half a tile early so that the moon is centred; more steps where the band bends more
      const f = (v) => at((v - 0.5) * L / tiles); let bend = 0; for (let q = 0; q < 4; q++) bend += f(i + q / 4).T.angleTo(f(i + (q + 1) / 4).T);
      const n = clamp(Math.round(bend / (eight ? 0.115 : 0.092)), 3, 7); cut.push(F.length); for (let q = 0; q < n; q++) F.push({ ...f(i + q / n), v: i + q / n });
    }
    cut.push(F.length); F.push({ ...F[0], v: tiles });
    const mat = (tex, glow) => M(0xffffff, { tex, glow }), top = mat(topTex(id, s), 0.28);
    const day = [sweep(F.slice(cut[nap], cut[nap + 1] + 1), RIBBON, 1), sweep(F.slice(0, cut[nap] + 1), RIBBON, 1), sweep(F.slice(cut[nap + 1]), RIBBON, 1)];
    m.add(day[0], mat(moonTex(id, s, eight ? 0 : 0.04), 0.28), D); for (const g of day.slice(1)) if (g.attributes.position.count) m.add(g, top, D);
    m.add(sweep(F, turn(RIBBON, 180), 1), mat(underTex(id, s), 0.8), D);
    for (const k of [0, 180]) m.add(sweep(F, turn(SIDE, k), 1), mat(wallTex(id, s), 0.42), D);
    for (const c of [PIPE, mirror(PIPE, 180), turn(PIPE, 180), mirror(PIPE, 360)]) m.add(sweep(F, c, 4), mat(cordTex(id, s), 0.42), D);
    return m.done({ ao: 0 });
  },
  variants: [
    { label: 'Ring, lagoon', opts: { path: 'ring', style: 'lagoon' } }, { label: 'Ring, sherbet', opts: { path: 'ring', style: 'sherbet' } }, { label: 'Ring, midnight', opts: { path: 'ring', style: 'midnight' } },
    { label: 'Figure eight, lagoon', opts: { path: 'eight', style: 'lagoon' } }, { label: 'Longest ring', opts: { path: 'ring', style: 'sherbet', lengthFactor: 1.5 } },
  ],
  // A round bar for each short stretch, end to end along the band.
  hitbox: (opts = {}) => {
    const { L, at } = route(opts), n = Math.round(L / 1.6), out = [];
    for (let i = 0; i < n; i++) {
      const f = at(i / n * L), h = at((i + 1) / n * L), a = f.p, b = h.p, d = b.clone().sub(a), l = d.length() + 2.2 * R * Math.tan(f.T.angleTo(h.T) / 2), // long enough to meet its neighbour on the outside of the bend
        mid = a.add(b).multiplyScalar(0.5).lerp(at((i + 0.5) / n * L).p, 0.6); d.normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d));
      out.push({ type: 'cylinder', size: [R, l], pos: mid.addScaledVector(d, -l / 2).toArray(), rot: [e.x, e.y, e.z], ...(i ? {} : { note: 'the whole band is solid and walkable, on every side' }) });
    }
    return out;
  },
  notes: 'A fat candy ribbon sewn into a loop in the sky. A stitched hem and a striped candy cord mark every edge, the shooting stars show which way the band runs, and stars and moons are painted 2 metres apart. One moon on the whole loop is asleep. Pip can walk on every side of it: the blue ribbon on top, the quilted one underneath, and the pink walls between. The figure eight, the loop length and the three palettes all still work. Nothing moves and the whole band is solid.',
};
