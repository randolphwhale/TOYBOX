// Shared foliage for the bush family: rounded clumps shingled with fat, curled leaves. Everything is one painted material, coloured per vertex.
import { THREE, V3, M, TAU, mix, clamp, sstep, rng, ball } from '../worldkit.js';

export const leafMat = () => M(0xffffff, { tex: 'leaves', rim: 0.26 });
const lin = (h) => new THREE.Color(h);
export const GREENS = { deep: 0x1ea65e, mid: 0x46da5c, light: 0xaef24e, tip: 0xe8ff86 }; // cool shade, warm lime tops: both differ from the grass
export function ramp(k, P = GREENS) { const a = lin(P.deep), b = lin(P.mid), c = lin(P.light); return k < 0.5 ? a.lerp(b, k * 2) : b.lerp(c, k * 2 - 1); }

// Triangle bag with its own normals and colours.
export class Leaves {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.leaves = 0; }
  tri(a, b, c) { for (const [p, n, k] of [a, b, c]) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); this.u.push(p.x + p.z * 0.35, p.y + p.z * 0.6); } }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }

  // One fat leaf. P = root, D = where the tip points, N = away from the plant. follow = radius of the ball it lies on, flick = how far the tip lifts.
  leaf(P, D, N, L, W, { col, tip, follow = 0.5, flick = 0.35, soft = 0.35, floor = 0.012 } = {}) {
    const S = V3().crossVectors(D, N).normalize(), rows = [[0, 0.55], [0.32, 0.98], [0.62, 0.92], [0.86, 0.52]], R = [];
    const at = (s, t, up) => { const x = s * L, y = -x * x / (2 * follow) * 0.8 + flick * L * s * s * s + up; const q = P.clone().addScaledVector(D, x).addScaledVector(S, t).addScaledVector(N, y); if (q.y < floor) q.y = floor; return q; };
    const shade = (s, m) => col.clone().lerp(tip, clamp(s * s * 0.95 + (m ? 0 : 0.08))).multiplyScalar(mix(0.7, 1.04, sstep(0.1, 0.85, s)) * (m && s < 0.8 ? 0.94 : 1));
    const nrm = (s, t) => N.clone().addScaledVector(S, t * 0.55 * (1 - soft) * 2).addScaledVector(D, s * 0.4 - 0.12).normalize();
    for (const [s, w] of rows) R.push([[at(s, -w * W / 2, -0.07 * W * w), nrm(s, -1), shade(s)], [at(s, 0, W * 0.17 * w), nrm(s, 0), shade(s, 1)], [at(s, w * W / 2, -0.07 * W * w), nrm(s, 1), shade(s)]]);
    const T = [at(1, 0, 0.01), nrm(1, 0), shade(1)], dark = col.clone().multiplyScalar(0.62), un = N.clone().multiplyScalar(-0.5).add(D).normalize(), B = (v) => [v[0], un, dark];
    for (let i = 0; i < 3; i++) { const a = R[i], b = R[i + 1]; this.quad(a[0], a[1], b[1], b[0]); this.quad(a[1], a[2], b[2], b[1]); }
    this.quad(B(R[1][0]), B(R[3][0]), B(R[3][2]), B(R[1][2]));
    this.tri(R[3][0], R[3][1], T); this.tri(R[3][1], R[3][2], T); this.tri(B(R[3][0]), B(T), B(R[3][2])); this.leaves++;
  }
}

// A clump: { c centre, n axis (outward), r radius across, h radius along the axis }. Surface point, normal and downhill direction at (a from axis, b round it).
export function frame(q) { if (q.e1) return q; q.n = (q.n || V3(0, 1, 0)).clone().normalize(); q.e1 = V3().crossVectors(Math.abs(q.n.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0), q.n).normalize(); q.e2 = V3().crossVectors(q.n, q.e1); return q; }
export function onClump(q, a, b, out = 0) {
  frame(q); const side = q.e1.clone().multiplyScalar(Math.cos(b)).addScaledVector(q.e2, Math.sin(b)), sa = Math.sin(a), ca = Math.cos(a);
  const N = side.clone().multiplyScalar(sa / q.r).addScaledVector(q.n, ca / q.h).normalize(), T = side.clone().multiplyScalar(ca * q.r).addScaledVector(q.n, -sa * q.h).normalize();
  return { p: q.c.clone().addScaledVector(q.n, ca * q.h).addScaledVector(side, sa * q.r).addScaledVector(N, out), N, T };
}
export function inside(q, p, k = 1) { frame(q); const d = p.clone().sub(q.c), y = d.dot(q.n), x2 = d.lengthSq() - y * y; return y * y / (q.h * q.h) + x2 / (q.r * q.r) < k * k; }

// Paint one clump into the bag: a deep core and rows of overlapping leaves. others = clumps that may hide some of them; keep(p, tip) = extra filter.
export function clump(bag, q, { L = 0.3, W = 0.24, reach = 1.75, others = [], keep = null, top = 1, R = rng(1), P = GREENS, droop = 0.35, core = 0.9, bright = 0, dense = 1, seg = 10, rings = 5, coreTo = reach, coreCol = P.deep } = {}) {
  frame(q); const G = [], deep = lin(coreCol);
  for (let j = 0; j <= rings; j++) { G.push([]); for (let i = 0; i <= seg; i++) { const o = onClump({ ...q, r: q.r * core, h: q.h * core }, Math.max(0.001, j / rings * coreTo), i / seg * TAU); o.p.y = Math.max(0.005, o.p.y); G[j].push([o.p, o.N, deep.clone().multiplyScalar(mix(0.7, 0.95, clamp(o.p.y / top)))]); } }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = G[j][i], b = G[j][i + 1], c = G[j + 1][i + 1], d = G[j + 1][i]; if (others.some((o) => [a, b, c, d].every((v) => inside(o, v[0], 0.85)))) continue; if (j) this_tri(bag, a, c, b, q); this_tri(bag, a, d, c, q); }
  const size = (q.r + q.h) / 2, step = L * 0.62 / size / dense, tint = lin(P.tip);
  let row = 0; for (let a = 0.12; a < reach; a += step, row++) {
    const n = row === 0 ? 5 : Math.max(5, Math.round(TAU * Math.sin(a) * q.r / (W * 0.84) * dense)), off = R() * TAU;
    for (let i = 0; i < n; i++) {
      const b = off + (i + (R() - 0.5) * 0.3) / n * TAU, o = onClump(q, a + (R() - 0.5) * step * 0.25, b, row ? 0.004 - 0.03 * L : -0.22 * L); if (o.p.y < 0.03) continue;
      const D = o.T.clone().add(V3(0, -droop, 0)); D.addScaledVector(o.N, -D.dot(o.N)).normalize(); const l = L * (row ? 0.94 + R() * 0.2 : 0.74); if (!row) D.addScaledVector(o.N, 0.75).normalize(); const up = row ? o.N : V3().crossVectors(V3().crossVectors(D, o.N), D).normalize(); const mid = o.p.clone().addScaledVector(D, l * 0.55), tip = o.p.clone().addScaledVector(D, l);
      if (others.some((x) => inside(x, mid, 0.97) && inside(x, tip, 1.02)) || (keep && !keep(mid, tip))) continue;
      const k = clamp(0.12 + 0.55 * sstep(0, 1, o.p.y / top) + 0.38 * Math.max(-0.4, o.N.y) + bright + (R() - 0.5) * 0.16), col = ramp(k, P);
      bag.leaf(o.p, D, up, l, W * (0.92 + R() * 0.2), { col, tip: col.clone().lerp(tint, 0.2 + 0.4 * k), follow: size * 1.12, flick: 0.3 + R() * 0.16 });
    }
  }
}
function this_tri(bag, a, b, c, q) { const e = b[0].clone().sub(a[0]).cross(c[0].clone().sub(a[0])); e.dot(a[1]) >= 0 ? bag.tri(a, b, c) : bag.tri(a, c, b); }

// Turn +Y of a small ornament to a direction.
export const aim = (N, spin = 0) => { const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), N).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), spin)), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return [e.x, e.y, e.z]; };
// Fat five-petal blossom facing N; k = size (1 = 0.3 m wide)
export function blossom(m, mat, node, p, N, k, petal, heart, spin = 0) {
  const place = (x, y, z) => V3(x, y, z).multiplyScalar(k).applyEuler(new THREE.Euler(...aim(N, spin), 'YXZ')).add(p).toArray();
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, tilt = V3(Math.sin(a) * -0.32, 1, Math.cos(a) * -0.32).normalize().applyEuler(new THREE.Euler(...aim(N, spin), 'YXZ'));
    m.add(ball(1, 8, 5, 0.08, 0.042, 0.082), mat, { in: node, p: place(Math.sin(a) * 0.082, 0.03, Math.cos(a) * 0.082), r: aim(tilt), s: k, tone: petal, ao: false, shade: (x, y) => 1.12 + y * 3 }); }
  m.add(ball(1, 7, 4, 0.056, 0.048, 0.056), mat, { in: node, p: place(0, 0.052, 0), r: aim(N), s: k, tone: heart, ao: false, shade: 1.2 });
}
// Three fat berries sitting in the leaves
export function berries(m, mat, node, p, N, k, tone, spin = 0) {
  const e = new THREE.Euler(...aim(N, spin), 'YXZ');
  for (const [a, r, y] of [[0, 0.088, 0.055], [2.2, 0.08, 0.04], [4.2, 0.074, 0.04]]) { const q = V3(Math.sin(a) * 0.082, y, Math.cos(a) * 0.082).multiplyScalar(k).applyEuler(e).add(p);
    m.add(ball(r * k, 9, 6), mat, { in: node, p: q.toArray(), tone, ao: false, shade: (x, yy) => 1.05 + yy * 2 }); }
}
