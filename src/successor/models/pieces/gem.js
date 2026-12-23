// Treasure Gem: the "slant cut". One big slanted window on top, so the stone is tall at the back and low in front, over five wide facets
// that sit a little twisted and run down to a blunt, tipped foot. The stone is cut from planes (cutStone), so every facet is truly flat and every edge gets the same small rolled bevel.
// Depth is faked in three cheap layers: the far wall seen from inside (opaque), a see-through painted shell that carries an inner glow, and painted glints.
import * as K from '../kit.js';
const { THREE, V3 } = K;

// deep: shadowed facets, body: main colour, hot: lit facets, edge: bevels, core: the light inside, wall: far side seen through the stone
export const PALETTES = {
  ruby:     { deep: '#62003a', body: '#c8042e', hot: '#ff3430', edge: '#ffa27c', core: '#ff9a3c', wall: '#8c0030', wallHot: '#ff3c2c' },
  emerald:  { deep: '#004a5e', body: '#009a78', hot: '#14e096', edge: '#a8ffc0', core: '#d2ff5a', wall: '#005c58', wallHot: '#3cdc6e' },
  sapphire: { deep: '#16147c', body: '#1448e0', hot: '#2a92ff', edge: '#8fdcff', core: '#4ce8ff', wall: '#14208c', wallHot: '#1c90ff' },
  amethyst: { deep: '#3a0a7c', body: '#7a22d8', hot: '#c050ff', edge: '#f2b0ff', core: '#ff84d0', wall: '#4a0c94', wallHot: '#e044c4' },
  topaz:    { glow: 0.5, deep: '#d04e00', body: '#f58200', hot: '#ffb414', edge: '#ffec90', core: '#fff478', wall: '#c45000', wallHot: '#ffc020' },
};

// ---------- the cut: [heading in degrees, tilt up (+) or down (-) in degrees, distance from the middle, tone 0 deep .. 1 hot, glint]
const CUT = (() => {
  const c = [[0, 56, 0.225, 0.8, 1]];                                                        // the big slanted window
  const crown = [0.45, 1, 0.05, 0.62, 0.15], long = [0.15, 0.9, 0.35, 0, 0.65];
  for (let i = 0; i < 5; i++) c.push([i * 72 + 36, 24, 0.297, crown[i], i === 2 ? 1 : i === 0 ? 0 : 2]);
  for (let i = 0; i < 5; i++) c.push([i * 72 + 16, -28, 0.262, long[i], 0]);
  c.push([205, -74, 0.35, 1, 0]);
  return c.map(([a, e, d, tone, glint]) => { a *= Math.PI / 180; e *= Math.PI / 180; return { n: V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), d, tone, glint }; });
})();
const BEVEL = 0.026;

// Intersect the half-spaces n.p <= d - r, then push each facet back out by r: flat facets joined by rolled edges and corners.
function cutStone(cut, r) {
  const F = cut.map((f) => ({ ...f, v: [] })), P = [], m = new THREE.Matrix3();
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) for (let k = j + 1; k < F.length; k++) {
    const a = F[i].n, b = F[j].n, c = F[k].n; m.set(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); if (Math.abs(m.determinant()) < 1e-4) continue;
    const p = V3(F[i].d - r, F[j].d - r, F[k].d - r).applyMatrix3(m.invert());
    if (F.some((f) => f.n.dot(p) > f.d - r + 1e-5)) continue;
    let q = P.find((o) => o.p.distanceTo(p) < 1e-4); if (!q) P.push(q = { p, f: new Set() }); q.f.add(i).add(j).add(k);
  }
  const order = (list, n, c) => { const u = V3(0.31, 0.77, 0.55).cross(n).normalize(), w = n.clone().cross(u); return list.sort((A, B) => Math.atan2(A.q.dot(w) - c.dot(w), A.q.dot(u) - c.dot(u)) - Math.atan2(B.q.dot(w) - c.dot(w), B.q.dot(u) - c.dot(u))); };
  F.forEach((f, i) => {
    const l = P.filter((o) => o.f.has(i)).map((o) => ({ o, q: o.p.clone().addScaledVector(f.n, r) })); if (l.length < 3) throw new Error('gem: facet ' + i + ' vanished');
    f.c = l.reduce((s, o) => s.add(o.q), V3(0, 0, 0)).divideScalar(l.length); f.v = order(l, f.n, f.c);
  });
  return { F, P, order };
}

// triangles with their own colour and normal per corner
class Soup {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(...v) { const [a, b, c] = v; const x = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)); if (x.dot(a.n) < 0) v = [a, c, b]; for (const q of v) { this.p.push(...q.p.toArray()); this.n.push(...q.n.toArray()); this.c.push(q.c.r, q.c.g, q.c.b); } }
  fan(l) { for (let i = 1; i < l.length - 1; i++) this.tri(l[0], l[i], l[i + 1]); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
const C = (h) => new THREE.Color(h);
const ramp3 = (a, b, c, t) => (t < 0.5 ? a.clone().lerp(b, t * 2) : b.clone().lerp(c, t * 2 - 1));

function stoneGeos(pal) {
  const deep = C(pal.deep), body = C(pal.body), hot = C(pal.hot), edge = C(pal.edge), wall = C(pal.wall), wallHot = C(pal.wallHot), core = C(pal.core), white = C('#ffffff');
  const { F, P, order } = cutStone(CUT, BEVEL), shell = new Soup(), back = new Soup(), glints = new Soup();
  F.forEach((f, i) => {
    const tone = ramp3(deep, body, hot, f.tone), n = f.n;
    const lean = V3(0.35, 1, 0).applyAxisAngle(K.Y, Math.atan2(n.x, n.z)); // each facet is painted darker toward its upper corner
    // light pools low in the stone, on the side away from the window: the inside glow of a boiled sweet
    const at = (q, k) => { const low = K.sstep(0.1, -0.36, q.y), top = K.sstep(-0.05, 0.16, q.clone().sub(f.c).dot(lean)); return { p: q, n, c: tone.clone().lerp(hot, 0.4 * low).lerp(deep, 0.42 * top).lerp(edge, k) }; };
    const out = f.v.map((o) => at(o.q, 0.22)), inn = f.v.map((o) => at(o.q.clone().lerp(f.c, 0.3), 0));
    for (let k = 0; k < out.length; k++) { const j = (k + 1) % out.length; shell.tri(out[k], out[j], inn[j]); shell.tri(out[k], inn[j], inn[k]); }
    shell.fan(inn);
    // the far wall: same facets, tones shuffled so front and back never line up
    const t = (f.tone * 3.7 + i * 0.37) % 1, wc = wall.clone().lerp(wallHot, t); back.fan(f.v.map((o) => ({ p: o.q, n, c: wc.clone().lerp(core, 0.25 * K.sstep(0, -0.3, o.q.y)) })));
    if (f.glint) { // a slanted pair of painted light bars, clipped to the facet
      const up = V3(0.45, 1, 0).applyAxisAngle(K.Y, Math.atan2(n.x, n.z)), s = up.addScaledVector(n, -up.dot(n)).normalize(), poly = f.v.map((o) => o.q.clone().lerp(f.c, 0.24).addScaledVector(n, 0.002));
      const w = Math.max(...poly.map((q) => Math.abs(q.clone().sub(f.c).dot(s))));
      for (const [a, b] of f.glint === 1 ? [[0.3, 0.66], [0.1, 0.2]] : [[0.35, 0.55]]) { let l = poly; for (const [sg, lim] of [[1, b * w], [-1, -a * w]]) { const o = []; l.forEach((q, k) => { const e = l[(k + 1) % l.length], dq = sg * q.clone().sub(f.c).dot(s) - lim, de = sg * e.clone().sub(f.c).dot(s) - lim; if (dq <= 0) o.push(q); if ((dq < 0) !== (de < 0)) o.push(q.clone().lerp(e, dq / (dq - de))); }); l = o; } if (l.length > 2) glints.fan(l.map((q) => ({ p: q, n, c: white.clone().lerp(edge, 0.25) }))); }
    }
  });
  // rolled edges and corners
  const bev = (o, i, S = shell) => ({ p: o.p.clone().addScaledVector(F[i].n, BEVEL), n: F[i].n, c: S === back ? wall.clone().lerp(wallHot, 0.75) : edge.clone().lerp(hot, 0.35 * K.sstep(0.1, -0.3, o.p.y)) });
  for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) { const s = [...P[a].f].filter((x) => P[b].f.has(x)); if (s.length === 2) for (const S of [shell, back]) { const q = [bev(P[a], s[0], S), bev(P[b], s[0], S), bev(P[b], s[1], S), bev(P[a], s[1], S)]; S.tri(q[0], q[1], q[2]); S.tri(q[0], q[2], q[3]); } }
  for (const o of P) { const c = o.p.clone(), n = c.clone().normalize(), l = order([...o.f].map((i) => ({ q: bev(o, i).p, i })), n, c); for (const S of [shell, back]) S.fan(l.map((x) => bev(o, x.i, S))); }
  return { shell: shell.geo(), back: back.geo(), glints: glints.geo() };
}

// The see-through shell. It also paints the light inside: how near the line of sight, bent a little at each flat facet, passes to a
// bright seed low in the stone. Each facet therefore shows the glow in a different place, and it slides as the gem turns.
function shellMat(pal) {
  const m = K.mat('#ffffff', { finish: 'gloss', opacity: 0.76, emissive: pal.body, glow: pal.glow ?? 0.34, env: 0, spec: 0.3, rim: 0, unique: true }), kit = m.onBeforeCompile;
  const u = { gCore: { value: C(pal.core) }, gHalo: { value: C(pal.hot) } };
  m.onBeforeCompile = (s, r) => {
    kit(s, r); Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 gSeed;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gSeed = (modelViewMatrix * vec4(0.0, -0.09, 0.0, 1.0)).xyz;');
    s.fragmentShader = 'varying vec3 gSeed; uniform vec3 gCore; uniform vec3 gHalo;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 gP = -vViewPosition, gD = refract(normalize(gP), normalize(normal), 0.7); float gR = length(cross(gSeed - gP, gD));
      float gA = exp(-gR * gR / 0.030), gB = exp(-gR * gR / 0.0065);
      outgoingLight = mix(outgoingLight, gHalo, 0.6 * gA); outgoingLight = mix(outgoingLight, gCore, 0.8 * gB); diffuseColor.a = mix(diffuseColor.a, 1.0, gB);
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gemShell'; return m;
}

const MID = 0.4;            // height of the stone's middle inside the spin node
const cache = new Map();    // one set of geometry and materials per colour, shared by every gem in a level
function partsOf(kind) {
  if (!PALETTES[kind]) kind = 'ruby'; if (cache.has(kind)) return cache.get(kind);
  const pal = PALETTES[kind], g = stoneGeos(pal), wall = K.glow('#ffffff', { side: THREE.BackSide }).clone(), glint = K.glow('#ffffff', { opacity: 0.88 }).clone();
  wall.vertexColors = glint.vertexColors = true;
  const o = { ...g, wall, glint, shellMat: shellMat(pal) }; cache.set(kind, o); return o;
}
export function gemStone(M, parent, kind = 'ruby') {
  const q = partsOf(kind);
  M.add(q.back, q.wall, parent, { name: 'gemWall' });
  M.add(q.shell, q.shellMat, parent, { name: 'gemShell', order: 1 });
  M.add(q.glints, q.glint, parent, { name: 'gemGlints', order: 2 });
}

export default {
  id: 'gem', label: 'Treasure Gem', family: 'Items', old: 'gem',
  blurb: 'A chunky cut gem with one big slanted window on top and a warm light glowing inside, like a boiled sweet. Same five colours as before, each with its own shades.',
  build(opts = {}) {
    const M = new K.Model('gem'), spin = M.joint('spin', null, [0, 0.08, 0]), stone = M.joint('stone', spin, [0, MID, 0]);
    gemStone(M, stone, opts.gem || 'ruby'); return M.bake();
  },
  anims: ['idle'],
  animate(group, t) { const J = group.userData.model.rest(); J.spin.rotation.y = t * 2.2; J.spin.position.y = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2)); },
  hitbox: [{ type: 'cylinder', size: [0.45, 1], sensor: true, note: 'collect' }],
  views: [
    { label: 'One gem' },
    { label: 'All five colours', build() {
      const M = new K.Model('gems'), all = Object.keys(PALETTES); all.forEach((k, i) => { const s = M.joint('spin' + i, null, [(i - 2) * 0.85, 0.08, 0]); gemStone(M, M.joint('stone' + i, s, [0, MID, 0]), k); }); return M.bake();
    }, animate(group, t) { const J = group.userData.model.rest(); for (let i = 0; i < 5; i++) { J['spin' + i].rotation.y = t * 2.2 + i * 1.25; J['spin' + i].position.y = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2 + i)); } }, hitbox: [-2, -1, 0, 1, 2].map((i) => ({ type: 'cylinder', size: [0.45, 1], pos: [i * 0.85, 0, 0], sensor: true })) },
  ],
  notes: 'The game finds the node "spin" (Collectible turns and bobs it); it sits at y 0.08 as before. Colour comes from the "gem" prop: build({ gem }) takes ruby, emerald, sapphire, amethyst or topaz; "worth" does not change the look. Colours, geometry and materials are cached per colour, so do not dispose them with a single gem. gemShell has a small shader patch for the inner glow. Only gemWall casts a shadow.',
  variants: Object.keys(PALETTES).map((k) => ({ label: k[0].toUpperCase() + k.slice(1), opts: { gem: k } })),
};
