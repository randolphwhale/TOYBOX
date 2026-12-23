// Ramrod: a front-heavy woolly ram. Paws the ground, flashes red, charges, and sees stars when it hits a wall.
// Everything is built in model space at rest and skinned to joints, so the whole animal is a handful of draw calls.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, sstep, clamp } = K;

const C = { wool: '#fffaf0', woolShade: '#cfc0e4', woolLine: '#b9a6d8', face: '#5d4a86', faceDark: '#46366a', muzzle: '#9a86c8', leg: '#54427a', hoof: '#2c2340', horn: '#ffc526', hornDark: '#e39a16', hornTip: '#ffe58a', inner: '#b06a9c' };

// How each size is built. m is the grown ram, s a lamb, l a stocky bruiser, xl an old bull with a double curl and a floor-length coat.
const LOOK = {
  s: { head: 1.5, legs: 1.0, turn: 0.62, hornR: 0.135, hornW: 0.07, ridges: 5, bulk: 0.9, hump: -0.03, skirt: 0, eye: 1.1, beard: 0, brow: 0, lid: 0 },
  m: { head: 1.24, legs: 1, turn: 1.12, hornR: 0.205, hornW: 0.1, ridges: 10, bulk: 1, hump: 0, skirt: 0, eye: 1, beard: 0, brow: 1, lid: 0.2 },
  l: { head: 1.2, legs: 1, turn: 1.4, hornR: 0.235, hornW: 0.115, ridges: 13, bulk: 1.06, hump: 0.05, skirt: 0.03, eye: 0.9, beard: 0.8, brow: 1.15, lid: 0.26 },
  xl: { head: 1.14, legs: 1, turn: 1.85, hornR: 0.275, hornW: 0.125, ridges: 17, bulk: 1.1, hump: 0.075, skirt: 0.09, eye: 0.8, beard: 1.25, brow: 1.35, lid: 0.32 },
};

// ---------- fleece: one skin around a front-heavy body, swollen into big curls. The same curl map paints the creases and spirals.
// profile rows [z, centre height, half width, half height], tail to chest
const profile = (L) => [
  [-0.7, 0.68, 0.0, 0.0], [-0.66, 0.68, 0.17, 0.17], [-0.5, 0.67, 0.3, 0.27], [-0.22, 0.68, 0.36, 0.32], [0.08, 0.71 + L.hump * 0.6, 0.42, 0.385 + L.hump * 0.6],
  [0.3, 0.73 + L.hump, 0.43, 0.41 + L.hump], [0.46, 0.73 + L.hump * 0.6, 0.34, 0.34 + L.hump * 0.4], [0.55, 0.72, 0.19, 0.2], [0.57, 0.72, 0.0, 0.0],
].map(([z, y, a, b]) => [z, y, a * L.bulk, b]);
// curls [angle from the top (0 top, 1 under), z, radius, spin]; mirrored unless the angle is 0
const CURLS = [
  [0, 0.27, 0.29, 1], [0, -0.06, 0.22, -1], [0, -0.35, 0.19, 1], [0, -0.6, 0.14, -1],
  [0.43, 0.13, 0.31, 1], [0.44, -0.29, 0.25, -1], [0.45, -0.58, 0.15, 1],
  [0.2, 0.47, 0.15, -1], [0.44, 0.45, 0.16, 1], [0.68, 0.42, 0.17, -1],
  [0.76, 0.2, 0.17, 1], [0.76, -0.05, 0.16, -1], [0.76, -0.28, 0.16, 1], [0.76, -0.49, 0.14, -1],
];
function bodyAt(P, v) {
  const x = clamp(v, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(x)), t = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
  return [0, 1, 2, 3].map((k) => K.cr(a[k], b[k], c[k], d[k], t));
}
// at(phi, v, out) is the bare shape; list the curls on it; opt: { under(phi), axis(v), lean, puff, ends, seg, rings, area: [x, y, w, h] in the picture }
const PW = 512, PH = 384, rgbOf = (q) => [1, 3, 5].map((i) => parseInt(q.slice(i, i + 2), 16));
function woolSkin(at, list, { under = () => 0, axis, lean = [0, 0, 0], puff = 0.5, seg, rings, area, shadeY = [0.3, 0.62], bend = 0, drop = null }) {
  const o = V3(), nn = V3();
  const near = (p) => { let a = -9, b = -9, w = null, dd = 0; for (const c of list) { const d = p.distanceTo(c.p), k = 1 - (d / c.r) ** 2; if (k > a) { b = a; a = k; w = c; dd = d; } else if (k > b) b = k; } return [a, a - b, w, dd]; };
  const out = (phi, v, r = V3()) => {
    at(phi, v, o); let h1 = 0, h2 = 0; for (const c of list) { const k = 1 - (o.distanceTo(c.p) / (c.r * 0.92)) ** 2; if (k <= 0) continue; const e = Math.sqrt(k) * c.r * puff * c.up; if (e > h1) { h2 = h1; h1 = e; } else if (e > h2) h2 = e; }
    const kk = 0.1, m = Math.max(0, kk - (h1 - h2)) / kk, hump = (h1 + m * m * kk * 0.25) * (1 - under(phi)); nn.copy(o).sub(axis(v)).normalize();
    const end = sstep(0, 0.12, v) * sstep(1, 0.88, v); r.copy(o).addScaledVector(nn, hump); r.x += lean[0] * hump * end; r.y += lean[1] * hump * end; r.z += lean[2] * hump * end; if (drop) drop(r, phi); return r;
  };
  const phiOf = (u) => bend * Math.sin(u * TAU) + u * TAU, g = K.skinGrid(seg, rings, (u, v) => out(phiOf(u), v)), n = g.attributes.normal, uv = g.attributes.uv, a = V3(), b = V3(), c = V3(), d = V3(), h = 0.02;
  for (let i = 0; i < n.count; i++) { // light falls on the true curls, not on the coarse grid
    const v = uv.getY(i), f = phiOf(uv.getX(i)); if (v > 0.04 && v < 0.96) { out(f + h * 2, v, a); out(f - h * 2, v, b); out(f, v + h, c); out(f, v - h, d); a.sub(b); c.sub(d); a.cross(c).normalize(); if (a.x * n.getX(i) + a.y * n.getY(i) + a.z * n.getZ(i) < 0) a.negate(); n.setXYZ(i, a.x, a.y, a.z); }
    uv.setXY(i, (area[0] + 1 + f / TAU * (area[2] - 2)) / PW, (area[1] + 1 + v * (area[3] - 2)) / PH);
  }
  const draw = (px) => { const p = V3(), q = V3(), A = rgbOf(C.wool), B = rgbOf(C.woolShade), D = rgbOf(C.woolLine), [X, Y0, w, h2] = area; for (let j = 0; j < h2; j++) { const v = (j + 0.5) / h2; for (let i = 0; i < w; i++) {
    const phi = (i + 0.5) / w * TAU; at(phi, v, p); const [, gap, c2, dd] = near(p), un = under(phi); q.copy(p).sub(c2.p); const ang = Math.atan2(q.dot(c2.b), q.dot(c2.t)) / TAU * c2.spin, k = dd / c2.r;
    const fr = Math.abs(((ang + k * 2.1) % 1 + 1.5) % 1 - 0.5) / 2.1 * c2.r, wd = mix(0.007, 0.011, clamp(c2.r / 0.3, 0, 1)), line = (1 - sstep(wd, wd * 1.8, fr)) * sstep(0.05, 0.12, k) * (1 - sstep(0.62, 0.8, k)) * (1 - un);
    const cr = (1 - sstep(0, 0.5, gap)) * (1 - un), low = Math.max(un, sstep(shadeY[1], shadeY[0], p.y) * 0.75), at4 = ((PH - 1 - Y0 - j) * PW + X + i) * 4;
    for (let m = 0; m < 3; m++) px[at4 + m] = mix(mix(A[m], B[m], clamp(low + cr * 0.5, 0, 1)), D[m], line * 0.85); px[at4 + 3] = 255;
  } } };
  return { g, draw };
}
const curlOn = (p, n, r, spin, up = 1) => { const t = V3(0, 0, 1).addScaledVector(n, -n.z).normalize(); return { p, r, n, t, b: n.clone().cross(t), spin, up }; };
function fleece(L) {
  const P = profile(L), at = (phi, v, o) => { const [z, y, a, b] = bodyAt(P, v); const sn = Math.sin(phi); return o.set(Math.sign(sn) * Math.pow(Math.abs(sn), 0.8) * Math.max(0, a), y + Math.cos(phi) * Math.max(0, b), z); };
  const vOfZ = (z) => { let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; bodyAt(P, m)[0] < z ? (lo = m) : (hi = m); } return lo; };
  const list = []; for (const [q, z, r, spin] of CURLS) for (const s of q ? [1, -1] : [1]) list.push(curlOn(at(q * Math.PI * s, vOfZ(z), V3()), V3(Math.sin(q * Math.PI * s), Math.cos(q * Math.PI * s), z * 0.5).normalize(), r * mix(1, L.bulk, 0.5), spin * s, q ? 1 : 0.66));
  const under = (phi) => sstep(0.86, 1, Math.abs(((phi / Math.PI + 1) % 2) - 1)), ax = V3();
  return woolSkin(at, list, { under, axis: (v) => { const q = bodyAt(P, v); return ax.set(0, q[1], clamp(q[0], -0.52, 0.42)); }, lean: [0, 0, -0.3], puff: 0.62, bend: -0.12, seg: 40, rings: 26, area: [0, 0, 512, 256], drop: (r, phi) => { r.y -= sstep(0.68, 0.34, r.y) * L.skirt; } });
}
// woolly cap between the horns: one big curl over the brow, smaller ones tucked round it
function cap(up = 0) {
  const c = V3(0, 0.835 + up, 0.6 - up), R = [0.185, 0.105, 0.185], tilt = -0.25, X = V3(1, 0, 0), at = (phi, v, o) => { const a = (1 - v) * 2.2; return o.set(Math.sin(a) * Math.sin(phi) * R[0], Math.cos(a) * R[1], Math.sin(a) * Math.cos(phi) * R[2]).applyAxisAngle(X, -tilt).add(c); };
  const list = [[0, 0.55, 0.85, 0.17, 1], [0.95, 0.25, 0.5, 0.135, -1], [-0.95, 0.25, 0.5, 0.135, 1], [0.55, 0.8, -0.5, 0.13, 1], [-0.55, 0.8, -0.5, 0.13, -1], [0, 0.3, -1, 0.12, 1]].map(([x, y, z, r, spin]) => { const n = V3(x, y, z).normalize(); return curlOn(V3(n.x * R[0], n.y * R[1], n.z * R[2]).applyAxisAngle(X, -tilt).add(c), n, r, spin); });
  return woolSkin(at, list, { axis: () => c, lean: [0, 0.1, 0.25], puff: 0.55, seg: 20, rings: 9, area: [0, 256, 256, 128], shadeY: [0.7, 0.8] });
}

// ---------- horn: a ridged spiral that opens outward and tapers to a point. s = 1 right, mirrored for the left
function horn(L) {
  const yaw = 0.6, N = V3(Math.cos(yaw), 0.1, Math.sin(yaw)).normalize(), F = V3(-Math.sin(yaw), 0, Math.cos(yaw)), U = N.clone().cross(F).multiplyScalar(-1).normalize(); if (U.y < 0) U.negate();
  const R = L.hornR, a0 = -0.85, a1 = a0 + L.turn * TAU, mid = V3(0.13, 0.86, 0.62).addScaledVector(U, -R * Math.cos(a0)).addScaledVector(F, R * Math.sin(a0) * 1).addScaledVector(N, 0.02), pts = [], n = Math.ceil(L.turn * 12) + 2;
  for (let i = 0; i <= n; i++) { const t = i / n, a = mix(a0, a1, t), r = R * mix(1, 0.42, Math.pow(t, 1.1)); pts.push(mid.clone().addScaledVector(U, Math.cos(a) * r).addScaledVector(F, -Math.sin(a) * r).addScaledVector(N, Math.pow(t, 1.3) * R * 1.05)); }
  const rings = L.ridges * 3 + 2, step = (v) => { const i = Math.round(v * rings); return i > L.ridges * 3 - 3 ? 0.7 : [0, 0.9, 1][i % 3]; }, w = (v) => L.hornW * Math.pow(1 - v, 0.6) * (0.86 + 0.19 * step(v)) + 0.004;
  const g = K.tube(pts, w, (v) => w(v) * 0.95, { seg: 8, rings, up: N }), uv = g.attributes.uv, c = [], A = new THREE.Color(C.horn), B = new THREE.Color(C.hornDark), T = new THREE.Color(C.hornTip), q = new THREE.Color();
  for (let i = 0; i < uv.count; i++) { const v = uv.getY(i); q.copy(B).lerp(A, step(v) ? 1 : 0.1).lerp(T, sstep(0.72, 1, v) * 0.8); c.push(q.r, q.g, q.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}

// one-joint weights, so separate shapes can share one skinned mesh
const ALL = ['chest', 'rump', 'head', 'browL', 'browR', 'earL', 'earR', 'lock', 'tail', 'jaw', ...['FL', 'FR', 'BL', 'BR'].flatMap((q) => ['hip' + q, 'knee' + q, 'hoof' + q])];
const weigh = (g, fn) => { const p = g.attributes.position, si = [], sw = []; for (let i = 0; i < p.count; i++) { const w = typeof fn === 'string' ? [[fn, 1]] : Object.entries(fn(p.getX(i), p.getY(i), p.getZ(i))); let t = 0; for (const q of w) t += q[1]; for (let k = 0; k < 4; k++) { si.push(w[k] ? ALL.indexOf(w[k][0]) : 0); sw.push(w[k] ? w[k][1] / t : 0); } } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g; };
const paintAll = (g, col) => K.tint(g, () => col);

const LEGS = { FL: [-0.2, 0.44, 0.27], FR: [0.2, 0.44, 0.27], BL: [-0.18, 0.44, -0.4], BR: [0.18, 0.44, -0.4] }, UP = 0.1725, LOW = 0.1725, ANK = 0.095;
const EYES = ['open', 'shut', 'dizzy', 'wide'];

const MAPS = {};
function build(opts = {}) {
  const L = LOOK[opts.size] || LOOK.m, M = new K.Model('ramrod'), u = { unique: true };
  M.joint('body', null, [0, 0.62, 0]); M.joint('chest', 'body', [0, 0.02, 0.05]); M.joint('rump', 'body', [0, 0.02, -0.12]);
  const HP = [0, 0.72, 0.42]; M.joint('head', 'chest', [0, HP[1] - 0.64, HP[2] - 0.05]);
  const hs = L.head, hj = (n, p) => M.joint(n, 'head', [p[0], p[1] - HP[1], p[2] - HP[2]]);
  hj('browL', [-0.1, 0.8, 0.8]); hj('browR', [0.1, 0.8, 0.8]); hj('earL', [-0.14, 0.655, 0.67]); hj('earR', [0.14, 0.655, 0.67]); hj('lock', [0, 0.88, 0.62]); hj('jaw', [0, 0.56, 0.72]); hj('nose', [0, 0.57, 0.98]); hj('stars', [0, 1.16, 0.55]);
  M.joint('tail', 'rump', [0, 0.08, -0.56]);
  for (const k in LEGS) { const [x, y, z] = LEGS[k], front = k[0] === 'F'; M.joint('hip' + k, front ? 'chest' : 'rump', [x, y - 0.64, z - (front ? 0.05 : -0.12)]); M.joint('knee' + k, 'hip' + k, [0, -UP, 0]); M.joint('hoof' + k, 'knee' + k, [0, -LOW, 0]); }
  M.J.head.userData.rest.s.setScalar(hs); M.J.head.scale.setScalar(1);

  // fleece
  const fl = fleece(L), cp = cap(L === LOOK.s ? 0.035 : 0), size = LOOK[opts.size] ? opts.size : 'm', wool = [fl.g, weigh(cp.g, 'lock')];
  const map = (MAPS[size] ??= K.paint(PW, PH, (ctx) => { const im = ctx.createImageData(PW, PH); im.data.fill(255); fl.draw(im.data); cp.draw(im.data); ctx.putImageData(im, 0, 0); })); // the top right of the picture stays white, for tufts coloured by vertex
  weigh(fl.g, (x, y, z) => { const t = sstep(-0.3, 0.25, z); return { chest: t + 1e-5, rump: 1 - t + 1e-5 }; });

  // head: one sculpted skull with a long roman nose, plus ears and legs in the same skin colour
  const skull = K.sculpt([
    { t: 'limb', a: [0, 0.72, 0.47], b: [0, 0.72, 0.6], r: [0.17, 0.2], k: 0.05, color: C.face },
    { t: 'ball', p: [0, 0.735, 0.66], r: [0.215, 0.195, 0.19], k: 0.08, color: C.face },
    { t: 'limb', a: [0, 0.68, 0.76], b: [0, 0.585, 0.9], r: [0.15, 0.125], k: 0.08, color: C.face },
    { t: 'ball', p: [0, 0.565, 0.915], r: [0.158, 0.118, 0.118], k: 0.04, color: C.muzzle },
    { t: 'limb', a: [0.05, 0.81, 0.8], b: [0.14, 0.81, 0.75], r: [0.045, 0.045], k: 0.06, color: C.face },
  ], { res: 18, mirror: true, sharp: 0.85, color: C.face });
  K.shadeBelow(skull, 0.42, 0.66, 0.74); const skullForDecals = skull.clone(); weigh(skull, 'head');
  const skin = [skull];
  const ear = K.tube([V3(0.12, 0.66, 0.66), V3(0.22, 0.625, 0.7), V3(0.34, 0.56, 0.71), V3(0.44, 0.5, 0.68)], (v) => 0.004 + 0.088 * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * Math.pow(v, 0.9))), 0.8), (v) => 0.004 + 0.026 * Math.pow(1 - v, 0.5), { seg: 7, rings: 7, up: V3(0.3, 0.7, 0.6) });
  K.gradY(ear, 0.52, 0.68, C.muzzle, C.face);
  skin.push(weigh(ear, 'earR'), weigh(K.mirrorX(ear), 'earL'));
  const legG = (k) => {
    const [x, y, z] = LEGS[k], front = k[0] === 'F', g = K.loft([[ANK - 0.03, 0.058, 0.062], [ANK + 0.02, 0.06, 0.065], [ANK + 0.09, 0.055, 0.058], [y - UP, 0.066, 0.07], [y - 0.08, 0.09, 0.1], [y + 0.02, 0.12, 0.13]], { seg: 8, rings: 6 });
    K.place(g, { p: [x, 0, z] }); K.gradY(g, 0.08, 0.36, C.leg, C.faceDark);
    return weigh(g, (a, b) => { const up = sstep(y - UP - 0.05, y - UP + 0.05, b), an = 1 - sstep(ANK - 0.03, ANK + 0.03, b); return { ['hip' + k]: up + 1e-5, ['knee' + k]: (1 - up) * (1 - an) + 1e-5, ['hoof' + k]: an * (1 - up) + 1e-5 }; });
  };
  for (const k in LEGS) skin.push(legG(k));
  M.skin(K.merge(skin), K.mat('#ffffff', { finish: 'skin', ...u }), ALL, { name: 'skin' });

  // cloven hooves
  const hoofs = []; for (const k in LEGS) { const [x, , z] = LEGS[k]; const g = K.loft([[0, 0.088, 0.105, 0.02], [0.018, 0.092, 0.11, 0.02], [0.06, 0.078, 0.09, 0.01], [0.1, 0.066, 0.072, 0], [0.112, 0.05, 0.055, 0]], { seg: 12, rings: 4, f: (a) => 1 - 0.3 * Math.exp(-(((a - 0.5) / 0.045) ** 2)) }); K.place(g, { p: [x, 0, z] }); hoofs.push(weigh(g, 'hoof' + k)); }
  M.skin(K.merge(hoofs), K.mat(C.hoof, { finish: 'satin', ...u }), ALL, { name: 'hooves' });

  // horns
  const h = horn(L); M.skin(K.merge([weigh(h, 'head'), weigh(K.mirrorX(h), 'head')]), K.mat('#ffffff', { finish: 'satin', ...u }), ALL, { name: 'horns' });

  // loose wool: topknot, brows, tail, beard
  const plain = (g) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, 0.8, 0.85); return g; }, tuft = (pts, w, th, j, o) => weigh(plain(K.gradY(K.lock(pts.map((p) => V3(...p)), w, th, o), pts[0][1] - 0.12, pts[0][1] + 0.04, C.woolShade, C.wool)), j);
  for (const s of [-1, 1]) {
    const b = L.brow; if (b) wool.push(tuft([[s * 0.025, 0.775, 0.865], [s * 0.08, 0.8 , 0.86], [s * 0.15, 0.835, 0.82], [s * 0.2, 0.87, 0.76]], 0.032 * b, 0.03 * b, s < 0 ? 'browL' : 'browR', { c: V3(0, 0.7, 0.6) }));
  }
  wool.push(tuft([[0, 0.76, -0.6], [0, 0.8, -0.73], [0, 0.74, -0.83], [0, 0.62, -0.86]], 0.095, 0.075, 'tail', { c: V3(0, 0.6, -0.6) }));
  if (L.beard) wool.push(tuft([[0, 0.52, 0.84], [0, 0.44, 0.86], [0, 0.36, 0.84], [0, 0.3, 0.78]].map(([x, y, z]) => [x, 0.52 + (y - 0.52) * L.beard, z]), 0.08 * L.beard, 0.06 * L.beard, 'jaw', { c: V3(0, 0.4, 0.6) }));
  M.skin(K.merge(wool), K.mat('#ffffff', { finish: 'cloth', map, ...u }), ALL, { name: 'fleece' });

  // face: eyes and a painted nose and mouth, laid on the skull
  const tex = {}; M.each((s, k) => {
    tex[k] = EYES.map((m) => K.sticker(96, (g) => (m === 'dizzy' ? (K.oval(g, 0, 0, 0.72, 0.92, '#fff'), K.eye(g, { s, mode: 4 })) : K.eye(g, { s, mode: { open: L.lid ? 3 : 0, shut: 1, wide: 5 }[m], iris: m === 'shut' ? '#ffffff' : '#1a1430', w: 0.72, h: 0.92, look: [-s * 0.1, -0.12], lid: m === 'open' && L.lid ? L.lid : null, lidC: C.faceDark }))));
    const e = L.eye, x = s * 0.1, g = K.weld(K.decal(skullForDecals, { from: [x + s * 0.03, 0.735, 1.4], dir: [-s * 0.05, 0, -1], w: 0.15 * e, h: 0.195 * e, nx: 8, ny: 8 }));
    K.place(g, { p: HP.map((q) => -q) }); M.add(g, K.stickerMat(tex[k][0], { finish: 'skin' }), 'head', { name: 'eye' + k });
  });
  const smile = L === LOOK.s, noseTex = K.sticker(128, (g) => { for (const s of [-1, 1]) K.oval(g, s * 0.36, 0.3, 0.13, 0.2, C.hoof, s * 0.5); K.line(g, smile ? [[-0.34, -0.36], [-0.17, -0.62, 0, -0.42], [0.17, -0.62, 0.34, -0.36]] : [[-0.42, -0.62], [-0.2, -0.36, 0, -0.38], [0.2, -0.36, 0.42, -0.62]], C.hoof, 0.09); K.line(g, [[0, -0.38], [0, -0.08]], C.hoof, 0.07); });
  const ng = K.weld(K.decal(skullForDecals, { from: [0, 0.58, 1.5], dir: [0, 0, -1], w: 0.24, h: 0.17, nx: 8, ny: 6 })); K.place(ng, { p: HP.map((q) => -q) }); M.add(ng, K.stickerMat(noseTex, { finish: 'skin' }), 'head', { name: 'nosePaint' });

  // steam from the nostrils and stars for dizzy: hidden until needed
  const puffG = K.sculpt([{ t: 'ball', p: [0, 0, 0], r: 0.07 }, { t: 'ball', p: [0.06, 0.03, 0], r: 0.045 }, { t: 'ball', p: [-0.055, 0.035, 0.01], r: 0.05 }, { t: 'ball', p: [0.01, 0.07, 0], r: 0.045 }], { res: 6, k: 0.02 });
  const steam = K.glow('#ffffff', { opacity: 0.9 }); for (let i = 0; i < 4; i++) { const p = M.add(puffG, steam, 'nose', { name: 'puff' + i, shadow: false }); p.visible = false; }
  const star = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.045 : 0.1, a = i / 10 * TAU; star.push([Math.sin(a) * r, Math.cos(a) * r]); }
  const sg = K.extrude(star, 0.05, { bevel: 0.014, bevelSeg: 1 }); M.J.stars.scale.setScalar(1);
  M.add(K.merge([0, 1, 2].map((i) => K.place(sg.clone(), { r: [0, i / 3 * TAU, 0], p: [Math.sin(i / 3 * TAU) * 0.34, 0, Math.cos(i / 3 * TAU) * 0.34] }))), K.mat('#ffd93b', { finish: 'gloss', glow: 0.35 }), 'stars', { name: 'starRing' });

  M.J.head.scale.setScalar(hs); // after binding, so the bigger or smaller head carries everything on it
  const root = M.bake(), get = (n) => root.getObjectByName(n);
  M.parts = { eyes: ['L', 'R'].map((k) => [get('eye' + k), tex[k]]), puffs: [0, 1, 2, 3].map((i) => get('puff' + i)), stars: get('starRing'), flash: [] };
  root.traverse((o) => { if (o.isMesh && !/puff|star/.test(o.name) && !M.parts.flash.some((q) => q[0] === o.material)) M.parts.flash.push([o.material, o.material.color.clone()]); });
  // measuring or ray-testing a scaled copy needs the skin's inverse kept fresh, which three only does while drawing
  root.traverse((o) => { if (o.isSkinnedMesh) o.updateWorldMatrix = function (p, c) { THREE.Object3D.prototype.updateWorldMatrix.call(this, p, c); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; });
  M.L = L; return root;
}

// ---------- motion
const RED = new THREE.Color('#ff3a22'), _t = V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function face(M, n) { for (const [m, t] of M.parts.eyes) if (m.material.map !== t[n]) m.material.map = t[n]; }
function flash(M, k) { for (const [m, c] of M.parts.flash) { m.color.copy(c).lerp(_c.copy(c).multiply(HOT), k); if (m.emissive) { m.emissive.copy(RED); m.emissiveIntensity = k * 0.3; } } }
const _c = new THREE.Color(), HOT = new THREE.Color(1, 0.42, 0.36);
// put a hoof at (z offset, height) in model space and bend the leg to reach it. pitch: hoof tilt, x: sideways offset
function step(M, k, dz, dy, pitch = 0, dx = 0) {
  const J = M.J, hip = J['hip' + k], knee = J['knee' + k], hoof = J['hoof' + k], [x, , z] = LEGS[k], par = hip.parent;
  _t.set(x + dx, ANK - 0.0 + dy, z + dz); M.root.localToWorld(_t); par.worldToLocal(_t).sub(hip.position);
  const side = Math.atan2(_t.x, -_t.y), d = clamp(Math.hypot(_t.x, _t.y, _t.z), 0.08, UP + LOW - 0.002), yy = -Math.hypot(_t.x, _t.y), ang = Math.atan2(-_t.z, -yy);
  const inner = Math.acos(clamp((UP * UP + d * d - LOW * LOW) / (2 * UP * d), -1, 1)), kn = Math.PI - Math.acos(clamp((UP * UP + LOW * LOW - d * d) / (2 * UP * LOW), -1, 1)), s = k[0] === 'F' ? -1 : 1;
  hip.rotation.set(ang + s * inner, 0, side, 'ZXY'); knee.rotation.set(-s * kn, 0, 0); knee.updateWorldMatrix(true, false);
  hoof.quaternion.copy(knee.getWorldQuaternion(_q).invert()).multiply(M.root.getWorldQuaternion(_q2)).multiply(_q3.setFromEuler(_e.set(pitch, 0, 0)));
}
const _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const settle = (M) => M.J.body.updateWorldMatrix(true, true);
const all = (M, fn) => { settle(M); for (const k in LEGS) step(M, k, ...fn(k)); };
const steamOut = (M, t, rate) => { const N = M.J.nose; N.quaternion.copy(N.parent.getWorldQuaternion(_q).invert()).multiply(M.root.getWorldQuaternion(_q2)); M.parts.puffs.forEach((p, i) => { const s = i % 2 ? 1 : -1, u = (t * rate + (i > 1 ? 0.5 : 0)) % 1, e = 1 - (1 - u) ** 2; p.visible = true; p.position.set(s * (0.05 + e * 0.2), -0.01 + e * 0.03 + u * u * 0.16, -0.05 + e * 0.2); p.rotation.set(0, 0, s * u * 1.5); p.scale.setScalar(Math.max(0.001, Math.sin(Math.min(1, u * 1.05) * Math.PI) ** 0.6 * (0.55 + 0.65 * u))); }); };

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = K.wave; let red = 0; M.parts.puffs.forEach((p) => (p.visible = false)); M.parts.stars.visible = false; group.updateWorldMatrix(true, false);
  const blinkNow = (t % 3.1) > 2.96;
  if (anim === 'walk') {
    const f = t * 1.35, b = Math.sin(f * 2 * TAU);
    J.body.position.y += 0.012 * b; J.body.rotation.z = 0.035 * W(f); J.chest.rotation.x = 0.02 * b; J.rump.rotation.z = -0.05 * W(f, 1, 0.1); J.rump.rotation.y = 0.05 * W(f);
    J.head.rotation.x = -0.02 + 0.07 * Math.sin(f * 2 * TAU - 0.9); J.head.rotation.y = -0.05 * W(f); J.lock.rotation.x = 0.12 * Math.sin(f * 2 * TAU - 1.7); J.jaw.rotation.x = 0.2 + 0.16 * Math.sin(f * 2 * TAU - 2); J.jaw.rotation.z = 0.08 * W(f, 1, -0.2); J.tail.rotation.z = 0.35 * W(f, 1, 0.2); J.earL.rotation.z = 0.12 * Math.sin(f * 2 * TAU - 1.4); J.earR.rotation.z = -J.earL.rotation.z;
    const ph = { FL: 0, BR: 0.06, FR: 0.5, BL: 0.56 };
    all(M, (k) => { const u = ((f + ph[k]) % 1 + 1) % 1, S = 0.13; if (u < 0.6) return [mix(S, -S, u / 0.6), 0, 0]; const s = (u - 0.6) / 0.4; return [mix(-S, S, K.ease(s)), 0.09 * Math.sin(s * Math.PI), 0.5 * Math.sin(s * TAU) * (1 - s * 0.4)]; });
    face(M, blinkNow ? 1 : 0);
  } else if (anim === 'windup') {
    const u = (t * 1.7) % 1, sh = Math.sin(t * 70) * 0.004; red = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * 22));
    // rock back over the haunches, head under the shoulders; the right front hoof rakes the ground
    const drag = u < 0.4 ? 0 : Math.sin((u - 0.4) / 0.6 * Math.PI), rake = u < 0.4 ? mix(-0.17, 0.15, K.ease(u / 0.4)) : mix(0.15, -0.17, K.ease((u - 0.4) / 0.6)), up = u < 0.4 ? Math.sin(u / 0.4 * Math.PI) * 0.14 : 0;
    J.body.position.set(sh, 0.62 - 0.045, -0.09 - 0.015 * rake); J.body.rotation.x = 0.13 + 0.02 * W(u); J.chest.rotation.z = -0.05; J.rump.rotation.x = 0.04;
    J.head.rotation.x = 0.3 - 0.1 * M.L.beard + 0.05 * Math.sin(u * TAU); J.jaw.rotation.x = 0.95 + 0.15 * Math.sin(u * TAU - 1); J.head.rotation.z = 0.05 * W(u); J.head.position.y -= 0.03; J.lock.rotation.x = -0.1 * W(u); J.tail.rotation.x = -0.6; J.tail.rotation.z = 0.12 * Math.sin(t * 30); J.earL.rotation.z = 0.35; J.earR.rotation.z = -0.35; J.browL.position.y -= 0.012; J.browR.position.y -= 0.012;
    all(M, (k) => (k === 'FR' ? [rake + 0.05, u < 0.4 ? up : 0.03 * drag, u < 0.4 ? 0.45 * up / 0.14 : 0.24 * drag] : k === 'FL' ? [0.05, 0] : [-0.07, 0])); steamOut(M, t, 1.15); face(M, 0);
  } else if (anim === 'charge') {
    const f = t * 3.1, a = f * TAU, bend = Math.sin(a); red = 0.12;
    J.body.position.y += 0.03 + 0.07 * Math.sin(a + 0.9); J.body.rotation.x = 0.1 + 0.07 * Math.sin(a - 0.6); J.chest.rotation.x = 0.1 * bend; J.rump.rotation.x = -0.16 * bend; J.rump.position.z += 0.03 * bend;
    J.head.rotation.x = 0.36 - 0.09 * M.L.beard - 0.09 * Math.sin(a - 0.5); J.jaw.rotation.x = 1.05 + 0.25 * Math.sin(a - 1.6); J.head.position.z += 0.05; J.lock.rotation.x = -0.35 + 0.15 * Math.sin(a - 1.4); J.earL.rotation.y = -0.9; J.earR.rotation.y = 0.9; J.earL.rotation.z = -0.2 + 0.2 * bend; J.earR.rotation.z = -J.earL.rotation.z; J.tail.rotation.x = 0.7 + 0.3 * Math.sin(a - 1.5);
    const ph = { FL: 0, FR: 0.1, BL: 0.52, BR: 0.62 };
    all(M, (k) => { const u = ((f + ph[k]) % 1 + 1) % 1, S = 0.29; if (u < 0.42) return [mix(S, -S, u / 0.42), 0, 0.15 * sstep(0.25, 0.42, u)]; const s = (u - 0.42) / 0.58; return [mix(-S, S, K.ease(s)), 0.17 * Math.sin(s * Math.PI), 1.1 * Math.sin(s * Math.PI) * (1 - s)]; }); face(M, 0);
  } else if (anim === 'dizzy') {
    const a = t * TAU * 0.6, r = Math.sin(a), q = Math.cos(a);
    J.body.position.set(0.03 * r, 0.555 + 0.008 * Math.sin(a * 2), -0.05); J.body.rotation.set(-0.16, 0, 0.07 * r); J.rump.rotation.x = -0.1;
    J.head.rotation.set(-0.02 + 0.16 * q, 0.16 * r, 0.26 * Math.sin(a + 0.5)); J.lock.rotation.z = -0.3 * Math.sin(a - 0.4); J.jaw.rotation.z = -0.35 * Math.sin(a - 0.2); J.lock.rotation.x = -0.15 * q; J.earL.rotation.z = 0.12 + 0.18 * r; J.earR.rotation.z = -0.12 + 0.18 * r; J.browL.rotation.z = 0.75; J.browR.rotation.z = -0.75; J.browL.position.y += 0.05; J.browR.position.y += 0.05; J.tail.rotation.z = 0.2 * r;
    all(M, (k) => (k[0] === 'F' ? [0.13, 0, 0, k === 'FL' ? -0.09 : 0.09] : [0.08, 0, 0, k === 'BL' ? -0.07 : 0.07]));
    M.parts.stars.visible = true; J.stars.rotation.set(0.12 * r, t * 3.4, 0.12 * q); J.stars.position.y += 0.03 * Math.sin(a * 2); face(M, 2);
  } else if (anim === 'stomped' || anim === 'bounced') {
    const T = anim === 'stomped' ? 1.5 : 1.6, u = t % T, hit = 0.12, deep = anim === 'stomped' ? 0.55 : 0.3;
    let s = 0; if (u < hit) s = K.ease(u / hit); else if (anim === 'stomped') s = u < 0.75 ? 1 - 0.06 * K.jelly(u - hit, 5, 5) + 0.06 : mix(1, 0, K.ease(clamp((u - 0.75) / 0.2, 0, 1))) - (u > 0.95 ? 0.18 * Math.sin((u - 0.95) * 26) * Math.exp(-(u - 0.95) * 8) : 0); else s = K.jelly(u - hit, 2.6, 3.6);
    const d = s * deep, y = 1 - d; J.chest.scale.set(1 + d * 0.5, y, 1 + d * 0.28); J.rump.scale.set(1 + d * 0.5, y, 1 + d * 0.28); J.body.position.y = 0.62 - Math.max(0, d) * 0.62 + Math.max(0, -d) * 0.15;
    J.head.rotation.x = -0.25 * d; J.jaw.rotation.x = 1.6 * Math.max(0, d); J.tail.rotation.x = 1.2 * d; J.lock.rotation.x = -0.9 * K.jelly(u - hit, 3, 4); J.earL.rotation.z = -1.1 * d - 0.5 * K.jelly(u - hit, 3.2, 4); J.earR.rotation.z = -J.earL.rotation.z; if (s > 0.2) { J.browL.rotation.z = 0.7; J.browR.rotation.z = -0.7; }
    all(M, (k) => [(k[0] === 'F' ? 0.2 : -0.16) * Math.max(0, d), 0, 0, (k[1] === 'L' ? -0.28 : 0.28) * Math.max(0, d)]); face(M, s > 0.35 ? (anim === 'stomped' ? 1 : 3) : 0);
  } else {
    const b = W(t, 0.42), look = sstep(0.1, 0.3, (t / 6) % 1) * (1 - sstep(0.45, 0.6, (t / 6) % 1)), flick = Math.max(0, Math.sin((t % 2.7) * 14)) * (t % 2.7 < 0.45 ? 1 : 0);
    J.body.position.y += 0.007 * b; J.chest.scale.setScalar(1 + 0.012 * b); J.head.rotation.x = -0.07 + 0.035 * W(t, 0.42, -0.15); J.head.rotation.y = 0.28 * look - 0.06; J.head.rotation.z = 0.06 * look; J.lock.rotation.x = 0.05 * W(t, 0.42, -0.3); J.jaw.rotation.x = 0.08 * W(t, 0.42, -0.35); J.earR.rotation.z = -0.45 * flick; J.earL.rotation.z = 0.06 * b; J.tail.rotation.z = 0.5 * Math.sin(t * 13) * sstep(0.62, 0.7, (t / 3) % 1) * (1 - sstep(0.86, 0.95, (t / 3) % 1));
    all(M, () => [0, 0]); face(M, blinkNow ? 1 : 0);
  }
  flash(M, red);
}

export default {
  id: 'enemy_charger', label: 'Ramrod', family: 'Enemies', old: 'enemy_charger',
  blurb: 'Still a white woolly ram with a dark purple face and golden curled horns. The fleece is now one shape made of big curls, heavy at the shoulders, and the horns are proper ridged spirals.',
  build, animate, anims: ['idle', 'walk', 'windup', 'charge', 'dizzy', 'stomped', 'bounced'],
  hitbox: (o = {}) => { const L = LOOK[o.size] || LOOK.m, h = L.head / 1.24, top = 1.1 + L.hump * 2; return [
    { type: 'box', size: [0.9 * L.bulk, top - 0.08, 0.66], pos: [0, 0, 0.13], note: 'shoulders and front legs: solid down to the ground' },
    { type: 'box', size: [0.72 * L.bulk, 0.84 + L.hump * 0.3, 0.54], pos: [0, 0, -0.47], note: 'rump and back legs: solid down to the ground' },
    { type: 'box', size: [0.76 * L.bulk, 0.1, 0.6], pos: [0, top - 0.08, 0.13], bouncy: true, note: 'top of the shoulders: landing here stomps it and bounces Pip' },
    { type: 'box', size: [0.62 * L.bulk, 0.1, 0.52], pos: [0, 0.84 + L.hump * 0.3, -0.47], bouncy: true, note: 'top of the rump: the same' },
    { type: 'box', size: [0.42 * h, 0.52 * h, 0.56 * h], pos: [0, 0.74 - 0.27 * h, 0.76], note: 'head' },
    { type: 'box', size: [(0.62 + L.hornR * 1.7) * h, 0.5 * h, 0.3], pos: [0, 0.68 - 0.2 * h, 0.94 * h], sensor: true, note: 'horns and brow: hurts Pip while it charges, and tells the game when it rams a wall' },
  ]; },
  sizes: {
    s: { scale: 0.6, label: 'Tiny Ramrod', note: 'A lamb: big head, big round eyes, a small smile instead of a scowl, and stubby new horns.' },
    l: { scale: 1.6, label: 'Big Ramrod', note: 'Heavier shoulders, thicker horns with a longer curl, a scowl and a beard.' },
    xl: { scale: 2.5, label: 'Huge Ramrod', note: 'An old bull: horns that go round almost twice, a high hump, a long beard and a coat that hangs lower. A good fit: hitting a wall leaves it dizzy for longer.' },
  },
  bounce: 'The fleece sinks like a cushion and springs back up, the ears fly up, the horns dip and the woolly fringe wobbles last. When stomped it goes flat with its eyes shut, then pops back into shape.',
  notes: 'Old states map to animations: idle, wander = walk, aim and paw = windup, dash = charge, stunned = dizzy. Joints: body, chest, rump, head, lock (woolly fringe), browL/R, earL/R, jaw (beard), tail, hipXX/kneeXX/hoofXX with XX = FL, FR, BL, BR. The hooves are placed by a small leg solver, so set the body first. The red flash changes the materials, which belong to each copy of the model. The steam and the stars are part of the model (hidden when not needed), so the game only needs to add dust: at hoofFR while it paws and at all hooves while it charges.',
};
