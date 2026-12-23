import { Model, THREE, M, TAU, V3, paint, tint, css, mix, sstep, rng } from '../worldkit.js';
// Third round: a gas burner bolted to the ground. Three ideas and nothing else: a big red enamel housing, a wide steel nozzle with a
// notched, heat-stained lip, and two fat warning lamps that stand clear of the housing, so one is in view from every side.
import { steel } from './_hazards_metal.js';
import { addFlame, flicker, FLAME } from './_hazards_flame.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
const HEIGHT = 3.5, MOUTH = 0.49, D = { body: '#e2382a', iron: '#41445f', brass: '#f2b233', flame: FLAME };

// ------------------------------------------------------------------ one painted picture for the whole machine, in strips. Rows in pixels.
// Across: an eight-sided part shows columns 0..128 on the faces square to the axes and 128..256 on the slanted ones, corners at 0 and 128.
const S = 256, ROW = { plate: [0, 28], side: [28, 40], flange: [40, 52], body: [52, 100], barrel: [100, 128], lip: [128, 150], top: [150, 158], bore: [158, 176], brass: [176, 188], edge: [188, 192], iron: [192, 202], lens: [202, 216], vent: [216, 256] };
const SLOTS = [-0.29, 0, 0.29], VENT = 96; // the air vent is a little picture of its own, this many pixels wide
const at = (u, row, k) => { const [a, b] = ROW[row]; return [u, 1 - mix(a + 0.7, b - 0.7, k) / S]; }; // k 0..1 down the strip
const down = (g, row, stops) => { const [a, b] = ROW[row], q = g.createLinearGradient(0, a, 0, b); for (const [k, c] of stops) q.addColorStop(k, c); g.fillStyle = q; g.fillRect(0, a, S, b - a); };
const strokes = (g, row, seed, n, cols, al) => { const [a, b] = ROW[row], R = rng(seed); g.save(); g.beginPath(); g.rect(0, a, S, b - a); g.clip();
  for (let i = 0; i < n; i++) { const x = R() * S, y = a + R() * (b - a), l = 18 + R() * 40, h = 1.2 + R() * 2.6; g.fillStyle = css(cols[i % cols.length], al * (0.6 + R() * 0.6)); for (const o of [-S, 0, S]) { g.beginPath(); g.ellipse(x + o, y, l, h, 0, 0, 7); g.fill(); } } g.restore(); };
const line = (g, x0, y0, x1, y1, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const corners = (g, row, dark, light) => { const [a, b] = ROW[row]; for (const x of [0, 128, 256]) { line(g, x - 8, a, x - 8, b, dark, 6); line(g, x + 8, a, x + 8, b, dark, 6); line(g, x, a, x, b, light, 9); line(g, x, a, x, b, light, 4); } };
function paintSkin(g, c) {
  const { body, iron, brass } = c, H = (x, l, s, h) => css(tint(x, l, s, h)); g.lineCap = 'butt';
  // iron plate: worn bright rim, shade under the housing
  down(g, 'plate', [[0, H(iron, 0.2, -0.02)], [0.07, H(iron, 0.13)], [0.12, css(iron)], [0.55, css(iron)], [0.8, H(iron, -0.1, 0.04, 0.03)], [1, H(iron, -0.18, 0.05, 0.04)]]); strokes(g, 'plate', 4, 9, [tint(iron, 0.1), tint(iron, -0.07, 0.05, 0.03)], 0.24); corners(g, 'plate', 'rgba(20,16,50,0.05)', 'rgba(235,235,255,0.13)');
  down(g, 'side', [[0, H(iron, 0.06)], [0.4, H(iron, -0.05)], [1, H(iron, -0.17, 0.04, 0.03)]]); corners(g, 'side', 'rgba(20,16,50,0.1)', 'rgba(235,235,255,0.2)');
  // red enamel: foot flange and sloping panels
  down(g, 'flange', [[0, H(body, 0.16, 0, 0.02)], [0.2, H(body, 0.05, 0, 0.01)], [0.5, css(body)], [1, H(body, -0.16, -0.02, -0.03)]]); corners(g, 'flange', 'rgba(90,0,50,0.12)', 'rgba(255,200,150,0.35)');
  down(g, 'body', [[0, H(body, -0.17, -0.04, -0.035)], [0.13, H(body, -0.05, 0, -0.01)], [0.26, H(body, 0.03, 0, 0.012)], [0.55, css(body)], [0.86, H(body, -0.06, 0, -0.012)], [0.93, H(body, -0.18, -0.04, -0.035)], [1, H(body, -0.22, -0.05, -0.04)]]); strokes(g, 'body', 9, 9, [tint(body, 0.1, 0, 0.02), tint(body, -0.09, 0, -0.025)], 0.2); corners(g, 'body', 'rgba(90,0,50,0.13)', 'rgba(255,170,96,0.34)');
  // clean steel, coloured by heat at the lip alone: straw, copper, violet, blue, steel
  down(g, 'lip', [[0, '#fff8dc'], [0.14, '#ffe08a'], [0.32, '#f2a65e'], [0.47, '#c9748c'], [0.6, '#8f7ad0'], [0.76, '#9db4ea'], [1, '#c4d4ea']]);
  down(g, 'barrel', [[0, '#6470a8'], [0.2, '#9db2de'], [0.4, '#d3dff0'], [0.62, '#ffffff'], [0.8, '#c6d2e6'], [1, '#7d88ac']]); strokes(g, 'barrel', 5, 8, [0xffffff, 0x5c6c9c], 0.16);
  down(g, 'top', [[0, '#fff3cc'], [0.35, '#f0c896'], [0.7, '#a87c80'], [1, '#54405a']]); down(g, 'bore', [[0, '#5a4256'], [0.3, '#382838'], [0.65, '#1f1722'], [1, '#17111b']]);
  // brass, painted round the pipe: sky above, dark belt, warm bounce below
  down(g, 'brass', [[0, H(brass, 0.12)], [0.16, H(brass, 0.24, 0, 0.012)], [0.3, H(brass, 0.08)], [0.46, css(brass)], [0.62, H(brass, -0.2, -0.05, -0.03)], [0.78, H(brass, -0.1, 0, -0.015)], [1, H(brass, 0.04)]]);
  down(g, 'edge', [[0, H(iron, 0.2)], [1, H(iron, 0.15)]]);
  down(g, 'iron', [[0, H(iron, 0.1)], [0.35, css(iron)], [1, H(iron, -0.12, 0.04, 0.03)]]); strokes(g, 'iron', 7, 12, [tint(iron, 0.12), tint(iron, -0.08, 0.04, 0.02)], 0.2);
  // amber glass, unlit: ribbed like a beacon, a deep foot, a bright band where the sky sits, a warm crown
  down(g, 'lens', [[0, '#ffc23a'], [0.3, '#ffa526'], [0.65, '#f8861a'], [1, '#b9480f']]);
  for (let i = 0; i < 6; i++) { const x = (i + 0.5) * S / 6; g.fillStyle = 'rgba(176,62,8,0.28)'; g.fillRect(x - 6, ROW.lens[0], 12, 14); g.fillStyle = 'rgba(255,240,180,0.6)'; g.fillRect(x + 6, ROW.lens[0], 7, 14); }
  // air vent: an iron frame round three deep slots
  const y = ROW.vent[0]; down(g, 'vent', [[0, H(iron, 0.17)], [0.12, H(iron, 0.05)], [0.8, css(iron)], [1, H(iron, -0.1, 0.04, 0.03)]]);
  for (const x of SLOTS) { const w = 20, l = (x + 0.5) * VENT - w / 2; g.fillStyle = H(iron, 0.24); g.fillRect(l - 2, y + 7, w + 4, 28); g.fillStyle = H(iron, -0.13, 0.05, 0.04); g.fillRect(l - 2, y + 5, w + 4, 27); g.fillStyle = '#1f1722'; g.fillRect(l, y + 8, w, 24); }
}
// how much each strip mirrors the sky: steel and brass a lot, enamel a little, iron barely, soot not at all
function paintGleam(g) { const v = { plate: 50, side: 45, flange: 70, body: 42, barrel: 215, lip: 130, top: 60, bore: 0, brass: 45, edge: 110, iron: 40, lens: 60, vent: 25 }; for (const k in v) { g.fillStyle = `rgb(${v[k]},${v[k]},${v[k]})`; g.fillRect(0, ROW[k][0], S, ROW[k][1] - ROW[k][0]); } }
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
const TEETH = 6, oct = (r, ch) => { ch = Math.min(ch, r * 0.2); const o = [], h = r * Math.tan(TAU / 16) - ch; for (let i = 0; i <= 8; i++) { const a = (i % 8) / 8 * TAU, s = Math.sin(a), c = Math.cos(a); for (const [q, u] of [[-h, 0.035], [h, 0.465]]) if (i < 8 || u < 0.1) o.push([s * r + c * q, c * r - s * q, i / 2 + u]); } return o; }; // [x, z, u], flat face to the front
const round = (seg, reps, turn = 0) => (r) => Array.from({ length: seg + 1 }, (_, i) => { const a = (i % seg) / seg * TAU + turn; return [Math.sin(a) * r, Math.cos(a) * r, i / seg * reps]; });
// bands: [r0, y0, r1, y1, strip, k0, k1], bottom to top on the outside; a radius of 0 closes to a point
function turned(bands, outline) {
  const P = [], T = [];
  for (const [r0, y0, r1, y1, row, k0, k1] of bands) { const A = outline(r0), B = outline(r1), put = (q, y, k) => { P.push(q[0], y, q[1]); T.push(...at(q[2], row, k)); };
    for (let i = 0; i < A.length - 1; i++) { if (r0 > 0) { put(A[i], y0, k0); put(A[i + 1], y0, k0); put(B[i + 1], y1, k1); } if (r1 > 0) { put(A[i], y0, k0); put(B[i + 1], y1, k1); put(B[i], y1, k1); } } }
  return soup(P, T);
}
// The nozzle's lip: six broad teeth with a narrow gas slot between each two, like the cap of a burner.
function crown(R, r, y0, y1, dip, b = 0.014) {
  const P = [], T = [], quad = (q, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); T.push(...uv[i]); } }, STEP = [0.08, 0.36, 0.64, 0.92], K = 4; // where the edges of a tooth fall in its share
  const ang = (i) => (Math.floor(i / K) + STEP[((i % K) + K) % K]) / TEETH * TAU, pt = (i, rr, y) => { const a = ang(i); return [Math.sin(a) * rr, y, Math.cos(a) * rr]; };
  const rows = (t) => { const k = (y) => 1 - (y - y0) / (y1 - y0); return [[R - b, y0, R, y0 + b, 'lip', 1, 0.86], [R, y0 + b, R, t - b, 'lip', 0.86, k(t - b)], [R, t - b, R - b, t, 'lip', k(t - b), k(t)], [R - b, t, r + b, t, 'top', 0, 0.75], [r + b, t, r, t - b, 'top', 0.75, 1], [r, t - b, r, y0, 'bore', 0, 0.35]]; };
  for (let i = 0; i < TEETH * K; i++) { const l = i % K === K - 1;
    for (const [r0, h0, r1, h1, row, k0, k1] of rows(l ? y1 - dip : y1)) quad([pt(i, r0, h0), pt(i + 1, r0, h0), pt(i + 1, r1, h1), pt(i, r1, h1)], [at(0.1, row, k0), at(0.2, row, k0), at(0.2, row, k1), at(0.1, row, k1)]);
    if (l) for (const e of [i, i + 1]) { const lo = y1 - dip, q = [pt(e, R, lo - b), pt(e, r, lo - b), pt(e, r, y1 - b), pt(e, r + b, y1), pt(e, R - b, y1), pt(e, R, y1 - b)], uv = [0.7, 1, 0.9, 0.7, 0.4, 0.4].map((k) => at(0.1, 'top', k)), o = e !== i ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5]; quad(o.slice(0, 4).map((j) => q[j]), o.slice(0, 4).map((j) => uv[j])); quad([0, 3, 4, 5].map((j) => q[o[j]]), [0, 3, 4, 5].map((j) => uv[o[j]])); } }
  return soup(P, T);
}
// a thin plate facing +Z with a chamfered rim; the face shows the vent picture
function ventPlate(w, h, d, b) {
  const P = [], T = [], q = (v, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[i]); T.push(...uv[i]); } }, U = VENT / S, ring = (x, y, z) => [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], A = ring(w / 2, h / 2, 0), B = ring(w / 2, h / 2, d - b), F = ring(w / 2 - b, h / 2 - b, d);
  q(F, [at(0, 'vent', 1), at(U, 'vent', 1), at(U, 'vent', 0), at(0, 'vent', 0)]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q([A[i], A[j], B[j], B[i]], [1, 1, 0.4, 0.4].map((k) => at(0.1, 'iron', k))); q([B[i], B[j], F[j], F[i]], [1, 1, 0, 0].map((k) => at(0.1, 'edge', k))); }
  return soup(P, T);
}
// colours by height, for the things that shine by themselves: [[height share, colour], ...]
const lit = (g, stops, h, y0 = 0) => { const p = g.attributes.position, o = [], a = new THREE.Color(), b = new THREE.Color(); for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (p.getY(i) - y0) / h)); let j = 0; while (j < stops.length - 2 && k > stops[j + 1][0]) j++; a.set(stops[j][1]).lerp(b.set(stops[j + 1][1]), (k - stops[j][0]) / (stops[j + 1][0] - stops[j][0])); o.push(a.r, a.g, a.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(o, 3)); return g; };
// ------------------------------------------------------------------ the machine
const LAMP = 0.585, LENS = 0.207, SLOPE = { r0: 0.545, y0: 0.13, r1: 0.43, y1: 0.292 }, TILT = Math.atan2(SLOPE.r0 - SLOPE.r1, SLOPE.y1 - SLOPE.y0);
function build(opts = {}) {
  const m = new Model(), h = opts.height ?? HEIGHT, c = { ...D, ...(opts.palette || {}) }, K = skin(c), rig = m.node('machine'), add = (g, o = {}) => m.add(g, K, { in: rig, ...o }), O = (ch) => (r) => oct(r, ch);
  // plate and housing
  add(turned([[0, 0, 0.645, 0, 'side', 0.9, 1], [0.645, 0, 0.65, 0.05, 'side', 1, 0], [0.65, 0.05, 0.632, 0.068, 'plate', 0, 0.06], [0.632, 0.068, 0.5, 0.07, 'plate', 0.06, 1]], O(0.03)));
  add(turned([[0.56, 0.066, 0.56, 0.112, 'flange', 1, 0.3], [0.56, 0.112, SLOPE.r0, SLOPE.y0, 'flange', 0.25, 0], [SLOPE.r0, SLOPE.y0, SLOPE.r1, SLOPE.y1, 'body', 0.96, 0.1], [SLOPE.r1, SLOPE.y1, 0.408, 0.306, 'body', 0.3, 0.24], [0.408, 0.306, 0.32, 0.306, 'body', 0.1, 0]], O(0.016)));
  // nozzle: brass seat, steel barrel that flares, notched lip, sooty bore
  const R = round(24, 4);
  add(turned([[0.372, 0.3, 0.372, 0.328, 'brass', 0.75, 0.3], [0.372, 0.328, 0.36, 0.34, 'brass', 0.2, 0.1], [0.36, 0.34, 0.32, 0.34, 'brass', 0.4, 0.9], ], R));
  add(turned([[0.334, 0.338, 0.322, 0.4, 'barrel', 1, 0.45], [0.322, 0.4, 0.35, 0.445, 'barrel', 0.45, 0], [0.35, 0.445, 0.386, 0.449, 'barrel', 0.1, 0]], R), { ao: false });
  add(turned([[0.282, 0.46, 0.24, 0.3, 'bore', 0.2, 0.9], [0.24, 0.3, 0, 0.3, 'bore', 0.9, 1]], round(12, 4)), { ao: false });
  add(crown(0.395, 0.28, 0.448, 0.55, 0.04));
  // four bolts hold the plate down
  const bolt = turned([[0.052, 0, 0.044, 0.034, 'iron', 0.7, 0], [0.044, 0.034, 0, 0.037, 'edge', 0.6, 0.2]], round(6, 1));
  // (they sit on the slanted sides, where the plate shows most)
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; add(bolt, { p: [Math.sin(a) * 0.605, 0.068, Math.cos(a) * 0.605], r: [0, a, 0] }); }
  // air vents, front and back; their slots glow while it burns
  const glow = m.node('mouth', [0, 0, 0], rig), hot = M(0xffffff, { kind: 'glow' }), ember = (x) => shadeOf(x, FLAME, c.flame), VW = 0.345, VH = 0.15, VD = 0.022, vent = ventPlate(VW, VH, VD, 0.008);
  const F = VW - 0.016, slits = lit(soup(SLOTS.flatMap((x) => { const a = (x - 10 / VENT) * F, b = (x + 10 / VENT) * F, y0 = (0.5 - 32 / 40) * (VH - 0.016), y1 = (0.5 - 8 / 40) * (VH - 0.016), z = VD + 0.003; return [a, y0, z, b, y0, z, b, y1, z, a, y0, z, b, y1, z, a, y1, z]; }), new Array(36).fill(0)), [[0, ember('#ffd23c')], [1, ember('#ff6a10')]], 0.066, -0.033);
  for (const s of [0, Math.PI]) { const o = { r: [-TILT, s, 0], p: [0, (SLOPE.y0 + SLOPE.y1) / 2 - 0.002, Math.cos(s) * ((SLOPE.r0 + SLOPE.r1) / 2 - 0.003)] }; add(vent, o); m.add(slits, hot, { ...o, in: glow, ao: false, shadow: false }); }
  // a warning lamp on either side: iron cup, brass collar, amber glass; each lit glass is its own node
  const G = [[1, 0], [1, 0.082], [0.86, 0.124], [0.5, 0.148]], glass = (r, up = 0) => turned(G.slice(1).map(([q, y], i) => [G[i][0] * r, G[i][1] + (i ? up : 0), q * r, y + up, 'lens', 1 - G[i][1] / 0.148, 1 - y / 0.148]), round(12, 1));
  const cup = turned([[0, 0.004, 0.108, 0.004, 'side', 1, 1], [0.108, 0.004, 0.1, 0.165, 'iron', 0.9, 0.05], [0.1, 0.165, 0.114, 0.172, 'brass', 0.8, 0.65], [0.114, 0.172, 0.114, 0.198, 'brass', 0.5, 0.25], [0.114, 0.198, 0.102, 0.21, 'brass', 0.2, 0.1], [0.102, 0.21, 0.08, 0.206, 'brass', 0.6, 0.7]], round(12, 2));
  const cap = turned([[0.045, 0, 0.062, 0.002, 'iron', 1, 0.9], [0.062, 0.002, 0.056, 0.024, 'iron', 0.7, 0.1], [0.056, 0.024, 0, 0.032, 'edge', 0.6, 0.2]], round(8, 1));
  const on = lit(glass(0.106, 0.002), [[0, 0xff2a12], [0.53, 0xffcf3a], [0.84, 0xfff2a4], [1, 0xffdc6a]], 0.15);
  for (const x of [-LAMP, LAMP]) { add(cup, { p: [x, 0, 0] }); add(glass(0.096), { p: [x, LENS, 0], ao: false }); add(cap, { p: [x, LENS + 0.143, 0], ao: false }); m.add(on, hot, { in: m.node(x > 0 ? 'lamp' : 'lampLeft', [x, LENS, 0], rig), ao: false, shadow: false }); }
  // the bottom of the bore glows while it burns
  m.add(lit(turned([[0.281, 0.5, 0.18, 0.51, 'bore', 0, 0], [0.18, 0.51, 0, 0.512, 'bore', 0, 0]], round(12, 1)), [[0, ember('#ff7a12')], [1, ember('#ffd23c')]], 0.0115, 0.5), hot, { in: glow, ao: false, shadow: false });
  addFlame(m, { p: [0, MOUTH, 0], r: 0.56, h: h + 0.23, full: 1, parent: rig, colour: c.flame });
  const g = m.done({ ao: 0.42 }), s = opts.state || 'on';
  g.getObjectByName('flame').userData.h = h; pose(g, { on: s === 'on' || s === 'timed', warn: s === 'warn', t: 0.6 }); return g;
}
// The one place that turns timer state into a look. grow 0..1 = how far the column has shot up; the warning is the same flame, small and coughing.
export function pose(group, { on, warn, grow = 1, t }) {
  const f = group.getObjectByName('flame'), H = f.userData.h, lit = !!on && grow > 0.01; f.visible = lit || !!warn;
  const cough = 0.24 + 0.07 * Math.sin(t / 2.4 * TAU * 9); on ? flicker(f, t, 0.6 + 0.4 * grow, grow) : flicker(f, t, 0.55, cough * HEIGHT / H);
  // the two lamps take turns while it warns, so one is always alight; both burn while the fire is on
  const turn = Math.floor(t / 0.15 + 1e-4) % 2 === 0, w = warn && !on; group.getObjectByName('lamp').visible = w ? turn : !!on; group.getObjectByName('lampLeft').visible = w ? !turn : !!on; group.getObjectByName('mouth').visible = f.visible;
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
  palette: [{ key: 'body', label: 'Housing', design: D.body }, { key: 'iron', label: 'Iron', design: D.iron }, { key: 'brass', label: 'Trim', design: D.brass }, { key: 'flame', label: 'Fire', design: D.flame }],
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Warning sputter', opts: { state: 'warn' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'Timed loop', opts: { state: 'timed' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.66, 0.07], pos: [0, 0, 0], note: 'base plate, solid' }, { type: 'cylinder', size: [0.52, 0.31], pos: [0, 0, 0], note: 'housing, solid' }, { type: 'cylinder', size: [0.39, 0.55], pos: [0, 0, 0], note: 'nozzle, solid, can be stood on while the fire is out' },
    ...[-LAMP, LAMP].map((x) => ({ type: 'cylinder', size: [0.11, 0.38], pos: [x, 0, 0], note: 'warning lamp, solid' })),
    ...((o.state || 'on') === 'on' ? [{ type: 'cylinder', size: [0.55, (o.height ?? HEIGHT) * 0.6], pos: [0, 0.55, 0], sensor: true, hurts: true, note: 'fire, only while it burns' }, { type: 'cylinder', size: [0.32, (o.height ?? HEIGHT) * 0.28], pos: [0, 0.55 + (o.height ?? HEIGHT) * 0.6, 0], sensor: true, hurts: true, note: 'its tip' }] : [])],
  blurb: 'A gas burner bolted to the ground, with a wide steel nozzle on a red housing and a fat warning lamp on each side. The warning light of the old model is back, and there are two now, so you can see one blink from anywhere.',
  notes: 'Kept to three ideas: a big red housing with a glowing air vent front and back, a steel nozzle whose notched lip is coloured by heat, and two amber lamps that flash in turn while it coughs its warning. The valve wheel, pipe, braces and small bolts are gone. The burner is solid and safe to stand on while the fire is out.',
};
