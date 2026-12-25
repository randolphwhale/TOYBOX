// Bog, Lily: a mat of lily pads, laid over and under one another, on duckweed. The outermost pads droop over the edge. Below is cool pond clay:
// Stepped in smooth shelves, or (Strata) banded by old water lines, with stems trailing down. Water lilies open on top.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { Shapes, stand, plantMaterial, groundMaterial, edges, along, lin, smooth, mixed } from './bogKit.js';

const PAD = '#3f9a68', CLAY = { v1: '#6faea6', v2: '#74b0a8' };
const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

function duckweed() { // what shows between the pads
  return canvas(512, 512, (g, S) => { const R = rng(61); g.fillStyle = '#2f7f5c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const x = R() * S, y = R() * S, r = 3.4 + R() * 3, c = ['#3f9a68', '#4aa566', '#37906a', '#5bb066'][R() * 4 | 0]; wrap(S, S, (ox, oy) => { if (x + ox < -9 || x + ox > S + 9 || y + oy < -9 || y + oy > S + 9) return; g.globalAlpha = 0.75; g.fillStyle = c; g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.8, i, 0, 6.2832); g.fill(); }); }
    g.globalAlpha = 1; soften(g, S, S, 1.4); });
}
// The pads: balls in space, so that any surface cuts them into whole round pads, on a wall or a planet as well as on flat ground, and no two
// places are alike. The highest pad wins; it shades the one below. Every pad has a slit and faint ribs.
const PADS = { key: 'lilyPads', glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
  vec3 q = p / 0.78, b = floor(q - 0.5); float px = length(fwidth(p)) + 1e-4, top = -1.0, rad[8], pri[8], shade = 0.0; vec4 best = vec4(0.0); int at = -1;
  for (int i = 0; i < 8; i++) { vec3 k = b + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2)); float h = tbH(k), j = tbH(k + 31.7), l = tbH(k + 77.3);
    vec3 d = (q - k - 0.5 - (vec3(h, j, l) - 0.5) * 0.42) * 0.78; float r = 0.78 * (0.56 + 0.20 * fract(h * 7.31 + l)); rad[i] = length(d) - r; pri[i] = fract(j * 13.7 + h * 3.1);
    if (rad[i] < 0.0 && pri[i] > top) { top = pri[i]; at = i; d -= n * dot(d, n); best = vec4(d, h); } }
  for (int i = 0; i < 8; i++) if (pri[i] > top) shade = max(shade, 1.0 - smoothstep(0.0, 0.09, rad[i]));
  float near = 1.0 - smoothstep(0.03, 0.12, px);
  if (at >= 0) { vec3 u = abs(n.y) < 0.8 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0); u = normalize(u - n * dot(u, n)); vec3 v = cross(n, u); vec2 e = vec2(dot(best.xyz, u), dot(best.xyz, v)); float len = length(e), rim = -rad[at], t = best.w;
    float turn = t * 40.0, a = atan(e.y, e.x) + turn; a = abs(mod(a, 6.2831853) - 3.1415927); // 0 at the slit
    vec3 leaf = mix(vec3(0.036, 0.275, 0.120), vec3(0.092, 0.385, 0.105), fract(t * 9.7)); leaf = mix(leaf, vec3(0.030, 0.290, 0.180), 0.55 * step(0.72, fract(t * 5.3)));
    leaf *= 0.88 + 0.30 * smoothstep(0.30, 0.0, rim); // rises towards its rim
    leaf = mix(leaf, leaf * 1.55 + vec3(0.015, 0.03, 0.0), 0.65 * smoothstep(0.055 + px, 0.02, rim) );
    float ribs = abs(fract(a * 1.75) - 0.5) * 2.0; leaf *= 1.0 + near * 0.16 * smoothstep(0.75, 1.0, ribs) * smoothstep(0.06, 0.16, len) * smoothstep(0.02, 0.12, rim);
    float slit = smoothstep(0.02 + px, 0.0, a * len - 0.05 * len) * smoothstep(0.02, 0.06, len); leaf = mix(leaf, vec3(0.018, 0.130, 0.080), 0.8 * slit);
    c = mix(c, leaf, smoothstep(0.0, max(0.012, px), rim)); }
  return c * (1.0 - 0.42 * shade); }` };

function clay() { return canvas(256, 256, (g, S) => { g.fillStyle = '#f4f6f4'; g.fillRect(0, 0, S, S); softField(g, S, 71, 30, 20, 56, ['#ffffff', '#d3dcd8'], '55'); const R = rng(73); for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, l = 40 + R() * 70; g.strokeStyle = 'rgba(70,104,106,0.12)'; g.lineWidth = 3; for (const ox of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + l / 2, y + 3, x + ox + l, y); g.stroke(); } } soften(g, S, S, 1.6); }); }
function waterlines(plain = false) { // cool clay, stained darker or paler where the water once stood
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => {
    const R = rng(79), tones = ['#6faea6', '#5f9f9c', '#82bcae', '#569498', '#78b4aa', '#68a7a2'], bands = []; let y = 0, prev = -1;
    while (y < H) { const h = 22 + R() * 46; let c; do { c = R() * tones.length | 0; } while (c === prev); prev = c; bands.push([y, tones[c], R()]); y += h; } const k = H / y;
    g.fillStyle = tones[0]; g.fillRect(0, 0, S, H); for (const [y0, c] of bands) { g.fillStyle = c; g.fillRect(0, y0 * k, S, H); }
    if (plain) return; for (const [y0, , r] of bands) if (r > 0.5) { g.fillStyle = r > 0.75 ? 'rgba(206,226,206,0.42)' : 'rgba(40,76,84,0.32)'; g.fillRect(0, y0 * k - 2, S, 4 + r * 2); }
    softField(g, S, 81, 20, 40, 90, ['#8fb4a8', '#56807f'], '2c'); soften(g, S, H, 2);
  });
}
function bed() { return canvas(512, 512, (g, S) => { g.fillStyle = '#808280'; g.fillRect(0, 0, S, S); softField(g, S, 83, 70, 26, 84, ['#9ea49e', '#646c6c', '#90968e'], '44'); const R = rng(85); for (let i = 0; i < 24; i++) { const x = 10 + R() * (S - 20), y = 10 + R() * (S - 20), r = 5 + R() * 5; g.fillStyle = 'rgba(60,72,74,0.3)'; g.beginPath(); g.ellipse(x + 1.5, y + 2, r, r * 0.75, i, 0, 6.2832); g.fill(); g.fillStyle = 'rgba(170,176,164,0.65)'; g.beginPath(); g.ellipse(x, y, r * 0.92, r * 0.68, i, 0, 6.2832); g.fill(); } soften(g, S, S, 1); }); }

const leafy = groundMaterial((shift) => { const m = terrainMaterial({ color: PAD, shift, shade: [1, 1, 1] }); m.emissive.set(shift ? shift.picked : PAD).multiplyScalar(0.06); return m; });
// Pads that lie half over the edge: flat on the ground behind it, bent down over the lip in front. Ribs and a rim, as the painted ones have
function droops(list, K, shift) {
  const S = new Shapes(); let left = 90;
  for (const e of list) along(e, 1.25, 0.42, 11, (s, R) => { if (R() < 0.14 || !left--) return; const r = 0.36 + 0.2 * R(), c = -0.1 + 0.16 * R(), o = K.overhang, t = e.top - e.lip, b = Math.min(0.2, t / 2), RIBS = 9, slit = 1.57 + (R() < 0.5 ? 1 : -1) * (0.7 + 1.6 * R()), tone = 0.82 + 0.4 * R(), tint = [0.8 + 0.8 * R(), 1, 0.8 + 0.3 * R()], up = 0.015 + 0.035 * R();
    // u metres outwards over the surface: flat, round the lip (radius b), then down, hanging clear of it
    const over = (u, lift) => { const flat = o - b, turn = b * Math.PI / 2; if (u < flat) return [u, e.top + lift]; const a = Math.min(1, (u - flat) / turn) * Math.PI / 2, down = Math.max(0, u - flat - turn); return [flat + Math.sin(a) * (b + lift), e.top - b + Math.cos(a) * (b + lift) - down]; };
    const P = (q, k, lift) => { const [out, y] = over(c + Math.sin(q) * r * k, lift + 0.03 * k * k); return e.pt(s + Math.cos(q) * r * k, out, y); };
    // round the pad from one lip of the slit to the other, a rib at every second point
    const spokes = Array.from({ length: RIBS * 2 + 1 }, (_, i) => [slit + 0.13 + i / (RIBS * 2) * (6.2832 - 0.26), i & 1]), ring = (k, lift) => spokes.map(([q, rib]) => P(q, k, lift + (rib ? 0.012 * k : 0))), L = (k, j = k) => spokes.map(([, rib]) => tint.map((x) => x * tone * (rib ? j : k)));
    const heart = tint.map((x) => x * tone * 0.8); S.add([[P(0, 0, up - 0.05)], ring(0.55, up - 0.05), ring(0.98, up - 0.03), ring(1, up), ring(0.87, up + 0.01), ring(0.45, up + 0.008), [P(0, 0, up + 0.004)]], [heart, L(0.55), L(0.75), L(1.55), L(0.98, 1.22), L(0.84, 1.12), heart]); });
  return S.mesh(leafy(shift), 'lily-pads');
}
// Stems that trail down the bank, with small round leaves and a bud or two
const VINE = lin('#4c8a4a'), SMALL = [lin('#3a8a55'), lin('#8cc65a')], BUD = [lin('#d8648f'), lin('#ffd3df')];
function trails(list) {
  const S = new Shapes(); let left = 46;
  for (const e of list) along(e, 2.4, 0.4, 13, (s0, R) => { if (e.drop < 0.9 || R() < 0.25 || !left--) return; const L = Math.min(e.drop * 0.85, 0.7 + 1.7 * R()), dir = R() < 0.5 ? -1 : 1, w = 0.1 + 0.14 * R(), N = 9, at = (t) => s0 + dir * w * Math.sin(t * 4.2) * (0.3 + t), pts = [], prof = [];
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push(e.pt(at(t), 0.035, e.lip + 0.1 - (L + 0.1) * t)); prof.push([i === N ? 0 : 0.036 - 0.014 * t, VINE]); } S.tube(pts, prof, 5);
    for (let i = 1, m = Math.round(L / 0.24); i <= m; i++) { const t = (i - 0.2) / m, sg = i & 1 ? 1 : -1, r = (0.15 - 0.05 * t) * (0.85 + 0.3 * R()), s = at(t) + sg * r * 0.85, y = e.lip - L * t, K = 7, disc = (k, o) => Array.from({ length: K }, (_, j) => { const q = j / K * 6.2832; return e.pt(s + Math.cos(q) * r * k, o + 0.025 * (1 - Math.sin(q)) , y + Math.sin(q) * r * k * 0.92); }), c = mixed(SMALL[0], SMALL[1], R());
      S.add([[e.pt(s, 0.03, y)], disc(1, 0.045), disc(0.6, 0.075), [e.pt(s, 0.08, y)]], [SMALL[0], mixed(c, SMALL[1], 0.6), c, c]); }
    if (R() < 0.6) { const [x, y, z] = e.pt(at(1), 0.06, e.lip - L); S.turned([x, y, z], [[-0.13, 0, BUD[1]], [-0.07, 0.05, BUD[0]], [0, 0.06, BUD[0]], [0.06, 0.035, SMALL[0]], [0.09, 0, SMALL[0]]], 6); } });
  return S.mesh(plantMaterial(), 'trailing-stems');
}
// A water lily: two rows of pointed petals round a gold heart. Some white, some pink
const PETAL = [[lin('#f2a3bd'), lin('#fff3f3')], [lin('#e0608c'), lin('#ffc1d0')]], GOLD = lin('#ffc23c');
const lily = stand((S, R) => { const col = PETAL[R() < 0.6 ? 0 : 1], k = 0.85 + 0.35 * R(), turn = R() * 6.28;
  for (const [n, len, rise, off, wide] of [[8, 0.27, 0.3, 0, 0.13], [6, 0.19, 0.85, 0.4, 0.11]]) for (let i = 0; i < n; i++) { const a = turn + off + i / n * 6.2832, c = Math.cos(a), s = Math.sin(a), l = len * k, P = (o, h, w) => [c * o - s * w, h, s * o + c * w], w = wide * k / 2;
    const mid = l * 0.55, tip = l; S.add([[P(0.02, 0.03, 0)], [P(mid, 0.03 + mid * rise * 0.8, -w), P(mid, 0.0 + mid * rise * 0.8, 0), P(mid, 0.03 + mid * rise * 0.8, w), P(mid, 0.02 + mid * rise * 0.8 + 0.012, 0)], [P(tip, 0.045 + tip * rise, 0)]], [col[0], mixed(col[0], col[1], 0.65), col[1]]); }
  S.turned([0, 0.03, 0], [[0, 0, GOLD], [0.01, 0.055 * k, GOLD], [0.05 * k, 0.05 * k, GOLD], [0.075 * k, 0, GOLD]], 7);
}, 0.45);

export default {
  id: 'bogLily', label: 'Bog: Lily', words: { cover: 'Pads', earth: 'Clay' }, vary: { label: 'Bank', v2: { label: 'Shelves' }, v1: { label: 'Trailing' } },
  design: { cover: PAD, earth: CLAY },
  shape: { overhang: 0.17, capT: 0.4, capR: 0.42, capBevel: 0.18, bodyR: 0.28, bodyBevel: 0.17 },
  lipShade: 0.6, sideTop: 1.05, sideBottom: 0.78,
  cover: { paint: duckweed, patch: 5, tint: { warm: [1.05, 1.0, 0.95], cool: [0.9, 0.97, 1.05], soft: [0.2, 0.8] }, glow: 0x02100a, material: { paint: PADS, shade: [1, 0.85, 0.75] } },
  sides: { tint: { warm: [1.08, 1.02, 0.94], cool: [0.86, 0.94, 1.0], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: 0x0e2c2b, grain: bed, material: { shade: [1.05, 0.9, 0.8] },
    v1: { paint: () => waterlines(), plain: () => waterlines(true) },
    v2: { paint: clay, layers: [[1.4, 0, '#74b0a8'], [1.0, 0.12, '#8ac0b0'], [1.75, 0.03, '#66a3a0'], [1.15, 0.13, '#80b8ac'], [1.55, 0.05, '#6caaa4']] } },
  blades: { density: 0.05, max: 110, margin: 0.5, draw: lily, material: plantMaterial },
  dress: ({ runs, K, seed, shift, mode }) => { const list = edges(runs, K, seed, 0.3); return [droops(list, K, shift.cover), mode === 'v1' && trails(list)].filter(Boolean); },
};
