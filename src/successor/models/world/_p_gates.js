import { THREE, V3, TAU, lathe, extrude, smooth, sstep, clamp, mergeGeos } from '../worldkit.js';
// Shared by the race markers and the time-trial gates: plump numerals, the round white sign with one emblem, the bowed arch, and the three race colours.
import { shine, plain, WHITE, INK, GREEN } from './_plain.js';
export const RACE = { waiting: 0x3f8df5, next: 0xffb31a, passed: GREEN }; // not yet, fly here now, done
export const raceState = (o) => (RACE[o?.state] ? o.state : 'waiting');

// Numerals as strokes in a box 0.6 wide and 1 high, centred. A stroke that starts with 1 is a closed loop.
const S = {
  0: [[1, 0, 0.5, -0.27, 0.25, -0.27, -0.25, 0, -0.5, 0.27, -0.25, 0.27, 0.25]], 1: [[0, -0.2, 0.27, 0.06, 0.5], [0, 0.06, 0.5, 0.06, -0.5]],
  2: [[0, -0.27, 0.25, 0, 0.5, 0.27, 0.22, 0.02, -0.15, -0.28, -0.5], [0, -0.28, -0.5, 0.3, -0.5]], 3: [[0, -0.25, 0.36, 0, 0.5, 0.25, 0.27, -0.02, 0.05], [0, -0.02, 0.05, 0.28, -0.2, 0, -0.5, -0.27, -0.33]],
  4: [[0, 0.12, -0.5, 0.12, 0.5], [0, 0.12, 0.5, -0.3, -0.18], [0, -0.3, -0.18, 0.3, -0.18]], 5: [[0, 0.25, 0.5, -0.22, 0.5], [0, -0.22, 0.5, -0.25, 0.06], [0, -0.25, 0.06, 0.05, 0.13, 0.28, -0.17, 0.02, -0.5, -0.27, -0.36]],
  6: [[0, 0.17, 0.5, -0.15, 0.2, -0.27, -0.2], [1, 0, 0.08, -0.27, -0.2, 0, -0.5, 0.27, -0.2]], 7: [[0, -0.27, 0.5, 0.28, 0.5], [0, 0.28, 0.5, 0.05, 0.05, -0.08, -0.5]],
  8: [[1, 0, 0.5, -0.22, 0.28, 0, 0.05, 0.22, 0.28], [1, 0, 0.05, -0.27, -0.23, 0, -0.5, 0.27, -0.23]], 9: [[0, -0.17, -0.5, 0.15, -0.2, 0.27, 0.2], [1, 0, -0.08, 0.27, 0.2, 0, 0.5, -0.27, 0.2]],
  '-': [[0, -0.18, 0, 0.18, 0]], ':': [[0, 0, 0.2, 0, 0.21], [0, 0, -0.25, 0, -0.24]], '.': [[0, 0, -0.5, 0, -0.49]],
};
const pts = ([, ...a]) => Array.from({ length: a.length / 2 }, (_, i) => V3(a[i * 2], a[i * 2 + 1], 0)), wide = (c) => (c === ':' || c === '.' ? 0.3 : 0.82);
const lay = (s) => { s = String(s); const L = [...s].reduce((a, c) => a + wide(c), 0); let x = -L / 2; return [...s].map((c) => { const o = [c, x + wide(c) / 2]; x += wide(c); return o; }); };
// one painted stroke with round ends, lying flat and facing +Z
export function stroke(P, w, closed = false, n = P.length < 3 ? 1 : closed ? 16 : 10) {
  const c = new THREE.CatmullRomCurve3(P, closed, 'centripetal'), pos = [], q = Array.from({ length: n + 1 }, (_, i) => { const v = i / n, p = c.getPointAt(v), t = c.getTangentAt(v); return [p, V3(-t.y * w, t.x * w, 0), t]; }), tri = (...a) => a.forEach((v) => pos.push(v.x, v.y, 0));
  for (let i = 0; i < n; i++) { const [p, d] = q[i], [r, e] = q[i + 1], A = p.clone().add(d), B = p.clone().sub(d), C = r.clone().add(e), D = r.clone().sub(e); tri(A, B, D, A, D, C); }
  if (!closed) for (const [p, , t] of [q[n], [q[0][0], 0, q[0][2].clone().negate()]]) { const a0 = Math.atan2(t.y, t.x) - Math.PI / 2, at = (i) => V3(p.x + Math.cos(a0 + i * Math.PI / 5) * w, p.y + Math.sin(a0 + i * Math.PI / 5) * w, 0); for (let i = 0; i < 5; i++) tri(p, at(i), at(i + 1)); }
  const g = new THREE.BufferGeometry(), N = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: N * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(N * 2), 2)); return g;
}
// painted numerals, `h` metres high; two digits squeeze a little
export function digits(n, h) {
  const t = String(n), k = t.length > 1 ? 0.8 : 1;
  return mergeGeos(lay(t).flatMap(([c, x]) => (S[c] || []).map((q) => stroke(pts(q), 0.1, !!q[0]).translate(x, 0, 0)))).scale(h * k, h * k, 1);
}
// the same numerals drawn on a canvas, for times that change while playing
export function writeTime(g, text, cx, cy, h, color) {
  g.strokeStyle = color; g.lineWidth = h * 0.2; g.lineCap = g.lineJoin = 'round';
  for (const [c, x] of lay(text)) for (const q of S[c] || []) { const P = new THREE.CatmullRomCurve3(pts(q), !!q[0], 'centripetal').getPoints(24); g.beginPath(); for (const p of P) g.lineTo(cx + (x + p.x) * h, cy - p.y * h); g.stroke(); }
}
export const coin = (r, d, seg = 16) => lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], { seg, fillet: Math.min(d * 0.35, r * 0.2), steps: 2, cos: 0.86 }).rotateX(Math.PI / 2);
export const flat = (outline, o) => extrude(outline, 0.12, { bevel: 0.035, round: 0.05, steps: 1, bseg: 1, ...o });
export const tick = (k = 1) => flat([[-0.5, 0.02], [-0.33, 0.19], [-0.12, -0.02], [0.33, 0.43], [0.5, 0.26], [-0.12, -0.36]].map(([x, y]) => [x * k, y * k]).reverse());
// an emblem lies on the sign: throw away the half nobody can see
function front(g) { g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, keep = []; for (let i = 0; i < P.count; i += 3) if (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2) > -0.06) keep.push(i, i + 1, i + 2);
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const n = a.itemSize, q = new Float32Array(keep.length * n); keep.forEach((v, i) => { for (let j = 0; j < n; j++) q[i * n + j] = a.array[v * n + j]; }); o.setAttribute(k, new THREE.BufferAttribute(q, n)); } return o; }
// The round sign: white coin with emblems on both faces, so it reads the same from either side. show(name) turns one emblem on.
export function sign(m, name, p, r, d, emblems, parent) {
  const n = m.node(name, p, parent); m.add(coin(r, d), shine(WHITE), { in: n, ao: false });
  for (const [key, [geo, mat]] of Object.entries(emblems)) { const e = m.node(key, [0, 0, 0], n), half = front(geo); for (const f of [1, -1]) m.add(half, mat, { in: e, p: [0, 0, f * (d / 2 + 0.012)], r: [0, f > 0 ? 0 : Math.PI, 0], ao: false, shadow: false }); }
  return n;
}
export const show = (g, names, on) => { for (const n of names) { const e = g.getObjectByName(n); if (e) e.visible = n === on; } };

// ---- the time-trial arch: one bowed piece, posts slide apart with the width, its thickness never changes
export const SIGN_Y = 5.44, SIGN_R = 0.98, half = (o) => clamp(+(o?.width ?? 6) || 6, 2, 24) / 2;
export function arch(m, o, color) {
  const w = half(o), a = w - 0.22, b = w + 0.32, r = Math.min(0.8, a * 0.8), N = 6, bow = (W, y0, y1) => Array.from({ length: N + 1 }, (_, i) => { const x = -1 + 2 * i / N; return [x * W, y1 - (y1 - y0) * x * x, i % N ? 0 : 1]; });
  const top = (W, y0, y1, R) => bow(W, y0, y1).map(([x, y, c]) => [x, y, c * R]);
  m.add(smooth(extrude([[-b - 0.12, 0, 0], [-a, 0, 0], ...top(a, 3.45, 3.85, r), [a, 0, 0], [b + 0.12, 0, 0], ...top(b, 4.2, 4.6, r + 0.3).reverse()], 0.8, { bevel: 0.15, steps: 2, bseg: 2 }), 0.6), shine(color), { shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.8, y) });
}
export const archHit = (o) => { const w = half(o); return [...[-1, 1].map((s) => ({ type: 'box', size: [0.58, 4.2, 0.8], pos: [s * (w + 0.06), 0, 0], note: 'post' })), { type: 'box', size: [2 * w, 0.8, 0.8], pos: [0, 3.72, 0], note: 'arch' }, { type: 'cylinder', size: [SIGN_R, 0.5], pos: [0, SIGN_Y, -0.25], rot: [Math.PI / 2, 0, 0], note: 'round sign' }]; };
export const ink = () => plain(INK);
