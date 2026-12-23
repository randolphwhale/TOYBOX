import { THREE, Model, M, TAU, paint, picture, gearPts, lathe, smooth, spread, clamp, mix, sstep, rng } from '../worldkit.js';
// Moving Platform: a toy machine carriage. An enamelled deck on a yellow chassis, and through each side an axle with two big cogs that
// turn in arched wheel wells. Everything is laid out along the travel axis (+Z); `along: 'x'` turns the whole machine a quarter.
const TEAL = 0x25cfbf, FLOOR = 0x12bcab, DEEP = 0x137f86, YELLOW = 0xffcf1f, AMBER = 0xf7a51a, STEEL = 0xc3cee6, RUBBER = 0x343a63, LAMP = 0xffa01c, LAMP_OFF = 0xd8611a;
const TOP = 0.5, RIB = 1.36, WHITE = 0xffffff;

// ---------------------------------------------------------------- painted sheet: full-width strips that repeat every metre along U
const SH = 512, STRIP = { ribs: [0, 152], edge: [160, 208], skirt: [216, 280], tread: [288, 352], wall: [360, 404], belly: [412, 460], plain: [468, 512] };
const sv = (n, t) => { const [a, b] = STRIP[n]; return 1 - mix(b - 2, a + 2, clamp(t)) / SH; };
const sheet = () => paint('mp_sheet', 256, SH, 0, (g, w) => {
  const grad = (n, stops) => { const [a, b] = STRIP[n], q = g.createLinearGradient(0, a, 0, b); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, a - 4, w, b - a + 8); return [a, b]; };
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, SH);
  { // deck floor: pressed ribs that run the way the carriage travels, under one broad band of enamel sheen
    const [a, b] = grad('ribs', [[0, '#d6e6f6'], [0.2, '#e4f0fa'], [0.42, '#ffffff'], [0.56, '#ffffff'], [0.74, '#e2eef9'], [1, '#cddff2']]);
    for (let i = 0; i < 4; i++) { const x = i * 64; for (const [o, l, c] of [[20, 5, 'rgba(255,255,255,0.4)'], [25, 11, 'rgba(255,255,255,0.95)'], [36, 4, 'rgba(24,52,128,0.16)'], [40, 7, 'rgba(18,44,120,0.4)'], [47, 6, 'rgba(24,52,128,0.14)']]) { g.fillStyle = c; g.fillRect(x + o, a - 4, l, b - a + 8); } }
  }
  grad('edge', [[0, '#7f8fc4'], [0.22, '#a4b4dc'], [0.6, '#dbe5f5'], [1, '#eef4fb']]);
  { // skirt: pressed steel in thick paint, a bright upper lip, a rolled lower edge, one round rivet every half metre
    const [a, b] = grad('skirt', [[0, '#ffffff'], [0.12, '#ffffff'], [0.2, '#fff6dc'], [0.66, '#fff0cc'], [0.8, '#fbdca8'], [0.84, '#e6b283'], [1, '#f6d3a0']]);
    for (const x of [64, 192]) { const y = a + 28, r = g.createRadialGradient(x - 2, y - 3, 1, x, y, 9); g.fillStyle = 'rgba(150,72,28,0.5)'; g.beginPath(); g.arc(x + 1, y + 3, 10, 0, TAU); g.fill(); r.addColorStop(0, '#ffffff'); r.addColorStop(0.6, '#fff0cc'); r.addColorStop(1, '#eebf80'); g.fillStyle = r; g.beginPath(); g.arc(x, y, 8.5, 0, TAU); g.fill(); }
  }
  { // foot bars: a row of pressed grip slots, four to the metre
    const [a] = grad('tread', [[0, '#ffffff'], [0.5, '#fff3d6'], [1, '#ffe3b4']]);
    for (let i = 0; i < 4; i++) for (const [o, c] of [[2.5, 'rgba(255,255,255,1)'], [-1.5, 'rgba(160,84,16,0.55)'], [0, '#cf8420']]) { g.strokeStyle = c; g.lineWidth = 13; g.lineCap = 'round'; for (const x of [i * 64, i * 64 + 256]) { g.beginPath(); g.moveTo(x - 15, a + 32 + o); g.lineTo(x + 15, a + 32 + o); g.stroke(); } }
  }
  grad('wall', [[0, '#98a6d2'], [0.2, '#c4d0ea'], [0.5, '#f3f7fd'], [0.75, '#ffffff'], [1, '#cfdaf0']]);
  { const [a] = grad('belly', [[0, '#e6ebf7'], [1, '#d5ddf0']]); for (const x of [30, 158]) { g.fillStyle = 'rgba(24,36,100,0.3)'; g.fillRect(x, a + 0, 68, 48); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(x, a + 44, 68, 4); } }
});
const FACE = 0.94; // the cog's painted face, left; brushed steel, right
const cogArt = () => picture('mp_cog', 256, 128, (g) => {
  g.fillStyle = '#f2f5fc'; g.fillRect(0, 0, 256, 128); const R = rng(4);
  for (let i = 0; i < 40; i++) { g.fillStyle = R() < 0.5 ? 'rgba(50,64,120,0.10)' : 'rgba(255,255,255,0.5)'; g.fillRect(140, (R() * 128) | 0, 116, 2 + R() * 3); }
  const c = 64; g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(c, c);
  g.fillStyle = '#9aa6c8'; g.fillRect(-64, -64, 128, 128); // tooth tips sit a tone below the machined rim
  const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
  disc(50, '#5f6b98'); disc(48, '#ffffff'); disc(43, '#dfe6f6'); disc(38, '#8f9cc4');
  disc(36.5, '#c8d2ea');
  for (let i = 0; i < 5; i++) { g.save(); g.rotate(i / 5 * TAU); // five windows: easy to read as turning
    const win = (o, r0, r1, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r1, -o, o); g.arc(0, 0, r0, o * 0.86, -o * 0.86, true); g.closePath(); g.fill(); };
    win(0.45, 17, 35, '#ffffff'); win(0.4, 18.5, 33.5, '#2f3660'); win(0.34, 20, 27, '#454f82'); g.restore(); }
  g.restore();
});

// ---------------------------------------------------------------- small geometry tools: straight facets, so every bevel is a clean line of light
// inset a counter-clockwise [x, z] outline by d with mitred corners
function inset(P, d) {
  if (Math.abs(d) < 1e-6) return P; const n = P.length, E = P.map((p, i) => { const q = P[(i + 1) % n], x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z); return [p[0] - z / l * d, p[1] + x / l * d, x / l, z / l]; });
  return P.map((_, i) => { const a = E[(i - 1 + n) % n], b = E[i], den = a[2] * b[3] - a[3] * b[2]; if (Math.abs(den) < 1e-6) return [b[0], b[1]]; const t = ((b[0] - a[0]) * b[3] - (b[1] - a[1]) * b[2]) / den; return [a[0] + a[2] * t, a[1] + a[3] * t]; });
}
const tone = new THREE.Color();
class Soup { // triangles with their own strip and colour
  constructor() { this.p = []; this.u = []; this.c = []; }
  tri(a, b, c, ua, ub, uc, col) { const e = (q, s) => Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]) < 1e-5; if (e(a, b) || e(b, c) || e(a, c)) return; this.p.push(...a, ...b, ...c); this.u.push(...ua, ...ub, ...uc); tone.set(col); for (let i = 0; i < 3; i++) this.c.push(tone.r, tone.g, tone.b); }
  quad(a, b, c, d, ua, ub, uc, ud, col) { this.tri(a, b, c, ua, ub, uc, col); this.tri(a, c, d, ua, uc, ud, col); }
  geo(cos = 0.95) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return smooth(g, cos); }
}
// Outline [x, z] swept through a section [[inset, y, strip, colour], ...] from the bottom out, up and in; entry k paints the face up to k + 1.
// bottom / top: { strip, col, uv(x, z) } closes that end with a flat face.
function band(P, sec, { bottom, top, cos } = {}) {
  let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; ar += p[0] * q[1] - p[1] * q[0]; }); if (ar < 0) P = P.slice().reverse();
  const S = new Soup(), n = P.length, R = sec.map(([d, y]) => inset(P, d).map(([x, z]) => [x, y, z])), L = [0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; L.push(L[i] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  for (let j = 0; j < sec.length - 1; j++) { const [, , s = 'plain', col = WHITE] = sec[j], v0 = sv(s, 0), v1 = sv(s, 1); for (let i = 0; i < n; i++) { const k = (i + 1) % n, o = (L[i + 1] - L[i]) / 2, e = o > 0.15 && o < 0.45 ? 0.25 : 0; S.quad(R[j][k], R[j][i], R[j + 1][i], R[j + 1][k], [o + e, v0], [e - o, v0], [e - o, v1], [o + e, v1], col); } } // every side is painted from its own middle, so rivets stay even: a short side gets one, in the middle
  const cap = (r, f, up) => { let x = 0, z = 0; for (const q of r) { x += q[0] / n; z += q[2] / n; } const m = [x, r[0][1], z], uv = (q) => (f.uv ? f.uv(q[0], q[2]) : [q[0], sv(f.strip || 'plain', 0.5)]); for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; up ? S.tri(m, b, a, uv(m), uv(b), uv(a), f.col) : S.tri(m, a, b, uv(m), uv(a), uv(b), f.col); } };
  if (bottom) cap(R[0], bottom, false); if (top) cap(R[R.length - 1], top, true); return S.geo(cos);
}
const box = (X, Z, x = 0, z = 0) => [[x - X, z - Z], [x + X, z - Z], [x + X, z + Z], [x - X, z + Z]];
const cutBox = (X, Z, c) => [[-X + c, -Z], [X - c, -Z], [X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c]];
const clip = (P, a, b, lim) => { const o = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], dp = p[a] * b - lim, dq = q[a] * b - lim; if (dp <= 0) o.push(p); if (dp * dq < 0) { const t = dp / (dp - dq); o.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } }); return o; };
// Arched wheel guard: a flat bar bent over the cog, bevelled on its outer edges.
function guard(r0, r1, x0, x1, cy, foot, s) {
  const S = new Soup(), b = 0.022, sec = [[r0, x0], [r1, x0], [r1, x1 - b], [r1 - b, x1], [r0 + b, x1], [r0, x1 - b], [r0, x0]], paintAs = [['plain', AMBER], ['plain', YELLOW], ['plain', WHITE], ['skirt', YELLOW], ['plain', AMBER], ['plain', AMBER]], N = 9, a0 = Math.asin(clamp((foot - cy) / r1, -0.9, 0.9));
  const at = (i, [r, x]) => { const a = mix(a0, Math.PI - a0, i / N); return [s * x, cy + Math.sin(a) * r, Math.cos(a) * r]; };
  for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) { const [st, col] = paintAs[k], v0 = sv(st, st === 'skirt' ? 0.9 : 0), v1 = sv(st, st === 'skirt' ? 0.25 : 1), q = [at(i, sec[k]), at(i, sec[k + 1]), at(i + 1, sec[k + 1]), at(i + 1, sec[k])], uv = [[0.5, v0], [0.5, v1], [0.5, v1], [0.5, v0]]; s < 0 ? S.quad(q[3], q[2], q[1], q[0], uv[3], uv[2], uv[1], uv[0], col) : S.quad(...q, ...uv, col); }
  for (const i of [0, N]) for (let k = 1; k < 5; k++) { const a = at(i, sec[0]), p = at(i, sec[k]), q = at(i, sec[k + 1]), u = [0, sv('plain', 0.5)]; (i === 0) === (s < 0) ? S.tri(a, p, q, u, u, u, AMBER) : S.tri(a, q, p, u, u, u, AMBER); }
  return S.geo(0.9);
}
// Cog: flat faces with the painted picture, chamfered teeth. Axis X, centred.
const COG = 10;
function cog(R, T) {
  const S = new Soup(), P = gearPts(R, COG, R * 0.23), n = P.length, b = 0.024, k = (R - b) / R, h = T / 2, face = ([y, z]) => [0.25 + z / R / FACE * 0.235, 0.5 + y / R / FACE * 0.47], st = (t) => [0.6 + t * 0.35, 0.5], TIP = 0xe4eafa;
  for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], A = [a[0] * k, a[1] * k], D = [c[0] * k, c[1] * k], v = (q, x) => [x, q[0], q[1]], tip = i % 4 === 1;
    S.tri([h, 0, 0], v(A, h), v(D, h), face([0, 0]), face(A), face(D), WHITE); S.tri([-h, 0, 0], v(D, -h), v(A, -h), face([0, 0]), face(D), face(A), WHITE);
    S.quad(v(A, h), v(a, h - b), v(c, h - b), v(D, h), st(0), st(0), st(1), st(1), WHITE); S.quad(v(a, -h + b), v(A, -h), v(D, -h), v(c, -h + b), st(0), st(0), st(1), st(1), WHITE);
    S.quad(v(a, h - b), v(a, -h + b), v(c, -h + b), v(c, h - b), [0.6, 0.2], [0.95, 0.2], [0.95, 0.3], [0.6, 0.3], tip ? TIP : 0x9da9cc); }
  return S.geo(0.9);
}
// Turned part along X from x0 to x1: [[radius, x], ...], open ends allowed.
const turned = (prof, seg = 10) => { const g = lathe(prof, { seg, fillet: 0, steps: 1, cos: 0.75 }); g.rotateZ(-Math.PI / 2); return g; };
const steelUV = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.75, (u.getY(i) * 0.7) % 1); return g; };
const plainUV = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, sv('plain', 0.5)); return g; };

// ---------------------------------------------------------------- layout, shared by build, animate and the game
const sized = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2] ?? s[0])]; };
export function layout(opts = {}) {
  const [w, d] = sized(opts), along = opts.along || (w > d * 1.3 ? 'x' : 'z'), W = along === 'x' ? d : w, D = along === 'x' ? w : d, k = clamp(Math.min(W, D) / 2.6, 0.4, 1);
  const n = Math.max(1, Math.round(D / 3.4)), R = Math.min(0.46 * mix(0.35, 1, k), D / n / 2 - 0.06 - 0.46 * k - 0.175); return { along, W, D, k, R, cy: -0.06 - 0.07 * k, wells: spread(D, D / n).map((q) => q.x) };
}
const lit = () => M(LAMP, { kind: 'glow' }), dim = () => M(LAMP_OFF, { kind: 'gloss', reflect: 0.02, glow: 0.22 });

function build(opts = {}) {
  const { along, W, D, k, R, cy, wells } = layout(opts), m = new Model(), X = W / 2, Z = D / 2 - 0.06, c = 0.46 * k, body = m.node('carriage', [0, 0, 0], m.root, [0, along === 'x' ? Math.PI / 2 : 0, 0]);
  const enamel = M(WHITE, { tex: sheet(), kind: 'gloss', reflect: 0.02 }), steel = M(WHITE, { tex: cogArt(), kind: 'metal', reflect: 0.4 }), put = (g, o = {}) => m.add(g, enamel, { in: body, shade: (x, y, z, nx, ny) => 1 + 0.75 * Math.max(0, -ny), ...o });
  // --- deck: one plate with a raised frame, its ribbed floor 4 cm lower, divided by cross members on big sizes
  const fw = 0.27 * k, plate = cutBox(X - 0.05, Z - 0.05, c - 0.02), low = TOP - 0.04, inner = inset(plate, fw + 0.02);
  put(band(plate, [[0, 0.35, 'wall', TEAL], [0, TOP - 0.022, 'plain', 0x8ff5e6], [0.022, TOP, 'plain', TEAL], [fw, TOP, 'plain', 0x8ff5e6], [fw + 0.02, low, 'plain', DEEP], [fw + 0.021, low - 0.012]], { bottom: { col: DEEP }, top: { col: DEEP } }));
  const iw = (X - 0.05 - fw - 0.02) * 2, id = (Z - 0.05 - fw - 0.02) * 2, cx = spread(iw, 2.5), cz = spread(id, 2.5), beam = 0.11;
  for (const a of cx) for (const b of cz) {
    let P = inner; if (a.i) P = clip(P, 0, -1, -(a.x - a.p / 2 + beam)); if (a.i < a.n - 1) P = clip(P, 0, 1, a.x + a.p / 2 - beam); if (b.i) P = clip(P, 1, -1, -(b.x - b.p / 2 + beam)); if (b.i < b.n - 1) P = clip(P, 1, 1, b.x + b.p / 2 - beam);
    const e = 0.1 * k, zs = b.p / 2; put(band(P, [[0, low, 'edge', FLOOR], [e, low]], { top: { col: FLOOR, uv: (x, z) => [(x - a.x) / RIB + 0.5 + 0.013, sv('ribs', 0.5 - (z - b.x) / zs * 0.5)] } }), { ao: false });
    const bw = Math.min(1.32, a.p * 0.6) / 2, bd = Math.min(0.17, a.p * 0.115, b.p * 0.115), bow = 0.1 * k, slots = Math.max(2, Math.round(bw * 8)); // two foot bars across the way of travel, bowed towards the end they face
    for (const s of [1, -1]) { const zc = b.x + s * Math.min(b.p * 0.235, 0.62), y = (x) => -bow * (x / bw) ** 2 * s, bar = [[-bw, -bd + y(bw)], [0, -bd], [bw, -bd + y(bw)], [bw, bd + y(bw)], [0, bd], [-bw, bd + y(bw)]].map(([x, z]) => [x + a.x, z + zc]);
      put(band(bar, [[0, low - 0.01, 'plain', AMBER], [0, TOP - 0.018, 'plain', 0xfff0b0], [0.02, TOP]], { top: { col: YELLOW, uv: (x, z) => [(x - a.x) / bw * slots / 8 + (slots % 2 ? 0 : 0.125), sv('tread', clamp(0.5 - (z - zc - y(x - a.x)) / bd / 2))] } }), { ao: false }); }
  }
  const rail = (P) => put(band(P, [[0, low - 0.01, 'plain', TEAL], [0.02, TOP - 0.003, 'plain', TEAL]], { top: { col: TEAL } }), { ao: false });
  for (const a of cx) if (a.i) rail(box(beam, id / 2 + 0.012, a.x - a.p / 2)); for (const b of cz) if (b.i) for (const a of cx) { const x0 = a.i ? a.x - a.p / 2 + beam : -iw / 2 - 0.012, x1 = a.i < a.n - 1 ? a.x + a.p / 2 - beam : iw / 2 + 0.012; rail(box((x1 - x0) / 2, beam, (x0 + x1) / 2, b.x - b.p / 2)); }
  // --- chassis: a solid block fore, aft and between the wells, teal above, the yellow skirt proud of it below, a sunk belly plate
  const hw = R + 0.055, skirtTop = 0.215;
  const block = (z0, z1, cf, cb) => { const P = []; P.push(...(cb ? [[-X, z0 + c], [-X + c, z0], [X - c, z0], [X, z0 + c]] : [[-X, z0], [X, z0]]), ...(cf ? [[X, z1 - c], [X - c, z1], [-X + c, z1], [-X, z1 - c]] : [[X, z1], [-X, z1]]));
    const s = Math.min(0.2 * k, (z1 - z0) * 0.22); put(band(P, [[s + 0.03, 0.055, 'plain', DEEP], [s, 0, 'plain', AMBER], [0.022, 0, 'plain', AMBER], [0, 0.022, 'skirt', YELLOW], [0, skirtTop - 0.02, 'plain', 0xfff0b0], [0.02, skirtTop, 'plain', YELLOW], [0.03 + 0.045 * k, skirtTop, 'wall', TEAL], [0.03 + 0.045 * k, 0.37]], { bottom: { col: FLOOR, uv: (x, z) => [x, sv('belly', (z - z0) / (z1 - z0))] } })); };
  const cuts = [-Z, ...wells.flatMap((z) => [z - hw, z + hw]), Z]; for (let i = 0; i < cuts.length; i += 2) block(cuts[i], cuts[i + 1], i === cuts.length - 2, i === 0);
  for (const s of [1, -1]) { const bx = Math.min(X * 0.43, X - c - 0.12); put(band([[-bx, s * (Z - 0.02)], [bx, s * (Z - 0.02)], [bx - 0.05, s * (Z + 0.06)], [-bx + 0.05, s * (Z + 0.06)]], [[0.02, 0.035, 'plain', RUBBER], [0, 0.06, 'plain', RUBBER], [0, 0.155, 'plain', 0x565f92], [0.02, 0.18]], { bottom: { col: RUBBER }, top: { col: 0x565f92 } })); } // rubber buffers on the two ends that lead
  // --- running gear: guards, hangers, gear case, and the axle that turns
  const T = 0.2 * mix(0.6, 1, k), xg = X - 0.045 - T / 2 - 0.05 * k, ax = 0.085 * mix(0.6, 1, k);
  wells.forEach((z, i) => {
    for (const s of [1, -1]) { put(guard(R + 0.03, R + 0.03 + 0.05 + 0.045 * k, X - 0.045 - T - 0.02, X, cy, 0, s), { p: [0, 0, z] });
      const gt = cy + R + 0.08 + 0.045 * k; if (gt < 0.32) put(band(box(0.05, hw + 0.012, s * (X - 0.12), z), [[0, gt - 0.03, 'wall', TEAL], [0, 0.362]], { bottom: { col: DEEP } })); // small sizes: a cheek closes the well above the guard
      const xh = xg - T / 2 - 0.13 * k; put(band(box(0.06, 0.17 * k, s * xh, z), [[0, cy - 0.14 * k, 'plain', YELLOW], [0, 0.36, 'plain', YELLOW]], { bottom: { col: AMBER } })); }
    const g = 0.36 * Math.min(k, X / 1.5), r = 0.25 * k; put(plainUV(turned([[0, -g], [r - 0.03, -g], [r, -g + 0.03], [r, -0.07], [r + 0.035, -0.07], [r + 0.035, 0.07], [r, 0.07], [r, g - 0.03], [r - 0.03, g], [0, g]], 8)), { p: [0, cy + 0.02, z], tone: TEAL });
    const A = m.node('axle' + i, [0, cy, z], body), rod = { in: A, tone: STEEL, ao: false }; m.add(steelUV(turned([[ax, -xg], [ax, xg]], 8)), steel, rod);
    for (const s of [1, -1]) { m.add(cog(R, T), steel, { ...rod, p: [s * xg, 0, 0], shade: (x) => (x * s > 0 ? 1 : 0.8) }); const h = R * 0.27, g2 = steelUV(turned([[h, 0], [h, 0.035 * k], [h * 0.75, 0.07 * k], [0, 0.07 * k]], 8)); if (s < 0) g2.rotateY(Math.PI); m.add(g2, steel, { in: A, ao: false, tone: YELLOW, p: [s * (xg + T / 2 - 0.004), 0, 0], shade: 1.15 }); }
  });
  // --- a lamp standing in each cut corner
  const lr = 0.215 * k, lx = X - lr - 0.012, lz = Z - lr - 0.012 + 0.03; let q = 0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const O = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU; return [sx * lx + Math.cos(a) * lr * 1.06, sz * lz + Math.sin(a) * lr * 1.06]; });
    put(band(O, [[0.03, -0.03, 'plain', AMBER], [0, 0, 'skirt', YELLOW], [0, 0.4, 'plain', 0xfff0b0], [0.02, 0.42, 'plain', STEEL], [0.02, TOP - 0.02, 'plain', WHITE], [0.045 * k, TOP, 'plain', STEEL], [0.075 * k, TOP]], { bottom: { col: AMBER } }), { ao: true });
    const L = m.node('lamp' + q++, [sx * lx, TOP - 0.01, sz * lz], body), r = lr - 0.055 * k; m.add(lathe([[r, 0], [r, 0.05 * k], [r * 0.72, 0.125 * k], [0, 0.155 * k]], { seg: 8, fillet: 0.03 * k, steps: 1, cos: 0.3 }), lit(), { in: L, ao: false, shadow: false, shade: (x, y) => 0.82 + 0.75 * sstep(0.02 * k, 0.15 * k, y) }); }
  return m.done({ ground: false, ao: 0.32 });
}

// ---------------------------------------------------------------- what the game drives
// Roll the cogs: `metres` is the signed distance travelled so far (positive = towards +Z, or +X when along is 'x').
export function roll(g, metres, opts = {}) { const { R } = layout(opts); g.traverse((o) => { if (/^axle\d/.test(o.name)) o.rotation.x = metres / R; }); }
// Light the lamps: chase = null, all four steady (standing still); chase = 0..4 running number, the light runs round the corners.
export function light(g, chase = null) {
  for (let i = 0; i < 4; i++) { const L = g.getObjectByName('lamp' + i); if (!L) continue; const d = chase == null ? 0 : (((Math.floor(chase) - i) % 4) + 4) % 4, on = chase == null || d === 0 || d === 2;
    L.traverse((o) => { if (o.isMesh) o.material = on ? lit() : dim(); }); const p = chase == null ? 0 : chase - Math.floor(chase), s = chase != null && d === 0 ? 1.18 - 0.1 * p : 1; L.scale.set(s, s, s); }
}
export default {
  id: 'moving_platform', label: 'Moving Platform', family: 'Contraptions', size: [3, 0.5, 3], build, roll, light, layout,
  animate(g, t, opts = {}) { // there and back again, 6 m each way, as in the game: ease off, glide, ease in, short rest
    const u = ((t % 6) + 6) % 6, go = sstep(0, 2.4, u), back = sstep(3, 5.4, u), v = u % 3, moving = v > 0.12 && v < 2.28; roll(g, 6 * (go - back), opts); light(g, moving ? v * 6 : null);
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  palette: [{ key: 'body', label: 'Deck', design: '#25cfbf', shades: ['#12bcab', '#137f86', '#8ff5e6'] }, { key: 'trim', label: 'Chassis and foot bars', design: '#ffcf1f', shades: ['#f7a51a', '#fff0b0'] }, { key: 'lamp', label: 'Lamps', design: '#ffa01c', shades: ['#d8611a'] }],
  paletteKeeps: ['#c3cee6', '#343a63', '#565f92'],
  hitbox: (opts = {}) => { const [w, d] = sized(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid, stand on it. The cogs that show below it are harmless' }]; },
  notes: 'A toy machine carriage: a teal deck on a yellow chassis, with an axle right through it and two big steel cogs turning in arched guards. The teal deck, yellow skirt, two yellow bars, four orange corner lamps and the gears on an axle all come from Build 42. The cogs roll with the distance travelled and the lamps chase while it moves.',
};
