// Ramrod: a battering ram with a worried face. All the weight is at the front: a deep woolly chest, a low head and two big
// horns, on short sturdy legs. The fleece is one cloud of eight big round puffs, the horns have four broad ridges.
import * as K from '../kit.js';
const { V3, clamp, sstep, mix, ease, TAU, THREE } = K;
const WOOL = '#fffaf0', WOOL_SHADE = '#e2d6e6', SKIN = '#6a4fa0', SKIN_DARK = '#4a3782', MUZZLE = '#a98fd4', HORN = '#ffc526', HORN_SHADE = '#d98a1c', HOOF = '#2f2250', INK = '#241838';

// ---------- pictures
// the hide of the head: violet, with a pale muzzle
const hideTex = () => K.paint(128, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, SKIN], [1, SKIN_DARK]]);
  g.fillStyle = MUZZLE; g.beginPath(); g.moveTo(0, h * 0.84); g.bezierCurveTo(w * 0.3, h * 0.84, w * 0.36, h * 0.64, w * 0.5, h * 0.64); g.bezierCurveTo(w * 0.64, h * 0.64, w * 0.7, h * 0.84, w, h * 0.84); g.lineTo(w, h); g.lineTo(0, h); g.fill();
});
// the face: Wobbler's eyes, the original's worried brows, two nostrils and an unsure mouth
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(256, (g) => {
  const roll = mode.startsWith('roll') ? +mode.slice(4) / 6 * TAU : null;
  for (const s of [-1, 1]) {
    const x = s * 0.39, y = 0.08, rx = 0.3, ry = 0.38;
    const wide = mode === 'wide' ? 1.1 : 1; if (mode === 'shut') K.line(g, [[x - 0.22, y], [x, y - 0.18, x + 0.22, y]], INK, 0.08);
    else if (mode === 'squeeze' || (mode === 'peek' && s < 0)) K.line(g, [[x + s * 0.2, y + 0.18], [x - s * 0.18, y], [x + s * 0.2, y - 0.18]], INK, 0.09);
    else {
      K.oval(g, x, y, rx * wide, ry * wide, '#ffffff'); const px = roll === null ? x - s * 0.05 : x + Math.cos(roll * s) * 0.12, py = roll === null ? y - 0.03 : y + Math.sin(roll * s) * 0.14, k = roll === null ? 1 : 0.8;
      K.oval(g, px, py, 0.17 * k, 0.24 * k, INK); K.oval(g, px + 0.06, py + 0.1, 0.055, 0.075, '#ffffff');
    }
    K.poly(g, [[s * 0.12, 0.66], [s * 0.18, 0.8, s * 0.42, 0.68], [s * 0.7, 0.55, s * 0.78, 0.34], [s * 0.58, 0.47, s * 0.4, 0.51], [s * 0.16, 0.53, s * 0.12, 0.66]], INK);
  }
  for (const s of [-1, 1]) K.oval(g, s * 0.13, -0.52, 0.05, 0.075, INK, -s * 0.4);
  if (roll !== null) K.oval(g, 0, -0.78, 0.09, 0.08, INK);
  else K.line(g, [[-0.19, -0.93], [-0.1, -0.82, 0, -0.89], [0.1, -0.96, 0.19, -0.85]], INK, 0.065);
}, 0.9);

// ---------- fleece
// every puff is an ellipsoid [x, y, z, rx, ry, rz]; x != 0 is copied to the other side. Where two meet there is one clean valley
const PUFFS = [
  [0, 0.66, -0.22, 0.38, 0.31, 0.5], // the body inside, seen only from below
  [0, 0.89, 0.0, 0.34, 0.295, 0.31], [0, 0.85, -0.38, 0.33, 0.27, 0.36], // withers and back
  [0.22, 0.71, -0.05, 0.28, 0.31, 0.35], [0.18, 0.68, -0.5, 0.26, 0.28, 0.29], // shoulders and flanks
  [0, 0.65, -0.65, 0.22, 0.24, 0.22], [0, 0.64, 0.17, 0.27, 0.28, 0.22], // rump and breast
].flatMap((e) => (e[0] ? [e, [-e[0], ...e.slice(1)]] : [e]));
const CALM = 0.4; // how much the light follows the whole body instead of each puff
const HAIR = 0.1; // the fleece picture is this many metres wide: a thin shaded line on the left, plain wool on the right, everything darker towards the belly
const woolTex = () => { const t = K.paint(64, 32, (g, w, h) => { const a = new THREE.Color(WOOL_SHADE), b = new THREE.Color(WOOL); for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { g.fillStyle = '#' + a.clone().lerp(b, sstep(0.04, 0.28, x / w) * sstep(0, 1, 1 - y / (h - 1))).getHexString(); g.fillRect(x, y, 1, 1); } }); t.wrapS = THREE.ClampToEdgeWrapping; return t; };
// The fleece is ONE closed skin: a fine ball is blown outward from the middle of the body until it reaches the outermost puff. A triangle
// that touches two or three puffs is cut exactly along the valley between them, so there is no crack, no overlap and a clean line
function fleece(coat) {
  const L = PUFFS.map(([x, y, z, a, b, c]) => [V3(x, y, z), V3(a, b, c).multiplyScalar(coat)]), P = [], N = [], T = [], I = [], known = new Map(), v = V3();
  const from = (d) => V3(0, 0.68, -0.25 + 0.2 * d.z), grad = (p, [c, r]) => v.copy(p).sub(c).divide(r).divide(r).clone().normalize();
  const out = (d, i) => { const [c, r] = L[i], o = from(d).sub(c).divide(r), e = d.clone().divide(r), a = e.dot(e), b = o.dot(e), q = b * b - a * (o.dot(o) - 1); return q < 0 ? -1 : (Math.sqrt(q) - b) / a; }; // how far this way until puff i ends
  const reach = (d) => { let far = -1, who = 0; L.forEach((_, i) => { const q = out(d, i); if (q > far) { far = q; who = i; } }); return [far, who]; };
  const point = (d) => { const [far, who] = reach(d); return { d, who, p: from(d).addScaledVector(d, far) }; };
  const cut = (A, B) => { const key = A.id < B.id ? A.id + ',' + B.id : B.id + ',' + A.id; if (!known.has(key)) { if (A.id > B.id) [A, B] = [B, A]; let lo = 0, hi = 1; const at = (t) => A.d.clone().lerp(B.d, t).normalize(); for (let n = 0; n < 24; n++) { const t = (lo + hi) / 2, d = at(t); if (out(d, A.who) > out(d, B.who)) lo = t; else hi = t; } known.set(key, { ...point(at(lo)), valley: true }); } return known.get(key); };
  const put = ({ p, valley }, who) => { // one corner, lit and painted as part of puff `who`
    const n = grad(p, L[who]); let line = 9; if (valley) line = 0; else L.forEach((q, i) => { if (i === who) return; const k = v.copy(p).sub(q[0]).divide(q[1]).length(), m = grad(p, q), slope = v.copy(p).sub(q[0]).divide(q[1]).divide(q[1]).length() / k; line = Math.min(line, Math.max(0, (k - 1) / slope / Math.max(0.3, Math.sqrt(1 - Math.min(1, n.dot(m) ** 2))))); });
    n.lerp(v.set(p.x, p.y - 0.62, p.z - clamp(p.z, -0.45, 0)).normalize(), CALM).normalize(); // light falls over the fleece as one form
    P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); T.push(line / HAIR, (p.y - 0.3) / 0.32); return P.length / 3 - 1;
  };
  const tri = (who, ...c) => I.push(...c.map((q) => (q.on ||= {})[who] ??= put(q, who)));
  const ball = K.weld(new THREE.IcosahedronGeometry(1, 8).deleteAttribute('uv').deleteAttribute('normal')), B = ball.attributes.position, V = [], G = ball.index.array;
  for (let i = 0; i < B.count; i++) { const d = V3().fromBufferAttribute(B, i).normalize(); V.push(V.find((q) => q.d.distanceToSquared(d) < 1e-6) || { ...point(d), id: i }); } // one corner, one point: a twin a hair away would leave a dotted crack
  for (let t = 0; t < G.length; t += 3) {
    let [a, b, c] = [V[G[t]], V[G[t + 1]], V[G[t + 2]]]; if (a.who === b.who && b.who === c.who) { tri(a.who, a, b, c); continue; }
    if (a.who !== b.who && b.who !== c.who && c.who !== a.who) { // three puffs meet
      const ab = cut(a, b), bc = cut(b, c), ca = cut(c, a), m = { ...point(ab.d.clone().add(bc.d).add(ca.d).normalize()), valley: true };
      for (const [q, x, y] of [[a, ab, ca], [b, bc, ab], [c, ca, bc]]) { tri(q.who, q, x, m); tri(q.who, q, m, y); } continue;
    }
    while (b.who !== c.who) [a, b, c] = [b, c, a]; const p = cut(a, b), q = cut(a, c); tri(a.who, a, p, q); tri(b.who, p, b, c); tri(b.who, p, c, q);
  }
  const g = new THREE.BufferGeometry(); for (const [n, l, s] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, s)); g.setIndex(I); return g;
}
// tie every point of a shape to joints: fn(x, y, z) -> [[joint number, weight], ...]
const bind = (g, fn) => { const P = g.attributes.position, I = [], W = []; for (let i = 0; i < P.count; i++) { const w = typeof fn === 'number' ? [[fn, 1]] : fn(P.getX(i), P.getY(i), P.getZ(i)); for (let c = 0; c < 4; c++) { I.push(w[c]?.[0] ?? 0); W.push(w[c]?.[1] ?? 0); } } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return g; };

// ---------- layout. Everything is modelled in place, standing still; joints bend it
const KEYS = ['FL', 'FR', 'BL', 'BR'], FOOT = { FL: [-0.25, 0.09], FR: [0.25, 0.09], BL: [-0.21, -0.52], BR: [0.21, -0.52] }, HIP = 0.45, THIGH = 0.2, SHIN = 0.16, ANKLE = 0.09, STAND = 0.001;
const HEAD = [0, 0.8, 0.4], RUMP = [0, 0.66, -0.25], TAIL = [0, 0.78, -0.84], TILT = -0.4, EAR = [0.15, -0.13, 0.15], SKULL = [0, -0.06, 0.25];
const JOINTS = ['body', 'rump', 'head', 'tail', 'earL', 'earR', ...KEYS.flatMap((k) => ['leg' + k, 'shin' + k, 'hoof' + k])], JN = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
const cache = {};
function shapes(coat = 1) { // coat: how deep the wool is
  if (cache['wool' + coat]) return cache;
  const spine = (x, y, z) => { const r = 1 - sstep(-0.5, 0.05, z); return [[JN.body, 1 - r], [JN.rump, r]]; }, plain = (g) => { const T = g.attributes.uv; for (let i = 0; i < T.count; i++) T.setXY(i, 5, 1); return g; }; // the plain wool corner of the picture
  const top = plain(K.place(K.loft([[-0.13, 0.005, 0.005], [-0.11, 0.09, 0.1], [-0.06, 0.142, 0.158], [0.02, 0.144, 0.162], [0.07, 0.112, 0.126], [0.095, 0.06, 0.067], [0.102, 0.005, 0.005]], { seg: 30, rings: 10 }), { p: [0, HEAD[1] + 0.235, HEAD[2] + 0.14], r: [0.25, 0, 0] })), tail = plain(K.place(K.ball(0.08, 0.09, 0.12, 16), { p: [0, TAIL[1] - 0.05, TAIL[2] - 0.03], r: [-0.8, 0, 0] }));
  cache['wool' + coat] = K.merge([bind(fleece(coat), spine), bind(top, JN.head), bind(tail, JN.tail)]);

  const head = K.loft([[-0.34, 0.06, 0.05, 0.0], [-0.325, 0.115, 0.1, 0.0, 2.2], [-0.25, 0.145, 0.135, 0.0, 2.3], [-0.11, 0.165, 0.16, -0.005, 2.3], [0.02, 0.235, 0.19, -0.02, 2.6], [0.14, 0.255, 0.205, -0.035, 2.6], [0.25, 0.2, 0.17, -0.05, 2.2], [0.32, 0.07, 0.07, -0.06]], { seg: 24, rings: 12 });
  cache.head = head; cache.face = K.patch(head, { cy: 0, w: 0.522, h: 0.58 });

  // the path of a horn: out of the brow, up, back, down and forward again, spreading outward, with the open side of the curl turned to the front
  const N = V3(1, 0, 0.55).normalize(), F = V3(-0.55, 0, 1).normalize(), curl = [V3(0.04, 0, 0.17), V3(0.16, 0.245, 0.12)];
  for (let i = 2; i <= 12; i++) { const t = i / 12, a = 0.36 - t * 0.86 * TAU, r = 0.225 * mix(1, 0.7, t); curl.push(V3(0.22 + 0.16 * sstep(0, 0.45, t), 0.12, 0.06).addScaledVector(F, Math.sin(a) * r).addScaledVector(V3(0, 1, 0), Math.cos(a) * r).addScaledVector(N, t * t * 0.2)); }
  cache.curl = curl; cache.N = N;

  const leaf = (v) => Math.pow(Math.max(0.004, Math.cos(v * Math.PI / 2)), 0.55), ear = K.tube([V3(...EAR), V3(0.28, -0.19, 0.13), V3(0.4, -0.29, 0.15)], (v) => 0.072 * leaf(v) * mix(0.75, 1, Math.sin(Math.PI * v)), (v) => 0.03 * leaf(v), { seg: 10, rings: 7, up: V3(0, 0.4, 1) }); K.place(ear, { p: HEAD }); K.tint(ear, () => SKIN);
  const round = (v) => Math.sqrt(Math.max(0.004, 1 - Math.abs(2 * v - 1) ** 6)); // round ends: a flat end disc buried in the wool, seen exactly edge-on, can shine through it as a dotted line
  const neck = K.gradY(K.tube([V3(0, 0.64, 0.02), V3(0, 0.75, 0.36), V3(0, 0.76, 0.62)], (v) => 0.15 * round(v), (v) => 0.18 * round(v), { seg: 14, rings: 7 }), 0.5, 0.9, SKIN_DARK, SKIN_DARK);
  const parts = [bind(ear, JN.earR), bind(K.mirrorX(ear), JN.earL), bind(neck, (x, y, z) => { const h = sstep(0.2, 0.5, z); return [[JN.body, 1 - h], [JN.head, h]]; })], hoofs = [];
  for (const k of KEYS) {
    const [x, z] = FOOT[k], b = k[0] === 'B' ? -0.012 : 0.012;
    const g = K.gradY(K.loft([[0.075, 0.078, 0.084], [0.2, 0.074, 0.08], [0.33, 0.088, 0.096], [0.45, 0.09, 0.1, -0.01], [0.57, 0.08, 0.085, k[0] === 'F' ? -0.06 : -0.01], [0.64, 0.02, 0.02, k[0] === 'F' ? -0.08 : -0.02]], { seg: 12, rings: 10, capA: false }), 0.08, 0.36, SKIN_DARK, SKIN); K.place(g, { p: [x, 0, z] });
    parts.push(bind(g, (X, y) => { const s = sstep(0.3, 0.2, y), h = sstep(0.12, 0.08, y); return [[JN['leg' + k], 1 - s], [JN['shin' + k], s * (1 - h)], [JN['hoof' + k], s * h]]; }));
    hoofs.push(bind(K.place(K.crease(K.loft([[0, 0.112, 0.13, 0.03], [0.02, 0.122, 0.142, 0.032], [0.108, 0.086, 0.094, 0.008]], { seg: 18 }), 50), { p: [x, 0, z] }), JN['hoof' + k]));
  }
  cache.hide = K.merge(parts); cache.hoofs = K.merge(hoofs); return cache;
}
// a horn: rings along the curl. Each of its broad ridges swells and then steps in to a narrow groove
const RIDGES = 4, RIM = 12, STEP = [[0, 0.97], [0.07, 1.06], [0.24, 1.1], [0.41, 1.11], [0.58, 1.11], [0.76, 1.1], [0.93, 1.06]];
function horns(fat, turn = 1) {
  const S = shapes(), c = new THREE.CatmullRomCurve3(S.curl.slice(0, Math.round(12 * turn)), false, 'centripetal'), n = Math.round(RIDGES * (turn < 1 ? 0.5 : 1)), rows = [];
  for (let i = 0; i < n; i++) for (const [q, w] of STEP) if (i + q < n - 0.1) rows.push([(i + q) / n, i + q ? w : 1.06, q === 0 && i > 0]); rows.push([0.962, 1.03], [0.977, 0.97], [0.986, 0.85], [0.993, 0.66], [0.998, 0.38], [1, 0.06]); // a round tip
  const g = K.skinGrid(RIM, rows.length - 1, (u, v) => {
    const [x, w] = rows[Math.round(v * (rows.length - 1))], p = c.getPointAt(x), T = c.getTangentAt(x), a = T.clone().cross(S.N).normalize(), b = a.clone().cross(T), r = 0.12 * fat * (1 - 0.78 * Math.pow(x, 1.5)) * w;
    return p.addScaledVector(a, Math.cos(u * TAU) * r).addScaledVector(b, Math.sin(u * TAU) * r);
  }, { capA: true, capB: true });
  const col = []; for (let j = 0; j < g.attributes.position.count; j++) { const q = new THREE.Color(rows[Math.floor(j / (RIM + 1))]?.[2] ? HORN_SHADE : HORN); col.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return K.merge([g, K.mirrorX(g)]);
}
// a lamb has a big head and two stubby horns, a grown ram a deep winter coat, an old one very heavy horns. [horn thickness, how much of the curl, head size, depth of the wool]
const AGE = { s: [0.9, 0.5, 1.16, 1], m: [1, 1, 1, 1], l: [1.1, 1, 0.96, 1.12], xl: [1.3, 1, 0.94, 1] };

function build({ size = 'm' } = {}) {
  const [, , skull, coat] = AGE[size], S = shapes(coat), M = new K.Model('ramrod'), up = ([x, y, z], [a, b, c]) => [x - a, y - b, z - c], O = [0, 0.3, 0], hg = (cache['horn' + size] ||= horns(...AGE[size].slice(0, 2)));
  M.joint('hips', null, O); M.joint('body', 'hips'); M.joint('rump', 'body', up(RUMP, O)); M.joint('tail', 'rump', up(TAIL, RUMP)); M.joint('head', 'hips', up(HEAD, O)).userData.rest.s.setScalar(skull); M.coat = coat;
  M.each((s, k) => M.joint('ear' + k, 'head', [s * EAR[0], EAR[1], EAR[2]]));
  for (const k of KEYS) { M.joint('leg' + k, null, [FOOT[k][0], HIP, FOOT[k][1]]); M.joint('shin' + k, 'leg' + k, [0, -THIGH, 0]); M.joint('hoof' + k, 'shin' + k, [0, -SHIN, 0]); }
  cache.hideMap ||= hideTex();
  const at = { p: SKULL, r: [TILT, 0, 0], s: 1.07 };
  M.tinted = [M.skin(S['wool' + coat], K.mat('#ffffff', { finish: 'cloth', map: cache.woolMap ||= woolTex() }), JOINTS, { name: 'wool' }), M.skin(S.hide, K.mat('#ffffff'), JOINTS, { name: 'hide' }), M.skin(S.hoofs, K.mat(HOOF), JOINTS, { name: 'hooves' }),
    M.add(S.head, K.mat('#ffffff', { map: cache.hideMap }), 'head', { ...at, name: 'skull' }), M.add(hg, K.mat('#ffffff', { finish: 'satin' }), 'head', { p: [0, size === 'xl' ? 0.03 : 0, size === 'xl' ? -0.02 : 0], name: 'horns' })];
  for (const m of M.tinted) { const src = m.material; m.material = src.clone(); m.material.onBeforeCompile = src.onBeforeCompile; m.material.customProgramCacheKey = src.customProgramCacheKey; m.userData.base = m.material.color.clone(); }
  M.J.head.userData.rest.p.z += 0.75 * (coat - 1); // deep wool pushes the head forward, so the horns stay clear
  if (size === 'xl') M.J.head.userData.rest.p.z += 0.05; // and so do very heavy horns
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { ...at, name: 'face' });
  M.socket('hatTop', 'head', [0, 0.27, 0.1]); return M.bake();
}
const FOLD = 0.24; // a leg never folds shorter than this; squashed flatter, it shrinks into the wool instead of bending through itself
const DOWN = V3(0, -1, 0), X = V3(1, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V3();
// put each hoof where it should be, never with its toe or heel in the ground; the leg follows and bends at the knee. at: { x, y, z: moved from its footprint, pitch: toe down, tuck: 0..1 draws the shoulder into the wool }
function stand(J, fn = () => ({})) {
  for (const n of ['hips', 'body', 'rump']) J[n].updateMatrix();
  for (const k of KEYS) {
    const { x = 0, y = 0, z = 0, pitch = 0, tuck = 0 } = fn(k) || {}, L = J['leg' + k], S = J['shin' + k], H = J['hoof' + k], back = k[0] === 'B';
    const h = V3(FOOT[k][0] * (1 - 0.15 * tuck), HIP - STAND - 0.3 + 0.02 * tuck, FOOT[k][1] - 0.1 * tuck); _m.multiplyMatrices(J.hips.matrix, J.body.matrix); if (back) { h.sub(J.rump.userData.rest.p); _m.multiply(J.rump.matrix); } h.applyMatrix4(_m);
    const sole = ANKLE * Math.cos(pitch) + Math.sin(pitch) * (pitch > 0 ? 0.174 : -0.112); // how far toe or heel reaches below the ankle
    const foot = V3(FOOT[k][0] + x, Math.max(ANKLE + y, sole), FOOT[k][1] + z), d = foot.sub(h), small = Math.min(1, d.length() / FOLD), len = clamp(d.length() / small, 0.09, THIGH + SHIN - 0.0005), bend = back ? 1 : -1;
    const a = Math.acos(clamp((THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), -1, 1)), b = Math.acos(clamp((SHIN * SHIN + len * len - THIGH * THIGH) / (2 * SHIN * len), -1, 1));
    L.position.copy(h); L.scale.setScalar(small); H.scale.setScalar(1 / small); L.quaternion.setFromUnitVectors(DOWN, d.normalize()).multiply(_q.setFromAxisAngle(X, bend * a)); S.quaternion.setFromAxisAngle(X, -bend * (a + b));
    _q2.copy(L.quaternion).multiply(S.quaternion).invert(); H.quaternion.copy(_q2).multiply(_q.setFromAxisAngle(X, pitch));
  }
}
// ---------- motion
const HOT = new THREE.Color(1, 0.13, 0.1), _c = new THREE.Color();
const bump = (a, b, u) => (u > a && u < b ? Math.sin((u - a) / (b - a) * Math.PI) : 0), span = (a, b, u) => ease(clamp((u - a) / (b - a), 0, 1));
// one stride: on the ground the hoof travels back at a steady speed, then swings forward with the toe tucked. duty = share of the time on the ground
function stride(u, duty, reach, lift) {
  u = ((u % 1) + 1) % 1; if (u < duty) return { z: reach * (1 - 2 * u / duty) };
  const s = (u - duty) / (1 - duty), up = Math.sin(s * Math.PI); return { z: -reach + 2 * reach * ease(s), y: lift * up, pitch: 0.9 * up * (1 - s) };
}
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = K.wave, B = J.hips, H = J.head;
  const sq = (k) => { J.body.scale.set(1 + k * 0.45, 1 - k, 1 + k * 0.4); H.position.y -= 0.42 * k; }, lift = (a) => (a > 0 ? 0.35 * a : a) /* raised further, an ear would touch the horn */, ears = (up, flick = 0) => { J.earL.rotation.z = -lift(up + flick); J.earR.rotation.z = lift(up); };
  let mode = (t % 3.3) < 0.12 ? 'shut' : 'open', red = 0, feet;
  if (anim === 'walk') {
    // four slow beats; the heavy front dips onto each forefoot, the rump and tail sway after it
    const f = t * 2.1, p = f * TAU; B.position.y += -0.042 + 0.012 * Math.cos(p * 2); B.rotation.z = 0.045 * Math.sin(p); B.position.x = 0.018 * Math.sin(p + 0.3); sq(0.02 * Math.cos(p * 2 + 0.6)); J.rump.rotation.y = 0.07 * Math.sin(p - 0.7); J.rump.rotation.z = -0.06 * Math.sin(p - 0.5);
    H.rotation.x = 0.06 + 0.07 * Math.cos(p * 2 - 0.9); H.rotation.z = -0.05 * Math.sin(p - 0.3); H.position.y -= 0.012 * Math.cos(p * 2 - 0.9); ears(0.14 * Math.cos(p * 2 - 1.9)); J.tail.rotation.y = 0.45 * Math.sin(p - 1.2);
    const at = { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 }; feet = (k) => stride(f + at[k], 0.56, 0.16, 0.075);
  } else if (anim === 'windup') {
    // startles and sinks back on its haunches, drops the horns, rakes the ground three times with one forefoot, coils and shivers. 1.3 s, then it goes
    const u = t % 1.65, back = span(0, 0.3, u) * (1 - span(1.42, 1.65, u)), low = span(0.2, 0.45, u) * (1 - span(1.42, 1.65, u)), coil = span(1.05, 1.28, u) * (1 - span(1.42, 1.65, u)), gasp = bump(0, 0.36, u), r = clamp((u - 0.4) / 0.24, 0, 2.999), q = r % 1, raking = u > 0.4 && u < 1.12;
    const reach = q < 0.45 ? mix(-0.13, 0.22, ease(q / 0.45)) : mix(0.22, -0.13, ease((q - 0.45) / 0.55)), drag = raking && q > 0.45 ? Math.sin((q - 0.45) / 0.55 * Math.PI) : 0;
    B.position.z = -0.13 * back - 0.05 * coil + 0.025 * drag; B.position.y -= 0.045 * back + 0.02 * coil; B.rotation.x = -0.1 * back + 0.02 * drag; B.position.x = 0.007 * Math.sin(u * 70) * low; sq(0.05 * low + 0.05 * coil); J.rump.rotation.x = 0.12 * back;
    H.rotation.x = -0.3 * gasp + 0.52 * low + 0.12 * coil + 0.07 * drag; H.position.y += 0.05 * gasp - 0.05 * low; H.position.z -= 0.03 * coil; ears(0.5 * gasp - 0.15 * low); J.tail.rotation.x = -0.6 * back; J.tail.rotation.y = 0.25 * Math.sin(u * 40) * low;
    red = low * (0.46 + 0.42 * Math.sin(u * 22)); mode = u < 0.42 ? 'wide' : 'open';
    const settle = span(1.12, 1.24, u); feet = (k) => (k === 'FR' && raking ? { z: reach * (1 - settle) * (u < 0.45 ? (u - 0.4) / 0.05 : 1), y: q < 0.45 ? 0.17 * Math.sin(q / 0.45 * Math.PI) : 0, pitch: q < 0.45 ? 0.5 * Math.sin(q / 0.45 * Math.PI) : 0.25 * drag } : { x: 0.03 * back * (k[1] === 'L' ? -1 : 1) });
  } else if (anim === 'charge') {
    // a heavy gallop: hind pair shoves, the body stretches out and flies, the forefeet slam down and the back folds. Eyes shut tight, with one peek
    const f = t * 3.4, u = f % 1, p = u * TAU, fly = bump(0.2, 0.5, u) * 0.6 + bump(0.7, 0.98, u); B.position.y += -0.08 + 0.13 * fly; B.rotation.x = 0.06 + 0.13 * Math.cos(p - 0.7); J.rump.rotation.x = 0.2 * Math.cos(p - 1.5); J.body.scale.set(1 - 0.05 * fly, 1 - 0.06 * fly + 0.04 * Math.cos(p - 0.7), 1 + 0.1 * fly);
    H.rotation.x = 0.36 - 0.12 * Math.cos(p - 1.1); H.position.y -= 0.03 + 0.03 * Math.cos(p - 1.0) - 0.6 * Math.max(0, H.scale.y - 1) /* a lamb's big chin stays off the ground */; H.position.z += 0.03 + 0.05 * fly; ears(-0.25 + 0.35 * Math.cos(p - 1.9)); J.tail.rotation.x = -0.7 + 0.4 * Math.cos(p - 2.4); red = 0.12; mode = (t % 1.7) > 1.3 ? 'peek' : 'squeeze';
    const at = { FL: 0.04, FR: -0.04, BL: 0.52, BR: 0.44 }; feet = (k) => { const q = stride(f + at[k], 0.15, 0.25, 0.11); q.z += k[0] === 'F' ? 0.04 : -0.05; return q; }; // stretched, so the hind hooves never touch the forefeet
  } else if (anim === 'dizzy') {
    // bonk: the wall drives the head back into the wool and the body piles up behind it, held for a beat; then he hops back, lands on his
    // bottom, reels, shakes it off and stands up by 1.8 s
    const u = t % 2.4, hit = span(0, 0.05, u) * (1 - span(0.17, 0.27, u)), quake = u < 0.17 ? 0.06 * K.jelly(u - 0.05, 12, 9) * hit : 0, air = clamp((u - 0.18) / 0.3, 0, 1), hop = 0.5 * air * (1 - air), sit = span(0.2, 0.48, u) * (1 - span(1.55, 1.8, u)), a = u * TAU * 1.1, shake = span(1.25, 1.36, u) * (1 - span(1.6, 1.75, u)), reel = sit * (1 - span(1.2, 1.35, u)), plop = u > 0.48 ? 0.16 * K.jelly(u - 0.48, 3, 5) : 0;
    B.position.z = 0.15 * hit - 0.14 * sit; B.position.y += hop - (0.082 - 0.04 * M.coat) * sit - 0.02 * hit; B.rotation.x = 0.17 * hit - 0.42 * sit; B.rotation.z = 0.08 * Math.sin(a) * reel; J.body.scale.set(1 + 0.04 * hit + plop * 0.45, 1 + 0.12 * hit + quake - plop, 1 - 0.27 * hit + quake + plop * 0.4); J.rump.rotation.x = 0.16 * hit;
    H.scale.multiply(_v.set(1 + 0.1 * hit, 1 + 0.08 * hit, 1 - 0.24 * hit)); H.position.z += 0.05 * shake - 0.11 * hit; H.position.y += 0.03 * hit - plop * 0.4; H.rotation.set(-0.24 * hit + 0.34 * sit + 0.16 * Math.cos(a) * reel, 0.36 * shake * Math.sin(u * 34), 0.26 * Math.sin(a + 0.5) * reel); ears(-0.2 * hit - 0.3 * reel + 0.3 * Math.sin(a - 0.6) * reel + 0.6 * shake * Math.sin(u * 34 - 1)); J.tail.rotation.set(-0.8 * hit, 0.5 * shake * Math.sin(u * 34 - 1.5), 0);
    feet = (k) => { const s = k[1] === 'L' ? -1 : 1; return k[0] === 'F' ? { y: hop, z: -0.08 * sit, x: s * 0.02 * sit, tuck: sit } : { y: hop + 0.09 * hit + 0.03 * sit, z: 0.17 * sit, x: s * 0.13 * sit, pitch: 0.7 * hit - 0.75 * sit }; };
    mode = u < 0.42 || shake > 0.3 ? 'squeeze' : u < 1.3 ? 'roll' + (Math.floor(u * 9) % 6) : 'open';
  } else if (anim === 'stomped') {
    const u = t % 2.4, f = sstep(0.3, 0.37, u) * (1 - sstep(2, 2.15, u)), j = 0.14 * K.jelly(u - 2.15, 4, 7); sq(0.5 * f + j); B.position.y -= 0.2 * f + 0.1 * Math.max(0, j); H.position.z += 0.05 * f; H.position.y += 0.05 * f; H.rotation.x = -0.27 * f; ears(-0.3 * f + 0.4 * j); J.tail.rotation.x = -0.5 * f;
    feet = (k) => ({ x: (k[1] === 'L' ? -1 : 1) * 0.15 * f, z: (k[0] === 'F' ? 0.1 : -0.08) * f }); if (u > 0.3 && u < 2.15) mode = 'roll' + (Math.floor(u * 7) % 6);
  } else if (anim === 'bounced') {
    const u = t % 1.6, k = u < 0.08 ? 0.4 * u / 0.08 : 0.4 * K.jelly(u - 0.08, 2.7, 4), late = u > 0.12 ? K.jelly(u - 0.12, 2.4, 3.5) : 0; sq(k); B.position.y -= 0.16 * Math.max(0, k); H.rotation.x = 0.35 * late; ears(0.6 * (u > 0.17 ? K.jelly(u - 0.17, 2.4, 3) : 0)); J.tail.rotation.x = 0.7 * late;
    feet = (q) => ({ x: (q[1] === 'L' ? -1 : 1) * 0.12 * Math.max(0, k) }); if (u < 0.5) mode = 'squeeze';
  } else {
    // breathes, glances nervously to one side and then the other, flicks an ear and wags its tail
    const u = t % 5, look = span(1, 1.25, u) * (1 - span(2.1, 2.35, u)) - span(2.75, 3, u) * (1 - span(4, 4.25, u)); sq(0.022 * W(t, 0.6)); B.position.x = 0.015 * look; J.rump.rotation.y = -0.05 * look;
    H.position.z += 0.07 * Math.abs(look); H.rotation.set(0.03 * W(t, 0.6, -0.15) - 0.02 * Math.abs(look), 0.31 * look, 0.05 * look); ears(0.05 * W(t, 0.6, -0.2) + 0.18 * Math.abs(look), 0.5 * bump(0.5, 0.62, u) + 0.4 * bump(0.66, 0.78, u)); J.tail.rotation.y = 0.5 * Math.sin(u * 22) * bump(3.1, 3.9, u);
  }
  stand(J, feet);
  for (const m of M.tinted) m.material.color.copy(m.userData.base).lerp(_c.copy(m.userData.base).multiply(HOT), red);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'enemy_charger', label: 'Ramrod', family: 'Enemies', old: 'enemy_charger',
  blurb: 'A battering ram with a worried face. The fleece is one cloud of eight big round puffs, the horns are heavy curls with four broad ridges, and he has a real ram\'s head with a pale muzzle, nostrils and ears, legs that bend and plain hooves. He still has the big nervous eyes and worried brows of the original, and he charges with them squeezed shut, which is why he runs into walls.',
  build, animate, anims: ['idle', 'walk', 'windup', 'charge', 'dizzy', 'stomped', 'bounced'],
  hitbox: [
    { type: 'box', size: [1.0, 0.84, 0.74], pos: [0, 0.34, -0.02], bouncy: true, note: 'chest: stomp here' },
    { type: 'box', size: [0.88, 0.76, 0.5], pos: [0, 0.34, -0.63], bouncy: true, note: 'rump, lower than the chest: stomp here' },
    { type: 'box', size: [0.7, 0.34, 0.95], pos: [0, 0, -0.17], note: 'legs' },
    { type: 'box', size: [0.52, 0.66, 0.58], pos: [0, 0.42, 0.66], note: 'head' },
    { type: 'box', size: [1.26, 0.56, 0.5], pos: [0, 0.64, 0.6], sensor: true, note: 'horns: hurt Pip while he charges, and notice when he rams a wall' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Ramrod', note: 'A lamb: a bigger head and two short horns that have not curled yet.' },
    l: { scale: 1.6, label: 'Big Ramrod', note: 'A ram in his winter coat: much deeper wool, and slightly thicker horns.' },
    xl: { scale: 2.5, label: 'Huge Ramrod', note: 'An old ram: very heavy horns and a slightly smaller head.' },
  },
  bounce: 'The fleece sinks like a cushion and springs back, the legs buckle outward, the eyes squeeze shut, and the head, ears and tail follow last.',
  notes: 'Main colours: WOOL, SKIN, MUZZLE, HORN, HOOF, INK (WOOL_SHADE, SKIN_DARK and HORN_SHADE are their shades). Joints: hips (whole body), body (squash), rump (bends the back), tail, head, earL, earR, and for each leg FL FR BL BR: leg, shin, hoof. Socket hatTop. The hooves are placed on the ground and the legs bend to reach them, so change the body freely and call stand() last. '
    + 'Ground speed of a planted hoof at normal size: walk 1.2 m/s (legacy walks at 1.2), charge 11.3 m/s (legacy dashes at 12; for another dash speed play the charge at speed / 11.3). A size multiplies both by its scale. '
    + 'Old states: idle, wander = walk, aim = windup from 0 to 0.35 s, paw = windup from 0.35 to 1.3 s, dash = charge, stunned = dizzy (starts at the bonk, squashed against the wall until 0.17 s, standing again at 1.8 s). The windup after 1.3 s and the end of "stomped" only close the loop for the gallery. The red flash tints this copy of the model only. Dust and dizzy stars are not in the model: the game makes them.',
};
