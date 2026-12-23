// Spitter: a potted snapdragon that aims its trumpet snout, puffs its cheeks and spits a seed.
// The whole plant (stem, leaves, pod, petals, brows) is one skinned mesh with painted vertex colours, so it bends without seams.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, sstep, clamp } = K;

const C = {
  pod: '#d63cb4', podDark: '#a01f8e', podLight: '#f07fd0', lip: '#ff9ed2', throat: '#4a0d3c', brow: '#5a1250',
  petal: '#ffcf2e', petalBase: '#ff8a1f', petalTip: '#ffe88a', stem: '#46b83f', stemDark: '#1f8038', leaf: '#3fb848', leafLight: '#93e05a', leafDark: '#1f8a40',
  clay: '#d9703a', clayDark: '#a94a22', clayLight: '#ee9458', cream: '#fff0cf', teal: '#1f9d94', soil: '#5a331c', hot: '#ffd23a',
};
const NC = V3(0, 0.99, -0.2);          // where the stem meets the pod, on the drawing the head is modelled from
const PETALS = [-0.43, 0.43, -1.38, 1.38, -2.42, 2.42]; // angle of each petal round the head, 0 = up

// ---------- how each size is built
const LOOK = {
  s: { neck: [0, 0.86, -0.13], head: 1.12, petal: [0.62, 0.62, 0, 0, 0, 0], petalW: 0.85, eye: 1.2, brow: 0.72, pot: 'dots', leaf: 0.78, stemR: 0.85 },
  m: { neck: [0, 0.99, -0.2], head: 1, petal: [1, 1, 0.8, 0.8, 0.66, 0.66], petalW: 1, eye: 1, brow: 1, pot: 'wave', leaf: 1, stemR: 1 },
  l: { neck: [0, 1.04, -0.2], head: 1, petal: [1.22, 1.22, 0.95, 0.95, 0.75, 0.75], petalW: 1.05, eye: 0.94, brow: 1.15, pot: 'zigzag', leaf: 1.08, stemR: 1.15, bud: true },
  xl: { neck: [0, 1.02, -0.22], head: 1.04, petal: [1.12, 1.12, 0.95, 0.95, 0.9, 0.9], petalW: 1.12, eye: 0.84, brow: 1.45, pot: 'old', leaf: 1.1, stemR: 1.35, bud: true, ruff: true, root: true },
};

// ---------- small shape helpers
const paintUV = (g, fn) => { const uv = g.attributes.uv, a = new Float32Array(uv.count * 3), c = new THREE.Color(); for (let i = 0; i < uv.count; i++) { fn(c, uv.getX(i), uv.getY(i), g.attributes.normal.getY(i)); a.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const c3 = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, new THREE.Color(v)]));
const flat = (g, col) => { const c = new THREE.Color(col); return K.tint(g, () => [c.r, c.g, c.b]); };
// a leaf or petal: a thin closed shell along a curve, folded along its middle
function blade(pts, W, { th = 0.014, fold = 0.25, frill = 0, up = V3(0, 1, 0), seg = 8, rings = 8 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), fr = [], near = (v) => 1 - Math.pow(1 - v, 1.5); // rows crowd toward the tip so it stays round
  for (let j = 0; j <= rings; j++) { const v = near(j / rings), T = c.getTangent(v), sd = T.clone().cross(up).normalize(); fr.push([c.getPoint(v), sd, sd.clone().cross(T).normalize()]); }
  return K.skinGrid(seg, rings, (u, v) => {
    const [p, sd, n] = fr[Math.round(v * rings)], a = u * TAU, q = near(v), w = W(q), x = Math.cos(a), h = Math.min(th, w * 0.6);
    return p.clone().addScaledVector(sd, x * w).addScaledVector(n, Math.sin(a) * h + fold * w * x * x + frill * w * x * Math.abs(x) * Math.sin(q * 8.5 + 0.6) * sstep(0.2, 0.7, q));
  }, { capA: true, capB: true, vOf: near });
}
const petalW = (v) => mix(0.42, 1, sstep(0, 0.6, v)) * Math.sqrt(Math.max(0.006, 1 - Math.max(0, (v - 0.5) / 0.5) ** 2));
const leafW = (v) => 0.12 + 0.88 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v * 0.97 + 0.015, 0.8))), 0.85);

// ---------- pictures
const texCache = {};
const EYES = ['open', 'shut', 'strain', 'dizzy', 'wide'];
const eyeTex = (kind, s) => (texCache[kind + s] ??= K.sticker(96, (g) => {
  if (kind === 'strain') return K.line(g, [[s * 0.5, 0.42], [-s * 0.42, -0.05], [s * 0.5, -0.5]], '#2a0b28', 0.2);
  return K.eye(g, { s, mode: { open: 0, shut: 1, dizzy: 4, wide: 5 }[kind], w: 0.7, h: 0.92, pupil: 0.62, iris: '#1d1030' });
}));
const haloTex = () => (texCache.halo ??= K.paint(64, 64, (g) => { K.blob(g, 32, 32, 32, '#ff9a1f', 0.85); K.blob(g, 32, 32, 20, '#ffe45c', 1); }));
const potTex = (kind) => (texCache['pot' + kind] ??= K.paint(512, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, C.clayLight], [0.18, C.clay], [0.7, C.clay], [1, C.clayDark]]);
  const Y = (y) => h * (1 - y / 0.6), run = (n, fn, col, lw) => { g.beginPath(); for (let i = -4; i <= n * 16 + 4; i++) { const u = i / (n * 16); g.lineTo(u * w, Y(fn(u))); } g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); };
  for (const y of [0.075, 0.12, 0.4]) run(4, (u) => y + 0.004 * Math.sin(u * TAU * 2 + y * 40), K.hex(C.clayDark, 0.45), 2.5); // finger lines from the wheel
  if (kind === 'dots') { for (let i = 0; i < 9; i++) K.oval(g, (i + 0.5) / 9 * w, Y(0.25), 9, 8, C.cream); return; }
  const lo = 0.165, hi = 0.345; g.fillStyle = C.cream; g.fillRect(0, Y(hi), w, Y(lo) - Y(hi));
  run(1, () => hi, C.teal, 4); run(1, () => lo, C.teal, 4);
  if (kind === 'wave') run(8, (u) => 0.255 + 0.042 * Math.sin(u * 8 * TAU), C.teal, 9);
  else { run(9, (u) => { const k = (u * 9 + 9) % 1; return 0.255 + 0.055 * (1 - 4 * Math.abs(k - 0.5)); }, kind === 'old' ? C.pod : C.teal, 9); }
  const crack = (x, pts, lw) => { g.beginPath(); pts.forEach(([dx, y]) => g.lineTo(x + dx, Y(y))); g.strokeStyle = '#6e2a14'; g.lineWidth = lw; g.lineJoin = 'miter'; g.stroke(); };
  crack(w * 0.115, [[0, 0.6], [-5, 0.5], [6, 0.43], [-3, 0.36], [5, 0.3]], 4); crack(w * 0.115, [[6, 0.43], [18, 0.38]], 3);
  if (kind === 'old') { crack(w * 0.9, [[0, 0.6], [6, 0.48], [-8, 0.36], [4, 0.24], [-6, 0.13]], 6); crack(w * 0.9, [[-8, 0.36], [-24, 0.3]], 4); crack(w * 0.9, [[4, 0.24], [20, 0.2]], 4); }
}));

// ---------- the seed (its own view, and what the game throws)
export function buildSeed() {
  const M = new K.Model('spitter_seed'); M.joint('spin', null, [0, 0.16, 0]);
  const parts = [], prof = [[0, -0.2], [0.05, -0.185], [0.115, -0.1], [0.135, 0], [0.115, 0.1], [0.06, 0.175], [0, 0.205]];
  const nut = K.lathe(prof, { seg: 20, smoothing: 2 }); // nose at +Y for now
  paintUV(nut, (c, u, v) => { const k = Math.abs(((u * 5) % 1) - 0.5) * 2; c.set(k > 0.62 - 0.35 * Math.abs(v - 0.5) ? '#ffe2a0' : '#a8551f'); if (v > 0.84) c.set('#6b2d12'); });
  parts.push(nut);
  const cap = K.lathe([[0, -0.226], [0.07, -0.215], [0.118, -0.15], [0.128, -0.1], [0.105, -0.088]], { seg: 20, smoothing: 2 }); parts.push(flat(cap, C.pod));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU, d = V3(Math.sin(a), 0, Math.cos(a)), at = (r, y, tw = 0) => V3(Math.sin(a + tw) * r, y, Math.cos(a + tw) * r);
    const f = blade([at(0.02, -0.2), at(0.09, -0.27, 0.15), at(0.14, -0.35, 0.4), at(0.13, -0.43, 0.75)], (v) => 0.066 * leafW(v) * Math.sqrt(1.002 - v ** 5), { up: d, th: 0.012, rings: 7, seg: 8 });
    parts.push(paintUV(f, (c, u, v) => c.copy(c3.leafDark).lerp(c3.leafLight, 0.25 + v * 0.75)));
  }
  const g = K.place(K.merge(parts), { r: [Math.PI / 2, 0, 0] });
  M.add(K.shadeBelow(g, -0.15, 0.05, 0.75), K.mat('#ffffff', { finish: 'satin' }), 'spin'); return M.bake();
}

function build({ size = 'm' } = {}) {
  const L = LOOK[size] || LOOK.m, M = new K.Model('spitter'), N = V3(...L.neck), hk = L.head;
  const hp = (x, y, z) => V3(x, y, z).sub(NC).multiplyScalar(hk).add(N);   // drawing -> model space for anything on the head
  const hg = (g) => K.place(g, { p: N.clone().sub(NC.clone().multiplyScalar(hk)), s: hk });
  // joints, given in model space
  const W = {}, J = (n, par, p) => { W[n] = p; const q = par ? p.clone().sub(W[par]) : p; return M.joint(n, par, q.toArray()); };
  const S0 = V3(0, 0.47, 0), S1 = V3(0, mix(0.47, N.y, 0.36), N.z * 0.42), S2 = V3(0, mix(0.47, N.y, 0.66), N.z * 1.15);
  J('pot', null, V3(0, 0, 0)); J('turn', 'pot', S0); J('stem1', 'turn', S0); J('stem2', 'stem1', S1); J('stem3', 'stem2', S2); J('aim', 'stem3', N); J('head', 'aim', N);
  J('snout', 'head', hp(0, 1.0, 0.27)); J('cheekL', 'head', hp(-0.17, 1.0, 0.12)); J('cheekR', 'head', hp(0.17, 1.0, 0.12)); J('browL', 'head', hp(-0.135, 1.325, 0.22)); J('browR', 'head', hp(0.135, 1.325, 0.22));
  const pr = (a, r, z) => hp(Math.sin(a) * r, 1.1 + Math.cos(a) * r, z);
  PETALS.forEach((a, i) => J('petal' + i, 'head', pr(a, 0.2, -0.08)));
  M.each((s, k) => { J('leaf' + k, 'turn', V3(s * 0.05, 0.52, 0.02)); J('tip' + k, 'leaf' + k, V3(s * 0.42 * L.leaf, 0.52 + 0.17 * L.leaf, 0.08)); });
  if (L.bud) J('bud', 'turn', V3(0.02, 0.52, -0.05));
  const names = Object.keys(W).filter((n) => n !== 'pot'), ix = (n) => names.indexOf(n), plant = [];
  const rig = (g, w) => { // w: joint name, or (u, v, i) -> [[joint, weight], ...]
    const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), uv = g.attributes.uv;
    for (let i = 0; i < n; i++) (typeof w === 'string' ? [[w, 1]] : w(uv.getX(i), uv.getY(i))).forEach(([j, k], c) => { si[i * 4 + c] = ix(j); sw[i * 4 + c] = k; });
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); plant.push(g); return g;
  };

  const hi = size === 'l' || size === 'xl'; // bigger ones are seen closer, so they get finer meshes
  // --- pod head: one skin with cheeks and trumpet snout
  const pod = K.sculpt([
    { t: 'ball', p: [0, 1.1, 0.03], r: [0.3, 0.275, 0.29], joint: 'head' },
    { t: 'ball', p: [0, 1.255, 0.03], r: [0.235, 0.17, 0.215], joint: 'head', k: 0.12 },
    { t: 'limb', a: [0, 1.06, -0.08], b: [0, 0.99, -0.27], r: [0.21, 0.075], joint: 'head', k: 0.1 },
    { t: 'ball', p: [0.185, 0.99, 0.15], r: [0.145, 0.135, 0.14], joint: 'cheekR', k: 0.09 },
    { t: 'path', pts: [[0, 1.0, 0.24, 0.15], [0, 0.997, 0.36, 0.112]], joint: 'snout', k: 0.1 },
  ], { res: hi ? 18 : 13, mirror: true, joints: names });
  const podDecal = pod.clone();
  const pm = new THREE.Mesh(podDecal, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster();
  const onPod = (from, dir, lift, far = false) => { rc.set(from, dir.clone().normalize()); const h = rc.intersectObject(pm, false), q = far ? h[h.length - 1] : h[0]; return q ? q.point.clone().addScaledVector(rc.ray.direction, far ? lift : -lift) : from.clone(); };
  { const p = pod.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); c.copy(c3.podDark).lerp(c3.pod, sstep(0.83, 1.06, y)); c.lerp(c3.podLight, 0.55 * sstep(0.3, 0.52, z)); c.lerp(c3.podDark, 0.75 * sstep(-0.05, -0.2, z)); c.lerp(c3.podLight, 0.6 * (1 - sstep(0.03, 0.12, Math.hypot(Math.abs(p.getX(i)) - 0.25, y - 1.0, z - 0.2)))); c.lerp(c3.stemDark, sstep(-0.2, -0.235, z)); a.set([c.r, c.g, c.b], i * 3); } pod.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
  // smooth bulging: cheeks and snout fade into the head. The painted eyes use the same weights, so they ride on the skin
  const puff = (x, y, z) => { const sn = sstep(0.2, 0.34, z) * sstep(0.24, 0.14, Math.hypot(x, y - 1)), dy = (y - 0.98) * (y > 0.98 ? 1.35 : 1), ck = (1 - sn) * Math.min(1, 1.15 * Math.exp(-((Math.hypot(Math.abs(x) - 0.22, dy, z - 0.16) / 0.16) ** 2))) * sstep(0.03, 0.12, Math.abs(x)); return [1 - sn - ck, sn, ck, x < 0 ? 'cheekL' : 'cheekR']; };
  const puffy = (g) => { const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const [h, sn, ck, c] = puff(p.getX(i), p.getY(i), p.getZ(i)); si.set([ix('head'), ix('snout'), ix(c), 0], i * 4); sw.set([h, sn, ck, 0], i * 4); } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; };
  puffy(pod);
  plant.push(hg(pod));

  // --- brows: thick tapered plum strokes, low in the middle
  M.each((s, k) => {
    const b = L.brow, up = (L.eye - 1) * 0.12, pt = (x, y) => { for (y += up; y > 1.2; y -= 0.008) { const q = onPod(V3(s * x, y, 1), V3(0, 0, -1), 0.014 * b); if (q.z < 0.9) return q; } return V3(s * x, y, 0.2); }, g = K.tube([pt(0.035, 1.272), pt(0.09, 1.302), pt(0.15, 1.345), pt(0.2, 1.36)], (v) => 0.034 * b * (1.1 - 0.7 * v) * Math.min(1, 0.5 + v * 5), (v) => 0.034 * b * (1.15 - 0.75 * v) * Math.min(1, 0.5 + v * 5), { seg: 6, rings: 6, up: V3(0, 0.55, 0.8) });
    rig(hg(flat(g, C.brow)), 'brow' + k);
  });

  // --- petals: two tall ones up, two at the sides, one bib below
  const petal = (a, i, len, wide, o = {}) => {
    const d = V3(Math.sin(a), Math.cos(a), 0), z0 = o.z ?? -0.03, q = (r, z) => { const v = d.clone().multiplyScalar(r); return V3(v.x, 1.1 + v.y, z); };
    const g = blade([q(0.16, z0 + 0.03), q(0.27, z0 + 0.01), q(0.27 + 0.16 * len, z0 - 0.02), q(0.27 + 0.29 * len, z0 - 0.09), q(0.27 + 0.36 * len, z0 - 0.19 * Math.min(1, len))], (v) => 0.17 * wide * petalW(v), { up: V3(0, 0, 1), fold: 0.2, frill: 0.04, th: 0.02, rings: hi ? 12 : 8, seg: hi ? 8 : 6 });
    const A = o.dark ? c3.petalBase : c3.petal;
    paintUV(g, (c, u, v) => { const mid = 1 - Math.abs(Math.cos(u * TAU)); c.copy(c3.petalBase).lerp(A, sstep(0.28, 0.62, v + 0.22 * (1 - mid))).lerp(c3.petalTip, (o.dark ? 0.25 : 0.7) * sstep(0.6, 1, v)); });
    rig(hg(g), 'petal' + i);
  };
  PETALS.forEach((a, i) => { if (L.petal[i]) petal(a, i, L.petal[i], L.petalW * (i < 2 ? 1.15 : i < 4 ? 1 : 0.92)); });
  if (L.ruff) [0, -0.92, 0.92, -1.9, 1.9].forEach((a, i) => petal(a, i, 0.8, 1.1, { z: -0.09, dark: true }));

  // --- green cup and sepals where the pod meets the stem
  {
    rig(hg(flat(K.place(K.ball(0.092, 0.084, 0.06, 9), { p: [0, 0.985, -0.32], r: [0.25, 0, 0] }), C.stemDark)), 'head'); // knob where sepals and stem meet
    const n = V3(0, -0.22, -0.97).normalize(), e1 = V3(1, 0, 0), e2 = n.clone().cross(e1), o = V3(0, 1.06, -0.05);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2, side = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)), q = (th, l) => onPod(o, n.clone().multiplyScalar(Math.cos(th)).addScaledVector(side, Math.sin(th)), l, true); const g = blade([q(0.2, 0), q(0.6, 0.008), q(1.0, 0.012), q(1.4, 0.02)], (v) => 0.085 * leafW(0.25 + v * 0.75), { up: side.clone().addScaledVector(n, 0.8), rings: hi ? 6 : 3, seg: 6, th: 0.014, fold: -0.12 }); rig(hg(paintUV(g, (c, u, v) => c.copy(c3.stemDark).lerp(c3.stem, sstep(0, 0.8, v)))), 'head'); } }

  // --- stem: a gooseneck that bends in three places
  { const r = 0.062 * L.stemR, st = K.tube([V3(0, 0.44, 0), V3(0, 0.56, 0), S1, S2, V3(0, N.y - 0.09, N.z - 0.09), V3(0, N.y + 0.01, N.z - 0.07)], (v) => r * (1.35 - 0.35 * v + 0.25 * (1 - sstep(0, 0.2, v))), (v) => r * (1.35 - 0.35 * v + 0.25 * (1 - sstep(0, 0.2, v))), { seg: hi ? 9 : 7, rings: 12, up: V3(1, 0, 0) });
    const y0 = 0.47, H = N.y - y0, ks = ['stem1', 'stem2', 'stem3', 'aim'], at = [0.12, 0.42, 0.78, 1.02], p = st.attributes.position; paintUV(st, (c, u, v) => c.copy(c3.stemDark).lerp(c3.stem, sstep(0, 0.4, v)));
    let k = 0; rig(st, () => { const x = (p.getY(k++) - y0) / H; for (let i = 0; i < 3; i++) if (x < at[i + 1]) { const f = sstep(at[i], at[i + 1], x); return [[ks[i], 1 - f], [ks[i + 1], f]]; } return [['aim', 1]]; }); }

  // --- leaves: like elbows leaning on the pot
  M.each((s, k) => {
    const l = L.leaf, b = V3(s * 0.03, 0.5, 0), P = (x, y, z) => V3(s * x * l, 0.52 + (y - 0.52) * l, z).add(V3(0, 0, 0));
    const g = blade([b, P(0.2, 0.69, 0.05), P(0.42, 0.725, 0.13), P(0.61, 0.62, 0.21), P(0.7, 0.45, 0.24)], (v) => 0.165 * l * leafW(v) * mix(0.35, 1, sstep(0, 0.22, v)) * Math.sqrt(1.002 - v ** 6), { fold: 0.26, th: 0.018, seg: 8, rings: hi ? 12 : 10, up: V3(0, 1, 0.5) });
    paintUV(g, (c, u, v) => { const e = Math.abs(Math.cos(u * TAU)); c.copy(c3.leafDark).lerp(c3.leaf, sstep(0, 0.35, v)); if (e < 0.2) c.lerp(c3.leafLight, 0.9); else c.lerp(c3.leafLight, 0.25 * sstep(0.5, 1, v)); });
    rig(g, (u, v) => { const f = sstep(0.35, 0.72, v); return [['leaf' + k, 1 - f], ['tip' + k, f]]; });
  });
  if (L.bud) {
    const tip = V3(0.3, 0.98, -0.3), g = K.tube([V3(0.02, 0.48, -0.04), V3(0.1, 0.68, -0.18), V3(0.22, 0.86, -0.27), tip], (v) => 0.034 - 0.01 * v, (v) => 0.034 - 0.01 * v, { seg: 7, rings: 8, up: V3(1, 0, 0) }); rig(flat(g, C.stem), 'bud');
    const b = K.lathe([[0, -0.02], [0.07, 0.01], [0.092, 0.07], [0.06, 0.15], [0.018, 0.21], [0, 0.22]], { seg: 12, smoothing: 2 }); paintUV(b, (c, u, v) => (v < 0.36 + 0.1 * Math.abs(((u * 4) % 1) - 0.5) * 2 ? c.copy(c3.stemDark) : c.copy(c3.pod).lerp(c3.podLight, sstep(0.5, 1, v)))); rig(K.place(b, { p: tip, r: [-0.25, 0, -0.35] }), 'bud');
  }
  const bounded = (m) => { m.updateWorldMatrix = function (a, b) { THREE.Object3D.prototype.updateWorldMatrix.call(this, a, b); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; }; // keeps measured bounds right when the piece is scaled
  bounded(M.skin(K.merge(plant), K.mat('#ffffff', { finish: 'skin' }), names, { name: 'plant' }));

  // --- lip (its own glowing material), throat, seed in the mouth
  const rel = (p, j) => p.clone().sub(W[j]).toArray(), lipG = K.lathe([[0.088, -0.16], [0.094, -0.1], [0.108, -0.045], [0.13, -0.015], [0.168, 0.012], [0.178, 0.045], [0.155, 0.074], [0.118, 0.07], [0.094, 0.04], [0.086, -0.01], [0.05, -0.024], [0, -0.028]], { seg: hi ? 26 : 19, smoothing: 1 });
  K.tint(lipG, (x, y, z) => { const r = Math.hypot(x, z), outer = y < -0.035 && r > 0.087, inn = outer ? sstep(0.0, -0.09, y) : sstep(0.118, 0.092, r) * sstep(0.072, 0.035, y), a = c3.lip, b = outer ? c3.podLight : c3.throat; return [mix(a.r, b.r, inn), mix(a.g, b.g, inn), mix(a.b, b.b, inn)]; });
  const lipM = K.mat('#ffffff', { finish: 'skin', unique: true, emissive: '#ff6a00', glow: 0 });
  M.add(K.place(lipG, { r: [Math.PI / 2, 0, 0], s: hk }), lipM, 'snout', { p: rel(hp(0, 1.0, 0.51), 'snout'), name: 'lip' });
  M.joint('ember', 'snout', rel(hp(0, 1.0, 0.52), 'snout')); M.add(K.ball(0.088 * hk, 0.088 * hk, 0.075 * hk, 7), K.glow('#ffe45c'), 'ember', { name: 'glow', shadow: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), transparent: true, depthWrite: false, color: '#ffffff' })); halo.position.z = 0.1; M.J.ember.add(halo); M.J.ember.visible = false; M.halo = halo;

  // --- eyes
  M.each((s, k) => {
    const e = L.eye, g = K.decal(podDecal, { from: [s * 0.128, 1.225, 1], w: 0.178 * e, h: 0.222 * e, nx: hi ? 8 : 6, ny: hi ? 8 : 6, lift: 0.006 });
    const m = M.skin(hg(puffy(g)), K.stickerMat(eyeTex('open', s), { unique: true }), names, { name: 'eye' + k, shadow: false }); bounded(m); m.userData.maps = Object.fromEntries(EYES.map((n) => [n, eyeTex(n, s)]));
  });

  // --- pot, soil
  const pg = K.lathe([[0, 0.012], [0.24, 0.012], [0.262, 0], [0.292, 0.012], [0.31, 0.07], [0.368, 0.21], [0.392, 0.34], [0.378, 0.418], [0.448, 0.452], [0.468, 0.5], [0.45, 0.548], [0.4, 0.562], [0.362, 0.535], [0.352, 0.46]], { seg: hi ? 32 : 24, smoothing: 1 });
  K.lumpy(pg, (v) => { const a = Math.atan2(v.x, v.z), k = 1 + 0.012 * Math.sin(a * 2 + 1) * (v.y / 0.5); v.x *= k; v.z *= k; if (v.y > 0.42) { v.y += 0.007 * Math.sin(a * 2 + 0.6); const d = a - 0.115 * TAU; if (size !== 's') { const n = Math.exp(-((d / 0.13) ** 2)) * sstep(0.47, 0.55, v.y); v.y -= 0.05 * n; } } });
  { const uv = pg.attributes.uv, p = pg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, clamp(p.getY(i) / 0.6, 0.01, 0.99)); }
  K.tint(pg, (x, y, z) => { const r = Math.hypot(x, z); let k = mix(0.78, 1, sstep(0, 0.14, y)); if (y > 0.36 && y < 0.45) k *= mix(1, 0.72, sstep(0.36, 0.415, y) * sstep(0.45, 0.43, y)); if (r < 0.375 && y > 0.43) k *= mix(0.6, 1, sstep(0.46, 0.55, y)); return [k, k * 0.97, k * 0.96]; });
  M.add(pg, K.mat('#ffffff', { finish: 'matte', map: potTex(L.pot) }), 'pot');
  const so = K.lathe([[0.366, 0.47], [0.33, 0.492], [0.2, 0.512], [0.09, 0.535], [0, 0.54]], { seg: 14, smoothing: 1 }); K.lumpy(so, (v) => { const a = Math.atan2(v.x, v.z), r = Math.hypot(v.x, v.z); v.y += 0.012 * Math.sin(a * 5) * Math.sin(r * 14); });
  const still = [K.gradY(so, 0.47, 0.54, '#3d2012', '#74452a')];
  for (const [x, z, r, c] of [[0.2, 0.2, 0.034, '#e8dcc4'], [0.26, 0.13, 0.022, '#cdbfa8'], [-0.17, 0.24, 0.026, '#8a5836']]) still.push(flat(K.place(K.ball(r, r * 0.7, r, 5), { p: [x, 0.505, z] }), c));
  if (L.root) { const a = -0.1 * TAU, d = (r, y, da = 0) => V3(Math.sin(a + da) * r, y, Math.cos(a + da) * r); for (const q of [[d(0.36, 0.26), d(0.44, 0.235), d(0.44, 0.12, 0.1), d(0.4, 0.05, 0.22), d(0.5, 0.025, 0.34)], [d(0.36, 0.24, -0.02), d(0.43, 0.18, -0.1), d(0.38, 0.06, -0.22), d(0.46, 0.022, -0.34)]]) still.push(flat(K.tube(q, (v) => 0.032 * (1 - 0.6 * v), (v) => 0.032 * (1 - 0.6 * v), { seg: 7, rings: 10, up: V3(0.3, 0.2, 1) }), '#c79a62')); }
  M.add(K.merge(still), K.mat('#ffffff', { finish: 'matte' }), 'pot');
  M.look = L; return M.bake();
}

// ---------- movement. `turn` and `aim` are left alone (except in the "aim" preview) so the game can steer them
const face = (M, k) => { for (const s of ['L', 'R']) { const m = (M.eyes ??= { L: M.root.getObjectByName('eyeL'), R: M.root.getObjectByName('eyeR') })[s]; m.material.map = m.userData.maps[k]; } };
const heat = (M, k, t = 0) => { // 0 cold .. 1 about to fire
  const e = M.J.ember, f = k * (1 + 0.12 * Math.sin(t * 40)); M.lip ??= M.root.getObjectByName('lip'); M.lip.material.emissiveIntensity = 0.55 * f; e.visible = k > 0.02; e.scale.setScalar(0.35 + 0.65 * k); e.position.z = M.J.ember.userData.rest.p.z + mix(-0.05, 0.012, k); M.halo.scale.setScalar((0.3 + 0.5 * f)); M.halo.material.opacity = 0.75 * k;
};
const brows = (J, down, tilt = 0) => { J.browL.position.y -= down; J.browR.position.y -= down; J.browL.rotation.z -= tilt; J.browR.rotation.z += tilt; };
const petals = (J, back, spread = 0, lag = 0) => PETALS.forEach((a, i) => { const p = J['petal' + i], k = back + lag * (i % 2 ? 1 : -0.6); p.rotation.x += -Math.cos(a) * k; p.rotation.y += Math.sin(a) * k; p.rotation.z += -Math.sin(a) * spread; });
const leaves = (J, lift, tip = lift) => { J.leafL.rotation.z -= lift; J.leafR.rotation.z += lift; J.tipL.rotation.z -= tip; J.tipR.rotation.z += tip; };
const bend = (J, k) => { J.stem1.rotation.x += k * 0.3; J.stem2.rotation.x += k * 0.45; J.stem3.rotation.x += k * 0.35; J.head.rotation.x -= k * 0.95; }; // + leans forward, head stays level
const cheeks = (J, k) => { for (const [c, s] of [[J.cheekL, -1], [J.cheekR, 1]]) { c.scale.setScalar(k); c.position.x += s * 0.05 * (k - 1); c.position.y -= 0.015 * (k - 1); } };
const back = (x) => { const c = 1.9; x = clamp(x, 0, 1) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
const tilt = (J, a) => { J.pot.rotation.x = a; J.pot.position.y = 0.28 * Math.abs(Math.sin(a)); };

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), w = K.wave; heat(M, 0); face(M, 'open');
  if (J.bud) J.bud.rotation.z = 0.06 * w(t, 0.45, 0.3);
  if (anim === 'idle') { // breathing, a slow suspicious look left and right
    const L = 5, u = t % L, look = 0.32 * (back((u - 0.9) / 0.45) - 2 * back((u - 2.3) / 0.55) + back((u - 3.9) / 0.45)), br = w(t, 0.4);
    J.head.rotation.y = look; J.head.rotation.z = -look * 0.22; J.stem1.rotation.z = 0.05 * w(t, 0.2) - look * 0.1; J.stem2.rotation.z = 0.05 * w(t, 0.2, -0.12); bend(J, 0.06 * br); cheeks(J, 1 + 0.035 * br); J.snout.scale.set(1 + 0.03 * br, 1 + 0.03 * br, 1 - 0.04 * br);
    petals(J, 0.07 * w(t, 0.4, -0.2), 0.02 * w(t, 0.4, -0.3), 0.03 * w(t, 0.8)); leaves(J, 0.05 * w(t, 0.4, -0.15), 0.09 * w(t, 0.4, -0.3));
    if ((u > 0.86 && u < 1.0) || (u > 2.28 && u < 2.42) || (u > 4.5 && u < 4.62)) face(M, 'shut');
  } else if (anim === 'aim') { // snaps from target to target, petals and leaves arrive late
    const Q = [[0, 0], [0.75, -0.4], [-0.7, 0.18], [-0.2, -0.65]], seg = 1.2, i = Math.floor(t / seg), k = (t % seg), A = Q[(i % 4 + 4) % 4], B = Q[((i + 1) % 4 + 4) % 4], f = back((k - 0.15) / 0.38), v = Math.exp(-(((k - 0.33) / 0.12) ** 2)), dy = B[0] - A[0];
    J.turn.rotation.y = mix(A[0], B[0], f); J.aim.rotation.x = mix(A[1], B[1], f); J.stem2.rotation.z = -dy * 0.16 * v; J.head.rotation.z = dy * 0.14 * v; bend(J, 0.18 * sstep(0.2, 0.6, k) - 0.22 * sstep(1.0, 1.2, k) * 0.8);
    J.leafL.rotation.y = J.leafR.rotation.y = -dy * 0.22 * v; petals(J, 0.16 * v, 0, 0.12 * v * Math.sign(dy)); brows(J, 0.016, 0.06); leaves(J, 0.05 * v, 0.14 * v); J.snout.scale.set(1, 1, 1 + 0.08 * sstep(0.4, 0.6, k)); if (k > 0.2 && k < 0.32) face(M, 'shut');
  } else if (anim === 'charge') { // draws back, cheeks fill, snout purses and glows; loops
    const L = 1.8, u = t % L, k = sstep(0, 1.15, u) * (1 - sstep(1.55, 1.8, u)), sh = k * k * Math.sin(t * 58) * 0.012;
    bend(J, -0.75 * k); J.head.position.x = sh; J.head.rotation.z = sh * 1.5; J.head.scale.setScalar(1 + 0.06 * k); cheeks(J, 1 + 0.75 * k + sh * 3); J.snout.scale.set(1 - 0.1 * k, 1 - 0.1 * k, 1 - 0.24 * k); petals(J, 0.4 * k, 0.05 * k, sh * 3); leaves(J, 0.18 * k, 0.12 * k + sh * 3); brows(J, 0.004 * k, 0.1 * k); heat(M, k, t); if (k > 0.55) face(M, 'strain');
  } else if (anim === 'spit') { // quick wind up, the shot at 0.45 s, then the stem whips back and rings
    const L = 1.7, u = t % L, F = 0.45, k = sstep(0, 0.38, u) * (1 - sstep(F - 0.04, F + 0.03, u)), a = u - F, on = a > 0 ? 1 : 0, out = 1 - sstep(1.2, 1.25, a), thrust = on * Math.exp(-((a / 0.075) ** 2)), ring = 1.35 * on * out * Math.exp(-a * 3.8) * Math.sin((a - 0.04) * TAU * 2.1) * sstep(0.03, 0.1, a);
    bend(J, -0.7 * k + 0.75 * thrust - 1.0 * ring); J.head.rotation.x += -0.32 * ring; cheeks(J, 1 + 0.75 * k - 0.2 * thrust - 0.12 * ring); J.head.scale.set(1 - 0.07 * thrust + 0.05 * ring, 1 - 0.07 * thrust + 0.05 * ring, 1 + 0.16 * thrust - 0.08 * ring);
    J.snout.scale.set(1 - 0.1 * k + 0.22 * thrust, 1 - 0.1 * k + 0.22 * thrust, 1 - 0.24 * k + 0.5 * thrust - 0.22 * ring); petals(J, 0.4 * k - 0.75 * thrust + 0.55 * ring); leaves(J, 0.18 * k - 0.1 * thrust + 0.3 * ring, 0.1 * k - 0.25 * thrust + 0.4 * ring); tilt(J, -0.09 * ring); brows(J, 0.004 * k - 0.03 * thrust, 0.1 * k); heat(M, a < 0 ? k : Math.exp(-a * 14), t); face(M, k > 0.5 || (on && a < 0.12) ? 'strain' : on && a < 0.5 ? 'wide' : 'open');
  } else if (anim === 'stomped') { // the stem folds, the pod plops into its own pot, sits dizzy, then pops up again
    const L = 2.6, u = t % L, dn = back(u / 0.16) * (1 - back((u - 1.85) / 0.4)), hit = K.jelly(u - 0.1, 3.2, 5) * (u > 0.1 ? 1 : 0), dz = sstep(0.2, 0.4, u) * (1 - sstep(1.7, 1.85, u));
    const drop = (M.look.neck[1] - 0.99 + 0.3) * dn; J.stem2.position.y -= drop * 0.4; J.stem3.position.y -= drop * 0.4; J.aim.position.y -= drop * 0.2; J.aim.position.z += (M.look.neck[2] < -0.15 ? 0.1 : -0.04) * dn; J.stem2.rotation.x = -0.2 * dn;
    const q = 0.26 * dn + 0.2 * hit; J.head.scale.set(1 + q * 0.55, 1 - q, 1 + q * 0.4); J.head.rotation.x = 0.28 * dn; J.head.rotation.z = 0.12 * Math.sin(u * 7) * dz; J.head.rotation.y = 0.15 * Math.cos(u * 7) * dz; cheeks(J, 1 + 0.25 * dn + 0.2 * hit); petals(J, -0.55 * dn - 0.3 * hit, 0.35 * dn); leaves(J, -0.22 * dn + 0.12 * hit, 0.1 * dn + 0.3 * hit); J.snout.scale.set(1 + 0.1 * dn, 1 + 0.1 * dn, 1 - 0.2 * dn); brows(J, -0.012 * dn, -1.0 * dn); face(M, u < 1.85 ? (u < 0.2 ? 'shut' : 'dizzy') : 'open'); J.pot.scale.set(1 + 0.04 * hit, 1 - 0.07 * hit, 1 + 0.04 * hit);
  }
}

// preview of a whole shot: Spitter plus its seed in flight
const shotBuild = (o) => { const g = new THREE.Group(), a = build(o), b = buildSeed(); g.add(a, b); g.userData = { a, b, model: a.userData.model }; return g; };
const shotPose = (g, t, o) => { const { a, b } = g.userData, f = (t % 1.7) - 0.47; animate(a, t, { ...o, anim: 'spit' }); seedPose(b, t); b.visible = f > 0 && f < 0.75; b.position.set(0, 0.72 - 0.6 * f * f, 0.98 + 3.2 * Math.max(0, f)); };
const seedPose = (g, t) => { const J = g.userData.model.rest(); J.spin.rotation.z = t * 9; J.spin.position.y += 0.012 * Math.sin(t * 6); };
const hitbox = ({ size = 'm' } = {}) => {
  const L = LOOK[size] || LOOK.m, [, y, z] = L.neck, k = L.head;
  return [
    { type: 'cylinder', size: [0.46, 0.56], note: 'the pot, solid all round' },
    { type: 'cylinder', size: [0.12, y - 0.6], pos: [0, 0.52, z * 0.6], note: 'the stem' },
    { type: 'sphere', size: [0.34 * k], pos: [0, y + 0.13 * k, z + 0.22 * k], bouncy: true, note: 'the head: landing here squashes it and bounces Pip. Moves with the joint "head"' },
    { type: 'box', size: [0.32 * k, 0.32 * k, 0.3 * k], pos: [0, y - 0.15 * k, z + 0.5 * k], note: 'the snout: turns with the head' },
  ];
};

export default {
  id: 'enemy_turret', label: 'Spitter', family: 'Enemies',
  blurb: 'Still a grumpy magenta pod in a clay pot with a round pink snout and big eyebrows. It is now modelled on a snapdragon, with yellow petals, a stem that bends when it fires, and a hand-made pot with a painted band.',
  build, animate, anims: ['idle', 'aim', 'charge', 'spit', 'stomped'], hitbox,
  sizes: {
    s: { scale: 0.6, label: 'Tiny Spitter', note: 'A seedling: big head on a short stem, bigger eyes, only two stubby petals, and a plain pot with dots.' },
    l: { scale: 1.6, label: 'Big Spitter', note: 'In full bloom: taller stem and petals, heavier eyebrows, a zigzag pot, and a second bud growing behind.' },
    xl: { scale: 2.5, label: 'Huge Spitter', note: 'The old one: two rows of petals, very heavy eyebrows, small eyes, and roots breaking out of a cracked pot. It could spit three seeds in a fan.' },
  },
  views: [{ label: 'Spitter' }, { label: 'Its seed', build: buildSeed, animate: seedPose, anims: ['fly'], ground: 'grass', hitbox: [{ type: 'sphere', size: [0.15], pos: [0, 0.16, 0], note: 'hurts Pip on touch; the leaf tail does not count' }] }, { label: 'A whole shot', build: shotBuild, animate: shotPose, anims: ['spit'] }],
  bounce: 'The stem folds, the pod plops down into its own pot with dizzy eyes, cheeks and petals wobble, then it pops up again.',
  notes: 'Set joint "turn" (rotation.y) to face Pip and joint "aim" (rotation.x, minus is up) to tilt, after calling animate; only the "aim" preview moves them itself. The shot leaves at 0.45 s in "spit". The seed starts at joint "ember", inside the mouth. The seed model is the exported buildSeed().',
};
