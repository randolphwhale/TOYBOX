// The Goal Star: a plump gold star in the middle of a bead hoop, like the wire-and-bead toys in a waiting room.
// Also home of puffStar(), which the Bonus Star borrows.
import * as K from '../kit.js';
const { V3, TAU, THREE } = K;

// Star outline as evenly spaced points, starting on the top point: { soft: [[x, y, ridge]], hard: [[x, y]] }. hard is the same star with sharp
// corners. tip / val = how far the points and the valleys are rounded (share of an edge). per = steps from a point to a valley
export function starLine({ n = 5, R = 0.8, inner = 0.55, tip = 0.3, val = 0.2, per = 6 } = {}) {
  const Q = 40, L = n * 2 * Q, P = [], soft = [], hard = [];
  const corner = (k) => { const a = Math.PI / 2 + k * Math.PI / n, r = k % 2 ? inner : 1; return [Math.cos(a) * r, Math.sin(a) * r]; };
  for (let i = 0; i < L; i++) { const k = Math.floor(i / Q), t = (i % Q) / Q, a = corner(k), b = corner((k + 1) % (n * 2)); P.push([K.mix(a[0], b[0], t), K.mix(a[1], b[1], t)]); }
  for (let m = 0; m < n * 2 * per; m++) {
    const i = m * Q / per, u = (m / per) % 2, ridge = Math.abs(1 - u), sg = K.mix(val, tip, K.sstep(0.15, 0.85, ridge)) * Q, w = Math.ceil(sg * 2.5); let x = 0, y = 0, W = 0;
    for (let j = -w; j <= w; j++) { const e = Math.exp(-0.5 * (j / sg) ** 2), q = i + j, f = Math.floor(q), t = q - f, a = P[((f % L) + L) % L], b = P[(((f + 1) % L) + L) % L]; x += e * K.mix(a[0], b[0], t); y += e * K.mix(a[1], b[1], t); W += e; }
    soft.push([x / W, y / W, ridge]); hard.push(P[Math.round(i) % L]);
  }
  const k = R / soft[0][1]; // the rounded point still reaches R
  return { soft: soft.map((q) => [q[0] * k, q[1] * k, q[2]]), hard: hard.map((q) => [q[0] * R, q[1] * R]) };
}
// A pillow-soft star, facing +Z, centred on its own middle. Ridges run from every point to the centre, front and back.
//   D half depth, full how plump (1.2 lean .. 2.4 pillow), crisp how sharply the ridges catch the light (0..1), plus the starLine options.
//   col(ridge 0..1, s 0 centre .. 1 edge) -> [r, g, b]
export function puffStar({ D = 0.33, full = 1.55, rings = 6, crisp = 0.75, col = null, ...line } = {}) {
  const { soft, hard } = starLine(line);
  const N = soft.length, pos = [], idx = [], info = [];
  const S = []; for (let j = 1; j <= rings; j++) S.push(Math.sin((j / rings) * Math.PI / 2) ** 0.92);
  const H = (s) => D * Math.pow(Math.max(0, 1 - Math.pow(s, full)), 0.56);
  const put = (x, y, z, r, s, f) => { pos.push(x, y, z); info.push([r, s, f]); return info.length - 1; };
  const loop = (s, z, f) => { const o = []; for (let i = 0; i < N; i++) { const h = K.sstep(0.35, 1, s); o.push(put(K.mix(hard[i][0], soft[i][0], h) * s, K.mix(hard[i][1], soft[i][1], h) * s, z, soft[i][2], s, f)); } return o; };
  const rim = loop(1, 0, 0);
  for (const f of [1, -1]) {
    const c = put(0, 0, D * f, 1, 0, f); let prev = null;
    S.forEach((s, j) => {
      const l = j === rings - 1 ? rim : loop(s, H(s) * f, f);
      for (let i = 0; i < N; i++) { const e = (i + 1) % N, q = prev ? [prev[i], l[i], l[e], prev[i], l[e], prev[e]] : [c, l[i], l[e]]; if (f < 0) q.reverse(); idx.push(...q); }
      prev = l;
    });
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  const rgb = []; info.forEach(([r, s, f]) => rgb.push(...(col ? col(r, s, f) : [1, 1, 1]))); g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setIndex(idx); g.computeVertexNormals();
  if (crisp) { // only the ridge lines catch the light as an edge, fading out toward the rounded tips
    const sm = new Map(), key = (p, i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
    for (let i = 0; i < info.length; i++) sm.set(key(g.attributes.position, i), [info[i][0] > 0.99 ? crisp * (1 - K.sstep(0.6, 0.95, info[i][1])) : 0, g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)]);
    g = K.crease(g, 17); const p = g.attributes.position, q = g.attributes.normal, v = V3();
    for (let i = 0; i < p.count; i++) { const m = sm.get(key(p, i)); v.set(K.mix(m[1], q.getX(i), m[0]), K.mix(m[2], q.getY(i), m[0]), K.mix(m[3], q.getZ(i), m[0])).normalize(); q.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}

export const MID = 0.95;
const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const lerp3 = (a, b, t) => a.map((x, i) => K.mix(x, b[i], t));

// locked = still bare wood, waiting for its paint
const LOOK = {
  ready: { deep: '#ff9200', main: '#ffcb12', light: '#fff27d', glow: 0.14, hoop: '#fff6df', beads: ['#ee3b3b', '#19b9ab', '#2f56d6'] },
  locked: { deep: '#cfa877', main: '#ecd3a4', light: '#fbeccb', glow: 0, hoop: '#efe6d2', beads: ['#dcc096', '#dcc096', '#dcc096'] },
};
function build({ locked = false } = {}) {
  const M = new K.Model('goal_star'), L = locked ? LOOK.locked : LOOK.ready;
  // the hoop hangs in the spinning node, so one turn moves everything. It tips fore and aft, which keeps it clear of the star's arms
  M.joint('spin', null, [0, MID, 0]); M.joint('tilt', 'spin'); M.joint('goalHalo', 'spin', [0, 0, 0], [0.36, 0, 0]); M.joint('beads', 'goalHalo');
  const deep = C(L.deep), main = C(L.main), light = C(L.light);
  const star = puffStar({ R: 0.86, inner: 0.54, tip: 0.38, val: 0.2, D: 0.4, full: 1.75, col: (r, s) => { const base = lerp3(light, main, K.sstep(0, 0.6, s)); return lerp3(base, deep, K.sstep(0.1, 0.95, s) * (0.12 + 0.62 * (1 - r))); } });
  M.add(star, K.mat('#ffffff', { finish: 'gloss', emissive: '#ffa800', glow: L.glow, spec: locked ? 0.15 : 0.45, sharp: 34, env: 0.08, rim: 0.2 }), 'tilt', { name: 'star' });
  const RH = 0.91, r = 0.12;
  M.add(K.ring(0, RH, RH, 0.034, 0.034, { seg: 6, rings: 36 }), K.mat(L.hoop, { finish: 'gloss' }), 'goalHalo', { name: 'hoop', shadow: false });
  // turned wooden beads, a little wider than tall, threaded on the hoop
  const bead = (c, i) => { const a = i / 3 * TAU, k = C(c); return K.place(K.tint(K.ball(r * 0.86, r, r, 12), () => k), { p: [Math.sin(a) * RH, 0, Math.cos(a) * RH], r: [0, a, 0] }); };
  M.add(K.merge(L.beads.map(bead)), K.mat('#ffffff', { finish: 'gloss' }), 'beads', { name: 'beadSet', shadow: false });
  return M.bake();
}
function animate(g, t, { locked = false } = {}) {
  const J = g.userData.model.rest(), k = locked ? 0.35 : 1;
  J.spin.position.y = MID + Math.sin(t * 2.6) * 0.1 * k; J.spin.rotation.y = t * 1.6 * k;
  J.tilt.rotation.z = Math.sin(t * 2.6 + 0.8) * 0.05 * k; J.tilt.rotation.x = Math.sin(t * 1.3) * 0.05 * k;
  J.beads.rotation.y = locked ? 0 : -t * 2.6;
}
export default {
  id: 'goal_star', label: 'Goal Star', family: 'Items',
  blurb: 'A plump gold star turning inside a hoop of painted beads, like a wire bead toy. It has real thickness from the side, and the black eyes are gone.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.9, 2], sensor: true, note: 'touch to win' }],
  variants: [{ label: 'Ready', opts: {} }, { label: 'Locked (new, optional)', opts: { locked: true } }],
  notes: 'Node "spin" is what Collectible turns and bobs (its origin is the middle of the star, y 0.95; the game keeps the starting height). Node "goalHalo" is the bead hoop, found by GoalStarEntity; it now sits inside "spin", so hiding or shrinking "spin" takes it along. Turn node "beads" about Y at -2.6 a second for the running beads. The old game has no separate look while goals are unfinished: opts.locked is an extra.',
};
