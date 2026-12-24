// Paper Glider: a giant paper dart. One cream sheet with a real thickness, one visible first fold on each wing, two blue fins bent up at the tips.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, TAU, mix, clamp, sstep, THREE } = K;
const PAPER = '#fff6e2', EDGE = '#e6d8bb', BLUE = '#55a6ff', BLUE_EDGE = '#93c9ff';

// ---------- the folded sheet. s = metres out from the crease where body becomes wing, z = along the plane (nose +Z)
const TH = 0.05, NOSE = 1.6, TAIL = -1.4, SF = 1.2, SE = 1.62, DIH = 0.12, FIN = 1.2, FLAP = 0.8;
const lead = (s) => NOSE - 1.72 * s, flapEdge = (s) => mix(-0.6, lead(FLAP), s / FLAP), back = (z) => (NOSE - z) / (NOSE - TAIL);
const foldY = (z) => mix(0.26, 0.52, back(z)), foldX = (z) => mix(0.045, 0.13, back(z));
const N0 = [Math.sin((DIH + 1.4) / 2), Math.cos((DIH + 1.4) / 2), 1 / Math.cos((1.4 - DIH) / 2)], N1 = [Math.sin(DIH + FIN / 2), Math.cos(DIH + FIN / 2), 1 / Math.cos(FIN / 2)];
// a point h metres off the middle of the sheet; the two creases are mitred so the layers stay joined
function at(s, z, h, crease = 0) {
  const a = Math.min(s, SF), x = foldX(z) + a * Math.cos(DIH), y = foldY(z) + a * Math.sin(DIH), e = Math.max(0, s - SF), f = DIH + (s > SF ? FIN : 0), n = crease === 1 ? N0 : crease === 2 ? N1 : [Math.sin(f), Math.cos(f), 1];
  return [x + e * Math.cos(f) - n[0] * n[2] * h, y + e * Math.sin(f) + n[1] * n[2] * h, z];
}
// joints: wing hinges at the crease, tip bends the outer half, fin hinges at the blue fold. [joint index, weight] pairs
const JOINTS = ['craft', 'wingL', 'tipL', 'finL', 'wingR', 'tipR', 'finR'], TIP = 0.62;
const weigh = (sd, s, fin) => { const o = sd < 0 ? 1 : 4; if (s <= 0) return [0, 1, 0, 0]; if (fin) return [o + 2, 1, 0, 0]; const k = sstep(0.3, 0.95, s); return [o, 1 - k, o + 1, k]; };

// two skins: the lit top, and everything that faces down or sideways, which glows a little so paper never looks dirty in the shade
function sheet() {
  const lit = { P: [], C: [], SI: [], SW: [] }, shade = { P: [], C: [], SI: [], SW: [] }, col = {}; const rgb = (c) => (col[c] ||= new THREE.Color(c).toArray());
  const tri = (sd, ...v) => { const { P, C, SI, SW } = v[0].low ? shade : lit; if (sd < 0) v.reverse(); for (const q of v) { P.push(q.p[0] * sd, q.p[1], q.p[2]); const c = rgb(q.c), k = q.k ?? 1; C.push(c[0] * k, c[1] * k * (0.985 + 0.015 * k), c[2] * (k + (1 - k) * 0.12)); const w = weigh(sd, q.s, q.fin); SI.push(w[0], w[2], 0, 0); SW.push(w[1], w[3], 0, 0); } };
  const quad = (sd, a, b, c, d) => { const same = (m, n) => Math.hypot(m.p[0] - n.p[0], m.p[1] - n.p[1], m.p[2] - n.p[2]) < 1e-5; if (!same(a, b) && !same(b, c) && !same(a, c)) tri(sd, a, b, c); if (!same(a, c) && !same(c, d) && !same(a, d)) tri(sd, a, c, d); };
  // a panel: columns across (s), rows from front to back; mk(i, j, side) gives a vertex on the upper (1) or lower (-1) face
  const panel = (sd, nu, nv, mk, rims, edge, under = true) => {
    for (let i = 0; i < nu; i++) { for (let j = 0; j < nv; j++) { quad(sd, mk(i, j, 1), mk(i + 1, j, 1), mk(i + 1, j + 1, 1), mk(i, j + 1, 1)); if (under) quad(sd, mk(i, j, -1), mk(i, j + 1, -1), mk(i + 1, j + 1, -1), mk(i + 1, j, -1)); } }
    const rim = (i, j, u) => ({ ...mk(i, j, u), c: edge, k: 1, low: 0 });
    const side = (l) => { for (let q = 0; q + 1 < l.length; q++) quad(sd, rim(...l[q], 1), rim(...l[q + 1], 1), rim(...l[q + 1], -1), rim(...l[q], -1)); };
    const I = Array.from({ length: nu + 1 }, (_, i) => i), J = Array.from({ length: nv + 1 }, (_, j) => j);
    if (rims.includes('f')) side(I.map((i) => [nu - i, 0])); if (rims.includes('b')) side(I.map((i) => [i, nv])); if (rims.includes('o')) side(J.map((j) => [nu, nv - j])); if (rims.includes('i')) side(J.map((j) => [0, j]));
  };
  for (const sd of [-1, 1]) {
    // wing, with the soft shade painted beside the crease and behind the first fold
    const cols = [0, 0.13, 0.4, 0.62, FLAP, 1.0, SF];
    panel(sd, 6, 3, (i, j, u) => { const s = cols[i], e = s < FLAP ? flapEdge(s) : lead(s), z = [lead(s), e, Math.max(TAIL, e - 0.2 * clamp((FLAP + 0.2 - s) * 5, 0, 1)), TAIL][j]; return { s, p: at(s, z, u * TH / 2, i === 0 ? 1 : i === 6 ? 2 : 0), c: PAPER, k: u > 0 ? (j === 1 && s < FLAP ? 0.66 : i === 0 ? 0.72 : i === 6 ? 0.86 : 1) : mix(0.78, 0.96, clamp(s * 1.6, 0, 1)), low: u < 0 }; }, 'fb', EDGE);
    // the first fold: a second layer lying on the front of the wing
    const fc = [0.02, 0.13, 0.4, 0.62, FLAP];
    panel(sd, 4, 1, (i, j, u) => { const s = fc[i]; return { s, p: at(s, j ? flapEdge(s) : lead(s), TH / 2 + (u > 0 ? TH * 0.9 * (i ? Math.min(1, (FLAP - s) * 4) : 0.12) : 0)), c: PAPER, k: i === 0 ? 0.8 : 1 }; }, 'fbi', EDGE, false);
    // blue fin
    const nc = [SF, SE]; panel(sd, 1, 1, (i, j, u) => ({ s: nc[i], fin: i > 0, p: at(nc[i], j ? TAIL : lead(nc[i]), u * TH / 2, i ? 0 : 2), c: BLUE, k: i ? 1 : 0.86 }), 'fbo', BLUE_EDGE);
    // body side: upper face looks into the slot, lower face is the outside
    panel(sd, 1, 1, (i, j, u) => { const z = i ? (j ? TAIL : NOSE) : (j ? TAIL + 0.12 : 1.22); return { s: 0, p: i ? at(0, z, u * TH / 2, 1) : u > 0 ? [0, 0.1, z] : [0.035, 0, z], c: PAPER, k: u > 0 ? (i ? 0.72 : 0.5) : (i ? 0.78 : 0.96), low: u < 0 }; }, 'fb', EDGE);
    const b = (x, y, z) => ({ s: 0, p: [x, y, z], c: EDGE, k: 0.9 }); quad(sd, b(0, 0, 1.22), b(0, 0, TAIL + 0.12), b(0.035, 0, TAIL + 0.12), b(0.035, 0, 1.22));
    for (const z of [1.22, TAIL + 0.12]) tri(z > 0 ? sd : -sd, ...[[0, 0], [0.035, 0], [0, 0.1]].map(([x, y]) => { const q = b(x, y, z); return q; }));
  }
  return [lit, shade].map(({ P, C, SI, SW }) => { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(P, 3)); g.setAttribute('color', F(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', F(SW, 4)); return K.crease(g, 25); });
}
let geo = null;
const SEAT = 0.26; // where Lad's hips lie, along the plane
function build() {
  const M = new K.Model('paper_glider'), zc = -0.7; M.joint('craft');
  M.each((s, k) => {
    const p0 = at(0, zc, 0), p1 = at(TIP, zc, 0), p2 = at(SF, zc, 0), d = (a, b) => [s * (a[0] - (b ? b[0] : 0)), a[1] - (b ? b[1] : 0), a[2] - (b ? b[2] : 0)];
    M.joint('wing' + k, 'craft', d(p0)); M.joint('tip' + k, 'wing' + k, d(p1, p0)); M.joint('fin' + k, 'tip' + k, d(p2, p1));
    const g = at(0.4, lead(0.4) - 0.04, TH * 0.9); M.socket('grip' + k, 'wing' + k, d(g, p0)); // where his hands close on the front edge
  });
  M.joint('seat', 'craft', [0, foldY(SEAT) + TH, SEAT]);
  geo ||= sheet(); M.skin(geo[0], K.mat('#ffffff', { finish: 'cloth' }), JOINTS, { name: 'paper' }); M.skin(geo[1], K.mat('#ffffff', { finish: 'cloth', emissive: '#ffe9c4', glow: 0.36 }), JOINTS, { name: 'paperUnder' }); return M.bake();
}

// ---------- movement
const FLY_Y = 0.8, ring = (t, hz = 2.2, d = 3.6) => (t < 0 ? 0 : Math.exp(-d * t) * Math.sin(TAU * hz * t));
function animate(root, t, { anim = 'idle' } = {}) {
  const J = root.userData.model.rest(), S = Math.sin, c = J.craft, fly = root.userData.fly;
  // lift every part of a wing: a = whole wing, b = outer half, f = fin (positive is up)
  const wing = (k, a, b, f = 0) => { const s = k === 'R' ? 1 : -1; J['wing' + k].rotation.z = s * a; J['tip' + k].rotation.z = s * b; J['fin' + k].rotation.z = s * f; }, both = (a, b, f) => { wing('L', a, b, f); wing('R', a, b, f); };
  const u = t * TAU / 3.2, float = () => { c.position.y = FLY_Y + 0.07 * S(u); c.rotation.x = 0.04 * Math.cos(u); };
  if (anim === 'bank') {
    float(); const k = S(t * TAU / 4.4), e = Math.sign(k) * Math.pow(Math.abs(k), 0.6), l = S(t * TAU / 4.4 + 0.5); // the tips lead, the body follows
    c.rotation.z = 0.6 * e; c.rotation.y = -0.2 * e; c.position.x = -0.2 * e; wing('R', 0.04 + 0.04 * e, 0.06 - 0.16 * l, -0.2 * l); wing('L', 0.04 - 0.04 * e, 0.06 + 0.16 * l, 0.2 * l);
  } else if (anim === 'dive') {
    float(); c.rotation.x = 0.5 + 0.02 * S(t * 4.4); c.rotation.z = 0.05 * S(t * 2.2); const r = 0.012 * S(t * 34); both(0.08, 0.16 + r, 0.16 - r * 2);
  } else if (anim === 'gust') { // the jump boost: a puff from behind bends the wings up, then they ring out
    const v = t % 1.8, wind = v < 0.22 ? -S(v / 0.22 * Math.PI) : 0, g = Math.exp(-2.6 * Math.max(0, v - 0.22)) * sstep(0.22, 0.34, v), r = ring(v - 0.3, 2.2, 3);
    float(); c.position.z = 0.45 * g + 0.12 * wind; c.position.y += 0.14 * g + 0.05 * wind; c.rotation.x += -0.16 * g - 0.06 * wind; both(0.04 + 0.08 * g + 0.05 * r, 0.05 + 0.3 * g + 0.2 * r + 0.12 * wind, 0.15 * r);
  } else if (anim === 'bounced') { // the wings dip under him, whip up, and settle
    const k = ring(t % 1.6, 2.0, 3.2), l = ring(t % 1.6 - 0.06, 2.0, 3); if (fly) { float(); c.position.y -= 0.24 * k; } else c.position.y = 0.16 * Math.max(0, -k);
    both(-0.11 * k, -0.5 * l, -0.4 * ring(t % 1.6 - 0.12, 2.0, 3)); c.scale.set(1 + 0.12 * Math.max(0, k), 1 - 0.14 * Math.max(0, k), 1);
  } else if (anim === 'glide') {
    float(); c.rotation.z = 0.05 * S(u * 0.5); both(0.03 + 0.02 * S(u - 0.8), 0.05 + 0.07 * S(u - 1.1), 0.05 * S(u - 1.6));
  } else { c.rotation.z = 0.035 * S(t * 1.3); for (const [k, q] of [['L', 0], ['R', 0.9]]) wing(k, 0.012 * S(t * 1.9 + q), 0.045 * S(t * 1.9 + q - 0.5), 0.05 * S(t * 1.9 + q - 1)); } // parked: rocks on its keel in the breeze
}

// ---------- ridden: Lad lies on his belly, chest up, and holds the front edge of each wing
function buildRidden(opts) {
  const root = build(opts), lad = makeLad(); root.userData.fly = true; root.userData.lad = lad; root.userData.J.seat.add(lad.root); animateRidden(root, 0, { anim: 'glide', dt: 10 }); return root;
}
function animateRidden(root, t, { anim = 'glide', dt = 1 / 60 } = {}) {
  const { J, lad } = root.userData, j = lad.joints, S = Math.sin; animate(root, t, { anim }); lad.pose(t, 'stand', dt);
  const rz = J.craft.rotation.z, hit = anim === 'bounced' ? ring(t % 1.6, 2, 3.2) : 0, dive = anim === 'dive' ? 1 : 0, kick = S(t * 3);
  const up = 0.17 - 0.05 * dive + 0.1 * hit; j.hips.rotation.set(Math.PI / 2 - 0.06, 0, 0); j.spine.rotation.set(-up, 0, 0); j.head.rotation.set(-(1.0 - up * 0.35 - 0.1 * dive), 0, -rz * 0.35);
  lad.root.position.set(0, 0.205 - lad.D.hip * 1.25, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) { j['leg' + k].rotation.set(0.08, 0, s * 0.16); j['shin' + k].rotation.set(0.12 + 0.1 * Math.max(0, s * kick), 0, 0); j['foot' + k].rotation.set(1.0, 0, 0); }
  lad.rig.tails.forEach((b, i) => b.forEach((n, m) => { n.rotation.x = (m ? 0.1 : 0.7) + S(t * 10 - m * 1.1 + i) * 0.13; }));
  root.updateMatrixWorld(true); for (const k of 'LR') lad.reach(k, J['grip' + k].getWorldPosition(V3(0, 0, 0)));
}

const boxes = (y) => [
  { type: 'box', size: [0.26, 0.4, 2.7], pos: [0, y, 0], note: 'folded body underneath' },
  { type: 'box', size: [0.7, 0.14, 1.2], pos: [0, y + 0.29, 0.75], rot: [0.087, 0, 0], bouncy: true, note: 'nose' },
  ...[-1, 1].map((s) => ({ type: 'box', size: [1.25, 0.16, 1.45], pos: [s * 0.65, y + 0.45, -0.67], rot: [0.087, 0, s * DIH], bouncy: true, note: 'wing: the springy part' })),
  ...[-1, 1].map((s) => ({ type: 'box', size: [0.2, 0.42, 0.7], pos: [s * 1.38, y + 0.65, -1.05], note: 'fin' }))];
export default {
  id: 'travel_paper_glider', label: 'Paper Glider', family: 'Vehicles', old: 'craft_travel_paper_glider',
  blurb: 'A plain giant paper plane: crisp cream paper, one visible fold on each wing and two blue tail fins. Lad lies on it and holds the front edges.',
  build, animate, anims: ['idle', 'glide', 'bank', 'dive', 'gust', 'bounced'], hitbox: boxes(0),
  views: [{ label: 'Alone' }, { label: 'Ridden by Lad', build: buildRidden, animate: animateRidden, anims: ['glide', 'bank', 'dive', 'gust', 'bounced'], ground: 'none', hitbox: boxes(FLY_Y) }],
  bounce: 'The wings dip under Lad, whip up and flutter flat again; the fins flick last.',
  notes: 'Two skinned meshes on the same joints (top, underside). Joints: craft (height and tilt), wingL/R, tipL/R (outer half bends), finL/R, seat; sockets gripL and gripR on the front edges. L is the -X side. Turn a joint about Z to bend the paper. Set root.userData.fly = true when it is bounced in the air. "gust" is the jump boost.',
};
