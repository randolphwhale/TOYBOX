// Card Pack: a fat foil booster, sealed top and bottom with a zigzag crimp, with three toy cards fanned out behind it. `open` tears
// the top off and the cards rise out. Every one of the 24 pack lines in the game has its own colours and its own emblem.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

// ---------- the pack lines: [name, main colour, deep colour, band colour, emblem]
export const LINES = {
  basics: ['Shelf Basics', '#ff9a1c', '#d9480f', '#1fae9f', 'top'], any: ['Toybox Booster', '#8a55f2', '#4b22a8', '#ffc62e', 'box'],
  critter: ['Critter', '#35b558', '#0f6f45', '#ff8f2a', 'critter'], workshop: ['Workshop', '#ff7f2e', '#b8400f', '#2b4fb0', 'mallet'],
  postcard: ['Postcard', '#38aef2', '#1560b4', '#ff6a4d', 'postcard'], lucky: ['Lucky Dip', '#ff5fa8', '#c01f6c', '#ffd23f', 'clover'],
  boss: ['Boss', '#df3048', '#7d1030', '#ffb21f', 'boss'], deluxe: ['Deluxe', '#ffcb2e', '#d98a0a', '#7a3fd0', 'gem'],
  meadow: ['Wobble Meadows', '#4fc03a', '#157a3c', '#ffd23f', 'flower'], star: ['Starhopper', '#2c3f8f', '#141c4c', '#ff8a1f', 'rocket'],
  realm: ['Emberhold', '#7a48b8', '#43207a', '#ff7a2a', 'tower'], tide: ['Brinebeard Bay', '#1fb0b2', '#0c6b80', '#ff7f6e', 'anchor'],
  gulch: ['Brasswater Gulch', '#c9532f', '#7e2a18', '#e5b04a', 'gear'], gloom: ['Gloomwick', '#5b3a96', '#2c1758', '#ff8c1a', 'moon'],
  fern: ['Thunderfern', '#2f9a4a', '#14603a', '#e0712e', 'leaf'], volt: ['Voltage City', '#f5309e', '#8c126e', '#2fdcec', 'bolt'],
  champ: ["Champions'", '#e8483a', '#a01c28', '#ffc61a', 'cup'], crumb: ['Crumb Kingdom', '#f6c945', '#d08a1c', '#e0384f', 'cake'],
  frost: ['Frostfiddle', '#79c6f2', '#2f7cc4', '#35c98a', 'flake'], fold: ['Paperfold', '#d6ab6c', '#9a6a34', '#2b6cff', 'plane'],
  dune: ['Sunscript', '#e8b448', '#b06f1c', '#2a9db0', 'sun'], stomp: ['Big Stomp', '#7f50dc', '#42208e', '#ffd23f', 'robot'],
  carni: ['Cogwork Carnival', '#d42c42', '#861228', '#ffd23a', 'tent'], cloud: ['Cloudcastle', '#5aa8e8', '#2360ae', '#e2402f', 'cloud'],
};
const INK = '#2a1c3c', CREAM = '#fff6e2', GOLD = '#ffc929';
const lite = (c, k) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString(), dark = (c, k) => '#' + new THREE.Color(c).lerp(new THREE.Color('#1a0c30'), k).getHexString();

// ---------- emblems, drawn in -1..1 with y up. A list of [path, fill]; badge() gives them all the same ink line, cream sticker rim and shading
const P = (...pts) => (g) => K.poly(g, pts, null);
const O = (x, y, rx, ry = rx, rot = 0) => (g) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
const R = (x, y, w, h, r = 0.08) => (g) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const S = (n, r0, r1, off = Math.PI / 2, x = 0, y = 0) => (g) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = off + i * Math.PI / n, r = i % 2 ? r1 : r0; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
const spin = (n, r, rx, ry, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + i / n * TAU; return O(Math.cos(a) * r, Math.sin(a) * r, rx, ry, a); });
const eyes = (x, y, s = 1) => [[O(-x, y, 0.09 * s, 0.13 * s), INK, 1], [O(x, y, 0.09 * s, 0.13 * s), INK, 1]];
const EMBLEMS = {
  top: [[R(-0.09, 0.42, 0.18, 0.42, 0.09), GOLD], [P([-0.13, -0.5], [0.13, -0.5], [0, -0.88]), GOLD], [P([-0.78, 0.2], [-0.72, 0.5, -0.24, 0.5], [0.24, 0.5], [0.72, 0.5, 0.78, 0.2], [0.72, -0.2, 0.2, -0.56], [0, -0.66, -0.2, -0.56], [-0.72, -0.2, -0.78, 0.2]), '#e8363f'], [P([-0.78, 0.22], [0, 0.0, 0.78, 0.22], [0.74, 0.02, 0.62, -0.14], [0, -0.36, -0.62, -0.14], [-0.74, 0.02, -0.78, 0.22]), '#fff1cf']],
  box: [[S(5, 0.52, 0.25, Math.PI / 2, 0, 0.42), GOLD], [P([-0.72, 0.02], [-0.95, 0.34], [-0.5, 0.36], [-0.3, 0.06]), '#ff8a3d'], [P([0.72, 0.02], [0.95, 0.34], [0.5, 0.36], [0.3, 0.06]), '#ff8a3d'], [R(-0.72, -0.78, 1.44, 0.84, 0.12), '#1fae9f'], [R(-0.72, -0.5, 1.44, 0.24, 0), '#fff1cf']],
  critter: [[P([-0.16, 0.5], [-0.34, 0.86, -0.06, 0.92], [0.02, 0.8], [0.2, 1.0, 0.34, 0.76], [0.3, 0.6, 0.14, 0.5]), '#ff8f2a'], [P([-0.84, 0.0], [-0.72, 0.64, 0, 0.62], [0.72, 0.64, 0.84, 0.0], [0.86, -0.72, 0, -0.74], [-0.86, -0.72, -0.84, 0.0]), '#ffd433'], ...eyes(0.36, 0.1, 1.3), [P([-0.24, -0.06], [0, 0.12, 0.24, -0.06], [0.1, -0.34, 0, -0.36], [-0.1, -0.34, -0.24, -0.06]), '#ff7a1f', 1], [O(-0.56, -0.16, 0.13, 0.08), '#ff9a6a', 1], [O(0.56, -0.16, 0.13, 0.08), '#ff9a6a', 1]],
  mallet: [[P([-0.72, -0.62], [-0.56, -0.8], [0.22, 0.02], [0.04, 0.2]), '#c98245'], [P([-0.34, 0.3], [0.3, -0.34], [0.82, 0.18], [0.18, 0.82]), '#ffd23f'], [P([-0.08, 0.56], [0.56, -0.08], [0.82, 0.18], [0.18, 0.82]), '#e8363f']],
  postcard: [[R(-0.88, -0.6, 1.76, 1.2, 0.12), '#fff1cf'], [R(-0.74, -0.46, 1.48, 0.92, 0.06), '#7fd4ff', 1], [O(0.36, 0.16, 0.2), GOLD, 1], [P([-0.74, -0.46], [-0.74, -0.1], [-0.36, 0.24, 0.04, -0.12], [0.4, -0.3, 0.74, -0.06], [0.74, -0.46]), '#36b04a', 1]],
  clover: [[P([-0.03, -0.1], [0.08, -0.6, 0.34, -0.84], [0.5, -0.8], [0.2, -0.5, 0.12, -0.1]), '#1c8a45'], ...[0.25, 0.75, 1.25, 1.75].map((q) => { const a = q * Math.PI, m = (x, y) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; return [P(m(0, 0), [...m(0.3, 0.52), ...m(0.68, 0.36)], [...m(0.94, 0.2), ...m(0.76, 0)], [...m(0.94, -0.2), ...m(0.68, -0.36)], [...m(0.3, -0.52), ...m(0, 0)]), '#3cc45c']; }), [O(0, 0, 0.12), GOLD, 1]],
  boss: [[P([-0.5, 0.3], [-0.98, 0.42, -0.84, 0.92], [-0.62, 0.6, -0.2, 0.56]), CREAM], [P([0.5, 0.3], [0.98, 0.42, 0.84, 0.92], [0.62, 0.6, 0.2, 0.56]), CREAM], [P([-0.68, 0.1], [-0.66, 0.6, 0, 0.6], [0.66, 0.6, 0.68, 0.1], [0.66, -0.5, 0, -0.84], [-0.66, -0.5, -0.68, 0.1]), '#6a3cc0'], [P([-0.52, 0.22], [-0.1, -0.02], [-0.16, -0.2], [-0.5, -0.14]), GOLD, 1], [P([0.52, 0.22], [0.1, -0.02], [0.16, -0.2], [0.5, -0.14]), GOLD, 1], [P([-0.26, -0.42], [-0.13, -0.32], [0, -0.42], [0.13, -0.32], [0.26, -0.42], [0, -0.58]), CREAM, 1]],
  gem: [[P([-0.52, 0.62], [0.52, 0.62], [0.9, 0.16], [0, -0.82], [-0.9, 0.16]), '#35c9e8'], [P([-0.52, 0.62], [0.52, 0.62], [0.34, 0.16], [-0.34, 0.16]), '#b9f4ff', 1], [P([-0.34, 0.16], [0.34, 0.16], [0, -0.82]), '#6fe0f5', 1], [P([0.34, 0.16], [0.9, 0.16], [0, -0.82]), '#1a8fc8', 1]],
  flower: [...spin(6, 0.52, 0.34, 0.29, 0.52).map((p) => [p, '#ff5f7e']), [O(0, 0, 0.36), GOLD], ...eyes(0.12, 0.04, 0.7)],
  rocket: [[P([-0.3, -0.3], [-0.72, -0.46], [-0.58, 0.06], [-0.3, 0.16]), '#e8363f'], [P([0.3, -0.3], [0.72, -0.46], [0.58, 0.06], [0.3, 0.16]), '#e8363f'], [P([-0.2, -0.44], [0, -1.02], [0.2, -0.44]), GOLD], [P([-0.26, -0.5], [-0.62, 0.3, 0, 0.92], [0.62, 0.3, 0.26, -0.5]), '#fff1cf'], [P([-0.27, 0.54], [-0.18, 0.74, 0, 0.92], [0.18, 0.74, 0.27, 0.54]), '#ff8a1f', 1], [O(0, 0.14, 0.2), '#38c0e8', 1]],
  tower: [[P([-0.56, -0.78], [-0.46, 0.14], [-0.7, 0.3], [-0.7, 0.8], [-0.4, 0.8], [-0.4, 0.58], [-0.15, 0.58], [-0.15, 0.8], [0.15, 0.8], [0.15, 0.58], [0.4, 0.58], [0.4, 0.8], [0.7, 0.8], [0.7, 0.3], [0.46, 0.14], [0.56, -0.78]), '#e9e2f5'], [P([-0.46, 0.14], [0.46, 0.14], [0.48, -0.04], [-0.48, -0.04]), '#b9a8d8', 1], [P([-0.22, -0.76], [-0.22, -0.4], [-0.22, -0.18, 0, -0.18], [0.22, -0.18, 0.22, -0.4], [0.22, -0.76]), '#ff8a2a', 1]],
  anchor: [[(g) => { O(0, 0.62, 0.24)(g); g.ellipse(0, 0.62, 0.1, 0.1, 0, TAU, 0, true); }, GOLD], [R(-0.44, 0.18, 0.88, 0.18, 0.09), GOLD], [P([-0.1, 0.4], [0.1, 0.4], [0.11, -0.5], [0.46, -0.42, 0.52, -0.1], [0.36, -0.08], [0.68, 0.28], [0.9, -0.14], [0.74, -0.12], [0.6, -0.76, 0, -0.86], [-0.6, -0.76, -0.74, -0.12], [-0.9, -0.14], [-0.68, 0.28], [-0.36, -0.08], [-0.52, -0.1], [-0.46, -0.42, -0.11, -0.5]), '#fff1cf']],
  gear: [[(g) => { g.beginPath(); for (let i = 0; i < 8; i++) for (const [d, r] of [[-0.2, 0.62], [-0.13, 0.86], [0.13, 0.86], [0.2, 0.62]]) { const a = i / 8 * TAU + d; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }, '#f0b83c'], [O(0, 0, 0.4), '#fff1cf'], [O(0, 0, 0.17), '#1fae9f', 1]],
  moon: [[P([0.3, 0.86], [-0.8, 0.84, -0.8, 0], [-0.78, -0.84, 0.3, -0.84], [-0.16, -0.5, -0.16, 0], [-0.14, 0.54, 0.3, 0.86]), GOLD], [O(-0.42, 0.14, 0.07, 0.11), INK, 1], [S(5, 0.32, 0.15, Math.PI / 2, 0.42, 0.12), '#fff1cf']],
  leaf: [[P([-0.7, -0.74], [-0.94, 0.3, -0.1, 0.6], [0.3, 0.74, 0.8, 0.82], [0.86, 0.1, 0.5, -0.3], [0.1, -0.76, -0.5, -0.56], [-0.6, -0.84]), '#c8e83a'], [P([-0.66, -0.72], [-0.1, -0.02, 0.56, 0.58], [0.04, -0.12, -0.52, -0.6]), '#2c8f3c', 1]],
  bolt: [[P([0.18, 0.94], [-0.66, -0.12], [-0.12, -0.12], [-0.32, -0.94], [0.68, 0.2], [0.1, 0.2], [0.5, 0.94]), '#ffe22e']],
  cup: [[(g) => { O(0, 0.36, 0.86, 0.36)(g); g.ellipse(0, 0.36, 0.62, 0.17, 0, TAU, 0, true); }, '#e8a010'], [P([-0.16, -0.2], [0.16, -0.2], [0.12, -0.56], [0.44, -0.62], [0.44, -0.84], [-0.44, -0.84], [-0.44, -0.62], [-0.12, -0.56]), '#e8a010'], [P([-0.6, 0.78], [0.6, 0.78], [0.6, -0.2, 0, -0.3], [-0.6, -0.2, -0.6, 0.78]), GOLD], [S(5, 0.27, 0.125, Math.PI / 2, 0, 0.3), '#fff6e2', 1]],
  cake: [[P([-0.52, -0.02], [0.52, -0.02], [0.38, -0.8], [-0.38, -0.8]), '#38b6d8'], [P([-0.7, -0.02], [-0.86, 0.34, -0.42, 0.38], [-0.42, 0.72, 0, 0.72], [0.42, 0.72, 0.42, 0.38], [0.86, 0.34, 0.7, -0.02], [0.36, -0.2, 0, -0.04], [-0.36, -0.2, -0.7, -0.02]), '#fff1e0'], [O(0, 0.76, 0.18), '#e8363f']],
  flake: [...[0, 1, 2].map((i) => { const a = i * Math.PI / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a), w = 0.12; return [P([c * 0.88 - s * w, s * 0.88 + c * w], [c * 0.88 + s * w, s * 0.88 - c * w], [-c * 0.88 + s * w, -s * 0.88 - c * w], [-c * 0.88 - s * w, -s * 0.88 + c * w]), '#ffffff']; }), [S(6, 0.52, 0.3, Math.PI / 6), '#d5f1ff'], [O(0, 0, 0.16), '#3f9be0', 1]],
  plane: [[P([0.9, 0.66], [-0.92, 0.12], [-0.3, -0.14]), '#ffffff'], [P([0.9, 0.66], [-0.3, -0.14], [-0.2, -0.74], [0.02, -0.3]), '#a9c4f5'], [P([0.9, 0.66], [0.02, -0.3], [0.5, -0.56]), '#e4eeff']],
  sun: [[S(10, 0.94, 0.64), '#ff7a1f'], [O(0, 0, 0.55), GOLD], ...eyes(0.19, 0.05, 0.9)],
  robot: [[R(-0.06, 0.5, 0.12, 0.3, 0.04), '#8fa3c8'], [O(0, 0.82, 0.13), '#e8363f'], [R(-0.9, -0.26, 1.8, 0.4, 0.1), '#ff8a1f'], [R(-0.7, -0.66, 1.4, 1.2, 0.2), '#dfe8f5'], [R(-0.5, -0.12, 1, 0.38, 0.14), '#23345e', 1], [O(-0.24, 0.07, 0.1), '#5ff0ff', 1], [O(0.24, 0.07, 0.1), '#5ff0ff', 1], [R(-0.32, -0.48, 0.64, 0.16, 0.05), '#8fa3c8', 1]],
  tent: [[P([0, 0.72], [0, 1], [0.34, 0.86]), '#38b6d8'], [P([-0.66, -0.1], [0.66, -0.1], [0.74, -0.78], [-0.74, -0.78]), '#fff1cf'], [P([-0.16, -0.78], [-0.14, -0.24], [0.14, -0.24], [0.16, -0.78]), '#8f2350', 1], [P([-0.84, -0.04], [-0.2, 0.2, 0, 0.78], [0.2, 0.2, 0.84, -0.04], [0.62, -0.3, 0.42, -0.08], [0.21, -0.32, 0, -0.08], [-0.21, -0.32, -0.42, -0.08], [-0.62, -0.3, -0.84, -0.04]), GOLD], [P([0, 0.74], [-0.05, 0.2, -0.24, -0.16], [0, -0.3, 0.24, -0.16], [0.05, 0.2, 0, 0.74]), '#ff8a1f', 1]],
  cloud: [[P([-0.56, -0.44], [-0.98, -0.42, -0.94, -0.06], [-0.9, 0.24, -0.58, 0.2], [-0.5, 0.66, -0.06, 0.6], [0.34, 0.6, 0.42, 0.24], [0.9, 0.3, 0.92, -0.08], [0.94, -0.44, 0.56, -0.44]), '#ffffff'], ...eyes(0.2, 0.02, 0.9)],
  // the four things on the cards that are not the line's own emblem
  teddy: [[O(-0.44, 0.52, 0.24), '#b06a30'], [O(0.44, 0.52, 0.24), '#b06a30'], [O(0, -0.04, 0.68, 0.64), '#c98245'], [O(0, -0.24, 0.32, 0.25), '#fbe0b2', 1], [O(0, -0.12, 0.12, 0.085), INK, 1], ...eyes(0.27, 0.12, 0.9)],
  yoyo: [[R(-0.03, 0.3, 0.06, 0.66, 0.02), CREAM], [O(0, -0.12, 0.66), '#2f7fe0'], [O(0, -0.12, 0.36), '#fff1cf', 1], [S(5, 0.27, 0.12, Math.PI / 2, 0, -0.12), '#e8363f', 1]],
  boat: [[P([0, -0.2], [0, 0.82], [0.56, -0.2]), '#e8363f'], [P([-0.08, -0.2], [-0.08, 0.6], [-0.5, -0.2]), '#ffd23f'], [P([-0.82, -0.2], [0.82, -0.2], [0.44, -0.72], [-0.44, -0.72]), '#fff1cf']],
};
function badge(g, name, { rim = CREAM, w = 0.13 } = {}) {
  const L = EMBLEMS[name]; g.lineJoin = g.lineCap = 'round';
  if (rim) for (const [p, , flat] of L) if (!flat) { p(g); g.strokeStyle = rim; g.lineWidth = w * 2.9; g.stroke(); }
  for (const [p, , flat] of L) if (!flat) { p(g); g.strokeStyle = INK; g.lineWidth = w * 1.5; g.stroke(); }
  for (const [p, c, flat] of L) {
    p(g); if (!flat) { g.strokeStyle = INK; g.lineWidth = w * 0.9; g.stroke(); }
    const q = g.createLinearGradient(0, 0.9, 0, -0.9); q.addColorStop(0, lite(c, 0.16)); q.addColorStop(0.5, c); q.addColorStop(1, c === INK ? c : dark(c, 0.2)); g.fillStyle = q; g.fill('evenodd');
  }
}
// house mark: a heart cut like a toy button. On every card back and pack back
function heartButton(g, x, y, s, c = GOLD, line = INK) {
  g.save(); g.translate(x, y); g.scale(s, s); const h = P([0, 0.52], [-0.24, 1.0, -0.72, 0.84, -0.86, 0.36], [-0.94, -0.16, -0.4, -0.52, 0, -0.9], [0.4, -0.52, 0.94, -0.16, 0.86, 0.36], [0.72, 0.84, 0.24, 1.0, 0, 0.52]);
  g.lineJoin = 'round'; h(g); g.strokeStyle = line; g.lineWidth = 0.3; g.stroke(); g.fillStyle = c; g.fill(); g.strokeStyle = lite(c, 0.45); g.lineWidth = 0.09; g.save(); g.scale(0.76, 0.76); g.translate(0, 0.02); h(g); g.stroke(); g.restore();
  for (const a of [-0.19, 0.19]) for (const b of [-0.12, 0.26]) K.oval(g, a, b, 0.1, 0.1, line); g.restore();
}
const units = (g, w, h, W, H) => { g.save(); g.translate(w / 2, h / 2); g.scale(w / W, -h / H); }; // W x H metres (or units), centre 0, y up
const stroke = (g, x0, x1, y, w, c) => K.line(g, [[x0, y], [x1, y]], c, w);

// ---------- the wrapper's shape, centred on the pack
const PW = 0.345, PH = 0.395, CR = 0.082, PD = 0.158; // half width at the seams, half height between them, crimp height, half depth
const NX = 12, NY = 12, COL = [0.2, -1, 0.7, -0.5, 1, -0.7, 0.4, -1, 0.8, -0.3, 0.9, -0.8, 0.2];
const puff = (v) => Math.pow(Math.max(0, 1 - Math.abs(2 * v - 1) ** 2.7), 0.6);
const halfW = (v) => mix(PW, PW - 0.03, puff(v)); // the foil is as long round the belly as along the seam, so the belly pulls the sides in
const crossZ = (u) => Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.7), 0.56);
const surfZ = (u, v) => (0.008 + (PD - 0.008) * puff(v)) * crossZ(u);
function side(sd, mouth) { // rows of [x, y, z] for the front (1) or the back (-1); mouth 0 sealed, 1 torn open
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const s = j / NY, v = mix(s, 0.5 - 0.5 * Math.cos(s * Math.PI), 0.62), u = Math.sin((i / NX * 2 - 1) * Math.PI / 2 * 0.94) / Math.sin(Math.PI / 2 * 0.94), end = Math.min(v, 1 - v) * PH * 2;
    let x = u * halfW(v), y = (v * 2 - 1) * PH, z = surfZ(u, v), c = COL[(i + (v > 0.5 ? 3 : 0) + (sd < 0 ? 5 : 0)) % NX];
    z += (1 - u ** 4) * c * 0.016 * Math.exp(-(((end - 0.075) / 0.06) ** 2)); // gathers fanning out of the seams
    if (sd < 0) z += 0.009 * Math.exp(-((x / 0.05) ** 6)) * sstep(0.0, 0.05, end);         // the lapped seam down the back
    if (mouth) { const k = sstep(0.72, 1, v), Z = 0.115 * Math.sqrt(Math.max(0, 1 - u * u)) + c * 0.007 * (1 - u ** 4); z = mix(z, Z, k); x *= 1 - 0.09 * k; if (j === NY) y += (i % 2 ? 0.012 : -0.008) - 0.012 * (sd > 0 ? 1 - u * u : 0); }
    pos.push(x, y, sd * z); uv.push(clamp(sd * x / (PW * 2) + 0.5, 0.01, 0.99), clamp((y + PH + CR) / (2 * (PH + CR)), 0.004, 0.996));
  }
  const W = NX + 1; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * W + i, q = [a, a + 1, a + W + 1, a, a + W + 1, a + W]; if (sd < 0) q.reverse(); idx.push(...q); }
  return { pos, uv, idx };
}
const geoOf = ({ pos, uv, idx }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
const TEETH = 9;
function crimp(sd) { // sd 1 = top strip, -1 = bottom. Fluted, and cut in a zigzag. Pinched shut at both edges
  const n = TEETH * 2, pos = [], uv = [], idx = [], X = PW + 0.012;
  for (const f of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i <= n; i++) {
    const x = (i / n * 2 - 1) * X, wob = (i % 2 ? 1 : -1) * 0.0085, y = r === 0 ? PH - 0.012 : r === 1 ? PH + CR * 0.45 : PH + CR - (i % 2 ? 0 : 0.03), th = [0.011, 0.011, 0.0][r];
    const e = i === 0 || i === n ? 0 : 1; pos.push(x, sd * y, wob * (r ? 1 : 0.35) * e + f * th * e); uv.push(clamp(i / n, 0.02, 0.98), 0.5 + sd * (r === 0 ? 0.445 : r === 1 ? 0.468 : 0.49));
  }
  const W = n + 1; for (const f of [0, 1]) for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const a = (f * 3 + r) * W + i, q = [a, a + 1, a + W + 1, a, a + W + 1, a + W]; if ((sd > 0) === (f === 1)) q.reverse(); idx.push(...q); }
  return K.crease(geoOf({ pos, uv, idx }), 24);
}
function bodyGeo() {
  const make = (m) => { const A = side(1, m), B = side(-1, m), n = A.pos.length / 3, g = geoOf({ pos: [...A.pos, ...B.pos], uv: [...A.uv, ...B.uv], idx: [...A.idx, ...B.idx.map((i) => i + n)] }); g.userData.split = A.idx.length; return K.smooth(g); };
  const a = make(0), b = make(1), c = crimp(-1), n = a.index.count;
  const g = K.merge([a, c]), I = Array.from(g.index.array), f = a.userData.split, half = (idx) => { const h = g.clone(); h.setIndex(idx); h.morphAttributes = g.morphAttributes; return h; };
  const mp = g.attributes.position.array.slice(), mn = g.attributes.normal.array.slice(); mp.set(b.attributes.position.array); mn.set(b.attributes.normal.array);
  g.morphAttributes.position = [new THREE.BufferAttribute(mp, 3)]; g.morphAttributes.normal = [new THREE.BufferAttribute(mn, 3)]; return [half([...I.slice(0, f), ...I.slice(n)]), half(I.slice(f, n))]; // the front with the bottom seam, and the back
}
const EM = { y: 0.075, s: 0.62 }; // the emblem on the front: middle and size
function emblemGeo(n = 8) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = i / n - 0.5, b = j / n - 0.5, x = a * EM.s, y = EM.y + b * EM.s, v = (y / PH + 1) / 2, r = Math.hypot(a, b) * 2; pos.push(x, y, surfZ(x / halfW(v), v) + 0.005 + 0.012 * Math.max(0, 1 - r * r)); uv.push(i / n, j / n); }
  const W = n + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * W + i; idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
  return K.smooth(geoOf({ pos, uv, idx }));
}

// ---------- foil: the kit's gloss, plus a bright slanted band with a rainbow edge that travels across the pack as it turns past you
function foil(map, { back = null, band = 0.44, rainbow = 0.34, ...o } = {}) {
  const m = K.mat('#ffffff', { finish: 'gloss', map, unique: true, spec: 0.22, sharp: 60, env: 0.05, ...o }), base = m.onBeforeCompile, inner = new THREE.Color(back || '#dfe6f2');
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.fK = { value: new THREE.Vector2(band, rainbow) }; s.uniforms.fIn = { value: inner };
    s.vertexShader = 'varying vec3 fP; varying vec3 fV;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n fP = position; fV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;');
    s.fragmentShader = 'varying vec3 fP; varying vec3 fV; uniform vec2 fK; uniform vec3 fIn;\n' + s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = fIn * 0.8;')
      .replace('#include <opaque_fragment>', `{
        vec3 q = normalize(fV); float ph = fP.x * 0.95 + fP.y * 0.5 - q.x * sign(q.z) * 1.15 + 0.62, w = fract(ph / 1.5) * 1.5 - 0.5;
        float b1 = smoothstep(0.075, 0.045, abs(w)), b2 = smoothstep(0.028, 0.012, abs(w - 0.135)), wide = exp(-pow((w - 0.03) / 0.15, 2.0));
        float face = smoothstep(0.08, 0.45, abs(q.z)); b1 *= face; b2 *= face; wide *= face;
        vec3 rb = 0.5 + 0.5 * cos(6.2832 * (w * 2.2 + vec3(0.0, 0.67, 0.33)));
        outgoingLight = mix(outgoingLight, outgoingLight * 0.7 + vec3(0.5), fK.x * max(b1, b2 * 0.8)); outgoingLight = mix(outgoingLight, outgoingLight * (0.45 + 1.1 * rb) + rb * 0.12, wide * fK.y);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'kit3ds-foil'; return m;
}

// ---------- paint
const H2 = (PH + CR) * 2, W2 = PW * 2;
function crimpPaint(g, L) { // both seams, and a soft shade where the foil gathers into them
  for (const s of [1, -1]) {
    const y = s * PH; g.fillStyle = mix2(lite(L[1], 0.72), '#dfe9ff', 0.45); g.fillRect(-W2 / 2, s > 0 ? y - 0.004 : -H2 / 2 - 0.01, W2, CR + 0.02);
    for (let i = 0; i < TEETH * 2; i++) { g.fillStyle = i % 2 ? K.hex('#ffffff', 0.55) : K.hex(L[2], 0.24); g.fillRect((i / TEETH - 1) * PW, s > 0 ? y : -H2 / 2 - 0.01, PW / TEETH, CR + 0.01); }
    K.line(g, [[-W2 / 2, y + s * 0.014], [W2 / 2, y + s * 0.014]], lite(L[1], 0.4), 0.014);
    const q = g.createLinearGradient(0, y, 0, y - s * 0.09); q.addColorStop(0, K.hex(dark(L[2], 0.25), 0.55)); q.addColorStop(1, K.hex(L[2], 0)); g.fillStyle = q; g.fillRect(-W2 / 2, s > 0 ? y - 0.09 : y, W2, 0.09);
    // painted gathers: a light and a dark side each
    [-0.27, -0.17, -0.06, 0.07, 0.18, 0.28].forEach((x, i) => { const l = [0.1, 0.06, 0.085, 0.055, 0.09, 0.07][i], x1 = x * (1 - l * 1.3); K.poly(g, [[x - 0.008, y], [x + 0.008, y], [x1, y - s * l]], K.hex('#ffffff', 0.42)); K.poly(g, [[x + 0.008, y], [x + 0.022, y], [x1 + 0.004, y - s * l]], K.hex(dark(L[2], 0.3), 0.4)); });
  }
}
const frontTex = (L) => K.paint(128, 128, (g, w, h) => {
  units(g, w, h, W2, H2); const [, c, d, a] = L; let q = g.createLinearGradient(0, H2 / 2, 0, -H2 / 2); q.addColorStop(0, lite(c, 0.12)); q.addColorStop(0.5, c); q.addColorStop(1, mix2(c, d, 0.75)); g.fillStyle = q; g.fillRect(-W2, -H2, W2 * 2, H2 * 2);
  // rays behind the emblem
  g.save(); g.translate(0, EM.y); for (let i = 0; i < 12; i++) { const a0 = (i + 0.25) / 12 * TAU, a1 = a0 + TAU / 24; K.poly(g, [[0, 0], [Math.cos(a0), Math.sin(a0)], [Math.cos(a1), Math.sin(a1)]], K.hex(lite(c, 0.4), 0.42)); } g.restore();
  K.blob(g, 0, EM.y, 0.3, lite(c, 0.6), 0.4); sides(g, d);
  // the sash: one sweeping band with the name as plain strokes
  sash(g, L, 0.17);
  g.lineCap = 'round'; for (const [x0, x1] of [[-0.2, -0.07], [0.01, 0.2]]) K.line(g, [[x0, -0.318 + x0 * x0 * 0.6], [(x0 + x1) / 2, -0.323 + ((x0 + x1) / 2) ** 2 * 0.6, x1, -0.318 + x1 * x1 * 0.6]], CREAM, 0.042);
  crimpPaint(g, L); g.restore();
});
// darker toward both side folds, so the belly looks as round as it is even when the light is flat on it
const sides = (g, d) => { for (const s of [1, -1]) { const q = g.createLinearGradient(s * PW, 0, s * 0.17, 0); q.addColorStop(0, K.hex(d, 0.75)); q.addColorStop(0.45, K.hex(d, 0.3)); q.addColorStop(1, K.hex(d, 0)); g.fillStyle = q; g.fillRect(s > 0 ? 0 : -PW, -H2 / 2, PW, H2); } };
const sash = (g, [, , d, a], dip) => { for (const [y, f] of [[-0.125, d], [-0.147, CREAM], [-0.172, a]]) K.poly(g, [[-0.4, y], [0, y - dip, 0.4, y], [0.4, -0.5], [-0.4, -0.5]], f); };
const mix2 = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const backTex = (L) => K.paint(128, 128, (g, w, h) => {
  units(g, w, h, W2, H2); const [, c, d, a, em] = L; const q = g.createLinearGradient(0, H2 / 2, 0, -H2 / 2); q.addColorStop(0, lite(c, 0.12)); q.addColorStop(0.5, c); q.addColorStop(1, mix2(c, d, 0.75)); g.fillStyle = q; g.fillRect(-W2, -H2, W2 * 2, H2 * 2);
  sash(g, L, 0.05); g.fillStyle = K.hex(d, 0.5); g.fillRect(0.05, -PH, 0.012, PH * 2); g.fillStyle = K.hex('#ffffff', 0.35); g.fillRect(-0.062, -PH, 0.012, PH * 2); // the lapped seam
  sides(g, d); heartButton(g, 0, 0.24, 0.085, GOLD, d);
  // label: three little cards, then lines of writing
  const box = (x, y, bw, bh, r, f) => { g.beginPath(); g.roundRect(x, y, bw, bh, r); g.fillStyle = f; g.fill(); };
  box(-0.232, -0.345, 0.464, 0.445, 0.05, d); box(-0.219, -0.332, 0.438, 0.419, 0.04, CREAM);
  [[-0.125, 0.16, '#e8363f'], [0.125, -0.16, '#2f7fe0'], [0, 0, a]].forEach(([x, r, f], i) => { g.save(); g.translate(x, -0.04 - Math.abs(x) * 0.12); g.rotate(r); box(-0.068, -0.09, 0.136, 0.18, 0.02, d); box(-0.056, -0.078, 0.112, 0.156, 0.013, f); if (i === 2) { g.scale(0.042, 0.042); badge(g, em, { rim: null }); } else K.oval(g, 0, 0.015, 0.03, 0.03, CREAM); g.restore(); });
  g.lineCap = 'round'; for (const [x0, x1, y] of [[-0.17, 0.16, -0.2], [-0.17, 0.05, -0.245]]) stroke(g, x0, x1, y, 0.02, mix2(d, CREAM, 0.35)); stroke(g, -0.17, -0.05, -0.292, 0.026, a); heartButton(g, 0.15, -0.272, 0.034, L[1], d);
  crimpPaint(g, L); g.restore();
});
const emblemTex = (L) => K.sticker(128, (g) => { g.scale(0.8, 0.8); badge(g, L[4]); });

// ---------- cards. Same layout as the card screen in the game: battery (cost), name, gem, picture, words, power and health
const CW = 0.43, CH = 0.607, CT = 0.034; // metres in the pack
const tile = (g, x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, r); g.fillStyle = f; g.fill(); };
export function cardFront(g, L, pic, rare) { // drawn in a 71 x 100 field, centre 0, y up
  const [, c, d, a] = L; let q = g.createLinearGradient(-30, 50, 30, -50); if (rare) { [[0, '#ffe88a'], [0.35, '#ffc21f'], [0.55, '#fff3b8'], [0.75, '#f5a412'], [1, '#d97a08']].forEach((s) => q.addColorStop(...s)); } else { q.addColorStop(0, lite(c, 0.06)); q.addColorStop(1, mix2(c, d, 0.75)); }
  g.fillStyle = CREAM; g.fillRect(-36, -51, 72, 102); tile(g, 0, 0, 67.5, 96.5, 6.5, q);
  tile(g, 4, 38.5, 36, 11, 3.5, rare ? '#a85a06' : d); stroke(g, -7, 8, 38.5, 3.2, CREAM); stroke(g, 13, 18, 38.5, 3.2, CREAM);
  // picture: sky, sun glow, two hills, the toy
  g.save(); g.beginPath(); g.roundRect(-29, -7.5, 58, 38, 4); g.fillStyle = CREAM; g.fill(); g.beginPath(); g.roundRect(-27, -5.5, 54, 34, 3); g.clip(); q = g.createLinearGradient(0, 29, 0, -6); if (rare) { q.addColorStop(0, '#5a2fb8'); q.addColorStop(1, '#ff7fae'); } else { q.addColorStop(0, a); q.addColorStop(1, lite(a, 0.6)); } g.fillStyle = q; g.fillRect(-30, -10, 60, 45);
  if (rare) for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; K.poly(g, [[0, 12], [Math.cos(t) * 50, 12 + Math.sin(t) * 50], [Math.cos(t + 0.26) * 50, 12 + Math.sin(t + 0.26) * 50]], 'rgba(255,240,170,0.5)'); }
  K.oval(g, -17, -13, 26, 14, mix2(c, d, 0.35)); K.oval(g, 17, -14, 28, 14, mix2(c, d, 0.65)); K.oval(g, 0, -2.6, 10, 2, K.hex(INK, 0.3));
  g.translate(0, 11.5); g.scale(14.5, 14.5); badge(g, pic, { w: 0.12 }); g.restore();
  // battery and gem
  tile(g, -24, 45.5, 6, 4, 1, '#b87a00'); tile(g, -24, 37, 15, 16, 4, INK); tile(g, -24, 37, 12.4, 13.4, 3, GOLD); for (const y of rare ? [40.5, 33.5] : [37]) tile(g, -24, y, 7, 3.6, 1.6, INK);
  g.save(); g.translate(26, 38.5); g.rotate(Math.PI / 4); tile(g, 0, 0, 9.4, 9.4, 1.8, INK); tile(g, 0, 0, 6.8, 6.8, 1, rare ? '#ff5fa8' : '#3fd0ff'); g.restore();
  // words
  tile(g, 0, -25.5, 58, 29, 4, CREAM); stroke(g, -22, 20, -17, 3, mix2(d, CREAM, 0.3)); stroke(g, -22, 8, -24, 3, mix2(d, CREAM, 0.55));
  K.oval(g, -23, -39, 9, 9, INK); K.oval(g, -23, -39, 7, 7, '#ff6a2c'); K.poly(g, [[-23.8, -33.8], [-27, -40], [-23.8, -40], [-24.8, -44.4], [-19.2, -37.8], [-22.2, -37.8], [-20.6, -33.8]], '#fff3b0');
  g.save(); g.translate(23, -39.5); g.scale(8, 8); P([0, 0.62], [-0.3, 1.1, -0.9, 1, -1, 0.4], [-1, -0.3, -0.4, -0.6, 0, -1.05], [0.4, -0.6, 1, -0.3, 1, 0.4], [0.9, 1, 0.3, 1.1, 0, 0.62])(g); g.strokeStyle = INK; g.lineWidth = 0.42; g.stroke(); g.fillStyle = '#e8304c'; g.fill(); K.oval(g, -0.42, 0.42, 0.2, 0.15, '#ffb3bd', 0.6); g.restore();
}
export function cardBack(g, L) {
  const [, c, d, a] = L; g.fillStyle = CREAM; g.fillRect(-36, -51, 72, 102); g.save(); g.beginPath(); g.roundRect(-31, -45.5, 62, 91, 5); g.clip(); const q = g.createLinearGradient(0, 46, 0, -46); q.addColorStop(0, c); q.addColorStop(1, mix2(c, d, 0.6)); g.fillStyle = q; g.fillRect(-40, -55, 80, 110);
  for (let i = -8; i < 9; i++) K.poly(g, [[-40, i * 20 - 40], [-40, i * 20 - 30], [40, i * 20 + 50], [40, i * 20 + 40]], K.hex(d, 0.42)); g.restore();
  K.oval(g, 0, 0, 23.5, 23.5, d); K.oval(g, 0, 0, 21.5, 21.5, CREAM); K.oval(g, 0, 0, 18.5, 18.5, a); heartButton(g, 0, -0.6, 13.5, a === GOLD || /^#ff[cd]/.test(a) ? '#e8363f' : GOLD, INK);
  for (const y of [37, -37]) heartButton(g, 0, y, 4, CREAM, d);
}
const atlas = (L, pic, rare) => K.paint(128, 128, (g, w, h) => { // front on the left half, back on the right
  g.lineCap = 'round'; for (const k of [0, 1]) { g.save(); g.beginPath(); g.rect(k * 64, 0, 64, h); g.clip(); g.translate(k * 64 + 32, 64); g.scale(64 / 71, -128 / 100); k ? cardBack(g, L) : cardFront(g, L, pic, rare); g.restore(); }
});
// a thick card with round corners and a soft edge, centred. half = true: UVs for the two-in-one picture; else [front, back] groups
function cardGeo(w, h, t, { atl = true, cs = 3 } = {}) {
  const r = w * 0.13, e = t * 0.42, P2 = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= cs; i++) { const a = (a0 + i / cs) * Math.PI / 2; P2.push([sx * (w / 2 - r), sy * (h / 2 - r), Math.cos(a), Math.sin(a)]); }
  const n = P2.length, pos = [], nor = [], uv = [], idx = [], A = [], B = [], put = (p, k, z, nz) => { const x = p[0] + p[2] * (r - k), y = p[1] + p[3] * (r - k); pos.push(x, y, z); const f = Math.sqrt(1 - nz * nz); nor.push(p[2] * f, p[3] * f, nz); let U = clamp(x / w + 0.5, 0.02, 0.98), V = clamp(y / h + 0.5, 0.008, 0.992); if (nz < 0) U = 1 - U; if (atl) U = U / 2 + (nz < 0 ? 0.5 : 0); uv.push(U, V); };
  for (const p of P2) put(p, e, t / 2, 1); for (const p of P2) put(p, 0, 0, 0.001); for (const p of P2) put(p, 0, 0, -0.001); for (const p of P2) put(p, e, -t / 2, -1);
  for (let i = 0; i < n / 2 - 1; i++) { const a = (cs - i + n) % n, b = cs + 1 + i, c = (cs - i - 1 + n) % n, d = b + 1, m = 3 * n; A.push(a, b, d, a, d, c); B.push(m + a, m + d, m + b, m + a, m + c, m + d); } // rungs from the top down
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; A.push(n + i, n + j, j, n + i, j, i); B.push(3 * n + i, 3 * n + j, 2 * n + j, 3 * n + i, 2 * n + j, 2 * n + i); }
  const g = geoOf({ pos, uv, idx: [...A, ...B] }); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (!atl) { g.addGroup(0, A.length, 0); g.addGroup(A.length, B.length, 1); } return g;
}

// ---------- the pickup
const BASE = 0.35, MID = 0.45, BONES = 5, STEP = (PW * 2 + 0.024) / BONES;
const LEAN = 0.16, FAN = [[-0.215, 0.32, -0.187, 0.42], [0.215, 0.32, -0.137, -0.42], [0.0, 0.4, -0.162, 0]]; // x, y, z, lean
const looks = new Map();
function look(id) { // pictures and materials are made once per line and shared by every pack of that line
  if (!LINES[id]) id = 'basics'; if (looks.has(id)) return looks.get(id); const L = LINES[id], two = THREE.DoubleSide, back = mix2('#e4e9f4', L[1], 0.18);
  const q = { L, front: foil(frontTex(L), { side: two, back }), back: foil(backTex(L), { side: two, back }), emblem: K.stickerMat(emblemTex(L), { finish: 'gloss', env: 0.04, spec: 0.22 }), cards: [['teddy'], ['boat'], [L[4], 1], ['yoyo']].map(([p, r]) => (r ? foil(atlas(L, p, 1), { band: 0.4, rainbow: 0.42, env: 0.04 }) : K.mat('#ffffff', { finish: 'satin', map: atlas(L, p, 0) }))) };
  looks.set(id, q); return q;
}
export function pack(M, id, parent) { // builds the pack round the joint `parent`
  const q = look(id); bodyGeo().forEach((g, i) => { M.add(g, i ? q.back : q.front, parent, { name: i ? 'wrapperBack' : 'wrapper' }).morphTargetInfluences = [0]; });
  M.add(emblemGeo(), q.emblem, parent, { name: 'emblem', order: 1 });
  const names = []; for (let i = 0; i < BONES; i++) names.push((M.joint('tear' + i, i ? 'tear' + (i - 1) : parent, i ? [-STEP, 0, 0] : [PW + 0.012, PH, 0]), 'tear' + i));
  M.root.updateMatrixWorld(true); const g = crimp(1).applyMatrix4(M.at(parent).matrixWorld), x0 = M.J.tear0.getWorldPosition(V3()).x;
  const strip = M.skin(g, q.front, names, { name: 'strip', weight: (x) => { const s = clamp((x0 - x) / STEP - 0.5, 0, BONES - 1), i = Math.min(BONES - 2, Math.floor(s)); return { ['tear' + i]: 1 - (s - i), ['tear' + (i + 1)]: s - i }; } }); M.at(parent).add(strip); strip.computeBoundingBox = function () { this.updateMatrixWorld(true); THREE.SkinnedMesh.prototype.computeBoundingBox.call(this); };
  FAN.concat([[0, 0.1, 0, 0]]).forEach(([x, y, z, r], i) => { M.joint('card' + i, parent, [x, y, z], [i < 3 ? LEAN : 0, 0, r]); M.add(cardGeo(CW, CH, CT), q.cards[i], 'card' + i, { name: 'cardMesh' + i }); });
  M.J.card3.visible = false; return q;
}
const star = (n, r0, r1) => { const pos = [0, 0, 0], idx = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, r = i % 2 ? r1 : i % 4 ? r0 * 0.8 : r0; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); idx.push(0, i + 1, (i + 1) % (n * 2) + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
function build(o = {}) {
  const M = new K.Model('card_pack'); M.joint('spin', null, [0, BASE, 0]); M.joint('pack', 'spin', [0, MID, 0]); pack(M, o.line || 'basics', 'pack');
  const rays = M.joint('rays', 'pack', [0, 0.6, -0.05]); for (const [n, a, b, c, z] of [[10, 0.58, 0.36, '#ffc21f', 0], [10, 0.49, 0.31, '#ffeb8a', 0.004]]) M.add(star(n, a, b), K.glow(c, { side: THREE.DoubleSide }), 'rays', { name: 'rays' + c, shadow: false, p: [0, 0, z] }); rays.visible = false;
  return M.bake();
}
const bump = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; }; // ease out with a small overshoot
const LOOP = 5;
const OUT = [[-0.44, 0.52, 0.0, 0.36], [0.44, 0.52, 0.03, -0.36], [0.16, 0.74, 0.07, -0.1], [-0.16, 0.68, 0.03, 0.14]];
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), tear = (k) => { for (const n of ['wrapper', 'wrapperBack']) group.getObjectByName(n).morphTargetInfluences[0] = k; }, sp = J.spin; tear(0); J.card3.visible = J.rays.visible = false; J.tear0.scale.setScalar(1);
  if (anim !== 'open') {
    sp.rotation.y = t * 1.8; sp.position.y = BASE + 0.05 + Math.sin(t * 2.4) * 0.05; J.pack.rotation.z = -0.07 + Math.sin(t * 1.2) * 0.03;
    const w = t % 3.2, k = w > 2.4 && w < 3 ? Math.sin((w - 2.4) / 0.6 * Math.PI) : 0; J.pack.rotation.z += Math.sin(t * 38) * 0.035 * k; J.pack.scale.set(1 + 0.03 * k, 1 - 0.02 * k, 1 + 0.1 * k); // now and then it can hardly wait
    for (let i = 0; i < 3; i++) J['card' + i].rotation.z += Math.sin(t * 2.4 + i * 1.7) * 0.02 + FAN[i][3] * 0.12 * k;
    return;
  }
  const u = t % LOOP, tuck = K.ease(clamp((u - 0.05) / 0.3, 0, 1)), rip = clamp((u - 0.45) / 0.5, 0, 1), off = clamp((u - 0.92) / 0.9, 0, 1), mouth = sstep(0.62, 1.05, u), end = sstep(4.1, 4.4, u), again = u > 4.45 ? bump((u - 4.45) / 0.45) : 0;
  sp.position.y = BASE + 0.05; sp.rotation.y = 0; J.pack.rotation.z = -0.07 * (1 - tuck) + (rip > 0 && rip < 1 ? Math.sin(u * 60) * 0.018 : 0);
  const sq = 0.07 * Math.exp(-(((u - 0.4) / 0.1) ** 2)) - 0.09 * K.jelly(u - 0.98, 3, 5); J.pack.scale.set(1 + sq * 0.7, 1 - sq, 1 + sq);
  if (u > 4.45) { J.pack.scale.multiplyScalar(Math.max(0.001, again)); return; }
  tear(mouth);
  // the strip: a curl runs along it from the left, then it springs away
  for (let i = 0; i < BONES; i++) { const k = sstep((BONES - 1 - i) / BONES, (BONES - 1 - i) / BONES + 0.3, rip); J['tear' + i].rotation.set(0, k * (0.5 + 0.12 * (i)) * (i ? 1 : 0.4), i ? -0.1 * k : -0.16 * k); }
  J.tear0.position.add(V3(off * 0.75, 0.9 * off - 1.75 * off * off, off * 0.3)); J.tear0.rotation.z -= off * 4; J.tear0.rotation.x = off * 2; J.tear0.scale.setScalar(Math.max(0.001, 1 - sstep(0.7, 1, off)));
  // the cards duck behind the pack, then come up out of its mouth
  J.card3.visible = u > 0.5;
  for (let i = 0; i < 4; i++) {
    const c = J['card' + i], f = FAN[i], o2 = OUT[i], s = u - 0.98 - [0, 0.1, 0.36, 0.2][i];
    if (u < 0.6 && f) { c.position.set(mix(f[0], 0, tuck), mix(f[1], -0.02, tuck), f[2]); c.rotation.z = f[3] * (1 - tuck); c.rotation.x = LEAN * (1 - tuck); continue; }
    const up = bump(s / 0.55), sidew = K.ease(clamp((s - 0.2) / 0.4, 0, 1)), z = (i - 1.5) * 0.036;
    c.position.set(o2[0] * sidew, mix(-0.02, o2[1], up), mix(z, o2[2], sidew) + 0.002 * i); c.rotation.set(0, 0, o2[3] * sidew + Math.sin(t * 2.4 + i) * 0.025 * sidew);
    if (i === 2) { const p = sstep(0.55, 0.85, s) * (1 - end); c.position.z += 0.14 * p; c.position.y += 0.03 * p; c.scale.setScalar(1 + 0.14 * p); c.rotation.y = Math.sin((u - 2) * 2.6) * 0.42 * p; }
    if (end) { c.scale.multiplyScalar(Math.max(0.001, 1 - end)); c.position.y += 0.35 * end; c.rotation.z += end * 2; }
  }
  const r = sstep(1.95, 2.2, u) * (1 - end); J.rays.visible = r > 0; J.rays.position.set(OUT[2][0], OUT[2][1] + 0.03, 0.115); J.rays.scale.setScalar(Math.max(0.001, r * (1 + 0.06 * Math.sin(t * 7)))); J.rays.rotation.z = t * 0.7;
  if (end) { J.pack.scale.multiplyScalar(Math.max(0.001, 1 - end)); }
}

// ---------- the card kit's reference: front, back and a shiny one, shown twice life size
function buildCards(o = {}) {
  const L = LINES[o.line] || LINES.basics, M = new K.Model('cards'), sz = [0.92, 1.3, 0.066], tex = (fn) => K.paint(128, 128, (g, w, h) => { units(g, w, h, 71, 100); g.lineCap = 'round'; fn(g); g.restore(); }), G = cardGeo(...sz, { atl: false, cs: 5 });
  const back = K.mat('#ffffff', { finish: 'satin', map: tex((g) => cardBack(g, L)) }), faces = [K.mat('#ffffff', { finish: 'satin', map: tex((g) => cardFront(g, L, 'teddy', 0)) }), foil(tex((g) => cardFront(g, L, L[4], 1)), { band: 0.4, rainbow: 0.42, env: 0.04 })];
  [[-1.08, 0], [0, Math.PI], [1.08, 0]].forEach(([x, ry], i) => { M.joint('c' + i, null, [x, 0.82, 0], [0, ry, 0]); M.add(G, [faces[i === 2 ? 1 : 0], back], 'c' + i, { name: 'card_' + i }); }); return M.root;
}
const animCards = (g, t) => { const J = g.userData.model.rest(); for (let i = 0; i < 3; i++) { J['c' + i].rotation.y += Math.sin(t * 1.3 + i * 0.9) * 0.3; J['c' + i].position.y += Math.sin(t * 2 + i) * 0.025; } };

// ---------- Pip holds it up
function buildHeld(o = {}) { const g = new THREE.Group(), pip = makePip(), p = build(o); g.add(pip.root, p); g.userData = { pip, p }; return g; }
function animHeld(g, t, { dt = 1 / 60 } = {}) {
  const { pip, p } = g.userData, Q = pip.joints, M = p.userData.model; pip.pose(t, 'stand', dt); const J = M.rest(); J.spin.position.set(0, 0, 0); J.pack.position.set(0, PH + CR * 0.6, 0); if (pip.rig.faces) pip.rig.headMat.map = pip.rig.faces[2];
  const lift = Math.abs(Math.sin(t * 3)); Q.spine.rotation.set(-0.05, -0.12, -0.05); Q.head.rotation.set(-0.1, 0.16, 0.1 + lift * 0.03); // chest out, looking pleased
  Q.armL.rotation.set(0.25, 0, -0.95); Q.foreL.rotation.set(-0.5, 0, 1.5); // the other fist on his hip
  const at = V3(0.72, 0.98 + lift * 0.03, 0.42); pip.reach('R', at); const h = pip.J.handR.getWorldPosition(V3()); // the seam sits in his mitten
  p.position.copy(h).add(V3(0.07, -0.01, 0.0)); p.rotation.set(0.05, -0.05, -0.27 + Math.sin(t * 3) * 0.03); p.scale.setScalar(0.78);
}

export default {
  id: 'card_pack', label: 'Card Pack', family: 'Items', old: 'card_pack',
  blurb: 'A fat, puffed-up foil booster with zigzag seams, a big emblem and three thick toy cards fanned out behind it. A band of light slides over the foil as it turns, and each of the 24 pack lines has its own colours and emblem.',
  build, animate, anims: ['idle', 'open'],
  variants: Object.entries(LINES).map(([line, L]) => ({ label: L[0], opts: { line } })),
  views: [{ label: 'In the field', build, animate, anims: ['idle', 'open'], ground: 'grass' }, { label: 'Cards', build: buildCards, animate: animCards, anims: ['idle'], ground: 'grass', hitbox: [] },
    { label: "In Pip's hands", build: buildHeld, animate: animHeld, anims: ['idle'], ground: 'grass', hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }] }],
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'pick-up area, same as the old pack' }],
  notes: 'build({ line }) takes the same value as the `line` prop (all 24 are here; an unknown one gives basics). Node `spin` (y 0.35) is the node Pack.step turns and lifts, as before; put it and an empty `halo` in userData.refs. There is no glow ring: the pack is collected on touch and is not gear, so it has no stand either. '
    + 'OPEN takes 4.4 s of a 5 s loop and starts facing +Z: strip off at 0.95 s, cards out by 1.9 s, the shiny one (`card2`) held up until 4.1 s. Nodes: `wrapper` and `wrapperBack` (morph 0 = torn mouth, drive both), `strip` on bones `tear0..4`, `card0..3`, `rays`. The fanned cards are the same cards that come out: they slip behind the pack, then rise from inside. '
    + 'The foil band is worked out from the camera, so it moves when the pack or the player moves; clones made with material.clone() (the see-through "already found" pack) lose it, which suits a ghost. Pictures and materials are shared per line. The old model showed up to 3 packs for `count`; this one always shows one. '
    + 'cardFront(ctx, line, picture, rare) and cardBack(ctx, line) draw in a 71 x 100 field with y up, at any size, and keep the layout of the card screen: battery = cost, gem = rarity, orange disc = power, heart = health.',
};
