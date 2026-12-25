import { Model, M, THREE, TAU, clamp, sstep } from '../worldkit.js';
// Meadow bushes. A bush is a few low mounds standing in the grass, each dressed in rows of thick rounded leaves, laid like roof tiles.
// Every leaf is one flat colour with a darker edge; rows get lighter towards the top. Two rules keep it clean from every side:
//   1. a row is one closed skirt: its leaves share their sides, so nothing gapes between them, and it rides clear of the row below;
//   2. where a mound meets another its leaves lie flat, so the two meet in one clean line and no tip pokes through.
const C = (h) => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180;
// Deeper than the trees' greens, so a bush stands out from the grass. Every shade follows the one leaf colour.
export const BUSH_LEAF = '#389c42';
const RAMP = [0x1b6637, 0x26803c, 0x389c42, 0x50b045, 0x6cc44b].map(C), EDGE = C(0x10693c);
const same = (c) => c, tone = (k) => { const q = clamp(k) * 3.999, i = q | 0; return RAMP[i].clone().lerp(RAMP[i + 1], q - i); };
const THICK = 0.045, RINGS = [[0, [-1, 0, 1]], [0.55, [-1, -0.55, 0, 0.55, 1]], [1, [-1, -0.87, -0.42, 0.0, 0.42, 0.87, 1]]], HEM = RINGS[2][1], PLAIN = RINGS.map(([t]) => [t, [-1, 0, 1]]);

// mound: { at:[x,y,z] middle, r:[x,y,z] half sizes, lean:[x,z] radians, rows:[{ from, to (degrees from the top; from > to grows upward), n, turn, k (0 deep .. 1 light), lift }] }
const mound = (d) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(d.lean?.[0] || 0, d.spin || 0, d.lean?.[1] || 0)), back = q.clone().invert(), c = V(...d.at), r = V(...d.r);
  return { ...d, on(phi, a, out) { const n = V(Math.sin(phi) * Math.sin(a), Math.cos(phi), Math.sin(phi) * Math.cos(a)), p = n.clone().multiply(r); n.divide(r).normalize(); return p.addScaledVector(n, out).applyQuaternion(q).add(c); },
    gap(p) { const v = p.clone().sub(c).applyQuaternion(back).divide(r); return (v.length() - 1) * Math.min(d.r[0], d.r[1], d.r[2]); } }; }; // metres outside this mound, about
export const grow = (m, node, defs, dye) => { dye ||= same; const ms = defs.map(mound), tall = Math.max(...defs.map((d) => d.at[1] + d.r[1])), pos = [], nor = [], col = [], n = V(0, 0, 0), T = new THREE.Triangle(), buried = (p, md) => p.y < -0.01 || ms.some((o) => o !== md && o.gap(p) < 0.0), tri = (md, a, b, c, na, nb, nc, k) => { if (buried(a, md) && buried(b, md) && buried(c, md)) return; for (const [p, q] of [[a, na], [b, nb], [c, nc]]) { pos.push(p.x, p.y, p.z); nor.push(q.x, q.y, q.z); col.push(k.r, k.g, k.b); } };
  for (const md of ms) { const others = ms.filter((o) => o !== md), room = (p) => Math.min(1, ...others.map((o) => 0.3 + 0.7 * sstep(-0.02, 0.16, o.gap(p))));
    for (const row of md.rows) for (let i = 0; i < row.n; i++) { const a0 = (i + (row.turn || 0)) / row.n * TAU, up = row.from > row.to, notch = row.notch ?? 0.5, luck = Math.sin(i * 12.9 + row.from * 3.1 + md.at[0] * 41 + md.at[2] * 17), vary = 1 + 0.16 * luck; // no two leaves quite alike
      const at = (t, s, drop) => { const q = t * (1 - notch + notch * vary * Math.sqrt(Math.max(0, 1 - s * s * 0.999))), phi = (row.from + (row.to - row.from) * q) * D, a = a0 + s * Math.PI / row.n, flat = room(md.on(phi, a, 0)); return md.on(phi, a, 0.012 + flat * ((row.lift ?? 0.1) * q ** 0.8 + row.puff * Math.max(0, flat - 0.3) / 0.7 * (1 - s * s) * Math.sin(Math.PI * clamp(row.from ? 0.12 + t * 0.62 : t * 0.74)) - drop)); };
      const R = row.hem === false ? PLAIN : RINGS, g = R.map(([t, S]) => S.map((s) => at(t, s, 0))), flatPts = g.flat(); if (flatPts.filter((p) => p.y < 0 || others.some((o) => o.gap(p) < 0.01)).length > flatPts.length * 0.72) continue;
      const N = flatPts.map(() => V(0, 0, 0)), k = tone(0.06 + 0.92 * at(0.5, 0, 0).y / tall + 0.07 * luck + (row.hem === false ? -0.14 : 0)), rim = dye(k.clone().lerp(EDGE, 0.6)), face = dye(k), F = [], O = (a, b, c) => F.push(up ? [a, c, b] : [a, b, c]);
      for (let j = 0, A = 0; j < 2; j++) { const S = R[j][1], Q = R[j + 1][1], B = A + S.length; let x = 0, y = 0; // zip two rings of different counts together
        while (x < S.length - 1 || y < Q.length - 1) if (y < Q.length - 1 && (x === S.length - 1 || (S[x] + S[x + 1]) / 2 > (Q[y] + Q[y + 1]) / 2 - 1e-6)) { O(A + x, B + y, B + y + 1); y++; } else { if (j || row.from) O(A + x, B + y, A + x + 1); x++; }
        A = B; }
      for (const [a, b, c] of F) { T.set(flatPts[a], flatPts[b], flatPts[c]).getNormal(n); for (const j of [a, b, c]) N[j].add(n); } N.forEach((v) => v.normalize());
      for (const [a, b, c] of F) tri(md, flatPts[a], flatPts[b], flatPts[c], N[a], N[b], N[c], face);
      if (row.hem === false) continue; const e = HEM.map((s) => at(1, s, THICK)), h = g.at(-1); for (let q = 0; q < HEM.length - 1; q++) { const [a, b] = up ? [q + 1, q] : [q, q + 1]; T.set(h[a], e[a], h[b]).getNormal(n); const f = n.clone(); tri(md, h[a], e[a], h[b], f, f, f, rim); tri(md, h[b], e[a], e[b], f, f, f, rim); } } }
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  m.add(g, M(0xffffff, { side: THREE.DoubleSide }), { in: node, ao: false });
};
// three rows: a crown, a middle row, and a hem that runs into the ground. Colour goes by height in the whole bush, so the mounds read as one plant.
export const rows = (n, o = 0, top = 5) => [{ from: 0, to: 56, n: top, turn: o, lift: 0.1, puff: 0.1 }, { from: 34, to: 92, n, turn: o + 0.5, lift: 0.1, puff: 0.1 }, { from: 66, to: 126, n, turn: o, lift: 0.01, puff: 0.08, hem: false, notch: 0.1 }];
// a big mound in the middle and a smaller one at each side, all upright and in one line
export const BUSH = [{ at: [0, 0.34, 0], r: [0.56, 0.62, 0.54], rows: rows(6, 0, 6) }, { at: [-0.62, 0.2, 0], r: [0.38, 0.4, 0.38], rows: rows(6, 0.25) }, { at: [0.62, 0.2, 0], r: [0.38, 0.4, 0.38], rows: rows(6, -0.25) }];
// colours.leaf: (THREE.Color) -> THREE.Color, applied to every shade. Leave out for the design's own.
export function buildBush({ colours } = {}) { const m = new Model(); grow(m, m.node('crown'), BUSH, colours?.leaf); return m.done({ ao: 0 }); }
// A thick bush to hide in: a tall mound with a smaller one at each corner, so it looks the same from every side. w, h, d in metres:
// a bigger one grows more leaves, never bigger ones, and a long one grows more tall mounds in a line.
const skirt = (r, o = 0) => { const N = Math.max(3, Math.round(r * 3.6)), s = 102 / N, n = Math.max(5, Math.round(r * TAU / 0.76)); // rows, degrees between them, leaves in a row
  return Array.from({ length: N }, (_, i) => { const last = i === N - 1, c = Math.sin(Math.min(90, (i + 0.8) * s) * D); return { from: i * s, to: last ? 126 : (i + 1.68) * s, n: Math.max(5, Math.round(n * c)), turn: o + (i % 2) * 0.5, lift: last ? 0.01 : 0.1, puff: last ? 0.08 : 0.1, ...(last ? { hem: false, notch: 0.1 } : {}) }; }); };
export const hideout = ({ w = 2.2, h = 1.6, d = 2.2 } = {}) => { const k = Math.min(w, d), c = 0.35 * k, s = 0.21 * k, many = 1 + Math.round((Math.max(w, d) / k - 1) * 1.7), along = d > w ? 2 : 0, L = Math.max(w, d) / 2 - 0.45 * k, out = [];
  for (let i = 0; i < many; i++) { const at = [0, h * 0.31, 0]; at[along] = many > 1 ? L * (i / (many - 1) * 2 - 1) : 0; out.push({ at, r: [c, h * 0.62, c], rows: skirt(c, i * 0.25) }); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.push({ at: [x * (w / 2 - s - 0.1), h * 0.165, z * (d / 2 - s - 0.1)], r: [s, h * 0.32, s], rows: skirt(s, 0.12 * x * z) });
  return out; };
export function buildHideout({ w, h, d, colours } = {}) { const m = new Model(); grow(m, m.node('crown'), hideout({ w, h, d }), colours?.leaf); return m.done({ ao: 0 }); }
