// The Card Pack's printed art: every colour is worked out from the line's one main colour, plus gold and cream that all lines share.
import * as K from '../kit.js';
const { THREE, TAU, clamp, mix } = K;
export const GOLD = '#ffc928', CREAM = '#fff3d6';

// ---------- the pack lines: [name, main colour, emblem colour (one of the two shared ones), title, emblem]
export const LINES = {
  basics: ['Shelf Basics', '#ff8a1c', GOLD, 'BASICS', 'star'], any: ['Toybox Booster', '#8a55e2', GOLD, 'TOYBOX', 'block'], critter: ['Critter', '#2fae55', GOLD, 'CRITTER', 'paw'], workshop: ['Workshop', '#e65f28', CREAM, 'WORKSHOP', 'gear'],
  postcard: ['Postcard', '#2f9de4', CREAM, 'POSTCARD', 'stamp'], lucky: ['Lucky Dip', '#f2529a', GOLD, 'LUCKY DIP', 'clover'], boss: ['Boss', '#d42a40', GOLD, 'BOSS', 'horns'], deluxe: ['Deluxe', '#f2ae14', CREAM, 'DELUXE', 'gem'],
  meadow: ['Wobble Meadows', '#5dbb38', CREAM, 'MEADOWS', 'flower'], star: ['Starhopper', '#3350b4', GOLD, 'STARS', 'planet'], realm: ['Emberhold', '#7a48b8', GOLD, 'EMBER', 'shield'], tide: ['Brinebeard Bay', '#18a2a6', CREAM, 'THE BAY', 'anchor'],
  gulch: ['Brasswater Gulch', '#bb5230', GOLD, 'GULCH', 'shoe'], gloom: ['Gloomwick', '#5b3c9c', GOLD, 'GLOOM', 'pumpkin'], fern: ['Thunderfern', '#2a8c4a', CREAM, 'FERN', 'egg'], volt: ['Voltage City', '#e4329a', GOLD, 'VOLTAGE', 'bolt'],
  champ: ["Champions'", '#e0463a', GOLD, 'CHAMPS', 'cup'], crumb: ['Crumb Kingdom', '#f0a838', CREAM, 'CRUMBS', 'cake'], frost: ['Frostfiddle', '#5fb6ec', CREAM, 'FROST', 'flake'], fold: ['Paperfold', '#c98f4a', CREAM, 'PAPER', 'crane'],
  dune: ['Sunscript', '#e09c2e', CREAM, 'DUNES', 'sun'], stomp: ['Big Stomp', '#7549cc', GOLD, 'STOMP', 'foot'], carni: ['Cogwork Carnival', '#cc3048', GOLD, 'CARNIVAL', 'tent'], cloud: ['Cloudcastle', '#4f94e0', CREAM, 'CLOUDS', 'castle'],
};

// ---------- shades of one colour. Darker turns toward violet the short way round (yellow to orange, red to crimson, green to teal).
// Lighter turns toward the light (orange to gold, green to lime, blue to cyan) and only pales to cream near the top
const cc = new THREE.Color(), H = {}, PALE = new THREE.Color('#fffbe8');
export const tone = (c, k) => {
  cc.set(c).getHSL(H, THREE.SRGBColorSpace); let h = H.h * 360;
  if (k <= 0) { const t = -k, to = h < 90 ? 48 : h < 170 ? 78 : h < 255 ? 192 : h < 345 ? h : 378; h += clamp(to - h, -1, 1) * Math.min(Math.abs(to - h), 34 * t); return '#' + cc.setHSL((h % 360) / 360, H.s, H.l + (0.9 - H.l) * Math.min(1, t * 0.95) * (H.l < 0.9 ? 1 : 0), THREE.SRGBColorSpace).lerp(PALE, Math.max(0, (t - 0.35) / 0.65) ** 1.2).getHexString(); }
  const far = h < 90 ? -(h + 90) : 270 - h; h += clamp(far, -1, 1) * Math.min(Math.abs(far), 46 * k * (h < 90 ? 1 : 0.8));
  return '#' + cc.setHSL(((h + 360) % 360) / 360, clamp(H.s + (1 - H.s) * k * 0.1, 0, 1), H.l * (1 - 0.72 * k), THREE.SRGBColorSpace).getHexString();
};
// main, light, sun, shade, deep, ink
export const shades = (m) => ({ m, l: tone(m, -0.22), s: tone(m, -0.55), d: tone(m, 0.2), dd: tone(m, 0.46), ink: tone(m, 0.92) });

// ---------- emblems, drawn in units of 100 with y down. A layer is [path, colour key]; keys: a accent, A its shade, c cream, m main, d deep, k ink
const pts = (l) => 'M' + l.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';
const polar = (n, R, r, rot = -90) => pts([...Array(n * 2)].map((_, i) => { const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; }));
const disc = (x, y, rx, ry = rx, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot); return `M${x - rx * c} ${y - rx * s}A${rx} ${ry} ${rot * 180 / Math.PI} 1 1 ${x + rx * c} ${y + rx * s}A${rx} ${ry} ${rot * 180 / Math.PI} 1 1 ${x - rx * c} ${y - rx * s}Z`; };
const turn = (d, deg, x = 0, y = 0, s = 1) => { const p = new Path2D(); p.addPath(new Path2D(d), new DOMMatrix().translate(x, y).rotate(deg).scale(s)); return p; };
const both = (...l) => { const p = new Path2D(); for (const q of l) p.addPath(q instanceof Path2D ? q : new Path2D(q)); return p; };
const flipX = (d) => { const p = new Path2D(); p.addPath(new Path2D(d), new DOMMatrix().scale(-1, 1)); return p; };
const gear = (n, R, r) => { const l = []; for (let i = 0; i < n; i++) for (const [o, q] of [[-0.27, r], [-0.17, R], [0.17, R], [0.27, r]]) { const a = (i + o) / n * TAU - Math.PI / 2; l.push([Math.cos(a) * q, Math.sin(a) * q]); } return pts(l); };
const EMBLEM = {
  star: () => { const l = [[polar(5, 98, 47), 'a', 7]]; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5, t = [Math.cos(a) * 98, Math.sin(a) * 98], v = [Math.cos(a + TAU / 10) * 47, Math.sin(a + TAU / 10) * 47]; l.push([pts([[0, 0], t, v]), 'A', -1]); } return l; },
  block: () => [[pts([[0, -88], [80, -46], [80, 44], [0, 90], [-80, 44], [-80, -46]]), 'a', 7], [pts([[0, -2], [80, -46], [80, 44], [0, 90]]), 'A', -1], [pts([[0, -88], [80, -46], [0, -2], [-80, -46]]), 'c', 0], [new Path2D('M-58 8 L-22 28 L-22 60 L-58 40Z'), 'm', 0], [pts([[40, -4], [60, 38], [20, 60]]), 'c', 0], [disc(0, -45, 30, 16), 'm', 0]],
  paw: () => [['M0 -8C30 -8 40 22 58 42C76 64 62 90 36 86C20 83 12 78 0 78C-12 78 -20 83 -36 86C-62 90 -76 64 -58 42C-40 22 -30 -8 0 -8Z', 'a'], [both(disc(-72, -12, 20, 28, -0.35), disc(-30, -56, 21, 31, -0.1), disc(30, -56, 21, 31, 0.1), disc(72, -12, 20, 28, 0.35)), 'a']],
  gear: () => [[both(gear(8, 94, 70)), 'a', 5], [disc(0, 0, 42), 'd', 0], [turn('M-13 88L-13 -8C-34 -18 -38 -46 -22 -62L-15 -40L0 -34L15 -40L22 -62C38 -46 34 -18 13 -8L13 88C13 102 -13 102 -13 88Z', 38, 6, -8, 0.98), 'g', 3]],
  stamp: () => { const p = new Path2D(), w = 72, h = 88; p.addPath(new Path2D(pts([[-w, -h], [w, -h], [w, h], [-w, h]]))); return [[stampEdge(w, h), 'c', 2], [pts([[-54, -70], [54, -70], [54, 70], [-54, 70]]), 's', 0], [disc(20, -30, 19), 'g', 0], [new Path2D('M-54 24L-18 -22L8 14L24 -4L54 32L54 70L-54 70Z'), 'm', 0], [new Path2D('M-54 48C-24 28 14 34 54 54L54 70L-54 70Z'), 'd', 0]]; },
  clover: () => { const h = 'M0 -4C-14 -22 -46 -36 -46 -64C-46 -90 -14 -94 0 -74C14 -94 46 -90 46 -64C46 -36 14 -22 0 -4Z'; return [['M-4 0C6 40 20 66 46 88L30 98C4 74 -8 40 -12 6Z', 'A', 3], [both(...[45, 135, 225, 315].map((a) => turn(h, a, 0, -10, 0.98))), 'a']]; },
  horns: () => { const hn = 'M-40 -40C-72 -34 -96 -58 -92 -98C-78 -74 -54 -76 -24 -66Z'; return [[both(hn, flipX(hn)), 'c', 3], ['M0 -62C40 -64 76 -48 80 -14C82 8 68 20 66 42C62 76 34 92 0 92C-34 92 -62 76 -66 42C-68 20 -82 8 -80 -14C-76 -48 -40 -64 0 -62Z', 'a', 3], [both('M-64 -22L-8 4C-10 28 -52 32 -64 -22Z', 'M64 -22L8 4C10 28 52 32 64 -22Z'), 'k', 0], [both(disc(-33, 5, 8), disc(33, 5, 8)), 'c', -1], ['M-48 38C-18 46 18 46 48 38C46 68 24 78 0 78C-24 78 -46 68 -48 38Z', 'k', 0], [both('M-38 39L-16 43L-27 64Z', 'M38 39L16 43L27 64Z'), 'c', -1]]; },
  gem: () => [[pts([[-54, -66], [54, -66], [96, -18], [0, 90], [-96, -18]]), 'a', 5], [pts([[-54, -66], [-40, -18], [-96, -18]]), 's', -1], [pts([[54, -66], [40, -18], [96, -18]]), 'A', -1], [pts([[-40, -18], [40, -18], [0, 90]]), 's', -1], [pts([[40, -18], [96, -18], [0, 90]]), 'm', -1], [pts([[-54, -66], [54, -66], [40, -18], [-40, -18]]), 'c', -1], [pts([[-54, -66], [0, -66], [-40, -18]]), 'w', -1]],
  flower: () => [[both(...[...Array(8)].map((_, i) => turn('M0 -20C-24 -44 -26 -96 0 -98C26 -96 24 -44 0 -20Z', i * 45))), 'c', 3], [disc(0, 0, 34), 'g', 0]],
  planet: () => [[disc(0, 0, 66), 'a', 4], ['CLIP', disc(0, 0, 66), [['M-80 -34C-30 -16 30 -30 80 -52L80 -26C30 -4 -30 6 -80 -10Z', 'A'], ['M-80 26C-30 40 30 26 80 4L80 22C30 46 -30 58 -80 46Z', 'A']]], [ringPath(), 'c', 3]],
  shield: () => [['M0 -96C24 -80 52 -74 82 -74C86 -4 62 62 0 98C-62 62 -86 -4 -82 -74C-52 -74 -24 -80 0 -96Z', 'a', 3], ['M0 -72C20 -60 42 -55 62 -54C64 0 44 48 0 74C-44 48 -64 0 -62 -54C-42 -55 -20 -60 0 -72Z', 'd', 0], ['M4 -56C10 -28 42 -12 38 22C36 46 18 58 0 58C-20 58 -38 44 -38 20C-38 2 -26 -6 -22 -24C-14 -20 -10 -12 -8 -4C2 -18 6 -36 4 -56Z', 'c', 0], ['M2 4C6 18 18 24 16 38C15 48 8 53 0 53C-9 53 -17 46 -16 36C-15 24 -2 18 2 4Z', 'a', 0]],
  anchor: () => [[anchorPath(), 'a', 3]],
  shoe: () => [['M-34 86L-66 86L-60 62C-92 30 -96 -20 -72 -56C-54 -84 -26 -94 0 -94C26 -94 54 -84 72 -56C96 -20 92 30 60 62L66 86L34 86L24 56C52 30 56 -8 42 -34C32 -50 16 -56 0 -56C-16 -56 -32 -50 -42 -34C-56 -8 -52 30 -24 56Z', 'a', 4], [both(...[[-62, 24], [-68, -14], [-50, -50], [50, -50], [68, -14], [62, 24]].map(([x, y]) => disc(x, y, 7))), 'k', -1]],
  pumpkin: () => [['M-10 -62C-12 -78 -4 -92 14 -98L24 -84C12 -80 10 -72 12 -60Z', 'c', 2], [disc(0, 14, 94, 74), 'a'], [both(disc(-54, 14, 40, 70), disc(54, 14, 40, 70)), 'q', -1], [disc(0, 14, 40, 74), 'a', 0], [both('M-52 -6L-24 -24L-18 8Z', 'M52 -6L24 -24L18 8Z', 'M-62 28C-40 40 -30 36 -20 34L-14 46L-2 36L10 36L16 48L24 34C36 36 46 36 62 28C54 60 28 72 0 72C-28 72 -54 60 -62 28Z'), 'k', 0]],
  egg: () => [['M0 -96C40 -96 72 -28 72 22C72 68 40 94 0 94C-40 94 -72 68 -72 22C-72 -28 -40 -96 0 -96Z', 'a', 4], ['CLIP', 'M0 -96C40 -96 72 -28 72 22C72 68 40 94 0 94C-40 94 -72 68 -72 22C-72 -28 -40 -96 0 -96Z', [[both(disc(-28, -24, 20, 24, 0.2), disc(34, 6, 17, 20, -0.2), disc(-14, 48, 24, 20), disc(66, 60, 22), disc(-76, 24, 16, 20), disc(24, -72, 14, 12)), 'm']]]],
  bolt: () => [[pts([[22, -98], [-58, 14], [-10, 14], [-26, 98], [62, -24], [10, -24]]), 'a', 7]],
  cup: () => [[handle(), 'A', 3], ['M-58 -88L58 -88C58 -30 46 6 14 22L14 50L34 62L40 86L-40 86L-34 62L-14 50L-14 22C-46 6 -58 -30 -58 -88Z', 'a', 4], [turn(polar(5, 28, 13), 0, 0, -42), 'c', 0]],
  cake: () => [['M-58 14L58 14L42 90C20 96 -20 96 -42 90Z', 'm', 4], [both('M-40 16L-26 16L-20 92L-30 91Z', 'M-8 16L8 16L6 94L-6 94Z', 'M40 16L26 16L20 92L30 91Z'), 'd', -1], ['M-62 26C-86 20 -82 -14 -56 -16C-62 -40 -40 -52 -26 -50C-24 -70 24 -70 26 -50C40 -52 62 -40 56 -16C82 -14 86 20 62 26C44 34 30 20 16 28C6 34 -6 34 -16 28C-30 20 -44 34 -62 26Z', 'c', 3], [disc(0, -74, 20), 'r', 2]],
  flake: () => [[flakePath(), 'a', 3]],
  crane: () => [[pts([[-96, -46], [-66, -40], [-28, 18], [10, -88], [40, 6], [98, -36], [52, 52], [6, 72], [-34, 50], [-72, -26]]), 'a', 5], [pts([[-34, 50], [10, -88], [40, 6], [6, 72]]), 'c', -1], [pts([[10, -88], [40, 6], [6, 72]]), 'A', -1], [pts([[40, 6], [98, -36], [52, 52], [6, 72]]), 'q', -1], [pts([[-72, -26], [-66, -40], [-28, 18], [-34, 50]]), 'A', -1]],
  sun: () => [[polar(12, 98, 62), 'a', 4], [disc(0, 0, 52), 'g', 0], [disc(0, 0, 34), 'c', 0]],
  foot: () => { const cl = 'M-17 -52C-15 -78 -6 -94 0 -102C6 -94 15 -78 17 -52Z'; return [[both(turn(cl, 0, 0, -2), turn(cl, -46, -31, 10), turn(cl, 46, 31, 10)), 'c', 3], ['M0 92C-34 92 -54 70 -52 42C-51 30 -56 20 -66 6L-82 -14C-94 -32 -74 -52 -56 -38L-34 -16C-28 -10 -22 -12 -21 -22L-22 -56C-22 -78 22 -78 22 -56L21 -22C22 -12 28 -10 34 -16L56 -38C74 -52 94 -32 82 -14L66 6C56 20 51 30 52 42C54 70 34 92 0 92Z', 'a', 3], [disc(0, 46, 30, 24), 'A', -1]]; },
  tent: () => [['M-3 -72L-3 -100L34 -86L3 -76Z', 'c', 2], ['M-66 4L66 4L72 84L-72 84Z', 'a', 4], [both('M-40 6L-20 6L-22 84L-46 84Z', 'M40 6L20 6L22 84L46 84Z'), 'c', -1], ['M-20 84L-20 40C-20 22 20 22 20 40L20 84Z', 'k', -1], ['M0 -74C22 -44 56 -20 92 -8L88 14C74 24 60 24 48 14C36 26 24 26 16 14C6 26 -6 26 -16 14C-24 26 -36 26 -48 14C-60 24 -74 24 -88 14L-92 -8C-56 -20 -22 -44 0 -74Z', 'a', 3], [both('M0 -74C10 -46 14 -14 16 14C6 26 -6 26 -16 14C-14 -14 -10 -46 0 -74Z', 'M0 -74C22 -44 56 -20 92 -8L88 14C74 24 60 24 48 14C44 -14 26 -46 0 -74Z', 'M0 -74C-22 -44 -56 -20 -92 -8L-88 14C-74 24 -60 24 -48 14C-44 -14 -26 -46 0 -74Z'), 'c', -1]],
  castle: () => [[both('M-82 60L-82 2L-44 2L-44 60Z', 'M82 60L82 2L44 2L44 60Z'), 'g', 3], [both('M-90 4L-63 -44L-36 4Z', 'M90 4L63 -44L36 4Z', 'M-3 -66L-3 -100L32 -87L3 -76Z'), 'm', 3], ['M-34 60L-34 -34L-42 -34L-42 -68L-24 -68L-24 -56L-9 -56L-9 -68L9 -68L9 -56L24 -56L24 -68L42 -68L42 -34L34 -34L34 60Z', 'g', 3], [both('M-13 50L-13 24C-13 6 13 6 13 24L13 50Z', disc(0, -22, 8, 11)), 'k', -1], ['M-68 92C-100 92 -104 54 -76 48C-72 26 -42 24 -30 42C-12 26 22 26 32 46C50 32 78 40 78 58C100 62 98 92 72 92Z', 'c', 4]],
};
function stampEdge(w, h) { let d = `M${-w} ${-h}`; const go = (x, y, dx, dy, len, n) => { const s = len / n; for (let i = 0; i < n; i++) { const a = [x + dx * s * (i + 0.28), y + dy * s * (i + 0.28)], b = [x + dx * s * (i + 0.72), y + dy * s * (i + 0.72)]; d += `L${a[0]} ${a[1]}A${s * 0.22} ${s * 0.22} 0 0 0 ${b[0]} ${b[1]}`; } d += `L${x + dx * len} ${y + dy * len}`; }; go(-w, -h, 1, 0, w * 2, 7); go(w, -h, 0, 1, h * 2, 9); go(w, h, -1, 0, w * 2, 7); go(-w, h, 0, -1, h * 2, 9); return new Path2D(d + 'Z'); }
// the ring passes behind the planet: a closed band left open along its far side
function ringPath() { const o = [], i = [], r = -0.32; for (let k = 0; k <= 30; k++) { const a = mix(-0.62, Math.PI + 0.62, k / 30), w = Math.min(1, Math.min(k, 30 - k) / 9); for (const [l, s] of [[o, 1], [i, -1]]) { const R = 100 + s * 11 * w - 6, S = 32 + s * 8 * w, x = Math.cos(a) * R, y = Math.sin(a) * S; l.push([x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]); } } return pts([...o, ...i.reverse()]); }
function handle() { const p = 'M-54 -74L-94 -74C-96 -34 -76 -6 -38 -2L-42 -20C-62 -26 -74 -40 -76 -58L-52 -58Z'; return both(p, flipX(p)); }
function anchorPath() { return new Path2D('M0 -98C15 -98 26 -87 26 -73C26 -62 20 -54 11 -50L11 -34L42 -34L42 -14L11 -14L11 66C36 62 54 46 60 24L42 32L64 -12L96 26L80 24C72 64 40 90 0 98C-40 90 -72 64 -80 24L-96 26L-64 -12L-42 32L-60 24C-54 46 -36 62 -11 66L-11 -14L-42 -14L-42 -34L-11 -34L-11 -50C-20 -54 -26 -62 -26 -73C-26 -87 -15 -98 0 -98ZM0 -84C-6 -84 -11 -79 -11 -73C-11 -67 -6 -62 0 -62C6 -62 11 -67 11 -73C11 -79 6 -84 0 -84Z'); }
function flakePath() { const arm = 'M-10 0L-10 -44L-33 -60L-24 -76L-10 -66L-10 -90L0 -100L10 -90L10 -66L24 -76L33 -60L10 -44L10 0Z'; return both(polar(6, 34, 30), ...[0, 60, 120, 180, 240, 300].map((a) => turn(arm, a))); }

// draws one emblem at (x, y) with radius R pixels. `rim` is the outline width in units
export function emblem(g, name, S, accent, x, y, R, { rim = 8, drop = 7, flat = false } = {}) {
  const A = shades(accent), col = { a: [A.s, accent, A.d], A: [A.d, A.d, A.dd], q: [A.m, A.d, A.d], c: ['#ffffff', CREAM, tone(CREAM, 0.22)], w: ['#ffffff', '#ffffff', '#ffffff'], g: [tone(GOLD, -0.5), GOLD, tone(GOLD, 0.32)], m: [S.l, S.m, S.d], d: [S.d, S.d, S.dd], k: [S.dd, S.ink, S.ink], s: [S.s, S.s, S.l], r: ['#ff8a78', '#e8324a', '#a81440'] };
  g.save(); g.translate(x, y); g.scale(R / 100, R / 100); g.lineJoin = g.lineCap = 'round';
  const L = EMBLEM[name]().map((q) => (q[0] === 'CLIP' ? q : [q[0] instanceof Path2D ? q[0] : new Path2D(q[0]), q[1], q[2] ?? 6])), solid = L.filter((q) => q[0] !== 'CLIP' && q[2] > 0);
  if (rim) for (const o of drop ? [drop, 0] : [0]) { g.save(); g.translate(o * 0.5, o); g.strokeStyle = g.fillStyle = S.ink; for (const q of solid) { g.lineWidth = rim * 2 + q[2] * 2; g.stroke(q[0]); g.fill(q[0], 'nonzero'); } g.restore(); }
  for (const q of L) {
    if (q[0] === 'CLIP') { g.save(); g.clip(new Path2D(q[1])); for (const [p, k] of q[2]) { g.fillStyle = col[k][1]; g.fill(p instanceof Path2D ? p : new Path2D(p)); } relief(g, new Path2D(q[1]), 7, true); g.restore(); continue; }
    const [p, k, r] = q, c = col[k], v = g.createLinearGradient(0, -95, 0, 95); v.addColorStop(0, c[0]); v.addColorStop(0.42, c[1]); v.addColorStop(1, c[2]);
    g.fillStyle = flat ? c[1] : v; g.fill(p, 'evenodd'); if (r > 0) { g.strokeStyle = flat ? c[1] : v; g.lineWidth = r * 2; g.stroke(p); if (k === 'a' && name === 'anchor') g.fill(p, 'evenodd'); }
    if (!flat && r > 0) relief(g, p, r + 5, k !== 'k');
  }
  g.restore();
}
// light along the upper left of a shape and shade along its lower right, both inside its edge
function relief(g, p, w, light) {
  const cut = (dx, dy, c) => { const q = new Path2D('M-300 -300L300 -300L300 300L-300 300Z'); q.addPath(p, new DOMMatrix().translate(dx, dy)); g.fillStyle = c; g.fill(q, 'evenodd'); };
  g.save(); g.clip(p, 'evenodd'); if (light) cut(w * 0.55, w * 0.7, 'rgba(255,255,255,0.4)'); cut(-w * 0.5, -w * 0.75, 'rgba(110,20,60,0.2)'); g.restore();
}

// ---------- the sheet: pack front, pack back, card back, card face. Alpha says how much a spot shines like foil (0.5 = all, 1 = none)
export const SHEET = { w: 512, h: 256, front: 93, back: 279, card: [372, 0, 140, 110], face: [372, 114, 140, 110] };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const lens = (g, x0, y0, x1, y1, w, c) => { const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1, mx = mix(x0, x1, 0.35), my = mix(y0, y1, 0.35); K.poly(g, [[x0, y0], [mx + nx / l * w, my + ny / l * w, x1, y1], [mx - nx / l * w, my - ny / l * w, x0, y0]], c); };
const CREASE = [[-62, 12, -50, 30, 1], [-37, 9, -27, 18, -1], [-10, 11, -7, 27, 1], [20, 9, 15, 17, -1], [43, 12, 31, 29, -1], [66, 9, 52, 24, 1]]; // folds: x and half width at the seal, x of the tip, length, lit side
const TOP = -106, BOT = 106; // the two seal lines
function foilGround(g, S, seed) {
  K.vgrad(g, 1, 1, [[0, S.m], [1, S.m]]); const q = g.createLinearGradient(0, TOP, 0, BOT); q.addColorStop(0, S.m); q.addColorStop(0.18, S.l); q.addColorStop(0.55, S.m); q.addColorStop(1, tone(S.m, 0.13)); g.fillStyle = q; g.fillRect(-93, -128, 186, 256);
}
function pressed(g, S) { // the stack of cards showing through, the pleats that run out from the seals, and the seals themselves
  // sides fall away into shade; the edge of the stack catches the light on the left and the top
  for (const s of [-1, 1]) { const q = g.createLinearGradient(s * 71, 0, s * 92, 0); q.addColorStop(0, K.hex(S.d, 0)); q.addColorStop(0.45, K.hex(S.d, s < 0 ? 0.35 : 0.6)); q.addColorStop(1, K.hex(S.d, 0.9)); g.fillStyle = q; g.fillRect(s < 0 ? -93 : 71, TOP, 22, BOT - TOP); }
  lens(g, -73.5, -74, -73.5, 88, 2.4, K.hex(S.s, 0.8)); lens(g, -64, -80, 66, -80, 1.6, K.hex(S.s, 0.7)); lens(g, -62, 89, 66, 89, 2, K.hex(S.dd, 0.5));
  for (const e of [1, -1]) for (const [a, w, b, len, s] of CREASE) { // each fold is a long wedge with a lit side and a shaded side, fading out toward its tip
    const y0 = e > 0 ? TOP : BOT, y1 = y0 + e * len * (e > 0 ? 1 : 0.72), ym = mix(y0, y1, 0.45), xm = mix(a, b, 0.45), fade = (c, k) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, K.hex(c, k)); q.addColorStop(1, K.hex(c, 0)); return q; };
    for (const f of [1.25, 0.95, 0.65]) { // laid down three times, each narrower, so the outer edges are soft and the fold line stays crisp
      K.poly(g, [[a - s * w * f, y0], [a, y0], [xm + s, ym, b, y1], [xm - s * w * 0.35 * f, ym, a - s * w * f, y0]], fade(S.s, 0.3)); K.poly(g, [[a, y0], [a + s * w * f, y0], [xm + s * w * 0.4 * f, ym, b, y1], [xm + s, ym, a, y0]], fade(S.d, 0.34));
    }
  }
  const a = tone(S.m, -0.93), b = tone(S.m, -0.8), c = tone(S.m, -0.72), pitch = 182 / 15;
  for (const e of [-1, 1]) {
    const y0 = e < 0 ? -128 : BOT; g.fillStyle = a; g.fillRect(-93, y0, 186, 22);
    for (let i = -1; i < 16; i++) { const x = -91 + i * pitch, q = g.createLinearGradient(x, 0, x + pitch, 0); q.addColorStop(0, c); q.addColorStop(0.3, a); q.addColorStop(0.42, '#ffffff'); q.addColorStop(0.58, a); q.addColorStop(0.8, b); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(x, y0, pitch, 22); g.fillStyle = K.hex(S.dd, 0.16); g.fillRect(x - 0.8, y0, 1.6, 22); }
    const yl = e < 0 ? TOP : BOT; g.fillStyle = K.hex(S.dd, 0.38); g.fillRect(-93, yl - 1.4, 186, 2.8); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(-93, yl + (e < 0 ? -3.4 : 1.8), 186, 1.6);
    g.fillStyle = K.hex(S.dd, 0.2); g.fillRect(-93, e < 0 ? TOP + 1 : BOT - 5, 186, 4);
  }
}
function sheen(g, a = 1) { g.save(); g.beginPath(); g.rect(-93, TOP, 186, BOT - TOP); g.clip(); for (const [x, w, k] of [[-20, 30, 0.2], [8, 7, 0.2]]) { const t = 74; K.poly(g, [[x + t, -110], [x + t + w, -110], [x - t + w, 110], [x - t, 110]], `rgba(255,255,255,${k * a})`); } g.restore(); }
function title(g, text, S, x, y, w, h) {
  g.fillStyle = S.ink; rr(g, x - w / 2 - 1.5, y - h / 2 - 0.5, w + 3, h + 4, 7); g.fill(); g.fillStyle = CREAM; rr(g, x - w / 2, y - h / 2, w, h, 6); g.fill(); g.fillStyle = S.m; rr(g, x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 4); g.fill();
  const q = g.createLinearGradient(0, y - h / 2, 0, y + h / 2); q.addColorStop(0, S.d); q.addColorStop(1, S.dd); g.fillStyle = q; rr(g, x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 4); g.fill();
  if (!text) return; let f = h * 0.86; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const set = () => { g.font = `900 ${f}px Arial, Helvetica, sans-serif`; return g.measureText(text); }; let m = set(); if (m.width > w - 14) { f *= (w - 14) / m.width; m = set(); }
  const by = y + f * 0.36; g.lineJoin = 'round'; g.fillStyle = S.ink; g.fillText(text, x + 0.8, by + 1.6); g.fillStyle = CREAM; g.fillText(text, x, by);
}
function windowArt(g, S, x, y, w, h, r, cy) { // the picture behind the emblem: broad two-tone rays from behind it
  g.save(); rr(g, x, y, w, h, r); g.clip(); g.fillStyle = S.d; g.fillRect(x, y, w, h);
  const cx = x + w / 2; for (let i = 0; i < 12; i++) { const a = (i + 0.25) / 12 * TAU, b = a + TAU / 24; K.poly(g, [[cx, cy], [cx + Math.cos(a) * 200, cy + Math.sin(a) * 200], [cx + Math.cos(b) * 200, cy + Math.sin(b) * 200]], S.m); }
  K.blob(g, cx, cy, w * 0.8, S.l, 0.9);
  const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, K.hex(S.dd, 0.7)); q.addColorStop(0.2, K.hex(S.dd, 0)); q.addColorStop(0.75, K.hex(S.dd, 0)); q.addColorStop(1, K.hex(S.dd, 0.6)); g.fillStyle = q; g.fillRect(x, y, w, h); g.restore();
}
function keyline(g, S, x, y, w, h, r) { g.lineWidth = 6; g.strokeStyle = S.ink; rr(g, x, y, w, h, r); g.globalAlpha = 0.45; g.stroke(); g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = CREAM; g.stroke(); }

const mask = (f, name, x, y, R) => { f.save(); f.translate(x, y); f.scale(R / 100, R / 100); f.fillStyle = '#ccc'; for (const q of EMBLEM[name]()) if (q[0] !== 'CLIP') f.fill(q[0] instanceof Path2D ? q[0] : new Path2D(q[0])); f.restore(); };
export function sheet(id) {
  const [, main, accent, text, em] = LINES[id], S = shades(main), { w: W, h: HH } = SHEET;
  const foil = document.createElement('canvas'); foil.width = W; foil.height = HH; const f = foil.getContext('2d', { willReadFrequently: true }); // black = shines, white = plain ink
  f.fillStyle = '#fff'; f.fillRect(0, 0, W, HH); f.fillStyle = '#000'; f.fillRect(0, 0, 372, 256);
  return K.paint(W, HH, (g) => {
    g.fillStyle = CREAM; g.fillRect(372, 0, 140, HH);
    const at = (x, y, w, h, fn, gg = g) => { gg.save(); gg.beginPath(); gg.rect(x - w / 2, y - h / 2, w, h); gg.clip(); gg.translate(x, y); fn(gg); gg.restore(); };
    // front
    at(SHEET.front, 128, 186, 256, () => {
      foilGround(g, S); windowArt(g, S, -65, -48, 130, 134, 9, 20); sheen(g); keyline(g, S, -65, -48, 130, 134, 9);
      emblem(g, em, S, accent, 0, 20, 56); title(g, text, S, 0, -62, 140, 30); pressed(g, S);
    });
    at(SHEET.front, 128, 186, 256, () => { f.fillStyle = '#888'; rr(f, -65, -48, 130, 134, 9); f.fill(); mask(f, em, 0, 20, 56); f.fillStyle = '#bbb'; rr(f, -70, -77, 140, 30, 6); f.fill(); }, f);
    // back: a panel with the emblem and rows of small print, crossed by the folded seam
    at(SHEET.back, 128, 186, 256, () => {
      foilGround(g, S); sheen(g, 0.8);
      windowArt(g, S, -65, -72, 130, 76, 8, -34); keyline(g, S, -65, -72, 130, 76, 8); emblem(g, em, S, accent, -37, -34, 24, { rim: 9, drop: 4 });
      for (const [x, a] of [[27, -0.2], [45, 0.2], [36, 0]]) { g.save(); g.translate(x, -33 + Math.abs(a) * 16); g.rotate(a); g.fillStyle = S.ink; rr(g, -13.5, -19, 27, 39, 4); g.fill(); g.fillStyle = CREAM; rr(g, -12.5, -18, 25, 36, 3); g.fill(); g.fillStyle = a ? S.dd : S.d; rr(g, -9.5, -15, 19, 30, 2); g.fill(); g.restore(); } // the cards inside
      emblem(g, em, S, accent, 36, -33, 8, { rim: 0, flat: true });
      g.fillStyle = S.ink; rr(g, -66.5, 15, 133, 69, 7); g.fill(); g.fillStyle = CREAM; rr(g, -65, 14, 130, 67, 6); g.fill();
      g.fillStyle = K.hex(S.d, 0.5); for (let i = 0; i < 5; i++) g.fillRect(-57, 23 + i * 10.5, i === 4 ? 24 : i % 2 ? 37 : 42, 4.5);
      const r = K.rng(8); g.fillStyle = S.ink; for (let x = 19; x < 56;) { const w = 1.4 + Math.floor(r() * 3) * 1.2; g.fillRect(x, 25, Math.min(w, 57 - x), 45); x += w + 1.6 + r() * 1.6; }
      pressed(g, S);
      // the seam: two layers of foil crimped together and folded over to one side
      const q = g.createLinearGradient(-9, 0, 9, 0); q.addColorStop(0, S.d); q.addColorStop(0.2, S.l); q.addColorStop(0.7, S.m); q.addColorStop(1, S.d); g.fillStyle = K.hex(S.ink, 0.3); g.fillRect(9, TOP + 1, 5, BOT - TOP - 2); g.fillStyle = q; g.fillRect(-9.5, TOP + 1, 19, BOT - TOP - 2);
      for (let y = TOP + 5; y < BOT - 3; y += 6) { g.fillStyle = K.hex(S.dd, 0.3); g.fillRect(-6, y, 12.5, 2.4); g.fillStyle = K.hex(S.s, 0.5); g.fillRect(-6, y + 2.4, 12.5, 1.6); }
      g.fillStyle = K.hex(S.s, 0.8); g.fillRect(-9.5, TOP + 1, 1.8, BOT - TOP - 2);
    });
    at(SHEET.back, 128, 186, 256, () => { f.fillStyle = '#888'; rr(f, -65, -72, 130, 76, 8); f.fill(); f.fillStyle = '#ddd'; rr(f, -65, 14, 130, 67, 6); f.fill(); f.fillStyle = '#000'; f.fillRect(-10, TOP, 20, 212); }, f);
    // the two sides of a card, lying on their left side. Units: 126 wide, 160 tall
    const card = ([x, y, w, h], fn, gg = g) => { gg.save(); gg.beginPath(); gg.rect(x, y, w, h); gg.clip(); gg.translate(x + w / 2, y + h / 2); gg.rotate(Math.PI / 2); gg.scale(w / 160, w / 160); fn(gg); gg.restore(); };
    card(SHEET.card, () => {
      g.fillStyle = CREAM; g.fillRect(-64, -81, 128, 162); g.fillStyle = S.dd; rr(g, -55, -72, 110, 144, 8); g.fill(); g.save(); rr(g, -55, -72, 110, 144, 8); g.clip(); K.vgrad(g, 0, 0, [[0, S.m], [1, S.m]]);
      const q = g.createLinearGradient(0, -72, 0, 72); q.addColorStop(0, S.m); q.addColorStop(1, S.d); g.fillStyle = q; g.fillRect(-55, -72, 110, 144); g.strokeStyle = K.hex(S.dd, 0.55); g.lineWidth = 5; for (let i = -8; i <= 8; i++) { K.line(g, [[i * 22 - 90, -90], [i * 22 + 90, 90]], K.hex(S.dd, 0.3), 5); K.line(g, [[i * 22 + 90, -90], [i * 22 - 90, 90]], K.hex(S.dd, 0.3), 5); } g.restore();
      g.lineWidth = 2; g.strokeStyle = K.hex(CREAM, 0.7); rr(g, -49, -66, 98, 132, 5); g.stroke(); K.oval(g, 0, 1.5, 39, 39, S.ink); K.oval(g, 0, 0, 38, 38, CREAM); K.oval(g, 0, 0, 34, 34, S.dd); emblem(g, em, S, accent, 0, 0, 25, { rim: 10, drop: 0 });
    });
    card(SHEET.face, () => {
      g.fillStyle = CREAM; g.fillRect(-64, -81, 128, 162); const q = g.createLinearGradient(0, -72, 0, 72); q.addColorStop(0, S.l); q.addColorStop(1, S.d); g.fillStyle = q; rr(g, -55, -72, 110, 144, 8); g.fill();
      windowArt(g, S, -48, -52, 96, 74, 4, -14); g.lineWidth = 2.5; g.strokeStyle = CREAM; rr(g, -48, -52, 96, 74, 4); g.stroke(); emblem(g, em, S, accent, 0, -15, 31, { rim: 12 });
      g.fillStyle = CREAM; rr(g, -48, 29, 96, 36, 4); g.fill(); g.fillStyle = K.hex(S.d, 0.5); for (const [i, w] of [[0, 78], [1, 84], [2, 52]]) g.fillRect(-41, 35.5 + i * 9.5, w, 4.4);
      g.fillStyle = CREAM; rr(g, -48, -68, 72, 11, 3); g.fill(); g.fillStyle = S.dd; g.fillRect(-43, -64.5, 46, 4); K.oval(g, 42, -61, 12, 12, S.ink); K.oval(g, 42, -62, 10.5, 10.5, GOLD); K.oval(g, 40, -65, 5, 3.4, K.hex('#ffffff', 0.7));
    });
    card(SHEET.face, () => { f.fillStyle = '#444'; f.fillRect(-48, -52, 96, 74); }, f);
    const px = g.getImageData(0, 0, W, HH), m = f.getImageData(0, 0, W, HH).data; for (let i = 0; i < px.data.length; i += 4) px.data[i + 3] = 128 + Math.round(m[i] / 2); g.putImageData(px, 0, 0);
  });
}
