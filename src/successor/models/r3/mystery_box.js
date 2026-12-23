// Surprise box: a lacquered display case. Twelve orange rails meet in mitres, a cream key plate clamps each cut-off corner, and a
// cream bead holds an eight-sided pane in every side. One switch, `prize`: 'hidden' = frosted blue panes with a raised question mark,
// 'shown' = clear glass with the prize floating inside. Same frame, same nodes. Two draw calls (frame, panes) plus the prize.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import coin from './coin.js';
import heart from './heart.js';
import gem from './gem.js';
const { V3, TAU, mix, clamp } = K;

// ---------- colours: three main ones, each followed by its own shades (towards red, violet and amber)
const ORANGE = '#f57c1a', ORANGE_HI = '#ffab4a', ORANGE_LO = '#cf4a10', ORANGE_DEEP = '#8f2a12';
const BLUE = '#2b8be6', BLUE_HI = '#6fd0ff', BLUE_LO = '#2456bd', BLUE_DEEP = '#2b2f86';
const CREAM = '#fff0cc', CREAM_HI = '#fffdf2', CREAM_LO = '#e8bf83', CREAM_DEEP = '#b0743c';
const LIVE = { base: ORANGE, hi: ORANGE_HI, lo: ORANGE_LO, deep: ORANGE_DEEP, trim: CREAM, trimHi: CREAM_HI, trimLo: CREAM_LO, trimDeep: CREAM_DEEP, pane: BLUE, paneHi: BLUE_HI, paneLo: BLUE_LO, paneDeep: BLUE_DEEP };
// spent: the same three colours with the life gone out of them
const SPENT = { base: '#a4745a', hi: '#bd9274', lo: '#80503f', deep: '#51302c', trim: '#cbb596', trimHi: '#dccbb0', trimLo: '#a1835f', trimDeep: '#6d5040', pane: '#4c5278', paneHi: '#666d92', paneLo: '#3a3c60', paneDeep: '#292745' };

// ---------- measures, in metres from the middle of the cube
const H = 0.5, B = 0.02, E = H - B, CUT = 0.135, F = E - CUT;   // half size, edge bevel, flat part, corner cut
const PANE_Z = H - 0.062, IN = H - 0.13;                        // how deep the pane sits, inner side of the rails
const oct = (s, d) => { const k = d - s; return [[s, k], [k, s], [-k, s], [-s, k], [-s, -k], [-k, -s], [k, -s], [s, -k]]; }; // half width s, |x| + |y| <= d on the slant
const R_OUT = oct(E, E + F), R_LIP = oct(0.394, 0.672), R_SEAT = oct(0.388, 0.662), R_BEAD = oct(0.355, 0.605), R_PANE = oct(0.349, 0.595);

// ---------- the question mark: one even round-ended stroke and a round dot
const ST = 0.046, RAD = 0.127, MID = 0.115, DOT = [0, -0.232, 0.055], ARCS = 15;
const LINE = (() => {
  const l = [], end = -65 * Math.PI / 180; for (let i = 0; i <= ARCS; i++) { const a = mix(188 * Math.PI / 180, end, i / ARCS); l.push([Math.cos(a) * RAD, MID + Math.sin(a) * RAD, Math.cos(a), Math.sin(a)]); }
  const [px, py] = l[ARCS], r2 = px / (1 - Math.cos(end)); // the tail bends the other way until it hangs straight down
  const cx = px + r2 * Math.cos(end), cy = py + r2 * Math.sin(end); for (const t of [0.34, 0.67, 1]) { const a = mix(end, 0, t) + Math.PI; l.push([cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, -Math.cos(a), -Math.sin(a)]); }
  l.push([0, -0.106, 1, 0]); return l; // x, y and the outward side of the stroke
})();
const OUTER = LINE.map(([x, y, a, b]) => [x + a * ST, y + b * ST]), INNER = LINE.map(([x, y, a, b]) => [x - a * ST, y - b * ST]);
const round = (p, a, b, n) => { const l = []; for (let i = 1; i < n; i++) { const t = Math.PI * i / n; l.push([p[0] + Math.cos(t) * a[0] * ST + Math.sin(t) * b[0] * ST * 0.8, p[1] + Math.cos(t) * a[1] * ST + Math.sin(t) * b[1] * ST * 0.8]); } return l; };
const CAP0 = round(LINE[0], [-LINE[0][2], -LINE[0][3]], [-LINE[0][3], LINE[0][2]], 4), CAP1 = round(LINE[LINE.length - 1], [1, 0], [0, -1], 4);
const HOOK = [...OUTER, ...CAP1, ...INNER.slice().reverse(), ...CAP0]; // clockwise
const SPOT = [...Array(12)].map((_, i) => [DOT[0] + Math.cos(-i / 12 * TAU) * DOT[2], DOT[1] + Math.sin(-i / 12 * TAU) * DOT[2]]);

// ---------- paint for the frame, 256 x 128: left the whole face seen flat (1 m = 124 px), then the mark (1 m = 176 px), the key plate and plain strips
const FPX = 124, MPX = 176, KPX = 210;
const uvFace = (x, y) => [(64 + x * FPX) / 256, 1 - (64 - y * FPX) / 128], uvMark = (x, y) => [(160 + x * MPX) / 256, 1 - (62 - y * MPX) / 128];
const uvKey = (x, y) => [(224 + x * KPX) / 256, 1 - (30 - y * KPX) / 128], uvIn = (u, v) => [(196 + clamp(u, 0, 1) * 56) / 256, 1 - (92 + v * 30) / 128], uvSide = [(224) / 256, 1 - 76 / 128];
const ring = (g, pts, at, w, c) => { K.poly(g, pts.map(at), null); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
function paintFrame(g, C) {
  const at = ([x, y]) => [64 + x * FPX, 64 - y * FPX], r = K.rng(5); g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = C.base; g.fillRect(0, 0, 256, 128);
  // four rails. Each is painted lying at the top and turned into place, cut to its own mitred shape
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(64, 64); g.rotate(k * Math.PI / 2); K.poly(g, [[0, 0], [-66, -66], [66, -66]], null); g.clip();
    const y0 = -H * FPX, y1 = -0.39 * FPX, q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, C.hi); q.addColorStop(0.2, C.base); q.addColorStop(0.62, C.base); q.addColorStop(1, C.lo); g.fillStyle = q; g.fillRect(-66, y0 - 3, 132, y1 - y0 + 6);
    for (let i = 0; i < 5; i++) { const y = mix(y0 + 3, y1 - 2, (i + 0.5) / 5) + (r() - 0.5) * 1.5, a = -62 + r() * 30, b = a + 60 + r() * 50, c = i % 2 ? C.hi : C.lo; for (const [lw, al] of [[3, 0.09], [1.6, 0.11]]) K.poly(g, [[a, y], [mix(a, b, 0.5), y - lw, b, y], [mix(a, b, 0.5), y + lw, a, y]], K.hex(c, al)); }
    g.restore();
  }
  g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const L = [at([sx * 0.347, sy * 0.347]), at([sx * 0.425, sy * 0.425])]; K.line(g, L, K.hex(C.deep, 0.25), 4.5); K.line(g, L, K.hex(C.deep, 0.85), 1.5); K.line(g, L.map(([x, y]) => [x + 1.5, y]), K.hex(C.hi, 0.5), 1); }
  ring(g, R_OUT, at, 2.2, K.hex(C.hi, 0.75)); ring(g, R_LIP, at, 6, K.hex(C.deep, 0.22)); ring(g, oct(0.401, 0.684), at, 1.8, K.hex(C.hi, 0.7));
  // the seat of the bead is dark, the bead itself light with one shaded side
  K.poly(g, oct(0.396, 0.6755).map(at), C.deep); K.poly(g, oct(0.383, 0.653).map(at), C.trim); ring(g, oct(0.38, 0.648), at, 1.4, C.trimLo); ring(g, oct(0.365, 0.62), at, 1.6, C.trimHi); K.poly(g, R_BEAD.map(at), C.trimLo);
  g.restore();
  // the mark: cream with a light edge and a warm foot
  g.save(); g.beginPath(); g.rect(128, 0, 64, 128); g.clip(); K.vgrad(g, 256, 128, [[0, C.trimHi], [0.45, C.trim], [1, K.hex(C.trim)]]); const am = ([x, y]) => [160 + x * MPX, 62 - y * MPX];
  for (const s of [HOOK, SPOT]) { ring(g, s, am, 5, K.hex(C.trimLo, 0.45)); ring(g, s, am, 2.4, C.trimHi); } g.restore();
  // the key plate
  g.save(); g.beginPath(); g.rect(192, 0, 64, 64); g.clip(); const kg = g.createLinearGradient(0, 4, 0, 50); kg.addColorStop(0, C.trimHi); kg.addColorStop(0.5, C.trim); kg.addColorStop(1, K.hex(C.trimLo)); g.fillStyle = kg; g.fillRect(192, 0, 64, 64); g.restore();
  // plain strips: side of the mark, inside of the rails
  g.fillStyle = C.trimLo; g.fillRect(192, 64, 64, 24); g.save(); g.beginPath(); g.rect(192, 88, 64, 40); g.clip(); const ig = g.createLinearGradient(0, 88, 0, 128); ig.addColorStop(0, C.lo); ig.addColorStop(1, C.base); g.fillStyle = ig; g.fillRect(192, 88, 64, 40); g.restore();
}
// ---------- paint for the panes, 256 x 128: left the tile for a pane with a mark on it, right the tile without (1 m = 176 px)
const PPX = 176, uvPane = (x, y, plain) => [((plain ? 192 : 64) + x * PPX) / 256, 1 - (64 - y * PPX) / 128];
function paintPanes(g, C, shown) { // sides and lid swap tiles when the prize is shown: clear sides, marked lid
  const live = C === LIVE;
  for (const right of [0, 1]) {
    const cx = 64 + right * 128, at = ([x, y]) => [cx + x * PPX, 64 - y * PPX], clear = shown && right; g.save(); g.beginPath(); g.rect(right * 128, 0, 128, 128); g.clip(); g.lineJoin = 'round';
    if (clear) { g.fillStyle = K.hex(C.paneHi, live ? 0.06 : 0.25); g.fillRect(128, 0, 128, 128); }
    else { const q = g.createRadialGradient(cx, 60, 6, cx, 64, 84); for (const [t, c] of live ? [[0, C.paneHi], [0.45, C.pane], [0.85, C.paneLo], [1, C.paneDeep]] : [[0, C.paneLo], [1, C.paneDeep]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(right * 128, 0, 128, 128); }
    // reflection: one broad and one narrow slanting band, clean edged, fading downwards
    const band = (a, w, al) => { const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, `rgba(255,255,255,${al})`); q.addColorStop(1, `rgba(255,255,255,${al * 0.1})`); K.poly(g, [[cx + a, -2], [cx + a + w, -2], [cx + a + w - 76, 130], [cx + a - 76, 130]], q); };
    const k = (clear ? 0.6 : 0.2) * (live ? 1 : 0.35); band(-22, 28, k); band(72, 9, k * 0.7);
    for (let w = clear ? 12 : 30; w > 2; w -= 2) ring(g, R_PANE, at, w, K.hex(clear ? C.paneLo : C.paneDeep, 0.075)); // inner shadow under the bead
    if (!right) for (const l of [HOOK, SPOT]) {
      if (live) { const sh = ([x, y]) => at([x + 0.012, y - 0.022]); ring(g, l, sh, 9, K.hex(C.paneDeep, 0.16)); ring(g, l, sh, 4, K.hex(C.paneDeep, 0.3)); K.poly(g, l.map(sh), C.paneDeep); } // shade of the raised mark
      else { K.poly(g, l.map(at), C.paneDeep); ring(g, l, at, 2, K.hex(C.paneHi, 0.8)); } // the bed the mark sat in
    }
    g.restore();
  }
}
// ---------- inside of a glass box, 128 x 128: the back of the rails and a softly lit blue wall, calm so the prize stands out
function paintInside(g, C) {
  const at = ([x, y]) => [64 + x * 172, 64 - y * 172], live = C === LIVE; g.lineJoin = 'round'; K.vgrad(g, 128, 128, [[0, C.lo], [1, C.lo]]);
  const q = g.createRadialGradient(64, 58, 4, 64, 64, 72); for (const [t, c] of live ? [[0, '#a6e6ff'], [0.5, C.paneHi], [1, C.pane]] : [[0, C.paneLo], [1, C.paneDeep]]) q.addColorStop(t, c); K.poly(g, R_PANE.map(at), q);
  for (let w = 14; w > 1; w -= 2) ring(g, R_PANE, at, w, K.hex(live ? C.paneLo : C.paneDeep, 0.1)); ring(g, R_PANE, at, 2, C.deep);
}

// ---------- shape. A corner is { p, n, t: [u, v], c: brightness }; every polygon is turned to face `out`
function mesher() {
  const P = [], N = [], T = [], C = [], a = V3(), b = V3();
  const face = (q, out) => { const ccw = a.copy(q[1].p).sub(q[0].p).cross(b.copy(q[2].p).sub(q[0].p)).dot(out) > 0; for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { const o = q[k], n = o.n || out, c = (o.c ?? 1) * mix(0.86, 1, K.sstep(-0.5, 0.1, o.p.y)); P.push(o.p.x, o.p.y + H, o.p.z); N.push(n.x, n.y, n.z); T.push(...o.t); C.push(c ** 0.6, c, c ** 1.2); } };
  const done = () => { const g = new K.THREE.BufferGeometry(), A = K.THREE.Float32BufferAttribute; g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); g.setAttribute('uv', new A(T, 2)); g.setAttribute('color', new A(C, 3)); return K.weld(g); };
  return { face, done };
}
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (q) => q.clone().negate();
const SIDES = [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]]; // four sides, lid, underside
const put = ([n, r, u], x, y, d) => V3().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, d);

function frameGeo({ marked, open }) {
  const { face, done } = mesher();
  SIDES.forEach((S, f) => {
    const n = S[0], dir = (x, y, z) => put(S, x, y, z).normalize();
    // rings of the frame, from the outside in: [outline, depth, how much its normal leans to the middle]
    const strip = (A, za, B2, zb, na, nb, uv = uvFace, ca = 1, cb = 1) => { for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, m = [(A[i][0] + A[j][0]) / 2, (A[i][1] + A[j][1]) / 2], l = Math.hypot(...m), w = [-m[0] / l, -m[1] / l], v = (q, z, [k, d], c) => ({ p: put(S, ...q, z), n: uv === uvIn ? V3(0, -1, 0) : dir(w[0] * k, w[1] * k, d), t: uv === uvFace ? uvFace(...q) : uvIn(q === A[i] || q === B2[i] ? 0 : 1, z === za ? 0 : 1), c }); face([v(A[i], za, na, ca), v(A[j], za, na, ca), v(B2[j], zb, nb, cb), v(B2[i], zb, nb, cb)], dir(w[0] * (na[0] + nb[0]), w[1] * (na[0] + nb[0]), Math.max(0, na[1] + nb[1]))); } };
    strip(R_OUT, H, R_LIP, H, [0, 1], [0, 1]);
    strip(R_LIP, H, R_SEAT, H - 0.02, [0.8, 1], [1, 0.3]);
    strip(R_SEAT, H - 0.02, R_BEAD, H - 0.012, [-0.35, 1], [0.35, 1]);
    strip(R_BEAD, H - 0.012, R_PANE, PANE_Z, [1, 0.7], [1, 0.05], uvFace, 1, 0.8);
    if (open) strip(R_PANE, PANE_Z, R_PANE, IN, [0.3, -1], [0.3, -1], uvIn, 0.95, 0.95); // the passage behind the glass; its normals point down, so it always stays in the shade
    if (!marked || (f > 3) !== open) return;
    const top = H - 0.01, flat = (q) => ({ p: put(S, ...q, top), t: uvMark(...q) });
    for (let i = 0; i < LINE.length - 1; i++) face([flat(INNER[i]), flat(INNER[i + 1]), flat(OUTER[i + 1]), flat(OUTER[i])], n);
    face([OUTER[0], INNER[0], ...CAP0].map(flat), n); face([INNER.at(-1), OUTER.at(-1), ...CAP1].map(flat), n); face(SPOT.map(flat), n);
    for (const l of [HOOK, SPOT]) l.forEach((q, i) => {
      const at = (k) => l[(i + k + l.length) % l.length], o = (a, b) => dir(-(b[1] - a[1]), b[0] - a[0], 0), me = o(q, at(1)), soft = (m) => (m.dot(me) > 0.5 ? m.clone().add(me).normalize() : me), n0 = soft(o(at(-1), q)), n1 = soft(o(at(1), at(2)));
      const v = (w, z, m, c) => ({ p: put(S, ...w, z), n: m, t: uvSide, c }); face([v(q, top, n0, 1), v(at(1), top, n1, 1), v(at(1), PANE_Z, n1, 0.8), v(q, PANE_Z, n0, 0.8)], me);
    });
  });
  // twelve crisp bevels along the edges: they carry the normals of the faces they join, so they catch one thin light
  for (const [p, q, w] of [[X, Y, Z], [Y, Z, X], [Z, X, Y]]) for (const s of [1, -1]) for (const u of [1, -1]) { const A = p.clone().multiplyScalar(s), D = q.clone().multiplyScalar(u), m = A.clone().add(D).normalize(), v = (a, b, e) => ({ p: V3().addScaledVector(A, a).addScaledVector(D, b).addScaledVector(w, e * F), n: m, t: uvFace(e * F, 0.494), c: 1.06 }); face([v(H, E, -1), v(E, H, -1), v(E, H, 1), v(H, E, 1)], m); }
  // eight cut corners, each with its key plate standing a little proud
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    const m = V3(x, y, z).normalize(), up = Y.clone().addScaledVector(m, -m.y).normalize().multiplyScalar(y), side = up.clone().cross(m), c = V3(x, y, z).multiplyScalar((E + F + H) / 3);
    const hexa = [[E, F, H], [F, E, H], [F, H, E], [E, H, F], [H, E, F], [H, F, E]].map((q) => V3(q[0] * x, q[1] * y, q[2] * z)), shrink = (k, h) => hexa.map((q) => q.clone().sub(c).multiplyScalar(k).add(c).addScaledVector(m, h));
    const kv = (q, n, cc = 1) => { const d = q.clone().sub(c); return { p: q, n, t: uvKey(d.dot(side), d.dot(up) * y), c: cc }; }, seat = shrink(0.84, 0), foot = shrink(0.84, 0.012), head = shrink(0.74, 0.02);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, o = foot[i].clone().add(foot[j]).multiplyScalar(0.5).sub(c).addScaledVector(m, 0).normalize(), bev = o.clone().multiplyScalar(0.7).add(m).normalize(); const fr = (q, cc) => ({ p: q, n: m, t: uvFace(0.2, 0.42), c: cc });
      face([fr(hexa[i], 1), fr(hexa[j], 1), fr(seat[j], 0.7), fr(seat[i], 0.7)], m); face([kv(seat[i], o, 0.75), kv(seat[j], o, 0.75), kv(foot[j], o), kv(foot[i], o)], o); face([kv(foot[i], bev), kv(foot[j], bev), kv(head[j], bev), kv(head[i], bev)], bev); }
    face(head.map((q) => kv(q, m)), m);
  }
  return done();
}
const paneGeo = (shown) => { const { face, done } = mesher(); SIDES.forEach((S, f) => face(R_PANE.map((q) => ({ p: put(S, ...q, PANE_Z), n: S[0], t: uvPane(...q, (f > 3) !== shown) })), S[0])); return done(); };
const insideGeo = () => { const { face, done } = mesher(); SIDES.forEach((S) => { const n = neg(S[0]); face([[-IN, -IN], [IN, -IN], [IN, IN], [-IN, IN]].map((q) => ({ p: put(S, ...q, IN), n, t: [0.5 + q[0] * 172 / 128, 0.5 + q[1] * 172 / 128], c: [0.86, 0.92, 1, 0.92, 0.8, 1.06][SIDES.indexOf(S)] })), n); }); return done(); };

// ---------- everything is made once and shared
const made = {}, once = (k, fn) => (made[k] ??= fn());
const frameMat = (used) => once('frame' + used, () => K.mat('#ffffff', { finish: 'satin', map: K.paint(512, 256, (g) => { g.scale(2, 2); paintFrame(g, used ? SPENT : LIVE); }), vertexColors: true, rim: 0.04, spec: used ? 0.03 : 0.06, sharp: 34, env: 0, emissive: '#d08c78', glow: 0.19 }));
const paneMat = (used, shown) => once('pane' + used + shown, () => K.mat('#ffffff', { finish: 'gloss', map: K.paint(256, 128, (g) => paintPanes(g, used ? SPENT : LIVE, shown)), vertexColors: true, rim: 0, spec: used ? 0.06 : 0.3, env: used ? 0.02 : 0.1, emissive: '#8090c0', glow: used ? 0.08 : 0.22, ...(shown ? { transparent: true, depthWrite: false } : {}) }));
const insideMat = (used) => once('in' + used, () => { const m = K.glow('#ffffff', { map: K.paint(128, 128, (g) => paintInside(g, used ? SPENT : LIVE)) }); m.vertexColors = true; return m; });
function looks(M, used) { // the one place that dresses the box
  used = !!used; const s = M.shown; M.frame.geometry = once('g' + s + used, () => frameGeo({ open: s, marked: !used })); M.frame.material = frameMat(used);
  M.panes.geometry = once('p' + s, () => paneGeo(s)); M.panes.material = paneMat(used, s); if (s) M.inside.material = insideMat(used);
}
// it casts its shadow as if a little smaller, so the panes never get ragged shadows from their own frame
const caster = () => once('cast', () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.86, ${H} + (position.y - ${H}) * 0.86, position.z * 0.86);`); }; m.customProgramCacheKey = () => 'mystery_box_shadow'; return m; });

// ---------- the prize inside: a star, as before; the gallery also cycles a few others, as the game does
const starGeo = () => once('star', () => {
  const l = []; for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + i * TAU / 5; for (const [d, q] of [[-0.17, 0.232], [0, 0.25], [0.17, 0.232]]) l.push([Math.cos(a + d) * q, Math.sin(a + d) * q]); l.push([Math.cos(a + TAU / 10) * 0.15, Math.sin(a + TAU / 10) * 0.15]); }
  const P = [], tri = (...q) => q.forEach((v) => P.push(...v)), n = l.length, lay = (k, z) => l.map(([x, y]) => [x * k, y * k, z]), A = lay(1, 0.028), D = lay(0.8, 0.066), m = (v) => [v[0], v[1], -v[2]];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const [a, b, c] of [[A[i], A[j], D[j]], [A[i], D[j], D[i]], [D[i], D[j], [0, 0, 0.092]]]) { tri(a, b, c); tri(m(a), m(c), m(b)); } tri(A[j], A[i], m(A[i])); tri(A[j], m(A[i]), m(A[j])); }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return K.gradY(K.crease(g, 32), -0.22, 0.2, '#ff9a10', '#ffe04a');
});
const starMat = () => K.mat('#ffffff', { finish: 'gloss', env: 0.05, spec: 0.4, emissive: '#ff8c10', glow: 0.42 });
function prizes(M) { const list = [M.add(starGeo(), starMat(), 'placeholder', { name: 'star', shadow: false, receive: false })]; for (const [q, k] of [[coin, 0.55], [heart, 0.55], [gem, 0.55]]) { const o = q.build({}); o.scale.setScalar(k); o.updateMatrixWorld(true); const c = new K.THREE.Box3().setFromObject(o).getCenter(V3()); o.position.sub(c); o.traverse((m) => { m.castShadow = m.receiveShadow = false; }); const w = new K.THREE.Group(); w.add(o); M.J.placeholder.add(w); list.push(w); } return list; }

export function build(o = {}) {
  const M = new K.Model('mystery_box'), body = M.joint('body'); M.shown = o.prize === 'shown'; M.used = !!o.used;
  M.frame = M.add(new K.THREE.BufferGeometry(), frameMat(false), body, { name: 'frame' }); M.panes = M.add(new K.THREE.BufferGeometry(), paneMat(false, M.shown), body, { name: 'panes', shadow: false, order: 1 }); if (M.shown) M.inside = M.add(once('in', insideGeo), insideMat(false), body, { name: 'inside', shadow: false, receive: false }); looks(M, M.used); for (const m of [M.frame, M.panes]) { m.castShadow = true; m.customDepthMaterial = caster(); }
  M.joint('placeholder', M.joint('stage', body, [0, 0.2, 0]), [0, 0.3, 0]);
  M.list = M.shown && !M.used ? prizes(M) : []; M.list.forEach((p, i) => { p.visible = !i; }); return M.bake();
}

// ---------- the bump, h seconds after the head touches the underside: pressed flat, thrown up long and thin, dropped, and a wobble to rest
export function bump(h) { // -> { y: height, squash, tilt, dressed: true once it should wear its used look }
  if (h < 0) return { y: 0, squash: 0, tilt: 0, dressed: false };
  const press = 0.07, air = 0.34, u = (h - press) / air, land = h - press - air;
  if (u < 0) return { y: 0, squash: 0.2 * Math.sin(h / press * Math.PI / 2), tilt: 0, dressed: false };
  if (u < 1) return { y: 4 * u * (1 - u) * 0.34, squash: mix(0.2, -0.17, K.sstep(0, 0.22, u)) * (1 - 0.75 * K.sstep(0.35, 0.65, u)), tilt: Math.sin(u * Math.PI) * 0.07, dressed: true };
  return { y: 0, squash: 0.17 * Math.exp(-land * 8) * Math.sin(land * 24 + 0.35), tilt: -0.045 * Math.exp(-land * 7) * Math.sin(land * 26), dressed: true };
}
const pose = (M, J, h, k) => { const b = bump(h); J.body.position.y = b.y * k; J.body.rotation.z = b.tilt * k; K.squash(J.body, b.squash * k); return b; };
export function animate(group, t, { anim = 'idle', at = 0.3, loop = 2.4 } = {}) {
  const M = group.userData.model, J = M.rest(), hit = anim === 'hit', h = t % loop - at; J.stage.rotation.y = t * 2.5; J.placeholder.scale.setScalar(1.2);
  if (hit) looks(M, M.used || bump(h).dressed); else looks(M, M.used);
  M.list.forEach((p, i) => { p.visible = hit ? !i && h < 0.07 : i === Math.floor(t / 0.9) % M.list.length; });
  if (hit) { pose(M, J, h, M.used ? 0.25 : 1); return; } // a spent box only nudges
  if (M.used) return;
  if (M.shown) { const u = (t % 0.9) / 0.22; if (u < 1) J.placeholder.scale.setScalar(1.2 * (mix(0.8, 1, u) + Math.sin(u * Math.PI) * 0.15)); return; } // the next prize pops in
  const u = t % 3 - 1.2; if (u > 0 && u < 0.8) { const k = Math.sin(u / 0.8 * Math.PI); J.body.rotation.z = Math.sin(u * 30) * 0.035 * k; J.body.position.y = Math.abs(Math.sin(u * 15)) * 0.03 * k; } // something inside wants out
}

// ---------- in use: Pip crouches, springs up and bumps it with his head; the prize pops out of the lid
const HANG = 3.3, REACH = 0.36, START = 0.15, TOUCH = START + 1.5 * 0.44, USE = 2.8; // REACH: how far he must rise until his bobble is pressed against the box
function buildUse(o) {
  const g = new K.THREE.Group(), pip = makePip(), box = build(o), M = new K.Model('prize'); M.joint('placeholder'); M.add(starGeo(), starMat(), 'placeholder', { s: 1.5 }); const prize = M.root; box.position.y = HANG; g.add(pip.root, box, prize); pip.pose(0, 'stand', 10); prize.position.y = HANG + 1.2; prize.visible = false;
  const top = new K.THREE.Mesh(K.ball(0.001, 0.001, 0.001, 4), starMat()); top.position.y = HANG + 1.95; g.add(top); // a speck, so the picture leaves room for the prize
  Object.assign(g.userData, { pip, box, prize }); return g;
}
function animateUse(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { pip, box, prize } = g.userData, hit = anim === 'hit', s = t % USE - START, h = t % USE - TOUCH, going = hit && s > 0 && s < 1.44; animate(box, t, { anim, at: TOUCH, loop: USE });
  pip.pose(going ? s : t, going ? 'jump' : 'stand', dt); const a = clamp((s / 1.5 - 0.16) / 0.28, 0, 1), d = clamp((h - 0.05) / 0.31, 0, 1); pip.root.position.y = going ? REACH * (h < 0 ? a * (1.6 - 0.6 * a) : 1 - d * d) : 0;
  K.squash(pip.root, going && h >= 0 && h < 0.2 ? 0.05 * Math.sin(h / 0.2 * Math.PI) : 0);
  const push = hit && h > 0 ? 0.12 * (h < 0.07 ? Math.sin(h / 0.14 * Math.PI) : 1 - K.sstep(0.07, 0.2, h)) : 0; box.position.y = HANG + push; pip.root.position.y += push; // his head stays on the underside while it gives way
  const f = hit ? h - 0.09 : -1, out = USE - TOUCH - 0.09 - f; prize.visible = f > 0; if (f > 0) { const up = 1 - (1 - clamp(f / 0.42, 0, 1)) ** 2; prize.position.y = HANG + 1.05 + up * 0.85 - 0.5 * K.sstep(0.4, 0.75, f) + Math.sin(f * 3) * 0.03; prize.rotation.y = f * 3 + up * 6; prize.scale.setScalar(Math.max(0.001, clamp(f / 0.14, 0.15, 1) * clamp(out / 0.15, 0, 1))); }
}

const OPTS = [{ label: 'Prize hidden', opts: { prize: 'hidden' } }, { label: 'Prize shown', opts: { prize: 'shown' } }, { label: 'Used', opts: { used: true } }, { label: 'Used (prize was shown)', opts: { prize: 'shown', used: true } }];
export default {
  id: 'mystery_box', label: 'Surprise box', family: 'Items', old: 'mystery_box',
  blurb: 'An orange display case with cream corners: frosted blue panes and a question mark, or clear glass with the prize inside, as you choose.',
  build, animate, anims: ['idle', 'hit'], variants: OPTS,
  views: [{ label: 'On its own' }, { label: 'Hit by Pip', build: buildUse, animate: animateUse, anims: ['hit', 'idle'], hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, HANG, 0], note: 'solid' }] }],
  notes: "Same origin and 1 m size as before. build({ prize: 'hidden' | 'shown', used }) is the whole switch; 'hidden' is the default. "
    + "Nodes the game looks up: `body` (hop and squash; when used, take the contents of the `body` of build({ prize, used: true })), `stage` (spin it and put the previews in it) and `placeholder` (the gallery's own prizes: hide it). "
    + "In 'shown' previews up to 0.7 m across, centred near y 0.5, clear the glass, and big ones (about 0.6 m) also show on both sides of a corner post: use a preview scale of about 0.7 instead of 0.55; set receiveShadow = false on them, because the case shades its own inside. In 'hidden' the box is closed, so skip the previews. "
    + "bump(h) gives the hit: height, squash, tilt and when to swap to the used look. Keep the meshes' customDepthMaterial.",
  hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, 0, 0], note: 'solid: stand on it, bump it from below' }],
};
