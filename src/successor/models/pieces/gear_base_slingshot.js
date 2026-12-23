// Slingshot and its pebble.
// Ideas weighed: (a) a forked branch that really grew that way: one fat stem that leans into its left prong while the right prong
// shoulders off it, a sawn twig and one leaf, teal cloth round the grip, red rubber wound round the tips; (b) a curled root, polished
// like a wishbone, with one long band through two holes; (c) a carved toy with a face in the fork. (a) reads fastest at 40 pixels
// and is the only one that looks found and then looked after, so (a) it is.
//
// Weapon space: metres, the origin is the middle of the grip, it shoots along +Z, the pouch is pulled toward -Z.
import * as K from '../kit.js';
import { makePip, PIP_SCALE } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;
const BARK = '#a5602c', PALE = '#f3d59c', TEAL = '#1db3a3', RED = '#ee3340', LEATHER = '#6b3040', LEAF = '#8fd42f';

// ---------- where things are
const TIP = { x: 0.168, y: 0.322, z: 0.012 };             // where the bands leave the prongs (left prong mirrored in x)
const REST_Z = -0.115, PULL = 0.265, REST_DROP = 0.045;      // pouch: hangs a little low at rest, comes up into line when pulled
export const DRAW = { restZ: REST_Z, fullZ: REST_Z - PULL, y: TIP.y, muzzle: [0, TIP.y, 0.06] };
// centre lines, [x, y, z, radius]
const STEM = [[0.012, -0.17, -0.012, 0.051], [0.004, -0.09, 0.0, 0.043], [0, 0.03, 0.002, 0.041], [-0.004, 0.115, 0.002, 0.047], [-0.012, 0.165, 0.002, 0.056]];
const LEFT = [[-0.012, 0.165, 0.002, 0.056], [-0.078, 0.206, 0.006, 0.047], [-0.133, 0.256, 0.01, 0.041], [-0.16, 0.312, 0.012, 0.037], [-0.176, 0.38, 0.012, 0.039]];
const RIGHT = [[-0.004, 0.15, 0.002, 0.05], [0.068, 0.193, 0.004, 0.041], [0.13, 0.238, 0.008, 0.039], [0.158, 0.302, 0.012, 0.035], [0.176, 0.38, 0.012, 0.037]];
const TWIG = [[0.105, 0.22, 0.012, 0.024], [0.152, 0.204, 0.032, 0.02], [0.2, 0.206, 0.045, 0.02]];
const v3 = (a) => V3(a[0], a[1], a[2]);

// ---------- a closed skin whose rings can be moved every frame (bands and pouch)
class Soft {
  constructor(rings, seg) {
    this.rings = rings; this.seg = seg; const n = (rings + 1) * seg + 2, idx = [];
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; idx.push(a, b, d, a, d, c); }
    for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; idx.push(n - 2, k, i, n - 1, rings * seg + i, rings * seg + k); }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(idx);
  }
  // fn(v 0..1, a 0..TAU, out) writes a point
  set(fn) {
    const { rings, seg, geo } = this, p = geo.attributes.position, q = this.q ??= V3(), c = this.c ??= V3();
    for (let j = 0; j <= rings; j++) { c.set(0, 0, 0); for (let i = 0; i < seg; i++) { fn(j / rings, i / seg * TAU, q); p.setXYZ(j * seg + i, q.x, q.y, q.z); c.add(q); } if (j === 0 || j === rings) { c.multiplyScalar(1 / seg); p.setXYZ(p.count - (j ? 1 : 2), c.x, c.y, c.z); } }
    if (this.flipped === undefined) { const ix = geo.index, A = V3(), B = V3(), C = V3(); let vol = 0; for (let i = 0; i < ix.count; i += 3) { A.fromBufferAttribute(p, ix.getX(i)); B.fromBufferAttribute(p, ix.getX(i + 1)); C.fromBufferAttribute(p, ix.getX(i + 2)); vol += A.dot(B.cross(C)); } this.flipped = vol < 0; if (vol < 0) K.flip(geo); }
    p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
}

// ---------- the branch
const barkMap = () => K.paint(64, 128, (g, w, h) => { // u: across the limb, v: along it. A few long hand-painted strokes
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (const [x, y0, y1, c, lw] of [[9, 24, 66, '#d9b795', 3], [20, 44, 100, '#c99f79', 3.5], [31, 22, 48, '#d9b795', 2.5], [40, 58, 98, '#fff3cf', 3], [46, 24, 70, '#c99f79', 3], [56, 66, 102, '#d9b795', 3], [29, 72, 102, '#fff3cf', 2.5]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (x % 3 - 1) * 3, (y0 + y1) / 2, x + 1, y1); g.stroke(); }
}, { wrap: true });
const ringMap = () => K.paint(64, 64, (g, w) => { // sawn wood: pale, one ring, a heart and a warm edge
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = BARK; g.fillRect(-32, -32, 64, 64); K.oval(g, 0, 0, 27, 27, PALE); K.oval(g, 1, 1, 17, 16, '#d79a52'); K.oval(g, 1, 1, 13.5, 12.5, PALE); K.oval(g, 1.5, 1, 5, 4.6, '#d79a52');
});
const LIMBS = [STEM, LEFT, RIGHT].map((l) => { const c = new THREE.CatmullRomCurve3(l.map(v3), false, 'centripetal'), P = c.getPoints(24); return P.map((p, i) => { const x = i / 24 * (l.length - 1), k = Math.min(l.length - 2, Math.floor(x)); return { p, r: mix(l[k][3], l[k + 1][3], x - k), s: i / 24 * c.getLength() }; }); });
const dense = (l) => l.filter((_, i) => i % 3 === 0).map((q) => [q.p.x, q.p.y, q.p.z, q.r]);
const saw = (l) => { const a = v3(l.at(-2)), b = v3(l.at(-1)); return { p: b, d: b.clone().sub(a).normalize(), r: l.at(-1)[3] }; };
const ENDS = [saw(LEFT), saw(RIGHT), saw(TWIG), saw([STEM[1], STEM[0]])];
const KNOT = { p: V3(-0.034, 0.178, 0), d: V3(-0.22, 0.12, 1).normalize(), r: 0.022 }; // z is found on the finished bark
function branchGeo() {
  const cut = ({ p, d, r }) => { const o = p.clone().addScaledVector(d, 0.1), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(K.Y, d)); return { t: 'box', p: o.toArray(), s: [r * 3.2, 0.2, r * 3.2], round: 0.004, rot: [e.x, e.y, e.z], cut: true, k: 0.008 }; };
  const longer = (l) => { const q = l.map((a) => [...a]), a = v3(q.at(-2)), b = v3(q.at(-1)), d = b.clone().sub(a).normalize().multiplyScalar(0.05); q.push([b.x + d.x, b.y + d.y, b.z + d.z, q.at(-1)[3]]); return q; };
  const ext = (l, src) => { const e = longer(src).at(-1); return [...l, e]; };
  const stem = dense(LIMBS[0]), s0 = saw([STEM[1], STEM[0]]); stem.unshift([...s0.p.clone().addScaledVector(s0.d, 0.05).toArray(), 0.054]);
  const g = K.sculpt([
    { t: 'path', pts: stem, k: 0.02 },
    { t: 'path', pts: ext(dense(LIMBS[1]), LEFT), k: 0.035 },
    { t: 'path', pts: ext(dense(LIMBS[2]), RIGHT), k: 0.05 },
    { t: 'ball', p: [-0.004, 0.165, 0.002], r: [0.064, 0.05, 0.053], k: 0.04 },
    { t: 'path', pts: longer(TWIG), k: 0.03 },
    { t: 'limb', a: [-0.024, 0.168, 0.03], b: [-0.034, 0.174, 0.052], r: [0.03, 0.024], k: 0.025 }, // the knot: a twig sawn off long ago
    ...ENDS.map(cut),
  ], { res: 21, k: 0.03, pad: 0.01 });
  // grain follows each limb: u from the side offset, v along it. Every triangle belongs to one limb, so nothing smears at the fork
  { const p = g.attributes.position, a = V3(), b = V3(); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); for (const { p: o, d, r } of ENDS) { b.copy(a).sub(o); const h = b.dot(d); b.addScaledVector(d, -h); const l = b.length(); if (h > -0.036 && l < r * 1.4 && l > r * 0.84) a.addScaledVector(b, (r * 0.84 / l - 1) * sstep(-0.036, -0.02, h)); } p.setXYZ(i, a.x, a.y, a.z); } }
  const out = g.toNonIndexed(), P = out.attributes.position, uv = out.attributes.uv, q = V3(), sd = V3(), T = V3();
  for (let i = 0; i < P.count; i += 3) {
    q.set(0, 0, 0); for (let c = 0; c < 3; c++) q.add(sd.fromBufferAttribute(P, i + c)); q.divideScalar(3); let l = LIMBS[0], bd = 9; for (const m of LIMBS) for (const c of m) { const d = c.p.distanceTo(q) / c.r; if (d < bd) { bd = d; l = m; } }
    for (let c = 0; c < 3; c++) { q.fromBufferAttribute(P, i + c); let k = 0; bd = 9; l.forEach((m, n) => { const d = m.p.distanceTo(q); if (d < bd) { bd = d; k = n; } }); T.copy(l[Math.min(24, k + 1)].p).sub(l[Math.max(0, k - 1)].p).normalize(); sd.set(T.y, -T.x, 0).normalize(); q.sub(l[k].p); uv.setXY(i + c, 0.5 + q.dot(sd) / l[k].r * 0.42, (l[k].s + (l === LIMBS[0] ? -l[24].s : 0) + q.dot(T)) * 2.4); }
  }
  return K.tint(K.weld(out), (x, y, z, nx, ny) => { // darker at the foot and in the crotch, warmer and lighter up the prongs
    const k = mix(0.72, 1, sstep(-0.17, 0.05, y)) * mix(0.94, 1.1, sstep(0.17, 0.36, y)) * (ny < -0.3 ? 0.9 : 1), m = k; return [m, m * mix(0.95, 1.03, sstep(0, 0.33, y)), m * 0.98]; });
}
function endsGeo(branch) {
  const bm = new THREE.Mesh(branch, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); bm.updateMatrixWorld(true); const hit = new THREE.Raycaster(KNOT.p.clone().addScaledVector(KNOT.d, 0.3), KNOT.d.clone().negate()).intersectObject(bm, false)[0], knot = { ...KNOT, p: (hit ? hit.point : KNOT.p.clone().setZ(0.07)).addScaledVector(KNOT.d, 0.009) }; // sawn ends: a bark collar with a rolled lip and a slightly domed pale face, so every cut is a clean round edge
  return K.merge([...ENDS, knot].map(({ p, d, r }) => {
    const R = r * 1.05, b = Math.min(0.008, r * 0.22), f = R - b * 0.9, seg = r < 0.03 ? 9 : 12, collar = K.lathe([[r * 0.8, -0.02], [R, -0.018], [R, -b * 0.2], [f, b * 0.5]], { seg, smoothing: 1 }), face = K.lathe([[f, b * 0.5], [0, b * 0.9]], { seg, smoothing: 1 });
    collar.attributes.uv.array.fill(0.02); const P = face.attributes.position, u = face.attributes.uv; for (let i = 0; i < P.count; i++) u.setXY(i, 0.5 + P.getX(i) / f * 0.41, 0.5 + P.getZ(i) / f * 0.41);
    const g = K.merge([K.smooth(collar), K.weld(K.smooth(face))]); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(K.Y, d)); g.translate(p.x, p.y, p.z); return g;
  }));
}
const dye = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(g, (...a) => { const k = fn(...a); return [q.r * k, q.g * k, q.b * k]; }); };

// cloth wound up the grip: one strip, each turn lapping over the last, tucked and knotted at the front
function wrapGeo(branch) {
  const bm = new THREE.Mesh(branch, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(); bm.updateMatrixWorld(true);
  const bark = (p, a) => { const d = V3(Math.sin(a), 0, Math.cos(a)); rc.set(p.clone().addScaledVector(d, 0.2), d.negate()); const h = rc.intersectObject(bm, false)[0]; return h ? 0.2 - h.distance : 0.045; };
  const c = new THREE.CatmullRomCurve3(STEM.map(v3), false, 'centripetal'), y0 = -0.102, y1 = 0.1, turns = 4, seg = 9, rings = 17;
  const at = (y) => { let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; c.getPoint(m).y < y ? (lo = m) : (hi = m); } return c.getPoint(lo); };
  const g = K.skinGrid(seg, rings, (u, v) => { const j = Math.round(v * rings), w = clamp((j - 1) / (rings - 2), 0, 1), y = mix(y0, y1, w), p = at(y), a = u * TAU, f = (((w * turns - u) % 1) + 1) % 1, lap = 0.0065 + 0.0085 * Math.pow(Math.sin(Math.PI * Math.pow(f, 0.7)), 0.7), r = bark(p, a) + (j === 0 || j === rings ? -0.01 : lap); return V3(p.x + Math.sin(a) * r, y, p.z + Math.cos(a) * r); });
  const shade = dye(g, TEAL, (x, y, z) => { const p = at(clamp(y, y0, y1)), h = Math.hypot(x - p.x, z - p.z) - bark(p, Math.atan2(x - p.x, z - p.z)); return mix(0.62, 1.04, sstep(0.003, 0.014, h)); });
  return shade;
}
// red rubber wound three times round each prong and tied off
function windGeo(side) {
  const l = LIMBS[side < 0 ? 1 : 2], c = l.reduce((a, q) => (Math.abs(q.p.y - TIP.y) < Math.abs(a.p.y - TIP.y) ? q : a)), i = l.indexOf(c), d = l[i + 1].p.clone().sub(l[i - 1].p).normalize(), r = c.r - 0.003, prof = [];
  for (const y of [-0.021, 0, 0.021]) prof.push([r + 0.0055, y - 0.0105], [r + 0.0155, y - 0.0048], [r + 0.0155, y + 0.0048]); prof.push([r - 0.001, 0.031]);
  const coil = K.lathe(prof, { seg: 9, smoothing: 1 }), parts = [K.smooth(coil)];
  const f = r + 0.014; // knot on the front face, two short ends
  parts.push(K.place(K.place(new THREE.IcosahedronGeometry(0.0185, 1), { s: [1, 0.92, 0.85] }), { p: [0, 0, f] }));
  for (const [s, len, b] of [[-1, 0.05, 0.2], [1, 0.042, -0.1]]) parts.push(K.tube([V3(0, 0, f), V3(s * 0.016, -0.02, f + 0.008), V3(s * (0.024 + b * 0.02), -0.02 - len, f + 0.004)], (v) => 0.007 + 0.005 * v, () => 0.005, { seg: 4, rings: 3, up: V3(0, 0, 1) }));
  const g = K.merge(parts); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(K.Y, d)); g.translate(TIP.x * side, TIP.y, TIP.z); return dye(g, RED, (x, y, z) => 1);
}
function leafGeo() { // a fat folded leaf that grows out of the side twig
  const pts = [V3(0.168, 0.213, 0.04), V3(0.196, 0.252, 0.056), V3(0.236, 0.274, 0.066), V3(0.283, 0.268, 0.062)], w = (v) => 0.006 + 0.036 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.75)), 0.85);
  const g = K.tube(pts, w, (v) => 0.0035 + 0.0045 * Math.sin(Math.PI * v), { seg: 6, rings: 7, up: V3(-0.35, 0.55, 0.75) });
  return dye(g, LEAF, (x) => mix(0.72, 1.05, sstep(0.17, 0.25, x)));
}

// ---------- the pebble: a river stone with a few worn flats, 0.24 m across, and a painted band. Front (+Z) flies first
const FLATS = [[0.55, 0.62, 0.55], [-0.62, 0.55, 0.45], [0, -0.55, 0.85], [0.95, -0.25, 0.1], [-0.8, -0.5, 0.15], [0.3, 0.45, -0.85], [-0.75, 0.15, -0.65], [-0.1, 1, -0.05], [0.45, -0.7, -0.5], [-0.25, -0.65, -0.75]].map((a) => V3(...a).normalize());
let pebG = null, pebM = null;
function pebbleParts(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, v = V3(), n = V3(), R = V3(0.127, 0.108, 0.12), ax = V3(0.32, 1, 0.12).normalize(), cut = 0.885;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); n.copy(v); const band = v.dot(ax);
    for (const f of FLATS) { const o = v.dot(f) - cut; if (o > 0) { v.addScaledVector(f, -o * 0.9); n.lerp(f, 0.95 * sstep(0, 0.045, o)); } } // flat in the middle, a soft worn edge round it
    uv.setXY(i, 0.5, band * 0.5 + 0.5); n.divide(R).normalize(); v.multiply(R); p.setXYZ(i, v.x, v.y, v.z); nn.setXYZ(i, n.x, n.y, n.z);
  }
  return K.tint(K.weld(g), (x, y) => mix(0.82, 1.04, sstep(-0.1, 0.03, y)));
}
export function pebbleGeo() { return pebG ??= pebbleParts(4); }
let pebS = null; const pebbleSmall = () => pebS ??= pebbleParts(2);
const pebbleMat = () => pebM ??= K.mat('#ffffff', { finish: 'satin', map: K.paint(4, 128, (g, w, h) => { const b = (a, z, c) => { g.fillStyle = c; g.fillRect(0, h * a, w, h * (z - a)); }; b(0, 1, '#cbd3ea'); b(0.355, 0.645, '#fff8ea'); b(0.395, 0.605, '#ff7a22'); }) });
export function pebble() { const g = new THREE.Group(); g.name = 'base_pebble'; const m = new THREE.Mesh(pebbleGeo(), Object.assign(pebbleMat(), { vertexColors: true })); m.castShadow = m.receiveShadow = true; m.name = 'stone'; g.add(m); return g; }

// ---------- the weapon
const STONE = 0.56; // the loaded pebble is drawn smaller than the one in flight
let shared = null;
const statics = () => { if (shared) return shared; const branch = branchGeo(); return (shared = { branch, ends: endsGeo(branch), trim: K.merge([wrapGeo(branch), windGeo(-1), windGeo(1), leafGeo()]), barkMat: K.mat(BARK, { finish: 'matte', map: barkMap() }), endMat: K.mat('#ffffff', { finish: 'matte', map: ringMap() }) }); };
export function weapon() {
  const S = statics(), M = new K.Model('slingshot'), W = M.root;
  M.add(S.branch, S.barkMat, W, { name: 'branch' }); M.add(S.ends, S.endMat, W, { name: 'sawnEnds' }); M.add(S.trim, K.mat('#ffffff', { finish: 'satin', vertexColors: true }), W, { name: 'wrapAndTies' });
  M.socket('muzzle', W, DRAW.muzzle);
  const load = M.joint('load', W, [0, TIP.y, REST_Z]); M.joint('stone', load, [0, 0, 0.079]);
  M.add(pebbleSmall(), Object.assign(pebbleMat(), { vertexColors: true }), 'stone', { s: STONE, r: [-0.4, 0.5, 0.35], name: 'loadedPebble' });
  const pouch = new Soft(8, 8), pm = M.add(pouch.geo, K.mat(LEATHER, { finish: 'satin' }), load, { name: 'pouch' });
  const rubber = K.mat(RED, { finish: 'rubber', spec: 0.22, sharp: 24 }), bands = [new Soft(8, 6), new Soft(8, 6)], lines = bands.map((b, i) => M.add(b.geo, rubber, W, { name: i ? 'bandR' : 'bandL' }));
  pm.frustumCulled = false; lines.forEach((l) => (l.frustumCulled = false));
  // k: 0 at rest .. 1 full pull. swing: metres the pouch overshoots toward the target (+) or back (-), for the wobble after a shot.
  const A = V3(), B = V3(), D = V3(), S1 = V3(), N = V3(), C = V3();
  const setDraw = (k, { swing = 0, buzz = 0 } = {}) => {
    k = clamp(k, 0, 1); const taut = sstep(0, 0.22, k), z = REST_Z - PULL * k + swing, y = TIP.y - REST_DROP * (1 - taut) - 0.004 + Math.max(0, swing) * 0.7; // a forward swing also hops the pouch clear of the fork
    load.position.set(0, y, z); const ex = mix(0.098, 0.086, k), ez = mix(0.062, 0.086, k); // the pouch folds round the stone as it is pulled
    pouch.set((v, a, o) => { const s = (v - 0.5) * 2, q = Math.abs(s), h = 0.013 + 0.049 * Math.pow(Math.max(0, 1 - Math.pow(q, 2.6)), 0.75), t = 0.0085 * (1 - 0.25 * q), ca = Math.cos(a), sa = Math.sin(a), yy = Math.sign(ca) * Math.pow(Math.abs(ca), 0.8) * h, th = s * 1.46, slope = ez / ex * Math.tan(th), n = Math.hypot(1, slope); const off = sa * t; o.set(Math.sin(th) * ex - slope / n * off, yy, (1 - Math.cos(th)) * ez + 5.2 * yy * yy * (1 - 0.5 * q) + off / n); });
    for (const i of [0, 1]) {
      const sg = i ? 1 : -1; A.set(sg * (TIP.x - 0.012), TIP.y, TIP.z - 0.03); B.set(sg * (ex - 0.004), y, z + ez - 0.006); D.copy(B).sub(A); const len = D.length(), thin = clamp(Math.sqrt(0.13 / len), 0.6, 1.12); D.divideScalar(len);
      S1.crossVectors(D, K.Y).normalize(); N.crossVectors(S1, D).normalize(); const sag = 0.03 * (1 - taut);
      bands[i].set((v, a, o) => { // wide at both ties, thin in the middle, more so the longer it is pulled
        const mid = Math.sin(Math.PI * v), tie = 0.55 * Math.exp(-(((v - 0.93) * len / 0.013) ** 2)), w = 0.0215 * mix(1, thin, Math.pow(mid, 0.5)) * (1 - 0.12 * mid * k) * (1 - 0.35 * sstep(0.8, 0.95, v)), t = 0.0115 * mix(1, thin, Math.pow(mid, 0.5)) * (1 + tie * 1.6);
        C.copy(A).addScaledVector(D, v * len); C.y += -sag * mid + buzz * mid * Math.sin(v * Math.PI) * sg; o.copy(C).addScaledVector(N, Math.cos(a) * w).addScaledVector(S1, Math.sin(a) * t);
      });
    }
  };
  setDraw(0); W.stockDraw = { load, lines, sling: true }; W.setDraw = setDraw; W.userData.setDraw = setDraw; W.userData.stone = M.J.stone; return W;
}

// ---------- view 0: in the field
function buildField() { const M = new K.Model('gear_base_slingshot'), f = addStand(M, { color: RED }); const w = weapon(); w.scale.setScalar(1.22); w.position.y = -0.055; w.rotation.z = -0.1; f.add(w); return M.root; }
const animField = (g, t) => bobStand(g.userData.model, t);

// ---------- view 3: the bare slingshot, drawn and let go
const LOOP = 2.6;
const wobble = (s) => (s < 0 ? 0 : Math.exp(-s * 7) * Math.sin(s * 30));
function buildBare() { const g = new THREE.Group(), w = weapon(); w.position.y = 0.33; g.add(w); g.userData.w = w; return g; }
function animBare(g, t, { anim = 'idle' } = {}) {
  const w = g.userData.w; w.rotation.y = 0; w.userData.stone.visible = true;
  if (anim !== 'draw') { w.position.y = 0.33 + Math.sin(t * 2.2) * 0.012; w.setDraw(0, { swing: Math.sin(t * 2.2 - 0.6) * 0.004 }); return; }
  const u = t % LOOP, k = u < 1.3 ? K.ease(clamp((u - 0.2) / 0.9, 0, 1)) : clamp(1 - (u - 1.3) / 0.05, 0, 1), s = u - 1.35; w.position.y = 0.33;
  w.userData.stone.visible = u < 1.34 || u > 2.2; w.setDraw(k, { swing: 0.1 * wobble(s), buzz: 0.02 * wobble(s + 0.05) });
}

// ---------- view 2: the pebble alone, three times life size, with its trail
const BIG = 3;
function trailGeo() { // a soft tapered streak and two little ones: pebble space, flying along +Z
  const one = (x, y, z0, z1, r) => K.tube([V3(x, y, z0), V3(x * 0.95, y * 0.95, mix(z0, z1, 0.4)), V3(x * 0.8, y * 0.8, z1)], (v) => r * Math.pow(1 - v, 0.8) + 0.0008, (v) => r * Math.pow(1 - v, 0.8) + 0.0008, { seg: 8, rings: 5 });
  return K.merge([one(0, 0, -0.07, -0.4, 0.058), one(0.085, 0.06, -0.12, -0.29, 0.013), one(-0.085, -0.06, -0.12, -0.25, 0.013)]);
}
let trG = null; export function trail() { const m = new THREE.Mesh(trG ??= trailGeo(), K.glow('#fff3cf')); m.name = 'trail'; return m; }
function buildPebble() { const g = new THREE.Group(), p = pebble(), tr = trail(), h = new THREE.Group(); h.add(p, tr); h.position.y = 0.72; h.scale.setScalar(BIG); g.add(h); Object.assign(g.userData, { p, tr, h }); return g; }
function animPebble(g, t) { const { p, tr, h } = g.userData; p.rotation.set(t * 3.2, 0.4, 0.25); tr.scale.set(1, 1, 1 + 0.1 * Math.sin(t * 17)); tr.rotation.z = t * 1.5; h.position.y = 0.72 + Math.sin(t * 2) * 0.03; }

// ---------- view 1: Pip aims
const L1 = 0.11 * PIP_SCALE, L2 = 0.1 * PIP_SCALE, PALM = 0.108 * 0.92 * PIP_SCALE;
const AIM = V3(0, 0, 1), DOWN = V3(0, -1, 0);
// Hand to a place with a bent elbow: palm on `at`, fingers along `dir`, thumb toward `thumb`. pip.reach does it when the arm is straight.
function grip(pip, k, at, dir, thumb, pole) {
  const J = pip.joints, arm = J['arm' + k], fore = J['fore' + k], hand = J['hand' + k], S = V3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion();
  pip.root.updateMatrixWorld(true); arm.getWorldPosition(S); const wrist = at.clone().addScaledVector(dir, -PALM), d = wrist.clone().sub(S), len = d.length(), D = clamp(len, 0.06, L1 + L2 - 0.0005); d.normalize();
  pip.reach(k, S.clone().addScaledVector(d, 1)); const c = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), e = d.clone().multiplyScalar(c).addScaledVector(side, Math.sqrt(1 - c * c));
  const put = (b, way) => { b.parent.getWorldQuaternion(qp).invert(); b.quaternion.copy(q.setFromUnitVectors(DOWN, way.clone().applyQuaternion(qp))); b.updateMatrixWorld(true); };
  put(arm, e); const E = S.clone().addScaledVector(e, L1), W = S.clone().addScaledVector(d, D); put(fore, W.clone().sub(E).normalize());
  const y = dir.clone().negate(), z = thumb.clone().addScaledVector(y, -thumb.dot(y)).normalize(), x = y.clone().cross(z); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); hand.parent.getWorldQuaternion(qp).invert(); hand.quaternion.copy(qp.multiply(q)); hand.updateMatrixWorld(true);
  return len - D; // how far short the arm fell
}
// Pip's stock mitten is an open ball with a thumb. These curl it: `fist` wraps fingers and thumb round a handle, `pinch` clamps thumb
// and fingers on the pouch. Hand space: metres, palm centre at the origin, fingers toward -Y, `up` (handle or thumb) toward +Z.
function closeHand(pip, k, kind) {
  const J = pip.joints['hand' + k], [palm, thumb] = J.children.filter((c) => c.isMesh), s = k === 'R' ? -1 : 1; palm.visible = thumb.visible = false;
  const wrap = (z, r) => ({ t: 'path', k: 0.045, pts: [0.75, 0.2, -0.4, -1, -1.6, -2.1].map((a) => [-s * Math.sin(a) * 0.082, -Math.cos(a) * 0.09, z, r]) });
  const g = K.sculpt(kind === 'fist'
    ? [{ t: 'ball', p: [-s * 0.012, 0.012, 0], r: [0.112, 0.112, 0.122] }, wrap(-0.042, 0.047), wrap(0.018, 0.047),
      { t: 'path', k: 0.018, pts: [[s * 0.03, 0.075, 0.075, 0.04], [s * 0.086, 0.025, 0.094, 0.037], [s * 0.084, -0.045, 0.092, 0.034], [s * 0.05, -0.085, 0.088, 0.031]] }]
    : [{ t: 'ball', p: [0, 0.012, 0], r: [0.112, 0.118, 0.12] },
      { t: 'path', k: 0.025, pts: [[s * 0.02, 0.04, 0.085, 0.042], [s * 0.01, -0.04, 0.108, 0.038], [0, -0.115, 0.086, 0.033]] },
      ...[-1, 1].map((q) => ({ t: 'path', k: 0.03, pts: [[q * 0.034, 0.02, -0.085, 0.042], [q * 0.034, -0.05, -0.1, 0.042], [q * 0.03, -0.12, -0.082, 0.035]] }))], { res: 15, k: 0.02 });
  const o = new THREE.Mesh(g, palm.material); o.castShadow = o.receiveShadow = true; o.name = kind; pip.J['hand' + k].add(o);
}
function starGeo() { // six soft spikes, a star from every side
  const spike = (r) => K.lathe([[0, -r], [r * 0.07, -r * 0.62], [r * 0.24, -r * 0.2], [r * 0.3, 0], [r * 0.24, r * 0.2], [r * 0.07, r * 0.62], [0, r]], { seg: 8, smoothing: 1 }); return K.merge([spike(0.15), K.place(spike(0.15), { r: [0, 0, Math.PI / 2] }), K.place(spike(0.15), { r: [Math.PI / 2, 0, 0] })]);
}
function buildAim() {
  const g = new THREE.Group(), pip = makePip(), w = weapon(), shot = new THREE.Group(), p = pebble(), tr = trail(), flash = new THREE.Mesh(starGeo(), K.glow('#ffe04a')); pip.root.rotation.y = -0.42; closeHand(pip, 'R', 'fist'); closeHand(pip, 'L', 'pinch'); flash.name = 'flash';
  shot.add(p, tr); const spare = pebble(); spare.scale.setScalar(STONE); g.add(pip.root, w, shot, flash, spare); Object.assign(g.userData, { pip, w, shot, p, tr, flash, spare }); return g;
}
const CANT = 0.95;
function animAim(g, t, { anim = 'shoot', dt = 1 / 60 } = {}) {
  const { pip, w, shot, p, tr, flash, spare } = g.userData, J = pip.joints, u = anim === 'shoot' ? t % LOOP : 0;
  const REL = 1.45, full = K.ease(clamp((u - 0.25) / 0.85, 0, 1)), s = u - REL, k = s < 0 ? full : clamp(1 - s / 0.05, 0, 1), relax = K.ease(clamp((s - 0.25) / 0.6, 0, 1));
  const turn = s < 0 ? full : 1 - relax, hold = u > 1.08 && s < 0 ? 1 : 0, kick = s > 0 ? Math.exp(-s * 9) * Math.sin(Math.min(s * 22, Math.PI)) : 0;
  pip.pose(t, 'stand', dt); J.hips.rotation.set(0, 0, 0); const yaw = -0.42 + mix(-0.02, -0.62, turn); J.spine.rotation.set(0.02, yaw + 0.42, 0); J.head.rotation.set(-0.02 + kick * -0.1, -yaw - 0.06 * turn, mix(0, 0.07, turn)); pip.root.updateMatrixWorld(true);
  if (pip.rig.faces) pip.rig.headMat.map = pip.rig.faces[s > 0 && s < 0.5 ? 2 : 0];
  // the slingshot hand: straight out from the right shoulder, canted in, so the pull runs beside the scarf and under the chin
  const R = V3(); J.armR.getWorldPosition(R); const hx = mix(0.06, 0.02, turn), hy = 0.74 + kick * 0.05, reachR = L1 + L2 + PALM - 0.004, hz = R.z + Math.sqrt(reachR ** 2 - (hx - R.x) ** 2 - (hy - R.y) ** 2);
  const at = V3(hx, hy, hz + (hold ? Math.sin(t * 60) * 0.0015 : 0)); w.position.copy(at); w.rotation.set(-kick * 0.25, 0, CANT);
  const up = V3(0, 1, 0).applyQuaternion(w.quaternion), inn = V3(-1, 0, 0).applyQuaternion(w.quaternion); g.userData.shortR = grip(pip, 'R', at, at.clone().sub(R).normalize(), up, V3(0.4, -1, 0));
  w.userData.stone.visible = s < 0.03; w.setDraw(k, { swing: s > 0.05 ? 0.09 * wobble(s - 0.05) : 0, buzz: 0.02 * wobble(s) }); w.updateMatrixWorld(true);
  // the pulling hand: pinches the pouch between palm and thumb; after the shot it dips to his belt for another stone
  const held = (kk) => w.localToWorld(V3(0, TIP.y - REST_DROP * (1 - sstep(0, 0.22, kk)) - 0.004, REST_Z - PULL * kk - 0.012));
  const L = V3(); J.armL.getWorldPosition(L); const pinch = held(s < 0 ? k : 0), grab = (P) => P.clone().addScaledVector(AIM, -0.085);
  const fullAt = grab(held(1)), belt = L.clone().add(V3(-0.12, -0.33, 0.1)), rest = grab(held(0));
  let to; if (s < 0) to = grab(pinch); else if (s < 0.55) { const e = K.ease(clamp((s - 0.12) / 0.43, 0, 1)); to = fullAt.clone().lerp(belt, e); to.z -= 0.04 * Math.sin(Math.min(1, s / 0.12) * Math.PI) * (s < 0.12 ? 1 : 0); } else { const e = K.ease(clamp((s - 0.65) / 0.42, 0, 1)); to = belt.clone().lerp(rest, e); to.x -= 0.08 * Math.sin(e * Math.PI); }
  const free = s < 0 ? 0 : sstep(0.05, 0.3, s) * (1 - sstep(0.75, 1.05, s)), way = to.clone().sub(L).normalize().multiplyScalar(mix(0.5, 1, free)).addScaledVector(AIM, 1 - free).normalize();
  g.userData.shortL = grip(pip, 'L', to, way, V3(0.25, 1, 0), V3(-1, -0.5, -0.4));
  spare.visible = s > 0.5; if (spare.visible) { spare.position.copy(pip.J.handL.getWorldPosition(V3())).addScaledVector(way, mix(0.176, 0.12, free)); spare.rotation.set(-0.4, 0.5, 0.35); if (s > 1.06) { spare.visible = false; w.userData.stone.visible = true; } }
  // the shot
  const mz = w.localToWorld(V3(0, TIP.y, 0)), f = s - 0.03; shot.visible = f > 0 && f < 0.3; shot.position.copy(mz); shot.position.z += f * 9; shot.position.y -= f * f * 2; p.rotation.set(f * 20, 0.4, 0.25); tr.scale.z = clamp(f * 9, 0.05, 1); shot.scale.setScalar(f > 0.2 ? Math.max(0.01, 1 - (f - 0.2) / 0.1) : mix(STONE, 1, clamp(f / 0.05, 0, 1)));
  const b = (u - 1.08) / 0.3; flash.visible = b > 0 && b < 1; const fs = Math.sin(clamp(b, 0, 1) * Math.PI); flash.position.copy(mz).addScaledVector(up, 0.02); flash.position.z += 0.14; flash.scale.setScalar(Math.max(0.01, fs * 1.15)); flash.rotation.z = b * 0.9;
}

export default {
  id: 'gear_base_slingshot', label: 'Slingshot', family: 'Weapons', old: 'gear_base_slingshot',
  blurb: 'A chunky forked branch with sawn ends, a teal cloth grip and one leaf, with fat red bands tied round the tips. It is about a quarter bigger than the old one, and its pebble is a pale river stone with an orange painted band.',
  build: buildField, anims: ['idle'], animate: animField,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor' }],
  views: [
    { label: 'In the field', build: buildField, animate: animField, anims: ['idle'], ground: 'grass' },
    { label: 'Aiming', build: buildAim, animate: animAim, anims: ['shoot'], ground: 'grass', hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }] },
    { label: 'Pebble', build: buildPebble, animate: animPebble, anims: ['idle'], ground: 'grass', hitbox: [{ type: 'sphere', size: [0.12 * BIG], pos: [0, 0.72, 0], note: 'the shot, 0.12 m radius, shown three times life size' }] },
    { label: 'Close up', build: buildBare, animate: animBare, anims: ['draw', 'idle'], ground: 'grass' },
  ],
  notes: 'weapon() returns the bare slingshot: grip at the origin, shoots along +Z, muzzle [0, 0.322, 0.06] (was [0, 0.17, 0.12]; also a node called "muzzle"). '
    + 'DRAWING. weapon().setDraw(k), k = 0 at rest to 1 at full pull, replaces drawString. The group still carries stockDraw = { load, lines, sling: true }: load is the node "load" (pouch plus loaded pebble), lines are the meshes "bandL" and "bandR". '
    + 'drawString must not move those lines itself: they are not unit cylinders any more, setDraw rewrites their points so both ends stay tied while the middle thins. One line at the top of drawString(group, q) is enough: if (group.setDraw) return group.setDraw(q). '
    + 'The pouch goes from z = -0.115 to -0.38 (the old formula was -0.035 - 0.31 q) and rises 4.5 cm as the bands go taut; the charge the game already passes is k, and 0 lets go. setDraw(0, { swing, buzz }) adds the wobble after a shot, in metres. '
    + 'The left hand can follow the world position of "load". Hide the node "stone" after a shot and show it again when reloaded. '
    + 'pebble() returns the projectile, 0.24 m across, radius 0.12 as now, front +Z; trail() is its streak, to be kept from tumbling with it. '
    + "In the Aiming view Pip turns his body and cants the fork, because his arms are too short to pull past his chin with it upright; closeHand() swaps his thumb for a closed fist and a pinch, to be moved into Pip's own kit. The Pebble view is three times life size.",
};
