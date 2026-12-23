// Buzz Saw: a claw-toothed circular blade that runs up and down a slotted toy railway.
// Origin = START of the run on the ground (like the old part), the blade's axle rides 0.3 m above it. opts.offset = where the run ends.
import { Model, THREE, TAU, V3, C, M, mats, lathe, rbox, spread, picture, mix, sstep, smooth } from '../worldkit.js';

const AXLE = 0.3, TIP = 1.05, TEETH = 10, REACH = 1.08; // REACH: how far the slot runs past the axle at each end, so the teeth never touch a stop
const deg = Math.PI / 180;
const endOf = (o = {}) => o.offset || [0, 0, o.length ?? 6];

// Where the track lies: its own frame has Z along the run and Y towards the blade. Works flat, sloped and straight up.
function frame(o) {
  const e = V3(...endOf(o)), len = e.length(), flat = Math.hypot(e.x, e.z), yaw = flat > 0.1 ? Math.atan2(e.x, e.z) : 0;
  const F = len > 0.01 ? e.clone().divideScalar(len) : V3(0, 0, 1), R = flat > 0.1 ? V3(Math.cos(yaw), 0, -Math.sin(yaw)) : V3(-Math.sign(F.y) || 1, 0, 0), U = F.clone().cross(R);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F)), mid = e.clone().multiplyScalar(0.5).add(V3(0, AXLE, 0)).addScaledVector(U, -AXLE);
  return { e, len, yaw, q, mid };
}

// ------------------------------------------------------------------ blade
const polar = (r, a) => [Math.cos(Math.PI / 2 + a * deg) * r, Math.sin(Math.PI / 2 + a * deg) * r];
// One swept claw. Rows run from the root (tucked under the collar) to the point; across each row: hooked cutting edge with a wide
// ground bevel, flat face, softer back bevel. Thick at the root, thin at the tip.
function tooth() {
  const h = 180 / TEETH, tip = polar(TIP, -h * 1.05), bez = (a, c, b) => (t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };
  const front = bez(polar(0.76, -h), polar(0.85, -h * 0.02), tip), back = bez(polar(0.76, h), polar(1.05, h * 0.55), tip), N = 7, rows = [[polar(0.6, -h), polar(0.6, h), 0.066]];
  for (let k = 0; k <= N; k++) { const t = k / N; rows.push([front(t), back(t), mix(0.072, 0.02, Math.pow(t, 1.4))]); }
  const G = rows.map(([a, b, z], k) => { const w = Math.hypot(a[0] - b[0], a[1] - b[1]), at = (f) => [mix(a[0], b[0], f), mix(a[1], b[1], f)], e = k < N + 1 ? z * 0.32 : z * 0.6, f0 = Math.min(0.36, 0.062 / Math.max(w, 0.01)), f1 = Math.min(0.3, 0.036 / Math.max(w, 0.01));
    return [[...a, e], [...at(f0), z], [...at(1 - f1), z], [...b, e], [...b, -e], [...at(1 - f1), -z], [...at(f0), -z], [...a, -e]]; });
  const pos = []; for (let k = 0; k < G.length - 1; k++) for (let i = 0; i < 8; i++) { const a = G[k][i], b = G[k][(i + 1) % 8], c = G[k + 1][i], d = G[k + 1][(i + 1) % 8]; pos.push(...a, ...c, ...b, ...b, ...c, ...d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeBoundingBox(); return smooth(g, 0.86);
}
const DISH = 0.62;
const swirl = () => picture('sawDish', 256, 256, (g, w) => {
  const c = w / 2, R = (r) => r / DISH * c, disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, R(r), 0, TAU); g.fill(); };
  g.fillStyle = '#ee3a30'; g.fillRect(0, 0, w, w); disc(0.6, '#ee3a30'); g.fillStyle = '#fffaf0';
  for (let i = 0; i < 5; i++) { g.save(); g.translate(c, c); g.rotate(i / 5 * TAU); g.beginPath(); g.moveTo(R(0.24), 0); g.quadraticCurveTo(R(0.42), R(0.02), R(0.4), R(0.36)); g.arc(0, 0, R(0.538), 0.733, 0.733 + 0.5, false); g.quadraticCurveTo(R(0.2), R(0.28), R(0.12), R(0.2)); g.closePath(); g.fill(); g.restore(); }
  disc(0.29, '#ffc928'); disc(0.255, '#7d1c33');
});
function blade() {
  const m = new Model(), mover = m.node('mover', [0, AXLE, 0]), spin = m.node('spin', [0, 0, 0], mover), turn = [0, Math.PI / 2, 0];
  const steel = M(0xe6eefa, { kind: 'metal', reflect: 0.35 }), t = tooth();
  for (let i = 0; i < TEETH; i++) { const g = t.clone().rotateZ(i / TEETH * TAU), gold = i === 0; m.add(g, gold ? mats.gold() : steel, { in: spin, r: turn, shade: (x, y, z) => { const r = Math.hypot(x, y), k = gold ? 1.1 : 1; return k * mix(0.62, 1, sstep(0.66, 0.95, r)) * (Math.abs(z) < 0.034 && r > 0.72 ? 1.18 : 0.86); } }); }
  // steel collar that grips the teeth, then the dished, painted plate inside it
  for (const s of [1, -1]) {
    const col = lathe([[0.7, 0.05], [0.69, 0.1], [0.58, 0.105], [0.55, 0.06]], { seg: 32, fillet: 0.025, steps: 1 }).rotateX(Math.PI / 2);
    m.add(col, steel, { in: spin, tone: 0x9fb4d8, r: [0, s * Math.PI / 2, 0] });
    const d = lathe([[0.6, 0.086], [0.42, 0.05], [0.2, 0.036], [0, 0.036]], { seg: 24, fillet: 0.08, steps: 1 }), p = d.attributes.position, u = d.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) / DISH / 2, 0.5 + p.getZ(i) / DISH / 2 * s);
    m.add(d.rotateX(Math.PI / 2), M(0xffffff, { tex: swirl() }), { in: spin, r: [0, s * Math.PI / 2, 0] });
    const hub = lathe([[0.24, 0.03], [0.24, 0.07], [0.225, 0.09], [0.19, 0.092], [0.18, 0.075], ...[0, 1, 2, 3, 4, 5].map((i) => [0.18 * Math.cos(i * 18 * deg), 0.1 + 0.155 * Math.sin(i * 18 * deg)])], { seg: 18, fillet: 0 }).rotateX(Math.PI / 2);
    m.add(hub, mats.gold(), { in: spin, r: [0, s * Math.PI / 2, 0] });
  }
  return m.done({ ground: false, ao: 0.45 });
}

// ------------------------------------------------------------------ track
// Chunky bar with a shaped cross-section [x, y], one per side of the slot.
const RAIL = [[0.335, 0.02], [0.185, 0.02], [0.185, 0.125], [0.205, 0.155], [0.235, 0.165], [0.275, 0.158], [0.305, 0.13], [0.335, 0.05], [0.335, 0.02]];
const TIE = [[0.425, 0], [0.2, 0], [0.2, 0.09], [0.395, 0.09], [0.425, 0.06]];
function railSeg(len, fat = 0, prof = RAIL) { // one length of rail with a soft chamfer at both ends, so every joint catches the light
  const cx = 0.26, b = 0.022, S = [[-len / 2, 1], [-len / 2 + b, 0], [len / 2 - b, 0], [len / 2, 1]], pos = [], n = prof.length;
  const P = S.map(([z, k]) => prof.map(([x, y]) => [cx + (x - cx) * (1 + fat * 6), y + (y > 0.03 ? fat : 0)]).map(([x, y]) => [k ? cx + (x - cx) * 0.75 : x, k ? y - Math.max(0, y - 0.05) * 0.2 : y, z])), tri = (a, c, d) => pos.push(...a, ...d, ...c);
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const o = (i + 1) % n, a = P[j][i], c = P[j][o], d = P[j + 1][i], e = P[j + 1][o]; tri(a, c, d); tri(c, e, d); }
  for (const [j, f] of [[0, 1], [3, 0]]) for (let i = 1; i < n - 1; i++) f ? tri(P[j][0], P[j][i + 1], P[j][i]) : tri(P[j][0], P[j][i], P[j][i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
function stopGeo() { // horseshoe bumper: striped, taller than the rail, open towards the blade
  const S = [[0.36, 0.015], [0.18, 0.015], [0.18, 0.2], [0.205, 0.235], [0.25, 0.25], [0.31, 0.235], [0.345, 0.19], [0.365, 0.06], [0.36, 0.015]], L = 0.17, N = 10, path = [[-1, -L, 1]];
  path.push([-1, -L + 0.03, 0]); for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + i / N * Math.PI; path.push([Math.sin(a), 0, 0, Math.cos(a)]); } path.push([1, -L + 0.03, 0], [1, -L, 1]);
  const at = ([sx, z, k, cz = 0]) => S.map(([r, y]) => { const q = k ? 0.27 + (r - 0.27) * 0.72 : r; return [sx * q, k ? y * 0.86 : y, z + cz * q]; }), P = path.map(at), pos = [], col = [], n = S.length, tri = (a, b, c, k) => { pos.push(...a, ...c, ...b); const h = new THREE.Color(k); for (let i = 0; i < 3; i++) col.push(h.r, h.g, h.b); };
  for (let j = 0; j < P.length - 1; j++) { const k = [3, 4, 9, 10].includes(j) ? C.cream : C.red; for (let i = 0; i < n - 1; i++) { tri(P[j][i], P[j + 1][i], P[j][i + 1], k); tri(P[j][i + 1], P[j + 1][i], P[j + 1][i + 1], k); } }
  for (const [j, f] of [[0, 0], [P.length - 1, 1]]) for (let i = 1; i < n - 1; i++) f ? tri(P[j][0], P[j][i + 1], P[j][i], C.red) : tri(P[j][0], P[j][i], P[j][i + 1], C.red);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return smooth(g);
}
export default {
  id: 'saw', label: 'Buzz Saw', family: 'Hazards', size: [1.8, 1.2, 1.8],
  // offset: [x, y, z] end of the run (the old "Track end" setting). length: shorthand for a straight run along Z.
  build(opts = {}) {
    const { len, yaw, q, mid } = frame(opts), m = new Model(), tr = m.node('track', mid.toArray()); tr.quaternion.copy(q);
    const paint = M(0xffffff, { tex: 'paint' }), wood = mats.wood(C.wood), half = len / 2 + REACH, strap = smooth(railSeg(0.17, 0.02)), tie = smooth(railSeg(0.25, 0, TIE), 0.8);
    // rails: repeated lengths, one tie under every joint
    const run = 2 * half - 0.5, segs = spread(run, 0.95);
    for (const { x: z, p } of segs) { const g = smooth(railSeg(p)); for (const s of [0, Math.PI]) m.add(g, paint, { in: tr, p: [0, 0, z], r: [0, s, 0], tone: C.yellow }); }
    for (let i = 0; i <= segs.length; i++) { const z = -run / 2 + i * segs[0].p; if (i === 0 || i === segs.length) continue;
      for (const s of [-1, 1]) { m.add(tie, wood, { in: tr, p: [0, 0, z], r: [0, (s > 0 ? 0 : Math.PI) + ((i * 37 + s) % 7 - 3) * 0.015, 0], tone: i % 2 ? 0xffffff : 0xf0dcc4 });
        m.add(strap, paint, { in: tr, p: [0, 0, z], r: [0, s > 0 ? 0 : Math.PI, 0], tone: C.red }); } }
    // inlaid slot: a dark bed with a deep groove down the middle
    m.add(rbox(0.4, 0.03, 2 * half - 0.1, 0.012, { seg: 1 }), paint, { in: tr, p: [0, 0.022, 0], tone: 0x3a3f6b });
    m.add(rbox(0.17, 0.02, 2 * half - 0.2, 0.004, { seg: 1 }), paint, { in: tr, p: [0, 0.036, 0], tone: 0x171628 });
    // rounded end stops hugging the end of the slot
    for (const s of [1, -1]) m.add(stopGeo(), paint, { in: tr, p: [0, 0, s * (half - 0.2)], r: [0, s > 0 ? 0 : Math.PI, 0] });
    const g = m.done({ ao: 0.6 }), b = blade(); const mover = b.getObjectByName('mover'); mover.rotation.y = yaw; g.add(mover); return g;
  },
  // Same motion as the game: ease from end to end, wait, come back; the blade never stops turning.
  animate(group, t, opts = {}) {
    const { e, len } = frame(opts), T = Math.max(0.05, len / (opts.speed ?? 4)), P = opts.pause ?? 0.3, k = t % (2 * (T + P)), s = k < T ? k / T : k < T + P ? 1 : k < 2 * T + P ? 1 - (k - T - P) / T : 0, w = s * s * (3 - 2 * s);
    group.getObjectByName('mover').position.set(e.x * w, AXLE + e.y * w, e.z * w); group.getObjectByName('spin').rotation.x = -(t * 18) % TAU;
  },
  variants: [
    { label: 'Normal, 6 m', opts: {} },
    { label: 'Short, 2 m', opts: { offset: [0, 0, 2] } },
    { label: 'Long, 14 m', opts: { offset: [0, 0, 14], speed: 6 } },
    { label: 'Sideways, 5 m', opts: { offset: [5, 0, 0] } },
    { label: 'Uphill', opts: { offset: [0, 2.5, 5] } },
    { label: 'Straight up a wall', opts: { offset: [0, 4, 0] } },
  ],
  hitbox: (opts = {}) => {
    const { len, yaw, q, mid } = frame(opts), rot = new THREE.Euler().setFromQuaternion(q), side = V3(Math.cos(yaw), 0, -Math.sin(yaw)), br = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), side));
    const stop = (s) => V3(0, 0, s * (len / 2 + REACH - 0.02)).applyQuaternion(q).add(mid).toArray(), rr = [rot.x, rot.y, rot.z];
    return [
      { type: 'box', size: [0.7, 0.16, len + 2 * REACH + 0.3], pos: mid.toArray(), rot: [rot.x, rot.y, rot.z], note: 'track: solid, low enough to walk over' },
      ...[1, -1].map((s) => ({ type: 'box', size: [0.72, 0.25, 0.38], pos: stop(s), rot: rr, note: 'rounded end stop' })),
      { type: 'cylinder', size: [0.95, 0.24], pos: [-side.x * 0.12, AXLE, -side.z * 0.12], rot: [br.x, br.y, br.z], hurts: true, note: 'blade: moves with the "mover" node' },
    ];
  },
  notes: 'A thick steel blade with ten curved claws and a red and cream swirl in its dished middle. One claw is a gold replacement. It spins and slides along a yellow toy railway with rounded red stops. The rail pieces and wooden ties repeat, so any track length or direction works, even uphill or up a wall. The track is solid but low enough to walk over, and touching the blade hurts.',
};
