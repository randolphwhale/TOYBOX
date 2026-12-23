import { Model, THREE, M, V3, TAU, clamp, mix, sstep, rng, skinGrid, tube, mergeGeos } from '../worldkit.js';
// Second round, plain: a soft bright mat with a few very fat grass blades, and a pair of ears that pops up behind one of them.
// Nodes `pal0..` (the ears). The tufts are one InstancedMesh `tufts`; userData.shake[i] = 0..1 rattles tuft i.
import { plain, shine } from './_plain.js';
const SURF = { // mat, blade root, blade tip, ears
  grass: [0xa6e85a, 0x25a84e, 0x7fe04a, 0xff6f9c], sand: [0xffe09a, 0xe08a2e, 0xffc648, 0x4a6fd8], water: [0x86e2ea, 0x1590b8, 0x4fd6d6, 0xff8a2a],
  cave: [0xb4a6ee, 0x5a48c0, 0x9a86f4, 0xffc83c], snow: [0xffffff, 0x5aa4ea, 0xc2e8ff, 0xff6f9c], sky: [0xffd9ee, 0xe066b4, 0xffa6d8, 0x3f9bf0],
};
const EDGE = 0.09, PERIOD = 4.5;
function plan({ size: [w, , d] = [8, 1, 8] } = {}) {
  const R = rng(12), r = Math.min(w, d) * 0.36, gap = (Math.min(w, d) < 5 ? 1.35 : 2.05) * Math.max(1, Math.sqrt(w * d / 900)), at = [];
  const inside = (x, z, e) => { const a = Math.max(0, Math.abs(x) - w / 2 + r), b = Math.max(0, Math.abs(z) - d / 2 + r); return Math.hypot(a, b) < r - e && Math.abs(x) < w / 2 - e && Math.abs(z) < d / 2 - e; };
  for (let i = 0; i < 6000 && at.length < 260; i++) { const x = (R() - 0.5) * w, z = (R() - 0.5) * d; if (inside(x, z, 0.7) && at.every((q) => Math.hypot(q.x - x, q.z - z) > gap)) at.push({ x, z, s: mix(0.85, 1.15, R()), a: R() * TAU }); }
  const pals = clamp(Math.round(w * d / 50), 1, 5), order = at.map((q, i) => i).sort((i, j) => Math.hypot(at[i].x, at[i].z - d * 0.12) - Math.hypot(at[j].x, at[j].z - d * 0.12));
  const homes = []; for (const i of order) if (homes.length < pals && homes.every((h) => Math.hypot(at[h].x - at[i].x, at[h].z - at[i].z) > 4)) homes.push(i);
  // each pet hides beside its tuft, on the side with the most room
  const spots = homes.map((h) => { const q = at[h]; let best = [q.x, q.z + 0.5], room = -1; for (let k = 0; k < 12; k++) { const x = q.x + Math.sin(k / 12 * TAU) * 0.55, z = q.z + Math.cos(k / 12 * TAU) * 0.55, f = inside(x, z, 0.75) ? Math.min(1.5, ...at.filter((o) => o !== q).map((o) => Math.hypot(o.x - x, o.z - z))) + 0.1 * Math.cos(k / 12 * TAU) : -1; if (f > room) { room = f; best = [x, z]; } } return best; });
  return { w, d, r, at, homes, spots };
}
function mat(P) { // rounded patch with a softly wavy edge
  const { w, d, r } = P, L = [d - 2 * r, Math.PI * r / 2, w - 2 * r, Math.PI * r / 2], per = 2 * (L[0] + L[1] + L[2] + L[3]), n = Math.max(5, Math.round(per / 2.3)), seg = n * 5;
  const edge = (u, e) => { let s = u * per, k = 0; while (s > L[k % 4] + 1e-9 && k < 7) { s -= L[k % 4]; k++; } const f = k > 3 ? -1 : 1, q = k % 4, a = q === 0 ? 0 : q === 1 ? s / r : q === 2 ? Math.PI / 2 : Math.PI / 2 + s / r, W = w / 2 - r, D = d / 2 - r;
    const c = q === 0 ? [W, D - s] : q === 1 ? [W, -D] : q === 2 ? [W - s, -D] : [-W, -D], o = r - e - 0.12 + 0.12 * Math.cos(u * n * TAU); return [f * (c[0] + Math.cos(a) * o), f * (c[1] - Math.sin(a) * o)]; };
  const rows = [[0, 0], [0.02, EDGE * 0.6], [0.16, EDGE]];
  return skinGrid(seg, 2, (u, v) => { const [e, y] = rows[Math.round(v * 2)], [x, z] = edge(u, e); return V3(x, y, z); }, { capB: true });
}
const leaf = (h, w, bend, yaw, lean) => tube([[0, 0, 0.05], [0, h * 0.5, 0.05 + lean + bend * 0.25], [0, h, 0.05 + lean + bend]], (v) => w * [0.65, 1.05, 0.85, 0.05][Math.round(v * 3)], (v) => w * [0.45, 0.6, 0.45, 0.03][Math.round(v * 3)], { seg: 4, rings: 3, caps: false, up: V3(0, 0, 1) }).rotateY(yaw);
function tuft([, root, tip]) { // three fat blades: one tall, two leaning away
  const g = mergeGeos([leaf(1.0, 0.24, 0.14, 0.3, 0), leaf(0.76, 0.23, 0.28, 2.4, 0.12), leaf(0.64, 0.22, 0.3, 4.4, 0.12)]), a = new THREE.Color(root), b = new THREE.Color(tip), k = new THREE.Color(), p = g.attributes.position, c = g.attributes.color, N = g.attributes.normal, v = V3();
  for (let i = 0; i < p.count; i++) { p.setY(i, Math.max(0, p.getY(i))); k.copy(a).lerp(b, sstep(0.05, 0.75, p.getY(i))); c.setXYZ(i, k.r, k.g, k.b); v.fromBufferAttribute(N, i); v.y += 0.5; v.normalize(); N.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler();
function pose(g, t) {
  const { P, tufts, shake } = g.userData, frac = (x) => ((x % 1) + 1) % 1;
  P.homes.forEach((h, i) => {
    const o = g.getObjectByName('pal' + i), f = frac(t / PERIOD + 0.1 + i * 0.37), up = sstep(0.2, 0.25, f) * (1 - sstep(0.72, 0.76, f)); if (!o) return;
    shake[h] = Math.max(sstep(0, 0.03, f) * (1 - sstep(0.18, 0.3, f)), sstep(0.7, 0.74, f) * (1 - sstep(0.78, 0.9, f)));
    const over = 0.18 * Math.sin(Math.PI * clamp((f - 0.22) / 0.1)); o.visible = up > 0.02; o.scale.set(1.2, 1.2 * Math.max(0.02, up + over), 1.2);
    for (const [j, s] of [-1, 1].entries()) { const tw = Math.exp(-(((f - 0.42 - j * 0.12) * 40) ** 2)); g.getObjectByName('ear' + i + 'LR'[j]).rotation.z = -s * (0.14 + 0.35 * tw + 0.04 * Math.sin(t * 3)); }
  });
  P.at.forEach((q, i) => { const k = shake[i], w = 0.05 * Math.sin(t * 1.4 + q.x * 0.6 + q.z * 0.4); eu.set(w + k * 0.2 * Math.sin(t * 34), q.a, w * 0.6 + k * 0.16 * Math.sin(t * 29 + 1)); tufts.setMatrixAt(i, m4.compose(V3(q.x, EDGE - 0.03, q.z), q4.setFromEuler(eu), V3(q.s, q.s * (1 + 0.08 * k), q.s))); });
  tufts.instanceMatrix.needsUpdate = true;
}
function build(opts = {}) {
  const P = plan(opts), S = SURF[opts.surface] || SURF.grass, m = new Model();
  m.add(mat(P), plain(S[0]), { ao: false, shadow: false });
  P.homes.forEach((h, i) => {
    const n = m.node('pal' + i, [P.spots[i][0], EDGE - 0.02, P.spots[i][1]]), W = [0.1, 0.13, 0.16, 0.15, 0.03], at = (k, a) => (v) => k * a[Math.round(v * 4)];
    for (const s of [-1, 1]) m.add(tube([[0, 0, 0], [0, 0.34, 0], [0, 0.66, 0.03]], at(1, W), at(0.55, W), { seg: 7, rings: 4, caps: false, up: V3(0, 0, 1) }), shine(S[3]), { in: m.node('ear' + i + (s < 0 ? 'L' : 'R'), [s * 0.17, 0.24, 0], n), ao: false });
    m.add(new THREE.SphereGeometry(0.36, 10, 3, 0, TAU, 0, Math.PI / 2), shine(S[3]), { in: n, ao: false });
  });
  const g = m.done({ ao: 0 }), tufts = new THREE.InstancedMesh(tuft(S), M(0xffffff), P.at.length); tufts.name = 'tufts'; tufts.castShadow = P.at.length < 60; tufts.receiveShadow = true; tufts.geometry.userData.worldUV = true;
  g.add(tufts); Object.assign(g.userData, { P, tufts, shake: P.at.map(() => 0) }); pose(g, 0.6); tufts.computeBoundingSphere(); tufts.boundingSphere.radius += 0.6; return g;
}
export default {
  id: 'bt_zone', label: 'Encounter Grass', family: 'Pets, quests and exploration', size: [8, 1, 8], build, animate: pose,
  variants: [{ label: 'Grass, 8 x 8 m', opts: {} }, { label: 'Grass, big, 16 x 12 m', opts: { size: [16, 1, 12] } }, { label: 'Sand, small, 3.5 x 3.5 m', opts: { surface: 'sand', size: [3.5, 1, 3.5] } }, { label: 'Water', opts: { surface: 'water' } }, { label: 'Cave', opts: { surface: 'cave' } }, { label: 'Snow', opts: { surface: 'snow' } }, { label: 'Sky', opts: { surface: 'sky' } }],
  hitbox: (opts = {}) => { const [w, , d] = opts.size || [8, 1, 8]; return [{ type: 'box', size: [w, 1, d], pos: [0, 0, 0], sensor: true, note: 'wild pets appear here; walk straight through' }]; },
  notes: 'A soft bright mat with a few very fat blades of grass. Now and then one tuft shakes and two big ears and the top of a round head pop up beside it. Nothing is solid. A bigger patch gets more tufts and more ears, never stretched ones. The six ground looks only change the colours.',
};
