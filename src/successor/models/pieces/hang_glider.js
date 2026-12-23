// Hang Glider: a sunrise sail. Bamboo ribs fan out from the nose, the cloth swells between them and a carved swift rides in front.
// The sail, poles, cords and streamers are one flexible thing: `flex(state)` moves every vertex from its rest place, so nothing comes loose.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, mix, clamp, sstep, THREE } = K;

const C = { orange: '#ff8426', yellow: '#ffcd2e', cream: '#fff2cf', hem: '#e8502c', red: '#e63c40', redDark: '#b8293a', bamboo: '#e2ad5c', node: '#a8692c', wood: '#b9753a', brass: '#f2b63c', teal: '#1fc4b2', tealDark: '#128f86', cord: '#fbe6b4', beak: '#ff9a2e' };

// ---------- the shape of the wing, in its own space: nose toward +Z, keel along y = 0
const NOSE = 1.6, ENDS = [[0, -1.0], [0.76, -1.17], [1.52, -1.13], [2.17, -0.86], [2.62, -0.4]];
const LEN = ENDS.map(([x, z]) => Math.hypot(x, z - NOSE)), TH = 0.024, NX = 6, NR = 10, R0 = 0.05, ZC = 0.18, ZB = -0.2, BAR = -1.78;
const ribY = (x, r) => 0.2 * Math.sin(Math.PI * Math.pow(r, 0.8)) * (1 - 0.1 * x) + 0.13 * (x / 2.6) ** 2 + 0.1 * (x / 2.6) ** 4;
// k: 0 keel .. 4 leading edge, r: 0 nose .. 1 trailing edge
function rib(k, r, o = V3(0, 0, 0)) {
  const i = Math.min(3, Math.floor(k)), t = k - i, bow = 0.17 * Math.sin(Math.PI * Math.min(1, r)) * (k / 4) ** 2;
  const x = mix(ENDS[i][0], ENDS[i + 1][0], t) * r + bow * 0.62, z = NOSE + (mix(ENDS[i][1], ENDS[i + 1][1], t) - NOSE) * r + bow * 0.78; return o.set(x, ribY(x, r), z);
}
const rAtZ = (k, z) => { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; rib(k, m).z > z ? (a = m) : (b = m); } return a; };
const wTip = (x) => (x / 2.62) ** 2, wDip = (x, z) => Math.exp(-(x * x) / 1.5 - (z + 0.15) ** 2 / 0.95) * sstep(1.65, 0.9, z);

// ---------- painted cloth. Across: keel to leading edge (4 panels). Down: nose to trailing edge. Both halves share it, mirrored
let clothTex = null;
function cloth() {
  if (clothTex) return clothTex;
  const draw = (under) => K.paint(256, 256, (g, w, h) => {
    const P = w / 4, len = (u) => { const i = Math.min(3, Math.floor(u * 4)), t = u * 4 - i; return mix(LEN[i], LEN[i + 1], t); };
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? (under ? '#ff8f2c' : C.orange) : (under ? '#ffc52a' : C.yellow); g.fillRect(i * P, 0, P + 1, h); }
    const arc = (R0m, R1m, color, wob = 0) => { g.beginPath(); for (let i = 0; i <= 64; i++) g.lineTo(i / 64 * w, (R0m + (wob ? wob * Math.abs(Math.sin(i / 64 * 4 * Math.PI)) : 0)) / len(i / 64) * h); for (let i = 64; i >= 0; i--) g.lineTo(i / 64 * w, (R1m + (wob ? wob * Math.abs(Math.sin(i / 64 * 4 * Math.PI)) : 0)) / len(i / 64) * h); g.fillStyle = color; g.fill(); };
    // the rising sun: a disc round the nose and one flame on every panel
    arc(0, 1.0, C.cream, 0.34); arc(0, 0.9, C.hem, 0.24); arc(0, 0.86, C.yellow); arc(0, 0.76, C.cream);
    // hem and the stitched stripe
    g.fillStyle = C.cream; g.fillRect(0, h * 0.8, w, h * 0.085); g.fillStyle = C.hem; g.fillRect(0, h * 0.955, w, h * 0.05);
    g.strokeStyle = C.red; g.lineWidth = 2.6; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(3, h * 0.8425); g.lineTo(w, h * 0.8425); g.stroke();
    // seams: soft painted shade in the valley, then a row of stitches each side
    for (let i = 0; i <= 4; i++) { const q = g.createLinearGradient(i * P - 20, 0, i * P + 20, 0), d = under ? 0.3 : 0.26; q.addColorStop(0, 'rgba(190,50,20,0)'); q.addColorStop(0.5, `rgba(190,50,20,${d})`); q.addColorStop(1, 'rgba(190,50,20,0)'); g.fillStyle = q; g.fillRect(i * P - 20, 0, 40, h); }
    g.strokeStyle = 'rgba(255,246,214,0.9)'; g.lineWidth = 1.8; g.setLineDash([7, 6]); for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * P + s * 5, h * 0.36); g.lineTo(i * P + s * 5, h * 0.79); g.stroke(); }
    if (under) { g.setLineDash([]); g.fillStyle = 'rgba(214,72,20,0.13)'; g.fillRect(0, 0, w, h); }
  });
  return (clothTex = [draw(false), draw(true)]);
}

// ---------- little builders
const paintAll = (g, c) => K.tint(g, () => c);
// bamboo: a rod with raised, darker rings
function bamboo(pts, r0, r1, { every = 0.42, seg = 7, up = V3(0, 1, 0) } = {}) {
  let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); const n = Math.max(1, Math.round(L / every)), rings = n * 4;
  const bump = (v) => { const j = Math.round(v * rings) % 4; return j === 0 && v > 0.01 && v < 0.99 ? 1.2 : j === 2 ? 0.93 : 1; }, R = (v) => mix(r0, r1, v) * bump(v), g = K.tube(pts, R, R, { seg, rings, up });
  const uv = g.attributes.uv, A = new THREE.Color(C.bamboo), B = new THREE.Color(C.node), a = []; for (let i = 0; i < uv.count; i++) { const c = Math.round(uv.getY(i) * rings) % 4 === 0 ? B : A; a.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g;
}
const aim = (g, p, dir) => { const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(K.Y, dir.clone().normalize()), V3(1, 1, 1)); return g.applyMatrix4(m); };
// cord wound round a pole
const lash = (p, dir, r, len = 0.13, c = C.red, seg = 7) => aim(paintAll(K.lathe([[r * 0.9, -len / 2], [r * 1.34, -len * 0.34], [r * 1.16, 0], [r * 1.34, len * 0.34], [r * 0.9, len / 2]], { seg, smoothing: 1 }), c), p, dir);
const cap = (p, dir, r, l = 0.09, seg = 7) => aim(K.lathe([[r * 1.3, -l * 0.7], [r * 1.5, -l * 0.4], [r * 1.28, -l * 0.05], [r * 1.3, l * 0.5], [r * 0.7, l * 0.95], [0, l * 1.05]], { seg, smoothing: 1 }), p, dir);

// ---------- the flexible rig: collects geometry with, per vertex, how it follows the wing
class Flex {
  constructor() { this.parts = {}; }
  // follow(x, y, z) -> [tip weight, dip weight, bow outward]
  add(k, g, follow = (x, y, z) => [wTip(x), wDip(x, z), 0]) { const l = (this.parts[k] ||= { geos: [], w: [] }); l.geos.push(g); const p = g.attributes.position; for (let i = 0; i < p.count; i++) l.w.push(...follow(p.getX(i), p.getY(i), p.getZ(i)), Math.sign(Math.round(p.getX(i) * 50))); }
}

function buildSail(F) {
  // eight panels; each is its own grid so the seams stay crisp. fan: k, s, r per vertex
  const n = 8 * (NX + 1) * (NR + 1), rest = new Float32Array(n * 3), dat = new Float32Array(n * 7), uv = [], it = [], iu = []; let v = 0; const p = V3(0, 0, 0);
  for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
    const b = v; for (let j = 0; j <= NR; j++) for (let i = 0; i <= NX; i++, v++) {
      const s = i / NX, r = mix(R0, 1, j / NR), arch = 4 * s * (1 - s), re = r * (1 - 0.085 * Math.pow(arch, 0.8) * r * r * r); rib(k + s, re, p); const w = Math.abs(rib(k + 1, re).distanceTo(rib(k, re)));
      rest.set([p.x * sd, p.y, p.z], v * 3); dat.set([0.3 * w * Math.pow(arch, 0.9), r, arch, wTip(p.x), wDip(p.x, p.z), k * sd + (sd > 0 ? 0 : -0.5), sd], v * 7); uv.push((k + s) / 4, 1 - r);
    }
    const W = NX + 1; for (let j = 0; j < NR; j++) for (let i = 0; i < NX; i++) { const a = b + j * W + i, c = a + W; const q = sd < 0 ? [a, c, c + 1, a, c + 1, a + 1] : [a, c + 1, c, a, a + 1, c + 1]; it.push(...q); iu.push(q[0], q[2], q[1], q[3], q[5], q[4]); }
  }
  const mk = (idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rest), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
  F.sail = { rest, dat, n, top: mk(it), under: mk(iu) };
}

// ---------- the figurehead: a carved swift with Pip-family eyes and a scarf
let faceTex = null;
const swiftFace = () => (faceTex ||= [0, 1, 2].map((mode) => K.paint(128, 128, (g, w, h) => {
  g.fillStyle = C.teal; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.scale(w / 2, -h / 2); g.lineCap = g.lineJoin = 'round';
  for (const s of [-1, 1]) K.oval(g, s * 0.3, -0.2, 0.46, 0.56, C.cream); K.oval(g, 0, -0.5, 0.5, 0.4, C.cream);
  for (const s of [-1, 1]) { K.oval(g, s * 0.6, -0.42, 0.13, 0.09, '#ff9a8a'); g.save(); g.translate(s * 0.36, -0.02); g.scale(0.3, 0.32); K.eye(g, { s, mode: mode === 2 ? 2 : mode, w: 0.68, h: 0.95 }); g.restore(); }
})));
function wrapFace(g) { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { let x = p.getX(i) / 0.36, y = (p.getY(i) - 0.12) / 0.35; const z = p.getZ(i), l = Math.hypot(x, y) || 1e-3, push = sstep(0.09, -0.03, z) * Math.max(0, 0.56 - l); x += x / l * push; y += (l < 0.02 ? 1 : y / l) * push; uv[i * 2] = clamp(x + 0.5, 0.005, 0.995); uv[i * 2 + 1] = clamp(y + 0.5, 0.005, 0.995); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
function buildSwift(M) {
  M.joint('swift', 'craft', [0, 0.05, 1.42]); M.joint('swiftHead', 'swift', [0, 0.2, 0.1]);
  const teal = K.mat(C.teal, { finish: 'satin' }), white = K.mat('#ffffff', { finish: 'satin' });
  // body hugs the nose of the wing; its folded wings lie along the two front poles
  const body = K.sculpt([{ t: 'ball', p: [0, 0.03, 0.02], r: [0.13, 0.1, 0.25], rot: [-0.25, 0, 0] }, { t: 'ball', p: [0, 0.13, 0.08], r: [0.1, 0.11, 0.1], k: 0.08 },
    { t: 'path', pts: [[0.06, 0.05, 0.06, 0.07], [0.2, 0.05, -0.1, 0.055], [0.37, 0.08, -0.32, 0.03]], k: 0.05 }, { t: 'path', pts: [[0, 0.05, -0.12, 0.07], [0.02, 0.1, -0.26, 0.05], [0.05, 0.15, -0.38, 0.03]], k: 0.05 }], { res: 18, mirror: true, color: '#ffffff' });
  M.add(K.gradY(body, -0.04, 0.16, C.tealDark, C.teal), white, 'swift');
  M.add(paintAll(K.ring(0.17, 0.115, 0.115, 0.045, 0.042, { rings: 16, seg: 7, cz: 0.085, tilt: 0.02 }), C.red), white, 'swift');
  const head = K.sculpt([{ t: 'ball', p: [0, 0.12, 0.01], r: [0.175, 0.155, 0.16] }, { t: 'path', pts: [[0, 0.23, -0.01, 0.085], [0, 0.3, -0.12, 0.058], [0, 0.315, -0.24, 0.034]], k: 0.06 }, { t: 'path', pts: [[0, 0.16, -0.1, 0.07], [0, 0.2, -0.2, 0.05], [0, 0.18, -0.27, 0.034]], k: 0.05 }], { res: 16, mirror: true });
  M.add(wrapFace(head), K.mat('#ffffff', { finish: 'satin', map: swiftFace()[0] }), 'swiftHead', { name: 'swiftFace' });
  M.add(paintAll(K.tube([V3(0, 0.1, 0.13), V3(0, 0.095, 0.21), V3(0, 0.07, 0.285)], (v) => 0.06 * Math.pow(1.02 - v, 0.75), (v) => 0.045 * Math.pow(1.02 - v, 0.75), { seg: 8, rings: 6 }), C.beak), white, 'swiftHead');
}

function build() {
  const M = new K.Model('hang_glider'), F = new Flex(), root = M.root; M.joint('craft', null);
  buildSail(F);
  const ribPath = (k, r0, r1, dy, n = 9) => Array.from({ length: n }, (_, i) => { const q = rib(k, mix(r0, r1, i / (n - 1))); q.y += dy; return q; }), mx = (l) => l.map((q) => V3(-q.x, q.y, q.z));
  const dirAt = (k, r) => rib(k, r + 0.02).sub(rib(k, r - 0.02)).normalize();
  // keel: the backbone, from the brass shoe at the nose to the tail
  const keel = [V3(0, -0.05, NOSE + 0.12), ...ribPath(0, 0.06, 1, -TH - 0.05), V3(0, -0.12, -1.34)]; F.add('wood', bamboo(keel, 0.055, 0.045, { every: 0.55, seg: 7 }));
  F.add('brass', cap(V3(0, -0.05, NOSE + 0.12), V3(0, -0.15, 1), 0.056, 0.1, 14)); F.add('brass', cap(V3(0, -0.12, -1.34), V3(0, -0.1, -1), 0.045, 0.09));
  const cross = []; for (let k = 4; k >= 0; k--) { const q = rib(k, rAtZ(k, ZC)); q.y -= k === 4 ? 0.02 : k === 0 ? TH + 0.135 : TH + 0.105; cross.push(q); } const xe = cross[0].clone();
  F.add('wood', bamboo([...mx(cross), ...cross.slice(0, 4).reverse()], 0.046, 0.046, { every: 0.8, seg: 6 }));
  F.add('soft', lash(V3(0, -0.045, NOSE + 0.02), V3(0, -0.12, 1), 0.078, 0.09, C.red, 14)); F.add('soft', lash(V3(0, -0.035, NOSE - 0.055), V3(0, -0.12, 1), 0.084, 0.09, C.red, 14));
  for (const s of [-1, 1]) {
    const S = (l) => (s > 0 ? l : mx(l)), sv = (q) => V3(q.x * s, q.y, q.z);
    F.add('wood', bamboo([V3(0, -0.045, NOSE + 0.03), ...S(ribPath(4, 0.07, 1.035, 0, 12))], 0.056, 0.036, { every: 0.7, seg: 7 }));
    for (const k of [1, 2, 3]) { F.add('wood', bamboo(S(ribPath(k, 0.1, 1.03, -TH - 0.028)), 0.024, 0.027, { every: 1.0, seg: 5 })); const e = rib(k, 1.03); e.y -= TH + 0.028; F.add('brass', cap(sv(e), sv(dirAt(k, 1)), 0.027, 0.06)); }
    { const e = rib(4, 1.035); F.add('brass', cap(sv(e), sv(dirAt(4, 1)), 0.036, 0.1)); }
    // cloth laced to the front pole, cross pole tied to it, ribs tied to the cross pole
    for (const r of [0.3, 0.44, 0.76, 0.9]) F.add('soft', lash(sv(rib(4, r)), sv(dirAt(4, r)), 0.052, 0.07, C.cord));
    F.add('soft', lash(sv(rib(4, rAtZ(4, ZC))), sv(dirAt(4, 0.6)), 0.062, 0.17)); F.add('soft', lash(sv(rib(4, 0.985)), sv(dirAt(4, 0.985)), 0.042, 0.1));
    F.add('soft', lash(sv(cross[2]), V3(1, 0, 0), 0.052, 0.09, C.cord));
    // piping sewn round the scalloped edge
    (F.pipeAt ||= []).push(F.parts.soft.w.length / 4); F.add('soft', paintAll(PIPE.geo(), C.cream), () => [0, 0, 0]);
    // control frame: a bent bamboo trapeze
    const yT = cross[3].y, fr = [V3(0.6, yT, ZC), V3(0.69, yT - 0.5, mix(ZC, ZB, 0.4)), V3(0.745, BAR + 0.22, mix(ZC, ZB, 0.85)), V3(0.69, BAR + 0.035, ZB), V3(0.52, BAR, ZB), V3(0, BAR, ZB)];
    const hang = (x, y) => { const h = sstep(BAR, yT, y); return [0, wDip(0.6, ZC) * clamp((y - BAR) / (yT - BAR), 0, 1.05), Math.sin(Math.PI * clamp((y - BAR) / (yT - BAR), 0, 1)) * (0.4 + 0.6 * h)]; };
    F.add('frameWood', bamboo(S(fr), 0.042, 0.042, { every: 0.48, seg: 7, up: V3(0, 0, 1) }), hang);
    F.add('frameSoft', lash(V3(0.6 * s, yT - 0.03, ZC), V3(0.1 * s, -1, 0), 0.05, 0.16), hang);
    // padded grip, half of it, with a rolled end
    F.add('frameSoft', paintAll(K.place(K.lathe([[0.075, 0], [0.079, 0.16], [0.073, 0.3], [0.079, 0.42], [0.07, 0.49], [0.045, 0.505]], { seg: 10, smoothing: 1 }), { p: [0, BAR, ZB], r: [0, 0, -s * Math.PI / 2] }), C.red), hang);
    F.add('frameSoft', paintAll(K.place(K.lathe([[0.05, 0.47], [0.088, 0.485], [0.088, 0.525], [0.045, 0.54]], { seg: 10, smoothing: 1 }), { p: [0, BAR, ZB], r: [0, 0, -s * Math.PI / 2] }), C.cream), hang);
    // stay cords from the bar's corners to the front pole and the tail
    for (const B of [xe, V3(0, -0.1, -1.1)]) { const A = V3(0.715, BAR + 0.09, ZB), n = B.clone(); const wx = wTip(n.x), wd = wDip(n.x, n.z); F.add('frameSoft', paintAll(K.tube(S([A, A.clone().lerp(B, 0.5), B]), 0.011, 0.011, { seg: 4, rings: 4 }), C.cord), (x, y) => { const h = clamp((y - A.y) / (B.y - A.y), 0, 1); return [wx * h, wd * h, 0]; }); }
  }
  F.add('soft', lash(rib(0, rAtZ(0, ZC)).add(V3(0, -0.125, 0)), V3(0, 0, 1), 0.07, 0.2)); F.add('soft', lash(V3(0, rib(0, 0.98).y - 0.075, rib(0, 0.98).z - 0.02), V3(0, 0, 1), 0.054, 0.11));
  // streamers: flat ribbons with a swallow tail, laid out by flex()
  F.rib = []; for (const s of [-1, 1]) for (const [c, len, wd, ph, off] of [[C.red, 1.3, 0.095, 0, 0], [C.cream, 0.9, 0.07, 1.7, 0.04]]) F.rib.push({ s, len, wd, ph, off, c });
  const NS = 14, rp = [], rc = [], ri = []; F.rib.forEach((q) => { const c = new THREE.Color(q.c); q.at = rp.length / 3; for (let f = 0; f < 2; f++) { const b = rp.length / 3; for (let j = 0; j <= NS; j++) for (let i = 0; i < 3; i++) { rp.push(0, 0, 0); rc.push(c.r, c.g, c.b); } for (let j = 0; j < NS; j++) for (let i = 0; i < 2; i++) { const a = b + j * 3 + i, d = a + 3; f ? ri.push(a, d + 1, d, a, a + 1, d + 1) : ri.push(a, d, d + 1, a, d + 1, a + 1); } } }); F.NS = NS;
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(rp.slice(), 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.setIndex(ri); F.ribAt = F.parts.soft.w.length / 4; F.add('soft', rg, () => [0, 0, 0]);

  // meshes
  const [tt, tu] = cloth(), live = (g, m, name) => { const q = M.add(g, m, 'craft', { name }); q.frustumCulled = false; return q; };
  
  // the top is drawn from both sides so no gap shows at a steep seam; only the underside casts, so the cloth never shades itself
  live(F.sail.top, K.mat('#ffffff', { finish: 'cloth', map: tt, side: THREE.DoubleSide }), 'sailTop').castShadow = false;
  live(F.sail.under, K.mat('#ffffff', { finish: 'cloth', map: tu, emissive: '#ffffff', glow: 0.42 }), 'sailUnder').material.shadowSide = THREE.DoubleSide;
  const wd = K.mat('#ffffff', { finish: 'satin' }), so = K.mat('#ffffff', { finish: 'cloth' });
  for (const [k, m] of [['wood', wd], ['frameWood', wd], ['brass', K.mat(C.brass, { finish: 'metal' })], ['soft', so], ['frameSoft', so]]) { const l = F.parts[k], g = K.merge(l.geos); l.geo = g;  l.rest = g.attributes.position.array.slice(); l.w = new Float32Array(l.w); l.geos = null; live(g, m, k); }
  buildSwift(M);
  // harness strap on the keel: hangs on the ground, clips to the flyer's back in the air
  M.joint('strap', 'craft', [0, 0.03, -0.12]); M.joint('strapEnd', 'strap', [0, -0.4, 0]);
  M.add(K.place(K.rbox(0.07, 1, 0.022, 0.01, 1), { p: [0, -0.5, 0] }), K.mat(C.red, { finish: 'cloth' }), 'strap', { name: 'strapWeb' });
  M.add(K.place(new THREE.TorusGeometry(0.055, 0.016, 6, 14), { p: [0, -0.045, 0] }), K.mat(C.brass, { finish: 'metal' }), 'strapEnd');
  M.socket('gripL', 'craft', [-0.33, BAR, ZB]); M.socket('gripR', 'craft', [0.33, BAR, ZB]);
  root.userData.flexRig = F; root.userData.flex = (q) => flex(root, q);
  const out = M.bake(); animate(out, 0, { anim: 'idle' }); return out;
}
// piping rides on the sail's trailing edge: which edge point each vertex belongs to is stored here, the place is filled in by flex()
const PIPE = { SEG: 4, N: 4 * NX, geo() { const S = this.SEG, g = new THREE.BufferGeometry(), n = (this.N + 1) * S, idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let j = 0; j < this.N; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; idx.push(a, b, b + S, a, b + S, a + S); } g.setIndex(idx); return g; } };

// ---------- one call moves the whole wing. state: puff (how full the cloth is, 1 = full), tips (wingtips up, metres), roll (one tip up, one
// down), dip (trampoline, metres down in the middle), luff (flutter, metres), hz (flutter speed), trail (streamers: 0 hang, 1 fly out behind)
function flex(root, { t = 0, puff = 1, tips = 0, roll = 0, dip = 0, luff = 0.01, hz = 1, trail = 0, whip = 0.05, breathe = 0.05, pitch = 0 } = {}) {
  const F = root.userData.flexRig, S = F.sail, P = S.top.attributes.position.array, Q = S.under.attributes.position.array, A = S.top.attributes.normal.array, B = S.under.attributes.normal.array, D = S.dat, R = S.rest, w = t * TAU * hz;
  for (let i = 0, a = 0, d = 0; i < S.n; i++, a += 3, d += 7) {
    const r = D[d + 1], k = D[d + 5], full = puff + breathe * Math.sin(t * 2.1 + k * 1.3) - dip * D[d + 4] * 4.6;
    const y = R[a + 1] + D[d] * full + (tips + roll * D[d + 6]) * D[d + 3] - dip * D[d + 4] + luff * D[d + 2] * r * r * Math.sin(r * 9 - w + k * 2.1);
    P[a] = Q[a] = R[a]; P[a + 2] = Q[a + 2] = R[a + 2]; P[a + 1] = y; Q[a + 1] = y - TH;
  }
  const W = NX + 1; for (let p = 0, i = 0; p < 8; p++) { const sd = p < 4 ? 1 : -1; for (let j = 0; j <= NR; j++) for (let q = 0; q <= NX; q++, i++) {
    const l = (q ? i - 1 : i) * 3, m = (q < NX ? i + 1 : i) * 3, u = (j ? i - W : i) * 3, v = (j < NR ? i + W : i) * 3, ax = P[m] - P[l], ay = P[m + 1] - P[l + 1], az = P[m + 2] - P[l + 2], bx = P[v] - P[u], by = P[v + 1] - P[u + 1], bz = P[v + 2] - P[u + 2];
    let x = (by * az - bz * ay) * sd, y = (bz * ax - bx * az) * sd, z = (bx * ay - by * ax) * sd; const n = 1 / (Math.hypot(x, y, z) || 1); x *= n; y *= n; z *= n; const o = i * 3; A[o] = x; A[o + 1] = y; A[o + 2] = z; B[o] = -x; B[o + 1] = -y; B[o + 2] = -z;
  } }
  const done = (g) => { for (const k of ['position', 'normal']) g.attributes[k].needsUpdate = true; g.boundingBox = g.boundingSphere = null; }; done(S.top); done(S.under);
  for (const k of ['wood', 'frameWood', 'brass', 'soft', 'frameSoft']) {
    const l = F.parts[k], p = l.geo.attributes.position.array, r = l.rest, w4 = l.w; for (let i = 0, a = 0, d = 0; a < p.length; i++, a += 3, d += 4) { const sg = w4[d + 3]; p[a] = r[a] + sg * w4[d + 2] * dip * 0.42; p[a + 1] = r[a + 1] + (tips + roll * sg) * w4[d] - dip * w4[d + 1]; }
    if (k !== 'soft') { l.geo.attributes.position.needsUpdate = true; l.geo.boundingBox = null; }
  }
  // piping follows the last row of the sail
  const g = F.parts.soft.geo, p = g.attributes.position.array, nn = g.attributes.normal.array;
  F.pipeAt.forEach((at, h) => { const c = (j) => { const k = Math.min(3, Math.floor(j / NX)), i = j - k * NX; return ((h * 4 + k) * (NX + 1) * (NR + 1) + NR * (NX + 1) + i) * 3; }; for (let j = 0; j <= PIPE.N; j++) { const o = c(j); for (let i = 0; i < PIPE.SEG; i++) { const a = i / PIPE.SEG * TAU * (h ? 1 : -1), y = Math.sin(a), z = Math.cos(a), e = (at + j * PIPE.SEG + i) * 3; p[e] = P[o]; p[e + 1] = P[o + 1] - TH / 2 + y * 0.03; p[e + 2] = P[o + 2] + z * 0.03; nn[e] = 0; nn[e + 1] = y; nn[e + 2] = z; } } });
  // streamers
  const gp = p, gn = nn, c = Math.cos(pitch), s = Math.sin(pitch), tip = rib(4, 1.02), dy = mix(-c, -0.1, trail), dz = mix(s, -1, trail), dl = Math.hypot(dy, dz), Dy = dy / dl, Dz = dz / dl;
  for (const q of F.rib) {
    const y0 = tip.y + tips + roll * q.s, amp = (0.05 + 0.03 * trail) + whip, f = t * TAU * mix(0.55, 1.7, trail), at = (v) => { const wv = amp * Math.pow(v, 0.8) * Math.sin(v * 6.5 - f + q.ph + q.s * 0.6), side = 0.06 * v * Math.sin(v * 3 - f * 0.6 + q.ph); return [tip.x * q.s + q.s * (side + v * 0.05 + q.off), y0 + Dy * q.len * v - Dz * wv, tip.z + Dz * q.len * v + Dy * wv]; };
    for (let j = 0; j <= F.NS; j++) for (let i = 0; i < 3; i++) {
      const v = j / F.NS * (i === 1 ? 0.88 : 1), o = at(v), e = at(v + 0.02), tx = e[0] - o[0], ty = e[1] - o[1], tz = e[2] - o[2], tl = Math.hypot(ty, tz) || 1, hw = q.wd * (0.45 + 0.75 * Math.min(1, v * 3)) * (i - 1);
      // the ribbon turns as it goes, so some of its face shows from every side
      const tw = q.s * (0.5 * v + (0.35 + 0.75 * trail) * v * Math.sin(v * 4 - f * 0.7 + q.ph)), cw = Math.cos(tw), sw = Math.sin(tw), wy = tz / tl * sw, wz = -ty / tl * sw; let nx = ty * wz - tz * wy, ny = tz * cw - tx * wz, nz = tx * wy - ty * cw; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
      for (let b = 0; b < 2; b++) { const a = (F.ribAt + q.at + b * (F.NS + 1) * 3 + j * 3 + i) * 3, k = b ? -1 : 1; gp[a] = o[0] + hw * cw + nx * 0.005 * k; gp[a + 1] = o[1] + hw * wy + ny * 0.005 * k; gp[a + 2] = o[2] + hw * wz + nz * 0.005 * k; gn[a] = nx * k; gn[a + 1] = ny * k; gn[a + 2] = nz * k; }
    }
  }
  done(g);
}

// ---------- ground and air
// how far below the craft's origin the bar and the brass nose shoe reach at a given tilt; they touch the grass together at PITCH
const barLow = (a) => 0.088 + ZB * Math.sin(a) - BAR * Math.cos(a), noseLow = (a) => 0.07 + 0.06 * Math.cos(a) + (NOSE + 0.15) * Math.sin(a);
const PITCH = (() => { let a = 0.2, b = 1.2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; noseLow(m) < barLow(m) ? (a = m) : (b = m); } return a; })();
const LIFT = barLow(PITCH);
export const FLY_Y = 2.55; // keel height in the air when the flyer's feet would be at 0
const spring = (t) => Math.exp(-3.6 * t) * Math.sin(TAU * 2.2 * t);
function animate(root, t, { anim = 'idle' } = {}) {
  const J = root.userData.model.rest(), s = Math.sin, fly = root.userData.fly || ['glide', 'dive', 'flare'].includes(anim), c = J.craft, q = { t, pitch: 0 }; let look = 0, head = 0, mode = (t % 3.9) < 0.13 ? 1 : 0;
  if (fly) {
    c.position.set(0, FLY_Y + s(t * 2.2) * 0.05, 0); c.rotation.set(-0.08 + s(t * 1.7) * 0.03, 0, s(t * 1.1) * 0.07); Object.assign(q, { puff: 1.12, tips: 0.16 + s(t * 2.2 - 0.7) * 0.05, roll: s(t * 1.1 - 0.5) * 0.04, luff: 0.03, hz: 2.4, trail: 1, breathe: 0.09, whip: 0.04 }); look = s(t * 0.9) * 0.3;
    if (anim === 'dive') { c.rotation.x = 0.4 + s(t * 5) * 0.012; c.rotation.z = s(t * 1.4) * 0.05; Object.assign(q, { puff: 0.72, tips: 0.03 + s(t * 21) * 0.008, luff: 0.035, hz: 5, breathe: 0.03, whip: 0.0 }); look = 0; head = -0.28; }
    if (anim === 'flare') { c.rotation.x = -0.38 + s(t * 2.6) * 0.04; c.rotation.z = s(t * 1.3) * 0.05; Object.assign(q, { puff: 1.5, tips: 0.32 + s(t * 2.6 - 0.6) * 0.06, luff: 0.025, hz: 1.6, trail: 0.62, breathe: 0.12, whip: 0.08 }); head = 0.3; mode = 2; }
  } else {
    c.position.set(0, LIFT, -0.25); c.rotation.x = PITCH; Object.assign(q, { puff: 0.9 + s(t * 1.6) * 0.1, tips: s(t * 1.6 - 0.6) * 0.03, roll: s(t * 0.9) * 0.012, luff: 0.012, hz: 0.7, breathe: 0.1, whip: 0.03 }); head = -PITCH * 0.85 + s(t * 1.6) * 0.04; look = 0.45 * sstep(0.1, 0.5, s(t * 0.8)) - 0.45 * sstep(0.1, 0.5, -s(t * 0.8));
  }
  if (anim === 'bounced') {
    const u = t % 1.6, k = spring(u); q.dip = (fly ? 0.36 : 0.62) * k; q.tips += 0.42 * spring(u - 0.05 > 0 ? u - 0.05 : 0); q.whip += 0.2 * Math.exp(-2.4 * u) * sstep(0, 0.1, u); q.luff += 0.05 * Math.exp(-3 * u); q.hz = 2.5; look *= 0.3; head += 0.4 * spring(Math.max(0, u - 0.04)); if (u < 0.5) mode = 1;
    J.swiftHead.position.y -= 0.03 * k; if (fly) c.position.y -= 0.22 * spring(Math.max(0, u - 0.03)); else { const up = Math.max(0, -k) * 0.09; c.rotation.x -= up; }
  }
  q.pitch = c.rotation.x; flex(root, q);
  if (!fly) { // keep the nose shoe and bar on the ground
    c.position.y = Math.max(barLow(c.rotation.x), noseLow(c.rotation.x));
  }
  J.swiftHead.rotation.set(head, look, 0); J.swift.position.y += (q.dip || 0) * -0.02;
  const kd = (q.dip || 0) * wDip(0, -0.12); J.strap.position.y -= kd; J.strap.rotation.x = (fly ? 0 : -c.rotation.x) + s(t * 1.9) * 0.06; J.strap.rotation.z = s(t * 1.3) * 0.05 - c.rotation.z; setStrap(root, 0.42);
  const f = root.userData.face ||= root.getObjectByName('swiftFace'); f.material.map = swiftFace()[mode];
}
function setStrap(root, len) { const J = root.userData.J; (root.userData.web ||= root.getObjectByName('strapWeb')).scale.y = len; J.strapEnd.position.y = -len; }

// ---------- flown by Pip
function buildFlown(opts) {
  const g = new THREE.Group(), gl = build(opts); gl.userData.fly = true; g.add(gl); gl.getObjectByName('sailUnder').castShadow = false;
  const pip = makePip(); g.add(pip.root);
  const belt = K.ring(0, 0.345, 0.325, 0.055, 0.03, { rings: 24, seg: 7 }); const bm = new THREE.Mesh(paintAll(belt, C.red), K.mat('#ffffff', { finish: 'cloth', vertexColors: true })); bm.castShadow = true; pip.J.hips.add(bm); bm.position.y = 0.11;
  const br = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 6, 14), K.mat(C.brass, { finish: 'metal' })); br.rotation.set(0, Math.PI / 2, 0); br.position.set(0, 0.11, -0.39); pip.J.hips.add(br);
  g.userData = { gl, pip, ring: br, model: gl.userData.model }; animateFlown(g, 0, { anim: 'glide', dt: 10 }); return g;
}
function animateFlown(g, t, { anim = 'glide', dt = 1 / 60 } = {}) {
  const { gl, pip, ring } = g.userData, J = gl.userData.J; animate(gl, t, { anim }); pip.pose(t, 'glide', dt); const R = pip.root; pip.rig.tails.forEach((b, i) => b.forEach((n, j) => { n.rotation.x = (j ? 0.06 : 0.22) + Math.sin(t * 9 - j * 1.1 + i) * 0.1; })); // scarf streams along his back, clear of his head
  const u = t % 1.6, duck = anim === 'bounced' ? 0.4 * (u / 0.11) * Math.exp(1 - u / 0.11) : 0, lean = duck + (anim === 'dive' ? 1.1 : anim === 'flare' ? 0.5 : 0.82); pip.joints.head.rotation.x = anim === 'dive' ? -0.62 : anim === 'flare' ? -0.42 : -0.66 + duck * 0.5; R.rotation.set(lean + Math.sin(t * 2.2 - 0.5) * 0.04, 0, J.craft.rotation.z * 0.6); R.position.set(0, 0, 0); g.updateMatrixWorld(true);
  // hang him so that both arms are just straight when the hands are on the bar
  const inv = g.matrixWorld.clone().invert(), P = (o) => o.getWorldPosition(V3(0, 0, 0)).applyMatrix4(inv), sL = P(pip.joints.armL), sR = P(pip.joints.armR), hL = P(J.gripL), hR = P(J.gripR), sh = sL.add(sR).multiplyScalar(0.5), gr = hL.add(hR).multiplyScalar(0.5);
  const ang = anim === 'dive' ? 0.75 : anim === 'flare' ? 0.05 : 0.3, len = 0.375; R.position.set(gr.x - sh.x, gr.y - sh.y + Math.sin(ang) * len, gr.z - sh.z - Math.cos(ang) * len); g.updateMatrixWorld(true);
  for (const k of ['L', 'R']) pip.reach(k, J['grip' + k].getWorldPosition(V3(0, 0, 0)));
  // strap from the keel to the ring on his belt
  const st = J.strap, a = st.getWorldPosition(V3(0, 0, 0)), b = ring.getWorldPosition(V3(0, 0, 0)), d = st.parent.worldToLocal(b.clone()).sub(st.position); st.quaternion.setFromUnitVectors(V3(0, -1, 0), d.clone().normalize()); setStrap(gl, d.length() - 0.05 / (g.getWorldScale(a).x || 1));
}

const wing = (pitch, y, z) => { // hitbox boxes that follow the tilted sail
  const at = (x, yy, zz) => [x, y + yy * Math.cos(pitch) - zz * Math.sin(pitch), z + yy * Math.sin(pitch) + zz * Math.cos(pitch)];
  return [
    { type: 'box', size: [2.5, 0.2, 1.9], pos: at(0, 0.06, -0.2), rot: [pitch, 0, 0], bouncy: true, note: 'Middle of the sail: the trampoline' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.35, 0.2, 1.05], pos: at(s * 1.87, 0.14, -0.42), rot: [pitch, 0, s * 0.09], bouncy: true, note: 'Wing' })),
    { type: 'box', size: [0.9, 0.2, 0.85], pos: at(0, 0, 1.17), rot: [pitch, 0, 0], bouncy: true, note: 'Nose of the sail and the swift' },
    { type: 'box', size: [1.55, 1.62, 0.16], pos: at(0, BAR - 0.08, ZB), rot: [pitch + 0.22, 0, 0], note: 'Control frame' }];
};

export default {
  id: 'hang_glider', label: 'Hang Glider', family: 'Vehicles', old: 'hang_glider',
  blurb: 'The orange and yellow sail and the control bar are still there. The sail is now cloth that swells between bamboo ribs, with a rising sun painted on it, streamers at the wingtips and a small carved swift on the nose.',
  build, animate, anims: ['idle', 'glide', 'dive', 'flare', 'bounced'], hitbox: wing(PITCH, LIFT, -0.25),
  views: [{ label: 'Waiting on the ground', anims: ['idle', 'bounced'] },
    { label: 'Flown by Pip', build: buildFlown, animate: animateFlown, anims: ['glide', 'dive', 'flare', 'bounced'], ground: 'none', hitbox: wing(-0.08, FLY_Y, 0) }],
  bounce: 'The cloth dips deep like a trampoline and springs back, the poles bend, the wingtips whip up and the streamers crack.',
  notes: 'The cloth, poles, cords and streamers bend together: call root.userData.flex({ t, puff, tips, roll, dip, luff, hz, trail, whip, pitch }) once a frame (animate shows good values; it rewrites six small vertex buffers). '
    + 'Joint craft holds the resting tilt and the height; set root.userData.fly = true while it is ridden. Sockets gripL and gripR are where the hands go. Joint strap points at the flyer and strapEnd is its brass ring, which clips to a belt on Pip. '
    + 'Joints swift and swiftHead are the carved bird; it looks where you steer. In the flown picture the cloth does not cast a shadow on Pip, so he stays bright. In the game keep its shadow on the ground, which shows where you will land.',
};
