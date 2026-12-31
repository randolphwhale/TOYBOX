import * as THREE from 'three';

// A neighbour keeps one outfit. Draw its solid colours together and keep the
// painted face separate. Sample the posed vertices so hems and hair still bend.
export function residentView(source) {
  const root = new THREE.Group(), groups = new Map(), copies = [];
  source.traverseVisible(m => {
    if (!m.isMesh) return;
    const mat = m.material, a = m.geometry.attributes;
    if (mat.map || mat.transparent || !mat.color || !a.normal) {
      const copy = new THREE.Mesh(m.geometry, mat);
      copy.castShadow = m.castShadow; copy.renderOrder = m.renderOrder;
      copy.matrixAutoUpdate = false;
      root.add(copy); copies.push([m, copy]); return;
    }
    if (!groups.has(mat.side)) groups.set(mat.side, []);
    groups.get(mat.side).push(m);
  });
  const v = new THREE.Vector3(), normal = new THREE.Matrix3(), batches = [];
  for (const meshes of groups.values()) {
    const size = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
    const geo = new THREE.BufferGeometry(), indices = [];
    const attr = name => {
      const buf = new THREE.BufferAttribute(new Float32Array(size * 3), 3);
      geo.setAttribute(name, buf); return buf;
    };
    const pos = attr('position'), norm = attr('normal'), color = attr('color');
    let offset = 0;
    for (const m of meshes) {
      const { index, attributes } = m.geometry, n = attributes.position.count, c = m.material.color;
      for (let i = 0; i < (index?.count ?? n); i++) indices.push(offset + (index ? index.getX(i) : i));
      for (let i = 0; i < n; i++) color.setXYZ(offset + i, c.r, c.g, c.b);
      offset += n;
    }
    geo.setIndex(indices);
    const mat = meshes[0].material.clone(); mat.vertexColors = true; mat.color.set(0xffffff);
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; root.add(mesh);
    batches.push({ meshes, pos, norm });
  }
  function pose() {
    source.updateMatrixWorld(true);
    for (const [m, copy] of copies) { copy.matrix.copy(m.matrixWorld); copy.matrixWorldNeedsUpdate = true; }
    for (const { meshes, pos, norm } of batches) {
      let j = 0;
      for (const m of meshes) {
        const a = m.geometry.attributes;
        normal.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < a.position.count; i++, j++) {
          v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld);
          pos.setXYZ(j, v.x, v.y, v.z);
          v.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal);
          norm.setXYZ(j, v.x, v.y, v.z);
        }
      }
      pos.needsUpdate = norm.needsUpdate = true;
    }
  }
  pose();
  return { root, pose };
}
