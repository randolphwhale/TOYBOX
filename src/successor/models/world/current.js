// Current: a stream you can see inside the water. Soft swallow-shaped swooshes, long ribbons and bubbles all rush towards +Z.
import { THREE, rng, mix, clamp, TAU, smooth, tube, sstep, mergeGeos } from '../worldkit.js';
import { tickWater, addBubbles, poseBubbles, poolWater, boxOutline } from './_water.js';
import { motes, leafGeo, streamMat, ribbonGeo } from './_flow.js';
const SIZE = [4, 3, 8];

// A swoosh: a plump bow wave with two tails that sweep back and thin out to nothing, and a third tail that streams out behind the tip.
// Together they make a soft arrow, like a swallow in flight. Tip towards +Z.
function swoosh(w = 1.4, l = 1.3) {
  const half = (sg) => [[sg * w * 0.13, 0, l * 0.41], [sg * w * 0.3, -0.02, l * 0.14], [sg * w * 0.45, -0.07, -l * 0.2], [sg * w * 0.52, -0.15, -l * 0.5]];
  const V = tube([...half(-1).reverse(), [0, 0.01, l * 0.5], ...half(1)], (v) => 0.012 + 0.105 * w * Math.pow(Math.sin(Math.PI * v), 1.1), (v) => 0.012 + 0.075 * w * Math.sin(Math.PI * v), { seg: 6, rings: 16 });
  const T = tube([[0, 0, l * 0.22], [0.03, 0, -l * 0.25], [-0.04, 0.01, -l * 0.72], [0.03, 0, -l * 1.15]], (v) => 0.01 + 0.062 * w * Math.pow(1 - v, 0.8) * sstep(0, 0.12, v), undefined, { seg: 5, rings: 8 }); return mergeGeos([V, T]);
}
const ribbon = (L, r, bend) => tube([[0, 0, -L / 2], [bend, bend * 0.4, -L * 0.15], [-bend * 0.6, 0, L * 0.2], [0, 0, L / 2]], (v) => r * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.6) * 0.96 + 0.05), 0.8), undefined, { seg: 5, rings: 9 });
// lanes that fill the cross-section, evenly but not in rows
function lanes(w, h, pitchX, pitchY, seed) { const R = rng(seed), o = [], nx = Math.max(1, Math.round(w / pitchX)), ny = Math.max(1, Math.round(h / pitchY)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) o.push([((i + 0.5 + (ny > 1 ? (j % 2 ? 0.2 : -0.2) : 0) + (R() - 0.5) * 0.3) / nx - 0.5) * w, ((j + 0.5 + (nx > 1 ? (i % 2 ? 0.16 : -0.16) : 0) + (R() - 0.5) * 0.2) / ny) * h]); return o; }

// the body of the stream: a soft, see-through tube which is widest in the middle and melts away at both ends
function stream(w, h, L) {
  const seg = clamp(Math.round((w + h) * 4), 28, 64), rows = clamp(Math.round(L * 1.6), 10, 60), pos = [], A = [], uv = [], idx = [], per = 2 * (w + h) * 0.9, n = Math.max(2, Math.round(per / 2)) * 2;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const v = j / rows, a = i / seg * TAU, z = (v - 0.5) * L, e = 3.2, c = Math.cos(a), s = Math.sin(a), r = 1 / Math.pow(Math.abs(c) ** e + Math.abs(s) ** e, 1 / e), end = Math.min(v, 1 - v) * L, k = 1 - 0.16 * Math.exp(-end * 1.4);
    pos.push(c * r * (w / 2) * k * 0.96, h / 2 + s * r * (h / 2) * k * 0.96, z); A.push(i / seg * n, z, end, 0); uv.push(0, 0); if (j < rows && i < seg) { const o = j * (seg + 1) + i; idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); } }
  const g = ribbonGeo({ position: [pos, 3], uv: [uv, 2], aA: [A, 4] }, idx); smooth(g, -1); return g;
}
export default {
  id: 'current', label: 'Current', family: 'Water', size: SIZE,
  build({ size = SIZE, speed = 4, water = false } = {}) {
    const [w, h, L] = size, g = new THREE.Group(); g.userData.node = true; const f = new THREE.Group(); f.name = 'flow'; f.userData.node = true; if (speed < 0) f.rotation.y = Math.PI; g.add(f);
    const v = Math.max(0.6, Math.abs(speed) * 0.72), R = rng(11), list = [], life = L / v, W = Math.max(0.6, w - 0.9), H = Math.max(0.5, h - 0.7), y0 = (h - H) / 2, big = Math.min(1, w / 1.9, h / 1.0);
    const per = clamp(Math.round(L / 4), 1, 24), LN = lanes(W, H, 1.7, 1.35, 3);
    LN.forEach(([x, y], i) => { for (let k = 0; k < per; k++) { const s = big * (0.85 + R() * 0.4), q = swoosh(1.5 * s, 1.25 * s); q.rotateZ((R() - 0.5) * 0.5 + (x / Math.max(W, 1)) * 0.8); list.push({ geo: q, c: [x, y0 + y, -L / 2], v: [0, 0, v], life, ph: (k + [0, 0.5, 0.58, 0.08, 0.25, 0.75, 0.83, 0.33][i % 8] + (i >> 3) * 0.06) / per, tint: (p) => clamp(0.3 - p.z * 0.8), a: (p) => clamp(0.86 + p.z * 0.45, 0.25, 0.97), sway: 0.07, ease: Math.min(0.3, 1 / L) }); } });
    lanes(W + 0.4, H + 0.3, 1.6, 1.1, 9).forEach(([x, y], i) => { const n = clamp(Math.round(L / 6), 1, 14); for (let k = 0; k < n; k++) { const l = Math.min(L * 0.4, 1.3 + R() * 1.3); list.push({ geo: ribbon(l, 0.028 + R() * 0.016, 0.08), c: [x, y0 - 0.1 + y, -L / 2 + l / 2], v: [0, 0, (L - l) / (life * 0.8)], life: life * 0.8, ph: (k + (i * 0.414 + 0.3) % 1) / n, tint: 0.4, a: 0.6, sway: 0.05, ease: 0.2 }); } });
    const body = new THREE.Mesh(stream(w, h, L), streamMat(v * 0.8)); body.name = 'stream'; body.renderOrder = 1.4; body.castShadow = body.receiveShadow = false; f.add(body);
    const m = motes(list, { name: 'swooshes', solid: false, order: 2.6 }); f.add(m);
    const N = clamp(Math.round(w * h * L / 9), 5, 40), P = Array.from({ length: N }, () => [(R() - 0.5) * W, y0 + R() * H, R() * TAU]);
    addBubbles(f, { n: N, r: [0.05, 0.13], life: life * 1.15, path: (i, k) => { const [x, y, a] = P[i]; return [x + Math.cos(a + k * 7) * 0.16, y + Math.sin(a + k * 7) * 0.16, (k - 0.5) * L * 0.96]; } });
    if (water) { const p = poolWater({ outline: boxOutline(w + 1, L + 1), h: h + 0.4 }); g.add(p); f.position.y = 0.2; }
    return g;
  },
  animate(group, t) { tickWater(t); poseBubbles(group, t); },
  variants: [{ label: 'Normal, 4 x 3 x 8 m', opts: {} }, { label: 'In a canal (how it looks in a level)', opts: { water: true } }, { label: 'Small jet', opts: { size: [2, 1.5, 4] } }, { label: 'Long river, 5 x 2 x 20 m', opts: { size: [5, 2, 20] } }],
  hitbox: ({ size: [w, h, d] = SIZE } = {}) => [{ type: 'box', size: [w, h, d], pos: [0, 0, 0], sensor: true, note: 'current: it carries swimmers along' }],
  notes: 'A stream you can see inside the water. Plump, swallow-shaped swooshes race along it with ribbons and bubbles, so one look tells you which way you will be carried. The faint tube around them shows where the push begins and ends. It is made to sit inside a pool, and longer or wider ones hold more swooshes of the same size. You can swim through all of it.',
};
