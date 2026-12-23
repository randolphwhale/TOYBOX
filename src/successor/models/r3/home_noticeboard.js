import { Model, M, THREE, V3, paint, picture, rng, tint, css, mix, lathe, TAU } from '../worldkit.js';
import { plank, wood, WALNUT, PINE } from './_scenery_craft.js';
// Third round: a little shingled gable roof on two walnut posts. The tie beam and the two plates explain how the roof is carried; the cork sits deep in a pale
// frame under it, with five thin painted papers. Everything written or drawn is painted in one picture.
const ROOF = 0xdc4331, TIMBER = WALNUT, BOARD = PINE, CORK = 0xd09a5c;
const PX = 0.84, Y0 = 0.5, H = 0.98, W = 1.52, HW = 1.16, EAVE = 1.5, RIDGE = 2.27, ZF = 0.27, ZB = -0.2; // posts, panel, roof
const roofY = (x) => EAVE + (RIDGE - EAVE) * Math.pow(Math.max(0, 1 - Math.abs(x) / HW), 1.28); // swept: the eaves flare out like a hat brim
const PXM = 207, ART = { request: [0, 0, 104, 132], weather: [108, 0, 96, 74], hot: [108, 80, 76, 90], day: [188, 80, 66, 80], thanks: [0, 138, 84, 62], news: [0, 206, 256, 50] };
// which paper, x, height of its top above the cork's foot, tilt, how far it stands off the cork. The first is the node 'note'.
const LIST = [['request', -0.435, 0.865, 0.05, 0.014], ['weather', 0.12, 0.895, -0.05, 0.006], ['hot', 0.1, 0.55, 0.05, 0.022], ['day', 0.515, 0.855, -0.06, 0.02], ['thanks', 0.42, 0.375, 0.08, 0.006]];
const PIN = 0.035;
const stroke = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const disc = (g, c, x, y, rx, ry = rx) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
const papers = () => picture('home_noticeboard_papers', 256, 256, (g) => {
  const sheet = (k, c, fn) => { const [x, y, w, h] = ART[k]; g.save(); g.beginPath(); g.rect(x - 1, y - 1, w + 2, h + 2); g.clip(); g.translate(x, y); g.fillStyle = css(c); g.fillRect(-2, -2, w + 4, h + 4);
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(tint(c, -0.12, 0.05, -0.02), 0.5)); q.addColorStop(0.3, css(c, 0)); q.addColorStop(0.82, css(0xffffff, 0)); q.addColorStop(1, css(0xffffff, 0.5)); g.fillStyle = q; g.fillRect(-2, -2, w + 4, h + 4); fn(w, h);
    if (k !== 'news') for (const [d, a] of [[7.5, 0.16], [5.5, 0.22]]) disc(g, css(0x6a2f4a, a), w / 2 + 3, PIN * PXM + 4, d); g.restore(); }; // the pin's small shadow is painted
  const ink = '#7a6a8e';
  sheet('request', 0xfff6df, (w) => { // a villager would like a fish
    g.fillStyle = '#e2503c'; g.fillRect(12, 19, w - 24, 9); g.fillStyle = '#ffb63a'; g.beginPath(); g.moveTo(70, 60); g.lineTo(93, 44); g.lineTo(89, 60); g.lineTo(93, 76); g.closePath(); g.fill(); disc(g, '#ffb63a', 47, 60, 32, 18); disc(g, '#ffd873', 45, 55, 24, 9);
    g.fillStyle = '#ee8a24'; g.beginPath(); g.moveTo(40, 42); g.lineTo(62, 45); g.lineTo(50, 35); g.closePath(); g.fill(); disc(g, '#4a3550', 28, 57, 3.6); stroke(g, ink, 5, 14, 92, 88, 92); stroke(g, ink, 5, 14, 105, 82, 105); stroke(g, ink, 5, 14, 118, 50, 118); });
  sheet('weather', 0x9fdcff, () => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; stroke(g, '#ffc21f', 6, 38 + Math.cos(a) * 24, 36 + Math.sin(a) * 24, 38 + Math.cos(a) * 29, 36 + Math.sin(a) * 29); } disc(g, '#ffd12e', 38, 36, 18); disc(g, '#ffe778', 34, 32, 10);
    for (const [c, d] of [['#cfe2f7', 3], ['#ffffff', 0]]) { disc(g, c, 52, 54 + d, 11); disc(g, c, 66, 47 + d, 14); disc(g, c, 80, 55 + d, 10); g.fillStyle = c; g.fillRect(52, 53 + d, 28, 12); } });
  sheet('hot', 0xffe07a, (w) => { // the shops' hot item: an armchair
    const r = (c, x, y, a, b, q) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, a, b, q); g.fill(); }; disc(g, '#fff4c4', w / 2, 45, 32, 31);
    r('#7c4a34', 21, 64, 6, 11, 1); r('#7c4a34', 49, 64, 6, 11, 1); r('#d8402f', 19, 20, 38, 40, 12); r('#f0705a', 24, 25, 28, 26, 8); r('#b92f35', 14, 46, 48, 21, 6); r('#e8543f', 23, 45, 30, 12, 4); r('#d8402f', 12, 39, 12, 27, 6); r('#d8402f', 52, 39, 12, 27, 6); stroke(g, '#b27a26', 4.5, 22, 82, w - 22, 82); });
  sheet('day', 0xfffaf0, (w) => { g.fillStyle = '#4f86d8'; g.fillRect(-2, -2, w + 4, 22); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.fillStyle = '#c9bdd6'; g.fillRect(10 + i * 13, 29 + j * 12, 7, 6); } g.strokeStyle = '#e2402f'; g.lineWidth = 4; g.beginPath(); g.arc(39.5, 44, 9, 0, 7); g.stroke(); });
  sheet('thanks', 0xffb9d2, () => { stroke(g, '#a8507c', 5, 13, 24, 68, 24); stroke(g, '#a8507c', 5, 13, 37, 60, 37); stroke(g, '#a8507c', 5, 13, 50, 38, 50); });
  sheet('news', 0xfff0cc, (w, h) => { const d = (a) => css(0xc98a4e, a); for (const y of [15, 29, 40]) stroke(g, d(0.22), 2, 8 + y, y, w - 60 + y, y + 1); for (const [k, a] of [[6, 0.25], [3, 0.4]]) { g.fillStyle = d(a); g.fillRect(-2, h - k, w + 4, k + 2); g.fillRect(w - k, 0, k + 2, h); g.fillRect(-1, 0, k, h); }
    g.fillStyle = '#5a2c2c'; g.font = '900 45px Arial, "Liberation Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const t = 'NEWS', gap = 9, ws = [...t].map((q) => g.measureText(q).width); let x = (w - ws.reduce((a, b) => a + b) - gap * 3) / 2; g.textAlign = 'left'; g.lineWidth = 2.5; g.strokeStyle = '#5a2c2c'; [...t].forEach((q, i) => { g.fillText(q, x, 41); g.strokeText(q, x, 41); x += ws[i] + gap; }); });
});
const cork = () => picture('home_noticeboard_cork', 256, 166, (g, w, h) => { // crumbs, the frame's shadow and the soft shadow under every paper
  const r = rng(3), sh = (a) => css(0x7a332c, a); g.fillStyle = css(CORK); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 230; i++) { const d = r() < 0.5; g.fillStyle = css(tint(CORK, d ? -0.11 : 0.08, 0.05, d ? -0.02 : 0.01), 0.22 + r() * 0.2); g.beginPath(); g.ellipse(r() * w, r() * h, 1.5 + r() * 3, 1 + r() * 1.6, r() * 3, 0, 7); g.fill(); }
  const edge = (x0, y0, x1, y1, a) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, sh(a)); q.addColorStop(1, sh(0)); g.fillStyle = q; g.fillRect(0, 0, w, h); }; edge(0, 0, 0, 40, 0.6); edge(0, 0, 16, 0, 0.45); edge(w, 0, w - 16, 0, 0.45); edge(0, h, 0, h - 10, 0.35);
  g.filter = 'blur(3px)'; for (const [k, x, y, a] of LIST) { const pw = ART[k][2] / PXM, ph = ART[k][3] / PXM; g.save(); g.translate((x / W + 0.5) * w, (1 - y / H) * h); g.rotate(-a); g.fillStyle = sh(0.5); g.fillRect((-pw / 2 + 0.014) / W * w, 0.012 / H * h, pw / W * w, (ph + 0.018) / H * h); g.restore(); } g.filter = 'none';
});
// four painted shingles side by side: shaded under the course above, bright along the split edge and the butt
const tiles = () => paint('home_noticeboard_shingle', 128, 128, 0, (g, S) => { const r = rng(7);
  for (let i = 0; i < 4; i++) { const x = i * 32, b = tint(ROOF, [0, 0.03, -0.03, 0.012][i], 0, [0, 0.01, -0.006, 0.004][i]), q = g.createLinearGradient(0, 0, 0, S); for (const [t, l, h] of [[0, -0.2, -0.035], [0.4, -0.06, -0.014], [0.8, 0, 0], [1, 0.05, 0.018]]) q.addColorStop(t, css(tint(b, l, 0, h))); g.fillStyle = q; g.fillRect(x, 0, 32, S);
    for (let k = 0; k < 4; k++) { const X = x + 6 + k * 6 + r() * 4; stroke(g, css(tint(b, k % 2 ? 0.1 : -0.13, 0, k % 2 ? 0.02 : -0.02), 0.3), 2, X, 20 + r() * 50, X + (r() - 0.5) * 3, S); }
    g.fillStyle = css(tint(b, 0.13, 0.05, 0.02), 0.5); g.fillRect(x, 0, 2.5, S); g.fillStyle = css(tint(b, -0.2, 0, -0.03), 0.5); g.fillRect(x + 29.5, 0, 2.5, S); g.fillStyle = css(tint(b, 0.16, 0.05, 0.022), 0.75); g.fillRect(x, S - 7, 32, 7); }
}, { repeat: false });
const geo = (P, T) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('uv', new F(T, 2)); g.computeVertexNormals(); return g; };
const soup = () => { const P = [], T = []; return { quad: (a, b, c, d) => { for (const q of [a, b, c, a, c, d]) { P.push(...q[0]); T.push(...q[1]); } }, done: () => geo(P, T) }; };
// a thin sheet hanging from its pin, curling away from the cork toward its foot
function sheet(k, { nx = 3, ny = 4, curl = 0.05, twist = 0.5, flat = false } = {}) {
  const [x, y, w, h] = ART[k], pw = w / PXM, ph = h / PXM, g = flat ? new THREE.PlaneGeometry(pw, ph) : new THREE.PlaneGeometry(pw, ph, nx, ny).translate(0, PIN - ph / 2, 0), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { if (!flat) { const u = P.getX(i) / pw, v = (PIN - P.getY(i)) / ph; P.setZ(i, curl * v * v * (1 + twist * u * 2)); P.setY(i, P.getY(i) + curl * v * v * 0.3); } U.setXY(i, (x + 1 + U.getX(i) * (w - 2)) / 256, 1 - (y + 1 + (1 - U.getY(i)) * (h - 2)) / 256); }
  g.computeVertexNormals(); return g;
}
// one split shingle: X across, Y up the slope from its butt, Z out of the roof; nipped corners, thick at the butt, thin at the head
function shingle(w, len, t, c, nip = 0.028) {
  const o = [[-w / 2 + nip, 0], [w / 2 - nip, 0], [w / 2, nip], [w / 2, len], [-w / 2, len], [-w / 2, nip]], P = [], T = [], z = (y) => mix(t, t * 0.35, y / len), tri = (...q) => { for (const [x, y, d, v] of q) { P.push(x, y, d); T.push((c * 32 + 1 + (x / w + 0.5) * 30) / 128, v ?? 0.01 + y / len * 0.98); } };
  for (let i = 1; i < 5; i++) tri(...[0, i, i + 1].map((k) => [...o[k], z(o[k][1])]));
  tri([...o[2], 0], [...o[5], 0], [...o[4], 0]); tri([...o[2], 0], [...o[4], 0], [...o[3], 0]); // underside, so no light shows under a butt
  for (const i of [5, 0, 1, 2, 4]) { const a = o[i], b = o[(i + 1) % 6], A = z(a[1]), B = z(b[1]); tri([...a, 0, 0.3], [...b, 0, 0.3], [...b, B, 0.3]); tri([...a, 0, 0.3], [...b, B, 0.3], [...a, A, 0.3]); }
  return geo(P, T);
}
const onto = (g, o, x, y) => { const X = V3(...x).normalize(), Y = V3(...y).normalize(); return g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)).setPosition(...o)); };
const strip = (c, k) => (c * 56 + 1.5 + k * 53) / 256; // u inside one painted board of the shared wood picture
// a board cut to the curve of the roof, from x0 to x1, its top edge `down` under the roof line. s = side of the roof.
function barge(x0, x1, wide, thick, down, n = 4, c = 2) {
  const S = soup(), b = 0.018, at = (i) => { const x = mix(x0, x1, i / n), e = x1 > x0 ? -0.02 : 0.02, c = 1 / Math.hypot(1, (roofY(x + e) - roofY(x)) / e); return (k) => [x, roofY(x) - down - k / c]; };
  const sec = [[wide, -thick / 2, 1], [wide, thick / 2 - b, 0.97], [wide - b, thick / 2, 0.92], [b, thick / 2, 0.08], [0, thick / 2 - b, 0.03], [0, -thick / 2, 0]];
  const pt = (i, [k, z, u]) => { const [x, y] = at(i)(k); return [[x, y, z], [strip(c, u), i / n * 0.8]]; };
  const go = x1 > x0; for (let i = 0; i < n; i++) for (let j = 0; j < sec.length; j++) { const A = sec[j], B = sec[(j + 1) % sec.length], q = [pt(i, A), pt(i + 1, A), pt(i + 1, B), pt(i, B)]; S.quad(...(go ? q : q.reverse())); }
  const cap = sec.map((q) => pt(0, q)); if (!go) cap.reverse(); S.quad(cap[0], cap[1], cap[2], cap[3]); S.quad(cap[0], cap[3], cap[4], cap[5]); return S.done();
}
// upright matchboards filling the space between y0 and top(x), facing +Z (or -Z), with small v-grooves
function boards(w, n, y0, top, z, back = false, seed = 0) {
  const S = soup(), p = w / n, v = 0.012, d = 0.014; for (let i = 0; i < n; i++) { const a = -w / 2 + i * p, c = (i + seed) % 4, X = [[a, -d, 0], [a + v, 0, 0.12], [a + p - v, 0, 0.88], [a + p, -d, 1]], q = (k, y) => [[back ? -X[k][0] : X[k][0], y, z + (back ? -X[k][1] : X[k][1])], [strip(c, X[k][2]), y / 1.6 + i * 0.37]]; for (let k = 0; k < 3; k++) S.quad(q(k, y0), q(k + 1, y0), q(k + 1, top(X[k + 1][0])), q(k, top(X[k][0]))); } return S.done();
}
// take away saw cuts that are buried in another part: 'a' the start, 'b' the far end along the axis
const cut = (g, ax, ends) => { const P = g.attributes.position, T = g.attributes.uv, k = 'xyz'.indexOf(ax), v = P.array; g.computeBoundingBox(); const lo = g.boundingBox.min[ax] + 1e-4, hi = g.boundingBox.max[ax] - 1e-4, p = [], n = [], t = [], N = g.attributes.normal.array;
  for (let i = 0; i < P.count; i += 3) { const q = [0, 1, 2].map((j) => v[(i + j) * 3 + k]), A = q.some((x) => x < lo), B = q.some((x) => x > hi); if ((A && ends.includes('a')) || (B && ends.includes('b'))) continue; for (let j = i; j < i + 3; j++) { p.push(v[j * 3], v[j * 3 + 1], v[j * 3 + 2]); n.push(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]); t.push(T.getX(j), T.getY(j)); } }
  const o = geo(p, t); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return o; };
const groove = (x, y, z, nx) => 1 - 0.38 * Math.min(1, Math.abs(nx) * 1.6);
// painted shade is red-brown, never grey: k(x, y, normal z) says how much of it a corner gets
const SHADE = new THREE.Color(0xe08a72);
const warm = (g, k) => { const P = g.attributes.position, N = g.attributes.normal, c = []; for (let i = 0; i < P.count; i++) { const a = k(P.getX(i), P.getY(i), N.getZ(i), P.getZ(i)); c.push(mix(1, SHADE.r, a), mix(1, SHADE.g, a), mix(1, SHADE.b, a)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
const rear = (g) => warm(g, (x, y, nz, z) => (nz < -0.3 || z < -0.04 ? 0.85 : 0)); // the side that looks away from the sun
export default {
  id: 'home_noticeboard', label: 'Noticeboard', family: 'Signs and shops', size: [1.6, 2.2, 0.4],
  build() {
    const m = new Model(), dark = wood(TIMBER), pale = wood(BOARD), red = wood(ROOF, { grain: 1.7, edge: 1.3 }), tile = M(0xffffff, { tex: tiles(), glow: 0.1, rim: 0.12 }), sheets = M(0xffffff, { tex: papers(), glow: 0.16, side: THREE.DoubleSide, rim: 0.08 }), TOP = 1.6, SIGN = 1.672;
    for (const s of [-1, 1]) { // post in its shoe, a plate on top that carries the overhang, and a knee brace under it
      m.add(cut(plank(TOP - 0.02, 0.17, 0.17, { seed: 3 + s, ends: [1.14, 0.94] }), 'y', 'ab'), dark, { p: [s * PX, TOP / 2, 0] });
      m.add(cut(plank(0.17, 0.27, 0.27, { seed: 5 + s, ends: [1, 0.84] }), 'y', 'a'), dark, { p: [s * PX, 0.065, 0] });
      m.add(plank(0.4, 0.13, 0.13, { axis: 'z', seed: 9 + s }), dark, { p: [s * PX, 1.6, 0.035] }); // its back end stops inside the barge board
      m.add(cut(plank(0.26, 0.07, 0.07, { seed: 11 + s }), 'y', 'ab'), dark, { p: [s * PX, 1.47, 0.145], r: [0.75, 0, 0] });
      m.add(rear(cut(plank(H + 0.02, 0.06, 0.13, { seed: 8 + s }), 'y', 'ab')), pale, { p: [s * (W / 2 - 0.0225), Y0 + H / 2, 0] });
    }
    m.add(rear(cut(plank(W + 0.035, 0.1, 0.16, { axis: 'x', seed: 2, col: 0 }), 'x', 'ab')), pale, { p: [0, Y0 - 0.02, 0] });
    m.add(cut(plank(W + 0.05, 0.16, 0.16, { axis: 'x', seed: 6, col: 2 }), 'x', 'ab'), dark, { p: [0, Y0 + H + 0.05, 0] }); // tie beam
    m.add(new THREE.PlaneGeometry(W, H), M(0xffffff, { tex: cork(), glow: 0.2 }), { p: [0, Y0 + H / 2, -0.01] });
    m.add(rear(boards(W - 0.06, 6, Y0, () => Y0 + H, -0.03, true)), pale, { shade: groove });
    m.add(cut(plank(Math.hypot(W, H) - 0.02, 0.12, 0.03, { seed: 14, col: 2 }), 'y', 'ab'), dark, { p: [0, Y0 + H / 2, -0.037], r: [0, 0, -Math.atan2(W - 0.06, H)] }); // brace across the back
    // gable, both sides
    for (const back of [false, true]) m.add(warm(boards(2.02, 8, 1.52, (x) => roofY(x) - 0.03, back ? -0.02 : 0.02, back, 1), (x, y) => (back ? 0.85 : 0.75 + 0.35 * Math.min(1, (y - 1.52) / 0.6))), pale, { shade: groove });
    // roof: underside, barge boards front and back, five courses of shingles a side, ridge boards
    const R = rng(4), N = 5; for (const s of [-1, 1]) {
      const S = soup(); for (let i = 0; i < 4; i++) { const x0 = s * HW * (1 - i / 4), x1 = s * HW * (1 - (i + 1) / 4), q = (x, z, u, v) => [[x, roofY(x) - 0.03, z], [strip(i % 4, u), v]], Q = [q(x0, ZB + 0.02, 0, 0), q(x0, ZF - 0.02, 0, 0.35), q(x1, ZF - 0.02, 1, 0.35), q(x1, ZB + 0.02, 1, 0)]; S.quad(...(s < 0 ? Q.reverse() : Q)); } m.add(S.done(), dark);
      m.add(barge(s * HW, 0, 0.15, 0.05, -0.016), red, { p: [0, 0, ZF - 0.03] }); m.add(barge(s * HW, 0, 0.15, 0.04, -0.016, 4, 0).rotateY(Math.PI), red, { p: [0, 0, ZB + 0.025] });
      m.add(cut(plank(ZF - ZB - 0.06, 0.125, 0.03, { axis: 'z', seed: 24 + s, col: 2 }).rotateZ(Math.PI / 2), 'z', 'ab'), red, { p: [s * (HW - 0.028), EAVE - 0.057, (ZF + ZB) / 2] }); // eave board, joins the two barge boards
      for (let j = 0; j < N; j++) { const xa = s * HW * (1.02 - j / N), xb = s * HW * Math.max(0, 1 - (j + 1) / N), d = [xb - xa, roofY(xb) - roofY(Math.min(HW, Math.abs(xa))), 0], l = Math.hypot(d[0], d[1]) + 0.05, n = 3, ws = Array.from({ length: n }, () => 0.75 + R() * 0.5), t = ws.reduce((a, b) => a + b), D = ZF - ZB + 0.05; let u = -D / 2;
        ws.forEach((q) => { const w = q / t * D, c = u + w / 2; u += w; m.add(onto(shingle(w - 0.007, l + R() * 0.02, 0.05, (R() * 4) | 0), [xa, roofY(Math.min(HW, Math.abs(xa))) + (Math.abs(xa) > HW ? -0.01 : 0), (ZF + ZB) / 2 - s * c], [0, 0, -s], d), tile); }); }
      m.add(plank(ZF - ZB + 0.1, 0.15, 0.04, { axis: 'z', seed: 20 + s }), red, { p: [s * 0.052, RIDGE + 0.035, (ZF + ZB) / 2], r: [0, 0, -s * 0.72] });
    }
    m.add(plank(0.96, 0.27, 0.05, { axis: 'x', seed: 3 }), pale, { p: [0, SIGN, 0.11], r: [0, 0, 0.018] }); m.add(sheet('news', { flat: true }), sheets, { p: [0, SIGN, 0.151], r: [0, 0, 0.018], s: [0.72, 0.9, 1], ao: false, shadow: false });
    LIST.forEach(([k, x, y, a, off], i) => { const at = [x, Y0 + y - PIN, off]; m.add(sheet(k, { curl: [0.075, 0.05, 0.065, 0.06, 0.055][i], twist: [0.55, -0.7, -0.6, 0.8, 0.7][i] }), sheets, i ? { p: at, r: [0, 0, a], ao: false, shadow: false } : { in: m.node('note', at, m.root, [0, 0, a]), ao: false, shadow: false });
      m.add(lathe([[0.012, 0], [0.012, 0.02], [0.031, 0.026], [0.024, 0.052], [0, 0.056]], { seg: 6, fillet: 0, cos: 0.2 }).rotateX(Math.PI / 2), M(ROOF, { kind: 'gloss', reflect: 0.05, glow: 0.2 }), { p: at, ao: false, shadow: false }); });
    return m.done({ ao: 0.42 });
  },
  // the request lifts in a small breeze, twice, then lies still
  animate(g, t) { const n = g.getObjectByName('note'); if (!n) return; const a = t * TAU / 4; n.rotation.x = -0.03 - 0.19 * Math.max(0, Math.sin(a)) ** 2 * (1 + 0.45 * Math.sin(a * 5)); },
  variants: [],
  palette: [{ key: 'roof', label: 'Roof', design: '#dc4331' }, { key: 'timber', label: 'Posts', design: '#8a5230' }, { key: 'board', label: 'Boards', design: '#dea75f' }, { key: 'cork', label: 'Cork', design: '#d09a5c' }],
  hitbox: [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.2, 1.55, 0.2], pos: [s * PX, 0, 0], note: 'post' })),
    { type: 'box', size: [W, 1.42, 0.18], pos: [0, 0.45, 0], note: 'cork, frame and gable' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.4, 0.12, 0.56], pos: [s * 0.565, 1.755, 0.035], rot: [0, 0, -s * 0.585], note: 'roof, stand on it' })),
  ],
  blurb: 'A village noticeboard under its own little shingled roof, with a NEWS sign and five painted papers. The cork and papers are now larger, the eaves are closed with a red board and the back is a warmer brown.',
  notes: 'A village noticeboard like a little house: red shingled roof, a sign that says NEWS, and a cork board set back in the shade. The five papers show a request for a fish, tomorrow\'s weather, the shops\' hot item, the day and a pink letter; the request lifts in the breeze. Posts, board and roof are solid, the papers and the gap under the board are not.',
};
