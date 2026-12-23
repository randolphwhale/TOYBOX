// Binder Station: a card album as big as a wardrobe, standing open on a desk full of card boxes.
// Animated nodes: 'pageL' / 'pageR' (turn about the rings), 'slip' (the card climbing out of its pocket).
import { Model, M, V3, THREE, rbox, extrude, heartPts, starPts, tube, ball, warp, turnUV, TAU, clamp } from '../worldkit.js';
import { card, cardMat, softWood, plain, coin, blob, VIOLET, MINT, IVORY, BRASS, ROSE, INK } from './_cards.js';

const DESK = 0.72, HZ = -0.27, HX = 0.075, OPEN = 0.36, CW = 0.62, CH = 1.32, BASE = DESK + 0.005, COVER = 0x5a90ff, COVER2 = 0x9cc6ff, PAGE = 0xfff0cc;
const PX = [0.215, 0.462], PY = [0.245, 0.65, 1.055], KW = 0.215, KH = 0.345; // pocket centres on a page
const LEFT = ['star', 'cloud', 'leaf', 'shell', 'star', 'blob'], RIGHT = ['blob', 'shell', null, 'leaf', null, 'cloud'];
const DROP = [[-0.17, -0.17, 0.09], [0.17, -0.17, 0.09], [0.15, 0.01], [0, 0.23, 0.05], [-0.15, 0.01]]; // the Blob's outline
const mat4 = (p, r = [0, 0, 0]) => new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), V3(1, 1, 1));
// slanted shine on a clear pocket: a band w wide, o from the middle, h high
const glint = (lean, h, o, w) => { const g = new THREE.PlaneGeometry(w, h); return warp(g, (v) => { v.x += o + v.y / h * lean * 0.8; }); };
const bent = (s, g) => warp(g, (v) => { const k = clamp(1 - Math.abs(v.x) / 0.13); v.z -= 0.03 * k * k; }, 0.6); // paper bends down into the rings

export default {
  id: 'card_binder', label: 'Binder Station', family: 'Cards, arcade, stealth and crafting', size: [1.4, 2.3, 1.1],
  build() {
    const m = new Model(), wood = softWood(), toy = cardMat(), glass = M(0xffffff, { kind: 'glass', opacity: 0.24, reflect: 0.1 });
    const add = (g, tone, o = {}) => m.add(plain(g), toy, { tone, ...o });
    // ---- the desk: waisted body on ball feet, thick rounded top
    m.add(turnUV(extrude([[-0.69, -0.45, 0.12], [0.69, -0.45, 0.12], [0.69, 0.45, 0.16], [-0.69, 0.45, 0.16]], 0.1, { bevel: 0.035, steps: 4 })), wood, { p: [0, DESK - 0.05, 0], r: [Math.PI / 2, 0, 0] });
    m.add(rbox(1.24, 0.52, 0.72, 0.05, { seg: 1 }), wood, { p: [0, 0.11, -0.02], tone: 0xffe6c8 });
    m.add(rbox(1.32, 0.09, 0.8, 0.035, { seg: 1 }), wood, { p: [0, 0.08, -0.02], tone: 0xf0cfae });
    for (const x of [-1, 1]) m.add(turnUV(rbox(0.54, 0.36, 0.04, 0.018, { seg: 1 })), wood, { p: [x * 0.29, 0.21, -0.385], tone: 0xffffff });
    for (const x of [-1, 1]) for (const z of [-1, 1]) add(ball(0.085, 9, 5, 1, 0.75, 1), ROSE, { p: [x * 0.54, 0.062, z * 0.3 - 0.02] });
    // right: two shut drawers. left: a deep drawer pulled out, packed with cards behind coloured dividers
    for (const [y, h] of [[0.2, 0.17], [0.4, 0.19]]) { m.add(turnUV(rbox(0.54, h, 0.07, 0.025, { seg: 1 })), wood, { p: [0.305, y, 0.345], tone: 0xffffff }); for (const s of [-1, 1]) add(ball(0.04, 9, 6), ROSE, { p: [0.305 + s * 0.13, y + h * 0.5, 0.4] }); }
    const dz = 0.2; add(new THREE.PlaneGeometry(0.54, 0.4), 0x9a5a34, { p: [-0.305, 0.4, 0.345] });
    m.add(turnUV(rbox(0.56, 0.33, 0.06, 0.028)), wood, { p: [-0.305, 0.19, 0.345 + dz], tone: 0xffffff });
    for (const x of [-1, 1]) m.add(rbox(0.035, 0.27, 0.24, 0.012, { seg: 1 }), wood, { p: [-0.305 + x * 0.245, 0.2, 0.43], tone: 0xffe6c8 });
    m.add(rbox(0.48, 0.03, 0.24, 0.01, { seg: 1 }), wood, { p: [-0.305, 0.2, 0.43] });
    add(extrude(heartPts(0.15, 18), 0.04, { bevel: 0.014, round: 0, bseg: 1 }), ROSE, { p: [-0.305, 0.35, 0.378 + dz] });
    return binder(m, add, toy, glass);
  },
  animate(g, t) {
    const n = (s) => g.getObjectByName(s), b = Math.sin(t * 1.5708), c = Math.sin(t * 1.5708 - 0.7);
    n('pageL').rotation.y = 0.075 + 0.055 * b; n('pageR').rotation.y = -0.075 - 0.055 * c;
    // the runaway card: two little hops up, a peek round, then it slides home
    const k = (t % 4) / 4, s = (a, d) => { const u = clamp((k - a) / d); return u * u * (3 - 2 * u); }, up = 0.55 * s(0.1, 0.08) + 0.45 * s(0.24, 0.08) - s(0.78, 0.14), w = Math.sin(clamp((k - 0.36) / 0.36) * TAU * 2) * Math.sin(clamp((k - 0.36) / 0.36) * Math.PI);
    const q = n('slip'); q.position.y = q.userData.y + up * 0.13; q.rotation.z = -0.1 - 0.09 * up + w * 0.1;
  },
  hitbox: [
    { type: 'box', size: [1.38, DESK, 0.9], pos: [0, 0, 0], note: 'desk, top at 0.72 m' },
    { type: 'box', size: [0.56, 0.34, 0.24], pos: [-0.305, 0.19, 0.46], note: 'open drawer' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.66, 1.33, 0.13], pos: [s * (HX + Math.cos(OPEN) * 0.31 - 0.015), DESK, HZ + Math.sin(OPEN) * 0.31 + 0.03], rot: [0, -s * OPEN, 0], note: 'album cover and pages' })),
  ],
  notes: 'A giant ring binder standing open on a little desk like the doors of a wardrobe, with glossy cards tucked into see-through pockets. Two pockets are still empty, one card keeps climbing out of the top to look around, and the open drawer below is packed with more cards behind coloured dividers. The pages breathe on their big brass rings. The desk, the open drawer and the album are solid.',
};

function binder(m, add, toy, glass) {
  // cards filed in the open drawer
  const kinds = ['star', 'leaf', 'blob', 'cloud'];
  for (let i = 0; i < 4; i++) { const z = 0.39 + i * 0.045; m.add(card(kinds[i], 0.24, 0.32, 0.026, { steps: 1 }), toy, { p: [-0.305 + (i % 2 ? 0.095 : -0.095), 0.4 + (i % 3) * 0.012, z], r: [-0.12, 0, (i % 2 ? -1 : 1) * 0.05] });
    if (i < 3) { add(new THREE.BoxGeometry(0.43, 0.3, 0.016).translate(0, 0.15, 0), [MINT, 0xffd24a, COVER2][i], { p: [-0.305, 0.23, z + 0.018] }); add(new THREE.BoxGeometry(0.13, 0.09, 0.018).translate(0, 0.04, 0), [MINT, 0xffd24a, COVER2][i], { p: [-0.43 + i * 0.125, 0.5, z + 0.018] }); } }
  // ---- the album
  add(rbox(0.25, CH, 0.12, 0.05), COVER, { p: [0, BASE, HZ - 0.045] });
  add(extrude(heartPts(0.17, 18), 0.03, { bevel: 0.012, round: 0, bseg: 1 }), IVORY, { p: [0, BASE + CH * 0.74, HZ - 0.112], r: [0, Math.PI, 0] });
  for (const y of [0.28, 0.4, 0.52]) add(new THREE.BoxGeometry(0.17, 0.032, 0.03), BRASS, { p: [0, BASE + y, HZ - 0.108] });
  for (const s of [-1, 1]) {
    const H = mat4([s * HX, BASE, HZ], [0, -s * OPEN, 0]), on = (g, tone, { p = [0, 0, 0], r = [0, 0, 0], mat, ...o } = {}) => { const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(H.clone().multiply(mat4(p, r))); mat ? m.add(q, mat, { tone, ...o }) : add(q, tone, o); };
    const span = (a, b) => (s > 0 ? [a, b] : [-b, -a]), box = (a, b, y0, y1, ra, rb) => { const [l, r] = span(a, b), [q, w] = s > 0 ? [ra, rb] : [rb, ra]; return [[l, y0, q], [r, y0, w], [r, y1, w], [l, y1, q]]; };
    on(extrude(box(0.0, CW, 0, CH, 0.02, 0.1), 0.075, { bevel: 0.03, steps: 3, bseg: 2 }), COVER);
    for (const y of [0, CH]) on(extrude(s > 0 === (y > 0) ? [[-0.16, 0, 0.01], [0, -0.16, 0.01], [0, 0, 0.09]] : [[-0.16, 0, 0.01], [0, 0, 0.09], [0, -0.16, 0.01]].map((q) => q).reverse(), 0.095, { bevel: 0.02, steps: 2, bseg: 1 }), BRASS, { p: [s * (CW + 0.008), y ? CH + 0.008 : -0.002, 0], s: 1, r: [0, 0, y ? (s > 0 ? 0 : Math.PI / 2) : (s > 0 ? -Math.PI / 2 : Math.PI)] });
    // back of the cover: padded panel and a mascot badge
    on(extrude(box(0.085, CW - 0.07, 0.1, CH - 0.1, 0.05, 0.07), 0.03, { bevel: 0.013, steps: 2, bseg: 1 }), COVER2, { p: [0, 0, -0.04] });
    on(s > 0 ? extrude(starPts(0.19, 0.1), 0.05, { bevel: 0.02, round: 0.03, steps: 2, bseg: 1 }) : extrude(DROP, 0.05, { bevel: 0.02, bseg: 1, round: 0.05 }), s > 0 ? VIOLET : MINT, { shade: 1.4, p: [s * 0.35, CH * 0.55, -0.06], r: [0, Math.PI, 0] });
    if (s < 0) for (const e of [-1, 1]) on(ball(0.02, 7, 5, 1, 1.5, 0.5), INK, { p: [s * 0.35 + e * 0.045, CH * 0.55 - 0.045, -0.085] });
    // paper stack, then the front page on its own hinge
    on(bent(s, new THREE.BoxGeometry(CW - 0.075, CH - 0.09, 0.045, 5, 1, 1).translate(s * ((CW - 0.075) / 2 + 0.02), CH / 2, 0)), 0xf0dcb4, { p: [0, 0, 0.055] });
    const pv = m.node(s < 0 ? 'hingeL' : 'hingeR', [0, 0, 0]); H.clone().multiply(mat4([0, 0, 0.088])).decompose(pv.position, pv.quaternion, pv.scale);
    const pg = m.node(s < 0 ? 'pageL' : 'pageR', [0, 0, 0], pv), P = { in: pg, ao: false }, pw = CW - 0.06;
    add(bent(s, new THREE.BoxGeometry(pw, CH - 0.07, 0.016, 5, 1, 1).translate(s * (pw / 2 + 0.02), CH / 2, 0)), PAGE, { ...P, shade: (x) => 1.02 - 0.26 * clamp(1 - Math.abs(x) / 0.12) });
    (s < 0 ? LEFT : RIGHT).forEach((k, i) => { const x = s * (0.02 + PX[i % 2]), y = PY[2 - (i >> 1)], slips = s > 0 && i === 1;
      add(new THREE.PlaneGeometry(KW + 0.025, KH + 0.03), k && !slips ? 0x5f8ff0 : 0x7fb2ff, { ...P, p: [x, y, 0.011] });
      if (!k) add(extrude(i === 2 ? starPts(0.075, 0.042) : heartPts(0.14, 16), 0.008, { bevel: 0, round: 0 }), 0xb4d6ff, { ...P, p: [x, y, 0.018] });
      else if (slips) { const q = m.node('slip', [x, y + 0.12, 0.03], pg); q.userData.y = y + 0.12; m.add(card('star', KW - 0.005, KH - 0.02, 0.026, { steps: 2 }), toy, { in: q, ao: false }); }
      else m.add(card(k, KW - 0.01, KH - 0.02, 0.022, { steps: 1 }), toy, { ...P, p: [x, y, 0.026], r: [0, 0, Math.sin(i * 4 + s) * 0.025] });
      // clear pocket with a pale rim along the open top and a painted glint
      const top = slips ? -0.03 : -0.005; for (const [o, w] of [[-0.055, 0.05], [0.012, 0.018]]) m.add(glint(KW * 0.42, KH + 0.02 + top, o, w), glass, { ...P, p: [x, y + top / 2, 0.052] });
      for (const [w, h, dx, dy] of [[KW + 0.035, 0.014, 0, (KH + 0.03) / 2 + top], [KW + 0.035, 0.014, 0, -(KH + 0.03) / 2], [0.012, KH + 0.03, (KW + 0.03) / 2, 0], [0.012, KH + 0.03, -(KW + 0.03) / 2, 0]]) add(dy > 0 ? new THREE.BoxGeometry(w, h, 0.045) : new THREE.PlaneGeometry(w, h), 0xcfe4ff, { ...P, p: [x + dx, y + dy + (h > 0.1 ? top / 2 : 0), dy > 0 ? 0.028 : 0.049] });
    });
    // index tabs on the outer edge
    [0xff6aa0, 0xffc93c, 0x5fe0a8, VIOLET].forEach((c, i) => { if (s > 0) add(rbox(0.1, 0.17, 0.022, 0.01, { seg: 1 }), c, { ...P, p: [pw + 0.045, 0.98 - i * 0.215, 0] }); });
  }
  // big brass rings
  for (const y of [0.25, 0.66, 1.07]) { add(tube(Array.from({ length: 12 }, (_, k) => { const a = k / 12 * TAU; return V3(Math.cos(a) * 0.115, BASE + y, HZ + 0.085 + Math.sin(a) * 0.105); }), 0.032, 0.032, { seg: 6, rings: 14, closed: true }), BRASS); }
  // ---- on the desk: a small pile, a coin and the Blob keeping watch
  for (let i = 0; i < 3; i++) m.add(card(i < 2 ? 'blob' : 'leaf', 0.2, 0.28, 0.03, { steps: 1 }), toy, { p: [0.36, DESK + 0.018 + i * 0.029, 0.25], r: [-Math.PI / 2, 0.35 - i * 0.22, 0] });
  const B = mat4([-0.44, DESK, 0.27], [0, 0.35, 0]); blob((g, tone, { p = [0, 0, 0], r = [0, 0, 0] } = {}) => add((g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(B.clone().multiply(mat4(p, r))), tone), 0.22, { brow: false });
  coin((g, tone, o) => add(g, tone, o), { p: [0.02, DESK + 0.022, 0.31] }, 0.07);
  return m.done();
}
