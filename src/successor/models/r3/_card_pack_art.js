// The Card Pack's printed art. Every line is one foil colour, a white title panel and one flat emblem in a light colour (some have one second tone).
import * as K from '../kit.js';
const { THREE, TAU, mix } = K;
export const GOLD = '#ffcb2e', CREAM = '#fff3e0', WHITE = '#fbf8f2', INK = '#3b2b3f'; // shared by all lines
const PEACH = '#ffb765';
const blend = (a, b, t) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map((q) => Math.round(mix((A >> q) & 255, (B >> q) & 255, t)).toString(16).padStart(2, '0')).join(''); };

// ---------- the pack lines: [name, foil colour, emblem colour, title, second tone (left out: the emblem colour a third of the way to the foil)]
export const LINES = {
  basics: ['Shelf Basics', '#f98a1c', GOLD, 'BASICS'], any: ['Toybox Booster', '#8a5be0', GOLD, 'TOYBOX', CREAM], critter: ['Critter', '#2fa653', CREAM, 'CRITTER'], workshop: ['Workshop', '#e2622c', CREAM, 'WORKSHOP', GOLD],
  postcard: ['Postcard', '#3298dc', CREAM, 'POSTCARD'], lucky: ['Lucky Dip', '#ee5a9c', CREAM, 'LUCKY DIP'], boss: ['Boss', '#cc2c40', GOLD, 'BOSS', CREAM], deluxe: ['Deluxe', '#eda716', WHITE, 'DELUXE'],
  meadow: ['Wobble Meadows', '#62b53c', CREAM, 'MEADOWS', GOLD], star: ['Starhopper', '#3551b0', GOLD, 'STARS', CREAM], realm: ['Emberhold', '#7447ae', GOLD, 'EMBER'], tide: ['Brinebeard Bay', '#1a9da2', CREAM, 'THE BAY'],
  gulch: ['Brasswater Gulch', '#b65433', GOLD, 'GULCH'], gloom: ['Gloomwick', '#563a94', PEACH, 'GLOOM', CREAM], fern: ['Thunderfern', '#26824a', GOLD, 'FERN'], volt: ['Voltage City', '#dc3796', GOLD, 'VOLTAGE'],
  champ: ["Champions'", '#dc4a3c', GOLD, 'CHAMPS'], crumb: ['Crumb Kingdom', '#f0c65a', '#e0485a', 'CRUMBS', CREAM], frost: ['Frostfiddle', '#62b2e6', WHITE, 'FROST'], fold: ['Paperfold', '#bd8648', CREAM, 'PAPER'],
  dune: ['Sunscript', '#e0b070', '#2a93a8', 'DUNES', CREAM], stomp: ['Big Stomp', '#7a50c8', CREAM, 'STOMP'], carni: ['Cogwork Carnival', '#c23350', CREAM, 'CARNIVAL', GOLD], cloud: ['Cloudcastle', '#4c8eda', WHITE, 'CLOUDS', GOLD],
};

// ---------- drawing tools. An emblem fills a square of 100 out each way from its middle, y down
const pts = (l) => 'M' + l.map((p) => p.map((v) => (+v).toFixed(1)).join(' ')).join('L') + 'Z';
const polar = (n, R, r, rot = -90) => pts([...Array(n * 2)].map((_, i) => { const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; }));
const disc = (x, y, rx, ry = rx, deg = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, deg * Math.PI / 180, 0, TAU); return p; };
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const P = (d) => (d instanceof Path2D ? d : new Path2D(d));
const put = (d, x = 0, y = 0, deg = 0, s = 1, sx = 1) => { const p = new Path2D(); p.addPath(P(d), new DOMMatrix().translate(x, y).rotate(deg).scale(s * sx, s)); return p; };
const both = (...l) => { const p = new Path2D(); for (const q of l) p.addPath(P(q)); return p; };
const pair = (d) => both(d, put(d, 0, 0, 0, 1, -1));
const CORNER = 10, GAP = 9; // every emblem has the same corner (a round pen this wide goes round each shape) and the same width of gap

// ---------- the 24 emblems. a = the emblem colour, b = the second tone, cut = the foil showing through; the last number is the pen
const EMBLEM = {
  basics: ({ a }) => a(put(polar(5, 90, 44), 0, 6), 18),
  any: ({ a, b, cut }) => { // a wooden toy train
    a(both(box(-72, -58, 54, 96), box(-18, -16, 88, 54), pts([[34, -16], [38, -46], [30, -64], [72, -64], [64, -46], [68, -16]]))); a(box(-84, -76, 78, 12)); cut(box(-58, -40, 26, 26), 6);
    cut(both(disc(-44, 48, 38), disc(38, 48, 38)), 0); b(both(disc(-44, 48, 29), disc(38, 48, 29)), 0); cut(both(disc(-44, 48, 8), disc(38, 48, 8)), 0);
  },
  critter: ({ a }) => a(both('M0 0C28 0 36 22 54 40C72 60 60 84 34 80C20 77 12 74 0 74C-12 74 -20 77 -34 80C-60 84 -72 60 -54 40C-36 22 -28 0 0 0Z', pair(disc(74, -4, 17, 25, 20)), pair(disc(29, -52, 18, 28, 6))), 6),
  workshop: ({ a, b, cut, turn }) => turn(32, () => { b(box(-13, -30, 26, 120)); cut(box(-20, -40, 40, 20), 0); a('M-14 -84L26 -84L38 -90L70 -90L70 -36L38 -36L26 -42L18 -42L16 -30L-16 -30L-18 -42C-44 -48 -62 -40 -84 -18C-84 -58 -54 -84 -14 -84Z'); }),
  postcard: ({ a, slit }) => { a(box(-86, -58, 172, 122), 14); slit('M-96 -62L0 18L96 -62'); },
  lucky: ({ a, slit }) => { const h = 'M0 -6C-12 -22 -42 -34 -42 -62C-42 -88 -12 -92 0 -72C12 -92 42 -88 42 -62C42 -34 12 -22 0 -6Z'; a('M-5 0L5 0C6 36 14 66 30 88L14 94C0 70 -6 36 -5 0Z', 6); for (const q of [45, 135, 225, 315]) { slit(put(h, 0, -10, q, 0.98)); a(put(h, 0, -10, q, 0.98), 4); } },
  boss: ({ a, b, cut }) => { b(pair('M54 -20C86 -26 92 -56 84 -88C64 -66 58 -52 38 -48Z')); cut('M-64 90L-64 -14C-64 -92 64 -92 64 -14L64 90Z', 6); a('M-50 58L-50 -10C-50 -80 50 -80 50 -10L50 58L22 84L-22 84Z'); cut(both(pair(pts([[12, 14], [38, 0], [38, 14], [12, 26]])), box(-3, 48, 6, 50)), 6); },
  deluxe: ({ a, slit }) => { a(pts([[-54, -64], [54, -64], [88, -18], [0, 82], [-88, -18]])); slit('M-100 -16L100 -16M-36 -16L0 92L36 -16'); },
  meadow: ({ a, b, cut }) => { a(both(...[...Array(8)].map((_, i) => put('M0 -20C-20 -40 -26 -90 0 -92C26 -90 20 -40 0 -20Z', 0, 0, i * 45))), 6); cut(disc(0, 0, 38), 0); b(disc(0, 0, 28), 0); },
  star: ({ a, cut, slit, lineB, turn, within }) => turn(-20, () => { const f = 'M-88 0C-88 38 88 38 88 0', r = f + 'M-88 0C-88 -38 88 -38 88 0'; lineB(r, 15); cut(disc(0, 0, 67), 0); a(disc(0, 0, 58), 0); within(disc(0, 0, 60), () => slit(f, 33)); lineB(f, 15); }),
  realm: ({ a, cut }) => { a('M0 -92C22 -78 50 -72 78 -72C82 -4 60 60 0 94C-60 60 -82 -4 -78 -72C-50 -72 -22 -78 0 -92Z'); cut('M8 -56C10 -28 42 -10 42 26C42 50 24 64 0 64C-24 64 -42 50 -42 26C-42 8 -32 -4 -26 -18C-20 -8 -14 -4 -10 -4C-10 -24 -4 -42 8 -56Z', 4); },
  tide: ({ a, line, cut }) => { line('M0 -44L0 82M-36 -26L36 -26M-72 26C-66 62 -36 82 0 84C36 82 66 62 72 26', 20); a(pair(pts([[72, 6], [90, 40], [52, 36]]))); a(disc(0, -68, 27), 0); cut(disc(0, -68, 11), 0); },
  gulch: ({ line, cut }) => { line('M0 100L0 -66', 46); line('M-62 -26L-62 8Q-62 30 -40 30L0 30M62 -50L62 -16Q62 6 40 6L0 6', 30); cut(box(-60, 90, 120, 40), 0); },
  gloom: ({ a, b, cut }) => { b('M-10 -50L-8 -84L16 -92L12 -50Z'); const w = (k) => both(disc(0, 16, 46 + k, 67 + k), disc(-44, 16, 46 + k, 62 + k), disc(44, 16, 46 + k, 62 + k)); cut(w(GAP), 0); a(w(0), 0); cut(both(pair(pts([[20, 6], [54, 6], [40, -20]])), pts([[-56, 28], [-20, 36], [20, 36], [56, 28], [34, 58], [-34, 58]])), 6); },
  fern: ({ a, line, turn }) => turn(16, () => { line('M0 96L0 -70', 11); const q = 'M0 0C18 -20 50 -22 92 0C50 16 18 14 0 0Z'; [[62, 0.98], [32, 0.9], [2, 0.74], [-26, 0.56], [-50, 0.38]].forEach(([y, k]) => { for (const m of [1, -1]) a(put(put(q, 0, 0, -20, k), 0, y, 0, 1, m), 4); }); a('M0 -58C-10 -72 -8 -84 0 -96C8 -84 10 -72 0 -58Z', 4); }),
  volt: ({ a }) => a(pts([[22, -90], [-54, 12], [-8, 12], [-24, 90], [56, -22], [10, -22]]), 14),
  champ: ({ a, line, slit }) => { line('M-46 -62L-78 -62C-80 -26 -64 -8 -34 -6M46 -62L78 -62C80 -26 64 -8 34 -6', 16); a('M-50 -84L50 -84C50 -30 42 4 12 20L12 48L38 62L38 84L-38 84L-38 62L-12 48L-12 20C-42 4 -50 -30 -50 -84Z'); slit('M-60 54L60 54'); },
  crumb: ({ a, b, cut }) => { b(pts([[-52, 16], [52, 16], [38, 86], [-38, 86]])); b(disc(0, -76, 17), 0); const i = 'M-60 24C-88 18 -84 -14 -56 -16C-62 -40 -42 -50 -28 -46C-24 -64 24 -64 28 -46C42 -50 62 -40 56 -16C84 -14 88 18 60 24Z'; cut(i, CORNER + GAP * 2); a(i); },
  frost: ({ line, a }) => { for (let i = 0; i < 6; i++) line(put('M0 0L0 -88M-24 -78L0 -54L24 -78', 0, 0, i * 60), 16); a(polar(6, 26, 22.5, -60), 0); },
  fold: ({ a, b, slit }) => { // a paper crane
    b(pts([[-70, 20], [-74, -40], [-98, -24], [-70, -68], [-36, 14]]), 6); b(pts([[60, 18], [96, -40], [34, 12]]), 6); const h = pts([[-64, 30], [58, 30], [2, 84]]), w = pts([[-32, 32], [16, -92], [42, 32]]); slit(h, 24); b(h, 6); slit(w, 24); a(w, 6); },
  dune: ({ a, b }) => { a(pts([[-90, 72], [-14, -50], [14, 72]])); b(pts([[8, -28], [88, 72], [36, 72]])); a(disc(62, -58, 25), 0); },
  stomp: ({ a, line }) => { // one great footprint: three thick toes, each with a claw
    for (const [q, l] of [[-44, 66], [0, 84], [44, 66]]) { line(put(`M0 0L0 ${-l}`, 0, 42, q), 34); a(put(`M-13 ${-l - 27}Q0 ${-l - 33} 13 ${-l - 27}L0 ${-l - 50}Z`, 0, 42, q), 6); }
    a(disc(0, 52, 33, 35), 0); },
  carni: ({ a, b, cut, within, slit }) => { // a striped tent
    const wall = pts([[-66, 16], [66, 16], [74, 84], [-74, 84]]), roof = pts([[0, -62], [88, 12], [-88, 12]]);
    a(wall); within(wall, () => b(both(pts([[-40, 0], [-14, 0], [-16, 100], [-46, 100]]), pts([[14, 0], [40, 0], [46, 100], [16, 100]])), 0)); cut(pts([[0, 30], [20, 100], [-20, 100]]), 0); slit(roof, 28); a(roof); b(pts([[0, -96], [34, -82], [0, -68]]), 6); },
  cloud: ({ a, b, slit }) => { // a castle on a cloud
    b(pts([[-66, 60], [-66, -76], [-50, -76], [-50, -58], [-38, -58], [-38, -76], [-22, -76], [-22, -26], [-9, -26], [-9, -42], [9, -42], [9, -26], [22, -26], [22, -76], [38, -76], [38, -58], [50, -58], [50, -76], [66, -76], [66, 60]]), 6);
    const c = both(disc(-60, 58, 30), disc(60, 58, 30), disc(-20, 44, 36), disc(28, 50, 32), box(-60, 54, 120, 34)); slit(c, GAP * 2); a(c, 0); },
};

function emblem(g, id, x, y, r) {
  const [, foil, light, , second = blend(light, foil, 0.36)] = LINES[id]; g.save(); g.translate(x, y); g.scale(r / 100, r / 100); g.lineJoin = 'round'; g.lineCap = 'round';
  const fill = (c) => (d, w = CORNER) => { const p = P(d); g.fillStyle = g.strokeStyle = c; g.fill(p); if (w) { g.lineWidth = w; g.stroke(p); } }, stroke = (c, w0) => (d, w = w0) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(P(d)); };
  EMBLEM[id]({ a: fill(light), b: fill(second), cut: fill(foil), slit: stroke(foil, GAP), line: stroke(light, 16), lineB: stroke(second, 16), turn: (deg, fn) => { g.save(); g.rotate(deg * Math.PI / 180); fn(); g.restore(); }, within: (d, fn) => { g.save(); g.clip(P(d)); fn(); g.restore(); } }); g.restore();
}

// ---------- the sheet: the pack's front on the left, and on the right its back, a card's back and a card's face, all smaller because they are plain.
// front and back: middle x, middle y, pixels a metre. card and face: x, y, width, height
export const SHEET = { w: 256, h: 256, front: [88, 128, 236], back: [216, 53.5, 98], card: [178, 108, 60, 73], face: [178, 182, 60, 73] }, SEAL_AT = 0.43, TEETH = 12;
const rr = (g, x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); };
function wrap(g, S) { // foil with two white seals. Units: 236 a metre from the middle
  const Y = SEAL_AT * 236; g.fillStyle = S.m; g.fillRect(-90, -128, 180, 256);
  for (const e of [-1, 1]) {
    g.fillStyle = WHITE; g.fillRect(-90, e < 0 ? -128 : Y, 180, 128 - Y);
    const p = 0.74 * 236 / TEETH; g.fillStyle = K.hex('#50507a', 0.13); for (let i = 0; i < TEETH; i++) g.fillRect((i - TEETH / 2) * p - p * 0.2, e < 0 ? -128 : Y + 4, p * 0.4, 124 - Y); // the crimp: one soft groove to each tooth
  }
}
export function sheet(id) {
  const [, m, , text] = LINES[id], S = { m, d: blend(m, '#5a1450', 0.16) };
  // the second picture says how much each spot shines: foil fully, print a little. It is kept out of the alpha, so a faded pack stays whole
  const shine = K.paint(64, 64, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#444'; g.fillRect(44, 27, 20, 37); g.scale(0.25, 0.25); rr(g, 88 - 58, 128 - 68, 116, 28, 4, '#444'); }); shine.colorSpace = THREE.NoColorSpace;
  const map = K.paint(SHEET.w, SHEET.h, (g) => {
    const at = ([x, y, k], w, fn) => { g.save(); g.beginPath(); g.rect(x - w / 2, y - k * 0.545, w, k * 1.09); g.clip(); g.translate(x, y); g.scale(k / 236, k / 236); fn(); g.restore(); };
    g.fillStyle = WHITE; g.fillRect(0, 0, 256, 256);
    at(SHEET.front, 177, () => {
      wrap(g, S); rr(g, -58, -69, 116, 30, 5, WHITE);
      let f = 20; const font = () => { g.font = `800 ${f}px Arial, Helvetica, sans-serif`; return g.measureText(text).width; }, w = font(); if (w > 106) { f *= 106 / w; font(); }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = INK; g.fillText(text, 0, -54 + f * 0.36); emblem(g, id, 0, 21, 54);
    });
    at(SHEET.back, 79, () => { g.save(); wrap(g, S); g.restore(); g.fillStyle = S.d; g.fillRect(-9.5, -SEAL_AT * 236, 19, SEAL_AT * 472); emblem(g, id, 37, 50, 21); });
    // the two sides of a card. Units: 128 wide, 158 tall
    const card = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x + w / 2, y + h / 2); g.scale(w / 128, w / 128); fn(); g.restore(); };
    card(SHEET.card, () => { rr(g, -54, -69, 108, 138, 8, m); emblem(g, id, 0, 0, 44); });
    card(SHEET.face, () => { rr(g, -52, -67, 104, 92, 6, m); emblem(g, id, 0, -21, 36); rr(g, -52, 38, 104, 11, 3, blend(WHITE, INK, 0.3)); rr(g, -52, 56, 66, 11, 3, blend(WHITE, INK, 0.3)); });
  });
  return { map, shine };
}
