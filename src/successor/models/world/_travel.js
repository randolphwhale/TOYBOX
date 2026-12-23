// The travel family (toy railway and post office): gateway_enter, gateway_stand, gateway_edge, gateway_signal.
// One palette: cream card, plum paint, mint light, with a pinch of brass yellow. All small parts share two white materials and take their colour as a `tone`.
import { Model, M, THREE, TAU, mix, rng, clamp, paint, picture, extrude, lathe, starPts, circlePts, roundPath, V2 } from '../worldkit.js';

export const CREAM = 0xfff1d0, CREAM2 = 0xf6dcae, PLUM = 0xb52c93, PLUM2 = 0x8f2377, PLUMLITE = 0xd658b6, MINT = 0x62eebb, MINT2 = 0x36d6a0, BRASS = 0xffc93a, SLEEPY = 0xbcabd4;
export const card = () => M(0xffffff, { tex: 'paint', glow: 0.1, emissive: 0xffd0c0 });          // thick matt card
export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03, glow: 0.05, emissive: 0xffd9d0 }); // painted wood and tin
export const light = () => M(0xffffff, { kind: 'glow' });                                       // lamps, lit parts
// the family is painted a touch brighter than white paper, so cream stays cream on the shaded side
export class Kit extends Model { add(g, mat, o = {}) { const k = mat.type === 'MeshBasicMaterial' ? 1 : 1.3; return super.add(g, mat, { ...o, shade: typeof o.shade === 'function' ? o.shade : (o.shade ?? 1) * k }); } }
export const flatUp = (g) => g.rotateX(-Math.PI / 2);  // an upright outline laid down: its +y points to -z
export const star = (r = 0.14, depth = 0.06, o = {}) => extrude(starPts(r, r * 0.55), depth, { bevel: Math.min(0.02, depth / 3), round: r * 0.16, steps: 1, bseg: 1, ...o });

// slanting stripes in final colours; `m` metres per repeat, both ways, so they run on round corners
export const stripes = (cols, m = 1, key = cols.join('-')) => paint(`travel-stripe-${key}-${m}`, 128, 128, m, (g, w, h) => {
  const n = cols.length; for (let k = -n; k < n * 2; k++) { g.fillStyle = '#' + new THREE.Color(cols[((k % n) + n) % n]).getHexString(); const a = k / n * w, b = (k + 1) / n * w + 0.6; g.beginPath(); g.moveTo(a, 0); g.lineTo(b, 0); g.lineTo(b - w, h); g.lineTo(a - w, h); g.fill(); g.beginPath(); g.moveTo(a + w, 0); g.lineTo(b + w, 0); g.lineTo(b, h); g.lineTo(a, h); g.fill(); }
});
// soft sheet of light: bright mint in the middle, plum at the edge, a few soft stars. UV 0..1
export const veil = () => picture('travel-veil', 256, 192, (g, w, h) => {
  const q = g.createRadialGradient(w / 2, h * 0.55, 8, w / 2, h * 0.55, w * 0.56); for (const [t, c] of [[0, '#ffffff'], [0.22, '#e4fff0'], [0.5, '#9bf5d2'], [0.78, '#8fc4e6'], [1, '#c98ae0']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const R = rng(8); g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 16; i++) { const x = R() * w, y = R() * h, r = 4 + R() * 6; g.beginPath(); starPts(r, r * 0.45).forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](x + p[0], y + p[1])); g.fill(); }
});
// flat shape with its picture stretched over it once
export function sheet(outline, w, h, y0 = 0) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => V2(p[0], p[1])))), P = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, P.getX(i) / w + 0.5, (P.getY(i) - y0) / h); return g;
}
// boot print, toes to -z, lying at y = 0: a fat sole and a heel. k = length in metres. side -1 left, 1 right
export function bootprint(k = 0.5, side = 1, h = 0.05) {
  const sole = [[-0.15, -0.06], [0.11, -0.06], [0.19, 0.2], [0.21, 0.38], [0.08, 0.54], [-0.1, 0.52], [-0.21, 0.34], [-0.19, 0.16]].map(([x, y]) => [x * k * side * 1.2, y * k, 0.07 * k]), heel = [[-0.14, -0.46], [0.11, -0.46], [0.13, -0.13], [-0.16, -0.13]].map(([x, y]) => [x * k * side * 1.2, y * k, 0.09 * k]);
  return [sole, heel].map((o) => { const g = flatUp(extrude(side < 0 ? o.reverse() : o, h, { bevel: Math.min(0.018, h * 0.4), steps: 1, bseg: 1 })); return g.translate(0, h / 2, 0); });
}
// ticket: a rectangle with a round bite out of each corner, u across, v along (0..len)
export function ticketPts(hw, len, bite = 0.09, gap = 0.012, n = 3) {
  const o = [], arc = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 - i / n * Math.PI / 2; o.push([cx + Math.cos(a) * bite, cy + Math.sin(a) * bite, 0]); } };
  arc(-hw, gap, Math.PI / 2); arc(hw, gap, Math.PI); arc(hw, len - gap, Math.PI * 1.5); arc(-hw, len - gap, TAU); return o;
}
// little suitcase, upright on y = 0, front to +z
export function suitcase(m, mat, w, h, d, col, trim, at, turn = 0) {
  const o = { p: at, r: [0, turn, 0] }, on = (g, tone) => m.add(g, mat, { ...o, tone });
  const body = extrude([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], d, { bevel: 0.045, round: 0.09, steps: 2, bseg: 1 }); on(body, col);
  on(extrude([[-w / 2 - 0.02, -0.0], [w / 2 + 0.02, 0], [w / 2 + 0.02, h + 0.02], [-w / 2 - 0.02, h + 0.02]], 0.07, { bevel: 0.02, round: 0.1, steps: 2, bseg: 1 }), trim);
  for (const s of [-1, 1]) on(extrude([[s * w * 0.27 - 0.045, -0.0], [s * w * 0.27 + 0.045, 0], [s * w * 0.27 + 0.045, h + 0.03], [s * w * 0.27 - 0.045, h + 0.03]], d + 0.05, { bevel: 0.02, round: 0.02, steps: 1, bseg: 1 }), trim);
  on(extrude([[-0.13, h], [0.13, h], [0.13, h + 0.12], [-0.13, h + 0.12]], 0.07, { bevel: 0.02, round: 0.05, steps: 2, bseg: 1, holes: [[[-0.075, h + 0.02], [0.075, h + 0.02], [0.075, h + 0.07], [-0.075, h + 0.07]]] }), trim);
}
