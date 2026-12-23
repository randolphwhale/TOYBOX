// Signal Portal: a giant sealed letter standing on its edge. When its signal comes, the flag goes up, the four flaps fold open and light shines out.
// Nodes: 'flapT', 'flapB', 'flapL', 'flapR' (hinges at the inner edge of the frame), 'flag' (turns about x), 'light' (shown when open), 'stars' (turn about z).
// The game calls pose(group, t, k): k = 0 asleep .. 1 open.
import { THREE, M, TAU, clamp, mix, sstep, spread, rbox, ball, lathe, extrude, tube, heartPts, circlePts, rectPts } from '../worldkit.js';
import { Kit, CREAM, CREAM2, PLUM, PLUM2, PLUMLITE, MINT, MINT2, BRASS, SLEEPY, card, toy, light, stripes, veil, sheet, flatUp, star } from './_travel.js';

const SIZE = [4, 3, 2], F = 0.34, SILL = 0.36, DEP = 0.5, FT = 0.07;
const dims = (o = {}) => { const [w, h, d] = o.size || SIZE, W = w - 0.16, iw = W - 2 * F, ih = h - F - SILL; return { w, h, d, W, iw, ih, cy: SILL + ih / 2, up: ih * 0.56, side: Math.min(1.25, iw * 0.48), ramp: Math.acos(-(SILL - 0.07) / (ih * 0.52)) }; };
// envelope flap: base along x at y = 0, pointing up, sides bulging, a round tip
const flapPts = (base, len, tip) => [[-base / 2, 0, 0.02], [base / 2, 0, 0.02], [base / 2 - Math.min(0.12, base * 0.06), len * 0.3, 0.1], [tip, len * 0.93, 0.16], [0, len, 0.2], [-tip, len * 0.93, 0.16], [-base / 2 + Math.min(0.12, base * 0.06), len * 0.3, 0.1]];

export function pose(g, t, k = 0) {
  const N = (s) => g.getObjectByName(s), u = g.userData, e = (a, b) => { const x = sstep(a, b, k); return x + Math.sin(x * Math.PI) * 0.06 * x; }, br = Math.sin(t * TAU / 4) * 0.02;
  if (!N('flapT')) return;
  N('flapT').rotation.x = Math.PI - e(0.25, 0.75) * 3.26 - br * 0.6 * (1 - k); N('flapB').rotation.x = e(0.35, 0.85) * u.ramp ;
  N('flapL').rotation.y = -e(0.45, 1) * 2.0 - (k > 0.9 ? br : 0); N('flapR').rotation.y = e(0.45, 1) * 2.0 + (k > 0.9 ? br : 0);
  N('flag').rotation.x = mix(Math.PI / 2, 0, e(0, 0.3)); const l = N('light'); if (l) l.visible = k > 0.3;
  if (N('awake')) N('awake').visible = k > 0.3;
  const s = N('stars'); if (s) { s.visible = k > 0.3; s.rotation.z = -t * TAU / 16; const q = sstep(0.3, 1, k) * (1 + Math.sin(t * TAU / 2) * 0.03); s.scale.setScalar(Math.max(0.01, q)); }
}
const cycle = (t) => { const c = t % 8; return c < 1.5 ? 0 : c < 2.7 ? (c - 1.5) / 1.2 : c < 6.6 ? 1 : 1 - (c - 6.6) / 1.4; };
const want = (o, t) => (o.state === 'open' ? 1 : o.state === 'asleep' ? 0 : cycle(t));

export default {
  id: 'gateway_signal', label: 'Signal Portal', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const D = dims(opts), { w, h, d, W, iw, ih, cy, up, side } = D, m = new Kit(), P = card(), T = toy();
    // frame: airmail stripes between two cream rims
    const air = M(0xffffff, { tex: stripes([0xfff1d0, 0xc0369c, 0xfff1d0, 0x4fdcae], 1.1), kind: 'gloss', reflect: 0.03, glow: 0.05 });
    const box = (x, y0, y1, r) => [[-x, y0, r], [x, y0, r], [x, y1, r], [-x, y1, r]], X = W / 2, y0 = 0.08;
    m.add(extrude(box(X, y0, h, 0.3), DEP, { bevel: 0.07, round: 0.3, steps: 5, holes: [box(iw / 2, SILL, h - F, 0.12)] }), air);
    for (const s of [-1, 1]) m.add(extrude(box(iw / 2 + 0.1, SILL - 0.1, h - F + 0.1, 0.18), 0.1, { bevel: 0.03, bseg: 1, holes: [box(iw / 2 - 0.02, SILL - 0.02 + 0.0, h - F + 0.02, 0.1)] }), T, { p: [0, 0, s * (DEP / 2)], tone: CREAM });
    // feet
    for (const s of [-1, 1]) m.add(rbox(0.62, 0.22, Math.min(1.1, d * 0.6), 0.08), T, { p: [s * (X - 0.42), 0, 0], tone: PLUM });
    // flaps: cream outside, mint lining, a plum edge
    const z = DEP / 2 + 0.02, mk = (name, p, base, len, tip, lay) => { const n = m.node(name, p, m.root), o = { in: n, ao: false }; return { n, add: (g, mat, tone, q = {}) => m.add(g, mat, { ...o, ...q, tone }), base, len, tip, lay }; };
    const flap = (f, turn, tone) => { const out = flapPts(f.base, f.len, f.tip), inn = flapPts(f.base - 0.26, f.len - 0.13, f.tip * 0.86);
      const a = extrude(out, FT, { bevel: 0.022, bseg: 1, steps: 3 }); a.translate(0, 0, f.lay); f.add(a.rotateZ(turn), P, tone); for (const s of [-1, 1]) { const b = extrude(inn, 0.03, { bevel: 0.01, bseg: 1, steps: 2 }); b.translate(0, 0.05, f.lay + s * FT / 2); f.add(b.rotateZ(turn), P, s > 0 ? CREAM : MINT); } };
    flap(mk('flapL', [-iw / 2 + 0.02, cy, z], ih - 0.06, side, 0.12, -0.02), -Math.PI / 2, CREAM2); flap(mk('flapR', [iw / 2 - 0.02, cy, z], ih - 0.06, side, 0.12, -0.02), Math.PI / 2, CREAM2);
    const fb = mk('flapB', [0, SILL + 0.02, z + 0.07], iw - 0.06, ih * 0.52, Math.max(0.16, iw / 2 - 0.95), 0); flap(fb, 0, CREAM2);
    // the top flap is built pointing up (open) and turned over to shut, so its lining faces the front when open
    const ft = mk('flapT', [0, h - F - 0.02, z + 0.15], iw - 0.06, up, Math.max(0.12, iw / 2 - 1.0), 0); flap(ft, 0, CREAM2);
    // ledges the two big flaps are hinged on
    m.add(rbox(iw, 0.09, 0.2, 0.035, { seg: 1 }), T, { p: [0, h - F - 0.05, z + 0.05], tone: CREAM }); m.add(rbox(iw, 0.09, 0.14, 0.035, { seg: 1 }), T, { p: [0, SILL - 0.04, z + 0.02], tone: CREAM });
    // wax seal with a sleeping face
    const wax = extrude(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU, r = 0.3 + [0.02, -0.01, 0.03, 0, 0.015][i % 5]; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }), 0.12, { bevel: 0.045, bseg: 2, round: 0 }), sy = up - 0.16;
    ft.add(wax, T, PLUM, { p: [0, sy, -0.045] });
    for (const s of [-1, 1]) ft.add(tube([[s * 0.17, 0, 0], [s * 0.115, 0.035, 0], [s * 0.06, 0, 0]], 0.018, 0.018, { seg: 5, rings: 6 }), T, CREAM, { p: [0, sy, -0.115] });
    ft.add(ball(0.03, 7, 5, 1, 0.8, 0.6), T, CREAM, { p: [0, sy - 0.07, -0.115] });
    // the other side of the seal is awake: shown when the flap stands up
    { const aw = m.node('awake', [0, sy, 0.02], ft.n), A = (g, tone, q) => m.add(g, T, { in: aw, ao: false, tone, ...q }); A(wax, PLUM, { p: [0, 0, 0.02] });
      for (const s of [-1, 1]) A(ball(0.045, 8, 6, 0.8, 1.3, 0.5), CREAM, { p: [s * 0.11, 0.045, 0.085] }); A(tube([[-0.09, -0.06, 0], [0, -0.115, 0], [0.09, -0.06, 0]], 0.02, 0.02, { seg: 5, rings: 6 }), CREAM, { p: [0, 0, 0.085] }); }
    // light in the opening
    const li = m.node('light'); m.add(sheet(rectPts(iw, ih, 0, cy).map((p) => p), iw, ih, SILL), M(0xffffff, { tex: veil(), kind: 'glow', opacity: 0.8, side: THREE.DoubleSide }), { in: li, ao: false, shadow: false });
    const st = m.node('stars', [0, cy, 0]), sr = Math.min(iw, ih) * 0.36; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, r = i % 2 ? sr : sr * 0.62; m.add(star(i % 2 ? 0.17 : 0.12, 0.08), light(), { in: st, p: [Math.cos(a) * r, Math.sin(a) * r, 0], r: [0, 0, a], tone: i % 2 ? 0xffe27a : 0xffffff, ao: false }); }
    // postage stamp, a little crooked
    { const sw = 0.155, sh = 0.2, o = [], edge = (ax, ay, bx, by, k) => { for (let i = 0; i < k; i++) for (const [q, e] of [[0.12, 0], [0.5, 0.035], [0.88, 0]]) { const u = (i + q) / k, l = Math.hypot(bx - ax, by - ay); o.push([mix(ax, bx, u) - (by - ay) / l * e, mix(ay, by, u) + (bx - ax) / l * e, 0]); } };
      edge(-sw, -sh, sw, -sh, 3); edge(sw, -sh, sw, sh, 4); edge(sw, sh, -sw, sh, 3); edge(-sw, sh, -sw, -sh, 4);
      const at = [X - 0.2, h - 0.25, DEP / 2 + 0.03], r = [0, 0, -0.14]; m.add(extrude(o, 0.07, { bevel: 0.015, bseg: 1, round: 0 }), P, { p: at, r, tone: CREAM }); m.add(rbox(0.23, 0.32, 0.05, 0.02, { seg: 1 }).translate(0, -0.16, 0), T, { p: [at[0], at[1], at[2] + 0.025], r, tone: MINT2 }); m.add(extrude(heartPts(0.19, 14), 0.05, { bevel: 0.015, bseg: 1, round: 0 }), T, { p: [at[0], at[1], at[2] + 0.06], r, tone: PLUM }); }
    // letterbox flag on the side
    const fl = m.node('flag', [X + 0.03, 1.2 * Math.min(1, h / 3), 0]); m.add(ball(0.1, 10, 7, 0.7, 1, 1), T, { in: fl, tone: BRASS }); m.add(rbox(0.06, 1.1, 0.09, 0.025, { seg: 1 }), T, { in: fl, p: [0.02, 0, 0], tone: BRASS });
    m.add(extrude([[0, 0], [0.5, 0], [0.38, 0.17], [0.5, 0.34], [0, 0.34]], 0.07, { bevel: 0.02, bseg: 1, round: 0.03, steps: 1 }).rotateY(-Math.PI / 2), T, { in: fl, p: [0.02, 0.76, 0], tone: PLUM });
    const g = m.done({ ao: 0.45 }); g.userData.ramp = D.ramp; pose(g, 0, want(opts, 0)); return g;
  },
  pose,
  animate(g, t, opts = {}) { pose(g, t, want(opts, t)); },
  variants: [{ label: 'Open (the signal is on)', opts: { state: 'open' } }, { label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Small, open', opts: { size: [2.4, 2.4, 1.4], state: 'open' } }, { label: 'Wide, open', opts: { size: [7, 3.4, 2], state: 'open' } }],
  hitbox: (opts = {}) => { const { W, h, iw, ih, ramp } = dims(opts), open = opts.state === 'open'; return [...[-1, 1].map((s) => ({ type: 'box', size: [F, h, 0.6], pos: [s * (W / 2 - F / 2), 0, 0], note: 'side of the frame' })), { type: 'box', size: [W, F, 0.6], pos: [0, h - F, 0], note: 'top, stand on it' }, { type: 'box', size: [W, SILL, 0.6], pos: [0, 0, 0], note: 'sill' },
    ...(open ? [{ type: 'box', size: [iw, ih, 0.5], pos: [0, SILL, 0], sensor: true, note: 'the way through' }, { type: 'box', size: [iw * 0.72, 0.08, ih * 0.52], pos: [0, SILL + Math.cos(ramp) * ih * 0.26 - 0.06, DEP / 2 + 0.09 + Math.sin(ramp) * ih * 0.26], rot: [ramp - Math.PI / 2, 0, 0], note: 'ramp' }] : [{ type: 'box', size: [iw, ih, 0.24], pos: [0, SILL, DEP / 2 + 0.02], note: 'shut flaps' }])]; },
  notes: 'A giant airmail letter that stands on its edge and sleeps behind a wax seal. When its signal comes on, the flag at the side goes up, the four flaps fold open, the lower one becoming a ramp, and light and stars shine out. The frame is solid; the opening is shut while it sleeps and free when it is open. Bigger letters get more stripes and wider flaps, never stretched ones.',
};
