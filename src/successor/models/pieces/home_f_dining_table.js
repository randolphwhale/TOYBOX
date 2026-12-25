import { THREE, Model, M, V3, lathe, tube, mix, clamp, TAU } from '../worldkit.js';
import { WOOD, rgba, atlas, vgrad } from './_furniture_paint.js';
// A joiner's table: four broad boards held by a breadboard end at each side, four square tapered legs, a gently curved apron.
// The seams are real grooves. One plain runner, one plain vase, one flower. Everything else is left quiet on purpose.
const W = 1.5, H = 0.78, D = 1;
const HX = 0.739, HZ = 0.5, BB = 0.19, T = 0.09, X0 = HX - BB, PZ = HZ - 0.011; // half length, half depth, breadboard width, thickness, where the boards end, their half depth
const LEG = { x: 0.634, z: 0.39, fx: 0.673, fz: 0.433, w: 0.14, f: 0.1 }; // centre at the top, at the foot; width at the top, at the foot
const RW = 0.18, TH = 0.007, DROP = 0.17, BEND = 0.022; // runner: half width, thickness, hang, radius of the turn
const BLUE = '#6db4e6', RED = '#d9443c', GLAZE = '#2f62b8';

// ------------------------------------------------------------------ colour
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
const from = (h, s, l) => hex(new THREE.Color().setHSL((h + 1) % 1, clamp(s), clamp(l), THREE.SRGBColorSpace));
const move = (c, dl, dh = 0) => { const q = hsl(c); return from(q.h + dh, q.s, q.l + dl); };
function woods(base) { // the family wood, or the same set of tones moved to a maker's colour
  if (!base) return WOOD; const a = hsl(WOOD.panel.base), b = hsl(base), o = {};
  for (const [k, set] of Object.entries(WOOD)) { o[k] = {}; for (const [n, c] of Object.entries(set)) { const q = hsl(c); o[k][n] = from(q.h - a.h + b.h, q.s * b.s / a.s, q.l > a.l ? 1 - (1 - q.l) * (1 - b.l) / (1 - a.l) : q.l * b.l / a.l); } }
  return o;
}

// ------------------------------------------------------------------ the picture, 256 x 256
const S = 256, R = { top: [0, 0, 256, 148], bread: [0, 150, 32, 106], leg: [34, 150, 120, 28], apron: [34, 180, 120, 24], cloth: [34, 206, 120, 50],
  edge: [158, 150, 14, 14], seam: [174, 150, 14, 14], deep: [190, 150, 14, 14], frame: [206, 150, 14, 14], hem: [222, 150, 14, 14], glaze: [158, 166, 14, 14], inside: [174, 166, 14, 14], white: [190, 166, 14, 14], eye: [206, 166, 14, 14], green: [222, 166, 14, 14] };
const ROWS = [0, 0.205, 0.5, 0.795, 1]; // where the boards meet
function stroke(g, x, y, len, wide, bow, c, vert) { // one long grain stroke, fading to a point at both ends
  const p = (u, v) => (vert ? [x + v, y + u] : [x + u, y + v]); g.fillStyle = c; g.beginPath(); g.moveTo(...p(0, 0)); g.quadraticCurveTo(...p(len * 0.45, bow - wide), ...p(len, 0)); g.quadraticCurveTo(...p(len * 0.55, bow + wide), ...p(0, 0)); g.fill();
}
function paintAll(g, { panel, frame, deep }, cloth, glaze) {
  g.fillStyle = frame.base; g.fillRect(0, 0, S, S); const flat = (k, c) => { const [x, y, w, h] = R[k]; g.fillStyle = c; g.fillRect(x - 1, y - 1, w + 2, h + 2); }; flat('top', panel.base); flat('bread', frame.base); flat('leg', frame.base); flat('apron', frame.base); flat('cloth', cloth);
  flat('edge', panel.base); flat('seam', move(panel.dark, 0.05)); flat('deep', deep.base); flat('frame', frame.base); flat('hem', move(cloth, -0.09, 0.01)); flat('glaze', glaze); flat('inside', move(glaze, -0.22, 0.02)); flat('white', '#fffaf0'); flat('eye', '#ffc21c'); flat('green', '#4aa83e');
  const h = R.top[3], tone = [0.14, 0, 0.1, -0.12];
  tone.forEach((t, i) => { g.fillStyle = rgba(t > 0 ? panel.light : panel.dark, Math.abs(t)); g.fillRect(0, ROWS[i] * h, S, (ROWS[i + 1] - ROWS[i]) * h); });
  const dk = rgba(panel.dark, 0.24); // two long strokes to a board, no more
  for (const [x, v, len, w, b] of [[46, 0.08, 120, 2.6, 2], [120, 0.15, 92, 2.2, -2], [50, 0.29, 90, 2.4, 2], [120, 0.43, 80, 2, -1], [44, 0.6, 84, 2.2, -2], [112, 0.72, 100, 2.4, 2], [88, 0.86, 124, 2.6, 2], [46, 0.935, 88, 2.2, -2]]) stroke(g, x, v * h, len, w, b, dk);
  { const [x, y] = R.bread; stroke(g, x + 10, y + 8, 62, 2.2, 2, rgba(frame.dark, 0.26), true); stroke(g, x + 21, y + 40, 60, 2.2, -2, rgba(frame.dark, 0.26), true); }
  { const [x, y, w, d] = R.leg, q = g.createLinearGradient(x + w, 0, x + w * 0.72, 0); stroke(g, x + 12, y + 9, 74, 2, 2, rgba(frame.dark, 0.26)); stroke(g, x + 40, y + 19, 70, 2, -2, rgba(frame.dark, 0.26)); q.addColorStop(0, rgba(deep.dark, 0.4)); q.addColorStop(1, rgba(deep.dark, 0)); g.fillStyle = q; g.fillRect(x, y, w, d); } // u = 0 foot, 1 in the shade of the top
  { const [x, y, w, d] = R.apron; vgrad(g, x, y, w, d, [[0, rgba(deep.dark, 0.5)], [0.8, rgba(deep.dark, 0.12)], [1, rgba(deep.dark, 0.12)]]); }
  { const [x, y, w, d] = R.cloth, b = 8; g.fillStyle = move(cloth, 0.13, -0.01); g.fillRect(x, y - 1, w + 1, b); g.fillRect(x, y + d - b + 1, w + 1, b); g.fillRect(x + w - b, y, b + 1, d); } // the one lighter edge; half of it is spare, so nothing bleeds in at a distance
}

// ------------------------------------------------------------------ geometry
const dot = (k) => { const [x, y, w, h] = R[k]; return [x + w / 2, y + h / 2]; }, at = ([x, y, w, h], u, v) => [x + 0.6 + clamp(u) * (w - 1.2), y + 0.6 + clamp(v) * (h - 1.2)];
const onTop = (p) => at(R.top, (p.x + HX) / (2 * HX), (p.z + HZ) / (2 * HZ));
// Faces with flat light; only the narrow bevels between them turn it (normals weighted by area, so a bevel never bends a big face).
function sheet() {
  const P = [], U = [], face = (pts, uv) => { for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { const u = typeof uv === 'function' ? uv(p) : uv; P.push(p); U.push(u[0] / S, 1 - u[1] / S); } };
  const done = (cos = 0.3) => { const n = [], F = [], by = new Map(), key = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 1e4)).join();
    for (let i = 0; i < P.length; i += 3) { const f = P[i + 1].clone().sub(P[i]).cross(P[i + 2].clone().sub(P[i])); F.push(f); for (let j = 0; j < 3; j++) { const k = key(P[i + j]); (by.get(k) || by.set(k, []).get(k)).push(f); } }
    P.forEach((p, i) => { const f = F[(i / 3) | 0], o = V3(); for (const q of by.get(key(p))) if (q.dot(f) > cos * q.length() * f.length()) o.addScaledVector(q, q.length()); o.normalize(); n.push(o.x, o.y, o.z); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; };
  return { face, done };
}
// A square member with narrow bevels: level sections [y, w, d, bevel, cx, cz] from the bottom up. side(k, j, a, p): uv, k = 0 front, 1 right, 2 back, 3 left (.5 = the bevel after it), or null to leave it out.
// top: uv for the upper end, or (face, ring) => {} to draw it another way
function member(sec, side, top, under) {
  const s = sheet(), G = sec.map(([y, w, d, c, cx = 0, cz = 0]) => { const a = w / 2, b = d / 2; return [[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]].map(([x, z]) => V3(cx + x, y, cz + z)); });
  for (let j = 0; j < G.length - 1; j++) for (let i = 0; i < 8; i++) { const n = (i + 1) % 8, q = [G[j][i], G[j][n], G[j + 1][n], G[j + 1][i]]; if (side(i / 2, j, 0, q[0])) s.face(q, (p) => side(i / 2, j, p === q[1] || p === q[2] ? 1 : 0, p)); }
  const last = G[G.length - 1]; if (top) top.length > 1 ? top(s.face, last) : s.face(last, top); if (under) s.face([...G[0]].reverse(), under); return s.done();
}
const BV = 0.009, GR = 0.006; // bevel of the top's edges; half width of a groove
const GAP = RW - 0.012; // under the runner the top is left out: it is never seen, and at a distance it would flicker through the cloth
function boards(on) { // one outline run along the table, a groove at every seam
  const s = sheet(), run = ([za, ya], [zb, yb], uv) => s.face([V3(-X0, ya, za), V3(X0, ya, za), V3(X0, yb, zb), V3(-X0, yb, zb)], uv), e = dot('edge');
  run([PZ, H - T], [PZ, H - BV], e); run([PZ, H - BV], [PZ - BV, H], e); run([-PZ + BV, H], [-PZ, H - BV], e); run([-PZ, H - BV], [-PZ, H - T], e); run([-PZ, H - T], [PZ, H - T], dot('deep'));
  const z = ROWS.map((r) => (r * 2 - 1) * HZ);
  const strip = (a, b) => { if (on && a < GAP && b > -GAP) { if (a < -GAP) run([-GAP, H], [a, H], onTop); if (b > GAP) run([b, H], [GAP, H], onTop); } else run([b, H], [a, H], onTop); };
  for (let i = 0; i < 4; i++) { strip(i ? z[i] + GR : -PZ + BV, i === 3 ? PZ - BV : z[i + 1] - GR); if (i && !(on && Math.abs(z[i]) < GAP)) { run([z[i] + GR, H], [z[i], H - GR], dot('seam')); run([z[i], H - GR], [z[i] - GR, H], dot('seam')); } }
  for (const x of [-X0, X0]) for (const m of [1, -1]) { const q = [[PZ, H - 0.02], [on ? GAP : 0, H - 0.02], [on ? GAP : 0, H], [PZ - BV, H], [PZ, H - BV]].map(([a, y]) => V3(x, y, a * m)); s.face(x * m > 0 ? q : q.reverse(), dot('seam')); } // what the groove beside a breadboard shows
  return s.done();
}
function breadboard(sx, on) {
  const q = (y, b) => [y, BB - 2 * b, D - 2 * b, 0.007, sx * (X0 + BB / 2)], inner = sx > 0 ? 3 : 1;
  const top = (p) => at(R.bread, (Math.abs(p.x) - X0) / BB, p.z * sx + 0.5), side = (k, j) => (k === inner ? null : dot('frame')), all = [q(H - T, 0), q(H - BV, 0), q(H, BV)];
  const s = sheet(), e = HZ - 0.007, lo = on ? GAP : 0, x = sx * X0, x1 = sx * (X0 + BV); // the inner side: only the groove, and the finger's width that stands proud of the boards
  for (const m of [1, -1]) { const put = (q, k) => s.face(sx * m > 0 ? q : q.reverse(), dot(k)); put([V3(x, H - T, m * (PZ - 0.004)), V3(x, H - T, m * e), V3(x, H - BV, m * e), V3(x, H - BV, m * (PZ - 0.004))], 'frame'); put([V3(x, H - BV, m * lo), V3(x, H - BV, m * e), V3(x1, H, m * (e - BV)), V3(x1, H, m * lo)], 'seam'); }
  return [s.done(), !on ? member(all, side, top, dot('deep')) : member(all, side, (f, ring) => { for (const z of [1, -1]) { const e = ring.filter((p) => p.z * z > 0), xs = e.map((p) => p.x), a = Math.min(...xs), b = Math.max(...xs), c = [V3(b, H, z * GAP), V3(a, H, z * GAP)]; f(z > 0 ? [e[0], e[1], e[2], c[0], c[1], e[3]] : [e[0], e[1], e[2], e[3], c[1], c[0]], top); } }, dot('deep'))];
}
function leg(sx, sz) {
  const { x, z, fx, fz, w, f } = LEG, c = (y) => [sx * mix(x, fx, 1 - y / H), sz * mix(z, fz, 1 - y / H)], y1 = H - 0.23, top = H - T;
  return member([[0, f, f, 0.012, ...c(0)], [y1, w, w, 0.014, ...c(y1)], [top, w, w, 0.014, ...c(top)]], (k, j, a, p) => at(R.leg, p.y / top, k % 1 ? 0 : k % 2 ? 1 - a : a), null, dot('deep'));
}
function apron(len, turn, off) { // a board between two legs, its lower edge a shallow curve
  const s = sheet(), N = 6, up = H - T, th = 0.016, X = Array.from({ length: N + 1 }, (_, i) => (i / N - 0.5) * len), low = X.map((x) => up - 0.125 + 0.045 * (1 - (2 * x / len) ** 2)), P = (x, y, z) => (turn ? V3(z, y, -x) : V3(x, y, z));
  for (let i = 0; i < N; i++) { const [a, b, ya, yb] = [X[i], X[i + 1], low[i], low[i + 1]], uv = (p) => at(R.apron, ((turn ? -p.z : p.x) / len) + 0.5, (up - p.y) / 0.125);
    s.face([P(a, ya, off + th), P(b, yb, off + th), P(b, up, off + th), P(a, up, off + th)], uv); s.face([P(b, yb, off - th), P(a, ya, off - th), P(a, up, off - th), P(b, up, off - th)], uv); s.face([P(a, ya, off - th), P(b, yb, off - th), P(b, yb, off + th), P(a, ya, off + th)], dot('deep')); }
  return s.done(0.8);
}
function runner() { // one length of cloth: flat along the table, turned once over each end, hanging straight
  const s = sheet(), fx = HX + TH + 0.002 - BEND, cy = H + TH - BEND, half = fx + BEND * Math.PI / 2 + DROP, path = [[0, H + TH, 0, 1, 0]]; // x, y, normal, length so far
  for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; path.push([fx + Math.sin(a) * BEND, cy + Math.cos(a) * BEND, Math.sin(a), Math.cos(a), fx + a * BEND]); } path.push([fx + BEND, cy - DROP, 1, 0, half]);
  for (const m of [1, -1]) for (let i = 0; i < path.length - 1; i++) {
    const [a, b] = [path[i], path[i + 1]], o = (q, z) => V3(q[0] * m, q[1], z), n = (q, z) => V3((q[0] - q[2] * TH) * m, q[1] - q[3] * TH, z), put = (q, uv) => s.face(m > 0 ? q : [...q].reverse(), uv);
    put([o(a, RW), o(b, RW), o(b, -RW), o(a, -RW)], (p) => at(R.cloth, (Math.abs(p.x * m - a[0]) + Math.abs(p.y - a[1]) < 1e-6 ? a[4] : b[4]) / half * 0.9 + 0.06, p.z / RW * 0.41 + 0.5));
    put([n(a, RW), n(b, RW), o(b, RW), o(a, RW)], dot('hem')); put([o(a, -RW), o(b, -RW), n(b, -RW), n(a, -RW)], dot('hem'));
    if (i === path.length - 2) { put([o(b, RW), n(b, RW), n(b, -RW), o(b, -RW)], dot('hem')); put([n(a, -RW), n(b, -RW), n(b, RW), n(a, RW)], dot('hem')); }
  }
  return s.done();
}
const tone = (g, k) => { const u = g.attributes.uv, [a, b] = dot(k); for (let i = 0; i < u.count; i++) u.setXY(i, a / S, 1 - b / S); return g; }; // one plain colour for a whole shape

// ------------------------------------------------------------------ vase and flower (their own nodes)
const VX = -0.37;
function vase(m, mat, gloss) {
  const n = m.node('vase', [VX, H + TH - 0.001, 0]);
  m.add(tone(lathe([[0.064, 0], [0.086, 0.032], [0.095, 0.07], [0.087, 0.112], [0.062, 0.156], [0.045, 0.186], [0.044, 0.206], [0.058, 0.232], [0.046, 0.232], [0.036, 0.206]], { seg: 14, fillet: 0, cos: 0.4 }), 'glaze'), gloss, { in: n });
  const F = m.node('flower', [0, 0.2, 0], n);
  m.add(tone(lathe([[0.04, 0.008], [0, 0.008]], { seg: 10, fillet: 0 }), 'inside'), mat, { in: F });
  m.add(tone(tube([[0, 0, 0], [0.006, 0.09, 0.006], [0.026, 0.176, 0.03]], 0.0095, 0.0095, { seg: 5, rings: 3, caps: false }), 'green'), mat, { in: F });
  // five broad petals cut from one shallow dish; the same light on both sides, as thin petals have
  const disc = (pts, k, dn) => { const s = sheet(); for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], c = V3(0, 0, 0), up = a.z * b.x > a.x * b.z ? 0.001 : -0.001, under = (p) => V3(p.x, p.y - up, p.z); s.face([c, a, b], dot(k)); s.face([under(c), under(b), under(a)], dot(k)); /* a hair apart, so the two sides never flicker */ } const g = s.done(-2), N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, ...dn); return g; };
  const petals = []; for (let i = 0; i < 5; i++) for (const [t, r] of [[0, 0.046], [0.12, 0.076], [0.3, 0.096], [0.5, 0.102], [0.7, 0.096], [0.88, 0.076]]) { const a = (i + t) / 5 * TAU; petals.push(V3(Math.sin(a) * r, r * 0.22, Math.cos(a) * r)); }
  const tilt = { in: F, p: [0.027, 0.178, 0.032], r: [0.75, 0.45, 0, 'YXZ'] };
  m.add(disc(petals, 'white', [0, 1, 0]), mat, tilt); m.add(tone(lathe([[0.034, 0.004], [0.03, 0.018], [0, 0.027]], { seg: 8, fillet: 0 }), 'eye'), mat, tilt);
  m.add(disc([V3(0, 0, 0.001), V3(0.026, 0.045, 0.05), V3(0.018, 0.068, 0.09), V3(0, 0.07, 0.125), V3(-0.018, 0.068, 0.09), V3(-0.026, 0.045, 0.05)], 'green', [0, 1, 0]), mat, { in: F, p: [0.004, 0.02, 0], r: [0, -1.75, 0] });
}

export default {
  id: 'home_f_dining_table', label: 'Dining Table', family: 'Furniture', size: [W, H, D],
  palette: [{ key: 'wood', label: 'Wood', design: WOOD.panel.base }, { key: 'runner', label: 'Runner', design: BLUE }, { key: 'vase', label: 'Vase', design: GLAZE }],
  build(opts = {}) {
    const m = new Model(), on = opts.runner !== false, col = opts.colors || {}, cl = hex(col.runner ?? opts.color ?? BLUE), gz = hex(col.vase ?? GLAZE), wd = col.wood ? hex(col.wood) : null;
    const tex = atlas(`dining4:${wd}:${cl}${gz}`, S, S, (g) => paintAll(g, woods(wd), cl, gz)), mat = M(0xffffff, { tex, glow: 0.1 });
    for (const g of [boards(on), ...breadboard(-1, on), ...breadboard(1, on)]) m.add(g, mat);
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(leg(x, z), mat);
    for (const s of [-1, 1]) { m.add(apron(2 * LEG.x - 0.06, false, s * (LEG.z + 0.036)), mat); m.add(apron(2 * LEG.z - 0.06, true, s * (LEG.x + 0.036)), mat); }
    if (on) { m.add(runner(), mat); vase(m, mat, M(0xffffff, { tex, kind: 'gloss', reflect: 0.03, glow: 0.12 })); }
    return m.done({ ao: 0 });
  },
  variants: [{ label: 'Blue runner', opts: { runner: true, color: BLUE } }, { label: 'Red runner', opts: { runner: true, color: RED } }, { label: 'Bare wood', opts: { runner: false } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [W, T, D], pos: [0, H - T, 0], note: 'top, flat at 0.78 m' },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ type: 'box', size: [0.14, H - T, 0.14], pos: [x * 0.653, 0, z * 0.411], note: 'leg' })),
    ...(opts.runner !== false ? [{ type: 'cylinder', size: [0.096, 0.235], pos: [VX, H, 0], note: 'vase; the flower is walk-through' }] : []),
  ],
  blurb: 'A sturdy wooden table with a plain blue runner and one flower in a blue vase. The pattern, the tassels and the marks at the corners are gone.',
  notes: 'Four broad boards with a cross-piece at each end, on four square legs that lean out and taper. It wears a plain runner and a small vase with one flower. The bare wood version has neither, so the whole top is free.',
};
