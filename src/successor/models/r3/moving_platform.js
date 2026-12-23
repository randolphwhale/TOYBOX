import { THREE, Model, M, TAU, paint, picture, gearPts, lathe, smooth, clamp, mix, sstep, rng } from '../worldkit.js';
// Moving Platform: a toy machine that glides through the air. An enamelled deck on an unbroken yellow skirt, and under it one big steel cog
// lying flat, like the drive of a cable car: its teeth run past below the skirt on every side, whichever way it travels, and it never looks like a wheel.
const TEAL = 0x25cfbf, FLOOR = 0x12bcab, DEEP = 0x137f86, BELLY = 0x18b8d8, YELLOW = 0xffcf1f, AMBER = 0xf7a51a, STEEL = 0xdbe4f7, LAMP = 0xffa01c, LAMP_OFF = 0xd8611a;
const TOP = 0.5, RIB = 1.36, PALE = 0xfff0b0, WHITE = 0xffffff;

// ---------------------------------------------------------------- painted sheet: full-width strips that repeat every metre along U
const SH = 512, STRIP = { ribs: [0, 152], skirt: [216, 280], tread: [288, 352], wall: [360, 404], plain: [468, 512] };
const sv = (n, t) => { const [a, b] = STRIP[n]; return 1 - mix(b - 2, a + 2, clamp(t)) / SH; };
const sheet = () => paint('mp_sheet', 256, SH, 0, (g, w) => {
  const grad = (n, stops) => { const [a, b] = STRIP[n], q = g.createLinearGradient(0, a, 0, b); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, a - 4, w, b - a + 8); return [a, b]; };
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, SH);
  { // deck floor: one calm sheet of enamel under a broad band of sheen, with a shallow pressed swage along the way of travel
    const [a, b] = grad('ribs', [[0, '#dcebf8'], [0.25, '#ecf5fc'], [0.44, '#ffffff'], [0.56, '#ffffff'], [0.76, '#eaf4fb'], [1, '#d6e7f6']]);
    g.lineCap = 'round'; for (const x of [64, 192]) for (const [o, l, c] of [[-7, 10, 'rgba(255,255,255,0.8)'], [3, 9, 'rgba(18,44,120,0.17)'], [0, 8, 'rgba(236,245,252,0.85)']]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x + o, a + 24); g.lineTo(x + o, b - 24); g.stroke(); } // they stop short of the rim: pressed metal, not boards
  }
  { // skirt: pressed steel in thick paint, a bright upper lip, a rolled lower edge, one round rivet every half metre
    const [a, b] = grad('skirt', [[0, '#ffffff'], [0.12, '#ffffff'], [0.2, '#fff6dc'], [0.66, '#fff0cc'], [0.8, '#fbdca8'], [0.84, '#e6b283'], [1, '#f6d3a0']]);
    for (const x of [64, 192]) { const y = a + 28, r = g.createRadialGradient(x - 2, y - 3, 1, x, y, 9); g.fillStyle = 'rgba(150,72,28,0.5)'; g.beginPath(); g.arc(x + 1, y + 3, 10, 0, TAU); g.fill(); r.addColorStop(0, '#ffffff'); r.addColorStop(0.6, '#fff0cc'); r.addColorStop(1, '#eebf80'); g.fillStyle = r; g.beginPath(); g.arc(x, y, 8.5, 0, TAU); g.fill(); }
  }
  grad('tread', [[0, '#fffdf2'], [0.45, '#ffffff'], [1, '#ffedc6']]); // foot bars: plain thick paint, a touch warmer towards one edge
  grad('wall', [[0, '#98a6d2'], [0.2, '#c4d0ea'], [0.5, '#f3f7fd'], [0.75, '#ffffff'], [1, '#cfdaf0']]);
});
// the cog's painted face, left; brushed steel, right
const cogArt = () => picture('mp_cog', 512, 256, (g) => {
  g.scale(2, 2);
  g.fillStyle = '#f2f5fc'; g.fillRect(0, 0, 256, 128); const R = rng(4);
  for (let i = 0; i < 40; i++) { g.fillStyle = R() < 0.5 ? 'rgba(50,64,120,0.10)' : 'rgba(255,255,255,0.5)'; g.fillRect(140, (R() * 128) | 0, 116, 2 + R() * 3); }
  const c = 64; g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(c, c);
  g.fillStyle = '#c3cde4'; g.fillRect(-64, -64, 128, 128); // tooth tips sit a tone below the machined rim
  const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
  disc(50, '#8390ba'); disc(48, '#ffffff'); disc(39, '#aab6d6'); disc(37.5, '#e9eefa');
  for (let i = 0; i < 5; i++) { g.save(); g.rotate(i / 5 * TAU); // five windows: easy to read as turning
    const win = (o, r0, r1, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r1, -o, o); g.arc(0, 0, r0, o * 0.86, -o * 0.86, true); g.closePath(); g.fill(); };
    win(0.45, 17, 35, '#ffffff'); win(0.4, 18.5, 33.5, '#39427a'); win(0.34, 20, 27, '#4d5994'); g.restore(); }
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
  for (let j = 0; j < sec.length - 1; j++) { const [, , s = 'plain', col = WHITE] = sec[j], v0 = sv(s, 0), v1 = sv(s, 1); for (let i = 0; i < n; i++) { const k = (i + 1) % n, o = (L[i + 1] - L[i]) / 2, e = o > 0.15 && (o < 0.45 || Math.abs((o + 0.5) % 0.5 - 0.25) < 0.08) ? 0.25 : 0; S.quad(R[j][k], R[j][i], R[j + 1][i], R[j + 1][k], [o + e, v0], [e - o, v0], [e - o, v1], [o + e, v1], col); } } // every side is painted from its own middle, so rivets stay even: a short side gets one, in the middle, and none is cut by a corner
  const cap = (r, f, up) => { let x = 0, z = 0; for (const q of r) { x += q[0] / n; z += q[2] / n; } const m = [x, r[0][1], z], uv = (q) => (f.uv ? f.uv(q[0], q[2]) : [q[0], sv(f.strip || 'plain', 0.5)]); for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; up ? S.tri(m, b, a, uv(m), uv(b), uv(a), f.col) : S.tri(m, a, b, uv(m), uv(a), uv(b), f.col); } };
  if (bottom) cap(R[0], bottom, false); if (top) cap(R[R.length - 1], top, true); return S.geo(cos);
}
const box = (X, Z, x = 0, z = 0) => [[x - X, z - Z], [x + X, z - Z], [x + X, z + Z], [x - X, z + Z]];
const cutBox = (X, Z, c) => [[-X + c, -Z], [X - c, -Z], [X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c]];
// The drive cog: lies flat, axis Y, centred. Painted picture on both faces, crisp chamfers, deep teeth.
function cog(R, T, N, dep) {
  const S = new Soup(), P = gearPts(R, N, dep).map(([x, z]) => { const a = -0.3 / N * TAU, c = Math.cos(a), q = Math.sin(a); return [x * c - z * q, x * q + z * c]; }), n = P.length, b = 0.026, k = (R - b) / R, h = T / 2, under = 0xb4cbff; // a tooth points exactly along +X, so neighbours can mesh
  const face = ([x, z]) => [0.25 + x / (R - dep) * 0.195, 0.5 + z / (R - dep) * 0.39], st = (t) => [0.6 + t * 0.35, 0.5], v = (q, y) => [q[0], y, q[1]];
  for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], A = [a[0] * k, a[1] * k], D = [c[0] * k, c[1] * k], j = i % 4;
    S.tri([0, h, 0], v(D, h), v(A, h), face([0, 0]), face(D), face(A), WHITE); S.tri([0, -h, 0], v(A, -h), v(D, -h), face([0, 0]), face(A), face(D), under);
    S.quad(v(D, h), v(c, h - b), v(a, h - b), v(A, h), st(0), st(0), st(1), st(1), WHITE); S.quad(v(A, -h), v(a, b - h), v(c, b - h), v(D, -h), st(0), st(0), st(1), st(1), WHITE);
    S.quad(v(a, h - b), v(c, h - b), v(c, b - h), v(a, b - h), [0.6, 0.2], [0.95, 0.2], [0.95, 0.3], [0.6, 0.3], j === 1 ? WHITE : j === 3 ? 0xb4c0e2 : 0x98a5cf); }
  return S.geo(0.9);
}
const steelUV = (g) => { g.attributes.uv.array.fill(0.75); return g; }; // one plain point of the steel
const plainUV = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, sv('plain', 0.5)); return g; };

// ---------------------------------------------------------------- layout, shared by build, animate and the game
const sized = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2] ?? s[0])]; };
export function layout(opts = {}) {
  const [w, d] = sized(opts), along = opts.along || (w > d * 1.3 ? 'x' : 'z'), W = along === 'x' ? d : w, D = along === 'x' ? w : d, k = clamp(Math.min(W, D) / 2.6, 0.4, 1);
  // one cog, or two meshing along a side longer than 5.1 m. The teeth stop 5 to 7 cm inside the edge, so nothing ever leaves the footprint
  const dep = 0.145 * mix(0.45, 1, k), nx = W > 5.1 ? 2 : 1, nz = D > 5.1 ? 2 : 1, fit = (half, n) => (n === 1 ? half : (half + (dep - 0.03) / 2) / 2), m = mix(0.05, 0.07, k), R = Math.min(fit(W / 2 - m, nx), fit(D / 2 - 0.06 - m, nz)), gap = 2 * R - dep + 0.03, at = (n) => (n === 1 ? [0] : [-gap / 2, gap / 2]);
  return { along, W, D, k, R, dep, T: 0.26 * mix(0.6, 1, k), teeth: 4 * Math.max(2, Math.round(R * 2.9)), cogs: at(nx).flatMap((x, i) => at(nz).map((z, j) => ({ x, z, dir: (i + j) % 2 ? -1 : 1 }))) };
}
const lit = () => M(LAMP, { kind: 'glow' }), dim = () => M(LAMP_OFF, { kind: 'gloss', reflect: 0.02, glow: 0.22 });

function build(opts = {}) {
  const { along, W, D, k, R, dep, T, teeth, cogs } = layout(opts), m = new Model(), X = W / 2, Z = D / 2 - 0.06, c = 0.36 * k, body = m.node('carriage', [0, 0, 0], m.root, [0, along === 'x' ? Math.PI / 2 : 0, 0]);
  const enamel = M(WHITE, { tex: sheet(), kind: 'gloss', reflect: 0.02 }), steel = M(WHITE, { tex: cogArt(), kind: 'metal', reflect: 0.5, glow: 0.07 }), put = (g, o = {}) => m.add(g, enamel, { in: body, shade: (x, y, z, nx, ny) => (ny < -0.95 ? 2.7 : 1), ...o });
  // --- deck: one plate with a raised rim: a crisp light bevel outside, one shaded step down inside, a quiet floor 4 cm lower
  const fw = 0.24 * k, plate = cutBox(X - 0.05, Z - 0.05, c - 0.02), low = TOP - 0.04, inner = inset(plate, fw + 0.02), iz = Z - 0.05 - fw - 0.02, ix = X - 0.05 - fw - 0.02;
  put(band(plate, [[0, 0.35, 'wall', TEAL], [0, TOP - 0.026, 'plain', 0x8ff5e6], [0.026, TOP, 'plain', TEAL], [fw, TOP, 'plain', DEEP], [fw + 0.035, low - 0.012]], { bottom: { col: DEEP } }));
  put(band(inner, [[-0.02, low - 0.012, 'plain', FLOOR], [-0.02, low]], { top: { col: FLOOR, uv: (x, z) => [x / (RIB * (X > 2.2 ? 2 : 1)) + 0.5, sv('ribs', 0.5 - z / iz * 0.5)] } }), { ao: false });
  if (D > 5.1) put(band(box(ix + 0.012, 0.11, 0, 0), [[0, low - 0.01, 'plain', DEEP], [0.03, TOP - 0.003]], { top: { col: TEAL } }), { ao: false }); // a cross member on a long deck
  const bw = Math.min(0.66 * Math.max(1, X / 2), ix * 0.7), bd = Math.min(0.165, iz * 0.17, bw * 0.3), bz = D > 5.1 ? iz - Math.min(0.75, iz * 0.35) : Math.min(iz * 0.47, 0.62); // two foot bars across the way of travel, one towards each end
  for (const s of [1, -1]) put(band(box(bw, bd, 0, s * bz), [[0, low - 0.01, 'plain', AMBER], [0, TOP - 0.02, 'plain', PALE], [0.026, TOP + 0.002]], { top: { col: YELLOW, uv: (x, z) => [x, sv('tread', clamp(0.5 - (z - s * bz) / bd / 2))] } }), { ao: false });
  // --- skirt: one unbroken yellow band with the teal wall above it, round all four sides, and a sunk belly plate
  const skirtTop = 0.215, s = 0.2 * k, P = [[-X, -Z + c], [-X + c, -Z], [X - c, -Z], [X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c]];
  put(band(P, [[s + 0.03, 0.055, 'plain', DEEP], [s, 0, 'plain', AMBER], [0.022, 0, 'plain', AMBER], [0, 0.022, 'skirt', YELLOW], [0, skirtTop - 0.02, 'plain', 0xfff0b0], [0.02, skirtTop, 'plain', YELLOW], [0.03 + 0.045 * k, skirtTop, 'wall', TEAL], [0.03 + 0.045 * k, 0.37]], { bottom: { col: BELLY, uv: (x, z) => [x, sv('plain', 0.5)] } }));
  // --- drive: a teal turntable under the belly carries the flat cog, a yellow hub cap holds it from below
  const cy = -0.05 - 0.04 * k - T / 2, up = (x, y, z, nx, ny) => (ny < -0.95 ? 4.2 : ny < -0.3 ? 1.8 : ny > 0.9 ? 0.7 : 1.4);
  cogs.forEach(({ x, z, dir }, i) => {
    const r = (R - dep) * 0.86; put(plainUV(lathe([[r, -0.045 - 0.04 * k], [r, 0.07]], { seg: 20, fillet: 0, steps: 1 })), { p: [x, 0, z], tone: DEEP });
    const A = m.node('axle' + i, [x, cy, z], body); A.userData.dir = dir; A.userData.rest = dir > 0 ? 0 : Math.PI / teeth; A.rotation.y = A.userData.rest;
    m.add(cog(R, T, teeth, dep), steel, { in: A, tone: STEEL, ao: false, shade: up });
    const h = (R - dep) * 0.27, d = 0.07 * mix(0.6, 1, k); m.add(steelUV(lathe([[0, -d], [h * 0.72, -d], [h, -d * 0.45], [h, 0.01]], { seg: 12, fillet: 0, steps: 1, cos: 0.75 })), steel, { in: A, tone: YELLOW, ao: false, p: [0, -T / 2, 0], shade: up });
  });
  // --- a lamp standing in each cut corner
  const lr = 0.15 * k + 0.012, lx = X - lr - 0.05, lz = Z - lr - 0.012 + 0.03; let q = 0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const O = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU; return [sx * lx + Math.cos(a) * lr * 1.06, sz * lz + Math.sin(a) * lr * 1.06]; });
    put(band(O, [[0.03, 0.006, 'plain', AMBER], [0, 0.036, 'skirt', YELLOW], [0, TOP - 0.05, 'plain', PALE], [0.022, TOP - 0.028, 'plain', AMBER], [0.05 * k, TOP - 0.028]], { bottom: { col: AMBER } }), { ao: true });
    const L = m.node('lamp' + q++, [sx * lx, TOP - 0.036, sz * lz], body), r = lr - 0.055 * k; m.add(lathe([[r, 0], [r, 0.055 * k], [r * 0.72, 0.125 * k], [0, 0.155 * k]], { seg: 8, fillet: 0.03 * k, steps: 1, cos: 0.3 }).rotateY(Math.PI / 8), lit(), { in: L, ao: false, shadow: false, shade: (x, y) => 0.82 + 0.75 * sstep(0.02 * k, 0.15 * k, y) }); }
  return m.done({ ground: false, ao: 0.32 });
}

// ---------------------------------------------------------------- what the game drives
// Turn the drive: `metres` is the distance travelled so far along the way it goes, in any direction (it may run backwards).
export function roll(g, metres, opts = {}) { const { R } = layout(opts); g.traverse((o) => { if (/^axle\d/.test(o.name)) o.rotation.y = o.userData.rest + o.userData.dir * metres / R; }); }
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
  palette: [{ key: 'body', label: 'Deck', design: '#25cfbf', shades: ['#12bcab', '#137f86', '#8ff5e6', '#18b8d8'] }, { key: 'trim', label: 'Chassis and foot bars', design: '#ffcf1f', shades: ['#f7a51a', '#fff0b0'] }, { key: 'lamp', label: 'Lamps', design: '#ffa01c', shades: ['#d8611a'] }],
  paletteKeeps: ['#dbe4f7'],
  hitbox: (opts = {}) => { const [w, d] = sized(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid, stand on it. The cog that shows below it is harmless' }]; },
  notes: 'A toy machine that glides through the air: a teal deck with an unbroken yellow skirt, and one big steel cog lying flat under it. The cog shows its teeth below the skirt from every side and turns with the distance travelled, so it reads as a flying machine that is driven and not as a cart. The teal deck, yellow skirt, two plain yellow bars, four orange corner lamps and the gears underneath all come from Build 42. Long and big ones carry two or four cogs that mesh.',
};
