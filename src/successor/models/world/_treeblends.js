import { Model, M, THREE, V3, TAU, ball, metreUV, loft, warp, sstep, clamp, paint, wrapDraw } from '../worldkit.js';
// w liked three outlines (A two tiers, B cloud, C bell with apples) and one treatment (1 leaf clumps). These are those three, and nine blends of the four.
// Every blend mixes only what the four have: domes, tiers, puffs and bells; scalloped hems and hanging leaf pads; leaf print or lime-to-deep green; a stout rooted trunk, straight or twisted; apples.
const PIVOT = 1.35, C = (h) => new THREE.Color(h);
const leafy = () => paint('leafy2', 256, 256, 1.6, (g, w, h) => { // a few big soft leaf shapes, tone on tone
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 18; i++) { const x = (i % 3 + (((i / 3) | 0) % 2) * 0.5 + 0.25) * w / 3, y = (((i / 3) | 0) + 0.5) * h / 6;
    wrapDraw(g, w, h, () => { g.translate(x, y); g.fillStyle = i % 2 ? '#ffffff' : '#e6e6e6'; g.beginPath(); g.moveTo(-27, -9); g.quadraticCurveTo(0, -22, 27, -9); g.quadraticCurveTo(18, 14, 0, 21); g.quadraticCurveTo(-18, 14, -27, -9); g.fill(); }); }
});
// colour at height k (0 under the crown, 1 at its top): `sun` 0 is the calm single green of A to C, 1 is the lime-to-deep green of 1
const RAMP = [0x248a42, 0x46b84c, 0x66d04c, 0x92e655, 0xb8f566].map(C), CALM = C(0x66dc50);
const tone = (k, sun) => { const q = clamp(k) * 3.999, i = q | 0; return CALM.clone().multiplyScalar(0.72 + 0.3 * sstep(0, 0.6, k)).lerp(RAMP[i].clone().lerp(RAMP[i + 1], q - i), sun); };
const tint = (g, lo, hi, sun) => { const P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) { const k = tone((P.getY(i) - lo) / (hi - lo), sun); c.push(k.r, k.g, k.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
const soft = () => M(0xffffff, { tex: leafy() });

// smooth masses, in crown space
const scallop = (r, h, n, full, lift = 0.09, fine = 3) => { const w = r * (0.74 + 0.16 * full), t = r * (0.34 + 0.2 * full), g = loft([[0.16, r * 0.45, r * 0.45], [0, r * 0.9, r * 0.9], [h * 0.2, r, r], [h * 0.58, w, w], [h * 0.88, t, t], [h, 0.02, 0.02]], { seg: n * fine, rings: 5, capB: false });
  return warp(g, (v) => { const a = Math.atan2(v.x, v.z), q = Math.hypot(v.x, v.z), k = (1 - sstep(h * 0.15, h * 0.75, v.y)) * sstep(r * 0.5, r * 0.85, q), c = Math.cos(a * n); v.x *= 1 + 0.09 * c * k; v.z *= 1 + 0.09 * c * k; v.y -= lift * c * k; }); };
const mass = (m, top, g, [x, y, z], turn, sun, span) => { g.rotateY(turn); g.computeBoundingBox(); const b = g.boundingBox, [lo, hi] = span || [b.min.y, b.max.y]; 
  if (sun) m.add(tint(g, lo, hi, sun), soft(), { in: top, p: [x, y, z], ao: false }); else m.add(g, M(0x5fd24a, { tex: leafy(), glow: 0.1 }), { in: top, p: [x, y, z], shade: (px, py) => 0.74 + 0.28 * sstep(lo, lo + (hi - lo) * 0.55, py), ao: false }); };
const puff = (r, s = 14) => metreUV(ball(r, s, 8, 1, 0.88, 1));

// hanging leaf pads over any turned shape. prof: [y, radius] from the top down. rows: [where the row starts 0..1, how many, how long in metres, turn].
// round 0 = pointed like 1, 1 = soft like the scallops of A. span = the heights the colour runs between.
const pads = (m, top, prof, rows, { at = [0, 0, 0], sun = 1, round = 0, span, wide = 1.24, print = false, core = 0.88, puffy = 0.1 } = {}) => {
  const L = [0]; for (let i = 1; i < prof.length; i++) L.push(L[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])); const len = L.at(-1);
  const on = (s) => { let i = 0; while (i < L.length - 2 && s > L[i + 1]) i++; const t = (s - L[i]) / (L[i + 1] - L[i]); return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, Math.max(0.02, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t)]; }; // past the end it runs straight on
  const [lo, hi] = span || [prof.at(-1)[0], prof[0][0]], under = prof.map(([y, r]) => [y - (y - prof.at(-1)[0]) * 0.06, r * core, r * core]).reverse();
  if (core) m.add(loft(under, { seg: 12, rings: 5 }), M(0x2c8f45), { in: top, p: at, ao: false });
  const mat = M(0xffffff, { side: THREE.DoubleSide, ...(print ? { tex: leafy() } : {}) });
  rows.forEach(([u0, n, long, turn = 0], r) => { for (let i = 0; i < n; i++) { const a0 = (i + turn) / n * TAU, W = TAU / n * 0.5 * wide, cols = 4, R = round ? 2 : 3, pos = [], uv = [], c = [], idx = [];
    for (let j = 0; j <= R; j++) for (let q = 0; q <= cols; q++) { const s = q / cols * 2 - 1, t = j / R, point = 1 - 0.42 * s * s, lobe = 0.56 + 0.44 * Math.sqrt(1 - Math.min(1, s * s)), tip = t * (point + (lobe - point) * round), fan = (R === 3 ? [0.82, 1.04, 1.04, 0.74] : [0.86, 1.06, 0.74 + 0.2 * round])[j];
      const [y, rad] = on(u0 * len + tip * long), out = 1 + 0.03 + puffy * (1 - s * s) * Math.sin(Math.PI * (0.15 + t * 0.75)) + 0.05 * t, a = a0 + s * W * fan; pos.push(at[0] + Math.sin(a) * rad * out, at[1] + y, at[2] + Math.cos(a) * rad * out); uv.push(a * 1.1 / 1.6, y / 1.6);
      const base = tone((on(u0 * len + long * 0.45)[0] - lo) / (hi - lo), sun), k = base.clone().lerp(C(0x1f7a40), 0.5 * (1 - sstep(0, 0.7, t))); c.push(k.r, k.g, k.b);
      if (j < R && q < cols) { const A = j * (cols + 1) + q; idx.push(A, A + cols + 1, A + 1, A + 1, A + cols + 1, A + cols + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); m.add(g, mat, { in: top, ao: false }); } });
};
const PUFF = (r) => [[0.88, 0.05], [0.8, 0.42], [0.55, 0.78], [0.15, 0.98], [-0.25, 0.94], [-0.6, 0.66], [-0.78, 0.35]].map(([y, q]) => [y * r, q * r]);
const BELL = [[2.45, 0.03], [2.3, 0.3], [1.9, 0.66], [1.3, 1.0], [0.7, 1.22], [0.25, 1.28], [0.02, 1.2]];

// one trunk: five soft roots, `twist` turns it the way 1's trunk does
const trunk = (m, h = 1.75, r = 0.25, twist = 0) => m.add(warp(loft([[0, r * 2, r * 2], [0.16, r * 1.5, r * 1.5], [0.5, r * 1.1, r * 1.1], [h, r, r]], { seg: 12, rings: 6, capA: false, capB: false }), (v) => {
  const k = 1 - sstep(0, 0.45 + 0.45 * twist, v.y), c = 1 + (0.2 + 0.1 * twist) * k * Math.cos(Math.atan2(v.x, v.z) * (twist ? 4 : 5)), t = v.y * 0.7 * twist, x = v.x * c, z = v.z * c; v.x = x * Math.cos(t) - z * Math.sin(t); v.z = x * Math.sin(t) + z * Math.cos(t); }), M(0xa9693f), {});
const apples = (m, top, list) => { for (const [a, y, q, x = 0, z = 0] of list) m.add(ball(0.21, 9, 7), M(0xf2453d, { kind: 'gloss', reflect: 0.06, glow: 0.1 }), { in: top, p: [x + Math.sin(a) * q, y, z + Math.cos(a) * q], ao: false }); };

export const BLENDS = {
  // the three w liked
  A(m, t) { trunk(m); mass(m, t, scallop(1.24, 1.5, 7, 1), [0, -0.05, 0], 1.3, 0); mass(m, t, scallop(0.92, 1.32, 6, 1), [0, 1.02, 0], 1.7, 0); },
  B(m, t) { trunk(m, 1.8, 0.24); for (const [x, y, z, r] of [[0, 1.45, 0, 0.98], [-0.72, 0.7, 0.18, 0.74], [0.7, 0.78, -0.02, 0.78]]) mass(m, t, puff(r), [x, y, z], 0, 0); },
  C(m, t) { trunk(m, 1.7, 0.27); mass(m, t, scallop(1.32, 2.4, 7, 0.75, 0.08), [0, -0.05, 0], 0, 0); apples(m, t, [[-1.15, 0.62, 1.27], [0.05, 0.98, 1.2], [2.6, 0.75, 1.25]]); },
  // A + 1: two tiers, each hung with leaf pads
  G(m, t) { trunk(m, 1.75, 0.26, 1); const span = [0, 2.3];
    pads(m, t, [[1.5, 0.35], [1.25, 0.85], [0.75, 1.16], [0.3, 1.24], [0.1, 1.16]], [[0.62, 9, 0.62, 0.5], [0.24, 9, 0.78]], { span });
    pads(m, t, [[2.42, 0.03], [2.3, 0.4], [1.95, 0.74], [1.5, 0.9], [1.2, 0.88]], [[0.55, 8, 0.72, 0.5], [0.24, 7, 0.68], [0, 5, 0.6]], { span }); },
  // B + 1: the cloud, each puff wrapped in pads
  H(m, t) { trunk(m, 1.8, 0.24, 1); for (const [x, y, z, r, n] of [[0, 1.45, 0, 0.98, 8], [-0.74, 0.7, 0.2, 0.74, 7], [0.72, 0.78, -0.02, 0.78, 7]]) pads(m, t, PUFF(r), [[0.52, n, r * 0.9], [0.24, n, r * 0.9, 0.5], [0, 5, r * 0.74]], { at: [x, y, z], span: [-y - 0.0, 2.4 - y] }); },
  // C + 1: a bell hung with pads, long at the hem, with apples
  I(m, t) { trunk(m, 1.7, 0.27, 1); pads(m, t, BELL, [[0.7, 9, 0.92], [0.48, 9, 0.85, 0.5], [0.26, 8, 0.8], [0.02, 6, 0.85, 0.5]], { span: [0, 2.4] }); apples(m, t, [[-0.75, 0.55, 1.4], [0.55, 1.12, 1.2], [2.5, 0.7, 1.36]]); },
  // A + B: the cloud's three puffs, each with a scalloped hem
  J(m, t) { trunk(m, 1.75, 0.25); mass(m, t, scallop(0.8, 1.2, 7, 1, 0.05, 4), [-0.62, 0.02, 0.26], 0.5, 0); mass(m, t, scallop(0.82, 1.25, 7, 1, 0.05, 4), [0.62, 0.14, -0.1], 0.2, 0); mass(m, t, scallop(1.04, 1.5, 8, 1, 0.07, 4), [0, 0.92, 0], 0.4, 0); },
  // A + C: three close skirts that make one bell, with apples tucked under the hems
  K(m, t) { trunk(m, 1.7, 0.27); mass(m, t, scallop(1.3, 1.3, 7, 1, 0.08), [0, -0.05, 0], 0, 0); mass(m, t, scallop(1.04, 1.2, 7, 0.9, 0.08), [0, 0.72, 0], 0.45, 0); mass(m, t, scallop(0.74, 1.2, 6, 0.6, 0.07), [0, 1.42, 0], 0.2, 0); apples(m, t, [[-0.9, 0.6, 1.2], [0.5, 0.62, 1.2], [2.4, 0.6, 1.2]]); },
  // B + C: a bell with two puffs leaning on it, and apples
  L(m, t) { trunk(m, 1.75, 0.26); mass(m, t, scallop(1.02, 2.15, 7, 0.8, 0.07), [0.05, 0.28, 0], 0, 0); mass(m, t, puff(0.72), [-0.68, 0.55, 0.34], 0, 0); mass(m, t, puff(0.62, 12), [0.82, 0.5, 0.05], 0, 0); apples(m, t, [[0.35, 1.0, 1.02], [-0.7, 0.6, 1.36], [2.7, 0.9, 1.02]]); },
  // 1 softened by A: the round crown of 1 with wide rounded pads and the leaf print
  M(m, t) { trunk(m, 1.75, 0.26, 1); pads(m, t, [[2.35, 0.03], [2.24, 0.45], [1.9, 0.92], [1.4, 1.2], [0.85, 1.24], [0.4, 1.0], [0.18, 0.7]], [[0.66, 8, 0.86], [0.44, 8, 0.8, 0.5], [0.22, 7, 0.82], [0, 5, 0.86]], { round: 1, sun: 0.7, print: true, wide: 1.2, puffy: 0.16 }); },
  // C with 1's light and leaves: a smooth sunny bell, a leaf cap on top and a hem of pads
  N(m, t) { trunk(m, 1.7, 0.27); mass(m, t, scallop(1.2, 2.4, 7, 0.75, 0), [0, 0, 0], 0, 0.8, [-0.2, 2.4]); pads(m, t, BELL, [[0.72, 9, 0.8, 0.5], [0.58, 9, 0.72]], { core: 0, sun: 0.9, span: [-0.4, 2.1] }); pads(m, t, BELL.map(([y, r]) => [y + 0.07, r * 1.07 + 0.02]), [[0, 6, 0.95]], { core: 0, span: [0, 2.3] }); },
  // all four: a tall tier over a lower puff, rounded pads, sun on top, two apples
  O(m, t) { trunk(m, 1.75, 0.26, 1); const o = { round: 0.8, sun: 0.85, print: true, wide: 1.26, puffy: 0.14 };
    pads(m, t, PUFF(0.78), [[0.44, 7, 0.78], [0, 6, 0.95, 0.5]], { ...o, puffy: 0.1, at: [-0.66, 0.6, 0.28], span: [-0.6, 1.8] });
    pads(m, t, [[2.45, 0.03], [2.3, 0.38], [1.9, 0.76], [1.3, 1.02], [0.7, 1.1], [0.35, 1.0]], [[0.64, 8, 0.85], [0.34, 7, 0.95, 0.5], [0, 6, 0.95]], { ...o, at: [0.16, 0, 0], span: [0, 2.4] }); apples(m, t, [[0.55, 0.72, 1.16, 0.16], [-0.75, 0.62, 1.52]]); },
};
export function buildBlend(id) { const m = new Model(); BLENDS[id](m, m.node('crown', [0, PIVOT, 0])); return m.done({ ao: 0.4 }); }
