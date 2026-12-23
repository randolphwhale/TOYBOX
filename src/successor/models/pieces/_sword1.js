// Wooden Sword: the starter weapon, the kind a grandfather whittles in an afternoon. A fat paddle of honey wood with knife-cut planes
// and pale worn edges, a crossguard like a turned-up moustache, a teal cord grip with a loose end, and one red peg.
// Bare weapon: origin at the grip, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;

const WOOD = { flat: '#f0b160', bevel: '#d68c42', edge: '#ffdca2', guard: '#b9692f', guardHi: '#d68a48', dark: '#8f4b20' };
const TEAL = '#1fb9a9', RED = '#ee414a', CREAM = '#ffe6b0';
export const TIP = [-0.037, 0.985, 0], BASE = [0, 0.33, 0];

const C = (s) => new THREE.Color(s);
// Carved solid: rows of section points, every face its own plane and its own painted tone. tone(i, j, n) returns a THREE.Color
function carved(rows, tone, uvOf, deg = 16) {
  const pos = [], col = [], uv = [], n = rows[0].length, a = V3(), b = V3(), N = V3();
  const face = (P, i, j) => {
    N.set(0, 0, 0); for (let k = 1; k < P.length - 1; k++) N.add(a.subVectors(P[k], P[0]).cross(b.subVectors(P[k + 1], P[0]))); N.normalize(); const c = tone(i, j, N);
    for (let k = 1; k < P.length - 1; k++) for (const q of [P[0], P[k], P[k + 1]]) { pos.push(q.x, q.y, q.z); col.push(c.r, c.g, c.b); uv.push(...uvOf(q, i)); }
  };
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; face([rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]], i, j); }
  face([...rows[0]].reverse(), -1, 0); face(rows[rows.length - 1], -1, rows.length - 1);
  const g = new THREE.BufferGeometry(), F = (l, s) => new THREE.Float32BufferAttribute(l, s);
  g.setAttribute('position', F(pos, 3)); g.setAttribute('uv', F(uv, 2)); g.setAttribute('color', F(col, 3)); return K.crease(g, deg);
}

// soft painted grain: long wavy strokes that part round one knot. White is untouched wood
let grainTex = null;
const grain = () => (grainTex ??= K.paint(128, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; const kx = 73, ky = 62;
  for (let i = 0; i < 9; i++) {
    const x0 = 8 + i * 14; g.beginPath();
    for (let y = -4; y <= h + 4; y += 4) { const d = x0 - kx, push = Math.sign(d || 1) * 9 * Math.exp(-(((y - ky) / 15) ** 2) - (d / 22) ** 2); const x = x0 + Math.sin(y * 0.035 + i * 0.7) * 3 + push; y < 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.strokeStyle = K.hex('#a3561f', i % 3 === 0 ? 0.34 : 0.2); g.lineWidth = i % 3 === 0 ? 3.4 : 2; g.stroke();
  }
  K.oval(g, kx, ky, 4.2, 6.5, K.hex('#a3561f', 0.5)); K.oval(g, kx, ky, 1.8, 3.2, K.hex('#7a3a12', 0.45));
}, { wrap: true }));

// ---------- the blade
// [y, half width, half thickness, sideways bend]: narrow at the guard, fattest two thirds up, blunt round tip
const BL = [[0.2, 0.098, 0.052, 0], [0.27, 0.103, 0.056, 0.004], [0.36, 0.114, 0.059, 0.012], [0.46, 0.13, 0.06, 0.019], [0.56, 0.147, 0.06, 0.02], [0.64, 0.158, 0.06, 0.016], [0.71, 0.16, 0.059, 0.008], [0.78, 0.15, 0.057, -0.003], [0.84, 0.13, 0.054, -0.014], [0.895, 0.103, 0.049, -0.024], [0.94, 0.073, 0.042, -0.031], [0.972, 0.044, 0.032, -0.035], [0.988, 0.02, 0.018, -0.037]];
function bladeGeo() {
  const wob = (j, s) => 0.055 * Math.sin(j * 1.15 + s * 2.1) + 0.035 * Math.sin(j * 2.3 + s);
  const rows = BL.map(([y, w, t, cx], j) => {
    const e = t * 0.4, c = Math.min(0.026, w * 0.3), pts = [];
    for (const s of [1, -1]) { // front face left to right, then the back
      const aL = -w * (0.44 + wob(j, s)), aR = w * (0.44 + wob(j + 3, s)); const half = [[-w, e], [-w + c, e + (t - e) * 0.42], [aL, t], [aR, t], [w - c, e + (t - e) * 0.42], [w, e]];
      for (const [x, z] of half) pts.push(V3(cx + x * s, y + (x * s) * 0.05 * sstep(0.7, 0.95, y), z * s));
    } return pts;
  });
  const F = C(WOOD.flat), B = C(WOOD.bevel), E = C(WOOD.edge), cuts = [2, 5, 8];
  return carved(rows, (i, j) => {
    if (i < 0) return E.clone(); const k = i % 6, seg = cuts.filter((q) => j + (i % 3) >= q).length; // long knife cuts, each a touch lighter or darker
    if (k === 5 || k === 0 || k === 4) return E.clone().lerp(F, k === 5 ? 0.12 : 0.0); if (j >= 11) return E.clone().lerp(F, 0.35);
    const v = 1 + (k === 2 ? 0.025 : 0.075) * Math.sin(seg * 2.4 + i * 1.7); return (k === 2 ? F.clone() : B.clone().lerp(F, k === 1 ? 0.28 : 0)).multiplyScalar(v);
  }, (q, i) => (i % 6 === 5 ? [q.z * 1.5 + 0.03, q.y] : [q.x / 0.36 + 0.5, q.y]));
}
// ---------- the crossguard: a fat eight-sided bar, thick in the middle, waisted, with turned-up round ends. Left ends higher
const GUARD_Y = 0.2;
function guardGeo() {
  const P = [[-0.272, 0.101, 0.024], [-0.264, 0.093, 0.046], [-0.238, 0.068, 0.063], [-0.196, 0.034, 0.06], [-0.14, 0.006, 0.048], [-0.075, -0.004, 0.053], [0, -0.004, 0.064], [0.075, -0.004, 0.053], [0.135, 0.0, 0.047], [0.185, 0.018, 0.057], [0.222, 0.043, 0.059], [0.246, 0.064, 0.043], [0.253, 0.071, 0.022]];
  const rows = P.map(([x, y, r], j) => { const a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty); return Array.from({ length: 8 }, (_, i) => { const t = (i + 0.5) / 8 * TAU, u = Math.cos(t) * r, v = Math.sin(t) * r * 1.25; return V3(x - ty / l * u, GUARD_Y + y + tx / l * u, v); }); });
  const A = C(WOOD.guard), B = C(WOOD.guardHi), D = C(WOOD.dark);
  return carved(rows, (i, j, n) => (n.y < -0.5 ? A.clone().lerp(D, 0.55) : A.clone().lerp(B, clamp(0.25 + n.y * 0.8 + 0.12 * Math.sin(i * 2 + Math.floor(j / 3) * 1.9), 0, 1))), (q) => [q.y * 2.4 + q.z * 1.2, q.x * 0.8 + 0.1], 34);
}
function pommelGeo() {
  const P = [[-0.268, 0.03], [-0.258, 0.052], [-0.232, 0.073], [-0.2, 0.077], [-0.172, 0.063], [-0.152, 0.042]];
  const rows = P.map(([y, r]) => Array.from({ length: 9 }, (_, i) => { const t = -i / 9 * TAU; return V3(Math.cos(t) * r + 0.004, y + Math.cos(t) * r * 0.08, Math.sin(t) * r); }));
  const A = C(WOOD.guard), B = C(WOOD.guardHi), D = C(WOOD.dark);
  return carved(rows, (i, j, n) => (n.y < -0.6 ? A.clone().lerp(D, 0.4) : A.clone().lerp(B, clamp(0.35 + n.y * 0.7 + 0.15 * Math.sin(i * 2.6), 0, 1))), (q) => [q.x * 2 + 0.2, q.y * 1.5], 24);
}
// ---------- the grip: one cord wound round and round
function gripGeo() {
  const y0 = -0.162, y1 = 0.165, turns = 6, g = K.skinGrid(12, 34, (u, v) => { const a = u * TAU, y = mix(y0, y1, v), sw = 0.043 + 0.006 * Math.sin(v * Math.PI), h = Math.abs(Math.sin((v * turns - u * 1) * Math.PI)); const r = sw - 0.005 + 0.012 * Math.sqrt(h); return V3(Math.cos(a) * r, y, Math.sin(a) * r * 1.08); });
  return K.tint(g, (x, y, z) => mix(0.55, 1.04, sstep(0.039, 0.054, Math.hypot(x, z / 1.08))));
}

// the bare weapon
export function weapon() {
  const M = new K.Model('wooden_sword'), s = M.joint('sword'), wood = K.mat('#ffffff', { finish: 'matte', map: grain(), unique: true });
  M.add(K.merge([bladeGeo(), guardGeo(), pommelGeo()]), wood, s, { name: 'swordWood' });
  M.add(gripGeo(), K.mat(TEAL, { finish: 'cloth' }), s, { name: 'swordGrip' });
  // the peg that holds it all together, front and back
  const peg = () => K.lathe([[0.027, 0], [0.027, 0.012], [0.02, 0.021], [0, 0.024]], { seg: 10, smoothing: 1 });
  M.add(K.merge([K.place(peg(), { p: [0, GUARD_Y - 0.004, 0.07], r: [Math.PI / 2, 0, 0] }), K.place(peg(), { p: [0, GUARD_Y - 0.004, -0.07], r: [-Math.PI / 2, 0, 0] })]), K.mat(RED, { finish: 'satin' }), s, { name: 'swordPeg' });
  // the loose end of the cord, knotted above the pommel
  const t = M.joint('cordTail', s, [0.046, -0.142, 0.012]);
  M.add(K.merge([K.ball(0.026, 0.022, 0.026, 8), K.tube([V3(0, 0, 0), V3(0.035, -0.012, 0.006), V3(0.062, -0.045, 0.01), V3(0.07, -0.09, 0.004)], (v) => 0.013 + 0.012 * v, (v) => 0.011, { seg: 6, rings: 6, up: V3(0, 0, 1) })]), K.mat(TEAL, { finish: 'cloth' }), t, { name: 'swordTail' });
  M.socket('tip', s, TIP); M.socket('base', s, BASE);
  return M.root;
}
const sway = (w, a) => { const q = w.userData.J.cordTail; q.rotation.set(0, 0, a); };

// ---------- views
function field() {
  const M = new K.Model('gear_base_wooden_sword'), f = addStand(M, { color: TEAL }), w = weapon();
  w.rotation.z = -0.5; w.position.set(-0.17, -0.3, 0); f.add(w); M.sword = w; return M.root;
}
function onPip() {
  const M = new K.Model('sword_on_pip'), pip = makePip(); M.root.add(pip.root); const w = weapon(); pip.J.handR.add(w); M.pip = pip; M.sword = w; return M;
}

// 'hold', with the elbow a little out so the blade stands beside his face, tilted forward and away
function holdPose(M, t, dt) {
  const { pip, sword } = M; pip.pose(t, 'hold', dt); pip.joints.armR.rotation.z += 0.3; pip.root.updateMatrixWorld(true);
  const w = 0.03 * Math.sin(t * 2.1), y = V3(0.36 + w, 0.86, 0.42).normalize(), z = V3(-0.3, 0, -1); z.addScaledVector(y, -z.dot(y)).normalize();
  sword.parent.getWorldQuaternion(_q).invert(); sword.quaternion.setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z)).premultiply(_q.multiply(pip.root.getWorldQuaternion(new THREE.Quaternion())));
}

// The three cuts. Angles in degrees round Pip: az 0 is straight ahead, plus is his sword side; el is up. arm = where the arm points,
// bl = where the blade points. Times in seconds; one loop is LOOP long
const LOOP = 3.3, D = Math.PI / 180;
const KEY = [ // t, armAz, armEl, blAz, blEl, twist, lean, crouch, step
  [0.00, 52, -16, 62, 52, 4, 0, 0.1, 0.1],
  [0.45, 105, 4, 150, 22, 42, -0.02, 0.45, 0.2],
  [0.58, 108, 4, 156, 22, 45, -0.02, 0.5, 0.2],
  [0.74, -8, -2, -62, -4, -42, 0.1, 0.35, 0.6],
  [0.92, -16, -4, -84, -2, -50, 0.1, 0.4, 0.6],
  [1.08, -18, -2, -92, 4, -52, 0.08, 0.45, 0.6],
  [1.24, 84, 5, 104, 0, 40, 0.08, 0.35, 0.3],
  [1.42, 92, 9, 122, 8, 48, 0.04, 0.4, 0.3],
  [1.72, 88, 24, 138, 58, 30, -0.2, 0, 0.1],
  [1.84, 90, 26, 142, 55, 32, -0.24, 0.05, 0.1],
  [1.98, 8, -24, 0, -27, -8, 0.36, 0.9, 1],
  [2.40, 8, -26, 0, -28, -8, 0.36, 1, 1],
  [2.95, 52, -16, 62, 52, 4, 0, 0.15, 0.15],
  [3.30, 52, -16, 62, 52, 4, 0, 0.1, 0.1],
];
const CUT = [[0.58, 0.8], [1.08, 1.3], [1.84, 1.98]], FLASH = [0.88, 1.38], HIT = 1.97;
const dirOf = (az, el) => V3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), DOWN = V3(0, -1, 0);
function key(t) {
  t = ((t % LOOP) + LOOP) % LOOP; let i = 0; while (i < KEY.length - 2 && t >= KEY[i + 1][0]) i++;
  const a = KEY[i], b = KEY[i + 1], k = K.ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); return { a, b, k, v: a.map((x, n) => mix(x, b[n], k)) };
}
function swingPose(M, t) {
  const { pip, sword } = M, J = pip.joints, { a, b, k, v } = key(t); pip.pose(t, 'stand', 10);
  const [, , , , , tw, lean, cr, st] = v;
  pip.root.position.z = 0.28 * sstep(1.84, 1.98, v[0]) * (1 - sstep(2.4, 2.95, v[0])); J.hips.position.y -= cr * 0.035; J.hips.rotation.set(lean * 0.4, tw * D * 0.35, 0); J.spine.rotation.set(lean * 0.6, tw * D * 0.65, 0); J.head.rotation.set(-lean * 0.7, -tw * D * 0.75, 0);
  // front foot steps in, back leg braces
  J.legL.rotation.set(-0.5 * st - 0.25 * cr, 0, -0.12); J.shinL.rotation.x = 0.35 * st + 0.5 * cr; J.footL.rotation.set(0.12 * st - 0.25 * cr, -0.22, 0);
  J.legR.rotation.set(0.5 * st - 0.25 * cr, 0, 0.12); J.shinR.rotation.x = 0.15 * st + 0.5 * cr; J.footR.rotation.set(-0.6 * st - 0.2 * cr, 0.22, 0);
  // the free arm swings the other way
  J.armL.rotation.set(-0.35 + 0.5 * lean, 0, -(0.75 + 0.35 * cr)); J.foreL.rotation.set(-0.7, 0, 0); J.foreR.rotation.set(0, 0, 0);
  // the chop comes over the shoulder: it is bent through a point up and ahead, so the blade passes outside his big hat
  const over = (n, az, el) => { const p = dirOf(a[n], a[n + 1]), m = dirOf(az, el), q = dirOf(b[n], b[n + 1]); return p.multiplyScalar((1 - k) ** 2).addScaledVector(m, 2 * k * (1 - k) * 1.3).addScaledVector(q, k * k).normalize(); };
  const chop = a[0] === 1.84, arm = chop ? over(1, 52, 26) : dirOf(v[1], v[2]), bl = chop ? over(3, 46, 58) : dirOf(v[3], v[4]);
  pip.root.updateMatrixWorld(true); J.armR.parent.getWorldQuaternion(_q).invert(); J.armR.quaternion.setFromUnitVectors(DOWN, arm.clone().applyQuaternion(_q));
  // the edge leads: the blade's flat side turns to follow the cut
  const y = bl.normalize(), flat = V3(0, 1, 0); const upright = sstep(1.42, 1.72, v[0]) * (1 - sstep(2.4, 2.95, v[0])) + (1 - sstep(0, 0.45, v[0])) + sstep(2.4, 2.95, v[0]); flat.lerp(V3(1, 0, 0), clamp(upright, 0, 1)); if (Math.abs(flat.dot(y)) > 0.98) flat.x += 0.3;
  const z = flat.addScaledVector(y, -flat.dot(y)).normalize(), x = y.clone().cross(z); pip.root.updateMatrixWorld(true); sword.parent.getWorldQuaternion(_q).invert(); sword.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z)).premultiply(_q);
  pip.root.updateMatrixWorld(true);
}
const REACH = 1.7, RIB = 22;
function swinging() {
  const M = onPip(), root = M.root; root.updateMatrixWorld(true);
  // each cut leaves one ribbon, measured from the real path of the blade and stretched to the reach the game gives it
  M.rib = CUT.map(([t0, t1], c) => {
    const pos = [], idx = [], n = RIB; for (let i = 0; i <= n; i++) {
      swingPose(M, mix(t0, t1, i / n)); const b = M.sword.localToWorld(V3(0, 0.5, 0)), e = M.sword.localToWorld(V3(0, 1, 0)), d = e.clone().sub(b).normalize(); const far = c === 2 ? 1.9 : REACH, h = Math.hypot(e.x, e.z); e.addScaledVector(d, clamp(far - h, 0, 0.3) * sstep(0.7, 1.35, h));
      if (e.y < 0.05) e.y = 0.05; const mid = b.clone().lerp(e, 0.62); pos.push(...b.toArray(), ...mid.toArray(), ...e.toArray());
      if (i < n) for (const k of [0, 1]) { const q = i * 3 + k; idx.push(q, q + 1, q + 4, q, q + 4, q + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 4), 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.name = 'swoosh' + (c + 1); m.frustumCulled = false; m.renderOrder = 3; m.visible = false; root.add(m); return m;
  });
  // tip flash: a four-pointed twinkle, three crossed leaves so it reads from anywhere
  const star = () => K.extrude(Array.from({ length: 8 }, (_, i) => { const r = i % 2 ? 0.055 : 0.2, a = i / 8 * TAU; return [Math.sin(a) * r, Math.cos(a) * r]; }), 0.045, { bevel: 0.012, bevelSeg: 1 });
  M.flash = M.joint('flash'); M.add(K.merge([star(), K.place(star(), { r: [0, Math.PI / 2, 0] }), K.place(star(), { r: [Math.PI / 2, 0, 0] })]), K.glow('#fff7d6'), M.flash, { name: 'tipFlash', shadow: false });
  // the wooden shockwave: three curved ridges of wood that roll out along the ground, and chips that hop off them
  M.wave = [0, 1, 2].map((i) => { const j = M.joint('wave' + i), pts = []; for (let k = 0; k <= 8; k++) { const a = mix(-0.8, 0.8, k / 8); pts.push(V3(Math.sin(a), 0, Math.cos(a) - 1)); }
    const g = K.tube(pts, (v) => 0.01 + 0.075 * Math.sin(v * Math.PI), (v) => 0.01 + 0.13 * Math.sin(v * Math.PI), { seg: 8, rings: 14 }); K.tint(g, (x, y) => { const c = C(WOOD.bevel).lerp(C(CREAM), sstep(0.0, 0.12, y)); return [c.r, c.g, c.b]; }); M.add(g, K.mat('#ffffff', { finish: 'matte' }), j, { name: 'waveRidge' + i }); return j; });
  const R = K.rng(8); M.chips = Array.from({ length: 9 }, (_, i) => { const j = M.joint('chip' + i); M.add(K.rbox(0.13, 0.035, 0.07, 0.015, 1), K.mat(i % 3 ? '#eba65a' : CREAM, { finish: 'matte' }), j); j.userData.c = { a: mix(-0.55, 0.55, (i + 0.5) / 9), d: 0.1 + R() * 0.22, v: 1.3 + R() * 1.1, h: 0.45 + R() * 0.5, s: 5 + R() * 7 }; return j; });
  return root;
}
function animateSwing(group, t) {
  const M = group.userData.model, T = ((t % LOOP) + LOOP) % LOOP; M.rest(); swingPose(M, T);
  sway(M.sword, 0.35 * Math.sin(T * TAU * 3 / LOOP));
  const inv = group.matrixWorld.clone().invert(), tip = M.sword.localToWorld(V3(...TIP)).applyMatrix4(inv);
  M.rib.forEach((m, c) => {
    const [t0, t1] = CUT[c], u = (T - t0) / (t1 - t0), fade = 1 - sstep(t1, t1 + 0.2, T); m.visible = u > 0 && fade > 0; if (!m.visible) return; const col = m.geometry.attributes.color, a = C('#fff0c9'), b = C('#ffbf66');
    for (let i = 0; i <= RIB; i++) { const s = i / RIB, age = Math.min(1, u) - s, on = age < 0 ? 0 : Math.pow(clamp(1 - age / 0.85, 0, 1), 0.8) * fade * sstep(0, 0.1, s); for (let k = 0; k < 3; k++) { const q = k === 2 ? a : b; col.setXYZW(i * 3 + k, q.r, q.g, q.b, on * [0, 0.78, 1][k]); } } col.needsUpdate = true;
  });
  let f = 0; for (const q of FLASH) f = Math.max(f, 1 - Math.abs(T - q) / 0.11); f = K.ease(clamp(f, 0, 1)); M.J.flash.position.copy(tip); M.J.flash.scale.setScalar(Math.max(1e-4, f * 1.25)); M.J.flash.rotation.set(0, 0, T * 4); M.J.flash.visible = f > 0;
  M.wave.forEach((j, i) => { const w = (T - HIT - i * 0.09) / 0.75, on = w > 0 && w < 1; j.visible = on; if (!on) return; const r = 1.75 + 0.75 * (1 - (1 - w) ** 1.6) - i * 0.16, up = Math.sin((0.12 + 0.88 * w) * Math.PI) * (1 - i * 0.22); j.visible = up > 0.03; j.position.set(0.08, 0, r); j.scale.set((0.55 + 0.75 * w) * (1 - i * 0.12), Math.max(0.01, up), 0.7 + 0.5 * w); });
  M.chips.forEach((j) => { const c = j.userData.c, w = (T - HIT) / 0.8, on = w > 0 && w < 1; j.visible = on; if (!on) return; const d = 1.6 + c.d + c.v * w * 0.45; j.position.set(0.08 + Math.sin(c.a) * d * 0.75, 0.05 + 4 * c.h * w * (1 - w), Math.cos(c.a) * d); j.rotation.set(w * c.s, w * c.s * 0.7, w * 3); j.scale.setScalar(1 - sstep(0.75, 1, w) * 0.95); });
}

const NOBOX = [];
export default {
  id: 'gear_base_wooden_sword', label: 'Wooden Sword', family: 'Weapons', old: 'gear_base_wooden_sword',
  blurb: 'A short, fat sword that looks whittled by hand: knife-cut planes, pale worn edges, a crooked moustache of a crossguard and a teal cord grip. The red paint of the old one lives on as the peg.',
  build: field, anims: ['idle'],
  animate(group, t) { const M = group.userData.model; bobStand(M, t, { y: 0.8 }); sway(M.sword, 0.12 * Math.sin(t * 2.2 - 0.6)); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.4], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => { const M = onPip(); return M.root; }, anims: ['hold'], hitbox: NOBOX,
      animate(group, t, { dt }) { const M = group.userData.model; holdPose(M, t, dt); sway(M.sword, 0.15 * Math.sin(t * 2.1)); } },
    { label: 'Swing', build: swinging, anims: ['combo'], animate: animateSwing, hitbox: [{ type: 'cylinder', size: [REACH, 1.2], pos: [0, 0.4, 0], sensor: true, note: 'reach of cuts one and two, 1.7 m (the game uses the front 120 degrees of it)' }] },
    { label: 'Close up', build: () => { const M = new K.Model('sword_close_up'), f = M.joint('float', null, [0, 0.38, 0]); M.sword = weapon(); f.add(M.sword); return M.root; }, anims: ['idle'], hitbox: [{ type: 'box', size: [0.35, 0.8, 0.13], pos: [0, 0.58, 0], sensor: true, note: 'blade, moves with the sword' }],
      animate(group, t) { const M = group.userData.model; M.J.float.position.y = 0.38 + 0.02 * Math.sin(t * 2.2); sway(M.sword, 0.12 * Math.sin(t * 2.2 - 0.6)); } },
  ],
  notes: "Nodes: swordWood (blade, guard, pommel), swordGrip, swordPeg, and swordTail on the joint cordTail, the only moving part (sway it by rotation.z). The game finds nothing on this weapon by name. "
    + `Trail points in the weapon's own space, also there as empty nodes "tip" and "base": info.tip = (${TIP.join(', ')}), info.base = (${BASE.join(', ')}); PlayerModel falls back to (0, 0.8, 0) and (0, 0.3, 0), which would stop short of this tip. `
    + 'Origin is the middle of the fist; the grip runs from y -0.16 to 0.17, so nothing else needs to move. In setHeld turn the sword half round its own axis so the higher guard end points away from his face. '
    + 'The swing view is slowed down to about two thirds of game speed. The tip twinkles at the end of cuts one and two, when a tap powers the next cut. Its swooshes, twinkle, wave ridges and chips belong to the preview, ready to copy for the real effects.',
};
