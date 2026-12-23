// Treasure Gem: five plain cut stones, each colour with an outline of its own. A stone is a stack of outlines joined by large flat facets.
// Every facet has one flat colour: light where it faces up, the stone's own colour upright, deeper where it faces down. The light does the
// rest as the stone turns. One mesh, one opaque material, one draw call, no texture. Ready for gfx/instancing.js.
import * as K from '../kit.js';
import { shine } from './_pickups_shine.js';
const { THREE, V3, TAU } = K;

// light: facets that face up, body: the stone's colour, deep: facets that face down
export const PALETTES = {
  ruby:     { light: '#ff4048', body: '#f01c38', deep: '#ec1c4c' },
  emerald:  { light: '#34dc8c', body: '#12bc78', deep: '#00a07e' },
  sapphire: { light: '#3c90ff', body: '#2468f0', deep: '#2c5af0' },
  amethyst: { light: '#b866fa', body: '#9640ea', deep: '#7c30d6' },
  topaz:    { light: '#ffc22c', body: '#ffa014', deep: '#f4860c' },
};

// ---------- the cuts: outlines from one end of the stone to the other. A radius of 0 is a point.
const round = (n, r, y, turn = 0) => (r ? Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * TAU; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }) : [V3(0, y, 0)]);
const standing = (n, r, z) => round(n, r, z).map((q) => V3(-q.x, q.z, q.y));
const tablet = (inset, z) => { const w = 0.32 - inset, h = 0.42 - inset, c = 0.13 - inset * 0.586; return [[w - c, h], [w, h - c], [w, c - h], [w - c, -h], [c - w, -h], [-w, c - h], [-w, h - c], [c - w, h]].map(([x, y]) => V3(x, y, z)); };
const CUTS = {
  ruby: [round(8, 0, -0.42), round(8, 0.43, 0.12), round(8, 0.27, 0.34)],
  emerald: [tablet(0.12, -0.17), tablet(0, -0.06), tablet(0, 0.06), tablet(0.12, 0.17)],
  sapphire: [round(6, 0, -0.44), round(6, 0.34, 0), round(6, 0, 0.44)],
  amethyst: [standing(8, 0.27, -0.18), standing(8, 0.425, -0.06), standing(8, 0.425, 0.06), standing(8, 0.27, 0.18)],
  topaz: [round(6, 0.17, -0.41), round(6, 0.35, -0.17), round(6, 0.265, 0.09), round(6, 0, 0.47)],
};

const EDGE = 0.006;         // half the width of the hairline bevel
function cutStone(loops, pal) {
  const [light, body, deep] = [pal.light, pal.body, pal.deep].map((c) => new THREE.Color(c)), p = [], n = [], c = [], F = [];
  const tone = (y) => body.clone().lerp(y > 0 ? light : deep, K.sstep(0.1, y > 0 ? 1 : 0.75, Math.abs(y)));
  const flat = (v, out, col) => { // one flat, single-coloured polygon
    const m = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize(); if (m.dot(out) < 0) { v = [...v].reverse(); m.negate(); }
    for (let i = 1; i < v.length - 1; i++) for (const q of [v[0], v[i], v[i + 1]]) { p.push(...q.toArray()); n.push(...m.toArray()); c.push(col.r, col.g, col.b); }
  };
  for (const l of [loops[0], loops.at(-1)]) if (l.length > 1) F.push({ v: l, table: true });
  for (let k = 1; k < loops.length; k++) { const A = loops[k - 1], B = loops[k], N = Math.max(A.length, B.length); for (let i = 0; i < N; i++) F.push({ odd: i % 2, v: [...new Set([A[i % A.length], A[(i + 1) % A.length], B[(i + 1) % B.length], B[i % B.length]])] }); }
  const edges = new Map(), corners = new Map(), put = (map, k, x) => (map.get(k) || map.set(k, []).get(k)).push(x);
  for (const f of F) {
    const N = f.v.length, mid = f.v.reduce((s, q) => s.add(q), V3(0, 0, 0)).divideScalar(N), dir = f.v.map((q, i) => f.v[(i + 1) % N].clone().sub(q).normalize());
    f.n = dir[0].clone().cross(dir[1]).normalize(); if (f.n.dot(mid) < 0) f.n.negate();
    const inner = f.v.map((q, i) => { const a = dir[(i + N - 1) % N], b = dir[i]; return q.clone().addScaledVector(b.clone().sub(a), EDGE / V3().crossVectors(a, b).length()); });
    const col = tone(f.n.y); if (f.table && f.n.y > -0.5) col.lerp(light, 0.3); // the wide flat front is a step lighter than the sides
    if (f.odd && f.n.y < -0.3) col.multiplyScalar(0.88); // underneath, where no light reaches, every other facet is a step deeper
    flat(inner, f.n, col);
    f.v.forEach((q, i) => { const w = f.v[(i + 1) % N], j = (i + 1) % N, s = q.x - w.x || q.y - w.y || q.z - w.z; put(edges, (s < 0 ? [q, w] : [w, q]).map((e) => e.toArray()).join('|'), { n: f.n, ends: s < 0 ? [inner[i], inner[j]] : [inner[j], inner[i]] }); put(corners, q, { n: f.n, q: inner[i] }); });
  }
  const bevel = (m) => tone(m.y).lerp(light, m.y < -0.3 ? 0.25 : 0.45); // the bevel: a little lighter than the facets it joins
  for (const [a, b] of edges.values()) { const m = a.n.clone().add(b.n).normalize(); flat([...a.ends, b.ends[1], b.ends[0]], m, bevel(m)); }
  for (const [at, l] of corners) {
    const m = l.reduce((s, q) => s.add(q.n), V3(0, 0, 0)).normalize(), u = V3(0.31, 0.71, 0.63).cross(m).normalize(), w = m.clone().cross(u), ang = ({ q }) => { const d = q.clone().sub(at); return Math.atan2(d.dot(w), d.dot(u)); };
    flat(l.sort((a, b) => ang(a) - ang(b)).map((q) => q.q), m, bevel(m));
  }
  const A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new A(p, 3)); g.setAttribute('normal', new A(n, 3)); g.setAttribute('color', new A(c, 3)); return g;
}

const MID = 0.46;           // height of the stone's middle inside the spin node
const cache = new Map();    // one geometry and one material per colour, shared by every gem in a level
export function gemStone(M, parent, kind = 'ruby') {
  if (!PALETTES[kind]) kind = 'ruby';
  if (!cache.has(kind)) { const pal = PALETTES[kind]; cache.set(kind, [cutStone(CUTS[kind], pal), shine('#ffffff', { env: 'gloss', vertexColors: true, low: pal.deep, high: '#' + new THREE.Color(pal.light).lerp(new THREE.Color('#ffffff'), 0.35).getHexString(), shade: 0.2, glint: 0.1, fill: 0.55, spec: 0.4, sharp: 14, rim: 0 })]); }
  M.add(...cache.get(kind), parent, { name: 'gemMesh', receive: false });
}

const float = (j, t) => { j.rotation.y = t * 2.2; j.position.y = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2)); };
const stoneAt = (M, name, x, kind) => gemStone(M, M.joint(name + 'Stone', M.joint(name, null, [x, 0.08, 0]), [0, MID, 0]), kind);

export default {
  id: 'gem', label: 'Treasure Gem', family: 'Items', old: 'gem',
  blurb: 'A plain cut stone with a few large facets. Each of the five colours has its own simple outline.',
  build(opts = {}) { const M = new K.Model('gem'); stoneAt(M, 'spin', 0, opts.gem || 'ruby'); return M.bake(); },
  anims: ['idle'],
  animate(group, t) { float(group.userData.model.rest().spin, t); },
  hitbox: [{ type: 'cylinder', size: [0.45, 1], sensor: true, note: 'collect' }],
  views: [
    { label: 'One gem' },
    { label: 'All five colours', build() { const M = new K.Model('gems'); Object.keys(PALETTES).forEach((k, i) => stoneAt(M, 'spin' + i, (i - 2) * 1.05, k)); return M.bake(); },
      animate(group, t) { const J = group.userData.model.rest(); for (let i = 0; i < 5; i++) float(J['spin' + i], t); },
      hitbox: [-2, -1, 0, 1, 2].map((i) => ({ type: 'cylinder', size: [0.45, 1], pos: [i * 1.05, 0, 0], sensor: true })) },
  ],
  notes: 'One vertex-coloured mesh, one draw call, no texture. Joint "spin" is the game\'s spin node, at y 0.08 as now. build({ gem }) takes ruby, emerald, sapphire, amethyst or topaz. Geometry and material are shared per colour, so do not dispose them with a single gem.',
  variants: Object.keys(PALETTES).map((k) => ({ label: k[0].toUpperCase() + k.slice(1), opts: { gem: k } })),
};
