// Extras for the camera, territory and map room zones (built with _zones.js):
//   frameLines()  dotted thread (or real rope) up the four corners and along the top, so that the pegs below and the brackets above read as ONE box
//   toyCam()      the plump lilac film camera of camera_mark.js, side view, as an emblem: lens to +X, about 0.95 m long, centred on the origin
import { THREE, M, TAU, clamp, tube, lathe, ball, extrude, circlePts, paint } from '../worldkit.js';
import { cookie, relief } from './_zones.js';

const INSET = 0.14, TH = 0.13; // where _zones.js puts its pegs, and how thick its brackets are
// One painted dash per tile: rounded ends, 60 % ink. Far away it melts into a faint even line instead of flickering.
const dashTex = () => paint('zonebox-dash', 16, 64, 0, (g, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-8, 12, w + 16, h - 24, 8); g.fill(); });

function strip(pts, r, pitch, seg = 6) { // thin tube with the dashes (or rope twist) laid out in whole repeats
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k]));
  const g = tube(pts, r, r, { seg, rings: Math.max(1, pts.length - 1), up: new THREE.Vector3(0.31, 0.2, 0.93), caps: false }), u = g.attributes.uv; let top = 0; for (let i = 0; i < u.count; i++) top = Math.max(top, u.getY(i));
  const n = Math.max(1, Math.round(len / pitch)); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i), u.getY(i) / top * n); return g;
}
// o: size, shape ('round' or box), color, r (half thickness, grows a little on big zones), pitch (metres per dash), rope: a texture-carrying material instead of dashes, unit = metres per tile of it
export function frameLines(m, { size: [w, h, d], shape, color = 0xffffff, r = clamp(0.02 + Math.min(w, d) * 0.004, 0.034, 0.06), pitch = clamp(r * 9, 0.34, 0.5), rope = null }) {
  const A = clamp(Math.min(w, d) * 0.19, 0.24, 0.6), AV = clamp(h * 0.2, 0.2, 0.6), round = shape === 'round', mat = rope || M(color, { kind: 'glow', tex: dashTex(), opacity: 0.92 });
  const at = (a, q) => [Math.sin(a) * (w / 2 - q), Math.cos(a) * (d / 2 - q)], cs = round ? [0, 1, 2, 3].map((i) => at((i - 0.5) / 4 * TAU, INSET)) : [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => [x * (w / 2 - INSET), z * (d / 2 - INSET)]);
  const o = { ao: false, shadow: false, shade: 1.1 }, y0 = TH + AV + 0.2, y1 = h - TH - 0.27, yt = h - TH / 2;
  cs.forEach(([x, z], i) => {
    if (y1 - y0 > 0.1) m.add(strip([[x, y0, z], [x, y1, z]], r, pitch), mat, o);
    const [X, Z] = cs[(i + 1) % 4]; let pts;
    if (round) { const a0 = (i - 0.5) / 4 * TAU, c = A / (Math.min(w, d) / 2); pts = Array.from({ length: 11 }, (_, k) => { const [px, pz] = at(a0 + c * 0.8 + (TAU / 4 - c * 1.6) * k / 10, INSET); return [px, yt, pz]; }); }
    else { const L = Math.hypot(X - x, Z - z), k = (A * 0.9) / L; if (k > 0.45) return; pts = [[x + (X - x) * k, yt, z + (Z - z) * k], [X - (X - x) * k, yt, Z - (Z - z) * k]]; }
    m.add(strip(pts, r, pitch), mat, o);
  });
}

export const LILAC = 0xb294ff, PLUM = 0x7a55e0, CREAM = 0xfff4d0, PINK = 0xff5f9a, GOLD = 0xffd648;
const BODY = [[-0.46, -0.31, 0.1], [0.13, -0.33, 0.1], [0.13, 0.09, 0.09], [-0.44, 0.11, 0.1]], REELS = [[-0.285, 0.25, 0.205], [0.075, 0.235, 0.165]];
// spin: true puts each reel in its own node (reel0, reel1) so that it can turn
export function toyCam(m, node, P, { spin = false } = {}) {
  const e = P.toy, add = (g, tone, o = {}) => m.add(g, e, { in: node, tone, shade: 1.12, ...o }), Q = Math.PI / 2;
  add(cookie(BODY, { grow: 0.06, depth: 0.15 }), CREAM); for (const [x, y, r] of REELS) add(cookie(circlePts(r, 12, x, y), { grow: 0.05, depth: 0.12, steps: 1 }), CREAM);
  add(relief(BODY, 0.4, { bevel: 0.07, bseg: 2, steps: 2 }), LILAC);
  add(relief([[-0.38, -0.22, 0.09], [0.04, -0.23, 0.09], [0.04, 0.0, 0.09], [-0.37, 0.02, 0.09]], 0.46, { bevel: 0.03 }), CREAM); // side plates
  add(relief(circlePts(0.075, 10, -0.255, -0.108), 0.53, { bevel: 0.025, steps: 1 }), PINK); add(relief([[-0.13, -0.15, 0.03], [0.0, -0.155, 0.03], [0.0, -0.062, 0.03], [-0.13, -0.062, 0.03]], 0.51, { bevel: 0.02, steps: 1 }), GOLD); // knob and window
  // reels: chunky plate with three round windows and the film showing through
  REELS.forEach(([x, y, r], i) => { const n = spin ? m.node('reel' + i, [x, y, 0], node) : node, p = spin ? [0, 0, 0] : [x, y, 0];
    const holes = [0, 1, 2].map((k) => circlePts(r * 0.27, 6, Math.cos(k / 3 * TAU + Q) * r * 0.55, Math.sin(k / 3 * TAU + Q) * r * 0.55).reverse());
    m.add(extrude(circlePts(r, 16), 0.27, { bevel: 0.03, bseg: 1, holes, steps: 1 }), e, { in: n, p, tone: 0xd9c8ff, shade: 1.14 }); m.add(relief(circlePts(r * 0.86, 10), 0.2, { bevel: 0, steps: 1 }), e, { in: n, p, tone: PLUM, shade: 1.1 }); m.add(relief(circlePts(r * 0.24, 6), 0.33, { bevel: 0.025, steps: 1 }), e, { in: n, p, tone: PINK, shade: 1.12 }); });
  // lens: collar, wide trumpet hood, deep blue glass with a spark
  const X = { r: [0, 0, -Q] }, cy = -0.11;
  add(lathe([[0.15, 0], [0.16, 0.03], [0.14, 0.1], [0, 0.1]], { seg: 16, steps: 1 }), GOLD, { p: [0.1, cy, 0], ...X });
  add(lathe([[0.11, 0], [0.13, 0.06, 0.05], [0.25, 0.25, 0.02], [0.262, 0.3, 0.02], [0.225, 0.3, 0.01], [0.17, 0.22, 0.01], [0, 0.2]], { seg: 16, steps: 1 }), PINK, { p: [0.18, cy, 0], ...X });
  add(ball(0.18, 12, 5, 0.4, 1, 1), 0x3a55c8, { p: [0.36, cy, 0], shade: 1.1 }); add(ball(0.05, 8, 5, 0.5, 1, 1), 0xffffff, { p: [0.425, cy + 0.075, 0.05], shade: 1.2 });
}
