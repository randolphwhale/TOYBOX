// Glide Cape: purple outside, gold inside, gold rolled collar and round clasp, as the old one. One cloth surface with real
// thickness, five modelled folds that end in five soft petals, and a gilded hem. Each state (field, stand, run, glide) is a small
// table of rows; `cape.update()` mixes the tables by weight, so the game can blend between them.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, sstep, mix, clamp, cr } = K;

const NU = 30, NV = 9, THICK = 0.026, HEM = 6; // cells across, cells down, cloth thickness, sides of the hem roll
const PURPLE = '#8650f5', LINING = '#ffc22b', GOLD = '#ffb81f', RUBY = '#f0384a';

// rows from collar to hem: [y, z of the middle, radius x, how far the sides come forward, how far the sides rise, half angle in degrees]
// a point is x = X sin(a), z = z0 + D (1 - cos a), y = y0 + S (1 - cos a). Worn states: metres above the floor in Pip's upright frame
const STATES = {
  field: { fold: 0.05, foldTop: 0.012, rows: [[1.0, -0.17, 0.18, 0.185, -0.02, 158], [0.915, -0.325, 0.345, 0.33, -0.03, 146], [0.68, -0.4, 0.42, 0.39, -0.01, 132], [0.41, -0.385, 0.41, 0.375, 0.0, 124], [0.15, -0.45, 0.48, 0.43, 0.02, 120]] },
  stand: { fold: 0.05, foldTop: 0.004, rows: [[0.95, -0.3, 0.29, 0.3, 0, 96], [0.815, -0.385, 0.4, 0.33, 0.1, 82], [0.6, -0.42, 0.45, 0.36, 0.03, 68], [0.39, -0.45, 0.53, 0.38, 0.02, 65], [0.18, -0.5, 0.63, 0.44, 0.02, 64]] },
  run: { fold: 0.045, foldTop: 0.004, rows: [[0.95, -0.3, 0.29, 0.3, 0, 96], [0.9, -0.47, 0.42, 0.37, 0.04, 84], [0.8, -0.7, 0.5, 0.26, -0.07, 74], [0.63, -0.91, 0.58, 0.18, -0.11, 68], [0.47, -1.1, 0.66, 0.14, -0.1, 66]] },
  glide: { fold: 0.04, foldTop: 0.004, rows: [[0.95, -0.3, 0.29, 0.3, 0, 96], [0.75, -0.465, 0.48, 0.2, 0.15, 114], [0.45, -0.62, 0.72, 0.265, 0.287, 132], [0.12, -0.63, 0.94, 0.25, 0.46, 137], [-0.17, -0.5, 1.13, 0.17, 0.6, 142]] },
};
// five broad folds with narrow valleys: 1 on a ridge, -1 in a valley. Ridges sit at u = 0, 0.4, 0.8
const ridge = (u) => Math.pow((1 + Math.cos(u * Math.PI * 5)) / 2, 0.62) * 2 - 1;

class Cape {
  constructor(M, parent, { field = false } = {}) {
    this.field = field; const W = NU + 1, n = W * (NV + 1); this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.B = new Float32Array(n * 3);
    // the two faces of the cloth share one grid. The painted shade sits in the valleys and under the collar, where it belongs
    const face = (inside) => {
      const g = new THREE.BufferGeometry(), idx = [], col = [];
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; inside ? idx.push(a, d, b, a, c, d) : idx.push(a, b, d, a, d, c); }
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const v = j / NV, r = ridge(i / NU * 2 - 1) * (inside ? -1 : 1), k = 1 - (inside ? 0.16 : 0.24) * sstep(0.5, -1, r) * sstep(0.08, 0.7, v) - 0.2 * sstep(0.22, 0, v);
        const lift = inside ? 0 : sstep(0.35, 1, v) * 0.14; col.push(k * (1 + lift), k * k * (1 + lift * 1.3), Math.sqrt(k));
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(n * 3, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n * 3, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
    };
    this.out = M.add(face(false), K.mat(PURPLE, { finish: 'cloth' }), parent, { name: 'capeOuter' });
    this.inn = M.add(face(true), K.mat(LINING, { finish: 'cloth', emissive: '#ff9a10', glow: 0.26 }), parent, { name: 'capeLining' });
    // the gilded hem: one roll down a side, round the petals and up the other side
    const path = this.path = []; for (let j = 0; j <= NV; j++) path.push([0, j]); for (let i = 1; i <= NU; i++) path.push([i, NV]); for (let j = NV - 1; j >= 0; j--) path.push([NU, j]);
    const h = new THREE.BufferGeometry(), hi = [], L = path.length; for (let p = 0; p < L - 1; p++) for (let s = 0; s < HEM; s++) { const a = p * HEM + s, b = p * HEM + (s + 1) % HEM, c = a + HEM, d = b + HEM; hi.push(a, b, c, b, d, c); }
    h.setAttribute('position', new THREE.Float32BufferAttribute(L * HEM * 3, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(L * HEM * 3, 3)); h.setIndex(hi);
    this.hem = M.add(h, K.mat(GOLD, { finish: 'metal', env: 0.22, spec: 0.45 }), parent, { name: 'capeHem' });
    for (const m of [this.out, this.inn, this.hem]) m.frustumCulled = false;
    this.collar(M, parent);
  }
  collar(M, parent) {
    const gold = K.mat(GOLD, { finish: 'metal', env: 0.22, spec: 0.45 }), pts = [], f = this.field, n = 18;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), k = sstep(0.15, -0.95, c); // a = 0 is the back of the neck
      pts.push(f ? V3(Math.sin(a) * 0.185, 1.0 + 0.006 * c - 0.02 * k, -c * 0.19 + 0.012) : V3(Math.sin(a) * mix(0.3, 0.27, k), 0.955 - 0.14 * k, -c * mix(0.305, 0.236, k))); }
    const fat = (v) => 0.04 + 0.005 * Math.cos(v * TAU);
    M.add(K.tube(pts, fat, fat, { closed: true, seg: 6, rings: 18 }), gold, parent, { name: 'capeCollar' });
    const at = f ? [0, 0.965, 0.228] : [0, 0.812, 0.262], r = [f ? 0.05 : 0.1, 0, 0];
    const disc = K.lathe([[0.03, -0.012], [0.062, -0.006], [0.07, 0.01], [0.058, 0.026], [0.042, 0.018]], { seg: 12, smoothing: 1 }).rotateX(Math.PI / 2);
    M.add(disc, gold, parent, { p: at, r, name: 'capeClasp' });
    const gem = K.lathe([[0.044, 0.012], [0.036, 0.034], [0, 0.046]], { seg: 8, smoothing: 1 }).rotateX(Math.PI / 2);
    M.add(gem, K.mat(RUBY, { finish: 'gloss' }), parent, { p: at, r, name: 'capeGem' });
  }
  // w: weight of each state, e.g. { stand: 0.3, run: 0.7 }. t: seconds. yaw: how far the shoulders are twisted (the cloth lags).
  // stride: phase of the run. hands: [left, right] points the front corners are held at while gliding
  update(t, w, { yaw = 0, stride = t * 13, hands = null } = {}) {
    const W = NU + 1, { P, N, B } = this; let sum = 0; for (const k in w) sum += w[k]; const S = Object.entries(w).filter((q) => q[1] > 0.001).map(([k, q]) => [STATES[k], q / sum]);
    const R = [0, 1, 2, 3, 4].map((j) => [0, 1, 2, 3, 4, 5].map((k) => S.reduce((a, [s, q]) => a + s.rows[j][k] * q, 0))), fold = S.reduce((a, [s, q]) => a + s.fold * q, 0), top = S.reduce((a, [s, q]) => a + s.foldTop * q, 0);
    const g = (k) => (w[k] || 0) / sum, run = g('run'), glide = g('glide'), calm = g('stand') + g('field'), T = TAU / 4, row = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU * 2 - 1, v0 = j / NV, rg = ridge(u), v = v0 * (1 - v0 * v0 * ((0.045 + 0.03 * run + 0.035 * glide) * (1 - rg) + 0.05 * sstep(0.86, 1, Math.abs(u)) * (1 - glide))); // petals
      const x = v * 4, q = Math.min(3, Math.floor(x)), f = x - q; for (let k = 0; k < 6; k++) row[k] = cr((R[q - 1] || R[0])[k], R[q][k], R[q + 1][k], (R[q + 2] || R[4])[k], f);
      const a = u * row[5] * Math.PI / 180, c = 1 - Math.cos(a), o = (j * W + i) * 3; let X = row[2] * Math.sin(a), Yy = row[0] + row[4] * c, Z = row[1] + row[3] * c;
      // the whole cloth swings: calm sway, or the stream swinging with the stride
      const e = v * v; X += e * (calm * 0.022 * Math.sin(T * 2 * t - v * 2) + run * 0.08 * Math.sin(stride - v * 2.6)); Yy += e * run * (0.1 * Math.sin(stride * 2 - v * 4.4)); Z += e * calm * 0.02 * Math.sin(T * t * 2 + 1 - v * 2);
      if (w.field) { const b = e * g('field'); Yy += b * 0.035 * Math.sin(T * 2 * t + u * 2.2); X *= 1 + b * 0.07 * Math.sin(T * 2 * t + 0.8); Z *= 1 + b * 0.09 * Math.sin(T * 2 * t + 2.2 + u); } // air filling it from below
      if (yaw) { const y = -yaw * sstep(0.05, 0.6, v), cs = Math.cos(y), sn = Math.sin(y), nx = X * cs + Z * sn; Z = -X * sn + Z * cs; X = nx; }
      if (hands) { const e2 = Math.pow(Math.abs(u), 5) * Math.pow(v0, 3), hnd = hands[u < 0 ? 0 : 1], r4 = R[4], ac = r4[5] * Math.PI / 180, cc = 1 - Math.cos(ac); X += e2 * (hnd.x - Math.sign(u) * r4[2] * Math.sin(ac)); Yy += e2 * (hnd.y - r4[0] - r4[4] * cc); Z += e2 * (hnd.z - r4[1] - r4[3] * cc); }
      B[o] = X; B[o + 1] = Yy; B[o + 2] = Z;
    }
    this.normals(B);
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { // folds and travelling ripples stand up along the normal
      const u = i / NU * 2 - 1, v = j / NV, o = (j * W + i) * 3, pin = hands ? 1 - Math.pow(Math.abs(u), 6) * v : 1;
      const d = (mix(top, fold, sstep(0, 0.85, v)) * ridge(u) * (1 + 0.25 * calm * Math.sin(T * 2 * t - v * 5 + u * 2)) + v * (calm * 0.02 * Math.sin(T * 3 * t - v * 6 + u * 2.5) + run * 0.06 * Math.sin(stride * 2 - v * 7 + u * 1.4) + glide * 0.022 * Math.sin(T * 8 * t - v * 7 + Math.abs(u) * 3))) * pin;
      for (let k = 0; k < 3; k++) P[o + k] = B[o + k] + N[o + k] * d;
    }
    this.normals(P);
    const put = (mesh, s) => { const p = mesh.geometry.attributes.position, m = mesh.geometry.attributes.normal; for (let i = 0; i < P.length; i++) { p.array[i] = P[i] + N[i] * s * THICK / 2; m.array[i] = N[i] * s; } p.needsUpdate = m.needsUpdate = true; mesh.geometry.boundingBox = mesh.geometry.boundingSphere = null; };
    put(this.out, 1); put(this.inn, -1);
    const hp = this.hem.geometry.attributes.position, hn = this.hem.geometry.attributes.normal, path = this.path, L = path.length, id = (p) => (path[p][1] * W + path[p][0]) * 3, A = V3(), C = V3(), Nn = V3(), In = V3(), D = V3();
    for (let p = 0; p < L; p++) {
      const o = id(p); A.fromArray(P, id(Math.max(0, p - 1))); C.fromArray(P, id(Math.min(L - 1, p + 1))).sub(A).normalize(); Nn.fromArray(N, o); In.crossVectors(Nn, C).normalize(); A.fromArray(P, o);
      const wide = 0.041; A.addScaledVector(In, wide * 0.5);
      for (let s = 0; s < HEM; s++) { const a = s / HEM * TAU, cs = Math.cos(a), sn = Math.sin(a), q = (p * HEM + s) * 3; D.copy(A).addScaledVector(In, cs * wide).addScaledVector(Nn, sn * 0.027); hp.array[q] = D.x; hp.array[q + 1] = D.y; hp.array[q + 2] = D.z; D.set(0, 0, 0).addScaledVector(In, cs * 0.75).addScaledVector(Nn, sn).normalize(); hn.array[q] = D.x; hn.array[q + 1] = D.y; hn.array[q + 2] = D.z; }
    }
    hp.needsUpdate = hn.needsUpdate = true; this.hem.geometry.boundingBox = this.hem.geometry.boundingSphere = null;
  }
  normals(Q) { // outward: away from the wearer
    const W = NU + 1, N = this.N, a = V3(), b = V3(), q = V3();
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const at = (I, J) => (J * W + I) * 3; a.fromArray(Q, at(Math.min(NU, i + 1), j)).sub(q.fromArray(Q, at(Math.max(0, i - 1), j))); b.fromArray(Q, at(i, Math.min(NV, j + 1))).sub(q.fromArray(Q, at(i, Math.max(0, j - 1)))); a.cross(b).normalize(); N.set([a.x, a.y, a.z], at(i, j)); }
  }
}

// ---------- on Pip. The cape hangs from the spine joint, in metres above the floor. The scarf ring stays on top of the gold collar;
// the two scarf tails are hidden while he wears it
function wearer() {
  const M = new K.Model('cape_on_pip'), body = M.joint('body', null, [0, 0, 0]), pip = makePip(); body.add(pip.root);
  const g = M.joint('cape', null); pip.joints.spine.add(g); g.scale.setScalar(1 / 1.25); g.position.set(0, -(pip.D.hip + 0.02), 0); g.userData.rest = null;
  for (const b of pip.rig.tails) b[0].visible = false;
  M.pip = pip; M.cape = new Cape(M, g); return M;
}
const buildWorn = (state) => () => { const M = wearer(); M.cape.update(0, { [state]: 1 }); return M.root; };
const twist = (pip) => pip.joints.spine.rotation.y + pip.joints.hips.rotation.y;

function glidePose(M, t) {
  const { pip } = M, J = pip.joints, T = TAU / 4, b = Math.sin(T * t); M.rest(); pip.pose(t, 'stand', 10);
  M.J.body.position.set(0, 0.75 + b * 0.05, -0.55); M.J.body.rotation.set(0.8 + 0.04 * Math.sin(T * t + 1), 0, 0.05 * Math.sin(T * t + 2));
  J.head.rotation.set(-0.48, 0, 0); J.spine.rotation.set(0.05, 0, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J['arm' + k].rotation.set(0, s * 0.35, s * (1.72 + 0.05 * Math.sin(T * 2 * t))); J['fore' + k].rotation.set(0, 0, 0); J['leg' + k].rotation.set(0.3 + 0.1 * Math.sin(T * 2 * t + s * 1.2), 0, s * 0.06); J['shin' + k].rotation.x = 0.3; J['foot' + k].rotation.set(0.5, 0, 0); }
  M.root.updateMatrixWorld(true); const hands = ['L', 'R'].map((k) => M.J.cape.worldToLocal(pip.J['hand' + k].getWorldPosition(V3())));
  M.cape.update(t, { glide: 1 }, { hands });
}

export default {
  id: 'pu_cape', label: 'Gilded Cape', family: 'Powers', old: 'pu_cape',
  blurb: 'Still purple outside, gold inside, with the gold collar and round clasp. Now it is thick cloth with five soft folds, a gilded petal hem, and it opens into a wing when Pip glides.',
  build() { const M = new K.Model('pu_cape'), f = M.joint('float'); M.cape = new Cape(M, f, { field: true }); M.cape.update(0, { field: 1 }); return M.root; },
  anims: ['idle'],
  animate(group, t) { const M = group.userData.model, J = M.rest(); J.float.position.y = 0.06 + 0.04 * Math.sin(TAU / 2 * t); J.float.rotation.y = t * TAU / 4; M.cape.update(t, { field: 1 }); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it, same as the old one' }],
  views: [
    { label: 'In the field' },
    { label: 'Worn, standing', build: buildWorn('stand'), anims: ['stand'], hitbox: [], animate(group, t, { dt }) { const M = group.userData.model; M.pip.pose(t, 'stand', dt); M.cape.update(t, { stand: 1 }, { yaw: twist(M.pip) }); } },
    { label: 'Worn, running', build: buildWorn('run'), anims: ['run'], hitbox: [], animate(group, t, { dt }) { const M = group.userData.model; M.pip.pose(t, 'run', dt); M.cape.update(t, { run: 1 }, { yaw: twist(M.pip), stride: t * M.pip.rig.F.runSpeed }); } },
    { label: 'Gliding', build: buildWorn('glide'), anims: ['glide'], hitbox: [], animate(group, t) { glidePose(group.userData.model, t); } },
  ],
  notes: 'Nodes: capeOuter, capeLining, capeHem, capeCollar, capeClasp, capeGem. The game finds no node of this piece by name; the pickup keeps its own halo and glow disc. '
    + 'PlayerModel this.cape becomes the `cape` joint on the spine; capeX is replaced by cape.update(t, { stand, run, glide }, { yaw, stride, hands }), whose weights can be blended. '
    + 'The gold collar sits just under the scarf. The two scarf tails are hidden while the cape is worn. For gliding, pass both hand positions and the front corners stay in his fists. '
    + 'The cloth is rebuilt on the CPU each frame (310 points): one copy per frame can be shared by every pickup in view.',
};
