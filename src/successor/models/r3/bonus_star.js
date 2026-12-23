// The Bonus Star: a broad five-pointed star cut from sky-blue crystal, with a near-white star raised on each face, over a pale ring of light.
// The body is a double pyramid: ten large facets a side, and every arm runs out to a sharp point in all directions. No frame, no gold: that is the Goal Star.
// You see into it: each pixel bends its line of sight into the stone and takes the light of the back facet it lands on.
// Two meshes, no texture, two draw calls. Shapes and materials are built once and shared by all copies.
import * as K from '../kit.js';
import { shine } from './_pickups_shine.js';
const { THREE, TAU, V3 } = K;

export const MID = 0.88;
const C = { crystal: '#56d0fd', pale: '#dcf8ff' }; // the two main colours; the rest are shades of them
const S = { deep: '#34a4f2', light: '#92e8ff', paleShade: '#86d4fc', white: '#ffffff', low: '#54b4f0', glint: '#8ceeff', ring: '#c4f4ff' };
// the cut: reach of the points and notches, half thickness of the girdle at the notches (none at the points), half depth of the middle; then the raised star
const CUT = { tip: 0.69, notch: 0.37, girdle: 0.05, deep: 0.25 }, RAISED = { size: 0.55, top: 0.485, step: [0.022, 0.05], peak: 0.272 };

// ---------- shapes
// Flat faces with narrow polished edges: each face keeps its own direction up to a thin strip, where it turns to meet its neighbour.
// { pts, c: brightness (a number, or a function of the place), e: the same for the edge, w: edge width (0 = none), pale: 1 for the raised star }
function facets(polys) {
  const V = (a) => V3(...a), key = (a, b) => [a, b].map((q) => q.map((x) => Math.round(x * 2000) + 0).join()).sort().join('|'), edges = new Map(), P = [], N = [], Q = [], U = [], I = [];
  for (const f of polys) {
    f.v = f.pts.map(V); f.n = V3(); f.k = f.pts.map((a, i) => key(a, f.pts[(i + 1) % f.pts.length]));
    f.v.forEach((a, i) => f.n.add(V3().crossVectors(a, f.v[(i + 1) % f.v.length]))); f.n.normalize();
    for (const k of f.k) (edges.get(k) || edges.set(k, []).get(k)).push(f);
  }
  const put = (p, n, c, f, edge) => { if (typeof c === 'function') c = c(p); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); Q.push(c, c, c); U.push(f.pale || 0, edge); return P.length / 3 - 1; };
  for (const f of polys) {
    const n = f.v.length, { c = 1, e = 1.2, w = 0.011 } = f, out = f.v.map((a, i) => V3().subVectors(f.v[(i + 1) % n], a).cross(f.n).normalize());
    const inn = f.v.map((a, i) => { const p = out[(i + n - 1) % n], q = out[i]; return put(a.clone().addScaledVector(p.clone().add(q), -w / Math.max(0.25, 1 + p.dot(q))), f.n, c, f, 0); });
    for (let i = 1; i < n - 1; i++) I.push(inn[0], inn[i], inn[i + 1]);
    if (w) f.v.forEach((a, i) => { const j = (i + 1) % n, m = V3(); for (const g of edges.get(f.k[i])) m.add(g.n); m.normalize(); const p = put(a, m, e, f, 1), q = put(f.v[j], m, e, f, 1); I.push(p, q, inn[j], p, inn[j], inn[i]); });
  }
  const g = geometry(P, N, Q, I); g.setAttribute('cut', new THREE.Float32BufferAttribute(U, 2)); return g;
}
const geometry = (P, N, Q, I) => { const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(Q, 3)); g.setIndex(I); return g; };
// ten corners from the top round to the left: points at R, notches at r, each with its own height
const star = (R, r, zR = 0, zr = zR) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, q = i % 2 ? r : R; return [-Math.sin(a) * q, Math.cos(a) * q, i % 2 ? zr : zR]; });
const band = (A, B, o) => A.map((a, i) => { const j = (i + 1) % 10; return { pts: [a, A[j], B[j], B[i]], ...o(i) }; });

function crystalStar() {
  const { tip, notch, girdle, deep } = CUT, { size: h, top: t, step, peak } = RAISED, zR = deep * (1 - h), zr = K.mix(girdle, deep, 1 - h);
  const O = star(tip, notch, 0, girdle), H = star(tip * h, notch * h, zR, zr), T = star(tip * t, notch * t, zR + step[0], zr + step[1]);
  const seat = (p) => K.mix(0.62, 1, K.sstep(0, 0.11, Math.hypot(p.x, p.y) - notch * h)); // a soft shade where the raised star stands
  const front = [
    ...band(O, H, () => ({ c: seat })),                                                   // the body: two long facets to every arm, in one plane with its middle
    ...band(H, T, () => ({ pale: 0.5, w: 0, c: 0.96 })),                                    // the step up to the raised star
    ...T.map((a, i) => ({ pts: [a, T[(i + 1) % 10], [0, 0, peak]], pale: 1, e: 1.12, w: 0.009 })), // the raised star, folded to a low peak
  ];
  const back = front.map((f) => ({ ...f, pts: f.pts.map(([x, y, z]) => [-x, y, -z]) }));
  const side = O.map((a, i) => { const b = O[(i + 1) % 10], m = ([x, y, z]) => [x, y, -z]; return { pts: i % 2 ? [m(a), b, a] : [a, m(b), b], w: 0, c: 1.05 }; }); // slivers that close the girdle, widest in the notches
  return facets([...front, ...back, ...side]);
}
// the pale ring of light under it: soft on both edges, lying flat
function lightRing({ R = 0.72, seg = 28 } = {}) {
  const P = [], N = [], Q = [], I = [], L = [[R - 0.1, 0], [R, 1], [R + 0.045, 0]];
  for (let i = 0; i <= seg; i++) for (const [q, a] of L) { const t = i / seg * TAU; P.push(Math.sin(t) * q, 0, Math.cos(t) * q); N.push(0, 1, 0); Q.push(1, 1, 1, a); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 2; j++) { const o = i * 3 + j; I.push(o, o + 1, o + 4, o, o + 4, o + 3); }
  const g = geometry(P, N, Q, I); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 4)); return g;
}

// ---------- the crystal
// shine() gives the reflection on the surface. This puts the look into the stone under it.
function crystal() {
  const m = shine('#ffffff', { env: 'glass', vertexColors: true, low: S.low, high: S.glint, shade: 0.35, glint: 0.32, fill: 0.86, spec: 0.4, sharp: 60, rim: 0.2 }).clone(), surface = m.onBeforeCompile;
  // the back of the stone is one plane, folded ten times round: n . p = d
  const { tip, notch, girdle, deep } = CUT, a = TAU / 10, n = V3(0, tip, -deep).cross(V3(Math.sin(a) * notch, Math.cos(a) * notch, girdle - deep)); n.z < 0 && n.negate(); n.normalize();
  const u = { bN: { value: n }, bD: { value: n.z * deep } }; for (const [k, c] of Object.entries({ bDeep: S.deep, bBody: C.crystal, bHot: S.light, bShade: S.paleShade, bPale: C.pale, bWhite: S.white })) u[k] = { value: new THREE.Color(c) };
  m.onBeforeCompile = (s) => {
    surface(s); Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec2 cut; varying vec2 cC; varying vec3 cP; varying vec3 cN; varying vec3 cE; varying vec3 cK;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 cM = modelViewMatrix;
      #ifdef USE_INSTANCING
        cM = cM * instanceMatrix;
      #endif
      cC = cut; cP = position; cN = normal; cE = (cM * vec4(position, 1.0)).xyz * mat3(cM); cK = normalize(vec3(-0.5, 0.72, 0.5)) * mat3(cM);`);
    s.fragmentShader = `varying vec2 cC; varying vec3 cP; varying vec3 cN; varying vec3 cE; varying vec3 cK; uniform vec3 bN; uniform float bD; uniform vec3 bDeep; uniform vec3 bBody; uniform vec3 bHot; uniform vec3 bShade; uniform vec3 bPale; uniform vec3 bWhite;
      // the facet over the place p on the side z = s: its direction
      vec3 cFacet(vec2 p, float s) { float a = atan(p.x, p.y), k = floor(a / 1.2566371 + 0.5) * 1.2566371, l = a - k; vec2 q = vec2(l < 0.0 ? -bN.x : bN.x, bN.y); return vec3(q.x * cos(k) + q.y * sin(k), q.y * cos(k) - q.x * sin(k), bN.z * s); }
    ` + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 cT = refract(normalize(cE), normalize(cN), 0.66), cL = normalize(cK); float cS = cT.z < 0.0 ? -1.0 : 1.0;
      vec3 cF = cFacet(cP.xy, cS);
      for (int i = 0; i < 4; i++) { float t = clamp((bD - dot(cF, cP)) / max(dot(cF, cT), 0.12), 0.0, 0.7); cF = cFacet(cP.xy + cT.xy * t, cS); }
      float cO = 0.5 + 0.5 * dot(normalize(cN), cL), cV = mix(cO, 0.5 + 0.5 * dot(reflect(cT, cF), cL), smoothstep(0.1, 0.6, abs(normalize(cE).z))), cW = mix(cO, cV, 0.24); // edge-on the many small views of the inside would only be noise
      cV += 0.22 * smoothstep(0.42, 0.69, length(cP.xy)); // light runs out into the points
      vec3 cBlue = mix(mix(bDeep, bBody, smoothstep(0.1, 0.5, cV)), bHot, smoothstep(0.6, 1.0, cV)), cWhite = mix(mix(bShade, bPale, smoothstep(0.25, 0.6, cW)), bWhite, smoothstep(0.65, 0.95, cW));
      diffuseColor.rgb *= mix(cBlue, cWhite, cC.x);`);
  };
  m.customProgramCacheKey = () => 'bonusStarCrystal'; return ghostly(m);
}
// The game makes the ghost of a collected star from material.clone() at 38% opacity. A plain clone would lose the shader and turn into flat
// plastic, so clone() keeps it here; and once see-through, the cut edges and the rim stay brighter than the faces, as on clear glass.
function ghostly(m) {
  const look = m.onBeforeCompile, name = m.customProgramCacheKey(); m.userData = {};
  m.onBeforeCompile = (s) => {
    look(s);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if (opacity < 1.0) {
      float gE = max(smoothstep(0.35, 0.9, cC.y), 0.7 * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.0));
      outgoingLight = mix(outgoingLight, vec3(0.86, 0.97, 1.0), gE * 0.75); diffuseColor.a = mix(diffuseColor.a, 0.9, gE * 0.8);
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => name + 'Ghost';
  m.clone = () => { const c = new THREE.MeshToonMaterial().copy(m); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }; return m;
}
const light = () => new THREE.MeshBasicMaterial({ color: S.ring, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });

let shared = null;
const parts = () => (shared ??= { star: [crystalStar(), crystal()], ring: [lightRing(), light()] });
function build({ ghost = false } = {}) {
  const M = new K.Model('bonus_star'); M.joint('spin', null, [0, MID, 0]);
  for (const [name, [geo, m]] of Object.entries(parts())) M.add(geo, m, name === 'ring' ? null : 'spin', { name, receive: false, ...(name === 'ring' ? { p: [0, 0.05, 0] } : { s: 1.1 }) }).material = m;
  if (ghost) M.root.traverse((o) => { if (!o.isMesh) return; const c = o.material = o.material.clone(), t = new THREE.Color(0x8fd8ff); c.transparent = true; c.opacity = 0.38; c.depthWrite = false; c.color.lerp(t, 0.65); c.emissive?.lerp(t, 0.3); o.castShadow = false; }); // exactly what ghostify() in game/GameRunner.js does
  return M.root;
}
// the game's own motion: 2.2 rad/s and a slow bob
function animate(g, t) { const J = g.userData.model.rest(); J.spin.position.y = MID + Math.sin(t * 2) * 0.1; J.spin.rotation.y = t * 2.2; }

export default {
  id: 'bonus_star', label: 'Bonus Star', family: 'Items', old: 'bonus_star',
  blurb: 'A broad star cut from sky-blue crystal, a near-white star raised on each face, over a pale ring of light. One you already have comes back clear.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.75, 1.9], sensor: true, note: 'touch to collect, the same as now' }],
  variants: [{ label: 'To find', opts: {} }, { label: 'Already collected', opts: { ghost: true } }],
  notes: 'Joint "spin" is what the game turns and bobs. The game\'s own ghostify() works on it as it is: the materials keep their glass look when cloned. Shapes and materials are shared by all copies, so do not dispose them with a single star.',
};
