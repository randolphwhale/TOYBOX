// Third round. A turner's stool: three turned legs that swell where a steam-bent hoop is let into them and run up into the chamfered
// underside of a turned seat; on it a six-panel tufted cushion with cream welts and a covered button. Node: `cushion` (pivot on the seat, squash its scale y).
import { THREE, Model, TAU, lathe, clamp, sstep, smooth, tint } from '../worldkit.js';
import { WOOD, rgba, atlasMat, timber, grain, innerShade, vgrad, lay } from './_furniture_paint.js';

const S = 256, SEAT = 0.44, N = 6, SUB = 4; // SEAT = top of the wooden rim: Pip's soles pass just above it. N panels, SUB strips each
const CLOTH = {
  rose: { base: '#f0606a', dark: '#a0204e', light: '#ffb0a0', motif: 'blossom' },
  moon: { base: '#4a74dc', dark: '#2a2f86', light: '#92bcfa', motif: 'crescent' },
  lilac: { base: '#a681e4', dark: '#5c319c', light: '#dcc0ff', motif: 'floret' },
};
const PIPING = { base: '#f8e3ba', dark: '#b5774a', light: '#fffaea' };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// shades of a colour a maker picks: the dark leans towards purple-red, the light away from it, both in proportion to how light the colour is
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
const shades = (c, h) => { const q = hsl(c), way = q.h > 0.4 && q.h < 0.9 ? h : -h; return { base: c, dark: hex(tint(c, -0.45 * q.l, 0.02, way)), light: hex(tint(c, 0.45 * (1 - q.l), 0.02, -way * 0.6)) }; };
const look = (opts) => {
  const c = opts.colors || {}, k = CLOTH[opts.color] ? opts.color : 'rose', w = c.wood;
  return { key: [k, w, c.cushion, c.piping].join(','), cloth: c.cushion ? { ...shades(c.cushion, 0.03), motif: CLOTH[k].motif } : CLOTH[k], pipe: c.piping ? shades(c.piping, 0.03) : PIPING,
    frame: w ? shades(hex(tint(w, -0.24 * hsl(w).l)), 0.02) : WOOD.frame, panel: w ? shades(w, 0.02) : WOOD.panel, peg: w ? hex(tint(w, 0.4 * (1 - hsl(w).l))) : WOOD.pale.base };
};

// ---- the atlas: [x, y, w, h] in pixels
const R = { panel: [0, 0, 144, 128], band: [0, 130, 144, 32], welt: [0, 163, 144, 12], self: [0, 177, 144, 12], button: [146, 0, 44, 44], under: [146, 46, 44, 142], leg: [192, 0, 64, 256], rim: [0, 191, 190, 42], hoop: [0, 235, 190, 21] };
const MOTIF = {
  blossom(g) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - TAU / 4; g.beginPath(); g.ellipse(Math.cos(a) * 9, Math.sin(a) * 9, 8, 6.4, a, 0, TAU); g.fill(); } },
  crescent(g) { g.beginPath(); g.arc(0, 0, 16, 0.25 * Math.PI, 1.75 * Math.PI); g.arc(7, 0, 12.4, 1.68 * Math.PI, 0.32 * Math.PI, true); g.closePath(); g.fill(); },
  floret(g) { for (let i = 0; i < 4; i++) { g.save(); g.rotate(TAU / 8 + i * TAU / 4); g.beginPath(); g.moveTo(2, 0); g.quadraticCurveTo(9, -10.5, 18, 0); g.quadraticCurveTo(9, 10.5, 2, 0); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); }, // lilac has four pointed petals
};
function weave(g, x, y, w, h, c) { // over-and-under threads, 4 px a stitch: soft from afar, cloth from close by
  for (let j = 0; j < h; j += 4) for (let i = 0; i < w; i += 4) { const o = (i + j) / 4 % 2; g.fillStyle = rgba(o ? c.dark : c.light, o ? 0.13 : 0.12); o ? g.fillRect(x + i, y + j, 4, 3) : g.fillRect(x + i, y + j, 3, 4); }
}
function drawAtlas(g, L) {
  const { cloth: c, pipe: p, frame: f, panel: n } = L;
  { const [x, y, w, h] = R.panel, cx = x + w / 2; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = c.base; g.fillRect(x, y, w, h); weave(g, x, y, w, h, c);
    const q = g.createRadialGradient(cx, y + 58, 6, cx, y + 58, 74); q.addColorStop(0, rgba(c.light, 0.34)); q.addColorStop(1, rgba(c.light, 0)); g.fillStyle = q; g.fillRect(x, y, w, h);
    g.save(); g.translate(cx, y + 50); g.scale(1.25, 1.25); g.fillStyle = rgba(c.dark, 0.35); g.save(); g.translate(0, 2.5); MOTIF[c.motif](g); g.restore(); g.fillStyle = p.base; MOTIF[c.motif](g); if (c.motif !== 'crescent') { g.fillStyle = c.base; g.beginPath(); g.arc(0, 0, c.motif === 'floret' ? 3.2 : 4.6, 0, TAU); g.fill(); } g.restore();
    // the pleat on both sides: panel is a wedge from the button (bottom middle) to the welt (top)
    for (const s of [-1, 1]) for (const [lw, a] of [[24, 0.1], [13, 0.17], [6, 0.32], [3, 0.55]]) { g.strokeStyle = rgba(c.dark, a); g.lineWidth = lw; g.beginPath(); g.moveTo(cx, y + h); g.lineTo(cx + s * w / 2, y + h * 0); g.stroke(); }
    vgrad(g, x, y, w, 12, [[0, rgba(c.dark, 0.5)], [1, rgba(c.dark, 0)]]); const b = g.createRadialGradient(cx, y + h, 8, cx, y + h, 46); b.addColorStop(0, rgba(c.dark, 0.75)); b.addColorStop(1, rgba(c.dark, 0)); g.fillStyle = b; g.fillRect(x, y, w, h); g.restore(); }
  { const [x, y, w, h] = R.band; g.fillStyle = c.base; g.fillRect(x, y, w, h); weave(g, x, y, w, h, c); vgrad(g, x, y, w, h, [[0, rgba(c.dark, 0.5)], [0.2, rgba(c.dark, 0.05)], [0.4, rgba(c.light, 0.16)], [1, rgba(c.dark, 0.38)]]);
    innerShade(g, x, y, w, h, { sides: 'lr', size: 14, color: c.dark, a: 0.4 }); g.fillStyle = rgba(c.dark, 0.6); g.fillRect(x, y, 2, h); g.fillRect(x + w - 2, y, 2, h); }
  for (const [[x, y, w, h], q] of [[R.welt, p], [R.self, c]]) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); vgrad(g, x, y, w, h, [[0, q.light], [0.45, q.base], [1, q.dark]]); g.strokeStyle = rgba(q.dark, 0.35); g.lineWidth = 2; for (let i = -9; i < w; i += 9) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 7, y); g.stroke(); } g.restore(); }
  { const [x, y, w, h] = R.button; g.fillStyle = p.base; g.fillRect(x, y, w, h); weave(g, x, y, w, h, { dark: p.dark, light: p.light }); const q = g.createRadialGradient(x + w / 2, y + h / 2, w * 0.25, x + w / 2, y + h / 2, w * 0.52); q.addColorStop(0, rgba(p.dark, 0)); q.addColorStop(1, rgba(p.dark, 0.8)); g.fillStyle = q; g.fillRect(x, y, w, h); }
  { const [x, y, w, h] = R.leg; timber(g, x, y, w, h, { wood: f, along: 'y', n: 9, seed: 4, edge: 0 }); vgrad(g, x, y, w, 40, [[0, rgba(f.dark, 0.85)], [0.35, rgba(f.dark, 0.5)], [1, rgba(f.dark, 0)]]); vgrad(g, x, y + h - 26, w, 26, [[0, rgba(f.dark, 0)], [1, rgba(f.dark, 0.45)]]);
    const Y = (m) => y + h * (1 - m / LEG.up); // metres up the leg
    for (const [at, k] of [[0.044, 0.5], [0.238, 0.65]]) { const q = g.createLinearGradient(0, Y(at) - 14, 0, Y(at) + 5); q.addColorStop(0, rgba(f.dark, 0)); q.addColorStop(0.7, rgba(f.dark, k)); q.addColorStop(1, rgba(f.dark, 0)); g.fillStyle = q; g.fillRect(x, Y(at) - 14, w, 19); } // shade in the two turned steps
    g.fillStyle = rgba(f.light, 0.5); g.fillRect(x, Y(0.229), w, 2.5); g.fillRect(x, Y(0.036), w, 2);
    g.fillStyle = f.dark; g.beginPath(); g.ellipse(x + w / 2, Y(0.198), 5.4, 9.6, 0, 0, TAU); g.fill(); g.fillStyle = L.peg; g.beginPath(); g.ellipse(x + w / 2, Y(0.198), 4, 7.4, 0, 0, TAU); g.fill(); } // the pale peg that pins the hoop
  { const [x, y, w, h] = R.rim; g.fillStyle = n.base; g.fillRect(x, y, w, h); grain(g, x, y, w, 27, { wood: n, n: 5, seed: 3, k: 2.2 }); grain(g, x, y + 27, w, h - 27, { wood: n, n: 3, seed: 6, k: 2 });
    // from the top: top face 0..15 (dark where the cushion sits), light bevel 15..18, edge 18..29, chamfer turning under 29..42
    vgrad(g, x, y, w, 13, [[0, rgba(n.dark, 0.8)], [0.5, rgba(n.dark, 0.7)], [1, rgba(n.dark, 0)]]); g.fillStyle = rgba(n.light, 0.8); g.fillRect(x, y + 14.5, w, 3); g.fillStyle = rgba(n.dark, 0.14); g.fillRect(x, y + 18, w, 11); g.fillStyle = rgba(n.dark, 0.6); g.fillRect(x, y + 28, w, 1.6); vgrad(g, x, y + 29, w, 13, [[0, rgba(n.dark, 0.26)], [1, rgba(n.dark, 0.55)]]); }
  { const [x, y, w, h] = R.hoop; timber(g, x, y, w, h, { wood: f, n: 4, seed: 8, edge: 0.3 }); }
  { const [x, y, w, h] = R.under; timber(g, x, y, w, h, { wood: n, along: 'y', n: 6, seed: 5, edge: 0 }); g.fillStyle = rgba(n.dark, 0.35); g.fillRect(x, y, w, h); }
}

// ---- geometry
// quads between rows of points that already carry [x, y, z, px, py] (atlas pixels), outside facing out
function sheet(rows, cos = 0.5) {
  const pos = [], uv = [], put = (p) => { pos.push(p[0], p[1], p[2]); uv.push(p[3] / S, 1 - p[4] / S); };
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < rows[j].length - 1; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1]; for (const p of [a, b, d, a, d, c]) put(p); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, cos);
}
// one ring-shaped strip of the cushion, bottom row to top row, panel by panel; f(k 0..1 across the panel, j, angle) -> [r, y, px, py]
function around(rows, f, cos) {
  const out = []; for (let n = 0; n < N; n++) out.push(sheet(Array.from({ length: rows }, (_, j) => Array.from({ length: SUB + 1 }, (_, i) => { const k = i / SUB, a = (n + k) / N * TAU, [r, y, px, py] = f(k, j, a); return [Math.sin(a) * r, y, Math.cos(a) * r, px, py]; })), cos)); return out;
}
const puff = (k) => { const q = 2 * k - 1; return 1 - q * q; };
const inset = ([x, y, w, h], u, v) => [x + 0.5 + u * (w - 1), y + 0.5 + (1 - v) * (h - 1)];
// radius, height in the seam, height in the middle of a panel. The seam that runs to the front is where the game measures the seat (z = 0.06)
const TOP = [[0.203, 0.106, 0.107], [0.19, 0.121, 0.139], [0.155, 0.13, 0.16], [0.11, 0.135, 0.17], [0.066, 0.133, 0.17], [0.022, 0.127, 0.144]];
const RO = TOP[0][0];
function cushionGeos() {
  const wall = [[0.208, 0.012], [0.213, 0.05], [0.206, 0.1]], half = Math.PI / N;
  const welt = (r, y, to, a0, a1, n, k = 0.011) => around(n + 1, (u, j) => { const a = a0 + j / n * (a1 - a0); // n flats round the cord, its edges tucked against the cloth
      return [r + Math.cos(a) * k, y + Math.sin(a) * k, ...inset(to, u, j / n)]; }, -1);
  return [
    ...around(TOP.length, (k, j, a) => { const [r, lo, hi] = TOP[j], d = (k - 0.5) * 2 * half; return [r, lo + (hi - lo) * puff(k), ...inset(R.panel, 0.5 + Math.sin(d) * r / (RO * Math.sin(half)) * 0.5, Math.cos(d) * r / RO)]; }, 0.4),
    ...around(wall.length, (k, j) => [wall[j][0] - 0.003 * (1 - puff(k)), wall[j][1], ...inset(R.band, k, j / 2)], 0.4),
    ...welt(0.205, 0.106, R.welt, -1.6, 2.7, 3), ...welt(0.206, 0.0095, R.self, -1.3, 2.3, 3),
  ];
}
const leg = () => lathe([[0, 0], [0.022, 0], [0.028, 0.007], [0.0275, 0.034], [0.022, 0.048], [0.037, 0.178], [0.037, 0.226], [0.028, 0.236], [0.036, LEG.up]], { seg: 8, fillet: 0, cos: 0.6 }).rotateY(Math.PI); // the texture's seam faces inwards
// a strip of grain runs half way round and back again, so its ends always meet
const thereAndBack = (g) => { const u = g.attributes.uv; let m = 0; for (let i = 0; i < u.count; i++) m = Math.max(m, u.getX(i)); for (let i = 0; i < u.count; i++) u.setX(i, 1 - Math.abs(2 * u.getX(i) / m - 1)); return g; };
const LEG = { top: 0.142, foot: 0.213, len: 0.4, up: 0.405 }; const lean = Math.atan2(LEG.foot - LEG.top, LEG.len), HOOP = 0.195;

export default {
  id: 'home_f_base_stool', label: 'Stool', family: 'Furniture', size: [0.5, 0.6, 0.5],
  palette: [{ key: 'wood', label: 'Wood', design: '#dea75f' }, { key: 'cushion', label: 'Cushion', design: '#f0606a' }, { key: 'piping', label: 'Piping', design: '#f8e3ba' }],
  build(opts = {}) {
    const L = look(opts), mat = atlasMat('stool:' + L.key, S, S, (g) => drawAtlas(g, L), { glow: 0.18 }), m = new Model(), A = [S, S];
    const one = leg(); { const P = one.attributes.position, u = one.attributes.uv; for (let i = 0; i < P.count; i++) u.setY(i, P.getY(i) / LEG.up); } const stand = lay(one, R.leg, A); { const P = stand.attributes.position, sole = Array.from({ length: P.count }, (_, i) => P.getY(i) < 1e-4); stand.rotateX(-lean).translate(0, 0, LEG.foot); sole.forEach((b, i) => { if (b) P.setY(i, 0); }); } // splayed, but standing flat
    for (let i = 0; i < 3; i++) m.add(stand, mat, { r: [0, (i * 2 + 1) * TAU / 6, 0] });
    { const r = LEG.foot - (LEG.foot - LEG.top) * HOOP / LEG.len, h = 0.017, w = 0.01, q = [[r - w, HOOP - h], [r + w, HOOP - h], [r + w, HOOP + h], [r - w, HOOP + h], [r - w, HOOP - h]]; m.add(lay(thereAndBack(lathe(q, { seg: 18, fillet: 0, cos: 0.8 })), R.hoop, A), mat); }
    m.add(lay(thereAndBack(lathe([[0.196, 0.376], [0.247, 0.4], [0.247, SEAT - 0.008], [0.239, SEAT], [0.195, SEAT]], { seg: 24, fillet: 0, cos: 0.8 })), R.rim, A), mat);
    m.add(lay(lathe([[0, 0.376], [0.196, 0.376]], { seg: 24, fillet: 0, cos: 0.8 }), R.under, A, (x, y, z) => [x / 0.4 + 0.5, z / 0.4 + 0.5]), mat);
    const c = m.node('cushion', [0, SEAT, 0]); for (const g of cushionGeos()) m.add(g, mat, { in: c });
    m.add(lay(lathe([[0.034, 0.129], [0.031, 0.144], [0.016, 0.152], [0, 0.154]], { seg: 12, fillet: 0, cos: -1 }), R.button, A, (x, y, z) => [x / 0.066 + 0.5, 0.5 - z / 0.066]), mat, { in: c });
    return m.done({ ao: 0.35, reach: 0.12 });
  },
  animate(g, t) { // somebody lands on it every 2.6 s
    const p = ((t % 2.6) + 2.6) % 2.6, q = Math.max(0, p - 0.1), k = -sstep(0, 0.1, p) * Math.exp(-4.2 * q) * Math.cos(12 * q) * (1 - sstep(1.8, 2.5, p)), c = g.getObjectByName('cushion');
    if (c) c.scale.set(1 - k * 0.1, clamp(1 + k * 0.4, 0.4, 1.4), 1 - k * 0.1);
  },
  variants: [{ label: 'Rose cushion', opts: { color: 'rose' } }, { label: 'Moon cushion', opts: { color: 'moon' } }, { label: 'Lilac cushion', opts: { color: 'lilac' } }],
  hitbox: [
    { type: 'cylinder', size: [0.23, SEAT], pos: [0, 0, 0], note: 'legs, hoop and seat' },
    { type: 'cylinder', size: [0.22, 0.17], pos: [0, SEAT, 0], bouncy: true, note: 'cushion, a small bounce' },
  ],
  notes: 'A turner\'s stool: three turned legs, pinned through a bent wooden hoop, carry a round seat. The cushion is sewn from six padded panels round a covered button, with a cream cord along its edge. Rose has blossoms, Moon has crescents and Lilac has lilac florets; the cushion squashes and gives a small bounce when Pip lands on it.',
};
