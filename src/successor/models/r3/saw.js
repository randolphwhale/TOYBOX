// Buzz Saw, third round, calmer: one hooked steel blade with a dark centre plate and a red hub, running along a plain black track
// between two yellow rails that close at each end.
// Origin = START of the run on the ground; the axle rides 0.3 m above it. opts.offset = where the run ends.
import { M, Model, THREE, TAU, V3, lathe, smooth } from '../worldkit.js';
const AXLE = 0.3, HALF = 0.42, TOP = 0.16, RAIL = 0.12, BED = 0.06, SLOT = 0.1, REACH = 1.07 + RAIL; // HALF, TOP: half width and height of the track; RAIL: width of a rail; REACH: how far the track goes on past the axle, so the teeth just clear its end
const STEEL = 0xdbe6ff, RED = 0xe8322f, YELLOW = 0xffcf21, BLACK = 0x2b2a40, FACE = 0.7; // FACE: the flat of the blade is this much darker than its ground edge
const gloss = (c, glow) => M(c, { kind: 'gloss', glow, reflect: 0.03, rim: 0.12 }), black = () => M(BLACK, { rim: 0 });
const endOf = (o = {}) => o.offset || [0, 0, o.length ?? 6];
// The track's own frame has Z along the run and Y towards the blade. Works flat, sloped and straight up.
function frame(o) {
  const e = V3(...endOf(o)), len = e.length(), flat = Math.hypot(e.x, e.z), yaw = flat > 0.1 ? Math.atan2(e.x, e.z) : 0;
  const F = len > 0.01 ? e.clone().divideScalar(len) : V3(0, 0, 1), R = flat > 0.1 ? V3(Math.cos(yaw), 0, -Math.sin(yaw)) : V3(-Math.sign(F.y) || 1, 0, 0), U = F.clone().cross(R);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F)), mid = e.clone().multiplyScalar(0.5).add(V3(0, AXLE, 0)).addScaledVector(U, -AXLE);
  return { len, yaw, q, mid, e };
}

// Flat faces between rings of points, each ring anticlockwise seen from the end the rings climb towards. shades[k] = brightness from ring k to the next
function shell(rings, shades, caps = []) {
  const P = [], C = [], put = (s, ...pts) => { for (const p of pts) { P.push(...p); C.push(s, s, s); } };
  shades.forEach((s, k) => rings[k].forEach((p, i) => { const A = rings[k], B = rings[k + 1], j = (i + 1) % A.length; put(s, p, A[j], B[j], p, B[j], B[i]); }));
  for (const [ring, tris, s, flip] of caps) for (const [a, b, c] of tris) put(s, ring[a], ring[flip ? c : b], ring[flip ? b : c]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return smooth(g, 0.97);
}
const fan = (n) => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);

// ---------- the blade: hooked teeth that lead with their cutting face, and one bright ground edge all round
const TEETH = 9, GROUND = 0.05, TOOTH = [[0, 1.05], [0.42, 0.93], [0.86, 0.79], [1.08, 0.83]]; // [share of the pitch, radius] from the tip down the back into the gullet
const RIM = Array.from({ length: TEETH }, (_, i) => TOOTH.map(([u, r]) => { const a = (i + u) / TEETH * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; })).flat();
const EDGE = RIM.map((p, i) => { // the rim moved inwards by the width of the ground edge
  const inward = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [-y / l, x / l]; }, n = RIM.length, a = inward(RIM[(i + n - 1) % n], p), b = inward(p, RIM[(i + 1) % n]), k = GROUND / (1 + a[0] * b[0] + a[1] * b[1]);
  return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
});
function blade() {
  const at = (l, x) => l.map(([y, z]) => [x, y, z]), T = 0.055, E = 0.014, L = 1.15, tris = THREE.ShapeUtils.triangulateShape(EDGE.map((p) => new THREE.Vector2(...p)), []), rings = [at(EDGE, -T), at(RIM, -E), at(RIM, E), at(EDGE, T)];
  return shell(rings, [L, L, L], [[rings[0], tris, FACE, true], [rings[3], tris, FACE]]);
}
const hexagon = (r, x) => Array.from({ length: 6 }, (_, i) => [x, Math.cos(i / 6 * TAU) * r, Math.sin(i / 6 * TAU) * r]);

function build(opts = {}) {
  const { len, yaw, q, mid } = frame(opts), m = new Model(), tr = m.node('track', mid.toArray()), Z = len / 2 + REACH, b = 0.022; tr.quaternion.copy(q);
  const loop = ([inset, y]) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => [x * (HALF - inset), y, z * (Z - inset)]);
  m.add(shell([[0, 0], [0, TOP - b], [b, TOP], [RAIL - b, TOP], [RAIL, TOP - b], [RAIL, BED]].map(loop), [1, 1, 1, 1, 1]), gloss(YELLOW, 0.24), { in: tr, ao: false });
  // A flat track lies on the ground, so its bed is closed. A sloped one shows its underside: there the blade runs in an open slot
  const pad = (x0, x1, z, y) => [[x1, y, z], [x1, y, -z], [x0, y, -z], [x0, y, z]], floor = loop([RAIL, BED]), under = loop([0, 0]), slot = Math.abs(endOf(opts)[1]) > 0.01, zs = Z - RAIL - 0.02;
  if (!slot) m.add(shell([floor], [], [[floor, fan(4), 1], [under, fan(4), 1, true]]), black(), { in: tr, ao: false });
  else { const hole = (y) => pad(-SLOT, SLOT, zs, y), ring4 = [0, 1, 2, 3].flatMap((k) => { const n = (k + 1) % 4; return [[k, n, n + 4], [k, n + 4, k + 4]]; }), top = [...floor, ...hole(BED)], low = [...under, ...hole(0)];
    m.add(shell([hole(BED), hole(0)], [1], [[top, ring4, 1], [low, ring4, 1, true]]), black(), { in: tr, ao: false }); }
  const mover = m.node('mover', [0, AXLE, 0], m.root, [0, yaw, 0]), spin = m.node('spin', [0, 0, 0], mover);
  m.add(blade(), gloss(STEEL, 0.2), { in: spin, ao: false });
  const plate = [[0.46, -0.075], [0.48, -0.055], [0.48, 0.055], [0.46, 0.075]].map(([r, x]) => hexagon(r, x));
  m.add(shell(plate, [3, 1.6, 3], [[plate[0], fan(6), 1.6, true], [plate[3], fan(6), 1.6]]), black(), { in: spin, ao: false });
  for (const s of [1, -1]) m.add(lathe([[0.22, 0.07], [0.22, 0.17], [0.19, 0.2], [0, 0.2]], { seg: 16, fillet: 0, cos: 0.8 }), gloss(RED, 0.2), { in: spin, r: [0, 0, -s * Math.PI / 2], ao: false });
  return m.done({ ao: 0 });
}

export default {
  palette: [{ key: 'blade', label: 'Blade', design: '#dbe6ff', shades: ['#99a1b3'] }, { key: 'hub', label: 'Hub', design: '#e8322f', shades: [] }, { key: 'rails', label: 'Rails', design: '#ffcf21', shades: [] }, { key: 'plates', label: 'Track and centre plate', design: '#2b2a40', shades: ['#454366'] }],
  id: 'saw', label: 'Buzz Saw', family: 'Hazards', size: [1.8, 1.2, 1.8], build,
  // the game's motion: ease from end to end, wait, come back; the blade never stops
  animate(g, t, opts = {}) {
    const { e, len } = frame(opts), T = Math.max(0.05, len / (opts.speed ?? 4)), P = opts.pause ?? 0.3, k = t % (2 * (T + P)), s = k < T ? k / T : k < T + P ? 1 : k < 2 * T + P ? 1 - (k - T - P) / T : 0, w = s * s * (3 - 2 * s);
    g.getObjectByName('mover').position.set(e.x * w, AXLE + e.y * w, e.z * w); g.getObjectByName('spin').rotation.x = -(t * 18) % TAU;
  },
  variants: [{ label: 'Normal, 6 m', opts: {} }, { label: 'Short, 2 m', opts: { offset: [0, 0, 2] } }, { label: 'Long, 14 m', opts: { offset: [0, 0, 14], speed: 6 } }, { label: 'Uphill', opts: { offset: [0, 2.5, 5] } }, { label: 'Straight up a wall', opts: { offset: [0, 4, 0] } }],
  hitbox: (opts = {}) => {
    const { len, yaw, q, mid } = frame(opts), r = new THREE.Euler().setFromQuaternion(q), side = V3(Math.cos(yaw), 0, -Math.sin(yaw)), b = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), side));
    const disc = (rad, half, note) => ({ type: 'cylinder', size: [rad, half * 2], pos: [-side.x * half, AXLE, -side.z * half], rot: [b.x, b.y, b.z], hurts: true, note });
    return [{ type: 'box', size: [HALF * 2, TOP, len + 2 * REACH], pos: mid.toArray(), rot: [r.x, r.y, r.z], note: 'track: solid, low enough to walk over' },
      disc(0.97, 0.08, 'blade: moves with the "mover" node'), disc(0.22, 0.2, 'hub: moves with the "mover" node')];
  },
  blurb: 'A hooked steel saw blade with a red hub, racing along a black track between two yellow rails.',
  notes: 'One steel blade with nine hooked teeth and a bright ground edge, a plain dark centre plate and a red hub. The track is a black bed inside a yellow rail that closes at both ends. It can run any length or direction and is safe to walk over; the blade and its hub hurt.',
};
