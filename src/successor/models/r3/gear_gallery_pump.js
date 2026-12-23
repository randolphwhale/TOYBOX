// Boardwalk Shotgun: a chunky toy pump gun from a seaside shooting gallery. A folded tin body with a window onto its corks, a
// painted wooden stock and grip, a vented red sleeve over a navy barrel, a red wooden pump riding on a tin tube, and a big cream
// muzzle ring with three corks in its mouth. One painted picture, two draw calls (the pump slides).
// Weapon space: the middle of the fist is the origin, it shoots along +Z, Y up, metres. The barrel's axis is at y = AX.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { gearMat, atlas, colours, fill, fade, grain, crisp } from './_weapons_gear.js';
const { V3, THREE, sstep, mix, clamp, TAU, ease } = K;

const AX = 0.18, TUBE = 0, PUMP = [0, TUBE, 0.424], PL = 0.095, STROKE = 0.112; // PL: half the pump's length
export const MUZZLE = [0, AX, 0.65];
const DESIGN = { body: '#2b3f80', trim: '#e33b38', cream: '#f8ebd0', sight: '#ff9a26' };

// ---------- the painted picture. Where each material sits, in pixels
const S = 256, AT = {
  rec: [0, 0, 141, 132], recEdge: [141, 0, 19, 132], sleeve: [160, 0, 96, 84], pump: [160, 84, 56, 50], cork: [216, 84, 40, 40], corkSide: [216, 124, 40, 10],
  stock: [0, 134, 124, 86], stockEdge: [124, 134, 20, 86], grip: [144, 134, 40, 60], muzzle: [184, 134, 28, 86], barrel: [212, 134, 44, 60],
  tin: [144, 194, 40, 26], sight: [212, 194, 44, 26], rail: [0, 220, 124, 36], butt: [124, 220, 60, 36], dark: [184, 220, 24, 36], cream: [208, 220, 48, 36],
};
const px = (cell, s, t) => { const [x, y, w, h] = AT[cell]; return [(x + 1 + clamp(s, 0, 1) * (w - 2)) / S, 1 - (y + h - 1 - clamp(t, 0, 1) * (h - 2)) / S]; };
// the boxes of gun space (z across, y up) that the flat sides show: [z0, y0, z1, y1]
const BOX = { rec: [-0.12, -0.035, 0.215, 0.285], stock: [-0.41, 0.0, -0.06, 0.245], grip: [-0.105, -0.165, 0.075, 0.105] };
const PORT = [-0.03, 0.146, 0.165, 0.226], BAND = 0.128; // the cork window; top of the red band
const SLOT = [[0.24, 0.265], [0.29, 0.315], [0.34, 0.365], [0.39, 0.415]], SL = { z0: 0.21, z1: 0.445, R: 0.118, A: 124, up: 58, lo: 110, deep: 0.02 };

function paintAll(picked) {
  const C = colours(DESIGN, picked), N = (s) => C('body', s), R = (s) => C('trim', s), W = (s) => C('cream', s), O = (s) => C('sight', s);
  const navy = N(), navyD = N('#1f2a63'), navyL = N('#4a68b8'), navyE = N('#6b88d2'), ink = N('#141a44'), red = R(), redD = R('#a81b36'), redL = R('#f8604a'), redE = R('#ff8464'), cream = W(), creamD = W('#d8b088'), creamL = W('#fffbef');
  const bare = '#d3a468', cork = '#dba768', corkD = '#a86a35', corkL = '#f1cb92';
  const q = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // a rivet: a small dome with a shadow under it
  const rivet = (g, x, y, r, c, l, d) => { K.oval(g, x + 0.7, y + 1.1, r + 0.7, r + 0.6, K.hex(d, 0.75)); K.oval(g, x, y, r, r, c); K.oval(g, x - r * 0.28, y - r * 0.32, r * 0.5, r * 0.45, l); };
  // y in the picture for a height in gun space
  const yOf = (cell, h, y) => { const b = BOX[cell]; return h - 1 - (y - b[1]) / (b[3] - b[1]) * (h - 2); }, xOf = (cell, w, z) => { const b = BOX[cell]; return 1 + (z - b[0]) / (b[2] - b[0]) * (w - 2); };
  const body = (g, w, h, edge) => { // navy tin above, the red band and its cream line below: the side and the edges share it
    fill(g, w, h, edge ? navyE : navy); const yb = yOf('rec', h, BAND); if (!edge) { fade(g, 0, 0, w, yb * 0.7, navyL, 0.55, 'up'); fade(g, 0, yb - 34, w, 34, navyD, 0.6); }
    q(g, 0, yb, w, h - yb, edge ? redE : red); if (!edge) fade(g, 0, yb, w, h - yb, redD, 0.85);
    q(g, 0, yb - 2.5, w, 5, edge ? creamL : cream);
  };
  const cells = {
    rec: { shine: [0, 0.8], paint(g, w, h) {
      body(g, w, h); const yb = yOf('rec', h, BAND), Z = (z) => xOf('rec', w, z), Yp = (y) => yOf('rec', h, y), [a, b, c, d] = PORT;
      q(g, 0, yb + 2.5, w, 1.6, K.hex(redD, 0.6)); q(g, 0, yb - 3.6, w, 1.2, K.hex(ink, 0.45));
      // the folded lip round the window: dark seam outside, light edge inside
      const x0 = Z(a), y0 = Yp(d), pw = Z(c) - x0, ph = Yp(b) - y0; g.lineJoin = 'round';
      g.strokeStyle = K.hex(ink, 0.55); g.lineWidth = 3; g.strokeRect(x0 - 4.5, y0 - 4.5, pw + 9, ph + 9); g.strokeStyle = navyL; g.lineWidth = 5; g.strokeRect(x0 - 1.5, y0 - 1.5, pw + 3, ph + 3); g.strokeStyle = navyE; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0 - 3, y0 + ph + 3); g.lineTo(x0 - 3, y0 - 3); g.lineTo(x0 + pw + 3, y0 - 3); g.stroke();
      for (const [z, y] of [[-0.082, 0.216], [-0.092, 0.156], [0.193, 0.262]]) rivet(g, Z(z), Yp(y), 3.2, navyL, navyE, ink);
      fade(g, w - 9, 0, 9, h, ink, 0.4, 'right'); // the sleeve's shadow
    } },
    recEdge: { shine: [0, 0.8], paint(g, w, h) { body(g, w / 2, h, true); g.save(); g.translate(w / 2, 0); body(g, w / 2, h); q(g, 0, 0, w, 3, navyL); g.restore(); } }, // left: the bevel; right: ends, top and bottom
    sleeve: { shine: (g, w, h) => { fill(g, w, h, 'rgb(0,255,0)'); q(g, 0, 0, w * 0.045, h, '#000'); q(g, w * 0.955, 0, w, h, '#000'); }, paint(g, w, h) { // across: round the barrel; up: toward the muzzle
      fill(g, w, h, red); const X = (deg) => (deg + SL.A) / (2 * SL.A) * w, Yp = (z) => h - 1 - (z - SL.z0) / (SL.z1 + 0.008 - SL.z0) * (h - 2);
      fade(g, X(-64), 0, X(0) - X(-64), h, redL, 0.5, 'right'); fade(g, X(0), 0, X(64) - X(0), h, redL, 0.5, 'left'); fade(g, 0, 0, X(-78), h, redD, 0.9, 'left'); fade(g, X(78), 0, w - X(78), h, redD, 0.9, 'right');
      for (const s of [-1, 1]) for (const [u, v] of SLOT) { const xa = X(s > 0 ? SL.up : -SL.lo), xb = X(s > 0 ? SL.lo : -SL.up), ya = Yp(v), yb = Yp(u); q(g, xa - 1.4, ya - 1.6, xb - xa + 2.8, yb - ya + 3.2, redD); q(g, xa - 1.4, yb, xb - xa + 2.8, 1.8, redL); }
      q(g, 0, 0, w, 4, redE); q(g, 0, 5.4, w, 2, K.hex(redD, 0.75)); q(g, 0, h - 5, w, 5, K.hex(redD, 0.55)); // rolled front edge; shade against the body
    } },
    pump: { shine: [0, 0.45], paint(g, w, h) { // painted wood, up = toward the muzzle; the paint is worn along the ridges
      fill(g, w, h, red); for (let i = 0; i < 5; i++) grain(g, 5 + i * 11, -8 + (i % 2) * 14, h * 0.8 + (i % 3) * 9, 6, i % 2 ? redL : redD, 0.34, 2);
      fade(g, 0, 0, w, h * 0.0 + 1, redE, 0.6); const Yp = (z) => h - 1 - (z + PL) / (2 * PL) * (h - 2);
      for (const z of [-0.031, 0.031]) { const y = Yp(z), r = 0.0135 / (2 * PL) * (h - 2); q(g, 0, y - r, w, r * 2, redD); q(g, 0, y - r * 0.4, w, r * 0.8, R('#6d1030')); q(g, 0, y + r - 0.4, w, 1.8, redE); }
      q(g, 0, 0, w, 3, redE); q(g, 0, h - 3, w, 3, redE);
    } },
    cork: { paint(g, w, h) { // a cut end: pale face, worn rim, three pores of different size
      fill(g, w, h, corkD); K.oval(g, w / 2, h / 2, w * 0.45, h * 0.45, cork); K.oval(g, w * 0.47, h * 0.45, w * 0.35, h * 0.34, corkL); K.oval(g, w * 0.53, h * 0.55, w * 0.33, h * 0.32, cork);
      K.line(g, [[w * 0.62, h * 0.2], [w * 0.5, h * 0.42, w * 0.66, h * 0.66]], K.hex(corkD, 0.55), 1.6); K.oval(g, w * 0.32, h * 0.66, 2.2, 1.5, K.hex(corkD, 0.6), 0.6); // one crack and one pore, off centre so it is never a face
    } },
    corkSide: { paint(g, w, h) { fill(g, w, h, cork); fade(g, 0, 0, w, h, corkD, 0.9); q(g, 0, 0, w, 2, corkL); } },
    stock: { shine: [0, 0.3], paint(g, w, h) { // painted board: brush-soft grain under the paint, bare wood where hands and corners rub
      fill(g, w, h, navy); g.save(); g.translate(0, h); g.rotate(-Math.PI / 2); for (let i = 0; i < 9; i++) grain(g, 5 + i * 9.6, -20 + (i * 37 % 60), w * 0.62 + (i * 53 % 70), i % 2 ? 4.5 : 7, i % 2 ? navyL : navyD, i % 2 ? 0.6 : 0.65, 3 - (i % 3) * 3); g.restore();
      fade(g, 0, h * 0.5, w, h * 0.5, navyD, 0.55); fade(g, 0, 0, w, h * 0.35, navyL, 0.4, 'up'); fade(g, w - 26, 0, 26, h, ink, 0.6, 'right');
      for (const [c, k] of [[navyD, 1.4], [bare, 0]]) { K.poly(g, [[0, 0], [21 + k, 0], [17, 4 + k], [11, 5 + k], [9 + k, 9], [0, 8 + k]], c); K.poly(g, [[0, h], [26 + k, h], [20, h - 4 - k], [13, h - 5 - k], [9 + k, h - 10], [0, h - 13 - k]], c); } // rubbed corners at the butt
    } },
    stockEdge: { shine: [0, 0.3], paint(g, w, h) { // up the cell = forward along the gun. left: the bevel, right: top and underside
      fill(g, w, h, navyE); q(g, w / 2, 0, w / 2, h, navy); grain(g, w * 0.6, 4, h * 0.7, 2.6, navyL, 0.8, 0.6); grain(g, w * 0.72, h * 0.2, h * 0.95, 3, navyD, 0.8, -0.6); grain(g, w * 0.84, 10, h * 0.9, 2.6, navyL, 0.7, 0.5); grain(g, w * 0.95, h * 0.1, h * 0.8, 3, navyD, 0.8, -0.5);
      for (const [c, k] of [[navyD, 1.6], [bare, 0]]) { K.poly(g, [[0, h], [0, h - 9 - k], [w * 0.2, h - 11 - k], [w * 0.28, h - 20 - k], [w / 2, h - 27 - k], [w * 0.62, h - 14 - k], [w * 0.8, h - 6 - k], [w * 0.9, h - 12 - k], [w, h - 8 - k], [w, h]], c); } fade(g, 0, 0, w, 14, ink, 0.6, 'up');
    } },
    grip: { shine: [0, 0.3], paint(g, w, h) { fill(g, w, h, navy); for (let i = 0; i < 3; i++) grain(g, 8 + i * 12, -6 + i * 7, h * 0.8 + i * 8, 7, i % 2 ? navyL : navyD, 0.5, 2); fade(g, 0, 0, w, h * 0.4, ink, 0.65, 'up'); fade(g, 0, h * 0.7, w, h * 0.3, navyL, 0.35); } },
    barrel: { shine: [0, 0.9], paint(g, w, h) { // across: from the top line (0) to the underside (1); up: toward the muzzle
      fill(g, w, h, navy); fade(g, 0, 0, w * 0.45, h, navyL, 0.7, 'left'); fade(g, w * 0.5, 0, w * 0.5, h, navyD, 0.9, 'right'); fade(g, 0, 0, w, 14, ink, 0.6, 'up'); fade(g, 0, h - 40, w, 34, ink, 0.55); q(g, 0, h - 6, w, 6, ink);
    } },
    muzzle: { shine: (g, w, h) => { fill(g, w, h, 'rgb(0,150,0)'); q(g, 0, 0, w, h * 0.42, '#000'); }, paint(g, w, h) { // up the cell = along the outline, from behind the ring, over the lip, down the bore (top)
      fill(g, w, h, cream); fade(g, 0, h * 0.8, w, h * 0.2, creamD, 0.95); fade(g, 0, h * 0.44, w, h * 0.12, creamL, 0.9, 'up'); q(g, 0, h * 0.385, w, h * 0.055, creamL); q(g, 0, h * 0.35, w, h * 0.035, creamD);
      const k = g.createLinearGradient(0, h * 0.35, 0, 0); k.addColorStop(0, N('#3a3f78')); k.addColorStop(0.35, ink); k.addColorStop(1, '#0d0f2c'); g.fillStyle = k; g.fillRect(0, 0, w, h * 0.35);
      q(g, 0, h * 0.62, w, 1.6, K.hex(creamD, 0.9)); q(g, 0, h * 0.62 + 1.6, w, 1.2, creamL);
    } },
    tin: { shine: [1, 0], paint(g, w, h) { fill(g, w, h, '#c4ccd8'); fade(g, 0, 0, w, h, '#8a94aa', 0.5); fade(g, 0, 0, 8, h, '#5d6684', 0.8, 'left'); q(g, w - 4, 0, 4, h, '#eef3f8'); } }, // across = forward
    sight: { shine: [0, 0.7], paint(g, w, h) { fill(g, w, h, O()); fade(g, 0, 0, w, h * 0.45, O('#ffc552'), 0.9, 'up'); fade(g, 0, h * 0.55, w, h * 0.45, O('#d95f14'), 0.9); } },
    rail: { shine: [0, 0.5], paint(g, w, h) { // across = forward; the upper two thirds: the top with its sighting groove; below: the sides
      fill(g, w, h, cream); const m = 12; q(g, 0, m - 3.4, w, 6.8, creamD); q(g, 0, m - 3.4, w, 2.2, W('#a87f62')); q(g, 0, m + 3.4, w, 1.4, creamL); q(g, 0, 0, w, 1.6, creamL); q(g, 0, 24, w, 12, W('#ecd3ae')); fade(g, 0, 26, w, 10, creamD, 0.95);
    } },
    butt: { shine: [0, 0.35], paint(g, w, h) { // the plate that closes the stock, lying on its side: right = up. Two screws
      fill(g, w, h, cream); fade(g, w * 0.7, 0, w * 0.3, h, creamL, 0.9, 'right'); fade(g, 0, 0, w * 0.5, h, creamD, 0.75, 'left');
      for (const x of [0.17, 0.83]) { rivet(g, w * x, h * 0.5, 5, '#b4bdcc', '#d5dce6', '#8a6a58'); K.line(g, [[w * x - 3.6, h * 0.5], [w * x + 3.6, h * 0.5]], '#4a5272', 2); }
    } },
    dark: { paint(g, w, h) { fill(g, w, h, ink); fade(g, 0, 0, w, h, navyD, 0.8); } },
    cream: { shine: [0, 0.5], paint(g, w, h) { fill(g, w, h, cream); fade(g, 0, h * 0.5, w, h * 0.5, creamD, 0.9); q(g, 0, 0, w, 3, creamL); } },
  };
  for (const k in AT) cells[k].at = AT[k];
  const { map, shine } = atlas(S, cells); return gearMat({ map, shine });
}
const MATS = new Map();
const mat = (o) => { const p = o?.palette || {}, k = Object.keys(DESIGN).map((n) => String(p[n] || '').toLowerCase()).join(); return MATS.get(k) || MATS.set(k, paintAll(p)).get(k); };

// ---------- shapes
const raw = (pos, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; };
// a board: an outline [[z, y], ...] cut out, w thick along X, with one narrow bevel b. window: a hole [z0, y0, z1, y1] sunk `deep` into both faces.
// at(kind, z, y, x, edge, f) -> uv; f: across the bevel, 1 at the flat side; kind: 'side' | 'bevel' | 'rim' | 'wall' | 'floor'. skip: edges (by number) that nobody sees
function board(outline, w, b, at, { window: win = null, deep = 0.03, skip = [] } = {}) {
  const P = outline.map((q) => new THREE.Vector2(...q)), n = P.length; if (THREE.ShapeUtils.area(P) < 0) throw new Error('outline must run the other way');
  const I = P.map((p, i) => { // each edge moves in by its own bevel; a hidden edge stays where it is, so it can sit flush inside its neighbour
    const h = (i + n - 1) % n, u = p.clone().sub(P[h]).normalize(), v = P[(i + 1) % n].clone().sub(p).normalize(), d = skip.includes(h) ? 0 : b, e = skip.includes(i) ? 0 : b, det = u.x * v.y - u.y * v.x;
    return Math.abs(det) < 1e-4 ? new THREE.Vector2(p.x - u.y * d, p.y + u.x * d) : new THREE.Vector2(p.x + (v.x * d - u.x * e) / det, p.y + (v.y * d - u.y * e) / det);
  });
  let edge = -1; const pos = [], uv = [], tri = (kind, ...v) => { for (const [z, y, x] of v) { pos.push(x, y, z); uv.push(...at(kind, z, y, x, edge, (Math.abs(x) - X + b) / b)); } }, X = w / 2, x = X - b, H = win && [[win[0], win[1]], [win[0], win[3]], [win[2], win[3]], [win[2], win[1]]].map((q) => new THREE.Vector2(...q)), all = H ? [...I, ...H] : I;
  const flat = (kind, pts, F, s, d) => { for (const t of F) { let [a, e, c] = t.map((i) => pts[i]); if ((e.x - a.x) * (c.y - a.y) - (e.y - a.y) * (c.x - a.x) < 0) [e, c] = [c, e]; const v = [a, e, c].map((q) => [q.x, q.y, s * d]); s > 0 ? tri(kind, v[0], v[2], v[1]) : tri(kind, ...v); } };
  for (const s of [1, -1]) {
    const quad = (kind, a, d, da, db) => { const p = [a.x, a.y, s * da], q = [d.x, d.y, s * da], r = [a.X ?? a.x, a.Y ?? a.y, s * db], o = [d.X ?? d.x, d.Y ?? d.y, s * db]; s > 0 ? tri(kind, p, o, r, p, q, o) : tri(kind, p, r, o, p, o, q); };
    flat('side', all, THREE.ShapeUtils.triangulateShape(I, H ? [H] : []), s, X);
    for (let i = 0; i < n; i++) { if (skip.includes(i)) continue; edge = i; const j = (i + 1) % n; quad('bevel', { x: I[i].x, y: I[i].y, X: P[i].x, Y: P[i].y }, { x: I[j].x, y: I[j].y, X: P[j].x, Y: P[j].y }, X, x); }
    if (H) { for (let i = 0; i < 4; i++) quad('wall', H[i], H[(i + 1) % 4], X, X - deep); flat('floor', H, [[0, 1, 2], [0, 2, 3]], s, X - deep); }
  }
  for (let i = 0; i < n; i++) { if (skip.includes(i)) continue; edge = i; const a = P[i], d = P[(i + 1) % n]; tri('rim', [a.x, a.y, x], [d.x, d.y, -x], [a.x, a.y, -x], [a.x, a.y, x], [d.x, d.y, x], [d.x, d.y, -x]); }
  return crisp(raw(pos, uv), 28);
}
const rect = (z0, y0, z1, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
const over = (cell) => { const [a, b, c, d] = BOX[cell]; return (z, y) => [(z - a) / (c - a), (y - b) / (d - b)]; };
const recAt = (() => { const f = over('rec'); return (k, z, y, x) => (k === 'side' ? px('rec', ...f(z, y)) : k === 'floor' ? px('dark', 0.5, (y - PORT[1]) / 0.08) : k === 'wall' ? px('dark', 0.5, 0.9) : px('recEdge', k === 'bevel' ? 0.22 : 0.62 + x, f(z, y)[1])); })();
const woodAt = (cell) => { const f = over(cell); return (k, z, y, x, e, q) => (k === 'side' ? px(cell, ...f(z, y)) : px('stockEdge', k === 'bevel' ? 0.44 - q * 0.4 : 0.76 + x * 3, cell === 'grip' ? 0.3 + f(z, y)[1] * 0.6 : f(z, y)[0])); };
// a turned part along Z: profile [[radius, z], ...]; the uv runs t along the outline (or by `up`), s round it; no triangles on the axis
function turned(prof, seg, cell, fn, y = 0, turn = 0) {
  const pos = [], uv = [], pt = (i, a) => { const q = (a / seg) * TAU + turn, [r, z] = prof[i]; return [Math.sin(q) * r, y + Math.cos(q) * r, z]; };
  let L = 0; const len = [0]; for (let i = 1; i < prof.length; i++) len.push(L += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const add = (...v) => { for (const [i, a] of v) { const p = pt(i, a); pos.push(...p); uv.push(...px(cell, ...fn(a / seg, len[i] / L, prof[i], i))); } };
  for (let i = 0; i < prof.length - 1; i++) for (let a = 0; a < seg; a++) { if (prof[i][0] > 1e-6) add([i, a], [i + 1, a], [i, a + 1]); if (prof[i + 1][0] > 1e-6) add([i, a + 1], [i + 1, a], [i + 1, a + 1]); }
  return crisp(raw(pos, uv), 32);
}
const down = (u) => 1 - Math.abs(u * 2 - 1); // 0 on the top line, 1 underneath, so both flanks match and there is no seam
// the vented sleeve: bent tin that stands off the barrel, eight openings cut right through it
function sleeve() {
  const { z0, z1, R, A, up, lo, deep } = SL, pos = [], uv = [], E = 0.008, P = (a, z, r = R) => { const t = a * Math.PI / 180; return [Math.sin(t) * r, AX + Math.cos(t) * r, z, a]; };
  const quad = (...v) => { const wall = v[0].in; for (const i of [0, 2, 1, 0, 3, 2]) { const [x, y, z, a] = v[i]; pos.push(x, y, z); uv.push(...(wall ? px('sleeve', 0.02, 0.5) : px('sleeve', (a + A) / (2 * A), (z - z0) / (z1 + E - z0)))); } }, inner = (l) => { l[0].in = true; return l; }, G = [-A, -lo, -(up + lo) / 2, -up, -35, -12, 12, 35, up, (up + lo) / 2, lo, A];
  for (let i = 0; i < G.length - 1; i++) {
    const a = G[i], b = G[i + 1], m = Math.abs(a + b) / 2, cut = m > up && m < lo, runs = cut ? [z0, ...SLOT.flat(), z1] : [z0, z1];
    for (let k = 0; k < runs.length; k += 2) quad(P(a, runs[k]), P(b, runs[k]), P(b, runs[k + 1]), P(a, runs[k + 1]));
    if (cut) for (const [u, v] of SLOT) { quad(...inner([P(a, u, R - deep), P(b, u, R - deep), P(b, u), P(a, u)])); quad(...inner([P(a, v), P(b, v), P(b, v, R - deep), P(a, v, R - deep)])); }
    quad(P(a, z1), P(b, z1), P(b, z1 + E, R - E), P(a, z1 + E, R - E)); quad(P(a, z1 + E, R - E), P(b, z1 + E, R - E), P(b, z1 + E, R - deep - 0.008), P(a, z1 + E, R - deep - 0.008));
  }
  for (const s of [-1, 1]) {
    for (const [u, v] of SLOT) for (const [a, d] of [[up, 1], [lo, -1]]) { const p = [P(s * a, u), P(s * a, v), P(s * a, v, R - deep), P(s * a, u, R - deep)]; quad(...inner(s * d > 0 ? p.reverse() : p)); }
    const p = [P(s * A, z0), P(s * A, z1), P(s * A, z1, R - deep), P(s * A, z0, R - deep)]; quad(...(s > 0 ? p : p.reverse()));
  }
  return crisp(raw(pos, uv), 32);
}
// a cork, its cut end toward +Z at `z`. rot turns the picture on the end, so no two neighbours show the same crack
const corkEnd = (r, len, z, seg, rot, plain) => plain ? K.merge([turned([[r, z - len], [r, z]], seg, 'corkSide', (u, t) => [u, t * 0.8]), turned([[r, z], [0, z]], seg, 'cork', (u, t, q) => [0.5 + Math.sin(u * TAU + rot) * q[0] / r * 0.5, 0.5 + Math.cos(u * TAU + rot) * q[0] / r * 0.5])]) : K.merge([turned([[r, z - len], [r, z - r * 0.16], [r * 0.84, z]], seg, 'corkSide', (u, t) => [u, t]), turned([[r * 0.84, z], [0, z]], seg, 'cork', (u, t, q) => [0.5 + Math.sin(u * TAU + rot) * q[0] / r * 0.55, 0.5 + Math.cos(u * TAU + rot) * q[0] / r * 0.55])]);

let GEO;
function geos() {
  if (GEO) return GEO;
  const cream = (k, z, y) => px('cream', 0.5, k === 'bevel' ? 0.97 : 0.6);
  const parts = [
    // the wooden stock and grip run into the tin body
    board([[-0.385, 0.05], [-0.09, 0.086], [-0.09, 0.242], [-0.385, 0.234]], 0.126, 0.013, woodAt('stock'), { skip: [1, 3] }),
    board([[-0.412, 0.034], [-0.375, 0.034], [-0.375, 0.248], [-0.412, 0.248]], 0.148, 0.011, (k, z, y, x, e) => (k === 'rim' && e === 3 ? px('butt', (y - 0.034) / 0.214, 0.5 + x * 7) : px('cream', 0.5, k === 'bevel' ? 0.97 : k === 'side' ? 0.62 + y : 0.75))),
    board([[-0.1, -0.16], [0.01, -0.16], [0.072, 0.1], [-0.036, 0.1]], 0.1, 0.015, woodAt('grip'), { skip: [2] }),
    board([[-0.12, 0.075], [0.115, 0.075], [0.135, -0.035], [0.205, -0.035], [0.215, 0.07], [0.215, 0.285], [-0.07, 0.285], [-0.12, 0.236]], 0.18, 0.011, recAt, { window: PORT, deep: 0.034 }),
    turned([[0.094, 0.205], [0.094, 0.55]], 16, 'barrel', (u, t) => [down(u), t], AX), sleeve(),
    turned([[0.09, 0.548], [0.128, 0.548], [0.14, 0.56], [0.14, 0.632], [0.126, 0.65], [0.112, 0.65], [0.103, 0.636], [0.1, 0.554], [0, 0.554]], 16, 'muzzle', (u, t, q, i) => [u, i === 8 ? 1 : i === 7 ? 0.95 : t / 0.655], AX),
    // the tube the pump rides on, from the body's foot to a strap on the barrel
    turned([[0.034, 0.2], [0.034, 0.552], [0.026, 0.56], [0, 0.56]], 10, 'tin', (u, t, q) => [(q[1] - 0.2) / 0.36, 1 - down(u)], TUBE),
    board(rect(0.522, -0.018, 0.543, 0.11), 0.05, 0.006, cream, { skip: [2] }),
    // the sighting rail and the front sight
    board(rect(-0.05, 0.278, 0.43, 0.314), 0.076, 0.008, (k, z, y, x, e) => (k === 'rim' && e === 2 ? px('rail', (z + 0.05) / 0.48, 1 - (0.33 + x * 7.4) * 0.66) : k === 'bevel' ? px('rail', (z + 0.05) / 0.48, e === 2 ? 0.98 : 0.24) : px('rail', (z + 0.05) / 0.48, 0.06 + (y - 0.278) * 5)), { skip: [0] }),
    board([[0.375, 0.306], [0.425, 0.306], [0.418, 0.372], [0.39, 0.372]], 0.036, 0.007, (k, z, y) => px('sight', 0.5, (y - 0.306) / 0.066)),
    // trigger and guard
    board([[0.082, -0.002], [0.1, -0.012], [0.104, 0.08], [0.076, 0.08]], 0.03, 0.006, (k, z, y) => px('sight', 0.5, (y + 0.012) / 0.092), { skip: [2] }),
    board([[0.0, -0.074], [0.112, -0.074], [0.152, -0.04], [0.152, -0.02], [0.138, -0.024], [0.105, -0.054], [0.0, -0.054]], 0.042, 0.005, cream, { skip: [2, 3, 6] }),
  ];
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) parts.push(corkEnd(0.0285, 0.026, 0, 9, [0.7, 2.9, 4.6][i] + s * 0.5, true).rotateY(s * Math.PI / 2).translate(s * 0.078, (PORT[1] + PORT[3]) / 2, 0.0065 + i * 0.061));
  const pump = turned([[0.032, -PL], [0.064, -PL], [0.079, -0.082], [0.079, -0.045], [0.065, -0.031], [0.079, -0.017], [0.079, 0.017], [0.065, 0.031], [0.079, 0.045], [0.079, 0.082], [0.064, PL], [0.032, PL]], 12, 'pump', (u, t, q) => [down(u), (q[1] + PL) / (2 * PL)], 0, TAU / 24);
  const load = [0, 120, 240].map((a, i) => corkEnd(0.046, 0.03, 0.632, 10, [0.4, 2.2, 5][i]).translate(Math.sin(a * Math.PI / 180) * 0.052, AX + Math.cos(a * Math.PI / 180) * 0.052, 0)), n = load.reduce((q, g) => q + g.index.count, 0);
  const body = K.merge([...parts, ...load]);
  // one shot: a plain cork, about the game's 0.09 m shot radius, narrow end toward +Z
  const cork = K.merge([turned([[0.05, -0.078], [0.062, -0.066], [0.05, 0.066], [0.042, 0.074]], 10, 'corkSide', (u, t) => [u, 0.25 + t * 0.7]), ...[[0.05, -0.078, 1], [0.042, 0.074, 0]].map(([r, z, back]) => { const f = (u, t, q) => [0.5 + Math.sin(u * TAU) * q[0] / r * 0.44, 0.5 + Math.cos(u * TAU) * q[0] / r * 0.44]; return turned(back ? [[0, z], [r, z]] : [[r, z], [0, z]], 10, 'cork', f); })]);
  return (GEO = { body, pump, full: body.index.count, spent: body.index.count - n, cork });
}
// the bare weapon. opts.palette: { body, trim, cream, sight }. setGun(weapon, { pump: 0..1 slid back, loaded: corks in the mouth })
export function weapon(opts) {
  const G = geos(), m = mat(opts), M = new K.Model('gallery_pump'), b = G.body.clone();
  M.add(b, m, null, { name: 'gun' }); M.joint('pump', null, PUMP); M.add(G.pump, m, 'pump', { name: 'pumpGrip' }); M.socket('muzzle', null, MUZZLE);
  M.root.userData.gun = b; return M.root;
}
export function setGun(w, { pump = 0, loaded = true } = {}) { w.userData.model.J.pump.position.z = PUMP[2] - STROKE * pump; w.userData.gun.setDrawRange(0, loaded ? GEO.full : GEO.spent); }
// one shot, centred on the origin, flies along +Z
export function pellet(opts) { const m = new THREE.Mesh(geos().cork, mat(opts)); m.name = 'cork'; m.castShadow = true; return m; }
// ---------- the shot: six corks, as many and as tight as the game throws them (16 degrees across), and a short burst of smoke
const LOOP = 1.9, FIRE = 0.5, D2R = Math.PI / 180;
// each cork: degrees sideways, degrees up, how far ahead of the others, how it is turned about its own axis
const SHOT = [[-7.6, 1.2, 0.9, 0.4], [-3.2, -4.4, 1.08, 2.1], [-2.6, 4.6, 0.8, 3.7], [1.6, -0.4, 1.2, 5.2], [4.4, 4.6, 1, 1.2], [7.8, -3.2, 0.82, 2.9]], N = SHOT.length;
const span = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const state = (t) => { const T = ((t % LOOP) + LOOP) % LOOP, u = T - FIRE; return { u, kick: u > 0 ? sstep(0, 0.05, u) * (1 - sstep(0.07, 0.32, u)) : 0, pump: span(0.42, 0.6, u) * (1 - span(0.74, 0.92, u)), loaded: u < 0 || u > 0.8 }; };
const REST = { u: -1, kick: 0, pump: 0, loaded: true };
// the smoke: four uneven lobes. Where each drifts to (across, up, ahead), its size, when it starts to shrink and when it is gone
const LOBES = [[-0.14, 0.06, 0.1, 0.125, 0.12, 0.42], [0.13, 0.11, 0.17, 0.1, 0.09, 0.37], [0.07, -0.14, 0.14, 0.085, 0.07, 0.31], [-0.04, 0.02, 0.33, 0.075, 0.08, 0.34]];
let LOBE; const lobe = () => (LOBE ??= K.gradY(K.ball(1, 0.9, 1, 14), -0.7, 0.75, '#e88a4e', '#fff0d2')); // cream above, warm underneath
function burst(o) {
  const g = new THREE.Group(), many = (geo, m, n, name) => { const q = new THREE.InstancedMesh(geo, m, n); q.name = name; q.frustumCulled = false; g.add(q); return q; };
  const corks = many(geos().cork, mat(o), N, 'corks'), puff = many(lobe(), K.mat('#ffffff', { finish: 'crisp', vertexColors: true, glow: 0.12, emissive: '#ffb070' }), LOBES.length, 'puff'); corks.castShadow = true;
  g.userData = { corks, puff }; return g;
}
const _p = V3(), _s = V3(), _e = new THREE.Euler();
function poseBurst(g, u, reach = 1.7) {
  const { corks, puff } = g.userData, a = u / 0.62; corks.visible = a > 0 && a < 1; puff.visible = u > 0 && u < 0.42;
  if (corks.visible) {
    SHOT.forEach(([yaw, up, far, roll], i) => { const y = yaw * D2R, x = -up * D2R, d = 0.05 + reach * far * (1 - (1 - a) ** 1.6), s = Math.max(0.001, sstep(0, 0.07, a) * (1 - sstep(0.86, 1, a))); _m.compose(_p.set(Math.sin(y) * d, Math.sin(-x) * d - 0.22 * a * a, Math.cos(y) * d), _q.setFromEuler(_e.set(x, y, roll, 'YXZ')), _s.setScalar(s)); corks.setMatrixAt(i, _m); }); corks.instanceMatrix.needsUpdate = true;
  }
  if (puff.visible) {
    LOBES.forEach(([x, y, z, r, from, gone], i) => { const k = 1 - (1 - clamp(u / gone, 0, 1)) ** 2.4, s = Math.max(0.001, r * (0.35 + 0.65 * sstep(0, 0.06, u)) * (1 - clamp((u - from) / (gone - from), 0, 1) ** 1.6)); _m.compose(_p.set(x * k, y * k + 0.05 * k * k, 0.03 + z * k), _q.identity(), _s.set(s, s * (1 - 0.12 * k), s)); puff.setMatrixAt(i, _m); }); puff.instanceMatrix.needsUpdate = true;
  }
}

// ---------- 0: in the field
const HOVER = 0.72, LEAN = 0.22;
function field(o) { const M = new K.Model('gear_gallery_pump'), f = M.joint('float', null, [0, HOVER, 0]), w = weapon(o); w.rotation.set(-LEAN, Math.PI / 2, 0, 'YXZ'); w.position.set(-0.14, -0.13, 0); f.add(w); return M.root; }

// ---------- 1: held. The arms are short and the gun is close, so elbows bend: `target` is where the middle of the mitten goes, `thumb` which way the thumb looks
const _a = V3(), _b = V3(), _c = V3(), _x = V3(), _y = V3(), _z = V3(), _w = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), PALM = 0.108 * 0.92 * 1.25;
function setDown(bone, dir, thumb) { _y.copy(dir).negate().normalize(); _x.crossVectors(_y, thumb).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); bone.parent.getWorldQuaternion(_w).invert(); bone.quaternion.copy(_w.multiply(_q)); bone.updateWorldMatrix(false, true); }
function grab(pip, k, target, elbow, thumb) {
  const arm = pip.joints['arm' + k], fore = pip.joints['fore' + k], hand = pip.joints['hand' + k], home = (arm.userData.home ??= arm.position.clone()); arm.position.copy(home); hand.rotation.set(0, 0, 0);
  pip.reach(k, target); const L1 = pip.D.a1 * 1.25, L2 = pip.D.a2 * 1.25 + PALM; arm.getWorldPosition(_a); _b.copy(target).sub(_a); let d = _b.length(); _b.normalize();
  const over = d - (L1 + L2) * 0.992; if (over > 0) { const s = Math.min(over, 0.075); _a.addScaledVector(_b, s); arm.position.copy(arm.parent.worldToLocal(_c.copy(_a))); d -= s; } // a shrug: the shoulder goes along
  d = clamp(d, 0.13, (L1 + L2) * 0.999); const h = (L1 * L1 - L2 * L2 + d * d) / (2 * d), o = Math.sqrt(Math.max(0, L1 * L1 - h * h)); _c.copy(elbow).addScaledVector(_b, -elbow.dot(_b)).normalize();
  const E = _a.clone().addScaledVector(_b, h).addScaledVector(_c, o), th = thumb.clone(); arm.parent.updateWorldMatrix(true, false); setDown(arm, E.clone().sub(_a), th); setDown(fore, target.clone().sub(E), th);
}
// A shooter's stance: feet and chest turned to the gun's side, the face and the gun straight ahead (+Z), the gun out past his arm where the camera behind him sees it
const HOLD = V3(0.475, 0.58, -0.01), AIM = 0.2, FIST = V3(0, 0.004, -0.012), PALM_L = V3(0, -0.075, -0.03), TURN = 0.62, TWIST = 0.5;
function held(o) { const g = new THREE.Group(), pip = makePip(), w = weapon(o), b = burst(o); g.add(pip.root, w); w.userData.model.J.muzzle.add(b); g.userData = { pip, w, b }; return g; }
function animateHeld(g, t, { anim, dt = 1 / 60 } = {}) {
  const { pip, w, b } = g.userData, q = anim === 'idle' ? REST : state(t), j = q.kick, h = q.pump, B = pip.joints;
  pip.root.rotation.y = TURN; pip.pose(t, 'stand', dt);
  B.spine.rotation.set(0.26 - 0.1 * j - 0.03 * h, TWIST - 0.26 * h, 0); B.head.rotation.set(-0.02 - 0.06 * j, -(TURN + TWIST) + 0.26 * h + 0.1, 0.03);
  B.legL.rotation.set(-0.14, 0, -0.1); B.legR.rotation.set(0.12, 0, 0.1); B.shinL.rotation.x = B.shinR.rotation.x = 0.05; B.footL.rotation.set(0.09, -0.22, 0.1); B.footR.rotation.set(-0.17, 0.22, -0.1); B.hips.position.y = pip.D.hip;
  w.position.set(HOLD.x, HOLD.y + 0.004 * Math.sin(t * 2.1) + 0.012 * j - 0.012 * h, HOLD.z - 0.05 * j - 0.035 * h); w.rotation.set(-0.04 - 0.1 * j - 0.05 * h, AIM, 0, 'YXZ'); setGun(w, q); g.updateMatrixWorld(true);
  grab(pip, 'R', w.localToWorld(FIST.clone()), V3(0.6, -0.5, -0.8), V3(0.2, 0.5, -0.85).transformDirection(w.matrixWorld)); grab(pip, 'L', w.userData.model.J.pump.localToWorld(PALM_L.clone()), V3(-0.6, -1, -0.2 - 0.6 * h), V3(-0.25, 1, 0.3));
  poseBurst(b, q.u);
}

// ---------- 2: first person: placed and turned as src/play/firstPerson.js does it, carried over to the gallery's opening camera
const FK = Math.tan(38 * Math.PI / 180), EYE = V3(0.32 * FK, -0.29 * FK, -0.46), FS = 0.52;
function first(o) { const M = new K.Model('first_person'), eye = M.joint('eye', null, [0, 1, 0]), w = weapon(o), b = burst(o); eye.quaternion.setFromEuler(new THREE.Euler(-0.3, 0.6, 0, 'YXZ')); eye.add(w); w.userData.model.J.muzzle.add(b); M.root.userData.fp = { w, b }; return M.root; }
function animateFirst(g, t, { anim } = {}) {
  const { w, b } = g.userData.fp, q = anim === 'fire' ? state(t) : REST, p = V3(EYE.x, EYE.y + 0.005 * Math.sin(t * 2.1), EYE.z + 0.045 * q.kick), turn = new THREE.Quaternion().setFromUnitVectors(p.clone().negate().normalize(), V3(0, 0, 1));
  w.position.set(p.x / FS, p.y / FS, q.kick * 0.045 / FS); w.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.11 - 0.13 * q.kick, Math.PI + 0.16, 0, 'YXZ'))); setGun(w, q); poseBurst(b, q.u, 2.2);
}

export default {
  id: 'gear_gallery_pump', label: 'Boardwalk Shotgun', family: 'Weapons', old: 'gear_gallery_pump',
  blurb: 'A chunky painted pump gun from a seaside shooting gallery. Navy body, red vented sleeve and pump, cream rail and a big cream muzzle. It fires a spread of corks.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  palette: [{ key: 'body', label: 'Body, barrel and stock', design: DESIGN.body }, { key: 'trim', label: 'Sleeve and pump', design: DESIGN.trim }, { key: 'cream', label: 'Muzzle ring and rail', design: DESIGN.cream }, { key: 'sight', label: 'Sight and trigger', design: DESIGN.sight }],
  hitbox: [{ type: 'cylinder', size: [0.6, 1.2], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: held, animate: animateHeld, anims: ['fire', 'idle'], hitbox: [] },
    { label: 'First person', build: first, animate: animateFirst, anims: ['idle', 'fire'], ground: 'none', hitbox: [] },
  ],
  notes: `weapon(opts) is the bare gun: origin in the middle of the fist (the grip), shoots along +Z. Muzzle: (${MUZZLE.join(', ')}), also the empty node "muzzle"; set rec.muzzle to it (it sits 6 cm higher above the fist than in the last version). `
    + `The game finds nothing on this weapon by name. Node "pump" slides back ${STROKE} m along Z; setGun(weapon, { pump, loaded }) does that and hides the corks in the mouth after a shot. pellet(opts) is one cork. The view fires six corks inside 16 degrees, like the game. In the held view he faces and shoots along +Z with his body turned ${TURN + TWIST} rad toward the gun. `
    + 'opts.palette = { body, trim, cream, sight } recolours it; the material is shared by every copy with the same colours.',
};
