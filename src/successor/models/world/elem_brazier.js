// Brazier: a generous hammered bronze fire bowl on three curled legs. Lit or out.
import { Model, M, THREE, TAU, mats, lathe, loft, ring, ball, tube, lump, extrude, sstep, rng } from '../worldkit.js';
import { addFire, animateFire } from './_fire.js';

const BRONZE = 0xffa85c, RIM_Y = 1.17;
export default {
  id: 'elem_brazier', label: 'Brazier', family: 'Hazards', size: [1.2, 1.6, 1.2],
  build(opts = {}) {
    const m = new Model(), lit = (opts.state || 'lit') === 'lit', bronze = M(BRONZE, { kind: 'metal', reflect: 0.3, glow: 0.16 }), dark = M(0x7a8fc4, { kind: 'metal', reflect: 0.25 }), brass = mats.brass(), teal = mats.paint(0x18b8a4);
    // bowl: hammer marks are real shallow dents, staggered row by row
    const dent = (u, v, y) => { const row = Math.floor((y - 0.74) / 0.085), f = (y - 0.74) / 0.085 - row; return 1 - 0.04 * Math.pow(Math.abs(Math.sin((u * 12 + (row & 1) * 0.5) * Math.PI)), 0.8) * Math.sin(f * Math.PI); };
    m.add(loft([[0.7, 0.13, 0.13], [0.74, 0.3, 0.3], [0.84, 0.46, 0.46], [0.97, 0.54, 0.54], [1.12, 0.555, 0.555]], { seg: 36, rings: 10, f: dent }), bronze);
    m.add(lathe([[0.555, 1.1], [0.62, 1.12, 0.03], [0.625, 1.19, 0.035], [0.54, 1.2, 0.03], [0.48, 1.12, 0.05], [0.4, 1.04], [0, 1.02]], { seg: 28, steps: 1, cos: 0.2 }), brass);
    m.add(ring(1.02, 0.555, 0.555, 0.02, 0.055, { rings: 30, seg: 6, square: 4 }), teal);
    for (let i = 0; i < 9; i++) { const a = (i + 1) / 10 * TAU; m.add(ball(0.034, 6, 4, 1, 1, 0.7), brass, { p: [Math.sin(a) * 0.575, 1.02, Math.cos(a) * 0.575], r: [0, a, 0] }); }
    // little enamel fire badge on the front, worn like a buckle
    m.add(lathe([[0.14, 0], [0.15, 0.045, 0.02], [0.115, 0.06, 0.015], [0.105, 0.045], [0, 0.045]], { seg: 16, steps: 1 }), brass, { p: [0, 1.0, 0.55], r: [Math.PI / 2 + 0.12, 0, 0] });
    m.add(extrude([[0, -0.085, 0.05], [0.07, -0.06, 0.04], [0.07, 0.02, 0.04], [0.03, 0.06, 0.03], [0.035, 0.12, 0.004], [-0.04, 0.07, 0.04], [-0.075, 0.0, 0.04], [-0.065, -0.06, 0.04]], 0.05, { bevel: 0.015, bseg: 1, steps: 2 }), mats.paint(0xff5a1e), { p: [0, 1.0, 0.612], r: [0.12, 0, 0], s: 1.05 });
    // curled legs: scroll out at the shoulder, in at the knee, and roll up at the foot
    for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3 * TAU, r = [0, a, 0];
      m.add(tube([[0, 0.85, 0.46], [0, 0.76, 0.5], [0, 0.6, 0.41], [0, 0.4, 0.27], [0, 0.21, 0.31], [0, 0.085, 0.44], [0, 0.1, 0.555], [0, 0.2, 0.55], [0, 0.2, 0.47]], (v) => 0.1 - 0.03 * v, (v) => 0.085 - 0.025 * v, { seg: 8, rings: 21, up: new THREE.Vector3(0, 0, 1) }), dark, { r });
      m.add(ball(0.075, 9, 6, 1, 1, 0.9), dark, { p: [Math.sin(a) * 0.48, 0.2, Math.cos(a) * 0.48], r });
      m.add(ball(0.1, 10, 7, 1, 1, 0.8), brass, { p: [Math.sin(a) * 0.51, 0.85, Math.cos(a) * 0.51], r }); // round knob where the leg meets the bowl
    }
    m.add(ring(0.4, 0.23, 0.23, 0.035, 0.035, { rings: 20, seg: 6 }), brass);
    m.add(lathe([[0, 0.5], [0.05, 0.53, 0.02], [0.09, 0.6, 0.04], [0.06, 0.66, 0.02], [0.15, 0.7, 0.02], [0.15, 0.76]], { seg: 9, steps: 1 }), brass);
    // coals
    const R = rng(4), c = new THREE.Color(), hot = new THREE.Color(0xff7418), ash = new THREE.Color(0x5c2c3a);
    const ember = (g) => { const p = g.attributes.position, n = g.attributes.normal, o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { c.copy(hot).lerp(ash, sstep(-0.1, 0.75, n.getY(i))).multiplyScalar(0.9 + 0.35 * Math.max(0, n.getY(i))); o.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); return g; };
    const mat = lit ? mats.glow(0xffffff) : M(0xffffff), put = (g, o) => m.add(lit ? ember(g) : g, mat, { ...o, tone: lit ? null : o.tone, ao: !lit });
    m.add(lump(0.46, { amp: 0.05, sq: 0.22, detail: 1 }), mat, { p: [0, 1.06, 0], tone: lit ? 0xff7a18 : 0x8a8496, ao: !lit });
    for (let i = 0; i < 12; i++) { const a = i * 2.4, d = i < 3 ? 0.12 : 0.33, s = 0.105 + R() * 0.035; put(lump(s, { amp: 0.16, f: 3, seed: i + 1, detail: 1, sq: 0.8 }), { p: [Math.sin(a) * d, i < 3 ? 1.2 : 1.16, Math.cos(a) * d], r: [0, R() * 6, 0], tone: [0x55506a, 0x635c74, 0x4a4660][i % 3] }); }
    if (lit) addFire(m, 'bowl', { name: 'flame', p: [0, 1.12, 0], r: 0.46, h: 0.95, detail: 0.85 });
    return m.done();
  },
  animate(group, t) { animateFire(group, t); },
  variants: [{ label: 'Lit', opts: { state: 'lit' } }, { label: 'Out', opts: { state: 'out' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.6, 0.75], note: 'legs, solid' }, { type: 'cylinder', size: [0.62, 0.46], pos: [0, 0.74, 0], note: 'bowl, solid' },
    ...((o.state || 'lit') === 'lit' ? [{ type: 'cylinder', size: [0.42, 0.85], pos: [0, 1.2, 0], sensor: true, hurts: true, note: 'fire, only while lit' }] : [])],
  notes: 'A hammered bronze bowl with an enamel band and a small fire badge, on three curled iron legs. Lit, the coals glow and a plump curled flame licks above the rim; out, only cold grey coals are left. The bowl and legs are solid now, and only the fire hurts.',
};
