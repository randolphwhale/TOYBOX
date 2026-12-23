// Everything only the Toy Box Portal needs: chamfered boards, the arch, and its two painted sheets.
import { THREE, V3, TAU, paint, css, rng, mix, tint } from '../worldkit.js';
import { crisp, blend } from './_gates_craft.js';

// ------------------------------------------------------------------ paint colours, all worked out from the box colour and the accent
const hsl = (c) => new THREE.Color(c).getHSL({});
// shade slides toward teal, violet or wine depending on the paint, light goes warm; never grey
export const deep = (c, k) => { const h = hsl(c).h; return blend(c, h < 0.13 || h > 0.9 ? 0x7d1238 : h < 0.21 ? 0x9c4210 : h < 0.45 ? 0x045a4a : 0x2a2288, k); };
// boards are a step brighter than the posts; warm paints turn to salmon when lightened, so they only grow richer
const bright = (c) => { const q = hsl(c); return q.h < 0.2 || q.h > 0.92 ? tint(c, 0.015, 0.2, 0.004) : tint(c, 0.05, 0.1); };
export const lift = (c, k) => blend(c, 0xfff6c8, k);

// ------------------------------------------------------------------ two sheets, both 512 px: BOX is painted once per box colour, TOY once for all boxes
export const BOX = { W: 512, H: 512, boards: [0, 0, 300, 300], lidtop: [302, 0, 210, 110], rug: [302, 112, 210, 108], plate: [302, 222, 130, 60], brass: [434, 222, 76, 44], brassTop: [434, 268, 76, 28], frame: [0, 304, 512, 48], frame2: [0, 354, 512, 48], trim: [0, 404, 512, 50], trim2: [0, 456, 512, 54] };
export const TOY = { W: 512, H: 512, sky: [0, 0, 200, 200], lining: [202, 0, 308, 200], floor: [0, 202, 200, 100], honey: [202, 202, 308, 100], cloud: [0, 304, 200, 126], ball: [202, 304, 180, 126], ring: [384, 304, 126, 72], white: [384, 380, 40, 40], plank: [0, 432, 256, 38], plank2: [0, 472, 256, 38], rope: [260, 434, 60, 60] };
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
// one long piece of timber: bright top edge, dark lower edge, long grain
function timber(g, r, c, seed, { wood = false } = {}) {
  inRegion(g, r, (w, h) => { const R = rng(seed), D = wood ? 0x8a4319 : deep(c, 0.6);
    g.fillStyle = grad(g, 0, 0, 0, h, [[0, lift(c, 0.46)], [0.09, lift(c, 0.36)], [0.17, lift(c, 0.1)], [0.5, c], [0.8, blend(c, D, 0.18)], [0.92, blend(c, D, 0.42)], [1, blend(c, D, 0.62)]]); g.fillRect(0, 0, w, h);
    for (let j = 0; j < w / 45; j++) { const y = h * (0.24 + 0.58 * R()), x = R() * w * 0.85, l = 32 + R() * 64, dark = j % 3 < 2; stroke(g, css(dark ? blend(c, D, 0.5) : lift(c, 0.45), 0.34), 1.8 + R() * 1.6, [x, y, x + l / 2, y + (R() - 0.5) * 6, x + l, y]); }
  });
}
const brassBand = (g, r) => inRegion(g, r, (w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, 0xffe892], [0.16, 0xffd658], [0.3, 0xfff6cc], [0.4, 0xffde70], [0.52, 0xd98a1e], [0.66, 0xb8680f], [0.84, 0xe8a432], [1, 0xc67a18]]); g.fillRect(0, 0, w, h); });
// a bank of cloud: overlapping round puffs with a light upper edge
function cloud(g, w, base, puffs, c, light) {
  g.fillStyle = css(light); g.beginPath(); for (const [x, y, r] of puffs) { g.moveTo(x * w + r, base - y); g.arc(x * w, base - y, r, 0, TAU); } g.fill();
  g.fillStyle = css(c); g.beginPath(); for (const [x, y, r] of puffs) { g.moveTo(x * w + r, base - y + 3); g.arc(x * w, base - y + 3, r, 0, TAU); } g.fill(); g.fillRect(0, base, w, 200);
}
export const star = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.closePath(); g.fill(); };
export const SKY = [0x4a45a6, 0x7558c4, 0xc070c4, 0xf793a2, 0xffc488, 0xfff3c4]; // evening, from the top down to the sun

export const boxSheet = (color, accent) => paint(`hub_portal:box:${color}:${accent}`, BOX.W, BOX.H, 0, (g) => {
  g.fillStyle = css(deep(color, 0.2)); g.fillRect(0, 0, BOX.W, BOX.H); const warm = hsl(color).h < 0.1 || hsl(color).h > 0.93, frame = deep(color, warm ? 0.16 : 0.24), B = BOX;
  boards(g, B.boards, 6, bright(color), 3);
  timber(g, B.frame, frame, 11); timber(g, B.frame2, frame, 17); timber(g, B.trim, accent, 23); timber(g, B.trim2, accent, 29);
  // top of the lid: boards lying across
  g.save(); g.translate(B.lidtop[0], B.lidtop[1] + B.lidtop[3]); g.rotate(-Math.PI / 2); boards(g, [0, 0, B.lidtop[3], B.lidtop[2]], 4, bright(color), 8); g.restore();
  brassBand(g, B.brass); inRegion(g, B.brassTop, (w, h) => { g.fillStyle = grad(g, 0, 0, w, h, [[0, 0xffd860], [0.45, 0xfff3bd], [0.6, 0xffdc6c], [1, 0xf0ae3a]]); g.fillRect(0, 0, w, h); });
  // half-round doormat: accent cloth with one cream border
  inRegion(g, B.rug, (w, h) => { const cx = w / 2, half = (k, c) => { g.fillStyle = css(c); g.beginPath(); g.ellipse(cx, 0, cx * k, h * k, 0, 0, Math.PI); g.fill(); }; g.fillStyle = css(deep(color, 0.35)); g.fillRect(0, 0, w, h);
    half(1, deep(color, 0.35)); half(0.92, 0xfff0cf); half(0.8, hsl(accent).l > 0.7 ? blend(accent, 0xffb42a, 0.7) : accent); });
  // the emblem's place, with a small white flower until the game paints the level's own
  inRegion(g, B.plate, (w, h) => { const c = deep(color, 0.52); g.fillStyle = grad(g, 0, 0, 0, h, [[0, deep(color, 0.75)], [0.16, c], [1, deep(color, 0.4)]]); g.fillRect(0, 0, w, h); const x = w / 2, y = h / 2;
    for (const [dy, col] of [[2, deep(color, 0.75)], [0, 0xfffaf0]]) { g.fillStyle = css(col); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.beginPath(); g.ellipse(x + Math.sin(a) * 11, y + dy - Math.cos(a) * 11, 7.2, 9.4, a, 0, TAU); g.fill(); } }
    g.fillStyle = css(0xffc93c); g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); });
}, { repeat: false });

// the cloud: size of its picture in metres, and its lobes [x, y, r] from the path (left) to the wall
const CLOUD = [2, 1.5], LOBES = [[-0.7, 0.24, 0.27], [-0.36, 0.6, 0.35], [0.2, 0.95, 0.5], [0.62, 0.45, 0.36]];
export const SUN_V = 0.62; // height of the sun in the sky picture, from its top
export const toySheet = () => paint('hub_portal:toys', TOY.W, TOY.H, 0, (g) => {
  g.fillStyle = '#d9964e'; g.fillRect(0, 0, TOY.W, TOY.H); const T = TOY, K = SKY;
  // back wall of the little world: evening sky and a low round sun
  inRegion(g, T.sky, (w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, K[0]], [0.22, K[1]], [0.42, K[2]], [0.6, K[3]], [0.8, 0xffb070], [1, 0xffc87c]]); g.fillRect(0, 0, w, h); const x = w / 2, y = h * SUN_V, q = g.createRadialGradient(x, y, 0, x, y, w * 0.4);
    for (const [t, a] of [[0, 1], [0.42, 0.85], [0.7, 0.3], [1, 0]]) q.addColorStop(t, css(0xffdf80, a)); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = css(0xfffbe4); g.beginPath(); g.arc(x, y, w * 0.15, 0, TAU); g.fill(); });
  // its floor: far end at the top, with the sun's light lying on it as a path
  inRegion(g, T.floor, (w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, 0xffc87c], [0.3, K[3]], [0.65, K[2]], [1, K[1]]]); g.fillRect(0, 0, w, h); g.filter = 'blur(5px)'; g.fillStyle = grad(g, 0, 0, 0, h, [[0, css(0xfffbe0, 1)], [0.6, css(0xfff0c0, 0.75)], [1, css(0xffe6b0, 0.35)]]); g.beginPath(); g.moveTo(w * 0.4, -8); g.lineTo(w * 0.6, -8); g.lineTo(w * 0.74, h + 8); g.lineTo(w * 0.26, h + 8); g.fill(); g.filter = 'none'; });
  // one cloud: each lobe has a light edge toward the sun and turns pink, then violet toward the foot
  inRegion(g, T.cloud, (w, h) => { const S = w / CLOUD[0], body = grad(g, 0, 0, 0, h, [[0, 0xfffaf0], [0.3, 0xffeadb], [0.6, 0xffcdc6], [0.86, 0xeeaad0], [1, 0xb487da]]), lobe = ([x, y, r], dx, dy, k) => { g.beginPath(); g.arc((x + 1) * S + dx, h - y * S + dy, r * S * k, 0, TAU); g.fill(); };
    g.fillStyle = body; g.fillRect(0, 0, w, h);
    for (const i of [3, 2, 1, 0]) { const L = LOBES[i]; g.save(); g.shadowColor = css(0x8a4ab0, 0.55); g.shadowBlur = 12; g.fillStyle = css(0xffffff); lobe(L, 0, 0, 1.03); g.restore(); g.save(); g.beginPath(); g.arc((L[0] + 1) * S, h - L[1] * S, L[2] * S * 1.03, 0, TAU); g.clip(); g.filter = 'blur(1.2px)'; g.fillStyle = body; lobe(L, 3, 5, 1.03); g.restore(); }
    g.fillStyle = grad(g, 0, h * 0.8, 0, h, [[0, css(0x7a5cc8, 0)], [1, css(0x7a5cc8, 0.6)]]); g.fillRect(0, 0, w, h); });
  // paper lining of the lid: evening sky over one bank of cloud, warm from the light in the box
  inRegion(g, T.lining, (w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, K[0]], [0.32, K[1]], [0.6, K[2]], [0.82, K[3]], [1, K[4]]]); g.fillRect(0, 0, w, h);
    g.fillStyle = css(0xfff3cf); for (const [x, y, r] of [[42, 38, 9], [100, 72, 5], [150, 30, 6], [214, 58, 5], [268, 34, 9], [262, 88, 4.5], [40, 100, 4.5]]) star(g, x, y, r);
    cloud(g, w, h - 26, [[0.0, 14, 34], [0.15, 22, 28], [0.3, 2, 24], [0.5, -6, 26], [0.7, 2, 24], [0.85, 20, 30], [1.0, 14, 34]], 0xffb9a0, 0xffe9c8);
    g.fillStyle = grad(g, 0, h * 0.6, 0, h, [[0, css(0xffe08a, 0)], [1, css(0xffe08a, 0.75)]]); g.fillRect(0, 0, w, h);
    for (const [x0, y0, x1, y1, a] of [[0, 0, 0, 16, 0.5], [0, 0, 12, 0, 0.35], [w, 0, w - 12, 0, 0.35]]) { g.fillStyle = grad(g, x0, y0, x1, y1, [[0, css(0x241c5c, a)], [1, css(0x241c5c, 0)]]); g.fillRect(0, 0, w, h); } });
  boards(g, T.honey, 5, 0xf0b264, 5, { wood: true }); timber(g, T.plank, 0xeaa858, 41, { wood: true }); timber(g, T.plank2, 0xe39d4e, 47, { wood: true });
  inRegion(g, T.white, (w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); });
  // rope: straight twists that drop two turns over the width, so they close round the tube
  inRegion(g, T.rope, (w, h) => { g.fillStyle = '#f6e2b8'; g.fillRect(0, 0, w, h); for (let i = -3; i < 8; i++) { const y = i * 15; stroke(g, 'rgba(188,112,52,0.75)', 4, [-3, y + 33.2, w + 3, y - 1.6]); stroke(g, 'rgba(255,250,228,0.8)', 3.5, [-3, y + 40, w + 3, y + 5.2]); } });
  // toys: light from above, warm glow of the box from below
  inRegion(g, T.ball, (w, h) => { const c = [0xf4483a, 0xfff2d8, 0x3c8fe8, 0xfff2d8, 0xffb52a, 0xfff2d8], n = 6; for (let i = 0; i < n; i++) { g.fillStyle = css(c[i]); g.fillRect(i * w / n, 0, w / n + 1, h); g.fillStyle = 'rgba(120,40,60,0.2)'; g.fillRect(i * w / n - 0.8, 0, 1.6, h); }
    g.fillStyle = css(0xf4483a); g.fillRect(0, 0, w, 13); g.fillStyle = grad(g, 0, 0, 0, h, [[0, 'rgba(255,255,255,0.3)'], [0.3, 'rgba(255,255,255,0)'], [0.45, 'rgba(200,60,90,0)'], [0.75, 'rgba(200,60,90,0.32)'], [1, 'rgba(200,60,90,0.4)']]); g.fillRect(0, 0, w, h); });
  inRegion(g, T.ring, (w, h) => { [0x3c8fe8, 0x45bf5a, 0xffb92c, 0xf4483a].forEach((c, i) => { const x = i * w / 4; g.fillStyle = grad(g, 0, 0, 0, h, [[0, lift(c, 0.3)], [0.18, lift(c, 0.7)], [0.32, lift(c, 0.12)], [0.62, c], [1, deep(c, 0.4)]]); g.fillRect(x, 0, w / 4 + 1, h); }); });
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
// The doorway curve: straight sides running into half an ellipse, so there is no corner at the shoulder. Right foot, over the top, left foot.
export function archLine(hw, spring, top, n = 16, y0 = 0) { const o = [[hw, y0]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; o.push([Math.cos(a) * hw, spring + Math.sin(a) * (top - spring)]); } o.push([-hw, y0]); return o; }
// A moulding swept along a flat curve. section: [[across, z], ...] from the inner back edge round the front to the outer edge.
export function moulding(line, section, uvAt) {
  const N = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return i === 0 ? [1, 0] : i === line.length - 1 ? [-1, 0] : [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  let s = 0; const L = line.map((p, i) => (s += i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0)), T = [], U = [], W = Math.max(...section.map((q) => q[0]));
  const at = (i, j) => V3(line[i][0] + N[i][0] * section[j][0], line[i][1] + N[i][1] * section[j][0], section[j][1]);
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < section.length - 1; j++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], v = q.map(([a, b]) => at(a, b)), u = q.map(([a, b]) => uvAt(L[a] / s, section[b][0] / W, L[a], j)); for (const k of [0, 1, 2, 0, 2, 3]) { T.push(v[k]); U.push(u[k]); } }
  return crisp(soup(T, U));
}
// A painted cloud standing on the floor, cut out along its round lobes. side 1 right, -1 left; its high end leans on the wall and its low end points down
// the path; `turn` swings it round to face the three-quarter camera on the far side. k = size, X = wall.
export function cloudCut(side, x, z, k, turn, X, y0, tone) {
  const O = [0, 0.02], A = [], ray = (a) => { const c = Math.cos(a), s = Math.sin(a); return Math.max(0.05, ...LOBES.map(([p, q, r]) => { const u = p - O[0], v = q - O[1], b = u * c + v * s, d = b * b - u * u - v * v + r * r; return d < 0 ? 0 : b + Math.sqrt(d); })); };
  LOBES.forEach((a, i) => { const b = LOBES[i + 1]; if (!b) return; const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), q = (d * d + a[2] ** 2 - b[2] ** 2) / (2 * d), h = Math.sqrt(a[2] ** 2 - q * q); A.push(Math.atan2(a[1] + (dy * q + dx * h) / d - O[1], a[0] + (dx * q - dy * h) / d - O[0])); }); // the notch between two lobes
  const cuts = [Math.PI, ...A, 0], T = [], U = [], c = Math.cos(turn), s = Math.sin(turn), end = (X - x) / (k * c), P = (u, v) => { u = Math.min(u, end); return [V3(side * (x + u * k * c), y0 + v * k, z + u * k * s), spot(TOY, 'cloud', u / CLOUD[0] + 0.5, 1 - v / CLOUD[1])]; };
  const pts = cuts.slice(0, -1).flatMap((a, i) => Array.from({ length: 8 + (i === cuts.length - 2 ? 1 : 0) }, (_, j) => { const t = mix(a, cuts[i + 1], j / 8), r = ray(t); return [O[0] + Math.cos(t) * r, Math.max(0, O[1] + Math.sin(t) * r)]; }));
  for (let i = 0; i < pts.length - 1; i++) for (const q of side > 0 ? [O, pts[i + 1], pts[i]] : [O, pts[i], pts[i + 1]]) { const [p, u] = P(...q); T.push(p); U.push(u); }
  const g = soup(T, U), t = new THREE.Color(tone); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(T.flatMap(() => [t.r, t.g, t.b])), 3)); return g;
}
// A flat bar bent along a circle round the x axis (the lid's stay): from angle a0 down to a1, radius r, thickness tx, width w.
export function arcBar(r, a0, a1, tx, w, n = 6) {
  const T = [], U = [], P = (i, sx, k) => { const a = mix(a0, a1, i / n), q = r + k * w / 2; return V3(sx * tx / 2, -Math.sin(a) * q, Math.cos(a) * q); };
  for (let i = 0; i < n; i++) for (const [a, b] of [[[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]], [[-1, -1], [1, -1]]]) { const q = [P(i, ...a), P(i, ...b), P(i + 1, ...b), P(i + 1, ...a)], u = [a, b, b, a].map((e) => spot(BOX, 'brass', 0.5, 0.3 - 0.26 * e[1])); for (const k of [0, 2, 1, 0, 3, 2]) { T.push(q[k]); U.push(u[k]); } }
  return crisp(soup(T, U), 0.6);
}
