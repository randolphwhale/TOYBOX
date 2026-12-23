// Mana Crystal: one tall, chubby six-sided crystal with a point at both ends and one short baby growing from its foot.
// Cut the same way as the Treasure Gem (gem.js): flat facets, narrow soft bevels. One vertex-coloured mesh and one soft glow.
import * as K from '../kit.js';
const { THREE, V3 } = K;

// deep: the lower point, body: the middle, tip: the upper point, edge: the light a bevel catches, warm: the glow inside, low in the middle
const LOOK = {
  live:  { deep: '#4a0cc0', body: '#5a3cff', tip: '#74e2ff', edge: '#c4f0ff', warm: '#b884ff', glow: 0.62 },
  spent: { deep: '#3c3560', body: '#5c5a88', tip: '#8890b0', edge: '#a4acc6', warm: '#6c6890', glow: 0.25 },
};
const TONE = [1.2, 0.76, 1.0, 0.66, 1.1, 0.84];   // brightness of the six sides, so neighbours never match
const N = 6, PUFF = 0.3, MID = 0.72;   // MID: height of the crystal's middle inside the piece
// rings from bottom to top: [height, radius]; radius 0 is a point
const BIG = { rings: [[-0.62, 0], [-0.34, 0.253], [0.26, 0.34], [0.68, 0]], bevel: 0.021, turn: 0 };
const BABY = { rings: [[0, 0.11], [0.36, 0.165], [0.56, 0]], bevel: 0.015, turn: 0.5 };
const GROWN = { p: [0.035, -0.32, 0], r: [0, 0, -0.62], s: 1.18 };   // the baby leans straight out of one facet

// Facets are pulled in by the bevel, then joined by strips and corner pieces. An open lower end is hidden inside the big crystal.
function crystalGeo({ rings, bevel, turn }, look) {
  const C = Object.fromEntries(['deep', 'body', 'tip', 'edge', 'warm'].map((k) => [k, new THREE.Color(look[k])])), y0 = rings[0][0], y1 = rings[rings.length - 1][0];
  const at = (i, [y, r]) => { const a = (i + turn) / N * K.TAU; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, key = (q) => q.toArray().map((x) => Math.round(x * 1e4)).join();
  const p = [], n = [], c = [], idx = [], corners = new Map(), edges = new Map(), F = [];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = rings[j], b = rings[j + 1], v = !a[1] ? [at(i, a), at(i + 1, b), at(i, b)] : !b[1] ? [at(i, a), at(i + 1, a), at(i, b)] : [at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)];
    F.push({ i, end: !b[1] ? 1 : 0, v });
  }
  for (const f of F) {
    f.n = f.v[1].clone().sub(f.v[0]).cross(f.v[2].clone().sub(f.v[0])).normalize(); f.c = f.v.reduce((s, q) => s.add(q), V3(0, 0, 0)).divideScalar(f.v.length);
    f.v.forEach((q) => { const k = key(q); (corners.get(k) || corners.set(k, { q, f: [], ring: [] }).get(k)).f.push(f); });
  }
  // the inner corner: where the facets meet once all are moved in by the bevel
  for (const o of corners.values()) { const m = [...o.f.map((f) => f.n), V3(0, -1, 0)].slice(0, 3); o.in = V3(...m.map((a) => a.dot(o.q) - bevel)).applyMatrix3(new THREE.Matrix3().set(...m.flatMap((a) => a.toArray())).invert()); }
  const tri = (a, b, d) => { const v = [a, b, d].map((i) => V3().fromArray(p, i * 3)), x = v[1].sub(v[0]).cross(v[2].sub(v[0])); x.dot(V3().fromArray(n, a * 3)) < 0 ? idx.push(a, d, b) : idx.push(a, b, d); };
  const vert = (q, nn, col) => { p.push(...q.toArray()); n.push(...nn.toArray()); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
  const blend = (y) => { const t = (y - y0) / (y1 - y0); return t < 0.5 ? C.deep.clone().lerp(C.body, t / 0.5) : C.body.clone().lerp(C.tip, (t - 0.5) / 0.5); };
  const paint = (f, y) => blend(y).lerp(f.i % 2 ? C.deep : C.tip, f.i % 2 ? 0.34 : 0.1).multiplyScalar(TONE[f.i]);
  for (const f of F) {
    const ids = f.v.map((q) => {
      const o = corners.get(key(q)), s = o.in.clone().addScaledVector(f.n, bevel), nn = f.n.clone().addScaledVector(s.clone().sub(f.c).normalize(), PUFF).normalize();
      const e = vert(s, nn, paint(f, s.y).lerp(C.edge, 0.03 + 0.4 * ((s.y - y0) / (y1 - y0)) ** 4)); o.ring.push([f, e]); return { e, k: key(q), face: vert(s, nn, paint(f, s.y)) };
    });
    if (ids.length === 4 && rings.length === 4) {   // a long side of the big one: the warm glow sits low in its middle
      const q = V3(0, 0, 0); ids.forEach(({ face }, i) => q.addScaledVector(V3().fromArray(p, face * 3), i < 2 ? 0.31 : 0.19));
      const mid = vert(q, f.n, C.warm.clone().multiplyScalar(0.45 + 0.55 * TONE[f.i])); ids.forEach((a, i) => tri(a.face, ids[(i + 1) % 4].face, mid));
    } else for (let i = 1; i < ids.length - 1; i++) tri(ids[0].face, ids[i].face, ids[i + 1].face);
    ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length], k = [a.k, b.k].sort().join('|'), l = edges.get(k) || edges.set(k, []).get(k); l.push(a.k < b.k ? [a.e, b.e] : [b.e, a.e]); });
  }
  for (const l of edges.values()) if (l.length === 2) { const [[a, b], [d, e]] = l; tri(a, b, e); tri(a, e, d); }
  for (const o of corners.values()) {
    if (o.f.length < 3) continue;
    const m = o.q.clone().sub(V3(0, (y0 + y1) / 2, 0)).normalize(), u = V3(0.3, 0.7, 0.6).cross(m).normalize(), w = m.clone().cross(u), ang = ([, i]) => { const q = V3().fromArray(p, i * 3).sub(o.in); return Math.atan2(q.dot(w), q.dot(u)); };
    const l = o.ring.sort((x, y) => ang(x) - ang(y)); for (let i = 1; i < l.length - 1; i++) tri(l[0][1], l[i][1], l[i + 1][1]);
  }
  const A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new A(p, 3)); g.setAttribute('normal', new A(n, 3)); g.setAttribute('color', new A(c, 3)); g.setIndex(idx); return g;
}

// Lit from inside: the painted colours also glow, so the shaded side stays clear and bright.
function glassMat(glow) {
  const m = K.mat('#c4c4c4', { finish: 'gloss', env: 0, spec: 0.75, sharp: 90, rim: 0.1, vertexColors: true, emissive: '#ffffff', glow, unique: true }), kit = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { kit(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;'); };
  m.customProgramCacheKey = () => 'gemGlass'; return m;
}
const cache = new Map();   // one geometry and one material per look, shared by every crystal in a level
function parts(kind) {
  if (!cache.has(kind)) { const L = LOOK[kind]; cache.set(kind, [K.merge([crystalGeo(BIG, L), K.place(crystalGeo(BABY, L), GROWN)]).rotateY(-K.TAU / 6), glassMat(L.glow)]); }
  return cache.get(kind);
}

// A soft round light behind the crystal that always faces the camera.
let haloGeo = null, haloMat = null;
function softGlow() {
  if (!haloMat) {
    const map = K.paint(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 1], [0.35, 0.8], [0.65, 0.3], [0.85, 0.06], [1, 0]]) r.addColorStop(t, `rgba(150,170,255,${a})`); g.fillStyle = r; g.clearRect(0, 0, 64, 64); g.fillRect(0, 0, 64, 64); });
    haloMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    haloMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xyz += transformed * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * mvPosition;'); };
    haloGeo = new THREE.CircleGeometry(1, 8).scale(0.68, 0.86, 1); haloGeo.attributes.position.setZ(0, -0.6);
    haloGeo.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 1.3); haloGeo.boundingBox = new THREE.Box3(V3(-0.3, -0.5, -0.3), V3(0.3, 0.5, 0.3)); // the light does not count toward the size
  }
  const m = new THREE.Mesh(haloGeo, haloMat); m.name = 'glow'; m.raycast = () => {}; return m;
}

export default {
  id: 'mana_crystal', label: 'Mana Crystal', family: 'Items', old: 'mana_crystal',
  blurb: 'A tall, chubby glowing crystal, violet at the foot and pale blue at the top, with one baby crystal growing from its side.',
  build(opts = {}) {
    const M = new K.Model('mana_crystal'); M.joint('spin', null, [0, MID, 0]); M.joint('halo', 'spin', [0, 0, 0]);
    M.add(...parts(opts.spent ? 'spent' : 'live'), 'spin', { name: 'crystal', receive: false });
    const g = M.bake(); if (!opts.spent) g.getObjectByName('halo').add(softGlow()); return g;
  },
  anims: ['idle'],
  animate(group, t) {
    const J = group.userData.model.rest(); J.spin.rotation.y = t * 1.4; J.spin.position.y = MID + 0.05 * Math.sin(t * 2); J.halo.scale.setScalar(1 + 0.06 * Math.sin(t * 2));
  },
  hitbox: [{ type: 'cylinder', size: [0.45, 1.45], sensor: true, note: 'collect' }],
  views: [{ label: 'On its own' }],
  notes: 'Joint "spin" is the game\'s spin node (it turns and bobs); it carries everything. Joint "halo" is the soft glow and breathes. build({ spent: true }) is the dull, unlit one while it waits to come back. Geometry and materials are shared, so do not dispose them with a single crystal.',
  variants: [{ label: 'Full of mana', opts: {} }, { label: 'Spent, waiting to come back', opts: { spent: true } }],
};
