// Beam Lantern (puzzle): a singing sun on the front of a plum lantern. The beam comes out of its open mouth, exactly at beam height.
import { Model, THREE, V3, TAU, mix, clamp, skinGrid, lathe, tube, ring, ball, extrude, warp } from '../worldkit.js';
import { stone, enamel, sunny, brass, glow, plinth, addBeam, dye, BEAM_Y, PZ, SAND, SAND2, PLUM, JADE, INKY, ROSE } from './_puzzlelight.js';

const FY = 0.97, FZ = 0.42, R = 0.43, MY = BEAM_Y - FY, MR = 0.145; // face centre, radius, mouth centre and radius in the face's own plane
const dome = (x, y) => { const q = clamp((x * x + y * y) / (R * R)); const lip = Math.hypot(x, y - MY) - MR; return 0.19 * Math.sqrt(1 - q * 0.96) + 0.035 * Math.exp(-(lip * lip) / 0.0022) + 0.03 * Math.exp(-((Math.abs(x) - 0.25) ** 2 + (y + 0.06) ** 2) / 0.008); };
const SUN = 0xffc93a, SUN2 = 0xff9a45;

export default {
  id: 'pz_emitter', label: 'Beam Lantern', family: 'Puzzle', size: [1.3, 1.8, 1.3],
  build({ color = 'white', beam = false } = {}) {
    const m = new Model(), S = stone(), E = enamel(), col = PZ[color] ?? color, rays = m.node('rays', [0, FY, FZ - 0.02]), face = m.node('face', [0, FY, FZ]);
    // sandstone plinth with a jade band
    m.add(plinth([[0, 0.605], [0.025, 0.62], [0.115, 0.62], [0.145, 0.605], [0.16, 0.57], [0.165, 0.45]], { capB: false }), S, { tone: SAND });
    m.add(plinth([[0.15, 0.52], [0.215, 0.52]], { capB: false }), E, { tone: JADE });
    m.add(plinth([[0.205, 0.5], [0.206, 0.535], [0.22, 0.555], [0.275, 0.555], [0.298, 0.54], [0.31, 0.5], [0.312, 0.4]]), S, { tone: SAND2 });
    // lantern body, brass sill, jade roof, ring
    const cz = -0.12, cx = 0.13;
    m.add(plinth([[0.3, 0.385, cx], [0.4, 0.405, cx], [0.6, 0.43, cx], [0.8, 0.435, cx], [1.0, 0.42, cx], [1.26, 0.375, cx]], { cz, capB: false }), E, { tone: PLUM });
    m.add(plinth([[0.3, 0.44, cx], [0.315, 0.455, cx], [0.355, 0.455, cx], [0.375, 0.44, cx], [0.378, 0.38, cx]], { cz, capB: false }), brass(), {});
    m.add(plinth([[1.225, 0.36, cx], [1.226, 0.425, 0.15], [1.24, 0.44, 0.16], [1.28, 0.44, 0.16], [1.295, 0.43, 0.15]], { cz, capB: false }), brass(), {});
    m.add(plinth([[1.28, 0.44, 0.16], [1.3, 0.458, 0.17], [1.33, 0.45, 0.17], [1.365, 0.385, 0.17], [1.41, 0.31, 0.17], [1.46, 0.22, 0.16], [1.51, 0.16, 0.15], [1.56, 0.13, 0.13]], { cz }), E, { tone: JADE });
    m.add(ring(1.545, 0.12, 0.12, 0.035, 0.035, { rings: 14, seg: 6 }), brass(), { p: [0, 0, cz] });
    m.add(ring(0, 0.11, 0.11, 0.032, 0.032, { rings: 14, seg: 6, n: 10 }).rotateX(Math.PI / 2), brass(), { p: [0, 1.655, cz] });
    // glowing arched windows on both sides, a little moon door on the back
    const arch = (w, h) => [[-w, 0, 0.03], [w, 0, 0.03], ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [Math.cos(a) * w, h - w + Math.sin(a) * w, 0]; })];
    for (const [x, z, a] of [[0.435, -0.12, Math.PI / 2], [-0.435, -0.12, -Math.PI / 2], [0, -0.55, Math.PI]]) {
      m.add(extrude(arch(0.2, 0.62), 0.07, { bevel: 0.02, bseg: 1, holes: [arch(0.13, 0.46).map(([u, v, q]) => [u, v + 0.075, q])] }), brass(), { p: [x, 0.5, z], r: [0, a, 0] });
      m.add(extrude(arch(0.15, 0.5), 0.05, { bevel: 0.005, bseg: 1 }), glow(), { p: [x, 0.56, z], r: [0, a, 0], tone: new THREE.Color(col).lerp(new THREE.Color(0xffc860), 0.35).getHex(), ao: false, shadow: false });
    }
    // rays, turning slowly behind the face
    for (let i = 0; i < 12; i++) { const big = i % 2 === 0, L = big ? 0.225 : 0.15, w = big ? 0.115 : 0.09, r0 = R - 0.03; m.add(extrude([[-w, r0, 0.01], [w, r0, 0.01], [w * 0.75, r0 + L * 0.55, 0.05], [0, r0 + L, 0.025], [-w * 0.75, r0 + L * 0.55, 0.05]], big ? 0.11 : 0.09, { bevel: 0.03, bseg: 1, steps: 1 }), sunny(), { in: rays, r: [0, 0, i * TAU / 12], tone: big ? SUN : SUN2, ao: false }); }
    // face: a dome with a real hole for the mouth
    m.add(dye(skinGrid(32, 11, (u, v) => { const a = u * TAU, x = Math.cos(a), y = Math.sin(a), q = clamp(v / 0.8), X = mix(x * MR, x * R, q), Y = mix(MY + y * MR, y * R, q); return v <= 0.8 ? V3(X, Y, dome(X, Y)) : V3(X * (1 + 0.05 * Math.sin((v - 0.8) * 5 * Math.PI * 0.5)), Y * (1 + 0.05 * Math.sin((v - 0.8) * 5 * Math.PI * 0.5)), dome(X, Y) - (v - 0.8) * 0.65); }), (x, y) => (Math.hypot(x, y - MY) < MR + 0.03 ? SUN2 : 0xffd65c)), sunny(), { in: face, ao: false });
    const lipZ = dome(0, MY - MR);
    const hot = new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.75).getHex(), edge = new THREE.Color(col).lerp(new THREE.Color(0xc2323c), 0.6).getHex();
    m.add(dye(warp(lathe([[MR + 0.004, 0], [MR * 0.86, -0.05], [MR * 0.7, -0.09], [MR * 0.6, -0.1], [0, -0.11]], { seg: 32, fillet: 0.004, steps: 1 }), (v) => { if (Math.hypot(v.x, v.z) > MR) v.y = dome(v.x, MY - v.z) - lipZ; }), (x, y, z) => { const q = Math.hypot(x, z) / MR; return q > 0.93 ? edge : q > 0.8 ? new THREE.Color(edge).lerp(new THREE.Color(col), 0.5).getHex() : q > 0.65 ? col : hot; }).rotateX(Math.PI / 2), glow(), { in: face, p: [0, MY, lipZ - 0.005], ao: false, shadow: false });
    // happy closed eyes, brows, cheeks, a button nose
    for (const s of [-1, 1]) {
      const on = (x, y, k = 0) => [x * s, y, dome(x, y) + k];
      m.add(tube([on(0.09, 0.09), on(0.115, 0.145), on(0.165, 0.165), on(0.215, 0.145), on(0.24, 0.09)], 0.024, 0.024, { seg: 6, rings: 8, up: V3(0, 0, 1) }), E, { in: face, tone: INKY, ao: false });
      m.add(ball(0.062, 12, 8, 1, 0.82, 0.4), E, { in: face, p: on(0.27, -0.035, 0.006), r: [0.05, s * 0.5, 0], tone: ROSE, ao: false });
    }
    m.add(ball(0.05, 12, 8, 1.1, 0.9, 0.8), E, { in: face, p: [0, 0.045, dome(0, 0.045) + 0.01], tone: SUN2, ao: false });
    if (beam) { const b = m.node('beam', [0, BEAM_Y, 0]); addBeam(m, b, col, FZ + 0.08, 3); }
    return m.done({ ao: 0.4 });
  },
  animate(g, t) {
    const r = g.getObjectByName('rays'), f = g.getObjectByName('face'); if (r) r.rotation.z = t * TAU / 24; if (f) { const k = Math.sin(t * TAU / 2) * 0.012; f.scale.set(1 + k, 1 - k, 1 + k * 1.5); }
  },
  variants: [{ label: 'White light', opts: {} }, { label: 'Shining its beam', opts: { beam: true } }, { label: 'Blue beam', opts: { color: 'blue', beam: true } }, { label: 'Red beam', opts: { color: 'red', beam: true } }],
  hitbox: [{ type: 'box', size: [1.24, 0.31, 1.24], note: 'stone plinth' }, { type: 'box', size: [0.96, 1.25, 1.18], pos: [0, 0.31, 0.02], note: 'lantern and sun, solid' }],
  notes: 'A plum lantern on a sandstone plinth with a cheerful sun on its front, singing with its mouth wide open. The beam shoots straight out of the mouth at the same height as before, so it lines up with every mirror. The mouth and windows take the colour of the light, and the sun rays turn slowly.',
};
