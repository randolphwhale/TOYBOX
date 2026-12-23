// Floor Lamp: a big soft pleated shade, a little crooked like a favourite hat, on a fat turned-wood stand. Pull the bead to switch it.
// Nodes: `shade` (pivot at the top of the stand), `cord` (pivot under the shade). opts: state 'on' | 'off', color = the shade's cloth.
import { Model, THREE, mats, M, C, V3, TAU, lathe, tube, ring, ball, skinGrid, paint, rng, extrude, heartPts, mix } from '../worldkit.js';

const ROSE = 0xff6f91, BLUE = 0x6f9bff, MINT = 0x7fd98a, N = 14;                 // N pleats and scallops
const TOP = 1.2, H = [-0.05, 0.44];                                             // shade pivot; hem and top of the shade above it
const R = [[0, 0.325], [0.1, 0.303], [0.4, 0.288], [0.7, 0.24], [0.9, 0.175], [1, 0.155]]; // a soft bell: flared hem, round shoulders
const rad = (v) => { let i = 0; while (i < R.length - 2 && v > R[i + 1][0]) i++; const [a, b] = [R[i], R[i + 1]]; return mix(a[1], b[1], (v - a[0]) / (b[0] - a[0])); };
const honey = () => paint('floor_lamp_wood', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); const q = rng(4); for (let i = 0; i < 8; i++) { const y = (i + q() * 0.6) * h / 8; g.strokeStyle = `rgba(190,110,50,${0.1 + q() * 0.12})`; g.lineWidth = 3 + q() * 5; g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin(x / w * TAU + i) * 2.5); g.stroke(); } }); // turned grain runs round the stand
const crease = (u) => Math.abs(Math.sin(u * Math.PI * N));                       // 0 in a fold, 1 on a pleat
const hemY = (u) => -0.035 * Math.pow(crease(u), 0.7);
const skin = (u, v, out = 0) => { const a = u * TAU, r = rad(v) * (1 - 0.055 * (1 - crease(u)) * mix(1, 0.6, v)) + out; return V3(Math.sin(a) * r, mix(H[0], H[1], v) + hemY(u) * (1 - v), Math.cos(a) * r); };

function pose(group, t) {
  const c = group.getObjectByName('cord'); if (c) c.rotation.set(Math.sin(t * TAU / 3) * 0.06, 0, Math.sin(t * TAU / 3 + 0.8) * 0.11);
}

export default {
  id: 'home_f_base_floor_lamp', label: 'Floor Lamp', family: 'Furniture', size: [0.5, 1.7, 0.5],
  build(opts = {}) {
    const lit = opts.state !== 'off', col = new THREE.Color(opts.color ?? ROSE).getHex();
    const m = new Model(), wood = M(0xf5ac58, { tex: honey(), kind: 'gloss', reflect: 0.03, glow: 0.1, emissive: 0xc07030 }), brass = M(0xffc24a, { kind: 'metal', reflect: 0.35, glow: 0.1 });
    // stand: bun foot, then vase, bead and long taper, turned from one piece
    m.add(lathe([[0.19, 0], [0.25, 0.025, 0.03], [0.26, 0.085, 0.045], [0.205, 0.145, 0.05], [0.1, 0.155, 0.02], [0.08, 0.175]], { seg: 24, steps: 3 }), wood);
    m.add(ring(0.172, 0.09, 0.09, 0.026, 0.024, { seg: 6, rings: 18 }), brass);
    m.add(lathe([[0.06, 0.15], [0.065, 0.19, 0.03], [0.13, 0.34, 0.1], [0.05, 0.53, 0.06], [0.05, 0.56, 0.02], [0.092, 0.6, 0.03], [0.05, 0.64, 0.02], [0.068, 0.82, 0.1], [0.045, 1.1]], { seg: 14, steps: 3 }), wood);
    m.add(lathe([[0.03, 1.06], [0.06, 1.08, 0.015], [0.06, 1.12, 0.015], [0.03, 1.16], [0.03, 1.3]], { seg: 12, steps: 1 }), brass);
    // shade
    const S = m.node('shade', [0, TOP, 0], undefined, [0.03, 0, -0.07]), I = { in: S };
    const cloth = lit ? M(0xffffff, { kind: 'glow', tex: 'paint', side: THREE.DoubleSide }) : M(col, { tex: 'paint', side: THREE.DoubleSide, glow: 0.24 });
    // lit cloth is painted, not lit: pale and warm round the bulb, the true colour towards the shoulders, deeper in the folds
    const deep = new THREE.Color(col).multiplyScalar(0.9), hot = new THREE.Color(col).lerp(new THREE.Color(0xffefb4), 0.8);
    const lamplight = (g) => { const p = g.attributes.position, o = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const v = (p.getY(i) - H[0]) / (H[1] - H[0]); c.copy(deep).lerp(hot, Math.exp(-(((v - 0.34) / 0.33) ** 2))).toArray(o, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); return g; };
    const CR = 0xfff1d6, cream = M(0xffffff, { tex: 'cloth', glow: lit ? 0.22 : 0.05, emissive: 0xffc878 });
    const bell = skinGrid(N * 4, 8, (u, v) => skin(u, v)); m.add(lit ? lamplight(bell) : bell, cloth, { ...I, ao: false, shade: (x, y, z) => { const u = Math.atan2(x, z) / TAU; return mix(0.76, 1.08, crease(u)) ; } });
    const rim = (v, w) => tube(Array.from({ length: N * 4 }, (_, i) => skin(i / N / 4, v, 0.004)), w, w, { closed: true, seg: 5, rings: N * 4 });
    m.add(rim(0, 0.022), cream, { ...I, tone: CR, ao: false }); m.add(rim(1, 0.02), cream, { ...I, tone: CR, ao: false });
    // glowing bulb with its brass spider, seen from above and below
    m.add(ball(0.095, 12, 8, 1, 1.15, 1), M(lit ? 0xfff0b8 : 0xe8f2f6, { kind: lit ? 'glow' : 'gloss' }), { ...I, p: [0, 0.2, 0], ao: false });
    m.add(tube([[-0.16, 0.41, 0], [0, 0.425, 0], [0.16, 0.41, 0]], 0.014, 0.014, { seg: 5, rings: 4 }), brass, I);
    m.add(lathe([[0.02, 0.3], [0.03, 0.42, 0.01], [0.022, 0.45, 0.01], [0.05, 0.485, 0.03], [0, 0.535]], { seg: 10, steps: 2 }), brass, I);
    // mended with a heart
    { const a = -0.5, p = skin(a / TAU, 0.42, 0.006); m.add(extrude(heartPts(0.13, 20), 0.03, { bevel: 0.01, bseg: 1, round: 0 }), cream, { ...I, tone: new THREE.Color(col).offsetHSL(0, 0.05, -0.12).getHex(), p: p.toArray(), r: [-0.29, a, 0.18], ao: false }); }
    // pull cord
    const K = m.node('cord', [0.17, TOP - 0.0, 0.17]);
    m.add(tube([[0, 0.06, 0], [0, -0.2, 0]], 0.009, 0.009, { seg: 5, rings: 1, up: V3(0, 0, 1) }), brass, { in: K });
    m.add(ball(0.05, 10, 7), brass, { in: K, p: [0, -0.25, 0] }); m.add(lathe([[0.03, -0.215], [0.028, -0.19, 0.01], [0, -0.175]], { seg: 8, steps: 1 }), brass, { in: K, tone: 0xffdcae });
    const g = m.done(); g.traverse((o) => { if (o.isMesh && o.material === cloth) o.castShadow = true; }); pose(g, 0.6); return g;
  },
  animate: pose,
  variants: [{ label: 'Rose, on', opts: { state: 'on', color: ROSE } }, { label: 'Rose, off', opts: { state: 'off', color: ROSE } }, { label: 'Blueberry, on', opts: { state: 'on', color: BLUE } }, { label: 'Mint, on', opts: { state: 'on', color: MINT } }],
  hitbox: [
    { type: 'cylinder', size: [0.26, 0.15], pos: [0, 0, 0], note: 'foot' },
    { type: 'cylinder', size: [0.11, 1.0], pos: [0, 0.14, 0], note: 'stand' },
    { type: 'cylinder', size: [0.31, 0.52], pos: [0.01, 1.14, 0], note: 'shade' },
  ],
  notes: 'A cosy floor lamp: a big pleated shade with a scalloped hem, worn slightly crooked, on a fat turned wooden stand. A heart patch shows where somebody mended it, and a brass bead swings on the pull cord. The foot, stand and shade are solid, and the shade can be any colour.',
};
