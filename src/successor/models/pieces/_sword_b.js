// Wooden Sword, design B: "a child's sword from a good toy shop". Sanded, pillowy beech with one painted crossguard.
// Bare weapon: origin in the middle of the fist, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, mix, sstep } = K;

const WOOD = '#e6bd8c', DARK = '#cd9c66', PALE = '#f3d6ae', PAINT = '#6399aa';
export const TIP = [0, 0.98, 0], BASE = [0, 0.33, 0];

// ---------- one 128 px picture for the whole sword: beech on the left three quarters, the guard's paint on the right.
// PX texels per metre everywhere, so the grain is the same size on the blade and on the handle
const PX = 150, WOOD_W = 92;
let _tex = null;
const texture = () => (_tex ??= K.paint(128, 128, (g, w, h) => {
  g.fillStyle = WOOD; g.fillRect(0, 0, w, h);
  // long broad strokes, each a stack of see-through widths so it has no edge
  const stroke = (x, wd, c, a, bow, y0 = -20, y1 = h + 20) => {
    g.lineCap = 'round';
    for (let k = 1; k <= 4; k++) { g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + bow, y0 + (y1 - y0) * 0.33, x - bow * 0.6, y0 + (y1 - y0) * 0.66, x + bow * 0.3, y1); g.strokeStyle = K.hex(c, a / 4 * 1.25); g.lineWidth = wd * k / 4; g.stroke(); }
  };
  stroke(6, 12, DARK, 0.4, 2); stroke(21, 8, PALE, 0.55, -2); stroke(31, 5, DARK, 0.5, 4); stroke(44, 14, PALE, 0.6, 3);
  stroke(57, 8, DARK, 0.5, -4); stroke(72, 10, PALE, 0.45, 2); stroke(86, 10, DARK, 0.4, -2);
  // one long soft arch, where the plank was cut through the heart of the grain
  for (let k = 1; k <= 3; k++) { g.beginPath(); g.moveTo(36, h + 9); g.bezierCurveTo(38, 70, 41, 34, 45, 34); g.bezierCurveTo(49, 34, 51, 74, 54, h + 9); g.strokeStyle = K.hex(DARK, 0.14); g.lineWidth = 1.7 * k; g.stroke(); }
  g.fillStyle = PAINT; g.fillRect(WOOD_W + 4, 0, w, h);
}));

// A closed skin through oval rings [y, half width, half depth], sharing every vertex so the shading has no seam.
// ends: [bottom y or null, top y or null] close it with a single point. uv runs along the surface, measured from the middle of the face
function pillow(rings, seg, ends, uvOf, sq = 2) {
  const pos = [], uv = [], idx = [], put = (x, y, z, s) => { pos.push(x, y, z); uv.push(...uvOf(s, y)); return pos.length / 3 - 1; };
  for (const [y, rx, rz] of rings) {
    const at = (i) => { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a), r = (Math.abs(s) ** sq + Math.abs(c) ** sq) ** (-1 / sq); return [s * rx * r, c * rz * r]; };
    const arc = [0]; for (let i = 1; i <= seg / 2; i++) { const p = at(i - 1), q = at(i); arc.push(arc[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
    const half = arc[seg / 2];
    for (let i = 0; i < seg; i++) { const [x, z] = at(i), j = i <= seg / 2 ? i : seg - i, d = Math.min(arc[j], half - arc[j]); put(x, y, z, Math.sign(Math.round(x * 1e6)) * d); }
  }
  const n = rings.length;
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + (i + 1) % seg; idx.push(a, b, b + seg, a, b + seg, a + seg); }
  if (ends[0] != null) { const c = put(0, ends[0], 0, 0); for (let i = 0; i < seg; i++) idx.push(c, (i + 1) % seg, i); }
  if (ends[1] != null) { const c = put(0, ends[1], 0, 0), o = (n - 1) * seg; for (let i = 0; i < seg; i++) idx.push(c, o + i, o + (i + 1) % seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const grain = (cx, y0) => (s, y) => [(cx + s * PX) / 128, ((y - y0) * PX) / 128];

// fat and nearly straight-sided, easing in a little all the way up, then a clear shoulder and a soft point
const bladeGeo = () => K.tint(pillow([
  [0.23, 0.137, 0.076], [0.37, 0.14, 0.08], [0.66, 0.131, 0.076], [0.775, 0.112, 0.068], [0.87, 0.076, 0.055], [0.94, 0.039, 0.036], [0.969, 0.019, 0.019],
], 16, [null, 0.98], grain(46, 0.18), 1.85), (x, y) => { const k = 1 - sstep(0.23, 0.4, y); return [1 - 0.24 * k, 1 - 0.36 * k, 1 - 0.42 * k]; });
// swells in the palm and again at the rounded end
const gripGeo = () => K.tint(pillow([
  [-0.262, 0.04, 0.04], [-0.232, 0.066, 0.065], [-0.19, 0.071, 0.07], [-0.12, 0.057, 0.056], [0.02, 0.061, 0.06], [0.2, 0.05, 0.05],
], 10, [-0.273, null], grain(40, -0.3), 2), (x, y) => { const k = sstep(0.06, 0.17, y); return [1 - 0.2 * k, 1 - 0.3 * k, 1 - 0.34 * k]; });
// a short fat bar, deepest in the middle, easing to round ends that lift a little
function guardGeo() {
  const g = pillow([[-0.25, 0.036, 0.042], [-0.222, 0.056, 0.064], [-0.13, 0.07, 0.088], [0, 0.082, 0.104], [0.13, 0.07, 0.088], [0.222, 0.056, 0.064], [0.25, 0.036, 0.042]], 12, [-0.262, 0.262], (s, y) => [(WOOD_W + 22) / 128, 0.5], 2.4);
  K.place(g, { r: [0, 0, Math.PI / 2], p: [0, 0.225, 0] }); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.35 * p.getX(i) ** 2);
  g.computeVertexNormals(); return K.tint(g, (x, y, z, nx, ny) => mix(0.9, 1, sstep(-1, 0.3, ny)));
}

// the bare weapon: one mesh, one picture
export function weapon() {
  const M = new K.Model('wooden_sword'), s = M.joint('sword');
  M.add(K.merge([bladeGeo(), gripGeo(), guardGeo()]), K.mat('#ffffff', { map: texture(), finish: 'rubber', spec: 0.16, sharp: 9, rim: 0.08, env: 0.02 }), s, { name: 'swordWood' });
  M.socket('tip', s, TIP); M.socket('base', s, BASE);
  return M.root;
}

// ---------- views
function field() {
  const M = new K.Model('_sword_b'), f = M.joint('float', null, [0, 0.82, 0]), w = weapon();
  w.rotation.z = -0.2; w.position.set(-0.072, -0.36, 0); f.add(w); M.sword = w; return M.root;
}
function onPip() {
  const M = new K.Model('sword_on_pip'), pip = makePip(); M.root.add(pip.root); const w = weapon(); pip.J.handR.add(w); M.pip = pip; M.sword = w; return M;
}
// 'hold', with the elbow a little out so the blade stands beside his face, tilted forward and away
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
function holdPose(M, t, dt) {
  const { pip, sword } = M; pip.pose(t, 'hold', dt); pip.joints.armR.rotation.z += 0.3; pip.root.updateMatrixWorld(true);
  const w = 0.03 * Math.sin(t * 2.1), y = V3(0.36 + w, 0.86, 0.42).normalize(), z = V3(-0.3, 0, -1); z.addScaledVector(y, -z.dot(y)).normalize();
  sword.parent.getWorldQuaternion(_q).invert(); sword.quaternion.setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z)).premultiply(_q.multiply(pip.root.getWorldQuaternion(new THREE.Quaternion())));
}

export default {
  id: '_sword_b', label: 'Wooden Sword B', family: 'Weapons', old: 'gear_base_wooden_sword',
  blurb: 'A chunky, sanded beech sword from a good toy shop, with one painted crossguard.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 0.8; },
  hitbox: [{ type: 'cylinder', size: [0.45, 1.45], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => onPip().root, anims: ['hold'], hitbox: [], animate(group, t, { dt }) { holdPose(group.userData.model, t, dt); } },
  ],
  notes: `Origin is the middle of the fist; the grip runs from y -0.16 to 0.17. Trail points, also empty nodes "tip" and "base": (${TIP.join(', ')}) and (${BASE.join(', ')}). The game finds nothing on this weapon by name.`,
};
