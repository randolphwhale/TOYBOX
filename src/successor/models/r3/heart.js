// The heart: the legacy heart, cut crisply. One thick heart in one rose red: a nearly flat face, one clear bevel that rolls neatly into the
// side, a sharp crease between the lobes and a clean point. The face is plain; only the bevel catches the sun.
// One mesh, one colour, no texture, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';
import { shine } from './_pickups_shine.js';
const { THREE } = K;

// legacy's red, and the same red where a surface faces the sky or the ground
const RED = new THREE.Color('#fb4869'), SKY = new THREE.Color('#ff6882'), SHADE = new THREE.Color('#c82c52');
const SPIN_Y = 0.15, MID = 0.4;           // the game's spin node; middle of the heart above it
const SIDES = 18;                         // steps along half the outline
// the section, from the side to the face: [how far in, how far from the middle, normal outward, normal forward]. The bevel is one flat
// cut with its own direction; the narrow step beside it rolls it into the side; where it meets the face the edge is sharp
const SIDE = [0, 0.078, 1, 0.1], CUT = [0.012, 0.1, 0.88, 0.55], TOP = [0.062, 0.15, 0.8, 0.65];
const DOME = 0.012, CY = 0.42;            // the face rises this little toward its middle

// the right half of the outline, cleft to point; the left half mirrors it, so both ends are true corners
const HALF = new THREE.CurvePath();
for (const q of [
  [[0, 0.57], [0.045, 0.655], [0.115, 0.7], [0.2, 0.7]],
  [[0.2, 0.7], [0.32, 0.7], [0.4, 0.61], [0.4, 0.49]],
  [[0.4, 0.49], [0.4, 0.31], [0.19, 0.185], [0, 0]],
]) HALF.add(new THREE.CubicBezierCurve(...q.map((a) => new THREE.Vector2(...a))));
HALF.arcLengthDivisions = 600;
const at = (k) => { const p = HALF.getPointAt(k), t = HALF.getTangentAt(k); return { x: p.x, y: p.y, nx: -t.y, ny: t.x }; };
// steps are closest where the outline bends most
function outline() {
  const N = 600, q = Array.from({ length: N + 1 }, (_, i) => at(i / N)), sum = [0], out = [q[0]];
  for (let i = 1; i <= N; i++) sum.push(sum[i - 1] + 1.2 / N + Math.acos(Math.min(1, q[i].nx * q[i - 1].nx + q[i].ny * q[i - 1].ny)));
  for (let i = 1, j = 0; i < SIDES; i++) { while (sum[j] < sum[N] * i / SIDES) j++; out.push(q[j]); }
  return [...out, q[N]];
}
// the outline moved inward by w. At the point it stops where it meets its mirror image; at the cleft it runs on a little, down the crease
function inset(line, w) {
  const all = Array.from({ length: 601 }, (_, i) => at(i / 600)).map((q) => [q.x - q.nx * w, q.y - q.ny * w]), ok = all.filter((q) => q[0] >= 0);
  return line.map((q, i) => { const x = q.x - q.nx * w, y = q.y - q.ny * w; return x > 0.004 && i > 0 && i < SIDES ? [x, y] : [0, i ? ok.at(-1)[1] : q.y - w * 1.5]; });
}

function heart() {
  const P = [], N = [], C = [], H = [], idx = [], line = outline();
  for (const s of [1, -1]) for (const m of [1, -1]) { // s: front and back, the back is the front turned round. m: right and left half
    const put = (x, y, z, nx, ny, nz, face) => {
      const l = Math.hypot(nx, ny, nz), X = x * m;
      P.push(X * s, y, z * s); N.push(nx * m * s / l, ny / l, nz * s / l);
      C.push(...RED.clone().lerp(ny > 0 ? SKY : SHADE, Math.min(1, Math.abs(ny / l) * 1.3)).toArray()); // light from the sky: it only turns about y, so this always holds
      H.push(...(face ? [0, -1, 0] : [0, 0, 0])); // the sun's highlight only touches the bevel and the side; the face stays plain
      return P.length / 3 - 1;
    };
    const tri = (a, b, c) => (m > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
    const loop = ([w, z], out, up) => inset(line, w).map((p, i) => put(...p, z, line[i].nx * out, line[i].ny * out, up));
    const strip = (A, B) => { for (let i = 0; i < SIDES; i++) { tri(A[i], B[i], B[i + 1]); tri(A[i], B[i + 1], A[i + 1]); } };
    const face = (x, y, z) => put(x, y, z, x * 0.15, (y - CY) * 0.15, 1, true);
    const side = loop(SIDE, SIDE[2], SIDE[3]), cut = loop(CUT, CUT[2], CUT[3]);
    strip(side, cut); strip(cut, loop(TOP, TOP[2], TOP[3]));
    const edge = inset(line, TOP[0]).map((p) => face(...p, TOP[1])), mid = face(0, CY, TOP[1] + DOME);
    for (let i = 0; i < SIDES; i++) tri(edge[i], mid, edge[i + 1]);
    if (s > 0) strip(line.map((q) => put(q.x, q.y, -SIDE[1], q.nx, q.ny, -SIDE[3])), side); // the side, straight across
  }
  const g = new THREE.BufferGeometry(), f = THREE.Float32BufferAttribute;
  g.setAttribute('position', new f(P, 3)); g.setAttribute('normal', new f(N, 3)); g.setAttribute('color', new f(C, 3)); g.setAttribute('aShine', new f(H, 3)); g.setIndex(idx); return g;
}

let shared = null; // every heart in a level uses the same shape and the same material
const parts = () => (shared ??= [heart(), shine('#ffffff', { vertexColors: true, high: '#ffffff', shade: 0, glint: 0, fill: 0.62, rim: 0, round: true, spec: 0.6, sharp: 20 })]);

const TURN = Math.PI, swell = (u, c, w) => Math.exp(-(((u - c) / w) ** 2)); // one turn at the game's 2 rad/s
export default {
  id: 'heart', label: 'Heart', family: 'Items', old: 'heart',
  blurb: 'The legacy heart, cut crisply: one thick rose-red heart with a nearly flat face and one clear bevel all round that catches the light.',
  build() {
    const M = new K.Model('heart'); M.joint('spin', null, [0, SPIN_Y, 0]); M.joint('beat', 'spin', [0, MID, 0]);
    M.add(...parts(), 'beat', { p: [0, -MID, 0], name: 'heartMesh', receive: false });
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
  notes: 'One mesh in one colour, no texture, one draw call; shape and material are shared by all hearts, so do not dispose them with a single heart. Joint "spin" is the game\'s spin node, at y 0.15 as now. Joint "beat" inside it carries the heartbeat; instanced hearts follow only "spin", so put the beat scale there in the game.',
};
