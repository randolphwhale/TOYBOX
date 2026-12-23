// Gilded Cape: one smooth purple cloth with a gold lining, a plain gold border, a round gold collar and one gold clasp.
// The cloth is a single closed skin (outside, rounded border, lining), so it has real thickness and no gaps. Each state
// (field, stand, run, glide) is a small table; `cape.update()` mixes the tables by weight, so the game can blend between them.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, sstep, mix, cr } = K;

const NU = 12, NV = 5, W = NU + 1, HALF = 0.02; // cells across, cells down, half the cloth's thickness
const PURPLE = '#8a55ee', LINING = '#ffbf36', GOLD = '#ffbe26';

// rows from collar to hem: [y, z of the middle, radius x, how far the sides come forward, how far the sides rise, half angle in degrees]
// a point is x = X sin(a), z = z0 + D (1 - cos a), y = y0 + S (1 - cos a). Worn states: metres above the floor in Pip's upright frame
const STATES = {
  field: { fold: 0.04, border: 0.075, rows: [[1.105, -0.17, 0.17, 0.17, -0.01, 179], [1.0, -0.3, 0.335, 0.28, -0.03, 169], [0.7, -0.325, 0.37, 0.305, 0, 161], [0.38, -0.355, 0.4, 0.33, 0.01, 155], [0.06, -0.45, 0.485, 0.405, 0.035, 151]] },
  stand: { fold: 0.04, border: 0.075, rows: [[0.925, -0.29, 0.28, 0.29, 0, 96], [0.815, -0.385, 0.4, 0.33, 0.1, 82], [0.6, -0.42, 0.45, 0.36, 0.03, 70], [0.39, -0.46, 0.54, 0.38, 0.02, 67], [0.17, -0.52, 0.64, 0.44, 0.03, 66]] },
  run: { fold: 0.04, border: 0.075, rows: [[0.925, -0.29, 0.28, 0.29, 0, 96], [0.9, -0.47, 0.42, 0.37, 0.04, 84], [0.8, -0.7, 0.545, 0.355, -0.095, 62], [0.65, -0.93, 0.641, 0.247, -0.151, 57], [0.5, -1.14, 0.736, 0.195, -0.139, 55]] },
  glide: { fold: 0.045, border: 0.085, rows: [[0.925, -0.29, 0.28, 0.29, 0, 96], [0.75, -0.465, 0.48, 0.2, 0.15, 114], [0.45, -0.62, 0.72, 0.265, 0.287, 132], [0.12, -0.63, 0.94, 0.25, 0.46, 137], [-0.17, -0.5, 1.13, 0.17, 0.6, 142]] },
};
const across = (i) => { const u = i / NU * 2 - 1; return u * (1 - 0.06 * (1 - u * u) * 2); }; // the cells beside the border are a little wider
const ridge = (u) => Math.cos(u * Math.PI * 3); // three broad folds: ridges at u = -2/3, 0, 2/3

// one painting for both faces: the left half is the purple outside, the right half the gold lining, collar at the top
let TEX; const texture = () => TEX ??= K.paint(128, 128, (g) => {
  const side = (x0, base, stops, valley, light, sign) => {
    g.save(); g.beginPath(); g.rect(x0, 0, 64, 128); g.clip(); g.fillStyle = base; g.fillRect(x0, 0, 64, 128);
    for (let x = 0; x < 64; x++) { const r = ridge((x + 0.5) / 32 - 1) * sign, q = g.createLinearGradient(0, 0, 0, 128), c = r < 0 ? valley : light, a = Math.abs(r) * (r < 0 ? 0.42 : 0.26); q.addColorStop(0.08, K.hex(c, 0)); q.addColorStop(0.6, K.hex(c, a)); q.addColorStop(1, K.hex(c, a * 0.8)); g.fillStyle = q; g.fillRect(x0 + x, 0, 1, 128); }
    const q = g.createLinearGradient(0, 0, 0, 128); for (const [t, c, a] of stops) q.addColorStop(t, K.hex(c, a)); g.fillStyle = q; g.fillRect(x0, 0, 64, 128); g.restore();
  };
  side(0, PURPLE, [[0, '#3c1a96', 0.5], [0.3, '#3c1a96', 0], [0.65, '#c79bff', 0], [1, '#c79bff', 0.22]], '#5226b8', '#b78cff', 1);
  side(64, LINING, [[0, '#b85a08', 0.6], [0.45, '#b85a08', 0.12], [1, '#b85a08', 0]], '#d8780f', '#ffe08a', -1);
});

const PATH = []; for (let j = 0; j <= NV; j++) PATH.push([0, j]); for (let i = 1; i <= NU; i++) PATH.push([i, NV]); for (let j = NV - 1; j >= 0; j--) PATH.push([NU, j]);
const at = (i, j) => (j * W + i) * 3, a3 = V3(), b3 = V3(), c3 = V3(), row = [];

class Cape {
  constructor(M, parent, { field = false } = {}) {
    const n = W * (NV + 1), L = PATH.length; this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.S = new Float32Array(L * 3);
    const cloth = new THREE.BufferGeometry(), uv = [], ci = [];
    for (const inside of [0, 1]) for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      uv.push(inside * 0.5 + mix(0.01, 0.49, across(i) / 2 + 0.5), 1 - mix(0.01, 0.99, j / NV)); if (i === NU || j === NV) continue;
      const a = inside * n + j * W + i, b = a + 1, c = a + W, d = c + 1, turn = i >= NU / 2; // the diagonals mirror, left and right
      const t = turn ? [a, b, c, b, d, c] : [a, b, d, a, d, c]; for (let k = 0; k < 6; k += 3) inside ? ci.push(t[k], t[k + 2], t[k + 1]) : ci.push(t[k], t[k + 1], t[k + 2]);
    }
    const buf = (g, count) => { for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(count * 3, 3)); };
    buf(cloth, n * 2); cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cloth.setIndex(ci);
    this.cloth = M.add(cloth, K.mat('#ffffff', { finish: 'cloth', map: texture(), emissive: '#ffd27a', glow: 0.32 }), parent, { name: 'capeCloth' });
    // the gold: the border (3 points across, moves with the cloth), then the collar and clasp
    const band = new THREE.BufferGeometry(), bi = []; buf(band, L * 3); band.setAttribute('uv', new THREE.Float32BufferAttribute(L * 6, 2));
    for (let p = 0; p < L - 1; p++) for (let s = 0; s < 2; s++) { const a = p * 3 + s, b = a + 1, c = a + 3, d = a + 4; bi.push(a, c, b, b, c, d); } band.setIndex(bi);
    this.gold = M.add(K.merge([band, ...neck(field)]), K.mat(GOLD, { finish: 'metal', env: 0.16, spec: 0.4 }), parent, { name: 'capeGold' });
    this.cloth.frustumCulled = this.gold.frustumCulled = false;
  }
  // t: seconds. w: weight of each state, e.g. { stand: 0.3, run: 0.7 }. yaw: how far the shoulders are twisted (the cloth lags).
  // hands: [left, right] points the front corners are held at while gliding
  update(t, w, { yaw = 0, hands = null } = {}) {
    const { P, N, S } = this; let sum = 0; for (const k in w) sum += w[k]; const Q = Object.entries(w).filter((q) => q[1] > 0.001).map(([k, q]) => [STATES[k], q / sum]);
    const R = [0, 1, 2, 3, 4].map((j) => [0, 1, 2, 3, 4, 5].map((k) => Q.reduce((a, [s, q]) => a + s.rows[j][k] * q, 0))), fold = Q.reduce((a, [s, q]) => a + s.fold * q, 0), border = Q.reduce((a, [s, q]) => a + s.border * q, 0);
    const g = (k) => (w[k] || 0) / sum, run = g('run'), glide = g('glide'), calm = g('stand') + g('field'), T = TAU / 4;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = across(i), au = Math.abs(u), v0 = j / NV, v = v0 * (1 - (0.09 * Math.pow(au, 8) + 0.05 * u * u) * v0 * v0 * (1 - glide * 0.5)); // rounded lower corners
      const x = v * 4, q = Math.min(3, Math.floor(x)); for (let k = 0; k < 6; k++) row[k] = cr((R[q - 1] || R[0])[k], R[q][k], R[q + 1][k], (R[q + 2] || R[4])[k], x - q);
      const a = u * (1 - 0.05 * Math.pow(au, 8) * v0 * v0) * row[5] * Math.PI / 180, c = 1 - Math.cos(a), e = v * v, d = fold * ridge(u) * sstep(0.05, 0.9, v) * (hands ? 1 - Math.pow(au, 6) * v : 1);
      let X = (row[2] + d) * Math.sin(a), Yy = row[0] + row[4] * c, Z = row[1] + row[3] * c - d * Math.cos(a);
      X += e * (calm * 0.02 * Math.sin(T * 2 * t - v * 2) + run * 0.05 * Math.sin(T * 4 * t - v * 2.6)); Z += e * calm * 0.025 * Math.sin(T * 2 * t + 1 - v * 2);
      Yy += run * v * 0.085 * Math.sin(T * 6 * t - v * 4.6 + u * 0.7) + glide * v * (1 - Math.pow(au, 4)) * 0.045 * Math.sin(T * 3 * t - v * 3.5);
      if (yaw) { const y = -yaw * sstep(0.05, 0.6, v), cs = Math.cos(y), sn = Math.sin(y), nx = X * cs + Z * sn; Z = -X * sn + Z * cs; X = nx; }
      if (hands) { const e2 = Math.pow(au, 5) * Math.pow(v0, 3), h = hands[u < 0 ? 0 : 1], r4 = R[4], ac = r4[5] * Math.PI / 180, cc = 1 - Math.cos(ac); X += e2 * (h.x - Math.sign(u) * r4[2] * Math.sin(ac)); Yy += e2 * (h.y - r4[0] - r4[4] * cc); Z += e2 * (h.z - r4[1] - r4[3] * cc); }
      P.set([X, Yy, Z], at(i, j));
    }
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { // normals point away from the wearer
      a3.fromArray(P, at(Math.min(NU, i + 1), j)).sub(c3.fromArray(P, at(Math.max(0, i - 1), j))); b3.fromArray(P, at(i, Math.min(NV, j + 1))).sub(c3.fromArray(P, at(i, Math.max(0, j - 1)))); a3.cross(b3).normalize().toArray(N, at(i, j));
    }
    // the border: its middle runs along the edge; the cloth's own edge moves in to meet it, on both faces
    const L = PATH.length, gp = this.gold.geometry.attributes.position, gn = this.gold.geometry.attributes.normal;
    for (let p = 0; p < L; p++) { const o = at(...PATH[p]); a3.fromArray(P, at(...PATH[Math.min(L - 1, p + 1)])).sub(b3.fromArray(P, at(...PATH[Math.max(0, p - 1)]))); b3.fromArray(N, o).cross(a3).normalize().negate().toArray(S, p * 3); }
    for (let p = 0; p < L; p++) {
      // move toward the next point of the cloth, far enough for an even border, and never past that point
      const [pi, pj] = PATH[p], o = at(pi, pj), side = pi === 0 || pi === NU, hem = pj === NV, inner = at(pi === 0 ? 1 : pi === NU ? NU - 1 : pi, hem ? NV - 1 : pj);
      a3.fromArray(P, o); b3.fromArray(S, p * 3); c3.fromArray(P, inner).sub(a3); const wide = border * mix(0.5, 1, sstep(0, 0.4, pj / NV)), f = Math.min(0.72, wide / Math.max(1e-3, side && hem ? c3.length() * 0.72 : c3.dot(b3)));
      const move = c3.clone().multiplyScalar(f); c3.fromArray(N, o);
      for (let k = 0; k < 3; k++) {
        const e = a3.getComponent(k), s = b3.getComponent(k), m = c3.getComponent(k), y = p * 9 + k, q = e + move.getComponent(k); P[o + k] = q;
        gp.array[y] = q + m * HALF; gp.array[y + 3] = e - s * 0.012; gp.array[y + 6] = q - m * HALF;
        gn.array[y] = m * 0.9 + s * 0.44; gn.array[y + 3] = m * 0.35 - s * 0.94; gn.array[y + 6] = -m * 0.9 + s * 0.44;
      }
    }
    gp.needsUpdate = gn.needsUpdate = true;
    const cp = this.cloth.geometry.attributes.position, cn = this.cloth.geometry.attributes.normal, n = P.length;
    for (let i = 0; i < n; i++) { cp.array[i] = P[i] + N[i] * HALF; cp.array[n + i] = P[i] - N[i] * HALF; cn.array[i] = N[i]; cn.array[n + i] = -N[i]; }
    cp.needsUpdate = cn.needsUpdate = true; for (const m of [this.cloth, this.gold]) m.geometry.boundingBox = m.geometry.boundingSphere = null;
  }
}
// a plain round collar and one domed clasp
const ROLL = [[0.038, 0.034], [-0.034, 0.034], [-0.034, -0.038], [0.053, -0.04]];
function neck(field) {
  const pts = [], n = 12;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), k = sstep(0.15, -0.95, c); // a = 0 is the back of the neck
    pts.push(field ? V3(Math.sin(a) * 0.185, 1.13 - 0.01 * k, -c * 0.185) : V3(Math.sin(a) * mix(0.3, 0.27, k), 0.955 - 0.14 * k, -c * mix(0.305, 0.236, k))); }
  // four-sided and smooth shaded, so it reads as a round roll; its lower edge laps over the cloth
  const collar = K.skinGrid(4, n, (q, v) => { const p = pts[Math.round(v * n) % n], [x, y] = ROLL[Math.round(q * 4) % 4], o = V3(p.x, 0, p.z).normalize(); return p.clone().addScaledVector(o, x).add(V3(0, y, 0)); });
  const clasp = K.lathe([[0.098, -0.03], [0.08, 0.034, 1], [0, 0.046]], { seg: 8, smoothing: 1 }), ix = [...clasp.index.array], at0 = clasp.attributes.position, pole = (i) => Math.hypot(at0.getX(i), at0.getZ(i)) < 1e-4;
  clasp.setIndex(ix.filter((_, k) => { const f = k - k % 3; return +pole(ix[f]) + pole(ix[f + 1]) + pole(ix[f + 2]) < 2; })); // drop the empty triangles at the centre
  const cn = clasp.attributes.normal; for (let i = 0; i < cn.count; i++) { a3.fromBufferAttribute(cn, i).normalize(); if (pole(i) || a3.y > 0.6) a3.set(at0.getX(i) * 3, 1, at0.getZ(i) * 3).normalize(); cn.setXYZ(i, a3.x, a3.y, a3.z); } // one soft dome
  return [collar, K.place(clasp, { p: field ? [0, 1.065, 0.222] : [0, 0.8, 0.275], r: [Math.PI / 2 + 0.05, 0, 0] })];
}

// ---------- on Pip. The cape hangs from the spine joint, in metres above the floor. The scarf ring stays on top of the gold collar;
// the two scarf tails are hidden while he wears it
function wearer() {
  const M = new K.Model('cape_on_pip'), body = M.joint('body'), pip = makePip(); body.add(pip.root);
  const g = M.joint('cape'); pip.joints.spine.add(g); g.scale.setScalar(1 / 1.25); g.position.set(0, -(pip.D.hip + 0.02), 0); g.userData.rest = null;
  for (const b of pip.rig.tails) b[0].visible = false;
  for (const m of pip.joints.spine.children) if (m.isMesh && m.geometry.type === 'SphereGeometry') m.visible = false; // his shirt button: the clasp takes its place
  M.pip = pip; M.cape = new Cape(M, g); return M;
}
const worn = (state, label) => ({
  label, anims: [state], hitbox: [], build() { const M = wearer(); M.cape.update(0, { [state]: 1 }); return M.root; },
  animate(group, t, { dt }) { const M = group.userData.model, J = M.pip.joints; M.pip.pose(t, state, dt); M.cape.update(t, { [state]: 1 }, { yaw: J.spine.rotation.y + J.hips.rotation.y }); },
});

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
  blurb: 'The same purple cape with its gold lining and round gold collar, now one smooth, thick cloth with three broad folds and a plain gold border.',
  build() { const M = new K.Model('pu_cape'), f = M.joint('float'); M.cape = new Cape(M, f, { field: true }); M.cape.update(0, { field: 1 }); return M.root; },
  anims: ['idle'],
  animate(group, t) { const M = group.userData.model, J = M.rest(); J.float.position.y = 0.06 + 0.04 * Math.sin(TAU / 2 * t); J.float.rotation.y = t * TAU / 4; M.cape.update(t, { field: 1 }); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it, same as the old one' }],
  views: [
    { label: 'In the field' },
    worn('stand', 'Worn, standing'),
    worn('run', 'Worn, running'),
    { label: 'Gliding', build() { const M = wearer(); glidePose(M, 0); return M.root; }, anims: ['glide'], hitbox: [], animate(group, t) { glidePose(group.userData.model, t); } },
  ],
  notes: 'Nodes: capeCloth, capeGold. The game finds no node of this piece by name. PlayerModel this.cape becomes the `cape` joint on the spine; capeX is replaced by '
    + 'cape.update(t, { stand, run, glide }, { yaw, hands }), whose weights can be blended. Hide the two scarf tails and the shirt button while the cape is worn. For gliding, pass both hand positions and the front corners stay in his fists. '
    + 'The cloth moves on the CPU (78 points a frame).',
};
