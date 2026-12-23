// The Bonus Star: a simple cut star. Each face is ten flat sky-blue planes, folded along the arms and the valleys and meeting at a sharp edge,
// with a plain near-white star raised a little in the middle, over an even pale ring. The Goal Star is the thick flat one with a bevelled edge.
// Two meshes, two draw calls, no texture. Shapes and materials are built once and shared by all copies.
import * as K from '../kit.js';
import { shine } from './_pickups_shine.js';
const { THREE, TAU, V3 } = K;

export const MID = 0.88;
const C = { blue: '#46bdfa', white: '#effcff', ring: '#b4ecf6' };
// reach of the points and of the notches, and how high the ten planes would meet; the white star: its size against the blue one, how far it stands up, its bevel (less steep than the blue planes, so the white star on the far side never shows past the edge)
const TIP = 0.76, NOTCH = 0.4, PEAK = 0.25, SMALL = 0.5, RAISE = 0.012, BEVEL = 0.026;

// ten corners from the top round to the left, all at height z
const star = (k, z) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, r = (i % 2 ? NOTCH : TIP) * k; return V3(-Math.sin(a) * r, Math.cos(a) * r, z); });

function starShape() {
  const P = [], N = [], Q = [], blue = new THREE.Color(C.blue), white = new THREE.Color(C.white), n = V3(), e = V3();
  // every plane has its own direction, so the folds stay sharp
  const plane = (c, a, b, d) => { n.subVectors(b, a).cross(e.subVectors(d, a)).normalize(); for (const v of [a, b, d]) { P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); Q.push(c.r, c.g, c.b); } };
  const z = PEAK * (1 - SMALL); // a star-shaped slice through the folded planes is level, so the white star sits evenly all round
  const loops = [star(1, 0), star(SMALL, z), star(SMALL - BEVEL / NOTCH, z + RAISE)], top = V3(0, 0, z + RAISE);
  for (const back of [false, true]) {
    const L = loops.map((l) => l.map((v) => (back ? V3(-v.x, v.y, -v.z) : v))), mid = back ? V3(0, 0, -top.z) : top; // the back is the front turned round
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10, [A, B, D] = L;
      plane(blue, A[i], A[j], B[j]); plane(blue, A[i], B[j], B[i]);
      plane(white, B[i], B[j], D[j]); plane(white, B[i], D[j], D[i]);
      plane(white, D[i], D[j], mid);
    }
  }
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(Q, 3)); return g;
}

let shared = null;
const parts = () => (shared ??= {
  star: [starShape(), shine('#ffffff', { vertexColors: true, fill: 0.52, spec: 0, shade: 0, glint: 0, rim: 0 })], // plain light and shade, no highlight; a clone keeps it
  ring: [new THREE.RingGeometry(0.67, 0.75, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.ring, side: THREE.DoubleSide })],
});
function build({ ghost = false } = {}) {
  const M = new K.Model('bonus_star'); M.joint('spin', null, [0, MID, 0]);
  const { star: s, ring: r } = parts();
  M.add(...s, 'spin', { name: 'star', receive: false }).material = s[1];
  M.add(...r, null, { name: 'ring', shadow: false, receive: false, p: [0, 0.05, 0] }).material = r[1];
  if (ghost) M.root.traverse((o) => { if (!o.isMesh) return; const c = o.material = o.material.clone(), t = new THREE.Color(0x8fd8ff); c.transparent = true; c.opacity = 0.38; c.depthWrite = false; c.color.lerp(t, 0.65); c.emissive?.lerp(t, 0.3); o.castShadow = false; }); // exactly what ghostify() in game/GameRunner.js does
  return M.root;
}
// the game's own motion: 2.2 rad/s and a slow bob
function animate(g, t) { const J = g.userData.model.rest(); J.spin.position.y = MID + Math.sin(t * 2) * 0.1; J.spin.rotation.y = t * 2.2; }

export default {
  id: 'bonus_star', label: 'Bonus Star', family: 'Items', old: 'bonus_star',
  blurb: 'A sky-blue star folded into flat planes, with a plain near-white star raised on each face, over a pale ring. One you already have comes back see-through.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.75, 1.9], sensor: true, note: 'touch to collect, the same as now' }],
  variants: [{ label: 'To find', opts: {} }, { label: 'Already collected', opts: { ghost: true } }],
  notes: 'Joint "spin" is what the game turns and bobs. The game\'s own ghostify() works on it as it is. Shapes and materials are shared by all copies, so do not dispose them with a single star.',
};
