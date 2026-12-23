// Third round. A sawn picket fence: arched-point boards nailed to the FRONT of two rails, the rails housed in square capped posts, so front and back differ.
// Between two posts the pickets dip in one shallow curve, which gives long rows their rhythm. One painted texture a look; two draw calls (boards, caps), one for bare wood.
// Joining: a full post stands centred on each end of the piece. It is the same from all four sides, so neighbours and 90 degree corners share it exactly.
import { THREE, V3, Model, M, paint, rng, tint, css, mix, clamp } from '../worldkit.js';
const WHITE = 0xfaf1df, SHADE = 0xa99bcb, WOOD = 0xe2a65c;
const PITCH = 1 / 3, SPAN = 2, TILE = 2;           // metres: picket slot, post to post, one repeat of the texture
const S = 256, BW = 36, COL = { rail: [144, 40], post: [184, 40], edge: [224, 14], end: [238, 18] };
const VT = 0.86, VR = 0.4;                         // texture height of the upper rail's nail, metres down to the lower one
function looks(natural) {
  const base = natural ? WOOD : WHITE;
  return natural ? { base, light: tint(base, 0.13, 0.1, 0.012), dark: tint(base, -0.24, 0.0, -0.03), warm: tint(base, -0.1, 0.1, -0.02), nail: 0x5a3526 }
    : { base, light: 0xffffff, dark: SHADE, warm: 0xe3bf8e, nail: 0xa898a0 };
}
const tex = (natural) => paint('fence_' + (natural ? 'wood' : 'paint'), S, S, 0, (g) => {
  const c = looks(natural), r = rng(natural ? 12 : 5), K = natural ? 1.5 : 1.15;
  const streak = (x, y, l, w, sway, col) => { for (const yy of [y - S, y, y + S]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + sway - w, yy + l * 0.45, x, yy + l); g.quadraticCurveTo(x + sway + w, yy + l * 0.55, x, yy); g.fill(); } };
  const board = (x0, w, n, tone) => { g.save(); g.beginPath(); g.rect(x0, 0, w, S); g.clip(); g.fillStyle = css(tint(c.base, tone)); g.fillRect(x0, 0, w, S);
    for (let k = 0; k < n; k++) { const x = x0 + 5 + (k + 0.5 + (r() - 0.5) * 0.5) * (w - 10) / n, l = 70 + r() * 110, y = r() * S, sw = (r() - 0.5) * 4; for (const [q, a] of [[2.6, 0.16], [1.3, 0.26]]) streak(x, y, l, q, sw, css(k % 3 === 1 ? c.light : k % 3 ? c.warm : c.dark, a * K)); }
    for (const [q, a] of [[6, 0.14], [3, 0.3], [1.4, 0.5]]) { g.fillStyle = css(c.light, a); g.fillRect(x0, 0, q, S); g.fillStyle = css(c.dark, a * 0.75); g.fillRect(x0 + w - q, 0, q, S); }
    g.restore(); };
  for (let i = 0; i < 4; i++) { board(i * BW, BW, 5, [0, -0.015, 0.012, -0.008][i]);
    for (const y of [VT * S, (VT - VR / TILE) * S]) { const X = i * BW + BW / 2 + [0, 1.5, -1, 1][i], Y = S - y; g.fillStyle = css(c.dark, 0.3); g.beginPath(); g.ellipse(X + 0.7, Y + 0.7, 2.6, 1.9, 0, 0, 7); g.fill(); g.fillStyle = css(c.nail); g.beginPath(); g.ellipse(X, Y, 1.9, 1.4, 0, 0, 7); g.fill(); g.fillStyle = css(c.light, 0.7); g.fillRect(X - 1.5, Y - 1.2, 1.6, 1); } }
  const [rx, rw] = COL.rail; board(rx, rw, 5, natural ? -0.05 : -0.05); // the rail: one soft contact shadow under every picket (8 slots a repeat)
  for (let i = 0; i < 8; i++) { const q = g.createLinearGradient(0, i * 32, 0, i * 32 + 32); q.addColorStop(0, css(c.dark, 0.5)); q.addColorStop(0.27, css(c.dark, 0.5)); q.addColorStop(0.45, css(c.dark, 0)); q.addColorStop(0.62, css(c.dark, 0)); q.addColorStop(0.75, css(c.dark, 0.5)); q.addColorStop(1, css(c.dark, 0.5)); g.fillStyle = q; g.fillRect(rx, i * 32, rw / 2, 32); }
  const [px, pw] = COL.post; board(px, pw, 6, 0.004);
  const [ex, ew] = COL.edge; g.fillStyle = css(c.base); g.fillRect(ex, 0, ew, S); g.fillStyle = css(c.dark, natural ? 0.3 : 0.32); g.fillRect(ex, 0, ew, S); g.fillStyle = css(c.warm, 0.3); g.fillRect(ex + 5, 0, 2, S);
  const [nx, nw] = COL.end; g.fillStyle = css(tint(c.base, natural ? 0.05 : -0.02)); g.fillRect(nx, 0, nw, S); g.fillStyle = css(c.warm, 0.25); for (let y = 6; y < S; y += 14) g.fillRect(nx, y, nw, 4);
}, { repeat: true });
// The paint's own glow goes through the texture, so the grain still reads on the shaded side; its tint keeps that side a warm pale lilac, not grey.
const mat = (natural) => { const m = M(0xffffff, natural ? { tex: tex(true), glow: 0.1, rim: 0.12 } : { tex: tex(false), emissive: 0xe2d2ff, glow: 0.26, rim: 0.16 }); if (!natural) m.emissiveMap = m.map; return m; };

// Little builder: flat faces with their own colour per corner.
class Geo { constructor() { this.p = []; this.n = []; this.t = []; this.c = []; }
  face(q, n) { const v = q.map((o) => V3(...o.p)), a = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])); const flip = a.dot(n) < 0;
    for (let i = 1; i < q.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) { this.p.push(...q[k].p); this.n.push(n.x, n.y, n.z); this.t.push(...q[k].t); this.c.push(...(q[k].c || [1, 1, 1])); } }
  done() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new F(a, s)); return g; } }
const U = ([x, w], k) => (x + 1.5 + clamp(k) * (w - 3)) / S;
// A picket: sawn board with chamfered front edges. head: half outline [x (of half width), y below the tip], shoulder first.
function picket(w, h, y0, t, z, col, T, foot, head, B, body = [1, 1, 1]) {
  const g = new Geo(), a = w / 2, right = [[a, y0], ...head.map(([x, d]) => [x * a, h - d])], left = right.filter((p) => p[0] > 1e-4).map(([x, y]) => [-x, y]).reverse(), O = [...right, ...left], n = O.length;
  const C = [col * BW, BW], vf = (y) => VT + (y - T) / TILE, sh = (y) => { const k = clamp((y - y0) / 0.3); return foot.map((f, i) => mix(f, 1, k) * body[i]); };
  const edge = O.map((p, i) => { const q = O[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const I = O.map((p, i) => { const e0 = edge[(i - 1 + n) % n], e1 = edge[i], b0 = i === 0 ? 0 : B, b1 = i === n - 1 ? 0 : B, det = e0[0] * e1[1] - e0[1] * e1[0]; if (Math.abs(det) < 1e-4) return [p[0] - e1[0] * b1, p[1] - e1[1] * b1]; return [p[0] + (-b0 * e1[1] + b1 * e0[1]) / det, p[1] + (-b1 * e0[0] + b0 * e1[0]) / det]; });
  const F = z + t, k = (p, zz, f = 1, col = C) => ({ p: [p[0], p[1], zz], t: [U(col, 0.5 + p[0] / w), vf(p[1])], c: sh(p[1]).map((x) => x * f) });
  g.face(I.map((p) => k(p, F)), V3(0, 0, 1)); g.face(O.map((p) => k(p, z, 0.95, COL.post)), V3(0, 0, -1));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = edge[i], up = clamp(e[1]), s = (p, zz, u) => ({ p: [p[0], p[1], zz], t: [U(COL.edge, u), vf(p[1])], c: sh(p[1]).map((x) => x * (1 + 0.16 * up)) });
    if (i < n - 1) g.face([k(O[i], F - B, 1.03), k(O[j], F - B, 1.03), k(I[j], F, 1.03), k(I[i], F, 1.03)], V3(e[0] * 0.7, e[1] * 0.7, 0.72).normalize());
    const zf = i < n - 1 ? F - B : F; g.face([s(O[i], z, 0), s(O[j], z, 0), s(O[j], zf, 1), s(O[i], zf, 1)], V3(e[0], e[1], 0)); }
  return g.done();
}
// Rail from x0 to x1 (ends sit inside the posts). Shadow marks of the texture follow the picket slots.
function rail(x0, x1, y, h, t, z, slots, cx, tone = [1, 1, 1], marks = true) {
  const g = new Geo(), v = (x) => ((x - cx) / slots.p) / 8, b = 0.012, zf = z + t, q = (yy, zz, k, c = 1) => [x0, x1].map((x) => ({ p: [x, yy, zz], t: [U(COL.rail, k), v(x)], c: tone.map((f) => f * c) }));
  const strip = (y0, z0, k0, y1, z1, k1, n, c = 1) => { const a = q(y0, z0, k0, c), e = q(y1, z1, k1, c); g.face([a[0], a[1], e[1], e[0]], n); };
  strip(y, zf, marks ? 0.45 : 0.9, y + h, zf, marks ? 0.05 : 0.55, V3(0, 0, 1)); strip(y, z, 0.96, y + h - b, z, 0.58, V3(0, 0, -1)); strip(y + h - b, z, 0.6, y + h, z + b, 0.56, V3(0, 0.7, -0.7), 1.12); strip(y + h, z + b, 0.55, y + h, zf, 0.7, V3(0, 1, 0), 1.08); strip(y, z, 0.96, y, zf, 0.99, V3(0, -1, 0), 0.85); return g.done();
}
// Post (body given) or its weather cap (no body). The same from all four sides, so the shared post of two neighbours or of a corner falls exactly together.
// Its shading depends only on the height above the ground, so posts of 1 m and 1.25 m that share a spot show the same colour wherever they coincide.
function post(w, h, cap, foot, capTone, body = null, b = 0.02) {
  if (body) foot = foot.map((x, i) => x * body[i]);
  const g = new Geo(), a = w / 2, y1 = h - cap.h - cap.t, rot = (p, i) => { const [x, y, z] = p; return [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][i]; };
  const vf = (y) => y / TILE, N = (n, i) => V3(...rot(n, i)).normalize(), ct = capTone, dn = [0.74, 0.7, 0.8];
  const only = body ? 0 : 1, top = body && body.map((x, j) => x * [0.88, 0.84, 0.92][j]), tone = (y) => body.map((x, j) => (y < 0.3 ? mix(foot[j], x, y / 0.3) : mix(x, top[j], clamp((y - 0.3) / 0.6)))), ys = [0, 0.3, 0.9].filter((y) => y < y1 - 0.02).concat(y1);
  for (let i = 0; i < 4; i++) { const P = (p, u, c, col = COL.post) => ({ p: rot(p, i), t: [U(col, u), vf(p[1])], c });
    if (!only) for (let j = 1; j < ys.length; j++) { const lo = ys[j - 1], hi = ys[j], c0 = tone(lo), c1 = tone(hi);
      g.face([P([b - a, lo, a], 0.08, c0), P([a - b, lo, a], 0.92, c0), P([a - b, hi, a], 0.92, c1), P([b - a, hi, a], 0.08, c1)], N([0, 0, 1], i));
      g.face([P([a - b, lo, a], 0.02, c0), P([a, lo, a - b], 0.06, c0), P([a, hi, a - b], 0.06, c1), P([a - b, hi, a], 0.02, c1)], N([1, 0, 1], i)); }
    if (!only) { g.face([[0, 0, 0], [-a, 0, a], [a, 0, a]].map((q) => ({ p: rot(q, i), t: [U(COL.end, 0.5), 0.2], c: foot })), V3(0, -1, 0)); continue; } const o = a + cap.o, y = y1 + cap.t, s = o - 0.014, m = 0.012, Q = (p, u, v, c) => ({ p: rot(p, i), t: [U(COL.post, u), v], c });
    g.face([Q([-a, y1, a], 0.9, 0, ct.map((x, j) => x * dn[j])), Q([a, y1, a], 0.9, 0.1, ct.map((x, j) => x * dn[j])), Q([o, y1, o], 0.7, 0.12, ct.map((x, j) => x * dn[j])), Q([-o, y1, o], 0.7, 0, ct.map((x, j) => x * dn[j]))], V3(0, -1, 0));
    g.face([Q([-o, y1, o], 0.75, 0.3, ct.map((x) => x * 0.93)), Q([o, y1, o], 0.75, 0.42, ct.map((x) => x * 0.93)), Q([o, y - m, o], 0.35, 0.42, ct), Q([-o, y - m, o], 0.35, 0.3, ct)], N([0, 0, 1], i));
    g.face([Q([-o, y - m, o], 0.03, 0.3, ct.map((x) => x * 1.06)), Q([o, y - m, o], 0.03, 0.42, ct.map((x) => x * 1.06)), Q([s, y, s], 0.05, 0.42, ct.map((x) => x * 1.06)), Q([-s, y, s], 0.05, 0.3, ct.map((x) => x * 1.06))], N([0, 1, 1], i));
    g.face([Q([-s, y, s], 0.7, 0.5, ct.map((x) => x * 0.97)), Q([s, y, s], 0.7, 0.62, ct.map((x) => x * 0.97)), Q([0, h, 0], 0.08, 0.56, ct.map((x) => x * 1.08))], N([0, s, cap.h], i)); }
  return g.done();
}
const PAINT = [1.3, 1.24, 1.06];
const HEADS = { gothic: (w) => [[1, w * 0.86], [0.8, w * 0.46], [0.42, w * 0.15], [0, 0]], dog: (w) => [[1, w * 0.27], [0.56, 0]] };
// Four post sizes, over a centimetre apart: where looks or heights meet, the stouter post covers the other and nothing flickers.
// A tall post must also swallow the CAP of a short neighbour, corners included: hence 0.08, its finer chamfer and the closer cap on short bare wood.
const postW = (k, natural, tall) => 0.19 * k + (natural ? 0.024 : 0) + (tall ? 0.08 : 0);
export default {
  id: 'fence', label: 'Fence', family: 'Scenery', size: [2, 1, 0.3],
  blurb: 'A sawn picket fence with capped posts and pickets that dip between them, in white paint or bare wood. This round cleaned up the joints between fences of different heights and made the shaded side of the white paint lighter and warmer.',
  build(opts = {}) {
    // opts.seed (optional whole number): another set of small differences in the pickets only. Posts and rails never use it, so any two seeds join exactly.
    const { size: [a, h0, d0] = [2, 1, 0.3], look, seed = 0 } = opts, w = Math.max(0.5, a), h = Math.max(0.5, h0), natural = look === 'natural', m = new Model(), mt = mat(natural), tall = h > 1.3;
    const k = clamp(d0 / 0.3, 0.85, 1.25), P = postW(k, natural, tall), t = 0.04 * k, rt = 0.055 * k, z = 0.03, rh = 0.09;
    const foot = natural ? [0.72, 0.64, 0.58] : [0.76, 0.81, 0.76], body = natural ? [0.8, 0.7, 0.62] : PAINT, caps = natural ? [0.66, 0.52, 0.45] : [0.98, 0.84, 0.7], rtone = natural ? [0.84, 0.76, 0.7] : [1.36, 1.24, 0.98];
    const spans = Math.max(1, Math.round(w / SPAN)), L = w / spans, n = tall ? 2 * Math.max(1, Math.round(L / PITCH / 2)) : Math.max(2, Math.round(L / PITCH)), p = L / n, pw = Math.min(0.2, p * 0.6), T = tall ? h - 0.28 : h - 0.36, low = T - VR;
    const rails = tall ? [T, low, 0.3] : low > 0.12 ? [T, low] : [T]; if (tall && low > 1.9) rails.push(0.3 + (low - 0.3) / 2);
    const C = { h: 0.07, t: 0.04, o: natural && !tall ? 0.016 : 0.024 }, H = natural ? h : h - 0.012, stem = post(P, H, C, foot, caps, body, tall ? 0.014 : 0.02), cap = post(P, H, C, foot, caps); for (let i = 0; i <= spans; i++) { const q = { p: [-w / 2 + i * L, 0, 0] }; m.add(stem, mt, q); m.add(cap, mat(true), q); }
    for (let s = 0; s < spans; s++) { const x0 = -w / 2 + s * L;
      for (const y of rails) m.add(rail(x0 + P / 2 - 0.03, x0 + L - P / 2 + 0.03, y - rh / 2, rh, rt, z - rt, { p }, x0, rtone, !(tall && y === T)), mt);
      if (tall) { const dy = (rails[3] ?? low) - 0.3 - 0.1, l = Math.hypot(L - 0.12, dy); m.add(rail(-l / 2, l / 2, -rh / 2, rh, rt - 0.03, 0, { p }, 0, rtone, false), mt, { p: [x0 + L / 2, 0.35 + dy / 2, z - rt + 0.008], r: [0, 0, Math.atan2(dy, L - 0.12) * (s % 2 ? -1 : 1)] }); }
      for (let i = 1; i < n; i++) { const R = rng(Math.imul(s * n + i + seed * 977, 2654435761)); R(); const u = i / n * 2 - 1, board = tall && i % 2, wd = board ? Math.min(p * 1.08, 2 * (p - P / 2 - 0.015)) : pw, dip = 0.13 * Math.min(1, L / 2) * Math.min(1, h) * (1 - u * u);
        const top = board ? low + 0.17 : tall ? h - 0.06 : h - 0.06 - dip + (R() - 0.5) * 0.02;
        m.add(picket(wd, top, 0.035, t, z, (R() * 4) | 0, T, foot, HEADS[board ? 'dog' : 'gothic'](wd), 0.014, natural ? undefined : PAINT), mt, { p: [x0 + i * p, 0, 0], r: [0, 0, (R() - 0.5) * (board ? 0.012 : 0.035)], shade: (natural ? 1.03 : 0.97) + R() * 0.06 }); }
    }
    return m.done({ ao: 0 });
  },
  variants: [{ label: 'Painted white', opts: {} }, { label: 'Natural wood', opts: { look: 'natural' } }, { label: 'Long 6 m', opts: { size: [6, 1, 0.3] } }, { label: 'Tall 2 x 2 m, natural', opts: { size: [2, 2, 0.3], look: 'natural' } }, { label: 'Short 1 m', opts: { size: [1, 1, 0.3] } }],
  hitbox: (o = {}) => { const [a, b, d] = o.size || [2, 1, 0.3], w = Math.max(0.5, a), h = Math.max(0.5, b), k = clamp(d / 0.3, 0.85, 1.25), n = Math.max(1, Math.round(w / SPAN)), P = postW(k, o.look === 'natural', h > 1.3) + 0.01;
    return [{ type: 'box', size: [w, h > 1.3 ? h - 0.15 : h - 0.06 - 0.09 * Math.min(1, w / n / 2) * Math.min(1, h), 0.105 * k], pos: [0, 0, 0.022], note: 'rails and pickets, stand on it' }, ...Array.from({ length: n + 1 }, (_, i) => ({ type: 'box', size: [P, h - 0.05, P], pos: [-w / 2 + i * w / n, 0, 0], note: 'post' }))]; }, notes: 'Slim sawn pickets nailed to the front of two rails, with stout capped posts between them; the pickets dip a little between posts, so a long row has a rhythm. White paint with honey wood caps, or bare wood. Tall fences are their own design: closed boards below, an open band above and a brace at the back. Fences placed end to end or round a corner share the same post, which stands on the end point and so reaches 12 to 17 cm past the piece. All of it is solid.',
  palette: [{ key: 'paint', label: 'Paint', design: '#faf1df' }, { key: 'wood', label: 'Bare wood', design: '#e2a65c' }],
};
