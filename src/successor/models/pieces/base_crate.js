// Wooden crate: a toy packing crate, knocked together from real boards. Every rail, post, plank and peg is its own part, so the
// crate that stands on the ground (merged: three meshes) and the one that bursts (skinned: three meshes, one bone a part) are the same boards.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep } = K;
const H = 0.45, D = 0.13, RAIL = 0.155, IN = 0.012, POST = 0.142; // half size, rail depth, rail height, how far posts sit back, post width
const C = { frame: '#a65f2b', frame2: '#96521f', board: ['#ffbd5c', '#f4ad4c', '#ffc970', '#eca342'], tone: ['#ffffff', '#f3ecdf', '#fffdf6', '#ece2d0'], honey: '#ffc05f', core: '#3b1c0e', peg: '#ffd58c', rope: '#fff0cd', knot: '#f1d9a2', straw: '#ffe064', straw2: '#ffcf3a' };
const TEAL = '#08ad9f', CUFF = '#067f7c', CREAM = '#fffae8', POM = '#f2452f';
const rgb = (c) => { const k = new K.THREE.Color(c); return [k.r, k.g, k.b]; };

// ---------- paint
const grain = (g, w, h, seed, n, dark = 'rgba(120,58,14,', a = 0.2) => { // soft wavy strokes along the board, a few knots
  const r = K.rng(seed);
  for (let i = 0; i < n; i++) { const x = (i + 0.2 + r() * 0.6) / n * w, k = 1 + Math.floor(r() * 2), p = r() * TAU, am = 0.8 + r() * 1.6; g.strokeStyle = dark + (a * (0.45 + 0.55 * r())).toFixed(2) + ')'; g.lineWidth = 1 + r() * 2; g.beginPath(); for (let y = -4; y <= h + 4; y += 4) g.lineTo(x + Math.sin(y / h * TAU * k + p) * am, y); g.stroke(); }
};
const PX = 128, WU = 80 / 128; // the frame sheet: grain on the left, end grain, rope and plain white on the right
const stencil = (g, k) => { // Pip's bobble hat, k pixels to the unit
  g.translate(64, 66); g.scale(k, -k); g.lineCap = g.lineJoin = 'round'; g.globalAlpha = 0.95;
  K.poly(g, [[-0.73, -0.24], [-0.74, 0.3, -0.36, 0.5], [0, 0.71, 0.36, 0.5], [0.74, 0.3, 0.73, -0.24]], TEAL);
  K.poly(g, [[-0.755, -0.24], [-0.76, -0.06, -0.72, 0.06], [0, 0.17, 0.72, 0.06], [0.76, -0.06, 0.755, -0.24], [0, -0.13, -0.755, -0.24]], CREAM);
  g.strokeStyle = CUFF; g.lineWidth = 0.32; g.beginPath(); g.moveTo(-0.72, -0.42); g.quadraticCurveTo(0, -0.31, 0.72, -0.42); g.stroke();
  K.oval(g, 0, 0.8, 0.235, 0.225, POM);
};
let ART = null;
const art = () => ART ??= (() => {
  const wood = K.paint(PX, PX, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, PX, PX); g.save(); g.beginPath(); g.rect(0, 0, 80, PX); g.clip(); grain(g, 80, PX, 5, 9); g.restore();
    g.fillStyle = '#ffe2ae'; g.fillRect(82, 0, 46, 46); g.strokeStyle = 'rgba(150,80,28,.5)'; g.lineWidth = 2.6; for (const q of [5, 11.5, 18]) { g.beginPath(); g.ellipse(105, 23, q, q * 0.92, 0.3, 0, TAU); g.stroke(); }
    g.save(); g.beginPath(); g.rect(82, 48, 46, 32); g.clip(); g.strokeStyle = 'rgba(150,84,26,.7)'; g.lineWidth = 3.4; for (let x = -40; x < 60; x += 11.5) { g.beginPath(); g.moveTo(82 + x, 82); g.quadraticCurveTo(82 + x + 12, 66, 82 + x + 32, 46); g.stroke(); } g.restore();
  }, { wrap: true });
  const mark = K.paint(PX, PX, (g) => { // the front panel, 0.62 m square: Pip's hat in stencil paint
    g.fillStyle = C.honey; g.fillRect(0, 0, PX, PX); grain(g, PX, PX, 11, 13);
    stencil(g, 50);
  });
  const lid = K.paint(PX, PX, (g) => { // the lid, 0.66 m square: the same mark across planks that run the other way
    g.fillStyle = C.honey; g.fillRect(0, 0, PX, PX); g.save(); g.rotate(-Math.PI / 2); g.translate(-PX, 0); grain(g, PX, PX, 23, 13); g.restore();
    stencil(g, 50);
  });
  const m = (map) => K.mat('#ffffff', { finish: 'matte', map, vertexColors: true, rim: 0.03 });
  return { wood: m(wood), mark: m(mark), lid: m(lid) };
})();

// ---------- one length of wood, along X. Width is Y, thickness is Z with the good side at +Z. Flat faces with hand-set normals and one
// chamfer between them, so 44 triangles light like a rounded beam. shape(p) bends it; open = no back; ends: 0 = none (hidden in a joint)
function wood(L, W, T, { r = 0.024, cuts = 0, open = false, ends = [1, 1], shape = null, color, uv = 'grain', seed = 1, side = 0.6, fade = 0.84, skip = [] }) {
  const rr = K.rng(seed * 77 + 5), P = [], N = [], U = [], CO = [], I = [], col = rgb(color), u0 = rr() * 0.24 + 0.055, v0 = rr(), w = W / 2, t = T / 2;
  const E = V3(), dp = (p) => (shape ? shape(p.clone()) : p.clone());
  const put = (p, n, b, u) => { // bend the point, and its normal with it
    const q = dp(p); let m = n.clone(); if (shape) { const a = Math.abs(n.x) > 0.5 ? V3(0, 1, 0) : V3(1, 0, 0), c = n.clone().cross(a), e = 0.004; m = dp(E.copy(p).addScaledVector(a, e)).sub(dp(E.copy(p).addScaledVector(a, -e))); const m2 = dp(E.copy(p).addScaledVector(c, e)).sub(dp(E.copy(p).addScaledVector(c, -e))); m.cross(m2).normalize(); if (m.dot(n) < 0) m.negate(); }
    P.push(q.x, q.y, q.z); N.push(m.x, m.y, m.z); U.push(...u); CO.push(col[0] * b, col[1] * b * mix(1, b, 0.15), col[2] * b * mix(1, b, 0.3)); return P.length / 3 - 1;
  };
  // outline round the board, anticlockwise seen from +X: [y, z, normal y, normal z, distance round]
  const O = open ? [[w, -t, 1, 0], [w, t - r, 1, 0], [w - r, t, 0, 1], [-w + r, t, 0, 1], [-w, t - r, -1, 0], [-w, -t, -1, 0]]
    : [[w, -t + r, 1, 0], [w, t - r, 1, 0], [w - r, t, 0, 1], [-w + r, t, 0, 1], [-w, t - r, -1, 0], [-w, -t + r, -1, 0], [-w + r, -t, 0, -1], [w - r, -t, 0, -1]];
  let run = 0; const dist = O.map((q, i) => (i ? run += Math.hypot(q[0] - O[i - 1][0], q[1] - O[i - 1][1]) : 0)), n = O.length;
  const uvAt = (x, d) => [u0 + d * 0.5, v0 + x / 0.95];
  const xs = []; const x0 = -L / 2 + (ends[0] ? r : 0), x1 = L / 2 - (ends[1] ? r : 0); for (let i = 0; i <= cuts + 1; i++) xs.push(mix(x0, x1, i / (cuts + 1)));
  const rows = xs.map((x, k) => O.map((q, i) => put(V3(x, q[0], q[1]), V3(0, q[2], q[3]), (k === 0 || k === xs.length - 1 ? fade : 1) * (q[3] > 0 ? 1 : q[1] < 0 ? side : mix(side, 1, 0.55)), uvAt(x, dist[i]))));
  const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < (open ? n - 1 : n); i++) { if (skip.includes(i)) continue; const j = (i + 1) % n; quad(rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]); }
  for (const s of [0, 1]) {
    if (!ends[s]) continue; const sg = s ? 1 : -1, x = sg * L / 2, R = rows[s ? rows.length - 1 : 0], nx = V3(sg, 0, 0), z0 = open ? -t : -t + r, cs = [[w - r, z0], [w - r, t - r], [-w + r, t - r], [-w + r, z0]];
    const Q = (a, b, c, d) => (s ? quad(a, b, c, d) : quad(d, c, b, a)), T3 = (a, b, c) => (s ? I.push(a, b, c) : I.push(c, b, a));
    const e = cs.map(([y, z]) => put(V3(x, y, z), nx, fade * 0.92, uvAt(x, 0.02 + (w - y)))), cap = uv === 'grain' ? cs.map(([y, z]) => put(V3(x, y, z), nx, 1, [(105 + y / W * 38) / PX, 1 - (23 + z / T * 34) / PX])) : e;
    // end grain is paler than the painted frame
    if (uv === 'grain') for (const q of cap) { const f = rgb('#dd9a55'); for (let k = 0; k < 3; k++) CO[q * 3 + k] = f[k]; }
    Q(cap[0], cap[1], cap[2], cap[3]);
    Q(R[0], R[1], e[1], e[0]); Q(R[2], R[3], e[2], e[1]); Q(R[4], R[5], e[3], e[2]); T3(R[1], R[2], e[1]); T3(R[3], R[4], e[2]);
    if (!open) { Q(R[6], R[7], e[0], e[3]); T3(R[5], R[6], e[3]); T3(R[7], R[0], e[0]); }
  }
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(U, 2)); g.setAttribute('color', new F(CO, 3)); g.setIndex(I); return g;
}
const paintUV = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; };
const flat = (g, c, u = 100 / PX, v = 0.1) => { const k = rgb(c); K.tint(g, () => k); return paintUV(g, u, v); };
const turnY = (g, k) => K.place(g, { r: [0, k * Math.PI / 2, 0] });
function peg() { // a domed peg end, 19 triangles
  const n = 7, P = [], N = [], I = [], r = 0.027; for (const [q, z, o] of [[1, -0.006, 1.6], [0.72, 0.012, 0.35]]) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(o, 1); P.push(c * r * q, s * r * q, z); N.push(c * o / l, s * o / l, 1 / l); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, n + j, i, n + j, n + i); } for (let i = 1; i < n - 1; i++) I.push(n, n + i, n + i + 1);
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(new Array(n * 4).fill(0), 2)); g.setIndex(I); return flat(g, C.peg);
}
function tubeOpen(pts, r, seg, rings) { const c = new K.THREE.CatmullRomCurve3(pts, false, 'centripetal'); return K.skinGrid(seg, rings, (u, v) => { const p = c.getPoint(v), t = c.getTangent(v), a = V3(-t.y, t.x, 0).normalize(), b = t.clone().cross(a); return p.addScaledVector(a, Math.cos(u * TAU) * r).addScaledVector(b, Math.sin(u * TAU) * r); }); }
function knot() { // a fat bun with its back against the board, 33 triangles
  const n = 7, P = [], N = [], I = [], L = [[0.92, 0, 1.6], [0.9, 0.4, 1.1], [0.52, 0.72, 0.5]], r = 0.05; for (const [q, z, o] of L) for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(o, 1), k = q * (z === 0.4 ? 1.08 : 1); P.push(c * r * k, s * r * k * 0.9, z * r * 1.15); N.push(c * o / l, s * o / l, 1 / l); }
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n; I.push(a + i, a + j, a + n + j, a + i, a + n + j, a + n + i); } for (let i = 1; i < n - 1; i++) I.push(2 * n, 2 * n + i, 2 * n + i + 1);
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(new Array(n * 6).fill(0), 2)); g.setIndex(I); return flat(g, C.knot);
}
function spill(x, dx, drop, w, c) { // a stalk that comes out of the gap, bends over the bottom rail and hangs down its face
  const Q = [[0, 0.004, 0.4, 0.8], [0.35, 0.018, 0.458, 1], [0.8, -drop * 0.55, 0.476, 0.9], [1, -drop, 0.464, 0]], P = [], N = []; for (const [f, y, z, k] of Q) for (const s of k ? [-1, 1] : [0]) { P.push(x + dx * f + s * w * k, RAIL + y + s * w * k * dx * 4, z); N.push(s * 0.25, 0.45, 0.85); }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new K.THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(new Array(14).fill(0), 2)); g.setIndex([1, 0, 2, 1, 2, 3, 3, 2, 4, 3, 4, 5, 5, 4, 6]); return flat(g, c);
}
function blade(len, w, bend) { // a flat stalk of straw growing along +Z, seen from both sides
  const P = [-w, 0, 0, w, 0, 0, -w * 0.8, bend * 0.35, len * 0.55, w * 0.8, bend * 0.35, len * 0.55, 0, bend, len], I = [0, 1, 3, 0, 3, 2, 2, 3, 4]; const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(new Array(10).fill(0), 2)); g.setIndex(I); g.setAttribute('normal', new K.THREE.Float32BufferAttribute([0, 0.8, 0.6, 0, 0.8, 0.6, 0, 0.8, 0.6, 0, 0.8, 0.6, 0, 0.6, 0.8], 3)); return K.merge([g, K.flip(g.clone())]);
}

// ---------- every part: { name, geo (in place), m: material, up: the thin axis, so it can land flat }
function parts(full = false) {
  const L = [], add = (name, geo, m, up, o = {}) => L.push({ name, geo, m, up, ...o });
  const wob = (s) => K.rng(s * 131 + 9), Z = [V3(0, 0, 1), V3(1, 0, 0), V3(0, 0, -1), V3(-1, 0, 0)];
  for (let k = 0; k < 4; k++) {
    // rails: one end runs through to the corner, the other butts against its neighbour, like a pinwheel. The outer edges stay true to
    // the cube; only the inner edge wanders
    for (const top of [0, 1]) {
      const r = wob(k * 2 + top), a = (r() - 0.5) * 0.022, b = (r() - 0.5) * 0.022, sg = top ? 1 : -1, len = 2 * H - D + 0.02;
      const g = wood(len, RAIL, D, { color: (k + top) % 2 ? C.frame : C.frame2, seed: k * 2 + top + 1, r: 0.026, side: 0.8, fade: 0.94, shape: (p) => { const f = clamp(0.5 - sg * p.y / RAIL, 0, 1); p.y += f * mix(a, b, p.x / len + 0.5); return p; } });
      add('rail' + k + top, turnY(K.place(g, { p: [(top ? -1 : 1) * (D / 2 - 0.01), top ? 2 * H - RAIL / 2 : RAIL / 2, H - D / 2] }), k), 'wood', Z[k]);
      for (const s of [-1, 1]) { const x = s === (top ? -1 : 1) ? s * (H - 0.065) : s * (H - D - 0.05); add(`peg${k}${top}${s}`, turnY(K.place(peg(), { p: [x, (top ? 2 * H - RAIL / 2 : RAIL / 2) + (r() - 0.5) * 0.014, H], r: [0, 0, r() * 2] }), k), 'wood', Z[k], { small: true }); }
    }
    // corner post, a little fuller in the middle
    const c = H - IN - POST / 2, h = 2 * H - 2 * RAIL + 0.07, g = wood(h, POST, POST, { color: k % 2 ? C.frame2 : C.frame, seed: k + 20, r: 0.03, cuts: 1, ends: full ? [1, 1] : [0, 0], skip: full ? [] : [7], side: 1, fade: 0.8, shape: (p) => { const s = 1 + 0.13 * (1 - (2 * p.x / h) ** 2); p.y *= s; p.z *= s; return p; } });
    add('post' + k, turnY(K.place(K.place(g, { r: [0, 0, Math.PI / 2] }), { p: [c, H, c] }), k), 'wood', Z[k]);
    // three boards a side: uneven widths, lengths and ends, bowed outward like a barrel
    const r = wob(k + 40), WD = [[0.205, 0.178, 0.196], [0.18, 0.21, 0.186], [0.19, 0.176, 0.21], [0.2, 0.19, 0.184]][k], marked = k % 2 === 0; let x = -0.297;
    WD.forEach((w, i) => {
      const cx = x + w / 2; x += w + 0.0085; const lo = RAIL + 0.006 + r() * 0.02, hi = 2 * H - RAIL - 0.006 - r() * 0.02, len = hi - lo, bow = 0.026 + r() * 0.008, tw = (r() - 0.5) * 0.012, mid = i === 1 ? 0.008 : 0;
      const q = wood(len, w, 0.062, { open: !full, cuts: 1, r: 0.019, color: (marked ? C.tone : C.board)[(k + i * 2 + (i === 2 ? 1 : 0)) % 4], seed: k * 3 + i + 30, uv: marked ? 'mark' : 'plain', side: 0.5, fade: 0.88, shape: (p) => { const u = 2 * p.x / len; p.z += bow * (1 - u * u) + mid; p.y += tw * u; p.y *= 1 + 0.02 * (1 - u * u); return p; } });
      K.place(q, { r: [0, 0, Math.PI / 2] }); K.place(q, { p: [cx, (lo + hi) / 2, 0.387] });
      if (marked) { const a = q.attributes.position, u = q.attributes.uv; for (let j = 0; j < a.count; j++) u.setXY(j, a.getX(j) / 0.62 + 0.5, (a.getY(j) - H) / 0.62 + 0.5); }
      add(`board${k}${i}`, turnY(q, k), marked ? 'mark' : 'wood', Z[k]);
    });
  }
  // lid and floor
  let z = -0.313; [0.162, 0.142, 0.168, 0.13].forEach((w, i) => {
    const r = wob(i + 70), g = wood(0.63 - r() * 0.018, w, 0.06, { open: !full, r: 0.018, color: C.tone[(i * 3 + 1) % 4], seed: i + 60, uv: 'lid', side: 0.5, fade: 0.95 }), cz = z + w / 2; z += w + 0.008;
    K.place(g, { r: [-Math.PI / 2, (r() - 0.5) * 0.02, 0] }); K.place(g, { p: [(r() - 0.5) * 0.008, 2 * H - 0.012 - 0.03 - r() * 0.006, cz] });
    const a = g.attributes.position, u = g.attributes.uv; for (let j = 0; j < a.count; j++) u.setXY(j, a.getX(j) / 0.66 + 0.5, 0.5 - a.getZ(j) / 0.66); add('lid' + i, g, 'lid', V3(0, 1, 0));
  });
  let x = -0.313; [0.325, 0.293].forEach((w, i) => { const g = wood(0.625, w, 0.06, { open: !full, r: 0.018, color: C.board[i], seed: i + 80, uv: 'plain', side: 0.5, fade: 0.95 }), cx = x + w / 2; x += w + 0.008; K.place(g, { r: [0, 0, Math.PI / 2] }); K.place(g, { r: [Math.PI / 2, 0, 0], p: [cx, 0.045, 0] }); add('floor' + i, g, 'wood', V3(0, 1, 0)); });
  // the dark inside
  add('inside', flat(new K.THREE.BoxGeometry(0.755, 0.79, 0.755).translate(0, H, 0), C.core), 'wood', V3(0, 1, 0), { inside: true });
  // rope handles through the plain sides, knotted at both ends
  for (const s of [-1, 1]) {
    const y = 0.64, w = 0.195, pts = [V3(w, y, 0.415), V3(w * 0.96, y - 0.045, 0.468), V3(w * 0.62, y - 0.142, 0.497), V3(0, y - 0.178, 0.503), V3(-w * 0.62, y - 0.142, 0.497), V3(-w * 0.96, y - 0.045, 0.468), V3(-w, y, 0.415)];
    const rope = tubeOpen(pts, 0.028, 6, 8), a = rope.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, (83 + a.getX(i) * 44) / PX, 1 - (50 + (Math.round(a.getY(i) * 8) % 2) * 28) / PX); const c = rgb(C.rope); K.tint(rope, () => c);
    const knots = [-1, 1].map((q) => K.place(knot(), { r: [0.12, 0.1 * q, 0.4 * q], p: [q * w, y + 0.008, 0.424] }));
    add('rope' + (s < 0 ? 'L' : 'R'), turnY(K.merge([rope, ...knots]), s), 'wood', V3(s, 0, 0));
  }
  // straw spilling out from under the boards and over the bottom rail
  const tuft = (k, px, list) => add(`straw${k}`, turnY(K.merge(list.map(([at, dx, drop, w], i) => spill(px + at, dx, drop, w, i % 2 ? C.straw2 : C.straw))), k), 'wood', Z[k], { small: true });
  tuft(0, 0.12, [[-0.05, 0.1, 0.05, 0.008], [0.02, -0.075, 0.088, 0.01], [0.05, 0.075, 0.066, 0.009]]);
  tuft(1, -0.17, [[0.03, -0.085, 0.06, 0.009], [-0.03, 0.065, 0.082, 0.008]]);
  tuft(3, 0.12, [[-0.02, 0.085, 0.06, 0.009], [0.03, -0.055, 0.08, 0.008]]);
  return L;
}
let MERGED = null; const merged = () => MERGED ??= Object.fromEntries(['wood', 'mark', 'lid'].map((m) => [m, K.merge(parts().filter((p) => p.m === m).map((p) => p.geo))]));
const names = { wood: 'crateFrame', mark: 'cratePanels', lid: 'crateLid' };
export function crate() { const M = new K.Model('base_crate'); M.joint('sway'); for (const m in names) M.add(merged()[m], art()[m], 'sway', { name: names[m] }); return M; }

function idle(g, t) { // it is a box: now and then it settles on its boards
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) { K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26) * sstep(0, 0.05, u)); J.sway.rotation.y = 0.02 * Math.exp(-u * 5) * Math.sin(u * 30); }
}


// ---------- carried: hugged against his front, a mitten round each near corner, his face looking over the lid
const HOLD = { at: V3(0, 0.3, 0.8), palm: V3(0.5, 0.74, 0.29) }, w0 = V3();
function hug(g, t) { const { pip, box } = g.userData, J = pip.joints, b = Math.sin(t * 2.1) * 0.006; J.head.rotation.set(-0.12 + b, Math.sin(t * 0.7) * 0.08, 0); J.hips.position.y = pip.D.hip; J.spine.rotation.set(-0.06, 0, 0); box.position.copy(HOLD.at); box.position.y += b; g.updateMatrixWorld(true); for (const [k, s] of [['L', -1], ['R', 1]]) pip.reach(k, w0.set(s * HOLD.palm.x, HOLD.palm.y + b, HOLD.palm.z).applyMatrix4(g.matrixWorld)); }
function buildCarried() { const g = new K.THREE.Group(), pip = makePip(), box = crate().bake(); g.add(pip.root, box); Object.assign(g.userData, { pip, box }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }

// ---------- a little pile. Each crate is turned a quarter so the marks and handles mix
const PILE = [[-0.53, 0, 0.02, 0.06], [0.53, 0, -0.03, Math.PI / 2 - 0.05], [0.04, 0.9, 0, -0.2]];
function buildPile() { const g = new K.THREE.Group(); g.userData.crates = PILE.map(([x, y, z, r]) => { const c = crate().bake(); c.position.set(x, y, z); c.rotation.y = r; g.add(c); return c; }); return g; }

// ---------- broken: the same boards, skinned one bone to a part (still three draw calls), plus loose straw from inside
const LOOP = 3.2, POP = 0.14;
export function buildBroken() {
  const L = parts(true), M = new K.Model('base_crate_broken'), R = K.rng(41), box = new K.THREE.Box3();
  for (let i = 0; i < 9; i++) { const g = K.merge([flat(blade(0.2 + R() * 0.1, 0.012, 0.05 + R() * 0.03), i % 2 ? C.straw : C.straw2)]); K.place(g, { r: [0, R() * TAU, 0], p: [(R() - 0.5) * 0.3, H + (R() - 0.5) * 0.3, (R() - 0.5) * 0.3] }); L.push({ name: 'loose' + i, geo: g, m: 'wood', up: V3(0, 1, 0), small: true, loose: true }); }
  const placed = [], q1 = new K.THREE.Quaternion(), up = V3(0, 1, 0);
  L.forEach((p, i) => {
    box.setFromBufferAttribute(p.geo.attributes.position); const c = box.getCenter(V3()), size = box.getSize(V3()); p.c = c; M.joint(p.name, null, c.toArray());
    // where it lands: thin side up, away from the crate, not on top of a board that is there already
    const lay = new K.THREE.Quaternion().setFromUnitVectors(p.up, up), sz = size.clone().applyQuaternion(lay), th = Math.abs(sz.y), len = Math.max(Math.abs(sz.x), Math.abs(sz.z)), alongX = Math.abs(sz.x) > Math.abs(sz.z), base = Math.atan2(c.x, c.z);
    let best = -1; for (let k = 0; k < (p.small ? 1 : 160); k++) {
      const a = (Math.hypot(c.x, c.z) > 0.1 ? base : R() * TAU) + (R() - 0.5) * 2.4, d = mix(0.35, 1.25, Math.sqrt(R())) + (p.small ? 0.1 : 0), yaw = R() * TAU, x = Math.sin(a) * d, z = Math.cos(a) * d, dir = alongX ? [Math.cos(yaw), -Math.sin(yaw)] : [Math.sin(yaw), Math.cos(yaw)], pts = [-1, -0.5, 0, 0.5, 1].map((f) => [x + dir[0] * f * (len / 2 - 0.06), z + dir[1] * f * (len / 2 - 0.06)]);
      let near = 1; if (!p.small) for (const o of placed) for (const u of o) for (const v of pts) near = Math.min(near, Math.hypot(u[0] - v[0], u[1] - v[1]));
      if (near > best) { best = near; p.end = V3(x, th / 2, z); p.q = new K.THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(lay); p.pts = pts; }
    }
    if (!p.small) { placed.push(p.pts); p.end.y += best < 0.13 ? 0.06 : 0; }
    p.top = 0.35 + c.y * 0.7 + R() * 0.45; p.fly = 0.5 + p.top * 0.16 + R() * 0.08; p.spin = (R() < 0.5 ? -1 : 1) * TAU * (p.small ? 2 : 1); p.axis = V3(R() - 0.5, (R() - 0.5) * 0.5, R() - 0.5).normalize(); p.gone = 1.75 + R() * 0.35;
    const n = p.geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let j = 0; j < n; j++) { si[j * 4] = i; sw[j * 4] = 1; } p.geo.setAttribute('skinIndex', new K.THREE.BufferAttribute(si, 4)); p.geo.setAttribute('skinWeight', new K.THREE.BufferAttribute(sw, 4));
  });
  const joints = L.map((p) => p.name); for (const m in names) M.skin(K.merge(L.filter((p) => p.m === m).map((p) => p.geo)), art()[m], joints, { name: names[m] });
  M.root.userData.parts = L; return M.root;
}
const qs = new K.THREE.Quaternion(), ID = new K.THREE.Quaternion();
export function animateBroken(g, t) { // 0 to 0.14 it takes the hit, then the boards fly, land flat, bounce once, lie still and shrink away; a new one pops up
  const J = g.userData.model.rest(), u = ((t % LOOP) + LOOP) % LOOP;
  for (const p of g.userData.parts) {
    const b = J[p.name], s = u - POP; let k = 1;
    if (s < 0) { const h = Math.sin(u / POP * Math.PI) * 0.1; b.position.set(p.c.x * (1 + h), p.c.y * (1 - h), p.c.z * (1 + h)); if (p.loose) b.scale.setScalar(0.001); continue; }
    if (u > 2.6) { // back again, whole
      const f = (u - 2.6) / 0.4; k = f >= 1 ? 1 : Math.max(0.001, 1 + 2.4 * (f - 1) ** 3 + 1.4 * (f - 1) ** 2); if (p.loose) k = 0.001; b.quaternion.identity(); b.position.copy(p.c).multiplyScalar(k); b.scale.setScalar(k); continue;
    }
    if (p.inside) { b.scale.setScalar(0.001); continue; }
    const f = clamp(s / p.fly, 0, 1), out = 1 - (1 - f) ** 1.6, after = s - p.fly, hopT = 0.2, hop = after > 0 && after < hopT ? 4 * after / hopT * (1 - after / hopT) * (p.small ? 0.05 : 0.075) : 0;
    b.position.set(mix(p.c.x, p.end.x, out), mix(p.c.y, p.end.y, f) + 4 * f * (1 - f) * p.top + hop, mix(p.c.z, p.end.z, out));
    b.quaternion.slerpQuaternions(ID, p.q, K.ease(f)); qs.setFromAxisAngle(p.axis, p.spin * (1 - (1 - f) ** 1.3)); if (f < 1) b.quaternion.premultiply(qs);
    if (s > p.gone) k = clamp(1 - (s - p.gone) / 0.28, 0, 1); if (k < 1) { k = k * k * (1 + 1.2 * (1 - k)); b.position.y *= Math.max(0.05, k); } b.scale.setScalar(Math.max(0.001, k));
  }
}

const BOX = (p = [0, 0, 0], r = 0) => ({ type: 'box', size: [0.9, 0.9, 0.9], pos: p, rot: [0, r, 0], note: 'solid, the frame exactly: stand on it, stack it' });
export default {
  id: 'base_crate', label: 'Wooden Crate', family: 'Props', old: 'base_crate',
  blurb: 'A chunky packing crate made of real boards, pegged at the corners, with rope handles and straw spilling out. Pip\'s bobble hat is stencilled on the front, the back and the lid.',
  build: () => crate().bake(), animate: idle, anims: ['idle'], hitbox: [BOX()],
  views: [
    { label: 'On the ground', build: () => crate().bake(), animate: idle, anims: ['idle'] },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.pip.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, BOX(HOLD.at.toArray())] },
    { label: 'Stacked', build: buildPile, animate: (g, t) => g.userData.crates.forEach((c, i) => idle(c, i === 2 ? t : 0)), anims: ['idle'], hitbox: PILE.map(([x, y, z, r]) => BOX([x, y, z], r)) },
    { label: 'Broken', build: buildBroken, animate: animateBroken, anims: ['break'], hitbox: [{ ...BOX(), note: 'gone the moment it breaks; the pieces are only for show' }] },
  ],
  notes: 'Origin at the bottom centre, 0.9 m cube, as before; the code looks up no node names. The corners are a true cube, so crates stack on all sides; only the rope handles (0.075 m), straw (0.03 m) and pegs (0.012 m) stand proud of the hitbox. '
    + 'Joint `sway` (at the floor) is free for a landing squash. Breaking: the crate has no break event today (only pots do), so on a hard hit swap it for buildBroken(), run animateBroken(g, t) from t = 0 and remove it at t = 2.55; after that the gallery pops a new one in. '
    + 'Carrying: the game holds it overhead at 1.72 m, inside the hat of the new Pip, and his arms are too short to reach over his hat. The view shows a hug in front instead: crate at (0, 0.3, 0.8), mittens at (0.5, 0.74, 0.29).',
};
