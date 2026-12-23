// Tumblet: a round clover pup. Its two ears and its tail are the three leaves of one clover; when it tumbles they fold shut round it
// and make a ball. Three meshes: skin, leaves (with a second "wrapped" shape for ears and one for the tail) and a painted face.
import * as K from '../kit.js';
const { V3, THREE, clamp, mix, sstep, TAU } = K;
const { sin, cos, abs, max, min, PI, exp, hypot } = Math;

const LOOK = {
  normal: { hi: '#a5e04a', mid: '#74ca3f', lo: '#3fa045', cream: '#fff3c4', leaf: '#1fb573', leafLo: '#0f8a62', band: '#e4fbb0', nose: '#f2588f', blush: '#ff9a8a', paw: '#fff0bd' },
  shimmer: { hi: '#ffe066', mid: '#ffc53d', lo: '#ea9030', cream: '#fff8dc', leaf: '#ff7fae', leafLo: '#d94f8c', band: '#ffe0ec', nose: '#e0457f', blush: '#ff9a8a', paw: '#fff8dc' },
};

const C = V3(0, 0.32, 0), R = 0.285, SIZE = 1.14;                    // middle of the ball and its size when rolled up
const LEAF_L = 0.43, FOOT = [[0.135, 0.135], [0.15, -0.135]]; // front pair, back pair (x, z)
const JN = ['ground', 'hop', 'spin', 'body', 'head', 'earL', 'earL2', 'earR', 'earR2', 'tail', 'tail2', 'legFL', 'legFR', 'legBL', 'legBR', 'clover0', 'clover1', 'clover2'];
const CLOVERS = [[-0.4, 0.2, 1, 0.3], [0.38, 0.3, 0.8, 1.2], [0.3, -0.36, 1.1, 2.2]];

// ---------- one heart-shaped clover leaf, as (across, along, up) in metres, stalk at the origin
const HALF = [[0.0, 0.0], [0.03, 0.0], [0.045, 0.06], [0.095, 0.13], [0.165, 0.215], [0.205, 0.305], [0.185, 0.39], [0.115, 0.43], [0.045, 0.405], [0, 0.36]];
function leafGrid(seg = 28, lite = false) {
  const curve = new THREE.CatmullRomCurve3([...HALF, ...HALF.slice(1, -1).reverse().map((p) => [-p[0], p[1]])].map((p) => V3(p[0], p[1], 0)), true, 'centripetal');
  const O = curve.getSpacedPoints(seg), mid = V3(0, 0.25, 0), [rho, hh] = lite ? [[0, 0.8, 1, 0.8, 0], [0.02, 0.018, 0, -0.012, -0.015]] : [[0, 0.45, 0.85, 1, 0.85, 0.45, 0], [0.02, 0.02, 0.016, 0, -0.014, -0.016, -0.016]], N = rho.length - 1;
  const g = K.skinGrid(seg, N, (u, v) => { const j = Math.round(v * N), p = O[Math.round(u * seg) % seg], q = mid.clone().lerp(p, max(rho[j], 0.001)); q.z = hh[j] - 0.012 * exp(-((q.x / 0.018) ** 2)) * (j < N / 2 ? 1 : 0) * sstep(0.4, 0.32, q.y); return q; });
  return g;
}
const leafUV = (g) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.46 + 0.5, p.getY(i) / 0.46 + 0.03); return g; };
const remap = (g, fn) => { const o = g.clone(), p = o.attributes.position, v = V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = fn(v.x, v.y, v.z); p.setXYZ(i, q.x, q.y, q.z); } return K.smooth(o); };
// open ear: arches up and out, face to the front and a little to the sky
const EAR = { root: V3(0.172, 0.488, -0.04), a0: 0.9, a1: -0.42, sweep: 0.3, face: 0.34 };
const arch = (root, o, front, a0, a1, face, cup) => (a, b, h) => {
  let p = root.clone(); const n = 8, D = V3(); for (let i = 0; i < n; i++) { const th = mix(a0, a1, (i + 0.5) / n * b / LEAF_L); p.addScaledVector(o, cos(th) * b / n).addScaledVector(K.Y, sin(th) * b / n); }
  const th = mix(a0, a1, b / LEAF_L); D.copy(o).multiplyScalar(cos(th)).addScaledVector(K.Y, sin(th)); const q = o.clone().multiplyScalar(-sin(th)).addScaledVector(K.Y, cos(th));
  const N = front.clone().multiplyScalar(cos(face)).addScaledVector(q, sin(face)), A = D.clone().cross(N);
  return p.addScaledVector(A, a).addScaledVector(N, h + cup * a * a);
};
const earOpen = (s) => arch(V3(s * EAR.root.x, EAR.root.y, EAR.root.z), V3(s * cos(EAR.sweep), 0, -sin(EAR.sweep)), V3(s * sin(EAR.sweep), 0, cos(EAR.sweep)), EAR.a0, EAR.a1, EAR.face, 1.1);
// open tail: up behind the back like a sail, tip leaning forward
const TAIL = V3(0, 0.36, -0.245);
const tailOpen = (a, b, h) => { const n = 8, p = TAIL.clone(), T = (x) => mix(0.75, 1.9, x / LEAF_L); for (let i = 0; i < n; i++) { const th = T((i + 0.5) / n * b); p.z -= cos(th) * b / n * 1.22; p.y += sin(th) * b / n * 1.22; } const th = T(b), N = V3(0, -cos(th), -sin(th)); return p.add(V3(-a * 1.05, 0, 0)).addScaledVector(N, h - 0.9 * a * a); };
// wrapped: the same leaf laid exactly on the ball, starting at direction d and growing along t
const wrap = (d, t, off) => { d = V3(...d).normalize(); t = V3(...t); t.addScaledVector(d, -t.dot(d)).normalize(); const A = t.clone().cross(d); return (a, b, h) => { a *= 1.3; b *= 1.18; const l = hypot(a, b), w = l / R, q = d.clone().multiplyScalar(cos(w)); if (l > 1e-6) q.addScaledVector(A, sin(w) * a / l).addScaledVector(t, sin(w) * b / l); return q.multiplyScalar(R + off + h).add(C); }; };

// ---------- body clay
const BODY = [
  { t: 'ball', p: [0, 0.32, -0.005], r: [0.284, 0.268, 0.274], k: 0.05 },
  { t: 'ball', p: [0, 0.27, 0.2], r: [0.125, 0.085, 0.1], k: 0.09 },     // muzzle
  { t: 'ball', p: [0.15, 0.25, 0.12], r: [0.13, 0.11, 0.12], k: 0.08 },  // cheek
  ...FOOT.flatMap(([x, z]) => [{ t: 'limb', a: [x, 0.17, z], b: [x * 1.06, 0.07, z], r: [0.085, 0.07], k: 0.05 }, { t: 'ball', p: [x * 1.08, 0.05, z + 0.022], r: [0.079, 0.05, 0.09], k: 0.03 }]),
];
const headW = (x, y, z) => sstep(-0.16, 0.14, z * 0.9 + (y - 0.32) * 0.55);
const skinW = (x, y, z) => { const f = z > 0 ? 'F' : 'B', k = x < 0 ? 'L' : 'R', [lx, lz] = FOOT[z > 0 ? 0 : 1], d = hypot(abs(x) - lx * 1.05, z - lz - 0.01), l = sstep(0.2, 0.1, y) * sstep(0.16, 0.1, d), h = headW(x, y, z) * (1 - l); return { ['leg' + f + k]: l, head: h, body: 1 - l - h }; };
// skin picture: one half painted flat from the front and mirrored, so the cream patch and socks have one clean edge. Everything
// behind the middle reads the plain strip at the right-hand side, which has the socks but no patch
const PW = 0.7, bodyUV = (g) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) < 0.03 ? 0.985 : clamp(abs(p.getX(i)) / PW * 2 + 0.02, 0.02, 0.98), (p.getY(i) + 0.03) / PW); return g; };

// ---------- face: one picture with four squares: left eye, right eye / mouth, blush. A new picture per mood
const EYES = { open: 0, shut: 1, happy: 2, cross: 3, dizzy: 4, wide: 5 };
function facePic(c, eyes, mouth) {
  const ink = '#1d1a2e';
  return K.paint(256, 256, (g) => {
    const cell = (cx, cy, fn) => { g.save(); g.beginPath(); g.rect(cx * 128, cy * 128, 128, 128); g.clip(); g.translate(cx * 128 + 64, cy * 128 + 64); g.scale(60, -60); g.lineCap = g.lineJoin = 'round'; fn(); g.restore(); };
    for (const s of [-1, 1]) cell(s < 0 ? 0 : 1, 0, () => {
      if (eyes === 'squeeze') { K.line(g, [[-s * 0.5, 0.42], [s * 0.4, 0], [-s * 0.5, -0.42]].map((p) => [-p[0], p[1]]), ink, 0.2); return; }
      K.eye(g, { s, mode: EYES[eyes], w: 0.72, h: 0.94, pupil: 0.76, iris: ink, lidC: c.mid });
      if (eyes === 'open' || eyes === 'wide') { g.fillStyle = '#ffffff'; K.oval(g, -0.2, -0.42, 0.09, 0.09, '#ffffff'); }
    });
    cell(0, 1, () => {
      if (mouth === 'smile') { K.poly(g, [[0.04, -0.06], [0.34, 0], [0.33, -0.36, 0.19, -0.37], [0.03, -0.37, 0.04, -0.06]], '#ffffff'); K.line(g, [[-0.66, 0.26], [0, -0.42, 0.66, 0.26]], ink, 0.12); }
      if (mouth === 'laugh') { K.poly(g, [[-0.62, 0.35], [0, 0.18, 0.62, 0.35], [0.55, -0.72, 0, -0.75], [-0.55, -0.72, -0.62, 0.35]], ink); g.save(); g.clip(); K.oval(g, 0, -0.75, 0.42, 0.36, '#ff7f96'); g.restore(); }
      if (mouth === 'grit') { K.line(g, [[-0.5, -0.12], [-0.25, 0.22, 0, 0.02], [0.25, -0.18, 0.5, 0.12]], ink, 0.14); }
      if (mouth === 'oh') { K.oval(g, 0, -0.12, 0.24, 0.32, ink); }
      if (mouth === 'sad') { K.line(g, [[-0.4, -0.25], [0, 0.3, 0.4, -0.25]], ink, 0.14); }
      if (mouth === 'small') { K.line(g, [[-0.24, 0.05], [0, -0.2, 0.24, 0.05]], ink, 0.13); }
    });
    cell(1, 1, () => K.oval(g, 0, 0, 0.95, 0.8, c.blush));
  });
}

function build(opts = {}) {
  const c = LOOK[opts.look] || LOOK.normal, M = new K.Model('tumblet');
  const J = (n, p, at = V3(), from = V3()) => M.joint(n, p, [at.x - from.x, at.y - from.y, at.z - from.z]), low = V3(0, 0.08, 0);
  J('ground'); J('hop', 'ground', V3()); J('spin', 'hop', C); J('body', 'spin', low, C); J('head', 'body', C, low);
  M.each((s, k) => { const r = V3(s * EAR.root.x, EAR.root.y, EAR.root.z), m = earOpen(s)(0, 0.19, 0); J('ear' + k, 'head', r, C); J('ear' + k + '2', 'ear' + k, m, r); });
  J('tail', 'body', TAIL, low); J('tail2', 'tail', tailOpen(0, 0.2, 0), TAIL);
  for (const [n, [x, z]] of [['F', FOOT[0]], ['B', FOOT[1]]]) M.each((s, k) => J('leg' + n + k, 'spin', V3(s * x, 0.16, z), C));
  CLOVERS.forEach(([x, z], i) => J('clover' + i, 'ground', V3(x, 0, z)));

  // --- skin
  const clay = K.sculpt(BODY, { res: 16, mirror: true }), cp = clay.attributes.position; for (let i = 0; i < cp.count; i++) if (cp.getY(i) < 0) cp.setY(i, 0); // flat soles
  const skin = bodyUV(clay.clone());
  K.shadeBelow(skin, 0.04, 0.26, 0.84);
  const nose = K.place(K.ball(0.036, 0.026, 0.025, 12), { p: [0, 0.315, 0.3] }), nc = new THREE.Color(c.nose), cr = new THREE.Color(c.cream);
  K.tint(nose, () => [nc.r / cr.r, nc.g / cr.g, nc.b / cr.b]); for (let i = 0; i < nose.attributes.uv.count; i++) nose.attributes.uv.setXY(i, 0.03, 0.3 / PW);
  const skinPic = K.paint(256, 256, (g, W) => {
    g.translate(W * 0.02, W); g.scale(W / PW * 2, -W / PW); g.translate(0, 0.03);
    const q = g.createLinearGradient(0, 0.1, 0, 0.6); q.addColorStop(0, c.mid); q.addColorStop(0.5, c.mid); q.addColorStop(1, c.hi); g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
    g.fillStyle = c.paw; g.fillRect(-1, -1, 2, 1.074);
    const l = [[0, 0.348], [0.045, 0.368], [0.1, 0.368], [0.148, 0.335], [0.166, 0.275], [0.15, 0.21], [0.1, 0.16], [0, 0.145]]; K.poly(g, new THREE.CatmullRomCurve3([...l, ...l.slice(1, -1).reverse().map((p) => [-p[0], p[1]])].map((p) => V3(p[0], p[1], 0)), true, 'centripetal').getPoints(80).map((p) => [p.x, p.y]), c.cream);
  });
  // the ball shape: skin and face pressed onto one smooth sphere, legs and all. Grows with M.puff
  const toBall = (g, keep, up) => { const p = g.attributes.position, n = g.attributes.normal, a = [], b = [], d = V3(), q = V3(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); if (i >= keep) { a.push(q.x, q.y, q.z - 0.024); b.push(n.getX(i), n.getY(i), n.getZ(i)); continue; } d.copy(q).sub(C).normalize(); q.copy(C).addScaledVector(d, R - 0.01 + up); a.push(q.x, q.y, q.z); b.push(d.x, d.y, d.z); } g.morphAttributes.position = [new THREE.Float32BufferAttribute(a, 3)]; g.morphAttributes.normal = [new THREE.Float32BufferAttribute(b, 3)]; return g; };
  M.puff = []; const round = (m) => { m.updateMorphTargets(); m.morphTargetInfluences = [0]; M.puff.push(m); };
  round(M.skin(toBall(K.merge([skin, nose]), skin.attributes.position.count, 0), K.mat('#ffffff', { finish: 'skin', map: skinPic }), JN, { name: 'skin', weight: skinW }));

  // --- leaves: ears, tail, and the little clovers it leaves behind
  const flat = leafUV(leafGrid()), open = [], ears = [], tail = [], w = [], put = (o, a, b, fn) => { open.push(o); ears.push(a); tail.push(b); const p = flat.attributes.position; for (let i = 0; i < o.attributes.position.count; i++) w.push(fn(i < p.count ? p.getY(i) : 0)); };
  for (const [s, k] of [[-1, 'L'], [1, 'R']]) { const o = remap(flat, earOpen(s)); put(o, remap(flat, wrap([s * 0.62, 0.72, -0.05], [s * 0.3, -1, -0.02], 0.01)), o, (y) => { const f = sstep(0.08, 0.3, y); return { ['ear' + k]: 1 - f, ['ear' + k + '2']: f }; }); }
  const tl = remap(flat, tailOpen); put(tl, tl, remap(flat, wrap([0, -0.12, -1], [0, 1, 0], 0.022)), (y) => { const f = sstep(0.08, 0.32, y); return { tail: 1 - f, tail2: f }; });
  const lil = leafUV(leafGrid(10, true));
  CLOVERS.forEach(([x, z, s, turn], i) => {
    const h = 0.12 * s, st = K.tube([V3(x, 0, z), V3(x + 0.01, h * 0.5, z), V3(x, h, z)], 0.008, 0.008, { seg: 5, rings: 3 }); for (let q = 0; q < st.attributes.uv.count; q++) st.attributes.uv.setXY(q, 0.5, 0.06);
    const n = (o) => put(o, o, o, () => ({ ['clover' + i]: 1 })); n(st);
    for (let q = 0; q < 3; q++) n(remap(lil, (a, b, u) => { const e = turn + q * TAU / 3, k = 0.5 * s; return V3(x + (sin(e) * b + cos(e) * a) * k, h + b * k * 0.35 + u * k, z + (cos(e) * b - sin(e) * a) * k); }));
  });
  const leaves = K.merge(open), E = K.merge(ears), T = K.merge(tail);
  leaves.morphAttributes.position = [E.attributes.position, T.attributes.position]; leaves.morphAttributes.normal = [E.attributes.normal, T.attributes.normal];
  const leafPic = K.paint(128, 128, (g, W) => {
    g.translate(W / 2, W * 0.97); g.scale(W / 0.46, -W / 0.46); const q = g.createLinearGradient(0, 0, 0, 0.42); q.addColorStop(0, c.leafLo); q.addColorStop(0.75, c.leaf); g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
    g.lineCap = g.lineJoin = 'round'; K.line(g, [[-0.125, 0.19], [-0.115, 0.3, 0, 0.225], [0.115, 0.3, 0.125, 0.19]], c.band, 0.04);
  });
  let vi = 0; M.leaves = M.skin(leaves, K.mat('#ffffff', { finish: 'skin', map: leafPic, rim: 0.12 }), JN, { name: 'leaves', weight: () => w[vi++] }); M.leaves.updateMorphTargets(); M.leaves.morphTargetInfluences = [0, 0];

  // --- face
  const cells = (g, x, y) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i)) / 2, (1 - y + uv.getY(i)) / 2); return g; }, F = [];
  for (const s of [-1, 1]) {
    F.push(cells(K.decal(clay, { from: [s * 0.265, 0.425, 0.6], dir: [s * -0.36, -0.08, -1], w: 0.16, h: 0.16, nx: 5, ny: 5, lift: 0.003 }), s < 0 ? 0 : 1, 0));
    F.push(cells(K.decal(clay, { from: [s * 0.52, 0.29, 0.5], dir: [s * -0.85, -0.03, -1], w: 0.085, h: 0.066, nx: 3, ny: 2, lift: 0.003 }), 1, 1));
  }
  F.push(cells(K.decal(clay, { from: [0, 0.25, 0.6], dir: [0, 0, -1], w: 0.15, h: 0.12, nx: 6, ny: 4, lift: 0.003 }), 0, 1));
  M.pics = {}; M.face = (e, m) => (M.pics[e + m] ??= facePic(c, e, m)); M.faceMat = K.stickerMat(M.face('open', 'smile'));
  round(M.skin(toBall(K.merge(F), 1e9, 0.003), M.faceMat, JN, { name: 'face', weight: (x, y, z) => ({ head: headW(x, y, z), body: 1 - headW(x, y, z) }) }));
  M.socket('top', 'body', [0, 0.5, 0]);
  const g = M.J.ground; g.scale.setScalar(SIZE); g.userData.rest.s.copy(g.scale); // grown last, so all numbers above stay in modelling size
  return M.bake();
}

// ---------- motion. A pose is a short list of numbers; apply() turns it into joints
const REST = () => ({ x: 0, y: 0, z: 0, spin: 0, yaw: 0, roll: 0, pitch: 0, sink: 0, sq: 0, nod: 0, look: 0, cock: 0, ball: 0, earWrap: 0, tailWrap: 0, tuck: 0, earL: 0, earR: 0, tip: 0, earF: 0, tail: 0, tailTip: 0, wag: 0, eyes: 'open', mouth: 'smile', legs: [[0, 0], [0, 0], [0, 0], [0, 0]], clover: 0 });
const LEGS = ['legFL', 'legFR', 'legBL', 'legBR'];
function apply(M, P) {
  const J = M.rest(), b = clamp(P.ball, 0, 1), tuck = P.tuck * (1 - b); for (const m of M.puff) m.morphTargetInfluences[0] = b;
  J.hop.position.set(P.x, P.y - b * (C.y - R - 0.025), P.z); J.hop.rotation.set(0, P.yaw, 0);
  J.spin.rotation.set(P.spin + P.pitch, 0, P.roll);
  const sq = P.sq < 0 ? P.sq * 0.6 : P.sq, w = 1 + sq * 0.5; J.body.position.y -= P.sink; J.body.scale.set(w, 1 - sq, w); J.body.rotation.x = 0;
  J.head.rotation.set(P.nod, P.look, P.cock, 'YXZ');
  M.leaves.morphTargetInfluences[0] = clamp(max(b, P.earWrap), 0, 1); M.leaves.morphTargetInfluences[1] = clamp(max(b, P.tailWrap), 0, 1);
  const fe = 1 - M.leaves.morphTargetInfluences[0], ft = 1 - M.leaves.morphTargetInfluences[1];
  for (const [k, s] of [['L', -1], ['R', 1]]) { const a = P['ear' + k] * fe; J['ear' + k].rotation.set(0, -s * P.earF * fe, s * a); J['ear' + k + '2'].rotation.set(0, -s * P.earF * 0.7 * fe, s * (a * 0.6 + P.tip * fe)); }
  J.tail.rotation.set(P.tail * ft, 0, P.wag * ft); J.tail2.rotation.set((P.tail * 0.4 + P.tailTip) * ft, 0, P.wag * 0.6 * ft);
  LEGS.forEach((n, i) => { const L = J[n], [sw, up] = P.legs[i]; L.rotation.x = sw * (1 - b); L.position.y += up * (1 - b) + tuck * 0.15; L.position.x *= 1 - tuck * 0.5; L.position.z *= 1 - tuck * 0.5; L.scale.setScalar(1 - tuck * 0.85); });
  CLOVERS.forEach((_, i) => { const q = clamp(P.clover * 1.5 - i * 0.25, 0, 1), k = q <= 0 ? 0.0001 : q * (1 + 0.5 * sin(q * PI)); J['clover' + i].scale.setScalar(k); });
  M.faceMat.map = M.face(P.eyes, P.mouth);
}
const hump = (u, a, b) => sin(clamp((u - a) / (b - a), 0, 1) * PI) ** 2;
const gate = (u, a, b, c, d) => sstep(a, b, u) * (1 - sstep(c, d, u));
const jig = (u, hz, dp) => (u < 0 ? 0 : sstep(0, 0.06, u) * K.jelly(max(0, u - 0.05), hz, dp));

function pose(t, anim) {
  const P = REST(), br = sin(t * 2.6);
  if (anim === 'walk') { // a bustling trot, ears rowing a beat behind
    const T = 0.52, u = t / T, bob = abs(sin(u * PI)), late = sin(u * TAU - 1.2);
    P.y = bob * 0.035; P.sq = 0.05 - bob * 0.08; P.roll = sin(u * PI) * 0.09; P.pitch = 0.05; P.nod = -0.05 + late * 0.03;
    LEGS.forEach((_, i) => { const f = u * 0.5 + (i === 0 || i === 3 ? 0 : 0.5), s = sin(f * TAU), k = cos(f * TAU); P.legs[i] = [-s * 0.6, max(0, k) * 0.05 - P.y]; });
    P.earL = P.earR = late * 0.28 + 0.08; P.tip = sin(u * TAU - 2.1) * 0.25; P.tail = -0.12 + late * 0.1; P.tailTip = sin(u * TAU - 2.2) * 0.14; P.wag = sin(u * PI) * 0.22;
    P.eyes = (t % 3.1) < 0.12 ? 'shut' : 'open';
  } else if (anim === 'roll') { // steady rolling: 1.86 m of ground for every turn
    const u = t / 0.62; P.ball = 1; P.spin = u * TAU; P.y = 0.02 * abs(sin(u * TAU)); P.roll = 0; P.eyes = 'happy'; P.mouth = 'laugh';
  } else if (anim === 'happy') { // crouch, somersault in the air, land with a wobble, clover pops up
    const T = 2.4, u = t % T, load = gate(u, 0.02, 0.26, 0.32, 0.4), a = clamp((u - 0.34) / 0.62, 0, 1), up = 4 * a * (1 - a), q = jig(u - 0.96, 3.2, 4.5);
    P.sq = load * 0.24 + q * 0.26 - gate(u, 0.33, 0.4, 0.45, 0.6) * 0.14; P.sink = load * 0.06 + max(0, q) * 0.05; P.y = up * 0.62; P.spin = K.ease(clamp((a - 0.12) / 0.76, 0, 1)) * TAU;
    P.ball = gate(a, 0.12, 0.32, 0.66, 0.88); P.tuck = gate(a, 0, 0.2, 0.8, 1) * 0.5;
    const cl = gate(u, 1.15, 1.3, 2.1, 2.35), f = sin((u - 1.15) * TAU * 3.2); P.earL = P.earR = -load * 0.5 + q * 0.5 + cl * (0.25 + f * 0.35); P.tip = -load * 0.3 + q * 0.5 + cl * f * 0.3; P.wag = cl * sin((u - 1.15) * TAU * 3.2) * 0.35; P.roll = cl * sin((u - 1.15) * TAU * 1.6) * 0.07;
    P.tail = q * 0.3 + load * 0.3; P.nod = load * 0.12 - cl * 0.14; P.eyes = load > 0.4 ? 'open' : 'happy'; P.mouth = u < 0.42 ? 'smile' : 'laugh'; P.clover = gate(u, 1.0, 1.28, 2.05, 2.35);
  } else if (anim === 'attack') { // rears back, tips over its own nose, bowls forward, bumps, springs home, shakes it off
    const T = 2.6, u = t % T, back = gate(u, 0, 0.32, 0.4, 0.52), roll = clamp((u - 0.42) / 0.72, 0, 1), hit = 1.14, home = clamp((u - hit) / 0.42, 0, 1), q = jig(u - hit - 0.42, 3.2, 4.6), sh = gate(u, 1.72, 1.8, 2.12, 2.24);
    P.ball = gate(u, 0.4, 0.56, hit + 0.12, hit + 0.34); P.z = -back * 0.13 + 0.6 * roll * roll * (1 - K.ease(home)); P.spin = -back * 0.2 + (roll * roll * 2 + (roll >= 1 ? home * -1 : 0)) * TAU; if (home >= 1) P.spin = 0;
    P.y = back * 0.025 + hump(u, 0.42, 0.62) * 0.16 + 4 * home * (1 - home) * 0.36; P.sq = back * 0.12 + jig(u - hit, 5, 9) * 0.22 * (1 - home) + q * 0.26; P.sink = back * 0.04 + max(0, q) * 0.05;
    LEGS.forEach((_, i) => { P.legs[i] = i < 2 ? [-back * 0.5, back * 0.04] : [back * 0.2, 0]; });
    P.earL = back * 0.6 + q * 0.5; P.earR = P.earL; const f = sin((u - 1.72) * TAU * 7) * sh; P.look = f * 0.3; P.earL += f * 0.5; P.earR -= f * 0.5; P.tip = q * 0.5; P.wag = f * 0.4; P.tail = q * 0.3 - back * 0.2;
    P.eyes = u < 0.5 ? 'cross' : home < 1 ? 'squeeze' : u < 2.14 ? 'squeeze' : 'open'; P.mouth = u < 1.6 ? 'grit' : 'smile'; P.clover = gate(u, 1.58, 1.85, 2.3, 2.55);
  } else if (anim === 'hurt') {
    const T = 1.5, u = t % T, k = gate(u, 0, 0.07, 0.35, 0.8), r = jig(u, 4, 4);
    P.z = -k * 0.16; P.y = hump(u, 0, 0.3) * 0.1 + k * 0.035; P.pitch = -k * 0.32; P.sq = r * 0.2; P.earL = P.earR = -k * 1.0 + jig(u - 0.3, 3, 4) * 0.2; P.tip = -k * 0.5; P.earF = -k * 0.1; P.look = sin(u * 40) * 0.16 * k; P.tail = -k * 0.3; P.wag = r * 0.2;
    LEGS.forEach((_, i) => { P.legs[i] = [i < 2 ? -k * 0.7 : k * 0.3, 0]; }); P.eyes = u < 0.75 ? 'squeeze' : 'open'; P.mouth = u < 0.75 ? 'oh' : 'sad';
  } else if (anim === 'faint') { // sways, rolls onto its back, leaves fall open; rocks to a stop
    const T = 4.4, u = t % T, sway = gate(u, 0, 0.2, 0.7, 0.9), f = K.ease(clamp((u - 0.75) / 0.5, 0, 1)), up = K.ease(clamp((u - 3.95) / 0.4, 0, 1)), d = f * (1 - up), rock = u > 1.2 ? sin((u - 1.2) * 7) * exp(-(u - 1.2) * 1.9) * 0.3 : 0;
    P.roll = sin(u * 9) * 0.13 * sway + d * (PI * 0.84) + rock * d; P.y = -d * 0.03 + hump(u, 0.75, 1.25) * 0.05 + hump(u, 3.95, 4.35) * 0.16; P.tailWrap = d; P.earWrap = max(gate(u, 0.7, 0.86, 1.14, 1.42), gate(u, 3.86, 4.0, 4.24, 4.38)); P.earL = -sway * 0.7 - d * 1.35; P.earR = -sway * 0.7 - d * 0.6; P.tip = -sway * 0.3 + d * 0.2; P.sq = jig(u - 1.22, 3, 4) * 0.14;
    LEGS.forEach((_, i) => { P.legs[i] = [d * (i < 2 ? -0.35 : 0.35) + d * sin(u * 5 + i * 2) * 0.12 * exp(-max(0, u - 1.3) * 1.4), 0]; }); P.eyes = u < 4.1 ? 'dizzy' : 'open'; P.mouth = u < 4.1 ? 'oh' : 'small';
  } else if (anim === 'sleep') { // sits down and pulls its ears over itself like a blanket
    const b = sin(t * 1.5); P.tuck = 0.95; P.sink = 0.062; P.sq = 0.06 - b * 0.025; P.earWrap = 0.97 + b * 0.02; P.tailWrap = 0.97 + b * 0.02; P.nod = 0.14 + b * 0.025; P.eyes = 'shut'; P.mouth = 'small';
  } else if (anim === 'bounced') {
    const u = t % 1.6, end = 1 - sstep(1.25, 1.58, u), q = jig(u, 2.6, 2.8) * end, e = jig(u - 0.07, 2.6, 2.4) * end, f = jig(u - 0.13, 2.8, 2.2) * end;
    P.sq = q * 0.4; P.sink = max(0, q) * 0.07; LEGS.forEach((_, i) => { P.legs[i] = [(i < 2 ? -1 : 1) * max(0, q) * 0.7, 0]; }); P.earL = P.earR = e * 0.95; P.tip = f * 0.9; P.tail = -e * 0.5; P.tailTip = -f * 0.5; P.nod = -e * 0.1; P.eyes = u < 0.26 ? 'squeeze' : u < 0.62 ? 'wide' : u < 1.4 ? 'happy' : 'open'; P.mouth = u < 0.62 ? 'oh' : u < 1.4 ? 'laugh' : 'smile';
  } else { // idle: breathes, looks about, and once in a while nearly topples over and catches itself with its ears
    const T = 6, u = t % T, s = t * TAU / T, tp = gate(u, 3.2, 3.75, 3.95, 4.15), j = jig(u - 4.02, 2.6, 3);
    P.sq = -br * 0.014 + j * 0.08; P.look = sin(s) * 0.22 * (1 - tp); P.cock = -sin(s) * 0.05; P.nod = br * 0.015; P.roll = tp * 0.34 - j * 0.12; P.y = tp * 0.045;
    P.earL = br * 0.05 - tp * 0.5 + j * 0.3; P.earR = br * 0.05 + tp * 0.7 + j * 0.3 + hump(u, 1.2, 1.45) * 0.35; P.tip = sin(t * 2.6 - 0.9) * 0.08 + j * 0.3; P.wag = sin(s * 4) * 0.1 + tp * 0.4; P.tailTip = sin(t * 2.6 - 1) * 0.05;
    P.legs[0] = [tp * 0.5, tp * 0.0]; P.legs[2] = [-tp * 0.5, tp * 0.0]; P.eyes = tp > 0.25 ? 'wide' : (u > 1.9 && u < 2.03) || (u > 5.3 && u < 5.42) ? 'shut' : 'open'; P.mouth = tp > 0.25 ? 'oh' : 'smile';
  }
  return P;
}

export default {
  id: 'pet_tumblet', label: 'Tumblet', family: 'Pets', old: 'pet_tumblet',
  blurb: 'Still a small, round, green creature with leaf ears. Now its two ears and its tail are the three heart-shaped leaves of a clover, and when it tumbles they fold shut around it and turn it into a ball.',
  build, anims: ['idle', 'walk', 'roll', 'happy', 'attack', 'hurt', 'faint', 'sleep', 'bounced'], animate: (g, t, { anim = 'idle' } = {}) => apply(g.userData.model, pose(t, anim)),
  variants: [{ label: 'Green', opts: {} }, { label: 'Shimmer (rare colours)', opts: { look: 'shimmer' } }],
  hitbox: [
    { type: 'cylinder', size: [0.33, 0.68], bouncy: true, note: 'round body and feet: the soft landing' },
    { type: 'box', size: [0.34, 0.44, 0.24], pos: [-0.4, 0.56, -0.13], sensor: true, note: 'ear leaf: bends out of the way' },
    { type: 'box', size: [0.34, 0.44, 0.24], pos: [0.4, 0.56, -0.13], sensor: true, note: 'ear leaf: bends out of the way' },
    { type: 'box', size: [0.46, 0.56, 0.2], pos: [0, 0.42, -0.41], sensor: true, note: 'tail leaf: bends out of the way' },
  ],
  bounce: 'Tumblet flattens like a cushion with its legs splayed and its eyes squeezed shut. Its ears and tail whip down a moment later and keep flapping while it springs back up, wide-eyed, then laughing.',
  notes: 'All movement comes from pose(t, anim), a short list of plain numbers that apply() turns into joints. "ball" 0 to 1 folds it up: the leaves are one mesh with two extra shapes (0 = ears wrapped round the ball, 1 = tail wrapped), and the skin and face have one that presses them, legs and all, into a smooth ball. Turn the ball with "spin". For real rolling, use anim roll and turn it once for every 2.2 m of ground. Walk covers about 0.4 m a second at normal speed, so play it faster to keep up with Pip, or switch to roll when it falls behind. The forward dash in attack and the jump in happy are only for show: move the pet from code if the game does that itself. hurt, attack and happy loop here, so play them once (hurt 1.5 s, attack 2.6 s, happy 2.4 s); for faint, hold at about 3 s. The three small clovers it leaves when a roll ends are joints clover0 to clover2, size 0 until used. Recolour through opts.look (normal, shimmer); all colours are in LOOK at the top. Socket: top (for a mark or a hat).',
};
