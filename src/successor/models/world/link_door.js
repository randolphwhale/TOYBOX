import { Model, M, C, THREE, TAU, rbox, lathe, extrude, starPts, ball, ring, picture, tint } from '../worldkit.js';
import { timber, beam, boards, hinge, medallion } from './_doors.js';
// Storybook front door. Opening 1.84 m wide, arch springs at 2.0 m, crown at 2.92 m.
const SP = 2.0, PX = -0.9, PZ = 0.37, OPEN = -1.9, WX = 0.9, WY = 2.06;
const arch = (r, y0, n = 14) => { const o = []; for (const y of [y0, 0.55, 1.05, 1.55]) o.push([-r, y]); for (let i = 0; i <= n; i++) { const a = Math.PI - i / n * Math.PI; o.push([Math.cos(a) * r, SP + Math.sin(a) * r]); } for (const y of [1.55, 1.05, 0.55, y0]) o.push([r, y]); return o; };
// the other level, seen through the little window: a sunny hill under a big sky
const view = () => picture('link_door_view', 128, 128, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#49b4f5'); q.addColorStop(0.62, '#d3f3ff'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd94a'; g.beginPath(); g.arc(92, 36, 14, 0, 7); g.fill(); g.fillStyle = '#fff'; for (const [x, y, r] of [[28, 48, 9], [40, 44, 12], [52, 49, 8]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = '#8fdc5a'; g.beginPath(); g.ellipse(100, 128, 70, 48, 0, 0, 7); g.fill(); g.fillStyle = '#4fbf45'; g.beginPath(); g.ellipse(26, 132, 70, 44, 0, 0, 7); g.fill();
});
// the way through when the door stands open: warm light in the middle, soft sky at the edge
const veil = () => picture('link_door_veil', 128, 256, (g, w, h) => { const q = g.createRadialGradient(w / 2, h * 0.52, 6, w / 2, h * 0.52, h * 0.56); for (const [t, c] of [[0, '#fffdf0'], [0.24, '#fff0a8'], [0.5, '#ffc18a'], [0.75, '#ff9cc0'], [1, '#9a8cf0']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h); });
const swirlTex = () => picture('link_door_swirl', 256, 256, (g, w) => { const c = w / 2; g.lineCap = 'round'; g.strokeStyle = '#fff';
  for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 46; i++) { const t = i / 46, a = arm * TAU / 3 + t * 4, r = 14 + t * (c - 34), b = a + 4 / 46, r2 = 14 + (t + 1 / 46) * (c - 34); g.lineWidth = 5 + Math.sin(t * Math.PI) * 17; g.beginPath(); g.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r); g.lineTo(c + Math.cos(b) * r2, c + Math.sin(b) * r2); g.stroke(); } });

export default {
  id: 'link_door', label: 'Level Link Door', family: 'Level flow', size: [2.8, 3.5, 0.8],
  build({ state = 'closed', color = 0xf73d26 } = {}) {
    const m = new Model(), W = timber(), brass = M(0xffc12a, { kind: 'metal', glow: 0.16 }), open = state === 'open';
    // frame: one bowed timber hoop, fat at the feet and at the crown
    const P = arch(1.14, 0.1), n = P.length - 1;
    m.add(beam(P.map(([x, y], i) => { const v = i / n, foot = Math.exp(-Math.pow(y / 0.7, 2)), bow = Math.sin(Math.min(1, y / SP) * Math.PI) * 0.055; return [x + Math.sign(x) * bow * (Math.abs(x) > 1.1 ? 1 : 0), y, 0.215 + foot * 0.03 + Math.sin(v * Math.PI) ** 6 * 0.02, 0.31 + foot * 0.03]; }), 0.085), W, { tone: C.wood });
    for (const s of [1, -1]) m.add(beam(arch(s > 0 ? 0.965 : 0.93, 0.1, 12).map(([x, y]) => [x, y, 0.05, 0.05]), 0.03, { steps: 1 }), W, { p: [0, 0, s > 0 ? 0.31 : 0.04], tone: C.cream });
    m.add(rbox(2.86, 0.12, 0.98, 0.045, { seg: 1 }), W, { tone: C.woodDark });
    for (const s of [-1, 1]) m.add(beam([[0, 0.06, 0.29, 0.41], [0, 0.2, 0.285, 0.405], [0, 0.42, 0.25, 0.37]], 0.055), W, { p: [s * 1.15, 0, 0], tone: 0xc07c42 });
    // crown medallion with a golden star: this door leads to a level
    medallion(m, 0, 3.17, 0.33, 0.31, { rim: C.cream, face: C.blue });
    for (const s of [1, -1]) m.add(extrude(starPts(0.2, 0.11), 0.09, { bevel: 0.03, round: 0.03, steps: 2, bseg: 1 }), brass, { p: [0, 3.165, s * 0.43], r: [0, s < 0 ? Math.PI : 0, 0] });
    // a sprig that took root on the frame
    for (const [x, y, z, a, k] of [[-0.98, 3.0, 0.1, 0.9, 1], [-0.8, 3.12, 0.16, -0.3, 0.85], [-1.12, 2.88, 0.2, 1.7, 0.8]]) m.add(ball(0.15 * k, 7, 5, 0.55, 1.15, 0.3), W, { p: [x, y, z], r: [0.4, 0, a], tone: C.leafLight });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(ball(0.058, 6, 4, 1, 1, 0.6), W, { p: [-0.93 + Math.cos(a) * 0.075, 3.04 + Math.sin(a) * 0.075, 0.3], tone: C.pink }); } m.add(ball(0.05, 7, 5), W, { p: [-0.93, 3.04, 0.33], tone: C.yellow });
    // doormat with two boot prints, never quite straight
    const mt = { r: [0, 0.07, 0] }, at = (x, y, z) => [x + z * 0.07, y, 0.79 + z - x * 0.07];
    m.add(rbox(1.36, 0.07, 0.6, 0.03, { seg: 1 }), W, { p: at(0, 0, 0), ...mt, tone: 0x2b8fb8 }); m.add(rbox(1.18, 0.03, 0.44, 0.012, { seg: 1 }), W, { p: at(0, 0.055, 0), ...mt, tone: 0xf0bd6a });
    for (const s of [-1, 1]) for (const [z, a, b] of [[-0.06, 0.085, 0.1], [0.115, 0.07, 0.055]]) m.add(ball(1, 8, 4, a, 0.02, b), W, { p: at(s * 0.16, 0.085, z), r: [0, 0.07 - s * 0.12, 0], tone: 0x8a4a2c });

    // the leaf, hinged on the left; it opens towards you
    const d = m.node('door', [PX, 0, PZ], m.root, [0, open ? OPEN : 0, 0]), zc = -0.2, th = 0.16, zf = zc + th / 2, zb = zc - th / 2, R = 0.89;
    boards(m, d, { x0: 0.9 - R, x1: 0.9 + R, y0: 0.14, top: (x) => SP + Math.sqrt(Math.max(0, R * R - (x - 0.9) ** 2)), z: zc, thick: th, pitch: 0.356, tones: [color, tint(color, -0.03), tint(color, 0.012), tint(color, -0.018), color], seed: 4 });
    for (const [s, z] of [[1, zf], [-1, zb]]) {
      const f = [0, s < 0 ? Math.PI : 0, 0];
      m.add(ring(0, 0.38, 0.38, 0.075, 0.06, { n: 12, seg: 7, rings: 20, square: 3 }).rotateX(Math.PI / 2), W, { in: d, p: [WX, WY, z + s * 0.03], tone: C.cream });
      m.add(new THREE.CircleGeometry(0.33, 20), M(0xffffff, { tex: view(), glow: 0.35 }), { in: d, p: [WX, WY, z + s * 0.025], r: f, ao: false });
      for (const q of [0, Math.PI / 2]) m.add(rbox(0.66, 0.05, 0.05, 0.02, { seg: 1 }), W, { in: d, p: [WX + (q ? 0.025 : 0), WY - (q ? 0 : 0.025), z + s * 0.045], r: [0, 0, q], tone: C.cream });
      m.add(rbox(1.62, 0.26, 0.06, 0.028, { seg: 1 }), W, { in: d, p: [0.9, 0.18, z + s * 0.015], tone: tint(color, -0.1) });
      m.add(lathe([[0, 0], [0.15, 0], [0.15, 0.04], [0.06, 0.055], [0.06, 0.12], [0.135, 0.16, 0.05], [0.15, 0.24, 0.07], [0.08, 0.32, 0.06], [0, 0.325]], { seg: 12, fillet: 0.02, steps: 2 }).rotateX(Math.PI / 2 * s), brass, { in: d, p: [1.54, 1.22, z] });
    }
    for (const y of [0.72, 1.5]) hinge(m, d, brass, y, 1, { zl: zf, len: 0.7 });
    if (open) {
      const sh = new THREE.Shape(arch(0.93, 0.11, 18).map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(sh), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 1.86 + 0.5, u.getY(i) / 2.95);
      m.add(g, M(0xffffff, { kind: 'glow', tex: veil(), side: THREE.DoubleSide }), { p: [0, 0, -0.1], ao: false, shadow: false });
      const s = m.node('swirl', [0, 1.6, -0.1]); for (const k of [1, -1]) m.add(new THREE.CircleGeometry(0.86, 28), M(0xffffff, { kind: 'glow', tex: swirlTex(), opacity: 0.6, side: THREE.DoubleSide }), { in: s, p: [0, 0, k * 0.012], ao: false, shadow: false });
    }
    return m.done();
  },
  animate(g, t, { state } = {}) {
    if (state !== 'open') return;
    const d = g.getObjectByName('door'), s = g.getObjectByName('swirl'); if (d) d.rotation.y = OPEN + Math.sin(t * 1.3) * 0.05; if (s) { s.rotation.z = -t * 0.9; }
  },
  variants: [{ label: 'Open', opts: { state: 'open' } }, { label: 'Another colour', opts: { color: 0x8b52d8 } }],
  hitbox: ({ state } = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.5, 2.4, 0.68], pos: [s * 1.17, 0, 0] })),
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.42, 0.9, 0.64], pos: [s * 1.07, 2.5, 0], rot: [0, 0, s * 0.75] })),
    { type: 'box', size: [1.3, 0.5, 0.66], pos: [0, 2.94, 0] },
    state === 'open' ? { type: 'box', size: [1.78, 2.8, 0.18], pos: [PX + Math.cos(OPEN) * 0.9 - Math.sin(OPEN) * 0.2, 0.1, PZ - Math.sin(OPEN) * 0.9 - Math.cos(OPEN) * 0.2], rot: [0, OPEN, 0], note: 'the open leaf' } : { type: 'box', size: [1.84, 2.9, 0.18], pos: [0, 0, 0.17], note: 'the shut door' },
  ],
  notes: 'A storybook front door with a round top. The little window shows a sunny hill in the level on the other side, and the star on the crown says it leads to a level. The door swings towards you on its left hinges, and warm swirling light fills the doorway when it is open. The frame and door are solid; the open doorway is free to walk through. Its paint colour can be changed.',
};
