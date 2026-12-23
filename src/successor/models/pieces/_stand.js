// The low stand every weapon, spell and mod waits on in the field, so gear reads as one family at a glance: a cushion of pale
// stone with a brass rim and an inlaid ring in the item's own colour. The item floats above it.
//   const M = new K.Model('x'); const float = addStand(M, { color: '#39e6ff' });   // float: joint at the item's hover height
//   in animate: bobStand(group.userData.model, t)
import * as K from '../kit.js';
export const STAND_TOP = 0.13, HOVER = 0.62;
export function addStand(M, { color = '#2fb7a6', hover = HOVER, r = 0.44 } = {}) {
  const base = K.lathe([[0, 0], [r * 0.9, 0], [r, 0.025], [r * 0.985, 0.06], [r * 0.9, 0.078]], { seg: 24, smoothing: 1 });
  M.add(K.shadeBelow(base, 0, 0.07, 0.62), K.mat('#d9a441', { finish: 'metal', env: 0.35 }), M.root, { name: 'standRim' });
  const top = K.lathe([[r * 0.91, 0.07], [r * 0.885, 0.108], [r * 0.8, 0.126], [r * 0.69, 0.124], [r * 0.66, 0.108]], { seg: 24, smoothing: 1 });
  const dish = K.lathe([[r * 0.45, 0.106], [r * 0.425, 0.126], [r * 0.3, 0.137], [0, 0.142]], { seg: 24, smoothing: 1 });
  M.add(K.merge([top, dish]), K.mat('#f3ead6', { finish: 'matte' }), M.root, { name: 'standTop' });
  const inlay = K.lathe([[r * 0.68, 0.112], [r * 0.43, 0.112]], { seg: 24, smoothing: 1 });
  M.add(inlay, K.mat(color, { finish: 'satin', glow: 0.35, side: K.THREE.DoubleSide }), M.root, { name: 'standInlay' });
  return M.joint('float', M.root, [0, hover, 0]);
}
export function bobStand(model, t, { spin = 1.1, bob = 0.035, y = HOVER } = {}) {
  const J = model.rest ? model.rest() : model.J; const f = J.float; if (!f) return J;
  f.position.y = y + Math.sin(t * 2.2) * bob; f.rotation.y = t * spin; return J;
}
