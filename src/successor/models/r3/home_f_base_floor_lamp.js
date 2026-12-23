// Third round: the Bluebell lamp. One stem of steam-bent wood grows out of a turned foot, bows out and arches over like a flower stalk,
// and a six-gore cloth bell hangs from the end of it. Lit, the cloth glows from inside; everything soft about the light is painted.
// Nodes: `shade` (pivot at the end of the stem, where the bell hangs) and in it `glowLamp`, the lit cloth and bulb: hide it and the lamp is off. opts: state 'on' | 'off', color = the shade, colors = { Wood, Shade, Trim }.
import { Model, M, THREE, lathe, tube, ball, skinGrid, smooth, mix, sstep, clamp, TAU, V3 } from '../worldkit.js';
import { WOOD, rgba, atlas, timber, grain, lay } from './_furniture_paint.js';
const BLUE = '#5f98f2', YELLOW = '#ffc736', ROSE = '#ff7f9d', MINT = '#4fd0a4', TRIM = '#fff0cd';
const PIVOT = [0.045, 1.575, 0], GORES = 6, SUB = 4, A = 256;
const R = { pole: [0, 0, 40, 256], foot: [44, 128, 128, 128], out: [176, 0, 80, 200], ins: [44, 0, 64, 124], bulb: [112, 0, 60, 40], cord: [112, 88, 60, 8] };
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const shift = (c, h, s, l) => hex(new THREE.Color(c).offsetHSL(h, s, l));
const blend = (a, b, t) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), k = (s) => Math.round(mix(p >> s & 255, q >> s & 255, t)); return '#' + ((1 << 24) | (k(16) << 16) | (k(8) << 8) | k(0)).toString(16).slice(1); };
const deeper = (c, k = 1) => { const o = new THREE.Color(c).getHSL({}); return blend(c, o.h > 0.02 && o.h < 0.22 ? '#a03a08' : '#4b2382', 0.34 * k); }; // cloth shadow leans to violet, of yellow and orange cloth to rust
const woods = (c) => (c ? { base: hex(c), dark: blend(hex(c), '#3a1408', 0.6), light: blend(hex(c), '#ffe9b0', 0.62) } : WOOD.frame);

// ------------------------------------------------------------------ the one atlas
function picture(shade, trim, W, lit) {
  return atlas(['lamp3', shade, trim, W.base, lit].join(), A, A, (g) => {
    g.fillStyle = W.base; g.fillRect(0, 0, A, A);
    const grad = (x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of st) q.addColorStop(t, c); return q; };
    // stem: grain runs up it; a dark seam below, polished light above
    { const [x, y, w, h] = R.pole; timber(g, x, y, w, h, { wood: W, along: 'y', n: 7, seed: 3, k: 2.3, edge: 0 }); }
    // turned foot, seen from above: straight grain, then the turner's rings
    { const [x, y, w, h] = R.foot, cx = x + w / 2, cy = y + h / 2, ring = (r, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, r * w / 2, 0, TAU); g.stroke(); };
      g.fillStyle = W.base; g.fillRect(x, y, w, h); g.fillStyle = rgba(W.light, 0.16); g.fillRect(x, y, w, h); grain(g, x, y, w, h, { wood: W, n: 9, seed: 5, k: 1.4 });
      ring(0.92, rgba(W.dark, 0.26), 11); ring(0.725, rgba(W.light, 0.8), 3); ring(0.53, rgba(W.dark, 0.3), 9); ring(0.5, rgba(W.dark, 0.7), 2.6); ring(0.405, rgba(W.light, 0.7), 3);
      ring(0.23, rgba(W.dark, 0.45), 8); }
    // one gore of the bell, outside. Bottom of the rectangle = hem
    { const [x, y, w, h] = R.out, hemY = y + h * 0.9, D = deeper(shade), L = blend(shade, '#ffffff', 0.4), cream = '#fff0d8';
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.fillStyle = lit ? grad(0, y, 0, y + h, [[0, shade], [0.16, blend(shade, '#ffe0a0', 0.3)], [0.34, blend(shade, '#ffdc6e', 0.92)], [0.54, '#ffefa4'], [0.7, blend(shade, '#ffd768', 0.94)], [0.84, blend(shade, cream, 0.4)], [0.92, shade]])
        : grad(0, y, 0, y + h, [[0, deeper(shade, 0.9)], [0.22, shade], [0.6, blend(shade, '#ffffff', 0.12)], [0.8, shade], [0.9, deeper(shade, 0.5)], [1, D]]); g.fillRect(x, y, w, h);
      // weave: soft threads down the gore
      for (let i = 1; i < 10; i++) { g.fillStyle = lit ? (i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(232,150,40,0.13)') : rgba(i % 2 ? L : D, 0.1); g.fillRect(x + w * i / 10 - 2, y, 4, h); }
      // ribs: the wire shows through at both sides of every gore, with a soft shadow beside it
      for (const s of [0, 1]) { const e = x + s * w, d = s ? -1 : 1; g.fillStyle = grad(e, 0, e + d * w * 0.3, 0, lit ? [[0, 'rgba(226,120,70,0.55)'], [0.35, 'rgba(236,150,70,0.22)'], [1, 'rgba(240,160,70,0)']] : [[0, rgba(D, 0.7)], [0.3, rgba(D, 0.3)], [1, rgba(D, 0)]]); g.fillRect(Math.min(e, e + d * w * 0.3), y, w * 0.3, h); g.fillStyle = rgba(deeper(shade, 1.5), lit ? 0.55 : 0.6); g.fillRect(s ? e - 2.5 : e, y, 2.5, h); }
      if (!lit) { g.fillStyle = grad(x, 0, x + w, 0, [[0.2, rgba(L, 0)], [0.42, rgba(L, 0.45)], [0.7, rgba(L, 0)]]); g.fillRect(x, y, w, h * 0.88); }
      // hem: a bound edge with a shadow over it
      g.fillStyle = grad(0, hemY - 14, 0, hemY, [[0, rgba(D, 0)], [1, rgba(D, lit ? 0.25 : 0.5)]]); g.fillRect(x, hemY - 14, w, 14);
      g.fillStyle = lit ? blend(trim, '#ffe6a0', 0.4) : trim; g.fillRect(x, hemY, w, h); g.fillStyle = rgba(deeper(trim), 0.5); g.fillRect(x, y + h - 4, w, 4); g.restore(); }
    // lining, bottom = hem
    { const [x, y, w, h] = R.ins; g.fillStyle = lit ? grad(0, y, 0, y + h, [[0, '#ffe9a0'], [0.4, '#fffbe2'], [0.75, '#fff0b4'], [1, '#ffd98a']]) : grad(0, y, 0, y + h, [[0, '#8d6a86'], [0.5, '#c9a99c'], [1, '#f3dcb4']]); g.fillRect(x, y, w, h);
      for (const e of [x, x + w - 3]) { g.fillStyle = lit ? 'rgba(214,140,60,0.5)' : 'rgba(110,70,100,0.5)'; g.fillRect(e, y, 3, h); } }
    { const [x, y, w, h] = R.bulb; g.fillStyle = lit ? '#fffdf0' : grad(0, y, 0, y + h, [[0, '#d9c3b8'], [1, '#fff6e2']]); g.fillRect(x, y, w, h); }
    { const [x, y, w, h] = R.cord; g.fillStyle = blend(W.light, '#ffffff', 0.2); g.fillRect(x, y, w, h); }
  });
}
// ------------------------------------------------------------------ the bell
// rows: [radius, y, v]. Between two ribs the cloth bellies out and its hem hangs lower. Each gore is its own strip, so all six share one picture.
function bell(rows, inside, fat = 0) {
  rows = rows.map(([r, y, v], j) => [r + (inside || !j ? -fat : fat), j < (inside ? 1 : 2) ? y - fat : y, v]);
  const pos = [], uv = [], hem = rows[0][1], H = rows[rows.length - 1][1] - hem;
  const at = (a, f, [r, y]) => { const k = Math.sin(f * Math.PI), low = 1 - clamp((y - hem) / H), q = r * (1 + (0.02 + 0.1 * low) * k); return [Math.sin(a) * q, y - 0.036 * k * sstep(0.45, 1, low), Math.cos(a) * q]; };
  for (let p = 0; p < GORES; p++) for (let i = 0; i < SUB; i++) for (let j = 0; j < rows.length - 1; j++) {
    const f0 = i / SUB, f1 = (i + 1) / SUB, a0 = (p + f0 - 0.5) / GORES * TAU, a1 = (p + f1 - 0.5) / GORES * TAU, lo = rows[j], hi = rows[j + 1];
    const q = [[...at(a0, f0, lo), f0, lo[2]], [...at(a1, f1, lo), f1, lo[2]], [...at(a1, f1, hi), f1, hi[2]], [...at(a0, f0, hi), f0, hi[2]]];
    for (const n of inside ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { pos.push(q[n][0], q[n][1], q[n][2]); uv.push(q[n][3], q[n][4]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.6);
}
const OUT = [[0.192, -0.4, 0], [0.202, -0.396, 0.012], [0.197, -0.362, 0.1], [0.188, -0.357, 0.101], [0.165, -0.27, 0.36], [0.154, -0.17, 0.62], [0.136, -0.1, 0.8], [0.1, -0.054, 0.92], [0.055, -0.036, 1]];
const IN = [[0.192, -0.4, 0], [0.148, -0.27, 0.36], [0.126, -0.17, 0.63], [0.04, -0.075, 1]];
// the bent stem, a flat curve in x / y: rings sit close together only where it bends
const STEM = new THREE.CatmullRomCurve3([[0, 0.1], [0, 0.19], [-0.018, 0.33], [-0.082, 0.6], [-0.165, 0.92], [-0.21, 1.25], [-0.19, 1.49], [-0.105, 1.63], [-0.02, 1.655], [0.034, 1.625], [PIVOT[0], 1.58], [PIVOT[0], 1.55]].map(([x, y]) => V3(x, y, 0)), false, 'centripetal');
const CUTS = [0, 0.05, 0.1, 0.15, 0.21, 0.31, 0.43, 0.54, 0.64, 0.71, 0.765, 0.81, 0.845, 0.875, 0.9, 0.925, 0.95, 0.975, 1];
const thick = (v) => mix(0.043, 0.03, sstep(0, 0.9, v));
const stemSkin = () => skinGrid(8, CUTS.length - 1, (u, v) => { const c = CUTS[Math.round(v * (CUTS.length - 1))], p = STEM.getPointAt(c), t = STEM.getTangentAt(c), a = u * TAU, r = thick(c); return V3(p.x - t.y * Math.cos(a) * r, p.y + t.x * Math.cos(a) * r, Math.sin(a) * r); });

// how far a point of the foot lies from the middle, measured along the turned surface: keeps the grain and the turner's rings unstretched on the steps
const FOOT = [[0.19, 0], [0.205, 0.014], [0.205, 0.05], [0.19, 0.066], [0.128, 0.076], [0.12, 0.1], [0.06, 0.112]], FOOT_S = 0.291;
const footArc = (r, y) => { let s = 0.06; for (let i = FOOT.length - 1; i >= 0; i--) { if (i < FOOT.length - 1) s += Math.hypot(FOOT[i][0] - FOOT[i + 1][0], FOOT[i][1] - FOOT[i + 1][1]); if (Math.hypot(r - FOOT[i][0], y - FOOT[i][1]) < 1e-3) return s; } return r; };

function build(opts = {}) {
  const C = opts.colors || {}, lit = opts.state !== 'off', shade = hex(C.Shade ?? opts.color ?? BLUE), trim = hex(C.Trim ?? TRIM), W = woods(C.Wood);
  const m = new Model(), tex = picture(shade, trim, W, false), stand = M(0xffffff, { tex, glow: 0.1 }), brass = M(0xf0ac3c, { kind: 'metal', glow: 0.03 });
  const put = (geo, r, pick) => lay(geo, r, [A, A], pick), S = m.node('shade', PIVOT);
  // foot: a turned disc, thick, with one step
  const foot = lathe(FOOT, { seg: 20, fillet: 0, cos: 0.8 });
  const warm = (k) => (lit ? k : 0);
  m.add(put(foot, R.foot, (x, y, z) => { const r = Math.hypot(x, z), s = footArc(r, y), k = r > 1e-5 ? Math.min(1, s / FOOT_S) / r / 2 : 0; return [0.5 + x * k, 0.5 - z * k]; }), stand, { shade: (x, y, z, nx, ny) => 1 + warm(0.22) * Math.max(0, ny) });
  m.add(lathe([[0.07, 0.104], [0.072, 0.122], [0.056, 0.134], [0.056, 0.182], [0.04, 0.188]], { seg: 12, fillet: 0, cos: 0.8 }), brass);
  m.add(put(stemSkin(), R.pole), stand, { shade: (x, y, z, nx, ny) => 1 + warm(0.55) * sstep(0.75, 1.3, y) * sstep(1.72, 1.45, y) * Math.max(0, nx) });
  // bell: brass cup, cloth, lining, bulb, pull
  m.add(lathe([[0.062, -0.056], [0.074, -0.044], [0.064, -0.022], [0.044, -0.008], [0.044, 0.024], [0.028, 0.03]], { seg: 12, fillet: 0, cos: 0.8 }), brass, { in: S });
  const cloth = (mat, o, k) => { m.add(put(bell(OUT, false, k), R.out), mat, { ...o, ao: !k }); m.add(put(bell(IN, true, k), R.ins), mat, { ...o, ao: false }); m.add(put(ball(0.055 + k, 10, 7, 1, 1.15, 1), R.bulb), mat, { ...o, p: [0, -0.25, 0], ao: false }); };
  cloth(stand, { in: S }, 0);
  // the light is a second, glowing skin on the same cloth. The game switches every lamp by showing or hiding its `glow...` nodes, so this one works too
  if (lit) cloth(M(0x7c7c7c, { tex: picture(shade, trim, W, true), glow: 3.4, rim: 0, offset: 2 }), { in: m.node('glowLamp', [0, 0, 0], S), shadow: false }, 0.003);
  m.add(put(tube([[0.05, -0.2, 0.085], [0.05, -0.47, 0.085]], 0.009, 0.009, { seg: 4, rings: 1, caps: false }), R.cord), stand, { in: S, ao: false });
  m.add(lathe([[0, -0.54], [0.022, -0.53], [0.031, -0.505], [0.022, -0.482], [0.01, -0.468], [0.008, -0.455]], { seg: 8, fillet: 0, cos: 0.3 }), brass, { in: S, p: [0.05, 0, 0.085], ao: false });
  return m.done({ ao: 0.4 });
}
export default {
  id: 'home_f_base_floor_lamp', label: 'Floor Lamp', family: 'Furniture', size: [0.5, 1.7, 0.5], build,
  animate(g, t) { // somebody has just pulled the cord: the bell dips, swings to and fro and settles
    const S = g.getObjectByName('shade'), k = ((t % 3) + 3) % 3, a = Math.exp(-1.7 * k) * (1 - sstep(2.2, 3, k)) * sstep(0, 0.12, k); if (S) { S.rotation.x = -a * 0.3 * Math.sin(k * TAU * 1.1); S.rotation.z = a * 0.025 * Math.sin(k * TAU * 1.1 + 1); }
  },
  variants: [{ label: 'Bluebell, on', opts: {} }, { label: 'Bluebell, off', opts: { state: 'off' } }, { label: 'Yellow, on', opts: { color: YELLOW } }, { label: 'Yellow, off', opts: { color: YELLOW, state: 'off' } }, { label: 'Rose, on', opts: { color: ROSE } }, { label: 'Mint, on', opts: { color: MINT } }],
  palette: [{ key: 'Wood', label: 'Wood', design: WOOD.frame.base }, { key: 'Shade', label: 'Shade', design: BLUE }, { key: 'Trim', label: 'Trim', design: TRIM }],
  hitbox: [{ type: 'cylinder', size: [0.2, 0.1], pos: [0, 0, 0], note: 'foot' }, { type: 'box', size: [0.08, 0.86, 0.08], pos: [0, 0.1, 0], rot: [0, 0, 0.19], note: 'lower stem' }, { type: 'box', size: [0.08, 0.7, 0.07], pos: [-0.195, 0.93, 0], note: 'upper stem' }, { type: 'box', size: [0.24, 0.1, 0.06], pos: [-0.07, 1.58, 0], note: 'arch' }, { type: 'cylinder', size: [0.19, 0.42], pos: [PIVOT[0], 1.15, 0], note: 'bell' }],
  notes: 'A stem of bent wood grows out of a turned foot and arches over like a flower stalk, and a pale blue cloth bell hangs from it. When it is on, the cloth glows from inside and you can see the bulb from below. The bell swings when somebody pulls the cord.',
};
