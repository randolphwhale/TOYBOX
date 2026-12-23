// Wooden crate: a chunky wooden box with a thick frame. One mesh, two flat browns, a slight barrel swell.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix } = K;
const H = 0.45, B = 0.05, IN = 0.33, SLOPE = 0.03, DEEP = 0.045, SWELL = 0.02; // half size, outer bevel, frame opening, its bevel, panel depth, swell
const FRAME = '#8f4f22', PANEL = '#eba84e';
const rgb = (c) => new K.THREE.Color(c).toArray();
const wood = () => K.mat('#ffffff', { finish: 'matte', vertexColors: true, rim: 0.03 });

// a small mesh writer: polygons are given in any order round their rim and turned to face `out`
function writer() {
  const P = [], N = [], C = [];
  return {
    face(pts, nors, color, out) {
      const c = rgb(color), w = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).dot(out) > 0;
      for (let i = 1; i < pts.length - 1; i++) for (const k of w ? [0, i, i + 1] : [0, i + 1, i]) { P.push(...pts[k].toArray()); N.push(...(Array.isArray(nors) ? nors[k] : nors).toArray()); C.push(...c); }
    },
    geo() { const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(C, 3)); return g; },
  };
}

function crateGeo() {
  const W = writer(), O = H - B, X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1);
  const at = (p) => { const s = 1 - SWELL / H * (p.y / H) ** 2; return V3(p.x * s, p.y + H, p.z * s); }; // widest at half height
  const mixv = (a, u, b, v, n, d) => at(V3(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(n, d));
  for (const [n, u, v] of [[Z, X, Y], [Z.clone().negate(), X, Y], [X, Z, Y], [X.clone().negate(), Z, Y], [Y, X, Z], [Y.clone().negate(), X, Z]]) {
    const p = (a, b, d) => mixv(u, a, v, b, n, d), side = n.y === 0, I2 = IN - SLOPE;
    for (const s of [-1, 1]) {
      W.face([p(-O, s * O, H), p(O, s * O, H), p(IN, s * IN, H), p(-IN, s * IN, H)], n, FRAME, n);
      W.face([p(s * O, -O, H), ...(side ? [p(s * O, 0, H)] : []), p(s * O, O, H), p(s * IN, IN, H), p(s * IN, -IN, H)], n, FRAME, n);
      const a = n.clone().addScaledVector(v, -s).normalize(), b = n.clone().addScaledVector(u, -s).normalize();
      W.face([p(-IN, s * IN, H), p(IN, s * IN, H), p(I2, s * I2, H - DEEP), p(-I2, s * I2, H - DEEP)], a, FRAME, a);
      W.face([p(s * IN, -IN, H), p(s * IN, IN, H), p(s * I2, I2, H - DEEP), p(s * I2, -I2, H - DEEP)], b, FRAME, b);
    }
    // three planks with two broad lines between them, all one flat surface. Lid and underside are plain
    const cuts = side ? [-I2, -0.12, -0.083, 0.083, 0.12, I2] : [-I2, I2];
    cuts.slice(1).forEach((c, i) => W.face([p(cuts[i], -I2, H - DEEP), p(c, -I2, H - DEEP), p(c, I2, H - DEEP), p(cuts[i], I2, H - DEEP)], n, i % 2 ? FRAME : PANEL, n));
  }
  // rounded outer edges and corners: each point keeps the normal of the face it touches
  for (const [a, b, c] of [[X, Z, Y], [X, Y, Z], [Y, Z, X]]) for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const na = a.clone().multiplyScalar(i), nb = b.clone().multiplyScalar(j), q = (h) => [mixv(na, H, nb, O, c, h), mixv(na, O, nb, H, c, h)], ks = c === Y ? [-O, 0, O] : [-O, O];
    ks.slice(1).forEach((k, m) => { const [p0, p1] = q(ks[m]), [p2, p3] = q(k); W.face([p0, p1, p3, p2], [na, nb, nb, na], FRAME, na.clone().add(nb)); });
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) W.face([at(V3(x * H, y * O, z * O)), at(V3(x * O, y * H, z * O)), at(V3(x * O, y * O, z * H))], [V3(x, 0, 0), V3(0, y, 0), V3(0, 0, z)], FRAME, V3(x, y, z));
  return W.geo();
}
let GEO = null;
export function crate() { const M = new K.Model('base_crate'); M.joint('sway'); M.add(GEO ??= crateGeo(), wood(), 'sway', { name: 'crate' }); return M; }

function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}

// ---------- carried: hugged against his front, a mitten round each near corner, his face looking over the lid
const HOLD = { at: V3(0, 0.3, 0.8), palm: V3(0.5, 0.74, 0.29) }, w0 = V3();
function hug(g, t) { const { pip, box } = g.userData, J = pip.joints, b = Math.sin(t * 2.1) * 0.006; J.head.rotation.set(-0.12 + b, Math.sin(t * 0.7) * 0.08, 0); J.hips.position.y = pip.D.hip; J.spine.rotation.set(-0.06, 0, 0); box.position.copy(HOLD.at); box.position.y += b; g.updateMatrixWorld(true); for (const [k, s] of [['L', -1], ['R', 1]]) pip.reach(k, w0.set(s * HOLD.palm.x, HOLD.palm.y + b, HOLD.palm.z).applyMatrix4(g.matrixWorld)); }
function buildCarried() { const g = new K.THREE.Group(), pip = makePip(), box = crate().bake(); g.add(pip.root, box); Object.assign(g.userData, { pip, box }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }

// ---------- broken: four frame beams and four planks, one bone each, one draw call
const LOOP = 3.2, POP = 0.14, GONE = 1.9, BACK = 2.6, UP = V3(0, 1, 0);
function boardGeo(l, h, w, color) { // lies flat along X, top edges bevelled, 20 triangles
  const W = writer(), b = 0.03, R = [[-h / 2, -w / 2], [h / 2 - b, -w / 2], [h / 2, -w / 2 + b], [h / 2, w / 2 - b], [h / 2 - b, w / 2], [-h / 2, w / 2]].map(([y, z]) => [y, z]);
  R.forEach(([y, z], i) => { const [y2, z2] = R[(i + 1) % 6], n = V3(0, z2 - z, y - y2).normalize(); W.face([V3(-l / 2, y, z), V3(l / 2, y, z), V3(l / 2, y2, z2), V3(-l / 2, y2, z2)], n, color, n); });
  for (const s of [-1, 1]) W.face(R.map(([y, z]) => V3(s * l / 2, y, z)), V3(s, 0, 0), color, V3(s, 0, 0));
  return W.geo();
}
export function buildBroken() {
  const M = new K.Model('base_crate_broken'), r = K.rng(7), L = [], geos = [], stand = new K.THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const beam = i % 2 === 1, a = i / 8 * TAU, h = beam ? 0.14 : 0.08, d = beam ? 0.5 : 0.36, e = beam ? 1.15 : 0.72, ea = a + (r() - 0.5) * 0.3;
    const p = { name: 'board' + i, c: V3(Math.sin(a) * d, H, Math.cos(a) * d), end: V3(Math.sin(ea) * e, h / 2, Math.cos(ea) * e), top: 0.7 + r() * 0.5, fly: 0.6 + r() * 0.12, axis: V3(Math.cos(a), 0, -Math.sin(a)) };
    p.q0 = new K.THREE.Quaternion().setFromAxisAngle(UP, a - Math.PI / 2).multiply(stand); p.q1 = new K.THREE.Quaternion().setFromAxisAngle(UP, ea - Math.PI / 2 + (r() - 0.5) * 0.9);
    const g = boardGeo(beam ? 0.7 : 0.56, h, beam ? 0.16 : 0.24, beam ? FRAME : PANEL), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let j = 0; j < n; j++) { si[j * 4] = i; sw[j * 4] = 1; }
    g.setAttribute('skinIndex', new K.THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new K.THREE.BufferAttribute(sw, 4)); g.translate(...p.c.toArray()); M.joint(p.name, null, p.c.toArray()); L.push(p); geos.push(g);
  }
  M.skin(K.merge(geos), wood(), L.map((p) => p.name), { name: 'boards' });
  const whole = crate().bake(); M.root.add(whole); M.root.traverse((o) => { if (o.name === 'boards') o.visible = false; }); Object.assign(M.root.userData, { parts: L, whole }); return M.root;
}
const qs = new K.THREE.Quaternion();
export function animateBroken(g, t) { // it takes the hit, the boards fly, land, hop once, lie still and shrink; then the gallery pops a new crate in
  const { model, parts, whole } = g.userData, J = model.rest(), u = ((t % LOOP) + LOOP) % LOOP, s = u - POP, boards = s >= 0 && u < BACK;
  whole.visible = !boards; g.traverse((o) => { if (o.name === 'boards') o.visible = boards; });
  if (s < 0) { const h = Math.sin(u / POP * Math.PI) * 0.12; whole.scale.set(1 + h, 1 - h, 1 + h); return; }
  if (!boards) { const f = clamp((u - BACK) / 0.4, 0, 1) - 1; whole.scale.setScalar(Math.max(0.001, 1 + 2.4 * f ** 3 + 1.4 * f ** 2)); return; }
  for (const p of parts) {
    const b = J[p.name], f = clamp(s / p.fly, 0, 1), out = 1 - (1 - f) ** 1.6, a = (s - p.fly) / 0.2, k = clamp(1 - (s - GONE) / 0.3, 0.001, 1);
    b.position.set(mix(p.c.x, p.end.x, out), (mix(p.c.y, p.end.y, f) + 4 * f * (1 - f) * p.top) * k + (a > 0 && a < 1 ? 0.28 * a * (1 - a) : 0), mix(p.c.z, p.end.z, out));
    b.quaternion.slerpQuaternions(p.q0, p.q1, K.ease(f)); if (f < 1) b.quaternion.premultiply(qs.setFromAxisAngle(p.axis, TAU * f)); b.scale.setScalar(k);
  }
}

const BOX = (p = [0, 0, 0]) => ({ type: 'box', size: [0.9, 0.9, 0.9], pos: p, note: 'solid: stand on it, stack it' });
export default {
  id: 'base_crate', label: 'Wooden Crate', family: 'Props', old: 'base_crate',
  blurb: 'A chunky wooden box with a thick frame.',
  build: () => crate().bake(), animate: idle, anims: ['idle'], hitbox: [BOX()],
  views: [
    { label: 'On the ground', build: () => crate().bake(), animate: idle, anims: ['idle'] },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.pip.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, BOX(HOLD.at.toArray())] },
    { label: 'Broken', build: buildBroken, animate: animateBroken, anims: ['break'], hitbox: [{ ...BOX(), note: 'gone the moment it breaks; the boards are only for show' }] },
  ],
  notes: '0.9 m cube, origin at the bottom centre. The game looks up no node names. Joint `sway` is free for a landing squash. '
    + 'Carried: crate at (0, 0.3, 0.8), mittens at (±0.5, 0.74, 0.29). '
    + 'Breaking: swap in buildBroken(), run animateBroken(g, t) from 0 and remove it at t = 2.4.',
};
