// The hills behind the title until the live level is in, drawn on the picture's own pixels: sky, sun, clouds and three hills with trees.
import { C, fill, flat, face, tone, disc, rr, poly } from '../ui/handheld/style.js';
const hill = (g, c, cx, top, w, H, mat) => { const s = (q) => { q.moveTo(cx - w, H + 4); q.bezierCurveTo(cx - w * 0.55, top - 8, cx + w * 0.55, top - 8, cx + w, H + 4); q.closePath(); }; flat(g, tone(c, 0.28), s); g.save(); g.translate(0, 5); face(g, c, s, mat, { rim: false }); g.restore(); };
const cloud = (g, x, y, k) => { const s = (d) => (q) => { for (const [a, b, r] of [[0, 0, 13], [15, -8, 17], [34, -2, 14], [49, 3, 9]]) { q.moveTo(x + (a + r) * k, y + b * k + d); q.arc(x + a * k, y + b * k + d, r * k, 0, 7); } q.rect(x, y + d, 49 * k, 12 * k); }; flat(g, '#cfe9f8', s(3)); flat(g, '#ffffff', s(0)); };
const tree = (g, x, y, k) => { fill(g, '#8f5a34', rr(x - 3 * k, y - 13 * k, 6 * k, 15 * k, 2)); fill(g, '#3c8f3a', disc(x, y - 24 * k, 15 * k)); face(g, '#58b548', disc(x, y - 26 * k, 14 * k)); flat(g, '#7fd05f', disc(x - 4 * k, y - 31 * k, 6 * k)); };
export function hills(g, W, H, k) { // k: the slow clock of the menus (four steps a second)
  flat(g, '#8fd2f7', (q) => q.rect(0, 0, W, H)); for (let i = 0; i < 5; i++) flat(g, ['#9ad8fa', '#a8def9', '#b9e6fa', '#cbeefb', '#dcf5fb'][i], (q) => q.rect(0, H * (0.2 + i * 0.11), W, H));
  const sx = W * 0.84, sy = H * 0.2; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + k * 0.02; flat(g, '#ffe27a', poly([sx + Math.cos(a - 0.13) * 34, sy + Math.sin(a - 0.13) * 34], [sx + Math.cos(a) * 46, sy + Math.sin(a) * 46], [sx + Math.cos(a + 0.13) * 34, sy + Math.sin(a + 0.13) * 34])); } fill(g, C.goldDark, disc(sx, sy + 1.5, 28)); face(g, C.gold, disc(sx, sy, 28));
  [[0.1, 0.16, 1], [0.44, 0.09, 0.75], [0.66, 0.34, 0.9], [0.9, 0.42, 0.7]].forEach(([x, y, s], i) => cloud(g, ((x * W + k * (0.35 + i * 0.12)) % (W + 120)) - 70, Math.round(y * H), s));
  hill(g, '#8fd86a', W * 0.16, H * 0.62, W * 0.62, H, 'leaves'); tree(g, W * 0.12, H * 0.7, 0.8); tree(g, W * 0.2, H * 0.71, 0.6);
  hill(g, '#6fc455', W * 0.86, H * 0.68, W * 0.66, H, 'dots'); tree(g, W * 0.86, H * 0.75, 1); tree(g, W * 0.78, H * 0.78, 0.7);
  hill(g, '#56ad43', W * 0.5, H * 0.84, W * 0.7, H, 'leaves');
}
