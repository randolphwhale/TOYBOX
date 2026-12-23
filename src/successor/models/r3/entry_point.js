import { THREE, Model, M, V3, lathe, extrude, TAU } from '../worldkit.js';
import { crisp } from './_gates_craft.js';
// Entrance marker: a low enamelled pad, round behind and softly pointed in front, with a white rim, one white arrow, and a small post with a flag.
const PINK = 0xff6298, WHITE = 0xfaf1ea;
const R = 0.64, Z0 = -0.06, r = 0.17, Z1 = 0.53, PHI = Math.acos((R - r) / (Z1 - Z0)); // big circle behind, small circle in front, and the angle where the straight sides leave them
const FLOOR = 0.082, TOP = 0.135, POST = Z0 - R + 0.12;
// the outline moved in by d: the same two circles, each smaller by d, so every band keeps its width all the way round
const NB = 24, NT = 6, OUT = [];
for (let i = 0; i <= NB; i++) OUT.push([PHI + (TAU - 2 * PHI) * i / NB, 0]);
for (let i = 0; i <= NT; i++) OUT.push([-PHI + 2 * PHI * i / NT, 1]);
const at = (i, d, y) => { const [a, f] = OUT[i % OUT.length], q = (f ? r : R) - d; return V3(Math.sin(a) * q, y, Math.cos(a) * q + (f ? Z1 : Z0)); };
// a band between steps [inset, height] of a profile, listed from outside to inside; floor closes the middle
function band(P, floor = false) {
  const pos = [], tri = (...v) => v.forEach((q) => pos.push(q.x, q.y, q.z)), n = OUT.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < P.length - 1; j++) { const a = at(i, ...P[j]), b = at(i + 1, ...P[j]), c = at(i + 1, ...P[j + 1]), e = at(i, ...P[j + 1]); tri(a, b, c); tri(a, c, e); }
    if (floor) { const l = P[P.length - 1]; tri(at(i, ...l), at(i + 1, ...l), V3(0, l[1], Z0)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return crisp(g);
}
const ARROW = [[-0.115, -0.36], [0.115, -0.36], [0.115, 0.06], [0.33, 0.06], [0, 0.4], [-0.33, 0.06], [-0.115, 0.06]];
// a small cloth flag hinged on the post, with one soft wave in it
function flag() {
  const L = 0.44, H = 0.3, T = 0.013, N = 6, pos = [], q = (a, b, c, d) => [a, b, c, a, c, d].forEach((v) => pos.push(v.x, v.y, v.z));
  const P = (i, y, s) => { const u = i / N; return V3(-0.025 - u * L, y * (1 - u * 0.12), Math.sin(u * TAU * 0.8) * 0.035 * u + s * T); };
  for (let i = 0; i < N; i++) {
    q(P(i + 1, -H / 2, 1), P(i, -H / 2, 1), P(i, H / 2, 1), P(i + 1, H / 2, 1)); q(P(i, -H / 2, -1), P(i + 1, -H / 2, -1), P(i + 1, H / 2, -1), P(i, H / 2, -1));
    q(P(i + 1, H / 2, 1), P(i, H / 2, 1), P(i, H / 2, -1), P(i + 1, H / 2, -1)); q(P(i, -H / 2, 1), P(i + 1, -H / 2, 1), P(i + 1, -H / 2, -1), P(i, -H / 2, -1));
  }
  q(P(N, -H / 2, -1), P(N, -H / 2, 1), P(N, H / 2, 1), P(N, H / 2, -1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return crisp(g, 0.6);
}
function build(opts = {}) {
  const c = { pad: PINK, mark: WHITE, ...(opts.colors || {}) }, m = new Model();
  const pink = M(c.pad, { kind: 'gloss', reflect: 0.03 }), white = M(c.mark, { kind: 'gloss', reflect: 0.05, emissive: 0xffe2d6, glow: 0.13 }), cloth = M(c.pad, { glow: 0.25 });
  m.add(band([[0.012, 0], [0, 0.012], [0, 0.07], [0.028, 0.098], [0.075, 0.098]]), pink);
  m.add(band([[0.15, FLOOR], [0.16, FLOOR]], true), pink);
  m.add(band([[0.07, 0.09], [0.07, TOP - 0.018], [0.088, TOP], [0.137, TOP], [0.155, TOP - 0.018], [0.155, FLOOR - 0.005]]), white);
  m.add(crisp(extrude(ARROW, 0.07, { bevel: 0.017, round: 0, bseg: 1 })), white, { r: [Math.PI / 2, 0, 0], p: [0, TOP - 0.035, 0], ao: false });
  m.add(crisp(lathe([[0.042, TOP - 0.01], [0.034, 1.175], [0.02, 1.2], [0, 1.2]], { seg: 10, fillet: 0 })), white, { p: [0, 0, POST], ao: false });
  m.add(flag(), cloth, { in: m.node('flag', [0, 1.0, POST]) });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'entry_point', label: 'Entrance', family: 'Level flow', size: [1.28, 1.2, 1.4], build,
  palette: [{ key: 'pad', label: 'Pad and flag', design: '#ff6298', shades: [] }, { key: 'mark', label: 'Arrow, rim and post', design: '#faf1ea', shades: [] }],
  animate(g, t) { const f = g.getObjectByName('flag'); if (f) f.rotation.y = Math.sin(t * TAU / 4) * 0.16; }, // 4 s loop
  variants: [],
  hitbox: [{ type: 'box', size: [1.4, 1.2, 1.4], pos: [0, 0, 0], sensor: true, note: 'maker marker, hidden and not solid in play' }],
  blurb: 'A pink pad with a white arrow and a small flag. It marks where a hero coming from another level arrives, and which way they face.',
  notes: 'The old pink pad, white ring, arrow and flag, now made as one solid piece. The pad comes to a soft point at the front, the same way the arrow points, so the direction is clear from above. The flag sways gently. It is a marker for the maker and is hidden in play, as before.',
};
