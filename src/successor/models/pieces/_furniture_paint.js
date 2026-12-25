// Furniture family: one painter's box, so every piece of furniture is made of the same wood, cloth and metal.
// Each piece paints ONE atlas (128 or 256 px) with these brushes and lays its parts on it with `lay`, so it stays at one or two draw calls.
// The wood is the approved crate's: caramel frames, lighter honey panels, long soft grain, a light painted edge, a dark seam where boards meet.
import { THREE, M, paint, rng, mix } from '../worldkit.js';
export const WOOD = {
  frame: { base: '#b0783e', dark: '#6b3a17', light: '#ffdf9c' }, // posts, rails, legs, rims
  panel: { base: '#dea75f', dark: '#7d4418', light: '#ffe9b4' }, // boards, tops, panels
  deep: { base: '#85502a', dark: '#4a2413', light: '#e0a566' }, // insides, backs, shadowed boards
  pale: { base: '#eccb8f', dark: '#9a6228', light: '#fff4d2' }, // freshly planed tops
};
export const rgba = (hex, a = 1) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
// an atlas picture and its material. fn(g, w, h) draws in pixels, y down.
export const atlas = (key, w, h, fn) => paint('furn:' + key, w, h, 0, fn, { repeat: false });
export const atlasMat = (key, w, h, fn, o = {}) => M(0xffffff, { tex: atlas(key, w, h, fn), glow: 0.1, ...o });
const clip = (g, x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(); g.restore(); };
// long lens-shaped strokes, so both ends fade to a point. along: 'x' | 'y' = the way the grain runs
export function grain(g, x, y, w, h, { wood = WOOD.panel, along = 'x', n = 5, seed = 1, k = 1 } = {}) {
  const r = rng(seed * 131 + 7), len = along === 'x' ? w : h, wide = along === 'x' ? h : w;
  clip(g, x, y, w, h, () => { for (let i = 0; i < n; i++) {
    const c = wide * (i + 0.5 + (r() - 0.5) * 0.5) / n, a = -0.12 * len + r() * len * 0.4, b = a + len * (0.6 + r() * 0.55), bow = (r() - 0.5) * 2.5;
    for (const [lw, al] of [[4.6, 0.06], [3, 0.08], [1.6, 0.09]]) { const p = (u, v) => (along === 'x' ? [x + u, y + v] : [x + v, y + u]); g.fillStyle = rgba(i % 2 ? wood.light : wood.dark, al * k); g.beginPath(); g.moveTo(...p(a, c)); g.quadraticCurveTo(...p(mix(a, b, 0.4), c + bow - lw), ...p(b, c)); g.quadraticCurveTo(...p(mix(a, b, 0.6), c + bow + lw), ...p(a, c)); g.fill(); }
  } });
}
// one wooden member filling a rectangle: base colour, grain, a light worn edge down both long sides
export function timber(g, x, y, w, h, o = {}) {
  const { wood = WOOD.frame, along = 'x', edge = 0.22 } = o; clip(g, x, y, w, h, () => { g.fillStyle = wood.base; g.fillRect(x, y, w, h); }); grain(g, x, y, w, h, { n: Math.max(2, Math.round((along === 'x' ? h : w) / 6)), ...o, wood });
  g.fillStyle = rgba(wood.light, edge); if (along === 'x') { g.fillRect(x, y, w, 1.5); g.fillRect(x, y + h - 1.5, w, 1.5); } else { g.fillRect(x, y, 1.5, h); g.fillRect(x + w - 1.5, y, 1.5, h); }
}
// broad boards side by side in a rectangle, with a seam between each pair. The tone of each board differs a little
export function boards(g, x, y, w, h, { n = 3, wood = WOOD.panel, along = 'y', seed = 1 } = {}) {
  const r = rng(seed * 17 + 3), t = (along === 'y' ? w : h) / n;
  for (let i = 0; i < n; i++) { const R = along === 'y' ? [x + i * t, y, t, h] : [x, y + i * t, w, t]; g.fillStyle = wood.base; g.fillRect(...R); const k = r() - 0.5; g.fillStyle = rgba(k > 0 ? wood.light : wood.dark, Math.abs(k) * 0.28); g.fillRect(...R); grain(g, ...R, { wood, along, n: Math.max(3, Math.round(t / 5)), seed: seed * 10 + i }); }
  for (let i = 1; i < n; i++) along === 'y' ? seam(g, x + i * t, y, x + i * t, y + h, wood) : seam(g, x, y + i * t, x + w, y + i * t, wood);
}
export function seam(g, x0, y0, x1, y1, wood = WOOD.panel) { // soft shadow, dark line, light lip on the far side
  const v = Math.abs(x1 - x0) < Math.abs(y1 - y0), L = (dx, dy, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x0 + dx, y0 + dy); g.lineTo(x1 + dx, y1 + dy); g.stroke(); };
  L(0, 0, rgba(wood.dark, 0.2), 5); L(0, 0, rgba(wood.dark, 0.6), 1.8); L(v ? 2 : 0, v ? 0 : 2, rgba(wood.light, 0.4), 1.1);
}
// soft shade creeping in from the sides of a rectangle: inside corners, under a rim. sides: any of 't', 'r', 'b', 'l'
export function innerShade(g, x, y, w, h, { sides = 'trbl', size = 10, color = '#4a2413', a = 0.45 } = {}) {
  clip(g, x, y, w, h, () => { for (const s of sides) { const q = s === 't' ? g.createLinearGradient(0, y, 0, y + size) : s === 'b' ? g.createLinearGradient(0, y + h, 0, y + h - size) : s === 'l' ? g.createLinearGradient(x, 0, x + size, 0) : g.createLinearGradient(x + w, 0, x + w - size, 0); q.addColorStop(0, rgba(color, a)); q.addColorStop(1, rgba(color, 0)); g.fillStyle = q; g.fillRect(x, y, w, h); } });
}
export function vgrad(g, x, y, w, h, stops) { const q = g.createLinearGradient(0, y, 0, y + h); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, y, w, h); } // light above, hue-shifted shade below
// Lay a geometry on a rectangle [x, y, w, h] of a W x H atlas. By default the uv it already has (metres) is fitted to the rectangle;
// pick: (x, y, z, nx, ny, nz) -> [u, v] in 0..1 (v up) chooses a planar mapping instead. Half a pixel of margin stops bleeding.
export function lay(geo, [x, y, w, h], [W, H], pick) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, n = P.count, uv = new Float32Array(n * 2), old = g.attributes.uv; let a = 0, b = 0, c = 1, d = 1;
  for (let i = 0; i < n; i++) { const q = pick ? pick(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : [old.getX(i), old.getY(i)]; uv[i * 2] = q[0]; uv[i * 2 + 1] = q[1]; }
  if (!pick) { a = b = Infinity; c = d = -Infinity; for (let i = 0; i < n; i++) { a = Math.min(a, uv[i * 2]); c = Math.max(c, uv[i * 2]); b = Math.min(b, uv[i * 2 + 1]); d = Math.max(d, uv[i * 2 + 1]); } }
  for (let i = 0; i < n; i++) { const u = (uv[i * 2] - a) / (c - a || 1), v = (uv[i * 2 + 1] - b) / (d - b || 1); uv[i * 2] = (x + 0.5 + u * (w - 1)) / W; uv[i * 2 + 1] = 1 - (y + h - 0.5 - v * (h - 1)) / H; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
