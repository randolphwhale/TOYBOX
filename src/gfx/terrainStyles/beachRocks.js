// Beach, sea rocks: pale sand over dark blue-grey rock that the tide reaches. Stepped: rows of sea-worn boulders. Strata: basalt columns.
// Kelp hangs from the edges, and barnacles sit low on the rock.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import * as B from './beachKit.js';
const { lin, glsl3, mix, smooth, TAU } = B;

const ROCK = { v1: '#7391b4', v2: '#83a0c0' };
// Smooth stone: broad soft clouds, a few pale veins and fine specks. White = the layer's own colour.
function stone(tone = null) {
  return canvas(512, 512, (g, S) => { g.fillStyle = '#e6eaee'; g.fillRect(0, 0, S, S); softField(g, S, 71, 46, 40, 110, ['#ffffff', '#b9c4d2', '#d6dbe0'], '50');
    const R = rng(73); for (let i = 0; i < 5; i++) { let x = R() * S, y = R() * S, a = R() * TAU; const pts = [[x, y]]; for (let k = 0; k < 7; k++) { a += (R() - 0.5) * 0.8; x += Math.cos(a) * 26; y += Math.sin(a) * 26; pts.push([x, y]); }
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3 + R() * 2; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([p, q], j) => (j ? g.lineTo(p + ox, q + oy) : g.moveTo(p + ox, q + oy))); g.stroke(); } }
    soften(g, S, S, 1.6); for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, r = 1 + R() * 1.6; g.fillStyle = R() < 0.6 ? 'rgba(80,96,120,0.28)' : 'rgba(255,255,255,0.5)'; B.wrapped(S, S, x, y, 4, (X, Y) => { g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); }); } soften(g, S, S, 0.6); if (tone) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tone; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; } });
}
const grey = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 77, 60, 30, 90, ['#9a9fa6', '#666a70', '#8e9296'], '44'); });
const LAYERS = [[99, 0.06, ROCK.v2]];
// How far the sea reaches: dark and wet at the foot, a green line of weed, and a pale line of salt above it
const TIDE = /* glsl */`vec3 tbTide(vec3 c, float y, float up){ float w = 0.62 * (tbN(vTbW * 0.55 + 3.0) - 0.5) + 0.16 * (tbN(vTbW * 2.3) - 0.5), h = y + w, on = 1.0 - up;
  c = mix(c, c * vec3(0.42, 0.55, 0.62), on * (1.0 - smoothstep(0.52, 0.6, h))); c = mix(c, ${glsl3('#5d8f3f')}, on * 0.8 * smoothstep(0.36, 0.42, h) * (1.0 - smoothstep(0.62, 0.68, h))); return mix(c, c * 1.35 + 0.05, on * smoothstep(0.7, 0.74, h) * (1.0 - smoothstep(0.74, 0.95, h)) * 0.5); }\n`;
// Tops of the columns, five- and six-sided, where the rock is cut flat
const ENDS = B.CELLS + /* glsl */`vec3 tbEnds(vec3 c, vec2 g){ vec4 v = tbCells(g, vec2(64.0), 0.5); float fe = fwidth(g.x) + fwidth(g.y); vec3 o = c * (0.80 + 0.40 * tbH(vec3(v.zw, 7.0))) * (1.0 + 0.12 * smoothstep(0.1, 0.3, v.y)); return mix(o, c * vec3(0.26, 0.32, 0.42), (1.0 - smoothstep(0.04, 0.1 + fe, v.y)) * 0.2 / (0.2 + fe)); }\n`;
// Blocks have real boulders and columns as models: the painting only adds the tide, and the flat tops
const standing = (key, band) => ({ key: 'stand' + key, glsl: (band > 4 ? ENDS : '') + TIDE + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)); c *= mix(vec3(1.0), vec3(0.30, 0.34, 0.42), ${B.BEHIND} * (1.0 - up)); ${band > 4 ? 'if (up > 0.0) c = mix(c, tbEnds(c, p.xz / 0.88), up);' : ''} return tbTide(c, vTbI.y * ${band}.0, up); }` });
// Round land has them painted on, in light and shade
const boulderPaint = { key: 'boulderskin', glsl: B.CELLS + TIDE + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)); vec2 g = vec2(vTbI.x * 3.0, vTbI.y * 4.0); vec4 v = tbCells(g, vec2(3.0, 64.0), 0.45); float fe = fwidth(g.x) + fwidth(g.y);
  vec3 o = c * (0.82 + 0.36 * tbH(vec3(v.zw, 7.0))) * mix(0.62, 1.08, smoothstep(0.02, 0.42, v.y)); o = mix(o, c * vec3(0.30, 0.36, 0.48), (1.0 - smoothstep(0.03, 0.10 + fe, v.y)) * 0.2 / (0.2 + fe)); return tbTide(mix(o, c, up), vTbI.y * 4.0, up); }` };
const COLS = 6;
const columnPaint = { key: 'basaltskin', glsl: B.UP(COLS) + ENDS + TIDE + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)), s = tbUp(), id = floor(s), k = fract(s), y = vTbI.y * 16.0, h = tbH(vec3(mod(id, ${COLS}.0), 3.0, 1.0));
  float fw = fwidth(s), gap = (1.0 - smoothstep(0.02, 0.08 + fw, min(k, 1.0 - k))) * 0.12 / (0.12 + fw), j = y * 0.62 + h * 7.0, cell = floor(j), q = fract(j) - 0.5 - 0.3 * (tbH(vec3(id, cell, 5.0)) - 0.5), fj = fwidth(j), cut = (1.0 - smoothstep(0.012, 0.03 + fj, abs(q))) * 0.04 / (0.04 + fj);
  float face = k < 0.3 ? 0.80 : k < 0.72 ? 1.0 : 1.14; vec3 side = c * (0.84 + 0.3 * h) * mix(face, 1.0, min(1.0, fw * 2.0)); side = mix(side, side * vec3(0.24, 0.30, 0.40), max(gap, cut * 0.75));
  if (up > 0.0) side = mix(side, tbEnds(c, p.xz / 0.88), up); return tbTide(side, y, up); }` };
const cool = { key: 'searock', glsl: /* glsl */`vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float f = 1.0 - facing; f *= f; return lit + vec3(0.10, 0.15, 0.20) * f * f; }` }; // a little of the sky on wet stone

// ---- the rock itself ----
// Columns: six-sided pillars standing side by side, each in a few drums that sit a little off one another
function columns(q) {
  const K = new B.Kit(), done = new Set(), z = B.fit(q), r = 0.46 * z, OUT = 0.15 * z ** 0.5;
  const pillar = (x, z, y0, y1, R, out) => { const id = x.toFixed(2) + z.toFixed(2) + y0.toFixed(2) + y1.toFixed(2); if (done.has(id)) return; done.add(id); const tone = 0.78 + 0.46 * R(), turn = R() * TAU; let y = y0, top = y1 - (q.stretches.length ? 0 : 0.02 + 0.1 * R());
    while (y < top - 0.01) { let to = y + 1.0 + 1.7 * R(); if (top - to < 0.6) to = top; const k = 0.97 + 0.07 * R(), dx = (R() - 0.5) * 0.04, dz = (R() - 0.5) * 0.04, t = tone * (0.94 + 0.12 * R());
      const ring = (h, f) => Array.from({ length: 6 }, (_, i) => { const a = turn + i / 6 * TAU; return [x + dx + Math.cos(a) * r * k * f, h, z + dz + Math.sin(a) * r * k * f]; }), e = 0.035, c = [0.55, 0.62, 1, 1.02, 1.3, 1.12]; K.loft([ring(y, 0.93), ring(y + e, 1), ring(to - e, 1), ring(to, 0.92)], [[x + dx, y, z + dz], [x + dx, to, z + dz]], (n, i) => { const a = turn + i / 6 * TAU, d = n < 0 || n > 3 ? 1 : mix(0.62, 1.08, smooth(-0.5, 0.75, Math.cos(a) * out[0] + Math.sin(a) * out[1])); return [t, t, t].map((v) => v * c[n + 1] * d); }); y = to - 0.004; } };
  for (const w of B.walls(q)) { const y0 = w.y0, y1 = w.y1, P = (s, d) => { const x = []; x[w.k] = s; x[w.o] = w.plane + w.sg * (OUT - r * 0.92 - d); return x; };
    for (const [on, s, sg] of [[w.ca, w.a, 1], [w.cb, w.b, -1]]) if (on) { const x = P(s + sg * (r * 0.92 - OUT), 0); pillar(x[0], x[2], y0, y1, B.chance(x[0], x[2], 5), w.k ? [w.sg * 0.8, -sg * 0.8] : [-sg * 0.8, w.sg * 0.8]); }
    const a = w.ca ? w.a + 2 * r * 0.86 - OUT : w.a, b = w.cb ? w.b - 2 * r * 0.86 + OUT : w.b; if (b - a < 0.2) continue;
    const n = Math.max(1, Math.round((b - a) / (r * 1.42))); for (let i = 0; i < n; i++) { const s = a + (i + 0.5) * (b - a) / n, R = B.chance(s, w.plane, w.k, 9), x = P(s, (0.03 + 0.24 * R() * R()) * r * 2); pillar(x[0], x[2], y0, y1, R, w.o ? [0, w.sg] : [w.sg, 0]); } }
  const m = K.wall(q.materials.side(), 'columns', q.base, 16); if (m) { m.geometry = m.geometry.toNonIndexed(); m.geometry.computeVertexNormals(); } return m;
}

const TONES = ['#ffffff', '#d8dde4', '#fff4ea', '#e6f0f4', '#c9ced8', '#f1e4e4'].map(lin);
const WEED = [['#3f6b2c', '#7fa53a'], ['#5a6a1f', '#a9a53a'], ['#2f6f55', '#58ab78']].map((q) => q.map(lin)), CRUST = lin('#f1ecdf'), HOLE = lin('#6d6a72');
function dress(q) {
  const K = new B.Kit(), O = q.K.overhang;
  // kelp: groups of flat wavy ribbons that come out of the sand, over the edge and down the rock
  if (!B.inRow(q)) B.alongWalls(q, { every: 3.6, least: 0.7, end: 0.8, chance: 0.8, salt: 1 }, ({ at, s, R, r, lip }) => { const many = 2 + (R() * 3 | 0), [a, b] = WEED[R() * 3 | 0], long = Math.min(r.drop * 0.7, 0.7 + 0.9 * R()), t = r.top - lip, along = r.out[0] ? 2 : 0, e = Math.min(q.K.capBevel, t / 2);
    for (let i = 0; i < many; i++) { const w = 0.085 + 0.04 * R(), u = s + (i - (many - 1) / 2) * 0.24 + (R() - 0.5) * 0.06, len = long * (0.45 + 0.55 * R()), ph = R() * 6, path = [[O - e - 0.16, r.top - 0.06], [O - e, r.top + 0.008], [O - e * 0.3, r.top - e * 0.24], [O + 0.022, r.top - e], [O + 0.03, lip + 0.02]], n = 4; for (let j = 1; j <= n; j++) path.push([O * (1 - 0.2 * j / n) + 0.045, lip - len * j / n]);
      const line = path.map(([o, y], j) => at(u + (j > 3 ? 0.06 * Math.sin(ph + j * 1.5) * Math.min(1, (j - 3) / 2) : 0), y, o)), rad = path.map((_, j) => w * (j < 3 ? 0.7 + 0.13 * j : j === path.length - 1 ? 0.42 : 1.02 + 0.2 * Math.sin(ph * 2 + j * 2.2))), up = [0, 0, 0]; up[along] = 1;
      K.rod(line, rad, (k, c) => a.map((v, j) => mix(v, b[j], smooth(0.2, 1, k)) * (c === 0 || c === 2 ? 1.22 : 0.92)), { seg: 4, flat: 0.17, side: up, ends: 0.9 }); } });
  // barnacles: little open cones in clusters near the foot
  B.alongWalls(q, { every: 3.1, least: 0.9, end: 0.7, chance: 0.75, salt: 2 }, ({ at, s, R, r, foot, out }) => { const many = 3 + (R() * 4 | 0), y = foot + 0.75 + R() * Math.min(0.7, r.drop * 0.3), g = R() * TAU, deep = q.mode === 'v1' ? 0.1 : 0.12;
    for (let i = 0; i < many; i++) { const a = g + i * 2.4, d = i ? 0.075 + 0.03 * i : 0, rr = 0.05 + 0.028 * R(), put = B.stand(at(s + Math.cos(a) * d, y + Math.sin(a) * d, -deep), out, R() * 6), h = deep + rr * 0.8; K.loft([[1.2, deep * 0.6], [0.62, h], [0.42, h - rr * 0.1], [0.3, h - rr * 0.5]].map(([f, v]) => Array.from({ length: 7 }, (_, j) => put(Math.cos(j / 7 * TAU) * rr * f, v, Math.sin(j / 7 * TAU) * rr * f))), [put(0, -0.01, 0), put(0, h - rr * 0.52, 0)], (k, j) => (k >= 3 ? HOLE : CRUST.map((v) => v * (j & 1 ? 1 : 0.84)))); } });
  return [q.mode === 'v1' ? columns(q) : B.boulders(q, { colour: ROCK.v2, tones: TONES }), K.mesh(B.smallMaterial(), 'seaweed')].filter(Boolean);
}
const STONES = ['#6a8db2', '#9db4c8', '#4f6f92', '#f0ede2'].map(lin);
const flatTone = (hex) => () => B.picture(8, 8, () => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
export default {
  id: 'beachrocks', label: 'Beach: sea rocks', words: { cover: 'Sand', earth: 'Rock' },
  design: { cover: '#ffefcc', earth: ROCK }, lipShade: 0.72, sideTop: 1.05, sideBottom: 0.86, row: true, shape: { overhang: 0.16 },
  cover: B.cover({ id: 'rocks', base: '#ffefcc', light: '#fff9e6', dark: '#f2dba8', wash: 1 }),
  sides: { tint: { warm: [1.08, 1.04, 0.98], cool: [0.88, 0.93, 1.0], freq: [1 / 5, 1 / 2.5, 1 / 5] }, glow: '#101a26', grain: grey, material: { shade: [1, 1, 1], ink: B.UV, finish: cool },
    v1: { paint: () => { const one = stone(ROCK.v1); return canvas(512, 2048, (g) => { for (let i = 0; i < 4; i++) g.drawImage(one, 0, i * 512); }); }, plain: flatTone(ROCK.v1), material: { paint: standing('basalt', 16) } }, v2: { paint: () => stone(), layers: LAYERS, material: { paint: standing('boulders', 4) } } },
  vary: { label: 'Rock', v2: { label: 'Boulders', sides: { crisp: { paint: boulderPaint } } }, v1: { label: 'Columns', sides: { crisp: { paint: columnPaint } } } },
  blades: B.litter([[3, (K, p, R) => B.pebbles(K, p, R, STONES, 1.25)], [1.2, (K, p, R) => B.shell(K, p, R, 1.2)], [0.8, (K, p, R) => B.starfish(K, p, R, 1.1)]]),
  dress,
};
