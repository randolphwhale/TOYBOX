// Vendor Stall, third round: the established shop. Four timber posts carry two pairs of rafters, three rails lie across them and striped canvas is stretched over the rails, sagging
// a little between them. A counter of framed, painted boards shows what the game sells: mana tonic, heart, key and spell scrolls. Gear stands on the shelves. The Spark in its gold ring is the shop sign.
import { THREE, Model, V3, TAU, extrude, lathe, smooth, paint, tint, css, mix, heartPts, cyl, M } from '../worldkit.js';
import { plank, wood, woodTex, goldMetal, PINE } from './_scenery_craft.js';
const AWNING = { berry: 0xe02f42, sky: 0x2b86e6, sunny: 0xffbc1f }, CREAM = 0xfff3da, VELVET = 0x2c3a86, SPARK = 0xffe92e, ID = 'vendor_stall_';
const FRONT = 1.14, RIDGE = -0.1, BACK = -1.12, YF = 2.68, YR = 3.04, YB = 2.8, HALF = 1.58, N = 7, T = 0.022; // rails: z and top of the cloth on them; seven stripes
const hx = (c) => new THREE.Color(c).getHexString();

// ---- painted canvas: one coloured and one cream stripe. Lower quarter = hanging valance (scalloped edge at the bottom), the rest = roof from front rail to back rail.
const VAL = 0.27, RID = 0.7;
const canvasTex = (c, w) => paint(`${ID}canvas_${hx(c)}_${hx(w)}`, 256, 256, 0, (g, S) => {
  const Y = (v) => S * (1 - v);
  for (let i = 0; i < 2; i++) {
    const x0 = i * 128, b = i ? w : c, D = (a) => (i ? `rgba(168,126,186,${a * 0.85})` : css(tint(c, -0.2, 0.04, -0.045), a)), L = (a) => (i ? `rgba(255,255,250,${a})` : css(tint(c, 0.17, 0.12, 0.02), a));
    g.save(); g.beginPath(); g.rect(x0, 0, 128, S); g.clip(); g.fillStyle = css(b); g.fillRect(x0, 0, 128, S);
    const band = (v0, v1, stops) => { const q = g.createLinearGradient(0, Y(v0), 0, Y(v1)); for (const [t, k] of stops) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(x0, Y(v1), 128, Y(v0) - Y(v1)); };
    band(VAL, RID, [[0, L(0.55)], [0.12, L(0.1)], [0.3, D(0.02)], [0.6, D(0.26)], [0.84, D(0.1)], [0.95, L(0.35)], [1, L(0.6)]]); // hollow between the front rail and the ridge
    band(RID, 1, [[0, L(0.6)], [0.14, L(0.15)], [0.5, D(0.24)], [0.9, L(0.2)], [1, D(0.2)]]);
    band(0, VAL, [[0, D(0.34)], [0.15, D(0.34)], [0.16, L(0.4)], [0.24, L(0.1)], [0.6, D(0.05)], [0.9, D(0.3)], [1, D(0.42)]]); // valance: hem, belly, shade tucked under the rail
    // tension creases that run out from the rails
    for (const [x, v0, v1, sw, k] of [[34, VAL, 0.44, 12, 9], [76, RID, 0.5, -10, 10], [40, RID, 0.86, 9, 8]]) for (const [off, col] of [[0, D(0.1)], [k * 1.1, L(0.2)]]) { g.fillStyle = col; const a = Y(v0), z = Y(v1), m = (a + z) / 2; g.beginPath(); g.moveTo(x0 + x + off - k * 0.6, a); g.quadraticCurveTo(x0 + x + off + sw * 0.4, m, x0 + x + off + sw, z); g.quadraticCurveTo(x0 + x + off + sw * 0.4 + k, m, x0 + x + off + k * 0.6, a); g.fill(); }
    g.fillStyle = D(0.07); for (let y = 0; y < S; y += 4) for (let x = (y / 4 % 2) * 4; x < 128; x += 8) g.fillRect(x0 + x, y, 4, 4); // weave
    for (const [k, a] of [[13, 0.1], [6, 0.16]]) { g.fillStyle = D(a); g.fillRect(x0 + 128 - k, 0, k, S); g.fillStyle = L(a * 1.4); g.fillRect(x0, 0, k * 0.7, S); } // seam: one stripe is sewn over the next
    g.fillStyle = D(0.5); g.fillRect(x0 + 125.5, 0, 2.5, S); g.restore();
  }
});
// ---- small goods sheet 128 px: rolled paper with ribbon, spiral end, velvet, and the cloth cap of the jar
const goodsTex = (v, m) => paint(`${ID}goods_${hx(v)}_${hx(m)}`, 128, 128, 0, (g) => {
  let q = g.createLinearGradient(0, 0, 0, 64); for (const [t, c] of [[0, '#fff4d2'], [0.3, '#fffbe8'], [0.62, '#f2d79c'], [0.9, '#d9a86c'], [1, '#e8c68c']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, 64, 64); // roll: u along the paper, v round it
  g.fillStyle = 'rgba(178,112,60,0.55)'; g.fillRect(0, 40, 64, 2); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(0, 42, 64, 1.5);
  q = g.createLinearGradient(0, 0, 0, 64); for (const [t, c] of [[0, '#9a55e6'], [0.3, '#c084ff'], [0.7, '#7a35c4'], [1, '#6a2bb0']]) q.addColorStop(t, c); g.fillStyle = 'rgba(150,90,60,0.35)'; g.fillRect(24.5, 0, 17, 64); g.fillStyle = q; g.fillRect(26, 0, 13, 64);
  g.fillStyle = '#f6dfaa'; g.fillRect(64, 0, 64, 64); g.strokeStyle = '#b5793f'; g.lineWidth = 3.4; g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU * 2.6, r = 3 + i / 90 * 25; g.lineTo(96 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.stroke();
  g.fillStyle = css(v); g.fillRect(0, 64, 64, 64); q = g.createRadialGradient(32, 90, 4, 32, 96, 44); q.addColorStop(0, css(tint(v, 0.13, 0, -0.02), 0.9)); q.addColorStop(1, css(tint(v, -0.1, 0, 0.03), 0.8)); g.fillStyle = q; g.fillRect(0, 64, 64, 64); g.strokeStyle = css(tint(v, 0.2, 0.05, -0.02), 0.8); g.lineWidth = 2; g.strokeRect(4, 68, 56, 56);
  // jar cap, u round it, v from the hem up: gathered skirt, tie band, puffed top
  g.fillStyle = css(m); g.fillRect(64, 64, 64, 64); for (let i = 0; i < 8; i++) { const x = 64 + i * 8; g.fillStyle = css(tint(m, -0.16, 0.02, -0.03), 0.75); g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 3, 128); g.lineTo(x + 2, 84); g.fill();  }
  g.fillStyle = css(tint(m, 0.12, 0.1, 0.02), 0.8); g.fillRect(64, 125.5, 64, 2.5); g.fillStyle = css(tint(m, -0.22, 0, -0.03), 0.8); g.fillRect(64, 98, 64, 16); g.fillStyle = '#fff0c4'; g.fillRect(64, 101, 64, 9); g.fillStyle = 'rgba(190,120,60,0.55)'; g.fillRect(64, 107, 64, 3);
}, { repeat: false });
const cell = (g, u0, v0, u1, v1) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, mix(u0, u1, u.getX(i)), mix(v0, v1, u.getY(i))); return g; };

// ---- glazed goods sheet 256 px, four cells: plain white (heart, shield), blue tonic, green tonic, teal jar. u runs round the vessel with the seam at the back, v is its height.
// Flasks: deep liquid up to a bright line, pale glass above it, and one crisp window highlight on the shoulder.
const GLAZE = [['#0f45cc', '#2478ff', '#74c0ff', '#a9d6ff'], ['#08803f', '#1cb858', '#7be898', '#b4f0c4']];
const glazeTex = () => paint(`${ID}glaze`, 256, 256, 0, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  const shine = (x, y, w, h, k) => { g.fillStyle = k; g.beginPath(); g.moveTo(x, y + h); g.bezierCurveTo(x - w * 0.5, y + h * 0.5, x, y, x + w, y); g.bezierCurveTo(x + w * 0.62, y + h * 0.3, x + w * 0.55, y + h * 0.6, x + w * 0.62, y + h * 0.9); g.closePath(); g.fill(); };
  const at = (cx, cy, fn) => { g.save(); g.beginPath(); g.rect(cx, cy, 128, 128); g.clip(); g.translate(cx, cy); fn(); g.restore(); };
  GLAZE.forEach(([deep, mid, line, glass], i) => at(i ? 0 : 128, i ? 128 : 0, () => {
    const L = 128 * (1 - 0.53); let q = g.createLinearGradient(0, 128, 0, L); q.addColorStop(0, deep); q.addColorStop(0.45, mid); q.addColorStop(1, mid); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    q = g.createLinearGradient(0, 0, 0, L); q.addColorStop(0, line); q.addColorStop(0.2, glass); q.addColorStop(1, glass); g.fillStyle = q; g.fillRect(0, 0, 128, L); // glass; the lip is a little deeper
    g.fillStyle = deep; g.globalAlpha = 0.5; g.fillRect(0, L + 5, 128, 3); g.globalAlpha = 1; g.fillStyle = line; g.fillRect(0, L, 128, 5); g.fillStyle = '#fff'; g.fillRect(0, L - 2, 128, 2.5);
    q = g.createRadialGradient(76, 100, 2, 76, 100, 34); q.addColorStop(0, css(line, 0.75)); q.addColorStop(1, css(line, 0)); g.fillStyle = q; g.fillRect(0, L + 8, 128, 128); // light that gathers low on the far side
    shine(45, 74, 9, 27, '#fff'); g.beginPath(); g.ellipse(47, 108, 2.2, 3, 0, 0, 7); g.fill();
  }));
  at(128, 128, () => { const q = g.createLinearGradient(0, 0, 0, 128); for (const [t, c] of [[0, '#62ead0'], [0.3, '#2fd0b8'], [0.7, '#17a79c'], [1, '#0d7f86']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, 128, 128); shine(44, 46, 10, 36, '#f4fffb'); g.beginPath(); g.ellipse(46, 91, 2.6, 4, 0, 0, 7); g.fill(); });
}, { repeat: false });
const WHITE = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.25, 0.75); return g; };
// a turned vessel in cell (cu, cv) of the sheet, its seam turned to the back
const vessel = (profile, h, seg, cu, cv, cos = 0.5) => { const g = lathe(profile, { seg, fillet: 0, cos }), u = g.attributes.uv, P = g.attributes.position, top = Math.max(...Array.from({ length: u.count }, (_, i) => u.getX(i))); for (let i = 0; i < u.count; i++) u.setXY(i, cu + 0.004 + 0.492 * u.getX(i) / top, cv + 0.004 + 0.492 * Math.min(1, P.getY(i) / h)); return g.rotateY(Math.PI); };
// a full, puffed heart: rings that shrink towards the middle, so the crease runs clean from the notch to the tip
function heart(size, depth) {
  const n = 20, O = heartPts(size, n).map(([x, y]) => [x, y]), low = O.reduce((a, q, i) => (q[1] < O[a][1] ? i : a), 0), cy = -0.02 * size, q = []; O[low][1] -= size * 0.03;
  const S = [[0.86, -0.5], [1, -0.22], [1, 0.1], [0.9, 0.34], [0.62, 0.48], [0, 0.52]], at = (i, [k, z]) => [O[i % n][0] * k, cy + (O[i % n][1] - cy) * k, z * depth, 0.25, 0.75];
  for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < n; i++) { const r = [at(i, S[j]), at(i + 1, S[j]), at(i + 1, S[j + 1]), at(i, S[j + 1])]; q.push(S[j + 1][0] ? r : r.slice(0, 3)); }
  const g = poly(q); return smooth(g, 0.45);
}

// ---- cloth: a grid of points with a second skin T behind it and a closed edge all round. flip: which way is out.
function cloth(nx, ny, pt, inside = 0.7) {
  const P = [], UV = [], Q = [], pos = [], uv = [], nor = [], col = [], id = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [x, y, z, u, v] = pt(i, j); P.push(V3(x, y, z)); UV.push([u, v]); }
  const n = P.map(() => V3()); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], f = P[q[2]].clone().sub(P[q[0]]).cross(P[q[3]].clone().sub(P[q[1]])); for (const k of q) n[k].add(f); Q.push(q); }
  n.forEach((q) => q.normalize()); const B = P.map((p, i) => p.clone().addScaledVector(n[i], -T));
  const quad = (L) => { for (const k of [0, 1, 2, 0, 2, 3]) { const [p, t, m, s] = L[k]; pos.push(p.x, p.y, p.z); uv.push(...t); nor.push(m.x, m.y, m.z); col.push(s, s * (s < 0.8 ? 0.93 : 1), s); } };
  for (const q of Q) { quad(q.map((k) => [P[k], UV[k], n[k], 1])); quad([...q].reverse().map((k) => [B[k], UV[k], n[k].clone().negate(), inside])); }
  const loop = [...Array(nx).keys()].map((i) => id(i, 0)).concat([...Array(ny).keys()].map((j) => id(nx, j)), [...Array(nx).keys()].map((i) => id(nx - i, ny)), [...Array(ny).keys()].map((j) => id(0, ny - j)));
  loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], m = P[b].clone().sub(P[a]).cross(n[a]).normalize(); quad([[P[a], UV[a], m, 1.05], [B[a], UV[a], m, 1.05], [B[b], UV[b], m, 1.05], [P[b], UV[b], m, 1.05]]); });
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('uv', new F(uv, 2)); g.setAttribute('color', new F(col, 3)); return g;
}
const roofLine = (z) => (z > RIDGE ? mix(YR, YF, (z - RIDGE) / (FRONT - RIDGE)) : mix(YR, YB, (z - RIDGE) / (BACK - RIDGE)));
function roof() { // columns: side flap, 8 across, side flap; rows: front rail, 4 to the ridge, 3 to the back rail, back flap
  const rows = [[FRONT + 0.02, -0.05], ...[0.02, 0.27, 0.52, 0.77].map((t) => [mix(FRONT, RIDGE, t)]), [RIDGE], ...[0.33, 0.67, 1].map((t) => [mix(RIDGE, BACK, t)]), [BACK - 0.05, -0.17]];
  return cloth(10, rows.length - 1, (i, j) => {
    const flap = i === 0 || i === 10, x = flap ? Math.sign(i - 5) * (HALF + 0.025) : mix(-HALF, HALF, (i - 1) / 8), [z, fall = 0] = rows[j], drop = flap ? Math.max(-0.05, fall) : fall, zz = Math.max(BACK, Math.min(FRONT, z)), front = zz > RIDGE, s = front ? (FRONT - zz) / (FRONT - RIDGE) : (RIDGE - zz) / (RIDGE - BACK);
    const sag = (front ? 0.1 : 0.075) * Math.sin(Math.PI * s) * (1 - Math.min(1, Math.abs(x) / 1.4) ** 4), vv = front ? mix(VAL + 0.01, RID, s) : mix(RID, 0.985, s);
    return [x, roofLine(zz) + drop - sag - (flap ? 0.13 : 0), z, flap ? (i ? N / 2 - 0.06 : 0.06) : mix(0.004, N / 2 - 0.02, (i - 1) / 8), vv];
  });
}
const valance = () => cloth(N * 6, 1, (i, j) => { // seven tongues; each bellies forward a little and tucks in at the seam
  const k = (i % 6) / 6, round = Math.sqrt(Math.max(0, 1 - Math.abs(2 * k - 1) ** 2.4)), d = 0.17 + 0.135 * round, w = 1 - j;
  return [mix(-HALF - 0.02, HALF + 0.02, i / (N * 6)), -0.025 - w * d, 0.045 + w * (0.02 + 0.035 * round), i / 12, mix(0.015, VAL - 0.02, j)];
}, 0.66);

// ---- timber: `bar` is the craft plank with plain sawn ends, caps: which ends show (none for ends buried in another timber); `boards` is a run of upright boards, each a hair in front of or behind its neighbour
const CW = 56 / 256, U = (c, k) => c * CW + (1.5 + k * 53) / 256, E = (k) => (226 + k * 28) / 256;
function poly(quads) { const p = [], n = [], u = []; for (const q of quads) { const a = V3(...q[0].slice(0, 3)), b = V3(...q[1].slice(0, 3)), c = V3(...q[2].slice(0, 3)), m = b.sub(a).cross(c.sub(a)).normalize(); for (let i = 1; i < q.length - 1; i++) for (const k of [0, i, i + 1]) { p.push(q[k][0], q[k][1], q[k][2]); u.push(q[k][3], q[k][4]); n.push(m.x, m.y, m.z); } } const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('uv', new F(u, 2)); return g; }
function bar(len, w, t, { axis = 'y', seed = 1, b = 0.014, caps = [-1, 1] } = {}) {
  const c = seed % 4, off = (seed * 0.37) % 1, L = len / 2, W = w / 2, D = t / 2, s = [[W - b, D], [b - W, D], [-W, D - b], [-W, b - D], [b - W, -D], [W - b, -D], [W, b - D], [W, D - b]].reverse(), q = [];
  s.forEach((a, i) => { const d = s[(i + 1) % 8], side = Math.abs(a[0]) === W && a[0] === d[0], u = (k) => (side ? U(c, 0.5 + k[1] / t) : U(c, 0.5 + k[0] / w)); q.push([[a[0], -L, a[1], u(a), off], [a[0], L, a[1], u(a), off + len / 1.6], [d[0], L, d[1], u(d), off + len / 1.6], [d[0], -L, d[1], u(d), off]].reverse()); });
  for (const e of caps) { const o = s.map(([x, z]) => [x, e * L, z, E(0.5 + z / t), 0.03 + 0.44 * (0.5 + x / w)]); q.push(e > 0 ? o : o.reverse()); }
  const g = poly(q); if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return g;
}
function boards(n, W, y0, H, t, { seed = 0, wave = 0, cols = [0, 3, 2, 1] } = {}) { // seen from both sides, standing in a frame
  const q = [], w = W / n; for (let i = 0; i < n; i++) { const c = cols[(i + seed) % cols.length], a = -W / 2 + i * w, b = a + w, D = t / 2, o = (i % 2 ? 1 : -1) * 0.008, y1 = y0 + H - (wave ? [0, 1, 0.3, 0.8, 0.15, 0.9, 0.4][i % 7] * wave : 0), v0 = i * 0.31 + seed * 0.2, v1 = v0 + (y1 - y0) / 1.6, z1 = o + D, z0 = o - D;
    q.push([[a, y0, z1, U(c, 0), v0], [b, y0, z1, U(c, 1), v0], [b, y1, z1, U(c, 1), v1], [a, y1, z1, U(c, 0), v1]], [[b, y0, z0, U(c, 0), v0], [a, y0, z0, U(c, 1), v0], [a, y1, z0, U(c, 1), v1], [b, y1, z0, U(c, 0), v1]], [[a, y1, z1, E(0), 0.05], [b, y1, z1, E(0), 0.45], [b, y1, z0, E(1), 0.45], [a, y1, z0, E(1), 0.05]], [[b, y0, z1, E(0), 0.55], [b, y0, z0, E(1), 0.55], [b, y1, z0, E(1), 0.95], [b, y1, z1, E(0), 0.95]], [[a, y0, z0, E(0), 0.55], [a, y0, z1, E(1), 0.55], [a, y1, z1, E(1), 0.95], [a, y1, z0, E(0), 0.95]]); }
  return poly(q);
}
// the approved crate's recipe: a warm glow keeps the shaded side red-brown instead of olive, and no sky rim
const timberMat = (c, o = {}) => M(0xffffff, { tex: woodTex(c, o), emissive: 0xffa060, glow: 0.12, rim: 0 });
const between = (a, b) => [[0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2], Math.hypot(a[0] - b[0], a[1] - b[1]), Math.atan2(a[0] - b[0], b[1] - a[1])]; // [y, z] to [y, z]: middle, length, pitch for a bar with axis z

export default {
  id: 'vendor_stall', label: 'Vendor Stall', family: 'Signs and shops', size: [3.22, 3.75, 2.45],
  blurb: 'A market stall under a striped canvas awning, with potions, spell scrolls, a heart and a key laid out on the counter. All its timber is now solid sawn wood in the warm colour of the Wooden Crate, the potions are filled glass, and the heart and the key lie apart in a framed velvet tray.',
  build({ color = 'berry', canvas = CREAM, timber = PINE, velvet = VELVET } = {}) {
    const m = new Model(), main = AWNING[color] ?? color, W = timberMat(timber), base = new THREE.Color(timber), rel = (c) => { const a = new THREE.Color(c); return new THREE.Color(a.r / base.r, a.g / base.g, a.b / base.b); };
    const oak = rel(tint(timber, -0.155, 0.08, -0.018)), pine = rel(tint(timber, 0.03, 0.12, -0.012));
    const PW = wood(tint(main, -0.065, 0, -0.004), { grain: 0.6 }), CL = M(0xffffff, { tex: canvasTex(main, canvas), glow: 0.1, rim: 0.12 }), GD = goldMetal(), GL = M(0xffffff, { kind: 'gloss', tex: glazeTex(), reflect: 0.08, rim: 0.2 }), PA = M(0xffffff, { tex: goodsTex(velvet, main), glow: 0.2, rim: 0.12 });
    const w = (g, p, tone, r, o) => m.add(g, W, { p, tone, r, ...o });
    // frame: posts, rafters lying on them, three rails across the rafters, a knee under the overhang
    for (const s of [-1, 1]) {
      w(bar(2.62, 0.16, 0.16, { seed: 3 + s, b: 0.022, caps: [-1] }), [s * 1.46, 1.31, 0.8], oak); w(bar(2.68, 0.16, 0.16, { seed: 8 + s, b: 0.022, caps: [-1] }), [s * 1.46, 1.34, -1.0], oak);
      for (const [a, b, e] of [[[YF - 0.155, FRONT - 0.01], [YR - 0.165, RIDGE - 0.03], 1], [[YR - 0.165, RIDGE + 0.03], [YB - 0.165, BACK], 2]]) { const [p, l, r] = between([a[0], a[1]], [b[0], b[1]]); w(bar(l, 0.1, 0.12, { axis: 'z', seed: e }), [s * 1.46, p[1], p[2]], oak, [r, 0, 0]); }
      const [p, l, r] = between([2.52, 1.06], [2.2, 0.84]); w(bar(l, 0.08, 0.08, { axis: 'z', seed: 5, caps: [] }), [s * 1.46, p[1], p[2]], oak, [r, 0, 0]);
    }
    for (const [y, z, k] of [[YF, FRONT - 0.03, 1], [YR, RIDGE, 2], [YB, BACK + 0.04, 3]]) w(bar(3.14, 0.085, 0.085, { axis: 'x', seed: k, b: 0.022 }), [0, y - T - 0.05, z], oak);
    // counter: painted boards in an oak frame, a top of three planks
    m.add(boards(7, 2.78, 0.1, 0.85, 0.05, { cols: [0, 1, 3] }), PW, { p: [0, 0, 0.82] });
    w(plank(3.14, 0.19, 0.08, { axis: 'x', seed: 4 }), [0, 0.99, 0.915], oak); w(bar(3.14, 0.17, 0.08, { axis: 'x', seed: 5 }), [0, 0.085, 0.915], oak);
    for (let i = 0; i < 3; i++) w(bar(i < 2 ? 2.96 : 2.77, 0.225, 0.06, { axis: 'x', seed: [4, 6, 1][i] }).rotateX(-Math.PI / 2), [0, 1.05, 0.29 + i * 0.232], pine);
    for (const s of [-1, 1]) w(boards(2, 0.54, 0, 1.02, 0.05, { seed: 2 }), [s * 1.4, 0, 0.46], pine, [0, Math.PI / 2, 0]);
    w(bar(2.74, 0.5, 0.045, { axis: 'x', seed: 6 }).rotateX(-Math.PI / 2), [0, 0.5, 0.5], oak);
    // back wall: upright boards, two rails and a brace behind them, one short shelf either side of the shopkeeper
    w(boards(7, 2.78, 0, 2.34, 0.05, { seed: 3, wave: 0.05 }), [0, 0, -0.99], rel(tint(timber, -0.005, 0.14, -0.012)));
    for (const [y, k] of [[0.34, 11], [2.02, 12]]) w(bar(2.78, 0.16, 0.055, { axis: 'x', seed: k, caps: [] }), [0, y, -1.055], oak);
    { const a = Math.atan2(1.5, 2.3); w(bar(3.0, 0.15, 0.04, { axis: 'x', seed: 3, caps: [] }), [0, 1.18, -1.045], oak, [0, 0, a]); }
    for (const s of [-1, 1]) { w(bar(0.86, 0.3, 0.05, { axis: 'x', seed: 50 + (s > 0) }).rotateX(-Math.PI / 2), [s * 0.95, 1.0, -0.81], oak); w(bar(0.32, 0.07, 0.07, { seed: 5 }), [s * 0.95, 0.85, -0.85], oak, [0.785, 0, 0]); }
    // canvas
    const top = m.node('awning', [0, YF, 0]), val = m.node('valance', [0, YF, FRONT], m.root);
    m.add(roof().translate(0, -YF, 0), CL, { in: top }); m.add(valance(), CL, { in: val });
    // sign: gold ring on a short stem from the ridge, the Spark turns on a pin inside it
    const ey = 3.385; m.add(lathe([[0.275, -0.042], [0.34, -0.056], [0.366, -0.028], [0.366, 0.028], [0.34, 0.056], [0.275, 0.042], [0.275, -0.042]], { seg: 20, fillet: 0, cos: 0.8 }).rotateX(Math.PI / 2), GD, { p: [0, ey, RIDGE] });
    m.add(lathe([[0.13, 0], [0.13, 0.04], [0.085, 0.075], [0, 0.09]], { seg: 10, fillet: 0 }), GD, { p: [0, YR - 0.02, RIDGE] });
    const em = m.node('emblem', [0, ey, RIDGE]), gem = new THREE.OctahedronGeometry(1, 0).scale(0.21, 0.28, 0.21); { const c = [], q = [0xffffff, 0xffd257, 0xfff3b0, 0xffe07a, 0xffc54a, 0xffaa30, 0xffd868, 0xffb63a]; for (let i = 0; i < 24; i++) { const k = new THREE.Color(q[(i / 3) | 0]); c.push(k.r, k.g, k.b); } gem.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
    m.add(gem, M(SPARK, { kind: 'gloss', glow: 0.5, reflect: 0.05 }), { in: em, ao: false });
    // wares on the counter
    const cy = 1.08, flask = (h, r, seg, cu, cv) => vessel([[r * 0.74, 0], [r * 0.98, h * 0.14], [r, h * 0.28], [r * 0.86, h * 0.43], [r * 0.52, h * 0.56], [r * 0.34, h * 0.65], [r * 0.34, h * 0.85], [r * 0.54, h * 0.86], [r * 0.54, h * 0.94], [0, h * 0.94]], h, seg, cu, cv);
    m.add(flask(0.52, 0.2, 16, 0.5, 0.5), GL, { p: [-1.13, cy, 0.5] }); w(cyl(0.05, 0.045, 0.1, { seg: 8, bevel: 0 }), [-1.13, cy + 0.47, 0.5], oak);
    m.add(flask(0.36, 0.14, 13, 0, 0), GL, { p: [-0.86, cy, 0.68] }); w(cyl(0.04, 0.035, 0.08, { seg: 7, bevel: 0 }), [-0.86, cy + 0.32, 0.68], oak);
    const tray = [0.83, cy + 0.14, 0.56], tilt = -0.92; w(bar(1.0, 0.42, 0.04, { axis: 'x', seed: 70 }), tray, oak, [tilt, 0, 0]);
    const on = (g, mat, x, y, z, o = {}) => m.add(g.translate(x, y, z).rotateX(tilt), mat, { p: tray, ...o });
    w(bar(0.86, 0.18, 0.08, { axis: 'x', seed: 7 }), [0.83, cy + 0.085, 0.45], oak); on(cell(new THREE.PlaneGeometry(0.94, 0.36), 0.01, 0.01, 0.49, 0.49), PA, 0, 0, 0.035, { shadow: true });
    for (const s of [-1, 1]) { on(bar(1.0, 0.045, 0.085, { axis: 'x', seed: 2 }), W, 0, s * 0.2, 0.045, { tone: oak }); on(bar(0.36, 0.045, 0.075, { seed: 2, caps: [] }), W, s * 0.478, 0, 0.045, { tone: oak }); } // four lips hold the velvet
    on(heart(0.325, 0.15), GL, -0.27, 0.005, 0.105, { tone: 0xff1a40 });
    const key = extrude([[0.06, -0.03], [0.09, -0.03], [0.09, -0.05], [0.125, -0.05], [0.125, -0.03], [0.22, -0.03], [0.22, -0.12], [0.275, -0.12], [0.275, -0.03], [0.305, -0.03], [0.305, -0.12], [0.36, -0.12], [0.36, 0.03], [0.125, 0.03], [0.125, 0.05], [0.09, 0.05], [0.09, 0.03], [0.06, 0.03]], 0.06, { bevel: 0.012, round: 0, bseg: 1 });
    on(key, GD, 0.075, 0.02, 0.075); on(smooth(lathe([[0.06, -0.034], [0.118, -0.034], [0.132, -0.02], [0.132, 0.02], [0.118, 0.034], [0.07, 0.034], [0.06, 0.024], [0.06, -0.034]], { seg: 16, fillet: 0 }).toNonIndexed(), 0.8).rotateX(Math.PI / 2), GD, 0.055, 0.02, 0.08);
    // spell scrolls: three rolls tied with a ribbon
    const roll = () => { const n = 10, q = [], r = 0.095, L = 0.2; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, A = [Math.cos(a) * r, Math.sin(a) * r], B = [Math.cos(b) * r, Math.sin(b) * r]; q.push([[-L, A[0], A[1], 0.01, 0.51 + i / n * 0.48], [L, A[0], A[1], 0.49, 0.51 + i / n * 0.48], [L, B[0], B[1], 0.49, 0.51 + (i + 1) / n * 0.48], [-L, B[0], B[1], 0.01, 0.51 + (i + 1) / n * 0.48]].reverse()); } for (const e of [-1, 1]) { const o = Array.from({ length: n }, (_, i) => { const a = i / n * TAU * e; return [e * L, Math.cos(a) * r, Math.sin(a) * r, 0.75 + Math.cos(a) * 0.235, 0.75 + Math.sin(a) * 0.235]; }); q.push(o); } return poly(q); };
    for (const [x, y, z, a] of [[-0.5, 0.095, 0.7, -0.3], [-0.52, 0.095, 0.49, -0.3], [-0.5, 0.262, 0.595, -0.22]]) m.add(roll(), PA, { p: [x, cy + y, z], r: [0, a, 0] });
    // gear on the shelves: a round shield with a sword behind it, a small crate and a lidded jar
    const sy = 1.03, SH = (k) => [[0, -0.3], [0.17, -0.16], [0.24, 0.04], [0.24, 0.22], [0, 0.28], [-0.24, 0.22], [-0.24, 0.04], [-0.17, -0.16]].map(([x, y]) => [x * k, y * k]), sh = (g, mat, o = {}) => m.add(g, mat, { p: [0.93, sy + 0.29, -0.79], r: [-0.17, 0, 0], ...o });
    sh(extrude(SH(1), 0.06, { bevel: 0.014, round: 0, bseg: 1 }), GD); sh(WHITE(extrude(SH(0.8), 0.05, { bevel: 0.012, round: 0, bseg: 1 }).translate(0, 0, 0.022)), GL, { tone: tint(velvet, 0.08, 0.1) });
    sh(WHITE(extrude([[-0.06, -0.19], [0.06, -0.19], [0.06, 0.2], [-0.06, 0.2]], 0.04, { bevel: 0, round: 0 }).translate(0, 0, 0.043)), GL, { tone: canvas }); sh(lathe([[0.085, 0.055], [0.07, 0.09], [0, 0.11]], { seg: 8, fillet: 0 }).rotateX(Math.PI / 2).translate(0, 0.03, 0), GD);
    const box = (g, tone = oak) => m.add(g, W, { p: [-0.78, sy, -0.79], r: [0, 0.12, 0], tone }); // a small brother of the Wooden Crate: slats, frame, one diagonal, a lid
    box(boards(3, 0.34, 0, 0.3, 0.26, { seed: 1 }), new THREE.Color().setRGB(1.5, 1.38, 1.22)); box(bar(0.41, 0.33, 0.045, { axis: 'x', seed: 7 }).rotateX(-Math.PI / 2).translate(0, 0.315, 0.01)); box(bar(0.39, 0.06, 0.04, { axis: 'x', seed: 5 }).translate(0, 0.031, 0.142));
    for (const e of [-1, 1]) box(bar(0.24, 0.06, 0.04, { seed: 3, caps: [] }).translate(e * 0.165, 0.178, 0.142)); box(bar(0.36, 0.06, 0.03, { axis: 'x', seed: 6, caps: [] }).rotateZ(0.7).translate(0, 0.177, 0.137));
    m.add(vessel([[0.1, 0], [0.142, 0.05], [0.155, 0.13], [0.145, 0.2], [0.11, 0.25], [0.11, 0.29]], 0.28, 12, 0.5, 0), GL, { p: [-1.16, sy, -0.78] });
    { const J = [[0.152, 0.232, 0], [0.118, 0.268, 0.24], [0.118, 0.298, 0.45], [0.14, 0.325, 0.6], [0.1, 0.368, 0.8], [0, 0.385, 1]], g = lathe(J.map(([x, y]) => [x, y]), { seg: 12, fillet: 0, cos: 0.2 }), u = g.attributes.uv, k = u.count / J.length; for (let i = 0; i < u.count; i++) u.setXY(i, 0.505 + 0.49 * (i % k) / (k - 1), 0.005 + 0.46 * J[(i / k) | 0][2]); m.add(g, PA, { p: [-1.16, sy, -0.78] }); } // cloth cap, gathered and tied
    return m.done({ ao: 0.5 });
  },
  animate(g, t) {
    const a = t * TAU / 4; g.getObjectByName('awning').scale.y = 1 + 0.02 * (1 + Math.sin(a)); // the cloth lifts off its rails and settles
    g.getObjectByName('valance').rotation.x = -0.05 - 0.07 * Math.sin(a - 0.7); g.getObjectByName('emblem').rotation.y = t * TAU / 4;
  },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Sunny', opts: { color: 'sunny' } }],
  palette: [{ key: 'color', label: 'Awning and boards', design: '#e02f42' }, { key: 'canvas', label: 'Light stripe', design: '#fff3da' }, { key: 'timber', label: 'Wood', design: '#dea75f' }, { key: 'velvet', label: 'Display cloth', design: '#2c3a86' }],
  hitbox: [
    { type: 'box', size: [3.1, 1.09, 0.78], pos: [0, 0, 0.565], note: 'solid counter, can be stood on' },
    { type: 'box', size: [3.08, 2.34, 0.16], pos: [0, 0, -1.0], note: 'solid back wall' },
    { type: 'box', size: [3.2, 0.1, 1.29], pos: [0, 2.73, 0.5], rot: [0.283, 0, 0], bouncy: true, note: 'front slope of the awning: bounce on it' },
    { type: 'box', size: [3.2, 0.1, 1.05], pos: [0, 2.79, -0.59], rot: [-0.231, 0, 0], bouncy: true, note: 'back slope of the awning: bounce on it' },
    { type: 'box', size: [0.16, 1.5, 0.16], pos: [-1.46, 1.09, 0.8], note: 'left front post' },
    { type: 'box', size: [0.16, 1.5, 0.16], pos: [1.46, 1.09, 0.8], note: 'right front post' },
  ],
  notes: 'Striped canvas hangs over three timber rails and sags a little between them, and the gold ring with the turning Spark stands on the ridge as the shop sign. The counter shows the four things the shop sells: a mana tonic, spell scrolls, a heart and a key, with a clear gap in the middle for the shopkeeper; a shield, a crate and a jar stand on the shelves. The awning is bouncy, the counter, the back wall and the front posts are solid, and the ring, the hanging edge and the wares are walk-through.',
};
