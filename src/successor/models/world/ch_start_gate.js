// Course Start. One idea: the gate is a giant stopwatch. Run under it and the big button on top goes down, and the clock runs.
//
// Nodes: `crown` = the button (y drops by PRESS), `spring` under it, `hand` / `hand_b` = the pointer on each side, `lamp0..2` = the three
// parts of the light ring (3, 2, 1, then all green). The game can call pose(group, { press 0..1, lamps 0..4, hand: turns }).
import { Model, TAU, rbox, lathe, extrude, clamp, sstep } from '../worldkit.js';
import { enamel, brass, own, lampSet, RASP, RASPD, CREAM, NAVY, NAVYD, GREEN, RED, OFF, sec, sweep, walk, archPath, tile, both, winder, spring, hand, arcPts, disc, floorLine, flat, archBoxes } from './_stopwatch.js';

const TOP = 4.5, CORNER = 2.1, CY = 4.95, R = 1, CROWN = CY + R + 0.5, PRESS = 0.27, SPRING = 0.36;
const GOLDT = 0xffc648;
const halfOf = (o) => clamp(o.width ?? 6, 2, 24) / 2;

function pose(group, { press = 0, lamps = 0, hand: turns = 0 } = {}) {
  const N = (n) => group.getObjectByName(n); if (!N('crown')) return;
  N('crown').position.y = CROWN - press * PRESS; N('spring').scale.y = (SPRING - press * PRESS) / SPRING;
  N('hand').rotation.z = -turns * TAU; N('hand_b').rotation.z = -turns * TAU;
  for (let i = 0; i < 3; i++) { const go = lamps === 4, on = go || i < lamps; lampSet(N('lamp' + i), go ? GREEN : on ? RED : OFF, on ? 0.75 : 0.12); }
}

const piece = {
  id: 'ch_start_gate', label: 'Course Start', family: 'Racing', size: [6.8, 6.8, 0.9],
  build(opts = {}) {
    const m = new Model(), E = enamel(), B = brass(), H = halfOf(opts), path = archPath(H, 0.42, TOP, CORNER, 9);
    // the arch: raspberry case with a cream dial band that carries minute marks
    m.add(sweep(path, sec(0.28, 0.28, 0.1)), E, { tone: RASP }); m.add(sweep(path, sec(0.165, 0.315, 0.03), { caps: false }), E, { tone: CREAM });
    const w = walk(path), n = Math.round((w.length - 0.9) / 0.52 / 2) * 2; // even, so a long mark never hides behind the clock
    for (let i = 0; i <= n; i++) { const s = 0.45 + i / n * (w.length - 0.9), [x, y, a] = w.at(s); if (Math.abs(x) < 1.05) continue; const big = (i - n / 2) % 2 === 0; both((f, ry) => m.add(tile(big ? 0.15 : 0.13, big ? 0.25 : 0.13, 0.03, 0.015), E, { tone: big ? RASPD : NAVY, p: [x, y, f * 0.313], r: [0, ry, f * a], order: 'YXZ' })); }
    for (const s of [-1, 1]) { // feet: navy weights with a brass collar
      m.add(rbox(0.8, 0.3, 0.9, 0.1, { seg: 1 }), E, { tone: NAVY, p: [s * H, 0, 0] }); m.add(rbox(0.68, 0.2, 0.76, 0.07, { seg: 1 }), B, { p: [s * H, 0.27, 0] });
    }
    // the stopwatch
    m.add(lathe([[0.5, -0.3], [R - 0.12, -0.3], [R, -0.24, 0.12], [R, 0.24, 0.12], [R - 0.12, 0.3], [0.5, 0.3]], { seg: 28, fillet: 0.05, steps: 2 }), E, { tone: RASP, p: [0, CY, 0], r: [Math.PI / 2, 0, 0] });
    const bez = lathe([[0.97, 0.26], [0.95, 0.44, 0.07], [0.83, 0.44, 0.05], [0.81, 0.28]], { seg: 26, steps: 1 }).rotateX(Math.PI / 2);
    const lamps = [0, 1, 2].map((i) => [m.node('lamp' + i, [0, CY, 0]), own(OFF)]), gap = 0.07;
    both((f, ry) => {
      const at = { p: [0, CY, 0], r: [0, ry, 0] };
      m.add(bez, B, at); m.add(disc(0.84, 0.29, 0.31, 20, 0), E, { ...at, tone: NAVYD }); m.add(disc(0.56, 0.3, 0.37, 24), E, { ...at, tone: CREAM });
      for (const k of [0, 1, 2, 3]) m.add(tile(0.085, 0.14, 0.02, 0.01), E, { tone: NAVY, p: [Math.sin(k * TAU / 4) * 0.45 * f, CY + Math.cos(k * TAU / 4) * 0.45, f * 0.37], r: [0, ry, k % 2 ? Math.PI / 2 : 0] });
      lamps.forEach(([node, mat], i) => m.add(extrude(arcPts(0.6, 0.81, i * TAU / 3 + gap, (i + 1) * TAU / 3 - gap, 7), 0.12, { bevel: 0.03, round: 0, bseg: 1, steps: 1 }), mat, { in: node, p: [0, 0, f * 0.345], r: [0, ry, 0], ao: false }));
      const pivot = m.node('pivot' + f, [0, CY, 0], null, [0, ry, 0]), h = m.node(f > 0 ? 'hand' : 'hand_b', [0, 0, 0.42], pivot);
      m.add(hand(0.5, 0.29, 0.06), E, { in: h, tone: RASP, ao: false }); m.add(disc(0.09, 0, 0.06, 10, 0.02), E, { in: h, tone: GOLDT, ao: false });
    });
    // two small push buttons on the shoulders, one big one on top
    for (const s of [-1, 1]) { const a = s * 0.78, at = (d) => ({ p: [Math.sin(a) * d, CY + Math.cos(a) * d, 0], r: [0, 0, -a] }); m.add(lathe([[0.11, -0.05], [0.11, 0.2]], { seg: 12 }), B, at(R)); m.add(lathe([[0, 0], [0.19, 0, 0.03], [0.19, 0.17, 0.05], [0, 0.17]], { seg: 14, steps: 2 }), E, { ...at(R + 0.13), tone: NAVY }); }
    const y = CY + R; m.add(lathe([[0.4, -0.14], [0.36, 0.04, 0.04], [0.3, 0.1, 0.03], [0.14, 0.1], [0.14, 0.42, 0.03], [0, 0.42]], { seg: 20, steps: 2 }), B, { p: [0, y, 0] });
    m.add(spring(0.23, SPRING, 3, 0.04), E, { in: m.node('spring', [0, y + 0.1, 0]), tone: CREAM });
    const crown = m.node('crown', [0, CROWN, 0]); m.add(winder(0.47, 0.36, 16), B, { in: crown, p: [0, -0.06, 0] });
    m.add(lathe([[0.4, 0.26], [0.4, 0.34, 0.05], [0.24, 0.42, 0.14], [0, 0.44]], { seg: 20, steps: 2 }), E, { in: crown, tone: RASP });
    floorLine(m, H * 2 - 0.8, 0.66, 0.5, (x, y, p) => m.add(flat([[-p * 0.42, 0.24], [0, -0.24], [p * 0.42, 0.24]]), E, { p: [x, y, 0], r: [-Math.PI / 2, 0, 0], tone: RASP }));
    const g = m.done(); piece.animate(g, 0, opts); return g;
  },
  pose,
  animate(group, t, opts = {}) {
    if (opts.state === 'countdown') { const u = t % 5.5, go = u >= 3, k = u - 3; pose(group, { lamps: go ? 4 : Math.floor(u) + 1, press: go ? sstep(0, 0.09, k) * (1 - sstep(1.6, 2, k)) : 0, hand: go ? k * 0.4 * (1 - sstep(2.2, 2.5, k)) : 0 }); return; }
    if (opts.state === 'go') { pose(group, { lamps: 4, press: 1, hand: t / 4 }); return; }
    pose(group, { press: Math.max(0, Math.sin(t * TAU / 2.4)) ** 6 * 0.16 }); // waiting: the button bobs now and then, asking to be pressed
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: '3, 2, 1, go', opts: { state: 'countdown' } }, { label: 'Clock running', opts: { state: 'go' } }, { label: 'Wide, 10 m', opts: { width: 10 } }, { label: 'Narrow, 3 m', opts: { width: 3, state: 'go' } }],
  hitbox: (opts = {}) => archBoxes(halfOf(opts), TOP, CORNER, 0.56, 0.62).concat([{ type: 'box', size: [1.75, 1.95, 0.8], pos: [0, CY - R, 0], note: 'stopwatch' }, { type: 'cylinder', size: [0.46, opts.state === 'go' ? 0.65 : 0.9], pos: [0, CY + R, 0], note: 'button' }]),
  notes: 'A giant stopwatch you run through. The light ring counts 3, 2, 1, then turns green, the big button on top clicks down and the hand starts to sweep. The posts, the arch and the clock are solid, and it looks the same from both sides. The posts slide apart to any width.',
};
export default piece;
