// Shared helpers for the wave director, the wave spawn point and the mutator dice.
import { THREE, mergeGeos } from '../worldkit.js';

// Keep only the triangles of a geometry for which test(centre) is true (cut away hidden backs of raised emblems).
export const keep = (g, test) => {
  g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, k = [], c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) { c.set(0, 0, 0); for (let j = 0; j < 3; j++) c.add(v.fromBufferAttribute(P, i + j)); if (test(c.divideScalar(3))) k.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) { const s = a.itemSize, d = new Float32Array(k.length * s); k.forEach((q, j) => { for (let e = 0; e < s; e++) d[j * s + e] = a.array[q * s + e]; }); o.setAttribute(n, new THREE.BufferAttribute(d, s)); }
  return o;
};
export const front = (g, z = 0) => keep(g, (c) => c.z > z + 1e-4);

// Draw-call saver: every mesh of one material becomes one skinned mesh whose bones are the model's own named nodes.
// Nodes are posed exactly as before (group.getObjectByName(...).rotation etc.), but the whole toy costs one draw per material.
export function rig(root) {
  root.updateMatrixWorld(true); const by = new Map(), kill = [];
  root.traverse((o) => { if (o.isMesh && !o.material.transparent) { const k = o.material.uuid + o.castShadow; (by.get(k) || by.set(k, []).get(k)).push(o); } });
  for (const list of by.values()) {
    if (list.length < 2) continue; const bones = [...new Set(list.map((m) => m.parent))], si = [], sw = [];
    const g = mergeGeos(list.map((m) => { const q = m.geometry.clone().applyMatrix4(m.matrixWorld), n = q.attributes.position.count, b = bones.indexOf(m.parent); for (let i = 0; i < n; i++) { si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); } return q; }));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.userData.worldUV = true;
    const s = new THREE.SkinnedMesh(g, list[0].material); s.name = 'skin'; s.castShadow = list[0].castShadow; s.receiveShadow = list[0].receiveShadow; s.frustumCulled = false;
    root.add(s); s.updateMatrixWorld(true); s.bind(new THREE.Skeleton(bones)); kill.push(...list);
  }
  for (const m of kill) { m.parent.remove(m); m.geometry.dispose(); }
  return root;
}
// Call after posing a rigged model at build time, so that its bounds match the pose.
export function settle(root) { root.updateMatrixWorld(true); root.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); o.geometry.boundingBox = o.boundingBox.clone(); } }); return root; }
