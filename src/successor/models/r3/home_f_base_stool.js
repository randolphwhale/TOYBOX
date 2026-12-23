// Third round. A turner's stool: three turned legs that swell where a steam-bent hoop is let into them and run up into the chamfered
// underside of a turned seat; on it a plump six-panel cushion with one cream cord and a covered button. Node: `cushion` (pivot on the seat, squash its scale y).
import { THREE, Model, TAU, lathe, clamp, sstep, smooth, tint } from '../worldkit.js';
import { WOOD, rgba, atlasMat, timber, grain, vgrad, lay } from './_furniture_paint.js';

const S = 256, SEAT = 0.44, N = 6, SUB = 4; // SEAT = top of the wooden rim: Pip's soles pass just above it. N panels, SUB strips each
const CLOTH = {
  rose: { base: '#f0606a', dark: '#a0204e', light: '#ffb0a0' },
  moon: { base: '#4a74dc', dark: '#2a2f86', light: '#92bcfa' },
  lilac: { base: '#a681e4', dark: '#5c319c', light: '#dcc0ff' },
};
const PIPING = { base: '#f8e3ba', dark: '#b5774a', light: '#fffaea' };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// shades of a colour a maker picks: the dark leans towards purple-red, the light away from it, both in proportion to how light the colour is
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
const shades = (c, h) => { const q = hsl(c), way = q.h > 0.4 && q.h < 0.9 ? h : -h; return { base: c, dark: hex(tint(c, -0.45 * q.l, 0.02, way)), light: hex(tint(c, 0.45 * (1 - q.l), 0.02, -way * 0.6)) }; };
const look = (opts) => {
  const c = opts.colors || {}, k = CLOTH[opts.color] ? opts.color : 'rose', w = c.wood;
  return { key: [k, w, c.cushion, c.piping].join(','), cloth: c.cushion ? shades(c.cushion, 0.03) : CLOTH[k], pipe: c.piping ? shades(c.piping, 0.03) : PIPING,
    frame: w ? shades(hex(tint(w, -0.24 * hsl(w).l)), 0.02) : WOOD.frame, panel: w ? shades(w, 0.02) : WOOD.panel, peg: w ? hex(tint(w, 0.4 * (1 - hsl(w).l))) : WOOD.pale.base };
};

// ---- the atlas: [x, y, w, h] in pixels
const R = { top: [0, 0, 146, 146], band: [3, 148, 136, 26], cord: [3, 177, 136, 11], button: [146, 0, 44, 44], under: [146, 46, 44, 142], leg: [192, 0, 64, 256], rim: [0, 191, 190, 42], hoop: [0, 235, 190, 21] };
function weave(g, x, y, w, h, c, k = 0.06) { // over-and-under threads, 4 px a stitch: soft from afar, cloth from close by
  for (let j = 0; j < h; j += 4) for (let i = 0; i < w; i += 4) { const o = (i + j) / 4 % 2; g.fillStyle = rgba(o ? c.dark : c.light, k); o ? g.fillRect(x + i, y + j, 4, 3) : g.fillRect(x + i, y + j, 3, 4); }
}
function drawAtlas(g, L) {
  const { cloth: c, pipe: p, frame: f, panel: n } = L;
  { const [x, y, w, h] = R.top, cx = x + w / 2, cy = y + h / 2, H = w / 2; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const spot = (dx, dy, r0, r1, col, a, b) => { const q = g.createRadialGradient(cx + dx * H, cy + dy * H, r0 * H, cx + dx * H, cy + dy * H, r1 * H); q.addColorStop(0, rgba(col, a)); q.addColorStop(1, rgba(col, b)); g.fillStyle = q; g.fillRect(x, y, w, h); };
    g.fillStyle = c.base; g.fillRect(x, y, w, h); weave(g, x, y, w, h, c);
    spot(-0.1, -0.12, 0.55, 1.15, c.dark, 0, 0.5); spot(-0.2, -0.1, 0.15, 0.85, c.light, 0.62, 0); // the dome turns away at its edge, and one broad light lies across it
    for (let i = 0; i < N; i++) { const a = i / N * TAU; for (const [lw, al] of [[12, 0.12], [6, 0.18], [2.2, 0.6]]) { const q = g.createRadialGradient(cx, cy, 0, cx, cy, H); q.addColorStop(0.2, rgba(c.dark, al)); q.addColorStop(0.92, rgba(c.dark, 0)); g.strokeStyle = q; g.lineWidth = lw; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * H, cy + Math.cos(a) * H); g.stroke(); } } // six creases, pulled in by the button and gone before the cord
    spot(0, 0, 0.13, 0.32, c.dark, 0.6, 0); g.restore(); }
  { const [x, y, w, h] = R.band; g.fillStyle = c.base; g.fillRect(x - 3, y, w + 6, h); weave(g, x - 4, y, w + 8, h, c); vgrad(g, x - 3, y, w + 6, h, [[0, rgba(c.dark, 0.45)], [0.2, rgba(c.dark, 0)], [0.45, rgba(c.dark, 0.06)], [0.75, rgba(c.dark, 0.34)], [1, rgba(c.dark, 0.8)]]); } // round the panel's middle: lit above, purple-red where it tucks under
  { const [x, y, w, h] = R.cord; g.save(); g.beginPath(); g.rect(x - 3, y - 1, w + 6, h + 2); g.clip(); vgrad(g, x - 3, y - 1, w + 6, h + 2, [[0, p.light], [0.45, p.base], [1, p.dark]]); g.strokeStyle = rgba(p.dark, 0.2); g.lineWidth = 2; for (let i = -2; i < 19; i++) { const q = x + i * w / 16; g.beginPath(); g.moveTo(q, y + h); g.lineTo(q + 6, y); g.stroke(); } g.restore(); } // 16 turns a panel, so the twist runs on past every join
  { const [x, y, w, h] = R.button; g.fillStyle = p.base; g.fillRect(x, y, w, h); weave(g, x, y, w, h, p); const q = g.createRadialGradient(x + w / 2, y + h / 2, w * 0.25, x + w / 2, y + h / 2, w * 0.52); q.addColorStop(0, rgba(p.dark, 0)); q.addColorStop(1, rgba(p.dark, 0.8)); g.fillStyle = q; g.fillRect(x, y, w, h); }
  { const [x, y, w, h] = R.leg; timber(g, x, y, w, h, { wood: f, along: 'y', n: 9, seed: 4, edge: 0 }); vgrad(g, x, y, w, 40, [[0, rgba(f.dark, 0.85)], [0.35, rgba(f.dark, 0.5)], [1, rgba(f.dark, 0)]]); vgrad(g, x, y + h - 26, w, 26, [[0, rgba(f.dark, 0)], [1, rgba(f.dark, 0.45)]]);
    const Y = (m) => y + h * (1 - m / LEG.up); // metres up the leg
    for (const [at, k] of [[0.044, 0.5], [0.238, 0.65]]) { const q = g.createLinearGradient(0, Y(at) - 14, 0, Y(at) + 5); q.addColorStop(0, rgba(f.dark, 0)); q.addColorStop(0.7, rgba(f.dark, k)); q.addColorStop(1, rgba(f.dark, 0)); g.fillStyle = q; g.fillRect(x, Y(at) - 14, w, 19); } // shade in the two turned steps
    g.fillStyle = rgba(f.light, 0.5); g.fillRect(x, Y(0.229), w, 2.5); g.fillRect(x, Y(0.036), w, 2);
    g.fillStyle = f.dark; g.beginPath(); g.ellipse(x + w / 2, Y(0.198), 5.4, 9.6, 0, 0, TAU); g.fill(); g.fillStyle = L.peg; g.beginPath(); g.ellipse(x + w / 2, Y(0.198), 4, 7.4, 0, 0, TAU); g.fill(); } // the pale peg that pins the hoop
  { const [x, y, w, h] = R.rim; g.fillStyle = n.base; g.fillRect(x, y, w, h); grain(g, x, y, w, 27, { wood: n, n: 5, seed: 3, k: 2.2 }); grain(g, x, y + 27, w, h - 27, { wood: n, n: 3, seed: 6, k: 2 });
    // from the top: top face 0..15 (dark where the cushion sits), light bevel 15..18, edge 18..29, chamfer turning under 29..42
    vgrad(g, x, y, w, 13, [[0, rgba(n.dark, 0.85)], [0.35, rgba(n.dark, 0.6)], [1, rgba(n.dark, 0)]]); g.fillStyle = rgba(n.light, 0.8); g.fillRect(x, y + 14.5, w, 3); g.fillStyle = rgba(n.dark, 0.14); g.fillRect(x, y + 18, w, 11); g.fillStyle = rgba(n.dark, 0.6); g.fillRect(x, y + 28, w, 1.6); vgrad(g, x, y + 29, w, 13, [[0, rgba(n.dark, 0.26)], [1, rgba(n.dark, 0.55)]]); }
  { const [x, y, w, h] = R.hoop; timber(g, x, y, w, h, { wood: f, n: 4, seed: 8, edge: 0.3 }); }
  { const [x, y, w, h] = R.under; timber(g, x, y, w, h, { wood: n, along: 'y', n: 6, seed: 5, edge: 0 }); g.fillStyle = rgba(n.dark, 0.35); g.fillRect(x, y, w, h); }
}

// ---- geometry
// quads between rows of points that already carry [x, y, z, px, py] (atlas pixels), outside facing out. grids: several such sheets, smoothed as one
function sheet(grids, cos = 0.5) {
  const pos = [], uv = [], put = (p) => { pos.push(p[0], p[1], p[2]); uv.push(p[3] / S, 1 - p[4] / S); };
  for (const rows of grids) for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < rows[j].length - 1; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1]; for (const p of [a, b, d, a, d, c]) put(p); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, cos);
}
// one ring-shaped strip of the cushion, bottom row to top row, as N grids; f(k 0..1 across the panel, j, angle) -> [r, y, px, py]
const around = (rows, f) => Array.from({ length: N }, (_, n) => Array.from({ length: rows }, (_, j) => Array.from({ length: SUB + 1 }, (_, i) => { const k = i / SUB, a = (n + k) / N * TAU, [r, y, px, py] = f(k, j, a); return [Math.sin(a) * r, y, Math.cos(a) * r, px, py]; })));
const puff = (k) => 1 - Math.abs(2 * k - 1) ** 3; // broad and full, falling away only near the crease
const inset = ([x, y, w, h], u, v) => [x + u * w, y + 0.5 + (1 - v) * (h - 1)];
// radius, height in a crease, in the middle of a panel, in the front crease. The game measures the seat in the front crease (z = 0.06) and holds
// Pip's trousers 4 cm above that spot, so this one lies deeper and the dome round it comes up to meet him
const TOP = [[0.203, 0.093, 0.093, 0.093], [0.186, 0.114, 0.117, 0.111], [0.147, 0.138, 0.147, 0.129], [0.1, 0.151, 0.165, 0.133], [0.05, 0.153, 0.168, 0.1305], [0.026, 0.151, 0.16, 0.155]];
const WALL = [[0.2, 0], [0.217, 0.024], [0.219, 0.062], [0.206, 0.09]];
function cushionGeos() {
  const [tx, ty, tw] = R.top, q = tw / 2 / 0.206;
  return [
    ...around(TOP.length, (k, j, a) => { const [r, side, hi, front] = TOP[j], lo = Math.cos(a) > 0.87 ? front : side; return [r, lo + (hi - lo) * puff(k), tx + tw / 2 + Math.sin(a) * r * q, ty + tw / 2 + Math.cos(a) * r * q]; }).map((g) => sheet([g], 0.4)), // panel by panel, so the creases stay crisp
    sheet(around(WALL.length, (k, j) => [...WALL[j], ...inset(R.band, k, WALL[j][1] / 0.09)]), -1),
    sheet(around(4, (k, j) => { const a = -1.6 + j / 3 * 4.3; return [0.205 + Math.cos(a) * 0.011, 0.093 + Math.sin(a) * 0.011, ...inset(R.cord, k, j / 3)]; }), -1), // the cord: three flats, its edges tucked against the cloth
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
    m.add(lay(lathe([[0.025, 0.148], [0.035, 0.158], [0.021, 0.171], [0, 0.174]], { seg: 12, fillet: 0, cos: -1 }), R.button, A, (x, y, z) => { const k = y < 0.15 ? 0.05 : 0.072; return [x / k + 0.5, 0.5 - z / k]; }), mat, { in: c, ao: false }); // its tucked-in edge takes the dark rim of the picture
    return m.done({ ao: 0.35, reach: 0.12 });
  },
  animate(g, t) { // somebody lands on it every 2.6 s
    const p = ((t % 2.6) + 2.6) % 2.6, q = Math.max(0, p - 0.1), k = -sstep(0, 0.1, p) * Math.exp(-4.2 * q) * Math.cos(12 * q) * (1 - sstep(1.8, 2.5, p)), c = g.getObjectByName('cushion');
    if (c) c.scale.set(1 - k * 0.1, clamp(1 + k * 0.4, 0.4, 1.4), 1 - k * 0.1);
  },
  variants: [{ label: 'Rose cushion', opts: { color: 'rose' } }, { label: 'Moon cushion', opts: { color: 'moon' } }, { label: 'Lilac cushion', opts: { color: 'lilac' } }],
  hitbox: [
    { type: 'cylinder', size: [0.23, SEAT], pos: [0, 0, 0], note: 'legs, hoop and seat' },
    { type: 'cylinder', size: [0.22, 0.165], pos: [0, SEAT, 0], bouncy: true, note: 'cushion, a small bounce' },
  ],
  blurb: 'A turned wooden stool with a plump six-panel cushion, one cream cord and a covered button. The flowers and the second cord are gone and the cushion is rounder and softer, so it looks like something to sit on.',
  notes: 'A turner\'s stool: three turned legs, pinned through a bent wooden hoop, carry a round seat. The cushion is sewn from six padded panels round a covered button, with a cream cord along its edge. The variants differ by colour alone: rose, blue and lilac. The cushion squashes and gives a small bounce when Pip lands on it.',
};
