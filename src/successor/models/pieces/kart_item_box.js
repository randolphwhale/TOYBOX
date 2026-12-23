// The item box: a chunky soft-edged cube of raspberry glass that tumbles slowly round a fat golden star.
// The glass is one skinned mesh of six curved panels. When a kart hits it, the panels are the shards.
import * as K from '../kit.js';
const { THREE, V3 } = K;

const MID = 1.2, H = 0.56, R = 0.23;                    // height of the middle, half the cube, rounding of its edges
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((q) => V3(...q));
const GLASS = { face: ['#ff7fb0', 0.2], edge: ['#ff4a90', 0.5], backFace: ['#ff5f9e', 0.74], backEdge: ['#ee3580', 0.86] };

// six curved panels. The far walls come first in the index and the near walls last, so one draw always blends in the right order
function glassGeo() {
  const p = [], n = [], c = [], si = [], sw = [], idx = [], col = new THREE.Color(), G = [-H, -H + R, H - R, H];
  for (const back of [true, false]) SIDES.forEach((N, f) => {
    const U = V3(N.y, N.z, N.x), W = N.clone().cross(U), at = p.length / 3, s = back ? -1 : 1;
    for (const b of G) for (const a of G) {
      const flat = Math.abs(a) < H && Math.abs(b) < H, edge = (x) => (Math.abs(x) < H ? 0 : Math.sign(x));
      const d = N.clone().addScaledVector(U, edge(a)).addScaledVector(W, edge(b)).normalize();
      const q = N.clone().multiplyScalar(H - R).addScaledVector(U, K.clamp(a, G[1], G[2])).addScaledVector(W, K.clamp(b, G[1], G[2])).addScaledVector(d, R);
      const [hex, alpha] = GLASS[back ? (flat ? 'backFace' : 'backEdge') : flat ? 'face' : 'edge'];
      col.set(hex); p.push(...q.toArray()); n.push(d.x * s, d.y * s, d.z * s); c.push(col.r, col.g, col.b, alpha); si.push(f, 0, 0, 0); sw.push(1, 0, 0, 0);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const a = at + j * 4 + i, b = a + 1, d = a + 4, e = d + 1, t = (i === j) || (i + j !== 2) ? [a, b, e, a, e, d] : [a, b, d, b, e, d];
      for (let k = 0; k < 6; k += 3) back ? idx.push(t[k], t[k + 2], t[k + 1]) : idx.push(t[k], t[k + 1], t[k + 2]);
    }
  });
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 4));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new F(sw, 4)); g.setIndex(idx); return g;
}

// a fat star with blunt tips: a deep gold band round the edge, a soft bevel and a gently domed face
function starGeo() {
  const line = [], r0 = 0.43, r1 = 0.265, L = [];
  for (let i = 0; i < 5; i++) { const a = i / 5 * K.TAU, b = a + K.TAU / 10; for (const s of [-0.17, 0.17]) line.push([Math.sin(a + s) * r0, Math.cos(a + s) * r0]); line.push([Math.sin(b) * r1, Math.cos(b) * r1]); }
  const n = line.length, p = [], idx = [], ring = (k, z) => { L.push(p.length / 3); for (const [x, y] of line) p.push(x * k, y * k, z); };
  ring(0.76, -0.16); ring(1, -0.075); ring(1, 0.075); ring(0.76, 0.16);
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = L[k] + i, b = L[k] + j, d = L[k + 1] + i, e = L[k + 1] + j; idx.push(a, d, b, b, d, e); }
  const m = p.length / 3; p.push(0, 0, -0.2, 0, 0, 0.2); for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(m, L[0] + i, L[0] + j, m + 1, L[3] + j, L[3] + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
  return K.tint(g, (x, y, z) => (Math.abs(z) > 0.1 ? '#ffea3c' : '#ffc21c'));
}
const glassMat = () => K.mat('#ffffff', { finish: 'gloss', transparent: true, depthWrite: false, vertexColors: true, emissive: '#ff2a70', glow: 0.36, spec: 0.6, sharp: 26, env: 0, rim: 0.12 });
const starMat = () => K.mat('#ffffff', { finish: 'gloss', vertexColors: true, emissive: '#ffb400', glow: 0.55, spec: 0.3, sharp: 20, env: 0, rim: 0 });

function box(M, x = 0, z = 0, tag = '') {
  M.joint('spin' + tag, null, [x, MID, z]); M.joint('star' + tag, 'spin' + tag); M.joint('cube' + tag, 'spin' + tag);
  const names = SIDES.map((_, i) => { M.joint('shard' + i + tag, 'cube' + tag); return 'shard' + i + tag; });
  M.add(starGeo(), starMat(), 'star' + tag, { name: 'mark' + tag, receive: false });
  const g = glassGeo(); g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, MID, z));
  const m = M.skin(g, glassMat(), names, { name: 'glass' + tag, receive: false }); m.castShadow = true; m.renderOrder = 1; m.position.set(x, MID, z); return m; // moved after binding: only the draw order uses it
}

// ---------- motion
const axis = V3(0, 0, 0);
const spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-8 * x) * Math.cos(x * 11));
function pose(J, t, anim, tag = '', ph = 0) {
  const spin = J['spin' + tag], star = J['star' + tag], cube = J['cube' + tag], T = t + ph;
  spin.position.y += Math.sin(T * 2.4) * 0.07; star.rotation.y = T * 1.6;
  cube.rotation.set(0.32 + Math.sin(T * 0.9) * 0.24, 0.5 - T * 0.8, 0.2 + Math.cos(T * 0.7) * 0.2); // a lazy tumble that still reads as a cube
  if (anim !== 'break') return;
  const u = t % 2.6 - 0.35; if (u < 0) return;           // a short wait, the pop, a gap, then it grows back
  if (u < 1.25) {
    const f = K.clamp(u / 0.62, 0, 1), out = 1 - (1 - f) ** 2.4, size = Math.max(1e-3, 1 - K.sstep(0.35, 1, f));
    SIDES.forEach((N, i) => { const s = J['shard' + i + tag]; s.position.copy(N).multiplyScalar(0.95 * out); s.quaternion.setFromAxisAngle(axis.set(N.y, N.z, N.x), out * (i % 2 ? 1.5 : -1.5)); s.scale.setScalar(size); });
    star.scale.setScalar(Math.max(1e-3, (1 + 0.35 * Math.sin(Math.min(1, u / 0.3) * Math.PI)) * (1 - K.sstep(0.2, 0.42, u))));
  } else spin.scale.setScalar(Math.max(1e-3, spring(u - 1.25)));
}

const build = ({ twin = false } = {}) => { const M = new K.Model('kart_item_box'); if (twin) { box(M, -0.85); box(M, 0.85, 0, '_b'); } else box(M); return M.bake(); };
const animate = (g, t, { anim = 'idle' } = {}) => { const J = g.userData.model.rest(); pose(J, t, anim); if (J.spin_b) pose(J, t, anim, '_b', anim === 'idle' ? 1.3 : 0); };
const hit = (x = 0, z = 0) => ({ type: 'cylinder', size: [0.8, 2.0], pos: [x, 0, z], sensor: true, note: 'drive through to collect' });
const ROW = [-1, 0, 1];

export default {
  id: 'kart_item_box', label: 'Item box', family: 'Items', old: 'kart_item_box',
  blurb: 'A tumbling cube of pink glass with a gold star inside: drive through it for an item, and it pops, then grows back.',
  build, anims: ['idle', 'break'], animate,
  hitbox: (o) => (o?.twin ? [hit(-0.85), hit(0.85)] : [hit()]),
  variants: [{ label: 'Item box', opts: {} }, { label: 'Double', opts: { twin: true } }],
  views: [{ label: 'Item box' }, {
    label: 'Across the track', ground: 'grass',
    build() {
      const M = new K.Model('row'); M.add(K.rbox(8.4, 0.12, 8, 0.05, 1), K.mat('#666c80', { finish: 'matte' }), null, { p: [0, 0, 0] });
      ROW.forEach((i) => box(M, i * 2.6, 0, '_' + (i + 1))); return M.bake();
    },
    hitbox: ROW.map((i) => hit(i * 2.6, 0)),
    animate(g, t, { anim = 'idle' } = {}) { const J = g.userData.model.rest(); ROW.forEach((i) => pose(J, t, i ? 'idle' : anim, '_' + (i + 1), i || anim === 'idle' ? i * 1.3 : 0)); },
  }],
  notes: 'Joint `spin` is the game\'s spin node (y 1.2, as now). `glass` is skinned to `shard0..5` under `cube` and sits beside `spin`: to hide the box, hide `glass` too or scale `spin` to 0. '
    + 'Drop the old colour cycling: it would replace the glass. In `break` the pop takes 0.6 s from 0.35 s and the growing back starts at 1.6 s: play them apart, with the respawn time between. Clone with SkeletonUtils. The game collects within 1.9 m, wider than this hitbox.',
};
