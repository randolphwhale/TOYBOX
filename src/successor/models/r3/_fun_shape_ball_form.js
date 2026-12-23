// Pip himself curled up into a ball, and changing into it: views 1 and 2 of fun_shape_ball.js.
// He is exactly as plain as standing Pip: pip.js's own flat colours and two-tone shading, one colour per part, nothing painted but his face.
// The floor touches only the sphere BALL_R. He rolls about his own X axis, so a part at the side may stand out a little without ever
// touching the floor (its distance to that AXIS counts); clear() holds every point to it. The bobble presses flat: pressStubs().
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep } = K, RAD = Math.PI / 180;
export const BALL_R = 0.55; // the radius the game rolls with (systems/shapeshift.js)
const TILT = 19 * RAD; // his head is tipped back in the ball, so that at rest (roll = 0) he looks up and ahead
// pip.js COL, his main colours, unchanged; white and ink are the ones he paints his stripe and face with
const C = { skin: '#ffcf9e', nose: '#ff9f86', hat: '#1fc4b2', white: '#fffaf0', cuff: '#12978a', pom: '#ffd23f', shirt: '#ff8a3d', shorts: '#3a4db0', scarf: '#ee414a', mitten: '#ffdf55', boot: '#95522d', sole: '#5a3018', hair: '#8a4820', ink: '#15152a', cheek: '#ff9a8a' };

// ---------- one 512 x 256 picture: his face on top, and a flat square of each colour below
const NAMES = Object.keys(C), FACE = { s: 0.41, w: 0.98, y0: -0.3, y1: 0.24, h: 224 }; // 1 face unit = s metres; the picture covers w by (y0..y1) metres
const swatch = (n) => [(NAMES.indexOf(n) + 0.5) / 16, 16 / 256];
let ART = null;
const art = () => ART ??= [0, 1].map((shut) => { const t = K.paint(512, 256, (g) => {
  g.fillStyle = C.skin; g.fillRect(0, 0, 512, 256); NAMES.forEach((n, i) => { g.fillStyle = C[n]; g.fillRect(i * 32, 224, 32, 32); });
  g.save(); g.beginPath(); g.rect(0, 0, 512, FACE.h); g.clip();
  const sx = 512 / FACE.w * FACE.s, sy = FACE.h / (FACE.y1 - FACE.y0) * FACE.s; g.setTransform(sx, 0, 0, -sy, 256, FACE.h + FACE.y0 / FACE.s * sy); g.lineCap = 'round';
  for (const s of [-1, 1]) { // pip.js's own face, number for number
    K.oval(g, s * 0.62, -0.27, 0.165, 0.12, C.cheek); g.save(); g.translate(s * 0.335, 0.08);
    if (shut) K.line(g, [[-0.15, -0.02], [0, -0.14, 0.15, -0.02]], C.ink, 0.055);
    else { K.oval(g, 0, 0, 0.205, 0.295, '#ffffff'); K.oval(g, -s * 0.012, -0.012, 0.13, 0.19, C.ink); K.oval(g, -s * 0.012 + 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
    g.restore();
  }
  K.oval(g, 0, -0.485, 0.155, 0.052, C.ink); g.restore();
}); t.wrapS = K.THREE.ClampToEdgeWrapping; return t; });

// ---------- shapes that lie on a ball. Directions are latitude and longitude in degrees: longitude 0 is his front, 90 his left hand side (+X)
const dir = (la, lo) => V3(Math.cos(la * RAD) * Math.sin(lo * RAD), Math.sin(la * RAD), Math.cos(la * RAD) * Math.cos(lo * RAD));
// a grid of points -> smooth geometry facing away from `mid`. col(i, j) = colour name of a cell, or uv(point) for the face
function net(cols, rows, pt, col, { mid = V3(), uv = null, deg = 180 } = {}) {
  const P = [], U = [], a = V3(), b = V3(), c = V3();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]; for (let t of [[0, 1, 2], [0, 2, 3]]) {
    a.copy(q[t[0]]); b.copy(q[t[1]]).sub(a); c.copy(q[t[2]]).sub(a); if (b.cross(c).lengthSq() < 1e-13) continue; // no area: poles
    if (b.dot(a.add(q[t[1]]).add(q[t[2]]).divideScalar(3).sub(mid)) < 0) t = [t[0], t[2], t[1]];
    for (const k of t) { P.push(q[k].x, q[k].y, q[k].z); U.push(...(uv ? uv(q[k], i) : swatch(typeof col === 'string' ? col : col(i, j)))); }
  } }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(U, 2)); return K.crease(g, deg);
}
const plain = (g, n) => { const u = g.attributes.uv, s = swatch(n); for (let i = 0; i < u.count; i++) u.setXY(i, ...s); return g; };
// a band round the pole through rows [latitude, radius], bottom up
const band = (col, rows, seg, o = {}) => net(seg, rows.length - 1, (i, j) => dir(rows[j][0], (i % seg) / seg * 360).multiplyScalar(rows[j][1]), (i, j) => (Array.isArray(col) ? col[j] : col), o);
// a rounded roll round the pole: half an oval in section, like his own cuff and scarf
const roll = (n, la, half, r0, r1, at = [0, 0.17, 0.5, 0.83, 1]) => band(n, at.map((k) => { const a = k * Math.PI; return [la - half * Math.cos(a), r0 + (r1 - r0) * Math.sqrt(Math.max(0, Math.sin(a)))]; }), SEG);
// a strap laid along a path on the ball: arms, legs, scarf tails, locks. w(v) half width in metres, h(v) 0..1 of the height between base and top
const PILLOW = [[-1, 0], [-0.72, 0.7], [0, 1], [0.72, 0.7], [1, 0]], FLAT = [[-1, 0], [-0.96, 1], [0.96, 1], [1, 0]];
function strap(col, pts, { w, h = () => 1, base = 0.49, top = 0.55, n = 5, prof = PILLOW, deg = 180, cap = false }) {
  const c = new K.THREE.CatmullRomCurve3(pts.map(([la, lo]) => dir(la, lo)), false, 'centripetal'), F = [];
  for (let j = 0; j <= n; j++) { const v = j / n, p = c.getPoint(v).normalize(); F.push([p, c.getTangent(v).cross(p).normalize(), w(v), h(v)]); }
  if (cap) { F.push([...F[n].slice(0, 3), 0]); n++; } // closes the open end
  return net(prof.length - 1, n, (i, j) => { const [p, s, wj, hj] = F[j], [x, y] = prof[i], a = x * wj / top; return p.clone().multiplyScalar(Math.cos(a)).addScaledVector(s, Math.sin(a)).multiplyScalar(mix(base, top, y * hj)); }, (i, j) => (Array.isArray(col) ? col[Math.min(j, col.length - 1)] : col), { deg, mid: cap ? c.getPoint(0.5).normalize().multiplyScalar(base) : V3() });
}
// the place `out` metres above the ball's middle at (la, lo): local Y points to `up` (degrees from north), local Z outward
function stand(g, [la, lo], up, r) { const z = dir(la, lo), y = V3(0, 1, 0).addScaledVector(z, -z.y).normalize().applyAxisAngle(z, up * RAD), m = new K.THREE.Matrix4().makeBasis(y.clone().cross(z), y, z); m.setPosition(z.multiplyScalar(r)); return g.applyMatrix4(m); }
// leave out what lies wholly inside him
const cull = (g) => { const p = g.attributes.position, x = g.index.array, k = []; const v = [V3(), V3(), V3()], n = V3(); for (let i = 0; i < x.length; i += 3) { v.forEach((q, j) => q.fromBufferAttribute(p, x[i + j])); const far = Math.max(...v.map((q) => q.length())); n.copy(v[1]).sub(v[0]).cross(v[2].clone().sub(v[0])).normalize(); if (far > (n.dot(v[0]) < -0.1 ? 0.519 : 0.508)) k.push(x[i], x[i + 1], x[i + 2]); } g.setIndex(k); return K.weld(g); };
const both = (g) => K.merge([g, K.mirrorX(g)]);
const clear = (g, r = BALL_R + 0.001) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getY(i), p.getZ(i)); if (d > r) p.setXYZ(i, p.getX(i), p.getY(i) * r / d, p.getZ(i) * r / d); } return g; };

// ---------- his head, in its own frame (the pole is the bobble), tipped back by TILT
const SEG = 28, R = 0.514;
function headParts() {
  const L = [], rows = [-36, -21, -5, 11, 27];
  // skin all the way round; the picture is laid on the front half
  L.push(net(SEG, rows.length - 1, (i, j) => dir(rows[j], (i % SEG) / SEG * 360 - 180).multiplyScalar(R), null, { uv: (p, i) => i < SEG / 4 || i >= SEG * 0.75 ? swatch('skin') : [clamp(p.x / FACE.w + 0.5, 0.004, 0.996), 1 - (1 - clamp((p.y - FACE.y0) / (FACE.y1 - FACE.y0), 0.01, 0.99)) * FACE.h / 256] }));
  L.push(K.place(plain(K.ball(0.06, 0.051, 0.05, 9), 'nose'), { p: dir(-5, 0).multiplyScalar(0.51).toArray() }));
  L.push(both(K.place(plain(K.ball(0.045, 0.088, 0.07, 8), 'skin'), { p: [0.523, -0.015, -0.015] })));
  // hair as on Pip: one round mass behind that tucks into the scarf, its front edge running down behind the ear; a sideburn; the fringe
  const lon = [80, 80.5, 90, 104, 119, 134, 148, 164, 180, 196, 212, 226, 241, 256, 270, 279.5, 280], low = [14, 14, 0, -14, -22, -24, -24, -24, -24, -24, -24, -24, -22, -14, 0, 14, 14], hs = lon.length - 1;
  const near = (d) => sstep(-14, 4, Math.asin(d.clone().applyAxisAngle(V3(1, 0, 0), 6 * RAD - TILT).y) / RAD); // 0 at the scarf (and `d.y` does the same at the hat), so that it slips under with a clean edge
  L.push(net(hs, 7, (i, j) => { const d = dir(mix(low[i], 30, [0, 0.02, 0.18, 0.34, 0.5, 0.66, 0.82, 1][j]), lon[i]); return d.multiplyScalar(j === 0 || i === 0 || i === hs ? 0.505 : mix(0.524, 0.537, near(d) * sstep(21, 9, Math.asin(d.y) / RAD))); }, 'hair'));
  const lock = (pts, w) => strap('hair', pts, { w: (v) => w * Math.sqrt(1 - v * v) + 1e-4, h: (v) => 1 - v * 0.4, base: 0.49, top: 0.533, n: 4 });
  L.push(both(lock([[25, 66], [13, 69], [0, 71]], 0.06)), lock([[24.5, 17], [20, 5], [16.5, -13]], 0.055));
  // hat: a smooth dome with his one white stripe, and the smooth rolled cuff standing proud of both
  L.push(band(['hat', 'white', 'hat', 'hat', 'hat'], [[37, 0.52], [42, 0.529], [51, 0.537], [63, 0.543], [76, 0.547], [90, 0.548]], SEG));
  L.push(roll('cuff', 30.5, 10, 0.495, 0.5505));
  return L.map((g) => K.place(g, { r: [-TILT, 0, 0] }));
}
// ---------- his body. Toes up in front, soles out, his hands holding the boots from outside, the yellow button between them
const foot = (w, l) => (a) => { const x = Math.sin(a), y = Math.cos(a); return 1 / Math.hypot(x / (w * (1 + 0.1 * y)), y / l); };
// a rounded slab standing on the ball: rows [share of the outline, height]
const slab = (n, out, rows, seg) => net(seg, rows.length - 1, (i, j) => { const a = (i % seg) / seg * TAU, [q, z] = rows[j], r = out(a) * q; return V3(Math.sin(a) * r, Math.cos(a) * r, z - r * r * 0.62); }, n, { mid: V3(0, 0, -0.1), deg: 50 });
function bodyParts() {
  const L = [], one = (g) => L.push(g), two = (g) => L.push(both(g));
  // the seat of his shorts and both legs, one shape: its edge rises to each boot
  const edge = (i) => { const lo = Math.abs(((i % SEG) / SEG * 360 + 180) % 360 - 180); return lo < 60 ? -54 + 17 * sstep(60, 30, lo) - 7 * sstep(22, 0, lo) : -54; };
  one(net(SEG, 4, (i, j) => dir([-90, -74, (edge(i) - 74) / 2, edge(i) - 2.5, edge(i)][j], (i % SEG) / SEG * 360).multiplyScalar([0.55, 0.55, 0.55, 0.549, 0.522][j]), 'shorts', { deg: 60 }));
  one(net(SEG, 2, (i, j) => dir([edge(i) - 2, (edge(i) - 14) / 2, -18 + 6 * Math.cos(i / SEG * TAU)][j], (i % SEG) / SEG * 360).multiplyScalar([0.528, 0.532, 0.512][j]), 'shirt'));
  one(K.place(roll('scarf', -21, 7.5, 0.495, 0.547), { r: [-6 * RAD, 0, 0] }));
  one(strap(['scarf', 'scarf', 'pom', 'scarf'], [[-26, 174], [-42, 172], [-56, 168]], { w: (v) => mix(0.055, 0.08, v), prof: FLAT, base: 0.5, top: 0.55, n: 4, deg: 40, cap: true }));
  one(strap(['scarf', 'scarf', 'pom', 'scarf'], [[-26, 187], [-38, 192], [-49, 197]], { w: (v) => mix(0.055, 0.08, v), prof: FLAT, base: 0.5, top: 0.543, n: 4, deg: 40, cap: true }));
  one(stand(plain(K.ball(0.055, 0.055, 0.022, 10), 'pom'), [-33, 0], 0, 0.528));
  const at = [-31, 24];
  two(stand(slab('boot', foot(0.135, 0.195), [[0.97, -0.1], [1, -0.008], [0.7, 0.015]], 16), at, -9, 0.549));
  two(stand(slab('sole', foot(0.104, 0.16), [[1, -0.01], [0.95, 0.024], [0, 0.024]], 16), at, -9, 0.549));
  two(strap('shirt', [[-24, 140], [-32, 112], [-31, 84], [-25, 56]], { w: (v) => mix(0.075, 0.085, v), h: (v) => sstep(-0.5, 0.5, v), base: 0.49, top: 0.568, n: 6 }));
  // mitten: his own, a rounded hand, a round thumb and the ring at the wrist
  const m = [K.loft([[-0.1, 0.078, 0.06], [-0.045, 0.112, 0.08], [0.03, 0.126, 0.09], [0.1, 0.108, 0.078], [0.148, 0.062, 0.048], [0.162, 0.008, 0.008]], { seg: 12, capA: false }), K.place(K.ball(0.046, 0.074, 0.046, 8), { p: [0.108, 0.045, 0.04], r: [0, 0, -0.3] }), K.place(K.ball(0.098, 0.036, 0.078, 10), { p: [0, -0.1, 0] })];
  two(stand(plain(K.merge(m), 'mitten'), [-28, 50], 82, 0.515));
  return L;
}

const POM_R = 0.155, POM_C = 0.09;
const pomGeo = () => plain(K.ball(POM_R, POM_R, POM_R, 12), 'pom');
// joints: move (gallery path) > squash (at the floor) > roll (the ball's centre) > bobble
export function ballModel() {
  const M = new K.Model('shapeForm'); M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, BALL_R, 0]);
  const m = K.mat('#ffffff', { finish: 'crisp', map: art()[0], unique: true }); m.shadowSide = K.THREE.FrontSide;
  M.add(clear(cull(K.merge([...headParts(), ...bodyParts()]))), m, 'roll', { name: 'ballBody', receive: false });
  M.joint('bobble', 'roll', [0, Math.cos(TILT) * BALL_R * 0.97, -Math.sin(TILT) * BALL_R * 0.97], [-TILT, 0, 0]);
  M.add(pomGeo(), m, 'bobble', { p: [0, POM_C, 0], name: 'bobbleMesh', receive: false });
  return M;
}
// The bobble is soft: it presses flat where the ball meets the floor. Call after setting roll.rotation.x. soft 0..1 presses it a little more (landings)
export function pressStubs(J, roll, soft = 0) {
  const down = -Math.cos(roll - TILT), side = Math.sqrt(Math.max(0, 1 - down * down)); let k = 1;
  if (down > 0) while (k > 0.06 && (BALL_R * 0.97 + POM_C * k) * down + Math.hypot(POM_R * k * down, POM_R * side) > BALL_R + 0.003) k -= 0.02;
  k *= 1 - soft; J.bobble.scale.set(1 + (1 - k) * 0.25, k, 1 + (1 - k) * 0.25);
}
export const eyes = (g, shut) => g.traverse((o) => { if (o.name === 'ballBody') o.material.map = art()[shut]; });
const blinkAt = (t) => (t % 3.7 > 2.9 && t % 3.7 < 3.02 ? 1 : 0);
// Squash after a landing: s = seconds since it touched down, k = how hard (0..1). Returns the amount for K.squash; it rings out in about half a second
export const landing = (s, k = 1) => (s < 0 || s > 0.7 ? 0 : 0.24 * k * Math.exp(-s * 7) * Math.cos(s * 20));
export function animateBall(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll' || anim === 'bounce') { // round a circle: the turn of the ball is the distance travelled divided by its radius
    const path = 0.6, d = (anim === 'roll' ? 2.6 : 1.5) * t, a = d / path, u = t % 0.95, up = clamp((u - 0.12) / 0.68, 0, 1); let k = 0;
    if (anim === 'bounce') { J.move.position.y = 4 * up * (1 - up) * 0.75; k = u < 0.12 ? 0.24 * Math.sin((0.45 + 0.55 * u / 0.12) * Math.PI) : u > 0.8 ? 0.24 * Math.sin((u - 0.8) / 0.15 * 0.45 * Math.PI) : -0.12 * sstep(0.12, 0.17, u) * (1 - sstep(0.2, 0.45, u)); K.squash(J.squash, k); }
    J.move.position.x = -Math.cos(a) * path; J.move.position.z = Math.sin(a) * path; J.move.rotation.y = a; J.roll.rotation.x = d / BALL_R; pressStubs(J, up > 0 && up < 1 ? TILT : J.roll.rotation.x); eyes(g, anim === 'bounce' && k > 0.1 ? 1 : 0); return;
  }
  const b = K.wave(t, 0.36), sway = K.wave(t, 0.18) * 0.07; // breathing, and a slow rock that rolls rather than slides
  K.squash(J.squash, b * 0.014 + 0.01); J.move.position.z = sway * BALL_R; J.roll.rotation.x = sway; pressStubs(J, sway, b * 0.03); eyes(g, blinkAt(t));
}

// ---------- changing. He hops, tucks into a somersault and lands as a ball. He folds with his own joints until he has the ball's outline; the
// models are swapped in ONE frame (SWAP seconds after take-off), never both at once: just then the hat's top faces forward, the turn is at its
// fastest and both are squashed to one size. Changing back is the same film run backwards: a back flip that ends on his feet.
export function buildChange() {
  const M = ballModel(), pip = makePip(), P = pip.joints; M.joint('pipTurn'); M.joint('pip', 'pipTurn'); M.J.pip.add(pip.root);
  const scarf = P.spine.children.find((o) => o.isMesh && !o.isSkinnedMesh && o.material.color.getHexString() === 'ee414a'), tails = pip.rig.tails.map((b) => b[0]);
  Object.assign(M.root.userData, { pip, scarf, pom: P.pom.position.clone(), hat: pip.rig.G.hat.position.clone(), tails, tail0: tails.map((b) => b.position.clone()) }); return M.root;
}
const PIV = 0.9; // standing, he turns about this height
export const HOP = 0.56, SWAP = 0.2;
const eased = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// f: 0 = standing Pip, 1 = folded into the ball's outline. Leaves the middle of the ball he will be at J.pip's origin
const _h = V3();
export function fold(g, f, t, dt) {
  const u = g.userData, pip = u.pip, P = pip.joints, D = pip.D, J = u.model.J, to = (o, k, v) => { o[k] = mix(o[k], v, f); }, k = mix(1, 0.9, f), sink = 0.24 * f, curl = 0.42;
  pip.pose(0.5 + t * 0.4, 'stand', dt); // t stays clear of his blink
  const wide = mix(1, 1.16, f); P.hips.scale.set(wide, k, wide); to(P.hips.rotation, 'x', -curl); to(P.spine.rotation, 'x', 0); P.head.position.y = D.neck - D.hip - 0.02 - sink; P.head.scale.set(1 / wide, 1 / k, 1 / wide);
  to(P.head.rotation, 'x', curl - TILT); to(P.head.rotation, 'y', 0); to(P.head.rotation, 'z', 0);
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    P['leg' + n].scale.setScalar(mix(1, 0.78, f)); P['arm' + n].scale.setScalar(1 / wide);
    to(P['leg' + n].rotation, 'x', -2.0); to(P['leg' + n].rotation, 'z', 0); to(P['shin' + n].rotation, 'x', 0.75); to(P['foot' + n].rotation, 'x', -0.35);
    to(P['arm' + n].rotation, 'x', -0.9); to(P['arm' + n].rotation, 'z', s * 0.3); to(P['fore' + n].rotation, 'x', -0.6);
  }
  const hat = pip.rig.G.hat, m = (a, b) => mix(a, b, f); const cuff = hat.children[1]; hat.position.set(0, m(u.hat.y, 0.235), m(u.hat.z, 0)); hat.rotation.x = -0.17 * (1 - f); hat.scale.set(m(1, 0.95), m(1, 0.62), m(1, 0.95)); cuff.scale.y = 1 / hat.scale.y; cuff.position.y = -0.053 * f - 0.0486 * (cuff.scale.y - 1); // only the dome flattens
  P.pom.position.set(0, m(u.pom.y, D.head + 0.47), m(u.pom.z, 0)); P.pom.scale.setScalar(m(1, 0.92));
  // his scarf slips out over his cheeks as the head goes down, and is the ball's red belt; it is never inside him
  const ny = D.neck - D.hip - 0.035, y = m(ny, ny - 0.095), w = m(1, 1.72); u.scarf.scale.set(w, m(1, 1.35), w); u.scarf.position.y = y - ny * u.scarf.scale.y; u.tails.forEach((b, i) => { b.position.set(u.tail0[i].x, y, u.tail0[i].z * w); b.scale.setScalar(m(1, 0.62)); pip.rig.tails[i].forEach((q, j) => to(q.rotation, 'x', j ? 0 : 0.12)); });
  J.pip.position.set(0, 0, 0); J.pip.updateMatrixWorld(true); pip.rig.G.H.getWorldPosition(_h); J.pip.worldToLocal(_h); J.pip.position.set(0, -mix(PIV, _h.y - 0.12, f), -_h.z * f);
}
// s seconds after take-off (0..HOP). Both models get this one turn, height and size
const SQ = [0.92, 0.8]; // width and height of folded Pip that give the ball's outline
export function morph(g, s, t, dt) {
  const J = g.userData.model.J, ball = s >= SWAP, hat = 98 * RAD, a = clamp((s - 0.02) / (SWAP - 0.02), 0, 1), b = clamp((s - SWAP) / (HOP - 0.01 - SWAP), 0, 1), x = clamp(s / HOP, 0, 1);
  const spin = ball ? TAU - (TAU - hat) * Math.pow(1 - b, 1.55) : hat * a * a, C = mix(PIV, BALL_R, eased(s / 0.34)) + 4 * x * (1 - x) * 0.62;
  J.move.visible = ball; J.pipTurn.visible = !ball; eyes(g, 0);
  if (ball) { const q = 0.06 * Math.exp(-(s - SWAP) * 14); J.move.position.y = C - BALL_R; J.roll.rotation.x = spin; J.roll.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5); pressStubs(J, TILT); return; }
  fold(g, eased(s / (SWAP - 0.03)), t, dt); const q = eased((s - 0.08) / (SWAP - 0.09)); J.pipTurn.position.y = C; J.pipTurn.rotation.x = spin; J.pipTurn.scale.set(1, 1, 1); const w = mix(1, SQ[0], q), h = mix(1, SQ[1], q); J.pip.scale.set(w, h, w); J.pip.position.multiply(J.pip.scale);
}
export function animateChange(g, t, { dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), u = t % 4.6, A = 0.85, B = 2.75, wind = (at, d = 0.2) => (u > at - d && u < at ? Math.sin((u - at + d) / d * Math.PI * 0.62) : 0);
  if (u >= A + HOP && u < B) { // he is the ball
    const k = landing(u - A - HOP) + 0.26 * wind(B); morph(g, HOP, u, dt); K.squash(J.squash, k); pressStubs(J, 0, clamp(k, 0, 0.4)); eyes(g, k > 0.1 ? 1 : 0); return;
  }
  const s = u < A ? 0 : u < B ? u - A : HOP - (u - B); morph(g, Math.max(0, s), u, dt);
  if (s <= 0) { const k = u < A ? 0.2 * wind(A) : landing(-s, 0.8), y = 1 - k, w = 1 + k * 0.5; J.pipTurn.scale.set(w, y, w); J.pipTurn.position.y *= y; }
}

export const FORM_NOTES = 'Form (view 1): root `shapeForm`, origin on the floor, front +Z. `roll` (y 0.55) takes roll.rotation.x += h * dt / 0.55 unchanged; roll = 0, or any full turn, is his rest pose with the face up and ahead. '
  + 'After setting roll call pressStubs(joints, roll.rotation.x) every frame, so that the bobble presses flat on the floor (in the air pass 0). When he stops, ease roll.rotation.x to the nearest full turn in about 0.3 s, otherwise he may rest on his face. '
  + 'Where he rolls nothing passes the 0.55 sphere: hands, boots and ears stand out a little at the sides, but stay within 0.55 of his turning axis, so the collision stays that sphere. `squash` (at the floor) is for landings: K.squash(joints.squash, landing(seconds, strength 0..1)). `move` is only for the gallery. '
  + 'Blink: swap the map of ballBody, as in eyes(). Changing (view 2): call morph(group, s, t, dt) with s = seconds since take-off, 0 to HOP (0.56); Pip folds until SWAP (0.2 s), then the ball is shown instead, in one frame and never together. To change back run s from HOP to 0: a back flip onto his feet. '
  + 'Ease roll to a full turn first, and give both the player\'s yaw. Input stays live during it, and the collision can change on its first frame. If he is hit or changes in the air, run the same morph without its hop.';
