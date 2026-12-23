import { Model, arrowPts } from '../worldkit.js';
import { tones, line, glass, streaks, joint, strap, chevron, fizz, drift, finish, lying, toy, COLOURS, AX, R, TAU, mix, extrude, tube, THREE, clamp, lathe } from './_pipes.js';
const Z0 = -1.66; // the rim; the doorstep reaches out to -2.3
const LEN = 2 - Z0, CROWN = 2.72;
// the horn: opens up and to the sides while its floor stays level, so Pip can walk straight in
const horn = (u, a) => { const z = Z0 + u * LEN, s = clamp((-0.3 - z) / (-0.3 - Z0)), f = Math.pow(s, 2.1), ry = mix(R, 1.27, f); return [mix(R, 1.46, f), ry, ry - R]; };
const flow = () => [line([0, AX, Z0], [0, AX, 2], horn)];
const plate = (w, z0, z1, h, top) => { const o = [[-w, z1], [-w, mix(z0, z1, 0.45), 0], ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i + 0.5) / 9 * Math.PI; return [Math.cos(a) * w, mix(z0, z1, 0.45) + Math.sin(a) * (z1 - z0) * 0.45, 0]; }), [w, mix(z0, z1, 0.45), 0], [w, z1]]; return extrude(o.map(([x, z, r]) => [x, -z, r]).reverse(), h, { bevel: 0.05, round: 0.05, steps: 1, bseg: 2 }).rotateX(-Math.PI / 2).translate(0, top - h / 2, 0); };
export default {
  id: 'glass_mouth', label: 'Glass Pipe, Dock', family: 'Pipes', size: [3.34, 3.12, 4.3],
  build({ color = 'berry' } = {}) {
    const m = new Model(), T = tones(color), P = flow()[0];
    glass(m, T, P, { u0: 0, u1: 0.975, rings: 14, seg: 36, dye: (u) => clamp((-0.5 - Z0 - u * LEN) / (-0.5 - Z0)) });
    joint(m, T, 'forward'); strap(m, T, [0, AX, -0.12], [0, 0, 1]);
    // candy striped rim that runs round the horn
    const S = 8, K = 60, rim = tube(Array.from({ length: K }, (_, i) => P.surf(0, i / K * TAU, 0.05)), 0.165, 0.165, { closed: true, seg: S, rings: K }).toNonIndexed(), n = rim.attributes.position.count, c = new Float32Array(n * 3), A = new THREE.Color(T.band), B = new THREE.Color(T.cream);
    for (let i = 0; i < n; i++) (Math.floor(Math.floor(i / 6 / S) / 3) % 2 ? B : A).toArray(c, i * 3);
    rim.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.add(rim, toy());
    // two rounded steps up to the floor
    m.add(plate(1.3, -2.3, -1.36, 0.16, 0.16), toy(), { tone: T.dark });
    m.add(plate(0.98, -2.1, -1.36, 0.2, 0.31), toy(), { tone: T.cream });
    m.add(extrude([[0, 0.17], [-0.36, -0.03], [-0.36, -0.19], [0, 0.01], [0.36, -0.19], [0.36, -0.03]], 0.06, { bevel: 0.02, round: 0.02, steps: 1, bseg: 1 }).rotateX(Math.PI / 2), toy(), { p: [0, 0.32, -1.93], tone: T.band });
    for (const z of [-0.75, 0.42, 1.12]) chevron(m, T, P, (z - Z0) / LEN);
    streaks(m, P, { u0: (0.16 - Z0) / LEN, u1: (1.42 - Z0) / LEN }); streaks(m, P, { u0: (-1.38 - Z0) / LEN, u1: (-0.4 - Z0) / LEN, rings: 14, w: 0.1 });
    // crown badge: a fat arrow nods down at the doorway
    const F = 0.2; m.add(lathe([[0, -F], [0.31, -F, 0.01], [0.33, -F - 0.04, 0.02], [0.41, -F - 0.02, 0.05], [0.41, F + 0.02, 0.05], [0.33, F + 0.04, 0.02], [0.31, F, 0.01], [0, F]], { seg: 24, steps: 1 }).rotateX(Math.PI / 2), toy(), { p: [0, CROWN, Z0], tone: T.cream });
    for (const f of [-1, 1]) m.add(new THREE.CircleGeometry(0.325, 24), toy(), { p: [0, CROWN, Z0 + f * (F + 0.008)], r: [0, f < 0 ? Math.PI : 0, 0], tone: T.dark, ao: false });
    const w = m.node('arrow', [0, CROWN, Z0]); for (const f of [-1, 1]) m.add(extrude(arrowPts(0.44, 0.44, 0.42), 0.11, { bevel: 0.035, round: 0.035, steps: 1, bseg: 1 }), toy(), { in: w, p: [0, 0, f * 0.255], r: [0, 0, Math.PI], tone: T.cream, ao: false });
    fizz(m, T, 3); return finish(m.done());
  },
  animate(g, t) { drift(g, t, flow(), 3); const w = g.getObjectByName('arrow'); if (w) w.position.y = CROWN + Math.sin(t * 3.2) * 0.035; },
  variants: COLOURS,
  hitbox: [{ ...lying('forward', -0.7, 2.7), note: 'the pipe' }, { type: 'box', size: [2.5, 0.16, 0.9], pos: [0, 0, -1.82], note: 'step' }, { type: 'box', size: [1.9, 0.15, 0.7], pos: [0, 0.16, -1.72], note: 'step' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.26, 1.9, 0.9], pos: [s * 1.36, 0.5, -1.4], note: 'side of the horn' })), { type: 'box', size: [2.2, 0.25, 0.9], pos: [0, 2.5, -1.4], note: 'top of the horn' }],
  notes: 'The way in and out: a glass horn that opens wide with a candy striped rim, two low steps and an arrow that says come in. The badge on the crown nods its arrow down at the doorway. The mouth is on the back side of the piece and the bolted collar on the front joins the next pipe, just as before. Steps, horn and pipe are solid and the doorway is open.',
};
