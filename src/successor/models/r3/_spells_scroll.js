// The spell scroll: one pickup family for every spell. A cream paper sheet with a silk back, wound on two turned wooden rollers.
// The print on the paper is the one thing to look at. Everything else is one plain colour each: paper, silk, wood.
//
//   const g = scroll({ id: 'gust', school: 'tempest', type: 'bolt' })      the pickup, about 1 m tall, origin on the floor
//     id      picks the print in EMBLEMS. A spell with none gets fallback(): its school's mark
//     emblem  another print's id, or a function (g) => {...}. An inline function needs its own `id`, which names the cached picture
//     school  ember rime tempest tide grove dawn dusk clockwork: the silk's colour, which is all that shows the school
//     type    bolt zone ward move shape summon charm trick: accepted, no longer drawn
//     face    'spell' | 'school' (only the school's mark) | 'mystery' (one tied roll with a "?" seal; it opens when collected)
//     color   the spell's own colour, for the fallback only.   size: 'full' | 'mini' (132 triangles, 1 draw, origin in its middle)
//   idle(g, t)                       bob, spin and breathe     collect(g, t, { face, from })   snap shut, leap, unroll, vanish (COLLECT seconds)
//   setOpen(g, 0..1)                 roll it by hand           joints in g.userData.J: spin > body > top, bottom, seal; and halo (an empty node the game expects)
//   export default spellPiece({ id, label, school, type })     a whole piece module in one line
//
// TO ADD A SPELL (moving a legacy one over): take school and type from SPELL_META in systems/spells.js, make its module with spellPiece(),
// and add EMBLEMS[id], a print in a 100 x 100 box, y down as in SVG, filling about 4..96.
// HOW TO DRAW A PRINT. Think of two or three screen-printing inks on cream paper, not of an app icon.
//   1. One idea, named in one or two words (a magnet, an hourglass). Few, large shapes with a silhouette unlike the others'.
//   2. Two inks, three at most, solid. No outline round the shape, no gradient, no white shine, no drop shadow, no sparkles. Mid to deep inks: pale
//      yellow and pale blue vanish on cream. A second tone of the same ink only where the form needs it (a crystal, a rock).
//   3. ink() lays a shape down and barely rounds its corners; bar() is a line of even width. gap() leaves a line of bare paper, which separates two
//      parts of one colour. inlay() is a second ink that sits INSIDE a shape.
//   4. The back of the sheet shows the same drawing as a one-colour stamp, made by itself: ink and bar print, gap and inlay stay open. So whatever has
//      to be seen on the back must be an ink against bare paper, a gap, or an inlay; two inks that only touch run together there.
//   5. Look at it in the view 'The whole family' of spell_fireball.js, front and back, and shrunk to 40 pixels, where it must still have a name.
import * as K from '../kit.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

// ===================================================================
// 1. Printing tools. Everything is drawn in a 100 x 100 box, y down, like SVG
// ===================================================================
const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (a) => '#' + a.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
export const blend = (a, b, t) => { const A = rgb(a), B = rgb(b); return css(A.map((x, i) => mix(x, B[i], t))); };
const P2 = (d) => (d instanceof Path2D ? d : new Path2D(d));
const press = (g, p, color, w, fill) => { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.fillStyle = color; if (fill) g.fill(p, 'evenodd'); if (w) { g.lineWidth = w; g.stroke(p); } };
const open_ = (g, fn) => { g.save(); g.globalCompositeOperation = 'destination-out'; fn(); g.restore(); };
export const ink = (g, d, color, soft = 2) => press(g, P2(d), color, soft, true); // a solid shape. soft: how far its corners are rounded
export const bar = (g, d, color, w = 9) => press(g, P2(d), color, w, false); // a line of even width
export const gap = (g, d, w = 3.5) => open_(g, () => press(g, P2(d), '#000', w, false)); // a line of bare paper
export const inlay = (g, d, color, soft = 1.5) => (g.stamp ? open_(g, () => press(g, P2(d), '#000', soft, true)) : ink(g, d, color, soft)); // a second ink inside a shape
export const dot = (x, y, rx, ry = rx, a = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, a, 0, TAU); return p; };
export const starPath = (x, y, R, r, n = 5, a0 = -Math.PI / 2) => { const p = new Path2D(); for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, q = i % 2 ? r : R; p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); return p; };
const turned2 = (g, a, fn, s = 1, x = 50, y = 50) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.translate(-50, -50); fn(); g.restore(); };
const both = (g, fn) => { fn(); g.save(); g.translate(100, 0); g.scale(-1, 1); fn(); g.restore(); }; // the same thing left and right

// ===================================================================
// 2. The prints, one per spell. (g) => draw inside about 4..96
// ===================================================================
export const EMBLEMS = {
  fireball(g) {
    ink(g, 'M50 96C25 96 9 80 9 60C9 41 25 33 28 12C39 18 45 28 46 38C53 29 57 17 54 3C77 16 91 37 91 60C91 80 75 96 50 96Z', '#e4461f'); inlay(g, 'M50 90C37 90 29 81 29 70C29 58 41 53 45 40C58 48 71 58 71 71C71 82 63 90 50 90Z', '#ffbe2e');
  },
  ice_bolt(g) { // one crystal: a lit side and a shaded side
    turned2(g, 0.7, () => { ink(g, 'M50 -4L28 24L31 74L50 104L69 74L72 24Z', '#2b86d1'); ink(g, 'M50 -4L28 24L31 74L50 104L50 32Z', '#67bdee'); gap(g, 'M28 24L50 32L72 24M50 32V104', 3); });
  },
  chain_lightning(g) { // one bolt that forks
    ink(g, 'M44 3L8 53H31L18 97L64 41H42L62 3Z', '#f0a000'); const d = 'M72 32L59 54H72L60 90L95 46H81L91 32Z'; gap(g, d, 7); ink(g, d, '#d9681a');
  },
  heal(g) { ink(g, 'M50 93C21 72 4 54 4 33C4 17 16 7 29 7C39 7 46 12 50 21C54 12 61 7 71 7C84 7 96 17 96 33C96 54 79 72 50 93Z', '#e0405a'); },
  shield_bubble(g) {
    bar(g, dot(50, 50, 42), '#3f97dd', 8); ink(g, 'M50 22C57 28 65 31 74 31C76 53 68 69 50 79C32 69 24 53 26 31C35 31 43 28 50 22Z', '#e8732a'); inlay(g, 'M50 34C55 38 60 40 65 40.500C65 53 60 62 50 68.500Z', '#ffc545');
  },
  blink(g) { // he runs, and leaves a pale trace where he was (on the stamp, its outline)
    const run = (x, fn) => { g.save(); g.translate(x, 5); g.scale(0.9, 0.9); fn(); g.restore(); }, limbs = 'M62 39L53 60L70 71L64 92M53 60L43 76L23 78M61 39L42 41L33 55M62 39L73 52L87 47', man = (color, w) => { ink(g, dot(70, 16, 8), color, w - 4); bar(g, limbs, color, w); bar(g, 'M61 40L54 58', color, w + 5); };
    run(-10, () => { man('#cdb0e4', 12); if (g.stamp) open_(g, () => man('#000', 5)); }); run(15, () => { open_(g, () => man('#000', 19)); man('#7a45cf', 12); });
  },
  levitate(g) { // a boot on a cloud
    ink(g, 'M31 5H62V32C76 34 87 41 87 55V64H31Z', '#e0672c', 5); gap(g, 'M24 20H70', 4);
    const d = 'M22 95C3 95 2 73 18 70C21 56 39 55 45 65C52 53 70 56 72 69C96 66 99 95 78 95Z'; gap(g, d, 8); ink(g, d, '#4b9fdc');
  },
  gust(g) {
    const c = '#1fa37f'; bar(g, 'M14 34H42C59 34 60 9 43 9C33 9 30 18 35 23', c, 9.500); bar(g, 'M24 78H58C74 78 74 95 60 93', c, 9.500); bar(g, 'M6 56H76C98 56 98 25 78 26C67 27 64 37 71 42', c, 9.500);
  },
  quake(g) { // one rock, split
    const a = '#a75a2a', b = '#dc9147'; ink(g, 'M40 10L16 24L4 58L10 90H40L51 70L38 48L49 28Z', a); ink(g, 'M40 10L16 24L4 58L24 50L38 48L49 28Z', b);
    ink(g, 'M60 8L84 20L96 58L90 90H54L65 70L52 48L63 28Z', a); ink(g, 'M60 8L84 20L96 58L76 50L52 48L63 28Z', b);
  },
  time_slow(g) {
    const c = '#1c8f86', s = '#ee8a26'; bar(g, 'M27 14C27 38 44 41 45 50C44 59 27 62 27 86M73 14C73 38 56 41 55 50C56 59 73 62 73 86', c, 7); ink(g, 'M36 32H64C61 40 53 43 50 49C47 43 39 40 36 32Z', s); ink(g, 'M35 80C36 70 45 68 50 62C55 68 64 70 65 80Z', s);
    ink(g, 'M16 5H84V16H16ZM16 84H84V95H16Z', c, 3);
  },
  summon_sprite(g) {
    both(g, () => { ink(g, 'M32 50C28 24 4 14 4 34C4 52 16 62 32 64Z', '#4ba6d6'); ink(g, 'M34 66C18 64 9 74 15 84C22 91 34 84 40 74Z', '#4ba6d6'); });
    const d = 'M60 4C58 18 80 34 80 60C80 80 66 92 50 92C34 92 20 80 20 60C20 36 46 30 60 4Z', c = '#5b2a1c'; gap(g, d, 7); ink(g, d, '#f5ab1a'); for (const x of [40, 60]) inlay(g, dot(x, 59, 4.500, 7), c, 0);
  },
  star_rain(g) {
    const fall = (x, y, r, l) => { const k = r * 0.42; ink(g, `M${x - k} ${y - k}L${x + l} ${y - l * 1.25}L${x + k} ${y + k * 0.7}Z`, '#e2621f', 1); const s = starPath(x, y, r, r * 0.52, 5, -Math.PI / 2 - 0.25); gap(g, s, 6); ink(g, s, '#f3a512', 3); };
    fall(19, 31, 14, 20); fall(80, 78, 14, 16); fall(37, 67, 27, 50);
  },
  bubble_trap(g) {
    bar(g, dot(50, 50, 42), '#25aaa6', 8); const c = '#7d43c4'; ink(g, 'M50 34C66 34 74 45 74 57C74 70 64 76 50 76C36 76 26 70 26 57C26 45 34 34 50 34Z', c); both(g, () => ink(g, 'M50 36C48 26 40 21 32 24C34 32 41 37 50 36Z', c, 1)); for (const x of [40, 60]) inlay(g, dot(x, 54, 5, 7), '#fff3d6', 0);
  },
  spring_leap(g) {
    bar(g, 'M25 92H75L27 79L73 67L38 58', '#5a68a8', 9); const d = 'M50 3L90 41H67V54H33V41H10Z'; gap(g, d, 7); ink(g, d, '#4fa532');
  },
  treasure_magnet(g) {
    ink(g, 'M7 30V54C7 80 26 95 50 95C74 95 93 80 93 54V30H66V54C66 63 59 69 50 69C41 69 34 63 34 54V30Z', '#d93a34'); ink(g, 'M7 7H34V23H7ZM66 7H93V23H66Z', '#4a5578'); ink(g, dot(50, 24, 11), '#f0a000');
  },
  sparkle_nova(g) { ink(g, starPath(50, 50, 48, 25, 8), '#d6379a', 3); inlay(g, starPath(50, 50, 25, 9.500, 4), '#ffd257', 2); },
};

// ---------- one plain mark for each school, for spells with no print yet
const RAYS = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), q = (r, w) => `${(50 + c * r - s * w).toFixed(1)} ${(50 + s * r + c * w).toFixed(1)}`; return `M${q(33, -8)}L${q(48, 0)}L${q(33, 8)}Z`; }).join('');
const FLAKE = Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 - Math.PI / 2, q = (r, b) => `${(50 + Math.cos(a + b) * r).toFixed(1)} ${(50 + Math.sin(a + b) * r).toFixed(1)}`; return `M50 50L${q(44, 0)}M${q(39, 0.42)}L${q(25, 0)}L${q(39, -0.42)}`; }).join('');
const GEAR = 'M' + Array.from({ length: 8 }, (_, i) => [[-0.27, 32], [-0.17, 46], [0.17, 46], [0.27, 32]].map(([b, r]) => { const a = i * Math.PI / 4 + b; return `${(50 + Math.sin(a) * r).toFixed(1)} ${(50 - Math.cos(a) * r).toFixed(1)}`; }).join('L')).join('L') + 'ZM50 36a14 14 0 1 0 .1 0Z';
export const MARKS = {
  ember: 'M50 96C26 96 13 80 14 60C15 45 23 37 26 24C33 29 36 35 37 41C44 31 47 19 43 5C62 13 71 26 72 40C76 36 77 31 77 25C86 35 88 47 87 60C86 81 74 96 50 96Z',
  rime: { stroke: FLAKE, w: 9 },
  tempest: 'M60 2L18 56H42L30 98L84 40H57L78 2Z',
  tide: 'M3 84C4 42 24 14 56 14C80 14 97 30 95 50C93 66 72 70 67 56C65 49 69 44 73 42C60 35 45 45 47 60C49 74 66 82 97 84Z',
  grove: 'M12 92C8 50 22 12 90 8C92 62 70 88 32 84L20 95ZM26 76L70 30L64 27L22 66Z',
  dawn: 'M50 24A26 26 0 1 0 50 76A26 26 0 1 0 50 24Z' + RAYS,
  dusk: 'M62 5C28 2 6 26 8 54C10 82 36 98 62 94C76 92 88 83 93 72C70 80 46 68 44 44C43 27 50 13 62 5Z',
  clockwork: GEAR,
};
export function mark(g, key, color) { const m = MARKS[key] || MARKS.clockwork; if (m.stroke) bar(g, m.stroke, color, m.w); else ink(g, m, color, 0); }

// the 8 schools. silk: the colour of the scroll. mark: the stamp on the silk. print: the school's mark on paper
export const SCHOOLS = {
  ember: { silk: '#d9411d', mark: '#ffe3b0', print: '#e4481f' }, rime: { silk: '#6cc6ec', mark: '#ffffff', print: '#2b8fce' }, tempest: { silk: '#fcc51c', mark: '#8f4d12', print: '#e09400' }, tide: { silk: '#2a7fe0', mark: '#e4f4ff', print: '#2a7fe0' },
  grove: { silk: '#4f9f36', mark: '#f0fac8', print: '#438c2c' }, dawn: { silk: '#ef8f6c', mark: '#fff0cc', print: '#e0693f' }, dusk: { silk: '#8148c8', mark: '#f6dcf6', print: '#7a45cf' }, clockwork: { silk: '#b3782f', mark: '#fff0c8', print: '#a0641f' },
  mystery: { silk: '#5a3f9c', mark: '#f3dcab', print: '#5a3f9c' },
};
// what a spell without its own print gets: its school's mark, in its own colour if it has one
export function fallback(g, { school = 'clockwork', color = null } = {}) { turned2(g, 0, () => mark(g, school, color || (SCHOOLS[school] || SCHOOLS.clockwork).print), 0.94); }

// ===================================================================
// 3. The picture: one atlas per scroll, 512 x 256, holding everything it wears
// ===================================================================
const AW = 512, AH = 256;
const A = { // x, y, w, h. The stamp lies in a field of silk, so nothing else bleeds into it
  paper: [0, 0, 232, 256], stamp: [246, 6, 176, 176], silk: [300, 200, 60, 40], coil: [430, 0, 82, 82], seal: [430, 84, 82, 82], wood: [430, 168, 82, 54], cream: [430, 224, 40, 32], ribbon: [472, 224, 40, 32],
};
const PAPER = '#fbe6ba', SHADE = '#e3b478', WOOD = '#a9602f', WAX = '#c93350', RIBBON = '#f0cf86';
const uvOf = ([x, y, w, h], u, v) => [(x + 1 + u * (w - 2)) / AW, 1 - (y + 1 + v * (h - 2)) / AH]; // v runs down, as in the picture
const SILK = uvOf(A.silk, 0.5, 0.5), CREAM = uvOf(A.cream, 0.5, 0.5), TIE = uvOf(A.ribbon, 0.5, 0.5);

function paintAtlas(g, { school, face, emblem, color }) {
  const S = SCHOOLS[face === 'mystery' ? 'mystery' : school] || SCHOOLS.clockwork, inside = (r, fn) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); g.translate(r[0], r[1]); fn(r[2], r[3]); g.restore(); };
  const print = (px, stamp) => { // a print is made on its own sheet, so that a gap can show whatever it is laid on
    const c = document.createElement('canvas'); c.width = c.height = px; const q = c.getContext('2d'); q.scale(px / 100, px / 100); q.stamp = stamp; q.save(); emblem ? emblem(q) : fallback(q, { school, color }); q.restore();
    if (stamp) { q.globalCompositeOperation = 'source-in'; q.fillStyle = S.mark; q.fillRect(0, 0, 100, 100); } return c;
  };
  g.fillStyle = PAPER; g.fillRect(0, 0, 238, AH); g.fillStyle = S.silk; g.fillRect(236, 0, 192, AH);
  inside(A.paper, (w, h) => {
    for (const [y0, y1] of [[0, 40], [h, h - 32]]) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, SHADE); q.addColorStop(1, K.hex(SHADE, 0)); g.fillStyle = q; g.fillRect(0, 0, w, h); } // the shade of the rolls
    g.drawImage(print(188, false), w / 2 - 94, h / 2 - 94);
  });
  inside(A.stamp, (w) => g.drawImage(print(166, true), w / 2 - 83, w / 2 - 83));
  inside(A.cream, (w, h) => { g.fillStyle = SHADE; g.fillRect(0, 0, w, h); });
  inside(A.ribbon, (w, h) => { g.fillStyle = RIBBON; g.fillRect(0, 0, w, h); });
  inside(A.wood, (w, h) => { // u runs round the knob, v from the roll to the tip. Broad, calm grain
    g.fillStyle = WOOD; g.fillRect(0, 0, w, h); for (const [x, l, c] of [[8, 9, '#bd7440'], [27, 5, '#934f25'], [43, 11, '#bd7440'], [62, 6, '#934f25'], [74, 5, '#bd7440']]) K.line(g, [[x, -4], [x + 3, h * 0.5, x, h + 4]], K.hex(c, 0.55), l);
    const q = g.createLinearGradient(0, 0, 0, h * 0.35); q.addColorStop(0, K.hex('#5a2416', 0.6)); q.addColorStop(1, K.hex('#5a2416', 0)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  inside(A.seal, (w) => { // round wax, and a plain sans serif question mark: one bent bar of even width and a dot
    g.fillStyle = WAX; g.fillRect(0, 0, w, w); g.scale(w / 100, w / 100); const c = '#fff0cc'; bar(g, 'M35.500 37A15 15 0 1 1 56 50.500C51.500 53 50 55 50 61', c, 10); ink(g, dot(50, 76, 6.200), c, 0);
  });
  inside(A.coil, (w) => { // the end of the roll: silk outside, then the paper in three plain rings
    const m = w / 2, ring = (r, c) => { g.fillStyle = c; g.fill(dot(m, m, m * r)); }; g.fillStyle = S.silk; g.fillRect(0, 0, w, w); for (const [r, c] of [[0.91, PAPER], [0.75, '#c98f52'], [0.69, PAPER], [0.53, '#c98f52'], [0.47, SHADE]]) ring(r, c);
  });
}

// ===================================================================
// 4. The shape
// ===================================================================
const FAT = [0.05, 0.142], NIP = 0.004; // the sealed scroll is one full roll: the lower roll, made small, lies hidden inside it
const W = 0.29, H = 0.36, R = 0.09, TH = 0.015, STEP = TAU * R / 14, FLAT = 9, WOUND = 15; // half width of the sheet, half its open length, roll radius, paper thickness
const SHUT = (R - TH * 0.25) / H, N = FLAT + WOUND, sAt = (j) => Math.sign(j) * (Math.abs(j) <= FLAT ? Math.abs(j) * H / FLAT : H + (Math.abs(j) - FLAT) * STEP);
const RAD = R, EVEN = [R, R];
export const DIM = { W, H, R, TH, SHUT };

// where the point `s` metres along the paper is while the sheet is open by h metres either side. Real paper: it winds onto the rolls.
// ends: which way each roll curls, 1 = to the front, -1 = to the back
function along(s, h, ends, bow, o, radii) {
  const a = Math.abs(s), e = s < 0 ? -1 : 1;
  if (a <= h) { const x = s / h * Math.PI / 2, c = Math.cos(x), d = -bow * Math.PI / h * c * Math.sin(x), m = Math.hypot(1, d); o[0] = s; o[1] = bow * c * c; o[2] = -d / m; o[3] = 1 / m; return o; }
  const f = ends[e < 0 ? 0 : 1], R = radii[e < 0 ? 0 : 1], q = (a - h) / RAD, r = R - TH * q / TAU, sn = Math.sin(q), cs = Math.cos(q);
  o[0] = e * (h + r * sn); o[1] = f * (R - r * cs); o[2] = -f * e * sn; o[3] = cs; return o;
}
// the sheet: index and uv never change, only positions and normals do
function sheetGeo(ends, plainBack) {
  const row = [], uv = [], idx = [], V = (x, s, side, n, t) => { row.push([x, s, side, n]); uv.push(...t); return row.length - 1; }, quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  const PH = 8 / 9 * H, PB = 6 / 9 * H;
  // front: the printed paper, then two plain steps into each roll
  for (let j = -11; j < 11; j++) { const s0 = sAt(j), s1 = sAt(j + 1), on = j >= -8 && j < 8, t = (u, s) => (on ? uvOf(A.paper, u, 0.5 - s / PH * 0.5) : CREAM); quad(V(-W, s0, 1, 0, t(0, s0)), V(W, s0, 1, 0, t(1, s0)), V(W, s1, 1, 0, t(1, s1)), V(-W, s1, 1, 0, t(0, s1))); }
  // back: plain silk, with the stamp in the middle
  const strip = (s0, s1, x0, x1, t) => quad(V(x1, s0, -1, 0, t(x1, s0)), V(x0, s0, -1, 0, t(x0, s0)), V(x0, s1, -1, 0, t(x0, s1)), V(x1, s1, -1, 0, t(x1, s1))), silk = () => SILK;
  for (let j = -N; j < N; j++) {
    const s0 = sAt(j), s1 = sAt(j + 1); if (plainBack) { strip(s0, s1, -W, W, silk); continue; }
    strip(s0, s1, -W, -PB, silk); strip(s0, s1, PB, W, silk); /* every row is cut in the same places, or hairline cracks show */ strip(s0, s1, -PB, PB, j < -6 || j >= 6 ? silk : (x, s) => uvOf(A.stamp, 0.5 - x / PB * 0.5, 0.5 - s / PB * 0.5));
  }
  // the cut edge, left and right: paper on the open sheet, silk where it is the rim of a roll
  for (const e of [-1, 1]) for (let j = -11; j < 11; j++) { const s0 = sAt(j), s1 = sAt(j + 1), t = j < -FLAT || j >= FLAT || plainBack ? SILK : CREAM, q = [V(e * W, s0, 1, e, t), V(e * W, s0, -1, e, t), V(e * W, s1, -1, e, t), V(e * W, s1, 1, e, t)]; e > 0 ? quad(...q) : quad(...q.reverse()); }
  const g = new THREE.BufferGeometry(), n = row.length; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData = { row, ends }; return g;
}
const _o = [0, 0, 0, 0];
function layPaper(g, open, fat = 0, bow = 0.028) {
  const { row, ends } = g.userData, p = g.attributes.position.array, n = g.attributes.normal.array, radii = fat ? EVEN.map((r, i) => mix(r, FAT[i], fat)) : EVEN, h = mix(H * Math.max(SHUT, open), NIP, fat), b = bow * sstep(0.3, 1, open);
  let ls = NaN; for (let i = 0; i < row.length; i++) { const [x, s, side, e] = row[i]; if (s !== ls) { along(s, h, ends, b, _o, radii); ls = s; } const k = side * TH / 2, q = i * 3; p[q] = x; p[q + 1] = _o[0] + _o[2] * k; p[q + 2] = _o[1] + _o[3] * k; if (e) { n[q] = e; n[q + 1] = n[q + 2] = 0; } else { n[q] = 0; n[q + 1] = _o[2] * side; n[q + 2] = _o[3] * side; } }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null; return h;
}

// a small geometry writer. part: 0 bottom roller, 1 top roller, 2 seal.
function writer() {
  const P = [], N2 = [], T = [], S = [], I = [], a = V3(), b = V3(), c = V3();
  const v = (p, n, t, part = 0) => { const l = Math.hypot(...n) || 1; P.push(...p); N2.push(n[0] / l, n[1] / l, n[2] / l); T.push(...t); S.push(part, 0, 0, 0); return P.length / 3 - 1; };
  const tri = (i, j, k) => { a.fromArray(P, i * 3); b.fromArray(P, j * 3).sub(a); c.fromArray(P, k * 3).sub(a); if (b.cross(c).lengthSq() < 1e-14) return; const m = (q) => N2[i * 3 + q] + N2[j * 3 + q] + N2[k * 3 + q]; b.x * m(0) + b.y * m(1) + b.z * m(2) >= 0 ? I.push(i, j, k) : I.push(i, k, j); };
  const quad = (i, j, k, l) => { tri(i, j, k); tri(i, k, l); };
  const done = (skin) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N2, 3)); g.setAttribute('uv', new F(T, 2)); if (skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', new F(S.map((x, i) => (i % 4 ? 0 : 1)), 4)); } g.setIndex(I); return g; };
  // turned on a lathe, axis along x from x0 in direction dir: prof = [[x, r], ...], hard corners where the profile bends sharply
  const lathe = (prof, seg, dir, x0, cy, cz, area, part, a0 = 0) => {
    const D = prof.slice(1).map((q, i) => { const dx = q[0] - prof[i][0], dr = q[1] - prof[i][1], l = Math.hypot(dx, dr); return [-dr / l, dx / l]; }), L = prof.at(-1)[0] - prof[0][0], round = (q, n) => Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg * TAU + a0, s = Math.sin(t), k = Math.cos(t); return v([x0 + dir * q[0], cy + k * q[1], cz + s * q[1]], [dir * n[0], k * n[1], s * n[1]], uvOf(area, i / seg, clamp((q[0] - prof[0][0]) / L, 0.02, 0.98)), part); });
    D.forEach((d, i) => { const nb = (o) => (o && o[0] * d[0] + o[1] * d[1] > 0.55 ? [o[0] + d[0], o[1] + d[1]] : d), r0 = round(prof[i], nb(D[i - 1])), r1 = round(prof[i + 1], nb(D[i + 1])); for (let k = 0; k < seg; k++) quad(r0[k], r0[k + 1], r1[k + 1], r1[k]); });
  };
  const disc = (x, r, seg, dir, cy, cz, area, part, a0 = 0) => { const n = [dir, 0, 0], m = v([x, cy, cz], n, uvOf(area, 0.5, 0.5), part), l = Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg * TAU + a0; return v([x, cy + Math.cos(t) * r, cz + Math.sin(t) * r], n, uvOf(area, 0.5 + Math.sin(t) * 0.5, 0.5 - Math.cos(t) * 0.5), part); }); for (let i = 0; i < seg; i++) tri(m, l[i], l[i + 1]); };
  return { v, tri, quad, done, lathe, disc };
}
// one plain turned end: a short neck, then a smooth knob. On the sealed roll, which is drawn 1.6 times as thick, it is made slimmer to keep its shape
const KNOB = [[0, 0.038], [0.016, 0.038], [0.024, 0.053], [0.04, 0.067], [0.062, 0.072], [0.084, 0.065], [0.1, 0.045], [0.107, 0]];
const rollers = {};
function rollerGeo(ends, sealed, rods = true) {
  return (rollers[ends.join() + sealed + rods] ??= (() => {
    const w = writer();
    for (const part of [0, 1]) for (const d of [-1, 1]) {
      w.disc(d * (W + 0.003), sealed ? R * (1 + TH * 0.3 / FAT[part]) : R + TH * 0.3, 14, d, 0, 0, A.coil, part, Math.PI / 2); if (rods) w.lathe(sealed ? KNOB.map(([x, r]) => [x, r * 0.78]) : KNOB, 16, d, d * W, 0, 0, A.wood, part);
    }
    if (sealed) seal(w);
    return w.done(true);
  })());
}
// what ties the shut scroll: one flat ribbon round it, and a round seal on the front and on the back
function seal(w) {
  const r = FAT[1] + TH / 2 + 0.006, y0 = NIP, z0 = FAT[1] - R, hw = 0.042, n = 20, P = (x, a, q) => [x, y0 + Math.cos(a) * q, z0 + Math.sin(a) * q], t = TIE;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, N1 = (q) => [0, Math.cos(q), Math.sin(q)]; w.quad(w.v(P(-hw, a, r), N1(a), t, 2), w.v(P(hw, a, r), N1(a), t, 2), w.v(P(hw, b, r), N1(b), t, 2), w.v(P(-hw, b, r), N1(b), t, 2));
    for (const e of [-1, 1]) w.quad(...[[a, r], [b, r], [b, r - 0.014], [a, r - 0.014]].map(([q, k]) => w.v(P(e * hw, q, k), [e, 0, 0], t, 2))); }
  for (const e of [1, -1]) { // a flat disc with one narrow bevel; its back sinks into the roll
    const S = 20, z = z0 + e * (r + 0.022), ringAt = (q, d, nr, nd) => Array.from({ length: S + 1 }, (_, i) => { const a = i / S * TAU, s = Math.sin(a), c = Math.cos(a); return w.v([s * q * e, y0 + c * q, z + e * d], [s * nr * e, c * nr, nd * e], uvOf(A.seal, 0.5 + s * q / 0.1 * 0.5, 0.5 - c * q / 0.1 * 0.5), 2); });
    const L = [[ringAt(0.098, -0.055, 1, 0), ringAt(0.098, -0.008, 1, 0)], [ringAt(0.098, -0.008, 1, 0.8), ringAt(0.09, 0, 0.5, 1)]], top = ringAt(0.09, 0, 0, 1), mid = w.v([0, y0, z], [0, 0, e], uvOf(A.seal, 0.5, 0.5), 2);
    for (const [a, b] of L) for (let i = 0; i < S; i++) w.quad(a[i], a[i + 1], b[i + 1], b[i]); for (let i = 0; i < S; i++) w.tri(top[i], top[i + 1], mid);
  }
}

// ===================================================================
// 5. The material
// ===================================================================
const looks = new Map();
function lookOf(o) { // one picture and one material for each different scroll, shared by every copy
  const key = JSON.stringify([o.id, o.school, o.face, o.color]); if (looks.has(key)) return looks.get(key);
  const m = K.mat('#ffffff', { finish: 'matte', map: K.paint(AW, AH, (g) => paintAtlas(g, o)), rim: 0, spec: 0, emissive: '#ffb27a', glow: 0.16 }); looks.set(key, m); return m;
}
function lookFor({ id = null, school = 'clockwork', emblem = null, color = null, face = 'spell' }) {
  const own = typeof emblem === 'function' ? emblem : EMBLEMS[emblem ?? id] || null, draw = face === 'school' ? (g) => fallback(g, { school }) : own;
  return lookOf({ id: face === 'school' ? 'school' : own ? emblem && typeof emblem !== 'function' ? emblem : id : null, school, face, color, emblem: draw });
}
// ===================================================================
// 6. The scroll
// ===================================================================
export const SPIN_Y = 0.7; const BIG = 1.12;
export function scroll(o = {}) { return o.size === 'mini' ? mini(o) : full(o); }
function full({ id = null, school = 'clockwork', emblem = null, color = null, face = 'spell', ends = [1, 1], rods = true } = {}) {
  const look = lookFor({ id, school, emblem, color, face });
  const M = new K.Model('scroll'), shut = face === 'mystery'; M.joint('spin', null, [0, SPIN_Y, 0]); M.joint('body', 'spin', [0, 0, shut ? -FAT[1] * BIG : -0.06]); M.J.body.userData.rest.s.setScalar(BIG); M.J.body.scale.setScalar(BIG);
  const g = sheetGeo(ends, shut), sheet = new THREE.Mesh(g, look); sheet.name = 'sheet'; sheet.castShadow = true; sheet.userData.keep = true;
  for (const [n, e] of [['bottom', 0], ['top', 1]]) M.joint(n, 'body', [0, (e ? 1 : -1) * H, ends[e] * R]); M.joint('seal', 'body', [0, 0, R]); M.J.body.add(sheet);
  const rig = new THREE.SkinnedMesh(rollerGeo(ends, shut, rods), look); rig.name = 'rollers'; rig.castShadow = rig.receiveShadow = true; rig.frustumCulled = false; M.J.body.add(rig);
  const bones = ['bottom', 'top', 'seal'].map((n) => M.J[n]); rig.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  M.joint('halo', null, [0, SPIN_Y, 0]); // empty: the game looks for it
  M.root.userData.scroll = { sheet: g, ends, shut }; setOpen(M.root, shut ? 0 : 1); return M.root;
}
// 0 = rolled shut, 1 = open, a little over 1 = pulled tight
export function setOpen(root, open) {
  const s = root.userData.scroll, J = root.userData.J; if (!s || !s.sheet) return; const fat = s.shut ? 1 - sstep(0, 0.45, open) : 0, h = layPaper(s.sheet, open, fat), roll = (H - h) / R;
  for (const [n, e] of [['bottom', 0], ['top', 1]]) { J[n].position.y = (e ? 1 : -1) * h; J[n].rotation.x = -(e ? 1 : -1) * s.ends[e] * roll; if (s.shut) { const r = mix(R, FAT[e], fat), k = r / R; J[n].position.z = s.ends[e] * r; J[n].scale.set(e ? 1 : 1 - 0.45 * fat, k, k); } }
}
export function idle(root, t) {
  const M = root.userData.model, J = M.rest(), s = root.userData.scroll; setOpen(root, s.shut ? 0 : 1 + 0.03 * Math.sin(t * 2.6 - 0.9));
  J.spin.position.y += 0.06 * Math.sin(t * 2.6); J.spin.rotation.y = t * 1.4; if (s.shut) { J.body.rotation.z = 0.22; J.body.scale.multiplyScalar(1.28); }
}

// Collecting it, 1.25 s: it snaps shut, leaps, bursts open to show its spell, holds, then rolls up and is gone.
// face = the way the camera is (yaw), from = its yaw when touched. Returns true when finished
export const COLLECT = 1.25;
const back = (u) => { const q = u - 1; return 1 + 2.4 * q * q * q + 1.4 * q * q; };
export function collect(root, t, { face = 0, from = 0 } = {}) {
  const J = root.userData.model.rest(), s = root.userData.scroll, u = clamp(t, 0, COLLECT), part = (a, b) => clamp((u - a) / (b - a), 0, 1);
  const shut = part(0, 0.13), leap = part(0.13, 0.4), wide = part(0.3, 0.58), away = part(0.92, 1.08), gone = part(1.02, COLLECT), start = s.shut ? 0 : 1;
  let open = mix(start, 0, K.ease(shut)); if (wide > 0) open = 1.06 * back(wide) - 0.06 * sstep(0.6, 0.8, u); if (away > 0) open = 1 - K.ease(away); setOpen(root, open);
  let d = (face - from) % TAU; if (d < 0) d += TAU; J.spin.rotation.y = from + (d + TAU) * (1 - Math.pow(1 - leap, 2.2));
  J.spin.position.y += -0.1 * Math.sin(shut * Math.PI / 2) * (1 - leap) + 0.62 * (1 - Math.pow(1 - leap, 2)) + 0.03 * Math.sin(part(0.4, 0.95) * Math.PI) - 0.3 * gone * gone;
  const q = shut < 1 ? 0.16 * shut : 0.16 * (1 - part(0.13, 0.2)) - 0.14 * Math.sin(part(0.16, 0.32) * Math.PI), pop = 1 + 0.16 * sstep(0.3, 0.55, u); J.spin.scale.set(pop * (1 + q * 0.6), pop * (1 - q), pop * (1 + q * 0.6)); if (gone) J.spin.scale.multiplyScalar(Math.max(0.001, 1 - gone * gone * (1.6 * gone - 0.6)));
  if (s.shut) { J.body.rotation.z = 0.22 * (1 - shut); J.body.scale.multiplyScalar(1 + 0.28 * (1 - shut)); J.seal.scale.setScalar(Math.max(0.001, 1 - part(0.24, 0.3))); }
  J.halo.position.y = J.spin.position.y; return t >= COLLECT;
}

// ===================================================================
// 7. The small one: 132 triangles, one draw. Its middle is the origin; it is half as big as the full scroll
// ===================================================================
let miniGeo = null;
function mini(o) {
  miniGeo ??= (() => {
    const w = writer(), pt = (x, y, n, t) => w.v([x, y, 0.028 * Math.cos(y / H * Math.PI / 2) ** 2], [0, 0, n], t), Q = [-1, -0.5, 0, 0.5, 1], cloth = () => SILK;
    for (let i = 0; i < 4; i++) { const [a, b] = [Q[i] * H, Q[i + 1] * H], v = (y) => clamp(0.5 - y / H * 0.5 * 9 / 8, 0, 1); w.quad(...[[-W, a], [W, a], [W, b], [-W, b]].map(([x, y]) => pt(x, y, 1, uvOf(A.paper, x / W / 2 + 0.5, v(y))))); w.quad(...[[-W, a], [W, a], [W, b], [-W, b]].map(([x, y]) => pt(x, y, -1, uvOf(A.stamp, 0.5 - x / W / 2, 0.5 - y / W / 2)))); }
    for (const e of [-1, 1]) {
      const y = e * H, z = R, ringAt = (x) => Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU; return w.v([x, y + Math.cos(a) * R, z + Math.sin(a) * R], [0, Math.cos(a), Math.sin(a)], cloth(x)); }), a = ringAt(-W), b = ringAt(W); for (let i = 0; i < 8; i++) w.quad(a[i], a[i + 1], b[i + 1], b[i]);
      for (const d of [-1, 1]) { const cap = Array.from({ length: 8 }, (_, i) => { const t = i / 8 * TAU; return w.v([d * W, y + Math.cos(t) * R, z + Math.sin(t) * R], [d, 0, 0], uvOf(A.coil, 0.5 + Math.sin(t) * 0.5, 0.5 + Math.cos(t) * 0.5)); }); for (let i = 1; i < 7; i++) w.tri(cap[0], cap[i], cap[i + 1]); w.lathe([[0, 0.036], [0.06, 0.075], [0.12, 0]], 5, d, d * W, y, z, A.wood, 0); }
    }
    const g = w.done(false); g.translate(0, 0, -0.05); g.scale(0.5, 0.5, 0.5); return g;
  })();
  const root = new THREE.Group(), m = new THREE.Mesh(miniGeo, lookFor({ ...o, face: o.face === 'mystery' ? 'school' : o.face })); root.name = 'scroll-mini'; m.name = 'mini'; m.castShadow = true; m.userData.keep = true; root.add(m); return root;
}

// ===================================================================
// 8. A whole pickup module from one line: export default spellPiece({ id: 'gust', label: 'Gust', school: 'tempest', type: 'bolt' })
// ===================================================================
export const HITBOX = [{ type: 'cylinder', size: [0.55, 1.35], sensor: true, note: 'walk into it to pick it up' }];
export const spellPiece = ({ label, blurb, views = [], ...spell }) => ({
  id: 'spell_' + spell.id, label, family: 'Spells', old: 'spell_' + spell.id, blurb: blurb || `A magic scroll with the ${label} spell painted on it.`,
  build: (o = {}) => scroll({ ...spell, face: o.face || 'spell' }), anims: ['idle', 'collect'], animate: (g, t, { anim = 'idle' } = {}) => (anim === 'collect' ? collect(g, t % 1.8) : idle(g, t)),
  hitbox: HITBOX, views: [{ label: 'The scroll' }, ...views], spell,
});
