// Sticker Book: a fat spiral-bound album propped on an easel of giant crayons, with a ruler for a ledge.
import { Model, M, V3, TAU, THREE, rbox, lathe, extrude, tube, warp, starPts, heartPts, clamp } from '../worldkit.js';
import { sticker, emptySpot, peelSticker } from './_stickers.js';

const LEAN = 0.42, FOOT_Z = 0.4, ALONG = 0.72; // the easel leans back; ALONG = where the ledge sits up the legs
const COVER = 0xff5c7c, BW = 0.645, BH = 0.94, OPEN = 0.1;
const TABS = [0xffcf2e, 0x5fd3ff, 0x8be04e, 0xb98bff];

// Crayon standing on its flat end at the origin, pointing up +Y
function crayon(add, L, R, tone, wrap, o) {
  const G = (g, t) => add(g, t, o), S = { seg: 12, steps: 1, cos: 0.6 };
  G(lathe([[0, 0], [R, 0], [R, 0.13]], { ...S, fillet: 0.022 }), tone);
  G(lathe([[R, L - 0.32], [R, L - 0.21], [R * 0.84, L - 0.19], [R * 0.4, L - 0.02], [0, L]], { ...S, fillet: 0.022 }), tone);
  G(lathe([[R * 0.9, 0.11], [R + 0.013, 0.12], [R + 0.013, L - 0.3], [R * 0.9, L - 0.29]], { ...S, fillet: 0 }), wrap);
  for (const y of [0.17, L - 0.4]) G(lathe([[R, y], [R + 0.024, y + 0.008], [R + 0.024, y + 0.047], [R, y + 0.055]], { ...S, fillet: 0 }), tone);
}
// One page: bends down into the spiral, then lies flat. s = side, x runs away from the spine
const page = (s, w, h, t, z) => warp(new THREE.BoxGeometry(w, h, t, 6, 1, 1).translate(s * (w / 2 + 0.035), h / 2, z), (v) => { const k = clamp(1 - (Math.abs(v.x) - 0.035) / 0.15); v.z -= 0.035 * k * k; }, 0.6);
const mat4 = (p, r) => new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), V3(1, 1, 1));

export default {
  id: 'sticker_book', label: 'Sticker Book', family: 'Waves, stickers and boxes', size: [1.3, 2.2, 1],
  build() {
    const m = new Model(), gloss = M(0xffffff, { kind: 'gloss' });
    const add = (g, tone, o = {}) => m.add(g, gloss, { tone, ...o });
    const EASEL = mat4([0, 0, FOOT_Z], [-LEAN, 0, 0]), BOOK = EASEL.clone().multiply(mat4([0, ALONG + 0.015, 0.13], [0, 0, 0]));
    // still parts are baked straight into the model, in the easel's or the book's own space
    const on = (S) => (g, tone, { p = [0, 0, 0], r = [0, 0, 0], ...o } = {}) => { const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(S.clone().multiply(mat4(p, r))); add(q, tone, o); };
    const slope = on(EASEL), book = on(BOOK);
    // easel of three crayons
    for (const [s, c, w] of [[-1, 0x42c93a, 0xa6f060], [1, 0x2f9cf5, 0x86d8ff]]) crayon(slope, 1.98, 0.092, c, w, { p: [s * 0.5, -0.02, 0], r: [0, 0, s * 0.1] });
    crayon(add, 1.62, 0.092, 0x9a5cf0, 0xd4b0ff, { p: [0, -0.01, -0.54], r: [0.2, 0, 0] });
    slope(rbox(1.04, 0.13, 0.08, 0.03, { seg: 1 }), 0xffe08a, { p: [0, 1.4, -0.1] }); // cross bar behind the book
    // ruler ledge
    slope(rbox(1.36, 0.075, 0.32, 0.025, { seg: 1 }), 0xffd034, { p: [0, ALONG - 0.075, 0.2] });
    slope(rbox(1.36, 0.14, 0.07, 0.028, { seg: 1 }), 0xffd034, { p: [0, ALONG - 0.075, 0.36] });
    for (let i = 0; i < 11; i++) { const h = i % 5 ? 0.05 : 0.085; slope(new THREE.PlaneGeometry(0.028, h), 0x9a4a10, { p: [-0.6 + i * 0.12, ALONG + 0.055 - h / 2, 0.397], ao: false }); }

    // ---- the album
    for (const s of [-1, 1]) {
      const T = mat4([0, 0, 0], [0, -s * OPEN, 0]), half = on(BOOK.clone().multiply(T));
      half(extrude(s > 0 ? [[0.03, 0, 0.02], [BW, 0, 0.11], [BW, BH, 0.11], [0.03, BH, 0.02]] : [[-BW, 0, 0.11], [-0.03, 0, 0.02], [-0.03, BH, 0.02], [-BW, BH, 0.11]], 0.075, { bevel: 0.03, steps: 3, bseg: 2 }), COVER);
      half(page(s, BW - 0.095, BH - 0.1, 0.06, 0.06), 0xf7e3bd, { p: [0, 0.05, 0] });
      TABS.forEach((t, i) => { if (s > 0 || i < 2) half(new THREE.BoxGeometry(0.16, 0.15, 0.03).translate(0, 0.075, 0), s > 0 ? t : TABS[3 - i], { p: [s * (BW - 0.005), s > 0 ? 0.72 - i * 0.19 : 0.64 - i * 0.21, 0.066] }); });
      const pg = m.node(s < 0 ? 'pageL' : 'pageR', [0, 0, 0]); BOOK.clone().multiply(T).multiply(mat4([0, 0, 0.095], [0, 0, 0])).decompose(pg.position, pg.quaternion, pg.scale); pg.rotation.order = 'XYZ';
      // the animation turns an inner node about the spine
      const leaf = m.node(s < 0 ? 'leafL' : 'leafR', [0, 0, 0], pg), Q = { in: leaf, ao: false }, Z = 0.012;
      add(page(s, BW - 0.1, BH - 0.11, 0.015, 0.004), 0xffffff, { in: leaf, p: [0, 0.055, 0], ao: false, shade: (x) => 1.04 - 0.3 * clamp(1 - Math.abs(x) / 0.17) });
      const st = (k, x, y, sc, r = 0, o) => m.add(sticker(k, o), gloss, { ...Q, p: [s * x, y, Z], s: sc, r: [0, 0, r] });
      if (s < 0) { st('rainbow', 0.355, 0.7, 0.41, 0.08); st('fish', 0.235, 0.405, 0.25, -0.12); st('heart', 0.47, 0.36, 0.25, 0.2); st('flower', 0.24, 0.175, 0.23, 0.1); st('bolt', 0.47, 0.14, 0.2, -0.1, { tone: 0xff9a2e }); }
      else { st('rocket', 0.22, 0.68, 0.39, -0.2); st('berry', 0.46, 0.4, 0.25, 0.15); st('star', 0.225, 0.26, 0.33, 0.12);
        m.add(emptySpot('butterfly', { fill: 0xd8efc0, line: 0x9a8a5a, w: 0.07 }), gloss, { ...Q, p: [0.47, 0.155, Z - 0.004], s: 0.2 });
        m.add(peelSticker(0x2fc46a, 0xfff07a), gloss, { in: m.node('peel', [0.45, 0.72, Z], leaf), s: 0.3, ao: false }); }
    }
    // spiral binding: fat rings through both edges
    for (let i = 0; i < 6; i++) { const y = 0.095 + i * 0.15; book(tube(Array.from({ length: 8 }, (_, k) => { const a = k / 8 * TAU; return V3(Math.cos(a) * 0.075, y + Math.sin(a) * 0.006, 0.055 + Math.sin(a) * 0.09); }), 0.023, 0.023, { seg: 5, rings: 10, closed: true }), 0xffd034); }
    // back cover: a star badge on each half
    for (const s of [-1, 1]) on(BOOK.clone().multiply(mat4([0, 0, 0], [0, -s * OPEN, 0])))(extrude(s < 0 ? starPts(0.2, 0.11) : heartPts(0.36, 18), 0.05, { bevel: 0.02, round: 0.04, steps: 1, bseg: 1 }), 0xffe08a, { p: [s * 0.3, 0.36, -0.04], r: [0, Math.PI, 0] });
    // the marker: a big star sticker turning over the book
    const spin = m.node('spin', [0, 2.02, -0.2]), sg = sticker('star', { h: 0.055, tone: 0xffd42e }); for (const f of [0, Math.PI]) m.add(sg, gloss, { in: spin, r: [0, f, 0], s: 0.5, ao: false });
    return m.done();
  },
  animate(g, t) {
    const n = (k) => g.getObjectByName(k), k = (t % 5) / 5, sp = n('spin'); sp.rotation.y = Math.sin(t * 1.2566) * 0.9; sp.rotation.z = Math.sin(t * 2.513) * 0.1; sp.position.y = 2.02 + Math.sin(t * 2.513) * 0.045;
    const lift = Math.sin(clamp(k / 0.55) * Math.PI) ** 2, f = Math.sin(t * 9); // a breeze lifts the right page, then the left one
    n('leafR').rotation.y = -0.34 * lift * (1 + 0.12 * f); n('peel').rotation.set(0.12 * lift * f, -0.1 * lift, 0); n('leafL').rotation.y = 0.16 * Math.sin(clamp((k - 0.5) / 0.45) * Math.PI) ** 2;
  },
  hitbox: [
    { type: 'box', size: [1.32, 0.98, 0.3], pos: [0, 0.6, 0.2], rot: [-LEAN, 0, 0], note: 'album and ruler' },
    { type: 'box', size: [1.2, 0.66, 0.96], pos: [0, 0, -0.08], note: 'crayon easel' },
    { type: 'box', size: [0.9, 0.9, 0.34], pos: [0, 0.66, -0.36], note: 'easel top' },
  ],
  notes: 'A fat spiral album full of glossy stickers, propped on an easel made of three giant crayons with a ruler for a ledge. Coloured tabs stick out of the pages, one sticker is peeling off its corner and one place is still empty. A breeze lifts the pages, the peeling sticker flutters and the star sticker turns above it to call you over. The album and the easel are solid.',
};
