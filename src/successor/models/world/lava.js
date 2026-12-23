import { THREE, Model, M, paint, rbox, ball, rng, sstep, clamp } from '../worldkit.js';
// Second round, plain: a thick orange slab with a few big round pools of heat, and fat bubbles.
const TILE = 8, A = [0xf2, 0x44, 0x1a], B = [0xff, 0x7e, 0x1c], D = [0xff, 0xc4, 0x34];
// Flat orange, one amber band, yellow hearts: a handful of soft round pools that melt into each other. Eight metres to a repeat.
const lavaTex = () => paint('lava2', 256, 256, TILE, (g, w) => {
  const P = [[0.2, 0.22, 0.15], [0.42, 0.3, 0.1], [0.75, 0.15, 0.12], [0.68, 0.55, 0.17], [0.9, 0.68, 0.09], [0.25, 0.72, 0.14], [0.43, 0.86, 0.1]], im = g.createImageData(w, w), d = im.data;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const X = x / w, Y = y / w, T = Math.PI * 2, xx = X + 0.05 * Math.sin(T * (Y * 2 + X)), yy = Y + 0.05 * Math.sin(T * (X * 2 - Y) + 1); let f = 0; for (const [a, b, r] of P) { let p = Math.abs(xx - a) % 1, q = Math.abs(yy - b) % 1; p = Math.min(p, 1 - p); q = Math.min(q, 1 - q); f += r * r / (p * p + q * q + 0.0042); }
    const u = sstep(1.2, 1.29, f), v = sstep(3.1, 3.28, f), i = (y * w + x) * 4; for (let k = 0; k < 3; k++) { const c = A[k] + (B[k] - A[k]) * u; d[i + k] = c + (D[k] - c) * v; } d[i + 3] = 255; }
  g.putImageData(im, 0, 0);
});
const SIDE = [0.86, 0.42, 0.4]; // sides are the same lava, redder towards the foot
function slab(w, h, d) { // the pattern runs over the lip and down the sides without a break
  const g = rbox(w, h, d, 0.2, { seg: 2 }), p = g.attributes.position, u = g.attributes.uv, c = new Float32Array(p.count * 3).fill(1), per = p.count / 6;
  for (let i = 0; i < p.count; i++) { const f = Math.floor(i / per), x = p.getX(i), y = p.getY(i), z = p.getZ(i), dn = h - y, s = f % 2 ? -1 : 1;
    if (f < 2) u.setXY(i, s * (w / 2 + dn), -z); else if (f < 4) u.setXY(i, x, -z); else u.setXY(i, x, -s * (d / 2 + dn));
    if (f !== 2) { const k = clamp(dn / Math.min(h, 0.5)); for (let j = 0; j < 3; j++) c[i * 3 + j] = 1 + (SIDE[j] - 1) * k; } }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const POP = 3.2;
export default {
  id: 'lava', label: 'Lava Pool', family: 'Hazards', size: [4, 0.9, 4],
  build(opts = {}) {
    const [w, h, d] = opts.size || [4, 0.9, 4], m = new Model(), R = rng((opts.seed || 2) * 13), long = w >= d, n = w * d < 6 ? 1 : 3;
    m.add(slab(w, h, d), M(0xffffff, { kind: 'glow', tex: lavaTex() }), { ao: false });
    for (let i = 0; i < n; i++) { const r = Math.min(0.42, Math.min(w, d) * 0.14) * [1, 0.72, 0.85][i], a = n > 1 ? (i - 1) * 0.3 + (R() - 0.5) * 0.08 : 0.12, b = n > 1 ? [0.2, -0.24, 0.12][i] : -0.1;
      const q = m.node('bubble' + i, [(long ? a : b) * w, h - 0.02, (long ? b : a) * d]); m.add(ball(r, 10, 6), M(0xffa52a, { kind: 'gloss', glow: 0.45, reflect: 0.05 }), { in: q, ao: false, shadow: false }); }
    return m.done({ ao: 0 });
  },
  animate(group, t) { // the pattern creeps along (whole tiles, so it loops) and the bubbles swell, wobble and pop
    const x = lavaTex(); if (x) x.offset.set((t * 0.02) % 1, (t * 0.03) % 1);
    for (let i = 0; i < 3; i++) { const q = group.getObjectByName('bubble' + i); if (!q) continue; const k = (((t / POP + i * 0.37) % 1) + 1) % 1, s = k < 0.86 ? sstep(0, 0.6, k) + 0.18 * sstep(0.7, 0.86, k) : 0, j = 0.06 * Math.sin(k * 45) * s;
      q.visible = s > 0.02; q.scale.set(s - j, Math.max(0.01, s * 0.85 + j), s - j); }
  },
  variants: [
    { label: 'Normal, 4 x 4', opts: {} }, { label: 'Small, 2 x 2', opts: { size: [2, 0.6, 2] } }, { label: 'Long channel, 3 x 16', opts: { size: [3, 0.9, 16] } },
    { label: 'Lake, 12 x 12', opts: { size: [12, 0.9, 12] } }, { label: 'Deep, 4 x 2.5 x 4', opts: { size: [4, 2.5, 4] } },
  ],
  hitbox: (o = {}) => { const [w, h, d] = o.size || [4, 0.9, 4]; return [{ type: 'box', size: [w, h - 0.05, d], pos: [0, 0, 0], sensor: true, hurts: true, note: 'not solid: you sink in, it burns and hops you out' }]; },
  notes: 'Thick orange lava with a few big glowing pools of heat drifting across it, and fat bubbles that swell and pop. Touching any of it burns. The pattern keeps its size, so a pool can be any size.',
};
