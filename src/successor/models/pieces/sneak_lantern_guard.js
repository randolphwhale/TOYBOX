// Lantern Guard: a pompous toy night-watchman. Heavy brass-buttoned coat, tiny legs, a bell-shaped helmet two sizes too big that
// keeps slipping over his eyes, a proper brass lantern in front and a jingling ring of keys behind (what you see when you sneak up).
import * as K from '../kit.js';
const { V3, TAU, THREE, clamp, mix, sstep, loft, tube, ring, lathe, extrude, ball, place, tint, merge } = K;
const C = { coat: '#3d66dc', coatDk: '#2f50b8', navy: '#28316f', trouser: '#343c7c', brass: '#f2b233', steel: '#98a6c0', steelDk: '#54607a', red: '#ee3f45', skin: '#ffcf9e', nose: '#ff9478', hair: '#8a4320', glove: '#fff6e4', boot: '#39334a', sole: '#211d2e', mouth: '#5a1626' };
const LOOK = { // what each size changes
  s: { helm: 1.2, slip: -0.004, stache: 0.62, stacheC: '#c9702e', chest: 0.93, eyes: 'big', lamp: 1.22 },
  m: { helm: 1, slip: 0, stache: 1, stacheC: C.hair, chest: 1, lamp: 1 },
  l: { helm: 0.98, slip: 0.005, stache: 1.2, stacheC: '#5b3426', chest: 1.06, lamp: 0.95, stripes: true },
  xl: { helm: 0.95, slip: 0.01, stache: 1.36, stacheC: '#f3efe6', chest: 1.12, lamp: 0.9, stripes: true, sash: true, comb: true },
};
const D = { hip: 0.31, waist: 0.465, neck: 0.905, shX: 0.4, shY: 0.79, upper: 0.155, fore: 0.135, hipX: 0.15, thigh: 0.085, ankle: 0.135 };
const HEAD = 0.21, HK = 1.28, YK = 0.86; // head centre above the head joint; how much bigger the head and shorter the body are than first drawn
const ONHEAD = new Set(['head', 'stache', 'mouth', 'helmet', 'browL', 'browR']);

// ---------- pictures
const E = { sleepy: 0, left: 1, right: 2, shut: 3, wide: 4, angry: 5, dizzy: 6 };
function faceTex(mode, big) {
  return K.sticker(128, (g) => { // 1.5 wide, units: 1 = 0.18 m
    for (const s of [-1, 1]) K.oval(g, s * 1.12, -0.42, 0.25, 0.18, '#ff9a86');
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * 0.55, 0.2);
      const w = 0.36, h = big ? 0.56 : 0.5, ink = '#15152a';
      if (mode === E.shut) K.line(g, [[-w, 0.0], [0, -0.32, w, 0.0]], ink, 0.12);
      else if (mode === E.dizzy) { K.oval(g, 0, 0, w * 1.05, h * 0.95, '#fff'); g.strokeStyle = ink; g.lineWidth = 0.085; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 2.1 * s, r = 0.02 + i / 40 * 0.26; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.15); } g.stroke(); }
      else {
        const wide = mode === E.wide, lx = mode === E.left ? -0.13 : mode === E.right ? 0.13 : -s * 0.05, W = wide ? w * 1.1 : w, H = wide ? h * 1.16 : h;
        g.save(); g.beginPath(); g.ellipse(0, 0, W, H, 0, 0, TAU); g.clip(); K.oval(g, 0, 0, W, H, '#fff');
        const k = wide ? 0.62 : 1, py = mode === E.angry ? -0.08 : wide ? 0 : -0.09; K.oval(g, lx, py, 0.2 * k, 0.28 * k, ink); K.oval(g, lx + 0.07 * k, py + 0.11 * k, 0.075 * k, 0.085 * k, '#fff');
        if (!wide) { const lid = big ? 0.34 : mode === E.angry ? 0.2 : 0.13, sl = mode === E.angry ? 0.2 : -0.05; // heavy lids: sleepy droops outward, angry slants inward
          K.poly(g, [[-0.6, 0.8], [0.6, 0.8], [0.6, lid + s * sl], [-0.6, lid - s * sl]], '#eba97c'); K.line(g, [[-0.6, lid - s * sl], [0.6, lid + s * sl]], '#7a3d2a', 0.06); }
        g.restore();
      }
      g.restore();
    }
  }, 1.5);
}
const coatTex = (sash) => K.paint(256, 128, (g, w, h) => { // front is the middle of the picture
  g.fillStyle = C.coat; g.fillRect(0, 0, w, h);
  const Y = (v) => h * (1 - v), panel = (k) => { g.beginPath(); g.moveTo(w * (0.5 - 0.075 * k), Y(0)); g.bezierCurveTo(w * (0.5 - 0.09 * k), Y(0.3), w * (0.5 - 0.15 * k), Y(0.5), w * (0.5 - 0.15 * k), Y(0.86)); g.lineTo(w * (0.5 + 0.15 * k), Y(0.86)); g.bezierCurveTo(w * (0.5 + 0.15 * k), Y(0.5), w * (0.5 + 0.09 * k), Y(0.3), w * (0.5 + 0.075 * k), Y(0)); g.closePath(); };
  panel(1); g.fillStyle = C.brass; g.fill(); panel(0.86); g.fillStyle = '#5c86f2'; g.fill();
  g.strokeStyle = C.coatDk; g.lineWidth = 3; for (const x of [0.006, 0.994]) { g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * x, h); g.stroke(); }
  if (sash) { g.strokeStyle = C.red; g.lineWidth = 17; g.beginPath(); g.moveTo(w * 0.29, Y(0.98)); g.lineTo(w * 0.7, Y(0.02)); g.stroke(); g.beginPath(); g.moveTo(w * 0.29, Y(0.98)); g.lineTo(w * -0.3, Y(0.02)); g.stroke(); g.beginPath(); g.moveTo(w * 1.29, Y(0.98)); g.lineTo(w * 0.7, Y(0.02)); g.stroke(); }
});
const fade = (fn) => K.paint(64, 64, (g, w, h) => { const im = g.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * clamp(fn((i + 0.5) / w, 1 - (j + 0.5) / h), 0, 1); } g.putImageData(im, 0, 0); });
let shared; const sharedTex = () => (shared ??= {
  halo: fade((u, v) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; return Math.pow(clamp(1 - r, 0, 1), 1.8) * 0.75; }),
  glass: K.paint(32, 64, (g, w, h) => { K.vgrad(g, w, h, [[0, '#ff9a2e'], [0.35, '#ffd566'], [0.62, '#fffbe0'], [0.85, '#ffd25a'], [1, '#ff9a2e']]); }),
  fan: fade((u, v) => (0.68 * Math.pow(1 - v, 0.7) + 0.2 + 0.35 * sstep(0.86, 0.94, v) + 0.18 * (1 - sstep(0.02, 0.1, Math.min(u, 1 - u)))) * sstep(0, 0.035, u) * sstep(1, 0.965, u) * sstep(1, 0.97, v) * sstep(0, 0.06, v)),
});

// ---------- one skin for everything: every part is welded rigidly to its joint and merged by material, so he costs very few draws
function skinner(M) {
  const names = Object.keys(M.J).filter((n) => M.J[n].isBone), bags = {}; M.root.updateMatrixWorld(true);
  const put = (key, geo, color, joint, o) => {
    if (o) place(geo, o); if (ONHEAD.has(joint)) geo.scale(HK, HK, HK); if (color) tint(geo, () => color); if (!geo.attributes.color) tint(geo, () => 1);
    if (typeof joint === 'string') geo.applyMatrix4(M.J[joint].matrixWorld);
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { if (typeof joint === 'string') { si[i * 4] = names.indexOf(joint); sw[i * 4] = 1; } else joint(p.getX(i), p.getY(i), p.getZ(i)).forEach(([n, w], c) => { si[i * 4 + c] = names.indexOf(n); sw[i * 4 + c] = w; }); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bags[key] ??= []).push(geo);
  };
  return { put, done(mats) { for (const k in bags) { const m = M.skin(merge(bags[k]), mats[k], names, { receive: k !== 'skin' });
    m.updateWorldMatrix = function (up, down) { THREE.Object3D.prototype.updateWorldMatrix.call(this, up, down); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; } // keeps measured sizes right when he is scaled
     return Object.fromEntries(Object.entries(bags).map(([k, l]) => [k, l.map((g) => g.index.count / 3)])); } };
}

function build(opts = {}) {
  const L = LOOK[opts.size] || LOOK.m, M = new K.Model('lantern_guard'), T = sharedTex(), f = L.chest, W = D.waist;
  // ---- joints
  M.joint('hips', null, [0, D.hip, 0]); M.joint('spine', 'hips', [0, W - D.hip, 0]); M.joint('skirt', 'spine', [0, 0, 0]); M.joint('head', 'spine', [0, D.neck - W, 0.02]);
  const hj = (n, x, y, z) => M.joint(n, 'head', [x * HK, y * HK, z * HK]); hj('stache', 0, HEAD - 0.125, 0.262); hj('mouth', 0, HEAD - 0.185, 0.215); hj('helmet', 0, HEAD + 0.125 + L.slip, -0.005);
  M.joint('keys', 'spine', [-0.12, -0.035, -0.325 * f]);
  M.each((s, k) => {
    hj('brow' + k, s * 0.1, HEAD + 0.105, 0.262);
    M.joint('arm' + k, 'spine', [s * D.shX * f, D.shY - W, 0]); M.joint('epau' + k, 'spine', [s * (D.shX * f - 0.005), D.shY - W + 0.088, 0]); M.joint('fore' + k, 'arm' + k, [0, -D.upper, 0]); M.joint('hand' + k, 'fore' + k, [0, -D.fore, 0]);
    M.joint('leg' + k, 'hips', [s * D.hipX, 0, 0]); M.joint('shin' + k, 'leg' + k, [0, -D.thigh, 0]); M.joint('foot' + k, 'shin' + k, [0, -(D.hip - D.thigh - D.ankle), 0]);
  });
  M.joint('lantern', 'handR', [0, -0.1, 0.0]);
  const S = skinner(M), P = S.put;

  const sy = (q) => [q[0] * YK, ...q.slice(1)];
  // ---- coat: puffed chest over a nipped waist (its own mesh for the painted front)
  const coat = loft([[-0.03, 0.31, 0.275, 0], [0.04, 0.325, 0.295, 0.005], [0.14, 0.385 * f, 0.36 * f, 0.025], [0.26, 0.445 * f, 0.4 * f, 0.03], [0.36, 0.43 * f, 0.36 * f, 0.015], [0.45, 0.31 * f, 0.265 * f, 0.01], [0.51, 0.17, 0.17, 0.02]].map(sy), { seg: 22, rings: 9, capA: false, capB: false });
  K.shadeBelow(coat, -0.04, 0.13, 0.74);
  M.add(coat, K.mat('#ffffff', { finish: 'satin', map: coatTex(L.sash) }), 'spine');
  // skirt: flared, with soft folds, turned under at the hem so it is finished inside
  const fold = (u, v, y) => 1 + 0.055 * Math.cos(u * TAU * 7 + Math.PI) * sstep(-0.05, -0.27, y);
  P('cloth', K.shadeBelow(loft([[-0.09, 0.26, 0.23], [-0.2, 0.37, 0.34], [-0.265, 0.435, 0.405], [-0.24, 0.46, 0.43], [-0.15, 0.4, 0.37], [-0.07, 0.34, 0.305], [0.0, 0.305, 0.27]].map(sy), { seg: 35, rings: 6, f: fold, capB: false }), -0.02, -0.16, 0.7), C.coat, 'skirt');
  P('cloth', loft([[-0.27, 0.42, 0.39], [-0.29, 0.455, 0.425], [-0.262, 0.478, 0.448], [-0.215, 0.462, 0.432], [-0.205, 0.43, 0.4]].map(sy), { seg: 35, rings: 3, f: fold, capA: false, capB: false }), C.navy, 'skirt');
  // belt, buckle, buttons
  P('cloth', loft([[-0.05, 0.31, 0.275], [-0.045, 0.34, 0.305], [0.035, 0.345, 0.312], [0.045, 0.32, 0.288]], { seg: 22, rings: 3, capA: false, capB: false }), C.navy, 'spine');
  P('metal', extrude([[-0.075, -0.055], [0.075, -0.055], [0.075, 0.055], [-0.075, 0.055]], 0.035, { bevel: 0.012, bevelSeg: 1, holes: [[[-0.04, -0.025], [-0.04, 0.025], [0.04, 0.025], [0.04, -0.025]]] }), C.brass, 'spine', { p: [0, -0.003, 0.312] });
  const ray = new THREE.Raycaster(), skin1 = new THREE.Mesh(coat, new THREE.MeshBasicMaterial({ side: 2 })); skin1.updateMatrixWorld();
  const onCoat = (x, y, dz = 1) => { ray.set(V3(x, y, 2 * dz), V3(0, 0, -dz)); const h = ray.intersectObject(skin1)[0], n = h.face.normal; return { p: h.point, r: [Math.atan2(-n.y, Math.hypot(n.x, n.z)) , Math.atan2(n.x, n.z), 0, 'YXZ'] }; };
  const button = (r) => place(lathe([[r, 0], [r, r * 0.35], [r * 0.7, r * 0.7], [0, r * 0.8]], { seg: 8, smoothing: 1 }), { r: [Math.PI / 2, 0, 0] });
  for (const [x, y] of [[0.075, 0.105], [0.105, 0.2], [0.115, 0.295]]) for (const s of [-1, 1]) { const q = onCoat(s * x, y); P('metal', button(0.032), C.brass, 'spine', q); }
  for (const s of [-1, 1]) P('metal', button(0.028), C.brass, 'spine', onCoat(s * 0.07, 0.1, -1));
  // stand-up collar, brass edge
  P('cloth', loft([[0.43, 0.2, 0.19, 0.02], [0.45, 0.245, 0.235, 0.02], [0.53, 0.262, 0.255, 0.03], [0.555, 0.25, 0.243, 0.03], [0.545, 0.225, 0.218, 0.03], [0.5, 0.2, 0.19, 0.03]].map((q) => [q[0] * YK, q[1] * 1.12, q[2] * 1.12, q[3]]), { seg: 20, rings: 5, capA: false, capB: false }), C.navy, 'spine');
  P('metal', ring(0.553 * YK, 0.284, 0.276, 0.014, 0.014, { cz: 0.03, seg: 4, rings: 22 }), C.brass, 'spine');

  // ---- arms and legs, bending without seams
  const two = (hi, lo, y0, b) => (x, y) => { const k = x < 0 ? 'L' : 'R', t = sstep(y0 + b, y0 - b, y); return [[hi + k, 1 - t], [lo + k, t]]; };
  M.each((s, k) => {
    const x = s * D.shX * f, y = D.shY, A = D.upper + D.fore;
    P('cloth', K.shadeBelow(loft([[-A, 0.078, 0.08], [-A * 0.75, 0.088, 0.09], [-A * 0.4, 0.1, 0.105], [-0.03, 0.115, 0.12], [0.05, 0.09, 0.1], [0.08, 0.03, 0.035]], { seg: 11, rings: 6, capA: false, capB: false }).translate(x, y, 0), y - A, y - A * 0.4, 0.82), C.coat, two('arm', 'fore', y - D.upper, 0.05));
    // epaulette: a padded brass board with a scalloped fringe
    P('metal', lathe([[0.0, -0.01], [0.105, -0.03], [0.125, -0.005], [0.105, 0.025], [0, 0.045]], { seg: 18, smoothing: 1 }), C.brass, 'epau' + k, { r: [0, 0, -s * 0.34], s: [1.18, 1.15, 1.15] });
    P('cloth', loft([[-0.07, 0.125, 0.125], [-0.075, 0.152, 0.152], [-0.035, 0.132, 0.132], [-0.005, 0.105, 0.105]], { seg: 24, rings: 3, capB: false, f: (u, v) => 1 + 0.06 * Math.cos(u * TAU * 12) * (1 - v) }), '#ffd766', 'epau' + k, { r: [0, 0, -s * 0.34], s: [1.18, 1.15, 1.15] });
    // cuff, glove
    P('cloth', loft([[-0.045, 0.085, 0.087], [-0.04, 0.104, 0.106], [0.05, 0.112, 0.115], [0.058, 0.09, 0.092]], { seg: 14, rings: 3 }), C.navy, 'hand' + k);
    P('metal', button(0.02), C.brass, 'hand' + k, { p: [s * 0.107, 0.005, 0], r: [0, s * Math.PI / 2, 0] });
    if (L.stripes) for (const j of [0, 1]) P('cloth', tube([V3(s * 0.05, -0.1 + j * 0.05, 0.088), V3(s * 0.108, -0.135 + j * 0.05, 0.02), V3(s * 0.108, -0.135 + j * 0.05, -0.02), V3(s * 0.05, -0.1 + j * 0.05, -0.088)], 0.012, 0.013, { seg: 5, rings: 8 }), '#ffd766', 'arm' + k);
    P('skin', loft([[-0.198, 0.02, 0.025], [-0.185, 0.056, 0.066], [-0.14, 0.079, 0.092], [-0.09, 0.081, 0.092], [-0.045, 0.064, 0.07], [-0.02, 0.066, 0.068]], { seg: 10, rings: 6, capB: false }), C.glove, 'hand' + k);
    P('skin', ball(0.032, 0.05, 0.034, 8), C.glove, 'hand' + k, { p: [-s * 0.045, -0.095, 0.07], r: [-0.3, 0, 0] });
    // legs, boots
    const lx = s * D.hipX;
    P('cloth', loft([[0.12, 0.092, 0.095], [0.2, 0.1, 0.103], [0.28, 0.108, 0.11], [0.35, 0.11, 0.112]], { seg: 11, rings: 3, capA: false, capB: false }).translate(lx, 0, 0), C.trouser, two('leg', 'shin', D.hip - D.thigh, 0.04));
    const a = D.ankle, w = 0.122;
    P('gloss', loft([[-a * 0.82, w * 0.98, 0.165, 0.05, 2.2], [-a * 0.45, w * 1.04, 0.172, 0.052, 2.2], [0, w * 0.96, 0.148, 0.038], [a * 0.35, w * 0.86, 0.11, 0.012], [a * 0.6, w * 0.87, 0.1, 0], [a * 0.72, w * 0.8, 0.09, 0]], { seg: 14, rings: 5, capA: false }), C.boot, 'foot' + k);
    P('cloth', loft([[-a, w * 1.0, 0.17, 0.052, 2.2], [-a * 0.95, w * 1.09, 0.181, 0.052, 2.2], [-a * 0.76, w * 1.09, 0.181, 0.052, 2.2], [-a * 0.72, w * 1.0, 0.17, 0.052, 2.2]], { seg: 14, rings: 3, capB: false }), C.sole, 'foot' + k);
  });
  P('cloth', loft([[-0.05, 0.1, 0.09], [-0.02, 0.22, 0.17], [0.05, 0.27, 0.22], [0.12, 0.26, 0.22]], { seg: 16, rings: 5 }), C.trouser, 'hips');

  // ---- head
  const head = K.headGeo({ r: [0.3, 0.265, 0.27], ws: 22, hs: 14, jaw: 0.04, cheek: 0.07, soft: 0.6 });
  P('skin', head.clone(), C.skin, 'head', { p: [0, HEAD, 0] });
  P('skin', ball(0.068, 0.062, 0.066, 11), C.nose, 'head', { p: [0, HEAD - 0.045, 0.3] });
  for (const s of [-1, 1]) P('skin', ball(0.035, 0.065, 0.05, 8), '#ffbf8c', 'head', { p: [s * 0.312, HEAD - 0.03, -0.01], r: [0, 0, -s * 0.15] });
  P('skin', ball(0.055, 0.06, 0.035, 8), C.mouth, 'mouth');
  P('skin', loft([[-0.185, 0.17, 0.09, -0.14, 2.3], [-0.165, 0.225, 0.13, -0.135, 2.5], [-0.09, 0.288, 0.158, -0.13, 2.6], [0.03, 0.312, 0.17, -0.12, 2.6], [0.12, 0.29, 0.17, -0.1, 2.5]], { seg: 18, rings: 4, capB: false }), L.stacheC, 'head', { p: [0, HEAD, 0] });
  const faces = Object.keys(E).map((k) => faceTex(E[k], L.eyes === 'big'));
  const face = M.add(K.decal(head, { from: [0, 0, 1], w: 0.54, h: 0.36, nx: 20, ny: 10, lift: 0.007 }), K.stickerMat(faces[0], { finish: 'skin', unique: true }), 'head', { p: [0, HEAD * HK, 0], s: HK, name: 'face', receive: false }); M.faces = faces; M.faceMesh = face;
  // moustache: two fat commas that curl up at the tips
  const q = L.stache;
  for (const s of [-1, 1]) {
    const th = (v) => Math.sqrt(q) * (v < 0.38 ? mix(0.62, 1, sstep(0, 0.38, v)) : Math.pow(Math.max(0, 1 - (v - 0.38) / 0.62), 0.8) * 0.9 + 0.1);
    P('skin', tube([V3(-s * 0.012, 0.012, 0.012), V3(s * 0.075 * q, 0.0, 0.028), V3(s * 0.165 * q, -0.04 * q, -0.008), V3(s * 0.25 * q, -0.015 * q, -0.062 * q), V3(s * 0.285 * q, 0.055 * q, -0.08 * q), V3(s * 0.24 * q, 0.1 * q, -0.07 * q)], (v) => 0.056 * th(v), (v) => 0.036 * th(v), { seg: 7, rings: 11, up: V3(0, 0.25, 1) }), L.stacheC, 'stache');
    P('skin', tube([V3(-s * 0.05, -0.012, 0.012), V3(0, 0.008, 0.02), V3(s * 0.075, -0.008, -0.015)], (v) => 0.016 + 0.006 * Math.sin(v * Math.PI), (v) => 0.02 * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(v * 2 - 0.8) / 1.25, 3))), { seg: 6, rings: 5 }), L.stacheC, 'brow' + (s < 0 ? 'L' : 'R'), { s: Math.sqrt(q) });
  }

  // ---- helmet: a steel bell, brim dipping front and back, brass band, red flame-shaped tip
  const h = L.helm, dip = (g) => K.lumpy(g, (v) => { const b = sstep(0.12, 0, v.y); v.y -= b * 0.03 * Math.abs(v.z / 0.36) * (v.z > 0 ? 0.4 : 1.7); });
  P('metal', dip(lathe([[0.27, 0.06], [0.345, 0.02], [0.405, -0.012], [0.425, -0.004], [0.418, 0.016], [0.365, 0.05], [0.33, 0.105], [0.322, 0.175], [0.3, 0.237], [0.262, 0.29], [0.205, 0.333], [0.12, 0.364], [0, 0.378]], { seg: 23, smoothing: 1 })), C.steel, 'helmet', { s: h });
  P('metal', dip(ring(0.095, 0.336, 0.336, 0.016, 0.024, { seg: 4, rings: 24 })), C.brass, 'helmet', { s: h });
  P('metal', lathe([[0.075, 0.355], [0.08, 0.375], [0.05, 0.395], [0.045, 0.415], [0.058, 0.43], [0, 0.435]], { seg: 12, smoothing: 1 }), C.brass, 'helmet', { s: h });
  P('gloss', lathe([[0.03, 0.42], [0.066, 0.455], [0.07, 0.495], [0.042, 0.55], [0.012, 0.6], [0, 0.605]], { seg: 11, smoothing: 2 }), C.red, 'helmet', { s: h });
  P('metal', extrude([[0, -0.055], [0.05, -0.02], [0.045, 0.03], [0.012, 0.05], [0, 0.085], [-0.03, 0.045], [-0.05, 0.0]], 0.03, { bevel: 0.01, bevelSeg: 1, curve: true, seg: 2 }), C.brass, 'helmet', { p: [0, 0.185 * h, 0.322 * h], r: [-0.18, 0, 0], s: h });
  if (L.comb) P('metal', extrude([[-0.33, 0.1], [-0.35, 0.2], [-0.26, 0.36], [-0.1, 0.44], [0.08, 0.43], [0.22, 0.33], [0.24, 0.27], [0.0, 0.3], [-0.2, 0.2]], 0.05, { bevel: 0.016, curve: true, seg: 3 }), C.brass, 'helmet', { r: [0, -Math.PI / 2, 0], s: h });

  // ---- keys on the back of the belt
  P('cloth', K.rbox(0.05, 0.1, 0.03, 0.012), C.navy, 'keys', { p: [0, 0.01, 0.0] });
  P('metal', place(new THREE.TorusGeometry(0.095, 0.015, 5, 16), { p: [0, -0.095, -0.025] }), C.brass, 'keys');
  const key = (len, col, r, j) => { // one chunky outline: ring-shaped bow, shaft, two teeth
    const o = [], n = 8; for (let i = 0; i <= n; i++) { const q = mix(Math.PI + 0.35, Math.PI * 3 - 0.35, i / n); o.push([Math.sin(q) * 0.052, -0.045 + Math.cos(q) * 0.052]); }
    const y = -0.09 - len; o.push([0.016, -0.1], [0.016, y + 0.075], [0.062, y + 0.075], [0.062, y + 0.045], [0.034, y + 0.045], [0.034, y + 0.03], [0.062, y + 0.03], [0.062, y], [-0.018, y], [-0.018, -0.1]);
    const hole = []; for (let i = 0; i < 6; i++) hole.push([Math.sin(i / 6 * TAU) * 0.024, -0.04 + Math.cos(i / 6 * TAU) * 0.024]);
    P('metal', extrude(o, 0.028, { bevel: 0.007, bevelSeg: 1, holes: [hole] }), col, 'keys', { p: [Math.sin(r) * 0.09, -0.095 - Math.cos(r) * 0.09 + 0.045, -0.045 - j * 0.025], r: [0.06, 0, r * 0.75], s: [1.28, 1.2, 1.28] });
  };
  key(0.075, '#ffc94d', -0.85, 0); key(0.11, '#dfe6ef', -0.05, 1); key(0.07, '#f3a13a', 0.8, 0);

  // ---- lantern, hanging from its handle at the joint
  const z = L.lamp, B = (g, c = C.brass, o = {}) => P('metal', place(g, { s: z }), c, 'lantern', o);
  B(tube([V3(-0.1, -0.15, 0), V3(-0.095, -0.06, 0), V3(-0.045, -0.008, 0), V3(0.045, -0.008, 0), V3(0.095, -0.06, 0), V3(0.1, -0.15, 0)], 0.011, 0.011, { seg: 5, rings: 10, up: V3(0, 0, 1) }));
  B(lathe([[0.125, -0.165], [0.145, -0.155], [0.135, -0.135], [0.09, -0.105], [0.06, -0.085], [0.055, -0.062], [0.035, -0.045], [0, -0.043]], { seg: 12, smoothing: 1 }));
  B(lathe([[0, -0.415], [0.13, -0.415], [0.148, -0.4], [0.142, -0.375], [0.115, -0.36], [0, -0.355]], { seg: 12, smoothing: 1 }));
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; B(tube([V3(Math.sin(a) * 0.115, -0.37, Math.cos(a) * 0.115), V3(Math.sin(a) * 0.13, -0.26, Math.cos(a) * 0.13), V3(Math.sin(a) * 0.115, -0.15, Math.cos(a) * 0.115)], 0.011, 0.011, { seg: 4, rings: 3, up: V3(1, 0.2, 0) })); }
  M.add(place(loft([[-0.365, 0.095, 0.095], [-0.32, 0.113, 0.113], [-0.26, 0.119, 0.119], [-0.2, 0.113, 0.113], [-0.155, 0.095, 0.095]], { seg: 12, rings: 4, capA: false, capB: false }), { s: z }), K.glow('#ffffff', { map: T.glass }), 'lantern', { shadow: false, receive: false, name: 'glass' });
  const halo = M.add(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: T.halo, color: new THREE.Color('#ffb84a').multiplyScalar(7), opacity: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 'lantern', { p: [0, -0.26 * z, 0], shadow: false, receive: false, name: 'halo', order: 3 });
  const pq = new THREE.Quaternion(); halo.onBeforeRender = (r, sc, cam) => { halo.parent.getWorldQuaternion(pq).invert(); halo.quaternion.copy(pq).multiply(cam.quaternion); halo.updateMatrix(); halo.matrixWorld.multiplyMatrices(halo.parent.matrixWorld, halo.matrix); halo.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, halo.matrixWorld); };

  // ---- "?" and "!" over his head (only shown by hear and spot)
  M.joint('mark', null, [0, 2.1, 0]);
  const mk = (g, c, n) => { const m = M.add(g, K.mat(c, { finish: 'gloss', glow: 0.35 }), 'mark', { name: n, shadow: false }); m.visible = false; return m; };
  M.quest = mk(merge([tube([V3(-0.09, 0.27, 0), V3(-0.05, 0.36, 0), V3(0.05, 0.36, 0), V3(0.09, 0.27, 0), V3(0.03, 0.19, 0), V3(0, 0.12, 0)], 0.036, 0.036, { seg: 8, rings: 16, up: V3(0, 0, 1) }), ball(0.045, 0.045, 0.045, 12).translate(0, 0.03, 0)]), '#ffd23f', 'quest');
  M.bang = mk(merge([lathe([[0.022, 0.12], [0.034, 0.13], [0.058, 0.33], [0.045, 0.385], [0, 0.4]], { seg: 14 }), ball(0.045, 0.045, 0.045, 12).translate(0, 0.03, 0)]), C.red, 'bang');

  M.count = S.done({ cloth: K.mat('#ffffff', { finish: 'satin' }), skin: K.mat('#ffffff', { finish: 'skin' }), metal: K.mat('#ffffff', { finish: 'metal', env: 0.4 }), gloss: K.mat('#ffffff', { finish: 'gloss' }) });
  M.slip = L.slip; return M.bake();
}

// ---------- movement
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler();
const bump = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x)); // up between a and b, down between c and d
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), pt = V3(0, 0, 0);
const SOLE = []; for (const z of [-0.12, 0.05, 0.225]) for (const x of [-0.09, 0.09]) SOLE.push(V3(x, -D.ankle, z));
function footY(J) { let y = 9; for (const k of ['L', 'R']) { mA.identity(); for (const n of ['hips', 'leg' + k, 'shin' + k, 'foot' + k]) { const b = J[n]; b.updateMatrix(); mA.multiply(mB.copy(b.matrix)); } for (const q of SOLE) y = Math.min(y, pt.copy(q).applyMatrix4(mA).y); } return y; }
function pose(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z); let eyes = E.sleepy, mouth = 0, swing = 0, swingZ = 0, brow = 0, browUp = 0, mark = 0;
  const arm = (k, x, out, elbow = 0, y = 0) => { const q = k === 'L' ? -1 : 1; J['arm' + k].rotation.set(x, y, q * out); J['fore' + k].rotation.set(elbow, 0, 0); J['epau' + k].rotation.z = q * Math.max(0, out - 0.35) * 0.35; };
  const leg = (k, x, knee, foot = -x - knee, out = 0) => { const q = k === 'L' ? -1 : 1; R('leg' + k, x, 0, q * out); R('shin' + k, knee); R('foot' + k, foot, q * 0.2); };
  const br = s(t * 2.1); M.root.position.y = 0;
  R('spine', -0.03 + br * 0.012); J.spine.scale.setScalar(1 + br * 0.006); arm('R', -0.9 + br * 0.02, 0.32, -0.75); arm('L', 0.35, 0.5, -0.35 + br * 0.03); leg('L', 0, 0); leg('R', 0, 0); R('head', 0.02); R('keys', 0.4 + br * 0.02, 0, br * 0.03); R('stache', 0, 0, br * 0.015);
  J.mouth.scale.setScalar(0.001);
  const lift = (y, x = 0, z = 0) => { J.helmet.position.y += y * HK; R('helmet', -0.03 + x, 0, z); }; let hy = 0, hx = 0, hz = 0;
  if (anim === 'idle') { // looks round, yawns, nods off under his own helmet, wakes with a start
    const u = t % 9, lk = bump(0.4, 0.9, 1.5, 1.9, u) - bump(1.9, 2.4, 3.0, 3.4, u), yawn = bump(3.6, 4.4, 5.0, 5.4, u), nod = Math.pow(clamp((u - 5.8) / 1.7, 0, 1), 1.6) * (u < 7.55 ? 1 : 0), wk = u > 7.55 ? K.jelly(u - 7.55, 2.6, 4) : 0;
    const snore = nod * s(t * 6) * 0.015; R('head', 0.02 - yawn * 0.32 + nod * 0.34 + snore - wk * 0.12, lk * 0.55, lk * 0.05); J.spine.rotation.x += -yawn * 0.1 + nod * 0.1 - wk * 0.06; J.spine.rotation.y = lk * 0.12;
    eyes = lk > 0.25 ? E.right : lk < -0.25 ? E.left : yawn > 0.3 || nod > 0.12 ? E.shut : wk > 0.05 || (u > 7.55 && u < 8.2) ? E.wide : K.clamp(((t + 1) % 3.3) - 0.12, -1, 1) < 0 ? E.shut : E.sleepy;
    mouth = yawn; J.stache.position.y += yawn * 0.03; J.stache.rotation.x = -yawn * 0.25; arm('L', 0.35 - yawn * 0.35 + nod * 0.15, 0.5 + yawn * 1.95 - nod * 0.2 + yawn * s(t * 9) * 0.04, -0.35 * (1 - yawn)); J.foreL.rotation.z = -0.5 * yawn; hy = -nod * 0.085 + Math.max(0, wk) * 0.09; hx = nod * 0.1; J['armR'].rotation.x += nod * 0.3 + wk * -0.15; swing = s(t * 2.4) * 0.05 + wk * 0.4; browUp = yawn * 0.012 + (u > 7.55 && u < 8.2 ? 0.025 : 0); R('keys', 0.4 + wk * 0.3, 0, wk * 0.4 + br * 0.03);
    J.hips.position.y -= Math.max(0, -wk) * 0.02; swingZ = lk * 0.12;
  } else if (anim === 'patrol' || anim === 'chase') {
    const run = anim === 'chase', w = t * (run ? 15 : 7.4), a = s(w), c = Math.cos(w);
    J.hips.position.y += Math.abs(c) * (run ? 0.055 : 0.035) - 0.012; R('hips', 0, -a * (run ? 0.16 : 0.1), c * (run ? 0.05 : 0.065));
    for (const [k, q] of [['L', a], ['R', -a]]) { const up = Math.max(0, k === 'L' ? c : -c); if (run) leg(k, -q * 0.85 - 0.1, 0.25 + up * 1.1 + Math.max(0, -q) * 0.3, q * 0.3); else leg(k, -q * 0.66 - up * 0.42, up * 0.6, q * 0.32 - up * 0.1); }
    R('skirt', 0.03 * s(w * 2 - 0.6), a * 0.1, -c * 0.07); R('keys', 0.42 + Math.abs(s(w - 0.5)) * (run ? 0.55 : 0.22), 0, s(w - 0.9) * (run ? 0.6 : 0.35));
    if (run) { R('spine', 0.26, a * 0.16, 0); R('head', -0.2, -a * 0.08, 0); arm('R', -1.25 + s(w * 2) * 0.06, 0.2, -0.3); arm('L', -2.1 + s(w * 2) * 0.28, 0.75, -0.75); eyes = E.angry; brow = 0.38; swing = 0.35 + s(w * 2 - 0.8) * 0.22; swingZ = a * 0.2; hy = 0.018 + Math.abs(s(w - 0.4)) * 0.03; hx = -0.1; mouth = 0.55 + 0.25 * s(w * 2); J.stache.rotation.z = s(w * 2) * 0.08; J.stache.position.y += 0.012; }
    else { R('spine', -0.1, a * 0.13, -c * 0.025); R('head', 0.06, -a * 0.1 + s(t * 0.9) * 0.22, c * 0.03); arm('L', a * 0.85, 0.42, -0.2 - Math.max(0, -a) * 0.35); arm('R', -0.95 + a * 0.08, 0.32, -0.7); swing = s(w - 0.7) * 0.38; swingZ = c * 0.1; hy = Math.abs(s(w - 0.45)) * 0.014 - 0.004; hz = -c * 0.035; const g = s(t * 0.9); eyes = g > 0.55 ? E.right : g < -0.55 ? E.left : E.sleepy; J.stache.rotation.z = s(w - 0.8) * 0.05; }
  } else if (anim === 'hear') { // freezes, leans, cups a hand to his ear
    const u = t % 3, k = bump(0.15, 0.42, 2.45, 2.85, u), j = u > 0.42 ? K.jelly(u - 0.42, 3, 6) * 0.25 : 0, m = k + j, peek = bump(1.35, 1.5, 2.1, 2.3, u);
    R('spine', -0.03 + 0.06 * m, 0.12 * m, 0.14 * m); R('head', 0.05 * m, 0.24 * m - peek * 0.42, 0.24 * m - peek * 0.1); hz = 0.07 * m; hy = 0.02 * k; arm('L', mix(0.35, 0.15, k), mix(0.5, 2.0, k), -0.35 * (1 - k)); J.foreL.rotation.z = -0.95 * k;
    eyes = k > 0.4 ? E.left : E.sleepy; browUp = k * 0.022; brow = -0.15 * k; swing = s(t * 5) * 0.12 * (1 - k * 0.7); mark = clamp((u - 0.25) / 0.18, 0, 1) * (1 - sstep(2.5, 2.7, u)) * (1 + (u > 0.43 ? K.jelly(u - 0.43, 3, 6) * 0.3 : 0.25)); M.markName = 'quest'; leg('L', 0, 0, 0, 0.05); J.stache.rotation.z = 0.12 * m;
  } else if (anim === 'spot') { // crouch, leap with everything flying, land and glare
    const u = t % 1.9, cr = bump(0, 0.14, 0.14, 0.22, u), air = clamp((u - 0.2) / 0.5, 0, 1), up = 4 * air * (1 - air), fly = u > 0.2 && u < 0.7 ? sstep(0, 0.2, air) * (1 - sstep(0.85, 1, air)) : 0, ld = u > 0.7 ? K.jelly(u - 0.7, 3, 5.5) : 0, dn = Math.max(0, ld), post = u > 0.7 ? sstep(0.7, 0.95, u) : 0;
    M.root.position.y = up * 0.42; const q = cr * 0.8 + dn; J.hips.position.y -= q * 0.075; for (const k of ['L', 'R']) { leg(k, -q * 0.75 - fly * 0.35, q * 1.4 + fly * 0.5, -q * 0.65 + fly * 0.35, 0.08 * q + 0.42 * fly); }
    J.spine.scale.set(1 + q * 0.07 - fly * 0.03, 1 - q * 0.11 + fly * 0.06, 1 + q * 0.07 - fly * 0.03); R('spine', q * 0.16 - fly * 0.12 + post * 0.1); R('head', -fly * 0.14 - post * 0.1 + dn * 0.12);
    arm('L', mix(0.35, -0.2, fly) - post * 1.5, 0.5 + fly * 1.75, -0.35 - post * 0.1); arm('R', -0.75 - fly * 0.5 - post * 0.4, 0.3 + fly * 0.8, -0.75 + post * 0.35);
    hy = fly * 0.17 * s(Math.min(1, air * 1.1) * Math.PI) - dn * 0.05 + post * 0.02; hx = -fly * 0.12; eyes = u < 0.12 ? E.sleepy : u < 1.0 ? E.wide : E.angry; brow = u > 1.0 ? 0.36 : -0.2 * fly; browUp = u < 1.0 && u > 0.12 ? 0.045 : 0; mouth = u < 0.15 ? 0 : 0.95 - post * 0.35;
    J.stache.position.y += 0.025 * fly; J.stache.scale.x = 1 + fly * 0.14; swing = fly * 0.7 + ld * 0.5; R('keys', 0.4 + fly * 1.3 + dn * 0.2, 0, ld * 0.5); J.skirt.scale.set(1 + fly * 0.07, 1 - fly * 0.08, 1 + fly * 0.07); mark = clamp((u - 0.18) / 0.12, 0, 1) * (1 - sstep(1.65, 1.8, u)) * (1 + (u > 0.3 ? K.jelly(u - 0.3, 4, 6) * 0.4 : 0.35)); M.markName = 'bang';
  } else if (anim === 'stomped') { // helmet rammed down to the moustache; he wobbles, then shoves it back up
    const u = t % 2.6, q = K.jelly(Math.max(0, u - 0.06), 2.1, 3) * sstep(0, 0.06, u), dn = Math.max(0, q), push = bump(1.5, 1.72, 1.95, 2.3, u), stuck = 1 - sstep(1.72, 1.86, u), hit = sstep(0, 0.05, u), dz = hit * (1 - sstep(1.3, 1.7, u));
    J.hips.position.y -= dn * 0.13; J.spine.scale.set(1 + q * 0.13, 1 - q * 0.24, 1 + q * 0.13); J.head.scale.set(1 + q * 0.09, 1 - q * 0.16, 1 + q * 0.09); for (const k of ['L', 'R']) leg(k, -dn * 0.9, dn * 1.7, -dn * 0.8, dn * 0.35);
    const st = s(u * 5.2) * dz * Math.min(1, u * 2); R('spine', dn * 0.12 + Math.cos(u * 5.2) * 0.07 * dz, 0, st * 0.13); R('head', 0.05 - push * 0.12, st * 0.2, -st * 0.12); J.skirt.scale.set(1 + dn * 0.16, 1 - dn * 0.25, 1 + dn * 0.16);
    hy = -0.125 * stuck * hit + (u > 1.86 ? K.jelly(u - 1.86, 2.5, 6) * 0.05 : 0); hz = st * 0.1; arm('L', mix(0.2, -0.95, push), mix(0.5 + dn * 0.9 + dz * 0.35 + st * 0.2, 2.45, push), mix(-0.3, -0.4, push)); J.foreL.rotation.z = -0.75 * push; arm('R', -0.7 + dn * 0.4, 0.35 + dn * 0.7 + dz * 0.2 - st * 0.2, -0.7); eyes = u < 1.72 ? E.dizzy : u < 2.35 ? E.dizzy : E.shut;
    mouth = dn * 0.7; J.helmet.scale.set(1 + Math.max(0, q) * 0.05, 1 + Math.max(0, q) * 0.3, 1 + Math.max(0, q) * 0.05); J.stache.scale.set(1 + dn * 0.22, 1 - dn * 0.1, 1); J.stache.rotation.z = st * 0.1; swing = q * 0.7; swingZ = st * 0.4; R('keys', 0.4 + dn * 0.8, 0, q * 0.7 + st * 0.3);
  }
  lift(hy, hx, hz); if (mouth > 0.02) { J.mouth.scale.set(0.8 + mouth * 0.25, mouth, 1); }
  for (const [k, q] of [['L', -1], ['R', 1]]) { J['brow' + k].rotation.z = q * brow; J['brow' + k].position.y += browUp - Math.max(0, brow) * 0.02; }
  // feet: the lower boot is always planted; running, he may leave the ground but never sinks into it
  if (M.root.position.y < 0.001) { const y = footY(J); J.hips.position.y -= anim === 'chase' ? Math.min(0, y) : y; }
  // the lantern always hangs straight down from the hand, plus its own swing
  qa.identity(); for (let o = J.lantern.parent; o && o !== group; o = o.parent) qa.premultiply(o.quaternion); J.lantern.quaternion.copy(qa.invert()).multiply(qb.setFromEuler(eu.set(swing, 0, swingZ)));
  if (M.faceMesh.material.map !== M.faces[eyes]) M.faceMesh.material.map = M.faces[eyes];
  M.quest.visible = mark > 0.01 && M.markName === 'quest'; M.bang.visible = mark > 0.01 && M.markName === 'bang'; if (mark > 0.01) { J.mark.scale.setScalar(mark); J.mark.position.y = 2.16 + (M.markName === 'bang' ? 0.1 + M.root.position.y * 0.55 : 0) + s(t * 6) * 0.01; }
  return J;
}

// ---------- the light he sees by: a soft fan on the ground (the game's stealth cone: 80 degrees)
export function visionCone(range = 4.5, fov = 80) {
  const a = fov * Math.PI / 360, n = 24, m = 10, pos = [], uv = [], idx = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const r = mix(0.35, range, j / m), q = mix(-a, a, i / n); pos.push(Math.sin(q) * r, 0, Math.cos(q) * r); uv.push(i / n, j / m); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = j * (n + 1) + i; idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: sharedTex().fan, color: '#ffe27a', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); mesh.position.y = 0.02; mesh.name = 'vision'; mesh.renderOrder = 1; mesh.userData.keep = true; return mesh;
}

export default {
  id: 'sneak_lantern_guard', label: 'Lantern Guard', family: 'Enemies',
  blurb: 'The capsule guard is now a pompous toy night-watchman with a brass-buttoned coat, a big moustache and a helmet that keeps slipping over his eyes. He keeps the blue uniform, the grey helmet with the red tip and the glowing lantern, and a ring of keys hangs on his back for you to sneak up on.',
  build, animate: pose, anims: ['idle', 'patrol', 'hear', 'spot', 'chase', 'stomped'],
  hitbox: [
    { type: 'cylinder', size: [0.45, 0.95], note: 'coat and boots' },
    { type: 'sphere', size: [0.37], pos: [0, 1.17, 0.03], note: 'face and moustache' },
    { type: 'cylinder', size: [0.52, 0.12], pos: [0, 1.29, 0.02], bouncy: true, note: 'helmet brim' },
    { type: 'cylinder', size: [0.4, 0.42], pos: [0, 1.41, 0.02], bouncy: true, note: 'helmet dome: landing here stomps him and bounces Pip' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Guard', note: 'The new recruit: helmet and lantern far too big for him, round eyes, and only a small ginger moustache. Could have a shorter vision cone.' },
    l: { scale: 1.6, label: 'Big Guard', note: 'The sergeant: broader chest, bigger dark moustache and two gold stripes on each sleeve.' },
    xl: { scale: 2.5, label: 'Huge Guard', note: 'The old captain: enormous white moustache, red sash, gold stripes and a brass crest on his helmet. Could need a sneak attack from behind before stomps hurt him.' },
  },
  views: [{ label: 'On patrol' }, { label: 'Vision cone', anims: ['patrol', 'hear', 'spot', 'chase'], build(o) { const g = build(o); g.add(g.userData.vision = visionCone()); return g; },
    animate(g, t, o) { pose(g, t, o); g.userData.vision.material.color.set(o.anim === 'spot' || o.anim === 'chase' ? '#ff6a4d' : o.anim === 'hear' ? '#ffb338' : '#ffe98c'); } }],
  bounce: 'His helmet is rammed down to his moustache, his coat bulges out and his arms, lantern and keys fly up. He staggers about blind, then shoves the helmet back up with dizzy eyes.',
  notes: 'Animations: idle repeats every 9 s, hear 3 s, spot 1.9 s, stomped 2.6 s; start each one from t = 0 when the state begins. Joints: "lantern" always hangs straight down whatever the arm does (put the real light here, about 0.26 m below the joint); "helmet", "stache", "keys" and "skirt" are the loose parts. The "?" and "!" sit on the joint "mark" (meshes "quest" and "bang"): turn it toward the camera, or hide it if the game draws its own. visionCone(range, degrees) is exported and makes the light on the ground; the picture shows 4.5 m, the old game used 11 m and 80 degrees. Its colour goes from yellow to amber (heard you) to red (spotted you). The glow round the lantern always faces the camera by itself.',
};
