// Lectern: a barley-twist stand holding one enormous open storybook, tipped to the reader (and to the camera).
// Nodes: `book` (hide it when it is taken) with `page` (the top right leaf: its corner curls, bent by pose()) and `ribbon` (the bookmark's tail,
// pivot on the lip). opts: book: false = bare desk; color = the cover; ribbon = its colour.
import { Model, THREE, M, V3, TAU, rbox, loft, lathe, tube, extrude, starPts, heartPts, ball, skinGrid, picture, smooth, mix, sstep, turnUV, warp } from '../worldkit.js';
import { pine, cloth, BOOK, CREAM, GILT } from './_books.js';

const TILT = 0.52, HUB = [0, 0.985, 0.0];                                        // the desk: its middle and slope
const PW = 0.287, PD = 0.39, FOOT = 0.018;                                       // one page; where the paper starts above the desk
const hump = (u) => 0.012 + 0.098 * (1 - Math.exp(-u * 9)) * (1 - 0.42 * Math.pow(u, 1.7)); // the swell of the paper: gutter 0 .. outer edge 1
const desk = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), TILT);
const on = (x, y, z) => { const v = V3(x, y, z).applyQuaternion(desk); return [v.x + HUB[0], v.y + HUB[1], v.z + HUB[2]]; };

// Everything printed: both pages (top 3/4) and the edges of the paper (bottom quarter), one picture
const print = () => picture('lectern_book', 256, 256, (g, w, h) => {
  const H = 184; g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
  for (const [a, b] of [[128, 100], [128, 156]]) { const q = g.createLinearGradient(a, 0, b, 0); q.addColorStop(0, 'rgba(214,150,90,0.5)'); q.addColorStop(1, 'rgba(214,150,90,0)'); g.fillStyle = q; g.fillRect(Math.min(a, b), 0, 28, H); }
  const line = (x, y, l, c = '#977470') => { g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); for (let i = 0; i <= l; i += 4) g.lineTo(x + i, y + Math.sin((i + x + y) * 0.42) * 1.3); g.stroke(); };
  // left: a painted island at sunset under a big star
  g.save(); g.beginPath(); g.roundRect(13, 14, 96, 98, 12); g.clip(); const s = g.createLinearGradient(0, 14, 0, 90); s.addColorStop(0, '#4f6fe8'); s.addColorStop(0.6, '#ff9a8c'); s.addColorStop(1, '#ffd05c'); g.fillStyle = s; g.fillRect(0, 0, 128, 120);
  g.fillStyle = '#fff3b8'; g.beginPath(); starPts(17, 8.5).forEach(([x, y], i) => (i ? g.lineTo(82 + x, 40 - y) : g.moveTo(82 + x, 40 - y))); g.fill();
  g.fillStyle = '#4fae4c'; g.beginPath(); g.ellipse(48, 98, 38, 34, 0, 0, TAU); g.fill(); g.fillStyle = '#86d255'; g.beginPath(); g.ellipse(42, 96, 27, 24, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff1d2'; g.fillRect(41, 48, 16, 24); g.fillStyle = '#ee4f56'; g.beginPath(); g.moveTo(35, 50); g.lineTo(49, 32); g.lineTo(63, 50); g.fill(); g.fillRect(41, 57, 16, 6);
  g.fillStyle = '#3f9fe6'; g.fillRect(0, 92, 128, 30); g.strokeStyle = '#c4ecff'; g.lineWidth = 4; g.beginPath(); for (let x = 0; x <= 128; x += 2) g.lineTo(x, 95 + Math.sin(x * 0.4) * 2); g.stroke(); g.restore();
  g.strokeStyle = '#e8a43c'; g.lineWidth = 4; g.beginPath(); g.roundRect(13, 14, 96, 98, 12); g.stroke();
  line(16, 128, 88); line(16, 143, 92); line(16, 158, 58);
  // right: a big painted first letter that is only a star, wavy lines, a heart to finish
  g.fillStyle = '#ee5f68'; g.beginPath(); g.roundRect(150, 16, 42, 42, 9); g.fill(); g.fillStyle = '#ffd75a'; g.beginPath(); starPts(16, 8).forEach(([x, y], i) => (i ? g.lineTo(171 + x, 38 - y) : g.moveTo(171 + x, 38 - y))); g.fill();
  line(202, 24, 36); line(202, 38, 40); line(202, 52, 32); for (const [y, l] of [[72, 90], [87, 84], [102, 91], [117, 78], [132, 50]]) line(151, y, l);
  g.fillStyle = '#ff7f9c'; g.beginPath(); heartPts(24).forEach(([x, y], i) => (i ? g.lineTo(196 + x, 156 - y) : g.moveTo(196 + x, 156 - y))); g.fill();
  // paper edges
  g.fillStyle = '#ffeec4'; g.fillRect(0, H, w, h - H); for (let y = H + 6; y < h; y += 9) { g.fillStyle = 'rgba(206,146,84,0.6)'; g.fillRect(0, y, w, 3.5); }
});
const UV = (x, z) => [0.5 + x / PW * 0.5, 1 - (z / PD + 0.5) * 184 / 256];
// grid of quads: P(i, j) -> [x, y, z, u, v]; always wound so that it faces `out`
function sheet(nx, nz, P, out) {
  const pos = [], uv = [], A = V3(), B = V3(), D = V3(); const put = (...l) => l.forEach((p) => { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); });
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1); A.set(...a); B.set(...d).sub(A); D.set(...b).sub(V3(...c)); const f = B.cross(D).dot(out) < 0; f ? put(a, b, d, a, d, c) : put(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.5);
}
const US = [0, 0.05, 0.11, 0.18, 0.27, 0.4, 0.55, 0.7, 0.85, 1];
function paper(s) { // one half of the book: s = -1 left, 1 right
  const n = US.length - 1, y = (u) => FOOT + hump(u), edge = (v) => (6 + v * 66) / 256, X = (u, v) => s * (u * PW + (1 - v) * 0.012 * u); // the block spreads a little at the foot
  const L = [sheet(n, 1, (i, j) => { const x = s * US[i] * PW, z = (j - 0.5) * PD; return [x, y(US[i]), z, ...UV(x, z)]; }, V3(0, 1, 0)),
    sheet(1, 1, (i, j) => [X(1, i), mix(FOOT, y(1), i), (j - 0.5) * PD, j, edge(i)], V3(s, 0, 0))];
  for (const e of [-1, 1]) L.push(sheet(n, 1, (i, j) => [X(US[i], j), mix(FOOT, y(US[i]), j), e * PD / 2, US[i], edge(j)], V3(0, 0, e)));
  return L;
}
// The loose leaf: lies on the right page, and its near corner rolls up. k = 0 nearly flat .. 1 well lifted
function leafPoint(x, z, k) {
  const u = x / PW, a = 0.72, ca = Math.cos(a), sa = Math.sin(a), s0 = PW * ca + PD / 2 * sa - mix(0.15, 0.2, k), s = x * ca + z * sa - s0; let dx = 0, dz = 0, dy = 0;
  if (s > 0) { const r = mix(0.2, 0.105, k), t = s / r, m = r * Math.sin(t) - s; dx = m * ca; dz = m * sa; dy = r * (1 - Math.cos(t)); }
  return [x + dx, FOOT + hump(u) + 0.004 + dy, z + dz];
}
const NX = 9, NZ = 8;
const leaf = () => sheet(NX, NZ, (i, j) => { const x = Math.pow(i / NX, 1.15) * PW, z = (j / NZ - 0.5) * PD; return [...leafPoint(x, z, 0.3), ...UV(x, z)]; }, V3(0, 1, 0));

function pose(group, t) {
  const pg = group.getObjectByName('page'), rb = group.getObjectByName('ribbon'); if (rb) { rb.rotation.x = -TILT + 0.05 + 0.07 * Math.sin(t * TAU / 3); rb.rotation.z = 0.07 * Math.sin(t * TAU / 3 + 1.1); }
  const mesh = pg && pg.children.find((o) => o.isMesh); if (!mesh) return;
  const c = (t % 6) / 6, k = 0.22 + 0.62 * sstep(0.05, 0.3, c) * (1 - sstep(0.5, 0.85, c)) + 0.08 * Math.sin(c * TAU * 3); // a breath of air under the page: 6 s
  const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) P.setXYZ(i, ...leafPoint((U.getX(i) - 0.5) * 2 * PW, ((1 - U.getY(i)) * 256 / 184 - 0.5) * PD, k));
  P.needsUpdate = true; smooth(g, 0.2); g.attributes.normal.needsUpdate = true;
}

export default {
  id: 'home_f_base_lectern', label: 'Lectern', family: 'Furniture', size: [0.7, 1.25, 0.6],
  build(opts = {}) {
    const m = new Model(), wood = pine(), soft = cloth(), cover = new THREE.Color(opts.color ?? BOOK.berry).getHex(), sash = opts.ribbon ?? 0xf0525a;
    // foot: a domed cushion of pine on four fat toes
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0, 0], [0.055, 0, 0.02], [0.075, 0.035, 0.03], [0.05, 0.075, 0.02], [0, 0.08]], { seg: 10, steps: 2 }), wood, { p: [x * 0.17, 0, z * 0.155], tone: 0xffe2c0 });
    m.add(loft([[0.045, 0.21, 0.19, 0, 4], [0.055, 0.25, 0.23, 0, 4], [0.1, 0.255, 0.235, 0, 4], [0.128, 0.215, 0.195, 0, 3.6], [0.15, 0.12, 0.115, 0, 2.6], [0.19, 0.09, 0.09, 0, 2]], { seg: 24, rings: 10 }), wood);
    // stand: cream collar, barley twist, cream collar, and a neck that spreads to carry the desk
    const collar = (y, r) => m.add(lathe([[0.04, y - 0.026], [r, y - 0.026, 0.02], [r, y + 0.026, 0.02], [0.04, y + 0.026]], { seg: 16, steps: 2 }), soft, { tone: CREAM });
    collar(0.205, 0.105); collar(0.735, 0.092);
    m.add(loft([[0.2, 0.06, 0.06], [0.27, 0.088, 0.088], [0.36, 0.112, 0.112], [0.5, 0.096, 0.096], [0.64, 0.074, 0.074], [0.74, 0.056, 0.056]], { seg: 24, rings: 18, capA: false, capB: false, f: (u, v) => 1 + (0.3 * Math.abs(Math.cos((u * 3 - v * 2.6) * Math.PI)) - 0.2) * Math.sin(Math.PI * v) ** 0.4 }), wood);
    m.add(warp(loft([[0.74, 0.055, 0.055], [0.79, 0.06, 0.06], [0.87, 0.095, 0.085, -0.004, 2.6], [0.955, 0.17, 0.12, -0.008, 4]], { seg: 20, rings: 6 }), (v) => { v.y -= v.z * Math.tan(TILT) * sstep(0.8, 0.95, v.y); }), wood, { tone: 0xffe2c0 });
    // desk
    const at = (x, y, z, o = {}) => ({ p: on(x, y, z), r: [TILT, 0, 0], ...o });
    const top = []; for (let i = 0; i <= 6; i++) { const x = 0.3 - i * 0.1; top.push([x, 0.262 + 0.035 * Math.cos(x / 0.3 * Math.PI / 2), 0.03]); }
    m.add(turnUV(extrude([[-0.33, -0.245, 0.03], [0.33, -0.245, 0.03], [0.345, 0.255, 0.05], ...top, [-0.345, 0.255, 0.05]], 0.055, { bevel: 0.02, steps: 2 })).rotateX(-Math.PI / 2), wood, at(0, -0.0275, 0));
    m.add(extrude([[-0.285, -0.19, 0.03], [0.285, -0.19, 0.03], [0.285, 0.215, 0.03], [-0.285, 0.215, 0.03]], 0.014, { bevel: 0.005, bseg: 1, steps: 2 }).rotateX(-Math.PI / 2), soft, at(0, 0.001, 0, { tone: 0xa9e8cc }));
    // ledge that holds the book, with turned ends
    m.add(tube([[-0.32, 0, 0], [0, 0, 0.006], [0.32, 0, 0]], 0.028, 0.04, { seg: 10, rings: 8, square: 3.2 }), wood, at(0, 0.018, 0.243, { tone: 0xffe2c0 }));
    for (const s of [-1, 1]) m.add(ball(0.042, 10, 8), soft, at(s * 0.322, 0.022, 0.243, { tone: CREAM }));
    // a heart cut into the back of the crest, for whoever stands behind
    m.add(extrude(heartPts(0.13, 20), 0.03, { bevel: 0.01, bseg: 1, round: 0 }).rotateX(Math.PI / 2).rotateY(Math.PI), soft, at(0, -0.057, -0.195, { tone: 0xff8f9c }));
    if (opts.book !== false) {
      const b = m.node('book', on(0, 0, -0.008), undefined, [TILT, 0, 0]), I = { in: b };
      m.add(extrude([[-PW - 0.036, -PD / 2 - 0.026, 0.03], [PW + 0.036, -PD / 2 - 0.026, 0.03], [PW + 0.036, PD / 2 + 0.026, 0.03], [-PW - 0.036, PD / 2 + 0.026, 0.03]], 0.022, { bevel: 0.007, bseg: 1, steps: 2 }).rotateX(-Math.PI / 2), soft, { ...I, p: [0, 0.0115, 0], tone: cover });
      for (const x of [-1, 1]) for (const z of [-1, 1]) { const c = [[0, 0, 0.02], [-0.075, 0, 0.008], [0, 0.075, 0.008]].map(([a, d, r]) => [a * x, d * z, r]); m.add(extrude(x * z > 0 ? c.reverse() : c, 0.03, { bevel: 0.005, bseg: 1, steps: 1 }).rotateX(-Math.PI / 2), soft, { ...I, p: [x * (PW + 0.04), 0.0115, z * (PD / 2 + 0.03)], tone: GILT }); }
      const ink = M(0xffffff, { tex: print(), glow: 0.13, emissive: 0xffe2b0 }), turn = M(0xffffff, { tex: print(), glow: 0.13, emissive: 0xffe2b0, side: THREE.DoubleSide });
      for (const s of [-1, 1]) for (const g of paper(s)) m.add(g, ink, I);
      const p = m.node('page', [0, 0, 0], b); m.add(leaf(), turn, { in: p, ao: false });
      // bookmark: down the gutter, over the lip, and a swallow tail that hangs
      const R = { ...I, tone: sash }; m.add(tube([[0.004, 0.045, -PD / 2 - 0.012], [0.002, 0.052, -0.1], [0, 0.05, 0.06], [0, 0.06, PD / 2], [0, 0.066, 0.25], [0, 0.056, 0.278]], 0.021, 0.005, { seg: 6, rings: 12 }), soft, R);
      const tail = m.node('ribbon', [0, 0.06, 0.279], b, [-TILT, 0, 0]); m.add(extrude([[-0.021, 0.005], [-0.034, -0.17], [0, -0.135], [0.034, -0.17], [0.021, 0.005]].map((q) => [...q, 0.004]), 0.01, { bevel: 0.003, bseg: 1, steps: 1 }), soft, { in: tail, tone: sash });
    }
    const g = m.done({ ao: 0.5 }); pose(g, 1.2); return g;
  },
  animate: pose,
  variants: [{ label: 'Blueberry book', opts: {} }, { label: 'No book', opts: { book: false } }, { label: 'Cherry book', opts: { color: BOOK.cherry, ribbon: 0x5b76e6 } }, { label: 'Plum book', opts: { color: BOOK.plum, ribbon: 0xffc638 } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [0.52, 0.17, 0.48], pos: [0, 0, 0], note: 'foot' },
    { type: 'cylinder', size: [0.12, 0.76], pos: [0, 0.16, 0], note: 'stand' },
    { type: 'box', size: [0.7, opts.book === false ? 0.075 : 0.16, 0.54], pos: on(0, -0.055, -0.01), rot: [TILT, 0, 0], note: 'sloped desk' + (opts.book === false ? '' : ' and book') },
  ],
  notes: 'A reading stand with one enormous storybook lying open on it: thick curved pages, a painted island, a red bookmark and gold corners. The corner of the top page curls up and settles as if a breeze were reading along, and the end of the bookmark sways. The foot, the twisted stand and the sloped desk are solid; the book can be taken away and comes in any cover colour.',
};
