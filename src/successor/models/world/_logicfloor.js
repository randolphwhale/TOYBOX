// Workbench for the floor pieces of the wooden electronics set (pressure plate, item plate, lever).
// Everything timber shares one material and everything enamel shares another; the colour comes from `tone`.
import { M, THREE, V3, TAU, clamp, mix, sstep, paint, rng, skinGrid, roundPath, smooth, metreUV } from '../worldkit.js';

export const HONEY = 0xf2b35c, HONEY_DARK = 0xd48f42, CREAM = 0xfff1d2, AMBER = 0xf6dfa0, LIT = 0xffdf52, DEEP = 0x5a3a4e;
// broad quiet grain on a nearly white board, along V
const grain = () => paint('logicfloor_grain', 256, 256, [1, 2], (g, w, h) => {
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h); const R = rng(47); g.filter = 'blur(1.4px)';
  for (let i = 0; i < 20; i++) { const x = R() * w, a = R() * TAU, amp = 3 + R() * 6; g.strokeStyle = i % 4 ? `rgba(170,92,40,${0.07 + R() * 0.1})` : 'rgba(255,255,255,0.85)'; g.lineWidth = 4 + R() * 8;
    for (const o of [-w, 0, w]) { g.beginPath(); for (let y = -16; y <= h + 16; y += 16) g.lineTo(x + o + Math.sin(y / h * TAU + a) * amp, y); g.stroke(); } }
  g.filter = 'none';
});
export const wood = () => M(0xffffff, { tex: grain() });
export const enamel = () => M(0xffffff, { kind: 'gloss', reflect: 0.025 });
export const lit = () => M(0xffffff, { kind: 'glow' });

// Squircle outline: half width h (and hz) at angle a, squareness e
export const squircle = (a, h, hz = h, e = 5) => { const s = Math.sin(a), c = Math.cos(a), r = 1 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e); return [s * r * h, c * r * hz]; };
// Turn a side profile [[half width, y, fillet?], ...] round a squircle. Walk the outline from the bottom centre outwards, up and back in:
// the skin always faces outwards that way, open or closed. along: wood grain follows the frame.
export function squareTurn(prof, { seg = 40, e = 5, fillet = 0.03, steps = 2, along = false, cos = 0.4 } = {}) {
  const P = roundPath(prof, fillet, steps, false), pos = [], uv = [], idx = [], w = seg + 1, len = Math.max(1, Math.round(prof.reduce((m, p) => Math.max(m, p[0]), 0) * 7)); let s = 0;
  P.forEach(([h, y], j) => { if (j) s += Math.hypot(h - P[j - 1][0], y - P[j - 1][1]); for (let i = 0; i <= seg; i++) { const [x, z] = squircle(((i % seg) + 0.5) / seg * TAU, Math.max(h, 1e-4), undefined, e); pos.push(x, y, z); along ? uv.push(s, i / seg * len) : uv.push(x, z); } });
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (P[j][0] > 0) idx.push(a, b, d); if (P[j + 1][0] > 0) idx.push(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, cos);
}
// A guard wrapped over one corner of such a frame: the same profile, `t` proud, with ends that dive back in.
export function cornerGuard(prof, corner, { span = 0.36, t = 0.016, seg = 6, e = 5, fillet = 0.03, steps = 2 } = {}) {
  const P = roundPath(prof, fillet, steps, false), n = P.length, a0 = (corner + 0.5) * TAU / 4, pos = [], idx = [];
  for (let j = 0; j < n; j++) { const A = P[Math.max(0, j - 1)], B = P[Math.min(n - 1, j + 1)], dh = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dh, dy) || 1;
    for (let i = 0; i <= seg + 2; i++) { const end = i === 0 || i === seg + 2, k = end ? -0.004 : t, f = clamp((i - 1) / seg), a = a0 + (f - 0.5) * 2 * span; const [x, z] = squircle(a, P[j][0] + dy / l * k, undefined, e); pos.push(x, P[j][1] - dh / l * k, z); } }
  const w = seg + 3; for (let j = 0; j < n - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); metreUV(g); return smooth(g, 0.35);
}
// Press curve for a looping demo: 0 up, 1 down, quick thump down and a springy return
export function thump(t, period, down, up) {
  const c = ((t % period) + period) % period;
  if (c < down) return 0; if (c < up) { const u = (c - down) / 0.13; return u < 1 ? u * u * (3 - 2 * u) : 1 + Math.exp(-(u - 1) * 1.4) * Math.sin((u - 1) * 3) * 0.08; }
  const u = c - up; return u < 0.18 ? 1 - sstep(0, 0.18, u) : -Math.exp(-(u - 0.18) * 9) * Math.sin((u - 0.18) * 24) * 0.12;
}
