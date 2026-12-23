// Finish Line. One idea: cloth. A fat quilted chequered cloth is tied between two tall poles and sags under its own weight, with a
// string of bunting below it. Each pole wears a little trophy cup.
//
// Nodes: banner (old code may still rock it on x). The cloth ripples with two morph targets, so it costs nothing on the processor.
import { Model, THREE, M, V3, TAU, mix, lathe, tube, ball, rbox, loft, extrude, paint, mats, skinGrid, smooth, sstep } from '../worldkit.js';
import { toy, goldMat, checkTex, groundLine, CREAM } from './_racegates.js';

const CHERRY = 0xff4a5c, PINK = 0xff8fb4, SUN = 0xffd23c, MINT = 0x6fe0b0, SKY = 0x5db4ff;
const PX = 3, HALF = 2.74, SQ = 0.42, COLS = 13, H = SQ * 2, TOP = 4.0, SAG = 0.36, ROPE = 3.2, RSAG = 0.36;
const sag = (x) => 1 - (x / HALF) ** 2;

// Point on the cloth: a = -1..1 along, b = 0 (hem) .. 1 (top), side = +1 front, -1 back
function clothAt(a, b, side) {
  const x = a * HALF, tie = Math.pow(Math.abs(a), 5);                                     // the ends gather towards the knots
  const h = H * mix(1, 0.8, tie), top = TOP - SAG * sag(x) - 0.03 * Math.sin(a * Math.PI * 4) ** 2, y = top - h * (1 - b);
  const fold = (0.075 * Math.sin(a * 9.4 + 0.6) + 0.03 * Math.sin(a * 23)) * mix(1.25, 0.45, b) * (1 - tie); // soft vertical folds, deepest at the hem
  const puff = 0.075 * Math.pow(Math.max(0, 1 - Math.abs(b * 2 - 1) ** 4), 0.5) + 0.004;
  return V3(x, y, fold + side * puff);
}
const wave = (g, x, y, ph) => 0.085 * Math.sin(x * 2.3 + ph) * (1 - Math.abs(x / HALF) ** 4) * g;
function cloth() {
  const nx = 46, ny = 6, pos = [], uv = [], idx = [];
  for (const side of [1, -1]) { const base = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx * 2 - 1, b = j / ny, p = clothAt(a, b, side); pos.push(p.x, p.y, p.z); uv.push((a * COLS / 2 + 0.5) * SQ, b * H); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i, r = q + 1, s = q + nx + 1, t = s + 1; side > 0 ? idx.push(q, r, t, q, t, s) : idx.push(q, t, r, q, s, t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, -0.2);
}
const edge = (b, r, x0 = -1, x1 = 1) => tube(Array.from({ length: 25 }, (_, i) => clothAt(mix(x0, x1, i / 24), b, 0)), r, r, { seg: 5, rings: 30 });
const ropeY = (x) => ROPE - RSAG * sag(x);

function pole(m, s, pt, gold) {
  const p = [s * PX, 0, 0];
  m.add(lathe([[0, 0], [0.3, 0], [0.3, 0.1], [0.27, 0.16], [0.24, 0.3], [0.2, 0.36], [0, 0.36]], { seg: 16, fillet: 0.05, steps: 1 }), pt, { p, tone: CHERRY });
  m.add(lathe([[0.2, 0.3], [0.225, 0.7, 0.3], [0.18, 2.4, 0.6], [0.16, 4.06], [0, 4.06]], { seg: 14, steps: 2 }), M(0xffffff, { tex: spiral(), glow: 0.14 }), { p, shade: 1.08 });
  for (const [y, r] of [[0.36, 0.255], [4.02, 0.185]]) m.add(lathe([[0.1, 0], [r, 0], [r, 0.1], [0.1, 0.1]], { seg: 16, fillet: 0.035, steps: 1 }), gold, { p: [p[0], y, 0] });
  // trophy cup
  const y = 4.12;
  m.add(lathe([[0, 0], [0.13, 0], [0.13, 0.04], [0.05, 0.09], [0.045, 0.14], [0.13, 0.2], [0.195, 0.31], [0.21, 0.46], [0.18, 0.47], [0.16, 0.36], [0, 0.3]], { seg: 12, fillet: 0.025, steps: 1, cos: 0.2 }), gold, { p: [p[0], y, 0] });
  for (const q of [-1, 1]) m.add(tube([[0.17, 0.41, 0], [0.27, 0.42, 0], [0.29, 0.32, 0], [0.22, 0.23, 0], [0.13, 0.22, 0]], 0.028, 0.028, { seg: 6, rings: 8 }), gold, { p: [p[0], y, 0], s: [q, 1, 1] });
  // rope lashings that hold the cloth and the bunting
  for (const [yy, n] of [[TOP - 0.1, 2], [ROPE + 0.06, 2]]) for (let i = 0; i < n; i++) m.add(tube(Array.from({ length: 10 }, (_, k) => [Math.cos(k / 10 * TAU) * 0.185, 0.012 * Math.sin(k), Math.sin(k / 10 * TAU) * 0.185]), 0.042, 0.042, { closed: true, seg: 5, rings: 11 }), pt, { p: [p[0], yy + (i - (n - 1) / 2) * 0.078, 0], tone: 0xf2cf8e });
}
// candy pole: one broad cherry band winding round cream paint. 1 m round, 1 m up
const spiral = () => paint('finish-spiral', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff5868'; for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(0, h + o); g.lineTo(w, o); g.lineTo(w, o + 54); g.lineTo(0, h + o + 54); g.fill(); } });

export default {
  id: 'finish_line', label: 'Finish Line', family: 'Racing', size: [6.4, 4.6, 0.6],
  build() {
    const m = new Model(), pt = toy(), gold = goldMat(), felt = M(0xffffff, { tex: 'cloth' });
    for (const s of [-1, 1]) pole(m, s, pt, gold);
    const b = m.node('banner', [0, TOP, 0]), I = { in: b, p: [0, -TOP, 0] };
    m.add(cloth(), M(0xffffff, { tex: checkTex(SQ), glow: 0.14 }), I);
    m.add(edge(0, 0.05), felt, { ...I, tone: CHERRY }); m.add(edge(1, 0.05), felt, { ...I, tone: CHERRY });
    for (const s of [-1, 1]) {
      const g = tube([0, 0.25, 0.5, 0.75, 1].map((v) => clothAt(s, v, 0)), 0.05, 0.05, { seg: 6, rings: 5, up: V3(0, 0, 1) }); m.add(g, felt, { ...I, tone: CHERRY });
      for (const v of [1, 0.28]) { const a = clothAt(s * 0.985, v, 0); m.add(tube([[a.x, a.y - 0.03, 0], [s * 2.88, a.y - 0.02, 0.03]], 0.04, 0.04, { seg: 6, rings: 1 }), felt, { ...I, tone: 0xf2cf8e }); }
    }
    // bunting
    m.add(tube(Array.from({ length: 15 }, (_, i) => { const x = mix(-2.86, 2.86, i / 14); return [x, ropeY(x * HALF / 2.86), 0]; }), 0.024, 0.024, { seg: 5, rings: 18 }), felt, { ...I, tone: 0xf2cf8e });
    const T = [SUN, PINK, MINT, CHERRY, SKY], N = 9;
    for (let i = 0; i < N; i++) { const x = mix(-2.35, 2.35, i / (N - 1)), sl = Math.atan(2 * RSAG * x / HALF / HALF); m.add(extrude([[-0.24, 0.02, 0.03], [0, -0.43, 0.05], [0.24, 0.02, 0.03]], 0.05, { bevel: 0.018, bseg: 1, steps: 1 }), felt, { ...I, p: [x, ropeY(x) - TOP, 0], r: [0.05 * (i % 2 ? 1 : -1), 0, sl], tone: T[(i + 2) % 5] }); }
    groundLine(m, 5.46, 0.21, CHERRY, pt);
    const g = m.done(); ripple(g); return g;
  },
  animate(group, t) {
    group.getObjectByName('banner').traverse((o) => { if (o.morphTargetInfluences) { o.morphTargetInfluences[0] = Math.sin(t * TAU * 0.5); o.morphTargetInfluences[1] = Math.cos(t * TAU * 0.5); } });
    group.getObjectByName('banner').rotation.x = Math.sin(t * TAU * 0.25) * 0.035;
  },
  hitbox: [-1, 1].map((s) => ({ type: 'cylinder', size: [0.22, 4.55], pos: [s * PX, 0, 0], note: 'pole' })),
  notes: 'A fat quilted chequered cloth tied between two candy poles, sagging under its own weight, with a string of bunting below and a little trophy cup on each pole. The cloth and bunting ripple in the breeze. Only the two poles are solid; you run or drive straight through under the cloth and over the chequered line.',
};

// A travelling wave = sin(kx + wt) = two fixed shapes mixed by sin and cos.
function ripple(root) {
  root.getObjectByName('banner').children.forEach((o) => { if (!o.isMesh) return;
    const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, P = [], N = [];
    for (const ph of [Math.PI / 2, 0]) { const d = new Float32Array(p.count * 3), e = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), g = 0.35 + Math.min(1.1, -y) * 0.75; d[i * 3 + 2] = wave(g, x, y, ph); const s = (wave(g, x + 0.05, y, ph) - wave(g, x - 0.05, y, ph)) / 0.1; e[i * 3] = -s * n.getZ(i); }
      P.push(new THREE.BufferAttribute(d, 3)); N.push(new THREE.BufferAttribute(e, 3)); }
    o.geometry.morphAttributes.position = P; o.geometry.morphAttributes.normal = N; o.geometry.morphTargetsRelative = true; o.updateMorphTargets();
  });
}
