// Mana Crystal: a tall, leaning, hand-cut double point with a lit crystal heart, inside a tilted halo.
// The stone is one opaque mesh, so nothing has to be sorted. Its surface shader bends the view ray into the cut, finds the far facet
// and the heart it meets there, and paints them: every facet shows its own displaced view of the inside, as real crystal does.
import * as K from '../kit.js';
const { THREE, V3, mix, clamp } = K, DEG = Math.PI / 180;

// ---------- colour: two main colours, everything else is worked out from them (hue, saturation and lightness steps)
export const COLORS = { crystal: '#5040f4', light: '#d6f6ff' };
const SHADES = { crystal: { body: '#5040f4', deep: '#4010c0', tip: '#7a7eff', violet: '#a030ff', cyan: '#40b8ff', rim: '#2a1490', heart: '#a88cff', ringLit: '#b6bcff', ringDark: '#7a5fe6' }, light: { core: '#d6f6ff', edge: '#dcf2ff' } };
function looks({ crystal = COLORS.crystal, light = COLORS.light, spent = false } = {}) {
  const out = {}, A = {}, B = {}, C = {};
  for (const [key, main] of [['crystal', crystal], ['light', light]]) for (const [k, design] of Object.entries(SHADES[key])) {
    const c = new THREE.Color(design);
    if (main !== COLORS[key]) { c.getHSL(A); new THREE.Color(COLORS[key]).getHSL(B); new THREE.Color(main).getHSL(C); c.setHSL((C.h + A.h - B.h + 1) % 1, clamp(C.s * A.s / B.s, 0, 1), clamp(C.l + A.l - B.l, 0.03, 0.97)); }
    if (spent) { c.getHSL(A); c.setHSL(mix(A.h, 0.66, 0.5), A.s * 0.42, mix(A.l, 0.3, 0.55)); }
    out[k] = c;
  }
  return out;
}

// ---------- the cut: the stone is what is left inside a set of cutting planes
// az: degrees round (0 = front), el: degrees up, at: distance from the middle or a point the plane passes through,
// tone: how light the facet is, hue: 0 violet to 1 cyan, for what is seen through it
const FAT = 1.05;
const cut = (az, el, at, tone, hue) => {
  const n = V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)), d = typeof at === 'number' ? at : n.dot(V3(...at));
  n.x /= FAT; n.z /= FAT; const l = n.length(); return { n: n.divideScalar(l), d: d / l, tone, hue };
};
const TOP = [0.07, 0.74, 0.02], FOOT = [-0.05, -0.6, 0.01], HEART = V3(0, 0.03, 0), HALF = 0.67, HEART_SIZE = 0.36;
const PLANES = [
  cut(20, 19, TOP, 1.5, 0.85), cut(98, 23, TOP, 0.42, 0.2), cut(170, 17, TOP, 1.15, 0.9), cut(232, 21, TOP, 0.5, 0.3), cut(300, 19, TOP, 0.95, 0.55), // the spear
  cut(262, 5, 0.225, 1.7, 1),                                                                                                                       // one long slice off a shoulder
  cut(40, -31, FOOT, 0.95, 0.25), cut(128, -29, FOOT, 0.45, 0.05), cut(205, -33, FOOT, 1.15, 0.4), cut(310, -27, FOOT, 0.6, 0.15),                  // the foot
];
const EDGE = 0.014;   // width of the bright bevel on every edge

// the polygon each plane leaves on the solid
const facets = (planes) => planes.map((f, i) => {
  const u = V3(0, 1, 0).cross(f.n).normalize(), w = f.n.clone().cross(u), o = f.n.clone().multiplyScalar(f.d);
  let P = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => o.clone().addScaledVector(u, a).addScaledVector(w, b));
  planes.forEach((g, j) => {
    if (j === i) return; const out = [];
    P.forEach((a, k) => { const b = P[(k + 1) % P.length], x = g.d - g.n.dot(a), y = g.d - g.n.dot(b); if (x >= 0) out.push(a); if (x * y < 0) out.push(a.clone().lerp(b, x / (x - y))); }); P = out;
  });
  P = P.filter((a, k) => a.distanceTo(P[(k + 1) % P.length]) > 1e-5); return P.length > 2 ? P : [];
});
// Every edge is planed off by one more cut, so the bevels are true facets and the solid stays closed. Vertex colour: tone, is it a bevel
function stoneGeo() {
  const F = facets(PLANES), all = [...PLANES], p = [], n = [], c = [], idx = [];
  F.forEach((a, i) => F.forEach((b, j) => {
    if (j <= i) return; const same = a.filter((q) => b.some((r) => q.distanceTo(r) < 1e-4)); if (same.length < 2) return;
    const m = PLANES[i].n.clone().add(PLANES[j].n).normalize(), half = Math.acos(clamp(m.dot(PLANES[i].n), -1, 1)); all.push({ n: m, d: m.dot(same[0]) - EDGE * Math.tan(half) / 2, tone: 1, edge: 1 });
  }));
  facets(all).forEach((P, i) => { const b = p.length / 3, f = all[i]; for (const q of P) { p.push(q.x, q.y, q.z); n.push(f.n.x, f.n.y, f.n.z); c.push(f.tone, f.edge || 0, 0); } for (let k = 1; k < P.length - 1; k++) idx.push(b, b + k, b + k + 1); });
  const A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); g.setAttribute('position', new A(p, 3)); g.setAttribute('normal', new A(n, 3)); g.setAttribute('color', new A(c, 3)); g.setIndex(idx); return g;
}

// ---------- the crystal's surface
const VERT = `#include <project_vertex>
  mat4 cM = modelMatrix;
  #ifdef USE_INSTANCING
    cM = cM * instanceMatrix;
  #endif
  mat4 cW = inverse(viewMatrix * cM);            // camera space to crystal space
  cP = position; cN = normal; cV = position - cW[3].xyz;
  cL = mat3(cW) * vec3(-0.42, 0.62, 0.66); cA = mat3(cW) * vec3(0.72, 0.66, -0.1);`;
const FRAG = `
  vec3 N1 = normalize(cN), I1 = normalize(cV), ray = refract(I1, N1, 0.66), mid = vec3(${HEART.toArray().map((x) => x.toFixed(3)).join()});
  // follow the ray inside: t1 = the far facet it hits, a to b = where it is inside the heart (a smaller copy of the stone)
  float t1 = 1e3, t2 = 1e3, a = -1e3, b = 1e3; vec2 back = vec2(1.0), face = vec2(1.0);
  for (int i = 0; i < ${PLANES.length}; i++) {
    vec4 p = uP[i]; float dn = dot(p.xyz, ray), q = ${HEART_SIZE} * (p.w - dot(p.xyz, mid)) - dot(p.xyz, cP - mid);
    if (dn > 1e-3) { float t = max(0.0, p.w - dot(p.xyz, cP)) / dn; if (t < t1) { t2 = t1; t1 = t; back = uT[i]; } else t2 = min(t2, t); b = min(b, q / dn); }
    else if (dn < -1e-3) { float t = q / dn; if (t > a) { a = t; face = uT[i]; } } else if (q < 0.0) b = -1e3;
  }
  a = max(a, 0.0); float px = length(fwidth(cP)), near = min(1.0, 1e-4 / (px * px));   // fine lines fade out before they shimmer
  float h = clamp((cP.y - mid.y) / ${HALF} * 0.5 + 0.5, 0.0, 1.0), far = clamp((cP.y + ray.y * t1 - mid.y) / ${HALF} * 0.5 + 0.5, 0.0, 1.0);
  vec3 skin = mix(mix(c_deep, c_body, smoothstep(0.0, 0.5, h)), c_tip, smoothstep(0.45, 1.0, h)) * cTone(vColor.r);
  vec3 inside = mix(c_violet, c_cyan, clamp(back.y * 0.75 + far * 0.5 - 0.15, 0.0, 1.0) * smoothstep(0.1, 0.6, h)) * cTone(0.45 + 0.42 * back.x);
  vec3 col = mix(skin, inside, 0.4) + c_edge * 0.16 * near * (1.0 - smoothstep(0.004, 0.02, t2 - t1));   // far edges seen through the body
  // the heart, and the light it throws around itself
  float inside1 = step(a, b), hy = clamp((cP.y + ray.y * a - mid.y) / ${(HALF * HEART_SIZE).toFixed(4)} * 0.5 + 0.5, 0.0, 1.0), inHeart = inside1 * uLit; vec3 lit = mix(c_heart, c_core, smoothstep(0.15, 0.85, hy));
  col += lit * 0.42 * uLit * exp(-max(a - b, 0.0) * 9.0);
  col = mix(col, mix(mix(c_tip, lit, 0.45), lit * 1.12, smoothstep(0.4, 1.2, face.x)), inHeart * 0.9);
  col = mix(col, c_rim, 0.55 * inside1 * (1.0 - uLit) * (1.2 - 0.6 * face.x));   // spent: the heart is still there, dark
  float side = min(1.0, abs(dot(I1, N1))); col = mix(col, c_rim, 0.4 * pow(1.0 - side, 3.0));
  col = mix(col, mix(c_tip * 1.1, c_edge, smoothstep(0.35, 0.62, 0.5 + 0.5 * N1.y)), vColor.g * 0.85 * mix(0.35, 1.0, near));
  // the glint: a slanted bar of window light that slides over the facets as the stone turns, broken at every edge
  vec3 G = normalize(reflect(I1, N1) + (cP - mid) * 0.55); float sw = dot(G, normalize(cA));
  col += mix(c_tip, c_edge, 0.5) * 0.5 * mix(0.35, 1.0, uLit) * (1.0 - vColor.g) * (1.0 - 0.75 * inHeart) * smoothstep(0.45, 0.75, dot(G, normalize(cL))) * (smoothstep(0.075, 0.06, abs(sw)) + 0.6 * smoothstep(0.022, 0.012, abs(sw - 0.125)));
  col = mix(col, c_tip * 1.1, smoothstep(0.14, 0.03, side));   // a facet seen edge-on is one line of light, not a row of dark dots
  diffuseColor.rgb = col * mix(0.5, 0.2, inHeart); vec3 cGlow = col * mix(mix(0.3, 0.46, uLit), 0.8, inHeart);`;
function crystalMat(look, spent) {
  const names = ['body', 'deep', 'tip', 'violet', 'cyan', 'rim', 'heart', 'core', 'edge'], u = { uP: { value: PLANES.map((f) => new THREE.Vector4(f.n.x, f.n.y, f.n.z, f.d)) }, uT: { value: PLANES.map((f) => new THREE.Vector2(f.tone, f.hue)) }, uLit: { value: spent ? 0 : 1 } };
  for (const k of names) u['c_' + k] = { value: look[k] };
  const m = K.mat('#ffffff', { finish: 'gloss', env: 0, spec: 0.18, sharp: 60, rim: 0, vertexColors: true, unique: true }), kit = m.onBeforeCompile, vary = 'varying vec3 cP; varying vec3 cV; varying vec3 cN; varying vec3 cL; varying vec3 cA;\n';
  m.onBeforeCompile = (s, r) => {
    kit(s, r); Object.assign(s.uniforms, u);
    s.vertexShader = vary + s.vertexShader.replace('#include <project_vertex>', VERT);
    s.fragmentShader = `${vary}uniform vec4 uP[${PLANES.length}]; uniform vec2 uT[${PLANES.length}]; uniform float uLit; ${names.map((k) => `uniform vec3 c_${k};`).join(' ')}
      vec3 cTone(float t) { return t > 1.0 ? vec3(t) : vec3(t * t, t * t, mix(1.0, t, 0.62)); } // darker facets turn bluer, never grey\n` + s.fragmentShader.replace('#include <color_fragment>', FRAG).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cGlow;');
  };
  m.customProgramCacheKey = () => 'manaCrystal'; return m;
}

// ---------- the halo: a thin ring with a four-sided section, broad and pale on one side, fine and violet on the other
const R = 0.5;
function haloGeo(look) {
  const pts = Array.from({ length: 24 }, (_, i) => V3(Math.sin(i / 24 * K.TAU) * R, 0, Math.cos(i / 24 * K.TAU) * R)), w = (v) => 0.028 + 0.014 * Math.cos(v * K.TAU), a = look.ringDark, b = look.ringLit;
  return K.tint(K.crease(K.tube(pts, w, (v) => w(v) * 0.55, { closed: true, seg: 4, rings: 36 }), 25), (x, y, z) => { const k = K.sstep(-R, R, z); return [mix(a.r, b.r, k), mix(a.g, b.g, k), mix(a.b, b.b, k)]; });
}
// a small soft light behind the stone that always faces the camera
let glowGeo = null;
function glowMesh(look) {
  if (!glowGeo) { glowGeo = new THREE.CircleGeometry(1, 16).scale(0.58, 0.8, 1); glowGeo.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 1.3); glowGeo.boundingBox = new THREE.Box3(V3(-0.2, -0.4, -0.2), V3(0.2, 0.4, 0.2)); } // the light does not count toward the size
  const map = K.paint(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32), c = `#${look.tip.clone().lerp(look.core, 0.2).getHexString()}`; for (const [t, a] of [[0, 1], [0.45, 0.8], [0.7, 0.3], [0.88, 0.06], [1, 0]]) r.addColorStop(t, K.hex(c, a)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.34, depthWrite: false });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xyz += (transformed - vec3(0.0, 0.0, 0.45)) * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * mvPosition;'); };
  m.customProgramCacheKey = () => 'manaGlow'; return m;
}

const cache = new Map(); let stone = null;   // shared by every crystal of the same colours
function parts(o) {
  const key = [o.crystal, o.light, !!o.spent].join();
  if (!cache.has(key)) { const L = looks(o); cache.set(key, { mat: crystalMat(L, o.spent), halo: haloGeo(L), haloMat: K.mat('#ffffff', { finish: 'gloss', glow: o.spent ? 0 : 0.4, emissive: o.spent ? '#000000' : `#${L.body.getHexString()}` }), glow: o.spent ? null : glowMesh(L) }); }
  return cache.get(key);
}

const MID = 0.76, idle = (J, t) => { J.spin.rotation.y = t * 1.4; J.spin.position.y = MID + 0.05 * Math.sin(t * 2); J.glow.scale.setScalar(1 + 0.05 * Math.sin(t * 2)); };
const LOOP = 2.8;

export default {
  id: 'mana_crystal', label: 'Mana Crystal', family: 'Items', old: 'mana_crystal',
  blurb: 'A tall, leaning cut crystal, periwinkle at the top and violet at the foot, with a glowing heart you can see through every facet and a tilted halo.',
  build(opts = {}) {
    const M = new K.Model('mana_crystal'), P = parts(opts); M.joint('spin', null, [0, MID, 0]); M.joint('stone', 'spin'); M.joint('halo', 'spin', [0.02, -0.06, 0.01], [0.26, 0, 0.3]); M.joint('glow', 'spin');
    M.add(stone ??= stoneGeo(), P.mat, 'stone', { name: 'crystal', receive: false }); M.add(P.halo, P.haloMat, 'halo', { name: 'haloRing', shadow: false, receive: false });
    if (P.glow) { const g = M.add(glowGeo, P.glow, 'glow', { name: 'glowLight', shadow: false, receive: false, order: -1 }); g.raycast = () => {}; }
    return M.bake();
  },
  anims: ['idle', 'collect'],
  animate(group, t, { anim } = {}) {
    const J = group.userData.model.rest(); if (anim !== 'collect') return idle(J, t);
    // dip, leap and spin up, then the stone is drawn into its own light while the halo opens out
    const u = t % LOOP, s = K.sstep; idle(J, u);
    const dip = s(0.4, 0.54, u) * (1 - s(0.54, 0.66, u)), up = s(0.54, 0.9, u), gone = s(0.84, 1.02, u), back = s(2.2, 2.42, u), pop = u > 2.2 ? back * (1 + 0.18 * Math.sin(K.TAU / 2 * s(2.3, 2.6, u))) : 1 - gone;
    if (u < 2) { J.spin.position.y += up * 0.5 - dip * 0.12; J.spin.rotation.y += 9 * up * up; }
    const k = Math.max(0.001, pop); J.stone.scale.set(k * (1 + dip * 0.16 - up * (u < 2 ? 0.16 : 0)), k * (1 - dip * 0.16 + up * (u < 2 ? 0.16 : 0)), k * (1 + dip * 0.16 - up * (u < 2 ? 0.16 : 0)));
    const open = s(0.66, 1.12, u), shut = s(0.98, 1.2, u), ring = u > 2 ? Math.max(0.001, back) : Math.max(0.001, 1 + 0.75 * open - 1.75 * shut * open); J.halo.scale.set(ring, ring, ring); if (u < 2) { J.halo.rotation.x *= 1 - open; J.halo.rotation.z *= 1 - open; }
    J.glow.scale.setScalar(Math.max(0.001, u > 2 ? back : (1 + 0.3 * s(0.6, 0.9, u)) * (1 - s(0.92, 1.15, u))));
  },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.5], sensor: true, note: 'collect' }],
  views: [{ label: 'In the field' }],
  notes: 'Joint "spin" is the game\'s spin node (it turns and bobs) and carries everything; "halo", "stone" and "glow" are only moved by "collect". Colours: build({ crystal, light }), all other shades follow. build({ spent: true }) is the unlit one while it waits to come back. The stone is opaque, so it needs no sorting, and its shader also works instanced. Geometry and materials are shared: do not dispose them with a single crystal.',
  variants: [{ label: 'Full of mana', opts: {} }, { label: 'Spent, waiting to come back', opts: { spent: true } }],
};
