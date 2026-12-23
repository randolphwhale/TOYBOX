// Secret Curtain. One idea: a plump toy-theatre curtain that Pip walks straight through: the folds bunch up along the rail in front of
// him and close again behind him. It never fades and has no holes, so nobody can see what is behind it until then.
//
// Nodes: `fold0..n` = the cloth, one node per fold (or pair of folds on a very wide curtain), hung on the rail: pivot at the rail height.
// The game should call pose(group, { x, k, push }): x = Pip's place along the curtain (m), k = 0 shut .. 1 parted at x, push = -1..1 swing away.
// Keep x where it was when the opening began until k is back at 0, then the split never jumps from fold to fold.
// Options (the old part's own): size [w, h, d]; look 'drape' | 'vines' | 'hedge'; color = main colour.
import { THREE, Model, M, mats, C, V3, TAU, mix, clamp, sstep, rng, spread, smooth, metreUV, lathe, tube, ring, ball, extrude, picture, warp } from '../worldkit.js';
import { Leaves, leafMat, ramp, berries } from './_bush.js';

const ROSE = 0xea3470, GOLD = 0xffcb3e, CREAM = 0xfff0cf, FOLD = 0.5, LIFT = 0.025;
const LOOKS = ['drape', 'vines', 'hedge'], SIZE = [4, 3.5, 0.3];
const cloth = () => M(0xffffff, { tex: 'cloth', rim: 0.22 });
const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04 });

function plan(opts = {}) {
  const [w, h, d] = (opts.size || SIZE).map((v, i) => Math.max([0.8, 1, 0.1][i], +v || SIZE[i])), look = LOOKS.includes(opts.look) ? opts.look : 'drape';
  const inset = look === 'hedge' ? 0 : 0.09, W = w - inset * 2, n = Math.max(2, Math.round(W / FOLD)), per = Math.max(1, Math.ceil(n / 14)), p = W / n, edges = [];
  for (let i = 0; i < n; i += per) edges.push(-W / 2 + i * p); edges.push(W / 2);
  return { w, h, d, look, W, n, per, p, edges, rail: h - (look === 'hedge' ? 0.12 : 0.17), T: clamp(d / 2, 0.12, 0.34) };
}
const soup = (pos, col, cos = 0.35) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); metreUV(g); return smooth(g, cos); };

// ---- the cloth: half depth of the curtain at a place s (0..1 across one fold) and height y. Valleys nearly close, crowns are plump.
function swell(P, i, s, y) {
  const up = clamp(y / P.rail), k = 0.86 + 0.14 * Math.cos(i * 2.4 + 0.6), pinch = mix(1, 0.52, sstep(0.72, 1, up)), bow = 1 + 0.07 * Math.sin(y * 1.7 + i * 1.9);
  const q = s + 0.055 * Math.sin(y * 1.25 + i * 2.1) * Math.sin(s * Math.PI);
  return 0.022 + (P.T * k * pinch * bow - 0.022) * Math.pow(Math.max(0, Math.sin(q * Math.PI)), 0.72);
}
// One fold between heights ys, front and back, closed at both sides. off = how much prouder than the cloth; paint(s, j, y, lobe) -> [r, g, b]
function foldSkin(P, i, x0, ys, off, paint, seg = 8, close = false) {
  const pos = [], col = [], ss = Array.from({ length: seg + 1 }, (_, a) => { const u = a / seg; return u + Math.sin(u * TAU) * -0.035; });
  const at = (a, j, sd) => { const s = ss[a], y = ys[j], z = swell(P, i, s, y) + off(s, y); return [x0 + s * P.p, y, sd * z]; }, c = (a, j) => paint(ss[a], j, ys[j], Math.sin(ss[a] * Math.PI), a);
  const quad = (A, B, D, E, ca, cb, cd, ce) => { pos.push(...A, ...B, ...D, ...A, ...D, ...E); col.push(...ca, ...cb, ...cd, ...ca, ...cd, ...ce); };
  for (let j = 0; j < ys.length - 1; j++) for (let a = 0; a < seg; a++) for (const s of [1, -1]) {
    const q = [at(a, j, s), at(a + 1, j, s), at(a + 1, j + 1, s), at(a, j + 1, s)], k = [c(a, j), c(a + 1, j), c(a + 1, j + 1), c(a, j + 1)];
    s > 0 ? quad(...q, ...k) : quad(q[1], q[0], q[3], q[2], k[1], k[0], k[3], k[2]);
  }
  for (let a = 0; a < seg; a++) for (const [j, up] of close ? [[0, 0], [ys.length - 1, 1]] : []) { const f = [at(a, j, 1), at(a + 1, j, 1), at(a + 1, j, -1), at(a, j, -1)], k = c(a, j); up ? quad(...f, k, k, k, k) : quad(f[3], f[2], f[1], f[0], k, k, k, k); }
  for (const [a, s] of [[0, -1], [seg, 1]]) for (let j = 0; j < ys.length - 1; j++) { const A = at(a, j, 1), B = at(a, j, -1), D = at(a, j + 1, -1), E = at(a, j + 1, 1), k = c(a, j); s > 0 ? quad(A, B, D, E, k, k, k, k) : quad(B, A, E, D, k, k, k, k); }
  return soup(pos, col);
}
// A leaner leaf than the bushes use (10 triangles, no underside): these lie on a closed wall, so nobody ever sees behind them.
function leaf(bag, P, D, N, L, W, col, tip, flick, floor) {
  const S = V3().crossVectors(D, N).normalize(), rows = [[0, 0.5], [0.36, 1], [0.74, 0.76]], dk = [0.62, 0.94, 1.06];
  const at = (s, t, up) => { const q = P.clone().addScaledVector(D, s * L).addScaledVector(S, t * W / 2).addScaledVector(N, up + flick * L * s * s); if (q.y < floor) q.y = floor; return q; }, nr = (s, t) => N.clone().addScaledVector(S, t * 0.42).addScaledVector(D, 0.15 - s * 0.35).normalize();
  const R = rows.map(([s, w], i) => [-1, 0, 1].map((t) => [at(s, t * w, t ? -0.05 * W : 0.13 * W * w), nr(s, t), col.clone().lerp(tip, s * s + (t ? 0.1 : 0)).multiplyScalar(dk[i] * (t < 0 ? 1.05 : 0.97))])), T = [at(1, 0, 0), nr(1, 0), tip.clone().multiplyScalar(1.05)];
  for (let i = 0; i < 2; i++) { const a = R[i], b = R[i + 1]; bag.quad(a[0], a[1], b[1], b[0]); bag.quad(a[1], a[2], b[2], b[1]); } bag.tri(R[2][0], R[2][1], T); bag.tri(R[2][1], R[2][2], T);
}
const rgb = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
const patchPic = (hex) => picture('cam_curtain-keyhole-' + hex, 128, 128, (g, w) => { const r = w / 2;
  g.fillStyle = '#ffce45'; g.fillRect(0, 0, w, w); g.strokeStyle = '#b8720c'; g.lineWidth = 4; g.setLineDash([9, 8]); g.beginPath(); g.arc(r, r, r - 10, 0, TAU); g.stroke();
  g.fillStyle = '#5a2b86'; g.beginPath(); g.arc(r, r - 13, 19, 0, TAU); g.fill(); g.beginPath(); g.moveTo(r - 8, r - 8); g.lineTo(r + 8, r - 8); g.lineTo(r + 19, r + 38); g.lineTo(r - 19, r + 38); g.closePath(); g.lineJoin = 'round'; g.fill(); });

function drape(m, P, color) {
  const cl = cloth(), e = toy(), base = new THREE.Color(color), alt = base.clone().offsetHSL(0.008, 0.12, 0.075).getHex(), top = P.rail - 0.11, B = 0.25;
  const rows = Math.max(3, Math.round((top - B) / 0.55)), ys = [...Array.from({ length: rows + 1 }, (_, i) => mix(B, top - 0.16, i / rows)), top - 0.05, top], F = 0.21;
  const patchAt = Math.floor(P.n / 2 - 0.5) + (P.n > 3 ? 1 : 0);
  for (let i = 0; i < P.n; i++) {
    const k = Math.floor(i / P.per), ox = P.edges[k], x0 = -P.W / 2 + i * P.p - ox, nd = m.root.getObjectByName('fold' + k) || m.node('fold' + k, [ox, P.rail, 0]), I = (o) => ({ in: nd, p: [0, -P.rail, 0], ...o }), c = i % 2 ? alt : color;
    const cx = x0 + P.p / 2;
    m.add(foldSkin(P, i, x0, ys, () => 0, (s, j, y, l) => rgb(c, mix(0.5, 1.06, Math.pow(l, 0.75))), P.n > 10 ? 6 : 7), cl, I());
    // gathered heading, gold braid and a fringe of fat threads
    const hy = top - 0.17; m.add(foldSkin(P, i, x0, [hy - 0.035, hy, hy + 0.035], (s, y) => (Math.abs(y - hy) < 0.01 ? 0.026 : -0.006), (s, j, y, l) => rgb(GOLD, mix(0.72, 1.04, l)), 5), cl, I());
    m.add(foldSkin(P, i, x0, [F, F + 0.045, F + 0.09], (s, y) => (Math.abs(y - F - 0.045) < 0.01 ? 0.038 : -0.006), (s, j, y, l) => rgb(GOLD, mix(0.74, 1.06, l)), 5), cl, I());
    m.add(foldSkin(P, i, x0, [LIFT, F + 0.02], (s, y) => (y < F - 0.05 ? 0.024 : 0.004), (s, j, y, l, a) => rgb(a % 2 ? 0xffe08a : 0xe89a1e, mix(0.72, 1.05, l) * (j ? 0.86 : 1.02)), P.n > 10 ? 6 : 8, true), cl, I());
    // ring round the rail, with a tab that holds the cloth
    m.add(ring(0, 0.128, 0.128, 0.026, 0.032, { seg: P.n > 10 ? 4 : 5, rings: 10, n: 8 }), cl, { in: nd, p: [cx, -0.03, 0], r: [0, 0, Math.PI / 2], tone: 0xffd45a, ao: false });
    m.add(extrude([[-0.05, 0, 0.01], [0.05, 0, 0.01], [0.04, 0.1, 0.02], [-0.04, 0.1, 0.02]], 0.09, { bevel: 0.015, bseg: 1, steps: 1 }), cl, { in: nd, p: [cx, top - P.rail - 0.035, 0], tone: c });
    if (i === patchAt && P.h > 1.6) { // the secret's own badge, sewn on front and back
      const R = Math.min(0.2, P.p * 0.4), py = clamp(P.h * 0.45, 0.8, 1.75), N = 3, pos = [], uv = [], mat = M(0xffffff, { tex: patchPic(0) });
      for (const sd of [1, -1]) { const at = (r, a) => { const q = Math.min(1, r) * R, dx = Math.cos(a) * q, dy = Math.sin(a) * q; return [cx + dx, py + dy, sd * (r > 1 ? swell(P, i, 0.5 + dx / P.p, py + dy) - 0.01 : mix(swell(P, i, 0.5, py), swell(P, i, 0.5 + dx / P.p, py + dy), 0.5) + 0.024)]; }, U = (r, a) => [0.5 + sd * Math.cos(a) * r / 2, 0.5 + Math.sin(a) * r / 2];
        for (let j = 0; j <= N; j++) for (let a = 0; a < 16; a++) { const v = [[j, a], [j + 1, a], [j + 1, a + 1], [j, a + 1]], t = sd > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const q of t) { const [r, b] = v[q]; pos.push(...at(r / N, b / 16 * TAU)); uv.push(...U(Math.min(1, r / N), b / 16 * TAU)); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.add(smooth(g, 0.2), mat, I({ ao: false }));
    }
  }
  // rail and turned posts
  const wood = mats.wood(0xf0b468), X = P.w / 2 - 0.01, bays = Math.max(1, Math.round((P.h - 0.9) / 1.3));
  m.add(tube([[-X, P.rail, 0], [X, P.rail, 0]], 0.074, 0.074, { seg: 10, rings: Math.max(1, Math.round(P.w)) }), wood);
  for (const s of [-1, 1]) {
    const at = (y) => ({ p: [s * X, y, 0] }), a = 0.3, b = P.h - 0.36, st = (b - a) / bays;
    m.add(lathe([[0, 0], [0.185, 0], [0.19, 0.08], [0.13, 0.14], [0.14, 0.22], [0.1, 0.27], [0, 0.27]], { seg: 12, fillet: 0.025, steps: 1 }), e, { ...at(0), tone: CREAM });
    for (let i = 0; i < bays; i++) { const y = a + i * st; m.add(lathe([[0.1, -0.08], [0.1, 0.02], [0.082, st]], { seg: 12, fillet: 0, steps: 1, cos: 0 }), wood, at(y)); if (i) m.add(lathe([[0.06, -0.055], [0.115, -0.03], [0.115, 0.03], [0.06, 0.055]], { seg: 12, fillet: 0.02, steps: 1 }), e, { ...at(y), tone: GOLD }); }
    m.add(lathe([[0, 0], [0.09, 0], [0.13, 0.05], [0.14, 0.11], [0.14, 0.27], [0.1, 0.32], [0, 0.325]], { seg: 12, fillet: 0.025, steps: 1 }), e, { ...at(P.h - 0.36), tone: CREAM });
    m.add(ring(P.rail, 0.14, 0.14, 0.018, 0.026, { seg: 5, rings: 14, n: 8 }), e, { p: [s * X, 0, 0], tone: GOLD });
    m.add(ball(0.135, 12, 8), e, { ...at(P.h + 0.06), tone: GOLD });
    // tassel cord thrown over the rail beside the post: one end in front, one behind
    const tz = Math.max(0.21, P.T + 0.05), n = m.node(s < 0 ? 'tassel0' : 'tassel1', [s * (X - 0.23), P.rail, 0]), L = Math.min(1.05, P.h * 0.3);
    for (const [q, l] of [[1, L], [-1, L * 0.72]]) {
      m.add(tube([[0, 0.085, 0], [0, 0.05, q * tz * 0.6], [0, -0.09, q * tz], [0, -l, q * tz]], 0.024, 0.024, { seg: 5, rings: 7, up: V3(1, 0, 0) }), cl, { in: n, tone: 0xffc23a, ao: false });
      m.add(ball(0.062, 8, 5), cl, { in: n, p: [0, -l, q * tz], tone: 0xffd45a, ao: false });
      m.add(warp(lathe([[0, 0], [0.1, 0], [0.085, 0.1], [0.045, 0.21], [0, 0.22]], { seg: 14, fillet: 0.02, steps: 1 }), (v) => { const a = Math.atan2(v.x, v.z), k = 1 + 0.1 * Math.cos(a * 7); v.x *= k; v.z *= k; }, 0), cl, { in: n, p: [0, -l - 0.25, q * tz], tone: 0xffb32e, ao: false });
      m.add(ring(0, 0.048, 0.048, 0.018, 0.02, { seg: 5, rings: 10, n: 8 }), cl, { in: n, p: [0, -l - 0.05, q * tz], tone: color, ao: false });
    }
  }
}

// ---- leafy looks: the same folds, grown instead of sewn
function leafy(m, P, color, hedge) {
  const mat = leafMat(), R = rng(41), c0 = color != null ? new THREE.Color(color) : null;
  const G = c0 ? { deep: c0.clone().offsetHSL(0.03, 0, -0.14).getHex(), mid: c0.getHex(), light: c0.clone().offsetHSL(-0.04, 0.05, 0.16).getHex(), tip: c0.clone().offsetHSL(-0.06, 0.05, 0.3).getHex() }
    : hedge ? { deep: 0x1fb070, mid: 0x4fe06a, light: 0xb0f85a, tip: 0xeaff90 } : { deep: 0x22b47e, mid: 0x5fe67c, light: 0xc8fc62, tip: 0xf4ffa0 };
  const tipc = new THREE.Color(G.tip), top = hedge ? P.h - 0.05 : P.rail, bags = [], area = P.W * top, big = Math.max(1, Math.sqrt(area / 15)), L = (hedge ? 0.42 : 0.5) * Math.min(1.35, big), Wd = (hedge ? 0.38 : 0.36) * Math.min(1.35, big);
  const T = hedge ? Math.max(0.13, P.T) : P.T;
  const depth = (i, s, y) => hedge ? T * (1 - 0.16 * Math.pow(Math.abs(s * 2 - 1), 3)) * mix(1, 0.62, sstep(top - 0.22, top, y)) : swell(P, i, s, y) * 1.15 + 0.01;
  for (let i = 0; i < P.n; i++) {
    const k = Math.floor(i / P.per), ox = P.edges[k], x0 = -P.W / 2 + i * P.p - ox, nd = m.root.getObjectByName('fold' + k) || m.node('fold' + k, [ox, P.rail, 0]), bag = bags[k] || (bags[k] = { b: new Leaves(), nd });
    // closed core, so there is nothing to peek through
    const rows = Math.max(3, Math.round(top / 0.7)), ys = Array.from({ length: rows + 1 }, (_, j) => mix(0.012, top, j / rows)), dk = new THREE.Color(G.deep);
    m.add(foldSkin(P, i, x0, ys, (s, y) => depth(i, s, y) - swell(P, i, s, y) - (hedge ? 0.05 : 0.02), (s, j, y) => { if (j === rows && hedge) return rgb(G.light, 0.8); const q = mix(0.55, 0.85, y / top); return [dk.r * q, dk.g * q, dk.b * q]; }, 5, true), mat, { in: nd, p: [0, -P.rail, 0] });
    // leaves hang in overlapping rows, front and back
    const step = hedge ? L * 0.6 : L * 0.62, nr = Math.ceil(top / step), nc = Math.max(1, Math.round(P.p / (Wd * 0.8)));
    for (const sd of [1, -1]) for (let j = 0; j < nr; j++) for (let a = 0; a < nc; a++) {
      const odd = (j + i) % 2 ? 0.25 : -0.25, s = clamp((a + 0.5 + odd * (nc > 1 ? 1 : 0.8) + (R() - 0.5) * 0.22) / nc, 0.06, 0.94), y = top - 0.02 - j * step + (R() - 0.5) * 0.1; if (y < 0.12) continue;
      const z = depth(i, s, y), N = V3((depth(i, s - 0.03, y) - depth(i, s + 0.03, y)) / (0.06 * P.p), hedge ? 0.42 : 0.12, sd).normalize(), D = V3((R() - 0.5) * (hedge ? 1.1 : 0.45) * (Math.abs(s - 0.5) > 0.25 ? 0 : 1) - (s - 0.5) * (hedge ? 0.7 : 0.35), -1, 0); D.addScaledVector(N, -D.dot(N)).normalize();
      const f = clamp((hedge ? 0.26 : 0.16) + 0.36 * y / top + 0.42 * (z / T - 0.5) + (R() - 0.5) * 0.26), col = ramp(f, G), l = Math.min(L * (0.88 + R() * 0.26), (y + 0.02) * 1.05);
      leaf(bag.b, V3(x0 + s * P.p, y - P.rail, sd * (z - 0.02)), D, N, l, Wd * (0.9 + R() * 0.22), col, col.clone().lerp(tipc, 0.3 + 0.4 * f), 0.16 + R() * 0.16, -P.rail + 0.012);
    }
    // crest: big leaves that flop over the top, one long one now and then
    for (let a = 0; a < 2; a++) for (const sd of [1, -1]) {
      const s = (a + 0.5) / 2 + (R() - 0.5) * 0.12, N = V3((R() - 0.5) * 0.3, 1, sd * 0.4).normalize(), D = V3((R() - 0.5) * 0.7, 0, sd); D.addScaledVector(N, -D.dot(N)).normalize(); const col = ramp(0.8 + R() * 0.2, G);
      bag.b.leaf(V3(x0 + s * P.p, top - P.rail + (hedge ? 0.01 : 0.085) + a * 0.012, -sd * (hedge ? 0.1 : 0.05)), D, N, (hedge ? 0.36 : 0.4) + R() * 0.12, 0.34, { col, tip: col.clone().lerp(tipc, 0.6), follow: 0.2, flick: 0.1, floor: -9 });
    }
    // the hedge's two ends are leafy too
    if (hedge) for (const [end, sx] of [[0, -1], [P.n - 1, 1]]) if (i === end) for (let j = 0; j < nr; j++) { const y = top - 0.04 - j * step; if (y < 0.12) continue; const col = ramp(0.3 + 0.35 * y / top + R() * 0.15, G), z = ((j % 2) - 0.5) * 0.1; leaf(bag.b, V3(sx < 0 ? x0 : x0 + P.p, y - P.rail, z), V3(0, -0.98, (R() - 0.5) * 0.4).normalize(), V3(sx, 0.1, 0).normalize(), Math.min(L, y), Wd, col, col.clone().lerp(tipc, 0.4), 0.2, -P.rail + 0.012); }
    // flowers on the vines, berries in the hedge
    for (const sd of [1, -1]) for (let q = 0; q < Math.max(1, Math.round(P.h / (hedge ? 3.2 : 1.7))); q++) {
      if ((i * 5 + q * 3 + (sd > 0 ? 0 : 2)) % (hedge ? 3 : 2)) continue;
      const s = 0.36 + R() * 0.28, y = mix(0.55, top - 0.45, (([0.05, 0.15, 0.62, 0.5, 0.3, 0.35, 0.9, 0.7][(i + (sd > 0 ? 0 : 3)) % 8] * 0.95 + q / Math.max(1, Math.round(P.h / (hedge ? 3.2 : 1.7))) + 0.25) % 1)), p = V3(x0 + s * P.p, y - P.rail, sd * (depth(i, s, y) + (hedge ? 0.13 : 0.15))), N = V3(0, 0.25, sd).normalize();
      if (hedge) berries(m, mat, nd, p, N, 0.9, 0xff4a5e, R() * 6); else bell(m, mat, nd, p, N, i % 4 < 2 ? 0xc79bff : 0xfff4ff, R() * 6);
    }
  }
  bags.forEach(({ b, nd }) => m.add(b.geo(), mat, { in: nd }));
  if (hedge) return;
  // a crooked branch on two forked poles carries the vines
  const bark = mats.bark(0xc98a52), X = P.w / 2 - 0.02, N = Math.max(4, Math.round(P.w / 0.9));
  m.add(tube(Array.from({ length: N + 1 }, (_, i) => [mix(-X - 0.1, X + 0.1, i / N), P.rail + 0.02 + 0.03 * Math.sin(i * 2.3), 0.015 * Math.sin(i * 1.7)]), (v) => 0.075 + 0.012 * Math.sin(v * N * 2.9), undefined, { seg: 8, rings: N * 2 }), bark);
  for (const s of [-1, 1]) {
    m.add(tube([[s * (X + 0.01), 0, 0], [s * (X - 0.03), P.h * 0.35, 0.02], [s * (X + 0.02), P.h * 0.7, -0.01], [s * X, P.rail - 0.02, 0]], (v) => 0.15 - 0.045 * sstep(0, 0.25, v) + 0.012 * sstep(0.8, 1, v), undefined, { seg: 9, rings: 8 }), bark);
    for (const q of [-1, 1]) m.add(tube([[s * X, P.rail - 0.14, q * 0.02], [s * X, P.rail - 0.02, q * 0.095], [s * X, P.rail + 0.13, q * 0.11]], (v) => 0.055 - 0.012 * v, undefined, { seg: 7, rings: 4 }), bark);
    m.add(ring(P.rail - 0.17, 0.115, 0.115, 0.028, 0.045, { seg: 6, rings: 14, n: 8 }), mats.rope(0xf4cf8c), { p: [s * X, 0, 0] });
  }
}
// Fat five-petal vine flower facing N
function bell(m, mat, node, p, N, tone, spin) {
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), N), r = new THREE.Euler().setFromQuaternion(q, 'YXZ'), pt = Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU, k = 0.175 * (0.76 + 0.24 * Math.abs(Math.cos(a * 2.5 + spin))); return [Math.cos(a) * k, Math.sin(a) * k, 0]; });
  m.add(warp(extrude(pt, 0.05, { bevel: 0.018, bseg: 1 }), (v) => { v.z += Math.hypot(v.x, v.y) ** 2 * 2.2; }, 0.3), mat, { in: node, p: p.toArray(), r: [r.x, r.y, r.z], tone, ao: false });
  m.add(ball(0.058, 8, 5, 1, 1, 0.8), mat, { in: node, p: p.clone().addScaledVector(N, 0.035).toArray(), tone: 0xffd23c, ao: false });
}

// Fold edges slide along the rail: a gap opens at the edge nearest to x and the cloth beside it bunches up.
export function pose(group, { x = 0, k = 0, push = 0 } = {}) {
  const P = group.userData.curtain; if (!P) return; const E = P.edges, n = E.length - 1; let s = 1;
  for (let i = 1; i < n; i++) if (Math.abs(E[i] - x) < Math.abs(E[s] - x)) s = i;
  const c = E[s], end = [c - E[0], E[n] - c], gap = 0.68 * clamp(k), slide = (e, left) => { const side = left ? 0 : 1, d = Math.abs(e - c), R = Math.min(2.4, end[side]), g = Math.min(gap, R * 0.62); return c + (left ? -1 : 1) * (d < R ? g + d * (R - g) / R : d); };
  for (let i = 0; i < n; i++) {
    const o = group.getObjectByName('fold' + i); if (!o) continue; const left = i < s, a = slide(E[i], left), b = slide(E[i + 1], left), q = (b - a) / (E[i + 1] - E[i]);
    o.position.x = a; o.scale.set(q, 1, 1 + (1 - q) * 0.45);
    const near = Math.max(0, 1 - Math.abs((a + b) / 2 - c) / 2.6); o.rotation.x = -push * 0.12 * near * near * (3 - 2 * near);
  }
}

export default {
  id: 'cam_curtain', label: 'Secret Curtain', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), P = plan(opts), col = opts.color != null && opts.color !== '' && !Number.isNaN(new THREE.Color(opts.color).r) ? new THREE.Color(opts.color).getHex() : null;
    P.look === 'drape' ? drape(m, P, col ?? ROSE) : leafy(m, P, col, P.look === 'hedge');
    const g = m.done({ ao: P.look === 'drape' ? 0.4 : 0.32 }); g.userData.curtain = { edges: P.edges }; g.userData.strips = P.edges.slice(1).map((_, i) => g.getObjectByName('fold' + i)); return g; // strips: the old entity's name for what it sways
  },
  pose,
  animate(group, t, opts = {}) {
    const E = group.userData.curtain.edges, n = E.length - 1;
    if (opts.state === 'walk') { // Pip steps through every five seconds
      const u = t % 5, k = sstep(0.5, 1.3, u) * (1 - sstep(2.9, 3.9, u)); pose(group, { x: opts.x ?? 0, k, push: Math.sin(clamp((u - 0.4) / 1.6) * Math.PI) * 0.8 - Math.sin(clamp((u - 2.9) / 1.6) * TAU) * 0.35 });
    } else pose(group, { x: opts.x ?? 0, k: opts.state === 'open' ? 1 : 0 });
    const w = TAU / 5; for (let i = 0; i < n; i++) group.getObjectByName('fold' + i).rotation.x += 0.013 * Math.sin(t * w - i * 0.7); // the lightest breath of air
    for (const i of [0, 1]) { const o = group.getObjectByName('tassel' + i); if (o) o.rotation.z = 0.05 * Math.sin(t * w * 2 + i * 1.3); }
  },
  variants: [
    { label: 'Closed', opts: {} },
    { label: 'Pip walks through', opts: { state: 'walk' } },
    { label: 'Parted', opts: { state: 'open' } },
    { label: 'Small, 2 x 2.6 m', opts: { size: [2, 2.6, 0.3] } },
    { label: 'Long, 10 x 3.5 m', opts: { size: [10, 3.5, 0.3] } },
    { label: 'Big stage, 7 x 6 m, deep folds', opts: { size: [7, 6, 0.6] } },
    { label: 'Another colour', opts: { color: 0x4a6cf0 } },
    { label: 'Vines', opts: { look: 'vines' } },
    { label: 'Vines, Pip walks through', opts: { look: 'vines', state: 'walk' } },
    { label: 'Hedge', opts: { look: 'hedge' } },
    { label: 'Hedge, Pip walks through', opts: { look: 'hedge', state: 'walk' } },
  ],
  hitbox: (opts = {}) => { const P = plan(opts), veil = { type: 'box', size: [P.w, P.h - 0.05, P.T * 2 + 0.06], pos: [0, 0, 0], sensor: true, note: 'curtain: Pip walks straight through, but the camera never sees through it' };
    if (P.look === 'hedge') return [veil]; return [veil, ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.14, P.h + 0.1], pos: [s * (P.w / 2 - 0.02), 0, 0], note: 'post' })), { type: 'box', size: [P.w, 0.15, 0.15], pos: [0, P.rail - 0.075, 0], note: 'rail' }]; },
  notes: 'A toy theatre curtain with thick folds, gold fringe, rings on a wooden rail and a tassel at each end. A keyhole patch hints that it keeps a secret. It never fades: when Pip walks up to it the folds slide aside just where he is and close again behind him. Making it wider adds folds. It can also be a veil of flowering vines or a leafy hedge. The posts and the rail are solid; the curtain itself is not.',
};
