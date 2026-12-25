import { Model, THREE } from '../worldkit.js';
import { tones, line, pipe, gleam, collar, puff, drift, finish, lying, plump, COLOURS, AX } from './_p_pipes.js';
import mouth from './glass_mouth.js';
import bend from './glass_bend.js';
// dock + straight + elbow + straight, on the 4 m grid, with the mouth turned to the front
const LINE = [[() => mouth, 0, 0, 0], [() => self, 0, 4, 0], [() => bend, 0, 8, 0], [() => self, 4, 8, Math.PI / 2]];
const self = {
  id: 'glass_tube', label: 'Glass Pipe, Straight', family: 'Pipes', size: [2.36, 2.36, 4],
  build({ color = 'berry', length = 4, assembled = false } = {}) {
    if (assembled) { const g = new THREE.Group(), k = new THREE.Group(); k.rotation.y = Math.PI; k.position.set(2.4, 0, 3.4); g.add(k);
      LINE.forEach(([p, x, z, yaw], i) => { const o = p().build({ color }); o.name = 'piece' + i; o.position.set(x, 0, z); o.rotation.y = yaw; k.add(o); }); return g; }
    const m = new Model(), T = tones(color), L = Math.max(4, length), n = Math.max(1, Math.round(L / 4)), bay = L / n;
    for (let i = 0; i < n; i++) { const a = -L / 2 + i * bay, b = a + bay, P = line([0, AX, a], [0, AX, b], plump(0.07)); // a longer pipe repeats the same bay
      pipe(m, P, { u0: 0.02, u1: 0.98 }); collar(m, T, [0, AX, a], [0, 0, 1]); collar(m, T, [0, AX, b], [0, 0, -1]); gleam(m, P, 0.24, 0.6); }
    puff(m); return finish(m.done());
  },
  animate(g, t, { length = 4, assembled = false } = {}) {
    if (assembled) return LINE.forEach(([p], i) => p().animate(g.getObjectByName('piece' + i), t, {}));
    drift(g, t, line([0, AX, -length / 2], [0, AX, length / 2]));
  },
  variants: [{ label: 'Assembled: dock, straight, elbow, straight', opts: { assembled: true } }, { label: 'Long, 8 m', opts: { length: 8 } }, ...COLOURS],
  hitbox: ({ length = 4, assembled = false } = {}) => {
    if (!assembled) return [{ ...lying('forward', -length / 2, length), note: 'solid outside, Lad rides through the middle' }];
    const out = [], root = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(2.4, 0, 3.4);
    for (const [p, x, z, yaw] of LINE) { const q = p().hitbox, l = typeof q === 'function' ? q({}) : q, k = root.clone().multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
      for (const h of l) { const e = k.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(h.rot || [0, 0, 0]))).setPosition(...h.pos)), r = new THREE.Euler().setFromRotationMatrix(e), v = new THREE.Vector3().setFromMatrixPosition(e); out.push({ ...h, pos: v.toArray(), rot: [r.x, r.y, r.z] }); } }
    return out;
  },
  notes: 'A plump blue glass tube with a fat candy collar at each end. Two collars meet and make one thick ring, on the same 4 m grid as before. A longer tube repeats the same stretch. The outside is solid, so Lad can walk along the top.',
};
export default self;
