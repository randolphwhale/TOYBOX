// Sprint Lane. One idea: the hare and the snail are racing again. A hare-eared starter light sends you off, a snail is already
// nearly home, and you burst the ribbon under a chequered cloth banner.
//
// Runs toward +Z. Fixed by the game: length L (10..120, default 40) between start line -L/2 and finish +L/2, mat from -L/2 - 3 to
// L/2 + 2, top 0.12, runner waits at (0, -L/2 - 1), light post x 1.7, finish posts x +-1.5.
// Nodes: `light0` red, `light1` amber, `light2` green (visible = lit), `tape`, `pennants`, `banner`, `snail`.
// The game should call pose(group, { lights: 0..3, tape: 0 whole .. 1 fallen, t }, opts).
import { Model, THREE, M, C, TAU, rbox, loft, tube, ball, lathe, ring, extrude, roundPath, mix, sstep, clamp } from '../worldkit.js';
import { sweep, sheet, inlay, enamel, crumb, range, cuts, liftShade, HUE as H } from './_lanes.js';

const LOW = { seg: 1 }, W = 1.2, TOP = 0.12;
const BRICK = 0xf0643c, BRICK2 = 0xf57a4c, APRON = 0xa884ee, DEEP = 0x7a55d6;
const lenOf = (o) => clamp(Math.round(o?.length ?? 40), 10, 120);
const marks = (L) => Array.from({ length: Math.ceil(L / 5) - 1 }, (_, i) => (i + 1) * 5).filter((d) => d < L);

function mat(m, L) {
  const z0 = -L / 2, z1 = L / 2, A = z0 - 3, B = z1 + 2, rub = M(0xffffff, { tex: crumb() }), pic = M(0xffffff, { tex: crumb(), offset: 2 });
  // cross-section: rolled edges, cream lane lines, and cuts every 30 cm so the chequers are part of the mat
  const xs = [-1.08, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.08].reverse(), outline = (xs) => [[-1.17, 0], [1.17, 0], [W, 0.035], [W, 0.075], [1.165, TOP], [1.08, TOP], ...xs.slice(1, -1).map((x) => [x, TOP]), [-1.08, TOP], [-1.165, TOP], [-W, 0.075], [-W, 0.035]], plain = outline([1.08, 0, -1.08]);
  const chk = 0.3, zs = cuts(A + 0.05, A + 0.3, z0 - 0.07, z0 + 0.07, range(z0 + 0.07, z1 - 2 * chk, 1.7), z1 - 2 * chk, z1 - chk, z1, z1 + chk, B - 0.3, B - 0.05);
  const tone = (x, y, z, i) => {
    if (i < 0 || y < 0.02) return DEEP; if (y < 0.1) return Math.abs(x) > 1.19 ? H.cream : DEEP;                    // layered side: a cream filling
    const off = z < z0 || z > z1 + chk, line = Math.abs(x) > 1.08;
    if (Math.abs(z - z0) < 0.07 || (line && !off)) return H.cream;
    if (z > z1 - 2 * chk && z < z1 + chk) return (Math.floor((x + 3) / chk) + Math.floor((z - z1 + 3) / chk + 0.01)) % 2 ? H.grape : H.cream;
    return off ? (line || z < A + 0.3 || z > B - 0.3 ? H.grape : APRON) : BRICK;
  };
  // slow drifting tone from waves that never line up, so 45 m never looks tiled
  const drift = (x, y, z) => (y < 0.1 ? 0.95 : 1 + 0.05 * Math.sin(z * 0.41 + 1) + 0.04 * Math.sin(z * 0.173 + x * 0.9) + 0.03 * Math.sin(z * 0.97 + x * 1.7));
  const run = z1 - 2 * chk, end = z1 + chk, part = (o, r, caps) => m.add(sweep(o, r, { tone, c: [0, 0.06], cos: 0.5, caps }), rub, { shade: drift }), pick = (a, b) => zs.filter((z) => z > a - 1e-3 && z < b + 1e-3);
  part(plain, [[A, 0.985], ...pick(A, run)], true); part(outline(xs), pick(run, end), false); part(plain, [...pick(end, B), [B, 0.985]], true);
  const lay = (o, t, p, dy = 0) => m.add(inlay(o), pic, { p: [p[0], TOP + 0.004 + dy, p[1]], tone: t, shadow: false });
  // distance: every 5 m a pair of ticks, every 10 m one more fat chevron (one at 10 m, two at 20 m, three at 30 m)
  for (const d of marks(L)) {
    const z = z0 + d; if (d % 10) { for (const s of [-1, 1]) lay([[s * 1.09, -0.08, 0], [s * 1.09, 0.08, 0], [s * 0.66, 0, 0.07]].map(([x, y, r]) => [x, y * 1.4, r]), H.cream, [0, z]); continue; }
    const n = Math.min(6, d / 10), g = 0.55; for (let i = 0; i < n; i++) lay([[-0.62, -0.3, 0.03], [0, 0.04, 0.05], [0.62, -0.3, 0.03], [0.62, -0.02, 0.04], [0, 0.34, 0.07], [-0.62, -0.02, 0.04]], H.cream, [0, z + (i - (n - 1) / 2) * g]);
  }
}

function blocks(m, en, z0) {
  const a = (g, tone, o) => m.add(g, en, { tone, ...o });
  a(rbox(0.14, 0.07, 1.25, 0.03, LOW), H.cream, { p: [0, TOP - 0.01, z0 - 0.78] });
  for (const s of [-1, 1]) { // two fat pedals leaning back: a cream foot plate with berry grips, propped by a grape wedge
    const z = z0 - 0.75 + (s > 0 ? 0.25 : 0), x = s * 0.21, lean = -0.62, up = (d, o = 0) => [x, TOP + Math.cos(lean) * d - Math.sin(-lean) * -o, z + 0.12 + Math.sin(lean) * d + Math.cos(lean) * o];
    a(extrude([[-0.26, 0, 0.02], [0.12, 0, 0.02], [-0.07, 0.25, 0.05], [-0.18, 0.24, 0.05]], 0.22, { bevel: 0.025, round: 0, steps: 2, bseg: 1 }), H.grape, { p: [x, TOP, z], r: [0, -Math.PI / 2, 0] });
    a(rbox(0.29, 0.35, 0.07, 0.03, LOW), H.cream, { p: up(0.0), r: [lean, 0, 0] });
    for (const d of [0.08, 0.18, 0.28]) a(rbox(0.19, 0.04, 0.03, 0.012, LOW), H.berry, { p: up(d - 0.02, 0.035), r: [lean, 0, 0] });
  }
}

function hare(m, en, z0) { // starter: a traffic light that turned into a hare
  const x = 1.7, z = z0 - 0.4, Y = 1.32, a = (g, tone, o = {}) => m.add(g, en, { tone, ...o, p: [x + (o.p?.[0] || 0), o.p?.[1] || 0, z + (o.p?.[2] || 0)] });
  a(rbox(0.52, 0.07, 0.24, 0.03, LOW), H.grape, { p: [-0.32, 0.0, 0] });                                             // foot reaches under the mat's edge
  a(lathe([[0, 0], [0.2, 0], [0.17, 0.12], [0.065, 0.2], [0.05, 1.36], [0, 1.36]], { seg: 12, fillet: 0.04, steps: 2 }), H.cream);
  a(loft([[0, 0.11, 0.1, 0, 3], [0.06, 0.18, 0.15, 0, 3.4], [0.4, 0.205, 0.165, 0, 3.6], [0.74, 0.19, 0.155, 0, 3.4], [0.86, 0.1, 0.09, 0, 2.6], [0.88, 0.03, 0.03, 0, 2]], { seg: 14, rings: 7 }), H.cream, { p: [0, Y, 0] });
  for (const s of [-1, 1]) {
    const lean = [0, 0, s > 0 ? -0.5 : 0.12], e = [s * 0.085, Y + 0.8, 0.01];
    a(loft([[0, 0.045, 0.035], [0.12, 0.075, 0.045], [0.3, 0.08, 0.045], [0.46, 0.05, 0.035], [0.52, 0.012, 0.012]], { seg: 8, rings: 5 }), H.cream, { p: e, r: lean });
    a(loft([[0.05, 0.02, 0.01], [0.16, 0.045, 0.02], [0.29, 0.05, 0.02], [0.42, 0.015, 0.01]], { seg: 6, rings: 3 }).translate(0, 0, -0.035), H.blush, { p: e, r: lean });
    a(extrude([[0, 0.02, 0.02], [0.19, 0.1, 0.05], [0.19, -0.1, 0.05], [0, -0.02, 0.02]].map(([q, y, r]) => [q * s, y, r]).slice()[s > 0 ? 'reverse' : 'slice'](), 0.07, { bevel: 0.025, round: 0, steps: 2, bseg: 1 }), H.grape, { p: [0, Y - 0.02, -0.12] });
  }
  a(ball(0.05, 8, 6), H.berry, { p: [0, Y - 0.02, -0.15] });
  a(ball(0.09, 8, 6), 0xffffff, { p: [0, Y + 0.14, 0.17] });                                                          // cotton tail, round the back
  a(rbox(0.29, 0.72, 0.06, 0.03, LOW), H.grapeDark, { p: [0, Y + 0.08, -0.15] });
  [0xff4538, 0xffc21f, 0x4fe04a].forEach((c, i) => {
    const y = Y + 0.65 - i * 0.22, dim = [0x8a3550, 0x8a6a4a, 0x4a7a66][i]; a(ball(0.085, 8, 5, 1, 1, 0.4), dim, { p: [0, y, -0.18] });
    a(tube(Array.from({ length: 5 }, (_, k) => { const t = k / 4 * Math.PI; return [Math.cos(t) * 0.112, Math.sin(t) * 0.112, 0]; }), 0.02, 0.05, { seg: 4, rings: 6, up: new THREE.Vector3(0, 0, 1) }), H.grapeDark, { p: [0, y, -0.21] });
    const n = m.node('light' + i, [x, y, z - 0.19]); m.add(ball(0.09, 10, 6, 1, 1, 0.55), M(c, { kind: 'glow' }), { in: n }); n.visible = false;
  });
}

const POST = 1.5, BY = 2.84, TY = 1.12;                                    // finish posts, banner rail, ribbon height
function finish(m, en, z1) {
  const a = (g, tone, o = {}) => m.add(g, en, { tone, ...o });
  for (const s of [-1, 1]) {
    a(rbox(0.42, 0.08, 0.3, 0.03, LOW), DEEP, { p: [s * 1.35, 0, z1] });
    a(lathe([[0, 0], [0.19, 0], [0.18, 0.14], [0.1, 0.24], [0, 0.24]], { seg: 12, steps: 1 }), H.grape, { p: [s * POST, 0, z1] });
    a(sweepPole(0.2, BY + 0.02), 0xffffff, { p: [s * POST, 0, z1] });
    a(ball(0.16, 10, 7), H.grape, { p: [s * POST, BY + 0.14, z1] });
    a(lathe([[0, 0], [0.125, 0], [0.125, 0.09], [0, 0.09]], { seg: 12, fillet: 0.03, steps: 1 }), H.grape, { p: [s * POST, TY - 0.045, z1] });
  }
  a(tube([[-POST, BY - 0.07, z1], [POST, BY - 0.07, z1]], 0.045, 0.045, { seg: 8, rings: 1 }), H.cream);
  const b = m.node('banner', [0, BY - 0.07, z1]);                  // chequered cloth on rings
  m.add(sheet(20, 3, (u, v) => bannerPt(u, v, 0), { t: 0.035, tone: (i, j) => ((i >> 1) + j) % 2 ? H.grape : H.cream }), en, { in: b });
  for (let i = 0; i <= 5; i++) m.add(ring(0, 0.07, 0.07, 0.018, 0.022, { n: 6, seg: 4, rings: 7 }).rotateZ(Math.PI / 2), en, { in: b, p: [mix(-1.27, 1.27, i / 5), 0, 0], tone: H.grape });
  const T = m.node('tape', [0, TY, z1]);                                   // ribbon in two halves, the seam in the middle
  for (const q of [-1, 1]) m.add(sheet(10, 1, (u, v) => [q > 0 ? mix(0.0008, 1.42, u) : mix(-1.42, -0.0008, u), (v - 0.5) * 0.17, 0], { t: 0.02 }), en, { in: T, tone: H.berry });
}
const bannerPt = (u, v, t) => { const x = (u - 0.5) * 2.66; return [x, -0.03 - v * 0.5 - 0.03 * Math.sin(u * Math.PI) * (1 - v), Math.sin(u * 9 + t * 2.4) * 0.05 * v + Math.sin(t * 1.5) * 0.04 * v]; };
// Post with two soft-edged grape bands, cream otherwise.
function sweepPole(y0, y1) {
  const g = lathe([[0.09, y0], [0.082, 0.62], [0.082, 0.9], [0.075, 1.6], [0.075, 1.88], [0.07, y1]], { seg: 12, fillet: 0, steps: 1 });
  const h = g.toNonIndexed(), Q = h.attributes.position, c = new Float32Array(Q.count * 3), A = new THREE.Color(H.cream), B = new THREE.Color(H.grape);
  for (let i = 0; i < Q.count; i += 3) { const y = (Q.getY(i) + Q.getY(i + 1) + Q.getY(i + 2)) / 3, k = (y > 0.62 && y < 0.9) || (y > 1.6 && y < 1.88) ? B : A; for (let j = 0; j < 3; j++) { c[(i + j) * 3] = k.r; c[(i + j) * 3 + 1] = k.g; c[(i + j) * 3 + 2] = k.b; } }
  h.setAttribute('color', new THREE.BufferAttribute(c, 3)); return h;
}

// Springy little pennants every 5 m, both sides. All flags are one mesh; their tips fly toward the finish.
const PX = 1.27, PY = 0.83, FL = 0.62;
function pennants(m, en, L) {
  const n = m.node('pennants');
  for (const d of marks(L)) for (const s of [-1, 1]) {
    const z = -L / 2 + d, big = d % 10 === 0, p = [s * PX, 0, z];
    m.add(lathe([[0, 0], [0.1, 0], [0.075, 0.11], [0, 0.11]], { seg: 8, fillet: 0.03, steps: 1 }), en, { p: [s * 1.24, 0.0, z], tone: DEEP });
    m.add(tube([[0, 0.06, 0], [0, 1.08, 0]], (v) => mix(0.036, 0.026, v), undefined, { seg: 5, rings: 1, up: new THREE.Vector3(0, 0, 1), caps: false }), en, { p, tone: H.cream });
    m.add(ball(0.06, 7, 4), en, { p: [p[0], 1.1, z], tone: big ? H.berry : H.grape });
    m.add(sheet(4, 1, (u, v) => [0, (v - 0.5) * 0.44 * (1 - u * 0.86), u * FL], { t: 0.025, n: [1, 0, 0], tone: (i) => (i === 1 && big ? H.cream : big ? H.berry : H.grape) }), en, { in: n, p: [p[0], PY, z] });
  }
}

function snail(m, en, z1) { // out in front since last spring
  const s = m.node('snail', [-0.86, TOP, z1 - 3.2]), a = (g, tone, o = {}) => m.add(g, en, { tone, in: s, ...o });
  a(loft([[0, 0.085, 0.27, 0, 2.6], [0.05, 0.09, 0.28, 0, 2.4], [0.09, 0.055, 0.2, 0.02, 2]], { seg: 14, rings: 3 }), 0xffd9a8);
  a(tube([[0, 0.05, 0.17], [0, 0.13, 0.27], [0, 0.22, 0.29]], (v) => mix(0.065, 0.075, v), undefined, { seg: 8, rings: 4 }), 0xffd9a8);
  for (const q of [-1, 1]) { a(tube([[q * 0.035, 0.24, 0.29], [q * 0.06, 0.36, 0.31]], 0.016, 0.016, { seg: 5, rings: 1 }), 0xffd9a8); a(ball(0.042, 8, 6), 0xffffff, { p: [q * 0.06, 0.38, 0.31] }); a(ball(0.022, 6, 4), H.ink, { p: [q * 0.068, 0.385, 0.342] }); a(ball(0.02, 6, 4), H.blush, { p: [q * 0.07, 0.2, 0.32] }); }
  // shell: a fat round toffee-apple with a cream swirl on both sides
  a(ball(0.19, 12, 8, 0.62, 1, 1), H.berry, { p: [0, 0.235, -0.07] });
  for (const q of [-1, 1]) a(tube(Array.from({ length: 14 }, (_, i) => { const t = i / 13, g = 2.6 + t * TAU * 1.5, r = 0.148 * (1 - t * 0.93), e = Math.sqrt(1 - (r / 0.19) ** 2) * 0.118; return [q * e, 0.235 + Math.sin(g) * r, -0.07 + Math.cos(g) * r]; }), (v) => mix(0.014, 0.022, v), undefined, { seg: 5, rings: 18 }), H.cream);
}

const base = (o) => { const p = o.geometry.attributes.position; return (o.geometry.userData.rest ??= p.array.slice()); }; // resting vertices
function bend(node, fn) { const o = node?.children[0]; if (!o) return; const r = base(o), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const q = fn(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]); p.setXYZ(i, q[0], q[1], q[2]); } p.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.boundingSphere = o.geometry.boundingBox = null; }
export function pose(group, { lights = 0, tape = 0, t = 0 } = {}, opts = {}) {
  const N = (n) => group.getObjectByName(n), L = lenOf(opts); for (let i = 0; i < 3; i++) { const l = N('light' + i); if (l) { l.visible = i < lights; l.scale.setScalar(1 + (i === lights - 1 ? 0.05 * Math.sin(t * 9) : 0)); } }
  const z0 = -L / 2;
  bend(N('pennants'), (x, y, z) => { const d = ((z - z0) % 5 + 5.02) % 5 - 0.02, k = clamp(d / FL); return [x + Math.sin(t * 6 - d * 9 + z0 + Math.floor((z - z0 + 0.02) / 5) * 1.7 + (x > 0 ? 1 : 0)) * 0.09 * k, y + Math.sin(t * 3 + Math.floor((z - z0 + 0.02) / 5)) * 0.04 * k, z]; });
 
  const b = N('banner'); if (b) { b.rotation.x = Math.sin(t * 1.4) * 0.05 + Math.sin(tape * 9) * (1 - tape) * 0.25; }
  // ribbon: whole and gently rippling; then it snaps in the middle, both halves whip forward and hang from the posts
  bend(N('tape'), (x, y, z) => {
    const s = x < 0 ? -1 : 1, d = 1.42 - Math.abs(x); if (tape <= 0) return [x, y - 0.05 * (1 - (x / 1.42) ** 2) + Math.sin(x * 4 + t * 3) * 0.012, z + Math.sin(x * 5 + t * 4) * 0.02];
    const k = sstep(0, 1, tape), whip = Math.sin(tape * Math.PI), u = d / 1.42, fall = k * 1.45, fwd = whip * 1.35, wob = Math.sin(t * 4 - d * 5) * 0.05 * u + Math.sin(tape * 14 - d * 6) * 0.16 * u * (1 - tape);
    // distance d along the half: it swings down round the post and curls a little at the torn end
    const a = fall * (0.75 + 0.35 * u), dn = Math.sin(a) * d * 0.72, side = Math.cos(a) * d, f = Math.sin(fwd) * d * 0.8;
    const e = u > 0.93 ? (y > 0 ? -0.05 : 0.05) * k : 0; return [s * (1.42 - side * Math.cos(fwd * 0.7)) + s * z * k * 0.5 - s * y * Math.sin(a) * 0.9, y * mix(1, 0.35, Math.sin(a)) - dn + e, z + f + wob + y * 0.35 * k];
  });
  const sn = N('snail'); if (sn) { const w = Math.sin(t * 2.2); sn.scale.set(1.25 - w * 0.03, 1.25 - w * 0.03, 1.25 * (1 + w * 0.09)); sn.position.z = L / 2 - 3.2 + (t * 0.03) % 0.6; }
}

export default {
  id: 'ath_sprint_lane', label: 'Sprint Lane', family: 'Sports and party', size: [2.4, 0.12, 45],
  build(opts = {}) {
    const m = new Model(), en = enamel(), L = lenOf(opts), z0 = -L / 2, z1 = L / 2;
    mat(m, L); blocks(m, en, z0); hare(m, en, z0); finish(m, en, z1); pennants(m, en, L); snail(m, en, z1);
    const g = liftShade(m.done({ ao: 0 }), 0.55); pose(g, { lights: opts.lights || 0, tape: opts.state === 'finish' ? 1 : 0 }, opts); return g;
  },
  pose,
  animate(group, t, opts = {}) {
    if (opts.state === 'finish') { const u = t % 5; pose(group, { lights: 3, tape: u < 0.5 ? 0 : clamp((u - 0.5) / 1.1), t }, opts); } else pose(group, { lights: opts.lights || 0, t }, opts);
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'On your marks', opts: { lights: 1 } }, { label: 'Get set', opts: { lights: 2 } }, { label: 'Go', opts: { lights: 3 } }, { label: 'Through the tape', opts: { state: 'finish' } }, { label: 'Short, 15 m', opts: { length: 15 } }, { label: 'Long, 80 m', opts: { length: 80 } }],
  hitbox: (opts = {}) => { const L = lenOf(opts), z0 = -L / 2, z1 = L / 2; return [
    { type: 'box', size: [2.4, 0.12, L + 5], pos: [0, 0, -0.5], note: 'track, walk on it' }, { type: 'box', size: [0.68, 0.28, 0.75], pos: [0, 0.12, z0 - 0.68], note: 'starting blocks, low enough to step over' },
    { type: 'cylinder', size: [0.1, 1.3], pos: [1.7, 0, z0 - 0.4], note: 'starter post' }, { type: 'box', size: [0.4, 0.95, 0.34], pos: [1.7, 1.3, z0 - 0.4], note: 'starter light' },
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.1, 2.95], pos: [s * POST, 0, z1], note: 'finish post' })) ]; },
  notes: 'The hare and the snail are racing again. A starter light with hare ears lights red, amber and green, the starting blocks wait behind the line, and one more fat chevron marks every ten metres. Running through the ribbon snaps it, and the halves whip away and hang from the posts. The track, blocks, posts and starter are solid; the ribbon, the cloth banner, the springy pennants and the snail are soft on purpose, so nothing trips a runner.',
};
