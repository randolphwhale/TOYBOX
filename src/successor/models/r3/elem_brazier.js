import { THREE, Model, V3, TAU, M, paint, lathe, extrude, rectPts, smooth, rng, clamp } from '../worldkit.js';
import { addFire, burn } from './_hazards_fire.js';
// Temple fire bowl: an eight-sided dark iron bowl with one thick rim, on a slim stem and a broad foot. Four short gold tabs clip over the rim.
// The coals and their bed are one mesh under `coals`. Lit and out differ only in its material and in the `flame` node being visible: see setLit().
const IRON = '#3e4669', BRASS = '#ffc23a';

// Turned iron with eight flat sides and a narrow bevel down each corner. A flat side faces front, back, left and right.
function octo(profile, bevel = 0.07) {
  const g = lathe(profile, { seg: 16, fillet: 0.014, steps: 1 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), k = Math.round(Math.atan2(x, z) / TAU * 16), side = Math.floor(k / 2);
    const a = (side + (k & 1 ? 0.5 - bevel : bevel - 0.5)) * TAU / 8, q = r * Math.cos(Math.PI / 8) / Math.cos(a - side * TAU / 8);
    p.setXYZ(i, Math.sin(a) * q, p.getY(i), Math.cos(a) * q);
  }
  return smooth(g.toNonIndexed(), 0.985);
}
// one plain lump of coal: a few flat faces. Its height picks the colour: hot where it lies in the embers, darker on top
function coal(r, seed) {
  const R = rng(seed), g = new THREE.DodecahedronGeometry(r, 0), p = g.attributes.position, uv = g.attributes.uv, v = V3();
  g.rotateX(R() * 3).rotateY(R() * 6).scale(1.2, 0.85, 0.9).rotateZ(R() * 0.6 - 0.3).rotateY(R() * 6);
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, clamp(0.5 + v.fromBufferAttribute(p, i).y / r * 0.5, 0.02, 0.98));
  g.computeVertexNormals(); return g;
}
const coalMat = (lit) => M(0xffffff, { tex: paint('brzCoal' + lit, 8, 64, 0, (g) => {
  const q = g.createLinearGradient(0, 64, 0, 0); for (const [t, c] of lit ? [[0, '#ff9f22'], [0.42, '#f4611a'], [0.8, '#a82e22'], [1, '#a82e22']] : [[0, '#23212f'], [1, '#5a5870']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, 8, 64);
}, { repeat: false }), rim: lit ? 0 : 0.3, glow: lit ? 0.7 : 0 });

export default {
  id: 'elem_brazier', label: 'Brazier', family: 'Hazards', size: [1.2, 1.6, 1.2],
  build(opts = {}) {
    const m = new Model(), lit = (opts.state || 'lit') === 'lit', col = { iron: IRON, brass: BRASS, ...(opts.palette || opts.$look?.palette) };
    const iron = M(col.iron, { kind: 'gloss', rim: 0.35, reflect: 0.05 }), gold = M(col.brass, { kind: 'gloss', reflect: 0.05, glow: 0.12 }), coals = m.node('coals');
    m.add(octo([[0, 0, 0], [0.48, 0], [0.48, 0.1], [0.14, 0.22, 0], [0.095, 0.76, 0]]), iron);
    m.add(octo([[0.09, 0.72, 0], [0.24, 0.74, 0], [0.54, 1.03, 0]]), iron, { shade: 1.3 });
    m.add(octo([[0.5, 1.02, 0], [0.62, 1.02], [0.62, 1.2], [0.5, 1.2], [0.47, 1.08, 0]]), iron);
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4; m.add(smooth(extrude(rectPts(0.115, 0.25), 0.13, { bevel: 0.014, round: 0, bseg: 1 }), 0.95), gold, { p: [Math.sin(a) * 0.55, 1.11, Math.cos(a) * 0.55], r: [0, a, 0] }); }
    const bed = lathe([[0.5, 1.09, 0], [0, 1.13, 0]], { seg: 8 }); bed.rotateY(TAU / 16); bed.attributes.uv.array.fill(0.03); m.add(bed, coalMat(lit), { in: coals, ao: false });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 5 + 0.3, d = i < 5 ? 0.265 : 0; m.add(coal([0.18, 0.15, 0.17, 0.19, 0.15, 0.17][i], 3 + i), coalMat(lit), { in: coals, p: [Math.sin(a) * d, i < 5 ? 1.2 : 1.16, Math.cos(a) * d], ao: false }); }
    addFire(m, { style: 'lantern', p: [0, 1.14, 0], r: 0.42, h: 1.15, glow: { r: 1.5, y: -1.14 } });
    const g = m.done({ ao: 0.35 }); setLit(g, lit); return g;
  },
  animate(group, t) { const f = group.getObjectByName('flame'); if (f?.visible) burn(f, t); },
  variants: [{ label: 'Lit', opts: { state: 'lit' } }, { label: 'Out', opts: { state: 'out' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.46, 0.2], pos: [0, 0, 0], note: 'foot, solid' }, { type: 'cylinder', size: [0.13, 0.54], pos: [0, 0.2, 0], note: 'stem, solid' }, { type: 'cylinder', size: [0.4, 0.28], pos: [0, 0.74, 0], note: 'underside of the bowl, solid' }, { type: 'cylinder', size: [0.6, 0.2], pos: [0, 1.02, 0], note: 'rim, solid: stand on it when it is out' },
    ...((o.state || 'lit') === 'lit' ? [{ type: 'cylinder', size: [0.36, 0.75], pos: [0, 1.22, 0], sensor: true, hurts: true, note: 'fire, only while lit' }] : [])],
  palette: [{ key: 'iron', label: 'Iron', design: IRON, shades: [] }, { key: 'brass', label: 'Gold', design: BRASS, shades: [] }],
  blurb: 'The dark iron fire bowl of the old model, with its slim stem, broad foot and four gold tabs. A few big coals glow under a real flame when it is lit, and turn dark when it is out.',
  notes: 'An eight-sided iron bowl with one thick rim, a slim stem, a broad foot and four short gold tabs. Lit, the coals glow and the flame stands over them; out, the coals are dark and there is no flame. The iron is solid and only the fire hurts.',
};
// Light it or put it out: swaps the paint of the coals and shows or hides the `flame` node.
export function setLit(group, lit) {
  lit = !!lit; group.getObjectByName('coals')?.traverse((o) => { if (o.isMesh) o.material = coalMat(lit); });
  const f = group.getObjectByName('flame'); if (f) f.visible = lit;
}
