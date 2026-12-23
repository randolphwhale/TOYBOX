// Red team goal. One idea: the goal is a big friendly crab. The posts are its arms, two fat claws snap above the corners and its
// eyes peek over the bar. Square net. The blue goal is a whale (one tail in the middle, diamond net), so shape alone tells them apart.
import { Model, V3, tube, ball, loft, extrude, rbox, mix, sstep, lathe } from '../worldkit.js';
import { toy, wave, goalNet, goalFrame, dent, goalHitbox, G } from './_goals.js';

const RED = 0xff4234, DEEP = 0xd42c35, CREAM = 0xfff0cc, CORAL = 0xff8a66, INK = 0x22213a;

// Claw, pivot at the wrist, big finger on the outside (+x), opening upwards.
function claw(m, hand, thumb) {
  const t = toy();
  m.add(lathe([[0, -0.05], [0.17, -0.05], [0.2, 0.03], [0.17, 0.11], [0, 0.11]], { seg: 12, fillet: 0.04, steps: 1 }), t, { in: hand, tone: CREAM });
  m.add(ball(1, 12, 8, 0.27, 0.235, 0.2), t, { in: hand, p: [0.0, 0.27, 0], tone: RED });
  const fat = (a, b) => (v) => mix(a, b, Math.pow(v, 1.5)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(v, 7)));
  m.add(tube([[0.1, 0.24, 0], [0.25, 0.46, 0], [0.2, 0.68, 0], [0.0, 0.8, 0]], fat(0.17, 0.05), fat(0.19, 0.055), { seg: 8, rings: 9, up: V3(0, 0, 1) }), t, { in: hand, tone: RED, shade: (x, y) => mix(1, 1.08, sstep(0.4, 0.8, y)) });
  m.add(tube([[-0.02, -0.04, 0], [-0.13, 0.14, 0], [-0.13, 0.3, 0], [-0.045, 0.4, 0]], fat(0.135, 0.045), fat(0.16, 0.05), { seg: 7, rings: 7, up: V3(0, 0, 1) }), t, { in: thumb, tone: CORAL });
}
function crab(m, face, open, happy) {
  const t = toy();
  // the shell sits on the bar like a cap, with a scalloped cream hem
  m.add(loft([[-0.2, 0.5, 0.19], [-0.12, 0.64, 0.25], [0.06, 0.66, 0.26], [0.2, 0.52, 0.22], [0.29, 0.26, 0.13], [0.305, 0.05, 0.03]].map(([y, a, b]) => [y, a, b, 0, 2.5]), { seg: 20, rings: 9 }), t, { in: face, tone: RED });
  for (const s of [-1, 1]) {
    m.add(tube([[s * 0.2, 0.2, 0.02], [s * 0.24, 0.36, 0.03], [s * 0.25, 0.44, 0.03]], 0.06, undefined, { seg: 7, rings: 5 }), t, { in: face, tone: CORAL });
    m.add(ball(0.155, 10, 7), t, { in: open, p: [s * 0.25, 0, 0], tone: 0xfffdf6 }); m.add(ball(0.162, 8, 6, 1, 1, 0.8), t, { in: open, p: [s * 0.25, 0.012, -0.045], tone: RED });
    m.add(ball(0.095, 9, 5, 0.85, 1.05, 0.45), t, { in: open, p: [s * 0.235, 0, 0.125], tone: INK });
    m.add(ball(0.034, 6, 4), t, { in: open, p: [s * 0.235 + 0.03, 0.045, 0.16], tone: 0xffffff });
    m.add(ball(0.155, 10, 7), t, { in: happy, p: [s * 0.25, 0, 0], tone: RED });
    m.add(tube([[-0.1, -0.04, 0.125], [-0.055, 0.035, 0.152], [0, 0.06, 0.155], [0.055, 0.035, 0.152], [0.1, -0.04, 0.125]], 0.026, undefined, { seg: 5, rings: 7, up: V3(0, 0, 1) }), t, { in: happy, p: [s * 0.25, 0, 0], tone: INK });
    m.add(ball(1, 10, 6, 0.085, 0.055, 0.03), t, { in: face, p: [s * 0.4, -0.03, 0.22], r: [0, s * 0.45, 0], tone: 0xffa38c });
    for (const [x, y] of [[0.3, 0.13], [0.45, 0.08], [0.12, 0.18]]) m.add(ball(1, 8, 5, 0.055, 0.05, 0.03), t, { in: face, p: [s * x, y, -0.235 + (y - 0.08) * 0.35], tone: CORAL }); // speckles on the back
  }
  m.add(tube([[-0.17, 0.03, 0.262], [-0.09, -0.055, 0.275], [0, -0.08, 0.28], [0.09, -0.055, 0.275], [0.17, 0.03, 0.262]], (v) => 0.03 * Math.sin(Math.PI * mix(0.2, 0.8, v)), undefined, { seg: 5, rings: 9, up: V3(0, 0, 1) }), t, { in: face, tone: INK });
}
const bands = (m, node, t) => {
  for (const s of [-1, 1]) {
    // arm plates: cream collars split the post into chunky joints
    for (const y of [0.62, 1.22, 1.82]) m.add(lathe([[0.13, -0.085], [0.168, -0.065], [0.18, 0], [0.168, 0.065], [0.13, 0.085]], { seg: 12, fillet: 0, cos: -1 }), t, { in: node, p: [s * G.X, y, G.Z], tone: CREAM });
    // three crab legs grip the ground
    for (const [a, l] of [[-0.9, 0.3], [0.1, 0.33], [1.1, 0.3]]) { const d = V3(Math.cos(a) * s, 0, Math.sin(a)); m.add(tube([[0, 0.3, 0], [d.x * l * 0.6, 0.31, d.z * l * 0.6], [d.x * l, 0.14, d.z * l], [d.x * l * 1.12, 0.0, d.z * l * 1.12]].map((p, i) => (i === 3 ? [p[0], 0.03, p[2]] : p)), (v) => mix(0.085, 0.03, v * v), undefined, { seg: 6, rings: 5 }), t, { in: node, p: [s * G.X, 0, G.Z], tone: CORAL }); }
    for (const x of [0.98, 1.5]) m.add(lathe([[0.13, -0.075], [0.166, -0.055], [0.178, 0], [0.166, 0.055], [0.13, 0.075]], { seg: 12, fillet: 0, cos: -1 }), t, { in: node, p: [s * x, G.Y, G.Z], r: [0, 0, Math.PI / 2], tone: CREAM });
  }
};
// Goal mat with a big claw print, for the camera above.
function mat(m) {
  const t = toy(), z = (G.Z + G.BACK) / 2;
  m.add(rbox(4.0, 0.045, 1.2, 0.02, { seg: 1 }), t, { p: [0, 0, z], tone: CREAM });
  m.add(rbox(3.94, 0.055, 0.13, 0.02, { seg: 1 }), t, { p: [0, 0, G.Z - 0.03], tone: RED });
  const o = [[-0.13, -0.42, 0.05], [0.13, -0.42, 0.05], [0.15, -0.27, 0.04], [0.33, -0.06, 0.2], [0.3, 0.3, 0.2], [-0.02, 0.46, 0.04], [0.1, 0.2, 0.12], [0.03, 0.0, 0.06], [-0.07, 0.03, 0.05], [-0.1, 0.27, 0.03], [-0.29, 0.12, 0.16], [-0.27, -0.16, 0.12], [-0.14, -0.27, 0.04]];
  for (const s of [-1, 1]) m.add(extrude(o, 0.03, { bevel: 0.008, bseg: 1, steps: 1, round: 0.05 }), t, { p: [s * 0.85, 0.047, z], r: [-Math.PI / 2, 0, 0], s: [s * 1.1, 1.1, 1], tone: 0xff9a80, ao: false });
}

export function score(group, s = 99, t = 0) {
  const N = (n) => group.getObjectByName(n), f = N('crab'); if (!f) return; const hit = s < 2.0, w = hit ? wave(s, 11, 2) : 0;
  dent(N('net'), hit ? s : 99); f.scale.set(1 + w * 0.05, 1 - w * 0.12 + Math.sin(t * 2) * 0.01, 1); f.position.y = G.Y + 0.05 + Math.max(0, w) * 0.07;
  N('eyes').visible = !hit; N('happy').visible = hit; const bl = t % 3.8; N('eyes').scale.y = bl > 3.64 ? 1 - 0.9 * Math.sin((bl - 3.64) / 0.16 * Math.PI) : 1;
  for (const q of ['L', 'R']) { const d = q === 'L' ? -1 : 1, h = N('claw' + q), snap = hit ? Math.max(0, Math.sin(s * 14)) * (1 - sstep(1.2, 1.8, s)) : Math.max(0, Math.sin(t * 1.4 + d)) ** 12 * 0.6; h.rotation.z = Math.sin(t * 1.5 + d) * 0.05 + (hit ? Math.sin(s * 7) * 0.16 * (1 - sstep(1.3, 1.9, s)) : 0); N('thumb' + q).rotation.z = 0.32 - 0.5 * snap; }
}
export default {
  id: 'match_goal_red', label: 'Red Team Goal', family: 'Sports and party', size: [4.2, 2.3, 1.8],
  build(o = {}) {
    const m = new Model(), nt = m.node('net'), f = m.node('crab', [0, G.Y + 0.05, G.Z]), eyes = m.node('eyes', [0, 0.52, 0.03], f), happy = m.node('happy', [0, 0.52, 0.03], f);
    mat(m); goalFrame(m, undefined, RED, DEEP, { band: bands }); goalNet(m, nt, false); crab(m, f, eyes, happy);
    for (const [q, s] of [['L', -1], ['R', 1]]) { const h = m.node('claw' + q, [s * (G.X - 0.02), G.Y + 0.08, G.Z]); h.scale.set(s * 1.12, 1.12, 1.12); claw(m, h, m.node('thumb' + q, [-0.1, 0.32, 0], h)); }
    const r = m.done({ ao: 0.5 }); score(r, o.scored ? 0.15 : 99, 0); return r;
  },
  animate(g, t, o = {}) { score(g, o.scored ? t % 3 : 99, t); },
  variants: [{ label: 'Idle', opts: {} }, { label: 'Just scored', opts: { scored: true } }],
  hitbox: goalHitbox([{ type: 'box', size: [1.3, 0.42, 0.5], pos: [0, 2.2, G.Z], note: 'crab' }, { type: 'box', size: [0.85, 0.42, 0.34], pos: [0, 2.6, G.Z], note: 'eyes' }, ...[-1, 1].map((s) => ({ type: 'box', size: [0.66, 0.95, 0.42], pos: [s * (G.X + 0.02), 2.3, G.Z], note: 'claw' }))]),
  notes: 'The red goal is a big friendly crab: jointed arms for posts, a snapping claw over each corner, eyes peeking over the bar and a square net. The blue goal has one whale tail in the middle and a diamond net, so the teams can be told apart without colour. When a ball goes in, the net dents deeply and springs back while the crab claps its claws. Frame, claws and net are solid, the net is springy, and the front is fully open.',
};
