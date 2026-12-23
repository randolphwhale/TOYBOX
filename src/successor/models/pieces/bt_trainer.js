// Trainer: a keen young rival who raises pets. Tips forward on their toes, tossing an acorn charm (a pet's home) in a big orange
// handler's glove. The straw hat is snapped up at the front and has two wheat stalks that spring about like a beetle's feelers.
// opts.leader builds the Leader instead: a tall, calm champion with a sunburst crown of plaited straw, a mantle of leaves and a hoop staff.
import * as K from '../kit.js';
import { folkRig, folkPose, blink } from '../folk.js';
const { V3, TAU, THREE, clamp, mix, sstep, loft, tube, ring, lathe, extrude, ball, place, tint, merge, lock, skinGrid, jelly } = K;
// the colour of each pet type (same list as the battle kit); tints the Leader's mantle and the charms
export const TYPES = { bloom: '#5ccf5a', ember: '#ff7a2a', brine: '#3d9bff', spark: '#ffd23f', frost: '#8fe3ff', gale: '#9fd6d0', sand: '#e0b86a', gear: '#a3a9b6', gloam: '#7a5ab8', primal: '#b5653a', grit: '#e0553d', sugar: '#ff8fc8', paper: '#efe4c8', titan: '#8a7a6a', trick: '#c25bff', astral: '#5a6aff' };
const C = { jacket: '#a5dc34', jacketDk: '#2c9450', shorts: '#1f7247', cream: '#fff3d6', orange: '#ff7a2e', orangeDk: '#d9551c', straw: '#ffd45e', strawDk: '#e3a336', skin: '#cf8b55', nose: '#ea9d6c', blush: '#f0785a', hair: '#4b2540', wicker: '#cf8a45', wickerDk: '#96582b', strap: '#7d4526', ink: '#1a1426', nut: '#a65a2a', cap: '#7a4425', brass: '#ffc23c' };
const CL = { coat: '#1f6f55', coatDk: '#134a42', trim: '#ffc845', skin: '#a0633e', nose: '#bf7b52', blush: '#d4654a', hair: '#33203c', cream: '#fff1d0', boot: '#5b2f3a', wood: '#a8683a' };

// ---------- pictures
const EYE = { keen: 0, open: 1, shut: 2, happy: 3, wide: 4, sad: 5, up: 6, dizzy: 7 }, MOUTH = { grin: 0, smile: 1, ah: 2, oh: 3, frown: 4, shut: 5, wob: 6 };
function faceTex(e, m, L) { // 1.22 wide; 1 unit = 0.23 m
  return K.sticker(168, (g) => {
    const ink = C.ink, ex = L ? 0.43 : 0.45, ey = L ? 0.1 : 0.12, W = L ? 0.235 : 0.27, H = L ? 0.33 : 0.4, sk = L ? '#7d4a30' : '#ab6c40';
    for (const s of [-1, 1]) K.oval(g, s * 0.82, -0.3, 0.2, 0.14, L ? CL.blush : C.blush);
    if (!L) for (const s of [-1, 1]) for (const [x, y] of [[0.3, -0.24], [0.42, -0.33], [0.5, -0.22]]) K.oval(g, s * x, y, 0.03, 0.03, '#a5623a');
    if (L) K.oval(g, 0.5, -0.42, 0.035, 0.035, '#4a2418');
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * ex, ey);
      if (e === EYE.shut) K.line(g, [[-W, 0.02], [0, -0.22, W, 0.02]], ink, 0.095);
      else if (e === EYE.happy) K.line(g, [[-W, -0.12], [0, 0.36, W, -0.12]], ink, 0.105);
      else if (e === EYE.dizzy) { K.oval(g, 0, 0, W, H * 0.85, '#fff'); g.strokeStyle = ink; g.lineWidth = 0.07; g.beginPath(); for (let i = 0; i <= 36; i++) { const a = i / 36 * TAU * 2 * s, r = 0.02 + i / 36 * 0.19; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.2); } g.stroke(); }
      else {
        const wide = e === EYE.wide, k = wide ? 0.66 : 1, w = wide ? W * 1.08 : W, h = wide ? H * 1.12 : H, px = -s * 0.045, py = e === EYE.up ? 0.13 : e === EYE.sad ? -0.1 : -0.03;
        g.save(); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.clip(); K.oval(g, 0, 0, w, h, '#fff');
        K.oval(g, px, py, 0.18 * k, 0.28 * k * (L ? 0.88 : 1), ink); K.oval(g, px, py - 0.13 * k, 0.11 * k, 0.09 * k, L ? '#b8742e' : '#2f8a4a'); K.oval(g, px + 0.065 * k, py + 0.12 * k, 0.07 * k, 0.085 * k, '#fff');
        const lid = e === EYE.keen ? [L ? 0.1 : 0.27, L ? 0.02 : 0.1] : e === EYE.sad ? [0.17, -0.12] : L && !wide ? [0.17, 0.02] : null; // [height, slant inward]
        if (lid) { const [y, sl] = lid; K.poly(g, [[-0.5, 0.8], [0.5, 0.8], [0.5, y + s * sl], [-0.5, y - s * sl]], sk); K.line(g, [[-0.5, y - s * sl], [0.5, y + s * sl]], ink, 0.075); }
        g.restore(); if (L && !wide && e !== EYE.sad) K.line(g, [[s * W * 0.8, 0.14], [s * W * 1.35, 0.25]], ink, 0.07);
      }
      g.restore();
    }
    const my = -0.6; g.save(); g.translate(L ? 0.03 : 0, my);
    const open = (pts, teeth, tongue) => { g.save(); K.poly(g, pts, '#5a1626'); g.clip(); if (tongue) K.oval(g, 0, tongue, 0.2, 0.12, '#ff7d6e'); if (teeth) K.poly(g, [[-0.6, 0.5], [0.6, 0.5], [0.6, teeth], [-0.6, teeth]], '#fffaf0'); if (teeth && !L) K.poly(g, [[0.05, 0.5], [0.11, 0.5], [0.11, -0.045], [0.05, -0.045]], '#5a1626'); g.restore(); };
    if (m === MOUTH.grin) L ? K.line(g, [[-0.2, 0.0], [0.02, -0.12, 0.26, 0.09]], ink, 0.07) : open([[-0.33, 0.11], [0, 0.0, 0.36, 0.17], [0.3, -0.27, 0.0, -0.27], [-0.27, -0.25, -0.33, 0.11]], -0.045, -0.26);
    else if (m === MOUTH.smile) K.line(g, [[-0.22, 0.04], [0, -0.14, 0.24, 0.08]], ink, 0.075);
    else if (m === MOUTH.ah) open([[-0.3, 0.12], [0, 0.05, 0.3, 0.12], [0.3, -0.34, 0, -0.34], [-0.3, -0.34, -0.3, 0.12]], 0.035, -0.28);
    else if (m === MOUTH.oh) { K.oval(g, 0, -0.06, 0.13, 0.18, '#5a1626'); K.oval(g, 0, -0.17, 0.09, 0.06, '#ff7d6e'); }
    else if (m === MOUTH.frown) K.line(g, [[-0.2, -0.14], [0, 0.08, 0.2, -0.14]], ink, 0.075);
    else if (m === MOUTH.wob) K.line(g, [[-0.26, -0.05], [-0.17, 0.09, -0.08, -0.03], [0.0, -0.14, 0.09, -0.02], [0.18, 0.08, 0.26, -0.08]], ink, 0.07);
    else K.line(g, [[-0.13, 0], [0, -0.04, 0.13, 0]], ink, 0.07);
    g.restore();
  }, 1.22);
}
const FACES = { base: ['keen', 'grin'], blink: ['shut', 'grin'], look: ['up', 'smile'], talkA: ['open', 'ah'], talkB: ['open', 'smile'], happy: ['happy', 'ah'], wide: ['wide', 'oh'], shout: ['keen', 'ah'], sad: ['sad', 'wob'], sadShut: ['shut', 'frown'], ouch: ['dizzy', 'wob'], proud: ['shut', 'smile'] };
let weaveT; const weave = () => (weaveT ??= K.paint(64, 64, (g, w) => { // plaited straw: one plump braid per tile, its strands crossing like a herringbone
  K.vgrad(g, w, w, [[0, '#dcb272'], [0.13, '#ffeac0'], [0.45, '#ffffff'], [0.82, '#fff0cf'], [1, '#dcb272']]);
  g.strokeStyle = 'rgba(196,138,62,0.42)'; g.lineWidth = 3; for (const y0 of [0, 1]) for (let i = -1; i < 4; i++) { const x = i * 21.33 + 4; g.beginPath(); g.moveTo(x + (y0 ? 10 : 0), y0 ? 60 : 4); g.quadraticCurveTo(x + (y0 ? 8 : 4), y0 ? 44 : 20, x + (y0 ? -1 : 11) + 5, 32); g.stroke(); }
}, { wrap: true }));
const reUV = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
const jacketTex = () => K.paint(256, 128, (g, w, h) => { // front is the middle of the picture
  g.fillStyle = C.jacket; g.fillRect(0, 0, w, h); const Y = (v) => h * (1 - v);
  g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= 32; i++) { const u = i / 32, d = Math.abs(u - 0.5); g.lineTo(u * w, Y(0.74 - 0.12 * Math.exp(-((d / 0.1) ** 2)) - 0.12 * Math.exp(-(((0.5 - d) / 0.12) ** 2)))); } g.lineTo(w, 0); g.closePath(); g.fillStyle = C.jacketDk; g.fill(); g.strokeStyle = C.cream; g.lineWidth = 4; g.stroke(); // dark yoke, dipping to a point front and back
  g.fillStyle = C.cream; g.fillRect(0, Y(0.06), w, h * 0.06); g.fillRect(w * 0.5 - 2.5, 0, 5, h); g.fillStyle = C.orange; g.fillRect(w * 0.5 - 6, Y(0.6), 12, 14);
});
// ---------- one skin for everything: parts are welded to their joint and merged by material, so the figure costs few draws
function skinner(M) {
  const names = Object.keys(M.J).filter((n) => M.J[n].isBone), bags = {}; M.root.updateMatrixWorld(true);
  const P = (key, geo, color, joint, o) => {
    if (o) place(geo, o); if (color) tint(geo, () => color); else if (!geo.attributes.color) tint(geo, () => 1);
    const one = typeof joint === 'string'; if (one) geo.applyMatrix4(M.J[joint].matrixWorld);
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { if (one) { si[i * 4] = names.indexOf(joint); sw[i * 4] = 1; } else joint(p.getX(i), p.getY(i), p.getZ(i)).forEach(([n, w], c) => { si[i * 4 + c] = names.indexOf(n); sw[i * 4 + c] = w; }); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bags[key] ??= []).push(geo);
  };
  const done = (mats) => { for (const k in bags) { const m = M.skin(merge(bags[k]), mats[k], names, { receive: k !== 'skin', name: k });
    m.updateWorldMatrix = function (up, down) { THREE.Object3D.prototype.updateWorldMatrix.call(this, up, down); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; } }; // keeps measured sizes right when scaled
  return { P, done };
}
const stdMats = (extra = {}) => ({ cloth: K.mat('#ffffff', { finish: 'cloth' }), skin: K.mat('#ffffff', { finish: 'skin' }), gloss: K.mat('#ffffff', { finish: 'gloss', env: 0.1 }), straw: K.mat('#ffffff', { finish: 'matte', map: weave(), side: THREE.DoubleSide }), ...extra });
// limb skin that bends: hi joint above y0, lo joint below
const bend = (hi, lo, y0, b = 0.045) => (x, y) => { const t = sstep(y0 + b, y0 - b, y); return [[hi, 1 - t], [lo, t]]; };

// ---------- acorn charm: a pet's travelling home. A nut in the pet's colour, a scaly brown cap that lifts like a lid, a cream porthole, a cord loop
function charm(P, joint, capJoint, r, color, capP = [0, 0, 0]) {
  const big = r > 0.08, n = big ? 14 : 8, sm = big ? 2 : 1;
  P('gloss', K.shadeBelow(lathe(big ? [[0, -r * 1.3], [r * 0.12, -r * 1.24], [r * 0.3, -r * 1.02], [r * 0.78, -r * 0.62], [r * 0.98, -r * 0.05], [r * 0.9, r * 0.34]] : [[0, -r * 1.32], [r * 0.3, -r * 1.0], [r * 0.82, -r * 0.6], [r * 1.0, -r * 0.05], [r * 0.9, r * 0.34]], { seg: n, smoothing: sm }), -r * 1.2, -r * 0.3, 0.75), color, joint);
  const up = (g) => place(g, { p: capP.map((x) => -x) });
  if (big) P('cloth', lathe([[r * 0.9, r * 0.33], [0, r * 0.3]], { seg: n, smoothing: 1 }), C.ink, joint); // dark inside, seen when it opens
  const cap = lathe([[r * 0.8, r * 0.2], [r * 1.16, r * 0.14], [r * 1.24, r * 0.32], [r * 1.02, r * 0.68], [r * 0.58, r * 0.95], [0, r * 1.04]], { seg: n, smoothing: sm });
  P('cloth', up(tint(K.lumpy(cap, (v) => { const k = 1 + 0.04 * Math.cos(Math.atan2(v.x, v.z) * n / 2); v.x *= k; v.z *= k; }), (x, y) => (y < r * 0.34 ? 1.35 : 1))), C.cap, capJoint);
  P('cloth', up(tube([V3(0, r * 0.95, 0), V3(-r * 0.24, r * 1.38, 0), V3(r * 0.06, r * 1.7, 0), V3(r * 0.34, r * 1.4, 0), V3(r * 0.08, r * 0.98, 0)], r * 0.12, r * 0.12, { seg: big ? 5 : 3, rings: big ? 9 : 5, up: V3(0, 0, 1) })), C.cream, capJoint);
  if (big) { // a round window, and whoever lives there looking out of it
    P('cloth', lathe([[0.0, 0.0], [r * 0.52, 0], [r * 0.54, r * 0.1], [r * 0.42, r * 0.17], [0, r * 0.12]], { seg: 12, smoothing: 1 }), C.cream, joint, { p: [0, -r * 0.24, r * 0.86], r: [Math.PI / 2 + 0.12, 0, 0] });
    for (const s of [-1, 1]) P('cloth', bl(r * 0.1, r * 0.15, r * 0.06, 7), C.ink, joint, { p: [s * r * 0.17, -r * 0.2, r * 1.0] });
  }
}
// mitten hand with grooves for fingers and a thumb. s: side, z: size
function hand(P, k, s, z, color, bag = 'skin') {
  P(bag, loft([[-0.182, 0.016, 0.03], [-0.17, 0.04, 0.062], [-0.128, 0.054, 0.08], [-0.08, 0.056, 0.078], [-0.035, 0.043, 0.054], [0.0, 0.038, 0.042]].map((q) => q.map((x) => x * z)), { seg: 10, rings: 5, capB: false }), color, 'hand' + k);
  P(bag, tube([V3(-s * 0.02, -0.045, 0.045), V3(-s * 0.045, -0.08, 0.083), V3(-s * 0.055, -0.12, 0.088)].map((v) => v.multiplyScalar(z)), (v) => z * 0.029 * Math.sqrt(1 - Math.pow(v, 5) * 0.9), (v) => z * 0.029 * Math.sqrt(1 - Math.pow(v, 5) * 0.9), { seg: 6, rings: 4, up: V3(1, 0, 0) }), color, 'hand' + k);
}
const bl = (x, y, z, n = 8) => new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.65))).scale(x, y, z);
const leaf = (pts, w, th, o = {}) => tube(pts, (v) => w * Math.max(0.03, Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0.001, 1), o.pw ?? 0.62)), 0.8) + (v < 0.2 ? (o.base ?? 0) * (1 - v * 5) : 0)), (v) => th * (1 - v * 0.6), { seg: o.seg || 6, rings: o.rings || 7, up: o.up || V3(0, 1, 0) });
function burst(M, color) { // light and leaves that spring out when a charm opens
  M.joint('burst'); const g = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, d = V3(Math.sin(a), 0.75, Math.cos(a)).normalize(); g.push(tint(leaf([d.clone().multiplyScalar(0.16), d.clone().multiplyScalar(0.27).add(V3(0, 0.02, 0)), d.clone().multiplyScalar(0.4)], 0.05, 0.02), () => (i % 2 ? '#fff6b8' : color))); }
  g.push(tint(ball(0.13, 0.13, 0.13, 12), () => '#fffbe0')); const m = M.add(merge(g), new THREE.MeshBasicMaterial({ vertexColors: true }), 'burst', { name: 'burst', shadow: false, receive: false }); m.visible = false; M.burst = m;
}
function bang(M, y) { M.joint('mark', null, [0, y, 0]); const m = M.add(merge([lathe([[0.022, 0.12], [0.034, 0.13], [0.058, 0.33], [0.045, 0.385], [0, 0.4]], { seg: 12 }), ball(0.045, 0.045, 0.045, 10).translate(0, 0.03, 0)]), K.mat('#ff5a3c', { finish: 'gloss', glow: 0.35 }), 'mark', { name: 'bang', shadow: false }); m.visible = false; M.bang = m; }
function faceOn(M, head, L, p) {
  M.faces = {}; const cache = {}; for (const k in FACES) M.faces[k] = cache[FACES[k]] ??= faceTex(EYE[FACES[k][0]], MOUTH[FACES[k][1]], L);
  M.faceMesh = M.add(K.decal(head, { from: [0, -0.005, 1], w: 0.56, h: 0.46, nx: 18, ny: 14, lift: 0.004 }), K.stickerMat(M.faces.base, { finish: 'skin', unique: true }), 'head', { p, name: 'face', receive: false });
}

// ===================================================================  the Trainer
const DK = { hip: 0.5, neck: 0.875, shX: 0.2, shY: 0.795, upper: 0.18, fore: 0.17, hipX: 0.098, thigh: 0.2, ankle: 0.115, armOut: 0.34, lean: 0.12 };
function buildKid(opts) {
  const M = new K.Model('bt_trainer'), D = folkRig(M, DK), pets = opts.pets || ['#ff9d2e', '#46b4ff', '#ff86c0'], HY = 0.265;
  M.joint('hat', 'head', [0, HY + 0.135, -0.025], [-0.25, 0, 0.05]); M.each((s, k) => { M.joint('ant' + k, 'hat', [s * 0.085, 0.07, 0.315]); M.joint('tip' + k, 'ant' + k, [s * 0.035, 0.2, 0.0]); M.joint('brow' + k, 'head', [s * 0.108, HY + 0.142, 0.272]); });
  M.joint('basket', 'spine', [0, 0.13, -0.165]); M.joint('lid', 'basket', [0, 0.175, 0.0]); M.joint('pet', 'basket', [0, 0.13, -0.13]);
  [-1.45, -0.85, 1.1].forEach((a, i) => M.joint('ch' + i, 'spine', [Math.sin(a) * 0.2, 0.012, Math.cos(a) * 0.182], [0, a, 0]));
  M.joint('charm', null, [0.3, 0.75, 0.3]); M.joint('charmCap', 'charm', [0, 0.02, -0.07]);
  const { P, done } = skinner(M);
  // ---- jacket: narrow waist, puffed yoke, flicked hem
  P('jacket', K.shadeBelow(loft([[-0.105, 0.17, 0.152], [-0.1, 0.193, 0.173], [-0.04, 0.19, 0.17], [0.03, 0.168, 0.15], [0.12, 0.18, 0.16], [0.21, 0.2, 0.172], [0.285, 0.185, 0.155], [0.34, 0.12, 0.115], [0.36, 0.09, 0.09]], { seg: 18, rings: 8, capB: false }), -0.12, 0.1, 0.8), null, 'spine');
  P('cloth', ring(0.0, 0.177, 0.159, 0.018, 0.026, { seg: 4, rings: 16 }), C.strap, 'spine'); P('gloss', K.rbox(0.066, 0.054, 0.022, 0.01, 1), C.brass, 'spine', { p: [0, 0, 0.176] });
  // popped collar, dipping open at the front
  P('cloth', K.lumpy(loft([[0.3, 0.115, 0.11], [0.32, 0.15, 0.142], [0.385, 0.19, 0.18], [0.425, 0.205, 0.195], [0.42, 0.185, 0.177], [0.34, 0.12, 0.115]], { seg: 16, rings: 6, capA: false, capB: false }), (v) => { const f = sstep(0.2, 1, v.z / 0.19) * sstep(0.3, 0.42, v.y); v.y -= f * 0.075; v.z += f * 0.02; if (v.z < 0) v.y += 0.02 * sstep(0.34, 0.42, v.y); }), C.orange, 'spine');
  // neck
  P('skin', loft([[0.3, 0.085, 0.085], [0.42, 0.08, 0.08]], { seg: 10, capA: false, capB: false }), C.skin, 'spine');
  // ---- shorts
  P('cloth', loft([[-0.09, 0.1, 0.1], [-0.07, 0.165, 0.145], [0.0, 0.18, 0.16], [0.05, 0.165, 0.145]], { seg: 14, rings: 4, capB: false }), C.shorts, 'hips');
  M.each((s, k) => {
    P('cloth', K.shadeBelow(loft([[-0.12, 0.07, 0.074], [-0.155, 0.102, 0.108], [-0.148, 0.112, 0.118], [-0.08, 0.1, 0.108], [0.02, 0.088, 0.1]], { seg: 12, rings: 5, capA: false, capB: false }), -0.17, -0.05, 0.82), C.shorts, 'leg' + k, { p: [s * 0.006, 0, 0] });
    P('cloth', loft([[-0.158, 0.1, 0.106], [-0.162, 0.115, 0.121], [-0.128, 0.113, 0.119], [-0.124, 0.1, 0.106]], { seg: 12, rings: 3, capA: false, capB: false }), C.jacket, 'leg' + k, { p: [s * 0.006, 0, 0] });
    const x = s * D.hipX;
    P('skin', loft([[0.12, 0.045, 0.047], [0.2, 0.054, 0.056], [0.29, 0.053, 0.056], [0.4, 0.062, 0.064]], { seg: 8, rings: 5, capA: false, capB: false }).translate(x, 0, 0), C.skin, bend('leg' + k, 'shin' + k, D.hip - D.thigh));
    if (s < 0) P('cloth', loft([[-0.045, 0.001, 0.001, 0.055], [-0.028, 0.026, 0.008, 0.055], [0.02, 0.026, 0.008, 0.055], [0.036, 0.001, 0.001, 0.055]], { seg: 6, rings: 3, capA: false, capB: false }), C.cream, 'shin' + k, { r: [0, 0, 0.5] }); // a plaster: they never stop
    // slouchy socks with a stripe, big round-toed trainers
    P('cloth', tint(loft([[-0.19, 0.06, 0.062], [-0.135, 0.063, 0.065], [-0.132, 0.063, 0.065], [-0.104, 0.065, 0.067], [-0.101, 0.065, 0.067], [-0.08, 0.077, 0.079], [-0.05, 0.077, 0.079], [-0.042, 0.055, 0.057]], { seg: 10, rings: 7, capA: false }), (x, y) => (y > -0.133 && y < -0.103 ? C.jacketDk : C.cream)), null, 'shin' + k);
    const a = D.ankle, w = 0.094;
    P('gloss', loft([[-a * 0.8, w, 0.152, 0.047, 2.3], [-a * 0.42, w * 1.07, 0.158, 0.048, 2.3], [-a * 0.02, w * 0.98, 0.132, 0.03, 2.1], [a * 0.26, w * 0.82, 0.092, 0.002], [a * 0.46, w * 0.84, 0.088, -0.006], [a * 0.4, w * 0.62, 0.062, -0.002]], { seg: 14, rings: 7, capA: false, capB: false }), C.orange, 'foot' + k);
    P('cloth', loft([[-a, w * 0.98, 0.152, 0.048, 2.4], [-a * 0.95, w * 1.12, 0.169, 0.048, 2.4], [-a * 0.66, w * 1.12, 0.168, 0.048, 2.4], [-a * 0.6, w * 0.98, 0.152, 0.048, 2.4]], { seg: 14, rings: 3, capB: false }), C.cream, 'foot' + k);
    P('cloth', loft([[-0.05, 0.05, 0.02], [-0.04, 0.074, 0.046], [-0.01, 0.068, 0.055], [0.012, 0.012, 0.012]], { seg: 8, rings: 3, capA: false }), C.cream, 'foot' + k, { p: [0, -0.024, 0.15], r: [0.35, 0, 0] });
    P('cloth', tube([V3(-0.055, -0.006, 0), V3(0, 0.014, 0.005), V3(0.055, -0.006, 0)], 0.013, 0.008, { seg: 5, rings: 4 }), C.cream, 'foot' + k, { p: [0, 0.006, 0.112], r: [0.6, 0, 0] });
    // ---- arms: puffed short sleeves
    const ax = s * D.shX, ay = D.shY;
    P('cloth', loft([[-0.105, 0.05, 0.053], [-0.125, 0.079, 0.082], [-0.105, 0.09, 0.094], [-0.04, 0.088, 0.094], [0.025, 0.07, 0.078], [0.05, 0.025, 0.03]], { seg: 10, rings: 6 }), C.jacket, 'arm' + k);
    P('cloth', ring(-0.114, 0.075, 0.078, 0.011, 0.016, { seg: 4, rings: 10 }), C.jacketDk, 'arm' + k);
    P('skin', loft([[-0.35, 0.036, 0.038], [-0.27, 0.043, 0.045], [-0.18, 0.045, 0.047], [-0.07, 0.05, 0.052]], { seg: 8, rings: 6, capA: false, capB: false }).translate(ax, ay, 0), C.skin, bend('arm' + k, 'fore' + k, ay - D.upper));
    if (s < 0) { hand(P, k, s, 0.92, C.skin); P('cloth', loft([[-0.008, 0.045, 0.047], [-0.005, 0.054, 0.057], [0.04, 0.056, 0.059], [0.045, 0.046, 0.048]], { seg: 10, rings: 3 }), C.jacketDk, 'hand' + k); }
    else { // the handler's glove: big, padded, flared cuff
      hand(P, k, s, 1.24, C.orange, 'cloth');
      P('cloth', loft([[-0.03, 0.055, 0.06], [0.01, 0.06, 0.064], [0.075, 0.088, 0.092], [0.092, 0.092, 0.096], [0.088, 0.075, 0.08], [0.04, 0.05, 0.052]], { seg: 12, rings: 5, capA: false }), C.orangeDk, 'hand' + k); P('cloth', ring(0.088, 0.087, 0.091, 0.012, 0.013, { seg: 4, rings: 12 }), C.cream, 'hand' + k);
      P('cloth', bl(0.014, 0.04, 0.046), C.cream, 'hand' + k, { p: [0.062, -0.085, 0] });
    }
  });
  // ---- head: broad at the brow, small keen chin
  const head = K.headGeo({ r: [0.335, 0.3, 0.3], ws: 22, hs: 14, jaw: 0.2, jawP: 1.7, cheek: 0.03, soft: 0.75 });
  P('skin', head.clone(), C.skin, 'head', { p: [0, HY, 0] }); faceOn(M, head, false, [0, HY, 0]);
  P('skin', lathe([[0, 0], [0.045, 0.004], [0.048, 0.03], [0.03, 0.055], [0, 0.062]], { seg: 10, smoothing: 1 }), C.nose, 'head', { p: [0, HY - 0.055, 0.275], r: [Math.PI / 2 - 0.35, 0, 0] });
  for (const s of [-1, 1]) { P('skin', bl(0.032, 0.062, 0.05), C.skin, 'head', { p: [s * 0.325, HY - 0.035, -0.01], r: [0, 0, -s * 0.2] }); P('skin', tube([V3(-0.068, -0.002, -0.012), V3(-0.01, 0.013, 0.008), V3(0.066, 0.0, -0.018)].map((v) => V3(v.x * -s, v.y, v.z)), (v) => 0.016, (v) => 0.021 * Math.pow(Math.max(0.03, 1 - Math.abs(v * 2 - 0.75) ** 3 / 1.96), 0.6), { seg: 5, rings: 5 }), C.hair, 'brow' + (s < 0 ? 'L' : 'R')); }
  // hair: a windswept shock that kicks out behind the ears
  P('skin', loft([[-0.17, 0.13, 0.09, -0.15], [-0.1, 0.255, 0.17, -0.125], [0.02, 0.325, 0.235, -0.085], [0.15, 0.31, 0.26, -0.05], [0.22, 0.24, 0.22, -0.04]], { seg: 14, rings: 4, capB: false }), C.hair, 'head', { p: [0, HY, 0] });
  const lk = (w, th, ...q) => P('skin', lock(q.map((c) => V3(c[0], c[1], c[2])), w, th, { seg: 6, rings: 5, pow: 0.55 }), C.hair, 'head', { p: [0, HY, 0] });
  for (const s of [-1, 1]) { lk(0.075, 0.05, [s * 0.26, 0.09, -0.08], [s * 0.36, 0.0, -0.12], [s * 0.47, 0.03, -0.17]); lk(0.08, 0.055, [s * 0.24, 0.0, -0.12], [s * 0.33, -0.12, -0.17], [s * 0.42, -0.14, -0.24]); lk(0.08, 0.05, [s * 0.12, -0.04, -0.22], [s * 0.17, -0.18, -0.27], [s * 0.23, -0.23, -0.36]); lk(0.045, 0.024, [s * 0.3, 0.16, 0.1], [s * 0.325, 0.07, 0.115], [s * 0.3, -0.03, 0.15]); }
  lk(0.08, 0.05, [0, 0.0, -0.27], [0.0, -0.15, -0.32], [-0.03, -0.22, -0.41]); lk(0.062, 0.03, [0.13, 0.22, 0.2], [0.05, 0.18, 0.285], [-0.05, 0.165, 0.322]);
  // ---- hat: brim snapped up at the front, swept down into a tail behind
  const rx = 0.322, rz = 0.315, brim = skinGrid(32, 9, (u, v) => {
    const a = u * TAU, c = Math.cos(a), s = Math.sin(a), fr = sstep(0.42, 0.9, c), bk = sstep(0.1, -1, c), len = 0.115 + 0.125 * fr + 0.03 * Math.pow(Math.max(0, c), 16) + 0.12 * bk, el = mix(0.42, 1.36, fr) - bk * 0.74;
    const q = v < 0.5 ? v * 2.25 : (1 - v) * 2.25, qq = Math.min(1, q), side = v < 0.5 ? 1 : -1, n = 5; let out = 0, up = 0, e = 0; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n * qq; e = el * (0.45 + 0.75 * Math.min(1, m * 1.5)) + (bk > 0 ? bk * m * 0.35 : 0); out += Math.cos(e) * len * qq / n; up += Math.sin(e) * len * qq / n; }
    const th = 0.014 * side * Math.sqrt(Math.max(0, 1 - qq ** 6)); return V3(s * (rx + out - Math.sin(e) * th), up + Math.cos(e) * th, c * (rz + out - Math.sin(e) * th));
  });
  const at = (y) => { const m = new THREE.Mesh(brim, new THREE.MeshBasicMaterial({ side: 2 })); m.updateMatrixWorld(); return new THREE.Raycaster(V3(0, y, 2), V3(0, 0, -1)).intersectObject(m)[0].point.z; }, cz = at(0.13);
  P('straw', reUV(brim.clone(), 20, 10), C.straw, 'hat');
  P('straw', reUV(loft([[-0.01, 0.327, 0.317], [0.06, 0.325, 0.315], [0.14, 0.3, 0.29, -0.008], [0.205, 0.235, 0.225, -0.02], [0.24, 0.13, 0.125, -0.025], [0.25, 0.005, 0.005, -0.025]], { seg: 20, rings: 7, capA: false, capB: false }), 18, 6), C.straw, 'hat');
  P('cloth', loft([[0.0, 0.325, 0.315], [0.005, 0.337, 0.327], [0.075, 0.334, 0.324], [0.08, 0.32, 0.31]], { seg: 20, rings: 3, capA: false, capB: false }), C.jacketDk, 'hat');
  // a clover clasp holds the brim up
  P('gloss', place(K.lumpy(lathe([[0.052, -0.006], [0.056, 0.008], [0.034, 0.02], [0, 0.016]], { seg: 18, smoothing: 1 }), (v) => { const k = 0.9 + 0.2 * Math.cos(Math.atan2(v.x, v.z) * 3 + Math.PI); v.x *= k; v.z *= k; }), { r: [Math.PI / 2, 0, 0] }), C.orange, 'hat', { p: [0, 0.13, cz + 0.004], r: [-0.1, 0, 0] }); P('gloss', bl(0.016, 0.016, 0.012, 6), C.cream, 'hat', { p: [0, 0.13, cz + 0.024] });
  // wheat feelers
  M.each((s, k) => {
    P('cloth', tube([V3(0, -0.06, -0.02), V3(s * 0.004, 0.06, 0.005), V3(s * 0.035, 0.2, 0)], 0.013, 0.013, { seg: 5, rings: 4, up: V3(1, 0, 0) }), C.strawDk, 'ant' + k);
    P('cloth', tube([V3(0, 0, 0), V3(s * 0.03, 0.06, -0.01), V3(s * 0.065, 0.1, -0.02)], 0.012, 0.012, { seg: 5, rings: 3, up: V3(1, 0, 0) }), C.strawDk, 'tip' + k);
    const ear = new THREE.CatmullRomCurve3([V3(s * 0.05, 0.075, -0.015), V3(s * 0.1, 0.14, -0.03), V3(s * 0.165, 0.175, -0.04), V3(s * 0.25, 0.16, -0.045)]); // plump grains in pairs up the stalk
    for (let i = 0; i < 9; i++) { const v = 0.08 + i * 0.105, p = ear.getPoint(v), d = ear.getTangent(v), a = Math.atan2(-d.x, d.y), q = i === 8 ? 0 : i % 2 ? 1 : -1, z = 1 - 0.25 * Math.abs(v - 0.4); P('cloth', bl(0.021 * z, 0.043 * z, 0.024 * z, 5), i % 2 ? '#ffe07a' : C.straw, 'tip' + k, { p: [p.x + d.y * q * 0.017, p.y - d.x * q * 0.017, p.z], r: [0, 0, a - q * 0.38] }); }
  });
  // ---- basket on the back, its lid ajar, somebody inside
  const sq = 3.2; P('straw', K.shadeBelow(reUV(loft([[-0.16, 0.1, 0.075, -0.1, sq], [-0.15, 0.125, 0.092, -0.1, sq], [0.0, 0.15, 0.108, -0.115, sq], [0.14, 0.175, 0.122, -0.125, sq], [0.14, 0.155, 0.102, -0.125, sq], [0.04, 0.14, 0.09, -0.12, sq]], { seg: 16, rings: 6 }), 12, 6), -0.16, 0.05, 0.75), C.wicker, 'basket');
  P('cloth', loft([[0.118, 0.168, 0.116, -0.125, sq], [0.12, 0.187, 0.134, -0.125, sq], [0.152, 0.189, 0.136, -0.125, sq], [0.156, 0.16, 0.108, -0.125, sq]], { seg: 16, rings: 3, capA: false, capB: false }), C.wickerDk, 'basket');
  P('cloth', loft([[0.08, 0.145, 0.095, -0.12, sq], [0.085, 0.14, 0.09, -0.12, sq]], { seg: 16, rings: 1 }), '#3a1f1a', 'basket');
  P('straw', reUV(loft([[-0.004, 0.17, 0.118, -0.125, sq], [-0.006, 0.19, 0.137, -0.125, sq], [0.022, 0.19, 0.137, -0.125, sq], [0.06, 0.13, 0.09, -0.125, 2.6], [0.075, 0.02, 0.015, -0.125]], { seg: 16, rings: 5 }), 12, 4), C.wicker, 'lid'); P('cloth', bl(0.024, 0.026, 0.024, 7), C.orange, 'lid', { p: [0, 0.088, -0.125] });
  const fur = '#7fd4ff', fd = '#3f9fe0'; P('skin', bl(0.105, 0.085, 0.08, 12), fur, 'pet'); // a shy lodger
  for (const s of [-1, 1]) { P('skin', leaf([V3(s * 0.055, 0.045, 0), V3(s * 0.12, 0.085, -0.01), V3(s * 0.19, 0.075, -0.015)], 0.036, 0.022, { seg: 5, rings: 4 }), fd, 'pet'); P('skin', bl(0.02, 0.028, 0.01, 7), '#1a1426', 'pet', { p: [s * 0.042, 0.012, -0.075], r: [0, s * -0.4, 0] });  P('skin', bl(0.018, 0.012, 0.006, 6), '#ff9ab0', 'pet', { p: [s * 0.075, -0.018, -0.058], r: [0, s * -0.8, 0] }); }
  P('skin', bl(0.013, 0.01, 0.01, 6), '#ff8a5c', 'pet', { p: [0, -0.006, -0.08] });
  // straps over the shoulders
  for (const s of [-1, 1]) P('cloth', tube([V3(s * 0.12, 0.05, -0.17), V3(s * 0.13, 0.24, -0.17), V3(s * 0.13, 0.325, -0.06), V3(s * 0.128, 0.305, 0.09), V3(s * 0.126, 0.2, 0.158), V3(s * 0.135, 0.07, 0.125), V3(s * 0.165, 0.03, 0.03), V3(s * 0.15, 0.02, -0.12)], 0.022, 0.011, { seg: 4, rings: 14, up: V3(0, 0.3, 1) }), C.strap, 'spine');
  // ---- charms: three on the belt, one in the glove
  pets.slice(0, 3).forEach((c, i) => { const j = 'ch' + i; charm((b, g, col, jj, o) => { if (o) place(g, o); P(b, g, col, j, { p: [0, -0.082, 0.04] }); }, j, j, 0.05, c); });
  charm(P, 'charm', 'charmCap', 0.088, opts.held || '#ffcf3a', [0, 0.02, -0.07]);
  done(stdMats({ jacket: K.mat('#ffffff', { finish: 'cloth', map: jacketTex() }) }));
  burst(M, C.jacket); bang(M, 1.98); M.kind = 'kid'; return finish(M, 1.13);
}
// game size: the figure is drawn a little small and scaled here, inside its own group
function finish(M, k) { M.bake(); M.root.scale.setScalar(k); const g = new THREE.Group(); g.name = M.root.name; g.userData = { ...M.root.userData }; g.add(M.root); return g; }
// ===================================================================  the Leader
const DL = { hip: 0.66, neck: 1.165, shX: 0.19, shY: 1.08, upper: 0.215, fore: 0.205, hipX: 0.09, thigh: 0.27, ankle: 0.12, armOut: 0.3, lean: 0 };
const coatTex = (type) => K.paint(256, 256, (g, w, h) => { // top half: bodice; bottom half: skirt. Front in the middle
  g.fillStyle = CL.coat; g.fillRect(0, 0, w, h); const m = w / 2, hh = h / 2;
  const v = (x0, x1, x2, x3, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(m - x0, 0); g.quadraticCurveTo(m - x1, hh * 0.6, m - x1, hh); g.quadraticCurveTo(m - x2 * 0.7, hh * 1.5, m - x3, h); g.lineTo(m + x3, h); g.quadraticCurveTo(m + x2 * 0.7, hh * 1.5, m + x1, hh); g.quadraticCurveTo(m + x1, hh * 0.6, m + x0, 0); g.fill(); };
  g.fillStyle = CL.trim; g.fillRect(0, h * 0.945, w, h * 0.055); v(40, 13, 22, 38, CL.trim); v(35, 8, 17, 32, CL.cream);
  g.fillStyle = type; for (const [y, r] of [[0.7, 6], [0.8, 7], [0.9, 8]]) { g.beginPath(); g.moveTo(m, h * y - r * 1.5); g.lineTo(m + r, h * y); g.lineTo(m, h * y + r * 1.5); g.lineTo(m - r, h * y); g.fill(); }
});
function buildLeader(opts) {
  const type = TYPES[opts.type] || TYPES.bloom, tc = new THREE.Color(type), dk = '#' + tc.clone().multiplyScalar(0.52).getHexString(), lt = '#' + tc.clone().lerp(new THREE.Color('#ffffff'), 0.3).getHexString();
  const M = new K.Model('bt_leader'), D = folkRig(M, DL), HY = 0.275;
  M.joint('skirt', 'hips', [0, 0.05, 0]); M.joint('mantle', 'spine', [0, 0.4, 0]); M.joint('cape1', 'spine', [0, 0.39, -0.13]); M.joint('cape2', 'cape1', [0, -0.3, -0.08]); M.joint('cape3', 'cape2', [0, -0.28, -0.05]);
  M.joint('crown', 'head', [0, HY + 0.14, -0.01], [-0.12, 0, 0]); M.joint('braid', 'spine', [-0.16, 0.36, 0.12]);
  M.each((s, k) => M.joint('brow' + k, 'head', [s * 0.1, HY + 0.12, 0.25]));
  [-1.35, -0.92, -0.5, 0.5, 0.92, 1.35].forEach((a, i) => M.joint('ch' + i, 'spine', [Math.sin(a) * 0.172, 0.055, Math.cos(a) * 0.158], [0, a, 0]));
  M.joint('staff', null, [0.49, 0, 0.16]); M.joint('bell', 'staff', [0, 1.945, 0]); M.joint('charm', null, [-0.3, 1, 0.3]); M.joint('charmCap', 'charm', [0, 0.02, -0.07]);
  const { P, done } = skinner(M), half = (g, lo) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, (lo ? 0 : 0.5) + a.getY(i) * 0.5); return g; };
  // ---- long coat: fitted above, sweeping below, turned under at the hem
  P('coat', half(loft([[0.02, 0.152, 0.138], [0.08, 0.15, 0.135], [0.18, 0.172, 0.15], [0.29, 0.2, 0.165, 0.006], [0.37, 0.19, 0.15], [0.43, 0.12, 0.115], [0.46, 0.09, 0.09]], { seg: 20, rings: 8, capA: false, capB: false }), 0), null, 'spine');
  const fold = (u, v, y) => 1 + 0.05 * Math.cos(u * TAU * 6 + Math.PI) * sstep(-0.05, -0.4, y);
  P('coat', half(K.shadeBelow(loft([[-0.455, 0.315, 0.3], [-0.42, 0.31, 0.292], [-0.3, 0.262, 0.245], [-0.15, 0.203, 0.19], [-0.04, 0.165, 0.15], [0.01, 0.152, 0.138]], { seg: 24, rings: 7, f: fold, capA: false, capB: false }), -0.46, -0.1, 0.8), 1), null, 'skirt');
  P('cloth', loft([[-0.2, 0.16, 0.15], [-0.42, 0.3, 0.285], [-0.46, 0.312, 0.297], [-0.455, 0.316, 0.301]], { seg: 24, rings: 3, f: fold, capA: false, capB: false }), CL.coatDk, 'skirt');
  P('cloth', ring(0.05, 0.156, 0.142, 0.016, 0.028, { seg: 4, rings: 18 }), CL.boot, 'spine'); P('gloss', place(lathe([[0.0, 0], [0.046, 0], [0.05, 0.012], [0.03, 0.024], [0, 0.026]], { seg: 6, smoothing: 1 }), { r: [Math.PI / 2, 0, 0] }), CL.trim, 'spine', { p: [0, 0.05, 0.155] });
  P('skin', loft([[0.4, 0.075, 0.075], [0.53, 0.07, 0.07]], { seg: 10, capA: false, capB: false }), CL.skin, 'spine');
  P('cloth', loft([[0.4, 0.125, 0.12], [0.44, 0.115, 0.112], [0.5, 0.108, 0.106], [0.51, 0.098, 0.096], [0.46, 0.08, 0.08]], { seg: 14, rings: 4, capA: false, capB: false }), CL.cream, 'spine'); P('gloss', bl(0.03, 0.034, 0.02, 8), type, 'spine', { p: [0, 0.445, 0.122] });
  // ---- legs and boots, mostly under the skirt
  M.each((s, k) => {
    const x = s * D.hipX, a = D.ankle, w = 0.078;
    P('cloth', loft([[0.13, 0.05, 0.053], [0.25, 0.058, 0.062], [0.39, 0.06, 0.064], [0.6, 0.075, 0.08]], { seg: 8, rings: 5, capA: false, capB: false }).translate(x, 0, 0), CL.coatDk, bend('leg' + k, 'shin' + k, D.hip - D.thigh));
    P('gloss', loft([[-0.27, 0.06, 0.064], [-0.12, 0.07, 0.075], [-0.05, 0.08, 0.085], [-0.045, 0.06, 0.064]], { seg: 10, rings: 4, capA: false }), CL.boot, 'shin' + k); P('gloss', ring(-0.05, 0.075, 0.08, 0.01, 0.012, { seg: 4, rings: 10 }), CL.trim, 'shin' + k);
    P('gloss', loft([[-a * 0.82, w, 0.14, 0.045, 2.2], [-a * 0.45, w * 1.04, 0.14, 0.045, 2.2], [0, w * 0.9, 0.105, 0.022], [a * 0.4, w * 0.8, 0.075, 0]], { seg: 12, rings: 5, capA: false }), CL.boot, 'foot' + k); P('cloth', loft([[-a, w, 0.142, 0.046, 2.3], [-a * 0.95, w * 1.09, 0.152, 0.046, 2.3], [-a * 0.75, w * 1.08, 0.151, 0.046, 2.3], [-a * 0.7, w * 0.95, 0.138, 0.046, 2.3]], { seg: 12, rings: 3, capB: false }), CL.trim, 'foot' + k);
    // sleeves that widen to a turned-back cuff
    P('cloth', loft([[-0.42, 0.05, 0.052], [-0.36, 0.05, 0.052], [-0.215, 0.05, 0.053], [-0.08, 0.062, 0.066], [0.02, 0.064, 0.07], [0.05, 0.03, 0.035]], { seg: 10, rings: 7, capA: false }).translate(s * D.shX, D.shY, 0), CL.coat, bend('arm' + k, 'fore' + k, D.shY - D.upper));
    P('cloth', loft([[-0.035, 0.05, 0.052], [-0.03, 0.075, 0.08], [0.045, 0.088, 0.094], [0.055, 0.075, 0.08], [0.03, 0.05, 0.052]], { seg: 12, rings: 5, capA: false, capB: false }), CL.cream, 'hand' + k); P('gloss', ring(0.046, 0.083, 0.089, 0.011, 0.011, { seg: 4, rings: 12 }), CL.trim, 'hand' + k);
    hand(P, k, s, 0.92, CL.skin);
  });
  // ---- mantle: two rows of leaves lying over the shoulders like roof tiles
  const row = (n, a0, len, w, r0, r1, y0, col, off) => { for (let i = 0; i < n; i++) { const a = mix(-Math.PI + a0, Math.PI - a0, i / (n - 1)) + Math.PI, s = Math.sin(a), c = Math.cos(a), sh = 1 + 0.62 * s * s, at = (r, y) => V3(s * r * sh, y, c * r * 0.86); P('cloth', K.gradY(leaf([at(r0, y0 + 0.035), at(mix(r0, r1, 0.5), y0 + 0.045), at(r1, y0 - 0.02), at(r1 + 0.055, y0 - len)], w, 0.016, { pw: 0.8, base: 0.45, rings: 5, seg: 5, up: V3(s * 0.5, 1, c * 0.5) }), y0 - len, y0 + 0.02, col[0], col[1]), null, 'mantle'); } };
  row(11, 0.42, 0.2, 0.096, 0.09, 0.185, 0.03, [dk, type]); row(9, 0.6, 0.075, 0.066, 0.07, 0.135, 0.062, [type, lt]);
  // ---- cape: one curved sheet with three soft folds, bright lining
  const cy = (v) => mix(1.075, 0.2, v), cape = skinGrid(20, 9, (u, v0) => { const jj = Math.round(v0 * 9), v = jj <= 7 ? jj / 7 * 0.925 : jj === 8 ? 0.94 : 1, o = u < 0.5, q = (o ? u * 4 - 1 : 3 - u * 4), a = q * mix(1.25, 0.98, v), r = mix(0.15, 0.46, Math.pow(v, 0.8)) + 0.022 * v * Math.cos(q * 9), th = o ? 0.008 : -0.008; return V3(Math.sin(a) * (r + th) * 1.08, cy(v) - 0.05 * v * Math.cos(q * 9) * 0.6, -Math.cos(a) * (r + th) - 0.03 * v); });
  { const n = cape.attributes.position.count, w = 21, col = new Float32Array(n * 3), A = new THREE.Color(dk), B = new THREE.Color(type), Y1 = new THREE.Color(CL.trim); for (let i = 0; i < n; i++) { const c = i % w, j = Math.floor(i / w), q = c <= 10 ? (j >= 8 ? Y1 : A) : B; col.set([q.r, q.g, q.b], i * 3); } cape.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  P('cloth', cape, null, (x, y) => { const t1 = sstep(0.93, 0.66, y), t2 = sstep(0.62, 0.36, y); return [['cape1', 1 - t1], ['cape2', t1 * (1 - t2)], ['cape3', t1 * t2]]; });
  // ---- head: long and calm
  const head = K.headGeo({ r: [0.285, 0.31, 0.275], ws: 22, hs: 14, jaw: 0.13, jawP: 1.8, cheek: 0.02, soft: 0.75 }); P('skin', head.clone(), CL.skin, 'head', { p: [0, HY, 0] }); faceOn(M, head, true, [0, HY, 0]);
  P('skin', lathe([[0, 0], [0.036, 0.004], [0.036, 0.03], [0.022, 0.058], [0, 0.064]], { seg: 10, smoothing: 1 }), CL.nose, 'head', { p: [0, HY - 0.06, 0.252], r: [Math.PI / 2 - 0.1, 0, 0] });
  for (const s of [-1, 1]) { P('skin', bl(0.028, 0.055, 0.042), CL.skin, 'head', { p: [s * 0.28, HY - 0.03, -0.01] }); P('gloss', bl(0.02, 0.03, 0.02, 7), CL.trim, 'head', { p: [s * 0.295, HY - 0.1, 0.0] });
    P('skin', tube([V3(-s * -0.055, -0.012, -0.008), V3(s * -0.005, 0.012, 0.006), V3(s * 0.06, 0.002, -0.022)], 0.012, (v) => 0.015 * Math.pow(Math.max(0.03, 1 - Math.abs(v * 2 - 0.6) ** 3 / 2.75), 0.6), { seg: 5, rings: 5 }), CL.hair, 'brow' + (s < 0 ? 'L' : 'R')); }
  // hair: swept back in one big wave, gathered in a thick plait over the shoulder
  P('skin', loft([[-0.25, 0.1, 0.07, -0.16], [-0.17, 0.22, 0.14, -0.15], [-0.02, 0.305, 0.215, -0.09], [0.13, 0.3, 0.25, -0.05], [0.24, 0.23, 0.22, -0.03], [0.32, 0.12, 0.13, -0.04]], { seg: 16, rings: 6 }), CL.hair, 'head', { p: [0, HY, 0] });
  const lk = (w, th, ...q) => P('skin', lock(q.map((c) => V3(...c)), w, th, { seg: 6, rings: 6, pow: 0.55 }), CL.hair, 'head', { p: [0, HY, 0] });
  lk(0.11, 0.045, [0.12, 0.19, 0.17], [-0.08, 0.15, 0.232], [-0.235, 0.05, 0.18], [-0.275, -0.1, 0.12]); lk(0.075, 0.035, [0.14, 0.2, 0.17], [0.235, 0.11, 0.15], [0.285, -0.02, 0.09]);
  const bp = [V3(-0.17, 1.275, -0.15), V3(-0.255, 1.18, -0.05), V3(-0.225, 1.09, 0.13), V3(-0.175, 0.97, 0.215), V3(-0.16, 0.84, 0.215), V3(-0.165, 0.76, 0.22)], bw = (v) => 0.058 * (1 - 0.3 * v) * (0.8 + 0.3 * Math.abs(Math.sin(v * Math.PI * 6)));
  P('skin', tube(bp, bw, (v) => bw(v) * 0.85, { seg: 7, rings: 24, up: V3(0, 0.3, 1) }), CL.hair, (x, y) => { const t = sstep(1.24, 1.1, y); return [['head', 1 - t], ['braid', t]]; });
  P('gloss', ring(0, 0.036, 0.034, 0.012, 0.014, { seg: 4, rings: 8 }).translate(-0.165, 0.76, 0.22), CL.trim, () => [['braid', 1]]); P('skin', lock([V3(-0.165, 0.765, 0.22), V3(-0.168, 0.71, 0.225), V3(-0.155, 0.65, 0.225)], 0.045, 0.036, { seg: 6, rings: 5 }), CL.hair, () => [['braid', 1]]);
  // ---- crown: the brim of a straw hat, stood on edge and cut into a rising sun
  const sun = [], N = 9; for (let i = 0; i <= N * 2; i++) { const a = mix(-1.72, 1.72, i / (N * 2)), tall = i % 2 ? (i % 4 === 1 ? 0.63 : 0.51) : 0.385; sun.push([Math.sin(a) * tall * 0.92, Math.cos(a) * tall * 0.98 - 0.02]); } for (let i = 8; i >= 0; i--) { const a = mix(-1.6, 1.6, i / 8); sun.push([Math.sin(a) * 0.25, Math.cos(a) * 0.17 - 0.02]); }
  const sg = extrude(sun, 0.03, { bevel: 0.01, bevelSeg: 1 }); { const p = sg.attributes.position, uv = sg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getX(i), p.getY(i) + 0.02) * 5, Math.hypot(p.getX(i), p.getY(i) + 0.02) * 15); K.lumpy(sg, (v) => { const r = Math.hypot(v.x, v.y); v.z -= r * r * 0.35; }); }
  P('straw', sg, C.straw, 'crown', { p: [0, 0.02, 0.015] });
  P('cloth', tube([-1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5].map((a) => V3(Math.sin(a) * 0.33, Math.cos(a) * 0.345 - 0.0, 0.0)), 0.013, 0.013, { seg: 5, rings: 16, up: V3(0, 0, 1) }), type, 'crown', { p: [0, 0.0, -0.0] });
  P('straw', reUV(loft([[-0.02, 0.29, 0.28], [-0.015, 0.32, 0.31], [0.065, 0.322, 0.312], [0.075, 0.3, 0.288]], { seg: 20, rings: 3, capA: false, capB: false }), 16, 1), C.straw, 'crown');
  P('gloss', ring(-0.012, 0.312, 0.302, 0.014, 0.014, { seg: 4, rings: 20 }), CL.trim, 'crown'); P('gloss', ring(0.07, 0.312, 0.302, 0.014, 0.014, { seg: 4, rings: 20 }), CL.trim, 'crown');
  charm((b, g, col, j, o) => { if (o) place(g, o); P(b, g, col, 'crown', { p: [0, 0.035, 0.334] }); }, 'crown', 'crown', 0.045, type);
  // ---- hoop staff: a wand bent into a ring, with the great acorn hanging inside it
  P('cloth', tube([V3(0, 0.03, 0), V3(0.008, 0.5, 0), V3(-0.006, 1.0, 0), V3(0, 1.63, 0)], 0.024, 0.024, { seg: 6, rings: 10, up: V3(0, 0, 1) }), CL.wood, 'staff');
  P('gloss', lathe([[0, 0], [0.03, 0.004], [0.034, 0.05], [0.028, 0.085]], { seg: 8, smoothing: 1 }), CL.trim, 'staff'); for (const y of [0.92, 1.12]) P('gloss', ring(y, 0.022, 0.022, 0.01, 0.014, { seg: 4, rings: 8 }), CL.trim, 'staff'); P('cloth', loft([[0.93, 0.027, 0.027], [1.11, 0.026, 0.026]], { seg: 6, rings: 1, capA: false, capB: false }), type, 'staff', { p: [-0.004, 0, 0] });
  P('cloth', place(new THREE.TorusGeometry(0.165, 0.022, 6, 24), { p: [0, 1.79, 0] }), CL.wood, 'staff'); P('gloss', ring(1.595, 0.026, 0.026, 0.013, 0.02, { seg: 4, rings: 8 }), CL.trim, 'staff'); P('gloss', bl(0.03, 0.03, 0.03, 7), CL.trim, 'staff', { p: [0, 1.985, 0] });
  for (const q of [-1, 1]) P('cloth', leaf([V3(q * 0.01, 1.6, 0.012), V3(q * 0.1, 1.61, 0.02), V3(q * 0.205, 1.69, 0.0)], 0.036, 0.014, { seg: 5, rings: 5, up: V3(0, 0, 1) }), type, 'staff');
  charm((b, g, col, j, o) => { if (o) place(g, o); P(b, g, col, 'bell', { p: [0, -0.112, 0] }); }, 'bell', 'bell', 0.0675, lt);
  [0, 1, 2, 3, 4, 5].forEach((i) => charm((b, g, col, j, o) => { if (o) place(g, o); P(b, g, col, 'ch' + i, { p: [0, -0.075, 0.034] }); }, 'ch' + i, 'ch' + i, 0.044, i % 2 ? lt : type));
  charm(P, 'charm', 'charmCap', 0.088, type, [0, 0.02, -0.07]);
  done(stdMats({ coat: K.mat('#ffffff', { finish: 'cloth', map: coatTex(type) }) })); burst(M, lt); bang(M, 2.32); M.kind = 'leader';
  const g = finish(M, 1.15); if (!opts.podium) return g;
  const o = new THREE.Group(), pod = podium(opts.type); g.position.y = pod.userData.top; o.add(pod, g); o.userData = { ...g.userData, podium: pod }; return o;
}
// the Leader's dais: a clover of turf-green stone with a glowing ring in the type colour
export function podium(typeName = 'bloom') {
  const type = TYPES[typeName] || TYPES.bloom, M = new K.Model('podium'), g = M.root;
  const clover = (r) => Array.from({ length: 48 }, (_, i) => { const a = i / 48 * TAU, q = r * (0.9 + 0.1 * Math.pow(Math.abs(Math.sin(a * 2)), 0.6)); return [Math.sin(a) * q, Math.cos(a) * q]; });
  const slab = (r, y0, y1, c, bevel, finish = 'matte') => M.add(extrude(clover(r), y1 - y0, { bevel, bevelSeg: 2 }), typeof c === 'string' ? K.mat(c, { finish }) : c, null, { p: [0, (y0 + y1) / 2, 0], r: [-Math.PI / 2, 0, 0] });
  slab(1.04, 0, 0.13, '#d9bd86', 0.03); slab(0.9, 0.11, 0.22, '#f3e0b2', 0.03); slab(0.79, 0.2, 0.234, K.glow('#' + new THREE.Color(type).lerp(new THREE.Color('#fff'), 0.15).getHexString()), 0.01); slab(0.73, 0.2, 0.24, CL.coat, 0.008);
  g.userData.top = 0.24; g.name = 'podium'; return g;
}
const build = (opts = {}) => (opts.leader ? buildLeader(opts) : buildKid(opts));

// ===================================================================  movement tools
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mI = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), X1 = V3(1, 0, 0);
function rel(o, root, out = new THREE.Matrix4()) { out.identity(); for (let b = o; b && b !== root; b = b.parent) { b.updateMatrix(); out.premultiply(b.matrix); } return out; } // a joint seen from the model's own origin
const relQ = (o, root, out) => { out.identity(); for (let b = o; b && b !== root; b = b.parent) out.premultiply(b.quaternion); return out; };
// put the end of a limb at `to` (model space); the knee or elbow points toward `pole`
function reach(M, limb, k, to, pole) {
  const J = M.J, D = M.D, leg = limb === 'leg', a = J[(leg ? 'leg' : 'arm') + k], b = J[(leg ? 'shin' : 'fore') + k], l1 = leg ? D.thigh : D.upper, l2 = leg ? D.hip - D.thigh - D.ankle : D.fore;
  rel(a.parent, M.root, mA); mI.copy(mA).invert(); const v = to.clone().applyMatrix4(mI).sub(a.position), d = clamp(v.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); v.normalize();
  const z = pole.clone().transformDirection(mI); if (!leg) z.negate(); const y = v.negate(), x = y.clone().cross(z).normalize(); z.crossVectors(x, y);
  const an = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), kn = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)), g = leg ? 1 : -1;
  a.quaternion.setFromRotationMatrix(mB.makeBasis(x, y, z)).multiply(qA.setFromAxisAngle(X1, -g * an)); b.quaternion.setFromAxisAngle(X1, g * kn);
}
// stand on a spot. y: height of the sole, yaw: toes out, heel: lifted onto the toes, tip: toes lifted
function foot(M, k, x, z, { y = 0, yaw = 0, heel = 0 } = {}) {
  const s = k === 'L' ? -1 : 1, a = M.D.ankle, tz = heel >= 0 ? (M.kind === 'kid' ? 0.205 : 0.19) : -0.1; qB.setFromEuler(new THREE.Euler(heel, s * yaw, 0, 'YXZ')); const q = qB.clone(), yw = qC.setFromEuler(new THREE.Euler(0, s * yaw, 0));
  const toe = V3(0, 0, tz).applyQuaternion(yw).add(V3(x, y, z)), an = V3(0, a, -tz).applyQuaternion(q).add(toe); reach(M, 'leg', k, an, V3(s * (0.12 + yaw * 0.8), 0, 1));
  const f = M.J['foot' + k]; relQ(f.parent, M.root, qA).invert(); f.quaternion.copy(qA).multiply(q);
}
// turn a hand: where the fingers point, where the palm faces
function palm(M, k, fingers, face) {
  const h = M.J['hand' + k], s = k === 'L' ? -1 : 1, y = V3(...fingers).normalize().negate(), x = V3(...face).multiplyScalar(-s), z = x.clone().cross(y).normalize(); x.crossVectors(y, z);
  relQ(h.parent, M.root, qA).invert(); h.quaternion.copy(qA).multiply(qB.setFromRotationMatrix(mB.makeBasis(x, y, z)));
}
// smooth keyframes: [[time, a, b, ...], ...]
const key = (u, F) => { if (u <= F[0][0]) return F[0].slice(1); for (let i = 1; i < F.length; i++) if (u < F[i][0]) { const t = sstep(F[i - 1][0], F[i][0], u); return F[i].slice(1).map((x, c) => mix(F[i - 1][c + 1], x, t)); } return F.at(-1).slice(1); };
const hit = (x, hz, damp, soft = 0.09) => (x <= 0 ? 0 : jelly(x, hz, damp) * sstep(0, soft, x)); // a wobble that starts softly, so nothing snaps
const on = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x)), arc = (x) => (x <= 0 || x >= 1 ? 0 : 4 * x * (1 - x));
function soles(M) { let y = 9; for (const k of ['L', 'R']) { rel(M.J['foot' + k], M.root, mA); for (const z of [-0.11, 0.05, 0.21]) for (const x of [-0.07, 0.07]) y = Math.min(y, V3(x, -M.D.ankle, z).applyMatrix4(mA).y); } return y; }
const setFace = (M, n) => { const t = M.faces[n] || M.faces.base; if (M.faceMesh.material.map !== t) M.faceMesh.material.map = t; };

// ---------- the Trainer's movements
function poseKid(M, t, anim) {
  const J = folkPose(M, t, anim === 'walk' ? 'walk' : 'idle', { speed: 1.12 }), S = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z), sin = Math.sin, RH = V3(0.36, 0.62, 0.26), LH = V3(-0.29, 0.65, 0.22);
  let face = blink(t) ? 'blink' : 'base', ant = 0, antZ = 0, antB = 0, brow = 0.16, browY = 0, hatY = 0, hatX = 0, hatZ = 0, sw = 0, lid = -0.24, petY = 0, held = 1, cs = 1, cap = 0, bu = -1, mark = 0, up = V3(0, 1, 0), spin = 0; const cp = V3(0, 0, 0), free = { on: 0 };
  const hips = (x, y, z, rx = 0, ry = 0, rz = 0) => { J.hips.position.set(x, M.D.hip + y, z); S('hips', rx, ry, rz); };
  let elbR = V3(0.5, -0.4, -0.8), elbL = V3(-0.7, -0.3, -0.7), palmR = [[-0.15, 0.1, 1], [-0.1, 1, 0]], palmL = [[0.35, 0.2, 1], [0.6, -0.2, 0]];
  const stance = (heel = 0) => { foot(M, 'L', -0.15, 0.1, { yaw: 0.15, heel: Math.max(0, heel) }); foot(M, 'R', 0.16, -0.12, { yaw: 0.5, heel: 0.12 + Math.max(0, heel) }); };
  if (anim === 'idle') { // up on the toes, juggling the charm; every third throw is a show-off one
    const T = 3.6, u = t % T, w = sin(t * TAU / 0.6), b = 0.5 + 0.5 * w, sway = sin(t * TAU / 1.8);
    const th = [[0.3, 0.75, 0.16], [1.05, 1.5, 0.18], [2.0, 2.85, 0.52]]; let y = 0, dip = 0, big = 0; for (const [a, e, h] of th) { const x = (u - a) / (e - a); y += arc(x) * h; dip += -on(a - 0.22, a - 0.08, a - 0.06, a + 0.04, u) * (0.03 + h * 0.08) + on(a - 0.04, a + 0.04, a + 0.06, a + 0.25, u) * (0.03 + h * 0.06) + (u > e ? -0.055 * sin(Math.min(1, (u - e) / 0.28) * Math.PI) * (1 + h) : 0); if (h > 0.3) { big = clamp(x, 0, 1); spin = K.ease(big) * TAU * 2; } }
    const lk = on(1.95, 2.15, 2.75, 2.95, u), yes = on(2.86, 2.95, 3.25, 3.5, u);
    hips(sway * 0.022, -0.028 - b * 0.02 + lk * 0.012 - yes * 0.02, 0.02, 0.04, 0.1, sway * 0.03); S('spine', 0.15 - lk * 0.12, -0.08 + sway * 0.05, -sway * 0.04); S('head', -0.17 - lk * 0.4 + yes * 0.1, -0.02 + sin(t * TAU / T) * 0.14 * (1 - lk) + y * 0.1, 0.05 - yes * 0.12); stance(b * 0.12);
    RH.y += dip * 1.1; RH.x += sway * 0.02; LH.y += w * 0.02 + yes * 0.1; free.on = y > 0.002 ? 1 : 0; free.y = y; ant = w * 0.1 - lk * 0.2 + yes * 0.25 * sin(u * 26); antB = sin(t * TAU / 0.6 - 1) * 0.16; sw = sin(t * TAU / 0.6 - 0.7) * 0.12; petY = sstep(0, 1, sin(t * 0.87)) * 0.03; lid -= petY * 5; if (lk > 0.3) face = 'look'; if (yes > 0.4) face = 'happy'; browY = lk * 0.02; brow -= lk * 0.2 + yes * 0.1;
  } else if (anim === 'spot') { // freeze, leap, land in a challenge: one finger at Pip, charm cocked behind the ear
    const T = 2.6, u = t % T, cr = on(0.02, 0.16, 0.18, 0.26, u), a = clamp((u - 0.22) / 0.46, 0, 1), h = arc(a) * 0.36, fly = h > 0 ? sstep(0, 0.3, a) * (1 - sstep(0.8, 1, a)) : 0, ld = hit(u - 0.66, 2.3, 5), dn = Math.max(0, ld), P = on(0.66, 0.86, 2.2, 2.55, u), j = u > 0.86 ? jelly(u - 0.86, 3.5, 5) : 0;
    hips(0, -0.045 - cr * 0.12 + h + fly * 0.06 - dn * 0.11 - P * 0.03, P * 0.06, 0, mix(0.1, -0.22, P), P * -0.06); S('spine', 0.13 + cr * 0.15 - fly * 0.3 + P * 0.12, mix(-0.08, -0.12, P), P * 0.12); S('head', -0.14 - fly * 0.15 - P * 0.1 + dn * 0.15, mix(0, 0.3, P), -0.1 * P);
    foot(M, 'L', mix(-0.15, -0.13, P) - fly * 0.07, mix(0.1, 0.22, P), { y: h * 1.02, yaw: 0.15 + fly * 0.3, heel: fly * 0.6 }); foot(M, 'R', 0.16 + fly * 0.07, -0.12 - P * 0.03, { y: h * 1.02, yaw: 0.5, heel: 0.12 + fly * 0.6 + P * 0.15 });
    RH.set(...key(u, [[0, 0.36, 0.62, 0.26], [0.16, 0.33, 0.52, 0.12], [0.36, 0.48, 1.08, 0.02], [0.6, 0.46, 1.02, 0.0], [0.86, 0.55, 0.9, 0.02], [2.2, 0.55, 0.9, 0.02], [2.55, 0.36, 0.62, 0.26]])); LH.set(...key(u, [[0, -0.29, 0.65, 0.22], [0.16, -0.33, 0.5, 0.05], [0.36, -0.48, 1.08, 0.02], [0.6, -0.46, 1.0, 0.05], [0.84, -0.26, 0.86, 0.5], [2.2, -0.26, 0.86, 0.5], [2.55, -0.29, 0.65, 0.22]])); LH.z += j * 0.03; RH.y += j * 0.02;
    palmL = [[0.1 - 0.9 * fly, 0.05 + fly, 1 - fly], [0.3, -1, 0]]; palmR = [[-0.1 + 0.7 * P, 0.5 - 0.1 * P, 1 - P * 0.6], [-0.1, 1, P * 0.25]]; elbR = V3(1, -0.2, -0.5); elbL = V3(-0.8, -0.6, -0.4);
    hatY = fly * 0.13 * sin(a * Math.PI) - dn * 0.02; hatX = -fly * 0.12; ant = -cr * 0.4 + fly * 0.5 + ld * 0.6; antZ = fly * -0.25; antB = fly * 0.6 + ld * 0.7; sw = fly * 1.1 + ld * 0.5; lid = -0.24 - fly * 0.7 - dn * 0.2; petY = fly * 0.07; face = u < 0.1 ? 'base' : u < 0.8 ? 'wide' : u < 2.3 ? (u > 1.7 && u < 1.8 ? 'blink' : 'shout') : 'base'; browY = (u > 0.1 && u < 0.8 ? 0.025 : 0); brow = u > 0.1 && u < 0.8 ? -0.1 : 0.16 + P * 0.12; mark = clamp((u - 0.16) / 0.12, 0, 1) * (1 - sstep(1.5, 1.65, u)) * (1 + (u > 0.28 ? jelly(u - 0.28, 4, 6) * 0.4 : 0.35));
  } else if (anim === 'challenge') { // full wind-up, overarm throw; the charm bounces, springs open, then hops home to the glove
    const T = 3.4, u = t % T, [hz, hy, hr, sr, sx] = key(u, [[0, 0.02, -0.05, 0.1, -0.08, 0.15], [0.42, -0.07, -0.05, -0.42, -0.3, -0.16], [0.55, -0.02, -0.06, -0.3, -0.28, -0.12], [0.74, 0.15, -0.11, 0.42, 0.42, 0.42], [0.95, 0.16, -0.12, 0.5, 0.45, 0.5], [1.5, 0.13, -0.08, 0.35, 0.2, 0.25], [2.5, 0.1, -0.07, 0.25, 0.05, 0.16], [3.1, 0.02, -0.05, 0.1, -0.08, 0.15]]);
    hips(0, hy, hz, 0, hr, 0); S('spine', sx, sr, 0); S('head', -sx * 0.9 - 0.04, -(hr + sr) * 0.85, 0);
    const st = key(u, [[0, 0.1, 0], [0.12, 0.1, 0], [0.4, 0.12, 0.24], [0.52, 0.22, 0.2], [0.68, 0.34, 0], [2.6, 0.34, 0], [2.8, 0.2, 0.07], [3.0, 0.1, 0]]); foot(M, 'L', -0.13, st[0], { y: st[1], yaw: 0.1, heel: st[1] * -1.2 }); const rt = key(u, [[0, 0.12], [0.5, 0.0], [0.72, 0.75], [1.2, 0.7], [2.0, 0.45], [2.9, 0.12]])[0]; foot(M, 'R', 0.16, -0.12, { yaw: 0.5, heel: rt });
    RH.set(...key(u, [[0, 0.36, 0.62, 0.26], [0.2, 0.36, 0.6, 0.0], [0.42, 0.54, 0.86, -0.2], [0.56, 0.56, 0.96, -0.12], [0.66, 0.48, 1.02, 0.2], [0.76, 0.2, 0.76, 0.56], [0.95, -0.16, 0.52, 0.42], [1.4, 0.05, 0.56, 0.4], [1.9, 0.3, 0.64, 0.34], [2.5, 0.3, 0.72, 0.4], [2.86, 0.3, 0.72, 0.38], [2.98, 0.31, 0.6, 0.3], [3.2, 0.36, 0.62, 0.26]])); LH.set(...key(u, [[0, -0.29, 0.65, 0.22], [0.42, -0.28, 0.98, 0.4], [0.55, -0.3, 0.96, 0.42], [0.76, -0.4, 0.66, 0.02], [1.0, -0.4, 0.6, -0.05], [1.5, -0.36, 0.72, 0.2], [2.4, -0.3, 0.66, 0.24], [3.2, -0.29, 0.65, 0.22]]));
    const cock = on(0.2, 0.42, 0.58, 0.68, u), fol = on(0.66, 0.76, 1.1, 1.6, u); palmR = [[-0.15 + cock * 0.8 - fol * 0.3, 0.1 + cock * 0.5 - fol * 1.2, 1 - cock * 0.9], [-0.1, 1 - fol * 1.6, cock * 0.3 - fol * 0.4]]; elbR = V3(1, -0.1 + cock * 0.2, -0.5); elbL = V3(-1, -0.4, -0.3);
    const rel0 = 0.67, A = V3(0.47, 1.12, 0.34), B = V3(0.05, 0.12, 1.12), back = clamp((u - 2.3) / 0.56, 0, 1), H = V3(0.3, 0.9, 0.42);
    if (u > rel0 && u < 2.86) { free.on = 2; if (u < 1.06) { const x = (u - rel0) / 0.39; cp.copy(A).lerp(B, x); cp.y += arc(x) * 0.12; spin = 0; free.rx = x * TAU; } else if (u < 1.32) { const x = (u - 1.06) / 0.26; cp.copy(B); cp.z += K.ease(x) * 0.08; cp.y += arc(x) * 0.13; free.rx = 0; } else { cp.copy(B); cp.z += 0.08; free.rx = 0; const q = jelly(u - 1.32, 3, 6); cs = 1 + (u < 1.5 ? q * 0.12 : 0); if (back > 0) { cp.lerp(H, back); cp.y += arc(back) * 0.42; free.rx = -back * TAU; } } }
    cap = on(1.36, 1.46, 2.0, 2.15, u) * (1.9 + (u > 1.46 ? jelly(u - 1.46, 3, 5) * 0.4 : 0)); bu = clamp((u - 1.38) / 0.75, 0, 1); M.J.burst.position.set(0.05, 0.24, 1.2);
    ant = key(u, [[0, 0], [0.45, 0.35], [0.76, -0.75], [0.95, 0.35], [1.15, -0.15], [1.4, 0]])[0]; antB = ant * 0.9; sw = -ant * 0.5; hatX = fol * 0.06; lid -= Math.max(0, fol) * 0.4; petY = fol * 0.05 + on(1.4, 1.6, 2.2, 2.5, u) * 0.05; face = u < 0.6 ? 'base' : u < 1.36 ? 'shout' : u < 2.3 ? (u < 1.9 ? 'happy' : 'base') : u < 2.86 ? 'look' : face; brow = 0.16 + cock * 0.14 - on(1.36, 1.5, 2.2, 2.6, u) * 0.15;
  } else if (anim === 'talk') {
    const b = sin(t * 7.2) * (0.6 + 0.4 * sin(t * 1.9)), g = sin(t * 2.4), pump = Math.max(0, sin(t * 3.6)); hips(g * 0.02, -0.045 + Math.abs(b) * 0.008, 0.02, 0.02, 0.1, g * 0.02); S('spine', 0.14 + pump * 0.05, -0.06 + g * 0.1, 0); S('head', -0.14 + Math.abs(b) * 0.08, sin(t * 1.3) * 0.14, b * 0.05); stance(0); LH.set(-0.33 - g * 0.03, 0.72 + pump * 0.12, 0.26 + pump * 0.05); palmL = [[-0.35, 0.75, 0.5], [0.5, 0.5, 0.5]]; RH.y += b * 0.02; ant = b * 0.12; antB = sin(t * 7.2 - 0.9) * 0.22; sw = g * 0.08; face = blink(t) ? 'blink' : (t * 6.3 % 1 < 0.55) !== (t * 2.1 % 1 < 0.2) ? 'talkA' : 'talkB'; brow = 0.02; browY = 0.01 + pump * 0.012; petY = 0.02 * g;
  } else if (anim === 'win') { // two-footed jumps, charm held high, then a proud little beat
    const T = 0.8, u = (t % T) / T, n = Math.floor(t / T) % 4, cr = u < 0.28 ? sin(u / 0.28 * Math.PI) : 0, x = clamp((u - 0.26) / 0.74, 0, 1), h = arc(x) * (n === 3 ? 0.4 : 0.26), air = on(0.2, 0.46, 0.7, 1, u), tw = n === 3 ? K.ease(x) * TAU : 0;
    hips(0, -0.03 - cr * 0.1 + h, 0.0, 0, tw, 0); S('spine', 0.06 + cr * 0.22 - air * 0.14, 0, sin(t * TAU / T / 2) * 0.05); S('head', -0.12 - air * 0.14 + cr * 0.12, 0, sin(t * TAU / T / 2) * 0.1);
    const ca = Math.cos(tw), sa = Math.sin(tw), W = (px, py, pz) => V3(px * ca + pz * sa, py, -px * sa + pz * ca); // everything turns with the spin
    if (tw > 0.001 && tw < TAU - 0.001) for (const k of ['L', 'R']) { const q = k === 'L' ? -1 : 1; S('leg' + k, 0.1 - air * 0.7 * (k === 'L' ? 1 : 0), 0, q * 0.12); S('shin' + k, 0.25 + air * 0.9); S('foot' + k, 0.3); } else { foot(M, 'L', -0.14, 0.03 - air * 0.1, { y: h * 1.05, yaw: 0.2, heel: air * 0.7 }); foot(M, 'R', 0.14, 0.0 - air * 0.04, { y: h * 1.05, yaw: 0.2, heel: air * 0.7 }); }
    RH.copy(W(mix(0.42, 0.5, air), 0.62 + h + air * 0.42, mix(0.1, -0.02, air))); LH.copy(W(mix(-0.42, -0.5, air), 0.6 + h + air * 0.36, mix(0.1, -0.02, air))); elbR = W(1, -0.2, -0.2); elbL = W(-1, -0.2, -0.2); palmR = [W(0.5, 1, 0.1).toArray(), W(-0.7, 0.6, 0.5).toArray()]; palmL = [W(-0.5, 1, 0.1).toArray(), W(0.8, 0, 0.6).toArray()];
    hatY = Math.max(0, h - 0.12) * 0.3; ant = cr * 0.4 - air * 0.3; antB = sin(u * TAU - 1.2) * 0.6; antZ = air * 0.2; sw = air * 0.9 - cr * 0.2; lid = -0.24 - air * 0.6; petY = air * 0.07; face = 'happy'; brow = -0.12; browY = 0.02;
  } else if (anim === 'lose') { // everything wilts: shoulders, feelers, hat. A toe scuffs the ground, then one hopeful peek
    const T = 5.2, u = t % T, dn = on(0.0, 0.6, 4.6, 5.1, u), sg = sin(u * 2.6) * 0.5 + 0.5, pk = on(3.5, 3.8, 4.3, 4.6, u), sc = on(1.5, 1.7, 2.9, 3.1, u), kx = sin((u - 1.6) * TAU / 0.65) * sc;
    hips(-0.035 * sc, -0.045 - dn * 0.045 - sg * 0.008 * dn, -0.01, 0.0, 0.05, 0); S('spine', 0.15 + dn * 0.12 - sg * 0.04 * dn - pk * 0.1, 0, 0); S('head', -0.15 + dn * 0.36 - pk * 0.36 - sg * 0.04, sc * 0.2, dn * 0.07 - pk * 0.12); foot(M, 'L', -0.12, 0.02, { yaw: -0.05 * dn }); foot(M, 'R', 0.12, -0.02 + sc * 0.1 + kx * 0.07, { yaw: 0.1 - 0.2 * dn, heel: sc * 0.55 });
    RH.set(0.27, mix(0.66, 0.5, dn), mix(0.27, 0.14, dn)); LH.set(-0.25, mix(0.64, 0.49, dn), mix(0.2, 0.12, dn)); palmL = [[0, -1, 0.2], [1, 0, 0]]; palmR = [mix(0, 0, 0), 1, 1] && [[-0.1, 0.1 - dn * 0.35, 1], [-0.3, 1, 0]]; hatX = dn * 0.13 - pk * 0.1; hatY = -dn * 0.03 + pk * 0.02; ant = dn * 0.85 - pk * 0.6 + sg * 0.05 * dn; antB = dn * 1.0 - pk * 0.7; antZ = -dn * 0.15; sw = kx * 0.12; lid = mix(-0.24, -0.1, dn) - pk * 0.3; petY = -0.03 * dn + pk * 0.06; face = pk > 0.5 ? 'talkB' : dn > 0.3 ? (u > 1.4 && u < 3.3 ? 'sadShut' : 'sad') : 'base'; brow = mix(0.16, -0.38, dn) + pk * 0.2; browY = pk * 0.01;
  } else if (anim === 'walk') { // straight at you: brisk, chest first, basket bobbing
    const w = t * 8 * 1.12, a = sin(w), c = Math.cos(w); J.spine.rotation.x += 0.1; J.head.rotation.x -= 0.1; for (const [k, q] of [['L', a], ['R', -a]]) { S('arm' + k, q * 0.7, 0, (k === 'L' ? -1 : 1) * 0.4); S('fore' + k, -1.0 + q * 0.3); } const y = soles(M); J.hips.position.y -= Math.min(y, 0.012); held = 2; ant = sin(w * 2 - 0.6) * 0.16 + 0.1; antB = sin(w * 2 - 1.5) * 0.3; sw = sin(w * 2 - 0.5) * 0.25; lid -= Math.abs(sin(w - 0.5)) * 0.14; petY = Math.abs(sin(w - 0.4)) * 0.025; hatY = Math.abs(sin(w - 0.4)) * 0.008; hatZ = -c * 0.02;
  } else if (anim === 'bounced') { // hat crushed like a spring, feelers thrown flat, charms and lodger popping up
    const u = t % 1.6; let q = jelly(u, 2.1, 3.2) * sstep(0, 0.05, u); const dn = Math.max(0, q), z = on(0, 0.05, 0.75, 1.15, u), wob = sin(u * 13) * z * Math.min(1, u * 5);
    q = Math.max(-0.3, q); hips(wob * 0.02, -0.045 - q * 0.15, 0, 0, 0.1 * (1 - z), wob * 0.04); S('spine', 0.13 + dn * 0.1, 0, wob * 0.06); S('head', -0.12 + dn * 0.12, wob * 0.12, -wob * 0.12); J.spine.scale.set(1 + q * 0.09, 1 - q * 0.15, 1 + q * 0.09); J.head.scale.set(1 + q * 0.13, 1 - q * 0.17, 1 + q * 0.13); foot(M, 'L', -0.15, mix(0.1, 0.03, z), { yaw: 0.15 + dn * 0.5 }); foot(M, 'R', 0.16, mix(-0.12, 0, z), { yaw: 0.5, heel: 0.12 * (1 - z) });
    RH.set(mix(0.36, 0.46, z), 0.66 - dn * 0.1 + Math.max(0, -q) * 0.35, mix(0.27, 0.16, z)); LH.set(mix(-0.27, -0.45, z), 0.64 + dn * 0.05 + Math.max(0, -q) * 0.3 + wob * 0.04, mix(0.2, 0.1, z)); palmL = [[-1, 0.1, 0.4], [0, -1, 0.2]]; elbL = V3(-0.3, -1, -0.4);
    J.hat.scale.set(1 + q * 0.13, Math.max(0.35, 1 - q * 0.55), 1 + q * 0.13); hatY = -dn * 0.03 + Math.max(0, -q) * 0.1; hatZ = wob * 0.07; ant = q * 0.8; antZ = q * 0.9; antB = hit(u - 0.03, 2.4, 2.6, 0.12); sw = jelly(u, 3, 3) * 1.2; lid = -0.24 - Math.max(0, jelly(u - 0.08, 2, 2.6)) * 1.1; petY = on(0.08, 0.2, 0.6, 1.1, u) * 0.09; face = u < 0.12 ? 'wide' : u < 1.0 ? 'ouch' : u < 1.15 ? 'blink' : 'base'; brow = mix(0.16, -0.25, z); browY = dn * 0.01; free.on = 0; cs = 1; up = V3(0, 1, 0); const hop1 = arc(clamp(u / 0.55, 0, 1)); free.on = hop1 > 0 ? 1 : 0; free.y = hop1 * 0.3; spin = hop1 > 0 ? u / 0.55 * TAU : 0;
  }
  // hands go where they were sent
  if (anim !== 'walk') { reach(M, 'arm', 'R', RH, elbR); reach(M, 'arm', 'L', LH, elbL); palm(M, 'R', ...palmR); palm(M, 'L', ...palmL); } else { S('handR', 0, -0.5, 0); S('handL', 0, 0.3, 0); }
  // charm: in the glove, or in the air above it, or out on its own
  const ch = J.charm; if (free.on === 2) { ch.position.copy(cp); ch.rotation.set(free.rx || 0, 0, 0); } else { rel(J.handR, M.root, mA); ch.position.set(-0.135, -0.115, 0.01).applyMatrix4(mA); if (free.on) { ch.position.y += free.y; ch.rotation.set(spin, 0.3, 0); } else { relQ(J.handR, M.root, qA); const n = V3(-1, 0, 0).applyQuaternion(qA); qB.setFromUnitVectors(V3(0, 1, 0), n); ch.quaternion.copy(anim === 'idle' || anim === 'talk' || anim === 'lose' || anim === 'bounced' || anim === 'spot' || anim === 'challenge' ? qC.identity() : qB); } }
  ch.scale.setScalar(cs * (held ? 1 : 0.001)); J.charmCap.rotation.x = -cap;
  J.hat.position.y += hatY; J.hat.rotation.x += hatX; J.hat.rotation.z += hatZ; for (const [k, s] of [['L', -1], ['R', 1]]) { J['ant' + k].rotation.set(ant + 0.1, 0, -s * antZ - s * 0.1); J['tip' + k].rotation.set(antB * 0.8, 0, -s * antB * 0.35); J['brow' + k].rotation.z = s * brow; J['brow' + k].position.y += browY - Math.max(0, brow - 0.16) * 0.03; }
  for (let i = 0; i < 3; i++) { J['ch' + i].rotation.set(-0.12 - Math.abs(sw) * (0.9 + i * 0.12) - sw * 0.2, J['ch' + i].userData.rest.r.y, sw * 0.4 * (i % 2 ? 1 : -1), 'YXZ'); } J.lid.rotation.x = -lid * -1; J.lid.rotation.x = Math.abs(lid); J.pet.position.y += petY; J.pet.rotation.z = sin(t * 1.3) * 0.08;
  setFace(M, face); finishFx(M, bu, mark, t); return J;
}
function finishFx(M, bu, mark, t) {
  M.burst.visible = bu > 0 && bu < 1; if (M.burst.visible) { const s = sstep(0, 0.25, bu) * (1 - sstep(0.55, 1, bu)) * 1.05; M.J.burst.scale.setScalar(Math.max(0.01, s)); M.J.burst.position.y += bu * 0.22; M.J.burst.rotation.y = bu * 2.2; }
  M.bang.visible = mark > 0.01; if (mark > 0.01) M.J.mark.scale.setScalar(mark);
}
const pose = (group, t, { anim = 'idle' } = {}) => { const M = group.userData.model; return M.kind === 'kid' ? poseKid(M, t, anim) : poseLeader(M, t, anim); };

// ---------- the Leader's movements: slow, sure, everything follows a beat late
function poseLeader(M, t, anim) {
  const J = folkPose(M, t, anim === 'walk' ? 'walk' : 'idle', { speed: 0.72 }), sin = Math.sin, S = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z), br = sin(t * 1.9);
  let face = blink(t, 1) ? 'proud' : 'base', brow = 0.04, browR = 0.016, cx = 0, cz = 0, flare = 0, bell = sin(t * 1.9 - 0.8) * 0.05, crX = 0, crZ = 0, crY = 0, bu = -1, mark = 0, cap = 0, showC = 0, sw = br * 0.02, braid = br * 0.02, skX = 0, skZ = 0;
  const st = { p: V3(0.49, 0, 0.17), x: 0, z: -0.03, g: 1.0 }, LH = V3(-0.235, 0.775, 0.05), cp = V3(0, 0, 0); let palmL = [[0.55, -0.55, 0.45], [1, 0.2, 0]], elbL = V3(-1, 0.1, -0.35), elbR = V3(0.7, -0.6, -0.5), chR = [0, 0, 0];
  const hips = (x, y, z, rx = 0, ry = 0, rz = 0) => { J.hips.position.set(x, M.D.hip + y, z); S('hips', rx, ry, rz); }, stance = () => { foot(M, 'L', -0.13, 0.07, { yaw: 0.3 }); foot(M, 'R', 0.1, -0.02, { yaw: 0.25 }); };
  const belt = V3(-0.17, 0.78, 0.22);
  if (anim === 'idle') {
    const T = 6.6, u = t % T, sh = sin(t * TAU / T), lk = on(0.5, 1.2, 2.2, 2.8, u) - on(2.8, 3.4, 4.2, 4.8, u), tap = u > 5.2 ? arc((u - 5.2) / 0.5) * 0.07 : 0, rg = hit(u - 5.7, 2.2, 3.5) * (1 - sstep(6.3, 6.6, u));
    hips(0.018 + sh * 0.014, -0.022 + br * 0.004, 0, 0, -0.08, 0.03 + sh * 0.02); S('spine', -0.05 + br * 0.012, 0.05 + lk * 0.06, -0.04 - sh * 0.025); S('head', -0.04 + br * 0.012 + rg * 0.03, 0.02 + lk * 0.38, 0.05 + lk * 0.03); stance(); LH.x += br * 0.004;
    st.p.y = tap; bell += rg * 0.45; cx = br * 0.03 + rg * 0.04; cz = -sh * 0.05; flare = br * 0.008 + rg * 0.02; crZ = -lk * 0.01; skZ = sh * 0.02;
  } else if (anim === 'spot') { // eyes closed, knew you were there. Opens them, thumps the staff, levels it at Pip
    const T = 3.6, u = t % T, up = on(0.55, 0.85, 0.9, 1.0, u), th = hit(u - 1.0, 2.2, 4), pt = on(1.35, 1.75, 2.9, 3.4, u), ov = u > 1.75 ? jelly(u - 1.75, 2.2, 4) * pt : 0, open = on(0.45, 0.55, 3.45, 3.55, u);
    hips(0.02, -0.022 - Math.max(0, th) * 0.02 + up * 0.012, pt * 0.05, 0, mix(-0.08, 0.3, pt), 0); S('spine', -0.05 - up * 0.08 + th * 0.05 + pt * 0.05, mix(0.05, 0.12, pt), 0); S('head', mix(0.16, -0.08, open) - up * 0.06 + th * 0.04, -pt * 0.4, 0.04); foot(M, 'L', -0.13, 0.07, { yaw: 0.3 }); foot(M, 'R', 0.1, -0.02 + pt * 0.13, { yaw: 0.25, y: arc(clamp((u - 1.35) / 0.35, 0, 1)) * 0.05 });
    st.p.set(mix(0.49, 0.34, pt), up * 0.16 + pt * 0.42, mix(0.17, -0.02, pt)); st.x = pt * (0.95 + ov * 0.08); st.g = mix(1.0, 0.62, pt); bell += th * 0.7 + ov * 0.8; flare = up * 0.02 + th * 0.07; cx = th * 0.25 + up * 0.1 + pt * 0.12; cz = pt * 0.06; crY = -th * 0.005; face = u < 0.45 ? 'proud' : u < 0.6 ? 'blink' : u < 1.3 ? 'talkB' : face; browR = 0.016 + on(0.6, 0.8, 3, 3.3, u) * 0.022; brow = 0.04 + pt * 0.08; skX = th * 0.04 - pt * 0.04; sw = th * 0.4; braid = th * 0.12;
    mark = clamp((u - 1.0) / 0.12, 0, 1) * (1 - sstep(2.0, 2.15, u)) * (1 + (u > 1.12 ? jelly(u - 1.12, 4, 6) * 0.35 : 0.3));
  } else if (anim === 'challenge') { // no throw at all: the charm rises off an open palm, hangs in the air and blooms
    const T = 4.2, u = t % T, tk = on(0.1, 0.45, 0.55, 0.9, u), lift = on(0.55, 1.05, 3.4, 3.95, u), fl = on(1.0, 1.55, 2.95, 3.45, u), sn = sstep(1.55, 1.68, u) * (1 - sstep(2.8, 3.1, u)), th = hit(u - 1.66, 2.1, 3.5, 0.12);
    hips(0.015, -0.022 - tk * 0.01, sn * 0.03, 0, mix(-0.08, 0.18, tk) - lift * 0.16, 0.02); S('spine', -0.05 + tk * 0.1 - sn * 0.05 + th * 0.02, tk * 0.12 - lift * 0.1, 0); S('head', -0.05 + tk * 0.18 - fl * 0.12, -tk * 0.2 - lift * 0.08, 0.04); stance();
    LH.copy(V3(-0.235, 0.775, 0.05)).lerp(belt, tk).lerp(V3(-0.33, 1.06, 0.33), lift); LH.y += sn * 0.07 - th * 0.02; const o = Math.max(lift, tk * 0.4); palmL = [[mix(0.55, -0.35, o), mix(-0.55, 0.15 + sn * 0.5, o), mix(0.45, 1, o)], [mix(1, 0.15, o), mix(0.2, 1, o), 0]]; elbL = V3(-0.8, -0.5 * o, -0.4);
    showC = sstep(0.35, 0.5, u) * (1 - sstep(3.75, 3.95, u)); cp.set(0, fl * 0.24 + sin(u * 4) * 0.012 * fl, fl * 0.12); chR = [0, K.ease(clamp((u - 0.9) / 2.3, 0, 1)) * TAU * 2, 0]; cap = on(1.6, 1.7, 2.6, 2.8, u) * (1.8 + th * 0.4); bu = clamp((u - 1.62) / 0.95, 0, 1);
    bell += sin(u * 5) * 0.04 + th * 0.5; flare = th * 0.05 + sn * 0.02; cx = 0.05 * lift + th * 0.3 + sn * 0.12; braid = th * 0.1; sw = th * 0.3; st.p.y = arc(clamp((u - 1.4) / 0.26, 0, 1)) * 0.08; face = fl > 0.2 && u < 1.6 ? 'look' : u > 1.62 && u < 2.8 ? 'talkA' : u < 0.7 && u > 0.15 ? 'proud' : face; browR = 0.016 + sn * 0.02;
  } else if (anim === 'talk') {
    const b = sin(t * 5.4) * (0.6 + 0.4 * sin(t * 1.7)), g = sin(t * 1.5); hips(0.018 + g * 0.01, -0.022, 0, 0, -0.08, 0.03); S('spine', -0.04 + br * 0.01, 0.05 - g * 0.08, -0.04); S('head', -0.05 + Math.abs(b) * 0.05, 0.02 - g * 0.15, 0.05 + b * 0.025); stance(); LH.set(-0.36 - g * 0.05, 0.98 + b * 0.02 + Math.max(0, g) * 0.06, 0.27); palmL = [[-0.5, 0.35 + b * 0.15, 0.8], [0.2, 1, 0.2]]; elbL = V3(-0.7, -0.7, -0.3); face = blink(t, 1) ? 'proud' : (t * 5.2 % 1) < 0.5 ? 'talkA' : 'talkB'; bell += b * 0.06; cx = br * 0.03; browR = 0.016 + Math.max(0, g) * 0.015; braid = b * 0.02;
  } else if (anim === 'win') { // a warm laugh, staff raised, cape flung out
    const T = 3, u = t % T, up = on(0.1, 0.55, 2.3, 2.8, u), la = sin(t * 15) * 0.5 + 0.5, L = on(0.5, 0.7, 2.1, 2.4, u), ov = hit(u - 0.5, 1.7, 3, 0.14); hips(0.01, -0.022 + la * 0.008 * L, 0, 0, 0.05, 0); S('spine', -0.05 - up * 0.1 + la * 0.03 * L, 0, -up * 0.03); S('head', -0.05 - up * 0.13 + la * 0.045 * L, -0.05, 0.05 + up * 0.05); stance(); st.p.set(mix(0.49, 0.54, up), up * 0.4, 0.12); st.z = -0.03 - up * 0.16 - ov * 0.04; st.g = mix(1, 0.86, up); LH.lerp(V3(-0.42, 1.0, 0.12), up); palmL = [[mix(0.55, -0.9, up), mix(-0.55, 0.5, up), 0.45], [mix(1, 0.3, up), mix(0.2, 0.6, up), up * 0.7]]; elbL = V3(-0.6, -0.8 * up, -0.4);
    bell += ov * 0.6 + sin(t * 7) * 0.12 * L; flare = up * 0.03 + ov * 0.04; cx = up * 0.15 - ov * 0.2 + sin(t * 4) * 0.05 * L; crY = la * 0.004 * L; face = L > 0.4 ? 'happy' : face; brow = -0.08 * up; browR = 0.02 * up; sw = la * 0.12 * L; braid = ov * 0.08;
  } else if (anim === 'lose') { // a real bow, hand on heart; the crown slips and is set straight with a smile
    const T = 5, u = t % T, bow = on(0.3, 1.1, 2.1, 2.8, u), fix = on(2.7, 3.1, 3.5, 3.9, u), slip = sstep(1.0, 1.5, u) * (1 - sstep(3.15, 3.5, u)), hh = on(0.1, 0.6, 2.4, 2.8, u); hips(0.0, -0.022 - bow * 0.03, -bow * 0.07, bow * 0.16, 0, 0); S('spine', -0.05 + bow * 0.36, 0, 0); S('head', -0.04 + bow * 0.12 - fix * 0.02, -fix * 0.05, 0.05 - fix * 0.1); stance(); LH.lerp(V3(-0.02, 0.97 - bow * 0.07, 0.24 + bow * 0.24), hh).lerp(V3(-0.36, 1.45, 0.14), fix); const o = Math.max(hh, fix); palmL = fix > 0.02 ? [[mix(0.55, 0.35, fix), mix(-0.5, 1, fix), 0.2], [1, 0, 0.1]] : [[mix(0.55, 1, hh), mix(-0.55, 0.25, hh), mix(0.45, 0.1, hh)], [mix(1, 0.1, hh), 0, -hh]]; elbL = V3(-1, -0.4 * o, 0.1); crZ = slip * 0.2; crX = slip * 0.1; crY = -slip * 0.012;
    st.p.z = 0.17 + bow * 0.08; bell += bow * 0.05 + sin(u * 4) * 0.1 * bow; cx = -bow * 0.28; braid = -bow * 0.4; sw = -bow * 0.3; skX = -bow * 0.14; face = bow > 0.3 ? 'proud' : u > 2.6 && u < 4.4 ? 'talkB' : face; brow = -0.12 * on(0.3, 0.8, 3.5, 4.2, u);
  } else if (anim === 'walk') {
    const w = t * 8 * 0.72, a = sin(w), c = Math.cos(w); hips(c * 0.012, -0.03 + Math.abs(c) * 0.018, 0, 0.02, -a * 0.1, c * 0.025); S('spine', -0.03, a * 0.12, 0); foot(M, 'L', -0.095, -a * 0.13, { y: Math.max(0, c) * 0.055, yaw: 0.12, heel: Math.max(0, a) * 0.4 }); foot(M, 'R', 0.095, a * 0.13, { y: Math.max(0, -c) * 0.055, yaw: 0.12, heel: Math.max(0, -a) * 0.4 }); S('armL', a * 0.45, 0, -0.28); S('foreL', -0.35); S('handL', 0, 0, 0); st.p.set(0.49, Math.max(0, sin(w + 0.4)) * 0.09, 0.2 - Math.cos(w + 0.4) * 0.1); st.x = -Math.cos(w + 0.4) * -0.1; bell += sin(w - 0.6) * 0.25; cx = 0.24 + sin(w * 2 - 1) * 0.07; cz = -c * 0.08; skX = 0.05 + sin(w * 2) * 0.03; skZ = -c * 0.04; flare = Math.abs(sin(w)) * 0.015; braid = sin(w * 2 - 0.8) * 0.06; sw = sin(w * 2 - 0.5) * 0.2; crY = 0;
  } else if (anim === 'bounced') { // crown folds flat like a fan, mantle leaves fly up, then every leaf settles
    const u = t % 1.6, q = Math.max(-0.3, jelly(u, 2, 3.2) * sstep(0, 0.05, u)), dn = Math.max(0, q), z = on(0, 0.05, 0.7, 1.15, u), wob = sin(u * 12) * z * Math.min(1, u * 5); hips(wob * 0.015, -0.022 - q * 0.13, 0, 0, -0.08 * (1 - z), wob * 0.03); S('spine', dn * 0.08, 0, wob * 0.05); S('head', dn * 0.12, wob * 0.08, -wob * 0.09); J.spine.scale.set(1 + q * 0.07, 1 - q * 0.12, 1 + q * 0.07); J.head.scale.set(1 + q * 0.1, 1 - q * 0.14, 1 + q * 0.1); foot(M, 'L', -0.13, 0.07, { yaw: 0.3 + dn * 0.4 }); foot(M, 'R', 0.1, -0.02, { yaw: 0.25 + dn * 0.4 });
    J.crown.scale.set(1 + q * 0.12, Math.max(0.3, 1 - q * 0.6), 1 + q * 0.1); crX = -dn * 0.25; crZ = wob * 0.06; flare = q * 0.24; LH.lerp(V3(-0.45, 0.95, 0.1), z); LH.y += Math.max(0, -q) * 0.25 + wob * 0.03; palmL = [[-1, 0.2, 0.3], [0, -1, 0.2]]; elbL = V3(-0.4, -1, -0.3); st.z = -0.03 + wob * 0.05; bell += jelly(u, 2.2, 2) * 1.0; cx = dn * 0.5 + hit(u - 0.1, 2, 3) * 0.2; sw = jelly(u, 3, 3) * 1.0; braid = jelly(u, 2.4, 3) * 0.4; skX = 0; J.skirt.scale.set(1 + q * 0.12, 1 - q * 0.14, 1 + q * 0.12); face = u < 0.12 ? 'wide' : u < 0.95 ? 'ouch' : u < 1.1 ? 'proud' : 'base'; brow = -0.2 * z; browR = 0.016 * (1 - z);
  }
  J.staff.position.copy(st.p); J.staff.rotation.set(st.x, 0, st.z);
  const grip = V3(0, st.g, 0).applyEuler(J.staff.rotation).add(st.p), dir = V3(0, 0, 1).applyEuler(J.staff.rotation); reach(M, 'arm', 'R', grip.clone().add(V3(0.05, 0, 0)).addScaledVector(dir, -0.085), elbR); palm(M, 'R', dir.toArray(), [-1, 0, 0]);
  if (anim !== 'walk') { reach(M, 'arm', 'L', LH, elbL); palm(M, 'L', ...palmL); }
  J.bell.rotation.set(-st.x + bell * 0.35, 0, -st.z + clamp(bell, -0.42, 0.42)); // the acorn hangs straight whatever the staff does
  rel(J.handL, M.root, mA); J.charm.position.set(0.05, -0.1, 0.01).applyMatrix4(mA).add(cp); J.charm.position.y += 0.11 * (anim === 'challenge' ? 1 : 0); J.charm.rotation.set(...chR); J.charm.scale.setScalar(Math.max(0.001, showC)); J.charmCap.rotation.x = -cap; J.burst.position.copy(J.charm.position).add(V3(0, 0.1, 0));
  J.crown.position.y += crY; J.crown.rotation.x += crX; J.crown.rotation.z += crZ; J.mantle.scale.set(1 + flare, 1 - flare * 1.6, 1 + flare); J.cape1.rotation.set(cx * 0.4, 0, cz * 0.3); J.cape2.rotation.set(cx * 0.8, 0, cz * 0.6); J.cape3.rotation.set(cx * 0.9 + sin(t * 1.9 - 1.4) * 0.03, 0, cz); J.braid.rotation.set(-Math.abs(braid) * 0.6 + braid * 0.4, 0, braid * 0.4); J.skirt.rotation.set(skX, 0, skZ);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J['brow' + k].rotation.z = s * brow; J['brow' + k].position.y += s > 0 ? browR : 0; } for (let i = 0; i < 6; i++) J['ch' + i].rotation.set(-0.16 - Math.abs(sw) * (0.8 + (i % 3) * 0.1), J['ch' + i].userData.rest.r.y, sw * 0.3 * (i % 2 ? 1 : -1), 'YXZ');
  setFace(M, face); finishFx(M, bu, mark, t); return J;
}

export default {
  id: 'bt_trainer', label: 'Trainer', family: 'Townsfolk', blurb: 'The trainer is now a keen young rival, up on their toes with a grin and a big orange glove, ready to throw. The straw hat, green clothes and basket stay, but the hat is snapped up at the front with two springy wheat stalks. The red and white balls are gone: pets now travel in acorn charms with a lid and a little round window. The Leader is a separate, taller character with a rising-sun straw crown, a mantle of leaves and a staff with an acorn hanging in its hoop.',
  build, animate: pose, anims: ['idle', 'spot', 'challenge', 'talk', 'win', 'lose', 'walk', 'bounced'], hitbox: (o) => (o?.leader ? [
    ...(o.podium ? [{ type: 'cylinder', size: [1.0, 0.24], note: 'podium: you can stand on it' }] : []),
    ...[{ type: 'cylinder', size: [0.36, 0.95], pos: [0, 0, 0], note: 'boots and coat' }, { type: 'cylinder', size: [0.31, 0.42], pos: [0, 0.95, 0], note: 'shoulders and leaf mantle' }, { type: 'sphere', size: [0.35], pos: [0, 1.66, 0.0], note: 'face and hair' }, { type: 'cylinder', size: [0.38, 0.26], pos: [0, 1.82, 0], bouncy: true, note: 'crown and top of the head: landing here bounces Pip' }].map((h) => ({ ...h, pos: [h.pos[0], h.pos[1] + (o.podium ? 0.24 : 0), h.pos[2]] })),
  ] : [
    { type: 'cylinder', size: [0.3, 0.92], note: 'legs and jacket' },
    { type: 'box', size: [0.42, 0.42, 0.3], pos: [0, 0.6, -0.32], note: 'basket on the back' },
    { type: 'sphere', size: [0.38], pos: [0, 1.25, 0.08], note: 'face and hair' },
    { type: 'cylinder', size: [0.47, 0.24], pos: [0, 1.4, 0.03], bouncy: true, note: 'straw hat: landing here bounces Pip' },
  ]),
  variants: [{ label: 'Trainer', opts: {} }, { label: 'Leader', opts: { leader: true } }, { label: 'Leader on the podium, Gloam type', opts: { leader: true, podium: true, type: 'gloam' } }, { label: 'Leader, Ember type', opts: { leader: true, type: 'ember' } }],
  bounce: 'The hat is squashed flat and springs back, the wheat stalks whip about, the held charm jumps out of the glove and is caught again, the belt charms swing up, and the basket lid pops so the pet inside peeks out. The Leader\'s crown folds down, every leaf of the mantle flies up and the acorn in the staff swings.', notes: 'build({ leader: true, type, podium: true }) makes the Leader: type is any of the 16 pet types and colours the mantle, cape and charms. The podium is also exported alone as podium(type), 0.24 m high; the old one was sunk into the ground, this one stands on it. For the Trainer, pets: [three colours] sets the belt charms and held: colour the one in the glove. Loops: idle 3.6 s (Leader 6.6), spot 2.6 (3.6), challenge 3.4 (4.2), win 3.2 (3), lose 5.2 (5), bounced 1.6; start each from t = 0. In challenge the Trainer lets go at 0.67 s and the charm opens at 1.38 s, about 1.35 m in front: put the pet there, and stop before 2.3 s, when the charm hops home, if the battle takes over. The Leader\'s opens at 1.62 s above the left hand. Joints: charm and charmCap (the held acorn and its lid), burst (the light), mark (the "!", hide it if the game draws its own), hat, antL, antR, basket, lid, pet; Leader: crown, mantle, cape1 to cape3, staff, bell. Only the meadow outfit is modelled; the other 15 trainer classes of the old piece still need their own hats.',
};
