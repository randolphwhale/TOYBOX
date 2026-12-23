// Mana Crystal: a tall, leaning, hand-cut double point with one pale core seen through its flat facets.
// Three small meshes: the far walls in one flat colour (so the stone is never see-through to the grass),
// the core, and the near facets as tinted glass over both.
import * as K from '../kit.js';
const { THREE, V3, clamp } = K, DEG = Math.PI / 180;

// ---------- colour: two main colours, the facet tones are steps from the first
export const COLORS = { crystal: '#5b3cf0', light: '#e4ecff' };
const FULL = { tones: ['#4320c4', '#5b3cf0', '#7060ff', '#8fa0ff'], inside: '#5a3ce6', bevel: '#b9bcff', core: '#e4ecff' };
const SPENT = { tones: ['#2c2f5e', '#3c4278', '#4a528c', '#5b66a2'], inside: '#363b6c', bevel: '#7a84b8', core: '#23264a' };   // dull slate, and the core has gone dark
function looks({ crystal = COLORS.crystal, light = COLORS.light, spent = false } = {}) {
  const S = spent ? SPENT : FULL, A = {}, B = {}, C = {}, step = (design, key, main) => {
    const c = new THREE.Color(design); if (main === COLORS[key]) return c;
    c.getHSL(A); new THREE.Color(COLORS[key]).getHSL(B); new THREE.Color(main).getHSL(C); return c.setHSL((C.h + A.h - B.h + 1) % 1, clamp(C.s * A.s / B.s, 0, 1), clamp(C.l + A.l - B.l, 0.03, 0.97));
  };
  return { tones: S.tones.map((c) => step(c, 'crystal', crystal)), inside: step(S.inside, 'crystal', crystal), bevel: step(S.bevel, 'crystal', crystal), core: step(S.core, 'light', light) };
}

// ---------- the cut: the stone is what is left inside a set of cutting planes
// az: degrees round (0 = front), el: degrees up, at: a point the plane passes through, tone: which of the four colours, shine: 1 on the facet that catches the glint
const cut = (az, el, at, tone, shine = 0) => { const n = V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)); return { n, d: n.dot(V3(...at)), tone, shine }; };
const TOP = [0.09, 0.8, 0.02], FOOT = [-0.07, -0.62, 0.01];
const PLANES = [
  cut(30, 16, TOP, 1), cut(104, 18, TOP, 2), cut(176, 15, TOP, 1), cut(244, 18, TOP, 2), cut(316, 16, TOP, 3, 1),   // the long upper point
  cut(262, 3, [-0.25, 0, 0], 3),                                                                                 // one long slice off a shoulder
  cut(48, -34, FOOT, 0), cut(140, -32, FOOT, 0), cut(222, -35, FOOT, 0), cut(318, -31, FOOT, 1),                 // the short foot
];
const HI = [0.05, 0.44, 0], LO = [-0.01, -0.17, 0], CORE_CUT = [0, 1, 2, 3].flatMap((i) => [cut(23 + i * 90, 14, HI, 0), cut(23 + i * 90, -30, LO, 1)]);   // four-sided; its foot is a tone nearer the stone, so it never goes grey against the dark facets
const BEVELS = [[0, 4, 0.026], [0, 6, 0.02], [4, 9, 0.02]];   // the only edges that are planed off: two planes and a width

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
function solid(planes, colour) {
  const p = [], n = [], c = [], shine = [], idx = [], A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  facets(planes).forEach((P, i) => { const b = p.length / 3, f = planes[i], q = colour(f); for (const v of P) { p.push(v.x, v.y, v.z); n.push(f.n.x, f.n.y, f.n.z); c.push(q.r, q.g, q.b); shine.push(f.shine || 0); } for (let k = 1; k < P.length - 1; k++) idx.push(b, b + k, b + k + 1); });
  g.setAttribute('position', new A(p, 3)); g.setAttribute('normal', new A(n, 3)); g.setAttribute('color', new A(c, 3)); g.setAttribute('shine', new A(shine, 1)); g.setIndex(idx); return g;
}
function stonePlanes() {
  const F = facets(PLANES);
  return [...PLANES, ...BEVELS.map(([i, j, w]) => {
    const on = F[i].find((q) => F[j].some((r) => q.distanceTo(r) < 1e-4)), n = PLANES[i].n.clone().add(PLANES[j].n).normalize();
    return { n, d: n.dot(on) - w * Math.tan(Math.acos(clamp(n.dot(PLANES[i].n), -1, 1))) / 2, bevel: true };
  })];
}

// the near facets: the kit's plain toon material, plus one glint. A whole facet lights up for a moment as it turns past the sun
function glassMat(L, spent) {
  const m = K.mat('#ffffff', { finish: 'gloss', env: 0, rim: 0, spec: 0.001, vertexColors: true, opacity: 0.66, unique: true, glow: spent ? 0 : 0.18, emissive: `#${L.tones[2].getHexString()}` }), kit = m.onBeforeCompile;
  if (spent) return m;
  m.onBeforeCompile = (s, r) => {
    kit(s, r); s.vertexShader = 'attribute float shine; varying float vShine;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vShine = shine;');
    s.fragmentShader = 'varying float vShine;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0
      vec3 gN = inverseTransformDirection(normalize(normal), viewMatrix), gH = inverseTransformDirection(normalize(directionalLights[0].direction + normalize(vViewPosition)), viewMatrix);
      outgoingLight += vShine * vec3(0.26, 0.28, 0.4) * smoothstep(0.976, 0.988, dot(normalize(gN.xz), normalize(gH.xz)));
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'manaGlass'; return m;
}

// ---------- the flash when it is collected: one small flat diamond, the core's own shape, that always faces the camera
function flashGeo() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.4, 0, -0.2, 0, 0, 0, -0.32, 0, 0.2, 0, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
}
function flashMat(colour) {
  const m = new THREE.MeshBasicMaterial({ color: colour });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xyz += transformed * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * mvPosition;'); };
  m.customProgramCacheKey = () => 'manaFlash'; return m;
}

const cache = new Map();   // shared by every crystal of the same colours
function parts(o) {
  const key = [o.crystal, o.light, !!o.spent].join();
  if (!cache.has(key)) {
    const L = looks(o), geo = solid(stonePlanes(), (f) => (f.bevel ? L.bevel : L.tones[f.tone]));
    cache.set(key, {
      geo, core: solid(CORE_CUT, (f) => (f.tone ? L.core.clone().lerp(L.tones[2], 0.45) : L.core)), flash: flashGeo(),
      glass: glassMat(L, o.spent),
      inside: new THREE.MeshBasicMaterial({ color: L.inside, side: THREE.BackSide }), light: new THREE.MeshBasicMaterial({ vertexColors: true }), flashMat: flashMat(L.core),
    });
  }
  return cache.get(key);
}

const MID = 0.8, LOOP = 2.8, idle = (J, t) => { J.spin.rotation.y = t * 1.4; J.spin.position.y = MID + 0.05 * Math.sin(t * 2); };

export default {
  id: 'mana_crystal', label: 'Mana Crystal', family: 'Items', old: 'mana_crystal',
  blurb: 'A tall, leaning cut crystal in violet and periwinkle, with one pale core showing through its flat facets.',
  build(opts = {}) {
    const M = new K.Model('mana_crystal'), P = parts(opts), quiet = { shadow: false, receive: false };
    M.joint('spin', null, [0, MID, 0]); M.joint('stone', 'spin'); M.joint('halo', 'spin'); M.joint('flash', 'spin', [0, 0.05, 0]);
    M.add(P.geo, P.inside, 'stone', { name: 'inside', receive: false }); M.add(P.core, P.light, 'stone', { name: 'core', ...quiet }); M.add(P.geo, P.glass, 'stone', { name: 'crystal', ...quiet });
    if (!opts.spent) { const f = M.add(P.flash, P.flashMat, 'flash', { name: 'flashShape', ...quiet }); f.visible = false; f.raycast = () => {}; M.root.userData.mana = { flash: f }; }
    return M.bake();
  },
  anims: ['idle', 'collect'],
  animate(group, t, { anim } = {}) {
    const J = group.userData.model.rest(), fx = group.userData.mana, u = t % LOOP, s = K.sstep, on = anim === 'collect'; idle(J, on ? u : t);
    if (fx) fx.flash.visible = on && u > 0.9 && u < 1.16;
    if (!on) return;
    // dip, leap with a faster turn, shrink into the flash; then it grows back
    const dip = s(0.4, 0.54, u) * (1 - s(0.54, 0.66, u)), up = s(0.54, 0.9, u), k = Math.max(0.001, u > 2 ? s(2.2, 2.42, u) * (1 + 0.14 * Math.sin(Math.PI * s(2.3, 2.6, u))) : 1 - s(0.8, 0.98, u));
    const long = dip * 0.16 - (u < 2 ? up * 0.14 : 0); J.stone.scale.set(k * (1 + long), k * (1 - long), k * (1 + long));
    if (u < 2) { J.spin.position.y += up * 0.5 - dip * 0.12; J.spin.rotation.y += 7 * up * up; }
    J.flash.scale.setScalar(Math.max(0.001, s(0.88, 0.97, u) - s(1.0, 1.16, u)));
  },
  hitbox: [{ type: 'cylinder', size: [0.45, 1.55], sensor: true, note: 'collect' }],
  views: [{ label: 'In the field' }],
  notes: 'Joint "spin" is the game\'s spin node (it turns and bobs) and carries everything; "stone" and "flash" are only moved by "collect", and the flash is not drawn at any other time. "halo" is an empty node, kept for its name. Colours: build({ crystal, light }), the other shades follow. build({ spent: true }) is the unlit one while it waits to come back. Geometry and materials are shared: do not dispose them with a single crystal.',
  variants: [{ label: 'Full of mana', opts: {} }, { label: 'Spent, waiting to come back', opts: { spent: true } }],
};
