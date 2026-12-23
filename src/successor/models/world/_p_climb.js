import { M, V3, TAU, paint, skinGrid, lathe, roundPath, clamp } from '../worldkit.js';
// Shared by the climbing family (ladder, net, pole, monkey bars, climbing rope, swing rope): one fat plain rope that ends in a round knob,
// and one plump bent bar for every frame, post and rail. Nothing stretches: only the straight runs get longer.
export const ROPE_R = 0.1, KNOB = 0.27; // radius of a hanging rope and of its end knob, in metres
export const num = (v, d, a, b) => clamp(v != null && Number.isFinite(+v) ? +v : d, a, b);
// cream rope: one very soft light and dark lay winding round it, no strands
export const ropeMat = () => M(0xffffff, { tex: paint('rope2', 64, 64, [1, 0.3], (g, w, h) => {
  const d = g.createImageData(w, h), A = [255, 238, 202], B = [246, 214, 160];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = 0.5 + 0.5 * Math.sin((x / w + y / h) * TAU), i = (y * w + x) * 4; for (let k = 0; k < 3; k++) d.data[i + k] = A[k] + (B[k] - A[k]) * s; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); }), glow: 0.16 });
// A rope hanging from y = 0 down to -len, in one skin. Its end is a round knob centred at -len; `knots` are the heights (negative) of more, slimmer knobs.
export function hangingRope(len, { r = ROPE_R, knob = KNOB, knots = [], seg = 8 } = {}) {
  const p = [[0, -len - knob * 0.85], [knob * 0.72, -len - knob * 0.62], [knob, -len], [knob * 0.72, -len + knob * 0.62], [r, -len + knob * 0.95]];
  for (const y of [...knots].sort((a, b) => a - b)) p.push([r, y - 0.17], [r * 1.6, y - 0.11], [r * 1.95, y], [r * 1.6, y + 0.11], [r, y + 0.17]);
  return lathe([...p, [r, 0]], { seg, fillet: 0, cos: 0 });
}
// The rope's hitch round a beam that lies along X: a fat soft roll. Centred on the beam.
export const hitch = (beam) => lathe([[beam * 0.9, -0.22], [beam + 0.07, -0.17], [beam + 0.11, 0], [beam + 0.07, 0.17], [beam * 0.9, 0.22]], { seg: 12, fillet: 0, cos: 0 }).rotateZ(Math.PI / 2);
// Plump bar through points [x, y, thickness = 1] in the XY plane. w = half width in the plane, d = half depth (Z). `domes` rounds both ends.
export function bar(path, w, d = w, { seg = 8, square = 2.6, domes = [true, true] } = {}) {
  const P = path.map(([x, y, k = 1]) => [x, y, k]), cap = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, o = (q, k) => [a[0] + (a[0] - b[0]) / l * q * w, a[1] + (a[1] - b[1]) / l * q * w, a[2] * k]; return [o(0.32, 0.84), o(0.5, 0.45)]; };
  const a = cap(P[0], P[1]), b = cap(P[P.length - 1], P[P.length - 2]); if (domes[0]) P.unshift(a[1], a[0]); if (domes[1]) P.push(...b);
  const n = P.length - 1, f = P.map((p, i) => { const s = P[Math.max(0, i - 1)], e = P[Math.min(n, i + 1)], l = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1; return [-(e[1] - s[1]) / l, (e[0] - s[0]) / l]; });
  return skinGrid(seg, n, (u, v) => { const i = Math.round(v * n), [x, y, k] = P[i], t = (u + 0.5 / seg) * TAU, c = Math.cos(t), s = Math.sin(t), r = k / Math.pow(Math.abs(c) ** square + Math.abs(s) ** square, 1 / square); return V3(x + f[i][0] * c * r * w, y + f[i][1] * c * r * w, s * r * d); }, { capA: true, capB: true });
}
// Path of a one-piece frame: foot, post, round corner, beam, round corner, post, foot. x = half width, y = beam height, r = corner radius. Feet flare.
export function archPath(x, y, r, { splay = 0.05, flare = 0.35, steps = 3 } = {}) {
  const top = roundPath([[-x, 0], [-x, y, r], [x, y, r], [x, 0]], r, steps, false).slice(1, -1), q = Math.min(0.55, y * 0.25);
  return [[-x - splay, 0, 1 + flare], [-x - splay * 0.3, q * 0.45, 1 + flare * 0.3], [-x, q, 1], ...top.map((p) => [...p, 1]), [x, q, 1], [x + splay * 0.3, q * 0.45, 1 + flare * 0.3], [x + splay, 0, 1 + flare]];
}
// Plain round rung between -half and half along X; its ends sit inside the rails.
export const rung = (half, r, seg = 6) => lathe([[r, -half], [r, half]], { seg, fillet: 0, cos: 0 }).rotateZ(Math.PI / 2);
