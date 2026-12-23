// Turning Mirror (puzzle): a jade turtle carries a polished two-sided mirror and shuffles round a notched stone dial.
import { Model, THREE, V3, TAU, loft, lathe, tube, ring, ball, clamp, picture, M } from '../worldkit.js';
import { stone, enamel, brass, glow, plinth, flat, addBeam, sparkle, ease, BEAM_Y, PZ, SAND, SAND2, PLUM, JADE, JADE_DARK, JADE_PALE, INKY, ROSE } from './_puzzlelight.js';

const CY = 0.97, RX = 0.6, RY = 0.46, TOP = 0.17; // glass centre and radii (it spans the beam at 0.8 m), dial top
const face = () => M(0xffffff, { kind: 'gloss', reflect: 0.2, glow: 0.42, tex: picture('pz_mirrorface', 256, 256, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#8fd4fb'], [0.5, '#d2f1ff'], [0.62, '#f4fcff'], [1, '#a9dff0']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.88)'; for (const [x, b] of [[62, 34], [112, 14]]) { g.beginPath(); g.moveTo(x + 70, 0); g.lineTo(x + 70 + b, 0); g.lineTo(x - 70 + b, h); g.lineTo(x - 70, h); g.fill(); }
  const e = g.createRadialGradient(w / 2, h / 2, w * 0.4, w / 2, h / 2, w * 0.5); e.addColorStop(0, 'rgba(50,110,170,0)'); e.addColorStop(1, 'rgba(50,110,170,0.45)'); g.fillStyle = e; g.fillRect(0, 0, w, h); }) });
// turn demo: rest at 45, shuffle to 135, rest, shuffle back
const swing = (t) => { const c = t % 4, one = (u) => { u = clamp(u / 0.4); return ease(u) + Math.sin(u * Math.PI) * 0.06 * u; }; return c < 1.6 ? 0 : c < 3.6 ? one(c - 1.6) : 1 - one(c - 3.6); };
export function poseMirror(g, k, t = 0) {
  const p = g.getObjectByName('pane'), o = g.getObjectByName('beamOut'); if (p) p.rotation.y = Math.PI / 4 + k * Math.PI / 2;
  if (o) { o.visible = k < 0.03 || k > 0.97; o.rotation.y = k > 0.5 ? Math.PI : 0; }
  const s = g.getObjectByName('glint'); if (s) { const c = (t % 2) / 2, q = Math.sin(clamp(c / 0.45) * Math.PI); s.visible = q > 0.02; s.scale.setScalar(Math.max(0.01, q)); s.rotation.z = c * 2.2; }
}

export default {
  id: 'pz_mirror', label: 'Turning Mirror', family: 'Puzzle', size: [2, 1.6, 1.3],
  build({ angle = 45, beam = false, color = 'white', channel = null } = {}) {
    const m = new Model(), S = stone(), E = enamel(), B = brass(), col = PZ[color] ?? color, t = m.node('pane'), gl = m.node('glint', [0.3, CY + 0.2, 0.1], t);
    // dial: plinth, plum bed, stone disc with a real notch every 45 degrees; brass pegs mark the two stops
    m.add(plinth([[0, 0.625], [0.02, 0.64], [0.065, 0.64], [0.09, 0.625], [0.1, 0.59], [0.102, 0.45]], { n: 6 }), S, { tone: SAND });
    m.add(lathe([[0.6, 0.09], [0.6, 0.12], [0, 0.12]], { seg: 32, fillet: 0.01, steps: 1 }), E, { tone: PLUM, ao: false });
    const dial = []; for (let i = 0; i < 8; i++) { const a = i * TAU / 8, w = 0.085; for (const [d, r, q] of [[-w, 0.585, 0.02], [-w * 0.8, 0.45, 0.04], [w * 0.8, 0.45, 0.04], [w, 0.585, 0.02], [0.24, 0.585, 0], [0.39, 0.585, 0], [0.545, 0.585, 0]]) dial.push([Math.sin(a + d) * r, -Math.cos(a + d) * r, q]); }
    m.add(flat(dial, 0.075, { bevel: 0.02, bseg: 2, steps: 2 }), S, { p: [0, TOP - 0.075, 0], tone: SAND2 });
        for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; m.add(lathe([[0.07, 0], [0.055, 0.03], [0, 0.042]], { seg: 10, fillet: 0.014, steps: 1 }), B, { p: [Math.sin(a) * 0.71, 0.098, Math.cos(a) * 0.71], ao: false }); }
    // turtle, facing the way the mirror faces
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(loft([[0, 0.085, 0.1], [0.05, 0.095, 0.11], [0.14, 0.07, 0.08]], { seg: 10, rings: 4 }), E, { in: t, p: [x * 0.31, TOP, z * 0.27 + 0.02], tone: JADE_PALE });
    m.add(loft([[TOP + 0.05, 0.3, 0.34], [TOP + 0.09, 0.42, 0.46], [TOP + 0.125, 0.42, 0.46]], { seg: 24, rings: 4 }), E, { in: t, tone: SAND });
    m.add(loft([[TOP + 0.1, 0.4, 0.44], [TOP + 0.17, 0.39, 0.42], [TOP + 0.25, 0.27, 0.3], [TOP + 0.29, 0.1, 0.12], [TOP + 0.295, 0.001, 0.001]], { seg: 24, rings: 8 }), E, { in: t, tone: JADE });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * TAU / 6; m.add(ball(0.1, 6, 6, 1, 0.34, 0.95), E, { in: t, p: [Math.sin(a) * 0.29, TOP + 0.215, Math.cos(a) * 0.32], r: [0.62, a, 0], tone: JADE_DARK, ao: false }); }
    m.add(tube([[0, TOP + 0.09, 0.36], [0, TOP + 0.13, 0.46], [0, TOP + 0.2, 0.53]], 0.085, 0.085, { seg: 10, rings: 4 }), E, { in: t, tone: JADE_PALE });
    m.add(ball(0.168, 18, 12, 1.04, 0.92, 1), E, { in: t, p: [0, TOP + 0.25, 0.575], tone: JADE_PALE, ao: false });
    for (const s of [-1, 1]) { m.add(ball(0.045, 10, 8, 0.8, 1.2, 0.5), E, { in: t, p: [s * 0.084, TOP + 0.278, 0.716], r: [0, s * 0.5, 0], tone: INKY, ao: false }); m.add(ball(0.038, 8, 6, 1, 0.7, 0.4), E, { in: t, p: [s * 0.128, TOP + 0.21, 0.683], r: [0, s * 0.8, 0], tone: ROSE, ao: false }); }
    m.add(tube([[0, TOP + 0.1, -0.42], [0, TOP + 0.1, -0.5], [0, TOP + 0.13, -0.57]], (v) => 0.055 * (1 - v * 0.8), (v) => 0.045 * (1 - v * 0.8), { seg: 8, rings: 4 }), E, { in: t, tone: JADE_PALE });
    // brass saddle, frame and the two polished faces
    m.add(loft([[TOP + 0.24, 0.24, 0.17, 0, 3], [TOP + 0.3, 0.21, 0.12, 0, 3], [TOP + 0.4, 0.27, 0.075, 0, 3]], { seg: 18, rings: 6 }), B, { in: t, ao: false });
    m.add(ring(0, RX + 0.03, RY + 0.03, 0.062, 0.075, { rings: 36, seg: 8, n: 20 }).rotateX(Math.PI / 2), B, { in: t, p: [0, CY, 0], ao: false });
    for (const s of [0, 1]) m.add(new THREE.CircleGeometry(1, 32), face(), { in: t, p: [0, CY, s ? -0.05 : 0.05], r: [0, s * Math.PI, 0], s: [RX, RY, 1], ao: false });
    // lotus crest and side buds
    for (const [a, k] of [[0, 1.15], [-0.62, 0.85], [0.62, 0.85]]) m.add(loft([[0, 0.045, 0.045], [0.05, 0.06, 0.055], [0.13, 0.001, 0.001]], { seg: 10, rings: 5 }), E, { in: t, p: [Math.sin(a) * 0.07, CY + RY + 0.05, 0], r: [0, 0, -a], s: k, tone: a ? PLUM : channel ?? 0xff7fb0, ao: false });
    for (const s of [-1, 1]) m.add(ball(0.062, 10, 8, 0.85, 1, 1), E, { in: t, p: [s * (RX + 0.095), CY, 0], tone: PLUM, ao: false });
    m.add(sparkle(0.17), glow(), { in: gl, tone: 0xffffff, ao: false, shadow: false });
    if (beam) { const i = m.node('beamIn', [0, BEAM_Y, 0], undefined, [0, Math.PI / 2, 0]), o = m.node('beamOut', [0, BEAM_Y, 0]); addBeam(m, i, col, 0.01, 2, 0.14); addBeam(m, o, col, 0.01, 2, 0.14); }
    const g = m.done({ ao: 0.4 }); poseMirror(g, angle === 135 ? 1 : 0); return g;
  },
  animate(g, t, { angle } = {}) { poseMirror(g, angle === 135 ? 1 : angle === 45 ? 0 : swing(t), t); },
  variants: [{ label: 'Angle 45', opts: { angle: 45 } }, { label: 'Angle 135', opts: { angle: 135 } }, { label: 'Turning, with its beam', opts: { beam: true } }, { label: 'Angle 135, blue beam', opts: { angle: 135, beam: true, color: 'blue' } }],
  hitbox: [{ type: 'box', size: [1.28, 0.17, 1.28], note: 'stone dial' }, { type: 'cylinder', size: [0.6, 1.33], pos: [0, 0.17, 0], note: 'turtle and mirror, solid at every angle' }],
  notes: 'A small jade turtle carries a polished oval mirror on its shell. It shuffles round a stone dial with a notch every 45 degrees, and the four brass pegs mark the places where it can stop. Both sides of the mirror reflect, the beam meets it exactly on the turning point, and a glint runs over the glass.',
};
