import { Model, M, THREE, TAU, clamp, mix, sstep, smooth, picture, css, tint } from '../worldkit.js';
// Round 3. A festival mortar: a fat blue barrel that slides in a gold sleeve. The sleeve carries a steel axle, the axle lies in the
// heads of two red cheeks under gold caps, and the cheeks are bolted to a gold ring that turns on a dark steel foot. The foot is
// hollow, so the breech has a well to swing down into when the cannon aims high.
// Barrel space: +Y is the bore, -Z is the side that faces the sky. Pitch 45 means barrel.rotation.x = 45 degrees; the shot leaves towards +Z.
const PIVOT_Y = 1.45, RING_TOP = 0.56, DEG = Math.PI / 180, SLIDE = 0.2;
const LAMPS = [[0.62, 0.84], [0.62, -0.84], [-0.62, -0.84], [-0.62, 0.84]]; // x, z, in running order
const LOOK = { body: 0x2f7de8, carriage: 0xe8322f, trim: 0xffc02e, foot: 0x56617c }, COLORS = { blue: LOOK, red: { ...LOOK, body: 0xe8322f, carriage: 0x2f7de8 } };
const lookOf = (o = {}) => ({ ...(COLORS[o.color] || LOOK), ...(o.palette || {}) });
const pitchOf = (o = {}) => clamp(o.pitch ?? 45, 5, 85) * DEG;

// ------------------------------------------------------------------ one painted sheet for the whole cannon (512 x 512)
// Regions: x, y, w, h in pixels from the top left. Strips run once round a turned part, u = 0.5 being the side that faces the sky.
const S = 512, REG = { barrel: [0, 0, 512, 176], goldB: [0, 180, 512, 52], goldR: [0, 236, 512, 40], steel: [0, 280, 512, 60], bore: [0, 344, 512, 20], cheek: [4, 368, 140, 140], edge: [150, 368, 20, 140], disc: [176, 368, 100, 100], flat: [284, 372, 60, 60], well: [352, 372, 150, 40], strap: [352, 420, 150, 40], plain: [284, 440, 60, 60] };
const dk = (c, l, s = 0.02) => { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(c).getHSL(h, THREE.SRGBColorSpace); const warm = h.h < 0.2 || h.h > 0.9; return new THREE.Color().setHSL((h.h + (warm ? -0.24 : 0.12) * l + 1) % 1, clamp(h.s + s), clamp(h.l - l), THREE.SRGBColorSpace).getHex(); }; // darker, leaning to red (warm) or violet (cool)
const warm = (c) => { const h = new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace).h; return h < 0.2 || h > 0.9; };
const lt = (c, l) => tint(c, l, 0.02, 0);
function grad(g, x0, y0, x1, y1, stops) { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c, a] of stops) q.addColorStop(t, css(c, a ?? 1)); return q; }
function sheet(L) {
  const key = 'cannon3:' + Object.values(L).map((c) => new THREE.Color(c).getHexString()).join();
  const paintAll = (g, own) => { // own = true paints the picture of the self light instead: warm wherever the plain sky light would turn gold and cream grey
    const box = (r, f, pad = 2) => { g.fillStyle = f; g.fillRect(r[0] - pad, r[1] - pad, r[2] + pad * 2, r[3] + pad * 2); };
    // barrel: bottom of the strip = breech, top = neck. Plain enamel, no marks: one broad sheen along the sky side with a firm edge, a weaker one
    // on the belly (that side faces the camera when the cannon aims high), and a deeper, cooler blue where the barrel meets each gold band.
    { const [x, y, w, h] = REG.barrel, c = L.body, deep = dk(c, 0.2, 0.04), sheen = (a) => { const s = warm(c) ? tint(c, 0.12, 0.12, 0.006) : tint(c, 0.17, 0.12, -0.012); g.fillStyle = grad(g, x, 0, x + w, 0, [[0, s, 0.1 * a], [0.07, s, 0], [0.34, s, 0], [0.41, s, 0.3 * a], [0.435, s, 0.9 * a], [0.5, s, a], [0.555, s, 0.75 * a], [0.575, s, 0.25 * a], [0.66, s, 0], [0.85, s, 0], [0.9, s, 0.42 * a], [0.95, s, 0.42 * a], [1, s, 0.1 * a]]); g.fillRect(x - 2, y - 2, w + 4, h + 4); };
      box(REG.barrel, grad(g, x, 0, x + w, 0, [[0, dk(c, 0.05)], [0.14, dk(c, 0.085)], [0.22, dk(c, 0.05)], [0.3, lt(c, 0.03)], [0.38, lt(c, 0.05)], [0.62, lt(c, 0.05)], [0.7, lt(c, 0.03)], [0.78, dk(c, 0.05)], [0.86, dk(c, 0.085)], [1, dk(c, 0.05)]]));
      if (own) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 0, S, y + h + 2); } sheen(own ? 0.75 : 0.9);
      // feet, in pixels down the strip: under the muzzle, both sides of the collar, both sides of the sleeve, round the breech button
      for (const [at, to, a] of [[0, 20, 0.75], [70, 50, 0.7], [79, 94, 0.7], [105, 92, 0.6], [121, 137, 0.6], [176, 150, 0.7]]) { g.fillStyle = grad(g, 0, y + at, 0, y + to, [[0, deep, a], [0.35, deep, a * 0.45], [1, deep, 0]]); g.fillRect(x - 2, y + Math.min(at, to) - (at ? 0 : 2), w + 4, Math.abs(to - at) + (at && at < 176 ? 0 : 2)); } }
    // gold on the barrel: one soft sheen towards the sky, amber underneath
    const T = L.trim, Tl = tint(T, 0.1), edge = tint(T, 0.24), T1 = dk(T, 0.05), T2 = dk(T, 0.09), gold = (r, stops, groove) => { const [x, y, w, h] = r; box(r, grad(g, x, 0, x + w, 0, stops)); g.fillStyle = grad(g, 0, y, 0, y + h, [[0, edge, 0.85], [0.1, edge, 0.3], [0.2, edge, 0], [0.75, dk(L.trim, 0.2), 0], [1, dk(L.trim, 0.2), 0.6]]); g.fillRect(x, y - 2, w, h + 4); if (groove) { const q = 0.81; g.fillStyle = css(dk(T, 0.2), 0.6); g.fillRect(x, y + h * q, w, 2.5); g.fillStyle = css(edge, 0.5); g.fillRect(x, y + h * q + 2.5, w, 2); } };
    gold(REG.goldB, [[0, T2], [0.14, T1], [0.3, T], [0.46, Tl], [0.62, T], [0.86, T1], [1, T2]], true);
    { const st = []; for (let i = 0; i < 3; i++) for (const [t, c] of [[0, T1], [0.25, T], [0.46, Tl], [0.68, T], [0.99, T1]]) st.push([(i + t) / 3, c]); st.push([1, T1]); gold(REG.goldR, st); }
    // steel foot: eight plates, each with a lit top edge, a shadow gap and one bolt
    { const [x, y, w, h] = REG.steel, c = L.foot, n = 2, p = w / n; box(REG.steel, css(dk(c, 0.2)));
      for (let i = 0; i < n; i++) { const a = x + i * p, bolt = (r, f, o = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(a + p / 2 - o * 1.2, y + h * 0.5 - o, r * 1.2, r, 0, 0, 7); g.fill(); }; g.fillStyle = grad(g, 0, y, 0, y + h, [[0, lt(c, 0.22)], [0.1, lt(c, 0.1)], [0.5, lt(c, 0.02)], [1, dk(c, 0.1)]]); g.fillRect(a + 4, y, p - 8, h - 3); g.fillStyle = css(0xffffff, 0.2); g.fillRect(a + 4, y, 5, h - 3); g.fillStyle = css(dk(c, 0.2), 0.45); g.fillRect(a + p - 10, y, 6, h - 3);
        bolt(12, css(dk(c, 0.2), 0.7), -2); bolt(11, css(lt(c, 0.12))); bolt(6, css(lt(c, 0.3)), 2); } }
    { const [x, y, w, h] = REG.bore; box(REG.bore, grad(g, 0, y, 0, y + h, [[0, 0x5a3440], [0.1, 0x35233f], [0.28, 0x1c142c], [0.5, 0x0d0a18], [0.75, 0x07060e], [1, 0x07060e]])); }
    // cheek, seen from the side: plate with a lit border and a sunk panel. u runs back to front, v from the ring to the head.
    { const [x, y, w, h] = REG.cheek, c = L.carriage, P = (z, q) => [x + (z + 0.65) / 1.3 * w, y + h - q / 1.3 * h]; box(REG.cheek, grad(g, 0, y, 0, y + h, [[0, lt(c, 0.08)], [0.5, lt(c, 0.03)], [1, dk(c, 0.07)]]));
      const panel = (d, f) => { g.fillStyle = f; g.beginPath(); for (const [z, q] of [[-0.34, 0.2], [0.42, 0.2], [0.26, 0.5], [-0.3, 0.5]]) { const [X, Y] = P(z, q); g.lineTo(X, Y + d); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = f; g.stroke(); g.fill(); };
      panel(2, css(lt(c, 0.16))); panel(-1, css(dk(c, 0.2))); panel(1, css(dk(c, 0.085))); }
    { const [x, y, w, h] = REG.edge, c = L.carriage; box(REG.edge, grad(g, 0, y, 0, y + h, [[0, lt(c, 0.12)], [0.5, lt(c, 0.05)], [1, dk(c, 0.07)]])); }
    // axle end: steel face inside a gold bearing
    { const [x, y, w] = REG.disc, X = x + w / 2, Y = y + w / 2, arc = (r, f, dy = 0) => { g.fillStyle = f; g.beginPath(); g.arc(X, Y + dy, r, 0, 7); g.fill(); }; box(REG.disc, css(T)); arc(50, grad(g, x, y, x + w, y + w, [[0, Tl], [0.4, T], [1, T2]])); }
    { const [x, y, w, h] = REG.flat; box(REG.flat, css(0x8791ad)); for (const [k, a, b, d] of [[29, 0xd3ddee, 0xb4bfd6, 0x7f89a8], [16, 0x8f99b6, 0xaab5cd, 0xd6e0f0], [13, 0xf6faff, 0xcfd9ea, 0x9da8c4]]) { g.fillStyle = grad(g, x + w / 2 - k, y + h / 2 - k, x + w / 2 + k, y + h / 2 + k, [[0, a], [0.5, b], [1, d]]); g.beginPath(); g.arc(x + w / 2, y + h / 2, k, 0, 7); g.fill(); } }
    { const [x, y, w, h] = REG.well; box(REG.well, grad(g, 0, y, 0, y + h, [[0, dk(L.foot, 0.02)], [0.5, dk(L.foot, 0.14)], [1, dk(L.foot, 0.2)]])); }
    { const [x, y, w, h] = REG.strap; box(REG.strap, grad(g, x, 0, x + w, 0, [[0, T1], [0.3, T], [0.42, Tl], [0.55, Tl], [0.66, T], [1, T1]])); g.fillStyle = grad(g, 0, y, 0, y + h, [[0, 0xffffff, 0.5], [0.14, 0xffffff, 0], [0.86, T2, 0], [1, T2, 0.6]]); g.fillRect(x, y, w, h); }
    box(REG.plain, css(T1));
    if (own) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, REG.goldB[1], S, S); const h = { h: 0, s: 0, l: 0 }; new THREE.Color(T).getHSL(h, THREE.SRGBColorSpace); const ember = new THREE.Color().setHSL(h.h < 0.2 ? h.h - 0.022 : h.h, h.s, h.l * 0.92, THREE.SRGBColorSpace); for (const k of ['goldB', 'goldR', 'disc', 'strap']) box(REG[k], css(ember)); box(REG.bore, '#000'); }
  };
  return [picture(key, S, S, (g) => paintAll(g, false)), picture(key + ':own', S, S, (g) => paintAll(g, true)), picture('cannon3:shine', 64, 64, (g) => { // how much each region mirrors the sky: gold and steel a lot, enamel a little, the bore not at all
    g.fillStyle = '#484848'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#707070'; g.fillRect(0, 0, 64, 22.2); const f = (k, v) => { const r = REG[k].map((q) => q / 8); g.fillStyle = v; g.fillRect(r[0] - 0.25, r[1] - 0.25, r[2] + 0.5, r[3] + 0.5); };
    for (const k of ['goldB', 'goldR', 'disc', 'strap', 'flat']) f(k, '#ffffff'); f('steel', '#909090'); f('bore', '#000000'); f('well', '#101010'); f('plain', '#606060'); })];
}
const PM = new Map();
function paintMat(L) { // one material for every painted part, so each moving node is a single draw call
  const [tex, own, spec] = sheet(L), k = tex ? tex.uuid : ''; if (PM.has(k)) return PM.get(k);
  const m = M(0xffffff, { kind: 'gloss', tex, reflect: 0.42, glow: 0.45, rim: 0.16 }); m.combine = THREE.MultiplyOperation; m.specular.set(0x5a5a5a); m.specularMap = spec; m.emissiveMap = own;
  m.polygonOffset = true; m.polygonOffsetFactor = 1; // pushes edge-on faces back: without it slivers of the hidden neck show through the muzzle face as dark dots
  PM.set(k, m); return m; // this material is ours alone: no other piece uses the sheet
}
const uvIn = (R, u, v) => [(R[0] + clamp(u) * R[2]) / S, 1 - (R[1] + (1 - clamp(v)) * R[3]) / S];

// ------------------------------------------------------------------ shapes
// Turned shape from [radius, y] points, painted from one strip; v0..v1 = the part of the strip it uses along its length.
function turn(pts, seg, reg, { cos = 0.6, v0 = 0, v1 = 1, rep = 1 } = {}) {
  const R = REG[reg], len = [0]; pts.forEach((p, j) => { if (j) len.push(len[j - 1] + Math.hypot(p[0] - pts[j - 1][0], p[1] - pts[j - 1][1])); });
  const pos = [], uv = [], n = seg / rep, put = (i, j, e) => { const a = (i % seg) / seg * TAU, [r, y] = pts[j]; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(...uvIn(R, ((i - e) % n + e) / n, mix(v0, v1, len[j] / len[len.length - 1]))); };
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < seg; i++) { if (pts[j][0] > 1e-5) { put(i, j, 0); put(i + 1, j, 1); put(i + 1, j + 1, 1); } if (pts[j + 1][0] > 1e-5) { put(i, j, 0); put(i + 1, j + 1, 1); put(i, j + 1, 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, cos);
}
// Paint a finished shape: fn(x, y, z, nx, ny, nz) -> [region, u, v], decided per triangle so no triangle straddles two regions.
function dress(g, fn) {
  const p = g.attributes.position, uv = g.attributes.uv, A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); D.fromBufferAttribute(p, i + 2).sub(A); B.cross(D).normalize(); for (let j = i; j < i + 3; j++) { const [r, u, v] = fn(p.getX(j), p.getY(j), p.getZ(j), B.x, B.y, B.z); uv.setXY(j, ...uvIn(REG[r], u, v)); } }
  return g;
}
// Plate cut from an outline (counter-clockwise): crisp bevel round the outer face (+Z), plain edge at the back, which is never seen close up.
function slab(o, depth, b) {
  const n = o.length, z = depth / 2, pos = [], ins = o.map((p, i) => { const a = o[(i - 1 + n) % n], c = o[(i + 1) % n], nrm = (s, e) => { const l = Math.hypot(e[0] - s[0], e[1] - s[1]); return [-(e[1] - s[1]) / l, (e[0] - s[0]) / l]; }, u = nrm(a, p), v = nrm(p, c), k = b / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k]; });
  const quad = (A, za, B, zb, i) => { const j = (i + 1) % n, P = (q, w) => [q[0], q[1], w]; pos.push(...P(A[i], za), ...P(A[j], za), ...P(B[j], zb), ...P(A[i], za), ...P(B[j], zb), ...P(B[i], zb)); };
  for (let i = 0; i < n; i++) { quad(o, -z, o, z - b, i); quad(o, z - b, ins, z, i); }
  const T = THREE.ShapeUtils.triangulateShape(o.map((p) => new THREE.Vector2(p[0], p[1])), []); for (const [a, c, d] of T) { const f = THREE.ShapeUtils.area([a, c, d].map((k) => ({ x: o[k][0], y: o[k][1] }))) > 0 ? [a, c, d] : [a, d, c]; for (const k of f) pos.push(ins[k][0], ins[k][1], z); for (const k of [f[0], f[2], f[1]]) pos.push(o[k][0], o[k][1], -z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return smooth(g, 0.75);
}
const HEAD = PIVOT_Y - RING_TOP; // axle height above the ring
function cheekShape() { // drawn from the side, x = towards the muzzle: a swept front, two square steps at the back, a round head
  const o = [[-0.62, 0, 0], [0.62, 0, 0], [0.62, 0.15, 0]];
  for (const [x, y] of [[0.52, 0.33], [0.475, 0.58]]) o.push([x, y, 0]);
  o.push([0.47, HEAD - 0.06, 0]); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; o.push([Math.cos(a) * 0.35, HEAD + Math.sin(a) * 0.35, 0]); }
  o.push([-0.47, HEAD - 0.06, 0], [-0.47, 0.52, 0], [-0.56, 0.52, 0], [-0.56, 0.27, 0], [-0.62, 0.27, 0]); return o;
}
function capShape() { // the gold strap that holds the axle down: an arch with a flat ear at each end
  const o = [], n = 7; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; o.push([Math.cos(a) * 0.415, HEAD + Math.sin(a) * 0.415, 0]); }
  const y = HEAD - 0.07, i = []; for (let k = 0; k <= n; k++) { const a = Math.PI - k / n * Math.PI; i.push([Math.cos(a) * 0.335, HEAD + Math.sin(a) * 0.335, 0]); }
  return [[0.5, y, 0], [0.5, y + 0.08, 0], ...o.map((p, k) => (k === 0 ? [0.41, y + 0.08, 0] : k === n ? [-0.41, y + 0.08, 0] : p)), [-0.5, y + 0.08, 0], [-0.5, y, 0], ...i.map((p, k) => (k === 0 || k === n ? [p[0], y, 0] : p))];
}

function build(opts = {}) {
  const L = lookOf(opts), m = new Model(), mat = paintMat(L);
  // foot: plated steel skirt, a rim for the ring to run on, and the well
  const F = 24; m.add(turn([[0, 0], [1.3, 0]], F, 'well'), mat);
  m.add(turn([[1.3, 0], [1.3, 0.07], [1.265, 0.1]], F, 'steel', { rep: 4, v0: 0, v1: 0.03 }), mat);
  m.add(turn([[1.265, 0.1], [1.17, 0.37]], F, 'steel', { rep: 4, v0: 0.02, v1: 0.99 }), mat); m.add(turn([[1.17, 0.37], [1.1, 0.42]], F, 'steel', { rep: 4, v0: 0.96, v1: 1 }), mat);
  m.add(turn([[0.86, 0.45], [0.86, 0.13], [0, 0.13]], F, 'well', { v0: 1, v1: 0, cos: 0.9 }), mat, { shade: (x, y) => (y > 0.3 ? 0.8 : 0.55) });
  // turning ring, cheeks, caps, axle bearings, lamp sockets
  const tt = m.node('turntable'), I = { in: tt };
  m.add(turn([[1.02, 0.425], [1.22, 0.425], [1.22, 0.525], [1.185, RING_TOP]], F, 'goldR', { rep: 2, v0: 0, v1: 0.92, cos: 0.8 }), mat, I);
  m.add(turn([[1.185, RING_TOP], [0.84, RING_TOP], [0.84, 0.42]], F, 'goldR', { rep: 2, v0: 0.86, v1: 0.2, cos: 0.8 }), mat, I);
  const cheek = dress(slab(cheekShape(), 0.24, 0.025), (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.9 ? ['cheek', (x + 0.65) / 1.3, y / 1.3] : ['edge', 0.5, Math.abs(nz) > 0.3 ? 1 : y / 1.3]));
  const cap = dress(slab(capShape(), 0.3, 0.02), (x, y, z, nx, ny, nz) => ['strap', 0.5 + x * 0.9, Math.abs(nz) > 0.9 ? 0.5 : 0.5 + z / 0.3]);
  for (const s of [-1, 1]) {
    const at = { in: tt, p: [s * 0.915, RING_TOP - 0.006, 0], r: [0, -Math.PI / 2, 0], s: [1, 1, -s] }; m.add(cheek, mat, at); m.add(cap, mat, at);
    const out = { in: tt, r: [0, 0, -s * Math.PI / 2] };
    for (const z of [-0.46, 0.46]) m.add(turn([[0.085, 0], [0.08, 0.05], [0, 0.07]], 6, 'disc', { cos: 0.5 }), mat, { ...out, p: [s * 1.03, RING_TOP + 0.12, z] });
  }
  for (const [x, z] of LAMPS) m.add(turn([[0.165, 0], [0.15, 0.06], [0.1, 0.065]], 8, 'steel', { v0: 0.7, v1: 0.99 }), mat, { in: tt, p: [x, RING_TOP - 0.004, z] });
  const lamp = m.node('lamps', [0, 0, 0], tt), glow = M(0xffffff, { kind: 'glow' });
  for (const [x, z] of LAMPS) m.add(turn([[0.125, 0], [0.125, 0.055], [0.082, 0.135], [0, 0.165]], 8, 'plain', { cos: -1 }), glow, { in: lamp, p: [x, RING_TOP + 0.045, z], ao: false });
  // aim: sleeve and axle tilt together
  const barrel = m.node('barrel', [0, PIVOT_Y, 0], tt, [Math.PI / 2 - pitchOf(opts), 0, 0]), B = { in: barrel }, N = 20, K = 32, G = { cos: 0.8 };
  m.add(turn([[0.65, -0.185], [0.76, -0.165], [0.765, 0.105], [0.63, 0.13]], 28, 'goldB', { ...G, v1: 0.88 }), mat, B);
  for (const s of [-1, 1]) { const o = { ...B, r: [0, 0, -s * Math.PI / 2] };
    m.add(turn([[0.25, 0], [0.24, 0.065], [0.15, 0.07]], 14, 'disc', G), mat, { ...o, p: [s * 1.03, 0, 0] }); m.add(dress(turn([[0.165, 0], [0.155, 0.08], [0, 0.1]], 10, 'flat', G), (x, y, z) => ['flat', 0.5 + x * 3, 0.5 + z * 3]), mat, { ...o, p: [s * 1.075, 0, 0] });
    m.add(turn([[0.2, 0], [0.2, 0.1]], 8, 'flat', G), mat, { ...o, p: [s * 0.72, 0, 0] }); }
  // the barrel itself slides in the sleeve
  const sh = m.node('shell', [0, 0, 0], barrel), H = { in: sh };
  m.add(turn([[0, -1.03], [0.2, -1.01], [0.23, -0.92]], N, 'goldB', G), mat, H);
  m.add(turn([[0.22, -0.945], [0.42, -0.86], [0.57, -0.69], [0.65, -0.44], [0.665, -0.2], [0.665, 0.575]], N, 'barrel', { v0: 0, v1: 0.55, cos: 0 }), mat, H);
  m.add(turn([[0.65, 0.565], [0.703, 0.578], [0.698, 0.64], [0.63, 0.655]], 28, 'goldB', { ...G, v0: 0, v1: 0.75 }), mat, H);
  m.add(turn([[0.65, 0.63], [0.565, 1.27]], 28, 'barrel', { v0: 0.6, v1: 1 }), mat, H);
  m.add(turn([[0.55, 1.25], [0.65, 1.265], [0.76, 1.41], [0.86, 1.6]], K, 'goldB', { v0: 0, v1: 0.6 }), mat, H);
  m.add(turn([[0.86, 1.6], [0.86, 1.73], [0.825, 1.775], [0.58, 1.775], [0.54, 1.74]], K, 'goldB', { ...G, v0: 0.6, v1: 1 }), mat, H);
  m.add(turn([[0.54, 1.74], [0.47, 1.5], [0.46, 0.15], [0, 0.15]], K, 'bore', { v0: 1, v1: 0, cos: 0.4 }), mat, { ...H, ao: false });
  const g = m.done({ ao: 0.42 }); setLamps(g, [1, 1, 1, 1]); return g;
}

// ------------------------------------------------------------------ what the game drives
const OFF = [0xd9822e, 0x7a3524], ON = [0xfffba0, 0xffd21a], on = OFF.concat(ON).map((c) => new THREE.Color(c)), q = new THREE.Color(), q2 = new THREE.Color();
// Four lamps, each 0 (off) to 1 (lit). Colours live in the vertices, so all four are one draw call.
function setLamps(g, list) {
  const mesh = g.getObjectByName('lamps').children[0], c = mesh.geometry.attributes.color, N = mesh.geometry.attributes.normal, n = c.count / 4;
  for (let i = 0; i < c.count; i++) { const k = clamp(list[(i / n) | 0] ?? 0), up = clamp(N.getY(i) * 1.1 - 0.15); q.copy(on[1]).lerp(on[0], up); q2.copy(on[3]).lerp(on[2], up); q.lerp(q2, k); c.setXYZ(i, q.r, q.g, q.b); } c.needsUpdate = true;
}
const setAim = (g, pitchDeg, yaw = 0) => { g.getObjectByName('barrel').rotation.x = Math.PI / 2 - clamp(pitchDeg, 5, 85) * DEG; g.getObjectByName('turntable').rotation.y = yaw; };
// charge 0..1: the barrel draws back into its sleeve, shortens and trembles. recoil -1..1: 1 = thrown right back, below 0 = stretched forward.
function setPose(g, { charge = 0, recoil = 0, t = 0 } = {}) {
  const s = g.getObjectByName('shell'), tt = g.getObjectByName('turntable'), back = Math.max(0, recoil), fwd = Math.max(0, -recoil), k = clamp(charge);
  s.position.set(0, -0.1 * k - SLIDE * back + 0.05 * fwd, 0); s.rotation.y = Math.sin(t * 74) * 0.02 * k * k; const len = 1 - 0.16 * k - 0.05 * back + 0.18 * fwd, wide = 1 + 0.035 * k - 0.02 * fwd; s.scale.set(wide, len, wide);
  const sq = 0.045 * k + 0.05 * back - 0.02 * fwd; tt.scale.set(1 + sq * 0.3, 1 - sq, 1 + sq * 0.3); tt.position.x = Math.sin(t * 61) * 0.008 * k * k;
}
// The running light: `turns` = how many lamps it has passed. One lamp is bright, the one behind it still fades.
const chase = (turns) => [0, 1, 2, 3].map((i) => { const d = (((turns - i) % 4) + 4) % 4; return d < 1 ? 1 : d < 2 ? 0.45 * (2 - d) : 0; });

export default {
  id: 'cannon', label: 'Launch Cannon', family: 'Contraptions', size: [2.6, 3.3, 3.15], build, // at rest, aimed at 45: the foot is 2.6 across and the muzzle reaches z = 1.84, past the foot's 1.3
  drive: { aim: setAim, pose: setPose, lamps: setLamps, chase },
  animate(g, t, opts = {}) { // 6 s: look round, settle, charge 0.8 s, bang at 4.6, recoil and settle
    const u = ((t % 6) + 6) % 6, P = pitchOf(opts) / DEG, look = u < 3.5 ? Math.sin(u / 3.5 * TAU) * 0.45 * Math.sin(u / 3.5 * Math.PI) : 0, nod = u < 3.5 ? Math.sin(u / 3.5 * TAU * 2) * 4 * Math.sin(u / 3.5 * Math.PI) : 0;
    setAim(g, clamp(P + nod, 5, 85), look);
    const c = u >= 3.8 && u < 4.6 ? (u - 3.8) / 0.8 : 0, f = u - 4.6; let recoil = 0;
    if (f >= 0) recoil = f < 0.05 ? -1 : f < 0.12 ? mix(-1, 1, sstep(0.05, 0.12, f)) : Math.exp(-(f - 0.12) * 4.2) * Math.cos((f - 0.12) * 11) * (1 - sstep(0.9, 1.3, f)); // kicks forward for a blink, slams back, rocks to rest
    setPose(g, { charge: sstep(0, 1, c), recoil, t: u });
    setLamps(g, c > 0 ? chase(4 * (c * 1.2 + c * c * 1.8)) : f >= 0 && f < 0.12 ? [1, 1, 1, 1] : f >= 0 && f < 0.7 ? [0, 0, 0, 0] : [1, 1, 1, 1]);
  },
  variants: [{ label: 'Blue', opts: {} }, { label: 'Red', opts: { color: 'red' } }, { label: 'Aimed low', opts: { pitch: 5 } }, { label: 'Aimed high', opts: { pitch: 85 } }],
  hitbox: (opts = {}) => {
    const p = pitchOf(opts), rot = [Math.PI / 2 - p, 0, 0], at = (d) => [0, PIVOT_Y + Math.sin(p) * d, Math.cos(p) * d];
    return [{ type: 'cylinder', size: [1.25, RING_TOP], pos: [0, 0, 0], note: 'foot and ring, stand on it' }, ...[-1, 1].map((s) => ({ type: 'box', size: [0.3, 1.3, 1], pos: [s * 0.93, RING_TOP, 0], note: 'cheek' })),
      { type: 'sphere', size: [0.68], pos: at(-0.34), note: 'breech' }, { type: 'cylinder', size: [0.72, 1.6], pos: at(-0.3), rot, note: 'barrel, follows the aim' }, { type: 'cylinder', size: [0.86, 0.45], pos: at(1.33), rot, note: 'muzzle, follows the aim' }];
  },
  palette: [{ key: 'body', label: 'Barrel', design: '#2f7de8', shades: [] }, { key: 'carriage', label: 'Cheeks', design: '#e8322f', shades: [] }, { key: 'trim', label: 'Bands', design: '#ffc02e', shades: [] }, { key: 'foot', label: 'Foot', design: '#56617c', shades: [] }],
  paletteKeeps: ['#35233f'],
  notes: 'A festival cannon. The fat blue barrel slides in a gold sleeve, the sleeve tips on a steel axle held in two red cheeks, and the cheeks stand on a gold ring that turns on a plated steel foot. Everything from Build 42 is back: the blue barrel with its gold bands and muzzle ring, domed breech, red cheeks with gold bolts, dark open mouth, and four lamps that run round faster and faster while it charges. It looks about, draws itself in and trembles, jumps forward with the bang, slams back into the sleeve and rocks to rest.',
};
