// Shared toy cards: fat rounded cards printed from one 256 px picture (five characters and the violet heart back the card game
// uses everywhere), plus the two mascots, Star Sprite and Blob. All plain painted parts use the same material as the cards:
// their UVs sit on a white strip of the picture and the colour comes from the vertices, so a whole piece stays a few draws.
import { M, THREE, V3, TAU, paint, rng, picture, extrude, starPts, heartPts, rectPts, warp, loft, ball, tube, lathe, tint } from '../worldkit.js';

export const VIOLET = 0xa866ff, MINT = 0x58f0ac, ROSE = 0xf2407c, HONEY = 0xf0b060, IVORY = 0xfff3d8, BRASS = 0xffc53a, INK = 0x2e2550;
const CW = 85, CH = 124; export const FACE = { back: 0, star: 1, blob: 2, leaf: 3, cloud: 4, shell: 5 };

function art(g) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  const H = (n) => '#' + n.toString(16).padStart(6, '0'), path = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, dot = (x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
  const fat = (fill, edge, w = 5) => { g.lineJoin = 'round'; g.lineWidth = w * 2; g.strokeStyle = edge; g.stroke(); g.lineWidth = w; g.strokeStyle = fill; g.stroke(); g.fillStyle = fill; g.fill(); };
  const eyes = (x, y, d = 8) => { for (const s of [-1, 1]) { dot(x + s * d, y, 3.4, 5, '#2e2550'); dot(x + s * d - 1, y - 2, 1.3, 1.6, '#fff'); dot(x + s * (d + 7), y + 6, 3.6, 2.2, 'rgba(255,110,140,.75)'); } g.strokeStyle = '#2e2550'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + 3, 4.2, 0.4, Math.PI - 0.4); g.stroke(); };
  const cell = (i, fn) => { g.save(); g.translate((i % 3) * CW, Math.floor(i / 3) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip(); fn(); g.restore(); };
  // front: coloured frame, sunburst picture window, plain ribbon with gems
  const front = (i, frame, a, b, gems, fn) => cell(i, () => {
    rr(6, 6, 73, 112, 9); g.fillStyle = frame; g.fill(); rr(11, 11, 63, 82, 6); g.fillStyle = a; g.fill(); g.save(); g.clip();
    g.fillStyle = b; for (let k = 0; k < 10; k++) { const t = k / 10 * TAU; path([[42, 54], [42 + Math.cos(t) * 90, 54 + Math.sin(t) * 90], [42 + Math.cos(t + 0.31) * 90, 54 + Math.sin(t + 0.31) * 90]]); g.fill(); }
    g.restore(); fn(); rr(13, 98, 59, 14, 7); g.fillStyle = '#fff6df'; g.fill(); for (let k = 0; k < gems; k++) dot(42.5 + (k - (gems - 1) / 2) * 13, 105, 4.2, 4.2, frame); });
  cell(0, () => { rr(7, 7, 71, 110, 9); g.fillStyle = H(0x8a4df0); g.fill(); g.save(); g.clip(); g.strokeStyle = H(0xb584ff); g.lineWidth = 8.5; for (let k = -8; k < 14; k++) { g.beginPath(); g.moveTo(k * 24 - 20, 130); g.lineTo(k * 24 + 120, -10); g.stroke(); } g.restore();
    dot(42.5, 62, 25, 25, H(0x7434dc)); path(heartPts(38).map((p) => [42.5 + p[0], 62 - p[1]])); g.fillStyle = '#fff'; g.fill(); });
  front(1, '#ff9d2e', '#ffe27a', '#fff0ac', 3, () => { path(starPts(31, 17).map((p) => [42.5 + p[0], 55 - p[1]])); fat(H(VIOLET), '#5b2bb0'); eyes(42.5, 54); });
  front(2, '#f0427e', '#ffb3cd', '#ffcfe0', 2, () => { g.beginPath(); g.moveTo(42, 28); g.bezierCurveTo(56, 28, 70, 60, 68, 74); g.bezierCurveTo(66, 86, 19, 86, 17, 74); g.bezierCurveTo(15, 60, 28, 28, 42, 28); fat(H(0x5fe0a8), '#1d9a70', 4); dot(32, 44, 5, 7, 'rgba(255,255,255,.7)'); eyes(42.5, 62, 9); });
  front(3, '#2fb35a', '#d8f59a', '#e9fbbd', 1, () => { g.save(); g.translate(42, 54); g.rotate(0.5); g.beginPath(); g.moveTo(0, -36); g.bezierCurveTo(30, -18, 26, 20, 0, 28); g.bezierCurveTo(-26, 20, -30, -18, 0, -36); fat(H(0x4cc948), '#1d8038', 4); g.strokeStyle = '#d6f7a0'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 36); for (const y of [-6, 8]) { g.moveTo(-12, y - 8); g.lineTo(0, y + 3); g.lineTo(12, y - 8); } g.stroke(); g.restore(); });
  front(4, '#2f86ea', '#8ed6ff', '#b2e5ff', 2, () => { g.beginPath(); for (const [x, y, r] of [[26, 62, 12], [40, 48, 16], [56, 58, 14], [42, 66, 13]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } fat('#ffffff', '#3b78c8', 4); eyes(42, 59, 8); });
  front(5, '#17b0a4', '#fff0c4', '#fff8e2', 1, () => { g.beginPath(); g.moveTo(42, 82); for (let k = 0; k <= 5; k++) { const t = Math.PI + 0.12 + k / 5 * (Math.PI - 0.24); g.lineTo(42 + Math.cos(t) * 28, 60 + Math.sin(t) * 28); } g.closePath(); fat(H(0xff7a66), '#c23a48', 6); g.strokeStyle = '#ffd3bd'; g.lineWidth = 3.4; g.lineCap = 'round'; for (const x of [-15, 0, 15]) { g.beginPath(); g.moveTo(42 + x * 0.25, 75); g.lineTo(42 + x, 40 + Math.abs(x) * 0.35); g.stroke(); } });
}
// calm honey wood: a few wide soft bands, so small furniture never looks striped. Grain along V, 1 x 2 m
export const softWood = () => M(0xf4b868, { tex: paint('cardwood', 128, 256, [0.8, 1.6], (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); const R = rng(14); g.lineCap = 'round';
  for (let i = 0; i < 13; i++) { const x = R() * w, a = R() * 6.28, dark = i % 3; g.strokeStyle = dark ? `rgba(206,128,62,${0.13 + R() * 0.12})` : 'rgba(255,255,255,.55)'; g.lineWidth = 3 + R() * 8; for (const q of [-w, 0, w]) { g.beginPath(); for (let y = 0; y <= h; y += 8) { const X = x + q + Math.sin(y / h * TAU + a) * 5 + Math.sin(y / h * TAU * 2 + a) * 2; y ? g.lineTo(X, y) : g.moveTo(X, y); } g.stroke(); } } }) });
// one material for cards and for every plain painted part
export const cardMat = () => M(0xffffff, { tex: picture('toycards', 256, 256, art), kind: 'gloss' });
// plain painted part: UVs on the white strip
export const plain = (g) => { g = g.index ? g.toNonIndexed() : g; const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, 0.012); return g; };
// Fat card, centred, face to +Z and the heart back to -Z. The printed white border runs round the edge.
export function card(kind, w = 0.25, h = 0.35, t = 0.03, { steps = 2, bseg = 1 } = {}) {
  const g = extrude(rectPts(w, h), t, { round: w * 0.13, bevel: Math.min(0.01, t * 0.4), steps, bseg }), p = g.attributes.position, u = g.attributes.uv, c = [FACE[kind], FACE.back];
  for (let i = 0; i < p.count; i += 3) { const back = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) < 0 ? 1 : 0, k = c[back];
    for (let j = i; j < i + 3; j++) { const x = (p.getX(j) / w * (back ? -1 : 1) + 0.5) * (CW - 4) + 2, y = (0.5 - p.getY(j) / h) * (CH - 4) + 2; u.setXY(j, ((k % 3) * CW + x) / 256, 1 - (Math.floor(k / 3) * CH + y) / 256); } }
  return g;
}
// flat outline ring for a painted card slot, lying on the floor
export function slot(w, h, line = 0.022) {
  const S = (W, H, r) => { const s = new THREE.Shape(); s.moveTo(-W / 2 + r, -H / 2); s.lineTo(W / 2 - r, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r); s.lineTo(W / 2, H / 2 - r); s.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2); s.lineTo(-W / 2 + r, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r); s.lineTo(-W / 2, -H / 2 + r); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2); return s; };
  const s = S(w, h, 0.045); s.holes.push(S(w - line * 2, h - line * 2, 0.028)); return new THREE.ShapeGeometry(s, 2).rotateX(-Math.PI / 2);
}
export const flat = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), 3).rotateX(-Math.PI / 2);
// Coin, centred, face to +Y
export function coin(add, o, r = 0.085) { add(lathe([[0, -0.018], [r, -0.018], [r, 0.018], [r * 0.8, 0.018], [r * 0.76, 0.01], [0, 0.01]], { seg: 14, fillet: 0 }), BRASS, o); for (const s of [0, Math.PI]) add(extrude(starPts(r * 0.6, r * 0.33), 0.02, { bevel: 0.006, round: 0, bseg: 1 }).rotateX(-Math.PI / 2).translate(0, 0.012, 0).rotateX(s), 0xfff0a0, o); }

const eye = (add, x, y, z, k, brow, tone) => { for (const s of [-1, 1]) { add(ball(0.05 * k, 9, 6, 1, 1.3, 0.5), INK, { p: [x + s * 0.085 * k, y, z] }); add(ball(0.017 * k, 5, 3), 0xffffff, { p: [x + s * 0.085 * k - 0.014 * k, y + 0.025 * k, z + 0.022 * k] }); if (brow) add(tube([[s * 0.035 * k, y + 0.075 * k, z + 0.008], [s * 0.085 * k, y + 0.1 * k, z + 0.012], [s * 0.145 * k, y + 0.125 * k, z]], 0.017 * k, 0.017 * k, { seg: 5, rings: 3 }), tone); add(ball(0.035 * k, 7, 4, 1.2, 0.7, 0.35), 0xff7fa6, { p: [x + s * 0.155 * k, y - 0.07 * k, z - 0.012 * k] }); } };
const grin = (add, y, z, k, w = 0.055) => add(tube([[-w * k, y + 0.02 * k, z], [0, y - 0.012 * k, z + 0.012 * k], [w * k, y + 0.028 * k, z]], 0.012 * k, 0.012 * k, { seg: 5, rings: 5 }), INK);
// Star Sprite: a puffy star that stands on its two lower points. R = radius; stands on y = 0, looks to +Z. add(geo, tone, o)
export function starSprite(add, R = 0.32, { brow = true } = {}) {
  const cy = R * 0.8, D = R * 0.62, k = R / 0.32, g = warp(extrude(starPts(R * 1.03, R * 0.6), D, { bevel: D * 0.44, round: R * 0.2, steps: 2, bseg: 2 }), (v) => { const q = Math.max(0, 1 - Math.hypot(v.x, v.y) / R); v.z *= 0.72 + q * 0.7; }, 0.1);
  add(g, VIOLET, { p: [0, cy, 0] }); const z = D * 0.53; eye(add, 0, cy + 0.045 * k, z, k * 0.95, brow, tint(VIOLET, -0.25)); grin(add, cy - 0.055 * k, z + 0.012, k);
  return cy + R; // top point
}
// Blob: a gumdrop with a leaf on top
export function blob(add, h = 0.56, { brow = true, r = h * 0.46, sprout = true } = {}) {
  const k = h / 0.56; add(loft([[0, r * 0.78, r * 0.72], [h * 0.09, r, r * 0.94], [h * 0.34, r * 0.97, r * 0.9], [h * 0.66, r * 0.72, r * 0.68], [h * 0.9, r * 0.42, r * 0.4], [h, r * 0.12, r * 0.12]], { seg: 16, rings: 9, capA: false }), MINT);
  const z = r * 0.83; eye(add, 0, h * 0.5, z, k, brow, tint(MINT, -0.34)); grin(add, h * 0.36, z + 0.03 * k, k);
  if (sprout) for (const s of [-1, 1]) add(warp(ball(0.08 * k, 8, 6, 1, 0.3, 0.55), (v) => { v.y += Math.abs(v.x) * 0.3; }), 0x4cc948, { p: [s * 0.07 * k, h + 0.02 * k, 0], r: [0, 0, s * 0.35] });
}
export { V3 };
