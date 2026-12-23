// Third round. A carpenter's gallows: tapered square posts let into stone blocks, a beam sitting on their tenons, two knee braces, and
// an iron journal in the middle of the beam. A split brass bearing turns on it and carries a steel rod and a coopered red mallet.
import { THREE, Model, TAU, extrude, paint, rng, mix, clamp, wrapDraw, M } from '../worldkit.js';
import { steel, iron, brass, enamel } from './_hazards_metal.js';
const PIVOT = 4.8, LEN = 3.3, AMP = 65, PERIOD = 2.6, NOD = 5; // the game's numbers: metres, metres, degrees, seconds
const POST = 1.8, LEAN = 0.02, HALF = 0.92, R = 0.87;              // post centre, half length and radius of the mallet head
const WOOD = '#c28446', STONE = '#a7a3b4', RED = '#e6322e', CREAM = '#fff1d2';
const SIDE = [0, 0, Math.PI / 2], ALONG = [Math.PI / 2, 0, 0];

// ---------- paint. Textures are stored relative to their main colour (texture x material x GAIN = the colour written here), so the piece
// can be recoloured by its material alone and still has edges lighter than the main colour
const GAIN = 3, lin = (h) => new THREE.Color(h);
const relative = (main) => { const m = lin(main); return (hex, a = 1) => { const c = lin(hex); c.setRGB(...['r', 'g', 'b'].map((k) => clamp(c[k] / (m[k] * GAIN)))); const n = c.getHex(); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; }; };
// a brush stroke: a long lens laid down three times, so it is soft at the sides and thin at both ends
function stroke(g, x, y, len, wide, bend, col, a) {
  for (const k of [1, 0.66, 0.33]) { const h = wide * k; g.fillStyle = col(a / 2.2); g.beginPath(); g.moveTo(x - len / 2, y); g.quadraticCurveTo(x, y + bend - h, x + len / 2, y); g.quadraticCurveTo(x, y + bend + h, x - len / 2, y); g.fill(); }
}
const clip = (g, x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(); g.restore(); };

// wood atlas, 256 px = 2 m along the grain: two board strips, a strip for worn edges, then end grain, a wedged tenon and a peg
const ROW = { a: [4, 72], b: [80, 148], edge: [154, 162] }, PATCH = { end: [2, 172, 80], tenon: [88, 172, 80], peg: [176, 180, 64] };
const woodTex = () => paint('swingWood3', 256, 256, 0, (g, w) => {
  const c = relative(WOOD), D = '#6d3a1c', L = '#f6c479', r = rng(8), of = (h) => (a) => c(h, a); g.fillStyle = c(WOOD); g.fillRect(0, 0, w, 256);
  for (const [y0, y1, seed] of [[0, 76, 3], [76, 152, 11]]) clip(g, 0, y0, w, y1 - y0, () => {
    const q = rng(seed);
    for (let i = 0; i < 9; i++) { const y = y0 + 8 + (i + 0.5) * 60 / 9, x = q() * w, l = 110 + q() * 110, k = 3 + q() * 3.5, b = (q() - 0.5) * 7; wrapDraw(g, w, 999, () => stroke(g, x, y, l, k, b, of(i % 2 ? L : D), 0.3)); } // chosen once, so both ends of the tile meet
  });
  // one knot on the first strip, one drying crack on the second
  clip(g, 0, 0, w, 76, () => { for (const [rx, ry, h, a] of [[25, 12, D, 0.18], [18, 8.5, L, 0.25], [12, 6, D, 0.5], [6, 3, '#4a2412', 0.7]]) { g.fillStyle = c(h, a); g.beginPath(); g.ellipse(92, 45, rx, ry, 0, 0, 7); g.fill(); } });
  stroke(g, 180, 119, 84, 2.4, 2, of('#4a2412'), 0.95); stroke(g, 182, 122.5, 76, 1.6, 2, of(L), 0.8);
  for (const [y0, y1] of [ROW.a, ROW.b]) for (const [y, s] of [[y0, 1], [y1, -1]]) { // worn light arris, with a soft darker line inside it
    const q = g.createLinearGradient(0, y - s * 4, 0, y + s * 11); q.addColorStop(0, c(L, 1)); q.addColorStop(0.42, c(L, 0.85)); q.addColorStop(0.55, c(D, 0.2)); q.addColorStop(1, c(D, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y - s * 4, y + s * 11), w, 15);
  }
  g.fillStyle = c('#f2bd70'); g.fillRect(0, 152, w, 14); for (let i = 0; i < 5; i++) { const x = r() * w, l = 60 + r() * 60; wrapDraw(g, w, 999, () => stroke(g, x, 158, l, 4, 0, of(i % 2 ? WOOD : '#ffdf9c'), 0.4)); }
  // end grain: pale, rings round a heart that sits off centre, one split
  const rings = (x, y, s, hx, hy) => clip(g, x - 2, y - 2, s + 4, s + 4, () => {
    g.fillStyle = c('#e3ab66'); g.fillRect(x - 2, y - 2, s + 4, s + 4);
    for (let i = 7; i > 0; i--) { const k = i / 7 * s * 0.86; g.strokeStyle = c(D, 0.42); g.lineWidth = 1.6 + (i % 3) * 0.9; g.beginPath(); g.ellipse(x + hx * s, y + hy * s, k, k * 0.9, 0.3, 0, 7); g.stroke(); }
    if (s > 70) for (const [a, d0, d1, k] of [[-0.62, 0.1, 0.62, 3.2], [2.3, 0.36, 0.66, 2.4], [1.1, 0.42, 0.6, 2]]) { const X = x + hx * s, Y = y + hy * s, C = Math.cos(a), S = Math.sin(a); g.fillStyle = c('#5a2e16', 0.85); g.beginPath(); g.moveTo(X + C * d0 * s, Y + S * d0 * s); g.lineTo(X + C * d1 * s - S * k, Y + S * d1 * s + C * k); g.lineTo(X + C * d1 * s + S * k, Y + S * d1 * s - C * k); g.fill(); } // drying splits, open at the bark side
    g.strokeStyle = c('#ffdf9c', 0.9); g.lineWidth = 7; g.strokeRect(x, y, s, s);
  });
  rings(...PATCH.end, 0.44, 0.5); rings(...PATCH.tenon, 0.5, 0.5); rings(...PATCH.peg, 0.5, 0.5);
  const [tx, ty, ts] = PATCH.tenon; for (const k of [0.3, 0.7]) { g.fillStyle = c('#5a2e16'); g.beginPath(); g.moveTo(tx + 6, ty + ts * k - 7); g.lineTo(tx + ts - 6, ty + ts * k - 5); g.lineTo(tx + ts - 6, ty + ts * k + 5); g.lineTo(tx + 6, ty + ts * k + 7); g.fill(); g.fillStyle = c('#c98d4e'); g.fillRect(tx + 9, ty + ts * k - 3, ts - 18, 5); }
}, { repeat: true });
// hewn stone: one face per picture
const stoneTex = () => paint('swingStone3', 256, 128, 0, (g, W, h) => { const w = 128; // left: the cracked front and back; right: the plain sides
  const c = relative(STONE), of = (x) => (a) => c(x, a), r = rng(21); g.fillStyle = c(STONE); g.fillRect(0, 0, W, h);
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, c('#d9d2d0', 0.7)); q.addColorStop(0.5, c(STONE, 0)); q.addColorStop(1, c('#6b6488', 0.55)); g.fillStyle = q; g.fillRect(0, 0, W, h);
  for (let i = 0; i < 18; i++) { g.save(); g.translate(r() * W, 14 + r() * 100); g.rotate(-0.5 + r() * 0.3); stroke(g, 0, 0, 30 + r() * 34, 5 + r() * 5, 2, of(i % 2 ? '#efe9e2' : '#6b6488'), 0.34); g.restore(); }
  g.strokeStyle = c('#5a5276', 0.8); g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(88, 8); g.lineTo(80, 34); g.lineTo(92, 52); g.lineTo(87, 66); g.stroke(); g.strokeStyle = c('#f4efe8', 0.7); g.lineWidth = 1.6; g.beginPath(); g.moveTo(91, 9); g.lineTo(83, 34); g.lineTo(95, 52); g.stroke();
  g.strokeStyle = c('#f4efe8', 0.75); g.lineWidth = 8; g.strokeRect(0, 0, w, h); g.strokeRect(w, 0, w, h);
});
// painted staves (4 of the 12, the top half) and the turned striking face (bottom left)
const FACE = [64, 192, 60];
const redTex = () => paint('swingRed3', 256, 256, 0, (g, w) => {
  const c = relative(RED), of = (x) => (a) => c(x, a), D = '#8d1236', L = '#ff7a5a', r = rng(5); g.fillStyle = c(RED); g.fillRect(0, 0, w, 256);
  for (let i = 0; i < 4; i++) clip(g, i * 64, 0, 64, 126, () => {
    g.fillStyle = c(i % 2 ? D : L, [0.1, 0.16, 0.16, 0.05][i]); g.fillRect(i * 64, 0, 64, 126);
    for (let k = 0; k < 5; k++) { g.save(); g.translate(i * 64 + 10 + r() * 44, 20 + r() * 90); g.rotate(Math.PI / 2); stroke(g, 0, 0, 50 + r() * 50, 4 + r() * 4, 2, of(k % 2 ? L : D), 0.3); g.restore(); }
    const q = g.createLinearGradient(i * 64, 0, i * 64 + 64, 0); for (const [t, h, a] of [[0, '#7a0f30', 0.95], [0.045, '#7a0f30', 0.9], [0.075, '#ff8a68', 0.8], [0.14, '#ff8a68', 0.4], [0.2, L, 0], [0.84, D, 0], [0.95, D, 0.5], [0.965, '#7a0f30', 0.9], [1, '#7a0f30', 0.95]]) q.addColorStop(t, c(h, a)); g.fillStyle = q; g.fillRect(i * 64, 0, 64, 126);
  });
  for (const [y, s] of [[14, 1], [50, -1], [76, 1], [112, -1]]) { const q = g.createLinearGradient(0, y, 0, y + s * 13); q.addColorStop(0, c('#6e0c2e', 0.7)); q.addColorStop(1, c(D, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y, y + s * 13), w, 13); } // shade beside the bands
  clip(g, 0, 128, 128, 128, () => {
    const [x, y, s] = FACE; g.fillStyle = c(RED); g.fillRect(0, 128, 128, 128);
    for (let i = 0; i < 9; i++) { g.strokeStyle = c(i % 2 ? L : D, 0.22); g.lineWidth = 3 + r() * 3; const a = r() * 7; g.beginPath(); g.arc(x, y, s * (0.2 + i * 0.085), a, a + 3 + r() * 2); g.stroke(); }
    const q = g.createRadialGradient(x, y, s * 0.72, x, y, s); q.addColorStop(0, c(D, 0)); q.addColorStop(0.55, c(D, 0.15)); q.addColorStop(1, c('#6e0c2e', 0.8)); g.fillStyle = q; g.fillRect(0, 128, 128, 128);
  });
});
let MAT; // white textures times GAIN in the vertices. Self light does not get that GAIN, so 1 here adds a third of the painted colour: shaded timber stays warm
function mats() {
  if (MAT) return MAT; const src = enamel(RED), red = src.clone(); red.onBeforeCompile = src.onBeforeCompile; red.customProgramCacheKey = src.customProgramCacheKey; red.map = redTex(); red.shininess = 34; red.specular.set(0x4a3a36); red.emissiveMap = red.map; red.emissiveIntensity = 0.7;
  return (MAT = { wood: M(WOOD, { tex: woodTex(), rim: 0.16, glow: 1.05 }), stone: M(STONE, { tex: stoneTex(), rim: 0.12, glow: 0.25 }), red, cream: M(CREAM, { rim: 0.1, glow: 0.34 }), iron: iron(), steel: steel(), brass: brass() });
}

// ---------- a sawn bar standing on y = 0. at: [[y, half x, half z, chamfer], ...]. Flat faces, narrow flat chamfers, chamfered ends.
// how = { row, seed, end } for wood, 'patch' for stone (one picture a face), nothing for metal (metres)
function bar(at, how = null, e = 0.03, ends = 3) { // ends: 1 bottom, 2 top; an end buried in another part is left open
  const P = [], U = [], wood = how && how !== 'patch', last = at[at.length - 1], y0 = at[0][0], y1 = last[0], px = (x, y) => [x / 256, 1 - y / 256];
  const quad = (p, u) => { for (const i of p.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) { P.push(...p[i]); U.push(...u[i]); } };
  const rings = at.map(([y, x, z, c], j) => { const Y = j === 0 && ends & 1 ? y + e : j === at.length - 1 && ends & 2 ? y - e : y; // 8 points, anticlockwise from above starting at the +Z face's left end
    return [[-x + c, Y, z], [x - c, Y, z], [x, Y, z - c], [x, Y, -z + c], [x - c, Y, -z], [-x + c, Y, -z], [-x, Y, -z + c], [-x, Y, z - c]]; });
  const off = wood ? how.seed * 0.37 : 0;
  for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < 8; k++) {
    const n = (k + 1) % 8, a = rings[j], b = rings[j + 1], flat = k % 2 === 0; let u;
    if (wood) { const [r0, r1] = flat ? ROW[k % 4 ? how.row2 || 'b' : how.row || 'a'] : ROW.edge, s = (y) => (y / 2 + off + k * 0.23) * 256, cut = (i) => (flat ? at[i][3] / at[i][k % 4 ? 2 : 1] / 2 : 0), i = cut(j), o = cut(j + 1); // the chamfer cuts into the grain, it does not squeeze it
      u = [px(s(a[k][1]), mix(r0, r1, i)), px(s(a[n][1]), mix(r1, r0, i)), px(s(b[n][1]), mix(r1, r0, o)), px(s(b[k][1]), mix(r0, r1, o))]; }
    else if (how) { const v = (y) => (y - y0) / (y1 - y0), s = !flat ? [0.005, 0.015] : k % 4 ? [0.5, 1] : [0, 0.5]; u = [[s[0], v(a[k][1])], [s[1], v(a[n][1])], [s[1], v(b[n][1])], [s[0], v(b[k][1])]]; }
    else u = [[a[k][1], 0], [a[n][1], 0.2], [b[n][1], 0.2], [b[k][1], 0]];
    quad([a[k], a[n], b[n], b[k]], u);
  }
  for (const top of [false, true]) {
    if (!(ends & (top ? 2 : 1))) continue;
    const [, x, z, c] = top ? last : at[0], y = top ? y1 : y0, r = rings[top ? rings.length - 1 : 0], i = Math.max(e, c), X = x - i, Z = z - i, q = [[-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]], f = (l) => (top ? l : [...l].reverse());
    const [ex, ey, es] = PATCH[(wood && how.end) || 'end'], ec = (v) => px(ex + es * (0.5 + v[0] / x / 2), ey + es * (0.5 + v[2] / z / 2)), em = (v) => (wood ? ec(v) : how ? [0.75 + v[0] / x / 4, 0.6 + v[2] / z * 0.36] : [v[0], v[2]]);
    quad(f(q), f(q).map(em));
    for (let k = 0; k < 4; k++) { const A = r[k * 2], B = r[k * 2 + 1], C = r[(k * 2 + 2) % 8], a = q[k], b = q[(k + 1) % 4], lit = (l) => l.map((v) => (wood ? px((v[0] + v[2]) * 128, 158) : how ? [0.75 + v[0] * 0.2, 0.99] : [v[0], v[2]]));
      const s = f([A, B, b, a]), t = f([B, C, b]); quad(s, lit(s)); quad(t, lit(t)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
const straight = (h, x, z, c = 0.025, n = 1) => Array.from({ length: n + 1 }, (_, i) => [h * i / n, x, z, c]);
// a stop chamfer, the carpenter's trim: square at both joints, cut wide between them. fx, fz = half sizes at height t (0 to 1)
const stopped = (h, fx, fz, from, to, wide = 0.075) => [0, from - 0.025, from + 0.02, to - 0.02, to + 0.025, 1].map((t, i) => [h * t, fx(t), fz(t), i === 2 || i === 3 ? wide : 0.022]);
// a turned part, round Y, from a side profile of [radius, y]. Round the axis it is smooth, across the profile every step stays crisp
function turned(prof, seg) {
  const P = [], N = [], U = [], at = (k, i, nr, ny) => { const a = (i % seg) / seg * TAU, s = Math.sin(a), c = Math.cos(a), [r, y] = prof[k]; P.push(s * r, y, c * r); N.push(s * nr, ny, c * nr); U.push(i / seg * 3, y); };
  for (let k = 0; k < prof.length - 1; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy), nr = dy / l, ny = -dr / l;
    for (let i = 0; i < seg; i++) { if (prof[k][0] > 0) { at(k, i, nr, ny); at(k, i + 1, nr, ny); at(k + 1, i + 1, nr, ny); } if (prof[k + 1][0] > 0) { at(k, i, nr, ny); at(k + 1, i + 1, nr, ny); at(k + 1, i, nr, ny); } } }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(U, 2)); return g;
}
const disc = (r, h, seg = 8) => turned([[r, 0], [r * 0.8, h], [0, h]], seg);
const mapUV = (g, fn) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, ...fn(p.getX(i), p.getY(i), p.getZ(i), i)); return g; };

// ---------- the mallet's barrel, axis along Y: 12 flat staves with a groove between them, fuller at the belly. Left open under the strap, narrowly enough that the nod never shows it
function barrel() {
  const N = 12, ys = [-0.6, -0.04, 0.04, 0.6], rad = (y) => 0.815 - 0.075 * (y / 0.76) ** 2, P = [], U = [], q = [[0, -0.014], [0.07, 0], [0.93, 0], [1, -0.014]];
  const pt = (i, k, y) => { const a = (i + q[k][0]) / N * TAU, r = rad(y) + q[k][1]; return [[Math.sin(a) * r, y, Math.cos(a) * r], [(i + q[k][0]) / 4, 1 - (3 + (y + 0.76) / 1.52 * 120) / 256]]; };
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) for (const j of [0, 2]) { const a = pt(i, k, ys[j]), b = pt(i, k + 1, ys[j]), c = pt(i, k + 1, ys[j + 1]), d = pt(i, k, ys[j + 1]); for (const v of [a, b, c, a, c, d]) { P.push(...v[0]); U.push(...v[1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal; // the staves' faces are gently rounded, the grooves stay sharp
  for (let i = 0; i < p.count; i++) if (Math.floor(i / 12) % 3 === 1) { const x = p.getX(i), z = p.getZ(i), l = Math.hypot(x, z); n.setXYZ(i, x / l, n.getY(i), z / l); }
  return g;
}
// the bang: a comic burst, long and short points by turns, cut from thick board
const burst = () => Array.from({ length: 16 }, (_, i) => { const a = Math.PI / 2 + 0.1 + i / 16 * TAU, q = i % 2 ? 0.315 : i % 4 ? 0.5 : 0.625; return [Math.cos(a) * q, Math.sin(a) * q]; });
// flat faces, and nothing kept that lies buried behind z = 0
function crisp(g) { const p = g.attributes.position, u = g.attributes.uv, P = [], U = []; for (let i = 0; i < p.count; i += 3) if (Math.max(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) > 0) for (let j = i; j < i + 3; j++) { P.push(p.getX(j), p.getY(j), p.getZ(j)); U.push(u.getX(j), u.getY(j)); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); o.computeVertexNormals(); return o; }

function build() {
  const m = new Model(), T = mats(), arm = m.node('arm', [0, PIVOT, 0]), head = m.node('head', [0, -LEN, 0], arm);
  const timber = (g, o, tone = '#ffffff') => m.add(g, T.wood, { shade: GAIN, tone, ...o });
  for (const s of [1, -1]) {
    // stone block, iron shoe, post (broad at the foot along the swing), tenon wedged through the beam
    m.add(bar([[0, 0.47, 0.62, 0.07], [0.36, 0.43, 0.57, 0.06]], 'patch', 0.045, 2), T.stone, { p: [s * POST, 0, 0], shade: GAIN });
    const h = 4.25, fz = (t) => mix(0.42, 0.24, Math.min(1, t * 1.15)), fx = (t) => mix(0.26, 0.225, t);
    timber(bar(stopped(h, fx, fz, 0.17, 0.72), { seed: s > 0 ? 1 : 4 }, 0.03, 0), { p: [s * POST, 0.32, 0], r: [0, 0, s * LEAN] }, '#f4dfd6');
    m.add(bar(straight(0.17, 0.285, 0.445, 0.03), null, 0.02, 2), T.iron, { p: [s * POST, 0.345, 0] });
    timber(bar(straight(0.2, 0.13, 0.17, 0.02), { seed: 2, end: 'tenon' }, 0.02, 2), { p: [s * (POST - 0.09), 5.01, 0] });
    // half the beam, from the journal out past the post
    timber(bar([[0, 0.29, 0.27, 0.035], [0.9, 0.283, 0.27, 0.035], [1.84, 0.275, 0.27, 0.035]], { seed: s > 0 ? 7 : 9, row: 'b', row2: 'a' }, 0.035, 2), { p: [s * 0.46, PIVOT, 0], r: [0, 0, -s * Math.PI / 2] }, '#fff4e6');
    // knee brace, pegged
    const d = 0.74, bl = d * Math.SQRT2 + 0.36; timber(bar(straight(bl, 0.12, 0.14, 0.03, 2), { seed: 3, row: 'b' }, 0.03, 0), { p: [s * (1.5 - d / 2) - s * bl / 2 * Math.SQRT1_2 * -1, 4.52 - d / 2 - bl / 2 * Math.SQRT1_2, 0], r: [0, 0, s * Math.PI / 4] }, '#f4dfd6');
    for (const z of [1, -1]) for (const [x, y, dz] of [[1.7, 3.82, 0.245], [0.8, 4.68, 0.265]]) timber(mapUV(disc(0.06, 0.045, 6), (a, b, c) => { const [px, py, ps] = PATCH.peg; return [(px + ps * (0.5 + a * 9)) / 256, 1 - (py + ps * (0.5 + c * 9)) / 256]; }), { p: [s * x, y, z * dz], r: [z * Math.PI / 2, 0, 0] });
    // iron cap on the beam's inner end, where the journal goes in
    m.add(bar(straight(0.17, 0.325, 0.31, 0.035), null, 0.022), T.iron, { p: [s * 0.44, PIVOT, 0], r: [0, 0, -s * Math.PI / 2] });
  }
  m.add(turned([[0.215, -0.46], [0.215, 0.46]], 14), T.iron, { p: [0, PIVOT, 0], r: SIDE });
  // the bearing: one flanged brass drum turning on the journal, with a socket for the rod let into it
  m.add(turned([[0.2, -0.27], [0.37, -0.27], [0.37, -0.17], [0.325, -0.15], [0.325, 0.15], [0.37, 0.17], [0.37, 0.27], [0.2, 0.27]], 14), T.brass, { in: arm, r: SIDE });
  m.add(bar([[0, 0.12, 0.12, 0.03], [0.42, 0.21, 0.2, 0.04]], null, 0.025, 1), T.brass, { in: arm, p: [0, -0.64, 0] });
  // the rod, a forged square bar that thickens downwards into the foot of the strap round the mallet
  m.add(bar([[0, 0.24, 0.14, 0.03], [0.4, 0.105, 0.105, 0.03], [1.95, 0.075, 0.075, 0.022]], null, 0.02, 0), T.steel, { in: arm, p: [0, -LEN + 0.76, 0] });
  // the strap stays with the rod; the mallet sits in it and can nod a little, so the strap's lips reach in under the staves
  m.add(turned([[0.745, -0.155], [0.86, -0.12], [0.86, 0.12], [0.745, 0.155]], 24), T.steel, { in: arm, p: [0, -LEN, 0], r: ALONG });
  m.add(barrel(), T.red, { in: head, r: ALONG, shade: GAIN });
  for (const s of [1, -1]) {
    const q = { in: head, r: [s * Math.PI / 2, 0, 0] };
    m.add(turned([[0.71, 0.575], [R, 0.6], [R, 0.79], [R - 0.055, 0.86], [0.755, 0.85]], 24), T.brass, q);
    m.add(mapUV(turned([[0.755, 0.85], [0.68, 0.866], [0, 0.885]], 24), (x, y, z) => [(FACE[0] + x / 0.76 * FACE[2]) / 256, 1 - (FACE[1] + z / 0.76 * FACE[2]) / 256]), T.red, { ...q, shade: GAIN });
    m.add(crisp(extrude(burst(), 0.08, { bevel: 0.022, bseg: 1, round: 0 })), T.cream, { in: head, p: [0, 0, s * (HALF - 0.04)], r: [0, s > 0 ? 0 : Math.PI, 0] });
  }
  return m.done({ ao: 0.4 });
}
export default {
  id: 'swing_hammer', label: 'Swing Hammer', family: 'Hazards', size: [4.2, 5.2, 1], build,
  // opts.angle (degrees), opts.period and opts.phase (seconds), like the old piece
  // The arm is the game's own sine, exactly. The mallet nods in its strap by up to NOD degrees, a moment behind: it tips on past the end of
  // each swing and settles as it falls. It turns about its own centre, the centre of the hit shape too, so its rim is never more than 8 cm from that shape
  animate(g, t, { angle = AMP, period = PERIOD, phase = 0 } = {}) {
    const w = (t + phase) / period * TAU, k = Math.PI / 180, arm = g.getObjectByName('arm'), head = g.getObjectByName('head');
    arm.rotation.x = angle * k * Math.sin(w); if (head) head.rotation.x = NOD * k * Math.min(1, angle / AMP) * Math.sin(w - 0.5);
  },
  variants: [{ label: 'Normal', opts: {} }],
  palette: [{ key: 'mallet', label: 'Mallet', design: RED, shades: [] }, { key: 'wood', label: 'Timber', design: WOOD, shades: [] }, { key: 'brass', label: 'Bands', design: '#ffc23a', shades: [] }, { key: 'stone', label: 'Stone feet', design: STONE, shades: [] }],
  hitbox: [...[-1, 1].flatMap((s) => [{ type: 'box', size: [0.9, 0.36, 1.18], pos: [s * POST, 0, 0], note: 'stone foot' }, { type: 'box', size: [0.56, 4.8, 0.62], pos: [s * (POST - 0.04), 0.36, 0], note: 'post' }]), { type: 'box', size: [4.6, 0.57, 0.54], pos: [0, PIVOT - 0.285, 0], note: 'beam. The two knee braces under it are walk-through' },
    { type: 'cylinder', size: [R, 2 * HALF], pos: [0, PIVOT - LEN, -HALF], rot: ALONG, hurts: true, node: 'arm', note: 'mallet head: knocks Pip away, moves with the arm (shown at rest)' }],
  blurb: 'A giant red mallet swings from a timber gallows and knocks you back. The gold bands, steel rod, gold hub, stone feet and white emblem of the old one are back.',
  notes: 'The mallet hangs from a brass bearing in the middle of a pegged timber gallows, and nods a little in its strap at the end of each swing. The timing, reach and lane width are the old ones. The posts, feet and beam are solid, and the mallet knocks Pip away.',
};
