// The Goal Star: a gold star folded into ten crisp planes, set in a bevelled gold frame on a bed of amber enamel. The same enamel runs in a groove
// round the edge, so it reads as one made object from the side too. A ring of five light streaks circles its feet.
// Also home of plumpStar(), the round shape of the earlier version, which other pieces may still borrow.
import * as K from '../kit.js';
import { gold, shine, GOLD } from './_pickups_shine.js';
const { THREE, TAU } = K;

// A plump five-pointed star, centred on the origin, facing +Z. The form is five fat tapering arms and a round body melted together like dough.
// Only one twentieth of it is worked out (half an arm, one face); the rest is that piece mirrored and turned, so the symmetry is exact. The shading
// comes from the true form, not from the light mesh laid over it. 460 triangles.
//   R reach, tip / belly = arm thickness at the point and in the middle, body = radius of the round body, melt = how softly it all joins,
//   deep = front-to-back scale, dome = how far the shading follows one even dome, main, shade: body colour and the soft darkening between the arms
export function plumpStar({ R = 0.95, tip = 0.2, belly = 0.36, body = 0.47, melt = 0.12, deep = 0.84, dome = 0.62, main = '#ffd21f', shade = '#f9ab12' } = {}) {
  const L = R - tip, arms = Array.from({ length: 5 }, (_, i) => [Math.sin(i / 5 * TAU), Math.cos(i / 5 * TAU)]), v = TAU / 10, e = 1e-3;
  const f = (x, y, z) => { let s = Math.exp(-(Math.hypot(x, y, z) - body) / melt); for (const [ax, ay] of arms) { const h = K.clamp((x * ax + y * ay) / L, 0, 1); s += Math.exp(-(Math.hypot(x - ax * h * L, y - ay * h * L, z) - K.mix(belly, tip, h * h * (3 - 2 * h))) / melt); } return -melt * Math.log(s); };
  const A = new THREE.Color(main), B = new THREE.Color(shade), c = new THREE.Color(), D = K.V3();
  // where a line from the point (0, o) on the arm's axis, heading (dx, dy, dz), leaves the form
  const hit = (o, dx, dy, dz) => {
    let a = 0, b = 2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(dx * m, o + dy * m, dz * m) < 0) a = m; else b = m; }
    const x = dx * a, y = o + dy * a, z = dz * a, n = K.V3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), (f(x, y, z + e) - f(x, y, z - e)) / deep).normalize();
    n.lerp(D.set(x, y, z * 1.5).normalize(), dome).normalize();
    return { x, y, z: z * deep, n };
  };
  // rows of points from the ridge of the arm (first) round to the outline (last): the valley, the arm, its shoulder, then the round end
  const row = (o, turn, lift, n, o2 = o) => Array.from({ length: n + 1 }, (_, j) => { const q = j / n * TAU / 4, s = Math.sin(q); return hit(K.mix(o, o2, j / n), s * Math.sin(turn) * Math.cos(lift), s * Math.cos(turn) * Math.cos(lift) + Math.sin(lift), Math.cos(q) * Math.cos(lift)); });
  const neck = hit(0, Math.sin(v * 0.78), Math.cos(v * 0.78), 0).y;
  const rows = [row(0, v, 0, 3), row(L * 0.5, TAU / 4, 0, 3, neck), row(L * 0.93, TAU / 4, 0, 3), row(L, TAU / 4, 0.5, 2), row(L, TAU / 4, 1.02, 2), [hit(L, 0, 1, 0)]];
  const valley = Math.hypot(rows[0][3].x, rows[0][3].y), tris = [], off = (a, b) => Math.abs(f((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 / deep));
  for (let k = 0; k < 5; k++) { // sew neighbouring rows together, always along the edge that lies closest to the true form
    const O = rows[k], I = rows[k + 1]; let o = 0, i = 0;
    while (o < O.length - 1 || i < I.length - 1) {
      const stepO = i === I.length - 1 || (o < O.length - 1 && (O.length === I.length && o !== i ? o < i : O.length !== I.length ? (o + 1) / (O.length - 1) <= (i + 1) / (I.length - 1) : off(O[o + 1], I[i]) <= off(O[o], I[i + 1])));
      if (stepO) { tris.push([O[o], O[o + 1], I[i]]); o++; } else { tris.push([O[o], I[i + 1], I[i]]); i++; }
    }
  }
  const pos = [], nor = [], col = [], idx = [], seen = new Map(), clean = (n) => (Math.abs(n) < 1e-5 ? 0 : n);
  for (const [ax, ay] of arms) for (const mx of [1, -1]) for (const mz of [1, -1]) {
    const put = (p) => {
      const turn = (x, y) => [clean(x * mx * ay + y * ax), clean(y * ay - x * mx * ax)], [x, y] = turn(p.x, p.y), z = clean(p.z) * mz, key = [x, y, z].map((q) => Math.round(q * 1e4) + 0).join();
      if (seen.has(key)) return seen.get(key);
      const [nx, ny] = turn(p.n.x, p.n.y), r = Math.hypot(x, y), low = (0.5 - 0.5 * Math.cos(Math.atan2(p.x, p.y) * 5)) * K.sstep(valley * 0.3, valley, r); c.copy(A).lerp(B, low);
      pos.push(x, y, z); nor.push(nx, ny, clean(p.n.z) * mz); col.push(c.r, c.g, c.b); seen.set(key, pos.length / 3 - 1); return pos.length / 3 - 1;
    };
    for (const [a, b, d] of tris) mx * mz < 0 ? idx.push(put(a), put(d), put(b)) : idx.push(put(a), put(b), put(d));
  }
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('color', new F(col, 3)); g.setIndex(idx); return g;
}

// ---------- the main colours; everything else is derived from them or shared with the other gold pickups
export const STAR = { ...GOLD, enamel: '#ea5c0a', light: '#fffde0', tail: '#ffd61f' };

// ---------- the outline: five straight-sided arms, the top one longer, with small blunt points
// Goes round counter-clockwise from the top arm, four points an arm: tip right, tip middle, tip left, valley.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l]; };
const SHAPE = { R: 0.88, r: 0.475, top: 1.1, cut: 0.05 };
const V = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, q = i % 2 ? SHAPE.r : i ? SHAPE.R : SHAPE.R * SHAPE.top; return [-Math.sin(a) * q, Math.cos(a) * q]; });
const N = V.map((q, i) => { const w = V[(i + 1) % 10]; return unit([w[1] - q[1], q[0] - w[0]]); }); // outward; side i runs from corner i to i + 1
const inset = (i, d) => { const a = N[(i + 9) % 10], b = N[i], k = d / (1 + dot(a, b)); return [V[i][0] - (a[0] + b[0]) * k, V[i][1] - (a[1] + b[1]) * k]; };
function loop(d) { // the outline moved inward by d, as a frame maker would: every side stays parallel. Deeper in, the blunt tips run out into points
  const P = []; P.sharp = true;
  for (let i = 0; i < 10; i += 2) {
    const u = unit(V[i]), s = [-u[1], u[0]], A = inset(i, d), a = dot(A, u), t = Math.min(a, dot(V[i], u) - SHAPE.cut - d), h = (a - t) * Math.abs(dot(N[i], u) / dot(N[i], s)), m = Math.min(a, t + h * 0.45);
    if (h > 1e-3) P.sharp = false;
    P.push([u[0] * t - s[0] * h, u[1] * t - s[1] * h], [u[0] * m, u[1] * m], [u[0] * t + s[0] * h, u[1] * t + s[1] * h], inset(i + 1, d));
  }
  return P;
}
// where the outline faces at both ends of each of the 20 pieces: long sides are flat, the blunt tip rolls from one side to the other
const FACE = V.flatMap((q, i) => (i % 2 ? [] : [[N[(i + 9) % 10], unit(q)], [unit(q), N[i]], [N[i], N[i]], [N[i + 1], N[i + 1]]]));

// ---------- the picture: the front on the left (128 x 128), plain strips on the right
const SPAN = 1.3, OY = 0.05, onFace = (x, y) => [(x / SPAN + 0.5) * 0.5, (y - OY) / SPAN + 0.5];
const strip = (n, v = 0.5) => [0.5 + (n + 0.5) / 16, v];
const SIDE = 0, PALE = 1, MAIN = 2, DEEP = 3, ENAMEL = 4, GROOVE = 5;
const D = { rim: 0.032, lip: 0.09, bed: 0.104, foot: 0.172, seat: 0.181 }; // how far in each step of the frame lies

const picture = (C = STAR) => K.paint(256, 128, (g) => {
  g.fillStyle = C.main; g.fillRect(0, 0, 256, 128);
  g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(64, 64); g.scale(128 / SPAN, -128 / SPAN); g.translate(0, -OY); g.lineJoin = 'miter';
  const star = (d, fill) => K.poly(g, loop(d), fill), edge = (d, color, w) => { star(d); g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
  // the star's planes: on each arm one side is pale and one is full gold, both warmer toward the middle
  const P = loop(D.foot - 0.05), pale = K.hex(new THREE.Color(C.pale).lerp(new THREE.Color(C.high), 0.25));
  for (let i = 0; i < 20; i += 4) for (const [q, a, b] of [[P[(i + 19) % 20], pale, C.main], [P[i + 3], C.main, C.deep]]) {
    const t = P[i + 1], s = g.createLinearGradient(...t, 0, 0); s.addColorStop(0.1, a); s.addColorStop(0.6, a); s.addColorStop(1, b); K.poly(g, [[0, 0], t, q], s); g.strokeStyle = s; g.lineWidth = 0.008; g.stroke();
  }
  g.restore();
  const dark = K.hex(new THREE.Color(C.enamel).lerp(new THREE.Color('#8a1c06'), 0.6));
  const cols = { [SIDE]: [[0, C.deep], [0.12, C.main], [0.75, C.main], [1, C.pale]], [PALE]: C.pale, [MAIN]: C.main, [DEEP]: C.deep, [ENAMEL]: [[0, C.enamel], [0.6, C.enamel], [1, dark]], [GROOVE]: [[0, dark], [0.3, C.enamel], [0.7, C.enamel], [1, dark]] };
  for (const [n, c] of Object.entries(cols)) { if (typeof c === 'string') g.fillStyle = c; else { const s = g.createLinearGradient(0, 128, 0, 0); for (const [t, k] of c) s.addColorStop(t, k); g.fillStyle = s; } g.fillRect(128 + n * 16, 0, 16, 128); }
});

// ---------- the solid
class Solid {
  p = []; n = []; uv = []; i = [];
  v(s, [x, y], z, nx, ny, nz, q) { const l = Math.hypot(nx, ny, nz); this.p.push(x * s, y, z * s); this.n.push(nx * s / l, ny / l, nz * s / l); this.uv.push(...(q === 'face' ? onFace(x, y) : q)); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // a band between two outlines, on the front and, turned round, on the back. A, B: [inset, z, how far it faces outward, how far forward]
  band(A, B, n, va = 0.5, vb = va) {
    const a = loop(A[0]), b = loop(B[0]);
    for (const s of [1, -1]) for (let i = 0; i < 20; i++) {
      if (i % 4 < 2 && a.sharp && b.sharp) continue;
      const j = (i + 1) % 20, [m, e] = FACE[i], at = (p, L, w) => this.v(s, p, L[1], w[0] * L[2], w[1] * L[2], L[3], strip(n, L === A ? va : vb));
      this.quad(at(a[i], A, m), at(a[j], A, e), at(b[j], B, e), at(b[i], B, m));
    }
    return this;
  }
  // the groove round the edge, straight through from back to front
  groove(d, z) { const a = loop(d); for (let i = 0; i < 20; i++) { if (i % 4 < 2 && a.sharp) continue; const j = (i + 1) % 20, [m, e] = FACE[i], at = (p, w, k) => this.v(1, p, z * k, w[0], w[1], 0, strip(GROOVE, 0.5 + k * 0.48)); this.quad(at(a[i], m, -1), at(a[j], e, -1), at(a[j], e, 1), at(a[i], m, 1)); } return this; }
  // ten flat planes, folded along each arm and each valley, up to a point in the middle
  planes(d, z, peak) {
    const a = loop(d), O = [0, 0];
    for (const s of [1, -1]) for (let i = 1; i < 20; i += 2) {
      const A = a[i], B = a[(i + 2) % 20], n = K.V3(B[0] - A[0], B[1] - A[1], 0).cross(K.V3(-A[0], -A[1], peak - z)).normalize();
      this.i.push(...[[A, z], [B, z], [O, peak]].map(([p, h]) => this.v(s, p, h, n.x + p[0] * 0.12, n.y + p[1] * 0.12, n.z, 'face'))); // a trace of roundness, so light glides over a plane instead of switching on
    }
    return this;
  }
  done() { const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.uv, 2)); g.setIndex(this.i); return g; }
}
const goldPart = () => new Solid().band([0.022, 0.03, 0.6, -1], [0, 0.04, 0.6, -1], DEEP).band([0, 0.04, 1, -0.05], [0, 0.125, 1, 0.15], SIDE, 0.02, 0.98)
  .band([0, 0.125, 1, 0.15], [D.rim, 0.17, 0.25, 1], PALE).band([D.rim, 0.17, 0.06, 1], [D.lip, 0.17, -0.06, 1], MAIN).band([D.lip, 0.17, -1, 0.5], [D.bed, 0.1, -1, 0.2], DEEP)
  .band([D.foot, 0.1, 1, 0.15], [D.seat, 0.15, 1, 0.5], PALE).planes(D.seat, 0.15, 0.335).done();
const enamelPart = () => new Solid().groove(0.02, 0.033).band([D.bed, 0.1, 0.12, 1], [D.foot, 0.1, -0.12, 1], ENAMEL, 0.98, 0.02).done();

// ---------- the ring of light: five streaks chasing each other round the star's feet, each a bright head with a thinning tail
function streaks({ R = 0.86, w = 0.06, span = 0.94 } = {}) {
  const T = [[0, 0], [0.04, 0.55], [0.1, 0.9], [0.18, 1], [0.36, 0.84], [0.64, 0.44], [1, 0]], n = T.length - 1; // along the streak, thickness
  const p = [], c = [], idx = [], A = new THREE.Color(STAR.light), B = new THREE.Color(STAR.tail), q = new THREE.Color();
  for (let k = 0; k < 5; k++) {
    const b = p.length / 3;
    for (let i = 0; i <= n; i++) { // 0 is the head
      const [t, f] = T[i], a = (k + 0.5 - t * span) / 5 * TAU, s = w * f;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const r = R + dx * s; p.push(Math.sin(a) * r, dy * s * 0.62, Math.cos(a) * r); q.copy(A).lerp(B, K.clamp(t * 1.15 - 0.1 + (dx ? 0.06 : 0), 0, 1)); c.push(q.r, q.g, q.b); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = b + i * 4 + j, d = b + i * 4 + (j + 1) % 4; if (i) idx.push(a, d, a + 4); if (i < n - 1) idx.push(d, d + 4, a + 4); else if (!i) idx.push(a, d, a + 4); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export const MID = 0.95;
let shared = null; // all copies share shapes and materials
const parts = () => (shared ??= (() => {
  const map = picture(), G = gold({ map, fill: 0.82 }), E = shine('#ffffff', { env: 'gloss', map, low: '#b8300c', high: '#ffc860', fill: 0.7, glint: 0.45 });
  for (const m of [G, E]) { m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = map; m.emissiveIntensity = 0.1; } // a little light of its own, so it is found at night
  return { gold: [goldPart(), G], enamel: [enamelPart(), E], light: [streaks(), new THREE.MeshBasicMaterial({ vertexColors: true })] };
})());
function build() {
  const M = new K.Model('goal_star'), q = parts(); M.joint('spin', null, [0, MID, 0]); M.joint('goalHalo', 'spin', [0, -0.72, 0]);
  M.add(...q.gold, 'spin', { name: 'star', receive: false }); M.add(...q.enamel, 'spin', { name: 'enamel', receive: false }); M.add(...q.light, 'goalHalo', { name: 'light', shadow: false, receive: false });
  const g = M.bake(); g.getObjectByName('goalHalo').traverse((o) => { if (o.isMesh) o.castShadow = false; }); return g;
}
function animate(g, t) { const J = g.userData.model.rest(); J.spin.position.y = MID + Math.sin(t * 2) * 0.12; J.spin.rotation.y = t * 1.6; }
export default {
  id: 'goal_star', label: 'Goal Star', family: 'Items', old: 'goal_star',
  blurb: 'A folded gold star set in a gold frame with dark enamel between them, over a ring of five chasing streaks of light.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.9, 2], sensor: true, note: 'touch to win, the same as now' }],
  views: [{ label: 'Goal Star' }],
  notes: 'Joint "spin" is what the game turns and bobs. Joint "goalHalo" holds the ring of light and hides with it. Shapes and materials are shared by all copies, so do not dispose them with a single star.',
};
