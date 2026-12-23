// Flipshell: a wind-up tin turtle built round one long axle. The head and the key sit on the ends of the axle and never turn; the
// shell between them does. Green dome up is a round deck to ride on, red sunburst up is a bed of spikes. The feet hang on hinges at
// the rim: when the shell rolls they swing out, round and down again, so it always lands on its soles with its toes in front.
import * as K from '../kit.js';
const { V3, clamp, sstep, ease, TAU } = K;
const GREEN = '#12a078', MINT = '#8be6a4', CREAM = '#fff0cc', RED = '#ee4238', BRASS = '#f2b430', INK = '#14302c';
const shade = (c, to, k) => '#' + new K.THREE.Color(c).lerp(new K.THREE.Color(to), k).getHexString(); // every other tone comes from the six above
const DEEP = shade(GREEN, '#0a3558', 0.62), LEAF = shade(GREEN, '#5cf08c', 0.42), DECK = shade(CREAM, MINT, 0.3), MINT_LOW = shade(MINT, '#157a72', 0.55);
const CREAM_LOW = shade(CREAM, '#c9824a', 0.5), RED_LOW = shade(RED, '#6a0f3c', 0.6), BRASS_LOW = shade(BRASS, '#a04a10', 0.5), LEG = shade(MINT, '#ffffff', 0.25), LEG_LOW = MINT;

const AX = 0.37, RX = 0.5, RZ = 0.56, SQ = 2.25;   // height of the axle; the rim's half width, half length and squareness
const HIP = [0.505, 0.29];                          // the feet's hinges: x and z
const PLATES = 6;                                   // tin plates round the dome
const SPIKES = { s: [3, 0.24, 0.27, 0], m: [5, 0.25, 0.27, 0.31], l: [5, 0.27, 0.33, 0.4], xl: [8, 0.25, 0.31, 0.46] }; // round the ring, ring radius, height, height of the middle one (0 = none)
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
  for (const s of [-1, 1]) K.oval(g, s * 0.07, -0.26, 0.03, 0.04, MINT_LOW);
}, 1.25);

// drop the empty triangles that a turned shape leaves where it closes to a point
const lean = (g) => {
  const p = g.attributes.position, I = g.index.array, v = [V3(), V3(), V3()], out = [];
  for (let i = 0; i < I.length; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(p, I[i + k])); if (v[1].sub(v[0]).cross(v[2].sub(v[0])).lengthSq() > 1e-14) out.push(I[i], I[i + 1], I[i + 2]); }
  g.setIndex(out); return g;
};
// ---------- turned tin: rings [radius, y, 1 = hard edge above] on the rim's rounded-oblong plan. lobe(angle, radius) dents the plan.
// pic = [v at the rim, v at the middle]: the picture runs three times round and once from rim to middle, so its lines stay clean
const plan = (a) => 1 / Math.pow(Math.abs(Math.sin(a)) ** SQ + Math.abs(Math.cos(a)) ** SQ, 1 / SQ);
const lengths = (prof) => { let run = 0; const l = prof.map((q, i) => (run += i ? Math.hypot(q[0] - prof[i - 1][0], q[1] - prof[i - 1][1]) : 0)); return l.map((x) => x / run); }; // how far each ring lies along the way from rim (0) to middle (1)
function tin(prof, seg, pic, lobe) {
  const way = lengths(prof), parts = [[]]; prof.forEach((q, i) => { parts.at(-1).push(i); if (q[2] && i < prof.length - 1) parts.push([i]); });
  return K.merge(parts.map((ids) => {
    const g = K.skinGrid(seg, ids.length - 1, (u, v) => { const [r, y] = prof[ids[Math.round(v * (ids.length - 1))]], a = u * TAU, k = plan(a) * r * (lobe ? lobe(a, r) : 1); return V3(Math.sin(a) * k * RX, y, Math.cos(a) * k * RZ); });
    if (pic) { const uv = g.attributes.uv, w = seg + 1; for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % w) / seg * PLATES / 2, K.mix(...pic, way[ids[Math.floor(i / w)]])); }
    return g;
  }));
}
const DOME = [[0.99, 0.03], [0.985, 0.075], [0.93, 0.165], [0.81, 0.24], [0.7, 0.275, 1], [0.675, 0.295, 1], [0.0, 0.3]];
const BELLY = [[0.99, -0.03], [0.95, -0.085], [0.84, -0.13], [0.78, -0.142, 1], [0.0, -0.15]];

// ---------- the printed tin. Upper half: dome, its deck at the top and its rim at the middle. Lower half: belly, rim at the middle
let tinTex;
const print = () => tinTex ||= K.paint(128, 256, (g, w) => {
  const H = 128, lip = lengths(DOME), y = (k) => H * (1 - k), fade = (y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
  const panel = (x, y0, y1, half, fill) => { g.beginPath(); g.roundRect(x - half, y0, half * 2, y1 - y0, 5); g.fillStyle = fill; g.fill(); };
  g.fillStyle = DEEP; g.fillRect(0, 0, w, H); const top = y(lip[4]) + 3, low = y(lip[0]) - 5;
  [[0, GREEN], [w / 2, LEAF], [w, GREEN]].forEach(([x, c]) => { // two plates, each with a light pressed edge and a panel that deepens toward the rim
    panel(x, top, low, w / 4 - 3, shade(c, '#d8ffc4', 0.55)); panel(x, top + 3, low - 3, w / 4 - 6, fade(top, low, [shade(c, '#5cf08c', 0.3), c, shade(c, DEEP, 0.45)]));
  });
  const edge = y(lip[5]); g.fillStyle = shade(DECK, '#ffffff', 0.5); g.fillRect(0, 0, w, y(lip[4])); g.fillStyle = fade(0, edge, [DECK, DECK, shade(DECK, MINT, 0.3)]); g.fillRect(0, 0, w, edge - 2);
  g.fillStyle = shade(DECK, GREEN, 0.45); g.fillRect(0, edge * 0.7, w, 3); g.fillStyle = shade(DECK, '#ffffff', 0.6); g.fillRect(0, edge * 0.7 + 3, w, 2); // one pressed ring on the deck
  g.fillStyle = fade(H, H * 1.35, [shade(CREAM, CREAM_LOW, 0.4), CREAM, CREAM]); g.fillRect(0, H, w, H); // belly: a red sunburst on cream
  const burst = (tip, foot, c) => { g.beginPath(); g.moveTo(-1, 2 * H); for (let i = 0; i <= 8; i++) g.lineTo(i * w / 8, H + H * (i % 2 ? foot : tip)); g.lineTo(w + 1, 2 * H); g.closePath(); g.fillStyle = c; g.fill(); };
  burst(0.02, 0.215, CREAM_LOW); burst(0.05, 0.25, fade(H * 1.1, 2 * H, [RED, RED, RED, shade(RED, RED_LOW, 0.35)]));
});

// ---------- shapes
// brass is painted by facing: pale where it looks up, amber brown where it looks down, so every bevel is a clean line
const brassy = (g, both) => K.tint(lean(K.crease(g, 30)), (x, y, z, nx, n) => { const ny = both ? Math.abs(n) : n; return ny > 0 ? shade(BRASS, '#fff08a', 0.6 * ny) : shade(BRASS, BRASS_LOW, Math.min(1, -ny * 1.5)); });
const cache = {};
function shapes() {
  if (cache.dome) return cache;
  const groove = (a, r) => { const q = ((a / TAU * PLATES + 0.5) % 1 + 1) % 1, d = Math.min(q, 1 - q); return r > 0.69 && r < 0.98 ? 1 - 0.05 * (1 - clamp(d / 0.17, 0, 1)) : 1; };
  cache.dome = tin(DOME, 36, [0.502, 1], groove);
  cache.belly = tin(BELLY, 36, [0.498, 0]);
  // the belly's normals all lean well away from the rim, so the sliver under the belt never catches grazing sun (it came out as streaks of shadow)
  const n = cache.belly.attributes.normal; for (let i = 0; i < n.count; i++) { const y = Math.min(n.getY(i), -0.87), k = Math.sqrt(1 - y * y) / (Math.hypot(n.getX(i), n.getZ(i)) || 1); n.setXYZ(i, n.getX(i) * k, y, n.getZ(i) * k); }
  // the brass belt that clamps the two halves, and on it the four hinges
  const belt = tin([[0.965, -0.045], [1.065, -0.023, 1], [1.065, 0.023, 1], [0.965, 0.045]], 36);
  const pin = () => K.lathe([[0, -0.085, 1], [0.045, -0.085, 1], [0.057, -0.073, 1], [0.057, 0.073, 1], [0.045, 0.085, 1], [0, 0.085]], { seg: 8, smoothing: 1 });
  cache.brass = brassy(K.merge([belt, ...[-1, 1].flatMap((x) => [-1, 1].map((z) => K.place(pin(), { r: [Math.PI / 2, 0, 0], p: [x * HIP[0], 0, z * HIP[1]] })))]), true); // the same from above and below, as either can be up
  cache.head = K.lumpy(new K.THREE.SphereGeometry(1, 20, 13), (v) => { // broad low muzzle, flat brow, narrower toward the neck
    const lo = sstep(0.55, -0.55, v.y), f = Math.max(0, v.z), b = Math.max(0, -v.z), up = Math.max(0, v.y);
    v.set(v.x * (0.21 + 0.045 * lo) * (1 - 0.22 * b), v.y * (0.205 - 0.02 * up) - 0.03 * b * b, v.z * (0.2 + 0.075 * lo * f + 0.03 * b)); });
  cache.face = K.patch(cache.head, { cy: 0.012, w: 0.43, h: 0.344 });
  cache.head = K.tint(cache.head, (x, y) => { const k = sstep(-0.2, 0.03, y); return shade(MINT_LOW, MINT, k); });
  cache.neck = K.gradY(K.tube([V3(0, 0, -0.03), V3(0, 0.03, 0.08), V3(0, 0.12, 0.17)], 0.068, 0.066, { seg: 10, rings: 3 }), -0.08, 0.14, MINT_LOW, MINT);
  cache.collar = brassy(K.place(K.lathe([[0.092, 0], [0.092, 0.036, 1], [0.078, 0.052, 1], [0.055, 0.052]], { seg: 12, smoothing: 1 }), { r: [Math.PI / 2, 0, 0] }));
  return cache;
}
// a leg hangs from its hinge at the origin: a stout pale strap down into a round boot with a dark sole. The boot is closed inside its rolled lip
function legGeo() {
  const strap = K.gradY(K.loft([[-0.2, 0.062, 0.076, -0.012], [-0.03, 0.054, 0.072]], { seg: 8, rings: 1, capA: false, capB: false }), -0.15, -0.05, LEG_LOW, LEG);
  const boot = K.gradY(K.loft([[0.04, 0.128, 0.185, 0.035], [0.1, 0.127, 0.17, 0.03], [0.165, 0.1, 0.12, 0.0], [0.205, 0.082, 0.096, -0.012]], { seg: 18, rings: 4, capA: false, capB: false }), 0.03, 0.16, shade(MINT, MINT_LOW, 0.6), MINT);
  const cuff = K.gradY(K.loft([[0.198, 0.082, 0.096, -0.012], [0.207, 0.097, 0.111, -0.012], [0.229, 0.093, 0.107, -0.012], [0.236, 0.07, 0.084, -0.012]], { seg: 14, rings: 3, capA: false, capB: false }), 0.2, 0.23, MINT, shade(MINT, '#ffffff', 0.4)); // rolled tin lip
  const plug = K.tint(K.place(new K.THREE.CircleGeometry(1, 8), { r: [-Math.PI / 2, 0, 0], s: [0.078, 0.092, 1], p: [0, 0.229, -0.012] }), () => DEEP);
  const sole = K.tint(K.loft([[0, 0.136, 0.191, 0.035], [0.04, 0.143, 0.199, 0.035], [0.046, 0.12, 0.175, 0.035]], { seg: 18, rings: 2, capB: false }), () => DEEP);
  return K.merge([strap, ...[boot, cuff, plug, sole].map((g) => K.place(g, { p: [0, -AX, 0] }))]);
}
const spikesOf = ([n, ring, h, mid]) => {
  const one = (h, r) => K.gradY(K.lathe([[r, -0.02], [r * 0.55, h * 0.42], [0.016, h - 0.008], [0, h]], { seg: 8, smoothing: 1 }), 0, h * 0.5, CREAM_LOW, '#ffffff');
  const list = [...Array(n)].map((_, i) => { const a = (i + 0.5) / n * TAU; return K.place(one(h, n > 6 ? 0.075 : 0.09), { r: [Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12], p: [Math.sin(a) * ring, 0, Math.cos(a) * ring * 1.1] }); });
  return K.merge(mid ? [...list, one(mid, 0.105)] : list);
};
// the key: a flat pressed-brass bow with two finger holes, on a round shaft that stands in a closed round socket. It turns about its own Y
function keyGeo() {
  const N = 32, out = [...Array(N)].map((_, i) => { const a = i / N * TAU, r = 0.125 + 0.115 * Math.abs(Math.cos(a)) ** 1.3; return [Math.cos(a) * r, Math.sin(a) * r * 1.05]; });
  const hole = (s) => [...Array(20)].map((_, i) => { const a = i / 20 * TAU; return [s * 0.13 + Math.cos(a) * 0.06, Math.sin(a) * 0.072]; });
  return brassy(K.merge([K.place(K.extrude(out, 0.06, { bevel: 0.014, bevelSeg: 1, holes: [hole(-1), hole(1)] }), { p: [0, 0.29, 0] }), K.lathe([[0.034, -0.06], [0.034, 0.12, 1], [0.052, 0.13, 1], [0.052, 0.185]], { seg: 8, smoothing: 1 }),
    K.lathe([[0.045, -0.085], [0.08, -0.05], [0.084, 0.02, 1], [0.07, 0.036, 1], [0, 0.036]], { seg: 14, smoothing: 1 })]));
}

const grow = (M, j, k) => M.J[j].userData.rest.s.copy(M.J[j].scale.setScalar(k)); // a size's own proportion, kept through rest()
const LEGS = [['FL', -1, 1], ['FR', 1, 1], ['BL', -1, -1], ['BR', 1, -1]];
function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('flipshell'), brass = K.mat('#ffffff', { finish: 'metal', env: 0.5 }), paint = K.mat('#ffffff', { finish: 'satin' });
  M.joint('base'); M.joint('body', 'base', [0, AX, 0]); M.joint('roll', 'body'); M.joint('spikes', 'roll', [0, -0.148, 0], [Math.PI, 0, 0]);
  M.joint('head', 'body', [0, 0.03, 0.55]); M.joint('tail', 'body', [0, 0.02, -0.6], [-0.62, 0, 0]); M.joint('key', 'tail');
  const [headK, keyK] = SCALE[size] || SCALE.m; grow(M, 'head', headK); grow(M, 'key', keyK);
  M.add(lean(K.merge([S.dome, S.belly])), K.mat('#ffffff', { finish: 'gloss', map: print(), spec: 0.3, sharp: 45, env: 0.12 }), 'roll'); M.add(S.brass, brass, 'roll');
  M.add(lean(spikesOf(SPIKES[size] || SPIKES.m)), paint, 'spikes');
  M.add(S.collar, brass, 'body', { p: [0, 0.028, 0.535] }); M.add(S.neck, paint, 'head'); M.add(S.head, paint, 'head', { p: [0, 0.16, 0.2] });
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { p: [0, 0.16, 0.2], name: 'face' });
  M.add(keyGeo(), brass, 'key');
  // all four legs are one skin, so they cost one draw call: the strap's top follows the hinge, the rest follows the foot
  const legs = [], names = [];
  for (const [k, x, z] of LEGS) {
    M.joint('hip' + k, 'roll', [x * HIP[0], 0, z * HIP[1]]); M.joint('foot' + k, 'hip' + k, [0, 0, 0]); const n = names.push('hip' + k, 'foot' + k) - 2, g = legGeo(), c = g.attributes.position.count, w = [];
    for (let i = 0; i < c; i++) w.push(sstep(-0.04, -0.15, g.attributes.position.getY(i))); // 0 hinge, 1 foot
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
  if (anim === 'walk') { // a clockwork waddle: one side's feet, then the other's, the shell leaning onto the side that stands. Planted feet move back at an even speed, so they never slide
    const p = t * STEP, c = Math.sin(p * TAU); key = t * 6.6 - 2; rock = -0.075 * c; J.body.position.y += 0.018 * Math.abs(Math.cos(p * TAU)) - 0.008; J.body.rotation.y = 0.05 * c;
    J.head.rotation.set(0.05 * Math.sin(p * 2 * TAU - 0.9), -0.05 * c, 0.1 * Math.sin(p * TAU - 0.8)); J.tail.rotation.z = 0.05 * Math.sin(p * TAU - 1.2);
    step = (w, z) => { const q = (((p + (w > 0 ? 0 : 0.5) + (z > 0 ? 0.1 : 0)) % 1) + 1) % 1; if (q < 0.5) return [0, 0, REACH * (1 - 4 * q)]; const s = (q - 0.5) * 2, toe = 0.32 * Math.sin(s * TAU); return [0, 0.08 * Math.sin(s * Math.PI) + 0.21 * Math.abs(Math.sin(toe)), REACH * (2 * ease(s) - 1), toe]; };
  } else if (anim === 'warn') { // the spring winds up: each knock bigger than the last, then a held breath
    const u = t % 1.6, k = sstep(0, 1.15, u) * (1 - sstep(1.2, 1.35, u)); rock = 0.2 * k * Math.sin(u * TAU * 5); key = -5 * Math.PI / 1.6 * sstep(0, 1.3, u) * u; J.body.position.y += (side ? 0.18 : 0) * Math.abs(rock); J.head.rotation.z = -0.6 * rock; J.head.rotation.x = 0.12 * k; J.tail.rotation.z = 0.12 * k * Math.sin(u * TAU * 10);
    step = (w) => [0, Math.max(0, -w * rock) * 0.22, 0]; mode = 'wide'; // worried to the end: a flip follows
  } else if (anim === 'flip') { // rest, wobble, crouch, roll over in a hop, land hard, settle
    const n = Math.floor(t / TURN), u = t - n * TURN, go = 1.6, land = go + ROLL, k = sstep(0.5, 1.3, u) * (1 - sstep(1.3, 1.4, u)), crouch = sstep(1.36, 1.52, u) * (1 - sstep(1.54, go, u)), s = u >= land ? u - land : n ? u + TURN - land : -1, hit = ring(s), was = (side + n) % 2;
    f = clamp((u - go) / ROLL, 0, 1); side = was; rock = 0.18 * k * Math.sin(u * TAU * 5); press = 0.1 * crouch + 0.16 * hit; key = -7 * sstep(0.5, 1.5, u) + (7 + Math.PI) * sstep(go, land + 0.2, u); // ends on a half turn, where the key looks the same as at the start
    J.base.position.y = 4 * f * (1 - f) * 0.46; J.body.position.y += (was ? 0.18 : 0) * Math.abs(rock) - (was ? 0.055 : 0.1) * crouch - 0.1 * hit; out = was ? 1 - sstep(0.1, 0.5, f) : sstep(0.45, 0.85, f) + 0.12 * ring(s + 0.05);
    J.head.rotation.x = 0.22 * crouch - 0.3 * Math.sin(f * Math.PI) + 0.45 * ring(s - 0.04, 2.8, 5); J.head.rotation.z = -0.6 * rock; J.tail.rotation.z = 0.12 * k * Math.sin(u * TAU * 10); J.tail.rotation.x -= 0.4 * ring(s - 0.03, 4, 5); J.tail.rotation.x += 0.25 * Math.sin(f * Math.PI);
    step = (w) => [w * 0.03 * Math.max(0, hit), Math.max(0, -w * rock) * 0.22, 0]; if (u > 0.5 && u < land) mode = 'wide'; else if (s >= 0 && s < 0.14) mode = 'shut';
  } else if (anim === 'bounced') { // Pip lands on the deck: it sinks between its feet, springs up, and head and key nod after it
    const u = t % 1.6, h = ring(u, 2.4, 4.2); press = 0.2 * h; J.body.position.y -= 0.1 * h; J.head.rotation.x = 0.5 * ring(u - 0.05, 2.4, 4); J.tail.rotation.x -= 0.45 * ring(u - 0.06, 3, 4); step = (w, z) => [w * 0.035 * Math.max(0, h), 0, z * 0.03 * Math.max(0, h)]; if (u > 0.03 && u < 0.4) mode = 'shut';
  } else { // idle: the key ticks round one notch at a time and the shell twitches with it, while the head looks about
    const n = Math.floor(t * 1.5), u = t * 1.5 - n, tick = ring(u / 1.5, 5, 11); key = (n + sstep(0, 0.12, u)) * Math.PI / 4 + 0.25 * tick; press = 0.02 * K.wave(t, 0.5); J.body.position.y -= 0.012 * tick; rock = 0.012 * tick; J.head.rotation.y = 0.4 * Math.sin(t * 1.1) * Math.abs(Math.sin(t * 1.1)); J.head.rotation.z = 0.07 * K.wave(t, 0.5, -0.15);
  }
  const roll = (side + ease(f)) * Math.PI; J.roll.rotation.z = roll + rock; J.roll.scale.set(1 + press * 0.3, 1 - press, 1 + press * 0.3); J.key.rotation.y = key;
  J.spikes.position.y += 0.34 * (1 - out); J.spikes.scale.y = 0.7 + 0.3 * out; // drawn up inside the shell while the deck is up
  const fold = (side ? 1 - ease(f) : ease(f)) * Math.PI, tuck = sstep(0, 0.3, f) * (1 - sstep(0.7, 1, f)); // hinges swing outward, never through the shell
  for (const [k, x] of LEGS) { J['hip' + k].rotation.z = x * fold; J['foot' + k].position.y = 0.1 * tuck; }
  if (f === 0 || f === 1) plant(group, J, roll, step);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
const headBall = (k) => ({ type: 'sphere', size: [0.225 * k], pos: [0, 0.4 + 0.16 * k, 0.55 + 0.21 * k], note: 'head: touching it hurts Pip' });
const feet = { type: 'box', size: [1.24, 0.2, 0.98], pos: [0, 0, 0.02], note: 'feet: touching them hurts Pip' };
const keyBox = (k) => ({ type: 'box', size: [0.46 * k, 0.42 * k, 0.28 * k], pos: [0, 0.4, -0.6 - 0.17 * k], note: 'key, all round its turn' });
const hitbox = ({ up, size = 'm' } = {}) => (up === 'spike' ? [{ type: 'cylinder', size: [0.37, Math.max(...(SPIKES[size] || SPIKES.m).slice(2))], pos: [0, 0.51, 0], note: 'spikes: hurt, never a foothold' }, { type: 'cylinder', size: [0.55, 0.36], pos: [0, 0.15, 0], note: 'shell: hurts while the spikes are up' }]
  : [{ type: 'cylinder', size: [0.36, 0.15], pos: [0, 0.52, 0], note: 'deck: a moving platform to stand on and ride' }, { type: 'cylinder', size: [0.55, 0.3], pos: [0, 0.22, 0], note: 'rim: touching it from the side hurts Pip' }]).concat([headBall((SCALE[size] || SCALE.m)[0]), keyBox((SCALE[size] || SCALE.m)[1]), feet]);

export default {
  id: 'cw_flipshell', label: 'Flipshell', family: 'Clockwork enemies', old: 'cw_flipshell',
  blurb: 'A wind-up tin turtle: two printed shell halves clamped by a brass belt, with a big turning key. Pale deck up, ride it. When it wobbles, hop off: it leaps, rolls over and lands with a red sunburst of spikes on top. The old model drew the spikes on the safe side; now each side shows what it does.',
  build, anims: ['walk', 'idle', 'warn', 'flip', 'bounced'], animate, hitbox,
  views: [{ label: 'Safe side up' }, { label: 'Spikes up', opts: { up: 'spike' }, anims: ['walk', 'idle', 'warn', 'flip'] }],
  sizes: { s: { scale: 0.6, label: 'Tiny Flipshell', note: 'A big head and three spikes.' }, l: { scale: 1.6, label: 'Big Flipshell', note: 'Longer spikes and a larger key.' }, xl: { scale: 2.5, label: 'Huge Flipshell', note: 'A small head, a huge key and a crown of nine spikes. Room for Pip to run about on the deck.' } },
  bounce: 'On the deck the shell sinks between its feet and springs back, and the head and key nod after it. It is a solid platform, so Pip is not thrown up.',
  notes: 'Main colours: GREEN shell, MINT head and boots, CREAM deck and belly rim, RED sunburst, BRASS, INK. No bouncy hitbox on purpose: the old one is a platform to ride. Joint roll turns the shell about Z (0 = deck up, PI = spikes up) with the hinges (hipFL, hipFR, hipBL, hipBR); head, tail and key never roll. In the air each hinge turns outward by half a turn as the shell does, so the feet end up below it again; it needs the hop of 0.46 m (joint base). Joint spikes slides the spikes inside while the deck is up. The roll takes 0.36 s (0.3 s in the old game). The walk fits 1.5 m/s: play it at speed / 1.5. Socket deck is where a rider stands.',
};
