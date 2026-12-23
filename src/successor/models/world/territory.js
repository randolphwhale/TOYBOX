// Territory: land that creatures live on and guard. A rope staked out on the ground and a paw flag planted in a heap of earth in the middle.
import { THREE, Model, M, TAU, mix, clamp, tube, lump, lathe, extrude, smooth, mats } from '../worldkit.js';
import { zone, zoneAnimate, zoneVariants, zoneHitbox, ZDONE, ZONE, MOTIF } from './_zones.js';
import { frameLines } from './_zonebox.js';

const SIZE = [8, 3, 8], FLAG = 0xf0562e, BONE = 0xfff3da;
const L = 1.2, H = 0.86, wave = (x) => 0.1 * Math.sin(x * 5.6 - 0.3) * clamp(x / 0.35); // the cloth: length, height at the pole, ripple
const edgeY = (x) => mix(H / 2, H * 0.4, x / L) + 0.02 * Math.sin(x * 5.6);
function cloth(thick, grow = 0) { // swallow-tailed cloth with real thickness; front, back and rim
  const nx = 12, ny = 6, pos = [], idx = [], id = (s, i, j) => s * (nx + 1) * (ny + 1) + i * (ny + 1) + j;
  for (const s of [1, -1]) for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const v = j / ny * 2 - 1, x = i / nx * (L - 0.27 * (1 - Math.abs(v))) , y = v * (edgeY(x) + grow); pos.push(x + grow * i / nx, y, wave(x) + s * thick / 2 * (1 - 0.35 * (Math.abs(v) === 1 || i === nx ? 1 : 0))); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const [a, b, c, d] = [id(0, i, j), id(0, i + 1, j), id(0, i + 1, j + 1), id(0, i, j + 1)], n = id(1, 0, 0); idx.push(a, b, c, a, c, d, n + a, n + c, n + b, n + a, n + d, n + c); }
  const n = id(1, 0, 0), rim = []; for (let i = 0; i <= nx; i++) rim.push(id(0, i, 0)); for (let j = 1; j <= ny; j++) rim.push(id(0, nx, j)); for (let i = nx - 1; i >= 0; i--) rim.push(id(0, i, ny)); for (let j = ny - 1; j >= 1; j--) rim.push(id(0, 0, j));
  rim.forEach((a, k) => { const b = rim[(k + 1) % rim.length]; idx.push(a, n + a, n + b, a, n + b, b); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return smooth(g.toNonIndexed(), 0.4);
}
function bean(cx, cy, rx, ry, lean = 0) { // one pad of the paw, right through the cloth and following its ripple
  const n = 14, P = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; return [cx + x * Math.cos(lean) - y * Math.sin(lean), cy + x * Math.sin(lean) + y * Math.cos(lean), 0]; }), g = extrude(P, 0.15, { bevel: 0.035, bseg: 1 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + wave(p.getX(i))); return smooth(g, 0.5);
}
function plant(m, h, k) { // k = size of the flag; the pole always reaches the top of the zone
  const toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02 }), top = Math.max(h, 1.9), s = 0.5 + 0.5 * k, o = { shadow: false };
  m.add(lump(0.42 * s, { amp: 0.1, f: 2.4, seed: 4, detail: 2, sq: 0.62, flat: 0 }), toy, { tone: 0xc98447, shade: 1.15 });
  for (const [a, r, q, c] of [[0.5, 0.42, 0.13, 0xe9e0cc], [2.0, 0.45, 0.1, 0xd2c7b2], [3.5, 0.43, 0.14, 0xe9e0cc], [5.1, 0.45, 0.11, 0xd2c7b2]]) m.add(lump(q * s, { amp: 0.08, seed: a * 9 | 0, detail: 1, sq: 0.8 }), toy, { p: [Math.sin(a) * r * s, q * 0.4, Math.cos(a) * r * s], tone: c, shade: 1.1 });
  const R = 0.062 * (0.6 + 0.4 * k); m.add(tube([[0.03, 0.05, 0], [-0.015, top * 0.4, 0.01], [0.015, top * 0.75, 0], [0, top - 0.05, 0]], (v) => R * (1.2 - 0.25 * v), undefined, { seg: 8, rings: 8, up: new THREE.Vector3(0, 0, 1) }), mats.wood(0xf0b06a));
  // a carved claw for a finial, and rope lashings
  m.add(tube([[0, 0, 0], [0, 0.1, 0], [0.03, 0.22, 0], [0.11, 0.31, 0]], (v) => 0.1 * (1 - v ** 2 * 0.86), undefined, { seg: 8, rings: 6, up: new THREE.Vector3(0, 0, 1) }), toy, { p: [0, top - 0.06, 0], s: k, tone: BONE, shade: 1.1, ...o });
  m.add(lathe([[0, -0.03], [0.1, -0.03], [0.115, 0.02], [0.1, 0.07], [0, 0.07]], { seg: 10, steps: 1 }), toy, { p: [0, top - 0.09, 0], s: k, tone: ZONE.territory, shade: 1.14, ...o });
  const f = m.node('flag', [0, top - 0.16 * k - (H / 2) * k, 0]); f.scale.setScalar(k);
  m.add(cloth(0.075), toy, { in: f, tone: FLAG, shade: (x) => 1.2 + 1.0 * wave(x), ...o });
  for (const y of [-0.27, 0.27]) m.add(lathe([[0.078, -0.055], [0.1, -0.03, 0.02], [0.1, 0.03, 0.02], [0.078, 0.055]], { seg: 10, steps: 1 }), toy, { in: f, p: [0, y, 0], tone: 0xffe2a6, shade: 1.1, ...o });
  for (const [x, y, rx, ry, a] of [[0.47, -0.1, 0.165, 0.125, 0], [0.27, 0.06, 0.06, 0.08, 0.35], [0.4, 0.17, 0.063, 0.086, 0.1], [0.55, 0.17, 0.063, 0.086, -0.1], [0.68, 0.06, 0.06, 0.08, -0.35]]) m.add(bean(x, y, rx, ry, a), toy, { in: f, tone: BONE, shade: 1.12, ...o });
}

export default {
  id: 'territory', label: 'Territory', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, [w, h, d] = size;
    zone(m, { size, shape: opts.shape, color: ZONE.territory, accent: BONE, motif: MOTIF.paw, pitch: Math.min(w, d) > 9 ? 1.5 : 1, edge: 'rope' });
    frameLines(m, { size, shape: opts.shape, rope: M(0xf0c98a, { tex: 'rope' }), r: clamp(0.02 + Math.min(w, d) * 0.004, 0.035, 0.06), pitch: 0.25 });
    plant(m, h, clamp(Math.sqrt(Math.min(w, d) / 4) * 1.15, 0.72, 1.9)); return m.done(ZDONE);
  },
  animate(group, t) { const f = group.getObjectByName('flag'); if (!f) return; // the flag swings round its pole in the breeze
    f.rotation.set(0, -0.3 + 0.3 * Math.sin(t * TAU / 4) + 0.09 * Math.sin(t * TAU / 1.0), 0.025 * Math.sin(t * TAU / 2)); },
  variants: zoneVariants(SIZE, [{ label: 'Round', opts: { shape: 'round' } }]),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: creatures inside live here and turn back at the edge', opts.shape),
  notes: 'Creatures standing inside this area live here: they guard it and turn back at the edge. They have claimed it with a paw flag planted in a heap of earth, and staked it out with rope on the ground, up the corners and round the top. The flag swings in the breeze. Nothing is solid.',
};
