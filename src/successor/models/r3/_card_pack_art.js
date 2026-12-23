// The Card Pack's printed art: every colour is worked out from the line's one main colour, plus gold and cream that all lines share.
import * as K from '../kit.js';
const { THREE, TAU, clamp, mix } = K;
export const GOLD = '#ffc928', CREAM = '#fff3d6', SNOW = '#f4fbff'; // shared by all lines
const TEAL = '#1fae9c', SKY = '#3a9fe6', LEAF = '#35b04a', ORANGE = '#ff8420', RED = '#e2492f', ROSE = '#ee4f78'; // the third colours

// ---------- the pack lines: [name, main colour, second colour, title, third colour if the picture uses one]
export const LINES = {
  basics: ['Shelf Basics', '#ff8a1c', GOLD, 'BASICS', TEAL], any: ['Toybox Booster', '#8a55e2', GOLD, 'TOYBOX', ROSE], critter: ['Critter', '#2fae55', GOLD, 'CRITTER'], workshop: ['Workshop', '#e65f28', CREAM, 'WORKSHOP', SKY],
  postcard: ['Postcard', '#2f9de4', CREAM, 'POSTCARD', RED], lucky: ['Lucky Dip', '#f2529a', LEAF, 'LUCKY DIP', GOLD], boss: ['Boss', '#d42a40', GOLD, 'BOSS'], deluxe: ['Deluxe', '#f2ae14', CREAM, 'DELUXE', '#c42a56'],
  meadow: ['Wobble Meadows', '#5dbb38', CREAM, 'MEADOWS', SKY], star: ['Starhopper', '#3350b4', GOLD, 'STARS'], realm: ['Emberhold', '#7a48b8', GOLD, 'EMBER', ORANGE], tide: ['Brinebeard Bay', '#18a2a6', CREAM, 'THE BAY', ORANGE],
  gulch: ['Brasswater Gulch', '#bb5230', GOLD, 'GULCH'], gloom: ['Gloomwick', '#5b3c9c', ORANGE, 'GLOOM'], fern: ['Thunderfern', '#2a8c4a', CREAM, 'FERN', ORANGE], volt: ['Voltage City', '#e4329a', GOLD, 'VOLTAGE'],
  champ: ["Champions'", '#e0463a', GOLD, 'CHAMPS', SKY], crumb: ['Crumb Kingdom', '#f0a838', CREAM, 'CRUMBS', ROSE], frost: ['Frostfiddle', '#5fb6ec', SNOW, 'FROST'], fold: ['Paperfold', '#c98f4a', CREAM, 'PAPER', RED],
  dune: ['Sunscript', '#e09c2e', GOLD, 'DUNES', TEAL], stomp: ['Big Stomp', '#7549cc', GOLD, 'STOMP'], carni: ['Cogwork Carnival', '#cc3048', GOLD, 'CARNIVAL'], cloud: ['Cloudcastle', '#4f94e0', GOLD, 'CLOUDS'],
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
export const blend = (a, b, t) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map((q) => Math.round(mix((A >> q) & 255, (B >> q) & 255, t)).toString(16).padStart(2, '0')).join(''); };
// main, light, sun, shade, deep, ink
export const shades = (m) => ({ m, l: tone(m, -0.22), s: tone(m, -0.55), d: tone(m, 0.2), dd: tone(m, 0.46), ink: tone(m, 0.92) });

// ---------- drawing tools. A cover is drawn in units of 100 from its middle with y down, and paints 130 units out each way, so any window can crop it
const pts = (l) => 'M' + l.map((p) => p.map((v) => (+v).toFixed(1)).join(' ')).join('L') + 'Z';
const polar = (n, R, r, rot = -90) => pts([...Array(n * 2)].map((_, i) => { const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; }));
const disc = (x, y, rx, ry = rx, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot); return `M${x - rx * c} ${y - rx * s}A${rx} ${ry} ${rot * 180 / Math.PI} 1 1 ${x + rx * c} ${y + rx * s}A${rx} ${ry} ${rot * 180 / Math.PI} 1 1 ${x - rx * c} ${y - rx * s}Z`; };
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const P = (d) => (d instanceof Path2D ? d : new Path2D(d));
const put = (d, x = 0, y = 0, deg = 0, s = 1, sx = 1) => { const p = new Path2D(); p.addPath(P(d), new DOMMatrix().translate(x, y).rotate(deg).scale(s * sx, s)); return p; };
const both = (...l) => { const p = new Path2D(); for (const q of l) p.addPath(P(q)); return p; };
const flipX = (d) => put(d, 0, 0, 0, 1, -1);
const pair = (d) => both(d, flipX(d));
const gear = (n, R, r) => { const l = []; for (let i = 0; i < n; i++) for (const [o, q] of [[-0.27, r], [-0.17, R], [0.17, R], [0.27, r]]) { const a = (i + o) / n * TAU - Math.PI / 2; l.push([Math.cos(a) * q, Math.sin(a) * q]); } return pts(l); };
// ground or water: a smooth line from left to right, filled down to the foot of the picture
const land = (l) => { let d = `M-130 130L${l[0][0]} ${l[0][1]}`; for (let i = 0; i < l.length - 1; i++) { const a = l[i - 1] || l[i], b = l[i], c = l[i + 1], e = l[i + 2] || c; d += `C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c[0]} ${c[1]}`; } return d + 'L130 130Z'; };
const cloud = (x, y, s = 1) => put(both(disc(-26, -10, 17), disc(-2, -20, 23), disc(24, -11, 18), box(-26, -10, 50, 17)), x, y, 0, s);
const pine = (x, y, s) => put(both(pts([[0, -60], [19, -32], [-19, -32]]), pts([[0, -44], [26, -12], [-26, -12]]), box(-4, -13, 8, 16)), x, y, 0, s);
// a fern frond: a curled stem with leaflets that shrink toward its tip
const frond = (x, y, deg, len, bend) => { const l = [], n = 7; for (let i = 0; i < n; i++) { const t = (i + 0.6) / n, a = bend * t, px = Math.sin(a) * len * t, py = -Math.cos(a * 0.8) * len * t, w = len * 0.44 * (1 - t * 0.8) * Math.min(1, 0.6 + t * 2); for (const s of [-1, 1]) l.push(put(`M0 3C${w * 0.3} ${-w * 0.3} ${w * 0.8} ${-w * 0.28} ${w} 0C${w * 0.7} ${w * 0.16} ${w * 0.3} ${w * 0.2} 0 3Z`, px, py, a * 57 + (s > 0 ? -28 : 208), 1)); if (i === n - 1) l.push(put(`M-3 4L0 ${-len * 0.13}L3 4Z`, px, py, a * 57)); } let d = 'M-3 0'; for (let i = 0; i <= 8; i++) { const t = i / 8, a = bend * t; d += `L${Math.sin(a) * len * t - 3 * (1 - t)} ${-Math.cos(a * 0.8) * len * t}`; } for (let i = 8; i >= 0; i--) { const t = i / 8, a = bend * t; d += `L${Math.sin(a) * len * t + 3 * (1 - t)} ${-Math.cos(a * 0.8) * len * t}`; } return put(both(...l, d + 'Z'), x, y, deg); };
const stampEdge = (w, h) => { let d = `M${-w} ${-h}`; const go = (x, y, dx, dy, len, n) => { const s = len / n; for (let i = 0; i < n; i++) { const a = [x + dx * s * (i + 0.28), y + dy * s * (i + 0.28)], b = [x + dx * s * (i + 0.72), y + dy * s * (i + 0.72)]; d += `L${a[0]} ${a[1]}A${s * 0.22} ${s * 0.22} 0 0 0 ${b[0]} ${b[1]}`; } d += `L${x + dx * len} ${y + dy * len}`; }; go(-w, -h, 1, 0, w * 2, 7); go(w, -h, 0, 1, h * 2, 9); go(w, h, -1, 0, w * 2, 7); go(-w, h, 0, -1, h * 2, 9); return d + 'Z'; };
// the ring passes behind the planet: a closed band left open along its far side
const ringPath = () => { const o = [], i = [], r = -0.32; for (let k = 0; k <= 30; k++) { const a = mix(-0.62, Math.PI + 0.62, k / 30), w = Math.min(1, Math.min(k, 30 - k) / 9); for (const [l, s] of [[o, 1], [i, -1]]) { const R = 100 + s * 11 * w - 6, S = 32 + s * 8 * w, x = Math.cos(a) * R, y = Math.sin(a) * S; l.push([x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]); } } return pts([...o, ...i.reverse()]); };
const ANCHOR = 'M0 -98C15 -98 26 -87 26 -73C26 -62 20 -54 11 -50L11 -34L42 -34L42 -14L11 -14L11 66C36 62 54 46 60 24L42 32L64 -12L96 26L80 24C72 64 40 90 0 98C-40 90 -72 64 -80 24L-96 26L-64 -12L-42 32L-60 24C-54 46 -36 62 -11 66L-11 -14L-42 -14L-42 -34L-11 -34L-11 -50C-20 -54 -26 -62 -26 -73C-26 -87 -15 -98 0 -98ZM0 -86C-7 -86 -13 -80 -13 -73C-13 -66 -7 -60 0 -60C7 -60 13 -66 13 -73C13 -80 7 -86 0 -86Z';

// the pen. f = a flat shape. o = an object: ink line, flat colour, and one crisp shade along its lower right (or wherever dx, dy says)
const LINE = 4.6;
function pen(g, S, A, T) {
  const f = (p, c) => { g.fillStyle = c; g.fill(P(p)); };
  const ink = (p, w = LINE) => { g.strokeStyle = g.fillStyle = S.ink; g.lineWidth = w * 2; p = P(p); g.stroke(p); g.fill(p); };
  const body = (p, c, sh, dx = -11, dy = -11, eo) => { p = P(p); g.fillStyle = c; g.fill(p, eo); if (!sh) return; g.save(); g.clip(p, eo); g.fillStyle = sh; g.fillRect(-300, -300, 600, 600); g.translate(dx, dy); g.fillStyle = c; g.fill(p, eo); g.restore(); };
  const st = (d, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(P(d)); };
  const within = (p, fn) => { g.save(); g.clip(P(p)); fn(); g.restore(); };
  return { g, S, A, T, f, ink, body, st, within, sky: (c) => f(box(-150, -150, 300, 300), c), o: (p, c, sh, dx, dy, eo) => { ink(p); body(p, c, sh, dx, dy, eo); } };
}

// ---------- the 24 covers. `at` = where the emblem stands: x, y, size, lean. sc = the scene behind it, em = the emblem, fg = what stands in front.
// Colours: S = the main colour and its shades, A = the line's second colour, T = its third, plus the cream, snow and gold every line shares
const cDk = tone(CREAM, 0.2), sn = (S, k = 0.24) => blend(SNOW, S.m, k);
const COVER = {
  // a painted wooden star standing on the toy shelf
  basics: { at: [-6, -8, 0.88, -5],
    sc: ({ S, T, f, sky, body }) => { sky(S.d); for (let i = -3; i < 4; i++) f(box(i * 44 - 11, -130, 22, 260), tone(S.m, 0.27)); f(box(-130, 57, 260, 9), S.dd); body(disc(-72, 32, 31), T, tone(T, 0.3)); body(box(56, 10, 60, 60), CREAM, tone(CREAM, 0.25), -10, 0); f(disc(80, 38, 13), S.d); body(pts([[60, 10], [80, -34], [100, 10]]), T, tone(T, 0.3), -14, 0); f(box(-130, 62, 260, 17), S.l); f(box(-130, 75, 260, 5), S.m); f(box(-130, 80, 260, 60), S.dd); f(box(-130, 80, 260, 9), S.ink); },
    em: ({ A, S, ink, body, f, within }) => { const s = 'M0 -98C9 -98 14 -90 18 -80L30 -46C32 -41 35 -39 40 -39L78 -37C98 -36 102 -20 88 -8L60 15C56 18 55 22 56 27L67 64C72 82 58 92 42 82L8 60C3 57 -3 57 -8 60L-42 82C-58 92 -72 82 -67 64L-56 27C-55 22 -56 18 -60 15L-88 -8C-102 -20 -98 -36 -78 -37L-40 -39C-35 -39 -32 -41 -30 -46L-18 -80C-14 -90 -9 -98 0 -98Z'; ink(s); body(s, A, tone(A, 0.3), -9, -10); within(s, () => { const b = 'M-110 -2L110 -34L110 0L-110 32Z'; f(b, tone(A, -0.62)); f('M-110 22L110 -10L110 0L-110 32Z', tone(A, -0.3)); }); f(disc(0, 0, 14), S.d); } },
  // a building block popping out of the toy box
  any: { at: [2, -16, 0.76, -7],
    sc: ({ S, T, f, sky, body, o }) => { sky(S.d); f(box(-130, -130, 260, 78), tone(S.m, 0.34)); o('M-104 60L-112 -36C-112 -44 -108 -48 -100 -48L100 -48C108 -48 112 -44 112 -36L104 60Z', S.dd); f('M-96 60L-102 -36L102 -36L96 60Z', S.ink); o(disc(-64, 16, 33), T, tone(T, 0.3)); f('M-94 4C-78 -6 -52 -6 -34 4L-32 16C-52 6 -78 6 -97 16Z', CREAM); o('M52 60C46 34 58 18 60 2C54 -8 54 -24 68 -26C84 -28 86 -8 78 2C82 20 96 36 90 60Z', CREAM, cDk); f('M60 2L78 2L80 10L58 10Z', T); },
    em: ({ S, A, ink, f }) => { const c = 'M0 -88L80 -46L80 44L0 90L-80 44L-80 -46Z'; ink(c); f(pts([[-80, -46], [0, -2], [0, 90], [-80, 44]]), A); f(pts([[0, -2], [80, -46], [80, 44], [0, 90]]), tone(A, 0.3)); f(pts([[0, -88], [80, -46], [0, -2], [-80, -46]]), CREAM); f(disc(0, -46, 32, 16), S.m); f('M-60 -6L-20 16L-20 58L-60 36Z', S.m); f(pts([[40, -4], [62, 36], [18, 60]]), CREAM); },
    fg: ({ S, A, f, o }) => { o(box(-116, 52, 232, 90), S.m); f(box(-116, 52, 232, 15), S.l); f(box(-116, 67, 232, 6), S.d); f(both(box(-86, 52, 15, 90), box(71, 52, 15, 90)), S.s); o('M-15 58L15 58L15 78C15 88 -15 88 -15 78Z', A, tone(A, 0.3), -8, -6); f(both(disc(0, 70, 4), box(-1.8, 70, 3.6, 10)), S.ink); } },
  // a paw print on the log-slice sign of a woodland track
  critter: { at: [0, -20, 0.57, 8],
    sc: ({ S, A, f, o, sky }) => { sky(S.dd); f(both(box(-108, -130, 20, 230), box(-66, -130, 11, 230), box(60, -130, 13, 230), box(90, -130, 24, 230)), tone(S.m, 0.6)); f(both(disc(-104, -96, 44), disc(-58, -112, 38), disc(104, -98, 46), disc(56, -114, 36), disc(0, -124, 34)), tone(S.m, 0.32)); f(land([[-130, 38], [-70, 30], [0, 44], [70, 28], [130, 38]]), S.d); f(land([[-130, 72], [-50, 56], [40, 62], [130, 46]]), S.l); const w = blend(tone(A, 0.5), S.ink, 0.42), lit = blend(A, S.ink, 0.3); o(box(-10, 40, 20, 100), w, blend(w, S.ink, 0.4), -8, 0); o(disc(0, -20, 73, 71), w); f(disc(0, -20, 65, 63), lit); f(disc(-1, -21, 60, 58), blend(w, S.ink, 0.45)); f(disc(2, -18, 58, 56), w); },
    em: ({ A, ink, body }) => { const a = 'M0 -10C28 -10 38 18 58 40C76 62 62 88 36 84C20 81 12 76 0 76C-12 76 -20 81 -36 84C-62 88 -76 62 -58 40C-38 18 -28 -10 0 -10Z', b = both(disc(-74, -10, 20, 28, -0.35), disc(-30, -56, 21, 31, -0.1), disc(30, -56, 21, 31, 0.1), disc(74, -10, 20, 28, 0.35)); ink(both(a, b), 6); body(a, A, tone(A, 0.3), -9, -12); body(b, A, tone(A, 0.3), -8, -8); },
    fg: ({ S, f }) => { for (const [x, y, s] of [[-92, 104, 1.1], [98, 100, 1]]) { f(both(...[-52, -22, 8, 36].map((a) => put('M-9 0C-13 -26 -7 -48 0 -60C7 -48 13 -26 9 0Z', x, y, a * Math.sign(-x) * -1, s))), S.dd); } } },
  // a gear and spanner on the bench, tools on the pegboard behind
  workshop: { at: [4, -14, 0.7, 10],
    sc: ({ S, f, sky, body }) => { sky(S.m); for (let x = -5; x <= 5; x++) for (let y = -5; y < 3; y++) f(disc(x * 22 + 11, y * 22 + 8, 3), S.d); const h = both(box(-84, -62, 11, 92), box(-93, -86, 27, 26), 'M-68 -86C-54 -86 -44 -76 -42 -60C-50 -68 -58 -70 -68 -68Z'); f(put(h, 4, 5), S.d); f(h, S.dd); const w = both(box(79, -80, 14, 34), pts([[82, -46], [90, -46], [90, 14], [86, 24], [82, 14]])); f(put(w, 4, 5), S.d); f(w, S.dd); body(box(-130, 60, 260, 22), tone(GOLD, -0.1), null); f(box(-130, 77, 260, 6), tone(GOLD, 0.34)); f(box(-130, 82, 260, 50), S.dd); f(both(box(-80, 82, 70, 50), box(10, 82, 70, 50)), S.d); f(both(disc(-45, 98, 6), disc(45, 98, 6)), GOLD); f('M-60 60C-56 56 40 56 62 60Z', S.dd); },
    em: ({ S, T, ink, body, f }) => { const a = gear(8, 98, 74), w = put('M-13 90L-13 -8C-34 -18 -38 -46 -22 -62L-15 -40L0 -34L15 -40L22 -62C38 -46 34 -18 13 -8L13 90C13 104 -13 104 -13 90Z', 4, -8, 34, 1.04); ink(a); body(a, CREAM, cDk); f(disc(0, 0, 46), tone(CREAM, 0.34)); f(disc(3, 4, 40), S.dd); ink(w); body(w, T, tone(T, 0.3), -7, -4); } },
  // a stamp with its postmark on an airmail letter
  postcard: { at: [-6, -14, 0.8, -7],
    sc: ({ S, T, f, sky }) => { sky(S.m); f(both(cloud(-84, -48, 0.95), cloud(-60, 52, 0.8), cloud(88, 34, 1)), S.l); f(box(-130, 74, 260, 60), CREAM); for (let i = -4; i < 5; i++) f(pts([[i * 60 + 12, 74], [i * 60 + 36, 74], [i * 60 + 16, 104], [i * 60 - 8, 104]]), i % 2 ? T : S.d); f(box(-130, 70, 260, 5), S.d); },
    em: ({ S, T, ink, body, f, within }) => { const e = stampEdge(76, 92), w = box(-57, -73, 114, 146); ink(e); body(e, CREAM, cDk, -6, -6); within(w, () => { f(w, S.s); f(disc(24, -30, 21), GOLD); f(pts([[-90, 80], [-20, -28], [44, 80]]), S.m); f(pts([[-20, -28], [44, 80], [-14, 80], [-26, 20], [-12, 2]]), S.d); f(pts([[-20, -28], [-37, -2], [-24, 4], [-16, -4], [-6, -4]]), CREAM); f('M-60 52C-30 34 20 36 60 54L60 80L-60 80Z', T); f('M-60 62C-20 46 30 60 60 74L60 80L-60 80Z', tone(T, 0.28)); }); },
    fg: ({ S, st }) => { const c = S.ink; st(both(disc(62, -64, 28), disc(62, -64, 17)), c, 4.2); st('M36 -50C26 -56 20 -42 10 -48C0 -54 -6 -40 -16 -46M40 -38C30 -44 24 -30 14 -36C4 -42 -2 -28 -12 -34', c, 4.2); } },
  // a four-leaf clover coming up out of the lucky dip tub
  lucky: { at: [0, -28, 0.76, 0],
    sc: ({ S, T, f, sky, o }) => { sky(tone(S.m, 0.12)); f(both(...[-104, -52, 0, 52, 104].flatMap((x, i) => [disc(x, -70 + (i % 2) * 44, 9), disc(x, 18 + (i % 2) * 44, 9)])), tone(S.m, 0.26)); o(put(box(-22, -40, 44, 60), -72, 44, -14), CREAM, cDk); f(put(both(box(-5, -40, 10, 60), box(-22, -20, 44, 9)), -72, 44, -14), T); o(put(box(-20, -36, 40, 60), 76, 48, 16), T, tone(T, 0.3)); f(put(both(box(-5, -36, 10, 60), box(-20, -20, 40, 9)), 76, 48, 16), CREAM); },
    em: ({ A, ink, body, f }) => { const h = 'M0 -13C-10 -26 -44 -36 -44 -66C-44 -92 -12 -96 0 -74C12 -96 44 -92 44 -66C44 -36 10 -26 0 -13Z', l = [45, 135, 225, 315], st = 'M-3 8L3 8C4 40 10 80 8 130L-8 130C-4 80 -3 40 -3 8Z'; ink(st); f(st, tone(A, 0.3)); ink(both(...l.map((a) => put(h, 0, 0, a, 1.05)))); for (const a of l) { const p = put(h, 0, 0, a, 1.05); body(p, A, tone(A, 0.28), -9, -9); f(put('M0 -34L-24 -64L-15 -69L0 -50L15 -69L24 -64Z', 0, 0, a, 1.05), tone(A, -0.5)); } },
    fg: ({ S, T, f, o, within }) => { const b = 'M-104 58L104 58L90 140L-90 140Z'; o(b, CREAM); within(b, () => { for (let i = -3; i < 4; i++) f(pts([[i * 44 - 11, 50], [i * 44 + 11, 50], [i * 38 + 10, 140], [i * 38 - 10, 140]]), S.d); f(box(-130, 58, 260, 12), tone(S.m, 0.46)); }); o('M-112 48C-112 42 112 42 112 48L112 62C112 68 -112 68 -112 62Z', T, tone(T, 0.28), 0, -9); } },
  // the horned helm in front of a spiked fortress
  boss: { at: [0, -4, 0.9, 0],
    sc: ({ S, f, sky }) => { sky(S.m); f(pts([[-130, 40], [-100, -10], [-74, 26], [-40, -34], [0, 30], [44, -40], [78, 22], [104, -16], [130, 30], [130, 130], [-130, 130]]), S.d); const t = both(pts([[-122, 130], [-118, -26], [-104, -84], [-90, -26], [-86, 130]]), pts([[-82, 130], [-78, 16], [-70, -28], [-62, 16], [-58, 130]])); f(pair(t), S.dd); f(pair(both(pts([[-109, -14], [-104, -26], [-99, -14], [-99, 4], [-109, 4]]), pts([[-73, 32], [-70, 24], [-67, 32], [-67, 44], [-73, 44]]))), GOLD); f(pts([[-130, 74], [-60, 62], [0, 70], [60, 62], [130, 74], [130, 130], [-130, 130]]), S.ink); },
    em: ({ S, A, ink, body, f, within }) => { const h = 'M-46 -44L-60 -10C-92 -14 -106 -52 -92 -100C-84 -72 -72 -56 -46 -44Z', m = pts([[0, -80], [42, -62], [62, -18], [58, 42], [30, 84], [0, 98], [-30, 84], [-58, 42], [-62, -18], [-42, -62]]), dk = tone(A, 0.3), dd = tone(A, 0.55); ink(both(pair(h), m)); body(pair(h), CREAM); f('M46 -44L60 -10C92 -14 106 -52 92 -100C94 -58 84 -34 54 -26Z', cDk); f('M-60 -10C-92 -14 -106 -52 -92 -100C-94 -56 -78 -32 -53 -27Z', cDk); within(m, () => { f(box(-100, -100, 100, 220), A); f(box(0, -100, 100, 220), dk); f(pts([[-42, -62], [-62, -18], [-30, -8], [-14, -70]]), tone(A, -0.5)); f(pts([[62, -18], [58, 42], [30, 84], [34, 30]]), dd); f(pts([[-58, 42], [-30, 84], [0, 98], [0, 86], [-26, 70], [-44, 36]]), dk); f(pts([[30, 84], [0, 98], [0, 86], [26, 70], [44, 36], [58, 42]]), dd); }); const eye = pts([[-54, -8], [-10, 12], [-10, 30], [-22, 30], [-50, 16]]); f(pair(eye), S.ink); f(pair(pts([[-44, 4], [-18, 16], [-18, 22], [-40, 13]])), tone(S.m, -0.3)); f(both(box(-4.5, 46, 9, 36), box(-25, 44, 9, 28), box(16, 44, 9, 28)), S.ink); const c = pts([[-12, -90], [12, -90], [9, -6], [0, 8], [-9, -6]]); ink(c, 3); f(c, CREAM); f(pts([[0, -90], [12, -90], [9, -6], [0, 8]]), cDk); } },
  // the big gem on a velvet cushion
  deluxe: { at: [0, -24, 0.78, 0],
    sc: ({ S, T, f, sky }) => { sky(tone(T, 0.34)); const c = 'M-130 -130L-46 -130C-50 -70 -66 -20 -100 10C-92 50 -90 90 -92 130L-130 130Z'; f(pair(c), tone(T, -0.12)); f(pair(both('M-74 -130L-62 -130C-66 -70 -80 -24 -104 2C-90 -40 -78 -80 -74 -130Z', 'M-112 20C-104 60 -104 100 -104 130L-114 130C-112 90 -114 50 -118 20Z')), tone(T, 0.24)); f(pair('M-130 4L-90 0C-86 6 -88 14 -94 18L-130 22Z'), S.m); f(box(-130, 84, 260, 60), tone(T, 0.6)); },
    em: ({ S, ink, f }) => { ink(pts([[-54, -66], [54, -66], [96, -18], [0, 90], [-96, -18]])); f(pts([[-54, -66], [-96, -18], [-44, -18]]), tone(S.m, -0.7)); f(pts([[-54, -66], [54, -66], [44, -18], [-44, -18]]), '#ffffff'); f(pts([[-54, -66], [0, -66], [-44, -18]]), CREAM); f(pts([[54, -66], [96, -18], [44, -18]]), S.m); f(pts([[54, -66], [0, -66], [44, -18]]), tone(S.m, -0.75)); f(pts([[-96, -18], [-44, -18], [0, 90]]), CREAM); f(pts([[-44, -18], [44, -18], [0, 90]]), tone(S.m, -0.5)); f(pts([[44, -18], [96, -18], [0, 90]]), S.d); f(pts([[-44, -18], [0, -18], [0, 90]]), '#ffffff'); },
    fg: ({ S, o, f }) => { const c = 'M-80 46C-52 26 -18 30 0 38C18 30 52 26 80 46C71 60 71 74 80 90C46 102 -46 102 -80 90C-71 74 -71 60 -80 46Z'; o(c, S.m, tone(S.m, 0.3), 0, -16); f(pair('M-78 48C-62 52 -48 58 -38 68C-54 64 -68 58 -78 48Z'), S.d); o(both(disc(-82, 46, 7), disc(82, 46, 7), disc(-82, 91, 7), disc(82, 91, 7)), CREAM); } },
  // one tall daisy on the meadow hills
  meadow: { at: [2, -26, 0.72, 0],
    sc: ({ S, T, f, sky, o }) => { sky(T); f(both(cloud(-78, -50, 0.8), cloud(84, -20, 0.74)), SNOW); f(land([[-130, 20], [-76, 4], [-10, 34], [60, 14], [130, 30]]), tone(S.m, -0.34)); f(land([[-130, 34], [-60, 40], [10, 58], [80, 34], [130, 24]]), S.m); f(land([[-130, 66], [-30, 60], [50, 80], [130, 60]]), tone(S.m, 0.18)); f(both(disc(-80, 84, 7), disc(74, 90, 7), disc(-44, 98, 5)), CREAM); o(both('M-2 0L8 0C10 40 4 70 8 130L-8 130C-6 70 -1 40 -2 0Z'), S.d); o('M2 78C-8 48 -40 38 -62 46C-54 72 -24 88 2 78Z', S.l, S.d, -2, -12); o('M2 90C10 58 42 46 66 52C58 82 30 98 2 90Z', S.l, S.d, -2, -12); },
    em: ({ ink, body, f }) => { const q = 'M0 -20C-22 -44 -28 -98 0 -100C28 -98 22 -44 0 -20Z', l = [...Array(9)].map((_, i) => put(q, 0, 0, i * 40)); ink(both(...l)); for (const p of l) { ink(p, 1.3); body(p, CREAM, cDk, -7, -7); } ink(disc(0, 0, 31), 3); body(disc(0, 0, 31), GOLD, tone(GOLD, 0.3), -8, -9); f(disc(-10, -11, 6), tone(GOLD, -0.6)); } },
  // a ringed planet rising over a cratered moon
  star: { at: [2, -20, 0.86, 0],
    sc: ({ S, f, sky }) => { sky(tone(S.m, 0.5)); f('M-130 -20C-60 -80 20 -60 130 -130L130 -70C50 -10 -40 -20 -130 50Z', tone(S.m, 0.3)); f(both(put(polar(4, 15, 4), -80, -66), put(polar(4, 11, 3), 84, -78), put(polar(4, 9, 3), 88, 34), disc(-92, 8, 3.5), disc(44, -88, 3), disc(-38, -86, 3)), CREAM); f(disc(-24, 196, 140), S.l); f(disc(-16, 206, 140), S.m); f(both(disc(-66, 84, 19, 8), disc(32, 82, 13, 6), disc(-14, 100, 11, 4.5)), S.d); },
    em: ({ A, ink, f, within }) => { const b = disc(0, 0, 68), r = ringPath(), dk = tone(A, 0.3); ink(both(b, r)); f(b, A); within(b, () => { f('M-80 -40C-30 -22 30 -36 80 -58L80 -34C30 -12 -30 -2 -80 -18Z', dk); f('M-80 22C-30 36 30 22 80 0L80 80L-80 80Z', dk); f('M40 -70C62 -20 50 40 -14 72L90 90L90 -70Z', tone(A, 0.5)); f('M44 -70C62 -20 50 40 -10 72L90 90L90 -70Z', tone(A, 0.42)); }); ink(r, 3); f(r, CREAM); within(r, () => f('M20 40L120 -90L130 60L20 90Z', cDk)); } },
  // the ember shield before the hold at dusk
  realm: { at: [0, -4, 0.76, 0],
    sc: ({ S, T, f, sky }) => { sky(tone(S.m, -0.3)); f(land([[-130, -4], [-40, -30], [40, -12], [130, -34]]), S.l); const t = both(box(-106, -52, 42, 190), box(-112, -66, 12, 18), box(-91, -66, 12, 18), box(-70, -66, 12, 18), box(-112, -54, 54, 10)); f(pair(t), S.dd); f(pair(both('M-90 -18C-90 -30 -76 -30 -76 -18L-76 2L-90 2Z', 'M-90 34C-90 22 -76 22 -76 34L-76 54L-90 54Z')), T); f(box(-70, 22, 140, 100), S.d); f(both(...[-66, -38, -10, 18, 46].map((x) => box(x, 10, 18, 14))), S.d); f(land([[-130, 78], [-50, 66], [50, 70], [130, 80]]), S.ink); },
    em: ({ S, A, T, ink, body, f, within }) => { const o = 'M0 -100C24 -84 54 -78 86 -78C90 -6 66 64 0 102C-66 64 -90 -6 -86 -78C-54 -78 -24 -84 0 -100Z', i = 'M0 -76C20 -64 42 -59 65 -58C67 -2 48 48 0 78C-48 48 -67 -2 -65 -58C-42 -59 -20 -64 0 -76Z'; ink(o); f(o, A); within(o, () => f(box(0, -110, 110, 220), tone(A, 0.3))); f(i, S.dd); within(i, () => f(box(0, -110, 110, 220), tone(S.m, 0.62))); f('M6 -60C12 -30 42 -14 38 22C36 46 18 60 0 60C-20 60 -38 46 -38 20C-38 2 -28 -6 -24 -26C-16 -20 -12 -12 -10 -4C0 -18 8 -38 6 -60Z', T); f('M4 -4C6 14 20 22 18 38C16 50 8 54 0 54C-10 54 -18 47 -17 36C-15 24 0 14 4 -4Z', tone(GOLD, -0.4)); } },
  // the anchor dropped on the floor of the bay
  tide: { at: [-2, -8, 0.82, 14],
    sc: ({ S, T, f, st, sky }) => { sky(S.m); f('M-130 -130L130 -130L130 -66C112 -52 96 -52 78 -66C60 -52 44 -52 26 -66C8 -52 -8 -52 -26 -66C-44 -52 -60 -52 -78 -66C-96 -52 -112 -52 -130 -66Z', S.s); f(land([[-130, 34], [-80, 20], [-30, 46], [40, 40], [90, 12], [130, 22]]), S.d); f(land([[-130, 70], [-50, 62], [40, 72], [130, 58]]), tone(GOLD, -0.35)); f(land([[-130, 92], [-40, 82], [50, 96], [130, 84]]), tone(GOLD, 0.02)); f(both('M78 74C62 50 84 40 74 12C94 36 84 52 94 74Z', 'M98 72C92 50 108 40 102 22C118 40 110 56 114 72Z'), S.dd); const fish = 'M-22 0C-12 -14 8 -14 18 -3L32 -12L30 12L18 3C8 14 -12 14 -22 0Z'; f(put(fish, -66, -38, 0, 0.9), T); f(put(fish, 74, -24, 0, 0.7, -1), T); f(both(disc(-76, -41, 2.6), disc(83, -26, 2.2)), S.ink); st('M18 -84C44 -92 34 -110 60 -140', S.ink, 16); st('M18 -84C44 -92 34 -110 60 -140', GOLD, 8); },
    em: ({ ink, body }) => { ink(ANCHOR); body(ANCHOR, CREAM, cDk, -6, -7, 'evenodd'); },
    fg: ({ f }) => f('M-60 78C-40 60 -20 62 0 64C24 62 42 64 60 80C30 90 -30 90 -60 78Z', tone(GOLD, -0.35)) },
  // the sun going down inside a lucky horseshoe
  gulch: { at: [0, -10, 0.92, 0],
    sc: ({ S, f, sky, st }) => { sky(tone(S.m, 0.42)); f(box(-130, -40, 260, 100), tone(S.m, 0.2)); f(disc(0, 22, 32), CREAM); const a = pts([[-130, 56], [-130, -34], [-84, -34], [-78, -8], [-66, -4], [-58, 56]]); f(a, S.l); f(pts([[-130, 56], [-130, -34], [-116, -34], [-104, 8], [-96, 56]]), tone(S.m, -0.05)); f(pts([[130, 56], [130, -18], [92, -18], [86, 4], [72, 8], [60, 56]]), S.l); f(pts([[130, 56], [130, -18], [110, -18], [106, 16], [94, 24], [88, 56]]), tone(S.m, 0.1)); f(land([[-130, 50], [130, 50]]), tone(GOLD, 0.2)); f(land([[-130, 74], [-30, 64], [50, 78], [130, 66]]), tone(S.m, 0.02)); f(box(-130, 48, 260, 4), tone(S.m, 0.5)); },
    em: ({ S, A, ink, body, f }) => { const s = 'M-32 90L-70 90L-62 62C-96 30 -100 -22 -76 -58C-56 -86 -28 -98 0 -98C28 -98 56 -86 76 -58C100 -22 96 30 62 62L70 90L32 90L24 58C50 30 52 -8 40 -32C30 -48 16 -54 0 -54C-16 -54 -30 -48 -40 -32C-52 -8 -50 30 -24 58Z'; ink(s); body(s, A, tone(A, 0.3), -9, -8); f(both(...[[-62, 26], [-69, -14], [-50, -52], [50, -52], [69, -14], [62, 26]].map(([x, y]) => disc(x, y, 7))), S.ink); } },
  // a lantern pumpkin under a full moon
  gloom: { at: [-4, 20, 0.74, 0],
    sc: ({ S, f, sky, st }) => { sky(tone(S.m, 0.42)); f(disc(26, -34, 58), tone(CREAM, -0.2)); f(disc(8, -52, 9), cDk); f(disc(48, -40, 7), cDk); f('M130 -130L130 60L112 60C112 10 108 -20 92 -44C76 -54 60 -56 46 -72C62 -64 78 -64 90 -58C88 -76 80 -88 78 -104C90 -90 98 -74 104 -60C110 -80 112 -100 110 -130Z', S.ink); f('M-104 -56C-92 -68 -84 -66 -78 -58C-72 -66 -64 -68 -52 -56C-62 -58 -66 -54 -68 -48C-74 -52 -82 -52 -88 -48C-90 -54 -94 -58 -104 -56Z', S.ink); f(land([[-130, 26], [-50, 40], [40, 24], [130, 40]]), S.d); f(both(box(-130, 36, 260, 8), ...[-116, -92, -68, 70, 94, 118].map((x) => pts([[x - 8, 80], [x - 8, 22], [x, 10], [x + 8, 22], [x + 8, 80]]))), S.ink); f(land([[-130, 74], [0, 68], [130, 74]]), tone(S.m, 0.3)); },
    em: ({ S, A, ink, body, f }) => { const w = disc(0, 14, 96, 74), d = tone(A, 0.24), st = 'M-12 -56C-14 -78 -6 -94 14 -100L27 -84C14 -78 11 -70 14 -56Z'; ink(both(w, st)); f(st, tone(LEAF, 0.1)); body(w, A, tone(A, 0.34), -10, -10); f(both('M-30 -54C-62 -30 -62 58 -30 82C-44 50 -44 -20 -30 -54Z', 'M30 -54C62 -30 62 58 30 82C44 50 44 -20 30 -54Z', 'M-72 -30C-92 0 -92 34 -70 62C-78 30 -78 -4 -72 -30Z'), d); f(both('M-56 0L-22 -24L-18 10Z', 'M56 0L22 -24L18 10Z', 'M-62 28C-40 40 -30 36 -20 34L-14 48L-2 37L10 37L16 50L24 34C36 36 46 36 62 28C54 62 28 74 0 74C-28 74 -54 62 -62 28Z'), S.ink); f(both('M-46 0L-27 -13L-25 5Z', 'M46 0L27 -13L25 5Z', 'M-46 44C-24 52 24 52 46 44C38 62 18 68 0 68C-18 68 -38 62 -46 44Z'), GOLD); } },
  // an egg about to hatch, in the ferns below the volcano
  fern: { at: [16, 14, 0.74, 6],
    sc: ({ S, T, f, sky }) => { sky(tone(S.m, -0.62)); f(both(cloud(-28, -74, 0.8), cloud(4, -92, 1)), CREAM); f(put(both(pts([[-130, 130], [-66, -6], [-28, -62], [-12, -56], [4, -62], [20, -57], [60, -6], [130, 130]])), -34, 0), S.l); f(put(pts([[20, -57], [60, -6], [130, 130], [40, 130], [22, 0]]), -34, 0), S.m); f(put(pts([[-28, -62], [-12, -56], [4, -62], [20, -57], [28, -46], [16, -28], [6, -42], [-6, -14], [-16, -38], [-37, -47]]), -34, 0), T); f(land([[-130, 44], [-60, 52], [60, 50], [130, 40]]), S.d); f(both(frond(-40, 100, -24, 130, -0.7), frond(74, 104, 14, 190, 0.5), frond(-40, 104, -62, 110, -0.4), frond(70, 104, 62, 110, 0.4)), S.dd); },
    em: ({ S, T, ink, body, f, within }) => { const e = 'M0 -98C42 -98 76 -30 76 22C76 68 42 96 0 96C-42 96 -76 68 -76 22C-76 -30 -42 -98 0 -98Z', z = (y, h) => { const l = []; for (let i = 0; i <= 8; i++) l.push([-88 + i * 22, y + (i % 2 ? -12 : 12) + Math.abs(i - 4) * -2]); return pts([...l, ...l.slice().reverse().map(([x, q]) => [x, q + h])]); }; ink(e); body(e, CREAM, cDk, -13, -8); within(e, () => { const b = both(z(2, 19), z(48, 19)); f(b, T); within(b, () => f('M56 -90C74 -20 72 60 18 100L100 110L100 -90Z', tone(T, 0.28))); }); f(pts([[-4, -99], [10, -78], [-8, -64], [12, -48], [2, -28], [22, -50], [8, -64], [30, -78], [22, -92]]), S.ink); },
    fg: ({ S, f }) => { f(both(frond(-104, 112, 44, 104, 0.6), frond(-58, 124, -10, 74, -0.6), frond(112, 118, -46, 96, -0.6), frond(28, 128, 64, 60, 0.3)), S.l); } },
  // a bolt coming down on the city at night
  volt: { at: [0, -8, 0.94, 0],
    sc: ({ S, f, sky }) => { sky(tone(S.m, 0.5)); f(box(-130, -34, 260, 170), tone(S.m, 0.28)); f(box(-130, 14, 260, 130), S.m); f(both(box(-122, -28, 30, 160), box(-88, 2, 26, 130), box(-56, -14, 18, 130), box(48, -4, 24, 130), box(76, -44, 26, 170), box(106, -10, 26, 130), box(87, -62, 4, 20)), S.dd); const w = []; for (const [x, y, n, m] of [[-116, -20, 2, 6], [-83, 10, 2, 4], [81, -36, 2, 7], [53, 6, 2, 4]]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if ((i * 3 + j * 5 + x) % 4) w.push(box(x + i * 11, y + j * 12, 6, 7)); f(both(...w), GOLD); f(both(box(-130, 58, 48, 80), box(-76, 70, 40, 60), box(-30, 78, 60, 60), box(36, 66, 36, 70), box(80, 54, 50, 80)), S.ink); },
    em: ({ A, ink, f, within }) => { const b = pts([[30, -100], [-60, 12], [-12, 12], [-30, 100], [64, -26], [14, -26]]); ink(b, 7); f(b, A); within(b, () => { f(pts([[30, -100], [14, -26], [64, -26], [-30, 100], [-14, 30], [30, -14], [-8, -14]]), tone(A, 0.26)); }); } },
  // the cup on the winner's step
  champ: { at: [0, -16, 0.73, 0],
    sc: ({ S, T, f, st, sky, o }) => { sky(S.m); f('M-130 -26C-60 6 60 6 130 -26L130 60L-130 60Z', S.d); for (let r = 0; r < 3; r++) for (let i = -7; i <= 7; i++) f(disc(i * 18 + (r % 2) * 9, 4 + r * 16 - (i * 18) ** 2 / 560, 5), (i * 7 + r * 5) % 3 ? S.dd : tone(S.m, -0.3)); st('M-130 -84C-60 -58 60 -58 130 -84', S.ink, 4); for (let i = -4; i <= 4; i++) { const x = i * 28, y = -65 - (x / 130) ** 2 * 19; f(pts([[x - 11, y], [x + 11, y], [x, y + 24]]), i % 2 ? CREAM : T); } f(box(-130, 60, 260, 80), tone(S.m, 0.62)); o(box(-112, 74, 224, 60), CREAM); f(box(-112, 84, 224, 60), cDk); o(box(-54, 50, 108, 90), CREAM); f(box(-54, 61, 108, 90), T); f(box(24, 61, 30, 90), tone(T, 0.28)); },
    em: ({ S, A, ink, body, f, within }) => { const h = 'M-54 -76L-96 -76C-98 -34 -78 -4 -38 0L-42 -19C-64 -25 -76 -40 -78 -59L-52 -59Z', c = 'M-60 -92L60 -92C60 -32 46 6 14 22L14 50L34 62L40 90L-40 90L-34 62L-14 50L-14 22C-46 6 -60 -32 -60 -92Z'; ink(both(pair(h), c)); f(pair(h), tone(A, 0.3)); ink(c, 2.5); f(c, A); within(c, () => { f('M22 -100L70 -100L70 100L8 100L8 20C28 -10 26 -50 22 -100Z', tone(A, 0.3)); f(box(-70, -96, 140, 15), tone(A, -0.55)); f(box(22, -96, 60, 15), A); }); f('M-60 -72L60 -72L55 -52L-55 -52Z', S.m); f('M22 -72L60 -72L55 -52L24 -52Z', S.d); } },
  // a cupcake on the tea table, icing running down from above
  crumb: { at: [0, -4, 0.8, 0],
    sc: ({ S, T, f, sky }) => { sky(S.m); for (let i = -3; i < 4; i++) f(box(i * 44 - 11, -130, 22, 260), tone(S.m, 0.1)); f('M-130 -130L130 -130L130 -58C130 -44 112 -44 112 -58C112 -70 98 -70 98 -58L98 -30C98 -14 78 -14 78 -30L78 -60C78 -72 62 -72 62 -60C62 -48 42 -48 42 -62C42 -74 -30 -74 -32 -62C-32 -46 -52 -46 -52 -60C-52 -72 -66 -72 -66 -60L-66 -16C-66 0 -88 0 -88 -16L-88 -58C-88 -70 -102 -70 -102 -58C-102 -42 -130 -42 -130 -58Z', T); f(box(-130, 54, 260, 80), CREAM); for (let i = -4; i < 5; i++) f(disc(i * 32, 80, 16, 14), T); f(box(-130, 54, 260, 26), CREAM); f(box(-130, 60, 260, 6), T); f(box(-130, 94, 260, 40), tone(S.m, 0.4)); f(both(...[...Array(9)].map((_, i) => disc((i - 4) * 32, 94, 15, 8))), tone(S.m, 0.4)); f(disc(4, 72, 66, 9), cDk); },
    em: ({ S, T, ink, body, f }) => { const c = 'M-60 12L60 12L44 88C42 94 -42 94 -44 88Z', i = 'M-64 28C-92 20 -88 -16 -58 -18C-64 -42 -44 -54 -28 -50C-26 -74 26 -74 28 -50C44 -54 64 -42 58 -18C88 -16 92 20 64 28C46 36 32 20 16 30C6 36 -6 36 -16 30C-32 20 -46 36 -64 28Z', ch = disc(2, -76, 19); ink(both(c, i, ch)); f(c, tone(S.m, 0.2)); f(both('M-42 16L-26 16L-20 93L-32 92Z', 'M-8 16L8 16L6 94L-6 94Z', 'M42 16L26 16L20 93L32 92Z'), tone(S.m, 0.42)); ink(i, 3); body(i, CREAM, cDk, -6, -12); f('M-58 -18C-36 -8 -16 -10 -2 -16C-14 -2 -40 2 -58 -18ZM58 -18C40 -20 28 -28 18 -36C28 -36 48 -32 58 -18Z', cDk); ink(ch, 3); body(ch, T, tone(T, 0.3), -6, -6); } },
  // one great snowflake over a snowy wood
  frost: { at: [0, -20, 0.76, 0],
    sc: ({ S, f, sky }) => { sky(tone(S.m, 0.62)); f(land([[-130, 10], [-60, -8], [10, 20], [80, -4], [130, 14]]), tone(S.m, 0.4)); f(both(pine(-92, 62, 1.35), pine(-56, 60, 0.85), pine(88, 58, 1.5), pine(52, 62, 0.8)), S.d); for (const [x, y, s] of [[-92, 62, 1.35], [88, 58, 1.5]]) f(put('M0 -60L11 -44L3 -40L-3 -45L-10 -42Z', x, y, 0, s), SNOW); f(land([[-130, 58], [-60, 48], [20, 66], [130, 50]]), SNOW); f(land([[-130, 88], [-30, 74], [60, 88], [130, 70]]), blend(SNOW, S.m, 0.38)); f(both(disc(-88, -58, 4), disc(90, -66, 4), disc(-106, -14, 3), disc(104, -22, 3), disc(66, -88, 3)), SNOW); },
    em: ({ S, ink, f }) => { const arm = 'M-8 0L-8 -36L-31 -56L-21 -67L-8 -55L-8 -92L0 -100L8 -92L8 -55L21 -67L31 -56L8 -36L8 0Z', l = [0, 60, 120, 180, 240, 300].map((a) => put(arm, 0, 0, a)), h = put(polar(6, 30, 26), 0, 0); ink(both(...l, h), 6); f(both(...l, h), SNOW); for (const [i, p] of l.entries()) if (i > 1 && i < 5) f(p, blend(SNOW, S.m, 0.32)); f(h, SNOW); f(polar(6, 17, 14.7), S.m); } },
  // a folded crane crossing a paper sun
  fold: { at: [2, -4, 0.87, 0],
    sc: ({ S, T, f, sky }) => { sky(S.m); f(pts([[-130, -130], [20, -130], [-130, 20]]), tone(S.m, 0.12)); f(pts([[130, -130], [130, 0], [40, -130]]), tone(S.m, 0.12)); f(disc(4, -16, 66), T); f(pts([[-130, 60], [-86, 14], [-56, 48], [-20, 30], [26, 70], [74, 20], [130, 66], [130, 130], [-130, 130]]), S.dd); f(pts([[-130, 60], [-86, 14], [-74, 80], [-130, 100]]), S.d); f(pts([[26, 70], [74, 20], [66, 90], [20, 96]]), S.d); f(pts([[-130, 96], [-50, 66], [10, 96], [70, 74], [130, 98], [130, 130], [-130, 130]]), tone(S.m, -0.3)); f(pts([[-50, 66], [10, 96], [70, 74], [80, 130], [-40, 130]]), S.l); },
    em: ({ S, ink, f, g }) => { const l = [[[[2, 26], [58, -78], [42, 34]], 0.5], [[[8, 40], [98, -26], [40, 56]], 0.28], [[[-46, 42], [-76, -46], [-62, -52], [-14, 26]], 0.05], [[[-76, -46], [-62, -52], [-56, -36], [-102, -22]], 0.32], [[[-50, 38], [-4, 22], [46, 46], [2, 76]], 0.2], [[[-30, 32], [-2, -100], [36, 40], [4, 52]], 0]]; ink(both(...l.map((q) => pts(q[0]))), 5); for (const [q, k] of l) { const p = P(pts(q)); g.strokeStyle = S.ink; g.lineWidth = 2.6; g.stroke(p); f(p, k ? blend(CREAM, S.d, k) : CREAM); } f(pts([[-2, -100], [36, 40], [4, 52]]), blend(CREAM, S.d, 0.22)); f(pts([[46, 46], [2, 76], [2, 52]]), blend(CREAM, S.d, 0.42)); } },
  // the sun of the dunes behind a pyramid
  dune: { at: [14, -30, 0.7, 0],
    sc: ({ S, T, f, sky }) => { sky(T); f(land([[-130, 22], [-70, 10], [0, 26], [70, 8], [130, 20]]), tone(S.m, -0.5)); },
    em: ({ S, A, ink, body, f }) => { const r = both(...[...Array(12)].map((_, i) => put(i % 2 ? 'M-9 -62L9 -62L0 -84Z' : 'M-13 -61L13 -61L0 -100Z', 0, 0, i * 30))), c = disc(0, 0, 52); ink(both(r, c)); f(r, A); body(c, A, tone(A, 0.28), -9, -9); f(disc(0, 0, 35), CREAM); body(disc(0, 0, 24), S.m, S.d, -6, -6); },
    fg: ({ S, f, o }) => { f(pts([[-6, 90], [46, 26], [98, 90]]), S.l); f(pts([[46, 26], [98, 90], [58, 90]]), S.d); o(pts([[-122, 90], [-46, -4], [30, 90]]), tone(S.m, -0.5)); f(pts([[-46, -4], [30, 90], [-28, 90]]), S.d); f(land([[-130, 58], [-70, 50], [0, 70], [60, 62], [130, 42]]), S.m); f(land([[-130, 90], [-40, 72], [40, 80], [130, 62]]), tone(S.m, 0.2)); f(both('M78 72C76 48 82 30 76 12L83 10C90 30 86 52 90 72Z', ...[-100, -55, -10, 40, 85].map((a) => put('M0 0C10 -14 30 -14 42 4C28 0 12 4 0 0Z', 79, 12, a - 20, 0.8))), S.ink); } },
  // the foot comes down
  stomp: { at: [0, -10, 0.86, 0],
    sc: ({ S, f, sky }) => { sky(tone(S.m, -0.42)); f(land([[-130, 24], [-70, -6], [-10, 20], [60, -14], [130, 16]]), S.l); const t = both(box(-4, -14, 8, 18), disc(0, -28, 18)); f(both(put(t, -92, 40, -24, 1.1), put(t, 96, 36, 22, 1)), S.d); f(land([[-130, 62], [130, 62]]), S.dd); f(both(pts([[-30, 70], [-60, 80], [-72, 74], [-112, 96], [-70, 84], [-60, 92], [-24, 80]]), pts([[30, 70], [58, 80], [70, 74], [114, 98], [68, 86], [58, 92], [24, 82]]), pts([[-8, 78], [-16, 92], [-6, 98], [-14, 130], [6, 98], [-2, 92], [10, 78]])), S.ink); },
    em: ({ A, ink, body, f }) => { const leg = 'M-40 -190C-40 -90 -46 -40 -52 6C-54 26 -30 40 0 40C30 40 54 26 52 6C46 -40 40 -90 40 -190Z', side = 'M-34 -4C-66 -8 -96 14 -96 42C-96 66 -82 76 -62 76C-40 76 -22 64 -20 40Z', mid = 'M0 2C28 2 38 24 38 46C38 72 22 86 0 86C-22 86 -38 72 -38 46C-38 24 -28 2 0 2Z', cl = 'M-13 60C-6 52 6 52 13 60C12 78 6 90 0 96C-6 90 -12 78 -13 60Z', dk = tone(A, 0.3); ink(both(leg, pair(side), mid)); body(leg, A, dk, -22, 0); f(both('M-44 -52C-20 -44 6 -46 20 -50C4 -36 -24 -36 -44 -52Z', 'M-42 -78C-20 -70 6 -72 18 -76C2 -62 -24 -62 -42 -78Z'), dk); body(side, A, dk, -2, -16); body(flipX(side), A, dk, -12, -12); ink(mid, 3.4); body(mid, A, dk, -8, -12); const c = both(put(cl, 0, 2, 0, 1), put(cl, -76, -2, 12, 0.86), put(cl, 76, -2, -12, 0.86)); ink(c, 3.6); body(c, CREAM, cDk, -6, 0); },
    fg: ({ S, f }) => { f(both(cloud(-100, 86, 0.8), cloud(104, 88, 0.86)), tone(S.m, -0.62)); } },
  // the big top by night, with the wheel turning behind
  carni: { at: [-6, -8, 0.84, 0],
    sc: ({ S, f, st, sky }) => { sky(tone(S.m, 0.5)); const c = [62, -20], w = 56; st(disc(c[0], c[1], w), S.m, 8); let d = ''; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + 0.2; d += `M${c[0] - Math.cos(a) * w} ${c[1] - Math.sin(a) * w}L${c[0] + Math.cos(a) * w} ${c[1] + Math.sin(a) * w}`; } st(d + `M62 -20L36 70M62 -20L90 70`, S.m, 4); f(both(...[...Array(8)].map((_, i) => { const a = i * Math.PI / 4 + 0.2; return disc(c[0] + Math.cos(a) * w, c[1] + Math.sin(a) * w, 9); })), CREAM); st('M-130 -52C-90 -36 -40 -50 -8 -86', S.ink, 3); f(both(disc(-88, -45, 6), disc(-62, -49, 6), disc(-37, -60, 6)), GOLD); f(land([[-130, 50], [-40, 42], [50, 46], [130, 34]]), S.d); f(land([[-130, 72], [0, 60], [130, 70]]), S.dd); },
    em: ({ S, A, ink, body, f, within }) => { const pole = 'M-3 -70L-3 -102L36 -87L3 -76L3 -70Z', wall = 'M-68 4L68 4L74 88L-74 88Z', roof = 'M0 -74C22 -44 56 -20 92 -8L88 14C74 26 60 26 48 14C36 28 24 28 16 14C6 28 -6 28 -16 14C-24 28 -36 28 -48 14C-60 26 -74 26 -88 14L-92 -8C-56 -20 -22 -44 0 -74Z', dk = tone(A, 0.3); ink(both(pole, wall, roof)); f(pole, CREAM); f(wall, A); f(both('M-42 4L-20 4L-22 88L-48 88Z', 'M42 4L20 4L22 88L48 88Z'), CREAM); within(wall, () => { f('M-80 4L80 4L80 32L-80 32Z', dk); f(both('M-42 4L-20 4L-21 32L-44 32Z', 'M42 4L20 4L21 32L44 32Z'), cDk); f('M60 4L80 4L80 90L64 90Z', dk); }); f('M-22 88L-22 44C-22 24 22 24 22 44L22 88Z', S.ink); f('M-22 88L-22 44C-22 38 -18 34 -12 31C-10 52 -14 72 -20 88Z', S.m); ink(roof, 3); f(roof, A); f(both('M0 -74C10 -46 14 -14 16 14C6 28 -6 28 -16 14C-14 -14 -10 -46 0 -74Z', 'M0 -74C22 -44 56 -20 92 -8L88 14C74 26 60 26 48 14C44 -14 26 -46 0 -74Z', 'M0 -74C-22 -44 -56 -20 -92 -8L-88 14C-74 26 -60 26 -48 14C-44 -14 -26 -46 0 -74Z'), CREAM); within(roof, () => { f('M0 -74C22 -44 56 -20 92 -8L88 30L60 30C54 -16 30 -48 0 -74Z', cDk); f('M0 -74C14 -46 42 -16 48 14L40 24L30 24C28 -14 16 -46 0 -74Z', dk); }); } },
  // the castle on its cloud
  cloud: { at: [0, 2, 0.86, 0],
    sc: ({ S, f, sky }) => { sky(S.m); f(box(-130, 0, 260, 140), S.l); f(both(cloud(-84, -46, 0.72), cloud(94, -64, 0.62)), blend(SNOW, S.m, 0.3)); f(both(cloud(-90, 44, 1.1), cloud(92, 30, 1.15), box(-130, 44, 260, 100)), S.s); },
    em: ({ S, A, ink, body, f, within }) => { const t = both('M-84 60L-84 0L-44 0L-44 60Z', 'M84 60L84 0L44 0L44 60Z'), r = both('M-92 4L-64 -48L-36 4Z', 'M92 4L64 -48L36 4Z'), k = 'M-34 60L-34 -34L-42 -34L-42 -68L-24 -68L-24 -56L-9 -56L-9 -68L9 -68L9 -56L24 -56L24 -68L42 -68L42 -34L34 -34L34 60Z', fl = 'M-3 -66L-3 -102L34 -88L3 -76L3 -66Z', cl = 'M-70 96C-104 96 -108 54 -78 48C-74 24 -42 22 -30 42C-12 24 22 24 32 46C50 30 80 38 80 58C104 62 102 96 74 96Z', dk = tone(A, 0.3); ink(both(t, r, k, fl)); f(t, A); f(both('M-56 0L-44 0L-44 60L-56 60Z', 'M72 0L84 0L84 60L72 60Z'), dk); ink(r, 3); f(r, S.d); f(both(pts([[-64, -48], [-36, 4], [-56, 4]]), pts([[64, -48], [92, 4], [72, 4]])), S.dd); f(fl, S.d); ink(k, 3); f(k, A); within(k, () => { f(box(14, -70, 40, 140), dk); f(box(-50, -36, 100, 9), dk); }); f(both('M-13 60L-13 24C-13 6 13 6 13 24L13 60Z', 'M-8 -10C-8 -24 8 -24 8 -10L8 0L-8 0Z'), S.ink); ink(cl); body(cl, SNOW, blend(SNOW, S.m, 0.34), -4, -17); } },
};
const penOf = (g, id) => { const [, m, A, , T] = LINES[id]; return pen(g, shades(m), A, T || GOLD); };
// the emblem alone at (x, y), scaled so 100 units are R pixels
export function emblem(g, id, x, y, R) { g.save(); g.translate(x, y); g.scale(R / 100, R / 100); g.lineJoin = g.lineCap = 'round'; COVER[id].em(penOf(g, id)); g.restore(); }
// the whole cover, cropped to a window. k = pixels a unit
export function cover(g, id, x, y, w, h, r, k = Math.min(w, h) / 200, cx = x + w / 2, cy = y + h / 2) {
  const C = COVER[id], [ex, ey, es, er] = C.at, d = penOf(g, id); g.save(); rr(g, x, y, w, h, r); g.clip(); g.translate(cx, cy); g.scale(k, k); g.lineJoin = g.lineCap = 'round'; C.sc(d);
  g.save(); g.translate(ex, ey); g.rotate(er * Math.PI / 180); g.scale(es, es); C.em(d); g.restore(); C.fg?.(d); g.restore();
}

// ---------- the sheet: pack front, pack back, card back, card face. A second, smaller picture says how much each spot shines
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
function title(g, text, S, x, y, w, h, far) { // the name plate: dark, so the name carries at a distance
  const X = x - w / 2, Y = y - h / 2; g.fillStyle = S.ink; rr(g, X - 1.4, Y - 1.4, w + 2.8, h + 3.6, 7); g.fill(); g.fillStyle = far ? S.ink : CREAM; rr(g, X, Y, w, h, 6); g.fill(); g.fillStyle = tone(S.m, 0.62); rr(g, X + 2, Y + 2, w - 4, h - 4, 4.4); g.fill(); g.fillStyle = S.dd; rr(g, X + 2, Y + 2, w - 4, (h - 4) * 0.5, [4.4, 4.4, 0, 0]); g.fill(); if (far > 1) return;
  let f = h * 0.86; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const set = () => { g.font = `900 ${f}px Arial, Helvetica, sans-serif`; return g.measureText(text); }; let m = set(); if (m.width > w - 14) { f *= (w - 14) / m.width; m = set(); }
  const by = y + f * 0.36; g.fillStyle = S.ink; g.fillText(text, x + 0.8, by + 1.5); g.fillStyle = CREAM; g.fillText(text, x, by);
}
function keyline(g, S, x, y, w, h, r, far) { g.lineWidth = 4.4; g.strokeStyle = S.ink; rr(g, x, y, w, h, r); g.stroke(); if (far) return; g.lineWidth = 2; g.strokeStyle = CREAM; g.stroke(); }

export function sheet(id) {
  const [, main, , text] = LINES[id], S = shades(main), { w: W, h: HH } = SHEET;
  // the second picture says how much each spot shines like foil: 1 bare foil, near 0 ink. It is kept out of the alpha, so a faded pack stays whole
  const shine = K.paint(W / 2, HH / 2, (f) => {
    const spot = (v, x, y, w, h, q) => { f.fillStyle = `rgb(${v},${v},${v})`; rr(f, x, y, w, h, q); f.fill(); }; f.scale(0.5, 0.5); spot(0, 0, 0, W, HH, 0); spot(255, 0, 0, 372, HH, 0);
    f.translate(SHEET.front, 128); spot(44, -65, -48, 130, 134, 9); spot(12, -70, -77, 140, 30, 6);
    f.translate(SHEET.back - SHEET.front, 0); spot(44, -65, -72, 130, 76, 8); spot(20, -65, 14, 130, 67, 6); spot(255, -10, TOP, 20, 212, 0);
    f.translate(-SHEET.back, -128); const [x, y, w, h] = SHEET.face; spot(150, x + w * 0.34, y + 13, w * 0.46, h - 26, 3);
  }); shine.colorSpace = THREE.NoColorSpace;
  const art = (g, far) => {
    g.fillStyle = CREAM; g.fillRect(372, 0, 140, HH);
    const at = (x, y, w, h, fn, gg = g) => { gg.save(); gg.beginPath(); gg.rect(x - w / 2, y - h / 2, w, h); gg.clip(); gg.translate(x, y); fn(gg); gg.restore(); };
    // front
    at(SHEET.front, 128, 186, 256, () => {
      foilGround(g, S); sheen(g); cover(g, id, -65, -48, 130, 134, 9); keyline(g, S, -65, -48, 130, 134, 9, far); title(g, text, S, 0, -62, 140, 30, far); pressed(g, S);
    });
    // back: a panel with the emblem and rows of small print, crossed by the folded seam
    at(SHEET.back, 128, 186, 256, () => {
      foilGround(g, S); sheen(g, 0.8);
      // the cover again on the left, what is inside on the right; the seam hides the join
      g.fillStyle = S.dd; rr(g, -65, -72, 130, 76, 8); g.fill(); g.save(); rr(g, -65, -72, 130, 76, 8); g.clip(); cover(g, id, -65, -72, 65, 76, 0, 0.36, -36.5); g.restore(); keyline(g, S, -65, -72, 130, 76, 8, far);
      for (const [x, a] of [[27, -0.2], [45, 0.2], [36, 0]]) { g.save(); g.translate(x, -33 + Math.abs(a) * 16); g.rotate(a); g.fillStyle = S.ink; rr(g, -13.5, -19, 27, 39, 4); g.fill(); g.fillStyle = CREAM; rr(g, -12.5, -18, 25, 36, 3); g.fill(); g.fillStyle = a ? S.dd : S.d; rr(g, -9.5, -15, 19, 30, 2); g.fill(); g.restore(); } // the cards inside
      emblem(g, id, 36, -33, 8);
      g.fillStyle = S.ink; rr(g, -66.5, 15, 133, 69, 7); g.fill(); g.fillStyle = CREAM; rr(g, -65, 14, 130, 67, 6); g.fill();
      g.fillStyle = K.hex(S.d, 0.5); for (let i = 0; i < 5; i++) g.fillRect(-57, 23 + i * 10.5, i === 4 ? 24 : i % 2 ? 37 : 42, 4.5);
      const r = K.rng(8); g.fillStyle = S.ink; for (let x = 19; x < 56;) { const w = 1.4 + Math.floor(r() * 3) * 1.2; g.fillRect(x, 25, Math.min(w, 57 - x), 45); x += w + 1.6 + r() * 1.6; }
      pressed(g, S);
      // the seam: two layers of foil crimped together and folded over to one side
      const q = g.createLinearGradient(-9, 0, 9, 0); q.addColorStop(0, S.d); q.addColorStop(0.2, S.l); q.addColorStop(0.7, S.m); q.addColorStop(1, S.d); g.fillStyle = K.hex(S.ink, 0.3); g.fillRect(9, TOP + 1, 5, BOT - TOP - 2); g.fillStyle = q; g.fillRect(-9.5, TOP + 1, 19, BOT - TOP - 2);
      for (let y = TOP + 5; y < BOT - 3; y += 6) { g.fillStyle = K.hex(S.dd, 0.3); g.fillRect(-6, y, 12.5, 2.4); g.fillStyle = K.hex(S.s, 0.5); g.fillRect(-6, y + 2.4, 12.5, 1.6); }
      g.fillStyle = K.hex(S.s, 0.8); g.fillRect(-9.5, TOP + 1, 1.8, BOT - TOP - 2);
    });
    // the two sides of a card, lying on their left side. Units: 126 wide, 160 tall
    const card = ([x, y, w, h], fn, gg = g) => { gg.save(); gg.beginPath(); gg.rect(x, y, w, h); gg.clip(); gg.translate(x + w / 2, y + h / 2); gg.rotate(Math.PI / 2); gg.scale(w / 160, w / 160); fn(gg); gg.restore(); };
    card(SHEET.card, () => {
      g.fillStyle = CREAM; g.fillRect(-64, -81, 128, 162); g.fillStyle = S.dd; rr(g, -55, -72, 110, 144, 8); g.fill(); g.save(); rr(g, -55, -72, 110, 144, 8); g.clip(); K.vgrad(g, 0, 0, [[0, S.m], [1, S.m]]);
      const q = g.createLinearGradient(0, -72, 0, 72); q.addColorStop(0, S.m); q.addColorStop(1, S.d); g.fillStyle = q; g.fillRect(-55, -72, 110, 144); g.strokeStyle = K.hex(S.dd, 0.55); g.lineWidth = 5; for (let i = -8; i <= 8; i++) { K.line(g, [[i * 22 - 90, -90], [i * 22 + 90, 90]], K.hex(S.dd, 0.3), 5); K.line(g, [[i * 22 + 90, -90], [i * 22 - 90, 90]], K.hex(S.dd, 0.3), 5); } g.restore();
      g.lineWidth = 2; g.strokeStyle = K.hex(CREAM, 0.7); rr(g, -49, -66, 98, 132, 5); g.stroke(); K.oval(g, 0, 1.5, 39, 39, S.ink); K.oval(g, 0, 0, 38, 38, CREAM); K.oval(g, 0, 0, 34, 34, S.dd); g.save(); g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.clip(); emblem(g, id, 0, 0, 25); g.restore();
    });
    card(SHEET.face, () => {
      g.fillStyle = CREAM; g.fillRect(-64, -81, 128, 162); const q = g.createLinearGradient(0, -72, 0, 72); q.addColorStop(0, S.l); q.addColorStop(1, S.d); g.fillStyle = q; rr(g, -55, -72, 110, 144, 8); g.fill();
      cover(g, id, -48, -52, 96, 74, 4, 0.385); g.lineWidth = 2.5; g.strokeStyle = CREAM; rr(g, -48, -52, 96, 74, 4); g.stroke();
      g.fillStyle = CREAM; rr(g, -48, 29, 96, 36, 4); g.fill(); g.fillStyle = K.hex(S.d, 0.5); for (const [i, w] of [[0, 78], [1, 84], [2, 52]]) g.fillRect(-41, 35.5 + i * 9.5, w, 4.4);
      g.fillStyle = CREAM; rr(g, -48, -68, 72, 11, 3); g.fill(); g.fillStyle = S.dd; g.fillRect(-43, -64.5, 46, 4); K.oval(g, 42, -61, 12, 12, S.ink); K.oval(g, 42, -62, 10.5, 10.5, GOLD); K.oval(g, 40, -65, 5, 3.4, K.hex('#ffffff', 0.7));
    });
  };
  // the small copies used at a distance are painted too, not only shrunk: from a quarter size the cream frames go, from an eighth the lettering
  // goes, so the plate stays a dark band and the picture keeps its colour instead of blurring to pale pink
  const map = K.paint(W, HH, (g) => art(g, 0)), canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; fn(g); return c; };
  const small = (c, w, h) => { while (c.width > w * 2) { const q = c; c = canvas(q.width / 2, q.height / 2, (g) => g.drawImage(q, 0, 0, q.width / 2, q.height / 2)); } return canvas(w, h, (g) => g.drawImage(c, 0, 0, w, h)); };
  const src = [map.image, map.image, canvas(W, HH, (g) => art(g, 1)), canvas(W, HH, (g) => art(g, 2))]; map.mipmaps = [map.image];
  for (let i = 1; W >> i >= 1; i++) map.mipmaps.push(small(src[Math.min(i, 3)], W >> i, Math.max(1, HH >> i))); map.generateMipmaps = false; return { map, shine };
}
