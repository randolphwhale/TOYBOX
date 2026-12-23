// The game's own light, sky colour and pixel look around one model. Shared by the shot tool and the approval gallery.
import * as THREE from 'three';
export function lights(scene, half = 6, center = new THREE.Vector3()) {
  scene.add(new THREE.HemisphereLight(0xcfeaff, 0xb39a7a, 1.2)); // same numbers as src/gfx/environment.js
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-0.45, 1, 0.72).normalize().multiplyScalar(half * 4).add(center); sun.target.position.copy(center); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 0.1; c.far = half * 9; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02 + half * 0.002; sun.shadow.radius = 3; sun.shadow.intensity = 0.82; scene.add(sun, sun.target); return sun;
}
export function hitboxMesh(list) {
  const g = new THREE.Group(); for (const h of list || []) {
    const s = h.size || [1, 1, 1]; let geo;
    if (h.type === 'cylinder') geo = new THREE.CylinderGeometry(s[0], s[0], s[1], 20).translate(0, s[1] / 2, 0); else if (h.type === 'sphere') geo = new THREE.SphereGeometry(s[0], 16, 10); else geo = new THREE.BoxGeometry(...s).translate(0, s[1] / 2, 0);
    const col = h.sensor ? 0x25c2ff : h.oneWay ? 0xffb300 : h.bouncy ? 0xff4fc0 : h.hurts ? 0xff2a2a : 0x29e06a, o = new THREE.Group(); o.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false })), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: col })));
    o.position.set(...(h.pos || [0, 0, 0])); o.rotation.set(...(h.rot || [0, 0, 0])); g.add(o);
  } return g;
}
export function contentBox(o) { const b = new THREE.Box3(); o.updateMatrixWorld(true); o.traverseVisible((m) => { if (m.isMesh && m.geometry && !(m.material.transparent && m.material.opacity < 0.12)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); } }); return b.isEmpty() ? new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)) : b; }
