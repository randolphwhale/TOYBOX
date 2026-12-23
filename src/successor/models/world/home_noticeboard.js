import { Model, M, C, V3, TAU, THREE, rng, rbox, loft, tube, lathe, extrude, ball, blade, heartPts, paint, picture, shiftUV, warp, tint } from '../worldkit.js';
import { timber } from './_doors.js';
// The village notice board, built like a tiny house: news under a plump shingled gable, with a bell in the peak.
const POST = 0xeaa566, BEAM = 0xf2b878, DARK = 0xc67a48, ROOF = 0x9585ff;
const PX = 0.74, CORK = { w: 1.3, h: 0.82, y: 1.17, z: 0.045 }, APEX = 2.2, EAVE = 1.66, RX = 1.0;

// light plank: one bevel step is enough at this size
const plank = (len, wide, thick, { axis = 'x', r = 0.03, seed = 1 } = {}) => { const g = shiftUV(rbox(wide, len, thick, r, { seg: 1 }), seed * 0.37, seed * 0.71).translate(0, -len / 2, 0); return axis === 'x' ? g.rotateZ(Math.PI / 2) : g; };
const cork = () => paint('noticeboard_cork', 128, 128, 0.7, (g, w, h) => { g.fillStyle = '#e9b678'; g.fillRect(0, 0, w, h); const R = rng(6);
  for (let i = 0; i < 110; i++) { const x = R() * w, y = R() * h, r = 2 + R() * 4.5; g.fillStyle = ['rgba(186,112,58,0.42)', 'rgba(255,222,164,0.55)', 'rgba(208,140,78,0.5)'][i % 3]; for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) { g.beginPath(); g.ellipse(x + a, y + b, r, r * 0.65, R() * 0 + i, 0, 7); g.fill(); } } });
// one 256 px sheet with six notes on it (3 across, 2 down); pictures and big squiggles only
const CELL = { house: [0, 0], heart: [1, 0], list: [2, 0], fish: [0, 1], paw: [1, 1], flower: [2, 1] };
const BG = { house: '#fffdf4', heart: '#ffd3e2', list: '#fffdf4', fish: '#cdeeff', paw: '#fff0a6', flower: '#dcf7c6' };
const sheet = () => picture('noticeboard_notes', 256, 256, (g, W, H) => {
  const cw = W / 3, ch = H / 2, cell = (k, f) => { const [i, j] = CELL[k]; g.save(); g.beginPath(); g.rect(i * cw, j * ch, cw, ch); g.clip(); g.fillStyle = BG[k]; g.fillRect(i * cw, j * ch, cw, ch); g.translate(i * cw + cw / 2, j * ch + ch / 2); g.lineCap = g.lineJoin = 'round'; f(); g.restore(); };
  const heart = (x, y, s, c) => { g.fillStyle = c; g.beginPath(); heartPts(s).forEach(([a, b], i) => (i ? g.lineTo(x + a, y - b) : g.moveTo(x + a, y - b))); g.fill(); };
  const line = (c, w, p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const wavy = (y, x0, x1, c, w = 5) => line(c, w, Array.from({ length: 22 }, (_, i) => [x0 + (x1 - x0) * i / 21, y + Math.sin(i * 1.25) * 2.4]));
  // a child's crayon drawing: our house, the sun, and me holding a balloon
  cell('house', () => { line('#59c24a', 9, [[-36, 48], [-12, 45], [14, 49], [37, 46]]); g.fillStyle = '#ffc92e'; g.beginPath(); g.arc(-24, -34, 9, 0, 7); g.fill(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; line('#ffc92e', 3.5, [[-24 + Math.cos(a) * 13, -34 + Math.sin(a) * 13], [-24 + Math.cos(a) * 17, -34 + Math.sin(a) * 17]]); }
    line('#e8443a', 5.5, [[-33, 10], [-14, -11], [6, 11], [-33, 10]]); line('#3b7de0', 5.5, [[-28, 14], [-27, 41], [0, 41], [1, 14]]); line('#3b7de0', 5, [[-17, 40], [-17, 27], [-10, 27], [-10, 40]]);
    line('#8b4fd0', 5, [[21, 14], [21, 30], [14, 43]]); line('#8b4fd0', 5, [[21, 30], [28, 43]]); line('#8b4fd0', 5, [[12, 22], [21, 19], [30, 13]]); g.strokeStyle = '#8b4fd0'; g.lineWidth = 5; g.beginPath(); g.arc(21, 5, 7, 0, 7); g.stroke(); line('#777', 2, [[30, 13], [27, -18]]); g.fillStyle = '#ff6fa5'; g.beginPath(); g.ellipse(26, -29, 9, 11, 0, 0, 7); g.fill(); });
  cell('heart', () => { heart(0, 6, 56, '#ec3f6d'); g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.ellipse(-13, -6, 5, 8, 0.6, 0, 7); g.fill(); });
  cell('list', () => { for (const [i, c] of [[0, '#4bb54a'], [1, '#4bb54a'], [2, '#f0913a']].values()) { const y = -18 + i * 25; if (i < 2) line(c, 6, [[-31, y], [-26, y + 6], [-16, y - 7]]); else { g.strokeStyle = c; g.lineWidth = 5; g.strokeRect(-31, y - 6, 13, 13); } wavy(y, -6, 31, '#6a6f9c', 5.5); } });
  cell('fish', () => { g.fillStyle = '#ff8a4c'; g.beginPath(); g.ellipse(-5, 2, 23, 15, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(14, 2); g.lineTo(34, -12); g.lineTo(34, 17); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-15, -2, 6, 0, 7); g.fill(); g.fillStyle = '#2b2848'; g.beginPath(); g.arc(-16, -2, 3.2, 0, 7); g.fill(); wavy(38, -28, 28, '#3f97dd', 5.5); });
  cell('paw', () => { g.fillStyle = '#9b5b36'; g.beginPath(); g.ellipse(0, 11, 16, 13, 0, 0, 7); g.fill(); for (const [x, y] of [[-22, -3], [-9, -16], [9, -16], [22, -3]]) { g.beginPath(); g.ellipse(x, y, 6.5, 8.5, 0, 0, 7); g.fill(); } wavy(41, -24, 24, '#c98a3a', 5.5); });
  cell('flower', () => { line('#3f9c45', 6, [[0, 8], [2, 46]]); g.fillStyle = '#3f9c45'; g.beginPath(); g.ellipse(13, 32, 11, 5, -0.5, 0, 7); g.fill(); g.fillStyle = '#e85aa6'; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.arc(Math.cos(a) * 15, -6 + Math.sin(a) * 15, 9.5, 0, 7); g.fill(); } g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(0, -6, 10, 0, 7); g.fill(); });
});
// thick paper hanging from its pin (origin at the pin): lower corners curl up off the board
function paper(kind, w, h, { cl = 0.07, cr = 0.03 } = {}) {
  const t = 0.018, g = new THREE.BoxGeometry(w, h, t, 4, 4, 1).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, [i, j] = CELL[kind];
  for (let k = 0; k < p.count; k++) { const x = p.getX(k) / w + 0.5, y = p.getY(k) / h + 0.5, front = n.getZ(k) > 0.5, U = front ? 0.03 + x * 0.94 : 0.05, V = front ? 0.02 + y * 0.96 : 0.96; uv.setXY(k, (i + U) / 3, 1 - (j + 1 - V) / 2); }
  warp(g, (v) => { const x = v.x / w + 0.5, y = 0.5 - v.y / h, a = Math.max(0, (1 - x) + y - 1.1) / 0.9, b = Math.max(0, x + y - 1.1) / 0.9; v.z += t / 2 + 0.012 + cl * a * a * 1.6 + cr * b * b * 1.6 + 0.012 * y; v.x += 0.035 * (a * a - b * b); v.y += 0.05 * (cl > 0.05 ? a * a : 0) + 0.02 * b * b; v.y -= h * 0.4; }, 0.4);
  return g;
}
const pin = () => lathe([[0.016, -0.01], [0.018, 0.045], [0.044, 0.058], [0.05, 0.08], [0.03, 0.105], [0, 0.11]], { seg: 8, fillet: 0, steps: 1, cos: -1 }).rotateX(Math.PI / 2);
const NOTES = [ // kind, pin x, pin y (from the cork middle), w, h, tilt, pin colour, curls
  ['house', -0.375, 0.29, 0.4, 0.47, 0.07, C.blue, { cl: 0.075, cr: 0.03 }], ['heart', 0.045, 0.31, 0.27, 0.32, -0.12, C.white, { cl: 0.02, cr: 0.07 }], ['fish', 0.415, 0.3, 0.31, 0.36, 0.06, C.red, { cl: 0.07, cr: 0.03 }],
  ['list', 0.02, -0.045, 0.27, 0.34, 0.05, C.green, { cl: 0.06, cr: 0.02 }], ['paw', 0.37, -0.11, 0.27, 0.3, -0.09, C.magenta, { cl: 0.02, cr: 0.075 }],
];
// roof slope: s = side, t 0 at the ridge .. 1 at the eave; sags a little, then flicks up at the end
const slope = (t) => [t * RX, APEX - (APEX - EAVE) * (t * 1.28 - 0.28 * t * t) + 0.05 * Math.max(0, t - 0.72) / 0.28];
const slopeAt = (t) => { const a = slope(Math.max(0, t - 0.02)), b = slope(Math.min(1, t + 0.02)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };

export default {
  id: 'home_noticeboard', label: 'Noticeboard', family: 'Signs and shops', size: [1.6, 2.2, 0.4],
  build() {
    const m = new Model(), W = timber(), R = rng(12), gloss = M(0xffffff, { kind: 'gloss' });
    // carved posts: fat foot, turned waist, standing on flat stones
    for (const s of [-1, 1]) {
      m.add(loft([[-0.02, 0.17, 0.18, 0, 3], [0.07, 0.165, 0.175, 0, 3], [0.12, 0.13, 0.14, 0, 3]], { seg: 10, rings: 3, capA: false }), W, { p: [s * PX, 0, 0], tone: C.stoneLight });
      m.add(loft([[0.08, 0.115, 0.125, 0, 5], [0.34, 0.11, 0.12, 0, 5], [0.42, 0.085, 0.09, 0, 5], [1.0, 0.08, 0.085, 0, 5], [1.6, 0.083, 0.09, 0, 5], [1.74, 0.085, 0.09, 0, 5]], { seg: 12, rings: 6, capA: false, capB: false }), W, { p: [s * PX, 0, 0], tone: POST });
      for (const [y, h, k, c] of [[0.4, 0.07, 0.125, BEAM], [1.6, 0.08, 0.125, BEAM]]) m.add(rbox(k * 2, h, k * 2 + 0.02, 0.028, { seg: 1 }), W, { p: [s * PX, y, 0], tone: c });
      m.add(extrude(heartPts(0.15, 14), 0.04, { bevel: 0.012, bseg: 1 }), W, { p: [s * PX, 0.235, 0.125], tone: C.cream });
    }
    // cork in a chunky frame, planked at the back
    m.add(rbox(CORK.w + 0.06, CORK.h + 0.04, 0.05, 0.01, { seg: 1 }), M(0xffffff, { tex: cork(), glow: 0.16 }), { p: [0, CORK.y - CORK.h / 2 - 0.02, CORK.z - 0.025], ao: false });
    for (let i = 0; i < 3; i++) m.add(plank(CORK.w + 0.06, 0.285, 0.06, { seed: i + 2, r: 0.025 }), W, { p: [0, CORK.y - 0.285 + i * 0.285, -0.045], tone: [BEAM, 0xffca8c, 0xe8a868][i] });
    m.add(extrude(heartPts(0.32, 18), 0.05, { bevel: 0.016, bseg: 1 }), W, { p: [0, CORK.y + 0.01, -0.085], r: [0, Math.PI, 0], tone: tint(ROOF, 0.05) });
    for (const s of [-1, 1]) m.add(plank(1.4, 0.1, 0.17, { seed: s + 5, r: 0.032 }), W, { p: [0, CORK.y + s * (CORK.h / 2 + 0.01), 0.01], tone: DARK });
    for (const s of [-1, 1]) m.add(plank(CORK.h, 0.07, 0.15, { axis: 'y', seed: s + 9, r: 0.025 }), W, { p: [s * 0.635, CORK.y, 0.01], tone: DARK });
    // notes and pins; the drawing flutters
    const paperMat = M(0xffffff, { tex: sheet(), glow: 0.2 }), fl = m.node('note', [NOTES[0][1], CORK.y + NOTES[0][2], CORK.z]);
    NOTES.forEach(([k, x, y, w, h, a, c, o], i) => { const P = [x, CORK.y + y, CORK.z + (i > 2 ? 0.006 : 0)];
      m.add(paper(k, w, h, o), paperMat, i ? { p: P, r: [0, 0, a], ao: false } : { in: fl, r: [0, 0, a], ao: false });
      m.add(pin(), gloss, { p: [P[0], P[1], P[2] + 0.02], r: [-0.25, 0.15, 0], tone: c }); });
    // open gable: king beam, rafters front and back
    m.add(plank(1.72, 0.14, 0.2, { seed: 14, r: 0.035 }), W, { p: [0, 1.7, 0], tone: BEAM });
    for (const s of [-1, 1]) for (const z of [0.1, -0.2]) m.add(tube([0, 0.33, 0.66, 1].map((t) => { const [x, y] = slope(t); return V3(s * x * 0.98, y - 0.03, z); }), 0.036, 0.062, { seg: 8, rings: 3, square: 4, up: V3(0, 1, 0) }), W, { tone: BEAM });
    for (const s of [-1, 1]) for (const [a, b] of [[0, 0.5], [0.46, 0.93]]) { const [x0, y0] = slope(a), [x1, y1] = slope(b); m.add(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.05, 0.56), W, { p: [s * (x0 + x1) / 2, (y0 + y1) / 2, 0], r: [0, 0, s * Math.atan2(y1 - y0, x1 - x0)], tone: 0x7867dc }); } // roof boards under the shingles
    // plump shingles, laid from the eaves up, each row overlapping the one below
    const rows = 4;
    for (const s of [-1, 1]) for (let r = rows - 1; r >= 0; r--) { const t = (r + 0.52) / rows, [x, y] = slope(t), a = slopeAt(t), n = r % 2 ? 3 : 2, D = 0.64;
      for (let k = 0; k < n; k++) { const w = D / n, z = -D / 2 + (k + 0.5) * w, j = (R() - 0.5) * 0.03;
        const g = warp(shiftUV(rbox(0.33, 0.165, w - 0.002, 0.075, { seg: 1 }), r * 0.3 + k * 0.17, k * 0.4), (v) => { if (v.x > 0) v.z *= 0.93; v.y += 0.012 * (v.x > 0 ? 1 : -1) - 0.0825; }, 0.2); // tip towards +X
        m.add(g, gloss, { p: [s * (x + 0.01), y + 0.09, z], r: [0, s < 0 ? Math.PI : 0, a + 0.06 + j], order: 'YXZ', tone: [ROOF, 0xa596ff, 0x8574f4, 0xb0a2ff][(R() * 4) | 0] }); } }
    m.add(loft([[-0.36, 0.05, 0.05, 0, 2.5], [-0.33, 0.085, 0.075, 0, 2.5], [0.33, 0.085, 0.075, 0, 2.5], [0.36, 0.05, 0.05, 0, 2.5]], { seg: 12, rings: 3 }).rotateX(Math.PI / 2), W, { p: [0, APEX + 0.13, 0], tone: C.cream });
    // the bell in the peak
    m.add(tube([[0, APEX - 0.02, -0.24], [0, APEX - 0.02, 0.36]], 0.03, undefined, { seg: 7, rings: 1 }), W, { tone: DARK });
    const b = m.node('bell', [0, APEX - 0.04, 0.265]), brass = M(0xffc83a, { kind: 'metal', glow: 0.18 });
    m.add(lathe([[0, 0], [0.035, 0], [0.04, -0.06], [0.085, -0.09, 0.04], [0.098, -0.2, 0.06], [0.145, -0.285], [0.135, -0.315], [0, -0.29]].reverse(), { seg: 12, fillet: 0.02, steps: 1 }), brass, { in: b });
    m.add(ball(0.045, 8, 6), brass, { in: b, p: [0, -0.325, 0] });
    // flower box
    const by = 0.42, bz = 0.05;
    m.add(warp(rbox(1.24, 0.25, 0.3, 0.05, { seg: 1 }), (v) => { const k = 0.86 + 0.14 * v.y / 0.25; v.z *= k; v.x *= 0.96 + 0.04 * v.y / 0.25; }, 0.5), W, { p: [0, by, bz], tone: 0x8a79f8 });
    m.add(rbox(1.3, 0.07, 0.36, 0.028, { seg: 1 }), W, { p: [0, by + 0.2, bz], tone: C.cream });
    for (const s of [-1, 0, 1]) m.add(extrude(heartPts(0.13, 12), 0.03, { bevel: 0.01, bseg: 1 }), W, { p: [s * 0.36, by + 0.095, bz + 0.143], r: [0.12, 0, 0], tone: C.cream });
    for (let i = 0; i < 6; i++) { const x = -0.52 + i * 0.208; m.add(ball(0.13, 8, 4, 1, 0.72, 0.9), W, { p: [x, by + 0.27, bz + (i % 2 ? 0.05 : -0.03)], tone: i % 2 ? C.leafLight : 0x55c545 }); }
    for (const [x, y, z, k, c] of [[-0.5, 0.365, 0.1, 1, C.pink], [-0.29, 0.345, 0.17, 0.85, C.white], [-0.1, 0.37, 0.12, 1, C.pink], [0.11, 0.35, 0.18, 0.9, C.yellow], [0.31, 0.37, 0.12, 1, C.pink], [0.51, 0.35, 0.16, 0.85, C.white]]) {
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(ball(0.046 * k, 5, 3, 1, 1, 0.65), W, { p: [x + Math.cos(a) * 0.055 * k, by + y + Math.sin(a) * 0.05 * k, bz + z - Math.sin(a) * 0.03], tone: c }); }
      m.add(ball(0.038 * k, 6, 3), W, { p: [x, by + y + 0.01, bz + z + 0.025], tone: c === C.yellow ? C.orange : C.yellow }); }
    // grass at the feet
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = s * (0.3 + i * 0.6); m.add(blade(0.18 + R() * 0.1, 0.04, 0.08, 2), W, { p: [s * PX + Math.sin(a) * 0.18, -0.02, Math.cos(a) * 0.18], r: [0, a, 0], tone: i % 2 ? C.leafLight : 0x5fcf48 }); }
    return m.done();
  },
  animate(g, t) { const b = g.getObjectByName('bell'), n = g.getObjectByName('note'); const k = (t % 4) / 4; if (b) b.rotation.z = Math.sin(k * TAU * 5) * 0.42 * Math.sin(Math.min(1, k * 1.8) * Math.PI) ** 2; if (n) { n.rotation.z = Math.sin(t * 1.6) * 0.025; n.rotation.x = -0.03 - 0.03 * Math.sin(t * 2.3); } },
  hitbox: [
    { type: 'box', size: [1.76, 1.78, 0.28], pos: [0, 0, 0], note: 'posts and board' }, { type: 'box', size: [1.3, 0.3, 0.36], pos: [0, 0.4, 0.05], note: 'flower box' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.14, 0.13, 0.64], pos: [s * 0.5, 1.93, 0], rot: [0, 0, -s * 0.5], note: 'roof' })),
  ],
  notes: 'A notice board built like a tiny house, so it says village from far away. A plump shingled roof keeps the notes dry, a brass bell in the peak rings when there is news, and the cork holds curly paper notes with big pins: a child\'s drawing, a heart, a fish, a paw print and a tick list. Flowers grow in a box underneath. The posts, board, box and roof are solid.',
};
