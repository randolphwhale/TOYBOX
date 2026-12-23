// Kitchen Stove, third round: a folded-sheet enamel cooker. A hollow box with pressed side panels, a heavy steel top, a cream control band,
// and an oven door hung on two hinges at the bottom with a brass bar at the top. Splashback and oven window share one low arch.
// Nodes: `lid` (rattles), `puff0`, `puff1` (steam, only while cooking). opts: state 'off' | 'cooking', color = the enamel.
import { THREE, Model, M, lathe, extrude, ball, roundPath, loft, rectPts, rng, sstep, mix, smooth, paint, TAU } from '../worldkit.js';
import { atlas, lay, rgba, vgrad, innerShade, WOOD } from './_furniture_paint.js';
const TOP = 0.95, HZ = 0.2, POT = [0.185, TOP + 0.014, 0.0], RIM = 0.135, LID = POT[1] + RIM - 0.0015, PER = 2.4;
const BLUE = '#0899e2', CHERRY = '#d92a35', PISTACHIO = '#74c795', CREAM = '#ffeabc', BRASS = '#f7b83c', STEEL = '#cfd8e2', IRON = '#4b465c';

// ---------------------------------------------------------------- colours: every shade comes from the main one, dark towards plum, light towards cream
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const blend = (a, b, k) => hex(rgb(a).map((v, i) => mix(v, rgb(b)[i], k))), css = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : '#' + new THREE.Color(c).getHexString());
const ramp = (c) => { const dim = hex(rgb(c).map((v) => v * 0.62)); return { base: c, light: blend(c, '#fff8e0', 0.5), dark: blend(dim, '#3a1a50', 0.28), deep: blend(hex(rgb(c).map((v) => v * 0.36)), '#2a1238', 0.45) }; };

// ---------------------------------------------------------------- the picture, 512 x 512
const S = 512, R = {
  front: [0, 0, 240, 256], side: [240, 0, 180, 256], back: [420, 0, 92, 256], door: [0, 256, 216, 180], top: [216, 256, 214, 156], splash: [216, 412, 214, 46], band: [0, 436, 216, 40],
  oven: [430, 256, 82, 70], plate: [430, 326, 82, 82], glass: [430, 408, 82, 62], pot: [0, 476, 60, 36], brass: [60, 476, 50, 36], steel: [110, 476, 50, 36], iron: [160, 476, 40, 36], cream: [200, 476, 16, 36],
  knob: [216, 460, 40, 52], pie: [256, 460, 60, 52], edge: [316, 460, 40, 52], lid: [356, 460, 74, 52], hot: [430, 470, 40, 42], dark: [470, 470, 42, 42],
};
const line = (g, x0, y0, x1, y1, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
// slanted streaks of sky, for glass and bare steel only: [start, width] of each, as a share of the rectangle
const sheen = (g, [x, y, w, h], c, a, list) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = rgba(c, a); for (const [u, t] of list) { g.beginPath(); g.moveTo(x + w * (u + 0.22), y); g.lineTo(x + w * (u + t + 0.22), y); g.lineTo(x + w * (u + t - 0.12), y + h); g.lineTo(x + w * (u - 0.12), y + h); g.fill(); } g.restore(); };
// a panel pressed into the sheet: shadow under its upper edge, light caught on its lower edge
const pressed = (g, x, y, w, h, r, c) => { g.save(); rr(g, x, y, w, h, r); g.clip(); innerShade(g, x, y, w, h, { sides: 'tl', size: 9, color: c.deep, a: 0.45 }); g.restore(); g.lineWidth = 2; g.strokeStyle = rgba(c.dark, 0.85); rr(g, x, y, w, h, r); g.stroke(); { const q = g.createLinearGradient(0, y + h * 0.35, 0, y + h); q.addColorStop(0, rgba(c.light, 0)); q.addColorStop(1, rgba(c.light, 0.85)); g.lineWidth = 1.6; g.strokeStyle = q; rr(g, x - 1.5, y - 1.5, w + 3, h + 3, r + 1); g.stroke(); } };
const enamel = (g, [x, y, w, h], c) => vgrad(g, x, y, w, h, [[0, blend(c.base, c.light, 0.22)], [0.35, c.base], [1, blend(c.base, c.dark, 0.6)]]);
function draw(g, E, T, B, P, on) {
  const steel = ramp(STEEL), iron = ramp(IRON);
  let r = R.front; enamel(g, r, E); innerShade(g, ...r, { sides: 't', size: 14, color: E.deep, a: 0.8 });
  { const s = 240 / 0.68, X = (m) => 120 + m * s, Y = (m) => 256 * (0.905 - m) / 0.785; g.fillStyle = E.deep; rr(g, X(-0.335) - 3, Y(0.748), 0.67 * s + 6, Y(0.182) - Y(0.748) + 4, 5); g.fill(); line(g, 0, 254, 240, 254, rgba(E.light, 0.6), 2); }
  r = R.side; enamel(g, r, E); pressed(g, r[0] + 30, 30, 120, 192, 9, E); innerShade(g, ...r, { sides: 't', size: 16, color: E.deep, a: 0.8 }); innerShade(g, ...r, { sides: 'b', size: 20, color: E.deep, a: 0.4 });
  for (const x of [9, 171]) { g.fillStyle = rgba(E.light, 0.5); g.fillRect(r[0] + x - 1.5, 10, 3, 246); }
  r = R.back; enamel(g, r, E); innerShade(g, ...r, { sides: 't', size: 14, color: E.deep, a: 0.8 }); pressed(g, r[0] + 9, 26, 74, 200, 5, E); for (let i = 0; i < 5; i++) { const y = 60 + i * 15; g.fillStyle = E.deep; rr(g, r[0] + 26, y, 40, 6, 3); g.fill(); line(g, r[0] + 27, y + 7.5, r[0] + 65, y + 7.5, rgba(E.light, 0.7), 1.5); }
  // oven door: bright rolled edge, pressed border round the window
  r = R.door; enamel(g, r, E); { const s = 216 / 0.67; pressed(g, 14, r[1] + 44, 188, 124, 12, E); g.lineWidth = 3; g.strokeStyle = rgba(E.light, 0.75); rr(g, 1.5, r[1] + 1.5, 213, 177, 5); g.stroke();
    for (const x of [-0.235, 0.235]) { g.fillStyle = rgba(E.deep, 0.45); g.beginPath(); g.ellipse(108 + x * s, r[1] + 27, 13, 8, 0, 0, TAU); g.fill(); } g.fillStyle = rgba(E.deep, 0.28); rr(g, 20, r[1] + 26, 176, 7, 3); g.fill(); }
  // steel top: long brushing, a soft light edge, soft contact shade under the plates and the splashback
  r = R.top; vgrad(g, ...r, [[0, '#8d9aa6'], [0.5, '#b0bcc4'], [1, '#c0cace']]); { const q = rng(4); g.save(); g.beginPath(); g.rect(...r); g.clip(); for (let i = 0; i < 70; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(80,88,130,0.13)'; g.fillRect(r[0] + q() * 214 - 40, r[1] + q() * 156, 50 + q() * 110, 1 + q()); }
    for (const x of [-0.19, 0.19]) { const cx = r[0] + 107 + x * 267, cy = r[1] + 78 + 4, k = g.createRadialGradient(cx, cy, 30, cx, cy, 46); k.addColorStop(0, 'rgba(70,56,100,0.55)'); k.addColorStop(1, 'rgba(70,56,100,0)'); g.fillStyle = k; g.fillRect(cx - 50, cy - 50, 100, 100); } sheen(g, r, '#ffffff', 0.3, [[0.3, 0.16]]); g.restore();
    innerShade(g, ...r, { sides: 't', size: 22, color: '#4a3f6c', a: 0.45 }); innerShade(g, ...r, { sides: 'rbl', size: 12, color: '#ffffff', a: 0.5 }); }
  r = R.edge; vgrad(g, ...r, [[0, '#ffffff'], [0.22, '#e6ecf3'], [0.5, '#a9b2c6'], [0.62, '#8c92ac'], [0.8, '#c4ccda'], [1, '#777a96']]);
  r = R.splash; enamel(g, r, E); g.lineWidth = 2; g.strokeStyle = rgba(E.light, 0.55); g.beginPath(); g.moveTo(r[0] + 10, r[1] + 46); g.lineTo(r[0] + 10, r[1] + 23); g.quadraticCurveTo(r[0] + 107, r[1] - 9, r[0] + 204, r[1] + 23); g.lineTo(r[0] + 204, r[1] + 46); g.stroke(); innerShade(g, ...r, { sides: 'b', size: 10, color: E.deep, a: 0.5 });
  // cream control band, a soft shadow under each knob
  r = R.band; vgrad(g, ...r, [[0, blend(T.base, T.dark, 0.42)], [0.2, T.base], [0.7, T.base], [1, blend(T.base, T.dark, 0.25)]]); for (const x of [-0.2, 0, 0.2]) { const k = g.createRadialGradient(108 + x * 309, r[1] + 23, 10, 108 + x * 309, r[1] + 23, 19); k.addColorStop(0, rgba(T.dark, 0.6)); k.addColorStop(1, rgba(T.dark, 0)); g.fillStyle = k; g.fillRect(88 + x * 309, r[1] + 3, 40, 37); }
  // inside the oven
  r = R.oven; vgrad(g, ...r, on ? [[0, '#ffb638'], [0.5, '#ff8a24'], [1, '#d4461c']] : [[0, '#2c2036'], [1, '#4a3548']]); if (on) { const k = g.createRadialGradient(r[0] + 41, r[1] + 30, 4, r[0] + 41, r[1] + 30, 44); k.addColorStop(0, '#fff0a0'); k.addColorStop(1, 'rgba(255,190,60,0)'); g.fillStyle = k; g.fillRect(...r); }
  r = R.dark; vgrad(g, ...r, on ? [[0, '#8a2c1a'], [1, '#e8641e']] : [[0, '#1e1628'], [1, '#33253a']]);
  r = R.pie; vgrad(g, ...r, [[0, '#f0a545'], [0.45, '#cf7426'], [1, '#7a3016']]); for (const x of [14, 28, 42]) { for (const [w, c] of [[9, '#a04e1a'], [6, '#f6bd62']]) { g.fillStyle = c; g.save(); g.translate(r[0] + x + 1, r[1] + 17); g.rotate(0.45); g.beginPath(); g.ellipse(0, 0, w / 2, w > 6 ? 14 : 12, 0, 0, TAU); g.fill(); g.restore(); } }
  // hot plate: rings and spokes cast in iron
  r = R.plate; { const cx = r[0] + 41, cy = r[1] + 41; g.fillStyle = '#8f8ba4'; g.fillRect(...r); for (const [q, c] of [[41, '#8f8ba4'], [35, '#35304a'], [32.5, '#5d5872'], [25, '#322c46'], [22.5, '#5d5872'], [12, '#322c46'], [9.5, '#6b6682']]) { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, q, 0, TAU); g.fill(); } for (let i = 0; i < 8; i++) { const a = i * TAU / 8; line(g, cx + Math.cos(a) * 13, cy + Math.sin(a) * 13, cx + Math.cos(a) * 32, cy + Math.sin(a) * 32, '#322c46', 2.4); } }
  r = R.hot; vgrad(g, ...r, [[0, '#6f6484'], [0.09, '#6f6484'], [0.1, '#3f2a40'], [0.13, '#a8301e'], [0.17, '#ff8f2a'], [0.24, '#ff6a1c'], [0.34, '#b02a18'], [1, '#8a2018']]); // from the iron rim inwards
  r = R.pot; enamel(g, r, P); g.fillStyle = T.base; g.fillRect(r[0], r[1], r[2], 5); g.fillStyle = rgba(P.deep, 0.5); g.fillRect(r[0], r[1] + 5, r[2], 2); innerShade(g, ...r, { sides: 'b', size: 9, color: P.deep, a: 0.5 });
  r = R.lid; vgrad(g, ...r, [[0, P.light], [0.3, P.base], [0.8, blend(P.base, P.dark, 0.35)], [0.84, T.base], [1, T.base]]);
  r = R.brass; vgrad(g, ...r, [[0, B.light], [0.4, B.base], [1, blend(B.base, B.dark, 0.7)]]); r = R.steel; vgrad(g, ...r, [[0, '#ffffff'], [0.45, STEEL], [1, steel.dark]]);
  r = R.iron; vgrad(g, ...r, [[0, iron.light], [0.25, IRON], [1, iron.deep]]); r = R.cream; vgrad(g, ...r, [[0, '#ffffff'], [0.3, T.base], [1, blend(T.base, T.dark, 0.3)]]);
  r = R.knob; vgrad(g, ...r, [[0, E.light], [0.25, E.base], [1, E.dark]]);
  // glass: clear, with one slanted streak of sky
  r = R.glass; g.clearRect(...r); g.fillStyle = on ? 'rgba(255,214,150,0.05)' : 'rgba(150,190,230,0.16)'; g.fillRect(...r); sheen(g, r, '#f4fbff', 0.34, [[0.1, 0.16]]);
}

// ---------------------------------------------------------------- shapes
const at = (geo, r, pick) => lay(geo, r, [S, S], pick);
const box01 = (x0, x1, y0, y1) => (x, y) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)];
// quads [a, b, c, d] anticlockwise seen from outside, with their own uv [[u, v] x 4] in 0..1
function quads(list, r) { const p = [], u = []; for (const [q, t] of list) for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i]); u.push(...t[i]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); smooth(g, 0.55); return at(g, r, null); }
function split(geo, test) { const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, out = [[], []], a = new THREE.Vector3(), b = a.clone(), c = a.clone(); for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c).normalize(); out[test(b) ? 0 : 1].push(i, i + 1, i + 2); }
  return out.map((l) => { const h = new THREE.BufferGeometry(); for (const [k, A] of [['position', P], ['normal', N]]) h.setAttribute(k, new THREE.Float32BufferAttribute(l.flatMap((i) => [A.getX(i), A.getY(i), A.getZ(i)]), 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(l.length * 2), 2)); return h; }); }
const front = (geo) => split(geo, (n) => n.z > -0.1)[0]; // leaves out the back, for parts that lie against another
// a crisp box with one flat bevel all round, centred: metal and enamel do not need more
function chip(w, h, d, c = 0.004) { const H = [w / 2, h / 2, d / 2], P = [], add = (...q) => { const [a, b, e] = q, u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => e[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], o = q.reduce((s, p) => s + p[0] * n[0] + p[1] * n[1] + p[2] * n[2], 0); if (o < 0) q.reverse(); for (let i = 1; i < q.length - 1; i++) P.push(...q[0], ...q[i], ...q[i + 1]); };
  const pt = (s, ax) => s.map((k, i) => k * (H[i] - (i === ax ? 0 : c))), pm = [1, -1]; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3, mk = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[e] = z; return s; };
    for (const x of pm) { add(...[[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([y, z]) => pt(mk(x, y, z), a))); for (const y of pm) add(pt(mk(x, y, 1), a), pt(mk(x, y, -1), a), pt(mk(x, y, -1), b), pt(mk(x, y, 1), b)); } }
  for (const x of pm) for (const y of pm) for (const z of pm) add(pt([x, y, z], 0), pt([x, y, z], 1), pt([x, y, z], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return smooth(g, 0.9); }
// a flat frame: outlines [points, z] from the outer foot over the face to the inner foot, all with the same number of points
function frame(loops) { const P = [], n = loops[0][0].length; for (let j = 0; j < loops.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, [A, za] = loops[j], [B, zb] = loops[j + 1], a = [...A[i], za], b = [...A[k], za], c = [...B[k], zb], d = [...B[i], zb]; P.push(...a, ...b, ...c, ...a, ...c, ...d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return smooth(g, 0.7); }
// a low arch: flat foot, straight sides, one shallow curve on top
const arch = (w, y0, y1, rise, r = 0.02, n = 7) => [[-w / 2, y0, r], [w / 2, y0, r], ...Array.from({ length: n }, (_, i) => { const t = 1 - i / (n - 1) * 2; return [t * w / 2, y1 + rise * (1 - t * t), i === 0 || i === n - 1 ? r : 0]; })];

const BX = 0.38, BF = 0.225, BB = -0.275, BY = [0.12, 0.905], CR = 0.04; // the sheet box
const HOLE = [-0.25, 0.25, 0.22, 0.56]; // oven mouth in its front
function sides() { // folded sheet: front corner, flat side, back corner, in one strip each
  const list = []; for (const s of [1, -1]) { const pts = []; for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; pts.push([BX - CR + Math.sin(a) * CR, BF - CR + Math.cos(a) * CR]); } for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; pts.push([BX - CR + Math.cos(a) * CR, BB + CR - Math.sin(a) * CR]); }
    const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = d[d.length - 1];
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], q = [[s * a[0], BY[0], a[1]], [s * b[0], BY[0], b[1]], [s * b[0], BY[1], b[1]], [s * a[0], BY[1], a[1]]], t = [[d[i - 1] / L, 0], [d[i] / L, 0], [d[i] / L, 1], [d[i - 1] / L, 1]]; list.push(s > 0 ? [q, t] : [[q[1], q[0], q[3], q[2]], [t[1], t[0], t[3], t[2]]]); } }
  return list;
}
const face = (x0, x1, y0, y1, z, W = BX - CR) => { const p = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; return [p, p.map(([x, y]) => [(x + W) / 2 / W, (y - BY[0]) / (BY[1] - BY[0])])]; };

function steamTex(i) { return paint('stoveSteam' + i, 64, 128, 0, (g, w, h) => { // one curling wisp, soft at every edge, fading out at both ends
  g.translate(32, 0); for (let k = 0; k <= 90; k++) { const v = k / 90, y = 116 - v * 100, x = Math.sin(v * 5.2 + i * 2.4) * (6 + 13 * v), a = Math.sin(Math.min(1, v * 1.08) * Math.PI) ** 0.9, q = 6 + 12 * Math.sin(v * Math.PI * 0.85), c = g.createRadialGradient(x, y, 0, x, y, q); c.addColorStop(0, `rgba(255,255,255,${0.21 * a})`); c.addColorStop(0.55, `rgba(248,252,255,${0.12 * a})`); c.addColorStop(1, 'rgba(240,248,255,0)'); g.fillStyle = c; g.fillRect(x - q, y - q, q * 2, q * 2); } }, { repeat: false }); }

function pose(g, t, opts = {}) {
  // the lid tips about whichever side of its rim is lowest, so that side never leaves the pot
  const on = opts.state !== 'off', lid = g.getObjectByName('lid'), k = on ? Math.max(0, Math.sin(t * TAU / PER)) : 0;
  if (lid) { const a = 0.085 * k * Math.sin(t * TAU / PER * 5); lid.rotation.z = a; lid.position.y = LID + 0.119 * Math.sin(Math.abs(a)); }
  for (let i = 0; i < 2; i++) { const p = g.getObjectByName('puff' + i); if (!p) continue; const q = (((t / PER + i / 2) % 1) + 1) % 1;
    p.position.set(POT[0] - 0.03 + i * 0.06 + Math.sin(q * 4 + i * 2) * 0.02, LID + 0.17 + q * 0.24, POT[2]); p.scale.set(0.75 + q * 0.5, 0.7 + q * 0.55, 1); const s = p.children[0]; if (s) s.material.opacity = 0.95 * sstep(0, 0.3, q) * (1 - sstep(0.5, 1, q)); }
}

function build(opts = {}) {
  const on = opts.state !== 'off', k = opts.colors || {}, eC = css(k.enamel ?? opts.color ?? BLUE), hsl = new THREE.Color(eC).getHSL({}), warm = hsl.h < 0.14 || hsl.h > 0.86;
  const tC = css(k.trim ?? CREAM), bC = css(k.fittings ?? BRASS), pC = css(k.pot ?? (warm ? '#2f6fc4' : '#f04a30'));
  const tex = atlas(['stove3', eC, tC, bC, pC, on].join(), S, S, (g) => draw(g, ramp(eC), ramp(tC), ramp(bC), ramp(pC), on));
  const en = M(0xffffff, { tex, kind: 'gloss', reflect: 0.05, glow: 0.22 }), me = M(0xffffff, { tex, kind: 'metal', reflect: 0.5, glow: 0.08 }), br = M(0xffffff, { tex, kind: 'metal', reflect: 0.45, glow: 0.3 }), hot = on ? M(0x555555, { tex, glow: 10, rim: 0 }) : M(0xffffff, { tex, glow: 0.1 }), gl = M(0xffffff, { tex, kind: 'glass', opacity: 0.9, reflect: 0.12 });
  // `hot` lights itself through its emissive map; the unlit 'glow' kind does not compile in the game's material
  const m = new Model(), P = Math.PI / 2, [hx0, hx1, hy0, hy1] = HOLE, fw = BX - CR;
  // the front's posts run full height, so they share whole edges with the folded sides and no light shows through the corner
  // box: folded sides, front with the oven mouth, back, floor
  m.add(quads(sides(), R.side), en); m.add(quads([face(-fw, hx0, ...BY, BF), face(hx1, fw, ...BY, BF), face(hx0 - 0.002, hx1 + 0.002, BY[0], hy0, BF), face(hx0 - 0.002, hx1 + 0.002, hy1, BY[1], BF)], R.front), en);
  m.add(quads([[[[fw, BY[0], BB], [-fw, BY[0], BB], [-fw, BY[1], BB], [fw, BY[1], BB]], [[0, 0], [1, 0], [1, 1], [0, 1]]]], R.back), en);
  const u4 = [[0, 0], [1, 0], [1, 1], [0, 1]]; { const X = BX, F = BF, B = BB, y = BY[0], q = (x0, x1, a, b, e, d) => [[[x0, y, a], [x1, y, b], [x1, y, e], [x0, y, d]], u4.map(() => [0.5, 0.1])]; m.add(quads([q(-X, -X + CR, B + CR, B, F, F - CR), q(-X + CR, X - CR, B, B, F, F), q(X - CR, X, B, B + CR, F - CR, F)], R.iron), me); }
  // oven inside
  const z1 = 0.03; m.add(quads([[[[hx0, hy0, z1], [hx1, hy0, z1], [hx1, hy1, z1], [hx0, hy1, z1]], u4]], R.oven), hot, { ao: false, shadow: false });
  m.add(quads([[[[hx0, hy0, BF], [hx0, hy0, z1], [hx0, hy1, z1], [hx0, hy1, BF]], [[0, 0], [0, 0.4], [1, 0.4], [1, 0]]], [[[hx1, hy0, z1], [hx1, hy0, BF], [hx1, hy1, BF], [hx1, hy1, z1]], [[0, 0.4], [0, 0], [1, 0], [1, 0.4]]], [[[hx0, hy0, BF], [hx1, hy0, BF], [hx1, hy0, z1], [hx0, hy0, z1]], u4], [[[hx0, hy1, z1], [hx1, hy1, z1], [hx1, hy1, BF], [hx0, hy1, BF]], [[0, 0.4], [1, 0.4], [1, 0], [0, 0]]]], R.dark), hot, { ao: false, shadow: false });
  for (let i = 0; i < 3; i++) m.add(at(new THREE.BoxGeometry(0.5, 0.012, 0.012), on ? R.dark : R.edge, () => [0.5, on ? 0.95 : 0.4]), hot, { p: [0, 0.287, 0.2 - i * 0.05], ao: false, shadow: false });
  if (on) m.add(at(front(ball(1, 18, 8).scale(0.155, 0.075, 0.075)), R.pie, (x, y) => [0.5 + x / 0.31, 0.5 + y / 0.15]), hot, { p: [0, 0.362, 0.125], ao: false, shadow: false });
  // door
  const tray = (holes) => extrude(rectPts(0.67, 0.555, 0, 0.4655).map((p) => [...p, 0.022]), 0.03, { bevel: 0.007, steps: 2, bseg: 1, holes });
  const df = split(tray([arch(0.43, 0.262, 0.478, 0.05)]), (n) => n.z > 0.95)[0], dw = split(tray([]), (n) => Math.abs(n.z) > 0.95)[1], dp = [0, 0, BF + 0.015];
  m.add(at(df, R.door, box01(-0.335, 0.335, 0.188, 0.743)), en, { p: dp, ao: false }); m.add(at(dw, R.knob, (x, y, z, nx, ny, nz) => [0.5, 0.45 + 0.4 * ny + 0.3 * Math.max(0, nz)]), en, { p: dp, ao: false });
  { const A = (d, z) => [roundPath(arch(0.47 - 2 * d, 0.242 + d, 0.482 - d, 0.056, 0.034 - d * 0.5, 9), 0.02, 2), z]; m.add(at(frame([A(0, 0), A(0.004, 0.02), A(0.026, 0.02), A(0.032, -0.013)]), R.brass, (x, y, z, nx, ny, nz) => [0.5, 0.5 + 0.45 * ny + 0.1 * nz]), br, { p: [0, 0, BF + 0.03], ao: false }); }
  m.add(quads([[[[-0.215, 0.26, BF + 0.018], [0.215, 0.26, BF + 0.018], [0.215, 0.53, BF + 0.018], [-0.215, 0.53, BF + 0.018]], u4]], R.glass), gl, { ao: false, shadow: false });
  const round = (r) => (x, y, z, nx, ny, nz) => [0.5, 0.5 + 0.45 * r(nx, ny, nz)], up = round((x, y) => y);
  // bar on two brackets, hinge barrels along the bottom
  { const bar = lathe([[0, -0.29], [0.0155, -0.286], [0.0155, 0.286], [0, 0.29]], { seg: 8, fillet: 0, cos: 0.4 }); bar.rotateZ(P); m.add(at(bar, R.brass, up), br, { p: [0, 0.662, 0.284], ao: false }); }
  for (const x of [-0.235, 0.235]) { m.add(at(front(chip(0.03, 0.038, 0.04)), R.brass, up), br, { p: [x, 0.66, 0.264], ao: false }); const h = lathe([[0, -0.055], [0.017, -0.053], [0.017, 0.053], [0, 0.055]], { seg: 8, fillet: 0, cos: 0.4 }); h.rotateZ(P); m.add(at(h, R.brass, up), br, { p: [x, 0.18, BF + 0.012], ao: false }); }
  // control band and knobs
  m.add(at(front(chip(0.7, 0.132, 0.02, 0.005)), R.band, (x, y) => [(x + 0.35) / 0.7, y / 0.132 + 0.5]), en, { p: [0, 0.828, BF + 0.004], ao: false });
  [-0.2, 0, 0.2].forEach((x, i) => { const p = [x, 0.828, BF + 0.013], z = i === 2 && on ? -0.9 : 0; m.add(at(lathe([[0.044, 0], [0.042, 0.009], [0.034, 0.01]], { seg: 12, fillet: 0, cos: 0.6 }), R.brass, (X, Y, Z, nx, ny) => [0.5, 0.3 + 0.6 * ny]), br, { p, r: [P, 0, 0], ao: false });
    m.add(at(lathe([[0.034, 0.009], [0.031, 0.024], [0, 0.026]], { seg: 12, fillet: 0, cos: 0.6 }), R.knob, (X, Y, Z, nx, ny, nz) => [0.5, 0.45 - 0.35 * nz + 0.1 * ny]), en, { p, r: [P, 0, 0], ao: false });
    m.add(at(front(chip(0.018, 0.054, 0.02).translate(0, 0.011, 0)), R.cream, up), en, { p: [p[0], p[1], p[2] + 0.032], r: [0, 0, z], ao: false }); });
  // steel top
  { const [a, b] = split(extrude(rectPts(0.8, 0.575).map((p) => [...p, 0.035]), 0.046, { bevel: 0.007, steps: 2, bseg: 1 }), (n) => n.z > 0.9), o = { p: [0, TOP - 0.023, -0.0125], r: [-P, 0, 0], ao: false }; m.add(at(a, R.top, box01(-0.408, 0.408, -0.2955, 0.2955)), me, o); m.add(at(b, R.edge, (x, y, z) => [0.5, 0.08 + 0.84 * (z + 0.023) / 0.046]), me, o); }
  // splashback
  { const [a, b] = split(extrude(arch(0.74, 0, 0.09, 0.05, 0.03), 0.026, { bevel: 0.009, steps: 2, bseg: 1 }), (n) => Math.abs(n.z) > 0.9), o = { p: [0, TOP - 0.004, BB + 0.0], ao: false }; m.add(at(a, R.splash, box01(-0.37, 0.37, 0, 0.14)), en, o); m.add(at(b, R.cream, up), en, o); }
  // hot plates
  for (const x of [-0.19, 0.19]) { const h = on && x > 0; m.add(at(lathe([[0.135, 0], [0.13, 0.013], [0, 0.013]], { seg: 18, fillet: 0, cos: 0.6 }), h ? R.hot : R.plate, (X, Y, Z) => h ? [0.5, Math.hypot(X, Z) / 0.135] : [0.5 + X / 0.29, 0.5 - Z / 0.29]), h ? hot : me, { p: [x, TOP - 0.001, 0], ao: false, shadow: !h }); }
  // feet
  for (const x of [1, -1]) for (const z of [1, -1]) m.add(at(loft([[0, 0.034, 0.034, 0.012 * z, 2.6, 0.012 * x], [0.03, 0.034, 0.034, 0.012 * z, 2.6, 0.012 * x], [0.066, 0.027, 0.027, 0, 2.6, 0], [0.124, 0.054, 0.054, -0.004 * z, 3.2, -0.004 * x]], { seg: 8, rings: 3, capA: false, capB: false }), R.brass, (X, Y, Z, nx, ny, nz) => [0.5, 0.5 - 0.42 * Y / 0.124 + 0.26 * Math.max(0, nz * 0.8 - nx * 0.6) ** 3]), br, { p: [x * 0.318, 0, z > 0 ? 0.163 : -0.213], ao: false });
  // saucepan, hollow and dark under the lid
  m.add(at(lathe([[0.1, 0], [0.114, 0.02], [0.116, RIM - 0.01], [0.123, RIM], [0.108, RIM]], { seg: 18, fillet: 0, cos: 0.4 }), R.pot, (X, Y) => [0.5, Y / RIM]), en, { p: POT, ao: false });
  m.add(at(lathe([[0.108, RIM], [0.105, RIM - 0.024], [0, RIM - 0.024]], { seg: 18, fillet: 0, cos: 0.6 }), R.pot, () => [0.5, 0.02]), en, { p: POT, ao: false });
  const L = m.node('lid', [POT[0], LID, POT[2]]);
  m.add(at(lathe([[0, 0.002], [0.119, 0.002], [0.119, 0.01], [0.085, 0.035], [0, 0.048]], { seg: 18, fillet: 0, cos: 0.5 }), R.lid, (X, Y) => [0.5, Y / 0.048]), en, { in: L, ao: false }); m.add(at(lathe([[0.012, 0.044], [0.012, 0.055], [0.024, 0.064], [0.02, 0.08], [0, 0.084]], { seg: 8, fillet: 0, cos: 0.2 }), R.cream, (X, Y) => [0.5, (Y - 0.044) / 0.04]), en, { in: L, ao: false });
  { const a = 0.85, h = loft([[0.108, 0.016, 0.013, 0, 3], [0.15, 0.015, 0.012, 0.012, 3], [0.2, 0.021, 0.013, 0.022, 3], [0.262, 0.021, 0.013, 0.026, 3], [0.274, 0.012, 0.007, 0.026, 3]], { seg: 6, rings: 4, capA: false }); h.rotateX(P); h.rotateZ(Math.PI); m.add(at(h, R.pot, (x, y, z, nx, ny) => [0.5, 0.42 + 0.35 * ny]), en, { p: [POT[0], POT[1] + RIM - 0.034, POT[2]], r: [0, a, 0], ao: false }); }
  if (on) for (let i = 0; i < 2; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex(i), transparent: true, depthWrite: false })); s.name = 'steam'; s.scale.set(0.2, 0.4, 1); s.raycast = () => {}; m.node('puff' + i).add(s); }
  const g = m.done({ ao: 0 }); pose(g, 0.6, opts); return g;
}
export default {
  id: 'home_f_base_stove', label: 'Kitchen Stove', family: 'Furniture', size: [0.8, 1, 0.6], build, animate: pose,
  variants: [{ label: 'Blue, cooking', opts: { state: 'cooking' } }, { label: 'Cherry, cooking', opts: { state: 'cooking', color: CHERRY } }, { label: 'Pistachio, cooking', opts: { state: 'cooking', color: PISTACHIO } }, { label: 'Blue, off', opts: { state: 'off' } }],
  palette: [{ key: 'enamel', label: 'Enamel', design: BLUE }, { key: 'trim', label: 'Trim', design: CREAM }, { key: 'fittings', label: 'Handle and fittings', design: BRASS }, { key: 'pot', label: 'Saucepan', design: '#f04a30' }],
  hitbox: [{ type: 'box', size: [0.8, TOP, 0.58], pos: [0, 0, -0.01], note: 'range, flat on top at 0.95 m' }, { type: 'box', size: [0.74, 0.14, 0.03], pos: [0, TOP, -0.275], note: 'splashback' }, { type: 'cylinder', size: [0.12, 0.2], pos: POT, note: 'saucepan' }],
  blurb: 'A shiny enamel cooker with a steel top, a brass-handled oven door and a loaf baking behind the glass. Last time it was a soft lump. Now it is built from folded panels, the lid rattles against the pot, and the colours are brighter.',
  notes: 'A sheet-steel cooker in shiny enamel with a brushed steel top, a cream strip of knobs and a real oven door: hinges at the bottom, a brass bar at the top, and a loaf baking behind the glass. While it cooks, the oven and the hot plate glow, the lid rattles and steam curls up. The cooker and the saucepan are solid, and the left plate is free for things to stand on.',
};
