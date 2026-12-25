import { M, THREE, css, extrude, paint, rng, softBlobs, wrapDraw } from '../worldkit.js';
import { crisp, lay, solid } from './_gates_craft.js';
// The stone of an ancient temple, shared by the Level Door and the Star Gate: big worn blocks with a corner knocked off here and there,
// weathered sandstone, and one chiselled band of square spirals. The blocks stand on a darker core, so the gaps between them have real depth.
export const SAND = 0xf0dcae, CORE = 0x8f7350;
const TILE = 2; // metres of stone in one picture
const weather = () => paint('r3templestone', 512, 512, TILE, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  softBlobs(g, w, h, 11, 26, 40, 105, ['#c9a86a', '#d8b880', '#a9a07c'], 0.2); softBlobs(g, w, h, 5, 14, 30, 70, ['#fffdf0'], 0.35);
  const R = rng(23);
  // the stone has flaked: flat angular patches, a shade darker or lighter than their neighbours, and a few small chips lit on the lower lip
  const flake = (x, y, r, k, c, a) => { const n = 5 + Math.floor(R() * 3), t = R() * 6, q = Array.from({ length: n }, (_, i) => { const e = t + i / n * Math.PI * 2, l = r * (0.65 + R() * 0.5); return [x + Math.cos(e) * l * k, y + Math.sin(e) * l]; }); wrapDraw(g, w, h, () => { g.fillStyle = css(c, a); g.beginPath(); q.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.fill(); }); return q; };
  for (let i = 0; i < 30; i++) flake(R() * w, R() * h, 22 + R() * 38, 1.25, i % 3 ? '#a98c58' : '#fffef4', i % 3 ? 0.13 : 0.3);
  for (let i = 0; i < 9; i++) { const x = R() * w, y = R() * h, r = 5 + R() * 6; flake(x + 1.5, y + 3.5, r, 1.2, '#fffbe8', 0.8); flake(x, y, r * 0.9, 1.2, '#8f7346', 0.5); }
});
// one square spiral, 1 x 1, chiselled: a dark cut with a lit lower edge. It repeats along u.
const SPIRAL = [[0, 0.86], [0.86, 0.86], [0.86, 0.14], [0.2, 0.14], [0.2, 0.62], [0.62, 0.62], [0.62, 0.38], [0.42, 0.38]];
const chisel = () => paint('r3templeband', 128, 128, 0, (g, w, h) => {
  g.fillStyle = '#f4e6c2'; g.fillRect(0, 0, w, h); g.lineCap = 'butt'; g.lineJoin = 'miter';
  const draw = (dx, dy, c, k) => { g.strokeStyle = c; g.lineWidth = k; for (const o of [-1, 0, 1]) { g.beginPath(); SPIRAL.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, (x * 0.92 + o) * w + dx, (0.09 + y * 0.82) * h + dy)); g.lineTo((o + 1.04 * 0 + 0.92 * 0.42) * w + dx, (0.09 + 0.38 * 0.82) * h + dy); g.stroke(); g.beginPath(); g.moveTo((0.78 + o) * w + dx, (0.09 + 0.86 * 0.82) * h + dy); g.lineTo((1.02 + o) * w + dx, (0.09 + 0.86 * 0.82) * h + dy); g.stroke(); } };
  draw(3, 4, '#fffbea', 13); draw(0, 0, '#8a6c42', 13);
});
export const stoneMat = () => solid(M(0xffffff, { tex: weather(), emissive: 0xffd9a0, glow: 0.1, rim: 0.12 }));
export const bandMat = () => solid(M(0xffffff, { tex: chisel(), emissive: 0xffd9a0, glow: 0.1, rim: 0.1, offset: 1 }));
// Stone pictures lie flat on each face, in metres; every block looks at another part of the picture.
export const grained = (g, seed = 0) => { const R = rng(seed * 97 + 3), a = R(), b = R(); return lay(g, (p, n) => { const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z); return z >= x && z >= y ? [a + p.x / TILE, b + p.y / TILE] : x > y ? [a + p.z / TILE, b + p.y / TILE] : [a + p.x / TILE, b + p.z / TILE]; }); };
// The tone of a block: a few nearly equal ones, so a wall reads as many stones.
export const toneOf = (seed, sand = SAND) => { const r = rng(seed * 31 + 7)(); return new THREE.Color(sand).offsetHSL((r - 0.5) * 0.02, -0.05 * r, (r - 0.5) * 0.075).getHex(); };
// Knock corners off an outline (counter-clockwise). `chips` maps a corner's number to how much is gone, in metres.
export const chipped = (pts, chips = {}) => pts.flatMap((p, i) => { const c = chips[i]; if (!c) return [p]; const n = pts.length, a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], to = (q, k) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) / l * k, p[1] + (q[1] - p[1]) / l * k]; }; const A = to(a, c), B = to(b, c * 0.7); return [A, [(A[0] + B[0]) / 2 + (p[0] - (A[0] + B[0]) / 2) * 0.22, (A[1] + B[1]) / 2 + (p[1] - (A[1] + B[1]) / 2) * 0.22], B]; });
export const block = (pts, z0, z1, seed = 0, { chips, bevel = 0.045 } = {}) => grained(crisp(extrude(chipped(pts, chips), z1 - z0, { bevel, round: 0, steps: 1, bseg: 1 })).translate(0, 0, (z0 + z1) / 2), seed);
export const quad = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// A straight chiselled band, facing +z: n spirals over its length.
export function band(x0, y0, x1, y1, z) { const w = x1 - x0, h = y1 - y0, n = Math.max(1, Math.round(w / h)), g = new THREE.PlaneGeometry(w, h).translate((x0 + x1) / 2, (y0 + y1) / 2, z), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * n); return g; }
// The same band bent round an arch, from angle a to b, between two radii.
export function archBand(cy, r0, r1, a, b, z, n, seg = 20) {
  const g = new THREE.PlaneGeometry(1, 1, seg, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const k = u.getX(i), v = u.getY(i), t = b + (a - b) * k, r = r0 + (r1 - r0) * v; p.setXYZ(i, Math.cos(t) * r, cy + Math.sin(t) * r, z); u.setX(i, k * n); } g.computeVertexNormals(); return g;
}
