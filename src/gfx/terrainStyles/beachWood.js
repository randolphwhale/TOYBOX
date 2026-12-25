// Beach, driftwood: white sand held in by a sea wall of sun-bleached wood. Stepped: old boat planks, a few with their paint still on, between
// round posts. Strata: upright logs side by side, lashed with rope. Beach grass grows in the sand and leans out over the edge.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import * as B from './beachKit.js';
const { lin, glsl3, mix, smooth, TAU } = B;

const WOOD = { v1: '#e8cda4', v2: '#e8cfa6' }, PLANKS = [[0.62, 0.03, '#e8cfa6'], [0.78, 0.0, '#cfae82'], [0.55, 0.05, '#f6e6c6'], [0.7, 0.02, '#7cc9cb'], [0.66, 0.04, '#dcbf94'], [0.74, 0.01, '#c4a47e'], [0.58, 0.05, '#f59c80']];
// Weathered grain: long soft strands, a few deep splits and knots that the strands bend round. across: the strands run level (planks), else upright (logs)
function grain(across, tone = null, H = 512) {
  const one = canvas(512, 512, (g, S) => { g.fillStyle = '#eeeae2'; g.fillRect(0, 0, S, S); if (across) { g.translate(S, 0); g.rotate(Math.PI / 2); } const R = rng(across ? 81 : 82), knots = Array.from({ length: across ? 6 : 3 }, () => [R() * S, R() * S, 9 + R() * 9]);
    const strand = (x, y, l, col, w) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let t = 0; t <= 1.001; t += 0.1) { let X = x, Y = y + l * t; for (const [kx, ky, r] of knots) { let dx = ((X - kx + S * 1.5) % S) - S / 2, dy = ((Y - ky + S * 1.5) % S) - S / 2; X += Math.sign(dx || 1) * r * 1.5 * Math.exp(-(dy * dy) / (r * r * 5)) * Math.exp(-Math.abs(dx) / (r * 1.6)); } t ? g.lineTo(X + ox, Y + oy) : g.moveTo(X + ox, Y + oy); } g.stroke(); } };
    for (let i = 0; i < 300; i++) strand(R() * S, R() * S, 90 + R() * 200, R() < 0.55 ? 'rgba(120,96,66,0.12)' : 'rgba(255,255,255,0.28)', 2 + R() * 5);
    for (let i = 0; i < 16; i++) strand(R() * S, R() * S, 40 + R() * 110, 'rgba(84,60,38,0.3)', 1.6 + R() * 1.6);
    for (const [x, y, r] of knots) B.wrapped(S, S, x, y, 30, (X, Y) => { for (const [k, c] of [[1, 'rgba(116,84,52,0.45)'], [0.66, 'rgba(196,164,122,0.7)'], [0.36, 'rgba(92,64,40,0.65)']]) { g.fillStyle = c; g.beginPath(); g.ellipse(X, Y, r * 0.75 * k, r * k, 0, 0, TAU); g.fill(); } });
    g.setTransform(1, 0, 0, 1, 0, 0); soften(g, S, S, 1); if (tone) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tone; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; } });
  return H === 512 ? one : canvas(512, H, (g) => { for (let y = 0; y < H; y += 512) g.drawImage(one, 0, y); });
}
const dust = () => canvas(512, 512, (g, S) => { g.fillStyle = '#848078'; g.fillRect(0, 0, S, S); softField(g, S, 87, 50, 30, 90, ['#a09888', '#6c665c'], '44'); });
// Cut flat: the round ends of logs, packed close, each with its rings
const LOGS = B.CELLS + /* glsl */`vec3 tbLogs(vec3 c, vec2 g){ vec4 v = tbCells(g, vec2(64.0), 0.14); float fe = fwidth(g.x) + fwidth(g.y), t = tbH(vec3(v.zw, 7.0)), ring = 0.5 + 0.5 * sin(v.x * (34.0 + 10.0 * t)); vec3 o = c * (0.92 + 0.26 * t) * mix(1.0, mix(0.86, 1.06, ring), 1.0 - min(1.0, fe * 7.0)); o = mix(o, c * vec3(0.62, 0.50, 0.38), smoothstep(0.05, 0.0, v.x) * 0.8); o *= mix(0.72, 1.0, smoothstep(0.52, 0.40, v.x)); return mix(o, c * vec3(0.36, 0.28, 0.22), smoothstep(0.475 - fe, 0.51 + fe, v.x) * 0.3 / (0.3 + fe)); }\n`;
const ends = (posts) => ({ key: 'logends' + posts, glsl: LOGS + /* glsl */`vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)); if (up > 0.0) c = mix(c, tbLogs(c, p.xz / 0.62), up); return ${posts ? `c * mix(vec3(1.0), vec3(0.24, 0.19, 0.16), ${B.BEHIND} * (1.0 - up))` : 'c'}; }` });
const N = 7, logSkin = { key: 'logskin', glsl: B.UP(N) + LOGS + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)), s = tbUp(), k = fract(s), fw = fwidth(s), h = tbH(vec3(mod(floor(s), ${N}.0), 4.0, 2.0)), r = sqrt(max(0.0, 1.0 - (2.0 * k - 1.0) * (2.0 * k - 1.0)));
  vec3 o = c * (0.82 + 0.36 * h) * mix(vec3(0.34, 0.28, 0.24), vec3(1.08), mix(smoothstep(0.0, 0.85, r), 0.8, min(1.0, fw * 1.6))); return up > 0.0 ? mix(o, tbLogs(c, p.xz / 0.62), up) : o; }` };

const TONE = [1, 0.84, 1.12, 0.92, 1.05, 0.78], TAN = TONE.map((t, i) => [t, t * [1, 0.97, 1.02, 0.98, 0.96, 1][i], t * [1, 0.94, 1.06, 0.9, 0.95, 1.04][i]]);
const ROPE = ['#e8cf96', '#b98f4f'].map(lin);
// a log standing in the wall; its cut top shows on bare ground
function log(K, x, z, r, y0, y1, R, out, tones) { const t = tones[R() * tones.length | 0], seg = 9, turn = R() * 6, dx = (R() - 0.5) * 0.16 * r, dz = (R() - 0.5) * 0.16 * r, ring = (y, f, k) => Array.from({ length: seg }, (_, i) => { const a = turn + i / seg * TAU; return [x + dx * k + Math.cos(a) * r * f, y, z + dz * k + Math.sin(a) * r * f]; });
  K.loft([ring(y0, 0.98, 0), ring((y0 + y1) / 2, 1.02, 0.5), ring(y1 - 0.07, 0.98, 1), ring(y1, 0.82, 1)], [[x, y0, z], [x + dx, y1 + 0.005, z + dz]], (n, i) => { const a = turn + i / seg * TAU, d = n < 0 || n > 2 ? 1.12 : mix(0.26, 1.1, smooth(-0.3, 0.85, Math.cos(a) * out[0] + Math.sin(a) * out[1])); return t.map((v, j) => v * mix(1, d, [0.8, 1, 1.12][j])); }); }
function rope(K, pts) { // twisted: two colours wind round it
  const line = []; for (let i = 0; i + 1 < pts.length; i++) { const n = Math.max(1, Math.round(Math.hypot(...pts[i].map((v, k) => pts[i + 1][k] - v)) / 0.2)); for (let j = i ? 1 : 0; j <= n; j++) line.push(pts[i].map((v, k) => mix(v, pts[i + 1][k], j / n))); }
  if (line.length > 1) K.rod(line, line.map(() => 0.062), (t, q) => ROPE[(Math.round(t * (line.length - 1)) * 2 + q) % 5 < 2 ? 1 : 0], { seg: 5, ends: 0.3 }); }
function dress(q) {
  const W = new B.Kit(), K = new B.Kit(), tones = B.tonesFor(q, TAN), done = new Set(), posts = q.mode === 'v1', z = B.fit(q), OUT = (posts ? 0.14 : 0.15) * z ** 0.5;
  for (const w of B.walls(q, 0.06)) { const n = [0, 0]; n[w.k ? 0 : 1] = w.sg; const put = (s, d, r, R, out = n) => { const x = []; x[w.k] = s; x[w.o] = w.plane + w.sg * (OUT - r - d); const id = x[0].toFixed(1) + ',' + x[2].toFixed(1) + ',' + w.y1.toFixed(1); if (done.has(id)) return; done.add(id); log(W, x[0], x[2], r, w.y0, w.y1 - (w.top ? 0.02 + 0.07 * R() : 0), R, out, tones); };
    const c = (posts ? 0.34 : 0.3) * z; for (const [on, s, sg] of [[w.ca, w.a, 1], [w.cb, w.b, -1]]) if (on) put(s + sg * (c - OUT), 0, c, B.chance(s, w.plane, 3), w.k ? [w.sg * 0.8, -sg * 0.8] : [-sg * 0.8, w.sg * 0.8]);
    const a = w.ca ? w.a + 2 * c - OUT : w.a, b = w.cb ? w.b - 2 * c + OUT : w.b;
    if (posts) { if (b - a > 0.15) for (const [f, t] of B.pieces(a, b, 0.62 * z, w.k * 5 + (w.sg > 0 ? 1 : 0))) put((f + t) / 2, 0.035 * z * B.chance(f, 2)(), (t - f) / 2 * 1.34, B.chance(f, w.plane, 8)); }
    else for (const [f, t] of b - a > 3.4 ? B.pieces(a, b, 2.9, w.k * 5 + (w.sg > 0 ? 1 : 0)).slice(1) : []) put(f, 0.03, 0.23, B.chance(f, w.plane, 8));
    if (posts && w.y1 - w.y0 > 0.95 && z > 0.7 && b - a > 0.6) { const y = w.y1 - 0.42, P = (s, o) => { const x = [0, y, 0]; x[w.k] = s; x[w.o] = w.plane + w.sg * o; return x; }, e = OUT + 0.03; for (const dy of w.y1 - w.y0 > 1.9 ? [0, -0.14] : [0]) { const line = [P(w.ca ? w.a - e + 0.09 : w.a, w.ca ? e - 0.09 : e), P(w.ca ? w.a + 0.16 : w.a + 0.1, e), P(w.cb ? w.b - 0.16 : w.b - 0.1, e), P(w.cb ? w.b + e - 0.09 : w.b, w.cb ? e - 0.09 : e)]; rope(K, line.map((x) => [x[0], x[1] + dy, x[2]])); } }
  }
  // beach grass along the edge, leaning out
  if (!B.inRow(q)) B.alongWalls(q, { every: 2.6, least: 0.6, end: 0.6, chance: 0.75, salt: 4 }, ({ at, s, R, r, out }) => B.marram(K, B.stand(at(s, r.top, -0.02), [0, 1, 0], 0), R, 1.05, Math.atan2(out[2], -out[0]) ));
  return [W.wall(q.materials.side(posts ? undefined : WOOD.v2), 'logs', q.base, posts ? 16 : 4, !posts), K.mesh(B.smallMaterial(), 'rope')].filter(Boolean);
}
function stick(K, put, R) { // a piece of driftwood
  const l = 0.3 + 0.25 * R(), c = lin(R() < 0.5 ? '#c9b08c' : '#a98f70'), b = (R() - 0.5) * 0.2, line = [-1, -0.4, 0.3, 1].map((t) => put(t * l, 0.035 + 0.03 * Math.abs(t), b * t * t)); K.rod(line, [0.04, 0.058, 0.05, 0.03], (t) => c.map((v) => v * (0.9 + 0.2 * t)), { seg: 5 }); if (R() < 0.7) K.rod([put(l * 0.1, 0.05, 0), put(l * 0.42, 0.1, 0.16), put(l * 0.55, 0.17, 0.24)], [0.035, 0.026, 0.016], () => c, { seg: 5 }); }
export default {
  id: 'beachwood', label: 'Beach: driftwood', words: { cover: 'Sand', earth: 'Wood' },
  design: { cover: '#fff4dc', earth: WOOD }, lipShade: 0.74, sideTop: 1.05, sideBottom: 0.86, row: true, shape: { overhang: 0.16 },
  cover: B.cover({ id: 'wood', base: '#fff4dc', light: '#fffdf2', dark: '#f0dcb4', wash: 0.8 }),
  sides: { tint: { warm: [1.05, 1.0, 0.94], cool: [0.93, 0.95, 0.98], freq: [1 / 5, 1 / 2, 1 / 5] }, glow: '#2a1f14', grain: dust, material: { shade: [1, 1, 1], ink: B.UV, paint: ends(0) },
    v1: { paint: () => grain(false, WOOD.v1, 2048), plain: () => B.picture(8, 8, () => [232, 205, 164]), material: { paint: ends(1) } }, v2: { paint: () => grain(true), layers: PLANKS } },
  vary: { label: 'Wall', v2: { label: 'Planks' }, v1: { label: 'Logs', sides: { crisp: { paint: logSkin } } } },
  blades: B.litter([[5, (K, p, R) => B.marram(K, p, R, 0.95)], [1.3, stick], [1.2, (K, p, R) => B.shell(K, p, R, 1.2)]], { density: 0.13 }),
  dress,
};
