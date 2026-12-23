// Finish Zone. One idea: the winners' stage. A round stage with a big star in the floor stands under a wreath of balloons, and a crown
// hangs over the star, turning slowly, waiting for you. Step in: the star lights, the crown spins and two party poppers fire.
//
// Nodes: 'arch' (balloons and chequered flags, sways about z at the ground), 'crown' (turns about y), 'cannon0' / 'cannon1' (recoil), 'confetti'.
// The game calls pose(group, t, s): s = seconds since somebody arrived, or null while it waits. A wider zone gets more balloons and more stars.
import { Model, THREE, M, V3, TAU, mix, clamp, sstep, rng, spread, lathe, loft, tube, ball, extrude, starPts, smooth, metreUV, skinGrid } from '../worldkit.js';
import { lampPaint, flatUp } from './_modekit.js';

const INDIGO = 0x5a63ea, DEEP = 0x4449c4, CREAM = 0xfff3dc, PINK = 0xff5f97, BLUSH = 0xffaccb, GOLD = 0xffc62e, HONEY = 0xe8991f, OFF = 0xffdca6, ON = 0xffe23c, TOP = 0.22, HUB = 2.96;
const paint = () => lampPaint(0.15);
const PAPER = [PINK, GOLD, 0x5fd0ff, 0x7be36a, 0xfffaf0, INDIGO];
const dims = (o = {}) => { const w = clamp(o.width ?? 4, 2, 24), d = clamp(o.depth ?? 4, 2, 24), hx = w / 2 + 0.05, hz = d / 2 + 0.05, r = Math.min(hx, hz); return { w, d, hx, hz, r, lx: hx - r, lz: hz - r, X: w / 2 + 0.1, stars: spread(Math.max(0.1, w - 1), 3.2), lean: clamp((w / 2 - 1.2) * 0.4, -0.12, 0.3), sr: Math.min(1.08, r * 0.55), px: Math.max(0.5, w / 2 - 0.72), pz: -Math.max(0.45, d / 2 - 0.72) }; };

// the stage outline: a circle, pulled apart into a running-track shape when the zone is long. Points at `ins` metres inside the edge.
function track(D, n = 32) { const out = [], q = n / 4; for (const [sx, sz, a0] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) { for (let i = 0; i <= q; i++) { const a = (a0 + i / q) * TAU / 4; if (i === q && !(a0 % 2 ? D.lx : D.lz)) continue; out.push([sx * D.lx, sz * D.lz, Math.sin(a), Math.cos(a)]); } } return out; }
const onTrack = (D, p, ins) => [p[0] + p[2] * (D.r - ins), p[1] + p[3] * (D.r - ins)];
function sweep(D, prof, close = false) { // prof: [inset, y] from the outside in
  const T = track(D), n = T.length, pos = [], idx = []; for (const [ins, y] of prof) for (const p of T) { const [x, z] = onTrack(D, p, ins); pos.push(x, y, z); }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); }
  if (close) { const b = (prof.length - 1) * n; for (let i = 1; i < n - 1; i++) idx.push(b, b + i, b + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); metreUV(g); return smooth(g, 0.6);
}
// chequered band painted round the stage: two rows of squares
function chequers(D, i0, i1, y) {
  const F = track(D, 80), P = [], L = [0]; for (const p of F) P.push(p); const at = (k) => onTrack(D, P[k % P.length], (i0 + i1) / 2); for (let k = 0; k < P.length; k++) { const a = at(k), b = at(k + 1); L.push(L[k] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  const len = L[L.length - 1], n = Math.round(len / (i1 - i0) ) * 2, pos = []; const pt = (s, ins) => { s = (s + len) % len; let k = 0; while (k < P.length - 1 && L[k + 1] < s) k++; const f = (s - L[k]) / Math.max(1e-6, L[k + 1] - L[k]), a = onTrack(D, P[k], ins), b = onTrack(D, P[(k + 1) % P.length], ins); return [mix(a[0], b[0], f), y, mix(a[1], b[1], f)]; };
  const im = (i0 + i1) / 2; for (let i = 0; i < n; i++) { const [a, b] = i % 2 ? [i0, im] : [im, i1], s0 = i / n * len, s1 = (i + 1) / n * len, A = pt(s0, a), B = pt(s1, a), E = pt(s1, b), F2 = pt(s0, b); pos.push(...A, ...B, ...E, ...A, ...E, ...F2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); g.computeVertexNormals(); return g;
}
// the balloon arch: centre line from pot to pot
function archLine(D) { const e = 2 / (2 + clamp((D.w - 4) * 0.3, 0, 3)), pts = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI, c = Math.cos(a), s = Math.sin(a); pts.push(V3(Math.sign(c) * D.X * Math.pow(Math.abs(c), e * 0.92), 1.02 + 2.48 * Math.pow(Math.max(0, s), e), 0)); } return new THREE.CatmullRomCurve3(pts, false, 'centripetal'); }
function balloons(m, node, D) {
  const LP = paint(), c = archLine(D), len = c.getLength(), n = Math.max(9, Math.round(len / 0.57)), R = rng(11), up = V3(0, 0, 1);
  for (let i = 0; i <= n; i++) { const v = i / n, p = c.getPointAt(v), T = c.getTangentAt(v), S = T.clone().cross(up), fat = mix(1.1, 0.92, Math.sin(v * Math.PI));
    for (let j = 0; j < 3; j++) { const a = j / 3 * TAU + i * 1.05 + 0.3, r = (0.325 + 0.035 * R()) * fat * (j === 2 && i % 2 ? 0.86 : 1), q = 0.235 * fat, dir = S.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), o = p.clone().addScaledVector(dir, q), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir), 'YXZ');
      m.add(ball(r, 9, 5, 1, 1.12, 1), LP, { in: node, p: o.toArray(), r: [e.x, e.y, e.z], tone: [PINK, BLUSH, i % 2 ? CREAM : GOLD][j], shade: 1.06 }); } }
}
// open crown: a wavy gold wall with real thickness, six points
function crownWall(R, H, n = 6) { const wave = (u) => Math.pow(0.5 + 0.5 * Math.cos(u * TAU * n), 1.25), S = [[1, 0], [1, 0.5], [1, 1], [0.9, 1], [0.9, 0.5], [0.9, 0], [1, 0]];
  return skinGrid(n * 5, 6, (u, v) => { const [k, y] = S[Math.round(v * 6)], h = mix(H * 0.42, H, wave(u)) * y, f = 1 + 0.26 * Math.pow(h / H, 1.6); return V3(Math.sin(u * TAU) * R * k * f, h, Math.cos(u * TAU) * R * k * f); }); }
const flagGeo = (nx, ny, q) => { const L = [[], []], W = (x) => 0.07 * Math.sin(x * 7) * clamp(x * 4); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const f of [1, -1]) { const v = (a, b) => [a * q, -b * q - 0.04 * a * q, W(a * q) + f * 0.014], [A, B, E, F] = [v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), v(i, j)]; L[(i + j) % 2].push(...(f > 0 ? [...A, ...B, ...E, ...A, ...E, ...F] : [...A, ...E, ...B, ...A, ...F, ...E])); }
  return L.map((p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); metreUV(g); g.computeVertexNormals(); return g; }); };

function cannon(m, D, s) {
  const P = paint(), x = s * D.px, z = D.pz, n = m.node(s < 0 ? 'cannon0' : 'cannon1', [x, TOP + 0.36, z], null, [0.22, 0, s * D.lean]);
  m.add(lathe([[0, 0], [0.3, 0], [0.3, 0.06], [0.17, 0.12], [0.12, 0.26], [0, 0.3]], { seg: 12, fillet: 0.04, steps: 1 }), P, { p: [x, TOP - 0.02, z], tone: DEEP });
  m.add(ball(0.17, 10, 6), P, { p: [x, TOP + 0.34, z], tone: GOLD });
  // telescoping party popper: three flared cuffs
  [[0.0, 0.13, 0.19, PINK], [0.27, 0.19, 0.25, CREAM], [0.54, 0.25, 0.33, INDIGO]].forEach(([y, a, b, c]) => m.add(lathe([[a * 0.7, y], [a, y + 0.02], [b, y + 0.27], [b * 0.93, y + 0.31], [b * 0.8, y + 0.24]], { seg: 12, fillet: 0, steps: 1 }), P, { in: n, tone: c }));
  m.add(lathe([[0.31, 0.8], [0.355, 0.82], [0.355, 0.88], [0.29, 0.89], [0.26, 0.7], [0, 0.68]], { seg: 12, fillet: 0, steps: 1 }), P, { in: n, tone: GOLD });
  for (const [a, r, q, c] of [[0.4, 0.13, 0.11, PINK], [2.5, 0.13, 0.1, BLUSH], [4.6, 0.12, 0.11, CREAM]]) m.add(ball(q, 7, 4), P, { in: n, p: [Math.sin(a) * r, 0.8, Math.cos(a) * r], tone: c });
}

const FLY = 64;
export function pose(g, t, s = null) {
  const U = g.userData.stage, H = (n) => g.getObjectByName(n), won = s != null, q = won ? s : 0;
  const phase = won ? Math.floor(t * 6) % 2 : Math.floor(t * 1.5) % 2, key = (won ? 2 : 0) + phase; if (U.key !== key) { U.key = key; const a = U.lights.geometry.attributes.color, on = new THREE.Color(ON), off = new THREE.Color(OFF), dim = new THREE.Color(0xf3a94a), nS = U.starVerts, per = (a.count - nS) / U.bulbs;
    for (let i = 0; i < a.count; i++) { const c = i < nS ? (won ? on : off) : (Math.floor((i - nS) / per) % 2 === phase ? on : dim); a.setXYZ(i, U.ao[i * 3] * c.r, U.ao[i * 3 + 1] * c.g, U.ao[i * 3 + 2] * c.b); } a.needsUpdate = true; }
  const bounce = won ? Math.sin(q * 11) * Math.exp(-q * 2.2) : 0, ar = H('arch'); ar.rotation.z = Math.sin(t * TAU / 6) * 0.008; ar.scale.set(1 + bounce * 0.025, 1 - bounce * 0.045, 1 + bounce * 0.08);
  const c = H('crown'), drop = won ? sstep(0, 0.5, q) * (1 - sstep(3, 3.8, q)) : 0; c.rotation.y = t * TAU / 12 + (won ? TAU * 2 * sstep(0, 2.4, q) : 0); c.position.y = HUB + 0.02 * Math.sin(t * TAU / 3) - 0.1 * drop + 0.06 * bounce;
  for (const i of [0, 1]) { const n = H('cannon' + i), k = won ? Math.exp(-Math.max(0, q - 0.06 * i) * 7) : 0; n.scale.set(1 + 0.16 * k, 1 - 0.3 * k, 1 + 0.16 * k); }
  const f = U.confetti; f.visible = won && q < 3.4; if (!f.visible) return;
  const p = f.geometry.attributes.position; U.fly.forEach((b, i) => { const T = Math.max(0, q - b.w), drag = 1 - Math.exp(-T * 2.1), x = b.o[0] + b.v[0] * drag + 0.12 * Math.sin(T * 3 + b.a) * Math.min(1, T), y = b.o[1] + b.v[1] * drag - 0.95 * T * Math.min(1, T * 0.9), z = b.o[2] + b.v[2] * drag, k = (T > 0 ? 1 : 0) * (1 - sstep(2.7, 3.3, q)) * (y < TOP + 0.02 ? 0 : 1), a = b.a + T * b.sp, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b.a * 3 + T * 2.3), sb = Math.sin(b.a * 3 + T * 2.3);
    [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([m1, m2], j) => { const X = m1 * b.s * k, Y = m2 * b.s * 0.62 * k; p.setXYZ(i * 6 + j, x + X * cb - Y * ca * sb, y + Y * sa, z + X * sb + Y * ca * cb); }); }); p.needsUpdate = true;
}

export default {
  id: 'md_goal_zone', label: 'Finish Zone', family: 'Mode kit', size: [4.4, 3.6, 4.4],
  build(opts = {}) {
    const D = dims(opts), m = new Model(), P = paint(), LP = lampPaint(0.4), { X, r } = D;
    // stage: a low step and a drum, both with rolled edges
    m.add(sweep(D, [[-0.16, 0], [-0.17, 0.05], [-0.14, 0.09], [-0.09, 0.105], [0.08, 0.105]]), P, { tone: GOLD });
    m.add(sweep(D, [[0.0, 0.09], [0.0, 0.17], [0.015, 0.205], [0.06, TOP], [0.12, TOP]]), P, { tone: INDIGO });
    m.add(sweep(D, [[0.12, TOP], [0.3, TOP], [0.62, TOP], [0.9, TOP]].filter((p) => p[0] < r - 0.1), true), P, { tone: CREAM });
    if (r > 1.2) m.add(chequers(D, 0.16, 0.6, TOP + 0.006), P, { tone: INDIGO, ao: false }); else m.add(chequers(D, 0.13, 0.33, TOP + 0.006), P, { tone: INDIGO, ao: false });
    // stars in the floor (they light), then the bulbs round the step
    const starGeo = () => flatUp(extrude(starPts(D.sr, D.sr * 0.56).map(([a, b], i) => [a, b, i % 2 ? 0.05 : 0.16]), 0.06, { bevel: 0.025, bseg: 1, steps: 2 })); let sv = 0;
    for (const { x } of D.stars) { m.add(flatUp(extrude(starPts(D.sr + 0.11, (D.sr + 0.11) * 0.57).map(([a, b], i) => [a, b, i % 2 ? 0.05 : 0.18]), 0.03, { bevel: 0.01, bseg: 1, steps: 2 })), P, { p: [x, TOP, 0], tone: PINK }); const g = starGeo(); sv += g.attributes.position.count; m.add(g, LP, { p: [x, TOP + 0.01, 0] }); }
    const T = track(D, 80), C = T.map((p) => onTrack(D, p, 0)), L = [0]; C.forEach((a, k) => { const b = C[(k + 1) % C.length]; L.push(L[k] + Math.hypot(a[0] - b[0], a[1] - b[1])); }); const len = L[L.length - 1], nb = Math.round(len / 0.66 / 2) * 2;
    for (let i = 0; i < nb; i++) { const s = (i + 0.5) / nb * len; let k = 0; while (L[k + 1] < s) k++; const f = (s - L[k]) / (L[k + 1] - L[k]), a = C[k], b = C[(k + 1) % C.length]; m.add(ball(0.062, 6, 4), LP, { p: [mix(a[0], b[0], f), 0.145, mix(a[1], b[1], f)] }); }
    // pots that hold the arch down
    for (const s of [-1, 1]) { const p = [s * X, 0, 0];
      m.add(lathe([[0.38, 0], [0.38, 0.05], [0.33, 0.14], [0.3, 0.2], [0.36, 0.78, 0.2], [0.33, 0.84], [0.2, 0.83]], { seg: 14, fillet: 0.04, steps: 1 }), P, { p, tone: INDIGO });
      for (const [y, q, h] of [[0.16, 0.325, 0.05], [0.76, 0.385, 0.065]]) m.add(lathe([[q - 0.06, y - h], [q, y - h * 0.8], [q, y + h * 0.8], [q - 0.06, y + h]], { seg: 14, fillet: 0.025, steps: 1 }), P, { p, tone: GOLD });
      for (const f of [0, Math.PI]) m.add(extrude(starPts(0.16, 0.085), 0.05, { bevel: 0.018, round: 0, bseg: 1, steps: 1 }), P, { p: [s * X, 0.47, (f ? -1 : 1) * 0.325], r: [0, f, 0], tone: CREAM });
    }
    // everything soft hangs on one swaying node
    const ar = m.node('arch'); balloons(m, ar, D); const [dark, light] = flagGeo(4, 3, 0.19);
    for (const s of [-1, 1]) { const o = V3(s * (X + 0.24), 0.72, 0.1), a = s * 0.24, top = 1.32, tip = [o.x + Math.sin(a) * top, o.y + Math.cos(a) * top, 0.1];
      m.add(tube([o, tip], 0.034, undefined, { seg: 7, rings: 1 }), P, { in: ar, tone: CREAM }); m.add(ball(0.07, 6, 5), P, { in: ar, p: tip, tone: GOLD });
      for (const [g, c] of [[dark, DEEP], [light, 0xffffff]]) m.add(g, P, { in: ar, p: [tip[0] - Math.sin(a) * 0.06, tip[1] - 0.05, 0.1], r: [0, s < 0 ? Math.PI : 0, a * 0.55 * (s < 0 ? -1 : 1)], tone: c, ao: false }); }
    // crown on its ribbon
    m.add(tube([[0, 3.35, 0], [0, 2.94, 0]], 0.028, undefined, { seg: 6, rings: 1 }), P, { in: ar, tone: PINK });
    const cr = m.node('crown', [0, HUB, 0]); cr.scale.setScalar(clamp(D.w / 4, 0.78, 1)); const CR = 0.5, CH = 0.6, cy = -0.56, B = { in: cr, p: [0, cy, 0] };
    m.add(crownWall(CR, CH), P, { ...B, tone: GOLD }); m.add(lathe([[CR - 0.05, -0.06], [CR + 0.035, -0.055], [CR + 0.035, 0.055], [CR - 0.05, 0.06]], { seg: 20, fillet: 0.02, steps: 1 }), P, { ...B, tone: HONEY });
    m.add(lathe([[0, -0.03], [CR * 0.86, -0.03], [CR * 0.93, 0.1], [CR * 0.9, 0.26, 0.15], [CR * 0.5, 0.45, 0.2], [0, 0.48]], { seg: 12, fillet: 0.05, steps: 1, cos: 0 }), P, { in: cr, p: [0, cy, 0], tone: PINK }); m.add(ball(0.085, 8, 6), P, { in: cr, p: [0, cy + 0.53, 0], tone: GOLD });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, q = CR * 1.24; m.add(ball(0.085, 7, 5), P, { in: cr, p: [Math.sin(a) * q, cy + CH + 0.02, Math.cos(a) * q], tone: CREAM }); const b = a + TAU / 12; m.add(ball(0.075, 6, 4, 1, 1, 0.6), P, { in: cr, p: [Math.sin(a) * (CR + 0.03), cy + 0.17, Math.cos(a) * (CR + 0.03)], r: [0, a, 0], tone: i % 2 ? PINK : INDIGO }); }
    for (const s of [-1, 1]) cannon(m, D, s);
    const g = m.done({ ao: 0.42 }), lights = g.children.find((q) => q.isMesh && q.material === LP), R = rng(8), fly = [];
    for (let i = 0; i < FLY; i++) { const s = i % 2 ? 1 : -1, a = s * D.lean + s * (R() - 0.62) * 1.1, b = 0.55 + (R() - 0.5) * 0.9, v = 2.3 + R() * 1.7; fly.push({ o: [s * (D.px - 0.26), TOP + 1.2, D.pz + 0.18], v: [-Math.sin(a) * v, v * 0.95, Math.sin(b) * v], a: R() * TAU, sp: 3 + R() * 4, s: 0.085 + R() * 0.045, w: R() * 0.16 }); }
    const cg = new THREE.BufferGeometry(), col = []; for (let i = 0; i < FLY; i++) { const c = new THREE.Color(PAPER[(i >> 1) % PAPER.length]); for (let j = 0; j < 6; j++) col.push(c.r, c.g, c.b); } cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLY * 18), 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); cg.boundingSphere = new THREE.Sphere(V3(0, 2, 0), D.w + 4);
    const conf = new THREE.Mesh(cg, M(0xffffff, { kind: 'glow', side: THREE.DoubleSide })); conf.name = 'confetti'; g.add(conf);
    g.userData.stage = { lights, ao: lights.geometry.attributes.color.array.slice(), starVerts: sv, bulbs: nb, fly, confetti: conf }; pose(g, 0, null); return g;
  },
  pose,
  animate(g, t, opts = {}) { if (opts.wait) return pose(g, t, null); if (opts.at != null) return pose(g, t, opts.at); const q = t % 12; pose(g, t, q < 6 ? null : q - 6); }, // demo: waits six seconds, then somebody wins
  variants: [{ label: 'Waiting for you', opts: { wait: true } }, { label: 'You made it!', opts: { at: 0.55 } }, { label: 'Small (2.5 m)', opts: { wait: true, width: 2.5, depth: 2.5 } }, { label: 'Wide (9 x 4 m)', opts: { wait: true, width: 9 } }],
  hitbox: (opts = {}) => { const { w, d, X, lx, lz, r, px, pz } = dims(opts), R = r, stage = lx || lz ? [{ type: 'box', size: [lx ? lx * 2 : R * 2, TOP, lz ? lz * 2 : R * 2], pos: [0, 0, 0], note: 'stage' }, ...[-1, 1].map((s) => ({ type: 'cylinder', size: [R, TOP], pos: [s * lx, 0, s * lz], note: 'stage' }))] : [{ type: 'cylinder', size: [R, TOP], pos: [0, 0, 0], note: 'stage' }];
    return [...stage, ...[-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.38, 1.0], pos: [s * X, 0, 0], note: 'pot' }, { type: 'cylinder', size: [0.4, 1.4], pos: [s * (X - 0.08), 1.0, 0], bouncy: true, note: 'balloons, springy' }, { type: 'cylinder', size: [0.3, 1.15], pos: [s * (px - 0.1), TOP, pz + 0.05], note: 'party popper' }]), { type: 'box', size: [w * 0.62, 0.6, 0.6], pos: [0, 3.2, 0], bouncy: true, note: 'balloons, springy' }, { type: 'box', size: [w, 3, d], pos: [0, TOP, 0], sensor: true, note: 'step in here to win' }]; },
  notes: 'The winners stage. A crown hangs over a big star under an arch of balloons and turns slowly while it waits for you. When you step on, the star lights up, the crown spins and the two party poppers fire confetti. The chequered ring and flags say it is the finish. The stage, the pots and the poppers are solid, the balloons are springy, and you can walk in from the front or the back. A wider zone gets more balloons and more stars.',
};
