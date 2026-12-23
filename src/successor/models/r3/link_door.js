import { Model, M, THREE, V3, extrude, lathe, panel, paint, picture, css, rng, wrapDraw, turnUV, shiftUV } from '../worldkit.js';
import { crisp, solid } from './_gates_craft.js';
import { portal, ripple, SIZE } from './_gates_portal.js';
// A plain wooden front door that stands by itself: two posts, a lintel, a yellow board on top, a step and a painted door.
const RED = 0xd9503f, SKY = 0x6a6be0, YELLOW = 0xf7bd2f, OPEN = -1.9;
const STEP = 0.12, IN = 0.95, OUT = 1.36, TOP = 2.94, HEAD = 3.5, CAP = 3.65, DEEP = 0.56; // doorway edges and heights, in metres
// the hinge line (HX, HZ) sits on the cut front corner of the post: the leaf swings clear of the post and still touches it. PANELS: x, y, w, h on the leaf
const LEAF = { w: 1.94, h: 2.862, t: 0.17 }, HX = -0.974, HZ = 0.262, FOOT = STEP - 0.03,
  PANELS = [[0.29, 0.27, 1.35, 0.98], [0.29, 1.5, 1.35, 1.0]];

// ---- timber: one honey brown with a few broad, soft bands along V, as on the wooden crate. 0.9 x 1.8 m
const WOOD = '#d08a46', CLEAR = [0.03, 0.03]; // CLEAR: a spot without grain, used by the parts that are painted a flat colour
const BANDS = [[34, 20, 235, 14, 0], [61, 150, 220, 9, 1], [86, 70, 240, 15, 0], [113, 190, 215, 8, 1]]; // x, start, length, half width, light?
const woodTex = () => paint('r3linkwood', 128, 256, [0.9, 1.8], (g, w, h) => {
  g.fillStyle = WOOD; g.fillRect(0, 0, w, h);
  for (const [x, y, l, k0, lit] of BANDS) for (let q = 1; q <= 6; q++) { const k = k0 * q / 6, e = l * (1 - q / 6) * 0.1; wrapDraw(g, w, h, () => { g.fillStyle = css(lit ? '#ffd493' : '#9c5420', 0.042); g.beginPath(); g.moveTo(x, y + e); g.bezierCurveTo(x + k * 1.3, y + l * 0.3, x + k * 1.3, y + l * 0.7, x, y + l - e); g.bezierCurveTo(x - k * 1.3, y + l * 0.7, x - k * 1.3, y + l * 0.3, x, y + e); g.fill(); }); }
});
const signTex = (c) => picture('r3linksign' + c, 128, 64, (g, w, h) => {
  g.fillStyle = css(c); g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 7.5 : 28; g.lineTo(w / 2 + Math.sin(a) * r, h / 2 - Math.cos(a) * r); } g.fill();
});
// a sawn beam: four corners (front view, counter-clockwise) and a depth, with one narrow cut on every edge
const beam = (pts, d, b = 0.028) => crisp(extrude(pts, d, { bevel: b, bseg: 1, round: b * 1.4, steps: 1 }));
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// a part of the timber mesh that is painted one flat colour instead
function flat(g, hex) {
  const c = new THREE.Color(hex), w = new THREE.Color(WOOD), n = g.attributes.position.count, o = new Float32Array(n * 3), uv = g.attributes.uv;
  for (let i = 0; i < n; i++) { o.set([c.r / w.r, c.g / w.g, c.b / w.b], i * 3); uv.setXY(i, ...CLEAR); } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); return g;
}
// door paint on the left, brass on the right: one material, so the leaf and its knobs are one draw
const leafTex = (c) => picture('r3linkleaf' + c, 16, 8, (g) => { g.fillStyle = css(c); g.fillRect(0, 0, 8, 8); g.fillStyle = css(YELLOW); g.fillRect(8, 0, 8, 8); });
const dye = (g, u) => { const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) a.set([u, 0.5], i * 2); g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };
// ---- the leaf: one board, front and back alike, with two sunk panels. Each side is a touch lighter towards the top, and only the sloped panel edges carry crisp light and shade
function leafGeo() {
  const { w, h, t } = LEAF, b = 0.022, S = 0.06, D = 0.06, P = [], C = [], A = V3(), B = V3(), N = V3(), SH = (y) => 0.78 + 0.3 * y / h, body = 1, face = 0.95, edge = [1.5, 1, 0.55, 0.8], rear = [1.9, 1.15, 0.5, 0.75];
  const quad = (q, out, c = body) => { N.set(...out); A.set(...q[1]).sub(B.set(...q[0])); const ok = A.cross(V3(...q[2]).sub(B)).dot(N) > 0; for (const i of ok ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { P.push(...q[i]); const k = c * SH(q[i][1]); C.push(k, k, k); } };
  const [[px, y0, pw, h0], [, y1, , h1]] = PANELS, xs = [b, px, px + pw, w - b], ys = [b, y0, y0 + h0, y1, y1 + h1, h - b], xo = [0, ...xs.slice(1, 3), w], yo = [0, ...ys.slice(1, 5), h];
  for (const f of [1, -1]) {
    const z = f > 0 ? 0 : -t, out = [0, 0, f], R = (x0, a, x1, c, d = 0) => [[x0, a, z - f * d], [x1, a, z - f * d], [x1, c, z - f * d], [x0, c, z - f * d]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) if (i !== 1 || !(j % 2)) quad(R(xs[i], ys[j], xs[i + 1], ys[j + 1]), out);
    for (const [x, y, a, c] of PANELS) { const o = R(x, y, x + a, y + c), n = R(x + S, y + S, x + a - S, y + c - S, D); quad(n, out, face); for (let k = 0; k < 4; k++) quad([o[k], o[(k + 1) % 4], n[(k + 1) % 4], n[k]], out, (f > 0 ? edge : rear)[k]); }
    // the cut edges are split where the face is split, so no pinholes show along them
    const zi = z, ze = z - f * b;
    for (let i = 0; i < 3; i++) { quad([[xs[i], b, zi], [xs[i + 1], b, zi], [xo[i + 1], 0, ze], [xo[i], 0, ze]], out, 1.12); quad([[xs[i], h - b, zi], [xs[i + 1], h - b, zi], [xo[i + 1], h, ze], [xo[i], h, ze]], out, 0.55); }
    for (let j = 0; j < 5; j++) { quad([[b, ys[j], zi], [b, ys[j + 1], zi], [0, yo[j + 1], ze], [0, yo[j], ze]], out, 1.12); quad([[w - b, ys[j], zi], [w - b, ys[j + 1], zi], [w, yo[j + 1], ze], [w, yo[j], ze]], out, 1.12); }
  }
  const rim = []; for (let j = 0; j < 5; j++) for (const x of [0, w]) rim.push([[x, yo[j]], [x, yo[j + 1]], [x ? 1 : -1, 0, 0]]); for (let i = 0; i < 3; i++) for (const y of [0, h]) rim.push([[xo[i], y], [xo[i + 1], y], [0, y ? 1 : -1, 0]]);
  for (const [a, c, n] of rim) quad([[...a, -b], [...c, -b], [...c, b - t], [...a, b - t]], n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return crisp(g, 0.9);
}

function build({ state = 'closed', color = RED, link = SKY } = {}) {
  const m = new Model(), open = state === 'open', wood = solid(M(0xffffff, { tex: woodTex(), glow: 0.36 })), gloss = solid(M(0xffffff, { kind: 'gloss', reflect: 0.012, tex: leafTex(new THREE.Color(color).getHex()), glow: 0.36 }));
  m.add(turnUV(beam(box(-1.5, 0, 1.5, STEP), 1.3)), wood);
  for (const s of [-1, 1]) { const o = s > 0 ? [[IN, STEP - 0.04], [OUT + 0.07, STEP - 0.04], [OUT, TOP + 0.04], [IN, TOP + 0.04]] : [[-OUT - 0.07, STEP - 0.04], [-IN, STEP - 0.04], [-IN, TOP + 0.04], [-OUT, TOP + 0.04]]; m.add(shiftUV(beam(o, DEEP), s * 0.2, s * 0.35), wood); }
  m.add(turnUV(beam(box(-1.48, TOP, 1.48, HEAD + 0.03), DEEP + 0.12)), wood);
  m.add(flat(beam(box(-1.66, HEAD, 1.66, CAP), DEEP + 0.34), YELLOW), wood);
  // the sign goes through the lintel and shows on both sides; the node `emblem` holds its two pictures
  const mid = (TOP + HEAD) / 2, face = DEEP / 2 + 0.105, E = m.node('emblem');
  m.add(flat(beam(box(-0.42, mid - 0.2, 0.42, mid + 0.2), face * 2, 0.014), link), wood, { ao: false });
  for (const f of [1, -1]) m.add(panel(0.812, 0.372), M(0xffffff, { tex: signTex(link), kind: 'glow' }), { in: E, p: [0, mid, f * (face + 0.004)], r: [0, f > 0 ? 0 : Math.PI, 0], ao: false, shadow: false });
  const d = m.node('door', [HX, FOOT, HZ], m.root, [0, open ? OPEN : 0, 0]);
  m.add(dye(leafGeo(), 0.25), gloss, { in: d, ao: false });
  for (const f of [0, 1]) { const k = lathe([[0.05, -0.01], [0.05, 0.05], [0.09, 0.07], [0.117, 0.108], [0.12, 0.155], [0.1, 0.2], [0.06, 0.23], [0, 0.24]], { seg: 14, fillet: 0, cos: 0.4 }); k.rotateX(Math.PI / 2); m.add(dye(k, 0.75), gloss, { in: d, p: [LEAF.w - 0.135, 1.34, f ? -LEAF.t : 0], r: [0, f ? Math.PI : 0, 0], ao: false }); }
  if (open) {
    const w = IN + 0.01, o = [[-w, 0], [w, 0], [w, TOP - STEP + 0.01], [-w, TOP - STEP + 0.01]];
    // each layer carries its own mirror image, so the back costs no extra draws. The step in depth is divided by the layer's size because ripple() scales it
    const both = { node: (...a) => m.node(...a), add: (g, mat, q) => { const i = +q.in.name.slice(-1); m.add(g, mat, q); m.add(g, mat, { ...q, p: [0, 0, -2 * i * 0.012 / SIZE[i]], r: [0, Math.PI, 0] }); } };
    portal(both, o, link, { at: [0, STEP + 0.002, 0] });
  }
  const g = m.done({ ao: 0.4 });
  if (open) { ripple(g, 0); let far; g.traverse((o) => { if (o.isMesh && /^portal/.test(o.parent.name)) { if (!far) { far = o.material.clone(); far.polygonOffset = true; far.polygonOffsetFactor = 2; } o.material = far; } }); } // seen exactly edge-on, the thin sheets must not glint through the posts
  return g;
}

export default {
  id: 'link_door', label: 'Level Link Door', family: 'Level flow', size: [3.32, 3.65, 1.3], build,
  animate(g, t, { state } = {}) {
    if (state !== 'open') return;
    ripple(g, t); const d = g.getObjectByName('door'); if (d) d.rotation.y = OPEN + 0.03 * Math.sin(t * 0.9);
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Blue, closed', opts: { color: 0x3f74d6 } }, { label: 'Blue, open', opts: { color: 0x3f74d6, state: 'open' } }],
  palette: [{ key: 'door', label: 'Door', design: '#d9503f' }, { key: 'link', label: 'Sign and way through', design: '#6a6be0' }],
  hitbox: ({ state } = {}) => {
    const open = state === 'open', c = Math.cos(OPEN), n = Math.sin(OPEN), L = LEAF.w / 2, k = -LEAF.t / 2;
    return [
      { type: 'box', size: [3, STEP, 1.3], pos: [0, 0, 0], note: 'step' },
      ...[-1, 1].map((s) => ({ type: 'box', size: [OUT - IN + 0.05, TOP - STEP, DEEP], pos: [s * (IN + OUT + 0.05) / 2, STEP, 0], note: 'post' })),
      { type: 'box', size: [2.96, HEAD - TOP, DEEP + 0.12], pos: [0, TOP, 0], note: 'lintel' }, { type: 'box', size: [3.32, CAP - HEAD, DEEP + 0.34], pos: [0, HEAD, 0], note: 'top board' },
      { type: 'box', size: [LEAF.w, LEAF.h, LEAF.t], pos: open ? [HX + c * L + n * k, FOOT, HZ - n * L + c * k] : [HX + L, FOOT, HZ + k], rot: [0, open ? OPEN : 0, 0], note: open ? 'open door' : 'shut door' },
    ];
  },
  blurb: 'A wooden front door that stands on its own and leads to another level. Two posts, a lintel with a yellow board on top, and a painted door with two big panels.',
  notes: 'A plain front door standing by itself on a wooden step. The sign on the lintel, front and back, is where the game shows the level it leads to. When it is linked the door stands open and the way through shows, from both sides, as doorways inside doorways.',
};
