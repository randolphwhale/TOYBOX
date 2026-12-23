// Split Gate. One idea: a light arch made from one long clock spring, with a lamp that flips like a coin: a green hare when you are
// ahead of your best time, a red snail when you are behind. The plate below shows by how much.
//
// Nodes: `lamp` = the disc (spins on y); in it `face_idle`, `face_ahead`, `face_behind` (show one; swap while the disc is edge on).
// setState(group, 'idle'|'ahead'|'behind', delta) sets the lamp and the plate. Same on both sides.
import { Model, TAU, lathe, ball, tube, extrude, circlePts, panel, rbox, clamp, sstep } from '../worldkit.js';
import { enamel, brass, own, RASP, CREAM, NAVY, NAVYD, GREEN, RED, sweep, tile, both, hand, disc, floorLine, flat, screen, drawTime, fmtDelta } from './_stopwatch.js';

const COIL = 4.06, CR = 0.48, RY = COIL + CR, LY = 5.6, LR = 0.68;
const halfOf = (o) => clamp(o.width ?? 6, 2, 24) / 2;
const STATE = { idle: ['', '#fff0d2'], ahead: [-1.2, '#8dffa0'], behind: [0.8, '#ff9aa6'] };

function plate(state, delta) { const v = delta ?? STATE[state][0]; return (g, w, h) => { g.fillStyle = '#2b3a86'; g.fillRect(0, 0, w, h); drawTime(g, state === 'idle' ? '-:--.-' : fmtDelta(v), w / 2, h / 2, h * 0.74, STATE[state][1], { maxW: w * 0.9, bold: 1.9 }); }; }
function setState(group, state = 'idle', delta) { for (const k of Object.keys(STATE)) { const n = group.getObjectByName('face_' + k); if (n) n.visible = k === state; } group.userData.redraw?.(plate(state, delta)); }

// the spring: a coil on each post, joined by a gently bowed strip
function springPath(H) {
  const turns = 1.6, N = 24, side = []; for (let i = 0; i <= N; i++) { const t = i / N, a = Math.PI / 2 + (1 - t) * turns * TAU, r = 0.09 + (CR - 0.09) * t; side.push([Math.cos(a) * r, Math.sin(a) * r]); } // unwinds clockwise, ending on top
  const L = side.map(([x, y]) => [-H + x, COIL + y]), mid = []; for (let i = 1; i < 12; i++) { const x = -H + i / 12 * 2 * H; mid.push([x, RY + 0.12 * (1 - (x / H) ** 2)]); }
  return [...L, ...mid, ...L.slice().reverse().map(([x, y]) => [-x, y])];
}
const STRIP = [[0.065, 0.19], [0.03, 0.23], [-0.03, 0.23], [-0.065, 0.19], [-0.065, -0.19], [-0.03, -0.23], [0.03, -0.23], [0.065, -0.19]];

function hare(m, E, o) { // head with two long ears
  const at = (x, y, z, r) => ({ ...o, p: [x, y, z], r: [0, 0, r], tone: CREAM, ao: false }), el = (a, b) => circlePts(a, 14, 0, 0, b);
  m.add(extrude(el(0.075, 0.175), 0.05, { bevel: 0.02, round: 0, steps: 1, bseg: 1 }), E, at(-0.1, 0.17, 0.02, 0.18)); m.add(extrude(el(0.075, 0.175), 0.05, { bevel: 0.02, round: 0, steps: 1, bseg: 1 }), E, at(0.115, 0.15, 0.022, -0.42));
  m.add(extrude(el(0.21, 0.17), 0.07, { bevel: 0.025, round: 0, steps: 1, bseg: 1 }), E, at(0, -0.13, 0.03, 0));
  for (const s of [-1, 1]) m.add(ball(0.034, 8, 5, 1, 1.3, 0.5), E, { ...at(s * 0.085, -0.1, 0.066, 0), tone: NAVYD }); m.add(ball(0.03, 8, 5, 1.3, 0.9, 0.7), E, { ...at(0, -0.175, 0.066, 0), tone: RASP });
}
function snail(m, E, o) { // big coiled shell, a foot and a drowsy head
  const at = (x, y, z, r = 0) => ({ ...o, p: [x, y, z], r: [0, 0, r], tone: CREAM, ao: false });
  m.add(extrude([[-0.32, -0.29, 0.03], [0.33, -0.29, 0.08], [0.37, 0.07, 0.08], [0.22, 0.07, 0.07], [0.19, -0.15, 0.08], [-0.2, -0.2, 0.05]], 0.05, { bevel: 0.02, steps: 2, bseg: 1 }), E, at(0, 0, 0.022));
  m.add(extrude(circlePts(0.225, 18), 0.09, { bevel: 0.03, round: 0, steps: 1, bseg: 1 }), E, at(-0.06, 0.01, 0.03));
  m.add(tube(Array.from({ length: 14 }, (_, i) => { const a = 0.6 + i * 0.72, r = 0.15 * (1 - i / 15); return [Math.cos(a) * r, Math.sin(a) * r, 0]; }), 0.024, 0.02, { seg: 4, rings: 16 }), E, { ...at(-0.06, 0.01, 0.078), tone: RED });
  for (const [x, r] of [[0.25, 0.15], [0.34, -0.3]]) { m.add(tube([[0, 0, 0], [0, 0.13, 0]], 0.018, 0.018, { seg: 5, rings: 1 }), E, at(x, 0.05, 0.03, r)); m.add(ball(0.04, 7, 5), E, { ...at(x - Math.sin(r) * 0.14, 0.19, 0.035), tone: NAVYD }); }
}

export default {
  id: 'ch_split_gate', label: 'Split Gate', family: 'Racing', size: [7, 6.6, 0.8],
  build(opts = {}) {
    const m = new Model(), E = enamel(), B = brass(), H = halfOf(opts), k = Math.min(1, H / 1.6);
    for (const s of [-1, 1]) { const at = { p: [s * H, 0, 0] };
      m.add(lathe([[0.4, 0], [0.42, 0.16, 0.06], [0.3, 0.3, 0.06], [0.24, 0.32]], { seg: 18, steps: 1 }), E, { ...at, tone: NAVY });
      m.add(lathe([[0.25, 0.3], [0.27, 0.42, 0.05], [0.18, 0.5]], { seg: 14, steps: 1 }), B, at);
      m.add(lathe([[0.19, 0.46], [0.27, 1.0, 0.4], [0.18, 3.3]], { seg: 16, steps: 5 }), E, { ...at, tone: CREAM });
      for (const [y, r] of [[1.5, 0.252], [1.74, 0.244]]) m.add(lathe([[r - 0.02, y], [r + 0.02, y + 0.02], [r + 0.02, y + 0.1], [r - 0.02, y + 0.12]], { seg: 14, fillet: 0 }), E, { ...at, tone: RASP });
      m.add(lathe([[0.18, 3.24], [0.3, 3.36, 0.06], [0.3, 3.46, 0.04], [0.12, 3.58], [0.1, 3.62]], { seg: 14, steps: 1 }), E, { ...at, tone: NAVY });
      m.add(ball(0.13, 10, 6, 1, 1, 1.9), E, { p: [s * H, COIL, 0], tone: RASP }); // the pin the coil is wound on
    }
    m.add(sweep(springPath(H), STRIP, { cos: 0.75 }), B);
    // jingle bells along the strip, more of them on a wide gate
    const room = H - 0.55 - 1.15 * k, nb = Math.max(0, Math.round(room / 0.9)); for (let i = 0; i < nb; i++) for (const s of [-1, 1]) { const x = s * (1.15 * k + (i + 0.5) / nb * room), y = RY + 0.12 * (1 - (x / H) ** 2); m.add(lathe([[0, -0.41], [0.15, -0.41, 0], [0.19, -0.44], [0.2, -0.38, 0.03], [0.13, -0.24, 0.08], [0.1, -0.1, 0.06], [0, -0.06]], { seg: 12, steps: 1 }), E, { p: [x, y, 0], tone: RASP }); m.add(ball(0.065, 7, 5), B, { p: [x, y - 0.44, 0] }); }
    // the plate with the split time
    const py = RY - 0.34, scr = screen(256, 72, plate('idle'), 0.55); for (const s of [-1, 1]) m.add(rbox(0.1, 0.2, 0.14, 0.03, { seg: 1 }), B, { p: [s * 0.6 * k, RY - 0.02, 0] });
    m.add(rbox(1.9 * k, 0.62 * k, 0.24, 0.09), E, { tone: NAVY, p: [0, py - 0.31 * k, 0] }); both((f, ry) => m.add(panel(1.72 * k, 0.5 * k), scr.mat, { p: [0, py, f * 0.123], r: [0, ry, 0], ao: false }));
    // lamp: a disc on a pin in a brass hoop
    m.add(lathe([[0.3, RY + 0.12], [0.26, RY + 0.24, 0.04], [0.11, RY + 0.28, 0.03], [0.09, LY - LR - 0.12]], { seg: 14, steps: 2 }), E, { tone: NAVY });
    m.add(tube(Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * TAU) * (LR + 0.13), Math.sin(i / 16 * TAU) * (LR + 0.13), 0]), 0.065, 0.065, { closed: true, seg: 6, rings: 26 }), B, { p: [0, LY, 0] });
    m.add(ball(0.11, 10, 6), E, { p: [0, LY + LR + 0.21, 0], tone: RASP });
    const lamp = m.node('lamp', [0, LY, 0]);
    m.add(lathe([[LR - 0.1, -0.1], [LR, -0.08, 0.04], [LR, 0.08, 0.04], [LR - 0.1, 0.1]], { seg: 26, steps: 2 }).rotateX(Math.PI / 2), E, { in: lamp, tone: CREAM, ao: false });
    for (const y of [-1, 1]) m.add(tube([[0, LR - 0.03, 0], [0, LR + 0.12, 0]], 0.04, 0.04, { seg: 6, rings: 1 }), E, { in: lamp, s: [1, y, 1], tone: CREAM, ao: false });
    const draw = { idle: (o) => { for (let i = 0; i < 4; i++) m.add(tile(0.07, 0.13, 0.02, 0.01), E, { ...o, tone: NAVYD, p: [Math.sin(i * TAU / 4) * 0.34, Math.cos(i * TAU / 4) * 0.34, 0], r: [0, 0, i * TAU / 4], ao: false }); m.add(hand(0.36, 0.14, 0.05), E, { ...o, tone: RASP, p: [0, 0, 0.03], r: [0, 0, -0.7], ao: false }); m.add(hand(0.27, 0.14, 0.05), E, { ...o, tone: NAVYD, p: [0, 0, 0.022], r: [0, 0, 1.1], ao: false }); m.add(disc(0.055, 0, 0.075, 10, 0.02), E, { ...o, tone: NAVYD, p: [0, 0, 0], ao: false }); }, ahead: (o) => hare(m, E, o), behind: (o) => snail(m, E, o) };
    for (const [st, c] of [['idle', 0xffe9bd], ['ahead', GREEN], ['behind', RED]]) { const n = m.node('face_' + st, [0, 0, 0], lamp), mat = own(c); mat.emissiveIntensity = st === 'idle' ? 0.12 : 0.5;
      both((f, ry) => { const dome = m.node(st + f, [0, 0, f * 0.13], n, [0, ry, 0]); m.add(lathe([[LR - 0.06, 0.06], [LR - 0.09, 0.125, 0.03], [0, 0.135]], { seg: 20, steps: 1 }).rotateX(Math.PI / 2), mat, { in: n, r: [0, ry, 0], ao: false }); dome.scale.set(1.45, 1.45, 1.2); draw[st]({ in: dome }); }); }
    floorLine(m, H * 2 - 0.8, 0.5, 0.62, (x, y, p) => m.add(flat([[-p * 0.3, -0.13], [p * 0.3, -0.13], [p * 0.3, 0.13], [-p * 0.3, 0.13]]), E, { p: [x, y, 0], r: [-Math.PI / 2, 0, 0], tone: NAVY }));
    const g = m.done(); g.userData.redraw = scr.redraw; setState(g, opts.state === 'passing' ? 'idle' : opts.state, opts.delta); return g;
  },
  setState,
  animate(group, t, opts = {}) {
    const L = group.getObjectByName('lamp'); if (!L) return; const st = opts.state || 'idle';
    if (st === 'passing') { // idle, flips to the hare, back, then the snail
      const u = t % 8, half = u % 4, to = u < 4 ? 'ahead' : 'behind', flip = sstep(0.6, 1.5, half) * 2.5 - sstep(3.4, 3.9, half) * 0.5, now = half > 1.05 && half < 3.65 ? to : 'idle';
      L.rotation.y = flip * TAU; if (group.userData.now !== now) { group.userData.now = now; setState(group, now); } return;
    }
    L.rotation.y = Math.sin(t * TAU / 3) * 0.14; L.rotation.z = 0;
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Ahead of your best', opts: { state: 'ahead', delta: -1.2 } }, { label: 'Behind your best', opts: { state: 'behind', delta: 0.8 } }, { label: 'Flipping', opts: { state: 'passing' } }, { label: 'Wide, 10 m', opts: { width: 10 } }],
  hitbox: (opts = {}) => { const H = halfOf(opts), k = Math.min(1, H / 1.6); return [...[-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.42, 0.3], pos: [s * H, 0, 0], note: 'foot' }, { type: 'box', size: [0.54, 3.62, 0.54], pos: [s * H, 0, 0], note: 'post' }, { type: 'box', size: [1, 1, 0.46], pos: [s * H, COIL - 0.5, 0], note: 'coil' }]), { type: 'box', size: [2 * H - 0.7, 0.2, 0.42], pos: [0, RY - 0.05, 0], note: 'strip' }, { type: 'box', size: [1.9 * k, 0.62 * k, 0.26], pos: [0, RY - 0.34 - 0.31 * k, 0], note: 'time plate' }, { type: 'box', size: [1.4, 1.85, 0.3], pos: [0, RY + 0.1, 0], note: 'lamp' }]; },
  notes: 'A light arch bent from one long clock spring that coils up on both posts. Run through and the lamp flips like a coin: a green hare if you are ahead of your best time, a red snail if you are behind, with the difference in big numbers below. The posts, coils and lamp are solid, and both sides show the same thing.',
};
