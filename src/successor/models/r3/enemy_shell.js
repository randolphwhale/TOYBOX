// Shellby: a small armadillo. His armour is five broad plates that overlap like roof tiles, the middle one uppermost, held by one yellow rim
// that swoops up over his neck. On his head he wears a sixth plate. To hide he drops the shell on the ground, pulls in and lowers his head, and
// that plate fills the archway exactly: a closed dome to kick.
import * as K from '../kit.js';
const { V3, clamp, mix, sstep, THREE } = K;
// main colours: every other shade below is worked out from these
const BLUE = '#4d8dff', YELLOW = '#ffc61f', CREAM = '#ffd993', INK = '#1d2147', PINK = '#ff86b0';
const shade = (c, l, h = 0, s = 1) => { const q = {}, k = new THREE.Color(c); k.getHSL(q); return '#' + k.setHSL((q.h + h + 1) % 1, clamp(q.s * s, 0, 1), clamp(q.l * l, 0, 1)).getHexString(); };
const deg = Math.PI / 180, SKIN = shade(CREAM, 0.87, -0.022, 0.95), SKIN_LOW = shade(CREAM, 0.72, -0.035, 0.75), NOSE = shade(PINK, 0.72, 0.01, 0.75);

// ---------- face: one picture
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    K.oval(g, s * 1.02, -0.36, 0.17, 0.13, PINK);
    if (mode === 'shut') K.line(g, [[s * 0.34, 0.2], [s * 0.6, 0.02, s * 0.86, 0.2]], INK, 0.1);
    else if (mode === 'happy') K.line(g, [[s * 0.34, 0.08], [s * 0.6, 0.46, s * 0.86, 0.08]], INK, 0.1);
    else {
      const k = mode === 'wide' ? 1.08 : 1, x = mode === 'left' ? -0.1 : mode === 'right' ? 0.1 : -s * 0.05;
      K.oval(g, s * 0.6, 0.13, 0.33 * k, 0.46 * k, '#ffffff'); K.oval(g, s * 0.6 + x, 0.09, 0.185, 0.28, INK); K.oval(g, s * 0.6 + x + 0.062, 0.2, 0.066, 0.09, '#ffffff');
    }
  }
  if (mode === 'wide') K.oval(g, 0, -0.5, 0.09, 0.09, INK); else K.line(g, [[-0.2, -0.4], [0, -0.6, 0.2, -0.4]], INK, 0.075);
}, 1.3);

// ---------- shell paint. Across a plate (up the picture): 0 to 0.08 the dark underside, to 0.36 the raised lip, then the plate itself,
// lit just behind the lip and falling into shadow where it slides under its neighbour. Along the plate it deepens toward the rim.
const paints = {};
const shellPaint = (color) => paints[color] ||= K.paint(128, 128, (g, w, h) => {
  const Y = (v) => h - v * h, band = (a, b, stops) => { const q = g.createLinearGradient(0, Y(a), 0, Y(b)); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, Y(b), w, Y(a) - Y(b)); };
  const lip = shade(color, 0.6, 0.006, 0.95);
  band(0, 0.08, [[0, shade(color, 0.27, 0.02, 0.7)], [1, shade(color, 0.36, 0.02, 0.7)]]);
  band(0.08, 0.36, [[0, shade(color, 0.5, 0.01, 0.9)], [0.16, lip], [0.8, lip], [1, shade(color, 0.48, 0.012, 0.9)]]);
  band(0.36, 1, [[0, shade(color, 0.7, 0.01, 0.9)], [0.05, shade(color, 1.14, -0.012)], [0.3, color], [0.7, shade(color, 0.94, 0.004)], [1, shade(color, 0.6, 0.018, 0.8)]]);
  const q = g.createLinearGradient(0, 0, w, 0), d = shade(color, 0.42, 0.02, 0.8); q.addColorStop(0, d); q.addColorStop(0.2, K.hex(d, 0)); q.addColorStop(0.8, K.hex(d, 0)); q.addColorStop(1, d);
  g.globalAlpha = 0.45; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
});

// ---------- the dome every plate lies on: a rounded oblong, widest a little above the ground. Heights are above the ground when shut
const A = 0.485, B = 0.52, H = 0.57, WAIST = 0.1, RIM = 0.045;
const field = (x, y, z) => { const h = y > WAIST ? (y - WAIST) / (H - WAIST) : (WAIST - y) / 0.3; return (Math.abs(x / A) ** 2.15 + Math.abs(z / B) ** 2.15) ** 1.07 + h ** 2.3 - 1; };
const hit = (o, d) => { let a = 0, b = 1.6; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (field(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) a = m; else b = m; } return o.map((v, i) => v + d[i] * a); };
const normal = (p) => { const n = V3(...[0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += 1e-3; b[i] -= 1e-3; return field(...a) - field(...b); })); return n.normalize(); };
const lift = (p, up) => { const n = normal(p); return [p[0] + n.x * up, p[1] + n.y * up, p[2] + n.z * up]; };
const front = (x, y) => hit([x, y, 0], [0, 0, 1]), around = (a) => hit([0, RIM, 0], [Math.sin(a), 0, Math.cos(a)]);
// plate edges are cuts by planes that fan out from a line PIVOT below the ground: t degrees (90 straight up), u 0..1 from the left rim to the right
const PIVOT = 0.32, across = (t, u) => { const a = Math.PI * (1 - u), s = Math.sin(t * deg), c = Math.cos(t * deg), y = RIM - 0.015; return hit([0, y, (PIVOT + y) * c / s], [Math.cos(a), Math.sin(a) * s, Math.sin(a) * c]); };
// the archway for the neck: [x, height above the rim], as the middle of the rim runs
const ARCH = [[-0.4, 0], [-0.33, 0.026], [-0.286, 0.092], [-0.264, 0.18], [-0.212, 0.258], [-0.118, 0.303], [0, 0.316]], archway = new THREE.CatmullRomCurve3([...ARCH, ...ARCH.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => V3(x, y, 0)), false, 'centripetal');
const arch = (u) => { const q = archway.getPointAt(u); return front(q.x, RIM + Math.max(0, q.y)); };

// an open sheet of rows and columns: pt(0..1 along, row number) returns [x, y, z, v, u]
function sheet(n, rows, pt) {
  const pos = [], uv = [], idx = [], W = n + 1;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const q = pt(i / n, j); pos.push(q[0], q[1], q[2]); uv.push(q[4] ?? i / n, q[3] || 0); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = j * W + i; idx.push(k, k + 1, k + W + 1, k, k + W + 1, k + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// light falls on the open faces of a plate as if the dome were perfectly round, whatever the triangles do; its edges stay crisp.
// With a middle `c` it falls as on a plate that is rounder than the dome, by `lean`
function polish(g, lean = 0, c = null) { const p = g.attributes.position, n = g.attributes.normal, a = V3(); for (let i = 0; i < p.count; i++) { const q = V3(p.getX(i), p.getY(i), p.getZ(i)), N = normal(q.toArray()); if (c) N.addScaledVector(q.sub(c), lean).normalize(); if (N.dot(a.fromBufferAttribute(n, i)) > (c ? 0.82 : 0.9)) n.setXYZ(i, N.x, N.y, N.z); } return g; }
// One plate between the cuts a and b, `up` above the dome. lipA / lipB: which edges carry the raised, bevelled lip that lies on the neighbour.
// Toward the ground all plates settle down, so that their ends slip in behind the rim.
function plate(a, b, up, { lipA = 0, lipB = 0, heavy = 0, n = 22 } = {}) {
  const LIP = heavy ? 6.4 : 5, UP = heavy ? 0.027 : 0.019, edge = (t, s) => [[t, -0.03, 0.06], [t, UP - 0.009, 0.1], [t + s * 0.9, UP, 0.14], [t + s * (LIP - 0.8), UP, 0.32], [t + s * LIP, 0, 0.36]], P = [];
  const from = a + (lipA ? LIP : 0), to = b - (lipB ? LIP : 0);
  if (lipA) P.push(...edge(a, 1)); else P.push([a, 0, 1]);
  for (const k of lipA && lipB ? [0.33, 0.67] : [0.5]) P.push([mix(from, to, k), 0, lipA && lipB ? 0.36 + 0.7 * Math.min(k, 1 - k) : lipA ? mix(0.36, 1, k) : mix(1, 0.36, k)]);
  if (lipB) P.push(...edge(b, -1).reverse()); else P.push([b, 0, 1]);
  return polish(K.crease(sheet(n, P.length - 1, (u, j) => { const [t, h, v] = P[j], k = sstep(0.06, 0.42, Math.sin(u * Math.PI)); return [...lift(across(t, u), (up + h) * mix(h < 0 ? 1 : 0.2, 1, k)), v]; }), 24));
}
// ---------- the plate on the head, modelled where it sits when shut: just inside the rim of the archway
const DOOR = V3(...front(0, 0.15)), GAP = 0.04;
function headPlate(heavy) {
  const o = [], N = 16, U0 = 0.13; // outline: up one side of the arch, over and down, then straight back along the ground
  for (let i = 0; i <= N; i++) { const u = mix(U0, 1 - U0, i / N), p = archway.getPointAt(u), t = archway.getTangentAt(u); o.push([p.x + t.y * GAP, RIM + p.y - t.x * GAP]); }
  o[0][1] = o[N][1] = 0.045; for (let i = 0; i <= 6; i++) o.push([mix(o[N][0], o[0][0], i / 6) * 0.9, 0.014]);
  const L = heavy ? 0.7 : 0.76, R = [[0, -0.05, 0.03], [0.96, -0.04, 0.05], [1, 0.004, 0.1], [0.95, 0.018, 0.14], [L + 0.03, 0.03, 0.32], [L, 0.017, 0.36], [0.42, 0.036, 0.44], [0, 0.044, 0.55]], n = o.length;
  return polish(K.crease(sheet(n, R.length - 1, (u, j) => { const q = o[Math.round((1 - u) * n) % n], k = R[j][0]; return [...lift(front(q[0] * k, mix(DOOR.y, q[1], k)), R[j][1]), R[j][2], 0.5]; }), 30), 2.2, DOOR);
}
// ---------- how the head is carried. Shut, it is bowed by BOW so that its plate faces forward; out, it looks ahead with the plate on top
const BOW = 74 * deg, ON = [0, 0.178, -0.026], OUT = [0, 0.205, 0.695];
const IN = (() => { const c = V3(...ON).applyAxisAngle(V3(1, 0, 0), BOW); return [0, DOOR.y - c.y, DOOR.z - c.z]; })();

// Several parts that move with different joints, drawn as one mesh: [[geometry, joint, place, joint2, share], ...]. Every point follows its
// joint; share(x, y, z), measured in the part itself, hands a point over to joint2 (0 to 1), so that a leg can bend.
function rigid(M, list, material, o) {
  const names = [], geos = []; M.root.updateMatrixWorld(true);
  for (const [geo, joint, at, joint2, share] of list) {
    const g = geo.clone(), p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), a = names.push(joint) - 1, b = joint2 ? names.push(joint2) - 1 : a;
    for (let k = 0; k < n; k++) { const w = joint2 ? share(p.getX(k), p.getY(k), p.getZ(k)) : 0; si[k * 4] = a; sw[k * 4] = 1 - w; si[k * 4 + 1] = b; sw[k * 4 + 1] = w; }
    K.place(g, at || {}).applyMatrix4(M.J[joint].matrixWorld); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geos.push(g);
  }
  return M.skin(trim(K.merge(geos)), material, names, o);
}
// leave out triangles that can never be seen, or that have no size: keep(x, y, z) is asked at the middle of each
function trim(g, keep = () => true) {
  const p = g.attributes.position, q = g.index.array, o = [], v = [V3(), V3(), V3()], m = V3();
  for (let i = 0; i < q.length; i += 3) { v.forEach((a, k) => a.fromBufferAttribute(p, q[i + k])); m.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3); if (keep(m.x, m.y, m.z) && v[1].sub(v[0]).cross(v[2].sub(v[0])).lengthSq() > 1e-14) o.push(q[i], q[i + 1], q[i + 2]); }
  g.setIndex(o); return g;
}
const paintOn = (g, c) => K.tint(g, () => c);
const caches = {};
function shapes(heavy, bumper) {
  const key = heavy + '|' + bumper; if (caches[key]) return caches[key]; const S = caches[key] = {}, V = (p) => V3(...p);
  // front plate: from the archway back to where it slides under the next one
  const between = (edge, t, back) => { const g = sheet(back ? 24 : 28, 2, (u, j) => { const m = V(edge(u)).lerp(V(across(t, u)), j / 2), c = [0, RIM, 0], d = m.sub(V(c)); return [...hit(c, d.y < 1e-4 ? d.setY(0).normalize().toArray() : d.normalize().toArray()), mix(0.42, 1, j / 2)]; }); if (back) K.flip(g).computeVertexNormals(); return polish(g); };
  const heel = across(112, 0), turn = Math.atan2(heel[0], heel[2]); S.front = between(arch, 70); S.rear = between((u) => around(mix(turn, -K.TAU - turn, u)), 112, 1);
  S.second = plate(61, 85, 0.024, { lipA: 1, heavy }); S.crown = plate(74, 106, 0.048, { lipA: 1, lipB: 1, heavy, n: 30 }); S.fourth = plate(95, 121, 0.024, { lipB: 1, heavy });
  S.cap = headPlate(heavy).translate(-DOOR.x, -DOOR.y, -DOOR.z).rotateX(-BOW);
  // the rim: one strip with narrow bevels, laid along the ground and up over the archway
  const nf = 32, nb = 24, a0 = Math.atan2(arch(1)[0], arch(1)[2]), way = []; for (let i = 0; i <= nf; i++) way.push(arch(i / nf)); for (let i = 1; i < nb; i++) way.push(around(a0 + (K.TAU - 2 * a0) * i / nb));
  const n = way.length, fr = way.map((p, i) => { const N = normal(p), T = V(way[(i + 1) % n]).sub(V(way[(i + n - 1) % n])).normalize(); return [V(p), N, N.clone().cross(T).normalize()]; });
  const SEC = [[-0.03, -0.034], [0.03, -0.043], [0.052, -0.032], [0.052, 0.032], [0.03, 0.043], [-0.012, 0.038]];
  S.rim = K.crease(sheet(n, SEC.length - 1, (u, j) => { const [p, N, Q] = fr[Math.round(u * n) % n]; const q = p.clone().addScaledVector(N, SEC[j][0] * (j && j < 5 ? bumper : 1)).addScaledVector(Q, SEC[j][1]); return [q.x, q.y, q.z]; }), 38);
  S.knob = K.lathe([[0.1, -0.03], [0.1, 0.018, 1], [0.088, 0.03, 1], [0.078, 0.056], [0.054, 0.079], [0, 0.092]], { seg: heavy ? 22 : 16, smoothing: 1 });
  // inside the archway: dark walls and an end; and the belly, set well up inside the rim and joined to it by a low wall, except in the archway.
  // Its upper side, which only shows past the neck, is dark
  const hole = K.flip(sheet(14, 1, (u, j) => { const p = lift(arch(mix(0.1, 0.9, u)), -0.025); return [p[0], Math.max(0.082, p[1]), p[2] - j * 0.34]; })); hole.computeVertexNormals();
  const dish = (rows, n) => sheet(n, rows, (u, j) => { const p = around(u * K.TAU), open = sstep(0.34, 0.44, p[2]), k = j ? mix(j > 1 ? 0.945 : 0.92, 0.93, open) : 0; return [p[0] * k, j > 1 ? mix(0.01, 0.075, open) : j ? 0.075 : 0.095, p[2] * k]; });
  S.dark = K.merge([hole, K.flip(dish(1, 14)).translate(0, 0.006, 0), K.place(new THREE.CircleGeometry(0.3, 10), { p: [0, 0.2, 0.14], s: [1, 0.38, 1] })]); S.belly = K.tint(K.crease(dish(2, 28), 40), (x, y) => (y < 0.09 ? shade(SKIN_LOW, 0.8, -0.01, 0.9) : SKIN_LOW));
  // head: broad across the cheeks, with a short snout; the eyes stand on the flat of the face above it
  const head = K.lumpy(K.ball(0.23, 0.175, 0.19, 20), (v) => { const f = Math.max(0, v.z / 0.19); if (v.y > 0) v.y *= 0.86; v.x *= 1 + 0.07 * Math.exp(-(((v.y + 0.06) / 0.07) ** 2)); v.z += 0.115 * f * Math.exp(-((v.x / 0.1) ** 2) - (((v.y + 0.055) / 0.075) ** 2)); });
  S.face = K.patch(head, { cy: -0.02, w: 0.478, h: 0.368 });
  trim(head, (x, y, z) => y < 0.105 || Math.hypot(x / 0.14, (z + 0.03) / 0.11) > 1); // nobody sees the crown under its plate
  S.head = K.shadeBelow(paintOn(head, CREAM), -0.17, -0.05, 0.84, 0.1);
  S.nose = K.tint(K.ball(0.05, 0.034, 0.032, 10), (x, y) => shade(NOSE, y > 0.012 ? 1.3 : 1));
  S.ear = K.tint(K.loft([[0, 0.035, 0.022], [0.055, 0.056, 0.028], [0.13, 0.046, 0.022], [0.19, 0.01, 0.009]], { seg: 10, rings: 5 }), (x, y, z, nx, ny, nz) => (nz > 0.55 && y > 0.025 && y < 0.14 ? SKIN_LOW : SKIN));
  // neck of unit length, stretched each frame from the shell to the head
  S.neck = K.gradY(K.lathe([[0.2, 0], [0.18, 0.35], [0.16, 0.65], [0.1, 1]], { seg: 14, smoothing: 1 }), 0.3, 0.75, SKIN_LOW, SKIN).rotateX(Math.PI / 2);
  S.foot = K.shadeBelow(paintOn(K.loft([[0, 0.1, 0.125, 0.03], [0.022, 0.128, 0.165, 0.04], [0.075, 0.124, 0.15, 0.034], [0.13, 0.098, 0.105, 0], [0.24, 0.088, 0.088, -0.01]], { seg: heavy ? 18 : 13, rings: 5, capB: false }), SKIN), 0, 0.05, 0.86, 0.1);
  S.tail = K.shadeBelow(paintOn(K.tube([V3(0, -0.02, 0.1), V3(0, -0.13, -0.03), V3(0, -0.09, -0.2), V3(0, 0.1, -0.29)], (v) => 0.085 * Math.sqrt(1 - v * v * 0.985), (v) => 0.07 * Math.sqrt(1 - v * v * 0.985), { seg: 9, rings: 7 }), SKIN), 0.1, -0.06, 0.76, 0.1); // darker toward the tip
  return S;
}
// what changes with size: head, feet, depth of the rim, knob; Huge has heavier lips and wears three knobs
const SIZE = { s: { head: 1.16, foot: 1.12, rim: 0.85, knob: 1.15 }, m: { head: 1, foot: 1, rim: 1, knob: 1 }, l: { head: 0.95, foot: 1.06, rim: 1.25, knob: 1.2 }, xl: { head: 0.85, foot: 1.14, rim: 1.5, knob: 1.3 } };
function build({ size = 'm', color = BLUE } = {}) {
  const Z = SIZE[size], xl = size === 'xl', S = shapes(xl ? 1 : 0, Z.rim), M = new K.Model('shellby');
  M.joint('hips'); M.joint('body', 'hips'); M.joint('spin', 'body'); M.joint('shell', 'spin');
  M.joint('second', 'shell', [0, -PIVOT, 0]); M.joint('fourth', 'shell', [0, -PIVOT, 0]); M.joint('crown', 'shell', [0, H + 0.045, 0]); M.joint('knob', 'crown');
  M.joint('neck', 'shell', [0, 0.19, 0.3]); M.joint('head', 'shell', OUT); M.joint('skull', 'head', ON.map((v) => v * 0.6)); M.joint('tail', 'shell', [0, 0.07, -0.45]);
  M.each((s, k) => { M.joint('ear' + k, 'skull', [s * 0.175, 0.02, -0.11], [-0.25, s * 0.25, -s * 0.75]); for (const j of ['foot', 'ankle']) { M.joint(j + 'F' + k, 'hips', [s * 0.3, 0, 0.23], [0, s * 0.28, 0]); M.joint(j + 'B' + k, 'hips', [s * 0.31, 0, -0.27], [0, s * 0.45, 0]); } });
  const inSkull = ON.map((v) => -v * 0.6), at = (dx, dy, dz) => [inSkull[0] + dx, inSkull[1] + dy, inSkull[2] + dz];
  rigid(M, [[S.front, 'shell'], [S.rear, 'shell'], [S.second, 'second', { p: [0, PIVOT, 0] }], [S.fourth, 'fourth', { p: [0, PIVOT, 0] }], [S.crown, 'crown', { p: [0, -H - 0.045, 0] }], [S.cap, 'head', { p: ON }]], K.mat('#ffffff', { finish: 'gloss', map: shellPaint(color) }));
  const side = (s) => { const p = lift(across(90, 0.5 + s * 0.19), 0.045), n = normal(p); return [S.knob, 'crown', { p: [p[0], p[1] - H - 0.045, p[2]], r: [0, 0, -Math.atan2(n.x, n.y)], s: 0.95 }]; };
  rigid(M, [[S.rim, 'shell'], [S.knob, 'knob', { s: Z.knob }], ...(xl ? [side(-1), side(1)] : [])], K.mat(YELLOW, { finish: 'satin' }));
  rigid(M, [[S.head, 'skull', { p: at(0, 0, 0) }], [S.nose, 'skull', { p: at(0, -0.03, 0.296) }], [S.ear, 'earL'], [S.ear, 'earR'], [S.belly, 'shell'], [S.tail, 'tail'], ...['FL', 'FR', 'BL', 'BR'].map((f) => [S.foot, 'foot' + f, null, 'ankle' + f, (x, y) => sstep(0.05, 0.2, y)])], K.mat('#ffffff'));
  rigid(M, [[S.neck, 'neck']], K.mat('#ffffff'), { receive: false });
  rigid(M, [[S.dark, 'shell']], K.mat(shade(color, 0.28, 0.02, 0.7)));
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'skull', { p: at(0, 0, 0), name: 'face' });
  M.size = Z; M.socket('hatTop', 'knob', [0, 0.09, 0]); const R = M.bake(); animate(R, 0); return R;
}

// ---------- movement. One pose for everything; animate() only feeds it numbers.
// out: head (0 its plate shuts the archway, 1 out in front)   feet: 0 drawn in, 1 standing   up: height   fan: plates two and four, degrees
// sq: squash   roll, pitch, yaw: the whole creature   turn, nod, tilt: head   ears: laid back   wag: tail   knob: pressed in   step: gait phase
const STAND = 0.155, EDGE = 0.53, FEET = [['FL', 0], ['BL', 0.25], ['FR', 0.5], ['BR', 0.75]]; // a rolling amble: hind foot, then the front one on the same side
function pose(M, o) {
  const J = M.rest(), Z = M.size, q = { out: 1, feet: 1, up: 0, sq: 0, roll: 0, pitch: 0, yaw: 0, turn: 0, nod: 0, tilt: 0, duck: 0, fan: 0, ears: 0, wag: 0, knob: 0, step: null, face: 'open', ...o }, f = clamp(q.feet, 0, 1), h = q.out, free = sstep(0.25, 0.9, h);
  J.shell.position.y = STAND * q.feet + q.up + (1 - f) * EDGE * Math.abs(S(q.roll)); // rocking on its edge, never through the floor
  J.shell.rotation.set(q.pitch, 0, q.roll); J.spin.rotation.y = q.yaw; K.squash(J.body, q.sq);
  J.second.rotation.x = q.fan * deg; J.fourth.rotation.x = -q.fan * deg; J.knob.scale.set(1 + q.knob * 0.3, 1 - q.knob, 1 + q.knob * 0.3);
  // head: straight out through the archway first, and only then up. Inside, all of it but the plate is small enough to stay behind the plate
  J.head.position.set(0, mix(IN[1], OUT[1], sstep(0.2, 1, h)) - q.duck, mix(IN[2], OUT[2], h)); J.head.rotation.set(BOW * (1 - free) + (q.nod - 0.12) * free, q.turn * free, q.tilt * free); J.head.scale.setScalar(mix(1, Z.head, free));
  J.skull.scale.setScalar(mix(0.04, 1.13, sstep(0.05, 0.7, h)));
  for (const k of 'LR') { J['ear' + k].scale.setScalar(mix(0.05, 1, sstep(0.72, 0.98, h))); J['ear' + k].rotation.x -= 0.9 * q.ears; }
  const d = J.head.position.clone().sub(J.neck.position), k = mix(0.05, Math.min(1, Z.head), sstep(0, 0.6, h)); J.neck.rotation.x = -Math.atan2(d.y, d.z); J.neck.scale.set(k, k, Math.max(0.02, d.length()));
  J.tail.scale.setScalar(f < 0.01 ? 1e-4 : mix(0.2, 1, f)); J.tail.position.z = mix(-0.25, -0.45, f); J.tail.rotation.y = q.wag;
  // drawn in, the feet fold up into the hollow under the belly; walking, a foot on the ground moves back at an even speed and swings forward in
  // the air. The ankle leans in under the rim and makes only a third of each step, so the leg bends and never shows outside the rim
  for (const [n, ph] of FEET) {
    const b = J['foot' + n], a = J['ankle' + n], p = b.position; p.x *= mix(0.6, 1, f); p.z *= mix(0.6, 1, f); p.y = mix(0.02, 0, f) + Math.max(0, q.up) * mix(1, 0.7, f); b.scale.setScalar(f < 0.01 ? 1e-4 : mix(0.2, Z.foot, f));
    a.scale.copy(b.scale); a.scale.y = Math.min(a.scale.y, 0.85); a.position.set(p.x * mix(1, 0.84, f), p.y, p.z * mix(1, 0.86, f));
    if (q.step != null) { const u = (q.step + ph) % 1, w = (u * 2) % 1, on = u < 0.5, z = (on ? 1 - 2 * w : -Math.cos(w * Math.PI)) * STRIDE, y = on ? 0 : S(w * Math.PI) * 0.075; p.z += z; p.y += y; a.position.z += z / 3; a.position.y += y / 3; if (!on) b.rotation.x = 0.28 * S(w * K.TAU); }
  }
  const m = face(q.face); if (M.face.material.map !== m) M.face.material.map = m; M.face.visible = h > 0.04; return J;
}
const STRIDE = 0.13, PACE = 3.08, // half a step in metres, and walk cycles a second
  S = Math.sin, seg = (u, a, b) => sstep(a, b, u), blink = (t) => (t % 3.3 < 0.12 ? 'shut' : 'open');
const over = (t, f = 15) => (t <= 0 ? 0 : 1 - Math.exp(-t * 7) * Math.cos(t * f)); // 0 to 1 with a small overshoot
// coming out again, u seconds after it starts: feet push up, then the head pops out
const emerge = (u) => ({ feet: over(u, 13), out: Math.max(0, over(u - 0.1, 13)), ears: 1 - over(u - 0.32, 18), fan: 2 * S(u * 25) * Math.exp(-u * 6) });
const lean = (M, x, z) => { M.J.body.rotation.set(x, 0, z); M.J.body.position.y = EDGE * S(Math.min(0.5, Math.hypot(x, z))); }; // tip the shut shell, standing on its edge
const SHUT = { out: 0, feet: 0, face: 'shut' };
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model;
  if (anim === 'walk') {
    const p = t * PACE, a = p * K.TAU, b = Math.cos(a * 2 - 0.5);
    pose(M, { step: p, up: 0.012 + 0.014 * b, sq: -0.025 * b, roll: 0.06 * S(a), pitch: 0.025 * S(a * 2), nod: 0.07 * S(a * 2 - 0.9), tilt: -0.05 * S(a - 0.5), turn: 0.16 * S(t * 1.3), ears: 0.12 + 0.12 * S(a * 2 - 1.6), fan: 0.9 * S(a * 2 - 1), wag: 0.45 * S(a - 0.8), face: blink(t) });
  } else if (anim === 'tuck') { // startled: a jump, then head and feet snap in, the shell drops with a clack and rocks; later he comes out again
    const u = t % 3, gasp = seg(u, 0.05, 0.17) * (1 - seg(u, 0.36, 0.46)), hit = u - 0.46, j = hit > 0 ? K.jelly(hit, 4, 6) : 0;
    if (u < 2.2) pose(M, { out: 1 + 0.06 * gasp - 1.06 * seg(u, 0.27, 0.42), feet: 1 - seg(u, 0.32, 0.44), up: gasp * 0.12, sq: -gasp * 0.1 + j * 0.16, nod: -0.2 * gasp, ears: -0.3 * gasp, fan: hit > 0 ? 3 * S(hit * 24) * Math.exp(-hit * 8) : 0, roll: hit > 0 ? S(hit * 26) * 0.06 * Math.exp(-hit * 5) : 0, knob: Math.max(0, j) * 0.4, wag: gasp * 0.5, face: 'wide' });
    else pose(M, { ...emerge(u - 2.2), face: u < 2.45 ? 'shut' : 'happy' });
  } else if (anim === 'peek') { // shut; a rattle, the head plate tips up like a lid, two eyes look both ways, and clack
    const u = t % 3.6, up = seg(u, 0.7, 1.0) - seg(u, 2.9, 2.98), look = -seg(u, 1.3, 1.42) + 2 * seg(u, 1.95, 2.12) - seg(u, 2.65, 2.8), wob = u < 0.65 ? S(u * 42) * 0.045 * S(u / 0.65 * Math.PI) : 0, hit = u - 2.98, j = hit > 0 ? K.jelly(hit, 5, 8) : 0;
    const J = pose(M, { ...SHUT, out: 0.36 * up, fan: hit > 0 ? 2.5 * S(hit * 26) * Math.exp(-hit * 9) : 0, roll: wob, sq: j * 0.1 - 0.03 * up, knob: Math.max(0, j) * 0.3, face: look < -0.5 ? 'left' : look > 0.5 ? 'right' : u > 1.1 && u < 1.22 ? 'shut' : 'open' });
    J.head.rotation.set(mix(BOW, 0.14, up), look * 0.16, 0); J.head.position.y = mix(IN[1], 0.145, up); J.skull.scale.setScalar(mix(0.04, 0.82, sstep(0.2, 0.55, up)));
  } else if (anim === 'spin') { // sliding along: a steady spin with a slight lean that runs round the shell
    const a = t * 8; pose(M, { ...SHUT, yaw: -t * 16, up: 0.012 + 0.012 * S(t * 13) }); lean(M, S(a) * 0.035, Math.cos(a) * 0.035);
  } else if (anim === 'slide') { // the kick: knocked flat, away spinning, a bump against something, then it runs down and rattles to a stop
    const u = t % 3.4, V = 6 * K.TAU / 2.3, a = u < 0.1 ? 0 : u < 2 ? V * (u - 0.1) : V * (1.9 + Math.min(u - 2, 0.8) - Math.min(u - 2, 0.8) ** 2 / 1.6), on = seg(u, 0.08, 0.16) * (1 - seg(u, 1.9, 2.75)), k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 4, 7), c = u > 1.2 ? K.jelly(u - 1.2, 5, 8) : 0, r = u > 2.5 ? S((u - 2.5) * 30) * 0.07 * Math.exp(-(u - 2.5) * 5) : 0;
    const hop = (x, d, h) => { const w = clamp((u - x) / d, 0, 1); return 4 * w * (1 - w) * h; };
    pose(M, { ...SHUT, yaw: -a, up: hop(0.08, 0.28, 0.09) + hop(1.2, 0.24, 0.07), sq: 0.2 * k + 0.16 * c, fan: 2 * c }); lean(M, -0.22 * k * (u < 0.6 ? 1 : 0) + on * S(u * 9) * 0.04 - 0.14 * c, on * Math.cos(u * 9) * 0.04 + r);
  } else if (anim === 'stomped') { // Pip lands: straight down and shut, squashed flat, then it rings. It opens again at 2 s only so the gallery can loop
    const u = t % 2.8, hit = u - 0.2, press = seg(u, 0.12, 0.18), j = hit < 0 ? press : K.jelly(hit, 3.2, 4.5);
    if (u < 2) pose(M, { out: 1 - seg(u, 0.07, 0.17), feet: 1 - seg(u, 0.1, 0.17), sq: 0.42 * j, knob: 0.6 * Math.max(0, j), fan: 3.5 * j, roll: hit > 0 ? S(hit * 20) * 0.06 * Math.exp(-hit * 3.5) : 0, ears: seg(u, 0.05, 0.1), face: 'wide' });
    else pose(M, { ...emerge(u - 2), face: u < 2.2 ? 'shut' : 'open' });
  } else if (anim === 'bounced' || anim === 'shell') { // already shut: landed on, or just waiting with a shiver now and then
    const b = anim === 'bounced', u = t % (b ? 1.6 : 2.4), j = b ? (u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 3, 4.2)) : 0, r = clamp((u - 1.2) / 0.6, 0, 1);
    pose(M, { ...SHUT, sq: j * 0.36 + (b ? 0 : 0.012 * S(t * K.TAU / 2.4)), knob: 0.6 * Math.max(0, j), fan: 3.5 * j, roll: b ? 0 : S(u * 34) * 0.04 * S(r * Math.PI) });
  } else { // looks about, wagging; then a tickle in the nose, and a sneeze that jerks him halfway into his shell and rattles the plates
    const u = t % 5.6, look = seg(u, 0.7, 0.95) - 2 * seg(u, 1.7, 2) + seg(u, 2.6, 2.85), tickle = seg(u, 3.1, 3.9) * (1 - seg(u, 3.95, 4.02)), z = u - 4.0, jerk = seg(z, 0, 0.07) * (1 - seg(z, 0.3, 0.55)), ring = z > 0 ? S(z * 24) * Math.exp(-z * 5) : 0, br = S(t * K.TAU / 1.4);
    pose(M, { up: 0.006 * br * (1 - tickle), sq: 0.014 * br - 0.05 * tickle + (z > 0 ? 0.09 * K.jelly(z - 0.05, 4, 6) : 0), turn: look * 0.34, tilt: look * 0.09, nod: 0.02 * br - 0.3 * tickle + 0.04 * S(u * 30) * tickle + 0.3 * jerk, out: 1 + 0.03 * tickle - 0.3 * jerk, ears: -0.25 * tickle + 0.8 * jerk, fan: -1.5 * tickle + 3 * ring,
      wag: 0.3 * S(t * 7) * (0.35 + 0.65 * Math.abs(look)) + (u > 4.6 ? 0.4 * S(u * 15) * (1 - seg(u, 5, 5.5)) : 0), face: tickle > 0.45 || (z > -0.05 && z < 0.35) ? 'shut' : z >= 0.35 && z < 1.1 ? 'happy' : look > 0.6 ? 'right' : look < -0.6 ? 'left' : blink(t) });
  }
}

const SHELL = [{ type: 'cylinder', size: [0.55, 0.1], note: 'rim: touch it and the shell is kicked away' }, { type: 'cylinder', size: [0.52, 0.28], pos: [0, 0.1, 0], bouncy: true, note: 'dome' }, { type: 'cylinder', size: [0.4, 0.2], pos: [0, 0.38, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.12, 0.12], pos: [0, 0.58, 0], bouncy: true, note: 'knob' }];
export default {
  id: 'enemy_shell', label: 'Shellby', family: 'Enemies',
  blurb: 'A small armadillo under five broad, glossy, overlapping plates, with a yellow rim that arches over his neck. The plate on his head shuts the archway when he pulls in: a closed dome to kick.',
  build, animate, anims: ['idle', 'walk', 'tuck', 'peek', 'spin', 'slide', 'stomped', 'bounced'],
  views: [{ label: 'Walking', anims: ['idle', 'walk', 'tuck', 'stomped'] }, { label: 'Shell', build, animate, anims: ['shell', 'peek', 'spin', 'slide', 'bounced'], hitbox: SHELL }],
  hitbox: [{ type: 'box', size: [0.84, 0.155, 0.86], pos: [0, 0, 0], note: 'feet' }, { type: 'cylinder', size: [0.55, 0.1], pos: [0, 0.155, 0], note: 'rim' }, { type: 'sphere', size: [0.23], pos: [0, 0.35, 0.74], bouncy: true, note: 'head' }, { type: 'cylinder', size: [0.52, 0.28], pos: [0, 0.255, 0], bouncy: true, note: 'dome' }, { type: 'cylinder', size: [0.4, 0.2], pos: [0, 0.535, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.12, 0.12], pos: [0, 0.735, 0], bouncy: true, note: 'knob' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Shellby', note: 'A bigger head and feet, a slim rim.' }, l: { scale: 1.6, label: 'Big Shellby', note: 'A deeper rim, a bigger knob.' }, xl: { scale: 2.5, label: 'Huge Shellby', note: 'Heavier plate edges, a massive rim, a smaller head and three knobs.' } },
  variants: [{ label: 'Blue', opts: {} }, { label: 'Grape', opts: { color: '#9a62ea' } }, { label: 'Tangerine', opts: { color: '#ff8436' } }, { label: 'Raspberry', opts: { color: '#f0508c' } }],
  bounce: 'Head and feet snap in, the shell drops on its rim and squashes, the plates spread and ring, and the knob is pushed in.',
  notes: 'Main colours: shell (opts.color; lips, inside and shade follow it), yellow (rim, knob), cream (skin; feet, ears and tail follow it), eye ink, pink (cheeks, nose). Joints: hips, body (squash), spin, shell, second, fourth, crown, knob, neck, head (carries the head plate), skull (all the rest of the head), earL, earR, tail, footFL, footFR, footBL, footBR and an ankle for each (ankleFL ...). Socket hatTop. Kicked: play "slide" for the kick, or loop "spin" while it moves. Swap to the Shell hitbox once it is shut. "walk" at normal speed covers 1.6 m a second at medium size (0.52 m a cycle, 3.08 cycles a second); Tiny 0.96, Big 2.56, Huge 4.0, so scale the playback to the patrol speed. "stomped" and "tuck" reopen only so the gallery can loop.',
};
