import { THREE, Model, M, V3, TAU, extrude, lathe, tube, paint, css, rng, clamp, mix, sstep } from '../worldkit.js';
import { iron } from './_hazards_metal.js';
import { hull, cut, block, plane, trim } from './_hazards_thwomper.js';
// Crusher Block: a grumpy dressed stone that has been made into a press. A heavy cap stone with an iron crown hangs over the face like
// a frown, the waist is tooled stone, and it bites down on a thick iron shoe with a studded sole. Brows, lids, pupils and jaw move;
// the brows' pins run through the block and turn two levers on its back.
const HOVER = 1.7, CYCLE = 6, STONE = 0xc8bbe6, IRON = 0x5a6488;
const EYE = [0.37, 1.43, 0.995], ER = [0.27, 0.3, 0.13]; // eye centre (x mirrored) and half sizes
const BROW = [0.7, 1.77, 1.1];                         // the bolt each brow turns on, at its outer end

// ------------------------------------------------------------ painted stone, 256 x 512. Near white: it multiplies the stone colour.
const W = 256, H = 512, A = { front: [0, 0, 256, 136], side: [0, 136, 256, 136], top: [0, 272, 168, 168], raw: [168, 272, 88, 168], cap: [0, 440, 256, 44], edge: [0, 484, 256, 28] };
const DEEP = '#4b3273', WARM = '#ffe3cf', LIT = '#ffffff';
const SHADE = [172, 148, 212], LIGHT = [255, 248, 246]; // darkest and lightest chisel plane
const stoneTex = () => paint('thwStone8', W, H, 0, (g) => {
  const R = rng(23);
  // Broad chisel planes: the face is split between a few leaning flats. Each has one tone, a lit line along its upper edge and a soft shade at its foot.
  const planes = ([X, Y, w, h], nx, ny, k = 1) => {
    const P = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) P.push({ x: (i + 0.5 + (j % 2 ? 0.22 : -0.22) + (R() - 0.5) * 0.55) * w / nx, y: (j + 0.5 + (R() - 0.5) * 0.5) * h / ny, t: [0.86, 0.5, 0.72, 0.3, 0.62][(i * 2 + j * 3) % 5] + (R() - 0.5) * 0.1, a: (R() - 0.5) * 0.3 });
    const im = g.createImageData(w, h), q = (w / nx) / (h / ny) > 1.4 ? 0.75 : 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sum = 0; for (const [ox, oy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) sum += toneAt(x + ox, y + oy) / 4;
      const o = (y * w + x) * 4; for (let c = 0; c < 3; c++) im.data[o + c] = mix(SHADE[c], LIGHT[c], sum); im.data[o + 3] = 255;
    } g.putImageData(im, X, Y);
    function toneAt(x, y) {
      let a = null, da = 1e9; for (const p of P) { const d = ((x - p.x) * q) ** 2 + (y - p.y) ** 2; if (d < da) { da = d; a = p; } }
      let t = a.t + a.a * (x - a.x) / w * 2 - 0.12 * (y - a.y) / h * ny, up = 0, dn = 0;
      for (const p of P) { if (p === a) continue; const ex = (p.x - a.x) * q, ey = p.y - a.y, l = Math.hypot(ex, ey), e = (((x - p.x) * q) ** 2 + (y - p.y) ** 2 - da) / (2 * l), c = (-ey - ex * 0.35) / l; if (c > 0.15) up = Math.max(up, clamp(2.4 - e) * Math.min(1, c * 1.6)); else if (c < -0.15) dn = Math.max(dn, clamp(1 - e / 6) * Math.min(1, -c)); }
      t = 0.7 + (t - 0.6) * k; return clamp(mix(t - dn * 0.28 * k, 1.1, up * 0.55 * k));
    } };
  const area = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  // dressed margin: a smooth flat border with a dark line where the rough middle starts, and a nick or two
  const margin = (w, h, m, sides) => { for (const s of sides) { g.save(); if (s === 'l' || s === 'r') { if (s === 'r') { g.translate(w, 0); g.scale(-1, 1); } } else g.transform(0, s === 'b' ? -1 : 1, 1, 0, 0, s === 'b' ? h : 0);
    const len = s === 'l' || s === 'r' ? h : w; g.beginPath(); g.moveTo(0, 0); g.lineTo(m, m); g.lineTo(m, len - m); g.lineTo(0, len); g.clip(); g.fillStyle = '#efe7f3'; g.fillRect(0, 0, m, len);
    if (s !== 'b') for (let i = 0; i < 2; i++) { const y = len * (0.25 + 0.5 * R()), l = 7 + R() * 9; g.fillStyle = css(DEEP, 0.3); g.beginPath(); g.moveTo(m, y - l); g.lineTo(m * 0.45, y); g.lineTo(m, y + l * 0.6); g.fill(); }
    g.fillStyle = css(DEEP, 0.5); g.fillRect(m - 2.5, 0, 2.5, len); g.fillStyle = css(LIT, 0.9); g.fillRect(0, 0, 2.5, len); g.restore(); } };
  const shade = (w, h, y0, y1, o) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, css(DEEP, o)); q.addColorStop(1, css(DEEP, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0)); };
  planes(A.front, 3, 2, 0.9); area(A.front, (w, h) => { margin(w, h, 14, ['l', 'r']);
    for (const s of [-1, 1]) { const x = w / 2 + s * EYE[0] * 116, y = h * (1 - (EYE[1] - 0.5) / 1.5) + 3, q = g.createRadialGradient(x, y, 26, x, y, 46); q.addColorStop(0, css(DEEP, 0.45)); q.addColorStop(1, css(DEEP, 0)); g.fillStyle = q; g.fillRect(x - 48, y - 48, 96, 96); }
    shade(w, h, 8, 34, 0.55); shade(w, h, h, h - 14, 0.35); });
  planes(A.side, 3, 2); area(A.side, (w, h) => { margin(w, h, 14, ['l', 'r', 'b']); shade(w, h, 8, 32, 0.5); });
  planes(A.top, 3, 3, 0.8); area(A.top, (w, h) => margin(w, h, 13, ['l', 't', 'r', 'b']));
  planes(A.raw, 1, 3, 0.45);
  planes(A.cap, 6, 1, 0.7);
  area(A.edge, (w, h) => { g.fillStyle = '#fbf5f4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { g.fillStyle = css(i % 2 ? WARM : '#cfc0e0', 0.6); const x = R() * w, l = 20 + R() * 30; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + l, 0); g.lineTo(x + l - 7, h); g.lineTo(x + 5, h); g.fill(); } });
}, { repeat: false });
const at = ([x, y, w, h], u, v) => [(x + 1.5 + clamp(u) * (w - 3)) / W, 1 - (y + 1.5 + (1 - clamp(v)) * (h - 3)) / H];
const tri = (x) => { const q = ((x % 2) + 2) % 2; return q > 1 ? 2 - q : q; }; // there and back again, so any length fits in a strip
const uvEdge = (x, y, z) => at(A.edge, tri((x + y * 1.3 + z) / 2.2 + 0.2), tri((x - z) * 0.4 + y));
const uvBody = (k, x, y, z, n) => (k === 'edge' ? uvEdge(x, y, z) : k === 'front' ? at(A.front, x / 2.2 + 0.5, (y - 0.5) / 1.5) : Math.abs(n[0]) > 0.7 ? at(A.side, -Math.sign(n[0]) * z / 2.2 + 0.5, (y - 0.5) / 1.5) : at(A.side, -x / 2.2 + 0.5, (y - 0.5) / 1.5));
const uvCap = (k, x, y, z, n) => (k === 'edge' ? uvEdge(x, y, z) : k === 'top' ? at(A.top, x / 2.3 + 0.5, 0.5 - z / 2.3) : at(A.cap, tri((Math.abs(n[0]) > 0.7 ? z : x) / 2.4 + 0.5), (y - 1.86) / 0.56));
const uvRaw = (k, x, y, z, n) => (k === 'edge' ? uvEdge(x, y, z) : at(A.raw, tri(x + 0.5), tri((Math.abs(n[1]) > 0.7 ? z : y) + 0.1)));
const crisp = (g) => { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); return g; }; // every cut face stays flat
const recut = (g) => { g = crisp(g); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const flat = Math.abs(n.getZ(i)) > 0.95; u.setXY(i, ...uvRaw(flat ? 'front' : 'edge', p.getX(i), p.getY(i), p.getZ(i), [0, 0, 1])); } return g; };

// the family's forged iron with a quieter reflection, so big flat plates keep their own colour
const IRONS = new Map(), forged = () => { if (!IRONS.has(0)) { const a = iron(IRON), b = a.clone(); b.onBeforeCompile = a.onBeforeCompile; b.customProgramCacheKey = a.customProgramCacheKey; b.reflectivity = 0.05; b.shininess = 40; IRONS.set(0, b); } return IRONS.get(0); };
function build({ state } = {}) {
  const m = new Model(), body = m.node('body'), skin = m.node('skin', [0, 0, 0], body), S = M(STONE, { tex: stoneTex(), rim: 0.1 }), I = forged(), X = M(0xffffff, { kind: 'gloss', rim: 0.15 }), INK = M(0xffffff, { rim: 0 });
  const stone = (faces, w, uv, o = {}) => m.add(hull(cut(faces, w, { rough: 0.9, ...o }), uv, o.tone || ((k, x, y) => (k === 'edge' ? 1.12 : 1)), o.skip), S, { in: o.in || skin, ao: false });
  const metal = (faces, w, o = {}) => m.add(hull(w ? cut(faces, w) : faces, (k, x, y, z, n) => (Math.abs(n[0]) > 0.7 ? [z, y] : Math.abs(n[1]) > 0.7 ? [x, z] : [x, y]), o.tone || ((k) => (k === 'edge' ? [1.75, 1.7, 1.6] : k === 'bottom' ? 0.7 : 0.76)), o.skip), I, { ao: false, in: body, ...o });
  const BOLT = [[0.085, 0], [0, 0.045]], bolt = (p, r) => m.add(lathe(BOLT, { seg: 6, fillet: 0, cos: 0.4 }), X, { in: body, ao: false, p, r, shade: (x, y) => 0.8 + y * 5, tone: 0xaab2d2 }); // pale steel, as on the old block

  // waist, with a hewn boss on the two sides and the back
  const WB = 1.05, WT = 0.98, wall = (y) => mix(WB, WT, (y - 0.42) / 1.58);
  stone(block(0.42, 2.0, [WB, WB], [WT, WT]), 0.055, uvBody, { chip: 0.17, seed: 3, skip: ['top', 'bottom'] });
  for (const [a, seed] of [[Math.PI / 2, 4], [-Math.PI / 2, 8], [Math.PI, 11]]) {
    const R = rng(seed * 13), f = [], z0 = wall(1.2);
    f.push(plane([0, 0.03, 1], [0, 1.2, z0 + 0.07], 'boss'));
    f.push(plane([1, 0, 0.9], [0.83, 0, z0], 'edge'), plane([-1, 0, 0.9], [-0.83, 0, z0], 'edge'), plane([0, 1, 0.9], [0, 1.8, z0], 'edge'), plane([0, -1, 0.9], [0, 0.66, z0 + 0.02], 'edge'), plane([0, 0, -1], [0, 0, z0 - 0.1], 'back'));
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const k = 0.1 + R() * 0.12; f.push(plane([sx, sy, 0.7], [sx * (0.83 - k), 1.23 + sy * 0.57, z0], 'edge')); }
    m.add(hull(f, (k, x, y, z) => (k === 'edge' ? uvEdge(x, y, z) : at(A.side, x / 2.2 + 0.5, (y - 0.5) / 1.5)), (k) => (k === 'edge' ? 1.12 : 1), ['back']), S, { in: skin, ao: false, r: [0, a, 0] });
  }
  // cap stone and its iron crown
  stone(block(1.86, 2.4, [1.11, 1.11], [1.15, 1.15]), 0.05, uvCap, { chip: 0.15, seed: 6, tone: (k, x, y) => (k === 'bottom' ? 0.5 : k === 'edge' ? (y < 1.95 ? 0.95 : 1.12) : 1) });
  metal(block(2.0, 2.21, [1.165, 1.165]), 0.028);
  // iron shoe: a thick plate, a shoulder, and the sole: rim, crossed ribs and nine studs
  metal(block(0.16, 0.38, [1.165, 1.165]), 0.032, { tone: (k) => (k === 'edge' ? [1.75, 1.7, 1.6] : k === 'bottom' ? 1.1 : 0.76), skip: ['top'] }); metal(block(0.34, 0.52, [1.165, 1.165], [1.14, 1.14]).map((f) => (f.key === 'top' || f.key === 'bottom' ? f : { ...f, d: f.d - 0.02 })), 0.025, { skip: ['bottom'] });
  const rib = (k) => (k === 'bottom' ? [4.6, 4.4, 4.1] : 2.4), SOLE = { tone: rib, skip: ['top'] };
  for (const s of [-1, 1]) {
    metal(block(0.1, 0.2, [1.115, 0.05], [1.115, 0.075], s * 1.055), 0, SOLE); metal(block(0.12, 0.2, [1.06, 0.035], [1.06, 0.055], s * 0.365), 0, SOLE);
    metal(block(0.101, 0.2, [0.05, 1.085], [0.075, 1.085]), 0, { ...SOLE, p: [s * 1.055, 0, 0] }); metal(block(0.121, 0.2, [0.035, 1.06], [0.055, 1.06]), 0, { ...SOLE, p: [s * 0.365, 0, 0] });
  }
  // studs in the same pale steel as the bolts: light from the ground is weak and brown, so their tone is lifted and cooled
  const STUD = { bottom: 5, front: 3.4, right: 2.5, left: 2, back: 1.5 };
  for (const x of [-0.7, 0, 0.7]) for (const z of [-0.7, 0, 0.7]) m.add(hull(block(0, 0.2, [0.04, 0.04], [0.225, 0.225]).filter((f) => f.key !== 'top').concat(plane([0, 1, 0], [0, 0.2, 0], 'top')), (k, a, b, c) => [a, c], (k, a, y) => { const q = mix(1.1, 0.8, y / 0.2) * (STUD[k] || 0); return [q * 0.5, q * 0.62, q]; }, ['top']), X, { in: body, ao: false, p: [x, 0, z] });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i * Math.PI / 2, p = (x, y, z) => V3(x, y, z).applyAxisAngle(V3(0, 1, 0), a).toArray(); bolt(p(s * 1.0, 0.27, 1.158), [Math.PI / 2, a, 0]); bolt(p(s * 1.0, 2.105, 1.158), [Math.PI / 2, a, 0]); }
  // strongbox handles for ears
  for (const s of [-1, 1]) {
    metal(block(1.4, 1.72, [0.05, 0.13]), 0, { skip: [s > 0 ? 'left' : 'right'], p: [s * 1.08, 0, 0] });
    m.add(tube([[0, 1.52, -0.13], [0, 1.52, 0.13], [0, 1.4, 0.26], [0, 1.16, 0.25], [0, 1.07, 0.12], [0, 1.07, -0.12], [0, 1.16, -0.25], [0, 1.4, -0.26]], 0.045, 0.045, { closed: true, seg: 4, rings: 10 }), I, { in: body, ao: false, p: [s * 1.14, 0, 0], shade: 1.35 });
  }
  const worn = (k) => (k === 'top' ? 1.9 : 1.25);
  // a crack climbs its back from the shoe, held by two iron cramps
  const crack = [[-0.07, 0.6], [0.05, 0.6], [0.13, 0.8], [0.04, 0.97], [0.16, 1.13], [0.05, 1.42], [0.05, 1.13], [-0.07, 0.96], [0.02, 0.8]].map(([x, y]) => [x, y, 0]);
  m.add(trim(extrude(crack, 0.02, { bevel: 0, round: 0 }), (x, y, z) => z < 0.9), S, { in: skin, ao: false, p: [0, 0, -1.09], r: [0, Math.PI, 0], shade: 0.22 });
  for (const [y, r] of [[1.17, 0.12], [0.8, -0.1]]) { metal(block(-0.045, 0.045, [0.25, 0.04]), 0, { p: [-0.05, y, -1.09], r: [0, 0, r], tone: worn, skip: ['front', 'left', 'right'] }); for (const s of [-1, 1]) metal(block(-0.085, 0.085, [0.06, 0.055]), 0, { tone: worn, skip: ['front'], p: [-0.05 + s * 0.24 * Math.cos(r), y + s * 0.24 * Math.sin(r), -1.09], r: [0, 0, r] }); }

  // ---- face. Mouth: a frowning stone arch, teeth inside it, a heavy jaw that slides between the arch and the shoe
  const arc = (x) => 0.95 - 0.1 * (x / 0.66) ** 2, xs = (w, n = 6) => Array.from({ length: n + 1 }, (_, i) => -w + 2 * w * i / n), lip = [...xs(0.64).map((x) => [x, arc(x)]), [0.68, 0.5], [0.8, 0.5], ...xs(0.76).reverse().map((x) => [x, arc(x) + 0.13]), [-0.8, 0.5], [-0.68, 0.5]].map(([x, y]) => [x, y, 0]);
  m.add(recut(trim(extrude(lip.reverse(), 0.24, { bevel: 0.03, round: 0, bseg: 1 }), (x, y, z) => z < -0.3 || y < -0.9)), S, { in: skin, ao: false, p: [0, 0, 1.02], shade: (x, y, z, nx, ny, nz) => (nz > 0.95 ? 1.02 : nz < 0.1 ? 0.8 : 1.14) });
  const teeth = 6, tw = 1.28 / teeth;
  m.add(trim(extrude([...xs(0.68).map((x) => [x, arc(x) + 0.02]).reverse(), [-0.68, 0.45], [0.68, 0.45]].map(([x, y]) => [x, y, 0]), 0.04, { bevel: 0, round: 0 }), (x, y, z) => z < 0.9), X, { in: body, ao: false, p: [0, 0, 1.02], shade: () => 0.03 });
  for (let i = 0; i < teeth; i++) { const x = -0.64 + tw * (i + 0.5), h = 0.4; m.add(hull(cut(block(arc(x) - h, arc(x) + 0.03, [tw / 2 - 0.012, 0.05]), 0.02).filter((f) => f.key !== 'edge' || (f.n[2] > 0.1 && f.n[1] < 0.1)), (k, a, b) => [a, b], (k, a, y) => { const c = k === 'edge' ? 1.35 : mix(1.22, 1.05, clamp((y - 0.75) * 5)); return [c, c * 0.98, c * 0.93]; }, ['back', 'top', 'bottom', 'left', 'right']), X, { in: body, ao: false, p: [x, 0, 1.015] }); }
  const jaw = m.node('jaw', [0, 0.62, 0], body);
  m.add(hull(cut([plane([0, -0.06, 1], [0, 0, 1.11], 'front'), plane([0, 0, -1], [0, 0, 0.9], 'back'), plane([1, 0, 0], [0.655, 0, 0], 'right'), plane([-1, 0, 0], [-0.655, 0, 0], 'left'), plane([0.13, 1, 0], [0.3, -0.018, 0], 'top'), plane([-0.13, 1, 0], [-0.3, -0.018, 0], 'top'), plane([0, 1, 0], [0, 0, 0], 'top'), plane([0, -1, 0], [0, -0.4, 0], 'bottom')], 0.034, { rough: 0.7, chip: 0.07, seed: 21 }), uvRaw, (k) => (k === 'edge' ? 1.12 : 1.02), ['back', 'bottom']), S, { in: jaw, ao: false });
  // eyes: flattened balls in iron rings. The rig is squashed front to back, so lids and pupils simply roll round the ball
  const rig = m.node('eyes', [0, EYE[1], EYE[2]], body); rig.scale.set(1, 1, ER[2] / ER[1]);
  const pupils = m.node('pupils', [0, 0, 0], rig), lids = m.node('lids', [0, 0, 0], rig);
  for (const s of [-1, 1]) {
    const sx = ER[0] / ER[1];
    m.add(new THREE.SphereGeometry(ER[1], 16, 3, 0, TAU, 0, Math.PI * 0.45).rotateX(Math.PI / 2), X, { in: body, ao: false, p: [s * EYE[0], EYE[1], EYE[2]], s: [sx, 1, ER[2] / ER[1]], shade: 1.25 });
    const disc = (r, w, h, ox, oy, tone) => { const g = new THREE.RingGeometry(0, 1, w > 0.1 ? 14 : 9, w > 0.1 ? 2 : 1), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i) * w + ox, p.getY(i) * h + oy, 0); v.z = Math.sqrt(Math.max(0, ER[1] ** 2 - v.x ** 2 - v.y ** 2)); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); } m.add(trim(g), INK, { in: pupils, ao: false, shadow: false, p: [s * EYE[0], 0, 0], s: [sx, 1, 1], tone, shade: 1.25 }); };
    disc(ER[1] + 0.02, 0.125, 0.165, -s * 0.05, 0, 0x1d1830); disc(ER[1] + 0.027, 0.045, 0.058, -s * 0.05 - 0.035, 0.05, 0xffffff);
    const L = new THREE.SphereGeometry(ER[1] + 0.054, 14, 3, 0, TAU, 0, Math.PI / 2), u = L.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...at(A.raw, 0.2 + u.getX(i) * 0.6, 0.3 + u.getY(i) * 0.4));
    m.add(L, S, { in: lids, ao: false, shadow: false, p: [s * EYE[0], 0, 0], s: [sx, 1, 1], shade: (x, y) => (y < 0.02 ? 0.3 : 1.04) });
    m.add(lathe([[1.17, 0.02], [1.17, 0.06], [1.12, 0.09], [1.02, 0.09]], { seg: 16, fillet: 0, cos: 0.7 }).scale(1, 1, 1).rotateX(Math.PI / 2), I, { in: body, ao: false, p: [s * EYE[0], EYE[1], EYE[2]], s: [ER[0] + 0.03, ER[1] + 0.03, 1], shade: (x, y, z) => (z > 0.08 ? 1.6 : 0.9) });
    const brow = m.node(s < 0 ? 'browL' : 'browR', [s * BROW[0], BROW[1], BROW[2]], body);
    m.add(crisp(trim(extrude([[0.09, -0.08], [0.09, 0.07], [0, 0.1], [-0.55, 0.13], [-0.6, 0.09], [-0.6, -0.1], [-0.53, -0.14]].map(([x, y]) => [x, y, 0]).reverse(), 0.17, { bevel: 0.026, round: 0, bseg: 1 }), (x, y, z) => z < -0.3 && z > -0.95)), I, { in: brow, ao: false, s: [s, 1, 1], shade: (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.95 ? 0.42 : ny > 0.2 ? 0.95 : 0.5) });
    m.add(lathe(BOLT, { seg: 6, fillet: 0, cos: 0.4 }), I, { in: brow, ao: false, p: [0, 0, 0.074], r: [Math.PI / 2, 0, 0], s: 0.8, shade: (x, y) => 2.2 + y * 12 });
    // the brow's pin runs right through the block: a lever on the back turns with it, so the mood shows from behind
    const back = -1.03 - BROW[2];
    m.add(crisp(trim(extrude([[0.1, -0.08], [0.1, 0.08], [-0.5, 0.05], [-0.5, -0.05]].map(([x, y]) => [x, y, 0]).reverse(), 0.12, { bevel: 0.022, round: 0, bseg: 1 }), (x, y, z) => z > 0.3)), I, { in: brow, ao: false, p: [0, 0, back - 0.03], s: [s, 1, 1], shade: (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.95 ? 1.7 : 3) });
    m.add(lathe(BOLT, { seg: 6, fillet: 0, cos: 0.4 }), I, { in: brow, ao: false, p: [0, 0, back - 0.088], r: [-Math.PI / 2, 0, 0], s: 0.9, shade: (x, y) => 3 + y * 14 });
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
  hitbox: [{ type: 'box', size: [2.4, 2.4, 2.4], note: 'whole block: solid, stand on the flat top; the studded sole crushes what is under it. Nothing sticks out more than a centimetre' }],
  blurb: 'A sulky stone block that somebody turned into a press: it dozes in the air, glares when it notices you, and slams down. The angry brows, big teeth, iron bands and pale corner bolts of the old model are all back.',
  notes: 'A block of hewn stone with an iron crown, strongbox handles for ears, and a thick iron shoe with nine pale studs underneath, so you can see it coming from below. It half dozes while it waits, opens its eyes wide when it notices you, bares its teeth, slams down with its eyes clenched, then grumbles back up in short pulls. The brow pins run right through the block and turn two levers on its back, so you can read its mood from behind too. The top is flat to stand on.',
};
