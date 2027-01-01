// A stand-in for "any piece that is a line" (terrain/laid.js): a post at every step, a board between them. For tests; it is no piece of the game.
import * as THREE from 'three';
import { laidAlone, lineProps, slabBetween, solidOf } from '../../src/terrain/laid.js';
const wood = new THREE.MeshLambertMaterial({ color: 0xfff4e0 }), up = new THREE.Vector3(0, 1, 0), GAP = 1.2;
function build(laid, home) {
  const g = new THREE.Group(); let was = null; for (const q of laid.points(GAP)) { if (q.gone) { was = null; continue; } const [p, u] = home(q.p, q.u), post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 0.2), wood), n = new THREE.Vector3(...u); post.position.set(...p).addScaledVector(n, 0.55); post.quaternion.setFromUnitVectors(up, n); post.castShadow = true; g.add(post);
    const top = new THREE.Vector3(...p).addScaledVector(n, 0.8); if (was) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, top.distanceTo(was)), wood); b.position.copy(top).add(was).multiplyScalar(0.5); b.up.copy(n); b.lookAt(g.localToWorld(top.clone())); g.add(b); } was = top; } return g;
}
export const line = { id: 'dev_line', category: 'land', label: 'Line', size: [8, 1, 1], scaleMode: 'xyz', $opts: {}, props: lineProps([[-4, 0, 0], [4, 0, 0]]), tags: [], buildMesh: (part) => build(laidAlone(part), (p, n) => [p, n]), colliders: () => [],
  drawn: { mesh: (part, laid, { home }) => build(laid, home), solids: (part, laid, { home }) => { const P = laid.points(GAP); return P.slice(1).flatMap((q, i) => (q.gone || P[i].gone ? [] : [solidOf(slabBetween(P[i], q, { high: 1.1 }), home)])); } } };
