// Shared parts of the "Level flow" pads (start, entry_point): the sculpted arrow, the pole foot, the bobble, cloth that flutters.
import { THREE, C, M, extrude, tube, lathe, lump, smooth, mix, sstep, warp } from '../worldkit.js';

export const POLE = [-0.45, -0.45]; // where the pole stands: on the rim, behind Lad's right shoulder

// Every painted part shares one white enamel, coloured by its `tone`, so a whole pad is a single draw call.
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.035 });
export const TAN = 0xf6c98a; // sunny varnished pole

// Fat arrow lying on the pad, pointing at +Z. `top(r)` = height of the pad under it, so the arrow hugs the dome.
export function padArrow(m, color, trim, top, { s = 1, z = 0.015 } = {}) {
  const shape = (g) => { const y = 0.03, w = 0.14, W = 0.32; return [[-w - g, -0.36 - g, 0.07], [0, -0.3 - g, 0.05], [w + g, -0.36 - g, 0.07], [w + g, y - g, 0.03], [W + g * 1.6, y - g, 0.07], [0, 0.38 + g * 1.4, 0.08], [-W - g * 1.6, y - g, 0.08], [-w - g, y - g, 0.03]].map(([a, b, r]) => [a * s, b * s, r]); };
  const mat = enamel(), lay = (g, lift) => { g.rotateX(Math.PI / 2); g.translate(0, lift, z); return warp(g, (v) => { v.y += top(Math.hypot(v.x, v.z)); }, 0.55); };
  m.add(lay(extrude(shape(0.035), 0.05, { bevel: 0.014, bseg: 1, steps: 2 }), -0.007), mat, { tone: trim });
  m.add(lay(extrude(shape(0), 0.085, { bevel: 0.026, bseg: 2 }), 0.004), mat, { tone: color });
}

// Turned collar that plugs the pole into the rim.
export const poleFoot = (m, y) => m.add(lathe([[0, 0], [0.12, 0], [0.125, 0.05], [0.085, 0.085], [0.075, 0.16], [0.05, 0.17], [0, 0.165]], { seg: 14, fillet: 0.02, steps: 1 }), enamel(), { tone: C.gold, p: [POLE[0], y, POLE[1]] });

// Woolly bobble, like the one on Lad's hat.
export const bobble = (m, p, r = 0.095) => m.add(lump(r, { amp: 0.1, f: 5, detail: 2, seed: 4 }), M(C.yellow, { glow: 0.22 }), { p, ao: false });

// Swallow-tail pennant: one sheet of thick cloth cut into a chain of strips. It is modelled mid-wave, so the strips
// tuck into each other and only need to turn a little to flutter and the joints never show. x runs from the pole to the tail, y is up.
export function pennant(m, name, mat, { parent, p, r, len = 0.74, h = 0.44, notch = 0.2, cuts = [0, 0.2, 0.42, 1] } = {}) {
  const wave = (x) => 0.052 * sstep(0, 0.3, x) * Math.sin(x * 9.5 + 0.4), half = (x) => h / 2 * mix(1, 0.8, x / len), drop = (x) => -0.07 * (x / len) ** 2;
  let host = m.node(name + '0', p, parent, r), ox = 0, oz = 0;
  for (let k = 0; k < cuts.length - 1; k++) {
    const a = cuts[k], last = k === cuts.length - 2, nx = last ? 6 : 4, ny = 6, P = [], id = [], uv = [], T = [];
    if (k) { host = m.node(name + k, [a - ox, 0, wave(a) - oz], host); ox = a; oz = wave(a); }
    for (const side of [1, -1]) for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const f = j / ny * 2 - 1, end = last ? len - notch * (1 - Math.abs(f)) : cuts[k + 1], x = mix(k ? a - 0.014 : a, end, i / nx), tuck = k && !i ? 0.7 : 1, edge = Math.abs(f) === 1 || (last && i === nx);
      const e = 0.001, dz = (wave(x + e) - wave(x - e)) / (2 * e), l = Math.hypot(1, dz), t = side * tuck * (edge ? 0.008 : 0.02);
      P.push([x - dz / l * t - ox, f * half(x) + drop(x), wave(x) + t / l - oz]); uv.push(x / len, (f * half(x)) / h + 0.5);
    }
    const w = ny + 1, B = w * (nx + 1), q = (A, b, c, d) => T.push(A, b, c, A, c, d);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const A = i * w + j; q(A, A + w, A + w + 1, A + 1); q(B + A, B + A + 1, B + A + w + 1, B + A + w); }
    for (let i = 0; i < nx; i++) { const A = i * w, D = A + ny; q(A, B + A, B + A + w, A + w); q(D, D + w, B + D + w, B + D); }
    for (let j = 0; j < ny; j++) { if (last) { const A = nx * w + j; q(A, B + A, B + A + 1, A + 1); } if (!k) q(j, j + 1, B + j + 1, B + j); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(T); smooth(g, 0.2);
    // strips share their normals at the joints: use the true slope of the wave there
    const n = g.attributes.normal; for (let i = 0; i < P.length; i++) { const col = i % w; if (col === 0 || col === ny) continue; const x = P[i][0] + ox, dz = (wave(x + 1e-3) - wave(x - 1e-3)) / 2e-3, l = Math.hypot(1, dz), s = i < B ? 1 : -1; n.setXYZ(i, -dz / l * s, 0, s / l); }
    m.add(g, mat, { in: host, ao: false });
  }
}
export function flutter(group, name, t, n = 3) {
  for (let k = 0; k < n; k++) { const o = group.getObjectByName(name + k); if (!o) continue; o.rotation.y = (k ? 0.24 : 0.13) * Math.sin(t * 5.2 - k * 1.25); }
}
