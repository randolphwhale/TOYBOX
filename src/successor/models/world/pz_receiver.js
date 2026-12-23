// Beam Receiver (puzzle): a moon-flower, fast asleep as a bud. Light on it opens the petals and wakes the moon inside.
import { Model, THREE, V3, TAU, loft, tube, ball, warp, clamp, sstep, mix, M, picture, extrude } from '../worldkit.js';
import { stone, enamel, brass, glow, plinth, addBeam, dye, crescentPts, BEAM_Y, PZ, SAND, SAND2, PLUM, JADE, JADE_DARK, INKY, ROSE } from './_puzzlelight.js';

const N = 5, PY = 0.475, PR = 0.1, OPEN = 1.25, MOON = 0.25; // petals, their hinge height and radius, how far they fold, moon radius
export function poseReceiver(g, k, t = 0) { // k 0 asleep, 1 awake
  const sleep = 1 - clamp(k * 3), br = Math.sin(t * TAU / 4) * 0.025 * sleep;
  for (let i = 0; i < N; i++) { const p = g.getObjectByName('petal' + i); if (!p) break; const q = clamp(k * 1.35 - (i % 2) * 0.18); p.rotation.x = q * OPEN + (k > 0.95 ? Math.sin(t * TAU / 2 + i * TAU / N) * 0.03 : 0) + br; }
  const o = g.getObjectByName('orb'), l = g.getObjectByName('orbLit'), h = g.getObjectByName('halo'), b = g.getObjectByName('beam'), e = g.getObjectByName('lids'); if (e) e.visible = k < 0.3; // eyelids are gone once it wakes
  if (o) { const s = mix(0.86, 1, k) * (1 + (k > 0.95 ? Math.sin(t * TAU / 2) * 0.025 : 0)); o.scale.setScalar(s); } if (l) l.visible = k > 0.35;
  if (h) { h.visible = k > 0.35; h.scale.setScalar(Math.max(0.01, k) * (1 + Math.sin(t * TAU / 2) * 0.05)); } if (b) b.visible = k > 0.02;
}
const haloTex = () => picture('pz_halo', 64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, w * 0.15, w / 2, w / 2, w / 2); q.addColorStop(0, 'rgba(255,255,255,0.75)'); q.addColorStop(0.45, 'rgba(255,255,255,0.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
const demo = (t) => { const c = t % 6; return sstep(1.6, 2.3, c) * (1 - sstep(5, 5.7, c)); };
const petalMat = () => M(0xffffff, { kind: 'gloss', reflect: 0.03, emissive: 0xb050d0, glow: 0.2 });
const petalGeo = () => dye(warp(tube([[0, 0, 0], [0, 0.13, 0.17], [0, 0.36, 0.225], [0, 0.54, 0.1], [0, 0.68, -0.09]], (v) => 0.06 + 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.15)), 0.75), (v) => 0.03 * (1 - v * 0.3), { seg: 14, rings: 10, up: V3(0, 0, 1) }), (v) => { v.z -= v.x * v.x * 1.3; }, 0.2), (x, y, z, nx, ny, nz) => ((y < 0.15 ? ny < 0 : nz > 0.02) ? (y > 0.55 ? 0xe39ae2 : PLUM) : Math.abs(x) < 0.05 && y < 0.6 ? 0xfffbe0 : 0xf6d2ff));

export default {
  id: 'pz_receiver', label: 'Beam Receiver', family: 'Puzzle', size: [1.3, 1.6, 1.3],
  build({ state, color = 'any', beam = false, channel = 0xff6a3d } = {}) {
    const m = new Model(), S = stone(), E = enamel(), col = color === 'any' ? 0xffee9a : PZ[color] ?? color;
    // stone planter
    m.add(plinth([[0, 0.585], [0.015, 0.6], [0.055, 0.6], [0.075, 0.585], [0.085, 0.55], [0.086, 0.45]], { capB: false }), S, { tone: SAND2 });
    m.add(plinth([[0.08, 0.47], [0.15, 0.495], [0.225, 0.515], [0.226, 0.54], [0.24, 0.555], [0.285, 0.555], [0.305, 0.54], [0.315, 0.51], [0.315, 0.475], [0.3, 0.455], [0.26, 0.45]], { capB: false }), S, { tone: SAND });
    m.add(plinth([[0.236, 0.545], [0.243, 0.57], [0.283, 0.57], [0.29, 0.545]], { capB: false }), E, { tone: channel, ao: false });
    m.add(plinth([[0.27, 0.47], [0.295, 0.4], [0.32, 0.2], [0.325, 0.05, 0.05]]), S, { tone: 0x86d889 }); // a bed of moss
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; m.add(extrude(crescentPts(0.07), 0.05, { bevel: 0.012, bseg: 1 }), brass(), { p: [Math.sin(a) * 0.487, 0.155, Math.cos(a) * 0.487], r: [0.14, a, 0, 'YXZ'], ao: false }); }
    // leaves lolling over the rim, stem and calyx
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; m.add(warp(tube([[0, 0.27, 0.4], [0, 0.34, 0.56], [0, 0.33, 0.7], [0, 0.17, 0.86]], (v) => 0.03 + 0.125 * Math.sin(Math.PI * Math.pow(v, 0.8)), (v) => 0.022, { seg: 8, rings: 8 }), (v) => { v.y += Math.abs(v.x) * 0.25; }, 0.2), E, { r: [0, a, 0], tone: JADE_DARK, ao: false }); }
    m.add(loft([[0.26, 0.12, 0.12], [0.35, 0.12, 0.12], [0.42, 0.16, 0.16], [0.47, 0.15, 0.15]], { seg: 16, rings: 6 }), E, { tone: JADE });
    m.add(loft([[0.44, 0.14, 0.14], [0.49, 0.17, 0.17], [0.54, 0.14, 0.14], [0.61, 0.1, 0.1]], { seg: 20, rings: 6, f: (u) => 1 + Math.cos(u * TAU * 10) * 0.05 }), E, { tone: 0xffe79a });
    // petals: each on its own hinge; the front one carries the sleeping eyelids
    const P = petalGeo();
    for (let i = 0; i < N; i++) {
      const a = i * TAU / N, h = m.node('hinge' + i, [Math.sin(a) * PR, PY, Math.cos(a) * PR], undefined, [0, a, 0]), p = m.node('petal' + i, [0, 0, 0], h);
      m.add(P, petalMat(), { in: p, ao: false });
      const lids = i ? null : m.node('lids', [0, 0, 0], p);
      if (lids) for (const s of [-1, 1]) m.add(tube([[s * 0.045, 0.35, 0.254], [s * 0.062, 0.315, 0.25], [s * 0.1, 0.3, 0.24], [s * 0.138, 0.315, 0.228], [s * 0.155, 0.35, 0.222]], 0.016, 0.016, { seg: 6, rings: 7, up: V3(0, 0, 1) }), petalMat(), { in: lids, tone: 0xffe9ff, ao: false });
    }
    // the moon, at beam height
    const o = m.node('orb', [0, BEAM_Y, 0]), l = m.node('orbLit', [0, 0, 0], o), h = m.node('halo', [0, BEAM_Y, 0]);
    m.add(ball(MOON, 20, 14).rotateY(-Math.PI / 2), E, { in: o, tone: 0xd9d2ee, ao: false });
    m.add(dye(ball(MOON + 0.008, 20, 14).rotateY(-Math.PI / 2), (x, y, z) => new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.04 + 0.42 * sstep(-0.1, MOON, y * 0.8 + z * 0.35 - x * 0.2)).getHex()), glow(), { in: l, ao: false, shadow: false });
    for (const s of [-1, 1]) { m.add(ball(0.032, 10, 8, 0.8, 1.3, 0.5), E, { in: o, p: [s * 0.085, 0.03, 0.236], r: [0, s * 0.36, 0], tone: INKY, ao: false }); m.add(ball(0.034, 10, 6, 1, 0.7, 0.4), E, { in: o, p: [s * 0.142, -0.04, 0.202], r: [0, s * 0.65, 0], tone: ROSE, ao: false }); }
    m.add(tube([[-0.05, -0.035, 0.245], [-0.028, -0.055, 0.246], [0, -0.063, 0.246], [0.028, -0.055, 0.246], [0.05, -0.035, 0.245]], 0.012, 0.012, { seg: 6, rings: 8, up: V3(0, 0, 1) }), E, { in: o, tone: INKY, ao: false });
    if (beam) { const b = m.node('beam', [0, BEAM_Y, 0], undefined, [0, Math.PI / 2, 0]); addBeam(m, b, col, MOON * 0.8, 2); }
    const g = m.done({ ao: 0.4 });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color: col, map: haloTex(), transparent: true, depthWrite: false })); sp.scale.setScalar(1.25); h.add(sp);
    poseReceiver(g, state === 'lit' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { poseReceiver(g, state === 'lit' ? 1 : state === 'asleep' ? 0 : demo(t), t); },
  variants: [{ label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Lit by a beam', opts: { state: 'lit', beam: true } }, { label: 'Wants blue, lit', opts: { state: 'lit', color: 'blue', beam: true, channel: 0x3dc8ff } }, { label: 'Waking up and dozing off', opts: { beam: true } }],
  hitbox: [{ type: 'box', size: [1.2, 0.32, 1.2], note: 'stone planter' }, { type: 'cylinder', size: [0.42, 0.78], pos: [0, 0.32, 0], note: 'flower, solid; open petals are soft at the tips' }],
  notes: 'A plum moon-flower asleep in a stone planter, breathing gently with its eyelids shut. When a beam reaches it the petals fold open and the little moon inside wakes up and glows in the colour it was waiting for. The band round the planter shows its channel, and a beam can reach the moon from any side.',
};
