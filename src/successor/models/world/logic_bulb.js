// Light Bulb: a big pear of glass with a heart bent out of its own filament wire, screwed into a turned honey wood foot.
// Nodes: `glass`, `heart`, `halo`. setLit(group, on) swaps the light at once (the game blinks it with that); color = the channel colour.
import { Model, M, C, V3, THREE, lathe, tube, turnUV, mix } from '../worldkit.js';
import { honey, enamel, brass, terminal, halo, pale, WARM, CREAM } from './_logictoy.js';

const PEAR = new THREE.CatmullRomCurve3([[0.185, 0.5], [0.2, 0.58], [0.27, 0.7], [0.36, 0.86], [0.385, 1.0], [0.335, 1.17], [0.2, 1.285], [0.001, 1.32]].map(([r, y]) => V3(r, y, 0)), false, 'centripetal').getPoints(15).map((p) => [Math.max(0, p.x), p.y]);
const rAt = (y) => { for (let i = 1; i < PEAR.length; i++) if (y <= PEAR[i][1]) { const a = PEAR[i - 1], b = PEAR[i]; return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1])); } return 0; };
// one wire: up the left leg, round the heart, down the right leg
const HEART = [[-0.075, 0.55], [-0.05, 0.68], [-0.02, 0.76], [-0.1, 0.86], [-0.19, 0.97], [-0.19, 1.08], [-0.11, 1.14], [-0.03, 1.1], [0, 1.03], [0.03, 1.1], [0.11, 1.14], [0.19, 1.08], [0.19, 0.97], [0.1, 0.86], [0.02, 0.76], [0.05, 0.68], [0.075, 0.55]];
const glassMat = (c, on) => (on ? M(c, { kind: 'glass', opacity: 0.38, emissive: c, glow: 0.6, reflect: 0.05, rim: 1.2 }) : M(pale(c, 0.62), { kind: 'glass', opacity: 0.36, reflect: 0.4, rim: 2 }));
const wireMat = (c, on) => (on ? M(0xfffdf0, { kind: 'glow', opacity: 1 }) : M(0xff6a3a, { kind: 'gloss', glow: 0.3 }));

function setLit(group, on) {
  const c = group.userData.color, find = (n) => group.getObjectByName(n); group.userData.lit = on;
  for (const [n, f] of [['glass', glassMat], ['heart', wireMat]]) find(n).traverse((o) => { if (o.isMesh) o.material = f(c, on); });
  find('halo').visible = on;
}

export default {
  id: 'logic_bulb', label: 'Light Bulb Indicator', family: 'Logic', size: [0.8, 1.3, 0.8],
  build(opts = {}) {
    const m = new Model(), c = opts.color ?? WARM, paintC = opts.color ?? 0xff4a48, on = !!opts.on, E = enamel(), B = brass(), wood = honey();
    // turned foot, with an enamel band in the channel colour
    m.add(turnUV(lathe([[0, 0], [0.37, 0], [0.41, 0.05], [0.41, 0.1], [0.36, 0.115]], { seg: 24, fillet: 0.03, steps: 1, cos: 0.2 })), wood);
    m.add(lathe([[0.35, 0.09], [0.365, 0.13], [0.35, 0.185], [0.27, 0.235], [0.17, 0.255]], { seg: 24, fillet: 0.03, steps: 1, cos: 0 }), E, { tone: paintC });
    m.add(turnUV(lathe([[0.2, 0.24], [0.18, 0.3], [0.25, 0.345], [0.28, 0.385], [0.255, 0.425], [0, 0.43]], { seg: 24, fillet: 0.025, steps: 1, cos: 0.2 })), wood, { shade: 1.18 });
    for (const s of [-1, 1]) terminal(m, [s * 0.3, 0.195, 0], { r: [0, 0, -s * 0.35] });
    // brass screw cap: three fat threads
    m.add(lathe([[0.2, 0.42], [0.225, 0.435], [0.19, 0.46], [0.225, 0.485], [0.19, 0.51], [0.225, 0.535], [0.235, 0.57], [0.2, 0.585], [0, 0.575]], { seg: 20, fillet: 0.015, steps: 1, cos: 0 }), B);
    m.add(lathe([[0.1, 0.57], [0.085, 0.61], [0, 0.625]], { seg: 12, fillet: 0.02, steps: 1 }), E, { tone: CREAM });
    // the heart
    const h = m.node('heart', [0, 0.6, 0]);
    m.add(tube(HEART.map(([x, y]) => [x, y - 0.6, 0]), 0.04, undefined, { seg: 6, rings: 38, up: V3(0, 0, 1) }), wireMat(c, on), { in: h, ao: false });
    // glass, and two painted gleams on it
    const g = m.node('glass'), G = { in: g, ao: false, shadow: false };
    m.add(lathe(PEAR, { seg: 24, fillet: 0, cos: -1 }), glassMat(c, on), G);
    const sh = m.node('shine');
    const gleam = (a, y0, y1, w) => { const q = new THREE.PlaneGeometry(1, 1, 3, 6), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.5, y = mix(y0, y1, v), r = rAt(y) + 0.006, b = a + p.getX(i) * w * Math.sin(v * Math.PI) ** 0.55; p.setXYZ(i, Math.sin(b) * r, y, Math.cos(b) * r); } return q; };
    for (const [a, y0, y1, w] of [[0.8, 0.98, 1.2, 0.3], [0.86, 0.85, 0.94, 0.2], [-2.35, 0.98, 1.2, 0.3], [-2.29, 0.85, 0.94, 0.2]]) m.add(gleam(a, y0, y1, w), M(0xffffff, { kind: 'glow', opacity: 0.85 }), { in: sh, ao: false, shadow: false });
    const root = m.done(); root.userData.color = c;
    h.traverse((o) => { if (o.isMesh) o.renderOrder = 0.5; }); // after the halo, before the glass
    g.traverse((o) => { if (o.isMesh) o.renderOrder = 1; }); sh.traverse((o) => { if (o.isMesh) o.renderOrder = 2; });
    halo(root, [0, 0.98, 0], 1.75, c, 0.9).visible = on; root.userData.lit = on; return root;
  },
  setLit,
  animate(group, t, opts = {}) {
    if (!opts.on) return; if (opts.blink) { const lit = t % 1 < 0.62; if (lit !== group.userData.lit) setLit(group, lit); }
    const b = t % 1.2 / 1.2, beat = Math.exp(-(((b - 0.12) / 0.05) ** 2)) + 0.6 * Math.exp(-(((b - 0.32) / 0.06) ** 2)); // a heartbeat: lub, dub
    group.getObjectByName('heart').scale.set(1 + beat * 0.09, 1 + beat * 0.05, 1); const h = group.getObjectByName('halo'); h.scale.setScalar(h.userData.size * (1 + beat * 0.07));
  },
  variants: [{ label: 'Off', opts: {} }, { label: 'On', opts: { on: true } }, { label: 'Off, red channel', opts: { color: C.red } }, { label: 'On, red channel', opts: { on: true, color: 0xff4a3c } }, { label: 'On, blue channel', opts: { on: true, color: 0x3f9bff } }, { label: 'Blinking, green channel', opts: { on: true, blink: true, color: 0x3fd648 } }],
  hitbox: [
    { type: 'cylinder', size: [0.4, 0.22], pos: [0, 0, 0], note: 'solid foot' },
    { type: 'cylinder', size: [0.26, 0.6], pos: [0, 0.2, 0], note: 'solid stem' },
    { type: 'sphere', size: [0.37], pos: [0, 0.95, 0], note: 'solid glass' },
  ],
  notes: 'A big glass bulb whose filament wire is bent into a heart, on a turned wooden foot. The enamel band and the light take the colour of the channel. When it is on the glass fills with light and the heart beats. All of it is solid.',
};
