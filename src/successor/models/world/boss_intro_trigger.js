// Boss intro trigger: a grumpy crowned monster mask on a pole, planted in a war drum. The drum beats, the mask jumps and its jaw rattles.
import { Model, M, C, TAU, V3, mats, warp, extrude, lathe, ring, ball, tube, clamp, mix, tint, sstep } from '../worldkit.js';

const VIOLET = 0xa45cf2, DEEP = 0x6a35b8, BONE = 0xfff3d6, ROSE = 0xe8468f, DRUM_H = 0.46;
const mirror = (half) => [...half, ...[...half].reverse().filter(([x]) => x > 1e-6).map(([x, y, r]) => [-x, y, r])]; // right half, bottom to top
const bow = (v) => { v.z -= v.x * v.x * 0.62; };                                  // the whole mask is bent round the wearer's face
const onFace = (x, y, z) => [x, y, z - x * x * 0.62];
const UPPER = mirror([[0, -0.09, 0.03], [0.28, -0.13, 0.05], [0.42, -0.02, 0.1], [0.4, 0.2, 0.1], [0.47, 0.36, 0.08], [0.3, 0.5, 0.12], [0, 0.47, 0.1]]);
const JAW = mirror([[0, -0.31, 0.1], [0.19, -0.29, 0.1], [0.34, -0.12, 0.05], [0.31, 0.02, 0.03], [0, 0.0, 0.03]]);

function crown() { // a zigzag band wrapped into a ring
  const r = 0.235, n = 6, L = TAU * r, up = [], down = []; for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) / n * L, e = L / n / 2; up.push([x - e, 0.13, 0], [x - e / 2, 0.19, 0], [x, 0.29, 0.02], [x + e / 2, 0.19, 0]); down.push([x - e, 0, 0], [x, 0, 0]); } up.push([L / 2, 0.13, 0]); down.push([L / 2, 0, 0]);
  return warp(extrude([...down, ...up.reverse()], 0.07, { bevel: 0.022, bseg: 1, steps: 1 }), (v) => { const a = v.x / r, q = r + v.z + v.y * 0.16; v.x = Math.sin(a) * q; v.z = Math.cos(a) * q; }, 0.5);
}

export default {
  id: 'boss_intro_trigger', label: 'Boss Intro Trigger', family: 'Zones and markers', size: [1.4, 1, 1.4],
  build(opts = {}) {
    const m = new Model(), done = !!opts.used, toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02 }), gold = mats.gold(), add = (g, tone, o = {}) => m.add(g, toy, { tone, shade: 1.12, ...o });
    // war drum
    const drum = m.node('drum');
    add(lathe([[0.5, 0], [0.56, 0.2, 0.1], [0.5, DRUM_H - 0.02]], { seg: 24 }), ROSE, { in: drum, shade: 1.3 });
    add(lathe([[0.5, DRUM_H - 0.03], [0.46, DRUM_H + 0.02, 0.02], [0, DRUM_H + 0.035]], { seg: 24, steps: 1 }), BONE, { in: drum, shade: 1.15 });
    for (const y of [0.06, DRUM_H]) m.add(ring(y, 0.52, 0.52, 0.05, 0.06, { seg: 6, rings: 24 }), gold, { in: drum });
    const lace = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU, r = 0.555; return [Math.sin(a) * r, i % 2 ? 0.13 : DRUM_H - 0.07, Math.cos(a) * r]; });
    for (let i = 0; i < 16; i++) { const a = lace[i], b = lace[(i + 1) % 16], c = a.map((v, k) => (v + b[k]) / 2 * (k === 1 ? 1 : 1.035)); add(tube([a, c, b], 0.024, 0.024, { seg: 5, rings: 2 }), BONE, { in: drum }); }
    // mask on its pole
    const mask = m.node('mask', [0, DRUM_H, 0]), fy = 0.56;
    add(lathe([[0.13, 0.02], [0.13, 0.07, 0.03], [0.065, 0.11, 0.03], [0.075, 0.66], [0.05, 0.8, 0.03], [0, 0.82]], { seg: 10, steps: 1 }), 0xd99a55, { in: mask, p: [0, 0, -0.14] });
    const face = m.node('face', [0, fy, 0.04], mask, [done ? 0.2 : -0.06, 0, 0]), on = (g, tone, o = {}) => add(g, tone, { in: face, ...o }); face.scale.setScalar(1.13);
    on(warp(extrude(UPPER, 0.2, { bevel: 0.055, steps: 3 }), bow), VIOLET, { shade: (x, y) => 1.02 + 0.22 * sstep(-0.1, 0.45, y) });
    on(warp(extrude(mirror([[0, 0.03, 0.05], [0.17, 0.0, 0.05], [0.13, 0.14, 0.05], [0, 0.17, 0.05]]), 0.16, { bevel: 0.05 }), bow), 0xc78cff, { p: [0, -0.01, 0.1] }); // muzzle
    for (const s of [-1, 1]) {
      on(ball(0.022, 8, 6, 1.2, 1, 0.6), DEEP, { p: [s * 0.055, 0.1, 0.182], ao: false });
      const eye = onFace(s * 0.215, 0.215, 0.1);
      if (done) { on(ball(1, 12, 8, 0.115, 0.1, 0.05), 0xc78cff, { p: eye, r: [0, s * 0.26, 0], ao: false }); on(tube([[-0.095, -0.015, 0.025], [0, -0.06, 0.045], [0.095, -0.015, 0.025]], 0.024, 0.02, { seg: 6, rings: 6, up: V3(0, 0, 1) }), C.ink, { p: eye, r: [0, s * 0.26, 0], ao: false }); }
      else { m.add(ball(1, 14, 10, 0.115, 0.105, 0.05), M(0xffe04a, { kind: 'glow' }), { in: face, p: eye, r: [0, s * 0.26, 0], ao: false }); on(ball(1, 8, 6, 0.036, 0.052, 0.022), C.ink, { p: [eye[0] - s * 0.025, eye[1] - 0.01, eye[2] + 0.045], ao: false }); }
      on(tube([onFace(s * 0.05, 0.25, 0.14), onFace(s * 0.2, 0.33, 0.15), onFace(s * 0.41, 0.43, 0.13)], (v) => mix(0.075, 0.045, v), 0.055, { seg: 8, rings: 5, up: V3(0, 0, 1) }), DEEP); // brow
      on(tube([onFace(s * 0.38, 0.3, 0), [s * 0.56, 0.32, -0.08], [s * 0.67, 0.46, -0.08], [s * 0.64, 0.64, -0.04]], (v) => 0.1 * (1 - v * 0.86), undefined, { seg: 9, rings: 8 }), BONE, { shade: (x, y) => mix(0.98, 1.15, sstep(0.35, 0.6, y)) }); // horn
      m.add(ring(0, 0.1, 0.1, 0.032, 0.04, { seg: 6, rings: 12, n: 8 }), gold, { in: face, p: [s * 0.485, 0.29, -0.075], r: [0, 0, -s * 1.35] });
      on(lathe([[0.05, 0], [0.045, 0.06, 0.02], [0, 0.17]], { seg: 8, steps: 1 }), BONE, { p: onFace(s * 0.2, -0.05, 0.095), r: [Math.PI, 0, 0], ao: false }); // upper fangs
    }
    m.add(crown(), gold, { in: face, p: [0.05, 0.42, -0.04], r: [0.08, 0.2, -0.14] });
    on(ball(1, 12, 6, 0.225, 0.2, 0.225), ROSE, { p: [0.05, 0.45, -0.04], shade: 1.2 }); // cushion inside the crown
    on(ball(0.05, 8, 6), ROSE, { p: [0.075, 0.5, 0.235], ao: false });
    // jaw
    const jaw = m.node('jaw', [0, -0.08, 0], face);
    on(warp(extrude(JAW, 0.17, { bevel: 0.05 }), bow), DEEP, { in: jaw, p: [0, 0, -0.01] });
    on(warp(extrude(mirror([[0, -0.13, 0.04], [0.2, -0.11, 0.04], [0.24, 0.0, 0.02]]), 0.06, { bevel: 0.02, bseg: 1 }), bow), C.ink, { in: jaw, p: [0, 0.01, 0.07], ao: false }); // mouth
    for (const [x, k] of [[-0.12, 1], [0, 0.8], [0.12, 1]]) m.add(lathe([[0.045, 0], [0.04, 0.05, 0.02], [0, 0.12 * k]], { seg: 7, steps: 1 }), x > 0.1 ? gold : toy, { in: jaw, tone: x > 0.1 ? 0xffffff : BONE, shade: 1.12, p: onFace(x, -0.11, 0.1), ao: false }); // one gold tooth
    return m.done();
  },
  animate(group, t, opts = {}) { // boom ... boom, ba-boom
    const N = (n) => group.getObjectByName(n), mask = N('mask'), face = N('face'), jaw = N('jaw'), drum = N('drum'); if (!mask) return;
    if (opts.used) { const b = Math.sin(t * TAU / 4); face.rotation.set(0.2 + 0.03 * b, 0, 0.09); jaw.rotation.x = 0.06 + 0.04 * b; return; }
    const q = t % 2.4; let hit = 0, hop = 0; for (const [s, k] of [[0, 1], [0.8, 0.75], [1.6, 0.6], [1.9, 1]]) for (const w of [0, 2.4]) { const d = q - s + w; if (d >= 0 && d < 1) { hit = Math.max(hit, k * Math.exp(-d * 9)); if (d < 0.3) hop = Math.max(hop, k * Math.sin(d / 0.3 * Math.PI)); } }
    drum.scale.set(1 + 0.035 * hit, 1 - 0.09 * hit, 1 + 0.035 * hit); mask.position.y = DRUM_H + 0.075 * hop - 0.04 * hit; mask.rotation.z = 0.05 * Math.sin(t * TAU / 2.4);
    face.rotation.set(-0.06 - 0.12 * hop, 0.22 * Math.sin(t * TAU / 4.8), 0); jaw.rotation.x = 0.06 + 0.42 * hop;
  },
  variants: [{ label: 'Waiting for the player', opts: {} }, { label: 'Already played (asleep)', opts: { used: true } }],
  hitbox: [{ type: 'cylinder', size: [0.75, 1.85], pos: [0, 0, 0], sensor: true, note: 'touch only. The real trigger circle is the Radius setting, 14 m by default' }],
  notes: 'A small marker, not a box: a grumpy crowned monster mask planted in a war drum. The drum goes boom, boom, ba-boom, and on every beat the mask jumps and its jaw rattles. One of its teeth is gold. After the intro has played it dozes off. Nothing is solid.',
};
