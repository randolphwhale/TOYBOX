// Shared by the climbing family (ladder, climb_pole): painted stripes, leaves, rope wraps and straight runs of any length.
import { M, V3, TAU, paint, lathe, tube, ring, ball, shiftUV, skinGrid } from '../worldkit.js';

// Barber-pole stripes. One turn of the skin is u 0..1 (one metre of UV), `lead` = metres climbed per turn. bands: [[colour, share], ...]
export const stripes = (key, lead, bands, starts = 1) => paint('climb_stripe_' + key, 256, 256, [1, lead], (g, w, h) => {
  const sum = bands.reduce((s, b) => s + b[1], 0), step = h / starts; g.fillStyle = bands[0][0]; g.fillRect(0, 0, w, h);
  for (let k = -starts - 1; k <= starts + 1; k++) { let y = k * step; for (const [c, q] of bands) { const t = q / sum * step; g.fillStyle = c; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + h); g.lineTo(w, y + h + t + 0.7); g.lineTo(0, y + t + 0.7); g.fill(); y += t; } }
});
export const toy = (tex = 'paint') => M(0xffffff, { tex, kind: 'gloss', reflect: 0.03 });

// Heights that cut a run into even pieces no longer than `pitch` (and never more than `most` pieces)
export const cuts = (a, b, pitch, most = 48) => { const n = Math.max(1, Math.min(most, Math.ceil((b - a) / pitch))); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };

// Leaf: a folded, pointed little shape lying along +Y, seen from both sides
export function leaf(len = 0.2, wide = 0.05, bend = 0.05) {
  return tube([[0, 0, 0], [0, len * 0.5, bend * 0.25], [0, len, bend]], (v) => wide * Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * v)), 0.8) + 0.004, (v) => 0.013 * (1 - v * 0.6), { seg: 6, rings: 5, up: V3(0, 0, 1), caps: false });
}
// Rope wound n times round an upright of half size rx, rz, centred on height y. Material: mats.rope
export function wraps(m, mat, x, y, z, rx, rz, { n = 3, r = 0.03, tone, square = 3, seg = 5, rings = 14 } = {}) {
  for (let i = 0; i < n; i++) m.add(boxRing(rx + r * 0.55, rz + r * 0.55, r, square, seg, rings), mat, { p: [x, y + (i - (n - 1) / 2) * r * 1.75, z], tone });
}
// Lying band that follows a rounded-square post
export function boxRing(rx, rz, r, square = 3, seg = 6, rings = 14) {
  const pts = Array.from({ length: rings }, (_, i) => { const a = i / rings * TAU, s = Math.sin(a), c = Math.cos(a), q = 1 / Math.pow(Math.pow(Math.abs(s), square) + Math.pow(Math.abs(c), square), 1 / square); return V3(s * q * rx, 0, c * q * rz); });
  return tube(pts, r, r, { closed: true, seg, rings });
}
