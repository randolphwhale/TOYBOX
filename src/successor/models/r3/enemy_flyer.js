// Flit: a plump fledgling carried by a leaf propeller. Round ball of down with a pale bib and a dark stripe through the eyes (as on a
// blue tit), small feathered wings that steer, long legs that dangle, and three pitched leaf blades on a yellow hub that hold it up.
import * as K from '../kit.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;
const TEAL = '#27c4b6', MINT = '#dcfff0', PINK = '#ff7ab8', ORANGE = '#ff9a2e', LEAF = '#63cc3c', YELLOW = '#ffd23f';
// close shades follow the main colours: h turns the hue, l lightens or darkens, s changes the strength
const shade = (c, h, l, s = 0) => '#' + new THREE.Color(c).offsetHSL(h, s, l).getHexString();
// brighter than the paint, for parts that hang in the bird's own shadow
const lift = (c, k) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
const TEAL_LIT = shade(TEAL, -0.012, 0.09), TEAL_LOW = shade(TEAL, 0.035, -0.12), MINT_LOW = shade(MINT, 0.05, -0.17, -0.3), MINT_TICK = shade(MINT, 0.05, -0.26, -0.5), STRIPE = shade(TEAL, 0.03, -0.13), CHEEK = shade(PINK, 0.01, 0.06);
const PINK_LIT = shade(PINK, -0.005, 0.11), PINK_LOW = shade(PINK, -0.015, -0.1, -0.25), ORANGE_LOW = shade(ORANGE, -0.03, -0.1), ORANGE_FOOT = lift(ORANGE, 1.3), LEAF_LIT = shade(LEAF, -0.05, 0.2), LEAF_LOW = shade(LEAF, 0.06, -0.12);
const INK = '#17222e', MOUTH = '#8f2440';
const MID = 0.43, FLY = 0.3; // middle of the body; how high the feet hang above the origin while it flies

// what each size changes: number of blades, blade length, tail length, eye size, crest length
const LOOK = { s: { blades: 2, blade: 0.4, tail: 0.13, eye: 1.3, crest: 0.8 }, m: { blades: 3, blade: 0.5, tail: 0.27, eye: 1.15, crest: 1 }, l: { blades: 3, blade: 0.54, tail: 0.38, eye: 1.1, crest: 1.3 }, xl: { blades: 4, blade: 0.56, tail: 0.46, eye: 1.04, crest: 1.6 } };

// ---------- painting. One 256 px sheet: the body wrapped round on top; a blade, a wing and a plain white corner below
const BODY = [[0.13, 0.02, 0.02], [0.137, 0.11, 0.105], [0.165, 0.22, 0.21], [0.24, 0.325, 0.31, 0.01], [0.37, 0.378, 0.36, 0.015], [0.5, 0.358, 0.34, 0.01], [0.62, 0.283, 0.268], [0.7, 0.185, 0.175], [0.745, 0.09, 0.085], [0.757, 0.02, 0.02]];
const Y0 = BODY[0][0], Y1 = BODY.at(-1)[0], CUT = 0.4, PLAIN = [0.985, 0.02];
let sheetTex;
const sheet = () => sheetTex ||= K.paint(256, 256, (g, W, H) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
  // body, in radians round from the front (x) and metres up (y)
  g.save(); g.beginPath(); g.rect(0, 0, W, H * (1 - CUT)); g.clip(); g.translate(W / 2, H * (1 - CUT)); g.scale(W / TAU, -H * (1 - CUT) / (Y1 - Y0)); g.translate(0, -Y0);
  const q = g.createLinearGradient(0, Y0, 0, Y1); for (const [y, c] of [[0.1, TEAL_LOW], [0.55, TEAL], [1, TEAL_LIT]]) q.addColorStop(y, c); g.fillStyle = q; g.fillRect(-4, 0, 8, 1);
  for (const s of [-1, 1]) {
    // bib and cheeks: up behind the eyes, down the side in feather tips, then right round under the belly and behind the legs
    const m = g.createLinearGradient(0, 0.14, 0, 0.36); m.addColorStop(0, MINT_LOW); m.addColorStop(1, MINT);
    K.poly(g, [[-s * 0.02, 0.48], [s * 0.7, 0.46], [s * 1.2, 0.44, s * 1.45, 0.52], [s * 1.5, 0.4, s * 1.22, 0.345], [s * 1.34, 0.31, s * 1.36, 0.275], [s * 1.18, 0.285, s * 1.06, 0.262], [s * 1.12, 0.225, s * 1.08, 0.195], [s * 0.97, 0.198, s * 0.9, 0.183], [s * 1.1, 0.176, s * 1.5, 0.163], [s * 3.3, 0.163], [s * 3.3, 0.1], [-s * 0.02, 0.1]], m);
    // stripe through the eye, tapering back to a point
    K.poly(g, [[-s * 0.02, 0.45], [-s * 0.02, 0.5], [s * 0.1, 0.62, s * 0.48, 0.625], [s * 0.95, 0.615, s * 1.5, 0.53], [s * 1.0, 0.5, s * 0.8, 0.435], [s * 0.6, 0.385, s * 0.3, 0.4], [s * 0.1, 0.41, -s * 0.02, 0.45]], STRIPE);
  }
  // a few feather ticks, on the breast and down the back
  const tick = (x, y, c) => K.poly(g, [[x - 0.12, y + 0.022], [x, y - 0.05, x + 0.12, y + 0.022], [x, y - 0.018, x - 0.12, y + 0.022]], c);
  for (const [x, y] of [[-0.21, 0.3], [0.21, 0.3], [0, 0.245]]) tick(x, y, MINT_TICK);
  for (const o of [-Math.PI, Math.PI]) for (const [x, y] of [[0, 0.58], [-0.22, 0.52], [0.22, 0.52], [0, 0.46], [-0.44, 0.46], [0.44, 0.46]]) tick(o + x, y, STRIPE);
  for (const s of [-1, 1]) K.oval(g, s * 0.88, 0.385, 0.135, 0.03, CHEEK);
  K.oval(g, 0, 0.42, 0.17, 0.04, MOUTH); // seen only when the beak opens
  g.restore();
  // blade: x across (0 = leading edge), y from hub (bottom) to tip
  g.save(); g.translate(4, H - 4); g.scale(88, -(H * CUT - 10)); g.beginPath(); g.rect(-0.04, -0.03, 1.08, 1.06); g.clip();
  g.fillStyle = LEAF; g.fillRect(-1, -1, 3, 3); g.fillStyle = LEAF_LOW; g.fillRect(0.5, -1, 2, 3); K.poly(g, [[-0.1, 0.1], [0.1, 0.1], [0.2, 0.6, 0.1, 1.1], [-0.1, 1.1]], shade(LEAF, -0.03, 0.09));
  for (const y of [0.3, 0.48, 0.66]) for (const s of [-1, 1]) K.line(g, [[0.5, y], [0.5 + s * 0.2, y + 0.05, 0.5 + s * 0.36, y + 0.16]], s < 0 ? shade(LEAF, -0.04, 0.15) : LEAF, 0.022);
  K.poly(g, [[0.43, -0.1], [0.57, -0.1], [0.512, 0.95], [0.488, 0.95]], LEAF_LIT); g.restore();
  // wing: metres, shoulder at the left
  g.save(); g.beginPath(); g.rect(100, H * (1 - CUT) + 3, 140, H); g.clip(); g.translate(WING.u, WING.v); g.scale(WING.k, -WING.k);
  g.fillStyle = PINK; g.fillRect(-1, -1, 2, 2);
  K.line(g, [[0.17, 0.035], [0.23, 0.015, 0.28, -0.012]], PINK_LOW, 0.01); K.line(g, [[0.13, -0.025], [0.165, -0.045, 0.192, -0.07]], PINK_LOW, 0.01);
  K.poly(g, [[-0.1, 0.2], [0.26, 0.2], [0.25, 0.115], [0.245, 0.05, 0.19, 0.058], [0.19, 0.0, 0.135, 0.008], [0.13, -0.05, 0.075, -0.042], [0.05, -0.085, 0, -0.075], [-0.1, -0.08]], PINK_LIT); g.restore();
});
const WING = { u: 114, v: 206, k: 296 };

// the eyes are a picture that changes, like the Wobbler's
const clampEdge = (tex) => { tex.wrapS = THREE.ClampToEdgeWrapping; return tex; };
const faces = {};
const face = (mode) => faces[mode] ||= clampEdge(K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    const x = s * 0.78;
    if (mode === 'shut') K.line(g, [[x - 0.34, 0.05], [x, -0.24, x + 0.34, 0.05]], '#ffffff', 0.14);
    else if (mode === 'dizzy') { K.oval(g, x, 0, 0.52, 0.68, '#ffffff'); K.line(g, [[x - 0.2, 0.24], [x + 0.2, -0.24]], INK, 0.14); K.line(g, [[x - 0.2, -0.24], [x + 0.2, 0.24]], INK, 0.14); }
    else {
      const w = mode === 'wide' ? 1.1 : 1, p = mode === 'wide' ? 0.86 : 1; K.oval(g, x, 0, 0.53 * w, 0.72 * w, '#ffffff'); K.oval(g, x - s * 0.08, -0.04, 0.32 * p, 0.48 * p, INK); K.oval(g, x - s * 0.08 + 0.1, 0.16, 0.1, 0.135, '#ffffff');
      // lids: cut to the round of the eye, and sloping outward, so it strains and never looks cross
      if (mode === 'aim') { g.save(); g.beginPath(); g.ellipse(x, 0, 0.555, 0.745, 0, 0, TAU); g.clip(); K.poly(g, [[x - s * 0.62, 0.62], [x + s * 0.62, 0.26], [x + s * 0.62, 0.9], [x - s * 0.62, 0.9]], STRIPE); g.restore(); }
    }
  }
}, 1.6));

// ---------- shapes
const paintAll = (geo, c) => K.tint(geo, typeof c === 'function' ? c : () => c);
const plain = (geo, c) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ...PLAIN); return paintAll(geo, c); };
// rings of a loft spaced by how much the outline turns, so a round body stays round with few of them
function evenRings(S, n) {
  const at = (x) => { const i = Math.min(S.length - 2, Math.floor(x)), k = [Math.max(0, i - 1), i, i + 1, Math.min(S.length - 1, i + 2)]; return [0, 1, 2, 3].map((c) => K.cr(...k.map((q) => S[q][c] ?? 0), x - i)); };
  const N = 400, P = Array.from({ length: N + 1 }, (_, i) => at(i / N * (S.length - 1))), run = [0]; let old = 0;
  for (let i = 1; i <= N; i++) { const dy = P[i][0] - P[i - 1][0], dr = P[i][1] - P[i - 1][1], a = Math.atan2(dy, dr); run.push(run[i - 1] + (i > 1 ? Math.abs(a - old) : 0) + 1.2 * Math.hypot(dy, dr)); old = a; }
  return Array.from({ length: n + 1 }, (_, j) => P[j === n ? N : run.findIndex((q) => q >= j / n * run[N])]);
}
// a flat blade along +X (leaf or feather): half width w(v), folded along its rib, twisted by `twist` at the root (less toward the tip), tip
// raised by `lift`. `at` = where the cross sections sit; they close in a point at the end. The root is open, because it is always buried
function vane({ L, w, t, fold = 0, twist = 0, lift = 0, at = [0, 0.1, 0.25, 0.42, 0.6, 0.77, 0.9, 0.97] }) {
  const cut = [[-1, 0], [0, 1], [1, 0], [0, -1]], S = cut.length, n = at.length - 1, pos = [], uv = [], idx = [];
  for (const v of at) for (const [c, s] of cut) {
    const z = c * w(v), y = Math.abs(z) * fold + s * t * (1 - 0.6 * v ** 4), a = twist * (1 - 0.55 * v);
    pos.push(v * L, lift * v * v + y * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + y * Math.sin(a)); uv.push((4 + 88 * (c * 0.5 + 0.5)) / 256, (4 + 92 * v) / 256);
  }
  pos.push(L, lift, 0); uv.push(48 / 256, 96 / 256);
  for (let j = 0; j <= n; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; if (j < n) idx.push(a, b, b + S, a, b + S, a + S); else idx.push(a, b, pos.length / 3 - 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return K.crease(g, 50);
}
const leafWidth = (m, p = 1.25) => (v) => 0.014 * (1 - v) + m * Math.pow(Math.sin(Math.PI * Math.pow(0.03 + v * 0.97, p)), 0.75);
function wingGeo() {
  const tip = (x, y, r, deg) => [82, 28, -28, -82].map((q) => { const a = (deg + q) * Math.PI / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; }); // the round end of one feather
  const g = K.extrude([[-0.05, 0.035], [0.02, 0.08], [0.12, 0.108], [0.23, 0.108], ...tip(0.335, 0.045, 0.05, -5), [0.275, -0.008], ...tip(0.275, -0.052, 0.047, -32), [0.19, -0.065], ...tip(0.165, -0.105, 0.044, -60), [0.09, -0.09], [0.03, -0.095], [-0.04, -0.06]], 0.034, { bevel: 0.011, bevelSeg: 1 });
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (WING.u + p.getX(i) * WING.k) / 256, 1 - (WING.v - p.getY(i) * WING.k) / 256);
  // curve it backward, and turn the shading with it so the broad faces stay smooth
  const n = g.attributes.normal, v = V3(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), nz = n.getZ(i); p.setZ(i, p.getZ(i) - 0.75 * x * x); v.set(n.getX(i) + 1.5 * x * nz, n.getY(i), nz).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return K.place(paintAll(g, (x, y, z, nx, ny, nz) => (nz < -0.6 ? 0.82 : 1)), { r: [0.6, 0, 0], s: 1.18 });
}
// a toe of length l, forward from the ankle, with a round pad at the end
const toeGeo = (l) => K.place(K.loft([[-0.012, 0.029, 0.023, -0.004], [l * 0.45, 0.03, 0.024, -0.002], [l * 0.8, 0.037, 0.03, 0], [l * 1.05, 0.012, 0.01, 0.004]], { seg: 6, capA: false }), { r: [Math.PI / 2, 0, 0] });
// the smear each blade leaves behind it: a flat ring under the rotor that shows while it spins fast
const smears = {};
const smear = (n) => smears[n] ||= K.paint(128, 128, (g) => {
  g.translate(64, 64); for (let b = 0; b < n; b++) for (let i = 0; i < 20; i++) { g.beginPath(); const a = b / n * TAU, q = 0.9 / 20; g.moveTo(0, 0); g.arc(0, 0, 62, -a + 0.1 + i * q, -a + 0.1 + (i + 1.15) * q); g.closePath(); g.fillStyle = K.hex(LEAF_LIT, 0.55 * (1 - i / 20)); g.fill(); }
  const q = g.createRadialGradient(0, 0, 14, 0, 0, 40); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = q; g.fillRect(-64, -64, 128, 128);
});
const sweepMat = (n) => K.glow('#ffffff', { map: smear(n), transparent: true, depthWrite: false, side: THREE.DoubleSide }).clone();

// every part follows one joint. The parts are merged into four skinned meshes: down and feet, horn and hub, flight feathers, blades
const papers = {}, paper = (finish) => papers[finish] ||= K.mat('#ffffff', { map: sheet(), finish });
// the ball throws a slightly smaller shadow than itself, so it never scratches its own round side with the edge of that shadow
let thin; const thinShadow = (puff) => { if (thin) return thin; thin = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); thin.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n if (abs(skinIndex.x - ${puff}.0) < 0.5) transformed -= normal * 0.045;`); }; return thin; };
const cache = {};
function shapes(M, L) {
  M.root.updateMatrixWorld(true); const joints = Object.keys(M.J);
  const soft = [], hard = [], leaves = [], plumes = [], on = (list, joint, geo, at, bend) => { if (at) K.place(geo, at); const w = bend && Array.from({ length: geo.attributes.position.count }, (_, i) => bend.k(geo.attributes.position.getY(i))); geo.applyMatrix4(M.J[joint].matrixWorld); list.push({ geo, joint, to: bend?.to, w }); };
  const body = K.lumpy(K.loft(evenRings(BODY, 15).map(([y, ...r]) => [y - MID, ...r]), { seg: 36, capB: false }), (v) => { if (v.z < 0) v.z -= 0.11 * Math.exp(-(((v.y + 0.13) / 0.1) ** 2)) * (v.z / 0.35) ** 2 * Math.exp(-((v.x / 0.17) ** 2)); });
  { const uv = body.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, CUT + (1 - CUT) * clamp(uv.getY(i), 0.04, 0.99)); }
  const eyes = K.patch(body, { cy: 0.53 - MID, w: 0.46 * L.eye, h: 0.29 * L.eye });
  on(soft, 'puff', paintAll(body, 1));
  // three tail feathers, fanned out, the middle one on top and darker
  for (const a of [0.6, -0.6, 0]) on(plumes, 'tail', plain(vane({ L: L.tail * (a ? 0.9 : 1), w: leafWidth(0.055, 1.5), t: 0.014, lift: 0.05, at: [0, 0.35, 0.7, 0.92] }), (x, y, z, nx, ny) => (ny < -0.3 ? lift(TEAL_LOW, a ? 1.7 : 1.25) : a ? shade(TEAL, 0.02, -0.05) : TEAL_LOW)), { r: [0, Math.PI / 2 + a, 0], p: [0, a ? 0 : 0.014, 0] });
  // the crest grows from the ball, so it stays put when the stalk leans
  for (const [a, k] of [[Math.PI, 1], [Math.PI - 1.1, 0.8], [Math.PI + 1.1, 0.8]]) on(soft, 'puff', plain(K.tube([V3(0, -0.05, 0.02), V3(0, 0.03, 0.055), V3(0, 0.07, 0.12 * L.crest)], (v) => 0.045 * (1 - v * v) + 0.004, (v) => 0.03 * (1 - v * v) + 0.004, { seg: 4, rings: 2 }), TEAL_LIT), { r: [0, a, 0], s: k, p: [0, 0.735 - MID, 0] });
  M.each((s, k) => {
    on(plumes, 'wing' + k, s < 0 ? K.mirrorX(wingGeo()) : wingGeo());
    // a ball of down round the hip: however the leg swings it stays sunk in the belly, and it takes its colour from the belly's paint
    const hip = K.loft([[-0.094, 0.025, 0.025], [-0.08, 0.052, 0.052], [-0.045, 0.082, 0.082], [0.005, 0.093, 0.093], [0.06, 0.066, 0.066]], { seg: 12, capA: false }), hp = hip.attributes.position, hn = hip.attributes.normal, n = V3();
    // its shading leans toward straight down, as the belly's does there, so the two run together
    for (let i = 0; i < hp.count; i++) { n.fromBufferAttribute(hn, i).multiplyScalar(0.45); n.y -= 0.7; n.normalize(); hn.setXYZ(i, n.x, n.y, n.z); }
    for (let i = 0; i < hp.count; i++) hip.attributes.uv.setXY(i, 0.58, CUT + (1 - CUT) * clamp((0.175 + hp.getY(i) - Y0) / (Y1 - Y0), 0.02, 0.98));
    on(soft, 'leg' + k, paintAll(hip, 1));
    on(soft, 'leg' + k, plain(K.loft([[-0.15, 0.03, 0.03], [-0.06, 0.024, 0.024]], { seg: 6, capA: false, capB: false }), ORANGE_LOW));
    for (const a of [-0.75, 0, 0.75, Math.PI]) { const back = a > 3, l = back ? 0.075 : 0.14; on(soft, 'foot' + k, plain(toeGeo(l), ORANGE_FOOT), { r: [0, a, 0], s: 1.12 }); }
  });
  // beak: a ridged upper half with a small hook and a hinged lower half, dark red inside
  const horn = (S, rings) => K.place(K.loft(S, { seg: 8, rings, capA: false }), { r: [Math.PI / 2, 0, 0] });
  on(hard, 'beak', plain(horn([[-0.03, 0.1, 0.06, -0.02, 1.7], [0.04, 0.086, 0.056, -0.022, 1.6], [0.1, 0.05, 0.04, -0.012, 1.6], [0.14, 0.014, 0.018, 0.012, 2]], 3), (x, y, z, nx, ny) => (ny < -0.75 ? MOUTH : y > 0.045 ? shade(ORANGE, 0.02, 0.08) : ORANGE)));
  on(hard, 'jaw', plain(horn([[-0.03, 0.074, 0.03, 0.016], [0.04, 0.062, 0.028, 0.016], [0.085, 0.034, 0.02, 0.012], [0.105, 0.01, 0.01, 0.008]], 2), (x, y, z, nx, ny) => (ny > 0.75 ? MOUTH : ORANGE_LOW)));
  // rotor: green stalk, a collar, the yellow hub, and leaf blades set at an angle like a real propeller's
  on(hard, 'stem', plain(K.lathe([[0.042, -0.08], [0.036, 0], [0.031, 0.03], [0.028, 0.065], [0.03, 0.135]], { seg: 8, smoothing: 1 }), LEAF_LOW), null, { to: 'stalk', k: (y) => sstep(-0.01, 0.09, y) }); // bends in the middle; its foot stays in the head
  on(hard, 'rotor', plain(K.lathe([[0.03, -0.035], [0.08, -0.014, 1], [0.084, 0.012, 1], [0.07, 0.054], [0.036, 0.084], [0, 0.092]], { seg: 12, smoothing: 1 }), (x, y) => (y < 0 ? shade(YELLOW, -0.03, -0.14) : YELLOW)));
  for (let i = 0; i < L.blades; i++) on(leaves, 'blade' + i, paintAll(vane({ L: L.blade, w: leafWidth(0.13), t: 0.009, fold: 0.16, twist: 0.5, lift: 0.045 }), (x, y, z, nx, ny) => (ny < -0.2 ? [2, 1.75, 1.3] : 1))); // light comes through a leaf
  const join = (list) => K.merge(list.map(({ geo, joint, to, w }) => {
    const n = geo.attributes.position.count, j = joints.indexOf(joint), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const k = w ? w[i] : 0; si[i * 4] = j; sw[i * 4] = 1 - k; if (k) { si[i * 4 + 1] = joints.indexOf(to); sw[i * 4 + 1] = k; } }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo;
  }));
  return { soft: join(soft), hard: join(hard), plumes: join(plumes), leaves: join(leaves), eyes, disc: K.lumpy(new THREE.CircleGeometry(L.blade, 16).rotateX(-Math.PI / 2), (v) => { v.y = Math.hypot(v.x, v.z); }) };
}
function build({ size = 'm' } = {}) {
  const L = LOOK[size] || LOOK.m, M = new K.Model('flit');
  M.joint('fly'); M.joint('body', 'fly', [0, MID, 0]); M.joint('puff', 'body'); M.joint('tail', 'body', [0, 0.3 - MID, -0.36], [0.12, 0, 0]);
  M.joint('beak', 'body', [0, 0.425 - MID, 0.325]); M.joint('jaw', 'beak', [0, -0.012, 0]);
  M.joint('stem', 'body', [0, 0.735 - MID, 0]); M.joint('stalk', 'stem', [0, 0.045, 0]); M.joint('rotor', 'stalk', [0, 0.105, 0]);
  M.each((s, k) => { M.joint('wing' + k, 'body', [s * 0.335, 0.42 - MID, -0.06]); M.joint('leg' + k, 'body', [s * 0.14, 0.175 - MID, 0.01], [0, s * 0.18, 0]); M.joint('foot' + k, 'leg' + k, [0, -0.15, 0]); });
  for (let i = 0; i < L.blades; i++) M.joint('blade' + i, 'rotor', [0, 0, 0], [0, i / L.blades * TAU, 0]);
  const G = cache[size] ||= shapes(M, L), joints = Object.keys(M.J);
  const down = M.skin(G.soft, paper('skin'), joints); down.customDepthMaterial = thinShadow(joints.indexOf('puff')); M.skin(G.hard, paper('satin'), joints);
  M.skin(G.plumes, paper('skin'), joints, { receive: false }); // thin feathers would speckle with their own shadow
  M.skin(G.leaves, paper('satin'), joints, { shadow: false }); // spinning blades would throw a flickering shadow on the face
  M.blur = M.add(G.disc, sweepMat(L.blades), 'rotor', { p: [0, 0.03, 0], name: 'sweep', shadow: false, receive: false });
  M.face = M.add(G.eyes, K.stickerMat(face('open')).clone(), 'puff', { name: 'face' });
  M.blades = L.blades; M.socket('hatTop', 'puff', [0, 0.74 - MID, 0]); return M.bake();
}

// ---------- movement. A pose is a list of numbers; each movement blends between a few and adds its own flutter
//   y height, pitch (+ = nose down), roll, yaw, sq squash; mast = stalk leaning back, fold = blades closed up along the stalk (- = drooping)
//   wing = raised, sweep = swept back, leg = legs forward (-) or trailing (+), toes = drooping, tail = lifted, jaw = beak open, out = legs slid forward from under the body
const HOVER = { y: 0, pitch: 0.04, roll: 0, yaw: 0, sq: 0, mast: 0, fold: 0, wing: 0.12, sweep: 0.12, leg: 0.12, toes: 0.75, tail: 0, jaw: 0, out: 0, blur: 1 };
const COIL = { ...HOVER, y: 0.2, pitch: -0.5, sq: 0.12, fold: 0.22, wing: 0.85, sweep: -0.25, leg: -0.75, toes: 0.15, tail: -0.3, jaw: 0.1 }; // reared back, wings up, feet tucked
const DIVE = { ...HOVER, y: 0.02, pitch: 0.95, sq: 0.13, mast: 1.35, fold: 1.36, wing: -0.05, sweep: 1.05, leg: 1.15, toes: 1.25, tail: -0.25, blur: 0 }; // beak first, propeller shut and trailing
const FLARE = { ...HOVER, y: -0.04, pitch: -0.42, sq: 0.1, mast: -0.12, fold: 0.3, wing: 0.55, sweep: -0.2, leg: -0.6, toes: 0.2, tail: 0.5, jaw: 0.25 }; // pulls out, braking with everything
const FLOP = { ...HOVER, pitch: -0.1, sq: 0.1, mast: 0.1, fold: -0.55, wing: -0.75, sweep: 0.2, leg: -1.3, toes: -0.15, out: 0.16, tail: 0.35, jaw: 0.2, blur: 0 }; // sat down hard, leaves hanging over its head
const blend = (a, b, k) => { const o = {}; for (const q in a) o[q] = mix(a[q], b[q], k); return o; };
const over = (u) => (u <= 0 ? 0 : 1 - Math.exp(-u * 5.5) * Math.cos(u * 6.5)); // 0 to 1 with a little overshoot
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = (hz, ph) => K.wave(t, hz, ph), lift = group.userData.lift ?? FLY;
  let P, spin = t * 14 + 0.5, scull = 0.22 * Math.sin(t * 15), mode = t % 3.4 > 3.27 ? 'shut' : 'open', base = lift, swing = 0.12 * W(0.5, -0.22);
  if (anim === 'alert') { // sees Pip: a startled dip, then rears back and strains against its own propeller. The game dives 0.6 s in
    const u = t % 1.8, dip = Math.sin(clamp(u / 0.2, 0, 1) * Math.PI), up = over((u - 0.12) * 1.7) * (1 - sstep(1.3, 1.7, u)), hold = sstep(0.3, 0.6, u) * (1 - sstep(1.2, 1.4, u));
    P = blend(HOVER, COIL, up); P.y -= 0.08 * dip; P.sq += 0.14 * dip; P.jaw += 0.5 * sstep(0, 0.08, u) * (1 - sstep(0.28, 0.42, u)); P.pitch -= 0.08 * hold; P.roll = 0.05 * hold * Math.sin(t * 52);
    spin = t * 14 + 0.5 + 26 * Math.min(u, 1.3); scull *= 1 - 0.6 * up; mode = u < 1.45 ? (u < 0.36 ? 'wide' : 'aim') : 'open';
  } else if (anim === 'swoop') { // starts from the reared pose: the propeller snaps shut and it drops beak first; pulls out after 1 s
    const u = t % 2.4, go = over(u / 0.5), out = sstep(1.05, 1.3, u), home = sstep(1.35, 1.8, u), again = sstep(1.95, 2.3, u);
    P = u < 1.05 ? blend(COIL, DIVE, go) : blend(blend(blend(DIVE, FLARE, out), HOVER, home), COIL, again); const d = u < 1.05 ? clamp(go, 0, 1) : 1 - out;
    P.roll = 0.09 * W(1.3) * d; P.wing += 0.06 * d * Math.sin(t * 34); P.toes += 0.12 * d * Math.sin(t * 27); P.fold += 0.03 * d * Math.sin(t * 40); P.fold = Math.min(P.fold, 1.4);
    const open = u - 1.1; spin = 0.5 + (u < 0.18 ? 6 * u : 1.08) + (open > 0 ? 22 * open * open / (0.3 + open) : 0); scull *= 1 - d; swing *= 1 - d; mode = u < 1.2 || u > 2.1 ? 'aim' : 'open';
  } else if (anim === 'stomped') { // flattened, drops, bounces once and sits there dizzy with the leaves hanging down
    const u = t % 2.9, a = u - 0.25, back = sstep(2.4, 2.8, u), f = clamp((a - 0.06) / 0.22, 0, 1), land = a - 0.28, on = sstep(0, 0.1, a) * (1 - back), hop = land > 0 && land < 0.22 ? 0.3 * (land / 0.22) * (1 - land / 0.22) : 0;
    P = blend(HOVER, FLOP, on); P.sq += land > 0 ? 0.26 * K.jelly(land, 3, 5.5) * on : 0.5 * Math.exp(-Math.max(0, a) * 7) * sstep(0, 0.05, a); P.leg += hop * 3;
    const seat = 0.3 * (1 - P.sq) - MID - P.y - 0.012; base = mix(lift, seat, f * f * (1 - back)) + hop; // sits on the ground however flat it is
    P.roll = land > 0 ? 0.1 * W(0.8) * on : 0; P.yaw = land > 0 ? 0.12 * W(0.8, 0.25) * on : 0; P.fold += land > 0 ? 0.25 * K.jelly(land - 0.05, 2.6, 4) * on : 0; scull *= 1 - on; swing *= 1 - on;
    spin = 0.5 + 14 * Math.min(u, 0.25) + (a > 0 ? 5 * (1 - Math.exp(-a * 2.6)) : 0) + 14 * Math.max(0, u - 2.6); if (on > 0.4) mode = 'dizzy'; else if (u > 2.3) mode = 'open';
  } else if (anim === 'bounced') { // Pip lands on the hub: blades flex up round the feet, everything sinks, then springs back
    const u = t % 1.6, end = 1 - sstep(1.2, 1.6, u), k = (u < 0.09 ? Math.sin(u / 0.09 * Math.PI / 2) : K.jelly(u - 0.09, 2.5, 3.6)) * end, late = K.jelly(u - 0.17, 2.5, 3.6) * end;
    P = { ...HOVER, y: -0.17 * k, sq: 0.36 * k }; P.fold = 0.42 * k; P.wing += 0.85 * k; P.leg -= 0.5 * late; P.toes -= 0.4 * late; P.tail += 0.5 * late; P.jaw = 0.45 * Math.max(0, k); scull *= 0.4; mode = u < 0.4 ? 'shut' : 'open';
  } else { // hangs from the propeller: bobs, sways, feet swing a little late, looks about and chirps now and then
    const look = sstep(1.6, 1.9, t % 4) * (1 - sstep(2.9, 3.3, t % 4)), c = (t % 4 - 2) / 0.22, chirp = c > 0 && c < 3 ? Math.max(0, Math.sin(c * Math.PI)) : 0;
    P = { ...HOVER, y: 0.045 * W(0.5), pitch: 0.04 + 0.05 * W(0.5, -0.2), roll: 0.07 * W(0.25), yaw: 0.28 * look, sq: 0.02 * W(0.5, 0.3), jaw: 0.42 * chirp, tail: 0.12 * W(0.5, -0.3) + 0.25 * chirp, mast: 0.05 * W(0.5, 0.1) };
  }
  const { sq } = P, flat = 1 + sq * 0.45, tall = 1 - sq;
  J.fly.position.y = base + P.y; J.body.rotation.set(P.pitch, P.yaw, P.roll); J.puff.scale.set(flat, tall, flat);
  // squash moves only the ball itself; what sits on it rides along on its surface, unsquashed
  for (const n of ['stem', 'beak', 'tail', 'wingL', 'wingR', 'legL', 'legR']) { const q = J[n].position; q.x *= flat; q.z *= flat; q.y *= tall; }
  J.stem.rotation.x = -0.45 * P.mast; J.stalk.rotation.x = -0.55 * P.mast; J.rotor.rotation.y = spin; for (let i = 0; i < M.blades; i++) J['blade' + i].rotation.z = P.fold;
  J.wingL.rotation.set(0, -P.sweep, -(P.wing + scull)); J.wingR.rotation.set(0, P.sweep, P.wing + scull);
  J.legL.position.z += P.out; J.legR.position.z += P.out; J.legL.rotation.x = P.leg + swing + 0.06 * W(0.8); J.legR.rotation.x = P.leg + swing - 0.06 * W(0.8); J.footL.rotation.x = P.toes - swing; J.footR.rotation.x = P.toes - swing;
  J.tail.rotation.x += P.tail; J.jaw.rotation.x = P.jaw; J.beak.rotation.x = -0.25 * P.jaw;
  // the smear is a cone at the angle of the blades, and is gone by the time they shut
  const across = Math.cos(P.fold), rise = Math.sin(P.fold + 0.05); M.blur.scale.set(across, Math.abs(rise) < 0.001 ? 0.001 : rise, across);
  M.blur.visible = P.blur > 0.5 && P.fold < 1.1; M.blur.material.opacity = clamp(P.blur, 0, 1) * (1 - sstep(0.5, 1.1, P.fold));
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

export default {
  id: 'enemy_flyer', label: 'Flit', family: 'Enemies', old: 'enemy_flyer',
  blurb: 'A plump fledgling carried by a leaf propeller. The pale belly, yellow hub, thin legs and big round eyes of the original are back, now with real wings, a tail and a beak that opens.',
  build, animate, anims: ['idle', 'alert', 'swoop', 'stomped', 'bounced'],
  hitbox: [
    { type: 'cylinder', size: [0.37, 0.4], pos: [0, FLY + 0.14, 0], note: 'body: touching it hurts' },
    { type: 'cylinder', size: [0.27, 0.22], pos: [0, FLY + 0.54, 0], bouncy: true, note: 'top of the head: stomp here' },
    { type: 'cylinder', size: [0.48, 0.18], pos: [0, FLY + 0.82, 0], bouncy: true, note: 'propeller: also a stomp' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Flit', note: 'A hatchling: bigger eyes, a stub of a tail and only two short blades.' },
    l: { scale: 1.6, label: 'Big Flit', note: 'Longer tail, taller crest and longer blades.' },
    xl: { scale: 2.5, label: 'Huge Flit', note: 'Four blades, a long tail and a full crest.' },
  },
  bounce: 'The blades flex up, the whole bird sinks and flattens, then springs back with its wings, feet and tail following late.',
  notes: 'Main colours: teal (body), mint (bib), pink (wings), orange (beak and feet), leaf green (propeller), yellow (hub); close shades are worked out from them. '
    + 'Joints: fly (height), body (tilt), puff (squash of the ball only), stem and stalk (the leaning stalk bends between them), rotor (rotation.y is the spin), blade0 and up (rotation.z folds them), beak, jaw, wingL, wingR, legL, legR, footL, footR, tail. Socket hatTop. '
    + 'At rest the feet are at y = 0; the movements hold it 0.3 m up. If the game sets the height itself, set group.userData.lift = 0 and lower the hitbox by 0.3. '
    + 'Start alert, swoop and bounced at t = 0, stomped at t = 0.25 (the moment Pip lands). alert is ready to dive from 0.6 s; swoop starts from that pose, dives until 1.05 s, then pulls out. The return to the start in alert, swoop (1.95 s) and stomped (2.4 s) is only for the gallery loop. The warning glow is left to the game.',
};
