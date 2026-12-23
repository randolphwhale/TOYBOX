// Mystery Box: a see-through lacquered display case. The prize inside changes on an even beat, and whoever bumps the box gets the one showing.
// Twelve slim orange rails, a cream key plate on every corner, a cream bead round six panes of clear glass, and an enamel plaque with a
// question mark on each sill, like the label of a museum case. Two draw calls (frame, glass) plus the prize.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { prizes, reveal, fit, face, ROOM } from './_mystery_box_prizes.js';
export { fit, face, ROOM };
const { V3, mix, clamp } = K;

// ---------- colours: three main ones, each followed by its own shades (towards red, violet and amber)
const ORANGE = '#f57c1a', ORANGE_HI = '#ffab4a', ORANGE_LO = '#cf4a10', ORANGE_DEEP = '#8f2a12';
const BLUE = '#2b8be6', BLUE_HI = '#6fd0ff', BLUE_LO = '#2456bd', BLUE_DEEP = '#2b2f86';
const CREAM = '#fff0cc', CREAM_HI = '#fffdf2', CREAM_LO = '#e8bf83', CREAM_DEEP = '#b0743c';
const LIVE = { base: ORANGE, hi: ORANGE_HI, lo: ORANGE_LO, deep: ORANGE_DEEP, trim: CREAM, trimHi: CREAM_HI, trimLo: CREAM_LO, trimDeep: CREAM_DEEP, pane: BLUE, paneHi: BLUE_HI, paneLo: BLUE_LO, paneDeep: BLUE_DEEP };
// spent: the same three colours with the life gone out of them
const SPENT = { base: '#a4745a', hi: '#bd9274', lo: '#80503f', deep: '#51302c', trim: '#cbb596', trimHi: '#dccbb0', trimLo: '#a1835f', trimDeep: '#6d5040', pane: '#4c5278', paneHi: '#666d92', paneLo: '#3a3c60', paneDeep: '#292745' };

// ---------- measures, in metres from the middle of the cube
const H = 0.5, B = 0.02, E = H - B, CUT = 0.125, F = E - CUT;   // half size, edge bevel, flat part, corner cut
const PANE_Z = H - 0.04, IN = H - 0.072;                       // how deep the glass sits, inner side of the rails
const oct = (s, d) => { const k = d - s; return [[s, k], [k, s], [-k, s], [-s, k], [-s, -k], [-k, -s], [k, -s], [s, -k]]; }; // half width s, |x| + |y| <= d on the slant
const R_OUT = oct(E, E + F), R_LIP = oct(0.432, 0.735), R_SEAT = oct(0.427, 0.727), R_BEAD = oct(0.405, 0.688), R_PANE = oct(0.399, 0.678);
const SIGN = { y: -0.397, hw: 0.135, hh: 0.087, cut: 0.05 };    // the plaque: middle, half width, half height, cut upper corners

// ---------- paint for the frame, 256 x 128: left the whole face seen flat (1 m = 124 px), then the plaque, the key plate and plain strips
const FPX = 124, SPX = 226, KPX = 210;
const uvFace = (x, y) => [(64 + x * FPX) / 256, 1 - (64 - y * FPX) / 128], uvSign = (x, y) => [(160 + x * SPX) / 256, 1 - (24 - y * SPX) / 128];
const uvKey = (x, y) => [(224 + x * KPX) / 256, 1 - (30 - y * KPX) / 128], uvIn = (u, v) => [(196 + clamp(u, 0, 1) * 56) / 256, 1 - (92 + v * 30) / 128], uvEdge = [160 / 256, 1 - 72 / 128], uvBack = [160 / 256, 1 - 106 / 128];
const signLine = (k = 0) => { const { hw, hh, cut } = SIGN, w = hw - k, h = hh - k, c = cut - k * 0.4; return [[-w, -h], [w, -h], [w, h - c], [w - c, h], [c - w, h], [-w, h - c]]; };
const ring = (g, pts, at, w, c) => { K.poly(g, pts.map(at), null); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
// a plain sans serif question mark: one even stroke and a dot. s = height
function question(g, x, y, s, w, color, dx = 0, dy = 0) {
  x += dx; y += dy; const r = s * 0.25, cy = y - s * 0.5 + r + w * 0.5 - s * 0.02; g.strokeStyle = g.fillStyle = color; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'round';
  g.beginPath(); g.arc(x, cy, r, Math.PI * 1.02, Math.PI * 0.27, false); g.quadraticCurveTo(x, cy + r * 1.15, x, y + s * 0.2); g.stroke(); g.beginPath(); g.arc(x, y + s * 0.41, w * 0.6, 0, K.TAU); g.fill();
}
function paintFrame(g, C) {
  const at = ([x, y]) => [64 + x * FPX, 64 - y * FPX], r = K.rng(5), live = C === LIVE; g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = C.base; g.fillRect(0, 0, 256, 128);
  // four rails. Each is painted lying at the top and turned into place, cut to its own mitred shape
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(64, 64); g.rotate(k * Math.PI / 2); K.poly(g, [[0, 0], [-66, -66], [66, -66]], null); g.clip();
    const y0 = -H * FPX, y1 = -0.43 * FPX, q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, C.hi); q.addColorStop(0.3, C.base); q.addColorStop(0.7, C.base); q.addColorStop(1, C.lo); g.fillStyle = q; g.fillRect(-66, y0 - 3, 132, y1 - y0 + 6);
    for (let i = 0; i < 3; i++) { const y = mix(y0 + 3, y1 - 1, (i + 0.5) / 3) + (r() - 0.5), a = -62 + r() * 30, b = a + 60 + r() * 50, c = i % 2 ? C.hi : C.lo; for (const [lw, al] of [[2.4, 0.09], [1.3, 0.11]]) K.poly(g, [[a, y], [mix(a, b, 0.5), y - lw, b, y], [mix(a, b, 0.5), y + lw, a, y]], K.hex(c, al)); }
    g.restore();
  }
  g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const L = [at([sx * 0.36, sy * 0.36]), at([sx * 0.43, sy * 0.43])]; K.line(g, L, K.hex(C.deep, 0.25), 4); K.line(g, L, K.hex(C.deep, 0.8), 1.3); K.line(g, L.map(([x, y]) => [x + 1.3, y]), K.hex(C.hi, 0.5), 0.9); }
  ring(g, R_OUT, at, 2, K.hex(C.hi, 0.7)); ring(g, R_LIP, at, 3.6, K.hex(C.deep, 0.22)); ring(g, oct(0.437, 0.744), at, 1.2, K.hex(C.hi, 0.75));
  // the seat of the bead is dark, the bead itself light with one shaded side
  K.poly(g, oct(0.433, 0.737).map(at), C.deep); K.poly(g, oct(0.425, 0.723).map(at), C.trim); ring(g, oct(0.423, 0.719), at, 1, C.trimLo); ring(g, oct(0.411, 0.698), at, 1.6, C.trimHi); K.poly(g, oct(0.404, 0.686).map(at), C.trimLo); K.poly(g, oct(0.373, 0.633).map(at), C.lo); // where the bead passes the glass it turns to shaded lacquer
  g.restore();
  // the plaque: blue enamel in a cream edge, the mark in cream with a shade under it. When spent the mark has gone dark
  { const am = ([x, y]) => [160 + x * SPX, 24 - y * SPX]; g.save(); g.beginPath(); g.rect(128, 0, 64, 60); g.clip(); g.fillStyle = C.trim; g.fillRect(128, 0, 64, 60);
    ring(g, signLine(0.008), am, 1.6, C.trimHi); K.poly(g, signLine(0.019).map(am), C.trimDeep); const q = g.createLinearGradient(0, 4, 0, 44); q.addColorStop(0, C.pane); q.addColorStop(1, C.paneLo); K.poly(g, signLine(0.0225).map(am), q);
    ring(g, signLine(0.027), am, 1.2, K.hex(C.paneHi, 0.45));
    if (live) { question(g, 160, 24, 30, 6.4, C.paneDeep, 0.9, 1.3); question(g, 160, 24, 30, 6.4, C.trimHi); } else { question(g, 160, 24, 30, 6.4, C.paneHi, 0.5, 0.8); question(g, 160, 24, 30, 6.4, C.paneDeep); }
    g.restore(); g.fillStyle = C.trimLo; g.fillRect(128, 60, 64, 24); g.fillStyle = C.lo; g.fillRect(128, 84, 64, 44); }
  // the key plate
  g.save(); g.beginPath(); g.rect(192, 0, 64, 64); g.clip(); const kg = g.createLinearGradient(0, 4, 0, 50); kg.addColorStop(0, C.trimHi); kg.addColorStop(0.5, C.trim); kg.addColorStop(1, C.trimLo); g.fillStyle = kg; g.fillRect(192, 0, 64, 64); g.restore();
  // inside of the rails, seen through the glass: in warm shade, lighter towards the pane
  g.save(); g.beginPath(); g.rect(192, 88, 64, 40); g.clip(); const ig = g.createLinearGradient(0, 92, 0, 122); ig.addColorStop(0, C.base); ig.addColorStop(1, C.hi); g.fillStyle = ig; g.fillRect(192, 88, 64, 40); g.restore();
}
// ---------- paint for the glass, 256 x 128: left the near side (clear, one reflection, a bright cut edge), right the far side seen from within (a calm tint behind the prize)
const PPX = 150, uvPane = (x, y, far) => [((far ? 192 : 64) + x * PPX) / 256, 1 - (64 - y * PPX) / 128];
function paintGlass(g, C) {
  const live = C === LIVE, half = (i, fn) => { const cx = 64 + i * 128; g.save(); g.beginPath(); g.rect(i * 128, 0, 128, 128); g.clip(); g.lineJoin = 'round'; fn(cx, ([x, y]) => [cx + x * PPX, 64 - y * PPX]); g.restore(); };
  g.clearRect(0, 0, 256, 128);
  half(0, (cx, at) => {
    const band = (a, b, al) => { const p = (d, e) => at([(e - d) / 2, (d + e) / 2]), q = g.createLinearGradient(...p(a, -0.24), ...p(a, 0.34)); q.addColorStop(0, `rgba(255,255,255,0)`); q.addColorStop(0.62, `rgba(255,255,255,${al})`); K.poly(g, [p(a, -1), p(b, -1), p(b, 1), p(a, 1)], q); }; // slanting across the upper left corner and fading out before it can reach the prize
    const k = live ? 0.58 : 0.2; band(0.44, 0.56, k); band(0.585, 0.605, k);
    ring(g, R_PANE, at, 5, K.hex(C.paneHi, live ? 0.5 : 0.25)); ring(g, R_PANE, at, 2.4, live ? 'rgba(255,255,255,0.95)' : K.hex(C.paneHi, 0.6));
  });
  half(1, (cx, at) => {
    const q = g.createRadialGradient(cx, 60, 8, cx, 64, 80), a = live ? [[0, '#d2f4ff', 0.7], [0.5, '#93dcff', 0.7], [1, C.pane, 0.78]] : [[0, C.paneHi, 0.5], [1, C.paneLo, 0.66]]; for (const [t, c, al] of a) q.addColorStop(t, K.hex(c, al)); g.fillStyle = q; g.fillRect(128, 0, 128, 128);
    ring(g, R_PANE, at, 3, K.hex(live ? C.paneLo : C.paneDeep, 0.35));
  });
}

// ---------- shape. A corner is { p, n, t: [u, v], c: brightness }; every polygon is turned to face `out`
function mesher(shaded = true) {
  const P = [], N = [], T = [], C = [], a = V3(), b = V3();
  const face = (q, out) => { const ccw = a.copy(q[1].p).sub(q[0].p).cross(b.copy(q[2].p).sub(q[0].p)).dot(out) > 0; for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { const o = q[k], n = o.n || out, c = shaded ? (o.c ?? 1) * mix(0.86, 1, K.sstep(-0.5, 0.1, o.p.y)) : 1; P.push(o.p.x, o.p.y + H, o.p.z); N.push(n.x, n.y, n.z); T.push(...o.t); C.push(c ** 0.6, c, c ** 1.2); } };
  const done = () => { const g = new K.THREE.BufferGeometry(), A = K.THREE.Float32BufferAttribute; g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); g.setAttribute('uv', new A(T, 2)); g.setAttribute('color', new A(C, 3)); return K.weld(g); };
  return { face, done };
}
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (q) => q.clone().negate();
const SIDES = [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]]; // four sides, lid, underside
const put = ([n, r, u], x, y, d) => V3().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, d);

function frameGeo() {
  const { face, done } = mesher();
  SIDES.forEach((S, f) => {
    const n = S[0], dir = (x, y, z) => put(S, x, y, z).normalize();
    // rings of the frame, from the outside in: [outline, depth, how much its normal leans to the middle]
    const strip = (A, za, B2, zb, na, nb, uv = uvFace, ca = 1, cb = 1, T = B2) => { for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, m = [(A[i][0] + A[j][0] + B2[i][0] + B2[j][0]) / 4, (A[i][1] + A[j][1] + B2[i][1] + B2[j][1]) / 4], l = Math.hypot(...m), w = [-m[0] / l, -m[1] / l], v = (q, z, [k, d], c) => ({ p: put(S, ...q, z), n: uv === uvIn ? V3(0, -1, 0) : dir(w[0] * k, w[1] * k, d), t: uv === uvFace ? uvFace(...(z === zb ? T[B2.indexOf(q)] ?? q : q)) : uvIn(q === A[i] || q === B2[i] ? 0 : 1, q === A[i] || q === A[j] ? 0 : 1), c }); face([v(A[i], za, na, ca), v(A[j], za, na, ca), v(B2[j], zb, nb, cb), v(B2[i], zb, nb, cb)], dir(w[0] * (na[0] + nb[0]), w[1] * (na[0] + nb[0]), na[1] + nb[1])); } };
    strip(R_OUT, H, R_LIP, H, [0, 1], [0, 1]);
    strip(R_LIP, H, R_SEAT, H - 0.016, [0.8, 1], [1, 0.3]);
    strip(R_SEAT, H - 0.016, R_BEAD, H - 0.008, [-0.35, 1], [0.35, 1]);
    strip(R_BEAD, H - 0.008, R_PANE, IN, [1, 0.6], [1, 0.05], uvFace, 1, 0.9, oct(0.34, 0.578)); // runs past the glass to the inside
    strip(oct(IN, IN * 2), IN, R_PANE, IN, [0, -1], [0, -1], uvIn);               // back of the rails; its normals point down, so it always stays in the shade
    if (f > 3) return;
    // the plaque stands on the sill, a little proud of the rail
    const l = signLine(), hd = signLine(0.01), pt = ([x, y], z, m, t = uvSign(x, y), c = 1) => ({ p: put(S, x, y + SIGN.y, z), n: m, t, c }), z0 = PANE_Z + 0.012, z1 = H + 0.006, z2 = H + 0.014;
    l.forEach((q, i) => { const j = (i + 1) % l.length, o = dir(l[j][1] - q[1], q[0] - l[j][0], 0), b = o.clone().multiplyScalar(0.8).add(n).normalize(); face([pt(q, z0, o, uvEdge, 0.9), pt(l[j], z0, o, uvEdge, 0.9), pt(l[j], z1, o, uvEdge), pt(q, z1, o, uvEdge)], o); face([pt(q, z1, b), pt(l[j], z1, b), pt(hd[j], z2, b), pt(hd[i], z2, b)], b); });
    face(hd.map((q) => pt(q, z2, n)), n); face(l.map((q) => pt(q, z0, n, uvBack, 0.8)), neg(n));
  });
  // twelve crisp bevels along the edges: they carry the normals of the faces they join, so they catch one thin light
  for (const [p, q, w] of [[X, Y, Z], [Y, Z, X], [Z, X, Y]]) for (const s of [1, -1]) for (const u of [1, -1]) { const A = p.clone().multiplyScalar(s), D = q.clone().multiplyScalar(u), m = A.clone().add(D).normalize(), v = (a, b, e) => ({ p: V3().addScaledVector(A, a).addScaledVector(D, b).addScaledVector(w, e * F), n: m, t: uvFace(e * F, 0.494), c: 1.06 }); face([v(H, E, -1), v(E, H, -1), v(E, H, 1), v(H, E, 1)], m); }
  // eight cut corners, each with its key plate standing a little proud
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    const m = V3(x, y, z).normalize(), up = Y.clone().addScaledVector(m, -m.y).normalize().multiplyScalar(y), side = up.clone().cross(m), c = V3(x, y, z).multiplyScalar((E + F + H) / 3);
    const hexa = [[E, F, H], [F, E, H], [F, H, E], [E, H, F], [H, E, F], [H, F, E]].map((q) => V3(q[0] * x, q[1] * y, q[2] * z)), shrink = (k, h) => hexa.map((q) => q.clone().sub(c).multiplyScalar(k).add(c).addScaledVector(m, h));
    const kv = (q, n, cc = 1) => { const d = q.clone().sub(c); return { p: q, n, t: uvKey(d.dot(side), d.dot(up) * y), c: cc }; }, seat = shrink(0.84, 0), foot = shrink(0.84, 0.012), head = shrink(0.74, 0.02);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, o = foot[i].clone().add(foot[j]).multiplyScalar(0.5).sub(c).normalize(), bev = o.clone().multiplyScalar(0.7).add(m).normalize(); const fr = (q, cc) => ({ p: q, n: m, t: uvFace(0.2, 0.42), c: cc });
      face([fr(hexa[i], 1), fr(hexa[j], 1), fr(seat[j], 0.7), fr(seat[i], 0.7)], m); face([kv(seat[i], bev, 0.8), kv(seat[j], bev, 0.8), kv(foot[j], bev), kv(foot[i], bev)], o); face([kv(foot[i], bev), kv(foot[j], bev), kv(head[j], bev), kv(head[i], bev)], bev); }
    face(head.map((q) => kv(q, m)), m);
  }
  return done();
}
// both sides of the glass in one mesh, the far sides first: so the tint is always behind the reflection and neighbouring boxes sort as wholes
const glassGeo = (used) => { const { face, done } = mesher(false); for (const far of [true, false]) SIDES.forEach((S, f) => { if (used && f === 4) return; const n = far ? neg(S[0]) : S[0]; face(R_PANE.map((q) => ({ p: put(S, ...q, PANE_Z), n, t: uvPane(...q, far) })), n); }); return done(); }; // spent: the lid's pane is gone, the prize went out that way

// ---------- everything is made once and shared
const made = {}, once = (k, fn) => (made[k] ??= fn());
const frameMat = (used) => once('frame' + used, () => K.mat('#ffffff', { finish: 'satin', map: K.paint(512, 256, (g) => { g.scale(2, 2); paintFrame(g, used ? SPENT : LIVE); }), vertexColors: true, rim: 0.04, spec: used ? 0.03 : 0.06, sharp: 34, env: 0, emissive: '#d08c78', glow: 0.19 }));
const glassMat = (used) => once('glass' + used, () => { const map = K.paint(512, 256, (g) => { g.scale(2, 2); paintGlass(g, used ? SPENT : LIVE); }); return K.glow('#ffffff', { map, transparent: true, depthWrite: false }); });
function looks(M, used) { // the one place that dresses the box
  used = !!used; if (M.look === used) return; M.look = used;
  M.frame.geometry = once('g', frameGeo); M.frame.material = frameMat(used); M.glass.geometry = once('p' + used, () => glassGeo(used)); M.glass.material = glassMat(used);
}
// it casts its shadow as if a little smaller, so the rails never get ragged shadows from their own edges
const caster = () => once('cast', () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.86, ${H} + (position.y - ${H}) * 0.86, position.z * 0.86);`); }; m.customProgramCacheKey = () => 'mystery_box_shadow'; return m; });

export function build(o = {}) {
  const M = new K.Model('mystery_box'), body = M.joint('body'); M.used = !!o.used;
  M.frame = M.add(new K.THREE.BufferGeometry(), frameMat(false), body, { name: 'frame' }); M.glass = M.add(new K.THREE.BufferGeometry(), glassMat(false), body, { name: 'glass', shadow: false, receive: false }); looks(M, M.used);
  M.frame.castShadow = M.glass.castShadow = true; M.frame.customDepthMaterial = M.glass.customDepthMaterial = caster();
  M.joint('placeholder', M.joint('stage', body, [0, 0.2, 0]), [0, 0.25, 0]);
  M.list = M.used ? [] : prizes(); M.list.forEach((p, i) => { reveal(p, !i); M.J.placeholder.add(p); }); return M.root;
}

// ---------- the beat. Each prize shows for exactly `rate` seconds, always in the same order
export const RATE = 0.6, POP = 0.1;
export function beat(t, rate = RATE) { // -> { n: how many swaps so far, u: 0..1 through this turn, pop: size of the prize, tick: squash of the box, turn: angle of the prize }
  const x = t / rate + 1e-6, n = Math.floor(x), u = x - n, k = Math.min(1, u * rate / POP), s = Math.sin(k * Math.PI);
  return { n, u, pop: mix(0.7, 1, K.ease(k)) + 0.13 * s, tick: 0.035 * s, turn: mix(-0.34, 0.34, u) }; // the prize swings evenly from one side to the other, so its angle tells how much of its time is left
}
// ---------- the bump, h seconds after the head touches the underside: pressed flat, thrown up long and thin, dropped, and a wobble to rest
export function bump(h) { // -> { y: height, squash, tilt, dressed: true once it should wear its used look }
  if (h < 0) return { y: 0, squash: 0, tilt: 0, dressed: false };
  const press = 0.07, air = 0.34, u = (h - press) / air, land = h - press - air;
  if (u < 0) return { y: 0, squash: 0.2 * Math.sin(h / press * Math.PI / 2), tilt: 0, dressed: false };
  if (u < 1) return { y: 4 * u * (1 - u) * 0.34, squash: mix(0.2, -0.17, K.sstep(0, 0.22, u)) * (1 - 0.75 * K.sstep(0.35, 0.65, u)), tilt: Math.sin(u * Math.PI) * 0.07, dressed: true };
  return { y: 0, squash: 0.17 * Math.exp(-land * 8) * Math.sin(land * 24 + 0.35), tilt: -0.045 * Math.exp(-land * 7) * Math.sin(land * 26), dressed: true };
}
const show = (M, J, i, b) => { M.list.forEach((p, k) => { reveal(p, k === i); p.userData.turn.rotation.y = b.turn; }); J.placeholder.scale.setScalar(b.pop); };
const pose = (M, J, h, k) => { const b = bump(h); J.body.position.y = b.y * k; J.body.rotation.z = b.tilt * k; K.squash(J.body, b.squash * k); return b; };
// at: when the head touches in each loop
export function animate(group, t, { anim = 'idle', at = 1.5, loop = 3, speed = RATE } = {}) {
  const M = group.userData.model, J = M.rest(), hit = anim === 'hit', h = hit ? t % loop - at : -1, b = beat(hit && h > 0 ? t - h : t, speed); // from the touch on, the beat stands still
  const out = bump(h).dressed; looks(M, M.used || out); if (M.list.length) show(M, J, out ? -1 : b.n % M.list.length, b);
  if (h >= 0) pose(M, J, h, M.used ? 0.25 : 1); else if (!M.used) K.squash(J.body, b.tick);
}

// ---------- in use: Pip waits for the prize he wants, springs up and bumps it with his head; that very prize comes out of the lid and drops into his hands
const HANG = 3.3, REACH = 0.36, START = 1.44, TOUCH = START + 1.5 * 0.44, USE = 4.8; // REACH: how far he must rise until his bobble is pressed against the box. 4.8 s is 8 beats, so each loop gives another prize
function buildUse(o) {
  const g = new K.THREE.Group(), pip = makePip(), box = build(o), prize = new K.THREE.Group(), list = prizes(); list.forEach((p) => { reveal(p, false); prize.add(p); }); box.position.y = HANG; g.add(pip.root, box, prize); pip.pose(0, 'stand', 10); prize.visible = false;
  const top = new K.THREE.Mesh(K.ball(0.001, 0.001, 0.001, 4), K.mat('#ffffff')); top.position.y = HANG + 1.95; g.add(top); // a speck, so the picture leaves room for the prize
  Object.assign(g.userData, { pip, box, prize, list }); return g;
}
function animateUse(g, t, { anim = 'idle', dt = 1 / 60, speed = RATE } = {}) {
  const { pip, box, prize, list } = g.userData, hit = anim === 'hit', s = t % USE - START, h = t % USE - TOUCH, going = hit && s > 0 && s < 1.44, got = TOUCH + 1.42, glad = hit && t % USE > got - 0.1 && t % USE < USE - 0.25; animate(box, t, { anim, at: TOUCH, loop: USE, speed });
  pip.pose(going ? s : t, going ? 'jump' : glad ? 'cheer' : 'stand', dt); const a = clamp((s / 1.5 - 0.16) / 0.28, 0, 1), d = clamp((h - 0.05) / 0.31, 0, 1); pip.root.position.y = going ? REACH * (h < 0 ? a * (1.6 - 0.6 * a) : 1 - d * d) : 0;
  K.squash(pip.root, going && h >= 0 && h < 0.2 ? 0.05 * Math.sin(h / 0.2 * Math.PI) : 0);
  const push = hit && h > 0 ? 0.12 * (h < 0.07 ? Math.sin(h / 0.14 * Math.PI) : 1 - K.sstep(0.07, 0.2, h)) : 0; box.position.y = HANG + push; pip.root.position.y += push; // his head stays on the underside while it gives way
  // out of the lid: a quick rise, a moment to be seen, then over the front edge and down to him
  const f = hit ? h - 0.08 : -1, end = got - TOUCH - 0.08; prize.visible = f > 0 && f < end; if (!prize.visible) return;
  const i = beat(t - h, speed).n % list.length; list.forEach((p, k) => { reveal(p, k === i); p.userData.turn.rotation.y = K.TAU * K.ease(clamp(f / 0.7, 0, 1)); });
  const up = 1 - (1 - clamp(f / 0.42, 0, 1)) ** 2, v = clamp((f - 0.72) / (end - 0.72), 0, 1); prize.position.set(0, mix(HANG + 0.55 + up * 1.15, 1.0, v * v), 1.05 * Math.sin(Math.min(1, v * 1.25) * Math.PI / 2) * (1 - 0.25 * v)); prize.scale.setScalar(1.15 * clamp(f / 0.1, 0.8, 1) * (1 - 0.75 * K.sstep(0.88, 1, v)));
}

export default {
  id: 'mystery_box', label: 'Mystery Box', family: 'Items', old: 'mystery_box',
  blurb: 'A see-through orange display case whose prize keeps changing on an even beat: bump it at the right moment and you get the prize you see.',
  build, animate, anims: ['idle', 'hit'], variants: [{ label: 'Ready', opts: {} }, { label: 'Used', opts: { used: true } }],
  views: [{ label: 'On its own' }, { label: 'Hit by Pip', build: buildUse, animate: animateUse, anims: ['hit', 'idle'], hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, HANG, 0], note: 'solid' }] }],
  notes: "Same origin and 1 m size as before. build({ used }) is the only switch: the box is always see-through. "
    + "Nodes the game looks up: `body` (hop and squash; when used, take the contents of the `body` of build({ used: true }): dull, empty, and its lid pane is gone, because the prize left that way), `stage` and `placeholder` (this page's own prizes: hide or clear it, or hide the whole `stage` when used). "
    + "PREVIEWS: do not use a fixed scale. For each prize call fit(model, yaw) (exported here), add what it returns to `stage` at y 0.25 and it fills the case: at most 0.6 m high and 0.68 m wide, centred by its bounding box (for the present coin, heart and gem that is a scale of about 0.75, where the game now uses 0.55). It also makes the prize face every camera, so stop spinning `stage`; yaw picks a prize's best side (boots and cape as listed in _mystery_box_prizes.js). See-through prizes need renderOrder -1, so they are drawn before the glass. "
    + "BEAT: prize number = beat(time, speed).n % pool length, with `speed` the piece's own Cycle setting (default 0.6 s). beat() also gives the prize's scale (a pop that ends after 0.1 s), a small squash for `body` at each swap, and an even swing whose angle shows how much of the turn is left. In MysteryBoxEntity subtract the rate from cycT instead of setting it to 0, so turns stay exactly equal at any frame rate, start cycT at 0, and drop the idle rocking of `body`, so the swap is the only thing that moves. Give the prize that shows at the moment of contact. "
    + "bump(h) gives the hit: height, squash, tilt and when to swap to the used look. Keep the meshes' customDepthMaterial.",
  hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, 0, 0], note: 'solid: stand on it, bump it from below' }],
};
