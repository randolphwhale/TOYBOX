// Shellby: a pill-bug in a tin-toy helmet. The shell is a stack of overlapping plates that all turn on one axle between the two side
// buttons, like a visor. The front half of the yellow rim belongs to the lowest front plate: open, it is the brim over the face; shut,
// it drops down and completes the ring. Every plate is a surface turned about that axle, so they slide past each other without touching.
import * as K from '../kit.js';
const { V3, TAU, clamp, mix, sstep, THREE } = K;
const D2R = Math.PI / 180, HY = 0.205, RAD = 0.525, STEP = 0.026;
const CREAM = '#ffe9bd', TAN = '#f3a75c', RIM = '#ffc928', INK = '#1b2350';

// how each size is cut. front / back: how many sliding plates there are before and behind the fixed crown
const LOOK = {
  s: { front: 1, back: 1, head: 1.17, eye: 1.22, knob: 1.35, ant: 0.72, foot: 1.12 },
  m: { front: 2, back: 2, head: 1, eye: 1.12, knob: 1, ant: 1, foot: 1 },
  l: { front: 3, back: 2, head: 0.95, eye: 1.0, knob: 1.05, ant: 1, foot: 1.08, studs: 1, brow: 1 },
  xl: { front: 3, back: 3, head: 0.93, eye: 0.9, knob: 1.1, ant: 0.95, foot: 1.15, studs: 1, crest: 1, whiskers: 1 },
};
const shades = (color) => {
  const c = new THREE.Color(color), q = {}; c.getHSL(q); const mk = (h, s, l) => '#' + new THREE.Color().setHSL(((h % 1) + 1) % 1, clamp(s, 0, 1), clamp(l, 0, 1)).getHexString();
  const cool = q.h > 0.5 && q.h < 0.66 ? 0 : q.h > 0.14 && q.h <= 0.5 ? 0.018 : -0.02; // shade drifts toward blue on cool shells, toward red on warm ones
  return { main: '#' + c.getHexString(), dark: mk(q.h + cool, q.s, q.l * 0.62), lip: mk(q.h - cool * 0.6, q.s, Math.min(0.9, q.l + (1 - q.l) * 0.26)), deep: mk(q.h + cool, q.s * 0.6, q.l * 0.3) };
};
// outline of the shell seen from above: half way between a circle and a cushion. o = distance out from the base surface
const prof = (u, o) => { const a = u * Math.PI, c = Math.cos(a), s = Math.sin(a), n = 2 / 2.3; return [-Math.sign(c) * Math.pow(Math.abs(c), n) * (RAD + 0.012 + o), Math.pow(Math.max(0, s), n) * (RAD + o)]; };
const onShell = (u, th, o) => { const [x, r] = prof(u, o); return V3(x, HY + r * Math.sin(th), r * Math.cos(th)); };
// open grid (no wrap) with averaged normals, facing away from the axle (or toward it: inside)
function sheet(nu, rows, inside) {
  const pos = [], uv = [], idx = [];
  rows.forEach(([th, o], j) => { for (let i = 0; i <= nu; i++) { const p = onShell(mix(0.02, 0.98, i / nu), th, o); pos.push(p.x, p.y, p.z); uv.push(i / nu, j); } });
  const w = nu + 1; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); if (inside) K.flip(g); return K.smooth(g);
}
// face pictures, painted once and shared
const faces = {};
const MODES = ['open', 'shut', 'happy', 'wide', 'dizzy', 'left', 'right'];
function face(mode, L) {
  return faces[mode + L.eye + !!L.brow + !!L.whiskers] ??= K.sticker(224, (g) => {
    for (const s of [-1, 1]) {
      K.oval(g, s * 0.98, -0.36, 0.2, 0.145, '#ff9a86');
      g.save(); g.translate(s * 0.5, 0.17); const k = 0.52 * L.eye; g.scale(k, k);
      K.eye(g, { s, mode: { open: 0, shut: 1, happy: 2, wide: 5, dizzy: 4, left: 0, right: 0 }[mode], w: 0.62, h: 0.9, look: mode === 'left' ? [-0.2, 0] : mode === 'right' ? [0.2, 0] : [0, 0] });
      g.restore();
      if (L.brow && mode !== 'dizzy') K.line(g, [[s * 0.2, 0.6], [s * 0.5, 0.84, s * 0.82, 0.76]], '#a8622a', 0.13);
    }
    if (mode === 'wide' || mode === 'dizzy') K.oval(g, 0, -0.55, 0.11, 0.13, '#15152a');
    else if (!L.whiskers) K.line(g, [[-0.17, -0.48], [0, -0.64, 0.17, -0.48]], '#15152a', 0.075);
  }, 1.3);
}

function build(opts = {}) {
  const size = opts.size || 'm', L = LOOK[size] || LOOK.m, C = shades(opts.color || '#4d8dff'), M = new K.Model('shellby');
  const all = [], j = (n, p, x, y, z) => { const w = V3(x, y, z); const o = p ? M.J[p].userData.w : V3(0, 0, 0); const b = M.joint(n, p, [w.x - o.x, w.y - o.y, w.z - o.z]); b.userData.w = w; all.push(n); return b; };
  j('body', null, 0, 0, 0); j('spin', 'body', 0, 0, 0); j('core', 'spin', 0, 0, 0); j('shell', 'core', 0, HY, 0);
  const hz = 0.455, hy = HY + 0.1; j('head', 'core', 0, hy, hz);
  const shellG = [], bodyG = [], antG = [];
  const rigid = (g, name, color, fn) => {
    if (color) K.tint(g, () => color); if (fn) K.tint(g, fn);
    const n = g.attributes.position.count, i = all.indexOf(name), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let k = 0; k < n; k++) { si[k * 4] = i; sw[k * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
  };
  // ---- plates, each tucked under its neighbour nearer the crown
  const NU = size === 's' ? 14 : 18, F = L.front, B = L.back, cr0 = 70, cr1 = 114, top = Math.max(F, B);
  const plate = (name, th0, th1, layer, color, lip0, lip1) => {
    const o = layer * STEP, th = 0.021, n = Math.max(2, Math.round((th1 - th0) / 14)), a = th0 * D2R, b = th1 * D2R, e = 0.05; // e: angle the rolled lip takes up
    const rows = []; for (let i = 0; i <= n; i++) { const t = i / n; rows.push([mix(a + (lip0 ? e * 1.6 : 0), b - (lip1 ? e * 1.6 : 0), t), o + 0.004 * Math.sin(t * Math.PI)]); }
    shellG.push(rigid(sheet(NU, rows), name, color));
    const lip = (at, d) => { const r = [[at + d * e * 1.7, o - 0.001], [at + d * e * 1.3, o + 0.012], [at + d * e * 0.4, o + 0.012], [at, o + 0.002], [at, o - th]]; if (d > 0) r.reverse(); shellG.push(rigid(sheet(NU, r), name, C.lip)); };
    if (lip0) lip(a, 1); if (lip1) lip(b, -1);
    shellG.push(rigid(sheet(NU / 2, [[a, o - th], [(a + b) / 2, o - th], [b, o - th]], true), name, C.deep));
  };
  const col = (i) => (i % 2 ? C.dark : C.main);
  M.root.userData.plates = [];
  const fw = cr0 / F, bw = (180 - cr1) / B;
  for (let i = F; i >= 1; i--) { const n = 'front' + i; j(n, 'shell', 0, HY, 0); const lo = cr0 - fw * i; plate(n, lo, lo + fw + 5, top - i, col(i), i < F, false); M.root.userData.plates.push([n, i, lo]); }
  j('crown', 'shell', 0, HY, 0); plate('crown', cr0, cr1, top, col(0), true, true);
  for (let i = 1; i <= B; i++) { const n = 'back' + i; if (i < B) j(n, 'shell', 0, HY, 0); const hi = cr1 + bw * i; plate(i < B ? n : 'shell', hi - bw - 5, hi, top - i, col(i), false, i < B); }
  shellG.push(rigid(sheet(NU / 2, [68, 98, 128, 158, 188].map((a) => [a * D2R, -0.052]), true), 'shell', C.deep)); // lining: no daylight between the plates
  // ---- the rim: front half rides on the lowest front plate, back half stays put. Two round buttons cover the axle
  const half = (dir, name) => { const pts = []; for (let i = 0; i <= 16; i++) { const [x, r] = prof(mix(0.03, 0.97, i / 16), 0.006); pts.push(V3(x, HY, dir * r)); } shellG.push(rigid(K.tube(pts, 0.054, 0.05, { seg: 6, rings: 18 }), name, RIM, (x, y, z, nx, ny) => (ny < -0.2 ? [0.96, 0.84, 0.7] : 1))); };
  half(1, 'front' + F); half(-1, 'shell');
  const btn = K.lathe([[0.1, 0], [0.108, 0.03], [0.092, 0.062], [0.05, 0.07], [0, 0.071]], { seg: 14, smoothing: 1 });
  for (const s of [-1, 1]) { const x = RAD - 0.01 + top * STEP * 0.4; shellG.push(rigid(K.place(btn.clone(), { p: [s * x, HY, 0], r: [0, 0, -s * Math.PI / 2] }), 'shell', RIM)); shellG.push(rigid(K.place(K.lathe([[0.056, 0], [0.046, 0.016], [0, 0.022]], { seg: 10, smoothing: 1 }), { p: [s * (x + 0.066), HY, 0], r: [0, 0, -s * Math.PI / 2] }), 'shell', C.main)); }
  // ---- the knob on the crown
  const kt = (cr0 + cr1) / 2 * D2R, kr = RAD + top * STEP + 0.002, k = L.knob;
  j('knob', 'crown', 0, HY + Math.sin(kt) * kr, Math.cos(kt) * kr); const kp = M.J.knob.userData.w;
  const knob = K.lathe([[0.1, -0.02], [0.092, 0.012], [0.072, 0.026], [0.078, 0.04], [0.103, 0.058], [0.106, 0.084], [0.074, 0.118], [0, 0.132]].map((q) => [q[0] * k, q[1] * k]), { seg: 16, smoothing: 2 });
  const small = knob.clone(); shellG.push(rigid(knob.translate(kp.x, kp.y, kp.z), 'knob', RIM));
  if (L.studs) for (const [dir, n] of [[1, 'front' + F], [-1, 'shell']]) for (const u of [0.24, 0.41, 0.59, 0.76]) { const [x, r] = prof(u, 0.05); shellG.push(rigid(K.ball(0.026, 0.026, 0.026, 8).translate(x, HY, dir * r), n, C.dark)); }
  if (L.crest) for (const s of [-1, 1]) { const p = onShell(0.5 + s * 0.17, kt, top * STEP + 0.006); shellG.push(rigid(K.place(small.clone(), { s: 0.68, r: [0, 0, -s * 0.5], p }), 'crown', RIM)); }

  // ---- the soft one inside: belly, tail, six feet, head
  shellG.push(rigid(K.loft([[0, 0.24, 0.24], [0.012, 0.32, 0.32], [0.06, 0.415, 0.415], [0.13, 0.475, 0.475], [HY, 0.49, 0.49], [HY + 0.012, 0.44, 0.44]], { seg: 22, rings: 6 }), 'core', C.dark, (x, y) => mix(0.62, 1, sstep(0, 0.15, y))));
  j('chest', 'core', 0, HY, 0.06);
  bodyG.push(rigid(K.ball(0.385, 0.235, 0.35, 16).translate(0, HY + 0.02, 0.06), 'chest', CREAM, (x, y, z) => { const q = mix(0.72, 1, sstep(0.12, 0.36, z)); return [q + (1 - q) * 0.3, q, q]; })); // shoulders
  j('tail', 'core', 0, HY - 0.07, -0.4);
  bodyG.push(rigid(K.tube([V3(0, HY - 0.075, -0.36), V3(0, HY - 0.09, -0.5), V3(0, HY - 0.07, -0.61), V3(0, HY - 0.015, -0.69)], (v) => 0.085 * Math.sqrt(1 - v * v * 0.93), (v) => 0.07 * Math.sqrt(1 - v * v * 0.93), { seg: 9, rings: 7 }), 'tail', TAN));
  const FEET = [['F', 0.235, 0.27], ['M', 0.335, 0], ['B', 0.235, -0.27]], f = L.foot;
  M.each((s, side) => { for (const [n, x, z] of FEET) {
    const J = 'foot' + n + side; j(J, 'spin', s * x, 0.13, z);
    const g = K.loft([[0, 0.074, 0.092, 0.022], [0.014, 0.088, 0.108, 0.024], [0.05, 0.088, 0.106, 0.02], [0.095, 0.07, 0.076, 0.004], [0.15, 0.062, 0.064, 0], [0.2, 0.05, 0.05, 0]].map((q) => [q[0], q[1] * f, q[2] * f, q[3]]), { seg: 9, rings: 4 }); K.place(g, { r: [0, s * 0.18, 0], p: [s * x, 0, z] });
    bodyG.push(rigid(g, J, TAN, (a, y) => { const q = mix(0.7, 1, sstep(0, 0.05, y)); return [q + (1 - q) * 0.2, q, q]; }));
  } });
  const h = L.head, hp = (x, y, z) => [x * h, hy + y * h, hz + z * h];
  const headG = K.sculpt([
    { t: 'ball', p: hp(0, 0.03, 0), r: [0.262 * h, 0.21 * h, 0.225 * h] },
    { t: 'ball', p: hp(0.12, -0.075, 0.045), r: [0.165 * h, 0.12 * h, 0.17 * h], k: 0.09 },
    { t: 'limb', a: hp(0, -0.06, -0.05), b: [0, hy - 0.04, 0.1], r: [0.16 * h, 0.19], k: 0.06 },
  ], { res: 17, mirror: true, k: 0.08 });
  const faceG = K.weld(K.decal(headG, { from: hp(0, -0.012, 1), dir: [0, 0, -1], w: 0.5 * h, h: 0.385 * h, nx: 11, ny: 9, lift: 0.006 }));
  bodyG.push(rigid(headG, 'head', CREAM, (x, y, z) => { const q = mix(0.86, 1, sstep(hy - 0.2 * h, hy - 0.07 * h, y)); return [q + (1 - q) * 0.5, q, q]; }));
  bodyG.push(rigid(K.ball(0.043 * h, 0.034 * h, 0.036 * h, 10).translate(...hp(0, -0.045, 0.232)), 'head', '#ff9f7c'));
  // a little plate of its own over the forehead
  const cap = K.lathe([[1.0, -0.02], [1.075, -0.02], [1.095, 0.03], [1.06, 0.09]].map((q) => [q[0] * 0.8, q[1] + 0.6]), { seg: 18, smoothing: 1 }), dome = K.lathe([[0.848, 0.69], [0.72, 0.81], [0.52, 0.94], [0.27, 1.03], [0, 1.06]], { seg: 18, smoothing: 1 });
  for (const [g, c] of [[cap, C.lip], [dome, C.main]]) shellG.push(rigid(K.place(K.place(g, { r: [-0.42, 0, 0] }), { s: [0.262 * h, 0.21 * h, 0.225 * h], p: hp(0, 0.03, 0) }), 'head', c));
  M.each((s, side) => { // feelers: two joints each, so the tip trails behind
    const a = L.ant, P = [hp(s * 0.1, 0.19, 0.06), [s * 0.15, hy + 0.21 * h + 0.08 * a, hz + 0.12], [s * 0.25, hy + 0.21 * h + 0.13 * a, hz + 0.18]];
    j('ant' + side, 'head', ...P[0]); j('tip' + side, 'ant' + side, ...P[1]);
    const g = K.tube([V3(...P[0]).add(V3(0, -0.03, 0)), V3(...P[1]), V3(...P[2])], (v) => mix(0.024, 0.016, v), (v) => mix(0.024, 0.016, v), { seg: 6, rings: 5, up: V3(0, 0, 1) }), n = g.attributes.position.count; rigid(g, 'ant' + side, TAN);
    for (let i = 0; i < n; i++) { const w = sstep(P[1][1] - 0.05, P[1][1] + 0.04, g.attributes.position.getY(i)); g.attributes.skinIndex.setY(i, all.indexOf('tip' + side)); g.attributes.skinWeight.setXY(i, 1 - w, w); }
    antG.push(g, rigid(K.ball(0.048, 0.048, 0.048, 11).translate(...P[2]), 'tip' + side, C.main));
  });
  if (L.whiskers) for (const s of [-1, 1]) {
    const w = (fat, ...q) => K.tube(q.map((c) => V3(...hp(s * c[0], c[1], c[2]))), (v) => fat * h * Math.sqrt(Math.max(0.02, Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.86)))), (v) => fat * 0.8 * h * Math.sqrt(Math.max(0.02, Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.86)))), { seg: 8, rings: 8, up: V3(0, 0, 1) });
    bodyG.push(rigid(w(0.05, [0.0, -0.095, 0.222], [0.09, -0.125, 0.235], [0.19, -0.14, 0.205], [0.285, -0.095, 0.15]), 'head', '#fffaf0'), rigid(w(0.034, [0.035, 0.125, 0.192], [0.1, 0.152, 0.18], [0.175, 0.14, 0.15], [0.235, 0.09, 0.115]), 'head', '#fffaf0'));
  }
  const maps = Object.fromEntries(MODES.map((m) => [m, face(m, L)]));
  M.add(faceG, K.stickerMat(maps.open, { unique: true }), 'head', { p: [0, -hy, -hz], name: 'face', receive: true }); 
  M.skin(K.merge(bodyG), K.mat('#ffffff', { finish: 'skin' }), all, { name: 'soft' }); M.skin(K.merge(antG), K.mat('#ffffff', { finish: 'skin' }), all, { name: 'feelers', shadow: false }); M.skin(K.merge(shellG), K.mat('#ffffff', { finish: 'gloss', env: 0.05, spec: 0.3 }), all, { name: 'plates' });
  // three.js forgets this when only updateWorldMatrix is called, and then measures skinned models wrongly under a scaled parent
  M.root.traverse((o) => { if (o.isSkinnedMesh) o.updateWorldMatrix = function (a, b) { THREE.Object3D.prototype.updateWorldMatrix.call(this, a, b); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; });
  M.root.userData.maps = maps; M.root.userData.front = F; M.root.userData.back = B; const R = M.bake(); animate(R, 0, { anim: 'idle' }); return R;
}

// ---------- movement. Everything goes through one pose: how far open, how far out, how high
function pose(G, o) {
  const U = G.userData, J = U.model.rest(), F = U.front, q = { open: 1, out: 1, legs: 1, lift: 0.1, ripple: 0, rp: 0, lean: 0.06, tail: 0, ant: [0, 0], tip: [0, 0], antOut: null, squash: 0, nod: 0, turn: 0, tilt: 0, hy: 0, pop: 0, knob: 0, roll: 0, pitch: 0, face: 'open', ...o };
  J.core.position.y = q.lift; K.squash(J.body, q.squash); J.core.rotation.set(q.pitch, 0, q.roll);
  // plates: open, they fan up under the crown and leave an even step showing
  const wide = Array.isArray(q.open) ? q.open.reduce((a, b) => a + b, 0) / q.open.length : q.open; J.shell.rotation.x = -q.lean * wide;
  const step = (G.userData.front > 2 ? 11.5 : 17), edge = 70, gap = 70 / F;
  for (let i = 1; i <= F; i++) { const shut = edge - gap * i, up = edge - step * i, op = Array.isArray(q.open) ? q.open[i - 1] : q.open; J['front' + i].rotation.x = -(mix(shut, up, op) - shut) * D2R + Math.sin(q.rp - i * 0.9) * q.ripple * i * 2 / F - q.pop * 0.05 * i; }
  for (let i = 1; i < U.back; i++) J['back' + i].rotation.x = Math.sin(q.rp + 1 + i * 0.9) * q.ripple * 1.2 + q.pop * 0.05;
  J.crown.rotation.x = Math.sin(q.rp) * q.ripple * 0.5; J.knob.scale.set(1 + q.knob * 0.4, 1 - q.knob, 1 + q.knob * 0.4);
  // the soft one: pulled in, it shrinks a little and sits back in the dark
  const out = q.out, hs = mix(0.8, 1, clamp(out, 0, 1)); J.head.position.z = mix(0.02, J.head.position.z, out); J.head.position.y += mix(-0.03, 0, out) + q.hy; J.head.scale.setScalar(hs); J.head.rotation.set(q.nod, q.turn, q.tilt);
  J.chest.position.z -= (1 - clamp(out * 1.3, 0, 1)) * 0.17; J.chest.scale.setScalar(mix(0.8, 1, clamp(out, 0, 1)));
  const ao = clamp(q.antOut ?? out, 0, 1);
  ['L', 'R'].forEach((k, i) => { const s = i ? 1 : -1; J['ant' + k].scale.setScalar(Math.max(0.01, sstep(0, 1, ao))); J['ant' + k].rotation.set(q.ant[i] + (1 - ao) * 1.1, 0, -s * q.ant[i] * 0.3); J['tip' + k].rotation.set(q.tip[i], 0, 0); });
  J.tail.rotation.y = q.tail; J.tail.scale.setScalar(Math.max(0.01, clamp(q.legs, 0, 1)));
  for (const n of ['footFL', 'footML', 'footBL', 'footFR', 'footMR', 'footBR']) { const l = clamp(q.legs, 0, 1); J[n].scale.setScalar(Math.max(0.01, l)); J[n].position.multiplyScalar(mix(0.6, 1, l)); J[n].position.y = 0.13 + (1 - l) * 0.05; }
  const f = G.getObjectByName('face'); if (f) { f.material.map = U.maps[q.face]; f.visible = out > -0.5; }
  return J;
}
const spring = (t, hz, d) => (t < 0 ? 0 : 1 - Math.exp(-t * d) * Math.cos(t * hz * TAU)); // 0 to 1 with an overshoot
const seg = (u, a, b) => sstep(a, b, u);
const blinkAt = (t) => (t % 3.1 < 0.11 ? 'shut' : 'open');

function animate(G, t, { anim = 'idle' } = {}) {
  const S = Math.sin;
  if (anim === 'walk') {
    const w = t * TAU * 1.7, J = pose(G, { open: 1.05, ripple: 0.034, rp: w, lift: 0.104 + Math.abs(S(w)) * 0.014, roll: S(w) * 0.05, pitch: S(w * 2) * 0.012, nod: S(w * 2 - 0.6) * 0.05, turn: S(t * 1.3) * 0.16, tilt: -S(w - 0.4) * 0.05, hy: S(w * 2 - 0.5) * 0.008, tail: S(w - 1) * 0.4, ant: [S(w * 2 - 1) * 0.16, S(w * 2 - 1.5) * 0.16], tip: [S(w * 2 - 2.1) * 0.3, S(w * 2 - 2.6) * 0.3], face: blinkAt(t) });
    // six feet in a wave from back to front, the two sides half a step apart
    [['B', 0], ['M', 1], ['F', 2]].forEach(([n, i]) => ['L', 'R'].forEach((k, s) => { const p = w - i * 1.15 + s * Math.PI, f = J['foot' + n + k], up = Math.max(0, Math.cos(p)); f.position.z += S(p) * 0.075; f.position.y += up * 0.055; f.rotation.x = -up * 0.35; }));
  } else if (anim === 'tuck') {
    const u = t % 2.6, shut = u - 0.42, fr = [], F = G.userData.front;
    const gasp = seg(u, 0.05, 0.2) * (1 - seg(u, 0.34, 0.44)), back = seg(u, 2.05, 2.4), inn = seg(u, 0.3, 0.46) - seg(u, 2.08, 2.36);
    for (let i = 1; i <= F; i++) { const d = shut - (F - i) * 0.05; const c = clamp(d < 0 ? 0 : d < 0.13 ? (d / 0.13) ** 2 : 1 - Math.exp(-(d - 0.13) * 9) * Math.abs(S((d - 0.13) * 17)) * 0.16, 0, 1); fr.push(mix(1 + gasp * 0.12, 0, c) + back * spring(u - 2.1 - (F - i) * 0.04, 2.4, 8)); }
    const drop = shut < 0.1 ? 0 : 1, thud = K.jelly(shut - 0.2, 4.5, 8) * (shut > 0.2 ? 1 : 0) * (1 - back), legs = 1 - seg(u, 0.4, 0.54) + seg(u, 2.05, 2.25);
    const lift = mix(0.1 + gasp * 0.05, 0, drop * seg(shut, 0.08, 0.2)) + back * 0.1;
    pose(G, { open: fr, out: 1 - inn, legs, lift, squash: -gasp * 0.05 + thud * 0.13, knob: thud * 0.3, pop: thud * 0.6, roll: S(u * 30) * 0.03 * Math.exp(-Math.max(0, shut - 0.2) * 5) * (shut > 0.2 ? 1 : 0), ant: [-gasp * 0.5, -gasp * 0.5], tip: [-gasp * 0.5, -gasp * 0.5], face: u > 0.05 && u < 1.2 ? 'wide' : 'open' });
  } else if (anim === 'peek') {
    const u = t % 4, feel = seg(u, 0.35, 0.6) - seg(u, 3.3, 3.42), look = seg(u, 0.9, 1.25) - seg(u, 3.3, 3.42), wob = u < 0.5 ? S(u * 42) * 0.035 * S(u / 0.5 * Math.PI) : 0, clack = u > 3.42 ? K.jelly(u - 3.42, 5, 9) : 0;
    const side = seg(u, 1.4, 1.6) * -1 + seg(u, 2.0, 2.25) * 2 - seg(u, 2.75, 2.9);
    pose(G, { open: 0.66 * look + 0.2 * feel, lean: 0, out: 0.44 * look, legs: 0, lift: 0, antOut: feel, roll: wob, squash: clack * 0.07, pop: clack * 0.4, turn: side * 0.17, tilt: side * 0.06, hy: 0.03 * look - 0.03 * (1 - look), ant: [1.5 - look * 0.15 + S(u * 9) * 0.14 * feel, 1.5 - look * 0.15 + S(u * 9 + 1.2) * 0.14 * feel], tip: [S(u * 9 - 1) * 0.3, S(u * 9 + 0.2) * 0.3], face: side < -0.5 ? 'left' : side > 0.5 ? 'right' : u > 1.25 && u < 1.36 ? 'shut' : 'open' });
  } else if (anim === 'spin') {
    const J = pose(G, { open: 0, out: 0, legs: 0, lift: 0.012 + Math.abs(S(t * 13)) * 0.012, lean: 0, squash: 0.03 + S(t * 26) * 0.012, antOut: 0 });
    J.spin.rotation.y = -t * 17; J.body.rotation.set(S(t * 8) * 0.045, 0, Math.cos(t * 8) * 0.045);
  } else if (anim === 'stomped') {
    const u = t % 2, hit = u - 0.12, on = hit > 0 ? 1 : 0, j = hit > 0 ? K.jelly(hit, 3.6, 5.5) : 0, back = seg(u, 1.6, 1.86), shut = on * (1 - back) * seg(hit, 0.025, 0.09);
    pose(G, { open: 1 - shut * (1 - Math.max(0, hit < 0.6 ? S(hit * 24) * Math.exp(-hit * 8) * 0.16 : 0)), out: 1 - on * seg(hit, 0, 0.055) + back, antOut: 1 - on * seg(hit, -0.02, 0.025) + seg(u, 1.72, 1.86), legs: 1 - on * seg(hit, 0, 0.06) + back, lift: 0.1 * (1 - on * seg(hit, 0, 0.06) + back), squash: j * 0.36 * (1 - back), pop: -j * 0.9 * (1 - back), knob: Math.max(0, j) * 0.65 * (1 - back), roll: on * S(hit * 22) * 0.07 * Math.exp(-hit * 3.2), pitch: on * Math.cos(hit * 22) * 0.05 * Math.exp(-hit * 3.2), face: u > 0.05 && u < 1.7 ? 'wide' : 'open' });
  } else if (anim === 'bounced' || anim === 'shell') {
    const boing = anim === 'bounced', u = t % (boing ? 1.6 : 2.4), j = u > 0.1 ? K.jelly(u - 0.1, 3.4, 4.6) : 0, r = u - 1.2, jig = !boing && r > 0 && r < 0.6 ? S(r * 32) * 0.05 * S(r / 0.6 * Math.PI) : 0;
    pose(G, { open: boing ? Math.max(0, -j) * 0.16 : Math.abs(jig) * 0.8, lean: 0, out: 0, legs: 0, lift: Math.abs(jig) * 0.25, squash: boing ? j * 0.3 : S(t * TAU / 2.4) * 0.008, pop: boing ? -j : 0, knob: boing ? Math.max(0, j) * 0.6 : 0, roll: jig });
  } else {
    const u = t % 5.2, shrug = u > 3.4 ? Math.exp(-(u - 3.4) * 4) * S((u - 3.4) * 20) : 0, br = S(t * 2.4), look = seg(u, 0.8, 1.05) - 2 * seg(u, 1.9, 2.2) + seg(u, 3, 3.3), tw = u > 2.5 && u < 2.9 ? S((u - 2.5) * 32) * 0.22 : 0;
    pose(G, { lift: 0.1 + br * 0.006, squash: br * 0.012, ripple: 0.022, rp: t * 2.4, pop: shrug * 1.2, roll: shrug * 0.03, turn: look * 0.3, tilt: look * 0.07, nod: br * 0.02, tail: S(t * 3.1) * 0.22, ant: [br * 0.06 + tw, br * 0.06], tip: [S(t * 2.4 - 0.9) * 0.14 + tw, S(t * 2.4 - 1.2) * 0.14], face: look > 0.6 ? 'right' : look < -0.6 ? 'left' : u > 3.42 && u < 3.9 ? 'happy' : blinkAt(t) });
  }
}

const shellHit = [
  { type: 'cylinder', size: [0.56, 0.28], pos: [0, 0, 0], note: 'the rim: touch it and it is kicked away from you' },
  { type: 'cylinder', size: [0.47, 0.3], pos: [0, 0.28, 0], note: 'upper dome' },
  { type: 'cylinder', size: [0.3, 0.3], pos: [0, 0.58, 0], bouncy: true, note: 'crown and knob: landing here kicks it and bounces Pip' },
];
export default {
  id: 'enemy_shell', label: 'Shellby', family: 'Enemies',
  blurb: 'Shellby is still a sweet cream face under a blue banded dome with a yellow rim and knob. Now the bands are real overlapping plates that slide like a visor: they open for walking and drop shut to make the shell you kick.',
  bounce: 'Pip lands on the crown: the plates clack shut, head, feet and tail vanish, the dome squashes flat and springs back, and the knob dips and pops up. A shell that is already shut squashes, its plates spread for a moment, then it rings and settles.',
  notes: 'Shell colour: opts.color (any colour; the darker bands and light edges are worked out from it). Joints: front1..n (front plates, the last one carries the front half of the rim), back1..n, crown and knob turn about the side buttons; spin turns the whole shell when kicked; head, antL/R and tipL/R, chest, tail, foot(F, M, B)(L, R). Order in play: walk, stomped (0.12 to 1.5 s of it), then the Shell view: shell while waiting, peek before it wakes, spin once kicked. bounced is for landing on a shut shell. tuck is the unhurried version, for when it is startled. Swap to the Shell hitbox as soon as it shuts. All movement is a function of time and never needs a reset.',
  build, animate, anims: ['idle', 'walk', 'tuck', 'peek', 'spin', 'stomped', 'bounced'],
  hitbox: [
    { type: 'cylinder', size: [0.55, 0.38], pos: [0, 0, 0], note: 'feet, underside and rim: touching these hurts Pip' },
    { type: 'sphere', size: [0.25], pos: [0, 0.4, 0.46], note: 'head: touching it hurts Pip' },
    { type: 'cylinder', size: [0.47, 0.3], pos: [0, 0.38, 0], bouncy: true, note: 'upper dome: a stomp shuts the shell' },
    { type: 'cylinder', size: [0.3, 0.3], pos: [0, 0.68, -0.02], bouncy: true, note: 'crown and knob: a stomp shuts the shell' },
  ],
  sizes: { s: { scale: 0.6, label: 'Tiny Shellby', note: 'A baby: big head and eyes, short feelers, an oversized knob and only three plates.' }, l: { scale: 1.6, label: 'Big Shellby', note: 'Stern brows, an extra front plate and rivets round the rim. The kicked shell could knock over more before it stops.' }, xl: { scale: 2.5, label: 'Huge Shellby', note: 'A grand old one: white moustache and eyebrows, seven plates, rivets and three knobs on the crown. The kicked shell could start slowly and then be hard to stop.' } },
  variants: [{ label: 'Blue', opts: { color: '#4d8dff' } }, { label: 'Grape', opts: { color: '#9a62ea' } }, { label: 'Tangerine', opts: { color: '#ff8436' } }, { label: 'Raspberry', opts: { color: '#f0508c' } }],
  views: [{ label: 'Walking' }, { label: 'Shell', build, animate, anims: ['shell', 'peek', 'spin', 'bounced'], hitbox: shellHit }],
};
