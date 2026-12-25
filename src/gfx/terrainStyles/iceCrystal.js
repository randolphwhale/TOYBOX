// Ice, crystal: ground grown out of giant ice crystals, cut in hard planes, violet at the foot and bright turquoise at the top, under a
// thin crust of frost with a cut edge. Columns: upright six-sided pillars side by side. Shards: great slanting planes, with spikes that burst out of the walls.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { wrap, planes, CLEAR } from './ice.js';
import { Solid, crystal, openWalls, seeded, smallMat, ALONG, AROUND } from './iceKit.js';

const FROST = '#e2e6ff', GEM = '#66c3f2';
// Frost in the shade turns lilac
const RIME = { key: 'iceRime', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(c, vec3(0.3, 0.59, 0.11))); return lit * mix(mix(vec3(0.72, 0.78, 1.25), vec3(1.02, 1.08, 1.6), smoothstep(0.3, 0.65, k)), vec3(1.0), smoothstep(0.55, 1.0, k)); }` };
// Frost: feathers of rime, short barbs on a spine, running every way
function frost() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = FROST; g.fillRect(0, 0, S, S); softField(g, S, 5, 46, 45, 110, ['#f4f6ff', '#cfdafb'], '50');
    const R = rng(8); g.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = R() * S, y = R() * S, a = R() * 6.28, len = 40 + R() * 46, w = R();
      wrap(S, S, (ox, oy) => { if (x + ox < -99 || x + ox > S + 99 || y + oy < -99 || y + oy > S + 99) return; g.strokeStyle = 'rgba(255,255,255,0.62)';
        const line = (x0, y0, x1, y1, t) => { g.lineWidth = t; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }, X = x + ox, Y = y + oy; line(X, Y, X + Math.cos(a) * len, Y + Math.sin(a) * len, 2.6);
        for (let t = 0.12; t < 0.95; t += 0.15) for (const s of [-1, 1]) { const px = X + Math.cos(a) * len * t, py = Y + Math.sin(a) * len * t, l = len * 0.42 * (1 - t) + 5; line(px, py, px + Math.cos(a + s * (0.9 + w * 0.25)) * l, py + Math.sin(a + s * (0.9 + w * 0.25)) * l, 2); } }); }
    soften(g, S, S, 0.8);
  });
}
const quiet = (base = '#f6f8fb') => canvas(256, 256, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); softField(g, S, 4, 18, 30, 70, ['#ffffff', '#b9d2f2'], '20'); });
const cut = () => canvas(512, 512, (g, S) => { g.fillStyle = '#82848a'; g.fillRect(0, 0, S, S); planes(g, S, S, 31, 22, 1, 0.5, 0.75); soften(g, S, S, 0.8); });

// Pillars: each its own width and tone, three faces to the front, a dark line between two, and a slanted cut where it ends short of the top
const COLUMNS = (along) => ({ key: 'iceColumns' + (along === AROUND ? 'R' : ''), glsl: along + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ if (abs(n.y) > 0.8) return c; float x = tbAlong(p, n) / ${along === AROUND ? '1.0' : '1.5'}, i = floor(x);
  float l = i + 0.36 * (tbH1(i) - 0.5), r = i + 1.0 + 0.36 * (tbH1(i + 1.0) - 0.5); if (x < l) { i -= 1.0; r = l; l = i + 0.36 * (tbH1(i) - 0.5); } else if (x > r) { i += 1.0; l = r; r = i + 1.0 + 0.36 * (tbH1(i + 1.0) - 0.5); }
  float u = (x - l) / (r - l), a = 0.24 + 0.12 * tbH1(i + 9.0), b = 0.7 + 0.12 * tbH1(i + 5.0), w = fwidth(x) / (r - l);
  float k = mix(mix(0.76, 1.0, smoothstep(a - w, a + w, u)), 1.24, smoothstep(b - w, b + w, u)) * (0.92 + 0.16 * tbH1(i + 21.0));
  float e = min(u, 1.0 - u); k *= mix(0.74, 1.0, smoothstep(0.008, 0.03 + w, e));
  c *= vec3(pow(k, 1.35), k, pow(k, 0.55)); float edge = max(1.0 - abs(u - a) / (0.014 + w), 1.0 - abs(u - b) / (0.014 + w)); return mix(c, vec3(0.82, 0.96, 1.0), 0.45 * clamp(edge, 0.0, 1.0)); }` });
// Planes: a wall broken into great slanting faces, each one even tone, pale along the ridge where two meet
const SHARDS = { key: 'iceShards', glsl: /* glsl */`
vec3 tbCell(vec3 i){ return vec3(tbH(i), tbH(i + 17.3), tbH(i + 41.9)); }
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ vec3 q = vec3(p.x + 0.35 * p.y, p.y * 0.62, p.z - 0.35 * p.y) / 1.35, g = floor(q); float a = 9.0, b = 9.0; vec3 A = g, da = vec3(0.0), db = vec3(0.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 i = g + vec3(x, y, z), d = i + 0.15 + 0.7 * tbCell(i) - q; float l = dot(d, d); if (l < a) { b = a; db = da; a = l; da = d; A = i; } else if (l < b) { b = l; db = d; } }
  vec3 h = tbCell(A + 5.0); float edge = dot(0.5 * (da + db), normalize(db - da)), w = 0.6 * max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z))); float k = 0.7 + 0.56 * h.x + 0.3 * dot(da, normalize(h - 0.5));
  c *= vec3(pow(k, 1.4), k, pow(k, 0.55)); return mix(c, vec3(0.86, 0.97, 1.0), 0.5 * (1.0 - smoothstep(0.004, 0.012 + w, edge))); }` };

const gem = (shift) => smallMat('gem', shift, () => ({ color: '#7fcbf5', finish: CLEAR, shade: [1.5, 0.9, 0.5] }), '#2c62b4');
// Pillars that stand out of the wall at different heights, in loose groups
function pillars({ body, stretches, seed, shift }) {
  const S = new Solid();
  openWalls({ body, stretches }).forEach((w, n) => { const high = w.y1 - w.y0; if (high < 1.1 || w.to - w.from < 1.2) return; const R = seeded(w.from + w.at, n, seed);
    for (let x = w.from + 0.5 + R() * 1.2; x < w.to - 0.5;) { const many = 2 + (R() * 3 | 0), tall = high * (0.35 + 0.4 * R());
      for (let i = 0; i < many && x < w.to - 0.45; i++) { const r = 0.34 + 0.16 * R(), f = []; f[w.a] = w.at - w.out * r * 0.35; f[w.k] = x; f[1] = w.y0; const len = Math.max(0.35, Math.min(high - 0.35, tall * (0.45 + 0.65 * R()))); crystal(S, f, [0, 1, 0], r, len, { tip: Math.min(0.4, 0.2 / len), flat: 0.6, sink: 0, tone: 0.9 + 0.2 * R(), turn: w.a ? 0 : 0.52 }); x += r * 1.75; }
      x += 1.6 + R() * 2.6; } });
  return S.mesh(gem(shift.earth), 'pillars');
}
// Spikes that burst out of the foot of the wall, one tall and the rest leaning away from it
function spikes({ body, stretches, seed, shift }) {
  const S = new Solid();
  openWalls({ body, stretches }).forEach((w, n) => { const high = w.y1 - w.y0, wide = w.to - w.from; if (high < 0.9 || wide < 1.4) return; const R = seeded(w.from - w.at, n, seed);
    for (let x = w.from + 0.5 + R() * 1.6; x < w.to - 0.5; x += 3 + R() * 3) { const big = Math.min(1.9, high * 0.62) * (0.75 + 0.35 * R()), way = R() < 0.5 ? -1 : 1;
      for (let i = 0; i < 5; i++) { const s = [0.15, -1, 0.9, 0.35, -0.5][i] * way, f = [], d = []; f[w.a] = w.at - w.out * 0.16; f[w.k] = x + s * 0.24 * big; f[1] = w.y0; d[w.a] = w.out * [0.28, 0.3, 0.34, 0.85, 0.8][i]; d[w.k] = s * (0.5 + 0.2 * R()); d[1] = 1; const len = [1, 0.6, 0.72, 0.5, 0.42][i] * big; crystal(S, f, d, len * 0.15 + 0.05, len, { tip: 0.36, turn: R() * 6, tone: 0.9 + 0.2 * R(), sink: 0 }); } } });
  return S.mesh(gem(shift.earth), 'spikes');
}
// On the ground: a tight little group of crystals, as the meadow has a tuft
function sprout(B, { p, n, R }) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]], t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]], q0 = R() * 6.28, size = 0.8 + 0.5 * R();
  for (let i = 0; i < 3; i++) { const q = q0 + i * 2.2, lean = i ? 0.55 : 0.12, o = i ? 0.09 * size : 0, d = n.map((x, k) => x + (s[k] * Math.cos(q) + t[k] * Math.sin(q)) * lean); crystal(B, p.map((x, k) => x + (s[k] * Math.cos(q) + t[k] * Math.sin(q)) * o), d, [0.075, 0.055, 0.045][i] * size, [0.36, 0.24, 0.17][i] * size, { sink: 0.06, tip: 0.4, turn: R() * 6 }); }
}
export default {
  id: 'ice-crystal', label: 'Ice: crystal', words: { cover: 'Frost', earth: 'Crystal' },
  design: { cover: FROST, earth: { v1: GEM, v2: GEM } },
  shape: { overhang: 0.12, capT: 0.32, capR: 0.2, capBevel: 0.12, bodyR: 0.14, bodyBevel: 0.09 },
  lipShade: 0.7, sideTop: 1.12, sideBottom: 0.68,
  cover: { paint: frost, patch: 5, tint: { warm: [1.03, 1.0, 1.0], cool: [0.88, 0.95, 1.0], soft: [0.2, 0.8] }, glow: 0x1c1c4a, material: { finish: RIME, shade: [1.1, 0.9, 0.3] } },
  sides: {
    tint: { warm: [0.92, 1.06, 1.0], cool: [1.08, 0.9, 1.0], freq: [1 / 6, 1 / 4, 1 / 6] }, glow: 0x20307a, grain: cut,
    crisp: {}, material: { finish: CLEAR, shade: [-0.25, 1.3, 0.25] },
    v2: { paint: () => quiet(), layers: [[400, 0, GEM]] }, v1: { paint: () => quiet(GEM), plain: () => quiet(GEM) },
  },
  blades: { density: 0.05, max: 200, margin: 0.7, least: 2.4, draw: sprout, material: ({ shift }) => smallMat('sprout', shift, () => ({ color: '#9fc4fb', shade: [1.4, 0.9, 0.5] }), '#2a3f86') },
  slick: true,
  vary: { label: 'Crystals', v2: { label: 'Columns', sides: { material: { paint: COLUMNS(ALONG) }, crisp: { paint: COLUMNS(AROUND) } }, dress: pillars }, v1: { label: 'Shards', sides: { material: { paint: SHARDS } }, dress: spikes } },
};
