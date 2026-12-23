// The coin, as w described it: the legacy coin's design (gold ring, pale middle, a plain straight bar), but the middle is pressed in with a
// bevelled wall, the bar is raised again inside it, the outer edge is only slightly bevelled, and the gold shines.
// One mesh, one small painted texture, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';
import { gold, GOLD } from './_pickups_shine.js';
const { THREE, TAU } = K;

export const SPIN_Y = 0.1;
// Outline of half the coin, from the middle of the edge to the middle of the face: [radius, z, normal out, normal z, where it is in the texture].
// Each narrow bevel runs from one flat's direction to the next one's, so only the bevel rolls the light.
// Ring and middle share one very slight dome in their shading, so a single highlight lies across the whole coin and sweeps over it as it turns.
// how the sun's highlight sees the ring: as round as the last coin's, whose shine w liked
export const SHINE = { round: true, spec: 0.85, sharp: 30 };
const ROUND = [[1, 0.15], [0.95, 0.5], [0.22, 1]];
const LINE = [
  [1, 0.17, 1, 0.12, 'edge'], [0.955, 0.205, 0.36, 1, 'rim0'], [0.7, 0.207, 0.27, 1, 'rim1'], [0.635, 0.125, 0.2, 1, 'face'], [0.35, 0.125, 0.1, 1, 'face'],
];
const PX = 128; // texture: the face fills the left 128 x 128, the right strip holds the other colours

// marks: raised shapes on the face, as convex outlines in coin radii, counter-clockwise. paintFace draws what lies under and around them.
export function struckCoin({ R = 0.4, sides = 32, marks, markZ = 0.2, bevel = 0.028 }) {
  const p = [], n = [], h = [], uv = [], idx = [];
  const v = (x, y, z, nx, ny, nz, s, t) => { const l = Math.hypot(nx, ny, nz); p.push(x * R, y * R, z * R); n.push(nx / l, ny / l, nz / l); h.push(nx / l, ny / l, nz / l); uv.push(s, t); return p.length / 3 - 1; };
  const faceUV = (x, y) => [(x / 1.56 + 0.5) * 0.5, y / 1.56 + 0.5];
  for (const s of [1, -1]) { // the back is the front turned round, so the mark reads the right way on both
    const tri = (a, b, d) => idx.push(a, b, d), at = (x, y, z, nx, ny, nz, q) => v(x * s, y, z * s, nx * s, ny, nz * s, ...q);
    const loops = LINE.map(([r, z, out, up, where]) => Array.from({ length: sides + 1 }, (_, i) => {
      const a = -i / sides * TAU, x = Math.sin(a), y = Math.cos(a);
      return at(x * r, y * r, z, x * out, y * out, up, where === 'face' ? faceUV(x * r, y * r) : [0.82, where === 'edge' ? 0.72 : where === 'rim0' ? 0.84 : 0.94]);
    }));
    ROUND.forEach(([out, up], k) => loops[k].forEach((q, i) => { const a = -i / sides * TAU, l = Math.hypot(out, up); h.splice(q * 3, 3, Math.sin(a) * out * s / l, Math.cos(a) * out / l, up * s / l); }));
    for (let k = 0; k < loops.length - 1; k++) {
      let A = loops[k]; const B = loops[k + 1];
      if (k === 2) A = Array.from({ length: sides + 1 }, (_, i) => { const a = -i / sides * TAU, x = Math.sin(a), y = Math.cos(a), [r, z] = LINE[2]; return at(x * r, y * r, z, -x * 0.95, -y * 0.95, 1, faceUV(x * r, y * r)); }); // the bevelled wall: its own flat direction, so light catches it at the bottom and leaves it at the top
      const C = k === 2 ? B.map((_, i) => { const a = -i / sides * TAU, x = Math.sin(a), y = Math.cos(a), [r, z] = LINE[3]; return at(x * r, y * r, z, -x * 0.95, -y * 0.95, 1, faceUV(x * r, y * r)); }) : B;
      for (let i = 0; i < sides; i++) { tri(A[i], A[i + 1], C[i + 1]); tri(A[i], C[i + 1], C[i]); }
    }
    const L = loops.at(-1), mid = at(0, 0, 0.125, 0, 0, 1, faceUV(0, 0)); for (let i = 0; i < sides; i++) tri(L[i], L[i + 1], mid);
    // the marks: a flat top, a crisp bevel, an upright side
    for (const m of marks) {
      const c = m.outline, N = c.length, dir = c.map((q, i) => { const w = c[(i + 1) % N], l = Math.hypot(w[0] - q[0], w[1] - q[1]); return [(w[1] - q[1]) / l, (q[0] - w[0]) / l]; }); // outward, for each side
      const inner = c.map((q, i) => { const a = dir[(i + N - 1) % N], b = dir[i], k = bevel / (1 + a[0] * b[0] + a[1] * b[1]); return [q[0] - (a[0] + b[0]) * k, q[1] - (a[1] + b[1]) * k]; });
      const pale = [0.95, 0.94], wall = [0.95, 0.72];
      const top = inner.map((q) => at(...q, markZ, q[0] * 0.3, q[1] * 0.3, 1, pale));
      for (const [a, b, d] of m.tris || Array.from({ length: N - 2 }, (_, i) => [0, i + 1, i + 2])) tri(top[a], top[b], top[d]);
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N, [nx, ny] = dir[i];
        const a = at(...inner[i], markZ, nx * 0.35, ny * 0.35, 1, pale), b = at(...inner[j], markZ, nx * 0.35, ny * 0.35, 1, pale), d = at(...c[i], markZ - bevel, nx, ny, 0.3, pale), e = at(...c[j], markZ - bevel, nx, ny, 0.3, pale);
        const f = at(...c[i], markZ - bevel, nx, ny, 0, pale), g = at(...c[j], markZ - bevel, nx, ny, 0, pale), h = at(...c[i], 0.12, nx, ny, 0, wall), k = at(...c[j], 0.12, nx, ny, 0, wall);
        tri(a, d, e); tri(a, e, b); tri(f, h, k); tri(f, k, g);
      }
    }
  }
  // the plain edge
  for (let i = 0; i < sides; i++) {
    const q = [i, i + 1].flatMap((k, w) => { const a = -k / sides * TAU, x = Math.sin(a), y = Math.cos(a); return [1, -1].map((s) => v(x, y, LINE[0][1] * s, x, y, 0, w ? 0.985 : 0.515, s > 0 ? 0.6 : 0.02)); });
    idx.push(q[0], q[1], q[3], q[0], q[3], q[2]);
  }
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('uv', new F(uv, 2)); g.setAttribute('aShine', new F(h, 3)); g.setIndex(idx); return g;
}

// The texture. Only what the shape itself would do: a pale sunken face, its bevelled wall (shaded under the top edge by the reflection, so the
// paint is even all round), a soft shade where the face meets the wall and the bar, and plain colours for the rest.
export const coinPicture = (marks, C = GOLD) => K.paint(PX * 2, PX, (g) => {
  g.fillStyle = C.main; g.fillRect(0, 0, 256, 128);
  g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(64, 64); g.scale(128 / 1.56, -128 / 1.56);
  K.oval(g, 0, 0, 0.72, 0.72, C.deep); K.oval(g, 0, 0, 0.64, 0.64, C.pale);
  const q = g.createRadialGradient(0, 0, 0.42, 0, 0, 0.64); q.addColorStop(0, K.hex(C.deep, 0)); q.addColorStop(0.75, K.hex(C.deep, 0.1)); q.addColorStop(1, K.hex(C.deep, 0.6)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 0.64, 0, TAU); g.fill();
  g.lineJoin = 'round'; for (const [w, a] of [[0.1, 0.16], [0.045, 0.45]]) for (const m of marks) { K.poly(g, m.outline, K.hex(C.deep, a)); g.strokeStyle = K.hex(C.deep, a); g.lineWidth = w; g.stroke(); }
  g.restore();
  // right half, from the bottom of the texture up: the edge, the rim, then the bar and its sides
  g.save(); g.translate(128, 128); g.scale(1, -1);
  g.fillStyle = C.main; g.fillRect(0, 0, 98, 128); g.fillStyle = C.mark || C.deep; g.fillRect(98, 106, 30, 22); g.fillStyle = C.low; g.fillRect(98, 86, 30, 14);
  g.restore();
});

export const bar = (x, y, w, h) => ({ outline: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]] });
const ONE = [bar(0, 0, 0.2, 0.8)];
let shared = null; // every coin in a level uses the same shape and the same material
const parts = () => (shared ??= [struckCoin({ marks: ONE }), gold({ map: coinPicture(ONE), ...SHINE })]);

function build() {
  const M = new K.Model('coin'); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(...parts(), 'spin', { p: [0, 0.4, 0], name: 'coinMesh', receive: false });
  return M.bake();
}
// the game's own pickup motion: 4 rad/s and a 6 cm bob
export function spinCoin(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 4; J.spin.position.y += Math.sin(t * 2) * 0.06; }

export default {
  id: 'coin', label: 'Coin', family: 'Items', old: 'coin',
  blurb: 'The legacy coin, with its pale middle pressed in, a plain straight bar raised inside it, a slightly bevelled outer edge and a real shine.',
  build, anims: ['idle'], animate: spinCoin,
  hitbox: [{ type: 'cylinder', size: [0.45, 1], sensor: true, note: 'pickup area, the same as now' }],
  views: [{ label: 'Coin' }],
  notes: 'One mesh with one 256 x 128 texture, one draw call; shape and material are shared by all coins, so do not dispose them with a single coin. Joint "spin" is the game\'s spin node, at y 0.1 as now.',
};
