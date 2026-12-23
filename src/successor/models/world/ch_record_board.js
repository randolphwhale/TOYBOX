// Record Board. One idea: a clockwork scoreboard. Your best time stands on big flip cards, with a place for a gold, a silver and a bronze
// rosette below it, each beside the time you need. A place stays an empty peg until you earn it. The back shows the clockwork.
//
// Nodes: `rosette0..2` (gold, silver, bronze), `winder` on top, `gear0..2` on the back. setTimes(group, { best, gold, silver, bronze }) redraws.
import { Model, TAU, rbox, lathe, extrude, ball, panel, gearPts, starPts, skinGrid, V3, smooth, circlePts, sstep } from '../worldkit.js';
import { enamel, brass, RASP, RASPD, CREAM, NAVY, NAVYD, tile, disc, hand, winder, screen, drawTime, fmt } from './_stopwatch.js';

const PW = 2.3, PH = 2.16, PY = 1.99, ROW = [2.13, 1.655, 1.18], RX = -0.8, PZ = 0.1; // picture size and centre; rosette rows
const METAL = [[0xffc91f, 0xe08a00], [0xe4ecfb, 0x8fa4d8], [0xf09048, 0xb8501c]];
const GEARS = [[0.66, 14, -0.42, 2.22, RASP], [0.44, 9, 0.455, 1.715, CREAM], [0.3525, 7, 0.637, 2.39, 0xffb52e]]; // radius, teeth, x, y, colour
const meshWith = (a, ra, b) => { const th = Math.atan2(b[3] - a[3], b[2] - a[2]), ph = a[1] * (th - ra) / TAU - 0.3; return th + Math.PI - TAU / b[1] * (0.8 - ph); }; // turn of gear b so its gap meets a tooth of a
const times = (o) => ({ best: o.best ?? null, t: [o.gold ?? 42.5, o.silver ?? 53, o.bronze ?? 70] });
const earned = (o) => { const { best, t } = times(o); return t.map((x) => best != null && best <= x); };

function face(opts) { const { best, t } = times(opts), got = earned(opts); return (g, w, h) => {
  const Y = (y) => (PY + PH / 2 - y) / PH * h, S = h / PH, X = (x) => w / 2 + x * S; g.fillStyle = '#2b3a86'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8205c'; g.fillRect(0, 0, w, Y(2.39)); drawTime(g, fmt(best), w / 2, Y(2.735), 0.42 * S, '#2b3a86', { maxW: w * 0.9, bold: 1.9, card: '#fff4da' });
  ROW.forEach((y, i) => { if (i % 2 === 0) { g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(0, Y(y + 0.2375), w, 0.475 * S); }
    drawTime(g, fmt(t[i]), X(0.33), Y(y), 0.32 * S, got[i] ? ['#ffd84a', '#eef3ff', '#ffab6a'][i] : '#aebbf2', { maxW: 1.45 * S, bold: 1.8 });
    if (got[i]) return; g.strokeStyle = '#7f90dc'; g.lineWidth = 0.035 * S; g.setLineDash([0.07 * S, 0.06 * S]); g.beginPath(); g.arc(X(RX), Y(y), 0.17 * S, 0, TAU); g.stroke(); g.setLineDash([]); });
}; }
// pleated paper rosette facing +Z
const pleats = (R, n = 12) => { const S = [[0.5, 0.02], [1, 0], [1, 0.045], [0.5, 0.085]]; return smooth(skinGrid(n * 2, S.length - 1, (u, v) => { const [q, z] = S[Math.round(v * (S.length - 1))], i = Math.round(u * n * 2), a = u * TAU, r = R * q * (q === 1 && i % 2 ? 0.88 : 1); return V3(Math.sin(a) * r, Math.cos(a) * r, z + (i % 2 ? 0 : 0.018)); }, {}), 0.93); };

const piece = {
  id: 'ch_record_board', label: 'Record Board', family: 'Racing', size: [3.3, 4.2, 0.8],
  build(opts = {}) {
    const m = new Model(), E = enamel(), B = brass(), LO = { seg: 1 };
    for (const s of [-1, 1]) { const at = { p: [s * 1.42, 0, 0] }; // turned posts on navy feet
      m.add(rbox(0.46, 0.2, 0.78, 0.08, LO), E, { p: [s * 1.38, 0, 0], tone: NAVY }); m.add(lathe([[0.2, 0.18], [0.2, 0.28, 0.04], [0.14, 0.34]], { seg: 14, steps: 1 }), B, at);
      m.add(lathe([[0.125, 0.3], [0.19, 0.62, 0.2], [0.15, 1.0, 0.1], [0.15, 3.0]], { seg: 14, steps: 2 }), E, { ...at, tone: CREAM }); m.add(lathe([[0.15, 2.92], [0.2, 2.96, 0.03], [0.2, 3.06, 0.03], [0.1, 3.12]], { seg: 14, steps: 1 }), B, at); m.add(ball(0.17, 12, 8, 1, 1.05, 1), E, { p: [s * 1.42, 3.24, 0], tone: RASP });
    }
    // carved frame: swept shoulders rising to a clock crest
    const hw = 1.33, W2 = PW / 2 - 0.02, y0 = PY - PH / 2 + 0.02, y1 = PY + PH / 2 - 0.02;
    m.add(extrude([[-hw, 0.76, 0.12], [-0.62, 0.76, 0.06], [-0.5, 0.7, 0.06], [0.5, 0.7, 0.06], [0.62, 0.76, 0.06], [hw, 0.76, 0.12], [hw, 3.13, 0.1], [0.95, 3.24, 0.2], [0.62, 3.5, 0.2], [-0.62, 3.5, 0.2], [-0.95, 3.24, 0.2], [-hw, 3.13, 0.1]], 0.36, { bevel: 0.06, steps: 3, bseg: 2, holes: [[[-W2, y0], [-W2, y1], [W2, y1], [W2, y0]].map((p) => [...p, 0.06])] }), E, { tone: CREAM });
    m.add(rbox(PW + 0.1, PH + 0.1, 0.16, 0.02, LO), E, { p: [0, PY - PH / 2 - 0.05, 0], tone: NAVYD });
    const scr = screen(256, 224, face(opts), 0.5); m.add(panel(PW, PH), scr.mat, { p: [0, PY, PZ - 0.012], ao: false });
    m.add(rbox(PW, 0.07, 0.1, 0.025, LO), B, { p: [0, 2.355, 0.07] }); // brass rail the flip cards stand on
    for (const f of [1, -1]) for (const s of [-1, 1]) { m.add(hand(0.56, 0.17, 0.05), E, { p: [s * 0.42, 3.27, f * 0.19], r: [0, f > 0 ? 0 : Math.PI, f * -s * (Math.PI / 2 + 0.42)], tone: RASP }); }
    // crest: a little stopwatch, same on both sides
    m.add(lathe([[0.36, -0.24], [0.42, -0.2, 0.05], [0.42, 0.2, 0.05], [0.36, 0.24]], { seg: 24, steps: 2 }).rotateX(Math.PI / 2), E, { p: [0, 3.4, 0], tone: RASP });
    for (const [f, ry] of [[1, 0], [-1, Math.PI]]) { const at = (x, y, z, r = 0) => ({ p: [x * f, 3.4 + y, f * z], r: [0, ry, r] }); m.add(disc(0.37, 0.22, 0.245, 20, 0), B, at(0, 0, 0)); m.add(disc(0.31, 0.22, 0.262, 18, 0), E, { ...at(0, 0, 0), tone: CREAM });
      for (let i = 0; i < 4; i++) m.add(tile(0.05, 0.09, 0.015, 0.01), E, { ...at(Math.sin(i * TAU / 4) * 0.23, Math.cos(i * TAU / 4) * 0.23, 0.26, -i * TAU / 4), tone: NAVY }); m.add(hand(0.24, 0.12, 0.04), E, { ...at(0, 0, 0.285, -0.75), tone: RASPD }); }
    m.add(lathe([[0.16, 3.78], [0.1, 3.86, 0.02], [0.1, 3.95]], { seg: 12, steps: 1 }), B); const wd = m.node('winder', [0, 3.92, 0]); m.add(winder(0.2, 0.19, 10), B, { in: wd }); m.add(lathe([[0.17, 0.18], [0.14, 0.25, 0.05], [0, 0.27]], { seg: 14, steps: 2 }), E, { in: wd, tone: RASP });
    // rosettes for the places you have earned
    earned(opts).forEach((ok, i) => { if (!ok) return; const n = m.node('rosette' + i, [RX, ROW[i], PZ]), [c, d] = METAL[i], o = (p, tone, r) => ({ in: n, p, tone, r, ao: false });
      for (const s of [-1, 1]) m.add(extrude([[-0.06, 0], [-0.075, -0.31], [0, -0.27], [0.075, -0.31], [0.06, 0]], 0.03, { bevel: 0.01, round: 0.005, steps: 1, bseg: 1 }), E, o([s * 0.05, 0, 0.03 + s * 0.005], RASP, [0, 0, s * 0.72]));
      m.add(pleats(0.225), E, o([0, 0, 0.05], c)); m.add(disc(0.13, 0.1, 0.15, 14, 0.02), E, o([0, 0, 0], CREAM)); m.add(extrude(starPts(0.105, 0.056), 0.03, { bevel: 0.01, round: 0.01, steps: 1, bseg: 1 }), E, o([0, 0, 0.16], d)); });
    // the back: navy panel with working gears, held by a cream bridge
    const G = GEARS; m.add(rbox(PW + 0.02, PH + 0.02, 0.04, 0.015, LO), E, { p: [0, PY - PH / 2 - 0.01, -0.09], tone: NAVY });
    G.forEach(([R, n, x, y, c], i) => { const g = m.node('gear' + i, [x, y, -0.145]); m.add(smooth(extrude(gearPts(R, n, 0.09), 0.07, { bevel: 0.02, round: 0, bseg: 1, holes: [0, 1, 2, 3].slice(0, i ? 3 : 4).map((k, _, a) => circlePts(R * 0.21, 6, Math.cos(k * TAU / a.length) * R * 0.48, Math.sin(k * TAU / a.length) * R * 0.48).reverse()) }), 0.9), E, { in: g, tone: c, ao: false }); m.add(disc(0.09, 0, 0.09, 10, 0.02), E, { in: g, r: [0, Math.PI, 0], tone: NAVYD, ao: false }); });
    m.add(rbox(2.2, 0.17, 0.07, 0.03, LO), E, { p: [0, 1.06, -0.15], tone: RASPD }); for (const x of [-0.95, 0, 0.95]) m.add(ball(0.055, 8, 5, 1, 1, 0.6), B, { p: [x, 1.145, -0.19] });
    const g = m.done(); g.userData.redraw = scr.redraw; piece.animate(g, 0, opts); return g;
  },
  setTimes(group, o) { group.userData.redraw?.(face(o)); },
  animate(group, t, opts = {}) {
    const N = (n) => group.getObjectByName(n), step = Math.floor(t * 2) + sstep(0, 0.22, (t * 2) % 1) , a = step * TAU / 28; // ticks twice a second
    if (N('gear0')) { const b = meshWith(GEARS[0], a, GEARS[1]); N('gear0').rotation.z = a; N('gear1').rotation.z = b; N('gear2').rotation.z = meshWith(GEARS[1], b, GEARS[2]); }
    const u = t % 3, hop = opts.fresh ? Math.max(0, Math.sin(Math.min(u, 0.9) / 0.9 * TAU * 1.5)) * (1 - Math.min(1, u / 0.9)) : 0; if (N('winder')) N('winder').position.y = 3.92 + hop * 0.12;
    for (let i = 0; i < 3; i++) { const r = N('rosette' + i); if (!r) continue; const v = u - i * 0.18; r.rotation.z = opts.fresh ? (v > 0 && v < 1.2 ? Math.sin(v * 16) * 0.28 * (1 - v / 1.2) : 0) : Math.sin(t * TAU / 3 + i) * 0.04; r.scale.setScalar(opts.fresh ? 1 + (v > 0 && v < 0.5 ? Math.sin(v / 0.5 * Math.PI) * 0.18 : 0) : 1); }
  },
  variants: [{ label: 'No time yet', opts: {} }, { label: 'Bronze earned', opts: { best: 61.8 } }, { label: 'Silver earned', opts: { best: 48.3 } }, { label: 'New record, all three', opts: { best: 39.6, fresh: true } }],
  hitbox: [...[-1, 1].flatMap((s) => [{ type: 'box', size: [0.46, 0.2, 0.78], pos: [s * 1.38, 0, 0], note: 'foot' }, { type: 'box', size: [0.4, 3.4, 0.4], pos: [s * 1.42, 0, 0], note: 'post' }]), { type: 'box', size: [2.66, 2.4, 0.4], pos: [0, 0.75, 0], note: 'board' }, { type: 'box', size: [1.1, 0.75, 0.46], pos: [0, 3.1, 0], note: 'clock crest' }],
  notes: 'A clockwork scoreboard. Your best time stands on big flip cards, and below it are three places with the gold, silver and bronze times to beat. A place is an empty peg until you earn its rosette. The back is finished too: a train of gears ticks round behind the board. Posts and board are solid.',
};
export default piece;
