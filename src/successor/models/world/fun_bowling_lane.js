// Bowling Lane. One idea: a tiny seaside bowling theatre. The lane runs up to a scalloped stage where the pins stand in front of a
// curtain, and the ball comes home out of a jukebox with a big grin.
//
// Player end is -Z, pins at +Z. Fixed by the game: deck top 0.2 at x -1..1; ball at (0, -5.6); foul line z -4.8; ten pin spots.
// Nodes: `curtain` (gathers up), `star` (behind it), `ret` (jukebox) with `eyes` and `tongue`, `bulbsA` / `bulbsB`.
// The game should call pose(group, { strike: 0..1, ret: 0..1, hit: 0..1, t }).
import { Model, THREE, M, TAU, rbox, loft, tube, extrude, starPts, circlePts, heartPts, ball, lathe, roundPath, mix, sstep, clamp } from '../worldkit.js';
import { sweep, sheet, inlay, enamel, liftShade, boards, range, cuts, soup, stud, HUE as H } from './_lanes.js';

const PINS = [[0, 0], [-0.3, 0.5], [0.3, 0.5], [-0.6, 1], [0, 1], [0.6, 1], [-0.9, 1.5], [-0.3, 1.5], [0.3, 1.5], [0.9, 1.5]];
const PZ = 4.5, FOUL = -4.8, RAIL = 6.42;           // first pin, foul line, where rails meet the stage towers
const RET = [-1.03, -6.28], YAW = Math.PI - 0.62;    // jukebox position and heading: it grins at the bowler
const LOW = { seg: 1 };
const HONEY = 0xffc268, PALE = 0xffdb9a, TOFFEE = 0xe8964a;

function floor(m) {
  const wood = M(0xffffff, { tex: boards(), kind: 'gloss', reflect: 0.07 }), paintIt = M(0xffffff, { offset: 2, rim: 0.05 }), top = 0.2;
  const deck = roundPath([[-1, 0, 0], [1, 0, 0], [1, top, 0.035], [-1, top, 0.035]], 0, 2);
  // the long maple deck, paler where the pins stand; the approach is one step wider and darker
  m.add(sweep(deck, cuts(FOUL, range(FOUL, 3.95, 1.1), 3.95, 6.98), { tone: (x, y, z) => (y < 0.18 ? TOFFEE : z > 3.95 ? PALE : HONEY) }), wood, { ao: false, shade: (x, y, z) => (y < 0.1 ? 0.75 : 1 - 0.28 * sstep(6.0, 7, z)) });
  const wide = roundPath([[-1.2, 0, 0], [1.2, 0, 0], [1.2, top, 0.035], [-1.2, top, 0.035]], 0, 2);
  m.add(sweep(wide, [[-7, 0.985], [-6.96, 1], [-5.8, 1], [FOUL, 1]], { tone: (x, y) => (y < 0.18 ? TOFFEE : 0xf7a955), c: [0, 0.08] }), wood, { ao: false });
  const lay = (o, tone, p = [0, 0], dy = 0, opt) => m.add(inlay(o, opt), paintIt, { p: [p[0], top + 0.004 + dy, p[1]], tone, ao: false, shadow: false });
  const box = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  lay(box(2.4, 0.16), H.berry, [0, FOUL]);                                   // foul line
  for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) {                               // darts, in the old places, bigger
    const z = -1.5 + Math.abs(x) , d = [[-0.115, -0.2, 0.02], [0, -0.12, 0.02], [0.115, -0.2, 0.02], [0, 0.32, 0.03]]; lay(d, x ? H.berry : H.skyDark, [x, z]);
  }
  for (const x of [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]) lay(circlePts(0.045, 10), 0xa65326, [x, -3.4]);
  for (const x of [-0.3, 0, 0.3, 0.6, 0.9]) lay(circlePts(0.045, 10), 0xa65326, [x, -5.15]);
  for (const s of [-1, 1]) {                                                 // two shoe prints: stand here
    lay([[-0.085, -0.02, 0.05], [0.085, -0.02, 0.05], [0.1, 0.26, 0.1], [-0.07, 0.28, 0.08]].map(([x, z, r]) => [x * s, z, r]), H.berry, [s * 0.17 + 0.05, -6.3]);
    lay([[-0.07, -0.17, 0.06], [0.07, -0.17, 0.06], [0.075, -0.06, 0.02], [-0.075, -0.06, 0.02]], H.berry, [s * 0.17 + 0.05, -6.3]);
  }
  lay(heartPts(0.3, 20).map(([x, z]) => [x, z * 1.5]), H.berry, [0.7, 1.6]);                                  // somebody mended one board with a heart
  for (const [x, z] of PINS) { lay(circlePts(0.17, 18), H.berry, [x, PZ + z]); lay(circlePts(0.115, 14), H.cream, [x, PZ + z], 0.003); }
}

function rails(m, en) {
  // gutters: a proper half pipe
  const g = Array.from({ length: 8 }, (_, i) => { const a = i / 7 * Math.PI; return [1.105 + Math.cos(a) * 0.105, 0.155 - Math.sin(a) * 0.105]; });
  const back = [[1.0, 0.0], [1.21, 0.0]], R = roundPath([[1.2, 0, 0], [1.42, 0, 0], [1.46, 0.08, 0.05], [1.39, 0.17, 0], [1.41, 0.39, 0.1], [1.2, 0.39, 0.1]], 0, 3);
  const mid = [1.31, 0.17], end = (z, d) => [[z, 0.55], [z + d * 0.03, 0.82], [z + d * 0.08, 0.96], [z + d * 0.15, 1]];
  for (const s of [-1, 1]) {
    const o = { s: [s, 1, 1], ao: false }, w = { ao: false };
    m.add(sweep([...back, ...g], range(FOUL, 6.98, 3), { tone: () => 0xbfe0ff }), en, { ...o, shade: (x, y) => (y < 0.15 ? mix(0.66, 1, sstep(0.05, 0.15, y)) : 1) });
    const z0 = s < 0 ? RET[1] + 0.3 : -7;
    m.add(sweep(R, [...(s < 0 ? [[z0, 1]] : end(z0, 1)), ...range(z0 + 1, RAIL, 3).map((z) => [z, 1])], { c: mid, tone: () => H.sky }), en, { ...o, shade: (x, y) => mix(0.82, 1, sstep(0, 0.3, y)) });
    // cream speed stripe with a rounded nose along the outside, berry buttons on it
    const st = roundPath([[1.385, 0.205, 0], [1.455, 0.215, 0.03], [1.46, 0.315, 0.03], [1.385, 0.325, 0]], 0, 2);
    m.add(sweep(st, [[z0 + 0.12, 0.3], [z0 + 0.17, 0.9], [z0 + 0.24, 1], [RAIL, 1]], { c: [1.42, 0.265], tone: () => H.cream }), en, o);
    for (let z = -4.8; z < 6; z += 1.8) m.add(stud(0.065, 8, 2, 0.6), en, { ...w, p: [s * 1.45, 0.265, z], r: [0, s * Math.PI / 2, 0], tone: H.berry });
  }
}

const crown = (a, b, y0, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI; return [Math.cos(t) * a, y0 + Math.sin(t) * b]; });
function stage(m, en) {
  const Z = 6.82, add = (g, tone, o = {}) => m.add(g, en, { tone, ...o });
  // towers: plump, a little wider at the foot, cream shoes and collars
  for (const s of [-1, 1]) {
    const p = (y, z = Z) => [s * 1.355, y, z];
    add(loft([[0, 0.15, 0.42, 0, 6], [0.9, 0.145, 0.38, 0, 6], [1.24, 0.145, 0.37, 0, 6]], { seg: 16, rings: 2 }), H.sky, { p: p(0) });
    add(rbox(0.32, 0.2, 0.92, 0.05, LOW), H.cream, { p: p(0) });
    add(rbox(0.36, 0.15, 0.86, 0.045, LOW), H.cream, { p: p(1.2) });
    for (const f of [-1, 1]) add(ball(0.08, 8, 5, 1, 3.6, 0.45), H.berry, { p: p(0.68, Z + f * 0.392), r: [f > 0 ? -0.05 : 0.05, 0, 0] });
  }
  // back wall and its painted sunrise
  add(rbox(2.6, 1.42, 0.24, 0.05, LOW), H.sky, { p: [0, 0, 7.12] });
  { const pos = [], cc = [], N = 18, c = [0, 0.62], edge = (a) => { const x = Math.cos(a), y = Math.sin(a), k = Math.min(1.24 / Math.max(1e-4, Math.abs(x)), (y > 0 ? 0.78 : 0.42) / Math.max(1e-4, Math.abs(y))); return [c[0] + x * k, c[1] + y * k]; };
    const angs = cuts(range(0, TAU, TAU / N), [[1.24, 0.78], [-1.24, 0.78], [-1.24, -0.42], [1.24, -0.42]].map(([x, y]) => (Math.atan2(y, x) + TAU) % TAU));
    for (let i = 0; i < angs.length - 1; i++) { const A = edge(angs[i]), B = edge(angs[i + 1]), k = new THREE.Color(Math.floor((angs[i] + angs[i + 1]) / 2 / TAU * N) % 2 ? 0x9ed2ff : H.cream); pos.push(c[0], c[1], 0, B[0], B[1], 0, A[0], A[1], 0); for (let q = 0; q < 3; q++) cc.push(k.r, k.g, k.b); }
    m.add(soup(pos, cc), en, { p: [0, 0, 6.985] }); }
  // the scalloped crown: a cream cloud of fat lobes behind a blue band
  const n = 7, A = 1.42, B = 0.44, Y = 1.36, cen = Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * Math.PI; return [Math.cos(t) * A * 0.91, Y + 0.02 + Math.sin(t) * B * 1.12, t]; });
  const under = crown(1.2, 0.16, 1.2, 10).reverse(), scal = [];
  for (let i = 0; i < n; i++) { const [cx, cy, t] = cen[i], r = 0.245, w = 1.45, dir = Math.atan2(Math.sin(t) * 1.5, Math.cos(t)); for (let k = 0; k <= 7; k++) { const a = dir - w + k / 7 * w * 2; scal.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]); } }
  add(extrude([...scal, [-1.3, 1.24, 0], [1.3, 1.24, 0]], 0.5, { bevel: 0.07, round: 0, bseg: 1 }), H.cream, { p: [0, 0, 6.9] });
  add(extrude([[1.5, 1.24, 0.04], ...crown(1.44, 0.44, 1.36, 14).map((p) => [...p, 0]), [-1.5, 1.24, 0.04], ...under.map((p) => [...p, 0])], 0.74, { bevel: 0.05, round: 0, bseg: 2 }), H.sky, { p: [0, 0, 6.82] });
  add(tube(crown(1.33, 0.32, 1.35, 12).map(([x, y]) => [x, y, 6.44]), 0.045, 0.045, { seg: 6, rings: 18, up: new THREE.Vector3(0, 0, 1) }), H.berry);
  const lamp = M(0xffe9a0, { kind: 'glow' }), bn = [m.node('bulbsA'), m.node('bulbsB')];
  cen.forEach(([x, y], i) => { const t = (i + 0.5) / n * Math.PI, bx = Math.cos(t) * 1.355, by = 1.41 + Math.sin(t) * 0.565; for (const z of [6.63, 7.17]) m.add(stud(0.085, 8, 3), lamp, { in: bn[i % 2], p: [bx, by, z], r: [0, z < 6.9 ? Math.PI : 0, 0], ao: false }); });
  // round the back: the biggest bowling ball in town, and it is pleased to see you
  const bz = 7.24, disc = lathe([[0, 0.16], [0.3, 0.13], [0.43, 0.05], [0.46, 0]].reverse(), { seg: 24, fillet: 0.08, steps: 2 });
  add(extrude(roundPath([[-1.02, 0.24, 0.14], [1.02, 0.24, 0.14], [1.02, 1.18, 0.14], [-1.02, 1.18, 0.14]], 0, 3), 0.07, { bevel: 0.03, round: 0, bseg: 1 }), H.cream, { p: [0, 0, bz + 0.01] });
  add(disc, H.berry, { p: [0, 0.71, bz + 0.04], r: [Math.PI / 2, 0, 0] });
  for (const x of [-0.13, 0.13]) add(ball(0.06, 8, 5, 1, 1.25, 0.3), H.ink, { p: [x, 0.8, bz + 0.185] });
  add(tube([[-0.13, 0.62, 0.175], [0, 0.555, 0.185], [0.13, 0.62, 0.175]], 0.028, 0.02, { seg: 6, rings: 8 }), H.ink, { p: [0, 0, bz + 0.01] });
  for (const s of [-1, 1]) add(extrude(starPts(0.17, 0.085), 0.06, { bevel: 0.022, round: 0, bseg: 1 }), H.sky, { p: [s * 0.72, 0.71, bz + 0.05], r: [0, 0, s * 0.2] });
}
function curtain(m, en) {
  const n = m.node('curtain', [0, 1.29, 6.78]), F = 8;
  const g = sheet(F * 4, 3, (u, v) => { const x = mix(-1.17, 1.17, u), w = Math.cos(u * F * TAU); return [x, -1.03 * [0, 0.45, 0.82, 1][Math.round(v * 3)] - (v > 0.9 ? 0.028 * w : 0), w * 0.045 * mix(0.5, 1.15, v)]; }, { t: 0.03, tone: (i, j) => (j === 2 ? H.cream : Math.floor((i + 2) / 4) % 2 ? 0xf65388 : H.berry) });
  m.add(g, en, { in: n, ao: false, shade: (x, y, z) => 0.86 - z * 3.2 - (y > -0.12 ? 0.16 : 0) });
  const st = m.node('star', [0, 0.68, 6.9]); m.add(extrude(starPts(0.36, 0.2), 0.12, { bevel: 0.05, round: 0.05, steps: 1 }), M(0xffd23a, { kind: 'gloss', glow: 0.25 }), { in: st, ao: false });
}

function jukebox(m, en) {
  const r = m.node('ret', [RET[0], 0.2, RET[1]], m.root, [0, YAW, 0]), add = (g, tone, o = {}) => m.add(g, en, { tone, in: r, ...o });
  const D = 0.46, F = D / 2, body = [[-0.36, 0, 0.05], [0.36, 0, 0.05], [0.41, 0.5, 0.2], [0.33, 0.86, 0.26], [0, 1.0, 0.3], [-0.33, 0.86, 0.26], [-0.41, 0.5, 0.2]];
  const grin = [[-0.31, 0.6, 0.05], [0, 0.46, 0.3], [0.31, 0.6, 0.05], [0.27, 0.3, 0.16], [0.13, 0.12, 0.12], [-0.13, 0.12, 0.12], [-0.27, 0.3, 0.16]];
  add(extrude(body, D, { bevel: 0.09, round: 0.05, steps: 3, holes: [grin], bseg: 2 }), H.sky);
  add(extrude(body.map(([x, y, q]) => [x * 0.9, y * 0.94 + 0.01, q]), 0.12, { bevel: 0.05, steps: 3, bseg: 1 }), H.sky, { p: [0, 0, -F - 0.02] });
  add(extrude(grin.map(([x, y, q]) => [x * 1.06, y, q]), 0.02, { bevel: 0, steps: 3 }), 0x5a2458, { p: [0, 0, -0.1], ao: false });
  const lip = roundPath(grin, 0.05, 2).map(([x, y]) => [x, y, F - 0.005]);
  add(tube(lip, 0.045, 0.045, { closed: true, seg: 5, rings: 24, up: new THREE.Vector3(0, 0, 1) }), H.cream);
  for (const [x, w] of [[-0.09, 0.15], [0.09, 0.15]]) add(rbox(w, 0.12, 0.07, 0.025, LOW), 0xffffff, { p: [x, 0.4, F - 0.06], ao: false });
  add(rbox(0.86, 0.1, 0.56, 0.04, LOW), H.cream, { p: [0, 0, 0] });
  // jukebox arch over the top, cheeks, and the pipe that brings the ball home inside the rail
  add(tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [Math.cos(a) * 0.36, 0.6 + Math.sin(a) * 0.4, F - 0.09]; }), 0.05, 0.05, { seg: 6, rings: 16, up: new THREE.Vector3(0, 0, 1) }), H.berry, { p: [0, 0.02, 0] });
  for (const s of [-1, 1]) add(ball(0.06, 10, 6, 1.1, 0.8, 0.4), H.blush, { p: [s * 0.345, 0.66, F + 0.005] });
  m.add(tube([[-1.31, 0.17, -5.6], [-1.31, 0.3, -5.85], [-1.22, 0.42, -6.05], [-1.1, 0.42, -6.18]], (v) => mix(0.13, 0.17, v), undefined, { seg: 10, rings: 7 }), en, { tone: H.cream });
  const t = m.node('tongue', [0, 0.15, F - 0.16], r); m.add(sheet(6, 6, (u, v) => { const x = (u - 0.5) * 0.36 * (v > 0.8 ? 0.8 : 1), z = v * 0.36; return [x, 0.02 + Math.sin(v * Math.PI * 0.9) * 0.05 - v * v * 0.1 - 0.03 * Math.cos((u - 0.5) * TAU), z]; }, { t: 0.05, n: [0, 1, 0] }), en, { in: t, tone: H.berry, ao: false });
  const e = m.node('eyes', [0, 0.98, 0.04], r);
  for (const s of [-1, 1]) {
    m.add(ball(0.155, 12, 8, 1, 1.12, 0.9), en, { in: e, p: [s * 0.17, 0.06, 0], tone: 0xffffff, ao: false });
    m.add(ball(0.082, 10, 6, 1, 1.25, 0.5), en, { in: e, p: [s * 0.15, 0.07, 0.112], tone: H.ink, ao: false });
    m.add(ball(0.027, 8, 5, 1, 1, 0.5), en, { in: e, p: [s * 0.15 + 0.03, 0.115, 0.15], tone: 0xffffff, ao: false });
  }
}

export function pose(group, { strike = 0, ret = 0, hit = 0, t = 0 } = {}) {
  const N = (n) => group.getObjectByName(n), c = N('curtain'), s = N('star'); if (!c || !s) return;
  const up = sstep(0, 0.45, strike), pop = clamp((strike - 0.3) / 0.7), spring = pop <= 0 ? 0 : 1 - Math.cos(pop * 11) * Math.exp(-pop * 5);
  c.scale.set(1, mix(1, 0.2, up), mix(1, 1.7, up)); c.rotation.x = Math.sin(t * 1.3) * 0.012 + Math.sin(hit * 20) * hit * 0.16;
  s.visible = strike > 0.02; s.scale.setScalar(mix(0.6, 1.25, spring)); s.position.z = mix(6.9, 6.72, spring); s.rotation.z = Math.sin(t * 3) * 0.14 * strike;
  const b = strike > 0.5 ? Math.sin(t * 12) : Math.sin(t * 2) * 0.25; for (const [n, k] of [['bulbsA', 1], ['bulbsB', -1]]) for (const m of N(n).children) m.visible = strike < 0.5 || b * k > -0.2;
  const r = N('ret'), e = N('eyes'), g = N('tongue'), gulp = Math.sin(clamp(ret) * Math.PI), q = Math.sin(clamp(ret) * TAU * 3) * gulp * 0.05;
  r.scale.set(1 - q + gulp * 0.03, 1 + q + gulp * 0.05, 1 - q); g.scale.set(1, 1, mix(0.75, 1.5, gulp));
  const blink = (t % 3.7) > 3.55 ? 0.12 : 1; e.scale.y = blink; e.position.y = 0.98 + gulp * 0.05; e.rotation.y = Math.sin(t * 0.7) * 0.16;
}

export default {
  id: 'fun_bowling_lane', label: 'Bowling Lane', family: 'Sports and party', size: [2.4, 0.3, 14],
  build(opts = {}) {
    const m = new Model(), en = enamel(); floor(m); rails(m, en); stage(m, en); curtain(m, en); jukebox(m, en);
    const g = liftShade(m.done({ ao: 0.42, reach: 0.3 }), 0.8); pose(g, opts.state === 'strike' ? { strike: 1 } : {}); return g;
  },
  pose,
  animate(group, t, { state = 'ready' } = {}) {
    if (state === 'strike') { const u = t % 5; pose(group, { t, strike: u < 0.4 ? 0 : u < 3.8 ? clamp((u - 0.4) / 1.2) : 1 - sstep(3.8, 4.8, u) * 1, hit: u < 0.8 ? 1 - u / 0.8 : 0 }); }
    else if (state === 'return') { const u = t % 2.4; pose(group, { t, ret: clamp(u / 1.5) }); } else pose(group, { t });
  },
  variants: [{ label: 'Ready to bowl', opts: { state: 'ready' } }, { label: 'Strike', opts: { state: 'strike' } }, { label: 'Ball coming back', opts: { state: 'return' } }],
  hitbox: [
    { type: 'box', size: [2, 0.2, 14], pos: [0, 0, 0], note: 'lane, walk on it' },
    { type: 'box', size: [2.4, 0.2, 2.2], pos: [0, 0, -5.9], note: 'wide approach' },
    { type: 'box', size: [2.4, 0.06, 11.8], pos: [0, 0, 1.1], note: 'bottom of the gutters' },
    { type: 'box', size: [0.24, 0.38, 13.42], pos: [1.32, 0, -0.29], note: 'rail' }, { type: 'box', size: [0.24, 0.38, 12.4], pos: [-1.32, 0, 0.22], note: 'rail' },
    { type: 'box', size: [0.32, 1.36, 0.9], pos: [1.36, 0, 6.82], note: 'stage tower' }, { type: 'box', size: [0.32, 1.36, 0.9], pos: [-1.36, 0, 6.82], note: 'stage tower' },
    { type: 'box', size: [2.6, 1.42, 0.3], pos: [0, 0, 7.13], note: 'back wall' }, { type: 'box', size: [2.9, 0.62, 0.74], pos: [0, 1.36, 6.82], note: 'scalloped crown' },
    { type: 'cylinder', size: [0.42, 1.05], pos: [RET[0], 0.2, RET[1]], note: 'ball return' },
  ],
  notes: 'A little bowling theatre. The pins stand on the ten marked spots in front of a curtain, and on a strike the curtain flies up, a star jumps out and the bulbs chase each other. The grinning jukebox at the bowler\'s end is the ball return: it gulps and sticks out its tongue when the ball comes back. The lane and gutters can be walked on; the rails, the stage and the jukebox are solid, and only the curtain is soft.',
};
