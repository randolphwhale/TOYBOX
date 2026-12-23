// Shellby: a small roller living in a ball of overlapping plates. All plates swing on one pair of side hubs, like the hood of a pram:
// open, the two front plates are pushed back under the crown and the head looks out; shut, they come down to the bumper and the ball is closed.
import * as K from '../kit.js';
const { V3, clamp, mix, sstep, THREE } = K;
// main colours: every other shade below is worked out from these
const BLUE = '#4d8dff', YELLOW = '#ffc61f', CREAM = '#ffd993', INK = '#1d2147', PINK = '#ff86b0';
const shade = (c, l, h = 0, s = 1) => { const q = {}, k = new THREE.Color(c); k.getHSL(q); return '#' + k.setHSL((q.h + h + 1) % 1, clamp(q.s * s, 0, 1), clamp(q.l * l, 0, 1)).getHexString(); };
const deg = Math.PI / 180, WIDE = 1.1;         // the ball is a little wider than it is tall
const HEAD = [0, 0.12, 0.53], NECK = [0, 0.05, -0.08]; // from the hubs: the middle of the head when it is out, and the root of the neck
const HUB = 0.275, STAND = 0.12;               // height of the hubs above the floor when shut, and how much the legs add

// ---------- face: one picture
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    K.oval(g, s * 0.93, -0.34, 0.2, 0.14, PINK);
    if (mode === 'shut') K.line(g, [[s * 0.2, 0.2], [s * 0.45, 0.04, s * 0.7, 0.2]], INK, 0.1);
    else if (mode === 'happy') K.line(g, [[s * 0.2, 0.1], [s * 0.45, 0.44, s * 0.7, 0.1]], INK, 0.1);
    else {
      const k = mode === 'wide' ? 1.1 : 1, x = mode === 'left' ? -0.1 : mode === 'right' ? 0.1 : -s * 0.05;
      K.oval(g, s * 0.45, 0.22, 0.36 * k, 0.5 * k, '#ffffff'); K.oval(g, s * 0.45 + x, 0.17, 0.205, 0.31, INK); K.oval(g, s * 0.45 + x + 0.07, 0.3, 0.07, 0.1, '#ffffff');
    }
  }
  if (mode === 'wide') K.oval(g, 0, -0.52, 0.11, 0.13, INK); else K.line(g, [[-0.15, -0.44], [0, -0.62, 0.15, -0.44]], INK, 0.085);
}, 1.35);

// ---------- shell paint. Across a plate (up the picture): 0 to 0.08 the dark inside, to 0.36 the raised lip, then the plate itself,
// lit just behind the lip and falling into shadow where it slides under its neighbour. Along the plate it deepens toward the hubs.
const paints = {};
const shellPaint = (color) => paints[color] ||= K.paint(128, 128, (g, w, h) => {
  const Y = (v) => h - v * h, band = (a, b, stops) => { const q = g.createLinearGradient(0, Y(a), 0, Y(b)); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, Y(b), w, Y(a) - Y(b)); };
  const lip = shade(color, 0.6, 0.006, 0.95);
  band(0, 0.08, [[0, shade(color, 0.27, 0.02, 0.7)], [1, shade(color, 0.36, 0.02, 0.7)]]);
  band(0.08, 0.36, [[0, shade(color, 0.5, 0.01, 0.9)], [0.16, lip], [0.8, lip], [1, shade(color, 0.48, 0.012, 0.9)]]);
  band(0.36, 1, [[0, shade(color, 0.7, 0.01, 0.9)], [0.05, shade(color, 1.14, -0.012)], [0.3, color], [0.7, shade(color, 0.94, 0.004)], [1, shade(color, 0.6, 0.018, 0.8)]]);
  const q = g.createLinearGradient(0, 0, w, 0), d = shade(color, 0.42, 0.02, 0.8); q.addColorStop(0, d); q.addColorStop(0.26, K.hex(d, 0)); q.addColorStop(0.74, K.hex(d, 0)); q.addColorStop(1, d);
  g.globalAlpha = 0.4; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
});
// an open sheet of rows and columns: pt(0..1 along, row number) returns [x, y, z, v]
function sheet(n, rows, pt) {
  const pos = [], uv = [], idx = [], W = n + 1;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const q = pt(i / n, j); pos.push(q[0], q[1], q[2]); uv.push(i / n, q[3] || 0); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = j * W + i; idx.push(k, k + 1, k + W + 1, k, k + W + 1, k + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// One plate: a slice of the ball between angles a and b (degrees; 0 is straight ahead, 90 the top, 180 behind), radius r. `lipA` / `lipB`: which
// edges carry the raised, bevelled lip that overlaps the neighbour. Toward the hubs all plates settle onto one radius and lose their lips.
function plate(a, b, r, { lipA = 0, lipB = 0, heavy = 0, n = heavy ? 26 : 22, m = 3, inner = 0 } = {}) {
  const LIP = (heavy ? 10 : 8.5) * deg, UP = heavy ? 0.031 : 0.02, BEV = 1.7 * deg, P = [], edge = (t, s) => [...(inner ? [[t + s * 2 * deg, -0.026, 0.03]] : []), [t, UP - 0.034, 0.06], [t, UP - 0.012, 0.1], [t + s * BEV, UP, 0.14], [t + s * (LIP - BEV * 0.8), UP, 0.32], [t + s * LIP, 0, 0.36]];
  a *= deg; b *= deg; const from = a + (lipA ? LIP : 0), to = b - (lipB ? LIP : 0), both = lipA && lipB;
  if (lipA) P.push(...edge(a, 1)); else P.push([a, 0, 1]);
  for (let i = 1; i < m; i++) { const t = i / m; P.push([mix(from, to, t), 0, both ? 0.36 + 0.5 * (1 - Math.abs(2 * t - 1)) : lipA ? mix(0.36, 1, t) : mix(1, 0.36, t)]); }
  if (lipB) P.push(...edge(b, -1).reverse()); else P.push([b, 0, 1]);
  const END = 1.36;
  return K.crease(sheet(n, P.length - 1, (u, j) => { const [t, up, v] = P[j], f = mix(-END, END, u), k = sstep(0.6, END, Math.abs(f)), q = mix(r + up, 0.425 + up * 0.3, k), c = q * Math.cos(f); return [WIDE * q * Math.sin(f), c * Math.sin(t), c * Math.cos(t), v]; }), 34);
}
// Several parts that move with different joints, drawn as one mesh: [[geometry, joint, place, joint2, share], ...]. Every point follows its
// joint; share(x, y, z), measured in the part itself, hands a point over to joint2 (0 to 1), so that a leg can bend.
function rigid(M, list, material) {
  const names = [], geos = []; M.root.updateMatrixWorld(true);
  for (const [geo, joint, at, joint2, share] of list) {
    const g = geo.clone(), p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), a = names.push(joint) - 1, b = joint2 ? names.push(joint2) - 1 : a;
    for (let k = 0; k < n; k++) { const w = joint2 ? share(p.getX(k), p.getY(k), p.getZ(k)) : 0; si[k * 4] = a; sw[k * 4] = 1 - w; si[k * 4 + 1] = b; sw[k * 4 + 1] = w; }
    K.place(g, at || {}).applyMatrix4(M.J[joint].matrixWorld); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geos.push(g);
  }
  return M.skin(K.merge(geos), material, names);
}
// leave out triangles that can never be seen: keep(x, y, z) is asked at the middle of each
function trim(g, keep) {
  const p = g.attributes.position, q = g.index ? g.index.array : [...Array(p.count).keys()], o = []; const mid = (i, k) => (p.getComponent(q[i], k) + p.getComponent(q[i + 1], k) + p.getComponent(q[i + 2], k)) / 3;
  for (let i = 0; i < q.length; i += 3) if (keep(mid(i, 0), mid(i, 1), mid(i, 2))) o.push(q[i], q[i + 1], q[i + 2]);
  g.setIndex(o); return g;
}
const caches = {};
function shapes(heavy) {
  if (caches[heavy]) return caches[heavy]; const cache = caches[heavy] = {};
  // seven plates from front to back, each tucked under the next as far as the crown: the breast plate and the last two stay put, the rest swing
  cache.fixed = K.merge([plate(-32, -2, 0.389, { lipB: 1, heavy, m: 2, inner: 1 }), plate(140, 182, 0.411, { lipB: 1, heavy, m: 2 }), plate(172, 212, 0.389, { m: 2 })]);
  cache.crown = K.merge([plate(66, 116, 0.455, { lipA: 1, lipB: 1, heavy }), plate(106, 150, 0.433, { lipB: 1, heavy, m: 2 })]);
  cache.front2 = plate(30, 76, 0.433, { lipA: 1, heavy, m: 2 }); cache.front1 = plate(-10, 40, 0.411, { lipA: 1, heavy, m: 2 });
  // dark lining, seen only from inside. One half hangs from the very edge of the front plate's lip and swings with it, up under the crown;
  // the other half stays put, round the back, along the floor and up under the lip of the breast plate, with a disc behind each hub.
  // `first` and `last` push the edge rows outward to meet a lip
  const lining = (n, end, a, b, rows, r, first, last) => { const g = K.flip(sheet(n, rows, (u, j) => { const f = mix(-end, end, u), t = mix(a, b, j / rows) * deg, up = j ? (j === rows ? last : 0) : first, q = mix(r + up, 0.418 + up * 0.3, sstep(0.6, 1.36, Math.abs(f))), c = q * Math.cos(f); return [WIDE * q * Math.sin(f), Math.max(-0.2, c * Math.sin(t)), c * Math.cos(t)]; })); g.computeVertexNormals(); return g; };
  cache.hoodLining = lining(heavy ? 26 : 22, 1.36, -10, 86, 3, 0.38, heavy ? 0.028 : 0.017, 0);
  const disc = (s) => new THREE.CircleGeometry(0.16, 12).rotateY(-s * Math.PI / 2).translate(s * 0.425, 0, 0);
  cache.lining = K.tint(K.merge([lining(12, 1.55, 92, 355, 6, 0.36, 0, 0.022), disc(-1), disc(1)]), (x) => (Math.abs(x) > 0.424 ? 0.7 : 1));
  cache.floor = K.place(K.lathe([[0, -0.242], [0.27, -0.242, 1], [0.3, -0.257, 1], [0.423, -0.257]], { seg: 16, smoothing: 1 }), { s: [WIDE, 1, 1] });
  // its inner ledge runs under the plates, and is pushed out at the sides to stay clear of the lining
  cache.bumper = K.place(K.lumpy(K.lathe([[0.41, -0.062], [0.436, -0.045], [0.45, 0], [0.436, 0.045], [0.405, 0.062, 1], [0.352, 0.07]], { seg: 34, smoothing: 1 }), (v) => { if (v.y > 0.065) v.x *= 1.1; }), { s: [WIDE, 1, 1] });
  // bracket that carries a hub: a wide foot on the bumper, narrowing to the hub, bent to lie on the ball
  cache.bracket = K.crease(K.lumpy(trim(K.extrude([[-0.215, -0.17], [-0.1, -0.17], [0, -0.17], [0.1, -0.17], [0.215, -0.17], [0.19, -0.12], [0.135, -0.05], [0.09, 0.03], [0, 0.03], [-0.09, 0.03], [-0.135, -0.05], [-0.19, -0.12]], 0.05, { bevel: 0.012, bevelSeg: 1 }), (x, y, z) => z > -0.014), (v) => { v.z += WIDE * Math.sqrt(0.432 ** 2 - v.x * v.x - v.y * v.y) - 0.012; }), 34);
  cache.hub = K.lathe([[0.1, -0.03], [0.1, 0.008, 1], [0.084, 0.024, 1], [0.05, 0.036], [0, 0.042]], { seg: 16, smoothing: 1 });
  cache.knob = K.lathe([[0.1, -0.03], [0.1, 0.018, 1], [0.088, 0.03, 1], [0.075, 0.06], [0.045, 0.085], [0, 0.093]], { seg: heavy ? 26 : 18, smoothing: 1 });
  const head = K.lumpy(K.ball(0.255, 0.215, 0.23, 24), (v) => { const f = Math.max(0, v.z / 0.23); v.x *= 1 + 0.1 * Math.exp(-(((v.y + 0.07) / 0.08) ** 2)); v.z += 0.035 * f * Math.exp(-((v.x / 0.13) ** 2) - (((v.y + 0.07) / 0.08) ** 2)); });
  cache.face = trim(K.patch(head, { cy: 0, w: 0.55, h: 0.408 }), (x, y) => (x / 0.27) ** 2 + ((y - 0.01) / 0.185) ** 2 < 1);
  // neck and shoulders: clean skin, ending in one crisp step where they go into the dark of the shell. The neck is a separate part of unit
  // length with a round end, stretched each frame from the shoulders to the middle of the head
  const turned = (prof, seg) => K.lathe(prof, { seg, smoothing: 1 }).rotateX(Math.PI / 2);
  cache.shoulders = K.shadeBelow(K.place(turned([[0.245, 0.11], [0.258, 0.14], [0.25, 0.18], [0.2, 0.235], [0.04, 0.3]], 24), { r: [-0.3, 0, 0], s: [1.15, 0.95, 1] }), -0.22, 0.12, 0.85, 0.08);
  cache.neck = K.tint(turned([[0.16, 0.2], [0.145, 0.55], [0.13, 0.85], [0, 1]], 12), () => 1);
  cache.head = K.shadeBelow(head, -0.21, -0.03, 0.84, 0.1);
  cache.foot = K.loft([[0, 0.1, 0.125, 0.02], [0.022, 0.125, 0.16, 0.03], [0.075, 0.122, 0.15, 0.028], [0.13, 0.092, 0.1, 0], [0.185, 0.08, 0.08, -0.01]], { seg: heavy ? 20 : 14, rings: 4 });
  cache.tail = K.tube([V3(0, 0, 0.08), V3(0, -0.01, -0.06), V3(0, 0.05, -0.17), V3(0, 0.15, -0.2)], (v) => 0.075 * Math.sqrt((1 - v * v * 0.94) * Math.min(1, 0.05 + v * 5)), (v) => 0.065 * Math.sqrt((1 - v * v * 0.94) * Math.min(1, 0.05 + v * 5)), { seg: 7, rings: 5 });
  return cache;
}
// what changes with size: head, feet, bumper height and knob; Huge also has heavier lips on its plates
const SIZE = { s: { head: 1.17, foot: 1.12, bumper: 0.8, knob: 1.15 }, m: { head: 1, foot: 1, bumper: 1, knob: 1 }, l: { head: 0.96, foot: 1.06, bumper: 1.15, knob: 1.15 }, xl: { head: 0.9, foot: 1.14, bumper: 1.35, knob: 1.45 } };
function build({ size = 'm', color = BLUE } = {}) {
  const Z = SIZE[size], S = shapes(size === 'xl' ? 1 : 0), M = new K.Model('shellby'), yellow = K.mat(YELLOW, { finish: 'satin' }), skin = K.mat(shade(CREAM, 0.86, -0.025, 0.95));
  M.joint('hips'); M.joint('body', 'hips'); M.joint('spin', 'body'); M.joint('shell', 'spin', [0, HUB, 0]);
  M.joint('front1', 'shell'); M.joint('front2', 'shell'); M.joint('crown', 'shell'); M.joint('knob', 'crown', [0, 0.45, 0]); M.joint('flesh', 'shell', [0, 0.055, 0]); M.joint('neck', 'shell', NECK); M.joint('head', 'shell', HEAD); M.joint('tail', 'hips', [0, 0.17, -0.36]);
  M.each((s, k) => { for (const j of ['foot', 'ankle']) { M.joint(j + 'F' + k, 'hips', [s * 0.27, 0, 0.27], [0, s * 0.3, 0]); M.joint(j + 'B' + k, 'hips', [s * 0.27, 0, -0.22], [0, s * 0.55, 0]); } });
  const hub = (s) => [S.hub, 'shell', { p: [s * 0.465, 0, 0], r: [0, 0, -s * Math.PI / 2] }];
  rigid(M, [[S.fixed, 'shell'], [S.crown, 'crown'], [S.front2, 'front2'], [S.front1, 'front1']], K.mat('#ffffff', { finish: 'gloss', map: shellPaint(color) }));
  rigid(M, [[S.bumper, 'shell', { p: [0, 0.062 * Z.bumper - 0.267, 0], s: [1, Z.bumper, 1] }], hub(-1), hub(1), [S.bracket, 'shell', { r: [0, Math.PI / 2, 0] }], [S.bracket, 'shell', { r: [0, -Math.PI / 2, 0] }], [S.knob, 'knob', { s: Z.knob }]], yellow);
  rigid(M, [...['FL', 'FR', 'BL', 'BR'].map((f) => [S.foot, 'foot' + f, null, 'ankle' + f, (x, y) => sstep(0.04, 0.17, y)]), [S.tail, 'tail']], skin);
  rigid(M, [[S.lining, 'shell'], [S.floor, 'shell'], [S.hoodLining, 'front1']], K.mat(shade(color, 0.3, 0.02, 0.7)));
  rigid(M, [[S.shoulders, 'flesh'], [S.neck, 'neck']], K.mat(shade(CREAM, 0.93, -0.013))); M.skull = M.add(S.head, K.mat(CREAM), 'head', { name: 'skull' }); M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { name: 'face' });
  M.size = Z; M.socket('hatTop', 'knob', [0, 0.09, 0]); const R = M.bake(); animate(R, 0); return R;
}

// ---------- movement. One pose for everything; animate() only feeds it numbers.
// open: 0 shut, 1 hood pushed back (front1 and front2 add degrees of their own)   out: head   feet: 0 drawn in, 1 standing   up: height
// sq: squash   roll, pitch, yaw: the whole creature   turn, nod, tilt, duck: head   wag: tail   knob: pressed in   step: gait phase
const OPEN1 = 75, OPEN2 = 44, CROWN = 7, FEET = [['FL', 0], ['BL', 0.25], ['FR', 0.5], ['BR', 0.75]]; // a rolling amble: hind foot, then the front one on the same side
// stretch the neck to the middle of the head, wherever that is, and thin it as the head shrinks: it can never come out at the front
function reach(J) { const d = J.head.position.clone().sub(J.neck.position), k = J.head.scale.x; J.neck.rotation.set(-Math.atan2(d.y, d.z), 0, 0); J.neck.scale.set(Math.min(1, k), Math.min(1, k), d.length()); }
function pose(M, o) {
  // limb: size of a foot or the tail. Fully folded it vanishes, so a hop or a lean of the shut ball never shows it
  const J = M.rest(), Z = M.size, q = { open: 1, out: 1, feet: 1, up: 0, sq: 0, roll: 0, pitch: 0, yaw: 0, turn: 0, nod: 0, tilt: 0, duck: 0, front1: 0, front2: 0, wag: 0, knob: 0, step: null, face: 'open', clean: false, ...o }, f = clamp(q.feet, 0, 1), limb = (small, big) => (f < 0.01 ? 1e-4 : mix(small, big, f)), h = clamp(q.out, 0, 1);
  J.front1.rotation.x = -(Math.max(0, OPEN1 * q.open) + q.front1) * deg; J.front2.rotation.x = -(Math.max(0, OPEN2 * q.open) + q.front2) * deg; J.crown.rotation.x = -CROWN * clamp(q.open, 0, 1.3) * deg;
  J.shell.position.y = HUB + STAND * q.feet + q.up + (1 - f) * 0.48 * Math.abs(S(q.roll)); // rocking on its edge, never through the floor
  J.shell.rotation.set(q.pitch, 0, q.roll); J.spin.rotation.y = q.yaw; K.squash(J.body, q.sq); J.knob.scale.set(1 + q.knob * 0.3, 1 - q.knob, 1 + q.knob * 0.3);
  J.head.position.set(0, mix(0, HEAD[1], h) - q.duck, mix(0.04, HEAD[2], q.out)); J.head.scale.setScalar(mix(0.6, Z.head, h)); J.head.rotation.set(q.nod, q.turn, q.tilt); J.flesh.scale.set(mix(0.5, 1, h), mix(0.5, 1, h), mix(0.3, 1, h)).multiplyScalar(Math.min(1, Z.head));
  J.tail.position.set(0, mix(0.05, 0.17, f) + q.up, mix(-0.2, -0.36, f)); J.tail.scale.setScalar(limb(0.25, 1)); J.tail.rotation.y = q.wag;
  // drawn in, the feet fold up between the floor and its lining; walking, a foot on the ground moves back at an even speed and swings forward in the air.
  // The ankle leans in under the bumper and makes only a third of each step, so the leg bends and never shows outside the rim
  for (const [n, ph] of FEET) {
    const b = J['foot' + n], a = J['ankle' + n], p = b.position; p.x *= mix(0.45, 1, f); p.z *= mix(0.45, 1, f); p.y = mix(0.02, 0, f) + Math.max(0, q.up) * mix(1, 0.7, f); b.scale.setScalar(limb(0.3, Z.foot));
    a.scale.copy(b.scale); a.scale.y = Math.min(a.scale.y, 0.93); // never up through the lining
    a.position.set(p.x * mix(1, 0.82, f), p.y, p.z * mix(1, 0.76, f));
    if (q.step != null) { const u = (q.step + ph) % 1, w = (u * 2) % 1, on = u < 0.5, z = (on ? 1 - 2 * w : -Math.cos(w * Math.PI)) * STRIDE, y = on ? 0 : Math.sin(w * Math.PI) * 0.075; p.z += z; p.y += y; a.position.z += z / 3; a.position.y += y / 3; if (!on) b.rotation.x = 0.28 * Math.sin(w * K.TAU); }
  }
  // clean: while it peeks, the plates throw no stripes across its face
  M.skull.receiveShadow = M.face.receiveShadow = !q.clean;
  const m = face(q.face); if (M.face.material.map !== m) M.face.material.map = m; reach(J); return J;
}
const STRIDE = 0.13, PACE = 3.08, // half a step in metres, and walk cycles a second
  S = Math.sin, seg = (u, a, b) => sstep(a, b, u), blink = (t) => (t % 3.3 < 0.12 ? 'shut' : 'open');
const over = (t, f = 15) => (t <= 0 ? 0 : 1 - Math.exp(-t * 7) * Math.cos(t * f)); // 0 to 1 with a small overshoot
// coming out again, u seconds after it starts: feet push up, the hood flies back, the head pops out last
const emerge = (u) => ({ feet: over(u, 13), open: Math.min(1.06, over(u - 0.08)), out: over(u - 0.14), front1: 6 * K.jelly(u - 0.4, 5, 6) * (u > 0.4 ? 1 : 0) });
const lean = (M, x, z) => { M.J.body.rotation.set(x, 0, z); M.J.body.position.y = 0.48 * S(Math.min(0.5, Math.hypot(x, z))); }; // tip the shut ball, standing on its edge
const SHUT = { open: 0, out: 0, feet: 0, face: 'shut' };
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model;
  if (anim === 'walk') {
    const p = t * PACE, a = p * K.TAU, b = Math.cos(a * 2 - 0.5);
    pose(M, { step: p, up: 0.012 + 0.014 * b, sq: -0.025 * b, roll: 0.065 * S(a), pitch: 0.025 * S(a * 2), nod: 0.07 * S(a * 2 - 0.9), tilt: -0.05 * S(a - 0.5), turn: 0.16 * S(t * 1.3), front1: 3 * S(a * 2 - 1.4), front2: 1.5 * S(a * 2 - 1), wag: 0.45 * S(a - 0.8), face: blink(t) });
  } else if (anim === 'tuck') { // startled: a jump, then hood, head and feet snap in and the ball drops with a clack; later it comes out again
    const u = t % 3, gasp = seg(u, 0.05, 0.17) * (1 - seg(u, 0.36, 0.46)), shut = seg(u, 0.3, 0.42), hit = u - 0.46, j = hit > 0 && u < 2.2 ? K.jelly(hit, 4, 6) : 0;
    if (u < 2.2) pose(M, { open: 1 - shut + gasp * 0.05, out: 1 - seg(u, 0.27, 0.38), feet: 1 - seg(u, 0.32, 0.44), up: gasp * 0.12, sq: -gasp * 0.1 + j * 0.16, front1: Math.max(0, S(hit * 24)) * 10 * Math.exp(-hit * 9) * (hit > 0 ? 1 : 0), roll: hit > 0 ? S(hit * 26) * 0.06 * Math.exp(-hit * 5) : 0, knob: Math.max(0, j) * 0.4, wag: gasp * 0.5, face: 'wide' });
    else pose(M, { ...emerge(u - 2.2), face: u < 2.45 ? 'shut' : 'happy' });
  } else if (anim === 'peek') { // shut; a rattle, the front plate lifts, two eyes look both ways, and clack
    const u = t % 3.6, up = seg(u, 0.7, 1.0) - seg(u, 2.9, 2.98), look = -seg(u, 1.3, 1.42) + 2 * seg(u, 1.95, 2.12) - seg(u, 2.65, 2.8), wob = u < 0.65 ? S(u * 42) * 0.045 * S(u / 0.65 * Math.PI) : 0, hit = u - 2.98, j = hit > 0 ? K.jelly(hit, 5, 8) : 0;
    const J = pose(M, { ...SHUT, front1: 37 * up + 3 * up * S(u * 9), front2: 9 * up, roll: wob, sq: j * 0.1 - 0.03 * up, knob: Math.max(0, j) * 0.3, clean: true, face: look < -0.5 ? 'left' : look > 0.5 ? 'right' : u > 1.1 && u < 1.22 ? 'shut' : 'open' });
    J.head.scale.setScalar(mix(0.6, 0.78, up)); J.head.position.set(0, 0.06 * up, mix(0.02, 0.12, up)); J.head.rotation.y = look * 0.16; J.flesh.scale.setScalar(0.62); J.flesh.position.z = -0.05; reach(J);
  } else if (anim === 'spin') { // sliding along: a steady spin with a slight lean that runs round the ball
    const a = t * 8; pose(M, { ...SHUT, yaw: -t * 16, up: 0.012 + 0.012 * S(t * 13) }); lean(M, S(a) * 0.035, Math.cos(a) * 0.035);
  } else if (anim === 'slide') { // the kick: knocked flat, away spinning, a bump against something, then it runs down and rattles to a stop
    const u = t % 3.4, V = 6 * K.TAU / 2.3, a = u < 0.1 ? 0 : u < 2 ? V * (u - 0.1) : V * (1.9 + Math.min(u - 2, 0.8) - Math.min(u - 2, 0.8) ** 2 / 1.6), on = seg(u, 0.08, 0.16) * (1 - seg(u, 1.9, 2.75)), k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 4, 7), c = u > 1.2 ? K.jelly(u - 1.2, 5, 8) : 0, r = u > 2.5 ? S((u - 2.5) * 30) * 0.07 * Math.exp(-(u - 2.5) * 5) : 0;
    const hop = (x, d, h) => { const w = clamp((u - x) / d, 0, 1); return 4 * w * (1 - w) * h; };
    pose(M, { ...SHUT, yaw: -a, up: hop(0.08, 0.28, 0.09) + hop(1.2, 0.24, 0.07), sq: 0.2 * k + 0.16 * c }); lean(M, -0.22 * k * (u < 0.6 ? 1 : 0) + on * S(u * 9) * 0.04 - 0.14 * c, on * Math.cos(u * 9) * 0.04 + r);
  } else if (anim === 'stomped') { // Pip lands: straight down and shut, squashed flat, then it rings. It opens again at 2 s only so the gallery can loop
    const u = t % 2.8, hit = u - 0.2, press = seg(u, 0.12, 0.18), j = hit < 0 ? press : K.jelly(hit, 3.2, 4.5);
    if (u < 2) pose(M, { open: 1 - seg(u, 0.11, 0.17), out: 1 - seg(u, 0.1, 0.16), feet: 1 - seg(u, 0.1, 0.17), sq: 0.42 * j, knob: 0.6 * Math.max(0, j), front1: hit > 0 ? 9 * Math.max(0, S(hit * 20)) * Math.exp(-hit * 6) : 0, roll: hit > 0 ? S(hit * 20) * 0.06 * Math.exp(-hit * 3.5) : 0, face: 'wide' });
    else pose(M, { ...emerge(u - 2), face: u < 2.2 ? 'shut' : 'open' });
  } else if (anim === 'bounced' || anim === 'shell') { // already shut: landed on, or just waiting with a shiver now and then
    const b = anim === 'bounced', u = t % (b ? 1.6 : 2.4), j = b ? (u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 3, 4.2)) : 0, r = clamp((u - 1.2) / 0.6, 0, 1);
    pose(M, { ...SHUT, sq: j * 0.36 + (b ? 0 : 0.012 * S(t * K.TAU / 2.4)), knob: 0.6 * Math.max(0, j), front1: b ? 8 * Math.max(0, -j) : 2.5 * S(r * Math.PI), roll: b ? 0 : S(u * 34) * 0.04 * S(r * Math.PI) });
  } else { // looks about, wagging; then the hood slips down onto its head, and a toss of the head sends it back up
    const u = t % 5.6, look = seg(u, 0.7, 0.95) - 2 * seg(u, 1.7, 2) + seg(u, 2.6, 2.85), slip = seg(u, 3.3, 3.42), toss = seg(u, 4.05, 4.2) - seg(u, 4.25, 4.5), back = over(u - 4.16, 17), tok = u > 3.42 && u < 4 ? K.jelly(u - 3.42, 4.5, 7) : 0, br = S(t * K.TAU / 1.4), down = slip - back;
    pose(M, { up: 0.006 * br, sq: 0.014 * br + 0.05 * tok - 0.04 * toss, turn: look * 0.34, tilt: look * 0.09 + (u > 3.6 && u < 4.05 ? 0.1 * S((u - 3.6) / 0.45 * Math.PI) : 0), nod: 0.02 * br + 0.1 * slip * (1 - seg(u, 4, 4.12)) + 0.05 * tok - 0.3 * toss, duck: 0.07 * slip * (1 - seg(u, 4, 4.12)),
      front1: -12 * down + br, front2: -6 * down, wag: 0.3 * S(t * 7) * (0.35 + 0.65 * Math.abs(look)) + (u > 4.3 ? 0.4 * S(u * 15) * (1 - seg(u, 5, 5.5)) : 0), face: u > 3.4 && u < 3.62 ? 'shut' : u > 4.12 && u < 5.1 ? 'happy' : look > 0.6 ? 'right' : look < -0.6 ? 'left' : blink(t) });
  }
}

const SHELL = [{ type: 'cylinder', size: [0.49, 0.14], note: 'bumper: touch it and the shell is kicked away' }, { type: 'cylinder', size: [0.47, 0.3], pos: [0, 0.14, 0], bouncy: true, note: 'ball' }, { type: 'cylinder', size: [0.38, 0.2], pos: [0, 0.44, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.19, 0.17], pos: [0, 0.64, 0], bouncy: true, note: 'top and knob' }];
export default {
  id: 'enemy_shell', label: 'Shellby', family: 'Enemies',
  blurb: 'A small roller in a ball of overlapping blue plates. The plates swing on yellow side hubs like the hood of a pram: open, it looks out over its bumper; shut, it is a closed ball to kick.',
  build, animate, anims: ['idle', 'walk', 'tuck', 'peek', 'spin', 'slide', 'stomped', 'bounced'],
  views: [{ label: 'Walking', anims: ['idle', 'walk', 'tuck', 'stomped'] }, { label: 'Shell', build, animate, anims: ['shell', 'peek', 'spin', 'slide', 'bounced'], hitbox: SHELL }],
  hitbox: [{ type: 'box', size: [0.8, 0.13, 0.86], pos: [0, 0, 0.03], note: 'feet' }, { type: 'cylinder', size: [0.49, 0.14], pos: [0, 0.13, 0], note: 'bumper' }, { type: 'sphere', size: [0.24], pos: [0, 0.51, 0.53], bouncy: true, note: 'head' }, { type: 'cylinder', size: [0.47, 0.32], pos: [0, 0.27, 0], bouncy: true, note: 'ball' }, { type: 'cylinder', size: [0.38, 0.2], pos: [0, 0.59, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.17, 0.14], pos: [0, 0.79, -0.02], bouncy: true, note: 'top and knob' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Shellby', note: 'A bigger head and feet, a slim bumper.' }, l: { scale: 1.6, label: 'Big Shellby', note: 'A deeper bumper, a bigger knob.' }, xl: { scale: 2.5, label: 'Huge Shellby', note: 'Heavier plate edges, a massive bumper and knob, a smaller head.' } },
  variants: [{ label: 'Blue', opts: {} }, { label: 'Grape', opts: { color: '#9a62ea' } }, { label: 'Tangerine', opts: { color: '#ff8436' } }, { label: 'Raspberry', opts: { color: '#f0508c' } }],
  bounce: 'The hood snaps shut over the head and feet, the ball squashes, springs back and rings, and the knob is pushed in.',
  notes: 'Main colours: shell (opts.color; lips, inside and shade follow it), yellow (bumper, hubs, knob), cream (skin; feet and tail follow it), eye ink, cheek pink. Joints: hips, body (squash), spin, shell, crown, front1, front2, knob, flesh (shoulders), neck, head, tail, footFL, footFR, footBL, footBR and an ankle for each (ankleFL ...). Socket hatTop. Kicked: play "slide" for the kick, or loop "spin" while it moves. Swap to the Shell hitbox once it is shut. "walk" at normal speed covers 1.6 m a second at medium size (0.52 m a cycle, 3.08 cycles a second); Tiny 0.96, Big 2.56, Huge 4.0, so scale the playback to the patrol speed. "stomped" and "tuck" reopen only so the gallery can loop.',
};
