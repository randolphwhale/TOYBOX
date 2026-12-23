// Shared bits of the party pieces: party_host, style_judge, style_hoop.
import { M, C, THREE, V3, TAU, starPts, roundPath, metreUV, smooth, mix } from '../worldkit.js';

// One white toy paint and one gold serve everything: the colour of each part is baked in as its `tone`, so a whole
// many-coloured model stays one draw call per moving node.
// `lift` is a little light of their own, in their own colour, so that shaded sides stay clean instead of going grey.
const TOY = new Map();
export function toy(lift = 0.2) {
  if (TOY.has(lift)) return TOY.get(lift);
  const src = M(0xffffff, { kind: 'gloss', tex: 'paint' }), m = src.clone(); m.emissive.set(0xffffff); m.emissiveIntensity = lift;
  m.onBeforeCompile = (s, r) => { src.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
  m.customProgramCacheKey = () => 'festiveToy'; TOY.set(lift, m); return m;
}
export const gold = () => M(0xffd048, { kind: 'metal', glow: 0.24, emissive: 0xffb020 });
export const T = { pink: 0xff6fa3, pinkLight: 0xffa9c6, rose: 0xf0437f, cream: 0xfff1d6, white: 0xffffff, violet: 0x8a5be0, violetDark: 0x6a42c0, lilac: 0xc4a4ff, ink: C.ink, lemon: 0xffd83a, sky: 0x6cc8ff, mint: 0x7fe6c0, coral: 0xff7a63 };

export const soup = (pos, cos = 0.4) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, cos); };
// Open grid patch: pt(u, v) -> [x, y, z]; nu x nv cells. Front faces the side where u runs right and v runs up. both: also a back.
export function patch(nu, nv, pt, { cos = 0.4, both = false } = {}) {
  const pos = [], P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(pt(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; pos.push(...P[a], ...P[b], ...P[d], ...P[a], ...P[d], ...P[c]); }
  const n = pos.length; const f = soup(pos, cos); if (!both) return f;
  const bp = []; for (let i = 0; i < n; i += 9) bp.push(...pos.slice(i, i + 3), ...pos.slice(i + 6, i + 9), ...pos.slice(i + 3, i + 6)); const b = soup(bp, cos);
  const o = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const A = new Float32Array(f.attributes[k].array.length * 2); A.set(f.attributes[k].array); A.set(b.attributes[k].array, A.length / 2); o.setAttribute(k, new THREE.BufferAttribute(A, s)); } return o;
}
// Plump star with a domed face front and back. steps 0: plain points, for tiny ones.
export function puffStar(R, thick, { ratio = 0.55, steps = 2, back = true } = {}) {
  const o = steps ? roundPath(starPts(R, R * ratio).map((p, i) => [...p, R * (i % 2 ? 0.13 : 0.2)]), 0, steps) : starPts(R * 0.94, R * ratio), n = o.length, prof = [[1, 0], [0.94, 0.45], [0.66, 0.82]], pos = [];
  const pt = (k, i, s) => { const [x, y] = o[i % n], [q, z] = prof[k]; return [x * q, y * q, s * thick * z]; }, tri = (a, b, c, s) => (s > 0 ? pos.push(...a, ...b, ...c) : pos.push(...a, ...c, ...b));
  for (const s of back ? [1, -1] : [1]) for (let i = 0; i < n; i++) { for (let k = 0; k < 2; k++) { const a = pt(k, i, s), b = pt(k, i + 1, s), c = pt(k + 1, i, s), d = pt(k + 1, i + 1, s); tri(a, b, d, s); tri(a, d, c, s); } tri(pt(2, i, s), pt(2, i + 1, s), [0, 0, s * thick], s); }
  return soup(pos, -0.2);
}
// Scrap of confetti: a slightly folded little card, seen from both sides.
export const fleck = (s = 0.09) => patch(2, 1, (u, v) => [(u - 0.5) * s, (v - 0.5) * s * 0.75, Math.abs(u - 0.5) * s * 0.5], { both: true, cos: 0.95 });
// Flat ribbon along points, `w` wide across `side`, seen from both sides.
export function ribbon(pts, w, side = V3(1, 0, 0), n = 16) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), W = typeof w === 'function' ? w : () => w, S = typeof side === 'function' ? side : () => side;
  return patch(1, n, (u, v) => { const p = c.getPoint(v), d = S(v); return [p.x + d.x * (u - 0.5) * W(v), p.y + d.y * (u - 0.5) * W(v), p.z + d.z * (u - 0.5) * W(v)]; }, { both: true, cos: -0.5 });
}
export const onCircle = (n, r, f, from = 0) => { for (let i = 0; i < n; i++) { const a = from + i / n * TAU; f(Math.sin(a) * r, Math.cos(a) * r, a, i); } };
export { mix };
