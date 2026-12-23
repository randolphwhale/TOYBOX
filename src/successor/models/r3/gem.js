// Treasure Gem: five cut stones, each colour with a cut of its own, so they can be told apart by shape as well.
// A cut is a list of planes, as a gem cutter would set them. The planes make the outside: flat facets, each with a tone of its own, so a stone
// reads as a few large areas (light table, middle crown, dark band under the girdle) even when it is forty pixels wide. A second, short list
// is the back of the stone seen through the front: every pixel bends its line of sight inward, finds the back facet it lands on and takes
// that facet's light. One mesh, one opaque material and one draw call per gem, no texture. Works with gfx/instancing.js.
import * as K from '../kit.js';
const { THREE, V3, TAU } = K;

// deep: facets that hold no light, body: the stone's colour, hot: light gathered inside, edge: polished edges and glints
export const PALETTES = {
  ruby:     { deep: '#7a0040', body: '#e40a3c', hot: '#ff4e54', edge: '#ffd8cc' },
  emerald:  { deep: '#00606a', body: '#00b872', hot: '#74ff9c', edge: '#e0ffe0' },
  sapphire: { deep: '#1c1690', body: '#1a56f0', hot: '#3cc8ff', edge: '#c4f4ff' },
  amethyst: { deep: '#380c8c', body: '#8c2ce8', hot: '#f07cff', edge: '#fcd4ff' },
  topaz:    { deep: '#c03c00', body: '#ff9408', hot: '#ffe03c', edge: '#fff8c4' },
};

// ---------- the cuts
// ring: n equal planes round the up axis, each through two points [radius, height]. turn 0.5 sets them between the facets of the ring before.
// tone: how light the facet is by itself, 0 (deep) to 1 (hot), or a straight ramp over its height. Outside planes only.
const ring = (n, turn, [r1, y1], [r2, y2], tone = 0) => { const l = Math.hypot(r1 - r2, y2 - y1), c = (y2 - y1) / l, s = (r1 - r2) / l; return Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * TAU; return { n: V3(Math.sin(a) * c, s, Math.cos(a) * c), d: r1 * c + y1 * s, tone, odd: i % 2 ? 1 : -1 }; }); };
const flat = (y, tone = 0) => ({ n: V3(0, Math.sign(y), 0), d: Math.abs(y), tone, odd: 0 });
const upright = (l) => l.map((f) => ({ ...f, n: V3(f.n.x, -f.n.z, f.n.y) })); // stand a stone on its edge, its table facing us
const both = (l) => [...l, ...l.map((f) => ({ ...f, n: V3(f.n.x, -f.n.y, f.n.z) }))];
// step: the emerald's terraces, from inset o1 at depth z1 to o2 at z2, on the sides k picks
const step = ([o1, z1], [o2, z2], tone, k = () => true) => { const out = []; for (let i = 0; i < 8; i++) if (k(i)) { const a = i / 8 * TAU, D = i % 2 ? 0.425 : i % 4 ? 0.315 : 0.41, l = Math.hypot(o2 - o1, z2 - z1), c = (z2 - z1) / l, q = (o2 - o1) / l; for (const s of z1 ? [1, -1] : [1]) out.push({ n: V3(Math.sin(a) * c, Math.cos(a) * c, s * q), d: (D - o1) * c + z1 * q, tone, odd: i % 4 ? 1 : -1 }); } return out; };
// skin: the outside. back: what is seen inside, at most nine entries, because every pixel walks this list. `pair` entries also stand for
// the plane straight opposite, so eight of them give sixteen back facets for the price of eight.
const pair = (l) => l.map((f) => ({ ...f, pair: true }));
const CUTS = {
  // brilliant: broad table, star and main facets, deep pointed back
  ruby: { skin: () => [flat(0.36, 0.86), ...ring(8, 0, [0.43, 0.13], [0.275, 0.36], 0.32), ...ring(8, 0.5, [0.39, 0.235], [0.245, 0.375], 0.42), ...ring(8, 0.5, [0.445, 0.13], [0.39, 0.26], 0.34),
    ...ring(8, 0, [0.43, 0], [0.43, 1], 0.3), ...ring(8, 0, [0, -0.44], [0.43, 0.08], (y) => 0.2 - 0.7 * y), ...ring(8, 0.5, [0.13, -0.3], [0.437, 0.08], (y) => 0.02 - 0.5 * y)],
    back: () => [flat(0.36), ...ring(8, 0, [0, -0.44], [0.43, 0.08])].map((f) => ({ ...f, odd: f.odd * 1.8 })) },
  // step cut: an upright tablet with cropped corners and long terraces
  emerald: { skin: () => [...step([0, 0], [0, 1], 0.2), ...step([0, 0.05], [0.06, 0.145], 0.27), ...step([0.06, 0.145], [0.15, 0.215], 0.36), ...[1, -1].map((s) => ({ n: V3(0, 0, s), d: 0.215, tone: 0.64 }))],
    back: () => pair([...step([0.02, 0.05], [0.15, 0.13], 0, (i) => i % 2 === 0 && i < 4), ...step([0.15, 0.13], [0.36, 0.2], 0, (i) => i % 2 === 0 && i < 4)]) },
  // long double point: the old gem's shape, properly cut
  sapphire: { skin: () => [...ring(6, 0, [0.33, 0.06], [0.03, 0.43], 0.56), ...ring(6, 0, [0.03, -0.43], [0.33, 0.0], 0.4), ...ring(6, 0.5, [0.345, 0.06], [0.2, 0.3], 0.44), ...ring(6, 0.5, [0.2, -0.25], [0.345, 0.0], 0.1), ...ring(6, 0, [0.33, 0], [0.33, 1], 0.24)],
    back: () => pair(ring(6, 0, [0.33, 0.03], [0.03, 0.43])) },
  // round, set upright: one wide table on each face, one even ring of ten crown facets, a narrow girdle. Its light is steadier than the
  // others': more from which way a facet faces, less from the inside, so the table stays one clean area.
  amethyst: { up: 0.4, inside: 0.42, skin: () => upright([...both([flat(0.185, 0.76), ...ring(10, 0, [0.42, 0.055], [0.28, 0.185], (y) => 0.25 + 0.32 * y)]), ...ring(10, 0, [0.42, 0], [0.42, 1], (y) => 0.22 + 0.4 * y)]),
    back: () => pair(upright([flat(0.185), ...ring(5, 0, [0.42, 0.06], [0.13, 0.185])].map((f) => ({ ...f, odd: 0 })))) },
  // briolette: a faceted drop
  topaz: { skin: () => [flat(-0.4, 0.3), ...ring(8, 0, [0.16, -0.4], [0.31, -0.24], 0.14), ...ring(8, 0.5, [0.33, -0.25], [0.35, -0.08], 0.3), ...ring(8, 0, [0.35, -0.1], [0.28, 0.1], 0.38), ...ring(8, 0.5, [0.29, 0.06], [0.0, 0.47], 0.48)],
    back: () => pair(ring(8, 0.5, [0.365, 0], [0, 0.475])) },
};

// ---------- planes -> solid. Each facet is cut out of its plane by all the others, then pulled in by EDGE; strips and corner pieces close the gaps.
const EDGE = 0.0036;
function cutStone(planes) {
  const seen = [], corner = (q) => { let k = seen.findIndex((s) => s.distanceTo(q) < 0.012); if (k < 0) k = seen.push(q.clone()) - 1; return k; };
  const F = [];
  for (const f of planes) {
    const u = (Math.abs(f.n.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0)).cross(f.n).normalize(), w = f.n.clone().cross(u), o = f.n.clone().multiplyScalar(f.d);
    let P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => o.clone().addScaledVector(u, a * 3).addScaledVector(w, b * 3));
    for (const g of planes) if (g !== f && P.length) P = P.flatMap((a, i) => { const b = P[(i + 1) % P.length], x = g.n.dot(a) - g.d, y = g.n.dot(b) - g.d, r = x <= 1e-6 ? [a] : []; if ((x < -1e-6 && y > 1e-6) || (x > 1e-6 && y < -1e-6)) r.push(a.clone().lerp(b, x / (x - y))); return r; });
    const ids = P.map(corner).filter((k, i, l) => k !== l[(i + 1) % l.length]); if (ids.length > 2) F.push({ n: f.n, tone: f.tone, ids });
  }
  const p = [], n = [], kind = [], idx = [], strips = new Map(), corners = new Map();
  const vert = (q, m, k) => { p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); kind.push(k[0], k[1]); return p.length / 3 - 1; };
  const tri = (a, b, c, out) => { const A = V3().fromArray(p, a * 3), x = V3().fromArray(p, b * 3).sub(A).cross(V3().fromArray(p, c * 3).sub(A)); x.dot(out) < 0 ? idx.push(a, c, b) : idx.push(a, b, c); };
  for (const f of F) {
    const Q = f.ids.map((k) => seen[k]), N = Q.length, dir = Q.map((q, i) => Q[(i + 1) % N].clone().sub(q).normalize());
    const inner = Q.map((q, i) => { const a = dir[(i + N - 1) % N], b = dir[i], s = Math.max(0.35, V3().crossVectors(a, b).length()); return q.clone().addScaledVector(b.clone().sub(a), EDGE / s); });
    const tone = (q) => typeof f.tone === 'number' ? f.tone : f.tone(q.y);
    const face = inner.map((q) => vert(q, f.n, [0, tone(q)])), rim = inner.map((q) => vert(q, f.n, [1, tone(q)]));
    for (let i = 1; i < N - 1; i++) tri(face[0], face[i], face[i + 1], f.n);
    f.ids.forEach((k, i) => { const j = (i + 1) % N, m = f.ids[j], key = Math.min(k, m) + '|' + Math.max(k, m); (strips.get(key) || strips.set(key, []).get(key)).push(k < m ? [rim[i], rim[j], f.n] : [rim[j], rim[i], f.n]); (corners.get(k) || corners.set(k, []).get(k)).push([rim[i], f.n]); });
  }
  for (const l of strips.values()) if (l.length === 2) { const [[a, b, m], [c, d, o]] = l, out = m.clone().add(o); tri(a, b, d, out); tri(a, d, c, out); }
  for (const [k, l] of corners) {
    const m = l.reduce((s, q) => s.add(q[1]), V3(0, 0, 0)).normalize(), u = V3(0.31, 0.71, 0.63).cross(m).normalize(), w = m.clone().cross(u), at = (i) => { const q = V3().fromArray(p, i * 3).sub(seen[k]); return Math.atan2(q.dot(w), q.dot(u)); };
    l.sort((x, y) => at(x[0]) - at(y[0])); for (let i = 1; i < l.length - 1; i++) tri(l[0][0], l[i][0], l[i + 1][0], m);
  }
  const F32 = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F32(p, 3)); g.setAttribute('normal', new F32(n, 3)); g.setAttribute('cut', new F32(kind, 2)); g.setIndex(idx);
  g.userData = { corners: seen, edges: strips.size, open: [...strips.values()].filter((l) => l.length !== 2).length }; return g;
}

// ---------- the stone's light
function stoneMat(pal, back, up = 0.19, inside = 1) {
  const m = K.mat('#ffffff', { finish: 'rubber', unique: true, spec: 0, env: 0, rim: 0.001 }), N = back.length, col = (c) => ({ value: new THREE.Color(c) });
  const u = { gP: { value: back.map((f) => new THREE.Vector4(f.n.x, f.n.y, f.n.z, f.d)) }, gT: { value: back.map((f) => new THREE.Vector2(f.odd, f.pair ? 1 : 0)) }, gDeep: col(pal.deep), gBody: col(pal.body), gHot: col(pal.hot), gEdge: col(pal.edge) };
  const wire = (q) => {
  q.userData = {}; q.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec2 cut; varying vec3 gPos; varying vec3 gEye; varying vec3 gNor; varying vec3 gKey; varying vec2 gCut;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mat4 gM = modelViewMatrix;
      #ifdef USE_INSTANCING
        gM = gM * instanceMatrix;
      #endif
      gPos = position; gNor = normal; gCut = cut;
      gEye = mvPosition.xyz * mat3(gM);                              // from the eye to this point, seen from the stone
      gKey = normalize(vec3(-0.5, 0.72, 0.5)) * mat3(gM);            // the light: always over the viewer's left shoulder`);
    s.fragmentShader = `uniform vec4 gP[${N}]; uniform vec2 gT[${N}]; uniform vec3 gDeep; uniform vec3 gBody; uniform vec3 gHot; uniform vec3 gEdge; varying vec3 gPos; varying vec3 gEye; varying vec3 gNor; varying vec3 gKey; varying vec2 gCut;
      vec3 gRamp(float v) { vec3 c = mix(gDeep, gBody, smoothstep(0.04, 0.46, v)); c = mix(c, gHot, smoothstep(0.5, 0.92, v)); return mix(c, gEdge, smoothstep(0.95, 1.5, v)); }
    ` + s.fragmentShader
      .replace('#include <lights_fragment_begin>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '') // the stone makes its own light: skip the scene's
      .replace('#include <opaque_fragment>', `{
      vec3 N = normalize(gNor), E = normalize(gEye), L = normalize(gKey);
      float px = length(fwidth(gPos)), near = 1.0 - smoothstep(0.02, 0.045, px), in1 = 0.0, in2 = 0.0, t1 = 9.0, t2 = 9.0;   // px: how much stone one pixel covers
      if (near > 0.0) {                                                    // far away the inside is too fine to see, so it is not worked out
        vec3 D = refract(E, N, 0.62), n1 = N, n2 = N; float h1 = 0.0, h2 = 0.0;
        for (int i = 0; i < ${N}; i++) {
          float c = dot(gP[i].xyz, D), s = c < 0.0 ? -gT[i].y : 1.0; c *= s; if (c < 0.001) continue;
          float t = (gP[i].w - s * dot(gP[i].xyz, gPos)) / c; if (t < -0.01 || t >= t2) continue;
          if (t < t1) { t2 = t1; n2 = n1; h2 = h1; t1 = t; n1 = gP[i].xyz * s; h1 = gT[i].x; } else { t2 = t; n2 = gP[i].xyz * s; h2 = gT[i].x; }
        }
        in1 = 0.55 * dot(reflect(D, n1), L) + 0.13 * h1; in2 = 0.55 * dot(reflect(D, n2), L) + 0.13 * h2;
      }
      float gap = t2 - t1, inner = mix(0.5 * (in1 + in2), in1, smoothstep(0.0, fwidth(gap) + 1e-4, gap));
      float up = dot(N, L), g = dot(reflect(E, N), L);
      float v = gCut.y + ${up} * up + inner * near${inside === 1 ? '' : ' * ' + inside}; v = min(v, 0.55 + (v - 0.55) * 0.45);   // the stone itself stays in its own colour: only the highlight goes pale
      float line = clamp(0.007 / px, 0.0, 1.0); line *= line;                                          // an edge thinner than a pixel fades out instead of flickering
      v += smoothstep(0.88, 0.97, g) * mix(1.0, line, gCut.x) * (0.62 + 1.5 * dot(gPos, L));   // the one facet that mirrors the light is the highlight
      vec3 c = gRamp(v);
      c = mix(c, gRamp(v + 0.4), gCut.x * smoothstep(0.15, 0.75, up) * line);    // polished edges: a lighter tint of their own facet, on the lit side only
      vec3 day = vec3(0.0);
      #if NUM_DIR_LIGHTS > 0
        day += directionalLights[0].color * 0.36;
      #endif
      #if NUM_HEMI_LIGHTS > 0
        day += hemisphereLights[0].skyColor * 0.3;
      #endif
      outgoingLight = c * (0.5 + 0.5 * min(1.0, dot(day + ambientLightColor * 0.2, vec3(0.3333)))); // a dark level dims the stone to a half, never out
    }
    #include <opaque_fragment>`);
  };
  q.customProgramCacheKey = () => 'gemStone' + [N, up, inside];
  q.clone = () => wire(THREE.Material.prototype.clone.call(q)); // the game clones materials for ghosts and fades: the copy stays a stone
  return q; };
  return wire(m);
}

const MID = 0.46;           // height of the stone's middle inside the spin node
const cache = new Map();    // one geometry and one material per colour, shared by every gem in a level
export function gemStone(M, parent, kind = 'ruby') {
  if (!PALETTES[kind]) kind = 'ruby';
  if (!cache.has(kind)) cache.set(kind, [cutStone(CUTS[kind].skin()), stoneMat(PALETTES[kind], CUTS[kind].back(), CUTS[kind].up, CUTS[kind].inside)]);
  M.add(...cache.get(kind), parent, { name: 'gemMesh', receive: false });
}

const float = (j, t) => { j.rotation.y = t * 2.2; j.position.y = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2)); };
const stoneAt = (M, name, x, kind) => gemStone(M, M.joint(name + 'Stone', M.joint(name, null, [x, 0.08, 0]), [0, MID, 0]), kind);

export default {
  id: 'gem', label: 'Treasure Gem', family: 'Items', old: 'gem',
  blurb: 'A real cut stone: ruby brilliant, emerald step cut, sapphire double point, amethyst round and topaz drop.',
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
  notes: 'One mesh, one draw call, no texture. Joint "spin" is the game\'s spin node, at y 0.08 as now. build({ gem }) takes ruby, emerald, sapphire, amethyst or topaz. Geometry and material are shared per colour, so do not dispose them with a single gem. For InstanceSet leave merge off: the mesh carries an extra attribute, "cut".',
  variants: Object.keys(PALETTES).map((k) => ({ label: k[0].toUpperCase() + k.slice(1), opts: { gem: k } })),
};
