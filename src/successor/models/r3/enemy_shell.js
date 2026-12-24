// Shellby: a small armadillo. His armour is three broad plates, the middle one lying over the other two with a dark lip along each edge, held by
// one yellow rim that swoops up over his neck. A plain plate on his head is his lid: to hide he drops the shell on the ground and pulls in his
// head, and the plate fills the opening.
import * as K from '../kit.js';
const { V3, clamp, mix, sstep, THREE } = K;
// main colours: every other shade below is worked out from these
const BLUE = '#4d8dff', YELLOW = '#ffc61f', CREAM = '#ffd993', INK = '#1d2147', PINK = '#ff86b0';
const shade = (c, l, h = 0, s = 1) => { const q = {}, k = new THREE.Color(c); k.getHSL(q); return '#' + k.setHSL((q.h + h + 1) % 1, clamp(q.s * s, 0, 1), clamp(q.l * l, 0, 1)).getHexString(); };
const deg = Math.PI / 180, SKIN = shade(CREAM, 0.87, -0.022, 0.95), SKIN_LOW = shade(CREAM, 0.72, -0.035, 0.75);

// ---------- face: one picture
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    K.oval(g, s * 0.86, -0.31, 0.12, 0.1, PINK);
    if (mode === 'shut') K.line(g, [[s * 0.25, 0.2], [s * 0.5, 0.02, s * 0.75, 0.2]], INK, 0.1);
    else if (mode === 'happy') K.line(g, [[s * 0.25, 0.08], [s * 0.5, 0.46, s * 0.75, 0.08]], INK, 0.1);
    else {
      const k = mode === 'wide' ? 1.08 : 1, x = mode === 'left' ? -0.1 : mode === 'right' ? 0.1 : -s * 0.05;
      K.oval(g, s * 0.5, 0.13, 0.33 * k, 0.46 * k, '#ffffff'); K.oval(g, s * 0.5 + x, 0.09, 0.185, 0.28, INK); K.oval(g, s * 0.5 + x + 0.062, 0.2, 0.066, 0.09, '#ffffff');
    }
  }
  if (mode === 'wide') K.oval(g, 0, -0.5, 0.09, 0.09, INK); else K.line(g, [[-0.2, -0.4], [0, -0.6, 0.2, -0.4]], INK, 0.075);
}, 1.3);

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
const ARCH = [[-0.44, 0], [-0.37, 0.02], [-0.32, 0.07], [-0.28, 0.14], [-0.21, 0.205], [-0.11, 0.242], [0, 0.25]], archway = new THREE.CatmullRomCurve3([...ARCH, ...ARCH.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => V3(x, y, 0)), false, 'centripetal');
const arch = (u) => { const q = archway.getPointAt(u); return front(q.x, RIM + Math.max(0, q.y)); };

// an open sheet of rows and columns: pt(0..1 along, row number) returns [x, y, z]
function sheet(n, rows, pt) {
  const pos = [], uv = [], idx = [], W = n + 1;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { pos.push(...pt(i / n, j)); uv.push(0, 0); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = j * W + i; idx.push(k, k + 1, k + W + 1, k, k + W + 1, k + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// light falls on the open faces of a plate as if the dome were perfectly round, whatever the triangles do; its edges stay crisp.
// With a middle `c` it falls as on a plate that is rounder than the dome, by `lean`
function polish(g, lean = 0, c = null) { const p = g.attributes.position, n = g.attributes.normal, a = V3(); for (let i = 0; i < p.count; i++) { const q = V3(p.getX(i), p.getY(i), p.getZ(i)), N = normal(q.toArray()); if (c) N.addScaledVector(q.sub(c), lean).normalize(); if (N.dot(a.fromBufferAttribute(n, i)) > (c ? 0.4 : 0.2)) n.setXYZ(i, N.x, N.y, N.z); } return g; }
// the middle plate, between the cuts a and b, and the raised lip along each of its edges. Rows are [degrees, height above the dome].
// Toward the ground everything settles down, so that the ends slip in behind the rim
const CROWN = 0.03, strip = (rows) => polish(K.crease(sheet(26, rows.length - 1, (u, j) => { const [t, h] = rows[j], k = sstep(0.06, 0.42, Math.sin(u * Math.PI)); return lift(across(t, u), (CROWN + h) * mix(h < -0.03 ? 1 : 0.2, 1, k)); }), 24));
const lip = (t, s, heavy) => { const w = (heavy ? 8.5 : 6.5) * s, up = heavy ? 0.03 : 0.022, r = [[t, -0.045], [t, up - 0.008], [t + s, up], [t + w - s * 0.8, up], [t + w, -0.004]]; return strip(s > 0 ? r : r.reverse()); };
// ---------- the plate on the head, modelled where it sits when shut: just inside the rim of the archway
const DOOR = V3(...front(0, 0.13)), GAP = 0.03;
function headPlate() {
  const o = [], N = 16, U0 = 0.1; // outline: up one side of the arch, over and down, then straight back along the ground
  for (let i = 0; i <= N; i++) { const u = mix(U0, 1 - U0, i / N), p = archway.getPointAt(u), t = archway.getTangentAt(u); o.push([p.x + t.y * GAP, RIM + p.y - t.x * GAP]); }
  o[0][1] = o[N][1] = 0.045; for (let i = 0; i <= 4; i++) o.push([mix(o[N][0], o[0][0], i / 4) * 0.92, 0.014]);
  const R = [[0, -0.065], [0.95, -0.065], [1, 0], [0.9, 0.02], [0.5, 0.033], [0, 0.038]], n = o.length;
  return polish(K.crease(sheet(n, R.length - 1, (u, j) => { const q = o[Math.round((1 - u) * n) % n], k = R[j][0]; return lift(front(q[0] * k, mix(DOOR.y, q[1], k)), R[j][1]); }), 30), 2.2, DOOR);
}
// ---------- how the head is carried. Shut, it is bowed by BOW so that its plate faces forward; out, it looks ahead with the plate on top
const BOW = 74 * deg, ON = [0, 0.198, -0.05], OUT = [0, 0.245, 0.735];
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
// leave out triangles that have no size
function trim(g) {
  const p = g.attributes.position, q = g.index.array, o = [], v = [V3(), V3(), V3()];
  for (let i = 0; i < q.length; i += 3) { v.forEach((a, k) => a.fromBufferAttribute(p, q[i + k])); if (v[1].sub(v[0]).cross(v[2].sub(v[0])).lengthSq() > 1e-14) o.push(q[i], q[i + 1], q[i + 2]); }
  g.setIndex(o); return g;
}
const paintOn = (g, c) => K.tint(g, () => c);
const caches = {};
function shapes(heavy, bumper, color) {
  const key = heavy + '|' + bumper + color; if (caches[key]) return caches[key]; const S = caches[key] = {}, V = (p) => V3(...p);
  // the front and back plates run from the rim to where they slide under the middle one
  const between = (edge, t, back) => { const g = sheet(22, 4, (u, j) => { const d = V(edge(u)).lerp(V(across(t, u)), j / 4).sub(V([0, RIM, 0])); return hit([0, RIM, 0], d.y < 1e-4 ? d.setY(0).normalize().toArray() : d.normalize().toArray()); }); if (back) K.flip(g).computeVertexNormals(); return polish(g); };
  const blue = (g) => K.gradY(g, 0, 0.5, shade(color, 0.86, 0.006), color), dark = (g) => paintOn(g, shade(color, 0.66, 0.006, 0.9));
  const heel = across(107, 0), turn = Math.atan2(heel[0], heel[2]), L = heavy ? 8 : 6; S.front = blue(between(arch, 73)); S.rear = blue(between((u) => around(mix(turn, -K.TAU - turn, u)), 107, 1));
  S.crown = K.merge([blue(strip([[66 + L, 0], [78, 0], [90, 0], [102, 0], [114 - L, 0]])), dark(lip(66, 1, heavy)), dark(lip(114, -1, heavy))]);
  S.cap = paintOn(headPlate(), color).translate(-DOOR.x, -DOOR.y, -DOOR.z).rotateX(-BOW);
  // the rim: one closed strip with narrow bevels, laid along the ground and up over the archway. Its inner side lies well inside the plates
  const nf = 30, nb = 20, a0 = Math.atan2(arch(1)[0], arch(1)[2]), way = []; for (let i = 0; i <= nf; i++) way.push(arch(i / nf)); for (let i = 1; i < nb; i++) way.push(around(a0 + (K.TAU - 2 * a0) * i / nb));
  const n = way.length, fr = way.map((p, i) => { const N = normal(p), T = V(way[(i + 1) % n]).sub(V(way[(i + n - 1) % n])).normalize(); return [V(p), N, N.clone().cross(T).normalize()]; });
  const SEC = [[-0.03, -0.036], [0.05, -0.04], [0.05, 0.028], [0.034, 0.042], [-0.04, 0.036], [-0.03, -0.036]];
  S.rim = K.crease(sheet(n, SEC.length - 1, (u, j) => { const [p, N, Q] = fr[Math.round(u * n) % n]; const q = p.clone().addScaledVector(N, SEC[j][0] * (j && j < 4 ? bumper : 1)).addScaledVector(Q, SEC[j][1]); return [q.x, q.y, q.z]; }), 38); S.rim.computeBoundingBox();
  S.knob = K.lathe([[0.1, -0.03], [0.098, 0.02], [0.07, 0.065], [0, 0.088]], { seg: 16, smoothing: 2 });
  // inside the archway: dark walls that close toward the back, standing in the belly. The belly is one closed slab whose edge lies inside the rim; in the
  // archway, where there is no rim, it is thinner. Its upper side, which only shows past the neck, is dark
  const hole = K.flip(sheet(14, 2, (u, j) => { const p = lift(arch(mix(0.02, 0.98, u)), -0.025); return j > 1 ? [0, 0.085, 0] : [p[0], Math.max(0.082, p[1]), p[2] - j * 0.34]; })); hole.computeVertexNormals();
  const slab = (rows) => sheet(24, rows.length - 1, (u, j) => { const p = around(u * K.TAU), open = sstep(0.1, 0.48, p[2]), [k, y] = rows[j]; return [p[0] * k, y || mix(0.03, 0.07, open), p[2] * k]; });
  S.dark = paintOn(K.merge([hole, slab([[0.95, 0.095], [0, 0.095]])]), shade(color, 0.28, 0.02, 0.7)); S.belly = paintOn(K.crease(slab([[0, 0], [0.95, 0], [0.95, 0.095]]), 40), SKIN_LOW);
  { const n = S.belly.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0); } // one calm surface
  // head: broad across the cheeks, with a short snout; the eyes stand on the flat of the face above it
  const head = K.lumpy(K.ball(0.23, 0.175, 0.19, 24), (v) => { const f = Math.max(0, v.z / 0.19); if (v.y > 0) v.y *= 0.86; if (v.z < 0) v.z *= 0.72; else v.z = 0.19 * (v.z / 0.19) ** 0.52; v.x *= 1 + 0.07 * Math.exp(-(((v.y + 0.06) / 0.07) ** 2)); v.z += 0.045 * f * Math.exp(-((v.x / 0.1) ** 2) - (((v.y + 0.055) / 0.075) ** 2)); });
  S.face = K.patch(head, { cy: -0.02, w: 0.478, h: 0.368 });
  S.head = K.shadeBelow(paintOn(head, CREAM), -0.17, -0.05, 0.84, 0.1);
  S.nose = paintOn(K.ball(0.048, 0.036, 0.03, 12), PINK);
  S.ear = paintOn(K.loft([[0, 0.044, 0.034], [0.06, 0.058, 0.032], [0.14, 0.05, 0.022], [0.185, 0.018, 0.01]], { seg: 10, rings: 6 }), SKIN);
  // neck of unit length, stretched each frame from the shell to the head
  S.neck = paintOn(K.lathe([[0, 0], [0.09, 0.01], [0.11, 0.2], [0.105, 0.45], [0.1, 1]], { seg: 12, smoothing: 1 }), SKIN).rotateX(Math.PI / 2);
  S.foot = K.shadeBelow(paintOn(K.loft([[0, 0.1, 0.125, 0.03], [0.022, 0.128, 0.165, 0.04], [0.075, 0.124, 0.15, 0.034], [0.13, 0.098, 0.105, 0], [0.24, 0.088, 0.088, -0.01]], { seg: heavy ? 16 : 11, rings: 4, capB: false }), SKIN), 0, 0.05, 0.86, 0.1);
  S.tail = paintOn(K.tube([V3(0, -0.02, 0.1), V3(0, -0.125, -0.03), V3(0, -0.085, -0.2), V3(0, 0.1, -0.29)], (v) => 0.085 * Math.sqrt(1 - v * v * 0.985), (v) => 0.07 * Math.sqrt(1 - v * v * 0.985), { seg: 8, rings: 7 }), SKIN);
  return S;
}
// what changes with size: head, feet, depth of the rim, knob; Huge has heavier lips and wears three knobs
const SIZE = { s: { head: 1.16, foot: 1.12, rim: 0.85, knob: 1.15 }, m: { head: 1, foot: 1, rim: 1, knob: 1 }, l: { head: 0.95, foot: 1.06, rim: 1.25, knob: 1.2 }, xl: { head: 0.85, foot: 1.14, rim: 1.5, knob: 1.3 } };
function build({ size = 'm', color = BLUE } = {}) {
  const Z = SIZE[size], xl = size === 'xl', S = shapes(xl, Z.rim, color), M = new K.Model('shellby');
  M.joint('hips'); M.joint('body', 'hips'); M.joint('spin', 'body'); M.joint('shell', 'spin');
  M.joint('crown', 'shell', [0, H + 0.045, 0]); M.joint('knob', 'crown');
  M.joint('neck', 'shell', [0, 0.165, 0.32]); M.joint('head', 'shell', OUT); M.joint('cap', 'head', ON); M.joint('skull', 'head', ON.map((v) => v * 0.6)); M.joint('tail', 'shell', [0, 0.05, -0.45]);
  M.each((s, k) => { M.joint('ear' + k, 'skull', [s * 0.14, -0.06, -0.005], [-0.12, s * 0.2, -s * 0.62]); for (const j of ['foot', 'ankle']) { M.joint(j + 'F' + k, 'hips', [s * 0.3, 0, 0.23], [0, s * 0.28, 0]); M.joint(j + 'B' + k, 'hips', [s * 0.29, 0, -0.215], [0, s * 0.45, 0]); } });
  const inSkull = ON.map((v) => -v * 0.6), at = (dx, dy, dz) => [inSkull[0] + dx, inSkull[1] + dy, inSkull[2] + dz];
  rigid(M, [[S.front, 'shell'], [S.rear, 'shell'], [S.crown, 'crown', { p: [0, -H - 0.045, 0] }], [S.cap, 'cap']], K.mat('#ffffff', { finish: 'gloss' }), { receive: false }); // the thin shadows of the lips on the plates, and of the head on the rim, looked torn
  const side = (s) => { const p = lift(across(90, 0.5 + s * 0.19), 0.045), n = normal(p); return [S.knob, 'crown', { p: [p[0], p[1] - H - 0.045, p[2]], r: [0, 0, -Math.atan2(n.x, n.y)], s: 0.95 }]; };
  rigid(M, [[S.rim, 'shell'], [S.knob, 'knob', { s: Z.knob }], ...(xl ? [side(-1), side(1)] : [])], K.mat(YELLOW, { finish: 'satin' }), { receive: false });
  rigid(M, [[S.head, 'skull', { p: at(0, 0, 0) }], [S.nose, 'skull', { p: at(0, -0.035, 0.234) }], [S.ear, 'earL'], [S.ear, 'earR'], [S.belly, 'shell'], [S.dark, 'shell'], [S.tail, 'tail'], ...['FL', 'FR', 'BL', 'BR'].map((f) => [S.foot, 'foot' + f, null, 'ankle' + f, (x, y) => sstep(0.05, 0.2, y)])], K.mat('#ffffff'));
  rigid(M, [[S.neck, 'neck']], K.mat('#ffffff'), { receive: false });
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'skull', { p: at(0, 0, 0), name: 'face' });
  M.size = { ...Z, low: Math.max(0, 0.002 - S.rim.boundingBox.min.y) }; M.socket('hatTop', 'knob', [0, 0.09, 0]); const R = M.bake(); animate(R, 0); return R;
}

// ---------- movement. One pose for everything; animate() only feeds it numbers.
// out: head (0 its plate shuts the archway, 1 out in front)   feet: 0 drawn in, 1 standing   up: height   ring: the middle plate pressed down, half centimetres
// sq: squash   roll, pitch, yaw: the whole creature   turn, nod, tilt: head   ears: laid back   wag: tail   knob: pressed in   step: gait phase
const STAND = 0.155, PEEK = 0.36, EDGE = 0.56, FEET = [['FL', 0], ['BL', 0.25], ['FR', 0.5], ['BR', 0.75]]; // a rolling amble: hind foot, then the front one on the same side
function pose(M, o) {
  const J = M.rest(), Z = M.size, q = { out: 1, feet: 1, up: 0, sq: 0, roll: 0, pitch: 0, yaw: 0, turn: 0, nod: 0, tilt: 0, look: 0, ring: 0, ears: 0, wag: 0, knob: 0, step: null, face: 'open', ...o }, f = clamp(q.feet, 0, 1), h = Math.max(0, q.out), a1 = sstep(0.1, PEEK, h), free = sstep(0.8, 1, h), way = (x, y, z) => mix(mix(x, y, a1), z, free);
  J.shell.position.y = STAND * q.feet + (1 - f) * Z.low + q.up + (1 - f) * EDGE * Math.abs(S(q.roll)); // rocking on its edge, never through the floor
  J.shell.rotation.set(q.pitch, 0, q.roll); J.spin.rotation.y = q.yaw; K.squash(J.body, q.sq);
  J.crown.position.y -= q.ring * 0.005; J.knob.scale.set(1 + q.knob * 0.3, 1 - q.knob, 1 + q.knob * 0.3);
  // head, in two steps. First the plate tips up like a lid while the head comes out low, under the arch (at PEEK only the face shows); then
  // up and forward to its full size. The plate and the head are small on the way, so that they clear the rim
  J.head.position.set(0, way(IN[1], 0.105, OUT[1]) - 0.03 * S(a1 * Math.PI), mix(IN[2], OUT[2] + (Z.head > 1 ? 0.04 : 0), h)); J.head.rotation.set(way(BOW, 0.1, q.nod - 0.12), q.turn * free, q.tilt * free);
  J.head.scale.setScalar(mix(1, Z.head, free)); J.cap.scale.setScalar(mix(mix(1, 0.55, sstep(0, 0.12, h)), 0.7, free)); J.cap.position.multiplyScalar(way(1, 0.54, 1)); J.cap.position.y -= 0.036 * free; J.cap.position.z -= 0.018 * free; J.cap.rotation.x = -0.5 * free;
  J.skull.scale.setScalar(mix(mix(0.04, 0.75, sstep(0.16, PEEK, h)), 1.3, free)); J.skull.rotation.y = q.look;
  for (const k of 'LR') { J['ear' + k].scale.setScalar(mix(0.05, 1, sstep(0.82, 1, h))); J['ear' + k].rotation.x -= 0.9 * q.ears; }
  const d = J.head.position.clone().sub(J.neck.position), k = mix(0.05, Math.min(1, Z.head), sstep(0.25, 0.6, h)); J.neck.rotation.x = -Math.atan2(d.y, d.z); J.neck.scale.set(k, k, d.length()); if (h < 0.27) J.neck.scale.setScalar(1e-4);
  const tail = sstep(0.8, 1, f); J.tail.scale.setScalar(tail < 0.6 ? 1e-4 : tail); J.tail.scale.y *= 1 - 0.35 * Math.max(0, Z.rim - 1); J.tail.rotation.set(tail - 1, q.wag, 0); J.tail.position.add(V3(0, -0.25 * tail * (1 - tail) - 0.035 * (Z.rim - 1), 0.2 * (1 - tail))); // drawn in under the rim, not through it
  // drawn in, the feet fold up into the hollow under the belly; walking, a foot on the ground moves back at an even speed and swings forward in
  // the air. The ankle leans in under the rim, makes only a third of each step,
  // so that the leg bends and never shows outside the rim, and always reaches up into the belly
  for (const [n, ph] of FEET) {
    const b = J['foot' + n], a = J['ankle' + n], p = b.position; p.x *= mix(0.6, 1, f); p.z *= mix(0.6, 1, f); p.y = mix(0.02, 0, f) + Math.max(0, q.up) * mix(1, 0.7, f); b.scale.setScalar(f < 0.01 ? 1e-4 : mix(0.2, Z.foot, f));
    b.scale.y = Math.min(b.scale.y, 0.96); a.scale.copy(b.scale).min(V3(0.92, 0.85, 0.92)); a.position.set(p.x * mix(1, 0.84, f), Math.max(p.y, J.shell.position.y * J.body.scale.y + (n[0] === 'F' ? 0.085 : 0.045) - 0.24 * a.scale.y), p.z * mix(1, 0.86, f)); if (f < 0.01) p.copy(a.position);
    if (q.step != null) { const u = (q.step + ph) % 1, w = (u * 2) % 1, on = u < 0.5, z = (on ? 1 - 2 * w : -Math.cos(w * Math.PI)) * STRIDE, y = on ? 0 : S(w * Math.PI) * 0.045; p.z += z; p.y += y; a.position.z += z / 3; a.position.y += y / 3; if (!on) b.rotation.x = 0.15 * S(w * K.TAU); }
  }
  const m = face(q.face); if (M.face.material.map !== m) M.face.material.map = m; M.face.visible = h > 0.04; return J;
}
const STRIDE = 0.13, PACE = 3.08, // half a step in metres, and walk cycles a second
  S = Math.sin, seg = (u, a, b) => sstep(a, b, u), blink = (t) => (t % 3.3 < 0.12 ? 'shut' : 'open');
const over = (t, f = 15) => (t <= 0 ? 0 : 1 - Math.exp(-t * 7) * Math.cos(t * f)); // 0 to 1 with a small overshoot
// coming out again, u seconds after it starts: feet push up, then the head pops out
const emerge = (u) => ({ feet: over(u, 13), out: Math.max(0, over(u - 0.1, 13)), ears: 1 - over(u - 0.32, 18), ring: 2 * S(u * 25) * Math.exp(-u * 6) });
const lean = (M, x, z) => { M.J.body.rotation.set(x, 0, z); M.J.body.position.y = (0.54 + 0.06 * M.size.rim) * M.J.body.scale.x * S(Math.min(0.5, Math.hypot(x, z))); }; // tip the shut shell, standing on its edge
const SHUT = { out: 0, feet: 0, face: 'shut' };
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model;
  if (anim === 'walk') {
    const p = t * PACE, a = p * K.TAU, b = Math.cos(a * 2 - 0.5);
    pose(M, { step: p, up: 0.012 + 0.014 * b, sq: -0.025 * b, roll: 0.06 * S(a), pitch: 0.025 * S(a * 2), nod: 0.07 * S(a * 2 - 0.9), tilt: -0.05 * S(a - 0.5), turn: 0.16 * S(t * 1.3), ears: 0.12 + 0.12 * S(a * 2 - 1.6), ring: 0.9 * S(a * 2 - 1), wag: 0.45 * S(a - 0.8), face: blink(t) });
  } else if (anim === 'tuck') { // startled: a jump, then head and feet snap in, the shell drops with a clack and rocks; later he comes out again
    const u = t % 3, gasp = seg(u, 0.05, 0.17) * (1 - seg(u, 0.36, 0.46)), hit = u - 0.46, j = hit > 0 ? K.jelly(hit, 4, 6) : 0;
    if (u < 2.2) pose(M, { out: 1 + 0.1 * gasp - 1.1 * seg(u, 0.27, 0.42), feet: 1 - seg(u, 0.32, 0.44), up: gasp * 0.12, sq: -gasp * 0.1 + j * 0.16, nod: -0.1 * gasp, ears: -0.3 * gasp, ring: hit > 0 ? 3 * S(hit * 24) * Math.exp(-hit * 8) : 0, roll: hit > 0 ? S(hit * 26) * 0.06 * Math.exp(-hit * 5) : 0, knob: Math.max(0, j) * 0.4, wag: gasp * 0.3, face: 'wide' });
    else pose(M, { ...emerge(u - 2.2), face: u < 2.45 ? 'shut' : 'happy' });
  } else if (anim === 'peek') { // shut; a rattle, the head plate tips up like a lid, two eyes look both ways, and clack
    const u = t % 3.6, up = seg(u, 0.7, 1.0) - seg(u, 2.9, 2.98), look = -seg(u, 1.3, 1.42) + 2 * seg(u, 1.95, 2.12) - seg(u, 2.65, 2.8), wob = u < 0.65 ? S(u * 42) * 0.045 * S(u / 0.65 * Math.PI) : 0, hit = u - 2.98, j = hit > 0 ? K.jelly(hit, 5, 8) : 0;
    pose(M, { ...SHUT, out: PEEK * up, look: look * 0.2, ring: hit > 0 ? 2.5 * S(hit * 26) * Math.exp(-hit * 9) : 0, roll: wob, sq: j * 0.1 - 0.03 * up, knob: Math.max(0, j) * 0.3, face: look < -0.5 ? 'left' : look > 0.5 ? 'right' : u > 1.1 && u < 1.22 ? 'shut' : 'open' });
  } else if (anim === 'spin') { // sliding along: a steady spin with a slight lean that runs round the shell
    const a = t * 8; pose(M, { ...SHUT, yaw: -t * 16, up: 0.012 + 0.012 * S(t * 13) }); lean(M, S(a) * 0.035, Math.cos(a) * 0.035);
  } else if (anim === 'slide') { // the kick: knocked flat, away spinning, a bump against something, then it runs down and rattles to a stop
    const u = t % 3.4, V = 6 * K.TAU / 2.3, a = u < 0.1 ? 0 : u < 2 ? V * (u - 0.1) : V * (1.9 + Math.min(u - 2, 0.8) - Math.min(u - 2, 0.8) ** 2 / 1.6), on = seg(u, 0.08, 0.16) * (1 - seg(u, 1.9, 2.75)), k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 4, 7), c = u > 1.2 ? K.jelly(u - 1.2, 5, 8) : 0, r = u > 2.5 ? S((u - 2.5) * 30) * 0.07 * Math.exp(-(u - 2.5) * 5) : 0;
    const hop = (x, d, h) => { const w = clamp((u - x) / d, 0, 1); return 4 * w * (1 - w) * h; };
    pose(M, { ...SHUT, yaw: -a, up: hop(0.08, 0.28, 0.09) + hop(1.2, 0.24, 0.07), sq: 0.2 * k + 0.16 * c, ring: 2 * c }); lean(M, -0.22 * k * (u < 0.6 ? 1 : 0) + on * S(u * 9) * 0.04 - 0.14 * c, on * Math.cos(u * 9) * 0.04 + r);
  } else if (anim === 'stomped') { // Pip lands: straight down and shut, squashed flat, then it rings. It opens again at 2 s only so the gallery can loop
    const u = t % 2.8, hit = u - 0.2, press = seg(u, 0.12, 0.18), j = hit < 0 ? press : K.jelly(hit, 3.2, 4.5);
    if (u < 2) pose(M, { out: 1 - seg(u, 0.07, 0.17), feet: 1 - seg(u, 0.1, 0.17), sq: 0.42 * j, knob: 0.6 * Math.max(0, j), ring: 3.5 * j, roll: hit > 0 ? S(hit * 20) * 0.06 * Math.exp(-hit * 3.5) : 0, ears: seg(u, 0.05, 0.1), face: 'wide' });
    else pose(M, { ...emerge(u - 2), face: u < 2.2 ? 'shut' : 'open' });
  } else if (anim === 'bounced' || anim === 'shell') { // already shut: landed on, or just waiting with a shiver now and then
    const b = anim === 'bounced', u = t % (b ? 1.6 : 2.4), j = b ? (u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 3, 4.2)) : 0, r = clamp((u - 1.2) / 0.6, 0, 1);
    pose(M, { ...SHUT, sq: j * 0.36 + (b ? 0 : 0.012 * S(t * K.TAU / 2.4)), knob: 0.6 * Math.max(0, j), ring: 3.5 * j, roll: b ? 0 : S(u * 34) * 0.04 * S(r * Math.PI) });
  } else { // looks about, wagging; then a tickle in the nose, and a sneeze that throws his head down and rattles the plate
    const u = t % 5.6, look = seg(u, 0.7, 0.95) - 2 * seg(u, 1.7, 2) + seg(u, 2.6, 2.85), tickle = seg(u, 3.1, 3.9) * (1 - seg(u, 3.95, 4.02)), z = u - 4.0, jerk = seg(z, 0, 0.07) * (1 - seg(z, 0.3, 0.55)), ring = z > 0 ? S(z * 24) * Math.exp(-z * 5) : 0, br = S(t * K.TAU / 1.4);
    pose(M, { up: 0.006 * br * (1 - tickle), sq: 0.014 * br - 0.05 * tickle + (z > 0 ? 0.09 * K.jelly(z - 0.05, 4, 6) : 0), turn: look * 0.34, tilt: look * 0.09, nod: 0.02 * br - 0.12 * tickle + 0.04 * S(u * 30) * tickle + 0.35 * jerk, out: 1 + 0.06 * tickle - 0.05 * jerk, ears: -0.25 * tickle + 0.8 * jerk, ring: -1.5 * tickle + 3 * ring,
      wag: 0.3 * S(t * 7) * (0.35 + 0.65 * Math.abs(look)) + (u > 4.6 ? 0.3 * S(u * 15) * (1 - seg(u, 5, 5.5)) : 0), face: tickle > 0.45 || (z > -0.05 && z < 0.35) ? 'shut' : z >= 0.35 && z < 1.1 ? 'happy' : look > 0.6 ? 'right' : look < -0.6 ? 'left' : blink(t) });
  }
}

const SHELL = [{ type: 'cylinder', size: [0.55, 0.1], note: 'rim: touch it and the shell is kicked away' }, { type: 'cylinder', size: [0.52, 0.28], pos: [0, 0.1, 0], bouncy: true, note: 'dome' }, { type: 'cylinder', size: [0.36, 0.2], pos: [0, 0.38, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.12, 0.12], pos: [0, 0.58, 0], bouncy: true, note: 'knob' }];
export default {
  id: 'enemy_shell', label: 'Shellby', family: 'Enemies',
  blurb: 'A small armadillo under three broad blue plates, with a yellow rim that swoops up over his neck. The plate on his head shuts the opening when he pulls in: a closed dome to kick.',
  build, animate, anims: ['idle', 'walk', 'tuck', 'peek', 'spin', 'slide', 'stomped', 'bounced'],
  views: [{ label: 'Walking', anims: ['idle', 'walk', 'tuck', 'stomped'] }, { label: 'Shell', build, animate, anims: ['shell', 'peek', 'spin', 'slide', 'bounced'], hitbox: SHELL }],
  hitbox: [{ type: 'box', size: [0.84, 0.155, 0.86], pos: [0, 0, 0], note: 'feet' }, { type: 'cylinder', size: [0.55, 0.1], pos: [0, 0.155, 0], note: 'rim' }, { type: 'sphere', size: [0.27], pos: [0, 0.37, 0.76], bouncy: true, note: 'head' }, { type: 'cylinder', size: [0.52, 0.28], pos: [0, 0.255, 0], bouncy: true, note: 'dome' }, { type: 'cylinder', size: [0.36, 0.2], pos: [0, 0.535, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.12, 0.12], pos: [0, 0.735, 0], bouncy: true, note: 'knob' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Shellby', note: 'A bigger head and feet, a slim rim.' }, l: { scale: 1.6, label: 'Big Shellby', note: 'A deeper rim, a bigger knob.' }, xl: { scale: 2.5, label: 'Huge Shellby', note: 'Heavier plate edges, a massive rim, a smaller head and three knobs.' } },
  variants: [{ label: 'Blue', opts: {} }, { label: 'Grape', opts: { color: '#9a62ea' } }, { label: 'Tangerine', opts: { color: '#ff8436' } }, { label: 'Raspberry', opts: { color: '#f0508c' } }],
  bounce: 'Head and feet snap in, the shell drops on its rim and squashes, the middle plate rings, and the knob is pushed in.',
  notes: 'Main colours: shell (opts.color; lips and inside follow it), yellow (rim, knob), cream (skin; feet, ears and tail follow it), eye ink, pink (cheeks, nose). Joints: hips, body (squash), spin, shell, crown (the middle plate), knob, neck, head, cap (the head plate), skull (all the rest of the head), earL, earR, tail, footFL, footFR, footBL, footBR and an ankle for each (ankleFL ...). Socket hatTop. Kicked: play "slide" for the kick, or loop "spin" while it moves. Swap to the Shell hitbox once it is shut. "walk" at normal speed covers 1.6 m a second at medium size (0.52 m a cycle, 3.08 cycles a second); Tiny 0.96, Big 2.56, Huge 4.0, so scale the playback to the patrol speed. "stomped" and "tuck" reopen only so the gallery can loop.',
};
