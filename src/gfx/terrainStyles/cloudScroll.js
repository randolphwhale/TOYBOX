// Cloud, Scroll: a cloud out of an old painted scroll. Ivory on top, soft jade below, with great curls rolled up along its edge.
// The maker's choice: Curls (big round puffs along the edge, each rolled up in a curl, over a quiet wall) or Waves (smaller curls over walls painted in overlapping rings).
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { Skin, openWalls, coverWalls, puff, beads, swells, cloudLight, puffMaterial, smooth } from './cloudParts.js';

const TOP = '#fff3dc', SIDE = '#c4e8d2';
const LIGHT = cloudLight('Scroll', [1.36, 1.5, 1.52], [1.44, 1.5, 1.46], [1.0, 0.96, 0.78], 0.3), SHADE = [1.25, 0.6, 0.85], tint = { warm: [1.02, 1.0, 0.96], cool: [0.95, 1.0, 1.0] };
const each = (S, x, y, r, f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < S + r) f(x + ox, y + oy); };
// Broad brushed curls lying every way, each a soft band that rolls itself up
function ground() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = TOP; g.fillRect(0, 0, S, S); softField(g, S, 5, 26, 60, 120, ['#fffaf0', '#f3ecd2'], '50'); g.lineCap = 'round'; const R = rng(6);
    for (const [x, y, r] of [[140, 150, 122], [392, 380, 128]]) { const turn = R() * 6.28, hand = R() < 0.5 ? 1 : -1;
      each(S, x, y, r * 2, (X, Y) => { for (const [w, col, off] of [[0.3, 'rgba(176,218,192,0.10)', 0.07], [0.2, 'rgba(255,253,246,0.5)', -0.03]]) { let p = null; for (let i = 0; i <= 60; i++) { const t = i / 60, a = turn + hand * t * 9.6, q = r * (1.12 - 0.98 * t) + off * r, z = [X + Math.cos(a) * q, Y + Math.sin(a) * q]; if (p) { g.strokeStyle = col; g.lineWidth = r * w * (0.35 + 0.9 * Math.sin(Math.min(1, t * 1.25) * 2.6)); g.beginPath(); g.moveTo(...p); g.lineTo(...z); g.stroke(); } p = z; } } }); }
    soften(g, S, S, 3);
  });
}
const quiet = () => canvas(512, 512, (g, S) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S); softField(g, S, 8, 40, 50, 120, ['#e2f2e6', '#ffffff', '#fff8e6'], '66'); });
// Rings upon rings: rows of round waves, each row covering the feet of the one behind it
function waves() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S); const n = 2, w = S / n, h = w / 2, rows = S / h; // whole numbers, so the tile closes
    for (let j = -1; j <= rows + 1; j++) for (let i = -1; i <= n + 1; i++) { const x = (i + (j & 1) / 2) * w, y = j * h + h; for (const [k, col] of [[1, '#fffdf2'], [0.88, '#dcf0e2'], [0.7, '#fffdf2'], [0.58, '#cfeada'], [0.38, '#fffdf2'], [0.26, '#dcf0e2']]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, w * 0.56 * k, 0, 6.2832); g.fill(); } }
    soften(g, S, S, 1.3);
  });
}
const under = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 41, 60, 40, 95, ['#969288', '#6c7674', '#9a968c'], '40'); });

// The curl on every puff: one brush line that starts broad at the rim and rolls up into the middle, drawn by the shader from the puff's own round front, so it is crisp at any distance
const CURL = { key: 'scrollCurl', glsl: /* glsl */`
vec3 tbInk(vec2 p, vec3 c){ p += vec2(0.06, -0.04); float r = length(p), a = atan(p.y, p.x) / 6.2832, gap = 0.36, n = floor((r - 0.10) / gap - a + 0.5), t = n + a; // t = turns out from the middle
  float d = abs(r - 0.10 - gap * t), w = 0.022 + 0.030 * smoothstep(0.1, 1.5, t), e = max(fwidth(r), 0.012), on = (1.0 - smoothstep(w - e, w + e, d)) * smoothstep(-0.05, 0.05, t) * (1.0 - smoothstep(1.95, 2.05, t));
  float under = smoothstep(0.0, -0.16, r - 0.10 - gap * t) * smoothstep(-0.30, -0.10, r - 0.10 - gap * t) * step(0.2, t) * (1.0 - step(2.0, t));
  c *= mix(vec3(1.0), vec3(0.88, 0.97, 0.92), under); return mix(c, vec3(0.30, 0.62, 0.47) * dot(c, vec3(0.4)), on * 0.8); }` };
const bead = (up) => 0.8 + 0.24 * smooth((up + 0.85) / 1.2), tone = (h, up) => 0.86 + 0.12 * smooth(h * 1.3) + 0.06 * smooth((up + 0.6) / 1.1), PUFF = { ...tint, finish: LIGHT, shade: SHADE };
function body(q, field) { const W = new Skin(); puff(W, openWalls(q.body, q.blocks), { field, out: 0.06, back: 0.16, head: 0.45, foot: 0.4, round: 0.6, base: q.base, shade: tone }); return W.mesh(q.materials.side(SIDE), 'cloud-side'); }
function curls(q) {
  const own = coverWalls(q, 0.2), C = new Skin(), P = new Skin(); puff(P, own.up, { field: swells([1.8, 1.6, 1.8], 5), out: 0.1, back: 0.03, head: 0.4, shade: tone });
  beads(C, own.lip, { r: [0.42, 0.92], out: 0.36, lift: -0.1, flat: 0.94, every: 1.42, seed: 2, turn: true, shade: bead });
  return [body(q, swells([2.2, 1.7, 2.2], 3)), P.mesh(q.materials.cover, 'cloud-top'), C.mesh(puffMaterial('scroll:curl', TOP, q.shift.cover, { ...PUFF, ink: CURL }, 0x14120a), 'cloud-curls')].filter(Boolean);
}
function rolled(q) {
  const own = coverWalls(q, 0.1), P = new Skin(), C = new Skin(); puff(P, own.up, { field: swells([1.8, 1.6, 1.8], 5), out: 0.1, back: 0.03, head: 0.4, shade: tone });
  beads(C, own.lip, { r: [0.36, 0.56], out: 0.28, lift: -0.1, flat: 0.92, every: 1.5, seed: 2, turn: true, shade: bead });
  return [body(q, swells([3, 2.4, 3], 3, 7)), P.mesh(q.materials.cover, 'cloud-top'), C.mesh(puffMaterial('scroll:curl', TOP, q.shift.cover, { ...PUFF, ink: CURL }, 0x14120a), 'cloud-lip')].filter(Boolean);
}
export default {
  id: 'cloud_scroll', label: 'Cloud: Scroll', words: { cover: 'Cloud top', earth: 'Cloud' },
  design: { cover: TOP, earth: { v1: SIDE, v2: SIDE } },
  shape: { overhang: 0.06, capT: 0.46, capR: 0.55, capBevel: 0.21, bodyR: 0.44, bodyBevel: 0.14, bandM: 4 },
  lipShade: 0.74, sideTop: 1.0, sideBottom: 0.86,
  cover: { paint: ground, patch: 6, tint: { ...tint, soft: [0.2, 0.8] }, glow: 0x14120a, material: { finish: LIGHT, shade: SHADE } },
  sides: { tint: { ...tint, freq: [1 / 7, 1 / 5, 1 / 7] }, glow: 0x0c1e18, grain: under, inset: 0.3, material: { finish: LIGHT, shade: SHADE }, v1: { paint: waves, plain: null, material: { color: SIDE } }, v2: { paint: quiet, layers: [[999, 0.3, SIDE]] } },
  dress: curls,
  vary: { label: 'Cloud', v2: { label: 'Curls' }, v1: { label: 'Waves', dress: rolled } },
};
