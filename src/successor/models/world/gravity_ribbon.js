// Second round, plain: a little moon bent into a loop. Matt pale moon dust all over, with a few very big soft craters.
// The walked surface is the old one: 2 m from the centre line all the way round. The path is the same formula as MoonPath in src/play/surfaceMoon.js.
import { Model, V3, TAU, THREE, clamp, mix, sstep, paint, M } from '../worldkit.js';
const R = 2, AROUND = 14; // band radius; faces round the band
const STYLES = { lagoon: [0xe4dded, 0x9d8fc0], sherbet: [0xf2dfa8, 0xd0a868], midnight: [0xaaa6dc, 0x6c66ae] }; // moon dust, crater floor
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
// [place along the loop, angle round the band, radius]: huge ones, middling ones and small ones that bite into their neighbours, on every side.
const CRATERS = [[0.03, 0.6, 2.0], [0.075, -0.35, 0.8], [0.12, 1.2, 1.0], [0.165, 0.05, 1.5], [0.235, 1.0, 1.75], [0.275, 0.1, 0.85], [0.33, -0.35, 1.45], [0.39, 0.75, 1.9], [0.45, -0.3, 0.9], [0.49, 1.35, 0.95], [0.535, 0.3, 1.7], [0.605, 1.15, 1.35], [0.64, -0.15, 1.1], [0.7, 0.6, 2.0], [0.765, -0.45, 1.0], [0.8, 1.2, 1.15], [0.86, 0.2, 1.75], [0.93, 1.25, 1.2], [0.955, -0.4, 1.05],
  [0.07, 2.7, 1.4], [0.2, 3.2, 1.6], [0.34, 2.6, 1.2], [0.47, 3.2, 1.6], [0.62, 2.8, 1.3], [0.74, 3.2, 1.6], [0.9, 2.8, 1.4]];
// The whole skin as one soft picture: every crater is truly round in the world, and shaded as a hollow with a raised lip by a sun that is high up.
const SUN = V3(-0.5, 0.75, 0.45).normalize(), TW = 256, TH = 1024;
const dustTex = (o, at, style) => paint(`moonband_${o.path}_${o.lengthFactor || 1}_${style}`, TW, TH, 0, (g) => {
  const [hi, lo] = (STYLES[style] || STYLES.lagoon).map((c) => { const k = new THREE.Color(c).getHex(); return [k >> 16, k >> 8 & 255, k & 255]; }), img = g.createImageData(TW, TH), n = at.length, p = V3(), q = V3();
  const holes = CRATERS.map(([t, a, r]) => { const f = frame(o, t), out = f.S.clone().multiplyScalar(Math.sin(a)).addScaledVector(f.U, Math.cos(a)); return { c: f.p.clone().addScaledVector(out, R), r, sun: SUN.clone().addScaledVector(out, -SUN.dot(out)) }; });
  for (let y = 0; y < TH; y++) {
    const v = (1 - (y + 0.5) / TH) * n, i = Math.floor(v) % n, t0 = at[i], t1 = i + 1 < n ? at[i + 1] : 1, f = frame(o, mix(t0, t1, v - Math.floor(v))), near = holes.filter((h) => h.c.distanceTo(f.p) < R + h.r * 1.5 + 0.1);
    for (let x = 0; x < TW; x++) {
      const a = (x + 0.5) / TW * TAU; let dark = 0, light = 0; p.copy(f.S).multiplyScalar(Math.sin(a)).addScaledVector(f.U, Math.cos(a)).multiplyScalar(R).add(f.p);
      for (const h of near) { const d = p.distanceTo(h.c) / h.r; if (d > 1.45) continue; const s = q.copy(p).sub(h.c).dot(h.sun) / (h.r * Math.max(d, 0.05));
        const wall = sstep(0.6, 0.84, d) * (1 - sstep(0.84, 1.02, d)), lip = sstep(0.84, 1.02, d) * (1 - sstep(1.02, 1.4, d));
        dark = Math.max(dark, 0.72 * (1 - sstep(0.8, 1, d))); light += -s * wall * 0.34 + s * lip * 0.13 + lip * 0.07; }
      const w = (y * TW + x) * 4; for (let c = 0; c < 3; c++) img.data[w + c] = clamp(mix(hi[c], lo[c], dark) * (1 + light), 0, 255); img.data[w + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
});
export default {
  id: 'gravity_ribbon', label: 'Ribbon Moon', family: 'World effects and gravity', size: [22, 4, 22],
  build(opts = {}) {
    const m = new Model(), { at } = places(opts, opts.path === 'eight' ? 68 : 44);
    m.add(skin(opts, at, 0, TAU, AROUND), M(0xffffff, { tex: dustTex(opts, at, opts.style) }), { ao: false });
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
  notes: 'A little moon bent into a loop: matt, pale and covered with big soft craters. Lad can walk on every side of it, and the craters go all the way round so he can see himself getting along. The figure eight, the loop length and the three palettes all still work. The whole band is solid and the craters are only painted, so there is nothing to trip on.',
};
