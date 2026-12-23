// Garage paint: a squat, friendly tin brim-full of thick wet paint, a loaded round brush laid across it, standing in its own splat.
// One model for every colour in the Garage: build({ paint, finish }).
import * as K from '../kit.js';
const { V3, THREE, TAU, sstep, mix, clamp } = K;

// The game's PAINTS (src/systems/garage.js), nudged a little so each reads as wet paint in this light. a = brush handle.
export const PAINTS = {
  lime:      { label: 'Lime Fizz', c: '#a4ec08', lo: '#58bd0c', a: '#ff6a2b' },
  cherry:    { label: 'Cherry Pop', c: '#f2303f', lo: '#b80f34', a: '#ffc52e' },
  ocean:     { label: 'Ocean Blue', c: '#2f8cff', lo: '#1c55d8', a: '#ff7a2b' },
  grape:     { label: 'Grape Soda', c: '#9c52ee', lo: '#6326b8', a: '#ffc52e' },
  sunburst:  { label: 'Sunburst', c: '#ffbe20', lo: '#f08410', a: '#1fb5a6' },
  bubblegum: { label: 'Bubblegum', c: '#ff85c2', lo: '#ea4596', a: '#1fb5a6' },
  midnight:  { label: 'Midnight', c: '#39448e', lo: '#1c2356', a: '#ffc52e', tin: '#e9dcc0' },
  chrome:    { label: 'Mirror Chrome', c: '#d4dce6', lo: '#8e9db4', a: '#ff5a3c', finish: 'chrome' },
  galaxy:    { label: 'Galaxy Swirl', c: '#5a30c8', lo: '#2a1378', a: '#ffc52e', finish: 'galaxy' },
  gold:      { label: 'Solid Gold', c: '#f4bd2c', lo: '#c07a10', a: '#e8323c', finish: 'gold' },
  pearl:     { label: 'Pearl Shimmer', c: '#f8f0fc', lo: '#cdb8e6', a: '#1fb5a6', finish: 'pearl' },
};
const CREAM = '#fff3da', NAVY = '#2c3b86', WOOD = '#b8763a', STEEL = '#dbe4ee';

const WHITE = () => K.mat('#ffffff', { finish: 'satin', spec: 0.22, sharp: 40 });
const METAL = () => K.mat(STEEL, { finish: 'metal', env: 0.5 });
const col = (g, c) => K.tint(g, () => c);

// ---------- the tin
const SEG = 20, STEP = TAU / SEG, ROWS = [[0.06, 0.335], [0.135, 0.357], [0.265, 0.371], [0.40, 0.361], [0.52, 0.343]];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// two soft knocks in the side, clear of the labels
const dent = (a, y) => 1 - 0.17 * Math.exp(-((wrapA(a - 1.42) / 0.36) ** 2) - (((y - 0.25) / 0.11) ** 2)) - 0.12 * Math.exp(-((wrapA(a + 1.3) / 0.3) ** 2) - (((y - 0.17) / 0.09) ** 2));
const bodyR = (y) => { for (let i = 0; i < ROWS.length - 1; i++) if (y <= ROWS[i + 1][0]) { const [a, b] = [ROWS[i], ROWS[i + 1]]; return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0])); } return ROWS.at(-1)[1]; };
const onTin = (a, y, r) => V3(Math.sin(a) * r * dent(a, y), y, Math.cos(a) * r * dent(a, y));

function grid(nu, nv, pt, closed) { // u to the right seen from outside, v up
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = pt(i, j); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  const w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; idx.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return closed === false ? (g.computeVertexNormals(), g) : K.smooth(g);
}
const revolve = (prof, f = null, seg = SEG) => grid(seg, prof.length - 1, (i, j) => { const a = i * STEP * SEG / seg, [r, y] = prof[j]; return f ? f(a, y, r) : V3(Math.sin(a) * r, y, Math.cos(a) * r); });

function label(mid) { // sits on the tin's own facets, so it can never sink in or float
  const g = grid(6, 2, (i, j) => { const a = mid + (i - 3) * STEP, [y, r] = ROWS[j + 1]; return onTin(a, y, r + 0.006); }, false);
  const n = g.attributes.normal, u = g.attributes.uv, y0 = ROWS[1][0], y1 = ROWS[3][0];
  for (let j = 0, k = 0; j <= 2; j++) for (let i = 0; i <= 6; i++, k++) { const a = mid + (i - 3) * STEP; n.setXYZ(k, Math.sin(a), 0.02, Math.cos(a)); u.setY(k, (ROWS[j + 1][0] - y0) / (y1 - y0)); }
  return g;
}
const TEX = {};
const labelTex = (P) => (TEX[P.c] ??= K.paint(128, 48, (g, w, h) => {
  g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
  g.fillStyle = P.a; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  g.translate(w / 2, h); g.scale(1, -1); g.lineJoin = g.lineCap = 'round';
  const ink = '#26306b';
  // a stubby kart, side on: fat body, seat back, wheel, two big tyres
  const body = [[-27, 13], [-29, 24, -20, 25], [-13, 25], [-11, 37, -3, 35], [0, 26, 3, 25], [18, 24], [30, 21, 29, 12], [27, 10], [-25, 10]];
  K.poly(g, body, P.lo); g.strokeStyle = ink; g.lineWidth = 3; g.stroke(); 
  K.line(g, [[8, 24], [5, 31]], ink, 3); K.line(g, [[1, 30], [8, 33]], ink, 3.4);
  for (const x of [-17, 18]) { K.oval(g, x, 13, 8.5, 8.5, ink); K.oval(g, x, 13, 3.6, 3.6, CREAM); }
}));

// ---------- the paint: one skin from the pool, over the rim and down the side. A lip runs round the tin; each drip is four strips that
// grow out of it, narrow to a neck and end in a heavy round head. PATH is the tin's own outline, so paint always lies on metal.
const PATH = (() => {
  const P = [[0.300, 0.566], [0.326, 0.584], [0.352, 0.592], [0.378, 0.580], [0.386, 0.556], [0.374, 0.530], ...[0.50, 0.44, 0.36, 0.27, 0.18, 0.10, 0.04].map((y) => [bodyR(y), y])];
  const c = new THREE.CatmullRomCurve3(P.map(([r, y]) => V3(r, y, 0)), false, 'centripetal').getSpacedPoints(120), L = [0]; for (let i = 1; i < c.length; i++) L.push(L[i - 1] + c[i].distanceTo(c[i - 1]));
  return { c, step: L.at(-1) / 120, len: L.at(-1) };
})();
const pathAt = (s) => { const x = clamp(s / PATH.step, 0, 119.999), i = Math.floor(x), a = PATH.c[i], b = PATH.c[i + 1]; const p = a.clone().lerp(b, x - i), t = PATH.c[Math.min(120, i + 3)].clone().sub(PATH.c[Math.max(0, i - 2)]).normalize(); return [p.x, p.y, -t.y, t.x]; };
const R0 = 0.36;
//          angle, reach, half width, thickness
const DRIPS = [[-0.80, 0.50, 0.064, 0.058], [-0.22, 0.285, 0.052, 0.050], [0.68, 0.425, 0.060, 0.055], [2.17, 0.33, 0.054, 0.050], [2.74, 0.475, 0.062, 0.056], [-2.45, 0.39, 0.058, 0.052]];
const gap = (a) => Math.max(Math.exp(-((wrapA(a - 1.57) / 0.27) ** 4)), Math.exp(-((wrapA(a + 1.57) / 0.27) ** 4)));
const paintAt = (a, s, h) => { const [r, y, nr, ny] = pathAt(s), k = dent(a, y); return V3(Math.sin(a) * (r * k + nr * h), y + ny * h, Math.cos(a) * (r * k + nr * h)); };
const LEVEL = 0.622, OFF = [-1, -0.6, 0, 0.6, 1], BULGE = [0, 0.82, 1, 0.82, 0], SINK = -0.008;
//            how far down, width, thickness
const FLOW = [[0.34, 0.86, 0.86], [0.78, 1.04, 1.08], [0.95, 0.86, 0.84], [1.0, 0.34, 0]];

function paintGeo() {
  const C = [], w0 = 1.38; // columns round the tin: five for each drip, one or two in every space between
  DRIPS.forEach((d) => OFF.forEach((o, k) => C.push({ a: d[0] + o * d[2] * w0 / R0, d, k })));
  for (const a of [-0.51, 0.10, 0.36, 1.05, 1.22, 1.38, 1.78, 1.94, 2.455, -2.98, -2.06, -1.90, -1.74, -1.40, -1.22]) C.push({ a });
  C.forEach((c) => (c.a = (c.a + TAU) % TAU)); C.sort((p, q) => p.a - q.a);
  const pos = [], uv = [], idx = [], N = C.length, put = (p) => { pos.push(p.x, p.y, p.z); uv.push(0.5 + p.x, 0.5 + p.z); return pos.length / 3 - 1; };
  const LS = [0, 0.26, 0.53, 0.83, 1], LH = [0.028, 0.048, 0.041, 0.047, SINK];
  for (const c of C) {
    const g = gap(c.a), end = mix(c.d ? 0.192 : 0.172, 0.022, g), hk = mix(1, 0.4, g); c.v = [];
    LS.forEach((f, j) => { const last = j === 4 && c.d && c.k > 0 && c.k < 4; c.v.push(put(paintAt(c.a, f * end, last ? c.d[3] * BULGE[c.k] * 0.9 : LH[j] * (j === 4 ? 1 : hk)))); }); c.end = end;
  }
  const quad = (a, b, c, d) => idx.push(a, c, b, b, c, d); // a b on top, c d below
  for (let i = 0; i < N; i++) { const p = C[i], q = C[(i + 1) % N]; for (let j = 0; j < 4; j++) { const [a, b, c, d] = [p.v[j], q.v[j], p.v[j + 1], q.v[j + 1]]; if (p.d && p.k < 2) idx.push(a, c, d, a, d, b); else quad(a, b, c, d); } }
  for (const D of DRIPS) {
    let up = C.filter((c) => c.d === D).sort((p, q) => p.k - q.k).map((c) => c.v[4]);
    FLOW.forEach(([v, wk, hk], r) => {
      const s = mix(0.192, D[1], v), row = OFF.map((o, k) => put(paintAt(D[0] + o * D[2] * wk / R0, s - (r === 2 ? 0.034 : r === 1 ? 0.012 : 0) * o * o, r === 3 || k % 4 === 0 ? SINK : D[3] * hk * BULGE[k])));
      for (let k = 0; k < 4; k++) if (k < 2) idx.push(up[k], row[k], row[k + 1], up[k], row[k + 1], up[k + 1]); else quad(up[k], up[k + 1], row[k], row[k + 1]);
      up = row;
    });
  }
  // the pool: a ring of sixteen and a middle, stitched to the lip
  const Q = 12, first = pos.length / 3, ring = []; for (let i = 0; i < Q; i++) { const a = i / Q * TAU; ring.push(put(V3(Math.sin(a) * 0.2, LEVEL, Math.cos(a) * 0.2))); } const mid = put(V3(0, LEVEL + 0.010, 0));
  let r = 0; for (let i = 0; i < N; i++) { const a1 = i + 1 < N ? C[i + 1].a : TAU + C[0].a; idx.push(C[i].v[0], C[(i + 1) % N].v[0], ring[r % Q]); while (r < Q && (r + 0.5) / Q * TAU < a1) { idx.push(C[(i + 1) % N].v[0], ring[(r + 1) % Q], ring[r % Q]); r++; } }
  for (let i = 0; i < Q; i++) idx.push(ring[i], ring[(i + 1) % Q], mid);
  const g = new THREE.BufferGeometry(), F = (a) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute('position', F(pos)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the lip is lit as one clean roll, so its highlight stays a single stroke
  const nn = g.attributes.normal; for (const c of C) [[0, -0.7], [1, 0.2], [2, 0.95], [3, 1.62]].forEach(([j, t]) => { const k = mix(0.9, 0.35, gap(c.a)), n = V3(Math.sin(c.a) * Math.sin(t), Math.cos(t), Math.cos(c.a) * Math.sin(t)).multiplyScalar(k).addScaledVector(V3().fromBufferAttribute(nn, c.v[j]), 1 - k).normalize(); if (j === 0) n.lerp(V3(0, 1, 0), 0.7).normalize(); nn.setXYZ(c.v[j], n.x, n.y, n.z); });
  for (let i = first; i < pos.length / 3; i++) nn.setXYZ(i, pos[i * 3] * 0.5, 1, pos[i * 3 + 2] * 0.5);
  // two morphs tip the pool about X and Z: that is the slop. The rim never moves, so nothing opens up
  const mp = [[], []], mn = [[], []]; for (let i = 0; i < pos.length / 3; i++) for (let k = 0; k < 2; k++) { const on = i >= first, q = on ? pos[i * 3 + (k ? 0 : 2)] : 0; mp[k].push(0, q * 0.16, 0); mn[k].push(k && on ? -0.22 : 0, 0, !k && on ? -0.22 : 0); }
  g.morphAttributes.position = mp.map(F); g.morphAttributes.normal = mn.map(F); g.morphTargetsRelative = true; return g;
}

// ---------- the splat it stands in. r(a) never drops under 0.5, so the turning tin and the falling drop always have paint below them
const LOBES = [[0.40, 0.46, 0.135], [1.42, 0.47, 0.105], [2.42, 0.46, 0.135], [3.50, 0.47, 0.11], [4.42, 0.46, 0.13], [5.50, 0.46, 0.125]];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const splatD = (x, z) => LOBES.reduce((d, [a, r, w]) => smin(d, Math.hypot(x - Math.sin(a) * r, z - Math.cos(a) * r) - w, 0.09), Math.hypot(x, z) - 0.487);
const SP = 40, OUT = (() => { // walk the outline
  const F = Array.from({ length: 360 }, (_, i) => { const a = i / 360 * TAU; let r = 0.75; for (let q = 0; q < 40; q++) r -= splatD(Math.sin(a) * r, Math.cos(a) * r) * 0.7; return V3(Math.sin(a) * r, 0, Math.cos(a) * r); }), L = [0];
  for (let i = 0; i < 360; i++) { // closer together where it turns
    const p = F[(i + 354) % 360], q = F[(i + 6) % 360], u = F[i].clone().sub(p), v = q.clone().sub(F[i]); L.push(L[i] + F[i].distanceTo(F[(i + 1) % 360]) * (0.35 + Math.min(1.6, 0.16 * u.angleTo(v) / u.length()))); }
   return Array.from({ length: SP }, (_, k) => { const t = k / SP * L[360]; let i = 0; while (L[i + 1] < t) i++; return F[i].clone().lerp(F[(i + 1) % 360], (t - L[i]) / (L[i + 1] - L[i])); });
})();
const OUTN = OUT.map((p, i) => { const t = OUT[(i + 1) % SP].clone().sub(OUT[(i + SP - 1) % SP]); return V3(t.z, 0, -t.x).normalize().multiplyScalar(-1); });
const splatRing = (prof) => grid(SP, prof.length - 1, (i, j) => { const k = i % SP, [o, y, abs] = prof[j], p = OUT[k], n = OUTN[k], s = Math.sign(n.dot(p)) || 1; return abs ? p.clone().setLength(o).setY(y) : V3(p.x + n.x * s * o, y, p.z + n.z * s * o); });

const dropGeo = () => K.loft([[-0.045, 0.004, 0.004], [-0.032, 0.03, 0.03], [0, 0.043, 0.043], [0.04, 0.024, 0.024], [0.085, 0.003, 0.003]], { seg: 6, capA: false, capB: false });

// ---------- brush, tip at the origin, handle up +Y
function brush(P) { // [geometry, 'paint' | 'white' | 'metal']
  const o = { capA: false, capB: false };
  return [
    [shade(K.loft([[0.0, 0.003, 0.003, 0, 2, 0.02], [0.018, 0.045, 0.045, 0, 2, 0.014], [0.085, 0.094, 0.094], [0.195, 0.078, 0.078]], { seg: 10, ...o }), P, -1, 0, 0.25), 'paint'],
    [col(K.loft([[0.165, 0.076, 0.076], [0.25, 0.062, 0.062]], { seg: 10, ...o }), '#f3d9a4'), 'white'],
    [K.loft([[0.236, 0.056, 0.056], [0.246, 0.072, 0.072], [0.352, 0.044, 0.044]], { seg: 10, ...o }), 'metal'],
    [col(K.loft([[0.345, 0.043, 0.043], [0.47, 0.058, 0.058], [0.70, 0.040, 0.040], [0.885, 0.053, 0.053], [0.955, 0.040, 0.040], [0.975, 0.002, 0.002]], { seg: 8, ...o }), P.a), 'white'],
  ];
}

// paint colour as vertex colour: deeper where it is thick and low, brighter on top. Pearl and galaxy shift hue with the way they face
function shade(g, P, y0 = 0.05, y1 = 0.6, k0 = 0) {
  const A = new THREE.Color(P.lo), B = new THREE.Color(P.c), pk = new THREE.Color('#ffc4e2'), bl = new THREE.Color('#bfe6ff'), mg = new THREE.Color('#d63fd0'), c = new THREE.Color();
  return K.tint(g, (x, y, z, nx, ny, nz) => {
    c.copy(A).lerp(B, clamp(k0 + (1 - k0) * (0.55 + 0.45 * ny) * mix(0.75, 1, sstep(y0, y1, y)) + 0.12, 0, 1));
    if (P.finish === 'pearl') { const q = Math.sin(nx * 3 + ny * 2.2 + y * 7); c.lerp(q > 0 ? pk : bl, Math.abs(q) * 0.6); }
    if (P.finish === 'galaxy') c.lerp(mg, 0.55 * sstep(0.1, 1, Math.sin(Math.atan2(x, z) * 2 + y * 8 + Math.hypot(x, z) * 9)));
    return [c.r, c.g, c.b];
  });
}
const paintMat = (P) => (P.finish === 'chrome' ? K.mat('#ffffff', { finish: 'metal', env: 0.82, spec: 0.8 }) : P.finish === 'gold' ? K.mat('#ffffff', { finish: 'metal', env: 0.42, spec: 0.8 }) : P.finish === 'pearl' ? K.mat('#ffffff', { finish: 'gloss', rim: 0.3, env: 0.12 }) : K.mat('#ffffff', { finish: 'gloss', env: 0.05, spec: 0.9, sharp: 90, rim: 0.06 }));

const pick = ({ paint = 'lime', finish } = {}) => { const P = PAINTS[paint] || { ...PAINTS.lime, c: paint, lo: '#' + new THREE.Color(paint).multiplyScalar(0.55).getHexString() }; return finish ? { ...P, finish } : P; };

// brush rests on the front rim and on the grip of the handle behind
const LEAN = 0.62, PIV = 0.468, REACH = 0.44, TIP = V3(-0.33, 0.655, 0.385);
const GRIP = V3(0.055, PIV + REACH * Math.cos(LEAN), -REACH * Math.sin(LEAN)), DIR = GRIP.clone().add(V3(0, 0.078, 0)).sub(TIP).normalize();
const FALL = 2.6;

// paint on the lid: a loose round puddle that has begun to run
const lidPaint = (a, y, r) => { const k = r * (1 + 0.07 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5)); return V3(Math.sin(a) * k, y, Math.cos(a) * k); };
// leave out the triangles that closing a shape to a point squashes to nothing
function lean3(g) { const p = g.attributes.position, I = g.index.array, out = [], A = V3(), B = V3(), C = V3(); for (let i = 0; i < I.length; i += 3) { A.fromBufferAttribute(p, I[i]); B.fromBufferAttribute(p, I[i + 1]).sub(A); C.fromBufferAttribute(p, I[i + 2]).sub(A); if (B.cross(C).length() > 6e-6) out.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(out); }

const J_hide = (M) => { M.J.drop.visible = false; };

function build(opts = {}) { // opts.open: no brush on the tin, because it is in use
  const P = pick(opts), M = new K.Model('garage_paint'), pm = paintMat(P);
  const lm = K.mat('#ffffff', { finish: 'matte', map: labelTex(P) }), mats = { paint: pm, white: WHITE(), metal: METAL() };
  // splat: cream edge first, then the paint, so any colour stands clear of the grass
  M.add(col(splatRing([[0.052, 0], [-0.004, 0.034]]), CREAM), WHITE());
  M.add(shade(splatRing([[0.004, 0.018], [-0.024, 0.060], [0.30, 0.056, 1]]), P, -1, 0, 0.3), pm);
  M.joint('spin');
  // tin
  M.add(K.shadeBelow(col(revolve(ROWS.map(([y, r]) => [r, y]), onTin), P.tin || NAVY), 0.03, 0.4, 0.72), WHITE(), 'spin');
  M.add(revolve([[0.352, 0.052], [0.366, 0.076], [0.335, 0.104]]), METAL(), 'spin');
  // bare rim: only where the paint leaves it showing, by the ears
  for (const m of [1, -1]) { const pr = [[0.342, 0.518], [0.376, 0.538], [0.366, 0.582], [0.312, 0.570]]; M.add(grid(4, 3, (i, j) => { const a = m * Math.PI / 2 + (i - 2) * 0.24, [r, y] = pr[j]; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, false), METAL(), 'spin'); }
  M.add(label(0), lm, 'spin'); M.add(label(Math.PI), lm, 'spin');
  const pg = M.add(shade(paintGeo(), P), pm, 'spin', { name: 'paint' }); pg.morphTargetInfluences = [0, 0];
  // wire handle: ears, wire, turned grip
  const bail = (g) => K.place(g, { p: [0, PIV, 0], r: [-LEAN, 0, 0] });
  M.each((s) => M.add(K.loft([[0, 0.05, 0.05], [0.036, 0.044, 0.044], [0.05, 0.002, 0.002]], { seg: 7, capA: false, capB: false }), METAL(), 'spin', { p: [s * 0.345, PIV, 0], r: [0, 0, -s * Math.PI / 2] }));
  const wire = [[-0.385, 0], [-0.412, 0.07], [-0.375, 0.23], [-0.27, 0.365], [-0.12, REACH], [0.12, REACH], [0.27, 0.365], [0.375, 0.23], [0.412, 0.07], [0.385, 0]].map(([x, y]) => V3(x, y, 0));
  M.add(bail(K.tube(wire, 0.016, 0.016, { seg: 4, rings: 10, up: V3(0, 0, 1) })), METAL(), 'spin');
  M.add(bail(K.place(col(K.loft([[-0.155, 0.01, 0.01], [-0.14, 0.042, 0.042], [0, 0.052, 0.052], [0.14, 0.042, 0.042], [0.155, 0.01, 0.01]], { seg: 8, capA: false, capB: false }), WOOD), { p: [0, REACH, 0], r: [0, 0, Math.PI / 2] })), WHITE(), 'spin');
  // brush
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), DIR));
  if (!opts.open) for (const [g, m] of brush(P)) M.add(K.place(g, { r: [e.x, e.y, e.z], p: TIP }), mats[m], 'spin');
  // lid, leaning on the back of the tin with its painted side out
  const lean = (g) => K.place(K.place(g, { p: [0, 0.312, -0.076], r: [Math.PI / 2 - 0.27, 0, 0] }), { p: [Math.sin(-2.42) * 0.505, 0.062, Math.cos(-2.42) * 0.505], r: [0, -2.42, 0] });
  M.add(lean(revolve([[0, 0.004], [0.308, 0], [0.322, 0.034], [0.284, 0.040], [0, 0.034]], null, 16)), METAL(), 'spin');
  M.add(lean(shade(revolve([[0.262, 0.034], [0.215, 0.066], [0, 0.066]], lidPaint, 16), P, -1, 0, 0.2)), pm, 'spin');
  // the drop that swells on the brush and falls
  M.joint('drop', 'spin', [TIP.x, TIP.y, TIP.z]); M.add(shade(dropGeo(), P, -1, 0, 0.35), pm, 'drop');
  if (opts.open) J_hide(M);
  const root = M.bake(), out = new THREE.Group(); root.scale.setScalar(1.06); root.traverse((o) => o.isMesh && lean3(o.geometry)); out.add(root); out.name = 'garage_paint_piece'; out.userData.model = M; return out;
}

function animate(group, t, { still } = {}) {
  const M = group.userData.model, J = M.rest(), pg = group.getObjectByName('paint');
  J.spin.rotation.y = still ? 0 : (t - 0.35) * 0.6;
  pg.morphTargetInfluences[0] = 0.55 * K.wave(t, 1 / FALL); pg.morphTargetInfluences[1] = 0.55 * K.wave(t, 1 / FALL, 0.25);
  const u = ((t / FALL) % 1 + 1) % 1, D = J.drop, y0 = TIP.y - 0.045, y1 = 0.075;
  if (u < 0.72) { const k = K.ease(u / 0.72); D.position.y = y0 + 0.03 - 0.045 * k; D.scale.set(0.35 + 0.6 * k, 0.3 + 0.85 * k, 0.35 + 0.6 * k); }
  else if (u < 0.86) { const k = (u - 0.72) / 0.14; D.position.y = mix(y0 - 0.015, y1, k * k); D.scale.set(0.9, 1.2, 0.9); }
  else { const k = (u - 0.86) / 0.14; D.position.y = mix(y1, 0.04, k); D.scale.set(1 + k * 1.1, Math.max(0.02, 0.6 * (1 - k)), 1 + k * 1.1); }
}

// ---------- view 1: the same brush laying a stroke across a kart's nose
const TOP = (x, z) => 0.66 - 0.2 * Math.abs(x / 0.78) ** 2.6 - (z > 0 ? 0.33 : 0.1) * Math.abs(z / 0.62) ** 2.4;
const onNose = (x, z, h) => { const e = 0.01, n = V3((TOP(x - e, z) - TOP(x + e, z)) / (2 * e), 1, (TOP(x, z - e) - TOP(x, z + e)) / (2 * e)).normalize(); return V3(x, TOP(x, z), z).addScaledVector(n, h); };
const wayZ = (x) => 0.3 + 0.07 * Math.sin(x * 4.6), X0 = -0.5, X1 = 0.5, NS = 30, SWEEP = 5;
function nose(M, P) {
  const N = 32, rr = (a) => { const s = Math.abs(Math.sin(a)) ** 3, c = Math.abs(Math.cos(a)) ** 3; return 1 / (s + c) ** (1 / 3); };
  const at = (a, q) => [Math.sin(a) * rr(a) * 0.78 * q, Math.cos(a) * rr(a) * 0.62 * q], prof = [[1.0, 0.02], [1.04, 0.06], [1.04, 0.22], [1.02, 0.30]];
  M.add(K.shadeBelow(col(grid(N, 9, (i, j) => { const a = i / N * TAU; if (j < 4) { const [x, z] = at(a, prof[j][0]); return V3(x, prof[j][1], z); } const q = [0.98, 0.9, 0.72, 0.5, 0.26, 0.0001][j - 4], [x, z] = at(a, q); return V3(x, TOP(x, z) + (j === 4 ? -0.015 : 0), z); }), CREAM), 0, 0.4, 0.8), WHITE());
  M.add(col(K.tube(Array.from({ length: 11 }, (_, i) => { const [x, z] = at((i / 5 - 1) * 1.5, 1.08); return V3(x, 0.14, z); }), (v) => 0.065 * Math.min(1, 0.45 + 9 * v, 0.45 + 9 * (1 - v)), (v) => 0.075 * Math.min(1, 0.45 + 9 * v, 0.45 + 9 * (1 - v)), { seg: 8, rings: 26 }), NAVY), WHITE());
  M.each((s) => { M.add(col(K.ball(0.115, 0.115, 0.07, 14), NAVY), WHITE(), null, { p: [s * 0.47, 0.335, 0.555], r: [-0.12, 0, 0] }); M.add(col(K.ball(0.088, 0.088, 0.07, 14), '#ffd95a'), WHITE(), null, { p: [s * 0.47, 0.34, 0.585], r: [-0.12, 0, 0] }); });
  // the stroke, column by column so it can be shown as far as the brush has gone
  const Z = [-1, -0.82, -0.4, 0, 0.4, 0.82, 1], g = grid(6, NS, (i, j) => { const t = j / NS, x = mix(X0, X1, t), w = 0.125 * Math.sqrt(Math.min(1, t * 9 + 0.05, (1 - t) * 9 + 0.05)) * (1 + 0.05 * Math.sin(t * 21)); return onNose(x + 0.02 * Math.sin(i * 2.1) * (t < 0.1 || t > 0.9 ? 1 : 0), wayZ(x) + Z[i] * w, i % 6 === 0 ? -0.004 : 0.016 + (Math.abs(Z[i]) > 0.8 ? 0.004 : 0)); }, false);
  if (g.attributes.normal.getY(10) < 0) { K.flip(g); g.computeVertexNormals(); }
  M.add(shade(g, P, -1, 0, 0.3), paintMat(P), null, { name: 'stroke' });
}
function buildPainting(opts = {}) {
  const P = pick(opts), M = new K.Model('painting'), mats = { paint: paintMat(P), white: WHITE(), metal: METAL() }; nose(M, P);
  M.joint('brush'); for (const [g, m] of brush(P)) M.add(g, mats[m], 'brush'); M.bake();
  const tin = build({ ...opts, open: true }); tin.position.set(1.56, 0, -0.1); M.root.add(tin); tin.rotation.y = -0.25; M.root.userData.tin = tin; return M.root;
}
function animatePainting(group, t) {
  const M = group.userData.model, J = M.rest(), S = group.getObjectByName('stroke'), u = ((t + 1.3) / SWEEP % 1 + 1) % 1, k = K.ease(clamp((u - 0.12) / 0.45, 0, 1)), wipe = K.ease(clamp((u - 0.80) / 0.2, 0, 1));
  animate(group.userData.tin, t, { still: true });
  const row = 36, a = Math.round(wipe * NS), b = Math.round(k * NS); S.geometry.setDrawRange(a * row, Math.max(0, b - a) * row); S.visible = b > a;
  // down, across, up, and back over the top in an arc
  const back = K.ease(clamp((u - 0.62) / 0.38, 0, 1)), x = back > 0 ? mix(X1, X0, back) : mix(X0, X1, k), lift = Math.sin(Math.PI * back) * 0.3 + (u < 0.12 ? 0 : 0), p = onNose(x, wayZ(x), 0.03 + lift);
  J.brush.position.copy(p); J.brush.rotation.set(-0.45, 0, mix(0.55, 0.1, Math.sin(Math.PI * back)) + 0.06 * K.wave(t, 1.2));
}

export default {
  id: 'garage_paint_lime', label: 'Lime Paint', family: 'Garage',
  blurb: 'A squat tin brim-full of thick lime paint, with a loaded brush across the top and a splat underneath. Every Garage colour uses this same tin.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.62, 1.05], sensor: true, note: 'collect it by touching it' }],
  variants: ['lime', 'cherry', 'ocean', 'sunburst', 'bubblegum', 'midnight', 'chrome', 'galaxy', 'gold', 'pearl', 'grape'].map((k) => ({ label: PAINTS[k].label, opts: { paint: k } })),
  views: [{ label: 'In the field' }, { label: 'Painting', build: buildPainting, animate: animatePainting, hitbox: [] }],
  notes: 'build({ paint, finish }) covers all 11 garage_paint_<key> pieces: paint is a PAINTS key or any colour, finish is chrome, gold, galaxy or pearl. Node `spin` is the one the pickup code turns: use a slow spinRate (0.6) and bobAmp 0, because the tin stands in its splat. Lime is a little yellower here (#a4ec08, the game has #7ad83a) so that it stands off the grass. Named nodes: `spin`, `paint` (morphs 0 and 1 tip the pool), `drop` (falls from the brush).',
};
