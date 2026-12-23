// Starter Pedestals: three keepsake shells on one little stage, shaped like a leaf, a flame and a drop. Each shell is a clam: a tray with a cushion where the
// pal sits, and a lid of the same outline hinged at the back, open like a stage backdrop. The pals come from the game: put their feet on nodes seat0..seat2.
import { Model, THREE, V3, M, mats, TAU, clamp, mix, sstep, rng, smooth, skinGrid, loft, lathe, ball, tube, ring } from '../worldkit.js';
import { felt, badge, paw, thin } from './_palfelt.js';

const X = [-1.7, 0, 1.7], DECK = 0.25, SEAT = 0.95, HINGE = [0.86, -0.48], OPEN = -0.2, CREAM = 0xfffae6, HONEY = 0xf0b060;
const col = (h) => new THREE.Color(h);
// outlines seen from the front: y = 0 at the hinge, tip up. A third number marks a sharp tip or notch; between those the line is one smooth curve.
const SHAPES = [
  { id: 'leaf', c: [0, 0.46], pts: [[0, 0, 1], [0.3, 0.06], [0.47, 0.28], [0.45, 0.58], [0.26, 0.86], [0.05, 1.05, 1], [-0.2, 0.88], [-0.42, 0.62], [-0.48, 0.32], [-0.31, 0.07]], out: 0x45c24a, in: 0x4fcf45, hi: 0xdcfb74, pad: 0xc6f56c, pad2: 0x74d646, rug: 0x9be86c },
  { id: 'flame', c: [0, 0.4], pts: [[0, 0], [0.33, 0.05], [0.5, 0.26], [0.52, 0.5], [0.47, 0.79, 1], [0.35, 0.66], [0.26, 0.68, 1], [0.2, 0.86], [0.05, 1.08, 1], [-0.13, 0.9], [-0.25, 0.65, 1], [-0.36, 0.72], [-0.44, 0.9, 1], [-0.53, 0.56], [-0.5, 0.26], [-0.33, 0.05]], out: 0xff6a35, in: 0xff7a22, hi: 0xffd83a, pad: 0xffd447, pad2: 0xff9526, rug: 0xffb468 },
  { id: 'drop', c: [0, 0.42], pts: [[0, 0], [0.28, 0.06], [0.46, 0.25], [0.47, 0.48], [0.32, 0.74], [0.13, 0.92], [0.04, 1.07, 1], [-0.11, 0.9], [-0.31, 0.73], [-0.47, 0.48], [-0.46, 0.25], [-0.28, 0.06]], out: 0x3c97f2, in: 0x38a2f6, hi: 0xc4f2ff, pad: 0xa2e6ff, pad2: 0x4cb4f6, rug: 0x86d2fc },
];
const SQUAT = 0.94;
function trace(pts, n) { // about n points round the outline, corners kept
  const i0 = pts.findIndex((p) => p[2]), P = i0 < 0 ? pts : [...pts.slice(i0), ...pts.slice(0, i0)], runs = []; let run = [P[0]];
  for (let i = 1; i <= P.length; i++) { const p = P[i % P.length]; run.push(p); if (p[2] || i === P.length) { runs.push(run); run = [p]; } }
  const C = runs.map((r) => new THREE.CatmullRomCurve3(r.map((p) => V3(p[0], p[1], 0)), false, 'centripetal')), L = C.map((c) => c.getLength()), sum = L.reduce((a, b) => a + b, 0), out = [];
  C.forEach((c, i) => { const k = Math.max(2, Math.round(n * L[i] / sum)); for (let j = 0; j < k; j++) { const q = c.getPointAt(j / k); out.push([q.x, q.y * SQUAT]); } }); return out;
}
// Skin of rings that all follow one outline. rows: [size, height, colour of the band up to the next row]; at(x, y, h) places it.
function shell(o, c, rows, at, { cos = 0.35, soft = null } = {}) {
  const n = o.length, g0 = skinGrid(n, rows.length - 1, (u, v) => { const [s, h] = rows[Math.round(v * (rows.length - 1))], p = o[Math.round(u * n) % n]; return at(c[0] + (p[0] - c[0]) * s, c[1] + (p[1] - c[1]) * s, h, s); }), g = g0.toNonIndexed(), cc = new Float32Array(g.attributes.position.count * 3), k = new THREE.Color(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const j = Math.floor(i / (n * 6)); k.set(soft ? soft(p.getX(i), p.getY(i), p.getZ(i)) : rows[j][2]); cc.set([k.r, k.g, k.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); return smooth(g, cos);
}
function dye(g, fn) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { k.set(fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i))); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const lerp = (a, b, t) => col(a).lerp(col(b), clamp(t));

// ------------------------------------------------------------------ the three feet, each 0.25 .. 0.78 m high
const FEET = [
  (m, mat, x) => { // a stump with fat roots and a sprig
    m.add(dye(loft([[0, 0.44, 0.44], [0.08, 0.41, 0.41], [0.24, 0.32, 0.32], [0.42, 0.33, 0.33], [0.53, 0.4, 0.4]], { seg: 25, rings: 6, capA: false, capB: false, f: (u, v) => 1 + 0.2 * Math.pow(1 - v, 2) * Math.cos(u * TAU * 5) }), (a, y) => lerp(0xd0884a, 0xf4bc78, y / 0.5)), mat.bark, { p: [x, DECK, 0] });
    for (const [a, l, h] of [[0.05, 0.36, 0.34], [0.8, 0.27, 0.3], [-1.9, 0.3, 0.3]]) { const g = dye(loft([[0, 0.02, 0.012], [l * 0.35, l * 0.3, 0.022], [l * 0.7, l * 0.24, 0.02], [l, 0.008, 0.006]], { seg: 8, rings: 5 }), (px, y) => lerp(0x6fd83e, 0xe2ff7a, y / l)); m.add(g, mat.toy, { p: [x + Math.sin(a) * 0.3, DECK + h, Math.cos(a) * 0.3], r: [1.05, a, 0], ao: false, shade: 1.1 }); }
  },
  (m, mat, x) => { // a round clay stove on three feet, with flame-shaped windows
    for (const a of [0.0, TAU / 3, -TAU / 3]) m.add(ball(1, 8, 5, 0.13, 0.12, 0.15), mat.toy, { p: [x + Math.sin(a) * 0.36, DECK + 0.08, Math.cos(a) * 0.36], r: [0, a, 0], tone: 0xff8a4a });
    m.add(lathe([[0.2, 0.06], [0.4, 0.12, 0.12], [0.46, 0.27, 0.12], [0.38, 0.42, 0.1], [0.32, 0.45, 0.02], [0.36, 0.54]], { seg: 20, steps: 1 }), mat.toy, { p: [x, DECK, 0], tone: 0xffa262, shade: 1.08 }); m.add(ring(0.435, 0.365, 0.365, 0.04, 0.035, { seg: 5, rings: 20 }), mat.toy, { p: [x, DECK, 0], tone: 0xffd26a });
    const o = trace(SHAPES[1].pts, 16).map(([a, b]) => [a * 0.26, b * 0.24 - 0.12, 0]);
    for (const a of [-0.8, 0, 0.8, Math.PI]) { const s = a ? 1 : 1.25; m.add(badge(o, 0.05, { round: 0 }), mat.toy, { p: [x + Math.sin(a) * 0.445, DECK + 0.27, Math.cos(a) * 0.445], r: [-0.05, a, 0], s: [s * 1.22, s * 1.2, 1], tone: 0xe0502a, ao: false }); m.add(badge(o, 0.05, { round: 0 }), mat.glow, { p: [x + Math.sin(a) * 0.462, DECK + 0.27 - 0.006, Math.cos(a) * 0.462], r: [-0.05, a, 0], s: [s * 0.88, s * 0.86, 1], ao: false, shadow: false }); }
  },
  (m, mat, x) => { // a fountain: a splash of round waves holding the bowl up
    m.add(dye(loft([[0, 0.5, 0.5], [0.07, 0.5, 0.5], [0.13, 0.4, 0.4], [0.28, 0.25, 0.25], [0.42, 0.29, 0.29], [0.53, 0.42, 0.42]], { seg: 32, rings: 7, capA: false, capB: false, f: (u, v) => 1 + (0.09 - 0.03 * v) * Math.cos((u + v * 0.12) * TAU * 8) }), (a, y) => lerp(0x3c98f0, 0xaeeaff, y / 0.5)), mat.toy, { p: [x, DECK, 0] });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, r = 0.47; m.add(ball(i % 2 ? 0.085 : 0.11, 7, 5, 1, 0.9, 1), mat.toy, { p: [x + Math.sin(a) * r, DECK + (i % 2 ? 0.06 : 0.08), Math.cos(a) * r], tone: 0xffffff, ao: false }); }
  },
];

function lidArt(m, mat, node, S, o) { // what is painted inside each lid: raised, facing the pal
  const z = -0.07, put = (g, tone, p, r) => m.add(g, mat.toy, { in: node, p, r, tone, ao: false, shade: 1.22 }), dip = (x, y) => { const s = Math.hypot((x - S.c[0]) / 0.5, (y - S.c[1]) / 0.6); return -0.1 + 0.075 * s * s; };
  if (S.id === 'leaf') { put(tube([[0, 0.08, dip(0, 0.08)], [0.0, 0.35, dip(0, 0.35)], [0.01, 0.65, dip(0, 0.65)], [0.035, 0.93, dip(0, 0.93)]], (v) => 0.034 - 0.018 * v, 0.03, { seg: 6, rings: 8 }), S.hi); for (const s of [-1, 1]) for (const [y, l] of [[0.24, 0.28], [0.44, 0.27], [0.63, 0.2]]) put(tube([[0, y, dip(0, y)], [s * l * 0.55, y + l * 0.42, dip(s * l * 0.55, y + l * 0.42)], [s * l, y + l * 0.62, dip(s * l, y + l * 0.62)]], (v) => 0.026 - 0.014 * v, 0.022, { seg: 6, rings: 4 }), S.hi); }
  else if (S.id === 'flame') { const k = (s) => o.map((p) => [p[0] * s, p[1] * s, 0]); put(badge(k(0.66), 0.07, { round: 0 }), 0xffb52a, [0, 0.12, z + 0.0]); put(badge(k(0.36), 0.07, { round: 0 }), 0xfff0a0, [0, 0.17, z + 0.035]); }
  else { for (const [i, r] of [[0, 0.3], [1, 0.19]]) put(tube(Array.from({ length: 13 }, (_, j) => { const t = j / 12 - 0.5, a = t * 2; return [a * r * 1.1, 0.28 + i * 0.2 + 0.045 * Math.sin(j / 12 * TAU * (i ? 1.5 : 2)), dip(a * r, 0.28 + i * 0.2) + 0.005]; }), (v) => 0.034 * Math.sqrt(Math.sin(Math.PI * clamp(v, 0.04, 0.96))) + 0.006, 0.028, { seg: 6, rings: 14 }), i ? 0xffffff : S.hi); put(ball(1, 8, 6, 0.05, 0.085, 0.03), 0xffffff, [-0.12, 0.7, dip(-0.12, 0.7) + 0.01], [0, 0, -0.5]); put(ball(0.03, 7, 5), 0xffffff, [-0.045, 0.82, dip(-0.045, 0.82) + 0.01]); }
}
function egg(m, mat, node, i, S) { // placeholder: a big speckled egg with the mark of its kind
  const R = rng(i * 7 + 3), e = m.node('egg' + i, [0, 0.0, 0.02], node), P = [[0, 0.02], [0.03, 0.13], [0.13, 0.225], [0.26, 0.255], [0.42, 0.21], [0.55, 0.11], [0.6, 0.012]], rad = (y) => { for (let j = 1; j < P.length; j++) if (y <= P[j][0]) return mix(P[j - 1][1], P[j][1], (y - P[j - 1][0]) / (P[j][0] - P[j - 1][0])); return 0; };
  m.add(dye(loft(P.map(([y, r]) => [y, r, r]), { seg: 16, rings: 8 }), (x, y) => lerp(S.pad, 0xfffdf4, y / 0.35)), mat.toy, { in: e, ao: false, shade: 1.05 });
  for (const [a, y, s] of [[0.1, 0.26, 0.1], [-0.95, 0.38, 0.06], [1.15, 0.36, 0.065], [2.2, 0.22, 0.09], [-2.1, 0.24, 0.085], [3.1, 0.4, 0.07], [-0.55, 0.13, 0.05], [0.75, 0.13, 0.055]]) { const r = rad(y), sl = Math.atan2(rad(y - 0.04) - rad(y + 0.04), 0.08), o = trace(S.pts, 11).map(([px, py]) => [(px - S.c[0]) * s * 1.9, (py - S.c[1] - 0.05) * s * 1.9, 0]); m.add(badge(o, 0.03, { round: 0 }), mat.toy, { in: e, p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [-sl, a, (R() - 0.5) * 0.5], tone: S.in, ao: false }); }
}

function stageLine(k = 0) { // three round lobes melting into one another, k = grow
  const r = [1.0 + k, 1.1 + k], xi = (1.7 * 1.7 + r[1] ** 2 - r[0] ** 2) / 3.4, zi = Math.sqrt(r[1] ** 2 - xi * xi), a1 = Math.atan2(zi, xi - 1.7), a0 = Math.atan2(zi, xi), o = [], arc = (cx, R, f, t, n) => { for (let i = 0; i <= n; i++) { const a = mix(f, t, i / n); o.push([cx + Math.cos(a) * R, Math.sin(a) * R, i === 0 || i === n ? 0.16 : 0]); } };
  arc(1.7, r[0], -a1, a1, 20); o.pop(); arc(0, r[1], a0, Math.PI - a0, 14); o.pop(); arc(-1.7, r[0], Math.PI - a1, Math.PI + a1, 18); o.pop(); arc(0, r[1], Math.PI + a0, TAU - a0, 14); o.pop(); return o;
}

export default {
  id: 'bt_starter', label: 'Starter Pedestals', family: 'Pets, quests and exploration', size: [5.4, 1.6, 2.4],
  build(opts = {}) {
    const m = new Model(), mat = { toy: M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03, emissive: 0xffffff, glow: 0.05 }), bark: mats.bark(0xffffff), cloth: M(0xffffff, { tex: 'cloth', emissive: 0xffffff, glow: 0.05 }), glow: M(0xffe45a, { kind: 'glow' }) };
    // stage: a honey wood step under a cream stone top
    m.add(felt(stageLine(-0.012), 0.16, { round: 0, plump: 0.05 }), mat.toy, { p: [0, 0.08, 0], tone: HONEY });
    m.add(felt(stageLine(-0.05), 0.12, { round: 0, plump: 0.06 }), mat.toy, { p: [0, DECK - 0.06, 0], tone: 0xfff3d6, shade: 1.14 });
    SHAPES.forEach((S, i) => {
      const x = X[i], o = trace(S.pts, 26), oh = i === 1 ? o.map(([a, b]) => { const dx = a - S.c[0], dy = b - S.c[1], l = Math.hypot(dx, dy), e = 1 / Math.hypot(dx / l / 0.5, dy / l / 0.56); return [S.c[0] + dx / l * mix(l, e, 0.9), S.c[1] + dy / l * mix(l, e, 0.9)]; }) : o;
      const rug = lathe([[i === 1 ? 0.86 : 0.8, -0.01], [i === 1 ? 0.84 : 0.78, 0.022], [0.3, 0.024]], { seg: 26, fillet: 0 }); rug.deleteAttribute('uv'); m.add(rug, mat.toy, { p: [x, DECK, 0], tone: S.rug, shade: 1.04 });
      FEET[i](m, mat, x);
      // tray, cushion
      const at = (px, py, h) => V3(px, h, py + HINGE[1]);
      m.add(shell(oh, S.c, [[0.5, 0.0, S.out], [0.8, 0.02, S.out], [0.98, 0.075, S.out], [1.035, 0.115, CREAM], [1.01, 0.16, CREAM], [0.93, 0.15, CREAM], [0.88, 0.1, CREAM]], at), mat.toy, { p: [x, 0.745, 0], shade: (a, y) => (y > 0.1 ? 1.16 : 1.05) });
      m.add(shell(oh, S.c, [[0.91, 0.08, 0], [0.88, 0.15, 0], [0.74, 0.197, 0], [0.4, 0.2, 0], [0.02, 0.172, 0]], at, { soft: (a, y, b) => lerp(S.pad2, S.pad, (y - 0.08) / 0.1) }), mat.cloth, { p: [x, SEAT - 0.2, 0], shade: 1.12, ao: false });
      m.add(ball(1, 9, 5, 0.06, 0.028, 0.06), mat.toy, { p: [x, SEAT - 0.022, HINGE[1] + S.c[1]], tone: S.in, ao: false });
      m.node('seat' + i, [x, SEAT, HINGE[1] + S.c[1] + 0.03]);
      // lid: back domed, cream rolled rim, hollow bright inside
      const lid = m.node('lid' + i, [x, HINGE[0] + 0.05, HINGE[1] - 0.02], undefined, [OPEN, 0, 0]);
      m.add(shell(o, S.c, [[0.02, -0.2, S.out], [0.5, -0.18, S.out], [0.82, -0.12, S.out], [0.99, -0.045, CREAM], [1.045, 0.01, CREAM], [0.97, 0.05, CREAM], [0.91, 0.03, S.in], [0.84, -0.03, S.in], [0.5, -0.09, S.in], [0.02, -0.105, S.in]], (px, py, h) => V3(px, py, h)), mat.toy, { in: lid, ao: false, shade: (a, b, c, nx, ny, nz) => (nz < 0 ? 1.2 : 1.1) });
      for (const q of paw(0.24)) m.add(badge(thin(q, 3), 0.05, { round: 0 }), mat.toy, { in: lid, p: [0, S.c[1] + 0.02, -0.19], r: [0, Math.PI, 0], tone: CREAM, ao: false, shade: 1.1 }); // paw on the back
      lidArt(m, mat, lid, S, o);
      for (const s of [-1, 1]) m.add(lathe([[0, 0], [0.05, 0], [0.05, 0.13], [0, 0.13]], { seg: 8, fillet: 0, cos: 0.4 }), mat.toy, { p: [x + s * 0.15 + 0.065, HINGE[0] + 0.03, HINGE[1] - 0.045], r: [0, 0, Math.PI / 2], tone: 0xffc02e }); // hinge knuckles
      if (opts.eggs) egg(m, mat, m.root.getObjectByName('seat' + i), i, S);
    });
    // paw sign on an easel foot at the front of the stage
    const sign = m.node('sign', [0, DECK, 0.9], undefined, [-0.32, 0, 0]), sy = 0.27;
    m.add(lathe([[0.2, 0], [0.285, 0], [0.305, 0.045], [0.285, 0.09], [0.23, 0.074], [0, 0.076]], { seg: 22, fillet: 0, cos: 0.6 }), mat.toy, { in: sign, p: [0, sy, -0.045], r: [Math.PI / 2, 0, 0], tone: 0xfff4da });
    m.add(ring(0, 0.27, 0.27, 0.036, 0.04, { n: 12, seg: 6, rings: 24 }), mat.toy, { in: sign, p: [0, sy, 0.03], r: [Math.PI / 2, 0, 0], tone: 0xf0608a, ao: false });
    for (const q of paw(0.215)) m.add(badge(thin(q), 0.05, { round: 0, plump: 0.018 }), mat.toy, { in: sign, p: [0, sy, 0.045], tone: 0xf0608a, ao: false, shade: 1.05 });
    for (const s of [-1, 1]) m.add(loft([[0, 0.07, 0.085], [0.06, 0.065, 0.075], [0.13, 0.04, 0.05]], { seg: 9, rings: 3 }), mat.toy, { p: [s * 0.15, DECK, 0.88], tone: HONEY });
    return m.done({ ao: 0.4 });
  },
  animate(g, t, { eggs, reveal, taken = -1 } = {}) {
    for (let i = 0; i < 3; i++) {
      const lid = g.getObjectByName('lid' + i), e = g.getObjectByName('egg' + i); let up = 1;
      if (reveal) { const f = ((t / 6) % 1 + 1) % 1 - i * 0.07, q = clamp((f - 0.08) / 0.12); up = q * (1 - sstep(0.7, 0.78, f)); if (q < 1) up = 1 - Math.pow(1 - q, 3); up += 0.09 * Math.sin(q * Math.PI * 3) * (1 - q); }
      else if (taken >= 0) up = i === taken ? 1 : 0;
      lid.rotation.x = mix(Math.PI / 2 - 0.02, OPEN, up) + (up > 0.99 ? 0.022 * Math.sin(t * TAU / 3 + i * 2) : 0);
      if (e) { const k = clamp((up - 0.35) / 0.65), w = ((t / 3 + i * 0.33) % 1 + 1) % 1, a = w < 0.3 ? Math.sin(w / 0.3 * TAU * 2) * Math.sin(w / 0.3 * Math.PI) : 0; e.visible = k > 0.02; e.scale.set(k, k * (1 + 0.03 * Math.sin(t * TAU / 1.5 + i)), k); e.rotation.z = 0.13 * a; }
    }
  },
  variants: [{ label: 'Open, waiting for the pals', opts: {} }, { label: 'With mystery eggs', opts: { eggs: true } }, { label: 'Lids popping open', opts: { eggs: true, reveal: true } }, { label: 'Flame chosen, others shut', opts: { taken: 1 } }],
  hitbox: ({ taken = -1 } = {}) => [
    { type: 'cylinder', size: [1.0, DECK], pos: [-1.7, 0, 0], note: 'stage, one low step' }, { type: 'cylinder', size: [1.1, DECK], pos: [0, 0, 0] }, { type: 'cylinder', size: [1.0, DECK], pos: [1.7, 0, 0] },
    ...X.map((x) => ({ type: 'cylinder', size: [0.52, SEAT - DECK], pos: [x, DECK, 0], note: 'pedestal' })),
    ...X.map((x, i) => (taken < 0 || taken === i ? { type: 'box', size: [0.92, 0.95, 0.2], pos: [x, 0.88, -0.6], rot: [OPEN, 0, 0], note: 'open lid' } : { type: 'cylinder', size: [0.48, 0.16], pos: [x, SEAT, 0], note: 'shut lid' })),
    { type: 'box', size: [0.6, 0.56, 0.14], pos: [0, DECK, 0.9], rot: [-0.32, 0, 0], note: 'paw sign' },
  ],
  notes: 'Three little treasure shells on one stage: a leaf on a tree stump, a flame on a clay stove and a drop on a splash of waves. Each lid stands open behind its cushion like a backdrop, so you know the three kinds from far away. The pals sit on the cushions; the eggs are only stand-ins until they are ready. The lids can shut and pop open, and the stage, stands, lids and paw sign are solid.',
};
