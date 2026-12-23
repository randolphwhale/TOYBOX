import { Model, V3, TAU, clamp, sstep, tube, ring, lathe, extrude, starPts, THREE } from '../worldkit.js';
// Second round, plain. The three shapes of the game: 'net' = one big scoop with a fat white mouth and a star to aim at, 'hoop' = a standing ring, 'pad' = a round target mat.
// Moving nodes: 'bowl' (gulps on a score), 'flash' (the gold star that pops up). score(group, s): s = seconds since the last score.
import { shine, WHITE, RED, BLUE } from './_plain.js';
import { scoreStar, popStar } from './_p_sports.js';
const COL = { none: 0xff9a2e, red: RED, blue: BLUE }, FZ = 0.55, T = 0.16;
const dims = (o = {}) => { const shape = o.shape || 'net', w = clamp(o.width ?? { net: 6, hoop: 2.4, pad: 3 }[shape], 1, 20), h = clamp(o.height ?? 2.6, 0.8, 8), r = w / 2; return { shape, w, h, r, cy: 0.25 + r, pop: shape === 'net' ? h + 0.4 : shape === 'hoop' ? 0.75 + w : 1.4 }; };
// outline of the mouth, left foot to right foot. The red one is pointed, so the teams differ by shape too
const mouth = ({ w, h }, team) => { const A = w / 2 - T, H = h - T, peak = team === 'red', n = 6, up = Math.min(0.5, h * 0.2), r = Math.min(A * 0.5, H * 0.35); const bar = (x) => H - up * (peak ? Math.abs(x) / A : (x / A) ** 2);
  const L = [[-A, 0], [-A, (bar(A) - r) * 0.5], [-A, bar(A) - r * 0.9], [-A + r * 0.22, bar(A - r * 0.22) - r * 0.25]], mid = Array.from({ length: n + 1 }, (_, i) => { const x = (A - r) * (i / n * 2 - 1); return [x, bar(x)]; }); return [...L, ...mid, ...L.map(([x, y]) => [-x, y]).reverse()].map(([x, y]) => V3(x, y, 0)); };
export function score(g, s = 99) {
  const D = g.userData.zone, on = s >= 0 && s < 2.2, k = on ? sstep(0, 0.08, s) * Math.cos(s * 12) * Math.exp(-s * 2.8) * (1 - sstep(1.8, 2.2, s)) : 0, b = g.getObjectByName('bowl');
  if (D.shape === 'net') b.scale.set(1 + 0.03 * k, 1 - 0.08 * k, 1 + 0.3 * k); else if (D.shape === 'hoop') b.scale.set(1 + 0.08 * k, 1 - 0.08 * k, 1); else b.scale.set(1, 1 - 0.5 * k, 1);
  popStar(g, s, D.pop);
}
export default {
  id: 'md_score_zone', label: 'Score Zone', family: 'Mode kit', size: [6, 2.6, 1.6], score,
  build(opts = {}) {
    const D = dims(opts), { shape, w, r, cy } = D, m = new Model(), team = opts.team || 'none', c = opts.color ?? COL[team] ?? COL.none, col = shine(c), white = shine(WHITE), pale = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.15).getHex();
    if (shape === 'net') {
      const pts = mouth(D, team), curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = 20, b = m.node('bowl', [0, 0, FZ]);
      m.add(tube(pts, (v) => T + 0.07 * (1 - sstep(0, 0.06, Math.min(v, 1 - v))), undefined, { seg: 7, rings: 26, up: V3(0, 0, 1) }), white, { p: [0, 0, FZ] });
      const S = [[1, 0], [0.99, -0.45], [0.93, -0.85], [0.8, -1.13], [0.5, -1.27], [0, -1.32]], pos = [], idx = [];
      for (const [k, z] of S) for (let i = 0; i <= N; i++) { const p = curve.getPointAt(i / N); pos.push(p.x * (w > 4 ? 1 - (1 - k) * Math.min(1, 3 / w * 1.4) * (k ? 1 : w / 4.2) : k), p.y * k, z); }
      for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, e = a + N + 1; idx.push(a, a + 1, e + 1, a, e + 1, e); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      m.add(g, col, { in: b, ao: false }); m.add(g, shine(pale, { side: THREE.BackSide, glow: 0.35 }), { in: b, ao: false, shadow: false, shade: (x, y, z) => 1 - 0.12 * sstep(0, -1.2, z) });
      const R = Math.min(D.h * 0.3, w * 0.22); m.add(extrude(starPts(R, R * 0.58), 0.14, { bevel: 0.04, round: 0, steps: 1, bseg: 1 }), shine(WHITE, { glow: 0.3 }), { in: b, p: [0, D.h * 0.43, -1.13], r: [0.1, 0, 0], ao: false, shadow: false });
    } else if (shape === 'hoop') {
      m.add(ring(0, r, r, 0.17, 0.17, { seg: 7, rings: 26 }).rotateX(Math.PI / 2), col, { in: m.node('bowl', [0, cy, 0]), ao: false });
      m.add(lathe([[0.62, 0], [0.62, 0.14], [0.4, 0.36], [0, 0.4]], { seg: 16, fillet: 0.06, steps: 1, cos: 0.2 }), white, { s: [Math.max(1, r * 0.8), 1, 1] });
    } else {
      const b = m.node('bowl'); m.add(lathe([[r, 0], [r - 0.02, 0.09], [r - 0.12, 0.13], [0, 0.13]], { seg: 22, fillet: 0.03, steps: 1, cos: 0.3 }), col, { in: b, ao: false });
      m.add(lathe([[r * 0.76, 0.1], [r * 0.75, 0.15], [0, 0.15]], { seg: 20, fillet: 0, cos: 0.3 }), white, { in: b, ao: false, shadow: false });
      m.add(extrude(starPts(r * 0.62, r * 0.35), 0.06, { bevel: 0.02, round: 0, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2), col, { in: b, p: [0, 0.16, 0], ao: false, shadow: false });
    }
    scoreStar(m, [0, D.pop, 0], 0.45); const o = m.done({ ao: 0.3 }); o.userData.zone = { shape, pop: D.pop }; return o;
  },
  animate(g, t, o = {}) { score(g, o.scored ? ((t % 3) + 3) % 3 : 99); },
  variants: [{ label: 'Goal', opts: {} }, { label: 'Red team, just scored', opts: { team: 'red', scored: true } }, { label: 'Hoop', opts: { shape: 'hoop' } }, { label: 'Floor pad', opts: { shape: 'pad' } }, { label: 'Blue team, wide (10 x 3 m)', opts: { team: 'blue', width: 10, height: 3 } }],
  hitbox: (opts = {}) => { const { shape, w, h, r, cy } = dims(opts);
    if (shape === 'pad') return [{ type: 'cylinder', size: [r, 0.15], pos: [0, 0, 0], note: 'flat mat, stand on it' }, { type: 'cylinder', size: [r, 1.8], pos: [0, 0.15, 0], sensor: true, note: 'things in here score' }];
    if (shape === 'hoop') return [{ type: 'box', size: [1.24 * Math.max(1, r * 0.8), 0.34, 1.2], pos: [0, 0, 0], note: 'foot' }, ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return { type: 'box', size: [r * 0.54, 0.32, 0.32], pos: [Math.sin(a) * (r + 0.16), cy - Math.cos(a) * (r + 0.16), 0], rot: [0, 0, a], note: 'solid ring, open in the middle' }; }), { type: 'cylinder', size: [r - 0.17, 0.3], pos: [0, cy, -0.15], rot: [Math.PI / 2, 0, 0], sensor: true, note: 'scoring: through the ring' }];
    return [...[-1, 1].map((s) => ({ type: 'box', size: [0.3, h * 0.82, 1.35], pos: [s * (w / 2 - 0.16), 0, 0.02], note: 'side' })), { type: 'box', size: [w - 0.5, 0.35, 1.15], pos: [0, h - 0.42, 0.1], note: 'roof, stand on it' }, { type: 'box', size: [w - 0.5, h * 0.8, 0.25], pos: [0, 0, -0.68], note: 'back' }, { type: 'box', size: [w - 0.7, h - 0.5, 1.0], pos: [0, 0, -0.05], sensor: true, note: 'things in here score' }]; },
  notes: 'One big shiny scoop with a fat white mouth and a star to aim at. When something goes in, the scoop gulps and a gold star pops up. The maker can also choose a standing hoop or a flat target pad in the same colours. The red goal is pointed and the blue one round.',
};
