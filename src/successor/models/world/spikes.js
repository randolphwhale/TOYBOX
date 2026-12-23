import { Model, THREE, paint, smooth, clamp, mix, css, rng } from '../worldkit.js';
import { steel, iron } from './_h_metal.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
// Third round: a floor trap that is built. A dark cast deck lies in a frame of painted angle iron (the warning band, over the edge and
// down the side) held by four bolted corner clasps. Every spike stands in its own eight-sided socket with a collar and a real well.
// Spikes are forged: four hollow faces, a cut edge between them that takes the light. Two draw calls at any size.
const TOP = 0.3, DECK = 0.264, BOTTOM = 0.03;                 // walkable top, deck plate, floor of the wells
const CUT = 0.09, FRAME = 0.14, CLASP = 0.1, MARGIN = 0.19;   // corner cut of the plan, frame width, clasp length past the cut, where the sockets begin
const PITCH = 0.58, STRIPE = 0.4;                             // socket spacing, one yellow and one black
const RIM = 0.242, WELL = 0.19;                               // collar and well, corner radius of the eight sides: wide enough for the spike's corners
const UP = TOP - 0.02, DOWN = { y: 0.058, sy: 0.4 };          // pose of the `spikes` node, up and sunk into the wells
const BODY = '#454d6e', WARN = '#ffc21c', SPIKE = '#e2e8f2';

const dims = ({ size: s = [2, 0.85, 2] } = {}) => [Math.max(0.9, s[0]), Math.max(0.9, s[2])];
const row = (len) => { const L = len - 2 * MARGIN; let n = Math.max(1, Math.round(L / PITCH)); if (n > 1 && L / n < 0.5) n--; return { p: L / n, at: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * L / n) }; };

// ext: 1 up, 0 down (a little over 1 is a springy overshoot, a little under 0 a crouch). shake: 0..1 warning rattle.
export function poseSpikes(g, ext, shake = 0, t = 0) {
  const s = g.getObjectByName('spikes'), k = Math.max(-0.06, ext), hop = Math.abs(Math.sin(t * 40)) * shake;
  s.position.set(Math.sin(t * 47) * 0.004 * shake, mix(DOWN.y, UP, clamp(k)) + hop * 0.05, Math.sin(t * 39 + 1) * 0.004 * shake); s.scale.y = mix(DOWN.sy, 1, k) + hop * 0.06;
}

// ------------------------------------------------------------------ the painted sheet, 256 px, about 290 pixels a metre
//   rows 0 to 96: warning band, two stripe pairs long, repeats along u. Row 0 is the inner edge of the frame, 96 the foot of its side
//   x 0 to 152, y 100 to 252: one deck cell.   x 158 to 198: one side of a socket, from the outer wall (top) down into the well.   x 206 to 252: corner clasp, skirt
const S = 256, BAND = 96, LIP = 40, CELL = [0, 100, 152], SOCK = [158, 198], ROWS = { wall: [101, 112], edge: [112, 119], top: [119, 144], lip: [144, 151], well: [151, 222], floor: [226, 248] }, IRON = [206, 252];
const sheet = (body, warn) => paint(`spikeTray|${body}|${warn}`, S, S, 0, (g) => {
  const b = (h) => shadeOf(h, BODY, body), y = (h) => shadeOf(h, WARN, warn), R = rng(7);
  const fade = (x0, y0, x1, y1, stops, box) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(...box); };
  const lens = (x0, y0, x1, y1, w, c) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w, mx = (x0 + x1) / 2, my = (y0 + y1) / 2; g.fillStyle = c; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + nx, my + ny, x1, y1); g.quadraticCurveTo(mx - nx, my - ny, x0, y0); g.fill(); };
  // --- warning band
  g.save(); g.beginPath(); g.rect(0, 0, S, BAND + 2); g.clip(); g.fillStyle = y('#ffc814'); g.fillRect(0, 0, S, 100);
  for (let i = -1; i < 3; i++) { const x = i * 128; // brush strokes along the lean of each yellow field, then the black field
    lens(x + 30, 4, x - 44, 78, 9, css(y('#ffe36a'), 0.55)); lens(x + 52, 6, x - 30, 90, 7, css(y('#f79a10'), 0.4));
    g.fillStyle = b('#262841'); g.beginPath(); g.moveTo(x + 64, -2); g.lineTo(x + 128, -2); g.lineTo(x + 26, 100); g.lineTo(x - 38, 100); g.fill();
    lens(x + 100, 2, x + 14, 88, 8, css(b('#4a5078'), 0.55)); g.strokeStyle = css(y('#fff0a0'), 0.5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 129, -2); g.lineTo(x + 27, 100); g.stroke(); }
  fade(0, LIP + 6, 0, BAND, [[0, css('#5a2408', 0)], [0.5, css('#5a2408', 0.1)], [1, css('#3c1430', 0.5)]], [0, LIP + 6, S, 60]); // the side falls into a warm shade
  fade(0, 0, 0, 14, [[0, css('#fff4c0', 0.55)], [0.25, css('#fff4c0', 0.2)], [1, css('#fff4c0', 0)]], [0, 0, S, 14]);
  g.fillStyle = css('#fff6d8', 0.55); g.fillRect(0, LIP - 2.2, S, 4.4); g.fillStyle = css('#fff6d8', 0.35); // worn edge, rubbed a little further in broad patches
  for (const [x, l] of [[-10, 70], [84, 50], [168, 60], [246, 70]]) lens(x, LIP - 1, x + l, LIP - 1, 9, css('#fff6d8', 0.35));
  g.restore();
  // --- deck cell: cast plate, light where feet have polished it, dark round the collar and in the seams
  const [cx, cy, cs] = CELL; g.save(); g.beginPath(); g.rect(cx, cy - 2, cs + 3, cs + 4); g.clip(); g.fillStyle = b('#454d6e'); g.fillRect(cx, cy - 2, cs + 3, cs + 4);
  for (let i = 0; i < 9; i++) { const u = cx + 8 + i * 17, w = 6 + R() * 6, o = R() * 30; lens(u - 10, cy + o, u + 14, cy + 90 + o + R() * 40, w, css(i % 2 ? b('#6d79a6') : b('#30365a'), 0.4)); }
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = cx + u * cs, Y = cy + v * cs, q = g.createRadialGradient(X, Y, 4, X, Y, 46); q.addColorStop(0, css(b('#8793c0'), 0.75)); q.addColorStop(1, css(b('#8793c0'), 0)); g.fillStyle = q; g.fillRect(cx, cy, cs, cs); }
  { const X = cx + cs / 2, Y = cy + cs / 2, q = g.createRadialGradient(X, Y, 50, X, Y, 80); q.addColorStop(0, css('#17152c', 0.85)); q.addColorStop(0.35, css('#17152c', 0.45)); q.addColorStop(1, css('#17152c', 0)); g.fillStyle = q; g.fillRect(cx, cy, cs, cs); }
  g.strokeStyle = css(b('#a7b3dc'), 0.7); g.lineWidth = 1.6; g.strokeRect(cx + 3.2, cy + 3.2, cs - 6.4, cs - 6.4); g.strokeStyle = b('#1f2140'); g.lineWidth = 5; g.strokeRect(cx, cy, cs, cs); g.restore();
  // --- socket: polished collar, then the well sinking into a deep plum
  const [s0, s1] = SOCK, sw = s1 - s0, strip = (k, stops) => fade(0, ROWS[k][0], 0, ROWS[k][1], stops, [s0 - 3, ROWS[k][0], sw + 6, ROWS[k][1] - ROWS[k][0] + 1]);
  strip('wall', [[0, b('#2a2f50')], [1, b('#5a658f')]]); strip('edge', [[0, b('#c9d3f6')], [1, b('#aab6e0')]]); strip('top', [[0, b('#7682ae')], [0.5, b('#626d99')], [1, b('#525c86')]]); strip('lip', [[0, b('#a9b5df')], [1, b('#6b76a2')]]);
  strip('well', [[0, b('#3c3f66')], [0.25, '#2b2348'], [1, '#150f26']]); strip('floor', [[0, '#150f26'], [1, '#150f26']]);
  fade(s0, 0, s1, 0, [[0, css('#ffffff', 0.4)], [0.12, css('#ffffff', 0)], [0.88, css('#10122c', 0)], [1, css('#10122c', 0.4)]], [s0 - 3, 112, sw + 6, 32]);
  // --- clasp and skirt: x across the piece, its edges worn
  const [i0, i1] = IRON; fade(0, 100, 0, 180, [[0, b('#5a6592')], [0.12, b('#6b76a4')], [0.14, b('#7a86b3')], [0.38, b('#8b97c4')], [0.4, b('#c9d3f6')], [0.52, b('#c9d3f6')], [0.54, b('#8e9ac8')], [0.74, b('#6f7aa8')], [1, b('#4a5380')]], [i0 - 3, 100, 54, 80]);
  g.save(); g.beginPath(); g.rect(i0, 144, i1 - i0, 36); g.clip(); g.fillStyle = css(b('#dfe7ff'), 0.4); for (const [x, l] of [[i0 + 19, 7], [i0 + 29, 2.5]]) { g.beginPath(); g.moveTo(x + 6, 142); g.lineTo(x + 6 + l, 142); g.lineTo(x - 4 + l, 182); g.lineTo(x - 4, 182); g.fill(); } g.restore();
  for (const x of [i0, i1]) { g.fillStyle = css(b('#e2e9ff'), 0.9); g.fillRect(x - 2, 100, 4, 80); }
  fade(0, 184, 0, 250, [[0, b('#363c5c')], [1, b('#20213a')]], [i0 - 3, 184, 54, 72]);
}, { repeat: true });
const CLV = [180, 178, 142, 132, 112, 104, 101]; // rows of the clasp: foot, side, bevel, top, inner bevel, down to the deck
const uv = (x, y) => [x / S, 1 - y / S];
const mats = new Map();
function trayMat(body, warn) { // the family's cast iron with this trap's own painted sheet
  const k = body + warn; if (mats.has(k)) return mats.get(k); const src = iron(), m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey;
  m.color.set(0xffffff); m.map = sheet(body, warn); m.reflectivity = 0; m.emissive.set(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.1; m.shininess = 34; m.specular.set(0x4a5068); m.userData = { ...src.userData, tb: { color: 0xffffff, kind: 'gloss', tex: null } }; mats.set(k, m); return m;
}
// one face of a spike (x 0 to 92) and the cut edge beside it (x 100 to 124); y runs from the tip (0) to the foot (128)
const bladeTex = () => paint('spikeSteel', 128, 128, 0, (g, w, h) => {
  const fill = (x, W, stops) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, 0, W, h); };
  fill(0, 96, [[0, '#ffffff'], [0.4, '#ffffff'], [0.56, '#f0f3fb'], [0.8, '#a4acc6'], [0.94, '#565a78'], [1, '#434463']]);
  const band = (a, b, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, a + 9); g.lineTo(96, a - 9); g.lineTo(96, b - 9); g.lineTo(0, b + 9); g.fill(); }; // one crisp gleam across the shaded foot of the blade
  band(76, 88, 'rgba(255,255,255,0.85)'); band(92, 95, 'rgba(255,255,255,0.6)');
  fill(96, 32, [[0, '#ffffff'], [0.75, '#ffffff'], [1, '#8a90ac']]);
}, { repeat: false });
const blades = new Map();
function spikeMat(c) { // the family's bright steel with the painted blade; it glows a little in its own cool colour, so the shaded side stays steel and never turns grey
  if (blades.has(c)) return blades.get(c); const src = steel(new THREE.Color(c).getHex()), m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey;
  m.map = bladeTex(); m.reflectivity = 0.16; m.emissive.set(shadeOf('#d6dff5', SPIKE, c)); m.emissiveMap = m.map; m.emissiveIntensity = 0.46; m.userData = { ...src.userData }; blades.set(c, m); return m;
}

// ------------------------------------------------------------------ shapes: polygons with their own place on the sheet
class Skin {
  p = []; u = []; c = [];
  tri(...v) { for (const [p, u, c = 1] of v) { this.p.push(...p); this.u.push(...u); this.c.push(...(Array.isArray(c) ? c : [c * mix(0.9, 1, c), c * mix(0.88, 1, c), c])); } }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  geo(cos = 0.95) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return smooth(g, cos); }
}
// The edges of a w x d plan with cut corners: long sides (even) and corner cuts (odd). at(x, inset, y): x along the edge, inset inwards.
const T = Math.tan(Math.PI / 8);
function edges(w, d, cut = CUT) {
  return Array.from({ length: 8 }, (_, e) => { const a = e * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), long = e % 2 === 0, L = long ? (e % 4 ? d : w) - 2 * cut : cut * Math.SQRT2, D = long ? (e % 4 ? w : d) / 2 : (w + d) / 2 * Math.SQRT1_2 - cut * Math.SQRT1_2;
    const mx = long ? 0 : Math.sign(s) * (w / 2 - cut / 2), mz = long ? 0 : Math.sign(c) * (d / 2 - cut / 2); // middle of a corner cut
    return { long, L, at: (x, i, y) => (long ? [x * c + (D - i) * s, y, -x * s + (D - i) * c] : [mx + x * c - i * s, y, mz - x * s - i * c]) }; });
}
function tray(w, d, xs, zs, lod) {
  const K = new Skin(), E = edges(w, d);
  // skirt and underside
  const [i0, i1] = IRON, foot = [[0.045, 0], [0.045, 0.062], [0, 0.075]];
  for (const e of E) { for (let k = 0; k < 2; k++) { const [a, y0] = foot[k], [b, y1] = foot[k + 1], h = e.L / 2, V = [250 - k * 40, 215 - k * 25]; K.quad([e.at(-h + a * T, a, y0), uv(i0, V[0])], [e.at(h - a * T, a, y0), uv(i1, V[0])], [e.at(h - b * T, b, y1), uv(i1, V[1])], [e.at(-h + b * T, b, y1), uv(i0, V[1])]); }
    const h = e.L / 2 - 0.045 * T; K.tri([[0, 0, 0], uv(228, 188), 1.3], [e.at(h, 0.045, 0), uv(i1, 188), 1.3], [e.at(-h, 0.045, 0), uv(i0, 188), 1.3]); }
  // the painted angle iron, from its foot over the bevel to the inner edge and down to the deck
  const prof = [[0, 0.075, BAND], [0, TOP - 0.022, LIP + 3], [0.018, TOP - 0.004, LIP - 3], [FRAME - 0.008, TOP - 0.004, 2], [FRAME, TOP - 0.012, 0]], drop = [[FRAME, TOP - 0.012], [FRAME + 0.004, DECK]];
  for (const e of E) if (e.long) {
    const h = e.L / 2 - CLASP + 0.02, n = Math.max(1, Math.round(2 * h / STRIPE * 2)) / 4; // halves of a stripe pair; the sheet holds two pairs
    for (let k = 0; k < 4; k++) { const [a, y0, v0] = prof[k], [b, y1, v1] = prof[k + 1]; K.quad([e.at(-h, a, y0), uv(0, v0)], [e.at(h, a, y0), uv(n * S, v0)], [e.at(h, b, y1), uv(n * S, v1)], [e.at(-h, b, y1), uv(0, v1)]); }
    const H = e.L / 2, [[a, y0], [b, y1]] = drop; K.quad([e.at(-H + a * T, a, y0), uv(i0, 190)], [e.at(H - a * T, a, y0), uv(i1, 190)], [e.at(H - b * T, b, y1), uv(i1, 246)], [e.at(-H + b * T, b, y1), uv(i0, 246)]);
  }
  // corner clasps: the same section, 12 mm prouder, wrapped round the cut and bolted down
  const o = 0.012, cl = [[0.02, 0.066], [-o, 0.066], [-o, TOP - 0.02], [0.014, TOP + 0.007], [FRAME - 0.006, TOP + 0.007], [FRAME + 0.006, TOP - 0.006], [FRAME + 0.006, DECK]], under = [[0.02, 0.066], [0, 0.066], [0, TOP - 0.022], [0.018, TOP - 0.004], [FRAME - 0.008, TOP - 0.004], [FRAME, TOP - 0.01], [FRAME, DECK]], tone = [0.4, 1, 1.15, 1, 1, 0.6];
  E.forEach((e, j) => { const h = e.L / 2, ends = e.long ? [-1, 1] : [0];
    for (const s of ends) for (let k = 0; k < 6; k++) { const [a, y0] = cl[k], [b, y1] = cl[k + 1], v0 = CLV[k], v1 = CLV[k + 1], q = tone[k];
      if (!s) { const u = h - Math.min(a * T, h), v = h - Math.min(b * T, h); K.quad([e.at(-u, a, y0), uv(i0 + 14, v0), q], [e.at(u, a, y0), uv(i0 + 32, v0), q], [e.at(v, b, y1), uv(i0 + 32, v1), q], [e.at(-v, b, y1), uv(i0 + 14, v1), q]); continue; }
      const f = (x) => (s > 0 ? x : [x[1], x[0], x[3], x[2]]), z = h - CLASP, P = f([[e.at(s * z, a, y0), uv(i0, v0), q], [e.at(s * (h - a * T), a, y0), uv(i0 + 14, v0), q], [e.at(s * (h - b * T), b, y1), uv(i0 + 14, v1), q], [e.at(s * z, b, y1), uv(i0, v1), q]]); K.quad(...P);
      if (k > 0 && k < 5) { const [c, y2] = under[k], [g, y3] = under[k + 1]; K.quad(...f([[e.at(s * z, c, y2), uv(i0, v0), 0.8], [e.at(s * z, a, y0), uv(i0, v0), 0.8], [e.at(s * z, b, y1), uv(i0, v1), 0.8], [e.at(s * z, g, y3), uv(i0, v1), 0.8]])); } }
    if (!e.long) { const c = e.at(0, 0.072, 0), y = TOP + 0.007, ring = (r, Y) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2 + j * Math.PI / 4; return [c[0] + Math.sin(a) * r, Y, c[2] + Math.cos(a) * r]; }), A = ring(0.042, y), B = ring(0.042, y + 0.014), D = ring(0.03, y + 0.024), u = uv(178, 116), t = uv(178, 121); // hex bolt
      for (let i = 0; i < 6; i++) { const n = (i + 1) % 6; K.quad([A[i], u, 0.55], [A[n], u, 0.55], [B[n], u, 0.75], [B[i], u, 0.75]); K.quad([B[i], u, 1.15], [B[n], u, 1.15], [D[n], u, 1.15], [D[i], u, 1.15]); if (i > 0 && i < 5) K.tri([D[0], t, 1.1], [D[i], t, 1.1], [D[n], t, 1.1]); } } });
  // deck: a shaded margin under the frame, then one cell per socket
  const X = w / 2, Z = d / 2, mu = uv(76, 118); for (const [sx, sz, L, D] of [[0, 1, X, Z], [1, 0, Z, X], [0, -1, X, Z], [-1, 0, Z, X]]) { const P = (x, i) => (sx ? [sx * (D - i), DECK, -x * sx] : [x * sz, DECK, sz * (D - i)]), a = FRAME - 0.01, b = MARGIN; K.quad([P(-L + a, a), mu, 0.42], [P(L - a, a), mu, 0.42], [P(L - b, b), mu, 0.95], [P(-L + b, b), mu, 0.95]); }
  const oct = (r) => Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [Math.sin(a) * r, Math.cos(a) * r]; }), O = oct(1), hx = xs.p / 2, hz = zs.p / 2, [cx, cy, cs] = CELL;
  const rows = [[RIM, DECK, 'wall'], [RIM, TOP - 0.012, 'edge'], [RIM - 0.012, TOP, 'top'], [0.206, TOP, 'lip'], [0.197, TOP - 0.01, 'well'], [WELL, BOTTOM, 0]]; if (lod) { rows.shift(); rows[0][1] = DECK; } if (lod > 1) { rows.splice(2, 1); rows.shift(); rows[0][1] = DECK; }
  for (const x of xs.at) for (const z of zs.at) {
    const inn = (i) => { const [a, b] = O[i % 8], r = RIM; return [[x + a * r, DECK, z + b * r], uv(cx + cs / 2 + a * 60, cy + cs / 2 + b * 60)]; }, rim = (a, b) => [[x + a * hx, DECK, z + b * hz], uv(cx + cs / 2 * (1 + a), cy + cs / 2 * (1 + b))], q = (i) => { const [a, b] = O[i % 8], m = Math.max(Math.abs(a), Math.abs(b)); return rim(a / m, b / m); };
    for (let i = 0; i < 8; i++) K.quad(inn(i), q(i), q(i + 1), inn(i + 1)); // corners of the collar point at the corners and sides of the cell
    for (let k = 0; k < rows.length - 1; k++) { const [r0, y0, n] = rows[k], [r1, y1] = rows[k + 1], [v0, v1] = ROWS[n]; for (let i = 0; i < 8; i++) { const P = (j, r, y, v) => { const [a, b] = O[j % 8]; return [[x + a * r, y, z + b * r], uv(j === i ? SOCK[0] : SOCK[1], v)]; }; K.quad(P(i, r0, y0, v0), P(i + 1, r0, y0, v0), P(i + 1, r1, y1, v1), P(i, r1, y1, v1)); } }
    const f = uv(178, 236), B = (i) => [[x + O[i][0] * WELL, BOTTOM, z + O[i][1] * WELL], f]; for (let i = 1; i < 7; i++) K.tri(B(0), B(i), B(i + 1));
  }
  return K.geo(0.985);
}
// a forged spike: [height, half width, half cut]; hollow faces, one cut edge at each corner
const FORGE = [[-0.045, 0.144, 0.025], [0.05, 0.143, 0.025], [0.26, 0.087, 0.018], [0.44, 0.037, 0.01], [0.572, 0.0025, 0.0012]];
function spikeGeo(lod) {
  const K = new Skin(), R = lod > 1 ? [FORGE[0], FORGE[4]] : lod ? [FORGE[0], FORGE[2], FORGE[4]] : FORGE, V = (y) => 1 - clamp((0.572 - y) / 0.62, 0.004, 0.996), U = (x, y) => [0.375 + x * 2.9, V(y)], turn = (p, s) => { const a = s * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), n = Math.sin(a); return [p[0] * c + p[2] * n, p[1], -p[0] * n + p[2] * c]; };
  for (let s = 0; s < 4; s++) for (let k = 0; k < R.length - 1; k++) { const [y0, w0, c0] = R[k], [y1, w1, c1] = R[k + 1], a = w0 - c0, b = w1 - c1, q = s % 2 ? 1 : [0.55, 0.62, 0.8]; // light and dark planes meet at every edge, whichever way the trap is turned
    K.quad([turn([-a, y0, w0], s), U(-a, y0), q], [turn([a, y0, w0], s), U(a, y0), q], [turn([b, y1, w1], s), U(b, y1), q], [turn([-b, y1, w1], s), U(-b, y1), q]);
    K.quad([turn([a, y0, w0], s), [0.8, V(y0)]], [turn([w0, y0, a], s), [0.97, V(y0)]], [turn([w1, y1, b], s), [0.97, V(y1)]], [turn([b, y1, w1], s), [0.8, V(y1)]]); }
  return K.geo(0.92);
}
function build(opts = {}) {
  const [w, d] = dims(opts), look = opts.palette || opts.$look?.palette || {}, m = new Model(), N = m.node('spikes'), xs = row(w), zs = row(d), n = xs.at.length * zs.at.length, lod = n > 100 ? 2 : n > 16 ? 1 : 0; // very big floors use simpler sockets and spikes
  m.add(tray(w, d, xs, zs, lod), trayMat(look.body || BODY, look.warning || WARN), { ao: false });
  const s = spikeGeo(lod); for (const x of xs.at) for (const z of zs.at) m.add(s, spikeMat(look.spikes || SPIKE), { in: N, p: [x, 0, z], ao: false });
  const g = m.done({ ao: 0 }); poseSpikes(g, opts.state === 'down' ? 0 : 1); return g;
}
export default {
  id: 'spikes', label: 'Spike Trap', family: 'Hazards', size: [2, 0.85, 2], build,
  // the game's timing: up in 0.08 s, down in 0.3 s, half a second of rattling before they strike
  animate(g, t, opts = {}) {
    const c = ((t % 4) + 4) % 4;
    if (opts.state === 'down') { const q = c % 2; poseSpikes(g, 0, q > 1.4 ? Math.sin((q - 1.4) / 0.6 * Math.PI) : 0, t); return; }
    if (c < 2) poseSpikes(g, c < 0.08 ? c / 0.08 : 1 + Math.exp(-(c - 0.08) * 9) * Math.sin((c - 0.08) * 32) * 0.15);
    else { const f = clamp((c - 2) / 0.3); poseSpikes(g, c > 3.93 ? -0.06 * clamp((c - 3.93) / 0.04) : 1 - f * f, c > 3.5 && c < 3.93 ? clamp((c - 3.5) / 0.12) : 0, t); }
  },
  variants: [{ label: 'Up', opts: {} }, { label: 'Down (safe for now)', opts: { state: 'down' } }, { label: 'Small 1 x 1 m', opts: { size: [1, 0.85, 1] } }, { label: 'Big 4 x 4 m', opts: { size: [4, 0.85, 4] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid plate, stand on it when the spikes are down' }, ...(opts.state === 'down' ? [] : [{ type: 'box', size: [w - 0.1, 0.55, d - 0.1], pos: [0, TOP, 0], sensor: true, hurts: true, note: 'spikes, only while they are up' }])]; },
  // all three are painted in by build itself, from opts.palette or opts.$look.palette, so none lists shades
  palette: [{ key: 'body', label: 'Plate', design: BODY }, { key: 'warning', label: 'Warning band', design: WARN }, { key: 'spikes', label: 'Spikes', design: SPIKE }],
  notes: 'A dark iron plate in a yellow and black painted frame, with a bolted clasp on each corner. Four-sided forged spikes wait in deep collared sockets, so the tips can just be seen when they are down. They rattle for half a second, then strike. A bigger trap gets more spikes, never bigger ones.',
};
