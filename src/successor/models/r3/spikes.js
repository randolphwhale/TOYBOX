import { Model, THREE, M, paint, smooth, clamp, mix } from '../worldkit.js';
import { shadeOf } from './_hazards_shades.js';
// Third round, calmer: one dark iron plate with a crisp bevel, a yellow and black band round its side, and bold four-sided steel spikes in plain dark holes.
// Each spike is a tip (node `spikes`) on a foot (node `spikeFeet`, hung under it): going down, the foot folds away in the hole and
// the tip sinks whole, so it is as sharp down there as it is up. Three draw calls at any size.
const TOP = 0.3, BEVEL = 0.034, CUT = 0.09, MARGIN = 0.16;    // walkable top, its cut edge, corner cut of the plan, where the holes begin
const HOLE = 0.245, FLOOR = 0.03, HURT = 0.14;                // corner radius and floor of the holes; the hurt box starts this far in
const HIGH = 0.572, TIP = 0.32, FOOT = 0.4, WIDE = [0.245, 0.0947]; // spike above its node, where the tip begins, foot length, corner radius at the bottom and where the tip begins
const UP = TOP - 0.02, DOWN = -0.242, HEEL = [0.2, 0.034];   // height of the `spikes` node up and down, and of the bottom of the feet
const BODY = '#454d6e', WARN = '#ffc21c', SPIKE = '#e2e8f2';

const dims = ({ size } = {}, s = Array.isArray(size) ? size : [2, 0.85, 2]) => [Math.max(0.9, s[0]), Math.max(0.9, s[2])];
// at least two spikes a side; bigger floors spread them a little. f: how slim holes and spikes are, never their height
const layout = (w, d) => { const want = 0.58 + clamp(((w + d) / 2 - 2) * 0.07, 0, 0.2), row = (len) => { const m = len < 1.4 ? 0.12 : MARGIN, L = len - 2 * m, n = Math.max(2, Math.round(L / want)); return { m, p: L / n, at: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * L / n) }; };
  const xs = row(w), zs = row(d); return { xs, zs, f: Math.min(1, Math.min(xs.p, zs.p) / 0.5) }; };

// ext: 1 up, 0 down (a little over 1 is a springy overshoot, a little under 0 a crouch). shake: 0..1 warning rattle.
export function poseSpikes(g, ext, shake = 0, t = 0) {
  const s = g.getObjectByName('spikes'), f = g.getObjectByName('spikeFeet'), k = Math.max(-0.06, ext), hop = Math.abs(Math.sin(t * 40)) * shake;
  s.position.set(Math.sin(t * 47) * 0.004 * shake, mix(DOWN, UP, k) + hop * 0.05, Math.sin(t * 39 + 1) * 0.004 * shake);
  f.visible = k > 0.04; // folded flat it is only a glinting slab, and the tip alone reads as a spike
  f.scale.y = Math.max(0.01, (s.position.y + TIP - mix(HEEL[1], HEEL[0], clamp(k))) / FOOT);
}

// the only painted sheet: broad leaning stripes above, plain plate colour in the bottom quarter
const sheet = (body, warn) => paint(`spikeTray|${body}|${warn}`, 128, 64, 0, (g) => {
  g.fillStyle = warn; g.fillRect(0, 0, 128, 64); g.fillStyle = shadeOf('#262a42', BODY, body);
  for (const x of [-128, 0, 128]) { g.beginPath(); g.moveTo(x + 44, 0); g.lineTo(x + 108, 0); g.lineTo(x + 84, 48); g.lineTo(x + 20, 48); g.fill(); }
  g.fillStyle = body; g.fillRect(0, 48, 128, 16);
});
// flat polygons: every corner is [position, uv, brightness]
class Skin {
  p = []; u = []; c = [];
  tri(...v) { for (const [p, u, c = 1] of v) { this.p.push(...p); this.u.push(...u); this.c.push(...(Array.isArray(c) ? c : [c, c, c])); } }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return smooth(g, 0.99); }
}
const PLAIN = [0.5, 0.12], T = Math.tan(Math.PI / 8), OCT = Array.from({ length: 9 }, (_, i) => [Math.sin(i * Math.PI / 4), Math.cos(i * Math.PI / 4)]);
function plate(w, d, { xs, zs, f }) {
  const K = new Skin(), round = 2 * (w + d) - 8 * CUT + 4 * CUT * Math.SQRT2, turns = Math.round(round / 0.62) / round; const rim = []; let run = 0; // whole stripes all the way round
  const prof = [[0.03, 0], [0.03, 0.05], [0, 0.05], [0, TOP - BEVEL], [BEVEL, TOP]], tone = [0.5, 0.4, 1, 1.9];
  for (let e = 0; e < 8; e++) { // long sides (even) and corner cuts (odd). at(x, inset, y): x along the edge, inset inwards
    const [s, c] = OCT[e], long = e % 2 === 0, full = e % 4 ? d : w, L = long ? full - 2 * CUT : CUT * Math.SQRT2, D = long ? (e % 4 ? w : d) / 2 : 0, h = L / 2;
    const mx = long ? D * s : Math.sign(s) * (w - CUT) / 2, mz = long ? D * c : Math.sign(c) * (d - CUT) / 2, at = (x, i, y) => [mx + x * c - i * s, y, mz - x * s - i * c];
    prof.slice(1).forEach(([b, y1], k) => { const [a, y0] = prof[k], q = tone[k], u = (x, v) => (k === 2 ? [(run + h + x) * turns, v] : PLAIN), P = (x, i, y, v) => [at(x, i, y), u(x, v), q];
      K.quad(P(-h + a * T, a, y0, 0.26), P(h - a * T, a, y0, 0.26), P(h - b * T, b, y1, 0.99), P(-h + b * T, b, y1, 0.99)); });
    K.tri([[0, 0, 0], PLAIN, 0.5], [at(h - 0.03 * T, 0.03, 0), PLAIN, 0.5], [at(-h + 0.03 * T, 0.03, 0), PLAIN, 0.5]);
    rim.push(at(h - BEVEL * T, BEVEL, TOP));
    run += L;
  }
  // the top is one flat sheet with an eight-sided hole for every spike
  const flat = (q) => new THREE.Vector2(q[0], -q[2]), wells = xs.at.flatMap((x) => zs.at.map((z) => (i, y, r = HOLE * f) => [x + OCT[i % 8][0] * r, y, z + OCT[i % 8][1] * r])), eight = [0, 1, 2, 3, 4, 5, 6, 7];
  const holes = wells.map((P) => eight.map((i) => P(7 - i, TOP))), all = [rim, ...holes].flat();
  for (const t of THREE.ShapeUtils.triangulateShape(rim.map(flat), holes.map((o) => o.map(flat)))) K.tri(...t.map((i) => [all[i], PLAIN]));
  // walls stand a hair behind the rim and one dark floor lies under them all, so no light shows through a seam
  const W = HOLE * f + 0.005, wall = (P, i, y) => [P(i, y, W), PLAIN, y === TOP ? 0.3 : 0.12], low = (i) => [[rim[i][0], FLOOR, rim[i][2]], PLAIN, 0.12];
  for (const P of wells) for (const i of eight) K.quad(wall(P, i, TOP), wall(P, i + 1, TOP), wall(P, i + 1, FLOOR), wall(P, i, FLOOR));
  for (let i = 1; i < rim.length - 1; i++) K.tri(low(0), low(i), low(i + 1));
  return K.geo();
}
// a plain four-sided spike, turned an eighth so that a light and a dark face meet from every side
function spike(foot, f) {
  const K = new Skin(), [y0, y1, r0, r1] = foot ? [-FOOT, 0, ...WIDE] : [TIP, HIGH, WIDE[1], 0];
  for (let i = 0; i < 4; i++) { const q = i % 2 ? 0.95 : [0.5, 0.55, 0.7], P = (k, r, y) => { const a = (k - 0.25) * Math.PI / 2; return [[Math.sin(a) * r * f, y, Math.cos(a) * r * f], PLAIN, q]; };
    if (foot) K.quad(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y1), P(i, r1, y1)); else K.tri(P(i, r0, y0), P(i + 1, r0, y0), P(i, 0, y1)); }
  return K.geo();
}
function build(opts = {}) {
  const [w, d] = dims(opts), look = opts.palette || opts.$look?.palette || {}, m = new Model(), N = m.node('spikes'), F = m.node('spikeFeet', [0, TIP, 0], N), L = layout(w, d);
  m.add(plate(w, d, L), M(0xffffff, { tex: sheet(look.body || BODY, look.warning || WARN), kind: 'gloss', reflect: 0.02, glow: 0.2 }));
  const steel = M(look.spikes || SPIKE, { kind: 'gloss', reflect: 0.05, glow: 0.2 });
  [N, F].forEach((node, foot) => { const s = spike(foot, L.f); for (const x of L.xs.at) for (const z of L.zs.at) m.add(s, steel, { in: node, p: [x, 0, z] }); });
  const g = m.done({ ao: 0 }); poseSpikes(g, opts.state === 'down' ? 0 : 1); return g;
}
export default {
  id: 'spikes', label: 'Spike Trap', family: 'Hazards', size: [2, 0.85, 2], build,
  // the game's timing: up in 0.08 s, down in 0.3 s, half a second of rattling before they strike
  animate(g, t, opts = {}) {
    const c = ((t % 4) + 4) % 4;
    if (opts.state === 'down') { const q = c % 2; poseSpikes(g, 0, q > 1.4 ? Math.sin((q - 1.4) / 0.6 * Math.PI) : 0, t); return; }
    if (c < 2) poseSpikes(g, c < 0.08 ? c / 0.08 : 1 + Math.exp(-(c - 0.08) * 9) * Math.sin((c - 0.08) * 32) * 0.15);
    else { const f = clamp((c - 2) / 0.3); poseSpikes(g, c > 3.93 ? -0.06 * clamp((c - 3.93) / 0.04) : 1 - f * f, c > 3.5 && c < 3.93 ? clamp((c - 3.5) / 0.12) : 0, t); }
  },
  variants: [{ label: 'Up', opts: {} }, { label: 'Down (safe for now)', opts: { state: 'down' } }, { label: 'Small 1 x 1 m', opts: { size: [1, 0.85, 1] } }, { label: 'Big 4 x 4 m', opts: { size: [4, 0.85, 4] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid plate, stand on it when the spikes are down' }, ...(opts.state === 'down' ? [] : [{ type: 'box', size: [w - 2 * HURT, 0.55, d - 2 * HURT], pos: [0, TOP, 0], sensor: true, hurts: true, note: 'spikes, only while they are up: everything above the plate but its outer edge' }])]; },
  // painted in by build itself, from opts.palette or opts.$look.palette, so none lists shades
  palette: [{ key: 'body', label: 'Plate', design: BODY }, { key: 'warning', label: 'Warning band', design: WARN }, { key: 'spikes', label: 'Spikes', design: SPIKE }],
  blurb: 'A floor trap: steel spikes shoot up out of a dark iron plate, and their sharp tips still show in the holes when they are down.',
  notes: 'A plain dark iron plate with a yellow and black warning band round its side. The four-sided spikes rattle for half a second, then strike, and the whole top of the plate hurts while they are up. A bigger trap gets more spikes, and the smallest one gets four slim ones.',
};
