import { Model, THREE, M, TAU, V3, paint, tint, css, mix, sstep, rng, extrude, tube, rectPts } from '../worldkit.js';
// Third round: a gas burner bolted to the ground. Eight-sided iron plate, red enamel housing with an air grille front and back, four iron
// braces that grip a steel nozzle with a notched, heat-stained lip, a brass gas pipe with a red valve wheel on one side, a warning lamp on the other.
import { steel } from './_h_metal.js';
import { addFlame, flicker, FLAME } from './_h_flame.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
const HEIGHT = 3.5, MOUTH = 0.525, D = { body: '#e2382a', iron: '#41445f', brass: '#f2b233', flame: FLAME };

// ------------------------------------------------------------------ one painted picture for the whole machine, in strips. Rows in pixels.
// Across: an eight-sided part shows columns 0..128 on the faces square to the axes and 128..256 on the slanted ones, corners at 0 and 128.
const S = 256, ROW = { plate: [0, 34], side: [34, 46], flange: [46, 58], body: [58, 106], barrel: [106, 126], lip: [126, 146], top: [146, 156], bore: [156, 182], brass: [182, 206], edge: [206, 212], iron: [212, 238], red: [238, 248], lens: [248, 256] };
const at = (u, row, k) => { const [a, b] = ROW[row]; return [u, 1 - mix(a + 0.7, b - 0.7, k) / S]; }; // k 0..1 down the strip
const down = (g, row, stops) => { const [a, b] = ROW[row], q = g.createLinearGradient(0, a, 0, b); for (const [k, c] of stops) q.addColorStop(k, c); g.fillStyle = q; g.fillRect(0, a, S, b - a); };
const strokes = (g, row, seed, n, cols, al) => { const [a, b] = ROW[row], R = rng(seed); g.save(); g.beginPath(); g.rect(0, a, S, b - a); g.clip();
  for (let i = 0; i < n; i++) { const x = R() * S, y = a + R() * (b - a), l = 18 + R() * 40, h = 1.2 + R() * 2.6; g.fillStyle = css(cols[i % cols.length], al * (0.6 + R() * 0.6)); for (const o of [-S, 0, S]) { g.beginPath(); g.ellipse(x + o, y, l, h, 0, 0, 7); g.fill(); } } g.restore(); };
const line = (g, x0, y0, x1, y1, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const corners = (g, row, dark, light) => { const [a, b] = ROW[row]; for (const x of [0, 128, 256]) { line(g, x - 8, a, x - 8, b, dark, 6); line(g, x + 8, a, x + 8, b, dark, 6); line(g, x, a, x, b, light, 9); line(g, x, a, x, b, light, 4); } };
function paintSkin(g, c) {
  const { body, iron, brass } = c, H = (x, l, s, h) => css(tint(x, l, s, h)); g.lineCap = 'butt';
  // iron plate: worn bright rim, shade under the housing
  down(g, 'plate', [[0, H(iron, 0.2, -0.02)], [0.07, H(iron, 0.13)], [0.12, css(iron)], [0.55, css(iron)], [0.8, H(iron, -0.1, 0.04, 0.03)], [1, H(iron, -0.18, 0.05, 0.04)]]); strokes(g, 'plate', 4, 16, [tint(iron, 0.14), tint(iron, -0.1, 0.05, 0.03)], 0.32); corners(g, 'plate', 'rgba(20,16,50,0.05)', 'rgba(235,235,255,0.13)');
  down(g, 'side', [[0, H(iron, 0.06)], [0.4, H(iron, -0.05)], [1, H(iron, -0.17, 0.04, 0.03)]]); corners(g, 'side', 'rgba(20,16,50,0.1)', 'rgba(235,235,255,0.2)');
  // red enamel: foot flange and sloping panels
  down(g, 'flange', [[0, H(body, 0.16, 0, 0.02)], [0.2, H(body, 0.05, 0, 0.01)], [0.5, css(body)], [1, H(body, -0.16, -0.02, -0.03)]]); corners(g, 'flange', 'rgba(90,0,50,0.12)', 'rgba(255,200,150,0.35)');
  down(g, 'body', [[0, H(body, -0.17, -0.04, -0.035)], [0.13, H(body, -0.05, 0, -0.01)], [0.26, H(body, 0.03, 0, 0.012)], [0.55, css(body)], [0.86, H(body, -0.06, 0, -0.012)], [0.93, H(body, -0.18, -0.04, -0.035)], [1, H(body, -0.22, -0.05, -0.04)]]); strokes(g, 'body', 9, 12, [tint(body, 0.1, 0, 0.02), tint(body, -0.09, 0, -0.025)], 0.3); corners(g, 'body', 'rgba(90,0,50,0.13)', 'rgba(255,170,96,0.34)');
  // steel coloured by heat: straw at the lip, then copper, violet, blue, and clean steel lower down
  down(g, 'lip', [[0, '#fff3c4'], [0.16, '#ffdc7c'], [0.36, '#f7a048'], [0.58, '#d9606a'], [0.8, '#9a5cc0'], [1, '#6a6cd4']]);
  down(g, 'barrel', [[0, '#4a4c84'], [0.25, '#7d8fdc'], [0.5, '#a9bfe6'], [0.8, '#c6d2e2'], [1, '#8790ac']]); strokes(g, 'barrel', 5, 8, [0xffffff, 0x5c6c9c], 0.2);
  down(g, 'top', [[0, '#fff0c0'], [0.3, '#f0c088'], [0.6, '#a87c80'], [1, '#54405a']]); down(g, 'bore', [[0, '#5a4256'], [0.3, '#382838'], [0.65, '#1f1722'], [1, '#17111b']]);
  // brass, painted round the pipe: sky above, dark belt, warm bounce below
  down(g, 'brass', [[0, H(brass, 0.12)], [0.16, H(brass, 0.24, 0, 0.012)], [0.3, H(brass, 0.08)], [0.46, css(brass)], [0.62, H(brass, -0.2, -0.05, -0.03)], [0.78, H(brass, -0.1, 0, -0.015)], [1, H(brass, 0.04)]]);
  down(g, 'edge', [[0, H(iron, 0.2)], [1, H(iron, 0.15)]]);
  down(g, 'iron', [[0, H(iron, 0.1)], [0.35, css(iron)], [1, H(iron, -0.12, 0.04, 0.03)]]); strokes(g, 'iron', 7, 12, [tint(iron, 0.12), tint(iron, -0.08, 0.04, 0.02)], 0.2);
  down(g, 'red', [[0, H(body, 0.18, 0, 0.02)], [0.4, css(body)], [1, H(body, -0.16, -0.02, -0.03)]]); down(g, 'lens', [[0, '#ff9a90'], [0.2, '#c4283c'], [0.6, '#a01834'], [1, '#6a0f30']]);
}
// how much each strip mirrors the sky: steel and brass a lot, enamel a little, iron barely, soot not at all
function paintGleam(g) { const v = { plate: 50, side: 45, flange: 70, body: 42, barrel: 220, lip: 120, top: 60, bore: 0, brass: 45, edge: 110, iron: 40, red: 60, lens: 75 }; for (const k in v) { g.fillStyle = `rgb(${v[k]},${v[k]},${v[k]})`; g.fillRect(0, ROW[k][0], S, ROW[k][1] - ROW[k][0]); } }
const mats = new Map();
function skin(c) {
  const key = c.body + c.iron + c.brass; if (mats.has(key)) return mats.get(key);
  const src = M(0xffffff, { kind: 'gloss', tex: paint('flameJet' + key, S, S, 0, (g) => paintSkin(g, c), { repeat: true }), rim: 0.28, offset: 0 }), m = src.clone(); // Material.copy drops the rim, so hand it over
  m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.userData = { ...src.userData };
  m.specularMap = paint('flameJetGleam', S, S, 0, paintGleam); m.envMap = steel().envMap; m.combine = THREE.MixOperation; m.reflectivity = 0.42; m.shininess = 60; m.specular.set(0xa8a8b0); mats.set(key, m); return m;
}

// ------------------------------------------------------------------ shapes. Big faces stay flat and the narrow bevels carry the bend.
const soup = (P, T) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return crisp(g); };
function crisp(g, cos = 0.35) {
  const p = g.attributes.position, n = p.count, F = [], N = new Float32Array(n * 3), by = new Map(), a = V3(), b = V3(), c = V3();
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); const f = b.clone().cross(c); F.push(f, f.clone().normalize()); for (let j = i; j < i + 3; j++) { const k = [p.getX(j), p.getY(j), p.getZ(j)].map((x) => Math.round(x * 5e3)).join(); (by.get(k) || by.set(k, []).get(k)).push(i / 3); } }
  for (let j = 0; j < n; j++) { const t = (j / 3) | 0, me = F[t * 2 + 1]; a.set(0, 0, 0); for (const q of by.get([p.getX(j), p.getY(j), p.getZ(j)].map((x) => Math.round(x * 5e3)).join())) if (F[q * 2 + 1].dot(me) > cos) a.add(F[q * 2]); a.normalize().toArray(N, j * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
const oct = (r, ch) => { ch = Math.min(ch, r * 0.2); const o = [], h = r * Math.tan(TAU / 16) - ch; for (let i = 0; i <= 8; i++) { const a = (i % 8) / 8 * TAU, s = Math.sin(a), c = Math.cos(a); for (const [q, u] of [[-h, 0.035], [h, 0.465]]) if (i < 8 || u < 0.1) o.push([s * r + c * q, c * r - s * q, i / 2 + u]); } return o; }; // [x, z, u], flat face to the front
const round = (seg, reps, turn = 0) => (r) => Array.from({ length: seg + 1 }, (_, i) => { const a = (i % seg) / seg * TAU + turn; return [Math.sin(a) * r, Math.cos(a) * r, i / seg * reps]; });
// bands: [r0, y0, r1, y1, strip, k0, k1], bottom to top on the outside; a radius of 0 closes to a point
function turned(bands, outline) {
  const P = [], T = [];
  for (const [r0, y0, r1, y1, row, k0, k1] of bands) { const A = outline(r0), B = outline(r1), put = (q, y, k) => { P.push(q[0], y, q[1]); T.push(...at(q[2], row, k)); };
    for (let i = 0; i < A.length - 1; i++) { if (r0 > 0) { put(A[i], y0, k0); put(A[i + 1], y0, k0); put(B[i + 1], y1, k1); } if (r1 > 0) { put(A[i], y0, k0); put(B[i + 1], y1, k1); put(B[i], y1, k1); } } }
  return soup(P, T);
}
// The nozzle's lip: eight broad teeth with a narrow gas slot between each two, like the cap of a burner.
function crown(R, r, y0, y1, dip, b = 0.014) {
  const P = [], T = [], quad = (q, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); T.push(...uv[i]); } }, STEP = [0.09, 0.365, 0.635, 0.91], K = 4; // where the edges of a tooth fall in its eighth
  const ang = (i) => (Math.floor(i / K) + STEP[((i % K) + K) % K]) / 8 * TAU, pt = (i, rr, y) => { const a = ang(i); return [Math.sin(a) * rr, y, Math.cos(a) * rr]; };
  const rows = (t) => { const k = (y) => 1 - (y - y0) / (y1 - y0); return [[R - b, y0, R, y0 + b, 'lip', 1, 0.86], [R, y0 + b, R, t - b, 'lip', 0.86, k(t - b)], [R, t - b, R - b, t, 'lip', k(t - b), k(t)], [R - b, t, r + b, t, 'top', 0, 0.75], [r + b, t, r, t - b, 'top', 0.75, 1], [r, t - b, r, y0, 'bore', 0, 0.35]]; };
  for (let i = 0; i < 8 * K; i++) { const l = i % K === K - 1;
    for (const [r0, h0, r1, h1, row, k0, k1] of rows(l ? y1 - dip : y1)) quad([pt(i, r0, h0), pt(i + 1, r0, h0), pt(i + 1, r1, h1), pt(i, r1, h1)], [at(0.1, row, k0), at(0.2, row, k0), at(0.2, row, k1), at(0.1, row, k1)]);
    if (l) for (const e of [i, i + 1]) { const lo = y1 - dip, q = [pt(e, R, lo - b), pt(e, r, lo - b), pt(e, r, y1 - b), pt(e, r + b, y1), pt(e, R - b, y1), pt(e, R, y1 - b)], uv = [0.7, 1, 0.9, 0.7, 0.4, 0.4].map((k) => at(0.1, 'top', k)), o = e !== i ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5]; quad(o.slice(0, 4).map((j) => q[j]), o.slice(0, 4).map((j) => uv[j])); quad([0, 3, 4, 5].map((j) => q[o[j]]), [0, 3, 4, 5].map((j) => uv[o[j]])); } }
  return soup(P, T);
}
// a flat cut plate: faces take one strip, every bevel and rim takes another
function plateUV(g, face, rim, w, h) { const p = g.attributes.position, uv = [], n = V3(), a = V3(), b = V3(), c = V3(); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
  for (const q of [a, b, c]) uv.push(...(Math.abs(n.z) > 0.9 ? at(q.x / w * 0.4 + 0.5, face, Math.min(1, Math.max(0, 1 - q.y / h))) : at(0.1, Math.abs(n.z) > 0.2 ? rim : face, 0.25))); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g, 0.5); }
// colours by height, for the things that shine by themselves: [[height share, colour], ...]
const lit = (g, stops, h, y0 = 0) => { const p = g.attributes.position, o = [], a = new THREE.Color(), b = new THREE.Color(); for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (p.getY(i) - y0) / h)); let j = 0; while (j < stops.length - 2 && k > stops[j + 1][0]) j++; a.set(stops[j][1]).lerp(b.set(stops[j + 1][1]), (k - stops[j][0]) / (stops[j + 1][0] - stops[j][0])); o.push(a.r, a.g, a.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(o, 3)); return g; };
// a round bar along points, painted along its girth so the light line stays on top
function bar(pts, r, row, { seg = 8, rings = 8, closed = false, up = V3(0, 1, 0) } = {}) { let g = tube(pts, r, r, { seg, rings, closed, caps: false, up }); g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, ...at(0.1, row, Math.min(1, Math.max(0, 0.5 - n.getY(i) * 0.48)))); return g; }

// ------------------------------------------------------------------ the machine
const LAMP = [0.565, 0.1, 0], PIPE = -0.575, SLOPE = { r0: 0.5, y0: 0.155, r1: 0.385, y1: 0.335 }, TILT = Math.atan2(SLOPE.r0 - SLOPE.r1, SLOPE.y1 - SLOPE.y0);
function build(opts = {}) {
  const m = new Model(), h = opts.height ?? HEIGHT, c = { ...D, ...(opts.palette || {}) }, K = skin(c), rig = m.node('machine'), add = (g, o = {}) => m.add(g, K, { in: rig, ...o }), O = (ch) => (r) => oct(r, ch);
  // plate and housing
  add(turned([[0, 0, 0.645, 0, 'side', 0.9, 1], [0.645, 0, 0.65, 0.076, 'side', 1, 0], [0.65, 0.076, 0.628, 0.096, 'plate', 0, 0.06], [0.628, 0.096, 0.44, 0.1, 'plate', 0.06, 1]], O(0.03)));
  add(turned([[0.51, 0.095, 0.51, 0.14, 'flange', 1, 0.3], [0.51, 0.14, SLOPE.r0 - 0.006, SLOPE.y0, 'flange', 0.25, 0], [SLOPE.r0 - 0.006, SLOPE.y0, SLOPE.r1, SLOPE.y1, 'body', 0.96, 0.1], [SLOPE.r1, SLOPE.y1, 0.365, 0.347, 'body', 0.3, 0.24], [0.365, 0.347, 0.27, 0.347, 'body', 0.1, 0]], O(0.016)));
  // nozzle: iron collar, steel barrel, notched lip, sooty bore with the brass injector at the bottom
  const R = round(24, 4);
  add(turned([[0.335, 0.34, 0.335, 0.368, 'iron', 0.5, 0.2], [0.335, 0.368, 0.323, 0.38, 'edge', 0.5, 0.1], [0.323, 0.38, 0.28, 0.38, 'iron', 0.6, 1], [0.298, 0.375, 0.286, 0.46, 'barrel', 1, 0], [0.254, 0.45, 0.215, 0.27, 'bore', 0.2, 0.9]], R));
  add(turned([[0.215, 0.27, 0, 0.27, 'bore', 0.9, 1]], R));
  add(turned([[0.28, 0.449, 0.336, 0.449, 'barrel', 0.1, 0]], R)); // the underside of the lip
  add(crown(0.348, 0.252, 0.448, 0.55, 0.034));
  add(turned([[0.075, 0.27, 0.06, 0.32, 'brass', 0.6, 0.3], [0.06, 0.32, 0, 0.335, 'brass', 0.2, 0.1]], round(8, 1)), { shade: 0.75 });
  // four braces grip the barrel under the lip
  const fin = plateUV(extrude([[0.42, 0], [0.605, 0], [0.605, 0.05], [0.575, 0.095], [0.415, 0.338], [0.29, 0.338], [0.29, 0.24]], 0.085, { bevel: 0.013, round: 0, bseg: 1 }), 'iron', 'edge', 0.3, 0.34);
  for (let i = 0; i < 4; i++) add(fin, { p: [0, 0.095, 0], r: [0, (i + 0.5) * TAU / 4 - TAU / 4, 0] });
  // eight bolts hold the plate down
  const bolt = turned([[0.044, 0, 0.037, 0.032, 'iron', 0.7, 0], [0.037, 0.032, 0, 0.034, 'edge', 0.6, 0.2]], round(6, 1));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; add(bolt, { p: [Math.sin(a) * 0.618, 0.096, Math.cos(a) * 0.618], r: [0, a, 0] }); }
  // air grilles, front and back
  const slot = [-0.084, 0, 0.084].map((x) => rectPts(0.046, 0.1, x, 0.081)), grille = plateUV(extrude(rectPts(0.286, 0.158, 0, 0.081), 0.036, { bevel: 0.01, round: 0, bseg: 1, holes: slot }), 'iron', 'edge', 0.26, 0.162);
  const back = plateUV(extrude(rectPts(0.24, 0.12, 0, 0.081), 0.008, { bevel: 0, round: 0 }), 'bore', 'bore', 0.2, 0.05);
  const glow = m.node('mouth', [0, 0, 0], rig), hot = M(0xffffff, { kind: 'glow' }), vents = [], ember = (x) => shadeOf(x, FLAME, c.flame);
  for (const s of [0, Math.PI]) { const o = { r: [-TILT, s, 0], p: [0, 0, 0] }, mid = 0.03, y = SLOPE.y0 + mid * Math.cos(TILT), rr = SLOPE.r0 - mid * Math.sin(TILT); o.p = [Math.sin(s) * rr, y, Math.cos(s) * rr]; add(grille, o); add(back, { ...o, ao: false }); vents.push({ ...o, p: [Math.sin(s) * (rr + 0.006), y, Math.cos(s) * (rr + 0.006)] }); }
  // gas supply: up through the plate, valve with its wheel, into the housing
  add(bar([[PIPE, 0.09, 0], [PIPE, 0.19, 0], [PIPE + 0.03, 0.235, 0], [-0.42, 0.25, 0]], 0.056, 'brass', { seg: 8, rings: 6, up: V3(0, 0, 1) }));
  const nut = turned([[0.085, 0, 0.085, 0.04, 'brass', 0.75, 0.35], [0.085, 0.04, 0.072, 0.052, 'brass', 0.2, 0.15], [0.072, 0.052, 0.04, 0.052, 'brass', 0.3, 0.4]], round(6, 1));
  add(nut, { p: [PIPE, 0.096, 0] }); add(nut, { p: [-0.43, 0.25, 0], r: [0, 0, Math.PI / 2] });
  add(turned([[0.03, 0, 0.024, 0.12, 'barrel', 0.9, 0.5], [0.024, 0.12, 0.034, 0.12, 'iron', 0.8, 0.6], [0.034, 0.12, 0.034, 0.15, 'iron', 0.5, 0.2], [0.034, 0.15, 0, 0.158, 'edge', 0.5, 0]], round(8, 1)), { p: [PIPE + 0.01, 0.22, 0] });
  const W = 0.1; add(bar(Array.from({ length: 12 }, (_, i) => [Math.sin(i / 12 * TAU) * W, 0, Math.cos(i / 12 * TAU) * W]), 0.02, 'red', { seg: 6, rings: 12, closed: true }), { p: [PIPE + 0.01, 0.355, 0] });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; add(bar([[Math.sin(a) * 0.02, 0, Math.cos(a) * 0.02], [Math.sin(a) * W, 0, Math.cos(a) * W]], 0.014, 'red', { seg: 4, rings: 1 }), { p: [PIPE + 0.01, 0.355, 0] }); }
  // warning lamp in an iron cup; the lit lens is its own node
  add(turned([[0.095, 0, 0.088, 0.064, 'iron', 0.8, 0.1], [0.088, 0.062, 0.092, 0.062, 'brass', 0.7, 0.65], [0.092, 0.062, 0.092, 0.08, 'brass', 0.5, 0.25], [0.092, 0.08, 0.084, 0.09, 'brass', 0.2, 0.1], [0.084, 0.09, 0.05, 0.08, 'brass', 0.6, 0.7]], round(12, 2)), { p: [LAMP[0] - 0.005, LAMP[1] - 0.005, 0] });
  const dome = (r) => { const b = []; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI / 2, e = (i + 1) / 4 * Math.PI / 2; b.push([Math.cos(a) * r, Math.sin(a) * r * 1.15, i === 3 ? 0 : Math.cos(e) * r, Math.sin(e) * r * 1.15, 'lens', 1 - i / 4, 1 - (i + 1) / 4]); } return turned(b, round(12, 1)); };
  add(dome(0.072), { p: [LAMP[0] - 0.005, LAMP[1] + 0.08, 0], ao: false });
  const lamp = m.node('lamp', [LAMP[0] - 0.005, LAMP[1] + 0.08, 0], rig); m.add(lit(dome(0.079), [[0, 0xff1f1a], [0.45, 0xff3a26], [1, 0xffe0b0]], 0.09), M(0xffffff, { kind: 'glow' }), { in: lamp, ao: false, shadow: false });
  // what glows while it burns: the bottom of the bore and the slots of the grilles
  m.add(lit(turned([[0.252, 0.5, 0.17, 0.51, 'bore', 0, 0], [0.17, 0.51, 0, 0.512, 'bore', 0, 0]], round(16, 1)), [[0, ember('#ff7a12')], [1, ember('#ffd23c')]], 0.0115, 0.5), hot, { in: glow, ao: false, shadow: false });
  for (const q of vents) m.add(lit(plateUV(extrude(rectPts(0.24, 0.112, 0, 0.081), 0.004, { bevel: 0, round: 0 }), 'bore', 'bore', 1, 1), [[0, ember('#ff5a10')], [1, ember('#ffd23c')]], 0.14), hot, { ...q, in: glow, ao: false, shadow: false });
  addFlame(m, { p: [0, MOUTH, 0], r: 0.58, h: h + 0.2, full: 1, parent: rig, colour: c.flame });
  const g = m.done({ ao: 0.42 }), s = opts.state || 'on';
  g.getObjectByName('flame').userData.h = h; pose(g, { on: s === 'on' || s === 'timed', warn: s === 'warn', t: 0.6 }); return g;
}
// The one place that turns timer state into a look. grow 0..1 = how far the column has shot up; the warning is the same flame, small and coughing.
export function pose(group, { on, warn, grow = 1, t }) {
  const f = group.getObjectByName('flame'), H = f.userData.h, lit = !!on && grow > 0.01; f.visible = lit || !!warn;
  const cough = 0.24 + 0.07 * Math.sin(t / 2.4 * TAU * 9); on ? flicker(f, t, 0.6 + 0.4 * grow, grow) : flicker(f, t, 0.55, cough * HEIGHT / H);
  group.getObjectByName('lamp').visible = warn && !on ? Math.floor(t * 10 + 1e-4) % 2 === 0 : !!on; group.getObjectByName('mouth').visible = f.visible;
  // the whole burner rattles while it coughs and ducks under the kick when the fire shoots up (or cuts out)
  const y = on ? 1 - 0.09 * Math.sin(Math.PI * Math.min(1, grow)) : warn ? 1 + 0.022 * Math.sin(t / 2.4 * TAU * 27) : 1, x = 1 + (1 - y) * 0.35; group.getObjectByName('machine').scale.set(x, y, x);
}
export default {
  id: 'flame_jet', label: 'Flame Jet', family: 'Hazards', size: [1.4, 0.55, 1.4], build,
  animate(group, t, opts = {}) {
    group.getObjectByName('flame').userData.h = opts.height ?? HEIGHT;
    if (opts.state === 'timed') { const k = ((t % 4.8) + 4.8) % 4.8, on = k > 2.4, q = k - 2.4; // 2.4 s rest (last 0.6 s sputter), 2.4 s fire
      return pose(group, { on, warn: !on && k > 1.8, grow: on ? sstep(-0.04, 0.16, q) * (1 - sstep(2.2, 2.4, q)) : 0, t }); }
    const s = opts.state || 'on'; pose(group, { on: s === 'on', warn: s === 'warn', t });
  },
  palette: [{ key: 'body', label: 'Housing', design: D.body }, { key: 'iron', label: 'Iron', design: D.iron }, { key: 'brass', label: 'Pipe', design: D.brass }, { key: 'flame', label: 'Fire', design: D.flame }],
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Warning sputter', opts: { state: 'warn' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'Timed loop', opts: { state: 'timed' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.68, 0.1], pos: [0, 0, 0], note: 'base plate, solid' }, { type: 'cylinder', size: [0.5, 0.36], pos: [0, 0, 0], note: 'housing and braces, solid; the lamp and the valve beside it are only for show' }, { type: 'cylinder', size: [0.36, 0.55], pos: [0, 0, 0], note: 'nozzle, solid, can be stood on while the fire is out' },
    ...((o.state || 'on') === 'on' ? [{ type: 'cylinder', size: [0.58, (o.height ?? HEIGHT) * 0.6], pos: [0, 0.55, 0], sensor: true, hurts: true, note: 'fire, only while it burns' }, { type: 'cylinder', size: [0.32, (o.height ?? HEIGHT) * 0.28], pos: [0, 0.55 + (o.height ?? HEIGHT) * 0.6, 0], sensor: true, hurts: true, note: 'its tip' }] : [])],
  notes: 'A gas burner bolted to the ground: an eight-sided iron plate, a red housing with air grilles, and a steel nozzle whose lip is coloured by heat. A brass pipe with a valve wheel feeds it, and a red lamp on the other side blinks while it coughs its warning. The burner is solid and safe to stand on while the fire is out.',
};
