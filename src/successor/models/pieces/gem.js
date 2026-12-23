// Treasure Gem: the cut gem a child draws. A flat hexagonal top, six big crown facets, six long facets down to a blunt point.
// One vertex-coloured mesh, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';
const { THREE, V3 } = K;

// deep: shaded end of a facet, body: main colour, hot: the light gathered in the point, edge: soft bevels and the top
export const PALETTES = {
  ruby:     { deep: '#a00038', body: '#ec1038', hot: '#ff4c58', edge: '#ff8a94' },
  emerald:  { deep: '#006a70', body: '#00b08c', hot: '#5cf8c0', edge: '#8cffd8' },
  sapphire: { deep: '#1626a8', body: '#1c5cf4', hot: '#48c4ff', edge: '#84ccff' },
  amethyst: { deep: '#4c109c', body: '#8c28e4', hot: '#ee7cff', edge: '#d890ff' },
  topaz:    { deep: '#dc5c00', body: '#ff9600', hot: '#ffe04c', edge: '#ffe070' },
};

const N = 6, TOP = { r: 0.265, y: 0.31 }, WAIST = { r: 0.43, y: 0.08 }, POINT = -0.5, BEVEL = 0.026, PUFF = 0.3;

// The cut as planes. Facets are pulled in by the bevel, then joined by strips and corner pieces.
function facets() {
  const at = (i, r, y) => { const a = i / N * K.TAU; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, out = [];
  out.push({ kind: 'top', i: 0, v: Array.from({ length: N }, (_, i) => at(i, TOP.r, TOP.y)) });
  for (let i = 0; i < N; i++) out.push({ kind: 'crown', i, v: [at(i, WAIST.r, WAIST.y), at(i + 1, WAIST.r, WAIST.y), at(i + 1, TOP.r, TOP.y), at(i, TOP.r, TOP.y)] });
  for (let i = 0; i < N; i++) out.push({ kind: 'point', i, v: [V3(0, POINT, 0), at(i + 1, WAIST.r, WAIST.y), at(i, WAIST.r, WAIST.y)] });
  return out;
}

function gemGeo(pal) {
  const C = Object.fromEntries(Object.entries(pal).map(([k, h]) => [k, new THREE.Color(h)])), F = facets(), key = (q) => q.toArray().map((x) => Math.round(x * 1e4)).join();
  const p = [], n = [], c = [], idx = [], corners = new Map(), edges = new Map();
  F.forEach((f) => {
    f.n = f.v[1].clone().sub(f.v[0]).cross(f.v[2].clone().sub(f.v[0])).normalize(); f.c = f.v.reduce((s, q) => s.add(q), V3(0, 0, 0)).divideScalar(f.v.length);
    f.v.forEach((q) => { const k = key(q); (corners.get(k) || corners.set(k, { q, f: [] }).get(k)).f.push(f); });
  });
  // the inner corner for each gem corner: where its facets meet once all are moved in by the bevel
  for (const o of corners.values()) { const [a, b, d] = o.f, m = new THREE.Matrix3().set(...a.n.toArray(), ...b.n.toArray(), ...d.n.toArray()); o.in = V3(...[a, b, d].map((f) => f.n.dot(o.q) - BEVEL)).applyMatrix3(m.invert()); }
  const tri = (a, b, d) => { const v = [a, b, d].map((i) => V3().fromArray(p, i * 3)); const x = v[1].sub(v[0]).cross(v[2].sub(v[0])); x.dot(V3().fromArray(n, a * 3)) < 0 ? idx.push(a, d, b) : idx.push(a, b, d); };
  const vert = (q, nn, col) => { p.push(...q.toArray()); n.push(...nn.toArray()); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
  const paint = (f, q) => {
    if (f.kind === 'top') return C.body.clone().lerp(C.edge, 0.42);
    const low = q.y < (f.kind === 'crown' ? 0.15 : -0.2), odd = f.i % 2;
    if (f.kind === 'crown') return C.body.clone().lerp(low ? C.deep : C.edge, low ? 0.25 + 0.3 * odd : 0.1);
    return low ? C.hot.clone().multiplyScalar(1.35) : C.deep.clone().lerp(C.body, odd ? 0.05 : 0.8);
  };
  for (const f of F) {
    const ids = f.v.map((q) => {
      const o = corners.get(key(q)), s = o.in.clone().addScaledVector(f.n, BEVEL), nn = f.n.clone().addScaledVector(s.clone().sub(f.c).normalize(), PUFF).normalize();
      const e = vert(s, nn, q.y === POINT ? C.hot.clone().multiplyScalar(1.45) : paint(f, s).lerp(C.edge, f.kind === 'point' ? 0.14 : 0.26)); (o.ring ??= []).push([f, e]); return { e, k: key(q), face: vert(s, nn, paint(f, s)) };
    });
    for (let i = 1; i < ids.length - 1; i++) tri(ids[0].face, ids[i].face, ids[i + 1].face);
    ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length], k = [a.k, b.k].sort().join('|'), l = edges.get(k) || edges.set(k, []).get(k); l.push(a.k < b.k ? [a.e, b.e] : [b.e, a.e]); });
  }
  for (const [[a, b], [d, e]] of edges.values()) { tri(a, b, e); tri(a, e, d); }
  for (const o of corners.values()) {
    const m = o.q.clone().normalize(), u = V3(0.3, 0.7, 0.6).cross(m).normalize(), w = m.clone().cross(u), ang = ([, i]) => { const q = V3().fromArray(p, i * 3).sub(o.in); return Math.atan2(q.dot(w), q.dot(u)); };
    const l = o.ring.sort((x, y) => ang(x) - ang(y)); for (let i = 1; i < l.length - 1; i++) tri(l[0][1], l[i][1], l[i + 1][1]);
  }
  const A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new A(p, 3)); g.setAttribute('normal', new A(n, 3)); g.setAttribute('color', new A(c, 3)); g.setIndex(idx); return g;
}

const MID = 0.48;           // height of the waist's middle inside the spin node
// Glass is lit from inside: the painted colours also glow, so the shaded side stays clear and bright.
function glassMat() {
  const m = K.mat('#c4c4c4', { finish: 'gloss', env: 0, spec: 0.75, sharp: 90, rim: 0.1, vertexColors: true, emissive: '#ffffff', glow: 0.6, unique: true }), kit = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { kit(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;'); };
  m.customProgramCacheKey = () => 'gemGlass'; return m;
}
const cache = new Map();    // one geometry and one material per colour, shared by every gem in a level
export function gemStone(M, parent, kind = 'ruby') {
  if (!PALETTES[kind]) kind = 'ruby';
  if (!cache.has(kind)) { const pal = PALETTES[kind]; cache.set(kind, [gemGeo(pal), glassMat()]); }
  M.add(...cache.get(kind), parent, { name: 'gemMesh', receive: false });
}

const float = (j, t) => { j.rotation.y = t * 2.2; j.position.y = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2)); };
const stoneAt = (M, name, x, kind) => gemStone(M, M.joint(name + 'Stone', M.joint(name, null, [x, 0.08, 0]), [0, MID, 0]), kind);

export default {
  id: 'gem', label: 'Treasure Gem', family: 'Items', old: 'gem',
  blurb: 'A chunky cut gem with a flat top and a deep point, in five colours.',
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
  notes: 'One vertex-coloured mesh, one draw call. Joint "spin" is the game\'s spin node, at y 0.08 as now. build({ gem }) takes ruby, emerald, sapphire, amethyst or topaz. Geometry and material are shared per colour, so do not dispose them with a single gem.',
  variants: Object.keys(PALETTES).map((k) => ({ label: k[0].toUpperCase() + k.slice(1), opts: { gem: k } })),
};
