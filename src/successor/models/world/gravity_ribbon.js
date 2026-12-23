// Second round, plain: one smooth round band bent into a loop, one calm colour, with a pale edge along both sides.
// The walked surface is the old one: 2 m from the centre line all the way round. The path is the same formula as MoonPath in src/play/surfaceMoon.js.
import { Model, V3, TAU, THREE, clamp, mix } from '../worldkit.js';
import { shine, GRAPE } from './_plain.js';
import { PINK, TEAL } from './_p_gravity.js';
const R = 2, EDGE = 0.14, AROUND = 8; // band radius; half the edge's width in radians; faces round the top (and the bottom) between the edges
const STYLES = { lagoon: [TEAL, 0xfff0c4], sherbet: [PINK, 0xfff0c4], midnight: [GRAPE, 0xffd23c] };
const point = (o, t) => { const a = t * TAU, l = clamp(+o.lengthFactor || 1, 0.9, 1.5); return o.path === 'eight' ? V3(14 * l * Math.sin(a), 6 - 4 * Math.cos(a), 9 * Math.sin(2 * a)) : V3(9 * l * Math.sin(a), R, 9 * Math.cos(a)); };
// Frame at t (0 to 1): centre p, tangent T, side S, up U. It never twists: U always leans to the sky.
const frame = (o, t) => { const T = point(o, t + 1e-4).sub(point(o, t - 1e-4)).normalize(), U = V3(0, 1, 0).addScaledVector(T, -T.y).normalize(); return { p: point(o, t), T, U, S: T.clone().cross(U) }; };
// n places along the loop, closer together where it bends, so every bend is equally round.
function places(o, n, bend = 1) {
  const K = 1440, F = Array.from({ length: K + 1 }, (_, i) => frame(o, i % K / K)), sum = [0];
  for (let i = 1; i <= K; i++) { const d = F[i].p.distanceTo(F[i - 1].p), k = F[i].T.angleTo(F[i - 1].T) / d; sum.push(sum[i - 1] + d * (bend ? Math.sqrt(k * (1 + k * R)) + 0.03 : 1)); }
  const out = []; let j = 0; for (let i = 0; i < n; i++) { const s = i / n * sum[K]; while (sum[j + 1] < s) j++; out.push((j + (s - sum[j]) / (sum[j + 1] - sum[j])) / K); } return { at: out, length: sum[K] };
}
// Skin between two angles round the band (0 = top, a quarter turn = the outside edge).
function skin(o, at, from, to, seg) {
  const pos = [], nor = [], uv = [], idx = [], n = at.length, w = seg + 1, r = R + 0.014; // half the flatness of a face, so faces lie on the true round skin on average
  for (let i = 0; i <= n; i++) { const f = frame(o, at[i % n]); for (let j = 0; j <= seg; j++) { const a = mix(from, to, j / seg), q = f.S.clone().multiplyScalar(Math.sin(a)).addScaledVector(f.U, Math.cos(a)); nor.push(q.x, q.y, q.z); q.multiplyScalar(r).add(f.p); pos.push(q.x, q.y, q.z); uv.push(j / seg, i / n); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export default {
  id: 'gravity_ribbon', label: 'Ribbon Moon', family: 'World effects and gravity', size: [22, 4, 22],
  build(opts = {}) {
    const m = new Model(), [band, edge] = STYLES[opts.style] || STYLES.lagoon, { at } = places(opts, opts.path === 'eight' ? 76 : 52), Q = Math.PI / 2;
    for (const c of [0, Math.PI]) {
      m.add(skin(opts, at, c - Q + EDGE, c + Q - EDGE, AROUND), shine(band), { ao: false });
      m.add(skin(opts, at, c + Q - EDGE, c + Q + EDGE, 1), shine(edge), { ao: false });
    }
    return m.done({ ao: 0 });
  },
  animate() {},
  variants: [
    { label: 'Ring, lagoon', opts: { path: 'ring', style: 'lagoon' } }, { label: 'Ring, sherbet', opts: { path: 'ring', style: 'sherbet' } }, { label: 'Ring, midnight', opts: { path: 'ring', style: 'midnight' } },
    { label: 'Figure eight', opts: { path: 'eight', style: 'lagoon' } }, { label: 'Longest ring', opts: { path: 'ring', style: 'sherbet', lengthFactor: 1.5 } },
  ],
  // A round bar for each short stretch, end to end along the band.
  hitbox: (opts = {}) => {
    const n = Math.round(places(opts, 1, 0).length / 1.6), { at } = places(opts, n, 0);
    return at.map((t0, i) => {
      const t1 = i + 1 < n ? at[i + 1] : 1, f = frame(opts, t0), h = frame(opts, t1), d = h.p.clone().sub(f.p), l = d.length() + 2.2 * R * Math.tan(f.T.angleTo(h.T) / 2), // long enough to meet its neighbour on the outside of the bend
        mid = f.p.clone().add(h.p).multiplyScalar(0.5).lerp(point(opts, (t0 + t1) / 2), 0.6); d.normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d));
      return { type: 'cylinder', size: [R, l], pos: mid.addScaledVector(d, -l / 2).toArray(), rot: [e.x, e.y, e.z], ...(i ? {} : { note: 'the whole band is solid and walkable, on every side' }) };
    });
  },
  notes: 'One smooth, shiny band bent into a loop, in one calm colour with a pale edge along both sides. Pip can walk on every side of it, and the edge shows him when he is going over from the top to the underside. The figure eight, the loop length and the three palettes all still work. The whole band is solid and nothing stands on it.',
};
