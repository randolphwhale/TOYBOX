import { THREE, Model, M, V3, tube, panel, picture, tint, css, rng } from '../worldkit.js';
// Third round. Built the way a carpenter would: painted planks nailed to both sides of a square post, held by a batten at each end, with a rain cap on top.
// Paint is brushed on the broad faces only, so every saw cut shows bare pale wood. The middle plank is extra wide: a short message never crosses a seam.
import { wood, iron, OAK, PINE } from './_scenery_craft.js';
const PAINT = 0x1d6399, INK = 0xfff3d2, TIMBER = OAK, CUT = PINE;
const Y = 1.45, FACE_Z = 0.125, ROWS = [[-0.41, -0.215], [-0.205, 0.215], [0.225, 0.425]]; // planks as heights from the middle of the board
const HANG = { post: -0.75, x: 0.16, pin: 2.03, y: -0.6 }, S = 256, CW = 56;
const NAIL = () => M(0x3a3038, { kind: 'metal', reflect: 0.2, glow: 0 }); // small forged heads, nearly black
const hex = (c) => css(c), arrowX = (y) => 0.9 - Math.abs(y) * 1.02; // the arrow point, cut straight through all three planks
const layout = (shape) => shape === 'arrow' ? { a: -0.72, b: 0.9, w: 1.14, cx: -0.09 } : shape === 'hanging' ? { a: -0.68, b: 0.68, w: 1.22, cx: 0 } : { a: -0.74, b: 0.74, w: 1.31, cx: 0 };
function planks(shape) {
  const { a, b } = layout(shape);
  return ROWS.map(([c, d]) => shape !== 'arrow' ? [[a, c], [b, c], [b, d], [a, d]] : c < 0 && d > 0 ? [[a, c], [arrowX(c), c], [b, 0], [arrowX(d), d], [a, d]] : [[a, c], [arrowX(c), c], [arrowX(d), d], [a, d]]);
}
// ---- saw work: convex pieces with a narrow chamfer. Face and cut edges come back apart, so the face can be painted and the cuts stay bare.
const buf = (G) => { const g = new THREE.BufferGeometry(), A = THREE.Float32BufferAttribute; g.setAttribute('position', new A(G.P, 3)); g.setAttribute('normal', new A(G.N, 3)); g.setAttribute('uv', new A(G.U, 2)); return g; };
const push = (G, p, n, u) => { for (let i = 1; i < p.length - 1; i++) for (const k of [0, i, i + 1]) { G.P.push(...p[k]); G.N.push(...n); G.U.push(...u[k]); } };
const edgeU = (k) => (4 * CW + 2 + k * (S - 4 * CW - 4)) / S;
function sawn(pts, T, { b = 0.014, col = 0, along = 'x', uv: faceUV = null, off = 0 } = {}) {
  const F = { P: [], N: [], U: [] }, K = { P: [], N: [], U: [] }, E = { P: [], N: [], U: [] }, n = pts.length, D = T / 2, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const uv = (x, y) => { const [k, l] = along === 'x' ? [(y - y0) / (y1 - y0), x] : [(x - x0) / (x1 - x0), y]; return [(col * CW + 2 + k * (CW - 4)) / S, l / 1.6 + off]; };
  const N = pts.map((p, i) => { const q = pts[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y); return [y / l, -x / l]; });
  const inn = pts.map((p, i) => { const a = N[(i - 1 + n) % n], c = N[i], k = b / (1 + a[0] * c[0] + a[1] * c[1]); return [p[0] - (a[0] + c[0]) * k, p[1] - (a[1] + c[1]) * k]; });
  for (const s of [1, -1]) {
    const o = inn.map((p) => [...p, s * D]), u = inn.map((p) => (s > 0 && faceUV || uv)(...p)); if (s < 0) { o.reverse(); u.reverse(); } push(s > 0 ? F : K, o, [0, 0, s], u);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [[...pts[i], s * (D - b)], [...pts[j], s * (D - b)], [...inn[j], s * D], [...inn[i], s * D]]; if (s < 0) q.reverse(); push(E, q, [N[i][0] * 0.7, N[i][1] * 0.7, s * 0.7], q.map((v) => uv(v[0], v[1]))); }
  }
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], end = Math.abs(N[i][along === 'x' ? 0 : 1]) > 0.5, v = end ? 0.03 : 0.52, w = v + 0.45, wide = !end && T > 0.2, g = (z, o) => [(col * CW + 2 + z * (CW - 4)) / S, o[along === 'x' ? 0 : 1] / 1.6 + off]; push(E, [[...p, b - D], [...q, b - D], [...q, D - b], [...p, D - b]], [...N[i], 0], wide ? [g(0, p), g(0, q), g(1, q), g(1, p)] : [[edgeU(0), v], [edgeU(0), w], [edgeU(1), w], [edgeU(1), v]]); }
  return { face: buf(F), back: buf(K), edge: buf(E) };
}
// Square timber standing up, through sections [y, half width, half depth, chamfer]: swells, shoulders and a head cut to shed the rain.
function timber(R, { col = 0, off = 0 } = {}) {
  const G = { P: [], N: [], U: [] }, oct = ([y, x, z, c]) => [[x - c, z], [x, z - c], [x, c - z], [x - c, -z], [c - x, -z], [-x, c - z], [-x, z - c], [c - x, z]].map(([a, d]) => V3(a, y, d)), W = Math.max(...R.map((r) => r[1]));
  for (let k = 0; k < R.length - 1; k++) { const A = oct(R[k]), B = oct(R[k + 1]); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, q = [A[i], A[j], B[j], B[i]], n = q[2].clone().sub(q[0]).cross(q[3].clone().sub(q[1])); if (n.lengthSq() < 1e-12) continue; push(G, q.map((v) => v.toArray()), n.normalize().toArray(), q.map((v) => [(col * CW + CW / 2 + (Math.abs(n.x) > Math.abs(n.z) ? v.z : v.x) / W * (CW / 2 - 2)) / S, (v.y + (v.x * v.x + v.z * v.z) * 4) / 1.6 + off])); } }
  for (const [r, s] of [[R[0], -1], [R[R.length - 1], 1]]) { const o = oct(r); if (s < 0) o.reverse(); push(G, o.map((v) => v.toArray()), [0, s, 0], o.map((v) => [edgeU(0.5 + v.x / W * 0.45), 0.25 + v.z / W * 0.2])); }
  return buf(G);
}
// ---- the painted planks: brushed colour, a lit upper and shaded lower edge on each board, shade under the cap and beside the battens, paint worn at the raw ends
const TW = 1.7, TH = 0.86, faceUV = (x, y) => [(x + 0.76) / TW, (y + TH / 2) / TH];
const boardTex = (shape) => picture(`signpost_board_${shape}`, 256, 128, (g, W, H) => {
  const R = rng(17), X = (x) => (x + 0.76) / TW * W, YY = (y) => H / 2 - y / TH * H, dark = (a) => css(tint(PAINT, -0.16, 0.05, 0.035), a), light = (a) => css(tint(PAINT, 0.16, 0.02, -0.03), a), { a, b } = layout(shape);
  g.fillStyle = dark(1); g.fillRect(0, 0, W, H);
  planks(shape).forEach((p, i) => {
    const top = YY(ROWS[i][1]), bot = YY(ROWS[i][0]), h = bot - top; g.save(); g.beginPath(); g.rect(0, top, W, h); g.clip();
    const q = g.createLinearGradient(0, top, 0, bot), c = tint(PAINT, [-0.02, 0.012, 0][i], 0, [0.008, 0, -0.008][i]); q.addColorStop(0, hex(tint(c, 0.05, 0, -0.012))); q.addColorStop(1, hex(tint(c, -0.035, 0, 0.012))); g.fillStyle = q; g.fillRect(0, top, W, h);
    for (let k = 0; k < h / 3; k++) { const y = top + 3 + R() * (h - 6), x = R() * W - 40, l = 50 + R() * 120, t = 0.8 + R() * 1.4; g.fillStyle = k % 2 ? light(0.16) : dark(0.2); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - t * 2, x + l, y); g.quadraticCurveTo(x + l / 2, y + t, x, y); g.fill(); }
    g.fillStyle = light(0.5); g.fillRect(0, top, W, 2); g.fillStyle = dark(0.5); g.fillRect(0, bot - 3, W, 3); g.restore();
  });
  const shade = (x0, y0, x1, y1, a0) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, dark(a0)); q.addColorStop(1, dark(0)); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  shade(0, YY(0.41), 0, YY(0.3), 0.75); shade(X(a), 0, X(a + 0.1), 0, 0.6); if (shape !== 'arrow') shade(X(b), 0, X(b - 0.1), 0, 0.6);
  // rain and boots: the paint has gone from a few corners and saw cuts, down to the pale wood
  const wear = (x, y, l, h, d) => { for (const [k, c] of [[1.4, dark(0.55)], [0, hex(tint(CUT, -0.03))]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - h - k); for (const [u, v] of [[0.45, -0.9], [0.4, -0.5], [0.8, -0.35], [0.7, 0], [1, 0.15], [0.55, 0.4], [0.6, 0.75], [0.25, 1]]) g.lineTo(x + d * (u * l + k), y + v * h + k * Math.sign(v)); g.lineTo(x, y + h + k); g.fill(); } };
  if (shape === 'arrow') for (const [k, c] of [[1.6, dark(0.5)], [0, hex(tint(CUT, -0.03))]]) { // ragged along the two slanted cuts
    g.fillStyle = c; g.beginPath(); g.moveTo(W, 0); for (const [y, l] of [[0.41, 3], [0.36, 7], [0.31, 2], [0.25, 4], [0.215, 6], [0.18, 3], [0.14, 2], [0.1, 6], [0.04, 3], [0, 7], [-0.05, 4], [-0.13, 1], [-0.18, 4], [-0.21, 7], [-0.25, 3], [-0.31, 1], [-0.36, 8], [-0.41, 5]]) g.lineTo(X(arrowX(y)) - l - k, YY(y)); g.lineTo(W, H); g.fill();
  } else wear(X(b - 0.02), YY(-0.385), 11, 5, -1);
  wear(X(a + 0.02), YY(0.24), 8, 4, 1);
});
// sample words, laid out the way the game does it: bold sans serif; a short message (ten letters or fewer) keeps to one line on the wide middle plank, longer ones wrap and shrink
const single = (text) => text.length <= 10 && !/[\n|]/.test(text);
const words = (text, w, h) => picture(`signpost_words_${text}_${w}`, 512, Math.round(512 * h / w), (g, W, H) => {
  g.textAlign = 'center'; g.textBaseline = 'middle'; let px = Math.round(H * 0.42), L = [];
  for (; px > 14; px--) { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; L = ['']; for (const q of text.split(' ')) { const t = `${L[L.length - 1]} ${q}`.trim(); if (!single(text) && L[L.length - 1] && g.measureText(t).width > W * 0.99) L.push(q); else L[L.length - 1] = t; } if ((L.length < 2 || px < H * 0.36) && L.every((l) => g.measureText(l).width <= W * 0.99) && L.length * px * 1.1 <= H) break; }
  L.forEach((l, i) => { const y = H / 2 + (i - (L.length - 1) / 2) * px * 1.1 + px * 0.04; g.fillStyle = css(tint(PAINT, -0.17, 0.05, 0.035), 0.75); g.fillText(l, W / 2 + px * 0.02, y + px * 0.06); g.fillStyle = hex(INK); g.fillText(l, W / 2, y); });
});
// Where two planks meet the paint has run into the joint: those long edges take their colour from the painted face, so no pale line crosses the words.
// On the arrow the paint in the joint stops short of the slanted cut (dir: which way the point lies), and bare shaded wood shows from there on.
// Deep in the arrow's joints, which its open end shows, there is only dark shade. Returns [bare edges, painted joints, bare ends of the joints, bare depth of the joints].
function seams(g, dir) {
  const A = g.attributes, P = A.position, out = [0, 1, 2, 3].map(() => ({ P: [], N: [], U: [] })), at = (a, i) => Array.from({ length: a.itemSize }, (_, k) => a.array[i * a.itemSize + k]);
  const put = (G, L, paint) => { for (let i = 1; i < L.length - 1; i++) for (const v of [L[0], L[i], L[i + 1]]) { G.P.push(...v.p); G.N.push(...v.n); G.U.push(...(paint ? faceUV(v.p[0] * 0.8, 0.02) : v.u)); } };
  for (let i = 0; i < P.count; i += 3) {
    const t = [i, i + 1, i + 2].map((k) => ({ p: at(P, k), n: at(A.normal, k), u: at(A.uv, k) }));
    if (Math.abs(t[0].n[0]) >= 0.1 || Math.max(...t.map((v) => Math.abs(v.p[1]))) >= 0.3) { put(out[0], t, false); continue; }
    if (!dir) { put(out[1], t, true); continue; }
    if (Math.abs(t[0].n[2]) < 0.01 || t.some((v) => v.p[2] < -0.02)) { put(out[3], t, false); continue; }
    const far = (v) => dir * v.p[0] - (arrowX(v.p[1]) - 0.036), cut = (s) => t.flatMap((v, k) => { const w = t[(k + 1) % 3], a = far(v) * s, b = far(w) * s, q = a / (a - b), L = a >= 0 ? [v] : []; if (a * b < 0) L.push({ p: v.p.map((x, c) => x + (w.p[c] - x) * q), n: v.n, u: v.u.map((x, c) => x + (w.u[c] - x) * q) }); return L; });
    put(out[1], cut(-1), true); put(out[2], cut(1), false);
  }
  return out.map(buf);
}
function board(m, node, shape, y, text) {
  const { a, b, w, cx } = layout(shape), T = wood(TIMBER), C = wood(CUT), arrow = shape === 'arrow', paintM = M(0xffffff, { tex: boardTex(shape), glow: 0.26, rim: 0.1 }), at = (o) => ({ in: node, ...o }), both = (s, mat, o) => { for (const k of ['face', 'back', 'edge']) m.add(s[k], mat, o); };
    
  planks(shape).forEach((p, i) => { for (const z of [1, -1]) { // the back board is the same board turned round, so its painted face looks out too
      const q = z > 0 ? p : p.map(([x, h]) => [-x, h]).reverse(), s = sawn(q, 0.05, { b: 0.011, col: i, uv: (x, h) => faceUV(z * x, h), off: i * 0.37 }), o = at({ p: [0, y, z * 0.1], r: [0, z > 0 ? 0 : Math.PI, 0] });
      const [raw, seam, end, deep] = seams(s.edge, arrow ? z : 0); if (arrow) { m.add(end, C, { ...o, ao: false, shade: 0.55 }); m.add(deep, M(0x1c1a2a, { glow: 0, rim: 0 }), { ...o, ao: false, shadow: false }); } m.add(seam, paintM, { ...o, ao: false, shade: (a, h, c, nx, ny) => (ny > 0 ? 1.15 : 0.5) }); m.add(s.face, paintM, { ...o, ao: false }); m.add(s.back, C, { ...o, shade: 0.6 }); m.add(raw, C, { ...o, shade: 0.95 }); } });
  // the filling between the two skins, set back so the planks throw a line of shade
  const k = 0.022, core = arrow ? [[a, k - 0.41], [arrowX(0.41) - k, k - 0.41], [b - k * 1.5, 0], [arrowX(0.425) - k, 0.425], [a, 0.425]] : [[a, k - 0.41], [b, k - 0.41], [b, 0.425], [a, 0.425]];
  both(sawn(core, 0.152, { col: 3, b: 0.005 }), T, at({ p: [0, y, 0], shade: 0.5 }));
  for (const s of arrow ? [-1] : [-1, 1]) { const x = s < 0 ? a - 0.035 : b + 0.035; both(sawn(s < 0 ? [[-0.062, -0.475], [0.055, -0.46], [0.055, 0.42], [-0.055, 0.42]] : [[-0.055, -0.45], [0.06, -0.465], [0.055, 0.42], [-0.055, 0.42]], 0.274, { along: 'y', col: s < 0 ? 0 : 2 }), T, at({ p: [x, y, 0] }));
    for (const z of [1, -1]) for (const [c, d] of ROWS) m.add(timber([[0, 0.013, 0.013, 0.005], [0.006, 0.013, 0.013, 0.005], [0.01, 0.006, 0.006, 0.002]]), NAIL(), at({ p: [x, y + (c + d) / 2, z * 0.132], r: [z * Math.PI / 2, 0, 0], ao: false, shadow: false })); }
  const e = a - 0.12, f = arrow ? arrowX(0.41) + 0.03 : b + 0.12, n = 6, crown = Array.from({ length: n + 1 }, (_, i) => { const t = 1 - i / n; return [e + (f - e) * t, 0.075 + 0.05 * 4 * t * (1 - t)]; });
  both(sawn([[e + 0.02, 0], [f - 0.02, 0], ...crown], 0.3, { col: 0, b: 0.018, off: 0.2 }), T, at({ p: [0, y + 0.42, 0], shade: 1.1 }));
  const g = m.node('face', [cx, y, 0], node), ink = M(0xffffff, { tex: words(text, w, 0.72), opacity: 0.999, glow: 0.4, rim: 0 });
  for (const s of [1, -1]) m.add(panel(w, 0.72), ink, { in: g, p: [0, 0, s * (FACE_Z + 0.015)], r: [0, s < 0 ? Math.PI : 0, 0], ao: false, shadow: false });
}
// foot swells into the ground; head has a shoulder and four cut faces
function post(m, x, top, w = 0.1, tongue = false) {
  m.add(timber([[0, w + 0.045, 0.145, 0.02], [0.16, w + 0.035, 0.135, 0.02], [0.22, w, 0.1, 0.02], ...(tongue ? [[Y - 0.415, w - 0.01, 0.092, 0.02], [Y - 0.414, w - 0.012, 0.06, 0.012]] : []), [top - 0.12, w - 0.012, tongue ? 0.06 : 0.075, 0.012], [top - 0.1, w + 0.025, 0.11, 0.018], [top - 0.05, w + 0.025, 0.11, 0.018], [top + 0.05, 0.012, 0.012, 0.003]], { col: 0 }), wood(TIMBER), { p: [x, 0, 0], shade: (a, h) => 0.8 + 0.2 * Math.min(1, h / 0.7) });
}
export default {
  id: 'signpost', label: 'Signpost', family: 'Signs and shops', size: [1.6, 2, 0.3],
  palette: [{ key: 'paint', label: 'Painted planks', design: '#1d6399' }, { key: 'ink', label: 'Letters', design: '#fff3d2' }, { key: 'timber', label: 'Post and frame', design: '#b0783e' }],
  // for the game: draw the maker's text on the planes under node 'face' (front and back), this many metres wide and high. clear: leave the background transparent, the planks are painted already
  // the margins are already taken off the area, so draw right up to its edge; maxLines 1 keeps a short message on the middle plank
  textFace: ({ shape, text } = {}) => ({ node: 'face', w: layout(shape).w, h: 0.72, bg: '#1d6399', ink: '#fff3d2', clear: true, maxFrac: 0.42, pad: 0.02, padX: 0.005, ...(text && single(text) ? { maxLines: 1 } : {}) }),
  build({ shape = 'board', text = 'This way!' } = {}) {
    const m = new Model(), T = wood(TIMBER), both = (s, o) => { for (const k of ['face', 'back', 'edge']) m.add(s[k], T, o); };
    if (shape === 'hanging') {
      const { post: px, x, pin, y } = HANG; post(m, px, 2.42, 0.09);
      both(sawn([[-0.93, -0.065], [0.88, -0.05], [0.92, 0.0], [0.88, 0.065], [-0.93, 0.065]], 0.12, { col: 2 }), { p: [0, 2.13, 0] });
      both(sawn([[-0.68, 2.19], [-0.2, 2.19], [-0.3, 2.235], [-0.62, 2.36], [-0.68, 2.36]], 0.09, { col: 0 }), {});
      const s = m.node('sign', [x, pin, 0]); board(m, s, shape, y, text);
      for (const d of [-0.5, 0.5]) { m.add(tube([[0.045, 0.05, 0], [0.04, -0.01, 0], [0, -0.03, 0], [-0.04, -0.01, 0], [-0.045, 0.05, 0]], 0.014, 0.014, { seg: 5, rings: 8, up: V3(0, 0, 1) }), iron(), { p: [x + d, pin, 0], ao: false });
        m.add(tube(Array.from({ length: 8 }, (_, i) => [0, -0.04 + Math.cos(i / 8 * 6.2832) * 0.06, Math.sin(i / 8 * 6.2832) * 0.05]), 0.015, 0.015, { closed: true, seg: 5, rings: 12, up: V3(1, 0, 0) }), iron(), { in: s, p: [d, 0, 0], ao: false }); }
    } else {
      post(m, 0, 2.08, 0.1, true); board(m, m.root, shape, Y, text);
      for (const s of [-1, 1]) both(sawn(s > 0 ? [[0.085, 0.72], [0.14, 0.76], [0.33, 0.98], [0.33, 1.045], [0.085, 1.045]] : [[-0.085, 1.045], [-0.33, 1.045], [-0.33, 0.98], [-0.14, 0.76], [-0.085, 0.72]], 0.11, { col: 2, along: 'y' }), {});
    }
    return m.done({ ao: 0.5 });
  },
  // wall: true when the sign stands against a wall: it only swings out from it and back to plumb, so nothing ever reaches behind z = -0.16
  animate(g, t, { shape, wall = false } = {}) { const s = shape === 'hanging' && g.getObjectByName('sign'); if (s) s.rotation.x = wall ? (Math.cos(t * 1.7) - 1) * 0.045 : Math.sin(t * 1.7) * 0.09; },
  variants: [{ label: 'Board', opts: {} }, { label: 'Arrow', opts: { shape: 'arrow' } }, { label: 'Hanging', opts: { shape: 'hanging' } }, { label: 'Board, long message', opts: { text: 'Beware of the Wobblers beyond this bridge' } }, { label: 'Arrow, long message', opts: { shape: 'arrow', text: 'Beware of the Wobblers beyond this bridge' } }, { label: 'Hanging, long message', opts: { shape: 'hanging', text: 'Beware of the Wobblers beyond this bridge' } }],
  hitbox: ({ shape } = {}) => shape === 'hanging' ? [
    { type: 'box', size: [0.2, 2.4, 0.2], pos: [HANG.post, 0, 0], note: 'post' }, { type: 'box', size: [1.8, 0.13, 0.13], pos: [0, 2.065, 0], note: 'arm, stand on it' }, { type: 'box', size: [1.56, 1.02, 0.28], pos: [HANG.x, 0.97, 0], note: 'hanging board, moves with node sign' },
  ] : [
    { type: 'box', size: [0.25, 0.98, 0.23], pos: [0, 0, 0], note: 'post' }, { type: 'box', size: [0.24, 0.22, 0.22], pos: [0, 1.91, 0], note: 'post head' },
    ...(shape === 'arrow' ? [{ type: 'box', size: [1.32, 0.99, 0.29], pos: [-0.17, 0.98, 0], note: 'board, stand on it' }, { type: 'box', size: [0.2, 0.62, 0.25], pos: [0.59, 1.14, 0], note: 'arrow point' }, { type: 'box', size: [0.16, 0.26, 0.25], pos: [0.77, 1.32, 0], note: 'arrow tip' }]
      : [{ type: 'box', size: [1.7, 0.99, 0.29], pos: [0, 0.98, 0], note: 'board, stand on it' }]),
  ],
  blurb: 'A painted wooden sign on a post, as a board, an arrow or a board hanging from an arm. The words now keep clear of the frame and of the arrow\'s cut edge, and the nails are small dark iron heads.',
  notes: 'Wide planks painted deep blue are nailed to both sides of a square post, held by a batten at each end and kept dry by a wooden cap. Your words are painted in big cream letters on the front and the back, and long messages wrap onto more lines. It comes as a board, as an arrow and as a board that swings on two iron rings; all of it is solid except the small braces and rings. Against a wall, the hanging board can be set to swing outwards only.',
};
