// Ice: a thick, soft blanket of snow over clear blue ice. The snow is matt and round; the ice is hard, cut in crisp planes, pale along
// its edges and lit from within. Stepped: great slabs of ice. Strata: the smooth blue bands of a glacier. Icicles hang from the snow's lip.
import * as THREE from 'three';
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';

export const SNOW = '#edf4fd';
const ICE = { v1: '#52c0e8', v2: '#55c3ea' };
export const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

// Packed snow: soft shallow dimples, each a cool hollow with a lit rim beside it, and no direction
export function snow() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = SNOW; g.fillRect(0, 0, S, S);
    softField(g, S, 5, 50, 45, 110, ['#fbfdff', '#dfeafa'], '48');
    const R = rng(12);
    for (let i = 0; i < 170; i++) { const x = R() * S, y = R() * S, r = 16 + R() * 26, a = R() * 3.14, k = 0.55 + R() * 0.35, d = r * 0.35;
      wrap(S, S, (ox, oy) => { if (x + ox < -60 || x + ox > S + 60 || y + oy < -60 || y + oy > S + 60) return;
        g.fillStyle = 'rgba(184,211,245,0.10)'; g.beginPath(); g.ellipse(x + ox, y + oy, r, r * k, a, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(x + ox + d, y + oy + d, r * 0.85, r * k * 0.8, a, 0, 6.2832); g.fill(); }); }
    soften(g, S, S, 6);
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(4 + R() * (S - 8), 4 + R() * (S - 8), 0.8 + R() * 0.8, 0, 6.2832); g.fill(); }
  });
}

// Cut ice: a tile of large slanting planes that differ a little in tone, some with a pale edge where two meet
export function planes(g, S, H, seed, n, tall, tone, edge) {
  const R = rng(seed), P = Array.from({ length: n }, () => [R() * S, R() * H, R(), R()]), im = g.getImageData(0, 0, S, H), D = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) { let a = 1e9, b = 1e9, A = null;
    for (const p of P) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); if (dx > S / 2) dx = S - dx; if (dy > H / 2) dy = H - dy; const d = Math.hypot(dx, dy / tall); if (d < a) { b = a; a = d; A = p; } else if (d < b) b = d; }
    let sx = x - A[0], sy = y - A[1]; if (sx > S / 2) sx -= S; if (sx < -S / 2) sx += S; if (sy > H / 2) sy -= H; if (sy < -H / 2) sy += H;
    const slope = (sx * (A[3] - 0.5) + sy * 0.35 / tall) / S * 1.6, k = (A[2] - 0.5) * tone + slope * tone, e = Math.max(0, 1 - (b - a) / 2.6) * edge * (0.25 + 0.75 * A[3]), i = (y * S + x) * 4;
    for (let c = 0; c < 3; c++) D[i + c] = Math.min(255, D[i + c] * (1 + k * [1.25, 0.8, 0.45][c]) + e * (255 - D[i + c])); }
  g.putImageData(im, 0, 0);
}
// A crack inside the ice: a bent white line that forks, with a soft pale haze on one side
export function crack(g, S, H, R, x, y, a, len, w) {
  const pts = [[x, y]]; for (let l = 0; l < len;) { const s = 14 + R() * 26; a += (R() - 0.5) * 0.9; x += Math.cos(a) * s; y += Math.sin(a) * s; l += s; pts.push([x, y]); }
  const line = (ox, oy, width, col) => { g.strokeStyle = col; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([p, q], i) => (i ? g.lineTo(p + ox, q + oy) : g.moveTo(p + ox, q + oy))); g.stroke(); };
  wrap(S, H, (ox, oy) => { line(ox + w * 2, oy + w * 1.5, w * 5, 'rgba(255,255,255,0.10)'); line(ox, oy, w, 'rgba(255,255,255,0.55)'); });
  return pts;
}
function slab() { // white = the layer's own colour
  return canvas(512, 512, (g, S) => {
    g.fillStyle = '#e4e9ee'; g.fillRect(0, 0, S, S); planes(g, S, S, 9, 13, 1.5, 0.2, 0.4);
    const R = rng(23); for (let i = 0; i < 4; i++) { const p = crack(g, S, S, R, R() * S, R() * S, R() * 6.28, 90 + R() * 80, 2), q = p[1 + (R() * (p.length - 2) | 0)]; crack(g, S, S, R, q[0], q[1], R() * 6.28, 50, 1.5); }
    soften(g, S, S, 0.8);
  });
}
// Glacier: broad wavy bands from pale to deep, with thin milky lines of old snow between some. plain: only the bands, level (see terrainMaterial's cut)
function glacier(plain = false) {
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => {
    const R = rng(33), tones = ['#6dd0ee', '#45b6e4', '#8fe0f4', '#38a8dc', '#5cc6ea', '#7dd8f1', '#40b0e0'], bands = []; let y = 0, prev = -1;
    while (y < H) { const h = 26 + R() * 52; let c; do { c = R() * tones.length | 0; } while (c === prev); prev = c; bands.push([y, h, tones[c], R() * 6.28, R() * 6.28, R()]); y += h; }
    const k = H / y; g.fillStyle = tones[0]; g.fillRect(0, 0, S, H);
    const wave = (x, p, q) => (plain ? 0 : Math.sin(x / S * 6.2832 + p) * 5 + Math.sin(x / S * 12.566 + q) * 2.4);
    for (const [y0, , col, p, q] of bands) { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 * k + wave(x, p, q)); g.lineTo(S, H); g.closePath(); g.fill(); }
    if (plain) return;
    for (const [y0, , , p, q, r] of bands) if (r > 0.45) { g.strokeStyle = 'rgba(240,251,255,0.55)'; g.lineWidth = 2 + r * 3; g.beginPath(); for (let x = -8; x <= S + 8; x += 8) g.lineTo(x, y0 * k + wave(x, p, q)); g.stroke(); }
    soften(g, S, H, 2.2); planes(g, S, H, 14, 26, 2.2, 0.07, 0);
  });
}
// Ice cut flat: clouded, with a few long white cracks running every way. Mid grey changes nothing.
export function sheet() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = '#7e8184'; g.fillRect(0, 0, S, S); softField(g, S, 61, 46, 40, 110, ['#92989c', '#686e76', '#a0a4a6'], '4a');
    const R = rng(67); for (let i = 0; i < 6; i++) { const p = crack(g, S, S, R, R() * S, R() * S, i * 1.05 + R() * 0.5, 170 + R() * 140, 2), q = p[2]; if (q) crack(g, S, S, R, q[0], q[1], R() * 6.28, 80, 1.4); }
    soften(g, S, S, 0.9);
  });
}

// Pale where the ice turns a corner, except underneath: an edge lets the light through. For blocks only: on round land every place faces some slant.
export const EDGE = { key: 'iceEdge', glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float turn = max(abs(n.x), max(abs(n.y), abs(n.z))); return mix(c, vec3(0.66, 0.92, 1.0), 0.6 * smoothstep(0.998, 0.88, turn) * smoothstep(-0.45, 0.1, n.y)); }` };
// Hard and clear: the sky in it at a slant
export const CLEAR = { key: 'iceClear', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float f = 1.0 - facing; f *= f; float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(c, vec3(0.3, 0.59, 0.11))); lit *= mix(mix(vec3(0.75, 0.88, 0.95), vec3(0.86, 1.12, 1.26), smoothstep(0.3, 0.65, k)), vec3(1.0), smoothstep(0.5, 1.0, k)); return lit + (vec3(0.55, 0.80, 0.95) - 0.4 * lit) * f * f * 0.45 * min(1.0, k * k * 1.6); }` };

// Snow in the shade is blue, never grey. By night it stays a dim blue: k = how much light falls here
export const COLD = { key: 'snowCold', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(c, vec3(0.3, 0.59, 0.11))); return lit * mix(mix(vec3(0.60, 0.80, 1.12), vec3(0.88, 1.10, 1.42), smoothstep(0.3, 0.65, k)), vec3(1.0), smoothstep(0.5, 1.0, k)); }` };

const icicleMats = new Map();
function icicleMat(shift) {
  const k = shift?.key || ''; let m = icicleMats.get(k);
  if (!m) { m = terrainMaterial({ color: '#a9def4', shift, finish: CLEAR, shade: [1, 0.8, 0.65] }); m.emissive.set(shift ? shift.picked : '#2f86b8').multiplyScalar(shift ? 0.25 : 0.6); icicleMats.set(k, m); }
  return m;
}
// Icicles in loose groups under the lip, each a fat tapering spike of ice
export function icicles({ runs, K, seed, shift }) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  const spike = (x, y, z, r, len, turn) => { const rings = [[-0.1, 0.62, 1.05], [0.02, 1, 1], [0.3, 0.7, 0.96], [0.68, 0.36, 1.06]], N = 6, a = pos.length / 3;
    for (const [t, w, c] of rings) for (let i = 0; i < N; i++) { const q = turn + i / N * 6.2832, l = Math.hypot(1, r / len); pos.push(x + Math.cos(q) * r * w, y - t * len, z + Math.sin(q) * r * w); nor.push(Math.cos(q) / l, -r / len / l, Math.sin(q) / l); col.push(c, c, c); uv.push(0, 0); }
    pos.push(x, y - len, z); nor.push(0, -1, 0); col.push(1.2, 1.2, 1.2); uv.push(0, 0);
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const A = a + j * N + i, B = a + j * N + (i + 1) % N; idx.push(A, B, A + N, B, B + N, A + N); }
    for (let i = 0; i < N; i++) idx.push(a + (rings.length - 1) * N + i, a + (rings.length - 1) * N + (i + 1) % N, a + rings.length * N);
    for (let i = 1; i < N - 1; i++) idx.push(a, a + i + 1, a + i); }; // closed on top, inside the snow
  runs.forEach((q, n) => {
    if (q.face !== 'top' || q.kind !== 'free' || q.drop < 0.7) return;
    const k = q.out[0] ? 2 : 0, from = q.from[k] + Math.max(0.3, q.round[0]), to = q.to[k] - Math.max(0.3, q.round[1]), R = rng(Math.round(q.from[k] * 7) + n * 131 + seed * 977 + 5);
    for (let at = from + R() * 1.4; at < to;) {
      const many = 1 + (R() * 3 | 0), big = 0.55 + R() * 0.45;
      for (let i = 0; i < many && at < to; i++) { const main = i === (many >> 1), len = Math.min(q.drop * 0.55, (main ? 0.85 : 0.4 + R() * 0.2) * big), r = (main ? 0.13 : 0.09) * (0.85 + 0.3 * R()), p = [...q.from]; p[k] = at;
        const back = K.overhang * 0.68; spike(p[0] - q.out[0] * back, q.lip + 0.03, p[2] - q.out[2] * back, r, len, R() * 6.28); at += r * 1.9 + 0.03 + R() * 0.06; }
      at += 1.3 + R() * 3.2;
    }
  });
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('color', f(col, 3)); g.setAttribute('uv', f(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, icicleMat(shift.earth)); m.name = 'icicles'; m.castShadow = true; m.receiveShadow = true; return m;
}

// Where the meadow has a tuft of grass, a low smooth drift of snow. Only on level ground: on a wall or a ball it looks like a wart
export function heap(B, { p, n, R }) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l);
  const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]], w = 0.3 + 0.16 * R(), h = w * (0.24 + 0.08 * R()), long = 1.5 + 0.5 * R(), turn = R() * 6.28, N = 12;
  const first = B.pos.length / 3, put = (q, u, up, slope) => { const c = Math.cos(q) * u * w * long, d = Math.sin(q) * u * w, x = c * Math.cos(turn) - d * Math.sin(turn), z = c * Math.sin(turn) + d * Math.cos(turn), nx = Math.cos(q + turn) * slope, nz = Math.sin(q + turn) * slope, m = Math.hypot(1, slope);
    for (let i = 0; i < 3; i++) { B.pos.push(p[i] + s[i] * x + t[i] * z + n[i] * up); B.nor.push((n[i] + s[i] * nx + t[i] * nz) / m); } B.col.push(1, 1, 1); };
  const rings = [[1, -0.01, 0], [0.78, h * 0.2, 0.36], [0.5, h * 0.66, 0.42], [0.24, h * 0.94, 0.2]];
  for (const [u, up, k] of rings) for (let i = 0; i < N; i++) put(i / N * 6.2832, u, up, k); put(0, 0, h, 0);
  const tri = (a, b, c) => B.idx.push(first + a, first + b, first + c);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const A = j * N + i, C = j * N + (i + 1) % N; tri(A, C, A + N); tri(C, C + N, A + N); }
  for (let i = 0; i < N; i++) tri((rings.length - 1) * N + i, (rings.length - 1) * N + (i + 1) % N, rings.length * N);
}

export default {
  id: 'ice', label: 'Ice', words: { cover: 'Snow', earth: 'Ice' },
  design: { cover: SNOW, earth: ICE },
  shape: { overhang: 0.2, capT: 0.5, capR: 0.44, capBevel: 0.225, bodyR: 0.22, bodyBevel: 0.09 },
  lipShade: 0.66, sideTop: 1.06, sideBottom: 0.8,
  cover: { paint: snow, patch: 4.5, tint: { warm: [1.02, 1.01, 0.99], cool: [0.9, 0.96, 1.0], soft: [0.2, 0.8] }, glow: 0x0c1c36, material: { finish: COLD, shade: [1.1, 0.75, 0.4] } },
  sides: {
    tint: { warm: [1.06, 1.03, 1.0], cool: [0.86, 0.94, 1.0], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: 0x06304a, grain: sheet,
    crisp: { paint: null }, // round land has no cut edges
    material: { paint: EDGE, finish: CLEAR, shade: [1.1, 0.85, 0.6] },
    v1: { paint: () => glacier(), plain: () => glacier(true) },
    v2: { paint: slab, layers: [[1.7, 0, '#55c3ea'], [0.85, 0.12, '#7cdcf3'], [2.05, 0.03, '#3fb0e0'], [1.15, 0.13, '#66cff0'], [1.5, 0.05, '#4abbe6']] },
  },
  blades: { density: 0.05, max: 220, margin: 0.8, least: 2.4, keep: (p, n) => n[1] > 0.9, round: false, draw: heap },
  dress: icicles, slick: true,
};
