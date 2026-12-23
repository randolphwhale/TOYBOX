// Wave spawn point: a torn-paper monster face lying in the grass. It dozes with its teeth shut; when a wave comes the eyes pop
// open and the teeth slide back under the lips to show the burrow. Nodes: face, eyeL/R, lidL/R, teethTop, teethLow, peek.
import { Model, THREE, mats, M, C, V3, TAU, clamp, mix, sstep, tube, ball, extrude, skinGrid, paint, rng, picture, } from '../worldkit.js';
import { front, rig, settle } from './_waves.js';

const LOOK = {
  small: { skin: 0x9a62ee, dark: 0x6b3cc4, light: 0xc79bff, lip: 0xff7fa6, eye: 0xffe23a, horn: 0xfff0d2 },
  boss: { skin: 0xf0403c, dark: 0xb3202f, light: 0xff8a5a, lip: 0xffb03a, eye: 0xfff04a, horn: 0xfff0d2 },
};
const FLOOR = [-Math.PI / 2, 0, 0], MW = 0.68, CZ = 0.33;
const zTop = (x) => 0.15 - 0.17 * (x / MW) ** 2, zLow = (x) => 0.7 - 0.72 * (x / MW) ** 2, zMid = (x) => (zTop(x) + zLow(x)) / 2;
const mouth = (u) => { const a = u * TAU, x = Math.sin(a) * MW, c = Math.cos(a), k = Math.sign(c) * Math.pow(Math.abs(c), 0.85); return [x, zMid(x) + (k > 0 ? zLow(x) - zMid(x) : zMid(x) - zTop(x)) * (Math.abs(c) < 1e-6 ? 0 : k > 0 ? 1 : -1) * 1]; };

// ragged round outline of the paper, by direction (0 = front, chin)
const rag = (a) => { const k = (a / TAU * 15) % 1, tooth = 1 - Math.abs(k * 2 - 1); return 0.865 + 0.085 * Math.pow(tooth, 0.8) + 0.02 * Math.sin(a * 3 + 1); };
// crumpled craft paper: big soft folds and a few crayon hairs. 1 m
const craft = () => paint('spawn-craft', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#f7f3fa'; g.fillRect(0, 0, w, h); const R = rng(6); g.lineCap = 'round';
  for (let i = 0; i < 60; i++) { const x = R() * w, y = R() * h, a = R() * TAU, l = 8 + R() * 14; g.strokeStyle = R() < 0.6 ? 'rgba(70,30,120,0.13)' : 'rgba(255,255,255,0.55)'; g.lineWidth = 4 + R() * 3; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke(); } }
});

function pose(g, t, opts = {}) {
  const N = (n) => g.getObjectByName(n), st = opts.state || 'waiting';
  // open 0..1; the "opening" state plays the whole thing in a 3.2 s loop: doze, eyes pop, gulp open, shut
  const c = (t / 3.2) % 1, k = opts.open ?? (st === 'open' ? 1 : st === 'opening' ? sstep(0.12, 0.24, c) * (1 - sstep(0.78, 0.9, c)) : 0);
  const eye = st === 'opening' ? sstep(0.03, 0.09, c) * (1 - sstep(0.86, 0.96, c)) : k, over = st === 'opening' ? Math.sin(clamp((c - 0.12) / 0.3) * TAU * 1.5) * Math.exp(-clamp((c - 0.12) / 0.3) * 4) * 0.12 : 0;
  const breath = Math.sin(t * TAU * 0.3125), f = N('face'); f.scale.set(1 - 0.02 * over * 4, 1 + 0.05 * breath * (1 - k) + over, 1 + 0.05 * over);
  const chat = k > 0.9 ? 0.012 * Math.sin(t * TAU * 1.25) : 0, snore = 0.012 * (1 + breath) * (1 - k);
  const T = N('teethTop').position, B = N('teethLow').position; T.z = -(0.25 * k + chat + snore * 0.5); B.z = 0.12 * k + chat + snore; B.y = -0.035 * k;
  for (const s of ['L', 'R']) { const blink = eye > 0.9 && (t % 1.6) > 1.48 ? 0.75 : 0; const q = eye * (1 - blink), l = N('lid' + s); l.rotation.x = -0.36 + 0.2 * q; l.scale.setScalar(mix(1, 0.84, q)); /* the lid slips back inside the eyeball */ }
  const p = N('peek'); p.scale.set(1, 1, 1).multiplyScalar(Math.max(0.001, sstep(0.55, 1, k))); p.position.x = 0.07 * Math.sin(t * TAU * 0.3125); p.scale.z *= (t % 3.2) > 1.9 && (t % 3.2) < 2.02 ? 0.15 : 1;
}

export default {
  id: 'wave_spawn_point', label: 'Wave Spawn Point', family: 'Waves, stickers and boxes', size: [2, 0.2, 2],
  build(opts = {}) {
    const L = LOOK[opts.boss ? 'boss' : 'small'], m = new Model(), paper = M(0xffffff, { tex: craft() }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03 }), face = m.node('face');
    const S = 75, ro = (u, k) => { const [mx, mz] = mouth(u), a = Math.atan2(mx, mz - CZ), dx = Math.sin(a), dz = Math.cos(a), b = CZ * dz, R = 0.9, t = -b + Math.sqrt(b * b - CZ * CZ + R * R), X = dx * t, Z = CZ + dz * t, q = rag(Math.atan2(X, Z) + TAU) * k / R; return [mx, mz, X * q, Z * q]; };
    // white torn edge of the paper sheet, under the skin
    m.add(skinGrid(S, 3, (u, v) => { const [mx, mz, X, Z] = ro(u, 1.055), k = [0.7, 0.97, 1, 1][Math.round(v * 3)]; return V3(mix(mx, X, k), [0.032, 0.032, 0.018, 0][Math.round(v * 3)], mix(mz, Z, k)); }), paper, { in: face, tone: 0xffffff, shade: 1.1, ao: false });
    // the padded skin: a ring from the lips to the ragged rim
    const PR = [[0, 0.02], [0, 0.1], [0.14, 0.125], [0.42, 0.13], [0.7, 0.105], [0.9, 0.07], [0.985, 0.05], [1, 0.02]];
    m.add(skinGrid(S, PR.length - 1, (u, v) => { const [mx, mz, X, Z] = ro(u, 1), [k, y] = PR[Math.round(v * (PR.length - 1))]; return V3(mix(mx, X, k), y, mix(mz, Z, k)); }), paper, { in: face, tone: L.skin, shade: (x, y, z) => 1.18 - 0.28 * sstep(0.68, 0.9, Math.hypot(x, z)) });
    m.add(tube(Array.from({ length: 28 }, (_, i) => { const [x, z] = mouth(i / 28); return V3(x * 1.04, 0.1, CZ + (z - CZ) * 1.04); }), 0.055, 0.045, { closed: true, seg: 7, rings: 36 }), toy, { in: face, tone: L.lip });
    // burrow: painted depth, with somebody looking out
    const hole = new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 36 }, (_, i) => { const [x, z] = mouth(1 - i / 36); return new THREE.Vector2(x * 1.04, 0.34 - CZ - (z - CZ) * 1.06); }))), hp = hole.attributes.position; for (let i = 0; i < hp.count; i++) hole.attributes.uv.setXY(i, hp.getX(i) / 1.46 + 0.5, hp.getY(i) / 0.8 + 0.5);
    m.add(hole, M(0xffffff, { tex: picture('spawn-pit' + (opts.boss ? 'B' : ''), 256, 148, (g, w, h) => { const c = opts.boss ? ['#ff7a3c', '#d8323a', '#9c1f3c', '#64183c', '#3c1434'] : ['#d86bff', '#9c3fd8', '#6a2cb0', '#43217f', '#2b1a58']; g.fillStyle = c[0]; g.fillRect(0, 0, w, h); c.forEach((q, i) => { g.fillStyle = q; g.beginPath(); const k = 1 - i * 0.16, n = 60; for (let j = 0; j <= n; j++) { const a = j / n * TAU, r = k * (1 + 0.05 * Math.sin(a * 7 + i * 1.3)); g.lineTo(w / 2 + Math.cos(a) * w * 0.5 * r, h * (0.5 + i * 0.012) + Math.sin(a) * h * 0.46 * r); } g.fill(); }); }) }), { p: [0, 0.07, 0.34], r: FLOOR, ao: false, shadow: false });
    const peek = m.node('peek', [0, 0.068, 0.47]);
    for (const s of [-1, 1]) { m.add(ball(1, 10, 6, 0.062, 0.025, 0.075), toy, { in: peek, tone: L.eye, shade: 1.25, p: [s * 0.1, 0, 0], ao: false }); m.add(ball(1, 8, 6, 0.026, 0.02, 0.042), toy, { in: peek, tone: C.ink, p: [s * 0.095, 0.017, 0.008], ao: false }); }
    // two rows of chunky paper teeth that mesh when shut
    const top = m.node('teethTop'), low = m.node('teethLow'), tooth = (node, x, w, z0, z1) => m.add(front(extrude([[-w, 0, 0.02], [w, 0, 0.02], [w * 0.3, z1 - z0, 0.05], [-w * 0.3, z1 - z0, 0.05]].map((p) => (z1 < z0 ? [-p[0], p[1], p[2]] : p)).map(([a, b, r]) => [a, -b, r]).reverse(), 0.06, { bevel: 0.022, bseg: 1, steps: 1 })), toy, { in: node, tone: 0xfff6de, shade: 1.12, p: [x, 0.062, z0], r: FLOOR });
    for (const x of [-0.42, -0.215, 0, 0.215, 0.42]) tooth(top, x, 0.115, zTop(x) - 0.03, zLow(x) - 0.1 - Math.abs(x) * 0.02);
    for (const x of [-0.5, -0.32, -0.108, 0.108, 0.32, 0.5]) tooth(low, x, 0.115 - (Math.abs(x) > 0.4 ? 0.03 : 0), zLow(x) + 0.03, zTop(x) + 0.12);
    // eyes under heavy lids
    for (const s of [-1, 1]) {
      const e = m.node(s < 0 ? 'eyeL' : 'eyeR', [s * 0.33, -0.128, -0.3], face); e.rotation.y = s * -0.12;
      m.add(new THREE.SphereGeometry(0.3, 16, 4, 0, TAU, 0, 1), toy, { in: e, tone: L.eye, shade: 1.15, ao: false }); m.add(ball(0.09, 10, 6, 0.75, 0.12, 1.1), toy, { in: e, tone: C.ink, p: [s * -0.025, 0.274, 0.119], r: [0.41, 0, 0], ao: false }); m.add(ball(0.034, 8, 5, 1, 0.4, 1), toy, { in: e, tone: 0xffffff, shade: 1.2, p: [0.035 - s * 0.025, 0.288, 0.082], ao: false });
      const lid = m.node(s < 0 ? 'lidL' : 'lidR', [0, 0, 0], e); const dome = new THREE.SphereGeometry(0.324, 16, 5, 0, TAU, 0, 0.75); m.add(dome, paper, { in: lid, tone: L.light, shade: 1.05, ao: false });
      m.add(tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return V3(Math.sin(a) * 0.221, 0.237, Math.cos(a) * 0.221); }), 0.018, 0.018, { closed: true, seg: 5, rings: 16 }), paper, { in: lid, tone: L.dark, ao: false });
    }
    for (const s of [-1, 1]) m.add(ball(1, 10, 6, 0.1, 0.02, 0.075), paper, { in: face, tone: L.light, shade: 1.1, p: [s * 0.7, 0.108, 0.2], ao: false });
    // little flat horns
    for (const s of [-1, 1]) m.add(extrude([[-0.13, -0.12, 0.05], [0.13, -0.1, 0.05], [0.1, 0.09, 0.08], [0.09, 0.27, 0.02], [-0.07, 0.13, 0.1]].map(([x, y, r]) => (s > 0 ? [x, y, r] : [-x, y, r]))[s > 0 ? 'slice' : 'reverse'](), 0.08, { bevel: 0.03, bseg: 2 }), toy, { in: face, tone: L.horn, p: [s * 0.42, 0.05, -0.77], r: [-Math.PI / 2, s * -0.35, 0] });
    if (opts.boss) { // a paper crown, gold
      m.add(extrude([[-0.23, 0, 0.03], [0.23, 0, 0.03], [0.29, 0.27, 0.02], [0.13, 0.15, 0.02], [0, 0.35, 0.02], [-0.13, 0.15, 0.02], [-0.29, 0.27, 0.02]], 0.07, { bevel: 0.025, bseg: 1 }), toy, { in: face, tone: C.yellow, shade: 1.1, p: [0, 0.14, -0.5], r: [-Math.PI / 2 - 0.12, 0, 0] });
      m.add(ball(1, 10, 6, 0.06, 0.025, 0.06), toy, { in: face, tone: 0x3fc8ff, shade: 1.1, p: [0, 0.16, -0.6], ao: false });
    } else for (const [z, w] of [[-0.48, 0.09], [-0.61, 0.14], [-0.74, 0.1]]) m.add(ball(1, 12, 6, w, 0.022, 0.035), paper, { in: face, tone: L.light, shade: 1.1, p: [0, 0.128 - (z < -0.55 ? (-z - 0.55) * 0.13 : 0), z], ao: false });
    const g = rig(m.done({ ao: 0.4 })); pose(g, 0.6, opts); return settle(g);
  },
  animate: pose,
  variants: [{ label: 'Dozing', opts: {} }, { label: 'Opening (loop)', opts: { state: 'opening' } }, { label: 'Open', opts: { state: 'open' } }, { label: 'Boss, dozing', opts: { boss: true } }, { label: 'Boss, open', opts: { boss: true, state: 'open' } }],
  hitbox: [{ type: 'cylinder', size: [0.95, 0.1], pos: [0, 0, 0], note: 'low enough to walk straight over, open or shut' }],
  notes: 'A cut-paper monster face lying in the grass, snoring through its teeth. Just before enemies arrive the eyes pop open and the two rows of teeth slide apart under the lips, so foes can climb out of the burrow. Boss points are red and wear a paper crown. It stays under 20 cm and you can walk over it at any time.',
};
