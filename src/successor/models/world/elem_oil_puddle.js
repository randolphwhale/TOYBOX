import { Model, THREE, V3, TAU, skinGrid, clamp, mix, spread } from '../worldkit.js';
// Second round, plain: one plump shiny violet blob with a rainbow sheen patch. Burning puts the shared flame on it.
import { shine } from './_plain.js';
import { addFlame, flickerRow } from './_p_fire.js';
// Outline: a very round box with lazy bulges about 1.3 m apart, so a long slick gets more bulges, not longer ones. s 0..1 -> [x, z]
function outline(w, d) {
  const r = Math.min(w, d) / 2, a = w / 2 - r, b = d / 2 - r, q = r * TAU / 4, L = 4 * (a + b) + 4 * q, n = Math.max(4, Math.round(L / 1.5)), amp = Math.min(0.12, r * 0.11);
  const at = (s) => { let x = s * L, k = 0; const seg = [2 * a, q, 2 * b, q, 2 * a, q, 2 * b, q]; while (k < 7 && x > seg[k]) x -= seg[k++];
    const e = k >> 1, f = seg[k] ? x / seg[k] : 0, hw = e & 1 ? b : a, hd = e & 1 ? a : b, g = k & 1 ? f * TAU / 4 : 0, nx = Math.sin(g), nz = Math.cos(g), v = r - amp + amp * (0.8 * Math.sin(s * TAU * (n - 1) + 0.6) + 0.45 * Math.sin(s * TAU * (n + 1) + 2.2) - 0.2) , px = (k & 1 ? hw : mix(-hw, hw, f)) + nx * v, pz = hd + nz * v, c = [1, 0, -1, 0][e], S = [0, 1, 0, -1][e]; return [px * c + pz * S, -px * S + pz * c]; };
  return { at, L };
}
const ROWS = [[1, 0], [1, 0.05], [0.95, 0.09], [0.86, 0.105], [0.45, 0.115]]; // share of the way out from the spine, height
function pool(w, d) {
  const { at, L } = outline(w, d), seg = clamp(Math.round(L / 0.2), 28, 72), ax = Math.max(0, w - d) / 2, az = Math.max(0, d - w) / 2;
  return skinGrid(seg, ROWS.length - 1, (u, v) => { const [x, z] = at(u), [q, y] = ROWS[Math.round(v * (ROWS.length - 1))], sx = clamp(x, -ax, ax), sz = clamp(z, -az, az); return V3(mix(sx, x, q), y, mix(sz, z, q)); }, { capB: true });
}
// a flat bow of sheen lying on the skin: middle radius r, half width w, tapered to both ends
const bow = (r, w) => { const N = 9, pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = -0.5 + i / N * 2, h = w * Math.sqrt(Math.max(0.02, 1 - (i / N * 2 - 1) ** 4)); for (const q of [r - h, r + h]) pos.push(Math.sin(a) * q, 0, -Math.cos(a) * q); if (i) { const b = i * 2; idx.push(b - 2, b, b - 1, b - 1, b, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
const places = (w, d) => { const long = Math.max(w, d), wide = Math.min(w, d); return spread(long, 2.2).map(({ x, i, n }) => { const o = n > 1 ? (i % 2 ? 0.14 : -0.14) * wide : 0; return w >= d ? [x, o] : [o, x]; }); };
export default {
  id: 'elem_oil_puddle', label: 'Oil Puddle', family: 'Hazards', size: [2, 0.1, 2],
  build(opts = {}) {
    const [w, , d] = opts.size || [2, 0.1, 2], st = opts.state || 'oil', m = new Model(), k = Math.min(1.3, Math.min(w, d) / 2);
    if (st !== 'burnt') { const oil = m.node('oil'), o = { in: oil, ao: false, shadow: false };
      m.add(pool(w, d), shine(0x43239c, { reflect: 0.03, glow: 0.1 }), o);
      if (st === 'oil') for (const [x, z] of places(w, d)) { const p = [x, 0.128, z]; m.add(bow(0.56 * k, 0.085 * k), shine(0xd860e0), { ...o, p }); m.add(bow(0.39 * k, 0.085 * k), shine(0x3fd0d8), { ...o, p }); } }
    if (st === 'burning') for (const j of [0, 1]) { const at = places(w, d).map(([x, z], i) => [x, z, i % 2 ? 0.78 : 1]).filter((q, i) => i % 2 === j); if (at.length) addFlame(m, { name: 'flame' + j, p: [0, 0.122, 0], r: 0.52 * k, h: 1.25 * k, at, seg: 9, rings: 8 }); } // two nodes at most, so any size stays at five draws
    return m.done({ ao: 0 });
  },
  animate(group, t) { group.children.forEach((c, i) => { if (c.name.startsWith('flame')) flickerRow(c, t + i * 0.53); }); },
  variants: [{ label: 'Normal, 2 x 2', opts: {} }, { label: 'Burning', opts: { state: 'burning' } }, { label: 'Long, 6 x 1.6', opts: { size: [6, 0.1, 1.6] } }, { label: 'Big, 5 x 4', opts: { size: [5, 0.1, 4] } }, { label: 'Long, burning', opts: { size: [6, 0.1, 1.6], state: 'burning' } }],
  hitbox: (o = {}) => { const [w, , d] = o.size || [2, 0.1, 2];
    return [{ type: 'box', size: [w * 0.9, 0.12, d * 0.9], pos: [0, 0, 0], sensor: true, note: 'touch only: slippery to walk through' }, ...(o.state === 'burning' ? [{ type: 'box', size: [w * 0.84, 0.9, d * 0.84], pos: [0, 0, 0], sensor: true, hurts: true, note: 'fire, only while burning' }] : [])]; },
  notes: 'One plump, shiny violet blob with a patch of rainbow sheen. You walk through it and slip. Any flame sets it alight, and fat flames dance on it until it is used up.',
};
