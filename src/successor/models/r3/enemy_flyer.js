// Flit: a round bird carried by a leaf propeller. One ball with a pale belly, one pair of pink wings, a plain tail, two legs that dangle,
// and three leaf blades on a yellow hub that hold it up. As plain as the Wobbler: one colour to each part.
import * as K from '../kit.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;
const TEAL = '#27c4b6', MINT = '#dcfff0', PINK = '#ff7ab8', ORANGE = '#ff9a2e', LEAF = '#63cc3c', YELLOW = '#ffd23f';
// close shades follow the main colours: h turns the hue, l lightens or darkens, s changes the strength
const shade = (c, h, l, s = 0) => '#' + new THREE.Color(c).offsetHSL(h, s, l).getHexString();
// brighter than the paint, for parts that hang in the bird's own shadow
const lift = (c, k) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
const TEAL_LIT = shade(TEAL, -0.012, 0.07), TEAL_LOW = shade(TEAL, 0.03, -0.09), CHEEK = shade(PINK, 0.01, 0.06), LEGS = lift(ORANGE, 1.25), LEAF_LIT = shade(LEAF, -0.03, 0.09), LEAF_LOW = shade(LEAF, 0.05, -0.1);
const INK = '#17222e', MOUTH = '#8f2440';
const MID = 0.43, FLY = 0.3; // middle of the body; how high the feet hang above the origin while it flies

// what each size changes: number of blades, blade length, tail length, eye size. shut = how far the blades can fold up before they would cut into each other
const LOOK = { s: { blades: 2, blade: 0.4, tail: 0.17, eye: 1.3, shut: 1.3 }, m: { blades: 3, blade: 0.5, tail: 0.26, eye: 1.15, shut: 1.02 }, l: { blades: 3, blade: 0.54, tail: 0.36, eye: 1.1, shut: 1.02 }, xl: { blades: 4, blade: 0.56, tail: 0.44, eye: 1.04, shut: 1.04 } };

// ---------- painting. One small sheet: the body wrapped round on top; a leaf and a plain white corner below
const BODY = [[0.13, 0.02, 0.02], [0.137, 0.11, 0.105], [0.165, 0.22, 0.21], [0.24, 0.325, 0.31, 0.01], [0.37, 0.378, 0.36, 0.015], [0.5, 0.358, 0.34, 0.01], [0.62, 0.283, 0.268], [0.7, 0.185, 0.175], [0.745, 0.09, 0.085], [0.757, 0.02, 0.02]];
const Y0 = BODY[0][0], Y1 = BODY.at(-1)[0], CUT = 0.25, PLAIN = [0.985, 0.02];
const high = (y) => Math.sqrt(clamp((y - Y0) / (Y1 - Y0), 0, 1)); // height on the body to height on the sheet: more room for the flat underside
let sheetTex;
const sheet = () => sheetTex ||= K.paint(512, 256, (g, W, H) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  // leaf: the half behind the crease is a shade darker
  g.fillStyle = LEAF_LIT; g.fillRect(0, H * (1 - CUT), W * 48 / 256, H); g.fillStyle = LEAF; g.fillRect(W * 48 / 256, H * (1 - CUT), W * 60 / 256, H);
  // body: x in radians round from the front, y from high() of the height
  g.beginPath(); g.rect(0, 0, W, H * (1 - CUT)); g.clip(); g.translate(W / 2, H * (1 - CUT)); g.scale(W / TAU, -H * (1 - CUT));
  const q = g.createLinearGradient(0, 0.18, 0, 0.97); q.addColorStop(0, TEAL_LOW); q.addColorStop(1, TEAL_LIT); g.fillStyle = q; g.fillRect(-4, 0, 8, 1);
  // the pale belly: up to the beak in front, away under the bird behind the legs
  const top = high(0.45), side = high(0.27), back = high(0.15), sweep = (s) => Array.from({ length: 15 }, (_, i) => { const k = i / 14; return [s * mix(2.75, 1.45, k), back + (side - back) * k * k * (1.6 - 0.6 * k)]; });
  K.poly(g, [[-3.3, 0], [-3.3, back], ...sweep(-1), [-1.0, top, 0, top], [1.0, top, 1.45, side], ...sweep(1).reverse(), [3.3, back], [3.3, 0]], MINT);
  for (const s of [-1, 1]) K.oval(g, s * 0.74, high(0.35), 0.15, 0.045, CHEEK);
  K.oval(g, 0, high(0.42), 0.17, 0.045, MOUTH); // seen only when the beak opens
});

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
      if (mode === 'aim') { g.save(); g.beginPath(); g.ellipse(x, 0, 0.555, 0.745, 0, 0, TAU); g.clip(); K.poly(g, [[x - s * 0.62, 0.62], [x + s * 0.62, 0.26], [x + s * 0.62, 0.9], [x - s * 0.62, 0.9]], TEAL_LOW); g.restore(); }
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
// a leaf along +X: half width w(v), folded along its rib, twisted by `twist` at the root (less toward the tip), tip
// raised by `lift`. `root` = where the narrow stalk ends and the leaf begins, `at` = where the cross sections sit from there on; they close in a point at the end. The root is open, because it is always buried
function vane({ L, w, t, root = 0, fold = 0, twist = 0, lift = 0, at = [0, 0.03, 0.09, 0.18, 0.3, 0.42, 0.55, 0.67, 0.78, 0.88, 0.95, 0.985] }) {
  at = [0, ...at.map((v) => mix(root, 1, v))]; const cut = [[-1, 0], [0, 1], [1, 0], [0, -1]], S = cut.length, n = at.length - 1, pos = [], uv = [], idx = [];
  for (const v of at) for (const [c, s] of cut) {
    const z = c * w(v), y = Math.abs(z) * fold + s * t * (1 - 0.6 * v ** 4), a = twist * (1 - 0.55 * v);
    pos.push(v * L, lift * v * v + y * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + y * Math.sin(a)); uv.push((48 + 40 * c) / 256, CUT / 2);
  }
  pos.push(L, lift, 0); uv.push(48 / 256, CUT / 2);
  for (let j = 0; j <= n; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; if (j < n) idx.push(a, b, b + S, a, b + S, a + S); else idx.push(a, b, pos.length / 3 - 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return K.crease(g, 50);
}
// a narrow stalk as far as the edge of the hub, then the leaf
const leafWidth = (root) => (v) => 0.018 * (1 - v) + 0.13 * Math.pow(Math.sin(Math.PI * clamp((v - root) / (1 - root), 0, 1)), 0.8);
// the round end of a feather or toe, for an outline that runs clockwise: centre, radius, the way it points in degrees
const lobe = (x, y, r, deg, n = 8) => Array.from({ length: n }, (_, i) => { const a = (deg + 85 - 170 * i / (n - 1)) * Math.PI / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
// a flat board. Its two broad faces are cut into long thin triangles; they all get the same straight normal, or the thinnest show as dark lines
function board(pts, depth, bevel) {
  const g = K.extrude(pts, depth, { bevel, bevelSeg: 1 }), p = g.attributes.position, n = g.attributes.normal, I = g.index.array;
  for (let i = 0; i < I.length; i += 3) { const k = [I[i], I[i + 1], I[i + 2]], z = p.getZ(k[0]); if (k.every((q) => Math.abs(p.getZ(q) - z) < 1e-5)) for (const q of k) n.setXYZ(q, 0, 0, Math.sign(z)); }
  return g;
}
// one board with three big feathers and a root that narrows into the body, curved backward; the shading turns with the curve so the broad faces stay smooth. The front looks
// down into its own shade, so it is painted a little brighter
function wingGeo() {
  const g = board([[-0.1, 0.02], [-0.02, 0.066], [0.07, 0.112], [0.17, 0.137], ...lobe(0.3, 0.07, 0.07, 8, 9), [0.232, -0.004], ...lobe(0.232, -0.066, 0.064, -34), [0.142, -0.072], ...lobe(0.108, -0.118, 0.058, -70), [-0.02, -0.085], [-0.1, -0.03]], 0.05, 0.013);
  const p = g.attributes.position, n = g.attributes.normal, v = V3(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), nz = n.getZ(i); p.setZ(i, p.getZ(i) - 0.75 * x * x); v.set(n.getX(i) + 1.5 * x * nz, n.getY(i), nz).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return K.place(plain(g, (x, y, z, nx, ny, nz) => (nz > 0.5 ? lift(PINK, 1.35) : PINK)), { r: [0.35, 0, 0], s: 1.12 });
}
// one flat foot with three toes, sole down, toes forward from the ankle
const footGeo = () => K.place(plain(board([...lobe(-0.102, 0.095, 0.045, 135, 7), [-0.047, 0.095], ...lobe(0, 0.14, 0.047, 90, 7), [0.047, 0.095], ...lobe(0.102, 0.095, 0.045, 45, 7), ...lobe(0, -0.012, 0.048, -90, 6)], 0.05, 0.014), LEGS), { r: [Math.PI / 2, 0, 0], s: [0.92, 1, 0.92] });
// a flat tail that widens to a round end and curves up a little
function tailGeo(L) {
  const R = 0.075, cut = [[-1, -0.4], [-1, 0.4], [-0.8, 1], [0.8, 1], [1, 0.4], [1, -0.4], [0.8, -1], [-0.8, -1]], S = cut.length, pos = [], idx = [], rows = [];
  for (const d of [-0.08, 0, 0.25, 0.5, 0.75, 1].map((k) => (k < 0 ? k : k * (L - R)))) rows.push([d, mix(0.036, R, sstep(-0.1, L - R, d)), 0.018]);
  for (const a of [0.35, 0.7, 1, 1.25, 1.42]) rows.push([L - R + R * Math.sin(a), R * Math.cos(a), a > 1.4 ? 0.01 : 0.018]);
  for (const [d, w, t] of rows) for (const [x, y] of cut) pos.push(x * w, y * t + 0.6 * Math.max(0, d) ** 2, -d);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; idx.push(a, b, b + S, a, b + S, a + S); }
  for (let i = 1, e = (rows.length - 1) * S; i < S - 1; i++) idx.push(e, e + i, e + i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return K.crease(g, 40);
}

// every part follows one joint. The parts are merged into four skinned meshes: body and legs, beak and hub, wings and tail, blades
const papers = {}, paper = (finish) => papers[finish] ||= K.mat('#ffffff', { map: sheet(), finish });
// the ball throws a slightly smaller shadow than itself, so it never scratches its own round side with the edge of that shadow
let thin; const thinShadow = (puff) => { if (thin) return thin; thin = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); thin.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n if (abs(skinIndex.x - ${puff}.0) < 0.5) transformed -= normal * 0.045;`); }; return thin; };
const cache = {};
function shapes(M, L) {
  M.root.updateMatrixWorld(true); const joints = Object.keys(M.J);
  const soft = [], hard = [], leaves = [], plumes = [], on = (list, joint, geo, at, bend) => { if (at) K.place(geo, at); const w = bend && Array.from({ length: geo.attributes.position.count }, (_, i) => bend.k(geo.attributes.position.getY(i))); geo.applyMatrix4(M.J[joint].matrixWorld); list.push({ geo, joint, to: bend?.to, w }); };
  const body = K.lumpy(K.loft(evenRings(BODY, 17).map(([y, ...r]) => [y - MID, ...r]), { seg: 36, capB: false }), (v) => { if (v.z < 0) v.z -= 0.11 * Math.exp(-(((v.y + 0.13) / 0.1) ** 2)) * (v.z / 0.35) ** 2 * Math.exp(-((v.x / 0.17) ** 2)); });
  { const uv = body.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, CUT + (1 - CUT) * clamp(Math.sqrt(uv.getY(i)), 0.05, 0.99)); }
  const eyes = K.patch(body, { cy: 0.53 - MID, w: 0.46 * L.eye, h: 0.29 * L.eye });
  on(soft, 'puff', paintAll(body, 1));
  on(plumes, 'tail', plain(tailGeo(L.tail), TEAL_LOW));
  M.each((s, k) => {
    on(plumes, 'wing' + k, s < 0 ? K.mirrorX(wingGeo()) : wingGeo());
    // the leg starts inside the belly, at the joint it swings from, so it leaves the body cleanly at every angle
    on(soft, 'leg' + k, plain(K.loft([[-0.15, 0.034, 0.034], [0.012, 0.034, 0.034]], { seg: 12, capA: false }), LEGS)); on(soft, 'foot' + k, footGeo());
  });
  // beak: a ridged upper half with a small hook and a hinged lower half, dark red inside
  const horn = (S, rings) => K.place(K.loft(S, { seg: 12, rings, capA: false }), { r: [Math.PI / 2, 0, 0] });
  on(hard, 'beak', plain(horn([[-0.03, 0.1, 0.06, -0.02, 1.7], [0.04, 0.086, 0.056, -0.022, 1.6], [0.1, 0.05, 0.04, -0.012, 1.6], [0.14, 0.014, 0.018, 0.012, 2]], 6), (x, y, z, nx, ny) => (ny < -0.75 ? MOUTH : ORANGE)));
  on(hard, 'jaw', plain(horn([[-0.03, 0.074, 0.03, 0.016], [0.04, 0.062, 0.028, 0.016], [0.085, 0.034, 0.02, 0.012], [0.105, 0.01, 0.01, 0.008]], 4), (x, y, z, nx, ny) => (ny > 0.75 ? MOUTH : ORANGE)));
  // rotor: green stalk, the yellow hub, and leaf blades set at an angle like a real propeller's
  on(hard, 'stem', plain(K.lathe([[0.038, -0.04], [0.036, 0], [0.031, 0.03], [0.028, 0.065], [0.03, 0.135]], { seg: 14, smoothing: 1 }), LEAF_LOW), null, { to: 'stalk', k: (y) => sstep(-0.01, 0.09, y) }); // bends in the middle; its foot stays in the head
  on(hard, 'rotor', plain(K.lathe([[0.03, -0.035], [0.085, -0.02, 1], [0.089, 0.004], [0.084, 0.031], [0.069, 0.057], [0.047, 0.077], [0.024, 0.088], [0, 0.092]], { seg: 24, smoothing: 1 }), YELLOW));
  for (let i = 0; i < L.blades; i++) on(leaves, 'blade' + i, paintAll(vane({ L: L.blade, root: 0.085 / L.blade, w: leafWidth(0.085 / L.blade), t: 0.009, fold: 0.16, twist: 0.5, lift: 0.045 }), (x, y, z, nx, ny) => (ny < -0.2 ? [1.15, 1.75, 1.15] : 1))); // light comes through a leaf
  const join = (list) => K.merge(list.map(({ geo, joint, to, w }) => {
    const n = geo.attributes.position.count, j = joints.indexOf(joint), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const k = w ? w[i] : 0; si[i * 4] = j; sw[i * 4] = 1 - k; if (k) { si[i * 4 + 1] = joints.indexOf(to); sw[i * 4 + 1] = k; } }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo;
  }));
  return { soft: join(soft), hard: join(hard), plumes: join(plumes), leaves: join(leaves), eyes };
}
function build({ size = 'm' } = {}) {
  const L = LOOK[size] || LOOK.m, M = new K.Model('flit');
  M.joint('fly'); M.joint('body', 'fly', [0, MID, 0]); M.joint('puff', 'body'); M.joint('tail', 'body', [0, 0.3 - MID, -0.36], [0.12, 0, 0]);
  M.joint('beak', 'body', [0, 0.425 - MID, 0.325]); M.joint('jaw', 'beak', [0, -0.012, 0]);
  M.joint('stem', 'body', [0, 0.735 - MID, 0]); M.joint('stalk', 'stem', [0, 0.045, 0]); M.joint('rotor', 'stalk', [0, 0.105, 0]);
  M.each((s, k) => { M.joint('wing' + k, 'body', [s * 0.335, 0.42 - MID, -0.06]); M.joint('leg' + k, 'body', [s * 0.14, 0.175 - MID, 0.01], [0, s * 0.18, 0]); M.joint('foot' + k, 'leg' + k, [0, -0.15, 0]); });
  for (let i = 0; i < L.blades; i++) M.joint('blade' + i, 'rotor', [0, 0, 0], [0, i / L.blades * TAU, 0]);
  const G = cache[size] ||= shapes(M, L), joints = Object.keys(M.J);
  const down = M.skin(G.soft, paper('skin'), joints); down.customDepthMaterial = thinShadow(joints.indexOf('puff')); M.skin(G.hard, paper('satin'), joints, { shadow: false }); // the beak's shadow would streak the belly
  M.skin(G.plumes, paper('skin'), joints, { receive: false }); // thin feathers would speckle with their own shadow
  M.skin(G.leaves, paper('satin'), joints, { shadow: false }); // spinning blades would throw a flickering shadow on the face
  M.face = M.add(G.eyes, K.stickerMat(face('open')).clone(), 'puff', { name: 'face' });
  M.blades = L.blades; M.shut = L.shut; M.socket('hatTop', 'puff', [0, 0.74 - MID, 0]); return M.bake();
}

// ---------- movement. A pose is a list of numbers; each movement blends between a few and adds its own flutter
//   y height, pitch (+ = nose down), roll, yaw, sq squash; mast = stalk leaning back, fold = blades closed up along the stalk (- = drooping)
//   wing = raised, sweep = swept back, leg = legs forward (-) or trailing (+), toes = drooping, tail = lifted, jaw = beak open, out = legs slid forward from under the body
const HOVER = { y: 0, pitch: 0.04, roll: 0, yaw: 0, sq: 0, mast: 0, fold: 0, wing: 0.12, sweep: 0.12, leg: 0.12, toes: 0.75, tail: 0, jaw: 0, out: 0 };
const COIL = { ...HOVER, y: 0.2, pitch: -0.5, sq: 0.12, fold: 0.22, wing: 0.85, sweep: -0.25, leg: -0.75, toes: 0.55, tail: -0.3, jaw: 0.1 }; // reared back, wings up, feet tucked
const DIVE = { ...HOVER, y: 0.02, pitch: 0.95, sq: 0.13, mast: 1.05, fold: 1.36, wing: -0.05, sweep: 1.05, leg: 0.8, toes: 0.95, tail: -0.25 }; // beak first, propeller shut and trailing
const FLARE = { ...HOVER, y: -0.04, pitch: -0.42, sq: 0.1, mast: -0.12, fold: 0.3, wing: 0.55, sweep: -0.2, leg: -0.6, toes: 0.2, tail: 0.5, jaw: 0.25 }; // pulls out, braking with everything
const FLOP = { ...HOVER, pitch: -0.1, sq: 0.1, mast: 0.1, fold: -0.55, wing: -0.42, sweep: 0.2, leg: -1.5, toes: 0.62, out: 0.2, tail: 0.35, jaw: 0.2 }; // sat down hard, leaves hanging over its head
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
    P.roll = 0.09 * W(1.3) * d; P.wing += 0.06 * d * Math.sin(t * 34); P.toes += 0.12 * d * Math.sin(t * 27); P.fold = Math.min(P.fold, M.shut) - 0.03 * d * (1 + Math.sin(t * 40));
    const open = u - 1.1; spin = 0.5 + (u < 0.18 ? 6 * u : 1.08) + (open > 0 ? 22 * open * open / (0.3 + open) : 0); scull *= 1 - d; swing *= 1 - d; mode = u < 1.2 || u > 2.1 ? 'aim' : 'open';
  } else if (anim === 'stomped') { // flattened, drops, bounces once and sits there dizzy with the leaves hanging down
    const u = t % 2.9, a = u - 0.25, back = sstep(2.4, 2.8, u), f = clamp((a - 0.06) / 0.22, 0, 1), land = a - 0.28, on = sstep(0, 0.1, a) * (1 - back), hop = land > 0 && land < 0.22 ? 0.3 * (land / 0.22) * (1 - land / 0.22) : 0;
    P = blend(HOVER, FLOP, on); P.sq += land > 0 ? 0.26 * K.jelly(land, 3, 5.5) * on : 0.5 * Math.exp(-Math.max(0, a) * 7) * sstep(0, 0.05, a); P.leg += hop * 3; P.toes += 1.6 * Math.max(0, P.sq - 0.15) * on; // toes tip forward, clear of the flattened belly
    const seat = 0.3 * (1 - P.sq) - MID - P.y + 0.004; base = mix(lift, seat, f * f * (1 - back)) + hop; // sits on the ground however flat it is
    P.roll = land > 0 ? 0.05 * W(0.8) * on : 0; P.yaw = land > 0 ? 0.12 * W(0.8, 0.25) * on : 0; P.fold += land > 0 ? 0.25 * K.jelly(land - 0.05, 2.6, 4) * on : 0; scull *= 1 - on; swing *= 1 - on;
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
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

export default {
  id: 'enemy_flyer', label: 'Flit', family: 'Enemies', old: 'enemy_flyer',
  blurb: 'A round bird carried by a leaf propeller. The pale belly, yellow hub, thin legs and big round eyes of the original are back, now with three-feather wings, a plain tail and a beak that opens.',
  build, animate, anims: ['idle', 'alert', 'swoop', 'stomped', 'bounced'],
  hitbox: [
    { type: 'cylinder', size: [0.37, 0.4], pos: [0, FLY + 0.14, 0], note: 'body: touching it hurts' },
    { type: 'cylinder', size: [0.27, 0.22], pos: [0, FLY + 0.54, 0], bouncy: true, note: 'top of the head: stomp here' },
    { type: 'cylinder', size: [0.48, 0.18], pos: [0, FLY + 0.82, 0], bouncy: true, note: 'propeller: also a stomp' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Flit', note: 'A hatchling: bigger eyes, a stub of a tail and only two short blades.' },
    l: { scale: 1.6, label: 'Big Flit', note: 'A longer tail and longer blades.' },
    xl: { scale: 2.5, label: 'Huge Flit', note: 'Four blades and a long tail.' },
  },
  bounce: 'The blades flex up, the whole bird sinks and flattens, then springs back with its wings, feet and tail following late.',
  notes: 'Main colours: teal (body), mint (belly), pink (wings), orange (beak, legs and feet), leaf green (propeller), yellow (hub); close shades are worked out from them. '
    + 'Joints: fly (height), body (tilt), puff (squash of the ball only), stem and stalk (the leaning stalk bends between them), rotor (rotation.y is the spin), blade0 and up (rotation.z folds them), beak, jaw, wingL, wingR, legL, legR, footL, footR, tail. Socket hatTop. '
    + 'At rest the feet are at y = 0; the movements hold it 0.3 m up. If the game sets the height itself, set group.userData.lift = 0 and lower the hitbox by 0.3. '
    + 'Start alert, swoop and bounced at t = 0, stomped at t = 0.25 (the moment Pip lands). alert is ready to dive from 0.6 s; swoop starts from that pose, dives until 1.05 s, then pulls out. The return to the start in alert, swoop (1.95 s) and stomped (2.4 s) is only for the gallery loop. The warning glow is left to the game.',
};
