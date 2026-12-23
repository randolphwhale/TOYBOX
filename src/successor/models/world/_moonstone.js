// Shared by the Ability Gate and the Ability Shrine: moonstone, verdigris copper, coral glow, and the ability emblems.
// One emblem function serves both pieces, so the picture on a gate is exactly the picture on the shrine that opens it.
import { THREE, M, C, V3, TAU, mix, lathe, extrude, tube, ball, ring, starPts, paint, softBlobs, tint, metreUV, smooth } from '../worldkit.js';

export const MOON = { blue: 0xa6d0ff, deep: 0x74a6f8, white: 0xfff6e2, copper: 0x6fdcaa, coral: 0xff7d6b, coralLight: 0xffb09a, night: 0x27348c, mid: 0x94c6fc };
export const moonstone = () => M(0xffffff, { tex: paint('moonstone', 256, 256, 2, (g, w, h) => { g.fillStyle = '#fdfcff'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 20, 26, 66, ['#a9b4e0', '#ffffff', '#e4d4e4'], 0.17); softBlobs(g, w, h, 8, 34, 4, 9, ['#b4bce0', '#ffffff'], 0.26); }), rim: 0.28, glow: 0.2, emissive: 0xfaf6f2 });
export const copper = () => M(MOON.copper, { tex: paint('verdigris', 128, 128, 1, (g, w, h) => { g.fillStyle = '#f4fbf6'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 6, 16, 12, 34, ['#ffffff', '#8fc8b8', '#ffd9b0'], 0.3); }), kind: 'gloss', reflect: 0.08, glow: 0.12, emissive: 0xc8f4e4, rim: 0.25 });
let EN; // toy enamel, a little brighter than the light allows, so an emblem still pops when the gate faces away from the sun
export const enamel = () => { if (!EN) { const a = M(0xffffff, { kind: 'gloss', reflect: 0.03, rim: 0.12 }); EN = a.clone(); EN.color.setScalar(1.45); EN.onBeforeCompile = a.onBeforeCompile; EN.customProgramCacheKey = a.customProgramCacheKey; } return EN; };
export const coralGlow = () => M(0xffffff, { kind: 'glow' });

// the abilities of the game (id -> name and colour), then the other things a gate can ask for
export const EMBLEMS = {
  double_jump: ['Cloudstep Boots', 0x5fc8ff], spring: ['Spring Heels', 0x9be15a], dash: ['Comet Dash', 0xff8a2a], wall_kick: ['Gripclaw Gloves', 0x2ec4a6], ground_pound: ['Anvil Drop', 0xf0674a],
  swim: ['Tidefins', 0x4f98ff], glide: ['Wisp Cape', 0xc8a8ff], grapple: ['Snaplash', 0x52d06a], phase: ['Veilstep', 0xdf72f2], shrink: ['Pocket Charm', 0xff7ab8], reveal: ['Truesight Lantern', 0xffd23f],
  key: ['Key', 0xffc53a], boss: ['Boss', 0xff5d73], shard: ['Shards', 0x7fe3ff], flag: ['Flag', 0xff9a4a], star: ['Anything else', 0xffd23f],
};
export const emblemColor = (id) => (EMBLEMS[id] || EMBLEMS.star)[1];

const HALF = Math.PI / 2, UPZ = V3(0, 0, 1);
// One relief, drawn on a disc of radius 1 whose face is z = 0. add(geometry, tone, [x, y, z], [rotation], scale)
const RELIEF = {
  double_jump({ slab, pill, line }, c) { // a tall boot stepping on a cloud, with a wing at the heel
    slab([[-0.16, -0.26, 0.08], [0.52, -0.26, 0.1], [0.62, 0.0, 0.18], [0.24, 0.16, 0.12], [0.2, 0.62, 0.07], [-0.22, 0.62, 0.07]], c, 0.3);
    slab([[-0.3, 0.46], [0.28, 0.46], [0.28, 0.7], [-0.3, 0.7]], C.white, 0.38, 0.08);
    slab([[-0.12, 0.0, 0.07], [-0.2, 0.26, 0.07], [-0.74, 0.5, 0.07], [-0.62, 0.26, 0.07], [-0.6, 0.14, 0.07], [-0.44, 0.04, 0.07], [-0.4, -0.08, 0.07]], 0xfff0c0, 0.36, 0.07);
    for (const [x, y, r] of [[-0.42, -0.46, 0.22], [-0.04, -0.42, 0.29], [0.4, -0.46, 0.24]]) pill(x, y, r * 1.12, r * 0.84, 0.26, C.white);
  },
  spring({ slab, line }, c) { // a shoe on a fat coil
    slab([[-0.42, 0.12, 0.06], [0.46, 0.12, 0.1], [0.5, 0.32, 0.15], [0.12, 0.46, 0.1], [0.08, 0.68, 0.07], [-0.4, 0.68, 0.07]], c, 0.28);
    slab([[-0.48, 0.02], [0.52, 0.02], [0.52, 0.17], [-0.48, 0.17]], C.white, 0.32, 0.06);
    const p = []; for (let i = 0; i <= 6; i++) p.push([(i % 2 ? 0.34 : -0.34), 0.0 - i * 0.095, i % 2 ? 0.1 : 0.08]);
    for (let i = 0; i < 6; i++) line([p[i], [0, (p[i][1] + p[i + 1][1]) / 2, i % 2 ? 0.06 : 0.17], p[i + 1]], 0.062, i % 2 ? 0xdfe8f4 : C.white);
    slab([[-0.42, -0.74], [0.42, -0.74], [0.42, -0.6], [-0.42, -0.6]], c, 0.3, 0.06);
  },
  dash({ slab, line, star }, c) { // a comet: a plump star with three streaks
    for (const [x, y, l, t] of [[0.06, 0.42, 0.62, c], [0.1, 0.12, 1.0, 0xffdc7a], [0.36, 0.0, 0.66, c]]) line([[x, y, 0.09], [x - l * 0.42, y - l * 0.4, 0.09], [x - l * 0.76, y - l * 0.7, 0.05]], (v) => mix(0.14, 0.03, v), t);
    star(0.27, 0.27, 0.46, 0xfff3c0, 0.24, 0.3);
  },
  wall_kick({ slab, pill, line }, c) { // a round glove with three claws
    for (const [x, a] of [[-0.3, 0.3], [0, 0], [0.3, -0.3]]) { slab([[-0.085, 0, 0.07], [0.085, 0, 0.07], [0.02, 0.4, 0.07], [-0.02, 0.4, 0.07]], C.white, 0.15, 0.02, [x * 1.3, 0.38 - Math.abs(x) * 0.25, 0], a); pill(x * 1.18, 0.26 - Math.abs(x) * 0.2, 0.17, 0.24, 0.24, c, -x); }
    pill(0, -0.08, 0.44, 0.36, 0.26, c); pill(0.46, -0.1, 0.13, 0.22, 0.2, c, -0.7);
    pill(0, -0.08, 0.27, 0.21, 0.33, 0xffd9a8); slab([[-0.36, -0.68], [0.36, -0.68], [0.32, -0.4], [-0.32, -0.4]], C.white, 0.34, 0.08);
  },
  ground_pound({ slab }, c) { // an anvil and the burst under it
    slab([[-0.74, 0.44, 0.07], [-0.4, 0.2, 0.1], [-0.2, 0.12, 0.08], [-0.16, -0.12, 0.08], [-0.42, -0.24, 0.07], [-0.42, -0.4, 0.07], [0.48, -0.4, 0.07], [0.48, -0.24, 0.07], [0.22, -0.12, 0.08], [0.26, 0.12, 0.08], [0.56, 0.22, 0.07], [0.56, 0.54, 0.07], [-0.4, 0.54, 0.07]], c, 0.3);
    slab([[-0.42, 0.44], [0.6, 0.44], [0.6, 0.6], [-0.42, 0.6]], C.white, 0.34, 0.05);
    for (const [x, a, l] of [[-0.5, 2.2, 0.24], [-0.24, 2.75, 0.24], [0.04, Math.PI, 0.26], [0.32, -2.75, 0.24], [0.58, -2.2, 0.24]]) slab([[-0.07, 0, 0.07], [0.07, 0, 0.07], [0.015, l, 0.01], [-0.015, l, 0.01]], C.yellow, 0.14, 0.02, [x, -0.47 + Math.abs(x - 0.04) * 0.1, 0], a);
  },
  swim({ slab, line }, c) { // a tail fin over two waves
    slab([[-0.09, -0.3, 0.07], [0.09, -0.3, 0.07], [0.13, 0.1, 0.1], [0.42, 0.26, 0.12], [0.68, 0.6, 0.07], [0.3, 0.62, 0.15], [0, 0.4, 0.07], [-0.3, 0.62, 0.15], [-0.68, 0.6, 0.07], [-0.42, 0.26, 0.12], [-0.13, 0.1, 0.1]], c, 0.28);
    for (const s of [-1, 1]) line([[s * 0.13, 0.2, 0.17], [s * 0.3, 0.34, 0.17], [s * 0.48, 0.52, 0.15]], 0.035, C.white);
    for (const [y, w, t] of [[-0.26, 0.7, C.white], [-0.5, 0.56, 0xbfe6ff]]) line(Array.from({ length: 9 }, (_, i) => [mix(-w, w, i / 8), y + (i % 2 ? 0.07 : -0.05), 0.14]), 0.07, t, 0.8, 16);
  },
  glide({ slab, line, pill }, c) { // a cape filled with wind
    slab([[-0.2, 0.46, 0.07], [-0.72, -0.34, 0.08], [-0.44, -0.3, 0.06], [-0.3, -0.52, 0.08], [-0.02, -0.38, 0.06], [0.2, -0.56, 0.08], [0.38, -0.32, 0.06], [0.72, -0.4, 0.08], [0.22, 0.46, 0.07]], c, 0.24);
    for (const x of [-0.3, 0, 0.32]) line([[x * 0.35, 0.36, 0.12], [x * 0.7, 0.02, 0.15], [x * 1.2, -0.3, 0.1]], 0.04, 0xefe2ff);
    line([[-0.3, 0.52, 0.12], [0, 0.42, 0.2], [0.3, 0.52, 0.12]], 0.12, C.white); pill(0, 0.42, 0.13, 0.13, 0.36, C.yellow);
  },
  grapple({ slab, line }, c) { // a springy vine that ends in a hook, with two leaves
    line([[-0.5, -0.62, 0.08], [-0.14, -0.5, 0.1], [0.06, -0.16, 0.1], [-0.02, 0.2, 0.1], [0.1, 0.52, 0.12], [0.42, 0.52, 0.12], [0.52, 0.22, 0.12], [0.34, 0.06, 0.12]], (v) => mix(0.13, 0.095, v), c, 1, 16);
    slab([[0.4, -0.12, 0.07], [0.5, 0.2, 0.07], [0.12, 0.14, 0.07]], C.white, 0.26, 0.03);
    for (const [x, y, a] of [[-0.02, -0.18, 1.15], [0.02, 0.06, -1.25]]) slab([[0, 0, 0.07], [0.17, 0.2, 0.12], [0, 0.5, 0.07], [-0.17, 0.2, 0.12]], 0xc8f58a, 0.16, 0.04, [x, y, 0], a);
  },
  phase({ slab, pill }, c) { // a little figure, half of it already behind the veil
    pill(-0.02, 0.36, 0.25, 0.25, 0.24, C.white); slab([[-0.36, -0.5, 0.08], [-0.02, -0.5, 0.07], [-0.02, 0.12, 0.07], [-0.2, 0.12, 0.1]], C.white, 0.24, 0.05);
    for (const [i, x] of [0.06, 0.29, 0.52].entries()) { const h = [0.72, 0.62, 0.42][i]; slab([[x - 0.09, -h, 0.06], [x + 0.09, -h + 0.08, 0.06], [x + 0.09, h, 0.06], [x - 0.09, h - 0.06, 0.06]], i % 2 ? tint(c, 0.12) : c, 0.4 - i * 0.06, 0.05); }
  },
  shrink({ slab, star }, c) { // four arrows squeezing a small star
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * HALF; slab([[0, -0.34, 0.03], [0.29, 0.0, 0.03], [0.11, 0.0, 0.01], [0.11, 0.24, 0.05], [-0.11, 0.24, 0.05], [-0.11, 0.0, 0.01], [-0.29, 0.0, 0.03]], c, 0.24, 0.035, [-Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0], a); }
    star(0, 0, 0.23, C.white, 0.18);
  },
  reveal({ slab, pill, line }, c) { // a lantern with an eye for a flame
    line([[-0.24, 0.46, 0.08], [-0.16, 0.7, 0.08], [0.16, 0.7, 0.08], [0.24, 0.46, 0.08]], 0.05, C.white);
    slab([[-0.3, 0.34, 0.07], [0.3, 0.34, 0.07], [0.16, 0.54, 0.06], [-0.16, 0.54, 0.06]], C.white, 0.34, 0.05); slab([[-0.32, -0.6], [0.32, -0.6], [0.32, -0.42], [-0.32, -0.42]], C.white, 0.34, 0.06);
    slab([[-0.26, -0.46, 0.07], [0.26, -0.46, 0.07], [0.36, -0.04, 0.2], [0.26, 0.38, 0.07], [-0.26, 0.38, 0.07], [-0.36, -0.04, 0.2]], c, 0.24, 0.05);
    slab([[-0.3, -0.04, 0.07], [0, -0.28, 0.2], [0.3, -0.04, 0.07], [0, 0.2, 0.2]], C.white, 0.34, 0.04); pill(0, -0.04, 0.1, 0.12, 0.38, MOON.night);
    for (const s of [-1, 1]) for (const a of [-0.45, 0, 0.45]) line([[s * (0.5 * Math.cos(a)), Math.sin(a) * 0.6 - 0.02, 0.05], [s * (0.72 * Math.cos(a)), Math.sin(a) * 0.86 - 0.02, 0.05]], 0.05, 0xffeaa0, 1, 1);
  },
  key({ slab, ringUp }, c) { ringUp(0, 0.34, 0.24, 0.1, c); slab([[-0.09, -0.62], [0.09, -0.62], [0.09, 0.14], [-0.09, 0.14]], c, 0.24, 0.05); for (const y of [-0.56, -0.28]) slab([[0, y], [0.34, y], [0.34, y + 0.17], [0, y + 0.17]], c, 0.2, 0.04); },
  boss({ slab, pill }, c) { slab([[-0.5, -0.4, 0.07], [0.5, -0.4, 0.07], [0.64, 0.34, 0.07], [0.3, 0.04, 0.07], [0, 0.54, 0.07], [-0.3, 0.04, 0.07], [-0.64, 0.34, 0.07]], C.yellow, 0.26); slab([[-0.52, -0.52], [0.52, -0.52], [0.52, -0.3], [-0.52, -0.3]], C.white, 0.32, 0.06); for (const [x, y] of [[-0.64, 0.38], [0, 0.6], [0.64, 0.38]]) pill(x, y, 0.1, 0.1, 0.18, c); pill(0, -0.1, 0.11, 0.13, 0.34, c); },
  shard({ slab }, c) { slab([[0, -0.68, 0.07], [0.4, -0.1, 0.07], [0.3, 0.36, 0.07], [0, 0.68, 0.07], [-0.3, 0.36, 0.07], [-0.4, -0.1, 0.07]], c, 0.34, 0.12); slab([[0, -0.46, 0.07], [0.17, -0.04, 0.07], [0, 0.44, 0.07], [-0.17, -0.04, 0.07]], C.white, 0.42, 0.06); },
  flag({ slab }, c) { slab([[-0.4, -0.66], [-0.24, -0.66], [-0.24, 0.66], [-0.4, 0.66]], C.white, 0.3, 0.06); slab([[-0.26, 0.0, 0.07], [0.1, 0.08, 0.1], [0.56, -0.04, 0.07], [0.42, 0.26, 0.07], [0.56, 0.54, 0.07], [0.1, 0.62, 0.1], [-0.26, 0.54, 0.07]], c, 0.22); },
  star({ star }, c) { star(0, -0.03, 0.66, c, 0.28); },
};
// Draws the whole medallion, centred on `p` in node `at`: copper hoop, night-blue enamel dish, relief on both faces.
export function emblem(m, id, { at, R = 0.6, p = [0, 0, 0], face = 0 } = {}) {
  const mat = enamel(), c = emblemColor(id), draw = RELIEF[id] || RELIEF.star, Z = 0.07;
  const O = { in: at, p, ao: true };
  const half = [[1.0, 0], [1.0, 0.2], [0.84, 0.2], [0.84, Z], [0, Z]], both = [...half.slice(1).map(([x, y]) => [x, -y]).reverse(), ...half.slice(1)];
  m.add(lathe(face ? half : both, { seg: 28, fillet: 0.07, steps: 1 }), mat, { ...O, r: [HALF, face < 0 ? Math.PI : 0, 0], order: 'YXZ', s: R });
  const L = m.items[m.items.length - 1].g, P = L.attributes.position, K = L.attributes.color, a = new THREE.Color(MOON.night), b = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.06); // dish and hoop share one mesh
  for (let i = 0; i < P.count; i += 3) { let r = 0; for (let j = 0; j < 3; j++) r += Math.hypot(P.getX(i + j) - p[0], P.getY(i + j) - p[1]) / 3 / R; const q = r > 0.825 ? b : a; for (let j = 0; j < 3; j++) K.setXYZ(i + j, q.r, q.g, q.b); }
  for (const f of face ? [face] : [1, -1]) {
    const add = (g, tone, q, r = [0, 0, 0], s = [1, 1, 1]) => { const k = g.clone(); k.applyMatrix4(new THREE.Matrix4().compose(V3(q[0], q[1], q[2] + Z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V3(...s))); m.add(k, mat, { ...O, r: [0, f > 0 ? 0 : Math.PI, 0], s: R, tone }); };
    const slab = (o, tone, h, bevel = 0.036, q = [0, 0, 0], a = 0) => add(extrude(o, h, { bevel: Math.min(bevel, 0.05, h * 0.4), round: 0.08, steps: 1, bseg: 1 }), tone, [q[0], q[1], h / 2 - 0.03], [0, 0, a]);
    draw({ add, slab,
      pill: (x, y, rx, ry, rz, tone, a = 0) => add(ball(1, 9, 6, rx, ry, rz), tone, [x, y, 0], [0, 0, a]),
      line: (pts, w, tone, h = 1, rings = 6) => add(tube(pts, w, typeof w === 'function' ? w : w * Math.max(h, 0.8), { seg: 5, rings, up: UPZ }), tone, [0, 0, 0]),
      ringUp: (x, y, r, w, tone) => add(ring(0, r, r, w, w, { n: 10, seg: 6, rings: 14 }), tone, [x, y, 0.08], [HALF, 0, 0]),
      star: (x, y, r, tone, h = 0.2, a = 0) => add(extrude(starPts(r, r * 0.56).map((q) => [...q, r * 0.2]), h, { bevel: Math.min(h * 0.4, r * 0.13), steps: 2, bseg: 1 }), tone, [x, y, h / 2], [0, 0, a]),
    }, c);
  }
}
// small pressed star, front only, base on z = 0
export function stud(R = 0.1, h = 0.05) { const o = starPts(R, R * 0.54), pos = []; for (let i = 0; i < 10; i++) { const a = o[i], b = o[(i + 1) % 10]; pos.push(a[0], a[1], -0.03, b[0], b[1], -0.03, b[0] * 0.8, b[1] * 0.8, h * 0.6, a[0], a[1], -0.03, b[0] * 0.8, b[1] * 0.8, h * 0.6, a[0] * 0.8, a[1] * 0.8, h * 0.6, a[0] * 0.8, a[1] * 0.8, h * 0.6, b[0] * 0.8, b[1] * 0.8, h * 0.6, 0, 0, h); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.85); }
