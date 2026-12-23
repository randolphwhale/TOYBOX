import { THREE, Model, M, V3, TAU, extrude, lathe, tube, paint, css, rng, clamp, mix, sstep } from '../worldkit.js';
import { iron } from './_h_metal.js';
import { hull, cut, block, plane } from './_h_thwomper.js';
// Crusher Block: a grumpy dressed stone that has been made into a press. A heavy cap stone with an iron crown hangs over the face like
// a frown, the waist is tooled stone, and it bites down on a thick iron shoe with a studded sole. Brows, lids, pupils and jaw move.
const HOVER = 1.7, CYCLE = 6, STONE = 0xc8bbe6, IRON = 0x5a6488;
const EYE = [0.37, 1.43, 1.035], ER = [0.27, 0.3, 0.13]; // eye centre (x mirrored) and half sizes
const BROW = [0.7, 1.77, 1.12];                         // the bolt each brow turns on, at its outer end

// ------------------------------------------------------------ painted stone, 256 x 512. Near white: it multiplies the stone colour.
const W = 256, H = 512, A = { front: [0, 0, 256, 152], side: [0, 152, 256, 152], top: [0, 304, 128, 128], raw: [128, 304, 128, 128], cap: [0, 432, 256, 48], edge: [0, 480, 256, 32] };
const PLUM = '#6d4f96', DEEP = '#4b3273', WARM = '#ffe3cf', LIT = '#ffffff', GROUND = '#e3dcea';
const stoneTex = () => paint('thwStone5', W, H, 0, (g) => {
  const R = rng(17);
  // one chisel stroke: a long lens, so both ends fade to a point
  const stroke = (x, y, l, a, w, c, o) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = css(c, o); g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, -w, l / 2, 0); g.quadraticCurveTo(0, w, -l / 2, 0); g.fill(); g.restore(); };
  const area = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = GROUND; g.fillRect(0, 0, w, h); fn(w, h); g.restore(); };
  const strata = (w, h, list) => { for (const [y, t, c, o, b] of list) { g.fillStyle = css(c, o); g.beginPath(); g.moveTo(-4, y); g.bezierCurveTo(w * 0.3, y - b, w * 0.6, y + b, w + 4, y - b * 0.4); g.lineTo(w + 4, y + t); g.bezierCurveTo(w * 0.65, y + t + b * 1.2, w * 0.3, y + t - b * 0.6, -4, y + t); g.fill(); } };
  // hewn facets: crooked flat patches, each a little lighter or darker, with one sunlit edge above and one shaded edge below
  const hewn = (w, h, step, k = 1) => { for (let y = 0; y < h + step; y += step * 0.72) for (let x = (y / step | 0) % 2 * step * 0.5; x < w + step; x += step * 1.25) {
    const cx = x + (R() - 0.5) * step * 0.5, cy = y + (R() - 0.5) * step * 0.4, n = 6, a0 = R(), P = Array.from({ length: n }, (_, i) => { const a = (i + a0 * 0.5 + (R() - 0.5) * 0.5) / n * TAU, q = step * (0.5 + R() * 0.2); return [cx + Math.cos(a) * q * 1.25, cy + Math.sin(a) * q * 0.75]; });
    const t = R(); g.fillStyle = t < 0.4 ? css(PLUM, (0.06 + R() * 0.12) * k) : css(t < 0.6 ? WARM : LIT, (0.25 + R() * 0.3) * k); g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.fill();
    P.forEach((p, i) => { const q = P[(i + 1) % n], up = (p[1] + q[1]) / 2 - cy; if (Math.abs(up) < step * 0.2) return; g.strokeStyle = up < 0 ? css(LIT, 0.75 * k) : css(PLUM, 0.28 * k); g.lineWidth = up < 0 ? 1.8 : 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }); } };
  const pick = (w, h, n, a, k = 1) => { for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, l = 18 + R() * 26, d = a + (R() - 0.5) * 0.3; stroke(x, y, l, d, 4.5, PLUM, 0.17 * k); stroke(x + 1.5, y + 3.4, l * 0.9, d, 3, LIT, 0.55 * k); } };
  // tooled margin: a flat border combed across with short strokes, and a dark line where the rough middle starts
  const margin = (w, h, m, sides) => { for (const s of sides) { g.save(); if (s === 'l' || s === 'r') { if (s === 'r') { g.translate(w, 0); g.scale(-1, 1); } } else { g.transform(0, s === 'b' ? -1 : 1, 1, 0, 0, s === 'b' ? h : 0); }
    const len = s === 'l' || s === 'r' ? h : w; g.beginPath(); g.moveTo(0, 0); g.lineTo(m, m); g.lineTo(m, len - m); g.lineTo(0, len); g.clip(); g.fillStyle = '#f2ecf4'; g.fillRect(0, 0, m, len);
    for (let y = 3; y < len; y += 7 + R() * 3) { stroke(m / 2, y, m * 1.1, 0.12, 2.6, PLUM, 0.3); stroke(m / 2, y + 2.6, m, 0.12, 1.8, LIT, 0.8); }
    const q = g.createLinearGradient(m - 4, 0, m, 0); q.addColorStop(0, css(DEEP, 0)); q.addColorStop(1, css(DEEP, 0.5)); g.fillStyle = q; g.fillRect(m - 4, 0, 4, len); g.fillStyle = css(LIT, 0.8); g.fillRect(0, 0, 2.5, len); g.restore(); } };
  const shade = (w, h, y0, y1, o) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, css(DEEP, o)); q.addColorStop(1, css(DEEP, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0)); };
  const layers = [[50, 16, PLUM, 0.1, 7], [100, 22, WARM, 0.4, 6]];
  area(A.front, (w, h) => { hewn(w, h, 30); strata(w, h, layers); pick(w, h, 7, -0.6); margin(w, h, 15, ['l', 'r']);
    for (const s of [-1, 1]) { const x = w / 2 + s * EYE[0] * 116, y = h * (1 - (EYE[1] - 0.5) / 1.5) + 4, q = g.createRadialGradient(x, y, 26, x, y, 50); q.addColorStop(0, css(DEEP, 0.55)); q.addColorStop(1, css(DEEP, 0)); g.fillStyle = q; g.fillRect(x - 52, y - 52, 104, 104); }
    shade(w, h, 8, 46, 0.6); shade(w, h, h, h - 20, 0.4); });
  area(A.side, (w, h) => { hewn(w, h, 34); strata(w, h, layers); pick(w, h, 9, 0.7); margin(w, h, 15, ['l', 'r', 'b']); shade(w, h, 8, 44, 0.6); shade(w, h, h, h - 16, 0.3); });
  area(A.top, (w, h) => { hewn(w, h, 34, 0.75); margin(w * 2, h * 2, 17, ['l', 't']); }); // a quarter of the lid: its outer corner is top left
  area(A.raw, (w, h) => { hewn(w, h, 34, 0.7); pick(w, h, 5, -0.5, 0.6); });
  area(A.cap, (w, h) => { strata(w, h, [[8, 9, WARM, 0.5, 2], [28, 7, PLUM, 0.14, 2]]); for (let x = 2; x < w; x += 9 + R() * 5) { const l = h * (0.6 + R() * 0.5); stroke(x, h / 2, l, 1.45, 3, PLUM, 0.26); stroke(x + 3, h / 2, l, 1.45, 2.4, LIT, 0.7); } });
  area(A.edge, (w, h) => { g.fillStyle = '#fbf5f4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) stroke(R() * w, R() * h, 26 + R() * 24, 0.05, 3, i % 3 ? WARM : PLUM, i % 3 ? 0.6 : 0.16); });
}, { repeat: false });
const at = ([x, y, w, h], u, v) => [(x + 1.5 + clamp(u) * (w - 3)) / W, 1 - (y + 1.5 + (1 - clamp(v)) * (h - 3)) / H];
const tri = (x) => { const q = ((x % 2) + 2) % 2; return q > 1 ? 2 - q : q; }; // there and back again, so any length fits in a strip
const uvEdge = (x, y, z) => at(A.edge, tri((x + y * 1.3 + z) / 2.2 + 0.2), tri((x - z) * 0.4 + y));
const uvBody = (k, x, y, z, n) => (k === 'edge' ? uvEdge(x, y, z) : k === 'front' ? at(A.front, x / 2.2 + 0.5, (y - 0.5) / 1.5) : Math.abs(n[0]) > 0.7 ? at(A.side, -Math.sign(n[0]) * z / 2.2 + 0.5, (y - 0.5) / 1.5) : at(A.side, -x / 2.2 + 0.5, (y - 0.5) / 1.5));
const uvCap = (k, x, y, z, n) => (k === 'edge' ? uvEdge(x, y, z) : k === 'top' ? at(A.top, 1 - Math.abs(x) / 1.16, Math.abs(z) / 1.16) : at(A.cap, tri((Math.abs(n[0]) > 0.7 ? z : x) / 2.4 + 0.5), (y - 1.86) / 0.56));
const uvRaw = (k, x, y, z, n) => (k === 'edge' ? uvEdge(x, y, z) : at(A.raw, tri(x + 0.5), tri((Math.abs(n[1]) > 0.7 ? z : y) + 0.1)));
const crisp = (g) => { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); return g; }; // every cut face stays flat
const recut = (g) => { g = crisp(g); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const flat = Math.abs(n.getZ(i)) > 0.95; u.setXY(i, ...uvRaw(flat ? 'front' : 'edge', p.getX(i), p.getY(i), p.getZ(i), [0, 0, 1])); } return g; };

// the family's forged iron with a quieter reflection, so big flat plates keep their own colour
const IRONS = new Map(), forged = () => { if (!IRONS.has(0)) { const a = iron(IRON), b = a.clone(); b.onBeforeCompile = a.onBeforeCompile; b.customProgramCacheKey = a.customProgramCacheKey; b.reflectivity = 0.05; b.shininess = 40; IRONS.set(0, b); } return IRONS.get(0); };
function build({ state } = {}) {
  const m = new Model(), body = m.node('body'), skin = m.node('skin', [0, 0, 0], body), S = M(STONE, { tex: stoneTex(), rim: 0.1 }), I = forged(), X = M(0xffffff, { kind: 'gloss', rim: 0.15 });
  const stone = (faces, w, uv, o = {}) => m.add(hull(cut(faces, w, { rough: 0.9, ...o }), uv, o.tone || ((k, x, y) => (k === 'edge' ? 1.12 : 1)), 'top'), S, { in: o.in || skin, ao: false });
  const metal = (faces, w, o = {}) => m.add(hull(w ? cut(faces, w) : faces, (k, x, y, z, n) => (Math.abs(n[0]) > 0.7 ? [z, y] : Math.abs(n[1]) > 0.7 ? [x, z] : [x, y]), o.tone || ((k) => (k === 'edge' ? [1.75, 1.7, 1.6] : k === 'bottom' ? 0.7 : 0.76))), I, { ao: false, in: body, ...o });
  const bolt = (p, r, o = {}) => m.add(lathe([[0.08, 0], [0.058, 0.042], [0, 0.056]], { seg: 7, fillet: 0, cos: 0.2 }), I, { in: body, ao: false, p, r, shade: (x, y) => 1.1 + y * 12, ...o });

  // waist, with a hewn boss on the two sides and the back
  const WB = 1.09, WT = 1.02, wall = (y) => mix(WB, WT, (y - 0.42) / 1.58);
  stone(block(0.42, 2.0, [WB, WB], [WT, WT]), 0.055, uvBody, { chip: 0.17, seed: 3 });
  for (const [a, seed] of [[Math.PI / 2, 4], [-Math.PI / 2, 8], [Math.PI, 11]]) {
    const R = rng(seed * 13), f = [], z0 = wall(1.2);
    for (const [x, y] of [[-0.5, 0.35], [0.1, 0.42], [0.55, 0.2], [-0.45, -0.3], [0.15, -0.38], [0.6, -0.3]]) f.push(plane([x * 0.16 + (R() - 0.5) * 0.05, y * 0.17 + 0.044 + (R() - 0.5) * 0.05, 1], [x * 0.6, 1.2 + y * 0.6, z0 + 0.075], 'boss' + f.length));
    f.push(plane([1, 0, 0.9], [0.83, 0, z0], 'edge'), plane([-1, 0, 0.9], [-0.83, 0, z0], 'edge'), plane([0, 1, 0.9], [0, 1.8, z0], 'edge'), plane([0, -1, 0.9], [0, 0.66, z0 + 0.02], 'edge'), plane([0, 0, -1], [0, 0, z0 - 0.1], 'back'));
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const k = 0.1 + R() * 0.12; f.push(plane([sx, sy, 0.7], [sx * (0.83 - k), 1.23 + sy * 0.57, z0], 'edge')); }
    m.add(hull(f, (k, x, y, z) => (k === 'edge' ? uvEdge(x, y, z) : at(A.side, x / 2.2 + 0.5, (y - 0.5) / 1.5)), (k) => (k === 'edge' ? 1.1 : 0.95 + (k.charCodeAt(4) * 7 % 5) * 0.035)), S, { in: skin, ao: false, r: [0, a, 0] });
  }
  // cap stone and its iron crown
  stone(block(1.86, 2.4, [1.13, 1.13], [1.17, 1.17]), 0.05, uvCap, { chip: 0.15, seed: 6, tone: (k, x, y) => (k === 'bottom' ? 0.5 : k === 'edge' ? (y < 1.95 ? 0.95 : 1.12) : 1) });
  metal(block(2.0, 2.21, [1.2, 1.2]), 0.028);
  // iron shoe: a thick plate, a shoulder, and the sole: rim, crossed ribs and nine studs
  metal(block(0.16, 0.38, [1.2, 1.2]), 0.032, { tone: (k) => (k === 'edge' ? [1.75, 1.7, 1.6] : k === 'bottom' ? 1.1 : 0.76) }); metal(block(0.34, 0.52, [1.2, 1.2], [1.175, 1.175]).map((f) => (f.key === 'top' || f.key === 'bottom' ? f : { ...f, d: f.d - 0.02 })), 0.025);
  const rib = (k) => (k === 'bottom' ? [4.6, 4.4, 4.1] : 2.4), SOLE = { tone: rib };
  for (const s of [-1, 1]) {
    metal(block(0.1, 0.2, [1.15, 0.05], [1.15, 0.075], s * 1.09), 0, SOLE); metal(block(0.12, 0.2, [1.06, 0.035], [1.06, 0.055], s * 0.365), 0, SOLE);
    metal(block(0.101, 0.2, [0.05, 1.12], [0.075, 1.12]), 0, { ...SOLE, p: [s * 1.09, 0, 0] }); metal(block(0.121, 0.2, [0.035, 1.06], [0.055, 1.06]), 0, { ...SOLE, p: [s * 0.365, 0, 0] });
  }
  for (const x of [-0.725, 0, 0.725]) for (const z of [-0.725, 0, 0.725]) m.add(hull(block(0, 0.2, [0.04, 0.04], [0.225, 0.225]).slice(0, 4).concat(plane([0, -1, 0], [0, 0, 0], 'bottom'), plane([0, 1, 0], [0, 0.2, 0], 'top')), (k, a, b, c) => [a, c], (k, a, y) => { if (k === 'bottom') return 16; const q = mix(1.25, 0.8, y / 0.2) * { front: 9.5, right: 6.5, left: 5, back: 3.2, top: 1 }[k]; return [q, q * 0.95, q * 0.84]; }), I, { in: body, ao: false, p: [x, 0, z] });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i * Math.PI / 2, p = (x, y, z) => V3(x, y, z).applyAxisAngle(V3(0, 1, 0), a).toArray(); bolt(p(s * 1.02, 0.27, 1.18), [Math.PI / 2, a, 0]); bolt(p(s * 1.02, 2.105, 1.18), [Math.PI / 2, a, 0]); }
  // strongbox handles for ears
  for (const s of [-1, 1]) {
    metal(block(1.4, 1.72, [0.05, 0.13]), 0, { p: [s * 1.12, 0, 0] });
    m.add(tube([[0, 1.52, -0.13], [0, 1.52, 0.13], [0, 1.4, 0.26], [0, 1.16, 0.25], [0, 1.07, 0.12], [0, 1.07, -0.12], [0, 1.16, -0.25], [0, 1.4, -0.26]], 0.045, 0.045, { closed: true, seg: 5, rings: 14 }), I, { in: body, ao: false, p: [s * 1.17, 0, 0], shade: 1.35 });
  }
  const worn = (k) => (k === 'top' ? 1.9 : 1.25);
  // a crack in its back, held by two iron cramps
  const crack = [[-0.06, 0.66], [0.02, 0.66], [0.1, 0.86], [0.03, 1.02], [0.14, 1.2], [0.05, 1.42], [0.16, 1.6], [0.12, 1.81], [0.1, 1.81], [0.09, 1.6], [-0.03, 1.42], [0.05, 1.2], [-0.06, 1.02], [0.02, 0.86]].map(([x, y]) => [x, y, 0]);
  m.add(extrude(crack, 0.02, { bevel: 0, round: 0 }), S, { in: skin, ao: false, p: [0, 0, -1.145], r: [0, Math.PI, 0], shade: 0.3 });
  for (const [y, r] of [[1.48, 0.12], [0.98, -0.1]]) { metal(block(-0.05, 0.05, [0.27, 0.05]), 0, { p: [-0.05, y, -1.14], r: [0, 0, r], tone: worn }); for (const s of [-1, 1]) metal(block(-0.085, 0.085, [0.06, 0.07]), 0, { tone: worn, p: [-0.05 + s * 0.24 * Math.cos(r), y + s * 0.24 * Math.sin(r), -1.14], r: [0, 0, r] }); }

  // ---- face. Mouth: a frowning stone arch, teeth inside it, a heavy jaw that slides between the arch and the shoe
  const arc = (x) => 0.95 - 0.1 * (x / 0.66) ** 2, xs = (w, n = 6) => Array.from({ length: n + 1 }, (_, i) => -w + 2 * w * i / n), lip = [...xs(0.64).map((x) => [x, arc(x)]), [0.68, 0.5], [0.8, 0.5], ...xs(0.76).reverse().map((x) => [x, arc(x) + 0.13]), [-0.8, 0.5], [-0.68, 0.5]].map(([x, y]) => [x, y, 0]);
  m.add(recut(extrude(lip.reverse(), 0.24, { bevel: 0.03, round: 0, bseg: 1 })), S, { in: skin, ao: false, p: [0, 0, 1.06], shade: (x, y, z, nx, ny, nz) => (nz > 0.95 ? 1.02 : nz < 0.1 ? 0.8 : 1.14) });
  const teeth = 6, tw = 1.28 / teeth;
  m.add(extrude([...xs(0.68).map((x) => [x, arc(x) + 0.02]).reverse(), [-0.68, 0.45], [0.68, 0.45]].map(([x, y]) => [x, y, 0]).reverse().reverse(), 0.04, { bevel: 0, round: 0 }), X, { in: body, ao: false, p: [0, 0, 1.06], shade: () => 0.03 });
  for (let i = 0; i < teeth; i++) { const x = -0.64 + tw * (i + 0.5), h = 0.4; m.add(hull(cut(block(arc(x) - h, arc(x) + 0.03, [tw / 2 - 0.012, 0.05]), 0.02).filter((f) => f.key !== 'edge' || (f.n[2] > 0.1 && f.n[1] < 0.1)), (k, a, b) => [a, b], (k, a, y) => { const c = k === 'edge' ? 1.35 : mix(1.22, 1.05, clamp((y - 0.75) * 5)); return [c, c * 0.98, c * 0.93]; }), X, { in: body, ao: false, p: [x, 0, 1.055] }); }
  const jaw = m.node('jaw', [0, 0.62, 0], body);
  m.add(hull(cut([plane([0, -0.06, 1], [0, 0, 1.15], 'front'), plane([0, 0, -1], [0, 0, 0.9], 'back'), plane([1, 0, 0], [0.655, 0, 0], 'right'), plane([-1, 0, 0], [-0.655, 0, 0], 'left'), plane([0.13, 1, 0], [0.3, -0.018, 0], 'top'), plane([-0.13, 1, 0], [-0.3, -0.018, 0], 'top'), plane([0, 1, 0], [0, 0, 0], 'top'), plane([0, -1, 0], [0, -0.4, 0], 'bottom')], 0.034, { rough: 0.7, chip: 0.07, seed: 21 }), uvRaw, (k) => (k === 'edge' ? 1.12 : 1.02)), S, { in: jaw, ao: false });
  // eyes: flattened balls in iron rings. The rig is squashed front to back, so lids and pupils simply roll round the ball
  const rig = m.node('eyes', [0, EYE[1], EYE[2]], body); rig.scale.set(1, 1, ER[2] / ER[1]);
  const pupils = m.node('pupils', [0, 0, 0], rig), lids = m.node('lids', [0, 0, 0], rig);
  for (const s of [-1, 1]) {
    const sx = ER[0] / ER[1];
    m.add(new THREE.SphereGeometry(ER[1], 16, 4, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), X, { in: body, ao: false, p: [s * EYE[0], EYE[1], EYE[2]], s: [sx, 1, ER[2] / ER[1]], shade: 1.25 });
    const disc = (r, w, h, ox, oy, tone) => { const g = new THREE.RingGeometry(0.001, 1, 14, w > 0.1 ? 3 : 1), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i) * w + ox, p.getY(i) * h + oy, 0); v.z = Math.sqrt(Math.max(0, ER[1] ** 2 - v.x ** 2 - v.y ** 2)); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); } m.add(g, X, { in: pupils, ao: false, shadow: false, p: [s * EYE[0], 0, 0], s: [sx, 1, 1], tone }); };
    disc(ER[1] + 0.012, 0.125, 0.165, -s * 0.05, 0, 0x1d1830); disc(ER[1] + 0.022, 0.042, 0.055, -s * 0.05 - 0.035, 0.05, 0xffffff);
    const L = new THREE.SphereGeometry(ER[1] + 0.045, 14, 4, 0, TAU, 0, Math.PI / 2), u = L.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...at(A.raw, 0.2 + u.getX(i) * 0.6, 0.3 + u.getY(i) * 0.4));
    m.add(L, S, { in: lids, ao: false, shadow: false, p: [s * EYE[0], 0, 0], s: [sx, 1, 1], shade: (x, y) => (y < 0.02 ? 0.3 : 1.04) });
    m.add(lathe([[1.17, 0], [1.17, 0.06], [1.12, 0.09], [1.04, 0.09], [1, 0.03]], { seg: 20, fillet: 0, cos: 0.7 }).scale(1, 1, 1).rotateX(Math.PI / 2), I, { in: body, ao: false, p: [s * EYE[0], EYE[1], EYE[2]], s: [ER[0] + 0.03, ER[1] + 0.03, 1], shade: (x, y, z) => (z > 0.08 ? 1.6 : 0.9) });
    const brow = m.node(s < 0 ? 'browL' : 'browR', [s * BROW[0], BROW[1], BROW[2]], body);
    m.add(crisp(extrude([[0.09, -0.08], [0.09, 0.07], [0, 0.1], [-0.55, 0.13], [-0.6, 0.09], [-0.6, -0.1], [-0.53, -0.14]].map(([x, y]) => [x, y, 0]).reverse(), 0.17, { bevel: 0.026, round: 0, bseg: 1 })), I, { in: brow, ao: false, s: [s, 1, 1], shade: (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.95 ? 0.42 : ny > 0.2 ? 0.95 : 0.5) });
    bolt([0, 0, 0.08], [Math.PI / 2, 0, 0], { in: brow, s: 0.8 });
  }
  const g = m.done({ ao: 0 }); setMood(g, state === 'angry' ? 'fury' : 'sulk'); return g;
}

// ------------------------------------------------------------ moods. lid: 0 open .. 1 shut; brow: turn of the inner end (minus = down); lift: brow height; jaw: 0 shut .. 1 teeth bared; look: [side, up]
export const MOODS = {
  sulk: { lid: 0.5, brow: -0.13, lift: 0, jaw: 0.06, look: [0, -0.24] }, alarm: { lid: -0.4, brow: 0.3, lift: 0.07, jaw: 0.45, look: [0, 0.02] }, fury: { lid: -0.2, brow: -0.4, lift: 0.0, jaw: 1, look: [0, -0.22] },
  hit: { lid: 1, brow: -0.3, lift: -0.07, jaw: 0, look: [0, -0.1] }, dazed: { lid: 0.5, brow: 0.1, lift: 0.0, jaw: 0.3, look: [0, -0.22] }, grumble: { lid: 0.42, brow: -0.16, lift: -0.02, jaw: 0.35, look: [0.05, 0.05] },
};
const blend = (a, b, k) => ({ lid: mix(a.lid, b.lid, k), brow: mix(a.brow, b.brow, k), lift: mix(a.lift, b.lift, k), jaw: mix(a.jaw, b.jaw, k), look: [mix(a.look[0], b.look[0], k), mix(a.look[1], b.look[1], k)] });
export function setMood(g, mood) {
  const q = typeof mood === 'string' ? MOODS[mood] : mood, n = (k) => g.getObjectByName(k);
  n('lids').rotation.x = mix(-0.75, 1.05, q.lid); n('pupils').rotation.x = -q.look[1] * 1.6; n('pupils').position.x = q.look[0]; n('jaw').position.y = mix(0.88, 0.6, q.jaw);
  for (const [k, s] of [['browL', -1], ['browR', 1]]) { const b = n(k); b.rotation.z = -s * q.brow; b.position.y = BROW[1] + q.lift; }
}
export function setWarning(g, on) { setMood(g, on ? 'fury' : 'sulk'); }

export default {
  id: 'thwomper', label: 'Crusher Block', family: 'Hazards', size: [2.4, 2.4, 2.4], build, setWarning, setMood,
  // No state: the whole act (sulk, notice, wind up, slam, rest, grumble back up). With a state: that moment.
  animate(g, t, { state } = {}) {
    const b = g.getObjectByName('body'), c = t % CYCLE; b.position.set(0, 0, 0); b.scale.set(1, 1, 1); b.rotation.set(0, 0, 0);
    const squash = (k) => b.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6);
    const sulk = (u) => { const blink = sstep(0.0, 0.08, u % 3 - 2.2) * (1 - sstep(0.12, 0.24, u % 3 - 2.2)); setMood(g, { ...MOODS.sulk, lid: mix(0.47 + 0.05 * Math.sin(u * 1.3), 1, blink), look: [0.045 * Math.sin(u * 0.9), -0.24] }); };
    const land = (k) => { squash(k < 0.06 ? 0.13 : 0.13 * Math.exp(-(k - 0.06) * 9) * Math.cos((k - 0.06) * 21)); b.position.y = -0.05 * (1 - sstep(1.1, 1.4, k)); b.rotation.z = 0.018 * Math.exp(-k * 4) * Math.sin(k * 26);
      const m = k < 0.42 ? { ...MOODS.hit, lift: -0.07 - 0.05 * Math.exp(-k * 9) * Math.cos(k * 24) } : blend(MOODS.hit, MOODS.dazed, sstep(0.42, 0.7, k)); m.look = [0.05 * Math.sin((k - 0.6) * 5) * sstep(0.6, 0.8, k), -0.22]; setMood(g, m); };
    if (state === 'angry') { b.position.x = Math.sin(t * 50) * 0.03; b.rotation.z = Math.sin(t * 43) * 0.008; setMood(g, 'fury'); return; }
    if (state === 'idle') { b.position.y = Math.sin(t * 2) * 0.05 + 0.05; b.rotation.z = Math.sin(t * 1) * 0.012; sulk(t); return; }
    if (state === 'stunned') { land(t % 1.5); return; }
    if (c < 2.2) { b.position.y = HOVER + Math.sin(c / 2.2 * TAU) * 0.05; b.rotation.z = Math.sin(c / 2.2 * TAU) * 0.012; sulk(c); }
    else if (c < 2.38) { const k = (c - 2.2) / 0.18; b.position.y = HOVER + 0.1 * Math.sin(k * Math.PI / 2); squash(-0.05 * Math.sin(k * Math.PI)); setMood(g, blend(MOODS.sulk, MOODS.alarm, sstep(0, 0.5, k))); }
    else if (c < 2.75) { const k = (c - 2.38) / 0.37; b.position.set(Math.sin(c * 80) * 0.045 * sstep(0, 0.4, k), HOVER + 0.1 + 0.2 * sstep(0, 0.8, k), 0); squash(0.05 * sstep(0.2, 1, k)); setMood(g, blend(MOODS.alarm, MOODS.fury, sstep(0, 0.35, k))); }
    else if (c < 2.97) { const k = (c - 2.75) / 0.22; b.position.y = mix(HOVER + 0.3, -0.05, k * k); squash(-0.07 * k); setMood(g, 'fury'); }
    else if (c < 4.3) land(c - 2.97);
    else { // heaves itself loose, then climbs in four short pulls like a tired crane, and settles
      const k = (c - 4.3) / 1.7, h = clamp((k - 0.1) / 0.8), n = h * 4, i = Math.floor(n), f = n - i, pull = (i + sstep(0, 0.75, f)) / 4;
      b.position.y = k < 0.1 ? 0 : HOVER * pull; squash(k < 0.1 ? 0.05 * Math.sin(k / 0.1 * Math.PI) : -0.025 * Math.sin(Math.min(1, f / 0.75) * Math.PI) * (h < 1 ? 1 : 0)); b.rotation.z = h < 1 ? Math.sin(n * Math.PI) * 0.022 * (1 - h * 0.6) : 0;
      const grr = { ...MOODS.grumble, jaw: 0.3 + 0.22 * Math.sin(c * 17) }; setMood(g, k < 0.12 ? blend(MOODS.dazed, grr, k / 0.12) : k > 0.85 ? blend(grr, MOODS.sulk, sstep(0.85, 1, k)) : grr);
    }
  },
  variants: [{ label: 'Waiting', opts: { state: 'idle' } }, { label: 'About to drop', opts: { state: 'angry' } }, { label: 'Whole act', opts: {} }],
  palette: [{ key: 'stone', label: 'Stone', design: '#c8bbe6', shades: [] }, { key: 'iron', label: 'Iron', design: '#5a6488', shades: [] }],
  hitbox: [{ type: 'box', size: [2.4, 2.4, 2.4], note: 'whole block: solid, stand on the flat top; the studded sole crushes what is under it. Only bolt heads and brows stick out, by a few centimetres' }],
  notes: 'A sulky block of hewn stone that somebody turned into a press: a heavy cap with an iron crown, strongbox handles for ears, a cracked back held by iron cramps, and a thick iron shoe with nine studs underneath. It half dozes while it waits, opens its eyes wide when it notices you, bares its teeth, slams down with its eyes clenched, then grumbles back up in short pulls. The top is flat to stand on.',
};
