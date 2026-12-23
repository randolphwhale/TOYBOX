// A weighing and trading post. Goods go in the hanging crate, coins lie in the hanging dish: a sale throws the balance over, a coin leaps out of the dish and the beam swings itself calm.
import { THREE, Model, M, V3, TAU, clamp, mix, sstep, rng, lathe, extrude, tube, rectPts, picture, panel, paint, css, tint } from '../worldkit.js';
import { plank, wood, coin, onePts, PINE } from './_scenery_craft.js';
const CLOTH = 0xff5a7a, FRAME = 0x9c5a34, MAT = 0xffc928, NAMED = { teal: 0x22c2ae, berry: CLOTH, grape: 0x9a63e0 }, CREAM = 0xfff1d6, GOLD = 0xffd31a, BRASS = 0xf5a024;
const FACE = { w: 1.5, h: 0.42, bg: '#fff3d6', ink: '#4a2612' }, PAD = [0, 0, 1.9];
const HUB = [0, 2.13, 0.13], ARM = 1.17, MZ = -0.12, TOP = 1.1;                                  // balance pivot, half beam, mast z, counter top
const EAVE = 2.74, PEAK = 3.26, CW = 1.29, CD = 0.72, REST = -0.06, LOOP = 3.4;                 // canopy half sizes; tilt at rest (coins outweigh the empty crate)
const hex = (c, d) => (c == null || c === '' ? d : NAMED[c] ?? new THREE.Color(c).getHex());

// ------------------------------------------------------------------ painted sheet: left half the round woven mat, right half the striped cloth
const sheetTex = (cloth, mat) => paint(`md_seller_${cloth}_${mat}`, 512, 256, 0, (g) => {
  const R = rng(7), c0 = 128; g.fillStyle = css(tint(mat, -0.1, 0, -0.02)); g.fillRect(0, 0, 256, 256);
  // coils of plaited straw, outside in: [outer radius, width, colour]
  for (const [r, w, c] of [[127, 21, mat], [106, 12, cloth], [94, 16, mat], [78, 16, tint(mat, 0.13, 0, 0.01)], [62, 62, CREAM]]) {
    g.fillStyle = css(c); g.beginPath(); g.arc(c0, c0, r, 0, TAU); g.fill();
    if (w < 60) { const n = Math.round(TAU * r / (w * 1.05)); for (let i = 0; i < n; i++) { const a = i / n * TAU; g.save(); g.translate(c0, c0); g.rotate(a); g.translate(r - w / 2, 0); g.rotate(0.62);
      g.fillStyle = css(tint(c, -0.13, 0.02, -0.022), 0.75); g.beginPath(); g.ellipse(0, 0, w * 0.66, w * 0.12, 0, 0, 7); g.fill(); g.fillStyle = css(tint(c, 0.12, 0.05, 0.012), 0.8); g.beginPath(); g.ellipse(0, -w * 0.34, w * 0.5, w * 0.15, 0, 0, 7); g.fill(); g.restore(); } }
    g.strokeStyle = css(tint(mat, -0.24, 0.05, -0.035), 0.6); g.lineWidth = 2.4; g.beginPath(); g.arc(c0, c0, r - 0.5, 0, TAU); g.stroke();
  }
  for (let r = 12; r < 60; r += 9) { g.strokeStyle = css(tint(CREAM, -0.14, -0.1), 0.45); g.lineWidth = 1.6; g.beginPath(); g.arc(c0, c0, r, 0, TAU); g.stroke(); }
  // two shoe prints, toes to the counter: stand here
  for (const s of [-1, 1]) { g.save(); g.translate(c0 + s * 20, c0); g.rotate(s * 0.1); g.fillStyle = css(tint(mat, -0.2, 0.02, -0.045)); g.beginPath(); g.moveTo(0, -40); g.bezierCurveTo(s * 17, -40, s * 21, -12, s * 12, 7); g.lineTo(s * -9, 7); g.bezierCurveTo(s * -14, -14, s * -14, -38, 0, -40); g.fill();
    g.beginPath(); g.moveTo(s * -9, 13); g.lineTo(s * 11.5, 13); g.bezierCurveTo(s * 13, 42, s * -12, 42, s * -9, 13); g.fill(); g.restore(); }
  // cloth: nine stripes across, hem at the bottom, peak at the top; v 0..0.25 is the hanging edge
  for (let i = 0; i < 9; i++) { const x = 256 + i * 256 / 9, w = 256 / 9, c = i % 2 ? CREAM : cloth, sh = i % 2 ? tint(CREAM, -0.16, -0.25, 0.62) : tint(c, -0.17, 0, -0.03);
    g.fillStyle = css(c); g.fillRect(x, 0, w + 1, 256); const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, css(sh, 0.55)); q.addColorStop(0.22, css(sh, 0)); q.addColorStop(0.35, css(0xffffff, 0.22)); q.addColorStop(0.6, css(0xffffff, 0)); q.addColorStop(1, css(sh, 0.4)); g.fillStyle = q; g.fillRect(x, 0, w + 1, 256);
    const v = g.createLinearGradient(0, 0, 0, 192); v.addColorStop(0, css(sh, 0.55)); v.addColorStop(0.25, css(sh, 0)); v.addColorStop(0.8, css(0xffffff, 0.12)); v.addColorStop(1, css(0xffffff, 0.3)); g.fillStyle = v; g.fillRect(x, 0, w + 1, 192);
    const e = g.createLinearGradient(0, 192, 0, 256); e.addColorStop(0, css(sh, 0.85)); e.addColorStop(0.35, css(sh, 0.12)); e.addColorStop(1, css(sh, 0)); g.fillStyle = e; g.fillRect(x, 192, w + 1, 64); }
}, { repeat: false });
const inHalf = (g, half, f) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const [u, v] = f(p.getX(i), p.getY(i), p.getZ(i), i); uv[i * 2] = (half + clamp(u, 0.004, 0.996)) / 2; uv[i * 2 + 1] = clamp(v, 0.004, 0.996); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };

// ------------------------------------------------------------------ helpers
const cull = (g0, drop) => { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array, P = [], N = [], T = []; // leave out faces nobody can ever see
  for (let i = 0; i < p.length; i += 9) { const m = [0, 1, 2].map((k) => (n[i + k] + n[i + 3 + k] + n[i + 6 + k]) / 3), c = [0, 1, 2].map((k) => (p[i + k] + p[i + 3 + k] + p[i + 6 + k]) / 3); if (drop(m, c)) continue; for (let k = 0; k < 9; k++) { P.push(p[i + k]); N.push(n[i + k]); } for (let k = 0; k < 6; k++) T.push(u[i / 9 * 6 + k]); }
  const o = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; o.setAttribute('position', new F(P, 3)); o.setAttribute('normal', new F(N, 3)); o.setAttribute('uv', new F(T, 2)); return o; };
// a plain sawn board of twelve triangles for the small parts; its edge light is painted. Length along `axis`, broad face +-Z. open: no end faces
const strip = (len, wide, thick, axis = 'x', seed = 1, open = true) => { const g = new THREE.BoxGeometry(wide, len, thick).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, R = rng(seed * 131 + 7), c = (R() * 4) | 0, off = R();
  for (let i = 0; i < p.count; i++) u.setXY(i, (c * 56 + 2 + (Math.abs(n.getX(i)) > 0.5 ? 0.12 : 0.5 + p.getX(i) / wide) * 52) / 256, p.getY(i) / 1.6 + off);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return open ? cull(g, (q) => Math.abs(q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2]) > 0.9) : g; };
const ratio = (c, base) => { const a = new THREE.Color(c), b = new THREE.Color(base); return new THREE.Color(a.r / b.r, a.g / b.g, a.b / b.b); };       // colour as a tone on a shared material
const quads = (nu, nv, f) => { const P = [], S = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push(...f((i + a) / nu, (j + b) / nv)); S.push((i + a) / nu, (j + b) / nv); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(S, 2)); g.computeVertexNormals(); return g; };
const words = (text) => picture(`md_seller_sign_${text}`, 256, 72, (g, W, H) => { g.fillStyle = FACE.bg; g.fillRect(0, 0, W, H); let px = 54; const F = () => { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; }; F(); while (px > 14 && g.measureText(text).width > W * 0.92) { px--; F(); }
  g.fillStyle = FACE.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H * 0.54); });

export default {
  id: 'md_seller', label: 'Seller', family: 'Signs and shops', size: [3.23, 3.44, 4.14],
  textFace: () => ({ node: 'face', ...FACE }),
  build(o = {}) {
    const cloth = hex(o.color, CLOTH), base = hex(o.wood, PINE), frame = hex(o.frame, FRAME), mat = hex(o.mat, MAT), m = new Model(), W = wood(base), G = M(0xffc02e, { kind: 'metal', reflect: 0.26, glow: 0.2 }), Y = M(GOLD, { kind: 'gloss', reflect: 0.12, glow: 0.16 }), A = M(0xffffff, { tex: sheetTex(cloth, mat), side: THREE.DoubleSide, glow: 0.1, rim: 0.1 });
    const dark = ratio(frame, base), brass = ratio(BRASS, 0xffc02e), money = ratio(0xffcf22, 0xffc02e), red = (k) => (x, y) => mix(k, 1, sstep(-0.5, 0.2, y));
    // ---- counter: four corner posts, rails, upright boards set back between them, a thick three-board top
    for (const x of [-1.36, 1.36]) for (const z of [-0.4, 0.4]) m.add(cull(plank(1.01, 0.2, 0.2, { seed: x * 3 + z, bevel: 0.025 }), (n) => Math.abs(n[1]) > 0.5), W, { p: [x, 0.505, z], tone: dark });
    for (const s of [1, -1]) {
      for (let i = 0; i < 7; i++) m.add(cull(plank(0.92, 0.364, 0.06, { seed: i + s * 9 + 20, col: (i * 3 + (s > 0 ? 0 : 1)) % 4, bevel: 0.018 }), (n) => n[2] < 0.3 || Math.abs(n[1]) > 0.5), W, { p: [(i - 3) * 0.362, 0.5, s * 0.36], r: [0, s < 0 ? Math.PI : 0, 0], shade: red(0.86), tone: ratio(tint(base, 0.05, 0.12, -0.008), base) });
      for (const [y, h] of [[0.09, 0.17], [0.93, 0.13]]) m.add(cull(plank(2.54, h, 0.09, { axis: 'x', seed: y * 40 + s }), (n) => n[2] < -0.5 || Math.abs(n[0]) > 0.5), W, { p: [0, y, s * 0.41], r: [0, s < 0 ? Math.PI : 0, 0], tone: dark });
      for (const y of [0.25, 0.725]) m.add(cull(plank(0.62, 0.477, 0.06, { axis: 'x', seed: y * 30 + s * 2 }), (n) => n[2] < 0.3 || Math.abs(n[0]) > 0.5), W, { p: [s * 1.36, y, 0], r: [0, s * Math.PI / 2, 0], shade: 0.97, tone: ratio(tint(base, 0.05, 0.12, -0.008), base) });
    }
    for (let i = 0; i < 3; i++) m.add(plank(3.0 + (i === 1 ? 0.05 : 0), 0.385, 0.1, { axis: 'x', seed: i + 3, col: i, bevel: 0.022 }).rotateX(-Math.PI / 2), W, { p: [[0.01, -0.01, 0][i], TOP - 0.05, (i - 1) * 0.39], tone: ratio(tint(frame, 0.1, 0.06, 0.012), base) });
    // ---- mast: runs through the counter top up to the canopy, with a collar where it lands and two braces under the canopy
    m.add(cull(plank(PEAK - TOP - 0.18, 0.26, 0.24, { ends: [1.1, 0.8], bevel: 0.03, seed: 4 }), (n) => Math.abs(n[1]) > 0.5), W, { p: [0, (PEAK - 0.18 + TOP) / 2, MZ], tone: dark });
    m.add(cull(plank(0.12, 0.42, 0.4, { bevel: 0.025, seed: 5 }), (n) => n[1] < -0.5), W, { p: [0, TOP + 0.06, MZ], tone: dark });
    for (const s of [-1, 1]) { m.add(strip(0.72, 0.1, 0.09, 'y', 6 + s), W, { p: [s * 0.32, 2.5, MZ - 0.04], r: [0, 0, -s * 0.85], tone: dark });
      for (const [p, l, r] of [[[0, EAVE - 0.05, MZ + s * (CD - 0.05)], CW * 2 - 0.06, 0], [[s * (CW - 0.05), EAVE - 0.05, MZ], CD * 2 - 0.1, Math.PI / 2]]) m.add(strip(l, 0.08, 0.06, 'x', 8 + s), W, { p, r: [0, r, 0], tone: dark }); }
    m.add(strip(CD * 2 - 0.1, 0.09, 0.08, 'z', 12), W, { p: [0, EAVE - 0.07, MZ], tone: dark });
    // ---- canopy: four sagging slopes, a corded edge and a hanging hem cut in tabs, one per stripe
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, w = k % 2 ? CD : CW, d = k % 2 ? CW : CD, n = k % 2 ? 5 : 9, u0 = k % 2 ? 2 / 9 : 0, uw = n / 9, r = [0, a, 0], p = [0, 0, MZ], at = (u) => u0 + u * uw;
      const slope = quads(1, 4, (u, v) => { const q = 1 - v * 0.93; return [(u * 2 - 1) * w * q, EAVE + (PEAK - EAVE) * (v * 0.72 + v * v * 0.28), d * q]; });
      m.add(inHalf(slope, 1, (x, y, z) => { const v = 1 - z / d; return [at(0.5 + x / (2 * w)), 0.25 + 0.75 * v / 0.93]; }), A, { p, r, ao: false });
      const hem = [0, 0.13, 0.5, 0.87].flatMap((f, j) => [[f, [0, 0.75, 1, 0.75][j]]]), H = []; for (let i = 0; i < n; i++) for (const [f, e] of hem) H.push([(i + f) / n, e]); H.push([1, 0]);
      const val = quads(H.length - 1, 1, (u, v) => { const [f, e] = H[Math.round(u * (H.length - 1))]; return [(f * 2 - 1) * w, EAVE - (1 - v) * (0.13 + 0.08 * e), d + (1 - v) * 0.02]; });
      m.add(inHalf(val, 1, (x, y) => [at(0.5 + x / (2 * w)), 0.25 - (EAVE - y)]), A, { p, r, ao: false });
      m.add(inHalf(new THREE.BoxGeometry(w * 2 + 0.05, 0.05, 0.05), 1, () => [0.055, 0.6]), A, { p: [Math.sin(a) * d, EAVE, MZ + Math.cos(a) * d], r, ao: false, shade: 0.8 });
    }
    m.add(lathe([[0.15, 0], [0.13, 0.05], [0.06, 0.08], [0.1, 0.16], [0.07, 0.23], [0, 0.26]], { seg: 10, fillet: 0 }), G, { p: [0, PEAK - 0.075, MZ], ao: false, tone: brass });
    // ---- sign: a cream board held by two battens on the front edge of the canopy
    const sz = MZ + CD + 0.075; m.add(plank(1.62, 0.5, 0.08, { axis: 'x', seed: 2, bevel: 0.02 }), W, { p: [0, 2.69, sz], tone: dark, ao: false });
    for (const s of [-1, 1]) m.add(plank(0.64, 0.12, 0.13, { seed: 30 + s, bevel: 0.02 }), W, { p: [s * 0.8, 2.7, sz + 0.01], tone: ratio(tint(frame, 0.1, 0.06, 0.012), base), ao: false });
    m.add(panel(FACE.w - 0.04, FACE.h), M(0xffffff, { tex: words(String(o.name || 'SELL')), glow: 0.25 }), { in: m.node('face', [0, 2.69, sz + 0.056]), ao: false, shadow: false });
    // ---- on the counter: the cash box and loose coins
    const cx = 0.44, cz = 0.05; m.add(strip(0.44, 0.24, 0.36, 'x', 14, false), W, { p: [cx, TOP + 0.12, cz], tone: ratio(tint(frame, -0.03, 0.05, -0.02), base) });
    m.add(cull(plank(0.48, 0.41, 0.09, { axis: 'x', seed: 15, bevel: 0.03 }).rotateX(-Math.PI / 2), () => false), W, { p: [cx, TOP + 0.285, cz], tone: dark });
    m.add(extrude([[-0.06, -0.08], [0.06, -0.08], [0.06, 0.08], [-0.06, 0.08]], 0.05, { bevel: 0, round: 0.03, steps: 1 }), G, { p: [cx, TOP + 0.2, cz + 0.205], tone: brass, ao: false });
    const small = (p, r, q, under = 0) => { m.add(lathe([[0.18, -0.03 - under], [0.2, 0], [0.18, 0.03], [0.14, 0.03], [0.13, 0.018], [0, 0.018]], { seg: 11, fillet: 0, cos: 0.6 }).rotateX(Math.PI / 2), G, { p, r, in: q, tone: money, ao: false }); m.add(extrude(onePts(0.18, 0.05), 0.02, { bevel: 0, round: 0 }), G, { p: V3(0, 0, 0.022).applyEuler(new THREE.Euler(...r, 'YXZ')).add(V3(...p)).toArray(), r, in: q, tone: ratio(0xfff9a0, 0xffc02e), ao: false }); };
    m.add(lathe([[0.18, 0], [0.2, 0.03], [0.18, 0.06], [0.2, 0.09], [0.18, 0.12]], { seg: 12, fillet: 0, cos: 0.8 }), G, { p: [-0.48, TOP, 0.1], ao: false, tone: ratio(0xffc81e, 0xffc02e) }); small([-0.465, TOP + 0.15, 0.1], [-Math.PI / 2, 0.5, 0], m.root);
    // ---- the balance: a brass beam on a round boss, a slatted crate on ropes for the goods, a brass dish for the coins
    const beam = m.node('beam', HUB), L = m.node('crate', [-ARM, HUB[1], HUB[2]]), D = m.node('dish', [ARM, HUB[1], HUB[2]]);
    m.add(extrude([[-ARM - 0.05, -0.05], [-0.22, -0.07], [0, -0.16], [0.22, -0.07], [ARM + 0.05, -0.05], [ARM + 0.05, 0.04], [0.24, 0.1], [0, 0.18], [-0.24, 0.1], [-ARM - 0.05, 0.04]], 0.1, { bevel: 0.024, round: 0, steps: 1, bseg: 1 }), G, { in: beam, tone: brass, ao: false, shade: (x, y) => mix(0.72, 1.16, sstep(-0.12, 0.09, y)) });
    for (const s of [-1, 1]) m.add(lathe([[0.075, -0.075], [0.075, 0.075], [0.045, 0.1], [0, 0.1]], { seg: 8, fillet: 0 }).rotateX(Math.PI / 2), G, { in: beam, p: [s * ARM, -0.005, 0], ao: false });
    m.add(lathe([[0.13, -0.13], [0.13, 0.03], [0.1, 0.09], [0, 0.1]], { seg: 12, fillet: 0 }).rotateX(Math.PI / 2), G, { in: beam, ao: false });
    const cord = (q, mt, a, b, r, tone) => m.add(tube([a, b], r, r, { seg: 4, rings: 1, caps: false }), mt, { in: q, tone, ao: false }), rope = ratio(0xffe2a8, base);
    const S = 0.8, SB = -0.72, SH = 0.36; for (const a of [-1, 1]) for (const b of [-1, 1]) cord(L, W, [0, -0.03, 0], [a * 0.355, SB + SH, b * 0.355], 0.02, rope);
    for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2; for (let j = 0; j < 2; j++) m.add(strip(S - 0.06 + (k % 2 ? 0.045 : -0.05), 0.16, 0.05, 'x', k * 2 + j, !(k % 2)), W, { in: L, p: [Math.sin(t) * (S / 2 - 0.03), SB + 0.1 + j * 0.185, Math.cos(t) * (S / 2 - 0.03)], r: [0, t, 0], ao: false, tone: ratio(tint(base, 0.03, 0.12, -0.012), base), shade: j ? 1.05 : 0.9 }); }
    m.add(strip(S - 0.08, S - 0.08, 0.04, 'x', 9).rotateX(-Math.PI / 2), W, { in: L, p: [0, SB + 0.04, 0], tone: dark, ao: false });
    for (const a of [1.35, Math.PI, -1.35]) cord(D, G, [0, -0.03, 0], [Math.sin(a) * 0.45, -0.54, Math.cos(a) * 0.45], 0.02, brass);
    m.add(lathe([[0, -0.7], [0.2, -0.69], [0.38, -0.63], [0.5, -0.52], [0.465, -0.515], [0.35, -0.605], [0, -0.66]], { seg: 16, fillet: 0, cos: 0.7 }), G, { in: D, tone: brass, ao: false });
    small([-0.17, -0.58, -0.02], [-1.42, 0.5, 0], D); small([0.15, -0.55, -0.13], [-1.38, -0.5, 0], D);
    // the coin that leaps: one draw call, its pale bar baked as a tone on the same gold
    const c = m.node('coin', [ARM, 1.7, 0.2]), n0 = m.items.length; coin(m, 0.24, { in: c }, { seg: 12 }); const bar = ratio(0xfff07a, GOLD); for (const it of m.items.slice(n0)) if (it.mat !== Y) { it.mat = Y; it.shadow = true; const q = it.g.attributes.color.array; for (let i = 0; i < q.length; i += 3) { q[i] *= bar.r; q[i + 1] *= bar.g; q[i + 2] *= bar.b; } }
    // ---- woven mat, 5 cm thick with a rolled edge
    m.add(inHalf(lathe([[1.4, 0], [1.375, 0.05], [1.18, 0.05], [0, 0.038]], { seg: 32, fillet: 0 }), 0, (x, y, z) => [0.5 + x / 2.8, 0.5 - z / 2.8]), A, { p: PAD, ao: false });
    const g = m.done({ ao: 0.26, reach: 0.3 }); this.animate(g, 0); return g;
  },
  // One sale, 3.4 s, starts and ends at rest: the dish dips (anticipation), the crate slams down, a coin is flung out, lands with a clink and the beam swings calm.
  animate(g, t) {
    const k = ((t % LOOP) + LOOP) % LOOP, n = (q) => g.getObjectByName(q), HIT = 0.72, LAND = 1.42;
    const tilt = (q) => q < 0.35 ? REST : q < 0.62 ? mix(REST, -0.13, sstep(0.35, 0.58, q)) : q < HIT ? mix(-0.13, 0.2, ((q - 0.62) / (HIT - 0.62)) ** 2) : q < LAND ? 0.15 + 0.05 * Math.cos((q - HIT) * 17) * Math.exp(-(q - HIT) * 4.5)
      : mix(REST + 0.21 * Math.exp(-(q - LAND) * 3.4) * Math.cos((q - LAND) * 9.5), REST, sstep(LOOP - 0.7, LOOP, q));
    const a = tilt(k), vel = (tilt(k) - tilt(Math.max(0, k - 0.07))) / 0.07, sw = clamp(vel * 0.035, -0.12, 0.12); n('beam').rotation.z = a;
    const end = (s, q) => [HUB[0] + s * Math.cos(q) * ARM, HUB[1] + s * Math.sin(q) * ARM, HUB[2]];
    n('crate').position.set(...end(-1, a)); n('crate').rotation.z = sw; const [dx, dy, dz] = end(1, a); n('dish').position.set(dx, dy, dz); n('dish').rotation.z = sw;
    const c = n('coin'), h = clamp((k - HIT + 0.04) / (LAND - HIT + 0.04)), f = 4 * h * (1 - h), q = k - LAND, sq = q > 0 ? 0.2 * Math.exp(-q * 9) * Math.cos(q * 24) * (1 - sstep(0.6, 0.9, q)) : 0;
    c.position.set(dx + 0.02 + f * 0.05, dy - 0.465 + f * 0.95, dz + 0.11 + f * 0.62); c.rotation.set(-0.95 + 0.95 * sstep(0, 0.25, h) * (1 - sstep(0.75, 1, h)), TAU * 2 * h, 0, 'XYZ'); c.scale.set(1 + sq * 0.5, 1 - sq, 1);
  },
  variants: [{ label: 'Pink', opts: {} }, { label: 'Teal', opts: { color: 'teal' } }, { label: 'Grape, own name', opts: { color: 'grape', name: 'Berry Barn' } }],
  palette: [{ key: 'color', label: 'Cloth', design: '#ff5a7a' }, { key: 'wood', label: 'Boards', design: '#dea75f' }, { key: 'frame', label: 'Frame', design: '#9c5a34' }, { key: 'mat', label: 'Mat', design: '#ffc928' }],
  hitbox: [
    { type: 'box', size: [3, 1.1, 1.17], pos: [0, 0, 0], note: 'counter, stand on it' }, { type: 'box', size: [0.28, 1.5, 0.26], pos: [0, 1.1, MZ], note: 'mast' },
    { type: 'box', size: [2.6, 0.4, 1.56], pos: [0, 2.52, MZ + 0.05], bouncy: true, note: 'canopy edge, bouncy' }, { type: 'box', size: [1.2, 0.3, 0.68], pos: [0, 2.92, MZ], bouncy: true, note: 'canopy top, bouncy' },
    { type: 'cylinder', size: [1.4, 0.05], pos: PAD, note: 'flat selling mat' }, { type: 'cylinder', size: [1.7, 2], pos: PAD, sensor: true, note: 'stand on the mat to sell what you carry' },
  ],
  notes: 'A trading post with a big brass balance: your goods go in the hanging crate and the coins wait in the dish. When you sell, the crate drops, a coin is flung out of the dish and lands back with a clink while the beam swings calm. Stand on the woven mat with the shoe prints to sell; the counter, mast and canopy are solid, the canopy is bouncy, and the swinging crate and dish can be walked through.',
};
