import { gameMaterial } from './modelMaterial.js';
// Remade models are built once for each look and size, then shared by every piece that looks the same.
//   template(key, make, leafy).clone()   make() returns a model from src/successor/models; leafy: whatever is under a node 'crown' is leaves
const built = new Map(), KEEP = 96;
export const own = (g, on) => { g.userData = { ...g.userData, shared: on, editorTemplate: on }; }; // a cloned geometry starts out with its source's own userData object
export function template(key, make, leafy = false) {
  let t = built.get(key);
  if (t) { built.delete(key); built.set(key, t); return t; } // newest last
  t = make();
  t.traverse((o) => { if (!o.isMesh) return; own(o.geometry, true); let leaf = false; if (leafy) for (let p = o; p; p = p.parent) leaf ||= p.name === 'crown';
    o.material = gameMaterial(o.material, { leaf }); if (leaf) o.userData.passable = 'foliage'; });
  built.set(key, t);
  if (built.size > KEEP) { const [old, o] = built.entries().next().value; built.delete(old); o.traverse((m) => { if (m.isMesh) own(m.geometry, false); }); } // whoever still shows it frees it
  return t;
}
