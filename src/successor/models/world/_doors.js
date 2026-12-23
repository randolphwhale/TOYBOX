// The door carpenter's shared bench: link_door and locked_door are made from these, so they look like cousins.
import { M, V3, rbox, TAU, paint, skinGrid, extrude, lathe, ball, cyl, circlePts, rng, shiftUV } from '../worldkit.js';

// One white painted-wood material for everything timber; the colour comes from `tone`, so a whole door is one draw call per node.
// The grain is broader and quieter than TEX.wood, so bright paint stays bright.
const grain = () => paint('door_grain', 256, 256, [1, 2], (g, w, h) => {
  g.fillStyle = '#fffdf9'; g.fillRect(0, 0, w, h); const R = rng(31); g.lineCap = 'round'; g.filter = 'blur(1.5px)';
  for (let i = 0; i < 17; i++) { const x = R() * w, a = R() * TAU, amp = 3 + R() * 6; g.strokeStyle = i % 4 ? `rgba(150,84,50,${0.09 + R() * 0.12})` : 'rgba(255,255,255,0.8)'; g.lineWidth = 4 + R() * 9;
    for (const o of [-w, 0, w]) { g.beginPath(); for (let y = -16; y <= h + 16; y += 16) g.lineTo(x + o + Math.sin(y / h * TAU + a) * amp, y); g.stroke(); } }
  g.filter = 'none';
});
export const timber = () => M(0xffffff, { tex: grain() });

// Chunky timber swept along a flat (x, y) path. rows: [x, y, half width, half depth]; r = edge radius. Rounded ends, never stretched.
export function beam(rows, r = 0.07, { steps = 2 } = {}) {
  const N = rows.length, dir = (i) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const R = rows.map((q, i) => [...q, ...dir(i), 0]), end = (q, s) => [[0, r], [0.3 * r, 0.3 * r], [r, 0]].map(([d, k]) => [q[0] + q[4] * d * s, q[1] + q[5] * d * s, q[2], q[3], q[4], q[5], k]);
  const all = [...end(R[0], 1), ...R.slice(1, -1), ...end(R[N - 1], -1).reverse()], sec = [];
  for (let c = 0; c < 4; c++) for (let k = 0; k <= steps; k++) { const a = (c + k / steps) * Math.PI / 2; sec.push([[1, -1, -1, 1][c], [1, 1, -1, -1][c], Math.cos(a), Math.sin(a)]); }
  return skinGrid(sec.length, all.length - 1, (u, v) => { const q = all[Math.round(v * (all.length - 1))], s = sec[Math.round(u * sec.length) % sec.length], k = q[6], e = Math.max(0.004, r - k);
    const w = s[0] * (q[2] - r) + s[2] * e, d = s[1] * (q[3] - r) + s[3] * e; return V3(q[0] + q[5] * w, q[1] - q[4] * w, d); }, { capA: true, capB: true });
}
// Upright boards filling a leaf from x0 to x1. top(x) = height of the leaf there (flat or arched).
export function boards(m, node, { x0, x1, y0, top, z, thick, pitch = 0.36, tones, seed = 1, arc = 5 }) {
  const n = Math.max(2, Math.round((x1 - x0) / pitch)), p = (x1 - x0) / n, R = rng(seed);
  for (let i = 0; i < n; i++) { const a = x0 + i * p - 0.002, b = x0 + (i + 1) * p + 0.002, o = [[a, y0, 0.03], [b, y0, 0.03]]; for (let k = 0; k <= arc; k++) { const x = b + (a - b) * k / arc; o.push([x, top(x), k === 0 || k === arc ? 0.03 : 0]); }
    m.add(shiftUV(extrude(o, thick, { bevel: 0.03, steps: 2, bseg: 1 }), R() * 3, R() * 5), timber(), { in: node, p: [0, 0, z + ((i % 2) - 0.5) * 0.012], tone: tones[i % tones.length] }); }
}
// Domed rivet facing +Z or -Z
export const rivet = (r = 0.06) => { const g = lathe([[r, 0], [r * 0.94, r * 0.3, r * 0.2], [0, r * 0.62]], { seg: 8, fillet: r * 0.2, steps: 1, cos: -1 }); return g.rotateX(Math.PI / 2); };
// Barrel hinge standing on the pivot line (x = z = 0) with a flat arm reaching over the leaf. zl = leaf surface in front of which the arm lies
export function hinge(m, node, mat, y, s, { len = 0.62, zl, tone, h = 0.2 }) {
  m.add(cyl(0.075, 0.075, h + 0.1, { seg: 8, bevel: 0.025 }), mat, { in: node, p: [0, y - h / 2 - 0.05, 0], tone });
  m.add(ball(0.06, 7, 4), mat, { in: node, p: [0, y + h / 2 + 0.07, 0], tone });
  m.add(rbox(0.1, h * 0.9, 0.09 - zl, 0.02, { seg: 1 }), mat, { in: node, p: [s * 0.05, y - h * 0.45, zl / 2 + 0.005], tone }); // knuckle from the pin back to the arm
  const arm = [[0, -h * 0.5, 0.02], [len * 0.7, -h * 0.3, 0.05], [len * 0.82, -h * 0.55, 0.06], [len, 0, 0.05], [len * 0.82, h * 0.55, 0.06], [len * 0.7, h * 0.3, 0.05], [0, h * 0.5, 0.02]].map(([x, q, r]) => [x * s, q, r]); if (s < 0) arm.reverse();
  m.add(extrude(arm, 0.07, { bevel: 0.022, steps: 2, bseg: 1 }), mat, { in: node, p: [0, y, zl + 0.02], tone });
  m.add(rivet(0.045), mat, { in: node, p: [s * len * 0.38, y, zl + 0.05], tone });
}
// Round carved medallion both doors wear on the top of the frame (a star for "level", a key for "needs a key")
export function medallion(m, x, y, z, r, { rim, face }) {
  m.add(extrude(circlePts(r, 20), z * 2 + 0.12, { bevel: 0.04, bseg: 2 }), timber(), { p: [x, y, 0], tone: rim }); // one peg right through the beam
  for (const s of [1, -1]) { m.add(lathe([[r * 0.77, 0], [r * 0.77, 0.05], [0, 0.05]], { seg: 18, fillet: 0.015, steps: 1 }).translate(0, -0.025, 0).rotateX(Math.PI / 2 * s),  timber(), { p: [x, y, s * (z + 0.055)], tone: face }); }
}
