// Push Block: a little temple guardian carved from one heavy stone cube. Brass ring in the mouth, arrows on top.
// Nodes: lids (scale.y: 0.22 calm, 1 shut, 0.12 wide), ringF / ringB / ringL / ringR (rotation.x 0 hanging, up to -1.2 when the hero pulls).
import { Model, TAU, tube, circlePts, clamp, ball } from '../worldkit.js';
import { T, stoneMat, glossMat, brassMat, carved, chipped, inlay, guardian } from './_pztoy.js';

const W = 1.92, H = 1.6, IN = 0.13, FACE = W / 2 - IN; // the ring and the face stay inside the block, so blocks can touch
const SIDES = [['ringF', 0], ['ringR', Math.PI / 2], ['ringB', Math.PI], ['ringL', -Math.PI / 2]];
const arrow = [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [0.28, 0.1], [0.04, 0.38], [-0.04, 0.38], [-0.28, 0.1], [-0.1, 0.1]];

export default {
  id: 'pz_block', label: 'Push Block', family: 'Puzzle', size: [2, 1.6, 2],
  build(opts = {}) {
    const m = new Model(), stone = stoneMat(), gloss = glossMat(), brass = brassMat();
    const panel = [[0.17, 0.2, 0], [0.2, 0.18, IN * 0.55], [0.215, 0.17, IN, 0xffe6c4]], top = [[0.17, 0.22, 0], [0.2, 0.2, 0.05, T.plumDeep], [0.21, 0.19, 0.06, T.plum]];
    m.add(chipped(carved(W, H, W, 0.14, { 'z+': panel, 'z-': panel, 'x+': panel, 'x-': panel, 'y+': top }), [[-W / 2, H, W / 2, 0.165], [W / 2, 0, W / 2, 0.16], [W / 2, H, -W / 2, 0.18], [-W / 2, 0, -W / 2, 0.165]]), stone, { tone: T.cream });
    // the four ways it can go: a cross of grooves with an arrow at each end
    const c = 0.19, e = 0.73; m.add(inlay([[c, -e], [c, -c], [e, -c], [e, c], [c, c], [c, e], [-c, e], [-c, c], [-e, c], [-e, -c], [-c, -c], [-c, -e]], 0.012, { round: 0.09, bevel: 0.01 }), stone, { p: [0, H - 0.06, 0], r: [-Math.PI / 2, 0, 0], tone: T.plumDeep });
    for (const [, a] of SIDES) m.add(inlay(arrow, 0.055, { round: 0.045, bevel: 0.025 }), gloss, { p: [Math.sin(a) * 0.3, H - 0.06, Math.cos(a) * 0.3], r: [-Math.PI / 2, a + Math.PI, 0], order: 'YXZ', tone: T.jade });
    m.add(inlay(circlePts(0.16, 16), 0.05, { bevel: 0.03 }), brass, { p: [0, H - 0.06, 0], r: [-Math.PI / 2, 0, 0] });
    for (const [name, a] of SIDES) {
      const sx = Math.sin(a), sz = Math.cos(a), at = (x, y, z) => [sx * z + sz * x, y, sz * z - sx * x], front = name === 'ringF', y = front ? 0.57 : 0.86;
      const ring = m.node(name, at(0, y, FACE + 0.05), m.root); ring.rotation.set(0, a, 0, 'YXZ');
      const R = front ? 0.19 : 0.25; m.add(tube(Array.from({ length: 12 }, (_, i) => [Math.sin(i / 12 * TAU) * R, -R + Math.cos(i / 12 * TAU) * R, 0]), 0.042, 0.042, { closed: true, seg: 6, rings: 16 }), brass, { in: ring });
      if (front) continue;
      m.add(inlay(circlePts(0.4, 20, 0, -0.06), 0.03, { bevel: 0.025 }), gloss, { p: at(0, y, FACE), r: [0, a, 0], tone: T.jade, ao: false });
      m.add(inlay([[-0.15, -0.1], [0.15, -0.1], [0.15, 0.13], [-0.15, 0.13]], 0.12, { round: 0.06, bevel: 0.035 }), stone, { p: at(0, y, FACE), r: [0, a, 0], tone: T.cream });
    }
    guardian(m, { p: [0, 0.83, FACE], s: 1, stone, gloss, tone: T.cream, lid: opts.pulled ? 0.12 : 0.22 });
    // a round nose, and a big smile that holds the ring
    m.add(ball(0.13, 12, 8, 1.15, 0.9, 0.85), stone, { p: [0, 0.84, FACE + 0.01], tone: T.cream });
    m.add(inlay([[-0.46, 0.13], [-0.36, -0.02], [-0.16, -0.12], [0.16, -0.12], [0.36, -0.02], [0.46, 0.13], [0.3, 0.075], [0, 0.03], [-0.3, 0.075]], 0.03, { round: 0.05, bevel: 0.015 }), gloss, { p: [0, 0.6, FACE], tone: T.plumDeep });
    const g = m.done({ ao: 0.34 }); g.userData.pulled = !!opts.pulled; return g;
  },
  animate(g, t, opts = {}) {
    const k = t % 4.2, b = Math.sin(clamp((k - 3.7) / 0.28) * Math.PI), base = opts.pulled ? 0.12 : 0.22; g.getObjectByName('lids').scale.y = base + (1 - base) * b;
    SIDES.forEach(([n], i) => { const r = g.getObjectByName(n); r.rotation.x = opts.pulled && n === 'ringF' ? -1.1 + Math.sin(t * 7) * 0.05 : 0; });
  },
  variants: [{ label: 'Resting', opts: {} }, { label: 'Ring pulled', opts: { pulled: true } }],
  hitbox: [{ type: 'box', size: [W, H, W], note: 'solid, stand on it, fills one 2 m cell' }],
  notes: 'A heavy little temple guardian carved from one stone cube. The four jade arrows on top say it goes all four ways, and the brass rings on every side say it can be grabbed and pulled too. The front one is held in its mouth, and it blinks now and then. Solid, and flat enough on top to stack.',
};
