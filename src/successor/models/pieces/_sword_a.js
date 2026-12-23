// Wooden Sword, design A: a noble wooden practice sword. Straight pale blade with a raised centre ridge, a darker wooden
// crossguard that curves toward the blade, a leather grip and a small round pommel. One painted texture, one draw call.
// Bare weapon: origin in the middle of the fist, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, mix, sstep } = K;

export const TIP = [0, 0.995, 0], BASE = [0, 0.33, 0];
const BLADE = '#eac891', DARK = '#8f5730', LEATHER = '#a34d41';

// ---------- the painted texture: three upright strips, all with the grain running up the picture
const S = 128, Y0 = 0.19, YH = 0.82; // the blade's strip covers y 0.19 to 1.01
const STRIP = { blade: [28, 280], guard: [76, 0], leather: [111, 0] }; // centre in pixels; blade also has pixels per metre across
// a soft-edged stroke: a few see-through strokes on top of each other, thin at both ends
function grain(g, x, y0, y1, w, color, a, bend = 0) {
  for (let k = 3; k >= 1; k--) {
    const h = w * k / 3 / 2, m = (y0 + y1) / 2, l = (y1 - y0) * (0.8 + 0.2 * k / 3) / 2;
    K.poly(g, [[x, m - l], [x + bend + h * 2, m, x, m + l], [x + bend - h * 2, m, x, m - l]], K.hex(color, a / 3));
  }
}
const texture = () => K.paint(S, S, (g) => {
  const strip = (x0, x1, fn) => { g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, S); g.clip(); fn(); g.restore(); };
  const across = (x0, x1, stops) => { const q = g.createLinearGradient(x0, 0, x1, 0); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x0, 0, x1 - x0, S); };
  const down = (x0, x1, y0, y1, color, a) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, K.hex(color, 0)); q.addColorStop(1, K.hex(color, a)); g.fillStyle = q; g.fillRect(x0, Math.min(y0, y1), x1 - x0, Math.abs(y1 - y0)); };
  strip(0, 56, () => { // blade: the half right of the ridge is a shade deeper; edges are worn lighter
    g.fillStyle = BLADE; g.fillRect(0, 0, 56, S); g.fillStyle = K.hex('#b0723a', 0.26); g.fillRect(28, 0, 28, S);
    grain(g, 14, 20, 122, 8, '#c08a4c', 0.36, 3); grain(g, 20, -30, 60, 6, '#fff2cc', 0.5, -2);
    grain(g, 41, 36, 150, 8, '#a86c34', 0.34, -3); grain(g, 36, -30, 66, 6, '#ffe8bc', 0.4, 2);
    K.line(g, [[26.6, 0], [26.6, S]], K.hex('#fff6da', 0.55), 2.2); K.line(g, [[29.4, 0], [29.4, S]], K.hex('#8f5626', 0.3), 1.8);
    across(0, 10, [[0, K.hex('#fff0cc', 0.6)], [0.45, K.hex('#fff0cc', 0.55)], [1, K.hex('#fff0cc', 0)]]); across(46, 56, [[0, K.hex('#fff0cc', 0)], [0.55, K.hex('#fff0cc', 0.4)], [1, K.hex('#fff0cc', 0.4)]]);
    down(0, 56, 96, 122, '#8a4a20', 0.55); // soft shade where the blade meets the guard
  });
  strip(56, 96, () => { // guard and pommel
    g.fillStyle = DARK; g.fillRect(56, 0, 40, S);
    grain(g, 67, 0, 90, 8, '#5c2f18', 0.6, 2); grain(g, 84, 44, 140, 8, '#5c2f18', 0.6, -2);
    grain(g, 73, 56, 130, 6, '#cf9058', 0.6, 1); grain(g, 80, -10, 62, 6, '#cf9058', 0.6, -1);
  });
  strip(96, S, () => { g.fillStyle = LEATHER; g.fillRect(96, 0, 32, S); down(96, S, 30, 0, '#4c1a18', 0.5); down(96, S, 98, S, '#4c1a18', 0.45); });
});

// ---------- shapes
const setUV = (g, fn) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [x, y] = fn(p.getX(i), p.getY(i), p.getZ(i), i); uv.setXY(i, x / S, y); } return g; };
// one half of the blade, from the front ridge round the edge to the back ridge. The halves are separate, so the ridge stays crisp
function halfBlade(side) {
  const R = [[0.2, 0.086, 0.05], [0.775, 0.082, 0.045], [0.84, 0.071, 0.041], [0.905, 0.049, 0.033], [0.965, 0.021, 0.019], [0.988, 0.008, 0.009], [0.995, 0, 0]], C = [[0, 1], [0.76, 0.5], [0.94, 0.3], [1, 0], [0.94, -0.3], [0.76, -0.5], [0, -1]], n = C.length, pos = [], idx = [];
  for (const [y, w, d] of R) for (const [x, z] of C) pos.push(side * x * w, y, z * d);
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, d); if (j < R.length - 1) idx.push(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); if (side < 0) K.flip(g);
  const [cx, k] = STRIP.blade; g.computeVertexNormals(); setUV(g, (x, y) => [cx + x * k, (y - Y0) / YH]); return K.weld(g);
}
// around a round part, front half left to right and back half right to left, so there is no seam
const wrapX = (a, cx, half) => cx + Math.sin(a) * half;
function guardGeo() {
  const N = 10, V = [-1, -0.94, -0.72, -0.26, 0.26, 0.72, 0.94, 1], mid = (t) => V3(t * 0.205, 0.224 + 0.05 * t * t, 0), last = V.length - 1;
  const g = K.skinGrid(N, last, (u, v) => {
    const t = V[Math.round(v * last)], q = Math.abs(t), end = q === 1 ? 0.5 : q > 0.9 ? 0.86 : 1, r = mix(0.07, 0.042, sstep(0.05, 0.9, q)) * end, c = mid(t), T = V3(0.205, 0.1 * t, 0).normalize(), a = u * TAU;
    return c.addScaledVector(V3(-T.y, T.x, 0), Math.cos(a) * r).add(V3(0, 0, Math.sin(a) * r * 1.22));
  }, { capA: true, capB: true });
  const p = g.attributes.position; return setUV(g, (x, y, z) => { const t = x / 0.205, up = (y - 0.224 - 0.05 * t * t) / 0.07; return [STRIP.guard[0] + up * 15, 0.5 + x * 1.22]; });
}
const gripGeo = () => setUV(K.lathe([[0.042, -0.17], [0.055, -0.08], [0.055, 0.05], [0.047, 0.2]], { seg: 10, smoothing: 1 }), (x, y, z) => [wrapX(Math.atan2(x, z), STRIP.leather[0], 12), (y + 0.19) / 0.4]);
const pommelGeo = () => setUV(K.lathe([[0, -0.274], [0.042, -0.262], [0.068, -0.226], [0.068, -0.19], [0.047, -0.158], [0.03, -0.15]], { seg: 10, smoothing: 1 }), (x, y, z) => [wrapX(Math.atan2(x, z), STRIP.guard[0], 13), 0.62 + (y + 0.21) * 1.22]);

let MAT; // shared by every copy
export function weapon() {
  const M = new K.Model('wooden_sword'), s = M.joint('sword');
  M.add(K.merge([halfBlade(1), halfBlade(-1), guardGeo(), gripGeo(), pommelGeo()]), MAT ??= K.mat('#ffffff', { finish: 'matte', spec: 0.02, map: texture() }), s, { name: 'swordWood' });
  M.socket('tip', s, TIP); M.socket('base', s, BASE);
  return M.root;
}

// ---------- views
const LEAN = -0.16;
function field() {
  const M = new K.Model('_sword_a'), f = M.joint('float', null, [0, 0.82, 0]), w = weapon();
  w.rotation.z = LEAN; w.position.set(0.37 * Math.sin(LEAN), -0.37 * Math.cos(LEAN), 0); f.add(w); return M.root;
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
  id: '_sword_a', label: 'Wooden Sword A', family: 'Weapons', old: 'gear_base_wooden_sword',
  blurb: 'A noble wooden practice sword: a straight pale blade with a raised ridge, a darker curved crossguard and a leather grip.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.45, 1.5], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => onPip().root, anims: ['hold'], hitbox: [], animate(group, t, { dt }) { holdPose(group.userData.model, t, dt); } },
  ],
  notes: `Origin is the middle of the fist; the grip runs from y -0.16 to 0.17. Trail points, also empty nodes "tip" and "base": (${TIP.join(', ')}) and (${BASE.join(', ')}). The game finds nothing on this weapon by name.`,
};
