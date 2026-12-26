// Ice, frozen lake: the ground itself is a sheet of clear, deep, sea-green ice, and it is slippery. Snowy: a soft bank of snow lies all round
// the edge. Clear: swept bare, broken into floes, with bubbles frozen on their way up the sides.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { crack, SNOW, CLEAR, COLD } from './ice.js';
import { Solid, smallMat, ALONG, AROUND } from './iceKit.js';

const TOP = '#58d3d8', DEEP = '#2fb4c8';
// Clear ice from above: deep, clouded, with long white cracks that fork
function lake(n) {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = TOP; g.fillRect(0, 0, S, S); softField(g, S, 5, 40, 50, 120, ['#7fe3e2', '#38bccb', '#49cad3'], '50');
    const R = rng(71); for (let i = 0; i < n; i++) { const p = crack(g, S, S, R, R() * S, R() * S, i * 1.7 + R(), 150 + R() * 170, 2.6), q = p[2 + (R() * 2 | 0)]; if (q) crack(g, S, S, R, q[0], q[1], R() * 6.28, 90, 1.8); }
    soften(g, S, S, 0.8);
  });
}
const side = () => canvas(256, 256, (g, S) => { g.fillStyle = DEEP; g.fillRect(0, 0, S, S); softField(g, S, 4, 20, 30, 80, ['#4fcad4', '#22a2bd'], '48'); });
const cut = () => canvas(512, 512, (g, S) => { g.fillStyle = '#868a8c'; g.fillRect(0, 0, S, S); softField(g, S, 61, 36, 40, 110, ['#989ea0', '#6e767a'], '4a'); const R = rng(67); for (let i = 0; i < 6; i++) crack(g, S, S, R, R() * S, R() * S, i * 1.05, 170 + R() * 140, 2.2); soften(g, S, S, 0.8); });

// The sheet broken into big floes with rounded corners, slush frozen white between them
const FLOES = { key: 'lakeFloes', glsl: /* glsl */`
vec2 tbCell2(vec2 i){ return vec2(tbH(vec3(i, 3.0)), tbH(vec3(i, 21.0))); }
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ vec2 q = (p.xz + 0.22 * (vec2(tbN(p * 1.1), tbN(p * 1.1 + 7.0)) - 0.5)) / 2.6, g = floor(q); float a = 9.0, b = 9.0; vec2 da = vec2(0.0), db = da, A = g;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = g + vec2(x, y), d = i + 0.18 + 0.64 * tbCell2(i) - q; float l = dot(d, d); if (l < a) { b = a; db = da; a = l; da = d; A = i; } else if (l < b) { b = l; db = d; } }
  float e = dot(0.5 * (da + db), normalize(db - da)), w = fwidth(q.x) + fwidth(q.y), up = smoothstep(0.5, 0.9, n.y); c *= 1.0 + up * 0.22 * (tbH(vec3(A, 8.0)) - 0.5);
  c = mix(c, c * vec3(0.66, 0.84, 0.92), up * (1.0 - smoothstep(0.03, 0.09 + w, e))); return mix(c, vec3(0.88, 0.98, 1.0), up * 0.75 * (1.0 - smoothstep(0.007, 0.02 + w, e))); }` };
// Bubbles that froze as they rose: strings of flat white discs, small at the foot and wide near the top, a few loose ones beside them
const BUBBLES = (along) => ({ key: 'lakeBubbles' + (along === AROUND ? 'R' : ''), glsl: along + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ if (abs(n.y) > 0.75) return c; float x = tbAlong(p, n)${along === AROUND ? '' : ' / 1.15'}, i = floor(x), u = x - i - 0.5; float h = tbH1(i), k = 0.0, rim = 0.0;
  if (h > 0.5) for (int j = 0; j < 2; j++) { float s = 0.40 + 0.2 * tbH1(i + 3.0), y = p.y / s + h * 7.0 + float(j) * 0.5, m = floor(y), f = y - m - 0.5; float r = (0.08 + 0.27 * tbH1(i * 3.0 + m * 5.0 + float(j) * 11.0)) * (j == 0 ? 1.0 : 0.45); vec2 d = vec2(u - (j == 0 ? 0.0 : 0.3 * sign(h - 0.65)) - 0.12 * (tbH1(m + i * 9.0) - 0.5), f * s * 1.5); float l = length(d) / r, w = 2.0 * fwidth(x) / r; k = max(k, 1.0 - smoothstep(0.92 - w, 1.0, l)); rim = max(rim, (1.0 - smoothstep(0.92 - w, 1.0, l)) * smoothstep(0.35, 0.9, l - 0.4 * d.y / r)); }
  return mix(c, vec3(0.80, 0.97, 0.98), k * 0.28 + rim * 0.4); }` });
// Under the snow the ice is layered by the winters that made it: a few clear level lines, close together near the top
const YEARS = { key: 'lakeYears', glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ if (abs(n.y) > 0.75) return c; float y = p.y * 1.5 + 0.8 * tbN(p * vec3(0.0, 0.7, 0.0)) + 0.3 * tbN(p * vec3(0.45, 0.0, 0.45)), i = floor(y), f = y - i, h = tbH(vec3(i, 5.0, 9.0)), w = fwidth(y); c *= 0.9 + 0.2 * h;
  return mix(c, vec3(0.78, 0.96, 0.98), 0.55 * smoothstep(0.35, 0.8, h) * (1.0 - smoothstep(0.01 + 0.07 * h * h, 0.03 + 0.09 * h * h + w, abs(f - 0.5)))); }` };

// The bank: a fat soft roll of snow that follows every edge of the ice and laps down over it, uneven as if pushed there by hand
function bank({ runs, blocks, seed }) {
  const small = Math.min(1, Math.max(0.35, Math.min(...blocks.flatMap((b) => [b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]])) / 3)), S = new Solid(), W = 0.36 * small, H = 0.17 * small, N = 12;
  runs.forEach((q) => { if (q.face !== 'top' || (q.kind !== 'free' && q.kind !== 'low')) return; const k = q.out[0] ? 2 : 0, a = 2 - k, o = q.out[a], pts = [], [r0, r1] = q.round, len = q.to[k] - q.from[k]; if (len < 0.5) return;
    const over = 0.05, edge = q.from[a] + o * over; // the outline the roll follows, a little outside the ice
    const arc = (at, sg, r, t) => { const c = at - sg * r, x = []; x[a] = q.from[a] - o * r + o * (r + over) * Math.cos(t); x[k] = c + sg * (r + over) * Math.sin(t); const nn = []; nn[a] = o * Math.cos(t); nn[k] = sg * Math.sin(t); return [x, nn]; };
    if (r0) for (let i = 4; i > 0; i--) pts.push(arc(q.from[k], -1, r0, i / 4 * 0.86));
    const from = q.from[k] + r0, to = q.to[k] - r1, m = Math.max(1, Math.round((to - from) / 0.55)); for (let i = 0; i <= m; i++) { const x = [], nn = [0, 0, 0]; x[a] = edge; x[k] = from + (to - from) * i / m; nn[a] = o; nn[k] = 0; pts.push([x, nn]); }
    if (r1) for (let i = 1; i <= 4; i++) pts.push(arc(q.to[k], 1, r1, i / 4 * 0.86));
    const wave = (x) => { const t = (x[0] * 1.3 + x[2] * 1.7 + seed); return 1 + 0.16 * Math.sin(t * 1.1) + 0.1 * Math.sin(t * 2.7 + 1); }, rings = [], nor = [];
    for (const [x, nn] of pts) { const s = wave(x), ring = [], nr = []; for (let i = 0; i < N; i++) { const t = (o * (k ? 1 : -1) > 0 ? 1 : -1) * i / N * Math.PI * 2, c = Math.cos(t), d = Math.sin(t), up = d > 0 ? H * s : 0.1 + 0.14 * small, in_ = c < 0 ? W * s : 0.04 + 0.06 * small, p = [], v = []; for (const e of [0, 2]) { p[e] = x[e] + nn[e] * (c * in_ - 0.02); v[e] = nn[e] * c / in_; } p[1] = q.top - 0.02 + d * up; v[1] = d / up; ring.push(p); nr.push(v); } rings.push(ring); nor.push(nr); }
    S.skin(rings, (j, i) => nor[j][i], (j, i) => 0.86 + 0.14 * Math.min(1, Math.max(0, Math.sin(i / N * Math.PI * 2) + 0.6))); });
  return S.mesh(smallMat('bank', null, () => ({ color: SNOW, finish: COLD, shade: [1.1, 0.75, 0.4] }), '#0c1c36'), 'bank');
}

export default {
  id: 'ice-lake', label: 'Ice: frozen lake', words: { cover: 'Clear ice', earth: 'Deep ice' },
  design: { cover: TOP, earth: { v1: DEEP, v2: DEEP } },
  shape: { overhang: 0.1, capT: 0.4, capR: 0.44, capBevel: 0.14, bodyR: 0.3, bodyBevel: 0.09 },
  lipShade: 0.78, sideTop: 1.2, sideBottom: 0.56,
  cover: { patch: 7, tint: { warm: [1.04, 1.04, 1.0], cool: [0.8, 0.93, 1.0], soft: [0.2, 0.8] }, glow: 0x0c4650, material: { finish: CLEAR, shade: [1.1, 0.7, 0.55] } },
  sides: {
    tint: { warm: [1.06, 1.04, 1.0], cool: [0.86, 0.92, 1.02], freq: [1 / 7, 1 / 5, 1 / 7] }, glow: 0x0c4a62, grain: cut, crisp: {}, material: { finish: CLEAR, shade: [1.3, 1.05, 0.55] },
    v2: { paint: () => canvas(8, 8, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); }), layers: [[400, 0, DEEP]] }, v1: { paint: side, plain: side },
  },
  slick: 'all',
  vary: { label: 'Surface',
    v2: { label: 'Snowy', cover: { paint: () => lake(4) }, sides: { material: { paint: YEARS } }, dress: bank },
    v1: { label: 'Clear', cover: { paint: () => lake(3), material: { paint: FLOES } }, sides: { material: { paint: BUBBLES(ALONG) }, crisp: { paint: BUBBLES(AROUND) } } } },
};
