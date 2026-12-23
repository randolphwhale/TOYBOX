import { THREE, paint, picture, css, TAU } from '../worldkit.js';
import { blend, crisp } from './_gates_craft.js';
// Star Gate helpers: cut-stone stacks, cast-gold turnings, and the one painted sheet that covers all the stone.
const tri = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g; };
// Skin over rings of points (every ring the same count, going round counter-clockwise seen from above), closed with flat caps.
export function skin(R, { capA = true, capB = true } = {}) {
  const o = [], n = R[0].length, q = (a, b, c) => o.push(...a, ...b, ...c), same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-5;
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = R[j][i], b = R[j][(i + 1) % n], c = R[j + 1][i], d = R[j + 1][(i + 1) % n]; if (!same(a, b)) q(a, b, d); if (!same(c, d)) q(a, d, c); }
  const T = R[R.length - 1]; for (let i = 1; i < n - 1; i++) { if (capA) q(R[0][0], R[0][i + 1], R[0][i]); if (capB) q(T[0], T[i], T[i + 1]); }
  return tri(o);
}
// Cut block: rings [y, half width, half depth, corner cut, x shift]; long corners get a flat chamfer.
export const stack = (S, o) => crisp(skin(S.map(([y, w, d, c = 0.03, x = 0]) => [[-w + c, d], [w - c, d], [w, d - c], [w, -d + c], [w - c, -d], [-w + c, -d], [-w, -d + c], [-w, d - c]].map(([a, b]) => [a + x, y, b])), o), 0.3);
// Turned metal: profile [radius, y], `seg` flat or round sides, squash in z.
export const turned = (P, seg = 8, { cos = 0.6, flat = 1, turn = 0, capA = false, capB = false } = {}) => crisp(skin(P.map(([r, y]) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU + turn; return [Math.sin(a) * r, y, Math.cos(a) * r * flat]; })), { capA, capB }), cos);
// Faceted star facing +-Z: thin edge band, raised border, then ten cut facets meeting in one peak on each side.
export function cutStar(R, r, { edge = 0.04, lip = 0.09, peak = 0.2, inset = 0.8 } = {}) {
  const o = [], P = (i, k, z) => { const a = Math.PI / 2 + i / 10 * TAU, q = (i % 2 ? r : R) * k; return [Math.cos(a) * q, Math.sin(a) * q, z]; };
  for (let i = 0; i < 10; i++) {
    const j = i + 1; o.push(...P(i, 1, -edge), ...P(j, 1, -edge), ...P(j, 1, edge), ...P(i, 1, -edge), ...P(j, 1, edge), ...P(i, 1, edge));
    for (const s of [1, -1]) { const A = P(i, 1, s * edge), B = P(j, 1, s * edge), C = P(j, inset, s * lip), D = P(i, inset, s * lip), T = [0, 0, s * peak]; s > 0 ? o.push(...A, ...B, ...C, ...A, ...C, ...D, ...D, ...C, ...T) : o.push(...A, ...C, ...B, ...A, ...D, ...C, ...D, ...T, ...C); }
  }
  return tri(o);
}
// ---- the painted sheet, 512 x 256. Regions in pixels [x, y, w, h].
export const REG = { shaft: [0, 0, 96, 256], beam: [96, 0, 416, 64], sill: [96, 64, 416, 64], block: [96, 128, 112, 64], plain: [96, 192, 112, 64], crest: [208, 128, 176, 128], slot: [384, 128, 40, 128], blue: [424, 128, 88, 128] };
export const at = (k, u, v) => { const [x, y, w, h] = REG[k], c = (a) => Math.max(0.012, Math.min(0.988, a)); return [(x + c(u) * w) / 512, 1 - (y + (1 - c(v)) * h) / 256]; }; // u, v from the lower left
export const FR = [0.24, 0.72]; // where the blue frieze sits on the beam region, from below
export function sheet(stone, trim, gold) {
  const L = blend(stone, 0xfffdf2, 0.65), S1 = blend(stone, 0xb98a8e, 0.3), S2 = blend(stone, 0x8f6578, 0.55), J = blend(stone, 0x6f4a66, 0.72), TL = blend(trim, 0x7fd0ff, 0.42), TD = blend(trim, 0x1b1246, 0.5), GD = blend(gold, 0x9a4a10, 0.55), GL = blend(gold, 0xfff6c0, 0.6);
  return paint(`star_gate:sheet:${stone}:${trim}:${gold}`, 512, 256, 1, (g) => {
    const box = (k, fn) => { const [x, y, w, h] = REG[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const fill = (c, x, y, w, h, a = 1) => { g.fillStyle = css(c, a); g.fillRect(x, y, w, h); };
    const fade = (x0, y0, x1, y1, c, a, x, y, w, h) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, css(c, a)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(x, y, w, h); };
    const chisel = (list, w) => { g.lineCap = 'round'; for (const [x, y, l, c, a, k = 5] of list) { g.strokeStyle = css(c, a); g.lineWidth = k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.32); g.stroke(); } };
    // one dressed block: mauve towards the bottom, thin light on top and left, a few broad tool strokes
    const stoneBlock = (x, y, w, h, tone = 0, strokes = []) => {
      fill(blend(stone, tone > 0 ? L : S1, Math.abs(tone)), x, y, w, h); fade(0, y + h, 0, y + h * 0.35, S1, 0.85, x, y, w, h); fade(x + w, 0, x + w - 14, 0, S1, 0.7, x, y, w, h);
      chisel(strokes.map(([a, b, l, d]) => [x + a * w, y + b * h, l * w, d ? S2 : L, d ? 0.14 : 0.32, 8]));
      fill(L, x + 1, y + 1, w - 2, 3); fill(L, x + 1, y + 1, 2, h - 2, 0.8); fill(S2, x, y + h - 3, w, 3, 0.8); fill(S2, x + w - 2, y, 2, h, 0.55);
    };
    fill(stone, 0, 0, 512, 256);
    box('shaft', (w, h) => { const c = [0, 78, 164, 256], st = [[[0.18, 0.62, 0.3, 0], [0.55, 0.78, 0.24, 1]], [[0.5, 0.4, 0.32, 0], [0.16, 0.72, 0.26, 1]], [[0.2, 0.45, 0.34, 0], [0.5, 0.7, 0.28, 1]]]; for (let i = 0; i < 3; i++) stoneBlock(0, c[i] + 2, w, c[i + 1] - c[i] - 4, [0.25, -0.25, 0.1][i], st[i]); for (const y of c) fill(J, 0, y - 2, w, 4); });
    box('beam', (w, h) => { const y0 = h * (1 - FR[1]), y1 = h * (1 - FR[0]); // x = 0 is the middle of the gate
      stoneBlock(0, 0, w, y0, 0.3); stoneBlock(0, y1, w, h - y1, 0.1); fill(trim, 0, y0, w, y1 - y0); fade(0, y0, 0, y0 + 16, TD, 0.95, 0, y0, w, y1 - y0); fill(TL, 0, y1 - 5, w, 3, 0.8);
      for (const x of [208, 330]) { fill(J, x, 0, 3, y0); fill(L, x + 3, 2, 2, y0 - 4); } for (const x of [150, 268]) { fill(J, x, y1, 3, h - y1); fill(L, x + 3, y1 + 2, 2, h); } });
    box('sill', (w, h) => { const m = 2 / w; stoneBlock(0, 0, w, h, -0.12); for (const x of [92, 230]) { fill(J, x, 0, 3, h); fill(L, x + 3, 2, 2, h); }
      fill(GD, 0, h / 2 - 11, w, 22); fill(gold, 0, h / 2 - 10, w, 19); fill(GL, 0, h / 2 - 10, w, 2); fill(0x33203c, 0, h / 2 - 6.5, w, 13); });
    box('block', (w, h) => stoneBlock(0, 0, w, h, 0.05, [[0.2, 0.55, 0.22, 0], [0.62, 0.62, 0.18, 1]]));
    box('plain', (w, h) => { fill(blend(stone, L, 0.35), 0, 0, w, h); chisel([[14, 40, 26, S1, 0.35], [60, 26, 30, L, 0.8], [70, 54, 22, S1, 0.3]]); });
    box('crest', (w, h) => { fill(blend(stone, L, 0.12), 0, 0, w, h); fade(0, h, 0, h * 0.2, S1, 0.8, 0, 0, w, h); // joints of a ring of cut stones; the hole's middle is the region's middle
      // a carved line follows the outline
      { const X = (x) => w / 2 + x / 3.3 * w, Y = (y) => h / 2 - y / 1.72 * h, pts = [[1.4, -0.64], [1.24, -0.6], [1.0, -0.46], [0.84, -0.2], [0.76, 0.06]]; for (let i = 0; i <= 16; i++) { const a = 0.1 + i / 16 * (Math.PI - 0.2); pts.push([Math.cos(a) * 0.755, Math.sin(a) * 0.755]); } pts.push(...pts.slice(0, 5).map(([x, y]) => [-x, y]).reverse()); g.lineJoin = 'round'; for (const [d, c, k] of [[1.6, L, 2], [0, S2, 2.4]]) { g.strokeStyle = css(c); g.lineWidth = k; g.beginPath(); for (const [x, y] of pts) g.lineTo(X(x), Y(y) + d); g.stroke(); } }
      const cx = w / 2, cy = h / 2, ux = w / 3.3, uy = h / 1.72; g.lineCap = 'butt'; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i + 0.5) / 7 * TAU, e = Math.abs(Math.sin(a) - 0.22) < 0.25 ? 1.1 : 1.6; for (const [d, c, k] of [[0, J, 2.6], [0.045, L, 1.6]]) { g.strokeStyle = css(c); g.lineWidth = k; g.beginPath(); for (const q of [0.55, e]) g.lineTo(cx + Math.cos(a + d) * ux * q, cy + Math.sin(a + d) * uy * q); g.stroke(); } } });
    box('slot', (w, h) => { fill(blend(stone, S1, 0.6), 0, 0, w, h); fill(GD, 6, 0, w - 12, h); fill(gold, 7, 0, w - 14, h); fill(GL, 7, 0, 2, h); fill(0x33203c, 12, 0, w - 24, h); });
    box('blue', (w, h) => { fill(trim, 0, 0, w, h); fade(0, 0, 0, h, TL, 0.4, 0, 0, w, h); });
  });
}
// The number plate: enamel in a gold edge, plain sans serif. A 1 is one straight bar.
export const plate = (n, trim, gold) => picture(`star_gate:n:${n}:${trim}:${gold}`, 128, 64, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(blend(trim, 0x1b1246, 0.55))); q.addColorStop(1, css(trim)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.font = 'bold 66px Arial, Helvetica, sans-serif'; g.textBaseline = 'alphabetic'; const s = String(n), W = [...s].map((c) => (c === '1' ? 13 : g.measureText(c).width)), gap = 7, all = W.reduce((a, b) => a + b, 0) + gap * (s.length - 1), k = Math.min(1, (w - 14) / all), cap = 47;
  const draw = (dx, dy, c) => { g.fillStyle = c; g.save(); g.translate(w / 2 - all * k / 2 + dx, h / 2 + cap / 2 + dy); g.scale(k, 1); let x = 0; [...s].forEach((ch, i) => { ch === '1' ? g.fillRect(x, -cap, 13, cap) : g.fillText(ch, x, 0); x += W[i] + gap; }); g.restore(); };
  draw(0, 3, css(blend(trim, 0x120a30, 0.8))); draw(0, 0, '#fff7da');
});
