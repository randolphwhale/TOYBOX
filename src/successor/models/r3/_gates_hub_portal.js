// Everything only the Toy Box Portal needs: chamfered boards, the arch, and its two painted sheets.
import { THREE, V3, TAU, paint, css, rng, mix, tint } from '../worldkit.js';
import { crisp, blend } from './_gates_craft.js';

// ------------------------------------------------------------------ paint colours, all worked out from the box colour and the accent
const hsl = (c) => new THREE.Color(c).getHSL({});
// shade slides toward teal, violet or wine depending on the paint, light goes warm; never grey
export const deep = (c, k) => { const h = hsl(c).h; return blend(c, h < 0.13 || h > 0.9 ? 0x7d1238 : h < 0.21 ? 0x9c4210 : h < 0.45 ? 0x045a4a : 0x2a2288, k); };
// boards are a step brighter than the posts; warm paints turn to salmon when lightened, so they only grow richer
const bright = (c) => { const q = hsl(c); return q.h < 0.2 || q.h > 0.92 ? tint(c, -0.03, 0.2, 0.008) : tint(c, 0.05, 0.1); };
export const lift = (c, k) => blend(c, 0xfff6c8, k);

// ------------------------------------------------------------------ sheets: 512 units wide, painted at S pixels a unit
export const BOX = { W: 512, H: 512, boards: [0, 0, 256, 256], lining: [256, 0, 256, 208], frame: [0, 256, 256, 44], frame2: [0, 302, 256, 44], trim: [0, 348, 256, 44], trim2: [0, 394, 256, 44], rug: [256, 210, 192, 96], plate: [256, 308, 154, 70], brass: [414, 308, 60, 44], brassTop: [414, 354, 60, 24], white: [480, 308, 28, 28], lidtop: [256, 380, 256, 130], band: [0, 440, 256, 34], dark: [0, 478, 256, 30] };
export const TOY = { W: 512, H: 256, honey: [0, 0, 192, 160], plank: [0, 162, 256, 44], plank2: [0, 208, 256, 44], brass: [194, 0, 60, 64], rope: [194, 98, 60, 60], ball: [258, 0, 252, 126], block: [258, 130, 72, 72], ring: [334, 130, 176, 72] };
// picture position inside a region: a left to right, b top to bottom, both 0..1; kept one unit inside so neighbours never bleed
export const spot = (S, r, a, b) => { const c = (x) => Math.max(0, Math.min(1, x)); return [(S[r][0] + 1.5 + c(a) * (S[r][2] - 3)) / S.W, 1 - (S[r][1] + 1.5 + c(b) * (S[r][3] - 3)) / S.H]; };

const stroke = (g, col, w, pts) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); pts.length > 4 ? g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]) : g.lineTo(pts[2], pts[3]); g.stroke(); };
const inRegion = (g, r, fn) => { g.save(); g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip(); g.translate(r[0], r[1]); fn(r[2], r[3]); g.restore(); };
const grad = (g, x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) q.addColorStop(t, typeof c === 'number' ? css(c) : c); return q; };

// upright boards: joint, light left edge, a few long soft strokes, shade under the top rail and above the bottom one
function boards(g, r, n, c, seed, { wood = false } = {}) {
  inRegion(g, r, (w, h) => { const R = rng(seed), b = w / n, D = wood ? 0x7a3a16 : deep(c, 0.72);
    for (let i = 0; i < n; i++) { const x = i * b, tone = [0, 0.08, 0.02, 0.1, 0.03, 0.06][(i * 5 + seed) % 6], k = wood ? blend(c, 0xb8662c, tone * 1.8) : deep(c, tone);
      g.fillStyle = grad(g, x, 0, x + b, 0, [[0, blend(k, D, 0.45)], [0.07, lift(k, 0.42)], [0.16, lift(k, 0.1)], [0.78, k], [0.92, blend(k, D, 0.2)], [1, blend(k, D, 0.45)]]); g.fillRect(x, 0, b + 1, h);
      for (let j = 0; j < 3; j++) { const X = x + b * (0.2 + 0.6 * R()), y = R() * h * 0.8, l = h * (0.18 + R() * 0.34), dark = j < 2; stroke(g, css(dark ? blend(k, D, 0.42) : lift(k, 0.4), dark ? 0.32 : 0.4), 2 + R() * 1.8, [X, y, X + (R() - 0.5) * 7, y + l / 2, X, y + l]); }
      g.fillStyle = css(D, 0.85); g.fillRect(x - 0.9, 0, 1.8, h); }
    g.fillStyle = grad(g, 0, 0, 0, h, [[0, css(D, 0.55)], [0.05, css(D, 0.18)], [0.2, css(D, 0)], [0.72, css(D, 0)], [1, css(D, 0.36)]]); g.fillRect(0, 0, w, h); });
}
// one long piece of timber: bright top edge, dark lower edge, long grain; `worn` lets honey wood show through at the edge
function timber(g, r, c, seed, { worn = 0, wood = false } = {}) {
  inRegion(g, r, (w, h) => { const R = rng(seed), D = wood ? 0x8a4319 : deep(c, 0.6);
    g.fillStyle = grad(g, 0, 0, 0, h, [[0, lift(c, 0.6)], [0.1, lift(c, 0.45)], [0.17, lift(c, 0.12)], [0.5, c], [0.8, blend(c, D, 0.18)], [0.92, blend(c, D, 0.42)], [1, blend(c, D, 0.62)]]); g.fillRect(0, 0, w, h);
    for (let j = 0; j < 6; j++) { const y = h * (0.24 + 0.58 * R()), x = R() * w * 0.85, l = w * (0.12 + R() * 0.25), dark = j % 3 < 2; stroke(g, css(dark ? blend(c, D, 0.5) : lift(c, 0.45), 0.34), 1.8 + R() * 1.6, [x, y, x + l / 2, y + (R() - 0.5) * 6, x + l, y]); }
    for (let j = 0; j < worn; j++) { const x = w * ((j + 0.25 + R() * 0.5) / worn), l = 9 + R() * 13, top = j % 2 === 0, y = top ? 0 : h; g.fillStyle = css(top ? 0xf0b469 : 0xb8702f); g.beginPath(); g.moveTo(x - l, y); g.quadraticCurveTo(x - l * 0.5, y + (top ? 5.5 : -5), x, y + (top ? 3.4 : -3)); g.quadraticCurveTo(x + l * 0.6, y + (top ? 5 : -4), x + l, y); g.fill(); } });
}
const brassBand = (g, r) => inRegion(g, r, (w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, 0xffe892], [0.16, 0xffd658], [0.3, 0xfff6cc], [0.4, 0xffde70], [0.52, 0xd98a1e], [0.66, 0xb8680f], [0.84, 0xe8a432], [1, 0xc67a18]]); g.fillRect(0, 0, w, h); });
// a bank of cloud: overlapping round puffs with a light upper edge
function cloud(g, w, base, puffs, c, light) {
  g.fillStyle = css(light); g.beginPath(); for (const [x, y, r] of puffs) { g.moveTo(x * w + r, base - y); g.arc(x * w, base - y, r, 0, TAU); } g.fill();
  g.fillStyle = css(c); g.beginPath(); for (const [x, y, r] of puffs) { g.moveTo(x * w + r, base - y + 3.2); g.arc(x * w, base - y + 3.2, r, 0, TAU); } g.fill(); g.fillRect(0, base, w, 200);
}
export const star = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.closePath(); g.fill(); };
export function skyColors(color) { const v = (c, k) => blend(c, color, k); return [v(0x3b3a94, 0.16), v(0x6450b8, 0.12), v(0xb068c0, 0.08), v(0xf08fa0, 0.05), v(0xffc285, 0.03), 0xfff3c4]; }

export const boxSheet = (color, accent, S = 2) => paint(`hub_portal:box:${color}:${accent}`, BOX.W * S, BOX.H * S, 0, (g) => {
  g.scale(S, S); g.fillStyle = css(deep(color, 0.2)); g.fillRect(0, 0, BOX.W, BOX.H); const frame = deep(color, 0.24), B = BOX;
  boards(g, B.boards, 6, bright(color), 3);
  timber(g, B.frame, frame, 11, { worn: 3 }); timber(g, B.frame2, frame, 17, { worn: 2 }); timber(g, B.trim, accent, 23); timber(g, B.trim2, accent, 29);
  inRegion(g, B.dark, (w, h) => { g.fillStyle = grad(g, 0, 0, w, 0, [[0, deep(color, 0.85)], [1, deep(color, 0.45)]]); g.fillRect(0, 0, w, h); });
  // top of the lid: boards lying across, three wide
  g.save(); g.translate(B.lidtop[0], B.lidtop[1] + B.lidtop[3]); g.rotate(-Math.PI / 2); boards(g, [0, 0, B.lidtop[3], B.lidtop[2]], 4, bright(color), 8); g.restore();
  // harlequin band for the rails
  inRegion(g, B.band, (w, h) => { timber(g, [0, 0, w, h], frame, 31); const n = 9, m = w * 0.035, d = (w - 2 * m) / n; for (let i = 0; i < n; i++) { const x = m + (i + 0.5) * d, a = d * 0.4, b = h * 0.29; g.fillStyle = css(i % 2 ? accent : 0xfff3d6); g.beginPath(); g.moveTo(x - a, h / 2); g.lineTo(x, h / 2 - b); g.lineTo(x + a, h / 2); g.lineTo(x, h / 2 + b); g.fill(); g.fillStyle = css(deep(i % 2 ? accent : 0xf6d9a0, 0.3), 0.5); g.beginPath(); g.moveTo(x - a, h / 2); g.lineTo(x + a, h / 2); g.lineTo(x, h / 2 + b); g.fill(); } });
  // paper lining of the lid: evening sky over banks of cloud, lit from the box below
  inRegion(g, B.lining, (w, h) => { const K = skyColors(color).map((c) => blend(c, 0xffffff, 0.1)); g.fillStyle = grad(g, 0, 0, 0, h, [[0, K[0]], [0.3, K[1]], [0.58, K[2]], [0.8, K[3]], [1, K[4]]]); g.fillRect(0, 0, w, h);
    g.fillStyle = css(0xfff3cf); for (const [x, y, r] of [[34, 34, 7], [78, 62, 4], [112, 26, 4.5], [176, 40, 4], [222, 66, 6.5], [212, 22, 3.6], [30, 88, 3.6]]) star(g, x, y, r);
    cloud(g, w, h - 40, [[0.0, 8, 26], [0.13, 20, 24], [0.27, 4, 20], [0.74, 2, 20], [0.87, 18, 25], [1.0, 10, 28]], blend(K[2], K[3], 0.6), blend(K[3], 0xffffff, 0.35));
    cloud(g, w, h - 14, [[0.06, 4, 20], [0.2, 12, 23], [0.36, 2, 19], [0.52, 8, 22], [0.67, 1, 19], [0.82, 12, 24], [0.97, 4, 22]], K[4], 0xfff0c0);
    for (const [x0, y0, x1, y1, a] of [[0, 0, 0, 16, 0.5], [0, 0, 12, 0, 0.4], [w, 0, w - 12, 0, 0.4]]) { g.fillStyle = grad(g, x0, y0, x1, y1, [[0, css(0x241c5c, a)], [1, css(0x241c5c, 0)]]); g.fillRect(0, 0, w, h); } });
  brassBand(g, B.brass); inRegion(g, B.brassTop, (w, h) => { g.fillStyle = grad(g, 0, 0, w, h, [[0, 0xffd860], [0.45, 0xfff3bd], [0.6, 0xffdc6c], [1, 0xeab23c]]); g.fillRect(0, 0, w, h); }); inRegion(g, B.white, (w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); });
  // half-round doormat: one cream border, soft ribs fanning out from the door
  inRegion(g, B.rug, (w, h) => { const cx = w / 2, half = (k, c) => { g.fillStyle = css(c); g.beginPath(); g.ellipse(cx, 0, cx * k, h * k, 0, 0, Math.PI); g.fill(); }, base = accent; g.fillStyle = css(deep(color, 0.35)); g.fillRect(0, 0, w, h);
    half(1, deep(color, 0.35)); half(0.93, 0xfff0cf); half(0.82, base); half(0.52, deep(accent, 0.16)); half(0.45, base);
    g.fillStyle = grad(g, 0, 0, 0, 14, [[0, css(0x3a2050, 0.4)], [1, css(0x3a2050, 0)]]); g.fillRect(0, 0, w, 14); });
  // the emblem's place, with a small white flower until the game paints the level's own
  inRegion(g, B.plate, (w, h) => { const c = deep(color, 0.52); g.fillStyle = grad(g, 0, 0, 0, h, [[0, deep(color, 0.75)], [0.16, c], [1, deep(color, 0.4)]]); g.fillRect(0, 0, w, h); const x = w / 2, y = h / 2;
    for (const [dy, col] of [[2, deep(color, 0.75)], [0, 0xfffaf0]]) { g.fillStyle = css(col); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.beginPath(); g.ellipse(x + Math.sin(a) * 12.5, y + dy - Math.cos(a) * 12.5, 8, 10.5, a, 0, TAU); g.fill(); } }
    g.fillStyle = css(accent); g.beginPath(); g.arc(x, y, 6.6, 0, TAU); g.fill(); });
}, { repeat: false });

export const toySheet = (S = 2) => paint('hub_portal:toys', TOY.W * S, TOY.H * S, 0, (g) => {
  g.scale(S, S); g.fillStyle = '#d9964e'; g.fillRect(0, 0, TOY.W, TOY.H); const T = TOY;
  boards(g, T.honey, 5, 0xf0b264, 5, { wood: true }); timber(g, T.plank, 0xeaa858, 41, { wood: true }); timber(g, T.plank2, 0xe39d4e, 47, { wood: true });
  brassBand(g, T.brass);
  inRegion(g, T.rope, (w, h) => { g.fillStyle = '#f4dfb4'; g.fillRect(0, 0, w, h); for (let i = -4; i < 7; i++) { const y = i * 15; stroke(g, 'rgba(150,88,40,0.7)', 4.5, [-4, y + 26, w / 2, y + 16, w + 4, y - 6]); stroke(g, 'rgba(255,250,226,0.75)', 4, [-4, y + 33, w / 2, y + 23, w + 4, y + 1]); } });
  inRegion(g, T.ball, (w, h) => { const c = [0xf4503f, 0xfff2d8, 0x3c8fe8, 0xfff2d8, 0xffc42e, 0xfff2d8], n = 6; for (let i = 0; i < n; i++) { g.fillStyle = css(c[i]); g.fillRect(i * w / n, 0, w / n + 1, h); g.fillStyle = 'rgba(90,30,70,0.16)'; g.fillRect(i * w / n - 0.8, 0, 1.6, h); }
    g.fillStyle = css(0xfff2d8); g.fillRect(0, 0, w, 13); g.fillStyle = grad(g, 0, 0, 0, h, [[0, 'rgba(255,255,255,0.35)'], [0.35, 'rgba(255,255,255,0)'], [0.55, 'rgba(96,24,110,0)'], [1, 'rgba(96,24,110,0.42)']]); g.fillRect(0, 0, w, h); });
  inRegion(g, T.block, (w, h) => { timber(g, [0, 0, w, h], 0xffe2ac, 53, { wood: true }); g.lineWidth = 7; g.strokeStyle = '#e8483c'; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#3c8fe8'; g.beginPath(); g.arc(w / 2, h / 2, 14, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(w / 2 - 1, h / 2 - 2, 10, 0, TAU); g.fill(); });
  inRegion(g, T.ring, (w, h) => { [0x3c8fe8, 0x45bf5a, 0xffc42e, 0xf4503f].forEach((c, i) => { const x = i * w / 4; g.fillStyle = grad(g, 0, 0, 0, h, [[0, lift(c, 0.4)], [0.2, lift(c, 0.62)], [0.34, lift(c, 0.1)], [0.6, c], [1, deep(c, 0.5)]]); g.fillRect(x, 0, w / 4 + 1, h); }); });
}, { repeat: false });

// ------------------------------------------------------------------ geometry
export function soup(tris, uv) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv ? uv.flat() : new Array(tris.length * 2).fill(0), 2)); g.computeVertexNormals(); return g; }
// Sawn block with a narrow chamfer, centred. `hide`: names of faces nobody can see ('x-', 'y-', ...).
export function block(w, h, d, b = 0.03, hide = []) {
  const H = [w / 2, h / 2, d / 2], T = [], P = (s, ax) => V3(...H.map((q, i) => s[i] * (i === ax || hide.includes('xyz'[i] + (s[i] < 0 ? '-' : '+')) ? q : q - b))), S = [-1, 1];
  const face = (l, out) => { const n = l[1].clone().sub(l[0]).cross(l[2].clone().sub(l[0])); if (n.dot(out) < 0) l.reverse(); T.push(l[0], l[1], l[2]); if (l[3]) T.push(l[0], l[2], l[3]); };
  for (let a = 0; a < 3; a++) for (const s of S) { if (hide.includes('xyz'[a] + (s < 0 ? '-' : '+'))) continue; const c = (p, q) => { const o = [0, 0, 0]; o[a] = s; o[(a + 1) % 3] = p; o[(a + 2) % 3] = q; return P(o, a); }; const n = [0, 0, 0]; n[a] = s; face([c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], V3(...n)); }
  const gone = (s) => s.some((x, i) => x && hide.includes('xyz'[i] + (x < 0 ? '-' : '+')));
  for (let a = 0; a < 3; a++) for (const p of S) for (const q of S) { const i = (a + 1) % 3, j = (a + 2) % 3, o = (k) => { const s = [0, 0, 0]; s[a] = k; s[i] = p; s[j] = q; return s; }, n = o(0); if (gone(n)) continue; face([P(o(-1), i), P(o(1), i), P(o(1), j), P(o(-1), j)], V3(...n)); }
  for (const x of S) for (const y of S) for (const z of S) { const s = [x, y, z]; if (!gone(s)) face([P(s, 0), P(s, 1), P(s, 2)], V3(x, y, z)); }
  return crisp(soup(T));
}
// The doorway curve: straight sides, then a soft basket arch. Returns [x, y] from the right foot over the top to the left foot.
export function archLine(hw, spring, top, n = 14, y0 = 0, e = 2.5) { const o = [[hw, y0]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI, c = Math.cos(a), s = Math.sin(a); o.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * hw, spring + Math.pow(Math.abs(s), 2 / e) * (top - spring)]); } o.push([-hw, y0]); return o; }
// A moulding swept along a flat curve. section: [[across, z], ...] from the inner back edge round the front to the outer edge.
export function moulding(line, section, uvAt) {
  const N = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return i === 0 ? [1, 0] : i === line.length - 1 ? [-1, 0] : [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  let s = 0; const L = line.map((p, i) => (s += i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0)), T = [], U = [], W = Math.max(...section.map((q) => q[0]));
  const at = (i, j) => V3(line[i][0] + N[i][0] * section[j][0], line[i][1] + N[i][1] * section[j][0], section[j][1]);
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < section.length - 1; j++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], v = q.map(([a, b]) => at(a, b)), u = q.map(([a, b]) => uvAt(L[a] / s, section[b][0] / W, L[a], j)); for (const k of [0, 1, 2, 0, 2, 3]) { T.push(v[k]); U.push(u[k]); } }
  return crisp(soup(T, U));
}
// A bank of round cloud cut from paper, heaped against the left (side -1) or right (1) wall and falling to its foot beside the path.
// h = height at the wall, foot = distance of the foot from the middle, R = relative size of each puff from wall to foot.
export function cloudBank(side, z, h, foot, R, rim, inner, low, X = 1.335, y0 = 0.07) {
  const N = 5, n = R.length, len = Math.hypot(X - foot, h - y0), sum = R.reduce((q, r, i) => q + (i ? R[i - 1] + r : 0), 0), f = len / sum / 0.74; let s = 0;
  const O = R.map((r, i) => { s += i ? (R[i - 1] + r) * f * 0.74 : 0; const t = s / len, sag = Math.sin(t * Math.PI) * 0.1; return [-mix(X, foot, t) - sag, mix(h, y0, t) - sag, r * f]; });
  const cut = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), q = (d * d + a[2] ** 2 - b[2] ** 2) / (2 * d), k = Math.sqrt(Math.max(0, a[2] ** 2 - q * q)); return [a[0] + dx * q / d - dy / d * k, a[1] + dy * q / d + dx / d * k]; };
  const ends = [[-X, O[0][1] + O[0][2]], ...O.slice(1).map((b, i) => cut(O[i], b)), [O[n - 1][0] + O[n - 1][2], y0]], A = [], B = [];
  O.forEach(([x, y, r], i) => { const a0 = Math.atan2(ends[i][1] - y, ends[i][0] - x); let a1 = Math.atan2(ends[i + 1][1] - y, ends[i + 1][0] - x); while (a1 > a0) a1 -= TAU; for (let j = 0; j <= N; j++) { const a = mix(a0, a1, j / N), p = (q) => V3(Math.max(-X, x + Math.cos(a) * q), Math.max(y0, y + Math.sin(a) * q), z); A.push(p(r)); B.push(p(r - 0.034)); } });
  const T = [], C = [], add = (l, c) => { if (side > 0) { l = l.map((q) => V3(-q.x, q.y, q.z)); l = [l[0], l[2], l[1]]; c = [c[0], c[2], c[1]]; } T.push(...l); C.push(...c); }, base = V3(-X, y0, z);
  for (let i = 0; i < A.length - 1; i++) { add([A[i], B[i], B[i + 1]], [rim, rim, rim]); if (A[i].distanceTo(A[i + 1]) > 1e-4) add([A[i], B[i + 1], A[i + 1]], [rim, rim, rim]); add([base, B[i + 1], B[i]], [low, inner, inner]); }
  const g = soup(T), c = new Float32Array(C.length * 3), q = new THREE.Color(); C.forEach((x, i) => { q.set(x); c.set([q.r, q.g, q.b], i * 3); }); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
