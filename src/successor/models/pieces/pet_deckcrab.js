// Deckcrab: a crab that is a little ship. Crabs walk sideways and so does a boat seen from its side, so the two pointed ends of the hull
// are its left and right, the face is painted on the side of the hull, and its back is a planked deck with a rope rail.
// It scrubs decks with the bristles under its claws and salutes with one of them.
import * as K from '../kit.js';
const { V3, TAU, clamp, mix, sstep, THREE } = K;
const NAVY = '#17377f', CREAM = '#fff1cf', RED = '#f0392f', INK = '#15152a';
const RX = 0.53, RZ = 0.385, Y0 = 0.125, HH = 0.435, RISE = 0.18, PIV = 0.34;

// ---------- the hull as one formula: a = angle round it (0 = front), v = 0 keel .. 1 rail
const PROF = [[0, 0, 0], [0.4, 0.58, 0.012], [0.6, 0.83, 0.13], [0.77, 0.98, 0.37], [0.91, 1.02, 0.68], [1, 0.95, 1]]; // [share of RX, share of RZ, height]
const prof = (v) => { const x = clamp(v, 0, 1) * (PROF.length - 1), i = Math.min(PROF.length - 2, Math.floor(x)), t = x - i, q = (j) => PROF[clamp(j, 0, PROF.length - 1)]; return [0, 1, 2].map((k) => K.cr(q(i - 1)[k], q(i)[k], q(i + 1)[k], q(i + 2)[k], t)); };
const plan = (a) => { const s = Math.sin(a), c = Math.cos(a); return [Math.sign(s) * Math.pow(Math.abs(s), 0.94), Math.sign(c) * Math.pow(Math.abs(c), 1.42)]; };
const sheer = (x) => RISE * Math.pow(Math.abs(x), 2.3);
function hull(a, v) { const [px, pz, py] = prof(v), [s, c] = plan(a), h = Math.max(0, py); return V3(s * px * RX, Y0 + HH * h + sheer(s) * Math.pow(h, 1.15), c * pz * RZ); }
// a patch of any formula surface, with true normals so that neighbouring patches of different colours meet without a crease
function patch(fn, nu, nv, u0, u1, v0, v1, out = null) {
  const pos = [], nor = [], uv = [], idx = [], e = 0.004;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = mix(u0, u1, i / nu), k = j / nv, v = mix(typeof v0 === 'function' ? v0(u) : v0, typeof v1 === 'function' ? v1(u) : v1, k), p = fn(u, v);
    const n = fn(u + e, v).sub(fn(u - e, v)).cross(fn(u, Math.min(1, v + e)).sub(fn(u, Math.max(0.0005, v - e)))); if (n.lengthSq() < 1e-14) n.set(0, -1, 0); n.normalize();
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(i / nu, k);
  }
  const w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

const shades = (color) => { const c = new THREE.Color(color), q = {}; c.getHSL(q); const mk = (h, s, l) => '#' + new THREE.Color().setHSL((h + 1) % 1, clamp(s, 0, 1), clamp(l, 0, 1)).getHexString(); return { main: color, dark: mk(q.h + 0.02, q.s, q.l * 0.72), deep: mk(q.h + 0.035, q.s * 0.95, q.l * 0.42), lite: mk(q.h - 0.015, q.s, Math.min(0.92, q.l + (1 - q.l) * 0.35)) }; };

// ---------- pictures
let deckTex, ropeTex; const faces = {};
const deckPic = () => deckTex ??= K.paint(256, 192, (g, w, h) => {
  const N = 7, r = K.rng(4); g.fillStyle = '#f2b45c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < N; i++) { g.fillStyle = ['#f6bd68', '#efae55', '#f9c676'][(i * 2) % 3]; g.fillRect(0, i * h / N, w, h / N); }
  g.fillStyle = '#b87431'; for (let i = 1; i < N; i++) g.fillRect(0, i * h / N - 2, w, 4);
  [[1, 0.36], [2, 0.68], [3, 0.27], [4, 0.62], [5, 0.4]].forEach(([i, x]) => { g.fillStyle = '#b87431'; g.fillRect(x * w - 2, i * h / N, 4, h / N); g.fillStyle = '#c98a45'; for (const d of [-9, 9]) { g.beginPath(); g.arc(x * w + d, (i + 0.5) * h / N, 2.6, 0, TAU); g.fill(); } });
});
const ropePic = () => ropeTex ??= K.paint(64, 32, (g, w, h) => { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); g.strokeStyle = '#eec587'; g.lineWidth = 9; for (const o of [-64, 0, 64]) { g.beginPath(); g.moveTo(o - 8, -4); g.lineTo(o + 72, 36); g.stroke(); } }, { wrap: true });
const MODES = ['open', 'shut', 'happy', 'brave', 'hurt', 'dizzy', 'wide', 'left', 'right', 'sleep'];
const FW = 0.72, FH = 0.4, FY = 0.36; // the face picture on the hull, metres
const face = (mode) => faces[mode] ??= K.sticker(224, (g) => {
  const S = 1 / (FH / 2); g.scale(S, S); g.translate(0, -FY); // now in metres
  for (const s of [-1, 1]) {
    K.oval(g, s * 0.252, 0.318, 0.042, 0.029, '#ff8f86');
    g.save(); g.translate(s * 0.116, 0.404); g.scale(0.14, 0.138);
    if (mode === 'hurt') K.line(g, [[-s * -0.5, 0.5], [-s * 0.45, 0.02], [-s * -0.5, -0.46]], INK, 0.2);
    else if (mode === 'sleep') K.line(g, [[-0.6, 0], [0, -0.55, 0.6, 0]], INK, 0.18);
    else K.eye(g, { s, w: 0.66, h: 0.96, mode: { open: 0, shut: 1, happy: 2, brave: 0, dizzy: 4, wide: 5, left: 0, right: 0 }[mode], look: mode === 'left' ? [-0.2, 0] : mode === 'right' ? [0.2, 0] : [0, 0] });
    if (mode === 'brave') K.poly(g, [[-0.9 * s, 0.38], [0.9 * s, 0.92], [0.9 * s, 1.35], [-0.9 * s, 0.82]], NAVY);
    g.restore();
  }
  if (mode === 'happy' || mode === 'brave') { K.poly(g, [[-0.075, 0.268], [0, 0.262, 0.075, 0.268], [0.06, 0.188, 0, 0.186], [-0.06, 0.188, -0.075, 0.268]], '#7a1f2e'); K.oval(g, 0, 0.206, 0.036, 0.017, '#ff7d78'); }
  else if (mode === 'wide' || mode === 'dizzy') K.oval(g, 0, 0.236, 0.027, 0.032, '#7a1f2e');
  else if (mode === 'hurt') K.line(g, [[-0.05, 0.225], [-0.025, 0.262, 0, 0.235], [0.025, 0.208, 0.05, 0.243]], INK, 0.017);
  else if (mode === 'sleep') K.oval(g, 0.0, 0.242, 0.018, 0.013, '#7a1f2e');
  else K.line(g, [[-0.062, 0.266], [0, 0.2, 0.062, 0.266]], INK, 0.018);
}, FW / FH);

// ---------- build
const FEET = [['F', 0.33, 0.265], ['B', 0.36, -0.25]];
const CLAW = [0.565, 0.265, 0.235], CROT = [0.22, -0.25, 0.1]; // right claw: wrist and rest angle
function build(opts = {}) {
  const C = shades(opts.color || '#2f93f5'), M = new K.Model('deckcrab'), all = [], W = {};
  const j = (n, p, x, y, z) => { const o = p ? W[p] : [0, 0, 0]; M.joint(n, p, [x - o[0], y - o[1], z - o[2]]); W[n] = [x, y, z]; all.push(n); };
  j('base', null, 0, 0, 0); j('body', 'base', 0, PIV, 0); j('deck', 'body', 0, 0.5, 0); j('tail', 'body', 0, 0.5, -0.37);
  // colour a shape and tie it to one joint, or to two with fn(x, y, z) = share of the second
  const on = (g, a, color, b = null, fn = null, sh = null) => {
    if (color) K.tint(g, () => color); if (sh) K.tint(g, sh);
    const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const w = b ? clamp(fn(p.getX(i), p.getY(i), p.getZ(i)), 0, 1) : 0; si[i * 4] = all.indexOf(a); sw[i * 4] = 1 - w; if (b) { si[i * 4 + 1] = all.indexOf(b); sw[i * 4 + 1] = w; } }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
  };
  const soft = [], rope = [];
  // --- hull: cream below the waterline, blue above
  const water = (a) => 0.555 - 0.05 * Math.pow(Math.abs(Math.sin(a)), 2), band = 0.9, NU = 34;
  const under = (x, y) => { const q = mix(0.66, 1, sstep(0.12, 0.25, y)); return [q + (1 - q) * 0.35, q, q + (1 - q) * 0.2]; };
  soft.push(on(patch(hull, NU, 5, 0, TAU, 0, water), 'body', CREAM, null, null, under));
  soft.push(on(patch(hull, NU, 4, 0, TAU, water, band), 'body', C.main), on(patch(hull, NU, 1, 0, TAU, band, 1), 'body', C.dark));
  // inner wall of the rail, down to below the deck
  const inner = (a, v) => { const p = hull(a, 1), k = 0.93 - 0.02 * v; return V3(p.x * k, p.y - v * 0.13, p.z * k); };
  soft.push(on(patch(inner, 26, 1, 0, TAU, 0, 1), 'body', C.dark));
  // --- deck
  const DZ = RZ * 0.95, dk = (a, r) => { const p = hull(a, 1), x = p.x * 0.945 * r, z = p.z * 0.945 * r; return V3(x, Y0 + HH - 0.045 + sheer(x / RX) + 0.022 * (1 - (z / DZ) ** 2), z); };
  const deck = patch((a, r) => dk(-a, r), 26, 4, 0, TAU, 0.0, 1); { const p = deck.attributes.position, uv = deck.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.0 + 0.5, p.getZ(i) / 0.74 + 0.5); }
  deck.computeVertexNormals(); K.tint(deck, (x, y, z) => mix(0.72, 1, sstep(1, 0.8, Math.hypot(x / (RX * 0.95), z / DZ))));
  M.add(deck, K.mat('#ffffff', { finish: 'matte', map: deckPic() }), 'deck', { p: [0, -0.5, 0], name: 'planks' });
  // --- rope rail and the knot behind, whose loose ends are its tail
  const rail = []; for (let i = 0; i < 32; i++) { const p = hull(i / 32 * TAU, 1); rail.push(V3(p.x * 0.99, p.y + 0.012, p.z * 0.99)); }
  const roped = (g, len) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len, uv.getX(i)); return g; };
  const railG = K.tube(rail, 0.047, 0.047, { seg: 7, rings: 38, closed: true }); { const uv = railG.attributes.uv, w = 8; for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.floor(i / w) / 38 * 21, (i % w) / 7); }
  rope.push(on(railG, 'body'));
  rope.push(on(roped(K.place(K.ball(0.075, 0.06, 0.055, 10), { p: [0, 0.555, -0.395] }), 2), 'tail'));
  for (const s of [-1, 1]) rope.push(on(roped(K.tube([V3(s * 0.02, 0.55, -0.4), V3(s * 0.075, 0.5, -0.455), V3(s * 0.09, 0.42, -0.475), V3(s * 0.12, 0.35, -0.5)], (v) => mix(0.028, 0.042, v * v), (v) => mix(0.028, 0.042, v * v), { seg: 6, rings: 5, up: V3(0, 0, 1) }), 3), 'tail'));
  // --- legs, claws, feelers
  M.each((s, k) => {
    for (const [n, x, z] of FEET) {
      const f = 'foot' + n + k, zz = Math.sign(z); j(f, 'base', s * x, 0.04, z);
      const g = K.tube([V3(s * (x - 0.19), 0.25, z * 0.5), V3(s * (x + 0.0), 0.225, z * 0.93), V3(s * (x + 0.035), 0.13, z + zz * 0.03), V3(s * x, 0.002, z + zz * 0.035)], (v) => 0.066 * (1 - 0.42 * v * v) * Math.sqrt(1 - Math.pow(v, 9) * 0.8), (v) => 0.066 * (1 - 0.42 * v * v) * Math.sqrt(1 - Math.pow(v, 9) * 0.8), { seg: 8, rings: 7, up: V3(0.2, 0, 1) });
      soft.push(on(g, 'body', null, f, (a, y) => sstep(0.22, 0.08, y), (a, y) => (y < 0.075 ? C.deep : C.dark)));
    }
    // claw, built upright round its wrist and then leaned
    const c = 'claw' + k, t = 'thumb' + k, m = new THREE.Matrix4().compose(V3(s * CLAW[0], CLAW[1], CLAW[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(CROT[0], s * CROT[1], s * CROT[2])), V3(1, 1, 1));
    j(c, 'body', s * CLAW[0], CLAW[1], CLAW[2]); const tp = V3(-s * 0.05, 0.09, 0).applyMatrix4(m); j(t, c, tp.x, tp.y, tp.z);
    const inv = m.clone().invert(), q = V3(), bristle = (x, y, z) => { q.set(x, y, z).applyMatrix4(inv); return Math.abs(Math.hypot(q.x / 1.08, q.z)) > mix(0.1, 0.076, clamp((q.y + 0.108) / 0.086, 0, 1)) ? 1 : [0.9, 0.76, 0.56]; };
    const put = (g) => { if (s < 0) g = K.mirrorX(g); return g.applyMatrix4(m); };
    const lerp = (l) => (v) => { const x = v * (l.length - 1), i = Math.min(l.length - 2, Math.floor(x)); return K.cr(l[Math.max(0, i - 1)], l[i], l[i + 1], l[Math.min(l.length - 1, i + 2)], x - i); };
    soft.push(on(put(K.tube([V3(0, 0.0, 0), V3(0.004, 0.09, 0), V3(0.05, 0.165, 0), V3(0.088, 0.25, 0), V3(0.076, 0.325, 0.005), V3(0.012, 0.38, 0.015)], lerp([0.066, 0.122, 0.112, 0.076, 0.05, 0.01]), lerp([0.062, 0.1, 0.095, 0.074, 0.05, 0.01]), { seg: 11, rings: 11, up: V3(0, 0, 1) })), c, C.main));
    soft.push(on(put(K.tube([V3(-0.02, 0.06, 0), V3(-0.095, 0.11, 0), V3(-0.142, 0.185, 0), V3(-0.13, 0.25, 0.004), V3(-0.082, 0.295, 0.012)], lerp([0.06, 0.066, 0.056, 0.038, 0.01]), lerp([0.06, 0.064, 0.056, 0.038, 0.01]), { seg: 9, rings: 8, up: V3(0, 0, 1) })), t, C.main));
    // the scrubbing brush it stands on: a wooden block with cream bristles
    soft.push(on(put(K.loft([[-0.028, 0.085, 0.08], [-0.022, 0.1, 0.092], [0.026, 0.1, 0.092], [0.034, 0.06, 0.056]], { seg: 14, rings: 3 })), c, '#e79a3f'));
    soft.push(on(put(K.loft([[-0.108, 0.108, 0.1], [-0.022, 0.084, 0.076]], { seg: 24, rings: 1, capB: false, f: (u) => (Math.round(u * 24) % 2 ? 1.06 : 0.92) })), c, CREAM, null, null, bristle));
    const E = [s * 0.4, 0.35, 0.1], A = K.tube([V3(...E), V3(s * 0.5, 0.33, 0.13), V3(s * CLAW[0], CLAW[1] + 0.04, CLAW[2] - 0.03)], 0.052, 0.052, { seg: 7, rings: 5 });
    soft.push(on(A, 'body', C.dark, c, (x) => sstep(0.41, 0.54, Math.abs(x))));
    // feelers
    const R0 = hull(0.42, 1), P = [[s * R0.x * 0.99, R0.y + 0.012, R0.z * 0.98], [s * 0.232, 0.69, 0.365], [s * 0.285, 0.79, 0.375]]; j('ant' + k, 'body', ...P[0]); j('tip' + k, 'ant' + k, ...P[1]);
    soft.push(on(K.tube(P.map((q) => V3(...q)), (v) => mix(0.03, 0.02, v), (v) => mix(0.03, 0.02, v), { seg: 6, rings: 5, up: V3(0, 0, 1) }), 'ant' + k, C.deep, 'tip' + k, (x, y) => sstep(0.62, 0.74, y)));
    soft.push(on(K.ball(0.068, 0.068, 0.068, 11).translate(s * 0.292, 0.82, 0.372), 'tip' + k, RED));
  });
  // --- face
  const faceG = K.weld(K.decal(patch(hull, 40, 14, -1.45, 1.45, 0.05, 1), { from: [0, FY, 1], dir: [0, 0, -1], w: FW, h: FH, nx: 14, ny: 8, lift: 0.004 })), maps = Object.fromEntries(MODES.map((m) => [m, face(m)]));
  M.add(faceG, K.stickerMat(maps.open, { unique: true }), 'body', { p: [0, -PIV, 0], name: 'face' });
  M.socket('cargo', 'deck', [0, 0.04, 0]);
  M.skin(K.merge(soft), K.mat('#ffffff', { finish: 'satin' }), all, { name: 'crab' });
  M.skin(K.merge(rope), K.mat('#ffffff', { finish: 'cloth', map: ropePic() }), all, { name: 'rope' });
  M.root.traverse((o) => { if (o.isSkinnedMesh) o.updateWorldMatrix = function (a, b) { THREE.Object3D.prototype.updateWorldMatrix.call(this, a, b); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; });
  M.root.userData.maps = maps; return M.bake();
}
// ---------- movement: one pose that everything is described in
// claw: [x outward, y, z, lean x, turn y, lean z inward] added to the rest pose; foot: [x, y, z] added
const T0 = [0, 0, 0, 0, 0, 0];
function pose(G, o) {
  const U = G.userData, J = U.model.rest(), q = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sq: 0, dip: 0, clawL: T0, clawR: T0, snapL: 0, snapR: 0, ant: [0, 0], antX: 0, tip: [0, 0], tipX: 0, tail: 0, tailX: 0, feet: null, follow: 0, face: 'open', ...o };
  const B = J.body; B.position.set(q.x, PIV + q.y - q.sq * 0.2, q.z); B.rotation.set(q.rx, q.ry, q.rz); K.squash(B, q.sq);
  J.deck.position.y -= q.dip;
  M2.forEach(([k, s], i) => {
    const c = q['claw' + k], C = J['claw' + k]; C.position.x += s * c[0]; C.position.y += c[1]; C.position.z += c[2]; C.rotation.set(c[3], s * c[4], s * c[5]);
    J['thumb' + k].rotation.z = s * -0.5 * q['snap' + k]; // 1 = shut, below 0 = wide open
    const a = J['ant' + k]; a.rotation.set(q.antX, 0, -s * q.ant[i]); J['tip' + k].rotation.set(q.tipX, 0, -s * q.tip[i]);
    for (const [n, , ] of FEET) { // feet stay on the ground while the body moves, unless told to go with it
      const f = J['foot' + n + k], d = q.feet?.[n + k]; if (d) { f.position.x += d[0]; f.position.y += d[1]; f.position.z += d[2]; }
      if (q.follow) { TMP.copy(f.position); TMP.y -= PIV; TMP.applyEuler(B.rotation).add(B.position); f.position.lerp(TMP, q.follow); f.quaternion.slerp(B.quaternion, q.follow); }
    }
  });
  J.tail.rotation.set(q.tailX, 0, q.tail);
  const f = G.getObjectByName('face'); if (f) f.material.map = U.maps[q.face];
  return J;
}
const M2 = [['L', -1], ['R', 1]], TMP = V3(), S = Math.sin;
const span = (u, a, b, c, d) => sstep(a, b, u) - sstep(c, d, u);           // up between a and b, down between c and d
const mixA = (l) => { const o = [0, 0, 0, 0, 0, 0]; for (const [w, a] of l) for (let i = 0; i < 6; i++) o[i] += a[i] * w; return o; };
const splay = (k, lift = 0) => ({ FL: [-k, lift, k * 0.5], FR: [k, lift, k * 0.5], BL: [-k, lift, -k * 0.5], BR: [k, lift, -k * 0.5] });
const SALUTE = [-0.055, 0.2, 0.1, 0.1, -0.3, 0.98];
// four feet, corner to corner. dir: [x, z] of travel
function steps(t, hz, dir, len, up) { const o = {}; for (const [n, ph] of [['FL', 0], ['BR', 0.08], ['FR', 0.5], ['BL', 0.58]]) { const u = (t * hz + ph) % 1, w = u < 0.5 ? 1 - u * 4 : -Math.cos((u - 0.5) * TAU), h = u < 0.5 ? 0 : S((u - 0.5) * TAU); o[n] = [dir[0] * len * w, h * up, dir[1] * len * w]; } return o; }

function animate(G, t, { anim = 'idle' } = {}) {
  if (anim === 'walk') { // sideways, bow first toward +X, riding up and over each step like a boat on a swell
    const hz = 2.1, w = t * hz * TAU, sw = S(w);
    pose(G, { feet: steps(t, hz, [1, 0], 0.095, 0.085), x: S(w * 2) * 0.008, y: 0.012 + S(w * 2 + 0.6) * 0.014, rz: 0.05 + sw * 0.075, rx: S(w + 1) * 0.02, clawL: [0, 0.02 - sw * 0.03, 0, S(w * 2) * 0.06, 0, -0.1 + S(w - 0.8) * 0.12], clawR: [0.02, 0.05 + sw * 0.03, 0, S(w * 2 + 1) * 0.06, 0, -0.18 + S(w + 2.2) * 0.12], snapL: S(w - 1) * 0.35, snapR: S(w + 1.6) * 0.35, ant: [-0.16 - S(w - 0.9) * 0.14, 0.16 + S(w - 0.9) * 0.14], tip: [-0.14 - S(w - 1.7) * 0.2, 0.14 + S(w - 1.7) * 0.2], tail: -0.4 + S(w - 1.4) * 0.3, face: t % 3 < 0.11 ? 'shut' : 'right' });
  } else if (anim === 'follow') { // face first, for trotting behind Pip
    const hz = 2.3, w = t * hz * TAU;
    pose(G, { feet: steps(t, hz, [0, 1], 0.085, 0.08), y: 0.01 + S(w * 2 + 0.6) * 0.016, rz: S(w) * 0.07, rx: 0.05 + S(w * 2) * 0.025, clawL: [0, S(w) * 0.03, S(w) * 0.06, S(w) * 0.2, 0, 0], clawR: [0, -S(w) * 0.03, -S(w) * 0.06, -S(w) * 0.2, 0, 0], antX: -0.16 + S(w * 2 - 1) * 0.1, tipX: -0.12 + S(w * 2 - 1.8) * 0.2, ant: [S(w - 0.7) * 0.1, -S(w - 0.7) * 0.1], tail: S(w - 1) * 0.45, tailX: 0.25, face: t % 3 < 0.11 ? 'shut' : 'open' });
  } else if (anim === 'happy') { // 2.6 s: a smart salute, then two hops snapping both claws
    const u = t % 2.6, sal = span(u, 0.12, 0.3, 1.05, 1.22), stiff = sal * K.jelly(u - 0.28, 4, 7) * (u > 0.28 ? 1 : 0), p = (u - 1.25) / 0.52, hopping = p > 0 && p < 2, h = hopping ? K.hop(p, 0.3) : { y: 0, squash: 0 }, land = u > 2.29 ? K.jelly(u - 2.29, 4, 8) : 0, cheer = span(u, 1.3, 1.45, 2.3, 2.5), clap = S(u * 38) * cheer;
    const sq = h.squash * 0.16 + land * 0.12 - sal * 0.035 + stiff * 0.06 + span(u, 0, 0.1, 0.1, 0.22) * 0.08, up = [0.03, 0.17, 0.02, 0, 0, -0.25];
    pose(G, { y: h.y * 0.22, sq, follow: h.y > 0 ? sstep(0, 0.3, h.y) * 0.75 : 0, feet: splay(Math.max(0, sq) * 0.2), rz: sal * 0.05 + (hopping ? (p < 1 ? 1 : -1) * h.y * 0.12 : 0), rx: -sal * 0.06, clawR: mixA([[sal, SALUTE], [stiff * 0.25, [0, 0.1, 0, 0, 0, 0.5]], [cheer, up]]), clawL: mixA([[sal, [-0.04, -0.03, -0.03, 0, 0, 0.12]], [cheer, up]]), snapL: 0.5 * sal + clap, snapR: 0.9 * sal + clap, ant: [0, 0].map(() => -sal * 0.12 + h.squash * 0.35 + land * 0.4), tip: [0, 0].map(() => h.squash * 0.5 + stiff * 0.4 + land * 0.5), dip: land * 0.03, tail: S(u * 17) * (0.2 + cheer * 0.35), tailX: h.y * 0.8, face: u > 1.18 ? (u > 2.5 ? 'open' : 'happy') : u > 0.24 && u < 0.36 ? 'shut' : sal > 0.5 ? 'brave' : 'open' });
  } else if (anim === 'attack') { // 1.7 s: haul back, lunge, both claws clap shut together at 0.6 s
    const u = t % 1.7, back = span(u, 0.05, 0.36, 0.46, 0.57), go = span(u, 0.47, 0.58, 0.85, 1.2), hit = u > 0.6 ? K.jelly(u - 0.6, 5, 7) : 0, shake = S(u * 70) * 0.012 * span(u, 0.25, 0.4, 0.44, 0.48);
    const claw = mixA([[back, [0.09, 0.12, -0.2, -0.45, 0.5, -0.3]], [go, [-0.36, 0.04, 0.34, 0.75, -0.2, 0.18]], [hit * go, [0.06, 0.02, -0.03, 0, 0, 0]]]);
    pose(G, { z: -0.09 * back + 0.24 * go, y: -0.05 * back + 0.03 * go, x: shake, rx: -0.2 * back + 0.2 * go - hit * 0.05, sq: 0.1 * back - 0.05 * go + hit * 0.07, clawL: claw, clawR: claw, snapL: -1.1 * back + 1 * go * sstep(0.56, 0.61, u), snapR: -1.1 * back + 1 * go * sstep(0.56, 0.61, u), feet: { FL: [-0.04 * go, 0, 0.16 * go], FR: [0.04 * go, 0, 0.16 * go], BL: [-0.03, 0, -0.03 * back], BR: [0.03, 0, -0.03 * back] }, antX: 0.35 * back - 0.6 * go * sstep(1, 0.55, u) + hit * 0.5, tipX: 0.3 * back + hit * 0.8, tail: S(u * 12) * 0.12, tailX: go * 0.7, face: u < 1.15 && u > 0.08 ? 'brave' : 'open' });
  } else if (anim === 'hurt') { // 1.5 s: knocked back, rocked like a boat hit by a wave, claws up over the face
    const u = t % 1.5, on = span(u, 0.04, 0.1, 0.75, 1.15), r = u > 0.05 ? K.jelly(u - 0.05, 2.6, 3.4) : 0, cv = [-0.2, 0.02, 0.17, -0.1, -0.35, 0.3];
    pose(G, { z: -0.16 * on, y: S(clamp((u - 0.04) / 0.26, 0, 1) * Math.PI) * 0.09, rz: S(Math.max(0, u - 0.05) * 15) * 0.2 * Math.exp(-u * 3), rx: -0.22 * r - 0.04 * on, sq: r * 0.12, clawL: mixA([[on, cv]]), clawR: mixA([[on, cv]]), snapL: on * 0.8, snapR: on * 0.8, feet: { FL: [-0.03 * on, 0, -0.1 * on], FR: [0.03 * on, 0, -0.1 * on], BL: [-0.04 * on, 0, -0.12 * on], BR: [0.04 * on, 0, -0.12 * on] }, antX: 0.7 * r - 0.35 * on, tipX: S(u * 20) * 0.5 * Math.exp(-u * 3), ant: [0.25 * on, 0.25 * on], tail: S(u * 24) * 0.5 * Math.exp(-u * 3), face: u > 0.04 && u < 0.95 ? 'hurt' : 'open' });
  } else if (anim === 'faint') { // 5 s: totters, capsizes at 0.85 s and lies keel up; from 4.1 s it rights itself (stop at 3 s to stay down)
    const u = t % 5, tot = S(u * 11) * 0.12 * span(u, 0, 0.3, 0.4, 0.55), over = sstep(0.42, 0.84, u) - sstep(4.12, 4.55, u), air = S(clamp((u - 0.42) / 0.42, 0, 1) * Math.PI) * 0.47 + S(clamp((u - 4.12) / 0.43, 0, 1) * Math.PI) * 0.52, land = u > 0.84 && u < 4.1 ? K.jelly(u - 0.84, 2.6, 4) : u > 4.55 ? K.jelly(u - 4.55, 4, 8) : 0, down = span(u, 0.8, 0.86, 4.05, 4.15), wig = S(u * 5) * down * Math.exp(-Math.max(0, u - 0.9) * 0.7);
    const mid = 4 * over * (1 - over), tuck = [-0.2, 0.06, 0.12, 0, 0, 0.7], flat = [0.1, 0.285, -0.07, 0, 0.2, -1.5], ln = { FL: [0.03, 0.02 * S(u * 7) * down, 0], FR: [-0.03, 0.02 * S(u * 7 + 2) * down, 0], BL: [0.03, 0.02 * S(u * 7 + 4) * down, 0], BR: [-0.03, 0.02 * S(u * 7 + 1) * down, 0] };
    pose(G, { y: air + over * 0.115 , rz: tot + over * Math.PI + (down ? S((u - 0.84) * 9) * 0.1 * Math.exp(-(u - 0.84) * 1.6) * down : 0), sq: land * (over > 0.5 ? 0.08 : 0.13), follow: sstep(0, 0.2, over), feet: ln, clawL: mixA([[over, flat], [mid, tuck]]), clawR: mixA([[over, flat], [mid, tuck]]), snapL: -0.4 * over + wig * 0.4, snapR: -0.4 * over - wig * 0.4, antX: over * 1.75, tipX: over * 0.1 + land * 0.15, ant: [over * 0.35 + tot, over * 0.35 - tot], tail: S(u * 6) * 0.25 * (1 - over), tailX: -0.5 * over, face: u > 0.05 && u < 4.4 ? 'dizzy' : u < 4.6 ? 'shut' : 'open' });
  } else if (anim === 'sleep') { // moored: the keel rests on the ground and it rocks on a slow swell
    const w = t * TAU / 4, b = S(w * 2 - 1), c = [-0.09, 0.012, 0.15, 1.1, -0.1, 0.12];
    pose(G, { y: -0.112, rz: S(w) * 0.045, rx: 0.05, sq: b * 0.018, feet: { FL: [-0.14, 0, 0.03], FR: [0.14, 0, 0.03], BL: [-0.12, 0, -0.05], BR: [0.12, 0, -0.05] }, clawL: c, clawR: c, snapL: 0.5, snapR: 0.5, antX: 0.42 + b * 0.05, tipX: 0.5 + S(w * 2 - 1.7) * 0.1, ant: [0.3, 0.3], tip: [0.3, 0.3], tail: S(w - 0.6) * 0.1, face: 'sleep' });
  } else if (anim === 'scrub') { // brushes the floor in front of it with both claws, then looks up, pleased
    const u = t % 3.2, on = span(u, 0.1, 0.4, 2.3, 2.6), a = u * 11, c = (p, d) => mixA([[on, [-0.17 + S(a + p) * 0.075 * d, -0.004, 0.24 + Math.cos(a + p) * 0.07, -0.42, 0.2, -0.1]]]);
    pose(G, { z: 0.03 * on, y: -0.045 * on + S(a * 2) * 0.006 * on, rx: 0.17 * on, rz: S(a) * 0.05 * on, clawL: c(0, -1), clawR: c(0, 1), snapL: on * 0.4, snapR: on * 0.4, antX: S(a * 2 - 1) * 0.07 * on, ant: [S(a - 0.8) * 0.12 * on, -S(a - 0.8) * 0.12 * on], tip: [S(a - 1.6) * 0.18 * on, -S(a - 1.6) * 0.18 * on], tail: S(a - 1) * 0.4 * on + S(u * 14) * 0.3 * (1 - on), face: u > 2.5 && u < 3.1 ? 'happy' : 'open' });
  } else if (anim === 'bounced') { // Pip lands on the deck at 0.08 s
    const u = t % 1.6, h = u - 0.08, on = h > 0, r = on ? K.jelly(h, 3, 3.9) * sstep(0, 0.045, h) : 0, l = on ? K.jelly(h - 0.07, 3, 3.6) * sstep(0.02, 0.1, h) : 0, p = Math.max(0, r), n = Math.max(0, -r);
    const claw = [0.05 * p, 0.2 * l, 0, -0.2 * l, 0, -0.55 * l];
    pose(G, { sq: r * 0.36, y: n * 0.14, dip: r * 0.065, follow: n * 0.7, feet: splay(p * 0.12), clawL: claw, clawR: claw, snapL: -0.9 * l, snapR: -0.9 * l, ant: [l * 0.95, l * 0.95], tip: [l * 1.1, l * 1.1], antX: l * 0.25, tail: S(h * 22) * 0.3 * (on ? Math.exp(-h * 3) : 0), tailX: l * 1.1, face: !on ? 'open' : h < 0.13 ? 'shut' : h < 0.42 ? 'wide' : h < 1.25 ? 'happy' : 'open' });
  } else { // idle: afloat even on land. Looks about, gives a claw a couple of snaps
    const u = t % 6, w = t * TAU / 3, look = span(u, 1, 1.2, 1.9, 2.1) - span(u, 2.3, 2.5, 3.2, 3.4), sn = span(u, 3.7, 3.95, 4.7, 5), clk = Math.max(0, S((u - 3.95) * 17)) * sn, b = S(w * 2);
    pose(G, { y: b * 0.008, sq: -b * 0.014, rz: S(w) * 0.035 - sn * 0.05, rx: S(w + 1.2) * 0.012, ry: look * 0.14, clawL: [0, S(w * 2 - 0.5) * 0.012, 0, 0, 0, S(w * 2 - 0.5) * 0.05], clawR: mixA([[1, [0, S(w * 2 - 0.9) * 0.012, 0, 0, 0, S(w * 2 - 0.9) * 0.05]], [sn, [0, 0.13, 0.03, 0, -0.2, -0.1]]]), snapL: S(w * 2) * 0.15, snapR: S(w * 2) * 0.15 - sn * 0.5 + clk * 1.4, ant: [S(w - 0.7) * 0.07, -S(w - 0.7) * 0.07], tip: [S(w - 1.4) * 0.12 + clk * 0.12, -S(w - 1.4) * 0.12 + clk * 0.12], tail: S(w * 2 - 1) * 0.14, face: sn > 0.6 ? 'happy' : look > 0.6 ? 'right' : look < -0.6 ? 'left' : t % 3 > 2.88 ? 'shut' : 'open' });
  }
}
export default {
  id: 'pet_deckcrab', label: 'Deckcrab', family: 'Pets',
  blurb: 'Deckcrab is still the small blue one with four legs and two red ball feelers. Now its body is a little boat: crabs walk sideways, so its two pointed ends are left and right, with a wooden deck and a rope rail on its back. It has scrubbing brushes under its claws and salutes when it is happy.',
  build, animate, anims: ['idle', 'walk', 'follow', 'happy', 'scrub', 'attack', 'hurt', 'faint', 'sleep', 'bounced'],
  hitbox: [
    { type: 'box', size: [0.84, 0.46, 0.7], pos: [0, 0, 0], note: 'hull and legs: solid, harmless' },
    { type: 'box', size: [0.98, 0.2, 0.62], pos: [0, 0.46, 0], bouncy: true, note: 'deck and rope rail: landing here bounces Pip' },
    { type: 'capsule', size: [0.14, 0.48], pos: [-0.62, 0.15, 0.26], note: 'claw' },
    { type: 'capsule', size: [0.14, 0.48], pos: [0.62, 0.15, 0.26], note: 'claw' },
  ],
  variants: [{ label: 'Blue' }, { label: 'Shimmer', opts: { color: '#f4649f' } }],
  bounce: 'The deck dips under Pip and the hull squashes with it, the legs spread, then it springs up off the ground. Both claws fly up, the red feelers whip out and in, the rope tail flips and it ends up grinning.',
  notes: 'Two ways to move: walk goes sideways toward +X with that end leading, so turn the model a quarter turn when it travels alone; follow goes face first, for trotting behind Pip. One stride of either is about 0.35 m (walk 2.1 strides a second, follow 2.3), so scale time with speed to stop the feet sliding. In attack both claws clap shut at 0.6 s, which is when the hit should land. faint capsizes it: hold at 3 s to leave it lying keel up, or let it run on and it rights itself. happy starts with the salute, good for being picked on the pedestal and for winning; scrub is an extra idle for standing about. opts.color recolours the whole crab (Shimmer is the rare battle colour). Socket cargo is the middle of the deck and dips with it: a place for a held item, or later the captain hat, kelp garden or reef of its grown-up forms. Joints: body, deck, claw and thumb L/R, ant and tip L/R, foot FL FR BL BR (planted on the ground, not carried by the body), tail. Mesh face swaps its picture. All movement is a function of time.',
};
