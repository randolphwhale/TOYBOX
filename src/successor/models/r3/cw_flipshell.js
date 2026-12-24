// Flipshell: a wind-up tin turtle built round one long axle. The head and the key sit on the ends of the axle and never turn; the
// shell between them does. Green dome up is a pale round deck to ride on, plain red up is a bed of spikes. The feet hang on hinges at
// the rim: when the shell rolls they swing out, round and down again, so it always lands on its soles with its toes in front.
import * as K from '../kit.js';
const { V3, clamp, sstep, ease, TAU } = K;
const GREEN = '#17ad7c', MINT = '#8be6a4', CREAM = '#fff0cc', RED = '#f7452c', BRASS = '#f8c640', INK = '#14302c';
const shade = (c, to, k) => '#' + new K.THREE.Color(c).lerp(new K.THREE.Color(to), k).getHexString(); // every other tone comes from the six above
const DEEP = shade(GREEN, '#0a3558', 0.62), GREEN_LOW = shade(GREEN, DEEP, 0.25), MINT_LOW = shade(MINT, GREEN, 0.45), CREAM_LOW = shade(CREAM, '#c9824a', 0.22);

const AX = 0.37, RX = 0.5, RZ = 0.56, SQ = 2.25;   // height of the axle; the rim's half width, half length and squareness
const HIP = [0.505, 0.29];                          // the feet's hinges: x and z
const PLATES = 4;                                   // big plates round the dome
const SPIKES = { s: [3, 0.24, 0.27, 0], m: [4, 0.29, 0.27, 0.31], l: [5, 0.27, 0.33, 0.4], xl: [6, 0.28, 0.31, 0.46] }; // round the ring, ring radius, height, height of the middle one (0 = none)
const SCALE = { s: [1.2, 1.15], m: [1, 1], l: [0.94, 1.1], xl: [0.84, 1.3] }; // head and key: young toys are all head, the biggest needs the biggest key

// ---------- the face: one picture, with the old model's big round eyes
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    K.oval(g, s * 0.86, -0.36, 0.17, 0.12, '#ff9c8c');
    if (mode === 'shut') K.line(g, [[s * 0.2, 0.3], [s * 0.45, 0.12, s * 0.7, 0.3]], INK, 0.1);
    else { const k = mode === 'wide' ? 1.1 : 1; K.oval(g, s * 0.45, 0.28, 0.33 * k, 0.43 * k, '#ffffff'); K.oval(g, s * 0.39, 0.24, 0.18, 0.26, INK); K.oval(g, s * 0.39 + 0.065, 0.35, 0.065, 0.085, '#ffffff'); }
  }
  if (mode === 'wide') K.oval(g, 0, -0.5, 0.11, 0.13, INK); else K.line(g, [[-0.3, -0.45], [0, -0.68, 0.3, -0.45]], INK, 0.09);
}, 1.25);

// drop the empty triangles that a turned shape leaves where it closes to a point
const lean = (g) => {
  const p = g.attributes.position, I = g.index.array, v = [V3(), V3(), V3()], out = [];
  for (let i = 0; i < I.length; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(p, I[i + k])); if (v[1].sub(v[0]).cross(v[2].sub(v[0])).lengthSq() > 1e-14) out.push(I[i], I[i + 1], I[i + 2]); }
  g.setIndex(out); return g;
};
// ---------- turned tin: rings [radius, y, 1 = hard edge above] on the rim's rounded-oblong plan.
// pic(radius of the ring, outer radius of its part) = how high up the picture it lies
const plan = (a) => 1 / Math.pow(Math.abs(Math.sin(a)) ** SQ + Math.abs(Math.cos(a)) ** SQ, 1 / SQ);
function tin(prof, pic = () => 0, seg = 48) {
  const parts = [[]]; prof.forEach((q, i) => { parts.at(-1).push(q); if (q[2] && i < prof.length - 1) parts.push([q]); });
  return lean(K.merge(parts.map((rings) => {
    const g = K.skinGrid(seg, rings.length - 1, (u, v) => { const [r, y] = rings[Math.round(v * (rings.length - 1))], a = u * TAU, k = plan(a) * r; return V3(Math.sin(a) * k * RX, y, Math.cos(a) * k * RZ); });
    const uv = g.attributes.uv, w = seg + 1; for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % w) / seg * PLATES, pic(rings[Math.floor(i / w)][0], rings[0][0]));
    return g;
  })));
}
const DECK_R = 0.7;
const DOME = [[0.99, 0.03], [0.974, 0.1], [0.937, 0.156], [0.884, 0.2], [0.81, 0.24], [DECK_R, 0.275, 1], [0.675, 0.297, 1], [0, 0.3]];
const BELLY = [[0.99, -0.03], [0.962, -0.079], [0.893, -0.115], [0.78, -0.142, 1], [0, -0.15]];

// ---------- the printed tin, one plate wide. From the top: cream deck, green with the one plain line between two plates in the middle, red spiky side
let tinTex;
const print = () => tinTex ||= K.paint(256, 64, (g, w) => {
  const q = g.createLinearGradient(0, 12, 0, 40); q.addColorStop(0, GREEN); q.addColorStop(1, GREEN_LOW); g.fillStyle = q; g.fillRect(0, 0, w, 48);
  g.fillStyle = DEEP; g.fillRect(w / 2 - 7, 0, 14, 48); g.fillStyle = CREAM; g.fillRect(0, 0, w, 9); g.fillStyle = RED; g.fillRect(0, 46, w, 18);
});
// a little of the red's and the cream's own light, so that neither turns to maroon or mud on the shaded underside
let glowTex;
const warmth = () => glowTex ||= K.paint(8, 64, (g, w) => { g.fillStyle = '#000000'; g.fillRect(0, 0, w, 64); g.fillStyle = shade('#000000', '#ffb27a', 0.2); g.fillRect(0, 0, w, 9); g.fillStyle = shade('#000000', RED, 0.2); g.fillRect(0, 46, w, 18); });

// ---------- shapes
const cache = {};
function shapes() {
  if (cache.dome) return cache;
  cache.dome = tin(DOME, (r, outer) => (outer > DECK_R ? K.mix(0.8, 0.38, (r - DECK_R) / (1 - DECK_R)) : 0.95)); cache.belly = tin(BELLY, () => 0.12);
  // the belly's normals all lean well away from the rim, so the sliver under the belt never catches grazing sun (it came out as streaks of shadow)
  const n = cache.belly.attributes.normal; for (let i = 0; i < n.count; i++) { const y = Math.min(n.getY(i), -0.87), k = Math.sqrt(1 - y * y) / (Math.hypot(n.getX(i), n.getZ(i)) || 1); n.setXYZ(i, n.getX(i) * k, y, n.getZ(i) * k); }
  // the brass belt that clamps the two halves, and on it four plain hinge pins
  const pin = (x, z) => K.place(K.lathe([[0, -0.08, 1], [0.052, -0.08, 1], [0.052, 0.08, 1], [0, 0.08]], { seg: 14, smoothing: 1 }), { r: [Math.PI / 2, 0, 0], p: [x * HIP[0], 0, z * HIP[1]] });
  cache.brass = K.merge([tin([[0.965, -0.045], [1.06, -0.032, 1], [1.06, 0.032, 1], [0.965, 0.045]]), pin(-1, -1), pin(-1, 1), pin(1, -1), pin(1, 1)]);
  cache.head = K.lumpy(new K.THREE.SphereGeometry(1, 28, 16), (v) => { // broad low muzzle, flat brow, narrower toward the neck
    const lo = sstep(0.55, -0.55, v.y), f = Math.max(0, v.z), b = Math.max(0, -v.z), up = Math.max(0, v.y);
    v.set(v.x * (0.21 + 0.045 * lo) * (1 - 0.12 * b), v.y * (0.205 - 0.02 * up) - 0.03 * b * b, v.z * (0.2 + 0.075 * lo * f + 0.03 * b)); });
  cache.face = K.patch(cache.head, { cy: 0.012, w: 0.43, h: 0.344 });
  cache.head = K.gradY(cache.head, -0.2, 0.05, MINT_LOW, MINT);
  cache.neck = K.tint(K.tube([V3(0, -0.015, -0.11), V3(0, 0.03, 0.07), V3(0, 0.12, 0.19)], (v) => K.mix(0.05, 0.075, sstep(0, 0.4, v)), (v) => K.mix(0.045, 0.072, sstep(0, 0.4, v)), { seg: 14, rings: 3 }), () => MINT_LOW);
  return cache;
}
// a leg hangs from its hinge at the origin: a stout plain leg down into one round shoe on a dark sole. The three share the rings where
// they meet, so nothing opens when the leg slants; the top is slimmer than the hinge pin and ends inside it
function legGeo() {
  const ANKLE = [0.188, 0.063, 0.076, -0.018], WELT = [0.042, 0.137, 0.193, 0.035], part = (rings, n, o = {}) => K.loft(rings, { seg: 18, rings: n, capA: false, capB: false, ...o });
  const leg = K.gradY(part([ANKLE, [0.35, 0.041, 0.064]], 1), 0.17, 0.33, MINT_LOW, MINT);
  const shoe = K.gradY(part([WELT, [0.09, 0.132, 0.18, 0.03], [0.15, 0.1, 0.128, 0.004], ANKLE], 5), 0.03, 0.15, MINT_LOW, MINT);
  const sole = K.tint(part([[0, 0.138, 0.193, 0.035], WELT], 1, { capA: true }), () => DEEP);
  return K.place(K.merge([leg, shoe, sole]), { p: [0, -AX, 0] });
}
const spikesOf = ([n, ring, h, mid]) => {
  const one = (h, r) => K.gradY(K.lathe([[r * 1.06, -0.04], [r * 0.55, h * 0.42], [0.018, h - 0.012], [0, h]], { seg: 12, smoothing: 1 }), 0, h * 0.5, CREAM_LOW, CREAM);
  const list = [...Array(n)].map((_, i) => { const a = (i + 0.5) / n * TAU; return K.place(one(h, 0.1), { r: [Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12], p: [Math.sin(a) * ring, 0, Math.cos(a) * ring * 1.1] }); });
  return K.merge(mid ? [...list, one(mid, 0.115)] : list);
};
// the key: a flat brass bow with two finger holes on a plain round shaft, standing in a round brass boss. It turns about its own Y.
// Each half of the bow is a ring of quads round its hole, and the halves share the points down the middle, so the plate is closed everywhere
function keyGeo() {
  const N = 20, CUT = 2, D = 0.03, B = 0.012, pos = [];  // points round a hole; the first and last CUT lie on the middle line; half thickness; bevel
  const curve = (a) => { const r = 0.125 + 0.115 * Math.abs(Math.cos(a)) ** 1.3; return [Math.cos(a) * r, Math.sin(a) * r * 1.05]; };
  const M = N - 2 * CUT, edge = (i) => curve((i / M - 0.5) * Math.PI);
  const outer = (k, inset) => { // k = 0 in the middle of the bow, then down, round the outside and back
    if (k < CUT || k > N - CUT) return [0, (k < CUT ? -k : N - k) / CUT * (edge(M)[1] - inset)];
    const i = k - CUT, p = edge(i); if (i === 0 || i === M) return [0, p[1] - Math.sign(p[1]) * inset];
    const a = edge(i - 1), b = edge(i + 1), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [p[0] - dy / l * inset, p[1] + dx / l * inset];
  };
  const hole = (k, grow) => { const a = Math.PI + k / N * TAU; return [0.13 + Math.cos(a) * (0.06 + grow), Math.sin(a) * (0.072 + grow)]; };
  for (const s of [-1, 1]) {
    const quad = (a, b, c, d) => { for (const q of s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) pos.push(q[0] * s, q[1], q[2]); };
    for (let k = 0; k < N; k++) {
      const j = (k + 1) % N, at = (f, i, e, z) => [...f(i, e), z], rim = k >= CUT && k < N - CUT;
      quad(at(outer, k, B, D), at(outer, j, B, D), at(hole, j, B, D), at(hole, k, B, D)); quad(at(outer, j, B, -D), at(outer, k, B, -D), at(hole, k, B, -D), at(hole, j, B, -D));
      for (const [e0, z0, e1, z1] of [[B, -D, 0, B - D], [0, B - D, 0, D - B], [0, D - B, B, D]]) { // bevel, edge, bevel
        if (rim) quad(at(outer, k, e0, z0), at(outer, j, e0, z0), at(outer, j, e1, z1), at(outer, k, e1, z1));
        quad(at(hole, j, e0, z0), at(hole, k, e0, z0), at(hole, k, e1, z1), at(hole, j, e1, z1));
      }
    }
  }
  const bow = new K.THREE.BufferGeometry(); bow.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); bow.setAttribute('uv', new K.THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return K.merge([K.place(K.crease(bow, 40), { p: [0, 0.29, 0] }), lean(K.lathe([[0.04, 0], [0.04, 0.17], [0.03, 0.194], [0, 0.204]], { seg: 14, smoothing: 1 })), lean(K.ball(0.088, 0.088, 0.088, 14))]);
}

const grow = (M, j, k) => M.J[j].userData.rest.s.copy(M.J[j].scale.setScalar(k)); // a size's own proportion, kept through rest()
const LEGS = [['FL', -1, 1], ['FR', 1, 1], ['BL', -1, -1], ['BR', 1, -1]];
function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('flipshell'), brass = K.mat(BRASS, { finish: 'satin' }), paint = K.mat('#ffffff');
  M.joint('base'); M.joint('body', 'base', [0, AX, 0]); M.joint('roll', 'body'); M.joint('spikes', 'roll', [0, -0.148, 0], [Math.PI, 0, 0]);
  M.joint('head', 'body', [0, 0.03, 0.55]); M.joint('tail', 'body', [0, 0.02, -0.585], [-0.62, 0, 0]); M.joint('key', 'tail');
  const [headK, keyK] = SCALE[size] || SCALE.m; grow(M, 'head', headK); grow(M, 'key', keyK);
  const shell = K.mat('#ffffff', { finish: 'satin', map: print(), spec: 0, emissive: '#ffffff', glowMap: false }); shell.emissiveMap = warmth(); M.add(K.merge([S.dome, S.belly]), shell, 'roll'); M.add(S.brass, brass, 'roll', { shadow: false }); // the belt's own shadow, a hair below it, only made ragged streaks
  M.add(lean(spikesOf(SPIKES[size] || SPIKES.m)), paint, 'spikes');
  M.add(S.neck, paint, 'head'); M.add(S.head, paint, 'head', { p: [0, 0.165, 0.225] });
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { p: [0, 0.165, 0.225], name: 'face' });
  M.add(keyGeo(), brass, 'key', { receive: false }); // it takes no shadow: on its flat sides the sun grazes, which came out as stripes on Huge
  // all four legs are one skin, so they cost one draw call: the strap's top follows the hinge, the rest follows the foot
  const legs = [], names = [];
  for (const [k, x, z] of LEGS) {
    M.joint('hip' + k, 'roll', [x * HIP[0], 0, z * HIP[1]]); M.joint('foot' + k, 'hip' + k, [0, 0, 0]); const n = names.push('hip' + k, 'foot' + k) - 2, g = legGeo(), c = g.attributes.position.count, w = [];
    for (let i = 0; i < c; i++) w.push(clamp((-0.02 - g.attributes.position.getY(i)) / 0.162, 0, 1)); // 0 hinge, 1 foot; even in between, so the leg stays straight
    g.setAttribute('skinIndex', new K.THREE.Uint16BufferAttribute(w.flatMap(() => [n, n + 1, 0, 0]), 4)); g.setAttribute('skinWeight', new K.THREE.Float32BufferAttribute(w.flatMap((q) => [1 - q, q, 0, 0]), 4));
    legs.push(K.place(g, { p: [x * HIP[0], AX, z * HIP[1]] }));
  }
  M.skin(K.merge(legs), paint, names); M.socket('deck', 'roll', [0, 0.3, 0]); return M.bake();
}
// feet stay where they are planted whatever the body does. at(side, end) gives a foot's [x, y, z, pitch] on the ground
const _m = new K.THREE.Matrix4(), _r = new K.THREE.Matrix4(), _q = new K.THREE.Quaternion(), _s = V3(), _e = new K.THREE.Euler();
function plant(group, J, roll, at) {
  group.updateMatrixWorld(true); _r.copy(group.matrixWorld).invert();
  for (const [k, x, z] of LEGS) {
    const w = Math.sign(x * Math.cos(roll)), [px, py, pz, pitch = 0] = at(w, z), foot = J['foot' + k]; // w: the side it stands on now, as the shell carries left over to right
    _m.set(1, 0, 0, w * HIP[0] + px, 0, 1, 0, py, 0, 0, 1, z * HIP[1] + pz, 0, 0, 0, 1).multiply(new K.THREE.Matrix4().makeRotationFromEuler(_e.set(pitch, 0, 0))).multiply(new K.THREE.Matrix4().makeTranslation(0, AX, 0));
    _m.premultiply(_r.clone().multiply(J['hip' + k].matrixWorld).invert()).decompose(foot.position, _q, _s); foot.quaternion.copy(_q); foot.scale.copy(_s);
  }
}
const ring = (t, hz = 3.4, damp = 6.5) => (t < 0 ? 0 : Math.exp(-t * damp) * Math.sin(t * hz * TAU)); // a knock that starts from nothing
const STEP = 2.6, REACH = 0.145, TURN = 2.2, ROLL = 0.36; // steps a second, half a stride (together 1.5 m/s), seconds a side, seconds in the air

function animate(group, t, { anim = 'walk', up = 'smooth' } = {}) {
  const M = group.userData.model, J = M.rest(); let side = up === 'spike' ? 1 : 0, f = 0, rock = 0, press = 0, key = t * 4, mode = t % 3.3 < 0.12 ? 'shut' : 'open', out = side;
  let step = () => [0, 0, 0];
  if (anim === 'walk') { // a clockwork waddle: one side's feet, then the other's, the shell leaning onto the side that stands. Planted feet move back at an even speed, so they never slide. With the deep half below, a foot swings out round it
    const p = t * STEP, c = Math.sin(p * TAU); key = t * 6.6 - 2; rock = -0.075 * c; J.body.position.y += 0.018 * Math.abs(Math.cos(p * TAU)) - 0.008; J.body.rotation.y = 0.05 * c;
    J.head.rotation.set(0.05 * Math.sin(p * 2 * TAU - 0.9), -0.05 * c, 0.1 * Math.sin(p * TAU - 0.8)); J.tail.rotation.z = 0.05 * Math.sin(p * TAU - 1.2);
    step = (w, z) => { const q = (((p + (w > 0 ? 0 : 0.5) + (z > 0 ? 0.1 : 0)) % 1) + 1) % 1; const wide = side ? 0.025 : 0; if (q < 0.5) return [w * wide, 0, REACH * (1 - 4 * q)]; const s = (q - 0.5) * 2, toe = 0.32 * Math.sin(s * TAU); return [w * (wide + (side ? 0.14 : 0.04) * Math.sin(s * Math.PI)), (side ? 0.05 : 0.08) * Math.sin(s * Math.PI) + 0.21 * Math.abs(Math.sin(toe)), REACH * (2 * ease(s) - 1), toe]; };
  } else if (anim === 'warn') { // the spring winds up: each knock bigger than the last, then a held breath
    const u = t % 1.6, k = sstep(0, 1.15, u) * (1 - sstep(1.2, 1.35, u)); rock = 0.2 * k * Math.sin(u * TAU * 5); key = -5 * Math.PI / 1.6 * sstep(0, 1.3, u) * u; J.body.position.y += (side ? 0.18 : 0) * Math.abs(rock); J.head.rotation.z = -0.6 * rock; J.head.rotation.x = 0.12 * k; J.tail.rotation.z = 0.12 * k * Math.sin(u * TAU * 10);
    step = (w) => [0, Math.max(0, -w * rock) * 0.22, 0]; mode = 'wide'; // worried to the end: a flip follows
  } else if (anim === 'flip') { // rest, wobble, crouch, roll over in a hop, land hard, settle
    const n = Math.floor(t / TURN), u = t - n * TURN, go = 1.6, land = go + ROLL, k = sstep(0.5, 1.3, u) * (1 - sstep(1.3, 1.4, u)), crouch = sstep(1.36, 1.52, u) * (1 - sstep(1.54, go, u)), s = u >= land ? u - land : n ? u + TURN - land : -1, hit = ring(s), was = (side + n) % 2;
    f = clamp((u - go) / ROLL, 0, 1); side = was; rock = 0.18 * k * Math.sin(u * TAU * 5); press = 0.1 * crouch + 0.16 * hit; key = -7 * sstep(0.5, 1.5, u) + (7 + Math.PI) * sstep(go, land + 0.2, u); // ends on a half turn, where the key looks the same as at the start
    J.base.position.y = 4 * f * (1 - f) * 0.46; J.body.position.y += (was ? 0.18 : 0) * Math.abs(rock) - (was ? 0.055 : 0.1) * crouch - 0.1 * hit; out = was ? 1 - sstep(0.1, 0.5, f) : sstep(0.45, 0.85, f) + 0.12 * ring(s + 0.05);
    J.head.rotation.x = 0.22 * crouch - 0.3 * Math.sin(f * Math.PI) + 0.45 * ring(s - 0.04, 2.8, 5); J.head.rotation.z = -0.6 * rock; J.tail.rotation.z = 0.12 * k * Math.sin(u * TAU * 10); J.tail.rotation.x -= 0.4 * ring(s - 0.03, 4, 5); J.tail.rotation.x += 0.25 * Math.sin(f * Math.PI);
    J.head.position.z += 0.065 * Math.sin(f * Math.PI); J.tail.position.z -= 0.05 * Math.sin(f * Math.PI); // head and key draw back while the rim sweeps past
    step = (w) => [w * (0.05 * Math.max(0, hit) + 0.03 * crouch), Math.max(0, -w * rock) * 0.22, 0]; if (u > 0.5 && u < land) mode = 'wide'; else if (s >= 0 && s < 0.14) mode = 'shut';
  } else if (anim === 'bounced') { // Pip lands on the deck: it sinks between its feet, springs up, and head and key nod after it
    const u = t % 1.6, h = ring(u, 2.4, 4.2); press = 0.2 * h; J.body.position.y -= 0.1 * h; J.head.rotation.x = 0.5 * ring(u - 0.05, 2.4, 4); J.tail.rotation.x -= 0.45 * ring(u - 0.06, 3, 4); step = (w, z) => [w * 0.035 * Math.max(0, h), 0, z * 0.03 * Math.max(0, h)]; if (u > 0.03 && u < 0.4) mode = 'shut';
  } else { // idle: the key ticks round one notch at a time and the shell twitches with it, while the head looks about
    const n = Math.floor(t * 1.5), u = t * 1.5 - n, tick = ring(u / 1.5, 5, 11); key = (n + sstep(0, 0.12, u)) * Math.PI / 4 + 0.25 * tick; press = 0.02 * K.wave(t, 0.5); J.body.position.y -= 0.012 * tick; rock = 0.012 * tick; J.head.rotation.y = 0.4 * Math.sin(t * 1.1) * Math.abs(Math.sin(t * 1.1)); J.head.rotation.z = 0.07 * K.wave(t, 0.5, -0.15);
  }
  const roll = (side + ease(f)) * Math.PI; J.roll.rotation.z = roll + rock; J.roll.scale.set(1 + press * 0.3, 1 - press, 1 + press * 0.3); J.key.rotation.y = key;
  J.spikes.position.y += 0.32 * (1 - out); J.spikes.scale.y = 0.62 + 0.38 * out; // drawn up inside the shell while the deck is up
  const fold = (side ? 1 - ease(f) : ease(f)) * Math.PI, tuck = sstep(0, 0.3, f) * (1 - sstep(0.7, 1, f)); // hinges swing outward, never through the shell
  for (const [k, x] of LEGS) { J['hip' + k].rotation.z = x * fold; J['foot' + k].position.y = 0.1 * tuck; }
  if (f === 0 || f === 1) plant(group, J, roll, step);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
const headBall = (k) => ({ type: 'sphere', size: [0.225 * k], pos: [0, 0.4 + 0.16 * k, 0.55 + 0.235 * k], note: 'head: touching it hurts Pip' });
const feet = { type: 'box', size: [1.24, 0.2, 0.98], pos: [0, 0, 0.02], note: 'feet: touching them hurts Pip' };
const keyBox = (k) => ({ type: 'box', size: [0.46 * k, 0.42 * k, 0.28 * k], pos: [0, 0.4, -0.6 - 0.17 * k], note: 'key, all round its turn' });
const hitbox = ({ up, size = 'm' } = {}) => (up === 'spike' ? [{ type: 'cylinder', size: [0.37, Math.max(...(SPIKES[size] || SPIKES.m).slice(2))], pos: [0, 0.51, 0], note: 'spikes: hurt, never a foothold' }, { type: 'cylinder', size: [0.55, 0.36], pos: [0, 0.15, 0], note: 'shell: hurts while the spikes are up' }]
  : [{ type: 'cylinder', size: [0.36, 0.15], pos: [0, 0.52, 0], note: 'deck: a moving platform to stand on and ride' }, { type: 'cylinder', size: [0.55, 0.3], pos: [0, 0.22, 0], note: 'rim: touching it from the side hurts Pip' }]).concat([headBall((SCALE[size] || SCALE.m)[0]), keyBox((SCALE[size] || SCALE.m)[1]), feet]);

export default {
  id: 'cw_flipshell', label: 'Flipshell', family: 'Clockwork enemies', old: 'cw_flipshell',
  blurb: 'A wind-up tin turtle: two shell halves clamped by a brass belt, with a big turning key. Pale deck up, ride it. When it wobbles, hop off: it leaps, rolls over and lands red side up, with its spikes out. The old model drew the spikes on the safe side; now each side shows what it does.',
  build, anims: ['walk', 'idle', 'warn', 'flip', 'bounced'], animate, hitbox,
  views: [{ label: 'Safe side up' }, { label: 'Spikes up', opts: { up: 'spike' }, anims: ['walk', 'idle', 'warn', 'flip'] }],
  sizes: { s: { scale: 0.6, label: 'Tiny Flipshell', note: 'A big head and three spikes.' }, l: { scale: 1.6, label: 'Big Flipshell', note: 'Longer spikes and a larger key.' }, xl: { scale: 2.5, label: 'Huge Flipshell', note: 'A small head, a huge key and seven tall spikes. Room for Pip to run about on the deck.' } },
  bounce: 'On the deck the shell sinks between its feet and springs back, and the head and key nod after it. It is a solid platform, so Pip is not thrown up.',
  notes: 'Main colours: GREEN shell, MINT head and boots, CREAM deck and spikes, RED spiky side, BRASS, INK. No bouncy hitbox on purpose: the old one is a platform to ride. Joint roll turns the shell about Z (0 = deck up, PI = spikes up) with the hinges (hipFL, hipFR, hipBL, hipBR); head, tail and key never roll. In the air each hinge turns outward by half a turn as the shell does, so the feet end up below it again; it needs the hop of 0.46 m (joint base). Joint spikes slides the spikes inside while the deck is up. The roll takes 0.36 s (0.3 s in the old game). The walk fits 1.5 m/s: play it at speed / 1.5. Socket deck is where a rider stands.',
};
