// Pip for the model gallery: the approved look (successor/style/pip/pip-looks-v5.html) with sockets to hold and wear things and
// poses for riding, driving and carrying. In the game the same design lives in src/play/player/pipkit.js.
import * as THREE from 'three';
import { TAU, V3, clamp, mix, sstep, loft, tube, ring, lock, lumpy, headGeo, paint, facePaint, poly, line, oval, } from './kit.js';
// ---------- rig: the same 19 joints for every style, so one set of animations drives them all
class Rig {
  constructor(D, { hull = 0, hullColor = 0.3 } = {}) {
    this.D = D; this.hull = hull; this.hullColor = hullColor; this.root = new THREE.Group(); this.tris = 0; this.meshes = 0; this.hullMats = new Map();
    const J = this.J = {}, j = (n, p, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); b.name = n; p.add(b); J[n] = b; return b; };
    j('hips', this.root, 0, D.hip, 0); j('spine', J.hips, 0, 0.02, 0); j('head', J.spine, 0, D.neck - D.hip - 0.02, 0);
    for (const [s, k] of [[-1, 'L'], [1, 'R']]) {
      j('arm' + k, J.spine, s * D.shX, D.shY - D.hip - 0.02, 0); j('fore' + k, J['arm' + k], 0, -D.a1, 0); j('hand' + k, J['fore' + k], 0, -D.a2, 0);
      j('leg' + k, J.hips, s * D.hipX, 0, 0); j('shin' + k, J['leg' + k], 0, -D.t1, 0); j('foot' + k, J['shin' + k], 0, -(D.hip - D.t1 - D.ankle), 0);
    }
    j('pom', J.head, 0, D.head * 2, 0);
    this.root.updateMatrixWorld(true); this.cur = {}; this.faces = null;
  }
  hullMat(mat) {
    let m = this.hullMats.get(mat); if (m) return m;
    const c = new THREE.Color(mat.userData.ink ?? 0x2a1a22); m = new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }); const w = this.hull * (mat.userData.inkW ?? 1);
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${w.toFixed(5)};`); }; m.customProgramCacheKey = () => 'hull' + w.toFixed(5);
    this.hullMats.set(mat, m); return m;
  }
  add(g, mat, parent, { p, r, s, bones, ys, blend = 0.05, shadow = true, recv = true, hull = true } = {}) {
    let m;
    if (bones) {
      const P = g.attributes.position, si = [], sw = [];
      for (let i = 0; i < P.count; i++) { const y = P.getY(i); let a = 0; for (let k = 1; k < ys.length; k++) if (y < ys[k] + blend) a = k; const t = a ? sstep(ys[a] + blend, ys[a] - blend, y) : 0; si.push(a, Math.max(0, a - 1), 0, 0); sw.push(a ? t : 1, a ? 1 - t : 0, 0, 0); }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      m = new THREE.SkinnedMesh(g, mat);
    } else m = new THREE.Mesh(g, mat);
    if (p) m.position.copy(p); if (r) m.rotation.set(...r); if (s) m.scale.set(...s); m.castShadow = shadow; m.receiveShadow = recv; m.frustumCulled = false; parent.add(m);
    let sk; if (bones) { this.root.updateMatrixWorld(true); sk = new THREE.Skeleton(bones); m.bind(sk, m.matrixWorld); }
    if (this.hull && hull) { const h = bones ? new THREE.SkinnedMesh(g, this.hullMat(mat)) : new THREE.Mesh(g, this.hullMat(mat)); h.frustumCulled = false; h.position.copy(m.position); h.rotation.copy(m.rotation); h.scale.copy(m.scale); parent.add(h); if (bones) { h.updateMatrixWorld(true); h.bind(sk, h.matrixWorld); } }
    this.tris += (g.index ? g.index.count : g.attributes.position.count) / 3; this.meshes++; return m;
  }
  chain(parent, x, y, z, n, len) { const b = []; let p = parent; for (let i = 0; i < n; i++) { const k = new THREE.Bone(); k.position.set(i ? 0 : x, i ? -len / n : y, i ? 0 : z); p.add(k); b.push(k); p = k; } return b; }
  each(fn) { fn('L', -1); fn('R', 1); }
  // -------- animation, driven by the same clock for all looks
  pose(t, mode, dt, F) {
    const J = this.J, D = this.D, c = this.cur, T = {}; const set = (k, v) => { T[k] = v; };
    const br = Math.sin(t * 2.1), s = Math.sin, A = F.armOut;
    set('hipY', br * 0.004); set('hipsX', 0); set('hipsY', 0); set('hipsZ', 0); set('spX', 0.02 + br * 0.015); set('spY', 0); set('hdX', -0.02 + br * 0.02); set('hdY', s(t * 0.7) * 0.16); set('hdZ', s(t * 0.9) * 0.04);
    for (const [k, sg] of [['L', -1], ['R', 1]]) { set('aX' + k, 0.06 + br * 0.02); set('aZ' + k, sg * (A + br * 0.025)); set('aY' + k, 0); set('eX' + k, -0.38); set('lX' + k, k === 'L' ? 0.02 : -0.06); set('lZ' + k, sg * F.stance); set('kX' + k, 0.05); set('fX' + k, 0); set('fY' + k, sg * 0.22); }
    set('tail', 0.12 + s(t * 1.7) * 0.05); set('tailW', 0.05);
    let y = 0, face = (t % 3.7) < 0.12 ? 1 : 0;
    if (mode === 'run') {
      const w = t * F.runSpeed, S = s(w), C = Math.cos(w); y = Math.abs(C) * F.bounce; face = face || 0;
      set('hipsX', F.lean); set('spX', F.lean * 0.7); set('spY', S * 0.28); set('hipsY', -S * 0.16); set('hipsZ', C * 0.04); set('hdX', -F.lean * 1.5); set('hdY', -S * 0.12); set('hdZ', 0);
      for (const [k, sg, q] of [['L', -1, S], ['R', 1, -S]]) { const lift = k === 'L' ? C : -C; set('lX' + k, -q * F.stride - 0.12); set('kX' + k, 0.25 + Math.max(0, lift) * F.knee + Math.max(0, -q) * 0.55); set('fX' + k, q * 0.25 + Math.max(0, -q) * 0.45); set('fY' + k, 0); set('lZ' + k, sg * 0.03); set('aX' + k, q * F.swing); set('aZ' + k, sg * (A * 0.75 + 0.1)); set('eX' + k, -1.35 + q * 0.35); }
      set('tail', 1.05 + s(w * 2) * 0.12); set('tailW', 0.28);
    } else if (mode === 'jump') {
      const T0 = 1.5, u = (t % T0) / T0, up = clamp((u - 0.16) / 0.56, 0, 1), air = u > 0.16 && u < 0.72; y = air ? 4 * up * (1 - up) * F.jumpH : 0;
      const cr = air ? 0 : u <= 0.16 ? s(u / 0.16 * Math.PI) : s(clamp((u - 0.72) / 0.2, 0, 1) * Math.PI) * 0.9;
      const drop = cr * F.crouch; set('hipY', -drop);
      for (const [k, sg] of [['L', -1], ['R', 1]]) {
        if (air) { const R = k === 'R'; set('lX' + k, R ? -1.05 : 0.35); set('kX' + k, R ? 1.35 : 0.65); set('fX' + k, 0.25); set('aX' + k, R ? -0.35 : 0.5); set('aZ' + k, sg * (R ? F.up || 2.75 : 0.75)); set('eX' + k, R ? -0.15 : -0.6); }
        else { set('lX' + k, -cr * 0.95); set('kX' + k, cr * 1.8); set('fX' + k, -cr * 0.85); set('aX' + k, cr * 0.8); set('aZ' + k, sg * (A + cr * 0.3)); }
      }
      set('spX', air ? -0.08 : cr * 0.35); set('hdX', air ? -0.22 : -cr * 0.2); set('hdY', 0); set('tail', air ? mix(-0.1, 1.9, up) : 0.2); set('tailW', 0.12); if (air) face = 2;
    } else if (mode === 'wave') {
      set('aXR', -0.25); set('aZR', (F.up || 2.45) + s(t * 9) * 0.1); set('eXR', 0); set('eZR', 0.35 + s(t * 9) * 0.42); set('spZ', -0.06); set('hdZ', 0.12); set('hdY', 0.05); set('aZL', -(A + 0.15)); set('hipY', Math.abs(s(t * 4.5)) * 0.012); face = 2;
    }
    if (this.extra) { delete T.spZ; delete T.eZR; this.extra(T, t); }
    T.eZR ??= 0; T.spZ ??= 0;
    const k = 1 - Math.exp(-dt * (mode === 'jump' ? 22 : 16)); for (const n in T) c[n] = c[n] === undefined ? T[n] : c[n] + (T[n] - c[n]) * k;
    this.root.position.y = y;
    J.hips.position.y = D.hip + c.hipY; J.hips.rotation.set(c.hipsX, c.hipsY, c.hipsZ); J.spine.rotation.set(c.spX, c.spY, c.spZ); J.head.rotation.set(c.hdX, c.hdY, c.hdZ);
    for (const n of ['L', 'R']) { J['arm' + n].rotation.set(c['aX' + n], c['aY' + n], c['aZ' + n]); J['fore' + n].rotation.set(c['eX' + n], 0, n === 'R' ? c.eZR : 0); J['leg' + n].rotation.set(c['lX' + n], 0, c['lZ' + n]); J['shin' + n].rotation.x = c['kX' + n]; J['foot' + n].rotation.set(c['fX' + n], c['fY' + n], 0); }
    const pv = this.pv ??= { x: 0, v: 0, y }; const acc = (y - pv.y) / Math.max(dt, 1e-3); pv.y = y; pv.v += (-pv.x * 160 - pv.v * 9 - acc * 14) * dt; pv.x = clamp(pv.x + pv.v * dt, -0.5, 0.5); J.pom.rotation.set(pv.x * 0.6 + (mode === 'run' ? -0.12 : 0), 0, s(t * 2.1 + 1) * 0.03);
    (this.tails || []).forEach((b, q) => b.forEach((n, i) => { n.rotation.x = (i ? 0.18 : 1) * c.tail * (F.tailK || 1) + (F.rest || 0) * (i ? -0.55 : 1) * (mode === 'stand' || mode === 'wave' ? 1 : 0.3) + s(t * (mode === 'run' ? 13 : 2.4) - i * 1.1 + q) * c.tailW * (i ? 1 : 0.4); n.rotation.z = (i ? 0 : (q ? -1 : 1) * 0.14) + s(t * 3 + q * 2 - i) * c.tailW * 0.5; }));
    if (this.faces && this.headMat && this.headMat.map !== this.faces[face]) this.headMat.map = this.faces[face];
  }
}

// ---------- parts every look shares; each look passes its own proportions and detail
function boot(P, k, sg, o, M) {
  const J = P.J['foot' + k], a = P.D.ankle, { w, l, z, shaft, seg = 20, rings = 14 } = o;
  P.add(loft([[-a * 0.86, w * 0.99, l * 0.98, z, 2.3], [-a * 0.5, w * 1.05, l * 1.02, z, 2.3], [-a * 0.05, w * 1.0, l * 0.88, z * 0.86, 2.2], [a * 0.35, w * 0.86, l * 0.62, z * 0.36, 2.1], [a * 0.8, w * 0.72, w * 0.8, z * 0.02], [shaft * 0.8, w * 0.7, w * 0.75, 0], [shaft, w * 0.7, w * 0.75, 0]], { seg, rings }), M.boot, J);
  P.add(loft([[-a, w * 1.08, l * 1.05, z, 2.5], [-a * 0.93, w * 1.13, l * 1.09, z, 2.5], [-a * 0.74, w * 1.12, l * 1.08, z, 2.5]], { seg, rings: 2 }), M.sole, J);
  if (M.bootCuff) P.add(ring(shaft, w * 0.72, w * 0.78, o.cuff, o.cuff * (o.cuffH || 1.1), { seg: Math.max(6, seg >> 1), rings: seg }), M.bootCuff, J);
}
function mitten(P, k, sg, o, M) {
  const J = P.J['hand' + k], r = o.r, seg = o.seg || 18;
  P.add(loft([[-r * 2.05, r * 0.3, r * 0.26, r * 0.05], [-r * 1.93, r * 0.66, r * 0.52, r * 0.05], [-r * 1.5, r * 0.96, r * 0.7, r * 0.03], [-r * 0.85, r * 1.0, r * 0.74], [-r * 0.25, r * 0.72, r * 0.64], [0, r * 0.62, r * 0.6]].map((q) => [q[0], q[2], q[1], q[3], 2.15]), { seg, rings: o.rings || 14 }), M.mitten, J);
  P.add(tube([V3(0, -r * 0.45, r * 0.45), V3(-sg * r * 0.12, -r * 0.75, r * 0.95), V3(-sg * r * 0.2, -r * 1.15, r * 1.2)], (v) => r * 0.36 * Math.sqrt(1 - Math.pow(v, 5) * 0.92), (v) => r * 0.36 * Math.sqrt(1 - Math.pow(v, 5) * 0.92), { seg: Math.max(6, seg >> 1), rings: o.tr || 7, up: V3(1, 0, 0) }), M.mitten, J);
  P.add(loft([[-r * 0.3, r * 0.66, r * 0.7], [-r * 0.24, r * 0.84, r * 0.88], [r * 0.28, r * 0.88, r * 0.92], [r * 0.36, r * 0.7, r * 0.74]], { seg, rings: o.cuffR || 6, f: o.rib }), M.mittenCuff, J);
}
// ===================================================================
// Pip in the Wind Waker style, with the original's face. `lo` builds the 3DS version of the same design.
// ===================================================================
const ramp = (steps, w = 128) => { const d = new Uint8Array(w); for (let i = 0; i < w; i++) d[i] = Math.round(255 * steps(i / (w - 1))); const t = new THREE.DataTexture(d, w, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const COL = { skin: '#ffcf9e', nose: '#ff9f86', hat: '#1fc4b2', cuff: '#12978a', pom: '#ffd23f', shirt: '#ff8a3d', shorts: '#3a4db0', scarf: '#ee414a', mitten: '#ffdf55', boot: '#95522d', sole: '#5a3018', hair: '#8a4820' };

// q: how finely he is cut. 1.35 = the in-game 3DS cut, 2 = the gallery default, 4+ = as smooth as the style page
export function buildPip(q = 2, col = {}) {
  const lo = false;
  const D = { hip: 0.345, neck: 0.755, shX: 0.205, shY: 0.655, a1: 0.11, a2: 0.1, hipX: 0.128, t1: 0.11, ankle: 0.115, head: 0.35 };
  const P = new Rig(D), J = P.J, M = {}, B = 0.86, n = (a, b) => b === 0 ? a : b === 1 ? Math.max(1, Math.round(q)) : Math.min(a, Math.max(3, Math.round(b * q)));
  const gm = ramp((x) => sstep(0.4, 0.44, x)), mat = (c, map) => new THREE.MeshToonMaterial({ color: map ? 0xffffff : c, map: map || null, gradientMap: gm });
  const px = (t) => { if (lo) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; } return t; };
  // the 3DS version pushes the colours a little bolder
  const C = Object.fromEntries(Object.entries({ ...COL, ...col }).map(([k, c]) => { if (!lo) return [k, c]; const q = {}, o = new THREE.Color(c); o.getHSL(q); return [k, '#' + o.setHSL(q.h, Math.min(1, q.s * 1.2), q.l * (k === 'skin' ? 1 : 0.95)).getHexString()]; }));
  for (const k in C) M[k] = mat(C[k]);
  M.hatS = mat(0, px(paint(8, 128, (g, w, h) => { g.fillStyle = C.hat; g.fillRect(0, 0, w, h); g.fillStyle = '#fffaf0'; g.fillRect(0, Math.round(h * 0.6), w, Math.round(h * 0.17)); })));
  M.tailS = mat(0, px(paint(8, 128, (g, w, h) => { g.fillStyle = C.scarf; g.fillRect(0, 0, w, h); g.fillStyle = C.pom; g.fillRect(0, Math.round(h * 0.78), w, Math.round(h * 0.12)); })));

  // ---- the original's face: wide-set white ovals, plain black pupils, no brows, round pink cheeks, a tiny dark mouth
  const face = (mode) => px(facePaint(512, (g) => {
    g.fillStyle = C.skin; g.fillRect(-1.2, -1.2, 2.4, 2.4);
    for (const s of [-1, 1]) {
      oval(g, s * 0.62, -0.27, 0.165, 0.12, '#ff9a8a'); g.save(); g.translate(s * 0.335, 0.08);
      if (mode === 1) line(g, [[-0.15, -0.02], [0, -0.14, 0.15, -0.02]], '#15152a', 0.055);
      else { oval(g, 0, 0, 0.205, 0.295, '#ffffff'); oval(g, -s * 0.012, -0.012, 0.13, 0.19, '#15152a'); oval(g, -s * 0.012 + 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
      g.restore();
    }
    if (mode === 2) { oval(g, 0, -0.54, 0.16, 0.14, '#15152a'); g.save(); g.beginPath(); g.ellipse(0, -0.54, 0.16, 0.14, 0, 0, TAU); g.clip(); oval(g, 0, -0.66, 0.12, 0.08, '#ff7a72'); g.restore(); }
    else oval(g, 0, -0.485, 0.155, 0.052, '#15152a');
  }));
  P.faces = [face(0), face(1), face(2)]; M.head = P.headMat = mat(0, P.faces[0]);

  // ---- body: one round bean, shorts underneath, sleeves and legs that bend
  const sc = (l, y) => l.map((q) => [q[0] * y, q[1] * B, q[2] * B]);
  P.add(loft(sc([[-0.012, 0.268, 0.25], [-0.004, 0.298, 0.278], [0.03, 0.307, 0.286], [0.1, 0.297, 0.275], [0.2, 0.262, 0.24], [0.31, 0.206, 0.19], [0.39, 0.135, 0.13], [0.43, 0.08, 0.08]], (D.neck - D.hip) / 0.46), { seg: n(40, 12), rings: n(28, 7) }), M.shirt, J.spine);
  P.add(loft(sc([[-0.165, 0.08, 0.08], [-0.15, 0.17, 0.16], [-0.09, 0.268, 0.25], [-0.02, 0.294, 0.274], [0.03, 0.275, 0.255]], 0.8), { seg: n(40, 12), rings: n(16, 4) }), M.shorts, J.hips);
  const legL = D.hip - D.ankle, lr = 0.092, a = D.ankle, w = 0.135, r = 0.108, L = D.a1 + D.a2;
  P.each((k, s) => {
    P.add(loft([[-legL - 0.02, lr * 0.9, lr * 0.9], [-legL * 0.7, lr * 1.02, lr * 1.04], [-legL * 0.35, lr * 1.02, lr * 1.05], [0.03, lr, lr]], { seg: n(24, 8), rings: n(14, 4) }), M.shorts, J['leg' + k], { bones: [J['leg' + k], J['shin' + k]], ys: [0, -D.t1] });
    const f = J['foot' + k], h = J['hand' + k];
    P.add(loft([[-a * 0.8, w * 0.95, w * 1.3, 0.052], [-a * 0.5, w * 1.04, w * 1.42, 0.056], [-a * 0.05, w * 1.0, w * 1.3, 0.05], [a * 0.3, w * 0.86, w * 1.0, 0.026], [a * 0.58, w * 0.74, w * 0.78, 0.004], [a * 0.72, w * 0.7, w * 0.72, 0]], { seg: n(32, 10), rings: n(18, 5) }), M.boot, f);
    P.add(loft([[-a, w * 0.98, w * 1.36, 0.054], [-a * 0.94, w * 1.05, w * 1.45, 0.056], [-a * 0.72, w * 1.05, w * 1.45, 0.056], [-a * 0.66, w * 0.98, w * 1.36, 0.054]], { seg: n(32, 10), rings: n(5, 3) }), M.sole, f);
    P.add(loft([[-L, 0.062, 0.064], [-L * 0.6, 0.07, 0.073], [-L * 0.25, 0.079, 0.083], [0.02, 0.08, 0.084], [0.07, 0.045, 0.05], [0.082, 0.01, 0.01]], { seg: n(24, 8), rings: n(20, 6) }), M.shirt, J['arm' + k], { bones: [J['arm' + k], J['fore' + k]], ys: [0, -D.a1], blend: 0.045 });
    P.add(new THREE.SphereGeometry(r, n(28, 9), n(20, 7)), M.mitten, h, { p: V3(0, -r * 0.92, 0), s: [0.9, 1.08, 1] });
    P.add(new THREE.SphereGeometry(r * 0.42, n(16, 6), n(12, 5)), M.mitten, h, { p: V3(-s * r * 0.35, -r * 0.6, r * 0.92), s: [0.9, 1.25, 1], r: [-0.5, 0, 0] });
    P.add(ring(-0.005, 0.058, 0.06, 0.026, 0.026, { rings: n(28, 9), seg: n(12, 5) }), M.mitten, h);
  });
  P.add(new THREE.SphereGeometry(0.052, n(24, 8), n(16, 6)), M.pom, J.spine, { p: V3(0, 0.17, 0.248 * B), s: [1, 1, 0.45], r: [-0.25, 0, 0] });
  const ny = D.neck - D.hip - 0.035; P.add(ring(ny, 0.165 * B, 0.158 * B, 0.074, 0.066, { rings: n(44, 14), seg: n(16, 7) }), M.scarf, J.spine);
  P.tails = [[0.05, 0.34], [-0.03, 0.26]].map(([x, len]) => { const b = P.chain(J.spine, x, ny, -0.225 * B, 3, len); P.add(loft([[-len, 0.07, 0.016, 0, 3.4], [-len * 0.6, 0.068, 0.02, 0, 3.2], [-len * 0.2, 0.056, 0.026, 0, 2.6], [0.01, 0.04, 0.03]], { seg: n(20, 8), rings: n(18, 5) }), M.tailS, b[0], { bones: b, ys: [0, -len / 3, -len * 2 / 3] }); return b; });

  // ---- head
  const H = new THREE.Group(); H.position.y = D.head; J.head.add(H); H.updateMatrixWorld(true);
  const hr = [0.4, 0.37, 0.37], k0 = hr[0] / 0.37, nr = 0.06;
  P.add(headGeo({ r: hr, ws: n(56, 18), hs: n(40, 12), jaw: 0.02, cheek: 0.06, soft: 0.8 }), M.head, H, { recv: false });
  P.add(new THREE.SphereGeometry(nr, n(28, 8), n(20, 6)), M.nose, H, { p: V3(0, -0.055 * k0, hr[2] * 0.985 + nr * 0.3), s: [1.12, 0.95, 0.9], recv: false });
  for (const s of [-1, 1]) P.add(new THREE.SphereGeometry(0.075 * k0, n(20, 7), n(14, 6)), M.skin, H, { p: V3(s * hr[0] * 1.02, -0.02, -0.01), s: [0.5, 1, 0.8], recv: false });
  // hair: sideburns, a tuft at the front and a soft round back
  const lk = (w, th, ...q) => P.add(lock(q.map((c) => V3(c[0] * k0, c[1] * k0, c[2] * k0)), w * k0, th * k0, { seg: n(12, 6), rings: n(12, 5), c: V3(0, 0, 0), pow: 0.6 }), M.hair, H, { recv: false });
  for (const s of [-1, 1]) { lk(0.055, 0.026, [s * 0.32, 0.17, 0.11], [s * 0.362, 0.07, 0.115], [s * 0.35, -0.02, 0.125]).userData.hair = 'sides'; lk(0.09, 0.045, [s * 0.24, 0.1, -0.2], [s * 0.31, -0.06, -0.21], [s * 0.34, -0.16, -0.25]); }
  lk(0.1, 0.05, [0, 0.1, -0.3], [0, -0.1, -0.345], [0.02, -0.21, -0.37]); lk(0.085, 0.035, [0.1, 0.25, 0.24], [0.02, 0.215, 0.335], [-0.11, 0.185, 0.335]).userData.hair = 'fringe'; // tagged so that a hat can hide them
  P.add(loft([[-0.2, 0.17, 0.12, -0.16], [-0.12, 0.31, 0.21, -0.13], [0.02, 0.362, 0.27, -0.1], [0.16, 0.34, 0.28, -0.07]].map((q) => q.map((x) => x * k0)), { seg: n(36, 14), rings: n(12, 5) }), M.hair, H, { recv: false });
  // the hat: tall dome tipping back to a soft point, fat rolled brim, white stripe, big bobble
  const hat = new THREE.Group(); hat.position.set(0, 0.165 * k0, -0.015); hat.rotation.x = -0.17; H.add(hat);
  P.add(loft([[0.0, 0.365, 0.36], [0.09, 0.372, 0.366], [0.2, 0.338, 0.333, -0.012], [0.31, 0.25, 0.246, -0.05], [0.415, 0.14, 0.14, -0.1], [0.47, 0.05, 0.05, -0.135], [0.48, 0.01, 0.01, -0.14]].map((q) => q.map((x) => x * k0)), { seg: n(40, 14), rings: n(28, 9) }), M.hatS, hat, { recv: false });
  P.add(ring(0.045 * k0, 0.365 * k0, 0.36 * k0, 0.066 * k0, 0.074 * k0, { rings: n(56, 18), seg: n(18, 7) }), M.cuff, hat, { recv: false });
  const pr = 0.128 * k0; J.pom.position.set(0, D.head + 0.615 * k0, -0.225 * k0);
  P.add(lumpy(new THREE.IcosahedronGeometry(pr, n(10, 1)), (v) => { const q = v.clone().normalize(); v.multiplyScalar(1 + n(0.035, 0) * (Math.sin(q.x * 7 + 1) * Math.sin(q.y * 7) + Math.sin(q.z * 7 + 2) * Math.sin(q.y * 6 + 1))); }), M.pom, J.pom, { p: V3(0, pr * 0.72, 0) });
  P.G = { H, hat };
  P.F = { armOut: 0.62, rest: 0.34, up: 2.2, stance: 0, runSpeed: 13, bounce: 0.06, lean: 0.14, stride: 0.95, knee: 0.9, swing: 0.95, jumpH: 0.55, crouch: 0.06 };
  return P;
}

// ---------- Pip as the gallery uses him: game scale (metres), sockets, and extra poses on top of the style page's four
// const pip = makePip(); scene.add(pip.root); pip.pose(t, 'stand', dt); pip.J.handR.add(sword)
// sockets (add things here, they move with him): handL handR (palm, +Y toward the wrist), foreL foreR, footL footR (sole centre), head
//   (centre of the head), hatTop, back (between the shoulders, +Z out of his back is -Z), chest, neck, hips
// poses: stand run jump wave | hold (right hand forward, for swords and tools) carry (both hands overhead) aim (both hands forward)
//   sit ride drive glide (hanging from a bar) crouch cheer fall
export const PIP_SCALE = 1.25; // style-page units to metres in the game
export function makePip({ q = 1.6, colors = {} } = {}) {
  const P = buildPip(q, colors), J = P.J, D = P.D, root = new THREE.Group(); root.name = 'pip'; P.root.scale.setScalar(PIP_SCALE); root.add(P.root);
  const S = {}, sock = (n, parent, x, y, z) => { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); o.scale.setScalar(1 / PIP_SCALE); parent.add(o); S[n] = o; return o; };
  const r = 0.108; for (const [k, s] of [['L', -1], ['R', 1]]) { sock('hand' + k, J['hand' + k], 0, -r * 0.92, 0); sock('fore' + k, J['fore' + k], 0, -D.a2 * 0.5, 0); sock('foot' + k, J['foot' + k], 0, -D.ankle, 0.05); }
  sock('head', P.G.H, 0, 0, 0); sock('hatTop', J.pom, 0, 0.2, 0); sock('back', J.spine, 0, D.neck - D.hip - 0.12, -0.215); sock('chest', J.spine, 0, 0.19, 0.215); sock('neck', J.spine, 0, D.neck - D.hip - 0.035, 0); sock('hips', J.hips, 0, 0, 0);
  const extra = { // each edits the target angles of the standing pose
    hold: (T) => { T.aXR = -1.25; T.aZR = 0.25; T.eXR = -0.35; },
    carry: (T) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['aX' + k] = -0.15; T['aZ' + k] = s * 2.65; T['eX' + k] = -0.1; } },
    aim: (T) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['aX' + k] = -1.45; T['aZ' + k] = s * 0.05; T['aY' + k] = s * -0.45; T['eX' + k] = -0.15; } },
    sit: (T) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['lX' + k] = -1.45; T['kX' + k] = 0.95; T['lZ' + k] = s * 0.12; T['aX' + k] = -0.35; T['eX' + k] = -0.4; } },
    ride: (T, t) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['lX' + k] = -0.75; T['kX' + k] = 0.7; T['lZ' + k] = s * 0.85; T['aX' + k] = -1.0; T['aZ' + k] = s * 0.18; T['eX' + k] = -0.5; } T.spX = 0.08 + Math.sin(t * 6) * 0.02; },
    drive: (T, t) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['lX' + k] = -1.4; T['kX' + k] = 0.35; T['lZ' + k] = s * 0.16; T['aX' + k] = -1.25; T['aZ' + k] = s * 0.12; T['eX' + k] = -0.3; } T.spX = -0.06; T.hdY = Math.sin(t * 0.9) * 0.2; },
    glide: (T, t) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['aX' + k] = -2.7; T['aZ' + k] = s * 0.1; T['eX' + k] = -0.1; T['lX' + k] = 0.55 + Math.sin(t * 2 + s) * 0.06; T['kX' + k] = 0.35; } T.spX = 0.35; T.hdX = -0.45; T.tail = 1.2; T.tailW = 0.25; },
    crouch: (T) => { T.hipY = -0.075; for (const k of ['L', 'R']) { T['lX' + k] = -1.15; T['kX' + k] = 1.95; T['fX' + k] = -0.8; } T.spX = 0.4; T.hdX = -0.3; },
    cheer: (T, t) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['aX' + k] = -0.1; T['aZ' + k] = s * (2.35 + Math.sin(t * 9) * 0.12); T['eX' + k] = -0.1; } T.hdX = -0.18; },
    fall: (T, t) => { for (const [k, s] of [['L', -1], ['R', 1]]) { T['aZ' + k] = s * (1.7 + Math.sin(t * 14 + s) * 0.25); T['lX' + k] = s * 0.4; T['kX' + k] = 0.5; } T.tail = 2; T.tailW = 0.3; },
  };
  // hands go exactly where you say (grip a wheel, a bar, reins): pass world points and call after pose()
  const v = V3(0, 0, 0), a = V3(0, 0, 0), b = V3(0, 0, 0), qx = new THREE.Quaternion(), qp = new THREE.Quaternion();
  const reach = (k, world) => { const arm = J['arm' + k], fore = J['fore' + k]; root.updateMatrixWorld(true); fore.rotation.set(0, 0, 0); arm.getWorldPosition(a); b.copy(world).sub(a).normalize(); arm.parent.getWorldQuaternion(qp).invert(); b.applyQuaternion(qp); qx.setFromUnitVectors(v.set(0, -1, 0), b); arm.quaternion.copy(qx); root.updateMatrixWorld(true); };
  return { root, rig: P, J: S, joints: J, D, reach, pose(t, mode = 'stand', dt = 1 / 60) { P.extra = extra[mode] || null; P.pose(t, extra[mode] ? (mode === 'cheer' ? 'wave' : 'stand') : mode, dt, P.F); return root; } };
}
