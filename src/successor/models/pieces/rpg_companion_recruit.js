// Companions: the people who join Pip's party. Sir Bramble (the hero of the piece) is a retired knight: a barrel of a man on two thin
// legs, in armour that no longer closes, with a beard over his breastplate, a visor that keeps clanking shut, and a cane that was a lance.
import * as K from '../kit.js';
import { folkRig, folkPose, blink } from '../folk.js';
const { V3, TAU, THREE, clamp, mix, sstep, loft, tube, lathe, extrude, ball, place, tint, merge } = K;

// ===================================================================  shared tools
// Everything is welded to its joint and merged by finish into a few skins, so a whole person costs a handful of draws.
// joint: a name (rigid), or (x, y, z) -> [[name, weight], ...]. Coordinates are the joint's own, or whole-body ones with { root: true }.
function skinner(M) {
  const names = Object.keys(M.J).filter((n) => M.J[n].isBone), bags = {}; M.root.updateMatrixWorld(true);
  const put = (key, geo, color, joint, o = {}) => {
    if (o.p || o.r || o.s) place(geo, o); if (o.root && M.up) geo.translate(0, M.up, 0); if (color) tint(geo, () => color); if (!geo.attributes.color) tint(geo, () => 1); const rigid = typeof joint === 'string';
    if (rigid && !o.root) geo.applyMatrix4(M.J[joint].matrixWorld);
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { if (rigid) { si[i * 4] = names.indexOf(joint); sw[i * 4] = 1; } else joint(p.getX(i), p.getY(i), p.getZ(i)).slice(0, 4).forEach(([n, w], c) => { si[i * 4 + c] = names.indexOf(n); sw[i * 4 + c] = w; }); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bags[key] ??= []).push(geo); return geo;
  };
  M.inv = Object.fromEntries(names.map((n) => [n, M.J[n].matrixWorld.clone().invert()]));
  return { put, names, done() { for (const k in bags) { const m = M.skin(merge(bags[k]), (M.mats?.[k] || MATS[k])(), names, { name: 'skin_' + k, receive: k !== 'skin' });
    m.updateWorldMatrix = function (up, down) { THREE.Object3D.prototype.updateWorldMatrix.call(this, up, down); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; } } }; // keeps measured sizes right when scaled
}
const MATS = {
  cloth: () => K.mat('#ffffff', { finish: 'cloth' }), skin: () => K.mat('#ffffff', { finish: 'skin' }), satin: () => K.mat('#ffffff', { finish: 'satin' }),
  metal: () => K.mat('#ffffff', { finish: 'metal', env: 0.42 }), gloss: () => K.mat('#ffffff', { finish: 'gloss' }), two: () => K.mat('#ffffff', { finish: 'cloth', side: THREE.DoubleSide }),
};
// open sheet of points, facing away from `from`
function sheet(nu, nv, pt, from = V3(0, 0, 0)) {
  const pos = [], uv = [], idx = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = pt(i / nu, j / nv, i, j); pos.push(q.x, q.y, q.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); K.smooth(g);
  const p = g.attributes.position, n = g.attributes.normal; let s = 0; for (let i = 0; i < p.count; i++) s += (p.getX(i) - from.x) * n.getX(i) + (p.getZ(i) - from.z) * n.getZ(i); if (s < 0) { K.flip(g); K.smooth(g); } return g;
}
// a curved plate: at(a, y, lift) is a surface; a runs a0..a1, y runs lo(a)..hi(a). Its edges turn inward so it has thickness; edge = outline for a rim
function plate(at, a0, a1, lo, hi, { nu = 14, nv = 6, lift = 0.02, thick = 0.03, cz = 0 } = {}) {
  const L = typeof lift === 'function' ? lift : () => lift, P = (u, v, d = 0) => { const a = mix(a0, a1, u), y = mix(lo(a), hi(a), v); return at(a, y, L(a, y, v) - d); };
  const geo = sheet(nu + 2, nv + 2, (_, __, i, j) => { const e = i === 0 || j === 0 || i === nu + 2 || j === nv + 2; return P(clamp((i - 1) / nu, 0, 1), clamp((j - 1) / nv, 0, 1), e ? thick : 0); }, V3(0, 0, cz));
  const edge = []; const n = 7, m = 4; for (let i = 0; i < n; i++) edge.push(P(i / n, 0)); for (let i = 0; i < m; i++) edge.push(P(1, i / m)); for (let i = 0; i < n; i++) edge.push(P(1 - i / n, 1)); for (let i = 0; i < m; i++) edge.push(P(0, 1 - i / m));
  return { geo, edge };
}
// surface of a lofted body: rings [y, rx, rz, cz] -> at(angle, y, lift). Angle 0 is the front, +X is positive
const surface = (S) => { const f = (y) => { let i = 0; while (i < S.length - 2 && y > S[i + 1][0]) i++; const t = clamp((y - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1), q = [Math.max(0, i - 1), i, i + 1, Math.min(S.length - 1, i + 2)].map((k) => S[k]); return [1, 2, 3].map((k) => K.cr(q[0][k] || 0, q[1][k] || 0, q[2][k] || 0, q[3][k] || 0, t)); }; return (a, y, l = 0) => { const [rx, rz, cz] = f(y); return V3(Math.sin(a) * (rx + l), y, cz + Math.cos(a) * (rz + l)); }; };
const button = (r, seg = 8) => place(lathe([[r, 0], [r, r * 0.35], [r * 0.7, r * 0.75], [0, r * 0.9]], { seg, smoothing: 1 }), { r: [Math.PI / 2, 0, 0] });
const split = (hi, lo, y0, b) => (x, y) => { const k = x < 0 ? 'L' : 'R', t = sstep(y0 + b, y0 - b, y); return [[hi + k, 1 - t], [lo + k, t]]; };
const bump = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x));

// ---------- faces: one painted sticker per mood
const MOODS = ['open', 'shut', 'happy', 'angry', 'dizzy', 'wide', 'tired', 'left', 'right'], MD = Object.fromEntries(MOODS.map((k, i) => [k, i]));
function eyesTex(mode, o) { // units: the sticker is 2 high and `asp` * 2 wide
  const { ex = 0.5, ey = 0, w = 0.34, h = 0.5, ink = '#17152b', skin = '#e9a67a', line = '#6d3826', lid = 0.3, asp = 1.6, extra, closed = ink } = o, m = MOODS[mode];
  return K.sticker(o.px || 128, (g) => {
    extra?.(g, m); if (o.draw) return o.draw(g, m);
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * ex, ey);
      if (m === 'shut') K.line(g, [[-w, 0.02], [0, -0.28, w, 0.02]], closed, 0.12);
      else if (m === 'happy') K.line(g, [[-w, -0.14], [0, 0.44, w, -0.14]], closed, 0.13);
      else if (m === 'dizzy') { K.oval(g, 0, 0, w * 1.05, h * 0.95, '#fff'); g.strokeStyle = ink; g.lineWidth = 0.09; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 2.1 * s, r = 0.02 + i / 40 * w * 0.75; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.2); } g.stroke(); }
      else {
        const wide = m === 'wide', lx = m === 'left' ? -w * 0.36 : m === 'right' ? w * 0.36 : -s * w * 0.12, W = wide ? w * 1.1 : w, H = wide ? h * 1.12 : h, k = wide ? 0.6 : 1;
        g.beginPath(); g.ellipse(0, 0, W, H, 0, 0, TAU); g.clip(); K.oval(g, 0, 0, W, H, '#fff'); const py = m === 'tired' ? -h * 0.3 : -h * 0.1; K.oval(g, lx, py, w * 0.6 * k, h * 0.62 * k, ink); K.oval(g, lx + w * 0.2 * k, py + h * 0.24 * k, w * 0.22 * k, h * 0.19 * k, '#fff');
        const L = wide ? null : m === 'angry' ? 0.42 : m === 'tired' ? 0.95 : lid, sl = m === 'angry' ? 0.24 : m === 'tired' ? -0.14 : -0.05;
        if (L) { const y = h * (1 - L * 1.05); K.poly(g, [[-1, 2], [1, 2], [1, y + s * sl * 1.6], [-1, y - s * sl * 1.6]], skin); K.line(g, [[-1, y - s * sl * 1.6], [1, y + s * sl * 1.6]], line, 0.075); }
      }
      g.restore();
    }
  }, asp);
}
function addFace(M, target, o, head = 'head', off = [0, 0, 0]) {
  M.faces = MOODS.map((_, i) => eyesTex(i, o)); const g = K.decal(target, { from: [0, o.y || 0, 2], w: o.size * (o.asp || 1.6), h: o.size, nx: 20, ny: 10, lift: 0.006 }), p = g.attributes.position, used = new Set(g.index.array), a = g.index.array[0];
  for (let i = 0; i < p.count; i++) if (!used.has(i)) p.setXYZ(i, p.getX(a), p.getY(a), p.getZ(a)); // rays that missed would spoil the measured size
  M.faceMesh = M.add(g, K.stickerMat(M.faces[0], { finish: 'skin', unique: true }), head, { p: off, name: 'face', receive: false });
}

// ---------- hands go where they are told: two-bone reach in whole-body space, so a cane stays planted and a banjo stays held
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mC = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eu = new THREE.Euler();
function worldOf(M, joint, out) { const l = []; for (let o = M.at(joint); o && o !== M.root; o = o.parent) l.unshift(o); out.identity(); for (const o of l) { o.updateMatrix(); out.multiply(o.matrix); } return out; }
const basis = (a, b, out) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(), z = x.clone().cross(y); return out.makeBasis(x, y, z); };
function reach(M, k, target, pole, turn = null) { // target, pole (where the elbow points), turn (Quaternion of the hand): whole-body space
  const J = M.J, D = M.D, u = D.upper, f = D.fore, inv = worldOf(M, 'spine', mA).clone().invert(), d = target.clone().applyMatrix4(inv).sub(J['arm' + k].position), len = clamp(d.length(), Math.abs(u - f) + 0.02, u + f - 0.002);
  const e = Math.PI - Math.acos(clamp((u * u + f * f - len * len) / (2 * u * f), -1, 1)), h = V3(0, -u - f * Math.cos(e), f * Math.sin(e)), pl = pole.clone().transformDirection(inv);
  const el = V3(0, -u, 0); if (e < 0.03) el.z -= 0.02; J['arm' + k].quaternion.setFromRotationMatrix(basis(d, pl, mB).multiply(basis(h, el, mC).transpose())); J['fore' + k].rotation.set(-e, 0, 0);
  if (turn) { worldOf(M, 'fore' + k, mB); mB.decompose(V3(), qA, V3()); J['hand' + k].quaternion.copy(qA.invert()).multiply(turn); }
}
// where a point of the resting body is now, if it is fixed to `joint`
const onto = (M, joint, x, y, z) => V3(x, y, z).applyMatrix4(M.inv[joint]).applyMatrix4(worldOf(M, joint, mC));
// the lower foot always rests on the ground (or never sinks, with air = true)
const pt = V3();
function plant(M, air = false) { let y = 9; for (const k of ['L', 'R']) { worldOf(M, 'foot' + k, mA); for (const q of M.sole) y = Math.min(y, pt.copy(q).applyMatrix4(mA).y); } M.J.hips.position.y -= air ? Math.min(0, y) : y; }
const legs = (J, k, x, knee, foot = -x - knee, out = 0) => { const q = k === 'L' ? -1 : 1; J['leg' + k].rotation.set(x, 0, q * out); J['shin' + k].rotation.set(knee, 0, 0); J['foot' + k].rotation.set(foot, q * 0.2, -q * out); };
const mood = (M, m) => { const x = M.faces[MD[m]]; if (M.faceMesh.material.map !== x) M.faceMesh.material.map = x; };

// ===================================================================  Sir Bramble
const B = { steel: '#b3bfd3', steelDk: '#7f8ca8', ember: '#f4581f', emberDk: '#c23a16', plum: '#4b3d70', plumDk: '#362b55', brass: '#f5b52e', leather: '#8b4a2b', hair: '#fffdf6', beard: '#e6ebf5', skin: '#ffc794', nose: '#ff8a6b', cream: '#fff0cf' };
const BODY = [[0.4, 0.2, 0.19, 0], [0.43, 0.3, 0.29, 0.015], [0.53, 0.395, 0.385, 0.045], [0.65, 0.435, 0.435, 0.065], [0.8, 0.445, 0.42, 0.05], [0.94, 0.41, 0.365, 0.02], [1.04, 0.3, 0.28, 0], [1.1, 0.2, 0.2, 0]];
const UP = 0.05, LANCE = 0.75;
// his arms on the cape: a ripe blackberry between leaves; and one honest patch
let capeMap; const capeTex = () => (capeMap ??= K.paint(256, 256, (g, w) => {
  g.fillStyle = B.ember; g.fillRect(0, 0, w, w); g.scale(w, w); g.lineCap = g.lineJoin = 'round';
  const leaf = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); K.poly(g, [[0, 0], [-0.55, -0.35, -0.3, -0.62], [-0.22, -0.95, 0, -1.12], [0.22, -0.95, 0.3, -0.62], [0.55, -0.35, 0, 0]], B.cream); K.line(g, [[0, -0.12], [0, -0.82]], B.ember, 0.07); g.restore(); };
  leaf(0.47, 0.37, -1.0, 0.19); leaf(0.53, 0.37, 1.0, 0.19); leaf(0.5, 0.36, 0, 0.15);
  [3, 4, 3, 2].forEach((l, k) => { for (let i = 0; i < l; i++) K.oval(g, 0.5 + (i - (l - 1) / 2) * 0.072, 0.43 + k * 0.062, 0.04, 0.04, B.cream); });
  g.save(); g.translate(0.77, 0.8); g.rotate(-0.12); g.fillStyle = B.brass; g.fillRect(-0.075, -0.085, 0.15, 0.17); g.strokeStyle = '#8a3a14'; g.lineWidth = 0.012; g.setLineDash([0.022, 0.028]); g.strokeRect(-0.058, -0.068, 0.116, 0.136); g.restore();
})); // grip to tip
function bramble() {
  const M = new K.Model('sir_bramble'), HY = 0.2; M.mats = { cape: () => K.mat('#ffffff', { finish: 'cloth', side: THREE.DoubleSide, map: capeTex() }) }; // head centre above its joint
  M.up = UP; folkRig(M, { hip: 0.46 + UP, neck: 1.07 + UP, shX: 0.43, shY: 0.965 + UP, upper: 0.2, fore: 0.19, hipX: 0.155, thigh: 0.2, ankle: 0.13, armOut: 0.5, lean: -0.05 });
  M.joint('visor', 'head', [0, HY + 0.07, 0.0]); M.joint('beard', 'head', [0, HY - 0.1, 0.2]); M.joint('beard2', 'beard', [0, -0.17, 0.02]); M.joint('stache', 'head', [0, HY - 0.075, 0.235]);
  M.joint('plume', 'head', [0, HY + 0.28, -0.02]); M.joint('plume2', 'plume', [0, 0.12, -0.2]); M.joint('cape', 'spine', [0, 0.5, -0.27]); M.joint('cape2', 'cape', [0, -0.3, -0.12]);
  M.each((s, k) => { M.joint('paul' + k, 'spine', [s * 0.4, 0.53, 0]); M.joint('brow' + k, 'head', [s * 0.095, HY + 0.09, 0.235]); }); M.joint('lance', 'handR', [0, 0, 0]);
  const S = skinner(M), P = S.put, at = surface(BODY);

  // ---- quilted jacket, straining: the round body itself
  P('cloth', K.shadeBelow(loft(BODY, { seg: 24, rings: 8, f: (u, v) => 1 + 0.012 * Math.abs(Math.cos(u * TAU * 6)) }), 0.42, 0.62, 0.72), B.plum, 'spine', { root: true });
  // hem of the jacket and belt
  P('cloth', K.shadeBelow(loft([[0.42, 0.22, 0.21, 0.01], [0.37, 0.33, 0.315, 0.012], [0.385, 0.365, 0.35, 0.015], [0.46, 0.36, 0.35, 0.03], [0.5, 0.36, 0.35, 0.04]], { seg: 24, rings: 5, capA: false, capB: false, f: (u, v) => 1 + 0.03 * Math.cos(u * TAU * 6) * (1 - v) }), 0.37, 0.48, 0.75), B.plum, 'hips', { root: true });
  const belt = []; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; belt.push(at(a, 0.505 - 0.02 * Math.cos(a), 0.012)); }
  P('satin', tube(belt, 0.016, 0.034, { closed: true, seg: 4, rings: 26 }), B.leather, 'spine', { root: true });
  const bk = at(0, 0.485, 0.03); P('metal', extrude([[-0.075, -0.055], [0.075, -0.055], [0.075, 0.055], [-0.075, 0.055]], 0.035, { bevel: 0.012, bevelSeg: 1, holes: [[[-0.042, -0.024], [-0.042, 0.024], [0.042, 0.024], [0.042, -0.024]]] }), B.brass, 'spine', { root: true, p: [0, bk.y, bk.z], r: [0.22, 0, 0] });
  // ---- breastplate, too short and too narrow now: a dome with a keel, a dent on his left side, brass rims
  const lo = (a) => 0.615 + 0.1 * Math.pow(Math.abs(a) / 1.12, 2.2), hi = (a) => 1.03 - 0.05 * Math.abs(a);
  const front = plate(at, -1.12, 1.12, lo, hi, { nu: 16, nv: 6, thick: 0.05, lift: (a, y, v) => 0.03 + 0.035 * Math.exp(-(((v - 0.25) / 0.35) ** 2)) + 0.018 * Math.exp(-((a / 0.12) ** 2)) - 0.045 * Math.exp(-(((a + 0.72) / 0.15) ** 2) - (((y - 0.72) / 0.045) ** 2)) });
  P('metal', K.shadeBelow(front.geo, 0.6, 0.72, 0.8), B.steel, 'spine', { root: true });
  P('metal', tube(front.edge, 0.016, 0.016, { closed: true, seg: 4, rings: 36 }), B.brass, 'spine', { root: true });
  const pp = at(0.7, 0.74, 0.066), patch = [[-0.058, -0.05], [0.058, -0.05], [0.058, 0.05], [-0.058, 0.05]]; P('metal', extrude(patch, 0.02, { bevel: 0.008, bevelSeg: 1 }), B.steelDk, 'spine', { root: true, p: pp, r: [0, 0.74, 0.16] });
  for (const [x, y] of patch) { const q = V3(x * 0.72, y * 0.68, 0.01).applyEuler(new THREE.Euler(0, 0.74, 0.16)).add(pp); P('metal', button(0.011, 5), B.steel, 'spine', { root: true, p: q, r: [0, 0.74, 0] }); }
  const back = plate((a, y, l) => at(a + Math.PI, y, l), -1.12, 1.12, (a) => 0.66 + 0.06 * a * a, (a) => 1.02, { nu: 8, nv: 3, lift: 0.03, thick: 0.045 });
  P('metal', back.geo, B.steel, 'spine', { root: true }); P('metal', tube(back.edge, 0.014, 0.014, { closed: true, seg: 3, rings: 16 }), B.steelDk, 'spine', { root: true });
  // straps stretched over the gap at each side
  M.each((s) => { for (const y of [0.76, 0.86]) { const q = []; for (let i = 0; i <= 4; i++) q.push(at(s * mix(0.98, 2.16, i / 4), y, 0.055)); P('satin', tube(q, 0.022, 0.011, { seg: 4, rings: 5, up: V3(s, 0, 0) }), B.leather, 'spine', { root: true });
    const c = at(s * 1.05, y, 0.07); P('metal', extrude([[-0.026, -0.031], [0.026, -0.031], [0.026, 0.031], [-0.026, 0.031]], 0.022, { bevel: 0.008, bevelSeg: 1 }), B.brass, 'spine', { root: true, p: c, r: [0, s * 1.05, 0] }); } });
  // gorget under the beard
  P('metal', loft([[1.0, 0.27, 0.26, 0.01], [1.05, 0.25, 0.25, 0.02], [1.11, 0.225, 0.225, 0.02], [1.13, 0.235, 0.235, 0.02], [1.125, 0.2, 0.2, 0.02]], { seg: 14, rings: 4, capA: false, capB: false }), B.steelDk, 'spine', { root: true });

  // ---- arms: quilted sleeve, steel forearm with a flared cuff, leather fist
  M.each((s, k) => {
    const x = s * M.D.shX, y = M.D.shY, A = M.D.upper + M.D.fore;
    P('cloth', loft([[-A, 0.06, 0.06], [-0.3, 0.075, 0.078], [-0.2, 0.09, 0.095], [-0.1, 0.105, 0.11], [0, 0.11, 0.115], [0.07, 0.07, 0.08]], { seg: 12, rings: 8, capA: false }).translate(x, y, 0), B.plum, split('arm', 'fore', y - M.D.upper, 0.06));
    P('metal', loft([[-0.2, 0.09, 0.09], [-0.205, 0.118, 0.12], [-0.13, 0.093, 0.096], [-0.06, 0.094, 0.099], [-0.03, 0.105, 0.11], [-0.02, 0.085, 0.09]], { seg: 14, rings: 7, capB: false }), B.steel, 'fore' + k);
    P('metal', K.ring(-0.2, 0.119, 0.121, 0.011, 0.011, { seg: 3, rings: 14, n: 7 }), B.brass, 'fore' + k);
    const fist = K.sculpt([{ t: 'ball', p: [0, -0.01, 0.0], r: [0.078, 0.08, 0.088], k: 0.03 }, { t: 'limb', a: [s * 0.02, 0.035, 0.07], b: [-s * 0.055, 0.03, 0.082], r: 0.026, k: 0.012 }, { t: 'limb', a: [s * 0.055, -0.005, 0.07], b: [-s * 0.02, -0.01, 0.098], r: 0.027, k: 0.014 }, { t: 'limb', a: [s * 0.05, -0.05, 0.062], b: [-s * 0.02, -0.053, 0.085], r: 0.025, k: 0.014 }], { res: 6 });
    P('satin', fist, B.leather, 'hand' + k);
    // shoulder plate: a big cup and a smaller plate under it, both open at the inside
    const cup = (r, h, y0, c) => P('metal', lathe([[r * 0.86, y0 - 0.02], [r, y0 - 0.025], [r * 1.02, y0], [r * 0.93, y0 + h * 0.4], [r * 0.66, y0 + h * 0.8], [0, y0 + h]], { seg: 14, smoothing: 1 }), c, 'paul' + k, { r: [0, 0, -s * 0.6], p: [s * 0.03, 0, 0], s: [1, 1, 1.06] });
    cup(0.165, 0.1, -0.1, B.steelDk); cup(0.185, 0.15, -0.035, B.steel); P('metal', K.ring(-0.05, 0.187, 0.197, 0.013, 0.013, { seg: 3, rings: 16, n: 8 }), B.brass, 'paul' + k, { r: [0, 0, -s * 0.6], p: [s * 0.03, 0, 0] });
    // ---- thin legs in hose, knee plates, big round steel shoes
    const lx = s * M.D.hipX;
    P('cloth', loft([[0.1, 0.05, 0.052], [0.21, 0.057, 0.066, -0.008], [0.3, 0.054, 0.056], [0.39, 0.062, 0.064], [0.5, 0.09, 0.09]], { seg: 9, rings: 6, capA: false, capB: false }).translate(lx, 0, 0), B.plumDk, split('leg', 'shin', M.D.hip - M.D.thigh, 0.035));
    P('metal', ball(0.066, 0.06, 0.045, 10), B.steel, 'shin' + k, { p: [0, 0, 0.04] }); P('metal', button(0.022, 6), B.brass, 'shin' + k, { p: [0, 0, 0.083] });
    const a = M.D.ankle; P('metal', loft([[-a, 0.11, 0.17, 0.055, 2.3], [-a * 0.93, 0.13, 0.19, 0.055, 2.3], [-a * 0.7, 0.132, 0.192, 0.055, 2.2], [-a * 0.3, 0.115, 0.155, 0.04], [0.0, 0.078, 0.09, 0.005], [0.045, 0.074, 0.078, 0], [0.06, 0.09, 0.094, 0], [0.05, 0.05, 0.05, 0]], { seg: 14, rings: 8, capA: false, capB: false }), B.steel, 'foot' + k);
    P('metal', loft([[-a, 0.12, 0.18, 0.055, 2.3], [-a * 0.97, 0.139, 0.2, 0.055, 2.3], [-a * 0.8, 0.139, 0.2, 0.055, 2.3], [-a * 0.77, 0.12, 0.18, 0.055, 2.3]], { seg: 14, rings: 3, capB: false }), B.steelDk, 'foot' + k);
    for (const [z, y, w] of [[0.15, -0.045, 0.1], [0.095, -0.012, 0.09]]) P('metal', tube([V3(-w * 1.12, y - 0.05, z - 0.03), V3(-w * 0.7, y + 0.0, z), V3(0, y + 0.018, z + 0.012), V3(w * 0.7, y + 0.0, z), V3(w * 1.12, y - 0.05, z - 0.03)], 0.011, 0.011, { seg: 3, rings: 6 }), B.steelDk, 'foot' + k);
  });

  // ---- head
  const head = K.headGeo({ r: [0.245, 0.235, 0.23], ws: 20, hs: 13, cheek: 0.07, soft: 0.6 });
  P('skin', head.clone(), B.skin, 'head', { p: [0, HY, 0] }); P('skin', ball(0.075, 0.066, 0.07, 10), B.nose, 'head', { p: [0, HY - 0.035, 0.265] });
  addFace(M, head, { size: 0.27, asp: 1.6, ex: 0.68, ey: 0.12, w: 0.33, h: 0.5, lid: 0.28, extra: (g) => { for (const s of [-1, 1]) K.oval(g, s * 1.2, -0.52, 0.3, 0.2, '#ff9077'); } }, 'head', [0, HY, 0]);
  // hair at the back, under the helmet
  P('skin', loft([[-0.2, 0.15, 0.08, -0.13], [-0.17, 0.22, 0.13, -0.12], [-0.08, 0.262, 0.17, -0.1], [0.04, 0.268, 0.18, -0.08]], { seg: 16, rings: 5, capB: false, f: (u) => 1 + 0.025 * Math.cos(u * TAU * 9) }), B.beard, 'head', { p: [0, HY, 0] });
  // helmet: a round skull with cheek plates and a tail over the neck; open in front
  const face = (a) => 1 - sstep(0.86, 1.12, Math.abs(a)), tail = (a) => sstep(1.7, 2.8, Math.abs(a));
  const hl = (a) => mix(-0.1, 0.115, face(a)) - 0.05 * tail(a), hr = (y) => 0.292 * Math.sqrt(Math.max(0, 1 - Math.pow(clamp((y - 0.02) / 0.29, 0, 1), 2.3)));
  const hp = (a, v) => { const y0 = hl(a), y = mix(y0, 0.31, 1 - Math.pow(1 - v, 1.5)), r = hr(y) + 0.05 * tail(a) * sstep(0.02, -0.15, y); return V3(Math.sin(a) * r, HY + y, Math.cos(a) * r * 1.02 - 0.012); };
  P('metal', K.skinGrid(26, 7, (u, v) => hp((u - 0.5) * TAU, v)), B.steel, 'head');
  const rim = []; for (let i = 0; i < 36; i++) rim.push(hp((i / 36 - 0.5) * TAU, 0)); P('metal', tube(rim, 0.015, 0.015, { closed: true, seg: 3, rings: 34 }), B.brass, 'head');
  // brass spine the plume grows from
  P('metal', tube([V3(0, HY + 0.245, 0.17), V3(0, HY + 0.312, 0.06), V3(0, HY + 0.318, -0.07), V3(0, HY + 0.24, -0.2), V3(0, HY + 0.12, -0.285)], (v) => 0.03 + 0.012 * Math.sin(v * Math.PI), 0.02, { seg: 5, rings: 7 }), B.brass, 'head');
  // plume: a thick mane that springs forward, rises and falls down his back
  const pl = [V3(0, HY + 0.27, 0.1), V3(0, HY + 0.4, 0.08), V3(0, HY + 0.5, -0.06), V3(0, HY + 0.46, -0.24), V3(0, HY + 0.29, -0.37), V3(0, HY + 0.1, -0.4)], saw = (v) => { const x = v * 6; return 0.82 + 0.25 * (1 - (x % 1)); };
  P('cloth', K.gradY(tube(pl, (v) => 0.075 * Math.pow(Math.sin(Math.PI * clamp(v * 0.93 + 0.07, 0, 1)), 0.5) + 0.004, (v) => (0.115 * Math.pow(Math.sin(Math.PI * clamp(v * 0.9 + 0.1, 0, 1)), 0.55) + 0.004) * saw(v), { seg: 8, rings: 24, up: V3(1, 0, 0) }), HY + 0.05, HY + 0.5, '#d63d12', '#ff7a2e'), null, (x, y, z) => { const t = sstep(-0.1, -0.35, z); return [['plume', 1 - t], ['plume2', t]]; }, { p: [0, M.D.neck, 0] });
  // visor, modelled shut; it rests pushed up on his forehead. Hangs on two brass bolts
  const vr = (a, y) => 0.315 + 0.075 * Math.exp(-((a / 0.4) ** 2)) * (1 - 0.5 * Math.abs(y + 0.02) / 0.12), va = (a, y, l) => V3(Math.sin(a) * (0.312 + l), y, Math.cos(a) * (vr(a, y) + l) - 0.005);
  const vz = plate(va, -1.42, 1.42, (a) => -0.05 - 0.095 * Math.cos(a * 0.95), (a) => 0.035 + 0.055 * Math.cos(a), { nu: 14, nv: 4, lift: 0.004, thick: 0.014 });
  P('metal', K.flip(sheet(12, 2, (u, v) => { const a = mix(-1.4, 1.4, u); return va(a, mix(-0.045 - 0.095 * Math.cos(a * 0.95), 0.03 + 0.055 * Math.cos(a), v), -0.004); })), B.steelDk, 'visor'); P('metal', vz.geo, B.steel, 'visor'); P('metal', tube(vz.edge, 0.012, 0.012, { closed: true, seg: 4, rings: 32 }), B.steelDk, 'visor');
  M.each((s) => { const q = []; for (let i = 0; i <= 4; i++) q.push(va(s * mix(0.2, 0.86, i / 4), 0.012, 0.007)); P('skin', tube(q, 0.011, 0.007, { seg: 4, rings: 5, up: V3(s, 0, 1) }), '#2a2440', 'visor');
    for (const [a, y] of [[0.2, -0.055], [0.36, -0.045], [0.29, -0.09]]) { const c = va(s * a, y, 0.004); P('skin', button(0.012, 6), '#2a2440', 'visor', { p: c, r: [0, s * a * 1.7, 0] }); }
    P('metal', button(0.036, 12), B.brass, 'visor', { p: [s * 0.312, 0, 0], r: [0, s * Math.PI / 2, 0] }); });
  // ---- beard: a shovel of soft locks over the breastplate; huge moustache; bushy brows
  const by = M.D.neck + HY - 0.1, bw = (x, y) => { const t = sstep(-0.1, -0.28, y - by); return [['beard', 1 - t], ['beard2', t]]; }, fat = (v) => (v < 0.45 ? mix(0.75, 1, sstep(0, 0.45, v)) : Math.cos((v - 0.45) / 0.55 * Math.PI / 2)) + 0.015;
  const lock = (x, y0, y1, r, z0, z1, bend, c) => P('skin', K.shadeBelow(tube([V3(x * 0.6, y0, z0), V3(x * 0.92, mix(y0, y1, 0.35), mix(z0, z1, 0.55)), V3(x, mix(y0, y1, 0.7), z1), V3(x * 1.1 + bend, y1, z1 + 0.065)], (v) => r * fat(v), (v) => r * 0.62 * fat(v), { seg: 7, rings: 9, up: V3(x * 1.6, 0.35, 1) }), y1, y0 - 0.02, 0.88), c, bw, { p: [0, by, 0.2] });
  lock(0, 0.03, -0.47, 0.155, 0.02, 0.3, 0.035, B.beard); for (const s of [-1, 1]) { lock(s * 0.14, 0.03, -0.39, 0.125, 0.0, 0.245, s * 0.05, '#d9e1ef'); lock(s * 0.245, 0.06, -0.26, 0.105, -0.07, 0.12, s * 0.07, B.beard); }
  for (const s of [-1, 1]) {
    const th = (v) => (v < 0.35 ? mix(0.7, 1, sstep(0, 0.35, v)) : Math.pow(1 - (v - 0.35) / 0.65, 0.75) * 0.95 + 0.05);
    P('skin', tube([V3(-s * 0.02, 0.0, 0.055), V3(s * 0.09, -0.005, 0.07), V3(s * 0.2, -0.05, 0.03), V3(s * 0.3, -0.06, -0.035), V3(s * 0.375, 0.005, -0.07), V3(s * 0.365, 0.075, -0.06)], (v) => 0.078 * th(v), (v) => 0.06 * th(v), { seg: 8, rings: 12, up: V3(0, 0.25, 1) }), B.hair, 'stache');
    P('skin', tube([V3(-s * 0.05, 0.006, 0.02), V3(0, 0.018, 0.032), V3(s * 0.075, -0.004, 0.005), V3(s * 0.12, -0.035, -0.03)], (v) => 0.032 * Math.pow(Math.max(0.03, 1 - v), 0.45), (v) => 0.032 * Math.pow(Math.max(0.03, 1 - v), 0.4), { seg: 6, rings: 7 }), B.hair, 'brow' + (s < 0 ? 'L' : 'R'));
  }

  // ---- cape: hangs from two brass studs, soft folds, a sewn-on patch
  const cp = (u, v) => { const a = (u - 0.5) * 2, w = mix(0.36, 0.5, sstep(0, 1, v)), y = 1.045 - v * 0.75 - 0.02 * Math.cos(a * 9) * v - 0.05 * a * a * (1 - v), f = 0.032 * Math.cos(a * 9.4) * sstep(0.05, 0.7, v); const b = at(Math.PI, clamp(y, 0.62, 1.04), 0.075).z; return V3(a * w, y, mix(b, -0.42, sstep(0.3, 1, v)) + a * a * mix(0.2, 0.16, v) + f); };
  const cw = (x, y) => { y -= UP; const t = sstep(0.95, 0.5, y); return [['spine', 1 - sstep(1.02, 0.9, y)], ['cape', sstep(1.02, 0.9, y) * (1 - t)], ['cape2', sstep(1.02, 0.9, y) * t]]; };
  const cs = sheet(22, 7, cp, V3(0, 0, 0.6)), cu = cs.attributes.uv; for (let i = 0; i < cu.count; i++) cu.setY(i, 1 - cu.getY(i));
  P('cape', cs, '#ffffff', cw, { root: true });
  const hem = []; for (let i = 0; i <= 26; i++) hem.push(cp(i / 26, 1)); P('cloth', tube(hem, 0.013, 0.018, { seg: 4, rings: 24 }), B.brass, cw, { root: true });
  P('cloth', tube([-0.36, -0.2, 0, 0.2, 0.36].map((x) => V3(x, 1.045 - Math.abs(x) * 0.08, -0.27 + x * x * 1.3)), 0.03, 0.035, { seg: 6, rings: 10 }), B.emberDk, 'spine', { root: true });
  M.each((s) => P('metal', button(0.045, 10), B.brass, 'spine', { root: true, p: [s * 0.33, 1.05, -0.02], r: [-0.9, s * 0.5, 0] }));

  // ---- the lance that became a cane: striped cone, dished guard under the hand, worn brass tip
  const cr = (y) => mix(0.03, 0.068, Math.pow((y + LANCE) / (LANCE - 0.13), 0.9)), hx = [];
  P('satin', lathe([[cr(-LANCE + 0.05), -LANCE + 0.05], [cr(-0.45), -0.45], [cr(-0.13), -0.13]], { seg: 10, smoothing: 1 }), B.cream, 'lance');
  for (let i = 0; i <= 20; i++) { const v = i / 20, y = mix(-LANCE + 0.075, -0.16, v), a = v * TAU * 2.4, q = cr(y) * 0.97; hx.push(V3(Math.sin(a) * q, y, Math.cos(a) * q)); }
  P('satin', tube(hx, 0.009, (v) => mix(0.022, 0.036, v), { seg: 4, rings: 30, up: V3(0.001, 1, 0) }), B.ember, 'lance');
  P('metal', lathe([[0, -LANCE], [0.03, -LANCE + 0.004], [0.036, -LANCE + 0.02], [0.03, -LANCE + 0.06], [0.026, -LANCE + 0.065]], { seg: 10, smoothing: 1 }), B.brass, 'lance');
  P('metal', lathe([[0.055, -0.175], [0.08, -0.16], [0.145, -0.105], [0.152, -0.09], [0.13, -0.088], [0.05, -0.125]], { seg: 14, smoothing: 1 }), B.steel, 'lance'); P('metal', K.ring(-0.094, 0.149, 0.149, 0.01, 0.01, { seg: 3, rings: 16, n: 8 }), B.brass, 'lance');
  P('satin', lathe([[0.03, -0.13], [0.03, 0.08], [0.045, 0.09]], { seg: 10, smoothing: 1 }), B.leather, 'lance'); P('metal', lathe([[0.028, 0.08], [0.05, 0.095], [0.056, 0.125], [0.036, 0.155], [0, 0.163]], { seg: 12, smoothing: 1 }), B.brass, 'lance');
  S.done(); M.sole = []; for (const z of [-0.13, 0.05, 0.24]) for (const x of [-0.1, 0.1]) M.sole.push(V3(x, -M.D.ankle, z));
  M.pose = poseBramble; return M.bake();
}
// How he holds the lance: hand at g, pitch p (0 tip down, 90 degrees forward, 180 tip up), yaw, roll; whole-body space
const L0 = { g: [0.66, LANCE, 0.22], p: 0, y: 0, r: 0 }, mixL = (a, b, k) => ({ g: a.g.map((v, i) => mix(v, b.g[i], k)), p: mix(a.p || 0, b.p || 0, k), y: mix(a.y || 0, b.y || 0, k), r: mix(a.r || 0, b.r || 0, k) });
function hold(M, l, pole = V3(1, -0.4, -0.7)) { qB.setFromEuler(eu.set(-(l.p || 0), l.y || 0, l.r || 0, 'YXZ')); reach(M, 'R', V3(...l.g), pole, qB.clone()); }
// planted cane: tip at (x, z) lifted by up, the hand leaning over it by (lx, lz)
function cane(M, x, z, lx = 0, lz = 0, up = 0) { const h = Math.sqrt(LANCE * LANCE - lx * lx - lz * lz); qB.setFromUnitVectors(V3(0, -1, 0), V3(-lx, -h, -lz).normalize()); reach(M, 'R', V3(x + lx, h + up, z + lz), V3(1, -0.4, -0.7), qB.clone()); }
function poseBramble(M, t, anim) {
  const base = ['walk', 'run', 'talk', 'bounced'].includes(anim) ? anim : 'idle', w8 = anim === 'run' ? 0.95 : 0.8, J = folkPose(M, t, base, { speed: w8 }), s = Math.sin, br = s(t * 2.2), R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  let vis = -0.9, face = blink(t) ? 'shut' : 'open', bw = 0, bu = 0, pl = br * 0.03, pl2 = br * 0.03, bd = -br * 0.015, cp = 0.04 * s(t * 1.7), cp2 = 0.05 * s(t * 1.7 - 0.8), st = 0, sty = 0, dnk = 0;
  const armL = (x, out, elbow, y = 0) => { R('armL', x, y, -out); R('foreL', elbow); R('handL'); };
  const fistOnHip = (k = 1) => { const a = onto(M, 'spine', -0.5, 0.63 + UP, 0.1); if (k < 1) { const b = onto(M, 'spine', -0.66, 0.66 + UP, 0.05); a.lerp(b, 1 - k); } reach(M, 'L', a, V3(-1, 0.05, -0.45)); };
  if (anim === 'idle') { // stands proud, twirls his moustache; then his back gives, he snaps upright and the visor drops
    const u = t % 9, look = bump(0.6, 1.1, 1.9, 2.4, u) * 0.35, tw = bump(2.5, 3.0, 4.4, 4.9, u), sag = Math.pow(clamp((u - 5.4) / 1.3, 0, 1), 1.5) * (1 - sstep(6.9, 7.02, u)), up = u > 7 ? K.jelly(u - 7, 2.2, 4) : 0, shut = u > 7.04 ? (u < 7.9 ? Math.min(1, ((u - 7.04) / 0.13) ** 2) + (u > 7.17 ? Math.abs(K.jelly(u - 7.17, 4, 9)) * -0.18 : 0) : 1 - sstep(7.95, 8.15, u)) : 0, toss = bump(7.75, 7.95, 8.05, 8.4, u), tremble = sag * s(t * 38) * 0.012;
    R('spine', -0.05 + br * 0.015 + sag * 0.34 - up * 0.13 - toss * 0.08, look * 0.25, tremble); R('head', 0.04 + br * 0.02 + sag * 0.16 - up * 0.05 - toss * 0.3 - tw * 0.08, look - tw * 0.12, -tw * 0.06); J.spine.scale.setScalar(1 + br * 0.006 + tw * 0.012);
    legs(J, 'L', -sag * 0.35, sag * 0.8, undefined, 0.04); legs(J, 'R', -sag * 0.35 + tremble * 2, sag * 0.8, undefined, 0.04); plant(M);
    cane(M, 0.66, 0.24 + sag * 0.02, -sag * 0.05, 0);
    if (tw > 0.01) { const a = onto(M, 'spine', -0.5, 0.63 + UP, 0.1), b = onto(M, 'stache', -0.43, 1.255 + UP, 0.2); b.x += s(t * 11) * 0.02 * tw; b.y += Math.cos(t * 11) * 0.02 * tw; reach(M, 'L', a.lerp(b, tw).add(V3(-0.12 * s(tw * Math.PI), 0, 0.05 * s(tw * Math.PI))), V3(-1, -0.2 * tw, -0.45)); st = tw * (0.06 + s(t * 11) * 0.05); } else fistOnHip();
    vis = mix(-0.9, 0, clamp(shut, 0, 1)) - toss * 0.1; face = u > 7 && u < 7.9 ? 'wide' : sag > 0.3 ? 'shut' : tw > 0.5 ? 'happy' : look > 0.2 ? 'right' : face; bu = u > 7 && u < 7.4 ? 0.02 : 0; bw = -sag * 0.3; pl += sag * 0.25 - up * 0.4; pl2 += -sag * 0.3 + up * 0.5; bd += -sag * 0.4 + up * 0.35; cp += sag * -0.2 + up * 0.25;
  } else if (anim === 'talk') {
    const b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)), g = 0.5 + 0.5 * s(t * 1.25); J.spine.rotation.x += Math.abs(b) * 0.02 - 0.02; plant(M); cane(M, 0.66, 0.24, 0, 0, 0);
    armL(-0.95 + b * 0.22 - g * 0.3, 0.5 + g * 0.25, -0.95 + s(t * 5) * 0.2); st = b * 0.07; sty = Math.abs(b) * 0.014; bd += -Math.abs(b) * 0.12; bu = g * 0.018; bw = -g * 0.12; face = blink(t) ? 'shut' : g > 0.8 ? 'happy' : 'open'; pl += b * 0.05;
  } else if (anim === 'join') { // knight's salute: heels together, lance upright before his face, fist on the breastplate (clang), then thump and a nod
    const u = t % 3.4, rise = sstep(0.2, 0.75, u) * (1 - sstep(2.05, 2.45, u)), dip = bump(0, 0.18, 0.2, 0.4, u) + bump(1.95, 2.1, 2.15, 2.35, u), clang = u > 0.95 ? K.jelly(u - 0.95, 5, 5) : 0, th = u > 2.45 ? K.jelly(u - 2.45, 3.4, 5) : 0, fist = bump(0.55, 0.92, 1.9, 2.3, u), pull = bump(0.4, 0.75, 0.8, 0.95, u), nod = bump(2.6, 2.8, 2.95, 3.2, u), shut = u > 0.98 ? Math.min(1, ((u - 0.98) / 0.14) ** 2) * (1 - sstep(1.55, 1.75, u)) : 0;
    R('spine', -0.05 - rise * 0.09 + dip * 0.12 + Math.max(0, th) * 0.1 + clang * 0.05 + nod * 0.06, 0, 0); J.spine.scale.set(1 + rise * 0.03 + clang * 0.03, 1 + rise * 0.02 - Math.max(0, th) * 0.05, 1 + rise * 0.03 + clang * 0.03); R('head', -rise * 0.05 + dip * 0.12 + nod * 0.34 - bump(1.5, 1.65, 1.7, 1.9, u) * 0.22, 0, 0);
    const q = dip * 0.5 + Math.max(0, th) * 0.35; for (const k of ['L', 'R']) legs(J, k, -q * 0.7, q * 1.5, undefined, mix(0.05, -0.05, rise)); plant(M);
    hold(M, mixL(L0, { g: [0.34, 0.9 + UP, 0.56], p: Math.PI * 0.985, y: -0.1, r: 0.05 }, rise)); if (rise < 0.001) cane(M, 0.66, 0.22);
    const a = onto(M, 'spine', -0.5, 0.63 + UP, 0.1), c = onto(M, 'spine', -0.25, 0.9 + UP, 0.5 + pull * 0.12); reach(M, 'L', a.lerp(c, fist).add(V3(-0.16 * s(fist * Math.PI), 0, 0.02)), V3(-1, -0.1, -0.2));
    vis = mix(-0.9, 0, shut) - (u > 1.75 ? K.jelly(u - 1.75, 3, 6) * 0.15 : 0); face = u > 0.98 && u < 1.6 ? 'wide' : u > 1.7 ? 'happy' : face; pl += clang * 0.15 - th * 0.2; pl2 += clang * 0.3 - th * 0.3; bd += clang * 0.15 + rise * 0.08 - nod * 0.2; cp += clang * 0.08 + th * 0.12; cp2 += th * 0.2; st = clang * 0.05;
  } else if (anim === 'walk') { // a stiff proud waddle; the cane lands with the left foot
    const w = t * 8 * w8, a = s(w), c = Math.cos(w); J.hips.rotation.z = c * 0.085; J.spine.rotation.set(-0.09 + s(w * 2) * 0.02, a * 0.13, -c * 0.05); J.head.rotation.set(0.06, -a * 0.1, -c * 0.03); plant(M);
    const ph = ((w / TAU + 0.25) % 1 + 1) % 1, back = ph < 0.6 ? ph / 0.6 : 1 - (ph - 0.6) / 0.4, lift = ph < 0.6 ? 0 : s((ph - 0.6) / 0.4 * Math.PI) * 0.09, z = mix(0.42, 0.02, ph < 0.6 ? back : sstep(0, 1, back)), hz = mix(0.3, 0.14, back); cane(M, 0.68, z, -0.02, hz - z, lift);
    armL(a * 0.75, 0.55, -0.55 - Math.max(0, -a) * 0.3); pl += s(w * 2 - 0.8) * 0.07; pl2 += s(w * 2 - 1.5) * 0.12; bd += s(w * 2 - 0.9) * 0.08; st = c * 0.05; cp += 0.1 + s(w * 2 - 0.6) * 0.05; cp2 += 0.1 + s(w * 2 - 1.4) * 0.09; vis = -0.9 + Math.max(0, s(w * 2 - 0.5)) * 0.06;
  } else if (anim === 'run') { // full charge: lance couched, cape streaming, visor clattering
    const w = t * 12 * w8, a = s(w), c = Math.cos(w); J.spine.rotation.set(0.16, a * 0.12, 0); J.head.rotation.set(-0.1, -a * 0.08, c * 0.04); J.hips.rotation.z = c * 0.06; plant(M, true);
    const g = onto(M, 'spine', 0.58, 0.72 + UP, 0.26); hold(M, { g: [g.x, g.y + s(w * 2) * 0.015, g.z], p: 1.42 + s(w * 2 - 0.5) * 0.07, y: -0.1 }, V3(0.9, 0.3, -1)); armL(-0.1 - a * 0.95, 0.55, -1.15);
    face = 'angry'; bw = 0.3; vis = -0.72 + s(w * 2 - 0.6) * 0.1; pl += -0.12 + s(w * 2 - 0.7) * 0.1; pl2 += 0.3 + s(w * 2 - 1.5) * 0.18; bd += 0.3 + s(w * 2 - 0.8) * 0.12; st = c * 0.08; cp += 0.55 + s(w * 2 - 0.6) * 0.07; cp2 += 0.35 + s(w * 2 - 1.5) * 0.16;
  } else if (anim === 'attack') { // creaks back, trembles, then the whole barrel lunges behind the lance
    const u = t % 1.7, wd = bump(0, 0.42, 0.52, 0.6, u), go = sstep(0.52, 0.63, u) * (1 - sstep(1.0, 1.45, u)), hit = u > 0.63 ? K.jelly(u - 0.63, 5, 6) : 0, lv = sstep(0.05, 0.4, u) * (1 - sstep(1.1, 1.5, u)), tr = wd * s(u * 60) * 0.012;
    J.hips.position.z += -wd * 0.1 + go * 0.38; R('hips', 0, -wd * 0.3 + go * 0.25, 0); R('spine', -0.05 - wd * 0.2 + go * 0.26 + hit * 0.05, -wd * 0.2 + go * 0.12, tr); R('head', 0.03 + wd * 0.1 - go * 0.22, wd * 0.45 - go * 0.3, tr);
    legs(J, 'L', -wd * 0.45 - go * 0.85, wd * 0.5 + go * 0.75, undefined, 0.06); legs(J, 'R', wd * 0.15 + go * 0.75, wd * 0.35 + go * 0.15, go ? -0.75 * go + 0.1 : undefined, 0.06); plant(M);
    const sh = onto(M, 'armR', M.D.shX, M.D.shY, 0), lev = { g: [mix(sh.x + 0.1, sh.x - 0.06, go), sh.y - 0.24 + go * 0.12 + tr, sh.z + mix(0.06, -0.12, wd) + go * 0.33], p: Math.PI / 2 - wd * 0.06, y: -0.12 * go }; if (lv > 0.001) hold(M, mixL(L0, lev, lv), V3(0.8, 0.2, -1)); else cane(M, 0.66, 0.22);
    armL(-wd * 0.9 + go * 0.95, 0.5 + go * 0.45, -0.75 * wd - 0.3); face = u < 0.08 ? 'open' : u < 1.15 ? 'angry' : 'happy'; bw = 0.32 * sstep(0.05, 0.2, u) * (1 - sstep(1.1, 1.3, u)); vis = -0.9 + bump(0.6, 0.72, 1.2, 1.45, u) * 0.45 + hit * 0.12; pl += wd * 0.12 - go * 0.2 + hit * 0.2; pl2 += -wd * 0.15 + go * 0.35 + hit * 0.4; bd += -wd * 0.15 + go * 0.35 + hit * 0.25; cp += go * 0.65 + hit * 0.1 - wd * 0.05; cp2 += go * 0.35 + hit * 0.25; st = tr * 3 + hit * 0.06;
  } else if (anim === 'hurt') { // clang: rocked back on his heels, visor slams shut, wobbles round, pops it open again
    const u = t % 1.8, k = sstep(0, 0.07, u) * (1 - sstep(0.25, 0.75, u)), q = K.jelly(Math.max(0, u - 0.05), 2.6, 3.4) * sstep(0, 0.05, u), dz = sstep(0.2, 0.5, u) * (1 - sstep(1.15, 1.45, u)), sw = s(u * 9) * dz, op = sstep(1.35, 1.5, u);
    J.hips.position.z -= k * 0.16; R('hips', -k * 0.16, 0, sw * 0.06); R('spine', -0.05 - k * 0.32 + dz * 0.08, 0, sw * 0.1); R('head', k * 0.35 + dz * 0.08 - bump(1.25, 1.42, 1.48, 1.7, u) * 0.3, sw * 0.25, -sw * 0.14); J.spine.scale.set(1 + q * 0.05, 1 - q * 0.05, 1 - q * 0.07);
    legs(J, 'L', -k * 0.75 - Math.max(0, sw) * 0.2, k * 0.35 + Math.max(0, sw) * 0.45, -k * 0.1, 0.1 * k + 0.05); legs(J, 'R', k * 0.3 - Math.max(0, -sw) * 0.2, k * 0.35 + Math.max(0, -sw) * 0.45, undefined, 0.1 * k + 0.05); plant(M);
    hold(M, mixL(L0, { g: [0.74, 0.98 + UP, 0.02], p: 0.5, y: 0.5, r: 0.45 }, k)); if (k < 0.001) cane(M, 0.66, 0.22, sw * 0.06, 0); armL(-k * 0.9 - dz * 0.4, 0.5 + k * 1.0 + dz * 0.35 + sw * 0.3, -0.5);
    vis = mix(-0.9, 0, sstep(0.02, 0.1, u) * (1 - op)) - (op ? K.jelly(u - 1.5, 3, 7) * 0.12 * op : 0); face = u < 1.4 ? 'dizzy' : 'shut'; bw = -0.3 * (1 - op); pl += q * 0.5 + sw * 0.1; pl2 += q * 0.6; J.plume.rotation.z = -sw * 0.15; bd += k * 0.55 - q * 0.1; st = sw * 0.12 + q * 0.1; cp += k * 0.3 - q * 0.1; cp2 += k * 0.4;
  } else if (anim === 'tired') { // bent over the cane, hand on his knee, puffing; the plume has gone limp
    const u = t % 2.4, puff = 0.5 - 0.5 * Math.cos(u / 2.4 * 2 * TAU), sh = s(t * 31) * 0.006; R('spine', 0.3 + puff * 0.07, 0.05, sh); J.spine.scale.set(1 + puff * 0.035, 1 + puff * 0.025, 1 + puff * 0.035); R('head', 0.1 - puff * 0.12, 0.05, 0.05); legs(J, 'L', -0.7, 1.15, undefined, 0.16); legs(J, 'R', -0.55, 1.0, undefined, 0.12); plant(M);
    cane(M, 0.62, 0.46, 0.0, -0.05); reach(M, 'L', onto(M, 'shinL', -0.24, 0.42, 0.13), V3(-1, 0.3, -0.2)); face = 'tired'; bw = -0.38; bu = -0.005; vis = -0.66 - puff * 0.06; pl += 0.2 - puff * 0.05; pl2 += -0.42 + puff * 0.1; bd += puff * 0.12; st = 0; sty = puff * 0.012; J.stache.scale.set(1 + puff * 0.05, 1, 1 + puff * 0.1); cp += -0.22; cp2 += -0.05;
  } else if (anim === 'bounced') { // the barrel booms, visor claps shut, plume springs, armour flares out
    const u = t % 1.6, q = K.jelly(u, 3.2, 3.6), k = clamp(q, -0.6, 1), dn = Math.max(0, k); J.spine.scale.set(1 + k * 0.12, 1 - k * 0.24, 1 + k * 0.14); J.head.position.y -= dn * 0.07; dnk = dn * 0.35; plant(M);
    cane(M, 0.72, 0.24, dn * 0.02, 0); const sh = onto(M, 'armR', M.D.shX, M.D.shY, 0); if (sh.y < 0.9) hold(M, { g: [0.78, 0.7, 0.2], p: 0.25 * dn, r: 0.2 * dn }); armL(-0.1, mix(0.55, 1.55, dn), -0.35); M.each((e, n) => { J['paul' + n].position.y += dn * 0.05 + Math.max(0, -k) * 0.03; J['paul' + n].rotation.z = e * dn * 0.35; });
    vis = u < 1.1 ? mix(-0.9, 0, sstep(0, 0.07, u)) - Math.abs(K.jelly(Math.max(0, u - 0.07), 4, 6)) * 0.25 * sstep(0.07, 0.1, u) : mix(0, -0.9, sstep(1.1, 1.28, u)) - K.jelly(u - 1.28, 3, 7) * 0.12 * sstep(1.1, 1.28, u); face = u < 1.15 ? 'shut' : 'open'; bu = u > 1.15 ? 0.015 : 0; J.plume.scale.set(1 + k * 0.25, 1 - k * 0.45, 1 + k * 0.15); pl2 += q * 0.5; bd += k * 0.6; st = q * 0.12; J.stache.scale.set(1 + k * 0.12, 1 - k * 0.15, 1); cp += dn * 0.45; cp2 += q * 0.4;
  }
  bd = Math.max(-0.05, bd) + Math.max(0, J.head.rotation.x) * 1.05 + dnk; J.visor.rotation.x = vis; J.plume.rotation.x += pl; J.plume2.rotation.x += pl2; J.beard.rotation.x -= bd * 0.6; J.beard2.rotation.x -= bd * 0.6; J.stache.rotation.z += st; J.stache.position.y += sty; J.cape.rotation.x += cp; J.cape2.rotation.x += cp2;
  for (const [k, q] of [['L', -1], ['R', 1]]) { J['brow' + k].rotation.z = q * bw; J['brow' + k].position.y += bu; J['paul' + k].rotation.x += J['arm' + k].rotation.x * 0.18; } mood(M, face); return J;
}

// ===================================================================  the other party members
// ring of pointed tufts or feathers: from the ellipse r1 at y1 down to r0 at y0, with n teeth that hang `amp` lower
function fringe(y0, r0, y1, r1, n, amp, { cz0 = 0, cz1 = 0, per = 4, bulge = 0.02, jag = 0 } = {}) {
  return K.skinGrid(n * per, 3, (u, v) => { const a = u * TAU, x = (u * n) % 1, tooth = Math.pow(1 - Math.abs(x * 2 - 1), 1.1), k = 1 - v, y = mix(y0, y1, v) - tooth * k * amp * (1 + jag * Math.sin(Math.floor(u * n) * 2.4)), b = bulge * Math.sin(v * Math.PI) + tooth * k * 0.012; return V3(Math.sin(a) * (mix(r0[0], r1[0], v) + b), y, mix(cz0, cz1, v) + Math.cos(a) * (mix(r0[1], r1[1], v) + b)); });
}
const armSkin = (M) => split('arm', 'fore', M.D.shY - M.D.upper, 0.07), legSkin = (M) => split('leg', 'shin', M.D.hip - M.D.thigh, 0.05);
const headSkin = (y0, y1) => (x, y) => { const t = sstep(y0, y1, y); return [['spine', 1 - t], ['head', t]]; };

// ---------------- Tumble: a snow-beast the size of a wardrobe, all shoulders and heart, with a rugby ball
const T = { fur: '#f3f8ff', furDk: '#bcd3f2', face: '#79b4ea', faceDk: '#4c86c9', horn: '#ffe2a8', red: '#ee3b3f', redDk: '#bf2434', ball: '#b9552a', cream: '#fff0cf', nose: '#2f5fa8' };
function tumble() {
  const M = new K.Model('tumble'); folkRig(M, { hip: 0.42, neck: 1.24, shX: 0.56, shY: 1.14, upper: 0.34, fore: 0.3, hipX: 0.25, thigh: 0.14, ankle: 0.14, armOut: 0.26, lean: 0.06 });
  M.joint('jaw', 'head', [0, 0.115, 0.3]); M.joint('scarf', 'spine', [0.2, 0.84, 0.44]); M.joint('scarf2', 'scarf', [0.05, -0.24, 0.05]); M.joint('ball', 'handL', [0.02, -0.12, 0.16]); M.joint('tuft', 'head', [0, 0.52, 0]);
  const S = skinner(M), P = S.put, by = headSkin(1.22, 1.4), fur = (g, y0, y1, d = T.furDk) => K.gradY(g, y0, y1, d, T.fur);
  const BD = [[0.3, 0.2, 0.18, 0], [0.34, 0.36, 0.32, 0], [0.5, 0.48, 0.42, 0.02], [0.75, 0.545, 0.47, 0.03], [1.0, 0.59, 0.45, 0], [1.17, 0.54, 0.41, -0.01], [1.3, 0.42, 0.37, 0.02], [1.45, 0.37, 0.345, 0.05], [1.6, 0.35, 0.33, 0.05], [1.74, 0.26, 0.25, 0.04], [1.81, 0.12, 0.12, 0.03], [1.825, 0.01, 0.01, 0.03]], at = surface(BD);
  const body = loft(BD, { seg: 28, rings: 20 }); P('skin', fur(body.clone(), 0.3, 0.8), null, by);
  P('skin', fur(fringe(0.44, [0.52, 0.47], 0.66, [0.5, 0.43], 13, 0.12, { cz1: 0.02, jag: 0.3 }), 0.3, 0.62), null, 'spine', { root: true });
  P('skin', fur(fringe(1.44, [0.435, 0.4], 1.63, [0.33, 0.31], 11, 0.1, { cz0: 0.03, cz1: 0.045, jag: 0.35 }), 1.33, 1.52), null, 'head', { root: true });
  // belly patch
  P('skin', sheet(12, 12, (u, v) => { const f = (v - 0.5) * Math.PI, w = Math.cos(f); return at((u - 0.5) * 1.36 * w, 0.83 + 0.25 * Math.sin(f), 0.004 + 0.016 * w); }), '#dcebfd', 'spine', { root: true });
  // face: a soft blue mask set into the fur, big underbite, two little tusks
  const mask = ball(0.27, 0.215, 0.13, 22); place(mask, { p: [0, 1.51, 0.29], r: [-0.06, 0, 0] }); P('skin', K.shadeBelow(mask.clone(), 1.3, 1.5, 0.9), T.face, 'head', { root: true });
  P('skin', K.shadeBelow(K.lumpy(loft([[-0.085, 0.1, 0.05], [-0.075, 0.16, 0.09], [-0.03, 0.2, 0.125], [0.015, 0.185, 0.12], [0.03, 0.15, 0.09]], { seg: 18, rings: 6 }), (v) => { v.y += v.x * v.x * 1.5; }), -0.09, 0, 0.85), '#93c6f4', 'jaw', { p: [0, 0.02, 0.075] });
  M.each((s) => { P('gloss', lathe([[0.026, 0], [0.027, 0.02], [0.018, 0.06], [0, 0.085]], { seg: 8, smoothing: 1 }), '#fffdf2', 'jaw', { p: [s * 0.1, 0.058, 0.142], r: [-0.1, 0, -s * 0.12] });
    P('satin', tube([V3(s * 0.27, 1.63, 0.03), V3(s * 0.38, 1.69, 0.03), V3(s * 0.44, 1.8, 0.05), V3(s * 0.4, 1.89, 0.08)], (v) => 0.068 * (1 - v * 0.86), (v) => 0.068 * (1 - v * 0.86), { seg: 9, rings: 9, up: V3(0, 0, 1) }), T.horn, 'head', { root: true }); });
  P('gloss', ball(0.058, 0.042, 0.04, 12), T.nose, 'head', { root: true, p: [0, 1.475, 0.43] });
  addFace(M, place(mask.clone(), { p: [0, -M.D.neck, 0] }), { y: 0.32, size: 0.275, asp: 1.7, ex: 0.7, ey: 0.05, w: 0.36, h: 0.52, lid: 0.18, skin: T.face, line: T.faceDk, extra: (g) => { for (const s of [-1, 1]) K.oval(g, s * 1.32, -0.5, 0.24, 0.18, '#ff9fb0'); } });
  for (const [x, z, a, l] of [[0, 0.03, 0, 0.19], [-0.07, 0, 0.5, 0.14], [0.075, 0.01, -0.55, 0.15]]) P('skin', K.lock([V3(x * 0.4, -0.03, z), V3(x, l * 0.5, z), V3(x * 1.9, l * 0.95, z - 0.03)], 0.07, 0.05, { seg: 6, rings: 5 }), T.fur, 'tuft', { p: [0, 0.05, 0.03] });
  // ---- long heavy arms with shaggy cuffs and mitts; short legs, broad feet
  M.each((s, k) => {
    const x = s * M.D.shX, y = M.D.shY, A = M.D.upper + M.D.fore;
    P('skin', fur(loft([[-A, 0.12, 0.125], [-0.52, 0.145, 0.15], [-0.36, 0.145, 0.15], [-0.18, 0.165, 0.175], [0, 0.2, 0.21], [0.1, 0.17, 0.18], [0.17, 0.06, 0.07]], { seg: 14, rings: 11 }).translate(x, y, 0), y - A, y - 0.2), null, armSkin(M));
    P('skin', fur(fringe(-0.27, [0.19, 0.195], -0.08, [0.14, 0.145], 7, 0.09, { jag: 0.3 }), -0.36, -0.1), null, 'fore' + k);
    P('skin', fur(fringe(-0.14, [0.225, 0.235], 0.07, [0.175, 0.185], 8, 0.1, { jag: 0.3 }), -0.24, 0.0), null, 'arm' + k);
    P('skin', K.shadeBelow(K.sculpt([{ t: 'ball', p: [0, -0.1, 0.01], r: [0.135, 0.15, 0.125] }, { t: 'limb', a: [-s * 0.08, -0.06, 0.06], b: [-s * 0.13, -0.13, 0.13], r: [0.055, 0.048], k: 0.03 }, ...[-1, 0, 1].map((q) => ({ t: 'limb', a: [q * 0.075, -0.16, 0.03], b: [q * 0.082, -0.225, 0.06], r: [0.055, 0.05], k: 0.03 }))], { res: 13 }), -0.27, -0.1, 0.85), T.face, 'hand' + k);
    const lx = s * M.D.hipX; P('skin', fur(loft([[0.1, 0.13, 0.14], [0.2, 0.165, 0.17], [0.32, 0.18, 0.19], [0.44, 0.16, 0.17]], { seg: 12, rings: 5, capA: false, capB: false }).translate(lx, 0, 0), 0.08, 0.35), null, legSkin(M));
    P('skin', fur(fringe(-0.02, [0.21, 0.22], 0.1, [0.165, 0.17], 7, 0.07, { jag: 0.3 }), -0.1, 0.1), null, 'foot' + k);
    P('skin', K.shadeBelow(loft([[-0.14, 0.16, 0.2, 0.07, 2.3], [-0.125, 0.185, 0.235, 0.075, 2.3], [-0.07, 0.19, 0.24, 0.075, 2.2], [-0.01, 0.16, 0.18, 0.04], [0.04, 0.12, 0.12, 0]], { seg: 16, rings: 7, capB: false, f: (u, v) => 1 + 0.05 * Math.cos((u - 0.5) * TAU * 7) * Math.max(0, Math.cos((u - 0.5) * TAU)) * (1 - v) }), -0.14, -0.05, 0.8), T.face, 'foot' + k);
  });
  // ---- scarf with a long fluttering end, knitted stripes
  P('cloth', tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, q = at(a, 1.31, 0.035); q.y -= 0.035 * Math.cos(a) - 0.01; return q; }), 0.07, 0.075, { closed: true, seg: 8, rings: 28 }), T.red, 'spine', { root: true });
  P('cloth', ball(0.09, 0.08, 0.06, 10), T.redDk, 'scarf', { p: [0, 0, 0.01] });
  const sc = (x, y, z) => { const t = sstep(1.1, 0.95, y); return [['scarf', 1 - t], ['scarf2', t]]; }, sp = [V3(0.2, 1.27, 0.44), V3(0.235, 1.1, 0.49), V3(0.255, 0.92, 0.515), V3(0.275, 0.74, 0.53)];
  const end = tube(sp, (v) => 0.07 + v * 0.03, 0.024, { seg: 8, rings: 9, up: V3(0, 0, 1) }); P('cloth', end, T.red, sc);
  P('cloth', tube([sp[3].clone().add(V3(-0.002, 0.045, 0)), sp[3].clone().add(V3(0.004, -0.04, 0))], 0.104, 0.028, { seg: 8, rings: 1, up: V3(0, 0, 1) }), T.cream, sc);
  // ---- the ball: stitched leather, two cream bands
  const rb = ball(0.115, 0.19, 0.115, 16); tint(rb, (x, y) => (Math.abs(Math.abs(y) - 0.115) < 0.028 ? T.cream : T.ball)); P('satin', rb, null, 'ball', { r: [0.5, 0, 0.9] }); P('satin', tube([V3(0, -0.06, 0.112), V3(0, 0, 0.12), V3(0, 0.06, 0.112)], 0.012, 0.008, { seg: 4, rings: 4, up: V3(0, 0, 1) }), T.cream, 'ball', { r: [0.5, 0, 0.9] });
  S.done(); M.sole = []; for (const z of [-0.14, 0.05, 0.3]) for (const x of [-0.15, 0.15]) M.sole.push(V3(x, -M.D.ankle, z)); M.pose = poseTumble;
  const hr = M.J.hips.userData.rest; hr.s.setScalar(1.14); hr.p.y *= 1.14; M.rest(); /* he is meant to loom */ return M.bake();
}
function poseTumble(M, t, anim) {
  const base = { walk: 'walk', run: 'run', talk: 'talk', bounced: 'bounced', join: 'cheer' }[anim] || 'idle', J = folkPose(M, t, base, { speed: anim === 'run' ? 0.85 : 0.72 }), s = Math.sin, br = s(t * 1.8), R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  let face = blink(t) ? 'shut' : 'open', jaw = 0.04 + br * 0.02, sx = 0.05 * s(t * 1.8), sz = 0.03 * s(t * 1.3), tf = br * 0.05, air = false, carry = 1;
  const arm = (k, x, out, elbow) => { R('arm' + k, x, 0, (k === 'L' ? -1 : 1) * out); R('fore' + k, elbow); R('hand' + k); };
  J.spine.scale.set(1 + br * 0.012, 1 + br * 0.008, 1 + br * 0.018);
  if (anim === 'idle') { const u = t % 7, sc = bump(3.6, 4.1, 5.6, 6.1, u), y = bump(1, 1.5, 2.6, 3.1, u) * 0.35; J.head.rotation.y = y; J.head.rotation.z = sc * 0.2; J.spine.rotation.z = -sc * 0.05; if (sc > 0) { const a = onto(M, 'spine', 0.72, 0.62, 0.12), b = onto(M, 'head', 0.36, 1.72, -0.12); b.y += s(t * 16) * 0.03 * sc; reach(M, 'R', a.lerp(b, sc).add(V3(0.2 * s(sc * Math.PI), 0, 0.1)), V3(1, 0.2, -0.2)); } face = sc > 0.5 ? 'happy' : y > 0.2 ? 'right' : face; }
  else if (anim === 'talk') { const b = s(t * 6.5) * (0.5 + 0.5 * s(t * 1.9)); jaw = 0.12 + Math.abs(b) * 0.3; tf = b * 0.15; }
  else if (anim === 'join') { const u = (t * 1.6) % 1; jaw = 0.38; face = 'happy'; carry = 0; J.ball.position.y -= 0.05; tf = -0.4 * s(u * TAU); sx = 0.3 * s(u * TAU); }
  else if (anim === 'walk') { const w = t * 8 * 0.72, c = Math.cos(w), a = s(w); J.hips.rotation.z = c * 0.13; J.spine.rotation.set(0.12, a * 0.2, -c * 0.06); J.head.rotation.set(-0.06, -a * 0.14, -c * 0.05); arm('R', a * -0.65, 0.3, -0.35); tf = s(w * 2 - 0.8) * 0.15; sx = s(w * 2 - 0.8) * 0.14; sz = c * 0.12; }
  else if (anim === 'run') { const w = t * 12 * 0.85, a = s(w), c = Math.cos(w); J.spine.rotation.set(0.42, a * 0.16, 0); J.head.rotation.x = -0.36; arm('R', a * -1.0 - 0.15, 0.32, -0.9); air = true; face = 'happy'; jaw = 0.3; tf = -0.35 + s(w * 2 - 0.8) * 0.2; sx = 0.55 + s(w * 2 - 0.8) * 0.25; sz = c * 0.15; }
  else if (anim === 'attack') { // winds up, then a flying tackle with open arms; a skid and a grin
    const u = t % 1.8, wd = bump(0, 0.38, 0.45, 0.58, u), go = sstep(0.48, 0.66, u) * (1 - sstep(1.1, 1.6, u)), fl = clamp((u - 0.48) / 0.34, 0, 1), up = 4 * fl * (1 - fl), hit = u > 0.82 ? K.jelly(u - 0.82, 3.6, 5) : 0; R('hips', -wd * 0.12 + go * 0.36, 0, 0); R('spine', 0.06 + wd * 0.3 + go * 0.28 + hit * 0.08, 0, 0); R('head', -wd * 0.25 - go * 0.55, 0, 0); for (const k of ['L', 'R']) { arm(k, wd * 0.85 - go * 1.45, 0.3 + wd * 0.35 + up * 0.75, -0.3 - go * 0.25); legs(J, k, -wd * 0.7 + go * (k === 'L' ? -0.45 : 0.5), wd * 1.2 + go * 0.55, undefined, 0.05); }
    J.hips.position.z += -wd * 0.12 + go * 0.55; plant(M); J.hips.position.y += up * 0.26; J.spine.scale.set(1 + wd * 0.05 + hit * 0.05, 1 - wd * 0.07 - hit * 0.05 + up * 0.04, 1 + wd * 0.05); face = u < 0.46 ? 'angry' : 'happy'; jaw = wd * 0.05 + go * 0.4; tf = wd * 0.3 - go * 0.5 + hit * 0.4; sx = go * 0.6 + hit * 0.3; carry = 0; air = null; }
  else if (anim === 'hurt') { const u = t % 1.6, k = sstep(0, 0.07, u) * (1 - sstep(0.25, 0.8, u)), dz = bump(0.2, 0.45, 1.1, 1.4, u), sw = s(u * 9) * dz; R('hips', -k * 0.18, 0, sw * 0.06); R('spine', -k * 0.25, 0, sw * 0.1); R('head', k * 0.25 + dz * 0.08, sw * 0.2, -sw * 0.12); arm('L', -k * 1.1 - 0.2, 0.4 + k * 0.8, -0.5); arm('R', -k * 1.1, 0.4 + k * 0.9, -0.4); legs(J, 'L', -k * 0.6, k * 0.3); legs(J, 'R', k * 0.25, k * 0.3); face = u < 1.35 ? 'dizzy' : 'shut'; jaw = k * 0.4 + 0.08; tf = k * 0.5 + sw * 0.2; sx = k * 0.6; carry = 0; }
  else if (anim === 'tired') { const pf = 0.5 - 0.5 * Math.cos(t * TAU / 1.1); R('spine', 0.4 + pf * 0.06); R('head', -0.02 - pf * 0.1, 0, 0.06); arm('R', -0.42, 0.16, -0.05); for (const k of ['L', 'R']) legs(J, k, -0.55, 0.9, undefined, 0.14); face = 'tired'; jaw = 0.2 + pf * 0.18; tf = 0.45; sx = -0.3; J.spine.scale.set(1 + pf * 0.03, 1, 1 + pf * 0.04); }
  else if (anim === 'bounced') { const u = t % 1.6, q = K.jelly(u, 3.2, 3.6), k = Math.max(0, q); J.spine.scale.set(1 + q * 0.17, 1 - q * 0.27, 1 + q * 0.17); jaw = 0.1 + k * 0.35; face = u < 0.7 ? 'happy' : 'open'; tf = q * 0.9; sx = q * 0.8; J.tuft.scale.set(1 + q * 0.3, 1 - q * 0.5, 1 + q * 0.3); carry = 0.8; }
  if (air !== null) plant(M, air);
  if (carry && anim !== 'talk') reach(M, 'L', onto(M, 'spine', -0.6, 0.7, 0.27), V3(-1, 0.1, -0.5)); if (anim === 'talk') reach(M, 'L', onto(M, 'spine', -0.6, 0.7, 0.27), V3(-1, 0.1, -0.5));
  J.jaw.rotation.x += jaw; J.tuft.rotation.x += tf; J.scarf.rotation.set(-sx * 0.7, 0, sz); J.scarf2.rotation.set(-sx * 0.8, 0, sz * 1.3); mood(M, face); return J;
}

// ---------------- Magpie: a map thief in a bird's cloak: long legs, beaked hood, feather sleeves, a long tail and stolen maps
const G = { ink: '#2b2440', inkLt: '#453a68', white: '#fbf7ee', violet: '#8a4fd8', violetDk: '#6233a8', teal: '#1fb3b8', orange: '#ff8a1f', orangeDk: '#d9640f', skin: '#ffc794', nose: '#ff9478', paper: '#fbe6b4', paperDk: '#d9b877', hair: '#8a3b22', boot: '#c4541a' };
function magpie() {
  const M = new K.Model('magpie'), HY = 0.23; folkRig(M, { hip: 0.62, neck: 1.1, shX: 0.215, shY: 1.02, upper: 0.21, fore: 0.2, hipX: 0.1, thigh: 0.25, ankle: 0.12, armOut: 0.5, lean: 0.06 });
  M.joint('beak', 'head', [0, HY + 0.18, 0.27]); M.joint('tail', 'spine', [0, 0.18, -0.2]); M.joint('tail2', 'tail', [0, -0.27, -0.14]); M.joint('maps', 'spine', [0.05, 0.28, -0.24]); M.joint('scarf', 'spine', [-0.13, 0.4, -0.16]); M.joint('scarf2', 'scarf', [-0.1, -0.02, -0.17]); M.joint('scroll', 'handR', [0, -0.05, 0.02]);
  M.each((s, k) => { M.joint('wing' + k, 'fore' + k, [s * 0.03, 0, -0.04]); });
  const S = skinner(M), P = S.put;
  // ---- short violet tunic with a pale bib, belt with a pouch
  const TB = [[0.56, 0.12, 0.11, 0], [0.585, 0.24, 0.2, 0], [0.66, 0.215, 0.18, 0], [0.76, 0.18, 0.155, 0.005], [0.9, 0.215, 0.175, 0.01], [1.02, 0.19, 0.16, 0], [1.1, 0.09, 0.09, 0]], at = surface(TB);
  P('cloth', K.shadeBelow(loft(TB, { seg: 20, rings: 14 }), 0.55, 0.72, 0.75), G.violet, 'spine', { root: true });
  P('cloth', sheet(6, 6, (u, v) => at((u - 0.5) * 2 * 0.55 * Math.sin(Math.PI * mix(0.18, 0.8, v)), mix(0.8, 1.05, v), 0.012)), G.white, 'spine', { root: true });
  P('satin', K.ring(0.76, 0.192, 0.168, 0.016, 0.026, { cz: 0.005, seg: 5, rings: 20, n: 10 }), G.boot, 'spine', { root: true }); P('metal', button(0.036, 10), '#ffd23f', 'spine', { root: true, p: [0, 0.76, 0.183] });
  P('satin', K.rbox(0.1, 0.1, 0.06, 0.025, 2), G.boot, 'spine', { root: true, p: [-0.17, 0.7, 0.13], r: [0, -0.75, 0] });
  // ---- mantle of feathers, back cloak running out into a long split tail
  P('cloth', K.gradY(fringe(0.95, [0.35, 0.3], 1.13, [0.13, 0.13], 10, 0.1, { cz0: -0.01 }), 0.84, 1.08, G.ink, G.inkLt), null, 'spine', { root: true });
  P('cloth', fringe(1.03, [0.27, 0.235], 1.14, [0.12, 0.12], 9, 0.06, { cz0: 0 }), G.white, 'spine', { root: true });
  const tw = (x, y, z) => { const a = sstep(0.95, 0.75, y), b = sstep(0.62, 0.42, y); return [['spine', 1 - a], ['tail', a * (1 - b)], ['tail2', a * b]]; };
  const feather = (x0, x1, y1, z1, w, c, tip) => { const g = tube([V3(x0 * 0.7, 1.0, -0.17), V3(x0, 0.78, -0.25), V3(mix(x0, x1, 0.5), mix(0.78, y1, 0.5), mix(-0.25, z1, 0.45)), V3(x1, y1, z1)], (v) => w * (v < 0.75 ? mix(0.7, 1, v / 0.75) : Math.sqrt(Math.max(0, 1 - ((v - 0.75) / 0.25) ** 2)) + 0.02), 0.014, { seg: 6, rings: 13, up: V3(0, 0.6, -1) }); tint(g, (x, y) => (y < y1 + 0.1 ? tip : c)); P('cloth', g, null, tw); };
  feather(0, -0.07, 0.13, -0.62, 0.075, G.ink, G.teal); feather(0.03, 0.09, 0.2, -0.56, 0.07, G.inkLt, G.teal); for (const s of [-1, 1]) { feather(s * 0.12, s * 0.2, 0.34, -0.42, 0.085, G.ink, G.white); feather(s * 0.19, s * 0.29, 0.5, -0.26, 0.08, G.inkLt, G.white); }
  // ---- arms with a wing of three feathers each, long gloves; long thin legs, floppy-topped boots
  M.each((s, k) => {
    const x = s * M.D.shX, y = M.D.shY; P('cloth', loft([[-0.41, 0.043, 0.043], [-0.3, 0.05, 0.05], [-0.2, 0.052, 0.054], [-0.08, 0.066, 0.068], [0.0, 0.068, 0.07], [0.05, 0.03, 0.03]], { seg: 9, rings: 8, capA: false }).translate(x, y, 0), G.violetDk, armSkin(M));
    [[0.04, -0.27, 0.0, 0.07, G.ink], [-0.02, -0.22, -0.25, 0.066, G.white], [-0.08, -0.15, -0.5, 0.055, G.teal]].forEach(([y0, len, dz, w, c], i) => P('cloth', tube([V3(0, y0 + 0.05, 0), V3(s * 0.05, y0 - 0.05, -0.05), V3(s * 0.08, y0 + len, -0.12 + dz * 0.2)], (v) => w * (v < 0.7 ? mix(0.8, 1, v) : Math.sqrt(Math.max(0, 1 - ((v - 0.7) / 0.3) ** 2)) + 0.03), 0.011, { seg: 6, rings: 7, up: V3(s, 0, -1.1) }), c, 'wing' + k));
    P('satin', loft([[-0.2, 0.046, 0.048], [-0.15, 0.052, 0.054], [-0.1, 0.066, 0.068], [-0.085, 0.05, 0.05]], { seg: 9, rings: 4, capA: false }), G.boot, 'fore' + k);
    P('satin', K.sculpt([{ t: 'ball', p: [0, -0.045, 0.005], r: [0.05, 0.062, 0.056] }, { t: 'limb', a: [-s * 0.02, -0.02, 0.035], b: [-s * 0.04, -0.055, 0.065], r: 0.021, k: 0.015 }], { res: 7 }), G.boot, 'hand' + k);
    const lx = s * M.D.hipX; P('cloth', loft([[0.12, 0.045, 0.047], [0.25, 0.05, 0.056], [0.37, 0.05, 0.052], [0.5, 0.068, 0.07], [0.62, 0.09, 0.09]], { seg: 9, rings: 8, capA: false, capB: false }).translate(lx, 0, 0), G.ink, legSkin(M));
    P('satin', loft([[-0.12, 0.066, 0.13, 0.05, 2.2], [-0.11, 0.08, 0.15, 0.055, 2.2], [-0.075, 0.079, 0.148, 0.055], [-0.03, 0.064, 0.1, 0.02], [0.03, 0.056, 0.062, 0], [0.09, 0.07, 0.074, 0], [0.12, 0.095, 0.098, 0], [0.105, 0.05, 0.05, 0]], { seg: 12, rings: 10, capB: false }), G.boot, 'foot' + k);
    P('satin', tube([V3(0, -0.095, 0.15), V3(0, -0.085, 0.215), V3(0, -0.045, 0.245)], (v) => 0.052 * (1 - v * 0.8), (v) => 0.036 * (1 - v * 0.75), { seg: 7, rings: 5 }), G.boot, 'foot' + k);
  });
  // ---- head: sly eyes in a painted mask, a fringe of hair, hood with a beak for a peak
  const head = K.headGeo({ r: [0.255, 0.25, 0.235], ws: 20, hs: 14, jaw: 0.16, cheek: 0.05, soft: 0.6 }); P('skin', head.clone(), G.skin, 'head', { p: [0, HY, 0] }); P('skin', ball(0.042, 0.038, 0.045, 9), G.nose, 'head', { p: [0, HY - 0.035, 0.235] });
  addFace(M, head, { size: 0.34, asp: 1.5, ex: 0.62, ey: 0.22, w: 0.33, h: 0.46, lid: 0.34, closed: '#fff3d8', skin: G.violetDk, line: '#2b1748', extra: (g, m) => { K.poly(g, [[-1.45, 0.42], [-1.0, 0.95, 0, 0.62], [1.0, 0.95, 1.45, 0.42], [1.2, -0.42, 0.6, -0.42], [0.25, -0.4, 0, -0.02], [-0.25, -0.4, -0.6, -0.42], [-1.2, -0.42, -1.45, 0.42]], G.violetDk); for (const s of [-1, 1]) K.oval(g, s * 0.95, -0.56, 0.22, 0.13, '#ff9077'); if (['happy', 'open', 'left', 'right', 'angry', 'shut'].includes(m)) K.line(g, [[-0.22, -0.66], [0.05, -0.86, 0.36, -0.56]], '#5a1f22', 0.09); else K.oval(g, 0.02, -0.7, 0.13, 0.1, '#5a1f22'); } }, 'head', [0, HY, 0]);
  const open = (a) => 1 - sstep(0.95, 1.25, Math.abs(a)), hr = (y) => 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow(clamp(Math.abs((y - 0.0) / 0.33), 0, 1), 2.2)));
  const hp = (a, v) => { const y0 = mix(-0.24, 0.13, open(a)), y = mix(y0, 0.33, 1 - Math.pow(1 - v, 1.4)), r = Math.max(hr(y), y < 0 ? 0.225 : 0) , bk = Math.max(0, -Math.cos(a)); return V3(Math.sin(a) * r, HY + y + bk * 0.02, Math.cos(a) * r - 0.01 - bk * bk * 0.07 * sstep(-0.1, 0.25, y)); };
  const hood = K.skinGrid(32, 8, (u, v) => hp((u - 0.5) * TAU, v)); P('cloth', K.gradY(hood, HY - 0.25, HY + 0.2, G.ink, G.inkLt), null, 'head'); const hr2 = []; for (let i = 0; i < 40; i++) hr2.push(hp((i / 40 - 0.5) * TAU, 0)); P('cloth', tube(hr2, 0.022, 0.024, { closed: true, seg: 5, rings: 40 }), G.white, 'head');
  P('gloss', tube([V3(0, 0.03, -0.09), V3(0, 0.05, 0.03), V3(0, 0.035, 0.14), V3(0, -0.03, 0.235)], (v) => 0.115 * Math.pow(1 - v, 0.75) + 0.006, (v) => 0.075 * Math.pow(1 - v, 0.7) + 0.006, { seg: 10, rings: 10 }), G.orange, 'beak');
  for (const s of [-1, 1]) { const q = hp(s * 0.62, 0.42); P('gloss', ball(0.036, 0.042, 0.02, 9), G.white, 'head', { p: q, r: [-0.45, s * 0.62, 0] }); q.z += 0.014; q.x += s * 0.009; q.y += 0.005; P('gloss', ball(0.021, 0.026, 0.016, 7), '#15152a', 'head', { p: q, r: [-0.45, s * 0.62, 0] }); }
  for (const [x, a, l] of [[-0.03, 0.5, 0.2], [0.07, 0.9, 0.15]]) P('skin', K.lock([V3(x, HY + 0.15, 0.225), V3(x + a * 0.09, HY + 0.1, 0.255), V3(x + a * l, HY + 0.085, 0.215)], 0.045, 0.02, { seg: 6, rings: 6 }), G.hair, 'head');
  // crest feathers at the back of the hood
  for (const [z, h, l] of [[-0.17, 0.29, 0.2], [-0.25, 0.2, 0.17]]) P('cloth', K.lock([V3(0, HY + h - 0.03, z + 0.03), V3(0, HY + h + 0.03, z - l * 0.5), V3(0, HY + h + 0.08, z - l)], 0.05, 0.03, { seg: 6, rings: 6 }), G.teal, 'head');
  // ---- scarf blowing behind, a satchel tube of maps over the shoulder, one map in the hand
  P('cloth', K.ring(1.12, 0.155, 0.15, 0.045, 0.05, { seg: 7, rings: 20, n: 10, tilt: 0.015 }), G.orange, 'spine', { root: true });
  P('cloth', tube([V3(-0.1, 1.09, -0.13), V3(-0.18, 1.07, -0.24), V3(-0.25, 1.04, -0.38), V3(-0.32, 1.05, -0.52)], (v) => 0.045 + v * 0.03, 0.015, { seg: 6, rings: 9, up: V3(0.5, 0.6, 0.4) }), G.orange, (x, y, z) => { const t = sstep(-0.24, -0.38, z); return [['scarf', 1 - t], ['scarf2', t]]; });
  const roll = (r, l, c) => { const g = lathe([[0, -l], [r * 0.9, -l], [r, -l + 0.01], [r, l - 0.01], [r * 0.9, l], [r * 0.6, l - 0.012], [r * 0.35, l - 0.012], [0, l]], { seg: 10, smoothing: 1 }); return tint(g, (x, y) => (Math.abs(y) > l - 0.004 && Math.hypot(x, 0) < r * 0.7 ? G.paperDk : c)); };
  P('satin', lathe([[0, -0.2], [0.075, -0.19], [0.085, -0.17], [0.09, 0.14], [0.1, 0.15], [0.1, 0.17], [0.08, 0.17], [0.075, 0.1]], { seg: 12, smoothing: 1 }), G.boot, 'maps', { r: [0.1, 0, -0.6] });
  for (const [x, z, l, c] of [[-0.03, 0.03, 0.2, G.paper], [0.035, 0.02, 0.24, '#fff3d2'], [0.0, -0.035, 0.17, G.paper]]) { const g = roll(0.034, l, c); g.translate(x, l + 0.02, z); P('cloth', g, null, 'maps', { r: [0.1, 0, -0.6] }); }
  P('satin', tube([V3(0.17, 1.0, -0.12), V3(0.17, 1.05, 0.05), V3(0.06, 0.95, 0.185), V3(-0.1, 0.82, 0.175), V3(-0.19, 0.76, 0.03)], 0.02, 0.009, { seg: 5, rings: 14, up: V3(0.2, 0.2, 1) }), G.boot, 'spine', { root: true });
  P('cloth', roll(0.036, 0.23, G.paper), null, 'scroll', { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.05] }); P('cloth', K.ring(0, 0.038, 0.038, 0.007, 0.02, { seg: 4, rings: 10, n: 8 }), '#e33d3d', 'scroll', { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.12] });
  P('cloth', ball(0.15, 0.09, 0.13, 10), G.ink, 'hips', { p: [0, -0.02, 0] });
  S.done(); M.sole = []; for (const z of [-0.08, 0.05, 0.2]) for (const x of [-0.06, 0.06]) M.sole.push(V3(x, -M.D.ankle, z)); M.pose = poseMagpie; return M.bake();
}
function poseMagpie(M, t, anim) {
  const base = ['walk', 'run', 'talk', 'bounced'].includes(anim) ? anim : 'idle', sp = anim === 'run' ? 1.1 : 1.05, J = folkPose(M, t, base, { speed: sp }), s = Math.sin, br = s(t * 2.4), R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  let face = blink(t) ? 'shut' : 'open', tl = 0.05 * s(t * 1.9), tz = 0.08 * s(t * 1.2), wg = 0.05 * br, sc = 0.12 * s(t * 2.7), bk = br * 0.02, sr = 0, air = false;
  const arm = (k, x, out, elbow) => { R('arm' + k, x, 0, (k === 'L' ? -1 : 1) * out); R('fore' + k, elbow); R('hand' + k); };
  if (anim === 'idle') { // weight on one leg, twitchy bird glances, peers through the rolled map
    const u = t % 8, q = (x) => sstep(x, x + 0.09, u), y = -0.5 * q(0.8) + 1.0 * q(1.9) - 0.5 * q(2.9), pe = bump(3.8, 4.2, 6.2, 6.6, u), sw = s(u * 1.6) * pe; R('hips', 0, 0.12, 0.06); R('spine', 0.04 + br * 0.015 + pe * 0.12, sw * 0.3, -0.09); R('head', 0.03 + pe * 0.05, y + sw * 0.35, y * 0.12 + 0.04); legs(J, 'L', -0.12, 0.2, undefined, 0.14); legs(J, 'R', 0, 0, undefined, 0.0); plant(M);
    reach(M, 'L', onto(M, 'spine', -0.28, 0.76, 0.06), V3(-1, 0.05, -0.5)); if (pe > 0.001) { const a = onto(M, 'spine', 0.4, 0.68, 0.12), b = onto(M, 'head', 0.13, 1.1 + 0.24, 0.36); worldOf(M, 'head', mB).decompose(V3(), qA, V3()); const tq = new THREE.Quaternion().setFromEuler(eu.set(0.45, 0, 0)).slerp(qA.clone(), pe); reach(M, 'R', a.lerp(b, pe).add(V3(0.1 * s(pe * Math.PI), 0, 0)), V3(1, -0.4, -0.3), tq); } else arm('R', -0.1, 0.42, -0.35); face = pe > 0.5 ? 'wide' : y < -0.2 ? 'left' : y > 0.2 ? 'right' : face; tz += sw * 0.2; bk += Math.abs(sw) * 0.05; }
  else if (anim === 'talk') { const b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)); wg = b * 0.25; bk = b * 0.08; arm('R', -0.7 + b * 0.25, 0.75, -0.8 + s(t * 5) * 0.2); J.handR.rotation.x = 1.1 - b * 0.4; face = s(t * 1.25) > 0.6 ? 'happy' : s(t * 0.8) > 0.8 ? 'left' : face; plant(M); }
  else if (anim === 'join') { // a thief's bow: hop, cloak wide, one foot behind, wink
    const u = t % 2.6, h = clamp((u - 0.12) / 0.42, 0, 1), up = 4 * h * (1 - h), bow = bump(0.55, 0.9, 1.7, 2.1, u), ld = u > 0.54 ? K.jelly(u - 0.54, 3, 5) : 0; R('hips', bow * 0.2, 0, 0); R('spine', 0.05 + bow * 0.62 - up * 0.15, 0, 0); R('head', -bow * 0.5 - up * 0.1, 0, bow * 0.14); arm('R', up * -0.4 - bow * 0.95, 0.5 + up * 1.4 - bow * 0.35, -0.3 - bow * 1.25); arm('L', up * -0.4 + bow * 0.5, 0.5 + up * 1.4 + bow * 0.75, -0.1); legs(J, 'L', bow * 0.55 - up * 0.3, bow * 0.35 + up * 0.8, undefined, 0.06); legs(J, 'R', -bow * 0.28 - up * 0.5 - Math.max(0, ld) * 0.3, bow * 0.45 + up * 1.1 + Math.max(0, ld) * 0.6, undefined, 0.02); plant(M); J.hips.position.y += up * 0.3; face = 'happy'; wg = up * 0.8 + bow * 0.4 + ld * 0.2; tl = -up * 0.5 + bow * 0.5 + ld * 0.2; sc = up * 0.6 + ld * 0.3; bk = ld * 0.12; }
  else if (anim === 'walk') { const w = t * 8 * sp, a = s(w), c = Math.cos(w); J.spine.rotation.set(0.14, a * 0.16, 0); J.head.rotation.set(-0.06 + s(w * 2) * 0.05, -a * 0.12, 0); tl = 0.12 + s(w * 2 - 0.7) * 0.1; tz = -a * 0.22; wg = 0.15 + s(w * 2 - 0.6) * 0.12; sc = 0.2 + s(w * 2 - 1) * 0.2; bk = s(w * 2 - 0.5) * 0.05; plant(M); }
  else if (anim === 'run') { const w = t * 12 * sp, a = s(w); J.spine.rotation.set(0.5, a * 0.1, 0); J.head.rotation.x = -0.42; for (const [k, q] of [['L', a], ['R', -a]]) arm(k, 1.05 + q * 0.12, 0.55 + s(w * 2) * 0.08, -0.08); wg = 0.45 + s(w * 2 - 0.6) * 0.2; tl = 0.5 + s(w * 2 - 0.7) * 0.12; tz = -a * 0.14; sc = 0.3 + s(w * 2 - 1) * 0.3; face = 'happy'; air = true; plant(M, true); }
  else if (anim === 'attack') { // spins the map tube round and bonks
    const u = t % 1.4, wd = bump(0, 0.3, 0.36, 0.46, u), go = sstep(0.36, 0.48, u) * (1 - sstep(0.85, 1.2, u)), hit = u > 0.48 ? K.jelly(u - 0.48, 5, 6) : 0, spin = sstep(0.95, 1.3, u); R('hips', 0, -wd * 0.5 + go * 0.45, 0); R('spine', 0.05 - wd * 0.12 + go * 0.38 + hit * 0.05, -wd * 0.4 + go * 0.35, 0); R('head', -go * 0.28, wd * 0.8 - go * 0.7, 0); arm('R', -wd * 2.6 - go * 1.35 - 0.1, 0.42 + wd * 0.75 - go * 0.25, -wd * 0.45 - 0.15); J.handR.rotation.x = -wd * 0.2 + go * 1.45 + hit * 0.35 - spin * TAU; arm('L', 0.3 * wd + go * 0.8, 0.7 + go * 0.5, -0.3); legs(J, 'L', wd * 0.2 + go * 0.55, 0.15 + go * 0.2, undefined, 0.06); legs(J, 'R', -wd * 0.2 - go * 0.65, wd * 0.3 + go * 0.55, undefined, 0.06); J.hips.position.z += go * 0.24; plant(M); face = u < 1 ? 'angry' : 'happy'; wg = go * 0.6 + hit * 0.3; tl = go * 0.4 + hit * 0.25; tz = -wd * 0.3 + go * 0.35; sc = go * 0.4; bk = hit * 0.15; }
  else if (anim === 'hurt') { const u = t % 1.5, k = sstep(0, 0.06, u) * (1 - sstep(0.25, 0.75, u)), dz = bump(0.2, 0.4, 1.0, 1.3, u), sw = s(u * 10) * dz; R('hips', -k * 0.2, 0, sw * 0.05); R('spine', -k * 0.35 + dz * 0.1, 0, sw * 0.12); R('head', k * 0.3 + dz * 0.1, sw * 0.25, -sw * 0.15); arm('L', -k * 1.0, 0.5 + k * 1.2, -0.3); arm('R', -k * 0.9, 0.5 + k * 1.2, -0.3); legs(J, 'L', -k * 0.85, k * 0.4); legs(J, 'R', k * 0.25, k * 0.35); plant(M); face = u < 1.2 ? 'dizzy' : 'shut'; wg = k * 0.8; tl = k * 0.5; sc = k * 0.5; bk = K.jelly(u, 3, 4) * 0.35 * sstep(0, 0.05, u); }
  else if (anim === 'tired') { const pf = 0.5 - 0.5 * Math.cos(t * TAU / 1.1); R('spine', 0.52 + pf * 0.06); R('head', -0.12 - pf * 0.1, 0, 0.05); legs(J, 'L', -0.6, 0.85, undefined, 0.16); legs(J, 'R', -0.5, 0.75, undefined, 0.12); plant(M); reach(M, 'L', onto(M, 'shinL', -0.12, 0.44, 0.08), V3(-1, 0.3, -0.2)); arm('R', -0.45, 0.12, -0.1 - pf * 0.05); J.handR.rotation.x = 0.7; face = 'tired'; bk = 0.12; tl = -0.25; wg = 0; }
  else if (anim === 'bounced') { const u = t % 1.6, q = K.jelly(u, 3.2, 3.6), k = Math.max(0, q); J.head.scale.set(1 + q * 0.13, 1 - q * 0.24, 1 + q * 0.13); face = u < 0.8 ? 'wide' : 'open'; wg = k * 1.1; tl = q * 0.7; sc = q * 0.7; bk = q * 0.5; plant(M); }
  J.beak.rotation.x += bk; J.tail.rotation.set(tl * 0.8, 0, tz * 0.5); J.tail2.rotation.set(tl * 0.8, 0, tz); J.scarf.rotation.set(0, sc * 0.5, sc * 0.4); J.scarf2.rotation.set(0, sc * 0.9, sc * 0.5); M.each((q, k) => J['wing' + k].rotation.set(wg * 0.6, 0, q * wg)); mood(M, face); return J;
}

// ---------------- Plinky: a cheerful ghost and a banjo that is nearly as big. No feet: the body runs out into a curling tail
const N = { sheet: '#f7f2ff', shade: '#b9a3ec', deep: '#8f76d6', orange: '#ff8a1f', orangeDk: '#dd5f10', wood: '#b4622b', woodDk: '#6f3a20', skin: '#fff3d8', brass: '#f5b52e', ink: '#2a2147', mouth: '#7a2450' };
function plinky() {
  const M = new K.Model('plinky'); folkRig(M, { hip: 0.55, neck: 0.98, shX: 0.235, shY: 0.9, upper: 0.27, fore: 0.26, hipX: 0.1, thigh: 0.17, ankle: 0.12, armOut: 0.5 });
  M.joint('curl', 'head', [0, 0.52, -0.02]); M.joint('tail', 'hips', [0, 0.0, -0.03]); M.joint('tail2', 'tail', [0, -0.21, -0.12]); M.joint('tail3', 'tail2', [0, -0.05, -0.2]); M.joint('banjo', 'spine', [0.02, 0.15, 0.32], [0, 0, 0]); M.joint('scarf', 'spine', [-0.15, 0.385, 0.215]); M.joint('scarf2', 'scarf', [-0.12, -0.15, 0.02]);
  for (const k of [1, 2]) M.joint('note' + k, null, [0.5, 1.4, 0.2]);
  const S = skinner(M), P = S.put;
  // ---- one flowing skin: round head, soft body, tail that sweeps back and curls up
  const path = [V3(0, 1.555, -0.01), V3(0, 1.49, 0), V3(0, 1.31, 0.02), V3(0, 1.12, 0.02), V3(0, 0.92, 0.0), V3(0, 0.66, 0.0), V3(0, 0.42, -0.07), V3(0.015, 0.28, -0.2), V3(0.04, 0.25, -0.38), V3(0.07, 0.33, -0.52), V3(0.09, 0.43, -0.52)], wr = [0.045, 0.245, 0.37, 0.34, 0.235, 0.285, 0.255, 0.165, 0.095, 0.045, 0.008];
  const rad = (v) => { const x = v * 10, i = Math.min(9, Math.floor(x)); return Math.max(0.005, K.cr(wr[Math.max(0, i - 1)], wr[i], wr[i + 1], wr[Math.min(10, i + 2)], x - i)); }, cu = new THREE.CatmullRomCurve3(path, false, 'centripetal');
  const body = K.skinGrid(24, 34, (u, v) => { const p = cu.getPoint(v), T1 = cu.getTangent(v), sd = V3(1, 0, 0), n = sd.clone().cross(T1).normalize(), a = u * TAU, r = rad(v) * (1 + 0.035 * Math.cos(a * 6 + 0.4) * bump(0.45, 0.62, 0.72, 0.9, v)); return p.addScaledVector(sd, Math.sin(a) * r).addScaledVector(n, Math.cos(a) * r * 0.94); });
  const bw = (x, y, z) => { if (y > 0.9) { const t = sstep(0.95, 1.1, y); return [['spine', 1 - t], ['head', t]]; } const a = sstep(0.75, 0.5, y - z * 0.0), b = Math.max(sstep(0.42, 0.28, y) * sstep(-0.02, -0.16, z), sstep(-0.14, -0.24, z)), c = sstep(-0.28, -0.42, z); return [['spine', 1 - a], ['tail', a * (1 - b)], ['tail2', a * b * (1 - c)], ['tail3', a * b * c]]; };
  P('skin', K.gradY(body.clone(), 0.28, 0.95, N.shade, N.sheet), null, bw);
  // ragged hem lying over the tail
  P('two', K.gradY(fringe(0.47, [0.36, 0.34], 0.72, [0.272, 0.256], 9, 0.12, { cz0: -0.02, jag: 0.35, bulge: 0.03 }), 0.36, 0.7, '#cdbcf5', N.sheet), null, (x, y) => { const t = sstep(0.72, 0.45, y); return [['spine', 1 - t], ['tail', t]]; });
  P('skin', K.gradY(tube([V3(0, -0.075, 0.02), V3(0, 0.0, 0.015), V3(-0.012, 0.075, -0.01), V3(-0.05, 0.14, -0.06), V3(-0.12, 0.155, -0.08), V3(-0.15, 0.11, -0.07)], (v) => 0.185 * Math.pow(1 - v, 2.2) + 0.06 * (1 - v) + 0.006, (v) => 0.185 * Math.pow(1 - v, 2.2) + 0.06 * (1 - v) + 0.006, { seg: 12, rings: 13, up: V3(0, 0, 1) }), 0, 0.2, N.sheet, '#d9ccf9'), null, (x, y) => { const t = sstep(1.51, 1.6, y); return [['head', 1 - t], ['curl', t]]; }, { p: [0, 1.5, -0.02] }); // its foot stays on the head, only the tip swings
  addFace(M, place(body.clone(), { p: [0, -M.D.neck, 0] }), { y: 0.3, size: 0.42, asp: 1.35, px: 160, draw: (g, m) => {
    for (const s of [-1, 1]) { K.oval(g, s * 0.98, -0.28, 0.25, 0.16, '#ff9fc4'); g.save(); g.translate(s * 0.55, 0.25);
      if (m === 'shut') K.line(g, [[-0.24, 0], [0, -0.22, 0.24, 0]], N.ink, 0.1); else if (m === 'happy') K.line(g, [[-0.25, -0.12], [0, 0.36, 0.25, -0.12]], N.ink, 0.12); else if (m === 'dizzy') { K.line(g, [[-0.2, -0.22], [0.2, 0.22]], N.ink, 0.12); K.line(g, [[-0.2, 0.22], [0.2, -0.22]], N.ink, 0.12); }
      else { const w = m === 'wide' ? 0.27 : 0.23, h = m === 'wide' ? 0.42 : m === 'tired' ? 0.17 : 0.37, lx = m === 'left' ? -0.1 : m === 'right' ? 0.1 : 0; K.oval(g, lx, 0, w, h, N.ink); K.oval(g, lx + 0.08, h * 0.42, 0.075, h * 0.24, '#fff'); K.oval(g, lx - 0.07, -h * 0.45, 0.04, h * 0.12, '#b9a3ec'); if (m === 'angry') K.line(g, [[-s * 0.2, h + 0.02], [s * 0.26, h + 0.22]], N.ink, 0.1); if (m === 'tired') K.line(g, [[-0.27, 0.14 + s * 0.07], [0.27, 0.14 - s * 0.07]], N.ink, 0.09); }
      g.restore(); }
    if (['tired', 'dizzy', 'wide'].includes(m)) K.oval(g, 0, -0.4, 0.15, 0.17, N.mouth); else if (m === 'shut' || m === 'angry') K.line(g, [[-0.28, -0.28], [0, -0.52, 0.28, -0.28]], N.ink, 0.09); else { g.beginPath(); g.moveTo(-0.38, -0.2); g.quadraticCurveTo(0, -0.32, 0.38, -0.2); g.quadraticCurveTo(0.34, -0.76, 0, -0.76); g.quadraticCurveTo(-0.34, -0.76, -0.38, -0.2); g.fillStyle = N.mouth; g.fill(); g.save(); g.clip(); K.oval(g, 0.02, -0.74, 0.24, 0.18, '#ff7d9c'); g.restore(); }
  } });
  // ---- scarf
  P('cloth', K.ring(0.955, 0.262, 0.255, 0.055, 0.055, { seg: 7, rings: 26, n: 12, tilt: 0.02 }), N.orange, 'spine', { root: true }); P('cloth', ball(0.07, 0.065, 0.05, 9), N.orangeDk, 'scarf');
  const sp = [V3(-0.15, 0.955, 0.23), V3(-0.24, 0.86, 0.26), V3(-0.31, 0.75, 0.24), V3(-0.37, 0.64, 0.2)]; const sw = (x, y) => { const t = sstep(0.88, 0.76, y); return [['scarf', 1 - t], ['scarf2', t]]; }; P('cloth', tube(sp, (v) => 0.05 + v * 0.025, 0.018, { seg: 6, rings: 8, up: V3(-0.4, 0, 1) }), N.orange, sw);
  // ---- soft arms and mitts
  M.each((s, k) => { P('skin', loft([[-0.53, 0.05, 0.052], [-0.28, 0.066, 0.068], [-0.06, 0.082, 0.086], [0.02, 0.085, 0.09], [0.07, 0.04, 0.045]], { seg: 11, rings: 8, capA: false }).translate(s * M.D.shX, M.D.shY, 0), N.sheet, armSkin(M));
    P('skin', K.shadeBelow(K.sculpt([{ t: 'ball', p: [0, -0.055, 0.01], r: [0.07, 0.085, 0.078] }, { t: 'limb', a: [-s * 0.03, -0.02, 0.05], b: [-s * 0.055, -0.055, 0.09], r: 0.029, k: 0.02 }], { res: 8 }), -0.14, -0.03, 0.88), N.sheet, 'hand' + k); });
  // ---- banjo: drum on his right, long neck up to his left, tilted
  const bj = (key, g, c) => P(key, g, c, 'banjo', { r: [0, 0, -1.08] }), FR = (g) => place(g, { r: [Math.PI / 2, 0, 0] });
  const mv = (g) => g.translate(0, -0.13, 0);
  bj('satin', mv(FR(lathe([[0, -0.075], [0.15, -0.07], [0.19, -0.05], [0.2, 0.0], [0.196, 0.03], [0.18, 0.035]], { seg: 24, smoothing: 2 }))), N.wood); bj('cloth', mv(FR(lathe([[0.183, 0.03], [0.1, 0.037], [0, 0.038]], { seg: 24, smoothing: 1 }))), N.skin); bj('metal', mv(place(new THREE.TorusGeometry(0.19, 0.016, 5, 26), { p: [0, 0, 0.034] })), N.brass);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; bj('metal', mv(ball(0.018, 0.018, 0.022, 5).translate(Math.sin(a) * 0.205, Math.cos(a) * 0.205, 0.015)), N.brass); }
  bj('satin', loft([[0.05, 0.034, 0.024, 0.01, 2.6], [0.2, 0.031, 0.022, 0.01, 2.6], [0.5, 0.028, 0.02, 0.01, 2.6]], { seg: 10, rings: 3 }), N.woodDk); bj('satin', extrude([[-0.03, 0.49], [0.03, 0.49], [0.062, 0.56], [0.05, 0.64], [0.018, 0.67], [0, 0.65], [-0.018, 0.67], [-0.05, 0.64], [-0.062, 0.56]], 0.036, { bevel: 0.01, bevelSeg: 1, curve: true, seg: 2 }), N.orange);
  for (const s of [-1, 1]) for (const y of [0.55, 0.62]) bj('metal', ball(0.019, 0.014, 0.012, 6).translate(s * 0.075, y, 0), N.brass);
  for (const x of [-0.017, 0, 0.017]) bj('metal', tube([V3(x, -0.24, 0.05), V3(x, -0.18, 0.062), V3(x * 0.8, 0.5, 0.038)], 0.0035, 0.0035, { seg: 3, rings: 3, up: V3(0, 0, 1) }), '#fff6d8'); bj('satin', place(K.rbox(0.09, 0.02, 0.02, 0.006, 1), { p: [0, -0.18, 0.05] }), N.woodDk);
  for (const y of [0.12, 0.2, 0.28, 0.36, 0.44]) bj('metal', place(new THREE.BoxGeometry(0.058, 0.008, 0.006), { p: [0, y, 0.033] }), N.brass);
  P('satin', tube([V3(0.2, 0.83, 0.3), V3(0.262, 0.87, 0.1), V3(0.2, 0.86, -0.17), V3(-0.02, 0.8, -0.265), V3(-0.24, 0.73, -0.14), V3(-0.29, 0.67, 0.08), V3(-0.22, 0.63, 0.3)], 0.022, 0.012, { seg: 5, rings: 22, up: V3(0, 0.3, 1) }), N.woodDk, 'spine', { root: true });
  // ---- two notes that float up when he plays
  for (const [k, c] of [[1, N.orange], [2, '#7c5cff']]) { P('gloss', ball(0.055, 0.042, 0.032, 9), c, 'note' + k, { r: [0, 0, 0.4] }); P('gloss', tube([V3(0.045, 0.01, 0), V3(0.045, 0.2, 0)], 0.012, 0.012, { seg: 5, rings: 1, up: V3(0, 0, 1) }), c, 'note' + k); P('gloss', tube([V3(0.045, 0.19, 0), V3(0.09, 0.15, 0), V3(0.12, 0.08, 0)], (v) => 0.03 * (1 - v * 0.8), 0.012, { seg: 5, rings: 4, up: V3(0, 0, 1) }), c, 'note' + k); }
  S.done(); M.sole = []; M.pose = posePlinky; return M.bake();
}
function posePlinky(M, t, anim) {
  const J = folkPose(M, t, anim === 'talk' ? 'talk' : 'idle'), s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z), bob = s(t * 2.4);
  let face = blink(t) ? 'shut' : 'open', y = bob * 0.045, tx = 0, tz = 0.16 * s(t * 1.9), str = s(t * 9), play = 1, sc = 0.1 * s(t * 2.4 - 0.8), cu = 0.12 * s(t * 2.4 - 0.7), nt = 0.7; J.hips.position.y += 0;
  R('spine', 0.02, 0, s(t * 1.2) * 0.05); R('head', 0, s(t * 0.7) * 0.15, s(t * 1.2 + 0.4) * 0.07);
  if (anim === 'talk') { const b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)); J.head.rotation.set(-0.05 + Math.abs(b) * 0.08, s(t * 1.3) * 0.15, b * 0.06); face = Math.abs(b) > 0.35 ? 'open' : 'shut'; if (blink(t + 1)) face = 'happy'; play = 0.6; str = b; }
  else if (anim === 'join') { // twirl and a loud chord
    const u = t % 2.4, sp = K.ease(clamp((u - 0.15) / 0.8, 0, 1)) * TAU, up = s(clamp((u - 0.1) / 0.95, 0, 1) * Math.PI), ch = u > 1.05 ? K.jelly(u - 1.05, 4, 4) : 0; J.hips.rotation.y = sp; y += up * 0.32 - bump(0, 0.1, 0.1, 0.2, u) * 0.08; R('spine', -up * 0.12 - Math.max(0, u - 1.05 > 0 ? 1 : 0) * 0.08, 0, ch * 0.12); R('head', -0.12, 0, -ch * 0.1); str = u < 1.05 ? -1 + 2 * sstep(0.95, 1.05, u) * 1.4 : s(t * 26) * ch; face = 'happy'; tz = up * 0.6; tx = up * 0.3; nt = u > 1.05 ? 1 : 0; cu = ch * 0.5; sc = up * 0.6 + ch * 0.2; }
  else if (anim === 'walk') { R('hips', 0.14, s(t * 3) * 0.08, s(t * 3) * 0.1); R('head', -0.1, 0, s(t * 3 + 0.5) * 0.06); y = s(t * 6) * 0.05; tx = 0.18; tz = 0.35 * s(t * 3 - 0.9); sc = 0.25 + s(t * 6 - 1) * 0.1; cu = -0.2 + s(t * 6 - 1) * 0.15; }
  else if (anim === 'run') { R('hips', 0.5, 0, s(t * 5) * 0.1); R('head', -0.38, 0, 0); y = 0.06 + s(t * 10) * 0.05; tx = 0.5; tz = 0.45 * s(t * 5 - 0.9); sc = 0.7 + s(t * 10 - 1) * 0.15; cu = -0.6 + s(t * 10) * 0.12; str = s(t * 16); face = 'happy'; }
  else if (anim === 'attack') { // rears up and lets a power chord fly
    const u = t % 1.5, wd = bump(0, 0.35, 0.42, 0.52, u), go = sstep(0.42, 0.52, u) * (1 - sstep(0.9, 1.25, u)), hit = u > 0.5 ? K.jelly(u - 0.5, 6, 5) : 0; R('hips', -wd * 0.25 + go * 0.15, -wd * 0.3 + go * 0.2, 0); R('spine', -wd * 0.12 + go * 0.12, 0, hit * 0.07); R('head', -wd * 0.1 - go * 0.12, 0, hit * 0.12); y = wd * 0.14 - go * 0.05; J.hips.position.z += go * 0.22 - wd * 0.08; str = -wd * 2.2 + go * 1.5 + hit * 0.4; face = u < 0.42 ? 'angry' : u < 1.1 ? 'open' : 'happy'; tx = -wd * 0.4 + go * 0.4; nt = go; cu = -wd * 0.4 + hit * 0.5; sc = go * 0.5; J.banjo.scale.setScalar(1 + Math.max(0, hit) * 0.06); }
  else if (anim === 'hurt') { const u = t % 1.4, k = sstep(0, 0.06, u) * (1 - sstep(0.25, 0.75, u)), q = K.jelly(u, 4, 4) * sstep(0, 0.05, u); R('hips', -k * 0.45, k * 0.2, s(u * 10) * 0.1 * (1 - u / 1.4)); R('head', k * 0.3, 0, q * 0.2); J.spine.scale.set(1 + q * 0.12, 1 - q * 0.14, 1 + q * 0.12); J.hips.position.z -= k * 0.2; y = k * 0.13; tx = -k * 0.7; face = u < 1.1 ? 'dizzy' : 'shut'; play = 0; nt = 0; cu = q * 0.8; sc = k * 0.7; }
  else if (anim === 'tired') { const pf = 0.5 - 0.5 * Math.cos(t * TAU / 1.2); R('spine', 0.24 + pf * 0.05); R('head', 0.1 - pf * 0.12, 0, 0.1); y = -0.1 + pf * 0.02; J.spine.scale.set(1.04 + pf * 0.03, 0.93 + pf * 0.02, 1.04 + pf * 0.03); face = 'tired'; play = 0.15; nt = 0; cu = 0.55; tx = -0.25; tz *= 0.4; }
  else if (anim === 'bounced') { const u = t % 1.6, q = K.jelly(u, 2.6, 3.2), k = Math.max(0, q); J.spine.scale.set(1 + q * 0.24, 1 - q * 0.36, 1 + q * 0.24); y = -k * 0.14 + Math.max(0, -q) * 0.12; face = u < 0.8 ? 'happy' : 'open'; play = 0.4; str = s(u * 40) * Math.exp(-u * 3) * 2.5; cu = q * 0.9; J.curl.scale.set(1 + q * 0.3, 1 - q * 0.5, 1 + q * 0.3); tx = q * 0.5; sc = q * 0.6; nt = u < 1.1 ? 0.8 : 0; J.head.scale.setScalar(1); }
  J.hips.position.y += y; J.tail.rotation.set(tx * 0.5, tz * 0.3, 0); J.tail2.rotation.set(tx * 0.4, tz * 0.8, 0); J.tail3.rotation.set(tx * 0.3 + 0.1 * bob, tz, 0); J.curl.rotation.set(cu * 0.5, 0, cu); J.scarf.rotation.set(-sc * 0.5, 0, sc * 0.3); J.scarf2.rotation.set(-sc * 0.6, 0, sc * 0.4); J.banjo.rotation.z += 0.04 * s(t * 2.4 - 0.5);
  // his right hand strums over the drum, his left walks along the neck
  const c = Math.cos(-1.08), n = s(-1.08), on = (along, off, z) => { const x = -n * along + c * off, yy = c * along + n * off; return V3(x, yy, z).applyMatrix4(worldOf(M, 'banjo', mC)); };
  reach(M, 'L', on(-0.1, 0.05 + clamp(str, -2, 2) * 0.05 * (play ? 1 : 0), 0.1), V3(-1, 0.35, 0.7)); reach(M, 'R', on(0.27 + s(t * 2.2) * 0.05 * play, -0.035, 0.03), V3(1, -0.5, -0.1));
  for (const k of [1, 2]) { const p = (t * 0.55 + k * 0.5) % 1, j = J['note' + k], z = nt * sstep(0, 0.15, p) * (1 - sstep(0.7, 1, p)); j.scale.setScalar(Math.max(0.001, z)); j.position.set((k === 1 ? 0.52 : -0.5) + s(t * 3 + k * 2) * 0.05, 1.05 + p * 0.65, 0.3); j.rotation.z = s(t * 4 + k) * 0.25; }
  mood(M, face); return J;
}

const WHO = { bramble, tumble, magpie, plinky };
const HIT = {
  bramble: [
    { type: 'cylinder', size: [0.47, 1.12], note: 'legs, belly and breastplate' },
    { type: 'cylinder', size: [0.57, 0.3], pos: [0, 0.8, 0], note: 'shoulders and arms' },
    { type: 'cylinder', size: [0.33, 0.58], pos: [0, 1.1, 0.02], bouncy: true, note: 'helmet: landing here bounces Pip' },
  ],
  tumble: [
    { type: 'cylinder', size: [0.6, 1.5], note: 'body and feet' },
    { type: 'box', size: [1.75, 1.05, 0.5], pos: [0, 0.4, 0], note: 'arms' },
    { type: 'cylinder', size: [0.44, 0.6], pos: [0, 1.48, 0.04], bouncy: true, note: 'head: landing here bounces Pip' },
    { type: 'box', size: [1.7, 0.1, 0.5], pos: [0, 1.4, 0], bouncy: true, note: 'tops of the shoulders, also bouncy' },
  ],
  magpie: [
    { type: 'cylinder', size: [0.29, 1.1], note: 'legs, tunic and cloak (the tail and sleeve feathers are walk-through)' },
    { type: 'cylinder', size: [0.33, 0.58], pos: [0, 1.08, 0], bouncy: true, note: 'hooded head: landing here bounces Pip' },
  ],
  plinky: [
    { type: 'cylinder', size: [0.34, 0.86], pos: [0, 0.17, 0.02], note: 'body (floats 17 cm up; the tail end is walk-through)' },
    { type: 'cylinder', size: [0.38, 0.54], pos: [0, 1.02, 0.02], bouncy: true, note: 'round head: landing here bounces Pip' },
    { type: 'box', size: [0.75, 0.42, 0.14], pos: [0.05, 0.52, 0.36], note: 'banjo' },
  ],
};
export default {
  id: 'rpg_companion_recruit', label: 'Companion', family: 'People',
  blurb: 'Sir Bramble keeps his grey helmet with the orange crest, white beard, grey armour, orange cape and cane, but is now a barrel-shaped old knight on thin legs: his armour is strapped on over a belly it no longer fits, his visor keeps falling shut, and his cane is the lance he used to joust with. Tumble the snow-beast, Magpie the map thief and Plinky the banjo ghost are also here, each with their own body.',
  build: (o = {}) => (WHO[o.who] || bramble)(o),
  anims: ['idle', 'talk', 'join', 'walk', 'run', 'attack', 'hurt', 'tired', 'bounced'],
  animate(g, t, { anim = 'idle' } = {}) { const M = g.userData.model; return M.pose(M, t, anim); },
  hitbox: (o = {}) => HIT[o.who] || HIT.bramble,
  variants: [{ label: 'Sir Bramble, retired knight', opts: { who: 'bramble' } }, { label: 'Tumble, rugby yeti', opts: { who: 'tumble' }, old: 'none' }, { label: 'Magpie, map thief', opts: { who: 'magpie' }, old: 'none' }, { label: 'Plinky, banjo ghost', opts: { who: 'plinky' }, old: 'none' }],
  bounce: 'Bramble: his armour bulges out, his shoulder plates jump, his plume squashes and springs back and his visor claps shut until he shakes it open. Tumble squashes like a cushion and grins, Magpie\'s hood and beak wobble and the feathers fly out, Plinky flattens, stretches and twangs a wild chord.',
  notes: 'Choose the person with opts.who: bramble (old id retired_knight), tumble (rugby_yeti), magpie (map_thief), plinky (banjo_ghost). Start each animation from t = 0 when it begins: Bramble\'s idle lasts 9 s, join 3.4 s, attack 1.7 s (the lance lands at 0.63 s), hurt 1.8 s; Tumble\'s idle 7 s, attack 1.8 s (lands at 0.82 s), hurt 1.6 s; Magpie\'s idle 8 s, join 2.6 s, attack 1.4 s (lands at 0.48 s), hurt 1.5 s; Plinky\'s join 2.4 s, attack 1.5 s (chord at 0.5 s), hurt 1.4 s. All bounces last 1.6 s. The attacks lunge 0.2 to 0.55 m forward and come back; the game should not add its own lunge on top. Joints worth driving: "head" to look at Pip; Bramble\'s "visor" (0 shut, -0.9 open), "lance", "plume", "beard", "cape"; Tumble\'s "jaw" and "ball"; Magpie\'s "scroll" and "tail"; Plinky\'s "banjo" and the two notes "note1" and "note2". Bramble\'s cane and the loose cloth are walk-through on purpose.',
};
