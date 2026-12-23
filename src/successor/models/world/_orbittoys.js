// Shared by the Orbit Sling and the Comet Battery: enamel paints and puffy sculpted stars of the "space toys" family.
import { M, THREE, starPts, roundPath, metreUV, smooth, sstep, mix } from '../worldkit.js';

export const INK = { white: 0xfffaf0, shell: 0xe9dcf6, violet: 0x7a45dc, deep: 0x5b30b4, lilac: 0xb394f2, yellow: 0xffdc4a, mint: 0x5cf2cd, pink: 0xff78b4, hot: 0xff4f98, cream: 0xfff2b8, dull: 0x9a8cc0 };
// One white enamel for every painted part: the colour is baked in the vertices (`tone`), so a whole toy is one draw call.
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05, glow: 0.13, emissive: 0xc9b4ff });
export const bright = (glow = 0.42, emissive = 0xffffff) => M(0xffffff, { kind: 'gloss', reflect: 0.03, glow, emissive });

export const soup = (pos, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, cos); };
// Plump star facing +Z, with a short skirt behind z = 0 to sink into what it sits on (or both sides when `both`). Rounded points, a soft ridge down each arm.
export function puffStar(R, thick, { ratio = 0.56, both = false, steps = 2, lean = false, back = both ? 0 : -0.7 } = {}) {
  const o = roundPath(starPts(R, R * ratio).map((p, i) => [...p, i % 2 ? R * 0.14 : R * 0.24]), 0, steps), n = o.length, prof = lean ? [[0.96, back], [1, 0], [0.88, 0.55], [0.5, 0.9]] : [[0.96, back], [1, 0], [0.94, 0.45], [0.72, 0.76], [0.36, 0.95]], pos = [];
  const pt = (k, i, s) => { const [x, y] = o[i % n], [q, z] = prof[k], ridge = Math.cos(Math.atan2(x, y) * 5) * 0.5 + 0.5; return [x * q, y * q, s * thick * z * mix(0.8, 1, mix(1, ridge, sstep(0.2, 0.6, q)))]; };
  const tri = (a, b, c, s) => (s > 0 ? pos.push(...a, ...b, ...c) : pos.push(...a, ...c, ...b));
  for (const s of both ? [1, -1] : [1]) for (let i = 0; i < n; i++) {
    for (let k = 0; k < prof.length - 1; k++) { const a = pt(k, i, s), b = pt(k, i + 1, s), c = pt(k + 1, i, s), d = pt(k + 1, i + 1, s); tri(a, b, d, s); tri(a, d, c, s); }
    tri(pt(prof.length - 1, i, s), pt(prof.length - 1, i + 1, s), [0, 0, s * thick], s);
  }
  return soup(pos, -0.2);
}
