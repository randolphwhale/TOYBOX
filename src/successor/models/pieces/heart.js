// The heart: one plump glossy sweet, all curve. A fat heart outline blown up like a balloon, with its true surface normals.
// One vertex-coloured mesh, one draw call, so hearts can stay GPU instances.
import * as K from '../kit.js';
const { V3, sstep, mix } = K;

const SPIN_Y = 0.15, MID = 0.36;               // the game's spin node; middle of the heart above it
const DEPTH = 0.24;                           // half the thickness in the middle
// points along the outline from cleft (0) to point (1), closest where it curves most; the left side mirrors them
const STOPS = [0, 0.09, 0.185, 0.275, 0.365, 0.46, 0.575, 0.71, 0.845, 0.935], AROUND = [...STOPS, 1, ...STOPS.slice(1).reverse().map((k) => 2 - k)];
const RINGS = [24, 50, 72, 90, 108, 130, 156]; // front to back, 90 is the outline
// right half of the outline, cleft to point
const HALF = new K.THREE.CurvePath();
for (const q of [
  [[0, 0.585], [0.04, 0.655], [0.11, 0.7], [0.195, 0.7]],
  [[0.195, 0.7], [0.32, 0.7], [0.4, 0.605], [0.4, 0.485]],
  [[0.4, 0.485], [0.4, 0.29], [0.25, 0.155], [0.11, 0.05]],
  [[0.11, 0.05], [0.07, 0.016], [0.04, 0], [0, 0]],
]) HALF.add(new K.THREE.CubicBezierCurve(...q.map((a) => new K.THREE.Vector2(...a))));
HALF.arcLengthDivisions = 400;
// 0 = cleft, 1 = point, 2 = cleft again by the left side
const edge = (k) => { k = ((k % 2) + 2) % 2; const p = HALF.getPointAt(k > 1 ? 2 - k : k); return k > 1 ? p.setX(-p.x) : p; };
// u runs from the middle of the front (0) over the outline (90 degrees) to the middle of the back (180)
function skin(k, u) {
  const e = edge(k), s = Math.sin(u), q = s * s, dx = e.x, dy = e.y - MID, l = Math.hypot(dx, dy), r = mix(0.33, l, q) / l * s; // rings turn from round to heart-shaped, so the crease fades out
  const x = dx * r, y = MID + dy * r;
  const fat = mix(0.68, 1, sstep(-0.02, 0.42, y)) * (1 - 0.12 * Math.exp(-((x / 0.09) ** 2)) * sstep(0.36, 0.6, y)) + 0.17 * Math.exp(-(((Math.abs(x) - 0.2) / 0.17) ** 2) - (((y - 0.5) / 0.2) ** 2)); // the last term is the ball of each lobe
  return V3(x, y, Math.sign(Math.cos(u)) * DEPTH * Math.pow(Math.abs(Math.cos(u)), 0.76) * fat);
}
// true normal, eased toward that of a plain egg, so the light rolls over the crease in one sweep
function normalAt(k, u) {
  const e = 0.02, a = skin(k + e, u).sub(skin(k - e, u)), b = skin(k, u + e * 2).sub(skin(k, u - e * 2)), p = skin(k, u);
  return a.cross(b).normalize().addScaledVector(V3(p.x / 0.16, (p.y - MID) / 0.13, p.z / 0.06).normalize(), 0.6).normalize();
}

export function heart() {
  const P = [], N = [], C = [], idx = [], low = new K.THREE.Color('#d81226'), top = new K.THREE.Color('#ff4650'), c = new K.THREE.Color();
  const put = (p, n) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); c.lerpColors(low, top, sstep(0.05, 0.66, p.y)); C.push(c.r, c.g, c.b); return P.length / 3 - 1; };
  const n = AROUND.length, half = n / 2, rings = RINGS.map((d) => AROUND.map((k) => put(skin(k, d * Math.PI / 180), normalAt(k, d * Math.PI / 180))));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = rings[r][i], b = rings[r][j], d = rings[r + 1][i], e = rings[r + 1][j];
    if ((i < half) === (r < 3)) idx.push(a, d, e, a, e, b); else idx.push(a, d, b, b, d, e); // diagonals mirror left to right and front to back
  }
  const front = put(skin(0, 0), V3(0, 0, 1)), back = put(skin(0, Math.PI), V3(0, 0, -1)), F = rings[0], B = rings[rings.length - 1];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(front, F[i], F[j], back, B[j], B[i]); }
  const g = new K.THREE.BufferGeometry(), f = K.THREE.Float32BufferAttribute;
  g.setAttribute('position', new f(P, 3)); g.setAttribute('normal', new f(N, 3)); g.setAttribute('color', new f(C, 3)); g.setIndex(idx);
  return K.flip(g);
}
const sweet = () => K.mat('#ffffff', { finish: 'rubber', env: 0.05, spec: 0.42, sharp: 40, rim: 0.1, vertexColors: true, emissive: '#c00b1e', glow: 0.4 });

const TURN = Math.PI, swell = (u, c, w) => Math.exp(-(((u - c) / w) ** 2)); // one turn at the game's 2 rad/s
export default {
  id: 'heart', label: 'Heart', family: 'Items', old: 'heart',
  blurb: 'A plump, glossy red heart, like a boiled sweet.',
  build() {
    const M = new K.Model('heart'); M.joint('spin', null, [0, SPIN_Y, 0]); M.joint('beat', 'spin', [0, MID, 0]);
    M.add(heart(), sweet(), 'beat', { p: [0, -MID, 0], name: 'heartMesh', receive: false });
    return M.bake();
  },
  anims: ['idle'],
  animate(group, t) {
    const J = group.userData.model.rest(); J.spin.rotation.y = t * 2; J.spin.position.y += 0.06 * Math.sin(t * 2);
    const u = (t / (TURN / 2)) % 1, b = swell(u, 0.3, 0.09) + 0.55 * swell(u, 0.55, 0.1);
    J.beat.scale.set(1 + 0.06 * b, 1 + 0.045 * b, 1 + 0.08 * b);
  },
  hitbox: [{ type: 'cylinder', size: [0.5, 1], sensor: true, note: 'pickup area, the same as now' }],
  views: [{ label: 'Heart' }],
  notes: 'One vertex-coloured mesh, one draw call. Joint "spin" is the game\'s spin node, at y 0.15 as now. Joint "beat" inside it carries the heartbeat; instanced hearts follow only "spin", so put the beat scale there in the game.',
};
