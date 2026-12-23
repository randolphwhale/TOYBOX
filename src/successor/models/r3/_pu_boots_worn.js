// THE ZOOM BOOTS ON PIP: wearBoots(pip), and the zoom kick that plays at his feet at zoom speed. The pickup is pu_boots.js; its colours,
// its painted sole and its cuff are used here, the form is made for Pip: short leg, big toe, thick sole.
// Lengths are in Pip's own units (times 1.25 = metres), sole on y = 0, his leg on x = z = 0, +Z the toe, +X the outside.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { RED, YELLOW, SHADE, bootMap } from './pu_boots.js'; // the two files import each other: use these only inside functions
const { V3, THREE, sstep, mix, clamp, TAU } = K;
const C = (h) => new THREE.Color(h), bump = (x, w) => Math.exp(-((x / w) ** 2));

export const LIFT = 0.05;      // the thick sole raises him by this much
const ANKLE = 0.115 + LIFT;     // height of his ankle joint above the sole

// ---------- the leather. Rings that lean: [heel z, heel y, toe z, toe y, half width at the heel, at the ball, squareness, shift outward]
const HALF = [0, 0.05, 0.1, 0.152, 0.175, 0.262, 0.326, 0.366, 0.404, 0.45, 0.5], RIM = [...HALF, ...HALF.slice(1, -1).reverse().map((a) => 1 - a)], AROUND = [...RIM, 1];
const UPPER = [
  [-0.134, 0.074, 0.282, 0.080, 0.102, 0.136, 2.4, 0.018],
  [-0.145, 0.102, 0.303, 0.106, 0.109, 0.148, 2.4, 0.018],
  [-0.146, 0.128, 0.302, 0.134, 0.110, 0.149, 2.35, 0.018],
  [-0.143, 0.155, 0.280, 0.161, 0.110, 0.142, 2.3, 0.016],
  [-0.139, 0.182, 0.222, 0.182, 0.110, 0.127, 2.3, 0.013],
  [-0.134, 0.207, 0.142, 0.200, 0.109, 0.114, 2.2, 0.011],
  [-0.133, 0.230, 0.115, 0.223, 0.112, 0.113, 2.1, 0.009],
  [-0.134, 0.258, 0.113, 0.250, 0.112, 0.113, 2.0, 0.009],
];
export function ringAt([zb, yb, zf, yf, wb, wf, e, cx = 0], u, o = 0) {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e), k = (c * r + 1) / 2;
  return V3(cx * sstep(0, 0.6, k) + cx * 0.3 + s * r * (mix(wb, wf, sstep(0.15, 0.75, k)) + o), mix(yb, yf, k), (zb + zf) / 2 + c * r * ((zf - zb) / 2 + o));
}
const VS = (() => { const l = [0]; for (let i = 1; i < UPPER.length; i++) { const a = UPPER[i - 1], b = UPPER[i]; l.push(l[i - 1] + (Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.hypot(a[2] - b[2], a[3] - b[3])) / 2); } return l.map((x) => x / l.at(-1)); })();
const rowAt = (v) => { let i = 0; while (i < VS.length - 2 && v > VS[i + 1]) i++; return [i, (v - VS[i]) / (VS[i + 1] - VS[i])]; };
const smoothAt = (u, v) => { const [i, t] = rowAt(v), R = UPPER; return ringAt(R[i].map((_, k) => K.cr((R[i - 1] || R[i])[k], R[i][k], R[i + 1][k], (R[i + 2] || R[i + 1])[k], t)), u); };
const facetAt = (u, v) => { const [i, t] = rowAt(v); let k = 0; while (k < RIM.length - 1 && u > (RIM[k + 1] ?? 1)) k++; const a0 = RIM[k], b0 = RIM[k + 1] ?? 1, f = (u - a0) / (b0 - a0), [A, B, E, D] = [[i, a0], [i, b0 % 1], [i + 1, a0], [i + 1, b0 % 1]].map(([j, w]) => ringAt(UPPER[j], w)); return f > t ? A.clone().addScaledVector(B.clone().sub(A), f).addScaledVector(D.sub(B), t) : A.clone().addScaledVector(E.clone().sub(A), t).addScaledVector(D.sub(E), f); };

// rings of points -> skin. rows: [[point, u, v], ...], one point more than there are sides, so the texture can close
function skin(rows, deg) {
  const P = [], T = [], I = [], n = rows[0].length;
  for (const r of rows) for (const [p, u, v] of r) { P.push(p.x, p.y, p.z); T.push(u, v); }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; I.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  return deg ? K.crease(g, deg) : K.smooth(g);
}

// ---------- the painted texture, 256 px: sole, cuff and tread are the pickup's own, leather and bolt are painted for this form
const PX = 256, MAP = { upper: [0, 0, 256, 124], sole: [0, 126, 256, 34], cuff: [0, 162, 256, 40], tread: [0, 204, 124, 52], bolt: [128, 204, 128, 52] };
const inMap = ([x, y, w, h], u, v) => [(x + 0.5 + u * (w - 1)) / PX, 1 - (y + h - 0.5 - v * (h - 1)) / PX];
// the bolt: [z, y]. Wide and short, so it reads from the game camera
const BOLT = [[-0.018, 0.248], [0.064, 0.248], [0.034, 0.186], [0.088, 0.186], [-0.062, 0.088], [-0.028, 0.152], [-0.084, 0.152]];
function boltGap(B, z, y) { let d = 9, inside = false; for (let i = 0, j = B.length - 1; i < B.length; j = i++) { const [ax, ay] = B[j], [bx, by] = B[i], t = clamp(((z - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); d = Math.min(d, Math.hypot(z - ax - t * (bx - ax), y - ay - t * (by - ay))); if ((ay > y) !== (by > y) && z < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside; } return inside ? -d : d; }
const BZ = [-0.09, 0.096], BY = [0.084, 0.252];
function paintUpper(g) {
  const [X, Y, W, H] = MAP.upper, im = g.createImageData(W, H), c = C(RED), L = C(SHADE.redLight), D = C(SHADE.redDark), E = C(SHADE.redDeep), G = C(SHADE.redShine), q = C(RED), a = V3(), b = V3(), B = BOLT, top = 0.250;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / (W - 1), v = 1 - j / (H - 1), p = facetAt(u, v), e = 0.006;
    a.copy(smoothAt((u + e) % 1, v)).sub(smoothAt((u - e + 1) % 1, v)); b.copy(smoothAt(u % 1, Math.min(1, v + e))).sub(smoothAt(u % 1, Math.max(0, v - e))); const n = b.cross(a).normalize(); if (n.x * p.x < 0 && Math.abs(p.x) > 0.03) n.negate();
    const lo = Math.max(0, p.y - 0.082), hi = Math.min(0, p.y - top + 0.012);
    let dark = 0.8 * bump(lo, 0.028) + 0.85 * bump(hi, 0.016), deep = 0.55 * bump(lo, 0.008) + 0.6 * bump(hi, 0.008), light = 0;
    dark += 0.35 * clamp(-n.y + 0.1, 0, 1); light += 0.5 * sstep(0.35, 1, n.y) * sstep(0.02, 0.12, p.z);
    const cap = p.z - (0.152 + 0.3 * (0.13 - p.y)); light += 0.8 * bump(cap - 0.007, 0.005); deep += 0.8 * bump(cap + 0.002, 0.0045); dark += 0.5 * (cap < 0 ? bump(cap, 0.02) : 0);      // toe cap
    if (p.z < -0.05) { const s = Math.abs(p.x - 0.002) - 0.030; light += 0.6 * bump(s + 0.007, 0.0045); deep += 0.75 * bump(s - 0.002, 0.0045); dark += 0.35 * (s > 0 ? bump(s, 0.018) : 0); }  // back stay
    if (p.x > 0.05) { const d = boltGap(B, p.z, p.y - 0.004); dark += 0.6 * bump(Math.max(0, d), 0.014); deep += 0.45 * bump(Math.max(0, d), 0.005); }
    const shine = 0.8 * sstep(-0.03, 0.05, 0.12 * Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.115) ** 2)) - Math.abs(n.y - 0.70)) * sstep(0.17, 0.19, p.z);
    q.copy(c).lerp(L, clamp(light, 0, 1)).lerp(G, shine).lerp(D, clamp(dark, 0, 1)).lerp(E, clamp(deep, 0, 0.9)).convertLinearToSRGB();
    im.data.set([q.r * 255, q.g * 255, q.b * 255, 255], (j * W + i) * 4);
  }
  g.putImageData(im, X, Y);
}
function paintBolt(g) {
  const [X, Y, W, H] = MAP.bolt, im = g.createImageData(W, H), c = C(YELLOW), L = C(SHADE.yellowLight), D = C(SHADE.yellowDark), E = C(SHADE.yellowDark).lerp(C(SHADE.yellowDeep), 0.15), q = C(YELLOW), B = BOLT, [y0, y1] = BY;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = mix(y0, y1, i / (W - 1)), z = mix(BZ[1], BZ[0], j / (H - 1)), d = Math.max(0, -boltGap(B, z, y));
    q.copy(c).lerp(L, 0.4 * sstep(0.15, 0.2, y)).lerp(D, 0.5 * sstep(0.14, 0.09, y)).lerp(L, 0.95 * bump(d, 0.0055)); if (j > H - 6 && i < 6) q.copy(E); q.convertLinearToSRGB(); im.data.set([q.r * 255, q.g * 255, q.b * 255, 255], (j * W + i) * 4);
  }
  g.putImageData(im, X, Y);
}
const paintWorn = (g) => { g.drawImage(bootMap().image, 0, 0); paintUpper(g); paintBolt(g); };

// ---------- the parts
const upperGeo = () => skin(UPPER.map((r, j) => AROUND.map((u) => [ringAt(r, u % 1), ...inMap(MAP.upper, u, VS[j])])));
const LINE = [-0.134, 0, 0.282, 0, 0.102, 0.136, 2.4, 0.018];
const floorAt = (z) => (z < -0.075 ? 0 : mix(0.020, 0, sstep(-0.065, 0.03, z))) + 0.028 * clamp((z - 0.03) / 0.28, 0, 1) ** 2, topAt = (z) => 0.082 + 0.012 * sstep(0.08, 0.3, z);
function soleGeo() {
  const prof = [[0.010, 0, 0, 0], [0.015, 0.018, 0, 0.27], [0.021, 0.021, 0, 0.30], [0.024, 0, -0.018, 0.76], [0.016, 0, 0, 0.86], [-0.010, 0, 0.003, 1]];
  const rows = prof.map(([o, up, dn, v], j) => AROUND.map((u) => { const p = ringAt(LINE, u % 1, o), q = ringAt(LINE, u % 1); p.y = j < 3 ? floorAt(q.z) + up : topAt(q.z) + dn; return [p, ...inMap(MAP.sole, u, v)]; }));
  const n = HALF.length, N = RIM.length, L = rows[0].map((q) => q[0]), P = [], T = [], I = [];
  for (let i = 0; i < n; i++) for (const p of [L[i], L[(N - i) % N]]) { P.push(p.x, p.y, p.z); T.push(...inMap(MAP.tread, clamp((p.z + 0.16) / 0.48, 0, 1), clamp(p.x / 0.32 + 0.45, 0, 1))); }
  for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); b.setIndex(I);
  return K.merge([skin(rows, 46), K.crease(b, 20)]);
}
function cuffGeo() {
  const A = [0, 0.065, 0.13, 0.195, 0.26, 0.325, 0.385, 0.45, 0.5, 0.55, 0.615, 0.675, 0.74, 0.805, 0.87, 0.935, 1], y = 0.257, SLOPE = 0.13; // the rim is higher on the outside, so it clears his shorts between the legs and behind
  const row = [-0.129, 0, 0.110, 0, 0.108, 0.109, 2, 0.013], mz = -0.009;
  const prof = [[-0.004, -0.022, 0], [0.018, -0.029, 0.12], [0.026, -0.017, 0.2], [0.020, 0.028, 0.5], [0.011, 0.040, 0.58], [-0.005, 0.040, 0.65], [-0.012, 0.031, 0.70], [-0.030, -0.014, 1]];
  return skin(prof.map(([o, h, v]) => A.map((u) => { const p = ringAt(row, u % 1, o), f = clamp((h + 0.025) / 0.06, 0, 1); p.y = y + h + p.x * SLOPE * (0.4 + 0.6 * f) - (p.z - mz) * mix(0.02, 0.03, f) + (u === 0.5 && h < 0 && v < 0.5 ? 0.022 : 0); return [p, ...inMap(MAP.cuff, u, v)]; })), 48);
}
function boltGeo(on, thick = 0.015) {
  const m = new THREE.Mesh(on, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), N = on.attributes.normal, [y0, y1] = BY; m.updateMatrixWorld(true);
  const lay = ([z, y]) => { rc.set(V3(0, y, z), V3(1, 0, 0)); const h = rc.intersectObject(m)[0], f = h.face, w = THREE.Triangle.getBarycoord(h.point, ...[f.a, f.b, f.c].map((i) => V3().fromBufferAttribute(on.attributes.position, i)), V3()); return [h.point, V3().addScaledVector(V3().fromBufferAttribute(N, f.a), w.x).addScaledVector(V3().fromBufferAttribute(N, f.b), w.y).addScaledVector(V3().fromBufferAttribute(N, f.c), w.z).normalize()]; };
  const mid = (a, b, t = 0.5) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], [A, B, D, E, F, G, H] = BOLT, BD = mid(B, D), AH = mid(A, H, 0.4), EF = mid(E, F, 0.36), EF2 = mid(E, F, 0.68), GF = mid(G, F, 0.4);
  const rim = [A, B, BD, D, E, EF, EF2, F, GF, G, H, AH], c1 = mid(D, H, 0.5), P = [], NN = [], T = [], uvOf = (z, y) => inMap(MAP.bolt, (y - y0) / (y1 - y0), (z - BZ[0]) / (BZ[1] - BZ[0]));
  const put = (q, lift, out, u) => { const [p, n] = lay(q); p.addScaledVector(n, lift); P.push(p.x, p.y, p.z); const k = out || n; NN.push(k.x, k.y, k.z); T.push(...u); };
  for (const t of [[A, B, BD], [A, BD, AH], [AH, BD, c1], [BD, D, c1], [AH, c1, H], [H, c1, G], [G, c1, EF], [c1, D, EF], [D, E, EF], [G, EF, GF], [GF, EF, EF2], [GF, EF2, F]]) t.forEach((q) => put(q, thick, null, uvOf(...q)));
  const side = [129 / PX, 1 - 253 / PX];
  rim.forEach((q, i) => { const w = rim[(i + 1) % rim.length], n = lay(mid(q, w))[1], e = lay(w)[0].sub(lay(q)[0]).normalize(), o = e.cross(n).normalize(), f = (r, l) => put(r, l, o, side); f(q, -0.006); f(w, -0.006); f(w, thick); f(q, -0.006); f(w, thick); f(q, thick); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return K.weld(g);
}

// ---------- how it bends. Bones for one boot: foot, cuff (turns with the toe, stays on the shin), shin, leg
const bendAt = (x, y, z) => sstep(ANKLE - 0.02, 0.248, y - 0.35 * Math.max(0, z - 0.06));
function weigh(g, b, how) {
  const P = g.attributes.position, si = [], sw = [];
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), w = how(P.getX(i), y, P.getZ(i)); si.push(b, b + 1, b + 2, b + 3); sw.push(...w); }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g;
}
const onLeather = (x, y, z) => { const q = bendAt(x, y, z); return [1 - q, q, 0, 0]; }, onFoot = () => [1, 0, 0, 0];
const onCuff = () => [0, 1, 0, 0];
// a bone on the shin that moves by itself, whoever poses him: it turns with the toe, and slides down a little when the leg swings far
// back, so the rim never comes out through the seat of his shorts
function cuffBone(foot, shin, leg) { const b = new THREE.Bone(), y = foot.position.y; b.name = 'cuff'; b.updateMatrix = function () { this.position.set(0, y - 0.024 * sstep(0.35, 0.9, leg.rotation.x + shin.rotation.x), 0); this.rotation.set(foot.rotation.x * 0.2, foot.rotation.y, 0); THREE.Object3D.prototype.updateMatrix.call(this); }; return b; }

let MATS;
// wearBoots(pip): hides his own boots, raises him by the thicker sole, adds one skinned mesh for the pair. Call before the first pose().
// mesh.userData.takeOff() undoes all of it
export function wearBoots(pip) {
  if (!MATS) { const map = K.paint(PX, PX, paintWorn); MATS = [K.mat('#ffffff', { finish: 'satin', map, spec: 0, env: 0.04, rim: 0.05, emissive: '#6a0840', glow: 0.12, glowMap: false }), K.mat('#ffffff', { finish: 'matte', map, spec: 0.04, emissive: '#ff9a50', glow: 0.13 })]; }
  const J = pip.rig.J, D = pip.D, bones = [], own = [], cuffs = [], parts = [[], []], up = upperGeo(), src = [[0, up, onLeather], [1, soleGeo(), onFoot], [1, cuffGeo(), onCuff], [1, boltGeo(up), onLeather]];
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    for (const c of J['foot' + k].children) if (c.isMesh && c.visible) { c.visible = false; own.push(c); }
    const cuff = cuffBone(J['foot' + k], J['shin' + k], J['leg' + k]), b = bones.length; J['shin' + k].add(cuff); cuffs.push(cuff); bones.push(J['foot' + k], cuff, J['shin' + k], J['leg' + k]);
    for (const [m, g0, how] of src) parts[m].push(weigh(s < 0 ? K.mirrorX(g0) : g0.clone(), b, how).translate(s * D.hipX, -LIFT, 0));
  }
  const [A, B] = parts.map((l) => K.merge(l)), g = K.merge([A, B]); g.addGroup(0, A.index.count, 0); g.addGroup(A.index.count, B.index.count, 1);
  const m = new THREE.SkinnedMesh(g, MATS); m.name = 'zoomBoots'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  pip.rig.root.add(m); pip.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones), m.matrixWorld); D.hip += LIFT;
  m.userData.takeOff = () => { if (!m.parent) return; m.removeFromParent(); for (const b of cuffs) b.removeFromParent(); for (const c of own) c.visible = true; D.hip -= LIFT; m.geometry.dispose(); m.skeleton.dispose(); }; return m;
}
// ---------- soles on the ground. The points of the sole that can touch the floor, seen from the ankle joint
let LOW; const tmp = V3(), low = () => (LOW ??= RIM.flatMap((u) => { const p = ringAt(LINE, u, 0.015), q = ringAt(LINE, u); return [V3(p.x, floorAt(q.z) - ANKLE, p.z), V3(p.x, floorAt(q.z) + 0.02 - ANKLE, p.z)]; }));
// Call after every pose while he is on the ground: lifts him by whatever a sole would sink into the floor
export function keepUp(pip) {
  pip.root.position.y = 0; pip.root.updateMatrixWorld(true); let y = 0;
  for (const k of ['L', 'R']) for (const q of low()) y = Math.min(y, tmp.set(k === 'L' ? -q.x : q.x, q.y, q.z).applyMatrix4(pip.rig.J['foot' + k].matrixWorld).y);
  pip.root.position.y = -y; pip.root.updateMatrixWorld(true);
}
// The zoom run: his own run from pose(), with new legs. Each sole lands flat, stays on the ground while it carries him, rolls over the
// toe, kicks up behind and swings through clear of the floor. One stride is TAU of `w`; STEP is the part of it a sole is down
const STEP = 0.42, LAG = 2.39, KEYS = [ // the swing: [time, ankle z, ankle y above what the sole needs, pitch (toe down)]
  [STEP, -0.105, 0, 0.80], [0.54, -0.215, 0.04, 1.10], [0.66, -0.17, 0.032, 0.62], [0.79, 0.00, 0.032, 0.16], [0.92, 0.150, 0.030, -0.16], [1, 0.135, 0, -0.06]];
const soleUnder = (p) => { let y = 9; for (const q of low()) y = Math.min(y, q.y * Math.cos(p) - q.z * Math.sin(p)); return -y; };
function ankleAt(u) { // [z, y, pitch]
  if (u < STEP) { const k = u / STEP, p = mix(-0.06, 0, sstep(0, 0.15, k)) + 0.80 * sstep(0.42, 1.05, k) / sstep(0.42, 1.05, 1), roll = 0.24 * (1 - Math.cos(p)) + 0.14 * Math.sin(p); return [mix(0.135, -0.155, k) + roll * 0.55, soleUnder(p), p]; }
  let i = 0; while (i < KEYS.length - 2 && u > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], t = (u - a[0]) / (b[0] - a[0]), at = (k) => K.cr((KEYS[i - 1] || a)[k], a[k], b[k], (KEYS[i + 2] || b)[k], t), p = at(3); return [at(1), soleUnder(p) + Math.max(0, at(2)), p];
}
const strideOf = (w, k) => { const u = (w - LAG) / TAU + (k === 'R' ? 0.5 : 0); return u - Math.floor(u); };
export function zoomRun(pip, w) {
  const J = pip.rig.J, D = pip.D, uL = strideOf(w, 'L'), a = D.t1, b = J.footL.position.y * -1; J.hips.position.y = D.hip - 0.010 + 0.020 * Math.cos((uL - 0.46) * 2 * TAU); J.hips.rotation.x = 0.2; J.hips.rotation.z *= 0.5; pip.rig.root.position.y = 0; J.hips.updateMatrix();
  const inv = J.hips.matrix.clone().invert();
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const [z, y, p] = ankleAt(strideOf(w, k)), q = tmp.set(s * D.hipX, y, z).applyMatrix4(inv), d = clamp(Math.hypot(q.y, q.z), 0.04, a + b - 0.0005), knee = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), hip = Math.atan2(-q.z, -q.y) - Math.asin(clamp(b * Math.sin(knee) / d, -1, 1));
    J['leg' + k].rotation.set(hip, 0, s * 0.03); J['shin' + k].rotation.x = knee; J['foot' + k].rotation.set(p - J.hips.rotation.x - hip - knee, 0, 0);
  }
  pip.root.updateMatrixWorld(true);
}

// ---------- the zoom kick: at each push-off a low cream crescent snaps open on the ground and one yellow bolt shoots out behind it.
// One mesh, one draw. zoomKick() returns the mesh; mesh.userData.play(age, side) poses it: age 0 to 1 over KICK seconds, side -1 or 1
export const KICK = 0.17;
function kickGeo() {
  const P = [], N = [], CO = [], SI = [], face = (l, c, b) => { const n = l[1].clone().sub(l[0]).cross(l[2].clone().sub(l[0])).normalize(); for (let i = 1; i < l.length - 1; i++) for (const k of [0, i, i + 1]) { P.push(...l[k].toArray()); N.push(n.x, n.y, n.z); const q = C(Array.isArray(c) ? c[k] : c); CO.push(q.r, q.g, q.b); SI.push(b, 0, 0, 0); } };
  // the crescent: a wedge bent round the heel, open to the front, thick and high at the back, pointed at both ends
  const n = 12, at = (i) => { const a = (i / n - 0.5) * 3.5, w = Math.pow(Math.cos(a / 3.5 * Math.PI), 0.8), R = 0.30, d = V3(Math.sin(a), 0, -Math.cos(a)), o = (r, y) => d.clone().multiplyScalar(r).setY(y); return [o(R - 0.02 - 0.075 * w, 0.004), o(R + 0.085 * w, 0.004 + 0.13 * w), o(R + 0.02, 0.004)]; };
  for (let i = 0; i < n; i++) { const [a, b, c] = at(i), [d, e, f] = at(i + 1); face([a, d, e, b], [SHADE.yellowLight, SHADE.yellowLight, '#fffdf2', '#fffdf2'], 0); face([b, e, f, c], ['#fffdf2', '#fffdf2', YELLOW, YELLOW], 0); face([c, f, d, a], SHADE.whiteDark, 0); }
  // the bolt: the boot's own shape, point first, lying back along the ground
  const B = [[0.055, 0], [-0.055, 0], [-0.030, -0.20], [-0.100, -0.20], [0.045, -0.56], [0.018, -0.30], [0.100, -0.30]].map(([x, z]) => [x, z]), T = 0.034, top = B.map(([x, z]) => V3(x, T, z)), bot = B.map(([x, z]) => V3(x, -T, z)), ix = [[0, 1, 2], [0, 2, 6], [6, 2, 5], [2, 3, 5], [3, 4, 5]];
  const hue = (i) => (B[i][1] < -0.4 ? YELLOW : SHADE.yellowLight);
  for (const l of ix) { const up = V3().subVectors(top[l[1]], top[l[0]]).cross(V3().subVectors(top[l[2]], top[l[0]])).y > 0, m = up ? l : [l[0], l[2], l[1]]; face(m.map((i) => top[i]), m.map(hue), 1); const d = [m[0], m[2], m[1]]; face(d.map((i) => bot[i]), d.map(hue), 1); }
  B.forEach((_, i) => { const j = (i + 1) % B.length; face([top[i], bot[i], bot[j], top[j]], SHADE.yellowDark, 1); });
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('color', F(CO, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', F(SI.map((_, i) => (i % 4 ? 0 : 1)), 4)); return g;
}
export function zoomKick() {
  const m = new THREE.SkinnedMesh(kickGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })), wave = new THREE.Bone(), dart = new THREE.Bone(); m.name = 'zoomKick'; m.frustumCulled = false; m.add(wave, dart); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton([wave, dart])); m.visible = false;
  m.userData.play = (a, side = 1) => {
    m.visible = a >= 0 && a < 1; if (!m.visible) return;
    const out = 1 - (1 - a) ** 3, shut = 1 - sstep(0.45, 1, a);                       // quick out, then it thins away to nothing
    wave.scale.set(0.55 + 0.6 * out, Math.max(0.02, 1.25 * Math.min(1, a * 5 + 0.3) * shut), 0.55 + 0.6 * out); wave.position.z = -0.1 * out;
    dart.position.set(side * 0.03, 0.30, -0.16 - 0.5 * out); m.userData.side = side; dart.scale.set(Math.max(0.02, 1.15 * Math.min(1, a * 6 + 0.3) * shut), 1, (0.5 + 0.8 * out) * (1 - 0.6 * sstep(0.6, 1, a)));
  };
  // the bolt always turns its flat side to the camera, round its own length, so its shape is never lost edge-on
  const along = V3(0, Math.sin(-0.42), -Math.cos(0.42)), x = V3(), y = V3(), z = along.clone().negate(), M4 = new THREE.Matrix4();
  m.onBeforeRender = (_r, _s, cam) => { y.setFromMatrixPosition(cam.matrixWorld); m.worldToLocal(y).sub(dart.position); y.addScaledVector(along, -y.dot(along)).normalize(); x.crossVectors(y, z); dart.quaternion.setFromRotationMatrix(M4.makeBasis(x, y, z)); dart.rotateZ(0.35 * (m.userData.side || 1)); dart.updateMatrixWorld(true); m.skeleton.update(); };
  return m;
}
const RUN = 17;
export function buildWorn(run) { const pip = makePip(), g = new THREE.Group(); wearBoots(pip); g.add(pip.root); g.userData.pip = pip; if (run) { pip.rig.F.runSpeed = RUN; g.add(g.userData.kick = zoomKick()); } return g; }
// in the view he runs on the spot, so the kick is carried backwards instead. The game leaves it where the foot pushed off
const PUSH = STEP - 0.03, BACK = 3;
function kickAt(m, t) { const n = ((t * RUN - LAG) / TAU - PUSH) * 2, i = Math.floor(n), age = (n - i) * Math.PI / RUN, side = i % 2 ? 1 : -1; m.position.set(side * 0.18, 0, -0.1 - BACK * age); m.userData.play(age / KICK, side); }
export function wornViews() { // called while the two files are still loading, so it uses nothing from the top level
  const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }];
  return [
    { label: 'Worn, standing', build: () => buildWorn(false), animate: (g, t, { dt }) => { g.userData.pip.pose(t, 'stand', dt); keepUp(g.userData.pip); }, anims: ['stand'], hitbox: PIP_BOX },
    { label: 'Worn, running', build: () => buildWorn(true), animate: (g, t, { dt }) => { const p = g.userData.pip; p.pose(t, 'run', dt); zoomRun(p, t * RUN); keepUp(p); kickAt(g.userData.kick, t); }, anims: ['run'], hitbox: PIP_BOX },
  ];
}
