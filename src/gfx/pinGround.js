// The broad tint of the ground is read from its place in the level, so neighbouring pieces run into each other without a seam.
// On a piece that moves that would make the tint slide over the grass. pinGround(root), called while the piece still stands where
// it was built, stores that place in the mesh, and terrainMaterial reads it from there from then on.
import * as THREE from 'three';

const v = new THREE.Vector3();
export function pinGround(root) {
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry?.attributes.tbRest) return;
    if (![].concat(o.material).some((m) => m?.userData?.terrain)) return;
    const from = o.geometry, g = new THREE.BufferGeometry(), p = from.attributes.position, a = new Float32Array(p.count * 4); // shares everything else with the original
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); a.set([v.x, v.y, v.z, 2], i * 4); }
    for (const k in from.attributes) g.setAttribute(k, from.attributes[k]);
    g.setAttribute('tbRest', new THREE.BufferAttribute(a, 4)); g.setIndex(from.index); for (const s of from.groups) g.addGroup(s.start, s.count, s.materialIndex);
    g.boundingBox = from.boundingBox; g.boundingSphere = from.boundingSphere; g.userData = { ...from.userData }; g.drawRange = { ...from.drawRange };
    o.geometry = g;
  });
}
