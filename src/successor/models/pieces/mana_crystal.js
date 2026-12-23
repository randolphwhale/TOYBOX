// Mana Crystal: three crystal shoots growing out of a mossy boulder, the way a plant grows: they lean apart, bend back toward the
// light and twist a little on the way up. Each shoot is a six-sided bar with thin bright bevels and an off-centre, blunted tip.
// The light inside is painted by a small shader patch: how near the (bent) line of sight passes to the shoot's own spine, with slow
// pulses that climb that spine. The shoots are opaque, so there is nothing to sort and they cast proper shadows.
import * as K from '../kit.js';
const { THREE, V3, TAU } = K;
const C = (h) => new THREE.Color(h);

const LOOK = {
  live: { root: '#2a0a8c', low: '#5a22e0', mid: '#4a4dff', tip: '#26dcea', edge: '#c4f8ff', edgeLow: '#9a7cff', core: '#e9fff6', halo: '#35dcff', lit: 1 },
  spent: { root: '#35285e', low: '#544886', mid: '#6c6ea2', tip: '#98a4bd', edge: '#bcc6d8', edgeLow: '#7d7aa2', core: '#a89cff', halo: '#7a5cf0', lit: 0.3 },
};

// ---------- one shoot. pts: spine; r: radius at the shoulder; turn: twist over the length; tilt: how slanted the tip is, dir: which way
const HEX = [1.0, 0.92, 1.06, 0.95, 1.04, 0.9];             // no two corners alike
const ROWS = [[0, 0.60], [0.17, 0.69], [0.33, 0.83], [0.5, 0.95], [0.665, 1.0], [0.70, 0.94], [0.845, 0.61], [0.95, 0.29], [0.985, 0.155]];
const TONE = [0.10, -0.16, 0.05, -0.24, 0.14, -0.06];       // flat facets catch different amounts of light
function shootGeo({ pts, r, turn = 0.5, tilt = 0.45, dir = 0, phase = 0, bevel = 0.012, glint = [] }, L) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p)), false, 'centripetal'), len = curve.getLength();
  const cols = [], Q = { p: [], c: [], s: [], t: [], i: [] };
  const root = C(L.root), low = C(L.low), mid = C(L.mid), tip = C(L.tip), edge = C(L.edge), edgeLow = C(L.edgeLow);
  const grad = (v) => (v < 0.3 ? root.clone().lerp(low, K.sstep(0.04, 0.3, v)) : v < 0.62 ? low.clone().lerp(mid, K.sstep(0.3, 0.62, v)) : mid.clone().lerp(tip, K.sstep(0.62, 0.96, v)));
  const rows = ROWS.map(([v, k]) => {
    const T = curve.getTangentAt(v), S = curve.getPointAt(v), X = T.clone().cross(V3(0, 0, 1)).normalize(), Z = X.clone().cross(T).normalize(), R = r * k;
    const H = HEX.map((h, i) => { const a = i / 6 * TAU + phase + turn * v; return [Math.cos(a) * R * h, Math.sin(a) * R * h]; });
    const lean = tilt * K.sstep(0.3, 0.67, v), at = ([x, z]) => S.clone().addScaledVector(X, x).addScaledVector(Z, z).addScaledVector(T, lean * (Math.cos(dir) * x + Math.sin(dir) * z));
    const ring = []; // facet k runs from ring[2k] to ring[2k+1]; bevel k from ring[2k+1] to ring[2k+2]
    for (let i = 0; i < 6; i++) { const a = H[i], b = H[(i + 1) % 6], w = Math.min(0.3, bevel / Math.hypot(a[0] - b[0], a[1] - b[1])); ring.push(at([K.mix(a[0], b[0], w), K.mix(a[1], b[1], w)]), at([K.mix(b[0], a[0], w), K.mix(b[1], a[1], w)])); }
    return { v, S, T, R, ring };
  });
  const put = (row, p, c, u, g) => { Q.p.push(p.x, p.y, p.z); Q.c.push(c.r, c.g, c.b); Q.s.push(row.S.x, row.S.y, row.S.z); Q.t.push(row.T.x * len, row.T.y * len, row.T.z * len); Q.i.push(row.v, r, u, g); };
  const tone = (c, t) => (t > 0 ? c.lerp(edge, t) : c.lerp(root, -t));
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < 12; k++) {
    const A = rows[j], B = rows[j + 1], f = k >> 1, isBevel = k & 1 || j === 4, onTip = j > 4;
    const col = (v) => (isBevel || j === rows.length - 2 ? edgeLow.clone().lerp(edge, K.sstep(0.35, 0.85, v)).lerp(root, 0.75 * (1 - K.sstep(0.0, 0.3, v))) : tone(grad(v), TONE[(f + (onTip ? 2 : 0)) % 6] * (onTip ? 1.5 : 1)));
    const a = A.ring[k], b = A.ring[(k + 1) % 12], c = B.ring[(k + 1) % 12], d = B.ring[k], ca = col(A.v), cb = col(B.v), g = isBevel ? -1 : !onTip && glint.includes(f) ? 1 : 0;
    put(A, a, ca, 0, g); put(B, c, cb, 1, g); put(A, b, ca, 1, g); put(A, a, ca, 0, g); put(B, d, cb, 0, g); put(B, c, cb, 1, g);
  }
  const E = rows[rows.length - 1], top = { ...E, v: 1 }, apex = curve.getPointAt(1);
  for (let k = 0; k < 12; k++) { put(E, E.ring[k], edge, 0, -1); put(top, apex, edge, 0, -1); put(E, E.ring[(k + 1) % 12], edge, 0, -1); }
  const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', Q.p, 3); F('color', Q.c, 3); F('aSpine', Q.s, 3); F('aAlong', Q.t, 3); F('aInfo', Q.i, 4);
  // faces must look outward
  const p = Q.p, o = V3(p[0], p[1], p[2]), n = V3(p[3], p[4], p[5]).sub(o).cross(V3(p[6], p[7], p[8]).sub(o)); if (n.dot(o.clone().sub(rows[0].S)) < 0) K.flip(g);
  return K.crease(g, 14);
}

// aSpine: point on the spine level with this vertex, aAlong: spine direction x length, aInfo: height 0..1, shoulder radius, across the facet 0..1, 1 = glint / -1 = bevel
function crystalMat(L, u) {
  const m = K.mat('#ffffff', { finish: 'gloss', env: 0, spec: 0.35, rim: 0.05, unique: true }), kit = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    kit(s, r); Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec3 aSpine; attribute vec3 aAlong; attribute vec4 aInfo; varying vec3 mP, mS, mT, mN, mEye; varying vec4 mI;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mP = position; mS = aSpine; mT = aAlong; mN = normal; mI = aInfo; mEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;`);
    s.fragmentShader = 'uniform vec3 uCore, uHalo; uniform float uLit, uTime, uFlash; varying vec3 mP, mS, mT, mN, mEye; varying vec4 mI;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.18 + 0.30 * uLit);              // lit from within: the shade side never goes grey
      float mL = length(mT); vec3 mA = mT / mL, mD = refract(normalize(mP - mEye), normalize(mN), 0.78), mW = mP - mS;
      vec3 mX = cross(mD, mA); float mQ = max(dot(mX, mX), 0.02), gap = abs(dot(mW, mX)) / sqrt(mQ) / mI.y, b = dot(mD, mA);
      float h = clamp(mI.x + (dot(mA, mW) - b * dot(mD, mW)) / mQ / mL, 0.0, 1.1);              // height at which the line of sight meets the spine
      float wave = fract(h * 0.85 - uTime), pulse = smoothstep(0.0, 0.30, wave) * smoothstep(0.62, 0.34, wave);
      float body = smoothstep(0.02, 0.22, h) * smoothstep(1.02, 0.72, h), wide = 0.22 + 0.24 * pulse;
      float halo = exp(-gap * gap / (wide * 1.7)) * body, core = exp(-gap * gap / (wide * wide * 0.75)) * body;
      float face = mI.w < -0.5 ? 0.25 : 1.0;
      outgoingLight = mix(outgoingLight, uHalo, face * uLit * halo * (0.38 + 0.47 * pulse));
      outgoingLight = mix(outgoingLight, uCore, face * uLit * core * (0.42 + 0.58 * pulse));
      float bar = smoothstep(0.16, 0.20, mI.z) * smoothstep(0.44, 0.40, mI.z) * smoothstep(0.36, 0.38, mI.x) * smoothstep(0.64, 0.62, mI.x);
      outgoingLight = mix(outgoingLight, vec3(1.0), step(0.99, mI.w) * bar * (0.35 + 0.5 * uLit));
      outgoingLight = mix(outgoingLight, vec3(0.93, 1.0, 1.0), uFlash);
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'manaCrystal'; return m;
}

// ---------- boulder and moss: one height profile round a soft seven-sided outline, so the moss follows the stone exactly
const SIDES = [[0.2, 0.385], [1.15, 0.35], [2.0, 0.375], [2.95, 0.36], [3.8, 0.385], [4.65, 0.345], [5.5, 0.37]];
const outline = (a) => { let s = 0; for (const [b, d] of SIDES) s += Math.pow(Math.max(0, Math.cos(a - b)) / d, 26); return Math.pow(s, -1 / 26); };
const PROF = [[0.90, 0], [0.995, 0.03], [0.985, 0.10], [0.91, 0.172], [0.76, 0.214], [0.45, 0.236], [0.2, 0.244], [0.001, 0.246]];
function stonePt(a, q, lift = 0) {
  const x = K.clamp(q, 0, 1) * (PROF.length - 1), i = Math.min(PROF.length - 2, Math.floor(x)), t = x - i, g = (k, c) => PROF[K.clamp(k, 0, PROF.length - 1)][c], f = (c) => K.cr(g(i - 1, c), g(i, c), g(i + 1, c), g(i + 2, c), t);
  const d = (c) => K.cr(g(i - 1, c), g(i, c), g(i + 1, c), g(i + 2, c), t + 0.02) - K.cr(g(i - 1, c), g(i, c), g(i + 1, c), g(i + 2, c), t - 0.02);
  const w = f(0), y = f(1), O = outline(a), dr = d(0) * O, dy = d(1), m = Math.hypot(dr, dy) || 1, R = Math.max(0, O * w + lift * dy / m * (q > 0.98 ? 0 : 1)); // lift runs along the stone's own normal
  return V3(Math.sin(a) * R, Math.max(0, y * (1 + 0.10 * Math.sin(a + 0.6) * w) - lift * dr / m), Math.cos(a) * R);
}
const mossEdge = (a) => 0.56 - 0.15 * Math.pow(Math.abs(Math.sin(a * 3.5 + 0.35 * Math.sin(a) + 0.4)), 0.8) - 0.05 * Math.sin(a * 2 + 1); // rounded tufts
function baseGeo(live) {
  const seg = 42, rock = K.skinGrid(seg, 6, (u, v) => stonePt(u * TAU, v * 0.68), { capA: true }), cs = live ? ['#6b6390', '#cfc9da'] : ['#6b6390', '#cfc9da'];
  K.gradY(rock, 0, 0.17, ...cs);
  const T = [[0, -0.014], [0.0, 0.014], [0.05, 0.034], [0.18, 0.044], [0.45, 0.044], [0.7, 0.045], [1, 0.05]];
  const moss = K.skinGrid(seg, T.length - 1, (u, v) => { const a = u * TAU, [t, l] = T[Math.round(v * (T.length - 1))]; return stonePt(a, K.mix(mossEdge(a), 1, t), l); });
  const rim = C('#0d5f5c'), hi = C('#1fa58c'), pool = C(live ? '#4fe0d8' : '#1fa58c');
  K.tint(moss, (x, y, z) => { const c = rim.clone().lerp(hi, K.sstep(0.13, 0.25, y)).lerp(pool, 0.75 * K.sstep(0.27, 0.12, Math.hypot(x, z))); return [c.r, c.g, c.b]; });
  return K.merge([rock, moss]);
}

const SHOOTS = [
  { name: 'shootTall', pts: [[0.05, 0.20, -0.05], [-0.03, 0.50, -0.08], [0.0, 0.88, -0.06], [0.17, 1.33, 0.0]], r: 0.215, turn: 0.95, tilt: 0.45, dir: 0.4, phase: 0.25, glint: [4, 1] },
  { name: 'shootSide', pts: [[-0.12, 0.19, 0.04], [-0.29, 0.38, 0.09], [-0.37, 0.60, 0.10], [-0.33, 0.90, 0.06]], r: 0.15, turn: -0.95, tilt: 0.4, dir: 2.6, phase: 0.6, bevel: 0.011, glint: [4, 1] },
  { name: 'shootBud', pts: [[0.12, 0.17, 0.09], [0.215, 0.33, 0.165], [0.275, 0.48, 0.20], [0.27, 0.69, 0.19]], r: 0.12, turn: 0.95, tilt: 0.4, dir: 1, phase: 0.1, bevel: 0.010, glint: [1, 4] },
];
const ROOT = 0.2, NMOTE = 3, NBURST = 24;
const moteGeo = (k = 1.35) => { // white nose, aqua shoulders, blue tail
  const nose = C('#ffffff'), side = C('#7fe9ff'), tail = C('#4a6dff'), g = K.lathe([[0, -0.036 * k], [0.026 * k, -0.026 * k], [0.037 * k, 0.0], [0.027 * k, 0.028 * k], [0.012 * k, 0.052 * k], [0, 0.075 * k]], { seg: 10, smoothing: 1 });
  return K.tint(g, (x, y) => { const c = nose.clone().lerp(side, K.sstep(-0.034 * k, 0.004 * k, y)).lerp(tail, K.sstep(0.0, 0.055 * k, y)); return [c.r, c.g, c.b]; });
};

export function build(o = {}) {
  const M = new K.Model('mana_crystal'), L = o.spent ? LOOK.spent : LOOK.live;
  const u = { uCore: { value: C(L.core) }, uHalo: { value: C(L.halo) }, uLit: { value: L.lit }, uTime: { value: 0.35 }, uFlash: { value: 0 } }, cm = crystalMat(L, u);
  M.add(baseGeo(!o.spent), K.mat('#ffffff', { finish: 'matte' }), M.root, { name: 'boulder' });
  for (const s of SHOOTS) { const [x, , z] = s.pts[0], j = M.joint(s.name, null, [x, ROOT, z]); M.add(shootGeo(s, L).translate(-x, -ROOT, -z), cm, j, { name: s.name + 'Crystal' }); if (o.spent) { j.scale.setScalar(0.62); j.userData.rest.s.setScalar(0.62); } }
  const spin = M.joint('spin', null, [0, 0, 0]);
  if (!o.spent) {
    const g = moteGeo(), lit = K.glow('#ffffff').clone(); lit.vertexColors = true;
    for (let i = 0; i < NMOTE; i++) M.add(g, lit, M.joint('mote' + i, spin), { name: 'moteDrop' + i, shadow: false });
    const b = new THREE.InstancedMesh(moteGeo(1), lit, NBURST); b.name = 'burst'; b.visible = false; b.frustumCulled = false; b.userData.keep = true; M.root.add(b); M.root.userData.burst = b;
  }
  M.root.userData.mana = u; return M.bake();
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = V3(), _s = V3(), _d = V3(), TAIL = V3(0, 1, 0);
function animate(group, t, { anim = 'idle' } = {}) {
  const J = group.userData.model.rest(), u = group.userData.mana, burst = group.userData.burst, names = SHOOTS.map((s) => s.name);
  names.forEach((n, i) => { J[n].rotation.z = 0.018 * Math.sin(t * 1.5 + i * 1.9); J[n].rotation.x = 0.014 * Math.sin(t * 1.2 + i * 2.3); });
  u.uTime.value = (t * 0.34 + 0.35) % 1; u.uFlash.value = 0;
  if (!burst) return;
  let motes = 1; burst.visible = false; J.spin.rotation.y = t * 1.6;
  if (anim === 'collect') { // 2.4 s: gather, flash, break up from the tips, motes stream away; then it grows back so the picture can loop
    const c = t % 2.4, gather = K.sstep(0, 0.16, c) * K.sstep(0.26, 0.16, c); u.uFlash.value = K.sstep(0.08, 0.24, c) * (c < 1.75 ? 0.72 : 0);
    names.forEach((n, i) => { const gone = K.sstep(0.18 + i * 0.05, 0.44 + i * 0.05, c), k = c < 1.7 ? 1 - gone : K.sstep(1.8, 2.2, c) * (1 + 0.14 * Math.sin(K.clamp((c - 2.0) / 0.4, 0, 1) * Math.PI)); J[n].scale.set(Math.max(0.001, k * (1 + 0.12 * gather)), Math.max(0.001, k * (1 - 0.12 * gather)), Math.max(0.001, k * (1 + 0.12 * gather))); });
    motes = 1 - K.sstep(0.15, 0.3, c) + K.sstep(2.1, 2.35, c);
    burst.visible = c > 0.18 && c < 1.75;
    for (let i = 0; i < NBURST; i++) {
      const s = SHOOTS[i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 2], f = (i * 0.381966) % 1, h = 0.25 + 0.75 * f, w = K.clamp((c - 0.2 - (1 - h) * 0.22) / (0.8 + 0.35 * ((i * 0.618) % 1)), 0, 1);
      const P = (w2) => { const n = h * 3, a = s.pts[Math.min(2, Math.floor(n))], b = s.pts[Math.min(3, Math.floor(n) + 1)], e = n - Math.floor(n), rise = w2 * w2 * 1.5 + w2 * 0.25, an = i * 2.4 + w2 * 3.6, R = 0.10 + 0.34 * Math.sin(Math.min(1, w2 * 1.15) * Math.PI * 0.8); return V3(K.mix(a[0], b[0], e) * (1 - w2) + Math.sin(an) * R, K.mix(a[1], b[1], e) + rise, K.mix(a[2], b[2], e) * (1 - w2) + Math.cos(an) * R); };
      _p.copy(P(w)); _d.copy(P(Math.max(0, w - 0.03))).sub(P(w + 0.001)).normalize(); _q.setFromUnitVectors(TAIL, _d); const z = w <= 0 || w >= 1 ? 0.0001 : (0.75 + 0.75 * ((i * 0.755) % 1)) * K.sstep(0, 0.12, w) * K.sstep(1, 0.6, w); _s.set(z, z * 1.25, z); burst.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    burst.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < NMOTE; i++) { // three drops of light on tilted orbits, tails trailing
    const a = i / NMOTE * TAU, y = [0.5, 1.05, 1.24][i], R = [0.57, 0.40, 0.34][i], j = J['mote' + i], w = J.spin.rotation.y + a;
    j.position.set(Math.sin(a) * R, y + 0.06 * Math.sin(w + i * 2), Math.cos(a) * R); j.rotation.set(0, a, Math.PI / 2 * 1.0); j.scale.setScalar(Math.max(0.001, motes));
  }
}

export default {
  id: 'mana_crystal', label: 'Mana Crystal', family: 'Items', old: 'mana_crystal',
  blurb: 'Three crystal shoots growing out of a mossy boulder, deep violet at the root and pale aqua at the tip, with light climbing up inside them. Drops of light circle it and stream upward when you take it.',
  build, animate, notes: 'The game looks up the node "spin" (Collectible turns and bobs it): here it carries only the three motes (moteDrop0..2), so the light circles while the shoots stay rooted. The shoots are shootTall, shootSide and shootBud, pivots at the roots. "burst" is one InstancedMesh, shown only in collect. animate() drives the light: group.userData.mana.uTime is the climbing pulse (0..1), uFlash the white-out, uLit the brightness. After collect the picture grows the crystal back so it can loop; the game would stop at 1.75 s and either remove the piece or show the spent variant ({ spent: true }). Boulder: leave it walk-through while the crystal vanishes for good, so nobody trips on a pickup. If it regrows, make it solid: cylinder radius 0.37, height 0.25.',
  anims: ['idle', 'collect'],
  hitbox: [{ type: 'cylinder', size: [0.55, 1.35], sensor: true, note: 'collect' }],
  views: [
    { label: 'In the field' },
  ],
  variants: [{ label: 'Full of mana', opts: {} }, { label: 'Spent, waiting to regrow', opts: { spent: true } }],
};
