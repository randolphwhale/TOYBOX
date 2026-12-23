import { Model, THREE } from '../worldkit.js';
import { tones, line, glass, streaks, joint, strap, chevron, fizz, drift, finish, lying, COLOURS, AX } from './_pipes.js';
import mouth from './glass_mouth.js';
import bend from './glass_bend.js';
const flow = (length) => [line([0, AX, -length / 2], [0, AX, length / 2])];
// dock + straight + elbow + straight, on the 4 m grid, with the mouth turned to the front
const LINE = [[() => mouth, 0, 0, 0], [() => self, 0, 4, 0], [() => bend, 0, 8, 0], [() => self, 4, 8, Math.PI / 2]];
const self = {
  id: 'glass_tube', label: 'Glass Pipe, Straight', family: 'Pipes', size: [2.3, 2.36, 4],
  build({ color = 'berry', length = 4, assembled = false } = {}) {
    if (assembled) { const g = new THREE.Group(), k = new THREE.Group(); k.rotation.y = Math.PI; k.position.set(2.4, 0, 3.4); g.add(k);
      LINE.forEach(([p, x, z, yaw], i) => { const o = p().build({ color }); o.name = 'piece' + i; o.position.set(x, 0, z); o.rotation.y = yaw; k.add(o); }); return g; }
    const m = new Model(), T = tones(color), L = Math.max(4, length), P = flow(L)[0], h = L / 2;
    glass(m, T, P, { u0: 0.1 / L, u1: 1 - 0.1 / L });
    joint(m, T, 'back', { half: h }); joint(m, T, 'forward', { half: h });
    const bays = Math.max(1, Math.round(L / 4)), bay = L / bays;
    for (let i = 1; i < bays; i++) strap(m, T, [0, AX, -h + i * bay], [0, 0, 1]);
    for (let i = 0; i < bays; i++) { const a = i * bay, end = 0.75, l = i ? 0.55 : end, r = i < bays - 1 ? 0.55 : end; streaks(m, P, { u0: (a + l) / L, u1: (a + bay - r) / L, rings: 10 }); for (const z of [-0.85, 0, 0.85]) chevron(m, T, P, (a + bay / 2 + z) / L); }
    fizz(m, T, 3); return finish(m.done());
  },
  animate(g, t, { length = 4, assembled = false } = {}) {
    if (assembled) return LINE.forEach(([p], i) => p().animate(g.getObjectByName('piece' + i), t, {}));
    drift(g, t, flow(length), 3);
  },
  variants: [{ label: 'Assembled: dock, straight, elbow, straight', opts: { assembled: true } }, { label: 'Long, 8 m', opts: { length: 8 } }, ...COLOURS],
  hitbox: ({ length = 4, assembled = false } = {}) => {
    if (!assembled) return [{ ...lying('forward', -length / 2, length), note: 'solid outside, Pip rides through the middle' }];
    const out = []; for (const [p, x, z, yaw] of LINE) { const q = p().hitbox, l = typeof q === 'function' ? q({}) : q, k = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(2.4, 0, 3.4).multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
      for (const h of l) { const e = k.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(h.rot || [0, 0, 0]))).setPosition(...h.pos)), r = new THREE.Euler().setFromRotationMatrix(e), v = new THREE.Vector3().setFromMatrixPosition(e); out.push({ ...h, pos: v.toArray(), rot: [r.x, r.y, r.z] }); } }
    return out;
  },
  notes: 'A thick candy glass tube held by two bolted collars on little saddle feet. Cream arrows on the floor and drifting bubbles show the way it flows. It joins every other pipe on the 4 m grid, and longer ones get an extra strap and foot every 4 m. The outside is solid, so you can walk along the top.',
};
export default self;
