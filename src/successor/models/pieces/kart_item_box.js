// Kart item pickup: the "Whirl Lantern". A fat paper lantern with twisting panels hangs under a ribbon bow whose four loops are
// pitched like propeller blades, so it hovers and spins like a whirligig. Drive through it: the paper splits into four petals.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

const CY = 1.12;                      // middle of the lantern above the floor
const PETALS = 4, GORES = 2, LOOPS = 4, TWIST = 1.15;
const LOOKS = {
  sunny: { a: ['#ff7a12', '#ffb521'], b: ['#ffd42e', '#fff08a'], bow: ['#c81a35', '#ff4650'], trim: '#24408f', glow: '#ff9d2a' },
  cherry: { a: ['#c9152f', '#f5404a'], b: ['#ffe6bd', '#fffdf2'], bow: ['#e39a12', '#ffd23a'], trim: '#24408f', glow: '#ff7a55' },
  lagoon: { a: ['#1546b4', '#2f7ff0'], b: ['#8be0f2', '#eefcff'], bow: ['#e8641a', '#ff9a3a'], trim: '#24408f', glow: '#4f9ff0' },
};
const col = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// tie a whole piece to one joint, or let fn(i) give { index: weight }
const tie = (g, j) => { const n = g.attributes.position.count, si = [], sw = []; for (let i = 0; i < n; i++) { const w = typeof j === 'number' ? [[j, 1]] : j(i); for (let c = 0; c < 4; c++) { si.push(w[c] ? w[c][0] : 0); sw.push(w[c] ? w[c][1] : 0); } } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g; };

// lantern outline, bottom to top: narrow mouth, wide shoulders
const PROF = [[-0.46, 0.17], [-0.36, 0.31], [-0.19, 0.44], [0.02, 0.53], [0.2, 0.535], [0.35, 0.41], [0.43, 0.21], [0.445, 0.07]];
const prof = (v) => { const x = v * (PROF.length - 1), i = Math.min(PROF.length - 2, Math.floor(x)), t = x - i, a = PROF[Math.max(0, i - 1)], b = PROF[i], c = PROF[i + 1], d = PROF[Math.min(PROF.length - 1, i + 2)]; return [K.cr(a[0], b[0], c[0], d[0], t), K.cr(a[1], b[1], c[1], d[1], t)]; };
// faint paper ribs round the lantern (rows 0..86%), plain white above for everything that is not paper
let ribTex; const ribs = () => (ribTex ??= K.paint(8, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 1; i < 8; i++) { const y = h * (1 - 0.86 * (i / 8)); g.fillStyle = 'rgba(190,70,20,0.22)'; g.fillRect(0, y, w, 2.6); g.fillStyle = 'rgba(190,70,20,0.08)'; g.fillRect(0, y - 2, w, 2); } }));
// where the lamp inside shows through: paper only, strongest in the belly
let litTex; const lit = () => (litTex ??= K.paint(4, 64, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, h, 0, h * 0.14); q.addColorStop(0, '#b0b0b0'); q.addColorStop(0.4, '#ffffff'); q.addColorStop(1, '#707070'); g.fillStyle = q; g.fillRect(0, h * 0.14, w, h * 0.86); }));
const paperMat = (look) => { const m = K.mat('#ffffff', { finish: 'satin', side: THREE.DoubleSide, vertexColors: true, map: ribs(), emissive: look.glow, glow: 0.26 }); m.emissiveMap = lit(); return m; };
// one puffed paper panel between two folds
function gore(k, look) {
  const n = PETALS * GORES, A = 4, B = 10, pos = [], uv = [], idx = [], c = [], pal = (k % 2 ? look.b : look.a).map(col);
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
    const v = j / B, u = i / A, [y, r] = prof(v), a = (k + u) / n * TAU + TWIST * (v - 0.5), puff = Math.sin(u * Math.PI), R = r * (0.9 + 0.16 * Math.sqrt(puff));
    pos.push(Math.sin(a) * R, y, Math.cos(a) * R); uv.push(u, v * 0.86);
    // light from inside: brightest low in the belly, a soft dark line in each fold
    const lit = Math.exp(-(((v - 0.42) / 0.3) ** 2)) * (0.35 + 0.65 * puff), q = lerp3(pal[0], pal[1], clamp(lit * 1.1, 0, 1)); c.push(...q);
  }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, d = a + A + 1, e = d + 1; idx.push(a, b, e, a, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.paper = true; return g;
}
// one fat ribbon loop standing out from the knot along +Z, pitched like a propeller blade
function loop(look) {
  const P = [V3(0, 0.0, 0.03), V3(0, 0.16, 0.13), V3(0, 0.31, 0.3), V3(0, 0.33, 0.44), V3(0, 0.22, 0.49), V3(0, 0.1, 0.37), V3(0, 0.02, 0.2), V3(0, -0.02, 0.04)];
  const g = K.tube(P, 0.02, (v) => 0.055 + 0.085 * Math.sin(Math.min(1, v * 1.02) * Math.PI) ** 0.8, { seg: 6, rings: 16, up: V3(1, 0, 0) });
  const m = V3(0, 0.17, 0.3), [c0, c1] = look.bow.map(col);
  K.tint(g, (x, y, z, nx, ny, nz) => lerp3(c0, c1, sstep(-0.02, 0.24, y) * ((y - m.y) * ny + (z - m.z) * nz < -0.12 ? 0.35 : 1)));
  return K.place(g, { r: [0, 0, 0] });
}
// paper tassel under the mouth: a small knot, then a fluted skirt that flares and ends in points
function tassel(look) {
  const [c0, c1] = look.bow.map(col), S = 12, R = [[0.0, 0.05], [-0.05, 0.085], [-0.1, 0.05], [-0.16, 0.088], [-0.25, 0.12], [-0.34, 0.15]];
  const g = K.skinGrid(S, R.length - 1, (u, v) => { const k = Math.round(v * (R.length - 1)), [y, r] = R[k], up = Math.round(u * S) % 2, f = clamp((k - 2) / 3, 0, 1), a = u * TAU + 0.9 * f, q = r * (1 + (up ? -0.24 : 0.12) * f); return V3(Math.sin(a) * q, y + (k === R.length - 1 && up ? 0.055 : 0), Math.cos(a) * q); }, { capB: true });
  return K.tint(g, (x, y) => lerp3(c0, c1, y > -0.09 ? 0.9 : sstep(-0.1, -0.3, y)));
}
const JN = ['spin', ...[0, 1, 2, 3].map((i) => 'petal' + i), 'bow', ...[0, 1, 2, 3].map((i) => 'loop' + i), 'mouth', 'tassel'];

function lantern(M, look, parent = null, x = 0, tag = '') {
  const j = (n, p, at) => M.joint(n + tag, p == null ? parent : p + tag, at);
  j('spin', null, [x, CY, 0]);
  const dirs = []; for (let i = 0; i < PETALS; i++) { const a = (i + 0.5) / PETALS * TAU; dirs.push(a); j('petal' + i, 'spin', [0, 0, 0]); }
  j('bow', 'spin', [0, 0.42, 0]); for (let i = 0; i < LOOPS; i++) { const b = j('loop' + i, 'bow', [0, 0.03, 0]); b.rotation.set(0, i / LOOPS * TAU, 0.0); b.userData.rest.r.copy(b.rotation); }
  j('mouth', 'spin', [0, -0.46, 0]); j('tassel', 'mouth', [0, -0.02, 0]);
  M.root.updateMatrixWorld(true);
  const L = [], put = (g, n, jf) => { g.applyMatrix4(M.J[n + tag].matrixWorld); L.push(tie(g, jf ?? JN.indexOf(n))); };
  for (let i = 0; i < PETALS; i++) for (let k = 0; k < GORES; k++) put(gore(i * GORES + k, look), 'petal' + i);
  const lp = loop(look); for (let i = 0; i < LOOPS; i++) { const g = K.place(lp.clone(), { r: [0, 0, 0.0] }); put(K.place(g, { r: [0.13, 0, 0.42], s: [1.15, 1.0, 1.16] }), 'loop' + i); }
  const knot = K.lathe([[0.0, -0.05], [0.11, -0.03], [0.13, 0.04], [0.09, 0.11], [0, 0.13]], { seg: 10, smoothing: 2 }); put(K.gradY(knot, -0.05, 0.12, look.bow[0], look.bow[1]), 'bow');
  const rim = K.lathe([[0.13, 0.02], [0.18, 0.055], [0.215, 0.01], [0.18, -0.045], [0.13, -0.025], [0.13, 0.02]], { seg: 14, smoothing: 1 }); put(K.tint(rim, () => look.trim), 'mouth');
  const lamp = K.lathe([[0, -0.012], [0.125, -0.005]], { seg: 14, smoothing: 1 }); lamp.userData.lamp = true; put(K.tint(lamp, () => '#fff3b0'), 'mouth');
  put(tassel(look), 'tassel');
  for (const g of L) { if (!g.userData.paper) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, 0.5, g.userData.lamp ? 0.484 : 0.95); } }
  const m = M.skin(K.merge(L), paperMat(look), JN.map((n) => n + tag), { name: 'lantern' + tag });
  return m;
}

// ---- motion for one lantern
const back = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.9 * x * x * x + 1.9 * x * x; };
function pose(J, t, anim, tag = '', ph = 0) {
  const q = (n) => J[n + tag], S = q('spin'), T = t + ph; let bob = Math.sin(T * 2.4) * 0.05, spin = T * 1.6, sq = 0;
  q('tassel').rotation.set(Math.sin(T * 2.4 - 0.9) * 0.16, 0, Math.cos(T * 1.9 - 0.6) * 0.16); q('bow').rotation.y = T * 1.6;
  if (anim === 'burst') {
    const u = t % 1.6, hit = clamp(u / 0.07, 0, 1), f = clamp((u - 0.07) / 0.75, 0, 1), go = 1 - (1 - f) ** 2.6, gone = 1 - sstep(0.62, 1, f);
    bob = 0; spin = 0.5 + go * 0.5; sq = u < 0.07 ? hit * 0.22 : 0; const e = Math.max(1e-3, gone);
    for (let i = 0; i < PETALS; i++) { const a = (i + 0.5) / PETALS * TAU, p = q('petal' + i), d = 1.45 * go; p.position.set(Math.sin(a) * d, 1.15 * go * (i % 2 ? 1.2 : 0.75) - 1.25 * f * f, Math.cos(a) * d); p.quaternion.setFromAxisAngle(V3(Math.cos(a), 0, -Math.sin(a)), go * (i % 2 ? 3.4 : 4.4)); p.scale.setScalar(e); }
    const b = q('bow'); b.position.y += 0.95 * go; b.rotation.y = 0.5 + go * 11; b.scale.setScalar(e); const m = q('mouth'); m.position.y += 0.12 * Math.sin(f * Math.PI) - 0.25 * f * f; m.scale.setScalar(e);  m.position.y -= 0.3 * go; q('tassel').rotation.x = Math.sin(u * 22) * 0.35 * (1 - f);
    if (f >= 1) S.scale.setScalar(1e-3);
  } else if (anim === 'regrow') {
    const u = t % 1.8, g = back(u / 0.5), l = back((u - 0.28) / 0.45), d = back((u - 0.4) / 0.4); sq = u > 0.5 ? K.jelly(u - 0.5, 2.6, 6) * 0.07 : 0; spin = 0.6 + 5 * (1 - (1 - clamp(u / 1.2, 0, 1)) ** 3); bob = -0.25 * (1 - sstep(0, 0.6, u)) + Math.sin(clamp(u - 1.0, 0, 1) * 6) * 0.01;
    S.scale.setScalar(Math.max(1e-3, g)); for (let i = 0; i < LOOPS; i++) q('loop' + i).scale.setScalar(Math.max(1e-3, l)); q('tassel').scale.setScalar(Math.max(1e-3, d));
  }
  S.position.y = CY + bob; S.rotation.y = spin; S.rotation.x = anim === 'idle' ? Math.sin(T * 1.3) * 0.08 : 0; S.rotation.z = anim === 'idle' ? Math.cos(T * 1.1) * 0.06 : 0;
  S.scale.multiply(V3(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6));
}

const build = (o = {}) => {
  const M = new K.Model('kart_item_box');
  if (o.twin) { lantern(M, LOOKS[o.look] || LOOKS.sunny, null, -0.62, ''); lantern(M, LOOKS[o.look] || LOOKS.sunny, null, 0.62, '_b'); } else lantern(M, LOOKS[o.look] || LOOKS.sunny);
  return M.root;
};
const animate = (g, t, { anim = 'idle' } = {}) => { const J = g.userData.model.rest(); pose(J, t, anim); if (J.spin_b) pose(J, t, anim, '_b', anim === 'idle' ? 0.9 : 0); };
const hit = (x) => [{ type: 'cylinder', size: [0.72, 2.05], pos: [x, 0, 0], sensor: true, note: 'drive through to collect, a little wider than the paper' }];

export default {
  id: 'kart_item_box', label: 'Whirl Lantern (kart item box)', family: 'Items', old: 'kart_item_box',
  blurb: 'A paper lantern with twisting panels, held up by a ribbon bow that spins like a propeller. Drive through it and the paper splits into petals, the bow whirls off, and it puffs back a few seconds later.',
  build, anims: ['idle', 'burst', 'regrow'], animate,
  hitbox: (o) => (o?.twin ? [...hit(-0.62), ...hit(0.62)] : hit(0)),
  variants: [{ label: 'Sunny', opts: { look: 'sunny' } }, { label: 'Cherry', opts: { look: 'cherry' } }, { label: 'Lagoon', opts: { look: 'lagoon' } }, { label: 'Double box', opts: { look: 'cherry', twin: true } }],
  views: [{ label: 'On the grass' }, {
    label: 'A row across the track', ground: 'grass',
    build(o) {
      const M = new K.Model('row'), road = K.rbox(8.6, 0.12, 4.2, 0.05, 1), kerb = K.rbox(0.53, 0.16, 0.34, 0.05, 1); M.add(road, K.mat('#5d6480', { finish: 'matte' }), null, { p: [0, 0.0, 0] });
      for (const s of [-1, 1]) for (let i = 0; i < 8; i++) M.add(kerb.clone(), K.mat(i % 2 ? '#fff6e6' : '#e8323f', { finish: 'satin' }), null, { p: [s * 4.35, 0.02, -1.84 + i * 0.526], r: [0, Math.PI / 2, 0] });
      const L = ['cherry', 'sunny', 'lagoon']; L.forEach((k, i) => lantern(M, LOOKS[k], null, (i - 1) * 2.7, '_' + i)); return M.bake();
    },
    hitbox: [-1, 0, 1].flatMap((i) => hit(i * 2.7)),
    animate(g, t, { anim = 'idle' } = {}) { const J = g.userData.model.rest(); for (let i = 0; i < 3; i++) pose(J, t, anim === 'idle' || i === 1 ? anim : 'idle', '_' + i, anim === 'idle' || i !== 1 ? i * 0.7 : 0); },
  }],
  notes: 'One skinned mesh and one material per lantern. Joints: `spin` takes the role of the old `spin` (same bob and turn, but centred at y 1.12); `petal0..3`, `bow` (`loop0..3`), `mouth`, `tassel` are the burst pieces. There is no `cube` node: the old colour cycling is replaced by fixed looks (sunny, cherry, lagoon), so give each box in a row a different look. '
    + 'The mesh is named `lantern` and sits beside `spin`, so the game must hide `lantern` (or scale `spin` to 0), not only set spin.visible. burst takes 0.82 s of a 1.6 s loop and regrow about 1.2 s of 1.8 s: play each once, regrow at the end of the respawn time. Clone with SkeletonUtils. The current game pickup radius is 1.9 m, far wider than this hitbox: decide which to keep.',
};
