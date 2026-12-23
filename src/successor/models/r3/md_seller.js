// A weighing and trading post. A tied sack of goods is tossed into the hanging crate, its weight throws the balance over and flings a coin from the hanging dish onto the mat.
// For the game: sell(group, seconds) poses one sale from 0 to SELL_TIME, rest(group, clock) is the waiting shop. animate loops both for the gallery.
import { THREE, Model, M, V3, TAU, clamp, mix, sstep, rng, skinGrid, lathe, extrude, tube, picture, panel, paint, css, tint } from '../worldkit.js';
import { plank, wood, onePts, PINE } from './_scenery_craft.js';
const CLOTH = 0xff5a7a, FRAME = 0x9c5a34, MAT = 0xffc928, NAMED = { teal: 0x22c2ae, berry: CLOTH, grape: 0x9a63e0 }, CREAM = 0xfff1d6, BRASS = 0xf5a024, GOODS = 0xe23a48;
const FACE = { w: 1.5, h: 0.42, bg: '#fff3d6', ink: '#4a2612' }, PAD = [0, 0, 1.9];
const HUB = [0, 2.13, 0.13], ARM = 1.17, MZ = -0.12, TOP = 1.1;                                  // balance pivot, half beam, mast z, counter top
const EAVE = 2.74, PEAK = 3.26, CW = 1.29, CD = 0.72, REST = -0.06;                 // canopy half sizes; tilt at rest (coins outweigh the empty crate)
const FLOOR = -0.695, LIE = [0.02, -0.465, 0.11];                                                // crate floor below its hook; where the big coin lies below the dish's hook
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
// the sack: goods colour from a deep shaded foot to a light shoulder, creases gathered up to a cream cord, a light cuff with a darker inside
const sackTex = (c) => paint(`md_seller_sack_${c}`, 128, 128, 0, (g) => { const y = (v) => 128 * (1 - v), q = g.createLinearGradient(0, y(0), 0, y(0.74)); for (const [t, l, h] of [[0, -0.2, -0.03], [0.3, -0.05, -0.012], [0.55, 0.03, 0.006], [0.78, 0.07, 0.012], [1, -0.16, -0.025]]) q.addColorStop(t, css(tint(c, l, 0.03, h))); g.fillStyle = q; g.fillRect(0, y(0.75), 128, 97);
  for (let i = 0; i < 6; i++) { const x = (i + 0.5) * 128 / 6; for (const [d, w, k, a] of [[0, 7, -0.2, 0.75], [6, 5, 0.17, 0.6]]) { g.fillStyle = css(tint(c, k, 0.03, k * 0.12), a); g.beginPath(); g.moveTo(x + d - w / 2, y(0.75)); g.quadraticCurveTo(x + d - w * 0.4, y(0.55), x + d + (i % 2 ? 3 : -2), y(0.24 + (i % 3) * 0.08)); g.quadraticCurveTo(x + d + w * 0.5, y(0.55), x + d + w / 2, y(0.75)); g.fill(); } }
  g.fillStyle = css(0xffe2a8); g.fillRect(0, y(0.795), 128, 7); g.fillStyle = css(0xc98a4a, 0.8); g.fillRect(0, y(0.757), 128, 2);
  const u = g.createLinearGradient(0, y(0.8), 0, 0); u.addColorStop(0, css(tint(c, -0.16, 0.02, -0.02))); u.addColorStop(0.6, css(tint(c, 0.05, 0.02, 0.008))); u.addColorStop(1, css(tint(c, 0.15, 0.02, 0.014))); g.fillStyle = u; g.fillRect(0, 0, 128, y(0.797)); }, { repeat: false });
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
// the brass beam: tapering arms swelling to the boss, with a crisp light band along the top edge and a dark underside. [x, bottom, top] stations, then the section front to back as [height 0..1, z, colour of the face that starts here]
const beamGeo = (() => { const S = [[-ARM - 0.05, -0.05, 0.045], [-0.24, -0.075, 0.1], [0, -0.16, 0.18], [0.24, -0.075, 0.1], [ARM + 0.05, -0.05, 0.045]], D = 0.05, HI = [2.1, 2.9, 7], TOPC = [1.3, 1.5, 2.6], MID = [0.98, 0.93, 0.85], LOW = [0.6, 0.46, 0.5], UND = [0.46, 0.33, 0.42];
  const sec = [['b', 0, D - 0.018, LOW], ['b', 0.018, D, LOW], ['b', 0.044, D, MID], ['t', -0.046, D, HI], ['t', -0.016, D, HI], ['t', 0, D - 0.018, TOPC], ['t', 0, 0.018 - D, HI], ['t', -0.018, -D, HI], ['t', -0.048, -D, MID], ['b', 0.044, -D, LOW], ['b', 0.018, -D, LOW], ['b', 0, 0.018 - D, UND]];
  return () => { const P = [], C = [], at = (s, q) => [s[0], (q[0] === 'b' ? s[1] : s[2]) + q[1], q[2]], tri = (c, ...v) => { for (const a of v) { P.push(...a); C.push(...c); } };
    for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < 12; i++) { const a = sec[i], b = sec[(i + 1) % 12], [p, q, u, w] = [at(S[j], a), at(S[j + 1], a), at(S[j + 1], b), at(S[j], b)]; tri(a[3], p, q, u, p, u, w); }
    for (const e of [0, S.length - 1]) for (let i = 1; i < 11; i++) { const v = [at(S[e], sec[0]), at(S[e], sec[i]), at(S[e], sec[i + 1])]; tri(MID, ...(e ? [v[0], v[2], v[1]] : v)); }
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('color', new F(C, 3)); g.computeVertexNormals(); return g; }; })();
const words = (text) => picture(`md_seller_sign_${text}`, 256, 72, (g, W, H) => { g.fillStyle = FACE.bg; g.fillRect(0, 0, W, H); let px = 54; const F = () => { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; }; F(); while (px > 14 && g.measureText(text).width > W * 0.92) { px--; F(); }
  g.fillStyle = FACE.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H * 0.54); });

// ------------------------------------------------------------------ movement
export const SELL_TIME = 3.4, SELL_HIT = 0.72, SELL_PAID = 1.42; // seconds: a whole sale, the crate slams down (thud), the coin lands on the mat (clink, add the money)
const CATCH = 0.6, THROW = 0.1, GONE = 2.02, HAND = [-0.5, 1.2, 1.55], PAID = [0.95, 0.27, 1.78], PAUSE = 1.6; // sack lands, leaves the hand, coin is taken; where both start and end
const tilt = (q) => (q < 0.35 ? REST : q < 0.62 ? mix(REST, -0.13, sstep(0.35, 0.58, q)) : q < SELL_HIT ? mix(-0.13, 0.2, ((q - 0.62) / (SELL_HIT - 0.62)) ** 2) : q < SELL_PAID ? 0.15 + 0.05 * Math.cos((q - SELL_HIT) * 17) * Math.exp(-(q - SELL_HIT) * 4.5)
  : mix(REST + 0.21 * Math.exp(-(q - SELL_PAID) * 3.4) * Math.cos((q - SELL_PAID) * 9.5), REST, sstep(SELL_TIME - 0.7, SELL_TIME, q)));
const sway = (t) => 0.011 * Math.sin(t * TAU / 2.5), show = (n, v, s = 1) => { n.visible = v; n.scale.setScalar(s); };
const balance = (g, a, sw) => { const n = (q) => g.getObjectByName(q); n('beam').rotation.z = a; for (const [q, s] of [['crate', -1], ['dish', 1]]) { n(q).position.set(HUB[0] + s * Math.cos(a) * ARM, HUB[1] + s * Math.sin(a) * ARM, HUB[2]); n(q).rotation.z = sw; } };
// The waiting shop: the scale breathes a finger's width. t = any running clock in seconds.
export function rest(g, t = 0) { balance(g, REST + sway(t), 0.012 * Math.sin(t * TAU / 2.5 - 0.9)); show(g.getObjectByName('coin'), false); show(g.getObjectByName('goods'), false); }
// One sale, s seconds after it starts: the sack is tossed in, the crate slams, a coin is flung from the dish to the mat, the sack is taken in and the beam swings calm.
// Pass the clock you give to rest() as well, and the sway runs on without a jump. Before 0 and after SELL_TIME this is rest().
export function sell(g, s, clock = 0) {
  if (s <= 0 || s >= SELL_TIME) { rest(g, clock); return; }
  const n = (q) => g.getObjectByName(q), calm = 1 - sstep(0, 0.3, s) + sstep(SELL_TIME - 0.7, SELL_TIME, s), v = (tilt(s) - tilt(Math.max(0, s - 0.07))) / 0.07, a = tilt(s) + calm * sway(clock), sw = clamp(v * 0.035, -0.12, 0.12) + calm * 0.012 * Math.sin(clock * TAU / 2.5 - 0.9); balance(g, a, sw);
  // the sack: stretched and narrow as it dives between the ropes, flat when it lands, a hop at the slam, then it sinks away behind the boards
  const b = n('goods'), k = n('crate').position, in0 = [k.x - Math.sin(sw) * FLOOR, k.y + Math.cos(sw) * FLOOR, k.z], h = clamp((s - THROW) / (CATCH - THROW)), air = h < 1, end = sstep(SELL_PAID - 0.06, SELL_PAID + 0.12, s); show(b, s > THROW && end < 1);
  if (air) { const dive = sstep(0.3, 0.7, h), thin = dive * (1 - 0.85 * sstep(0.84, 1, h)), pop = mix(0.35, 1, sstep(0, 0.25, h)), z = mix(HAND[2], in0[2], h); b.position.set(mix(HAND[0], in0[0], sstep(0, 0.8, h)), mix(HAND[1], in0[1], h) + 4 * h * (1 - h) * 0.74, z); b.rotation.set(1.05 * dive * (1 - sstep(0.8, 1, h)), 0, 0); b.scale.set(pop * mix(1, 0.66, thin), pop * mix(1, 1.2, thin), pop * mix(1, 0.66, thin)); }
  else { const e = s - CATCH, f = s - SELL_HIT, hop = f > 0 ? 0.09 * Math.max(0, Math.sin(f * Math.PI / 0.2)) * (f < 0.2 ? 1 : 0) : 0, q = 0.3 * Math.exp(-e * 14) * Math.cos(e * 26) + (f > 0.2 ? 0.2 * Math.exp(-(f - 0.2) * 11) * Math.cos((f - 0.2) * 26) : 0), w = 1 - 0.75 * end; b.position.set(in0[0], in0[1] + hop, in0[2]); b.rotation.set(0, 0, sw); b.scale.set((1 + q * 0.45) * w, (1 - q) * (1 - 0.97 * end), (1 + q * 0.45) * w); }
  // the coin: out of the dish, over the counter, upright on the mat, one bounce and gone into the pocket
  const c = n('coin'), d = n('dish').position, t0 = SELL_HIT - 0.04, j = clamp((s - t0) / (SELL_PAID - t0)), e = s - SELL_PAID, out = sstep(GONE - 0.16, GONE, s); show(c, s > t0 && s < GONE);
  if (e < 0) { c.position.set(mix(d.x + LIE[0], PAID[0], j), mix(d.y + LIE[1], PAID[1], j) + 4 * j * (1 - j) * 0.95, mix(d.z + LIE[2], PAID[2], j ** 0.7)); c.rotation.set(-0.95 * (1 - sstep(0, 0.25, j)), TAU * 2 * j, 0, 'XYZ'); }
  else { const u = clamp(e / 0.3), q = 0.11 * Math.exp(-e * 16) * Math.cos(e * 24); c.position.set(PAID[0], PAID[1] + 0.26 * 4 * u * (1 - u) + 0.12 * out - q * 0.24, PAID[2]); c.rotation.set(0, TAU * sstep(0, 0.6, e), 0, 'XYZ'); c.position.x -= 0.35 * out; const w = 1 - 0.95 * out; c.scale.set((1 + q * 0.5) * w, (1 - q) * w, w); }
}
// gallery: a pause, one sale, a pause
const GAP = PAUSE / 2, LOOP = SELL_TIME + PAUSE; // LOOP is two breaths of the sway
function animate(g, t) { sell(g, ((t % LOOP) + LOOP) % LOOP - GAP, t); }

export default {
  id: 'md_seller', label: 'Seller', family: 'Signs and shops', size: [3.24, 3.44, 4.29],
  textFace: () => ({ node: 'face', ...FACE }),
  build(o = {}) {
    const cloth = hex(o.color, CLOTH), base = hex(o.wood, PINE), frame = hex(o.frame, FRAME), mat = hex(o.mat, MAT), goods = hex(o.goods, GOODS), m = new Model(), W = wood(base), G = M(0xffc02e, { kind: 'metal', reflect: 0.26, glow: 0.2 }), A = M(0xffffff, { tex: sheetTex(cloth, mat), side: THREE.DoubleSide, glow: 0.1, rim: 0.1 });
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
    // ---- sign: a cream board held by two battens on the front edge of the canopy, and its twin on the back edge. Both faces are one mesh, so a new name shows on both
    const sz = CD + 0.075, low = (s) => (s < 0 ? 2.57 : 2.69), face = m.node('face', [0, 2.69, MZ + sz + 0.056]), FM = M(0xffffff, { tex: words(String(o.name || 'SELL')), glow: 0.25 });
    for (const s of [1, -1]) { const r = [0, s < 0 ? Math.PI : 0, 0]; m.add(plank(1.62, 0.5, 0.08, { axis: 'x', seed: 2, bevel: 0.02 }), W, { p: [0, low(s), MZ + s * sz], r, tone: dark, ao: false });
      for (const e of [-1, 1]) m.add(plank(s < 0 ? 0.52 : 0.64, 0.12, 0.13, { seed: 30 + e, bevel: 0.02 }), W, { p: [e * 0.8, low(s) + 0.01, MZ + s * (sz + 0.01)], r, tone: ratio(tint(frame, 0.1, 0.06, 0.012), base), ao: false });
      m.add(panel(FACE.w - 0.04, FACE.h), FM, { in: face, p: [0, low(s) - 2.69, s > 0 ? 0 : -2 * (sz + 0.056)], r, ao: false, shadow: false }); }
    // ---- on the counter: the cash box and loose coins
    const cx = 0.38, cz = 0.29; m.add(strip(0.44, 0.24, 0.36, 'x', 14, false), W, { p: [cx, TOP + 0.12, cz], tone: ratio(tint(frame, -0.03, 0.05, -0.02), base) });
    m.add(cull(plank(0.48, 0.41, 0.09, { axis: 'x', seed: 15, bevel: 0.03 }).rotateX(-Math.PI / 2), () => false), W, { p: [cx, TOP + 0.285, cz], tone: dark });
    m.add(extrude([[-0.06, -0.08], [0.06, -0.08], [0.06, 0.08], [-0.06, 0.08]], 0.05, { bevel: 0, round: 0.03, steps: 1 }), G, { p: [cx, TOP + 0.2, cz + 0.205], tone: brass, ao: false });
    const small = (p, r, q, under = 0) => { m.add(lathe([[0.18, -0.03 - under], [0.2, 0], [0.18, 0.03], [0.14, 0.03], [0.13, 0.018], [0, 0.018]], { seg: 11, fillet: 0, cos: 0.6 }).rotateX(Math.PI / 2), G, { p, r, in: q, tone: money, ao: false }); m.add(extrude(onePts(0.18, 0.05), 0.02, { bevel: 0, round: 0 }), G, { p: V3(0, 0, 0.022).applyEuler(new THREE.Euler(...r, 'YXZ')).add(V3(...p)).toArray(), r, in: q, tone: ratio(0xfff9a0, 0xffc02e), ao: false }); };
    m.add(lathe([[0.18, 0], [0.2, 0.03], [0.18, 0.06], [0.2, 0.09], [0.18, 0.12]], { seg: 12, fillet: 0, cos: 0.8 }), G, { p: [-0.42, TOP, 0.13], ao: false, tone: ratio(0xffc81e, 0xffc02e) }); small([-0.405, TOP + 0.15, 0.13], [-Math.PI / 2, 0.5, 0], m.root);
    // ---- the balance: a brass beam on a round boss, a slatted crate on ropes for the goods, a brass dish for the coins
    const beam = m.node('beam', HUB), L = m.node('crate', [-ARM, HUB[1], HUB[2]]), D = m.node('dish', [ARM, HUB[1], HUB[2]]);
    m.add(beamGeo(), G, { in: beam, tone: brass, ao: false });
    for (const s of [-1, 1]) m.add(lathe([[0.075, -0.075], [0.075, 0.075], [0.045, 0.1], [0, 0.1]], { seg: 8, fillet: 0 }).rotateX(Math.PI / 2), G, { in: beam, p: [s * ARM, -0.005, 0], ao: false });
    m.add(lathe([[0.13, -0.13], [0.13, 0.03], [0.1, 0.09], [0, 0.1]], { seg: 12, fillet: 0 }).rotateX(Math.PI / 2), G, { in: beam, ao: false });
    const cord = (q, mt, a, b, r, tone) => m.add(tube([a, b], r, r, { seg: 4, rings: 1, caps: false }), mt, { in: q, tone, ao: false }), rope = ratio(0xffe2a8, base);
    const S = 0.8, SB = -0.72, SH = 0.36; for (const a of [-1, 1]) for (const b of [-1, 1]) cord(L, W, [0, -0.03, 0], [a * 0.355, SB + SH, b * 0.355], 0.02, rope);
    for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2; for (let j = 0; j < 2; j++) m.add(strip(S - 0.06 + (k % 2 ? 0.045 : -0.05), 0.16, 0.05, 'x', k * 2 + j, !(k % 2)), W, { in: L, p: [Math.sin(t) * (S / 2 - 0.03), SB + 0.1 + j * 0.185, Math.cos(t) * (S / 2 - 0.03)], r: [0, t, 0], ao: false, tone: ratio(tint(base, 0.03, 0.12, -0.012), base), shade: j ? 1.05 : 0.9 }); }
    m.add(strip(S - 0.08, S - 0.08, 0.04, 'x', 9).rotateX(-Math.PI / 2), W, { in: L, p: [0, SB + 0.04, 0], tone: dark, ao: false });
    for (const a of [1.35, Math.PI, -1.35]) cord(D, G, [0, -0.03, 0], [Math.sin(a) * 0.45, -0.54, Math.cos(a) * 0.45], 0.02, brass);
    m.add(lathe([[0, -0.7], [0.2, -0.69], [0.38, -0.63], [0.5, -0.52], [0.465, -0.515], [0.35, -0.605], [0, -0.66]], { seg: 16, fillet: 0, cos: 0.7 }), G, { in: D, tone: brass, ao: false });
    small([-0.17, -0.58, -0.02], [-1.42, 0.5, 0], D); small([0.15, -0.55, -0.13], [-1.38, -0.5, 0], D);
    // the big coin on top of the heap always lies there. The coin that is paid is its double, hidden until it leaps, so the dish never needs a refill
    // it is the shared coin's profile with a crisp plain bar, in the shop's own gold so it stays yellow in the shade of the canopy
    const k = ratio(0xffcf22, 0xffc02e), field = ratio(0xffb81c, 0xffc02e), BR = 0.24, BD = BR * 0.17, big = (q, both, at) => { const half = [[0, BD * 0.5], [BR * 0.7, BD * 0.5], [BR * 0.76, BD * 0.92], [BR * 0.92, BD], [BR, BD * 0.5]], under = both ? half.map(([x, y]) => [x, -y]) : [[BR, -BD]];
      const g = lathe([...under, ...half.slice().reverse()], { seg: 14, fillet: 0, cos: 0.6 }), P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) { const t = Math.hypot(P.getX(i), P.getZ(i)) < BR * 0.71 ? field : k; c.push(t.r, t.g, t.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); m.add(g.rotateX(Math.PI / 2), G, { in: q, ...at, ao: false });
      for (const e of both ? [1, -1] : [1]) m.add(cull(extrude(onePts(0.22, 0.065), 0.022, { bevel: 0, round: 0 }), (n) => n[2] < -0.5).rotateY(e < 0 ? Math.PI : 0).translate(0, 0, e * 0.03), G, { in: q, ...at, ao: false, tone: ratio(0xfff9a0, 0xffc02e) }); };
    big(D, false, { p: LIE, r: [-0.95, 0, 0] }); big(m.node('coin', [ARM, 1.7, 0.2]), true, {});
    // the goods: a plump tied sack that could hold anything, pivot under its base
    const sack = m.node('goods', [0, 0, 0]), C = M(0xffffff, { tex: sackTex(goods), glow: 0.12, rim: 0.12 }), wrap = (g, f) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, f(u.getY(i))); return g; };
    const body = [[0.01, 0], [0, 0.15], [0.03, 0.225], [0.16, 0.265], [0.3, 0.185], [0.39, 0.065]], cuff = [[0.39, 0.065], [0.44, 0.115], [0.5, 0.14], [0.44, 0]], skin = (S, rings, f) => skinGrid(12, rings, (u, v) => { const x = v * (S.length - 1), i = Math.min(S.length - 2, x | 0), t = x - i, a = u * TAU, q = mix(S[i][1], S[i + 1][1], t) * f(a, v); return V3(-Math.sin(a) * q, mix(S[i][0], S[i + 1][0], t), -Math.cos(a) * q); }, { uvm: false });
    m.add(wrap(skin(body, 5, (a, v) => 1 + 0.05 * v * Math.cos(a * 6)), (v) => 0.74 * clamp(v * 1.25 - 0.25)), C, { in: sack, ao: false }); m.add(wrap(skin(cuff, 3, (a, v) => 1 + 0.12 * v * Math.cos(a * 3 + 0.6)), (v) => (v < 0.7 ? 0.8 + 0.28 * v : 0.8)), C, { in: sack, ao: false });
    m.add(wrap(skin([[0.365, 0.075], [0.39, 0.095], [0.415, 0.075]], 2, () => 1), (v) => 0.75 + 0.04 * v), C, { in: sack, ao: false });
    // ---- woven mat, 5 cm thick with a rolled edge
    m.add(inHalf(lathe([[1.4, 0], [1.375, 0.05], [1.18, 0.05], [0, 0.038]], { seg: 32, fillet: 0 }), 0, (x, y, z) => [0.5 + x / 2.8, 0.5 - z / 2.8]), A, { p: PAD, ao: false });
    const g = m.done({ ao: 0.26, reach: 0.3 }); animate(g, 0); return g;
  },
  animate,
  variants: [{ label: 'Pink', opts: {} }, { label: 'Teal', opts: { color: 'teal' } }, { label: 'Grape, own name', opts: { color: 'grape', name: 'Berry Barn', goods: '#3f9ee8' } }],
  palette: [{ key: 'color', label: 'Cloth', design: '#ff5a7a' }, { key: 'wood', label: 'Boards', design: '#dea75f' }, { key: 'frame', label: 'Frame', design: '#9c5a34' }, { key: 'mat', label: 'Mat', design: '#ffc928' }, { key: 'goods', label: 'Goods sack', design: '#e23a48' }],
  hitbox: [
    { type: 'box', size: [3, 1.1, 1.17], pos: [0, 0, 0], note: 'counter, stand on it' }, { type: 'box', size: [0.28, 1.5, 0.26], pos: [0, 1.1, MZ], note: 'mast' },
    { type: 'box', size: [2.6, 0.4, 1.56], pos: [0, 2.52, MZ + 0.05], bouncy: true, note: 'canopy edge, bouncy' }, { type: 'box', size: [1.2, 0.3, 0.68], pos: [0, 2.92, MZ], bouncy: true, note: 'canopy top, bouncy' },
    { type: 'cylinder', size: [1.4, 0.05], pos: PAD, note: 'flat selling mat' }, { type: 'cylinder', size: [1.7, 2], pos: PAD, sensor: true, note: 'stand on the mat to sell what you carry' },
  ],
  blurb: 'A trading post with a big brass balance, where you sell what you carry. Now each sale is acted out: a sack of goods drops into the crate, its weight throws the scale over and a coin flies out to you on the mat. The sign can also be read from behind.',
  notes: 'When you sell, a tied sack is tossed into the hanging crate, the crate slams down and a coin is flung from the dish onto the mat, then the beam swings calm. Stand on the woven mat with the shoe prints to sell. The counter, mast and canopy are solid and the canopy is bouncy; the swinging crate and dish, the two sign boards, the cash box and the flying sack and coin can be walked through.',
};
