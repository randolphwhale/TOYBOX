// Buzzer: a comic motor-car horn on a honey wood stand. Squeeze ball at the back, one loop of brass pipe, a big petalled bell in front.
// Nodes: `horn` (shakes, pivot in the saddle) > `ball` (squeezes), `throat`; `wave0..2` (sound rings on the bell's axis).
// pose(group, k, t): k = 1 honking hard .. 0 silent; setOn(group, on) lights the throat.
import { Model, M, V3, TAU, THREE, lathe, loft, tube, ball, turnUV, skinGrid, mix, clamp, sstep } from '../worldkit.js';
import { honey, enamel, brass, terminal, halo, flip, dye, blend, WARM } from './_logictoy.js';

const TILT = -0.36, Y = 0.66, MOUTH = 0.36, OZ = 0, BELL = 0xf0418f, BELL_IN = 0xffe9c8, RUBBER = 0x7b45c9, LOOP = 1.2;
// bell radius along its axis (z), and how deep the eight petals cut at the lip
const SH = [[-0.02, 0.085], [0.06, 0.1], [0.15, 0.135], [0.22, 0.2], [0.29, 0.29], [0.335, 0.37], [0.36, 0.42]];
const bellR = (z) => { let i = 0; while (i < SH.length - 2 && z > SH[i + 1][0]) i++; const [a, b] = [SH[i], SH[i + 1]]; return mix(a[1], b[1], (z - a[0]) / (b[0] - a[0])); };
const petal = (a, z) => 1 + 0.13 * sstep(0.1, 0.36, z) * (Math.abs(Math.cos(a * 4)) ** 0.7 - 0.5);
const curveOf = (f) => (u, v) => { const [z, r] = f(v), a = u * TAU, R = r * petal(a, z); return V3(Math.sin(a) * R, Math.cos(a) * R, z); };
const SQUEEZE = new THREE.CatmullRomCurve3([[0.055, 0], [0.08, 0.03], [0.14, 0.075], [0.178, 0.15], [0.15, 0.235], [0.08, 0.285], [0.001, 0.3]].map(([r, y]) => V3(r, y, 0)), false, 'centripetal').getPoints(12).map((p) => [Math.max(0, p.x), p.y]);
const inKey = [M(0x8a2c6a, { kind: 'gloss' }), M(0xffe25a, { kind: 'glow' })];

function setOn(group, on) { group.userData.on = on; group.getObjectByName('throat').traverse((o) => { if (o.isMesh) o.material = inKey[+!!on]; }); group.getObjectByName('halo').visible = on; }
function pose(group, k, t) {
  const N = (n) => group.getObjectByName(n), w = t / LOOP * TAU, horn = N('horn');
  horn.rotation.set(TILT + Math.sin(w * 13) * 0.05 * k, Math.sin(w * 17) * 0.05 * k, Math.sin(w * 20) * 0.13 * k); horn.scale.set(1 + k * 0.04, 1 + k * 0.04, 1 + k * 0.08);
  N('ball').scale.set(1 - k * 0.24, 1 - k * 0.24, 1 + k * 0.05);
  for (let i = 0; i < 3; i++) { const g = N('wave' + i), q = (((t / LOOP * 2 - i * 0.24) % 1) + 1) % 1; g.visible = k > 0.02; if (!g.visible) continue; const d = mix(0.5, 1.12, q); g.position.set(0, Y - Math.sin(TILT) * d, OZ + Math.cos(TILT) * d); g.scale.setScalar(mix(0.55, 1.25, q)); g.children[0].material.opacity = clamp(q * 8) * (1 - sstep(0.55, 1, q)); }
}

export default {
  id: 'logic_buzzer', label: 'Buzzer', family: 'Logic', size: [0.9, 1.2, 0.9],
  build(opts = {}) {
    const m = new Model(), E = enamel(), B = brass(), wood = honey(), on = !!opts.on;
    // stand: a pebble-shaped block of wood on a purple skirt, with a turned saddle
    m.add(loft([[0, 0.36, 0.31, 0, 3.4], [0.03, 0.4, 0.35, 0, 3.4], [0.1, 0.4, 0.35, 0, 3.4], [0.13, 0.36, 0.31, 0, 3.4]], { seg: 28, rings: 4 }), E, { tone: RUBBER });
    m.add(turnUV(loft([[0.1, 0.355, 0.305, 0, 3.4], [0.16, 0.36, 0.31, 0, 3.4], [0.23, 0.335, 0.285, 0, 3.2], [0.27, 0.27, 0.23, 0, 3]], { seg: 28, rings: 6 })), wood);
    for (const s of [-1, 1]) terminal(m, [s * 0.24, 0.24, -0.1]);
    m.add(turnUV(lathe([[0.17, 0.255], [0.16, 0.3], [0.09, 0.36], [0.085, 0.42], [0.13, 0.47], [0.135, 0.53], [0.115, 0.6], [0.07, 0.625], [0, 0.625]], { seg: 16, fillet: 0.025, steps: 1, cos: 0 })), wood, { shade: 1.12, p: [0, 0, OZ - 0.02] });
    // horn
    const h = m.node('horn', [0, Y, OZ], m.root, [TILT, 0, 0]), H = { in: h };
    m.add(flip(skinGrid(32, 7, curveOf((v) => { const z = mix(-0.02, MOUTH, v); return [z, bellR(z)]; }))), E, { ...H, tone: BELL, ao: false, shade: (x, y, z) => mix(1, 1.35, sstep(0, 0.3, z)) });
    m.add(dye(skinGrid(32, 6, curveOf((v) => { const z = mix(MOUTH, 0.12, v); return [z, bellR(z) - 0.015]; })), (x, y, z) => { const r = Math.hypot(x, y); return blend(BELL_IN, 0xff5f9e, clamp((1 - sstep(0.1, 0.27, r)) * 0.85 + (1 - Math.abs(Math.cos(Math.atan2(x, y) * 4))) * 0.55 * sstep(0.42, 0.2, r))); }), E, { ...H, ao: false });
    m.add(tube(Array.from({ length: 48 }, (_, i) => { const a = i / 48 * TAU, r = 0.42 * petal(a, MOUTH); return [Math.sin(a) * r, Math.cos(a) * r, MOUTH]; }), 0.034, undefined, { closed: true, seg: 6, rings: 36, up: V3(0, 0, 1) }), B, H);
    const loop = [[0, 0, 0.02], [0, 0, -0.08], [0.02, 0.05, -0.16], [0.05, 0.16, -0.16], [0.06, 0.225, -0.06], [0.06, 0.17, 0.04], [0.055, 0.06, 0.04], [0.035, -0.01, -0.06], [0, 0, -0.17], [0, 0, -0.23]];
    m.add(tube(loop, 0.042, undefined, { seg: 8, rings: 30 }), B, H);
    for (const z of [0.0, -0.19]) m.add(lathe([[0.04, -0.03], [0.095 - (z < 0 ? 0.02 : 0), -0.03], [0.095 - (z < 0 ? 0.02 : 0), 0.03], [0.04, 0.03]], { seg: 14, fillet: 0.015, steps: 1 }), B, { ...H, p: [0, 0, z], r: [Math.PI / 2, 0, 0] });
    const b = m.node('ball', [0, 0, -0.21], h);
    m.add(lathe(SQUEEZE, { seg: 20, fillet: 0, cos: -1 }), E, { in: b, ao: false, tone: RUBBER, r: [-Math.PI / 2, 0, 0] });
    const th = m.node('throat', [0, 0, 0.14], h); m.add(ball(0.115, 12, 8, 1, 1, 0.45), inKey[+on], { in: th, ao: false });
    const root = m.done();
    // sound rings: their own see-through paint, so each can fade alone
    for (let i = 0; i < 3; i++) { const g = new THREE.Group(); g.name = 'wave' + i; g.userData.node = true; g.rotation.x = TILT; const w = new THREE.Mesh(tube(Array.from({ length: 24 }, (_, j) => [Math.sin(j / 24 * TAU) * 0.4, Math.cos(j / 24 * TAU) * 0.4, 0]), 0.03, 0.018, { closed: true, seg: 5, rings: 28, up: V3(0, 0, 1) }), new THREE.MeshBasicMaterial({ color: [0xfff6d0, 0xffe680, 0xffd23a][i], transparent: true, depthWrite: false })); g.add(w); root.add(g); }
    halo(h, [0, 0, 0.32], 0.8, WARM, 0.6); setOn(root, on); pose(root, on ? 1 : 0, 0.3); return root;
  },
  setOn, pose,
  animate(group, t, opts = {}) { if (opts.on) pose(group, 0.72 + 0.28 * Math.cos(t / LOOP * TAU * 2), t); },
  variants: [{ label: 'Quiet', opts: {} }, { label: 'Sounding', opts: { on: true } }],
  hitbox: [
    { type: 'box', size: [0.8, 0.27, 0.7], pos: [0, 0, 0], note: 'solid stand' },
    { type: 'cylinder', size: [0.17, 0.4], pos: [0, 0.26, 0], note: 'solid saddle' },
    { type: 'box', size: [0.36, 0.44, 0.6], pos: [0, 0.4, -0.13], rot: [TILT, 0, 0], note: 'solid pipe and ball' },
    { type: 'box', size: [0.84, 0.84, 0.2], pos: [0, 0.37, 0.41], rot: [TILT, 0, 0], note: 'solid bell' },
  ],
  notes: 'A comic old motor-car horn on a wooden stand, with a squeeze ball at the back and a bell like a big pink flower. When its channel turns on the ball squeezes, the whole horn shakes, the throat lights up and sound rings fly out of the bell. The stand and the horn are solid, the rings are only for show.',
};
