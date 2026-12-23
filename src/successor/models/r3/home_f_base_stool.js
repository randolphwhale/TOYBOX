// A plain stool: three tapered legs joined by one ring, a round wooden seat with a crisp bevel, and one round cloth cushion, sewn from a lower
// and an upper piece and drawn in by a button. Node: `cushion` (pivot on the seat, squash its scale y).
import { THREE, Model, TAU, lathe, clamp, sstep, smooth, tint } from '../worldkit.js';
import { WOOD, rgba, atlasMat, vgrad, lay } from './_furniture_paint.js';

const S = 256, SEAT = 0.44; // top of the wood: Pip's soles pass just above it
const CLOTH = { rose: { base: '#f0606a', dark: '#a0204e' }, moon: { base: '#4a74dc', dark: '#2a2f86' }, lilac: { base: '#a681e4', dark: '#5c319c' } };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
// a colour a maker picks and its shade, which leans towards purple-red
const shades = (c, h) => { const q = hsl(c); return { base: c, dark: hex(tint(c, -0.45 * q.l, 0.02, q.h > 0.4 && q.h < 0.9 ? h : -h)) }; };
const look = (opts) => {
  const c = opts.colors || {}, k = CLOTH[opts.color] ? opts.color : 'rose', w = c.wood;
  return { key: [k, w, c.cushion].join(','), cloth: c.cushion ? shades(c.cushion, 0.03) : CLOTH[k], frame: w ? shades(hex(tint(w, -0.24 * hsl(w).l)), 0.02) : WOOD.frame, panel: w ? { ...shades(w, 0.02), light: hex(tint(w, 0.45 * (1 - hsl(w).l))) } : WOOD.panel };
};

// ---- the atlas: [x, y, w, h] in pixels
const R = { top: [0, 0, 128, 128], wall: [128, 0, 128, 64], button: [128, 64, 32, 32], under: [160, 64, 32, 32], ring: [192, 64, 64, 32], edge: [128, 96, 128, 32], seat: [0, 128, 128, 128], leg: [128, 128, 64, 128] };
const fill = (g, [x, y, w, h], c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
// one long grain stroke, pointed at both ends
function stroke(g, c, x0, y0, x1, y1, bow, wide, a = 0.3) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
  g.fillStyle = rgba(c, a); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + nx * (bow + wide), my + ny * (bow + wide), x1, y1); g.quadraticCurveTo(mx + nx * (bow - wide), my + ny * (bow - wide), x0, y0); g.fill();
}
function drawAtlas(g, { cloth: c, frame: f, panel: n }) {
  { const [x, y, w, h] = R.top, m = x + w / 2, k = y + h / 2; fill(g, R.top, c.base); const q = g.createRadialGradient(m, k, w * 0.06, m, k, w * 0.27); q.addColorStop(0, rgba(c.dark, 0.6)); q.addColorStop(1, rgba(c.dark, 0)); g.fillStyle = q; g.fillRect(x, y, w, h);
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) stroke(g, c.dark, m + i * 7, k + j * 7, m + i * 38, k + j * 38, 0, 4.5, 0.42); } // shade in the dimple, and four soft creases
  { const [x, y, w, h] = R.wall, s = y + h * SEAM; fill(g, R.wall, c.base); vgrad(g, x, s, w, y + h - s, [[0, rgba(c.dark, 0)], [1, rgba(c.dark, 0.1)]]); g.fillStyle = rgba(c.dark, 0.85); g.fillRect(x, s - 1.5, w, 3.5); } // the seam, and the lower piece turning under
  fill(g, R.button, c.base); fill(g, R.button, rgba(c.dark, 0.45));
  fill(g, R.under, n.base); fill(g, R.under, rgba(n.dark, 0.35)); fill(g, R.ring, f.base); fill(g, R.edge, n.base); fill(g, [R.edge[0], R.edge[1], R.edge[2], 15], rgba(n.light, 0.4));
  { const [x, y, w] = R.edge; stroke(g, n.dark, x + 5, y + 26, x + 56, y + 24, 2, 2.4, 0.4); stroke(g, n.dark, x + 68, y + 22, x + 122, y + 24, 2, 2.4, 0.4); } // bevel above, edge below
  { const [x, y, w, h] = R.seat, m = x + w / 2, k = y + h / 2; fill(g, R.seat, n.base); const q = g.createRadialGradient(m, k, w * 0.38, m, k, w * 0.47); q.addColorStop(0, rgba(n.dark, 0.7)); q.addColorStop(1, rgba(n.dark, 0)); g.fillStyle = q; g.beginPath(); g.arc(m, k, w * 0.47, 0, TAU); g.fill(); } // shade under the cushion's edge
  { const [x, y, w, h] = R.leg; fill(g, R.leg, f.base); stroke(g, f.dark, x + 27, y + 24, x + 30, y + h - 14, 3, 2.2); vgrad(g, x, y, w, 26, [[0, rgba(f.dark, 0.6)], [1, rgba(f.dark, 0)]]); } // shade under the seat
}

// ---- the cushion
const SEG = 24, SEAM = 0.42; // SEAM = where the seam lies on the wall picture, from its top
// [radius, height]: a dome with a shallow dimple where the button pulls it in.
// The game holds Pip's trousers 5 cm above the seat height it is given, so its definition should say seat: { y: 0.57 }: that rests him on the cushion
const LOWER = [[0.208, 0], [0.227, 0.02], [0.236, 0.05]], SHOULDER = [[0.236, 0.05], [0.221, 0.1]];
const TOP = [[0.221, 0.1], [0.178, 0.142], [0.115, 0.167], [0.066, 0.163], [0.036, 0.148]];
function sheet(grids) { // rows of points [x, y, z, px, py], bottom row first, smoothed as one
  const pos = [], uv = [], put = (p) => { pos.push(p[0], p[1], p[2]); uv.push(p[3] / S, 1 - p[4] / S); };
  for (const rows of grids) for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < SEG; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1]; for (const p of [a, b, d, a, d, c]) put(p); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, -1);
}
const ringRows = (P, uv) => P.map(([r, y], j) => Array.from({ length: SEG + 1 }, (_, i) => { const a = i / SEG * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r, ...uv(i / SEG, j / (P.length - 1), a, r)]; }));
const onWall = (v0, v1) => (u, v) => [R.wall[0] + 1 + u * (R.wall[2] - 2), R.wall[1] + 1 + (v0 + (v1 - v0) * v) * (R.wall[3] - 2)];
const onTop = (u, v, a, r) => [64 + Math.sin(a) * r / 0.224 * 63, 64 + Math.cos(a) * r / 0.224 * 63];
const cushion = () => [sheet([ringRows(LOWER, onWall(1, SEAM))]), sheet([ringRows(SHOULDER, onWall(SEAM, 0)), ringRows(TOP, onTop)])]; // two pieces of cloth, so the seam between them stays an edge

const LEG = { top: 0.142, foot: 0.215, len: 0.4, up: 0.41 }, lean = Math.atan2(LEG.foot - LEG.top, LEG.len), RING = 0.17;
const A = [S, S], turned = (prof, seg) => lathe(prof, { seg, fillet: 0, cos: 0.8 });

export default {
  id: 'home_f_base_stool', label: 'Stool', family: 'Furniture', size: [0.5, 0.6, 0.5],
  palette: [{ key: 'wood', label: 'Wood', design: '#dea75f' }, { key: 'cushion', label: 'Cushion', design: '#f0606a' }],
  build(opts = {}) {
    const L = look(opts), mat = atlasMat('stool2:' + L.key, S, S, (g) => drawAtlas(g, L), { glow: 0.14 }), m = new Model();
    const leg = lay(lathe([[0, 0], [0.024, 0], [0.036, LEG.up]], { seg: 8, fillet: 0, cos: 0.6 }).rotateY(Math.PI), R.leg, A, (x, y, z) => [(Math.atan2(x, z) / TAU + 1.5) % 1, y / LEG.up]); // the seam of the picture faces inwards
    { const P = leg.attributes.position, sole = Array.from({ length: P.count }, (_, i) => P.getY(i) < 1e-4); leg.rotateX(-lean).translate(0, 0, LEG.foot); sole.forEach((b, i) => { if (b) P.setY(i, 0); }); } // splayed, but standing flat
    for (let i = 0; i < 3; i++) m.add(leg, mat, { r: [0, (i * 2 + 1) * TAU / 6, 0] });
    { const r = LEG.foot - (LEG.foot - LEG.top) * RING / LEG.len - 0.008, h = 0.016, w = 0.011; m.add(lay(turned([[r - w, RING - h], [r + w, RING - h], [r + w, RING + h], [r - w, RING + h], [r - w, RING - h]], 24), R.ring, A), mat); }
    m.add(lay(turned([[0, 0.388], [0.247, 0.388]], 24), R.under, A, (x, y, z) => [x / 0.5 + 0.5, z / 0.5 + 0.5]), mat);
    m.add(lay(turned([[0.247, 0.388], [0.247, SEAT - 0.012], [0.235, SEAT]], 24), R.edge, A, (x, y, z) => [Math.abs(Math.atan2(x, z)) / Math.PI, y < 0.4 ? 0 : y > SEAT - 0.006 ? 1 : 0.5]), mat);
    m.add(lay(turned([[0.235, SEAT], [0.14, SEAT]], 24), R.seat, A, (x, y, z) => [x / 0.48 + 0.5, 0.5 - z / 0.48]), mat);
    const c = m.node('cushion', [0, SEAT, 0]); for (const g of cushion()) m.add(g, mat, { in: c, ao: false });
    m.add(lay(lathe([[0.042, 0.15], [0.041, 0.161], [0.033, 0.168], [0, 0.17]], { seg: 8, fillet: 0, cos: 0.6 }), R.button, A), mat, { in: c, ao: false });
    return m.done({ ao: 0.35, reach: 0.12 });
  },
  animate(g, t) { // somebody lands on it every 2.6 s
    const p = ((t % 2.6) + 2.6) % 2.6, q = Math.max(0, p - 0.1), k = -sstep(0, 0.1, p) * Math.exp(-4.2 * q) * Math.cos(12 * q) * (1 - sstep(1.8, 2.5, p)), c = g.getObjectByName('cushion');
    if (c) c.scale.set(1 - k * 0.1, clamp(1 + k * 0.4, 0.4, 1.4), 1 - k * 0.1);
  },
  variants: [{ label: 'Rose cushion', opts: { color: 'rose' } }, { label: 'Moon cushion', opts: { color: 'moon' } }, { label: 'Lilac cushion', opts: { color: 'lilac' } }],
  hitbox: [
    { type: 'cylinder', size: [0.23, SEAT], pos: [0, 0, 0], note: 'legs, ring and seat' },
    { type: 'cylinder', size: [0.22, 0.168], pos: [0, SEAT, 0], bouncy: true, note: 'cushion, a small bounce' },
  ],
  blurb: 'A plain wooden stool with one round cloth cushion, held down by a button. The cord, the pegs, the turned legs and the weave are gone.',
  notes: 'Three plain tapered legs, joined by one ring, carry a round wooden seat. The cushion is sewn from two pieces of cloth with a seam round its widest edge and a button in the middle. The variants differ by colour alone: rose, blue and lilac. The cushion squashes and gives a small bounce when Pip lands on it. For Pip to rest on it, the game definition needs seat: { y: 0.57 }.',
};
